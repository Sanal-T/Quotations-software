import React, { useState, useRef } from 'react';
import { 
  X, UploadCloud, FileSpreadsheet, Download, CheckCircle2, 
  AlertCircle, ChevronDown, ChevronUp, Layers, RefreshCw, Sparkles, Check, ArrowRight
} from 'lucide-react';
import axios from 'axios';

export default function PresetExcelImportModal({ isOpen, onClose, onImportSuccess }) {
  const fileInputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [previewData, setPreviewData] = useState(null);
  const [error, setError] = useState('');
  const [successResult, setSuccessResult] = useState(null);
  const [updateExisting, setUpdateExisting] = useState(true);
  const [expandedIndex, setExpandedIndex] = useState(null);

  if (!isOpen) return null;

  // Handle Drag & Drop
  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelected(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFileSelected(e.target.files[0]);
    }
  };

  // Upload and parse preview
  const handleFileSelected = async (file) => {
    if (!file.name.match(/\.(xlsx|xls|csv)$/i)) {
      setError('Please upload a valid Excel (.xlsx, .xls) or CSV file.');
      return;
    }

    setSelectedFile(file);
    setError('');
    setSuccessResult(null);
    setLoading(true);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('mode', 'preview');

      const res = await axios.post('/api/presets/import-excel', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      if (res.data && res.data.presets) {
        setPreviewData(res.data);
      } else {
        setError('No presets could be parsed from the file.');
      }
    } catch (err) {
      console.error('Failed to preview Excel file:', err);
      setError(err.response?.data?.error || 'Failed to read Excel file. Please check file format.');
      setPreviewData(null);
    } finally {
      setLoading(false);
    }
  };

  // Commit Import to Database
  const handleCommitImport = async () => {
    if (!selectedFile && !previewData) return;

    setImporting(true);
    setError('');

    try {
      const formData = new FormData();
      if (selectedFile) {
        formData.append('file', selectedFile);
      }
      formData.append('mode', 'commit');
      formData.append('updateExisting', updateExisting ? 'true' : 'false');
      if (previewData && previewData.presets) {
        formData.append('presetsData', JSON.stringify(previewData.presets));
      }

      const res = await axios.post('/api/presets/import-excel', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      setSuccessResult(res.data);
      if (onImportSuccess) {
        onImportSuccess();
      }
    } catch (err) {
      console.error('Failed to commit Excel import:', err);
      setError(err.response?.data?.error || 'Failed to import presets. Please try again.');
    } finally {
      setImporting(false);
    }
  };

  // Download Sample Template
  const handleDownloadTemplate = () => {
    window.location.href = '/api/presets/template-excel';
  };

  // Reset modal state
  const handleReset = () => {
    setSelectedFile(null);
    setPreviewData(null);
    setError('');
    setSuccessResult(null);
    setExpandedIndex(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const toggleExpand = (idx) => {
    setExpandedIndex(expandedIndex === idx ? null : idx);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-fadeIn">
        
        {/* Header */}
        <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white uppercase tracking-wide flex items-center gap-2">
                <span>Import Presets from Excel</span>
                <span className="px-2 py-0.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold rounded-full uppercase tracking-wider">
                  Bulk Catalog Updater
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Upload your spreadsheet (.xlsx, .xls, .csv) to auto-create or update preset materials and labour
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleDownloadTemplate}
              className="px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
              title="Download pre-formatted Excel template"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Template</span>
            </button>

            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 flex-1 overflow-y-auto space-y-5">

          {/* Success Message Banner */}
          {successResult && (
            <div className="p-5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 rounded-2xl text-emerald-800 dark:text-emerald-200 flex flex-col items-center text-center space-y-3">
              <div className="p-3 bg-emerald-500/20 rounded-full">
                <CheckCircle2 className="w-8 h-8 text-emerald-500" />
              </div>
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wide text-emerald-900 dark:text-emerald-100">
                  Import Completed Successfully!
                </h3>
                <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-1">
                  {successResult.message}
                </p>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  onClick={onClose}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow transition"
                >
                  Done & View Presets
                </button>
                <button
                  onClick={handleReset}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs rounded-xl hover:bg-slate-200 transition"
                >
                  Import Another File
                </button>
              </div>
            </div>
          )}

          {/* Error Message Banner */}
          {error && (
            <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-600 dark:text-red-400 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {!successResult && (
            <>
              {/* File Upload / Drag-and-drop Dropzone */}
              {!previewData ? (
                <div
                  onDragEnter={handleDrag}
                  onDragLeave={handleDrag}
                  onDragOver={handleDrag}
                  onDrop={handleDrop}
                  className={`border-2 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center text-center transition cursor-pointer ${
                    dragActive
                      ? 'border-amber-500 bg-amber-500/5 dark:bg-amber-500/10'
                      : 'border-slate-200 dark:border-slate-700 hover:border-amber-400 dark:hover:border-amber-500/50 bg-slate-50/50 dark:bg-slate-900/30'
                  }`}
                  onClick={() => fileInputRef.current && fileInputRef.current.click()}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx, .xls, .csv"
                    className="hidden"
                    onChange={handleFileChange}
                  />

                  <div className="p-4 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-2xl mb-3">
                    <UploadCloud className={`w-8 h-8 ${loading ? 'animate-bounce' : ''}`} />
                  </div>

                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    {loading ? 'Reading & Parsing Excel...' : 'Choose or Drag & Drop Excel File'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md">
                    Supports both Block Format (e.g. Preset title above <code className="px-1 py-0.5 bg-slate-200 dark:bg-slate-700 rounded text-slate-800 dark:text-slate-200 font-mono">item | unit | rate</code> table) and Tabular sheets.
                  </p>

                  <div className="mt-4 flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-400">
                    <span>Browse .xlsx, .xls or .csv</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              ) : (
                /* Selected File Header Bar */
                <div className="bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-lg">
                      <FileSpreadsheet className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        {selectedFile?.name}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {(selectedFile?.size / 1024).toFixed(1)} KB &bull; {previewData.total_found} Presets Detected
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={handleReset}
                    className="px-2.5 py-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition"
                  >
                    Change File
                  </button>
                </div>
              )}

              {/* Preview Section */}
              {previewData && (
                <div className="space-y-4">
                  {/* Summary Stat Pills */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl flex items-center gap-3">
                      <div className="p-2 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-lg">
                        <Layers className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-base font-black text-slate-900 dark:text-white font-mono">
                          {previewData.total_found}
                        </div>
                        <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
                          Total Presets
                        </div>
                      </div>
                    </div>

                    <div className="p-3 bg-emerald-500/5 dark:bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex items-center gap-3">
                      <div className="p-2 bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-lg">
                        <RefreshCw className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-base font-black text-emerald-600 dark:text-emerald-400 font-mono">
                          {previewData.updates_count}
                        </div>
                        <div className="text-[10px] uppercase tracking-wider font-bold text-emerald-600/80 dark:text-emerald-400/80">
                          Will Update Existing
                        </div>
                      </div>
                    </div>

                    <div className="p-3 bg-blue-500/5 dark:bg-blue-500/10 border border-blue-500/20 rounded-xl flex items-center gap-3">
                      <div className="p-2 bg-blue-500/20 text-blue-600 dark:text-blue-400 rounded-lg">
                        <Sparkles className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-base font-black text-blue-600 dark:text-blue-400 font-mono">
                          {previewData.creates_count}
                        </div>
                        <div className="text-[10px] uppercase tracking-wider font-bold text-blue-600/80 dark:text-blue-400/80">
                          New Presets To Create
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Conflict / Overwrite Toggle */}
                  <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-center justify-between">
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={updateExisting}
                        onChange={(e) => setUpdateExisting(e.target.checked)}
                        className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer"
                      />
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Update existing presets with matching title/ID with these materials and rates
                      </span>
                    </label>
                  </div>

                  {/* Preset Items List */}
                  <div className="border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden divide-y divide-slate-200 dark:divide-slate-700/80">
                    <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
                      <span>Detected Presets in Spreadsheet ({previewData.presets.length})</span>
                      <span>Click row to review items</span>
                    </div>

                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-700/50">
                      {previewData.presets.map((preset, idx) => {
                        const isExpanded = expandedIndex === idx;
                        const isUpdate = preset.action === 'update';

                        return (
                          <div key={idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-700/20 transition">
                            <div 
                              onClick={() => toggleExpand(idx)}
                              className="px-4 py-3 flex items-center justify-between cursor-pointer"
                            >
                              <div className="flex items-center gap-3">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-black font-mono ${
                                  isUpdate
                                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                                    : 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20'
                                }`}>
                                  {isUpdate ? `UPDATES #${preset.id || preset.matched_preset_id}` : 'NEW PRESET'}
                                </span>

                                <div>
                                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                                    {preset.id ? `#${preset.id} ` : ''}{preset.title}
                                  </div>
                                  <div className="text-[11px] text-slate-400 flex items-center gap-2">
                                    <span>{preset.category}</span>
                                    <span>&bull;</span>
                                    <span>{preset.material_count} Materials</span>
                                    <span>&bull;</span>
                                    <span>{preset.labour_count} Labour Charges</span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                <button className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                                  {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                </button>
                              </div>
                            </div>

                            {/* Expanded Breakdown */}
                            {isExpanded && (
                              <div className="px-4 pb-4 pt-1 bg-slate-50/50 dark:bg-slate-900/40 border-t border-slate-100 dark:border-slate-700/40 space-y-3">
                                {/* Materials Table */}
                                <div>
                                  <div className="text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider mb-1">
                                    Materials Catalog ({preset.material_items.length})
                                  </div>
                                  {preset.material_items.length > 0 ? (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs font-medium">
                                      {preset.material_items.map((m, mIdx) => (
                                        <div key={mIdx} className="px-2.5 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg flex items-center justify-between">
                                          <span className="truncate text-slate-800 dark:text-slate-200">{m.name}</span>
                                          <span className="text-amber-600 dark:text-amber-400 font-mono text-[11px] font-bold">
                                            ₹{m.rate} / {m.unit}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  ) : (
                                    <div className="text-xs text-slate-400 italic">No material items detected</div>
                                  )}
                                </div>

                                {/* Labour Table */}
                                <div>
                                  <div className="text-[10px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider mb-1">
                                    Operational & Labour Charges ({preset.labour_items.length})
                                  </div>
                                  {preset.labour_items.length > 0 ? (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs font-medium">
                                      {preset.labour_items.map((l, lIdx) => (
                                        <div key={lIdx} className="px-2.5 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg flex items-center justify-between">
                                          <span className="truncate text-slate-800 dark:text-slate-200">
                                            {l.name} {l.size && l.size !== '-' ? `(${l.size})` : ''}
                                          </span>
                                          <span className="text-blue-600 dark:text-blue-400 font-mono text-[11px] font-bold">
                                            ₹{l.rate} / {l.unit}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  ) : (
                                    <div className="text-xs text-slate-400 italic">No labour charges detected</div>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

        </div>

        {/* Modal Footer Actions */}
        <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between">
          <div>
            {previewData && (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Ready to import <strong className="text-slate-900 dark:text-white">{previewData.presets.length}</strong> presets into database
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              disabled={importing}
              className="px-4 py-2 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-300 font-semibold text-xs rounded-xl transition"
            >
              Cancel
            </button>

            {previewData && !successResult && (
              <button
                onClick={handleCommitImport}
                disabled={importing}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md transition flex items-center gap-2 disabled:opacity-50"
              >
                {importing ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Importing to Database...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Confirm & Import {previewData.presets.length} Presets</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
