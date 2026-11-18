const db = require('../db');

const materials = [
  // Eurobond
  { name: 'ACP Eurobond 3 mm X 0.25 mm Normal', unit: 'SQFT', rate: 100, category: 'ACP / Cladding' },
  { name: 'ACP Eurobond 3 mm X 0.25 mm Glossy', unit: 'SQFT', rate: 103, category: 'ACP / Cladding' },
  { name: 'ACP Eurobond 3 mm X 0.25 mm Wooden', unit: 'SQFT', rate: 141, category: 'ACP / Cladding' },
  { name: 'ACP Eurobond 4 mm X 0.25 mm Normal', unit: 'SQFT', rate: 108, category: 'ACP / Cladding' },
  { name: 'ACP Eurobond 4 mm X 0.25 mm Glossy', unit: 'SQFT', rate: 111, category: 'ACP / Cladding' },
  { name: 'ACP Eurobond 4 mm X 0.25 mm Wooden', unit: 'SQFT', rate: 150, category: 'ACP / Cladding' },
  { name: 'ACP Eurobond 4 mm X 0.5 mm Normal', unit: 'SQFT', rate: 160, category: 'ACP / Cladding' },
  { name: 'ACP Eurobond 4 mm X 0.5 mm Glossy', unit: 'SQFT', rate: 164, category: 'ACP / Cladding' },
  { name: 'ACP Eurobond 4 mm X 0.5 mm Wooden', unit: 'SQFT', rate: 216, category: 'ACP / Cladding' },

  // VIVA
  { name: 'ACP VIVA 3 mm X 0.25 mm Solid & Metallic', unit: 'SQFT', rate: 98, category: 'ACP / Cladding' },
  { name: 'ACP VIVA 3 mm X 0.25 mm Glossy', unit: 'SQFT', rate: 98, category: 'ACP / Cladding' },
  { name: 'ACP VIVA 3 mm X 0.25 mm Wood & Marble Series', unit: 'SQFT', rate: 131, category: 'ACP / Cladding' },
  { name: 'ACP VIVA 4 mm X 0.25 mm Solid & Metallic', unit: 'SQFT', rate: 109, category: 'ACP / Cladding' },
  { name: 'ACP VIVA 4 mm X 0.25 mm Glossy', unit: 'SQFT', rate: 109, category: 'ACP / Cladding' },
  { name: 'ACP VIVA 4 mm X 0.25 mm Wood & Marble Series', unit: 'SQFT', rate: 149, category: 'ACP / Cladding' },
  { name: 'ACP VIVA 4 mm X 0.5 mm Solid & Metallic', unit: 'SQFT', rate: 160, category: 'ACP / Cladding' },
  { name: 'ACP VIVA 4 mm X 0.5 mm Glossy', unit: 'SQFT', rate: 160, category: 'ACP / Cladding' },
  { name: 'ACP VIVA 4 mm X 0.5 mm Wood & Marble Series', unit: 'SQFT', rate: 215, category: 'ACP / Cladding' },

  // Alstone
  { name: 'ACP Alstone 3 mm X 0.25 mm', unit: 'SQFT', rate: 100, category: 'ACP / Cladding' },
  { name: 'ACP Alstone 4 mm X 0.25 mm', unit: 'SQFT', rate: 110, category: 'ACP / Cladding' },
  { name: 'ACP Alstone 4 mm X 0.5 mm', unit: 'SQFT', rate: 160, category: 'ACP / Cladding' },

  // Aluminium Section & Angles & Hardware
  { name: 'Aluminium Section', unit: 'KG', rate: 483, category: 'Structure & Aluminium' },
  { name: 'Aluminium Section 40 mm X 25 mm 0.9 Kg', unit: 'NOS', rate: 435, category: 'Structure & Aluminium' },
  { name: 'Aluminium Section 40 mm X 25 mm 1.1 Kg', unit: 'NOS', rate: 531, category: 'Structure & Aluminium' },
  { name: 'Aluminium Section 50 mm X 25 mm 1.4 Kg', unit: 'NOS', rate: 678, category: 'Structure & Aluminium' },
  { name: 'Aluminium Angle 25 mm X 25 mm', unit: 'NOS', rate: 440, category: 'Structure & Aluminium' },
  { name: 'Silicon', unit: 'NOS', rate: 210, category: 'Hardware & Consumables' },
  { name: 'Masking Tape', unit: 'NOS', rate: 38, category: 'Hardware & Consumables' },
  { name: '13 X 4 Screw (13 mm X 4 mm)', unit: 'NOS', rate: 250, category: 'Hardware & Consumables' }
];

