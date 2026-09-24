const ExcelJS = require('exceljs');

/**
 * Normalizes string for easy matching
 */
function cleanStr(val) {
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

/**
 * Parses numeric value safely
 */
function parseNumber(val, defaultVal = 0) {
  if (val === null || val === undefined) return defaultVal;
  if (typeof val === 'number') return isNaN(val) ? defaultVal : val;
  const cleaned = String(val).replace(/[^0-9.-]/g, '');
  const n = parseFloat(cleaned);
  return isNaN(n) ? defaultVal : n;
}

/**
 * Determines default dimension unit based on unit
 */
function getDefaultDimUnit(unit = 'Sq.Ft') {
  const norm = cleanStr(unit).toLowerCase();
  if (['sq.mtr', 'sqmtr', 'sq mtr', 'sq.m', 'sqm', 'mtr', 'meter', 'm'].includes(norm)) return 'm';
  if (['ft', 'feet', 'rft', 'r.ft'].includes(norm)) return 'ft';
  return 'in';
}

/**
 * Determines if an item name represents an operational or labour charge
 */
function isLabourItem(name = '') {
  const n = cleanStr(name).toLowerCase();
  if (!n) return false;
  return (
    n.includes('labour') ||
    n.includes('labor') ||
    n.includes('charge') ||
    n.includes('charges') ||
    n.includes('bending') ||
    n.includes('cutting') ||
    n.includes('welding') ||
    n.includes('laser') ||
    n.includes('erection') ||
    n.includes('transport') ||
    n.includes('installation') ||
    n.includes('fitting') ||
    n.includes('service')
  );
}

/**
 * Matches CNC cutting thickness from item name or size string
 */
function detectCncThickness(name = '', size = '') {
  const combined = `${name} ${size}`.toLowerCase();
  const match = combined.match(/(\d+)\s*mm/);
  if (match) {
    return `${match[1]} mm`;
  }
  return '3 mm'; // Default CNC thickness
}

/**
 * Matches production labour size tier from item name
 */
function detectProductionLabourSize(name = '') {
  const n = cleanStr(name).toLowerCase();
  if (n.includes('below 12') || n.includes('below12') || n.includes('below-12')) return 'Below 12"';
  if (n.includes('12') && n.includes('14')) return '12" - 14"';
  if (n.includes('15') && n.includes('20')) return '15" - 20"';
  if (n.includes('20') && (n.includes('30') || n.includes('x 30') || n.includes('x30'))) return '20" x 30"';
  if (n.includes('above 24') || n.includes('above24')) return 'Above 24"';
  return '-';
}

/**
 * Normalizes power supply names to standard format
 */
function normalizePowerSupplyName(name = '', rate = 0) {
  const n = cleanStr(name).toLowerCase();
  if (!n.includes('power supply')) return name;

  const is5Year = n.includes('5 year') || n.includes('5yr') || n.includes('osram');
  const numRate = parseFloat(rate) || 0;

  if (is5Year) {
    // Check specific Osram rates first to resolve copy-paste mistakes in spreadsheet text
    if (numRate === 1960) return 'Osram Power Supply 60W 5 Year Warranty';
    if (numRate === 2970) return 'Osram Power Supply 150W 5 Year Warranty';
    if (numRate === 4920) return 'Osram Power Supply 400W 5 Year Warranty';

    const wattMatch = n.match(/(\d+)\s*w/i);
    const wattage = wattMatch ? wattMatch[1] : null;
    if (wattage === '150') return 'Osram Power Supply 150W 5 Year Warranty';
    if (wattage === '400') return 'Osram Power Supply 400W 5 Year Warranty';
    if (wattage === '60') return 'Osram Power Supply 60W 5 Year Warranty';

    return 'Osram Power Supply 60W 5 Year Warranty';
  } else {
    // Impex power supplies
    if (numRate === 467) return 'Impex Power Supply 100W 2 Year Warranty';
    if (numRate === 550) return 'Impex Power Supply 150W 2 Year Warranty';
    if (numRate === 555) return 'Impex Power Supply 200W 2 Year Warranty';
    if (numRate === 720) return 'Impex Power Supply 300W 2 Year Warranty';
    if (numRate === 765) return 'Impex Power Supply 400W 2 Year Warranty';
    if (numRate === 1105) return 'Impex Power Supply 500W 2 Year Warranty';
    if (numRate === 1230) return 'Impex Power Supply 600W 2 Year Warranty';
    if (numRate === 1620) {
      if (n.includes('800')) return 'Impex Power Supply 800W 2 Year Warranty';
      return 'Impex Power Supply 700W 2 Year Warranty';
    }

    const wattMatch = n.match(/(\d+)\s*w/i);
    const wattage = wattMatch ? wattMatch[1] : null;
    if (wattage) return `Impex Power Supply ${wattage}W 2 Year Warranty`;
    return 'Impex Power Supply 2 Year Warranty';
  }
}

/**
 * Normalizes operational charge names
 */
function normalizeOperationalLabour(name = '') {
  const n = cleanStr(name).toLowerCase();
  if (n.includes('channel bending')) return 'Channel Bending Charge';
  if (n.includes('fiber laser') || n.includes('laser cutting')) return 'Fiber Laser Cutting Charge';
  if (n.includes('titanium bending')) return 'SS Titanium Bending';
  if (n.includes('titanium welding')) return 'SS Titanium Welding';
  if (n.includes('erection')) return 'Erection Labour';
  if (n.includes('transport')) return 'Transportation';
  return name;
}

/**
 * Generates human-readable work specification from preset title code
 */
function generateSpecificationFromTitle(title) {
  if (!title) return '';
  const clean = cleanStr(title);
  if (!clean.includes('/')) {
    return clean;
  }
  const parts = clean.split('/').map(p => p.trim());
  const specParts = [];

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const upper = part.toUpperCase();

    // Channel / Profile
    if (upper === 'TRIM-60') specParts.push('60mm trim channel');
    else if (upper === 'TRIM-80') specParts.push('80mm trim channel');
    else if (upper === 'PLAIN-40') specParts.push('40mm plain channel');
    else if (upper === 'PLAIN-60') specParts.push('60mm plain channel');
    else if (upper === 'LIP-SS40') specParts.push('40mm SS lip profile channel');
    else if (upper === 'LIP-SS60') specParts.push('60mm SS lip profile channel');
    else if (upper === 'LIP-MS40') specParts.push('40mm MS lip profile channel');
    else if (upper === 'LIP-MS60') specParts.push('60mm MS lip profile channel');
    else if (upper === 'RL-SS') specParts.push('SS reverse lit profile channel');
    else if (upper === 'RL-MS') specParts.push('MS reverse lit profile channel');
    else if (upper === 'NL-MS') specParts.push('Fabricated MS letters');
    else if (upper === 'NL-SS') specParts.push('Fabricated SS letters');
    else if (upper === 'NL-3MMACRYLIC') specParts.push('Non-lit 3mm acrylic letters');
    else if (upper === 'NL-PVC') specParts.push('Non-lit solid PVC letters');
    
    // Acrylic / Substrate
    else if (upper === '3MMG1') specParts.push('3mm grade 1 acrylic');
    else if (upper === '4.5MMG1') specParts.push('4.5mm grade 1 acrylic');
    else if (upper === '3MM') specParts.push('3mm acrylic');
    else if (upper === '12MM') specParts.push('12mm acrylic');
    else if (upper === '18MM') specParts.push('18mm acrylic');

    // Tray / Backing
    else if (upper === 'ACP') specParts.push('LED tray ACP');
    else if (upper === 'PVC') specParts.push('LED tray PVC');

    // Illumination / Depth
    else if (upper === 'LTP') specParts.push('LED strip');
    else if (upper === 'LMS') specParts.push('LED module');
    else if (upper === 'LTP5Y') specParts.push('LED strip (5 year warranty)');
    else if (upper === '25-60MM') specParts.push('25-60mm depth');
    else specParts.push(part);
  }

  return specParts.join(', ');
}

