import React from 'react';
import { RotateCcw, RotateCw, History } from 'lucide-react';

export default function UndoRedoButtons({
  canUndo = false,
  canRedo = false,
  undo,
  redo,
  undoCount = 0,
  redoCount = 0,
  className = '',
  onOpenHistory = null,
  onOpenUndoHistory = null
}) {
  const handleHistoryClick = () => {
    if (onOpenHistory) {
      onOpenHistory();
    } else if (onOpenUndoHistory) {
      onOpenUndoHistory();
    }
  };

  const hasHistory = typeof onOpenHistory === 'function' || typeof onOpenUndoHistory === 'function';

  return (
    <div
      className={`flex items-center space-x-0.5 p-0.5 sm:p-1 rounded-xl border bg-slate-100 dark:bg-slate-800/80 border-slate-200/90 dark:border-slate-700/80 shadow-2xs transition-all shrink-0 ${className}`}
      title="History actions (Ctrl+Z to Undo, Ctrl+Y to Redo)"
    >
      {/* Undo Button */}
      <button
        type="button"
        onClick={undo}
        disabled={!canUndo}
        className={`p-1.5 rounded-lg text-xs font-bold transition flex items-center justify-center ${
          canUndo
            ? 'text-amber-600 dark:text-amber-400 hover:bg-amber-500/15 active:scale-95 cursor-pointer'
            : 'text-slate-400 dark:text-slate-600 opacity-40 cursor-not-allowed'
        }`}
        title={canUndo ? `Undo last change (Ctrl+Z)${undoCount ? ` • ${undoCount} change${undoCount > 1 ? 's' : ''} available` : ''}` : "Undo (No changes to undo)"}
      >
        <RotateCcw className="w-3.5 h-3.5 shrink-0" />
      </button>

      <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-700 shrink-0" />

      {/* Redo Button */}
      <button
        type="button"
        onClick={redo}
        disabled={!canRedo}
        className={`p-1.5 rounded-lg text-xs font-bold transition flex items-center justify-center ${
          canRedo
            ? 'text-orange-600 dark:text-orange-400 hover:bg-orange-500/15 active:scale-95 cursor-pointer'
            : 'text-slate-400 dark:text-slate-600 opacity-40 cursor-not-allowed'
        }`}
        title={canRedo ? `Redo change (Ctrl+Y / Ctrl+Shift+Z)${redoCount ? ` • ${redoCount} available` : ''}` : "Redo (No changes to redo)"}
      >
        <RotateCw className="w-3.5 h-3.5 shrink-0" />
      </button>

      {/* History Button */}
      {hasHistory && (
        <>
          <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-700 shrink-0" />
          <button
            type="button"
            onClick={handleHistoryClick}
            className="p-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1 text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-700 hover:text-amber-600 dark:hover:text-amber-400 active:scale-95 cursor-pointer"
            title="View Audit Trail & Collaborator Edit History (Ctrl + H)"
          >
            <History className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            {undoCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-extrabold bg-amber-500 text-slate-950 leading-tight">
                {undoCount}
              </span>
            )}
          </button>
        </>
      )}
    </div>
  );
}
