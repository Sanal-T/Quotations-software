const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { setSession, logout } = require('../services/staffSession');

test('OTP throttle rejects a burst without blocking another client', () => {
  const limit = require('../services/authLimit');
  function attempt(ip) {
    let status;
    const response = {
      set(name, value) { assert.equal(name, 'Retry-After'); assert.ok(Number(value) > 0); },
      status(code) { status = code; return this; }, json() {}
    };
    limit({ ip, method: 'POST', path: '/send-otp' }, response, () => { status = 200; });
    return status;
  }
  for (let i = 0; i < 10; i++) assert.equal(attempt('client-a'), 200);
  assert.equal(attempt('client-a'), 429);
  assert.equal(attempt('client-b'), 200);
});

test('HTTPS deployment marks session creation and removal secure behind the proxy', t => {
  const previous = process.env.SECURE_COOKIES;
  t.after(() => {
    if (previous === undefined) delete process.env.SECURE_COOKIES;
    else process.env.SECURE_COOKIES = previous;
  });
  process.env.SECURE_COOKIES = 'true';
  const req = { headers: {}, secure: false };
  setSession(req, { cookie(name, token, options) {
    assert.equal(options.secure, true);
    assert.equal(options.httpOnly, true);
    req.headers.cookie = name + '=' + token;
  } }, { id: 1 });
  logout(req, { clearCookie(name, options) { assert.equal(options.secure, true); }, sendStatus() {} });
});
const db = require('../db');
const { router, bridge, concernedStaff } = require('../routes/quotationReviews');

const manager = { system: 'avora', id: randomUUID(), name: 'Manager' };
const estimator = { system: 'quotation', id: '2', name: 'Cost Manager' };
const users = [{ id: 1, name: 'Assigned Designer', department: 'Designers' },
  { id: 2, name: 'Cost Manager', department: 'Cost Managers' },
  { id: 3, name: 'Other Estimator', department: 'Cost Managers' },
  { id: 4, name: 'Unrelated Staff', department: 'Sales' },
  { id: 5, name: 'Front Officer', department: 'Front Office' }];

test('review recipients follow quotation and option assignments', () => {
  const quote = { designer_name: 'Assigned Designer', estimator_name: 'Cost Manager' };
  assert.deepEqual(concernedStaff(quote, [], users, true), ['1', '2', '5']);
  assert.deepEqual(concernedStaff({ designer_name: 'Assigned Designer' }, [], users, true), ['1', '2', '3', '5']);
  assert.deepEqual(concernedStaff(quote, [{ estimator_name: 'Other Estimator' }], users, true), ['1', '2', '3', '5']);
});

test('AVORA review bridge rejects unauthenticated requests', () => {
  const authenticate = bridge.stack[0].handle;
  const response = { status(code) { this.code = code; return this; }, json(body) { this.body = body; } };
  authenticate({ get: () => undefined }, response, () => assert.fail('Unauthenticated bridge request passed'));
  assert.equal(response.code, 401);
});

function endpoint(routes, method, path) {
  return routes.stack.find(layer => layer.route?.path === path && layer.route.methods[method]).route.stack[0].handle;
}

async function invoke(handler, actor, params, body = {}) {
  const response = { code: 200, status(code) { this.code = code; return this; }, json(value) { this.body = value; } };
  await handler({ reviewActor: actor, params, body }, response);
  return response;
}

