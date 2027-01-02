const express = require('express');
const router = express.Router();
const db = require('../db');
const { normalizeUnit } = require('../utils/unitNormalizer');

// Get all materials (Master Catalog + All Custom Materials from Presets & Quotations)
router.get('/', (req, res) => {
  const masterOnly = req.query.master_only === 'true';

  db.all("SELECT * FROM materials ORDER BY name ASC", [], (err, masterRows) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }

    if (masterOnly) {
      const formattedMaster = (masterRows || []).map(m => ({
        ...m,
        unit: normalizeUnit(m.unit)
      }));
      return res.json(formattedMaster);
    }

    const masterMap = new Map();
    const resultList = [];

    (masterRows || []).forEach(m => {
      const key = (m.name || '').trim().toLowerCase();
      const normUnit = normalizeUnit(m.unit);
      masterMap.set(key, { ...m, unit: normUnit });
      resultList.push({
        id: m.id,
        name: m.name.trim(),
        unit: normUnit,
        default_rate: parseFloat(m.default_rate) || 0,
        rate: parseFloat(m.default_rate) || 0,
        category: m.category || 'General',
        is_custom: false
      });
    });

    // Aggregate custom materials from custom_materials table, Presets, Quotations, and Saved Quotations
    db.all("SELECT id, name, unit, rate, category FROM custom_materials", [], (cmErr, directCustomRows) => {
      db.all("SELECT title, material_items, frame_items FROM presets", [], (pErr, presetRows) => {
        db.all("SELECT project_name, material_items, frame_items, products FROM quotations", [], (qErr, quoteRows) => {
          db.all("SELECT quote_data FROM saved_quotations", [], (sqErr, savedQuoteRows) => {
            const customMap = new Map();

            // First include directly added custom materials
            (directCustomRows || []).forEach(cm => {
              const rawName = (cm.name || '').trim();
              if (!rawName) return;
              const key = rawName.toLowerCase();
              if (masterMap.has(key)) return;

              customMap.set(key, {
                id: `custom_direct_${cm.id}`,
                custom_id: cm.id,
                name: rawName,
                unit: normalizeUnit(cm.unit),
                default_rate: parseFloat(cm.rate) || 0,
                rate: parseFloat(cm.rate) || 0,
                category: cm.category || 'Custom / Preset',
                is_custom: true,
                is_direct: true,
                source: 'Custom Material'
              });
            });

            function scanItems(items, sourceName) {
              if (!items) return;
              let list = [];
              if (typeof items === 'string') {
                try { list = JSON.parse(items); } catch(e) { return; }
              } else if (Array.isArray(items)) {
                list = items;
              }
              if (!Array.isArray(list)) return;

              list.forEach(it => {
                if (!it || !it.name) return;
                const rawName = (it.name || '').trim();
                if (!rawName) return;
                const key = rawName.toLowerCase();

                if (masterMap.has(key)) return;

                const rate = parseFloat(it.rate) || 0;
                const unit = normalizeUnit(it.unit);

                if (!customMap.has(key)) {
                  customMap.set(key, {
                    id: `custom_${customMap.size + 1}`,
                    name: rawName,
                    unit: unit,
                    default_rate: rate,
                    rate: rate,
                    category: 'Custom / Preset',
                    is_custom: true,
                    source: sourceName
                  });
                } else {
                  const existing = customMap.get(key);
                  if (existing.is_direct) return;
                  if ((!existing.default_rate || existing.default_rate === 0) && rate > 0) {
                    existing.default_rate = rate;
                    existing.rate = rate;
                  }
                  if ((!existing.unit || existing.unit === 'SQFT') && unit) {
                    existing.unit = unit;
                  }
                }
              });
            }

            (presetRows || []).forEach(p => {
              scanItems(p.material_items, `Preset: ${p.title || ''}`);
              scanItems(p.frame_items, `Preset Frame: ${p.title || ''}`);
            });

            (quoteRows || []).forEach(q => {
              scanItems(q.material_items, `Quotation: ${q.project_name || ''}`);
              scanItems(q.frame_items, `Quotation Frame: ${q.project_name || ''}`);
              if (q.products) {
                try {
                  const prods = JSON.parse(q.products);
                  if (Array.isArray(prods)) {
                    prods.forEach(pr => {
                      scanItems(pr.material_items, `Quotation: ${q.project_name || ''}`);
                      scanItems(pr.frame_items, `Quotation Frame: ${q.project_name || ''}`);
                    });
                  }
                } catch(e){}
              }
            });

            (savedQuoteRows || []).forEach(sq => {
              if (sq.quote_data) {
                try {
                  const data = JSON.parse(sq.quote_data);
                  scanItems(data.material_items, 'Saved Quote');
                  scanItems(data.frame_items, 'Saved Quote Frame');
                  if (data.products && Array.isArray(data.products)) {
                    data.products.forEach(pr => {
                      scanItems(pr.material_items, 'Saved Quote Product');
                      scanItems(pr.frame_items, 'Saved Quote Product Frame');
                    });
                  }
                } catch(e){}
              }
            });

            const customList = Array.from(customMap.values());
            const fullList = [...resultList, ...customList];
            fullList.sort((a, b) => a.name.localeCompare(b.name));
            res.json(fullList);
          });
        });
      });
    });
  });
});

