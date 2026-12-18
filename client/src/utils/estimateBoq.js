import { isAcpWorkCategory } from './presetUtils.js';

export function getEstimateMaterials(currentProd) {
  let currentMaterials = [];
  if (Array.isArray(currentProd.material_items)) {
    currentMaterials = currentProd.material_items;
  } else if (typeof currentProd.material_items === 'string') {
    try { currentMaterials = JSON.parse(currentProd.material_items); } catch { currentMaterials = []; }
  }
  if (!Array.isArray(currentMaterials)) currentMaterials = [];
  return currentMaterials;
}

export function getEstimateTotals(currentProd) {
  const materialTotal = parseFloat(currentProd.material_total) || 0;
  const expensesTotal = parseFloat(currentProd.expenses_total) || 0;
  const profitMarginPercent = currentProd.profit_percent !== undefined ? (parseFloat(currentProd.profit_percent) || 0) : 40;
  const profitMarginAmount = parseFloat(currentProd.profit_amount) || 0;

  const isFrameIncluded = currentProd.include_frame !== undefined
    ? Boolean(currentProd.include_frame)
    : (Array.isArray(currentProd.frame_items) && currentProd.frame_items.length > 0);
  const currentFrameItems = isFrameIncluded && Array.isArray(currentProd.frame_items) ? currentProd.frame_items : [];

  const frameTotal = isFrameIncluded ? (parseFloat(currentProd.frame_total) || 0) : 0;
  const frameMarginPercent = currentProd.frame_margin_percent !== undefined ? (parseFloat(currentProd.frame_margin_percent) || 0) : 30;
  const frameMarginAmount = isFrameIncluded ? (parseFloat(currentProd.frame_margin_amount) || 0) : 0;
  const totalFrameSection = isFrameIncluded ? (parseFloat(currentProd.total_frame_section) || frameTotal) : 0;

  // Split: 15% Design/Recce/Transport & 25% Service Charge
  // Signage Subtotal includes Materials and Processing/Labor Expenses
  const combinedSubtotal = parseFloat(currentProd.subtotal) || (materialTotal + expensesTotal);
  const designTransportPercent = currentProd.design_transport_percent !== undefined
    ? (parseFloat(currentProd.design_transport_percent) || 0)
    : (profitMarginPercent === 40 ? 15 : Number((profitMarginPercent * (15 / 40)).toFixed(2)));
  const serviceChargePercent = currentProd.service_charge_percent !== undefined
    ? (parseFloat(currentProd.service_charge_percent) || 0)
    : (profitMarginPercent === 40 ? 25 : Number((profitMarginPercent * (25 / 40)).toFixed(2)));
  const designTransportAmount = currentProd.design_transport_amount !== undefined
    ? (parseFloat(currentProd.design_transport_amount) || 0)
    : Number(((combinedSubtotal * designTransportPercent) / 100).toFixed(2));
  const serviceChargeAmount = currentProd.service_charge_amount !== undefined
    ? (parseFloat(currentProd.service_charge_amount) || 0)
    : Number(((combinedSubtotal * serviceChargePercent) / 100).toFixed(2));

  const mainSignageTotal = parseFloat(currentProd.main_signage_total) || (parseFloat(currentProd.pre_tax_total) || (combinedSubtotal + profitMarginAmount));

  const isManualCustomTotal = Boolean(
    currentProd.custom_amount_override ||
    (currentProd.custom_rounded_total !== undefined && parseFloat(currentProd.custom_rounded_total) > 0)
  );
  const calculatedGrandTotal = mainSignageTotal + (isFrameIncluded ? totalFrameSection : 0);
  const grandTotal = isManualCustomTotal
    ? (parseFloat(currentProd.grand_total) || calculatedGrandTotal)
    : calculatedGrandTotal;
  const roundedTotal = isManualCustomTotal
    ? (parseFloat(currentProd.custom_rounded_total) || parseFloat(currentProd.rounded_total) || Math.round(grandTotal))
    : Math.round(grandTotal);

  return {
    materialTotal, expensesTotal, isFrameIncluded, currentFrameItems, frameTotal,
    frameMarginPercent, frameMarginAmount, totalFrameSection, combinedSubtotal, designTransportPercent,
    serviceChargePercent, designTransportAmount, serviceChargeAmount, mainSignageTotal, roundedTotal
  };
}

