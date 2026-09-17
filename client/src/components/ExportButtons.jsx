import React, { useState, useRef } from 'react';
import { FileText, FileSpreadsheet, FileCode, Download, Loader2 } from 'lucide-react';
import axios from 'axios';
import html2pdf from 'html2pdf.js';
import ClientQuotationDocument from './ClientQuotationDocument';

export default function ExportButtons({ quoteData, customRef = null, className = '', variant = 'full', documentFormat = 'quotation' }) {
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportingWord, setExportingWord] = useState(false);
  const hiddenPdfRef = useRef(null);

  // Export PDF
  const handleExportPDF = async () => {
    try {
      setExportingPdf(true);
      const rawElement = customRef?.current || hiddenPdfRef.current;
      if (!rawElement) {
        alert('Document element unavailable for PDF export.');
        setExportingPdf(false);
        return;
      }

      const element = rawElement.classList.contains('printable-area')
        ? rawElement
        : (rawElement.querySelector('.printable-area') || rawElement);

      const opt = {
        margin: [2, 0, 2, 0],
        filename: `${quoteData.quote_id || 'Quotation_Estimate'}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: {
          scale: 2.5,
          useCORS: true,
          logging: false,
          allowTaint: true,
          windowWidth: 800,
          scrollX: 0,
          scrollY: 0
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: {
          mode: ['avoid-all', 'css', 'legacy'],
          avoid: ['.pdf-avoid-break', '.pdf-proof-card', '.pdf-terms-box', 'tr', 'table']
        }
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
      const payload = {
        ...quoteData,
        documentFormat: documentFormat || quoteData.documentFormat || 'quotation'
      };
      const res = await axios.post('/api/export/excel', payload, {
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
      const payload = {
        ...quoteData,
        documentFormat: documentFormat || quoteData.documentFormat || 'quotation'
      };
      const res = await axios.post('/api/export/docx', payload, {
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
    <div className={`flex items-center gap-1.5 ${className}`}>
      {/* Offscreen element for PDF rendering when customRef is not present */}
      {!customRef && (
        <div
          className="fixed -left-[9999px] -top-[9999px] w-[800px] min-w-[800px] max-w-[800px] bg-white text-black p-0 pointer-events-none z-[-100] box-border"
          style={{ width: '800px', minWidth: '800px', maxWidth: '800px' }}
        >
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
        className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white font-bold text-xs rounded-lg shadow-xs transition hover:scale-[1.02] active:scale-95 disabled:opacity-50"
        title="Download official PDF document"
      >
        {exportingPdf ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
        ) : (
          <FileText className="w-3.5 h-3.5 text-white" />
        )}
        <span>PDF</span>
      </button>

      {/* Excel Download Button */}
      <button
        type="button"
        disabled={isAnyExporting}
        onClick={handleExportExcel}
        className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold text-xs rounded-lg shadow-xs transition hover:scale-[1.02] active:scale-95 disabled:opacity-50"
        title="Download Excel spreadsheet (.xlsx)"
      >
        {exportingExcel ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
        ) : (
          <FileSpreadsheet className="w-3.5 h-3.5 text-white" />
        )}
        <span>Excel</span>
      </button>

      {/* Word Download Button */}
      <button
        type="button"
        disabled={isAnyExporting}
        onClick={handleExportWord}
        className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold text-xs rounded-lg shadow-xs transition hover:scale-[1.02] active:scale-95 disabled:opacity-50"
        title="Download Word document (.docx)"
      >
        {exportingWord ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
        ) : (
          <FileCode className="w-3.5 h-3.5 text-white" />
        )}
        <span>Word</span>
      </button>
    </div>
  );
}