// GET ALL CUSTOM MATERIALS AGGREGATED ACROSS PRESETS & DIRECT CUSTOM MATERIALS
router.get('/custom', (req, res) => {
  db.all("SELECT id, name, unit, rate, category, created_at FROM custom_materials ORDER BY id DESC", [], (cmErr, directCustomRows) => {
    if (cmErr) directCustomRows = [];

    db.all("SELECT id, title, category, material_items, updated_at FROM presets ORDER BY CAST(id AS INTEGER) ASC", [], (err, presetRows) => {
      if (err) return res.status(500).json({ error: err.message });

      db.all("SELECT id, name, unit, default_rate, category FROM materials", [], (mErr, masterRows) => {
        if (mErr) return res.status(500).json({ error: mErr.message });

        const masterMap = new Map();
        (masterRows || []).forEach(m => {
          masterMap.set((m.name || '').trim().toLowerCase(), { ...m, unit: normalizeUnit(m.unit) });
        });

        const customMap = new Map();

        // Add direct custom materials first
        (directCustomRows || []).forEach(cm => {
          const rawName = (cm.name || '').trim();
          if (!rawName) return;
          const key = rawName.toLowerCase();
          const masterMatch = masterMap.get(key);

          customMap.set(key, {
            id: cm.id,
            name: rawName,
            unit: normalizeUnit(cm.unit),
            rate: parseFloat(cm.rate) || 0,
            presets: [],
            preset_count: 0,
            is_direct: true,
            is_in_master: !!masterMatch,
            master_id: masterMatch ? masterMatch.id : null,
            master_rate: masterMatch ? masterMatch.default_rate : null,
            master_category: masterMatch ? masterMatch.category : null,
            updated_at: cm.created_at
          });
        });

        (presetRows || []).forEach(p => {
          let items = [];
          try {
            items = JSON.parse(p.material_items || '[]');
          } catch (e) {
            items = [];
          }

          items.forEach(m => {
            const rawName = (m.name || '').trim();
            if (!rawName) return;
            const key = rawName.toLowerCase();
            const rate = parseFloat(m.rate) || 0;
            const unit = normalizeUnit(m.unit);

            if (!customMap.has(key)) {
              const masterMatch = masterMap.get(key);
              customMap.set(key, {
                name: rawName,
                unit: unit,
                rate: rate,
                presets: [{ id: p.id, title: p.title, rate: rate }],
                preset_count: 1,
                is_direct: false,
                is_in_master: !!masterMatch,
                master_id: masterMatch ? masterMatch.id : null,
                master_rate: masterMatch ? masterMatch.default_rate : null,
                master_category: masterMatch ? masterMatch.category : null,
                updated_at: p.updated_at
              });
            } else {
              const existing = customMap.get(key);
              if (!existing.presets.some(pr => pr.id === p.id)) {
                existing.presets.push({ id: p.id, title: p.title, rate: rate });
                existing.preset_count = existing.presets.length;
              }
              if (existing.is_direct) return;
              if ((!existing.rate || existing.rate === 0) && rate > 0) {
                existing.rate = rate;
              }
              if ((!existing.unit || existing.unit === 'SQFT') && unit) {
                existing.unit = unit;
              }
            }
          });
        });

        const list = Array.from(customMap.values()).sort((a, b) => {
          if (b.preset_count !== a.preset_count) return b.preset_count - a.preset_count;
          return a.name.localeCompare(b.name);
        });

        res.json(list);
      });
    });
  });
});

// Only explicit quotation edits should replace catalog prices.
router.post('/quotation-rate', (req, res) => {
  const { name, unit, rate, category } = req.body;
  if (typeof name !== 'string' || !name.trim() ||
      (rate != null && (!Number.isFinite(rate) || rate < 0))) {
    return res.status(400).json({ error: 'Enter a material name and a valid non-negative rate.' });
  }
  const key = name.trim().toLowerCase();
  function syncDropdownRates(material, retry = true) {
    if (rate == null) return res.json(material);
    db.all("SELECT id, options FROM custom_dropdowns WHERE COALESCE(target_section, 'all') <> 'structure'", [], (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      const updates = [];
      for (const row of rows) {
        let options;
        try {
          options = typeof row.options === 'string' ? JSON.parse(row.options) : row.options;
        } catch { continue; }
        if (!Array.isArray(options)) continue;
        let changed = false;
        for (const option of options) {
          if (String(option?.name || '').trim().toLowerCase() !== key) continue;
          if (option.unit && normalizeUnit(option.unit) !== normalizeUnit(material.unit)) continue;
          if (option.rate === rate && (option.default_rate == null || option.default_rate === rate)) continue;
          option.rate = rate;
          if ('default_rate' in option) option.default_rate = rate;
          changed = true;
        }
        if (!changed) continue;
        updates.push([JSON.stringify(options), row.id, row.options]);
      }
      function next() {
        if (!updates.length) return res.json(material);
        db.get('UPDATE custom_dropdowns SET options = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND options = ? RETURNING id',
          updates.pop(), (error, updated) => {
            if (error) return res.status(500).json({ error: error.message });
            if (updated) return next();
            if (retry) return syncDropdownRates(material, false);
            res.status(409).json({ error: 'Material saved, but dropdown prices changed concurrently. Please retry the rate edit.' });
          });
      }
      next();
    });
  }
  db.get(`UPDATE materials SET default_rate = COALESCE(?, default_rate)
          WHERE LOWER(TRIM(name)) = ?
          RETURNING id, name, unit, default_rate AS rate, category`, [rate, key], (err, master) => {
    if (err) return res.status(500).json({ error: err.message });
    if (master) {
      if (rate == null) return res.json({ ...master, is_custom: false });
      db.run('UPDATE custom_materials SET rate = ? WHERE LOWER(TRIM(name)) = ?', [master.rate, key], error => {
        if (error) return res.status(500).json({ error: error.message });
        syncDropdownRates({ ...master, is_custom: false });
      });
      return;
    }
    db.get(`INSERT INTO custom_materials (name, unit, rate, category)
            VALUES (COALESCE((SELECT name FROM custom_materials WHERE LOWER(TRIM(name)) = ? ORDER BY id LIMIT 1), ?),
                    ?, ?, ?)
            ON CONFLICT(name) DO UPDATE SET rate = COALESCE(?, custom_materials.rate)
            RETURNING id, name, unit, rate, category`,
      [key, name.trim(), normalizeUnit(unit), rate ?? 0, category || 'Custom / Preset', rate],
      (error, row) => {
        if (error) return res.status(500).json({ error: error.message });
        syncDropdownRates({ ...row, is_custom: true });
      });
  });
});