/**
 * Classifies an item into material_items or labour_items
 */
function processItemRow(name, unit, rate, categoryOverride) {
  let itemName = cleanStr(name);
  let itemUnit = cleanStr(unit) || 'Nos';
  const itemRate = parseNumber(rate, 0);

  if (!itemName) return null;

  const isLabour = categoryOverride === 'labour' || (categoryOverride !== 'material' && isLabourItem(itemName));

  if (isLabour) {
    const isProduction = itemName.toLowerCase().includes('labour charge') || itemName.toLowerCase().includes('production') || categoryOverride === 'labour';
    const isCnc = itemName.toLowerCase().includes('cnc');
    
    let size = '-';
    let finalName = itemName;

    if (isCnc) {
      size = detectCncThickness(itemName);
      finalName = 'CNC Cutting Charge';
      if (!itemUnit || itemUnit.toLowerCase() === 'nos') itemUnit = 'Sq.Ft';
    } else if (isProduction) {
      size = detectProductionLabourSize(itemName);
      finalName = size !== '-' ? `Labour Charge ${size}` : itemName;
      if (!itemUnit || itemUnit.toLowerCase() === 'nos') itemUnit = 'Job';
    } else {
      finalName = normalizeOperationalLabour(itemName);
    }

    return {
      type: 'labour',
      item: {
        name: finalName,
        unit: itemUnit,
        size: size,
        rate: itemRate,
        cost: itemRate,
        qty: 0,
        amount: 0,
        type: isProduction ? 'production' : (isCnc ? 'cnc' : 'operational')
      }
    };
  } else {
    // Check if it is a power supply
    if (itemName.toLowerCase().includes('power supply')) {
      itemName = normalizePowerSupplyName(itemName, itemRate);
    }

    return {
      type: 'material',
      item: {
        name: itemName,
        unit: itemUnit,
        rate: itemRate,
        width: '',
        height: '',
        dim_unit: getDefaultDimUnit(itemUnit),
        sqft: 0,
        total: 0
      }
    };
  }
}

