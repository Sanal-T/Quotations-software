import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseDimensionsFromSpecs,
  calculateMaterialMeasure,
  changeMaterialPieceCount,
  multiplyMaterialMeasure,
  getMaterialPieceCount,
  syncMeterMeasure,
  getMaterialPieceEquation,
  isDimensionApplicable,
  getUnitEquationText
} from './unitUtils.js';
import { isLedStripItem, extractItemWattage, estimateMaterialName } from './powerSupplyUtils.js';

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

test('trim cap channel length, pieces and quantity stay in sync without replacing text specs', () => {
  const channel = { name: '60 mm trim cap aluminium channel', unit: 'MTR', description: '50', piece_count: 1, sqft: 0, rate: 68 };
  const measured = syncMeterMeasure(channel, 'description');
  assert.equal(measured.sqft, 50);
  assert.equal(measured.sqft * channel.rate, 3400);
  assert.equal(syncMeterMeasure({ ...channel, piece_count: 2 }, 'piece_count').sqft, 100);
  assert.equal(syncMeterMeasure({ ...channel, piece_count: 2, sqft: 60 }, 'sqft').description, '30');
  assert.deepEqual(syncMeterMeasure({ ...channel, description: '60 mm', sqft: 50 }, 'sqft'), {});
  assert.deepEqual(syncMeterMeasure({ ...channel, description: '50 mm' }, 'description', channel), { sqft: '' });
  assert.deepEqual(syncMeterMeasure({ ...channel, unit: 'SQ.MTR' }, 'description'), {});
});

test('LED layers and measured metres stay independent, including legacy length descriptions', () => {
  const strip = { name: 'LED Strip Green 5.4 W', unit: 'MTR', description: '60', sqft: 60, rate: 64 };
  const layered = { ...strip, layer_count: 3 };
  assert.equal(estimateMaterialName(layered), 'LED Strip Green 5.4 W\n(3 layers)');
  assert.equal(estimateMaterialName({ ...strip, layer_count: '1' }), 'LED Strip Green 5.4 W\n(1 layer)');
  assert.equal(estimateMaterialName(strip), strip.name);
  assert.equal(estimateMaterialName({ ...layered, name: 'Wire' }), 'Wire');
  for (const field of ['layer_count', 'name', 'unit', 'piece_count', 'description']) {
    assert.deepEqual(syncMeterMeasure(layered, field, strip), {});
  }
  const edited = { ...layered, sqft: 11.5 };
  assert.deepEqual(syncMeterMeasure(edited, 'sqft', layered), {});
  assert.equal(edited.sqft * edited.rate, 736);
  assert.equal(edited.layer_count, 3);
  const twoPieces = { ...edited, ...changeMaterialPieceCount(edited, 2) };
  assert.equal(twoPieces.sqft, 23);
  assert.equal(multiplyMaterialMeasure(twoPieces.sqft, 1 / getMaterialPieceCount(twoPieces)), 11.5);
  assert.equal(multiplyMaterialMeasure('4.25', getMaterialPieceCount(twoPieces)), 8.5);
  assert.equal(twoPieces.layer_count, 3);
  assert.deepEqual(syncMeterMeasure({ ...strip, name: 'Wire' }, 'description'), {});
  assert.deepEqual(syncMeterMeasure({ ...strip, name: 'Channel', unit: '5 MTR' }, 'description'), {});
});

test('orderMaterialsSsBeforeAcpTray places SS rows above ACP tray without reordering other rows', async () => {
  const { orderMaterialsSsBeforeAcpTray, getEstimateMaterials, getEstimateExpenses, compareLabourCharges } = await import('./estimateBoq.js');

  const quote500Opt2 = [
    { name: '3 mm acp tray' },
    { name: 'SS mirror gold' },
    { name: 'Paper drawing' },
    { name: 'Silicon - 12 m/ curve length' }
  ];
  assert.deepEqual(
    orderMaterialsSsBeforeAcpTray(quote500Opt2).map(m => m.name),
    ['SS mirror gold', '3 mm acp tray', 'Paper drawing', 'Silicon - 12 m/ curve length']
  );

  const presetMats = [
    { name: '3 mm led special' },
    { name: '3 mm acp tray' },
    { name: 'SS mirror silver 40mm projection' },
    { name: 'SS brush gold 40mm projection' },
    { name: 'led strip warm' }
  ];
  assert.deepEqual(
    getEstimateMaterials({ material_items: presetMats }).map(m => m.name),
    ['3 mm led special', 'SS mirror silver 40mm projection', 'SS brush gold 40mm projection', '3 mm acp tray', 'led strip warm']
  );

  const alreadyOrdered = [{ name: 'SS mirror gold' }, { name: '3 mm acp tray' }];
  assert.equal(orderMaterialsSsBeforeAcpTray(alreadyOrdered), alreadyOrdered);

  const expenses = {
    cnc_cutting_charge: { name: 'CNC Cutting Charge', qty: 32, rate: 15, amount: 480 },
    errection_labour: { name: 'errection labour', qty: 3, rate: 1500, amount: 4500 },
    transportation_charges: { name: 'Transportation', qty: 10, rate: 40, amount: 400 },
    channel_bending_charge: { name: 'Channel Bending Charge', qty: 30, rate: 10, amount: 300 },
    production_labour: { name: 'Labour Charge (Default)', qty: 1, rate: 9000, amount: 9000 }
  };
  assert.deepEqual(
    getEstimateExpenses({ expenses }).map(e => e.name),
    ['CNC Cutting Charge', 'Channel Bending Charge', 'Labour Charge', 'errection labour', 'Transportation']
  );
  assert.ok(compareLabourCharges({ key: 'production_labour', name: 'Labour Charge (Default)' }, { key: 'errection_labour', name: 'errection labour' }) < 0);
});
