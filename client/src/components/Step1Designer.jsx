import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { handleEnterKeyNavigation } from '../utils/keyboardNavigation';
import { 
  Layers, 
  FileText, 
  Ruler, 
  Calendar, 
  MapPin, 
  Phone, 
  User, 
  Plus, 
  Trash2, 
  Upload, 
  Image as ImageIcon, 
  Grid,
  Send,
  Sparkles,
  Search,
  ChevronDown,
  Calculator,
  MoveUp,
  MoveDown,
  Copy,
  X,
  Sun,
  Moon,
  Lock,
  Unlock
} from 'lucide-react';
import SearchableSelect from './SearchableSelect';
import UndoRedoButtons from './UndoRedoButtons';
import PresetSelector from './PresetSelector';
import ProductTabs from './ProductTabs';
import { isAreaUnit, isLinearUnit, isDimensionApplicable, calculateQuantity, getUnitEquationText, normalizeUnit, getUnitDimensionConfig, DIMENSION_UNITS, getDefaultDimUnit, STANDARD_UNITS } from '../utils/unitUtils';
import { PRESET_CATEGORIES } from '../utils/presetUtils';
import { POWER_SUPPLY_OPTIONS, IMPEX_POWER_SUPPLIES, OSRAM_POWER_SUPPLIES, isPowerSupplyItem, matchPowerSupply } from '../utils/powerSupplyUtils';
import { canUnlockQuote } from '../utils/authUtils';
import axios from 'axios';

