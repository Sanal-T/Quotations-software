const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

const dbPath = path.join(__dirname, 'interext_quotations.db');
const db = new sqlite3.Database(dbPath);

const defaultMaterials = [];

const defaultUsers = [
  { name: 'Manoj P M', designation: 'Managing Director & System Head', department: 'Admin', password: '123' },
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
      phone TEXT,
      email TEXT,
      password TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `, () => {
    // Canonicalize Manoj P M: Managing Director & System Head
    db.run(`
      INSERT INTO users (name, designation, department, password)
      VALUES ('Manoj P M', 'Managing Director & System Head', 'Admin', '123')
      ON CONFLICT(name) DO UPDATE SET designation = 'Managing Director & System Head', department = 'Admin'
    `, () => {
      // Clean up any other duplicates of Manoj
      db.run("DELETE FROM users WHERE LOWER(name) IN ('manoj pm', 'manoj', 'manoj p.m', 'manoj p.m.', 'manoj p m') AND name != 'Manoj P M'", () => {});
      db.run("UPDATE users SET designation = 'Managing Director & System Head', department = 'Admin' WHERE name = 'Manoj P M'", () => {});
    });
  });

  // Ensure columns exist for upgraded databases
  db.run("ALTER TABLE users ADD COLUMN phone TEXT", () => {});
  db.run("ALTER TABLE users ADD COLUMN email TEXT", () => {});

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

  // Create Structure & Frame Materials Table
  db.run(`
    CREATE TABLE IF NOT EXISTS structure_materials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sl_no INTEGER,
      item TEXT NOT NULL,
      unit TEXT NOT NULL,
      kg REAL,
      rate REAL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Create Custom Materials Table (Direct & Preset Custom Materials)
  db.run(`
    CREATE TABLE IF NOT EXISTS custom_materials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      unit TEXT NOT NULL,
      rate REAL DEFAULT 0,
      category TEXT DEFAULT 'Custom / Preset',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Create Custom Dropdowns & Variant Groups Table
  db.run(`
    CREATE TABLE IF NOT EXISTS custom_dropdowns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      trigger_keywords TEXT NOT NULL,
      label TEXT DEFAULT 'Model:',
      target_section TEXT DEFAULT 'all',
      badge_color TEXT DEFAULT 'indigo',
      dropdown_mode TEXT DEFAULT 'single',
      tier1_label TEXT DEFAULT 'Group / Series:',
      tier2_label TEXT DEFAULT 'Model / Size:',
      target_material_category TEXT DEFAULT 'All Categories',
      options TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `, () => {
    // Add columns dynamically for existing databases
    db.run("ALTER TABLE custom_dropdowns ADD COLUMN dropdown_mode TEXT DEFAULT 'single'", () => {});
    db.run("ALTER TABLE custom_dropdowns ADD COLUMN tier1_label TEXT DEFAULT 'Group / Series:'", () => {});
    db.run("ALTER TABLE custom_dropdowns ADD COLUMN tier2_label TEXT DEFAULT 'Model / Size:'", () => {});
    db.run("ALTER TABLE custom_dropdowns ADD COLUMN target_material_category TEXT DEFAULT 'All Categories'", () => {});

    // Seed default custom dropdowns if empty
    db.get("SELECT COUNT(*) AS count FROM custom_dropdowns", (err, row) => {
      if (err) return;
      if (row && row.count === 0) {
        const defaultDropdowns = [
          {
            name: 'Power Supplies',
            trigger_keywords: 'power supply, impex, osram, smps, driver',
            label: 'Model:',
            target_section: 'all',
            badge_color: 'amber',
            options: JSON.stringify([
              { group: '1: 2 Year Warranty Impex', name: 'Impex Power Supply 100W 2 Year Warranty', specs: '100W - 2 Year Warranty', unit: 'nos', qty: 1, rate: 467 },
              { group: '1: 2 Year Warranty Impex', name: 'Impex Power Supply 150W 2 Year Warranty', specs: '150W - 2 Year Warranty', unit: 'nos', qty: 1, rate: 550 },
              { group: '1: 2 Year Warranty Impex', name: 'Impex Power Supply 200W 2 Year Warranty', specs: '200W - 2 Year Warranty', unit: 'nos', qty: 1, rate: 555 },
              { group: '1: 2 Year Warranty Impex', name: 'Impex Power Supply 300W 2 Year Warranty', specs: '300W - 2 Year Warranty', unit: 'nos', qty: 1, rate: 720 },
              { group: '1: 2 Year Warranty Impex', name: 'Impex Power Supply 400W 2 Year Warranty', specs: '400W - 2 Year Warranty', unit: 'nos', qty: 1, rate: 765 },
              { group: '1: 2 Year Warranty Impex', name: 'Impex Power Supply 500W 2 Year Warranty', specs: '500W - 2 Year Warranty', unit: 'nos', qty: 1, rate: 1105 },
              { group: '1: 2 Year Warranty Impex', name: 'Impex Power Supply 600W 2 Year Warranty', specs: '600W - 2 Year Warranty', unit: 'nos', qty: 1, rate: 1230 },
              { group: '1: 2 Year Warranty Impex', name: 'Impex Power Supply 700W 2 Year Warranty', specs: '700W - 2 Year Warranty', unit: 'nos', qty: 1, rate: 1620 },
              { group: '1: 2 Year Warranty Impex', name: 'Impex Power Supply 800W 2 Year Warranty', specs: '800W - 2 Year Warranty', unit: 'nos', qty: 1, rate: 1620 },
              { group: '2: 5 Year Warranty Osram', name: 'Osram Power Supply 60W 5 Year Warranty', specs: '60W - 5 Year Warranty', unit: 'nos', qty: 1, rate: 1960 },
              { group: '2: 5 Year Warranty Osram', name: 'Osram Power Supply 150W 5 Year Warranty', specs: '150W - 5 Year Warranty', unit: 'nos', qty: 1, rate: 2970 },
              { group: '2: 5 Year Warranty Osram', name: 'Osram Power Supply 400W 5 Year Warranty', specs: '400W - 5 Year Warranty', unit: 'nos', qty: 1, rate: 4920 }
            ])
          },
          {
            name: 'LED Strips',
            trigger_keywords: 'led strip, led strips, strip light, strip lights, led roll, led tape, led ribbon',
            label: 'Select:',
            target_section: 'all',
            badge_color: 'cyan',
            options: JSON.stringify([
              { group: 'LED Strip (Per Metre)', name: 'LED Strip White 14000 K - 9W', specs: 'Mtr', unit: 'Mtr', qty: 1, rate: 55 },
              { group: 'LED Strip (Per Metre)', name: 'LED Strip White 12000 K - 10.08 W', specs: 'Mtr', unit: 'Mtr', qty: 1, rate: 55 },
              { group: 'LED Strip (Per Metre)', name: 'LED Strip Warm 3200K - 5.48 W', specs: 'Mtr', unit: 'Mtr', qty: 1, rate: 55 },
              { group: 'LED Rolls (5 Mtr)', name: 'LED Strip White & Warm', specs: '5 mtr', unit: '5 mtr', qty: 1, rate: 237 },
              { group: 'LED Strip (Per Metre)', name: 'LED Strip Red 5.4W', specs: 'Mtr', unit: 'Mtr', qty: 1, rate: 64 },
              { group: 'LED Strip (Per Metre)', name: 'LED Strip Green 5.4 W', specs: 'Mtr', unit: 'Mtr', qty: 1, rate: 64 },
              { group: 'LED Strip (Per Metre)', name: 'LED Strip Blue 6.48 W', specs: 'Mtr', unit: 'Mtr', qty: 1, rate: 64 },
              { group: 'LED Strip (Per Metre)', name: 'LED Strip Yellow 6.48 W', specs: 'Mtr', unit: 'Mtr', qty: 1, rate: 64 }
            ])
          },
          {
            name: 'LED Modules',
            trigger_keywords: 'led module, led modules, injection module, 4 lens module, led with pcb, double side board, neon led, lens module',
            label: 'Select:',
            target_section: 'material',
            badge_color: 'emerald',
            options: JSON.stringify([
              { group: 'LED Modules (Standard)', name: 'LED Module 1.5 W', specs: '1.5 W', unit: 'NOS', qty: 1, rate: 11 },
              { group: 'LED Modules (Standard)', name: 'LED Module 1.8 W', specs: '1.8 W', unit: 'NOS', qty: 1, rate: 13 },
              { group: 'Neon & Specialty LED', name: 'Neon LED 10 W/Mtr', specs: '10 W/Mtr', unit: 'MTR', qty: 1, rate: 110 },
              { group: 'Neon & Specialty LED', name: 'LED Double Side Board 1mtr 18w', specs: '1mtr 18w', unit: 'NOS', qty: 1, rate: 275 },
              { group: 'Specialty Modules', name: '4 Lens module 1 SQFEET 1 6 INCH THICK 3W', specs: '3W (1 Sqft 16" Thick)', unit: 'NOS', qty: 1, rate: 38 },
              { group: 'Specialty Modules', name: 'LED with PCB 1 mtr DC S/S 12 modl 18W', specs: '18W (1mtr DC S/S 12 modl)', unit: 'NOS', qty: 1, rate: 55 }
            ])
          },
          {
            name: 'ACP',
            trigger_keywords: 'acp, acp sheet, archer, alstone, eurobond, acp er, wooden acp, mirror acp, burgandy, burgundy, acp cladding',
            label: 'Select ACP:',
            target_section: 'all',
            badge_color: 'amber',
            options: JSON.stringify([
              { group: 'Archer & Alstone', name: 'Archer 1111 3mm', specs: '3mm', unit: 'Sqft', qty: 1, rate: 72 },
              { group: 'Archer & Alstone', name: 'Alstone', specs: 'Standard', unit: 'sqft', qty: 1, rate: 90 },
              { group: 'Eurobond Standard', name: 'Eurobond Normal Colour 3mm', specs: '3mm Normal Colour', unit: 'Sqft', qty: 1, rate: 98 },
              { group: 'Eurobond Standard', name: 'Eurobond 4mm x 0.25mm', specs: '4mm x 0.25mm', unit: 'Sqft', qty: 1, rate: 102 },
              { group: 'Eurobond Standard', name: 'Eurobond 4mm x 0.5mm', specs: '4mm x 0.5mm', unit: 'Sqft', qty: 1, rate: 153 },
              { group: 'Eurobond Specialty & Wooden', name: 'Eurobond wooden acp 3mm', specs: '3mm Wooden', unit: 'Sqft', qty: 1, rate: 136 },
              { group: 'Eurobond Specialty & Wooden', name: 'Eurobond wooden acp 4mm', specs: '4mm Wooden', unit: 'Sqft', qty: 1, rate: 203 },
              { group: 'Eurobond Specialty & Wooden', name: 'Eurobond Mirror gold & silver 3mm', specs: '3mm Mirror Gold & Silver', unit: 'Sqft', qty: 1, rate: 170 },
              { group: 'ACP ER Series', name: 'Acp ER 1021', specs: 'ER 1021', unit: 'sqft', qty: 1, rate: 110 },
              { group: 'ACP ER Series', name: 'Acp ER 2035', specs: 'ER 2035', unit: 'sqft', qty: 1, rate: 125 },
              { group: 'Specialty ACP', name: 'VA 116 35M Burgundy', specs: 'VA 116 35M Burgundy', unit: 'Sqft', qty: 1, rate: 99 }
            ])
          },
          {
            name: 'Multiwood',
            trigger_keywords: 'multiwood, bestwood, thomson, eco plus, besrwood, multi wood',
            label: 'Select Multiwood:',
            target_section: 'structure',
            badge_color: 'amber',
            options: JSON.stringify([
              { group: 'Bestwood', name: '5mm Best wood', specs: '5mm', unit: 'NOS', qty: 1, rate: 1792 },
              { group: 'Bestwood', name: '8MM(bestwood)', specs: '8mm', unit: 'NOS', qty: 1, rate: 2470 },
              { group: 'Bestwood', name: '17 MM(besrwood)', specs: '17mm', unit: 'NOS', qty: 1, rate: 4216 },
              { group: 'Thomson', name: '5mm Thomson Eco Plus', specs: '5mm Eco Plus', unit: 'NOS', qty: 1, rate: 1441 }
            ])
          },
          {
            name: 'Squire Pipe',
            trigger_keywords: 'squire pipe, square pipe, ms pipe, ms square pipe, box pipe, pipe frame, squire',
            label: 'Select:',
            target_section: 'structure',
            badge_color: 'indigo',
            options: JSON.stringify([
              { group: 'Squire Pipe 1/2"', name: 'Squire Pipe 1/2" - 14 Gauge (5.5 KG)', specs: '14 Gauge (5.5 KG)', unit: 'Kg', qty: 5.5, rate: 0, kg: 5.5, gauge: '14 Gauge' },
              { group: 'Squire Pipe 1/2"', name: 'Squire Pipe 1/2" - 16 Gauge (4 KG)', specs: '16 Gauge (4 KG)', unit: 'Kg', qty: 4, rate: 0, kg: 4, gauge: '16 Gauge' },
              { group: 'Squire Pipe 1/2"', name: 'Squire Pipe 1/2" - 18 Gauge (3.2 KG)', specs: '18 Gauge (3.2 KG)', unit: 'Kg', qty: 3.2, rate: 0, kg: 3.2, gauge: '18 Gauge' },
              { group: 'Squire Pipe 3/4"', name: 'Squire Pipe 3/4" - 14 Gauge (7.2 KG)', specs: '14 Gauge (7.2 KG)', unit: 'Kg', qty: 7.2, rate: 0, kg: 7.2, gauge: '14 Gauge' },
              { group: 'Squire Pipe 3/4"', name: 'Squire Pipe 3/4" - 16 Gauge (5 KG)', specs: '16 Gauge (5 KG)', unit: 'Kg', qty: 5, rate: 0, kg: 5, gauge: '16 Gauge' },
              { group: 'Squire Pipe 3/4"', name: 'Squire Pipe 3/4" - 18 Gauge (4 KG)', specs: '18 Gauge (4 KG)', unit: 'Kg', qty: 4, rate: 0, kg: 4, gauge: '18 Gauge' },
              { group: 'Squire Pipe 1"', name: 'Squire Pipe 1" - 14 Gauge (7.2 KG)', specs: '14 Gauge (7.2 KG)', unit: 'Kg', qty: 7.2, rate: 0, kg: 7.2, gauge: '14 Gauge' },
              { group: 'Squire Pipe 1"', name: 'Squire Pipe 1" - 16 Gauge (6.3 KG)', specs: '16 Gauge (6.3 KG)', unit: 'Kg', qty: 6.3, rate: 0, kg: 6.3, gauge: '16 Gauge' },
              { group: 'Squire Pipe 1"', name: 'Squire Pipe 1" - 18 Gauge (5.5 KG)', specs: '18 Gauge (5.5 KG)', unit: 'Kg', qty: 5.5, rate: 0, kg: 5.5, gauge: '18 Gauge' },
              { group: 'Squire Pipe 1" x 1/2"', name: 'Squire Pipe 1" x 1/2" - 14 Gauge (6.8 KG)', specs: '14 Gauge (6.8 KG)', unit: 'Kg', qty: 6.8, rate: 0, kg: 6.8, gauge: '14 Gauge' },
              { group: 'Squire Pipe 1" x 1/2"', name: 'Squire Pipe 1" x 1/2" - 16 Gauge (5.4 KG)', specs: '16 Gauge (5.4 KG)', unit: 'Kg', qty: 5.4, rate: 0, kg: 5.4, gauge: '16 Gauge' },
              { group: 'Squire Pipe 1" x 1/2"', name: 'Squire Pipe 1" x 1/2" - 18 Gauge (4.3 KG)', specs: '18 Gauge (4.3 KG)', unit: 'Kg', qty: 4.3, rate: 0, kg: 4.3, gauge: '18 Gauge' },
              { group: 'Squire Pipe 1.1/4"', name: 'Squire Pipe 1.1/4" - 14 Gauge (9.7 KG)', specs: '14 Gauge (9.7 KG)', unit: 'Kg', qty: 9.7, rate: 0, kg: 9.7, gauge: '14 Gauge' },
              { group: 'Squire Pipe 1.1/4"', name: 'Squire Pipe 1.1/4" - 16 Gauge (7.4 KG)', specs: '16 Gauge (7.4 KG)', unit: 'Kg', qty: 7.4, rate: 0, kg: 7.4, gauge: '16 Gauge' },
              { group: 'Squire Pipe 1.1/4"', name: 'Squire Pipe 1.1/4" - 18 Gauge (6.6 KG)', specs: '18 Gauge (6.6 KG)', unit: 'Kg', qty: 6.6, rate: 0, kg: 6.6, gauge: '18 Gauge' },
              { group: 'Squire Pipe 1.5"', name: 'Squire Pipe 1.5" - 14 Gauge (12.2 KG)', specs: '14 Gauge (12.2 KG)', unit: 'Kg', qty: 12.2, rate: 0, kg: 12.2, gauge: '14 Gauge' },
              { group: 'Squire Pipe 1.5"', name: 'Squire Pipe 1.5" - 16 Gauge (9.6 KG)', specs: '16 Gauge (9.6 KG)', unit: 'Kg', qty: 9.6, rate: 0, kg: 9.6, gauge: '16 Gauge' },
              { group: 'Squire Pipe 1.5"', name: 'Squire Pipe 1.5" - 18 Gauge (8.4 KG)', specs: '18 Gauge (8.4 KG)', unit: 'Kg', qty: 8.4, rate: 0, kg: 8.4, gauge: '18 Gauge' },
              { group: 'Squire Pipe 1 x 1.5"', name: 'Squire Pipe 1 x 1.5" - 14 Gauge (10.7 KG)', specs: '14 Gauge (10.7 KG)', unit: 'Kg', qty: 10.7, rate: 0, kg: 10.7, gauge: '14 Gauge' },
              { group: 'Squire Pipe 1 x 1.5"', name: 'Squire Pipe 1 x 1.5" - 16 Gauge (7.4 KG)', specs: '16 Gauge (7.4 KG)', unit: 'Kg', qty: 7.4, rate: 0, kg: 7.4, gauge: '16 Gauge' },
              { group: 'Squire Pipe 1 x 1.5"', name: 'Squire Pipe 1 x 1.5" - 18 Gauge (6.6 KG)', specs: '18 Gauge (6.6 KG)', unit: 'Kg', qty: 6.6, rate: 0, kg: 6.6, gauge: '18 Gauge' },
              { group: 'Squire Pipe 2"', name: 'Squire Pipe 2" - 14 Gauge (16.5 KG)', specs: '14 Gauge (16.5 KG)', unit: 'Kg', qty: 16.5, rate: 0, kg: 16.5, gauge: '14 Gauge' },
              { group: 'Squire Pipe 2"', name: 'Squire Pipe 2" - 16 Gauge (12.8 KG)', specs: '16 Gauge (12.8 KG)', unit: 'Kg', qty: 12.8, rate: 0, kg: 12.8, gauge: '16 Gauge' },
              { group: 'Squire Pipe 2"', name: 'Squire Pipe 2" - 18 Gauge (11.4 KG)', specs: '18 Gauge (11.4 KG)', unit: 'Kg', qty: 11.4, rate: 0, kg: 11.4, gauge: '18 Gauge' },
              { group: 'Squire Pipe 1.5" x 3/4"', name: 'Squire Pipe 1.5" x 3/4" - 14 Gauge (10.7 KG)', specs: '14 Gauge (10.7 KG)', unit: 'Kg', qty: 10.7, rate: 0, kg: 10.7, gauge: '14 Gauge' },
              { group: 'Squire Pipe 1.5" x 3/4"', name: 'Squire Pipe 1.5" x 3/4" - 16 Gauge (7.4 KG)', specs: '16 Gauge (7.4 KG)', unit: 'Kg', qty: 7.4, rate: 0, kg: 7.4, gauge: '16 Gauge' },
              { group: 'Squire Pipe 1.5" x 3/4"', name: 'Squire Pipe 1.5" x 3/4" - 18 Gauge (6.6 KG)', specs: '18 Gauge (6.6 KG)', unit: 'Kg', qty: 6.6, rate: 0, kg: 6.6, gauge: '18 Gauge' },
              { group: 'Squire Pipe 2" x 1"', name: 'Squire Pipe 2" x 1" - 14 Gauge (15 KG)', specs: '14 Gauge (15 KG)', unit: 'Kg', qty: 15, rate: 0, kg: 15, gauge: '14 Gauge' },
              { group: 'Squire Pipe 2" x 1"', name: 'Squire Pipe 2" x 1" - 16 Gauge (9.6 KG)', specs: '16 Gauge (9.6 KG)', unit: 'Kg', qty: 9.6, rate: 0, kg: 9.6, gauge: '16 Gauge' },
              { group: 'Squire Pipe 2" x 1"', name: 'Squire Pipe 2" x 1" - 18 Gauge (8.4 KG)', specs: '18 Gauge (8.4 KG)', unit: 'Kg', qty: 8.4, rate: 0, kg: 8.4, gauge: '18 Gauge' },
              { group: 'Squire Pipe 2.5" X 1.5"', name: 'Squire Pipe 2.5" X 1.5" - 14 Gauge (18 KG)', specs: '14 Gauge (18 KG)', unit: 'Kg', qty: 18, rate: 0, kg: 18, gauge: '14 Gauge' },
              { group: 'Squire Pipe 2.5" X 1.5"', name: 'Squire Pipe 2.5" X 1.5" - 16 Gauge (13 KG)', specs: '16 Gauge (13 KG)', unit: 'Kg', qty: 13, rate: 0, kg: 13, gauge: '16 Gauge' },
              { group: 'Squire Pipe 2.5" X 1.5"', name: 'Squire Pipe 2.5" X 1.5" - 18 Gauge (11 KG)', specs: '18 Gauge (11 KG)', unit: 'Kg', qty: 11, rate: 0, kg: 11, gauge: '18 Gauge' },
              { group: 'Squire Pipe 3" X 1.5"', name: 'Squire Pipe 3" X 1.5" - 14 Gauge (19.3 KG)', specs: '14 Gauge (19.3 KG)', unit: 'Kg', qty: 19.3, rate: 0, kg: 19.3, gauge: '14 Gauge' },
              { group: 'Squire Pipe 3" X 1.5"', name: 'Squire Pipe 3" X 1.5" - 16 Gauge (15.4 KG)', specs: '16 Gauge (15.4 KG)', unit: 'Kg', qty: 15.4, rate: 0, kg: 15.4, gauge: '16 Gauge' },
              { group: 'Squire Pipe 3" X 1.5"', name: 'Squire Pipe 3" X 1.5" - 18 Gauge (13.2 KG)', specs: '18 Gauge (13.2 KG)', unit: 'Kg', qty: 13.2, rate: 0, kg: 13.2, gauge: '18 Gauge' },
              { group: 'Squire Pipe 4" x 2"', name: 'Squire Pipe 4" x 2" - 14 Gauge (24.8 KG)', specs: '14 Gauge (24.8 KG)', unit: 'Kg', qty: 24.8, rate: 0, kg: 24.8, gauge: '14 Gauge' },
              { group: 'Squire Pipe 4" x 2"', name: 'Squire Pipe 4" x 2" - 16 Gauge (19.7 KG)', specs: '16 Gauge (19.7 KG)', unit: 'Kg', qty: 19.7, rate: 0, kg: 19.7, gauge: '16 Gauge' },
              { group: 'Squire Pipe 4" x 2"', name: 'Squire Pipe 4" x 2" - 18 Gauge (16.2 KG)', specs: '18 Gauge (16.2 KG)', unit: 'Kg', qty: 16.2, rate: 0, kg: 16.2, gauge: '18 Gauge' },
              { group: 'Squire Pipe 4" x 1"', name: 'Squire Pipe 4" x 1" - 16 Gauge (15.4 KG)', specs: '16 Gauge (15.4 KG)', unit: 'Kg', qty: 15.4, rate: 0, kg: 15.4, gauge: '16 Gauge' },
              { group: 'Squire Pipe 3 X 1', name: 'Squire Pipe 3 X 1 - 14 Gauge (17.6 KG)', specs: '14 Gauge (17.6 KG)', unit: 'Kg', qty: 17.6, rate: 0, kg: 17.6, gauge: '14 Gauge' },
              { group: 'Squire Pipe 3 X 1', name: 'Squire Pipe 3 X 1 - 16 Gauge (13 KG)', specs: '16 Gauge (13 KG)', unit: 'Kg', qty: 13, rate: 0, kg: 13, gauge: '16 Gauge' },
              { group: 'Squire Pipe 3 X 1', name: 'Squire Pipe 3 X 1 - 18 Gauge (11 KG)', specs: '18 Gauge (11 KG)', unit: 'Kg', qty: 11, rate: 0, kg: 11, gauge: '18 Gauge' },
              { group: 'Squire Pipe 3"', name: 'Squire Pipe 3" - 14 Gauge (27 KG)', specs: '14 Gauge (27 KG)', unit: 'Kg', qty: 27, rate: 0, kg: 27, gauge: '14 Gauge' },
              { group: 'Squire Pipe 3"', name: 'Squire Pipe 3" - 16 Gauge (23.5 KG)', specs: '16 Gauge (23.5 KG)', unit: 'Kg', qty: 23.5, rate: 0, kg: 23.5, gauge: '16 Gauge' },
              { group: 'Squire Pipe 4 x 4 14 Gauge', name: 'Squire Pipe 4 x 4 14 Gauge - 14 Gauge (38 KG)', specs: '14 Gauge (38 KG)', unit: 'Kg', qty: 38, rate: 0, kg: 38, gauge: '14 Gauge' },
              { group: 'Squire pipe 1.5 x 1/2', name: 'Squire pipe 1.5 x 1/2 - 16 Gauge (5.8 KG)', specs: '16 Gauge (5.8 KG)', unit: 'Kg', qty: 5.8, rate: 0, kg: 5.8, gauge: '16 Gauge' },
              { group: 'Squire Pipe 6 X 1', name: 'Squire Pipe 6 X 1 - 16 Gauge (26 KG)', specs: '16 Gauge (26 KG)', unit: 'Kg', qty: 26, rate: 0, kg: 26, gauge: '16 Gauge' },
              { group: 'Squire Pipe 7 X 1', name: 'Squire Pipe 7 X 1 - 16 Gauge (30 KG)', specs: '16 Gauge (30 KG)', unit: 'Kg', qty: 30, rate: 0, kg: 30, gauge: '16 Gauge' },
              { group: 'Squire Pipe 8 X 1', name: 'Squire Pipe 8 X 1 - 16 Gauge (36 KG)', specs: '16 Gauge (36 KG)', unit: 'Kg', qty: 36, rate: 0, kg: 36, gauge: '16 Gauge' },
              { group: 'Squire Pipe 10 X 1', name: 'Squire Pipe 10 X 1 - 16 Gauge (43 KG)', specs: '16 Gauge (43 KG)', unit: 'Kg', qty: 43, rate: 0, kg: 43, gauge: '16 Gauge' },
              { group: 'Squire Pipe 6 X 3', name: 'Squire Pipe 6 X 3 - 16 Gauge (43 KG)', specs: '16 Gauge (43 KG)', unit: 'Kg', qty: 43, rate: 0, kg: 43, gauge: '16 Gauge' },
              { group: 'Squire Pipe 5 x 2.5', name: 'Squire Pipe 5 x 2.5 - 16 Gauge (34 KG)', specs: '16 Gauge (34 KG)', unit: 'Kg', qty: 34, rate: 0, kg: 34, gauge: '16 Gauge' },
              { group: 'Squire Pipe 2.5 x 1/2', name: 'Squire Pipe 2.5 x 1/2 - 16 Gauge (8 KG)', specs: '16 Gauge (8 KG)', unit: 'Kg', qty: 8, rate: 0, kg: 8, gauge: '16 Gauge' },
              { group: 'Squire Pipe 5/8', name: 'Squire Pipe 5/8 - 18 Gauge (3.2 KG)', specs: '18 Gauge (3.2 KG)', unit: 'Kg', qty: 3.2, rate: 0, kg: 3.2, gauge: '18 Gauge' }
            ])
          }
        ];

        const stmt = db.prepare("INSERT INTO custom_dropdowns (name, trigger_keywords, label, target_section, badge_color, options) VALUES (?, ?, ?, ?, ?, ?)");
        defaultDropdowns.forEach(d => {
          stmt.run(d.name, d.trigger_keywords, d.label, d.target_section, d.badge_color, d.options);
        });
        stmt.finalize();
        console.log("Seeded default custom dropdown templates into database.");
      }
    });
  });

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
      frame_images TEXT,
      frame_total REAL DEFAULT 0,
      grand_total REAL DEFAULT 0,
      rounded_total REAL DEFAULT 0,
      terms_conditions TEXT,
      status TEXT DEFAULT 'Designer Part',
      options TEXT,
      active_option_index INTEGER DEFAULT 0,
      approval_status TEXT DEFAULT 'pending',
      approved_by TEXT,
      approved_at DATETIME,
      approval_notes TEXT,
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
        { name: 'frame_images', type: 'TEXT' },
        { name: 'frame_total', type: 'REAL DEFAULT 0' },
        { name: 'rounded_total', type: 'REAL DEFAULT 0' },
        { name: 'category', type: "TEXT DEFAULT 'Signage (BS)'" },
        { name: 'category_ref_no', type: 'TEXT' },
        { name: 'specification', type: 'TEXT' },
        { name: 'work_description', type: 'TEXT' },
        { name: 'products', type: 'TEXT' },
        { name: 'is_locked', type: 'INTEGER DEFAULT 0' },
        { name: 'saved_to_vault', type: 'INTEGER DEFAULT 0' },
        { name: 'quote_version', type: 'INTEGER DEFAULT 0' },
        { name: 'quote_no', type: 'TEXT' },
        { name: 'locked_by', type: 'TEXT' },
        { name: 'locked_at', type: 'DATETIME' },
        { name: 'lock_reason', type: 'TEXT' },
        { name: 'quotation_line_items', type: 'TEXT' },
        { name: 'options', type: 'TEXT' },
        { name: 'active_option_index', type: 'INTEGER DEFAULT 0' },
        { name: 'approval_status', type: "TEXT DEFAULT 'pending'" },
        { name: 'approved_by', type: 'TEXT' },
        { name: 'approved_at', type: 'DATETIME' },
        { name: 'approval_notes', type: 'TEXT' },
        { name: 'ms_rate_mode', type: "TEXT DEFAULT 'separate'" }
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

      // Migrate legacy workflow statuses to updated naming
      db.run("UPDATE quotations SET status = 'Designer Part' WHERE status = 'Draft'");
      db.run("UPDATE quotations SET status = 'Estimator Part' WHERE status = 'Forwarded to Cost Manager'");
      db.run("UPDATE quotations SET status = 'FO/Coordinator Part' WHERE status = 'Forwarded to Front Office'");
    });
  });

  // Create Quotation Activity Logs & Audit Trail Table
  db.run(`
    CREATE TABLE IF NOT EXISTS quotation_activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      quote_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      user_designation TEXT,
      user_department TEXT,
      action_type TEXT NOT NULL,
      action_summary TEXT NOT NULL,
      details TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `, () => {
    db.run("CREATE INDEX IF NOT EXISTS idx_activity_quote_id ON quotation_activity_logs (quote_id)", () => {});
    
    // Migrate historical quotation activity logs and quotation lock status for Manoj P M
    db.run(`
      UPDATE quotation_activity_logs
      SET user_name = 'Manoj P M',
          user_designation = 'Managing Director & System Head',
          user_department = 'Admin'
      WHERE LOWER(REPLACE(REPLACE(user_name, ' ', ''), '.', '')) = 'manojpm'
         OR LOWER(user_name) LIKE '%manoj%'
    `, () => {});
    db.run("UPDATE quotations SET locked_by = 'Manoj P M' WHERE LOWER(locked_by) LIKE '%manoj%'", () => {});

    // Synchronize designations and departments for all existing activity logs from canonical users directory
    db.all("SELECT name, designation, department FROM users", [], (uErr, allUsers) => {
      if (!uErr && allUsers && allUsers.length > 0) {
        const clean = (s) => (s || '').toLowerCase().replace(/[\s\._\-]/g, '');
        db.all("SELECT id, user_name, user_designation, user_department FROM quotation_activity_logs", [], (lErr, logs) => {
          if (!lErr && logs && logs.length > 0) {
            logs.forEach(log => {
              const lClean = clean(log.user_name);
              const matched = allUsers.find(u => {
                const uClean = clean(u.name);
                return uClean === lClean || (lClean && uClean.includes(lClean)) || (lClean && lClean.includes(uClean));
              });
              if (matched) {
                const targetDes = matched.designation;
                const targetDept = matched.department;
                if (!log.user_designation || log.user_designation === 'Staff' || log.user_designation === '') {
                  db.run(
                    "UPDATE quotation_activity_logs SET user_name = ?, user_designation = ?, user_department = ? WHERE id = ?",
                    [matched.name, targetDes, targetDept, log.id]
                  );
                }
              }
            });
          }
        });
      }
    });
  });

  // Create App Settings Table
  db.run(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT
    )
  `);

  // Create Material Rate History Audit & Trend Table
  db.run(`
    CREATE TABLE IF NOT EXISTS material_rate_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      material_id INTEGER,
      material_name TEXT NOT NULL,
      old_rate REAL NOT NULL,
      new_rate REAL NOT NULL,
      rate_diff REAL NOT NULL,
      change_percent REAL NOT NULL,
      source TEXT DEFAULT 'Tally Cloud Auto-Sync',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Create Saved Quotations & Estimates Vault Table
  db.run(`
    CREATE TABLE IF NOT EXISTS saved_quotations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      quote_number TEXT NOT NULL UNIQUE,
      client_name TEXT,
      project_name TEXT,
      place TEXT,
      category TEXT DEFAULT 'Signage (BS)',
      grand_total REAL DEFAULT 0,
      rounded_total REAL DEFAULT 0,
      quote_data TEXT NOT NULL,
      status TEXT DEFAULT 'Saved',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Create Work & Product Presets Table
  db.run(`
    CREATE TABLE IF NOT EXISTS presets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT DEFAULT 'General',
      description TEXT,
      material_items TEXT NOT NULL,
      frame_items TEXT,
      labour_items TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `, () => {
    // Seed default presets if empty
    db.get("SELECT COUNT(*) AS count FROM presets", (err, row) => {
      if (err) return;
      if (row && row.count === 0) {
        const defaultPresets = [
          {
            title: "D/S Pole Board (4' x 2')",
            category: "Pole Boards",
            description: "D/S POLE BOARD SIZE : 4' x 2'\nLOGO size : 20\" x 20\"\nSIGNATURE letter size : 77\" x 20\"\nFOAM PVT LTD box size: 43.5\" X 6\"",
            material_items: JSON.stringify([
              { id: 1, name: "2 mm led special 040", description: "4' x 2'", width: 4, height: 2, sqft: 8, unit: "SQFT", rate: 125, total: 1000 },
              { id: 2, name: "Projection 60 mm trim cap white", description: "4' x 2'", width: 4, height: 2, sqft: 8, unit: "SQFT", rate: 45, total: 360 },
              { id: 3, name: "Led Tray 3mm ACP", description: "4' x 2'", width: 4, height: 2, sqft: 8, unit: "SQFT", rate: 110, total: 880 },
              { id: 4, name: "White Strip XSY", description: "LED Module", width: 1, height: 1, sqft: 10, unit: "PCS", rate: 35, total: 350 },
              { id: 5, name: "Power Supply Impex 1 year warranty", description: "Power Supply", width: 1, height: 1, sqft: 1, unit: "PCS", rate: 850, total: 850 }
            ]),
            frame_items: JSON.stringify([
              { id: 101, name: "MS Pipe 1.25\" x 16g square frame", description: "Substructure Frame", width: 4, height: 2, sqft: 8, unit: "SQFT", rate: 140, total: 1120 },
              { id: 102, name: "ACP base ER 130 solid gray", description: "Base Cladding", width: 4, height: 2, sqft: 8, unit: "SQFT", rate: 125, total: 1000 }
            ]),
            labour_items: JSON.stringify([
              { id: 201, name: "CNC Cutting & Routing", cost: 1500, hint: "Per job" },
              { id: 202, name: "Labour & Fabrication", cost: 2500, hint: "Per job" },
              { id: 203, name: "Erection & Site Installation", cost: 3500, hint: "Per job" }
            ])
          },
          {
            title: "3D Acrylic LED Letters (8' x 3')",
            category: "3D Signage",
            description: "3D ACRYLIC LED LETTER SIGNBOARD SIZE : 8' x 3'\nFront: 3mm Cast Acrylic with vinyl graphics\nReturns: 50mm Aluminum Channel Bending\nBacking: 3mm ACP sheet led mounting tray",
            material_items: JSON.stringify([
              { id: 1, name: "3mm Cast Acrylic Sheet", description: "8' x 3'", width: 8, height: 3, sqft: 24, unit: "SQFT", rate: 185, total: 4440 },
              { id: 2, name: "Aluminum Channel Bending Profile", description: "50mm Depth", width: 8, height: 3, sqft: 24, unit: "SQFT", rate: 95, total: 2280 },
              { id: 3, name: "Waterproof LED Modules (White)", description: "Injection Module", width: 1, height: 1, sqft: 45, unit: "PCS", rate: 38, total: 1710 },
              { id: 4, name: "12V 30A Waterproof Power Supply", description: "Power Unit", width: 1, height: 1, sqft: 2, unit: "PCS", rate: 1250, total: 2500 }
            ]),
            frame_items: JSON.stringify([
              { id: 101, name: "MS Pipe 1\" x 1\" Frame Grid", description: "Back Frame", width: 8, height: 3, sqft: 24, unit: "SQFT", rate: 130, total: 3120 },
              { id: 102, name: "ACP 3mm Backing Board", description: "Back Panel", width: 8, height: 3, sqft: 24, unit: "SQFT", rate: 120, total: 2880 }
            ]),
            labour_items: JSON.stringify([
              { id: 201, name: "Laser Cutting & Channel Bending", cost: 3500, hint: "Per job" },
              { id: 202, name: "LED Wiring & Assembly Labour", cost: 3000, hint: "Per job" },
              { id: 203, name: "Scaffold & Site Installation", cost: 4500, hint: "Per job" }
            ])
          },
          {
            title: "ACP Facade Cladding (10' x 4')",
            category: "Facade & Elevation",
            description: "ACP FACADE CLADDING SIZE : 10' x 4'\nPanels: 4mm Exterior Grade ACP Sheet\nFramework: 1.5\" x 1.5\" MS Square Pipe Grid with Anti-Rust Primer",
            material_items: JSON.stringify([
              { id: 1, name: "4mm Exterior ACP Sheet", description: "10' x 4'", width: 10, height: 4, sqft: 40, unit: "SQFT", rate: 145, total: 5800 },
              { id: 2, name: "Weatherproof Silicone Sealant", description: "Black/Clear", width: 1, height: 1, sqft: 4, unit: "Tube", rate: 280, total: 1120 }
            ]),
            frame_items: JSON.stringify([
              { id: 101, name: "MS Grid Frame 1.5\" x 1.5\" 16g", description: "Substructure", width: 10, height: 4, sqft: 40, unit: "SQFT", rate: 160, total: 6400 },
              { id: 102, name: "Anchor Fasteners & Hardware Kit", description: "Hardware", width: 1, height: 1, sqft: 1, unit: "Set", rate: 850, total: 850 }
            ]),
            labour_items: JSON.stringify([
              { id: 201, name: "ACP Grooving & Cutting Labour", cost: 3000, hint: "Per job" },
              { id: 202, name: "High-Elevation Erection & Fitting", cost: 5000, hint: "Per job" }
            ])
          },
          {
            title: "Frontlit Flex Signboard (12' x 4')",
            category: "Flex Boards",
            description: "FRONTLIT FLEX SIGNBOARD SIZE : 12' x 4'\nMedia: 340 GSM Star Flex High-Res Printing\nFrame: 1\" x 1\" MS Square Pipe Box Frame with Rear Support",
            material_items: JSON.stringify([
              { id: 1, name: "340 GSM Star Flex Printing", description: "12' x 4'", width: 12, height: 4, sqft: 48, unit: "SQFT", rate: 35, total: 1680 }
            ]),
            frame_items: JSON.stringify([
              { id: 101, name: "MS Square Pipe 1\" x 1\" Frame", description: "Box Frame", width: 12, height: 4, sqft: 48, unit: "SQFT", rate: 65, total: 3120 }
            ]),
            labour_items: JSON.stringify([
              { id: 201, name: "Flex Stretching & Frame Fabrication", cost: 1500, hint: "Per job" },
              { id: 202, name: "Site Installation & Fixing", cost: 2000, hint: "Per job" }
            ])
          }
        ];

        const stmt = db.prepare("INSERT INTO presets (title, category, description, material_items, frame_items, labour_items) VALUES (?, ?, ?, ?, ?, ?)");
        defaultPresets.forEach(p => {
          stmt.run(p.title, p.category, p.description, p.material_items, p.frame_items, p.labour_items);
        });
        stmt.finalize();
        console.log("Seeded default work & product presets into database.");
      }
    });
  });

  // Create Designations / Roles Master Table
  db.run(`
    CREATE TABLE IF NOT EXISTS designations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT UNIQUE NOT NULL,
      department TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `, () => {
    db.get("SELECT COUNT(*) AS count FROM designations", (err, row) => {
      if (err) return;
      if (row && row.count === 0) {
        const defaultDesigs = [
          { title: 'Managing Director & System Head', department: 'Admin & Technical' },
          { title: 'Developer', department: 'Admin & Technical' },
          { title: 'System Admin', department: 'Admin & Technical' },
          { title: 'System Head', department: 'Admin & Technical' },
          { title: 'Front Office Manager', department: 'Front Office' },
          { title: 'Signage Designer', department: 'Designers' },
          { title: 'Interior & Exterior Designer', department: 'Designers' },
          { title: 'Material Cost Manager', department: 'Cost Managers' },
          { title: 'Material Sourcing Manager', department: 'Cost Managers' }
        ];
        const dStmt = db.prepare("INSERT OR IGNORE INTO designations (title, department) VALUES (?, ?)");
        defaultDesigs.forEach(d => {
          dStmt.run(d.title, d.department);
        });
        dStmt.finalize();
        console.log("Seeded default designations catalog into database.");
      }
    });
  });

  // Unit Standardization Migration: Standardize all unit strings across tables
  const { normalizeUnit } = require('./utils/unitNormalizer');
  
  db.all("SELECT id, unit FROM materials", [], (err, rows) => {
    if (!err && Array.isArray(rows)) {
      const updateStmt = db.prepare("UPDATE materials SET unit = ? WHERE id = ?");
      rows.forEach(r => {
        const norm = normalizeUnit(r.unit);
        if (norm !== r.unit) {
          updateStmt.run(norm, r.id);
        }
      });
      updateStmt.finalize();
    }
  });

  db.all("SELECT id, unit FROM custom_materials", [], (err, rows) => {
    if (!err && Array.isArray(rows)) {
      const updateStmt = db.prepare("UPDATE custom_materials SET unit = ? WHERE id = ?");
      rows.forEach(r => {
        const norm = normalizeUnit(r.unit);
        if (norm !== r.unit) {
          updateStmt.run(norm, r.id);
        }
      });
      updateStmt.finalize();
    }
  });

  db.all("SELECT id, material_items, frame_items FROM presets", [], (err, rows) => {
    if (!err && Array.isArray(rows)) {
      const updateStmt = db.prepare("UPDATE presets SET material_items = ?, frame_items = ? WHERE id = ?");
      rows.forEach(r => {
        let matChanged = false;
        let frameChanged = false;
        let mats = [];
        let frames = [];
        try { mats = JSON.parse(r.material_items || '[]'); } catch(e){}
        try { frames = JSON.parse(r.frame_items || '[]'); } catch(e){}
        
        mats = mats.map(m => {
          if (m && m.unit) {
            const norm = normalizeUnit(m.unit);
            if (norm !== m.unit) {
              matChanged = true;
              return { ...m, unit: norm };
            }
          }
          return m;
        });

        frames = frames.map(f => {
          if (f && f.unit) {
            const norm = normalizeUnit(f.unit);
            if (norm !== f.unit) {
              frameChanged = true;
              return { ...f, unit: norm };
            }
          }
          return f;
        });

        if (matChanged || frameChanged) {
          updateStmt.run(JSON.stringify(mats), JSON.stringify(frames), r.id);
        }
      });
      updateStmt.finalize();
    }
  });

  db.all("SELECT id, options FROM custom_dropdowns", [], (err, rows) => {
    if (!err && Array.isArray(rows)) {
      const updateStmt = db.prepare("UPDATE custom_dropdowns SET options = ? WHERE id = ?");
      rows.forEach(d => {
        let changed = false;
        let opts = [];
        try { opts = JSON.parse(d.options || '[]'); } catch(e){}
        opts = opts.map(o => {
          let updated = { ...o };
          if (o && o.unit) {
            const norm = normalizeUnit(o.unit);
            if (norm !== o.unit) {
              changed = true;
              updated.unit = norm;
            }
          }
          if (o && (o.group === 'Custom Preset' || o.group === 'Standard Options')) {
            changed = true;
            updated.group = '';
          }
          if (o && o.specs && (o.specs.startsWith('Used in') || o.specs.startsWith('Category:'))) {
            changed = true;
            updated.specs = '';
          }
          return updated;
        });

        if (changed) {
          updateStmt.run(JSON.stringify(opts), d.id);
        }
      });
      updateStmt.finalize();
    }
  });
});

module.exports = db;

