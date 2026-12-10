import React, { useState, useRef, useEffect } from 'react';
import { FileText, FileSpreadsheet, FileCode, Download, ChevronDown, Loader2, AlertCircle, X } from 'lucide-react';
import axios from 'axios';
import html2pdf from 'html2pdf.js';
import ClientQuotationDocument from './ClientQuotationDocument';

export default function ExportButtons({ quoteData, customRef = null, className = '', variant = 'full', documentFormat = 'quotation' }) {
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportingWord, setExportingWord] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [blockedNotice, setBlockedNotice] = useState(null);
  const hiddenPdfRef = useRef(null);
  const dropdownRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setDropdownOpen(false);
      }
    }
    if (dropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [dropdownOpen]);

  const isQuotationLocked = documentFormat === 'quotation' && quoteData?.approval_status !== 'approved';

  const checkApprovalBeforeExport = () => {
    if (isQuotationLocked) {
      setBlockedNotice('Client Quotation requires approval from Manoj P M, Shinod N T, Anish Kumar M K, or Manu Mahesh before export. Please switch to BOQ Estimate or Production Estimate to export those formats.');
      return false;
    }
    return true;
  };

  // Export PDF
  const handleExportPDF = async () => {
    if (!checkApprovalBeforeExport()) return;
    try {
      setExportingPdf(true);
      const rawElement = customRef?.current || hiddenPdfRef.current;
      if (!rawElement) {
        setBlockedNotice('Document element unavailable for PDF export.');
        setExportingPdf(false);
        return;
      }

      const element = rawElement.classList.contains('printable-area')
        ? rawElement
        : (rawElement.querySelector('.printable-area') || rawElement);

      const opt = {
        margin: [2, 0, 2, 0],
        filename: `${quoteData.quote_id || 'Quotation_Estimate'}.pdf`,
        image: { type: 'png' },
        html2canvas: {
          scale: 3.5,
          useCORS: true,
          logging: false,
          allowTaint: true,
          letterRendering: true,
          backgroundColor: '#ffffff'
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait', compress: true },
        pagebreak: {
          mode: ['avoid-all', 'css', 'legacy'],
          avoid: ['.pdf-avoid-break', '.pdf-proof-card', '.pdf-terms-box', 'tr', 'table']
        }
      };

      await html2pdf().set(opt).from(element).save();
    } catch (err) {
      console.error('PDF Export Error:', err);
      setBlockedNotice('Failed to generate PDF document.');
    } finally {
      setExportingPdf(false);
    }
  };

  // Export Excel (.xlsx)
  const handleExportExcel = async () => {
    if (!checkApprovalBeforeExport()) return;
    try {
      setExportingExcel(true);
      const payload = {
        ...quoteData,
        _customGstAmount: quoteData._customGstAmount || quoteData.gst_basis === 'full_quote',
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
      setBlockedNotice('Failed to generate Excel file.');
    } finally {
      setExportingExcel(false);
    }
  };

  // Export Word (.docx)
  const handleExportWord = async () => {
    if (!checkApprovalBeforeExport()) return;
    try {
      setExportingWord(true);
      const payload = {
        ...quoteData,
        _customGstAmount: quoteData._customGstAmount || quoteData.gst_basis === 'full_quote',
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
      setBlockedNotice('Failed to generate Word document.');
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

      {/* Download Dropdown Capsule */}
      <div className="relative" ref={dropdownRef}>
        <button
          type="button"
          onClick={() => setDropdownOpen(prev => !prev)}
          disabled={isAnyExporting}
          className={`flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800/80 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white font-bold text-xs rounded-xl border border-slate-200/90 dark:border-slate-700/80 shadow-2xs transition-all hover:scale-[1.02] active:scale-95 disabled:opacity-50 cursor-pointer ${
            dropdownOpen ? 'ring-2 ring-amber-500/30 dark:ring-amber-400/30 bg-slate-200/90 dark:bg-slate-700' : ''
          }`}
          title="Download in PDF, Excel, or Word format"
        >
          {isAnyExporting ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-500" />
          ) : (
            <Download className="w-3.5 h-3.5 text-amber-500" />
          )}
          <span>
            {exportingPdf ? 'Exporting PDF...' : exportingExcel ? 'Exporting Excel...' : exportingWord ? 'Exporting Word...' : 'Download'}
          </span>
          <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${dropdownOpen ? 'rotate-180' : ''}`} />
        </button>

        {dropdownOpen && (
          <div className="absolute right-0 top-full mt-1.5 w-60 bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200/90 dark:border-slate-800 p-1.5 z-50 animate-in fade-in zoom-in-95 duration-150 backdrop-blur-md">
            <div className="px-3 py-1.5 border-b border-slate-100 dark:border-slate-800/80 mb-1">
              <p className="text-[10px] font-black tracking-wider text-slate-400 uppercase">Export Formats</p>
            </div>

            {/* PDF Option */}
            <button
              type="button"
              onClick={() => { setDropdownOpen(false); handleExportPDF(); }}
              disabled={isAnyExporting}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-950 dark:hover:text-white transition cursor-pointer group"
            >
              <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-500 group-hover:scale-110 transition-transform shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-extrabold text-slate-900 dark:text-white">PDF Document</span>
                <span className="text-[10px] text-slate-400 font-normal">Official client print format</span>
              </div>
            </button>

            {/* Excel Option */}
            {documentFormat !== 'production' && (
            <button
              type="button"
              onClick={() => { setDropdownOpen(false); handleExportExcel(); }}
              disabled={isAnyExporting}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-950 dark:hover:text-white transition cursor-pointer group"
            >
              <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-500 group-hover:scale-110 transition-transform shrink-0">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-extrabold text-slate-900 dark:text-white">Excel Spreadsheet</span>
                <span className="text-[10px] text-slate-400 font-normal">Editable .xlsx spreadsheet</span>
              </div>
            </button>
            )}

            {/* Word Option */}
            {documentFormat !== 'production' && (
            <button
              type="button"
              onClick={() => { setDropdownOpen(false); handleExportWord(); }}
              disabled={isAnyExporting}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-950 dark:hover:text-white transition cursor-pointer group"
            >
              <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-500 group-hover:scale-110 transition-transform shrink-0">
                <FileCode className="w-4 h-4" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-extrabold text-slate-900 dark:text-white">Word Document</span>
                <span className="text-[10px] text-slate-400 font-normal">Editable .docx document</span>
              </div>
            </button>
            )}
          </div>
        )}
      </div>

      {/* IN-SYSTEM NOTICE MODAL */}
      {blockedNotice && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn no-print text-left">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 relative space-y-4">
            <button
              type="button"
              onClick={() => setBlockedNotice(null)}
              className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="p-2.5 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Notice
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Export Restriction
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {blockedNotice}
            </p>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setBlockedNotice(null)}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs shadow-lg shadow-amber-500/25 transition transform hover:scale-[1.02] active:scale-95 cursor-pointer"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
