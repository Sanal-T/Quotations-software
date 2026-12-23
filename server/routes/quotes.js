const express = require('express');
const { randomUUID } = require('node:crypto');
const router = express.Router();
const db = require('../db');
const quoteVersions = require('../services/quoteVersions');
router.use((req, res, next) => {
  const { id, name } = req.staff;
  const actor = { id, name, autosave: req.body?.is_autosave === true };
  if (req.method !== 'GET') actor.activity_id = randomUUID();
  db.quoteActor.run(actor, next);
});

const deletedQuotes = new Map();
const restoreWindowMs = 30 * 60 * 1000;

const optionSettings = ['include_tax', 'gst_percent', 'gst_amount', 'gst_basis', '_customGstAmount', 'custom_amount_override', 'amount_in_words', 'amount_in_words_label', 'show_subtotal', 'subtotal_label', 'grand_total_label', 'tax_prefix', 'tax_label', 'optionsViewMode', 'round_client_total'];
const getOptionSettings = data => Object.fromEntries(optionSettings
  .filter(key => data[key] !== undefined)
  .map(key => [key, data[key]]));

// Helper to extract category prefix code
function getCategoryCode(cat = '') {
  const c = (cat || '').toString().trim().toLowerCase();
  if (c.includes('acp') || c === 'aw') return 'AW';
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
  const activityId = db.quoteActor.getStore()?.activity_id;
  const detailsStr = JSON.stringify({ ...details, activity_id: activityId });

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

// Helper to auto-persist custom materials used in quotation to custom_materials table
function autoPersistCustomMaterialsFromQuote(material_items, frame_items, products) {
  try {
    const rawList = [];
    if (Array.isArray(material_items)) rawList.push(...material_items);
    if (Array.isArray(frame_items)) rawList.push(...frame_items);
    if (Array.isArray(products)) {
      products.forEach(p => {
        if (Array.isArray(p.material_items)) rawList.push(...p.material_items);
        if (Array.isArray(p.frame_items)) rawList.push(...p.frame_items);
      });
    }

    if (rawList.length === 0) return;

    db.all("SELECT LOWER(TRIM(name)) as name FROM materials", [], (mErr, masterRows) => {
      if (mErr) return;
      const masterSet = new Set((masterRows || []).map(r => r.name));

      const stmt = db.prepare(`
        INSERT INTO custom_materials (name, unit, rate, category)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(name) DO UPDATE SET
          unit = CASE WHEN custom_materials.unit IS NULL OR custom_materials.unit = 'SQFT' THEN excluded.unit ELSE custom_materials.unit END,
          rate = CASE WHEN excluded.rate > 0 AND (custom_materials.rate IS NULL OR custom_materials.rate = 0) THEN excluded.rate ELSE custom_materials.rate END
      `);

      rawList.forEach(item => {
        if (!item || !item.name) return;
        const rawName = String(item.name).trim();
        if (!rawName) return;
        const lower = rawName.toLowerCase();
        if (masterSet.has(lower)) return;

        const normUnit = item.unit ? String(item.unit).trim() : 'SQFT';
        const rateVal = parseFloat(item.rate) || 0;
        const catVal = item.category || 'Custom / Preset';

        stmt.run(rawName, normUnit, rateVal, catVal, () => {});
      });

      stmt.finalize();
    });
  } catch (err) {
    console.error('Error auto-persisting custom materials from quote:', err);
  }
}

function readStoredOptions(value) {
  try {
    const options = typeof value === 'string' ? JSON.parse(value) : value;
    return Array.isArray(options) ? options : [];
  } catch {
    return [];
  }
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

  // Parse frame images safely
  let frame_images = [];
  try {
    if (typeof row.frame_images === 'string') {
      frame_images = JSON.parse(row.frame_images || '[]');
    } else if (Array.isArray(row.frame_images)) {
      frame_images = row.frame_images;
    }
  } catch (e) {
    frame_images = [];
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

  let quotation_line_items = [];
  try {
    if (typeof row.quotation_line_items === 'string') {
      quotation_line_items = JSON.parse(row.quotation_line_items || '[]');
    } else if (Array.isArray(row.quotation_line_items)) {
      quotation_line_items = row.quotation_line_items;
    }
  } catch (e) {
    quotation_line_items = [];
  }

  let options = readStoredOptions(row.options);

  let active_option_index = parseInt(row.active_option_index, 10);
  if (isNaN(active_option_index) || active_option_index < 0) {
    active_option_index = 0;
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
        profit_percent: parseFloat(row.profit_percent ?? 40),
        profit_amount: parseFloat(row.profit_amount) || 0,
        pre_tax_total: parseFloat(row.pre_tax_total) || 0,
        frame_items: frame_items,
        frame_images: frame_images,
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
      frame_images: Array.isArray(p.frame_images) ? p.frame_images : (frame_images || []),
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

  // Ensure options has valid structure with backward compatibility
  if (!Array.isArray(options) || options.length === 0) {
    options = [
      {
        id: 'opt_1',
        option_key: 'Option 1',
        title: 'Option 1',
        products: products,
        activeProductIndex: 0,
        quotation_line_items: quotation_line_items,
        ms_rate_mode: row.ms_rate_mode || 'separate',
        rounded_total: rounded_total,
        grand_total: grand_total
      }
    ];
    active_option_index = 0;
  } else {
    options = options.map((opt, oIdx) => ({
      ...opt,
      id: opt.id || `opt_${oIdx + 1}`,
      option_key: opt.option_key || `Option ${oIdx + 1}`,
      title: opt.title || `Option ${oIdx + 1}`,
      ms_rate_mode: opt.ms_rate_mode || row.ms_rate_mode || 'separate',
      products: Array.isArray(opt.products) && opt.products.length > 0
        ? opt.products
        : (oIdx === active_option_index ? products : []),
      activeProductIndex: typeof opt.activeProductIndex === 'number' ? opt.activeProductIndex : 0,
      rounded_total: parseFloat(opt.rounded_total) || 0,
      grand_total: parseFloat(opt.grand_total) || 0
    }));
  }

  if (active_option_index >= options.length) {
    active_option_index = options.length - 1;
  }
  if (active_option_index < 0) {
    active_option_index = 0;
  }

  const activeOpt = options[active_option_index] || {};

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
    quote_date: row.quote_date || (row.created_at instanceof Date ? row.created_at.toISOString().split('T')[0] : row.created_at ? String(row.created_at).split(/[T ]/)[0] : new Date().toISOString().split('T')[0]),
    designer_name: row.designer_name || '',
    estimator_name: row.estimator_name || '',
    mockup_image: row.mockup_image || (images && images.signage) || '',
    images,
    products,
    options,
    active_option_index,
    activeOptionIndex: active_option_index,
    ...getOptionSettings(activeOpt),
    activeProductIndex: activeOpt.activeProductIndex ?? 0,
    saved_to_vault: Boolean(row.saved_to_vault),
    custom_adjustments: Array.isArray(activeOpt.custom_adjustments) ? activeOpt.custom_adjustments : [],
    custom_rounded_total: activeOpt.custom_rounded_total !== undefined ? activeOpt.custom_rounded_total : undefined,
    material_items,
    material_total: parseFloat(row.material_total) || 0,
    expenses,
    expenses_total: parseFloat(row.expenses_total) || 0,
    subtotal: parseFloat(row.subtotal) || 0,
    profit_percent: parseFloat(row.profit_percent ?? 40),
    profit_amount: parseFloat(row.profit_amount) || 0,
    pre_tax_total: parseFloat(row.pre_tax_total) || 0,
    tax_percent: parseFloat(row.tax_percent ?? 18),
    tax_amount: parseFloat(row.tax_amount) || 0,
    frame_items,
    frame_images,
    frame_total: parseFloat(row.frame_total) || 0,
    grand_total: grand_total,
    rounded_total: rounded_total,
    terms_conditions: row.terms_conditions || '',
    quotation_line_items,
    ms_rate_mode: row.ms_rate_mode || 'separate',
    status: row.status || 'Designer Part',
    approval_status: row.approval_status || 'pending',
    approved_by: row.approved_by || null,
    approved_at: row.approved_at ? (typeof row.approved_at === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(row.approved_at) && !row.approved_at.endsWith('Z') && !row.approved_at.includes('+') ? row.approved_at.replace(' ', 'T') + 'Z' : row.approved_at) : null,
    approval_notes: row.approval_notes || null,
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
function attachCategoryRefNumbers(rows, format = formatFullQuotationRow) {
  const sorted = [...(rows || [])].sort((a, b) => (a.id || 0) - (b.id || 0));
  const categoryCounters = { BS: 0, IS: 0, ES: 0, AW: 0 };
  const refMap = new Map();

  sorted.forEach(row => {
    const code = getCategoryCode(row.category);
    categoryCounters[code] = (categoryCounters[code] || 0) + 1;
    const refNo = row.category_ref_no || `${code}-${String(categoryCounters[code]).padStart(3, '0')}`;
    refMap.set(row.id, refNo);
  });

  return (rows || []).map(row => {
    const refNo = refMap.get(row.id) || `${getCategoryCode(row.category)}-001`;
    return format(row, refNo);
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

// POST /api/quotes/create-draft - Atomically reserves next quotation number & creates draft record
router.post('/create-draft', (req, res) => {
  const payload = req.body || {};
  const userObj = req.staff;
  const designer_name = payload.designer_name || (userObj.department === 'Designers' ? userObj.name : '');
  const estimator_name = payload.estimator_name || (userObj.department === 'Cost Managers' || userObj.department === 'Admin' ? userObj.name : '');
  const client_name = payload.client_name || '';
  const project_name = payload.project_name || '';
  const quote_date = payload.quote_date || new Date().toISOString().split('T')[0];
  const category = payload.category || 'Signage (BS)';

  let attempts = 0;
  const allocateDraft = () => {
    attempts += 1;
    db.all("SELECT quote_id FROM quotations", [], (err, rows) => {
      if (err) {
        console.error('Error allocating next quote ID:', err);
        return res.status(500).json({ error: 'Database error while allocating quote number.' });
      }

      let maxNumeric = 200;
      for (const r of (rows || [])) {
        const num = parseInt(r.quote_id, 10);
        if (!isNaN(num) && num > maxNumeric) {
          maxNumeric = num;
        }
      }
      const nextQuoteId = String(maxNumeric + 1);

      const defaultProducts = JSON.stringify(payload.products && payload.products.length > 0 ? payload.products : [
        {
          id: 1,
          title: 'Product 1',
          specification: '',
          material_items: [],
          material_total: 0,
          expenses: {},
          expenses_total: 0,
          subtotal: 0,
          profit_percent: 40,
          profit_amount: 0,
          pre_tax_total: 0,
          tax_percent: 18,
          tax_amount: 0,
          frame_items: [],
          frame_total: 0,
          grand_total: 0,
          rounded_total: 0,
          designer_name,
          estimator_name,
          images: { signage: '', day_view: '', night_view: '', consumption: [] }
        }
      ]);

      const rawOptions = payload.options && payload.options.length > 0
        ? payload.options
        : [
            {
              id: 'opt_1',
              option_key: 'Option 1',
              title: 'Option 1',
              products: payload.products && payload.products.length > 0 ? payload.products : JSON.parse(defaultProducts),
              activeProductIndex: 0,
              rounded_total: 0,
              grand_total: 0
            }
          ];
      const defaultOptionsJson = JSON.stringify(rawOptions.map(option => ({ ...option, round_client_total: true })));

      const insertQuery = `
        INSERT INTO quotations (
          quote_id, project_name, specification, work_description, client_name, contact_number, place, site_address, quote_date,
          designer_name, estimator_name, mockup_image, images, products, material_items, material_total,
          expenses, expenses_total, subtotal, profit_percent, profit_amount,
          pre_tax_total, tax_percent, tax_amount, frame_items, frame_total, grand_total, rounded_total,
          terms_conditions, status, category, options, active_option_index
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;

      db.run(insertQuery, [
        nextQuoteId,
        project_name,
        '',
        '',
        client_name,
        payload.contact_number || '',
        payload.place || '',
        payload.site_address || '',
        quote_date,
        designer_name,
        estimator_name,
        '',
        JSON.stringify({ signage: '', day_view: '', night_view: '', consumption: [] }),
        defaultProducts,
        '[]',
        0,
        '{}',
        0,
        0,
        40,
        0,
        0,
        18,
        0,
        '[]',
        0,
        0,
        0,
        payload.terms_conditions || '',
        'Designer Part',
        category,
        defaultOptionsJson,
        0
      ], function(insErr) {
        if (insErr?.code === '23505' && attempts < 10) return allocateDraft();
        if (insErr) {
          console.error('Error inserting draft quotation:', insErr);
          return res.status(500).json({ error: 'Failed to create quotation draft: ' + insErr.message });
        }
        const newId = this.lastID;

        // Activity log for initial draft creation
        logQuotationActivity(
          nextQuoteId,
          userObj,
          'CREATED',
          `Created initial Designer Part #${nextQuoteId} (${userObj.name || 'Staff'})`,
          { quote_id: nextQuoteId, status: 'Designer Part' }
        );

        // Fetch newly created record with category reference numbers
        db.all("SELECT *, xmin::text AS row_revision FROM quotations ORDER BY id ASC", [], (fetchErr, allRows) => {
          if (fetchErr || !allRows) {
            return res.status(201).json({ id: newId, quote_id: nextQuoteId, quote_number: nextQuoteId, status: 'Designer Part' });
          }
          const withRefs = attachCategoryRefNumbers(allRows);
          const inserted = withRefs.find(q => q.id === newId);
          res.status(201).json(inserted || { id: newId, quote_id: nextQuoteId, quote_number: nextQuoteId, status: 'Designer Part' });
        });
      });
    });
  };
  allocateDraft();
});

// GET /api/quotes or /api/saved-quotes - List all quotations with full details & category ref numbers
const listFields = ['id', 'quote_id', 'quote_number', 'category', 'category_ref_no', 'client_name',
  'project_name', 'place', 'quote_date', 'designer_name', 'rounded_total', 'grand_total', 'status',
  'approval_status', 'revision_option_id', 'edit_request', 'is_locked', 'locked_by', 'saved_to_vault', 'created_at', 'updated_at', 'row_revision'];

function formatQuoteSummary(row, refNo) {
  const quote = formatFullQuotationRow(row, refNo);
  return Object.fromEntries(listFields.map(key => [key, quote[key]]));
}

router.get('/', (req, res) => {
  const summary = req.query?.view === 'summary';
  const columns = summary
    ? `id, quote_id, category, category_ref_no, client_name, project_name, place, quote_date,
       designer_name, rounded_total, grand_total, pre_tax_total, subtotal, status, approval_status,
       revision_option_id, edit_request, is_locked, locked_by, saved_to_vault, created_at, updated_at,
       CASE WHEN COALESCE(rounded_total, 0) = 0 THEN products END AS products`
    : '*';
  const query = `SELECT ${columns}, xmin::text AS row_revision FROM quotations ORDER BY NULLIF(REGEXP_REPLACE(COALESCE(quote_id, ''), '[^0-9]', '', 'g'), '')::BIGINT DESC NULLS LAST, id DESC`;
  db.all(
    query,
    [],
    (err, rows) => {
      if (err) {
        console.error('Error fetching quotations:', err);
        return res.status(500).json({ error: 'Database query error' });
      }
      const formatted = attachCategoryRefNumbers(rows || [], summary ? formatQuoteSummary : formatFullQuotationRow);
      res.json(formatted);
    }
  );
});

// GET /api/quotes/:id or /api/saved-quotes/:id - Fetch single quotation with full details
router.get('/:id', (req, res) => {
  const { id } = req.params;
  db.all('SELECT id, quote_id, category, category_ref_no FROM quotations ORDER BY id ASC', [], (err, rows) => {
    if (err) return res.status(500).json({ error: 'Database query error' });
    const refs = attachCategoryRefNumbers(rows, (row, category_ref_no) => ({ ...row, category_ref_no }));
    const match = refs.find(row => String(row.quote_id || `Q-${row.id}`) === id)
      || refs.find(row => row.category_ref_no === id || String(row.id) === id);
    if (!match) return res.status(404).json({ error: 'Quotation not found' });
    db.get('SELECT *, xmin::text AS row_revision FROM quotations WHERE id = ?', [match.id], (error, row) => {
      if (error) return res.status(500).json({ error: 'Database query error' });
      if (!row) return res.status(404).json({ error: 'Quotation not found' });
      res.json(formatFullQuotationRow(row, match.category_ref_no));
    });
  });
});

// POST /api/quotes or /api/saved-quotes - Save or update quotation
router.post('/', async (req, res) => {
  const payload = req.body || {};
  // If payload has nested quote_data, merge it with payload so all properties are available
  let qData = payload.quote_data && typeof payload.quote_data === 'object' && Object.keys(payload.quote_data).length > 0
    ? { ...payload.quote_data, ...payload }
    : payload;

  const hasProductEstimate = Array.isArray(qData.products) && qData.products.some(product =>
    Array.isArray(product?.material_items) || Array.isArray(product?.frame_items) || product?.expenses != null);
  if (hasProductEstimate) {
    try {
      const { recalculateQuoteTotals } = await import('../../client/src/utils/productUtils.js');
      qData = recalculateQuoteTotals(qData);
    } catch {
      return res.status(400).json({ error: 'Unable to calculate the submitted quotation.' });
    }
  }

  const quote_id = qData.quote_id || qData.quote_number || `Q-${Date.now().toString().slice(-6)}`;
  const isEstimatorForward = qData.is_estimator_forward === true && qData.is_autosave !== true;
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
  const indexedProduct = qData.products?.[qData.activeProductIndex ?? 0];
  const profit_percent = parseFloat(indexedProduct?.profit_percent ?? qData.profit_percent ?? 40);
  const profit_amount = parseFloat(qData.profit_amount) || 0;
  const pre_tax_total = parseFloat(qData.pre_tax_total) || 0;
  const tax_percent = parseFloat(qData.gst_percent ?? qData.tax_percent ?? 18);
  const tax_amount = parseFloat(qData.gst_amount ?? qData.tax_amount) || 0;
  const frame_items = Array.isArray(qData.frame_items) ? qData.frame_items : [];
  const frame_total = parseFloat(qData.frame_total) || 0;
  let grand_total = parseFloat(qData.grand_total) || 0;
  let rounded_total = parseFloat(qData.rounded_total) || 0;
  const terms_conditions = qData.terms_conditions || '';
  const status = isEstimatorForward ? 'Forwarded to Front Office' : (qData.status || 'Designer Part');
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

  if (!hasProductEstimate && rounded_total === 0 && products.length > 0) {
    rounded_total = products.reduce((acc, p) => {
      return acc + (parseFloat(p.amount) || parseFloat(p.rounded_total) || Math.round(parseFloat(p.grand_total) || 0));
    }, 0);
  }
  if (!hasProductEstimate && rounded_total === 0) {
    rounded_total = Math.round(pre_tax_total || subtotal || 0);
  }
  if (!hasProductEstimate && grand_total === 0) {
    grand_total = rounded_total > 0 ? rounded_total : (pre_tax_total || 0);
  }

  const prodJson = JSON.stringify(products);
  const matJson = JSON.stringify(material_items);
  const expJson = JSON.stringify(expenses);
  const imgJson = JSON.stringify(images);
  const frameJson = JSON.stringify(frame_items);
  const quotationLineItemsJson = Array.isArray(qData.quotation_line_items) ? JSON.stringify(qData.quotation_line_items) : (qData.quotation_line_items || null);

  let options = Array.isArray(qData.options) && qData.options.length > 0 ? qData.options : null;
  let active_option_index = typeof qData.activeOptionIndex === 'number'
    ? qData.activeOptionIndex
    : (typeof qData.active_option_index === 'number' ? qData.active_option_index : 0);

  const approval_status = qData.approval_status !== undefined ? qData.approval_status : null;
  const approved_by = qData.approved_by !== undefined ? qData.approved_by : null;
  const approved_at = qData.approved_at !== undefined ? qData.approved_at : null;
  const approval_notes = qData.approval_notes !== undefined ? qData.approval_notes : null;
  const ms_rate_mode = qData.ms_rate_mode || 'separate';

  if (options) {
    if (active_option_index >= 0 && active_option_index < options.length) {
      options[active_option_index] = {
        ...options[active_option_index],
        ...getOptionSettings(qData),
        products: products,
        rounded_total: rounded_total,
        grand_total: grand_total,
        activeProductIndex: typeof qData.activeProductIndex === 'number' ? qData.activeProductIndex : 0,
        custom_adjustments: qData.custom_adjustments !== undefined ? qData.custom_adjustments : (options[active_option_index].custom_adjustments || []),
        custom_rounded_total: qData.custom_rounded_total !== undefined ? qData.custom_rounded_total : options[active_option_index].custom_rounded_total,
        quotation_line_items: qData.quotation_line_items !== undefined ? qData.quotation_line_items : (options[active_option_index].quotation_line_items || null)
      };
    }
  } else {
    options = [
      {
        id: 'opt_1',
        option_key: 'Option 1',
        title: 'Option 1',
        products: products,
        activeProductIndex: typeof qData.activeProductIndex === 'number' ? qData.activeProductIndex : 0,
        quotation_line_items: qData.quotation_line_items || null,
        custom_adjustments: qData.custom_adjustments || [],
        custom_rounded_total: qData.custom_rounded_total,
        rounded_total: rounded_total,
        grand_total: grand_total
      }
    ];
  }

  // Check if quote exists by quote_id or numeric row id
  const lookupQuery = 'SELECT *, xmin::text AS row_revision FROM quotations WHERE quote_id = ?';
  const lookupParams = [quote_id];

  db.get(lookupQuery, lookupParams, (err, existingRow) => {
    if (err) {
      console.error('Error checking quotation existence:', err);
      return res.status(500).json({ error: err.message });
    }

    if (existingRow) {
      if (qData.id != null && String(qData.id) !== String(existingRow.id)) {
        return res.status(409).json({ error: 'The quote ID belongs to a different quotation. Reload before saving.' });
      }
      if (qData.row_revision && String(qData.row_revision) !== existingRow.row_revision) {
        return res.status(409).json({ error: 'A newer revision exists. Reload this quotation before saving.' });
      }
      // Guard against updating locked quotations
      if (existingRow.is_locked) {
        return res.status(403).json({
          error: `Quotation #${quote_id} is locked by ${existingRow.locked_by || 'System Head'}. Unlock the quotation to make edits.`
        });
      }

      // Filing an approved document may only change its vault membership.
      if (qData.vault_only === true && existingRow.approval_status === 'approved') {
        if (!qData.row_revision) return res.status(409).json({ error: 'Reload the approved quotation before saving.' });
        if (existingRow.saved_to_vault) return res.json(formatFullQuotationRow(existingRow));
        return db.get(
          `UPDATE quotations SET saved_to_vault = 1
           WHERE id = ? AND xmin::text = ? AND approval_status = 'approved'
           RETURNING *, xmin::text AS row_revision`,
          [existingRow.id, existingRow.row_revision],
          (error, saved) => {
            if (error) return res.status(500).json({ error: 'Unable to add quotation to Saved Quotes.' });
            if (!saved) return res.status(409).json({ error: 'Quotation changed. Reload before saving.' });
            logQuotationActivity(quote_id, req.staff, 'SAVED', 'Added approved quotation to Saved Quotes.');
            return res.json(formatFullQuotationRow(saved));
          }
        );
      }
      if (qData.vault_only) return res.status(409).json({ error: 'Approval status changed. Reload before saving.' });

      if (existingRow.approval_status === 'approved') {
        return res.status(409).json({ error: 'Request a revision before editing an approved quotation.' });
      }

      const storedOptions = readStoredOptions(existingRow.options);
      const roundClientTotal = storedOptions.some(option => option?.round_client_total === true);
      const scoped = Boolean(existingRow.revision_option_id);
      if (scoped) {
        if (!qData.row_revision) {
          return res.status(409).json({ error: 'Reload the quotation before saving this option revision.' });
        }
        const savedOptions = storedOptions.length ? storedOptions : formatFullQuotationRow(existingRow).options;
        const optionIds = savedOptions.map((option, index) => String(option.id || `opt_${index + 1}`));
        const editableIds = new Set([existingRow.revision_option_id, ...(existingRow.additional_revision_option_ids || [])]);
        if (!editableIds.has(optionIds[active_option_index])) {
          return res.status(403).json({ error: 'Only the option requested for revision can be edited.' });
        }
        if (options.length !== optionIds.length || options.some((option, index) => String(option?.id) !== optionIds[index])) {
          return res.status(403).json({ error: 'Options cannot be added, removed, or reordered during an option revision.' });
        }
        // Keep locked options exactly as stored. Whole-quote recalculation can also change derived fields on those options.
        options = savedOptions.map((option, index) => editableIds.has(optionIds[index]) ? options[index] : option);
      }
      const optionsJson = JSON.stringify(options.map((option, index) =>
        !scoped || index === active_option_index ? { ...option, round_client_total: roundClientTotal } : option
      ));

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
          quotation_line_items = ?,
          options = ?,
          active_option_index = ?,
          quote_version = COALESCE(?, quote_version),
          quote_no = COALESCE(?, quote_no),
          saved_to_vault = CASE WHEN ? = 1 THEN 1 ELSE saved_to_vault END,
          approval_status = COALESCE(?, approval_status),
          approved_by = COALESCE(?, approved_by),
          approved_at = COALESCE(?, approved_at),
          approval_notes = COALESCE(?, approval_notes),
          ms_rate_mode = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND xmin::text = ? AND COALESCE(is_locked, 0) = 0
        RETURNING *, xmin::text AS row_revision
      `;

      const nextVersion = isEstimatorForward ? (Number(existingRow.quote_version) || 0) + 1 : null;
      const quoteNo = isEstimatorForward
        ? `${String(existingRow.quote_id).split('-').pop()}-V${nextVersion}`
        : !scoped && Number(qData.quote_version || 0) === Number(existingRow.quote_version || 0)
          ? (qData.quote_no ?? null)
          : null;
      const finalApprovalStatus = isEstimatorForward ? 'pending' : existingRow.approval_status;
      const finalApprovedBy = existingRow.approved_by;
      const finalApprovedAt = existingRow.approved_at;
      const finalApprovalNotes = existingRow.approval_notes;

      db.run(updateQuery, [
        scoped ? existingRow.project_name : project_name,
        scoped ? existingRow.specification : specification,
        scoped ? existingRow.work_description : work_description,
        scoped ? existingRow.client_name : client_name,
        scoped ? existingRow.contact_number : contact_number,
        scoped ? existingRow.place : place,
        scoped ? existingRow.site_address : site_address,
        scoped ? existingRow.quote_date : quote_date,
        scoped ? existingRow.designer_name : designer_name,
        scoped ? existingRow.estimator_name : estimator_name,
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
        scoped ? existingRow.terms_conditions : terms_conditions,
        status,
        scoped ? existingRow.category : category,
        scoped ? null : category_ref_no,
        quotationLineItemsJson,
        optionsJson,
        active_option_index,
        nextVersion,
        quoteNo,
        req.body.saved_to_vault ? 1 : 0,
        finalApprovalStatus,
        finalApprovedBy,
        finalApprovedAt,
        finalApprovalNotes,
        ms_rate_mode,
        existingRow.id, existingRow.row_revision
      ], function(uErr) {
        if (uErr) {
          console.error('Error updating quotation:', uErr);
          return res.status(500).json({ error: uErr.message });
        }

        if (!this.changes) return res.status(409).json({ error: 'Quotation changed while saving. Reload before retrying.' });

        // Record audit activity log for update (skip logging on continuous background autosaves unless status changed)
        const userObj = req.staff;
        let actSummary = `Updated estimate details`;
        let actType = 'EDITED';
        if (isEstimatorForward) {
          actSummary = `Forwarded ${quoteNo} for approval (Total: ₹${(rounded_total || grand_total || 0).toLocaleString('en-IN')})`;
          actType = 'STATUS_CHANGE';
        } else if (status && status !== existingRow.status) {
          actSummary = `Workflow progressed: "${status}" (Total: ₹${(rounded_total || grand_total || 0).toLocaleString('en-IN')})`;
          actType = 'STATUS_CHANGE';
        } else {
          const prodCount = products.length || 1;
          const matCount = material_items.length || 0;
          actSummary = `Updated estimate (${prodCount} product(s), ${matCount} materials, margin: ${profit_percent}%). Quoted total: ₹${(rounded_total || grand_total || 0).toLocaleString('en-IN')}`;
        }
        
        if (!qData.is_autosave || (status && status !== existingRow.status)) {
          logQuotationActivity(quote_id, userObj, actType, actSummary, {
            rounded_total,
            profit_percent,
            status,
            project_name,
            client_name
          });
        }

        // Auto-persist any custom materials used in the quotation
        autoPersistCustomMaterialsFromQuote(material_items, frame_items, products);

        // Return the exact version committed by this write, even if a second
        // editor saves immediately afterwards.
        res.json(formatFullQuotationRow(this.row));
      });
    } else {
      if (qData.row_revision || qData.vault_only || isEstimatorForward) {
        return res.status(409).json({ error: 'The original quotation could not be found. Reload the quotation list.' });
      }
      // Insert new quote
      const optionsJson = JSON.stringify(options.map(option => ({ ...option, round_client_total: true })));
      const insertQuery = `
        INSERT INTO quotations (
          quote_id, project_name, specification, work_description, client_name, contact_number, place, site_address, quote_date,
          designer_name, estimator_name, mockup_image, images, products, material_items, material_total,
          expenses, expenses_total, subtotal, profit_percent, profit_amount,
          pre_tax_total, tax_percent, tax_amount, frame_items, frame_total, grand_total, rounded_total,
          terms_conditions, status, category, category_ref_no, quotation_line_items,
          options, active_option_index, approval_status, approved_by, approved_at, approval_notes, ms_rate_mode, saved_to_vault, quote_version, quote_no
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
        category_ref_no,
        quotationLineItemsJson,
        optionsJson,
        active_option_index,
        'pending',
        null,
        null,
        null,
        ms_rate_mode,
        req.body.saved_to_vault ? 1 : 0,
        req.body.quote_version || 0,
        req.body.quote_no || null
      ], function(iErr) {
        if (iErr) {
          console.error('Error inserting quotation:', iErr);
          return res.status(500).json({ error: iErr.message });
        }
        const newId = this.lastID;

        // Record audit activity log for creation
        const userObj = req.staff;
        logQuotationActivity(
          quote_id,
          userObj,
          'CREATED',
          `Created quotation #${quote_id} for ${client_name} (${project_name}). Quoted total: ₹${(rounded_total || grand_total || 0).toLocaleString('en-IN')}`,
          { rounded_total, client_name, project_name, status }
        );

        // Auto-persist any custom materials used in the quotation
        autoPersistCustomMaterialsFromQuote(material_items, frame_items, products);

        // Return newly inserted quote with full details and category ref number
        db.all("SELECT *, xmin::text AS row_revision FROM quotations ORDER BY id ASC", [], (fetchErr, allRows) => {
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
  const user = req.staff;
  const userName = (user.name || '').toString().toLowerCase();
  const userDes = (user.designation || '').toString().toLowerCase();

  // Strict check: Only Manoj P M (Managing Director & System Head) can lock quotations
  if (!userName.includes('manoj') && !userDes.includes('managing director') && !userDes.includes('system head')) {
    return res.status(403).json({ error: 'Access Restricted: Only Manoj P M (Managing Director & System Head) can lock quotations.' });
  }

  const locked_by = 'Manoj P M';
  const lock_reason = req.body.reason || 'Finalized and fixed';

  db.run(
    `UPDATE quotations 
     SET is_locked = 1, locked_by = ?, locked_at = CURRENT_TIMESTAMP, lock_reason = ? 
     WHERE quote_id = ?`,
    [locked_by, lock_reason, quoteId],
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

      db.get("SELECT *, xmin::text AS row_revision FROM quotations WHERE quote_id = ?", [quoteId], (fErr, row) => {
        if (fErr || !row) return res.json({ success: true, is_locked: 1, locked_by });
        res.json(formatFullQuotationRow(row));
      });
    }
  );
});

// POST /api/quotes/:id/unlock - Unlock quotation to allow edits (Restricted to Manoj P M)
router.post('/:id/unlock', (req, res) => {
  const quoteId = req.params.id;
  const user = req.staff;
  const userName = (user.name || '').toString().toLowerCase();
  const userDes = (user.designation || '').toString().toLowerCase();

  // Strict check: Only Manoj P M (Managing Director & System Head) can unlock quotations
  if (!userName.includes('manoj') && !userDes.includes('managing director') && !userDes.includes('system head')) {
    return res.status(403).json({ error: 'Access Restricted: Only Manoj P M (Managing Director & System Head) can unlock quotations.' });
  }

  const unlocked_by = 'Manoj P M';

  db.run(
    `UPDATE quotations 
     SET is_locked = 0, locked_by = NULL, locked_at = NULL, lock_reason = NULL 
     WHERE quote_id = ?`,
    [quoteId],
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

      db.get("SELECT *, xmin::text AS row_revision FROM quotations WHERE quote_id = ?", [quoteId], (fErr, row) => {
        if (fErr || !row) return res.json({ success: true, is_locked: 0 });
        res.json(formatFullQuotationRow(row));
      });
    }
  );
});

function isAuthorizedApprover(user) {
  if (!user) return false;
  const name = (user.name || user.username || user.user_name || '').toString().toLowerCase();
  const desig = (user.designation || '').toString().toLowerCase();
  const dept = (user.department || '').toString().toLowerCase();
  return (
    name.includes('manoj') ||
    name.includes('shinod') ||
    name.includes('anish') ||
    name.includes('manu') ||
    desig.includes('managing director') ||
    desig.includes('system head') ||
    desig.includes('developer') ||
    desig.includes('system admin') ||
    dept === 'admin'
  );
}

// POST /api/quotes/:id/approve - Approve quotation from Estimator Part (Manoj P M, Shinod N T, Anish Kumar M K, Manu Mahesh)
router.post('/:id/approve', async (req, res) => {
  const quoteId = req.params.id;
  const user = req.staff;

  if (!isAuthorizedApprover(user)) {
    return res.status(403).json({
      error: 'Access Restricted: Approval is required from Manoj P M, Shinod N T, Anish Kumar M K, or Manu Mahesh.'
    });
  }

  const revision = req.body.row_revision;
  if (!revision) return res.status(409).json({ error: 'Reload and review the saved revision before approving.' });
  try {
    const { rows: [row] } = await db.pool.query(
      'SELECT *, xmin::text AS row_revision FROM quotations WHERE quote_id = $1',
      [quoteId]
    );
    if (!row) return res.status(404).json({ error: 'Quotation not found.' });
    if (String(revision) !== row.row_revision) {
      return res.status(409).json({ error: 'The quotation changed. Reload and review it before approving.' });
    }
    if (row.revision_option_id && row.approval_status !== 'pending') {
      return res.status(409).json({ error: 'Forward the revised option for approval first.' });
    }
    if (row.edit_request && !row.revision_option_id) {
      return res.status(409).json({ error: 'Resolve the pending edit request first.' });
    }
  } catch {
    return res.status(503).json({ error: 'Unable to verify the saved quotation.' });
  }

  const approved_by = user.name || req.body.approved_by || 'Management';
  const notes = req.body.notes || 'Approved for Client Quotation release';

  return db.get(
    `UPDATE quotations 
     SET approval_status = 'approved',
         revision_option_id = NULL,
         additional_revision_option_ids = '[]'::jsonb,
         approved_by = ?,
         approved_at = CURRENT_TIMESTAMP,
         approval_notes = ?,
         updated_at = CURRENT_TIMESTAMP
     WHERE quote_id = ? AND xmin::text = ?
     RETURNING *, xmin::text AS row_revision`,
    [approved_by, notes, quoteId, String(revision)],
    (err, saved) => {
      if (err) {
        console.error('Error approving quotation:', err);
        return res.status(500).json({ error: err.message });
      }
      if (!saved) {
        return res.status(409).json({ error: 'The quotation changed while approving. Reload and try again.' });
      }

      logQuotationActivity(
        quoteId,
        user,
        'APPROVED',
        `Quotation #${quoteId} was authorized & approved by ${approved_by}. Client Quotation is now released. Note: ${notes}`
      );

      return res.json(formatFullQuotationRow(saved));
    }
  );
});

// Request editing of a read-only option, or resolve a pending request.
router.post('/:id/edit-request', async (req, res) => {
  const quoteId = req.params.id;
  const user = req.staff;
  const { action, row_revision: revision, option_id: optionId } = req.body || {};
  if (!['request', 'grant', 'decline'].includes(action)) {
    return res.status(400).json({ error: 'Invalid edit request action.' });
  }
  const approver = isAuthorizedApprover(user);
  const grant = action === 'grant' || (action === 'request' && approver);
  if (action !== 'request' && !approver) {
    return res.status(403).json({ error: 'Only an approver can decide edit requests.' });
  }
  if (!revision) return res.status(409).json({ error: 'Reload the quotation before continuing.' });

  try {
    const { rows: [row] } = await db.pool.query(
      'SELECT *, xmin::text AS row_revision FROM quotations WHERE quote_id = $1', [quoteId]
    );
    if (!row) return res.status(404).json({ error: 'Quotation not found.' });
    if (row.row_revision !== String(revision)) {
      return res.status(409).json({ error: 'The quotation changed. Reload before continuing.' });
    }
    if (action === 'request' && row.approval_status !== 'approved' && !row.revision_option_id) {
      return res.status(409).json({ error: 'Only read-only quotation options can receive edit requests.' });
    }
    if (action === 'grant' && row.approval_status !== 'approved' && !row.revision_option_id) {
      return res.status(409).json({ error: 'The quotation is no longer eligible for this edit request.' });
    }
    if (row.is_locked && action !== 'decline') {
      return res.status(403).json({ error: 'Unlock the quotation before continuing.' });
    }
    const pending = row.edit_request;
    if (action === 'request' && pending && !grant) {
      return res.status(409).json({ error: 'An edit request is already pending.' });
    }
    if (action !== 'request' && !pending) {
      return res.status(409).json({ error: 'There is no pending edit request.' });
    }
    const targetId = action === 'request' ? optionId : pending.option_id;
    const editableIds = new Set([row.revision_option_id, ...(row.additional_revision_option_ids || [])]);
    if (editableIds.has(targetId) && action !== 'decline') {
      return res.status(409).json({ error: 'This option is already open for editing.' });
    }
    const options = formatFullQuotationRow(row).options;
    const index = options.findIndex(option => String(option.id) === targetId);
    if (index < 0 || options.filter(option => String(option.id) === targetId).length !== 1) {
      return res.status(400).json({ error: 'Select a valid quotation option.' });
    }
    const request = action === 'request' ? {
      option_id: targetId,
      requested_by: user.name || user.username || 'Staff',
      requested_at: new Date().toISOString(),
      notes: String(req.body.notes || '').trim() || 'Estimate editing requested'
    } : pending;
    const keepPending = grant && pending && pending.option_id !== targetId;
    const effectiveAction = grant ? 'grant' : action;
    const changes = grant
      ? `edit_request = ${keepPending ? 'edit_request' : 'NULL'}, approval_status = 'rejected', revision_option_id = ?, additional_revision_option_ids = ?::jsonb, approved_by = NULL, approved_at = NULL, approval_notes = ?, status = 'Estimator Part'`
      : 'edit_request = ?::jsonb';
    const primary = row.revision_option_id || targetId;
    const additional = [...editableIds].filter(id => id && id !== primary);
    if (grant && targetId !== primary) additional.push(targetId);
    const values = grant ? [primary, JSON.stringify(additional), request.notes] : [action === 'request' ? JSON.stringify(request) : null];
    const label = { request: 'Edit requested', grant: 'Editing granted', decline: 'Edit request declined' }[effectiveAction];
    return db.get(
      `UPDATE quotations SET ${changes}, updated_at = CURRENT_TIMESTAMP
       WHERE quote_id = ? AND xmin::text = ?
       RETURNING *, xmin::text AS row_revision`,
      [...values, quoteId, String(revision)],
      (error, saved) => {
        if (error) return res.status(500).json({ error: 'Unable to process edit request.' });
        if (!saved) return res.status(409).json({ error: 'The quotation changed. Reload before continuing.' });
        logQuotationActivity(quoteId, user, { request: 'EDIT_REQUESTED', grant: 'EDIT_GRANTED', decline: 'EDIT_DECLINED' }[effectiveAction],
          `${label} for Option ${index + 1} (${options[index].title}): ${request.notes}`, { ...request, automatically_granted: grant && action === 'request' });
        return res.json(formatFullQuotationRow(saved));
      }
    );
  } catch (error) {
    console.error('Error processing edit request:', error);
    return res.status(500).json({ error: 'Unable to process edit request.' });
  }
});

// POST /api/quotes/:id/reject - Request revision / send back to Estimator Part
router.post('/:id/reject', async (req, res) => {
  const quoteId = req.params.id;
  const user = req.staff;

  if (!isAuthorizedApprover(user)) {
    return res.status(403).json({
      error: 'Access Restricted: Only Manoj P M, Shinod N T, Anish Kumar M K, or Manu Mahesh can request revisions.'
    });
  }

  const { option_id: optionId, row_revision: revision } = req.body;
  if (typeof optionId !== 'string' || !optionId) {
    return res.status(400).json({ error: 'Select an option to revise.' });
  }
  if (!revision) return res.status(409).json({ error: 'Reload the quotation before requesting a revision.' });

  try {
    const { rows: [row] } = await db.pool.query(
      'SELECT *, xmin::text AS row_revision FROM quotations WHERE quote_id = $1', [quoteId]
    );
    if (!row) return res.status(404).json({ error: 'Quotation not found.' });
    if (row.row_revision !== String(revision)) {
      return res.status(409).json({ error: 'The quotation changed. Reload before requesting a revision.' });
    }
    if (row.is_locked) return res.status(403).json({ error: 'Unlock the quotation before requesting a revision.' });
    if (row.approval_status === 'approved') {
      return res.status(409).json({ error: 'Request editing and have an approver grant permission first.' });
    }
    if (row.revision_option_id && row.revision_option_id !== optionId && !(row.additional_revision_option_ids || []).includes(optionId)) {
      return res.status(409).json({ error: 'Complete the current option revision before starting another.' });
    }
    const options = formatFullQuotationRow(row).options;
    const optionIndex = options.findIndex(option => String(option.id) === optionId);
    if (optionIndex < 0 || options.filter(option => String(option.id) === optionId).length !== 1) {
      return res.status(400).json({ error: 'Select a valid quotation option.' });
    }
    const notes = req.body.notes || 'Revision requested. Returned to Estimator Part.';
    return db.get(
      `UPDATE quotations
       SET approval_status = 'rejected',
           revision_option_id = ?,
           approved_by = NULL,
           approved_at = NULL,
           approval_notes = ?,
           status = 'Estimator Part',
           updated_at = CURRENT_TIMESTAMP
       WHERE quote_id = ? AND xmin::text = ? AND COALESCE(is_locked, 0) = 0
       RETURNING *, xmin::text AS row_revision`,
      [row.revision_option_id || optionId, notes, quoteId, String(revision)],
      (error, saved) => {
        if (error) return res.status(500).json({ error: 'Unable to request an option revision.' });
        if (!saved) return res.status(409).json({ error: 'The quotation changed. Reload before requesting a revision.' });
        logQuotationActivity(
          quoteId, user, 'REVISION_REQUESTED',
          `Revision requested for Option ${optionIndex + 1} (${options[optionIndex].title}): ${notes}`,
          { option_id: optionId }
        );
        return res.json(formatFullQuotationRow(saved));
      }
    );
  } catch (error) {
    console.error('Error requesting an option revision:', error);
    return res.status(500).json({ error: 'Unable to request an option revision.' });
  }
});

// POST /api/quotes/:id/options - Add a new option (even on an approved quotation, scoped via revision_option_id)
router.post('/:id/options', async (req, res) => {
  const quoteId = req.params.id;
  const user = req.staff;
  const { option: rawOption, insertAfterIndex, row_revision: revision } = req.body || {};

  if (!rawOption || typeof rawOption !== 'object') {
    return res.status(400).json({ error: 'Valid option data is required.' });
  }
  if (!revision) {
    return res.status(409).json({ error: 'Reload the quotation before adding an option.' });
  }

  try {
    const { rows: [row] } = await db.pool.query(
      'SELECT *, xmin::text AS row_revision FROM quotations WHERE quote_id = $1',
      [quoteId]
    );
    if (!row) return res.status(404).json({ error: 'Quotation not found.' });
    if (row.row_revision !== String(revision)) {
      return res.status(409).json({ error: 'The quotation changed. Reload before adding an option.' });
    }
    if (row.is_locked) {
      return res.status(403).json({ error: 'Unlock the quotation before adding an option.' });
    }
    if (row.edit_request) {
      return res.status(409).json({ error: 'Resolve the pending edit request before adding another option.' });
    }

    const storedOptions = readStoredOptions(row.options);
    const savedOptions = storedOptions.length ? storedOptions : formatFullQuotationRow(row).options;
    const existingIds = new Set(savedOptions.map((o, idx) => String(o?.id || `opt_${idx + 1}`)));
    const roundClientTotal = savedOptions.some(o => o?.round_client_total === true);

    let optionId = rawOption.id ? String(rawOption.id) : '';
    if (!optionId || existingIds.has(optionId)) {
      optionId = `opt_${Date.now()}_${savedOptions.length + 1}`;
      while (existingIds.has(optionId)) {
        optionId = `opt_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
      }
    }

    const newOption = {
      ...rawOption,
      id: optionId,
      option_key: rawOption.option_key || `Option ${savedOptions.length + 1}`,
      title: (rawOption.title && String(rawOption.title).trim()) || `Option ${savedOptions.length + 1}`,
      round_client_total: roundClientTotal
    };

    const nextOptions = [...savedOptions];
    const hasInsertPos = Number.isInteger(insertAfterIndex) && insertAfterIndex >= 0 && insertAfterIndex < savedOptions.length;
    const insertedIndex = hasInsertPos ? insertAfterIndex + 1 : savedOptions.length;
    nextOptions.splice(insertedIndex, 0, newOption);

    const wasApproved = row.approval_status === 'approved';
    const hasOpenRevision = Boolean(row.revision_option_id);
    const scopedRevision = wasApproved || hasOpenRevision;
    const existingEditableIds = new Set([row.revision_option_id, ...(row.additional_revision_option_ids || [])].filter(Boolean));
    const nextRevisionOptionId = scopedRevision ? (row.revision_option_id || optionId) : null;
    const nextAdditionalRevisionOptionIds = scopedRevision
      ? [...new Set([...existingEditableIds, optionId].filter(id => id && id !== nextRevisionOptionId))]
      : (row.additional_revision_option_ids || []);
    const nextApprovalStatus = scopedRevision ? 'rejected' : row.approval_status;
    const nextApprovedBy = scopedRevision ? null : row.approved_by;
    const nextApprovedAt = scopedRevision ? null : row.approved_at;
    const nextApprovalNotes = scopedRevision
      ? `New option "${newOption.title}" added after approval. Forward for approval when ready.`
      : row.approval_notes;
    const nextStatus = (wasApproved || (hasOpenRevision && row.approval_status === 'pending'))
      ? (user?.department === 'Designers' ? 'Designer Part' : 'Estimator Part')
      : row.status;

    return db.get(
      `UPDATE quotations
       SET options = ?,
           active_option_index = ?,
           revision_option_id = ?,
           approval_status = ?,
           approved_by = ?,
           approved_at = ?,
           approval_notes = ?,
           status = ?,
           additional_revision_option_ids = ?::jsonb,
           updated_at = CURRENT_TIMESTAMP
       WHERE quote_id = ? AND xmin::text = ? AND COALESCE(is_locked, 0) = 0
       RETURNING *, xmin::text AS row_revision`,
      [
        JSON.stringify(nextOptions),
        insertedIndex,
        nextRevisionOptionId,
        nextApprovalStatus,
        nextApprovedBy,
        nextApprovedAt,
        nextApprovalNotes,
        nextStatus,
        JSON.stringify(nextAdditionalRevisionOptionIds),
        quoteId,
        String(revision)
      ],
      (error, saved) => {
        if (error) return res.status(500).json({ error: 'Unable to add quotation option.' });
        if (!saved) return res.status(409).json({ error: 'The quotation changed. Reload before adding an option.' });
        logQuotationActivity(
          quoteId,
          user,
          'OPTION_ADDED',
          `Added Option ${insertedIndex + 1} (${newOption.title})${scopedRevision ? ' after approval' : ''}`,
          { option_id: optionId, after_approval: scopedRevision }
        );
        return res.json(formatFullQuotationRow(saved));
      }
    );
  } catch (error) {
    console.error('Error adding quotation option:', error);
    return res.status(500).json({ error: 'Unable to add quotation option.' });
  }
});

// Only options added since the last approval may be removed during a scoped revision.
async function getRevisionDeletionScope(row) {
  const options = formatFullQuotationRow(row).options;
  if (row.is_locked || !row.revision_option_id || options.length <= 1) return { ids: [] };
  const { rows: [version] } = await db.pool.query(
    `SELECT snapshot FROM quotation_versions WHERE quotation_id = $1
     AND operation <> 'DELETE' AND snapshot->>'approval_status' = 'approved'
     ORDER BY version DESC LIMIT 1`, [row.id]
  );
  if (!version?.snapshot) return { ids: [] };
  const approved = formatFullQuotationRow(version.snapshot);
  const approvedIds = new Set(approved.options.map(option => String(option.id)));
  const editableIds = new Set([row.revision_option_id, ...(row.additional_revision_option_ids || [])]);
  return {
    approved: version.snapshot,
    ids: options.map(option => String(option.id)).filter(id => editableIds.has(id) && !approvedIds.has(id))
  };
}

router.get('/:id/options/deletable', async (req, res) => {
  try {
    const { rows: [row] } = await db.pool.query('SELECT * FROM quotations WHERE quote_id = $1', [req.params.id]);
    if (!row) return res.status(404).json({ error: 'Quotation not found.' });
    const { ids } = await getRevisionDeletionScope(row);
    return res.json({ ids });
  } catch (error) {
    console.error('Error checking removable options:', error);
    return res.status(500).json({ error: 'Unable to check removable options.' });
  }
});

router.delete('/:id/options/:optionId', async (req, res) => {
  const { id, optionId } = req.params;
  try {
    const { rows: [row] } = await db.pool.query(
      'SELECT *, xmin::text AS row_revision FROM quotations WHERE quote_id = $1', [id]
    );
    if (!row) return res.status(404).json({ error: 'Quotation not found.' });
    if (!req.body?.row_revision || String(req.body.row_revision) !== row.row_revision) {
      return res.status(409).json({ error: 'Reload the quotation before deleting an option.' });
    }
    const { ids, approved } = await getRevisionDeletionScope(row);
    if (!ids.includes(optionId)) {
      return res.status(403).json({ error: 'Only unapproved new options can be deleted during a revision.' });
    }
    const quote = formatFullQuotationRow(row);
    const removed = quote.options.find(option => String(option.id) === optionId);
    const options = quote.options.filter(option => String(option.id) !== optionId);
    const storedOptions = readStoredOptions(row.options);
    const remainingOptions = storedOptions.filter(option => String(option.id) !== optionId);
    const remainingRevisionIds = [row.revision_option_id, ...(row.additional_revision_option_ids || [])].filter(id => id && id !== optionId);
    const restoreApproval = remainingRevisionIds.length === 0;
    const activeId = restoreApproval
      ? formatFullQuotationRow(approved).options[approved.active_option_index || 0]?.id
      : remainingRevisionIds[0];
    const activeIndex = Math.max(0, options.findIndex(option => String(option.id) === String(activeId)));
    const { viewQuoteOption } = await import('../../client/src/utils/optionRevision.js');
    const selected = viewQuoteOption({ ...quote, options }, activeIndex);
    const changes = {
      options: JSON.stringify(remainingOptions),
      active_option_index: activeIndex,
      revision_option_id: remainingRevisionIds[0] || null,
      additional_revision_option_ids: JSON.stringify(remainingRevisionIds.slice(1)),
      edit_request: !row.edit_request || row.edit_request.option_id === optionId ? null : JSON.stringify(row.edit_request),
      approval_status: restoreApproval ? 'approved' : 'rejected',
      approved_by: restoreApproval ? approved.approved_by : null,
      approved_at: restoreApproval ? approved.approved_at : null,
      approval_notes: restoreApproval ? approved.approval_notes : row.approval_notes,
      status: restoreApproval ? approved.status : row.approval_status === 'pending' ? 'Estimator Part' : row.status,
      ms_rate_mode: selected.ms_rate_mode || 'separate',
      tax_percent: selected.gst_percent ?? 18,
      tax_amount: selected.gst_amount ?? 0
    };
    for (const key of ['products', 'material_items', 'expenses', 'images', 'frame_items', 'frame_images', 'quotation_line_items']) {
      if (key in row) changes[key] = JSON.stringify(selected[key] ?? (key === 'expenses' || key === 'images' ? {} : []));
    }
    for (const key of ['material_total', 'expenses_total', 'subtotal', 'profit_percent', 'profit_amount', 'pre_tax_total', 'frame_total', 'grand_total', 'rounded_total', 'mockup_image']) {
      if (key in row) changes[key] = selected[key] ?? row[key];
    }
    const assignments = Object.keys(changes).map(key => `${key} = ?`).join(', ');
    return db.get(
      `UPDATE quotations SET ${assignments}, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND xmin::text = ? AND COALESCE(is_locked, 0) = 0
       RETURNING *, xmin::text AS row_revision`,
      [...Object.values(changes), row.id, row.row_revision],
      (error, saved) => {
        if (error) {
          console.error('Error deleting option:', error);
          return res.status(500).json({ error: 'Unable to delete quotation option.' });
        }
        if (!saved) return res.status(409).json({ error: 'Quotation changed. Reload before deleting an option.' });
        logQuotationActivity(id, req.staff, 'OPTION_DELETED', `Deleted unapproved option "${removed.title}"`, { option_id: optionId });
        return res.json(formatFullQuotationRow(saved));
      }
    );
  } catch (error) {
    console.error('Error deleting option:', error);
    return res.status(500).json({ error: 'Unable to delete quotation option.' });
  }
});

router.get('/:id/versions', quoteVersions.versions);
router.get('/:id/versions/:version', (req, res) => quoteVersions.savedVersion(req, res, formatFullQuotationRow));
router.get('/:id/history/:eventId', (req, res) => quoteVersions.eventVersion(req, res, formatFullQuotationRow));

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

// Filing is independent of quote content, approval, and edit locks.
router.patch('/:id/vault', (req, res) => {
  const { saved_to_vault } = req.body;
  if (typeof saved_to_vault !== 'boolean') {
    return res.status(400).json({ error: 'Specify whether the quotation belongs in Saved Quotes.' });
  }
  const id = req.params.id;
  const membership = Number(saved_to_vault);
  return db.get(
    `UPDATE quotations SET saved_to_vault = ?
     WHERE id::text = ? AND COALESCE(saved_to_vault, 0) <> ?
     RETURNING id, quote_id, saved_to_vault, xmin::text AS row_revision`,
    [membership, id, membership],
    (error, row) => {
      if (error) return res.status(500).json({ error: 'Unable to update Saved Quotes.' });
      if (row) {
        logQuotationActivity(row.quote_id, req.staff, saved_to_vault ? 'SAVED' : 'UNFILED',
          saved_to_vault ? 'Added quotation to Saved Quotes.' : 'Removed quotation from Saved Quotes.');
        return res.json({ ...row, saved_to_vault });
      }
      return db.get(
        'SELECT id, quote_id, saved_to_vault, xmin::text AS row_revision FROM quotations WHERE id::text = ?',
        [id],
        (lookupError, existing) => {
          if (lookupError) return res.status(500).json({ error: 'Unable to verify Saved Quotes membership.' });
          if (!existing) return res.status(404).json({ error: 'Quotation not found.' });
          if (Boolean(existing.saved_to_vault) !== saved_to_vault) {
            return res.status(409).json({ error: 'Saved Quotes changed. Please try again.' });
          }
          return res.json({ ...existing, saved_to_vault });
        }
      );
    }
  );
});

// DELETE /api/quotes/:id - Delete quotation
router.delete('/:id', (req, res) => {
  if (req.baseUrl === '/api/saved-quotes') {
    return res.status(405).json({ error: 'Refresh Saved Quotes and use Remove from Saved Quotes.' });
  }
  const { id } = req.params;

  db.get("SELECT *, xmin::text AS row_revision FROM quotations WHERE id::text = ? OR quote_id = ? ORDER BY (id::text = ?) DESC LIMIT 1", [id, id, id], (chkErr, row) => {
    if (chkErr) {
      console.error('Error checking lock status before delete:', chkErr);
      return res.status(500).json({ error: chkErr.message });
    }
    if (!row) return res.status(404).json({ error: 'Quotation not found.' });
    if (row.is_locked) {
      return res.status(403).json({
        error: `Cannot delete locked quotation #${row.quote_id || id} (Locked by ${row.locked_by || 'System Head'}). Please unlock it first.`
      });
    }

    if (row.revision_option_id && !isAuthorizedApprover(req.staff)) {
      return res.status(403).json({ error: 'Only an approver can delete a quotation with an open option revision.' });
    }
    db.run("DELETE FROM quotations WHERE id = ? AND xmin::text = ? AND COALESCE(is_locked, 0) = 0", [row.id, row.row_revision], function(err) {
      if (err) {
        console.error('Error deleting quotation:', err);
        return res.status(500).json({ error: err.message });
      }
      if (!this.changes) return res.status(409).json({ error: 'Quotation changed while deleting.' });
      const now = Date.now();
      for (const [key, entry] of deletedQuotes) {
        if (entry.expires <= now) deletedQuotes.delete(key);
      }
      deletedQuotes.set(row.id, { row, staffId: req.staff.id, expires: now + restoreWindowMs });
      // Also cleanup saved_quotations table if present
      db.run("DELETE FROM saved_quotations WHERE id = ? OR quote_number = ?", [row.id, row.quote_id], () => {});
      res.json({
        success: true,
        message: `Quotation ${id} deleted successfully.`,
        deletedQuote: row || null
      });
    });
  });
});

// POST /api/quotes/restore - Restore a previously deleted quotation (for Undo)
router.post('/restore', (req, res) => {
  const restoreId = Number(req.body.quote?.id);
  const deleted = deletedQuotes.get(restoreId);
  if (!deleted || deleted.expires <= Date.now() || deleted.staffId !== req.staff.id) {
    return res.status(404).json({ error: 'No recent deletion to restore for this account.' });
  }
  const quote = deleted.row;

  db.all("PRAGMA table_info(quotations)", (err, columns) => {
    if (err || !columns) {
      return res.status(500).json({ error: 'Failed to inspect quotations schema.' });
    }
    const validCols = new Set(columns.map(c => c.name));
    const entries = Object.entries(quote).filter(([k, v]) => validCols.has(k) && v !== undefined);
    if (entries.length === 0) {
      return res.status(400).json({ error: 'No valid quotation columns provided.' });
    }

    const colNames = entries.map(([k]) => k);
    const placeholders = entries.map(() => '?').join(', ');
    const values = entries.map(([, v]) =>
      v !== null && typeof v === 'object' && !(v instanceof Date) ? JSON.stringify(v) : v
    );

    const sql = `INSERT INTO quotations (${colNames.join(', ')}) VALUES (${placeholders})`;
    db.run(sql, values, function(insertErr) {
      if (insertErr) {
        if (insertErr.code === '23505') return res.status(409).json({ error: 'A quotation already uses that identifier.' });
        console.error('Error restoring quotation:', insertErr);
        return res.status(500).json({ error: insertErr.message });
      }
      deletedQuotes.delete(restoreId);
      res.json({
        success: true,
        message: `Quotation #${quote.quote_id || quote.id} restored successfully.`,
        id: quote.id || this.lastID
      });
    });
  });
});

router.formatFullQuotationRow = formatFullQuotationRow;
module.exports = router;