/**
 * Parses block-style sheet (preset title above item/unit/rate table)
 */
function parseBlockStyleSheet(worksheet) {
  const presets = [];
  let currentPreset = null;
  let currentSection = 'material';
  let headerColIndices = { item: 2, unit: 3, rate: 4 }; // Default to standard B, C, D cols

  // First pass: collect all non-empty rows as array of objects
  const rows = [];
  worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    const rowValues = [];
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      let val = cell.value;
      if (val && typeof val === 'object' && val.result !== undefined) {
        val = val.result;
      } else if (val && typeof val === 'object' && val.richText) {
        val = val.richText.map(t => t.text).join('');
      }
      rowValues[colNumber] = cleanStr(val);
    });
    rows.push({ rowNumber, values: rowValues });
  });

  for (let r = 0; r < rows.length; r++) {
    const { rowNumber, values: rowValues } = rows[r];
    const colA = cleanStr(rowValues[1]);
    const colB = cleanStr(rowValues[2]);
    const colC = cleanStr(rowValues[3]);
    const colD = cleanStr(rowValues[4]);

    // Check if next row is an "item | unit | rate" header row
    const nextRow = r + 1 < rows.length ? rows[r + 1].values : null;
    let nextRowIsItemHeader = false;
    if (nextRow) {
      const nextCellsLower = nextRow.map(c => cleanStr(c).toLowerCase());
      if (nextCellsLower.includes('item') && (nextCellsLower.includes('rate') || nextCellsLower.includes('unit'))) {
        nextRowIsItemHeader = true;
      }
    }

    // Check if current row is the "item | unit | rate" subheader row
    let itemIdx = -1;
    let unitIdx = -1;
    let rateIdx = -1;
    for (let i = 1; i < rowValues.length; i++) {
      const lower = cleanStr(rowValues[i]).toLowerCase();
      if (lower === 'item' || lower === 'item name' || lower === 'material' || lower === 'description') {
        itemIdx = i;
      } else if (lower === 'unit' || lower === 'uom') {
        unitIdx = i;
      } else if (lower === 'rate' || lower === 'price' || lower === 'cost' || lower === 'rate/unit') {
        rateIdx = i;
      }
    }

    if (itemIdx !== -1 && (rateIdx !== -1 || unitIdx !== -1)) {
      headerColIndices = {
        item: itemIdx,
        unit: unitIdx !== -1 ? unitIdx : itemIdx + 1,
        rate: rateIdx !== -1 ? rateIdx : itemIdx + 2
      };
      currentSection = 'material';
      continue;
    }

    // Check if this row is a PRESET TITLE HEADER:
    // Pattern 1: Col A has positive integer ID (e.g. 2, 3, 4) AND Col B has text (e.g. TRIM-60/3MMG1/ACP/LMS)
    const isNumberInColA = /^\d+$/.test(colA);
    const hasPresetCodeInColB = colB && (
      colB.toUpperCase().startsWith('TRIM-') ||
      colB.toUpperCase().startsWith('PLAIN-') ||
      colB.toUpperCase().startsWith('SIGN-') ||
      colB.toUpperCase().startsWith('BACKLIT-') ||
      colB.toUpperCase().startsWith('ACRYLIC-') ||
      colB.toUpperCase().startsWith('SS-') ||
      nextRowIsItemHeader
    );

    // Pattern 2: Single cell in row has "2 TRIM-60/..." or code and next row is item header
    const combinedColAB = colA && colB ? `${colA} ${colB}` : (colA || colB);
    const isNumberedTitle = /^\d+\s*[\.\-]?\s+[A-Za-z0-9]/.test(combinedColAB);

    const isPresetHeader = 
      (isNumberInColA && (colB.length > 2 && !colD && !colC)) ||
      hasPresetCodeInColB ||
      (nextRowIsItemHeader && (colA || colB));

    if (isPresetHeader) {
      let presetId = null;
      let title = '';

      if (isNumberInColA && colB) {
        presetId = parseInt(colA, 10);
        title = colB;
      } else if (isNumberedTitle) {
        const match = combinedColAB.match(/^(\d+)\s*[\.\-]?\s+(.*)$/);
        if (match) {
          presetId = parseInt(match[1], 10);
          title = match[2];
        } else {
          title = combinedColAB;
        }
      } else {
        title = colB || colA;
      }

      currentPreset = {
        id: presetId,
        title: cleanStr(title),
        category: 'Signage (BS)',
        description: generateSpecificationFromTitle(title),
        material_items: [],
        frame_items: [],
        labour_items: []
      };
      presets.push(currentPreset);
      currentSection = 'material';
      continue;
    }

    // If we have a current preset, process content rows
    if (currentPreset) {
      const nameVal = cleanStr(rowValues[headerColIndices.item] || colB);
      let unitVal = cleanStr(rowValues[headerColIndices.unit] || colC);
      let rateVal = rowValues[headerColIndices.rate] !== undefined ? rowValues[headerColIndices.rate] : colD;

      if (!nameVal) continue;

      // Section divider check: "production labour" (blue header in user's sheet)
      const nameLower = nameVal.toLowerCase();
      if (nameLower === 'production labour' || nameLower === 'labour charges' || nameLower === 'operational charges') {
        currentSection = 'labour';
        continue;
      }

      // If unit is empty and rate is empty, check if rate was placed in another column
      if (rateVal === '' || rateVal === undefined) {
        for (let c = headerColIndices.item + 1; c < rowValues.length; c++) {
          const num = parseNumber(rowValues[c], NaN);
          if (!isNaN(num)) {
            rateVal = num;
            break;
          }
        }
      }

      // If it's a production labour row like 'labour charge below 12"', unit is usually 'Job' or 'LS'
      if (nameLower.includes('labour charge') && !unitVal) {
        unitVal = 'Job';
      }

      const typeOverride = currentSection === 'labour' ? 'labour' : null;
      const processed = processItemRow(nameVal, unitVal, rateVal, typeOverride);

      if (processed) {
        if (processed.type === 'labour') {
          currentPreset.labour_items.push(processed.item);
        } else {
          currentPreset.material_items.push(processed.item);
        }
      }
    }
  }

  return presets;
}