export function getEstimateExpenses(currentProd, quoteData) {
  let rawExpenses = currentProd?.expenses;
  if (typeof rawExpenses === 'string') {
    try { rawExpenses = JSON.parse(rawExpenses); } catch (e) { rawExpenses = {}; }
  }
  if (!rawExpenses || typeof rawExpenses !== 'object' || (typeof rawExpenses === 'object' && Object.keys(rawExpenses).length === 0)) {
    rawExpenses = quoteData?.expenses || {};
    if (typeof rawExpenses === 'string') {
      try { rawExpenses = JSON.parse(rawExpenses); } catch (e) { rawExpenses = {}; }
    }
  }
  if (!rawExpenses || typeof rawExpenses !== 'object') {
    rawExpenses = {};
  }

  const labels = {
    cnc: 'CNC Cutting Charge',
    bending: 'Channel Bending Charge',
    labor: 'Production Labour',
    erection: 'Erection Labour',
    transport: 'Transportation Charges',
    recce: 'Site Visit & Recce',
    sampling: 'Sampling & Mockup',
    cnc_cutting_charge: 'CNC Cutting Charge',
    channel_bending_charge: 'Channel Bending Charge',
    production_labour: 'Production Labour',
    erection_labour: 'Erection Labour',
    transportation_charges: 'Transportation Charges'
  };
  const defaultUnits = {
    cnc: 'Sq.Ft',
    cnc_cutting_charge: 'Sq.Ft',
    bending: 'Mtr',
    channel_bending_charge: 'Mtr',
    labor: 'LS',
    production_labour: 'LS',
    erection: 'LS',
    erection_labour: 'LS',
    transport: 'Km',
    transportation_charges: 'Km',
    recce: 'LS',
    sampling: 'Job'
  };

  const isAcp = isAcpWorkCategory(currentProd?.category || quoteData?.category);

  if (Array.isArray(rawExpenses)) {
    return rawExpenses
      .filter(item => {
        if (!item || typeof item !== 'object') return false;
        if (isAcp) return true;
        const amt = parseFloat(item.cost !== undefined ? item.cost : (item.amount !== undefined ? item.amount : item.total)) || 0;
        const qty = parseFloat(item.qty) || 0;
        return amt > 0 || qty > 0;
      })
      .map(item => {
        const name = typeof item === 'object' && item !== null ? (item.name || item.title || 'Labour Charge') : 'Labour Charge';
        const size = typeof item === 'object' && item !== null ? (item.size || '-') : '-';
        const defaultU = defaultUnits[item.key] || defaultUnits[name.toLowerCase().replace(/[^a-z0-9]/g, '_')] || 'Job';
        const unit = (typeof item === 'object' && item !== null && item.unit && item.unit !== 'Job') ? item.unit : defaultU;
        const qty = typeof item === 'object' && item !== null ? (item.qty !== undefined ? (parseFloat(item.qty) || 0) : 0) : 0;
        const rate = typeof item === 'object' && item !== null ? (item.rate !== undefined ? (parseFloat(item.rate) || 0) : (parseFloat(item.amount) || 0)) : 0;
        const amt = typeof item === 'object' && item !== null ? parseFloat(item.cost !== undefined ? item.cost : (item.amount !== undefined ? item.amount : item.total)) || Number((qty * rate).toFixed(2)) : 0;
        return { name, size, unit, qty, rate, amount: amt };
      });
  }

  return Object.entries(rawExpenses)
    .filter(([key, val]) => {
      if (!val) return false;
      if (isAcp) return true;
      const amt = typeof val === 'object' && val !== null ? parseFloat(val.cost !== undefined ? val.cost : (val.amount !== undefined ? val.amount : val.total)) || 0 : parseFloat(val) || 0;
      const qty = typeof val === 'object' && val !== null && val.qty !== undefined ? parseFloat(val.qty) || 0 : 0;
      if (typeof val === 'object' && val !== null) {
        return amt > 0 || qty > 0 || (val.name && !val.name.toLowerCase().includes('default'));
      }
      return amt > 0;
    })
    .map(([key, val]) => {
      const isObj = typeof val === 'object' && val !== null;
      const defaultName = labels[key] || key.split('_').filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      const defaultU = defaultUnits[key] || 'Job';
      const name = isObj ? (val.name || defaultName) : defaultName;
      const size = isObj ? (val.size || '-') : '-';
      const unit = (isObj && val.unit && val.unit !== 'Job') ? val.unit : defaultU;
      const qty = isObj && val.qty !== undefined ? (parseFloat(val.qty) || 0) : 0;
      const rate = isObj && val.rate !== undefined ? (parseFloat(val.rate) || 0) : 0;
      const amt = isObj ? parseFloat(val.cost !== undefined ? val.cost : (val.amount !== undefined ? val.amount : val.total)) || Number((qty * rate).toFixed(2)) : parseFloat(val) || 0;
      return { name, size, unit, qty, rate, amount: amt };
    });
}
