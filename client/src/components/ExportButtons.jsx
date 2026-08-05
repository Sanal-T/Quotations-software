import React, { useState, useRef } from 'react';
import { FileText, FileSpreadsheet, FileCode, Download, Loader2 } from 'lucide-react';
import axios from 'axios';
import html2pdf from 'html2pdf.js';
import ClientQuotationDocument from './ClientQuotationDocument';

export default function ExportButtons({ quoteData, customRef = null, className = '', variant = 'full' }) {
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportingWord, setExportingWord] = useState(false);
  const hiddenPdfRef = useRef(null);

  // Export PDF
  const handleExportPDF = async () => {
    try {
      setExportingPdf(true);
      const element = customRef?.current || hiddenPdfRef.current;
      if (!element) {
        alert('Document element unavailable for PDF export.');
        setExportingPdf(false);
        return;
      }

      const opt = {
        margin: [6, 6, 6, 6],
        filename: `${quoteData.quote_id || 'Interext_Quotation'}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, logging: false },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      };

      await html2pdf().set(opt).from(element).save();
    } catch (err) {
      console.error('PDF Export Error:', err);
      alert('Failed to generate PDF document.');
    } finally {
      setExportingPdf(false);
    }
  };

  // Export Excel (.xlsx)
  const handleExportExcel = async () => {
    try {
      setExportingExcel(true);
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
      console.error('Excel Export Error:', err);
      alert('Failed to generate Excel file.');
    } finally {
      setExportingExcel(false);
    }
  };

  // Export Word (.docx)
  const handleExportWord = async () => {
    try {
      setExportingWord(true);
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
      console.error('Word Export Error:', err);
      alert('Failed to generate Word document.');
    } finally {
      setExportingWord(false);
    }
  };

  const isAnyExporting = exportingPdf || exportingExcel || exportingWord;

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      {/* Offscreen element for PDF rendering when customRef is not present */}
      {!customRef && (
        <div className="fixed -left-[9999px] -top-[9999px] width-[850px] bg-white text-black p-0 pointer-events-none z-[-100]">
          <div ref={hiddenPdfRef}>
            <ClientQuotationDocument quoteData={quoteData} />
          </div>
        </div>
      )}

      {/* PDF Download Button */}
      <button
        type="button"
        disabled={isAnyExporting}
        onClick={handleExportPDF}
        className="flex items-center gap-2 px-3.5 py-2 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white font-medium text-xs rounded-xl shadow-md hover:shadow-lg transition-all duration-200 disabled:opacity-50"
        title="Download official PDF document"
      >
        {exportingPdf ? (
          <Loader2 className="w-4 h-4 animate-spin text-white" />
        ) : (
          <FileText className="w-4 h-4 text-white" />
        )}
        <span>PDF</span>
      </button>

      {/* Excel Download Button */}
      <button
        type="button"
        disabled={isAnyExporting}
        onClick={handleExportExcel}
        className="flex items-center gap-2 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-medium text-xs rounded-xl shadow-md hover:shadow-lg transition-all duration-200 disabled:opacity-50"
        title="Download Excel BOQ spreadsheet (.xlsx)"
      >
        {exportingExcel ? (
          <Loader2 className="w-4 h-4 animate-spin text-white" />
        ) : (
          <FileSpreadsheet className="w-4 h-4 text-white" />
        )}
        <span>Excel</span>
      </button>

      {/* Word Download Button */}
      <button
        type="button"
        disabled={isAnyExporting}
        onClick={handleExportWord}
        className="flex items-center gap-2 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-medium text-xs rounded-xl shadow-md hover:shadow-lg transition-all duration-200 disabled:opacity-50"
        title="Download Word document (.docx)"
      >
        {exportingWord ? (
          <Loader2 className="w-4 h-4 animate-spin text-white" />
        ) : (
          <FileCode className="w-4 h-4 text-white" />
        )}
        <span>Word</span>
      </button>
    </div>
  );
}
