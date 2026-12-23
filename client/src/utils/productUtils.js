/**
 * Multi-Product Quotation & Estimation Architecture Utilities
 */

export function createDefaultProduct(index = 1, title = '', designerName = '', estimatorName = '') {
  return {
    id: `prod_${Date.now()}_${index}`,
    title: title || '',
    category: 'Signage (BS)',
    specification: '',
    designer_name: designerName || '',
    estimator_name: estimatorName || '',
    images: {
      signage: '',
      day_view: '',
      night_view: '',
      consumption: []
    },
    mockup_image: '',
    material_items: [],
    material_total: 0,
    expenses: {
      production_labour: { name: 'Labour Charge (Default)', size: '-', unit: 'LS', qty: 0, rate: 0, amount: 0 },
      cnc_cutting_charge: { name: 'CNC Cutting Charge', size: '-', unit: 'Sq.Ft', qty: 0, rate: 15, amount: 0 },
      channel_bending_charge: { name: 'Channel Bending Charge', size: '-', unit: 'Mtr', qty: 0, rate: 10, amount: 0 },
      erection_labour: { name: 'Erection Labour', size: '-', unit: 'LS', qty: 0, rate: 1500, amount: 0 },
      transportation_charges: { name: 'Transportation', size: '-', unit: 'Km', qty: 0, rate: 40, amount: 0 }
    },
    expenses_total: 0,
    subtotal: 0,
    profit_percent: 40,
    profit_amount: 0,
    design_transport_percent: 15,
    design_transport_amount: 0,
    service_charge_percent: 25,
    service_charge_amount: 0,
    pre_tax_total: 0,
    tax_percent: 0,
    tax_amount: 0,
    main_signage_total: 0,
    frame_items: [],
    frame_images: [],
    frame_total: 0,
    frame_margin_percent: 30,
    frame_margin_amount: 0,
    frame_tax_percent: 0,
    frame_tax_amount: 0,
    total_frame_section: 0,
    grand_total: 0,
    rounded_total: 0
  };
}

/**
 * Create a default Quotation Option (container for multiple products and independent financial estimate)
 */
export function createDefaultOption(index = 1, title = '', initialProducts = null, designerName = '', estimatorName = '') {
  const optTitle = title || `Option ${index}`;
  const products = (Array.isArray(initialProducts) && initialProducts.length > 0)
    ? initialProducts
    : [createDefaultProduct(1, '', designerName, estimatorName)];

  return {
    id: `opt_${Date.now()}_${index}`,
    option_key: `Option ${index}`,
    title: optTitle,
    description: '',
    products: products,
    activeProductIndex: 0,
    quotation_line_items: null,
    custom_amount_override: false,
    custom_rounded_total: undefined,
    rounded_total: 0,
    grand_total: 0,
    include_tax: true,
    gst_percent: 18,
    gst_amount: 0,
    custom_adjustments: []
  };
}

/**
 * Deep clone an Option with spec & material copying support
 * mode: 'all' (Exact copy of specs, materials, quantities, rates) | 'blank' (Fresh option with empty product canvas)
 */
export function cloneOptionWithSpecs(sourceOption, newIndex = 2, newTitle = '', mode = 'all', designerName = '', estimatorName = '') {
  const optTitle = newTitle || `Option ${newIndex}`;
  if (!sourceOption || mode === 'blank') {
    return createDefaultOption(newIndex, optTitle, null, designerName, estimatorName);
  }

  const cloned = JSON.parse(JSON.stringify(sourceOption));
  cloned.id = `opt_${Date.now()}_${newIndex}`;
  cloned.option_key = `Option ${newIndex}`;
  cloned.title = optTitle;
  cloned.quotation_line_items = null;
  cloned.custom_amount_override = false;
  cloned.custom_rounded_total = undefined;
  cloned._customGstAmount = false;
  cloned.gst_amount = undefined;
  cloned.amount_in_words = undefined;

  // 100% Exact spec + material + pricing duplication
  if (Array.isArray(cloned.products)) {
    cloned.products = cloned.products.map((p, pIdx) => ({
      ...p,
      id: `prod_${Date.now()}_${pIdx + 1}`
    }));
  }

  return cloned;
}

/**
 * Resolves the unit weight in KG for a frame structure item (e.g. square pipe).
 * If a weight specification exists (e.g. 6.3 KG), returns that number.
 * If no weight specification exists, returns 1.
 */
export function getFrameItemWeight(item) {
  if (!item || typeof item !== 'object') return 1;
  if (item.kg !== undefined && item.kg !== null && item.kg !== '') {
    const k = parseFloat(item.kg);
    if (!isNaN(k) && k > 0) return k;
  }
  const desc = String(item.description || item.specs || item.size || '');
  const matchDesc = desc.match(/([\d.]+)\s*kg/i);
  if (matchDesc) {
    const k = parseFloat(matchDesc[1]);
    if (!isNaN(k) && k > 0) return k;
  }
  const name = String(item.name || item.title || '');
  const matchName = name.match(/([\d.]+)\s*kg/i);
  if (matchName) {
    const k = parseFloat(matchName[1]);
    if (!isNaN(k) && k > 0) return k;
  }
  return 1;
}

/**
 * Determines whether a frame item's rate is per weight (Kg) or per count/length (NOS, MTR, SQFT, etc.)
 */
export function isFrameWeightApplicable(item) {
  if (!item || typeof item !== 'object') return false;
  const unit = String(item.unit || '').trim().toLowerCase();
  return unit === 'kg' || unit === 'kgs' || unit === 'kilogram' || unit === 'kilograms';
}

/**
 * Calculates the total amount for a frame structure item:
 * Equation: (weight provided in spec, if unit is Kg) * Quantity * Rate
 */
export function calculateFrameItemAmount(item) {
  if (!item || typeof item !== 'object') return 0;
  const isWeight = isFrameWeightApplicable(item);
  const weight = isWeight ? getFrameItemWeight(item) : 1;
  const qty = parseFloat(item.sqft !== undefined ? item.sqft : (item.qty !== undefined ? item.qty : 1)) || 0;
  const rate = parseFloat(item.rate) || 0;
  return Number((weight * qty * rate).toFixed(2));
}

/**
 * Normalizes a frame item so that weight (e.g. 6.3, 12.8) does not reside in the quantity field.
 */
export function normalizeFrameItem(item) {
  if (!item || typeof item !== 'object') return item;
  const copy = { ...item };
  const isWeight = isFrameWeightApplicable(copy);
  const weight = isWeight ? getFrameItemWeight(copy) : 1;
  if (weight > 1 && (copy.kg === undefined || copy.kg === null || copy.kg === '')) {
    copy.kg = weight;
  }

  const rawQty = parseFloat(copy.sqft !== undefined ? copy.sqft : copy.qty) || 0;
  let rate = parseFloat(copy.rate) || 0;
  const total = parseFloat(copy.total !== undefined ? copy.total : copy.amount) || 0;

  // If old data had weight populated as quantity (i.e. rawQty == weight):
  if (isWeight && weight > 1 && rawQty === weight && rate > 0 && Math.abs(total - (weight * rate)) < 0.05) {
    copy.sqft = 1;
    copy.qty = 1;
  } else if (isWeight && weight > 1 && rate > 0 && rawQty > weight && Math.abs(total - (rawQty * rate)) < 0.05 && Math.abs((rawQty / weight) - Math.round(rawQty / weight)) < 0.01) {
    const inferredCount = Math.round(rawQty / weight);
    copy.sqft = inferredCount;
    copy.qty = inferredCount;
  }

  const finalQty = parseFloat(copy.sqft !== undefined ? copy.sqft : (copy.qty !== undefined ? copy.qty : 1)) || 0;
  copy.total = Number((weight * finalQty * rate).toFixed(2));
  copy.amount = copy.total;
  return copy;
}

