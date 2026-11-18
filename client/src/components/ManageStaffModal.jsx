import React, { useState, useEffect } from 'react';
import { 
  UserPlus, Users, Trash2, Edit3, ShieldCheck, Lock, X, CheckCircle2, 
  Phone, Mail, KeyRound, UserCheck, Save, Briefcase, Plus, Tag, ArrowLeft,
  Settings, Check
} from 'lucide-react';
import axios from 'axios';
import { useDialog } from '../context/DialogContext';

export default function ManageStaffModal({ currentUser, isOpen, onClose, showToast, onStaffUpdated }) {
  const { confirm, alert } = useDialog();
  const [employees, setEmployees] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [activeTab, setActiveTab] = useState('list'); // 'list' | 'add' | 'edit' | 'roles' | 'smtp'

  // Staff Form State (Add / Edit)
  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState('');
  const [designation, setDesignation] = useState('Signage Designer');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Custom Designation inline creation state
  const [isCustomDesignation, setIsCustomDesignation] = useState(false);
  const [customDesignationTitle, setCustomDesignationTitle] = useState('');
  const [customDesignationDept, setCustomDesignationDept] = useState('Designers');
  const [saveToCatalog, setSaveToCatalog] = useState(true);

  // Manage Roles Tab State (Add / Edit Designation)
  const [roleTitle, setRoleTitle] = useState('');
  const [roleDept, setRoleDept] = useState('Designers');
  const [editingRoleId, setEditingRoleId] = useState(null);
  const [roleLoading, setRoleLoading] = useState(false);

  const standardDepartments = [
    'Admin & Technical',
    'Front Office',
    'Designers',
    'Cost Managers',
    'Production & Factory',
    'Accounts & Finance',
    'Operations & Site'
  ];

  // Default fallback designation groups
  const defaultDesignationGroups = [
    {
      group: 'Admin & Technical',
      options: ['Developer', 'System Admin', 'Managing Director & System Head', 'System Head']
    },
    {
      group: 'Front Office',
      options: ['Front Office Manager']
    },
    {
      group: 'Designers',
      options: ['Signage Designer', 'Interior & Exterior Designer']
    },
    {
      group: 'Cost Managers',
      options: ['Material Cost Manager', 'Material Sourcing Manager']
    }
  ];

  // Computed designation groups dynamically aggregated from backend catalog
  const designationGroups = React.useMemo(() => {
    if (!designations || designations.length === 0) {
      return defaultDesignationGroups;
    }

    const map = new Map();
    designations.forEach(d => {
      const dept = d.department || 'Admin & Technical';
      if (!map.has(dept)) {
        map.set(dept, new Set());
      }
      map.get(dept).add(d.title);
    });

    const result = [];
    map.forEach((opts, grp) => {
      result.push({
        group: grp,
        options: Array.from(opts)
      });
    });

    return result;
  }, [designations]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setDesignation('Signage Designer');
    setPhone('');
    setEmail('');
    setPassword('');
    setIsCustomDesignation(false);
    setCustomDesignationTitle('');
    setCustomDesignationDept('Designers');
    setSaveToCatalog(true);
    setEditingRoleId(null);
    setRoleTitle('');
    setRoleDept('Designers');
    setError('');
  };

  const fetchEmployees = async () => {
    try {
      setLoading(true);
      const res = await axios.get('/api/auth/employees');
      setEmployees(res.data || []);
    } catch (err) {
      console.error('Fetch employees error:', err);
      setError('Failed to fetch employee list.');
    } finally {
      setLoading(false);
    }
  };

  const fetchDesignations = async () => {
    try {
      const res = await axios.get('/api/auth/designations');
      setDesignations(res.data || []);
    } catch (err) {
      console.error('Fetch designations error:', err);
    }
  };

  // SMTP Config State
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [smtpStatus, setSmtpStatus] = useState({ configured: false, smtpUser: '', smtpPassMasked: '' });
  const [savingSmtp, setSavingSmtp] = useState(false);

  const fetchSmtpConfig = async () => {
    try {
      const res = await axios.get('/api/auth/smtp-config');
      setSmtpStatus(res.data);
      if (res.data.smtpUser) {
        setSmtpUser(res.data.smtpUser);
      }
    } catch (err) {
      console.error('Fetch SMTP status error:', err);
    }
  };

  const handleSaveSmtp = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');
    if (!smtpUser.trim() || !smtpPass.trim()) {
      setError('Please enter your Gmail Address and 16-letter App Password.');
      return;
    }

    try {
      setSavingSmtp(true);
      const res = await axios.post('/api/auth/smtp-config', {
        smtpHost: 'smtp.gmail.com',
        smtpPort: 587,
        smtpUser,
        smtpPass
      });
      setSuccessMessage(res.data.message || 'Gmail SMTP Configured Successfully!');
      showToast?.('Gmail Email OTP Setup Configured & Verified! ');
      fetchSmtpConfig();
    } catch (err) {
      console.error('Save SMTP error:', err);
      setError(err.response?.data?.error || 'Failed to verify SMTP credentials. Please check your Gmail address and 16-letter App Password.');
    } finally {
      setSavingSmtp(false);
    }
  };

  const isDeveloper = currentUser && (
    currentUser.designation === 'Developer' ||
    currentUser.designation?.toLowerCase().includes('developer')
  );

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

  useEffect(() => {
    if (isOpen) {
      fetchEmployees();
      fetchDesignations();
      if (isDeveloper) {
        fetchSmtpConfig();
      }
      setError('');
      setSuccessMessage('');
      resetForm();
      if (activeTab === 'smtp' && !isDeveloper) {
        setActiveTab('list');
      }
    }
  }, [isOpen, currentUser]);

  if (!isOpen) return null;

  const handleRegisterStaff = async (e) => {
    e.preventDefault();
    if (!name.trim() || !password) {
      setError('Staff Name and Password are required.');
      return;
    }

    if (!phone.trim() && !email.trim()) {
      setError('Mobile Number or Email Address is required for security verification.');
      return;
    }

    let finalDesignation = designation;
    let finalDepartment = undefined;

    if (isCustomDesignation) {
      if (!customDesignationTitle.trim()) {
        setError('Please enter the custom designation name.');
        return;
      }
      finalDesignation = customDesignationTitle.trim();
      finalDepartment = customDesignationDept;

      if (saveToCatalog) {
        try {
          await axios.post('/api/auth/designations', {
            title: finalDesignation,
            department: finalDepartment
          });
          fetchDesignations();
        } catch (dErr) {
          console.warn('Note on saving designation:', dErr);
        }
      }
    } else {
      const match = designations.find(d => d.title.toLowerCase() === finalDesignation.toLowerCase());
      if (match && match.department) {
        finalDepartment = match.department;
      }
    }

    try {
      setLoading(true);
      setError('');
      setSuccessMessage('');
      await axios.post('/api/auth/register', {
        name: name.trim(),
        designation: finalDesignation,
        department: finalDepartment,
        phone: phone.trim(),
        email: email.trim(),
        password
      });

      setSuccessMessage(`Employee account "${name.trim()}" created successfully!`);
      showToast?.(`Staff account "${name.trim()}" created! `);
      resetForm();
      fetchEmployees();
      fetchDesignations();
      onStaffUpdated?.();
      setActiveTab('list');
    } catch (err) {
      console.error('Create staff error:', err);
      setError(err.response?.data?.error || 'Failed to create employee account.');
    } finally {
      setLoading(false);
    }
  };

  const handleStartEdit = (emp) => {
    setEditingId(emp.id);
    setName(emp.name || '');
    setPhone(emp.phone || '');
    setEmail(emp.email || '');
    setPassword('');
    setError('');
    setSuccessMessage('');

    const currentDesig = emp.designation || 'Signage Designer';
    const exists = designations.some(d => d.title.toLowerCase() === currentDesig.toLowerCase());
    if (exists) {
      setDesignation(currentDesig);
      setIsCustomDesignation(false);
    } else {
      setIsCustomDesignation(true);
      setCustomDesignationTitle(currentDesig);
      setCustomDesignationDept(emp.department || 'Designers');
    }

    setActiveTab('edit');
  };

  const handleUpdateStaff = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Staff Name is required.');
      return;
    }

    let finalDesignation = designation;
    let finalDepartment = undefined;

    if (isCustomDesignation) {
      if (!customDesignationTitle.trim()) {
        setError('Please enter the custom designation name.');
        return;
      }
      finalDesignation = customDesignationTitle.trim();
      finalDepartment = customDesignationDept;

      if (saveToCatalog) {
        try {
          await axios.post('/api/auth/designations', {
            title: finalDesignation,
            department: finalDepartment
          });
          fetchDesignations();
        } catch (dErr) {
          console.warn('Note on saving designation:', dErr);
        }
      }
    } else {
      const match = designations.find(d => d.title.toLowerCase() === finalDesignation.toLowerCase());
      if (match && match.department) {
        finalDepartment = match.department;
      }
    }

    try {
      setLoading(true);
      setError('');
      setSuccessMessage('');
      await axios.put(`/api/auth/employees/${editingId}`, {
        name: name.trim(),
        designation: finalDesignation,
        department: finalDepartment,
        phone: phone.trim(),
        email: email.trim(),
        password: password.trim() || undefined
      });

      setSuccessMessage(`Employee profile "${name.trim()}" updated successfully!`);
      showToast?.(`Staff profile "${name.trim()}" updated! `);
      resetForm();
      fetchEmployees();
      fetchDesignations();
      onStaffUpdated?.();
      setActiveTab('list');
    } catch (err) {
      console.error('Update staff error:', err);
      setError(err.response?.data?.error || 'Failed to update employee profile.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteStaff = async (id, staffName) => {
    const isConfirmed = await confirm({
      title: `Delete Staff Account "${staffName}"?`,
      message: `Are you sure you want to permanently delete the staff account for "${staffName}"?`,
      confirmText: 'Yes, Delete',
      cancelText: 'Cancel',
      type: 'danger',
      icon: 'trash'
    });
    if (!isConfirmed) return;

    try {
      setLoading(true);
      await axios.delete(`/api/auth/employees/${id}`);
      showToast?.(`Employee account "${staffName}" deleted.`);
      fetchEmployees();
      onStaffUpdated?.();
    } catch (err) {
      console.error('Delete staff error:', err);
      setError('Failed to delete employee account.');
    } finally {
      setLoading(false);
    }
  };

  // Designation / Role CRUD Handlers
  const handleSaveRole = async (e) => {
    e.preventDefault();
    if (!roleTitle.trim()) {
      setError('Designation title is required.');
      return;
    }

    try {
      setRoleLoading(true);
      setError('');
      if (editingRoleId) {
        await axios.put(`/api/auth/designations/${editingRoleId}`, {
          title: roleTitle.trim(),
          department: roleDept
        });
        showToast?.(`Designation "${roleTitle.trim()}" updated successfully!`);
      } else {
        await axios.post('/api/auth/designations', {
          title: roleTitle.trim(),
          department: roleDept
        });
        showToast?.(`Designation "${roleTitle.trim()}" added to library! `);
      }
      setRoleTitle('');
      setEditingRoleId(null);
      fetchDesignations();
      fetchEmployees();
      onStaffUpdated?.();
    } catch (err) {
      console.error('Save designation error:', err);
      setError(err.response?.data?.error || 'Failed to save designation.');
    } finally {
      setRoleLoading(false);
    }
  };

  const handleStartEditRole = (item) => {
    setEditingRoleId(item.id);
    setRoleTitle(item.title);
    setRoleDept(item.department || 'Designers');
    setError('');
  };

  const handleDeleteRole = async (item) => {
    if (!item.id) {
      setError(`Cannot delete active designation directly. Update assigned employees first.`);
      return;
    }
    const isConfirmed = await confirm({
      title: `Delete Designation "${item.title}"?`,
      message: `Are you sure you want to delete designation "${item.title}" from the library?`,
      confirmText: 'Yes, Delete',
      cancelText: 'Cancel',
      type: 'danger',
      icon: 'trash'
    });
    if (!isConfirmed) return;

    try {
      setRoleLoading(true);
      await axios.delete(`/api/auth/designations/${item.id}`);
      showToast?.(`Designation "${item.title}" removed.`);
      fetchDesignations();
    } catch (err) {
      console.error('Delete designation error:', err);
      setError(err.response?.data?.error || 'Failed to delete designation.');
    } finally {
      setRoleLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 relative space-y-4 max-h-[90vh] flex flex-col">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Company Staff & Employee Accounts
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Authorized Admin & Front Office Account Management
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Controls */}
        <div className="flex items-center justify-between gap-3 shrink-0 flex-wrap">
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 flex-wrap">
            <button
              onClick={() => { setActiveTab('list'); resetForm(); }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'list'
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Registered Accounts ({employees.length})</span>
            </button>

            {isFrontOfficeOrAdmin && (
              <>
                <button
                  onClick={() => { setActiveTab('add'); resetForm(); }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'add'
                      ? 'bg-amber-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Add New Employee</span>
                </button>

                <button
                  onClick={() => { setActiveTab('roles'); resetForm(); }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'roles'
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Briefcase className="w-3.5 h-3.5" />
                  <span>Manage Roles & Designations</span>
                </button>

                {isDeveloper && (
                  <button
                    onClick={() => { setActiveTab('smtp'); resetForm(); }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                      activeTab === 'smtp'
                        ? 'bg-rose-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Email OTP Setup</span>
                    {smtpStatus.configured && (
                      <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse"></span>
                    )}
                  </button>
                )}
              </>
            )}

            {activeTab === 'edit' && (
              <span className="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-500 text-white shadow-sm flex items-center gap-1.5">
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit Profile</span>
              </span>
            )}
          </div>

          <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/20">
            Role: {currentUser?.designation}
          </span>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/80 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold shrink-0">
            {error}
          </div>
        )}

        {successMessage && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/80 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-xs font-semibold flex items-center gap-1.5 shrink-0">
            <CheckCircle2 className="w-4 h-4 text-amber-600" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto pr-1">
          {activeTab === 'list' && (
            <div className="space-y-3">
              {employees.length === 0 ? (
                <div className="p-8 text-center text-slate-400 text-xs font-medium">
                  No employee accounts created yet. Click "Add New Employee" to register staff.
                </div>
              ) : (
                employees.map(emp => (
                  <div key={emp.id} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-slate-900 dark:text-white text-sm">{emp.name}</span>
                        <span className="font-bold text-amber-700 dark:text-amber-300 px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/20 text-[10px]">
                          {emp.designation}
                        </span>
                        <span className="text-[10px] text-slate-400 px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800">
                          {emp.department}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                        {emp.phone && <span className="flex items-center gap-1"><Phone className="w-3 h-3 text-slate-400" /> {emp.phone}</span>}
                        {emp.email && <span className="flex items-center gap-1"><Mail className="w-3 h-3 text-slate-400" /> {emp.email}</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      {(isFrontOfficeOrAdmin || emp.name === currentUser?.name) && (
                        <button
                          onClick={() => handleStartEdit(emp)}
                          className="p-2 rounded-xl text-slate-400 hover:text-amber-600 hover:bg-amber-500/10 transition cursor-pointer"
                          title="Edit Employee Profile & Details"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      )}

                      {isFrontOfficeOrAdmin && emp.name !== currentUser?.name && (
                        <button
                          onClick={() => handleDeleteStaff(emp.id, emp.name)}
                          className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 transition cursor-pointer"
                          title="Delete Employee Account"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB: MANAGE ROLES & DESIGNATIONS */}
          {activeTab === 'roles' && isFrontOfficeOrAdmin && (
            <div className="space-y-5 p-1">
              {/* Add / Edit Designation Form */}
              <form onSubmit={handleSaveRole} className="p-4 rounded-2xl bg-purple-500/5 border border-purple-500/20 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-purple-900 dark:text-purple-300 flex items-center gap-1.5">
                    <Briefcase className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    {editingRoleId ? 'Edit Designation / Role' : 'Add New Designation / Role'}
                  </span>
                  {editingRoleId && (
                    <button
                      type="button"
                      onClick={() => { setEditingRoleId(null); setRoleTitle(''); }}
                      className="text-[11px] font-bold text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Role / Designation Title <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={roleTitle}
                      onChange={(e) => setRoleTitle(e.target.value)}
                      placeholder="e.g. 3D Architectural Visualizer"
                      className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-purple-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Department Group <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={roleDept}
                      onChange={(e) => setRoleDept(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-purple-500 outline-none cursor-pointer"
                    >
                      {standardDepartments.map(dept => (
                        <option key={dept} value={dept}>{dept}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={roleLoading}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-bold shadow-md shadow-purple-600/20 transition cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{editingRoleId ? 'Update Designation' : 'Add Designation to Library'}</span>
                  </button>
                </div>
              </form>

              {/* Designations Catalog List Grouped by Department */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Tag className="w-4 h-4 text-amber-600" />
                    Active Roles Library ({designations.length})
                  </h3>
                </div>

                <div className="space-y-3">
                  {designationGroups.map(grp => (
                    <div key={grp.group} className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                        {grp.group} ({grp.options.length})
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {grp.options.map(opt => {
                          const record = designations.find(d => d.title.toLowerCase() === opt.toLowerCase());
                          return (
                            <div
                              key={opt}
                              className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center gap-2 shadow-xs group"
                            >
                              <span>{opt}</span>
                              {record && record.id && (
                                <div className="flex items-center gap-1 opacity-60 group-hover:opacity-100 transition">
                                  <button
                                    onClick={() => handleStartEditRole(record)}
                                    className="p-1 hover:text-purple-600 rounded transition cursor-pointer"
                                    title="Edit Designation"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteRole(record)}
                                    className="p-1 hover:text-rose-600 rounded transition cursor-pointer"
                                    title="Delete Designation"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ADD EMPLOYEE FORM */}
          {activeTab === 'add' && isFrontOfficeOrAdmin && (
            <form onSubmit={handleRegisterStaff} autoComplete="off" className="space-y-4 p-1">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Full Employee Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  autoComplete="off"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Sreelakshmi R"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 outline-none"
                />
              </div>

              {/* Designation Selection with Custom Designation Toggle */}
              <div className="space-y-2 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Designation / Role <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomDesignation(!isCustomDesignation);
                      setError('');
                    }}
                    className="text-[11px] font-extrabold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    {isCustomDesignation ? '← Select from Pre-saved Roles' : '+ Add Custom Designation'}
                  </button>
                </div>

                {!isCustomDesignation ? (
                  <select
                    value={designation}
                    onChange={(e) => {
                      if (e.target.value === '__NEW_CUSTOM__') {
                        setIsCustomDesignation(true);
                      } else {
                        setDesignation(e.target.value);
                      }
                    }}
                    className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 outline-none cursor-pointer"
                  >
                    {designationGroups.map(grp => (
                      <optgroup key={grp.group} label={`-- ${grp.group} --`}>
                        {grp.options.map(opt => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </optgroup>
                    ))}
                    <option value="__NEW_CUSTOM__" className="text-amber-600 font-bold">+ Add Custom Designation...</option>
                  </select>
                ) : (
                  <div className="space-y-3 pt-1">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                          Custom Designation Title <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={customDesignationTitle}
                          onChange={(e) => setCustomDesignationTitle(e.target.value)}
                          placeholder="e.g. Senior CNC Programmer"
                          className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                          Department
                        </label>
                        <select
                          value={customDesignationDept}
                          onChange={(e) => setCustomDesignationDept(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 outline-none cursor-pointer"
                        >
                          {standardDepartments.map(dept => (
                            <option key={dept} value={dept}>{dept}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={saveToCatalog}
                        onChange={(e) => setSaveToCatalog(e.target.checked)}
                        className="rounded text-amber-600 focus:ring-amber-500 w-4 h-4 cursor-pointer"
                      />
                      <span>Save this designation to company roles library for future staff accounts</span>
                    </label>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Mobile Phone Number <span className="text-amber-500">* (For Verification)</span>
                  </label>
                  <input
                    type="tel"
                    autoComplete="off"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. +91 98470 12345"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Email Address <span className="text-amber-500">* (For OTP Delivery)</span>
                  </label>
                  <input
                    type="email"
                    autoComplete="off"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="e.g. staff@company.com"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Initial Password <span className="text-rose-500">*</span>
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Set initial staff password"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => { setActiveTab('list'); resetForm(); }}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-xs font-bold shadow-md shadow-amber-600/20 disabled:opacity-50 cursor-pointer"
                >
                  {loading ? 'Creating...' : 'Register Employee Account'}
                </button>
              </div>
            </form>
          )}

          {/* EDIT EMPLOYEE FORM */}
          {activeTab === 'edit' && (
            <form onSubmit={handleUpdateStaff} autoComplete="off" className="space-y-4 p-1">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Staff Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  autoComplete="off"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Staff Full Name"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 outline-none"
                />
              </div>

              {/* Designation Selection with Custom Option */}
              <div className="space-y-2 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Designation / Role <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomDesignation(!isCustomDesignation);
                      setError('');
                    }}
                    className="text-[11px] font-extrabold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    {isCustomDesignation ? '← Select from Pre-saved Roles' : '+ Custom / Edit Designation'}
                  </button>
                </div>

                {!isCustomDesignation ? (
                  <select
                    value={designation}
                    onChange={(e) => {
                      if (e.target.value === '__NEW_CUSTOM__') {
                        setIsCustomDesignation(true);
                      } else {
                        setDesignation(e.target.value);
                      }
                    }}
                    className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 outline-none cursor-pointer"
                  >
                    {designationGroups.map(grp => (
                      <optgroup key={grp.group} label={`-- ${grp.group} --`}>
                        {grp.options.map(opt => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </optgroup>
                    ))}
                    <option value="__NEW_CUSTOM__" className="text-amber-600 font-bold">+ Add Custom Designation...</option>
                  </select>
                ) : (
                  <div className="space-y-3 pt-1">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                          Designation Title <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={customDesignationTitle}
                          onChange={(e) => setCustomDesignationTitle(e.target.value)}
                          placeholder="e.g. Project Lead / Cost Specialist"
                          className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                          Department
                        </label>
                        <select
                          value={customDesignationDept}
                          onChange={(e) => setCustomDesignationDept(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 outline-none cursor-pointer"
                        >
                          {standardDepartments.map(dept => (
                            <option key={dept} value={dept}>{dept}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={saveToCatalog}
                        onChange={(e) => setSaveToCatalog(e.target.checked)}
                        className="rounded text-amber-600 focus:ring-amber-500 w-4 h-4 cursor-pointer"
                      />
                      <span>Save this designation to company roles library for future staff accounts</span>
                    </label>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Mobile Phone Number
                  </label>
                  <input
                    type="tel"
                    autoComplete="off"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98470 12345"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Email Address
                  </label>
                  <input
                    type="email"
                    autoComplete="off"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="staff@company.com"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Update Password <span className="text-slate-400 font-normal">(Leave blank to keep existing password)</span>
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter new password to change"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => { setActiveTab('list'); resetForm(); }}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-xs font-bold shadow-md shadow-amber-600/20 disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{loading ? 'Saving...' : 'Save Profile Changes'}</span>
                </button>
              </div>
            </form>
          )}

          {activeTab === 'smtp' && isDeveloper && (
            <form onSubmit={handleSaveSmtp} className="space-y-4">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-rose-500" />
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white">Gmail SMTP Outbound Server Status</span>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-black ${
                    smtpStatus.configured ? 'bg-amber-500/10 text-amber-600 border border-amber-500/20' : 'bg-amber-500/10 text-amber-600 border border-amber-500/20'
                  }`}>
                    {smtpStatus.configured ? '● LIVE SMTP ACTIVE' : '○ PENDING CONFIGURATION'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Enter your company Gmail address and 16-letter App Password below to send 6-digit Security OTP codes directly to employees' email inboxes during login and password resets.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Sender Gmail Address (SMTP_USER) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={smtpUser}
                  onChange={(e) => setSmtpUser(e.target.value)}
                  placeholder="your-company@gmail.com"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-rose-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  16-Letter Gmail App Password (SMTP_PASS) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="password"
                  required
                  value={smtpPass}
                  onChange={(e) => setSmtpPass(e.target.value)}
                  placeholder="Enter 16-letter app password (e.g. abcd efgh ijkl mnop)"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-semibold focus:border-rose-500 outline-none"
                />
              </div>

              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-slate-700 dark:text-slate-300 text-[11px] space-y-1">
                <div className="font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                  <span>How to generate a 16-letter Gmail App Password:</span>
                </div>
                <ol className="list-decimal list-inside space-y-0.5 text-slate-600 dark:text-slate-400 font-medium">
                  <li>Open Google Account Security: <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer" className="text-amber-600 underline font-bold">https://myaccount.google.com/apppasswords</a></li>
                  <li>Sign in with your sender Gmail account.</li>
                  <li>Enter an App Name (e.g., <strong>Quotation System</strong>) and click <strong>Create</strong>.</li>
                  <li>Copy the 16-letter code generated by Google and paste it above!</li>
                </ol>
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => { setActiveTab('list'); resetForm(); }}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSmtp}
                  className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 text-white text-xs font-bold shadow-md shadow-rose-600/20 disabled:opacity-50 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{savingSmtp ? 'Verifying & Sending Test OTP...' : 'Save & Verify Email OTP Connection'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
