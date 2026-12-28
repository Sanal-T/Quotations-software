import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getClientQuotationPricing, getQuotationTaxLabel, cloneOptionWithSpecs, getQuotationLineItems, getQuotationSubtotal, getQuotationTotals, recalculateProductTotals, recalculateQuoteTotals } from './productUtils.js';

test('refreshes a stale copied title by product ID and preserves a custom label', () => {
  const quote = {
    products: [
      { id: 'renamed', title: 'Stainless steel', amount: 120 },
      { id: 'other', title: 'Aluminium', amount: 90 }
    ],
    quotation_line_items: [
      { id: 'renamed', title: 'Acrylic (Copy)', amount: 120 },
      { id: 'other', title: 'Custom client label', amount: 90 }
    ]
  };
  const lines = getQuotationLineItems(quote);
  assert.deepEqual(lines.map(row => [row.title, row.amount]), [['Stainless steel', 120], ['Custom client label', 90]]);
  quote.products[0].title = 'Polished steel';
  assert.equal(getQuotationLineItems({ ...quote, quotation_line_items: lines })[0].title, 'Polished steel');
});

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
  assert.equal(secondTotals.gstAmount, 23341);
  assert.equal(secondTotals.total, 153013);
  assert.equal(copied.amount_in_words, undefined);
  assert.equal(getQuotationTotals({ ...copied, include_tax: false }, 129672).total, 129672);
  assert.equal(getQuotationTotals({ ...copied, gst_percent: 5, custom_adjustments: [{ type: 'subtract', amount: 100 }] }, 129672).total, 136056);
});

test('linked specifications follow the BOQ through separate, combined and separate MS work', () => {
  const quote = {
    products: [{
      id: 'sign', title: 'Letters', specification: 'stainless, LED strip',
      material_items: [{ name: 'SS brush gold', qty: 1 }, { name: 'led strip warm', qty: 1 }],
      rounded_total: 300, total_frame_section: 50, include_frame: true
    }],
    quotation_line_items: [
      { id: 'sign', specification: 'trim channel, led strip white' },
      { id: 'extra', is_manual: true, specification: 'Customer supplied', amount: 15 }
    ]
  };
  for (const mode of ['separate', 'combined', 'separate']) {
    quote.quotation_line_items = getQuotationLineItems({ ...quote, ms_rate_mode: mode });
    assert.equal(quote.quotation_line_items.find(row => row.id === 'sign').specification, 'SS brush gold, led strip warm');
    assert.equal(quote.quotation_line_items.find(row => row.id === 'extra').specification, 'Customer supplied');
    assert.equal(quote.quotation_line_items.filter(row => row.is_frame_product).length, mode === 'separate' ? 1 : 0);
    assert.equal(quote.quotation_line_items.reduce((total, row) => total + row.amount, 0), 315);
  }
});

test('MS work shows current structural specifications even with a previously blank saved row', () => {
  const product = {
    ...first, specification: 'Acrylic sign', include_frame: true, frame_margin_percent: 0,
    frame_items: [
      { name: 'Square Pipe 2 inch', description: '16 Gauge (9.6 KG)', unit: 'NOS', qty: 1, rate: 200 },
      { name: 'MS Plate', description: '3 mm', unit: 'NOS', qty: 1, rate: 100 },
      { name: 'Unused Pipe', unit: 'NOS', qty: 0, rate: 0 }
    ]
  };
  const quote = recalculateQuoteTotals({ products: [product], quotation_line_items: [
    { id: 'first_ms_work', is_frame_product: true, title: 'MS Work', specification: '', show_specification: false }
  ] });
  const expected = 'Square Pipe 2 inch — 16 Gauge (9.6 KG), MS Plate — 3 mm';
  const frame = getQuotationLineItems(quote).find(row => row.is_frame_product);
  assert.equal(frame.specification, expected);
  assert.equal(frame.show_specification, true);
  assert.equal(getClientQuotationPricing(quote, undefined, { showSpecs: false }).lines.find(row => row.is_frame_product).show_specification, false);
  const combined = getClientQuotationPricing(quote, undefined, { msRateMode: 'combined', showSpecs: true });
  assert.equal(combined.lines.length, 1);
  assert.equal(combined.lines[0].specification, `Acrylic sign, ${expected}`);
  assert.equal(combined.lines[0].amount, quote.rounded_total);
  const storedCombined = recalculateQuoteTotals({ ...quote, ms_rate_mode: 'combined' });
  assert.equal(getClientQuotationPricing(storedCombined).lines[0].specification, `Acrylic sign, ${expected}`);
  const changed = recalculateQuoteTotals({ ...quote, products: [{ ...product, frame_items: [{ ...product.frame_items[0], description: '18 Gauge' }] }] });
  assert.equal(getQuotationLineItems(changed).find(row => row.is_frame_product).specification, 'Square Pipe 2 inch — 18 Gauge');
  const custom = { ...quote, quotation_line_items: quote.quotation_line_items.map(row => row.is_frame_product ? { ...row, specification: 'Custom structural description' } : row) };
  assert.equal(getQuotationLineItems(custom).find(row => row.is_frame_product).specification, 'Custom structural description');
});


test('option round-off adjusts one selling line and taxes the full subtotal including transportation', () => {
  const lines = [
    { id: 'primary', quantity: 1, amount: 65402 },
    { id: 'secondary', quantity: 1, amount: 64077 }
  ];
  const option = {
    round_client_total: true,
    include_tax: true,
    gst_percent: 18,
    expenses: { transportation_charges: { amount: 12000 } }
  };
  const pricing = getClientQuotationPricing(option, lines);
  assert.equal(pricing.subtotal, 129491.53);
  assert.equal(pricing.gstAmount, 23308.47);
  assert.equal(getQuotationTaxLabel(pricing), 'ADD 18% GST');
  assert.equal(pricing.total, 152800);
  assert.equal(pricing.roundOff, 12.53);
  assert.deepEqual(pricing.lines.map(line => line.amount), [65414.53, 64077]);
  assert.deepEqual(lines.map(line => line.amount), [65402, 64077]);
  assert.equal(getClientQuotationPricing({ ...option, round_client_total: false }, lines).total, 152785);
  assert.equal(getClientQuotationPricing({ round_client_total: true, include_tax: false }, [
    { id: 'whole', quantity: 1, amount: 1500 }
  ]).roundOff, 0);
});

test('quote 485 taxes all ₹4,36,000 even when transportation is listed separately', () => {
  const lines = [{ amount: 430000 }, { title: 'Transportation', amount: 6000 }];
  const source = { quotation_line_items: lines, gst_amount: 77400 };
  const pricing = getClientQuotationPricing(source, lines);
  assert.equal(pricing.gstAmount, 78480);
  assert.equal(pricing.total, 514480);
  assert.equal(getQuotationTaxLabel(pricing), 'ADD 18% GST');

  const manual = getQuotationTotals({ ...source, _customGstAmount: true }, 436000);
  assert.equal(getQuotationTaxLabel(manual), 'ADD GST (manual amount)');
});
