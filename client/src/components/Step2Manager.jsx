import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calculator,
  Percent,
  Sliders,
  DollarSign,
  Receipt,
  ArrowRight,
  ArrowLeft,
  Wrench,
  Truck,
  UserCheck,
  Shield,
  HelpCircle,
  TrendingUp,
  Layers,
  Send,
  Plus,
  Trash2,
  Copy,
  Edit3,
  Check,
  X
} from 'lucide-react';
import axios from 'axios';
import ExportButtons from './ExportButtons';
import SearchableSelect from './SearchableSelect';

export default function Step2Manager({
  quoteData,
  updateQuoteData,
  materialsList = [],
  onNextStep,
  onPrevStep
}) {
  const navigate = useNavigate();

  // New Custom Labor Charge Modal / Form State
  const [newLaborName, setNewLaborName] = useState('');
  const [newLaborAmount, setNewLaborAmount] = useState('');
  const [showAddLaborInput, setShowAddLaborInput] = useState(false);

  // 1. MAIN MATERIAL ITEM HANDLERS (ADD, EDIT, DELETE)
  const handleMaterialChange = (index, field, value) => {
    const updatedItems = [...(quoteData.material_items || [])];
    const currentItem = { ...updatedItems[index], [field]: value };

    // If material name changes, auto-populate default rate and unit
    if (field === 'name' && materialsList.length > 0) {
      const matched = materialsList.find(m => m.name === value);
      if (matched) {
        currentItem.rate = matched.default_rate;
        currentItem.unit = matched.unit;
      }
    }

    const w = parseFloat(currentItem.width) || 0;
    const h = parseFloat(currentItem.height) || 0;
    const rate = parseFloat(currentItem.rate) || 0;
    const isDimensionBased = currentItem.unit === 'SQFT' || !currentItem.unit;

    if (isDimensionBased) {
      if (w > 0 && h > 0) {
        currentItem.sqft = Number((w * h).toFixed(2));
      } else if (field === 'sqft') {
        currentItem.sqft = parseFloat(value) || 0;
      }
    } else {
      currentItem.sqft = parseFloat(currentItem.quantity || currentItem.sqft) || 1;
    }

    const qty = parseFloat(currentItem.sqft) || 0;
    currentItem.total = Number((qty * rate).toFixed(2));
    updatedItems[index] = currentItem;

    updateQuoteData({ material_items: updatedItems });
  };

  const handleAddMaterialRow = () => {
    const defaultMaterial = materialsList[0] || { name: '2 mm led special 040', default_rate: 125, unit: 'SQFT' };
    const newItem = {
      id: Date.now(),
      name: defaultMaterial.name,
      description: '',
      width: 4,
      height: 2,
      sqft: 8,
      unit: defaultMaterial.unit,
      rate: defaultMaterial.default_rate,
      total: Number((8 * defaultMaterial.default_rate).toFixed(2))
    };
    updateQuoteData({ material_items: [...(quoteData.material_items || []), newItem] });
  };

  const handleDeleteMaterialRow = (index) => {
    const updated = (quoteData.material_items || []).filter((_, i) => i !== index);
    updateQuoteData({ material_items: updated });
  };

  const handleDuplicateMaterialRow = (index) => {
    const itemToCopy = quoteData.material_items[index];
    const newItem = { ...itemToCopy, id: Date.now() };
    const updated = [...quoteData.material_items];
    updated.splice(index + 1, 0, newItem);
    updateQuoteData({ material_items: updated });
  };

  // 2. TAXABLE PROCESSING & LABOR CHARGE HANDLERS (ADD, EDIT, DELETE)
  const handleExpenseAmountChange = (key, val) => {
    const numVal = parseFloat(val) || 0;
    const updatedExpenses = {
      ...(quoteData.expenses || {}),
      [key]: numVal
    };
    updateQuoteData({ expenses: updatedExpenses });
  };

  const handleAddCustomLabor = (e) => {
    e.preventDefault();
    if (!newLaborName.trim()) return;

    const formattedKey = newLaborName.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
    const amt = parseFloat(newLaborAmount) || 0;

    const updatedExpenses = {
      ...(quoteData.expenses || {}),
      [formattedKey]: amt
    };

    updateQuoteData({ expenses: updatedExpenses });
    setNewLaborName('');
    setNewLaborAmount('');
    setShowAddLaborInput(false);
  };

  const handleDeleteLaborRow = (key) => {
    const updatedExpenses = { ...(quoteData.expenses || {}) };
    delete updatedExpenses[key];
    updateQuoteData({ expenses: updatedExpenses });
  };

  // 3. SUBSTRUCTURE FRAME ITEM HANDLERS (ADD, EDIT, DELETE)
  const handleFrameChange = (index, field, value) => {
    const updated = [...(quoteData.frame_items || [])];
    const item = { ...updated[index], [field]: value };
    const qty = parseFloat(item.sqft) || 1;
    const rate = parseFloat(item.rate) || 0;
    item.total = Number((qty * rate).toFixed(2));
    updated[index] = item;
    updateQuoteData({ frame_items: updated });
  };

  const handleAddFrameRow = () => {
    const newItem = {
      id: Date.now(),
      name: 'ACP base ER 130 solid gray',
      description: '144" x 48"',
      width: 12,
      height: 4,
      sqft: 48,
      unit: 'SQFT',
      rate: 125,
      total: 6000
    };
    updateQuoteData({ frame_items: [...(quoteData.frame_items || []), newItem] });
  };

  const handleDeleteFrameRow = (index) => {
    const updated = (quoteData.frame_items || []).filter((_, i) => i !== index);
    updateQuoteData({ frame_items: updated });
  };

  // Profit Margin controls
  const handleMarginPercentChange = (val) => {
    const p = parseFloat(val) || 0;
    updateQuoteData({
      profit_percent: p,
      _lastProfitEdit: 'percent'
    });
  };

  const handleMarginAmountChange = (val) => {
    const amt = parseFloat(val) || 0;
    updateQuoteData({
      profit_amount: amt,
      _lastProfitEdit: 'amount'
    });
  };

  const handleTaxPercentChange = (val) => {
    const t = parseFloat(val) || 0;
    updateQuoteData({ tax_percent: t });
  };

  // Forward Quote to Front Office
  const handleForwardToFrontOffice = async () => {
    try {
      const updatedQuote = {
        ...quoteData,
        status: 'Forwarded to Front Office'
      };
      updateQuoteData({ status: 'Forwarded to Front Office' });
      await axios.post('/api/quotes', updatedQuote);
      alert(`Quote ${quoteData.quote_id} forwarded to Front Office successfully!`);
      navigate('/dashboard');
    } catch (err) {
      console.error('Forward to front office error:', err);
      alert('Failed to forward quote to Front Office.');
    }
  };

  const expenses = quoteData.expenses || {};
  const subtotal = quoteData.subtotal || 0;
  const marginPercent = quoteData.profit_percent !== undefined ? quoteData.profit_percent : 40;
  const marginAmount = quoteData.profit_amount || 0;
  const preTaxTotal = quoteData.pre_tax_total || 0;
  const taxPercent = quoteData.tax_percent !== undefined ? quoteData.tax_percent : 18;
  const taxAmount = quoteData.tax_amount || 0;
  const grandTotal = quoteData.grand_total || 0;
  const roundedTotal = quoteData.rounded_total || Math.round(grandTotal);

  // Label dictionary for default expense keys
  const defaultExpenseLabels = {
    cnc: 'CNC Router Cutting Charge',
    bending: 'Channel Letter Metal Bending Charge',
    labor: 'Production Labour Charge',
    erection: 'Erection & Installation Labour',
    transport: 'Transportation & Freight',
    recce: 'Site Visit & Recce Charge',
    sampling: 'Sampling & Mockup Charge',
    misc: 'Miscellaneous Overhead Charge'
  };

  const expenseEntries = Object.entries(expenses);

  return (
    <div className="space-y-8 animate-fadeIn w-full">
      {/* 1. SECTION HEADER */}
      <div className="bg-white dark:bg-slate-800/90 rounded-2xl p-6 border border-slate-200 dark:border-slate-700/80 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Calculator className="w-6 h-6 text-amber-500" />
            Cost Manager Section — Material Rates & Expense Calculations
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Add, edit, or remove material items, unit rates, processing charges, labor costs, frame rates, and profit margins.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <ExportButtons quoteData={quoteData} />
          <button
            onClick={handleForwardToFrontOffice}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs shadow-md shadow-amber-500/20 transition hover:scale-[1.02] active:scale-95"
          >
            <Send className="w-4 h-4" />
            <span>Forward to Front Office for Quotation</span>
          </button>
        </div>
      </div>

      {/* 2. MAIN SIGNAGE MATERIAL COST TABLE (WITH ADD, EDIT, DELETE) */}
      <div className="bg-white dark:bg-slate-800/90 rounded-2xl p-6 border border-slate-200 dark:border-slate-700/80 shadow-md space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-700">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-5 h-5 text-teal-600 dark:text-teal-400" />
              1. Main Signage Material Cost Grid (Add, Edit & Delete)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Full control to add new materials, edit dimensions, units, rates, or delete rows.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-mono font-bold text-teal-600 dark:text-teal-400 bg-teal-500/10 px-2.5 py-1 rounded-full border border-teal-500/20">
              Total: ₹{(quoteData.material_total || 0).toLocaleString()}
            </span>

            <button
              onClick={handleAddMaterialRow}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold shadow-md shadow-teal-600/20 transition hover:scale-[1.02] active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>Add Material Item</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900/60">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-purple-100 dark:bg-slate-950/90 text-purple-950 dark:text-purple-300 uppercase tracking-wider font-extrabold border-b border-purple-200 dark:border-slate-700">
                <th className="p-3 w-12 text-center">SL NO</th>
                <th className="p-3 min-w-[200px]">ITEM / DESCRIPTION</th>
                <th className="p-3 min-w-[140px]">SIZE / SPECS</th>
                <th className="p-3 w-20 text-center">W</th>
                <th className="p-3 w-20 text-center">H</th>
                <th className="p-3 w-24 text-center">QTY / SQFT</th>
                <th className="p-3 w-24 text-center">UNIT</th>
                <th className="p-3 w-28 text-right">RATE (₹)</th>
                <th className="p-3 w-32 text-right">AMOUNT (₹)</th>
                <th className="p-3 w-24 text-center">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-800 dark:text-slate-200 font-medium">
              {(!quoteData.material_items || quoteData.material_items.length === 0) ? (
                <tr>
                  <td colSpan="10" className="p-8 text-center text-slate-400 italic">
                    No material items added yet. Click <span className="text-teal-600 dark:text-teal-400 font-bold">"Add Material Item"</span> above.
                  </td>
                </tr>
              ) : (
                quoteData.material_items.map((item, idx) => (
                  <tr key={item.id || idx} className="hover:bg-slate-100 dark:hover:bg-slate-800/40 transition">
                    <td className="p-2 text-center font-mono text-slate-500">{idx + 1}</td>
                    <td className="p-2">
                      <SearchableSelect
                        options={materialsList}
                        value={item.name || ''}
                        onChange={(val) => handleMaterialChange(idx, 'name', val)}
                        placeholder="Search material..."
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        value={item.description || ''}
                        onChange={(e) => handleMaterialChange(idx, 'description', e.target.value)}
                        placeholder='e.g. 48" x 57"'
                        className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-300 text-xs outline-none focus:border-teal-500"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={item.width !== undefined ? item.width : ''}
                        onChange={(e) => handleMaterialChange(idx, 'width', e.target.value)}
                        className="w-full px-1.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-center font-mono text-xs outline-none focus:border-teal-500"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={item.height !== undefined ? item.height : ''}
                        onChange={(e) => handleMaterialChange(idx, 'height', e.target.value)}
                        className="w-full px-1.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-center font-mono text-xs outline-none focus:border-teal-500"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={item.sqft !== undefined ? item.sqft : ''}
                        onChange={(e) => handleMaterialChange(idx, 'sqft', e.target.value)}
                        className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-teal-500/50 text-teal-700 dark:text-teal-300 font-bold font-mono text-center text-xs outline-none focus:border-teal-500"
                      />
                    </td>
                    <td className="p-2 text-center">
                      <select
                        value={item.unit || 'SQFT'}
                        onChange={(e) => handleMaterialChange(idx, 'unit', e.target.value)}
                        className="px-1.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs outline-none"
                      >
                        <option value="SQFT">SQFT</option>
                        <option value="PCS">PCS</option>
                        <option value="Meter">Meter</option>
                        <option value="RFT">RFT</option>
                        <option value="Tube">Tube</option>
                        <option value="Bottle">Bottle</option>
                        <option value="JOB">JOB</option>
                      </select>
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={item.rate !== undefined ? item.rate : ''}
                        onChange={(e) => handleMaterialChange(idx, 'rate', e.target.value)}
                        placeholder="Rate (₹)"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-slate-900 border border-amber-400 text-right font-mono font-bold text-amber-700 dark:text-amber-300 text-xs outline-none focus:border-amber-500"
                      />
                    </td>
                    <td className="p-2 text-right font-mono font-extrabold text-slate-900 dark:text-white text-sm">
                      ₹{(item.total || 0).toLocaleString()}
                    </td>
                    <td className="p-2 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => handleDuplicateMaterialRow(idx)}
                          className="p-1 rounded text-slate-400 hover:text-teal-600 transition"
                          title="Duplicate Item"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteMaterialRow(idx)}
                          className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition"
                          title="Delete Item Row"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}

              <tr className="bg-amber-100 dark:bg-amber-950/40 font-black text-slate-900 dark:text-amber-200">
                <td colSpan="8" className="p-3 text-right uppercase text-xs">TOTAL MATERIAL COST:</td>
                <td className="p-3 text-right font-mono text-base text-amber-700 dark:text-amber-300">
                  ₹{(quoteData.material_total || 0).toLocaleString()}
                </td>
                <td className="p-3"></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. TAXABLE PROCESSING & LABOR CHARGES TABLE (WITH ADD, EDIT, DELETE) */}
      <div className="bg-white dark:bg-slate-800/90 rounded-2xl p-6 border border-slate-200 dark:border-slate-700/80 shadow-md space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-700">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Wrench className="w-5 h-5 text-amber-500" />
              2. Taxable Processing & Labor Charges Table (Add, Edit & Delete)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Add new labor charge rows, edit amounts, or remove unwanted operational charges.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded-full border border-amber-500/20">
              Labor Subtotal: ₹{(quoteData.expenses_total || 0).toLocaleString()}
            </span>

            <button
              onClick={() => setShowAddLaborInput(!showAddLaborInput)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold shadow-md shadow-amber-500/20 transition hover:scale-[1.02] active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>Add Processing Charge</span>
            </button>
          </div>
        </div>

        {/* Form to Add New Processing / Labor Charge */}
        {showAddLaborInput && (
          <form onSubmit={handleAddCustomLabor} className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700 flex flex-col sm:flex-row items-center gap-3 animate-fadeIn">
            <div className="flex-1 w-full">
              <input
                type="text"
                value={newLaborName}
                onChange={(e) => setNewLaborName(e.target.value)}
                placeholder="Charge Title (e.g. Special Crane Lift / Sampling)"
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 text-xs font-bold text-slate-900 dark:text-white outline-none"
              />
            </div>
            <div className="w-full sm:w-40">
              <input
                type="number"
                value={newLaborAmount}
                onChange={(e) => setNewLaborAmount(e.target.value)}
                placeholder="Amount (₹)"
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 text-xs font-mono font-bold text-slate-900 dark:text-white outline-none text-right"
              />
            </div>
            <div className="flex items-center gap-2">
              <button type="submit" className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-black text-xs shadow">
                Save Row
              </button>
              <button type="button" onClick={() => setShowAddLaborInput(false)} className="p-2 text-slate-500 hover:text-rose-500">
                <X className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900/60">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-purple-100 dark:bg-slate-950/90 text-purple-950 dark:text-purple-300 uppercase tracking-wider font-extrabold border-b border-purple-200 dark:border-slate-700">
                <th className="p-3 w-12 text-center">SL NO</th>
                <th className="p-3">PROCESSING & LABOR CHARGE TYPE</th>
                <th className="p-3 w-28 text-center">QTY</th>
                <th className="p-3 w-36 text-right">AMOUNT (₹)</th>
                <th className="p-3 w-20 text-center">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-800 dark:text-slate-200 font-medium">
              {expenseEntries.length === 0 ? (
                <tr>
                  <td colSpan="5" className="p-8 text-center text-slate-400 italic">
                    No processing charges added yet. Click <span className="text-amber-500 font-bold">"Add Processing Charge"</span> above.
                  </td>
                </tr>
              ) : (
                expenseEntries.map(([key, val], idx) => {
                  const label = defaultExpenseLabels[key] || key.replace(/_/g, ' ').toUpperCase();
                  return (
                    <tr key={key} className="hover:bg-slate-100 dark:hover:bg-slate-800/40 transition">
                      <td className="p-2.5 text-center font-mono text-slate-500">{idx + 1}</td>
                      <td className="p-2.5 font-bold text-slate-900 dark:text-white capitalize">{label}</td>
                      <td className="p-2.5 text-center font-mono">1</td>
                      <td className="p-2.5">
                        <input
                          type="number"
                          step="10"
                          min="0"
                          value={val !== undefined ? val : ''}
                          onChange={(e) => handleExpenseAmountChange(key, e.target.value)}
                          placeholder="0"
                          className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-right font-mono font-bold text-slate-900 dark:text-white text-xs outline-none focus:border-amber-500"
                        />
                      </td>
                      <td className="p-2.5 text-center">
                        <button
                          onClick={() => handleDeleteLaborRow(key)}
                          className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition"
                          title="Delete Charge Row"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}

              <tr className="bg-amber-100 dark:bg-amber-950/40 font-black text-slate-900 dark:text-amber-200">
                <td colSpan="3" className="p-3 text-right uppercase text-xs">PROCESSING & LABOR SUB-TOTAL:</td>
                <td className="p-3 text-right font-mono text-base text-amber-700 dark:text-amber-300">
                  ₹{(quoteData.expenses_total || 0).toLocaleString()}
                </td>
                <td className="p-3"></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. SECONDARY SUBSTRUCTURE FRAME TABLE (WITH ADD, EDIT, DELETE) */}
      <div className="bg-white dark:bg-slate-800/90 rounded-2xl p-6 border border-slate-200 dark:border-slate-700/80 shadow-md space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-700">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-5 h-5 text-amber-500" />
              3. Substructure, Steel Frame & Civil Works Rates (Add, Edit & Delete)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Add structural frame rows, edit specifications, rates, or remove items.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded-full border border-amber-500/20">
              Frame Total: ₹{(quoteData.frame_total || 0).toLocaleString()}
            </span>

            <button
              onClick={handleAddFrameRow}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold shadow-md shadow-amber-500/20 transition hover:scale-[1.02] active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>Add Frame Item</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900/60">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-amber-100 dark:bg-slate-950/90 text-amber-950 dark:text-amber-300 uppercase tracking-wider font-extrabold border-b border-amber-200 dark:border-slate-700">
                <th className="p-3 w-12 text-center">#</th>
                <th className="p-3 min-w-[180px]">STRUCTURAL ITEM</th>
                <th className="p-3">DETAILS</th>
                <th className="p-3 w-20 text-center">QTY</th>
                <th className="p-3 w-20 text-center">UNIT</th>
                <th className="p-3 w-28 text-right">RATE (₹)</th>
                <th className="p-3 w-32 text-right">AMOUNT (₹)</th>
                <th className="p-3 w-20 text-center">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-800 dark:text-slate-200 font-medium">
              {(!quoteData.frame_items || quoteData.frame_items.length === 0) ? (
                <tr>
                  <td colSpan="8" className="p-8 text-center text-slate-400 italic">
                    No substructure frame items added yet.
                  </td>
                </tr>
              ) : (
                quoteData.frame_items.map((fItem, fIdx) => (
                  <tr key={fIdx} className="hover:bg-slate-100 dark:hover:bg-slate-800/40">
                    <td className="p-2 text-center font-mono text-slate-500">{fIdx + 1}</td>
                    <td className="p-2">
                      <input
                        type="text"
                        value={fItem.name || ''}
                        onChange={(e) => handleFrameChange(fIdx, 'name', e.target.value)}
                        placeholder="Frame Item Name"
                        className="w-full px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 text-xs font-bold text-slate-900 dark:text-white outline-none"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        value={fItem.description || ''}
                        onChange={(e) => handleFrameChange(fIdx, 'description', e.target.value)}
                        placeholder="Details / Specs"
                        className="w-full px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 text-xs text-slate-800 dark:text-slate-200 outline-none"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        step="0.1"
                        value={fItem.sqft !== undefined ? fItem.sqft : ''}
                        onChange={(e) => handleFrameChange(fIdx, 'sqft', e.target.value)}
                        className="w-full px-1.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 text-center font-mono font-bold text-xs outline-none"
                      />
                    </td>
                    <td className="p-2 text-center">
                      <select
                        value={fItem.unit || 'SQFT'}
                        onChange={(e) => handleFrameChange(fIdx, 'unit', e.target.value)}
                        className="px-1 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 text-xs outline-none"
                      >
                        <option value="SQFT">SQFT</option>
                        <option value="PCS">PCS</option>
                        <option value="Meter">Meter</option>
                        <option value="RFT">RFT</option>
                        <option value="JOB">JOB</option>
                      </select>
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={fItem.rate !== undefined ? fItem.rate : ''}
                        onChange={(e) => handleFrameChange(fIdx, 'rate', e.target.value)}
                        className="w-full px-2 py-1 rounded bg-amber-50 dark:bg-slate-900 border border-amber-300 text-right font-mono font-bold text-xs outline-none"
                      />
                    </td>
                    <td className="p-2 text-right font-mono font-bold text-slate-900 dark:text-white text-sm">
                      ₹{(fItem.total || 0).toLocaleString()}
                    </td>
                    <td className="p-2 text-center">
                      <button
                        onClick={() => handleDeleteFrameRow(fIdx)}
                        className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition"
                        title="Delete Frame Item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. SERVICE MARGIN & PROFIT CONTROLS */}
      <div className="bg-white dark:bg-slate-800/90 rounded-2xl p-6 border border-slate-200 dark:border-slate-700/80 shadow-md space-y-6">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-700">
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sliders className="w-5 h-5 text-amber-500" />
            4. Service Charge / Margin (%) & Profit Calculation
          </h3>
          <span className="text-xs font-bold text-teal-600 dark:text-teal-400 bg-teal-500/10 px-2.5 py-1 rounded-full border border-teal-500/20">
            Default Margin: 40%
          </span>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Margin Percentage:</span>
            <span className="text-lg font-black font-mono text-amber-500">{marginPercent}%</span>
          </div>

          <div className="relative pt-2 pb-6">
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={marginPercent}
              onChange={(e) => handleMarginPercentChange(e.target.value)}
              className="w-full h-3 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
            />

            <div className="flex justify-between text-[11px] font-bold font-mono text-slate-500 dark:text-slate-400 px-1 mt-2">
              {[0, 25, 50, 75, 100].map(tick => (
                <button
                  key={tick}
                  type="button"
                  onClick={() => handleMarginPercentChange(tick)}
                  className={`hover:text-amber-500 transition ${marginPercent === tick ? 'text-amber-500 font-extrabold scale-110' : ''}`}
                >
                  {tick}%
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Direct Calculated Margin Amount (₹)
              </label>
              <input
                type="number"
                value={marginAmount !== undefined ? marginAmount : ''}
                onChange={(e) => handleMarginAmountChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-amber-500/50 text-xs font-mono font-bold text-amber-600 dark:text-amber-400 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                GST Tax Percentage (%)
              </label>
              <input
                type="number"
                value={taxPercent}
                onChange={(e) => handleTaxPercentChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-sky-500/50 text-xs font-mono font-bold text-sky-600 dark:text-sky-400 outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 6. FINANCIAL SUMMARY CARDS */}
      <div className="p-6 rounded-2xl bg-slate-900 text-white border-2 border-teal-500 shadow-xl space-y-4">
        <h3 className="text-xs uppercase font-extrabold tracking-widest text-teal-400 border-b border-slate-800 pb-2">
          Financial Estimation Summary
        </h3>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <span className="text-slate-400 block text-[11px]">Subtotal (Materials + Labor):</span>
            <span className="text-base font-extrabold font-mono text-white mt-0.5 block">₹{subtotal.toLocaleString()}</span>
          </div>

          <div>
            <span className="text-slate-400 block text-[11px]">Margin Amount ({marginPercent}%):</span>
            <span className="text-base font-extrabold font-mono text-amber-400 mt-0.5 block">₹{marginAmount.toLocaleString()}</span>
          </div>

          <div>
            <span className="text-slate-400 block text-[11px]">GST Tax ({taxPercent}%):</span>
            <span className="text-base font-extrabold font-mono text-sky-400 mt-0.5 block">₹{taxAmount.toLocaleString()}</span>
          </div>

          <div>
            <span className="text-slate-400 block text-[11px]">FINAL ROUNDED TOTAL:</span>
            <span className="text-2xl font-black font-mono text-emerald-400 mt-0.5 block">₹{roundedTotal.toLocaleString()}</span>
          </div>
        </div>
      </div>

      {/* BOTTOM NAVIGATION */}
      <div className="flex items-center justify-between pt-4 no-print">
        <button
          onClick={onPrevStep}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-300 font-semibold text-xs transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Designer Section (Step 1)</span>
        </button>

        <button
          onClick={handleForwardToFrontOffice}
          className="flex items-center gap-2.5 px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-sm shadow-lg shadow-amber-500/25 transition-all transform hover:scale-[1.02] active:scale-95"
        >
          <Send className="w-5 h-5" />
          <span>Forward to Front Office for Quotation</span>
        </button>
      </div>
    </div>
  );
}
