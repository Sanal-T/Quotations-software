import React, { useState, useEffect, useMemo } from 'react';
import {
  History,
  X,
  Clock,
  User,
  Users,
  CheckCircle2,
  Lock,
  Unlock,
  Edit3,
  PlusCircle,
  ArrowRight,
  ChevronDown,
  Shield,
  Filter,
  RefreshCw,
  Calendar,
  AlertCircle
} from 'lucide-react';
import axios from 'axios';
import { formatIndianDateTime } from '../utils/dateUtils';
import QuotationVersions, { QuotationEventVersion } from './QuotationVersions';

export default function QuotationHistoryModal({
  isOpen,
  onClose,
  quoteId
}) {
  const [loading, setLoading] = useState(true);
  const [historyData, setHistoryData] = useState({ logs: [], collaborators: [], total_revisions: 0 });
  const [activeFilter, setActiveFilter] = useState('ALL'); // 'ALL' | 'EDITED' | 'STATUS_CHANGE' | 'LOCK'
  const [openEventId, setOpenEventId] = useState(null);

  const fetchHistory = async () => {
    if (!quoteId) return;
    try {
      setLoading(true);
      const res = await axios.get(`/api/quotes/${quoteId}/history`);
      if (res.data) {
        setHistoryData({
          logs: res.data.logs || [],
          collaborators: res.data.collaborators || [],
          total_revisions: res.data.total_revisions || 0
        });
      }
    } catch (err) {
      console.error('Error fetching quotation audit history:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setOpenEventId(null);
    if (isOpen && quoteId) {
      fetchHistory();
    }
  }, [isOpen, quoteId]);

  const filteredLogs = useMemo(() => {
    if (!historyData.logs) return [];
    if (activeFilter === 'ALL') return historyData.logs;
    if (activeFilter === 'LOCK') {
      return historyData.logs.filter(l => l.action_type === 'LOCKED' || l.action_type === 'UNLOCKED');
    }
    return historyData.logs.filter(l => l.action_type === activeFilter);
  }, [historyData.logs, activeFilter]);

  if (!isOpen) return null;

  const getActionBadge = (type) => {
    switch (type) {
      case 'CREATED':
        return {
          icon: PlusCircle,
          label: 'Created',
          color: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
        };
      case 'LOCKED':
        return {
          icon: Lock,
          label: 'Locked',
          color: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
        };
      case 'UNLOCKED':
        return {
          icon: Unlock,
          label: 'Unlocked',
          color: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
        };
      case 'STATUS_CHANGE':
        return {
          icon: ArrowRight,
          label: 'Status Change',
          color: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
        };
      case 'SAVED':
      case 'UNFILED':
        return {
          icon: History,
          label: type === 'SAVED' ? 'Saved to Vault' : 'Removed from Saved Quotes',
          color: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30'
        };
      case 'EDITED':
      default:
        return {
          icon: Edit3,
          label: 'Edited',
          color: 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30'
        };
    }
  };

  const formatTimestamp = (dateStr) => {
    return formatIndianDateTime(dateStr);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 w-full max-w-3xl max-h-[90vh] rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
        
        {/* MODAL TOP HEADER */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-950/50">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20 shadow-xs">
              <History className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white uppercase tracking-wide">
                  Quotation #{quoteId} — Activity & Audit Trail
                </h2>
                <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-full">
                  {historyData.total_revisions} event{historyData.total_revisions === 1 ? '' : 's'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Internal log tracking all edits, authors, roles, and timestamps. (Not printed on quotation)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={fetchHistory}
              title="Refresh Audit Trail"
              className="p-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 shadow-xs transition cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-rose-500/15 text-slate-500 hover:text-rose-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 shadow-xs transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* MODAL BODY (SCROLLABLE) */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          
          {/* SECTION 1: TEAM MEMBERS WHO WORKED ON THIS QUOTATION */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Users className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Team Collaborators ({historyData.collaborators.length})
              </h3>
            </div>

            {loading && historyData.collaborators.length === 0 ? (
              <div className="p-4 bg-slate-50 dark:bg-slate-950/40 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs text-slate-400 text-center animate-pulse">
                Loading team members...
              </div>
            ) : historyData.collaborators.length === 0 ? (
              <div className="p-4 bg-slate-50 dark:bg-slate-950/40 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs text-slate-400 text-center">
                No activity logs recorded yet. Edits will appear here automatically.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {historyData.collaborators.map((c, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-white dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs flex items-center gap-3"
                  >
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-slate-950 font-black text-sm flex items-center justify-center shrink-0 shadow-md shadow-amber-500/20">
                      {c.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <h4 className="font-extrabold text-xs text-slate-900 dark:text-white truncate">
                          {c.name}
                        </h4>
                        <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 shrink-0">
                          {c.edit_count} edit{c.edit_count === 1 ? '' : 's'}
                        </span>
                      </div>
                      <p className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold truncate mt-0.5">
                        {c.designation && c.designation !== 'Staff' ? c.designation : 'Team Member'}
                      </p>
                      {c.department && c.department !== 'General' && (
                        <span className="text-[10px] text-slate-400 block truncate">
                          {c.department}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* SECTION 2: CHRONOLOGICAL ACTIVITY TIMELINE */}
          <div className="space-y-3">
            <QuotationVersions key={quoteId} quoteId={quoteId} />
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-500" />
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Revision & Activity Timeline
                </h3>
              </div>

              {/* Action Filter Pills */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px]">
                {[
                  { id: 'ALL', label: 'All' },
                  { id: 'EDITED', label: 'Edits' },
                  { id: 'STATUS_CHANGE', label: 'Workflow' },
                  { id: 'LOCK', label: 'Locks' }
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-lg font-bold transition cursor-pointer ${
                      activeFilter === tab.id
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {loading && historyData.logs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading activity timeline...</div>
            ) : filteredLogs.length === 0 ? (
              <div className="p-8 text-center bg-slate-50 dark:bg-slate-950/40 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs text-slate-400">
                No logs found matching filter "{activeFilter}".
              </div>
            ) : (
              <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800">
                {filteredLogs.map((log) => {
                  const badge = getActionBadge(log.action_type);
                  const Icon = badge.icon;
                  const expanded = openEventId === log.id;
                  const panelId = `quotation-history-event-${log.id}`;

                  return (
                    <div key={log.id} className="relative group">
                      {/* Timeline Node Dot */}
                      <div className="absolute -left-6 top-1 w-5 h-5 rounded-full bg-white dark:bg-slate-900 border-2 border-amber-500 flex items-center justify-center shadow-xs">
                        <div className="w-2 h-2 rounded-full bg-amber-500" />
                      </div>

                      {/* Event Card */}
                      <div className="bg-white dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs hover:shadow-md transition">
                        <button type="button" aria-expanded={expanded} aria-controls={panelId}
                          onClick={() => setOpenEventId(expanded ? null : log.id)}
                          className="block w-full rounded-2xl p-4 text-left cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/40">
                          <span className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 mb-1.5">
                            <span className="flex items-center gap-2 flex-wrap">
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black border uppercase tracking-wider ${badge.color}`}>
                                <Icon className="w-3 h-3" />
                                {badge.label}
                              </span>
                              <span className="font-extrabold text-xs text-slate-900 dark:text-white">
                                {log.user_name || 'Staff'}
                              </span>
                              {log.user_designation && (
                                <span className="text-[11px] text-slate-400">
                                  ({log.user_designation})
                                </span>
                              )}
                            </span>

                            <span className="flex items-center gap-1.5 text-[11px] text-slate-500 font-mono">
                              <Calendar className="w-3 h-3" />
                              <span>{formatTimestamp(log.created_at)}</span>
                            </span>
                          </span>

                          <span className="flex items-start justify-between gap-3 text-xs text-slate-700 dark:text-slate-300 font-medium leading-relaxed">
                            <span>{log.action_summary}</span>
                            <ChevronDown aria-hidden="true" className={`w-4 h-4 shrink-0 ${expanded ? 'rotate-180' : ''}`} />
                          </span>
                        </button>
                        <div id={panelId} hidden={!expanded}>
                          {expanded && <div className="border-t border-slate-200 dark:border-slate-700 p-4 text-xs">
                            <QuotationEventVersion key={`${quoteId}/${log.id}`} quoteId={quoteId} eventId={log.id} />
                          </div>}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* MODAL FOOTER */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
            <Shield className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>Audit trail is tamper-resistant and recorded automatically on every save or workflow change.</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 font-bold rounded-xl transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
