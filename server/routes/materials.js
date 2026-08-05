const express = require('express');
const router = express.Router();
const db = require('../db');

// Get all materials
router.get('/', (req, res) => {
  db.all("SELECT * FROM materials ORDER BY name ASC", [], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json(rows);
  });
});

// Add new material
router.post('/', (req, res) => {
  const { name, unit, default_rate, category } = req.body;
  if (!name || !unit || default_rate === undefined) {
    return res.status(400).json({ error: 'Name, unit, and default rate are required.' });
  }

  const query = `INSERT INTO materials (name, unit, default_rate, category) VALUES (?, ?, ?, ?)`;
  db.run(query, [name, unit, parseFloat(default_rate), category || 'General'], function(err) {
    if (err) {
      if (err.message.includes('UNIQUE constraint failed')) {
        return res.status(400).json({ error: 'Material with this name already exists.' });
      }
      return res.status(500).json({ error: err.message });
    }
    res.json({
      id: this.lastID,
      name,
      unit,
      default_rate: parseFloat(default_rate),
      category: category || 'General'
    });
  });
});

// Update material
router.put('/:id', (req, res) => {
  const { id } = req.params;
  const { name, unit, default_rate, category } = req.body;

  const query = `UPDATE materials SET name = ?, unit = ?, default_rate = ?, category = ? WHERE id = ?`;
  db.run(query, [name, unit, parseFloat(default_rate), category || 'General', id], function(err) {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    if (this.changes === 0) {
      return res.status(404).json({ error: 'Material not found.' });
    }
    res.json({ message: 'Material updated successfully.' });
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

module.exports = router;
