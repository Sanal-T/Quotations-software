// Comprehensive Signage & Estimation Unit Utilities & Dynamic Unit Equations
// Measurement rules:
// - Sq.Ft: Dimensions standardly entered in INCHES: (W_in × H_in) ÷ 144
// - Sq.In: Dimensions standardly entered in INCHES: W_in × H_in
// - Sq.Mtr: Dimensions entered directly in METRES: W_m × H_m
// - Mtr: Linear/perimeter dimensions entered directly in METRES: 2 × (W_m + H_m) or W_m
// - Ft: Linear/perimeter dimensions entered directly in FEET: 2 × (W_ft + H_ft) or W_ft
// - Count / Bulk (nos, PC, Roll, pkt, Kg, Ltr, LS, Km): Direct quantity

import { isLedStripItem } from './powerSupplyUtils.js';

export const STANDARD_UNITS = [
  'SQFT',
  'MTR',
  'SQ.MTR',
  'FT',
  'RFT',
  'SQ.IN',
  'NOS',
  'PCS',
  'ROLL',
  'PKT',
  'KG',
  'LTR',
  'L.S',
  'KM',
  'BOX',
  'SET'
];

export function isAreaUnit(unit = '') {
  if (!unit) return true;
  const u = unit.toString().toLowerCase().trim().replace(/[\s._-]/g, '');
  return (
    u === 'sqft' || u === 'sqf' || u === 'sft' || u === 'sqfeet' || u === 'squarefeet' ||
    u === 'sqmtr' || u === 'sqm' || u === 'squaremeter' ||
    u === 'sqin' || u === 'squareinch' || u.includes('sq')
  );
}

export function isLinearUnit(unit = '') {
  if (!unit) return false;
  const u = unit.toString().toLowerCase().trim().replace(/[\s._-]/g, '');
  return (
    u === 'mtr' || u === 'meter' || u === 'meters' || u === 'rmtr' ||
    u === 'ft' || u === 'feet' || u === 'rft' || u === 'runningfeet'
  );
}

export function isMeterUnit(unit = '') {
  if (!unit) return false;
  const u = unit.toString().toLowerCase().trim().replace(/[\s._-]/g, '');
  return u === 'mtr' || u === 'meter' || u === 'metre' || u === 'meters' || u === 'metres' || u === 'rmtr' || u === 'm';
}

export function isDimensionApplicable(unit = '') {
  if (isMeterUnit(unit)) return false;
  return isAreaUnit(unit) || isLinearUnit(unit);
}

export function normalizeUnit(unit = '') {
  if (!unit) return 'SQFT';
  const u = unit.toString().trim();
  const clean = u.toLowerCase().replace(/[\s._-]/g, '');
  if (['sqft', 'sqf', 'sft', 'sqfeet', 'sqfoot', 'squarefeet', 'squarefoot', 'sqft.'].includes(clean)) return 'SQFT';
  if (['sqmtr', 'sqm', 'squaremeter', 'squaremetre', 'sq.mtr', 'sq.mtr.'].includes(clean)) return 'SQ.MTR';
  if (['sqin', 'sq.in', 'squareinch', 'squareinches'].includes(clean)) return 'SQ.IN';
  if (['mtr', 'meter', 'metre', 'meters', 'metres', 'm'].includes(clean)) return 'MTR';
  if (['rft', 'runningfeet', 'rfeet', 'runningft', 'runningfoot'].includes(clean)) return 'RFT';
  if (['ft', 'feet', 'foot'].includes(clean)) return 'FT';
  if (['nos', 'no', 'num', 'numbers', 'number'].includes(clean)) return 'NOS';
  if (['roll', 'rolls'].includes(clean)) return 'ROLL';
  if (['pkt', 'pkts', 'packet', 'packets'].includes(clean)) return 'PKT';
  if (['ls', 'lumpsum', 'lump', 'l.s'].includes(clean)) return 'L.S';
  if (['kg', 'kgs', 'kilogram', 'kilograms'].includes(clean)) return 'KG';
  if (['ltr', 'ltrs', 'liter', 'liters', 'litre', 'litres'].includes(clean)) return 'LTR';
  if (['pc', 'pcs', 'piece', 'pieces'].includes(clean)) return 'PCS';
  if (['km', 'kilometer', 'kilometre'].includes(clean)) return 'KM';
  if (['box', 'boxes'].includes(clean)) return 'BOX';
  if (['set', 'sets'].includes(clean)) return 'SET';
  if (['mm', 'millimeter', 'millimeters'].includes(clean)) return 'MM';
  if (['inch', 'inches', 'in'].includes(clean)) return 'INCH';
  if (clean.includes('gauge')) {
    return u.charAt(0).toUpperCase() + u.slice(1);
  }
  return u.toUpperCase();
}

