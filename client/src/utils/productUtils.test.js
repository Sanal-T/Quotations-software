import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cloneOptionWithSpecs, getQuotationLineItems, getQuotationSubtotal, getQuotationTotals, recalculateProductTotals, recalculateQuoteTotals } from './productUtils.js';

const first = { id: 'first', title: 'Signage', profit_percent: 0, material_items: [{ total: 100 }] };
const second = { ...first, id: 'second', material_items: [{ total: 42 }] };

test('uses product identifiers for equally titled quotation lines', () => {
  const quote = recalculateQuoteTotals({
    products: [first, second],
    quotation_line_items: [
      { id: 'first', title: 'Signage', amount: 100 },
      { id: 'second', title: 'Signage', amount: 100 }
    ]
  });
  assert.deepEqual(getQuotationLineItems(quote).map(item => item.amount), [100, 42]);
  assert.equal(quote.rounded_total, 142);
});

test('includes separate frame work once', () => {
  const quote = recalculateQuoteTotals({
    products: [{ ...first, include_frame: true, frame_margin_percent: 0, frame_items: [{ unit: 'NOS', rate: 200, qty: 1 }] }],
    quotation_line_items: [
      { id: 'first', title: 'Signage', amount: 100 },
      { id: 'first_ms_work', title: 'MS Work', is_frame_product: true, amount: 200 }
    ]
  });
  assert.deepEqual(getQuotationLineItems(quote).map(item => item.amount), [100, 200]);
  assert.equal(quote.rounded_total, 300);
});

test('duplicate saved rows and a legacy MS mirror cannot bill the same work twice', () => {
  const frame = { ...first, include_frame: true, frame_margin_percent: 0, frame_items: [{ unit: 'NOS', rate: 200, qty: 1 }] };
  const signage = { id: 'first', title: 'Signage', amount: 300 };
  const frameLine = { id: 'first_ms_work', parent_product_id: 'first', title: 'MS Work', is_frame_product: true, amount: 200 };
  const extra = { id: 'separate-fee', title: 'Installation', is_manual: true, amount: 25 };
  const data = {
    products: [frame, { ...frame }, { id: 'legacy-ms', title: 'MS Work', amount: 200 }, second],
    quotation_line_items: [signage, { ...signage }, frameLine, { ...frameLine }, extra, { ...extra }]
  };
  const separate = recalculateQuoteTotals(data);
  const combined = recalculateQuoteTotals({ ...data, ms_rate_mode: 'combined' });
  assert.deepEqual(getQuotationLineItems(separate).map(row => row.amount), [100, 200, 25, 42]);
  assert.deepEqual(getQuotationLineItems(combined).map(row => row.amount), [300, 25, 42]);
  assert.equal(separate.rounded_total, 367);
  assert.equal(combined.rounded_total, 367);
  assert.equal(recalculateQuoteTotals(separate).rounded_total, 367);
});

test('splits a product override without exceeding its total', () => {
  const data = {
    products: [{
      ...first, include_frame: true, frame_margin_percent: 0, frame_items: [{ unit: 'NOS', rate: 200, qty: 1 }],
      custom_amount_override: true, custom_rounded_total: 150
    }]
  };
  const quote = recalculateQuoteTotals(data);
  assert.deepEqual(getQuotationLineItems(quote).map(row => row.amount), [0, 150]);
  assert.equal(quote.rounded_total, 150);
});

test('keeps GST disabled and fills missing lines in inactive options', () => {
  const quote = recalculateQuoteTotals({
    products: [first],
    options: [
      { products: [first], include_tax: false, gst_percent: 0 },
      { products: [first, second], quotation_line_items: [{ id: 'first', title: 'Signage', amount: 100 }] }
    ]
  });
  assert.equal(quote.grand_total, 100);
  assert.equal(quote.options[1].rounded_total, 142);
});

test('clearing costs clears a derived price', () => {
  const priced = recalculateProductTotals(first);
  assert.equal(recalculateProductTotals({ ...priced, material_items: [] }).rounded_total, 0);
});

test('ignores a copied option subtotal unless its override is enabled', () => {
  const original = { custom_amount_override: false, custom_rounded_total: 116543 };
  const copied = { ...original };
  assert.equal(getQuotationSubtotal(original, 116543), 116543);
  assert.equal(getQuotationSubtotal(copied, 129672), 129672);
  assert.equal(getQuotationSubtotal({ ...copied, custom_amount_override: true }, 129672), 116543);
});

test('copied options clear manual totals and calculate GST on their own lines', () => {
  const original = {
    custom_amount_override: true,
    custom_rounded_total: 116543,
    _customGstAmount: true,
    gst_amount: 20546,
    gst_percent: 18,
    amount_in_words: 'Original option',
    products: [{ ...first, expenses: [{ name: 'Transportation', amount: 2400 }] }]
  };
  const copied = cloneOptionWithSpecs(original);
  const firstTotals = getQuotationTotals(original, 116543);
  const secondTotals = getQuotationTotals(copied, 129672);

  assert.equal(firstTotals.total, 137089);
  assert.equal(secondTotals.subtotal, 129672);
  assert.equal(secondTotals.gstAmount, 22909);
  assert.equal(secondTotals.total, 152581);
  assert.equal(copied.amount_in_words, undefined);
  assert.equal(getQuotationTotals({ ...copied, include_tax: false }, 129672).total, 129672);
  assert.equal(getQuotationTotals({ ...copied, gst_percent: 5, custom_adjustments: [{ type: 'subtract', amount: 100 }] }, 129672).total, 135936);
});
