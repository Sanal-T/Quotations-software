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

  // 2. Processing & Labor Charges Total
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

  // 3. Service Charge (Profit Margin %) split: 15% Design & Operational + 25% Service Charge
  const baseForServiceCharge = materialTotal + expensesTotal;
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

  // 4. Signage Total Amount
  const preTaxTotal = Number((materialTotal + expensesTotal + profitAmount).toFixed(2));
  const mainSignageTotal = preTaxTotal;

  // 5. Substructure Steel Frame Section
  let frameItems = [];
  if (Array.isArray(source.frame_items)) {
    frameItems = source.frame_items;
  } else if (typeof source.frame_items === 'string') {
    try { frameItems = JSON.parse(source.frame_items || '[]'); } catch (e) { frameItems = []; }
  }
  const isFrameIncluded = source.include_frame !== undefined ? Boolean(source.include_frame) : (frameItems.length > 0);
  const frameTotal = isFrameIncluded ? frameItems.reduce((acc, item) => acc + (parseFloat(item.total) || 0), 0) : 0;
  const frameMarginPercent = source.frame_margin_percent !== undefined ? parseFloat(source.frame_margin_percent) : 30;
  const frameMarginAmount = isFrameIncluded ? Number(((frameTotal * frameMarginPercent) / 100).toFixed(2)) : 0;
  const totalFrameSection = isFrameIncluded ? Number((frameTotal + frameMarginAmount).toFixed(2)) : 0;

  // 6. Images
  let images = source.images || {};
  if (typeof images === 'string') {
    try { images = JSON.parse(images || '{}'); } catch (e) { images = {}; }
  }

  // 7. Combined Grand Total & Final Rounded LS Total
  const grandTotal = Number((mainSignageTotal + totalFrameSection).toFixed(2));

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
    frame_items: frameItems,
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

  // Calculate overall quotation sums (Sum of all product LS amounts)
  const calculatedSum = recalculatedProducts.reduce((acc, p) => {
    const pAmt = (parseFloat(p.amount) > 0 ? parseFloat(p.amount) : 0) ||
                 (parseFloat(p.rounded_total) > 0 ? parseFloat(p.rounded_total) : 0) ||
                 (Math.round(parseFloat(p.grand_total) || 0));
    return acc + pAmt;
  }, 0);

  const overallRoundedTotal = (source.custom_amount_override && source.custom_rounded_total !== undefined && parseFloat(source.custom_rounded_total) > 0)
    ? parseFloat(source.custom_rounded_total) || 0
    : (calculatedSum > 0 ? calculatedSum : (parseFloat(source.rounded_total) || Math.round(parseFloat(source.grand_total) || 0)));

  const isTaxEnabled = source.include_tax !== undefined
    ? Boolean(source.include_tax)
    : (source.tax_enabled !== undefined
        ? Boolean(source.tax_enabled)
        : (source.hide_tax ? false : (source.gst_percent !== 0)));

  const gstPercent = source.gst_percent !== undefined ? parseFloat(source.gst_percent) : 18;
  const gstAmount = !isTaxEnabled
    ? 0
    : (source.gst_amount !== undefined && source._customGstAmount
        ? parseFloat(source.gst_amount)
        : Math.round(overallRoundedTotal * (gstPercent / 100)));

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

  return {
    ...source,
    products: recalculatedProducts,
    activeProductIndex: activeIndex,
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
