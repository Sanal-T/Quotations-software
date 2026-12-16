import React, { useState, useEffect, useRef, useMemo } from 'react';
import { isAcpWorkCategory } from '../utils/presetUtils';
import { convertSheetRateOnUnitChange } from '../utils/unitUtils';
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
  Calculator,
  Layers,
  Plus,
  Trash2,
  Lock,
  Unlock,
  ShieldAlert,
  History,
  Wrench,
  CheckCircle2,
  XCircle,
  UserCheck,
  X
} from 'lucide-react';
import axios from 'axios';
import html2pdf from 'html2pdf.js';

import ClientQuotationDocument from './ClientQuotationDocument';
import ProductionEstimateDocument from './ProductionEstimateDocument';
import OptionTabs from './OptionTabs';
import OptionComparisonView from './OptionComparisonView';
import ExportButtons from './ExportButtons';
import { getClientQuotationPricing, getFrameItemWeight } from '../utils/productUtils';
import { canUnlockQuote, canLockQuote, canApproveQuote, DESIGNATED_APPROVERS } from '../utils/authUtils';
import { useDialog } from '../context/DialogContext';
import { formatIndianDateTime } from '../utils/dateUtils';
import { isRevisionOptionReadOnly } from '../utils/optionRevision';

export default function Step3QuotationView({
  currentUser,
  quoteData,
  updateQuoteData,
  onSaveQuote,
  saveBeforeApproval,
  onWorkflowUpdate,
  onPrevStep,
  saving,
  canUndo,
  canRedo,
  undo,
  redo,
  undoCount = 0,
  redoCount = 0,
  onOpenUndoHistory = null,
  isLocked,
  onLockQuote,
  onUnlockQuote,
  onOpenHistory
}) {
  const isApproved = quoteData?.approval_status === 'approved';
  const canApprove = canApproveQuote(currentUser);
  const { confirm, alert } = useDialog();

  const [documentFormat, setDocumentFormat] = useState(() => {
    // When forwarded from Estimator Part, if not yet approved, default to BOQ Estimate
    if (quoteData?.approval_status !== 'approved') {
      return 'estimate';
    }
    return localStorage.getItem('interext_doc_format') || 'estimate';
  }); // 'quotation' (Official Client Quote) | 'estimate' (BOQ Estimate Sheet) | 'production' (Production Estimate)

  useEffect(() => {
    if (documentFormat) {
      localStorage.setItem('interext_doc_format', documentFormat);
    }
  }, [documentFormat]);

  // When an unapproved quote loads, default to BOQ Estimate. When approved, switch to Client Quotation!
  useEffect(() => {
    if (quoteData?.approval_status === 'approved') {
      setDocumentFormat('quotation');
    } else if (quoteData?.approval_status && quoteData.approval_status !== 'approved') {
      setDocumentFormat('estimate');
    }
  }, [quoteData?.quote_id, quoteData?.approval_status]);

  const [approvalNotes, setApprovalNotes] = useState(quoteData?.approval_notes || '');
  const [approvalFeedback, setApprovalFeedback] = useState(null);
  const [isApproving, setIsApproving] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);

  // In-system dialog modal states (replacing browser alerts/prompts)
  const [showApprovalSuccessModal, setShowApprovalSuccessModal] = useState(false);
  const [showRevisionModal, setShowRevisionModal] = useState(false);
  const [revisionReasonInput, setRevisionReasonInput] = useState('');
  const [revisionOptionId, setRevisionOptionId] = useState('');
  const [revisionError, setRevisionError] = useState('');
  const [inSystemNotice, setInSystemNotice] = useState(null);

  const handleApproveQuote = async () => {
    if (!canApprove) {
      setApprovalFeedback({ type: 'error', message: 'Access Restricted: Approval is required from Manoj P M, Shinod N T, Anish Kumar M K, or Manu Mahesh.' });
      return;
    }
    try {
      setIsApproving(true);
      setApprovalFeedback(null);
      const quoteId = quoteData.quote_id || quoteData.id;
      const { data: saved } = await axios.post(`/api/quotes/${quoteId}/approve`, {
        currentUser,
        row_revision: await saveBeforeApproval(),
        notes: approvalNotes || 'Approved for Client Quotation release'
      });
      onWorkflowUpdate(saved);
      setDocumentFormat('quotation');
      setShowApprovalSuccessModal(true);
    } catch (err) {
      console.error('Approval failed:', err);
      setApprovalFeedback({ type: 'error', message: err.response?.data?.error || 'Failed to approve quotation.' });
    } finally {
      setIsApproving(false);
    }
  };

  const handleOpenRevisionModal = () => {
    if (!canApprove) {
      setApprovalFeedback({ type: 'error', message: 'Access Restricted: Only Manoj P M, Shinod N T, Anish Kumar M K, or Manu Mahesh can request revisions.' });
      return;
    }
    setRevisionOptionId(String(quoteData.options?.[quoteData.activeOptionIndex ?? 0]?.id ?? ''));
    setRevisionError('');
    setRevisionReasonInput(approvalNotes || 'Needs cost or margin adjustment');
    setShowRevisionModal(true);
  };

  const handleConfirmReject = async () => {
    const reason = revisionReasonInput.trim() || 'Needs cost or margin adjustment';

    try {
      setIsRejecting(true);
      setRevisionError('');
      const quoteId = quoteData.quote_id || quoteData.id;
      const { data: saved } = await axios.post(`/api/quotes/${quoteId}/reject`, {
        option_id: revisionOptionId,
        row_revision: isApproved ? quoteData.row_revision : await saveBeforeApproval(),
        notes: reason
      });
      onWorkflowUpdate(saved);
      setShowRevisionModal(false);
      if (onPrevStep) {
        onPrevStep();
      }
    } catch (err) {
      console.error('Revision request failed:', err);
      setRevisionError(err.response?.data?.error || err.message || 'Failed to request revision.');
    } finally {
      setIsRejecting(false);
    }
  };

  const locked = Boolean(isLocked || quoteData?.is_locked);
  const optionReadOnly = isRevisionOptionReadOnly(quoteData);
  const canEditDocument = !locked && !isApproved && !optionReadOnly;
  const awaitingForward = quoteData.revision_option_id && quoteData.approval_status === 'rejected';
  const canUnlock = canUnlockQuote(currentUser, quoteData);
  const canLock = canLockQuote(currentUser);

  const [editMode, setEditMode] = useState(false);

  useEffect(() => {
    if (!canEditDocument && editMode) {
      setEditMode(false);
    }
  }, [canEditDocument, editMode]);

  useEffect(() => {
    const handleGlobalEditToggle = (e) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'e') {
        if (canEditDocument) {
          e.preventDefault();
          setEditMode(prev => !prev);
        }
      }
    };
    window.addEventListener('keydown', handleGlobalEditToggle);
    return () => window.removeEventListener('keydown', handleGlobalEditToggle);
  }, [canEditDocument]);

  const [exporting, setExporting] = useState(false);
  const [isComparisonActive, setIsComparisonActive] = useState(false);
  const printRef = useRef(null);

  const products = Array.isArray(quoteData.products) && quoteData.products.length > 0
    ? quoteData.products
    : [
        {
          id: 'prod_1',
          title: quoteData.project_name || '',
          specification: quoteData.specification || quoteData.work_description || '',
          material_items: quoteData.material_items || [],
          expenses: quoteData.expenses || {},
          frame_items: quoteData.frame_items || [],
          images: quoteData.images || { signage: quoteData.mockup_image || '' },
          profit_percent: quoteData.profit_percent !== undefined ? quoteData.profit_percent : 40,
          profit_amount: quoteData.profit_amount || 0,
          material_total: quoteData.material_total || 0,
          expenses_total: quoteData.expenses_total || 0,
          subtotal: quoteData.subtotal || 0,
          grand_total: quoteData.grand_total || 0,
          rounded_total: quoteData.rounded_total || 0
        }
      ];

  const [selectedEstimateProductIdx, setSelectedEstimateProductIdx] = useState(0);

  const currentProd = (typeof selectedEstimateProductIdx === 'number'
    ? (products[selectedEstimateProductIdx] || products[0])
    : products[0]) || {};

  const clientPricing = getClientQuotationPricing(quoteData);
  const roundOffAmount = String(clientPricing.roundOffProductId) === String(currentProd.id)
    ? clientPricing.roundOff : 0;

  // Safely parse materials
  let currentMaterials = [];
  if (Array.isArray(currentProd.material_items)) {
    currentMaterials = currentProd.material_items;
  } else if (typeof currentProd.material_items === 'string') {
    try { currentMaterials = JSON.parse(currentProd.material_items); } catch(e) { currentMaterials = []; }
  }
  if (!Array.isArray(currentMaterials)) currentMaterials = [];

  const displayMaterials = editMode
    ? currentMaterials
    : currentMaterials.filter(item => item && typeof item.name === 'string' && item.name.trim() !== '');

  // Safely parse images
  let rawImages = currentProd.images || {};
  if (typeof rawImages === 'string') {
    try { rawImages = JSON.parse(rawImages); } catch (e) { rawImages = {}; }
  }
  if (!rawImages || typeof rawImages !== 'object') rawImages = {};

  let consumptionList = [];
  if (Array.isArray(rawImages.consumption)) {
    consumptionList = rawImages.consumption;
  } else if (typeof rawImages.consumption === 'string') {
    try {
      const parsed = JSON.parse(rawImages.consumption);
      consumptionList = Array.isArray(parsed) ? parsed : (parsed ? [parsed] : []);
    } catch (e) {
      consumptionList = rawImages.consumption ? [rawImages.consumption] : [];
    }
  }

  const images = {
    signage: rawImages.signage || currentProd.mockup_image || '',
    day_view: rawImages.day_view || '',
    night_view: rawImages.night_view || '',
    consumption: consumptionList
  };

  // Export to PDF
  const handleExportPDF = () => {
    const element = printRef.current;
    if (!element) return;

    setExporting(true);

    const opt = {
      margin: [2, 0, 2, 0],
      filename: `${quoteData.quote_id || 'Interext_Quotation'}_${documentFormat}.pdf`,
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
      const res = await axios.post('/api/export/excel', { ...quoteData, documentFormat }, {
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
      setInSystemNotice('Failed to generate Excel file.');
    } finally {
      setExporting(false);
    }
  };

  // Export to Word (.docx)
  const handleExportWord = async () => {
    try {
      setExporting(true);
      const res = await axios.post('/api/export/docx', { ...quoteData, documentFormat }, {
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
      setInSystemNotice('Failed to generate Word document.');
    } finally {
      setExporting(false);
    }
  };

  const [printing, setPrinting] = useState(false);

  const handlePrint = async () => {
    if (documentFormat === 'quotation' && !isApproved) {
      setInSystemNotice('Client Quotation requires approval from Manoj P M, Shinod N T, Anish Kumar M K, or Manu Mahesh before printing. You can print the BOQ Estimate or Production Estimate.');
      return;
    }
    try {
      setPrinting(true);
      const rawElement = printRef.current;
      if (!rawElement) {
        setInSystemNotice('Document element unavailable for printing.');
        setPrinting(false);
        return;
      }

      const element = rawElement.classList.contains('printable-area')
        ? rawElement
        : (rawElement.querySelector('.printable-area') || rawElement);

      const opt = {
        margin: [2, 0, 2, 0],
        filename: `${quoteData.quote_id || 'Quotation'}.pdf`,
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

      const pdfBlob = await html2pdf().set(opt).from(element).output('blob');
      const blobUrl = URL.createObjectURL(pdfBlob);

      let iframe = document.getElementById('pdf-print-iframe');
      if (!iframe) {
        iframe = document.createElement('iframe');
        iframe.id = 'pdf-print-iframe';
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        iframe.style.visibility = 'hidden';
        document.body.appendChild(iframe);
      }

      iframe.src = blobUrl;
      iframe.onload = () => {
        setTimeout(() => {
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
        }, 300);
      };
    } catch (err) {
      console.error('Print Error:', err);
      alert({
        title: 'Print Error',
        message: 'Failed to prepare PDF for printing. Please try again.',
        type: 'danger'
      });
    } finally {
      setPrinting(false);
    }
  };

  // Mathematical engine variables for selected product estimate
  const materialTotal = parseFloat(currentProd.material_total) || 0;
  const expensesTotal = parseFloat(currentProd.expenses_total) || 0;
  const profitMarginPercent = currentProd.profit_percent !== undefined ? (parseFloat(currentProd.profit_percent) || 0) : 40;
  const profitMarginAmount = parseFloat(currentProd.profit_amount) || 0;
  
  const isFrameIncluded = currentProd.include_frame !== undefined
    ? Boolean(currentProd.include_frame)
    : (Array.isArray(currentProd.frame_items) && currentProd.frame_items.length > 0);
  const currentFrameItems = isFrameIncluded && Array.isArray(currentProd.frame_items) ? currentProd.frame_items : [];

  const frameTotal = isFrameIncluded ? (parseFloat(currentProd.frame_total) || 0) : 0;
  const frameMarginPercent = currentProd.frame_margin_percent !== undefined ? (parseFloat(currentProd.frame_margin_percent) || 0) : 30;
  const frameMarginAmount = isFrameIncluded ? (parseFloat(currentProd.frame_margin_amount) || 0) : 0;
  const totalFrameSection = isFrameIncluded ? (parseFloat(currentProd.total_frame_section) || frameTotal) : 0;

  // Split: 15% Design/Recce/Transport & 25% Service Charge
  // Signage Subtotal includes Materials and Processing/Labor Expenses
  const combinedSubtotal = parseFloat(currentProd.subtotal) || (materialTotal + expensesTotal);
  const designTransportPercent = currentProd.design_transport_percent !== undefined
    ? (parseFloat(currentProd.design_transport_percent) || 0)
    : (profitMarginPercent === 40 ? 15 : Number((profitMarginPercent * (15 / 40)).toFixed(2)));
  const serviceChargePercent = currentProd.service_charge_percent !== undefined
    ? (parseFloat(currentProd.service_charge_percent) || 0)
    : (profitMarginPercent === 40 ? 25 : Number((profitMarginPercent * (25 / 40)).toFixed(2)));
  const designTransportAmount = currentProd.design_transport_amount !== undefined
    ? (parseFloat(currentProd.design_transport_amount) || 0)
    : Number(((combinedSubtotal * designTransportPercent) / 100).toFixed(2));
  const serviceChargeAmount = currentProd.service_charge_amount !== undefined
    ? (parseFloat(currentProd.service_charge_amount) || 0)
    : Number(((combinedSubtotal * serviceChargePercent) / 100).toFixed(2));

  const mainSignageTotal = parseFloat(currentProd.main_signage_total) || (parseFloat(currentProd.pre_tax_total) || (combinedSubtotal + profitMarginAmount));

  const isManualCustomTotal = Boolean(
    currentProd.custom_amount_override ||
    (currentProd.custom_rounded_total !== undefined && parseFloat(currentProd.custom_rounded_total) > 0)
  );
  const calculatedGrandTotal = mainSignageTotal + (isFrameIncluded ? totalFrameSection : 0);
  const grandTotal = isManualCustomTotal
    ? (parseFloat(currentProd.grand_total) || calculatedGrandTotal)
    : calculatedGrandTotal;
  const roundedTotal = isManualCustomTotal
    ? (parseFloat(currentProd.custom_rounded_total) || parseFloat(currentProd.rounded_total) || Math.round(grandTotal))
    : Math.round(grandTotal);

  const overallRoundedTotal = parseFloat(quoteData.rounded_total) || products.reduce((acc, p) => acc + (parseFloat(p.rounded_total) || 0), 0);

  // Extract all active Labour & Other charges to combine into single continuous table
  const expenseEntries = useMemo(() => {
    let rawExpenses = currentProd?.expenses;
    if (typeof rawExpenses === 'string') {
      try { rawExpenses = JSON.parse(rawExpenses); } catch (e) { rawExpenses = {}; }
    }
    if (!rawExpenses || typeof rawExpenses !== 'object' || (typeof rawExpenses === 'object' && Object.keys(rawExpenses).length === 0)) {
      rawExpenses = quoteData?.expenses || {};
      if (typeof rawExpenses === 'string') {
        try { rawExpenses = JSON.parse(rawExpenses); } catch (e) { rawExpenses = {}; }
      }
    }
    if (!rawExpenses || typeof rawExpenses !== 'object') {
      rawExpenses = {};
    }

    const labels = {
      cnc: 'CNC Cutting Charge',
      bending: 'Channel Bending Charge',
      labor: 'Production Labour',
      erection: 'Erection Labour',
      transport: 'Transportation Charges',
      recce: 'Site Visit & Recce',
      sampling: 'Sampling & Mockup',
      cnc_cutting_charge: 'CNC Cutting Charge',
      channel_bending_charge: 'Channel Bending Charge',
      production_labour: 'Production Labour',
      erection_labour: 'Erection Labour',
      transportation_charges: 'Transportation Charges'
    };
    const defaultUnits = {
      cnc: 'Sq.Ft',
      cnc_cutting_charge: 'Sq.Ft',
      bending: 'Mtr',
      channel_bending_charge: 'Mtr',
      labor: 'LS',
      production_labour: 'LS',
      erection: 'LS',
      erection_labour: 'LS',
      transport: 'Km',
      transportation_charges: 'Km',
      recce: 'LS',
      sampling: 'Job'
    };

    const isAcp = isAcpWorkCategory(currentProd?.category || quoteData?.category);

    if (Array.isArray(rawExpenses)) {
      return rawExpenses
        .filter(item => {
          if (!item || typeof item !== 'object') return false;
          if (isAcp) return true;
          const amt = parseFloat(item.cost !== undefined ? item.cost : (item.amount !== undefined ? item.amount : item.total)) || 0;
          const qty = parseFloat(item.qty) || 0;
          return amt > 0 || qty > 0;
        })
        .map(item => {
          const name = typeof item === 'object' && item !== null ? (item.name || item.title || 'Labour Charge') : 'Labour Charge';
          const size = typeof item === 'object' && item !== null ? (item.size || '-') : '-';
          const defaultU = defaultUnits[item.key] || defaultUnits[name.toLowerCase().replace(/[^a-z0-9]/g, '_')] || 'Job';
          const unit = (typeof item === 'object' && item !== null && item.unit && item.unit !== 'Job') ? item.unit : defaultU;
          const qty = typeof item === 'object' && item !== null ? (item.qty !== undefined ? (parseFloat(item.qty) || 0) : 0) : 0;
          const rate = typeof item === 'object' && item !== null ? (item.rate !== undefined ? (parseFloat(item.rate) || 0) : (parseFloat(item.amount) || 0)) : 0;
          const amt = typeof item === 'object' && item !== null ? parseFloat(item.cost !== undefined ? item.cost : (item.amount !== undefined ? item.amount : item.total)) || Number((qty * rate).toFixed(2)) : 0;
          return { name, size, unit, qty, rate, amount: amt };
        });
    }

    return Object.entries(rawExpenses)
      .filter(([key, val]) => {
        if (!val) return false;
        if (isAcp) return true;
        const amt = typeof val === 'object' && val !== null ? parseFloat(val.cost !== undefined ? val.cost : (val.amount !== undefined ? val.amount : val.total)) || 0 : parseFloat(val) || 0;
        const qty = typeof val === 'object' && val !== null && val.qty !== undefined ? parseFloat(val.qty) || 0 : 0;
        if (typeof val === 'object' && val !== null) {
          return amt > 0 || qty > 0 || (val.name && !val.name.toLowerCase().includes('default'));
        }
        return amt > 0;
      })
      .map(([key, val]) => {
        const isObj = typeof val === 'object' && val !== null;
        const defaultName = labels[key] || key.split('_').filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        const defaultU = defaultUnits[key] || 'Job';
        const name = isObj ? (val.name || defaultName) : defaultName;
        const size = isObj ? (val.size || '-') : '-';
        const unit = (isObj && val.unit && val.unit !== 'Job') ? val.unit : defaultU;
        const qty = isObj && val.qty !== undefined ? (parseFloat(val.qty) || 0) : 0;
        const rate = isObj && val.rate !== undefined ? (parseFloat(val.rate) || 0) : 0;
        const amt = isObj ? parseFloat(val.cost !== undefined ? val.cost : (val.amount !== undefined ? val.amount : val.total)) || Number((qty * rate).toFixed(2)) : parseFloat(val) || 0;
        return { name, size, unit, qty, rate, amount: amt };
      });
  }, [currentProd?.expenses, currentProd?.category, quoteData?.expenses, quoteData?.category]);

  const updateCurrentProd = (updatedFields) => {
    if (!updateQuoteData) return;
    const prodIdx = typeof selectedEstimateProductIdx === 'number' ? selectedEstimateProductIdx : 0;
    const updatedProducts = products.map((p, idx) => {
      if (idx !== prodIdx) return p;
      return { ...p, ...updatedFields };
    });
    updateQuoteData({ products: updatedProducts });
  };

  const handleMetadataChange = (field, val) => {
    if (!updateQuoteData) return;
    if (field === 'product_title') {
      updateCurrentProd({ title: val });
    } else {
      updateQuoteData({ [field]: val });
    }
  };

  const handleMaterialChange = (matIdx, field, val) => {
    const updatedMats = currentMaterials.map((m, i) => {
      if (i !== matIdx) return m;
      const copy = { ...m, [field]: val };
      if (field === 'unit') {
        const prevUnit = m.unit || 'SQFT';
        copy.rate = convertSheetRateOnUnitChange(copy.name, copy.rate, prevUnit, val);
      }
      if (field === 'total') {
        const t = parseFloat(val) || 0;
        const qty = parseFloat(copy.sqft) || 1;
        copy.total = t;
        copy.rate = qty > 0 ? Number((t / qty).toFixed(2)) : t;
      } else {
        const qty = parseFloat(field === 'sqft' ? val : copy.sqft) || 0;
        const rate = parseFloat(field === 'rate' ? (field === 'unit' ? copy.rate : val) : copy.rate) || 0;
        copy.total = Number((qty * rate).toFixed(2));
      }
      return copy;
    });

    const newMatTotal = updatedMats.reduce((acc, m) => acc + (parseFloat(m.total) || 0), 0);
    const newCombinedSubtotal = newMatTotal + expensesTotal;
    const newDesignAmt = Number(((newCombinedSubtotal * designTransportPercent) / 100).toFixed(2));
    const newServiceAmt = Number(((newCombinedSubtotal * serviceChargePercent) / 100).toFixed(2));
    const newProfitAmt = newDesignAmt + newServiceAmt;
    const newPreTax = newCombinedSubtotal + newProfitAmt;
    const newGrand = newPreTax + totalFrameSection;
    const newRounded = Math.round(newGrand);

    updateCurrentProd({
      material_items: updatedMats,
      material_total: newMatTotal,
      subtotal: newCombinedSubtotal,
      design_transport_amount: newDesignAmt,
      service_charge_amount: newServiceAmt,
      profit_amount: newProfitAmt,
      pre_tax_total: newPreTax,
      grand_total: newGrand,
      rounded_total: newRounded
    });
  };

  const handleAddMaterial = () => {
    const newMat = {
      name: 'New Material Specification',
      description: '-',
      unit: 'SQFT',
      sqft: 1,
      rate: 0,
      total: 0
    };
    const updatedMats = [...currentMaterials, newMat];
    const newMatTotal = updatedMats.reduce((acc, m) => acc + (parseFloat(m.total) || 0), 0);
    const newCombinedSubtotal = newMatTotal + expensesTotal;
    const newDesignAmt = Number(((newCombinedSubtotal * designTransportPercent) / 100).toFixed(2));
    const newServiceAmt = Number(((newCombinedSubtotal * serviceChargePercent) / 100).toFixed(2));
    const newProfitAmt = newDesignAmt + newServiceAmt;
    const newPreTax = newCombinedSubtotal + newProfitAmt;
    const newGrand = newPreTax + totalFrameSection;
    const newRounded = Math.round(newGrand);

    updateCurrentProd({
      material_items: updatedMats,
      material_total: newMatTotal,
      subtotal: newCombinedSubtotal,
      design_transport_amount: newDesignAmt,
      service_charge_amount: newServiceAmt,
      profit_amount: newProfitAmt,
      pre_tax_total: newPreTax,
      grand_total: newGrand,
      rounded_total: newRounded
    });
  };

  const handleRemoveMaterial = (matIdx) => {
    const updatedMats = currentMaterials.filter((_, i) => i !== matIdx);
    const newMatTotal = updatedMats.reduce((acc, m) => acc + (parseFloat(m.total) || 0), 0);
    const newCombinedSubtotal = newMatTotal + expensesTotal;
    const newDesignAmt = Number(((newCombinedSubtotal * designTransportPercent) / 100).toFixed(2));
    const newServiceAmt = Number(((newCombinedSubtotal * serviceChargePercent) / 100).toFixed(2));
    const newProfitAmt = newDesignAmt + newServiceAmt;
    const newPreTax = newCombinedSubtotal + newProfitAmt;
    const newGrand = newPreTax + totalFrameSection;
    const newRounded = Math.round(newGrand);

    updateCurrentProd({
      material_items: updatedMats,
      material_total: newMatTotal,
      subtotal: newCombinedSubtotal,
      design_transport_amount: newDesignAmt,
      service_charge_amount: newServiceAmt,
      profit_amount: newProfitAmt,
      pre_tax_total: newPreTax,
      grand_total: newGrand,
      rounded_total: newRounded
    });
  };

  const handleFrameChange = (frameIdx, field, val) => {
    const updatedFrames = currentFrameItems.map((f, i) => {
      if (i !== frameIdx) return f;
      const copy = { ...f, [field]: val };
      const weight = getFrameItemWeight(copy);
      if (field === 'amount' || field === 'total') {
        const t = parseFloat(val) || 0;
        const qty = parseFloat(copy.qty !== undefined ? copy.qty : copy.sqft) || 1;
        copy.amount = t;
        copy.total = t;
        copy.rate = (qty > 0 && weight > 0) ? Number((t / (weight * qty)).toFixed(2)) : (qty > 0 ? Number((t / qty).toFixed(2)) : t);
      } else {
        const qty = parseFloat(field === 'qty' || field === 'sqft' ? val : (copy.qty !== undefined ? copy.qty : copy.sqft)) || 0;
        const rate = parseFloat(field === 'rate' ? val : copy.rate) || 0;
        const tot = Number((weight * qty * rate).toFixed(2));
        copy.amount = tot;
        copy.total = tot;
      }
      return copy;
    });

    const newFrameTotal = updatedFrames.reduce((acc, f) => acc + (parseFloat(f.amount !== undefined ? f.amount : f.total) || 0), 0);
    const newFrameMarginAmt = Number(((newFrameTotal * frameMarginPercent) / 100).toFixed(2));
    const newTotalFrameSec = Number((newFrameTotal + newFrameMarginAmt).toFixed(2));
    const newGrand = Number((mainSignageTotal + (isFrameIncluded ? newTotalFrameSec : 0)).toFixed(2));
    const newRounded = Math.round(newGrand);

    updateCurrentProd({
      frame_items: updatedFrames,
      frame_total: newFrameTotal,
      frame_margin_amount: newFrameMarginAmt,
      total_frame_section: newTotalFrameSec,
      grand_total: newGrand,
      rounded_total: newRounded
    });
  };

  const handleAddFrameItem = () => {
    const newFrame = {
      name: 'Squire Pipe 1" (16 Gauge)',
      description: 'MS Square Pipe Frame',
      unit: 'Nos',
      qty: 1,
      rate: 0,
      amount: 0,
      total: 0
    };
    const updatedFrames = [...currentFrameItems, newFrame];
    const newFrameTotal = updatedFrames.reduce((acc, f) => acc + (parseFloat(f.amount !== undefined ? f.amount : f.total) || 0), 0);
    const newFrameMarginAmt = Number(((newFrameTotal * frameMarginPercent) / 100).toFixed(2));
    const newTotalFrameSec = Number((newFrameTotal + newFrameMarginAmt).toFixed(2));
    const newGrand = Number((mainSignageTotal + (isFrameIncluded ? newTotalFrameSec : 0)).toFixed(2));
    const newRounded = Math.round(newGrand);

    updateCurrentProd({
      frame_items: updatedFrames,
      frame_total: newFrameTotal,
      frame_margin_amount: newFrameMarginAmt,
      total_frame_section: newTotalFrameSec,
      grand_total: newGrand,
      rounded_total: newRounded
    });
  };

  const handleRemoveFrameItem = (frameIdx) => {
    const updatedFrames = currentFrameItems.filter((_, i) => i !== frameIdx);
    const newFrameTotal = updatedFrames.reduce((acc, f) => acc + (parseFloat(f.amount !== undefined ? f.amount : f.total) || 0), 0);
    const newFrameMarginAmt = Number(((newFrameTotal * frameMarginPercent) / 100).toFixed(2));
    const newTotalFrameSec = Number((newFrameTotal + newFrameMarginAmt).toFixed(2));
    const newGrand = Number((mainSignageTotal + (isFrameIncluded ? newTotalFrameSec : 0)).toFixed(2));
    const newRounded = Math.round(newGrand);

    updateCurrentProd({
      frame_items: updatedFrames,
      frame_total: newFrameTotal,
      frame_margin_amount: newFrameMarginAmt,
      total_frame_section: newTotalFrameSec,
      grand_total: newGrand,
      rounded_total: newRounded
    });
  };

  const handleExpenseChange = (expIdx, field, val) => {
    const updatedExpenses = expenseEntries.map((exp, i) => {
      if (i !== expIdx) return exp;
      const copy = { ...exp, [field]: val };
      if (field === 'amount') {
        const a = parseFloat(val) || 0;
        const q = parseFloat(copy.qty !== undefined ? copy.qty : 1) || 1;
        copy.amount = a;
        copy.rate = q > 0 ? Number((a / q).toFixed(2)) : a;
      } else {
        const q = parseFloat(field === 'qty' ? val : (copy.qty !== undefined ? copy.qty : 1)) || 1;
        const r = parseFloat(field === 'rate' ? val : (copy.rate !== undefined ? copy.rate : copy.amount)) || 0;
        copy.amount = Number((q * r).toFixed(2));
      }
      return copy;
    });

    const newExpTotal = updatedExpenses.reduce((acc, e) => acc + (parseFloat(e.amount) || 0), 0);
    const newSignageSubtotal = materialTotal + newExpTotal;
    const newDesignAmt = Number(((newSignageSubtotal * designTransportPercent) / 100).toFixed(2));
    const newServiceAmt = Number(((newSignageSubtotal * serviceChargePercent) / 100).toFixed(2));
    const newProfitAmt = Number((newDesignAmt + newServiceAmt).toFixed(2));
    const newPreTax = Number((newSignageSubtotal + newProfitAmt).toFixed(2));
    const newGrand = Number((newPreTax + (isFrameIncluded ? totalFrameSection : 0)).toFixed(2));
    const newRounded = Math.round(newGrand);

    updateCurrentProd({
      expenses: updatedExpenses,
      expenses_total: newExpTotal,
      subtotal: newSignageSubtotal,
      design_transport_amount: newDesignAmt,
      service_charge_amount: newServiceAmt,
      profit_amount: newProfitAmt,
      pre_tax_total: newPreTax,
      main_signage_total: newPreTax,
      grand_total: newGrand,
      rounded_total: newRounded
    });
  };

  const handleAddExpense = () => {
    const newExp = {
      name: 'Other Labour Charge',
      size: '-',
      unit: 'Job',
      qty: 1,
      rate: 0,
      amount: 0
    };
    const updatedExpenses = [...expenseEntries, newExp];
    const newExpTotal = updatedExpenses.reduce((acc, e) => acc + (parseFloat(e.amount) || 0), 0);
    const newSignageSubtotal = materialTotal + newExpTotal;
    const newDesignAmt = Number(((newSignageSubtotal * designTransportPercent) / 100).toFixed(2));
    const newServiceAmt = Number(((newSignageSubtotal * serviceChargePercent) / 100).toFixed(2));
    const newProfitAmt = Number((newDesignAmt + newServiceAmt).toFixed(2));
    const newPreTax = Number((newSignageSubtotal + newProfitAmt).toFixed(2));
    const newGrand = Number((newPreTax + (isFrameIncluded ? totalFrameSection : 0)).toFixed(2));
    const newRounded = Math.round(newGrand);

    updateCurrentProd({
      expenses: updatedExpenses,
      expenses_total: newExpTotal,
      subtotal: newSignageSubtotal,
      design_transport_amount: newDesignAmt,
      service_charge_amount: newServiceAmt,
      profit_amount: newProfitAmt,
      pre_tax_total: newPreTax,
      main_signage_total: newPreTax,
      grand_total: newGrand,
      rounded_total: newRounded
    });
  };

  const handleRemoveExpense = (expIdx) => {
    const updatedExpenses = expenseEntries.filter((_, i) => i !== expIdx);
    const newExpTotal = updatedExpenses.reduce((acc, e) => acc + (parseFloat(e.amount) || 0), 0);
    const newSignageSubtotal = materialTotal + newExpTotal;
    const newDesignAmt = Number(((newSignageSubtotal * designTransportPercent) / 100).toFixed(2));
    const newServiceAmt = Number(((newSignageSubtotal * serviceChargePercent) / 100).toFixed(2));
    const newProfitAmt = Number((newDesignAmt + newServiceAmt).toFixed(2));
    const newPreTax = Number((newSignageSubtotal + newProfitAmt).toFixed(2));
    const newGrand = Number((newPreTax + (isFrameIncluded ? totalFrameSection : 0)).toFixed(2));
    const newRounded = Math.round(newGrand);

    updateCurrentProd({
      expenses: updatedExpenses,
      expenses_total: newExpTotal,
      subtotal: newSignageSubtotal,
      design_transport_amount: newDesignAmt,
      service_charge_amount: newServiceAmt,
      profit_amount: newProfitAmt,
      pre_tax_total: newPreTax,
      main_signage_total: newPreTax,
      grand_total: newGrand,
      rounded_total: newRounded
    });
  };

  const handleOverheadPercentChange = (type, percentVal) => {
    const pct = parseFloat(percentVal) || 0;
    const newDesignPct = type === 'design' ? pct : designTransportPercent;
    const newServicePct = type === 'service' ? pct : serviceChargePercent;

    const newDesignAmt = Number(((combinedSubtotal * newDesignPct) / 100).toFixed(2));
    const newServiceAmt = Number(((combinedSubtotal * newServicePct) / 100).toFixed(2));
    const newProfitAmt = Number((newDesignAmt + newServiceAmt).toFixed(2));
    const newPreTax = Number((combinedSubtotal + newProfitAmt).toFixed(2));
    const newGrand = Number((newPreTax + (isFrameIncluded ? totalFrameSection : 0)).toFixed(2));
    const newRounded = Math.round(newGrand);

    updateCurrentProd({
      design_transport_percent: newDesignPct,
      service_charge_percent: newServicePct,
      design_transport_amount: newDesignAmt,
      service_charge_amount: newServiceAmt,
      profit_percent: newDesignPct + newServicePct,
      profit_amount: newProfitAmt,
      pre_tax_total: newPreTax,
      main_signage_total: newPreTax,
      grand_total: newGrand,
      rounded_total: newRounded
    });
  };

  return (
    <div className="space-y-6 animate-fadeIn w-full">
      {/* LOCKED STATUS BANNER */}
      {locked && (
        <div className="bg-amber-500/10 dark:bg-amber-950/40 border-2 border-amber-500/60 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm no-print animate-fadeIn">
          <div className="flex items-center gap-3.5">
            <div className="p-3 bg-amber-500 text-slate-950 rounded-xl shadow-md shrink-0">
              <Lock className="w-6 h-6 stroke-[2.5]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-extrabold text-sm text-slate-900 dark:text-amber-200 uppercase tracking-wide">
                  Quotation #{quoteData.quote_id || 'Estimate'} is Finalized & Locked
                </h2>
                <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider bg-amber-500 text-slate-950 rounded-md">
                  Read Only
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-amber-300/85 mt-0.5">
                Locked by <span className="font-bold text-slate-900 dark:text-white">{quoteData.locked_by || 'System Head'}</span>
                {quoteData.locked_at ? ` on ${formatIndianDateTime(quoteData.locked_at)}` : ''}.
                All document values, pricing, and specifications are protected against modifications.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canUnlock ? (
              <button
                type="button"
                onClick={() => onUnlockQuote && onUnlockQuote(quoteData.quote_id)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-amber-400 dark:bg-amber-500 dark:hover:bg-amber-400 dark:text-slate-950 font-extrabold text-xs rounded-xl shadow-md transition flex items-center gap-2 cursor-pointer hover:scale-[1.02] active:scale-95"
              >
                <Unlock className="w-4 h-4" />
                <span>Unlock Quotation</span>
              </button>
            ) : (
              <span className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                Contact Manoj P M (Managing Director & System Head) or Admin to unlock.
              </span>
            )}
          </div>
        </div>
      )}

      {/* MANAGEMENT APPROVAL STATUS BANNER */}
      {!isApproved ? (
        <div className="bg-amber-500/10 dark:bg-amber-950/40 border-2 border-amber-500/50 rounded-2xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-sm no-print animate-fadeIn">
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 bg-amber-500 text-slate-950 rounded-xl shadow-md shrink-0 mt-0.5">
              <ShieldAlert className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-extrabold text-sm text-slate-900 dark:text-amber-200 uppercase tracking-wide">
                  Estimator Part Completed — Awaiting Management Approval
                </h3>
                <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider bg-amber-500 text-slate-950 rounded-md">
                  Approval Required
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-amber-300/85 mt-1 leading-relaxed">
                The <span className="font-bold text-amber-700 dark:text-amber-300">BOQ Estimate</span> and <span className="font-bold text-blue-700 dark:text-blue-300">Production Estimate</span> are ready for review. 
                The official <span className="font-bold text-amber-700 dark:text-amber-300">Client Quotation</span> requires sign-off from designated management before release.
              </p>
              <div className="flex items-center gap-2 mt-2 flex-wrap text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <span className="font-bold text-slate-700 dark:text-slate-300">Designated Approvers:</span>
                {DESIGNATED_APPROVERS.map(appr => (
                  <span key={appr.name} className="px-2 py-0.5 bg-white dark:bg-slate-800 border border-amber-300/60 dark:border-amber-700/60 rounded-md text-slate-800 dark:text-slate-200">
                    <strong>{appr.name}</strong> <span className="text-[10px] opacity-75">({appr.role})</span>
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
            {canApprove ? (
              <button
                type="button"
                onClick={() => setDocumentFormat('quotation')}
                className="px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs rounded-xl shadow-md shadow-amber-500/25 transition flex items-center gap-2 cursor-pointer hover:scale-[1.02] active:scale-95"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Review & Approve</span>
              </button>
            ) : (
              <span className="text-[11px] text-amber-800 dark:text-amber-300/80 italic bg-amber-500/10 px-3 py-1.5 rounded-lg border border-amber-500/20">
                Awaiting approval by Manoj P M, Shinod N T, Anish Kumar M K, or Manu Mahesh
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent dark:from-amber-950/25 dark:via-slate-900/60 dark:to-transparent border border-amber-500/30 rounded-2xl p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-sm no-print animate-fadeIn">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-gradient-to-br from-amber-500 to-orange-500 text-slate-950 font-black rounded-xl shadow-xs shrink-0">
              <ShieldCheck className="w-4 h-4 stroke-[2.5]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-xs text-amber-950 dark:text-amber-300 uppercase tracking-wide">
                  Client Quotation Approved & Released
                </span>
                <span className="px-2 py-0.5 text-[9px] font-black uppercase tracking-wider bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 rounded shadow-xs">
                  Verified
                </span>
              </div>
              <p className="text-[11px] text-amber-900/80 dark:text-amber-400/80 mt-0.5">
                Authorized by <span className="font-bold text-slate-900 dark:text-white">{quoteData.approved_by || 'Management'}</span>
                {quoteData.approved_at ? ` on ${formatIndianDateTime(quoteData.approved_at)}` : ''}
                {quoteData.approval_notes ? ` • "${quoteData.approval_notes}"` : ''}
              </p>
            </div>
          </div>
          <span className="text-[11px] font-extrabold text-amber-800 dark:text-amber-300 bg-white dark:bg-slate-900 px-3 py-1 rounded-lg border border-amber-400 dark:border-amber-600/60 shadow-xs">
            ✓ Client Quotation Active
          </span>
        </div>
      )}

      {/* MULTI-QUOTATION OPTIONS SELECTOR */}
      <div data-no-enter-nav="true" className="no-print">
        <OptionTabs
          quoteData={quoteData}
          updateQuoteData={updateQuoteData}
          readOnly={locked || isApproved || optionReadOnly}
          showComparisonToggle={true}
          isComparisonActive={isComparisonActive}
          onToggleComparison={setIsComparisonActive}
          canUndo={canUndo}
          canRedo={canRedo}
          undo={undo}
          redo={redo}
          undoCount={undoCount}
          redoCount={redoCount}
          onOpenUndoHistory={onOpenUndoHistory}
        />
      </div>

      {/* TOOLBAR & FORMAT SWITCHER */}
      <div className="w-full bg-white dark:bg-slate-900 rounded-2xl p-3 sm:p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col xl:flex-row items-center justify-between gap-3 no-print">
        
        {/* Document Format Switcher Segmented Control */}
        <div className="flex items-center p-0.5 sm:p-1 rounded-2xl shrink-0 transition-all bg-slate-200/60 dark:bg-white/[0.06] border border-slate-300/60 dark:border-white/[0.08] shadow-inner dark:shadow-[inset_0_1px_3px_rgba(0,0,0,0.4)] overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setDocumentFormat('estimate')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all flex items-center space-x-1.5 ios-btn-spring cursor-pointer select-none whitespace-nowrap ${
              documentFormat === 'estimate'
                ? 'bg-white dark:bg-white/[0.14] text-slate-900 dark:text-white shadow-[0_2px_8px_rgba(0,0,0,0.08)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.3)] ring-1 ring-black/5 dark:ring-white/15 font-black backdrop-blur-md'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/[0.06] font-medium'
            }`}
          >
            <Calculator className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span>BOQ Estimate</span>
          </button>

          <button
            type="button"
            onClick={() => setDocumentFormat('quotation')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all flex items-center space-x-1.5 ios-btn-spring cursor-pointer select-none whitespace-nowrap ${
              documentFormat === 'quotation'
                ? 'bg-white dark:bg-white/[0.14] text-slate-900 dark:text-white shadow-[0_2px_8px_rgba(0,0,0,0.08)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.3)] ring-1 ring-black/5 dark:ring-white/15 font-black backdrop-blur-md'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/[0.06] font-medium'
            }`}
          >
            {isApproved ? (
              <FileCheck className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            )}
            <span>Client Quotation</span>
            {!isApproved && (
              <span className="ml-1 px-1.5 py-0.2 bg-amber-500/20 text-amber-700 dark:text-amber-400 text-[9px] rounded-full font-black uppercase border border-amber-500/30">
                Approval Req.
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setDocumentFormat('production')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all flex items-center space-x-1.5 ios-btn-spring cursor-pointer select-none whitespace-nowrap ${
              documentFormat === 'production'
                ? 'bg-white dark:bg-white/[0.14] text-slate-900 dark:text-white shadow-[0_2px_8px_rgba(0,0,0,0.08)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.3)] ring-1 ring-black/5 dark:ring-white/15 font-black backdrop-blur-md'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/[0.06] font-medium'
            }`}
          >
            <Wrench className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span>Production Estimate</span>
          </button>
        </div>

        {/* Multi-Option Format Switcher (All Options Combined vs Single Option View) */}
        {documentFormat === 'quotation' && quoteData.options?.length > 1 && (
          <div className="flex items-center p-0.5 sm:p-1 rounded-2xl shrink-0 transition-all bg-slate-200/60 dark:bg-white/[0.06] border border-slate-300/60 dark:border-white/[0.08] shadow-inner dark:shadow-[inset_0_1px_3px_rgba(0,0,0,0.4)] overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => updateQuoteData({ optionsViewMode: 'combined' })}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all flex items-center space-x-1.5 ios-btn-spring cursor-pointer select-none whitespace-nowrap ${
                (quoteData.optionsViewMode === 'combined' || quoteData.optionsViewMode !== 'single')
                  ? 'bg-white dark:bg-white/[0.14] text-slate-900 dark:text-white shadow-[0_2px_8px_rgba(0,0,0,0.08)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.3)] ring-1 ring-black/5 dark:ring-white/15 font-black backdrop-blur-md'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/[0.06] font-medium'
              }`}
              title="View all options stacked into one consolidated quotation with side-by-side design proofs (Required Format)"
            >
              <Layers className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>All Options Combined (Required Format)</span>
            </button>
            <button
              type="button"
              onClick={() => updateQuoteData({ optionsViewMode: 'single' })}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all flex items-center space-x-1.5 ios-btn-spring cursor-pointer select-none whitespace-nowrap ${
                quoteData.optionsViewMode === 'single'
                  ? 'bg-white dark:bg-white/[0.14] text-slate-900 dark:text-white shadow-[0_2px_8px_rgba(0,0,0,0.08)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.3)] ring-1 ring-black/5 dark:ring-white/15 font-black backdrop-blur-md'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/[0.06] font-medium'
              }`}
              title="View only the active option individually (Current Way)"
            >
              <FileText className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>Single Option View</span>
            </button>
          </div>
        )}

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-2 justify-end">
          {/* Workflow Tools */}
          <div className="flex items-center gap-1.5">
            {/* Lock / Unlock Toggle Button */}
            {locked ? (
              canUnlock && (
                <button
                  type="button"
                  onClick={() => onUnlockQuote && onUnlockQuote(quoteData.quote_id)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shadow-xs transition hover:scale-[1.02] active:scale-95 cursor-pointer"
                  title="Unlock Quotation for Editing"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Unlock</span>
                </button>
              )
            ) : (
              canLock && (
                <button
                  type="button"
                  onClick={async () => {
                    const isConfirmed = await confirm({
                      title: `Lock Quotation #${quoteData.quote_id}?`,
                      message: 'Once locked, no one can make accidental or unauthorized edits until it is unlocked.',
                      confirmText: 'Lock Quotation',
                      cancelText: 'Cancel',
                      type: 'warning',
                      icon: 'lock'
                    });
                    if (isConfirmed) {
                      if (onLockQuote) onLockQuote(quoteData.quote_id);
                    }
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-xs font-bold transition hover:scale-[1.02] active:scale-95 cursor-pointer"
                  title="Lock this Quotation once finalized"
                >
                  <Lock className="w-3.5 h-3.5 text-amber-500" />
                  <span>Lock</span>
                </button>
              )
            )}

            {isApproved && canApprove && !locked && (
              <button type="button" onClick={handleOpenRevisionModal}
                className="rounded-xl border border-amber-300 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                Request revision
              </button>
            )}

            {/* Live Edit Mode Toggle */}
            <button
              type="button"
              disabled={!canEditDocument}
              onClick={() => canEditDocument && setEditMode(prev => !prev)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all shadow-2xs border ${
                !canEditDocument
                  ? 'bg-slate-100 dark:bg-slate-800/80 text-slate-400 border-slate-200 dark:border-slate-700 cursor-not-allowed opacity-75'
                  : editMode
                    ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 border-amber-400 font-black cursor-pointer'
                    : 'bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800/80 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white border-slate-200/90 dark:border-slate-700/80 cursor-pointer'
              }`}
              title={!canEditDocument ? "Request a revision or unlock the quotation before editing." : (editMode ? "Done Editing (Switch to Clean Preview Mode)" : "Enable Live Inline Editing on Document")}
            >
              {locked ? <Lock className="w-3.5 h-3.5 text-amber-500" /> : (editMode ? <Check className="w-3.5 h-3.5 text-slate-950" /> : <Edit3 className="w-3.5 h-3.5 text-amber-500" />)}
              <span>{!canEditDocument ? 'Read-only' : (editMode ? 'Done Editing' : 'Edit')}</span>
            </button>

            {/* Activity / Audit History Button */}
            {onOpenHistory && (
              <button
                type="button"
                onClick={() => onOpenHistory(quoteData.quote_id)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800/80 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white border border-slate-200/90 dark:border-slate-700/80 text-xs font-bold transition-all shadow-2xs cursor-pointer"
                title="View team collaborators, edit history, and timestamps"
              >
                <History className="w-3.5 h-3.5 text-amber-500" />
                <span>History</span>
              </button>
            )}
          </div>

          <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 hidden sm:block mx-1" />

          {/* Export & Print */}
          <div className="flex items-center gap-1.5">
            <ExportButtons quoteData={{ ...quoteData, estimateProductIndex: selectedEstimateProductIdx }} customRef={printRef} documentFormat={documentFormat} />

            <button
              onClick={handlePrint}
              disabled={printing}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800/80 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white border border-slate-200/90 dark:border-slate-700/80 text-xs font-bold transition-all shadow-2xs disabled:opacity-50 cursor-pointer"
              title="Print Document"
            >
              <Printer className="w-3.5 h-3.5 text-amber-500" />
              <span>{printing ? 'Preparing...' : 'Print'}</span>
            </button>
          </div>

          <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 hidden sm:block mx-1" />

          {/* Save Button */}
          <button
            onClick={onSaveQuote}
            disabled={saving || locked || optionReadOnly}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold shadow-md transition-all ${
              locked
                ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed opacity-60'
                : 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 shadow-amber-500/20 hover:scale-[1.02] active:scale-95 disabled:opacity-50 font-black cursor-pointer'
            }`}
            title={locked ? "Quotation is locked. Unlock to save changes." : "Save Estimate"}
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Estimate'}</span>
          </button>
        </div>
      </div>

      {/* DOCUMENT PREVIEW CONTAINER */}
      {isComparisonActive ? (
        /* MULTI-OPTION PROPOSAL COMPARISON VIEW */
        <div ref={printRef} className="w-full">
          <OptionComparisonView
            quoteData={quoteData}
            onSelectOption={(idx) => {
              updateQuoteData({ activeOptionIndex: idx });
              setIsComparisonActive(false);
            }}
          />
        </div>
      ) : documentFormat === 'quotation' ? (
        /* FORMAT 1: OFFICIAL CLIENT QUOTATION (RESTRICTED UNTIL APPROVED BY MANOJ P M, SHINOD N T, ANISH KUMAR M K, OR MANU MAHESH) */
        !isApproved ? (
          <div className="w-full flex justify-center py-4 no-print">
            <div className="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-3xl border-2 border-amber-500/40 p-6 sm:p-8 shadow-xl space-y-6 animate-fadeIn">
              {/* Card Header */}
              <div className="text-center space-y-3">
                <div className="w-16 h-16 bg-amber-500/15 border-2 border-amber-500/40 text-amber-600 dark:text-amber-400 rounded-2xl flex items-center justify-center mx-auto shadow-md">
                  <Lock className="w-8 h-8 stroke-[2.2]" />
                </div>
                <h2 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                  Client Quotation Gated Pending Management Approval
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 max-w-xl mx-auto leading-relaxed">
                  The Estimator Part has been forwarded. The <strong>BOQ Estimate</strong> and <strong>Production Estimate</strong> have been generated and are accessible above. 
                  Before the official client-facing quotation can be viewed, edited, or exported, it must receive sign-off from designated management.
                </p>
              </div>

              {/* Designated Approvers Box */}
              <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-700/80 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Designated Approvers
                  </span>
                  <span className="text-[11px] text-amber-600 dark:text-amber-400 font-bold">
                    1 Management Sign-off Required
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {DESIGNATED_APPROVERS.map(appr => (
                    <div key={appr.name} className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700 shadow-2xs">
                      <div className="font-extrabold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        {appr.name}
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">{appr.role}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Active Option Pricing Snapshot */}
              <div className="bg-amber-500/10 dark:bg-amber-950/20 rounded-2xl p-4 border border-amber-500/20 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                    Active Proposal Option
                  </span>
                  <h4 className="font-black text-sm text-slate-900 dark:text-white mt-0.5">
                    {quoteData.options?.[quoteData.active_option_index || 0]?.name || 'Option 1'}
                    <span className="ml-2 text-xs font-mono font-normal text-slate-500">
                      ({products.length} product{products.length > 1 ? 's' : ''})
                    </span>
                  </h4>
                </div>
                <div className="flex items-center gap-4 text-right">
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase block font-semibold">Before GST</span>
                    <span className="font-mono font-bold text-xs text-slate-700 dark:text-slate-300">
                      ₹{clientPricing.subtotal.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase block font-semibold">Final total</span>
                    <span className="font-mono font-black text-base text-amber-700 dark:text-amber-300">
                      ₹{clientPricing.total.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              {/* Approver Action Panel vs Non-Approver View */}
              {canApprove ? (
                <div className="space-y-4 pt-2">
                  <div className="bg-amber-500/10 dark:bg-amber-950/30 border border-amber-500/30 rounded-2xl p-4">
                    <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-bold text-xs">
                      <CheckCircle2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>
                        You are logged in as <strong>{currentUser?.name}</strong> ({currentUser?.designation || currentUser?.department}) — Authorized to Approve.
                      </span>
                    </div>
                    
                    <div className="mt-3">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Approval Notes / Instructions (Optional):
                      </label>
                      <input
                        type="text"
                        value={approvalNotes}
                        onChange={(e) => setApprovalNotes(e.target.value)}
                        placeholder="e.g. Quoted rates and profit margins verified, release approved."
                        className="w-full text-xs px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  {approvalFeedback && (
                    <div className={`p-3 rounded-xl text-xs font-semibold border ${
                      approvalFeedback.type === 'error'
                        ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30'
                        : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
                    }`}>
                      {approvalFeedback.message}
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      disabled={isRejecting || isApproving}
                      onClick={handleOpenRevisionModal}
                      className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 font-bold text-xs transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>{isRejecting ? 'Returning...' : '↩ Request Revision (Back to Estimator)'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isApproving || isRejecting || awaitingForward}
                      onClick={handleApproveQuote}
                      className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs shadow-lg shadow-amber-500/25 transition transform hover:scale-[1.02] active:scale-95 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{isApproving ? 'Approving...' : '✓ Approve & Release Client Quotation'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-center space-y-4 pt-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Logged in as <strong className="text-slate-800 dark:text-slate-200">{currentUser?.name || 'Staff Member'}</strong> ({currentUser?.designation || currentUser?.department}).
                    <br />Please contact <strong>Manoj P M</strong>, <strong>Shinod N T</strong>, <strong>Anish Kumar M K</strong>, or <strong>Manu Mahesh</strong> to authorize and release this Client Quotation.
                  </p>
                  <div className="flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setDocumentFormat('estimate')}
                      className="px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-bold text-xs rounded-xl shadow-xs transition flex items-center gap-2 cursor-pointer"
                    >
                      <Calculator className="w-3.5 h-3.5" />
                      <span>View BOQ Estimate</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDocumentFormat('production')}
                      className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center gap-2 cursor-pointer"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      <span>View Production Estimate</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div ref={printRef} className="w-full max-w-full overflow-x-auto pb-8 flex justify-start lg:justify-center">
            <ClientQuotationDocument quoteData={quoteData} updateQuoteData={updateQuoteData} editMode={editMode} />
          </div>
        )
      ) : documentFormat === 'production' ? (
        /* FORMAT 3: ESTIMATE FOR PRODUCTION (FOR PRODUCTION/FACTORY FLOOR) */
        <div ref={printRef} className="w-full max-w-full overflow-x-auto pb-8 flex justify-start lg:justify-center">
          <ProductionEstimateDocument
            quoteData={quoteData}
            updateQuoteData={updateQuoteData}
            editMode={editMode}
            selectedProductIdx={selectedEstimateProductIdx}
            setSelectedProductIdx={setSelectedEstimateProductIdx}
          />
        </div>
      ) : (
        /* FORMAT 2: INTERNAL BOQ ESTIMATE SPREADSHEET (EXACT MATCH FOR SPREADSHEET TEMPLATE IMAGE) */
        <div className="w-full max-w-full overflow-x-auto flex flex-col items-start lg:items-center space-y-4 pb-8">
          {/* PRODUCT SWITCHER FOR INTERNAL BOQ ESTIMATE */}
          {products.length > 1 && (
            <div className="w-[800px] max-w-full flex items-center justify-between bg-white dark:bg-slate-900 p-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm no-print">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 pl-1">
                <Layers className="w-4 h-4 text-amber-500" />
                Product Estimate Sheet:
              </span>
              <div className="inline-flex p-1 rounded-2xl bg-slate-200/60 dark:bg-white/[0.06] border border-slate-300/60 dark:border-white/[0.08] shadow-inner items-center gap-1 flex-wrap">
                {products.map((p, pIdx) => (
                  <button
                    key={p.id || pIdx}
                    onClick={() => setSelectedEstimateProductIdx(pIdx)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                      selectedEstimateProductIdx === pIdx
                        ? 'bg-white dark:bg-white/[0.14] text-slate-900 dark:text-white shadow-[0_2px_8px_rgba(0,0,0,0.08)] ring-1 ring-black/5 dark:ring-white/15 font-black'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/40 dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <span>{pIdx + 1}. {p.title || `Product ${pIdx + 1}`}</span>
                    <span className="font-mono text-[10px] text-amber-500 font-bold">(₹{(p.rounded_total || 0).toLocaleString()})</span>
                  </button>
                ))}
                <button
                  onClick={() => setSelectedEstimateProductIdx('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    selectedEstimateProductIdx === 'all'
                      ? 'bg-white dark:bg-white/[0.14] text-slate-900 dark:text-white shadow-[0_2px_8px_rgba(0,0,0,0.08)] ring-1 ring-black/5 dark:ring-white/15 font-black'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/40 dark:hover:bg-white/[0.04]'
                  }`}
                >
                  All Products Summary
                </button>
              </div>
            </div>
          )}

          {selectedEstimateProductIdx === 'all' ? (
            /* ALL PRODUCTS MASTER SUMMARY ESTIMATE SHEET */
            <div
              ref={printRef}
              className="printable-area w-[800px] bg-white text-slate-900 p-4 font-sans space-y-4 box-border border border-slate-300 shadow-md"
            >
              <div className="bg-[#0F2C59] text-white p-3 rounded-lg flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-sm uppercase tracking-wider">
                    {quoteData.project_name || 'PROJECT ESTIMATES MASTER SUMMARY'}
                  </h3>
                  <p className="text-[11px] text-slate-300 mt-0.5">
                    Client: {quoteData.client_name || '-'} | Place: {quoteData.place || '-'} | Date: {quoteData.quote_date || '-'}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-amber-300 uppercase block font-semibold">Total Products</span>
                  <span className="text-lg font-black font-mono text-white">{products.length}</span>
                </div>
              </div>

              {/* Master Consolidation Table */}
              <div className="border border-black overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-900 font-bold border-b border-black text-[11px] uppercase">
                      <th className="p-2 w-10 text-center border-r border-black">Sl No</th>
                      <th className="p-2 border-r border-black">Product Title & Scope</th>
                      <th className="p-2 w-24 text-right border-r border-black">Materials (₹)</th>
                      <th className="p-2 w-24 text-right border-r border-black">Labour (₹)</th>
                      <th className="p-2 w-24 text-right border-r border-black">Margin (₹)</th>
                      <th className="p-2 w-28 text-right font-black">Quoted LS (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black text-slate-900 font-semibold text-xs">
                    {products.map((p, idx) => (
                      <tr key={p.id || idx} className="hover:bg-slate-50">
                        <td className="p-2.5 text-center font-mono font-bold border-r border-black">{idx + 1}</td>
                        <td className="p-2.5 border-r border-black">
                          <p className="font-bold uppercase text-xs text-black">{p.title || `Product ${idx + 1}`}</p>
                          {p.specification && <p className="text-[10px] text-slate-600 mt-0.5">{p.specification}</p>}
                        </td>
                        <td className="p-2.5 text-right font-mono border-r border-black">{(parseFloat(p.material_total) || 0).toLocaleString()}</td>
                        <td className="p-2.5 text-right font-mono border-r border-black">{(parseFloat(p.expenses_total) || 0).toLocaleString()}</td>
                        <td className="p-2.5 text-right font-mono border-r border-black text-amber-700">{(parseFloat(p.profit_amount) || 0).toLocaleString()}</td>
                        <td className="p-2.5 text-right font-mono font-black text-sm text-amber-800">
                          {(parseFloat(p.rounded_total) || 0).toLocaleString()}.00
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-[#6B21A8] text-white font-black text-xs uppercase">
                      <td colSpan="5" className="p-2.5 text-right tracking-wider border-r border-black">
                        ALL PRODUCTS COMBINED TOTAL ({products.length} Products):
                      </td>
                      <td className="p-2.5 text-right font-mono text-base tracking-tight">
                        {(parseFloat(overallRoundedTotal) || 0).toLocaleString()}.00
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          ) : (
            /* INDIVIDUAL PRODUCT ESTIMATE SPREADSHEET */
            <div
              ref={printRef}
              className="printable-area w-[794px] bg-white text-slate-900 p-2 font-sans space-y-1.5 box-border border border-slate-300 shadow-md"
            >
              {/* 1. TOP THREE IMAGE BANNER HEADERS */}
              <div className="grid grid-cols-12 gap-3">
                {/* Left Top Header: SIGNAGE DETAILS with Product Name (Col 8 - Aligns with Main Table) */}
                <div className={`${isAcpWorkCategory(currentProd.category || quoteData.category) ? 'col-span-12' : 'col-span-8'} bg-[#D9F99D] text-slate-900 border border-slate-400 min-h-[28px] flex items-center justify-center text-center font-black text-xs uppercase tracking-wider py-0.5 px-2 overflow-visible`}>
                  {editMode ? (
                    <div className="flex items-center gap-1 w-full justify-center">
                      <span className="shrink-0 text-[11px]">
                        {isAcpWorkCategory(currentProd.category || quoteData.category) ? 'ACP WORK' : 'SIGNAGE DETAILS —'}
                      </span>
                      {!isAcpWorkCategory(currentProd.category || quoteData.category) && (
                        <input
                          type="text"
                          value={currentProd.title || ''}
                          onChange={(e) => handleMetadataChange('product_title', e.target.value)}
                          placeholder="Product Title"
                          className="bg-white/90 border border-dashed border-amber-500 rounded px-1.5 py-0 text-xs font-black text-slate-900 focus:outline-none focus:ring-1 focus:ring-amber-600 flex-1 max-w-[220px]"
                        />
                      )}
                    </div>
                  ) : (
                    isAcpWorkCategory(currentProd.category || quoteData.category)
                      ? 'ACP WORK'
                      : `SIGNAGE DETAILS — ${currentProd.title || `Product ${selectedEstimateProductIdx + 1}`}`
                  )}
                </div>

                {/* Right Top Headers: DAY VIEW & NIGHT VIEW (Col 4 - Aligns with Material Consumption) */}
                <div className={`col-span-4 grid grid-cols-2 gap-1.5 ${isAcpWorkCategory(currentProd.category || quoteData.category) ? 'hidden' : ''}`}>
                  <div className="bg-[#FEE2E2] text-slate-900 border border-slate-400 min-h-[28px] flex items-center justify-center text-center font-black text-xs uppercase tracking-wider py-0.5 px-1 overflow-visible">
                    DAY VIEW
                  </div>
                  <div className="bg-[#FEE2E2] text-slate-900 border border-slate-400 min-h-[28px] flex items-center justify-center text-center font-black text-xs uppercase tracking-wider py-0.5 px-1 overflow-visible">
                    NIGHT VIEW
                  </div>
                </div>
              </div>

            {/* 2. IMAGE PLACEMENT SLOTS AREA (PERFECT HTML2CANVAS ASPECT RATIO RENDERING) */}
            <div className={`grid grid-cols-12 gap-3 ${isAcpWorkCategory(currentProd.category || quoteData.category) ? 'hidden' : ''}`}>
              {/* Signage Design Render Slot (Under Signage Details - Col 8) */}
              <div className="col-span-8 border border-slate-400 bg-white h-32 p-1 flex items-center justify-center overflow-hidden">
                {images.signage ? (
                  <img
                    src={images.signage}
                    alt="Signage Design"
                    className="max-h-28 max-w-full w-auto h-auto object-contain block mx-auto"
                    style={{ maxHeight: '112px', maxWidth: '100%', objectFit: 'contain' }}
                  />
                ) : (
                  <span className="text-[10px] text-slate-400 font-medium italic">[ Signage Design ]</span>
                )}
              </div>

              {/* Right Slots (Under Day & Night Headers - Col 4) */}
              <div className="col-span-4 grid grid-cols-2 gap-1.5">
                <div className="border border-slate-400 bg-white h-32 p-1 flex items-center justify-center overflow-hidden">
                  {images.day_view ? (
                    <img
                      src={images.day_view}
                      alt="Day View Placement"
                      className="max-h-28 max-w-full w-auto h-auto object-contain block mx-auto"
                      style={{ maxHeight: '112px', maxWidth: '100%', objectFit: 'contain' }}
                    />
                  ) : (
                    <span className="text-[10px] text-slate-400 font-medium italic">[ Day Placement ]</span>
                  )}
                </div>
                <div className="border border-slate-400 bg-white h-32 p-1 flex items-center justify-center overflow-hidden">
                  {images.night_view ? (
                    <img
                      src={images.night_view}
                      alt="Night View"
                      className="max-h-28 max-w-full w-auto h-auto object-contain block mx-auto"
                      style={{ maxHeight: '112px', maxWidth: '100%', objectFit: 'contain' }}
                    />
                  ) : (
                    <span className="text-[10px] text-slate-400 font-medium italic">[ Night View ]</span>
                  )}
                </div>
              </div>
            </div>

            {/* 3. CLIENT METADATA BLOCK (SAGE GREEN BACKGROUND #D1E7DD MATCHING SPREADSHEET) */}
            <div className="bg-[#D1E7DD] border border-slate-400 p-2 text-xs font-bold space-y-1">
              <div className="grid grid-cols-12 gap-x-4 gap-y-1 items-center">
                {/* Row 1: Client & Date */}
                <div className="col-span-7 flex items-center gap-1.5 min-w-0">
                  <span className="text-slate-900 font-bold shrink-0">Client : </span>
                  {editMode && !quoteData.revision_option_id ? (
                    <input
                      type="text"
                      value={quoteData.client_name || ''}
                      onChange={(e) => handleMetadataChange('client_name', e.target.value)}
                      className="font-bold text-slate-950 bg-white/80 border border-dashed border-amber-400 rounded px-1.5 py-0.5 text-xs w-full outline-none focus:border-amber-600 focus:bg-white"
                    />
                  ) : (
                    <span className="font-bold text-slate-950 leading-tight uppercase break-words" title={quoteData.client_name || '-'}>{quoteData.client_name || '-'}</span>
                  )}
                </div>
                <div className="col-span-5 flex items-center gap-1.5 min-w-0">
                  <span className="text-slate-900 font-bold shrink-0">Date : </span>
                  {editMode && !quoteData.revision_option_id ? (
                    <input
                      type="date"
                      value={quoteData.quote_date || ''}
                      onChange={(e) => handleMetadataChange('quote_date', e.target.value)}
                      className="font-mono font-bold text-slate-950 bg-white/80 border border-dashed border-amber-400 rounded px-1.5 py-0.5 text-xs w-full outline-none focus:border-amber-600 focus:bg-white"
                    />
                  ) : (
                    <span className="font-mono font-bold text-slate-950 leading-tight">
                      {quoteData.quote_date || (quoteData.created_at ? quoteData.created_at.split('T')[0] : new Date().toISOString().split('T')[0])}
                    </span>
                  )}
                </div>

                {/* Row 2: Contact & Designer */}
                <div className="col-span-7 flex items-center gap-1.5 min-w-0">
                  <span className="text-slate-900 font-bold shrink-0">Contact : </span>
                  {editMode && !quoteData.revision_option_id ? (
                    <input
                      type="text"
                      value={quoteData.contact_number || ''}
                      onChange={(e) => handleMetadataChange('contact_number', e.target.value)}
                      className="font-mono font-bold text-slate-950 bg-white/80 border border-dashed border-amber-400 rounded px-1.5 py-0.5 text-xs w-full outline-none focus:border-amber-600 focus:bg-white"
                    />
                  ) : (
                    <span className="font-mono font-bold text-slate-950 leading-tight">{quoteData.contact_number || '-'}</span>
                  )}
                </div>
                <div className="col-span-5 flex items-center gap-1.5 min-w-0">
                  <span className="text-slate-900 font-bold shrink-0">Designer : </span>
                  {editMode ? (
                    <input
                      type="text"
                      value={currentProd.designer_name || quoteData.designer_name || ''}
                      onChange={(e) => {
                        updateCurrentProd({ designer_name: e.target.value });
                        handleMetadataChange('designer_name', e.target.value);
                      }}
                      className="font-bold text-slate-950 bg-white/80 border border-dashed border-amber-400 rounded px-1.5 py-0.5 text-xs w-full outline-none focus:border-amber-600 focus:bg-white"
                    />
                  ) : (
                    <span className="font-bold text-slate-950 leading-tight">{currentProd.designer_name || quoteData.designer_name || '-'}</span>
                  )}
                </div>

                {/* Row 3: Place & Estimator */}
                <div className="col-span-7 flex items-center gap-1.5 min-w-0">
                  <span className="text-slate-900 font-bold shrink-0">Place : </span>
                  {editMode && !quoteData.revision_option_id ? (
                    <input
                      type="text"
                      value={quoteData.place || ''}
                      onChange={(e) => handleMetadataChange('place', e.target.value)}
                      className="font-bold text-slate-950 bg-white/80 border border-dashed border-amber-400 rounded px-1.5 py-0.5 text-xs w-full outline-none focus:border-amber-600 focus:bg-white"
                    />
                  ) : (
                    <span className="font-bold text-slate-950 leading-tight uppercase">{quoteData.place || '-'}</span>
                  )}
                </div>
                <div className="col-span-5 flex items-center gap-1.5 min-w-0">
                  <span className="text-slate-900 font-bold shrink-0">Estimator : </span>
                  {editMode ? (
                    <input
                      type="text"
                      value={currentProd.estimator_name || quoteData.estimator_name || ''}
                      onChange={(e) => {
                        updateCurrentProd({ estimator_name: e.target.value });
                        handleMetadataChange('estimator_name', e.target.value);
                      }}
                      className="font-bold text-slate-950 bg-white/80 border border-dashed border-amber-400 rounded px-1.5 py-0.5 text-xs w-full outline-none focus:border-amber-600 focus:bg-white"
                    />
                  ) : (
                    <span className="font-bold text-slate-950 leading-tight">{currentProd.estimator_name || quoteData.estimator_name || '-'}</span>
                  )}
                </div>
              </div>
            </div>

            {/* 4. MAIN TABLE & MATERIAL CONSUMPTION IMAGES SIDE-BY-SIDE */}
            <div className="grid grid-cols-12 gap-3 items-start">
              {/* Left Column (Columns A-G): Single Unified Material & Labour Table */}
              <div className={`${isAcpWorkCategory(currentProd.category || quoteData.category) ? 'col-span-12' : 'col-span-8'} min-w-0 space-y-2`}>
                <table className="w-full text-left text-xs border-collapse border border-slate-900 table-fixed">
                  <thead>
                    <tr className="bg-[#E9D5FF] text-slate-900 font-black text-[10px] uppercase border-b border-slate-900">
                      <th className="p-0.5 w-8 text-center border-r border-slate-900 align-middle whitespace-nowrap">SL NO</th>
                      <th className="p-1 border-r border-slate-900 w-[165px] align-middle">ITEM</th>
                      <th className="p-0.5 w-[90px] text-center border-r border-slate-900 align-middle">SIZE</th>
                      <th className="p-0.5 w-8 text-center border-r border-slate-900 align-middle whitespace-nowrap">UNIT</th>
                      <th className="p-0.5 w-11 text-center border-r border-slate-900 align-middle whitespace-nowrap">QTY</th>
                      <th className="p-0.5 w-12 text-right border-r border-slate-900 align-middle whitespace-nowrap">RATE</th>
                      <th className="p-1 w-[95px] text-right align-middle whitespace-nowrap">AMOUNT</th>
                      {editMode && (
                        <th className="p-0.5 w-6 text-center bg-purple-200 border-l border-slate-900 no-print align-middle">✕</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-400 text-slate-900 font-semibold">
                    {/* Material Items (1 to N) */}
                    {displayMaterials.length === 0 && expenseEntries.length === 0 ? (
                      <tr>
                        <td colSpan={editMode ? 8 : 7} className="p-4 text-center text-slate-400 italic align-middle">No items added</td>
                      </tr>
                    ) : (
                      displayMaterials.map((item, idx) => (
                        <tr key={`mat-${idx}`} className="hover:bg-slate-50">
                          <td className="p-0.5 text-center font-mono border-r border-slate-400 align-middle text-[10px] whitespace-nowrap">{idx + 1}</td>
                          <td className="p-1 font-bold border-r border-slate-400 align-middle text-[10px] break-words leading-tight">
                            {editMode ? (
                              <input
                                type="text"
                                value={item.name || ''}
                                onChange={(e) => handleMaterialChange(idx, 'name', e.target.value)}
                                className="w-full px-1 py-0.5 font-bold text-xs text-slate-900 bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                              />
                            ) : (
                              item.name || '-'
                            )}
                          </td>
                          <td className="p-0.5 text-center border-r border-slate-400 text-[9.5px] leading-tight text-slate-700 align-middle break-words">
                            {editMode ? (
                              <input
                                type="text"
                                value={item.description || (item.width > 0 && item.height > 0 ? `${item.width}" x ${item.height}"` : '')}
                                onChange={(e) => handleMaterialChange(idx, 'description', e.target.value)}
                                placeholder="Size"
                                className="w-full text-center px-1 py-0.5 text-[11px] text-slate-900 bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                              />
                            ) : (
                              item.description || (item.width > 0 && item.height > 0 ? `${item.width}" x ${item.height}"` : '-')
                            )}
                          </td>
                          <td className="p-0.5 text-center font-mono border-r border-slate-400 align-middle text-[10px] whitespace-nowrap">
                            {editMode ? (
                              <input
                                type="text"
                                value={item.unit || 'SQFT'}
                                onChange={(e) => handleMaterialChange(idx, 'unit', e.target.value)}
                                className="w-10 text-center px-0.5 py-0.5 text-xs text-slate-900 bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                              />
                            ) : (
                              item.unit || 'SQFT'
                            )}
                          </td>
                          <td className="p-0.5 text-center font-mono font-bold border-r border-slate-400 align-middle text-[10px] whitespace-nowrap">
                            {editMode ? (
                              <input
                                type="number"
                                step="any"
                                value={item.sqft !== undefined ? item.sqft : 0}
                                onChange={(e) => handleMaterialChange(idx, 'sqft', e.target.value)}
                                className="w-12 text-center px-0.5 py-0.5 font-bold text-xs text-slate-900 bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                              />
                            ) : (
                              item.sqft || 0
                            )}
                          </td>
                          <td className="p-0.5 text-right font-mono border-r border-slate-400 align-middle text-[10px] whitespace-nowrap">
                            {editMode ? (
                              <input
                                type="number"
                                step="any"
                                value={item.rate !== undefined ? item.rate : 0}
                                onChange={(e) => handleMaterialChange(idx, 'rate', e.target.value)}
                                className="w-14 text-right px-0.5 py-0.5 text-xs text-slate-900 bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                              />
                            ) : (
                              item.rate || 0
                            )}
                          </td>
                          <td className="p-1 text-right font-mono font-bold align-middle text-[10px] whitespace-nowrap">
                            {editMode ? (
                              <input
                                type="number"
                                step="any"
                                value={item.total !== undefined ? item.total : 0}
                                onChange={(e) => handleMaterialChange(idx, 'total', e.target.value)}
                                className="w-16 text-right px-0.5 py-0.5 font-bold text-xs text-slate-900 bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                              />
                            ) : (
                              (parseFloat(item.total) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                            )}
                          </td>
                          {editMode && (
                            <td className="p-1 text-center no-print border-l border-slate-300 align-middle">
                              <button
                                type="button"
                                onClick={() => handleRemoveMaterial(idx)}
                                className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded transition"
                                title="Remove Material"
                              >
                                <Trash2 className="w-3.5 h-3.5 mx-auto" />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))
                    )}

                    {/* Add Material Button Row (Edit Mode Only) */}
                    {editMode && (
                      <tr className="no-print bg-amber-50/40">
                        <td colSpan={8} className="p-1.5 text-left border-b border-slate-300">
                          <button
                            type="button"
                            onClick={handleAddMaterial}
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 rounded border border-amber-300 transition"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add Material Item</span>
                          </button>
                        </td>
                      </tr>
                    )}

                    {/* Continuous Labour & Other Charges (N+1, N+2, ...) */}
                    {expenseEntries.map((exp, expIdx) => {
                      const slNo = currentMaterials.length + expIdx + 1;
                      const expRate = parseFloat(exp.rate !== undefined ? exp.rate : exp.amount) || 0;
                      const expQty = exp.qty !== undefined ? exp.qty : 1;
                      const expAmt = parseFloat(exp.amount) || (expQty * expRate);
                      return (
                        <tr key={`exp-${expIdx}`} className="hover:bg-slate-50">
                          <td className="p-0.5 text-center font-mono border-r border-slate-400 align-middle text-[10px] whitespace-nowrap">{slNo}</td>
                          <td className="p-1 font-bold border-r border-slate-400 align-middle capitalize text-[10px] break-words leading-tight">
                            {editMode ? (
                              <input
                                type="text"
                                value={exp.name || ''}
                                onChange={(e) => handleExpenseChange(expIdx, 'name', e.target.value)}
                                className="w-full px-1 py-0.5 font-bold text-xs text-slate-900 bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                              />
                            ) : (
                              exp.name || '-'
                            )}
                          </td>
                          <td className="p-0.5 text-center border-r border-slate-400 text-[9.5px] leading-tight text-slate-700 align-middle break-words">
                            {editMode ? (
                              <input
                                type="text"
                                value={exp.size || '-'}
                                onChange={(e) => handleExpenseChange(expIdx, 'size', e.target.value)}
                                className="w-full text-center px-1 py-0.5 text-[11px] text-slate-900 bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                              />
                            ) : (
                              exp.size || '-'
                            )}
                          </td>
                          <td className="p-0.5 text-center font-mono border-r border-slate-400 align-middle text-[10px] whitespace-nowrap">
                            {editMode ? (
                              <input
                                type="text"
                                value={exp.unit || 'Job'}
                                onChange={(e) => handleExpenseChange(expIdx, 'unit', e.target.value)}
                                className="w-10 text-center px-0.5 py-0.5 text-xs text-slate-900 bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                              />
                            ) : (
                              exp.unit || 'Job'
                            )}
                          </td>
                          <td className="p-0.5 text-center font-mono font-bold border-r border-slate-400 align-middle text-[10px] whitespace-nowrap">
                            {editMode ? (
                              <input
                                type="number"
                                step="any"
                                value={expQty}
                                onChange={(e) => handleExpenseChange(expIdx, 'qty', e.target.value)}
                                className="w-12 text-center px-0.5 py-0.5 font-bold text-xs text-slate-900 bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                              />
                            ) : (
                              expQty
                            )}
                          </td>
                          <td className="p-0.5 text-right font-mono border-r border-slate-400 align-middle text-[10px] whitespace-nowrap">
                            {editMode ? (
                              <input
                                type="number"
                                step="any"
                                value={expRate}
                                onChange={(e) => handleExpenseChange(expIdx, 'rate', e.target.value)}
                                className="w-14 text-right px-0.5 py-0.5 text-xs text-slate-900 bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                              />
                            ) : (
                              expRate.toLocaleString()
                            )}
                          </td>
                          <td className="p-1 text-right font-mono font-bold align-middle text-[10px] whitespace-nowrap">
                            {editMode ? (
                              <input
                                type="number"
                                step="any"
                                value={expAmt !== undefined ? expAmt : 0}
                                onChange={(e) => handleExpenseChange(expIdx, 'amount', e.target.value)}
                                className="w-16 text-right px-0.5 py-0.5 font-bold text-xs text-slate-900 bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                              />
                            ) : (
                              expAmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                            )}
                          </td>
                          {editMode && (
                            <td className="p-1 text-center no-print border-l border-slate-300 align-middle">
                              <button
                                type="button"
                                onClick={() => handleRemoveExpense(expIdx)}
                                className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded transition"
                                title="Remove Expense"
                              >
                                <Trash2 className="w-3.5 h-3.5 mx-auto" />
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}

                    {/* Add Expense Button Row (Edit Mode Only) */}
                    {editMode && (
                      <tr className="no-print bg-amber-50/40">
                        <td colSpan={8} className="p-1.5 text-left border-b border-slate-300">
                          <button
                            type="button"
                            onClick={handleAddExpense}
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 rounded border border-amber-300 transition"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add Labour / Other Charge</span>
                          </button>
                        </td>
                      </tr>
                    )}

                    {/* TOTAL ROW (ORANGE #FDBA74 MATCHING SPREADSHEET) */}
                    <tr className="bg-[#FDBA74] text-slate-950 font-black">
                      <td colSpan={6} className="p-1 text-right uppercase text-xs border-r border-slate-900 align-middle whitespace-nowrap">
                        {isFrameIncluded && totalFrameSection > 0 ? 'TOTAL AMOUNT (MAIN SIGNAGE)' : 'TOTAL'}
                      </td>
                      <td className="p-1 text-right font-mono text-xs font-bold align-middle whitespace-nowrap">{(materialTotal + expensesTotal).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      {editMode && <td className="no-print"></td>}
                    </tr>

                    {/* 1. DESIGN CHARGES, SITE VISIT, RECCE, SAMPLING CHARGES (15%) */}
                    <tr className="bg-slate-50 text-slate-900 font-medium">
                      <td colSpan={6} className="p-1 text-right text-[10px] border-r border-slate-400 align-middle">
                        <span className="font-bold text-slate-950">Design Charges, Site Visit, Recce, Sampling Charges</span>{' '}
                        {editMode ? (
                          <span className="inline-flex items-center gap-1">
                            (
                            <input
                              type="number"
                              step="any"
                              value={designTransportPercent}
                              onChange={(e) => handleOverheadPercentChange('design', e.target.value)}
                              className="w-12 text-center px-1 py-0.5 font-bold text-xs bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                            />
                            %):
                          </span>
                        ) : (
                          `(${designTransportPercent}%):`
                        )}
                      </td>
                      <td className="p-1 text-right font-mono font-bold text-amber-800 align-middle text-xs whitespace-nowrap">
                        {editMode ? (
                          <input
                            type="number"
                            step="any"
                            value={designTransportAmount || 0}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value) || 0;
                              const sub = combinedSubtotal || 1;
                              const pct = Number(((val / sub) * 100).toFixed(2));
                              handleOverheadPercentChange('design', pct);
                            }}
                            className="w-20 text-right px-1 py-0.5 font-bold text-xs bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                          />
                        ) : (
                          (designTransportAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                        )}
                      </td>
                      {editMode && <td className="no-print"></td>}
                    </tr>

                    {/* 2. SERVICE CHARGE (25%) */}
                    <tr className="bg-slate-100 text-slate-900 font-medium">
                      <td colSpan={6} className="p-1 text-right text-[10px] border-r border-slate-400 align-middle">
                        <span className="font-bold text-slate-950">Service Charge</span>{' '}
                        {editMode ? (
                          <span className="inline-flex items-center gap-1">
                            (
                            <input
                              type="number"
                              step="any"
                              value={serviceChargePercent}
                              onChange={(e) => handleOverheadPercentChange('service', e.target.value)}
                              className="w-12 text-center px-1 py-0.5 font-bold text-xs bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                            />
                            %):
                          </span>
                        ) : (
                          `(${serviceChargePercent}%):`
                        )}
                      </td>
                      <td className="p-1 text-right font-mono font-bold text-amber-800 align-middle text-xs whitespace-nowrap">
                        {editMode ? (
                          <input
                            type="number"
                            step="any"
                            value={serviceChargeAmount || 0}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value) || 0;
                              const sub = combinedSubtotal || 1;
                              const pct = Number(((val / sub) * 100).toFixed(2));
                              handleOverheadPercentChange('service', pct);
                            }}
                            className="w-20 text-right px-1 py-0.5 font-bold text-xs bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                          />
                        ) : (
                          (serviceChargeAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                        )}
                      </td>
                      {editMode && <td className="no-print"></td>}
                    </tr>

                    {/* TOTAL AMOUNT ROW (TOTAL SIGNAGE MATERIALS & CHARGES) */}
                    <tr className="bg-[#4ADE80] text-slate-950 font-black border-b border-slate-900">
                      <td colSpan={6} className="p-1.5 text-right uppercase text-xs border-r border-slate-900 align-middle whitespace-nowrap">
                        {isFrameIncluded && totalFrameSection > 0 ? 'TOTAL (SIGNAGE MATERIALS & CHARGES)' : 'TOTAL AMOUNT'}
                      </td>
                      <td className="p-1.5 text-right font-mono text-xs font-bold align-middle whitespace-nowrap">
                        {editMode ? (
                          <input
                            type="number"
                            step="any"
                            value={mainSignageTotal}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value) || 0;
                              updateCurrentProd({
                                pre_tax_total: val,
                                main_signage_total: val,
                                grand_total: val + (isFrameIncluded ? totalFrameSection : 0),
                                rounded_total: Math.round(val + (isFrameIncluded ? totalFrameSection : 0))
                              });
                            }}
                            className="w-24 text-right px-1 py-0.5 font-black text-sm text-slate-900 bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                          />
                        ) : (
                          mainSignageTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                        )}
                      </td>
                      {editMode && <td className="no-print"></td>}
                    </tr>

                    {/* Structure & Frame Materials (when toggle is ON) */}
                    {isFrameIncluded && currentFrameItems.map((frame, frameIdx) => {
                      const slNo = frameIdx + 1;
                      const fRate = parseFloat(frame.rate) || 0;
                      const fQty = frame.qty !== undefined ? frame.qty : (frame.sqft !== undefined ? frame.sqft : 1);
                      const fWeight = getFrameItemWeight(frame);
                      const fAmt = parseFloat(frame.amount !== undefined ? frame.amount : frame.total) || Number((fWeight * fQty * fRate).toFixed(2));
                      return (
                        <tr key={`frame-${frameIdx}`} className="hover:bg-slate-50 bg-slate-50/30">
                          <td className="p-0.5 text-center font-mono border-r border-slate-400 align-middle text-[10px] whitespace-nowrap">{slNo}</td>
                          <td className="p-1 font-bold border-r border-slate-400 align-middle text-[10px] break-words leading-tight">
                            {editMode ? (
                              <input
                                type="text"
                                value={frame.name || ''}
                                onChange={(e) => handleFrameChange(frameIdx, 'name', e.target.value)}
                                className="w-full px-1 py-0.5 font-bold text-xs text-slate-900 bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                              />
                            ) : (
                              frame.name || 'Frame Support'
                            )}
                          </td>
                          <td className="p-0.5 text-center border-r border-slate-400 text-[9.5px] leading-tight text-slate-700 align-middle break-words">
                            {editMode ? (
                              <input
                                type="text"
                                value={frame.description || '-'}
                                onChange={(e) => handleFrameChange(frameIdx, 'description', e.target.value)}
                                className="w-full text-center px-1 py-0.5 text-[11px] text-slate-900 bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                              />
                            ) : (
                              frame.description || '-'
                            )}
                          </td>
                          <td className="p-0.5 text-center font-mono border-r border-slate-400 align-middle text-[10px] whitespace-nowrap">
                            {editMode ? (
                              <input
                                type="text"
                                value={frame.unit || 'Nos'}
                                onChange={(e) => handleFrameChange(frameIdx, 'unit', e.target.value)}
                                className="w-10 text-center px-0.5 py-0.5 text-xs text-slate-900 bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                              />
                            ) : (
                              frame.unit || 'Nos'
                            )}
                          </td>
                          <td className="p-0.5 text-center font-mono font-bold border-r border-slate-400 align-middle text-[10px] whitespace-nowrap">
                            {editMode ? (
                              <input
                                type="number"
                                step="any"
                                value={fQty}
                                onChange={(e) => handleFrameChange(frameIdx, 'qty', e.target.value)}
                                className="w-12 text-center px-0.5 py-0.5 font-bold text-xs text-slate-900 bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                              />
                            ) : (
                              fQty
                            )}
                          </td>
                          <td className="p-0.5 text-right font-mono border-r border-slate-400 align-middle text-[10px] whitespace-nowrap">
                            {editMode ? (
                              <input
                                type="number"
                                step="any"
                                value={fRate}
                                onChange={(e) => handleFrameChange(frameIdx, 'rate', e.target.value)}
                                className="w-14 text-right px-0.5 py-0.5 text-xs text-slate-900 bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                              />
                            ) : (
                              fRate.toLocaleString()
                            )}
                          </td>
                          <td className="p-1 text-right font-mono font-bold align-middle text-[10px] whitespace-nowrap">
                            {editMode ? (
                              <input
                                type="number"
                                step="any"
                                value={fAmt}
                                onChange={(e) => handleFrameChange(frameIdx, 'amount', e.target.value)}
                                className="w-16 text-right px-0.5 py-0.5 font-bold text-xs text-slate-900 bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                              />
                            ) : (
                              fAmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                            )}
                          </td>
                          {editMode && (
                            <td className="p-1 text-center no-print border-l border-slate-300 align-middle">
                              <button
                                type="button"
                                onClick={() => handleRemoveFrameItem(frameIdx)}
                                className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded transition"
                                title="Remove Frame Item"
                              >
                                <Trash2 className="w-3.5 h-3.5 mx-auto" />
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}

                    {/* Add Frame Item Button Row (Edit Mode Only) */}
                    {editMode && isFrameIncluded && (
                      <tr className="no-print bg-slate-100/70">
                        <td colSpan={8} className="p-1.5 text-left border-b border-slate-300">
                          <button
                            type="button"
                            onClick={handleAddFrameItem}
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-bold text-slate-800 bg-slate-200 hover:bg-slate-300 rounded border border-slate-400 transition"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add Structure / Frame Item</span>
                          </button>
                        </td>
                      </tr>
                    )}

                    {/* STRUCTURE & FRAME SUPPORT ROW */}
                    {isFrameIncluded && totalFrameSection > 0 && (
                      <tr className="bg-amber-100/90 text-slate-950 font-bold border-b border-slate-900">
                        <td colSpan={6} className="p-1.5 text-right text-xs border-r border-slate-900 align-middle">
                          <span className="font-bold text-slate-950 uppercase text-[10px]">Substructure Steel Frame Support</span>{' '}
                          <span className="text-[10px] font-semibold text-slate-700 whitespace-nowrap">
                            (Base ₹{frameTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} + {frameMarginPercent}% Frame Margin ₹{frameMarginAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}):
                          </span>
                        </td>
                        <td className="p-1.5 text-right font-mono text-xs font-bold text-slate-950 align-middle whitespace-nowrap bg-amber-200/50">
                          {totalFrameSection.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        {editMode && <td className="no-print"></td>}
                      </tr>
                    )}

                    {roundOffAmount > 0 && (
                      <tr className="bg-slate-100 text-slate-950">
                        <td colSpan={6} className="border border-slate-400 p-1.5 text-right text-xs font-bold">Round-off Amount</td>
                        <td className="border border-slate-400 p-1.5 text-right font-mono text-xs">+{roundOffAmount.toFixed(2)}</td>
                        {editMode && <td className="no-print"></td>}
                      </tr>
                    )}
                    {/* SMALL GAP SEPARATING TOTAL AMOUNT AND FINAL ROUNDED QUOTED AMOUNT */}
                    <tr className="h-1.5 bg-white">
                      <td colSpan={editMode ? 8 : 7} className="h-1.5 p-0 bg-white" style={{ borderLeft: 'hidden', borderRight: 'hidden', borderTop: 'none', borderBottom: 'none' }}></td>
                    </tr>

                    {/* FINAL ROUNDED QUOTED AMOUNT (INSIDE MAIN TABLE FOR EXACT COLUMN ALIGNMENT) */}
                    <tr className="bg-[#FFFF00] text-slate-950 font-black">
                      <td colSpan={6} className="p-1.5 text-right uppercase text-xs font-black tracking-wider border-y-2 border-l-2 border-r border-slate-900 align-middle whitespace-nowrap">
                        FINAL ROUNDED QUOTED AMOUNT
                      </td>
                      <td className="p-1.5 text-right font-mono text-base font-black border-y-2 border-r-2 border-slate-900 align-middle whitespace-nowrap">
                        {editMode ? (
                          <input
                            type="number"
                            step="any"
                            value={currentProd.custom_rounded_total !== undefined ? currentProd.custom_rounded_total : (roundedTotal || 0)}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value) || 0;
                              updateCurrentProd({
                                custom_rounded_total: val,
                                rounded_total: val,
                                amount: val
                              });
                            }}
                            className="w-28 text-right px-1 py-0.5 font-black text-xl text-slate-900 bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                          />
                        ) : (
                          (Number(currentProd.custom_rounded_total ?? roundedTotal ?? 0) + roundOffAmount).toLocaleString()
                        )}
                      </td>
                      {editMode && <td className="no-print"></td>}
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Right Column (Columns H-U): MATERIAL CONSUMPTION DIAGRAMS */}
              <div className={`col-span-4 min-w-0 space-y-2 ${isAcpWorkCategory(currentProd.category || quoteData.category) ? 'hidden' : ''}`}>
                {/* Right Top Header: MATERIAL CONSUMPTION IMAGE */}
                <div className="bg-amber-100 text-slate-900 border border-slate-400 h-7 flex items-center justify-center text-center font-black text-xs uppercase tracking-widest leading-none py-0">
                  MATERIAL CONSUMPTION IMAGE
                </div>

                <div className="border border-slate-400 bg-white p-2 min-h-[160px] flex flex-col justify-center">
                  {images.consumption.length === 0 ? (
                    <div className="text-center text-slate-400 text-[10px] p-4 italic space-y-1 my-auto">
                      <Grid className="w-6 h-6 mx-auto opacity-30 text-amber-500" />
                      <span>[ Material Consumption CAD Diagrams Space ]</span>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {images.consumption.map((imgUrl, idx) => (
                        <div key={idx} className="w-full flex flex-col items-center p-1.5 bg-white rounded border border-slate-400 shadow-sm overflow-hidden">
                          <div className="w-full min-h-[140px] flex items-center justify-center bg-white p-1 rounded overflow-hidden">
                            <img
                              src={imgUrl}
                              alt={`Material Consumption Diagram ${idx + 1}`}
                              className="max-h-48 max-w-full w-auto h-auto object-contain block mx-auto"
                              style={{ maxHeight: '180px', maxWidth: '100%', objectFit: 'contain' }}
                            />
                          </div>
                          <span className="text-[10px] font-extrabold text-slate-700 font-mono mt-1">
                            Diagram #{idx + 1}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    )}

      {/* STEP 3 BOTTOM NAVIGATION */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 no-print">
        <button
          onClick={onPrevStep}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-300 font-semibold text-xs transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Manager Expenses (Step 2)</span>
        </button>

        <div className="flex items-center gap-3">
          <button
            onClick={onSaveQuote}
            disabled={saving || locked || optionReadOnly}
            className={`flex items-center gap-2 px-6 py-3 rounded-xl font-bold text-sm shadow-lg transition-all ${
              locked
                ? 'bg-slate-300 dark:bg-slate-800 text-slate-500 cursor-not-allowed opacity-75'
                : 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black shadow-amber-500/25 transform hover:scale-[1.02] active:scale-95 disabled:opacity-50'
            }`}
          >
            {locked ? <Lock className="w-5 h-5 text-amber-500" /> : <Save className="w-5 h-5" />}
            <span>{locked ? 'Quotation Finalized & Locked' : (saving ? 'Saving Estimate...' : 'Save & Finalize BOQ Estimate')}</span>
          </button>
        </div>
      </div>

      {/* IN-SYSTEM MODAL: REVISION INSTRUCTIONS / FEEDBACK */}
      {showRevisionModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn no-print">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 relative space-y-4">
            <button
              type="button"
              onClick={() => setShowRevisionModal(false)}
              className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="p-2.5 rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
                <XCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Request Estimator Revision
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Quotation #{quoteData.quote_id || quoteData.id} • Return to Step 2
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Option to revise
                <select
                  value={revisionOptionId}
                  onChange={(e) => setRevisionOptionId(e.target.value)}
                  disabled={isRejecting}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-950"
                >
                  {(quoteData.options || []).map((option, index) => (
                    <option key={option.id} value={option.id}>
                      {option.title === `Option ${index + 1}` ? option.title : `Option ${index + 1} — ${option.title}`}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-xs text-slate-500 dark:text-slate-400">Only the selected option will be editable.</p>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Please enter revision instructions or feedback for the Estimator:
              </label>
              <textarea
                rows={3}
                value={revisionReasonInput}
                onChange={(e) => setRevisionReasonInput(e.target.value)}
                placeholder="Needs cost or margin adjustment"
                className="w-full text-xs p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-2xl focus:ring-2 focus:ring-rose-500 outline-none text-slate-900 dark:text-white resize-none font-medium leading-relaxed"
                autoFocus
              />
              <p className="text-[11px] text-slate-400 dark:text-slate-500 italic">
                This note will be displayed prominently to the estimator at the top of Step 2.
              </p>
            </div>

            {revisionError && <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-300">{revisionError}</p>}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowRevisionModal(false)}
                className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isRejecting || !revisionOptionId}
                onClick={handleConfirmReject}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 text-white font-black text-xs shadow-lg shadow-rose-600/25 transition transform hover:scale-[1.02] active:scale-95 disabled:opacity-50 cursor-pointer flex items-center gap-2"
              >
                <XCircle className="w-4 h-4" />
                <span>{isRejecting ? 'Returning...' : 'Request revision'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* IN-SYSTEM MODAL: APPROVAL SUCCESS CONFIRMATION */}
      {showApprovalSuccessModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn no-print">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 relative text-center space-y-4">
            <button
              type="button"
              onClick={() => setShowApprovalSuccessModal(false)}
              className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto shadow-sm mt-2">
              <CheckCircle2 className="w-9 h-9 stroke-[2.2]" />
            </div>

            <div className="space-y-1">
              <h3 className="text-lg font-black text-slate-900 dark:text-white">
                Quotation Approved & Released!
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 max-w-sm mx-auto leading-relaxed">
                Quotation #{quoteData.quote_id || quoteData.id} successfully approved and released by <strong className="text-slate-900 dark:text-white">{currentUser?.name || 'Management'}</strong>!
              </p>
            </div>

            <p className="text-[11px] text-slate-400 dark:text-slate-500 bg-slate-50 dark:bg-slate-950 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
              The official Client Quotation is now unlocked for all staff members, Front Office coordinators, and client export.
            </p>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setShowApprovalSuccessModal(false)}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs shadow-lg shadow-amber-500/25 transition transform hover:scale-[1.02] active:scale-95 cursor-pointer"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* IN-SYSTEM MODAL: GENERAL / EXPORT / PRINT NOTICE */}
      {inSystemNotice && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn no-print text-left">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 relative space-y-4">
            <button
              type="button"
              onClick={() => setInSystemNotice(null)}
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
                  Document Action Notice
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              {inSystemNotice}
            </p>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setInSystemNotice(null)}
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
