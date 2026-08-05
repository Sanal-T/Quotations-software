const express = require('express');
const router = express.Router();
const db = require('../db');

// Helper to generate next sequential Quote ID: QT-YYYY-MM-XXX
router.get('/next-id', (req, res) => {
  const dateObj = new Date();
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const prefix = `QT-${year}-${month}-`;

  db.all("SELECT quote_id FROM quotations WHERE quote_id LIKE ? ORDER BY id DESC LIMIT 1", [`${prefix}%`], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }

    let nextNumber = 1;
    if (rows && rows.length > 0) {
      const lastId = rows[0].quote_id;
      const parts = lastId.split('-');
      if (parts.length === 4) {
        const lastNum = parseInt(parts[3], 10);
        if (!isNaN(lastNum)) {
          nextNumber = lastNum + 1;
        }
      }
    }
    const nextQuoteId = `${prefix}${String(nextNumber).padStart(3, '0')}`;
    res.json({ nextQuoteId });
  });
});

// Get all quotations
router.get('/', (req, res) => {
  db.all("SELECT id, quote_id, project_name, client_name, contact_number, place, site_address, quote_date, designer_name, estimator_name, grand_total, rounded_total, status, created_at FROM quotations ORDER BY id DESC", [], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json(rows);
  });
});

// Get single quotation detail
router.get('/:id', (req, res) => {
  const { id } = req.params;
  db.get("SELECT * FROM quotations WHERE id = ? OR quote_id = ?", [id, id], (err, row) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    if (!row) {
      return res.status(404).json({ error: 'Quotation not found.' });
    }

    // Parse JSON stored fields
    try {
      row.material_items = JSON.parse(row.material_items || '[]');
      row.expenses = JSON.parse(row.expenses || '{}');
      row.images = JSON.parse(row.images || '{}');
      row.frame_items = JSON.parse(row.frame_items || '[]');
    } catch (e) {
      console.error("Error parsing JSON fields for quote:", e);
    }

    res.json(row);
  });
});

// Save or Update quotation
router.post('/', (req, res) => {
  const {
    quote_id,
    project_name,
    client_name,
    contact_number,
    place,
    site_address,
    quote_date,
    designer_name,
    estimator_name,
    mockup_image,
    images,
    material_items,
    material_total,
    expenses,
    expenses_total,
    subtotal,
    profit_percent,
    profit_amount,
    pre_tax_total,
    tax_percent,
    tax_amount,
    frame_items,
    frame_total,
    grand_total,
    rounded_total,
    terms_conditions,
    status
  } = req.body;

  if (!quote_id || !project_name || !client_name) {
    return res.status(400).json({ error: 'Quote ID, Project Name, and Client Name are required.' });
  }

  const matJson = JSON.stringify(material_items || []);
  const expJson = JSON.stringify(expenses || {});
  const imgJson = JSON.stringify(images || {
    signage: mockup_image || '',
    day_view: '',
    night_view: '',
    consumption: ''
  });
  const frameJson = JSON.stringify(frame_items || []);

  // Check if quote exists
  db.get("SELECT id FROM quotations WHERE quote_id = ?", [quote_id], (err, row) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }

    if (row) {
      // Update existing quote
      const updateQuery = `
        UPDATE quotations SET
          project_name = ?,
          client_name = ?,
          contact_number = ?,
          place = ?,
          site_address = ?,
          quote_date = ?,
          designer_name = ?,
          estimator_name = ?,
          mockup_image = ?,
          images = ?,
          material_items = ?,
          material_total = ?,
          expenses = ?,
          expenses_total = ?,
          subtotal = ?,
          profit_percent = ?,
          profit_amount = ?,
          pre_tax_total = ?,
          tax_percent = ?,
          tax_amount = ?,
          frame_items = ?,
          frame_total = ?,
          grand_total = ?,
          rounded_total = ?,
          terms_conditions = ?,
          status = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE quote_id = ?
      `;

      db.run(updateQuery, [
        project_name,
        client_name,
        contact_number || '',
        place || '',
        site_address || '',
        quote_date || new Date().toISOString().split('T')[0],
        designer_name || '',
        estimator_name || '',
        mockup_image || '',
        imgJson,
        matJson,
        material_total || 0,
        expJson,
        expenses_total || 0,
        subtotal || 0,
        profit_percent || 40,
        profit_amount || 0,
        pre_tax_total || 0,
        tax_percent || 18,
        tax_amount || 0,
        frameJson,
        frame_total || 0,
        grand_total || 0,
        rounded_total || 0,
        terms_conditions || '',
        status || 'Draft',
        quote_id
      ], function(uErr) {
        if (uErr) return res.status(500).json({ error: uErr.message });
        res.json({ message: 'Quotation updated successfully.', id: row.id, quote_id });
      });
    } else {
      // Insert new quote
      const insertQuery = `
        INSERT INTO quotations (
          quote_id, project_name, client_name, contact_number, place, site_address, quote_date,
          designer_name, estimator_name, mockup_image, images, material_items, material_total,
          expenses, expenses_total, subtotal, profit_percent, profit_amount,
          pre_tax_total, tax_percent, tax_amount, frame_items, frame_total, grand_total, rounded_total, terms_conditions, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;

      db.run(insertQuery, [
        quote_id,
        project_name,
        client_name,
        contact_number || '',
        place || '',
        site_address || '',
        quote_date || new Date().toISOString().split('T')[0],
        designer_name || '',
        estimator_name || '',
        mockup_image || '',
        imgJson,
        matJson,
        material_total || 0,
        expJson,
        expenses_total || 0,
        subtotal || 0,
        profit_percent || 40,
        profit_amount || 0,
        pre_tax_total || 0,
        tax_percent || 18,
        tax_amount || 0,
        frameJson,
        frame_total || 0,
        grand_total || 0,
        rounded_total || 0,
        terms_conditions || '',
        status || 'Draft'
      ], function(iErr) {
        if (iErr) return res.status(500).json({ error: iErr.message });
        res.json({ message: 'Quotation saved successfully.', id: this.lastID, quote_id });
      });
    }
  });
});

// Delete quotation
router.delete('/:id', (req, res) => {
  const { id } = req.params;
  db.run("DELETE FROM quotations WHERE id = ? OR quote_id = ?", [id, id], function(err) {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json({ message: 'Quotation deleted successfully.' });
  });
});

module.exports = router;
