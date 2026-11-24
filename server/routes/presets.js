const express = require('express');
const router = express.Router();
const multer = require('multer');
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });
const db = require('../db');
const { parsePresetWorkbook, generatePresetExcelTemplate, generateSpecificationFromTitle } = require('../utils/presetExcelParser');
const { getPresetProductionCosts } = require('../utils/presetCostAnalytics');

// Helper to safely parse JSON strings or return fallback
function safeJsonParse(data, fallback = []) {
  if (!data) return fallback;
  if (typeof data === 'object') return data;
  try {
    return JSON.parse(data);
  } catch (e) {
    return fallback;
  }
}

function normalizeUnit(unit = '') {
  if (!unit) return '';
  return unit.toString().toLowerCase().trim();
}

function isAreaUnit(unit = '') {
  if (!unit) return true;
  const u = normalizeUnit(unit);
  return (
    u === 'sqft' ||
    u === 'sq.ft' ||
    u === 'sq.ft.' ||
    u === 'sqft.' ||
    u === 'sq mtr' ||
    u === 'sqmtr' ||
    u === 'sq.mtr' ||
    u === 'sq.mtr.' ||
    u === 'sqm' ||
    u === 'sq.m' ||
    u === 'sq.m.' ||
    u === 'sqin' ||
    u === 'sq.in' ||
    u === 'sq.in.'
  );
}

function isLinearUnit(unit = '') {
  const u = normalizeUnit(unit);
  return (
    u === 'mtr' ||
    u === 'meter' ||
    u === 'meters' ||
    u === 'm' ||
    u === 'r.mtr' ||
    u === 'rmtr' ||
    u === 'ft' ||
    u === 'feet' ||
    u === 'foot' ||
    u === 'rft' ||
    u === 'r.ft'
  );
}

function getDefaultDimUnit(unit = 'Sq.Ft') {
  const norm = normalizeUnit(unit);
  if (norm === 'sq.mtr' || norm === 'mtr' || norm === 'meter' || norm === 'sqm') return 'm';
  if (norm === 'ft' || norm === 'feet' || norm === 'rft') return 'ft';
  return 'in';
}

