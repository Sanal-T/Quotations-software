import React, { useState, useEffect, useRef } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  LayoutGrid,
  Calculator,
  Sparkles,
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
  History,
  Cloud,
  CloudOff,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Menu,
  X,
  ChevronDown,
  Mail,
  Building2,
  ShieldCheck
} from 'lucide-react';

import UndoRedoButtons from './UndoRedoButtons';
import ReviewNotifications from './ReviewNotifications';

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
  undoCount = 0,
  redoCount = 0,
  onOpenUndoHistory = null,
  onOpenHistory,
  onLoadQuote,
  autosaveStatus
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isProfileDropdownOpen, setIsProfileDropdownOpen] = useState(false);
  const profileDropdownRef = useRef(null);

  // Close menus whenever route changes
  useEffect(() => {
    setIsMobileMenuOpen(false);
    setIsProfileDropdownOpen(false);
  }, [location.pathname]);

  // Close profile dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event) {
      if (profileDropdownRef.current && !profileDropdownRef.current.contains(event.target)) {
        setIsProfileDropdownOpen(false);
      }
    }
    if (isProfileDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isProfileDropdownOpen]);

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
    { path: '/dashboard', label: 'Dashboard', shortLabel: 'Dashboard', icon: LayoutGrid }
  ];

  const lastStep = localStorage.getItem('interext_active_step') || (userDept === 'Designers' ? '1' : '2');
  const quoteQuery = currentQuoteId ? `?id=${encodeURIComponent(currentQuoteId)}` : '';
  const workflowPath = `/quote/step${lastStep}${quoteQuery}`;

  if (userDept === 'Designers') {
    navItems.push({ path: workflowPath, label: 'Designer Section', shortLabel: 'Workflow', icon: Sparkles, isWorkflow: true });
  } else {
    navItems.push({ path: workflowPath, label: 'Estimate Workflow', shortLabel: 'Workflow', icon: Calculator, isWorkflow: true });
  }

  // Always include Saved Quotes, Materials Master and Presets Master for all logged-in staff
  navItems.push({ path: '/saved-quotes', label: 'Saved Quotes', shortLabel: 'Quotes', icon: FolderArchive });
  navItems.push({ path: '/materials', label: 'Materials Master', shortLabel: 'Materials', icon: Database });
  navItems.push({ path: '/presets', label: 'Presets Master', shortLabel: 'Presets', icon: Layers });

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-2.5 sm:px-4 py-2 shadow-sm transition-colors duration-200">
      <div className="w-full max-w-full flex items-center justify-between gap-1.5 sm:gap-2 relative">
        
        {/* Left Section: Brand Logo, Name, Active ID & Autosave */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 relative z-20">
          <NavLink to="/dashboard" className="flex items-center gap-1.5 sm:gap-2 group shrink-0">
            <img
              src="/logo-light.jpg"
              alt="Logo"
              className="h-8 w-8 object-cover rounded-xl dark:hidden shadow-sm border border-slate-200 shrink-0"
            />
            <img
              src="/logo-dark.jpg"
              alt="Logo"
              className="h-8 w-8 object-cover rounded-xl hidden dark:block shadow-sm border border-slate-700 shrink-0"
            />
            <span className="font-extrabold text-xs sm:text-sm uppercase text-slate-900 dark:text-white tracking-wide group-hover:text-amber-500 dark:group-hover:text-amber-400 transition whitespace-nowrap">
              <span className="hidden 2xl:inline">Quotation & Estimation System</span>
              <span className="hidden md:inline 2xl:hidden">Quotation System</span>
              <span className="md:hidden">QES</span>
            </span>
          </NavLink>

          {/* Active Quote ID Badge */}
          {currentQuoteId && (
            <div className="flex items-center gap-1 px-1.5 sm:px-2 h-7 rounded-lg bg-amber-500/10 border border-amber-500/25 text-xs font-mono text-amber-700 dark:text-amber-400 font-bold shrink-0">
              <span className="text-slate-400 font-sans text-[10px] uppercase font-bold hidden sm:inline">Active:</span>
              <span>#{currentQuoteId}</span>
            </div>
          )}

          {/* Real-time Autosave & Power Protection Status Indicator (Desktop / Laptop) */}
          {currentQuoteId && autosaveStatus && (
            <div
              className={`hidden 2xl:flex items-center gap-1.5 px-2 h-7 rounded-lg text-xs font-semibold border transition-all shrink-0 ${
                isLocked
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'
                  : autosaveStatus.status === 'saving'
                  ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30 animate-pulse'
                  : ['offline', 'error'].includes(autosaveStatus.status)
                  ? 'bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/30'
                  : autosaveStatus.status === 'unsaved'
                  ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30'
                  : 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30'
              }`}
              title={
                isLocked
                  ? 'Quotation is locked as finalized (Read Only)'
                  : ['offline', 'error'].includes(autosaveStatus.status)
                  ? autosaveStatus.error || 'Save failed'
                  : autosaveStatus.lastSaved
                  ? `Autosaved to database at ${new Date(autosaveStatus.lastSaved).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
                  : 'Live autosave & power protection active'
              }
            >
              {isLocked ? (
                <>
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  <span className="text-[10px]">Read Only</span>
                </>
              ) : autosaveStatus.status === 'saving' ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-500" />
                  <span className="text-[10px]">Autosaving...</span>
                </>
              ) : ['offline', 'error'].includes(autosaveStatus.status) ? (
                <>
                  <CloudOff className="w-3.5 h-3.5 text-orange-500" />
                  <span className="text-[10px]">{autosaveStatus.status === 'error' ? 'Save failed' : 'Retrying save'}</span>
                </>
              ) : autosaveStatus.status === 'unsaved' ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                  <span className="text-[10px]">Unsaved</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span className="text-[10px]">Autosaved</span>
                </>
              )}
            </div>
          )}

          {/* Locked Indicator Badge */}
          {isLocked && (
            <div className="hidden sm:flex items-center gap-1 px-2 h-7 rounded-lg bg-amber-500/15 border border-amber-500/30 text-xs font-mono text-amber-600 dark:text-amber-400 font-bold shadow-xs shrink-0">
              <Lock className="w-3.5 h-3.5 text-amber-500" />
              <span>LOCKED</span>
            </div>
          )}
        </div>

        {/* Center: Main Navigation Bar Links (Visible on Desktop / Large Tablets >= 1024px) */}
        <div className="hidden lg:flex items-center justify-center absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-10">
          <nav className="pointer-events-auto flex items-center p-0.5 sm:p-1 rounded-2xl shrink-0 bg-slate-200/60 dark:bg-white/[0.06] border border-slate-300/60 dark:border-white/[0.08] shadow-inner dark:shadow-[inset_0_1px_3px_rgba(0,0,0,0.4)]">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isWorkflowActive = item.isWorkflow && location.pathname.startsWith('/quote/');
              const isMaterialsActive = item.path === '/materials' && location.pathname.startsWith('/materials');
              const isItemActive = isWorkflowActive || isMaterialsActive;

              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) =>
                    `px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-colors duration-150 flex items-center space-x-1.5 cursor-pointer select-none whitespace-nowrap ${
                      isActive || isItemActive
                        ? 'bg-white dark:bg-white/[0.14] text-slate-900 dark:text-white shadow-[0_2px_8px_rgba(0,0,0,0.08)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.3)] ring-1 ring-black/5 dark:ring-white/15'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/[0.06]'
                    }`
                  }
                >
                  <Icon className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span className="hidden sm:inline">{item.label}</span>
                  <span className="inline sm:hidden">{item.shortLabel}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Right Section: Undo/Redo & History, Theme & Profile */}
        <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0 relative z-20">
          {currentUser && <ReviewNotifications key={currentUser.id} currentUser={currentUser} onLoadQuote={onLoadQuote} />}
          
          {/* Undo / Redo & History Toolbar */}
          <div className="shrink-0">
            <UndoRedoButtons
              canUndo={canUndo}
              canRedo={canRedo}
              undo={undo}
              redo={redo}
              undoCount={undoCount}
              redoCount={redoCount}
              onOpenHistory={currentQuoteId && onOpenHistory ? () => onOpenHistory(currentQuoteId) : onOpenUndoHistory}
              onOpenUndoHistory={onOpenUndoHistory}
            />
          </div>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            className="p-1.5 sm:p-2 rounded-xl border text-xs font-bold transition-all active:scale-95 cursor-pointer shadow-2xs bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800/80 dark:hover:bg-slate-700 border-slate-200/90 dark:border-slate-700/80 text-slate-700 dark:text-amber-400 flex items-center justify-center shrink-0"
            title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
          </button>

          {/* Staff User Profile Trigger & Dropdown Menu (Desktop >= 1024px) */}
          {currentUser && (
            <div className="relative shrink-0 hidden lg:block" ref={profileDropdownRef}>
              <button
                type="button"
                onClick={() => setIsProfileDropdownOpen(prev => !prev)}
                className="flex items-center space-x-2 focus:outline-none group p-0.5 sm:p-1 rounded-full transition cursor-pointer select-none active:scale-95"
                title={`${currentUser.name} (${currentUser.designation || 'Staff'}) - Click for account menu`}
                aria-expanded={isProfileDropdownOpen}
              >
                {/* Luxury Circular Gradient Avatar */}
                <div className="relative shrink-0">
                  <div className="h-8.5 w-8.5 sm:h-9 sm:w-9 rounded-full bg-gradient-to-br from-amber-500 via-orange-500 to-amber-600 text-white font-black text-xs sm:text-sm flex items-center justify-center shadow-md border-2 border-white dark:border-slate-700 group-hover:ring-4 group-hover:ring-amber-500/20 transition-all">
                    {(currentUser.name || 'U').split(' ').map(n => n[0]).slice(0, 2).join('')}
                  </div>
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-amber-500 border-2 border-white dark:border-slate-900 shadow-xs" />
                </div>

                {/* Name & Designation */}
                <div className="hidden xl:flex flex-col items-start text-left">
                  <span className="text-xs font-black text-slate-900 dark:text-[#e6edf3] line-clamp-1 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                    {currentUser.name}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold flex items-center space-x-1">
                    <span className="truncate max-w-[130px]">{currentUser.designation || 'Staff'}</span>
                    <ChevronDown className={`w-3 h-3 text-slate-400 group-hover:text-amber-500 transition-transform duration-200 shrink-0 ${
                      isProfileDropdownOpen ? 'rotate-180 text-amber-500' : ''
                    }`} />
                  </span>
                </div>
              </button>

              {/* Profile Dropdown Menu (Premium Dual-Theme Light & Dark) */}
              {isProfileDropdownOpen && (
                <div className="absolute right-0 top-full mt-2 w-88 sm:w-[360px] rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.15)] dark:shadow-[0_25px_70px_-15px_rgba(0,0,0,0.8)] p-5 text-slate-900 dark:text-white z-50 animate-fadeIn backdrop-blur-xl">
                  {/* User Profile Header Card */}
                  <div className="flex items-start gap-4 pb-4.5 border-b border-slate-100 dark:border-slate-800/80">
                    <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-slate-950 font-black flex items-center justify-center text-xl shrink-0 shadow-md shadow-amber-500/20 ring-2 ring-amber-500/20">
                      {(currentUser.name || 'U').split(' ').map(n => n[0]).slice(0, 2).join('')}
                    </div>
                    <div className="min-w-0 flex-1 pt-0.5">
                      <h4 className="font-black text-base text-slate-900 dark:text-white leading-tight truncate">
                        {currentUser.name}
                      </h4>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
                        <Mail className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span className="truncate">{currentUser.email || `${(currentUser.name || 'user').toLowerCase().replace(/\s+/g, '')}@interext.in`}</span>
                      </div>
                      <div className="mt-2.5">
                        <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/10 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/25 dark:border-amber-500/30 shadow-2xs">
                          <Building2 className="w-3 h-3 text-amber-500 shrink-0" />
                          <span className="truncate">{currentUser.designation || 'STAFF'}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Actions Menu List */}
                  <div className="pt-3.5 space-y-1">
                    {/* Manage Staff Accounts (Admin / Front Office / Developer) */}
                    {isFrontOfficeOrAdmin && onOpenManageStaff && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsProfileDropdownOpen(false);
                          onOpenManageStaff();
                        }}
                        className="w-full flex items-center gap-3.5 p-2.5 rounded-2xl hover:bg-slate-100/80 dark:hover:bg-slate-800/70 transition-all group text-left cursor-pointer border border-transparent hover:border-slate-200/60 dark:hover:border-slate-700/60"
                      >
                        <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 group-hover:scale-105 group-hover:bg-amber-500/10 group-hover:border-amber-500/30 transition-all shadow-2xs">
                          <Users className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-xs text-slate-800 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                            Manage Staff & Permissions
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-normal mt-0.5">
                            Manage employee roles, access & accounts
                          </div>
                        </div>
                      </button>
                    )}

                    {/* Change Password */}
                    {onOpenChangePassword && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsProfileDropdownOpen(false);
                          onOpenChangePassword();
                        }}
                        className="w-full flex items-center gap-3.5 p-2.5 rounded-2xl hover:bg-slate-100/80 dark:hover:bg-slate-800/70 transition-all group text-left cursor-pointer border border-transparent hover:border-slate-200/60 dark:hover:border-slate-700/60"
                      >
                        <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 group-hover:scale-105 group-hover:bg-amber-500/10 group-hover:border-amber-500/30 transition-all shadow-2xs">
                          <KeyRound className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-xs text-slate-800 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                            Change Password
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-normal mt-0.5">
                            Secure password reset via OTP
                          </div>
                        </div>
                      </button>
                    )}

                    {/* Quotation Audit & History (if available for current quote) */}
                    {currentQuoteId && onOpenHistory && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsProfileDropdownOpen(false);
                          onOpenHistory(currentQuoteId);
                        }}
                        className="w-full flex items-center gap-3.5 p-2.5 rounded-2xl hover:bg-slate-100/80 dark:hover:bg-slate-800/70 transition-all group text-left cursor-pointer border border-transparent hover:border-slate-200/60 dark:hover:border-slate-700/60"
                      >
                        <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 group-hover:scale-105 group-hover:bg-amber-500/10 group-hover:border-amber-500/30 transition-all shadow-2xs">
                          <History className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-xs text-slate-800 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                              Quotation Audit & History
                            </span>
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-black tracking-wider uppercase bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
                              AUDIT
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-normal mt-0.5">
                            View collaborator edit history & changes
                          </div>
                        </div>
                      </button>
                    )}

                    {/* Sign Out / Logout */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileDropdownOpen(false);
                        onLogout();
                      }}
                      className="w-full flex items-center gap-3.5 p-2.5 rounded-2xl hover:bg-rose-50/80 dark:hover:bg-rose-950/30 transition-all group text-left cursor-pointer border border-transparent hover:border-rose-200/80 dark:hover:border-rose-500/20"
                    >
                      <div className="w-10 h-10 rounded-full bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/30 text-rose-500 dark:text-rose-400 flex items-center justify-center shrink-0 group-hover:scale-105 group-hover:bg-rose-100 dark:group-hover:bg-rose-900/40 transition-all shadow-2xs">
                        <LogOut className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-xs text-rose-600 dark:text-rose-400 group-hover:text-rose-500 transition-colors">
                          Sign Out
                        </div>
                        <div className="text-[11px] text-rose-500/70 dark:text-rose-400/60 leading-normal mt-0.5">
                          End workstation session
                        </div>
                      </div>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Mobile Menu Hamburger Button (Visible on screens < 1024px) */}
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(prev => !prev)}
            className="lg:hidden w-7.5 h-7.5 sm:w-8 sm:h-8 flex items-center justify-center rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 transition cursor-pointer"
            title={isMobileMenuOpen ? 'Close Navigation Menu' : 'Open Navigation Menu'}
            aria-label="Toggle navigation menu"
          >
            {isMobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>

      </div>

      {/* MOBILE NAVIGATION DRAWER (Dropdown on screens < 1024px) */}
      {isMobileMenuOpen && (
        <div className="lg:hidden mt-2 pt-3 pb-2 border-t border-slate-200 dark:border-slate-800 animate-fadeIn space-y-3">
          
          {/* Mobile Quote Status & Audit Info */}
          {currentQuoteId && (
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-amber-600 dark:text-amber-400">Quote #{currentQuoteId}</span>
                {autosaveStatus && (
                  <span className="text-[10px] text-slate-500 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-amber-500" />
                    Autosaved
                  </span>
                )}
              </div>
              {onOpenHistory && (
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onOpenHistory(currentQuoteId);
                  }}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold text-xs"
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Audit History</span>
                </button>
              )}
            </div>
          )}

          {/* Mobile Nav Links */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isWorkflowActive = item.isWorkflow && location.pathname.startsWith('/quote/');
              const isMaterialsActive = item.path === '/materials' && location.pathname.startsWith('/materials');
              const isItemActive = isWorkflowActive || isMaterialsActive;

              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition ${
                      isActive || isItemActive
                        ? 'bg-amber-500 text-slate-950 shadow-md font-black'
                        : 'bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`
                  }
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </div>

          {/* Mobile User Profile Card & Actions (Image 3 Format) */}
          {currentUser && (
            <div className="rounded-2xl bg-[#13161f] border border-slate-700/80 p-3.5 text-white shadow-lg space-y-3">
              {/* Profile Header */}
              <div className="flex items-start gap-3 pb-3 border-b border-slate-800">
                <div className="w-11 h-11 rounded-full bg-gradient-to-br from-amber-500 to-orange-500 text-slate-950 font-black flex items-center justify-center text-base shrink-0 shadow-md ring-2 ring-amber-500/30">
                  {(currentUser.name || 'U').split(' ').map(n => n[0]).slice(0, 2).join('')}
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="font-extrabold text-sm text-white leading-tight truncate">
                    {currentUser.name}
                  </h4>
                  <div className="flex items-center gap-1.5 text-xs text-slate-400 mt-0.5 truncate">
                    <Mail className="w-3 h-3 text-amber-500 shrink-0" />
                    <span className="truncate">{currentUser.email || `${(currentUser.name || 'user').toLowerCase().replace(/\s+/g, '')}@interext.in`}</span>
                  </div>
                  <div className="mt-1.5">
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-400 border border-amber-500/30">
                      <Building2 className="w-2.5 h-2.5 text-amber-400 shrink-0" />
                      <span className="truncate">{currentUser.designation || 'STAFF'}</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-1">
                {isFrontOfficeOrAdmin && onOpenManageStaff && (
                  <button
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      onOpenManageStaff();
                    }}
                    className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-800/80 transition text-left cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-700 text-amber-400 flex items-center justify-center shrink-0">
                      <Users className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-xs text-white">Manage Staff & Permissions</div>
                      <div className="text-[10px] text-slate-400 leading-tight">Roles, access & staff accounts</div>
                    </div>
                  </button>
                )}

                {onOpenChangePassword && (
                  <button
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      onOpenChangePassword();
                    }}
                    className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-800/80 transition text-left cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-700 text-amber-400 flex items-center justify-center shrink-0">
                      <KeyRound className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-xs text-white">Change Password</div>
                      <div className="text-[10px] text-slate-400 leading-tight">Secure password reset via OTP</div>
                    </div>
                  </button>
                )}

                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onLogout();
                  }}
                  className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-rose-950/40 transition text-left cursor-pointer text-rose-400"
                >
                  <div className="w-8 h-8 rounded-lg bg-rose-950/40 border border-rose-500/30 text-rose-400 flex items-center justify-center shrink-0">
                    <LogOut className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-xs text-rose-400">Sign Out</div>
                    <div className="text-[10px] text-rose-400/60 leading-tight">End workstation session</div>
                  </div>
                </button>
              </div>
            </div>
          )}

        </div>
      )}
    </header>
  );
}
