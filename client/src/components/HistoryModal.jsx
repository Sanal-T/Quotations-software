import React, { useState, useEffect } from 'react';
import { X, Search, FileText, Trash2, ExternalLink, Copy, History, Calendar, User, Building } from 'lucide-react';
import axios from 'axios';
import { getStatusStyle } from '../utils/statusUtils';
import { useDialog } from '../context/DialogContext';

export default function HistoryModal({ isOpen, onClose, onLoadQuote, onCloneQuote }) {
  const { confirm, alert } = useDialog();
  const [quotes, setQuotes] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  const fetchQuotes = async () => {
    try {
      setLoading(true);
      const res = await axios.get('/api/quotes');
      setQuotes(res.data || []);
    } catch (err) {
      console.error('Fetch quotes history error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchQuotes();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const filteredQuotes = quotes.filter(q =>
    (q.quote_id || '').toLowerCase().includes(search.toLowerCase()) ||
    (q.client_name || '').toLowerCase().includes(search.toLowerCase()) ||
    (q.project_name || '').toLowerCase().includes(search.toLowerCase())
  );

  const handleDelete = async (id, quoteId) => {
    const isConfirmed = await confirm({
      title: `Delete Quote #${quoteId}?`,
      message: `Are you sure you want to permanently delete quotation #${quoteId}?`,
      confirmText: 'Yes, Delete',
      cancelText: 'Cancel',
      type: 'danger',
      icon: 'trash'
    });
    if (!isConfirmed) return;
    try {
      await axios.delete(`/api/quotes/${id}`);
      fetchQuotes();
    } catch (err) {
      console.error('Delete quote error:', err);
      await alert({
        title: 'Error Deleting Quotation',
        message: err.response?.status < 500 && err.response?.data?.error || 'Failed to delete quotation from database.',
        type: 'danger'
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl w-full max-w-4xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden transition-colors">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Quotation Estimate History & Database</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Search past estimates, reload for editing, or clone to new project</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search Bar */}
        <div className="p-4 bg-slate-100 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Quote ID (e.g. QT-2026-08-001), Client Name, or Project Title..."
              className="w-full pl-10 pr-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs focus:border-amber-500 outline-none"
            />
          </div>
        </div>

        {/* History List */}
        <div className="overflow-y-auto flex-1 p-6 space-y-3">
          {loading ? (
            <div className="p-8 text-center text-slate-500 text-xs">
              Loading saved quotation records...
            </div>
          ) : filteredQuotes.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-xs">
              No saved quotations found matching your search.
            </div>
          ) : (
            filteredQuotes.map((q) => (
              <div
                key={q.id}
                className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70 hover:border-amber-500/50 p-4 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 transition group"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-amber-700 dark:text-amber-300 text-sm">{q.quote_id}</span>
                    {(() => {
                      const style = getStatusStyle(q.status);
                      return (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase inline-flex items-center gap-1.5 ${style.badge}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                          {style.label}
                        </span>
                      );
                    })()}
                    {q.status && (q.status.includes('FO') || q.status.includes('Front Office') || q.status.includes('Coordinator')) && (
                      q.approval_status === 'approved' ? (
                        <span className="text-[9px] font-black px-1.5 py-0.5 rounded uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                          Approved
                        </span>
                      ) : (
                        <span className="text-[9px] font-black px-1.5 py-0.5 rounded uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                          Pending Approval
                        </span>
                      )
                    )}
                  </div>

                  <h3 className="font-bold text-slate-900 dark:text-white text-sm">{q.project_name}</h3>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400 pt-0.5">
                    <span className="flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-slate-400" />
                      {q.client_name}
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      {q.quote_date}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end border-t sm:border-t-0 border-slate-200 dark:border-slate-700/60 pt-3 sm:pt-0">
                  <div className="text-right pr-2">
                    <span className="text-[10px] text-slate-400 uppercase block">Grand Total</span>
                    <span className="text-base font-black font-mono text-amber-600 dark:text-amber-400">
                      ₹{(q.grand_total || 0).toLocaleString()}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => onLoadQuote(q.quote_id)}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition flex items-center gap-1"
                      title="Load this quote into workspace"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Load</span>
                    </button>

                    <button
                      onClick={() => onCloneQuote(q.quote_id)}
                      className="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 text-xs font-bold transition flex items-center gap-1"
                      title="Duplicate into fresh quote"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Clone</span>
                    </button>

                    <button
                      onClick={() => handleDelete(q.id, q.quote_id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition"
                      title="Delete quote"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold"
          >
            Close History
          </button>
        </div>
      </div>
    </div>
  );
}
