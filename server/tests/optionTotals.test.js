const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const { test } = require('node:test');
const ExcelJS = require('exceljs');
const JSZip = require('jszip');
const exportRoutes = require('../routes/export');
const quoteRoutes = require('../routes/quotes');
const db = require('../db');

test('version comparison follows products by id and identifies changed labour', () => {
  const { compare } = require('../services/quoteVersions');
  const product = qty => ({ id: 'p', title: 'Panel', expenses: {
    production_labour: { qty, rate: 200, amount: qty * 200 }
  } });
  const other = { id: 'q', title: 'Panel', expenses: {} };
  const snapshot = products => ({ options: JSON.stringify([{ id: 'a', products }]) });
  const changes = compare(snapshot([product(1), other]), snapshot([other, product(2)]));
  assert.deepEqual(changes.map(c => [c.before, c.after]), [[1, 2], [200, 400]]);
  assert.match(changes[0].field, /products 2 Panel › expenses › production labour › qty/);
});

async function generateDocument(format, data) {
  const route = exportRoutes.stack.find(layer => layer.route?.path === '/' + format);
  const handler = route.route.stack.at(-1).handle;
  const response = new PassThrough();
  const chunks = [];
  response.on('data', chunk => chunks.push(chunk));
  response.setHeader = () => {};
  response.send = buffer => response.end(buffer);
  response.status = code => {
    throw new Error('Export failed with HTTP ' + code);
  };
  await handler({ body: data }, response);
  return Buffer.concat(chunks);
}

test('Excel and Word use each option’s own subtotal and tax settings', async () => {
  const { recalculateQuoteTotals } = await import('../../client/src/utils/productUtils.js');
  const products = [116543, 129672].map((subtotal, index) => ({
    id: 'product-' + index,
    title: 'Signage',
    profit_percent: 0,
    material_items: [{ total: subtotal - 2400 }],
    expenses: [{ name: 'Transportation', amount: 2400 }]
  }));
  const options = products.map((product, index) => ({
    title: 'Option ' + (index + 1),
    products: [product],
    include_tax: true,
    gst_percent: index === 0 ? 18 : 5,
    custom_rounded_total: 116543,
    custom_amount_override: false,
    custom_adjustments: index === 0 ? [] : [{ amount: 100, type: 'subtract' }]
  }));
  const quote = recalculateQuoteTotals({
    quote_id: 'Option-Test',
    documentFormat: 'quotation',
    optionsViewMode: 'combined',
    products: [products[0]],
    options
  });
  assert.deepEqual(quote.options.map(option => option.grand_total), [137089, 135936]);

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await generateDocument('excel', quote));
  const excelTotals = [];
  workbook.worksheets[0].eachRow(row => {
    if (row.getCell(1).value === 'TOTAL AMOUNT (INCLUDING TAX)') {
      excelTotals.push(row.getCell(6).text.replace(/[^0-9.]/g, ''));
    }
  });
  assert.deepEqual(excelTotals, ['137089.00', '135936.00']);

  const zip = await JSZip.loadAsync(await generateDocument('docx', quote));
  const xml = await zip.file('word/document.xml').async('string');
  const document = xml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const wordTotals = [...document.matchAll(/TOTAL AMOUNT \(INCLUDING TAX\)\s*₹([\d,]+\.\d{2})/g)]
    .map(match => match[1].replaceAll(',', ''));
  assert.deepEqual(wordTotals, excelTotals);
});

test('official export takes its content from the approved database revision', async t => {
  const product = { id: 'original', title: 'Approved scope', profit_percent: 0, material_items: [{ total: 100 }] };
  const row = {
    id: 1,
    quote_id: 'Fixture',
    client_name: 'Approved client',
    row_revision: '12',
    approval_status: 'approved',
    grand_total: 118,
    rounded_total: 100,
    products: JSON.stringify([product]),
    options: JSON.stringify([{ products: [product], rounded_total: 100, grand_total: 118 }])
  };
  t.mock.method(db.pool, 'query', async () => ({ rows: [row] }));
  const route = exportRoutes.stack.find(layer => layer.route?.path === '/excel');
  const gate = route.route.stack[0].handle;
  const req = { body: { quote_id: 'Fixture', row_revision: '12', client_name: 'Other client', grand_total: 9000 } };
  let errorStatus;
  let released = false;
  const res = { status(code) { errorStatus = code; return this; }, json() {} };
  await gate(req, res, () => { released = true; });
  assert.equal(errorStatus, undefined);
  assert.equal(released, true);
  assert.equal(req.body.client_name, 'Approved client');
  assert.equal(req.body.grand_total, 118);

  row.grand_total = 9000;
  await gate(req, res, () => { released = true; });
  assert.equal(errorStatus, undefined);
  assert.equal(req.body.grand_total, 118);

  const approve = quoteRoutes.stack.find(layer => layer.route?.path === '/:id/approve').route.stack[0].handle;
  const otherRevision = { body: { row_revision: '11' }, params: { id: 'Fixture' }, staff: { department: 'Admin' } };
  await approve(otherRevision, res);
  assert.equal(errorStatus, 409);
});