// POST ADD DIRECT CUSTOM MATERIAL
router.post('/custom', (req, res) => {
  const { name, unit, rate, category } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Material Name is required.' });
  }

  const matName = name.trim();
  const matUnit = normalizeUnit(unit);
  const matRate = rate !== undefined && rate !== '' ? parseFloat(rate) : 0;
  const matCat = (category || 'Custom / Preset').trim();

  const query = `
    INSERT INTO custom_materials (name, unit, rate, category)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(name) DO UPDATE SET unit = excluded.unit, rate = excluded.rate, category = excluded.category
  `;
  db.run(query, [matName, matUnit, matRate, matCat], function(err) {
    if (err) {
      db.run(`INSERT OR REPLACE INTO custom_materials (name, unit, rate, category) VALUES (?, ?, ?, ?)`,
        [matName, matUnit, matRate, matCat],
        function(err2) {
          if (err2) return res.status(500).json({ error: err2.message });
          res.json({ id: this.lastID, name: matName, unit: matUnit, rate: matRate, category: matCat, success: true });
        }
      );
      return;
    }
    res.json({ id: this.lastID, name: matName, unit: matUnit, rate: matRate, category: matCat, success: true });
  });
});

// DELETE CUSTOM MATERIAL (Deletes from custom_materials and all presets where it is used)
router.delete('/custom', (req, res) => {
  const { name, id, removeFromPresets = true } = req.body;
  if (!name && !id) return res.status(400).json({ error: 'Material name or id is required.' });

  const rawName = (name || '').trim();
  const normTarget = rawName.toLowerCase();

  db.serialize(() => {
    db.run("BEGIN TRANSACTION");

    // 1. Delete from custom_materials
    if (id) {
      db.run("DELETE FROM custom_materials WHERE id = ?", [id]);
    }
    if (normTarget) {
      db.run("DELETE FROM custom_materials WHERE LOWER(TRIM(name)) = ?", [normTarget]);
    }

    // 2. Remove from presets if requested
    let updatedPresetsCount = 0;
    if (removeFromPresets && normTarget) {
      db.all("SELECT id, title, material_items FROM presets", [], (err, rows) => {
        if (err) {
          db.run("ROLLBACK");
          return res.status(500).json({ error: err.message });
        }

        const stmt = db.prepare("UPDATE presets SET material_items = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?");
        (rows || []).forEach(p => {
          let items = [];
          try {
            items = JSON.parse(p.material_items || '[]');
          } catch (e) {
            items = [];
          }

          const originalLen = items.length;
          const filtered = items.filter(m => (m.name || '').trim().toLowerCase() !== normTarget);

          if (filtered.length !== originalLen) {
            stmt.run(JSON.stringify(filtered), p.id);
            updatedPresetsCount++;
          }
        });
        stmt.finalize();

        db.run("COMMIT", (commitErr) => {
          if (commitErr) return res.status(500).json({ error: commitErr.message });
          res.json({
            success: true,
            message: `Deleted "${rawName || 'Material'}"${updatedPresetsCount > 0 ? ` and removed it from ${updatedPresetsCount} preset templates` : ''}.`,
            updatedPresetsCount
          });
        });
      });
      return;
    }

    db.run("COMMIT", (commitErr) => {
      if (commitErr) return res.status(500).json({ error: commitErr.message });
      res.json({ success: true, message: `Deleted custom material "${rawName}".` });
    });
  });
});

// BULK DELETE CUSTOM MATERIALS
router.post('/custom/bulk-delete', (req, res) => {
  const { names, removeFromPresets = true } = req.body;
  if (!Array.isArray(names) || names.length === 0) {
    return res.status(400).json({ error: 'Array of material names is required.' });
  }

  const targets = new Set(names.map(n => (n || '').trim().toLowerCase()).filter(Boolean));
  if (targets.size === 0) {
    return res.status(400).json({ error: 'No valid material names provided.' });
  }

  db.serialize(() => {
    db.run("BEGIN TRANSACTION");

    // 1. Delete matching from custom_materials
    const placeholders = Array.from(targets).map(() => '?').join(',');
    db.run(`DELETE FROM custom_materials WHERE LOWER(TRIM(name)) IN (${placeholders})`, Array.from(targets));

    // 2. Remove matching from presets
    let updatedPresetsCount = 0;
    if (removeFromPresets) {
      db.all("SELECT id, title, material_items FROM presets", [], (err, rows) => {
        if (err) {
          db.run("ROLLBACK");
          return res.status(500).json({ error: err.message });
        }

        const stmt = db.prepare("UPDATE presets SET material_items = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?");
        (rows || []).forEach(p => {
          let items = [];
          try {
            items = JSON.parse(p.material_items || '[]');
          } catch (e) {
            items = [];
          }

          const originalLen = items.length;
          const filtered = items.filter(m => !targets.has((m.name || '').trim().toLowerCase()));

          if (filtered.length !== originalLen) {
            stmt.run(JSON.stringify(filtered), p.id);
            updatedPresetsCount++;
          }
        });
        stmt.finalize();

        db.run("COMMIT", (commitErr) => {
          if (commitErr) return res.status(500).json({ error: commitErr.message });
          res.json({
            success: true,
            message: `Deleted ${targets.size} materials${updatedPresetsCount > 0 ? ` and cleaned ${updatedPresetsCount} preset templates` : ''}.`,
            deletedCount: targets.size,
            updatedPresetsCount
          });
        });
      });
      return;
    }

    db.run("COMMIT", (commitErr) => {
      if (commitErr) return res.status(500).json({ error: commitErr.message });
      res.json({ success: true, message: `Deleted ${targets.size} custom materials.`, deletedCount: targets.size });
    });
  });
});

// BULK ADD CUSTOM MATERIALS TO MASTER CATALOG
router.post('/custom/bulk-to-master', (req, res) => {
  const { materials } = req.body;
  if (!Array.isArray(materials) || materials.length === 0) {
    return res.status(400).json({ error: 'Array of materials is required.' });
  }

  db.serialize(() => {
    db.run("BEGIN TRANSACTION");
    const stmt = db.prepare(`
      INSERT INTO materials (name, unit, default_rate, category)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(name) DO UPDATE SET unit = excluded.unit, default_rate = excluded.default_rate, category = excluded.category
    `);

    let count = 0;
    materials.forEach(m => {
      if (m && m.name && m.name.trim()) {
        const name = m.name.trim();
        const unit = normalizeUnit(m.unit);
        const rate = parseFloat(m.rate || m.default_rate) || 0;
        const cat = m.category || 'Preset Custom';
        stmt.run(name, unit, rate, cat);
        count++;
      }
    });

    stmt.finalize();
    db.run("COMMIT", (commitErr) => {
      if (commitErr) return res.status(500).json({ error: commitErr.message });
      res.json({
        success: true,
        message: `Added/Updated ${count} material${count > 1 ? 's' : ''} in Master Materials Catalog.`,
        count
      });
    });
  });
});

