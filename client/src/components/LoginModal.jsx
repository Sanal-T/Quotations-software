import React, { useState, useEffect } from 'react';
import { LogIn, UserPlus, Shield, User, Lock, Building2, CheckCircle, Sparkles, ChevronDown } from 'lucide-react';
import axios from 'axios';

export default function LoginModal({ isOpen, onClose, onLoginSuccess }) {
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

  const [designations, setDesignations] = useState([]);

  const defaultDesignationGroups = [
    {
      group: 'Admin & Technical',
      options: ['Developer', 'System Admin', 'Managing Director & System Head', 'System Head']
    },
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

  const designationGroups = React.useMemo(() => {
    if (!designations || designations.length === 0) return defaultDesignationGroups;
    const map = new Map();
    designations.forEach(d => {
      const dept = d.department || 'Admin & Technical';
      if (!map.has(dept)) map.set(dept, new Set());
      map.get(dept).add(d.title);
    });
    const result = [];
    map.forEach((opts, grp) => {
      result.push({ group: grp, options: Array.from(opts) });
    });
    return result;
  }, [designations]);

  // Fetch list of registered employees for quick dropdown
  const fetchEmployees = async () => {
    try {
      const [empRes, desRes] = await Promise.all([
        axios.get('/api/auth/employees'),
        axios.get('/api/auth/designations').catch(() => ({ data: [] }))
      ]);
      const list = empRes.data || [];
      setEmployees(list);
      setDesignations(desRes.data || []);
      if (list.length > 0 && !selectedEmployeeName) {
        setSelectedEmployeeName(list[0].name);
      }
    } catch (err) {
      console.error('Fetch employees failed:', err);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchEmployees();
      setError('');
      setPassword('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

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
    } catch (err) {
      console.error('Register error:', err);
      setError(err.response?.data?.error || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden flex flex-col transition-colors">
        
        {/* Modal Header */}
        <div className="p-6 bg-slate-900 text-white text-center relative">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-teal-600 to-amber-400 flex items-center justify-center mx-auto shadow-lg text-white font-extrabold text-xl mb-2">
            IX
          </div>
          <h2 className="text-xl font-extrabold tracking-wide">INTEREXT Pvt. Ltd.</h2>
          <p className="text-xs text-slate-400 mt-0.5">Quotation & Estimation System Staff Portal</p>

          {/* Tab Controls */}
          <div className="grid grid-cols-2 gap-1 bg-slate-950/60 p-1 rounded-xl mt-4 border border-slate-800">
            <button
              type="button"
              onClick={() => { setActiveTab('login'); setError(''); }}
              className={`py-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                activeTab === 'login'
                  ? 'bg-amber-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <LogIn className="w-4 h-4" />
              <span>Employee Login</span>
            </button>

            <button
              type="button"
              onClick={() => { setActiveTab('register'); setError(''); }}
              className={`py-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                activeTab === 'register'
                  ? 'bg-amber-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              <span>Create Account</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="px-6 py-2.5 bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-200 text-xs font-semibold border-b border-rose-200 dark:border-rose-800 text-center">
            {error}
          </div>
        )}

        {/* TAB 1: QUICK DROPDOWN LOGIN */}
        {activeTab === 'login' && (
          <form onSubmit={handleLoginSubmit} className="p-6 space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Select Your Name <span className="text-amber-600 dark:text-amber-400">*</span>
              </label>
              <div className="relative">
                <select
                  value={selectedEmployeeName}
                  onChange={(e) => setSelectedEmployeeName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-semibold text-sm focus:border-amber-500 outline-none appearance-none cursor-pointer pr-10"
                >
                  {employees.length === 0 ? (
                    <option value="" disabled>-- No Registered Employees --</option>
                  ) : (
                    employees.map(emp => (
                      <option key={emp.id} value={emp.name}>
                        {emp.name} ({emp.designation})
                      </option>
                    ))
                  )}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
              </div>
            </div>

            {selectedEmployeeObj && (
              <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400">Department Role:</span>
                <span className="font-bold text-amber-700 dark:text-amber-300 px-2.5 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20">
                  {selectedEmployeeObj.designation} ({selectedEmployeeObj.department})
                </span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Password <span className="text-amber-600 dark:text-amber-400">*</span>
              </label>
              <div className="relative">
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm focus:border-amber-500 outline-none"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || employees.length === 0}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black font-extrabold text-sm shadow-lg shadow-amber-500/25 transition-all transform hover:scale-[1.01] active:scale-95 disabled:opacity-50 mt-2"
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
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Designation / Department Role <span className="text-rose-500">*</span>
              </label>
              <select
                value={regDesignation}
                onChange={(e) => setRegDesignation(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 outline-none"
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
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black font-extrabold text-sm shadow-lg shadow-amber-500/25 transition-all transform hover:scale-[1.01] active:scale-95 disabled:opacity-50 mt-2"
            >
              {loading ? 'Creating Account...' : 'Create Account & Log In'}
            </button>
          </form>
        )}

      </div>
    </div>
  );
}
