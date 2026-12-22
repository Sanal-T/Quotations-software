import React from 'react';
import { CheckCircle, Layers, ArrowRight, Sparkles, Building2, Calendar, User } from 'lucide-react';
import { numberToIndianRupeesWords } from '../utils/productUtils';

export default function OptionComparisonView({
  quoteData = {},
  onSelectOption = null
}) {
  const options = Array.isArray(quoteData.options) && quoteData.options.length > 0
    ? quoteData.options
    : [
        {
          id: 'opt_1',
          option_key: 'Option 1',
          title: 'Option 1',
          products: quoteData.products || [],
          rounded_total: quoteData.rounded_total || 0,
          grand_total: quoteData.grand_total || 0
        }
      ];

  const activeIndex = typeof quoteData.activeOptionIndex === 'number' ? quoteData.activeOptionIndex : 0;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden p-6 max-w-5xl mx-auto my-4 text-slate-800 dark:text-slate-100">
      {/* Document Header */}
      <div className="border-b-2 border-amber-600 pb-5 mb-6 flex items-start justify-between flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 uppercase tracking-wider">
              Alternative Options Comparison
            </span>
            <span className="text-xs text-slate-400 font-mono">
              Quote #{quoteData.quote_id || quoteData.id}
            </span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white uppercase tracking-tight">
            Quotation Proposal Options
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Side-by-side technical specification, material variation, and pricing comparison summary
          </p>
        </div>

        {/* Client & Date Mini Card */}
        <div className="bg-slate-50 dark:bg-slate-800/80 p-3 rounded-xl border border-slate-200 dark:border-slate-700/60 text-xs space-y-1 min-w-[200px]">
          <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
            <Building2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>{quoteData.client_name || 'Client Name'}</span>
          </div>
          {quoteData.project_name && (
            <div className="text-slate-500 dark:text-slate-400 text-[11px]">
              Project: {quoteData.project_name}
            </div>
          )}
          <div className="flex items-center gap-1.5 text-slate-400 text-[10px] pt-1 border-t border-slate-200 dark:border-slate-700">
            <Calendar className="w-3 h-3" />
            <span>Date: {quoteData.quote_date || new Date().toISOString().split('T')[0]}</span>
          </div>
        </div>
      </div>

      {/* Options Cards Grid */}
      <div className={`grid gap-4 mb-8 ${options.length === 2 ? 'grid-cols-1 md:grid-cols-2' : options.length === 4 ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-4' : options.length >= 3 ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-1'}`}>
        {options.map((opt, idx) => {
          const isActive = idx === activeIndex;
          const optTotal = parseFloat(opt.rounded_total) || 0;
          const prods = Array.isArray(opt.products) ? opt.products : [];
          const prodCount = prods.length;

          return (
            <div
              key={opt.id || idx}
              className={`rounded-2xl border-2 transition-all p-5 flex flex-col justify-between relative ${
                isActive
                  ? 'border-amber-600 bg-amber-50/40 dark:bg-amber-950/20 shadow-lg shadow-amber-600/10 ring-2 ring-amber-500/20'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-amber-300 dark:hover:border-amber-700'
              }`}
            >
              {isActive && (
                <div className="absolute -top-3 right-4 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-600 text-white shadow-sm flex items-center gap-1">
                  <CheckCircle className="w-3 h-3" />
                  <span>Active View</span>
                </div>
              )}

              <div>
                {/* Header */}
                <div className="flex items-center gap-2 mb-2">
                  <span className="w-6 h-6 rounded-lg bg-amber-600 text-white text-xs font-black flex items-center justify-center">
                    {idx + 1}
                  </span>
                  <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                    {opt.title || `Option ${idx + 1}`}
                  </h3>
                </div>

                {opt.description && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-3 italic">
                    {opt.description}
                  </p>
                )}

                {/* Products Summary in this Option */}
                <div className="mt-3 space-y-2 border-t border-b border-slate-200 dark:border-slate-800 py-3">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Products & Scope ({prodCount})
                  </span>
                  {prods.map((p, pIdx) => (
                    <div key={p.id || pIdx} className="bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700/60 text-xs">
                      <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between">
                        <span>{p.title || `Product ${pIdx + 1}`}</span>
                        <span className="font-mono text-amber-600 dark:text-amber-400">
                          ₹{(parseFloat(p.rounded_total) || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                      {p.specification && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                          {p.specification}
                        </p>
                      )}
                      {Array.isArray(p.material_items) && p.material_items.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {p.material_items.slice(0, 3).map((m, mIdx) => (
                            <span key={mIdx} className="text-[9px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                              {m.name || 'Material'}
                            </span>
                          ))}
                          {p.material_items.length > 3 && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-500">
                              +{p.material_items.length - 3} more
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Pricing Section */}
              <div className="mt-4 pt-2">
                <div className="flex items-baseline justify-between mb-1">
                  <span className="text-xs text-slate-500 font-semibold">Total Quoted:</span>
                  <div className="text-right">
                    <span className="text-xl font-black font-mono text-amber-600 dark:text-amber-400">
                      ₹{optTotal.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
                <div className="text-[10px] text-slate-400 text-right mb-3">
                  {numberToIndianRupeesWords(optTotal)}
                </div>

                {typeof onSelectOption === 'function' && (
                  <button
                    type="button"
                    onClick={() => onSelectOption(idx)}
                    className={`w-full py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-sm ${
                      isActive
                        ? 'bg-amber-600 text-white shadow-amber-600/30'
                        : 'bg-slate-100 dark:bg-slate-800 hover:bg-amber-600 hover:text-white text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <span>{isActive ? 'Currently Viewing' : 'Switch to Option'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Side-by-side Matrix Table */}
      <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="bg-slate-100 dark:bg-slate-800/80 px-4 py-3 font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700 flex items-center gap-2">
          <Layers className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          <span>Detailed Parameter Matrix</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700">
                <th className="p-3 font-bold text-slate-600 dark:text-slate-300 w-1/4">Specification Factor</th>
                {options.map((opt, idx) => (
                  <th key={idx} className="p-3 font-bold text-slate-900 dark:text-white border-l border-slate-200 dark:border-slate-700">
                    {opt.title || `Option ${idx + 1}`}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              <tr>
                <td className="p-3 font-semibold text-slate-600 dark:text-slate-400 bg-slate-50/50 dark:bg-slate-800/20">
                  Number of Products
                </td>
                {options.map((opt, idx) => (
                  <td key={idx} className="p-3 border-l border-slate-200 dark:border-slate-700 font-bold">
                    {Array.isArray(opt.products) ? opt.products.length : 1}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-3 font-semibold text-slate-600 dark:text-slate-400 bg-slate-50/50 dark:bg-slate-800/20">
                  Material Items Count
                </td>
                {options.map((opt, idx) => {
                  const prods = Array.isArray(opt.products) ? opt.products : [];
                  const matCount = prods.reduce((acc, p) => acc + (Array.isArray(p.material_items) ? p.material_items.length : 0), 0);
                  return (
                    <td key={idx} className="p-3 border-l border-slate-200 dark:border-slate-700">
                      {matCount} materials specified
                    </td>
                  );
                })}
              </tr>
              <tr>
                <td className="p-3 font-semibold text-slate-600 dark:text-slate-400 bg-slate-50/50 dark:bg-slate-800/20">
                  Substructure / Frame Included
                </td>
                {options.map((opt, idx) => {
                  const prods = Array.isArray(opt.products) ? opt.products : [];
                  const hasFrame = prods.some(p => p.include_frame || (Array.isArray(p.frame_items) && p.frame_items.length > 0));
                  return (
                    <td key={idx} className="p-3 border-l border-slate-200 dark:border-slate-700">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        hasFrame ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      }`}>
                        {hasFrame ? 'Included' : 'Not Included / Standard'}
                      </span>
                    </td>
                  );
                })}
              </tr>
              <tr className="bg-amber-50/50 dark:bg-amber-950/20 font-bold">
                <td className="p-3 text-slate-900 dark:text-amber-200">
                  Final Quoted Total
                </td>
                {options.map((opt, idx) => {
                  const optTotal = parseFloat(opt.rounded_total) || 0;
                  return (
                    <td key={idx} className="p-3 border-l border-slate-200 dark:border-slate-700 text-base font-black font-mono text-amber-600 dark:text-amber-400">
                      ₹{optTotal.toLocaleString('en-IN')}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