// BULK REMOVE CUSTOM MATERIALS FROM MASTER CATALOG
router.post('/custom/bulk-remove-from-master', (req, res) => {
  const { names } = req.body;
  if (!Array.isArray(names) || names.length === 0) {
    return res.status(400).json({ error: 'Array of material names is required.' });
  }

  const targets = Array.from(new Set(names.map(n => (n || '').trim().toLowerCase()).filter(Boolean)));
  if (targets.length === 0) {
    return res.status(400).json({ error: 'No valid material names provided.' });
  }

  const placeholders = targets.map(() => '?').join(',');
  db.run(`DELETE FROM materials WHERE LOWER(TRIM(name)) IN (${placeholders})`, targets, function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({
      success: true,
      message: `Changed ${this.changes || targets.length} material(s) into Preset Only.`,
      affected: this.changes
    });
  });
});

// UPDATE CUSTOM MATERIAL UNIT ACROSS ALL PRESETS & CUSTOM_MATERIALS
router.put('/custom/unit', (req, res) => {
  const { materialName, newUnit } = req.body;
  if (!materialName || !newUnit) {
    return res.status(400).json({ error: 'materialName and newUnit are required.' });
  }

  const rawName = materialName.trim();
  const normTarget = rawName.toLowerCase();
  const matUnit = normalizeUnit(newUnit);

  db.serialize(() => {
    db.run("BEGIN TRANSACTION");

    db.run("UPDATE custom_materials SET unit = ? WHERE LOWER(TRIM(name)) = ?", [matUnit, normTarget]);

    db.all("SELECT id, material_items FROM presets", [], (err, rows) => {
      if (err) {
        db.run("ROLLBACK");
        return res.status(500).json({ error: err.message });
      }

      const stmt = db.prepare("UPDATE presets SET material_items = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?");
      let updatedPresetsCount = 0;
      (rows || []).forEach(p => {
        let items = [];
        try {
          items = JSON.parse(p.material_items || '[]');
        } catch (e) {
          items = [];
        }

        let changed = false;
        items.forEach(m => {
          if ((m.name || '').trim().toLowerCase() === normTarget) {
            m.unit = matUnit;
            changed = true;
          }
        });

        if (changed) {
          stmt.run(JSON.stringify(items), p.id);
          updatedPresetsCount++;
        }
      });
      stmt.finalize();

      db.run("COMMIT", (commitErr) => {
        if (commitErr) return res.status(500).json({ error: commitErr.message });
        res.json({
          success: true,
          message: `Updated unit for "${rawName}" to ${matUnit}.`,
          updatedPresetsCount
        });
      });
    });
  });
});

// UPDATE FULL CUSTOM MATERIAL (Name, Unit, Rate across custom_materials, presets, custom_dropdowns, and structure_materials)
router.put('/custom', (req, res) => {
  const { oldName, newName, unit, rate } = req.body;
  if (!oldName || !newName || !String(newName).trim() || rate === undefined || isNaN(parseFloat(rate))) {
    return res.status(400).json({ error: 'Valid oldName, newName, and rate are required.' });
  }

  const origName = String(oldName).trim();
  const normOld = origName.toLowerCase();
  const nextName = String(newName).trim();
  const rateNum = parseFloat(rate);
  const matUnit = unit ? normalizeUnit(unit) : 'NOS';

  db.all("SELECT id, title, material_items FROM presets", [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });

    db.all("SELECT id, name, options FROM custom_dropdowns", [], (cdErr, dropdownRows) => {
      let updatedPresetsCount = 0;
      let oldRate = null;

      db.serialize(() => {
        db.run("BEGIN TRANSACTION");

        // 1. Update custom_materials (handle rename cleanly even if target name already exists)
        if (normOld !== nextName.toLowerCase()) {
          db.run("DELETE FROM custom_materials WHERE LOWER(TRIM(name)) = ?", [nextName.toLowerCase()]);
        }
        db.run(
          "UPDATE custom_materials SET name = ?, unit = ?, rate = ? WHERE LOWER(TRIM(name)) = ?",
          [nextName, matUnit, rateNum, normOld],
          function (uErr) {
            if (!uErr && this.changes === 0) {
              db.run(
                `INSERT INTO custom_materials (name, unit, rate, category)
                 VALUES (?, ?, ?, 'Custom / Preset')
                 ON CONFLICT(name) DO UPDATE SET unit = excluded.unit, rate = excluded.rate`,
                [nextName, matUnit, rateNum]
              );
            }
          }
        );

        // 2. Update all presets containing this material
        const stmt = db.prepare("UPDATE presets SET material_items = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?");
        (rows || []).forEach(p => {
          let items = [];
          try { items = JSON.parse(p.material_items || '[]'); } catch (e) { items = []; }

          let changed = false;
          items.forEach(m => {
            if ((m.name || '').trim().toLowerCase() === normOld) {
              if (oldRate === null && m.rate !== undefined) oldRate = parseFloat(m.rate);
              m.name = nextName;
              m.unit = matUnit;
              m.rate = rateNum;
              const qty = parseFloat(m.sqft) || 0;
              m.total = Number((qty * rateNum).toFixed(2));
              changed = true;
            }
          });

          if (changed) {
            stmt.run(JSON.stringify(items), p.id);
            updatedPresetsCount++;
          }
        });
        stmt.finalize();

        // 3. Update custom_dropdowns options if this material exists in any dropdown
        if (!cdErr && Array.isArray(dropdownRows)) {
          const cdStmt = db.prepare("UPDATE custom_dropdowns SET options = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?");
          dropdownRows.forEach(cd => {
            let opts = [];
            try { opts = JSON.parse(cd.options || '[]'); } catch (e) { opts = []; }
            let cdChanged = false;
            opts.forEach(opt => {
              if ((opt.name || '').trim().toLowerCase() === normOld) {
                opt.name = nextName;
                opt.unit = matUnit;
                opt.rate = rateNum;
                cdChanged = true;
              }
            });
            if (cdChanged) {
              cdStmt.run(JSON.stringify(opts), cd.id);
            }
          });
          cdStmt.finalize();
        }

        // 4. Update structure_materials if matched
        db.run(
          "UPDATE structure_materials SET rate = ?, default_rate = ? WHERE LOWER(TRIM(item)) = ? OR LOWER(TRIM(item || ' - ' || unit)) = ?",
          [rateNum, rateNum, normOld, normOld]
        );

        // 5. Rate History record if rate changed
        if (oldRate !== null && Math.abs(oldRate - rateNum) > 0.01) {
          const diff = rateNum - oldRate;
          const pct = oldRate > 0 ? parseFloat(((diff / oldRate) * 100).toFixed(2)) : 0;
          db.run(
            "INSERT INTO material_rate_history (material_name, old_rate, new_rate, rate_diff, change_percent, source) VALUES (?, ?, ?, ?, ?, ?)",
            [nextName, oldRate, rateNum, diff, pct, 'Presets Custom Materials Editor']
          );
        }

        db.run("COMMIT", (commitErr) => {
          if (commitErr) return res.status(500).json({ error: commitErr.message });
          res.json({
            success: true,
            message: `Updated "${nextName}" (${matUnit}, ₹${rateNum})${updatedPresetsCount > 0 ? ` across ${updatedPresetsCount} preset(s)` : ''}.`,
            updatedPresetsCount
          });
        });
      });
    });
  });
});

