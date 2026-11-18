import React from 'react';
import { Layers, Database, History, PlusCircle, Sparkles, Building2, Sun, Moon, UserCheck, LogOut } from 'lucide-react';
import UndoRedoButtons from './UndoRedoButtons';
import { getStatusStyle } from '../utils/statusUtils';

export default function Header({
  onOpenMaterials,
  onOpenHistory,
  onNewQuote,
  currentQuoteId,
  status,
  theme,
  toggleTheme,
  currentUser,
  onSwitchUser,
  canUndo,
  canRedo,
  undo,
  redo,
  undoCount = 0,
  redoCount = 0,
  onOpenUndoHistory = null
}) {
  return (
    <header className="sticky top-0 z-40 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 lg:px-8 py-3.5 shadow-sm dark:shadow-xl transition-colors duration-300">
      <div className="w-full mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Company & App Brand */}
        <div className="flex items-center gap-3">
          <img
            src="/logo-light.jpg"
            alt="Interext Logo"
            className="h-11 w-11 object-cover rounded-xl dark:hidden shadow-md border border-slate-200"
          />
          <img
            src="/logo-dark.jpg"
            alt="Interext Logo"
            className="h-11 w-11 object-cover rounded-xl hidden dark:block shadow-md border border-slate-700"
          />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-extrabold text-lg text-slate-900 dark:text-white tracking-wide">
                Quotation & Estimation System
              </h1>
              {status && (() => {
                const style = getStatusStyle(status);
                return (
                  <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider inline-flex items-center gap-1.5 shadow-2xs ${style.badge}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                    {style.label}
                  </span>
                );
              })()}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1.5 mt-0.5">
              <Building2 className="w-3.5 h-3.5 text-amber-500" />
              Signage, Interior & Exterior
            </p>
          </div>
        </div>

        {/* User Badge, Theme Switcher & Actions */}
        <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
          {/* Active Employee User Badge */}
          {currentUser ? (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs">
              <UserCheck className="w-4 h-4 text-amber-500" />
              <div className="text-left">
                <span className="font-bold text-slate-900 dark:text-white block leading-tight">{currentUser.name}</span>
                <span className="text-[10px] text-amber-700 dark:text-amber-300 font-semibold">{currentUser.designation}</span>
              </div>
              <button
                onClick={onSwitchUser}
                className="ml-1 p-1 rounded hover:bg-amber-500/20 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                title="Switch Employee User"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              onClick={onSwitchUser}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-bold"
            >
              <UserCheck className="w-4 h-4" />
              <span>Log In Staff</span>
            </button>
          )}

          {/* Current Active Quote Badge */}
          {currentQuoteId && (
            <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 text-xs font-mono text-slate-700 dark:text-slate-300">
              <span className="text-slate-400 font-sans">Active ID:</span>
              <span className="text-amber-700 dark:text-amber-300 font-bold">{currentQuoteId}</span>
            </div>
          )}

          {/* Undo / Redo Toolbar */}
          <UndoRedoButtons
            canUndo={canUndo}
            canRedo={canRedo}
            undo={undo}
            redo={redo}
            undoCount={undoCount}
            redoCount={redoCount}
            onOpenUndoHistory={onOpenUndoHistory}
          />

          {/* Theme Toggle Button */}
          <button
            onClick={toggleTheme}
            className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 transition-all hover:scale-105"
            title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-slate-700" />
            )}
          </button>

          <button
            onClick={onNewQuote}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-xs font-black shadow-md shadow-amber-500/20 transition-all hover:scale-[1.02] active:scale-95"
            title="Create fresh quotation estimate"
          >
            <PlusCircle className="w-4 h-4" />
            <span>New Quote</span>
          </button>

          <button
            onClick={onOpenMaterials}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium transition-all"
            title="Manage master list of materials and default rates"
          >
            <Database className="w-4 h-4 text-amber-500" />
            <span className="hidden sm:inline">Materials Master</span>
          </button>

          <button
            onClick={onOpenHistory}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium transition-all"
            title="View saved project estimate history"
          >
            <History className="w-4 h-4 text-amber-500 dark:text-amber-400" />
            <span className="hidden sm:inline">Quote History</span>
          </button>
        </div>
      </div>
    </header>
  );
}
