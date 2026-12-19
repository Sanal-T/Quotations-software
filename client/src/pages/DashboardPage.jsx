import { useQuoteList } from '../utils/useQuoteList';
import ReviewUnreadBadge from '../components/ReviewUnreadBadge';
import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  PlusCircle,
  FolderOpen,
  Copy,
  Trash2,
  Search,
  Filter,
  FileCheck,
  Building2,
  UserCheck,
  Calendar,
  Layers,
  Database,
  ArrowRight,
  TrendingUp,
  Clock,
  Sparkles,
  Lock,
  Unlock
} from 'lucide-react';
import axios from 'axios';
import { getStatusStyle, formatStatusLabel, STANDARD_QUOTE_STATUSES } from '../utils/statusUtils';
import { useDialog } from '../context/DialogContext';

export default function DashboardPage({
  currentUser,
  onLoadQuote,
  onCloneQuote,
  onNewQuote,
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
  const { quotes: allQuotes, loading, refresh: fetchQuotes, unreadReviewCounts } = useQuoteList('quotes');
  const [period, setPeriod] = useState('all');
  const currentMonth = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' }).slice(0, 7);
  const quotes = useMemo(() => {
    if (period === 'all') return allQuotes;
    return allQuotes.filter(quote => quote.quote_date?.startsWith(currentMonth + '-'));
  }, [allQuotes, period, currentMonth]);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [undoPast, setUndoPast] = useState([]);
  const [undoFuture, setUndoFuture] = useState([]);

  const handleUndoDelete = async () => {
    if (undoPast.length === 0) return;
    const action = undoPast[undoPast.length - 1];
    try {
      await axios.post('/api/quotes/restore', { quote: action.quote });
      setUndoPast(prev => prev.slice(0, -1));
      setUndoFuture(prev => [action, ...prev]);
      await fetchQuotes(true);
    } catch (err) {
      console.error('Undo delete quote error:', err);
      await alert({
        title: 'Error Restoring Quotation',
        message: 'Failed to restore the deleted quotation. Please try again.',
        type: 'danger'
      });
    }
  };

  const handleRedoDelete = async () => {
    if (undoFuture.length === 0) return;
    const action = undoFuture[0];
    try {
      await axios.delete(`/api/quotes/${action.quote.id || action.quote.quote_id}`);
      setUndoFuture(prev => prev.slice(1));
      setUndoPast(prev => [...prev, action]);
      await fetchQuotes(true);
    } catch (err) {
      console.error('Redo delete quote error:', err);
      await alert({
        title: 'Error Deleting Quotation',
        message: err.response?.status < 500 && err.response?.data?.error || 'Failed to re-delete quotation. Please try again.',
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



  const handleDeleteQuote = async (id) => {
    try {
      const res = await axios.delete(`/api/quotes/${id}`);
      if (res.data?.deletedQuote) {
        setUndoPast(prev => [...prev, { type: 'delete', quote: res.data.deletedQuote }]);
        setUndoFuture([]);
      }
      setDeleteConfirmId(null);
      fetchQuotes();
    } catch (err) {
      console.error('Delete quote error:', err);
      await alert({
        title: 'Error Deleting Quotation',
        message: err.response?.status < 500 && err.response?.data?.error || 'Failed to delete quotation from database. Please try again.',
        type: 'danger'
      });
    }
  };

  const isDesigner = currentUser?.department === 'Designers';

  const handleCreateNew = async () => {
    await onNewQuote();
    const targetStep = isDesigner ? '/quote/step1' : '/quote/step2';
    navigate(targetStep);
  };

  const handleOpenQuote = async (quoteId, customStep = null, quoteStatus = null) => {
    if (await onLoadQuote(quoteId) === false) return;
    if (customStep) {
      navigate(customStep);
    } else {
      let targetStep = isDesigner ? '/quote/step1' : '/quote/step2';
      if (!isDesigner && quoteStatus && (quoteStatus.includes('FO') || quoteStatus.includes('Coordinator') || quoteStatus.includes('Front Office'))) {
        targetStep = `/quote/step3?id=${quoteId}`;
      }
      navigate(targetStep);
    }
  };

  const handleClone = async (quoteId) => {
    const isConfirmed = await confirm({
      title: `Duplicate Quotation #${quoteId}?`,
      message: 'This will create a brand new separate estimate in the system.',
      tip: 'If you only need to add another signage item or option for this client, please open the estimate and click "+ Add Product" inside it instead.',
      confirmText: 'Duplicate Estimate',
      cancelText: 'Cancel',
      type: 'primary',
      icon: 'copy'
    });
    if (!isConfirmed) return;
    await onCloneQuote(quoteId);
    navigate('/quote/step1');
  };

  const statusOptions = useMemo(() => {
    const list = [...STANDARD_QUOTE_STATUSES];
    allQuotes.forEach((q) => {
      const canonical = formatStatusLabel(q.status);
      if (canonical && !list.some(existing => existing.toLowerCase() === canonical.toLowerCase())) {
        list.push(canonical);
      }
    });
    return list;
  }, [allQuotes]);

  const statusCounts = useMemo(() => {
    const counts = { ALL: quotes.length };
    quotes.forEach((q) => {
      const canonical = formatStatusLabel(q.status);
      counts[canonical] = (counts[canonical] || 0) + 1;
    });
    return counts;
  }, [quotes]);

  const filteredQuotes = useMemo(() => {
    return quotes.filter((q) => {
      const canonical = formatStatusLabel(q.status);
      const matchesSearch =
        (q.quote_id || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (q.client_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (q.project_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (q.place || '').toLowerCase().includes(searchTerm.toLowerCase());

      const matchesStatus =
        statusFilter === 'ALL' ||
        canonical.toLowerCase() === statusFilter.toLowerCase() ||
        (q.status || '').toLowerCase() === statusFilter.toLowerCase();

      return matchesSearch && matchesStatus;
    });
  }, [quotes, searchTerm, statusFilter]);

  const totalEstimateValue = quotes.reduce((acc, q) => acc + (parseFloat(q.grand_total ?? q.rounded_total) || 0), 0);

  return (
    <div className="space-y-8 animate-fadeIn w-full pt-6">
      {/* 1. WELCOME BANNER & METRICS */}
      <div className="bg-gradient-to-r from-amber-500/[0.06] via-white to-orange-500/[0.04] dark:from-amber-500/[0.1] dark:via-slate-900 dark:to-orange-500/[0.05] text-slate-900 dark:text-white rounded-3xl p-6 lg:p-8 border border-amber-500/25 dark:border-amber-500/30 shadow-[0_4px_24px_-4px_rgba(0,0,0,0.06)] dark:shadow-[0_8px_32px_-4px_rgba(0,0,0,0.7)] flex flex-col md:flex-row md:items-center justify-between gap-6 relative overflow-hidden transition-all">
        <div className="space-y-2.5 z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-400 text-xs font-bold shadow-xs">
            <UserCheck className="w-3.5 h-3.5" />
            <span>Logged in as: {currentUser?.name} ({currentUser?.designation})</span>
          </div>
          <h1 className="text-2xl lg:text-3xl font-black tracking-tight text-slate-900 dark:text-white">
            Quotation & Estimation History Hub
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xl font-medium">
            Manage official BOQ estimates for Signage, Interior, and Exterior projects. Create, edit, clone, and export multi-image BOQ documents.
          </p>
        </div>

        {/* Quick Action Button Group */}
        <div className="flex flex-wrap items-center gap-3 z-10">
          <button
            onClick={handleCreateNew}
            className="flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-xs font-black shadow-md shadow-amber-500/25 transition transform hover:scale-[1.02] active:scale-95 cursor-pointer"
          >
            <PlusCircle className="w-5 h-5" />
            <span>Create New Estimate</span>
          </button>

          <button
            onClick={() => navigate('/materials')}
            className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700/80 text-slate-800 dark:text-slate-200 text-xs font-bold border border-slate-200 dark:border-slate-700 shadow-xs transition hover:scale-[1.01] active:scale-95 cursor-pointer"
          >
            <Database className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>Materials Catalog</span>
          </button>
        </div>
      </div>

      {/* 2. DASHBOARD METRICS SUMMARY */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card-elevated p-5 sm:p-6 flex items-center justify-between">
          <div>
            <span className="text-[11px] uppercase font-bold tracking-wider text-slate-400 dark:text-slate-500 block">Total Estimates</span>
            <span className="text-2xl font-black font-mono text-slate-900 dark:text-white mt-1 block">{quotes.length}</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shadow-xs">
            <Layers className="w-6 h-6 stroke-[2.2]" />
          </div>
        </div>

        <div className="card-elevated bg-gradient-to-br from-amber-500/[0.08] via-white to-orange-500/[0.04] dark:from-amber-500/15 dark:via-slate-900 dark:to-orange-500/[0.05] border-amber-500/30 p-5 sm:p-6 flex items-center justify-between">
          <div>
            <span className="text-[11px] uppercase font-bold tracking-wider text-amber-700 dark:text-amber-400 block">Combined Total Portfolio</span>
            <span className="text-2xl font-black font-mono text-amber-600 dark:text-amber-400 mt-1 block">
              ₹{totalEstimateValue.toLocaleString()}
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-slate-950 font-black flex items-center justify-center shadow-md shadow-amber-500/25">
            <TrendingUp className="w-6 h-6 stroke-[2.4]" />
          </div>
        </div>

        <div className="card-elevated p-5 sm:p-6 flex items-center justify-between">
          <div>
            <span className="text-[11px] uppercase font-bold tracking-wider text-slate-400 dark:text-slate-500 block">Active Department</span>
            <span className="text-lg font-black text-amber-700 dark:text-amber-300 mt-1 block">
              {currentUser?.department || 'Designers'}
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shadow-xs">
            <FileCheck className="w-6 h-6 stroke-[2.2]" />
          </div>
        </div>
      </div>

      {/* 3. RECENT ESTIMATES DATABASE TABLE */}
      <div className="card-elevated p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Saved Project Estimates</h2>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                <span>Live Sync Active</span>
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Search and manage client BOQ records stored in the SQLite database.</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Search Input */}
            <div className="relative min-w-[220px]">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search Client, QT ID, Place..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white outline-none focus:border-amber-500"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            </div>

            <select
              aria-label="Quotation date"
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 outline-none focus:border-amber-500 cursor-pointer shadow-xs"
            >
              <option value="all">All Time</option>
              <option value="month">This Month</option>
            </select>

            {/* Status Filter */}
            <div className="relative">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 outline-none focus:border-amber-500 cursor-pointer shadow-xs"
              >
                <option value="ALL">All Statuses ({statusCounts.ALL || 0})</option>
                {statusOptions.map((st) => (
                  <option key={st} value={st}>
                    {st} ({statusCounts[st] || 0})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-950/80 text-slate-700 dark:text-slate-300 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800">
                <th className="p-3">QUOTE ID</th>
                <th className="p-3">CLIENT & LOCATION</th>
                <th className="p-3">PROJECT TITLE</th>
                <th className="p-3">DATE & DESIGNER</th>
                <th className="p-3 text-right">ROUNDED TOTAL (₹)</th>
                <th className="p-3 text-center">STATUS</th>
                <th className="p-3 text-center">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-800 dark:text-slate-200 font-medium">
              {loading ? (
                <tr>
                  <td colSpan="7" className="p-8 text-center text-slate-400">Loading estimates...</td>
                </tr>
              ) : filteredQuotes.length === 0 ? (
                <tr>
                  <td colSpan="7" className="p-8 text-center text-slate-400">No matching estimates found.</td>
                </tr>
              ) : (
                filteredQuotes.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                    <td className="p-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono font-bold text-amber-600 dark:text-amber-400">{q.quote_id}</span>
                        <ReviewUnreadBadge count={unreadReviewCounts.get(String(q.quote_id))} quoteId={q.quote_id}
                          onClick={() => handleOpenQuote(q.quote_id, `/quote/step${isDesigner ? 1 : q.approval_status === 'rejected' || currentUser?.department === 'Cost Managers' ? 2 : 3}?id=${encodeURIComponent(q.quote_id)}&review=1`)} />
                        {q.is_locked ? (
                          <span
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30"
                            title={`Locked by ${q.locked_by || 'System Head'}`}
                          >
                            <Lock className="w-2.5 h-2.5" />
                            Locked
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="p-3">
                      <span className="font-bold block text-slate-900 dark:text-white">{q.client_name}</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">{q.place || 'N/A'}</span>
                    </td>
                    <td className="p-3 max-w-[200px] truncate">{q.project_name}</td>
                    <td className="p-3">
                      <span className="block font-mono text-[11px]">{q.quote_date}</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">{q.designer_name || 'N/A'}</span>
                    </td>
                    <td className="p-3 text-right font-mono font-extrabold text-sm text-slate-900 dark:text-white">
                      ₹{(q.grand_total ?? q.rounded_total ?? 0).toLocaleString()}
                    </td>
                    <td className="p-3 text-center">
                      <div className="flex flex-col items-center gap-1">
                        {(() => {
                          const style = getStatusStyle(q.status);
                          return (
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] uppercase font-bold tracking-wider whitespace-nowrap shadow-2xs transition ${style.badge}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                              {style.label}
                            </span>
                          );
                        })()}
                        {q.edit_request && (
                          <button type="button" onClick={() => handleOpenQuote(q.quote_id, '/quote/step3')}
                            className="rounded border border-amber-500/30 bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-900">
                            Edit request pending
                          </button>
                        )}
                        {q.revision_option_id && q.approval_status === 'rejected' && (
                          <button type="button" onClick={() => handleOpenQuote(q.quote_id, `/quote/step${isDesigner ? 1 : 2}?id=${encodeURIComponent(q.quote_id)}&review=1`)}
                            className="rounded border border-amber-500/30 bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-900">Revision required</button>
                        )}
                        {q.status && (q.status.includes('FO') || q.status.includes('Front Office') || q.status.includes('Coordinator')) && (
                          q.approval_status === 'approved' ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.2 text-[8.5px] font-black uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300 rounded border border-amber-500/30">
                              Approved
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.2 text-[8.5px] font-black uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300 rounded border border-amber-500/30">
                              Pending Approval
                            </span>
                          )
                        )}
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          onClick={() => handleOpenQuote(q.quote_id, null, q.status)}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-[11px] transition shadow-sm"
                          title="Open BOQ Estimate"
                        >
                          View BOQ
                        </button>
                        <button
                          onClick={() => handleOpenQuote(q.quote_id, '/quote/step1')}
                          className="px-2 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 text-[11px] font-semibold"
                          title="Edit Quote Inputs"
                        >
                          {q.is_locked ? 'View' : 'Edit'}
                        </button>
                        <button
                          onClick={() => handleClone(q.quote_id)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-slate-100 dark:hover:bg-slate-700"
                          title="Clone Estimate"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {deleteConfirmId === q.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleDeleteQuote(q.id)}
                              className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-bold"
                            >
                              Confirm
                            </button>
                            <button
                              onClick={() => setDeleteConfirmId(null)}
                              className="px-1.5 py-1 rounded bg-slate-300 dark:bg-slate-700 text-[10px]"
                            >
                              X
                            </button>
                          </div>
                        ) : (
                          <button
                            disabled={Boolean(q.is_locked)}
                            onClick={() => !q.is_locked && setDeleteConfirmId(q.id)}
                            className={`p-1.5 rounded-lg transition ${
                              q.is_locked
                                ? 'text-slate-300 dark:text-slate-600 cursor-not-allowed'
                                : 'text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-700'
                            }`}
                            title={q.is_locked ? "Cannot delete locked quotation. Unlock it first." : "Delete Estimate"}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