// UPDATE CUSTOM MATERIAL RATE ACROSS ALL PRESETS & CUSTOM_MATERIALS
router.put('/custom/rate', (req, res) => {
  const { materialName, newRate, unit } = req.body;
  if (!materialName || newRate === undefined || isNaN(parseFloat(newRate))) {
    return res.status(400).json({ error: 'Valid materialName and newRate are required.' });
  }

  const rawName = materialName.trim();
  const normTarget = rawName.toLowerCase();
  const rateNum = parseFloat(newRate);
  const matUnit = unit ? normalizeUnit(unit) : 'NOS';

  db.all("SELECT id, title, material_items FROM presets", [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });

    db.all("SELECT id, name, options FROM custom_dropdowns", [], (cdErr, dropdownRows) => {
      let updatedPresetsCount = 0;
      let oldRate = null;

      db.serialize(() => {
        db.run("BEGIN TRANSACTION");

        // 1. Update or Insert into custom_materials table
        db.run(`
          INSERT INTO custom_materials (name, unit, rate, category)
          VALUES (?, ?, ?, 'Custom / Preset')
          ON CONFLICT(name) DO UPDATE SET rate = excluded.rate, unit = excluded.unit
        `, [rawName, matUnit, rateNum], function(cmErr) {
          if (cmErr) {
            db.run(`UPDATE custom_materials SET rate = ?, unit = ? WHERE LOWER(TRIM(name)) = ?`, [rateNum, matUnit, normTarget]);
          }
        });

        // 2. Update all presets containing this material
        const stmt = db.prepare("UPDATE presets SET material_items = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?");

        (rows || []).forEach(p => {
          let items = [];
          try {
            items = JSON.parse(p.material_items || '[]');
          } catch (e) {
            items = [];
          }

          let changed = false;
          items.forEach(m => {
            if ((m.name || '').trim().toLowerCase() === normTarget) {
              if (oldRate === null && m.rate !== undefined) oldRate = parseFloat(m.rate);
              m.rate = rateNum;
              const qty = parseFloat(m.sqft) || 0;
              m.total = Number((qty * rateNum).toFixed(2));
              changed = true;
            }
          });

          if (changed) {
            stmt.run(JSON.stringify(items), p.id);
            updatedPresetsCount++;
          }
        });

        stmt.finalize();

        // 3. Update custom_dropdowns options if this material exists in any dropdown
        if (!cdErr && Array.isArray(dropdownRows)) {
          const cdStmt = db.prepare("UPDATE custom_dropdowns SET options = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?");
          dropdownRows.forEach(cd => {
            let opts = [];
            try { opts = JSON.parse(cd.options || '[]'); } catch (e) { opts = []; }
            let cdChanged = false;
            opts.forEach(opt => {
              if ((opt.name || '').trim().toLowerCase() === normTarget) {
                opt.rate = rateNum;
                cdChanged = true;
              }
            });
            if (cdChanged) {
              cdStmt.run(JSON.stringify(opts), cd.id);
            }
          });
          cdStmt.finalize();
        }

        // 4. Update structure_materials if this item exists in structure materials catalog
        db.run(
          "UPDATE structure_materials SET rate = ?, default_rate = ? WHERE LOWER(TRIM(item)) = ? OR LOWER(TRIM(item || ' - ' || unit)) = ? OR LOWER(TRIM(item)) LIKE ?",
          [rateNum, rateNum, normTarget, normTarget, `%${normTarget}%`]
        );

        // 5. Rate History record
        if (oldRate !== null && Math.abs(oldRate - rateNum) > 0.01) {
          const diff = rateNum - oldRate;
          const pct = oldRate > 0 ? parseFloat(((diff / oldRate) * 100).toFixed(2)) : 0;
          db.run(
            "INSERT INTO material_rate_history (material_name, old_rate, new_rate, rate_diff, change_percent, source) VALUES (?, ?, ?, ?, ?, ?)",
            [rawName, oldRate, rateNum, diff, pct, 'Presets Custom Materials Editor']
          );
        }

        db.run("COMMIT", (commitErr) => {
          if (commitErr) return res.status(500).json({ error: commitErr.message });
          res.json({
            success: true,
            message: `Updated rate for "${rawName}" to ₹${rateNum}.`,
            updatedPresetsCount,
            newRate: rateNum
          });
        });
      });
    });
  });
});