function calculateQuantity(wInput, hInput, unit, fallbackQty, dimUnit) {
  const w = parseFloat(wInput) || 0;
  const h = parseFloat(hInput) || 0;
  const u = normalizeUnit(unit);
  const d = dimUnit || getDefaultDimUnit(unit);

  if (w <= 0 && h <= 0) {
    const f = parseFloat(fallbackQty);
    return isNaN(f) ? 0 : f;
  }

  // Sq.Ft
  if (u === 'sqft' || u === 'sq.ft' || u === 'sq.ft.' || u === 'sqft.' || u === 'sq ft' || u === 'sft') {
    if (w > 0 && h > 0) {
      if (d === 'in') return Number(((w * h) / 144).toFixed(2));
      if (d === 'ft') return Number((w * h).toFixed(2));
      if (d === 'm') return Number(((w * h) * 10.7639104).toFixed(2));
      if (d === 'mm') return Number(((w * h) / 92903.04).toFixed(2));
      if (d === 'cm') return Number(((w * h) / 929.0304).toFixed(2));
    }
    const len = w > 0 ? w : h;
    return Number(len.toFixed(2));
  }

  // Sq.Mtr
  if (u === 'sq.mtr' || u === 'sqmtr' || u === 'sq mtr' || u === 'sq.mtr.' || u === 'sqm' || u === 'sq.m' || u === 'sq.m.') {
    if (w > 0 && h > 0) {
      if (d === 'm') return Number((w * h).toFixed(3));
      if (d === 'in') return Number(((w * h) / 1550.0031).toFixed(3));
      if (d === 'ft') return Number(((w * h) / 10.7639104).toFixed(3));
      if (d === 'mm') return Number(((w * h) / 1000000).toFixed(3));
      if (d === 'cm') return Number(((w * h) / 10000).toFixed(3));
    }
    const len = w > 0 ? w : h;
    return Number(len.toFixed(3));
  }

  // Sq.In
  if (u === 'sq in' || u === 'sqin' || u === 'sq.in' || u === 'sq.in.') {
    if (w > 0 && h > 0) {
      if (d === 'in') return Number((w * h).toFixed(2));
      if (d === 'ft') return Number(((w * h) * 144).toFixed(2));
      if (d === 'm') return Number(((w * h) * 1550.0031).toFixed(2));
    }
    const len = w > 0 ? w : h;
    return Number(len.toFixed(2));
  }

  // Linear Meters
  if (u === 'mtr' || u === 'meter' || u === 'meters' || u === 'm' || u === 'r.mtr' || u === 'rmtr') {
    const rawSum = (w > 0 && h > 0) ? (2 * (w + h)) : (w > 0 ? w : h);
    if (d === 'm') return Number(rawSum.toFixed(2));
    if (d === 'in') return Number((rawSum / 39.3700787).toFixed(2));
    if (d === 'ft') return Number((rawSum / 3.2808399).toFixed(2));
    if (d === 'mm') return Number((rawSum / 1000).toFixed(2));
    if (d === 'cm') return Number((rawSum / 100).toFixed(2));
  }

  // Linear Feet
  if (u === 'ft' || u === 'feet' || u === 'foot' || u === 'rft' || u === 'r.ft') {
    const rawSum = (w > 0 && h > 0) ? (2 * (w + h)) : (w > 0 ? w : h);
    if (d === 'ft') return Number(rawSum.toFixed(2));
    if (d === 'in') return Number((rawSum / 12).toFixed(2));
    if (d === 'm') return Number((rawSum * 3.2808399).toFixed(2));
    if (d === 'mm') return Number((rawSum / 304.8).toFixed(2));
    if (d === 'cm') return Number((rawSum / 30.48).toFixed(2));
  }

  const f = parseFloat(fallbackQty);
  return isNaN(f) ? 0 : f;
}

function isWireLetterWidthItem(name = '') {
  if (!name) return false;
  const lower = name.toString().toLowerCase().trim();
  return (
    lower.includes('wire - letter width') ||
    lower.includes('wire-letter width') ||
    (lower.includes('wire') && lower.includes('letter') && lower.includes('7.5'))
  );
}

function calculateWireMeters(valInInches) {
  const val = parseFloat(valInInches) || 0;
  if (val <= 0) return 0;
  // equation : Math.ceil((((value * 7.5)/12)/3.281)*1.5)
  return Math.ceil((((val * 7.5) / 12) / 3.281) * 1.5);
}

function isSiliconCurveLengthItem(name = '') {
  if (!name || typeof name !== 'string') return false;
  const n = name.toLowerCase().trim();
  return (n.includes('silicon') || n.includes('silicone')) && (n.includes('curve') || n.includes('12 m') || n.includes('12m'));
}

function calculateSiliconQty(curveLengthMeters) {
  const val = parseFloat(curveLengthMeters) || 0;
  if (val <= 0) return 0;
  return Math.ceil(val / 12);
}

