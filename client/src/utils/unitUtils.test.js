import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseDimensionsFromSpecs,
  calculateMaterialMeasure,
  changeMaterialPieceCount,
  syncLedStripMeasure,
  getMaterialPieceEquation,
  isDimensionApplicable,
  getUnitEquationText
} from './unitUtils.js';
import { isLedStripItem, extractItemWattage } from './powerSupplyUtils.js';

test('parseDimensionsFromSpecs extracts width, height, and optional unit', () => {
  assert.deepEqual(parseDimensionsFromSpecs('48 x 48'), { width: 48, height: 48, dimUnit: null });
  assert.deepEqual(parseDimensionsFromSpecs('48" X 12"'), { width: 48, height: 12, dimUnit: 'in' });
  assert.deepEqual(parseDimensionsFromSpecs("8' x 4'"), { width: 8, height: 4, dimUnit: 'ft' });
  assert.deepEqual(parseDimensionsFromSpecs('1200mm x 600mm'), { width: 1200, height: 600, dimUnit: 'mm' });
  assert.equal(parseDimensionsFromSpecs('48 x '), null);
  assert.equal(parseDimensionsFromSpecs('3mm acrylic'), null);
});

test('material piece count multiplies total measure and recalculates consistently', () => {
  const original = { width: 48, height: 48, dim_unit: 'in', unit: 'SQFT', sqft: 16, rate: 149 };
  assert.equal(calculateMaterialMeasure(original), 16);
  const three = { ...original, ...changeMaterialPieceCount(original, 3) };
  assert.equal(three.sqft, 48);
  assert.equal(three.sqft * three.rate, 7152);
  assert.equal(getMaterialPieceEquation(three), '16 × 3 = 48 SQFT');
  assert.equal(calculateMaterialMeasure(three), 48);
  assert.equal(calculateMaterialMeasure({ ...three, width: 24 }), 24);
  assert.equal(changeMaterialPieceCount(three, 2).sqft, 32);
  assert.equal(changeMaterialPieceCount(three, 1).sqft, 16);
  assert.equal(calculateMaterialMeasure({ ...three, width: '', height: '' }), 48);
});

test('meter units do not require W and H dimensions and preserve manual meter quantity', () => {
  assert.equal(isDimensionApplicable('MTR'), false);
  assert.equal(isDimensionApplicable('SQFT'), true);
  assert.equal(getUnitEquationText('MTR', 5, 5, 'm'), '');
  assert.equal(calculateMaterialMeasure({ unit: 'MTR', width: 5, height: 5, dim_unit: 'm', sqft: 22 }), 22);
});

test('isLedStripItem and extractItemWattage support manual watts on LED strips', () => {
  assert.equal(isLedStripItem({ name: 'led strip white' }), true);
  assert.equal(isLedStripItem({ name: 'LED Power Supply 100W' }), false);
  assert.equal(isLedStripItem({ name: '3mm Acrylic Sheet' }), false);
  assert.equal(extractItemWattage({ name: 'led strip white', watts: 14 }), 14);
  assert.equal(extractItemWattage({ name: 'led strip white' }), 10);
});

test('meter LED strip specs and total quantity sync in both directions', () => {
  const strip = { name: 'LED Strip Blue 6.48 W', unit: 'MTR', description: '10', sqft: 8, rate: 64 };
  const fromLength = { ...strip, ...syncLedStripMeasure(strip, 'description') };
  assert.equal(fromLength.sqft, 10);
  assert.equal(fromLength.sqft * strip.rate, 640);
  assert.deepEqual(syncLedStripMeasure(strip, 'sqft'), { description: '8' });
  assert.equal(syncLedStripMeasure({ ...strip, description: '2.5 m', piece_count: 3 }, 'description').sqft, 7.5);
  assert.equal(syncLedStripMeasure({ ...fromLength, piece_count: 3 }, 'piece_count').sqft, 30);
  assert.equal(syncLedStripMeasure({ ...strip, sqft: 12, piece_count: 3 }, 'sqft').description, '4');
  assert.deepEqual(syncLedStripMeasure({ ...strip, description: 'White 9W' }, 'name', fromLength), { description: '10', sqft: 10 });
  assert.deepEqual(syncLedStripMeasure({ ...strip, description: '' }, 'description'), { sqft: '' });
  assert.deepEqual(syncLedStripMeasure({ ...strip, sqft: '' }, 'sqft'), { description: '' });
  assert.deepEqual(syncLedStripMeasure({ ...strip, description: '6.48 W' }, 'description'), {});
  assert.deepEqual(syncLedStripMeasure({ ...strip, name: 'Wire', description: '10' }, 'description'), {});
  assert.deepEqual(syncLedStripMeasure({ ...strip, unit: '5 MTR' }, 'description'), {});
});