// ADD CUSTOM MATERIAL TO MASTER CATALOG
router.post('/custom/add-to-master', (req, res) => {
  const { name, unit, default_rate, category } = req.body;
  if (!name) return res.status(400).json({ error: 'Material name is required.' });

  const matUnit = normalizeUnit(unit);
  const query = `INSERT INTO materials (name, unit, default_rate, category) VALUES (?, ?, ?, ?)`;
  db.run(query, [name.trim(), matUnit, parseFloat(default_rate) || 0, category || 'General'], function(err) {
    if (err) {
      if (err.message.includes('UNIQUE constraint failed')) {
        db.run(
          "UPDATE materials SET default_rate = ?, unit = ? WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))",
          [parseFloat(default_rate) || 0, matUnit, name.trim()],
          (uErr) => {
            if (uErr) return res.status(500).json({ error: uErr.message });
            return res.json({ success: true, message: `Updated "${name}" in Master Catalog with rate ₹${default_rate}.` });
          }
        );
        return;
      }
      return res.status(500).json({ error: err.message });
    }
    res.json({
      success: true,
      message: `Added "${name}" to Master Materials Catalog.`,
      id: this.lastID
    });
  });
});

// REMOVE CUSTOM MATERIAL FROM MASTER CATALOG (Change to Preset Only)
router.post('/custom/remove-from-master', (req, res) => {
  const { name, master_id } = req.body;
  if (!name && !master_id) return res.status(400).json({ error: 'Material name or master_id is required.' });

  const query = master_id
    ? "DELETE FROM materials WHERE id = ? OR LOWER(TRIM(name)) = LOWER(TRIM(?))"
    : "DELETE FROM materials WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))";
  const params = master_id ? [master_id, (name || '').trim()] : [(name || '').trim()];

  db.run(query, params, function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({
      success: true,
      message: `Changed "${name || 'Material'}" into Preset Only (removed from Master Catalog).`,
      affected: this.changes
    });
  });
});

// GET Rate Revision History & Trends
router.get('/rate-history', (req, res) => {
  db.all(
    "SELECT * FROM material_rate_history ORDER BY id DESC LIMIT 500",
    [],
    (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows || []);
    }
  );
});

// POST Add new Master Material
router.post('/', (req, res) => {
  const { name, unit, default_rate, category } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Material name is required.' });
  }

  const cleanName = name.trim();
  const cleanUnit = normalizeUnit(unit || 'NOS');
  const cleanRate = parseFloat(default_rate) || 0;
  const cleanCategory = (category || 'General').trim();

  const query = `INSERT INTO materials (name, unit, default_rate, category) VALUES (?, ?, ?, ?)`;
  db.run(query, [cleanName, cleanUnit, cleanRate, cleanCategory], function(err) {
    if (err) {
      if (err.message && err.message.includes('UNIQUE constraint failed')) {
        return res.status(400).json({ error: `Material "${cleanName}" already exists in Master Catalog.` });
      }
      return res.status(500).json({ error: err.message });
    }

    const createdId = this.lastID;

    // Log to rate history
    if (cleanRate > 0) {
      db.run(
        "INSERT INTO material_rate_history (material_id, material_name, old_rate, new_rate, rate_diff, change_percent, source) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [createdId, cleanName, 0, cleanRate, cleanRate, 100, 'Master Catalog Addition'],
        () => {}
      );
    }

    res.status(201).json({
      id: createdId,
      name: cleanName,
      unit: cleanUnit,
      default_rate: cleanRate,
      category: cleanCategory
    });
  });
});

// PUT Update Master Material (rate, unit, name, category)
router.put('/:id', (req, res) => {
  const { id } = req.params;
  const { name, unit, default_rate, category } = req.body;

  db.get("SELECT * FROM materials WHERE id = ?", [id], (err, existing) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!existing) return res.status(404).json({ error: 'Material not found.' });

    const updatedName = name !== undefined ? name.trim() : existing.name;
    const updatedUnit = unit !== undefined ? normalizeUnit(unit) : existing.unit;
    const updatedRate = default_rate !== undefined ? (parseFloat(default_rate) || 0) : existing.default_rate;
    const updatedCategory = category !== undefined ? (category || 'General').trim() : existing.category;

    const oldRate = parseFloat(existing.default_rate) || 0;

    const query = `UPDATE materials SET name = ?, unit = ?, default_rate = ?, category = ? WHERE id = ?`;
    db.run(query, [updatedName, updatedUnit, updatedRate, updatedCategory, id], function(updateErr) {
      if (updateErr) {
        if (updateErr.code === '23505' || (updateErr.message && updateErr.message.includes('UNIQUE constraint failed'))) {
          return res.status(400).json({ error: `Material with name "${updatedName}" already exists.` });
        }
        return res.status(500).json({ error: updateErr.message });
      }

      // Log to rate history if rate changed
      if (Math.abs(oldRate - updatedRate) > 0.001) {
        const diff = updatedRate - oldRate;
        const pct = oldRate > 0 ? parseFloat(((diff / oldRate) * 100).toFixed(2)) : 100;
        db.run(
          "INSERT INTO material_rate_history (material_id, material_name, old_rate, new_rate, rate_diff, change_percent, source) VALUES (?, ?, ?, ?, ?, ?, ?)",
          [id, updatedName, oldRate, updatedRate, diff, pct, 'Master Catalog Rate Update'],
          () => {}
        );

        // Sync to structure_materials if this item exists in structure table
        db.run(
          "UPDATE structure_materials SET rate = ?, default_rate = ? WHERE LOWER(TRIM(item)) = LOWER(TRIM(?)) OR LOWER(TRIM(item || ' - ' || unit)) = LOWER(TRIM(?))",
          [updatedRate, updatedRate, updatedName, updatedName],
          () => {}
        );
      }

      res.json({
        id: parseInt(id),
        name: updatedName,
        unit: updatedUnit,
        default_rate: updatedRate,
        category: updatedCategory,
        message: 'Material updated successfully.'
      });
    });
  });
});

// Delete material
router.delete('/:id', (req, res) => {
  const { id } = req.params;
  db.run(`DELETE FROM materials WHERE id = ?`, [id], function(err) {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json({ message: 'Material deleted successfully.' });
  });
});

