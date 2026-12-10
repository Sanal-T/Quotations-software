import React, { useState, useEffect } from 'react';
import { X, Plus, Trash2, Edit3, Save, Layers, AlertCircle, Check, FileText, Wrench, FileSpreadsheet } from 'lucide-react';
import axios from 'axios';
import SearchableSelect from './SearchableSelect';
import PresetExcelImportModal from './PresetExcelImportModal';
import { isAreaUnit, isDimensionApplicable, calculateQuantity, getUnitEquationText, STANDARD_UNITS, getUnitDimensionConfig, DIMENSION_UNITS, getDefaultDimUnit, convertSheetRateOnUnitChange, normalizeUnit, isWireLetterWidthItem, calculateWireMeters, getWireEquationText, isSiliconCurveLengthItem, calculateSiliconQty, getSiliconEquationText } from '../utils/unitUtils';
import { PRESET_CATEGORIES, getCategoryInfo } from '../utils/presetUtils';
import { PRODUCTION_LABOUR_PRESETS, CNC_CUTTING_THICKNESS_PRESETS, isCncCuttingCharge, matchCncPreset, STANDARD_OPERATIONAL_CHARGES, labourUnitOptions } from './Step2Manager';
import { POWER_SUPPLY_OPTIONS, IMPEX_POWER_SUPPLIES, OSRAM_POWER_SUPPLIES, isPowerSupplyItem, matchPowerSupply } from '../utils/powerSupplyUtils';
import { useDialog } from '../context/DialogContext';

