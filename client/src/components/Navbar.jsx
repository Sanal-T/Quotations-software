import React from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Calculator,
  Database,
  Sun,
  Moon,
  UserCheck,
  LogOut,
  KeyRound,
  Users,
  Layers,
  FolderArchive,
  Lock,
  History
} from 'lucide-react';

import UndoRedoButtons from './UndoRedoButtons';

export default function Navbar({
  currentUser,
  onLogout,
  onOpenChangePassword,
  onOpenManageStaff,
  theme,
  toggleTheme,
  currentQuoteId,
  isLocked,
  status,
  onNewQuote,
  canUndo,
  canRedo,
  undo,
  redo,
  onOpenHistory
}) {
  const navigate = useNavigate();
  const location = useLocation();

  const isFrontOfficeOrAdmin = currentUser && (
    currentUser.department === 'Admin' ||
    currentUser.department === 'Front Office' ||
    currentUser.designation === 'Developer' ||
    currentUser.designation === 'System Admin' ||
    currentUser.designation === 'System Head' ||
    currentUser.designation === 'Managing Director & System Head' ||
    (currentUser.designation && currentUser.designation.toLowerCase().includes('managing director')) ||
    currentUser.designation === 'Front Office Manager'
  );

  const userDept = currentUser?.department || 'Designers';

  let navItems = [
    { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }
  ];

  const lastStep = localStorage.getItem('interext_active_step') || (userDept === 'Designers' ? '1' : '2');
  const quoteQuery = currentQuoteId ? `?id=${encodeURIComponent(currentQuoteId)}` : '';
  const workflowPath = `/quote/step${lastStep}${quoteQuery}`;

  if (userDept === 'Designers') {
    navItems.push({ path: workflowPath, label: 'Designer Section', icon: Calculator, isWorkflow: true });
  } else {
    navItems.push({ path: workflowPath, label: 'Estimate Workflow', icon: Calculator, isWorkflow: true });
  }

  // Always include Saved Quotes, Materials Master and Presets Master for all logged-in staff
  navItems.push({ path: '/saved-quotes', label: 'Saved Quotes', icon: FolderArchive });
  navItems.push({ path: '/materials', label: 'Materials Master', icon: Database });
  navItems.push({ path: '/presets', label: 'Presets Master', icon: Layers });

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 lg:px-8 py-2.5 shadow-sm transition-colors duration-200">
      <div className="w-full flex flex-col md:flex-row md:items-center justify-between gap-3">
        
        {/* Left: Brand Logo & Active Quote Badge */}
        <div className="flex items-center gap-3">
          <NavLink to="/dashboard" className="flex items-center gap-2.5 group">
            <img
              src="/logo-light.jpg"
              alt="Logo"
              className="h-9 w-9 object-cover rounded-xl dark:hidden shadow-sm border border-slate-200"
            />
            <img
              src="/logo-dark.jpg"
              alt="Logo"
              className="h-9 w-9 object-cover rounded-xl hidden dark:block shadow-sm border border-slate-700"
            />
            <span className="font-extrabold text-sm uppercase text-slate-900 dark:text-white tracking-wide group-hover:text-teal-600 dark:group-hover:text-teal-400 transition hidden sm:inline">
              Quotation & Estimation System
            </span>
          </NavLink>

          {/* Active Quote ID Badge */}
          {currentQuoteId && (
            <div className="flex items-center gap-1.5 px-2.5 h-7 rounded-lg bg-teal-500/10 border border-teal-500/20 text-xs font-mono text-teal-700 dark:text-teal-300">
              <span className="text-slate-400 font-sans text-[10px] uppercase font-bold">Active:</span>
              <span className="font-bold">{currentQuoteId}</span>
            </div>
          )}

          {/* Locked Indicator Badge */}
          {isLocked && (
            <div className="flex items-center gap-1.5 px-2.5 h-7 rounded-lg bg-amber-500/15 border border-amber-500/30 text-xs font-mono text-amber-600 dark:text-amber-400 font-bold shadow-xs">
              <Lock className="w-3.5 h-3.5 text-amber-500" />
              <span>LOCKED</span>
            </div>
          )}

          {/* Activity / Audit History Button */}
          {currentQuoteId && onOpenHistory && (
            <button
              onClick={() => onOpenHistory(currentQuoteId)}
              title="View Audit Trail & Collaborator Edit History"
              className="flex items-center gap-1 px-2.5 h-7 rounded-lg bg-slate-100 hover:bg-teal-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300 border border-slate-200 dark:border-slate-700 text-xs font-semibold shadow-xs transition cursor-pointer"
            >
              <History className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span className="hidden sm:inline">History</span>
            </button>
          )}
        </div>

        {/* Center: Main Navigation Bar Links (PERFECTLY CENTERED) */}
        <div className="flex items-center justify-center">
          <nav className="flex items-center gap-1 bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-200 dark:border-slate-800 shadow-inner h-9">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isWorkflowActive = item.isWorkflow && location.pathname.startsWith('/quote/');
              const isMaterialsActive = item.path === '/materials' && location.pathname.startsWith('/materials');

              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) =>
                    `flex items-center gap-1.5 px-3 h-7 rounded-lg text-xs font-bold transition ${
                      isActive || isWorkflowActive || isMaterialsActive
                        ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-sm border border-slate-200 dark:border-slate-700'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`
                  }
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Right: Global Undo/Redo, Theme Toggle & User Profile Badge */}
        <div className="flex items-center justify-end gap-2.5">
          {/* Undo / Redo Toolbar */}
          <UndoRedoButtons canUndo={canUndo} canRedo={canRedo} undo={undo} redo={redo} />

          {/* Theme Toggle */}
          <button
            onClick={toggleTheme}
            className="w-9 h-9 flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 transition"
            title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
          </button>

          {/* Staff User Profile Badge, Password Change & Logout */}
          {currentUser && (
            <div className="flex items-center gap-2 px-3 h-9 rounded-xl bg-teal-500/10 border border-teal-500/20 text-xs">
              <UserCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <div className="text-left">
                <span className="font-bold text-slate-900 dark:text-white block text-[11px] leading-none">{currentUser.name}</span>
                <span className="text-[9px] text-teal-700 dark:text-teal-300 font-semibold block leading-tight mt-0.5">{currentUser.designation}</span>
              </div>
              {isFrontOfficeOrAdmin && onOpenManageStaff && (
                <button
                  onClick={onOpenManageStaff}
                  className="ml-1 p-1 rounded hover:bg-teal-500/20 text-teal-600 dark:text-teal-400 transition"
                  title="Manage Staff Accounts (Admin / Front Office)"
                >
                  <Users className="w-3.5 h-3.5" />
                </button>
              )}
              {onOpenChangePassword && (
                <button
                  onClick={onOpenChangePassword}
                  className="p-1 rounded hover:bg-teal-500/20 text-teal-600 dark:text-teal-400 transition"
                  title="Change Account Password"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                onClick={onLogout}
                className="p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-500 transition"
                title="Logout & Switch User"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

      </div>
    </header>
  );
}
