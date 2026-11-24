const sqlite3 = require('../server/node_modules/sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, '../server/interext_quotations.db');
const db = new sqlite3.Database(dbPath);

console.log('Starting bulk decimal rate rounding (Ceiling) to next nearest whole number...');

db.serialize(() => {
  db.run("BEGIN TRANSACTION");

  // 1. Round materials table (Master Materials Catalog)
  db.all("SELECT id, name, default_rate FROM materials", [], (err, rows) => {
    if (err) {
      console.error('Error reading materials:', err);
      db.run("ROLLBACK");
      process.exit(1);
    }

    let matUpdated = 0;
    const updateMatStmt = db.prepare("UPDATE materials SET default_rate = ? WHERE id = ?");
    const historyStmt = db.prepare(
      "INSERT INTO material_rate_history (material_id, material_name, old_rate, new_rate, rate_diff, change_percent, source) VALUES (?, ?, ?, ?, ?, ?, ?)"
    );

    (rows || []).forEach(row => {
      const oldRate = parseFloat(row.default_rate) || 0;
      const newRate = Math.ceil(oldRate);
      if (newRate !== oldRate) {
        updateMatStmt.run(newRate, row.id);
        const diff = Number((newRate - oldRate).toFixed(2));
        const pct = oldRate > 0 ? parseFloat(((diff / oldRate) * 100).toFixed(2)) : 0;
        historyStmt.run(row.id, row.name, oldRate, newRate, diff, pct, 'Bulk Decimal Rounding (Next Whole Number)');
        matUpdated++;
      }
    });

    updateMatStmt.finalize();
    historyStmt.finalize();
    console.log(`[Master Materials Catalog] Updated ${matUpdated} materials to next whole number.`);

    // 2. Round custom_materials table
    db.all("SELECT id, name, rate FROM custom_materials", [], (cmErr, cmRows) => {
      if (cmErr) {
        console.error('Error reading custom_materials:', cmErr);
        db.run("ROLLBACK");
        process.exit(1);
      }

      let cmUpdated = 0;
      const updateCmStmt = db.prepare("UPDATE custom_materials SET rate = ? WHERE id = ?");
      (cmRows || []).forEach(row => {
        const oldRate = parseFloat(row.rate) || 0;
        const newRate = Math.ceil(oldRate);
        if (newRate !== oldRate) {
          updateCmStmt.run(newRate, row.id);
          cmUpdated++;
        }
      });
      updateCmStmt.finalize();
      console.log(`[Custom Materials] Updated ${cmUpdated} custom materials to next whole number.`);

      // 3. Round structure_materials table
      db.all("SELECT id, item, rate, default_rate FROM structure_materials", [], (smErr, smRows) => {
        if (smErr) {
          console.error('Error reading structure_materials:', smErr);
          db.run("ROLLBACK");
          process.exit(1);
        }

        let smUpdated = 0;
        const updateSmStmt = db.prepare("UPDATE structure_materials SET rate = ?, default_rate = ? WHERE id = ?");
        (smRows || []).forEach(row => {
          const oldRate = parseFloat(row.rate) || 0;
          const oldDefRate = parseFloat(row.default_rate !== undefined && row.default_rate !== null ? row.default_rate : row.rate) || 0;
          const newRate = Math.ceil(oldRate);
          const newDefRate = Math.ceil(oldDefRate);
          if (newRate !== oldRate || newDefRate !== oldDefRate) {
            updateSmStmt.run(newRate, newDefRate, row.id);
            smUpdated++;
          }
        });
        updateSmStmt.finalize();
        console.log(`[Structure Materials] Updated ${smUpdated} structure profiles.`);

        // 4. Round custom_dropdowns table options
        db.all("SELECT id, name, options FROM custom_dropdowns", [], (cdErr, cdRows) => {
          if (cdErr) {
            console.error('Error reading custom_dropdowns:', cdErr);
            db.run("ROLLBACK");
            process.exit(1);
          }

          let cdUpdated = 0;
          const updateCdStmt = db.prepare("UPDATE custom_dropdowns SET options = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?");
          (cdRows || []).forEach(row => {
            let opts = [];
            try { opts = JSON.parse(row.options || '[]'); } catch (e) { opts = []; }
            let changed = false;
            opts.forEach(opt => {
              if (opt.rate !== undefined && opt.rate !== null && !isNaN(parseFloat(opt.rate))) {
                const oldR = parseFloat(opt.rate);
                const newR = Math.ceil(oldR);
                if (newR !== oldR) {
                  opt.rate = newR;
                  changed = true;
                }
              }
              if (opt.default_rate !== undefined && opt.default_rate !== null && !isNaN(parseFloat(opt.default_rate))) {
                const oldDR = parseFloat(opt.default_rate);
                const newDR = Math.ceil(oldDR);
                if (newDR !== oldDR) {
                  opt.default_rate = newDR;
                  changed = true;
                }
              }
            });

            if (changed) {
              updateCdStmt.run(JSON.stringify(opts), row.id);
              cdUpdated++;
            }
          });
          updateCdStmt.finalize();
          console.log(`[Custom Dropdowns] Updated ${cdUpdated} custom dropdown option sets.`);

          // 5. Round presets table material_items and frame_items
          db.all("SELECT id, title, material_items, frame_items FROM presets", [], (pErr, pRows) => {
            if (pErr) {
              console.error('Error reading presets:', pErr);
              db.run("ROLLBACK");
              process.exit(1);
            }

            let pUpdated = 0;
            const updatePresetStmt = db.prepare("UPDATE presets SET material_items = ?, frame_items = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?");

            (pRows || []).forEach(p => {
              let mItems = [];
              let fItems = [];
              try { mItems = JSON.parse(p.material_items || '[]'); } catch (e) { mItems = []; }
              try { fItems = JSON.parse(p.frame_items || '[]'); } catch (e) { fItems = []; }
              let pChanged = false;

              mItems.forEach(item => {
                if (item.rate !== undefined && item.rate !== null && !isNaN(parseFloat(item.rate))) {
                  const oldR = parseFloat(item.rate);
                  const newR = Math.ceil(oldR);
                  if (newR !== oldR) {
                    item.rate = newR;
                    const q = parseFloat(item.sqft !== undefined ? item.sqft : (item.qty || 1)) || 0;
                    item.total = Number((q * newR).toFixed(2));
                    pChanged = true;
                  }
                }
              });

              fItems.forEach(item => {
                if (item.rate !== undefined && item.rate !== null && !isNaN(parseFloat(item.rate))) {
                  const oldR = parseFloat(item.rate);
                  const newR = Math.ceil(oldR);
                  if (newR !== oldR) {
                    item.rate = newR;
                    const q = parseFloat(item.sqft !== undefined ? item.sqft : (item.qty || 1)) || 0;
                    const kg = parseFloat(item.kg || 1) || 1;
                    item.total = Number((kg * q * newR).toFixed(2));
                    item.amount = item.total;
                    pChanged = true;
                  }
                }
              });

              if (pChanged) {
                updatePresetStmt.run(JSON.stringify(mItems), JSON.stringify(fItems), p.id);
                pUpdated++;
              }
            });

            updatePresetStmt.finalize();
            console.log(`[Presets] Updated ${pUpdated} preset templates.`);

            // Commit transaction
            db.run("COMMIT", (commitErr) => {
              if (commitErr) {
                console.error('Commit error:', commitErr);
                db.run("ROLLBACK");
                process.exit(1);
              }
              console.log('✅ Successfully rounded all decimal material rates to the next whole number!');
              db.close();
            });
          });
        });
      });
    });
  });
});