function sanitizeMaterialItem(m) {
  if (!m) return m;

  // Wire Letter Width Automation
  if (isWireLetterWidthItem(m.name)) {
    let rate = parseFloat(m.rate) || 0;
    const inchVal = (m.letter_width_in !== undefined && m.letter_width_in !== '' && m.letter_width_in !== null)
      ? m.letter_width_in
      : (m.width !== undefined && m.width !== '' && m.width !== null ? m.width : '');
    const rawVal = inchVal === '' ? 0 : (parseFloat(inchVal) || 0);
    const calcMtrs = rawVal > 0 
      ? calculateWireMeters(rawVal) 
      : ((m.sqft !== undefined && m.sqft !== null && m.sqft !== '') ? (parseFloat(m.sqft) || 0) : 0);

    return {
      ...m,
      letter_width_in: inchVal,
      width: inchVal,
      height: '',
      unit: 'MTR',
      dim_unit: 'in',
      sqft: calcMtrs,
      total: Number((calcMtrs * rate).toFixed(2))
    };
  }

  // Silicon Curve Length Automation
  if (isSiliconCurveLengthItem(m.name)) {
    let rate = parseFloat(m.rate) || 0;
    const curveVal = (m.curve_length !== undefined && m.curve_length !== '' && m.curve_length !== null)
      ? m.curve_length
      : (m.width !== undefined && m.width !== '' && m.width !== null ? m.width : '');
    const rawVal = curveVal === '' ? 0 : (parseFloat(curveVal) || 0);
    const calcQty = rawVal > 0 
      ? calculateSiliconQty(rawVal) 
      : ((m.sqft !== undefined && m.sqft !== null && m.sqft !== '') ? (parseFloat(m.sqft) || 0) : 0);

    return {
      ...m,
      curve_length: curveVal,
      width: curveVal,
      height: '',
      unit: 'NOS',
      dim_unit: 'm',
      sqft: calcQty,
      total: Number((calcQty * rate).toFixed(2))
    };
  }

  const dimApplicable = isAreaUnit(m.unit) || isLinearUnit(m.unit);
  let rate = parseFloat(m.rate) || 0;

  if (!dimApplicable) {
    // Non-dimension unit (nos, PCS, Ltr, Kg, etc.): Clear W & H
    const qty = (m.sqft !== undefined && m.sqft !== null && m.sqft !== '') ? (parseFloat(m.sqft) || 0) : 0;
    let cleanDesc = m.description || '';
    if (cleanDesc.trim().match(/^\d+['"]?\s*[\*xX]\s*\d+['"]?$/)) {
      cleanDesc = '';
    }
    return {
      ...m,
      description: cleanDesc,
      width: '',
      height: '',
      dim_unit: '',
      sqft: qty,
      total: Number((qty * rate).toFixed(2))
    };
  } else {
    let w = parseFloat(m.width) || '';
    let h = parseFloat(m.height) || '';
    const dimUnit = m.dim_unit || getDefaultDimUnit(m.unit);
    if (w > 0 || h > 0) {
      const calculatedQty = calculateQuantity(w, h, m.unit, m.sqft, dimUnit);
      return {
        ...m,
        width: w,
        height: h,
        dim_unit: dimUnit,
        sqft: calculatedQty,
        total: Number((calculatedQty * rate).toFixed(2))
      };
    }
    const sqft = (m.sqft !== undefined && m.sqft !== null && m.sqft !== '') ? (parseFloat(m.sqft) || 0) : 0;
    return {
      ...m,
      width: w,
      height: h,
      dim_unit: dimUnit,
      sqft: sqft,
      total: Number((sqft * rate).toFixed(2))
    };
  }
}

// 1. GET ALL PRESETS
router.get('/', (req, res) => {
  db.all("SELECT * FROM presets ORDER BY CAST(id AS INTEGER) ASC", [], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }

    const formatted = (rows || []).map(r => {
      const matItems = safeJsonParse(r.material_items, []);
      return {
        ...r,
        material_items: matItems.map(sanitizeMaterialItem),
        frame_items: safeJsonParse(r.frame_items, []),
        labour_items: safeJsonParse(r.labour_items, [])
      };
    });

    res.json(formatted);
  });
});

// 1b. GET PRESET PRODUCTION COST ANALYTICS (Historical Quotes + Template Baseline)
router.get('/production-costs', (req, res) => {
  getPresetProductionCosts((err, stats) => {
    if (err) {
      console.error('Failed to calculate preset production costs:', err);
      return res.status(500).json({ error: err.message });
    }
    res.json(stats);
  });
});