export function getQuotationTerms(data = {}) {
  if (Array.isArray(data.terms) && data.terms.length) return data.terms;
  if (typeof data.terms_conditions === 'string' && data.terms_conditions.trim()) {
    try {
      const saved = JSON.parse(data.terms_conditions);
      if (Array.isArray(saved)) return saved;
    } catch {
      // Older records can contain plain text instead of a terms list.
    }
  }
  const options = data.optionsViewMode !== 'single' && data.options?.length > 1 ? data.options : [data];
  const taxed = options.map(option => getQuotationTotals({ ...data, ...option }, 0).isTaxEnabled);
  let taxTerm = 'The quoted rates exclude taxes.';
  if (taxed.every(Boolean)) taxTerm = 'The final quoted amount includes all taxes.';
  else if (taxed.some(Boolean)) taxTerm = 'Each option shows its applicable taxes and final quoted amount.';
  return [
    taxTerm,
    "Any additional work, change in the specification, area, scope etc. shall be mutually discussed and agreed.",
    "Purchase Order/ Work Order to be issued before the commencement of the works.",
    "80% of the BOQ value as advance, to be released along with the Purchase Order/ Work Order. Balance 20% to be released immediately after the site erection.",
    "Payments to be transferred to:- Account # 125003970057 , IFSC Code- CNRB0000722, Canara Bank Thodupuzha.",
    "Unloading Charges for trade union persons needs to be settled directly by Client."
  ];
}

export function getQuotationTotals(source, lineSubtotal) {
  const subtotal = getQuotationSubtotal(source, lineSubtotal);
  const gstPercent = parseFloat(source.gst_percent ?? 18);
  const isTaxEnabled = source.include_tax ?? source.tax_enabled ?? (!source.hide_tax && gstPercent !== 0);
  const transport = source.gst_basis === 'full_quote' ? 0 : getTransportationCharges(source);
  const taxable = Math.max(0, subtotal - transport);
  const customGst = source._customGstAmount ? parseFloat(source.gst_amount) : NaN;
  const gstAmount = isTaxEnabled
    ? (Number.isFinite(customGst) ? customGst : Math.round(taxable * gstPercent / 100))
    : 0;
  const adjustments = Array.isArray(source.custom_adjustments) ? source.custom_adjustments : [];
  const adjustmentsTotal = adjustments.reduce((sum, adjustment) => {
    const amount = parseFloat(adjustment.amount) || 0;
    return sum + (adjustment.type === 'subtract' ? -amount : amount);
  }, 0);
  return { subtotal, gstPercent, isTaxEnabled, gstAmount, adjustments, adjustmentsTotal, total: subtotal + gstAmount + adjustmentsTotal };
}

// Document pricing is derived from the saved estimate. Never store the
// adjusted line items as source estimates or apply the adjustment twice.
export function getClientQuotationPricing(source, lines = getQuotationLineItems(source), display = {}) {
  const pricing = priceQuotationLines(source, lines);
  let rows = pricing.lines;
  const withAmount = (row, amount) => ({
    ...row, amount, rounded_total: amount, rate: Number((amount / (Number(row.quantity) || 1)).toFixed(2))
  });

  // Change the breakdown after pricing so manual prices and round-off stay intact.
  if ((display?.msRateMode ?? source.ms_rate_mode) === 'combined') {
    const pricedFrames = rows.filter(row => row.is_frame_product && row.parent_product_id != null);
    const frames = pricedFrames.length ? pricedFrames : getQuotationLineItems({ ...source, ms_rate_mode: 'separate', quotation_line_items: null })
      .filter(row => row.is_frame_product && row.parent_product_id != null);
    rows = rows.flatMap(row => {
      if (pricedFrames.includes(row) && rows.some(parent => parent.id === row.parent_product_id)) return [];
      const frame = frames.find(item => item.parent_product_id === row.id);
      if (!frame) return [row];
      const combined = pricedFrames.includes(frame) ? withAmount(row, Number(row.amount) + Number(frame.amount)) : row;
      const specifications = [row, frame].filter(item => (display?.showSpecs ?? item.show_specification) && item.specification?.trim());
      return [{ ...combined, specification: specifications.map(item => item.specification).join(', '), show_specification: specifications.length > 0 }];
    });
  } else if (display?.msRateMode === 'separate' && source.ms_rate_mode === 'combined') {
    const frames = getQuotationLineItems({ ...source, ms_rate_mode: 'separate', quotation_line_items: null })
      .filter(row => row.is_frame_product && row.parent_product_id != null);
    rows = rows.flatMap(row => {
      const frame = frames.find(item => item.parent_product_id === row.id);
      if (!frame) return [row];
      const amount = Math.min(frame.amount, row.amount);
      return [withAmount(row, row.amount - amount), withAmount(frame, amount)];
    });
  }
  if (typeof display?.showSpecs === 'boolean') {
    rows = rows.map(row => ({ ...row, show_specification: display.showSpecs }));
  }
  return { ...pricing, lines: rows };
}

function priceQuotationLines(source, lines) {
  const lineSubtotal = lines.reduce((sum, line) => sum + (Number(line.amount) || 0), 0);
  const totals = getQuotationTotals(source, lines.length ? lineSubtotal : source.rounded_total);
  const result = { ...totals, lines, roundOff: 0, roundOffProductId: null };
  const option = source.options?.[source.activeOptionIndex ?? source.active_option_index ?? 0];
  const enabled = source.round_client_total ?? option?.round_client_total;
  const product = lines.find(line => !line.is_frame_product && !line.is_manual &&
    !line.is_custom_item && Number(line.quantity) === 1 && Number(line.amount) > 0);
  if (!enabled || !product || totals.total <= 0 || Math.abs(totals.subtotal - lineSubtotal) >= 0.005) return result;

  const cents = value => Math.round(value * 100);
  const subtotal = cents(totals.subtotal);
  const originalTotal = cents(totals.total);
  const target = Math.ceil(originalTotal / 10000) * 10000;
  if (target === originalTotal) return result;

  const exempt = source.gst_basis === 'full_quote' ? 0 : cents(getTransportationCharges(source));
  const rate = totals.isTaxEnabled && !source._customGstAmount ? totals.gstPercent / 100 : 0;
  const fixedTax = rate === 0 ? cents(totals.gstAmount) : 0;
  const adjustment = cents(totals.adjustmentsTotal);
  const balance = target - adjustment - fixedTax;
  const proposed = balance > exempt ? Math.round((balance + exempt * rate) / (1 + rate)) : balance;
  // At some rates, a one-paise increase can increase GST by one paise too.
  // Keep the exact hundred by showing the residual paise in GST rounding.
  if (!Number.isSafeInteger(proposed) || proposed < subtotal) return result;
  const tax = balance - proposed + fixedTax;
  const roundOff = (proposed - subtotal) / 100;
  const amount = (cents(Number(product.amount)) + proposed - subtotal) / 100;
  return {
    ...result,
    subtotal: proposed / 100,
    gstAmount: tax / 100,
    total: target / 100,
    roundOff,
    roundOffProductId: product.id,
    lines: lines.map(line => line === product ? { ...line, amount, rate: amount, rounded_total: amount } : line)
  };
}

/**
 * Recalculate financial totals for an individual product estimate
 */