test('quotation save recalculates duplicate charges before writing totals', async t => {
  const product = { id: 'p', title: 'Signage', profit_percent: 0, material_items: [{ total: 100 }] };
  const line = { id: 'p', title: 'Signage', amount: 100 };
  const req = { body: { quote_id: 'Fixture', grand_total: 236, products: [product], quotation_line_items: [line, { ...line }] } };
  let recordedTotal;
  t.mock.method(db, 'get', (sql, args, callback) => callback(null, { id: 1, row_revision: '1', approval_status: 'pending' }));
  t.mock.method(db, 'run', (sql, args, callback) => {
    const prefix = sql.slice(0, sql.indexOf('grand_total = ?'));
    recordedTotal = args[(prefix.match(/\?/g) || []).length];
    callback.call({ changes: 0 }, null);
  });
  const save = quoteRoutes.stack.find(layer => layer.route?.path === '/' && layer.route.methods.post).route.stack[0].handle;
  await save(req, { status() { return this; }, json() {} });
  assert.equal(recordedTotal, 118);
});


test('round-off eligibility comes from quotation creation and survives saves', async t => {
  const product = { id: 'p', title: 'Signage', profit_percent: 0, material_items: [{ total: 100 }] };
  const save = quoteRoutes.stack.find(layer => layer.route?.path === '/' && layer.route.methods.post).route.stack[0].handle;
  let existingRow;
  let savedOptions;
  t.mock.method(db, 'get', (sql, args, callback) => callback(null, existingRow));
  t.mock.method(db, 'run', (sql, args, callback) => {
    const options = args.filter(value => typeof value === 'string' && value.startsWith('[') && value.includes('"round_client_total"'))
      .map(value => JSON.parse(value)).find(value => value[0]?.products);
    if (options) savedOptions = options;
    callback.call({ changes: 0 }, null);
  });
  t.mock.method(db, 'all', (sql, args, callback) => callback(null, []));
  const response = { status() { return this; }, json() {} };
  const submit = roundClientTotal => save({
    body: { quote_id: 'Fixture', products: [product], round_client_total: roundClientTotal }
  }, response);

  existingRow = { id: 1, approval_status: 'rejected', options: '[]' };
  await submit(true);
  assert.equal(savedOptions[0].round_client_total, false);

  existingRow.options = JSON.stringify([{ round_client_total: true }]);
  await submit(false);
  assert.equal(savedOptions[0].round_client_total, true);

  existingRow = undefined;
  savedOptions = undefined;
  await submit(false);
  assert.equal(savedOptions[0].round_client_total, true);
});


test('filing an approved quotation updates only vault membership and rejects stale revisions', async t => {
  const approved = { id: 11, quote_id: 'Approved', row_revision: '10', approval_status: 'approved', grand_total: 118 };
  const save = quoteRoutes.stack.find(layer => layer.route?.path === '/' && layer.route.methods.post).route.stack[0].handle;
  let writes = 0;
  t.mock.method(db, 'get', (sql, args, callback) => {
    if (sql.startsWith('SELECT')) return callback(null, approved);
    assert.match(sql, /SET saved_to_vault = 1\s+WHERE id = \? AND xmin::text = \?/);
    assert.deepEqual(args, [11, '10']);
    writes++;
    callback(null, { ...approved, saved_to_vault: 1, row_revision: '11' });
  });
  t.mock.method(db, 'all', (sql, args, callback) => callback(null, []));
  t.mock.method(db, 'run', () => {});
  const req = { staff: { name: 'Test' }, body: { ...approved, vault_only: true, grand_total: 999 } };
  const res = { status(code) { this.code = code; return this; }, json(data) { this.data = data; } };
  await save(req, res);
  assert.equal(res.data.saved_to_vault, true);
  assert.equal(res.data.grand_total, 118);
  req.body.row_revision = '9';
  await save(req, res);
  assert.equal(res.code, 409);
  assert.equal(writes, 1);
});
