import React, { useState, useRef } from 'react';
import { Plus, Copy, Trash2, Edit2, Check, X, Box, Layers } from 'lucide-react';
import { createDefaultProduct } from '../utils/productUtils';

export default function ProductTabs({
  quoteData,
  updateQuoteData,
  showAmounts = false,
  readOnly = false
}) {
  const tabsContainerRef = useRef(null);
  const products = Array.isArray(quoteData.products) && quoteData.products.length > 0
    ? quoteData.products
    : [{ id: 'prod_1', title: '', rounded_total: quoteData.rounded_total || 0 }];

  const activeIndex = typeof quoteData.activeProductIndex === 'number'
    ? Math.min(Math.max(0, quoteData.activeProductIndex), products.length - 1)
    : 0;

  const [editingIndex, setEditingIndex] = useState(null);
  const [editTitle, setEditTitle] = useState('');

  const scrollToTab = (index) => {
    requestAnimationFrame(() => {
      setTimeout(() => {
        if (!tabsContainerRef.current) return;
        const tabs = tabsContainerRef.current.querySelectorAll('[data-product-tab="true"]');
        const target = typeof index === 'number' ? tabs[index] : tabs[tabs.length - 1];
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        }
      }, 60);
    });
  };

  const handleSelectTab = (idx) => {
    if (idx === activeIndex) return;
    updateQuoteData({ activeProductIndex: idx });
  };

  const handleStartRename = (idx, currentTitle, e) => {
    e.stopPropagation();
    setEditingIndex(idx);
    setEditTitle(currentTitle || `Product ${idx + 1}`);
  };

  const handleSaveRename = (idx, e) => {
    if (e) e.stopPropagation();
    if (!editTitle.trim()) {
      setEditingIndex(null);
      return;
    }
    const updated = [...products];
    updated[idx] = { ...updated[idx], title: editTitle.trim() };
    updateQuoteData({ products: updated });
    setEditingIndex(null);
  };

  const handleCancelRename = (e) => {
    if (e) e.stopPropagation();
    setEditingIndex(null);
  };

  const handleAddProduct = () => {
    const nextIndex = products.length + 1;
    const currentProd = products[activeIndex] || {};
    const newProduct = createDefaultProduct(
      nextIndex,
      '',
      currentProd.designer_name || quoteData.designer_name || '',
      currentProd.estimator_name || quoteData.estimator_name || ''
    );

    updateQuoteData({
      products: [...products, newProduct],
      activeProductIndex: products.length
    });
    scrollToTab(products.length);
  };

  const handleDuplicateProduct = (idx, e) => {
    e.stopPropagation();
    const source = products[idx];
    if (!source) return;
    const cloned = JSON.parse(JSON.stringify(source));
    cloned.id = `prod_${Date.now()}`;
    cloned.title = `${source.title || `Product ${idx + 1}`} (Copy)`;

    const updated = [...products];
    updated.splice(idx + 1, 0, cloned);

    updateQuoteData({
      products: updated,
      activeProductIndex: idx + 1
    });
    scrollToTab(idx + 1);
  };

  const handleDeleteProduct = (idx, e) => {
    e.stopPropagation();
    if (products.length <= 1) {
      alert('A quotation must contain at least one product.');
      return;
    }
    const targetTitle = products[idx]?.title || `Product ${idx + 1}`;
    if (!window.confirm(`Are you sure you want to remove "${targetTitle}"? All materials and estimation for this product will be deleted.`)) {
      return;
    }

    const filtered = products.filter((_, i) => i !== idx);
    let nextActive = activeIndex;
    if (nextActive >= filtered.length) {
      nextActive = filtered.length - 1;
    } else if (nextActive === idx && nextActive > 0) {
      nextActive = nextActive - 1;
    }

    updateQuoteData({
      products: filtered,
      activeProductIndex: nextActive
    });
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 shadow-sm space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Title / Section info */}
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Quotation Products ({products.length})
            </span>
              <span className="block text-[10px] text-slate-500 dark:text-slate-400 font-medium">
              Each product has its own separate estimate. Click a tab to edit that product.
            </span>
          </div>
        </div>

        {/* Action Controls & Grand Total Badge */}
        <div className="flex items-center gap-2">
          {showAmounts && (
            <div className="px-3 py-1 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 rounded-xl text-right">
              <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 uppercase block">Combined Quoted Total:</span>
              <span className="text-xs font-black font-mono text-amber-800 dark:text-amber-300">
                ₹{(quoteData.rounded_total || 0).toLocaleString()}
              </span>
            </div>
          )}

          {!readOnly && (
            <button
              type="button"
              onClick={handleAddProduct}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white rounded-xl text-xs font-bold shadow-sm shadow-teal-600/20 transition transform hover:scale-[1.02] active:scale-95"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Product</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs List */}
      <div ref={tabsContainerRef} className="flex items-center gap-2 overflow-x-auto pb-1 pt-1 no-scrollbar">
        {products.map((prod, idx) => {
          const isActive = idx === activeIndex;
          const isRenaming = editingIndex === idx;

          return (
            <div
              key={prod.id || idx}
              data-product-tab="true"
              onClick={() => handleSelectTab(idx)}
              className={`group relative flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer border whitespace-nowrap select-none ${
                isActive
                  ? 'bg-teal-600 text-white border-teal-600 shadow-md shadow-teal-600/20'
                  : 'bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:bg-slate-700/60'
              }`}
            >
              {/* Product Number Badge */}
              <span
                className={`w-5 h-5 flex items-center justify-center rounded-md text-[10px] font-mono font-black ${
                  isActive
                    ? 'bg-white text-teal-800 shadow-inner'
                    : 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200/70 dark:border-transparent'
                }`}
              >
                {idx + 1}
              </span>

              {/* Title / Inline Rename Input */}
              {isRenaming ? (
                <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  <input
                    type="text"
                    autoFocus
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveRename(idx, e);
                      if (e.key === 'Escape') handleCancelRename(e);
                    }}
                    className="px-1.5 py-0.5 text-xs rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-teal-500 font-bold focus:outline-none w-32"
                  />
                  <button
                    type="button"
                    onClick={(e) => handleSaveRename(idx, e)}
                    className="p-1 text-emerald-300 hover:text-white"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelRename}
                    className="p-1 text-red-300 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold max-w-[150px] truncate" title={prod.title || `Product ${idx + 1}`}>
                    {prod.title || `Product ${idx + 1}`}
                  </span>
                  {!readOnly && isActive && (
                    <button
                      type="button"
                      onClick={(e) => handleStartRename(idx, prod.title, e)}
                      className="p-0.5 text-teal-100 hover:text-white rounded transition"
                      title="Rename Product"
                    >
                      <Edit2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}

              {/* LS Amount Badge (if showAmounts is true) */}
              {showAmounts && (
                <span
                  className={`px-1.5 py-0.5 rounded text-[10.5px] font-mono font-black ml-1 ${
                    isActive
                      ? 'bg-teal-700 text-amber-200 border border-teal-500/50'
                      : 'bg-amber-50 dark:bg-slate-700/80 text-amber-700 dark:text-amber-400 border border-amber-200/70 dark:border-transparent'
                  }`}
                >
                  ₹{(prod.rounded_total || 0).toLocaleString()}
                </span>
              )}

              {/* Tool actions on tab: Duplicate & Delete */}
              {!readOnly && (
                <div className="flex items-center gap-0.5 ml-1 opacity-70 group-hover:opacity-100 transition">
                  <button
                    type="button"
                    onClick={(e) => handleDuplicateProduct(idx, e)}
                    className={`p-1 rounded hover:bg-black/10 dark:hover:bg-black/20 ${isActive ? 'text-teal-100 hover:text-white' : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
                    title="Duplicate Product"
                  >
                    <Copy className="w-3 h-3" />
                  </button>

                  {products.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => handleDeleteProduct(idx, e)}
                      className={`p-1 rounded hover:bg-red-500/20 ${isActive ? 'text-teal-100 hover:text-red-200' : 'text-slate-400 hover:text-rose-600 dark:hover:text-rose-400'}`}
                      title="Delete Product"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
