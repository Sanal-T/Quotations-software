import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { 
  Sparkles, 
  X, 
  Check, 
  Layers, 
  DollarSign, 
  Tag, 
  Maximize2, 
  AlertCircle,
  HelpCircle,
  Plus
} from 'lucide-react';
import axios from 'axios';
import { STANDARD_UNITS, normalizeUnit } from '../utils/unitUtils';

export const PRESET_MATERIAL_CATEGORIES = [
  'ACP & Sheet Materials',
  'Acrylic & Polycarbonate',
  'LED & Electrical',
  'Power Supplies & Drivers',
  'Vinyl & Digital Print',
  'Flex & Banner',
  'Structure & Frame',
  'Channel & Profile',
  'Wood & Multiwood',
  'Neon & Special Lighting',
  'Hardware & Fasteners',
  'Paints & Coatings',
  'General / Other'
];

export default function AddCustomMaterialModal({
  isOpen,
  onClose,
  initialData = {},
  onMaterialSaved,
  targetSection = 'material' // 'material' | 'structure'
}) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('General / Other');
  const [customCategoryInput, setCustomCategoryInput] = useState('');
  const [unit, setUnit] = useState('SQFT');
  const [rate, setRate] = useState('');
  const [kg, setKg] = useState(''); // for structure materials
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const nameInputRef = useRef(null);

  // Sync initialData when modal opens
  useEffect(() => {
    if (isOpen) {
      const initialName = initialData?.name || '';
      setName(initialName);
      setUnit(normalizeUnit(initialData?.unit || (targetSection === 'structure' ? '14 Gauge' : 'SQFT')));
      setRate(initialData?.rate !== undefined && initialData?.rate !== '' ? String(initialData.rate) : '');
      setKg(initialData?.kg !== undefined && initialData?.kg !== '' ? String(initialData.kg) : '');
      setDescription(initialData?.description || '');
      
      const initialCat = initialData?.category || (targetSection === 'structure' ? 'Structure & Frame' : 'General / Other');
      if (PRESET_MATERIAL_CATEGORIES.includes(initialCat)) {
        setCategory(initialCat);
        setCustomCategoryInput('');
      } else if (initialCat) {
        setCategory('Custom');
        setCustomCategoryInput(initialCat);
      } else {
        setCategory('General / Other');
        setCustomCategoryInput('');
      }

      setError('');
      setTimeout(() => {
        nameInputRef.current?.focus();
        if (initialName) {
          nameInputRef.current?.select();
        }
      }, 60);
    }
  }, [isOpen, initialData, targetSection]);

  if (!isOpen) return null;

  const resolvedCategory = category === 'Custom' ? (customCategoryInput.trim() || 'Custom') : category;

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!name || !name.trim()) {
      setError('Material name is required.');
      nameInputRef.current?.focus();
      return;
    }

    try {
      setSaving(true);
      setError('');

      const cleanName = name.trim();
      const cleanUnit = normalizeUnit(unit);
      const cleanRate = rate !== '' ? parseFloat(rate) : 0;
      const cleanCat = resolvedCategory;

      let savedMaterial = null;

      if (targetSection === 'structure') {
        // Save to structure materials
        const payload = {
          item: cleanName,
          unit: cleanUnit,
          rate: cleanRate,
          kg: kg !== '' ? parseFloat(kg) : null
        };
        const res = await axios.post('/api/materials/structure', payload);
        savedMaterial = {
          id: res.data?.id,
          name: cleanName,
          item: cleanName,
          unit: cleanUnit,
          rate: cleanRate,
          default_rate: cleanRate,
          kg: payload.kg,
          category: 'Structure & Frame',
          is_custom: true,
          is_direct: true,
          target_section: 'structure'
        };
      } else {
        // Save to custom materials table
        const payload = {
          name: cleanName,
          unit: cleanUnit,
          rate: cleanRate,
          category: cleanCat
        };
        const res = await axios.post('/api/materials/custom', payload);
        savedMaterial = {
          id: res.data?.id || `custom_direct_${Date.now()}`,
          name: cleanName,
          unit: cleanUnit,
          rate: cleanRate,
          default_rate: cleanRate,
          category: cleanCat,
          description: description.trim(),
          is_custom: true,
          is_direct: true,
          target_section: 'material'
        };
      }

      if (typeof onMaterialSaved === 'function') {
        onMaterialSaved(savedMaterial);
      }
      onClose();
    } catch (err) {
      console.error('Error saving custom material:', err);
      const msg = err.response?.data?.error || err.message || 'Failed to save custom material.';
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
      <div 
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh] transition-all"
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 bg-gradient-to-r from-teal-500/10 via-orange-500/5 to-transparent flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center shadow-md shadow-amber-600/30">
              <Sparkles className="w-5 h-5 text-amber-300 animate-pulse" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>Add Custom Material</span>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-700/60">
                  System Saved
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Saved permanently into Custom Materials catalog and added to active quote.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            title="Close Modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{error}</span>
            </div>
          )}

          {/* Material Name */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5 flex items-center justify-between">
              <span>Material / Item Name *</span>
              <span className="text-[10px] text-amber-600 dark:text-amber-400 lowercase font-normal">required</span>
            </label>
            <input
              ref={nameInputRef}
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder='e.g. 4mm Eurobond Mirror Gold, 12W LED Strip, etc.'
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none transition"
              required
            />
          </div>

          {/* Category & Unit Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Category */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-medium focus:border-amber-500 outline-none cursor-pointer"
              >
                {PRESET_MATERIAL_CATEGORIES.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
                <option value="Custom">+ Custom Category...</option>
              </select>

              {category === 'Custom' && (
                <input
                  type="text"
                  value={customCategoryInput}
                  onChange={(e) => setCustomCategoryInput(e.target.value)}
                  placeholder="Enter custom category name"
                  className="w-full mt-2 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs outline-none focus:border-amber-500"
                />
              )}
            </div>

            {/* Standard Unit */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Unit of Measure
              </label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-mono font-bold focus:border-amber-500 outline-none cursor-pointer"
              >
                {STANDARD_UNITS.map(u => (
                  <option key={u} value={u}>{u}</option>
                ))}
                {targetSection === 'structure' && (
                  <>
                    <option value="14 Gauge">14 Gauge</option>
                    <option value="16 Gauge">16 Gauge</option>
                    <option value="18 Gauge">18 Gauge</option>
                  </>
                )}
              </select>
            </div>
          </div>

          {/* Rate & Optional Specs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Default Rate */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                <span>Default Rate (₹)</span>
                <span className="text-[10px] text-slate-400 font-normal">per {unit}</span>
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2 text-xs font-bold text-slate-400">₹</span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={rate}
                  onChange={(e) => setRate(e.target.value)}
                  placeholder="0.00"
                  className="w-full pl-7 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-mono font-bold focus:border-amber-500 outline-none"
                />
              </div>
            </div>

            {/* Size / Specs / Description */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Default Specs / Size
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder='e.g. 8x4, 12V 5A, 3mm thick'
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* If Structure Material, show Weight (KG) */}
          {targetSection === 'structure' && (
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Weight / Unit (KG)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={kg}
                onChange={(e) => setKg(e.target.value)}
                placeholder="e.g. 6.5"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-mono outline-none focus:border-amber-500"
              />
            </div>
          )}

          {/* Informational callout */}
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 text-[11.5px] flex items-start gap-2 leading-relaxed">
            <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <span>
              This material will be saved into the system's <strong>Custom Materials Catalog</strong> (`custom_materials` table) and will be instantly available in search suggestions across all quotations.
            </span>
          </div>
        </form>

        {/* Footer Actions */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving || !name.trim()}
            className="flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black font-bold text-xs shadow-md shadow-amber-600/20 transition disabled:opacity-50 cursor-pointer"
          >
            {saving ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                <span>Save to System & Add to Quote</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
