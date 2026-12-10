import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Zap, X, Check, Calculator, ArrowRight, Shield, Plus, Sparkles, RefreshCw } from 'lucide-react';
import {
  calculateTotalLightingLoad,
  recommendPowerSupplies,
  createPowerSupplyMaterialRow,
  isPowerSupplyItem,
  POWER_SUPPLY_OPTIONS
} from '../utils/powerSupplyUtils';

export default function PowerSupplyCalculatorModal({
  isOpen,
  onClose,
  materialItems = [],
  onApplyPowerSupplies
}) {
  const [selectedBrand, setSelectedBrand] = useState('LED Power Supply');
  const [customWatts, setCustomWatts] = useState('');
  const [customMeters, setCustomMeters] = useState('');
  const [safetyFactor, setSafetyFactor] = useState(2);
  const [activeTab, setActiveTab] = useState('auto'); // 'auto' | 'manual'

  // Automatic calculation from quote's material items
  const autoLightingLoad = useMemo(() => {
    return calculateTotalLightingLoad(materialItems);
  }, [materialItems]);

  // Manual calculation
  const manualRawWatts = useMemo(() => {
    const w = parseFloat(customWatts) || 0;
    const m = parseFloat(customMeters) || 0;
    const factor = parseFloat(safetyFactor) || 2;
    return Number((w * m * factor).toFixed(2));
  }, [customWatts, customMeters, safetyFactor]);

  const manualTargetWatts = useMemo(() => {
    return manualRawWatts > 0 ? Math.ceil(manualRawWatts / 100) * 100 : 0;
  }, [manualRawWatts]);

  // Active target watts based on selected tab
  const activeTargetWatts = activeTab === 'auto' ? autoLightingLoad.targetWatts : manualTargetWatts;
  const activeRawWatts = activeTab === 'auto' ? autoLightingLoad.totalRawWatts : manualRawWatts;

  // Recommended power supply list
  const recommendations = useMemo(() => {
    return recommendPowerSupplies(activeTargetWatts, selectedBrand);
  }, [activeTargetWatts, selectedBrand]);

  const totalCost = useMemo(() => {
    return recommendations.reduce((sum, p) => sum + (p.rate * (p.count || 1)), 0);
  }, [recommendations]);

  // Existing power supplies in quote
  const existingPowerSupplies = useMemo(() => {
    return (materialItems || []).filter(item => isPowerSupplyItem(item.name));
  }, [materialItems]);

  if (!isOpen) return null;

  const handleApply = () => {
    if (recommendations.length === 0) return;
    const newRows = recommendations.map(p => createPowerSupplyMaterialRow(p, p.count || 1));
    if (onApplyPowerSupplies) {
      onApplyPowerSupplies(newRows);
    }
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center p-4 sm:p-6 bg-slate-950/80 backdrop-blur-md overflow-y-auto animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[88vh] my-auto animate-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent dark:from-amber-500/20 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold shadow-inner">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                Power Supply Decision Tool
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 font-mono font-bold">
                  Watts × Meter × 2
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Automatic load calculation and optimal power supply recommendation
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs">
          
          {/* Tabs: Auto from Quote vs Manual */}
          <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <button
              type="button"
              onClick={() => setActiveTab('auto')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl font-bold transition cursor-pointer ${
                activeTab === 'auto'
                  ? 'bg-amber-500 text-white shadow-md shadow-amber-500/20'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Detected from Quotation ({autoLightingLoad.detectedItems.length} LED Items)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('manual')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl font-bold transition cursor-pointer ${
                activeTab === 'manual'
                  ? 'bg-amber-500 text-white shadow-md shadow-amber-500/20'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>Manual Calculator</span>
            </button>
          </div>

          {/* TAB 1: AUTO DETECTED ITEMS */}
          {activeTab === 'auto' && (
            <div className="space-y-3">
              {autoLightingLoad.detectedItems.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-dashed border-slate-300 dark:border-slate-800 text-center text-slate-500">
                  <p className="font-semibold">No LED lighting strips or modules detected in the quotation table yet.</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Add LED strips (e.g. 9W, 5.4W) with meter lengths in Step 1/Step 2 or use the Manual Calculator tab.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Detected Lighting Line Items:
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 overflow-hidden">
                    {autoLightingLoad.detectedItems.map((det, dIdx) => (
                      <div key={dIdx} className="p-3 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-bold text-slate-800 dark:text-slate-200">
                            {det.item.name || 'LED Component'}
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                            <span>Power: <strong className="text-amber-600 dark:text-amber-400">{det.watts}W/m</strong></span>
                            <span>•</span>
                            <span>Length: <strong>{det.meters} Mtr</strong></span>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono font-bold text-slate-700 dark:text-slate-300">
                            {det.watts}W × {det.meters}m × 2
                          </div>
                          <div className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                            = {det.rawWatts} W Load
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: MANUAL CALCULATOR */}
          {activeTab === 'manual' && (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase mb-1">
                    Watts per Metre (W)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder="e.g. 9"
                    value={customWatts}
                    onChange={(e) => setCustomWatts(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono font-bold text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase mb-1">
                    Total Metres (m)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder="e.g. 40"
                    value={customMeters}
                    onChange={(e) => setCustomMeters(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono font-bold text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase mb-1">
                    Safety Multiplier
                  </label>
                  <select
                    value={safetyFactor}
                    onChange={(e) => setSafetyFactor(parseFloat(e.target.value))}
                    className="w-full h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono font-bold text-xs cursor-pointer"
                  >
                    <option value={2}>× 2 (Standard)</option>
                    <option value={1.5}>× 1.5</option>
                    <option value={1}>× 1 (Direct)</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* TOTAL LOAD & REQUIRED RATING BANNER */}
          <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-amber-500/10 border border-amber-500/30">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-400">
                Calculated Raw Load (Watts × Metres × {safetyFactor})
              </div>
              <div className="text-xl font-extrabold text-slate-900 dark:text-white font-mono mt-0.5">
                {activeRawWatts} <span className="text-xs font-semibold text-slate-500">Watts</span>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-400">
                Next 100W Ceiling Rating
              </div>
              <div className="text-xl font-extrabold text-amber-600 dark:text-amber-400 font-mono mt-0.5">
                {activeTargetWatts} <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">Watts</span>
              </div>
            </div>
          </div>

          {/* BRAND SELECTOR */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase mb-1.5">
              Select Power Supply Warranty & Brand:
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setSelectedBrand('LED Power Supply')}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  selectedBrand === 'LED Power Supply'
                    ? 'border-amber-500 bg-amber-500/10 shadow-sm'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 dark:text-slate-200">LED Power Supply</span>
                  {selectedBrand === 'LED Power Supply' && <Check className="w-4 h-4 text-amber-600" />}
                </div>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  60W (12V 5A), 100W, 150W, 200W, 250W, 300W, 400W, 500W, 600W, 700W, 800W
                </p>
              </button>

              <button
                type="button"
                onClick={() => setSelectedBrand('Impex')}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  selectedBrand === 'Impex'
                    ? 'border-amber-500 bg-amber-500/10 shadow-sm'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 dark:text-slate-200">1: Impex (2 Year Warranty)</span>
                  {selectedBrand === 'Impex' && <Check className="w-4 h-4 text-amber-600" />}
                </div>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  100W, 150W, 200W, 300W, 400W, 500W, 600W, 700W, 800W models
                </p>
              </button>

              <button
                type="button"
                onClick={() => setSelectedBrand('Osram')}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  selectedBrand === 'Osram'
                    ? 'border-amber-500 bg-amber-500/10 shadow-sm'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 dark:text-slate-200">2: Osram (5 Year Warranty)</span>
                  {selectedBrand === 'Osram' && <Check className="w-4 h-4 text-amber-600" />}
                </div>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  Premium 60W, 150W, 400W heavy duty units
                </p>
              </button>
            </div>
          </div>

          {/* RECOMMENDED POWER SUPPLY DECISION */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase flex items-center justify-between">
              <span>Optimal Power Supply Recommendation:</span>
              <span className="text-amber-600 dark:text-amber-400 font-mono">
                Total: ₹{totalCost.toLocaleString('en-IN')}
              </span>
            </div>

            {recommendations.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-center text-slate-500 font-medium">
                Enter or detect wattage above to calculate recommended power supplies.
              </div>
            ) : (
              <div className="space-y-2">
                {recommendations.map((ps, pIdx) => (
                  <div
                    key={pIdx}
                    className="p-3 rounded-xl bg-slate-900 text-white border border-amber-500/30 flex items-center justify-between shadow-sm"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-400 font-bold flex items-center justify-center font-mono">
                        {ps.count}x
                      </div>
                      <div>
                        <div className="font-bold text-slate-100 text-xs">{ps.name}</div>
                        <div className="text-[10px] text-slate-400 flex items-center gap-2 mt-0.5">
                          <span>Rating: <strong className="text-amber-400">{ps.wattage}</strong></span>
                          <span>•</span>
                          <span>Warranty: {ps.warranty}</span>
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-xs font-mono text-amber-300">
                        ₹{(ps.rate * (ps.count || 1)).toLocaleString('en-IN')}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        @ ₹{ps.rate} / nos
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* EXISTING POWER SUPPLIES WARNING / NOTICE */}
          {existingPowerSupplies.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[11px] flex items-center gap-2">
              <RefreshCw className="w-4 h-4 shrink-0 text-amber-500" />
              <span>
                Applying will add the recommended power supplies to your material list. You already have {existingPowerSupplies.length} Power Supply line item(s).
              </span>
            </div>
          )}

        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-slate-50 dark:bg-slate-950/80 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-bold transition cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleApply}
            disabled={recommendations.length === 0}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-extrabold shadow-lg shadow-amber-500/20 transition transform hover:scale-[1.02] active:scale-95 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Apply Recommended Power Supply to Quote</span>
          </button>
        </div>

      </div>
    </div>,
    document.body
  );
}
