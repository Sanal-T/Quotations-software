import React, { useState, useEffect, useMemo } from 'react';
import {
  FolderArchive,
  Search,
  Trash2,
  Edit3,
  Copy,
  Plus,
  RefreshCw,
  FileText,
  Calendar,
  MapPin,
  Building2,
  DollarSign,
  Layers,
  ArrowRight,
  Lock,
  Unlock,
  History,
  Check
} from 'lucide-react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { PRESET_CATEGORIES, getCategoryInfo } from '../utils/presetUtils';
import { canUnlockQuote, canLockQuote } from '../utils/authUtils';
import { formatIndianDate } from '../utils/dateUtils';
import { getStatusStyle } from '../utils/statusUtils';
import { useDialog } from '../context/DialogContext';

export default function SavedQuotesPage({
  currentUser,
  onLoadQuote,
  onDuplicateQuote,
  onNewQuote,
  onLockQuote,
  onUnlockQuote,
  onOpenHistory,
  onUpdateUndoState = null,
  canUndo = false,
  canRedo = false,
  undo,
  redo,
  undoCount = 0,
  redoCount = 0,
  onOpenUndoHistory = null
}) {
  const navigate = useNavigate();
  const { confirm, alert } = useDialog();
  const [savedQuotes, setSavedQuotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [deleteSuccessMsg, setDeleteSuccessMsg] = useState('');
  const [undoPast, setUndoPast] = useState([]);
  const [undoFuture, setUndoFuture] = useState([]);

  const handleUndoDelete = async () => {
    if (undoPast.length === 0) return;
    const action = undoPast[undoPast.length - 1];
    try {
      await axios.post('/api/quotes/restore', { quote: action.quote });
      setUndoPast(prev => prev.slice(0, -1));
      setUndoFuture(prev => [action, ...prev]);
      await fetchSavedQuotes(true);
      setDeleteSuccessMsg(`Quotation "${action.quote.quote_id || action.quote.id}" restored.`);
      setTimeout(() => setDeleteSuccessMsg(''), 4000);
    } catch (err) {
      console.error('Undo delete saved quote error:', err);
      await alert({
        title: 'Error Restoring Quotation',
        message: 'Failed to restore the deleted quotation.',
        type: 'danger'
      });
    }
  };

  const handleRedoDelete = async () => {
    if (undoFuture.length === 0) return;
    const action = undoFuture[0];
    try {
      await axios.delete(`/api/saved-quotes/${action.quote.id || action.quote.quote_id}`);
      setUndoFuture(prev => prev.slice(1));
      setUndoPast(prev => [...prev, action]);
      await fetchSavedQuotes(true);
    } catch (err) {
      console.error('Redo delete saved quote error:', err);
      await alert({
        title: 'Error Deleting Quotation',
        message: 'Failed to re-delete quotation.',
        type: 'danger'
      });
    }
  };

  useEffect(() => {
    if (onUpdateUndoState) {
      onUpdateUndoState({
        canUndo: undoPast.length > 0,
        canRedo: undoFuture.length > 0,
        undo: handleUndoDelete,
        redo: handleRedoDelete,
        undoCount: undoPast.length,
        redoCount: undoFuture.length
      });
    }
  }, [undoPast, undoFuture]);

  // Fetch saved quotations from backend API (with silent background live refresh)
  const fetchSavedQuotes = async (isSilent = false) => {
    try {
      if (!isSilent) setLoading(true);
      const res = await axios.get('/api/saved-quotes');
      const fresh = (res.data || []).filter(quote => quote.saved_to_vault).sort((a, b) => {
        const numA = parseInt(String(a.quote_id || '').replace(/[^0-9]/g, ''), 10) || 0;
        const numB = parseInt(String(b.quote_id || '').replace(/[^0-9]/g, ''), 10) || 0;
        if (numB !== numA) return numB - numA;
        return (b.id || 0) - (a.id || 0);
      });
      setSavedQuotes(prev => {
        const prevSign = prev.map(q => `${q.id || q.quote_id}_${q.status}_${q.updated_at || ''}`).join('|');
        const freshSign = fresh.map(q => `${q.id || q.quote_id}_${q.status}_${q.updated_at || ''}`).join('|');
        return prevSign === freshSign ? prev : fresh;
      });
    } catch (err) {
      if (!isSilent) console.error('Failed to load saved quotations:', err);
    } finally {
      if (!isSilent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchSavedQuotes(false);

    // Silent background live sync every 2.5 seconds
    const interval = setInterval(() => {
      fetchSavedQuotes(true);
    }, 2500);

    const handleFocus = () => fetchSavedQuotes(true);
    window.addEventListener('focus', handleFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  // Filter options
  const categoryOptions = useMemo(() => [
    { id: 'ALL', label: 'ALL' },
    ...PRESET_CATEGORIES
  ], []);

  // Filtered saved quotes
  const filteredQuotes = useMemo(() => {
    return savedQuotes.filter(q => {
      const catInfo = getCategoryInfo(q.category);
      const matchCat = selectedCategory === 'ALL' || catInfo.fullLabel === selectedCategory || catInfo.label === selectedCategory || catInfo.code === selectedCategory;
      const qText = `${q.quote_number || ''} ${q.category_ref_no || ''} ${q.client_name || ''} ${q.project_name || ''} ${q.place || ''}`.toLowerCase();
      const matchSearch = !searchQuery.trim() || qText.includes(searchQuery.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [savedQuotes, selectedCategory, searchQuery]);

  // Statistics Summary
  const stats = useMemo(() => {
    const totalCount = savedQuotes.length;
    const totalValuation = savedQuotes.reduce((acc, q) => acc + (parseFloat(q.grand_total ?? q.rounded_total) || 0), 0);
    const bsCount = savedQuotes.filter(q => getCategoryInfo(q.category).code === 'BS').length;
    const isCount = savedQuotes.filter(q => getCategoryInfo(q.category).code === 'IS').length;
    const esCount = savedQuotes.filter(q => getCategoryInfo(q.category).code === 'ES').length;
    const awCount = savedQuotes.filter(q => getCategoryInfo(q.category).code === 'AW').length;

    return { totalCount, totalValuation, bsCount, isCount, esCount, awCount };
  }, [savedQuotes]);

  // Handle Load Quote
  const handleLoad = (quoteRecord) => {
    if (onLoadQuote) {
      onLoadQuote(quoteRecord);
    } else {
      navigate('/quote/step2');
    }
  };

  // Handle Duplicate Quote
  const handleDuplicate = async (quoteRecord) => {
    const qNo = quoteRecord.quote_number || quoteRecord.quote_id || quoteRecord.id;
    const clientName = quoteRecord.client_name || 'this client';
    const isConfirmed = await confirm({
      title: `Duplicate Quotation #${qNo} (${clientName})?`,
      message: 'This will create a brand new separate estimate in the vault.',
      tip: 'If you only need to add another signage item or option for this client, please open this estimate and click "+ Add Product" inside it instead.',
      confirmText: 'Duplicate Estimate',
      cancelText: 'Cancel',
      type: 'primary',
      icon: 'copy'
    });
    if (!isConfirmed) return;

    if (onDuplicateQuote) {
      onDuplicateQuote(quoteRecord);
    }
  };

  // Handle Delete Quote
  const handleDelete = async (id, quoteNo) => {
    const isConfirmed = await confirm({
      title: `Delete Quotation "${quoteNo}"?`,
      message: 'Are you sure you want to delete this quotation? This action cannot be undone.',
      confirmText: 'Yes, Delete',
      cancelText: 'Cancel',
      type: 'danger',
      icon: 'trash'
    });
    if (!isConfirmed) return;

    try {
      const res = await axios.delete(`/api/saved-quotes/${id}`);
      if (res.data?.deletedQuote) {
        setUndoPast(prev => [...prev, { type: 'delete', quote: res.data.deletedQuote }]);
        setUndoFuture([]);
      }
      setSavedQuotes(prev => prev.filter(q => q.id !== id));
      setDeleteSuccessMsg(`Quotation "${quoteNo}" removed from vault.`);
      setTimeout(() => setDeleteSuccessMsg(''), 4000);
    } catch (err) {
      console.error('Failed to delete quotation:', err);
      await alert({
        title: 'Error Deleting Record',
        message: 'Failed to delete quotation record from database.',
        type: 'danger'
      });
    }
  };

  return (
    <div className="w-full space-y-6">
      
      {/* 1. TOP HEADER & METRICS SUMMARY */}
      <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-6 shadow-sm transition-colors">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-700">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-amber-500/10 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 rounded-xl">
              <FolderArchive className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 dark:text-white uppercase tracking-wide flex items-center gap-2">
                Quotations & Estimates Archive Vault
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Structured repository of past estimates separated by Signage (BS), Interior (IS), and Exterior (ES).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={fetchSavedQuotes}
              title="Refresh Vault"
              className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-600 transition"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              onClick={() => {
                if (onNewQuote) onNewQuote();
                navigate('/quote/step1');
              }}
              className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs rounded-xl shadow-md shadow-amber-500/25 transition transform hover:scale-[1.02] active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Fresh Estimate</span>
            </button>
          </div>
        </div>

        {/* Success Alert */}
        {deleteSuccessMsg && (
          <div className="mt-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-xs font-semibold animate-fadeIn">
            {deleteSuccessMsg}
          </div>
        )}

        {/* METRICS METERS */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 pt-6">
          <div className="bg-slate-50 dark:bg-slate-900/60 p-4 rounded-xl border border-slate-200 dark:border-slate-700/80">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1">Total Vault Quotations</span>
            <span className="text-2xl font-black font-mono text-slate-900 dark:text-white">{stats.totalCount}</span>
          </div>

          <div className="bg-slate-50 dark:bg-slate-900/60 p-4 rounded-xl border border-slate-200 dark:border-slate-700/80">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 block mb-1">Signage (BS) Estimates</span>
            <span className="text-2xl font-black font-mono text-amber-600 dark:text-amber-400">{stats.bsCount}</span>
          </div>

          <div className="bg-slate-50 dark:bg-slate-900/60 p-4 rounded-xl border border-slate-200 dark:border-slate-700/80">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 block mb-1">Interior (IS) Estimates</span>
            <span className="text-2xl font-black font-mono text-amber-600 dark:text-amber-400">{stats.isCount}</span>
          </div>

          <div className="bg-slate-50 dark:bg-slate-900/60 p-4 rounded-xl border border-slate-200 dark:border-slate-700/80">
            <span className="text-[11px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400 block mb-1">Exterior (ES) Estimates</span>
            <span className="text-2xl font-black font-mono text-sky-600 dark:text-sky-400">{stats.esCount}</span>
          </div>

          <div className="bg-slate-50 dark:bg-slate-900/60 p-4 rounded-xl border border-slate-200 dark:border-slate-700/80 col-span-2 sm:col-span-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 block mb-1">ACP Work Estimates</span>
            <span className="text-2xl font-black font-mono text-amber-600 dark:text-amber-400">{stats.awCount}</span>
          </div>
        </div>
      </div>

      {/* 2. SEARCH & CATEGORY FILTER CONTROL BAR */}
      <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
        
        {/* Search Input */}
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by client, project, quote #, or place..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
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

      {/* 3. SAVED QUOTATIONS CATALOG GRID */}
      {loading ? (
        <div className="p-12 text-center text-slate-500 dark:text-slate-400 font-semibold text-xs">
          Loading saved estimates vault...
        </div>
      ) : filteredQuotes.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
          <p className="font-bold text-sm">No saved quotations found in this category.</p>
          <p className="text-xs mt-1">Try adjusting your search query or save an estimate from Step 2 / Step 3.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredQuotes.map((q) => {
            const catInfo = getCategoryInfo(q.category);
            const dateStr = q.updated_at ? formatIndianDate(q.updated_at) : (q.created_at ? formatIndianDate(q.created_at) : 'Recent');

            return (
              <div
                key={q.id}
                className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 shadow-sm hover:shadow-md hover:border-amber-500/50 transition-all flex flex-col justify-between group"
              >
                <div className="space-y-4">
                  {/* Top Header: Quote No, Ref No & Category */}
                  <div className="flex items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-700/80 pb-3">
                    <div>
                      <span className="text-[10px] font-bold font-mono uppercase tracking-wider text-slate-400 block">QUOTE ID & REF</span>
                      <div className="flex items-center gap-2 mt-0.5">
                        <h3 className="font-mono font-extrabold text-sm text-slate-900 dark:text-white group-hover:text-amber-500 transition-colors">
                          #{q.quote_number || `Q-${q.id}`}
                        </h3>
                        {q.category_ref_no && (
                          <span className="px-2 py-0.5 text-xs font-black font-mono bg-slate-900 text-amber-400 dark:bg-slate-950 rounded-md border border-amber-500/30">
                            {q.category_ref_no}
                          </span>
                        )}
                        {q.status && (() => {
                          const style = getStatusStyle(q.status);
                          return (
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-[9.5px] font-extrabold uppercase rounded-md shadow-2xs ${style.badge}`}>
                              <span className={`w-1 h-1 rounded-full ${style.dot}`} />
                              {style.label}
                            </span>
                          );
                        })()}
                        {q.status && (q.status.includes('FO') || q.status.includes('Front Office') || q.status.includes('Coordinator')) && (
                          q.approval_status === 'approved' ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-black uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300 rounded border border-amber-500/30 shadow-2xs">
                              <Check className="w-2.5 h-2.5 text-amber-600" />
                              Approved
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-black uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300 rounded border border-amber-500/30 shadow-2xs">
                              <Lock className="w-2.5 h-2.5 text-amber-500" />
                              Pending Approval
                            </span>
                          )
                        )}
                        {q.is_locked ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-black bg-amber-500/15 text-amber-700 dark:text-amber-300 rounded-md border border-amber-500/30 shadow-xs">
                            <Lock className="w-3 h-3 text-amber-500" />
                            LOCKED
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <span className="px-2.5 py-1 text-[10px] font-extrabold bg-amber-500/10 text-amber-700 dark:text-amber-300 rounded-lg border border-amber-500/20 shrink-0">
                      {catInfo.fullLabel}
                    </span>
                  </div>

                  {/* Client & Project Specs */}
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200 font-bold">
                      <Building2 className="w-4 h-4 text-amber-500 shrink-0" />
                      <span className="truncate">{q.client_name || 'Client Unspecified'}</span>
                    </div>

                    {q.project_name && (
                      <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-medium">
                        <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{q.project_name}</span>
                      </div>
                    )}

                    {q.place && (
                      <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{q.place}</span>
                      </div>
                    )}

                    <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono pt-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{dateStr}</span>
                    </div>
                  </div>

                  {/* Valuation Box */}
                  <div className="bg-slate-50 dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">Quoted Total:</span>
                    <span className="text-base font-black font-mono text-amber-600 dark:text-amber-400">
                      ₹{(q.grand_total ?? q.rounded_total ?? 0).toLocaleString()}
                    </span>
                  </div>
                </div>

                {/* Bottom Actions */}
                <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-700/80 flex items-center justify-between gap-2">
                  <button
                    onClick={() => handleLoad(q)}
                    className="flex-1 px-3 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-sm transition flex items-center justify-center gap-1.5"
                    title={q.is_locked ? "Load and view locked estimate" : "Load estimate back into Cost Manager workspace"}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{q.is_locked ? 'View Estimate' : 'Load & Edit'}</span>
                  </button>

                  {/* Lock / Unlock button */}
                  {q.is_locked ? (
                    canUnlockQuote(currentUser, q) && (
                      <button
                        onClick={async () => {
                          if (onUnlockQuote) {
                            await onUnlockQuote(q.quote_number || q.id);
                            fetchSavedQuotes();
                          }
                        }}
                        className="p-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl transition shadow-sm"
                        title="Unlock Quotation"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                      </button>
                    )
                  ) : (
                    canLockQuote(currentUser) && (
                      <button
                        onClick={async () => {
                          const isConfirmed = await confirm({
                            title: `Lock Quotation "${q.quote_number || q.id}"?`,
                            message: 'Once locked, no one can make accidental or unauthorized edits until it is unlocked by authorized management.',
                            confirmText: 'Lock Quotation',
                            cancelText: 'Cancel',
                            type: 'warning',
                            icon: 'lock'
                          });
                          if (isConfirmed) {
                            if (onLockQuote) {
                              await onLockQuote(q.quote_number || q.id);
                              fetchSavedQuotes();
                            }
                          }
                        }}
                        className="p-2 bg-slate-100 dark:bg-slate-700 hover:bg-amber-100 dark:hover:bg-amber-950/40 text-slate-600 dark:text-slate-300 hover:text-amber-600 rounded-xl transition cursor-pointer"
                        title="Lock Quotation"
                      >
                        <Lock className="w-3.5 h-3.5" />
                      </button>
                    )
                  )}

                  {/* History button */}
                  {onOpenHistory && (
                    <button
                      onClick={() => onOpenHistory(q.quote_number || q.id)}
                      className="p-2 bg-slate-100 dark:bg-slate-700 hover:bg-amber-100 dark:hover:bg-amber-950/40 text-slate-700 dark:text-slate-200 hover:text-amber-600 rounded-xl transition"
                      title="View team collaborators and edit history"
                    >
                      <History className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button
                    onClick={() => handleDuplicate(q)}
                    className="p-2 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-xl transition"
                    title="Duplicate as New Quote"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>

                  <button
                    disabled={Boolean(q.is_locked)}
                    onClick={() => !q.is_locked && handleDelete(q.id, q.quote_number || `#Q-${q.id}`)}
                    className={`p-2 rounded-xl transition ${
                      q.is_locked
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-300 dark:text-slate-600 cursor-not-allowed'
                        : 'bg-slate-100 dark:bg-slate-700 hover:bg-rose-500/20 text-slate-400 hover:text-rose-500'
                    }`}
                    title={q.is_locked ? "Cannot delete locked quotation. Unlock it first." : "Delete Quote Record"}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
