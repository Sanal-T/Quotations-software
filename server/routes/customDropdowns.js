const express = require('express');
const router = express.Router();
const db = require('../db');

// GET /api/custom-dropdowns - Get all custom dropdown definitions
router.get('/', (req, res) => {
  db.all("SELECT * FROM custom_dropdowns ORDER BY name ASC", [], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    const formatted = (rows || []).map(r => {
      let parsedOptions = [];
      try {
        parsedOptions = typeof r.options === 'string' ? JSON.parse(r.options || '[]') : (r.options || []);
      } catch (e) {
        parsedOptions = [];
      }
      return {
        ...r,
        options: parsedOptions
      };
    });
    res.json(formatted);
  });
});

// POST /api/custom-dropdowns - Create a new custom dropdown group
router.post('/', (req, res) => {
  const {
    name,
    trigger_keywords,
    label,
    target_section,
    badge_color,
    dropdown_mode,
    tier1_label,
    tier2_label,
    target_material_category,
    options
  } = req.body;

  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Dropdown Name is required.' });
  }

  const cleanName = name.trim();
  const cleanKeywords = (trigger_keywords || cleanName).trim();
  const cleanLabel = (label || 'Model:').trim();
  const cleanTarget = target_section || 'all';
  const cleanColor = badge_color || 'indigo';
  const cleanMode = dropdown_mode || 'single';
  const cleanTier1 = (tier1_label || 'Group / Series:').trim();
  const cleanTier2 = (tier2_label || 'Model / Size:').trim();
  const cleanCategory = target_material_category || 'All Categories';
  const optionsString = typeof options === 'string' ? options : JSON.stringify(options || []);

  const query = `
    INSERT INTO custom_dropdowns (
      name, trigger_keywords, label, target_section, badge_color,
      dropdown_mode, tier1_label, tier2_label, target_material_category, options
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;

  db.run(
    query,
    [cleanName, cleanKeywords, cleanLabel, cleanTarget, cleanColor, cleanMode, cleanTier1, cleanTier2, cleanCategory, optionsString],
    function(err) {
      if (err) {
        if (err.message.includes('UNIQUE constraint failed')) {
          return res.status(400).json({ error: `A dropdown with name "${cleanName}" already exists.` });
        }
        return res.status(500).json({ error: err.message });
      }

      let parsedOptions = [];
      try { parsedOptions = JSON.parse(optionsString); } catch(e) {}

      res.status(201).json({
        id: this.lastID,
        name: cleanName,
        trigger_keywords: cleanKeywords,
        label: cleanLabel,
        target_section: cleanTarget,
        badge_color: cleanColor,
        dropdown_mode: cleanMode,
        tier1_label: cleanTier1,
        tier2_label: cleanTier2,
        target_material_category: cleanCategory,
        options: parsedOptions,
        message: 'Custom dropdown created successfully.'
      });
    }
  );
});

// PUT /api/custom-dropdowns/:id - Update an existing custom dropdown group
router.put('/:id', (req, res) => {
  const { id } = req.params;
  const {
    name,
    trigger_keywords,
    label,
    target_section,
    badge_color,
    dropdown_mode,
    tier1_label,
    tier2_label,
    target_material_category,
    options
  } = req.body;

  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Dropdown Name is required.' });
  }

  const cleanName = name.trim();
  const cleanKeywords = (trigger_keywords || cleanName).trim();
  const cleanLabel = (label || 'Model:').trim();
  const cleanTarget = target_section || 'all';
  const cleanColor = badge_color || 'indigo';
  const cleanMode = dropdown_mode || 'single';
  const cleanTier1 = (tier1_label || 'Group / Series:').trim();
  const cleanTier2 = (tier2_label || 'Model / Size:').trim();
  const cleanCategory = target_material_category || 'All Categories';
  const optionsString = typeof options === 'string' ? options : JSON.stringify(options || []);

  const query = `
    UPDATE custom_dropdowns
    SET name = ?, trigger_keywords = ?, label = ?, target_section = ?, badge_color = ?,
        dropdown_mode = ?, tier1_label = ?, tier2_label = ?, target_material_category = ?, options = ?,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `;

  db.run(
    query,
    [cleanName, cleanKeywords, cleanLabel, cleanTarget, cleanColor, cleanMode, cleanTier1, cleanTier2, cleanCategory, optionsString, id],
    function(err) {
      if (err) {
        if (err.message.includes('UNIQUE constraint failed')) {
          return res.status(400).json({ error: `A dropdown with name "${cleanName}" already exists.` });
        }
        return res.status(500).json({ error: err.message });
      }
      if (this.changes === 0) {
        return res.status(404).json({ error: 'Custom dropdown not found.' });
      }

      let parsedOptions = [];
      try { parsedOptions = JSON.parse(optionsString); } catch(e) {}

      // Sync option rates to structure_materials and custom_materials
      if (Array.isArray(parsedOptions) && parsedOptions.length > 0) {
        parsedOptions.forEach(opt => {
          if (opt && opt.name && opt.rate !== undefined && opt.rate !== null) {
            const optRate = parseFloat(opt.rate) || 0;
            const optName = opt.name.trim();
            const optGroup = (opt.group || '').trim();
            const optGauge = (opt.gauge || opt.specs || '').trim();

            if (cleanTarget === 'structure' || cleanName.toLowerCase().includes('pipe') || cleanName.toLowerCase().includes('flat') || cleanName.toLowerCase().includes('angle') || cleanName.toLowerCase().includes('channel')) {
              if (optGroup && optGauge) {
                db.run(
                  "UPDATE structure_materials SET rate = ?, default_rate = ? WHERE LOWER(TRIM(item)) = LOWER(TRIM(?)) AND (LOWER(TRIM(unit)) = LOWER(TRIM(?)) OR LOWER(TRIM(unit)) LIKE LOWER(TRIM(?)))",
                  [optRate, optRate, optGroup, optGauge, `%${optGauge.replace(/\s*\(.*\)/, '')}%`]
                );
              }
              db.run(
                "UPDATE structure_materials SET rate = ?, default_rate = ? WHERE LOWER(TRIM(item || ' - ' || unit)) = LOWER(TRIM(?))",
                [optRate, optRate, optName]
              );
            }

            db.run(
              "UPDATE custom_materials SET rate = ? WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))",
              [optRate, optName]
            );
          }
        });
      }

      res.json({
        id: parseInt(id),
        name: cleanName,
        trigger_keywords: cleanKeywords,
        label: cleanLabel,
        target_section: cleanTarget,
        badge_color: cleanColor,
        dropdown_mode: cleanMode,
        tier1_label: cleanTier1,
        tier2_label: cleanTier2,
        target_material_category: cleanCategory,
        options: parsedOptions,
        message: 'Custom dropdown updated successfully.'
      });
    }
  );
});

// DELETE /api/custom-dropdowns/:id - Delete a custom dropdown group
router.delete('/:id', (req, res) => {
  const { id } = req.params;
  db.run("DELETE FROM custom_dropdowns WHERE id = ?", [id], function(err) {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    if (this.changes === 0) {
      return res.status(404).json({ error: 'Custom dropdown not found.' });
    }
    res.json({ message: 'Custom dropdown deleted successfully.' });
  });
});

module.exports = router;