export function recalculateProductTotals(source = {}) {
  // 1. Main Material Items Total
  let materialItems = [];
  if (Array.isArray(source.material_items)) {
    materialItems = source.material_items;
  } else if (typeof source.material_items === 'string') {
    try { materialItems = JSON.parse(source.material_items || '[]'); } catch (e) { materialItems = []; }
  }
  const materialTotal = materialItems.reduce((acc, item) => acc + (parseFloat(item.total) || 0), 0);

  // 2. Substructure Steel Frame Section
  let frameItems = [];
  if (Array.isArray(source.frame_items)) {
    frameItems = source.frame_items;
  } else if (typeof source.frame_items === 'string') {
    try { frameItems = JSON.parse(source.frame_items || '[]'); } catch (e) { frameItems = []; }
  }
  const normalizedFrameItems = frameItems.map(item => normalizeFrameItem(item));
  const isFrameIncluded = source.include_frame !== undefined ? Boolean(source.include_frame) : (normalizedFrameItems.length > 0);
  const frameTotal = isFrameIncluded ? normalizedFrameItems.reduce((acc, item) => {
    return acc + (parseFloat(item.total !== undefined ? item.total : item.amount) || calculateFrameItemAmount(item));
  }, 0) : 0;
  const frameMarginPercent = source.frame_margin_percent !== undefined ? parseFloat(source.frame_margin_percent) : 30;
  const frameMarginAmount = isFrameIncluded ? Number(((frameTotal * frameMarginPercent) / 100).toFixed(2)) : 0;
  const totalFrameSection = isFrameIncluded ? Number((frameTotal + frameMarginAmount).toFixed(2)) : 0;

  // 3. Processing & Labor Charges Total
  let expenses = source.expenses || {};
  if (typeof expenses === 'string') {
    try { expenses = JSON.parse(expenses || '{}'); } catch (e) { expenses = {}; }
  }
  let expensesTotal = 0;
  if (Array.isArray(expenses)) {
    expensesTotal = expenses.reduce((acc, item) => {
      if (typeof item === 'object' && item !== null) {
        if (item.amount !== undefined) return acc + (parseFloat(item.amount) || 0);
        const q = item.qty !== undefined ? (parseFloat(item.qty) || 0) : 0;
        const r = parseFloat(item.rate) || 0;
        return acc + (q * r);
      }
      return acc + (parseFloat(item) || 0);
    }, 0);
  } else if (typeof expenses === 'object' && expenses !== null) {
    expensesTotal = Object.values(expenses).reduce((acc, val) => {
      if (typeof val === 'object' && val !== null) {
        if (val.amount !== undefined) return acc + (parseFloat(val.amount) || 0);
        const q = val.qty !== undefined ? (parseFloat(val.qty) || 0) : 0;
        const r = parseFloat(val.rate) || 0;
        return acc + (q * r);
      }
      return acc + (parseFloat(val) || 0);
    }, 0);
  }

  // 4. Base Subtotal for Signage Margin & Service Charge (Signage Materials + Processing/Labor Expenses)
  const baseForServiceCharge = Number((materialTotal + expensesTotal).toFixed(2));
  let profitPercent = source.profit_percent !== undefined ? parseFloat(source.profit_percent) : 40;
  let profitAmount = 0;

  let designTransportPercent;
  let serviceChargePercent;
  let designTransportAmount;
  let serviceChargeAmount;

  if (source._lastProfitEdit === 'amount') {
    profitAmount = parseFloat(source.profit_amount) || 0;
    profitPercent = baseForServiceCharge > 0 ? Number(((profitAmount / baseForServiceCharge) * 100).toFixed(2)) : 0;
    designTransportPercent = Number((profitPercent * (15 / 40)).toFixed(2));
    serviceChargePercent = Number((profitPercent - designTransportPercent).toFixed(2));
    designTransportAmount = Number(((baseForServiceCharge * designTransportPercent) / 100).toFixed(2));
    serviceChargeAmount = Number((profitAmount - designTransportAmount).toFixed(2));
  } else if (source._lastOverheadEdit === 'design_percent' || source._lastOverheadEdit === 'service_percent' || source._lastOverheadEdit === 'design_amount' || source._lastOverheadEdit === 'service_amount') {
    // Individual overhead edits from Step 3
    designTransportPercent = source.design_transport_percent !== undefined ? parseFloat(source.design_transport_percent) : 15;
    serviceChargePercent = source.service_charge_percent !== undefined ? parseFloat(source.service_charge_percent) : 25;
    designTransportAmount = source.design_transport_amount !== undefined && source._lastOverheadEdit === 'design_amount'
      ? parseFloat(source.design_transport_amount)
      : Number(((baseForServiceCharge * designTransportPercent) / 100).toFixed(2));
    serviceChargeAmount = source.service_charge_amount !== undefined && source._lastOverheadEdit === 'service_amount'
      ? parseFloat(source.service_charge_amount)
      : Number(((baseForServiceCharge * serviceChargePercent) / 100).toFixed(2));
    profitAmount = Number((designTransportAmount + serviceChargeAmount).toFixed(2));
    profitPercent = Number((designTransportPercent + serviceChargePercent).toFixed(2));
  } else {
    // Standard margin change (Step 2 slider, percentage input, or default)
    profitPercent = source.profit_percent !== undefined ? parseFloat(source.profit_percent) : 40;
    designTransportPercent = Number((profitPercent * (15 / 40)).toFixed(2));
    serviceChargePercent = Number((profitPercent - designTransportPercent).toFixed(2));
    designTransportAmount = Number(((baseForServiceCharge * designTransportPercent) / 100).toFixed(2));
    serviceChargeAmount = Number(((baseForServiceCharge * serviceChargePercent) / 100).toFixed(2));
    profitAmount = Number((designTransportAmount + serviceChargeAmount).toFixed(2));
  }

  // 5. Signage Pre-Tax Total Amount (Materials + Expenses + Signage Margins)
  const preTaxTotal = Number((baseForServiceCharge + profitAmount).toFixed(2));
  const mainSignageTotal = preTaxTotal;

  // 6. Images
  let images = source.images || {};
  if (typeof images === 'string') {
    try { images = JSON.parse(images || '{}'); } catch (e) { images = {}; }
  }

  // 7. Combined Grand Total & Final Rounded LS Total
  const grandTotal = Number((mainSignageTotal + (isFrameIncluded ? totalFrameSection : 0)).toFixed(2));

  const enteredQuantity = parseFloat(source.quantity);
  const qty = Number.isFinite(enteredQuantity) ? enteredQuantity : 1;
  let finalRate = source.rate !== undefined && source.rate !== null && source.rate !== '' ? parseFloat(source.rate) : undefined;
  let finalAmount = source.amount !== undefined && source.amount !== null && source.amount !== '' ? parseFloat(source.amount) : undefined;

  let roundedTotal = 0;
  const isCustomAmountOverride = Boolean(source.custom_amount_override);
  const isCustomRateOverride = Boolean(source.custom_rate_override);

  if (isCustomAmountOverride && source.custom_rounded_total !== undefined && parseFloat(source.custom_rounded_total) > 0) {
    roundedTotal = parseFloat(source.custom_rounded_total) || 0;
    finalAmount = roundedTotal;
    finalRate = qty > 0 ? Number((roundedTotal / qty).toFixed(2)) : roundedTotal;
  } else if (isCustomAmountOverride && finalAmount !== undefined && !isNaN(finalAmount) && finalAmount > 0) {
    roundedTotal = finalAmount;
    if (finalRate === undefined || isNaN(finalRate) || finalRate <= 0) {
      finalRate = qty > 0 ? Number((finalAmount / qty).toFixed(2)) : finalAmount;
    }
  } else if (isCustomRateOverride && finalRate !== undefined && !isNaN(finalRate) && finalRate > 0) {
    roundedTotal = Math.round(qty * finalRate);
    finalAmount = roundedTotal;
  } else if (grandTotal > 0) {
    roundedTotal = Math.round(grandTotal);
    finalAmount = roundedTotal;
    finalRate = qty > 0 ? Number((roundedTotal / qty).toFixed(2)) : roundedTotal;
  } else if (Array.isArray(source.material_items) && !materialTotal && !expensesTotal && !frameTotal && !isCustomAmountOverride && !isCustomRateOverride) {
    finalAmount = 0;
    finalRate = 0;
  } else if (finalAmount !== undefined && !isNaN(finalAmount) && finalAmount > 0) {
    roundedTotal = finalAmount;
    if (finalRate === undefined || isNaN(finalRate) || finalRate <= 0) {
      finalRate = qty > 0 ? Number((finalAmount / qty).toFixed(2)) : finalAmount;
    }
  } else if (finalRate !== undefined && !isNaN(finalRate) && finalRate > 0) {
    roundedTotal = Math.round(qty * finalRate);
    finalAmount = roundedTotal;
  } else if (!isCustomAmountOverride && !isCustomRateOverride && materialTotal === 0 && expensesTotal === 0 && (!frameItems || frameItems.length === 0)) {
    roundedTotal = 0;
    finalAmount = 0;
    finalRate = 0;
  } else if (source.rounded_total !== undefined && source.rounded_total !== null && !isNaN(parseFloat(source.rounded_total)) && parseFloat(source.rounded_total) > 0) {
    roundedTotal = parseFloat(source.rounded_total) || 0;
    finalAmount = roundedTotal;
    if (finalRate === undefined || isNaN(finalRate) || finalRate <= 0) {
      finalRate = qty > 0 ? Number((roundedTotal / qty).toFixed(2)) : roundedTotal;
    }
  } else {
    roundedTotal = 0;
    finalAmount = 0;
    finalRate = 0;
  }

  return {
    ...source,
    id: source.id || `prod_${Date.now()}`,
    title: source.title !== undefined ? source.title : (source.name || ''),
    category: source.category || 'Signage (BS)',
    specification: source.specification || '',
    quantity: qty,
    units: source.units || 'LS',
    rate: finalRate,
    amount: finalAmount,
    material_items: materialItems,
    expenses: expenses,
    images: images,
    mockup_image: (images && images.signage) || source.mockup_image || '',
    include_frame: isFrameIncluded,
    frame_items: normalizedFrameItems,
    frame_images: Array.isArray(source.frame_images) ? source.frame_images : [],
    material_total: Number(materialTotal.toFixed(2)),
    expenses_total: Number(expensesTotal.toFixed(2)),
    subtotal: baseForServiceCharge,
    profit_percent: profitPercent,
    profit_amount: profitAmount,
    design_transport_percent: designTransportPercent,
    design_transport_amount: designTransportAmount,
    service_charge_percent: serviceChargePercent,
    service_charge_amount: serviceChargeAmount,
    pre_tax_total: preTaxTotal,
    tax_percent: 0,
    tax_amount: 0,
    main_signage_total: mainSignageTotal,
    frame_total: Number(frameTotal.toFixed(2)),
    frame_margin_percent: frameMarginPercent,
    frame_margin_amount: frameMarginAmount,
    frame_tax_percent: 0,
    frame_tax_amount: 0,
    total_frame_section: totalFrameSection,
    grand_total: grandTotal > 0 ? grandTotal : roundedTotal,
    rounded_total: roundedTotal,
    custom_amount_override: isCustomAmountOverride,
    custom_rate_override: isCustomRateOverride,
    custom_rounded_total: isCustomAmountOverride ? (parseFloat(source.custom_rounded_total) || roundedTotal) : undefined
  };
}

