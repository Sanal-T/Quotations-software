export const POWER_SUPPLY_OPTIONS = [
  // 1: 2 Year Warranty Impex
  {
    id: 'impex_100w',
    brand: 'Impex',
    subdivision: '2 Year Warranty Impex',
    subdivisionIndex: 1,
    warranty: '2 Year Warranty',
    wattage: '100W',
    name: 'Impex Power Supply 100W 2 Year Warranty',
    shortLabel: '100W',
    rate: 467,
    unit: 'nos'
  },
  {
    id: 'impex_150w',
    brand: 'Impex',
    subdivision: '2 Year Warranty Impex',
    subdivisionIndex: 1,
    warranty: '2 Year Warranty',
    wattage: '150W',
    name: 'Impex Power Supply 150W 2 Year Warranty',
    shortLabel: '150W',
    rate: 550,
    unit: 'nos'
  },
  {
    id: 'impex_200w',
    brand: 'Impex',
    subdivision: '2 Year Warranty Impex',
    subdivisionIndex: 1,
    warranty: '2 Year Warranty',
    wattage: '200W',
    name: 'Impex Power Supply 200W 2 Year Warranty',
    shortLabel: '200W',
    rate: 555,
    unit: 'nos'
  },
  {
    id: 'impex_300w',
    brand: 'Impex',
    subdivision: '2 Year Warranty Impex',
    subdivisionIndex: 1,
    warranty: '2 Year Warranty',
    wattage: '300W',
    name: 'Impex Power Supply 300W 2 Year Warranty',
    shortLabel: '300W',
    rate: 720,
    unit: 'nos'
  },
  {
    id: 'impex_400w',
    brand: 'Impex',
    subdivision: '2 Year Warranty Impex',
    subdivisionIndex: 1,
    warranty: '2 Year Warranty',
    wattage: '400W',
    name: 'Impex Power Supply 400W 2 Year Warranty',
    shortLabel: '400W',
    rate: 765,
    unit: 'nos'
  },
  {
    id: 'impex_500w',
    brand: 'Impex',
    subdivision: '2 Year Warranty Impex',
    subdivisionIndex: 1,
    warranty: '2 Year Warranty',
    wattage: '500W',
    name: 'Impex Power Supply 500W 2 Year Warranty',
    shortLabel: '500W',
    rate: 1105,
    unit: 'nos'
  },
  {
    id: 'impex_600w',
    brand: 'Impex',
    subdivision: '2 Year Warranty Impex',
    subdivisionIndex: 1,
    warranty: '2 Year Warranty',
    wattage: '600W',
    name: 'Impex Power Supply 600W 2 Year Warranty',
    shortLabel: '600W',
    rate: 1230,
    unit: 'nos'
  },
  {
    id: 'impex_700w',
    brand: 'Impex',
    subdivision: '2 Year Warranty Impex',
    subdivisionIndex: 1,
    warranty: '2 Year Warranty',
    wattage: '700W',
    name: 'Impex Power Supply 700W 2 Year Warranty',
    shortLabel: '700W',
    rate: 1620,
    unit: 'nos'
  },
  {
    id: 'impex_800w',
    brand: 'Impex',
    subdivision: '2 Year Warranty Impex',
    subdivisionIndex: 1,
    warranty: '2 Year Warranty',
    wattage: '800W',
    name: 'Impex Power Supply 800W 2 Year Warranty',
    shortLabel: '800W',
    rate: 1620,
    unit: 'nos'
  },

  // 2: 5 Year Warranty Osram
  {
    id: 'osram_60w',
    brand: 'Osram',
    subdivision: '5 Year Warranty Osram',
    subdivisionIndex: 2,
    warranty: '5 Year Warranty',
    wattage: '60W',
    name: 'Osram Power Supply 60W 5 Year Warranty',
    shortLabel: '60W',
    rate: 1960,
    unit: 'nos'
  },
  {
    id: 'osram_150w',
    brand: 'Osram',
    subdivision: '5 Year Warranty Osram',
    subdivisionIndex: 2,
    warranty: '5 Year Warranty',
    wattage: '150W',
    name: 'Osram Power Supply 150W 5 Year Warranty',
    shortLabel: '150W',
    rate: 2970,
    unit: 'nos'
  },
  {
    id: 'osram_400w',
    brand: 'Osram',
    subdivision: '5 Year Warranty Osram',
    subdivisionIndex: 2,
    warranty: '5 Year Warranty',
    wattage: '400W',
    name: 'Osram Power Supply 400W 5 Year Warranty',
    shortLabel: '400W',
    rate: 4920,
    unit: 'nos'
  }
];