// 2. CREATE NEW PRESET (WITH OPTIONAL EDITABLE ID)
router.post('/', (req, res) => {
  const { id: customIdRaw, title, category, description, material_items, frame_items, labour_items } = req.body;

  if (!title || !title.trim()) {
    return res.status(400).json({ error: 'Preset title is required.' });
  }

  const sanitizedMats = (material_items || []).map(sanitizeMaterialItem);
  const matJson = JSON.stringify(sanitizedMats);
  const frameJson = JSON.stringify(frame_items || []);
  const labourJson = JSON.stringify(labour_items || []);
  const customId = customIdRaw !== undefined && customIdRaw !== '' && !isNaN(parseInt(customIdRaw)) ? parseInt(customIdRaw) : null;

  if (customId !== null) {
    db.get('SELECT id FROM presets WHERE id = ?', [customId], (checkErr, existingRow) => {
      if (checkErr) return res.status(500).json({ error: checkErr.message });
      if (existingRow) {
        return res.status(400).json({ error: `Preset ID #${customId} is already in use. Please choose a different ID.` });
      }

      const query = `
        INSERT INTO presets (id, title, category, description, material_items, frame_items, labour_items)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `;

      db.run(query, [customId, title.trim(), category || 'General', description || '', matJson, frameJson, labourJson], function(err) {
        if (err) return res.status(500).json({ error: err.message });

        res.json({
          id: customId,
          title: title.trim(),
          category: category || 'General',
          description: description || '',
          material_items: safeJsonParse(matJson),
          frame_items: safeJsonParse(frameJson),
          labour_items: safeJsonParse(labourJson)
        });
      });
    });
  } else {
    const query = `
      INSERT INTO presets (title, category, description, material_items, frame_items, labour_items)
      VALUES (?, ?, ?, ?, ?, ?)
    `;

    db.run(query, [title.trim(), category || 'General', description || '', matJson, frameJson, labourJson], function(err) {
      if (err) return res.status(500).json({ error: err.message });

      res.json({
        id: this.lastID,
        title: title.trim(),
        category: category || 'General',
        description: description || '',
        material_items: safeJsonParse(matJson),
        frame_items: safeJsonParse(frameJson),
        labour_items: safeJsonParse(labourJson)
      });
    });
  }
});

// 3. UPDATE EXISTING PRESET (WITH EDITABLE ID)
router.put('/:id', (req, res) => {
  const oldId = parseInt(req.params.id);
  const { id: newIdRaw, title, category, description, material_items, frame_items, labour_items } = req.body;
  const newId = newIdRaw !== undefined && newIdRaw !== '' && !isNaN(parseInt(newIdRaw)) ? parseInt(newIdRaw) : oldId;

  db.get(`SELECT * FROM presets WHERE id = ?`, [oldId], (err, existing) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!existing) return res.status(404).json({ error: 'Preset not found.' });

    const performUpdate = () => {
      const updatedTitle = title !== undefined ? title.trim() : existing.title;
      const updatedCategory = category !== undefined ? category : existing.category;
      const updatedDescription = description !== undefined ? description : existing.description;
      const sanitizedMats = material_items !== undefined ? (material_items || []).map(sanitizeMaterialItem) : null;
      const matJson = sanitizedMats !== null ? JSON.stringify(sanitizedMats) : existing.material_items;
      const frameJson = frame_items !== undefined ? JSON.stringify(frame_items) : existing.frame_items;
      const labourJson = labour_items !== undefined ? JSON.stringify(labour_items) : existing.labour_items;

      const query = `
        UPDATE presets
        SET id = ?, title = ?, category = ?, description = ?, material_items = ?, frame_items = ?, labour_items = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `;

      db.run(query, [newId, updatedTitle, updatedCategory, updatedDescription, matJson, frameJson, labourJson, oldId], function(updateErr) {
        if (updateErr) return res.status(500).json({ error: updateErr.message });

        res.json({
          id: newId,
          title: updatedTitle,
          category: updatedCategory,
          description: updatedDescription,
          material_items: safeJsonParse(matJson),
          frame_items: safeJsonParse(frameJson),
          labour_items: safeJsonParse(labourJson)
        });
      });
    };

    if (newId !== oldId) {
      db.get('SELECT id FROM presets WHERE id = ?', [newId], (checkErr, conflict) => {
        if (checkErr) return res.status(500).json({ error: checkErr.message });
        if (conflict) {
          return res.status(400).json({ error: `Preset ID #${newId} is already in use by another preset. Please choose a different ID.` });
        }
        performUpdate();
      });
    } else {
      performUpdate();
    }
  });
});

