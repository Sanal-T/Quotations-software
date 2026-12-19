const db = require('../db');

function parse(value) {
  return typeof value === 'string' && /^[\[{]/.test(value.trim()) ? JSON.parse(value) : value;
}

function rows(value) {
  const parsed = parse(value);
  return Array.isArray(parsed) ? parsed : [];
}

function eachRow(items, visit) {
  const seen = new Set();
  items.forEach((item, index) => {
    if (!item) return;
    const id = String(item.id ?? item.key ?? index);
    const key = seen.has(id) ? id + '/' + index : id;
    seen.add(id);
    visit(item, key, index);
  });
}

function fields(snapshot) {
  const result = new Map();
  const add = (key, label, value) => {
    if (value != null && value !== '') result.set(key, { label, value });
  };
  const list = (key, label, source, kind) => {
    const parsed = parse(source);
    const items = kind === 'Labour' && parsed && !Array.isArray(parsed)
      ? Object.entries(parsed).map(([name, item]) => typeof item === 'object' && item !== null
        ? { ...item, key: name }
        : { key: name, amount: item })
      : rows(parsed);
    eachRow(items, (item, id) => {
      const name = item.name || item.title || item.key?.replaceAll('_', ' ');
      if (kind === 'Material' && !name) return;
      add(key + '/' + id, label + ' › ' + (name || kind), {
        Item: name,
        Size: item.description || item.size || (item.width > 0 && item.height > 0
          ? item.width + ' × ' + item.height + (item.dim_unit ? ' ' + item.dim_unit : '') : undefined),
        Unit: item.unit == null ? undefined : String(item.unit).trim().toUpperCase(),
        Qty: item.qty ?? item.sqft,
        Rate: item.rate,
        Amount: item.cost ?? item.amount ?? item.total
      });
    });
  };

  const product = (item, key, label) => {
    add(key + '/title', label + ' › Name', item.title);
    add(key + '/specification', label + ' › Specification', item.specification);
    add(key + '/quantity', label + ' › Quantity', item.quantity);
    list(key + '/material', label, item.material_items, 'Material');
    list(key + '/labour', label, item.expenses, 'Labour');
    list(key + '/frame', label, item.frame_items, 'Frame');
    add(key + '/design', label + ' › Design charge %', item.design_transport_percent);
    add(key + '/service', label + ' › Service charge %', item.service_charge_percent);
    add(key + '/frame-margin', label + ' › Frame margin %', item.frame_margin_percent);
  };

  const option = (item, key, label) => {
    const products = rows(item.products);
    if (products.length) {
      eachRow(products, (p, id, index) => {
        const name = p.title || 'Product ' + (index + 1);
        product(p, key + '/product/' + id, label ? label + ' › ' + name : name);
      });
    } else {
      product(item, key + '/product', label || 'Estimate');
    }
    const name = label || 'Quotation';
    eachRow(rows(item.quotation_line_items), (line, id, index) => {
      const manual = line.is_manual || line.is_custom_item;
      if (!manual && !line.manual_price && line.follows_product_title !== false) return;
      add(key + '/client/' + id, name + ' › Client line › ' + (line.title || (index + 1)), {
        Item: manual || line.follows_product_title === false ? line.title : undefined,
        Specification: manual ? line.specification : undefined,
        Qty: manual || line.manual_price ? line.quantity : undefined,
        Amount: manual || line.manual_price ? line.amount : undefined
      });
    });
    eachRow(rows(item.custom_adjustments), (adjustment, id) => add(
      key + '/adjustment/' + id, name + ' › Adjustment',
      { Item: adjustment.label, Type: adjustment.type, Amount: adjustment.amount }
    ));
    add(key + '/round-off', name + ' › Round-off', item.round_client_total == null
      ? undefined : item.round_client_total ? 'Enabled' : 'Disabled');
    add(key + '/gst', name + ' › GST %', item.include_tax === false ? 'Excluded' : item.gst_percent);
    add(key + '/total', name + ' › Quoted total', item.rounded_total ?? item.grand_total);
  };

  add('project', 'Project', snapshot.project_name);
  add('client', 'Client', snapshot.client_name);
  add('site', 'Site address', snapshot.site_address);
  add('terms', 'Terms and conditions', snapshot.terms_conditions);
  const options = rows(snapshot.options);
  if (options.length) {
    eachRow(options, (item, id, index) => option(item, 'option/' + id, item.title || 'Option ' + (index + 1)));
  } else {
    option(snapshot, 'quotation', '');
  }
  return result;
}

function compare(before, after) {
  const a = fields(before), b = fields(after);
  const changes = [];
  const totals = [];
  const equal = (left, right) => String(left ?? '') === String(right ?? '');
  for (const key of new Set([...a.keys(), ...b.keys()])) {
    const from = a.get(key), to = b.get(key);
    const label = (to || from).label;
    const left = from?.value, right = to?.value;
    if (typeof (right ?? left) !== 'object') {
      if (equal(left, right)) continue;
      const row = { field: label, before: left, after: right };
      if (key.endsWith('/total')) totals.push({ ...row, kind: 'total' });
      else changes.push(row);
      continue;
    }

    const keys = Object.keys(right || left);
    const changed = keys.filter(field => !equal(left?.[field], right?.[field]));
    const lineAmountMatches = value => value?.Amount != null
      && Math.abs(Number(value.Amount) - Number(value.Qty) * Number(value.Rate)) < 0.005;
    if (left && right && lineAmountMatches(left) && lineAmountMatches(right)
      && (changed.includes('Qty') || changed.includes('Rate'))) {
      // The quantity or rate explains the recalculated line amount.
      const amount = changed.indexOf('Amount');
      if (amount !== -1) changed.splice(amount, 1);
    }
    if (!changed.length) continue;
    if ((!left || !right) && changed.length > 1 && keys.includes('Qty')) {
      // The item name is already the row label.
      const name = changed.indexOf('Item');
      if (name !== -1) changed.splice(name, 1);
    }
    const describe = value => changed.filter(field => value?.[field] != null && value[field] !== '')
      .map(field => field + ' ' + value[field]).join(' · ') || undefined;
    changes.push({
      field: label, before: describe(left), after: describe(right),
      ...(!left ? { kind: 'added' } : !right ? { kind: 'removed' } : {})
    });
  }
  return [...changes, ...totals];
}

async function versions(req, res) {
  const { from, to } = req.query;
  const comparing = from !== undefined || to !== undefined;
  if (comparing && ![from, to].every(v => typeof v === 'string' && /^\d{1,16}$/.test(v))) {
    return res.status(400).json({ error: 'Select two versions.' });
  }
  const params = [req.params.id];
  if (comparing) params.push([from, to]);
  try {
    if (!comparing) {
      const { rows } = await db.pool.query(`
        WITH saved AS (
          SELECT v.quotation_id, v.version, v.saved_at, v.actor, v.operation,
            v.snapshot->>'rounded_total' AS total, v.snapshot->>'active_option_index' AS option_index,
            v.snapshot->>'quote_no' AS quote_no,
            v.snapshot - ARRAY['updated_at', 'created_at', 'active_option_index', 'status',
              'approval_status', 'approved_at', 'approved_by', 'approval_notes', 'revision_option_id', 'additional_revision_option_ids', 'edit_request',
              'saved_to_vault', 'is_locked', 'locked_at', 'locked_by', 'lock_reason'] AS content
          FROM quotation_versions v JOIN quotations q ON q.id = v.quotation_id
          WHERE q.quote_id = $1 AND v.operation <> 'DELETE'
            AND v.actor->>'autosave' IS DISTINCT FROM 'true'
        ), compared AS (
          SELECT *, lag(content) OVER (PARTITION BY quotation_id ORDER BY version) AS prior_content
          FROM saved
        )
        SELECT version, saved_at, actor, operation, total, option_index, quote_no
        FROM compared WHERE content IS DISTINCT FROM prior_content
        ORDER BY version DESC`, params);
      return res.json(rows);
    }
    const { rows } = await db.pool.query(`
      SELECT v.version, v.snapshot
      FROM quotation_versions v JOIN quotations q ON q.id = v.quotation_id
      WHERE q.quote_id = $1 AND v.version = ANY($2::bigint[])`, params);
    const find = id => rows.find(r => String(r.version) === id)?.snapshot;
    if (!find(from) || !find(to)) return res.status(404).json({ error: 'Version unavailable.' });
    res.json(compare(find(from), find(to)));
  } catch (error) {
    console.error('Quotation history failed', error.message);
    res.status(500).json({ error: 'Cannot load saved versions.' });
  }
}

async function savedVersion(req, res, formatQuotation) {
  const { id, version } = req.params;
  if (!/^\d{1,18}$/.test(version)) return res.status(400).json({ error: 'Invalid version.' });
  try {
    const { rows: [saved] } = await db.pool.query(`
      SELECT v.saved_at, v.snapshot
      FROM quotation_versions v JOIN quotations q ON q.id = v.quotation_id
      WHERE q.quote_id = $1 AND v.version = $2 AND v.operation <> 'DELETE'`, [id, version]);
    if (!saved) return res.status(404).json({ error: 'Version unavailable.' });
    res.json({ quotation: formatQuotation(saved.snapshot), saved_at: saved.saved_at });
  } catch (error) {
    console.error('Saved quotation failed', error.message);
    res.status(500).json({ error: 'Cannot load saved quotation.' });
  }
}

async function eventVersion(req, res, formatQuotation) {
  const { id, eventId } = req.params;
  if (!/^\d{1,18}$/.test(eventId)) return res.status(400).json({ error: 'Invalid history entry.' });
  try {
    const { rows: [log] } = await db.pool.query(
      'SELECT action_type, details, created_at FROM quotation_activity_logs WHERE quote_id = $1 AND id = $2',
      [id, eventId]
    );
    if (!log) return res.status(404).json({ error: 'History entry unavailable.' });

    let details = {};
    try {
      details = parse(log.details) || {};
    } catch {
      // Older entries can contain free text.
    }
    const activityId = details.activity_id;
    const legacy = !activityId;
    if (legacy && (!details.status || !['CREATED', 'EDITED', 'STATUS_CHANGE'].includes(log.action_type))) {
      return res.json({ quotation: null });
    }

    // Legacy logs have no shared ID. Require one matching save immediately before the log.
    const { rows } = await db.pool.query(`
      SELECT v.quotation_id, v.version, v.saved_at, v.snapshot
      FROM quotation_versions v
      JOIN quotations q ON q.id = v.quotation_id
      WHERE q.quote_id = $1 AND ${legacy ? `
        v.actor->>'activity_id' IS NULL
        AND v.operation = $2
        AND v.saved_at BETWEEN $3::timestamptz - interval '1 second' AND $3::timestamptz
        AND v.snapshot->>'status' = $4
        AND ($5::text IS NULL OR v.snapshot->>'project_name' = $5)
        AND ($6::text IS NULL OR v.snapshot->>'client_name' = $6)`
      : "v.actor->>'activity_id' = $2"}
      LIMIT 2`, legacy
        ? [id, log.action_type === 'CREATED' ? 'INSERT' : 'UPDATE', log.created_at, details.status,
          details.project_name ?? null, details.client_name ?? null]
        : [id, activityId]);
    if (rows.length !== 1) return res.json({ quotation: null });

    const [saved] = rows;
    const { rows: [previous] } = await db.pool.query(`
      SELECT snapshot FROM quotation_versions
      WHERE quotation_id = $1 AND version < $2 AND operation <> 'DELETE'
        AND actor->>'autosave' IS DISTINCT FROM 'true'
      ORDER BY version DESC LIMIT 1`, [saved.quotation_id, saved.version]);
    res.json({
      quotation: formatQuotation(saved.snapshot),
      saved_at: saved.saved_at,
      legacy,
      changes: previous ? compare(previous.snapshot, saved.snapshot) : null
    });
  } catch (error) {
    console.error('Quotation event history failed', error.message);
    res.status(500).json({ error: 'Cannot load saved quotation.' });
  }
}

module.exports = { compare, versions, savedVersion, eventVersion };