test('PostgreSQL review workflow saves comments, revisions, replies and notifications', { skip: process.env.REVIEW_DB_TEST !== '1' }, async t => {
  const connection = await db.pool.connect();
  const schema = `review_test_${randomUUID().replace(/-/g, '')}`;
  try {
    await connection.query('BEGIN');
    await connection.query(`CREATE SCHEMA ${schema}`);
    await connection.query(`SET LOCAL search_path TO ${schema}, pg_catalog`);
    await connection.query(`CREATE TABLE quotations (id integer PRIMARY KEY, quote_id text UNIQUE, quote_no text,
      project_name text, designer_name text, estimator_name text, options text, active_option_index integer,
      quote_version integer, approval_status text, revision_option_id text, additional_revision_option_ids jsonb DEFAULT '[]'::jsonb, edit_request jsonb, is_locked integer,
      approved_by text, approved_at timestamptz, approval_notes text, status text, updated_at timestamptz)`);
    await connection.query('CREATE TABLE users (id integer, name text, department text)');
    await connection.query(`CREATE TABLE quotation_activity_logs (quote_id text, user_name text, user_designation text,
      user_department text, action_type text, action_summary text, details text)`);
    for (const user of users) await connection.query('INSERT INTO users VALUES ($1,$2,$3)', [user.id, user.name, user.department]);
    const options = JSON.stringify([{ id: 'a', title: 'Option A' }, { id: 'b', title: 'Option B' }]);
    await connection.query(`INSERT INTO quotations (id, quote_id, quote_no, project_name, designer_name, estimator_name, options,
      active_option_index, quote_version, approval_status, is_locked, status) VALUES (1, 'test', 'test-V1', 'Fixture',
      'Assigned Designer', 'Cost Manager', $1, 0, 1, 'approved', 0, 'Forwarded to Front Office')`, [options]);
    t.mock.method(db.pool, 'query', (sql, values) => connection.query(sql.replace(/^BEGIN;\s*/, '').replace(/\s*COMMIT;\s*$/, ''), values));
    t.mock.method(db.pool, 'connect', async () => ({
      query(sql, values) {
        if (sql === 'BEGIN') return connection.query('SAVEPOINT review_call');
        if (sql === 'COMMIT') return connection.query('RELEASE SAVEPOINT review_call');
        if (sql === 'ROLLBACK') return connection.query('ROLLBACK TO SAVEPOINT review_call');
        return connection.query(sql, values);
      },
      release() {},
    }));
    const postManager = endpoint(bridge, 'post', '/quotes/:quoteId');
    const postStaff = endpoint(router, 'post', '/quotes/:quoteId');
    const noticeStaff = endpoint(router, 'get', '/notifications');
    const noticeManager = endpoint(bridge, 'get', '/notifications');
    const markRead = endpoint(router, 'patch', '/notifications/:id');
    const listThread = endpoint(router, 'get', '/quotes/:quoteId');
    const counts = endpoint(router, 'get', '/notifications/unread-counts');
    const markQuoteRead = endpoint(router, 'patch', '/quotes/:quoteId/read');
    const params = { quoteId: 'test' };
    const comment = { message_id: randomUUID(), kind: 'comment', body: 'Please verify the estimate.', avora_quote_id: randomUUID() };
    assert.equal((await invoke(postManager, manager, params, comment)).code, 200);
    assert.equal((await invoke(postManager, manager, params, comment)).body.length, 1);
    assert.equal((await invoke(noticeStaff, estimator, {})).body.length, 1);
    assert.equal((await invoke(noticeStaff, { ...estimator, id: '5' }, {})).body.length, 1);
    const reviewSummary = endpoint(router, 'get', '/notifications/quote-summary');
    assert.deepEqual((await invoke(reviewSummary, { ...estimator, id: '5' }, {})).body,
      [{ quote_id: 'test', total: 1, unread: 1, revision_required: null }]);
    assert.equal((await invoke(noticeStaff, { ...estimator, id: '4' }, {})).body.length, 0);
    assert.deepEqual((await invoke(counts, estimator, {})).body, [{ quote_id: 'test', count: 1 }]);
    const request = { ...comment, message_id: randomUUID(), kind: 'revision', body: 'Fix the second option.', option_index: 1, row_revision: 'stale' };
    assert.equal((await invoke(postStaff, estimator, params, request)).code, 403);
    assert.equal((await invoke(postManager, manager, params, request)).code, 409);
    request.row_revision = (await connection.query("SELECT xmin::text AS rev FROM quotations WHERE quote_id = 'test'")).rows[0].rev;
    assert.equal((await invoke(postManager, manager, params, request)).code, 200);
    const updated = (await connection.query("SELECT * FROM quotations WHERE quote_id='test'")).rows[0];
    assert.equal(updated.approval_status, 'rejected');
    assert.equal(updated.revision_option_id, 'b');
    assert.equal(updated.options, options);
    assert.doesNotMatch(updated.approval_notes, /Fix the second option/);
    assert.equal((await connection.query('SELECT count(*)::int AS count FROM quotation_activity_logs')).rows[0].count, 1);
    assert.equal((await invoke(postManager, manager, params, request)).body.length, 2);
    assert.equal((await invoke(postStaff, estimator, params, { message_id: randomUUID(), kind: 'comment', body: 'Working on it.' })).code, 200);
    assert.equal((await invoke(noticeManager, manager, {})).body.length, 1);
    await connection.query("SELECT set_config('app.quote_actor', $1, true)", [JSON.stringify(estimator)]);
    await connection.query("UPDATE quotations SET quote_version=2, approval_status='pending' WHERE quote_id='test'");
    const messages = (await connection.query('SELECT kind, state FROM quotation_review_messages')).rows;
    assert.equal(messages.find(message => message.kind === 'revision').state, 'submitted');
    assert.equal(messages.filter(message => message.kind === 'resubmitted').length, 1);
    assert.equal((await invoke(noticeManager, manager, {})).body.length, 2);
    await connection.query("UPDATE quotations SET approval_status='approved', revision_option_id=NULL WHERE quote_id='test'");
    assert.equal((await connection.query("SELECT state FROM quotation_review_messages WHERE kind='revision'")).rows[0].state, 'approved');
    const staffNotifications = (await invoke(noticeStaff, estimator, {})).body;
    assert.equal(staffNotifications.length, 2);
    assert.equal((await invoke(markRead, estimator, { id: staffNotifications[0].id })).code, 200);
    assert.equal((await invoke(noticeStaff, estimator, {})).body.filter(item => !item.is_read).length, 1);
    const seenIds = (await invoke(listThread, estimator, params)).body.filter(message => message.is_unread).map(message => message.id);
    assert.equal(seenIds.length, 1);
    await connection.query(`INSERT INTO quotations (id, quote_id, quote_no, designer_name, estimator_name)
      VALUES (2, 'other', 'other-V1', 'Assigned Designer', 'Cost Manager')`);
    const otherComment = { ...comment, message_id: randomUUID() };
    assert.equal((await invoke(postManager, manager, { quoteId: 'other' }, otherComment)).code, 200);
    assert.equal((await invoke(postManager, manager, params, { ...comment, message_id: randomUUID() })).code, 200);
    assert.equal((await invoke(markQuoteRead, estimator, { quoteId: 'other' }, { message_ids: seenIds })).body.marked_read, 0);
    assert.equal((await invoke(markQuoteRead, estimator, params, { message_ids: seenIds })).body.marked_read, 1);
    const remaining = (await invoke(counts, estimator, {})).body.sort((a, b) => a.quote_id.localeCompare(b.quote_id));
    assert.deepEqual(remaining, [{ quote_id: 'other', count: 1 }, { quote_id: 'test', count: 1 }]);
    const designerCounts = (await invoke(counts, { ...estimator, id: '1' }, {})).body;
    assert.equal(designerCounts.find(row => row.quote_id === 'test').count, 4);
  } finally {
    await connection.query('ROLLBACK');
    connection.release();
    await db.pool.end();
  }
});