/**
 * Parses tabular-style sheet (each row has preset title, item, unit, rate)
 */
function parseTabularSheet(worksheet) {
  const presetsMap = new Map();
  let colMap = {
    presetId: -1,
    presetTitle: -1,
    category: -1,
    itemType: -1,
    itemName: -1,
    unit: -1,
    rate: -1
  };

  let headerFound = false;

  worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    const rowValues = [];
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      let val = cell.value;
      if (val && typeof val === 'object' && val.result !== undefined) {
        val = val.result;
      } else if (val && typeof val === 'object' && val.richText) {
        val = val.richText.map(t => t.text).join('');
      }
      rowValues[colNumber] = cleanStr(val);
    });

    if (!headerFound) {
      for (let i = 1; i < rowValues.length; i++) {
        const lower = cleanStr(rowValues[i]).toLowerCase();
        if (lower === 'preset id' || lower === 'id' || lower === 'preset #') {
          colMap.presetId = i;
        } else if (lower === 'preset title' || lower === 'preset name' || lower === 'title' || lower === 'preset') {
          colMap.presetTitle = i;
        } else if (lower === 'category') {
          colMap.category = i;
        } else if (lower === 'type' || lower === 'item type') {
          colMap.itemType = i;
        } else if (lower === 'item' || lower === 'item name' || lower === 'material') {
          colMap.itemName = i;
        } else if (lower === 'unit' || lower === 'uom') {
          colMap.unit = i;
        } else if (lower === 'rate' || lower === 'price' || lower === 'cost') {
          colMap.rate = i;
        }
      }

      if (colMap.presetTitle !== -1 && colMap.itemName !== -1) {
        headerFound = true;
      }
      return;
    }

    const title = cleanStr(rowValues[colMap.presetTitle]);
    const itemName = cleanStr(rowValues[colMap.itemName]);
    if (!title || !itemName) return;

    const idVal = colMap.presetId !== -1 ? parseInt(rowValues[colMap.presetId], 10) : null;
    const category = colMap.category !== -1 ? (cleanStr(rowValues[colMap.category]) || 'Signage (BS)') : 'Signage (BS)';
    const itemTypeRaw = colMap.itemType !== -1 ? cleanStr(rowValues[colMap.itemType]).toLowerCase() : '';
    const unit = colMap.unit !== -1 ? cleanStr(rowValues[colMap.unit]) : '';
    const rate = colMap.rate !== -1 ? rowValues[colMap.rate] : 0;

    let preset = presetsMap.get(title);
    if (!preset) {
      preset = {
        id: isNaN(idVal) ? null : idVal,
        title: title,
        category: category,
        description: generateSpecificationFromTitle(title),
        material_items: [],
        frame_items: [],
        labour_items: []
      };
      presetsMap.set(title, preset);
    }

    let typeOverride = null;
    if (itemTypeRaw.includes('labour') || itemTypeRaw.includes('labor') || itemTypeRaw.includes('machine') || itemTypeRaw.includes('operation')) {
      typeOverride = 'labour';
    } else if (itemTypeRaw.includes('material')) {
      typeOverride = 'material';
    }

    const processed = processItemRow(itemName, unit, rate, typeOverride);
    if (processed) {
      if (processed.type === 'labour') {
        preset.labour_items.push(processed.item);
      } else {
        preset.material_items.push(processed.item);
      }
    }
  });

  return Array.from(presetsMap.values());
}

