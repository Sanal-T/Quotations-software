const express = require('express');
const router = express.Router();
const db = require('../db');

// Helper to extract category prefix code
function getCategoryCode(cat = '') {
  const c = (cat || '').toString().trim().toLowerCase();
  if (c.includes('interior') || c === 'is') return 'IS';
  if (c.includes('exterior') || c === 'es') return 'ES';
  return 'BS';
}

// Helper to record quotation activity audit log
function logQuotationActivity(quote_id, user, action_type, action_summary, details = null) {
  if (!quote_id) return;
  const raw_name = (user && user.name) || (typeof user === 'string' ? user : 'Staff');
  let user_name = raw_name;
  let user_designation = (user && user.designation) || '';
  let user_department = (user && user.department) || '';
  const detailsStr = typeof details === 'object' && details !== null ? JSON.stringify(details) : (details ? String(details) : '');

  // Look up canonical user in users table (case-insensitive & space/punctuation tolerant)
  db.all("SELECT name, designation, department FROM users", [], (err, users) => {
    if (!err && users && users.length > 0) {
      const clean = (s) => (s || '').toLowerCase().replace(/[\s\._\-]/g, '');
      const targetClean = clean(raw_name);
      
      const matched = users.find(u => {
        const uClean = clean(u.name);
        return uClean === targetClean || (targetClean && uClean.includes(targetClean)) || (targetClean && targetClean.includes(uClean));
      });
      
      if (matched) {
        user_name = matched.name;
        if (!user_designation || user_designation === 'Staff') user_designation = matched.designation;
        if (!user_department || user_department === 'General') user_department = matched.department;
      }
    }

    // Default fallbacks for Manoj P M (Managing Director & System Head)
    if (user_name.toLowerCase().includes('manoj') || (user_designation && user_designation.toLowerCase().includes('managing director'))) {
      user_name = 'Manoj P M';
      user_designation = 'Managing Director & System Head';
      user_department = 'Admin';
    }

    db.run(
      `INSERT INTO quotation_activity_logs (quote_id, user_name, user_designation, user_department, action_type, action_summary, details)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [quote_id, user_name, user_designation, user_department, action_type, action_summary, detailsStr],
      (insErr) => {
        if (insErr) {
          console.error('Error recording quotation activity log:', insErr);
        }
      }
    );
  });
}

// Format and normalize a quotation row with parsed JSON fields
function formatFullQuotationRow(row, categoryRefNo = null) {
  if (!row) return null;

  let material_items = [];
  let expenses = {};
  let images = { signage: '', day_view: '', night_view: '', consumption: [] };
  let frame_items = [];

  // Parse material items safely
  try {
    if (typeof row.material_items === 'string') {
      material_items = JSON.parse(row.material_items || '[]');
    } else if (Array.isArray(row.material_items)) {
      material_items = row.material_items;
    }
  } catch (e) {
    material_items = [];
  }

  // Parse expenses safely
  try {
    if (typeof row.expenses === 'string') {
      expenses = JSON.parse(row.expenses || '{}');
    } else if (typeof row.expenses === 'object' && row.expenses !== null) {
      expenses = row.expenses;
    }
  } catch (e) {
    expenses = {};
  }

  // Parse images safely
  try {
    if (typeof row.images === 'string') {
      images = JSON.parse(row.images || '{}');
    } else if (typeof row.images === 'object' && row.images !== null) {
      images = row.images;
    }
  } catch (e) {
    images = { signage: '', day_view: '', night_view: '', consumption: [] };
  }

  // Parse frame items safely
  try {
    if (typeof row.frame_items === 'string') {
      frame_items = JSON.parse(row.frame_items || '[]');
    } else if (Array.isArray(row.frame_items)) {
      frame_items = row.frame_items;
    }
  } catch (e) {
    frame_items = [];
  }
  let products = [];
  try {
    if (typeof row.products === 'string') {
      products = JSON.parse(row.products || '[]');
    } else if (Array.isArray(row.products)) {
      products = row.products;
    }
  } catch (e) {
    products = [];
  }

  // If products array is empty, synthesize a single product from legacy fields for 100% backward compatibility
  if (!Array.isArray(products) || products.length === 0) {
    products = [
      {
        id: 1,
        title: row.project_name || 'Product 1',
        specification: row.specification || row.work_description || '',
        material_items: material_items,
        material_total: parseFloat(row.material_total) || 0,
        expenses: expenses,
        expenses_total: parseFloat(row.expenses_total) || 0,
        subtotal: parseFloat(row.subtotal) || 0,
        profit_percent: parseFloat(row.profit_percent) || 40,
        profit_amount: parseFloat(row.profit_amount) || 0,
        pre_tax_total: parseFloat(row.pre_tax_total) || 0,
        frame_items: frame_items,
        frame_total: parseFloat(row.frame_total) || 0,
        grand_total: parseFloat(row.grand_total) || 0,
        rounded_total: parseFloat(row.rounded_total) || 0,
        images: images
      }
    ];
  }

  const category = row.category || 'Signage (BS)';
  const quote_id = row.quote_id || row.quote_number || `Q-${row.id}`;
  const quote_number = row.quote_number || row.quote_id || `Q-${row.id}`;
  const category_ref_no = categoryRefNo || row.category_ref_no || `${getCategoryCode(category)}-001`;

  products = (products || []).map(p => {
    const pGrand = parseFloat(p.grand_total) || 0;
    let pRound = parseFloat(p.rounded_total) || 0;
    let pAmt = parseFloat(p.amount) || 0;
    let pRate = parseFloat(p.rate) || 0;
    const pQty = parseFloat(p.quantity) || 1;

    if (pRound === 0 && pGrand > 0) {
      pRound = Math.round(pGrand);
    }
    if (pAmt === 0 && pRound > 0) {
      pAmt = pRound;
    }
    if (pRate === 0 && pAmt > 0) {
      pRate = pQty > 0 ? Number((pAmt / pQty).toFixed(2)) : pAmt;
    }
    return {
      ...p,
      rounded_total: pRound,
      amount: pAmt,
      rate: pRate
    };
  });

  let rounded_total = parseFloat(row.rounded_total) || 0;
  let grand_total = parseFloat(row.grand_total) || 0;
  if (rounded_total === 0 && Array.isArray(products) && products.length > 0) {
    rounded_total = products.reduce((acc, p) => {
      return acc + (parseFloat(p.amount) || parseFloat(p.rounded_total) || Math.round(parseFloat(p.grand_total) || 0));
    }, 0);
  }
  if (rounded_total === 0) {
    rounded_total = Math.round(parseFloat(row.pre_tax_total) || parseFloat(row.subtotal) || 0);
  }
  if (grand_total === 0) {
    grand_total = rounded_total > 0 ? rounded_total : (parseFloat(row.pre_tax_total) || 0);
  }

  const fullQuoteObj = {
    ...row,
    id: row.id,
    quote_id,
    quote_number,
    category,
    category_ref_no,
    client_name: row.client_name || '',
    project_name: row.project_name || '',
    specification: row.specification || row.work_description || '',
    work_description: row.work_description || row.specification || '',
    contact_number: row.contact_number || '',
    place: row.place || '',
    site_address: row.site_address || '',
    quote_date: row.quote_date || (row.created_at ? row.created_at.split(' ')[0] : new Date().toISOString().split('T')[0]),
    designer_name: row.designer_name || '',
    estimator_name: row.estimator_name || '',
    mockup_image: row.mockup_image || (images && images.signage) || '',
    images,
    products,
    material_items,
    material_total: parseFloat(row.material_total) || 0,
    expenses,
    expenses_total: parseFloat(row.expenses_total) || 0,
    subtotal: parseFloat(row.subtotal) || 0,
    profit_percent: parseFloat(row.profit_percent) || 40,
    profit_amount: parseFloat(row.profit_amount) || 0,
    pre_tax_total: parseFloat(row.pre_tax_total) || 0,
    tax_percent: parseFloat(row.tax_percent) || 18,
    tax_amount: parseFloat(row.tax_amount) || 0,
    frame_items,
    frame_total: parseFloat(row.frame_total) || 0,
    grand_total: grand_total,
    rounded_total: rounded_total,
    terms_conditions: row.terms_conditions || '',
    status: row.status || 'Draft',
    is_locked: row.is_locked ? 1 : 0,
    locked_by: row.locked_by || null,
    locked_at: row.locked_at ? (typeof row.locked_at === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(row.locked_at) && !row.locked_at.endsWith('Z') && !row.locked_at.includes('+') ? row.locked_at.replace(' ', 'T') + 'Z' : row.locked_at) : null,
    lock_reason: row.lock_reason || null,
    created_at: row.created_at ? (typeof row.created_at === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(row.created_at) && !row.created_at.endsWith('Z') && !row.created_at.includes('+') ? row.created_at.replace(' ', 'T') + 'Z' : row.created_at) : null,
    updated_at: row.updated_at ? (typeof row.updated_at === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(row.updated_at) && !row.updated_at.endsWith('Z') && !row.updated_at.includes('+') ? row.updated_at.replace(' ', 'T') + 'Z' : row.updated_at) : null
  };

  // Provide quote_data as nested copy so both flat and nested callers find 100% of data
  fullQuoteObj.quote_data = { ...fullQuoteObj };

  return fullQuoteObj;
}

// Assign sequential category reference numbers (BS-001, IS-001, ES-001) ordered by ID ascending
function attachCategoryRefNumbers(rows) {
  const sorted = [...(rows || [])].sort((a, b) => (a.id || 0) - (b.id || 0));
  const categoryCounters = { BS: 0, IS: 0, ES: 0 };
  const refMap = new Map();

  sorted.forEach(row => {
    const code = getCategoryCode(row.category);
    categoryCounters[code] = (categoryCounters[code] || 0) + 1;
    const refNo = row.category_ref_no || `${code}-${String(categoryCounters[code]).padStart(3, '0')}`;
    refMap.set(row.id, refNo);
  });

  return (rows || []).map(row => {
    const refNo = refMap.get(row.id) || `${getCategoryCode(row.category)}-001`;
    return formatFullQuotationRow(row, refNo);
  });
}

// GET /api/quotes/next-id - Calculate next sequential numeric quote ID
router.get('/next-id', (req, res) => {
  db.all("SELECT quote_id FROM quotations ORDER BY id DESC", [], (err, rows) => {
    if (err) {
      console.error('Error fetching next quote ID:', err);
      return res.status(500).json({ error: err.message });
    }
    let maxNumeric = 200;
    for (const r of (rows || [])) {
      const num = parseInt(r.quote_id, 10);
      if (!isNaN(num) && num > maxNumeric) {
        maxNumeric = num;
      }
    }
    const nextQuoteId = String(maxNumeric + 1);
    res.json({ nextQuoteId });
  });
});

// GET /api/quotes or /api/saved-quotes - List all quotations with full details & category ref numbers
router.get('/', (req, res) => {
  db.all(
    `SELECT * FROM quotations ORDER BY updated_at DESC, id DESC`,
    [],
    (err, rows) => {
      if (err) {
        console.error('Error fetching quotations:', err);
        return res.status(500).json({ error: 'Database query error' });
      }
      const formatted = attachCategoryRefNumbers(rows || []);
      res.json(formatted);
    }
  );
});

// GET /api/quotes/:id or /api/saved-quotes/:id - Fetch single quotation with full details
router.get('/:id', (req, res) => {
  const { id } = req.params;
  db.all(`SELECT * FROM quotations ORDER BY id ASC`, [], (err, rows) => {
    if (err) {
      console.error('Error fetching quotation:', err);
      return res.status(500).json({ error: 'Database query error' });
    }
    const withRefs = attachCategoryRefNumbers(rows || []);
    const match = withRefs.find(q =>
      String(q.id) === String(id) ||
      String(q.quote_id) === String(id) ||
      String(q.quote_number) === String(id) ||
      String(q.category_ref_no) === String(id)
    );
    if (!match) {
      return res.status(404).json({ error: 'Quotation not found' });
    }
    res.json(match);
  });
});

// POST /api/quotes or /api/saved-quotes - Save or update quotation
router.post('/', (req, res) => {
  const payload = req.body || {};
  // If payload has nested quote_data, merge it with payload so all properties are available
  const qData = payload.quote_data && typeof payload.quote_data === 'object' && Object.keys(payload.quote_data).length > 0
    ? { ...payload.quote_data, ...payload }
    : payload;

  const quote_id = qData.quote_id || qData.quote_number || `Q-${Date.now().toString().slice(-6)}`;
  const project_name = qData.project_name || 'Project Estimate';
  const specification = qData.specification || qData.work_description || '';
  const work_description = qData.work_description || qData.specification || '';
  const client_name = qData.client_name || 'Client Unspecified';
  const contact_number = qData.contact_number || '';
  const place = qData.place || '';
  const site_address = qData.site_address || '';
  const quote_date = qData.quote_date || new Date().toISOString().split('T')[0];
  const designer_name = qData.designer_name || '';
  const estimator_name = qData.estimator_name || '';
  const mockup_image = qData.mockup_image || '';
  const images = qData.images || { signage: mockup_image || '', day_view: '', night_view: '', consumption: [] };
  const material_items = Array.isArray(qData.material_items) ? qData.material_items : [];
  const material_total = parseFloat(qData.material_total) || 0;
  const expenses = qData.expenses || {};
  const expenses_total = parseFloat(qData.expenses_total) || 0;
  const subtotal = parseFloat(qData.subtotal) || 0;
  const profit_percent = parseFloat(qData.profit_percent) || 40;
  const profit_amount = parseFloat(qData.profit_amount) || 0;
  const pre_tax_total = parseFloat(qData.pre_tax_total) || 0;
  const tax_percent = parseFloat(qData.tax_percent) || 18;
  const tax_amount = parseFloat(qData.tax_amount) || 0;
  const frame_items = Array.isArray(qData.frame_items) ? qData.frame_items : [];
  const frame_total = parseFloat(qData.frame_total) || 0;
  let grand_total = parseFloat(qData.grand_total) || 0;
  let rounded_total = parseFloat(qData.rounded_total) || 0;
  const terms_conditions = qData.terms_conditions || '';
  const status = qData.status || 'Draft';
  const category = qData.category || 'Signage (BS)';
  const category_ref_no = qData.category_ref_no || null;

  let products = Array.isArray(qData.products) ? qData.products : [];
  products = products.map(p => {
    const pGrand = parseFloat(p.grand_total) || 0;
    let pRound = parseFloat(p.rounded_total) || 0;
    let pAmt = parseFloat(p.amount) || 0;
    let pRate = parseFloat(p.rate) || 0;
    const pQty = parseFloat(p.quantity) || 1;

    if (pRound === 0 && pGrand > 0) {
      pRound = Math.round(pGrand);
    }
    if (pAmt === 0 && pRound > 0) {
      pAmt = pRound;
    }
    if (pRate === 0 && pAmt > 0) {
      pRate = pQty > 0 ? Number((pAmt / pQty).toFixed(2)) : pAmt;
    }
    return {
      ...p,
      rounded_total: pRound,
      amount: pAmt,
      rate: pRate
    };
  });

  if (rounded_total === 0 && products.length > 0) {
    rounded_total = products.reduce((acc, p) => {
      return acc + (parseFloat(p.amount) || parseFloat(p.rounded_total) || Math.round(parseFloat(p.grand_total) || 0));
    }, 0);
  }
  if (rounded_total === 0) {
    rounded_total = Math.round(pre_tax_total || subtotal || 0);
  }
  if (grand_total === 0) {
    grand_total = rounded_total > 0 ? rounded_total : (pre_tax_total || 0);
  }

  const prodJson = JSON.stringify(products);
  const matJson = JSON.stringify(material_items);
  const expJson = JSON.stringify(expenses);
  const imgJson = JSON.stringify(images);
  const frameJson = JSON.stringify(frame_items);

  // Check if quote exists by quote_id or numeric row id
  const lookupQuery = qData.id
    ? "SELECT id, is_locked, locked_by FROM quotations WHERE id = ? OR quote_id = ?"
    : "SELECT id, is_locked, locked_by FROM quotations WHERE quote_id = ?";
  const lookupParams = qData.id ? [qData.id, quote_id] : [quote_id];

  db.get(lookupQuery, lookupParams, (err, existingRow) => {
    if (err) {
      console.error('Error checking quotation existence:', err);
      return res.status(500).json({ error: err.message });
    }

    if (existingRow) {
      // Guard against updating locked quotations
      if (existingRow.is_locked) {
        return res.status(403).json({
          error: `Quotation #${quote_id} is locked by ${existingRow.locked_by || 'System Head'}. Unlock the quotation to make edits.`
        });
      }

      // Update existing quote
      const updateQuery = `
        UPDATE quotations SET
          project_name = ?,
          specification = ?,
          work_description = ?,
          client_name = ?,
          contact_number = ?,
          place = ?,
          site_address = ?,
          quote_date = ?,
          designer_name = ?,
          estimator_name = ?,
          mockup_image = ?,
          images = ?,
          products = ?,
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
          category = ?,
          category_ref_no = COALESCE(?, category_ref_no),
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `;

      db.run(updateQuery, [
        project_name,
        specification,
        work_description,
        client_name,
        contact_number,
        place,
        site_address,
        quote_date,
        designer_name,
        estimator_name,
        mockup_image,
        imgJson,
        prodJson,
        matJson,
        material_total,
        expJson,
        expenses_total,
        subtotal,
        profit_percent,
        profit_amount,
        pre_tax_total,
        tax_percent,
        tax_amount,
        frameJson,
        frame_total,
        grand_total,
        rounded_total,
        terms_conditions,
        status,
        category,
        category_ref_no,
        existingRow.id
      ], function(uErr) {
        if (uErr) {
          console.error('Error updating quotation:', uErr);
          return res.status(500).json({ error: uErr.message });
        }

        // Record audit activity log for update
        const userObj = qData.currentUser || { name: 'Staff' };
        let actSummary = `Updated estimate details`;
        let actType = 'EDITED';
        if (status && status !== existingRow.status) {
          actSummary = `Workflow progressed: "${status}" (Total: ₹${(rounded_total || grand_total || 0).toLocaleString('en-IN')})`;
          actType = 'STATUS_CHANGE';
        } else {
          const prodCount = products.length || 1;
          const matCount = material_items.length || 0;
          actSummary = `Updated estimate (${prodCount} product(s), ${matCount} materials, margin: ${profit_percent}%). Quoted total: ₹${(rounded_total || grand_total || 0).toLocaleString('en-IN')}`;
        }
        logQuotationActivity(quote_id, userObj, actType, actSummary, {
          rounded_total,
          profit_percent,
          status,
          project_name,
          client_name
        });

        // Return updated quote with full details and category ref number
        db.all("SELECT * FROM quotations ORDER BY id ASC", [], (fetchErr, allRows) => {
          if (fetchErr || !allRows) {
            return res.json({ id: existingRow.id, quote_id, quote_number: quote_id });
          }
          const withRefs = attachCategoryRefNumbers(allRows);
          const updated = withRefs.find(q => q.id === existingRow.id);
          res.json(updated || { id: existingRow.id, quote_id, quote_number: quote_id });
        });
      });
    } else {
      // Insert new quote
      const insertQuery = `
        INSERT INTO quotations (
          quote_id, project_name, specification, work_description, client_name, contact_number, place, site_address, quote_date,
          designer_name, estimator_name, mockup_image, images, products, material_items, material_total,
          expenses, expenses_total, subtotal, profit_percent, profit_amount,
          pre_tax_total, tax_percent, tax_amount, frame_items, frame_total, grand_total, rounded_total,
          terms_conditions, status, category, category_ref_no
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;

      db.run(insertQuery, [
        quote_id,
        project_name,
        specification,
        work_description,
        client_name,
        contact_number,
        place,
        site_address,
        quote_date,
        designer_name,
        estimator_name,
        mockup_image,
        imgJson,
        prodJson,
        matJson,
        material_total,
        expJson,
        expenses_total,
        subtotal,
        profit_percent,
        profit_amount,
        pre_tax_total,
        tax_percent,
        tax_amount,
        frameJson,
        frame_total,
        grand_total,
        rounded_total,
        terms_conditions,
        status,
        category,
        category_ref_no
      ], function(iErr) {
        if (iErr) {
          console.error('Error inserting quotation:', iErr);
          return res.status(500).json({ error: iErr.message });
        }
        const newId = this.lastID;

        // Record audit activity log for creation
        const userObj = qData.currentUser || { name: 'Staff' };
        logQuotationActivity(
          quote_id,
          userObj,
          'CREATED',
          `Created quotation #${quote_id} for ${client_name} (${project_name}). Quoted total: ₹${(rounded_total || grand_total || 0).toLocaleString('en-IN')}`,
          { rounded_total, client_name, project_name, status }
        );

        // Return newly inserted quote with full details and category ref number
        db.all("SELECT * FROM quotations ORDER BY id ASC", [], (fetchErr, allRows) => {
          if (fetchErr || !allRows) {
            return res.status(201).json({ id: newId, quote_id, quote_number: quote_id });
          }
          const withRefs = attachCategoryRefNumbers(allRows);
          const inserted = withRefs.find(q => q.id === newId);
          res.status(201).json(inserted || { id: newId, quote_id, quote_number: quote_id });
        });
      });
    }
  });
});