// 4. RESEQUENCE PRESET IDS SEQUENTIALLY (1, 2, 3...)
router.post('/resequence', (req, res) => {
  db.all("SELECT * FROM presets ORDER BY CAST(id AS INTEGER) ASC", [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!rows || rows.length === 0) return res.json({ message: 'No presets to resequence.' });

    db.serialize(() => {
      // Step 1: Temporarily shift IDs to avoid collision during renumbering
      db.run("BEGIN TRANSACTION");
      const tempStmt = db.prepare("UPDATE presets SET id = id + 1000000 WHERE id = ?");
      rows.forEach(r => tempStmt.run(r.id));
      tempStmt.finalize();

      // Step 2: Sequentially assign IDs starting from 1
      const finalStmt = db.prepare("UPDATE presets SET id = ? WHERE id = ?");
      rows.forEach((r, idx) => {
        const tempId = r.id + 1000000;
        const newId = idx + 1;
        finalStmt.run(newId, tempId);
      });
      finalStmt.finalize();

      db.run("COMMIT", (commitErr) => {
        if (commitErr) return res.status(500).json({ error: commitErr.message });
        res.json({ message: `Successfully renumbered ${rows.length} presets sequentially (1 to ${rows.length}).` });
      });
    });
  });
});

// 5. DELETE PRESET
router.delete('/:id', (req, res) => {
  const { id } = req.params;
  db.run(`DELETE FROM presets WHERE id = ?`, [id], function(err) {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json({ success: true, message: `Preset ${id} deleted successfully.` });
  });
});

// 6. EXCEL TEMPLATE DOWNLOAD
router.get('/template-excel', async (req, res) => {
  try {
    const buffer = await generatePresetExcelTemplate();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="presets_catalog_template.xlsx"');
    res.send(buffer);
  } catch (err) {
    console.error('Failed to generate preset Excel template:', err);
    res.status(500).json({ error: 'Failed to generate Excel template: ' + err.message });
  }
});

