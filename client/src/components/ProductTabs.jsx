import React, { useState, useRef } from 'react';
import { Plus, Copy, Trash2, Edit2, Check, X, Box, Layers } from 'lucide-react';
import { createDefaultProduct } from '../utils/productUtils';
import { useDialog } from '../context/DialogContext';

export default function ProductTabs({
  quoteData,
  updateQuoteData,
  showAmounts = false,
  readOnly = false,
  canUndo = false,
  canRedo = false,
  undo,
  redo,
  undoCount = 0,
  redoCount = 0,
  onOpenUndoHistory = null
}) {
  const { confirm, alert } = useDialog();
  const tabsContainerRef = useRef(null);
  const products = Array.isArray(quoteData.products) && quoteData.products.length > 0
    ? quoteData.products
    : [{ id: 'prod_1', title: '', rounded_total: quoteData.rounded_total || 0 }];

  const activeIndex = typeof quoteData.activeProductIndex === 'number'
    ? Math.min(Math.max(0, quoteData.activeProductIndex), products.length - 1)
    : 0;

  const tabsProductsTotal = products.reduce((acc, p) => {
    const val = (parseFloat(p.rounded_total) > 0 ? parseFloat(p.rounded_total) : 0) ||
                (parseFloat(p.amount) > 0 ? parseFloat(p.amount) : 0) ||
                Math.round(parseFloat(p.grand_total) || 0);
    return acc + val;
  }, 0) || (parseFloat(quoteData.rounded_total) || 0);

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
    const product = updated[idx];
    const title = editTitle.trim();
    updated[idx] = { ...product, title };
    const quotationLines = quoteData.quotation_line_items?.map(line => {
      const productId = line.original_product_id ?? line.id;
      if (product.id == null || productId !== product.id || line.is_frame_product || line.is_manual || line.is_custom_item) return line;
      return { ...line, title, follows_product_title: true };
    });
    updateQuoteData({ products: updated, ...(quotationLines && { quotation_line_items: quotationLines }) });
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
      activeProductIndex: products.length,
      quotation_line_items: null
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
      activeProductIndex: idx + 1,
      quotation_line_items: null
    });
    scrollToTab(idx + 1);
  };

  const handleDeleteProduct = async (idx, e) => {
    e.stopPropagation();
    if (products.length <= 1) {
      await alert({
        title: 'Action Prohibited',
        message: 'A quotation must contain at least one product.',
        type: 'warning'
      });
      return;
    }
    const targetTitle = products[idx]?.title || `Product ${idx + 1}`;
    const isConfirmed = await confirm({
      title: `Remove "${targetTitle}"?`,
      message: 'All materials, specs, and estimation values for this product will be removed.',
      confirmText: 'Remove Product',
      cancelText: 'Cancel',
      type: 'danger',
      icon: 'trash'
    });
    if (!isConfirmed) {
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
      activeProductIndex: nextActive,
      quotation_line_items: null
    });
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-3 sm:p-3.5 shadow-sm space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2 border-b border-slate-100 dark:border-slate-800/80">
        {/* Title / Section info */}
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 shadow-2xs">
            <Layers className="w-3.5 h-3.5" />
          </div>
          <span className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
            Quotation Products
          </span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25">
            {products.length}
          </span>
        </div>

        {/* Action Controls & Grand Total Badge */}
        <div className="flex items-center gap-2">
          {showAmounts && (
            <div className="px-3 py-1 bg-amber-500/10 border border-amber-500/25 rounded-xl text-right shadow-2xs flex items-center gap-1.5">
              <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 uppercase">Total:</span>
              <span className="text-xs font-black font-mono text-amber-800 dark:text-amber-300">
                ₹{(tabsProductsTotal || quoteData.rounded_total || 0).toLocaleString()}
              </span>
            </div>
          )}

          {!readOnly && (
            <button
              type="button"
              onClick={handleAddProduct}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30 hover:border-amber-500/50 rounded-xl text-xs font-bold shadow-2xs transition cursor-pointer active:scale-95"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Product</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs List */}
      <div ref={tabsContainerRef} className="flex items-center gap-2 overflow-x-auto pb-1 pt-0.5 no-scrollbar">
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
                  ? 'bg-amber-500/10 dark:bg-amber-500/15 border-2 border-amber-500/80 text-slate-900 dark:text-white shadow-xs ring-1 ring-amber-500/20'
                  : 'bg-white hover:bg-slate-50 dark:bg-slate-950/60 dark:hover:bg-white/[0.04] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.15] shadow-2xs'
              }`}
            >
              {/* Product Number Badge */}
              <span
                className={`w-5 h-5 flex items-center justify-center rounded-md text-[10px] font-mono font-black ${
                  isActive
                    ? 'bg-amber-500 text-slate-950 shadow-xs'
                    : 'bg-slate-100 dark:bg-white/[0.08] text-slate-600 dark:text-slate-400'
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
                    className="px-1.5 py-0.5 text-xs rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-amber-500 font-bold focus:outline-none w-32"
                  />
                  <button
                    type="button"
                    onClick={(e) => handleSaveRename(idx, e)}
                    className="p-1 text-amber-500 hover:text-amber-600"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelRename}
                    className="p-1 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold max-w-[170px] truncate text-slate-900 dark:text-white" title={prod.title || `Product ${idx + 1}`}>
                    {prod.title || `Product ${idx + 1}`}
                  </span>
                  {!readOnly && isActive && (
                    <button
                      type="button"
                      onClick={(e) => handleStartRename(idx, prod.title, e)}
                      className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded transition"
                      title="Rename Product"
                    >
                      <Edit2 className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              )}

              {/* LS Amount Badge (if showAmounts is true) */}
              {showAmounts && (
                <span
                  className={`px-1.5 py-0.5 rounded text-[10.5px] font-mono font-black ml-1 ${
                    isActive
                      ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30'
                      : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-400'
                  }`}
                >
                  ₹{(prod.rounded_total || 0).toLocaleString()}
                </span>
              )}

              {/* Tool actions on tab: Duplicate & Delete */}
              {!readOnly && (
                <div className="flex items-center gap-0.5 ml-1 opacity-60 group-hover:opacity-100 transition">
                  <button
                    type="button"
                    onClick={(e) => handleDuplicateProduct(idx, e)}
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded transition"
                    title="Duplicate Product"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  {products.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => handleDeleteProduct(idx, e)}
                      className="p-1 text-slate-400 hover:text-rose-500 rounded transition"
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