function isTabularSheet(worksheet) {
  let isTabular = false;
  worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber > 5 || isTabular) return;
    const cells = [];
    row.eachCell((cell) => {
      cells.push(cleanStr(cell.value).toLowerCase());
    });
    const hasPresetCol = cells.some(c => c.includes('preset title') || c.includes('preset name') || c === 'preset');
    const hasItemCol = cells.some(c => c === 'item' || c === 'item name' || c === 'material');
    if (hasPresetCol && hasItemCol) {
      isTabular = true;
    }
  });
  return isTabular;
}

/**
 * Main parse function for uploaded workbook buffer
 */
async function parsePresetWorkbook(buffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const allPresets = [];

  workbook.eachSheet((worksheet) => {
    let presets = [];
    if (isTabularSheet(worksheet)) {
      presets = parseTabularSheet(worksheet);
    } else {
      presets = parseBlockStyleSheet(worksheet);
      // Fallback if block parser found nothing
      if (presets.length === 0 || presets.every(p => p.material_items.length === 0 && p.labour_items.length === 0)) {
        const tabPresets = parseTabularSheet(worksheet);
        if (tabPresets.length > 0) presets = tabPresets;
      }
    }

    presets.forEach(p => {
      if (p.title && (p.material_items.length > 0 || p.labour_items.length > 0)) {
        allPresets.push(p);
      }
    });
  });

  return allPresets;
}

