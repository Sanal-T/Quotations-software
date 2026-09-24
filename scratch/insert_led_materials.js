const db = require('../server/db');

const items = [
  { name: 'White 14000 K - 9W', unit: 'Mtr', rate: 65, category: 'LED & Power' },
  { name: 'White 12000 K - 10.08 W', unit: 'Mtr', rate: 65, category: 'LED & Power' },
  { name: 'Warm 3200K - 5.48 W', unit: 'Mtr', rate: 65, category: 'LED & Power' },
  { name: 'white &warm', unit: '5 mtr', rate: 280, category: 'LED & Power' },
  { name: 'Red 5.4W', unit: 'Mtr', rate: 75, category: 'LED & Power' },
  { name: 'Green 5.4 W', unit: 'Mtr', rate: 75, category: 'LED & Power' },
  { name: 'Blue 6.48 W', unit: 'Mtr', rate: 75, category: 'LED & Power' },
  { name: 'Yellow 6.48 W', unit: 'Mtr', rate: 75, category: 'LED & Power' }
];

db.serialize(() => {
  const insertCustom = db.prepare('INSERT OR REPLACE INTO custom_materials (name, unit, rate, category) VALUES (?, ?, ?, ?)');
  items.forEach(item => {
    insertCustom.run(item.name, item.unit, item.rate, item.category, function(err) {
      if (err) console.error('Error inserting custom material:', item.name, err);
      else console.log('Added custom material:', item.name, 'ID:', this.lastID);
    });
  });
  insertCustom.finalize();

  const insertMaster = db.prepare('INSERT OR IGNORE INTO materials (name, unit, default_rate, category) VALUES (?, ?, ?, ?)');
  items.forEach(item => {
    insertMaster.run(item.name, item.unit, item.rate, item.category, function(err) {
      if (err) console.error('Error inserting master material:', item.name, err);
      else console.log('Master material added/checked:', item.name);
    });
  });
  insertMaster.finalize();

  // Also create or update 'LED Strips' custom dropdown
  const stripOptions = items.map(it => ({
    group: it.name.toLowerCase().includes('roll') || it.unit.toLowerCase().includes('5') ? 'LED Rolls (5 Mtr)' : 'LED Strip (Per Metre)',
    name: it.name,
    specs: it.unit,
    unit: it.unit,
    qty: 1,
    rate: it.rate
  }));

  db.get("SELECT id FROM custom_dropdowns WHERE name = 'LED Strips'", [], (err, row) => {
    if (row) {
      db.run(
        "UPDATE custom_dropdowns SET options = ?, trigger_keywords = ? WHERE id = ?",
        [JSON.stringify(stripOptions), 'led strip, led strip warm, led strip white, strip light, strip, led', row.id],
        (updateErr) => {
          if (updateErr) console.error(updateErr);
          else console.log('Updated LED Strips dropdown successfully');
          process.exit(0);
        }
      );
    } else {
      db.run(
        "INSERT INTO custom_dropdowns (name, trigger_keywords, label, target_section, badge_color, options, dropdown_mode, tier1_label, tier2_label, target_material_category) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        ['LED Strips', 'led strip, led strip warm, led strip white, strip light, strip, led', 'Select:', 'all', 'cyan', JSON.stringify(stripOptions), 'single', 'Group / Series:', 'Model / Size:', 'LED & Power'],
        function(insertErr) {
          if (insertErr) console.error(insertErr);
          else console.log('Created LED Strips dropdown with ID:', this.lastID);
          process.exit(0);
        }
      );
    }
  });
});