// STRUCTURE & FRAME MATERIALS ENDPOINTS
// GET all structure materials
router.get('/structure', (req, res) => {
  db.all("SELECT * FROM structure_materials ORDER BY CASE WHEN sl_no IS NULL THEN 999999 ELSE sl_no END ASC, id ASC", [], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    const formatted = (rows || []).map(r => ({
      ...r,
      rate: parseFloat(r.rate !== undefined ? r.rate : (r.default_rate !== undefined ? r.default_rate : 0)) || 0,
      default_rate: parseFloat(r.default_rate !== undefined ? r.default_rate : (r.rate !== undefined ? r.rate : 0)) || 0
    }));
    res.json(formatted);
  });
});

// POST add new structure material
router.post('/structure', (req, res) => {
  const { sl_no, item, unit, kg, rate } = req.body;
  if (!item || !unit) {
    return res.status(400).json({ error: 'Item description and Unit/Gauge are required.' });
  }

  const query = `INSERT INTO structure_materials (sl_no, item, unit, kg, rate) VALUES (?, ?, ?, ?, ?)`;
  db.run(query, [
    sl_no ? parseInt(sl_no) : null,
    item.trim(),
    unit.trim(),
    kg !== undefined && kg !== '' ? parseFloat(kg) : null,
    rate !== undefined && rate !== '' ? parseFloat(rate) : 0
  ], function(err) {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json({
      id: this.lastID,
      sl_no: sl_no ? parseInt(sl_no) : null,
      item: item.trim(),
      unit: unit.trim(),
      kg: kg !== undefined && kg !== '' ? parseFloat(kg) : null,
      rate: rate !== undefined && rate !== '' ? parseFloat(rate) : 0
    });
  });
});

// PUT update structure material
router.put('/structure/:id', (req, res) => {
  const { id } = req.params;
  const { sl_no, item, unit, kg, rate } = req.body;

  db.get("SELECT * FROM structure_materials WHERE id = ?", [id], (err, existing) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!existing) return res.status(404).json({ error: 'Structure material not found.' });

    const updatedSlNo = sl_no !== undefined ? (sl_no ? parseInt(sl_no) : null) : existing.sl_no;
    const updatedItem = item !== undefined ? item.trim() : existing.item;
    const updatedUnit = unit !== undefined ? unit.trim() : existing.unit;
    const updatedKg = kg !== undefined ? (kg !== '' && kg !== null ? parseFloat(kg) : null) : existing.kg;
    const updatedRate = rate !== undefined ? (rate !== '' && rate !== null ? parseFloat(rate) : 0) : existing.rate;

    const query = `UPDATE structure_materials SET sl_no = ?, item = ?, unit = ?, kg = ?, rate = ? WHERE id = ?`;
    db.run(query, [updatedSlNo, updatedItem, updatedUnit, updatedKg, updatedRate, id], function(updateErr) {
      if (updateErr) return res.status(500).json({ error: updateErr.message });
      res.json({
        id: parseInt(id),
        sl_no: updatedSlNo,
        item: updatedItem,
        unit: updatedUnit,
        kg: updatedKg,
        rate: updatedRate
      });
    });
  });
});

// DELETE structure material
router.delete('/structure/:id', (req, res) => {
  const { id } = req.params;
  db.run("DELETE FROM structure_materials WHERE id = ?", [id], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ message: 'Structure material deleted successfully.' });
  });
});

// Tally Prime Live XML HTTP Sync & Rate Batch Import Endpoint
const { performTallySync, getTallySyncStatus } = require('../services/tallySyncService');

router.get('/tally-status', (req, res) => {
  res.json(getTallySyncStatus());
});

router.post('/sync-tally', async (req, res) => {
  const { rates } = req.body;

  // Option 1: Direct Tally rates array supplied (from XML/Excel upload or webhook)
  if (Array.isArray(rates) && rates.length > 0) {
    let updatedCount = 0;
    const stmt = db.prepare("UPDATE materials SET default_rate = ? WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))");

    rates.forEach(item => {
      if (item.name && item.rate !== undefined) {
        const parsedRate = parseFloat(item.rate);
        if (!isNaN(parsedRate) && parsedRate >= 0) {
          stmt.run(parsedRate, item.name, function() {
            if (this.changes > 0) updatedCount++;
          });
        }
      }
    });

    stmt.finalize(() => {
      res.json({
        message: `Successfully synchronized material rates from Tally! Updated ${updatedCount} material items.`,
        updatedCount
      });
    });
    return;
  }

  // Option 2: Live HTTP Query to Tally Cloud Server (103.25.126.203:9000)
  const result = await performTallySync();
  if (result.success) {
    res.json(result);
  } else {
    res.status(503).json({ error: result.message });
  }
});

// Upload and Parse Tally Excel (.xlsx) / CSV Export File
const multer = require('multer');
const ExcelJS = require('exceljs');
const upload = multer({ dest: require('node:os').tmpdir(), limits: { fileSize: 50 * 1024 * 1024, files: 1 } });

