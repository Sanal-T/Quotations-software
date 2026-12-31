const { test } = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const db = require('../db');
const router = require('../routes/materials');

test('quotation rate edits preserve matching materials and add new names once', async t => {
  const catalog = new DatabaseSync(':memory:');
  t.after(() => catalog.close());
  catalog.exec(`
    CREATE TABLE materials (id INTEGER PRIMARY KEY, name TEXT, unit TEXT, default_rate REAL, category TEXT);
    CREATE TABLE custom_materials (id INTEGER PRIMARY KEY, name TEXT UNIQUE, unit TEXT, rate REAL, category TEXT);
    INSERT INTO materials VALUES (1, 'Wire', 'MTR', 35, 'Electrical');
  `);
  t.mock.method(db.pool, 'query', async (sql, args) => ({
    rows: catalog.prepare(sql.replace(/\$\d+/g, '?')).all(...args)
  }));
  const save = (name, rate, unit = 'NOS') => new Promise((resolve, reject) => {
    router.handle({ method: 'POST', url: '/quotation-rate', body: { name, rate, unit } }, {
      json: resolve, status: code => ({ json: body => reject(new Error(code + ' ' + body.error)) })
    }, reject);
  });
  assert.deepEqual(await save(' WIRE ', 40), {
    id: 1, name: 'Wire', unit: 'MTR', rate: 40, category: 'Electrical', is_custom: false
  });
  const added = await save('Tape', 10, 'RFT');
  assert.equal(added.is_custom, true);
  assert.deepEqual(await save(' tape ', 12.5), { ...added, rate: 12.5 });
  assert.equal((await save('Tape', null)).rate, 12.5);
  assert.equal((await save('Tape', 0)).rate, 0);
  await assert.rejects(save('Tape', -1), /400/);
  assert.equal(catalog.prepare('SELECT COUNT(*) AS n FROM custom_materials').get().n, 1);
});
