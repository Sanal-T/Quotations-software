import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadQuoteForEditing } from './optionRevision.js';
import { presetMaterialRate } from './presetUtils.js';

test('new rows use current catalog prices while saved quotations keep their rates and totals', () => {
  const item = { name: 'Wire', unit: 'MTR', rate: 35, sqft: 2, total: 70 };
  const saved = { quote_id: 501, products: [{ material_items: [item], profit_percent: 0 }] };
  const catalog = [{ name: ' WIRE ', unit: 'MTR', default_rate: 40, is_custom: false }];
  assert.equal(presetMaterialRate(item, [], catalog, 0), 40);
  const reopened = loadQuoteForEditing(saved);
  assert.equal(reopened.material_items[0].rate, 35);
  assert.equal(reopened.rounded_total, 70);
  assert.equal(presetMaterialRate(item, reopened.material_items, catalog, 0), 35);
  assert.equal(presetMaterialRate(item, [item, { ...item, rate: 0 }], catalog, 1), 0);
  assert.equal(presetMaterialRate(item, [], [{ ...catalog[0], is_custom: true, is_direct: true, default_rate: 0 }], 0), 0);
  assert.equal(presetMaterialRate({ ...item, unit: 'NOS' }, [], catalog, 0), 35);
});