/**
 * Extract total transportation charges from quotation options, line items, or product expenses
 */
export function getTransportationCharges(container = {}) {
  if (!container || typeof container !== 'object') return 0;

  // 1. If explicit quotation_line_items exist, check for any transportation row first
  const lineItems = container.quotation_line_items || container.lineItems;
  if (Array.isArray(lineItems) && lineItems.length > 0) {
    let lineItemTransport = 0;
    let foundLineItem = false;
    lineItems.forEach(it => {
      const t = (it.title || it.name || '').toLowerCase();
      if (t.includes('transport')) {
        foundLineItem = true;
        const q = parseFloat(it.quantity !== undefined ? it.quantity : 1) || 1;
        const r = parseFloat(it.rate !== undefined ? it.rate : 0) || 0;
        const amt = it.amount !== undefined && it.amount !== null && it.amount !== ''
          ? (parseFloat(it.amount) || 0)
          : Math.round(q * r);
        lineItemTransport += amt;
      }
    });
    if (foundLineItem) {
      return Number(lineItemTransport.toFixed(2));
    }
  }

  // 2. Scan all products' expenses
  let expensesTransport = 0;
  const products = Array.isArray(container.products) ? container.products : [];
  products.forEach(p => {
    const exp = p.expenses;
    if (Array.isArray(exp)) {
      exp.forEach(item => {
        if (typeof item === 'object' && item !== null) {
          const k = (item.key || '').toLowerCase();
          const n = (item.name || item.title || '').toLowerCase();
          if (k.includes('transport') || n.includes('transport')) {
            const q = parseFloat(item.qty !== undefined ? item.qty : 0) || 0;
            const r = parseFloat(item.rate !== undefined ? item.rate : 0) || 0;
            const amt = item.amount !== undefined && item.amount !== null && item.amount !== ''
              ? (parseFloat(item.amount) || 0)
              : Number((q * r).toFixed(2));
            expensesTransport += amt;
          }
        }
      });
    } else if (typeof exp === 'object' && exp !== null) {
      Object.entries(exp).forEach(([k, val]) => {
        const key = k.toLowerCase();
        if (typeof val === 'object' && val !== null) {
          const n = (val.name || val.title || '').toLowerCase();
          if (key.includes('transport') || n.includes('transport')) {
            const q = parseFloat(val.qty !== undefined ? val.qty : 0) || 0;
            const r = parseFloat(val.rate !== undefined ? val.rate : 0) || 0;
            const amt = val.amount !== undefined && val.amount !== null && val.amount !== ''
              ? (parseFloat(val.amount) || 0)
              : Number((q * r).toFixed(2));
            expensesTransport += amt;
          }
        } else if (key.includes('transport')) {
          expensesTransport += (parseFloat(val) || 0);
        }
      });
    }
  });

  if (expensesTransport > 0) {
    return Number(expensesTransport.toFixed(2));
  }

  // 3. Fallback: Check top-level expenses
  const topExp = container.expenses;
  if (topExp) {
    if (Array.isArray(topExp)) {
      topExp.forEach(item => {
        if (typeof item === 'object' && item !== null) {
          const k = (item.key || '').toLowerCase();
          const n = (item.name || item.title || '').toLowerCase();
          if (k.includes('transport') || n.includes('transport')) {
            const q = parseFloat(item.qty !== undefined ? item.qty : 0) || 0;
            const r = parseFloat(item.rate !== undefined ? item.rate : 0) || 0;
            const amt = item.amount !== undefined && item.amount !== null && item.amount !== ''
              ? (parseFloat(item.amount) || 0)
              : Number((q * r).toFixed(2));
            expensesTransport += amt;
          }
        }
      });
    } else if (typeof topExp === 'object') {
      Object.entries(topExp).forEach(([k, val]) => {
        const key = k.toLowerCase();
        if (typeof val === 'object' && val !== null) {
          const n = (val.name || val.title || '').toLowerCase();
          if (key.includes('transport') || n.includes('transport')) {
            const q = parseFloat(val.qty !== undefined ? val.qty : 0) || 0;
            const r = parseFloat(val.rate !== undefined ? val.rate : 0) || 0;
            const amt = val.amount !== undefined && val.amount !== null && val.amount !== ''
              ? (parseFloat(val.amount) || 0)
              : Number((q * r).toFixed(2));
            expensesTransport += amt;
          }
        } else if (key.includes('transport')) {
          expensesTransport += (parseFloat(val) || 0);
        }
      });
    }
  }

  return Number(expensesTransport.toFixed(2));
}

