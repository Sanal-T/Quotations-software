import React from 'react';
import { isAcpWorkCategory } from '../utils/presetUtils';
import { enrichSpecificationWithMaterials } from '../utils/productUtils';
import { estimateMaterialName } from '../utils/powerSupplyUtils';
import { compareLabourCharges, orderMaterialsSsBeforeAcpTray } from '../utils/estimateBoq';
import { Grid, Layers, Trash2 } from 'lucide-react';

export default function ProductionEstimateDocument({
  quoteData = {},
  updateQuoteData,
  editMode = false,
  selectedProductIdx = 0,
  setSelectedProductIdx
}) {
  const products = Array.isArray(quoteData.products) && quoteData.products.length > 0
    ? quoteData.products
    : [
        {
          id: 'prod_1',
          title: quoteData.project_name || '',
          specification: quoteData.specification || quoteData.work_description || '',
          material_items: quoteData.material_items || [],
          expenses: quoteData.expenses || {},
          frame_items: quoteData.frame_items || [],
          images: quoteData.images || { signage: quoteData.mockup_image || '' }
        }
      ];

  const currentProd = (typeof selectedProductIdx === 'number'
    ? (products[selectedProductIdx] || products[0])
    : products[0]) || {};

  // Parse materials
  let currentMaterials = [];
  if (Array.isArray(currentProd.material_items)) {
    currentMaterials = currentProd.material_items;
  } else if (typeof currentProd.material_items === 'string') {
    try { currentMaterials = JSON.parse(currentProd.material_items); } catch(e) { currentMaterials = []; }
  }
  if (!Array.isArray(currentMaterials)) currentMaterials = [];
  currentMaterials = orderMaterialsSsBeforeAcpTray(currentMaterials);

  // Parse images
  let rawImages = currentProd.images || {};
  if (typeof rawImages === 'string') {
    try { rawImages = JSON.parse(rawImages); } catch (e) { rawImages = {}; }
  }
  if (!rawImages || typeof rawImages !== 'object') rawImages = {};

  let consumptionList = [];
  if (Array.isArray(rawImages.consumption)) {
    consumptionList = rawImages.consumption;
  } else if (typeof rawImages.consumption === 'string') {
    try {
      const parsed = JSON.parse(rawImages.consumption);
      consumptionList = Array.isArray(parsed) ? parsed : (parsed ? [parsed] : []);
    } catch (e) {
      consumptionList = rawImages.consumption ? [rawImages.consumption] : [];
    }
  }

  const images = {
    signage: rawImages.signage || currentProd.mockup_image || '',
    day_view: rawImages.day_view || '',
    night_view: rawImages.night_view || '',
    consumption: consumptionList
  };

  // Parse expense entries (Labour & Processing)
  const defaultUnits = {
    cnc: 'Sq.Ft', cnc_cutting_charge: 'Sq.Ft',
    bending: 'Mtr', channel_bending_charge: 'Mtr',
    labor: 'LS', production_labour: 'LS',
    erection: 'nos', erection_labour: 'nos',
    transport: 'Km', transportation_charges: 'Km',
    recce: 'LS', sampling: 'Job'
  };

  const defaultLabels = {
    cnc: 'CNC Cutting Charge',
    bending: 'Channel Bending Charge',
    labor: 'Production Labour',
    erection: 'Erection Labour',
    transport: 'Transportation Charges',
    cnc_cutting_charge: 'CNC Cutting Charge',
    channel_bending_charge: 'Channel Bending Charge',
    production_labour: 'Production Labour',
    erection_labour: 'Erection Labour',
    transportation_charges: 'Transportation Charges'
  };

  const rawExpenses = currentProd?.expenses || quoteData?.expenses || {};
  const expenseEntries = React.useMemo(() => {
    let exp = rawExpenses;
    if (typeof exp === 'string') {
      try { exp = JSON.parse(exp); } catch (e) { exp = {}; }
    }
    const isAcp = isAcpWorkCategory(currentProd?.category || quoteData?.category);

    if (Array.isArray(exp)) {
      return exp
        .filter(item => {
          if (!item || typeof item !== 'object') return false;
          if (isAcp) return true;
          const qty = parseFloat(item.qty) || 0;
          const amt = parseFloat(item.cost !== undefined ? item.cost : (item.amount !== undefined ? item.amount : item.total)) || 0;
          return qty > 0 || amt > 0;
        })
        .map((item, idx) => {
          const name = item.name || item.title || `Charge ${idx + 1}`;
          const key = item.key || name.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
          const qty = item.qty !== undefined ? (parseFloat(item.qty) || 0) : 0;
          const defaultU = defaultUnits[key] || 'Job';
          return {
            key,
            name,
            size: item.size || '-',
            unit: item.unit && item.unit !== 'Job' ? item.unit : defaultU,
            qty
          };
        })
        .sort(compareLabourCharges);
    }
    if (typeof exp === 'object' && exp !== null) {
      return Object.entries(exp)
        .filter(([key, val]) => {
          if (!val) return false;
          if (isAcp) return true;
          if (typeof val === 'object') {
            const qty = parseFloat(val.qty) || 0;
            const amt = parseFloat(val.cost !== undefined ? val.cost : (val.amount !== undefined ? val.amount : val.total)) || 0;
            return qty > 0 || amt > 0;
          }
          return parseFloat(val) > 0;
        })
        .map(([key, val]) => {
          const isObj = typeof val === 'object' && val !== null;
          const defaultName = defaultLabels[key] || key.split('_').filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
          const defaultU = defaultUnits[key] || 'Job';
          const name = isObj ? (val.name || defaultName) : defaultName;
          const size = isObj ? (val.size || '-') : '-';
          const unit = (isObj && val.unit && val.unit !== 'Job') ? val.unit : defaultU;
          const qty = isObj && val.qty !== undefined ? (parseFloat(val.qty) || 0) : 0;
          return { key, name, size, unit, qty };
        })
        .sort(compareLabourCharges);
    }
    return [];
  }, [rawExpenses, currentProd?.category, quoteData?.category]);

  // Frame items
  const isFrameIncluded = currentProd.include_frame !== undefined
    ? Boolean(currentProd.include_frame)
    : (Array.isArray(currentProd.frame_items) && currentProd.frame_items.length > 0);
  let currentFrameItems = [];
  if (isFrameIncluded) {
    if (Array.isArray(currentProd.frame_items)) {
      currentFrameItems = currentProd.frame_items;
    } else if (typeof currentProd.frame_items === 'string') {
      try { currentFrameItems = JSON.parse(currentProd.frame_items); } catch(e) { currentFrameItems = []; }
    }
  }
  if (!Array.isArray(currentFrameItems)) currentFrameItems = [];

  const updateCurrentProd = (updatedFields) => {
    if (!updateQuoteData) return;
    const prodIdx = typeof selectedProductIdx === 'number' ? selectedProductIdx : 0;
    const updatedProducts = products.map((p, idx) => {
      if (idx !== prodIdx) return p;
      return { ...p, ...updatedFields };
    });
    updateQuoteData({ products: updatedProducts });
  };

  const handleMetadataChange = (field, val) => {
    if (!updateQuoteData) return;
    if (field === 'product_title') {
      updateCurrentProd({ title: val });
    } else if (field === 'specification') {
      updateCurrentProd({ specification: val, work_description: val });
      updateQuoteData({ specification: val, work_description: val });
    } else {
      updateQuoteData({ [field]: val });
    }
  };

  const handleMaterialFieldChange = (idx, field, val) => {
    const updated = currentMaterials.map((m, i) => {
      if (i !== idx) return m;
      return { ...m, [field]: val };
    });
    updateCurrentProd({ material_items: updated });
  };

  const displayMaterials = editMode
    ? currentMaterials
    : currentMaterials.filter(item => item && typeof item.name === 'string' && item.name.trim() !== '');

  const totalItemsCount = displayMaterials.length + expenseEntries.length + currentFrameItems.length;

  return (
    <div className="w-full flex flex-col items-center space-y-4">
      {/* PRODUCT SWITCHER FOR MULTI-PRODUCT ESTIMATES */}
      {products.length > 1 && setSelectedProductIdx && (
        <div className="w-[800px] flex items-center justify-between bg-white dark:bg-slate-900/90 p-2 sm:p-2.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm no-print">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 pl-1 shrink-0">
            <Layers className="w-4 h-4 text-amber-500" />
            Production Sheet:
          </span>
          <div className="flex items-center p-0.5 sm:p-1 rounded-2xl bg-slate-200/60 dark:bg-white/[0.06] border border-slate-300/60 dark:border-white/[0.08] shadow-inner dark:shadow-[inset_0_1px_3px_rgba(0,0,0,0.4)] overflow-x-auto max-w-full">
            {products.map((p, pIdx) => (
              <button
                key={p.id || pIdx}
                type="button"
                onClick={() => setSelectedProductIdx(pIdx)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ios-btn-spring cursor-pointer select-none whitespace-nowrap ${
                  selectedProductIdx === pIdx
                    ? 'bg-white dark:bg-white/[0.14] text-slate-900 dark:text-white shadow-[0_2px_8px_rgba(0,0,0,0.08)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.3)] ring-1 ring-black/5 dark:ring-white/15 font-black backdrop-blur-md'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/[0.06] font-medium'
                }`}
              >
                <span>{pIdx + 1}. {p.title || `Product ${pIdx + 1}`}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => setSelectedProductIdx('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ios-btn-spring cursor-pointer select-none whitespace-nowrap ${
                selectedProductIdx === 'all'
                  ? 'bg-white dark:bg-white/[0.14] text-slate-900 dark:text-white shadow-[0_2px_8px_rgba(0,0,0,0.08)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.3)] ring-1 ring-black/5 dark:ring-white/15 font-black backdrop-blur-md'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/[0.06] font-medium'
              }`}
            >
              All Products Production Sheet
            </button>
          </div>
        </div>
      )}

      {selectedProductIdx === 'all' ? (
        /* ALL PRODUCTS PRODUCTION SUMMARY */
        <div className="printable-area w-[800px] bg-white text-slate-900 p-4 font-sans space-y-4 box-border border border-slate-300 shadow-md">
          <div className="bg-slate-900 text-white p-3 rounded-xl flex items-center justify-between border border-slate-800">
            <div>
              <h3 className="font-bold text-sm uppercase tracking-wider text-white">
                ESTIMATE FOR PRODUCTION — {quoteData.project_name || 'ALL PRODUCTS SPECIFICATION'}
              </h3>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Client: {quoteData.client_name || '-'} | Place: {quoteData.place || '-'} | Date: {quoteData.quote_date || '-'} | Quote #{quoteData.quote_id || '-'}
              </p>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-amber-400 uppercase block font-semibold">Total Products</span>
              <span className="text-lg font-black font-mono text-white">{products.length}</span>
            </div>
          </div>

          {products.map((prod, pIdx) => {
            const pMats = orderMaterialsSsBeforeAcpTray(Array.isArray(prod.material_items) ? prod.material_items : []);
            const pSpec = prod.specification || prod.work_description || quoteData.specification || '';
            return (
              <div key={prod.id || pIdx} className="border border-slate-400 rounded-lg overflow-hidden space-y-2 p-3 bg-slate-50/50">
                <div className="flex items-center justify-between border-b border-slate-300 pb-1.5">
                  <h4 className="font-extrabold text-xs uppercase text-slate-900 tracking-wide">
                    {pIdx + 1}. {prod.title || `Product ${pIdx + 1}`}
                  </h4>
                  <span className="text-[10px] font-bold text-slate-500">
                    Category: {prod.category || 'Signage (BS)'}
                  </span>
                </div>
                {pSpec && (
                  <p className="text-[11px] text-slate-700 font-medium italic bg-white p-2 rounded border border-slate-200">
                    <span className="font-bold not-italic text-slate-900">Specification: </span>
                    {pSpec}
                  </p>
                )}
                <table className="w-full text-left text-xs border-collapse border border-slate-900 bg-white">
                  <thead>
                    <tr className="bg-[#E9D5FF] text-slate-900 font-black text-[10.5px] uppercase border-b border-slate-900">
                      <th className="p-1.5 w-8 text-center border-r border-slate-900">SL NO</th>
                      <th className="p-1.5 border-r border-slate-900">ITEM</th>
                      <th className="p-1.5 w-20 text-center border-r border-slate-900">SIZE</th>
                      <th className="p-1.5 w-14 text-center border-r border-slate-900">UNIT</th>
                      <th className="p-1.5 w-14 text-center">QTY</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-300 text-slate-900 font-semibold text-xs">
                    {pMats.map((item, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="p-1.5 text-center font-mono border-r border-slate-300">{idx + 1}</td>
                        <td className="p-1.5 font-bold border-r border-slate-300 whitespace-pre-line">{estimateMaterialName(item)}</td>
                        <td className="p-1.5 text-center font-mono border-r border-slate-300 text-[10.5px]">
                          {item.description || (item.width > 0 && item.height > 0 ? `${item.width}" x ${item.height}"` : '-')}
                        </td>
                        <td className="p-1.5 text-center font-mono border-r border-slate-300">{item.unit || 'SQFT'}</td>
                        <td className="p-1.5 text-center font-mono font-bold">{item.sqft || 1}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}
        </div>
      ) : (
        /* SINGLE PRODUCT ESTIMATE FOR PRODUCTION SHEET */
        <div
          className="printable-area w-[800px] bg-white text-slate-900 p-3 font-sans space-y-2.5 box-border border border-slate-300 shadow-md"
        >
          {/* 1. TOP THREE IMAGE BANNER HEADERS */}
          <div className="grid grid-cols-12 gap-3">
            {/* Left Top Header: SIGNAGE DETAILS with Product Name */}
            <div className={`${isAcpWorkCategory(currentProd.category || quoteData.category) ? 'col-span-12' : 'col-span-6'} bg-[#D9F99D] text-slate-900 border border-slate-400 min-h-[30px] flex items-center justify-center text-center font-black text-xs uppercase tracking-wider py-1 px-2.5 overflow-visible`}>
              {editMode ? (
                <div className="flex items-center gap-1 w-full justify-center">
                  <span className="shrink-0 text-[11px]">
                    {isAcpWorkCategory(currentProd.category || quoteData.category) ? 'ACP WORK' : 'SIGNAGE DETAILS —'}
                  </span>
                  {!isAcpWorkCategory(currentProd.category || quoteData.category) && (
                    <input
                      type="text"
                      value={currentProd.title || ''}
                      onChange={(e) => handleMetadataChange('product_title', e.target.value)}
                      placeholder="Product Title"
                      className="bg-white/90 border border-dashed border-amber-500 rounded px-1.5 py-0 text-xs font-black text-slate-900 focus:outline-none focus:ring-1 focus:ring-amber-600 flex-1 max-w-[220px]"
                    />
                  )}
                </div>
              ) : (
                isAcpWorkCategory(currentProd.category || quoteData.category)
                  ? 'ACP WORK'
                  : `SIGNAGE DETAILS — ${currentProd.title || `Product ${selectedProductIdx + 1}`}`
              )}
            </div>

            {/* Middle Top Header: DAY VIEW */}
            <div className={`col-span-3 bg-[#FEE2E2] text-slate-900 border border-slate-400 min-h-[30px] flex items-center justify-center text-center font-black text-xs uppercase tracking-wider py-1 px-1.5 overflow-visible ${isAcpWorkCategory(currentProd.category || quoteData.category) ? 'hidden' : ''}`}>
              DAY VIEW
            </div>

            {/* Right Top Header: NIGHT VIEW */}
            <div className={`col-span-3 bg-[#FEE2E2] text-slate-900 border border-slate-400 min-h-[30px] flex items-center justify-center text-center font-black text-xs uppercase tracking-wider py-1 px-1.5 overflow-visible ${isAcpWorkCategory(currentProd.category || quoteData.category) ? 'hidden' : ''}`}>
              NIGHT VIEW
            </div>
          </div>

          {/* 2. IMAGE PLACEMENT SLOTS AREA */}
          <div className={`grid grid-cols-12 gap-3 ${isAcpWorkCategory(currentProd.category || quoteData.category) ? 'hidden' : ''}`}>
            {/* Signage Design Render Slot (Col 6) */}
            <div className="col-span-6 border border-slate-400 bg-white h-36 p-1.5 flex items-center justify-center overflow-hidden">
              {images.signage ? (
                <img
                  src={images.signage}
                  alt="Signage Design"
                  className="max-h-32 max-w-full w-auto h-auto object-contain block mx-auto"
                  style={{ maxHeight: '128px', maxWidth: '100%', objectFit: 'contain' }}
                />
              ) : (
                <span className="text-[10px] text-slate-400 font-medium italic">[ Signage Design ]</span>
              )}
            </div>

            {/* Site Day View Location Slot (Col 3) */}
            <div className="col-span-3 border border-slate-400 bg-white h-36 p-1.5 flex items-center justify-center overflow-hidden">
              {images.day_view ? (
                <img
                  src={images.day_view}
                  alt="Day View Placement"
                  className="max-h-32 max-w-full w-auto h-auto object-contain block mx-auto"
                  style={{ maxHeight: '128px', maxWidth: '100%', objectFit: 'contain' }}
                />
              ) : (
                <span className="text-[10px] text-slate-400 font-medium italic">[ Day Placement ]</span>
              )}
            </div>

            {/* Right Slot (Col 3) */}
            <div className="col-span-3 border border-slate-400 bg-white h-36 p-1.5 flex items-center justify-center overflow-hidden">
              {images.night_view ? (
                <img
                  src={images.night_view}
                  alt="Night View"
                  className="max-h-32 max-w-full w-auto h-auto object-contain block mx-auto"
                  style={{ maxHeight: '128px', maxWidth: '100%', objectFit: 'contain' }}
                />
              ) : (
                <span className="text-[10px] text-slate-400 font-medium italic">[ Illuminated Night View ]</span>
              )}
            </div>
          </div>

          {/* 3. CLIENT METADATA BLOCK WITH SPECIFICATION (SAGE GREEN #D1E7DD) */}
          <div className="bg-[#D1E7DD] border border-slate-400 p-2 text-xs font-bold space-y-1">
            <div className="grid grid-cols-12 gap-x-4 gap-y-1 items-center">
              {/* Row 1: Client & Date */}
              <div className="col-span-7 flex items-center gap-1.5 min-w-0">
                <span className="text-slate-900 font-bold shrink-0">Client : </span>
                {editMode ? (
                  <input
                    type="text"
                    value={quoteData.client_name || ''}
                    onChange={(e) => handleMetadataChange('client_name', e.target.value)}
                    className="font-bold text-slate-950 bg-white/80 border border-dashed border-amber-400 rounded px-1.5 py-0.5 text-xs w-full outline-none focus:border-amber-600 focus:bg-white"
                  />
                ) : (
                  <span className="font-bold text-slate-950 leading-tight uppercase break-words" title={quoteData.client_name || '-'}>{quoteData.client_name || '-'}</span>
                )}
              </div>
              <div className="col-span-5 flex items-center gap-1.5 min-w-0">
                <span className="text-slate-900 font-bold shrink-0">Date : </span>
                {editMode ? (
                  <input
                    type="date"
                    value={quoteData.quote_date || ''}
                    onChange={(e) => handleMetadataChange('quote_date', e.target.value)}
                    className="font-mono font-bold text-slate-950 bg-white/80 border border-dashed border-amber-400 rounded px-1.5 py-0.5 text-xs w-full outline-none focus:border-amber-600 focus:bg-white"
                  />
                ) : (
                  <span className="font-mono font-bold text-slate-950 leading-tight">
                    {quoteData.quote_date || (quoteData.created_at ? quoteData.created_at.split('T')[0] : new Date().toISOString().split('T')[0])}
                  </span>
                )}
              </div>

              {/* Row 2: Contact & Designer */}
              <div className="col-span-7 flex items-center gap-1.5 min-w-0">
                <span className="text-slate-900 font-bold shrink-0">Contact : </span>
                {editMode ? (
                  <input
                    type="text"
                    value={quoteData.contact_number || ''}
                    onChange={(e) => handleMetadataChange('contact_number', e.target.value)}
                    className="font-mono font-bold text-slate-950 bg-white/80 border border-dashed border-amber-400 rounded px-1.5 py-0.5 text-xs w-full outline-none focus:border-amber-600 focus:bg-white"
                  />
                ) : (
                  <span className="font-mono font-bold text-slate-950 leading-tight">{quoteData.contact_number || '-'}</span>
                )}
              </div>
              <div className="col-span-5 flex items-center gap-1.5 min-w-0">
                <span className="text-slate-900 font-bold shrink-0">Designer : </span>
                {editMode ? (
                  <input
                    type="text"
                    value={currentProd.designer_name || quoteData.designer_name || ''}
                    onChange={(e) => {
                      updateCurrentProd?.({ designer_name: e.target.value });
                      handleMetadataChange('designer_name', e.target.value);
                    }}
                    className="font-bold text-slate-950 bg-white/80 border border-dashed border-amber-400 rounded px-1.5 py-0.5 text-xs w-full outline-none focus:border-amber-600 focus:bg-white"
                  />
                ) : (
                  <span className="font-bold text-slate-950 leading-tight">{currentProd.designer_name || quoteData.designer_name || '-'}</span>
                )}
              </div>

              {/* Row 3: Place & Estimator */}
              <div className="col-span-7 flex items-center gap-1.5 min-w-0">
                <span className="text-slate-900 font-bold shrink-0">Place : </span>
                {editMode ? (
                  <input
                    type="text"
                    value={quoteData.place || ''}
                    onChange={(e) => handleMetadataChange('place', e.target.value)}
                    className="font-bold text-slate-950 bg-white/80 border border-dashed border-amber-400 rounded px-1.5 py-0.5 text-xs w-full outline-none focus:border-amber-600 focus:bg-white"
                  />
                ) : (
                  <span className="font-bold text-slate-950 leading-tight uppercase">{quoteData.place || '-'}</span>
                )}
              </div>
              <div className="col-span-5 flex items-center gap-1.5 min-w-0">
                <span className="text-slate-900 font-bold shrink-0">Estimator : </span>
                {editMode ? (
                  <input
                    type="text"
                    value={currentProd.estimator_name || quoteData.estimator_name || ''}
                    onChange={(e) => {
                      updateCurrentProd?.({ estimator_name: e.target.value });
                      handleMetadataChange('estimator_name', e.target.value);
                    }}
                    className="font-bold text-slate-950 bg-white/80 border border-dashed border-amber-400 rounded px-1.5 py-0.5 text-xs w-full outline-none focus:border-amber-600 focus:bg-white"
                  />
                ) : (
                  <span className="font-bold text-slate-950 leading-tight">{currentProd.estimator_name || quoteData.estimator_name || '-'}</span>
                )}
              </div>
            </div>

            {/* PRODUCT SPECIFICATION ROW */}
            <div className="pt-1 border-t border-slate-300/80 flex items-center gap-1.5 overflow-visible">
              <span className="text-slate-800 font-bold shrink-0 text-[11px] uppercase tracking-wide">
                Specification :
              </span>
              {editMode ? (
                <input
                  type="text"
                  value={currentProd.specification || currentProd.work_description || quoteData.specification || quoteData.work_description || ''}
                  onChange={(e) => handleMetadataChange('specification', e.target.value)}
                  placeholder="e.g. 60mm trim channel, 3mm grade 1 acrylic, LED tray ACP, LED strip"
                  className="font-semibold text-slate-900 bg-white/90 border border-dashed border-amber-500 rounded px-1.5 py-0.5 text-[11px] w-full outline-none focus:border-amber-600 focus:bg-white"
                />
              ) : (
                <span className="font-semibold text-slate-900 text-[11.5px] leading-tight inline-block">
                  {enrichSpecificationWithMaterials(
                    currentProd.specification || currentProd.work_description || quoteData.specification || quoteData.work_description || '',
                    currentMaterials
                  ) || '-'}
                </span>
              )}
            </div>
          </div>

          {/* 4. MAIN PRODUCTION SPEC TABLE & MATERIAL CONSUMPTION IMAGES SIDE-BY-SIDE */}
          <div className="grid grid-cols-12 gap-3 items-start">
            {/* Left Column (Col 8): Material & Processing Production Requirements (QTY ONLY) */}
            <div className={`${isAcpWorkCategory(currentProd.category || quoteData.category) ? 'col-span-12' : 'col-span-8'} min-w-0 space-y-2`}>
              <table className="w-full text-left text-xs border-collapse border border-slate-900 table-fixed">
                <thead>
                  <tr className="bg-[#E9D5FF] text-slate-900 font-black text-[10.5px] uppercase border-b border-slate-900">
                    <th className="p-1 w-8 text-center border-r border-slate-900 align-middle whitespace-nowrap">SL NO</th>
                    <th className="p-1.5 border-r border-slate-900 w-[180px] align-middle">ITEM</th>
                    <th className="p-1 w-20 text-center border-r border-slate-900 align-middle">SIZE</th>
                    <th className="p-1 w-12 text-center border-r border-slate-900 align-middle whitespace-nowrap">UNIT</th>
                    <th className="p-1 w-14 text-center align-middle whitespace-nowrap">QTY</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-400 text-slate-900 font-semibold">
                  {/* Material Items (1 to N) */}
                  {displayMaterials.length === 0 && expenseEntries.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-4 text-center text-slate-400 italic align-middle">
                        No materials or charges added
                      </td>
                    </tr>
                  ) : (
                    displayMaterials.map((item, idx) => (
                      <tr key={`mat-${idx}`} className="hover:bg-slate-50">
                        <td className="p-1 text-center font-mono border-r border-slate-400 align-middle text-[10px] break-words">{idx + 1}</td>
                        <td className="p-1 font-bold border-r border-slate-400 align-middle text-[10.5px] break-words">
                          {editMode ? (
                            <input
                              type="text"
                              value={item.name || ''}
                              onChange={(e) => handleMaterialFieldChange(idx, 'name', e.target.value)}
                              className="w-full px-1 py-0.5 font-bold text-xs text-slate-900 bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                            />
                          ) : (
                            <span className="whitespace-pre-line">{estimateMaterialName(item)}</span>
                          )}
                        </td>
                        <td className="p-1 text-center font-mono border-r border-slate-400 text-[10px] text-slate-700 align-middle break-words">
                          {editMode ? (
                            <input
                              type="text"
                              value={item.description || (item.width > 0 && item.height > 0 ? `${item.width}" x ${item.height}"` : '')}
                              onChange={(e) => handleMaterialFieldChange(idx, 'description', e.target.value)}
                              placeholder="Size"
                              className="w-full text-center px-1 py-0.5 text-[11px] text-slate-900 bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                            />
                          ) : (
                            item.description || (item.width > 0 && item.height > 0 ? `${item.width}" x ${item.height}"` : '-')
                          )}
                        </td>
                        <td className="p-1 text-center font-mono border-r border-slate-400 align-middle text-[10.5px]">
                          {editMode ? (
                            <input
                              type="text"
                              value={item.unit || 'SQFT'}
                              onChange={(e) => handleMaterialFieldChange(idx, 'unit', e.target.value)}
                              className="w-10 text-center px-0.5 py-0.5 text-xs text-slate-900 bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                            />
                          ) : (
                            item.unit || 'SQFT'
                          )}
                        </td>
                        <td className="p-1 text-center font-mono font-bold align-middle text-[10.5px]">
                          {editMode ? (
                            <input
                              type="number"
                              step="any"
                              value={item.sqft !== undefined ? item.sqft : 0}
                              onChange={(e) => handleMaterialFieldChange(idx, 'sqft', parseFloat(e.target.value) || 0)}
                              className="w-12 text-center px-0.5 py-0.5 font-bold text-xs text-slate-900 bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                            />
                          ) : (
                            item.sqft || 0
                          )}
                        </td>
                      </tr>
                    ))
                  )}

                  {/* Frame Items */}
                  {currentFrameItems.map((frame, frameIdx) => {
                    const slNo = currentMaterials.length + frameIdx + 1;
                    return (
                      <tr key={`frame-${frameIdx}`} className="hover:bg-slate-50 bg-slate-50/30">
                        <td className="p-1.5 text-center font-mono border-r border-slate-400 align-middle">{slNo}</td>
                        <td className="p-1.5 font-bold border-r border-slate-400 align-middle">
                          {frame.name || 'Frame Support'}
                        </td>
                        <td className="p-1.5 text-center font-mono border-r border-slate-400 text-[10.5px] text-slate-700 align-middle">
                          {frame.description || '-'}
                        </td>
                        <td className="p-1.5 text-center font-mono border-r border-slate-400 align-middle">
                          {frame.unit || 'Nos'}
                        </td>
                        <td className="p-1.5 text-center font-mono font-bold align-middle">
                          {frame.qty !== undefined ? frame.qty : (frame.sqft || 1)}
                        </td>
                      </tr>
                    );
                  })}

                  {/* Processing & Labour Requirements (N+1, N+2, ...) */}
                  {expenseEntries.map((exp, expIdx) => {
                    const slNo = currentMaterials.length + currentFrameItems.length + expIdx + 1;
                    const expQty = exp.qty !== undefined ? exp.qty : 1;
                    return (
                      <tr key={`exp-${expIdx}`} className="hover:bg-slate-50">
                        <td className="p-1.5 text-center font-mono border-r border-slate-400 align-middle">{slNo}</td>
                        <td className="p-1.5 font-bold border-r border-slate-400 align-middle capitalize">
                          {exp.name || '-'}
                        </td>
                        <td className="p-1.5 text-center font-mono border-r border-slate-400 text-[10.5px] text-slate-700 align-middle">
                          {exp.size || '-'}
                        </td>
                        <td className="p-1.5 text-center font-mono border-r border-slate-400 align-middle">
                          {exp.unit || 'Job'}
                        </td>
                        <td className="p-1.5 text-center font-mono font-bold align-middle">
                          {expQty}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 border-t-2 border-slate-900 font-bold text-[11px] text-slate-800">
                    <td colSpan={5} className="p-1.5 text-right font-black uppercase tracking-wider">
                      TOTAL PRODUCTION LINE ITEMS: {totalItemsCount}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Right Column (Col 4): Material Consumption Image Cards */}
            <div className={`col-span-4 min-w-0 space-y-2 ${isAcpWorkCategory(currentProd.category || quoteData.category) ? 'hidden' : ''}`}>
              <div className="border border-slate-900 bg-white">
                <div className="bg-amber-100 text-slate-900 font-black text-[10.5px] uppercase p-1.5 text-center border-b border-slate-900">
                  MATERIAL CONSUMPTION IMAGE
                </div>
                <div className="p-2 min-h-[220px] flex flex-col justify-start gap-2 bg-white">
                  {images.consumption.length === 0 ? (
                    <div className="text-center text-slate-400 text-[10px] p-4 italic space-y-1 my-auto">
                      <Grid className="w-6 h-6 mx-auto opacity-30 text-amber-500" />
                      <span>[ Material Consumption CAD Diagrams Space ]</span>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {images.consumption.map((imgUrl, idx) => (
                        <div key={idx} className="w-full flex flex-col items-center p-1.5 bg-white rounded border border-slate-400 shadow-xs overflow-hidden">
                          <div className="w-full min-h-[120px] flex items-center justify-center bg-white p-1 rounded overflow-hidden">
                            <img
                              src={imgUrl}
                              alt={`Material Consumption Diagram ${idx + 1}`}
                              className="max-h-40 max-w-full w-auto h-auto object-contain block mx-auto"
                              style={{ maxHeight: '160px', maxWidth: '100%', objectFit: 'contain' }}
                            />
                          </div>
                          <span className="text-[10px] font-extrabold text-slate-700 font-mono mt-1">
                            Diagram #{idx + 1}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
