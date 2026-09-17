import React, { useState, useEffect } from 'react';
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

export default function DashboardPage({ currentUser, onLoadQuote, onCloneQuote, onNewQuote }) {
  const navigate = useNavigate();
  const [quotes, setQuotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);

  const fetchQuotes = async () => {
    try {
      setLoading(true);
      const res = await axios.get('/api/quotes');
      setQuotes(res.data || []);
    } catch (err) {
      console.error('Fetch quotes error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQuotes();
  }, []);

  const handleDeleteQuote = async (id) => {
    try {
      await axios.delete(`/api/quotes/${id}`);
      setDeleteConfirmId(null);
      fetchQuotes();
    } catch (err) {
      console.error('Delete quote error:', err);
      alert('Failed to delete quotation.');
    }
  };

  const isDesigner = currentUser?.department === 'Designers';

  const handleCreateNew = async () => {
    await onNewQuote();
    const targetStep = isDesigner ? '/quote/step1' : '/quote/step2';
    navigate(targetStep);
  };

  const handleOpenQuote = async (quoteId, customStep = null) => {
    await onLoadQuote(quoteId);
    if (customStep) {
      navigate(customStep);
    } else {
      const targetStep = isDesigner ? '/quote/step1' : '/quote/step2';
      navigate(targetStep);
    }
  };

  const handleClone = async (quoteId) => {
    await onCloneQuote(quoteId);
    navigate('/quote/step1');
  };

  const filteredQuotes = quotes.filter(q => {
    const matchesSearch =
      (q.quote_id || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (q.client_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (q.project_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (q.place || '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus = statusFilter === 'ALL' || q.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const totalEstimateValue = quotes.reduce((acc, q) => acc + (parseFloat(q.rounded_total || q.grand_total) || 0), 0);

  return (
    <div className="space-y-8 animate-fadeIn w-full pt-6">
      {/* 1. WELCOME BANNER & METRICS (PURE LIGHT MODE COMPATIBLE) */}
      <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white rounded-3xl p-6 lg:p-8 border border-slate-200/90 dark:border-slate-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6 relative overflow-hidden">
        <div className="space-y-2 z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/10 border border-teal-500/20 text-teal-700 dark:text-teal-400 text-xs font-bold">
            <UserCheck className="w-3.5 h-3.5" />
            <span>Logged in as: {currentUser?.name} ({currentUser?.designation})</span>
          </div>
          <h1 className="text-2xl lg:text-3xl font-black tracking-tight text-slate-900 dark:text-white">
            Quotation & Estimation History Hub
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xl">
            Manage official BOQ estimates for Signage, Interior, and Exterior projects. Create, edit, clone, and export multi-image BOQ documents.
          </p>
        </div>

        {/* Quick Action Button Group */}
        <div className="flex flex-wrap items-center gap-3 z-10">
          <button
            onClick={handleCreateNew}
            className="flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white text-xs font-black shadow-md shadow-teal-600/20 transition transform hover:scale-[1.02] active:scale-95"
          >
            <PlusCircle className="w-5 h-5" />
            <span>Create New Estimate</span>
          </button>

          <button
            onClick={() => navigate('/materials')}
            className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold border border-slate-200 dark:border-slate-700 transition"
          >
            <Database className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>Materials Catalog</span>
          </button>
        </div>
      </div>

      {/* 2. DASHBOARD METRICS SUMMARY */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs uppercase font-semibold text-slate-500 dark:text-slate-400 block">Total Estimates</span>
            <span className="text-2xl font-black font-mono text-slate-900 dark:text-white mt-1 block">{quotes.length}</span>
          </div>
          <div className="p-3 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
            <Layers className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs uppercase font-semibold text-slate-500 dark:text-slate-400 block">Combined Total Portfolio</span>
            <span className="text-2xl font-black font-mono text-amber-600 dark:text-amber-400 mt-1 block">
              ₹{totalEstimateValue.toLocaleString()}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <TrendingUp className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs uppercase font-semibold text-slate-500 dark:text-slate-400 block">Active Department</span>
            <span className="text-lg font-bold text-sky-600 dark:text-sky-400 mt-1 block">
              {currentUser?.department || 'Designers'}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
            <FileCheck className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* 3. RECENT ESTIMATES DATABASE TABLE */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200/90 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Saved Project Estimates</h2>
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
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white outline-none focus:border-teal-500"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            </div>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 outline-none cursor-pointer"
            >
              <option value="ALL">All Statuses</option>
              <option value="Draft">Draft</option>
              <option value="Approved">Approved</option>
            </select>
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
                        <span className="font-mono font-bold text-teal-600 dark:text-teal-400">{q.quote_id}</span>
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
                      ₹{(q.rounded_total || Math.round(q.grand_total || 0)).toLocaleString()}
                    </td>
                    <td className="p-3 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] uppercase font-bold ${
                        q.status === 'Approved'
                          ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                          : 'bg-amber-500/10 text-amber-600 border border-amber-500/20'
                      }`}>
                        {q.status || 'Draft'}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          onClick={() => handleOpenQuote(q.quote_id)}
                          className="px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-bold text-[11px] transition shadow-sm"
                          title="Open Manager View"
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
                          className="p-1.5 rounded-lg text-slate-500 hover:text-teal-600 hover:bg-slate-100 dark:hover:bg-slate-700"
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