export function getQuotationSubtotal(source, calculatedTotal) {
  const override = parseFloat(source.custom_rounded_total);
  return source.custom_amount_override === true && Number.isFinite(override) && override >= 0
    ? override
    : calculatedTotal;
}

/**
 * Recalculate financial totals for the whole quotation containing multiple products
 */
export function recalculateQuoteTotals(source = {}) {
  let products = [];
  if (Array.isArray(source.products) && source.products.length > 0) {
    products = source.products;
  } else if (typeof source.products === 'string') {
    try {
      const parsed = JSON.parse(source.products || '[]');
      if (Array.isArray(parsed) && parsed.length > 0) products = parsed;
    } catch (e) {}
  }

  // Backward compatibility: If no products exist, migrate legacy single quote data into products[0]
  if (products.length === 0) {
    products = [
      {
        id: 'prod_1',
        title: source.project_name || '',
        category: source.category || 'Signage (BS)',
        specification: source.specification || source.work_description || '',
        designer_name: source.designer_name || '',
        estimator_name: source.estimator_name || '',
        material_items: source.material_items || [],
        expenses: source.expenses || {},
        images: source.images || { signage: source.mockup_image || '' },
        frame_items: source.frame_items || [],
        frame_images: Array.isArray(source.frame_images) ? source.frame_images : [],
        include_frame: source.include_frame !== undefined ? source.include_frame : (Array.isArray(source.frame_items) && source.frame_items.length > 0),
        profit_percent: source.profit_percent !== undefined ? source.profit_percent : 40,
        profit_amount: source.profit_amount,
        _lastProfitEdit: source._lastProfitEdit,
        custom_rounded_total: source.custom_rounded_total
      }
    ];
  }

  // Recalculate each product individually
  const recalculatedProducts = products.map((prod, idx) => {
    return recalculateProductTotals({
      ...prod,
      id: prod.id || `prod_${idx + 1}`,
      title: prod.title !== undefined ? prod.title : '',
      designer_name: prod.designer_name !== undefined ? prod.designer_name : (source.designer_name || ''),
      estimator_name: prod.estimator_name !== undefined ? prod.estimator_name : (source.estimator_name || '')
    });
  });

  const validLineItems = getQuotationLineItems({ ...source, products: recalculatedProducts });
  const calculatedSum = validLineItems.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);

  const selectedOption = source.options?.[source.activeOptionIndex ?? source.active_option_index ?? 0];
  const taxSettings = {
    ...selectedOption,
    ...source,
    gst_basis: source.gst_basis ?? selectedOption?.gst_basis,
    include_tax: source.include_tax ?? source.tax_enabled
      ?? (source.hide_tax ? false : selectedOption?.include_tax),
    gst_percent: source.gst_percent ?? selectedOption?.gst_percent,
    custom_amount_override: source.custom_amount_override ?? selectedOption?.custom_amount_override,
    custom_rounded_total: source.custom_rounded_total ?? selectedOption?.custom_rounded_total
  };
  const {
    subtotal: overallRoundedTotal, isTaxEnabled, gstPercent, gstAmount,
    adjustments: customAdjustments, total: grandTotalWithTax
  } = getQuotationTotals(taxSettings, calculatedSum);

  const overallMaterialTotal = recalculatedProducts.reduce((acc, p) => acc + (p.material_total || 0), 0);
  const overallExpensesTotal = recalculatedProducts.reduce((acc, p) => acc + (p.expenses_total || 0), 0);

  // Active product index (default to 0, clamp to valid range)
  let activeIndex = typeof source.activeProductIndex === 'number' ? source.activeProductIndex : 0;
  if (activeIndex < 0) activeIndex = 0;
  if (activeIndex >= recalculatedProducts.length) activeIndex = recalculatedProducts.length - 1;

  const activeProduct = recalculatedProducts[activeIndex] || recalculatedProducts[0];

  // Handle Multiple Quotation Options
  let rawOptions = [];
  if (Array.isArray(source.options) && source.options.length > 0) {
    rawOptions = source.options;
  } else if (typeof source.options === 'string') {
    try {
      const parsed = JSON.parse(source.options || '[]');
      if (Array.isArray(parsed) && parsed.length > 0) rawOptions = parsed;
    } catch (e) {}
  }

  let activeOptionIdx = typeof source.activeOptionIndex === 'number'
    ? source.activeOptionIndex
    : (typeof source.active_option_index === 'number' ? source.active_option_index : 0);

  if (activeOptionIdx < 0) activeOptionIdx = 0;

  if (rawOptions.length === 0) {
    rawOptions = [
      createDefaultOption(
        1,
        'Option 1',
        recalculatedProducts,
        source.designer_name,
        source.estimator_name
      )
    ];
    activeOptionIdx = 0;
  }

  if (activeOptionIdx >= rawOptions.length) {
    activeOptionIdx = rawOptions.length - 1;
  }

  const recalculatedOptions = rawOptions.map((opt, oIdx) => {
    // If active option, sync with latest products and totals
    if (oIdx === activeOptionIdx) {
      return {
        ...opt,
        id: opt.id || `opt_${oIdx + 1}`,
        option_key: opt.option_key || `Option ${oIdx + 1}`,
        title: opt.title || `Option ${oIdx + 1}`,
        products: recalculatedProducts,
        activeProductIndex: activeIndex,
        quotation_line_items: validLineItems || null,
        custom_amount_override: source.custom_amount_override !== undefined ? source.custom_amount_override : opt.custom_amount_override,
        custom_rounded_total: source.custom_rounded_total !== undefined ? source.custom_rounded_total : opt.custom_rounded_total,
        rounded_total: overallRoundedTotal,
        grand_total: grandTotalWithTax,
        include_tax: isTaxEnabled,
        gst_percent: gstPercent,
        gst_amount: gstAmount,
        custom_adjustments: customAdjustments
      };
    }

    // For non-active options, recalculate their products and sum their totals
    const optProducts = (Array.isArray(opt.products) && opt.products.length > 0)
      ? opt.products.map((p, pIdx) => recalculateProductTotals({
          ...p,
          id: p.id || `prod_${pIdx + 1}`,
          title: p.title !== undefined ? p.title : ''
        }))
      : [createDefaultProduct(1, '', source.designer_name, source.estimator_name)];

    const validOptLineItems = getQuotationLineItems({ ...source, ...opt, products: optProducts, quotation_line_items: opt.quotation_line_items });
    const optSum = validOptLineItems.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);

    const {
      subtotal: optRounded, isTaxEnabled: optTax, gstPercent: optGstPct, gstAmount: optGstAmt,
      adjustments: optAdjustments, total: optGrandTotal
    } = getQuotationTotals(opt, optSum);

    return {
      ...opt,
      id: opt.id || `opt_${oIdx + 1}`,
      option_key: opt.option_key || `Option ${oIdx + 1}`,
      title: opt.title || `Option ${oIdx + 1}`,
      products: optProducts,
      activeProductIndex: typeof opt.activeProductIndex === 'number' ? opt.activeProductIndex : 0,
      quotation_line_items: validOptLineItems || null,
      rounded_total: optRounded,
      grand_total: optGrandTotal,
      include_tax: optTax,
      gst_percent: optGstPct,
      gst_amount: optGstAmt,
      custom_adjustments: optAdjustments
    };
  });

  return {
    ...source,
    products: recalculatedProducts,
    activeProductIndex: activeIndex,
    quotation_line_items: validLineItems || null,
    options: recalculatedOptions,
    activeOptionIndex: activeOptionIdx,
    active_option_index: activeOptionIdx,
    active_option_title: recalculatedOptions[activeOptionIdx]?.title || `Option ${activeOptionIdx + 1}`,
    grand_total: grandTotalWithTax,
    rounded_total: overallRoundedTotal,
    include_tax: isTaxEnabled,
    tax_enabled: isTaxEnabled,
    hide_tax: !isTaxEnabled,
    gst_percent: gstPercent,
    gst_amount: gstAmount,
    custom_adjustments: customAdjustments,
    gst_basis: taxSettings.gst_basis,
    grand_total_with_tax: grandTotalWithTax,
    overall_material_total: Number(overallMaterialTotal.toFixed(2)),
    overall_expenses_total: Number(overallExpensesTotal.toFixed(2)),
    // Mirror active product fields to top level for 100% backward compatibility
    material_items: activeProduct.material_items,
    material_total: activeProduct.material_total,
    expenses: activeProduct.expenses,
    expenses_total: activeProduct.expenses_total,
    images: activeProduct.images,
    frame_items: activeProduct.frame_items,
    frame_images: Array.isArray(activeProduct.frame_images) ? activeProduct.frame_images : [],
    include_frame: activeProduct.include_frame,
    frame_total: activeProduct.frame_total,
    profit_percent: activeProduct.profit_percent,
    profit_amount: activeProduct.profit_amount,
    subtotal: activeProduct.subtotal,
    pre_tax_total: activeProduct.pre_tax_total,
    main_signage_total: activeProduct.main_signage_total,
    total_frame_section: activeProduct.total_frame_section,
    active_product_title: activeProduct.title,
    active_product_spec: activeProduct.specification,
    show_specification: activeProduct.show_specification !== undefined
      ? Boolean(activeProduct.show_specification)
      : (source.show_specification !== undefined
          ? Boolean(source.show_specification)
          : Boolean((activeProduct.specification || source.specification || '').trim())),
    active_product_category: activeProduct.category || 'Signage (BS)',
    category: activeProduct.category || 'Signage (BS)',
    designer_name: activeProduct.designer_name !== undefined ? activeProduct.designer_name : (source.designer_name || ''),
    estimator_name: activeProduct.estimator_name !== undefined ? activeProduct.estimator_name : (source.estimator_name || ''),
    mockup_image: activeProduct.images?.signage || activeProduct.mockup_image || ''
  };
}

