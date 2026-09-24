import React, { useState, useEffect, useMemo } from 'react';
import { Layers, Plus, Search, Trash2, Edit3, Check, ArrowLeft, RefreshCw, Sparkles, FileText, Wrench, AlertCircle, Save, X, Hash, FileSpreadsheet, Download } from 'lucide-react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import SearchableSelect from '../components/SearchableSelect';
import PresetExcelImportModal from '../components/PresetExcelImportModal';
import { isAreaUnit, isDimensionApplicable, calculateQuantity, getUnitEquationText, STANDARD_UNITS, getUnitDimensionConfig, DIMENSION_UNITS, getDefaultDimUnit } from '../utils/unitUtils';
import { PRESET_CATEGORIES, getCategoryInfo } from '../utils/presetUtils';
import { PRODUCTION_LABOUR_PRESETS, CNC_CUTTING_THICKNESS_PRESETS, isCncCuttingCharge, matchCncPreset, STANDARD_OPERATIONAL_CHARGES, labourUnitOptions } from '../components/Step2Manager';
import { POWER_SUPPLY_OPTIONS, IMPEX_POWER_SUPPLIES, OSRAM_POWER_SUPPLIES, isPowerSupplyItem, matchPowerSupply } from '../utils/powerSupplyUtils';

export default function PresetsPage() {
  const navigate = useNavigate();
  const [presets, setPresets] = useState([]);
  const [materialsList, setMaterialsList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(() => {
    return localStorage.getItem('interext_presets_category') || 'ALL';
  });

  useEffect(() => {
    if (selectedCategory) {
      localStorage.setItem('interext_presets_category', selectedCategory);
    }
  }, [selectedCategory]);
  const [showEditorModal, setShowEditorModal] = useState(false);
  const [editingPreset, setEditingPreset] = useState(null);
  const [showExcelModal, setShowExcelModal] = useState(false);

  const fetchMaterials = async () => {
    try {
      const res = await axios.get('/api/materials');
      setMaterialsList(res.data || []);
    } catch (err) {
      console.error('Failed to load materials catalog:', err);
    }
  };

  // Form State for create/edit preset modal
  const [formData, setFormData] = useState({
    title: '',
    category: 'General',
    description: '',
    material_items: [],
    frame_items: [],
    labour_items: []
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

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
    fetchMaterials();
  }, []);

  // Standard preset categories
  const categoryOptions = useMemo(() => [
    { id: 'ALL', label: 'ALL' },
    ...PRESET_CATEGORIES
  ], []);

  // Filtered presets (matches Title, Specs, or ID: 1, 2, 3...)
  const filteredPresets = useMemo(() => {
    return presets.filter(p => {
      const catInfo = getCategoryInfo(p.category);
      const matchCat = selectedCategory === 'ALL' || catInfo.fullLabel === selectedCategory || catInfo.label === selectedCategory || catInfo.code === selectedCategory;
      const q = searchQuery.trim().toLowerCase();
      const matchSearch = !q ||
        String(p.id).toLowerCase() === q ||
        String(p.id).toLowerCase().includes(q) ||
        `#${p.id}`.toLowerCase().includes(q) ||
        `id: #${p.id}`.toLowerCase().includes(q) ||
        `id:#${p.id}`.toLowerCase().includes(q) ||
        `id: ${p.id}`.toLowerCase().includes(q) ||
        `id:${p.id}`.toLowerCase().includes(q) ||
        p.title.toLowerCase().includes(q) ||
        (p.description && p.description.toLowerCase().includes(q));
      return matchCat && matchSearch;
    });
  }, [presets, selectedCategory, searchQuery]);

  // Open Create Modal
  const handleOpenCreate = () => {
    const maxId = presets.reduce((max, p) => Math.max(max, parseInt(p.id) || 0), 0);
    const nextSuggestedId = maxId + 1;
    setEditingPreset(null);
    setFormData({
      id: nextSuggestedId,
      title: '',
      category: 'Signage (BS)',
      description: '',
      material_items: [],
      frame_items: [],
      labour_items: []
    });
    setError('');
    setShowEditorModal(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (preset) => {
    setEditingPreset(preset);
    setFormData({
      id: preset.id,
      title: preset.title || '',
      category: getCategoryInfo(preset.category).fullLabel,
      description: preset.description || '',
      material_items: Array.isArray(preset.material_items) ? [...preset.material_items] : [],
      frame_items: Array.isArray(preset.frame_items) ? [...preset.frame_items] : [],
      labour_items: Array.isArray(preset.labour_items) ? preset.labour_items.map(l => {
        const rateVal = l.rate !== undefined && l.rate !== '' ? l.rate : (l.cost !== undefined ? l.cost : '');
        return {
          ...l,
          size: l.size !== undefined ? l.size : '-',
          unit: l.unit || 'Job',
          rate: rateVal,
          cost: rateVal
        };
      }) : []
    });
    setError('');
    setShowEditorModal(true);
  };

  // Delete Preset
  const handleDeletePreset = async (id, title) => {
    if (!window.confirm(`Delete preset "${title}" (ID: #${id})?`)) return;
    try {
      await axios.delete(`/api/presets/${id}`);
      fetchPresets();
    } catch (err) {
      console.error('Delete error:', err);
      alert('Failed to delete preset template.');
    }
  };

  // Save Preset Form
  const handleSavePreset = async (e) => {
    e.preventDefault();
    if (!formData.title || !formData.title.trim()) {
      setError('Preset Title is required.');
      return;
    }
    if (formData.id === '' || isNaN(parseInt(formData.id)) || parseInt(formData.id) <= 0) {
      setError('Valid numeric Preset ID (e.g. 1, 2, 3...) is required.');
      return;
    }

    try {
      setSaving(true);
      setError('');
      const payload = {
        ...formData,
        id: parseInt(formData.id),
        labour_items: (formData.labour_items || []).map(l => {
          const rateVal = parseFloat(l.rate !== undefined && l.rate !== '' ? l.rate : l.cost) || 0;
          return {
            ...l,
            size: l.size !== undefined ? l.size : '-',
            unit: l.unit || 'Job',
            rate: rateVal,
            cost: rateVal
          };
        })
      };

      if (editingPreset) {
        await axios.put(`/api/presets/${editingPreset.id}`, payload);
      } else {
        await axios.post('/api/presets', payload);
      }
      setShowEditorModal(false);
      fetchPresets();
    } catch (err) {
      console.error('Save preset error:', err);
      setError(err.response?.data?.error || 'Failed to save preset.');
    } finally {
      setSaving(false);
    }
  };

  // Resequence all preset IDs (1, 2, 3...)
  const handleResequencePresets = async () => {
    if (!window.confirm('Renumber all presets sequentially starting from 1 (1, 2, 3...)? This will clean up all preset IDs.')) return;
    try {
      setLoading(true);
      const res = await axios.post('/api/presets/resequence');
      alert(res.data.message || 'Presets renumbered successfully!');
      fetchPresets();
    } catch (err) {
      console.error('Resequence error:', err);
      alert(err.response?.data?.error || 'Failed to renumber presets.');
    } finally {
      setLoading(false);
    }
  };

  // Helper form updates
  const handleMaterialChange = (idx, field, val) => {
    const updated = [...formData.material_items];
    const currentItem = { ...updated[idx], [field]: val };

    if (field === 'name') {
      if (isPowerSupplyItem(val)) {
        const matched = matchPowerSupply(val, currentItem.description);
        if (matched) {
          currentItem.name = matched.name;
          currentItem.description = `${matched.wattage} - ${matched.warranty}`;
          currentItem.rate = matched.rate !== undefined ? matched.rate : currentItem.rate;
          currentItem.unit = matched.unit || 'nos';
        } else {
          const defaultPs = POWER_SUPPLY_OPTIONS[0];
          currentItem.name = defaultPs.name;
          currentItem.description = `${defaultPs.wattage} - ${defaultPs.warranty}`;
          currentItem.rate = defaultPs.rate;
          currentItem.unit = defaultPs.unit || 'nos';
        }
      } else {
        const matchedMat = materialsList.find(m => (m.name || '').trim().toLowerCase() === (val || '').trim().toLowerCase());
        if (matchedMat) {
          const selectedRate = matchedMat.default_rate !== undefined ? matchedMat.default_rate : (matchedMat.rate !== undefined ? matchedMat.rate : currentItem.rate);
          currentItem.rate = selectedRate;
          currentItem.unit = matchedMat.unit || currentItem.unit || 'Sq.Ft';
        }
      }
    }

    const unitHasDimensions = isDimensionApplicable(currentItem.unit);
    const rate = parseFloat(currentItem.rate) || 0;

    if (unitHasDimensions) {
      const w = parseFloat(currentItem.width) || 0;
      const h = parseFloat(currentItem.height) || 0;
      const dimUnit = currentItem.dim_unit || getDefaultDimUnit(currentItem.unit);
      currentItem.dim_unit = dimUnit;
      if (w > 0 || h > 0) {
        currentItem.sqft = calculateQuantity(w, h, currentItem.unit, currentItem.sqft, dimUnit);
      } else if (field === 'sqft') {
        currentItem.sqft = val === '' ? '' : (parseFloat(val) || 0);
      } else if (field === 'width' || field === 'height' || field === 'unit' || field === 'dim_unit') {
        currentItem.sqft = calculateQuantity(w, h, currentItem.unit, currentItem.sqft, dimUnit);
      } else {
        currentItem.sqft = 1;
      }
    } else {
      // Non-dimension unit (nos, PC, Kg, Ltr, etc.): Clear unnecessary W & H
      currentItem.width = '';
      currentItem.height = '';
      if (field === 'sqft') {
        currentItem.sqft = val === '' ? '' : (parseFloat(val) || 0);
      } else if (currentItem.sqft === undefined || currentItem.sqft === '' || currentItem.sqft === 0) {
        currentItem.sqft = 1;
      }
    }

    const qty = (currentItem.sqft !== '' && currentItem.sqft !== undefined) ? parseFloat(currentItem.sqft) : 1;
    currentItem.total = Number((qty * rate).toFixed(2));

    updated[idx] = currentItem;
    setFormData(prev => ({ ...prev, material_items: updated }));
  };

  const handleAddMaterial = () => {
    setFormData(prev => ({
      ...prev,
      material_items: [
        ...prev.material_items,
        { id: Date.now(), name: '', description: '', width: '', height: '', dim_unit: 'in', sqft: 1, unit: 'Sq.Ft', rate: '', total: 0 }
      ]
    }));
  };

  const handleAddPowerSupply = () => {
    const defaultPs = POWER_SUPPLY_OPTIONS[0];
    setFormData(prev => ({
      ...prev,
      material_items: [
        ...prev.material_items,
        {
          id: Date.now(),
          name: defaultPs.name,
          description: `${defaultPs.wattage} - ${defaultPs.warranty}`,
          width: '',
          height: '',
          dim_unit: 'in',
          sqft: 1,
          unit: 'nos',
          rate: defaultPs.rate,
          total: defaultPs.rate
        }
      ]
    }));
  };

  const handleAddLedStrip = () => {
    setFormData(prev => ({
      ...prev,
      material_items: [
        ...prev.material_items,
        {
          id: Date.now(),
          name: 'LED Strip White 14000 K - 9W',
          description: '9W 12V 14000K',
          width: '',
          height: '',
          dim_unit: 'in',
          sqft: 1,
          unit: 'MTR',
          rate: 55,
          total: 55
        }
      ]
    }));
  };

  const handleAddLedModule = () => {
    setFormData(prev => ({
      ...prev,
      material_items: [
        ...prev.material_items,
        {
          id: Date.now(),
          name: 'LED Module 1.5 W',
          description: '1.5W 12V Standard',
          width: '',
          height: '',
          dim_unit: 'in',
          sqft: 1,
          unit: 'NOS',
          rate: 11,
          total: 11
        }
      ]
    }));
  };

  const handleAddLed = handleAddLedStrip;

  const handleAddVinyl = () => {
    setFormData(prev => ({
      ...prev,
      material_items: [
        ...prev.material_items,
        {
          id: Date.now(),
          name: 'Eco solvent + lamination',
          description: '',
          width: '',
          height: '',
          dim_unit: 'in',
          sqft: 1,
          unit: 'Sq.Ft',
          rate: 41,
          total: 41
        }
      ]
    }));
  };

  const handleDeleteMaterial = (idx) => {
    setFormData(prev => ({
      ...prev,
      material_items: prev.material_items.filter((_, i) => i !== idx)
    }));
  };

  const handleMultipleLabourFields = (idx, fieldsObj) => {
    const updated = [...formData.labour_items];
    updated[idx] = { ...updated[idx], ...fieldsObj };
    setFormData(prev => ({ ...prev, labour_items: updated }));
  };

  const handleLabourChange = (idx, field, val) => {
    const updated = [...formData.labour_items];
    const current = { ...updated[idx], [field]: val };
    if (field === 'rate' || field === 'cost') {
      current.rate = val;
      current.cost = val;
    }
    if (field === 'name') {
      const cleanVal = (val || '').toLowerCase().trim();
      const matched = PRODUCTION_LABOUR_PRESETS.find(
        p => p.label.toLowerCase() === cleanVal || p.size.toLowerCase() === cleanVal
      );
      if (matched) {
        if (!current.rate && current.rate !== 0) {
          current.rate = matched.rate;
          current.cost = matched.rate;
        }
        if (!current.size || current.size === '-') current.size = matched.size;
        if (!current.unit) current.unit = 'LS';
      }
      if (isCncCuttingCharge(cleanVal)) {
        if (!current.size || current.size === '-') current.size = '3 mm';
        if (!current.rate) {
          current.rate = 15;
          current.cost = 15;
        }
        current.unit = 'Sq.Ft';
      }
      const matchedOp = STANDARD_OPERATIONAL_CHARGES.find(
        o => o.name.toLowerCase() === cleanVal || o.id === cleanVal || cleanVal.includes(o.id)
      );
      if (matchedOp) {
        if (!current.rate && current.rate !== 0) {
          current.rate = matchedOp.rate;
          current.cost = matchedOp.rate;
        }
        if (matchedOp.unit) current.unit = matchedOp.unit;
        if (matchedOp.hint) current.hint = matchedOp.hint;
        if (matchedOp.size) current.size = matchedOp.size;
      }
    }
    updated[idx] = current;
    setFormData(prev => ({ ...prev, labour_items: updated }));
  };

  const handleAddDefaultLabour = () => {
    setFormData(prev => ({
      ...prev,
      labour_items: [
        ...prev.labour_items,
        { id: Date.now(), name: 'Labour Charge (Default)', size: '-', unit: 'LS', rate: 0, cost: 0, hint: 'Per job' }
      ]
    }));
  };

  const handleAddCncCutting = () => {
    setFormData(prev => ({
      ...prev,
      labour_items: [
        ...prev.labour_items,
        { id: Date.now(), name: 'CNC Cutting Charge', size: '3 mm', unit: 'Sq.Ft', rate: 15, cost: 15, hint: '15/sqft - 3 mm' }
      ]
    }));
  };

  const handleAddOtherCharge = () => {
    setFormData(prev => ({
      ...prev,
      labour_items: [
        ...prev.labour_items,
        { id: Date.now(), name: '', size: '-', unit: 'Job', rate: '', cost: '', hint: 'Per job' }
      ]
    }));
  };

  const handleDeleteLabour = (idx) => {
    setFormData(prev => ({
      ...prev,
      labour_items: prev.labour_items.filter((_, i) => i !== idx)
    }));
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 p-4 md:p-8 space-y-6 transition-colors duration-200">
      
      {/* 1. TOP HEADER & BREADCRUMB */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate('/quote/step1')}
            className="p-2 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 rounded-xl transition text-slate-700 dark:text-slate-200"
            title="Back to Quotation Workflow"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 bg-amber-500/10 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 rounded-lg">
                <Layers className="w-5 h-5" />
              </span>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                Work & Product Presets Master
              </h1>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Manage pre-configured product specification templates and default material breakdown catalogs
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchPresets}
            className="p-2.5 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            onClick={handleResequencePresets}
            title="Renumber all preset IDs sequentially (1, 2, 3...)"
            className="p-2.5 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <Hash className="w-4 h-4 text-amber-500" />
            <span>Renumber IDs (1, 2, 3...)</span>
          </button>

          <button
            onClick={() => setShowExcelModal(true)}
            title="Import or update presets in bulk from Excel (.xlsx / .csv)"
            className="px-3.5 py-2.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 rounded-xl text-xs font-bold flex items-center gap-2 transition shadow-sm"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Import from Excel</span>
          </button>

          <button
            onClick={handleOpenCreate}
            className="px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl shadow-md transition flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Create New Preset</span>
          </button>
        </div>
      </div>

      {/* 2. SEARCH & CATEGORY FILTER BAR */}
      <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
        
        {/* Search Input */}
        <div className="relative w-full md:w-96">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search preset by ID (1, 2, 3...), Title, or Specs..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-1.5 w-full md:w-auto overflow-x-auto">
          {categoryOptions.map((cat) => {
            const label = cat.fullLabel || cat.label;
            const targetCat = cat.id === 'ALL' ? 'ALL' : cat.fullLabel;
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(targetCat)}
                className={`px-3 py-1.5 text-xs font-bold rounded-xl transition ${
                  selectedCategory === targetCat
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. PRESETS CATALOG GRID */}
      {loading ? (
        <div className="p-12 text-center text-slate-500 dark:text-slate-400 font-semibold text-xs">
          Loading presets catalog...
        </div>
      ) : filteredPresets.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
          <p className="font-bold text-sm">No matching preset templates found.</p>
          <p className="text-xs mt-1">Try adjusting your search query or create a new preset template.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredPresets.map((preset) => (
            <div
              key={preset.id}
              className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 shadow-sm hover:shadow-md hover:border-amber-500/50 transition-all flex flex-col justify-between group"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 text-xs font-mono font-black bg-amber-500 text-slate-950 rounded-lg shadow-sm">
                      #{preset.id}
                    </span>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-amber-500 transition-colors">
                      {preset.title}
                    </h3>
                  </div>
                  <span className="px-2.5 py-1 text-[10px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 rounded-lg border border-amber-500/20 shrink-0">
                    {getCategoryInfo(preset.category).fullLabel}
                  </span>
                </div>

                <div className="bg-slate-50 dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-300 whitespace-pre-line line-clamp-3">
                  {preset.description || 'No work specification text defined.'}
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-medium pt-2">
                  <span className="flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5 text-amber-500" />
                    {preset.material_items?.length || 0} Material Items
                  </span>
                  <span className="flex items-center gap-1">
                    <Wrench className="w-3.5 h-3.5 text-sky-500" />
                    {preset.labour_items?.length || 0} Labour Charges
                  </span>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-700/80 flex items-center justify-between">
                <span className="text-xs text-amber-700 dark:text-amber-300 font-mono font-bold bg-amber-500/10 px-2.5 py-1 rounded-lg border border-amber-500/20">
                  ID: #{preset.id}
                </span>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleOpenEdit(preset)}
                    className="px-3 py-1.5 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 text-xs font-semibold rounded-xl transition flex items-center gap-1"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-amber-500" />
                    <span>Edit</span>
                  </button>

                  <button
                    onClick={() => handleDeletePreset(preset.id, preset.title)}
                    className="px-3 py-1.5 bg-slate-100 dark:bg-slate-700 hover:bg-red-500/10 text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 text-xs font-semibold rounded-xl transition flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 4. EDIT / CREATE PRESET MODAL */}
      {showEditorModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-fadeIn">
            
            {/* Modal Header */}
            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-xl">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white uppercase tracking-wide">
                    {editingPreset ? 'Edit Preset Template' : 'Create New Preset Template'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Configure default specifications, materials, and labour charges</p>
                </div>
              </div>

              <button
                onClick={() => setShowEditorModal(false)}
                className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSavePreset} className="p-6 flex-1 overflow-y-auto space-y-5">
              
              {error && (
                <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-600 dark:text-red-400 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* ID, Title & Category Inputs */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wide mb-1">
                    Preset ID *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={formData.id !== undefined ? formData.id : ''}
                    onChange={(e) => setFormData({ ...formData, id: e.target.value })}
                    placeholder="e.g. 1"
                    className="w-full bg-amber-500/10 dark:bg-slate-900 border border-amber-400 dark:border-amber-600/70 rounded-xl px-3 py-2 text-xs font-mono font-black text-amber-800 dark:text-amber-300 focus:ring-2 focus:ring-amber-500 text-center outline-none"
                  />
                </div>

                <div className="md:col-span-6">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide mb-1">
                    Preset Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder="e.g. 3D Acrylic LED Letters (8' x 3')"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 font-semibold"
                  />
                </div>

                <div className="md:col-span-4">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide mb-1">
                    Category
                  </label>
                  <select
                    value={formData.category || 'Signage (BS)'}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 font-medium cursor-pointer"
                  >
                    {PRESET_CATEGORIES.map(c => (
                      <option key={c.id} value={c.fullLabel}>{c.fullLabel}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Specification Text Template */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide mb-1">
                  Work Specification Description Template
                </label>
                <textarea
                  rows={3}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Enter detailed work specification text..."
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 font-mono"
                />
              </div>

              {/* Materials Grid */}
              <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                    <FileText className="w-4 h-4" />
                    <span>Default Material Items ({formData.material_items.length})</span>
                  </h4>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAddLedStrip}
                      className="px-2.5 py-1 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 text-xs font-semibold rounded-lg transition flex items-center gap-1 border border-cyan-500/30"
                      title="Quick add LED Strip"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>LED Strip</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddLedModule}
                      className="px-2.5 py-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-semibold rounded-lg transition flex items-center gap-1 border border-emerald-500/30"
                      title="Quick add LED Module"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>LED Module</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddVinyl}
                      className="px-2.5 py-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-semibold rounded-lg transition flex items-center gap-1 border border-rose-500/30"
                      title="Quick add Vinyl Print / Substrate"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Vinyl</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddPowerSupply}
                      className="px-2.5 py-1 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-semibold rounded-lg transition flex items-center gap-1 border border-amber-500/30"
                      title="Add Power Supply with warranty & wattage options"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Power Supply</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddMaterial}
                      className="px-2.5 py-1 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-semibold rounded-lg transition flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Item</span>
                    </button>
                  </div>
                </div>

                {formData.material_items.length > 0 && (
                  <div className="grid grid-cols-12 gap-2 px-3 py-1.5 bg-slate-100 dark:bg-slate-800/80 rounded-lg text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    <div className="col-span-3">Material / Item Name</div>
                    <div className="col-span-2 text-center">W (Width/Qty)</div>
                    <div className="col-span-2 text-center">H (Height)</div>
                    <div className="col-span-2 text-center">Unit</div>
                    <div className="col-span-2 text-right">Rate (₹)</div>
                    <div className="col-span-1 text-center">Del</div>
                  </div>
                )}

                <div className="space-y-2">
                  {formData.material_items.length === 0 ? (
                    <div className="py-4 px-3 text-center text-xs text-slate-400 dark:text-slate-500 italic bg-white dark:bg-slate-800/50 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
                      No material items added. Click <span className="text-amber-500 font-bold">+ Add Item</span> or <span className="text-amber-500 font-bold">+ Power Supply</span> to add materials to this preset.
                    </div>
                  ) : (
                    formData.material_items.map((mat, idx) => {
                      const dimConfig = getUnitDimensionConfig(mat.unit, mat.dim_unit);
                      const isDim = isDimensionApplicable(mat.unit);
                      const isPs = isPowerSupplyItem(mat.name);
                      const matchedPs = isPs ? matchPowerSupply(mat.name, mat.description, mat.rate) : null;

                      return (
                        <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-white dark:bg-slate-800 p-2 rounded-xl border border-slate-200 dark:border-slate-700">
                          <div className="col-span-3">
                            <SearchableSelect
                              options={materialsList}
                              value={mat.name || ''}
                              onChange={(val) => handleMaterialChange(idx, 'name', val)}
                              placeholder="Select/Search Material..."
                            />
                            {isPs && (
                              <div className="mt-1.5 flex items-center gap-1 bg-amber-500/10 dark:bg-slate-900 p-1 rounded-lg border border-amber-500/40">
                                <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 shrink-0">Select:</span>
                                <select
                                  value={matchedPs?.id || ''}
                                  onChange={(e) => {
                                    const selId = e.target.value;
                                    const opt = POWER_SUPPLY_OPTIONS.find(o => o.id === selId);
                                    if (opt) {
                                      const updated = [...formData.material_items];
                                      const curr = { ...updated[idx] };
                                      curr.name = opt.name;
                                      curr.description = `${opt.wattage} - ${opt.warranty}`;
                                      curr.rate = opt.rate;
                                      curr.unit = opt.unit || 'nos';
                                      curr.width = '';
                                      curr.height = '';
                                      const qty = (curr.sqft !== '' && curr.sqft !== undefined) ? parseFloat(curr.sqft) : 1;
                                      curr.total = Number((qty * opt.rate).toFixed(2));
                                      updated[idx] = curr;
                                      setFormData(prev => ({ ...prev, material_items: updated }));
                                    }
                                  }}
                                  className="w-full text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded px-1.5 py-0.5 text-amber-700 dark:text-amber-300 focus:outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer"
                                  title="Select Power Supply Model"
                                >
                                  <option value="" disabled>-- Select Option --</option>
                                  <optgroup label="1: 2 Year Warranty Impex">
                                    {IMPEX_POWER_SUPPLIES.map(p => (
                                      <option key={p.id} value={p.id}>{p.name} (₹{p.rate})</option>
                                    ))}
                                  </optgroup>
                                  <optgroup label="2: 5 Year Warranty Osram">
                                    {OSRAM_POWER_SUPPLIES.map(p => (
                                      <option key={p.id} value={p.id}>{p.name} (₹{p.rate})</option>
                                    ))}
                                  </optgroup>
                                </select>
                              </div>
                            )}
                          </div>

                          <div className="col-span-2">
                            {isDim ? (
                              <div className="relative flex items-center">
                                <input
                                  type="number"
                                  step="any"
                                  placeholder={dimConfig.wPlaceholder}
                                  title={dimConfig.wTitle}
                                  value={mat.width !== undefined ? mat.width : ''}
                                  onChange={(e) => handleMaterialChange(idx, 'width', e.target.value)}
                                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 pr-11 text-xs text-slate-900 dark:text-slate-100 text-center font-mono"
                                />
                                <select
                                  data-no-enter-nav="true"
                                  tabIndex={-1}
                                  value={dimConfig.dimUnit}
                                  onChange={(e) => handleMaterialChange(idx, 'dim_unit', e.target.value)}
                                  className="absolute right-1 text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded px-1 py-0.5 cursor-pointer outline-none border border-slate-200 dark:border-slate-700 transition"
                                  title="Select dimension unit (in, ft, m, mm, cm)"
                                >
                                  {DIMENSION_UNITS.map(d => (
                                    <option key={d.id} value={d.id}>{d.label}</option>
                                  ))}
                                </select>
                              </div>
                            ) : (
                              <input
                                type="number"
                                step="any"
                                placeholder="0"
                                title="Quantity"
                                value={mat.sqft !== undefined && mat.sqft !== null && mat.sqft !== '' && mat.sqft !== 0 ? mat.sqft : ''}
                                onChange={(e) => handleMaterialChange(idx, 'sqft', e.target.value)}
                                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-900 dark:text-slate-100 text-center font-mono"
                              />
                            )}
                          </div>

                          <div className="col-span-2">
                            {isDim ? (
                              <div className="relative flex items-center">
                                <input
                                  type="number"
                                  step="any"
                                  placeholder={dimConfig.hPlaceholder}
                                  title={dimConfig.hTitle}
                                  value={mat.height !== undefined ? mat.height : ''}
                                  onChange={(e) => handleMaterialChange(idx, 'height', e.target.value)}
                                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 pr-11 text-xs text-slate-900 dark:text-slate-100 text-center font-mono"
                                />
                                <select
                                  data-no-enter-nav="true"
                                  tabIndex={-1}
                                  value={dimConfig.dimUnit}
                                  onChange={(e) => handleMaterialChange(idx, 'dim_unit', e.target.value)}
                                  className="absolute right-1 text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded px-1 py-0.5 cursor-pointer outline-none border border-slate-200 dark:border-slate-700 transition"
                                  title="Select dimension unit (in, ft, m, mm, cm)"
                                >
                                  {DIMENSION_UNITS.map(d => (
                                    <option key={d.id} value={d.id}>{d.label}</option>
                                  ))}
                                </select>
                              </div>
                            ) : (
                              <div className="text-center font-mono text-xs text-slate-400 py-1 bg-slate-100 dark:bg-slate-900/50 rounded-lg border border-slate-200 dark:border-slate-800" title="Not applicable for unit">
                                -
                              </div>
                            )}
                          </div>

                          <div className="col-span-2">
                            <select
                              value={normalizeUnit(mat.unit || 'SQFT')}
                              onChange={(e) => handleMaterialChange(idx, 'unit', normalizeUnit(e.target.value))}
                              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-900 dark:text-slate-100 font-semibold cursor-pointer"
                            >
                              {STANDARD_UNITS.map(u => (
                                <option key={u} value={u}>{u}</option>
                              ))}
                            </select>
                          </div>

                          <div className="col-span-2">
                            <input
                              type="number"
                              placeholder="Rate ₹"
                              value={mat.rate !== undefined ? mat.rate : ''}
                              onChange={(e) => handleMaterialChange(idx, 'rate', e.target.value)}
                              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-900 dark:text-slate-100 text-right font-mono"
                            />
                          </div>

                          <button
                            type="button"
                            onClick={() => handleDeleteMaterial(idx)}
                            className="col-span-1 p-1 text-slate-400 hover:text-red-500 flex justify-center transition"
                            title="Remove Material"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Labour / Processing Charges Grid */}
              <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-3">
                {(() => {
                  const hasDefaultLabour = (formData.labour_items || []).some(
                    l => (l.name || '').toLowerCase().includes('labour charge (default)') ||
                         (l.name || '').toLowerCase() === 'production labour'
                  );

                  return (
                    <>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1">
                        <div>
                          <h4 className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                            <Wrench className="w-4 h-4" />
                            <span>Default Labour & Processing Charges ({formData.labour_items.length})</span>
                          </h4>
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            Add the default labour charge (with letter size dropdown for quotes) or any operational charges.
                          </p>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={handleAddDefaultLabour}
                            className="px-2.5 py-1.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 text-xs font-bold rounded-lg border border-amber-400/40 transition flex items-center gap-1.5 shadow-sm"
                            title="Add Labour Charge (Default) with size & cost dropdown for quotes"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Labour Charge (Default)</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleAddCncCutting}
                            className="px-2.5 py-1.5 bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 text-xs font-bold rounded-lg border border-sky-400/40 transition flex items-center gap-1.5 shadow-sm"
                            title="Add CNC Cutting Charge with thickness dropdown (3mm, 4mm, 5mm, etc.)"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>CNC Cutting Charge</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleAddOtherCharge}
                            className="px-2.5 py-1.5 bg-slate-200/80 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-600 transition flex items-center gap-1.5 shadow-sm"
                            title="Add custom charge (Bending, Painting, Transportation, etc.)"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Other Charge</span>
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {formData.labour_items.length === 0 ? (
                          <div className="py-4 px-3 text-center text-xs text-slate-400 dark:text-slate-500 italic bg-white dark:bg-slate-800/50 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
                            No labour charges added yet. Click <span className="text-amber-500 font-bold">Labour Charge (Default)</span>, <span className="text-sky-600 dark:text-sky-400 font-bold">CNC Cutting</span>, or <span className="font-bold text-slate-700 dark:text-slate-300">Add Other Charge</span> above.
                          </div>
                        ) : (
                          <>
                            <div className="grid grid-cols-12 gap-2 px-2 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                              <div className="col-span-4">Charge / Expense Name</div>
                              <div className="col-span-3 text-center">Size / Spec</div>
                              <div className="col-span-2 text-center">Unit</div>
                              <div className="col-span-2 text-right">Rate (₹)</div>
                              <div className="col-span-1"></div>
                            </div>
                            {formData.labour_items.map((lab, idx) => {
                              const isCnc = isCncCuttingCharge(lab.name);
                              const matchedCnc = isCnc ? matchCncPreset(lab.size, lab.rate) : null;

                              return (
                              <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-white dark:bg-slate-800 p-2 rounded-xl border border-slate-200 dark:border-slate-700">
                                <div className="col-span-4">
                                  <input
                                    type="text"
                                    list="preset_labour_options"
                                    placeholder="Expense Name (e.g. CNC Cutting)"
                                    value={lab.name || ''}
                                    onChange={(e) => handleLabourChange(idx, 'name', e.target.value)}
                                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs text-slate-900 dark:text-slate-100 font-semibold outline-none focus:border-amber-500"
                                  />
                                </div>
                                <div className="col-span-3">
                                  {isCnc ? (
                                    <select
                                      value={matchedCnc?.id || (lab.size === '-' || !lab.size ? 'none' : 'custom')}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        if (val === 'custom') {
                                          handleLabourChange(idx, 'size', '');
                                        } else if (val === 'none') {
                                          handleMultipleLabourFields(idx, { size: '-', rate: 15, cost: 15, unit: 'Sq.Ft' });
                                        } else {
                                          const p = CNC_CUTTING_THICKNESS_PRESETS.find(x => x.id === val);
                                          if (p) {
                                            handleMultipleLabourFields(idx, { size: p.size, rate: p.rate, cost: p.rate, unit: 'Sq.Ft' });
                                          }
                                        }
                                      }}
                                      className="w-full bg-slate-50 dark:bg-slate-900 border border-sky-400 dark:border-sky-600 rounded-lg px-2 py-1 text-xs text-slate-800 dark:text-slate-200 font-mono font-semibold text-center outline-none focus:border-sky-500 cursor-pointer shadow-sm"
                                      title="Select CNC cutting thickness"
                                    >
                                      <option value="none">- Select Thickness -</option>
                                      {CNC_CUTTING_THICKNESS_PRESETS.map(p => (
                                        <option key={p.id} value={p.id}>
                                          {p.size} (₹{p.rate}/sqft)
                                        </option>
                                      ))}
                                      <option value="custom">✏️ Custom...</option>
                                    </select>
                                  ) : (
                                    <input
                                      type="text"
                                      placeholder="Size / Spec (e.g. 3 mm)"
                                      value={lab.size !== undefined ? lab.size : '-'}
                                      onChange={(e) => handleLabourChange(idx, 'size', e.target.value)}
                                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-800 dark:text-slate-200 font-mono text-center outline-none focus:border-amber-500"
                                    />
                                  )}
                                </div>
                                <div className="col-span-2">
                                  <select
                                    value={lab.unit || (isCnc ? 'Sq.Ft' : 'Job')}
                                    onChange={(e) => handleLabourChange(idx, 'unit', e.target.value)}
                                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-1.5 py-1 text-xs font-semibold text-slate-800 dark:text-slate-200 outline-none focus:border-amber-500 cursor-pointer"
                                  >
                                    {labourUnitOptions.map(u => (
                                      <option key={u} value={u}>{u}</option>
                                    ))}
                                  </select>
                                </div>
                                <div className="col-span-2">
                                  <input
                                    type="number"
                                    step="1"
                                    min="0"
                                    placeholder="Rate ₹"
                                    value={lab.rate !== undefined && lab.rate !== '' ? lab.rate : (lab.cost !== undefined ? lab.cost : '')}
                                    onChange={(e) => handleLabourChange(idx, 'rate', e.target.value)}
                                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-900 dark:text-slate-100 text-right font-mono font-bold outline-none focus:border-amber-500"
                                  />
                                </div>
                                <div className="col-span-1 flex justify-center">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteLabour(idx)}
                                    className="p-1 text-slate-400 hover:text-red-500 flex justify-center"
                                    title="Delete Charge Row"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                            })}
                          </>
                        )}
                        <datalist id="preset_labour_options">
                          <option value="Labour Charge (Default)" label="Size & Rate Dropdown in Quotation (Below 12&quot;, 12-14&quot;, etc.)" />
                          <option value="CNC Cutting Charge" label="₹15/sqft - 3 mm thickness" />
                          <option value="Channel Bending Charge" label="₹10/m" />
                          <option value="Fiber Laser Cutting Charge" label="₹75-100/sqft" />
                          <option value="SS Titanium Bending" label="₹15/m" />
                          <option value="SS Titanium Welding" label="₹250/m" />
                          <option value="Erection Labour" label="₹1500" />
                          <option value="Transportation" label="₹40/km" />
                          <option value="Transportation Charges" label="₹40/km" />
                          <option value='Labour Charge Below 12"' label="₹250" />
                          <option value='Labour Charge 12" - 14"' label="₹300" />
                          <option value='Labour Charge 15" - 20"' label="₹350" />
                          <option value='Labour Charge 20" x 30"' label="₹400" />
                          <option value="Powder Coating Charge" />
                          <option value="Painting & Finishing" />
                          <option value="Site Visit & Recce" />
                          <option value="Packing & Forwarding" />
                          <option value="Crane / Scaffolding Lift" />
                        </datalist>
                      </div>
                    </>
                  );
                })()}
              </div>

              {/* Form Action Buttons */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowEditorModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-300 font-semibold text-xs rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl shadow-md transition flex items-center gap-1.5"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Saving...' : 'Save Preset Template'}</span>
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* 5. EXCEL BULK IMPORT MODAL */}
      <PresetExcelImportModal
        isOpen={showExcelModal}
        onClose={() => setShowExcelModal(false)}
        onImportSuccess={() => {
          fetchPresets();
        }}
      />

    </div>
  );
}
