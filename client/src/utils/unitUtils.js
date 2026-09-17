// Comprehensive Signage & Estimation Unit Utilities & Dynamic Unit Equations
// Measurement rules:
// - Sq.Ft: Dimensions standardly entered in INCHES: (W_in × H_in) ÷ 144
// - Sq.In: Dimensions standardly entered in INCHES: W_in × H_in
// - Sq.Mtr: Dimensions entered directly in METRES: W_m × H_m
// - Mtr: Linear/perimeter dimensions entered directly in METRES: 2 × (W_m + H_m) or W_m
// - Ft: Linear/perimeter dimensions entered directly in FEET: 2 × (W_ft + H_ft) or W_ft
// - Count / Bulk (nos, PC, Roll, pkt, Kg, Ltr, LS, Km): Direct quantity

export const STANDARD_UNITS = [
  'Sq.Ft',
  'Mtr',
  'Sq.Mtr',
  'Ft',
  'Sq.In',
  'nos',
  'PC',
  'Roll',
  'pkt',
  'Kg',
  'Ltr',
  'LS',
  'Km',
  'Box',
  'Set'
];

export function isAreaUnit(unit = '') {
  if (!unit) return true;
  const u = unit.toString().toLowerCase().trim();
  return (
    u === 'sqft' || u === 'sq.ft' || u === 'sq.ft.' || u === 'sqft.' ||
    u === 'sqmtr' || u === 'sq.mtr' || u === 'sq.mtr.' || u === 'sqm' || u === 'sq.m' || u === 'sq.m.' ||
    u === 'sqin' || u === 'sq.in' || u === 'sq.in.'
  );
}

export function isLinearUnit(unit = '') {
  if (!unit) return false;
  const u = unit.toString().toLowerCase().trim();
  return (
    u === 'mtr' || u === 'meter' || u === 'meters' || u === 'rmtr' || u === 'r.mtr' ||
    u === 'ft' || u === 'feet' || u === 'rft' || u === 'r.ft'
  );
}

export function isDimensionApplicable(unit = '') {
  return isAreaUnit(unit) || isLinearUnit(unit);
}

export function normalizeUnit(unit = '') {
  if (!unit) return 'Sq.Ft';
  const u = unit.toString().trim();
  const lower = u.toLowerCase();
  if (lower === 'sqft' || lower === 'sq.ft' || lower === 'sq.ft.' || lower === 'sqft.') return 'Sq.Ft';
  if (lower === 'sqmtr' || lower === 'sq.mtr' || lower === 'sq.mtr.' || lower === 'sqm' || lower === 'sq.m' || lower === 'sq.m.') return 'Sq.Mtr';
  if (lower === 'sqin' || lower === 'sq.in' || lower === 'sq.in.') return 'Sq.In';
  if (lower === 'mtr' || lower === 'meter' || lower === 'meters' || lower === 'rmtr') return 'Mtr';
  if (lower === 'ft' || lower === 'feet' || lower === 'rft') return 'Ft';
  if (lower === 'nos' || lower === 'no' || lower === 'no.') return 'nos';
  if (lower === 'roll' || lower === 'rolls') return 'Roll';
  if (lower === 'pkt' || lower === 'packet') return 'pkt';
  if (lower === 'ls') return 'LS';
  if (lower === 'kg' || lower === 'kgs') return 'Kg';
  if (lower === 'ltr' || lower === 'liter' || lower === 'litre') return 'Ltr';
  if (lower === 'pc' || lower === 'pcs') return 'PC';
  if (lower === 'km') return 'Km';
  if (lower === 'box') return 'Box';
  if (lower === 'set') return 'Set';
  return u;
}

export const DIMENSION_UNITS = [
  { id: 'in', label: 'in (")', symbol: '"', name: 'Inches' },
  { id: 'ft', label: "ft (')", symbol: "'", name: 'Feet' },
  { id: 'm', label: 'm', symbol: 'm', name: 'Metres' },
  { id: 'mm', label: 'mm', symbol: 'mm', name: 'Millimetres' },
  { id: 'cm', label: 'cm', symbol: 'cm', name: 'Centimetres' }
];

export function getDefaultDimUnit(unit = 'Sq.Ft') {
  const norm = normalizeUnit(unit);
  if (norm === 'Mtr' || norm === 'Sq.Mtr') return 'm';
  if (norm === 'Ft') return 'ft';
  return 'in';
}

/**
 * Returns configuration metadata for dimensions based on material unit & selected dimension unit:
 * - placeholders, unit symbol, description for tooltips
 */