// POST /api/quotes/:id/lock - Lock quotation to prevent any edits once finalized (Restricted to Manoj P M)
router.post('/:id/lock', (req, res) => {
  const quoteId = req.params.id;
  const user = req.body.currentUser || {};
  const userName = (user.name || req.body.locked_by || '').toString().toLowerCase();
  const userDes = (user.designation || req.body.user_designation || '').toString().toLowerCase();

  // Strict check: Only Manoj P M (Managing Director & System Head) can lock quotations
  if (!userName.includes('manoj') && !userDes.includes('managing director') && !userDes.includes('system head')) {
    return res.status(403).json({ error: 'Access Restricted: Only Manoj P M (Managing Director & System Head) can lock quotations.' });
  }

  const locked_by = 'Manoj P M';
  const lock_reason = req.body.reason || 'Finalized and fixed';

  db.run(
    `UPDATE quotations 
     SET is_locked = 1, locked_by = ?, locked_at = CURRENT_TIMESTAMP, lock_reason = ? 
     WHERE id = ? OR quote_id = ?`,
    [locked_by, lock_reason, quoteId, quoteId],
    function(err) {
      if (err) {
        console.error('Error locking quotation:', err);
        return res.status(500).json({ error: err.message });
      }
      if (this.changes === 0) {
        return res.status(404).json({ error: 'Quotation not found.' });
      }

      // Record lock activity log
      const userObj = { name: 'Manoj P M', designation: 'Managing Director & System Head', department: 'Admin' };
      logQuotationActivity(quoteId, userObj, 'LOCKED', `Quotation #${quoteId} was locked as finalized. Reason: ${lock_reason}`);

      db.get("SELECT * FROM quotations WHERE id = ? OR quote_id = ?", [quoteId, quoteId], (fErr, row) => {
        if (fErr || !row) return res.json({ success: true, is_locked: 1, locked_by });
        res.json(formatFullQuotationRow(row));
      });
    }
  );
});