export const DIMENSION_UNITS = [
  { id: 'in', label: 'in (")', symbol: '"', name: 'Inches' },
  { id: 'ft', label: "ft (')", symbol: "'", name: 'Feet' },
  { id: 'm', label: 'm', symbol: 'm', name: 'Metres' },
  { id: 'mm', label: 'mm', symbol: 'mm', name: 'Millimetres' },
  { id: 'cm', label: 'cm', symbol: 'cm', name: 'Centimetres' }
];

export function getDefaultDimUnit(unit = 'SQFT') {
  const norm = normalizeUnit(unit);
  if (norm === 'MTR' || norm === 'SQ.MTR' || norm === 'Mtr' || norm === 'Sq.Mtr') return 'm';
  if (norm === 'FT' || norm === 'RFT' || norm === 'Ft') return 'ft';
  return 'in';
}

/**
 * Detects if a material represents the "Wire - letter width x 7.5" automated calculation
 */
export function isWireLetterWidthItem(name = '') {
  if (!name || typeof name !== 'string') return false;
  const n = name.toLowerCase().trim();
  return (n.includes('wire') && n.includes('letter width')) || n.includes('letter width x 7.5');
}

/**
 * Automates Wire quantity in meters from input letter width in inches:
 * Equation: Math.ceil((((value * 7.5) / 12) / 3.281) * 1.5)
 * Any decimal is rounded up to the next whole number (ceiling)
 */
export function calculateWireMeters(valInInches) {
  const num = parseFloat(valInInches) || 0;
  if (num <= 0) return 0;
  return Math.ceil((((num * 7.5) / 12) / 3.281) * 1.5);
}

/**
 * Human-readable wire calculation formula display
 */
export function getWireEquationText(valInInches, calculatedMeters) {
  const v = parseFloat(valInInches) || 0;
  if (v <= 0) return '';
  const m = calculatedMeters !== undefined && calculatedMeters !== '' && calculatedMeters !== null
    ? calculatedMeters
    : calculateWireMeters(v);
  return `(((${v}" × 7.5) ÷ 12) ÷ 3.281) × 1.5 = ${m} Mtr`;
}

/**
 * Detects if a material is a Silicon Curve Length item
 * e.g. "Silicon - 12 m/ curve length", "Silicone - 12 m/ curve length"
 */
export function isSiliconCurveLengthItem(name = '') {
  if (!name || typeof name !== 'string') return false;
  const n = name.toLowerCase().trim();
  return (n.includes('silicon') || n.includes('silicone')) && (n.includes('curve') || n.includes('12 m') || n.includes('12m'));
}

/**
 * Automates Silicon quantity (number of tubes/NOS) from input curve length in meters:
 * Equation: Math.ceil(curve_length / 12)
 * Any minute decimal is rounded up to the next whole number (ceiling).
 */
export function calculateSiliconQty(curveLengthMeters) {
  const val = parseFloat(curveLengthMeters) || 0;
  if (val <= 0) return 0;
  return Math.ceil(val / 12);
}

/**
 * Human-readable silicon calculation formula display
 */
export function getSiliconEquationText(curveLengthMeters, calculatedQty) {
  const v = parseFloat(curveLengthMeters) || 0;
  if (v <= 0) return '';
  const q = calculatedQty !== undefined && calculatedQty !== '' && calculatedQty !== null
    ? calculatedQty
    : calculateSiliconQty(v);
  return `(${v}m ÷ 12) = ${q} NOS`;
}

