import React from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Calculator,
  Database,
  Sun,
  Moon,
  UserCheck,
  LogOut
} from 'lucide-react';

export default function Navbar({
  currentUser,
  onLogout,
  theme,
  toggleTheme,
  currentQuoteId,
  status,
  onNewQuote
}) {
  const navigate = useNavigate();
  const location = useLocation();

  const userDept = currentUser?.department || 'Designers';

  let navItems = [
    { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }
  ];

  if (userDept === 'Designers') {
    navItems.push({ path: '/quote/step1', label: 'Designer Section', icon: Calculator });
  } else if (userDept === 'Cost Managers') {
    navItems.push({ path: '/quote/step2', label: 'Cost Manager Section', icon: Calculator });
  } else {
    // Front Office: Single unified heading for the quotation workflow
    navItems.push(
      { path: '/quote/step1', label: 'Estimate Workflow', icon: Calculator, isWorkflow: true },
      { path: '/materials', label: 'Materials Master', icon: Database }
    );
  }

  return (
    <header className="sticky top-0 z-40 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 lg:px-8 py-3 shadow-sm dark:shadow-xl transition-colors">
      <div className="w-full mx-auto grid grid-cols-1 lg:grid-cols-3 items-center gap-4">
        
        {/* Left: Brand Logo & Title */}
        <div className="flex items-center justify-start">
          <NavLink to="/dashboard" className="flex items-center gap-3 group">
            <img
              src="/logo-light.jpg"
              alt="Interext Logo"
              className="h-10 w-10 object-cover rounded-xl dark:hidden shadow-md border border-slate-200"
            />
            <img
              src="/logo-dark.jpg"
              alt="Interext Logo"
              className="h-10 w-10 object-cover rounded-xl hidden dark:block shadow-md border border-slate-700"
            />
            <div>
              <span className="font-extrabold text-sm uppercase text-slate-900 dark:text-white tracking-wide group-hover:text-teal-600 dark:group-hover:text-teal-400 transition block">
                Quotation & Estimation System
              </span>
            </div>
          </NavLink>
        </div>

        {/* Center: Main Navigation Bar Links (PERFECTLY CENTER ALIGNED) */}
        <div className="flex items-center justify-center">
          <nav className="flex items-center gap-1 bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-200 dark:border-slate-800 shadow-inner">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isWorkflowActive = item.isWorkflow && location.pathname.startsWith('/quote/');

              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={({ isActive }) =>
                    `flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                      isActive || isWorkflowActive
                        ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-sm border border-slate-200 dark:border-slate-700'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`
                  }
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Right: Active Quote Info, User Profile & Actions (Removed New Estimate Button) */}
        <div className="flex items-center justify-end gap-2.5 flex-wrap">
          {/* Active Quote ID Badge */}
          {currentQuoteId && (
            <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-300">
              <span className="text-slate-400 font-sans text-[11px]">Active Estimate:</span>
              <span className="text-teal-600 dark:text-teal-400 font-bold">{currentQuoteId}</span>
            </div>
          )}

          {/* Theme Toggle */}
          <button
            onClick={toggleTheme}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 transition"
            title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
          </button>

          {/* Staff User Profile Badge & Logout */}
          {currentUser && (
            <div className="flex items-center gap-2 px-3 py-1 rounded-xl bg-teal-500/10 border border-teal-500/20 text-xs">
              <UserCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <div className="text-left">
                <span className="font-bold text-slate-900 dark:text-white block leading-tight">{currentUser.name}</span>
                <span className="text-[10px] text-teal-700 dark:text-teal-300 font-semibold">{currentUser.designation}</span>
              </div>
              <button
                onClick={onLogout}
                className="ml-1 p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-500 transition"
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