export default function Step1Designer({
  currentUser,
  quoteData,
  updateQuoteData,
  materialsList = [],
  onNextStep,
  canUndo,
  canRedo,
  undo,
  redo,
  isLocked,
  onUnlockQuote
}) {
  const navigate = useNavigate();
  const [uploadingCategory, setUploadingCategory] = useState(null);
  const [uploadError, setUploadError] = useState('');

  const containerRef = useRef(null);
  const shouldFocusNewRowRef = useRef(false);

  const products = Array.isArray(quoteData.products) && quoteData.products.length > 0
    ? quoteData.products
    : [{ id: 'prod_1', title: '', rounded_total: quoteData.rounded_total || 0 }];
  const activeIndex = typeof quoteData.activeProductIndex === 'number'
    ? Math.min(Math.max(0, quoteData.activeProductIndex), products.length - 1)
    : 0;
  const currentProduct = products[activeIndex] || products[0];

  const rawImages = currentProduct.images || {};
  const images = {
    signage: rawImages.signage || currentProduct.mockup_image || '',
    day_view: rawImages.day_view || '',
    night_view: rawImages.night_view || '',
    consumption: Array.isArray(rawImages.consumption)
      ? rawImages.consumption
      : (rawImages.consumption ? [rawImages.consumption] : [])
  };

  const currentMaterials = Array.isArray(currentProduct.material_items) ? currentProduct.material_items : [];
  const currentFrameItems = Array.isArray(currentProduct.frame_items) ? currentProduct.frame_items : [];

  // Update top-level metadata fields
  const handleMetaChange = (field, value) => {
    updateQuoteData({ [field]: value });
  };

  // Forward Quote from Designer to Cost Manager
  const handleForwardToCostManager = async () => {
    let currentId = quoteData.quote_id;

    // Auto-fetch next Quote ID if blank
    if (!currentId) {
      try {
        const nextRes = await axios.get('/api/quotes/next-id');
        if (nextRes.data && nextRes.data.nextQuoteId) {
          currentId = nextRes.data.nextQuoteId;
        }
      } catch (e) {
        console.error('Error auto-generating quote ID:', e);
      }
    }

    const clientName = quoteData.client_name || 'Signature Foam';
    const projectName = quoteData.project_name || 'Signage Project';

    try {
      const updatedQuote = {
        ...quoteData,
        quote_id: currentId || `QT-${Date.now()}`,
        client_name: clientName,
        project_name: projectName,
        status: 'Forwarded to Cost Manager'
      };
      updateQuoteData({
        quote_id: updatedQuote.quote_id,
        client_name: clientName,
        project_name: projectName,
        status: 'Forwarded to Cost Manager'
      });
      await axios.post('/api/quotes', {
        ...updatedQuote,
        currentUser
      });
      if (currentUser?.department === 'Designers') {
        alert(`Quote ${updatedQuote.quote_id} forwarded to Cost Manager successfully!`);
        navigate('/dashboard');
      } else if (onNextStep) {
        onNextStep();
      } else {
        navigate(`/quote/step2?id=${updatedQuote.quote_id}`);
      }
    } catch (err) {
      console.error('Forward quote error:', err);
      const errMsg = err.response?.data?.error || err.message || 'Failed to forward quote to Cost Manager.';
      alert(`Forward Error: ${errMsg}`);
    }
  };

  // Dynamic list of standard unit options generated from master catalog & standard defaults
  const standardUnits = useMemo(() => {
    const catalogUnits = (materialsList || []).map(m => normalizeUnit(m.unit)).filter(Boolean);
    return Array.from(new Set([...STANDARD_UNITS, ...catalogUnits]));
  }, [materialsList]);

  // Main Material Grid updates
  const handleGridChange = (index, field, value) => {
    const updatedItems = [...currentMaterials];
    const currentItem = { ...updatedItems[index], [field]: value };

    // Material dropdown selection auto-populates unit, rate, and standard width & height specs
    if (field === 'name') {
      if (isPowerSupplyItem(value)) {
        const matchedPs = matchPowerSupply(value, currentItem.description);
        if (matchedPs) {
          currentItem.name = matchedPs.name;
          currentItem.description = `${matchedPs.wattage} - ${matchedPs.warranty}`;
          currentItem.rate = matchedPs.rate !== undefined ? matchedPs.rate : currentItem.rate;
          currentItem.unit = matchedPs.unit || 'nos';
        } else {
          const defaultPs = POWER_SUPPLY_OPTIONS[0];
          currentItem.name = defaultPs.name;
          currentItem.description = `${defaultPs.wattage} - ${defaultPs.warranty}`;
          currentItem.rate = defaultPs.rate;
          currentItem.unit = defaultPs.unit || 'nos';
        }
      } else {
        const matchedMat = materialsList.find(m => (m.name || '').trim().toLowerCase() === (value || '').trim().toLowerCase());
        if (matchedMat) {
          const selectedRate = matchedMat.default_rate !== undefined ? matchedMat.default_rate : (matchedMat.rate !== undefined ? matchedMat.rate : currentItem.rate);
          currentItem.rate = selectedRate;
          currentItem.unit = matchedMat.unit || currentItem.unit || 'SQFT';

          // Auto-extract width & height from material title e.g. "8 X 4", "144" x 48"", "10x4", "8x4"
          const dimMatch = value.match(/(\d+(?:\.\d+)?)\s*(?:"|'|ft|in)?\s*[\*xX]\s*(\d+(?:\.\d+)?)/);
          if (dimMatch) {
            const parsedW = parseFloat(dimMatch[1]);
            const parsedH = parseFloat(dimMatch[2]);
            if (!isNaN(parsedW) && !isNaN(parsedH) && parsedW > 0 && parsedH > 0) {
              currentItem.width = parsedW;
              currentItem.height = parsedH;
              if (!currentItem.description || currentItem.description.trim() === '') {
                currentItem.description = `${parsedW}' x ${parsedH}'`;
              }
            }
          }
        }
      }
    }

    // Auto-calculate Quantity and Total Amount based on standard equations
    const applicable = isDimensionApplicable(currentItem.unit);
    const rate = parseFloat(currentItem.rate) || 0;

    if (applicable) {
      const w = parseFloat(currentItem.width) || 0;
      const h = parseFloat(currentItem.height) || 0;
      const dimUnit = currentItem.dim_unit || getDefaultDimUnit(currentItem.unit);
      currentItem.dim_unit = dimUnit;
      if (field === 'sqft') {
        currentItem.sqft = value === '' ? '' : (parseFloat(value) || 0);
      } else if (w > 0 && h > 0) {
        currentItem.sqft = calculateQuantity(w, h, currentItem.unit, currentItem.sqft, dimUnit);
      } else if (field === 'width' || field === 'height' || field === 'unit' || field === 'dim_unit') {
        currentItem.sqft = calculateQuantity(w, h, currentItem.unit, currentItem.sqft, dimUnit);
      }
    } else {
      // Non-dimensional unit (nos, Roll, pkt, LS, Kg, Ltr, PC): Clear width & height
      currentItem.width = '';
      currentItem.height = '';
      if (field === 'sqft') {
        currentItem.sqft = value === '' ? '' : (parseFloat(value) || 0);
      } else if (currentItem.sqft === undefined || currentItem.sqft === '' || currentItem.sqft === 0) {
        currentItem.sqft = 0;
      }
    }

    const qtyOrSqft = (currentItem.sqft !== '' && currentItem.sqft !== undefined && currentItem.sqft !== null) ? (parseFloat(currentItem.sqft) || 0) : 0;
    currentItem.total = Number((qtyOrSqft * rate).toFixed(2));
    updatedItems[index] = currentItem;

    updateQuoteData({ material_items: updatedItems });
  };

  const scrollToRowElement = (selectorOrIndex, andFocus = false) => {
    requestAnimationFrame(() => {
      setTimeout(() => {
        let targetEl = null;
        if (typeof selectorOrIndex === 'string') {
          const matching = document.querySelectorAll(selectorOrIndex);
          if (matching && matching.length > 0) {
            targetEl = matching[matching.length - 1];
          }
        } else if (typeof selectorOrIndex === 'number') {
          const matching = document.querySelectorAll('tbody tr[data-material-row="true"]');
          if (matching && matching[selectorOrIndex]) {
            targetEl = matching[selectorOrIndex];
          }
        }
        if (targetEl) {
          const rect = targetEl.getBoundingClientRect();
          const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
          const isComfortable = rect.top >= 130 && rect.bottom <= (viewportHeight - 140);
          if (!isComfortable) {
            const targetTop = Math.max(160, Math.min(viewportHeight * 0.55, viewportHeight - 200));
            const scrollOffset = rect.top - targetTop;
            window.scrollBy({
              top: scrollOffset,
              behavior: 'smooth'
            });
          }
          if (andFocus) {
            const trigger = targetEl.querySelector('button[data-enter-nav="true"]') || targetEl.querySelector('input, select');
            trigger?.focus({ preventScroll: true });
          }
        }
      }, 60);
    });
  };

  // Add row to Main Material Grid
  const handleAddRow = () => {
    const newItem = {
      id: Date.now(),
      name: '',
      description: '',
      width: '',
      height: '',
      dim_unit: 'in',
      sqft: 0,
      unit: 'SQFT',
      rate: 0,
      total: 0
    };
    updateQuoteData({ material_items: [...currentMaterials, newItem] });
    scrollToRowElement('tbody tr[data-material-row="true"]', true);
  };

  const handleAddPowerSupplyRow = () => {
    const defaultPs = POWER_SUPPLY_OPTIONS[0];
    const newItem = {
      id: Date.now(),
      name: defaultPs.name,
      description: `${defaultPs.wattage} - ${defaultPs.warranty}`,
      width: '',
      height: '',
      dim_unit: 'in',
      sqft: 0,
      unit: 'nos',
      rate: defaultPs.rate,
      total: 0
    };
    updateQuoteData({ material_items: [...currentMaterials, newItem] });
    scrollToRowElement('tbody tr[data-material-row="true"]', false);
  };

  const handleAddLedStripRow = () => {
    const newItem = {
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
    };
    updateQuoteData({ material_items: [...currentMaterials, newItem] });
    scrollToRowElement('tbody tr[data-material-row="true"]', false);
  };

  const handleAddLedModuleRow = () => {
    const newItem = {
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
    };
    updateQuoteData({ material_items: [...currentMaterials, newItem] });
    scrollToRowElement('tbody tr[data-material-row="true"]', false);
  };

  const handleAddLedRow = handleAddLedStripRow;

  const handleAddVinylRow = () => {
    const newItem = {
      id: Date.now(),
      name: 'Eco solvent + lamination',
      description: '',
      width: '',
      height: '',
      dim_unit: 'in',
      sqft: 1,
      unit: 'SQFT',
      rate: 41,
      total: 41
    };
    updateQuoteData({ material_items: [...currentMaterials, newItem] });
    scrollToRowElement('tbody tr[data-material-row="true"]', false);
  };

  const handleTableLastField = () => {
    handleAddRow();
  };

  const handleDeleteRow = (index) => {
    const updatedItems = currentMaterials.filter((_, i) => i !== index);
    updateQuoteData({ material_items: updatedItems });
  };

  const handleDuplicateRow = (index) => {
    const itemToCopy = currentMaterials[index];
    if (!itemToCopy) return;
    const newItem = { ...itemToCopy, id: Date.now() };
    const updatedItems = [...currentMaterials];
    updatedItems.splice(index + 1, 0, newItem);
    updateQuoteData({ material_items: updatedItems });
    scrollToRowElement(index + 1, false);
  };

  const handleInsertRowBelow = (index) => {
    const newItem = {
      id: Date.now(),
      name: '',
      description: '',
      width: '',
      height: '',
      dim_unit: 'in',
      sqft: 0,
      unit: 'SQFT',
      rate: 0,
      total: 0
    };
    const updatedItems = [...currentMaterials];
    updatedItems.splice(index + 1, 0, newItem);
    updateQuoteData({ material_items: updatedItems });
    scrollToRowElement(index + 1, true);
  };

  const handleMoveRow = (index, direction) => {
    const items = [...currentMaterials];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= items.length) return;
    const temp = items[index];
    items[index] = items[targetIndex];
    items[targetIndex] = temp;
    updateQuoteData({ material_items: items });
  };

  // Substructure Frame Grid updates
  const handleFrameGridChange = (index, field, value) => {
    const updatedItems = [...currentFrameItems];
    const currentItem = { ...updatedItems[index], [field]: value };
    const rate = parseFloat(currentItem.rate) || 0;
    const qty = parseFloat(currentItem.sqft) || 1;

    currentItem.total = Number((qty * rate).toFixed(2));
    updatedItems[index] = currentItem;
    updateQuoteData({ frame_items: updatedItems });
  };

  const handleAddFrameRow = () => {
    const newItem = {
      id: Date.now(),
      name: 'ACP base ER 130 solid gray',
      description: '144" x 48"',
      width: 12,
      height: 4,
      sqft: 48,
      unit: 'SQFT',
      rate: 125,
      total: 6000
    };
    updateQuoteData({ frame_items: [...currentFrameItems, newItem] });
  };

  const handleDeleteFrameRow = (index) => {
    const updated = currentFrameItems.filter((_, i) => i !== index);
    updateQuoteData({ frame_items: updated });
  };

  const [previewModalUrl, setPreviewModalUrl] = useState(null);

  // Helper to process and upload a single file, returning image URL
  const uploadSingleFile = async (file, category) => {
    if (!file || !file.type.startsWith('image/')) return null;

    const formData = new FormData();
    formData.append('category', category);
    formData.append('mockup', file);

    try {
      const res = await axios.post('/api/export/upload', formData);
      if (res.data && res.data.imageUrl) {
        return res.data.imageUrl;
      }
    } catch (err) {
      console.warn('Server upload fallback to FileReader:', err);
    }

    try {
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });
    } catch (e) {
      return null;
    }
  };

  // Single Categorized Image Upload handler
  const handleSingleUpload = async (e, category) => {
    const file = e.target.files[0];
    if (file) {
      setUploadingCategory(category);
      setUploadError('');
      const url = await uploadSingleFile(file, category);
      if (url) {
        const updatedImages = { ...images, [category]: url };
        updateQuoteData({
          images: updatedImages,
          mockup_image: category === 'signage' ? url : (currentProduct.mockup_image || '')
        });
      }
      setUploadingCategory(null);
      e.target.value = '';
    }
  };

  // Single Image Drag & Drop Handler
  const handleSingleDrop = async (e, category) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) {
      setUploadingCategory(category);
      setUploadError('');
      const url = await uploadSingleFile(file, category);
      if (url) {
        const updatedImages = { ...images, [category]: url };
        updateQuoteData({
          images: updatedImages,
          mockup_image: category === 'signage' ? url : (currentProduct.mockup_image || '')
        });
      }
      setUploadingCategory(null);
    }
  };

  const handleRemoveSingleImage = (category) => {
    const updatedImages = { ...images, [category]: '' };
    updateQuoteData({
      images: updatedImages,
      mockup_image: category === 'signage' ? '' : (currentProduct.mockup_image || '')
    });
  };

  // Batch Multi-Image Upload handler for Material Consumption Images (Select Multiple Files at Once)
  const handleAddConsumptionImage = async (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;

    setUploadingCategory('consumption');
    setUploadError('');

    const uploadedUrls = [];
    for (const file of files) {
      const url = await uploadSingleFile(file, 'consumption');
      if (url) uploadedUrls.push(url);
    }

    if (uploadedUrls.length > 0) {
      const currentConsumption = images.consumption || [];
      const updatedConsumption = [...currentConsumption, ...uploadedUrls];
      updateQuoteData({
        images: {
          ...images,
          consumption: updatedConsumption
        }
      });
    }

    setUploadingCategory(null);
    e.target.value = '';
  };

  // Drag & Drop Multiple Images for Material Consumption
  const handleConsumptionDrop = async (e) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0) return;

    setUploadingCategory('consumption');
    setUploadError('');

    const uploadedUrls = [];
    for (const file of files) {
      const url = await uploadSingleFile(file, 'consumption');
      if (url) uploadedUrls.push(url);
    }

    if (uploadedUrls.length > 0) {
      const currentConsumption = images.consumption || [];
      const updatedConsumption = [...currentConsumption, ...uploadedUrls];
      updateQuoteData({
        images: {
          ...images,
          consumption: updatedConsumption
        }
      });
    }

    setUploadingCategory(null);
  };

  const handleRemoveConsumptionImage = (index) => {
    const updatedConsumption = images.consumption.filter((_, i) => i !== index);
    const updatedImages = {
      ...images,
      consumption: updatedConsumption
    };
    updateQuoteData({ images: updatedImages });
  };

  const singleImageCategories = [
    {
      key: 'signage',
      title: 'Signage Details / Design Proof',
      subtitle: 'Graphic rendering or vector layout proof',
      icon: ImageIcon,
      color: 'text-amber-500 bg-amber-500/10'
    },
    {
      key: 'day_view',
      title: 'Site Location / Day View',
      subtitle: 'Daytime photograph of site placement',
      icon: Sun,
      color: 'text-sky-500 bg-sky-500/10'
    },
    {
      key: 'night_view',
      title: 'Illuminated Night View',
      subtitle: 'LED illuminated night render/photo',
      icon: Moon,
      color: 'text-purple-500 bg-purple-500/10'
    }
  ];

  const locked = Boolean(isLocked || quoteData?.is_locked);
  const canUnlock = canUnlockQuote(currentUser, quoteData);

  return (
    <div
      ref={containerRef}
      data-enter-container="true"
      onKeyDown={(e) => !locked && handleEnterKeyNavigation(e, containerRef.current, handleTableLastField)}
      className="space-y-8 animate-fadeIn w-full"
    >
      {/* LOCKED STATUS BANNER */}
      {locked && (
        <div className="bg-amber-500/10 dark:bg-amber-950/40 border-2 border-amber-500/60 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm animate-fadeIn">
          <div className="flex items-center gap-3.5">
            <div className="p-3 bg-amber-500 text-slate-950 rounded-xl shadow-md shrink-0">
              <Lock className="w-6 h-6 stroke-[2.5]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-extrabold text-sm text-slate-900 dark:text-amber-200 uppercase tracking-wide">
                  Quotation #{quoteData.quote_id || 'Estimate'} is Finalized & Locked
                </h2>
                <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider bg-amber-500 text-slate-950 rounded-md">
                  Read Only
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-amber-300/85 mt-0.5">
                Locked by <span className="font-bold text-slate-900 dark:text-white">{quoteData.locked_by || 'System Head'}</span>.
                All designer inputs and specifications are frozen in read-only mode.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canUnlock ? (
              <button
                type="button"
                onClick={() => onUnlockQuote && onUnlockQuote(quoteData.quote_id)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-amber-400 dark:bg-amber-500 dark:hover:bg-amber-400 dark:text-slate-950 font-extrabold text-xs rounded-xl shadow-md transition flex items-center gap-2 cursor-pointer hover:scale-[1.02] active:scale-95 pointer-events-auto"
              >
                <Unlock className="w-4 h-4" />
                <span>Unlock Quotation</span>
              </button>
            ) : (
              <span className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                Contact Manoj P M (Managing Director & System Head) to unlock.
              </span>
            )}
          </div>
        </div>
      )}

      {/* STEP 1 MAIN CONTENT WRAPPER */}
      <div className={`space-y-8 ${locked ? 'pointer-events-none opacity-80 select-none' : ''}`}>
        {/* 1. PROJECT METADATA CARD */}
        <div className="bg-white dark:bg-slate-800/90 rounded-2xl p-6 border border-slate-200 dark:border-slate-700/80 shadow-md dark:shadow-xl transition-colors">
        <div className="flex items-center justify-between gap-2 mb-4 pb-3 border-b border-slate-200 dark:border-slate-700/80">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-teal-600 dark:text-teal-400" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-wide">
              Designer Section — Project Specifications & Metadata
            </h2>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <button
              onClick={handleForwardToCostManager}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white text-xs font-bold shadow-md shadow-teal-600/20 transition hover:scale-[1.02] active:scale-95"
            >
              <Send className="w-4 h-4" />
              <span>Forward to Cost Manager</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Quote ID <span className="text-teal-600 dark:text-teal-400 font-bold">*</span>
            </label>
            <input
              type="text"
              value={quoteData.quote_id || ''}
              onChange={(e) => handleMetaChange('quote_id', e.target.value)}
              placeholder="e.g. 201"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-teal-700 dark:text-teal-300 font-mono text-xs focus:border-teal-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Client Name <span className="text-rose-500 font-bold">*</span>
            </label>
            <input
              type="text"
              value={quoteData.client_name || ''}
              onChange={(e) => handleMetaChange('client_name', e.target.value)}
              placeholder="e.g. Signature Foam"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-medium focus:border-teal-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Contact Number
            </label>
            <input
              type="text"
              value={quoteData.contact_number || ''}
              onChange={(e) => handleMetaChange('contact_number', e.target.value)}
              placeholder="e.g. +91 98470 12345"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-mono focus:border-teal-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Place / Location
            </label>
            <input
              type="text"
              value={quoteData.place || ''}
              onChange={(e) => handleMetaChange('place', e.target.value)}
              placeholder="e.g. Kalayanthani"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs focus:border-teal-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Date
            </label>
            <input
              type="date"
              value={quoteData.quote_date || ''}
              onChange={(e) => handleMetaChange('quote_date', e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs focus:border-teal-500 outline-none"
            />
          </div>
        </div>
      </div>

      {/* MULTI-PRODUCT TABS MANAGER */}
      <div data-no-enter-nav="true">
        <ProductTabs
          quoteData={quoteData}
          updateQuoteData={updateQuoteData}
          showAmounts={false}
          readOnly={false}
        />
      </div>

      {/* PRESET SELECTOR TOOLBAR (Above Configuring Product Section) */}
      <div data-no-enter-nav="true">
        <PresetSelector quoteData={quoteData} updateQuoteData={updateQuoteData} mode="designer" />
      </div>

      {/* ACTIVE PRODUCT HEADER & SPECIFICATION CARD */}
      <div className="bg-white dark:bg-slate-800/90 rounded-2xl p-5 border border-slate-200 dark:border-slate-700/80 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-slate-100 dark:border-slate-700/60">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-teal-600 text-white font-mono font-black text-xs flex items-center justify-center">
              {activeIndex + 1}
            </span>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Configuring Product: <span className="text-teal-600 dark:text-teal-400 font-extrabold">{currentProduct.title || `Product ${activeIndex + 1}`}</span>
            </h3>
          </div>
          <span className="text-xs text-slate-400 font-medium">
            Product {activeIndex + 1} of {products.length}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-3">
            <label className="block text-xs font-bold text-amber-600 dark:text-amber-400 mb-1">
              Category
            </label>
            <select
              value={currentProduct.category || 'Signage (BS)'}
              onChange={(e) => updateQuoteData({ category: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-amber-500/10 dark:bg-amber-500/20 border border-amber-500/30 text-slate-900 dark:text-white font-bold text-xs focus:border-amber-500 outline-none cursor-pointer"
            >
              {PRESET_CATEGORIES.map(c => (
                <option key={c.id} value={c.fullLabel}>{c.fullLabel}</option>
              ))}
            </select>
          </div>

          <div className="md:col-span-5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Product / Signage Title <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={currentProduct.title || ''}
              onChange={(e) => updateQuoteData({ title: e.target.value })}
              placeholder="e.g. Main Entrance ACP Sign Board"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-bold focus:border-teal-500 outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Designer Name
            </label>
            <input
              type="text"
              value={currentProduct.designer_name !== undefined ? currentProduct.designer_name : (quoteData.designer_name || '')}
              onChange={(e) => updateQuoteData({ designer_name: e.target.value })}
              placeholder="e.g. Designer Name"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs focus:border-teal-500 outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Estimator Name
            </label>
            <input
              type="text"
              value={currentProduct.estimator_name !== undefined ? currentProduct.estimator_name : (quoteData.estimator_name || '')}
              onChange={(e) => updateQuoteData({ estimator_name: e.target.value })}
              placeholder="e.g. Estimator Name"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs focus:border-teal-500 outline-none"
            />
          </div>

          <div className="md:col-span-12">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Product Specification / Size Details
            </label>
            <input
              type="text"
              value={currentProduct.specification || ''}
              onChange={(e) => updateQuoteData({ specification: e.target.value })}
              placeholder="e.g. 144&quot; x 48&quot; ACP Backing with 3D Acrylic LED Letters..."
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs focus:border-teal-500 outline-none"
            />
          </div>
        </div>
      </div>

      {/* 2. CATEGORIZED MULTI-IMAGE PROOF UPLOADER GRID */}
      <div data-no-enter-nav="true" className="bg-white dark:bg-slate-800/90 rounded-2xl p-6 border border-slate-200 dark:border-slate-700/80 shadow-md dark:shadow-xl space-y-6 transition-colors">
        <div className="pb-3 border-b border-slate-200 dark:border-slate-700/80">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-wide flex items-center gap-2">
            <ImageIcon className="w-5 h-5 text-teal-600 dark:text-teal-400" />
            <span>Visual Proof & Images — <span className="text-teal-600 dark:text-teal-400">{currentProduct.title || `Product ${activeIndex + 1}`}</span></span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Upload single visual proofs (Signage Render, Day View, Night View) and multiple dynamic Material Consumption CAD cutting diagrams.
          </p>
        </div>

        {/* Section A: Single Proof Images (3 Cards) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {singleImageCategories.map(cat => {
            const Icon = cat.icon;
            const imgUrl = images[cat.key];
            const isUploading = uploadingCategory === cat.key;

            return (
              <div key={cat.key} className="bg-slate-50 dark:bg-slate-900/60 p-4 rounded-xl border border-slate-200 dark:border-slate-700/80 flex flex-col justify-between space-y-3">
                <div className="flex items-center gap-2">
                  <div className={`p-2 rounded-lg ${cat.color}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white">{cat.title}</h3>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">{cat.subtitle}</p>
                  </div>
                </div>

                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => handleSingleDrop(e, cat.key)}
                  className="relative min-h-[160px] flex flex-col items-center justify-center border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-teal-500 rounded-xl bg-white dark:bg-slate-900 p-2.5 transition group"
                >
                  {imgUrl ? (
                    <div className="relative w-full h-36 flex flex-col items-center justify-center bg-slate-100 dark:bg-slate-950 rounded-lg p-2 border border-slate-200 dark:border-slate-800">
                      <img
                        src={imgUrl}
                        alt={cat.title}
                        onClick={() => setPreviewModalUrl(imgUrl)}
                        className="max-h-24 max-w-full object-contain rounded cursor-zoom-in hover:scale-105 transition-transform duration-200"
                        title="Click to view full screen"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveSingleImage(cat.key)}
                        className="absolute top-1 right-1 p-1 rounded-full bg-rose-600 text-white hover:bg-rose-500 shadow-md z-10"
                        title="Remove Image"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-[10px] text-teal-600 dark:text-teal-400 font-bold mt-1">✓ Attached (Click to expand)</span>
                    </div>
                  ) : (
                    <label className="w-full h-full flex flex-col items-center justify-center cursor-pointer p-3 text-center">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleSingleUpload(e, cat.key)}
                        className="hidden"
                      />
                      <Upload className="w-6 h-6 text-slate-400 mb-1 group-hover:scale-110 transition" />
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {isUploading ? 'Uploading...' : 'Upload or Drag & Drop'}
                      </span>
                      <span className="text-[10px] text-slate-400 mt-0.5">PNG, JPG, WEBP, GIF, SVG</span>
                    </label>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Section B: DYNAMIC MULTI-IMAGE MATERIAL CONSUMPTION UPLOADER */}
        <div className="bg-slate-50 dark:bg-slate-900/60 p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200 dark:border-slate-700/80">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg text-emerald-500 bg-emerald-500/10">
                <Grid className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  Material Consumption Images (Customizable Multiple Diagrams)
                  <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                    {images.consumption.length} Attached
                  </span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Upload CAD cutting diagrams, frame elevation drawings, and nesting layout sheets.
                </p>
              </div>
            </div>

            <label className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md shadow-emerald-600/20 cursor-pointer transition hover:scale-[1.02] active:scale-95">
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={handleAddConsumptionImage}
                className="hidden"
              />
              <Plus className="w-4 h-4" />
              <span>Add Consumption Diagram(s)</span>
            </label>
          </div>

          {/* Grid of Uploaded Consumption Images */}
          {images.consumption.length === 0 ? (
            <div className="p-8 text-center border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 text-slate-400 text-xs">
              <Grid className="w-8 h-8 mx-auto mb-2 opacity-30 text-emerald-500" />
              <span>No Material Consumption diagrams attached yet.</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {images.consumption.map((imgUrl, cIdx) => (
                <div key={cIdx} className="relative group bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700/80 shadow-sm flex flex-col items-center">
                  <div className="relative w-full h-52 flex items-center justify-center bg-slate-50 dark:bg-slate-950 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800">
                    <img
                      src={imgUrl}
                      alt={`Consumption Diagram ${cIdx + 1}`}
                      className="w-full h-full object-contain p-1"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveConsumptionImage(cIdx)}
                      className="absolute top-1 right-1 p-1 rounded-full bg-rose-600 text-white hover:bg-rose-500 shadow transition"
                      title="Remove Diagram"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 mt-2 font-mono">
                    Diagram #{cIdx + 1}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {uploadError && (
          <p className="text-xs text-rose-500 font-medium">{uploadError}</p>
        )}
      </div>

      {/* 3. MAIN SIGNAGE MATERIAL BOQ GRID */}
      <div className="bg-white dark:bg-slate-800/90 rounded-2xl p-6 border border-slate-200 dark:border-slate-700/80 shadow-md dark:shadow-xl space-y-4 transition-colors">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-700/80">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-wide flex items-center gap-2">
              <Calculator className="w-5 h-5 text-teal-600 dark:text-teal-400" />
              <span>Material Specification Grid — <span className="text-teal-600 dark:text-teal-400">{currentProduct.title || `Product ${activeIndex + 1}`}</span></span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Specify component sizes (Width x Height), materials, and quantities for Cost Manager estimation.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAddLedStripRow}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-400 border border-cyan-500/30 text-xs font-semibold transition-all transform hover:scale-[1.02] active:scale-95"
              title="Quick Add LED Strip"
            >
              <Plus className="w-4 h-4 text-cyan-500" />
              <span>LED Strip</span>
            </button>
            <button
              type="button"
              onClick={handleAddLedModuleRow}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-xs font-semibold transition-all transform hover:scale-[1.02] active:scale-95"
              title="Quick Add LED Module"
            >
              <Plus className="w-4 h-4 text-emerald-500" />
              <span>LED Module</span>
            </button>
            <button
              type="button"
              onClick={handleAddVinylRow}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-400 border border-rose-500/30 text-xs font-semibold transition-all transform hover:scale-[1.02] active:scale-95"
              title="Quick Add Vinyl Print / Substrate"
            >
              <Plus className="w-4 h-4 text-rose-500" />
              <span>Vinyl</span>
            </button>
            <button
              type="button"
              onClick={handleAddPowerSupplyRow}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30 text-xs font-semibold transition-all transform hover:scale-[1.02] active:scale-95"
              title="Add Power Supply with warranty & wattage options"
            >
              <Plus className="w-4 h-4 text-amber-500" />
              <span>Power Supply</span>
            </button>
            <button
              onClick={handleAddRow}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white text-xs font-semibold shadow-md shadow-teal-600/20 transition-all transform hover:scale-[1.02] active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>Add Item Row</span>
            </button>
          </div>
        </div>

        {/* Material Table */}
        <div ref={containerRef} className="overflow-x-auto min-h-[360px] pb-36 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900/60">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-950/80 text-slate-700 dark:text-slate-300 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-700/80">
                <th className="p-2.5 w-12 text-center">SL NO</th>
                <th className="p-2.5 min-w-[280px]">ITEM / DESCRIPTION</th>
                <th className="p-2.5 min-w-[150px]">SIZE / SPECS</th>
                <th className="p-2.5 w-36 min-w-[135px] text-center">
                  <div className="flex flex-col items-center">
                    <span className="font-bold">W (DIM)</span>
                    <span className="text-[9.5px] font-semibold text-teal-700 dark:text-teal-400 lowercase">unit selectable</span>
                  </div>
                </th>
                <th className="p-2.5 w-36 min-w-[135px] text-center">
                  <div className="flex flex-col items-center">
                    <span className="font-bold">H (DIM)</span>
                    <span className="text-[9.5px] font-semibold text-teal-700 dark:text-teal-400 lowercase">unit selectable</span>
                  </div>
                </th>
                <th className="p-2.5 w-44 min-w-[160px] text-center">
                  <div className="flex flex-col items-center">
                    <span className="font-bold">QTY / MEASURE</span>
                    <span className="text-[9.5px] font-semibold text-slate-500 lowercase">std equation</span>
                  </div>
                </th>
                <th className="p-2.5 w-24 text-center">UNIT</th>
                <th className="p-2.5 w-24 text-center">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
              {currentMaterials.length === 0 ? (
                <tr>
                  <td colSpan="8" className="p-8 text-center text-slate-400">
                    No items added yet. Click <span className="text-teal-600 dark:text-teal-400 font-semibold">"Add Item Row"</span>, <span className="text-cyan-600 dark:text-cyan-400 font-semibold">"+ LED"</span>, <span className="text-rose-600 dark:text-rose-400 font-semibold">"+ Vinyl"</span>, or <span className="text-amber-600 dark:text-amber-400 font-semibold">"+ Power Supply"</span> to start.
                  </td>
                </tr>
              ) : (
                currentMaterials.map((item, idx) => {
                  const dimConfig = getUnitDimensionConfig(item.unit, item.dim_unit);
                  const isPs = isPowerSupplyItem(item.name);
                  const matchedPs = isPs ? matchPowerSupply(item.name, item.description) : null;

                  return (
                    <tr key={item.id || idx} data-material-row="true" className="hover:bg-slate-100 dark:hover:bg-slate-800/40 transition group">
                      <td className="p-2 align-top text-center text-slate-500 font-mono">
                        <div className="h-[34px] flex items-center justify-center font-bold text-xs">{idx + 1}</div>
                      </td>
                      <td className="p-2 align-top">
                        <SearchableSelect
                          options={materialsList}
                          value={item.name || ''}
                          onChange={(val) => handleGridChange(idx, 'name', val)}
                          placeholder="Select Material"
                        />
                        {isPs && (
                          <div className="mt-1 flex items-center gap-1 bg-amber-500/10 dark:bg-slate-950/80 p-1 rounded-lg border border-amber-500/40">
                            <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 shrink-0">Select:</span>
                            <select
                              value={matchedPs?.id || ''}
                              onChange={(e) => {
                                const selId = e.target.value;
                                const opt = POWER_SUPPLY_OPTIONS.find(o => o.id === selId);
                                if (opt) {
                                  const updatedItems = [...currentMaterials];
                                  const curr = { ...updatedItems[idx] };
                                  curr.name = opt.name;
                                  curr.description = `${opt.wattage} - ${opt.warranty}`;
                                  curr.rate = opt.rate;
                                  curr.unit = opt.unit || 'nos';
                                  curr.width = '';
                                  curr.height = '';
                                  const qty = (curr.sqft !== '' && curr.sqft !== undefined && curr.sqft !== null) ? (parseFloat(curr.sqft) || 0) : 0;
                                  curr.total = Number((qty * opt.rate).toFixed(2));
                                  updatedItems[idx] = curr;
                                  updateQuoteData({ material_items: updatedItems });
                                }
                              }}
                              className="w-full text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-1.5 py-0.5 text-amber-700 dark:text-amber-300 focus:outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer"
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
                      </td>
                      <td className="p-2 align-top">
                        <input
                          type="text"
                          value={item.description || ''}
                          onChange={(e) => handleGridChange(idx, 'description', e.target.value)}
                          placeholder='e.g. 48" x 12"'
                          className="w-full h-[34px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-300 text-xs focus:border-teal-500 outline-none"
                        />
                      </td>
                      <td className="p-2 align-top">
                        {isDimensionApplicable(item.unit) ? (
                          <div className="relative flex items-center h-[34px]">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={item.width !== undefined ? item.width : ''}
                              onChange={(e) => handleGridChange(idx, 'width', e.target.value)}
                              placeholder={dimConfig.wPlaceholder}
                              className="w-full h-[34px] px-2.5 py-1.5 pr-12 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-center font-mono text-xs font-bold focus:border-teal-500 outline-none shadow-xs"
                              title={dimConfig.wTitle}
                            />
                            <select
                              data-no-enter-nav="true"
                              tabIndex={-1}
                              value={dimConfig.dimUnit}
                              onChange={(e) => handleGridChange(idx, 'dim_unit', e.target.value)}
                              className="absolute right-1 text-[10px] font-bold text-teal-700 dark:text-teal-400 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded px-1.5 py-0.5 cursor-pointer outline-none border border-slate-200 dark:border-slate-700 transition"
                              title="Select dimension unit (in, ft, m, mm, cm)"
                            >
                              {DIMENSION_UNITS.map(d => (
                                <option key={d.id} value={d.id}>{d.label}</option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          <div className="h-[34px] flex items-center justify-center font-mono text-xs text-slate-400 bg-slate-100 dark:bg-slate-900/50 rounded-lg border border-slate-200 dark:border-slate-800/80" title="Width not applicable for count/bulk unit">
                            -
                          </div>
                        )}
                      </td>
                      <td className="p-2 align-top">
                        {isDimensionApplicable(item.unit) ? (
                          <div className="relative flex items-center h-[34px]">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={item.height !== undefined ? item.height : ''}
                              onChange={(e) => handleGridChange(idx, 'height', e.target.value)}
                              placeholder={dimConfig.hPlaceholder}
                              className="w-full h-[34px] px-2.5 py-1.5 pr-12 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-center font-mono text-xs font-bold focus:border-teal-500 outline-none shadow-xs"
                              title={dimConfig.hTitle}
                            />
                            <select
                              data-no-enter-nav="true"
                              tabIndex={-1}
                              value={dimConfig.dimUnit}
                              onChange={(e) => handleGridChange(idx, 'dim_unit', e.target.value)}
                              className="absolute right-1 text-[10px] font-bold text-teal-700 dark:text-teal-400 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded px-1.5 py-0.5 cursor-pointer outline-none border border-slate-200 dark:border-slate-700 transition"
                              title="Select dimension unit (in, ft, m, mm, cm)"
                            >
                              {DIMENSION_UNITS.map(d => (
                                <option key={d.id} value={d.id}>{d.label}</option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          <div className="h-[34px] flex items-center justify-center font-mono text-xs text-slate-400 bg-slate-100 dark:bg-slate-900/50 rounded-lg border border-slate-200 dark:border-slate-800/80" title="Height not applicable for count/bulk unit">
                            -
                          </div>
                        )}
                      </td>
                      <td className="p-2 align-top">
                        <div className="flex flex-col items-center gap-1">
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={item.sqft !== undefined && item.sqft !== null && item.sqft !== '' && item.sqft !== 0 ? item.sqft : ''}
                            onChange={(e) => handleGridChange(idx, 'sqft', e.target.value)}
                            placeholder="0"
                            className="w-full h-[34px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-center font-mono text-xs font-bold text-teal-700 dark:text-teal-400 focus:border-teal-500 outline-none"
                            title="Quantity calculated automatically from standard equations or enter manually"
                          />
                          {getUnitEquationText(item.unit, item.width, item.height, item.dim_unit) ? (
                            <span className="text-[9.5px] font-mono font-medium text-slate-500 dark:text-slate-400 truncate max-w-[155px] text-center block mt-0.5" title={getUnitEquationText(item.unit, item.width, item.height, item.dim_unit)}>
                              {getUnitEquationText(item.unit, item.width, item.height, item.dim_unit)}
                            </span>
                          ) : null}
                        </div>
                      </td>
                    <td className="p-2 align-top">
                      <select
                        data-no-enter-nav="true"
                        value={normalizeUnit(item.unit || 'SQFT')}
                        onChange={(e) => handleGridChange(idx, 'unit', normalizeUnit(e.target.value))}
                        className="w-full h-[34px] px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-mono font-bold focus:border-teal-500 outline-none cursor-pointer"
                      >
                        {standardUnits.map(u => (
                          <option key={u} value={u}>{u}</option>
                        ))}
                      </select>
                    </td>
                    <td className="p-2 align-top">
                      <div className="h-[34px] flex items-center justify-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => handleMoveRow(idx, 'up')}
                          disabled={idx === 0}
                          className="p-1 rounded text-slate-400 hover:text-teal-600 dark:hover:text-white disabled:opacity-20 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
                          title="Move Item Up"
                        >
                          <MoveUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveRow(idx, 'down')}
                          disabled={idx === currentMaterials.length - 1}
                          className="p-1 rounded text-slate-400 hover:text-teal-600 dark:hover:text-white disabled:opacity-20 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
                          title="Move Item Down"
                        >
                          <MoveDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleInsertRowBelow(idx)}
                          className="p-1 rounded text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition"
                          title="Insert Material Just Below"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateRow(idx)}
                          className="p-1 rounded text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition"
                          title="Duplicate Item"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(idx)}
                          className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition"
                          title="Delete Item Row"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ); })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* BOTTOM ACTION: FORWARD TO COST MANAGER */}
      <div className="flex justify-end pt-4 no-print">
        <button
          onClick={handleForwardToCostManager}
          className="flex items-center gap-2.5 px-6 py-3 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white font-bold text-sm shadow-lg shadow-teal-600/25 transition-all transform hover:scale-[1.02] active:scale-95"
        >
          <Send className="w-4 h-4" />
          <span>Forward Design Specifications to Cost Manager</span>
        </button>
      </div>
      </div>

      {/* FULL SCREEN LIGHTBOX IMAGE PREVIEW MODAL */}
      {previewModalUrl && (
        <div
          onClick={() => setPreviewModalUrl(null)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 cursor-zoom-out animate-fadeIn"
        >
          <div className="relative max-w-5xl max-h-[90vh] bg-white dark:bg-slate-900 rounded-2xl p-2 shadow-2xl border border-slate-700 overflow-hidden flex flex-col items-center">
            <button
              onClick={() => setPreviewModalUrl(null)}
              className="absolute top-3 right-3 p-2 rounded-full bg-slate-800 text-white hover:bg-rose-600 transition shadow"
              title="Close Preview"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={previewModalUrl}
              alt="Expanded Visual Proof"
              className="max-h-[82vh] w-auto object-contain rounded-xl"
            />
          </div>
        </div>
      )}
    </div>
  );
}
