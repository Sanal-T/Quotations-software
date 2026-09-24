const db = require('../server/db');

const oldNames = [
  'White 14000 K - 9W',
  'White 12000 K - 10.08 W',
  'Warm 3200K - 5.48 W',
  'white &warm',
  'Red 5.4W',
  'Green 5.4 W',
  'Blue 6.48 W',
  'Yellow 6.48 W'
];

const newItems = [
  { name: 'LED Strip White 14000 K - 9W', unit: 'Mtr', rate: 65, category: 'LED & Power' },
  { name: 'LED Strip White 12000 K - 10.08 W', unit: 'Mtr', rate: 65, category: 'LED & Power' },
  { name: 'LED Strip Warm 3200K - 5.48 W', unit: 'Mtr', rate: 65, category: 'LED & Power' },
  { name: 'LED Strip White & Warm', unit: '5 mtr', rate: 280, category: 'LED & Power' },
  { name: 'LED Strip Red 5.4W', unit: 'Mtr', rate: 75, category: 'LED & Power' },
  { name: 'LED Strip Green 5.4 W', unit: 'Mtr', rate: 75, category: 'LED & Power' },
  { name: 'LED Strip Blue 6.48 W', unit: 'Mtr', rate: 75, category: 'LED & Power' },
  { name: 'LED Strip Yellow 6.48 W', unit: 'Mtr', rate: 75, category: 'LED & Power' }
];

db.serialize(() => {
  // Delete old non-prefixed names from custom_materials and materials
  const placeholders = oldNames.map(() => '?').join(',');
  db.run(`DELETE FROM custom_materials WHERE name IN (${placeholders})`, oldNames, (err) => {
    if (err) console.error('Error cleaning custom_materials:', err);
    else console.log('Cleaned old custom_materials');
  });

  db.run(`DELETE FROM materials WHERE name IN (${placeholders})`, oldNames, (err) => {
    if (err) console.error('Error cleaning materials:', err);
    else console.log('Cleaned old materials');
  });

  // Insert new prefixed items into custom_materials
  const insertCustom = db.prepare('INSERT OR REPLACE INTO custom_materials (name, unit, rate, category) VALUES (?, ?, ?, ?)');
  newItems.forEach(item => {
    insertCustom.run(item.name, item.unit, item.rate, item.category, function(err) {
      if (err) console.error('Error inserting custom:', item.name, err);
      else console.log('Added prefixed custom material:', item.name, 'ID:', this.lastID);
    });
  });
  insertCustom.finalize();

  // Insert new prefixed items into materials master
  const insertMaster = db.prepare('INSERT OR IGNORE INTO materials (name, unit, default_rate, category) VALUES (?, ?, ?, ?)');
  newItems.forEach(item => {
    insertMaster.run(item.name, item.unit, item.rate, item.category, function(err) {
      if (err) console.error('Error inserting master:', item.name, err);
      else console.log('Added prefixed master material:', item.name);
    });
  });
  insertMaster.finalize();

  // Update 'LED Strips' dropdown
  const stripOptions = newItems.map(it => ({
    group: it.name.toLowerCase().includes('roll') || it.unit.toLowerCase().includes('5') ? 'LED Rolls (5 Mtr)' : 'LED Strip (Per Metre)',
    name: it.name,
    specs: it.unit,
    unit: it.unit,
    qty: 1,
    rate: it.rate
  }));

  db.run(
    "UPDATE custom_dropdowns SET options = ?, trigger_keywords = ? WHERE name = 'LED Strips'",
    [JSON.stringify(stripOptions), 'led strip, led strip warm, led strip white, strip light, strip, led'],
    function(err) {
      if (err) console.error('Error updating custom_dropdowns:', err);
      else console.log('Updated LED Strips dropdown with prefixed items');
      process.exit(0);
    }
  );
});