router.post('/upload-tally-excel', upload.single('tallyFile'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Please upload a valid Tally export file.' });
  }

  const filePath = req.file.path;
  const ratesToUpdate = [];

  try {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(filePath);
    const worksheet = workbook.getWorksheet(1);

    let rateColIdx = -1;
    let nameColIdx = 1;
    let unitColIdx = -1;
    let qtyColIdx = -1;

    // 1. Scan top 5 rows to auto-detect header column positions
    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber <= 5) {
        row.eachCell((cell, colNumber) => {
          const text = (cell.text || cell.value || '').toString().toLowerCase().trim();
          if (text.includes('material') || text.includes('item') || text.includes('particulars') || text.includes('description') || text === 'name') {
            nameColIdx = colNumber;
          }
          if (text === 'rate' || ['unit rate', 'unit price', 'price', 'unit cost'].includes(text)) {
            rateColIdx = colNumber;
          }
          if (text.includes('quantity') || text === 'qty' || text === 'nos' || text.includes('count')) {
            qtyColIdx = colNumber;
          }
          if (text.includes('unit') || text === 'uom') {
            unitColIdx = colNumber;
          }
        });
      }
    });

    if (rateColIdx < 1) {
      require('fs').unlinkSync(filePath);
      return res.status(400).json({ error: 'Use an explicit Rate or Unit Price column.' });
    }

    worksheet.eachRow((row, rowNumber) => {
      const nameStr = (row.getCell(nameColIdx).text || row.getCell(nameColIdx).value || '').toString().trim();

      // Skip header row & totals
      if (!nameStr || nameStr.toLowerCase() === 'material' || nameStr.toLowerCase().includes('particulars') || nameStr.toLowerCase().includes('grand total')) {
        return;
      }

      let rateVal = null;

      // Rule A: If an explicit Rate column was detected (e.g. Rate in Column E or F), ONLY read that column!
      if (rateColIdx > 0) {
        const cellVal = row.getCell(rateColIdx).text || row.getCell(rateColIdx).value;
        if (cellVal !== undefined && cellVal !== null && cellVal !== '') {
          const raw = cellVal.toString().replace(/[^0-9.]/g, '');
          const num = parseFloat(raw);
          if (!isNaN(num) && num > 0) {
            rateVal = num;
          }
        }
        // STRICT: If Rate cell is empty/blank, DO NOT fall back to Quantity or any other column!
      } else {
        // Rule B: Fallback ONLY if no Rate header exists in the sheet. Exclude nameColIdx, unitColIdx, and qtyColIdx!
        const cellValues = [];
        row.eachCell((cell, colNumber) => {
          if (colNumber !== nameColIdx && colNumber !== unitColIdx && colNumber !== qtyColIdx) {
            cellValues.push({ col: colNumber, val: cell.text || cell.value });
          }
        });
        for (let i = cellValues.length - 1; i >= 0; i--) {
          const val = cellValues[i].val;
          if (val !== undefined && val !== null && val !== '') {
            const raw = val.toString().replace(/[^0-9.]/g, '');
            const num = parseFloat(raw);
            if (!isNaN(num) && num > 0) {
              rateVal = num;
              break;
            }
          }
        }
      }

      const unitStr = unitColIdx > 0 ? (row.getCell(unitColIdx).text || row.getCell(unitColIdx).value || '').toString().trim() : '';

      // Only update/add items that have a valid positive rate
      if (nameStr && rateVal !== null && rateVal > 0) {
        ratesToUpdate.push({ name: nameStr, rate: rateVal, unit: unitStr });
      }
    });

    const fs = require('fs');
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

    if (ratesToUpdate.length === 0) {
      return res.status(400).json({ error: 'Could not extract material rates from the uploaded Tally Excel file.' });
    }

    let updatedCount = 0;
    db.all("SELECT id, name, default_rate FROM materials", [], (err, existingMaterials) => {
      const matMap = new Map();
      (existingMaterials || []).forEach(m => matMap.set(m.name.toLowerCase().trim(), m));

      const updateStmt = db.prepare("UPDATE materials SET default_rate = ? WHERE id = ?");
      const insertStmt = db.prepare("INSERT INTO materials (name, unit, default_rate, category) VALUES (?, ?, ?, ?)");
      const historyStmt = db.prepare("INSERT INTO material_rate_history (material_id, material_name, old_rate, new_rate, rate_diff, change_percent, source) VALUES (?, ?, ?, ?, ?, ?, ?)");

      ratesToUpdate.forEach(item => {
        const existing = matMap.get(item.name.toLowerCase().trim());
        if (existing) {
          if (Math.abs(existing.default_rate - item.rate) > 0.01) {
            const oldRate = existing.default_rate;
            const diff = item.rate - oldRate;
            const pct = oldRate > 0 ? parseFloat(((diff / oldRate) * 100).toFixed(2)) : 0;

            updateStmt.run(item.rate, existing.id, function() {
              if (this.changes > 0) updatedCount++;
            });

            historyStmt.run(existing.id, existing.name, oldRate, item.rate, diff, pct, 'Excel Import');
          }
        } else {
          const unit = normalizeUnit(item.unit);
          insertStmt.run(item.name, unit, item.rate, 'General', function() {
            if (this.changes > 0) updatedCount++;
            historyStmt.run(this.lastID, item.name, 0, item.rate, item.rate, 100, 'Excel Import (New)');
          });
        }
      });

      updateStmt.finalize();
      insertStmt.finalize();
      historyStmt.finalize(() => {
        res.json({
          message: `Successfully imported Excel sheet! Updated/added ${updatedCount} material rates in your catalog.`,
          updatedCount
        });
      });
    });
  } catch (err) {
    console.error('Excel parse error:', err);
    const fs = require('fs');
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    res.status(500).json({ error: 'Failed to process Tally Excel file. Ensure it is exported as Excel (.xlsx).' });
  }
});

// Export materials table as .xlsx
router.post('/export-xlsx', async (req, res) => {
  try {
    const { sheetName = 'Materials', fileName = 'materials_export.xlsx', headers = [], rows = [] } = req.body || {};
    const ExcelJS = require('exceljs');
    const workbook = new ExcelJS.Workbook();
    const safeSheetName = String(sheetName).replace(/[\\/*?:[\]]/g, '').slice(0, 31) || 'Materials';
    const sheet = workbook.addWorksheet(safeSheetName);

    if (Array.isArray(headers) && headers.length > 0) {
      const headerRow = sheet.addRow(headers);
      headerRow.font = { bold: true };
    }

    if (Array.isArray(rows)) {
      rows.forEach((r) => {
        if (Array.isArray(r)) sheet.addRow(r);
      });
    }

    sheet.columns.forEach((col, idx) => {
      let maxLen = headers[idx] ? String(headers[idx]).length : 10;
      col.eachCell({ includeEmpty: false }, (cell) => {
        const len = String(cell.value ?? '').length;
        if (len > maxLen) maxLen = len;
      });
      col.width = Math.min(Math.max(maxLen + 2, 10), 50);
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const safeFileName = String(fileName).replace(/[^a-zA-Z0-9._-]/g, '_') || 'materials_export.xlsx';
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
    res.send(Buffer.from(buffer));
  } catch (err) {
    console.error('XLSX export error:', err);
    res.status(500).json({ error: 'Failed to generate .xlsx export' });
  }
});

module.exports = router;
