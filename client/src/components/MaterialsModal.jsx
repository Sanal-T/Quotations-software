import React, { useState } from 'react';
import { X, Plus, Trash2, Edit2, Check, Database, Sparkles } from 'lucide-react';
import axios from 'axios';
import { useDialog } from '../context/DialogContext';

export default function MaterialsModal({ isOpen, onClose, materials, onRefreshMaterials }) {
  const { confirm } = useDialog();
  const [editingId, setEditingId] = useState(null);
  const [editRate, setEditRate] = useState('');
  const [editUnit, setEditUnit] = useState('');
  const [newMat, setNewMat] = useState({ name: '', unit: 'SQFT', default_rate: '', category: 'Substrate' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleStartEdit = (mat) => {
    setEditingId(mat.id);
    setEditRate(mat.default_rate);
    setEditUnit(mat.unit);
  };

  const handleSaveEdit = async (mat) => {
    try {
      setLoading(true);
      await axios.put(`/api/materials/${mat.id}`, {
        name: mat.name,
        unit: editUnit,
        default_rate: parseFloat(editRate),
        category: mat.category
      });
      setEditingId(null);
      onRefreshMaterials();
    } catch (err) {
      console.error('Update material failed:', err);
      setError('Failed to update material rate.');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    const isConfirmed = await confirm({
      title: 'Delete Material?',
      message: 'Are you sure you want to delete this material from the master catalog?',
      confirmText: 'Yes, Delete',
      cancelText: 'Cancel',
      type: 'danger',
      icon: 'trash'
    });
    if (!isConfirmed) return;
    try {
      setLoading(true);
      await axios.delete(`/api/materials/${id}`);
      onRefreshMaterials();
    } catch (err) {
      console.error('Delete material failed:', err);
      setError('Failed to delete material.');
    } finally {
      setLoading(false);
    }
  };

  const handleAddMaterial = async (e) => {
    e.preventDefault();
    if (!newMat.name || !newMat.default_rate) {
      setError('Material Name and Default Rate are required.');
      return;
    }

    try {
      setLoading(true);
      setError('');
      await axios.post('/api/materials', {
        name: newMat.name,
        unit: newMat.unit,
        default_rate: parseFloat(newMat.default_rate),
        category: newMat.category
      });
      setNewMat({ name: '', unit: 'SQFT', default_rate: '', category: 'Substrate' });
      onRefreshMaterials();
    } catch (err) {
      console.error('Add material failed:', err);
      setError(err.response?.data?.error || 'Failed to add new material.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl w-full max-w-4xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden transition-colors">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Materials & Default Rates Master Catalog</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Manage standard rate list for auto-completion in quote grid</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Add New Material Form */}
        <form onSubmit={handleAddMaterial} className="p-4 bg-slate-100 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">Material Name</label>
            <input
              type="text"
              value={newMat.name}
              onChange={(e) => setNewMat({ ...newMat, name: e.target.value })}
              placeholder="e.g. Polycarbonate Sheet 6mm"
              className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs focus:border-amber-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">Unit</label>
            <select
              value={newMat.unit}
              onChange={(e) => setNewMat({ ...newMat, unit: e.target.value })}
              className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-300 text-xs focus:border-amber-500 outline-none"
            >
              <option value="SQFT">SQFT</option>
              <option value="PCS">PCS</option>
              <option value="RFT">RFT</option>
              <option value="Bottle">Bottle</option>
              <option value="Tube">Tube</option>
              <option value="Can">Can</option>
              <option value="KG">KG</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">Default Rate (₹)</label>
            <input
              type="number"
              step="0.5"
              value={newMat.default_rate}
              onChange={(e) => setNewMat({ ...newMat, default_rate: e.target.value })}
              placeholder="150"
              className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-amber-600 dark:text-amber-300 font-mono text-xs focus:border-amber-500 outline-none font-semibold"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex items-center justify-center gap-1 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold shadow-md shadow-amber-600/20 transition disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>Add Item</span>
          </button>
        </form>

        {error && (
          <div className="px-6 py-2 bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 text-xs font-medium border-b border-rose-200 dark:border-rose-800">
            {error}
          </div>
        )}

        {/* Materials Table List */}
        <div className="overflow-y-auto flex-1 p-6">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800">
                <th className="p-3">Material Name</th>
                <th className="p-3 w-28 text-center">Unit</th>
                <th className="p-3 w-32 text-right">Default Rate (₹)</th>
                <th className="p-3 w-24 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
              {materials.map((mat) => (
                <tr key={mat.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition">
                  <td className="p-3 font-semibold text-slate-900 dark:text-white">{mat.name}</td>

                  <td className="p-3 text-center">
                    {editingId === mat.id ? (
                      <select
                        value={editUnit}
                        onChange={(e) => setEditUnit(e.target.value)}
                        className="px-2 py-1 rounded bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                      >
                        <option value="SQFT">SQFT</option>
                        <option value="PCS">PCS</option>
                        <option value="RFT">RFT</option>
                        <option value="Bottle">Bottle</option>
                        <option value="Tube">Tube</option>
                        <option value="Can">Can</option>
                      </select>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-[11px]">
                        {mat.unit}
                      </span>
                    )}
                  </td>

                  <td className="p-3 text-right font-mono font-bold text-amber-600 dark:text-amber-300">
                    {editingId === mat.id ? (
                      <input
                        type="number"
                        step="0.5"
                        value={editRate}
                        onChange={(e) => setEditRate(e.target.value)}
                        className="w-24 px-2 py-1 rounded bg-white dark:bg-slate-950 border border-amber-500 text-right text-xs text-amber-600 dark:text-amber-300 font-mono"
                      />
                    ) : (
                      `₹${mat.default_rate}`
                    )}
                  </td>

                  <td className="p-3 text-center">
                    {editingId === mat.id ? (
                      <button
                        onClick={() => handleSaveEdit(mat)}
                        className="p-1.5 rounded text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
                        title="Save Rate"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    ) : (
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => handleStartEdit(mat)}
                          className="p-1.5 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white"
                          title="Edit Rate"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(mat.id)}
                          className="p-1.5 rounded text-slate-400 hover:text-rose-500"
                          title="Delete Material"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold"
          >
            Close Catalog
          </button>
        </div>
      </div>
    </div>
  );
}
