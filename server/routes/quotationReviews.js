const express = require('express');
const { randomUUID, timingSafeEqual } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const db = require('../db');
const { requireStaff } = require('../services/staffSession');
const { formatFullQuotationRow } = require('./quotes');

const router = express.Router();
const bridge = express.Router();
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let schemaReady;

function ensureSchema() {
  if (!schemaReady) {
    schemaReady = db.pool.query(`SELECT to_regclass('quotation_review_messages') IS NOT NULL
      AND to_regclass('quotation_review_notifications') IS NOT NULL
      AND EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'quotations'::regclass AND tgname = 'quotation_review_workflow_trigger') AS ready`)
      .then(result => result.rows[0].ready || db.pool.query(readFileSync(path.join(__dirname, '../migrations/005_quotation_reviews.sql'), 'utf8')))
      .catch(error => { schemaReady = undefined; throw error; });
  }
  return schemaReady;
}

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

function handle(handler) {
  return async (req, res) => {
    try {
      await ensureSchema();
      res.json(await handler(req));
    } catch (error) {
      if (!error.status) console.error('Quotation review:', error.message);
      res.status(error.status || 503).json({ error: error.status ? error.message : 'Quotation reviews are temporarily unavailable.' });
    }
  };
}

router.use(requireStaff, (req, res, next) => {
  req.reviewActor = { system: 'quotation', id: String(req.staff.id), name: req.staff.name };
  next();
});

bridge.use((req, res, next) => {
  const expected = Buffer.from(process.env.QUOTATION_REVIEW_TOKEN || '');
  const received = Buffer.from(req.get('x-quotation-review-token') || '');
  if (expected.length < 32 || received.length !== expected.length || !timingSafeEqual(expected, received)) {
    return res.status(401).json({ error: 'Invalid review service credentials.' });
  }
  const id = req.get('x-avora-user-id');
  const name = req.get('x-avora-user-name');
  if (!uuidPattern.test(id || '') || !name) return res.status(400).json({ error: 'Invalid manager identity.' });
  try {
    req.reviewActor = { system: 'avora', id, name: decodeURIComponent(name).slice(0, 255) };
  } catch {
    return res.status(400).json({ error: 'Invalid manager name.' });
  }
  next();
});

