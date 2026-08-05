const express = require('express');
const router = express.Router();
const db = require('../db');

// Helper to derive department from designation
function getDepartmentForDesignation(designation) {
  if (['Signage Designer', 'Interior & Exterior Designer'].includes(designation)) {
    return 'Designers';
  }
  if (['Material Cost Manager', 'Material Sourcing Manager'].includes(designation)) {
    return 'Cost Managers';
  }
  if (['Front Office Manager'].includes(designation)) {
    return 'Front Office';
  }
  return 'General Staff';
}

// Get list of all registered employees for quick dropdown selection
router.get('/employees', (req, res) => {
  db.all("SELECT id, name, designation, department FROM users ORDER BY name ASC", [], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json(rows);
  });
});

// Register new employee profile
router.post('/register', (req, res) => {
  const { name, designation, password } = req.body;

  if (!name || !designation || !password) {
    return res.status(400).json({ error: 'Name, Designation, and Password are required.' });
  }

  const department = getDepartmentForDesignation(designation);

  const query = `INSERT INTO users (name, designation, department, password) VALUES (?, ?, ?, ?)`;
  db.run(query, [name.trim(), designation, department, password], function(err) {
    if (err) {
      if (err.message.includes('UNIQUE constraint failed')) {
        return res.status(400).json({ error: 'An employee account with this name already exists.' });
      }
      return res.status(500).json({ error: err.message });
    }

    const userObj = {
      id: this.lastID,
      name: name.trim(),
      designation,
      department
    };
    res.json({ message: 'Employee registered successfully.', user: userObj });
  });
});

// Employee Login using Name & Password
router.post('/login', (req, res) => {
  const { name, password } = req.body;

  if (!name || !password) {
    return res.status(400).json({ error: 'Please select an employee and enter your password.' });
  }

  db.get("SELECT id, name, designation, department, password FROM users WHERE name = ?", [name], (err, row) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    if (!row) {
      return res.status(404).json({ error: 'Employee profile not found.' });
    }

    if (row.password !== password) {
      return res.status(401).json({ error: 'Incorrect password for selected employee.' });
    }

    const userObj = {
      id: row.id,
      name: row.name,
      designation: row.designation,
      department: row.department
    };
    res.json({ message: 'Login successful.', user: userObj });
  });
});

module.exports = router;
