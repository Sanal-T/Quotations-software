const db = require('../db');

const acpOptions = [
  // Eurobond
  { group: 'Eurobond', name: 'ACP Eurobond 3 mm X 0.25 mm Normal', specs: '3 mm X 0.25 mm Normal', unit: 'SQFT', qty: 1, rate: 100 },
  { group: 'Eurobond', name: 'ACP Eurobond 3 mm X 0.25 mm Glossy', specs: '3 mm X 0.25 mm Glossy', unit: 'SQFT', qty: 1, rate: 103 },
  { group: 'Eurobond', name: 'ACP Eurobond 3 mm X 0.25 mm Wooden', specs: '3 mm X 0.25 mm Wooden', unit: 'SQFT', qty: 1, rate: 141 },
  { group: 'Eurobond', name: 'ACP Eurobond 4 mm X 0.25 mm Normal', specs: '4 mm X 0.25 mm Normal', unit: 'SQFT', qty: 1, rate: 108 },
  { group: 'Eurobond', name: 'ACP Eurobond 4 mm X 0.25 mm Glossy', specs: '4 mm X 0.25 mm Glossy', unit: 'SQFT', qty: 1, rate: 111 },
  { group: 'Eurobond', name: 'ACP Eurobond 4 mm X 0.25 mm Wooden', specs: '4 mm X 0.25 mm Wooden', unit: 'SQFT', qty: 1, rate: 150 },
  { group: 'Eurobond', name: 'ACP Eurobond 4 mm X 0.5 mm Normal', specs: '4 mm X 0.5 mm Normal', unit: 'SQFT', qty: 1, rate: 160 },
  { group: 'Eurobond', name: 'ACP Eurobond 4 mm X 0.5 mm Glossy', specs: '4 mm X 0.5 mm Glossy', unit: 'SQFT', qty: 1, rate: 164 },
  { group: 'Eurobond', name: 'ACP Eurobond 4 mm X 0.5 mm Wooden', specs: '4 mm X 0.5 mm Wooden', unit: 'SQFT', qty: 1, rate: 216 },

  // VIVA
  { group: 'VIVA', name: 'ACP VIVA 3 mm X 0.25 mm Solid & Metallic', specs: '3 mm X 0.25 mm Solid & Metallic', unit: 'SQFT', qty: 1, rate: 98 },
  { group: 'VIVA', name: 'ACP VIVA 3 mm X 0.25 mm Glossy', specs: '3 mm X 0.25 mm Glossy', unit: 'SQFT', qty: 1, rate: 98 },
  { group: 'VIVA', name: 'ACP VIVA 3 mm X 0.25 mm Wood & Marble Series', specs: '3 mm X 0.25 mm Wood & Marble', unit: 'SQFT', qty: 1, rate: 131 },
  { group: 'VIVA', name: 'ACP VIVA 4 mm X 0.25 mm Solid & Metallic', specs: '4 mm X 0.25 mm Solid & Metallic', unit: 'SQFT', qty: 1, rate: 109 },
  { group: 'VIVA', name: 'ACP VIVA 4 mm X 0.25 mm Glossy', specs: '4 mm X 0.25 mm Glossy', unit: 'SQFT', qty: 1, rate: 109 },
  { group: 'VIVA', name: 'ACP VIVA 4 mm X 0.25 mm Wood & Marble Series', specs: '4 mm X 0.25 mm Wood & Marble', unit: 'SQFT', qty: 1, rate: 149 },
  { group: 'VIVA', name: 'ACP VIVA 4 mm X 0.5 mm Solid & Metallic', specs: '4 mm X 0.5 mm Solid & Metallic', unit: 'SQFT', qty: 1, rate: 160 },
  { group: 'VIVA', name: 'ACP VIVA 4 mm X 0.5 mm Glossy', specs: '4 mm X 0.5 mm Glossy', unit: 'SQFT', qty: 1, rate: 160 },
  { group: 'VIVA', name: 'ACP VIVA 4 mm X 0.5 mm Wood & Marble Series', specs: '4 mm X 0.5 mm Wood & Marble', unit: 'SQFT', qty: 1, rate: 215 },

  // Alstone
  { group: 'Alstone', name: 'ACP Alstone 3 mm X 0.25 mm', specs: '3 mm X 0.25 mm', unit: 'SQFT', qty: 1, rate: 100 },
  { group: 'Alstone', name: 'ACP Alstone 4 mm X 0.25 mm', specs: '4 mm X 0.25 mm', unit: 'SQFT', qty: 1, rate: 110 },
  { group: 'Alstone', name: 'ACP Alstone 4 mm X 0.5 mm', specs: '4 mm X 0.5 mm', unit: 'SQFT', qty: 1, rate: 160 },

  // Archer & Standard
  { group: 'Archer & Other ACP', name: 'Archer 1111 3mm', specs: '3mm', unit: 'SQFT', qty: 1, rate: 72 },
  { group: 'Archer & Other ACP', name: 'Acp ER 1021', specs: 'ER 1021', unit: 'SQFT', qty: 1, rate: 110 },
  { group: 'Archer & Other ACP', name: 'Acp ER 2035', specs: 'ER 2035', unit: 'SQFT', qty: 1, rate: 125 }
];

db.serialize(() => {
  // Delete any invalid duplicate ACP dropdowns
  db.run("DELETE FROM custom_dropdowns WHERE id = 15 OR name = 'ACP Sheets & Brands'", () => {});

  // Update or insert single clean ACP custom dropdown rule
  db.get("SELECT id FROM custom_dropdowns WHERE LOWER(TRIM(name)) = 'acp'", [], (err, row) => {
    if (row) {
      db.run(`
        UPDATE custom_dropdowns SET
          trigger_keywords = 'acp, eurobond, viva, alstone, acp sheet, acp tray, acp cladding, archer',
          label = 'Select ACP:',
          target_section = 'all',
          badge_color = 'indigo',
          dropdown_mode = 'single',
          target_material_category = 'ACP / Cladding',
          tier1_label = 'Brand:',
          tier2_label = 'Specification / Finish:',
          options = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [JSON.stringify(acpOptions), row.id], () => {
        console.log(`Updated ACP Custom Dropdown (ID: ${row.id}) with ${acpOptions.length} clean options.`);
      });
    } else {
      db.run(`
        INSERT INTO custom_dropdowns (name, trigger_keywords, label, target_section, badge_color, dropdown_mode, tier1_label, tier2_label, target_material_category, options)
        VALUES ('ACP', 'acp, eurobond, viva, alstone, acp sheet, acp tray, acp cladding, archer', 'Select ACP:', 'all', 'indigo', 'single', 'Brand:', 'Specification / Finish:', 'ACP / Cladding', ?)
      `, [JSON.stringify(acpOptions)], function() {
        console.log(`Created ACP Custom Dropdown (ID: ${this.lastID}) with ${acpOptions.length} clean options.`);
      });
    }
  });
});
