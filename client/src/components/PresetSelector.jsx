import React, { useState, useEffect, useMemo } from 'react';
import { Sparkles, Layers, Save, Check, Settings, ChevronDown, ExternalLink } from 'lucide-react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { isAreaUnit } from '../utils/unitUtils';
import { getCategoryInfo } from '../utils/presetUtils';
import { STANDARD_OPERATIONAL_CHARGES } from './Step2Manager';

export default function PresetSelector({ quoteData, updateQuoteData, mode = 'designer' }) {
  const navigate = useNavigate();
  const [presets, setPresets] = useState([]);
  const [selectedPresetId, setSelectedPresetId] = useState('');
  const [loading, setLoading] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState('');

  // Fetch presets from API
  const fetchPresets = async () => {
    try {
      setLoading(true);
      const res = await axios.get('/api/presets');
      setPresets(res.data || []);
    } catch (err) {
      console.error('Failed to load presets:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPresets();
  }, []);

  // Group presets by category
  const groupedPresets = useMemo(() => {
    const map = {};
    presets.forEach(p => {
      const cat = getCategoryInfo(p.category).fullLabel;
      if (!map[cat]) map[cat] = [];
      map[cat].push(p);
    });
    return map;
  }, [presets]);

  // Apply selected preset into quote state
  const handleApplyPreset = (presetToApply = null) => {
    const preset = presetToApply || presets.find(p => String(p.id) === String(selectedPresetId));
    if (!preset) {
      alert('Please select a preset template first.');
      return;
    }

    if (
      (quoteData.material_items && quoteData.material_items.length > 0) ||
      (quoteData.frame_items && quoteData.frame_items.length > 0)
    ) {
      if (!window.confirm(`Load preset "${preset.title}"? This will populate the work description and material items.`)) {
        return;
      }
    }

    const updatedData = {};

    // 1. Pre-populate Material Items (Sanitize Non-Area units & extract dimensions)
    if (Array.isArray(preset.material_items) && preset.material_items.length > 0) {
      updatedData.material_items = preset.material_items.map((m, idx) => {
        const area = isAreaUnit(m.unit);
        let rate = parseFloat(m.rate) || 0;

        if (!area) {
          // Non-area unit (nos, Mtr, PCS, Ltr, Kg, etc.): Clear W & H
          const qty = (m.sqft !== undefined && m.sqft !== null && m.sqft !== '') ? (parseFloat(m.sqft) || 0) : 0;
          let cleanDesc = m.description || '';
          if (cleanDesc.trim().match(/^\d+['"]?\s*[\*xX]\s*\d+['"]?$/)) {
            cleanDesc = '';
          }
          return {
            ...m,
            id: Date.now() + idx,
            description: cleanDesc,
            width: '',
            height: '',
            sqft: qty,
            total: Number((qty * rate).toFixed(2))
          };
        } else {
          // Area unit (SQFT, Sq.Ft, Sq.Mtr): Keep explicit width and height if set
          let w = parseFloat(m.width) || '';
          let h = parseFloat(m.height) || '';
          if (w > 0 && h > 0) {
            const sqft = calculateQuantity(w, h, m.unit, m.sqft, m.dim_unit);
            return {
              ...m,
              id: Date.now() + idx,
              width: w,
              height: h,
              sqft: sqft,
              total: Number((sqft * rate).toFixed(2))
            };
          }
          const sqft = (m.sqft !== undefined && m.sqft !== null && m.sqft !== '') ? (parseFloat(m.sqft) || 0) : 0;
          return {
            ...m,
            id: Date.now() + idx,
            width: w,
            height: h,
            sqft: sqft,
            total: Number((sqft * rate).toFixed(2))
          };
        }
      });
    }

    // 2. Pre-populate Substructure / Frame Items
    if (Array.isArray(preset.frame_items) && preset.frame_items.length > 0) {
      updatedData.frame_items = preset.frame_items.map((f, idx) => ({
        ...f,
        id: Date.now() + 100 + idx
      }));
    }

    // 3. Pre-populate Labour & Processing Charges
    if (Array.isArray(preset.labour_items) && preset.labour_items.length > 0) {
      const expensesObj = {};
      preset.labour_items.forEach((l, idx) => {
        const rawName = l.name || l.title || `processing_charge_${idx + 1}`;
        const lower = rawName.toLowerCase();
        let key = rawName.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');

        if (lower.includes('production') || lower.includes('labour charge') || lower.startsWith('labor')) {
          key = 'production_labour';
        } else if (lower.includes('cnc')) {
          key = 'cnc_cutting_charge';
        } else if (lower.includes('bending') && (lower.includes('channel') || !lower.includes('titanium'))) {
          key = 'channel_bending_charge';
        } else if (lower.includes('fiber') || lower.includes('laser')) {
          key = 'fiber_laser_cutting_charge';
        } else if (lower.includes('titanium') && lower.includes('bending')) {
          key = 'ss_titanium_bending';
        } else if (lower.includes('titanium') && lower.includes('welding')) {
          key = 'ss_titanium_welding';
        } else if (lower.includes('erection')) {
          key = 'erection_labour';
        } else if (lower.includes('transport')) {
          key = 'transportation_charges';
        }

        let rate = parseFloat(l.rate !== undefined ? l.rate : (l.cost !== undefined ? l.cost : l.amount)) || 0;
        let defaultUnit = l.unit;
        let defaultSize = (l.size !== undefined && l.size !== null && l.size !== '') ? l.size : '-';

        // Match against STANDARD_OPERATIONAL_CHARGES only if rate is not set
        const matchedOp = STANDARD_OPERATIONAL_CHARGES.find(
          o => o.name.toLowerCase() === lower || o.id === key || lower.includes(o.id.replace(/_/g, ' '))
        );
        if (matchedOp) {
          if (!rate || rate === 0) rate = matchedOp.rate;
          if (!defaultUnit || defaultUnit === 'Job' || defaultUnit === 'LS') defaultUnit = matchedOp.unit;
        }

        if (lower.includes('transport')) {
          defaultUnit = 'Km';
        }

        // Always honor exact size from preset template
        if (l.size !== undefined && l.size !== null && l.size !== '') {
          defaultSize = l.size;
        }

        let finalKey = key;
        let suffix = 1;
        while (expensesObj[finalKey]) {
          suffix += 1;
          finalKey = `${key}_${suffix}`;
        }

        const qty = (l.qty !== undefined && l.qty !== null && l.qty !== '') ? (parseFloat(l.qty) || 0) : 0;
        const amount = Number((qty * rate).toFixed(2));

        expensesObj[finalKey] = {
          name: rawName,
          size: defaultSize,
          unit: defaultUnit || (lower.includes('labour') || lower.includes('labor') ? 'LS' : 'Job'),
          qty: qty,
          rate: rate,
          amount: amount
        };
      });
      updatedData.expenses = expensesObj;
      updatedData.labor_items = preset.labour_items.map((l, idx) => ({
        ...l,
        id: Date.now() + 200 + idx,
        qty: 0,
        amount: 0,
        cost: 0
      }));
    }

    // 4. Update Product Title, Description, Specification and Category
    if (preset.title !== undefined) {
      updatedData.title = preset.title;
      updatedData.project_name = preset.title;
    }
    if (preset.description !== undefined) {
      updatedData.work_description = preset.description || '';
      updatedData.specification = preset.description || '';
    }
    if (preset.category) {
      updatedData.category = getCategoryInfo(preset.category).fullLabel || preset.category;
    }

    updateQuoteData(updatedData);

    setSaveSuccessMsg(`Preset "${preset.title}" loaded! All items are fully editable below.`);
    setTimeout(() => setSaveSuccessMsg(''), 4000);
  };

  // Quick Save active quote as a new preset
  const handleSaveCurrentAsPreset = async () => {
    const activeProd = (Array.isArray(quoteData.products) && quoteData.products[quoteData.activeProductIndex]) || {};
    const defaultTitle = activeProd.title || quoteData.project_name || 'Custom Work Preset';
    const title = window.prompt('Enter a title for your new Preset Template:', defaultTitle);
    if (!title || !title.trim()) return;

    const catInput = window.prompt('Select Category for this Preset:\nType "BS" for Signage (BS)\nType "IS" for Interior (IS)\nType "ES" for Exterior (ES)', 'BS');
    const catInfo = getCategoryInfo(catInput || 'BS');

    const newPreset = {
      title: title.trim(),
      category: catInfo.fullLabel,
      description: activeProd.specification || quoteData.specification || quoteData.work_description || `WORK SPECIFICATION FOR ${title.trim().toUpperCase()}`,
      material_items: quoteData.material_items || [],
      frame_items: quoteData.frame_items || [],
      labour_items: quoteData.labor_items || quoteData.expenses || []
    };

    try {
      setLoading(true);
      const res = await axios.post('/api/presets', newPreset);
      setPresets(prev => [...prev, res.data]);
      setSelectedPresetId(res.data.id);
      setSaveSuccessMsg(`Saved "${res.data.title}" as a reusable Preset Template!`);
      setTimeout(() => setSaveSuccessMsg(''), 4000);
    } catch (err) {
      console.error('Failed to save preset:', err);
      alert('Failed to save preset template.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/80 rounded-2xl p-4 shadow-sm transition-colors duration-200">
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        
        {/* Left Side: Preset Info */}
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-amber-500/10 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 rounded-xl shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Work & Product Presets
              </h3>
              <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-500/10 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 rounded-md border border-amber-500/20">
                Quick-Load
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Select a preset template to auto-fill description & materials. All items remain 100% editable.
            </p>
          </div>
        </div>

        {/* Right Side: Controls */}
        <div className="flex flex-wrap items-center gap-2">
          
          {/* Preset Dropdown */}
          <div className="relative min-w-[240px]">
            <select
              value={selectedPresetId}
              onChange={(e) => setSelectedPresetId(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-amber-500 font-medium appearance-none cursor-pointer pr-8"
            >
              <option value="">-- Choose Work Preset Template --</option>
              {Object.entries(groupedPresets).map(([cat, list]) => (
                <optgroup key={cat} label={`📂 ${cat}`}>
                  {list.map(p => (
                    <option key={p.id} value={p.id}>
                      #{p.id} — {p.title}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
          </div>

          {/* Load Preset Button */}
          <button
            onClick={() => handleApplyPreset()}
            disabled={!selectedPresetId || loading}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl shadow-sm hover:shadow transition-all flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Layers className="w-4 h-4" />
            <span>Load Preset</span>
          </button>

          {/* Save Current Quote as Preset */}
          <button
            onClick={handleSaveCurrentAsPreset}
            disabled={loading}
            title="Save active quote setup as a reusable Preset"
            className="px-3.5 py-2 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 font-semibold text-xs rounded-xl transition flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5 text-amber-500" />
            <span className="hidden sm:inline">Save as Preset</span>
          </button>

          {/* Presets Master Link Tab Button */}
          <button
            onClick={() => navigate('/presets')}
            title="Open Dedicated Presets Master Page"
            className="px-3.5 py-2 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 font-semibold text-xs rounded-xl transition flex items-center gap-1.5"
          >
            <Settings className="w-3.5 h-3.5 text-slate-400" />
            <span className="hidden sm:inline">Presets Master</span>
            <ExternalLink className="w-3 h-3 text-slate-400" />
          </button>
        </div>
      </div>

      {/* Success Notification Banner */}
      {saveSuccessMsg && (
        <div className="mt-3 p-2.5 bg-amber-500/10 dark:bg-amber-500/20 border border-amber-500/30 rounded-xl text-amber-700 dark:text-amber-300 text-xs flex items-center gap-2 animate-fadeIn">
          <Check className="w-4 h-4 text-amber-500 shrink-0" />
          <span>{saveSuccessMsg}</span>
        </div>
      )}
    </div>
  );
}
