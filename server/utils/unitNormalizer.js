function normalizeUnit(unit) {
  if (!unit) return 'SQFT';
  const s = String(unit).trim();
  const clean = s.toLowerCase().replace(/[\s._-]/g, '');

  // Square Feet variations -> SQFT
  if (['sqft', 'sqf', 'sft', 'sqfeet', 'sqfoot', 'squarefeet', 'squarefoot', 'sqft.'].includes(clean)) {
    return 'SQFT';
  }
  // Running Feet variations -> RFT
  if (['rft', 'runningfeet', 'rfeet', 'runningft', 'runningfoot', 'rft.'].includes(clean)) {
    return 'RFT';
  }
  // Numbers / Pieces / Units -> NOS
  if (['nos', 'no', 'num', 'numbers', 'number', 'nos.'].includes(clean)) {
    return 'NOS';
  }
  // Meters -> MTR
  if (['mtr', 'meter', 'metre', 'm', 'meters', 'metres', 'mtr.'].includes(clean)) {
    return 'MTR';
  }
  // Kilograms -> KG
  if (['kg', 'kgs', 'kilogram', 'kilograms', 'kg.'].includes(clean)) {
    return 'KG';
  }
  // Pieces -> PCS
  if (['pcs', 'pc', 'piece', 'pieces', 'pcs.'].includes(clean)) {
    return 'PCS';
  }
  // Square Meter -> SQ.MTR
  if (['sqmtr', 'sqm', 'squaremeter', 'squaremetre', 'sq.mtr', 'sq.mtr.'].includes(clean)) {
    return 'SQ.MTR';
  }
  // Lump Sum -> L.S
  if (['ls', 'lumpsum', 'lump', 'l.s', 'l.s.'].includes(clean)) {
    return 'L.S';
  }
  // Rolls -> ROLL
  if (['roll', 'rolls'].includes(clean)) {
    return 'ROLL';
  }
  // Packets -> PKT
  if (['pkt', 'pkts', 'packet', 'packets'].includes(clean)) {
    return 'PKT';
  }
  // Liters -> LTR
  if (['ltr', 'ltrs', 'liter', 'liters', 'litre', 'litres'].includes(clean)) {
    return 'LTR';
  }
  // Feet -> FT
  if (['ft', 'feet', 'foot', 'ft.'].includes(clean)) {
    return 'FT';
  }
  // Inches -> INCH
  if (['inch', 'inches', 'in', 'in.'].includes(clean)) {
    return 'INCH';
  }
  // Sets -> SET
  if (['set', 'sets'].includes(clean)) {
    return 'SET';
  }
  // Millimeters -> MM
  if (['mm', 'millimeter', 'millimeters'].includes(clean)) {
    return 'MM';
  }
  // Gauge preservation (e.g. "14 Gauge", "16 Gauge", "18 Gauge")
  if (clean.includes('gauge')) {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  return s.toUpperCase();
}

module.exports = {
  normalizeUnit
};
