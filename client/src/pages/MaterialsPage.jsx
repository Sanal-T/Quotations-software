import React, { useState, useEffect } from 'react';
import { Database, Plus, Search, Trash2, Edit3, Check, ArrowLeft, RefreshCw, Layers } from 'lucide-react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

export default function MaterialsPage() {
  const navigate = useNavigate();
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');

  // New Item State
  const [newName, setNewName] = useState('');
  const [newUnit, setNewUnit] = useState('SQFT');
  const [newRate, setNewRate] = useState('');
  const [newCategory, setNewCategory] = useState('General');
  const [error, setError] = useState('');

  // Editing Row State
  const [editingId, setEditingId] = useState(null);
  const [editRate, setEditRate] = useState('');

  const fetchMaterials = async () => {
    try {
      setLoading(true);
      const res = await axios.get('/api/materials');
      setMaterials(res.data || []);
    } catch (err) {
      console.error('Fetch materials error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMaterials();
  }, []);

  const handleAddMaterial = async (e) => {
    e.preventDefault();
    if (!newName.trim() || !newRate) {
      setError('Material Name and Default Rate are required.');
      return;
    }

    try {
      setError('');
      await axios.post('/api/materials', {
        name: newName.trim(),
        unit: newUnit,
        default_rate: parseFloat(newRate),
        category: newCategory
      });
      setNewName('');
      setNewRate('');
      fetchMaterials();
    } catch (err) {
      console.error('Add material error:', err);
      setError(err.response?.data?.error || 'Failed to add material.');
    }
  };

  const handleSaveRate = async (id) => {
    try {
      await axios.put(`/api/materials/${id}`, {
        default_rate: parseFloat(editRate)
      });
      setEditingId(null);
      fetchMaterials();
    } catch (err) {
      console.error('Update rate error:', err);
      alert('Failed to update rate.');
    }
  };

  const handleDeleteMaterial = async (id) => {
    if (!window.confirm('Delete this material from master catalog?')) return;
    try {
      await axios.delete(`/api/materials/${id}`);
      fetchMaterials();
    } catch (err) {
      console.error('Delete material error:', err);
      alert('Failed to delete material.');
    }
  };

  const categories = ['ALL', ...Array.from(new Set(materials.map(m => m.category || 'General')))];

  const filteredMaterials = materials.filter(m => {
    const matchesSearch = (m.name || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCat = selectedCategory === 'ALL' || m.category === selectedCategory;
    return matchesSearch && matchesCat;
  });

  return (
    <div className="space-y-8 animate-fadeIn w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/dashboard')}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Database className="w-6 h-6 text-teal-600 dark:text-teal-400" />
              Materials Master Catalog Administration
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Manage standardized material items, unit specifications, and default pricing rates.
            </p>
          </div>
        </div>

        <button
          onClick={fetchMaterials}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Refresh List</span>
        </button>
      </div>

      {/* Add New Material Form */}
      <div className="bg-white dark:bg-slate-800/90 p-6 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-md space-y-4">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Plus className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          Add New Master Material Item
        </h2>

        {error && <p className="text-xs text-rose-500 font-semibold">{error}</p>}

        <form onSubmit={handleAddMaterial} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
          <div className="md:col-span-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Material Name (e.g. Acrylic Sheet 8mm)"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white outline-none focus:border-teal-500"
            />
          </div>

          <div>
            <select
              value={newUnit}
              onChange={(e) => setNewUnit(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white outline-none"
            >
              <option value="SQFT">SQFT</option>
              <option value="PCS">PCS</option>
              <option value="Meter">Meter</option>
              <option value="RFT">RFT</option>
              <option value="Tube">Tube</option>
              <option value="Bottle">Bottle</option>
              <option value="JOB">JOB</option>
            </select>
          </div>

          <div>
            <input
              type="number"
              step="0.5"
              value={newRate}
              onChange={(e) => setNewRate(e.target.value)}
              placeholder="Default Rate (₹)"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white outline-none focus:border-teal-500"
            />
          </div>

          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs shadow-md shadow-teal-600/20 transition"
          >
            Add Material
          </button>
        </form>
      </div>

      {/* Material Master Table */}
      <div className="bg-white dark:bg-slate-800/90 p-6 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-md space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative min-w-[240px]">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search material items..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white outline-none"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Category:</span>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {categories.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-950/80 text-slate-700 dark:text-slate-300 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-700">
                <th className="p-3 w-12 text-center">#</th>
                <th className="p-3">MATERIAL NAME</th>
                <th className="p-3">UNIT</th>
                <th className="p-3">CATEGORY</th>
                <th className="p-3 text-right">DEFAULT RATE (₹)</th>
                <th className="p-3 w-28 text-center">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
              {loading ? (
                <tr>
                  <td colSpan="6" className="p-8 text-center text-slate-400">Loading catalog...</td>
                </tr>
              ) : filteredMaterials.map((m, idx) => (
                <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="p-3 text-center text-slate-500 font-mono">{idx + 1}</td>
                  <td className="p-3 font-bold">{m.name}</td>
                  <td className="p-3 font-mono">{m.unit}</td>
                  <td className="p-3 text-xs text-slate-500">{m.category || 'General'}</td>
                  <td className="p-3 text-right font-mono font-bold text-amber-600 dark:text-amber-400">
                    {editingId === m.id ? (
                      <input
                        type="number"
                        step="0.5"
                        value={editRate}
                        onChange={(e) => setEditRate(e.target.value)}
                        className="w-24 px-2 py-1 bg-amber-50 text-slate-900 border border-amber-400 rounded text-right font-mono text-xs"
                      />
                    ) : (
                      `₹${(m.default_rate || 0).toLocaleString()}`
                    )}
                  </td>
                  <td className="p-3 text-center">
                    <div className="flex items-center justify-center gap-1">
                      {editingId === m.id ? (
                        <button onClick={() => handleSaveRate(m.id)} className="p-1 text-emerald-600 hover:bg-emerald-50 rounded">
                          <Check className="w-4 h-4" />
                        </button>
                      ) : (
                        <button onClick={() => { setEditingId(m.id); setEditRate(m.default_rate); }} className="p-1 text-slate-400 hover:text-teal-600 rounded">
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button onClick={() => handleDeleteMaterial(m.id)} className="p-1 text-slate-400 hover:text-rose-500 rounded">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
