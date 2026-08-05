import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Trash2,
  Upload,
  Image as ImageIcon,
  Calculator,
  ArrowRight,
  Sparkles,
  Info,
  Layers,
  Copy,
  MoveUp,
  MoveDown,
  X,
  Sun,
  Moon,
  Grid,
  Send
} from 'lucide-react';
import axios from 'axios';
import ExportButtons from './ExportButtons';
import SearchableSelect from './SearchableSelect';

export default function Step1Designer({
  quoteData,
  updateQuoteData,
  materialsList,
  onNextStep
}) {
  const navigate = useNavigate();
  const [uploadingCategory, setUploadingCategory] = useState(null);
  const [uploadError, setUploadError] = useState('');

  const rawImages = quoteData.images || {};
  const images = {
    signage: rawImages.signage || quoteData.mockup_image || '',
    day_view: rawImages.day_view || '',
    night_view: rawImages.night_view || '',
    consumption: Array.isArray(rawImages.consumption)
      ? rawImages.consumption
      : (rawImages.consumption ? [rawImages.consumption] : [])
  };

  // Update top-level metadata fields
  const handleMetaChange = (field, value) => {
    updateQuoteData({ [field]: value });
  };

  // Forward Quote from Designer to Cost Manager
  const handleForwardToCostManager = async () => {
    if (!quoteData.quote_id || !quoteData.client_name || !quoteData.project_name) {
      alert('Please fill Quote ID, Client Name, and Project Title before forwarding.');
      return;
    }

    try {
      const updatedQuote = {
        ...quoteData,
        status: 'Forwarded to Cost Manager'
      };
      updateQuoteData({ status: 'Forwarded to Cost Manager' });
      await axios.post('/api/quotes', updatedQuote);
      alert(`Quote ${quoteData.quote_id} forwarded to Cost Manager successfully!`);
      navigate('/dashboard');
    } catch (err) {
      console.error('Forward quote error:', err);
      alert('Failed to forward quote to Cost Manager.');
    }
  };

  // Main Material Grid updates
  const handleGridChange = (index, field, value) => {
    const updatedItems = [...(quoteData.material_items || [])];
    const currentItem = { ...updatedItems[index], [field]: value };

    // Material dropdown selection auto-populates rate and unit
    if (field === 'name') {
      const matchedMat = materialsList.find(m => m.name === value);
      if (matchedMat) {
        currentItem.rate = matchedMat.default_rate;
        currentItem.unit = matchedMat.unit;
      }
    }

    // Auto-calculate SQFT / Quantity and Total Amount
    const w = parseFloat(currentItem.width) || 0;
    const h = parseFloat(currentItem.height) || 0;
    const rate = parseFloat(currentItem.rate) || 0;
    const isDimensionBased = currentItem.unit === 'SQFT' || !currentItem.unit;

    if (isDimensionBased) {
      if (w > 0 && h > 0) {
        currentItem.sqft = Number((w * h).toFixed(2));
      } else if (field === 'sqft') {
        currentItem.sqft = parseFloat(value) || 0;
      }
    } else {
      currentItem.sqft = parseFloat(currentItem.quantity || currentItem.sqft) || 1;
    }

    const qtyOrSqft = parseFloat(currentItem.sqft) || 0;
    currentItem.total = Number((qtyOrSqft * rate).toFixed(2));
    updatedItems[index] = currentItem;

    updateQuoteData({ material_items: updatedItems });
  };

  // Add row to Main Material Grid
  const handleAddRow = () => {
    const defaultMaterial = materialsList[0] || { name: '2 mm led special 040', default_rate: 125, unit: 'SQFT' };
    const newItem = {
      id: Date.now(),
      name: defaultMaterial.name,
      description: '',
      width: 4,
      height: 2,
      sqft: 8,
      unit: defaultMaterial.unit,
      rate: defaultMaterial.default_rate,
      total: Number((8 * defaultMaterial.default_rate).toFixed(2))
    };
    updateQuoteData({ material_items: [...(quoteData.material_items || []), newItem] });
  };

  const handleDeleteRow = (index) => {
    const updatedItems = (quoteData.material_items || []).filter((_, i) => i !== index);
    updateQuoteData({ material_items: updatedItems });
  };

  const handleDuplicateRow = (index) => {
    const itemToCopy = quoteData.material_items[index];
    const newItem = { ...itemToCopy, id: Date.now() };
    const updatedItems = [...quoteData.material_items];
    updatedItems.splice(index + 1, 0, newItem);
    updateQuoteData({ material_items: updatedItems });
  };

  const handleMoveRow = (index, direction) => {
    const items = [...quoteData.material_items];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= items.length) return;
    const temp = items[index];
    items[index] = items[targetIndex];
    items[targetIndex] = temp;
    updateQuoteData({ material_items: items });
  };

  // Substructure Frame Grid updates
  const handleFrameGridChange = (index, field, value) => {
    const updatedItems = [...(quoteData.frame_items || [])];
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
    updateQuoteData({ frame_items: [...(quoteData.frame_items || []), newItem] });
  };

  const handleDeleteFrameRow = (index) => {
    const updated = (quoteData.frame_items || []).filter((_, i) => i !== index);
    updateQuoteData({ frame_items: updated });
  };

  // Single Categorized Image Upload handler
  const handleSingleUpload = async (e, category) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploadingCategory(category);
    setUploadError('');

    const formData = new FormData();
    formData.append('mockup', file);
    formData.append('category', category);

    try {
      const res = await axios.post('/api/export/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      const updatedImages = {
        ...images,
        [category]: res.data.imageUrl
      };

      updateQuoteData({
        images: updatedImages,
        mockup_image: category === 'signage' ? res.data.imageUrl : (quoteData.mockup_image || res.data.imageUrl)
      });
    } catch (err) {
      console.error('Image upload error:', err);
      setUploadError('Failed to upload image. Please try again.');
    } finally {
      setUploadingCategory(null);
    }
  };

  const handleRemoveSingleImage = (category) => {
    const updatedImages = { ...images, [category]: '' };
    updateQuoteData({
      images: updatedImages,
      mockup_image: category === 'signage' ? '' : quoteData.mockup_image
    });
  };

  // Dynamic Array Upload handler for Material Consumption Images
  const handleAddConsumptionImage = async (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;

    setUploadingCategory('consumption');
    setUploadError('');

    try {
      const uploadedUrls = [];
      for (const file of files) {
        const formData = new FormData();
        formData.append('mockup', file);
        formData.append('category', 'consumption');

        const res = await axios.post('/api/export/upload', formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        uploadedUrls.push(res.data.imageUrl);
      }

      const updatedConsumption = [...images.consumption, ...uploadedUrls];
      const updatedImages = {
        ...images,
        consumption: updatedConsumption
      };

      updateQuoteData({ images: updatedImages });
    } catch (err) {
      console.error('Consumption image upload error:', err);
      setUploadError('Failed to upload consumption image(s).');
    } finally {
      setUploadingCategory(null);
    }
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

  return (
    <div className="space-y-8 animate-fadeIn w-full">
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
            <ExportButtons quoteData={quoteData} />
            <button
              onClick={handleForwardToCostManager}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white text-xs font-bold shadow-md shadow-teal-600/20 transition hover:scale-[1.02] active:scale-95"
            >
              <Send className="w-4 h-4" />
              <span>Forward to Cost Manager</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Quote ID <span className="text-teal-600 dark:text-teal-400 font-bold">*</span>
            </label>
            <input
              type="text"
              value={quoteData.quote_id || ''}
              onChange={(e) => handleMetaChange('quote_id', e.target.value)}
              placeholder="e.g. QT-2026-08-001"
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
              Project Title <span className="text-rose-500 font-bold">*</span>
            </label>
            <input
              type="text"
              value={quoteData.project_name || ''}
              onChange={(e) => handleMetaChange('project_name', e.target.value)}
              placeholder="e.g. Signature Foam Main Entrance Signage"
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

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Designer Name
            </label>
            <input
              type="text"
              value={quoteData.designer_name || ''}
              onChange={(e) => handleMetaChange('designer_name', e.target.value)}
              placeholder="e.g. Abhishek"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs focus:border-teal-500 outline-none"
            />
          </div>
        </div>
      </div>

      {/* 2. CATEGORIZED MULTI-IMAGE PROOF UPLOADER GRID */}
      <div className="bg-white dark:bg-slate-800/90 rounded-2xl p-6 border border-slate-200 dark:border-slate-700/80 shadow-md dark:shadow-xl space-y-6 transition-colors">
        <div className="pb-3 border-b border-slate-200 dark:border-slate-700/80">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-wide flex items-center gap-2">
            <ImageIcon className="w-5 h-5 text-teal-600 dark:text-teal-400" />
            Visual Proof & Image Documentation (Multi-Upload)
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

                <div className="relative min-h-[140px] flex flex-col items-center justify-center border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-teal-500 rounded-xl bg-white dark:bg-slate-900 p-2 overflow-hidden group">
                  {imgUrl ? (
                    <div className="relative w-full h-full flex flex-col items-center justify-center">
                      <img
                        src={imgUrl}
                        alt={cat.title}
                        className="max-h-28 w-auto object-contain rounded border border-slate-200 dark:border-slate-700 shadow-sm"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveSingleImage(cat.key)}
                        className="absolute top-1 right-1 p-1 rounded-full bg-rose-600 text-white hover:bg-rose-500 shadow"
                        title="Remove Image"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-[10px] text-teal-600 dark:text-teal-400 font-semibold mt-1">✓ Attached</span>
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
                        {isUploading ? 'Uploading...' : 'Upload Image'}
                      </span>
                      <span className="text-[10px] text-slate-400 mt-0.5">PNG, JPG, WEBP</span>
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
                  <div className="relative w-full h-36 flex items-center justify-center bg-slate-50 dark:bg-slate-950 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800">
                    <img
                      src={imgUrl}
                      alt={`Consumption Diagram ${cIdx + 1}`}
                      className="max-h-32 w-auto object-contain"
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
              Signage Material Specification Grid (Designer Section)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Specify component sizes (Width x Height), materials, and quantities for Cost Manager estimation.
            </p>
          </div>

          <button
            onClick={handleAddRow}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white text-xs font-semibold shadow-md shadow-teal-600/20 transition-all transform hover:scale-[1.02] active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>Add Item Row</span>
          </button>
        </div>

        {/* Material Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900/60">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-950/80 text-slate-700 dark:text-slate-300 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-700/80">
                <th className="p-3 w-12 text-center">SL NO</th>
                <th className="p-3 min-w-[200px]">ITEM / DESCRIPTION</th>
                <th className="p-3 min-w-[140px]">SIZE / SPECS</th>
                <th className="p-3 w-20 text-center">W</th>
                <th className="p-3 w-20 text-center">H</th>
                <th className="p-3 w-24 text-center">QTY / SQFT</th>
                <th className="p-3 w-20 text-center">UNIT</th>
                <th className="p-3 w-24 text-center">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
              {(!quoteData.material_items || quoteData.material_items.length === 0) ? (
                <tr>
                  <td colSpan="8" className="p-8 text-center text-slate-400">
                    No items added yet. Click <span className="text-teal-600 dark:text-teal-400 font-semibold">"Add Item Row"</span> to start.
                  </td>
                </tr>
              ) : (
                quoteData.material_items.map((item, idx) => (
                  <tr key={item.id || idx} className="hover:bg-slate-100 dark:hover:bg-slate-800/40 transition group">
                    <td className="p-2 text-center text-slate-500 font-mono">{idx + 1}</td>
                    <td className="p-2">
                      <SearchableSelect
                        options={materialsList}
                        value={item.name || ''}
                        onChange={(val) => handleGridChange(idx, 'name', val)}
                        placeholder="Search material..."
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        value={item.description || ''}
                        onChange={(e) => handleGridChange(idx, 'description', e.target.value)}
                        placeholder='e.g. 48" x 57"'
                        className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-300 text-xs focus:border-teal-500 outline-none"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={item.width !== undefined ? item.width : ''}
                        onChange={(e) => handleGridChange(idx, 'width', e.target.value)}
                        className="w-full px-1.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-center font-mono text-xs focus:border-teal-500 outline-none"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={item.height !== undefined ? item.height : ''}
                        onChange={(e) => handleGridChange(idx, 'height', e.target.value)}
                        className="w-full px-1.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-center font-mono text-xs focus:border-teal-500 outline-none"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={item.sqft !== undefined ? item.sqft : ''}
                        onChange={(e) => handleGridChange(idx, 'sqft', e.target.value)}
                        className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-teal-500/50 text-teal-700 dark:text-teal-300 font-bold font-mono text-center focus:border-teal-500 outline-none text-xs"
                      />
                    </td>
                    <td className="p-2 text-center">
                      <select
                        value={item.unit || 'SQFT'}
                        onChange={(e) => handleGridChange(idx, 'unit', e.target.value)}
                        className="px-1.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs focus:border-teal-500 outline-none"
                      >
                        <option value="SQFT">SQFT</option>
                        <option value="PCS">PCS</option>
                        <option value="Meter">Meter</option>
                        <option value="RFT">RFT</option>
                        <option value="Tube">Tube</option>
                        <option value="Bottle">Bottle</option>
                      </select>
                    </td>
                    <td className="p-2">
                      <div className="flex items-center justify-center gap-1">
                        <button onClick={() => handleMoveRow(idx, 'up')} disabled={idx === 0} className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30">
                          <MoveUp className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => handleMoveRow(idx, 'down')} disabled={idx === quoteData.material_items.length - 1} className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white disabled:opacity-30">
                          <MoveDown className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => handleDuplicateRow(idx)} className="p-1 rounded text-slate-400 hover:text-teal-600">
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => handleDeleteRow(idx)} className="p-1 rounded text-slate-400 hover:text-rose-500">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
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
  );
}