function normalizeName(value) {
  return String(value || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

function concernedStaff(quote, options, users, revision) {
  const designers = [quote.designer_name, ...options.map(option => option.designer_name)].map(normalizeName).filter(Boolean);
  const estimators = [quote.estimator_name, ...options.map(option => option.estimator_name)].map(normalizeName).filter(Boolean);
  const find = names => users.filter(user => names.includes(normalizeName(user.name)));
  const selected = [...find(designers), ...find(estimators)];
  if (revision && !find(estimators).length) selected.push(...users.filter(user => user.department === 'Cost Managers'));
  if (!selected.length) selected.push(...users.filter(user => ['Cost Managers', 'Designers'].includes(user.department)));
  selected.push(...users.filter(user => user.department === 'Front Office'));
  return [...new Set(selected.map(user => String(user.id)))];
}

async function listMessages(req) {
  const actor = req.reviewActor;
  const { rows } = await db.pool.query(`SELECT m.id, m.quote_id, m.author_system, m.author_name, m.kind, m.body,
    m.option_label, m.state, m.created_at, COALESCE(NOT n.is_read, FALSE) AS is_unread
    FROM quotation_review_messages m LEFT JOIN quotation_review_notifications n ON n.message_id = m.id
      AND n.recipient_system = $2 AND n.recipient_id = $3
    WHERE m.quote_id = $1 ORDER BY m.created_at, m.id`, [req.params.quoteId, actor.system, actor.id]);
  return rows;
}

async function postMessage(req) {
  const actor = req.reviewActor;
  const { kind, body, option_index: index, row_revision: revision, avora_quote_id: avoraId } = req.body || {};
  const messageId = req.body?.message_id;
  const content = typeof body === 'string' ? body.trim() : '';
  if (!uuidPattern.test(messageId || '') || !content || content.length > 4000 || !['comment', 'revision'].includes(kind)) {
    fail(400, 'Enter a valid message of 1–4000 characters.');
  }
  if (kind === 'revision' && actor.system !== 'avora') fail(403, 'Only AVORA management can request a review revision.');
  if (actor.system === 'avora' && !uuidPattern.test(avoraId || '')) fail(400, 'Invalid AVORA quotation.');
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [quote] } = await client.query('SELECT *, xmin::text AS row_revision FROM quotations WHERE quote_id = $1 FOR UPDATE', [req.params.quoteId]);
    if (!quote) fail(404, 'Quotation not found.');
    const { rows: [existing] } = await client.query('SELECT quote_id, author_system, author_id FROM quotation_review_messages WHERE id = $1', [messageId]);
    if (existing) {
      if (existing.quote_id !== quote.quote_id || existing.author_system !== actor.system || existing.author_id !== actor.id) fail(409, 'Message ID already used.');
      await client.query('COMMIT');
      return listMessages(req);
    }
    const options = formatFullQuotationRow(quote).options;
    const selected = index == null ? null : options[index];
    if (index != null && (!Number.isInteger(index) || !selected)) fail(400, 'Select a valid quotation option.');
    const optionId = selected ? String(selected.id) : null;
    const optionLabel = selected ? `${selected.title || `Option ${index + 1}`}` : null;
    if (kind === 'revision') {
      if (!selected || options.filter(option => String(option.id) === optionId).length !== 1) fail(400, 'Select a valid quotation option.');
      if (!revision || String(revision) !== quote.row_revision) fail(409, 'Quotation changed. Reload the quotation before requesting revision.');
      if (quote.is_locked) fail(409, 'Unlock the quotation in Quotation System before requesting revision.');
      if (quote.edit_request || (quote.revision_option_id && quote.approval_status !== 'pending')) fail(409, 'A quotation edit or revision is already in progress.');
      if ((await client.query("SELECT 1 FROM quotation_review_messages WHERE quote_id = $1 AND state = 'required'", [quote.quote_id])).rowCount) fail(409, 'A review revision is already pending.');
      await client.query("SELECT set_config('app.quote_actor', $1, true)", [JSON.stringify({ ...actor, activity_id: messageId })]);
      await client.query(`UPDATE quotations SET approval_status = 'rejected', revision_option_id = $1, additional_revision_option_ids = '[]'::jsonb,
        approved_by = NULL, approved_at = NULL, approval_notes = $2, status = 'Estimator Part', updated_at = CURRENT_TIMESTAMP
        WHERE quote_id = $3`, [optionId, 'Revision requested in AVORA. See the internal quotation review.', quote.quote_id]);
      await client.query(`INSERT INTO quotation_activity_logs
        (quote_id, user_name, user_designation, user_department, action_type, action_summary, details)
        VALUES ($1, $2, 'Manager', 'Management', 'REVISION_REQUESTED', $3, $4)`,
      [quote.quote_id, actor.name, `Revision requested in AVORA for ${optionLabel}`, JSON.stringify({ option_id: optionId, activity_id: messageId })]);
    }
    const { rows: [prior] } = await client.query('SELECT avora_quote_id FROM quotation_review_messages WHERE quote_id = $1 AND avora_quote_id IS NOT NULL ORDER BY created_at DESC LIMIT 1', [quote.quote_id]);
    if (actor.system === 'quotation' && !prior) fail(409, 'There is no manager review to reply to yet.');
    await client.query(`INSERT INTO quotation_review_messages
      (id, quote_id, avora_quote_id, author_system, author_id, author_name, kind, body, option_id, option_label, state)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [messageId, quote.quote_id, actor.system === 'avora' ? avoraId : prior?.avora_quote_id || null,
        actor.system, actor.id, actor.name, kind, content, optionId, optionLabel, kind === 'revision' ? 'required' : null]);
    const { rows: users } = await client.query('SELECT id, name, department FROM users');
    const recipients = concernedStaff(quote, selected ? [selected] : options, users, kind === 'revision');
    await client.query(`INSERT INTO quotation_review_notifications (message_id, recipient_system, recipient_id)
      SELECT $1::uuid, 'quotation', recipient FROM unnest($2::text[]) AS recipient
      WHERE NOT ($3 = 'quotation' AND recipient = $4) ON CONFLICT DO NOTHING`, [messageId, recipients, actor.system, actor.id]);
    await client.query(`INSERT INTO quotation_review_notifications (message_id, recipient_system, recipient_id)
      SELECT DISTINCT $1::uuid, 'avora', author_id FROM quotation_review_messages
      WHERE quote_id = $2 AND author_system = 'avora' AND NOT ($3 = 'avora' AND author_id = $4)
      ON CONFLICT DO NOTHING`, [messageId, quote.quote_id, actor.system, actor.id]);
    await client.query('COMMIT');
    return listMessages(req);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function listNotifications(req) {
  const actor = req.reviewActor;
  const { rows } = await db.pool.query(`SELECT n.id, n.is_read, m.quote_id, m.avora_quote_id, m.kind, m.author_name, m.body, m.created_at,
    COALESCE(q.quote_no, q.quote_id) AS quote_number, q.project_name
    FROM quotation_review_notifications n JOIN quotation_review_messages m ON m.id = n.message_id
    JOIN quotations q ON q.quote_id = m.quote_id
    WHERE n.recipient_system = $1 AND n.recipient_id = $2 ORDER BY m.created_at DESC LIMIT 100`, [actor.system, actor.id]);
  return rows;
}

async function markRead(req) {
  const actor = req.reviewActor;
  const id = req.params.id;
  if (id !== 'all' && !uuidPattern.test(id || '')) fail(400, 'Invalid notification.');
  await db.pool.query(`UPDATE quotation_review_notifications SET is_read = TRUE
    WHERE recipient_system = $1 AND recipient_id = $2 AND ($3 = 'all' OR id::text = $3)`, [actor.system, actor.id, id]);
  return { status: 'ok' };
}

async function unreadCounts(req) {
  const actor = req.reviewActor;
  const { rows } = await db.pool.query(`SELECT m.quote_id, COUNT(*)::int AS count
    FROM quotation_review_notifications n JOIN quotation_review_messages m ON m.id = n.message_id
    JOIN quotations q ON q.quote_id = m.quote_id
    WHERE n.recipient_system = $1 AND n.recipient_id = $2 AND NOT n.is_read
    GROUP BY m.quote_id`, [actor.system, actor.id]);
  return rows;
}

async function markQuoteRead(req) {
  const actor = req.reviewActor;
  const ids = req.body?.message_ids;
  if (!Array.isArray(ids) || !ids.every(id => typeof id === 'string' && uuidPattern.test(id))) {
    fail(400, 'Invalid review messages.');
  }
  const result = await db.pool.query(`UPDATE quotation_review_notifications n SET is_read = TRUE
    FROM quotation_review_messages m WHERE n.message_id = m.id AND m.quote_id = $1
      AND n.recipient_system = $2 AND n.recipient_id = $3 AND NOT n.is_read AND m.id = ANY($4::uuid[])`,
  [req.params.quoteId, actor.system, actor.id, ids]);
  return { marked_read: result.rowCount };
}

for (const routes of [router, bridge]) {
  routes.get('/quotes/:quoteId', handle(listMessages));
  routes.post('/quotes/:quoteId', handle(postMessage));
  routes.get('/notifications', handle(listNotifications));
  routes.patch('/notifications/:id', handle(markRead));
}

router.get('/notifications/unread-counts', handle(unreadCounts));
router.get('/notifications/quote-summary', handle(async req => {
  const actor = req.reviewActor;
  const { rows } = await db.pool.query(`SELECT m.quote_id, COUNT(*)::int AS total,
    COUNT(n.id) FILTER (WHERE NOT n.is_read)::int AS unread,
    BOOL_OR(m.state = 'required') AS revision_required
    FROM quotation_review_messages m
    JOIN quotations q ON q.quote_id = m.quote_id
    LEFT JOIN quotation_review_notifications n ON n.message_id = m.id
      AND n.recipient_system = $1 AND n.recipient_id = $2
    GROUP BY m.quote_id`, [actor.system, actor.id]);
  return rows;
}));
router.patch('/quotes/:quoteId/read', handle(markQuoteRead));

module.exports = { router, bridge, concernedStaff };
