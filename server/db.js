const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

const dbPath = path.join(__dirname, 'interext_quotations.db');
const db = new sqlite3.Database(dbPath);

const defaultMaterials = [
  { name: '2 mm led special 040', unit: 'SQFT', default_rate: 125, category: 'Lettering' },
  { name: '3 mm acp tray', unit: 'SQFT', default_rate: 90, category: 'Panel' },
  { name: '60 mm trim cap white', unit: 'Meter', default_rate: 80, category: 'Hardware' },
  { name: 'led strip white', unit: 'Meter', default_rate: 70, category: 'Illumination' },
  { name: 'Power supply W (800W)', unit: 'PCS', default_rate: 1900, category: 'Electrical' },
  { name: 'Sticker work dark blue', unit: 'SQFT', default_rate: 50, category: 'Graphics' },
  { name: 'Paper drawing template', unit: 'SQFT', default_rate: 10, category: 'Graphics' },
  { name: 'Industrial Copper Wire', unit: 'RFT', default_rate: 30, category: 'Electrical' },
  { name: 'Silicon Sealant', unit: 'Tube', default_rate: 220, category: 'Consumables' },
  { name: 'Structural Gum', unit: 'Bottle', default_rate: 700, category: 'Consumables' },
  { name: 'ACP base ER 130 solid gray', unit: 'SQFT', default_rate: 125, category: 'Structure' },
  { name: '1.25" sq pipe (Steel Frame)', unit: 'Meter', default_rate: 110, category: 'Structure' },
  { name: '3" leg pipe support', unit: 'Meter', default_rate: 110, category: 'Structure' },
  { name: 'Welding Charges', unit: 'JOB', default_rate: 2100, category: 'Processing' },
  { name: 'Concreting & Civil Prep', unit: 'JOB', default_rate: 1500, category: 'Processing' },
  { name: 'Acrylic Sheet 3mm', unit: 'SQFT', default_rate: 120, category: 'Substrate' },
  { name: 'Acrylic Sheet 5mm', unit: 'SQFT', default_rate: 185, category: 'Substrate' },
  { name: 'CNC Router Cutting Time', unit: 'SQFT', default_rate: 15, category: 'Processing' },
  { name: 'Channel Letter Metal Bending', unit: 'RFT', default_rate: 10, category: 'Processing' }
];

const defaultUsers = [
  { name: 'Abhishek', designation: 'Signage Designer', department: 'Designers', password: '123' },
  { name: 'Anish', designation: 'Interior & Exterior Designer', department: 'Designers', password: '123' },
  { name: 'Rahul Verma', designation: 'Material Cost Manager', department: 'Cost Managers', password: '123' },
  { name: 'Sunita Sharma', designation: 'Material Sourcing Manager', department: 'Cost Managers', password: '123' },
  { name: 'Priya Nair', designation: 'Front Office Manager', department: 'Front Office', password: '123' }
];

db.serialize(() => {
  // Create Users Table
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      designation TEXT NOT NULL,
      department TEXT NOT NULL,
      password TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Seed default staff accounts
  db.get("SELECT COUNT(*) AS count FROM users", (err, row) => {
    if (err) return;
    if (row && row.count === 0) {
      const stmt = db.prepare("INSERT INTO users (name, designation, department, password) VALUES (?, ?, ?, ?)");
      defaultUsers.forEach(u => {
        stmt.run(u.name, u.designation, u.department, u.password);
      });
      stmt.finalize();
      console.log("Seeded default employee accounts into database.");
    }
  });

  // Create Materials Master Table
  db.run(`
    CREATE TABLE IF NOT EXISTS materials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      unit TEXT NOT NULL,
      default_rate REAL NOT NULL,
      category TEXT DEFAULT 'General',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Seed default materials if empty
  db.get("SELECT COUNT(*) AS count FROM materials", (err, row) => {
    if (err) return;
    if (row && row.count === 0) {
      const stmt = db.prepare("INSERT INTO materials (name, unit, default_rate, category) VALUES (?, ?, ?, ?)");
      defaultMaterials.forEach(m => {
        stmt.run(m.name, m.unit, m.default_rate, m.category);
      });
      stmt.finalize();
      console.log("Seeded default materials catalog into database.");
    }
  });

  // Create Quotations Table
  db.run(`
    CREATE TABLE IF NOT EXISTS quotations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      quote_id TEXT UNIQUE NOT NULL,
      project_name TEXT NOT NULL,
      client_name TEXT NOT NULL,
      contact_number TEXT,
      place TEXT,
      site_address TEXT,
      quote_date TEXT,
      designer_name TEXT,
      estimator_name TEXT,
      mockup_image TEXT,
      images TEXT,
      material_items TEXT NOT NULL,
      material_total REAL DEFAULT 0,
      expenses TEXT NOT NULL,
      expenses_total REAL DEFAULT 0,
      subtotal REAL DEFAULT 0,
      profit_percent REAL DEFAULT 40,
      profit_amount REAL DEFAULT 0,
      pre_tax_total REAL DEFAULT 0,
      tax_percent REAL DEFAULT 18,
      tax_amount REAL DEFAULT 0,
      frame_items TEXT,
      frame_total REAL DEFAULT 0,
      grand_total REAL DEFAULT 0,
      rounded_total REAL DEFAULT 0,
      terms_conditions TEXT,
      status TEXT DEFAULT 'Draft',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `, () => {
    // Migration helper: Ensure missing columns exist in existing SQLite database tables
    db.all("PRAGMA table_info(quotations)", (err, columns) => {
      if (err || !columns) return;
      const colNames = columns.map(c => c.name);

      const requiredColumns = [
        { name: 'contact_number', type: 'TEXT' },
        { name: 'place', type: 'TEXT' },
        { name: 'estimator_name', type: 'TEXT' },
        { name: 'images', type: 'TEXT' },
        { name: 'frame_items', type: 'TEXT' },
        { name: 'frame_total', type: 'REAL DEFAULT 0' },
        { name: 'rounded_total', type: 'REAL DEFAULT 0' }
      ];

      requiredColumns.forEach(col => {
        if (!colNames.includes(col.name)) {
          db.run(`ALTER TABLE quotations ADD COLUMN ${col.name} ${col.type}`, (alterErr) => {
            if (!alterErr) {
              console.log(`Migrated SQLite table: Added column '${col.name}'`);
            }
          });
        }
      });
    });
  });

  // Create App Settings Table
  db.run(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT
    )
  `);
});

module.exports = db;