// POST /api/quotes/:id/unlock - Unlock quotation to allow edits (Restricted to Manoj P M)
router.post('/:id/unlock', (req, res) => {
  const quoteId = req.params.id;
  const user = req.body.currentUser || {};
  const userName = (user.name || req.body.unlocked_by || '').toString().toLowerCase();
  const userDes = (user.designation || req.body.user_designation || '').toString().toLowerCase();

  // Strict check: Only Manoj P M (Managing Director & System Head) can unlock quotations
  if (!userName.includes('manoj') && !userDes.includes('managing director') && !userDes.includes('system head')) {
    return res.status(403).json({ error: 'Access Restricted: Only Manoj P M (Managing Director & System Head) can unlock quotations.' });
  }

  const unlocked_by = 'Manoj P M';

  db.run(
    `UPDATE quotations 
     SET is_locked = 0, locked_by = NULL, locked_at = NULL, lock_reason = NULL 
     WHERE id = ? OR quote_id = ?`,
    [quoteId, quoteId],
    function(err) {
      if (err) {
        console.error('Error unlocking quotation:', err);
        return res.status(500).json({ error: err.message });
      }
      if (this.changes === 0) {
        return res.status(404).json({ error: 'Quotation not found.' });
      }

      // Record unlock activity log
      const userObj = { name: 'Manoj P M', designation: 'Managing Director & System Head', department: 'Admin' };
      logQuotationActivity(quoteId, userObj, 'UNLOCKED', `Quotation #${quoteId} was unlocked for modifications.`);

      db.get("SELECT * FROM quotations WHERE id = ? OR quote_id = ?", [quoteId, quoteId], (fErr, row) => {
        if (fErr || !row) return res.json({ success: true, is_locked: 0 });
        res.json(formatFullQuotationRow(row));
      });
    }
  );
});