/**
 * Detects if a material is Gum Curve Length item (e.g. "Gum - 30 m/ curve length")
 */
export function isGumCurveLengthItem(name = '') {
  if (!name || typeof name !== 'string') return false;
  const n = name.toLowerCase().trim();
  return n.includes('gum') && (n.includes('curve') || n.includes('30 m') || n.includes('30m'));
}

export function calculateGumQty(curveLengthMeters) {
  const val = parseFloat(curveLengthMeters) || 0;
  if (val <= 0) return 0;
  return Math.ceil(val / 30);
}

/**
 * Human-readable gum calculation formula display
 */
export function getGumEquationText(curveLengthMeters, calculatedQty) {
  const v = parseFloat(curveLengthMeters) || 0;
  if (v <= 0) return '';
  const q = calculatedQty !== undefined && calculatedQty !== '' && calculatedQty !== null
    ? calculatedQty
    : calculateGumQty(v);
  return `(${v}m ÷ 30) = ${q} NOS`;
}

export function isCurveLengthMaterialItem(name = '') {
  return isSiliconCurveLengthItem(name) || isGumCurveLengthItem(name);
}

/**
 * Detects if a material name represents a standard 8x4 / 8*4 sheet product
 * e.g. "10MM Clear 8 X 4 AST", "17MM Bestwood 8 X 4", "16MM Plywood Prestige 8 X 4", "8X4X1.0MM Greenlam",
 * "3MM LEDSpecial 040 (437) AST", "3MM LED Special Yellow 236 Ast", "3MM LED Special Red 139 AST", "3MM LED Special Orange 268 AST", etc.
 */
export function is8x4SheetItem(name = '') {
  if (!name || typeof name !== 'string') return false;
  const n = name.trim();

  // 1. Explicit 8x4 or 4x8 dimension in title (e.g. "8x4", "8*4", "8 X 4", "8 X4", "8' x 4'", etc.)
  if (/(?:\b8\s*(?:'|ft)?\s*[*xX]\s*4(?![0-9])|\b4\s*(?:'|ft)?\s*[*xX]\s*8(?![0-9]))/i.test(n)) {
    return true;
  }

  // 2. LED Special / LEDSpecial acrylic sheet materials (standard 8*4 full sheets)
  // Covers "3MM LEDSpecial 040 (437) AST", "3MM LED Special Yellow 236 Ast",
  // "3MM LED Special Red 139 AST", "3MM LED Special Orange 268 AST", etc.
  if (/led\s*special/i.test(n)) {
    return true;
  }

  // 3. Known AST cast acrylic sheets (all AST cast acrylic sheets are standard 8x4 / 32 Sq.Ft)
  // e.g. "3MM ... AST", "2MM ... AST", "10MM ... AST"
  if (/\bast\b/i.test(n) && /\b\d+(?:\.\d+)?\s*mm\b/i.test(n)) {
    return true;
  }

  // 4. Exact normalized matching for target materials
  const clean = n.toLowerCase().replace(/[^a-z0-9]/g, '');
  const targets = [
    '3mmledspecial040437ast',
    '3mmledspecialyellow236ast',
    '3mmledspecialred139ast',
    '3mmledspecialorange268ast'
  ];
  return targets.some(t => clean.includes(t) || t.includes(clean));
}

/**
 * Calculates converted rate when changing unit between Piece/Full Sheet (NOS, PCS) and Sq.Ft (SQFT)
 * Standard 8x4 full sheet is 8 ft × 4 ft = 32 Sq.Ft.
 * Full piece rate ÷ 32 = Sq.Ft rate
 * Sq.Ft rate × 32 = Full piece rate
 */