/**
 * Generates an Excel Template pre-populated with examples
 */
async function generatePresetExcelTemplate() {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Interext Quotation System';
  workbook.created = new Date();

  // Sheet 1: Block Format (Matches user's spreadsheet structure)
  const sheet1 = workbook.addWorksheet('Block Format (Recommended)');
  
  sheet1.columns = [
    { header: '', key: 'colA', width: 4 },
    { header: '', key: 'item', width: 35 },
    { header: '', key: 'unit', width: 15 },
    { header: '', key: 'rate', width: 15 },
    { header: '', key: 'notes', width: 35 }
  ];

  // Title info banner
  const titleRow = sheet1.addRow(['', 'PRESET CATALOG TEMPLATE - BLOCK FORMAT', '', '', '']);
  titleRow.font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
  titleRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD97706' } }; // Amber-600
  titleRow.alignment = { vertical: 'middle' };
  sheet1.mergeCells('B1:E1');

  sheet1.addRow([]);

  // Example Preset 1
  const p1Header = sheet1.addRow(['', '2  TRIM-60/3MMG1/ACP/LMS', '', '', 'Category: Signage (BS)']);
  p1Header.font = { bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
  p1Header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF59E0B' } }; // Amber-500
  sheet1.mergeCells('B3:D3');

  const p1Cols = sheet1.addRow(['', 'item', 'unit', 'rate', 'Charge Type']);
  p1Cols.font = { bold: true, size: 10 };
  p1Cols.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFDE68A' } }; // Amber-200

  const p1Items = [
    ['', '3mm G1 sheet', 'sqft', 43, 'Material'],
    ['', 'Trim 60', 'mtr', 100, 'Material'],
    ['', '3mm Acp sheet', 'sqft', 45, 'Material'],
    ['', 'lm module', 'nos', 8, 'Material'],
    ['', 'Impex Power Supply 100W 2 Year Warranty', 'nos', 467, 'Material / Power Supply'],
    ['', 'Osram Power Supply 60W 5 Year Warranty', 'nos', 1960, 'Material / Power Supply (Osram 60W)'],
    ['', 'Osram Power Supply 150W 5 Year Warranty', 'nos', 2970, 'Material / Power Supply (Osram 150W)'],
    ['', 'Osram Power Supply 400W 5 Year Warranty', 'nos', 4920, 'Material / Power Supply (Osram 400W)'],
    ['', 'acrylic gum', 'nos', 18, 'Material'],
    ['', 'silicon', 'nos', 15, 'Material'],
    ['', 'screw', 'pkt', 2, 'Material'],
    ['', 'wire', 'bundle', 1, 'Material'],
    ['', 'cnc cutting charges', 'sqft', 15, 'Machine (3mm thickness)'],
    ['', 'channel bending charges', 'mtr', 45, 'Machine / Operational'],
    ['', 'fiber laser cutting', 'sqft', 30, 'Machine / Operational'],
    ['', 'titanium bending & welding', 'mtr', 60, 'Operational Labour'],
    ['', 'erection labour', 'job', 500, 'Operational Labour'],
    ['', 'transportation', 'job', 300, 'Operational Labour'],
    ['', 'labour charge below 12"', 'inch', 15, 'Production Labour Tier'],
    ['', 'labour charge 13" to 18"', 'inch', 20, 'Production Labour Tier'],
    ['', 'labour charge 19" to 24"', 'inch', 25, 'Production Labour Tier'],
    ['', 'labour charge above 24"', 'inch', 30, 'Production Labour Tier']
  ];

  p1Items.forEach(row => sheet1.addRow(row));

  sheet1.addRow([]);

  // Example Preset 2
  const p2Header = sheet1.addRow(['', '3  TRIM-80/3MMG1/ACP/LTP', '', '', 'Category: Signage (BS)']);
  p2Header.font = { bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
  p2Header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF59E0B' } };
  sheet1.mergeCells(`B${p1Items.length + 6}:D${p1Items.length + 6}`);

  const p2Cols = sheet1.addRow(['', 'item', 'unit', 'rate', 'Charge Type']);
  p2Cols.font = { bold: true, size: 10 };
  p2Cols.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFDE68A' } };

  const p2Items = [
    ['', '3mm G1 sheet', 'sqft', 43, 'Material'],
    ['', 'Trim 80', 'mtr', 120, 'Material'],
    ['', '3mm Acp sheet', 'sqft', 45, 'Material'],
    ['', 'lt module', 'nos', 10, 'Material'],
    ['', 'Impex Power Supply 150W 2 Year Warranty', 'nos', 550, 'Material / Power Supply'],
    ['', 'acrylic gum', 'nos', 18, 'Material'],
    ['', 'silicon', 'nos', 15, 'Material'],
    ['', 'cnc cutting charges', 'sqft', 15, 'Machine (3mm thickness)'],
    ['', 'channel bending charges', 'mtr', 45, 'Machine / Operational'],
    ['', 'erection labour', 'job', 500, 'Operational Labour'],
    ['', 'transportation', 'job', 300, 'Operational Labour']
  ];

  p2Items.forEach(row => sheet1.addRow(row));

  // Sheet 2: Tabular Format
  const sheet2 = workbook.addWorksheet('Tabular Format');
  sheet2.columns = [
    { header: 'Preset ID', key: 'presetId', width: 12 },
    { header: 'Preset Title', key: 'presetTitle', width: 35 },
    { header: 'Category', key: 'category', width: 20 },
    { header: 'Item Type', key: 'itemType', width: 15 },
    { header: 'Item Name', key: 'itemName', width: 35 },
    { header: 'Unit', key: 'unit', width: 12 },
    { header: 'Rate', key: 'rate', width: 12 }
  ];

  sheet2.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sheet2.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD97706' } };

  const sampleTabularRows = [
    [1, '3D Acrylic Letters', 'Signage (BS)', 'Material', '3mm Acrylic Sheet (Cast)', 'Sq.Ft', 180],
    [1, '3D Acrylic Letters', 'Signage (BS)', 'Material', 'LED Strip White 14000 K - 9W', 'Mtr', 55],
    [1, '3D Acrylic Letters', 'Signage (BS)', 'Material', 'Impex Power Supply 100W 2 Year Warranty', 'Nos', 467],
    [1, '3D Acrylic Letters', 'Signage (BS)', 'Labour', 'CNC Cutting Charge', 'Sq.Ft', 15],
    [1, '3D Acrylic Letters', 'Signage (BS)', 'Labour', 'Labour Charge Below 12"', 'Job', 250],
    [1, '3D Acrylic Letters', 'Signage (BS)', 'Labour', 'Erection Labour', 'LS', 500],
    [2, 'SS Titanium Letters', 'Signage (BS)', 'Material', '0.8mm Titanium Gold SS Sheet', 'Sq.Ft', 280],
    [2, 'SS Titanium Letters', 'Signage (BS)', 'Labour', 'Fiber Laser Cutting Charge', 'Sq.Ft', 75],
    [2, 'SS Titanium Letters', 'Signage (BS)', 'Labour', 'SS Titanium Bending', 'Mtr', 15],
    [2, 'SS Titanium Letters', 'Signage (BS)', 'Labour', 'SS Titanium Welding', 'Mtr', 250]
  ];

  sampleTabularRows.forEach(r => sheet2.addRow(r));

  return workbook.xlsx.writeBuffer();
}

module.exports = {
  parsePresetWorkbook,
  generatePresetExcelTemplate,
  isLabourItem,
  processItemRow,
  generateSpecificationFromTitle
};
