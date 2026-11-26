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
      cnc_cutting_charge: { name: 'CNC Cutting Charge', size: '-', unit: 'Sq.Ft', qty: 0, rate: 15, amount: 0 },
      channel_bending_charge: { name: 'Channel Bending Charge', size: '-', unit: 'Mtr', qty: 0, rate: 10, amount: 0 },
      production_labour: { name: 'Labour Charge (Default)', size: '-', unit: 'LS', qty: 0, rate: 0, amount: 0 },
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

  const qty = parseFloat(source.quantity !== undefined ? source.quantity : 1) || 1;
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

  // Calculate overall quotation sums (Sum of all product LS amounts, or quotation_line_items if customized)
  let validLineItems = null;
  if (Array.isArray(source.quotation_line_items) && source.quotation_line_items.length > 0) {
    const validProductIds = new Set(recalculatedProducts.map(p => p.id).filter(Boolean));
    const validProductTitles = new Set(recalculatedProducts.map(p => (p.title || '').trim().toLowerCase()).filter(Boolean));
    const filtered = source.quotation_line_items.filter(item => {
      if (item.is_frame_product || (item.title && item.title.toLowerCase().trim() === 'ms work')) return true;
      if (item.is_manual || item.is_custom_item) return true;
      if (item.id && validProductIds.has(item.id)) return true;
      if (item.original_product_id && validProductIds.has(item.original_product_id)) return true;
      const itemTitle = (item.title || '').trim().toLowerCase();
      if (itemTitle && validProductTitles.has(itemTitle)) return true;
      return false;
    });
    if (filtered.length > 0) {
      // Find which products from recalculatedProducts are NOT covered by filtered line items
      const coveredProdIds = new Set();
      const coveredProdTitles = new Set();
      filtered.forEach(it => {
        if (it.id) coveredProdIds.add(String(it.id));
        if (it.original_product_id) coveredProdIds.add(String(it.original_product_id));
        if (it.title) coveredProdTitles.add(it.title.trim().toLowerCase());
      });

      recalculatedProducts.forEach((p, pIdx) => {
        const isCovered = (p.id && (coveredProdIds.has(String(p.id)))) ||
                          (p.title && coveredProdTitles.has((p.title || '').trim().toLowerCase()));
        if (!isCovered) {
          const q = parseFloat(p.quantity !== undefined ? p.quantity : 1) || 1;
          const pAmt = (parseFloat(p.amount) > 0 ? parseFloat(p.amount) : 0) ||
                       (parseFloat(p.rounded_total) > 0 ? parseFloat(p.rounded_total) : 0) ||
                       (Math.round(parseFloat(p.grand_total) || 0));
          const r = q > 0 ? Number((pAmt / q).toFixed(2)) : pAmt;
          filtered.push({
            ...p,
            id: p.id || `line_missing_${pIdx + 1}`,
            original_product_id: p.id,
            original_index: pIdx,
            is_frame_product: false,
            title: p.title || `PRODUCT ${pIdx + 1}`,
            specification: p.specification || '',
            show_specification: p.show_specification !== undefined ? Boolean(p.show_specification) : Boolean(p.specification && p.specification.trim()),
            units: p.units || 'LS',
            quantity: q,
            rate: r,
            amount: pAmt,
            rounded_total: pAmt
          });
        }
      });

      validLineItems = filtered;
    }
  }

  const quotationLineItemsSum = validLineItems
    ? validLineItems.reduce((acc, it) => acc + (parseFloat(it.amount) || 0), 0)
    : 0;

  const calculatedSum = quotationLineItemsSum > 0
    ? quotationLineItemsSum
    : recalculatedProducts.reduce((acc, p) => {
        const pAmt = (parseFloat(p.amount) > 0 ? parseFloat(p.amount) : 0) ||
                     (parseFloat(p.rounded_total) > 0 ? parseFloat(p.rounded_total) : 0) ||
                     (Math.round(parseFloat(p.grand_total) || 0));
        return acc + pAmt;
      }, 0);

  const overallRoundedTotal = (source.custom_amount_override && source.custom_rounded_total !== undefined && parseFloat(source.custom_rounded_total) > 0)
    ? parseFloat(source.custom_rounded_total) || 0
    : (recalculatedProducts.length > 0 ? calculatedSum : (parseFloat(source.rounded_total) || Math.round(parseFloat(source.grand_total) || 0)));

  const isTaxEnabled = source.include_tax !== undefined
    ? Boolean(source.include_tax)
    : (source.tax_enabled !== undefined
        ? Boolean(source.tax_enabled)
        : (source.hide_tax ? false : (source.gst_percent !== 0)));

  const transportationTotal = getTransportationCharges(source);
  const taxableTotal = Math.max(0, overallRoundedTotal - transportationTotal);
  const gstPercent = source.gst_percent !== undefined ? parseFloat(source.gst_percent) : 18;
  const gstAmount = !isTaxEnabled
    ? 0
    : (source.gst_amount !== undefined && source._customGstAmount
        ? parseFloat(source.gst_amount)
        : Math.round(taxableTotal * (gstPercent / 100)));

  const customAdjustments = Array.isArray(source.custom_adjustments) ? source.custom_adjustments : [];
  const adjustmentsTotal = customAdjustments.reduce((sum, adj) => {
    const amt = parseFloat(adj.amount) || 0;
    return adj.type === 'subtract' ? sum - amt : sum + amt;
  }, 0);

  const grandTotalWithTax = overallRoundedTotal + gstAmount + adjustmentsTotal;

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

    let validOptLineItems = null;
    if (Array.isArray(opt.quotation_line_items) && opt.quotation_line_items.length > 0) {
      const validOptProductIds = new Set(optProducts.map(p => p.id).filter(Boolean));
      const validOptProductTitles = new Set(optProducts.map(p => (p.title || '').trim().toLowerCase()).filter(Boolean));
      const filtered = opt.quotation_line_items.filter(item => {
        if (item.is_frame_product || (item.title && item.title.toLowerCase().trim() === 'ms work')) return true;
        if (item.is_manual || item.is_custom_item) return true;
        if (item.id && validOptProductIds.has(item.id)) return true;
        if (item.original_product_id && validOptProductIds.has(item.original_product_id)) return true;
        const itemTitle = (item.title || '').trim().toLowerCase();
        if (itemTitle && validOptProductTitles.has(itemTitle)) return true;
        return false;
      });
      if (filtered.length > 0) {
        // Find which products from optProducts are NOT covered by filtered line items
        const coveredOptIds = new Set();
        const coveredOptTitles = new Set();
        filtered.forEach(it => {
          if (it.id) coveredOptIds.add(String(it.id));
          if (it.original_product_id) coveredOptIds.add(String(it.original_product_id));
          if (it.title) coveredOptTitles.add(it.title.trim().toLowerCase());
        });

        optProducts.forEach((p, pIdx) => {
          const isCovered = (p.id && (coveredOptIds.has(String(p.id)))) ||
                            (p.title && coveredOptTitles.has((p.title || '').trim().toLowerCase()));
          if (!isCovered) {
            const q = parseFloat(p.quantity !== undefined ? p.quantity : 1) || 1;
            const pAmt = (parseFloat(p.amount) > 0 ? parseFloat(p.amount) : 0) ||
                         (parseFloat(p.rounded_total) > 0 ? parseFloat(p.rounded_total) : 0) ||
                         (Math.round(parseFloat(p.grand_total) || 0));
            const r = q > 0 ? Number((pAmt / q).toFixed(2)) : pAmt;
            filtered.push({
              ...p,
              id: p.id || `opt_line_missing_${pIdx + 1}`,
              original_product_id: p.id,
              original_index: pIdx,
              is_frame_product: false,
              title: p.title || `PRODUCT ${pIdx + 1}`,
              specification: p.specification || '',
              show_specification: p.show_specification !== undefined ? Boolean(p.show_specification) : Boolean(p.specification && p.specification.trim()),
              units: p.units || 'LS',
              quantity: q,
              rate: r,
              amount: pAmt,
              rounded_total: pAmt
            });
          }
        });

        validOptLineItems = filtered;
      }
    }

    const optLineItemsSum = validOptLineItems
      ? validOptLineItems.reduce((acc, it) => acc + (parseFloat(it.amount) || 0), 0)
      : 0;

    const optSum = optLineItemsSum > 0
      ? optLineItemsSum
      : optProducts.reduce((acc, p) => {
          const pAmt = (parseFloat(p.amount) > 0 ? parseFloat(p.amount) : 0) ||
                       (parseFloat(p.rounded_total) > 0 ? parseFloat(p.rounded_total) : 0) ||
                       (Math.round(parseFloat(p.grand_total) || 0));
          return acc + pAmt;
        }, 0);

    const optRounded = (opt.custom_amount_override && opt.custom_rounded_total !== undefined && parseFloat(opt.custom_rounded_total) > 0)
      ? parseFloat(opt.custom_rounded_total) || 0
      : (optProducts.length > 0 ? optSum : (parseFloat(opt.rounded_total) || 0));

    const optTransportationTotal = getTransportationCharges(opt);
    const optTaxable = Math.max(0, optRounded - optTransportationTotal);
    const optTax = opt.include_tax !== undefined ? Boolean(opt.include_tax) : true;
    const optGstPct = opt.gst_percent !== undefined ? parseFloat(opt.gst_percent) : 18;
    const optGstAmt = !optTax ? 0 : Math.round(optTaxable * (optGstPct / 100));
    const optAdjustments = Array.isArray(opt.custom_adjustments) ? opt.custom_adjustments : [];
    const optAdjTotal = optAdjustments.reduce((sum, adj) => {
      const amt = parseFloat(adj.amount) || 0;
      return adj.type === 'subtract' ? sum - amt : sum + amt;
    }, 0);
    const optGrandTotal = optRounded + optGstAmt + optAdjTotal;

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

  // If quotation_line_items has been customized, ensure it only contains items valid for rawProducts AND matches ms_rate_mode
  if (Array.isArray(quoteData.quotation_line_items) && quoteData.quotation_line_items.length > 0) {
    const hasFrameItem = quoteData.quotation_line_items.some(item =>
      item.is_frame_product || (item.title && item.title.toLowerCase().trim() === 'ms work')
    );

    const anyProdHasFrame = rawProducts.some(p => {
      let fItems = [];
      if (Array.isArray(p.frame_items)) fItems = p.frame_items;
      else if (typeof p.frame_items === 'string') {
        try { fItems = JSON.parse(p.frame_items || '[]'); } catch (e) {}
      }
      const isInc = p.include_frame !== undefined ? Boolean(p.include_frame) : (fItems.length > 0);
      const fTot = isInc ? fItems.reduce((acc, item) => acc + (parseFloat(item.total) || 0), 0) : 0;
      const tfs = p.total_frame_section !== undefined && p.total_frame_section > 0 ? parseFloat(p.total_frame_section) : (fTot + (p.frame_margin_amount || 0));
      return isInc && (tfs > 0 || fItems.length > 0);
    });

    const isModeMismatch = (!isSeparateMsWork && hasFrameItem) || (isSeparateMsWork && anyProdHasFrame && !hasFrameItem);

    if (!isModeMismatch) {
      const validProductIds = new Set(rawProducts.map(p => p.id).filter(Boolean));
      const validProductTitles = new Set(rawProducts.map(p => (p.title || '').trim().toLowerCase()).filter(Boolean));

      const filtered = quoteData.quotation_line_items.filter(item => {
        if (item.is_frame_product || (item.title && item.title.toLowerCase().trim() === 'ms work')) {
          return isSeparateMsWork;
        }
        if (item.is_manual || item.is_custom_item) {
          return true;
        }
        if (item.id && validProductIds.has(item.id)) {
          return true;
        }
        if (item.original_product_id && validProductIds.has(item.original_product_id)) {
          return true;
        }
        const itemTitle = (item.title || '').trim().toLowerCase();
        if (itemTitle && validProductTitles.has(itemTitle)) {
          return true;
        }
        return false;
      });

      if (filtered.length > 0) {
        // Find which products from rawProducts are NOT covered in filtered line items
        const coveredIds = new Set();
        const coveredTitles = new Set();
        filtered.forEach(it => {
          if (it.id) coveredIds.add(String(it.id));
          if (it.original_product_id) coveredIds.add(String(it.original_product_id));
          if (it.title) coveredTitles.add(it.title.trim().toLowerCase());
        });

        rawProducts.forEach((prod, pIdx) => {
          const isCovered = (prod.id && coveredIds.has(String(prod.id))) ||
                            (prod.title && coveredTitles.has((prod.title || '').trim().toLowerCase()));
          if (!isCovered) {
            const q = parseFloat(prod.quantity !== undefined ? prod.quantity : 1) || 1;
            const amt = (parseFloat(prod.amount) > 0 ? parseFloat(prod.amount) : 0) ||
                        (parseFloat(prod.rounded_total) > 0 ? parseFloat(prod.rounded_total) : 0) ||
                        (Math.round(parseFloat(prod.grand_total) || 0));
            const r = q > 0 ? Number((amt / q).toFixed(2)) : amt;

            filtered.push({
              ...prod,
              id: prod.id || `prod_${pIdx + 1}`,
              original_product_id: prod.id,
              original_index: pIdx,
              is_frame_product: false,
              title: prod.title || `PRODUCT ${pIdx + 1}`,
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
          }
        });

        return filtered.map(item => ({
          ...item,
          show_specification: item.show_specification !== undefined
            ? Boolean(item.show_specification)
            : Boolean(item.specification && item.specification.trim())
        }));
      }
    }
  }

  // 1. Filter out any accidental duplicate MS Work rows from prior state saves
  let seenFrameProduct = false;
  const cleanProducts = rawProducts.filter(p => {
    const isFrame = p.is_frame_product || (p.title && p.title.toLowerCase().trim() === 'ms work');
    if (isFrame) {
      if (!isSeparateMsWork) return false;
      if (seenFrameProduct) return false;
      seenFrameProduct = true;
    }
    return true;
  });

  const alreadyHasFrameProduct = seenFrameProduct;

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

    // If MS Work is already in the list as a separate item, do NOT split this product again
    if (alreadyHasFrameProduct) {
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

      lineItems.push({
        ...prod,
        id: prod.id || `prod_${pIdx + 1}`,
        original_index: pIdx,
        is_frame_product: false,
        title: prod.title || `PRODUCT ${pIdx + 1}`,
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

    // Check if structure & frame materials are included for this product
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

    if (isFrameIncluded && (totalFrameSection > 0 || frameItems.length > 0) && isSeparateMsWork) {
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

      lineItems.push({
        ...prod,
        id: prod.id || `prod_${pIdx + 1}`,
        original_index: pIdx,
        is_frame_product: false,
        title: prod.title || `PRODUCT ${pIdx + 1}`,
        specification: prod.specification || '',
        show_specification: prod.show_specification !== undefined
          ? Boolean(prod.show_specification)
          : Boolean(prod.specification && prod.specification.trim()),
        units: prod.units || 'LS',
        quantity: mainQty,
        rate: mainRate,
        amount: mainSignageAmt,
        rounded_total: mainSignageAmt
      });

      // 2. MS Work Product (Structure & Frame)
      const frameAmt = Math.round(totalFrameSection);
      lineItems.push({
        id: `${prod.id || `prod_${pIdx + 1}`}_ms_work`,
        parent_product_id: prod.id || `prod_${pIdx + 1}`,
        original_index: pIdx,
        is_frame_product: true,
        title: 'MS Work',
        specification: '',
        show_specification: false,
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

      lineItems.push({
        ...prod,
        id: prod.id || `prod_${pIdx + 1}`,
        original_index: pIdx,
        is_frame_product: false,
        title: prod.title || `PRODUCT ${pIdx + 1}`,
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
    }
  });

  return lineItems;
}