db.serialize(() => {
  const insertMatStmt = db.prepare(`
    INSERT INTO custom_materials (name, unit, rate, category)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(name) DO UPDATE SET
      unit = excluded.unit,
      rate = excluded.rate,
      category = excluded.category
  `);

  materials.forEach(m => {
    insertMatStmt.run(m.name, m.unit, m.rate, m.category);
  });
  insertMatStmt.finalize();
  console.log(`Inserted/Updated ${materials.length} custom materials.`);

  // Create Preset 'ACP Works'
  const presetMaterials = [
    { name: 'ACP', unit: 'SQFT', rate: 0, width: '', height: '', dim_unit: 'in', sqft: 0, total: 0 },
    { name: 'Aluminium Section', unit: 'NOS', rate: 0, width: '', height: '', dim_unit: '', sqft: 0, total: 0, description: '' },
    { name: 'Aluminium Angle', unit: 'NOS', rate: 0, width: '', height: '', dim_unit: '', sqft: 0, total: 0, description: '' },
    { name: 'Silicon', unit: 'NOS', rate: 210, width: '', height: '', dim_unit: '', sqft: 0, total: 0, description: '' },
    { name: 'Masking Tape', unit: 'NOS', rate: 38, width: '', height: '', dim_unit: '', sqft: 0, total: 0, description: '' },
    { name: '13 X 4 Screw (13 mm X 4 mm)', unit: 'NOS', rate: 250, width: '', height: '', dim_unit: '', sqft: 0, total: 0, description: '' }
  ];

  const presetLabour = [
    { name: 'CNC Cutting Charge', unit: 'sqft', size: '3 mm', rate: 15, cost: 15, qty: 0, amount: 0, type: 'cnc' },
    { name: 'ACP Grooving & Routing Charge', unit: 'mtr', size: '-', rate: 10, cost: 10, qty: 0, amount: 0, type: 'operational' },
    { name: 'errection labour', unit: 'nos', size: '-', rate: 1500, cost: 1500, qty: 0, amount: 0, type: 'operational' },
    { name: 'Transportation', unit: 'Km', size: '-', rate: 40, cost: 40, qty: 0, amount: 0, type: 'operational' },
    { id: Date.now(), name: 'Labour Charge (Default)', size: '-', unit: 'LS', rate: 0, cost: 0, hint: 'Per job' }
  ];

  db.get("SELECT id FROM presets WHERE LOWER(TRIM(title)) = 'acp works'", [], (err, row) => {
    if (row) {
      db.run(`
        UPDATE presets SET
          category = 'Signage (BS)',
          description = 'ACP Cladding & Framework: Eurobond/VIVA/Alstone ACP Sheet, Aluminium Section, Aluminium Angle, Silicon, Masking Tape, 13x4 Screws & Labour',
          material_items = ?,
          frame_items = '[]',
          labour_items = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [JSON.stringify(presetMaterials), JSON.stringify(presetLabour), row.id], (updErr) => {
        if (updErr) console.error('Error updating preset:', updErr);
        else console.log(`Updated existing preset ACP Works (ID: ${row.id})`);
      });
    } else {
      db.run(`
        INSERT INTO presets (title, category, description, material_items, frame_items, labour_items)
        VALUES ('ACP Works', 'Signage (BS)', 'ACP Cladding & Framework: Eurobond/VIVA/Alstone ACP Sheet, Aluminium Section, Aluminium Angle, Silicon, Masking Tape, 13x4 Screws & Labour', ?, '[]', ?)
      `, [JSON.stringify(presetMaterials), JSON.stringify(presetLabour)], function(insErr) {
        if (insErr) console.error('Error inserting preset:', insErr);
        else console.log(`Created new preset ACP Works (ID: ${this.lastID})`);
      });
    }
  });

  // Also setup ACP Custom Dropdown Rule for instant cascading variant selection!
  const acpDropdownOptions = [
    // Eurobond
    { tier1: 'Eurobond', tier2: '3 mm X 0.25 mm Normal', rate: 100, unit: 'SQFT', category: 'ACP / Cladding' },
    { tier1: 'Eurobond', tier2: '3 mm X 0.25 mm Glossy', rate: 103, unit: 'SQFT', category: 'ACP / Cladding' },
    { tier1: 'Eurobond', tier2: '3 mm X 0.25 mm Wooden', rate: 141, unit: 'SQFT', category: 'ACP / Cladding' },
    { tier1: 'Eurobond', tier2: '4 mm X 0.25 mm Normal', rate: 108, unit: 'SQFT', category: 'ACP / Cladding' },
    { tier1: 'Eurobond', tier2: '4 mm X 0.25 mm Glossy', rate: 111, unit: 'SQFT', category: 'ACP / Cladding' },
    { tier1: 'Eurobond', tier2: '4 mm X 0.25 mm Wooden', rate: 150, unit: 'SQFT', category: 'ACP / Cladding' },
    { tier1: 'Eurobond', tier2: '4 mm X 0.5 mm Normal', rate: 160, unit: 'SQFT', category: 'ACP / Cladding' },
    { tier1: 'Eurobond', tier2: '4 mm X 0.5 mm Glossy', rate: 164, unit: 'SQFT', category: 'ACP / Cladding' },
    { tier1: 'Eurobond', tier2: '4 mm X 0.5 mm Wooden', rate: 216, unit: 'SQFT', category: 'ACP / Cladding' },

    // VIVA
    { tier1: 'VIVA', tier2: '3 mm X 0.25 mm Solid & Metallic', rate: 98, unit: 'SQFT', category: 'ACP / Cladding' },
    { tier1: 'VIVA', tier2: '3 mm X 0.25 mm Glossy', rate: 98, unit: 'SQFT', category: 'ACP / Cladding' },
    { tier1: 'VIVA', tier2: '3 mm X 0.25 mm Wood & Marble Series', rate: 131, unit: 'SQFT', category: 'ACP / Cladding' },
    { tier1: 'VIVA', tier2: '4 mm X 0.25 mm Solid & Metallic', rate: 109, unit: 'SQFT', category: 'ACP / Cladding' },
    { tier1: 'VIVA', tier2: '4 mm X 0.25 mm Glossy', rate: 109, unit: 'SQFT', category: 'ACP / Cladding' },
    { tier1: 'VIVA', tier2: '4 mm X 0.25 mm Wood & Marble Series', rate: 149, unit: 'SQFT', category: 'ACP / Cladding' },
    { tier1: 'VIVA', tier2: '4 mm X 0.5 mm Solid & Metallic', rate: 160, unit: 'SQFT', category: 'ACP / Cladding' },
    { tier1: 'VIVA', tier2: '4 mm X 0.5 mm Glossy', rate: 160, unit: 'SQFT', category: 'ACP / Cladding' },
    { tier1: 'VIVA', tier2: '4 mm X 0.5 mm Wood & Marble Series', rate: 215, unit: 'SQFT', category: 'ACP / Cladding' },

    // Alstone
    { tier1: 'Alstone', tier2: '3 mm X 0.25 mm', rate: 100, unit: 'SQFT', category: 'ACP / Cladding' },
    { tier1: 'Alstone', tier2: '4 mm X 0.25 mm', rate: 110, unit: 'SQFT', category: 'ACP / Cladding' },
    { tier1: 'Alstone', tier2: '4 mm X 0.5 mm', rate: 160, unit: 'SQFT', category: 'ACP / Cladding' }
  ];

  db.get("SELECT id FROM custom_dropdowns WHERE LOWER(TRIM(name)) = 'acp sheets & brands'", [], (ddErr, ddRow) => {
    if (ddRow) {
      db.run(`
        UPDATE custom_dropdowns SET
          trigger_keywords = 'acp, eurobond, viva, alstone, acp sheet, cladding, acp tray',
          label = 'Select ACP:',
          target_section = 'all',
          badge_color = 'indigo',
          dropdown_mode = 'cascading',
          tier1_label = 'Brand:',
          tier2_label = 'Thickness & Finish:',
          target_material_category = 'ACP / Cladding',
          options = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [JSON.stringify(acpDropdownOptions), ddRow.id], () => {
        console.log(`Updated ACP Custom Dropdown Rule (ID: ${ddRow.id})`);
      });
    } else {
      db.run(`
        INSERT INTO custom_dropdowns (name, trigger_keywords, label, target_section, badge_color, dropdown_mode, tier1_label, tier2_label, target_material_category, options)
        VALUES ('ACP Sheets & Brands', 'acp, eurobond, viva, alstone, acp sheet, cladding, acp tray', 'Select ACP:', 'all', 'indigo', 'cascading', 'Brand:', 'Thickness & Finish:', 'ACP / Cladding', ?)
      `, [JSON.stringify(acpDropdownOptions)], function() {
        console.log(`Created ACP Custom Dropdown Rule (ID: ${this.lastID})`);
      });
    }
  });
});