export default function PresetManagerModal({ presets, onRefresh, onClose, editingPreset, setEditingPreset }) {
  const { confirm, alert } = useDialog();
  const [activeTab, setActiveTab] = useState(editingPreset ? 'editor' : 'list');
  const [materialsList, setMaterialsList] = useState([]);
  const [showExcelModal, setShowExcelModal] = useState(false);

  useEffect(() => {
    const fetchMaterials = async () => {
      try {
        const res = await axios.get('/api/materials');
        setMaterialsList(res.data || []);
      } catch (e) {
        console.error('Failed to load materials in preset modal:', e);
      }
    };
    fetchMaterials();
  }, []);

  // Form State for editing or creating
  const [formData, setFormData] = useState(editingPreset || {
    title: '',
    category: 'Signage (BS)',
    description: '',
    material_items: [],
    frame_items: [],
    labour_items: []
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Start editing a preset
  const handleStartEdit = (preset) => {
    setFormData({
      id: preset.id,
      title: preset.title || '',
      category: preset.category || 'General',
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
    setActiveTab('editor');
  };

  // Start creating new preset
  const handleStartCreate = () => {
    setFormData({
      title: '',
      category: 'General',
      description: '',
      material_items: [
        { id: Date.now(), name: 'Sample Material', description: '4\' x 2\'', width: 4, height: 2, sqft: 8, unit: 'SQFT', rate: 100, total: 800 }
      ],
      frame_items: [],
      labour_items: [
        { id: Date.now() + 1, name: 'Labour & Fabrication', size: '-', unit: 'LS', rate: 1500, cost: 1500, hint: 'Per job' }
      ]
    });
    setActiveTab('editor');
  };

  // Delete Preset
  const handleDeletePreset = async (id, title) => {
    const isConfirmed = await confirm({
      title: `Delete Preset "${title}"?`,
      message: `Are you sure you want to permanently delete preset "${title}"?`,
      confirmText: 'Yes, Delete',
      cancelText: 'Cancel',
      type: 'danger',
      icon: 'trash'
    });
    if (!isConfirmed) return;
    try {
      await axios.delete(`/api/presets/${id}`);
      onRefresh();
    } catch (err) {
      console.error('Delete preset failed:', err);
      await alert({
        title: 'Error Deleting Preset',
        message: 'Failed to delete preset template from database.',
        type: 'danger'
      });
    }
  };

  // Save Preset Form (Create or Update)
  const handleSavePreset = async (e) => {
    e.preventDefault();
    if (!formData.title || !formData.title.trim()) {
      setError('Preset Title is required.');
      return;
    }

    try {
      setSaving(true);
      setError('');
      const payload = {
        ...formData,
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

      if (formData.id) {
        // Update
        await axios.put(`/api/presets/${formData.id}`, payload);
      } else {
        // Create
        await axios.post('/api/presets', payload);
      }
      await onRefresh();
      setActiveTab('list');
    } catch (err) {
      console.error('Save preset error:', err);
      setError(err.response?.data?.error || 'Failed to save preset.');
    } finally {
      setSaving(false);
    }
  };

  // Helper form field updates
  const handleFieldChange = (field, val) => {
    setFormData(prev => ({ ...prev, [field]: val }));
  };

  // Material item grid helpers in preset editor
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

    if (field === 'unit') {
      const prevUnit = editingPreset.material_items[idx]?.unit || 'Sq.Ft';
      currentItem.rate = convertSheetRateOnUnitChange(currentItem.name, currentItem.rate, prevUnit, val, materialsList);
      currentItem.dim_unit = getDefaultDimUnit(val);
    }

    const isWire = isWireLetterWidthItem(currentItem.name);
    const isSilicon = isSiliconCurveLengthItem(currentItem.name);
    const applicable = !isWire && !isSilicon && isDimensionApplicable(currentItem.unit);
    const rate = parseFloat(currentItem.rate) || 0;

    if (isWire) {
      currentItem.unit = 'MTR';
      currentItem.height = '';
      if (field === 'letter_width_in' || field === 'width') {
        currentItem.letter_width_in = val;
        currentItem.width = val;
        const rawVal = val === '' ? 0 : (parseFloat(val) || 0);
        currentItem.sqft = rawVal > 0 ? calculateWireMeters(rawVal) : 0;
      } else if (field === 'sqft') {
        currentItem.sqft = val === '' ? '' : (parseFloat(val) || 0);
      }
    } else if (isSilicon) {
      currentItem.unit = 'NOS';
      currentItem.height = '';
      currentItem.dim_unit = 'm';
      if (field === 'curve_length' || field === 'width') {
        currentItem.curve_length = val;
        currentItem.width = val;
        const rawVal = val === '' ? 0 : (parseFloat(val) || 0);
        currentItem.sqft = rawVal > 0 ? calculateSiliconQty(rawVal) : 0;
      } else if (field === 'sqft') {
        currentItem.sqft = val === '' ? '' : (parseFloat(val) || 0);
      }
    } else if (applicable) {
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
      // Non-dimensional unit (nos, PC, Kg, Ltr, etc.): Clear unnecessary W & H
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
    setFormData(prev => ({
      ...prev,
      material_items: [
        ...prev.material_items,
        {
          id: Date.now(),
          name: 'Power Supply',
          description: '',
          width: '',
          height: '',
          dim_unit: 'in',
          sqft: 1,
          unit: 'nos',
          rate: 0,
          total: 0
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
          name: 'Vinyl Print',
          description: '',
          width: '',
          height: '',
          dim_unit: 'in',
          sqft: 0,
          unit: 'SQFT',
          rate: 0,
          total: 0
        }
      ]
    }));
  };

  const handleAddFlex = () => {
    setFormData(prev => ({
      ...prev,
      material_items: [
        ...prev.material_items,
        {
          id: Date.now(),
          name: 'Flex Print',
          description: '',
          width: '',
          height: '',
          dim_unit: 'in',
          sqft: 0,
          unit: 'SQFT',
          rate: 0,
          total: 0
        }
      ]
    }));
  };

  const handleAddAcp = () => {
    setFormData(prev => ({
      ...prev,
      material_items: [
        ...prev.material_items,
        {
          id: Date.now(),
          name: 'ACP',
          description: '',
          width: '',
          height: '',
          dim_unit: 'in',
          sqft: 0,
          unit: 'SQFT',
          rate: 0,
          total: 0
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

  // Labour item grid helpers in preset editor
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
        if (matchedOp.size) current.size = matchedOp.size;
        if (matchedOp.hint) current.hint = matchedOp.hint;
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
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-fadeIn">
        
        {/* Header */}
        <div className="px-6 py-4 bg-slate-800/80 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-500/20 text-amber-400 rounded-lg">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-100 uppercase tracking-wide">Work & Product Presets Manager</h2>
              <p className="text-xs text-slate-400">Configure, add, or edit reusable product specification templates</p>
            </div>
          </div>
          
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-lg transition-all"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Toggle Bar */}
        <div className="px-6 py-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
          <div className="flex gap-2">
            <button
              onClick={() => setActiveTab('list')}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-all ${
                activeTab === 'list'
                  ? 'bg-amber-500 text-slate-950 shadow-md'
                  : 'bg-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              Presets Catalog ({presets.length})
            </button>
            <button
              onClick={handleStartCreate}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
                activeTab === 'editor' && !formData.id
                  ? 'bg-amber-500 text-slate-950 shadow-md'
                  : 'bg-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add New Preset</span>
            </button>

            <button
              onClick={() => setShowExcelModal(true)}
              className="px-3 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30"
              title="Bulk import or update presets from Excel"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-amber-400" />
              <span>Import Excel</span>
            </button>
          </div>

          {activeTab === 'editor' && (
            <span className="text-xs text-amber-400 font-semibold">
              {formData.id ? `Editing: ${formData.title}` : 'Creating New Preset Template'}
            </span>
          )}
        </div>

        {/* Modal Body */}
        <div className="p-6 flex-1 overflow-y-auto space-y-4">
          
          {/* TAB 1: PRESETS CATALOG LIST */}
          {activeTab === 'list' && (
            <div className="space-y-3">
              {presets.length === 0 ? (
                <div className="p-8 text-center bg-slate-950/50 rounded-xl border border-slate-800 text-slate-400">
                  <p className="text-sm font-semibold">No preset templates found.</p>
                  <p className="text-xs mt-1">Click "Add New Preset" above to create your first template.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {presets.map((preset) => (
                    <div
                      key={preset.id}
                      className="p-4 bg-slate-950/60 border border-slate-800 hover:border-amber-500/40 rounded-xl flex flex-col justify-between transition-all group"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-bold text-sm text-slate-100 group-hover:text-amber-400 transition-colors">
                            {preset.title}
                          </h4>
                          <span className="px-2 py-0.5 text-[10px] font-semibold bg-slate-800 text-amber-300 rounded-md border border-slate-700 shrink-0">
                            {preset.category || 'General'}
                          </span>
                        </div>

                        <p className="text-xs text-slate-400 mt-2 line-clamp-2 whitespace-pre-line font-mono bg-slate-900/80 p-2 rounded border border-slate-800">
                          {preset.description || 'No description template'}
                        </p>

                        <div className="mt-3 flex items-center gap-4 text-[11px] text-slate-400">
                          <span>{preset.material_items?.length || 0} Materials</span>
                          <span>•</span>
                          <span>{preset.labour_items?.length || 0} Labour Charges</span>
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleStartEdit(preset)}
                          className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs rounded-lg transition-all flex items-center gap-1"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-amber-400" />
                          <span>Edit</span>
                        </button>
                        <button
                          onClick={() => handleDeletePreset(preset.id, preset.title)}
                          className="px-3 py-1.5 bg-slate-800 hover:bg-red-500/20 text-slate-400 hover:text-red-400 font-semibold text-xs rounded-lg transition-all flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: PRESET EDITOR FORM */}
          {activeTab === 'editor' && (
            <form onSubmit={handleSavePreset} className="space-y-5">
              
              {error && (
                <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Title & Category Inputs */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-950/60 p-4 rounded-xl border border-slate-800">
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-300 uppercase tracking-wide mb-1">
                    Preset Template Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.title}
                    onChange={(e) => handleFieldChange('title', e.target.value)}
                    placeholder="e.g. 3D Acrylic LED Letters (8' x 3')"
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 uppercase tracking-wide mb-1">
                    Category
                  </label>
                  <select
                    value={formData.category || 'Signage (BS)'}
                    onChange={(e) => handleFieldChange('category', e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 focus:ring-2 focus:ring-amber-500 font-medium cursor-pointer"
                  >
                    {PRESET_CATEGORIES.map(c => (
                      <option key={c.id} value={c.fullLabel}>{c.fullLabel}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Specification Text Template */}
              <div>
                <label className="block text-xs font-bold text-slate-300 uppercase tracking-wide mb-1">
                  Work Specification Description Template
                </label>
                <textarea
                  rows={3}
                  value={formData.description}
                  onChange={(e) => handleFieldChange('description', e.target.value)}
                  placeholder="Enter detailed work specification text format..."
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg p-3 text-xs text-slate-100 focus:ring-2 focus:ring-amber-500 font-mono"
                />
              </div>

              {/* Materials Grid */}
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                    <FileText className="w-4 h-4" />
                    <span>Default Material Items ({formData.material_items.length})</span>
                  </h4>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAddLedStrip}
                      className="px-2.5 py-1 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 text-xs font-semibold rounded-lg transition-all flex items-center gap-1 border border-cyan-500/30"
                      title="Quick add LED Strip"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>LED Strip</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddLedModule}
                      className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-xs font-semibold rounded-lg transition-all flex items-center gap-1 border border-amber-500/30"
                      title="Quick add LED Module"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>LED Module</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddVinyl}
                      className="px-2.5 py-1 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-xs font-semibold rounded-lg transition-all flex items-center gap-1 border border-rose-500/30"
                      title="Quick add Vinyl Print with custom dropdown"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Vinyl Print</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddFlex}
                      className="px-2.5 py-1 bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 text-xs font-semibold rounded-lg transition-all flex items-center gap-1 border border-blue-500/30"
                      title="Quick add Flex Print with custom dropdown"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Flex Print</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddAcp}
                      className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-xs font-semibold rounded-lg transition-all flex items-center gap-1 border border-amber-500/30"
                      title="Quick add ACP with custom dropdown"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>ACP</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddPowerSupply}
                      className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-xs font-semibold rounded-lg transition-all flex items-center gap-1 border border-amber-500/30"
                      title="Add Power Supply with warranty & wattage options"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Power Supply</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddMaterial}
                      className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-xs font-semibold rounded-lg transition-all flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Item</span>
                    </button>
                  </div>
                </div>

                {formData.material_items.length > 0 && (
                  <div className="grid grid-cols-12 gap-2 px-3 py-1.5 bg-slate-900 rounded-lg text-[10px] font-bold text-slate-400 uppercase tracking-wider border border-slate-800">
                    <div className="col-span-3">Material / Item Name</div>
                    <div className="col-span-2 text-center">W (Width/Qty/Inches)</div>
                    <div className="col-span-2 text-center">H (Height/Calc Mtr)</div>
                    <div className="col-span-2 text-center">Unit</div>
                    <div className="col-span-2 text-right">Rate (₹)</div>
                    <div className="col-span-1 text-center">Del</div>
                  </div>
                )}

                <div className="space-y-2">
                  {formData.material_items.length === 0 ? (
                    <div className="py-4 px-3 text-center text-xs text-slate-500 italic bg-slate-900/50 rounded-xl border border-dashed border-slate-800">
                      No material items added. Click <span className="text-amber-400 font-bold">+ Add Item</span> or <span className="text-amber-400 font-bold">+ Power Supply</span> to add materials to this preset.
                    </div>
                  ) : (
                    formData.material_items.map((mat, idx) => {
                      const isWire = isWireLetterWidthItem(mat.name);
                      const isSilicon = isSiliconCurveLengthItem(mat.name);
                      const dimConfig = getUnitDimensionConfig(mat.unit, mat.dim_unit);
                      const isDim = !isWire && !isSilicon && isDimensionApplicable(mat.unit);
                      const isPs = isPowerSupplyItem(mat.name);
                      const matchedPs = isPs ? matchPowerSupply(mat.name, mat.description, mat.rate) : null;

                      return (
                        <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-slate-900 p-2 rounded-lg border border-slate-800">
                          <div className="col-span-3">
                            <SearchableSelect
                              options={materialsList}
                              value={mat.name || ''}
                              onChange={(val) => handleMaterialChange(idx, 'name', val)}
                              placeholder="Select/Search Material..."
                            />
                            {isPs && (
                              <div className="mt-1.5 flex items-center gap-1 bg-slate-950/90 p-1 rounded border border-amber-500/40">
                                <span className="text-[10px] font-bold text-amber-400 shrink-0">Select:</span>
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
                                  className="w-full text-xs font-semibold bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-amber-300 focus:outline-none focus:ring-1 focus:ring-amber-400 cursor-pointer"
                                  title="Select Power Supply Model"
                                >
                                  <option value="">Choose option</option>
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
                            {isWire ? (
                              <div className="relative flex items-center">
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  placeholder='Value (")'
                                  title='Enter letter width in inches (")'
                                  value={mat.letter_width_in !== undefined && mat.letter_width_in !== '' ? mat.letter_width_in : (mat.width !== undefined && mat.width !== '' ? mat.width : '')}
                                  onChange={(e) => handleMaterialChange(idx, 'letter_width_in', e.target.value)}
                                  className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 pr-11 text-xs text-slate-100 text-center font-mono font-bold focus:ring-1 focus:ring-amber-400"
                                />
                                <span className="absolute right-1 text-[10px] font-bold text-amber-400 bg-slate-700 rounded px-1.5 py-0.5 border border-slate-600 pointer-events-none select-none">
                                  in (")
                                </span>
                              </div>
                            ) : isSilicon ? (
                              <div className="relative flex items-center">
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  placeholder='Curve (m)'
                                  title='Enter curve length in meters (m) - calculates Silicon & Channel Bending'
                                  value={mat.curve_length !== undefined && mat.curve_length !== '' ? mat.curve_length : (mat.width !== undefined && mat.width !== '' ? mat.width : '')}
                                  onChange={(e) => handleMaterialChange(idx, 'curve_length', e.target.value)}
                                  className="w-full bg-slate-800 border border-amber-500/80 rounded px-2 py-1 pr-11 text-xs text-slate-100 text-center font-mono font-bold focus:ring-1 focus:ring-amber-400"
                                />
                                <span className="absolute right-1 text-[10px] font-bold text-amber-400 bg-amber-900/50 rounded px-1.5 py-0.5 border border-amber-600 pointer-events-none select-none">
                                  m
                                </span>
                              </div>
                            ) : isDim ? (
                              <div className="relative flex items-center">
                                <input
                                  type="number"
                                  step="any"
                                  placeholder={dimConfig.wPlaceholder}
                                  title={dimConfig.wTitle}
                                  value={mat.width !== undefined ? mat.width : ''}
                                  onChange={(e) => handleMaterialChange(idx, 'width', e.target.value)}
                                  className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 pr-11 text-xs text-slate-100 text-center font-mono"
                                />
                                <select
                                  data-no-enter-nav="true"
                                  tabIndex={-1}
                                  value={dimConfig.dimUnit}
                                  onChange={(e) => handleMaterialChange(idx, 'dim_unit', e.target.value)}
                                  className="absolute right-1 text-[10px] font-bold text-amber-400 bg-slate-700 hover:bg-slate-600 rounded px-1 py-0.5 cursor-pointer outline-none border border-slate-600 transition"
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
                                className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 text-center font-mono"
                              />
                            )}
                          </div>

                          <div className="col-span-2">
                            {isWire ? (
                              <div className="relative flex items-center" title="Calculated Wire in meters: (((value * 7.5)/12)/3.281)*1.5">
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  placeholder="0 m"
                                  title='Calculated: (((value * 7.5)/12)/3.281)*1.5'
                                  value={mat.sqft !== undefined && mat.sqft !== null && mat.sqft !== '' && mat.sqft !== 0 ? mat.sqft : ''}
                                  onChange={(e) => handleMaterialChange(idx, 'sqft', e.target.value)}
                                  className="w-full bg-amber-950/30 border border-amber-600/60 rounded px-2 py-1 pr-8 text-xs text-amber-300 text-center font-mono font-extrabold focus:outline-none focus:ring-1 focus:ring-amber-400"
                                />
                                <span className="absolute right-1 text-[10px] font-extrabold text-amber-400 bg-amber-900/50 rounded px-1 py-0.5 pointer-events-none select-none">
                                  m
                                </span>
                              </div>
                            ) : isSilicon ? (
                              <div className="relative flex items-center" title="Calculated Silicon: Math.ceil(curve length / 12)">
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  placeholder="0 NOS"
                                  title={getSiliconEquationText(mat.curve_length || mat.width, mat.sqft) || 'Calculated: Math.ceil(curve length / 12)'}
                                  value={mat.sqft !== undefined && mat.sqft !== null && mat.sqft !== '' && mat.sqft !== 0 ? mat.sqft : ''}
                                  onChange={(e) => handleMaterialChange(idx, 'sqft', e.target.value)}
                                  className="w-full bg-amber-950/30 border border-amber-600/60 rounded px-2 py-1 pr-11 text-xs text-amber-300 text-center font-mono font-extrabold focus:outline-none focus:ring-1 focus:ring-amber-400"
                                />
                                <span className="absolute right-1 text-[10px] font-extrabold text-amber-400 bg-amber-900/50 rounded px-1 py-0.5 pointer-events-none select-none">
                                  NOS
                                </span>
                              </div>
                            ) : isDim ? (
                              <div className="relative flex items-center">
                                <input
                                  type="number"
                                  step="any"
                                  placeholder={dimConfig.hPlaceholder}
                                  title={dimConfig.hTitle}
                                  value={mat.height !== undefined ? mat.height : ''}
                                  onChange={(e) => handleMaterialChange(idx, 'height', e.target.value)}
                                  className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 pr-11 text-xs text-slate-100 text-center font-mono"
                                />
                                <select
                                  data-no-enter-nav="true"
                                  tabIndex={-1}
                                  value={dimConfig.dimUnit}
                                  onChange={(e) => handleMaterialChange(idx, 'dim_unit', e.target.value)}
                                  className="absolute right-1 text-[10px] font-bold text-amber-400 bg-slate-700 hover:bg-slate-600 rounded px-1 py-0.5 cursor-pointer outline-none border border-slate-600 transition"
                                  title="Select dimension unit (in, ft, m, mm, cm)"
                                >
                                  {DIMENSION_UNITS.map(d => (
                                    <option key={d.id} value={d.id}>{d.label}</option>
                                  ))}
                                </select>
                              </div>
                            ) : (
                              <div className="text-center font-mono text-xs text-slate-500 py-1 bg-slate-950/60 rounded border border-slate-800" title="Not applicable for unit">
                                -
                              </div>
                            )}
                          </div>

                          <div className="col-span-2">
                            <select
                              value={normalizeUnit(mat.unit || 'SQFT')}
                              onChange={(e) => handleMaterialChange(idx, 'unit', normalizeUnit(e.target.value))}
                              className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 font-semibold cursor-pointer"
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
                              className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 text-right font-mono"
                            />
                          </div>

                          <button
                            type="button"
                            onClick={() => handleDeleteMaterial(idx)}
                            className="col-span-1 p-1 text-slate-400 hover:text-red-400 flex justify-center transition"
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
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
                {(() => {
                  const hasDefaultLabour = (formData.labour_items || []).some(
                    l => (l.name || '').toLowerCase().includes('labour charge (default)') ||
                         (l.name || '').toLowerCase() === 'production labour'
                  );

                  return (
                    <>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1">
                        <div>
                          <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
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
                            className="px-2.5 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-xs font-bold rounded-lg border border-amber-500/40 transition flex items-center gap-1.5 shadow-sm"
                            title="Add Labour Charge (Default) with size & cost dropdown for quotes"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Labour Charge (Default)</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleAddCncCutting}
                            className="px-2.5 py-1.5 bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 text-xs font-bold rounded-lg border border-sky-500/40 transition flex items-center gap-1.5 shadow-sm"
                            title="Add CNC Cutting Charge with thickness dropdown (3mm, 4mm, 5mm, etc.)"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>CNC Cutting Charge</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleAddOtherCharge}
                            className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-lg border border-slate-700 transition flex items-center gap-1.5 shadow-sm"
                            title="Add custom charge (Bending, Painting, Transportation, etc.)"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Other Charge</span>
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {formData.labour_items.length === 0 ? (
                          <div className="py-4 px-3 text-center text-xs text-slate-500 italic bg-slate-900/50 rounded-lg border border-dashed border-slate-800">
                            No labour charges added yet. Click <span className="text-amber-400 font-bold">Labour Charge (Default)</span>, <span className="text-sky-400 font-bold">CNC Cutting</span>, or <span className="font-bold text-slate-300">Add Other Charge</span> above.
                          </div>
                        ) : (
                          <>
                            <div className="grid grid-cols-12 gap-2 px-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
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
                              <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-slate-900 p-2 rounded-lg border border-slate-800">
                                <div className="col-span-4">
                                  <input
                                    type="text"
                                    list="preset_manager_labour_options"
                                    placeholder="Expense Name (e.g. CNC Cutting)"
                                    value={lab.name || ''}
                                    onChange={(e) => handleLabourChange(idx, 'name', e.target.value)}
                                    className="w-full bg-slate-800 border border-slate-700 rounded px-2.5 py-1 text-xs text-slate-100 font-semibold outline-none focus:border-amber-500"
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
                                      className="w-full bg-slate-800 border border-sky-500/60 rounded px-2 py-1 text-xs text-sky-200 font-mono font-semibold text-center outline-none focus:border-sky-400 cursor-pointer shadow-sm"
                                      title="Select CNC cutting thickness"
                                    >
                                      <option value="none">- Select Thickness -</option>
                                      {CNC_CUTTING_THICKNESS_PRESETS.map(p => (
                                        <option key={p.id} value={p.id}>
                                          {p.size} (₹{p.rate}/sqft)
                                        </option>
                                      ))}
                                      <option value="custom">Custom...</option>
                                    </select>
                                  ) : (
                                    <input
                                      type="text"
                                      placeholder="Size / Spec (e.g. 3 mm)"
                                      value={lab.size !== undefined ? lab.size : '-'}
                                      onChange={(e) => handleLabourChange(idx, 'size', e.target.value)}
                                      className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 font-mono text-center outline-none focus:border-amber-500"
                                    />
                                  )}
                                </div>
                                <div className="col-span-2">
                                  <select
                                    value={lab.unit || (isCnc ? 'Sq.Ft' : 'Job')}
                                    onChange={(e) => handleLabourChange(idx, 'unit', e.target.value)}
                                    className="w-full bg-slate-800 border border-slate-700 rounded px-1.5 py-1 text-xs font-semibold text-slate-200 outline-none focus:border-amber-500 cursor-pointer"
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
                                    className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 text-right font-mono font-bold outline-none focus:border-amber-500"
                                  />
                                </div>
                                <div className="col-span-1 flex justify-center">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteLabour(idx)}
                                    className="p-1 text-slate-400 hover:text-red-400 flex justify-center"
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
                        <datalist id="preset_manager_labour_options">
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
              <div className="pt-4 border-t border-slate-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('list')}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs rounded-lg transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-lg shadow-md hover:shadow-amber-500/20 transition-all flex items-center gap-1.5"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Saving...' : 'Save Preset Template'}</span>
                </button>
              </div>

            </form>
          )}

        </div>
      </div>

      <PresetExcelImportModal
        isOpen={showExcelModal}
        onClose={() => setShowExcelModal(false)}
        onImportSuccess={() => {
          if (onRefresh) onRefresh();
        }}
      />
    </div>
  );
}