export function convertSheetRateOnUnitChange(itemName = '', currentRate = 0, fromUnit = 'NOS', toUnit = 'SQFT', masterMaterials = []) {
  const normFrom = normalizeUnit(fromUnit);
  const normTo = normalizeUnit(toUnit);

  if (!is8x4SheetItem(itemName) || normFrom === normTo) {
    return currentRate;
  }

  const rateNum = parseFloat(currentRate) || 0;
  if (rateNum <= 0) return 0;

  const isFromArea = isAreaUnit(normFrom);
  const isToArea = isAreaUnit(normTo);

  // Look up master material for canonical reference rate if available
  const matchedMat = Array.isArray(masterMaterials)
    ? masterMaterials.find(m => (m.name || m.item || '').trim().toLowerCase() === itemName.trim().toLowerCase())
    : null;
  const masterDefaultRate = matchedMat ? (matchedMat.default_rate !== undefined ? matchedMat.default_rate : (matchedMat.rate !== undefined ? matchedMat.rate : null)) : null;
  const masterUnit = matchedMat?.unit ? normalizeUnit(matchedMat.unit) : 'NOS';

  // Case 1: Switching from Non-Area (e.g. NOS, PCS) -> Area (e.g. SQFT)
  // Divide full piece price by 32
  if (!isFromArea && isToArea) {
    if (masterDefaultRate && masterUnit !== 'SQFT') {
      if (Math.abs(rateNum - masterDefaultRate) < 0.05) {
        return Number((masterDefaultRate / 32).toFixed(2));
      }
    }
    return Number((rateNum / 32).toFixed(2));
  }

  // Case 2: Switching from Area (e.g. SQFT) -> Non-Area (e.g. NOS, PCS)
  // Multiply sqft price by 32 (or restore canonical master full piece rate)
  if (isFromArea && !isToArea) {
    if (masterDefaultRate && masterUnit !== 'SQFT') {
      const expectedSqft = masterDefaultRate / 32;
      if (Math.abs(rateNum - expectedSqft) < 0.05) {
        return masterDefaultRate;
      }
    }
    return Number((rateNum * 32).toFixed(2));
  }

  return currentRate;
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

    // Target: SQFT / Sq.Ft
    if (norm === 'SQFT' || norm === 'Sq.Ft') {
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

    // Target: SQ.MTR / Sq.Mtr
    if (norm === 'SQ.MTR' || norm === 'Sq.Mtr') {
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

    // Target: SQ.IN / Sq.In
    if (norm === 'SQ.IN' || norm === 'Sq.In') {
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

  // 3. LINEAR UNITS (MTR, FT, RFT)
  if (isLinearUnit(norm)) {
    const isBoth = (w > 0 && h > 0);
    // Perimeter if both W & H given: 2 * (w + h). Single length if only one given: w or h.
    const rawSum = isBoth ? (2 * (w + h)) : (w > 0 ? w : h);

    // Target: MTR / Mtr
    if (norm === 'MTR' || norm === 'Mtr') {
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

    // Target: FT / RFT / Ft
    if (norm === 'FT' || norm === 'RFT' || norm === 'Ft') {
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

export function getMaterialPieceCount(item) {
  const count = Number(item.piece_count);
  return Number.isFinite(count) ? Math.max(1, Math.floor(count)) : 1;
}

export function multiplyMaterialMeasure(measure, count) {
  return measure === '' ? '' : Number(((Number(measure) || 0) * count).toFixed(6));
}

export function usesMeterLength(item) {
  return isMeterUnit(item.unit) && !isLedStripItem(item) && !/\bwire\b/i.test(item.name) && !isWireLetterWidthItem(item.name);
}

export function syncMeterMeasure(item, field, previousItem = item) {
  if (!usesMeterLength(item)) return {};
  const count = getMaterialPieceCount(item);
  const lengthPattern = /^\s*(\d+(?:\.\d*)?|\.\d+)\s*(?:m|mtr|met(?:er|re)s?)?\s*$/i;
  const specs = String(item.description ?? '');
  if (specs.trim() && !lengthPattern.test(specs)) {
    return field === 'description' && lengthPattern.test(previousItem.description) ? { sqft: '' } : {};
  }
  if (field === 'description' && !specs.trim()) return { sqft: '' };
  if (field === 'description' || field === 'piece_count' || field === 'name' || field === 'unit') {
    const match = specs.match(lengthPattern);
    if (match) return { description: specs, sqft: multiplyMaterialMeasure(Number(match[1]), count) };
  }
  if (field === 'sqft' || ((field === 'name' || field === 'unit') && Number(item.sqft) > 0)) {
    return { description: item.sqft === '' ? '' : String(multiplyMaterialMeasure(item.sqft, 1 / count)) };
  }
  return {};
}

export function changeMaterialPieceCount(item, value) {
  const count = getMaterialPieceCount({ piece_count: value });
  return {
    piece_count: count,
    sqft: multiplyMaterialMeasure(item.sqft, count / getMaterialPieceCount(item))
  };
}

export function calculateMaterialMeasure(item) {
  const count = getMaterialPieceCount(item);
  const perPiece = item.sqft === '' ? '' : (Number(item.sqft) || 0) / count;
  return multiplyMaterialMeasure(
    calculateQuantity(item.width, item.height, item.unit, perPiece, item.dim_unit),
    count
  );
}

export function getMaterialPieceEquation(item) {
  const count = getMaterialPieceCount(item);
  if (count === 1) return '';
  const total = Number(item.sqft) || 0;
  return `${Number((total / count).toFixed(6))} × ${count} = ${total} ${item.unit || ''}`.trim();
}

/**
 * Returns human-readable equation description or formula hint according to material unit & dimension unit.
 */
export function getUnitEquationText(unit = 'SQFT', width = '', height = '', dimUnit = null) {
  const norm = normalizeUnit(unit);
  if (!isDimensionApplicable(norm)) return '';
  const effectiveDimUnit = dimUnit || getDefaultDimUnit(norm);
  const w = parseFloat(width) || 0;
  const h = parseFloat(height) || 0;

  const symbolMap = { in: '"', ft: "'", m: 'm', mm: 'mm', cm: 'cm' };
  const s = symbolMap[effectiveDimUnit] || effectiveDimUnit;

  if (norm === 'SQFT') {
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
        const sqft = calculateQuantity(w, h, 'SQFT', '', 'm');
        return `(${w}m × ${h}m) × 10.76 = ${sqft} Sq.Ft`;
      }
      if (effectiveDimUnit === 'mm') {
        const sqft = calculateQuantity(w, h, 'SQFT', '', 'mm');
        return `(${w}mm × ${h}mm) ÷ 92903 = ${sqft} Sq.Ft`;
      }
      if (effectiveDimUnit === 'cm') {
        const sqft = calculateQuantity(w, h, 'SQFT', '', 'cm');
        return `(${w}cm × ${h}cm) ÷ 929 = ${sqft} Sq.Ft`;
      }
    }
    return '';
  }

  if (norm === 'SQ.MTR') {
    if (w > 0 && h > 0) {
      if (effectiveDimUnit === 'm') {
        const sqmtr = (w * h).toFixed(3);
        return `${w}m × ${h}m = ${sqmtr} Sq.Mtr`;
      }
      if (effectiveDimUnit === 'in') {
        const sqmtr = calculateQuantity(w, h, 'SQ.MTR', '', 'in');
        return `(${w}" × ${h}") ÷ 1550 = ${sqmtr} Sq.Mtr`;
      }
      if (effectiveDimUnit === 'ft') {
        const sqmtr = calculateQuantity(w, h, 'SQ.MTR', '', 'ft');
        return `(${w}' × ${h}') ÷ 10.76 = ${sqmtr} Sq.Mtr`;
      }
      if (effectiveDimUnit === 'mm') {
        const sqmtr = calculateQuantity(w, h, 'SQ.MTR', '', 'mm');
        return `(${w}mm × ${h}mm) ÷ 10⁶ = ${sqmtr} Sq.Mtr`;
      }
      if (effectiveDimUnit === 'cm') {
        const sqmtr = calculateQuantity(w, h, 'SQ.MTR', '', 'cm');
        return `(${w}cm × ${h}cm) ÷ 10000 = ${sqmtr} Sq.Mtr`;
      }
    }
    return '';
  }

  if (norm === 'MTR') {
    if (w > 0 && h > 0) {
      const qty = calculateQuantity(w, h, 'MTR', '', effectiveDimUnit);
      if (effectiveDimUnit === 'm') return `Perimeter: 2×(${w}m+${h}m) = ${qty} Mtr`;
      if (effectiveDimUnit === 'in') return `Perimeter: 2×(${w}"+${h}") ÷ 39.37 = ${qty} Mtr`;
      if (effectiveDimUnit === 'ft') return `Perimeter: 2×(${w}'+${h}') ÷ 3.28 = ${qty} Mtr`;
      return `Perimeter: 2×(${w}${s}+${h}${s}) = ${qty} Mtr`;
    }
    if (w > 0) {
      const qty = calculateQuantity(w, 0, 'MTR', '', effectiveDimUnit);
      if (effectiveDimUnit === 'm') return `Length: ${w}m = ${qty} Mtr`;
      if (effectiveDimUnit === 'in') return `Length: ${w}" ÷ 39.37 = ${qty} Mtr`;
      if (effectiveDimUnit === 'ft') return `Length: ${w}' ÷ 3.28 = ${qty} Mtr`;
      return `Length: ${w}${s} = ${qty} Mtr`;
    }
    return '';
  }

  if (norm === 'FT' || norm === 'RFT') {
    if (w > 0 && h > 0) {
      const qty = calculateQuantity(w, h, 'FT', '', effectiveDimUnit);
      if (effectiveDimUnit === 'ft') return `Perimeter: 2×(${w}'+${h}') = ${qty} Ft`;
      if (effectiveDimUnit === 'in') return `Perimeter: 2×(${w}"+${h}") ÷ 12 = ${qty} Ft`;
      if (effectiveDimUnit === 'm') return `Perimeter: 2×(${w}m+${h}m) × 3.28 = ${qty} Ft`;
      return `Perimeter: 2×(${w}${s}+${h}${s}) = ${qty} Ft`;
    }
    if (w > 0) {
      const qty = calculateQuantity(w, 0, 'FT', '', effectiveDimUnit);
      if (effectiveDimUnit === 'ft') return `Length: ${w}' = ${qty} Ft`;
      if (effectiveDimUnit === 'in') return `Length: ${w}" ÷ 12 = ${qty} Ft`;
      return `Length: ${w}${s} = ${qty} Ft`;
    }
    return '';
  }

  if (norm === 'SQ.IN') {
    if (w > 0 && h > 0) {
      const qty = calculateQuantity(w, h, 'SQ.IN', '', effectiveDimUnit);
      return `${w}${s} × ${h}${s} = ${qty} Sq.In`;
    }
    return '';
  }

  return '';
}

function mapSpecUnitToken(token = '') {
  const t = token.toLowerCase().trim();
  if (!t) return null;
  if (t === '"' || t === "''" || t === 'in' || t === 'inch' || t === 'inches') return 'in';
  if (t === "'" || t === 'ft' || t === 'feet') return 'ft';
  if (t === 'mm') return 'mm';
  if (t === 'cm') return 'cm';
  if (t === 'm') return 'm';
  return null;
}

/**
 * Extracts width, height, and optional dimension unit from free-text SIZE / SPECS
 * such as "48 x 48", "48\" x 12\"", "8' x 4'", "1200mm x 600mm".
 */
export function parseDimensionsFromSpecs(specs = '') {
  if (!specs || typeof specs !== 'string') return null;
  const match = specs.match(
    /(\d+(?:\.\d+)?)\s*("|''|inches|inch|in|feet|ft|mm|cm|m|')?\s*[xX×*]\s*(\d+(?:\.\d+)?)\s*("|''|inches|inch|in|feet|ft|mm|cm|m|')?/i
  );
  if (!match) return null;
  const width = parseFloat(match[1]);
  const height = parseFloat(match[3]);
  if (!isFinite(width) || !isFinite(height) || width <= 0 || height <= 0) return null;
  const dimUnit = mapSpecUnitToken(match[2]) || mapSpecUnitToken(match[4]) || null;
  return { width, height, dimUnit };
}