/**
 * Convert numeric amount into Indian Rupees in words (Lakhs, Crores, etc.)
 */
export function numberToIndianRupeesWords(amount) {
  const num = Math.round((parseFloat(amount) || 0) * 100) / 100;
  if (num === 0) return 'Indian Rupees Zero Only';

  const isNegative = num < 0;
  const absNum = Math.abs(num);

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen'
  ];

  const tens = [
    '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'
  ];

  function convertGroup(n) {
    let str = '';
    if (n >= 100) {
      str += ones[Math.floor(n / 100)] + ' Hundred ';
      n %= 100;
    }
    if (n >= 20) {
      str += tens[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + ones[n % 10] : '') + ' ';
    } else if (n > 0) {
      str += ones[n] + ' ';
    }
    return str.trim();
  }

  const integerPart = Math.floor(absNum);
  const decimalPart = Math.round((absNum - integerPart) * 100);

  const crore = Math.floor(integerPart / 10000000);
  let remainder = integerPart % 10000000;

  const lakh = Math.floor(remainder / 100000);
  remainder = remainder % 100000;

  const thousand = Math.floor(remainder / 1000);
  remainder = remainder % 1000;

  let result = '';

  if (crore > 0) {
    result += convertGroup(crore) + ' Crore ';
  }
  if (lakh > 0) {
    result += convertGroup(lakh) + ' Lakh ';
  }
  if (thousand > 0) {
    result += convertGroup(thousand) + ' Thousand ';
  }
  if (remainder > 0) {
    result += convertGroup(remainder) + ' ';
  }

  result = result.trim();
  if (!result) {
    result = 'Zero';
  }

  let finalWords = `${isNegative ? 'Minus ' : ''}Indian Rupees ${result}`;
  if (decimalPart > 0) {
    const paiseWords = convertGroup(decimalPart);
    finalWords += ` and ${paiseWords} Paise`;
  }
  finalWords += ' Only';

  return finalWords.replace(/\s+/g, ' ');
}

const CONSUMABLE_SPEC_PATTERN = /\b(paper\s*drawing|wire|silicon|silicone|gum|glue|adhesive|tape|screw|rivet|fastener|nut|bolt)\b/i;