// GET /api/quotes/:id/history - Retrieve complete audit trail & collaborator list
router.get('/:id/history', (req, res) => {
  const quoteId = req.params.id;

  db.all(
    `SELECT * FROM quotation_activity_logs WHERE quote_id = ? ORDER BY id DESC`,
    [quoteId],
    (err, rows) => {
      if (err) {
        console.error('Error fetching quotation history:', err);
        return res.status(500).json({ error: err.message });
      }

      db.all(`SELECT name, designation, department FROM users`, [], (uErr, dbUsers) => {
        const usersList = dbUsers || [];
        const clean = (s) => (s || '').toLowerCase().replace(/[\s\._\-]/g, '');

        const normalizeUserInfo = (rawName, rawDes, rawDept) => {
          let name = (rawName || '').trim();
          let des = (rawDes || '').trim();
          let dept = (rawDept || '').trim();

          if (name.toLowerCase().includes('manoj') || (des && (des.toLowerCase().includes('managing director') || des.toLowerCase().includes('system head')))) {
            name = 'Manoj P M';
            des = 'Managing Director & System Head';
            dept = 'Admin';
            return { name, designation: des, department: dept };
          }

          const targetClean = clean(name);
          const matched = usersList.find(u => {
            const uClean = clean(u.name);
            return uClean === targetClean || (targetClean && uClean.includes(targetClean)) || (targetClean && targetClean.includes(uClean));
          });
          if (matched) {
            name = matched.name;
            if (!des || des === 'Staff' || des === '') des = matched.designation;
            if (!dept || dept === 'General' || dept === '') dept = matched.department;
          }
          return {
            name: name || 'Staff',
            designation: des || (matched ? matched.designation : 'Staff'),
            department: dept || (matched ? matched.department : 'General')
          };
        };

        const logs = (rows || []).map(r => {
          let ca = r.created_at;
          if (ca && typeof ca === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(ca) && !ca.endsWith('Z') && !ca.includes('+')) {
            ca = ca.replace(' ', 'T') + 'Z';
          }
          const norm = normalizeUserInfo(r.user_name, r.user_designation, r.user_department);
          return {
            ...r,
            user_name: norm.name,
            user_designation: norm.designation,
            user_department: norm.department,
            created_at: ca
          };
        });

        // Synthesize unique collaborators list with summary statistics, grouped by normalized key
        const collabsMap = new Map();
        logs.forEach(log => {
          const uName = (log.user_name || '').trim();
          if (!uName) return;
          const key = clean(uName);
          if (!collabsMap.has(key)) {
            collabsMap.set(key, {
              name: uName,
              designation: (log.user_designation && log.user_designation !== 'Staff') ? log.user_designation : 'Staff',
              department: (log.user_department && log.user_department !== 'General') ? log.user_department : 'General',
              edit_count: 0,
              first_active: log.created_at,
              last_active: log.created_at,
              actions: new Set()
            });
          }
          const collab = collabsMap.get(key);
          collab.edit_count += 1;
          collab.first_active = log.created_at; // since rows are DESC, oldest event is updated as first_active
          if (log.action_type) collab.actions.add(log.action_type);
          if (log.user_designation && log.user_designation !== 'Staff') {
            collab.designation = log.user_designation;
          }
          if (log.user_department && log.user_department !== 'General') {
            collab.department = log.user_department;
          }
        });

        // Final safety pass for collaborators against canonical users list
        collabsMap.forEach((collab, key) => {
          if (!collab.designation || collab.designation === 'Staff') {
            const matchedUser = usersList.find(u => clean(u.name) === key);
            if (matchedUser) {
              collab.name = matchedUser.name;
              collab.designation = matchedUser.designation;
              collab.department = matchedUser.department;
            }
          }
        });

        const collaborators = Array.from(collabsMap.values()).map(c => ({
          ...c,
          actions: Array.from(c.actions)
        }));

        res.json({
          quote_id: quoteId,
          total_revisions: logs.length,
          collaborators,
          logs
        });
      });
    }
  );
});

// DELETE /api/quotes/:id or /api/saved-quotes/:id - Delete quotation
router.delete('/:id', (req, res) => {
  const { id } = req.params;

  db.get("SELECT is_locked, locked_by, quote_id FROM quotations WHERE id = ? OR quote_id = ?", [id, id], (chkErr, row) => {
    if (chkErr) {
      console.error('Error checking lock status before delete:', chkErr);
      return res.status(500).json({ error: chkErr.message });
    }
    if (row && row.is_locked) {
      return res.status(403).json({
        error: `Cannot delete locked quotation #${row.quote_id || id} (Locked by ${row.locked_by || 'System Head'}). Please unlock it first.`
      });
    }

    db.run("DELETE FROM quotations WHERE id = ? OR quote_id = ?", [id, id], function(err) {
      if (err) {
        console.error('Error deleting quotation:', err);
        return res.status(500).json({ error: err.message });
      }
      // Also cleanup saved_quotations table if present
      db.run("DELETE FROM saved_quotations WHERE id = ? OR quote_number = ?", [id, id], () => {});
      res.json({ success: true, message: `Quotation ${id} deleted successfully.` });
    });
  });
});

module.exports = router;
