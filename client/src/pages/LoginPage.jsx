import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogIn, UserPlus, ShieldCheck, Lock, Building2, ChevronDown, KeyRound, CheckCircle2, ArrowLeft, Sun, Moon, Phone, Mail, ShieldAlert, Send, Eye, EyeOff } from 'lucide-react';
import axios from 'axios';

export default function LoginPage({ onLoginSuccess, theme, toggleTheme }) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('login'); // 'login' | 'reset' | 'initial_admin'
  const [employees, setEmployees] = useState([]);
  const [selectedEmployeeName, setSelectedEmployeeName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [loading, setLoading] = useState(false);

  // Initial Setup Form State (Used ONLY when 0 staff accounts exist)
  const [regName, setRegName] = useState('');
  const [regDesignation, setRegDesignation] = useState('Developer');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');

  // Password Reset Form State
  const [resetName, setResetName] = useState('');
  const [resetContact, setResetContact] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');

  // Fetch registered employees list
  const fetchEmployees = async () => {
    try {
      const res = await axios.get('/api/auth/employees');
      const list = res.data || [];
      setEmployees(list);
      if (list.length > 0) {
        if (!selectedEmployeeName) {
          setSelectedEmployeeName(list[0].name);
          setResetName(list[0].name);
        }
        if (activeTab === 'initial_admin') {
          setActiveTab('login');
        }
      } else {
        // If 0 employees exist in system, auto switch to initial admin setup
        setActiveTab('initial_admin');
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
      setSuccessMessage('');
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

  // Handle First-Time Initial Admin Account Registration (when DB is empty)
  const handleInitialAdminRegister = async (e) => {
    e.preventDefault();
    if (!regName.trim() || !regPassword) {
      setError('Staff Name and Password are required.');
      return;
    }

    if (!regPhone.trim() && !regEmail.trim()) {
      setError('Mobile Number or Email Address is required for security verification.');
      return;
    }

    try {
      setLoading(true);
      setError('');
      setSuccessMessage('');
      const res = await axios.post('/api/auth/register', {
        name: regName.trim(),
        designation: regDesignation,
        phone: regPhone.trim(),
        email: regEmail.trim(),
        password: regPassword
      });

      onLoginSuccess(res.data.user);
      navigate('/dashboard');
    } catch (err) {
      console.error('Initial admin register error:', err);
      setError(err.response?.data?.error || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  // Step 1: Send Security OTP Code via Email
  const handleSendOtp = async (e) => {
    e.preventDefault();
    const targetName = resetName || selectedEmployeeName || (employees[0]?.name);

    if (!targetName) {
      setError('Please select an employee account.');
      return;
    }

    try {
      setLoading(true);
      setError('');
      setSuccessMessage('');
      const res = await axios.post('/api/auth/send-otp', {
        name: targetName
      });

      setOtpSent(true);
      setSuccessMessage(res.data.message || 'Security OTP code generated successfully!');
    } catch (err) {
      console.error('Send OTP error:', err);
      setError(err.response?.data?.error || 'Security verification failed.');
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Verify OTP & Reset Password
  const handleVerifyOtpAndReset = async (e) => {
    e.preventDefault();
    const targetName = resetName || selectedEmployeeName || (employees[0]?.name);

    if (!otpCode.trim()) {
      setError('Please enter the 6-digit Security OTP code.');
      return;
    }

    if (!resetNewPassword) {
      setError('Please enter your new password.');
      return;
    }

    if (resetNewPassword !== resetConfirmPassword) {
      setError('New password and confirm password do not match.');
      return;
    }

    if (resetNewPassword.length < 4) {
      setError('Password must be at least 4 characters long.');
      return;
    }

    try {
      setLoading(true);
      setError('');
      const res = await axios.post('/api/auth/reset-password', {
        name: targetName,
        otp: otpCode.trim(),
        newPassword: resetNewPassword
      });

      setSuccessMessage(res.data.message || 'Password reset verified successfully!');
      setSelectedEmployeeName(targetName);
      setPassword(resetNewPassword);
      setResetNewPassword('');
      setResetConfirmPassword('');
      setOtpCode('');
      setOtpSent(false);

      // Auto switch back to login after short pause
      setTimeout(() => {
        setActiveTab('login');
      }, 1800);
    } catch (err) {
      console.error('Reset password verification error:', err);
      setError(err.response?.data?.error || 'Failed to verify OTP and reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-white flex items-center justify-center p-4 selection:bg-amber-500 selection:text-white relative overflow-hidden transition-colors duration-300">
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
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-amber-500/10 dark:bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-amber-500/10 dark:bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden backdrop-blur-xl transition-all relative z-10">
        
        {/* Company Header */}
        <div className="p-8 text-center bg-slate-50 dark:bg-gradient-to-b dark:from-slate-900 dark:to-slate-950 border-b border-slate-200 dark:border-slate-800/80">
          <img
            src="/logo-light.jpg"
            alt="Logo"
            className="h-16 w-16 object-cover rounded-2xl dark:hidden mx-auto shadow-xl border border-slate-200 mb-3"
          />
          <img
            src="/logo-dark.jpg"
            alt="Logo"
            className="h-16 w-16 object-cover rounded-2xl hidden dark:block mx-auto shadow-xl border border-slate-700 mb-3"
          />
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Quotation & Estimation System
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center justify-center gap-1.5 font-medium">
            <Building2 className="w-3.5 h-3.5 text-amber-500" />
            Signage, Interior & Exterior
          </p>

          {/* Navigation Tab Control (Restricted Account Creation) */}
          {employees.length > 0 && (
            <div className="grid grid-cols-2 gap-1 bg-slate-200 dark:bg-slate-950 p-1.5 rounded-xl mt-6 border border-slate-300 dark:border-slate-800/80">
              <button
                type="button"
                onClick={() => { setActiveTab('login'); setError(''); setSuccessMessage(''); setOtpSent(false); }}
                className={`py-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                  activeTab === 'login'
                    ? 'bg-amber-600 text-white shadow-md shadow-amber-600/30'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <LogIn className="w-4 h-4" />
                <span>Employee Login</span>
              </button>

              <button
                type="button"
                onClick={() => { setActiveTab('reset'); setError(''); setSuccessMessage(''); setOtpSent(false); }}
                className={`py-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                  activeTab === 'reset'
                    ? 'bg-amber-600 text-white shadow-md shadow-amber-600/30'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Password Reset</span>
              </button>
            </div>
          )}
        </div>

        {error && (
          <div className="px-6 py-3 bg-rose-100 dark:bg-rose-950/90 text-rose-800 dark:text-rose-200 text-xs font-semibold border-b border-rose-300 dark:border-rose-800 text-center flex items-center justify-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMessage && (
          <div className="px-6 py-3 bg-amber-100 dark:bg-amber-950/90 text-amber-800 dark:text-amber-200 text-xs font-semibold border-b border-amber-300 dark:border-amber-800 text-center flex items-center justify-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* TAB 1: EMPLOYEE LOGIN */}
        {activeTab === 'login' && (
          <form onSubmit={handleLoginSubmit} className="p-6 space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Select Your Name <span className="text-amber-500">*</span>
              </label>
              <div className="relative">
                <select
                  value={selectedEmployeeName}
                  onChange={(e) => {
                    setSelectedEmployeeName(e.target.value);
                    setResetName(e.target.value);
                  }}
                  className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-semibold text-sm focus:border-amber-500 outline-none appearance-none cursor-pointer pr-10"
                >
                  {employees.map(emp => (
                    <option key={emp.id} value={emp.name}>
                      {emp.name} ({emp.designation})
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5 pointer-events-none" />
              </div>
            </div>

            {selectedEmployeeObj && (
              <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Department Role:</span>
                  <span className="font-bold text-amber-700 dark:text-amber-300 px-2.5 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20">
                    {selectedEmployeeObj.designation} ({selectedEmployeeObj.department})
                  </span>
                </div>
                {selectedEmployeeObj.email && (
                  <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-200 dark:border-slate-800">
                    <span>Registered Email:</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {selectedEmployeeObj.email}
                    </span>
                  </div>
                )}
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Password <span className="text-amber-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => { setActiveTab('reset'); setError(''); setSuccessMessage(''); setOtpSent(false); }}
                  className="text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
                  <span>Forgot Password?</span>
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-10 pr-10 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm focus:border-amber-500 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
                  title={showPassword ? "Hide Password" : "Show Password"}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || employees.length === 0}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-sm shadow-lg shadow-amber-500/25 transition-all transform hover:scale-[1.01] active:scale-95 disabled:opacity-50 mt-2 cursor-pointer"
            >
              {loading ? 'Authenticating...' : 'Log In to Workspace'}
            </button>

            <p className="text-[11px] text-slate-400 text-center pt-2">
              Account creation is restricted to Front Office Manager, System Admin & System Head.
            </p>
          </form>
        )}

        {/* TAB 2: HIGH-SECURITY OTP PASSWORD RESET */}
        {activeTab === 'reset' && (
          <div className="p-6 space-y-4">
            <div className="text-center pb-2 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center justify-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-amber-500" />
                Email OTP Password Reset
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Security verification code dispatched to registered email address.
              </p>
            </div>

            {!otpSent ? (
              /* STEP 1: REQUEST OTP */
              <form onSubmit={handleSendOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Select Staff Profile <span className="text-amber-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={resetName || selectedEmployeeName}
                      onChange={(e) => setResetName(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-semibold text-xs focus:border-amber-500 outline-none appearance-none cursor-pointer pr-10"
                    >
                      {employees.map(emp => (
                        <option key={emp.id} value={emp.name}>
                          {emp.name} ({emp.designation})
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5 pointer-events-none" />
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-slate-700 dark:text-slate-300 text-xs space-y-1">
                  <div className="font-extrabold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Secure Direct Dispatch</span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed font-medium">
                    The 6-digit Security OTP will be sent <strong>exclusively</strong> to the pre-registered email address on file for the selected staff profile.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-sm shadow-lg shadow-amber-500/25 transition-all transform hover:scale-[1.01] active:scale-95 disabled:opacity-50 mt-2 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>{loading ? 'Sending OTP Email...' : 'Send Security OTP via Email'}</span>
                </button>
              </form>
            ) : (
              /* STEP 2: VERIFY OTP & SET NEW PASSWORD */
              <form onSubmit={handleVerifyOtpAndReset} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    6-Digit Security OTP Code <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="Enter 6-digit OTP code"
                    className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-amber-500 text-slate-900 dark:text-white font-mono font-extrabold text-base tracking-widest text-center focus:border-amber-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    New Password <span className="text-amber-500">*</span>
                  </label>
                  <input
                    type="password"
                    value={resetNewPassword}
                    onChange={(e) => setResetNewPassword(e.target.value)}
                    placeholder="Enter new password (min 4 characters)"
                    className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Confirm New Password <span className="text-amber-500">*</span>
                  </label>
                  <input
                    type="password"
                    value={resetConfirmPassword}
                    onChange={(e) => setResetConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-sm shadow-lg shadow-amber-500/25 transition-all transform hover:scale-[1.01] active:scale-95 disabled:opacity-50 mt-2 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{loading ? 'Verifying OTP...' : 'Verify OTP & Reset Password'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => { setOtpSent(false); setError(''); }}
                  className="w-full text-center text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 mt-1"
                >
                  Re-send Security OTP
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={() => { setActiveTab('login'); setError(''); setSuccessMessage(''); setOtpSent(false); }}
              className="w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 mt-2 py-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Employee Login</span>
            </button>
          </div>
        )}

        {/* INITIAL FIRST-TIME SETUP: Rendered ONLY when database has 0 employees */}
        {activeTab === 'initial_admin' && employees.length === 0 && (
          <form onSubmit={handleInitialAdminRegister} className="p-6 space-y-4">
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-200 text-xs text-center font-bold flex items-center justify-center gap-2">
              <Building2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Initial Company Setup: Register Front Office Manager / Admin Account</span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Full Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="e.g. Front Office Manager"
                className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Admin Role <span className="text-rose-500">*</span>
              </label>
              <select
                value={regDesignation}
                onChange={(e) => setRegDesignation(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 outline-none cursor-pointer"
              >
                <option value="Developer">Developer (Admin & Full Control)</option>
                <option value="System Admin">System Admin</option>
                <option value="Managing Director & System Head">Managing Director & System Head</option>
                <option value="System Head">System Head</option>
                <option value="Front Office Manager">Front Office Manager</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Email Address <span className="text-rose-500">* (For Security OTPs)</span>
              </label>
              <input
                type="email"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="e.g. admin@company.com"
                className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Mobile Phone Number <span className="text-slate-400">(Optional)</span>
              </label>
              <input
                type="tel"
                value={regPhone}
                onChange={(e) => setRegPhone(e.target.value)}
                placeholder="e.g. +91 98470 12345"
                className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Password <span className="text-rose-500">*</span>
              </label>
              <input
                type="password"
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                placeholder="Create initial admin password"
                className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black text-sm shadow-lg shadow-amber-500/25 disabled:opacity-50 mt-2"
            >
              {loading ? 'Setting up...' : 'Create Admin Account & Launch'}
            </button>
          </form>
        )}

      </div>
    </div>
  );
}