export function getActiveMaterialNames(materialItems) {
  let items = [];
  if (Array.isArray(materialItems)) {
    items = materialItems;
  } else if (typeof materialItems === 'string') {
    try { items = JSON.parse(materialItems || '[]'); } catch (e) { items = []; }
  }
  if (!Array.isArray(items) || items.length === 0) return [];

  const isRowActive = (m) => {
    if (!m || typeof m !== 'object') return false;
    const qty = parseFloat(m.sqft !== undefined ? m.sqft : m.qty) || 0;
    const total = parseFloat(m.total !== undefined ? m.total : m.amount) || 0;
    const w = parseFloat(m.width) || 0;
    const h = parseFloat(m.height) || 0;
    return qty > 0 || total > 0 || (w > 0 && h > 0);
  };

  const activeRows = items.some(isRowActive) ? items.filter(isRowActive) : items;
  const seen = new Set();
  const names = [];
  for (const m of activeRows) {
    const name = (m?.name || '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(name);
  }
  return names;
}

export function buildSpecificationFromMaterials(materialItems, includeConsumables = false) {
  const names = getActiveMaterialNames(materialItems);
  const filtered = includeConsumables ? names : names.filter(n => !CONSUMABLE_SPEC_PATTERN.test(n));
  return (filtered.length > 0 ? filtered : names).join(', ');
}

function buildFrameSpecification(frameItems) {
  return getActiveMaterialNames(frameItems.map(item => {
    const name = String(item?.name || item?.item || item?.title || '').trim();
    const specs = String(item?.description || item?.specs || item?.gauge || '').trim();
    const label = name && specs && specs !== '-' && !name.toLowerCase().includes(specs.toLowerCase())
      ? `${name} — ${specs}` : name;
    return { ...item, name: label };
  })).join(', ');
}

export function enrichSpecificationWithMaterials(spec, materialItems) {
  const rawSpec = typeof spec === 'string' ? spec.trim() : '';
  const activeNames = getActiveMaterialNames(materialItems);
  if (activeNames.length === 0) return rawSpec;

  const nonConsumables = activeNames.filter(n => !CONSUMABLE_SPEC_PATTERN.test(n));
  const pool = nonConsumables.length > 0 ? nonConsumables : activeNames;

  if (!rawSpec) {
    return pool.join(', ');
  }

  const groups = {
    ss: pool.filter(n => /\bss\b|stainless|titanium|channel|projection/i.test(n) && !/acrylic|\bacp\b|\bpvc\b|led|power\s*supply/i.test(n)),
    acrylic: pool.filter(n => /acrylic|led\s*special|black\s*502|opal|clear\s*sheet/i.test(n) && !/direct\s*print/i.test(n)),
    tray: pool.filter(n => /\bacp\b|\bpvc\b|tray/i.test(n)),
    led: pool.filter(n => /led\s*strip|led\s*module|\bneon\b/i.test(n)),
    powerSupply: pool.filter(n => /power\s*supply|\bsmps\b|driver/i.test(n)),
  };

  const specLower = rawSpec.toLowerCase();
  const parts = rawSpec.split(',').map(s => s.trim()).filter(Boolean);
  const out = [];
  const seenOut = new Set();
  const pushUnique = (text) => {
    for (const piece of String(text).split(',').map(s => s.trim()).filter(Boolean)) {
      const k = piece.toLowerCase();
      if (!seenOut.has(k)) {
        seenOut.add(k);
        out.push(piece);
      }
    }
  };

  for (const part of parts) {
    const hasSpecificSsFinish = /\b(gold|silver|rose|mirror|brush|brushed|black|copper|bronze|titanium|matte|glossy|colour|color)\b/i.test(part);
    if (groups.ss.length > 0 && (/\bss\b|stainless|\bprojection\b/i.test(part)) && !hasSpecificSsFinish) {
      groups.ss.forEach(pushUnique);
      continue;
    }

    const hasPsBrandOrWatt = /\b(\d+\s*w|impex|osram|meanwell|mean\s*well)\b/i.test(part);
    if (groups.powerSupply.length > 0 && /\b(power\s*supply|smps|driver)\b/i.test(part) && !hasPsBrandOrWatt) {
      groups.powerSupply.forEach(pushUnique);
      continue;
    }

    const hasLedColor = /\b(white|warm|cool|yellow|blue|red|green|rgb|amber|pink|2\s*year|5\s*year)\b/i.test(part);
    if (groups.led.length > 0 && /\b(led\s*strip|led\s*module|led\s*light)\b/i.test(part) && !hasLedColor) {
      groups.led.forEach(pushUnique);
      continue;
    }

    if (groups.acrylic.length > 0 && /^\d*\s*mm\s*(?:grade\s*\d+\s*)?acrylic$/i.test(part) && !groups.acrylic.some(n => specLower.includes(n.toLowerCase()))) {
      groups.acrylic.forEach(pushUnique);
      continue;
    }

    if (groups.tray.length > 0 && /^(?:led\s*tray\s*acp|acp\s*tray|pvc\s*tray|led\s*tray)$/i.test(part) && !groups.tray.some(n => specLower.includes(n.toLowerCase()))) {
      groups.tray.forEach(pushUnique);
      continue;
    }

    pushUnique(part);
  }

  return out.join(', ');
}

/**
 * Get display line items for the Client Quotation Document.
 * Automatically outputs Structure & Frame Materials as a separate product titled 'MS Work'.
 */
export function getQuotationLineItems(quoteData = {}) {
  const rawProducts = Array.isArray(quoteData.products) && quoteData.products.length > 0
    ? quoteData.products
    : [
        {
          id: 'prod_1',
          title: quoteData.project_name || 'PROJECT ESTIMATE',
          specification: quoteData.specification || quoteData.work_description || '',
          show_specification: quoteData.show_specification !== undefined
            ? Boolean(quoteData.show_specification)
            : Boolean((quoteData.specification || quoteData.work_description || '').trim()),
          units: quoteData.units || 'LS',
          quantity: quoteData.quantity || 1,
          rate: quoteData.rounded_total || Math.round(parseFloat(quoteData.grand_total) || 0) || 0,
          amount: quoteData.rounded_total || Math.round(parseFloat(quoteData.grand_total) || 0) || 0,
          rounded_total: quoteData.rounded_total || Math.round(parseFloat(quoteData.grand_total) || 0) || 0,
          material_items: quoteData.material_items || [],
          expenses: quoteData.expenses || {},
          frame_items: quoteData.frame_items || [],
          frame_images: quoteData.frame_images || [],
          include_frame: quoteData.include_frame,
          main_signage_total: quoteData.main_signage_total,
          total_frame_section: quoteData.total_frame_section,
          frame_total: quoteData.frame_total
        }
      ];

  const isSeparateMsWork = quoteData.ms_rate_mode !== 'combined';
  const isFrameLine = row => row.is_frame_product || row.title?.trim().toLowerCase() === 'ms work';

  if (Array.isArray(quoteData.quotation_line_items) && quoteData.quotation_line_items.length > 0) {
    const generatedRows = getQuotationLineItems({ ...quoteData, quotation_line_items: null });
    const matchedRows = new Set();
    const manualIds = new Set();
    const result = [];
    for (const item of quoteData.quotation_line_items) {
      const isManual = item.is_manual || item.is_custom_item;
      const candidates = generatedRows.filter(row => Boolean(isFrameLine(row)) === Boolean(isFrameLine(item)));
      const targetId = item.original_product_id ?? item.id;
      let match = targetId != null && candidates.find(row => String(row.id) === String(targetId));
      if (!match && !isManual && item.original_product_id == null) {
        const title = item.title?.trim().toLowerCase();
        if (item.parent_product_id != null) {
          match = candidates.find(row => row.parent_product_id === item.parent_product_id);
        } else if (title) {
          const titleMatches = candidates.filter(row => row.title?.trim().toLowerCase() === title);
          match = titleMatches.length === 1
            ? titleMatches[0]
            : titleMatches.find(row => row.original_index === item.original_index);
        }
      }

      if (match) {
        if (matchedRows.has(match)) continue;
        matchedRows.add(match);
        const quantity = item.quantity === undefined ? match.quantity : (parseFloat(item.quantity) || 0);
        const amount = item.manual_price || isManual ? (parseFloat(item.amount) || 0) : match.amount;
        const followsProductTitle = !isFrameLine(match) && !isManual && (
          item.follows_product_title ?? (!item.title || item.title === match.title || /\s+\(copy\)$/i.test(item.title))
        );
        // Product edits are saved on the linked product. A cached display row may
        // still describe the materials from before a preset or material change.
        const product = rawProducts.find((p, index) => String(p.id || `prod_${index + 1}`) === String(match.id));
        const useProductSpec = !isManual && !isFrameLine(match) && product?.specification?.trim();
        const followsFrameSpec = !isManual && match.frame_specification !== undefined && (
          item.frame_specification === undefined ? !item.specification?.trim() : item.specification === item.frame_specification
        );
        const resolvedSpec = useProductSpec || followsFrameSpec ? match.specification : (item.specification ?? match.specification ?? '');
        result.push({
          ...match,
          ...item,
          title: followsProductTitle ? match.title : item.title || match.title,
          follows_product_title: followsProductTitle,
          specification: resolvedSpec,
          frame_specification: match.frame_specification,
          show_specification: followsFrameSpec && !item.specification?.trim() ? match.show_specification : item.show_specification ?? match.show_specification,
          id: match.id,
          original_index: match.original_index,
          parent_product_id: match.parent_product_id,
          quantity,
          amount,
          rounded_total: amount,
          rate: quantity > 0 ? Number((amount / quantity).toFixed(2)) : amount
        });
      } else if (isManual && item.original_product_id == null && item.parent_product_id == null) {
        const id = item.id == null ? null : String(item.id);
        if (id && manualIds.has(id)) continue;
        if (id) manualIds.add(id);
        result.push(item);
      }
    }
    return [...result, ...generatedRows.filter(row => !matchedRows.has(row))];
  }

  const hasCalculatedFrame = rawProducts.some(product => !isFrameLine(product) &&
    product.include_frame !== false && Number(product.total_frame_section ?? product.frame_total) > 0);
  let seenLegacyFrame = false;
  const seenProductIds = new Set();
  const cleanProducts = rawProducts.filter(product => {
    if (isFrameLine(product)) {
      if (hasCalculatedFrame || seenLegacyFrame) return false;
      seenLegacyFrame = true;
    }
    if (product.id == null) return true;
    const id = String(product.id);
    if (seenProductIds.has(id)) return false;
    seenProductIds.add(id);
    return true;
  });

  const lineItems = [];
  cleanProducts.forEach((prod, pIdx) => {
    // If the product is explicitly already an MS Work item
    if (prod.is_frame_product || (prod.title && prod.title.toLowerCase().trim() === 'ms work')) {
      const q = parseFloat(prod.quantity !== undefined ? prod.quantity : 1) || 1;
      const amt = parseFloat(prod.amount !== undefined ? prod.amount : (prod.rounded_total || prod.rate || 0)) || 0;
      const r = q > 0 ? Number((amt / q).toFixed(2)) : amt;
      lineItems.push({
        ...prod,
        id: prod.id || `line_${pIdx + 1}`,
        original_index: pIdx,
        is_frame_product: true,
        title: prod.title || 'MS Work',
        specification: prod.specification || '',
        show_specification: prod.show_specification !== undefined
          ? Boolean(prod.show_specification)
          : Boolean(prod.specification && prod.specification.trim()),
        units: prod.units || 'LS',
        quantity: q,
        rate: r,
        amount: amt,
        rounded_total: amt
      });
      return;
    }

    let frameItems = [];
    if (Array.isArray(prod.frame_items)) {
      frameItems = prod.frame_items;
    } else if (typeof prod.frame_items === 'string') {
      try { frameItems = JSON.parse(prod.frame_items || '[]'); } catch (e) { frameItems = []; }
    }
    const isFrameIncluded = prod.include_frame !== undefined ? Boolean(prod.include_frame) : (frameItems.length > 0);
    const frameTotal = isFrameIncluded ? frameItems.reduce((acc, item) => acc + (parseFloat(item.total) || 0), 0) : 0;
    const totalFrameSection = prod.total_frame_section !== undefined && prod.total_frame_section > 0
      ? parseFloat(prod.total_frame_section)
      : (frameTotal + (prod.frame_margin_amount || 0));

    if (isFrameIncluded && totalFrameSection > 0 && isSeparateMsWork) {
      // 1. Main Signage Product
      let mainSignageAmt = 0;
      if (prod.main_signage_total !== undefined && prod.main_signage_total > 0) {
        mainSignageAmt = Math.round(parseFloat(prod.main_signage_total));
      } else if (prod.custom_amount_override && prod.custom_rounded_total !== undefined) {
        mainSignageAmt = Math.max(0, Math.round(parseFloat(prod.custom_rounded_total) - totalFrameSection));
      } else if (prod.amount !== undefined && !isNaN(parseFloat(prod.amount)) && parseFloat(prod.amount) > 0) {
        mainSignageAmt = Math.max(0, Math.round(parseFloat(prod.amount) - totalFrameSection));
      } else if (prod.rounded_total !== undefined && parseFloat(prod.rounded_total) > 0) {
        mainSignageAmt = Math.max(0, Math.round(parseFloat(prod.rounded_total) - totalFrameSection));
      } else if (prod.grand_total !== undefined && parseFloat(prod.grand_total) > 0) {
        mainSignageAmt = Math.max(0, Math.round(parseFloat(prod.grand_total) - totalFrameSection));
      } else {
        const matTot = (Array.isArray(prod.material_items) ? prod.material_items : []).reduce((sum, m) => sum + (parseFloat(m.total) || 0), 0);
        mainSignageAmt = Math.round(matTot);
      }

      const mainQty = parseFloat(prod.quantity !== undefined ? prod.quantity : 1) || 1;
      const mainRate = mainQty > 0 ? Number((mainSignageAmt / mainQty).toFixed(2)) : mainSignageAmt;
      const enrichedSpec = enrichSpecificationWithMaterials(prod.specification || '', prod.material_items);

      lineItems.push({
        ...prod,
        id: prod.id || `prod_${pIdx + 1}`,
        original_index: pIdx,
        is_frame_product: false,
        title: prod.title || `PRODUCT ${pIdx + 1}`,
        specification: enrichedSpec,
        show_specification: prod.show_specification !== undefined
          ? Boolean(prod.show_specification)
          : Boolean(enrichedSpec && enrichedSpec.trim()),
        units: prod.units || 'LS',
        quantity: mainQty,
        rate: mainRate,
        amount: mainSignageAmt,
        rounded_total: mainSignageAmt
      });

      // 2. MS Work Product (Structure & Frame)
      const frameSpecification = buildFrameSpecification(frameItems);
      const combinedAmount = Number(prod.rounded_total ?? prod.amount);
      const frameAmt = Math.min(Math.round(totalFrameSection), Number.isFinite(combinedAmount) ? Math.max(0, combinedAmount) : Infinity);
      if (Number.isFinite(combinedAmount)) {
        const signageRow = lineItems.at(-1);
        signageRow.amount = Math.max(0, combinedAmount - frameAmt);
        signageRow.rounded_total = signageRow.amount;
        signageRow.rate = Number((signageRow.amount / mainQty).toFixed(2));
      }
      lineItems.push({
        id: `${prod.id || `prod_${pIdx + 1}`}_ms_work`,
        parent_product_id: prod.id || `prod_${pIdx + 1}`,
        original_index: pIdx,
        is_frame_product: true,
        title: 'MS Work',
        specification: frameSpecification,
        frame_specification: frameSpecification,
        show_specification: Boolean(frameSpecification),
        units: 'LS',
        quantity: 1,
        rate: frameAmt,
        amount: frameAmt,
        rounded_total: frameAmt
      });
    } else {
      // Standard product without frame
      const q = parseFloat(prod.quantity !== undefined ? prod.quantity : 1) || 1;
      let amt = 0;
      if (prod.custom_amount_override && prod.custom_rounded_total !== undefined) {
        amt = parseFloat(prod.custom_rounded_total) || 0;
      } else if (prod.amount !== undefined && !isNaN(parseFloat(prod.amount)) && parseFloat(prod.amount) > 0) {
        amt = parseFloat(prod.amount);
      } else if (prod.rounded_total !== undefined && parseFloat(prod.rounded_total) > 0) {
        amt = parseFloat(prod.rounded_total);
      } else if (prod.grand_total !== undefined && parseFloat(prod.grand_total) > 0) {
        amt = Math.round(parseFloat(prod.grand_total));
      } else if (prod.rate !== undefined && parseFloat(prod.rate) > 0) {
        amt = Math.round(q * parseFloat(prod.rate));
      }
      const r = q > 0 ? Number((amt / q).toFixed(2)) : amt;
      const enrichedSpec = enrichSpecificationWithMaterials(prod.specification || '', prod.material_items);

      lineItems.push({
        ...prod,
        id: prod.id || `prod_${pIdx + 1}`,
        original_index: pIdx,
        is_frame_product: false,
        title: prod.title || `PRODUCT ${pIdx + 1}`,
        specification: enrichedSpec,
        show_specification: prod.show_specification !== undefined
          ? Boolean(prod.show_specification)
          : Boolean(enrichedSpec && enrichedSpec.trim()),
        units: prod.units || 'LS',
        quantity: q,
        rate: r,
        amount: amt,
        rounded_total: amt
      });
    }
  });

  return lineItems.map(row => ({ ...row, follows_product_title: !isFrameLine(row) }));
}
