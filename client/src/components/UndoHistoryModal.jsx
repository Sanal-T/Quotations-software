import React from 'react';
import { createPortal } from 'react-dom';
import { X, History, Undo2, Redo2, Clock, CheckCircle2, RotateCcw, ArrowDown, ArrowUp, Sparkles, Trash2 } from 'lucide-react';

export default function UndoHistoryModal({
  isOpen = false,
  onClose,
  past = [],
  future = [],
  currentQuoteData = null,
  onUndo,
  onRedo,
  onJumpToState,
  onClearHistory
}) {
  if (!isOpen) return null;

  const totalSteps = past.length + 1 + future.length;
  const currentStepNum = past.length + 1;

  const modalContent = (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200 select-none">
      <div
        className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[88vh] text-slate-900 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400">
              <History className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black tracking-tight text-slate-900 dark:text-white">
                  Undo & Action History
                </h3>
                <span className="px-2 py-0.5 rounded-full text-xs font-black bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-700/60">
                  {past.length} Changes
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Current position: Step {currentStepNum} of {totalSteps}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-200/60 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toolbar: Step Undo, Redo, and Clear */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-2.5 bg-slate-100/60 dark:bg-slate-950/40 border-b border-slate-100 dark:border-slate-800 gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onUndo}
              disabled={past.length === 0}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition shadow-xs ${
                past.length > 0
                  ? 'bg-amber-600 hover:bg-amber-500 text-white cursor-pointer active:scale-95'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed opacity-50'
              }`}
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Step Undo</span>
            </button>

            <button
              type="button"
              onClick={onRedo}
              disabled={future.length === 0}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition shadow-xs ${
                future.length > 0
                  ? 'bg-amber-600 hover:bg-amber-500 text-white cursor-pointer active:scale-95'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed opacity-50'
              }`}
            >
              <Redo2 className="w-3.5 h-3.5" />
              <span>Step Redo</span>
            </button>
          </div>

          {past.length > 0 && onClearHistory && (
            <button
              type="button"
              onClick={onClearHistory}
              className="flex items-center gap-1.5 px-2.5 py-1 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition"
              title="Clear undo/redo history"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Reset History</span>
            </button>
          )}
        </div>

        {/* Timeline Stack Container */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5">
          {/* FUTURE ACTIONS (REDO STACK) */}
          {future.length > 0 && (
            <div className="space-y-1.5 mb-4">
              <div className="flex items-center gap-2 px-1 text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                <ArrowUp className="w-3 h-3" />
                <span>Future Steps ({future.length} available to Redo)</span>
              </div>
              <div className="space-y-1 pl-2 border-l-2 border-amber-300 dark:border-amber-700/60">
                {future.map((item, fIdx) => {
                  const desc = item.description || (item.snapshot?.client_name ? `State for ${item.snapshot.client_name}` : `Future Step ${fIdx + 1}`);
                  const time = item.timestamp || '';
                  return (
                    <div
                      key={`future-${fIdx}`}
                      onClick={() => onJumpToState && onJumpToState(fIdx, 'future')}
                      className="group flex items-center justify-between p-2.5 rounded-xl bg-amber-50/50 hover:bg-amber-100/60 dark:bg-amber-950/20 dark:hover:bg-amber-950/40 border border-amber-200/60 dark:border-amber-900/40 transition cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-6 h-6 rounded-lg bg-amber-200 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 font-mono text-xs font-black flex items-center justify-center shrink-0">
                          +{fIdx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                            {desc}
                          </p>
                          {time && (
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                              <Clock className="w-2.5 h-2.5" />
                              <span>{time}</span>
                            </p>
                          )}
                        </div>
                      </div>

                      <span className="opacity-0 group-hover:opacity-100 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500 text-slate-950 transition shrink-0 ml-2">
                        Redo to this
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ACTIVE CURRENT STATE */}
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-500 dark:border-amber-400 shadow-xs flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-6 h-6 rounded-lg bg-amber-600 text-white font-mono text-xs font-black flex items-center justify-center shrink-0">
                {currentStepNum}
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-black text-amber-900 dark:text-amber-200">
                    Current Active State
                  </span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                </div>
                <p className="text-[11px] text-amber-700 dark:text-amber-300 truncate mt-0.5 font-medium">
                  {currentQuoteData?.client_name ? `Client: ${currentQuoteData.client_name}` : 'Quotation in progress'}
                  {currentQuoteData?.rounded_total ? ` • ₹${Number(currentQuoteData.rounded_total).toLocaleString()}` : ''}
                </p>
              </div>
            </div>

            <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-600 text-white shrink-0">
              Active Now
            </span>
          </div>

          {/* PAST ACTIONS (UNDO STACK) */}
          {past.length > 0 ? (
            <div className="space-y-1.5 mt-3">
              <div className="flex items-center gap-2 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <ArrowDown className="w-3 h-3" />
                <span>Past History ({past.length} steps to revert)</span>
              </div>
              <div className="space-y-1 pl-2 border-l-2 border-amber-300 dark:border-amber-700/60">
                {[...past].reverse().map((item, revIdx) => {
                  const actualIdx = past.length - 1 - revIdx;
                  const stepNum = actualIdx + 1;
                  const desc = item.description || (item.snapshot?.client_name ? `State for ${item.snapshot.client_name}` : `Edit Step ${stepNum}`);
                  const time = item.timestamp || '';
                  return (
                    <div
                      key={`past-${actualIdx}`}
                      onClick={() => onJumpToState && onJumpToState(actualIdx, 'past')}
                      className="group flex items-center justify-between p-2.5 rounded-xl bg-slate-50 hover:bg-amber-50 dark:bg-slate-800/50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 hover:border-amber-400 transition cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-6 h-6 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 group-hover:bg-amber-600 group-hover:text-white font-mono text-xs font-black flex items-center justify-center shrink-0 transition-colors">
                          {stepNum}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                            {desc}
                          </p>
                          {time && (
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                              <Clock className="w-2.5 h-2.5" />
                              <span>{time}</span>
                            </p>
                          )}
                        </div>
                      </div>

                      <span className="opacity-0 group-hover:opacity-100 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-600 text-white transition shrink-0 ml-2">
                        Revert to here
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="py-6 text-center text-xs text-slate-400 dark:text-slate-500">
              No previous changes recorded in this session. Edits will appear here automatically.
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 sm:p-4 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline">Shortcuts:</span>
            <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono text-[11px] font-bold text-slate-700 dark:text-slate-300">
              Ctrl + Z
            </kbd>
            <span className="text-[10px]">Undo</span>
            <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono text-[11px] font-bold text-slate-700 dark:text-slate-300">
              Ctrl + Y
            </kbd>
            <span className="text-[10px]">Redo</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white font-bold text-xs transition"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
