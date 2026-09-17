import React from 'react';
import { Undo2, Redo2 } from 'lucide-react';

export default function UndoRedoButtons({ canUndo, canRedo, undo, redo, className = '' }) {
  return (
    <div className={`inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200 dark:border-slate-700/80 h-9 ${className}`}>
      <button
        type="button"
        onClick={undo}
        disabled={!canUndo}
        className={`flex items-center gap-1 px-2.5 h-7 rounded-lg text-xs font-bold transition ${
          canUndo
            ? 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 hover:shadow-sm active:scale-95 cursor-pointer'
            : 'text-slate-300 dark:text-slate-600 cursor-not-allowed opacity-40'
        }`}
        title={canUndo ? "Undo last change (Ctrl+Z)" : "Undo (No changes to undo)"}
      >
        <Undo2 className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Undo</span>
      </button>

      <div className="w-[1px] h-3.5 bg-slate-300 dark:bg-slate-700" />

      <button
        type="button"
        onClick={redo}
        disabled={!canRedo}
        className={`flex items-center gap-1 px-2.5 h-7 rounded-lg text-xs font-bold transition ${
          canRedo
            ? 'text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 hover:shadow-sm active:scale-95 cursor-pointer'
            : 'text-slate-300 dark:text-slate-600 cursor-not-allowed opacity-40'
        }`}
        title={canRedo ? "Redo change (Ctrl+Y / Ctrl+Shift+Z)" : "Redo (No changes to redo)"}
      >
        <Redo2 className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Redo</span>
      </button>
    </div>
  );
}