export const IMPEX_POWER_SUPPLIES = POWER_SUPPLY_OPTIONS.filter(p => p.brand === 'Impex');
export const OSRAM_POWER_SUPPLIES = POWER_SUPPLY_OPTIONS.filter(p => p.brand === 'Osram');

export function isPowerSupplyItem(name) {
  if (!name) return false;
  const n = String(name).toLowerCase().trim();
  return (
    n === 'power supply' ||
    n === 'power supplay' ||
    n.includes('power supply') ||
    n.includes('power supplay') ||
    (n.includes('impex') && (n.includes('power') || n.includes('warranty') || n.includes('w '))) ||
    (n.includes('osram') && (n.includes('power') || n.includes('supplay') || n.includes('warranty')))
  );
}

export function matchPowerSupply(name, desc, rate) {
  if (!name && !desc && !rate) return null;
  const raw = ((name || '') + ' ' + (desc || '')).toLowerCase();
  const numRate = parseFloat(rate) || 0;

  // 1. If Osram / 5 Year Warranty, match by rate first to fix copy-pasted names
  if (raw.includes('osram') || raw.includes('5 year') || raw.includes('5yr')) {
    if (numRate === 1960) return POWER_SUPPLY_OPTIONS.find(p => p.id === 'osram_60w');
    if (numRate === 2970) return POWER_SUPPLY_OPTIONS.find(p => p.id === 'osram_150w');
    if (numRate === 4920) return POWER_SUPPLY_OPTIONS.find(p => p.id === 'osram_400w');
    if (raw.includes('150')) return POWER_SUPPLY_OPTIONS.find(p => p.id === 'osram_150w');
    if (raw.includes('400')) return POWER_SUPPLY_OPTIONS.find(p => p.id === 'osram_400w');
    if (raw.includes('60')) return POWER_SUPPLY_OPTIONS.find(p => p.id === 'osram_60w');
    return POWER_SUPPLY_OPTIONS.find(p => p.id === 'osram_60w') || null;
  }

  // 2. Exact match by full name or ID
  const exact = POWER_SUPPLY_OPTIONS.find(
    p => p.name.toLowerCase() === (name || '').toLowerCase().trim() || p.id === name
  );
  if (exact) {
    if (numRate > 0 && exact.rate !== numRate) {
      const matchByBrandAndRate = POWER_SUPPLY_OPTIONS.find(p => p.brand === exact.brand && p.rate === numRate);
      if (matchByBrandAndRate) return matchByBrandAndRate;
    }
    return exact;
  }

  // 3. Match Impex / generic power supply by rate or wattage
  if (numRate > 0) {
    const matchByRate = IMPEX_POWER_SUPPLIES.find(p => p.rate === numRate);
    if (matchByRate) return matchByRate;
  }

  const wattages = ['800', '700', '600', '500', '400', '300', '250', '200', '150', '100'];
  for (const w of wattages) {
    if (raw.includes(`${w}w`) || raw.includes(`${w} w`) || raw.includes(` ${w} `) || raw.includes(` ${w}`)) {
      return POWER_SUPPLY_OPTIONS.find(p => p.id === `impex_${w}w`) || null;
    }
  }

  return null;
}
