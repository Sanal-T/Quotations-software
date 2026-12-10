const db = require('../db');

function toArray(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === 'object') return Object.values(val);
  try {
    const parsed = JSON.parse(val);
    if (Array.isArray(parsed)) return parsed;
    if (typeof parsed === 'object' && parsed !== null) return Object.values(parsed);
  } catch (e) {}
  return [];
}

/**
 * Calculates average production costs for presets based on historical quotations
 * and preset template baseline values.
 */
function getPresetProductionCosts(callback) {
  db.all('SELECT * FROM presets', [], (err, presets) => {
    if (err) return callback(err);

    db.all('SELECT id, quote_id, project_name, client_name, quote_date, products, options FROM quotations ORDER BY quote_date, id', [], (err2, quotes) => {
      if (err2) return callback(err2);

      const products = [];
      (quotes || []).forEach(q => {
        let prods = [];
        try { prods = JSON.parse(q.products || '[]'); } catch (e) {}
        prods.forEach(p => {
          products.push({
            ...p,
            quote_db_id: q.id,
            quote_id: q.quote_id,
            project_name: q.project_name,
            client_name: q.client_name,
            quote_date: q.quote_date
          });
        });

        if (q.options) {
          try {
            const opts = JSON.parse(q.options || '[]');
            opts.forEach(opt => {
              (opt.products || []).forEach(p => {
            if (p.id && products.some(existing => existing.quote_db_id === q.id && existing.id === p.id)) return;
                products.push({
                  ...p,
                  quote_db_id: q.id,
                  quote_id: q.quote_id,
                  project_name: q.project_name,
                  client_name: q.client_name,
                  quote_date: q.quote_date,
                  option_name: opt.name
                });
              });
            });
          } catch (e) {}
        }
      });

      const stats = {};
      (presets || []).forEach(preset => {
        const pNorm = (preset.title || '').trim().toLowerCase();
        
        // Match product by explicit preset_id or preset_title or matching product title
        const matches = products.filter(p => {
          if (p.preset_id && String(p.preset_id) === String(preset.id)) return true;
          const titleNorm = (p.preset_title || p.title || '').trim().toLowerCase();
          if (!titleNorm) return false;
          return (
            titleNorm === pNorm ||
            titleNorm.startsWith(pNorm + ' ') ||
            titleNorm.startsWith(pNorm + ' -') ||
            titleNorm.startsWith(pNorm + '(') ||
            titleNorm.startsWith(pNorm + ' (')
          );
        });

        // Filter valid positive production costs (ignore empty 0 drafts)
        const validMatches = matches.map(m => {
          const qty = parseFloat(m.quantity) > 0 ? parseFloat(m.quantity) : 1;
          const mat = parseFloat(m.material_total) || 0;
          const exp = parseFloat(m.expenses_total) || 0;
          const frm = parseFloat(m.frame_total) || 0;
          const totalCost = mat + exp + frm;
          const unitCost = totalCost / qty;
          return {
            quote_id: m.quote_id,
            quote_db_id: m.quote_db_id,
            project_name: m.project_name,
            client_name: m.client_name,
            quote_date: m.quote_date,
            qty: qty,
            material_cost: Math.round(mat / qty),
            labour_cost: Math.round(exp / qty),
            frame_cost: Math.round(frm / qty),
            production_cost: Math.round(unitCost)
          };
        }).filter(m => m.production_cost > 0);

        // Calculate template baseline cost if no quotes or as comparison
        const matItems = toArray(preset.material_items);
        const labourItems = toArray(preset.labour_items);
        const frameItems = toArray(preset.frame_items);

        const templateMatCost = matItems.reduce((acc, it) => acc + ((parseFloat(it?.sqft ?? 1) || 0) * (parseFloat(it?.rate) || 0)), 0);
        const templateLabourCost = labourItems.reduce((acc, it) => acc + ((parseFloat(it?.qty ?? 1) || 0) * (parseFloat(it?.rate || it?.cost || it?.amount) || 0)), 0);
        const templateFrameCost = frameItems.reduce((acc, it) => acc + (parseFloat(it?.total || it?.amount || it?.cost) || 0), 0);
        const templateCost = Math.round(templateMatCost + templateLabourCost + templateFrameCost);

        if (validMatches.length > 0) {
          const sumCost = validMatches.reduce((acc, m) => acc + m.production_cost, 0);
          const sumMat = validMatches.reduce((acc, m) => acc + m.material_cost, 0);
          const sumLabour = validMatches.reduce((acc, m) => acc + m.labour_cost, 0);
          const sumFrame = validMatches.reduce((acc, m) => acc + m.frame_cost, 0);
          const costs = validMatches.map(m => m.production_cost);
          
          stats[preset.id] = {
            preset_id: preset.id,
            title: preset.title,
            quote_count: validMatches.length,
            has_historical_data: true,
            avg_cost: Math.round(sumCost / validMatches.length),
            avg_material_cost: Math.round(sumMat / validMatches.length),
            avg_labour_cost: Math.round(sumLabour / validMatches.length),
            avg_frame_cost: Math.round(sumFrame / validMatches.length),
            min_cost: Math.min(...costs),
            max_cost: Math.max(...costs),
            latest_cost: validMatches[validMatches.length - 1].production_cost,
            template_cost: templateCost,
            quotes_history: validMatches.slice(-6).reverse() // Most recent 6 quotes
          };
        } else {
          stats[preset.id] = {
            preset_id: preset.id,
            title: preset.title,
            quote_count: 0,
            has_historical_data: false,
            avg_cost: templateCost,
            avg_material_cost: Math.round(templateMatCost),
            avg_labour_cost: Math.round(templateLabourCost),
            avg_frame_cost: Math.round(templateFrameCost),
            min_cost: templateCost,
            max_cost: templateCost,
            latest_cost: templateCost,
            template_cost: templateCost,
            quotes_history: []
          };
        }
      });

      callback(null, stats);
    });
  });
}

module.exports = {
  getPresetProductionCosts
};