export function getUnitDimensionConfig(materialUnit = 'Sq.Ft', dimUnit = null) {
  const norm = normalizeUnit(materialUnit);
  const isApplicable = isDimensionApplicable(norm);
  const effectiveDimUnit = dimUnit || getDefaultDimUnit(norm);

  const symbolMap = { in: '"', ft: "'", m: 'm', mm: 'mm', cm: 'cm' };
  const labelMap = { in: 'in', ft: 'ft', m: 'm', mm: 'mm', cm: 'cm' };
  const nameMap = { in: 'Inches', ft: 'Feet', m: 'Metres', mm: 'Millimetres', cm: 'Centimetres' };

  const s = symbolMap[effectiveDimUnit] || '"';
  const l = labelMap[effectiveDimUnit] || 'in';
  const n = nameMap[effectiveDimUnit] || 'Inches';

  if (isApplicable) {
    return {
      dimUnit: effectiveDimUnit,
      symbol: s,
      wPlaceholder: `W (${l})`,
      hPlaceholder: `H (${l})`,
      wTitle: `Width in ${n} (${l})`,
      hTitle: `Height in ${n} (${l})`,
      unitLabel: norm,
      isApplicable: true
    };
  }

  // Count / Bulk / Non-dimensional units
  return {
    dimUnit: effectiveDimUnit,
    symbol: '',
    wPlaceholder: 'Qty',
    hPlaceholder: '-',
    wTitle: 'Quantity',
    hTitle: 'Not applicable for unit',
    unitLabel: norm,
    isApplicable: false
  };
}

/**
 * Calculate quantity from Width & Height based on:
 * 1. The target Material Unit (Sq.Ft, Mtr, Sq.Mtr, Ft, Sq.In, etc.)
 * 2. The entered Dimension Unit (in, ft, m, mm, cm)
 * 
 * @param {number|string} width - Width dimension
 * @param {number|string} height - Height dimension
 * @param {string} unit - Measurement unit of material (Sq.Ft, Mtr, Sq.Mtr, Ft, nos, etc.)
 * @param {number|string} manualQty - Fallback or manual quantity override
 * @param {string} dimUnit - Unit of the entered dimensions (in, ft, m, mm, cm)
 * @returns {number} Calculated quantity in material's unit
 */
export function calculateQuantity(width, height, unit = 'Sq.Ft', manualQty = '', dimUnit = null) {
  const norm = normalizeUnit(unit);
  const effectiveDimUnit = dimUnit || getDefaultDimUnit(norm);
  const w = parseFloat(width) || 0;
  const h = parseFloat(height) || 0;

  // 1. Non-dimensional or no dimensions entered: fallback to manual quantity or 0
  if (!isDimensionApplicable(norm) || (w <= 0 && h <= 0)) {
    if (manualQty !== '' && manualQty !== null && manualQty !== undefined) {
      const parsed = parseFloat(manualQty);
      return isNaN(parsed) ? 0 : parsed;
    }
    return 0;
  }

  // 2. AREA UNITS (Sq.Ft, Sq.Mtr, Sq.In)
  if (isAreaUnit(norm)) {
    // If only one dimension is entered, return that dimension as linear fallback
    if (w > 0 && h <= 0) return Number(w.toFixed(2));
    if (h > 0 && w <= 0) return Number(h.toFixed(2));

    // Target: Sq.Ft
    if (norm === 'Sq.Ft') {
      if (effectiveDimUnit === 'in') {
        // (W_in × H_in) ÷ 144
        return Number(((w * h) / 144).toFixed(2));
      }
      if (effectiveDimUnit === 'ft') {
        // W_ft × H_ft
        return Number((w * h).toFixed(2));
      }
      if (effectiveDimUnit === 'm') {
        // (W_m × H_m) × 10.7639104
        return Number(((w * h) * 10.7639104).toFixed(2));
      }
      if (effectiveDimUnit === 'mm') {
        // (W_mm × H_mm) ÷ 92903.04
        return Number(((w * h) / 92903.04).toFixed(2));
      }
      if (effectiveDimUnit === 'cm') {
        // (W_cm × H_cm) ÷ 929.0304
        return Number(((w * h) / 929.0304).toFixed(2));
      }
    }

    // Target: Sq.Mtr
    if (norm === 'Sq.Mtr') {
      if (effectiveDimUnit === 'm') {
        // W_m × H_m
        return Number((w * h).toFixed(3));
      }
      if (effectiveDimUnit === 'in') {
        // (W_in × H_in) ÷ 1550.0031
        return Number(((w * h) / 1550.0031).toFixed(3));
      }
      if (effectiveDimUnit === 'ft') {
        // (W_ft × H_ft) ÷ 10.7639104
        return Number(((w * h) / 10.7639104).toFixed(3));
      }
      if (effectiveDimUnit === 'mm') {
        // (W_mm × H_mm) ÷ 1000000
        return Number(((w * h) / 1000000).toFixed(3));
      }
      if (effectiveDimUnit === 'cm') {
        // (W_cm × H_cm) ÷ 10000
        return Number(((w * h) / 10000).toFixed(3));
      }
    }

    // Target: Sq.In
    if (norm === 'Sq.In') {
      if (effectiveDimUnit === 'in') {
        return Number((w * h).toFixed(2));
      }
      if (effectiveDimUnit === 'ft') {
        return Number(((w * h) * 144).toFixed(2));
      }
      if (effectiveDimUnit === 'm') {
        return Number(((w * h) * 1550.0031).toFixed(2));
      }
      if (effectiveDimUnit === 'mm') {
        return Number(((w * h) / 645.16).toFixed(2));
      }
      if (effectiveDimUnit === 'cm') {
        return Number(((w * h) / 6.4516).toFixed(2));
      }
    }
  }

  // 3. LINEAR UNITS (Mtr, Ft)
  if (isLinearUnit(norm)) {
    const isBoth = (w > 0 && h > 0);
    // Perimeter if both W & H given: 2 * (w + h). Single length if only one given: w or h.
    const rawSum = isBoth ? (2 * (w + h)) : (w > 0 ? w : h);

    // Target: Mtr
    if (norm === 'Mtr') {
      if (effectiveDimUnit === 'm') {
        return Number(rawSum.toFixed(2));
      }
      if (effectiveDimUnit === 'in') {
        // Inches to Metres: ÷ 39.3700787
        return Number((rawSum / 39.3700787).toFixed(2));
      }
      if (effectiveDimUnit === 'ft') {
        // Feet to Metres: ÷ 3.2808399
        return Number((rawSum / 3.2808399).toFixed(2));
      }
      if (effectiveDimUnit === 'mm') {
        return Number((rawSum / 1000).toFixed(2));
      }
      if (effectiveDimUnit === 'cm') {
        return Number((rawSum / 100).toFixed(2));
      }
    }

    // Target: Ft
    if (norm === 'Ft') {
      if (effectiveDimUnit === 'ft') {
        return Number(rawSum.toFixed(2));
      }
      if (effectiveDimUnit === 'in') {
        // Inches to Feet: ÷ 12
        return Number((rawSum / 12).toFixed(2));
      }
      if (effectiveDimUnit === 'm') {
        // Metres to Feet: × 3.2808399
        return Number((rawSum * 3.2808399).toFixed(2));
      }
      if (effectiveDimUnit === 'mm') {
        return Number((rawSum / 304.8).toFixed(2));
      }
      if (effectiveDimUnit === 'cm') {
        return Number((rawSum / 30.48).toFixed(2));
      }
    }
  }

  // 4. Fallback
  if (manualQty !== '' && manualQty !== null && manualQty !== undefined) {
    const parsed = parseFloat(manualQty);
    return isNaN(parsed) ? 1 : parsed;
  }
  return 1;
}

