import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogIn, UserPlus, Shield, User, Lock, Building2, ChevronDown, Sparkles, Sun, Moon } from 'lucide-react';
import axios from 'axios';

export default function LoginPage({ onLoginSuccess, theme, toggleTheme }) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('login'); // 'login' | 'register'
  const [employees, setEmployees] = useState([]);
  const [selectedEmployeeName, setSelectedEmployeeName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Registration Form State
  const [regName, setRegName] = useState('');
  const [regDesignation, setRegDesignation] = useState('Signage Designer');
  const [regPassword, setRegPassword] = useState('');

  const designationGroups = [
    {
      group: 'Designers',
      options: ['Signage Designer', 'Interior & Exterior Designer']
    },
    {
      group: 'Cost Managers',
      options: ['Material Cost Manager', 'Material Sourcing Manager']
    },
    {
      group: 'Front Office',
      options: ['Front Office Manager']
    }
  ];

  // Fetch registered employees list for quick dropdown
  const fetchEmployees = async () => {
    try {
      const res = await axios.get('/api/auth/employees');
      const list = res.data || [];
      setEmployees(list);
      if (list.length > 0 && !selectedEmployeeName) {
        setSelectedEmployeeName(list[0].name);
      }
    } catch (err) {
      console.error('Fetch employees error:', err);
    }
  };

  useEffect(() => {
    fetchEmployees();
  }, []);

  const selectedEmployeeObj = employees.find(e => e.name === selectedEmployeeName);

  // Handle Login submission
  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    if (!selectedEmployeeName || !password) {
      setError('Please select your name and enter your password.');
      return;
    }

    try {
      setLoading(true);
      setError('');
      const res = await axios.post('/api/auth/login', {
        name: selectedEmployeeName,
        password
      });
      onLoginSuccess(res.data.user);
      navigate('/dashboard');
    } catch (err) {
      console.error('Login error:', err);
      setError(err.response?.data?.error || 'Login failed. Please check your password.');
    } finally {
      setLoading(false);
    }
  };

  // Handle Registration submission
  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    if (!regName.trim() || !regPassword) {
      setError('Name and Password are required.');
      return;
    }

    try {
      setLoading(true);
      setError('');
      const res = await axios.post('/api/auth/register', {
        name: regName.trim(),
        designation: regDesignation,
        password: regPassword
      });

      onLoginSuccess(res.data.user);
      navigate('/dashboard');
    } catch (err) {
      console.error('Register error:', err);
      setError(err.response?.data?.error || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-white flex items-center justify-center p-4 selection:bg-teal-500 selection:text-white relative overflow-hidden transition-colors duration-300">
      {/* Theme Toggle Floating Button */}
      {toggleTheme && (
        <button
          onClick={toggleTheme}
          className="absolute top-6 right-6 z-20 p-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 shadow-md transition hover:scale-105"
          title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
        >
          {theme === 'dark' ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5 text-slate-700" />}
        </button>
      )}

      {/* Background Glow Orbs */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-teal-500/10 dark:bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-amber-500/10 dark:bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden backdrop-blur-xl transition-all relative z-10">
        
        {/* Company Header */}
        <div className="p-8 text-center bg-slate-50 dark:bg-gradient-to-b dark:from-slate-900 dark:to-slate-950 border-b border-slate-200 dark:border-slate-800/80">
          <img
            src="/logo-light.jpg"
            alt="Interext Logo"
            className="h-16 w-16 object-cover rounded-2xl dark:hidden mx-auto shadow-xl border border-slate-200 mb-3"
          />
          <img
            src="/logo-dark.jpg"
            alt="Interext Logo"
            className="h-16 w-16 object-cover rounded-2xl hidden dark:block mx-auto shadow-xl border border-slate-700 mb-3"
          />
          <h1 className="text-2xl font-black tracking-wide text-slate-900 dark:text-white">
            INTEREXT <span className="text-teal-600 dark:text-teal-400 text-xs px-2 py-0.5 rounded bg-teal-500/10 border border-teal-500/20 font-bold">Pvt. Ltd.</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center justify-center gap-1.5 font-medium">
            <Building2 className="w-3.5 h-3.5 text-teal-500" />
            Signage, Interior & Exterior Quotation System
          </p>

          {/* Tab Control */}
          <div className="grid grid-cols-2 gap-1 bg-slate-200 dark:bg-slate-950 p-1.5 rounded-xl mt-6 border border-slate-300 dark:border-slate-800/80">
            <button
              type="button"
              onClick={() => { setActiveTab('login'); setError(''); }}
              className={`py-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                activeTab === 'login'
                  ? 'bg-teal-600 text-white shadow-md shadow-teal-600/30'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <LogIn className="w-4 h-4" />
              <span>Employee Login</span>
            </button>

            <button
              type="button"
              onClick={() => { setActiveTab('register'); setError(''); }}
              className={`py-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                activeTab === 'register'
                  ? 'bg-teal-600 text-white shadow-md shadow-teal-600/30'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              <span>Create Account</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="px-6 py-3 bg-rose-100 dark:bg-rose-950/90 text-rose-800 dark:text-rose-200 text-xs font-semibold border-b border-rose-300 dark:border-rose-800 text-center">
            {error}
          </div>
        )}

        {/* TAB 1: QUICK DROPDOWN EMPLOYEE LOGIN */}
        {activeTab === 'login' && (
          <form onSubmit={handleLoginSubmit} className="p-6 space-y-5">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Select Your Name <span className="text-teal-500">*</span>
              </label>
              <div className="relative">
                <select
                  value={selectedEmployeeName}
                  onChange={(e) => setSelectedEmployeeName(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-semibold text-sm focus:border-teal-500 outline-none appearance-none cursor-pointer pr-10"
                >
                  {employees.length === 0 ? (
                    <option value="" disabled>-- No Registered Staff --</option>
                  ) : (
                    employees.map(emp => (
                      <option key={emp.id} value={emp.name}>
                        {emp.name} ({emp.designation})
                      </option>
                    ))
                  )}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5 pointer-events-none" />
              </div>
            </div>

            {selectedEmployeeObj && (
              <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400">Department Role:</span>
                <span className="font-bold text-teal-700 dark:text-teal-300 px-2.5 py-0.5 rounded-md bg-teal-500/10 border border-teal-500/20">
                  {selectedEmployeeObj.designation} ({selectedEmployeeObj.department})
                </span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Password <span className="text-teal-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm focus:border-teal-500 outline-none"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5" />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || employees.length === 0}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white font-black text-sm shadow-lg shadow-teal-500/25 transition-all transform hover:scale-[1.01] active:scale-95 disabled:opacity-50 mt-2"
            >
              {loading ? 'Authenticating...' : 'Log In to Workspace'}
            </button>
          </form>
        )}

        {/* TAB 2: CREATE NEW ACCOUNT */}
        {activeTab === 'register' && (
          <form onSubmit={handleRegisterSubmit} className="p-6 space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Full Employee Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="e.g. Abhishek Kumar"
                className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-teal-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Designation / Department Role <span className="text-rose-500">*</span>
              </label>
              <select
                value={regDesignation}
                onChange={(e) => setRegDesignation(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-teal-500 outline-none"
              >
                {designationGroups.map(grp => (
                  <optgroup key={grp.group} label={`-- ${grp.group} --`}>
                    {grp.options.map(opt => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Set Password <span className="text-rose-500">*</span>
              </label>
              <input
                type="password"
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="Create password"
                className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-teal-500 outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white font-black text-sm shadow-lg shadow-teal-500/25 transition-all transform hover:scale-[1.01] active:scale-95 disabled:opacity-50 mt-2"
            >
              {loading ? 'Creating Account...' : 'Create Account & Log In'}
            </button>
          </form>
        )}

      </div>
    </div>
  );
}
