const db = require('../db');

function parse(value) {
  return typeof value === 'string' && /^[\[{]/.test(value.trim()) ? JSON.parse(value) : value;
}

function fields(snapshot) {
  const result = new Map();
  function visit(value, key, label) {
    if (Array.isArray(value)) {
      const seen = new Set();
      value.forEach((row, i) => {
        let id = row?.id ?? i;
        if (seen.has(id)) id = String(id) + '#' + i;
        seen.add(id);
        const title = row?.title || row?.name || row?.option_key || '';
        const position = label + ' ' + (i + 1);
        visit(row, key + '/' + id, title && title !== position ? position + ' ' + title : position);
      });
    } else if (value && typeof value === 'object') {
      for (const [field, child] of Object.entries(value)) {
        if (['id','images','mockup_image','frame_images','activeProductIndex','updated_at','created_at'].includes(field)) continue;
        const name = field.replaceAll('_', ' ');
        visit(child, key + '/' + field, label ? label + ' › ' + name : name);
      }
    } else {
      result.set(key, { label, value: value ?? '' });
    }
  }
  const { options, products, quotation_line_items, material_items, expenses, frame_items, ...header } = snapshot;
  visit(header, 'header', 'Quotation');
  const proposals = parse(options);
  if (proposals?.length) visit(proposals, 'options', 'Option');
  else if (parse(products)?.length) visit(parse(products), 'products', 'Product');
  else visit({ material_items: parse(material_items), expenses: parse(expenses), frame_items: parse(frame_items) }, 'boq', 'BOQ');
  visit(parse(quotation_line_items), 'lines', 'Client line');
  return result;
}

function compare(before, after) {
  const a = fields(before), b = fields(after);
  const changes = [];
  for (const key of new Set([...a.keys(), ...b.keys()])) {
    const from = a.get(key), to = b.get(key);
    if (String(from?.value ?? '') === String(to?.value ?? '')) continue;
    changes.push({ field: (to || from).label, before: from?.value, after: to?.value });
  }
  const isInput = row => / › (expenses|material items|frame items) ›? ?/.test(row.field);
  return changes.sort((a, b) => Number(isInput(b)) - Number(isInput(a)));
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
    const { rows } = await db.pool.query(`
      SELECT v.version, ${comparing ? 'v.snapshot' : `v.saved_at, v.actor, v.operation,
        v.snapshot->>'rounded_total' AS total, v.snapshot->>'active_option_index' AS option_index`}
      FROM quotation_versions v JOIN quotations q ON q.id = v.quotation_id
      WHERE q.quote_id = $1 ${comparing ? 'AND v.version = ANY($2::bigint[])' : ''}
      ORDER BY v.version DESC`, params);
    if (!comparing) return res.json(rows);
    const find = id => rows.find(r => String(r.version) === id)?.snapshot;
    if (!find(from) || !find(to)) return res.status(404).json({ error: 'Version unavailable.' });
    res.json(compare(find(from), find(to)));
  } catch (error) {
    console.error('Quotation history failed', error.message);
    res.status(500).json({ error: 'Cannot load saved versions.' });
  }
}

module.exports = { compare, versions };
