import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Copy, Trash2, Edit2, Check, X, Layers, Sparkles, CheckCircle2, FileText, ChevronRight, HelpCircle } from 'lucide-react';
import axios from 'axios';
import { cloneOptionWithSpecs, createDefaultOption } from '../utils/productUtils';
import { useDialog } from '../context/DialogContext';
import { revisionOptionIndexes } from '../utils/optionRevision';

export default function OptionTabs({
  quoteData = {},
  updateQuoteData,
  onWorkflowUpdate = null,
  saveBeforeApproval,
  editRequestAction = null,
  isLocked = false,
  readOnly = false,
  showComparisonToggle = false,
  isComparisonActive = false,
  onToggleComparison = null,
  canUndo = false,
  canRedo = false,
  undo,
  redo,
  undoCount = 0,
  redoCount = 0,
  onOpenUndoHistory = null
}) {
  const tabsContainerRef = useRef(null);
  const { alert } = useDialog();
  const [addingOption, setAddingOption] = useState(false);
  const [removableRevisionIds, setRemovableRevisionIds] = useState([]);
  const [deletingOption, setDeletingOption] = useState(false);

  const baseOptions = Array.isArray(quoteData.options) && quoteData.options.length > 0
    ? quoteData.options
    : [
        {
          id: 'opt_1',
          option_key: 'Option 1',
          title: 'Option 1',
          products: quoteData.products || [],
          rounded_total: quoteData.rounded_total || 0,
          grand_total: quoteData.grand_total || 0
        }
      ];

  const activeIndex = typeof quoteData.activeOptionIndex === 'number'
    ? Math.min(Math.max(0, quoteData.activeOptionIndex), baseOptions.length - 1)
    : 0;
  const revisionIndexes = revisionOptionIndexes(quoteData);
  const isApproved = quoteData.approval_status === 'approved';
  const locked = Boolean(isLocked || quoteData.is_locked);
  const canManageOptions = !readOnly && !quoteData.revision_option_id;
  const canAddOption = canManageOptions || ((isApproved || Boolean(quoteData.revision_option_id)) && !locked && !quoteData.edit_request && Boolean(quoteData.quote_id));
  const scopedRevision = Boolean(quoteData.revision_option_id);
  useEffect(() => {
    setRemovableRevisionIds([]);
    if (!scopedRevision || locked || !quoteData.quote_id) return;
    const controller = new AbortController();
    axios.get(`/api/quotes/${encodeURIComponent(quoteData.quote_id)}/options/deletable`, { signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setRemovableRevisionIds(data.ids || []); })
      .catch(() => {});
    return () => controller.abort();
  }, [scopedRevision, locked, quoteData.quote_id, quoteData.row_revision]);

  // Ensure all options display accurate live prices and counts
  const rawOptions = baseOptions.map((opt, idx) => {
    if (idx === activeIndex) {
      const activeProducts = Array.isArray(quoteData.products) && quoteData.products.length > 0
        ? quoteData.products
        : (opt.products || []);
      const calcTotal = activeProducts.reduce((sum, p) => sum + (parseFloat(p.amount) || parseFloat(p.rounded_total) || Math.round(parseFloat(p.grand_total) || 0)), 0);
      const liveRounded = quoteData.custom_amount_override && parseFloat(quoteData.custom_rounded_total) > 0
        ? parseFloat(quoteData.custom_rounded_total)
        : calcTotal;

      return {
        ...opt,
        products: activeProducts,
        rounded_total: liveRounded,
        grand_total: liveRounded > 0 && quoteData.grand_total ? quoteData.grand_total : liveRounded
      };
    } else {
      const optProds = Array.isArray(opt.products) ? opt.products : [];
      const calcTotal = optProds.reduce((sum, p) => sum + (parseFloat(p.amount) || parseFloat(p.rounded_total) || Math.round(parseFloat(p.grand_total) || 0)), 0);
      const optRounded = opt.custom_amount_override && parseFloat(opt.custom_rounded_total) > 0
        ? parseFloat(opt.custom_rounded_total)
        : calcTotal;
      return {
        ...opt,
        rounded_total: optRounded,
        grand_total: optRounded > 0 && opt.grand_total ? opt.grand_total : optRounded
      };
    }
  });

  const [editingIndex, setEditingIndex] = useState(null);
  const [editTitle, setEditTitle] = useState('');

  // Modal State for adding new option with spec copying
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newOptionTitle, setNewOptionTitle] = useState('');
  const [sourceOptionIndex, setSourceOptionIndex] = useState(0);
  const [copyMode, setCopyMode] = useState('all'); // 'all' | 'specs_only' | 'blank'

  // Confirm delete modal state
  const [deleteCandidateId, setDeleteCandidateId] = useState(null);
  const deleteCandidateIndex = deleteCandidateId === null ? null : rawOptions.findIndex(option => String(option.id) === deleteCandidateId);
  const canDeleteOption = option => rawOptions.length > 1 && !locked &&
    (canManageOptions || (scopedRevision && removableRevisionIds.includes(String(option?.id))));

  const scrollToTab = (index) => {
    requestAnimationFrame(() => {
      setTimeout(() => {
        if (!tabsContainerRef.current) return;
        const tabs = tabsContainerRef.current.querySelectorAll('[data-option-tab="true"]');
        const target = typeof index === 'number' ? tabs[index] : tabs[tabs.length - 1];
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        }
      }, 60);
    });
  };

  const handleSelectTab = (idx) => {
    if (idx === activeIndex && !isComparisonActive) return;
    if (isComparisonActive && typeof onToggleComparison === 'function') {
      onToggleComparison(false);
    }
    const targetOpt = rawOptions[idx] || rawOptions[0];
    updateQuoteData({
      optionsViewMode: 'single',
      activeOptionIndex: idx,
      products: targetOpt?.products ? targetOpt.products.map(p => ({ ...p })) : undefined,
      activeProductIndex: typeof targetOpt?.activeProductIndex === 'number' ? targetOpt.activeProductIndex : 0,
      quotation_line_items: targetOpt?.quotation_line_items || null,
      custom_amount_override: targetOpt?.custom_amount_override || false,
      custom_rounded_total: targetOpt?.custom_rounded_total || undefined,
      rounded_total: targetOpt?.rounded_total || 0,
      grand_total: targetOpt?.grand_total || 0
    });
  };

  const handleStartRename = (idx, currentTitle, e) => {
    e.stopPropagation();
    setEditingIndex(idx);
    setEditTitle(currentTitle || `Option ${idx + 1}`);
  };

  const handleSaveRename = (idx, e) => {
    if (e) e.stopPropagation();
    const title = editTitle.trim();
    if (title) {
      if (quoteData.revision_option_id) {
        if (!readOnly && idx === activeIndex && revisionIndexes.includes(idx)) updateQuoteData({ optionTitle: title });
      } else {
        updateQuoteData({ options: rawOptions.map((option, index) => index === idx ? { ...option, title } : option) });
      }
    }
    setEditingIndex(null);
  };

  const handleCancelRename = (e) => {
    if (e) e.stopPropagation();
    setEditingIndex(null);
  };

  const handleOpenAddModal = () => {
    const nextNum = rawOptions.length + 1;
    setNewOptionTitle(`Option ${nextNum}`);
    setSourceOptionIndex(activeIndex);
    setCopyMode('all');
    setIsAddModalOpen(true);
  };

  const persistNewOption = async (newOption, updatedOptions, insertAfterIndex, targetIndex, extraFields = {}) => {
    if ((isApproved || Boolean(quoteData.revision_option_id)) && quoteData.quote_id) {
      if (addingOption) return;
      try {
        setAddingOption(true);
        const { data: saved } = await axios.post(`/api/quotes/${encodeURIComponent(quoteData.quote_id)}/options`, {
          option: newOption,
          insertAfterIndex,
          row_revision: quoteData.row_revision
        });
        if (typeof onWorkflowUpdate === 'function') {
          onWorkflowUpdate(saved);
        } else {
          updateQuoteData(saved);
        }
        setIsAddModalOpen(false);
        if (isComparisonActive && typeof onToggleComparison === 'function') {
          onToggleComparison(false);
        }
        scrollToTab(targetIndex);
      } catch (err) {
        await alert({
          title: 'Unable to Add Option',
          message: err.response?.data?.error || err.message || 'Failed to add option.',
          type: 'danger'
        });
      } finally {
        setAddingOption(false);
      }
      return;
    }

    updateQuoteData({
      options: updatedOptions,
      activeOptionIndex: targetIndex,
      products: newOption.products ? newOption.products.map(p => ({ ...p })) : undefined,
      activeProductIndex: 0,
      quotation_line_items: null,
      ...extraFields
    });
    setIsAddModalOpen(false);
    if (isComparisonActive && typeof onToggleComparison === 'function') {
      onToggleComparison(false);
    }
    scrollToTab(targetIndex);
  };

  const handleCreateOptionFromModal = async () => {
    const nextIndex = rawOptions.length + 1;
    const finalTitle = newOptionTitle.trim() || `Option ${nextIndex}`;

    let sourceOpt = rawOptions[sourceOptionIndex] || rawOptions[0];
    if (sourceOptionIndex === activeIndex) {
      sourceOpt = {
        ...sourceOpt,
        products: Array.isArray(quoteData.products) && quoteData.products.length > 0 ? quoteData.products : sourceOpt.products,
        rounded_total: quoteData.rounded_total || sourceOpt.rounded_total,
        grand_total: quoteData.grand_total || sourceOpt.grand_total
      };
    }

    const newOption = cloneOptionWithSpecs(
      sourceOpt,
      nextIndex,
      finalTitle,
      copyMode,
      quoteData.designer_name || '',
      quoteData.estimator_name || ''
    );

    const updatedOptions = rawOptions.map((opt, oIdx) => {
      if (oIdx === activeIndex) {
        return {
          ...opt,
          products: quoteData.products || opt.products,
          activeProductIndex: typeof quoteData.activeProductIndex === 'number' ? quoteData.activeProductIndex : (opt.activeProductIndex || 0),
          rounded_total: quoteData.rounded_total || opt.rounded_total,
          grand_total: quoteData.grand_total || opt.grand_total
        };
      }
      return opt;
    });

    updatedOptions.push(newOption);

    const isBlank = copyMode === 'blank';
    await persistNewOption(newOption, updatedOptions, null, rawOptions.length, {
      custom_amount_override: false,
      custom_rounded_total: undefined,
      rounded_total: isBlank ? 0 : (newOption.rounded_total || 0),
      grand_total: isBlank ? 0 : (newOption.grand_total || 0)
    });
  };

  const handleQuickDuplicate = async (idx, e) => {
    e.stopPropagation();
    let sourceOpt = rawOptions[idx];
    if (!sourceOpt) return;

    if (idx === activeIndex) {
      sourceOpt = {
        ...sourceOpt,
        products: Array.isArray(quoteData.products) && quoteData.products.length > 0 ? quoteData.products : sourceOpt.products,
        rounded_total: quoteData.rounded_total || sourceOpt.rounded_total,
        grand_total: quoteData.grand_total || sourceOpt.grand_total
      };
    }

    const nextIndex = rawOptions.length + 1;
    const nextTitle = `${sourceOpt.title || `Option ${idx + 1}`} (Copy)`;

    const newOption = cloneOptionWithSpecs(
      sourceOpt,
      nextIndex,
      nextTitle,
      'all',
      quoteData.designer_name || '',
      quoteData.estimator_name || ''
    );

    const updated = rawOptions.map((opt, oIdx) => {
      if (oIdx === activeIndex) {
        return {
          ...opt,
          products: quoteData.products || opt.products,
          activeProductIndex: typeof quoteData.activeProductIndex === 'number' ? quoteData.activeProductIndex : (opt.activeProductIndex || 0),
          rounded_total: quoteData.rounded_total || opt.rounded_total,
          grand_total: quoteData.grand_total || opt.grand_total
        };
      }
      return opt;
    });

    updated.splice(idx + 1, 0, newOption);
    await persistNewOption(newOption, updated, idx, idx + 1);
  };

  const handleConfirmDelete = async () => {
    if (deletingOption || deleteCandidateIndex === null || deleteCandidateIndex < 0) return;
    if (!canDeleteOption(rawOptions[deleteCandidateIndex])) {
      setDeleteCandidateId(null);
      return;
    }

    if (scopedRevision) {
      setDeletingOption(true);
      try {
        const rowRevision = saveBeforeApproval ? await saveBeforeApproval() : quoteData.row_revision;
        const { data } = await axios.delete(`/api/quotes/${encodeURIComponent(quoteData.quote_id)}/options/${encodeURIComponent(deleteCandidateId)}`, {
          data: { row_revision: rowRevision }
        });
        onWorkflowUpdate(data);
        setDeleteCandidateId(null);
      } catch (error) {
        await alert({ title: 'Unable to delete option', message: error.response?.data?.error || error.message, type: 'danger' });
      } finally {
        setDeletingOption(false);
      }
      return;
    }

    const updated = rawOptions.filter((_, i) => i !== deleteCandidateIndex);
    let newActiveIdx = activeIndex;
    if (deleteCandidateIndex === activeIndex) {
      newActiveIdx = Math.max(0, deleteCandidateIndex - 1);
    } else if (deleteCandidateIndex < activeIndex) {
      newActiveIdx = activeIndex - 1;
    }

    const targetOpt = updated[newActiveIdx] || updated[0];

    updateQuoteData({
      options: updated,
      activeOptionIndex: newActiveIdx,
      products: targetOpt?.products ? targetOpt.products.map(p => ({ ...p })) : undefined,
      activeProductIndex: typeof targetOpt?.activeProductIndex === 'number' ? targetOpt.activeProductIndex : 0,
      quotation_line_items: targetOpt?.quotation_line_items || null
    });

    setDeleteCandidateId(null);
  };

  // Dismiss modals on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (isAddModalOpen) setIsAddModalOpen(false);
        if (deleteCandidateId !== null && !deletingOption) setDeleteCandidateId(null);
      }
    };
    if (isAddModalOpen || deleteCandidateIndex !== null) {
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
  }, [isAddModalOpen, deleteCandidateId, deletingOption]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-3 sm:p-3.5 shadow-sm mb-3 text-slate-800 dark:text-slate-100 transition-colors">
      {/* Header bar: Option title, counter, and actions */}
      <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-100 dark:border-slate-800/80 gap-2 sm:gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 shadow-2xs">
            <Layers className="w-3.5 h-3.5" />
          </div>
          <span className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
            Quotation Options
          </span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25">
            {rawOptions.length} {rawOptions.length === 1 ? 'Option' : 'Options'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          {editRequestAction}
          {showComparisonToggle && (
            <button
              type="button"
              onClick={() => onToggleComparison && onToggleComparison(!isComparisonActive)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border cursor-pointer ${
                isComparisonActive
                  ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-sm font-black'
                  : 'bg-white hover:bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-amber-300 border-slate-200 dark:border-amber-500/30 hover:border-amber-400 shadow-2xs'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Compare All Options Side-by-Side</span>
              <span className="sm:hidden">Compare</span>
            </button>
          )}

          {canAddOption && (
            <button
              type="button"
              disabled={addingOption}
              onClick={handleOpenAddModal}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30 hover:border-amber-500/50 transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer active:scale-95"
              title="Add a new quotation option with spec-copying"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Option</span>
            </button>
          )}
        </div>
      </div>

      {revisionIndexes.length > 0 && (
        <p role="status" className="mb-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
          {revisionIndexes.length === 1
            ? `Revision requested for Option ${revisionIndexes[0] + 1}. Other options are read-only.`
            : `Editing granted for Options ${revisionIndexes.map(idx => idx + 1).join(', ')}.`}
          {quoteData.approval_status === 'rejected' && quoteData.approval_notes && (
            <span className="block mt-1 font-normal">{quoteData.approval_notes}</span>
          )}
        </p>
      )}

      {/* Option Tabs Scroll Container */}
      <div
        ref={tabsContainerRef}
        className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin scrollbar-thumb-amber-300 dark:scrollbar-thumb-amber-800 scrollbar-track-transparent"
      >
        {rawOptions.map((opt, idx) => {
          const isActive = idx === activeIndex && !isComparisonActive;
          const canRename = canManageOptions || (!readOnly && isActive && revisionIndexes.includes(idx));
          const isEditing = canRename && editingIndex === idx;
          const optTotal = parseFloat(opt.rounded_total) || 0;
          const prodCount = Array.isArray(opt.products) ? opt.products.length : 1;

          return (
            <div
              key={opt.id || idx}
              data-option-tab="true"
              onClick={() => handleSelectTab(idx)}
              className={`group flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer select-none transition-all border shrink-0 ${
                isActive
                  ? 'bg-amber-500/10 dark:bg-amber-500/15 border-2 border-amber-500/80 text-slate-900 dark:text-white shadow-xs ring-1 ring-amber-500/20'
                  : 'bg-white hover:bg-slate-50 dark:bg-slate-950/60 dark:hover:bg-white/[0.04] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.15] shadow-2xs'
              }`}
            >
              {/* Option Index Badge */}
              <span className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-black shrink-0 ${
                isActive ? 'bg-amber-500 text-slate-950 shadow-xs' : 'bg-slate-100 dark:bg-white/[0.08] text-slate-600 dark:text-slate-400'
              }`}>
                {idx + 1}
              </span>

              {/* Title & Editable Input */}
              {isEditing ? (
                <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                  <input
                    type="text"
                    value={editTitle}
                    onChange={e => setEditTitle(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') handleSaveRename(idx, e);
                      if (e.key === 'Escape') handleCancelRename(e);
                    }}
                    autoFocus
                    className="px-2 py-0.5 rounded bg-white dark:bg-slate-950 text-slate-900 dark:text-white border border-amber-500 text-xs w-36 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={e => handleSaveRename(idx, e)}
                    className="p-1 rounded bg-amber-500 hover:bg-amber-500 text-white"
                  >
                    <Check className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelRename}
                    className="p-1 rounded bg-slate-300 dark:bg-slate-700 hover:bg-slate-400 text-slate-700 dark:text-white"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <div className="flex flex-col">
                  <div className="flex items-center gap-1.5">
                    <span
                      onDoubleClick={e => canRename && handleStartRename(idx, opt.title, e)}
                      className="font-bold tracking-tight text-xs max-w-[170px] truncate text-slate-900 dark:text-white"
                      title={opt.title || `Option ${idx + 1}`}
                    >
                      {opt.title || `Option ${idx + 1}`}
                    </span>
                    {canRename && (
                      <button
                        type="button"
                        onClick={e => handleStartRename(idx, opt.title, e)}
                        className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        title="Rename Option"
                      >
                        <Edit2 className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] mt-0.5">
                    {revisionIndexes.length > 0 && (
                      <span className="font-semibold text-amber-700 dark:text-amber-300">
                        {revisionIndexes.includes(idx) ? 'Revision' : 'Read-only'}
                      </span>
                    )}
                    <span className={isActive ? 'text-slate-700 dark:text-slate-300 font-medium' : 'text-slate-500 dark:text-slate-400 font-medium'}>
                      {prodCount} {prodCount === 1 ? 'Product' : 'Products'}
                    </span>
                    <span className="text-slate-400">•</span>
                    <span className={`font-mono font-bold ${isActive ? 'text-amber-600 dark:text-amber-400 font-extrabold' : 'text-slate-600 dark:text-slate-400'}`}>
                      ₹{optTotal > 0 ? optTotal.toLocaleString('en-IN') : '0'}
                    </span>
                  </div>
                </div>
              )}

              {/* Action Buttons: Duplicate & Delete */}
              {(canAddOption || canDeleteOption(opt)) && !isEditing && (
                <div className={`flex items-center gap-1 pl-1 ml-1 border-l opacity-60 group-hover:opacity-100 transition-opacity ${
                  isActive ? 'border-amber-500/30 dark:border-amber-400/30' : 'border-slate-200 dark:border-white/[0.08]'
                }`}>
                  {canAddOption && <button
                    type="button"
                    disabled={addingOption}
                    onClick={e => handleQuickDuplicate(idx, e)}
                    className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-white/[0.1] text-slate-500 dark:text-slate-400 transition-colors"
                    title="Quick Duplicate (Copy all specs & materials)"
                  >
                    <Copy className="w-3 h-3" />
                  </button>}

                  {canDeleteOption(opt) && (
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        setDeleteCandidateId(String(opt.id));
                      }}
                      className="p-1 rounded-md hover:bg-rose-100 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 transition-colors"
                      title="Delete Option"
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

      {/* MODAL: ADD OPTION WITH SPEC COPYING (PORTALED TO BODY TO PREVENT PARENT OVERFLOW TRAPPING) */}
      {canAddOption && isAddModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[999999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsAddModalOpen(false);
          }}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 w-full max-w-lg shadow-2xl text-slate-800 dark:text-slate-100 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-500/20 border border-amber-200 dark:border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Add New Quotation Option</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Create variation or alternative proposal for the client</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="py-4 space-y-4 text-xs">
              {/* Option Title Input */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1 uppercase tracking-wider">
                  Option Name / Title
                </label>
                <input
                  type="text"
                  autoFocus
                  value={newOptionTitle}
                  onChange={e => setNewOptionTitle(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleCreateOptionFromModal();
                    }
                  }}
                  placeholder="e.g., Option 2 - SS Titanium Gold Finish"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-amber-500"
                />
              </div>

              {/* Spec Copying Mode Selector */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-2 uppercase tracking-wider">
                  Option Creation Mode
                </label>

                <div className="space-y-2">
                  {/* Mode 1: Full Copy (RECOMMENDED) */}
                  <label
                    onClick={() => setCopyMode('all')}
                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                      copyMode === 'all'
                        ? 'bg-amber-50/70 dark:bg-amber-950/60 border-amber-500 dark:border-amber-500 ring-1 ring-amber-400 dark:ring-amber-500/50'
                        : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name="copyMode"
                      checked={copyMode === 'all'}
                      onChange={() => setCopyMode('all')}
                      className="mt-0.5 text-amber-600 focus:ring-amber-500"
                    />
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 dark:text-white text-xs">
                          Duplicate All Specs, Materials & Rates
                        </span>
                        <span className="px-1.5 py-0.2 rounded text-[10px] font-extrabold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 border border-amber-300 dark:border-amber-500/30">
                          Recommended
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                        Clones all products, specs, materials, quantities, frame items, and rates. 
                        Best when you only need to change 1 or 2 materials (e.g. swap SS 304 for Acrylic, or tweak thickness/rates).
                      </p>
                    </div>
                  </label>

                  {/* Mode 2: Blank Option */}
                  <label
                    onClick={() => setCopyMode('blank')}
                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                      copyMode === 'blank'
                        ? 'bg-amber-50/70 dark:bg-amber-950/60 border-amber-500 dark:border-amber-500 ring-1 ring-amber-400 dark:ring-amber-500/50'
                        : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name="copyMode"
                      checked={copyMode === 'blank'}
                      onChange={() => setCopyMode('blank')}
                      className="mt-0.5 text-amber-600 focus:ring-amber-500"
                    />
                    <div className="flex-1">
                      <span className="font-bold text-slate-900 dark:text-white text-xs">
                        Blank New Option
                      </span>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                        Starts fresh with an empty product canvas and zero materials.
                      </p>
                    </div>
                  </label>
                </div>
              </div>

              {/* Source Option Selector (Visible only when duplicating) */}
              {copyMode === 'all' && (
                <div className="pt-1">
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1 uppercase tracking-wider">
                    Source Option to Copy From
                  </label>
                  <select
                    value={sourceOptionIndex}
                    onChange={e => setSourceOptionIndex(parseInt(e.target.value, 10))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-amber-500"
                  >
                    {rawOptions.map((opt, oIdx) => (
                      <option key={opt.id || oIdx} value={oIdx}>
                        {opt.title || `Option ${oIdx + 1}`} (₹{(parseFloat(opt.rounded_total) || 0).toLocaleString('en-IN')}) - {Array.isArray(opt.products) ? opt.products.length : 1} product(s)
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateOptionFromModal}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white transition-all shadow-md shadow-amber-600/30 flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Create Option</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* CONFIRM DELETE MODAL (PORTALED TO BODY) */}
      {deleteCandidateIndex !== null && deleteCandidateIndex >= 0 && canDeleteOption(rawOptions[deleteCandidateIndex]) && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[999999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deletingOption) setDeleteCandidateId(null);
          }}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-800/60 rounded-2xl p-6 w-full max-w-sm shadow-2xl text-slate-800 dark:text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Trash2 className="w-4 h-4 text-rose-500" />
              Delete Quotation Option?
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
              Are you sure you want to delete <strong className="text-slate-900 dark:text-white">{rawOptions[deleteCandidateIndex]?.title || `Option ${deleteCandidateIndex + 1}`}</strong>? All products and calculations inside this option will be removed.
            </p>
            <div className="flex items-center justify-end gap-2 mt-5">
              <button
                type="button"
                disabled={deletingOption}
                onClick={() => setDeleteCandidateId(null)}
                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300"
              >
                Keep Option
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deletingOption}
                className="px-4 py-1.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white shadow-md shadow-rose-600/30"
              >
                Delete Option
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
