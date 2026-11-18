const db = require('../db');

db.all('SELECT * FROM structure_materials ORDER BY id ASC', (err, rows) => {
  if (err) {
    console.error('Error fetching structure materials:', err);
    process.exit(1);
  }

  const pipeRows = (rows || []).filter(r => 
    (r.category && r.category.toLowerCase().includes('square')) || 
    (r.item && r.item.toLowerCase().includes('pipe'))
  );

  console.log(`Found ${pipeRows.length} square pipe rows in structure_materials.`);

  const options = pipeRows.map(r => {
    const group = (r.item || 'Squire Pipe').trim();
    const gauge = (r.unit || '').trim();
    const kg = r.kg !== null && r.kg !== undefined ? r.kg : null;
    const specs = [gauge, kg !== null ? `(${kg} KG)` : ''].filter(Boolean).join(' ');
    const name = `${group} - ${specs}`.trim();
    return {
      group: group,
      name: name,
      specs: specs,
      unit: 'Kg',
      qty: kg || 1,
      rate: r.rate || r.default_rate || 0,
      kg: kg,
      gauge: gauge
    };
  });

  const dropdownName = 'Squire Pipe';
  const triggerKeywords = 'squire pipe, square pipe, ms pipe, ms square pipe, box pipe, pipe frame, squire';
  const label = 'Select:';
  const targetSection = 'structure';
  const badgeColor = 'indigo';
  const dropdownMode = 'cascading';
  const tier1Label = 'Profile / Size:';
  const tier2Label = 'Gauge / Weight:';
  const targetCategory = 'Square Pipe';
  const optionsJson = JSON.stringify(options);

  // Check if "Squire Pipe" or "Square Pipe" already exists in custom_dropdowns
  db.get(
    "SELECT id, name FROM custom_dropdowns WHERE LOWER(name) IN ('squire pipe', 'square pipe')",
    (getErr, existing) => {
      if (getErr) {
        console.error('Error querying custom_dropdowns:', getErr);
        process.exit(1);
      }

      if (existing) {
        console.log(`Found existing custom dropdown with ID ${existing.id} ("${existing.name}"). Updating...`);
        const updateQuery = `
          UPDATE custom_dropdowns
          SET name = ?, trigger_keywords = ?, label = ?, target_section = ?, badge_color = ?,
              dropdown_mode = ?, tier1_label = ?, tier2_label = ?, target_material_category = ?, options = ?,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `;
        db.run(
          updateQuery,
          [dropdownName, triggerKeywords, label, targetSection, badgeColor, dropdownMode, tier1Label, tier2Label, targetCategory, optionsJson, existing.id],
          function(updateErr) {
            if (updateErr) {
              console.error('Error updating custom dropdown:', updateErr);
              process.exit(1);
            }
            console.log(`Successfully updated custom dropdown "${dropdownName}" (ID: ${existing.id}) with ${options.length} options.`);
            process.exit(0);
          }
        );
      } else {
        console.log(`Inserting new custom dropdown "${dropdownName}"...`);
        const insertQuery = `
          INSERT INTO custom_dropdowns (
            name, trigger_keywords, label, target_section, badge_color,
            dropdown_mode, tier1_label, tier2_label, target_material_category, options
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;
        db.run(
          insertQuery,
          [dropdownName, triggerKeywords, label, targetSection, badgeColor, dropdownMode, tier1Label, tier2Label, targetCategory, optionsJson],
          function(insertErr) {
            if (insertErr) {
              console.error('Error inserting custom dropdown:', insertErr);
              process.exit(1);
            }
            console.log(`Successfully created custom dropdown "${dropdownName}" (ID: ${this.lastID}) with ${options.length} options.`);
            process.exit(0);
          }
        );
      }
    }
  );
});
