import React, { useState, useRef } from 'react';
import {
  FileText,
  Download,
  Printer,
  Edit3,
  Check,
  Save,
  FileSpreadsheet,
  FileCode,
  ArrowLeft,
  Building2,
  Phone,
  Mail,
  MapPin,
  Globe,
  Sparkles,
  ShieldCheck,
  AlertCircle,
  Sun,
  Moon,
  Grid,
  ImageIcon,
  FileCheck,
  Calculator
} from 'lucide-react';
import axios from 'axios';
import html2pdf from 'html2pdf.js';

import ClientQuotationDocument from './ClientQuotationDocument';
import ExportButtons from './ExportButtons';

export default function Step3QuotationView({
  quoteData,
  updateQuoteData,
  onSaveQuote,
  onPrevStep,
  saving
}) {
  const [documentFormat, setDocumentFormat] = useState('estimate'); // 'estimate' (Spreadsheet format) | 'quotation' (Image 1 format)
  const [editMode, setEditMode] = useState(false);
  const [exporting, setExporting] = useState(false);
  const printRef = useRef(null);

  const rawImages = quoteData.images || {};
  const images = {
    signage: rawImages.signage || quoteData.mockup_image || '',
    day_view: rawImages.day_view || '',
    night_view: rawImages.night_view || '',
    consumption: Array.isArray(rawImages.consumption)
      ? rawImages.consumption
      : (rawImages.consumption ? [rawImages.consumption] : [])
  };

  // Export to PDF
  const handleExportPDF = () => {
    const element = printRef.current;
    if (!element) return;

    setExporting(true);

    const opt = {
      margin: [6, 6, 6, 6],
      filename: `${quoteData.quote_id || 'Interext_Quotation'}_${documentFormat}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, logging: false },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };

    html2pdf()
      .set(opt)
      .from(element)
      .save()
      .then(() => setExporting(false))
      .catch((err) => {
        console.error('PDF export failed:', err);
        setExporting(false);
      });
  };

  // Export to Excel (.xlsx)
  const handleExportExcel = async () => {
    try {
      setExporting(true);
      const res = await axios.post('/api/export/excel', quoteData, {
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${quoteData.quote_id || 'BOQ_Quotation'}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      console.error('Excel export error:', err);
      alert('Failed to generate Excel file.');
    } finally {
      setExporting(false);
    }
  };

  // Export to Word (.docx)
  const handleExportWord = async () => {
    try {
      setExporting(true);
      const res = await axios.post('/api/export/docx', quoteData, {
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${quoteData.quote_id || 'BOQ_Quotation'}.docx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      console.error('Word export error:', err);
      alert('Failed to generate Word document.');
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  // Mathematical engine variables
  const materialTotal = quoteData.material_total || 0;
  const expensesTotal = quoteData.expenses_total || 0;
  const profitMarginPercent = quoteData.profit_percent !== undefined ? quoteData.profit_percent : 40;
  const profitMarginAmount = quoteData.profit_amount || 0;
  const taxAmount = quoteData.tax_amount || 0;
  const mainSignageTotal = quoteData.main_signage_total || (quoteData.pre_tax_total + taxAmount);
  
  const frameTotal = quoteData.frame_total || 0;
  const frameMarginPercent = quoteData.frame_margin_percent !== undefined ? quoteData.frame_margin_percent : 30;
  const frameMarginAmount = quoteData.frame_margin_amount || 0;
  const frameTaxAmount = quoteData.frame_tax_amount || 0;
  const totalFrameSection = quoteData.total_frame_section || (frameTotal + frameMarginAmount + frameTaxAmount);

  const grandTotal = quoteData.grand_total || 0;
  const roundedTotal = quoteData.rounded_total || Math.round(grandTotal);

  return (
    <div className="space-y-8 animate-fadeIn w-full">
      {/* TOOLBAR & FORMAT SWITCHER */}
      <div className="bg-white dark:bg-slate-800/90 rounded-2xl p-5 border border-slate-200 dark:border-slate-700/80 shadow-md flex flex-col md:flex-row items-center justify-between gap-4 no-print">
        
        {/* Document Format Switcher */}
        <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-950 p-1.5 rounded-xl border border-slate-200 dark:border-slate-800">
          <button
            onClick={() => setDocumentFormat('estimate')}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-black transition ${
              documentFormat === 'estimate'
                ? 'bg-teal-600 text-white shadow-md ring-1 ring-teal-400'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Calculator className="w-4 h-4" />
            <span>1. Internal BOQ ESTIMATE (Company Sheet Format)</span>
          </button>

          <button
            onClick={() => setDocumentFormat('quotation')}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-black transition ${
              documentFormat === 'quotation'
                ? 'bg-amber-500 text-slate-950 shadow-md ring-1 ring-amber-400'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FileCheck className="w-4 h-4" />
            <span>2. Official Client QUOTATION (Image 1 Format)</span>
          </button>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setEditMode(!editMode)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition shadow-sm ${
              editMode
                ? 'bg-amber-400 text-slate-950 ring-2 ring-amber-400'
                : 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200'
            }`}
          >
            <Edit3 className="w-4 h-4" />
            <span>{editMode ? 'Lock Edit' : 'Edit Mode'}</span>
          </button>

          <button
            onClick={onSaveQuote}
            disabled={saving}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold shadow-md shadow-teal-600/20 transition hover:scale-[1.02] active:scale-95 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Estimate'}</span>
          </button>

          <ExportButtons quoteData={quoteData} customRef={printRef} />

          <button
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 text-xs font-bold transition"
            title="Print Quotation"
          >
            <Printer className="w-4 h-4" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* DOCUMENT PREVIEW CONTAINER */}
      {documentFormat === 'quotation' ? (
        /* FORMAT 1: OFFICIAL CLIENT QUOTATION (EXACT MATCH FOR IMAGE 1) */
        <div ref={printRef} className="w-full flex justify-center">
          <ClientQuotationDocument quoteData={quoteData} />
        </div>
      ) : (
        /* FORMAT 2: INTERNAL BOQ ESTIMATE SPREADSHEET (EXACT MATCH FOR SPREADSHEET TEMPLATE IMAGE) */
        <div className="w-full flex justify-center">
          <div
            ref={printRef}
            className="printable-area w-full max-w-[1250px] bg-white text-slate-900 rounded-xl p-6 shadow-2xl border border-slate-300 font-sans space-y-4 transition-all"
          >
            {/* 1. TOP DUAL BANNER HEADERS: SIGNAGE DETAILS (SAGE GREEN) & NIGHT VIEW (PEACH) */}
            <div className="grid grid-cols-12 gap-4">
              {/* Left Top Header: SIGNAGE DETAILS */}
              <div className="col-span-7 bg-[#D9F99D] text-slate-900 border border-slate-400 py-2.5 px-4 text-center font-black text-lg uppercase tracking-widest">
                SIGNAGE DETAILS
              </div>

              {/* Right Top Header: NIGHT VIEW */}
              <div className="col-span-5 bg-[#FEE2E2] text-slate-900 border border-slate-400 py-2.5 px-4 text-center font-black text-lg uppercase tracking-widest">
                NIGHT VIEW
              </div>
            </div>

            {/* 2. IMAGE PLACEMENT SLOTS AREA (MATCHING SPREADSHEET SLOTS) */}
            <div className="grid grid-cols-12 gap-4">
              {/* Left & Middle Slots (Under Signage Details) */}
              <div className="col-span-7 grid grid-cols-2 gap-4">
                {/* Signage Design Render Slot */}
                <div className="border border-slate-300 rounded bg-slate-50 min-h-[180px] p-2 flex flex-col items-center justify-center">
                  {images.signage ? (
                    <img src={images.signage} alt="Signage Design" className="max-h-40 w-auto object-contain rounded" />
                  ) : (
                    <span className="text-xs text-slate-400 font-medium italic">[ Signage Design Image Slot ]</span>
                  )}
                </div>

                {/* Site Day View Location Slot */}
                <div className="border border-slate-300 rounded bg-slate-50 min-h-[180px] p-2 flex flex-col items-center justify-center">
                  {images.day_view ? (
                    <img src={images.day_view} alt="Day View Placement" className="max-h-40 w-auto object-contain rounded" />
                  ) : (
                    <span className="text-xs text-slate-400 font-medium italic">[ Day Placement Image Slot ]</span>
                  )}
                </div>
              </div>

              {/* Right Slot (Under Night View Header) */}
              <div className="col-span-5 border border-slate-300 rounded bg-slate-50 min-h-[180px] p-2 flex flex-col items-center justify-center">
                {images.night_view ? (
                  <img src={images.night_view} alt="Night View" className="max-h-40 w-auto object-contain rounded" />
                ) : (
                  <span className="text-xs text-slate-400 font-medium italic">[ Illuminated Night View Image Slot ]</span>
                )}
              </div>
            </div>

            {/* 3. CLIENT METADATA BLOCK (SAGE GREEN BACKGROUND #D1E7DD MATCHING SPREADSHEET) */}
            <div className="bg-[#D1E7DD] border border-slate-400 p-3 text-xs font-bold grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-y-1.5 gap-x-6">
              <p><span className="text-slate-700 font-semibold">Clint Name : </span><span className="font-extrabold text-slate-900">{quoteData.client_name || 'Signature Foam'}</span></p>
              <p><span className="text-slate-700 font-semibold">Contact Number : </span><span className="font-mono text-slate-900">{quoteData.contact_number || '+91 98470 12345'}</span></p>
              <p><span className="text-slate-700 font-semibold">Place : </span><span className="text-slate-900">{quoteData.place || 'Kalayanthani'}</span></p>
              <p><span className="text-slate-700 font-semibold">Date : </span><span className="font-mono text-slate-900">{quoteData.quote_date || '24.07.2026'}</span></p>
              <p><span className="text-slate-700 font-semibold">Designer : </span><span className="text-slate-900">{quoteData.designer_name || 'Abhishek'}</span></p>
              <p><span className="text-slate-700 font-semibold">Estimater : </span><span className="text-slate-900">{quoteData.estimator_name || '-'}</span></p>
            </div>

            {/* 4. MAIN TABLE & MATERIAL CONSUMPTION IMAGES SIDE-BY-SIDE */}
            <div className="grid grid-cols-12 gap-4">
              {/* Left Column (Columns A-G): Main Material & Taxable Tables */}
              <div className="col-span-7 space-y-3">
                {/* Main Material Table */}
                <table className="w-full text-left text-xs border-collapse border border-slate-900">
                  <thead>
                    <tr className="bg-[#E9D5FF] text-slate-900 font-black text-[10.5px] uppercase border-b border-slate-900">
                      <th className="p-1.5 w-10 text-center border-r border-slate-900">SL NO</th>
                      <th className="p-1.5 border-r border-slate-900">ITEM</th>
                      <th className="p-1.5 w-24 text-center border-r border-slate-900">SIZE</th>
                      <th className="p-1.5 w-12 text-center border-r border-slate-900">UNIT</th>
                      <th className="p-1.5 w-12 text-center border-r border-slate-900">QTY</th>
                      <th className="p-1.5 w-14 text-right border-r border-slate-900">RATE</th>
                      <th className="p-1.5 w-24 text-right">MATERIAL AMOUNT</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-400 text-slate-900 font-semibold">
                    {(!quoteData.material_items || quoteData.material_items.length === 0) ? (
                      <tr>
                        <td colSpan="7" className="p-4 text-center text-slate-400 italic">No material items added</td>
                      </tr>
                    ) : (
                      quoteData.material_items.map((item, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="p-1 text-center font-mono border-r border-slate-400">{idx + 1}</td>
                          <td className="p-1 font-bold border-r border-slate-400">{item.name}</td>
                          <td className="p-1 text-center font-mono border-r border-slate-400 text-[10.5px] text-slate-700">
                            {item.description || (item.width > 0 && item.height > 0 ? `${item.width}" x ${item.height}"` : '-')}
                          </td>
                          <td className="p-1 text-center font-mono border-r border-slate-400">{item.unit || 'SQFT'}</td>
                          <td className="p-1 text-center font-mono font-bold border-r border-slate-400">{item.sqft}</td>
                          <td className="p-1 text-right font-mono border-r border-slate-400">{item.rate}</td>
                          <td className="p-1 text-right font-mono font-bold">{(item.total || 0).toLocaleString()}</td>
                        </tr>
                      ))
                    )}

                    {/* MATERIAL TOTAL ROW (ORANGE #FDBA74 MATCHING SPREADSHEET) */}
                    <tr className="bg-[#FDBA74] text-slate-950 font-black">
                      <td colSpan="6" className="p-1.5 text-right uppercase text-xs border-r border-slate-900">TOTAL</td>
                      <td className="p-1.5 text-right font-mono text-sm">{materialTotal.toLocaleString()}</td>
                    </tr>
                  </tbody>
                </table>

                {/* Taxable Items Table */}
                <table className="w-full text-left text-xs border-collapse border border-slate-900">
                  <thead>
                    <tr className="bg-[#E9D5FF] text-slate-900 font-black text-[10.5px] uppercase border-b border-slate-900">
                      <th colSpan="7" className="p-1.5">TAXABLE ITEMS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-400 text-slate-900 font-semibold">
                    {quoteData.expenses && Object.entries(quoteData.expenses).map(([key, val], idx) => {
                      if (!val || val <= 0) return null;
                      const labels = {
                        cnc: 'cnc cutting charge',
                        bending: 'channel bending charge',
                        labor: 'production labour',
                        erection: 'errection labour',
                        transport: 'transportation & freight',
                        recce: 'site visit & recce'
                      };
                      return (
                        <tr key={key} className="hover:bg-slate-50">
                          <td colSpan="6" className="p-1 font-bold border-r border-slate-400 capitalize">{labels[key] || key.replace(/_/g, ' ')}</td>
                          <td className="p-1 text-right font-mono font-bold font-sm">{(val).toLocaleString()}</td>
                        </tr>
                      );
                    })}

                    {/* TAXABLE LABOR TOTAL (ORANGE #FDBA74 MATCHING SPREADSHEET) */}
                    <tr className="bg-[#FDBA74] text-slate-950 font-black">
                      <td colSpan="6" className="p-1.5 text-right uppercase text-xs border-r border-slate-900">TOTAL</td>
                      <td className="p-1.5 text-right font-mono text-sm">{expensesTotal.toLocaleString()}</td>
                    </tr>

                    {/* SERVICE CHARGE (PROFIT MARGIN) ROW */}
                    <tr className="bg-slate-100 text-slate-900 font-medium">
                      <td colSpan="6" className="p-1 text-right text-[10.5px] border-r border-slate-400">
                        <span className="font-bold text-slate-950">service charge</span> -(design charges, site visit, recce, sampling charges, transportation) ({profitMarginPercent}%):
                      </td>
                      <td className="p-1 text-right font-mono font-bold text-emerald-800">{profitMarginAmount.toLocaleString()}</td>
                    </tr>

                    {/* PRE-TAX SUM ROW (ORANGE #FDBA74 MATCHING SPREADSHEET) */}
                    <tr className="bg-[#FDBA74] text-slate-950 font-black">
                      <td colSpan="6" className="p-1.5 text-right uppercase text-xs border-r border-slate-900">SUM</td>
                      <td className="p-1.5 text-right font-mono text-sm">{(quoteData.pre_tax_total || 0).toLocaleString()}</td>
                    </tr>

                    {/* TAX (GST 18%) ROW */}
                    <tr className="bg-slate-100 font-bold">
                      <td colSpan="6" className="p-1.5 text-right uppercase text-[11px] border-r border-slate-400">TAX ({quoteData.tax_percent || 18}%)</td>
                      <td className="p-1.5 text-right font-mono text-sky-900">{taxAmount.toLocaleString()}</td>
                    </tr>

                    {/* MAIN SIGNAGE TOTAL AMOUNT (BRIGHT GREEN #4ADE80 MATCHING SPREADSHEET) */}
                    <tr className="bg-[#4ADE80] text-slate-950 font-black">
                      <td colSpan="6" className="p-2 text-right uppercase text-xs border-r border-slate-900">TOTAL AMOUNT</td>
                      <td className="p-2 text-right font-mono text-base">{mainSignageTotal.toLocaleString()}</td>
                    </tr>
                  </tbody>
                </table>

                {/* Substructure Frame Table */}
                {quoteData.frame_items && quoteData.frame_items.length > 0 && (
                  <table className="w-full text-left text-xs border-collapse border border-slate-900 pt-2">
                    <tbody className="divide-y divide-slate-400 text-slate-900 font-semibold">
                      {quoteData.frame_items.map((fItem, fIdx) => (
                        <tr key={fIdx} className="hover:bg-slate-50">
                          <td className="p-1 font-bold border-r border-slate-400">{fItem.name}</td>
                          <td className="p-1 text-center font-mono w-24 border-r border-slate-400 text-slate-700">{fItem.description || '-'}</td>
                          <td className="p-1 text-center font-mono w-12 border-r border-slate-400">{fItem.sqft}</td>
                          <td className="p-1 text-right font-mono w-14 border-r border-slate-400">{fItem.rate}</td>
                          <td className="p-1 text-right font-mono font-bold w-24">{(fItem.total || 0).toLocaleString()}</td>
                        </tr>
                      ))}

                      <tr className="bg-slate-200 font-bold">
                        <td colSpan="4" className="p-1 text-right uppercase text-[11px] border-r border-slate-900">FRAME BASE SUBTOTAL</td>
                        <td className="p-1 text-right font-mono">{frameTotal.toLocaleString()}</td>
                      </tr>

                      <tr className="bg-slate-100 font-semibold">
                        <td colSpan="4" className="p-1 text-right text-[11px] border-r border-slate-400">FRAME MARGIN ({frameMarginPercent}%)</td>
                        <td className="p-1 text-right font-mono text-amber-800">{frameMarginAmount.toLocaleString()}</td>
                      </tr>

                      <tr className="bg-slate-100 font-semibold">
                        <td colSpan="4" className="p-1 text-right text-[11px] border-r border-slate-400">FRAME TAX ({quoteData.frame_tax_percent || 18}%)</td>
                        <td className="p-1 text-right font-mono text-sky-800">{frameTaxAmount.toLocaleString()}</td>
                      </tr>

                      <tr className="bg-slate-300 font-black">
                        <td colSpan="4" className="p-1.5 text-right uppercase text-xs border-r border-slate-900">SUBSTRUCTURE SECTION TOTAL</td>
                        <td className="p-1.5 text-right font-mono text-sm">{totalFrameSection.toLocaleString()}</td>
                      </tr>
                    </tbody>
                  </table>
                )}

                {/* COMBINED UNROUNDED & FINAL YELLOW HIGHLIGHTED BOX MATCHING SPREADSHEET */}
                <div className="pt-3 space-y-2 flex flex-col items-end">
                  <div className="flex items-center gap-6 text-xs font-mono font-bold text-slate-700">
                    <span>COMBINED UNROUNDED SUM :</span>
                    <span className="text-sm font-black text-slate-950">{grandTotal.toLocaleString()}</span>
                  </div>

                  {/* Highlighted Yellow Box (#FFFF00) */}
                  <div className="bg-[#FFFF00] text-slate-950 px-8 py-2.5 rounded border-2 border-slate-950 text-right font-black shadow-md">
                    <span className="text-3xl font-mono tracking-tight font-black">{roundedTotal.toLocaleString()}</span>
                  </div>
                </div>
              </div>

              {/* Right Column (Columns H-U): VERTICALLY STACKED MATERIAL CONSUMPTION DIAGRAMS */}
              <div className="col-span-5 space-y-3">
                {/* Right Top Header: METERIAL CONSEMPTION IMAGE */}
                <div className="bg-[#FEE2E2] text-slate-900 border border-slate-400 py-2.5 px-4 text-center font-black text-sm uppercase tracking-widest">
                  METERIAL CONSEMPTION IMAGE
                </div>

                <div className="border border-slate-300 rounded bg-slate-50 p-3 flex flex-col items-center space-y-4 min-h-[500px]">
                  {images.consumption.length === 0 ? (
                    <div className="text-center text-slate-400 text-xs p-10 italic space-y-2 my-auto">
                      <Grid className="w-10 h-10 mx-auto opacity-30 text-rose-500" />
                      <span>[ Material Consumption CAD Diagrams Space ]</span>
                    </div>
                  ) : (
                    images.consumption.map((imgUrl, idx) => (
                      <div key={idx} className="w-full flex flex-col items-center p-2 bg-white rounded border border-slate-300 shadow-sm">
                        <img
                          src={imgUrl}
                          alt={`Material Consumption Diagram ${idx + 1}`}
                          className="max-h-[500px] w-auto object-contain rounded"
                        />
                        <span className="text-[10px] font-bold text-slate-500 font-mono mt-1">
                          Diagram #{idx + 1}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3 BOTTOM NAVIGATION */}
      <div className="flex items-center justify-between pt-4 no-print">
        <button
          onClick={onPrevStep}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-300 font-semibold text-xs transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Manager Expenses (Step 2)</span>
        </button>

        <button
          onClick={onSaveQuote}
          disabled={saving}
          className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-white font-bold text-sm shadow-lg shadow-teal-500/25 transition-all transform hover:scale-[1.02] active:scale-95 disabled:opacity-50"
        >
          <Save className="w-5 h-5" />
          <span>{saving ? 'Saving Estimate...' : 'Save & Finalize BOQ Estimate'}</span>
        </button>
      </div>
    </div>
  );
}