// 7. EXCEL IMPORT (PREVIEW & COMMIT)
router.post('/import-excel', upload.single('file'), async (req, res) => {
  try {
    let presetsToProcess = [];

    if (req.file && req.file.buffer) {
      presetsToProcess = await parsePresetWorkbook(req.file.buffer);
    } else if (req.body.presetsData) {
      presetsToProcess = safeJsonParse(req.body.presetsData, []);
    } else {
      return res.status(400).json({ error: 'No Excel file or presets data provided.' });
    }

    if (!Array.isArray(presetsToProcess) || presetsToProcess.length === 0) {
      return res.status(400).json({ error: 'No valid presets found in the uploaded file.' });
    }

    const mode = (req.body.mode || 'preview').toLowerCase();
    const updateExisting = req.body.updateExisting !== 'false' && req.body.updateExisting !== false;

    // Fetch existing presets to match
    db.all("SELECT id, title, category, description, material_items, labour_items FROM presets", [], async (err, existingRows) => {
      if (err) return res.status(500).json({ error: err.message });

      const existingByTitle = new Map();
      const existingById = new Map();
      let maxId = 0;

      (existingRows || []).forEach(r => {
        const numId = parseInt(r.id, 10);
        if (!isNaN(numId) && numId > maxId) maxId = numId;
        existingById.set(numId, r);
        const normTitle = (r.title || '').trim().toLowerCase();
        if (normTitle) existingByTitle.set(normTitle, r);
      });

      // Prepare preview comparison (ensure no DB ID is matched more than once)
      const matchedDbIds = new Set();
      const previewList = presetsToProcess.map(p => {
        const normTitle = (p.title || '').trim().toLowerCase();
        const numId = (p.id !== undefined && p.id !== null && !isNaN(parseInt(p.id, 10))) ? parseInt(p.id, 10) : null;
        let matched = null;

        // Priority 1: Exact match on both ID and Title
        if (numId !== null && existingById.has(numId)) {
          const cand = existingById.get(numId);
          if ((cand.title || '').trim().toLowerCase() === normTitle && !matchedDbIds.has(cand.id)) {
            matched = cand;
          }
        }

        // Priority 2: Match by Title in existing DB
        if (!matched && existingByTitle.has(normTitle)) {
          const cand = existingByTitle.get(normTitle);
          if (!matchedDbIds.has(cand.id)) {
            matched = cand;
          }
        }

        // Priority 3: Match by ID only if candidate is available and has no title conflict with other rows
        if (!matched && numId !== null && existingById.has(numId)) {
          const cand = existingById.get(numId);
          const candNormTitle = (cand.title || '').trim().toLowerCase();
          const titleClaimedElsewhere = presetsToProcess.some(other => (other.title || '').trim().toLowerCase() === candNormTitle);
          if (!matchedDbIds.has(cand.id) && !titleClaimedElsewhere) {
            matched = cand;
          }
        }

        if (matched) {
          matchedDbIds.add(matched.id);
        }

        const existingDesc = matched ? (matched.description || '') : '';
        const incomingDesc = (p.description && p.description.trim()) || '';
        const finalDesc = incomingDesc || existingDesc || generateSpecificationFromTitle(p.title);
        const targetId = numId !== null ? numId : (matched ? matched.id : null);

        return {
          id: targetId,
          title: p.title,
          category: p.category || (matched ? matched.category : 'Signage (BS)'),
          description: finalDesc,
          material_count: (p.material_items || []).length,
          labour_count: (p.labour_items || []).length,
          material_items: p.material_items || [],
          frame_items: p.frame_items || [],
          labour_items: p.labour_items || [],
          action: matched ? 'update' : 'create',
          matched_preset_id: matched ? matched.id : null,
          matched_preset_title: matched ? matched.title : null
        };
      });

      if (mode === 'preview') {
        return res.json({
          mode: 'preview',
          total_found: previewList.length,
          updates_count: previewList.filter(p => p.action === 'update').length,
          creates_count: previewList.filter(p => p.action === 'create').length,
          presets: previewList
        });
      }

      // COMMIT MODE
      db.serialize(() => {
        db.run("BEGIN TRANSACTION");
        let updatedCount = 0;
        let createdCount = 0;
        let currentNextId = maxId + 1;

        const upsertStmt = db.prepare(`
          INSERT INTO presets (id, title, category, description, material_items, frame_items, labour_items)
          VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            title = excluded.title,
            category = excluded.category,
            description = excluded.description,
            material_items = excluded.material_items,
            frame_items = excluded.frame_items,
            labour_items = excluded.labour_items,
            updated_at = CURRENT_TIMESTAMP
        `);

        for (const item of previewList) {
          const matJson = JSON.stringify(item.material_items || []);
          const frameJson = JSON.stringify(item.frame_items || []);
          const labourJson = JSON.stringify(item.labour_items || []);
          const targetId = (item.id !== null && item.id !== undefined) ? item.id : currentNextId++;

          upsertStmt.run(targetId, item.title, item.category, item.description, matJson, frameJson, labourJson);
          if (item.action === 'update') {
            updatedCount++;
          } else {
            createdCount++;
          }
        }

        upsertStmt.finalize();

        db.run("COMMIT", (commitErr) => {
          if (commitErr) return res.status(500).json({ error: commitErr.message });
          res.json({
            success: true,
            message: `Excel import complete. Updated ${updatedCount} preset(s) and created ${createdCount} new preset(s).`,
            updatedCount,
            createdCount,
            totalImported: updatedCount + createdCount
          });
        });
      });
    });
  } catch (err) {
    console.error('Failed to import Excel presets:', err);
    res.status(500).json({ error: 'Excel import failed: ' + err.message });
  }
});

module.exports = router;