/**
 * Returns human-readable equation description or formula hint according to material unit & dimension unit.
 */
export function getUnitEquationText(unit = 'Sq.Ft', width = '', height = '', dimUnit = null) {
  const norm = normalizeUnit(unit);
  const effectiveDimUnit = dimUnit || getDefaultDimUnit(norm);
  const w = parseFloat(width) || 0;
  const h = parseFloat(height) || 0;

  const symbolMap = { in: '"', ft: "'", m: 'm', mm: 'mm', cm: 'cm' };
  const s = symbolMap[effectiveDimUnit] || effectiveDimUnit;

  if (norm === 'Sq.Ft') {
    if (w > 0 && h > 0) {
      if (effectiveDimUnit === 'in') {
        const sqft = ((w * h) / 144).toFixed(2);
        return `(${w}" × ${h}") ÷ 144 = ${sqft} Sq.Ft`;
      }
      if (effectiveDimUnit === 'ft') {
        const sqft = (w * h).toFixed(2);
        return `${w}' × ${h}' = ${sqft} Sq.Ft`;
      }
      if (effectiveDimUnit === 'm') {
        const sqft = calculateQuantity(w, h, 'Sq.Ft', '', 'm');
        return `(${w}m × ${h}m) × 10.76 = ${sqft} Sq.Ft`;
      }
      if (effectiveDimUnit === 'mm') {
        const sqft = calculateQuantity(w, h, 'Sq.Ft', '', 'mm');
        return `(${w}mm × ${h}mm) ÷ 92903 = ${sqft} Sq.Ft`;
      }
      if (effectiveDimUnit === 'cm') {
        const sqft = calculateQuantity(w, h, 'Sq.Ft', '', 'cm');
        return `(${w}cm × ${h}cm) ÷ 929 = ${sqft} Sq.Ft`;
      }
    }
    if (effectiveDimUnit === 'ft') return `Eq: W' × H' Sq.Ft`;
    if (effectiveDimUnit === 'in') return `Eq: (W" × H") ÷ 144 Sq.Ft`;
    return `Eq: W(${s}) × H(${s}) -> Sq.Ft`;
  }

  if (norm === 'Sq.Mtr') {
    if (w > 0 && h > 0) {
      if (effectiveDimUnit === 'm') {
        const sqmtr = (w * h).toFixed(3);
        return `${w}m × ${h}m = ${sqmtr} Sq.Mtr`;
      }
      if (effectiveDimUnit === 'in') {
        const sqmtr = calculateQuantity(w, h, 'Sq.Mtr', '', 'in');
        return `(${w}" × ${h}") ÷ 1550 = ${sqmtr} Sq.Mtr`;
      }
      if (effectiveDimUnit === 'ft') {
        const sqmtr = calculateQuantity(w, h, 'Sq.Mtr', '', 'ft');
        return `(${w}' × ${h}') ÷ 10.76 = ${sqmtr} Sq.Mtr`;
      }
      if (effectiveDimUnit === 'mm') {
        const sqmtr = calculateQuantity(w, h, 'Sq.Mtr', '', 'mm');
        return `(${w}mm × ${h}mm) ÷ 10⁶ = ${sqmtr} Sq.Mtr`;
      }
    }
    if (effectiveDimUnit === 'm') return `Eq: W(m) × H(m) Sq.Mtr`;
    return `Eq: W(${s}) × H(${s}) -> Sq.Mtr`;
  }

  if (norm === 'Mtr') {
    if (w > 0 && h > 0) {
      const qty = calculateQuantity(w, h, 'Mtr', '', effectiveDimUnit);
      if (effectiveDimUnit === 'm') return `Perimeter: 2×(${w}m+${h}m) = ${qty} Mtr`;
      if (effectiveDimUnit === 'in') return `Perimeter: 2×(${w}"+${h}") ÷ 39.37 = ${qty} Mtr`;
      if (effectiveDimUnit === 'ft') return `Perimeter: 2×(${w}'+${h}') ÷ 3.28 = ${qty} Mtr`;
      return `Perimeter: 2×(${w}${s}+${h}${s}) = ${qty} Mtr`;
    }
    if (w > 0) {
      const qty = calculateQuantity(w, 0, 'Mtr', '', effectiveDimUnit);
      if (effectiveDimUnit === 'm') return `Length: ${w}m = ${qty} Mtr`;
      if (effectiveDimUnit === 'in') return `Length: ${w}" ÷ 39.37 = ${qty} Mtr`;
      if (effectiveDimUnit === 'ft') return `Length: ${w}' ÷ 3.28 = ${qty} Mtr`;
      return `Length: ${w}${s} = ${qty} Mtr`;
    }
    if (effectiveDimUnit === 'm') return `Eq: Perimeter 2×(W+H) Mtr`;
    return `Eq: Perimeter 2×(W+H) [${s}] Mtr`;
  }

  if (norm === 'Ft') {
    if (w > 0 && h > 0) {
      const qty = calculateQuantity(w, h, 'Ft', '', effectiveDimUnit);
      if (effectiveDimUnit === 'ft') return `Perimeter: 2×(${w}'+${h}') = ${qty} Ft`;
      if (effectiveDimUnit === 'in') return `Perimeter: 2×(${w}"+${h}") ÷ 12 = ${qty} Ft`;
      if (effectiveDimUnit === 'm') return `Perimeter: 2×(${w}m+${h}m) × 3.28 = ${qty} Ft`;
      return `Perimeter: 2×(${w}${s}+${h}${s}) = ${qty} Ft`;
    }
    if (w > 0) {
      const qty = calculateQuantity(w, 0, 'Ft', '', effectiveDimUnit);
      if (effectiveDimUnit === 'ft') return `Length: ${w}' = ${qty} Ft`;
      if (effectiveDimUnit === 'in') return `Length: ${w}" ÷ 12 = ${qty} Ft`;
      return `Length: ${w}${s} = ${qty} Ft`;
    }
    if (effectiveDimUnit === 'ft') return `Eq: Perimeter 2×(W+H) Ft`;
    return `Eq: Perimeter 2×(W+H) [${s}] Ft`;
  }

  if (norm === 'Sq.In') {
    if (w > 0 && h > 0) {
      const qty = calculateQuantity(w, h, 'Sq.In', '', effectiveDimUnit);
      return `${w}${s} × ${h}${s} = ${qty} Sq.In`;
    }
    return `Eq: W × H Sq.In`;
  }

  if (norm === 'nos' || norm === 'PC') {
    return `Count (nos)`;
  }
  if (norm === 'Roll' || norm === 'pkt' || norm === 'LS') {
    return `Unit: ${norm}`;
  }
  if (norm === 'Kg' || norm === 'Ltr' || norm === 'Km') {
    return `Unit: ${norm}`;
  }

  return `Unit: ${norm}`;
}

