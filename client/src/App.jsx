import { saveQuotation } from './utils/saveQuotation';
import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';

import Navbar from './components/Navbar';
import QuotationReviewPanel from './components/QuotationReviewPanel';
import WorkflowStepper from './components/WorkflowStepper';

// Pages
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import MaterialsPage from './pages/MaterialsPage';
import PresetsPage from './pages/PresetsPage';
import SavedQuotesPage from './pages/SavedQuotesPage';

// Step Views
import Step1Designer from './components/Step1Designer';
import Step2Manager from './components/Step2Manager';
import Step3QuotationView from './components/Step3QuotationView';
import ChangePasswordModal from './components/ChangePasswordModal';
import ManageStaffModal from './components/ManageStaffModal';
import QuotationHistoryModal from './components/QuotationHistoryModal';
import UndoHistoryModal from './components/UndoHistoryModal';
import ErrorBoundary from './components/ErrorBoundary';

import { createDefaultProduct, createDefaultOption, recalculateProductTotals, recalculateQuoteTotals } from './utils/productUtils';
import { canUnlockQuote, canLockQuote } from './utils/authUtils';
import { isRevisionOptionReadOnly, loadQuoteForEditing, revisionOptionIndex, viewQuoteOption } from './utils/optionRevision';
import { DialogProvider, useDialog } from './context/DialogContext';
export { recalculateQuoteTotals, recalculateProductTotals, createDefaultProduct, createDefaultOption };

function canRestoreEditingState(current, snapshot) {
  return !current.is_locked && current.approval_status !== 'approved' &&
    !isRevisionOptionReadOnly(current) && !isRevisionOptionReadOnly(snapshot) &&
    current.revision_option_id === snapshot.revision_option_id &&
    JSON.stringify(current.additional_revision_option_ids || []) === JSON.stringify(snapshot.additional_revision_option_ids || []);
}

function MainAppContent() {
  const navigate = useNavigate();
  const location = useLocation();
  const { confirm } = useDialog();

  const [materialsList, setMaterialsList] = useState([]);
  const [saving, setSaving] = useState(false);
  const [notification, setNotification] = useState(null);

  // Fetch Master Materials catalog on initial app mount
  const fetchMasterMaterials = async () => {
    try {
      const res = await axios.get('/api/materials');
      if (res.data && Array.isArray(res.data)) {
        setMaterialsList(res.data);
      }
    } catch (err) {
      console.error('Error loading materials catalog in App:', err);
    }
  };

  // Employee Authentication State
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const stored = localStorage.getItem('interext_user');
      return stored ? JSON.parse(stored) : null;
    } catch (e) {
      return null;
    }
  });

  useEffect(() => {
    if (currentUser) fetchMasterMaterials();
  }, [currentUser?.id]);

  // Theme Management
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('interext_theme') || 'light';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('interext_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Initial State template for fresh quotation
  const defaultFirstProduct = createDefaultProduct(1, '');
  const defaultFirstOption = createDefaultOption(1, 'Option 1', [defaultFirstProduct]);
  const initialQuote = {
    quote_id: '',
    project_name: '',
    client_name: '',
    contact_number: '',
    place: '',
    site_address: '',
    quote_date: new Date().toISOString().split('T')[0],
    designer_name: currentUser && currentUser.department === 'Designers' ? currentUser.name : '',
    estimator_name: currentUser && (currentUser.department === 'Cost Managers' || currentUser.department === 'Admin') ? currentUser.name : '',
    options: [defaultFirstOption],
    activeOptionIndex: 0,
    products: [defaultFirstProduct],
    activeProductIndex: 0,
    terms_conditions: '',
    status: 'Designer Part'
  };

  const [past, setPast] = useState([]);
  const [future, setFuture] = useState([]);

  // Power-failure protection: Real-time Autosave & Local Persistence State
  const [autosaveStatus, setAutosaveStatus] = useState({
    status: 'saved', // 'saved' | 'saving' | 'unsaved' | 'offline'
    lastSaved: null,
    error: null
  });
  const autosaveTimerRef = React.useRef(null);
  const latestSave = React.useRef(null);

  // Restore working quotation from localStorage on page refresh so project is never lost
  const [quoteData, setQuoteData] = useState(() => {
    try {
      const saved = localStorage.getItem('interext_active_quote');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          const hasProject = Boolean(
            parsed.quote_id ||
            parsed.client_name ||
            parsed.project_name ||
            (Array.isArray(parsed.products) && parsed.products.some(p => (p.material_items && p.material_items.length > 0) || (p.title && p.title !== 'PRODUCT 1') || (parseFloat(p.amount) > 0) || (parseFloat(p.rate) > 0)))
          );
          if (hasProject) {
            return recalculateQuoteTotals(parsed);
          }
        }
      }
    } catch (e) {
      console.warn('Error reading active quote from localStorage:', e);
    }
    return recalculateQuoteTotals(initialQuote);
  });

  const loadedQuote = React.useRef(quoteData);

  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [isManageStaffOpen, setIsManageStaffOpen] = useState(false);
  const [historyModalQuoteId, setHistoryModalQuoteId] = useState(null);
  const [isUndoHistoryOpen, setIsUndoHistoryOpen] = useState(false);

  // Synchronous ref to prevent stale closures in undo/redo state actions
  const quoteDataRef = React.useRef(quoteData);
  useEffect(() => {
    quoteDataRef.current = quoteData;
  }, [quoteData]);

  // 1. Instant Local Storage Persistence (Guarantees 100% data safety against instant power cuts)
  useEffect(() => {
    if (!quoteData) return;
    try {
      localStorage.setItem('interext_active_quote', JSON.stringify(quoteData));
      if (quoteData.quote_id) {
        localStorage.setItem('interext_active_quote_id', String(quoteData.quote_id));
      }
    } catch (e) {
      console.warn('Failed to persist active quote to localStorage:', e);
    }
  }, [quoteData]);

  // All writes share the same queue. Only acknowledge the snapshot that
  // actually finished, so an older response cannot mark newer edits saved.
  const persistQuote = async (snapshot, fields = {}) => {
    clearTimeout(autosaveTimerRef.current);
    const attempt = { snapshot };
    latestSave.current = attempt;
    setAutosaveStatus(previous => ({ ...previous, status: 'saving', error: null }));
    try {
      const payload = fields.vault_only
        ? { quote_id: snapshot.quote_id, id: snapshot.id, row_revision: snapshot.row_revision }
        : isRevisionOptionReadOnly(snapshot) && revisionOptionIndex(snapshot) >= 0
          ? viewQuoteOption(snapshot, revisionOptionIndex(snapshot))
          : snapshot;
      const { data } = await saveQuotation({ ...payload, ...fields, currentUser });
      if (!data?.row_revision || String(data.quote_id) !== String(fields.quote_id ?? snapshot.quote_id)) {
        throw new Error('The server did not confirm the saved revision. Reload the quotation to verify it.');
      }
      const isCurrentSave = quoteDataRef.current === snapshot && latestSave.current === attempt;
      if (isCurrentSave) {
        const confirmed = {
          ...snapshot,
          id: data.id ?? snapshot.id,
          quote_id: data.quote_id,
          ...(fields.status ? {
            status: data.status,
            client_name: data.client_name,
            project_name: data.project_name,
            quote_no: data.quote_no,
            quote_version: data.quote_version
          } : {}),
          row_revision: data.row_revision,
          approval_status: data.approval_status,
          saved_to_vault: Boolean(data.saved_to_vault)
        };
        loadedQuote.current = confirmed;
        quoteDataRef.current = confirmed;
        setQuoteData(previous => previous === snapshot ? confirmed : previous);
        setAutosaveStatus({ status: 'saved', lastSaved: new Date(), error: null });
      }
      if (fields.status && !isCurrentSave) {
        throw new Error('The quotation changed during forwarding. Review the latest edits before leaving.');
      }
      return data;
    } catch (error) {
      if (quoteDataRef.current === snapshot && latestSave.current === attempt) {
        setAutosaveStatus(previous => ({
          ...previous,
          status: error.response?.status < 500 ? 'error' : 'offline',
          conflict: error.response?.status === 409,
          error: error.response?.data?.error || error.message
        }));
      }
      throw error;
    } finally {
      if (latestSave.current === attempt) latestSave.current = null;
    }
  };

  useEffect(() => {
    if (!currentUser || !quoteData?.quote_id || quoteData === loadedQuote.current ||
        quoteData.is_locked || quoteData.approval_status === 'approved') return;
    setAutosaveStatus(previous => ({ ...previous, status: 'unsaved', error: null }));
    const autosave = async () => {
      try {
        await persistQuote(quoteData, { is_autosave: true });
      } catch (error) {
        if (quoteDataRef.current === quoteData && (!error.response || error.response.status >= 500)) {
          autosaveTimerRef.current = setTimeout(autosave, 25000);
        }
      }
    };
    autosaveTimerRef.current = setTimeout(autosave, 1500);
    return () => clearTimeout(autosaveTimerRef.current);
  }, [quoteData, currentUser]);

  const saveBeforeApproval = async () => {
    if (quoteData === loadedQuote.current) return quoteData.row_revision;
    const saved = await persistQuote(quoteData, { is_autosave: true });
    if (quoteDataRef.current !== quoteData && quoteDataRef.current.row_revision !== saved.row_revision) {
      throw new Error('The estimate changed during saving. Review the latest changes before approving.');
    }
    return saved.row_revision;
  };

  const applyQuoteWorkflow = (saved) => {
    const updated = loadQuoteForEditing(saved);
    quoteDataRef.current = updated;
    loadedQuote.current = updated;
    setPast([]);
    setFuture([]);
    setQuoteData(updated);
    setAutosaveStatus({ status: 'saved', lastSaved: new Date(), error: null });
  };

  // Keep track of active step so navigating between tabs or refreshing returns to same step
  useEffect(() => {
    if (location.pathname.startsWith('/quote/step')) {
      const match = location.pathname.match(/\/quote\/step(\d)/);
      if (match && match[1]) {
        localStorage.setItem('interext_active_step', match[1]);
      }
    }
  }, [location.pathname]);

  // Toast Notifications disabled per user request
  const showToast = () => {};

  const loadedQueryIdRef = React.useRef(null);

  const handleLoadQuote = async (quoteId, reloadSnapshot) => {
    if (!quoteId) return false;
    if (!reloadSnapshot && quoteDataRef.current !== loadedQuote.current && quoteDataRef.current?.quote_id &&
        !quoteDataRef.current.is_locked && quoteDataRef.current.approval_status !== 'approved') {
      try {
        await persistQuote(quoteDataRef.current, { is_autosave: true });
      } catch (error) {
        window.alert(error.response?.data?.error || 'Save failed. Your current quotation is still open.');
        return false;
      }
    }
    loadedQueryIdRef.current = String(quoteId);
    try {
      const res = await axios.get(`/api/quotes/${encodeURIComponent(quoteId)}`);
      if (res.data) {
        if (loadedQueryIdRef.current !== String(quoteId)) return;
        if (reloadSnapshot && quoteDataRef.current !== reloadSnapshot) {
          window.alert('The open quotation changed while reloading. Review the current edits before trying again.');
          return false;
        }
        const loaded = loadQuoteForEditing(res.data);
        loadedQueryIdRef.current = String(loaded.quote_id || quoteId);
        quoteDataRef.current = loaded;
        loadedQuote.current = loaded;
        setPast([]);
        setFuture([]);
        setAutosaveStatus({ status: 'saved', lastSaved: null, error: null });
        setQuoteData(loaded);
        try {
          localStorage.setItem('interext_active_quote', JSON.stringify(loaded));
          localStorage.setItem('interext_active_quote_id', String(loaded.quote_id || quoteId));
        } catch (e) {}
        return true;
      }
    } catch (err) {
      console.error('Load quote error:', err);
      window.alert(err.response?.data?.error || 'Failed to load quotation details.');
      return false;
    }
  };

  const reloadAfterConflict = async () => {
    const snapshot = quoteDataRef.current;
    if (snapshot !== loadedQuote.current && !await confirm({
      title: 'Load the latest quotation?',
      message: 'This replaces your unsaved edits with the latest saved quotation.',
      confirmText: 'Reload latest quotation',
      cancelText: 'Keep my edits',
      type: 'warning'
    })) return;
    if (quoteDataRef.current === snapshot) await handleLoadQuote(snapshot.quote_id, snapshot);
  };

  // URL query parameter (?id=...) sync & fresh server loader
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const queryId = params.get('id') || params.get('quote_id');
    if (
      queryId &&
      queryId !== loadedQueryIdRef.current
    ) {
      handleLoadQuote(queryId);
    }
  }, [location.search, quoteData?.quote_id, quoteData?.id]);

  // Refresh clean editors when another tab or staff member saves a new revision.
  useEffect(() => {
    const activeId = quoteData?.quote_id;
    if (!activeId || !location.pathname.startsWith('/quote/')) return;

    let cancelled = false;
    const syncLiveQuoteStatus = async () => {
      const snapshot = quoteDataRef.current;
      if (snapshot.quote_id !== activeId || snapshot !== loadedQuote.current || latestSave.current) return;
      try {
        const { data } = await axios.get(`/api/quotes/${encodeURIComponent(activeId)}`);
        if (data?.row_revision && data.row_revision !== snapshot.row_revision && !cancelled &&
            quoteDataRef.current === snapshot && !latestSave.current) {
          applyQuoteWorkflow(data);
        }
      } catch (e) {}
    };

    const interval = setInterval(syncLiveQuoteStatus, 2000);
    const handleFocus = () => syncLiveQuoteStatus();
    window.addEventListener('focus', handleFocus);

    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, [quoteData?.quote_id, location.pathname]);

  // Keep active quote ID in URL query parameter when in estimate workflow
  useEffect(() => {
    if (location.pathname.startsWith('/quote/') && quoteData?.quote_id) {
      const params = new URLSearchParams(location.search);
      const currentParamId = params.get('id');
      if (!currentParamId) {
        params.set('id', String(quoteData.quote_id));
        loadedQueryIdRef.current = String(quoteData.quote_id);
        navigate(`${location.pathname}?${params.toString()}`, { replace: true });
      }
    }
  }, [location.pathname, quoteData?.quote_id, quoteData?.id]);

  const isUndoRedoingRef = React.useRef(false);

  const getActionDescription = (fields, prev, nextState) => {
    if (!fields || typeof fields !== 'object') return 'Modified quotation';
    if (fields.client_name !== undefined) return `Client Name: "${fields.client_name || 'Blank'}"`;
    if (fields.project_name !== undefined) return `Project Name: "${fields.project_name || 'Blank'}"`;
    if (fields.quote_id !== undefined) return `Quote ID: #${fields.quote_id}`;
    if (fields.contact_number !== undefined) return `Contact: "${fields.contact_number || 'Blank'}"`;
    if (fields.place !== undefined) return `Location: "${fields.place || 'Blank'}"`;
    if (fields.site_address !== undefined) return `Site Address: "${fields.site_address || 'Blank'}"`;
    if (fields.quote_date !== undefined) return `Quote Date: ${fields.quote_date}`;
    if (fields.designer_name !== undefined) return `Designer: ${fields.designer_name || 'None'}`;
    if (fields.estimator_name !== undefined) return `Estimator: ${fields.estimator_name || 'None'}`;
    if (fields.terms_conditions !== undefined) return 'Terms & Conditions Updated';
    if (fields.approval_status !== undefined) return `Approval Status: ${fields.approval_status}`;
    if (fields.status !== undefined) return `Workflow Status: ${fields.status}`;
    if (fields.activeOptionIndex !== undefined && fields.options === undefined) {
      return `Switched to Option ${(fields.activeOptionIndex || 0) + 1}`;
    }
    if (fields.options !== undefined) return 'Quotation Options Updated';
    if (fields.activeProductIndex !== undefined && fields.products === undefined) {
      return `Switched to Product ${(fields.activeProductIndex || 0) + 1}`;
    }
    if (fields.products !== undefined) return 'Quotation Products Updated';
    if (fields.material_items !== undefined) return 'Material Specs / Items Updated';
    if (fields.expenses !== undefined) return 'Additional Expenses Updated';
    if (fields.profit_percent !== undefined || fields.profit_amount !== undefined) return 'Profit Margin Updated';
    if (fields.design_transport_percent !== undefined || fields.service_charge_percent !== undefined) return 'Overhead Percentages Updated';
    if (fields.title !== undefined) return `Product Title: "${fields.title || 'Untitled'}"`;
    if (fields.category !== undefined) return `Product Category: ${fields.category}`;
    if (fields.specification !== undefined) return 'Product Specification Updated';
    if (fields.work_description !== undefined) return 'Work Description Updated';
    if (fields.frame_items !== undefined || fields.include_frame !== undefined) return 'Frame Structure & Specs Updated';
    if (fields.custom_amount_override !== undefined || fields.custom_rounded_total !== undefined) return 'Custom Price Override Updated';
    if (fields.images !== undefined || fields.frame_images !== undefined || fields.mockup_image !== undefined) return 'Product Images Updated';
    return 'Updated Quotation Data';
  };

  // Centralized State Update with automatic financial recalculations & history tracking
  const updateQuoteData = (fields) => {
    const current = quoteDataRef.current;
    const navigationOnly = current?.is_locked || current?.approval_status === 'approved' || isRevisionOptionReadOnly(current);
    if (navigationOnly || current?.revision_option_id) {
      let viewed;
      if (Number.isInteger(fields.activeOptionIndex) && !fields.options && current.options?.[fields.activeOptionIndex]) {
        viewed = viewQuoteOption({ ...current, optionsViewMode: fields.optionsViewMode ?? current.optionsViewMode }, fields.activeOptionIndex);
      } else if (navigationOnly && Object.keys(fields).every(key => key === 'activeProductIndex' || key === 'optionsViewMode')) {
        viewed = recalculateQuoteTotals({ ...current, ...fields });
      }
      if (viewed) {
        if (current === loadedQuote.current) loadedQuote.current = viewed;
        quoteDataRef.current = viewed;
        setQuoteData(viewed);
        return;
      }
      if (navigationOnly) return;
    }
    setQuoteData(prev => {
      if (!prev) return prev;
      if (prev.is_locked || prev.approval_status === 'approved' || isRevisionOptionReadOnly(prev)) return prev;
      if (prev.revision_option_id) {
        if (fields.options) return prev;
        fields = { ...fields };
        for (const key of ['quote_id', 'project_name', 'client_name', 'contact_number', 'place', 'site_address', 'quote_date', 'terms_conditions']) {
          delete fields[key];
        }
        if (!Object.keys(fields).length) return prev;
      }

      let updatedOptions = Array.isArray(prev.options) ? prev.options.map(o => ({ ...o })) : [];
      let activeOptIdx = typeof prev.activeOptionIndex === 'number' ? prev.activeOptionIndex : 0;
      const prevOptIdx = activeOptIdx;
      if (typeof fields.activeOptionIndex === 'number') {
        activeOptIdx = fields.activeOptionIndex;
      }
      if (fields.options) {
        updatedOptions = fields.options;
      }

      let updatedProducts;
      let activeIdx;

      const optionChanged = fields.activeOptionIndex !== undefined && (
        activeOptIdx !== prevOptIdx || updatedOptions[activeOptIdx]?.id !== prev.options?.[prevOptIdx]?.id
      );
      if (optionChanged) {
        // Save current active option state into updatedOptions first before leaving
        if (!fields.options && prevOptIdx >= 0 && updatedOptions[prevOptIdx]) {
          updatedOptions[prevOptIdx] = {
            ...updatedOptions[prevOptIdx],
            products: Array.isArray(prev.products) ? prev.products.map(p => ({ ...p })) : [],
            activeProductIndex: typeof prev.activeProductIndex === 'number' ? prev.activeProductIndex : 0,
            quotation_line_items: prev.quotation_line_items || null,
            rounded_total: prev.rounded_total,
            grand_total: prev.grand_total,
            custom_amount_override: prev.custom_amount_override,
            custom_rounded_total: prev.custom_rounded_total
          };
        }

        const targetOpt = updatedOptions[activeOptIdx] || updatedOptions[0] || {};
        updatedProducts = fields.products ?? (Array.isArray(targetOpt.products) && targetOpt.products.length > 0
          ? targetOpt.products.map(p => ({ ...p }))
          : [createDefaultProduct(1, '', prev.designer_name, prev.estimator_name)]);
        activeIdx = fields.activeProductIndex ?? targetOpt.activeProductIndex ?? 0;
        fields.quotation_line_items = targetOpt.quotation_line_items || null;
        fields.custom_amount_override = targetOpt.custom_amount_override || false;
        fields.custom_rounded_total = targetOpt.custom_rounded_total || undefined;
        fields.rounded_total = targetOpt.rounded_total || 0;
        fields.grand_total = targetOpt.grand_total || 0;
        fields.include_tax = targetOpt.include_tax ?? true;
        fields.tax_enabled = fields.include_tax;
        fields.hide_tax = !fields.include_tax;
        fields.gst_percent = targetOpt.gst_percent ?? 18;
        fields.gst_basis = targetOpt.gst_basis ?? null;
        fields.gst_amount = targetOpt.gst_amount ?? 0;
        fields._customGstAmount = targetOpt._customGstAmount ?? false;
        fields.custom_adjustments = targetOpt.custom_adjustments ?? [];
        fields.amount_in_words = targetOpt.amount_in_words ?? null;
      } else {
        updatedProducts = Array.isArray(prev.products) ? prev.products.map(p => ({ ...p })) : [];
        activeIdx = typeof prev.activeProductIndex === 'number' ? prev.activeProductIndex : 0;
        if (typeof fields.activeProductIndex === 'number') {
          activeIdx = fields.activeProductIndex;
        }

        if (fields.products) {
          updatedProducts = fields.products;
        } else if (updatedProducts.length > 0 && activeIdx >= 0 && activeIdx < updatedProducts.length) {
          // Apply active product field updates
          const activeProd = { ...updatedProducts[activeIdx] };
          let prodChanged = false;

          const prodFields = [
            'material_items', 'expenses', 'images', 'frame_items', 'include_frame', 'frame_images',
            'profit_percent', 'profit_amount', '_lastProfitEdit',
            'design_transport_percent', 'service_charge_percent',
            'design_transport_amount', 'service_charge_amount', '_lastOverheadEdit',
            'title', 'category', 'specification', 'work_description', 'custom_rounded_total',
            'frame_margin_percent', 'mockup_image',
            'designer_name', 'estimator_name',
            'quantity', 'units', 'rate', 'amount', 'rounded_total', 'show_specification'
          ];

          prodFields.forEach(f => {
            if (fields[f] !== undefined) {
              activeProd[f] = fields[f];
              prodChanged = true;
            }
          });

          if (prodChanged) {
            updatedProducts[activeIdx] = activeProd;
          }
        }
      }

      // Sync active option's products and quotation fields in updatedOptions
      if (updatedOptions.length > 0 && activeOptIdx >= 0 && activeOptIdx < updatedOptions.length) {
        const optCopy = {
          ...updatedOptions[activeOptIdx],
          products: updatedProducts,
          activeProductIndex: activeIdx
        };
        if (fields.optionTitle !== undefined) optCopy.title = fields.optionTitle;
        const syncKeys = [
          'quotation_line_items', 'custom_adjustments', 'custom_rounded_total',
          'rounded_total', 'grand_total', 'include_tax', 'tax_enabled', 'hide_tax',
          'gst_percent', 'gst_basis', 'gst_amount', '_customGstAmount', 'amount_in_words', 'grand_total_label',
          'ms_rate_mode', 'show_subtotal', 'show_specification'
        ];
        syncKeys.forEach(k => {
          if (fields[k] !== undefined) {
            optCopy[k] = fields[k];
          }
        });
        updatedOptions[activeOptIdx] = optCopy;
      }

      const merged = {
        ...prev,
        ...fields,
        options: updatedOptions,
        activeOptionIndex: activeOptIdx,
        products: updatedProducts,
        activeProductIndex: activeIdx
      };
      delete merged.optionTitle;

      const nextState = recalculateQuoteTotals(merged);
      const prevJson = JSON.stringify(prev);
      const nextJson = JSON.stringify(nextState);

      if (prevJson !== nextJson && !isUndoRedoingRef.current) {
        try {
          const snapshot = JSON.parse(prevJson);
          const desc = getActionDescription(fields, prev, nextState);
          const historyEntry = {
            snapshot,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            description: desc
          };
          setPast(p => [...p.slice(-49), historyEntry]); // Limit history to last 50 states
          setFuture([]); // New action resets redo stack
        } catch (e) {}
      }
      return nextState;
    });
  };

  const undo = () => {
    if (!past || past.length === 0) return;
    const previousItem = past[past.length - 1];
    const previousSnapshot = previousItem?.snapshot || previousItem;
    const currentData = quoteDataRef.current || quoteData;
    if (!canRestoreEditingState(currentData, previousSnapshot)) return;
    const currentSnapshot = JSON.parse(JSON.stringify(currentData));

    const currentDesc = previousItem?.description ? `Undid: ${previousItem.description}` : 'Previous State';
    const futureItem = {
      snapshot: currentSnapshot,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      description: currentDesc
    };

    isUndoRedoingRef.current = true;
    setPast(p => p.slice(0, p.length - 1));
    setFuture(f => [futureItem, ...f]);
    setQuoteData(previousSnapshot);

    setTimeout(() => {
      isUndoRedoingRef.current = false;
    }, 150);

    showToast('↶ Undone last change');
  };

  const redo = () => {
    if (!future || future.length === 0) return;
    const nextItem = future[0];
    const nextSnapshot = nextItem?.snapshot || nextItem;
    const currentData = quoteDataRef.current || quoteData;
    if (!canRestoreEditingState(currentData, nextSnapshot)) return;
    const currentSnapshot = JSON.parse(JSON.stringify(currentData));

    const pastItem = {
      snapshot: currentSnapshot,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      description: nextItem?.description ? `Redid: ${nextItem.description}` : 'Restored Action'
    };

    isUndoRedoingRef.current = true;
    setFuture(f => f.slice(1));
    setPast(p => [...p, pastItem]);
    setQuoteData(nextSnapshot);

    setTimeout(() => {
      isUndoRedoingRef.current = false;
    }, 150);

    showToast('↷ Redone change');
  };

  const jumpToHistory = (index, type) => {
    if (type === 'past') {
      if (index < 0 || index >= past.length) return;
      const targetItem = past[index];
      const targetSnapshot = targetItem?.snapshot || targetItem;
      const currentData = quoteDataRef.current || quoteData;
      if (!canRestoreEditingState(currentData, targetSnapshot)) return;
      const currentSnapshot = JSON.parse(JSON.stringify(currentData));

      const itemsToMoveToFuture = [
        ...past.slice(index + 1),
        {
          snapshot: currentSnapshot,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          description: 'Current State'
        }
      ].reverse();

      isUndoRedoingRef.current = true;
      setPast(past.slice(0, index));
      setFuture(f => [...itemsToMoveToFuture, ...f]);
      setQuoteData(targetSnapshot);
      setTimeout(() => { isUndoRedoingRef.current = false; }, 150);
    } else if (type === 'future') {
      if (index < 0 || index >= future.length) return;
      const targetItem = future[index];
      const targetSnapshot = targetItem?.snapshot || targetItem;
      const currentData = quoteDataRef.current || quoteData;
      if (!canRestoreEditingState(currentData, targetSnapshot)) return;
      const currentSnapshot = JSON.parse(JSON.stringify(currentData));

      const itemsToMoveToPast = [
        {
          snapshot: currentSnapshot,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          description: 'Current State'
        },
        ...future.slice(0, index)
      ];

      isUndoRedoingRef.current = true;
      setPast(p => [...p, ...itemsToMoveToPast]);
      setFuture(future.slice(index + 1));
      setQuoteData(targetSnapshot);
      setTimeout(() => { isUndoRedoingRef.current = false; }, 150);
    }
  };

  const clearHistory = () => {
    setPast([]);
    setFuture([]);
  };

  const [materialsUndoState, setMaterialsUndoState] = useState({
    canUndo: false,
    canRedo: false,
    undo: () => {},
    redo: () => {}
  });

  const [presetsUndoState, setPresetsUndoState] = useState({
    canUndo: false,
    canRedo: false,
    undo: () => {},
    redo: () => {}
  });

  const [dashboardUndoState, setDashboardUndoState] = useState({
    canUndo: false,
    canRedo: false,
    undo: () => {},
    redo: () => {}
  });

  const [savedQuotesUndoState, setSavedQuotesUndoState] = useState({
    canUndo: false,
    canRedo: false,
    undo: () => {},
    redo: () => {}
  });

  const isLoginPage = location.pathname === '/login';
  const isMaterialsPage = location.pathname.startsWith('/materials');
  const isPresetsPage = location.pathname.startsWith('/presets');
  const isDashboardPage = location.pathname.startsWith('/dashboard');
  const isSavedQuotesPage = location.pathname.startsWith('/saved-quotes');

  const activeCanUndo = isMaterialsPage
    ? materialsUndoState.canUndo
    : isPresetsPage
    ? presetsUndoState.canUndo
    : isDashboardPage
    ? dashboardUndoState.canUndo
    : isSavedQuotesPage
    ? savedQuotesUndoState.canUndo
    : past.length > 0;

  const activeCanRedo = isMaterialsPage
    ? materialsUndoState.canRedo
    : isPresetsPage
    ? presetsUndoState.canRedo
    : isDashboardPage
    ? dashboardUndoState.canRedo
    : isSavedQuotesPage
    ? savedQuotesUndoState.canRedo
    : future.length > 0;

  const activeUndo = isMaterialsPage
    ? materialsUndoState.undo
    : isPresetsPage
    ? presetsUndoState.undo
    : isDashboardPage
    ? dashboardUndoState.undo
    : isSavedQuotesPage
    ? savedQuotesUndoState.undo
    : undo;

  const activeRedo = isMaterialsPage
    ? materialsUndoState.redo
    : isPresetsPage
    ? presetsUndoState.redo
    : isDashboardPage
    ? dashboardUndoState.redo
    : isSavedQuotesPage
    ? savedQuotesUndoState.redo
    : redo;

  const activeUndoCount = isMaterialsPage
    ? (materialsUndoState.undoCount ?? (materialsUndoState.canUndo ? 1 : 0))
    : isPresetsPage
    ? (presetsUndoState.undoCount ?? (presetsUndoState.canUndo ? 1 : 0))
    : isDashboardPage
    ? (dashboardUndoState.undoCount ?? (dashboardUndoState.canUndo ? 1 : 0))
    : isSavedQuotesPage
    ? (savedQuotesUndoState.undoCount ?? (savedQuotesUndoState.canUndo ? 1 : 0))
    : past.length;

  const activeRedoCount = isMaterialsPage
    ? (materialsUndoState.redoCount ?? (materialsUndoState.canRedo ? 1 : 0))
    : isPresetsPage
    ? (presetsUndoState.redoCount ?? (presetsUndoState.canRedo ? 1 : 0))
    : isDashboardPage
    ? (dashboardUndoState.redoCount ?? (dashboardUndoState.canRedo ? 1 : 0))
    : isSavedQuotesPage
    ? (savedQuotesUndoState.redoCount ?? (savedQuotesUndoState.canRedo ? 1 : 0))
    : future.length;

  // Global Keyboard shortcut listener for Ctrl+Z and Ctrl+Y / Ctrl+Shift+Z
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Don't intercept if typing inside an active input field or textarea
      if (['input', 'textarea', 'select'].includes(document.activeElement?.tagName?.toLowerCase())) {
        return;
      }

      const isZ = e.key.toLowerCase() === 'z';
      const isY = e.key.toLowerCase() === 'y';
      const isCtrlOrCmd = e.ctrlKey || e.metaKey;

      if (isCtrlOrCmd && isZ && !e.shiftKey) {
        if (activeCanUndo) {
          e.preventDefault();
          activeUndo();
        }
      } else if (isCtrlOrCmd && (isY || (isZ && e.shiftKey))) {
        if (activeCanRedo) {
          e.preventDefault();
          activeRedo();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeCanUndo, activeCanRedo, activeUndo, activeRedo]);

  useEffect(() => {
    axios.get('/api/auth/session').then(({ data }) => {
      setCurrentUser(data.user);
    }).catch(error => {
      if (error.response?.status === 401) {
        setCurrentUser(null);
        localStorage.removeItem('interext_user');
      }
    });
  }, []);

  const handleLoginSuccess = (userObj) => {
    setCurrentUser(userObj);
    localStorage.setItem('interext_user', JSON.stringify(userObj));
  };

  const handleLogout = () => {
    axios.post('/api/auth/logout').catch(() => {});
    clearTimeout(autosaveTimerRef.current);
    setQuoteData(recalculateQuoteTotals(initialQuote));
    setPast([]);
    setFuture([]);
    localStorage.removeItem('interext_active_quote');
    localStorage.removeItem('interext_active_quote_id');
    setCurrentUser(null);
    localStorage.removeItem('interext_user');
    navigate('/login');
    showToast('Logged out successfully.');
  };

  const handleNewQuote = async () => {
    try {
      setSaving(true);
      const initialDesigner = currentUser && currentUser.department === 'Designers' ? currentUser.name : '';
      const initialEstimator = currentUser && (currentUser.department === 'Cost Managers' || currentUser.department === 'Admin') ? currentUser.name : '';

      const draftPayload = {
        ...initialQuote,
        designer_name: initialDesigner,
        estimator_name: initialEstimator,
        products: [createDefaultProduct(1, '', initialDesigner, initialEstimator)],
        currentUser
      };

      const [res] = await Promise.all([
        axios.post('/api/quotes/create-draft', draftPayload),
        fetchMasterMaterials()
      ]);
      if (res.data && (res.data.quote_id || res.data.id)) {
        const freshQuote = loadQuoteForEditing(res.data);
        loadedQuote.current = freshQuote;
        loadedQueryIdRef.current = String(freshQuote.quote_id);
        setQuoteData(freshQuote);
        try {
          localStorage.setItem('interext_active_quote', JSON.stringify(freshQuote));
          localStorage.setItem('interext_active_quote_id', String(freshQuote.quote_id));
        } catch (e) {}
        setPast([]);
        setFuture([]);
        setAutosaveStatus({ status: 'saved', lastSaved: new Date(), error: null });
        showToast(`Created draft #${freshQuote.quote_id}`);
        navigate(`/quote/step1?id=${freshQuote.quote_id}`);
        return freshQuote;
      }
    } catch (err) {
      console.error('Error creating atomic draft quote:', err);
      window.alert(err.response?.data?.error || 'Could not create a draft. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleLockQuote = async (quoteId, reason = 'Finalized and fixed') => {
    const targetId = quoteId || quoteData?.quote_id;
    if (!targetId) return;

    if (!canLockQuote(currentUser)) {
      alert(`Access Restricted: Only Manoj P M (System Head / Manager) can lock this quotation.`);
      return;
    }

    try {
      setSaving(true);
      const lockedByName = currentUser?.name || 'Manoj P M';
      const res = await axios.post(`/api/quotes/${targetId}/lock`, {
        locked_by: lockedByName,
        reason,
        currentUser
      });

      const updated = {
        ...(res.data || quoteData),
        is_locked: 1,
        locked_by: lockedByName,
        locked_at: new Date().toISOString(),
        lock_reason: reason
      };

      setQuoteData(prev => ({
        ...prev,
        ...updated,
        is_locked: 1,
        locked_by: lockedByName,
        locked_at: updated.locked_at,
        lock_reason: reason
      }));

      try {
        localStorage.setItem('interext_active_quote', JSON.stringify({
          ...quoteData,
          ...updated,
          is_locked: 1,
          locked_by: lockedByName
        }));
      } catch (e) {}

      alert(`Quotation #${targetId} is now LOCKED. Accidental edits are prevented.`);
    } catch (err) {
      console.error('Lock quote error:', err);
      alert('Failed to lock quotation: ' + (err.response?.data?.error || err.message));
    } finally {
      setSaving(false);
    }
  };

  const handleUnlockQuote = async (quoteId) => {
    const targetId = quoteId || quoteData?.quote_id;
    if (!targetId) return;

    if (!canUnlockQuote(currentUser, quoteData)) {
      alert(`Access Restricted: Only Manoj P M (System Head / Manager) can unlock this quotation.`);
      return;
    }

    if (!window.confirm(`Are you sure you want to unlock quotation #${targetId} to allow editing?`)) {
      return;
    }

    try {
      setSaving(true);
      const { data: unlocked } = await axios.post(`/api/quotes/${encodeURIComponent(targetId)}/unlock`, {
        unlocked_by: currentUser?.name || 'Manoj P M',
        currentUser
      });

      const active = quoteDataRef.current;
      if (String(active.quote_id) === String(targetId) || active.quote_id === unlocked.quote_id) {
        if (unlocked.row_revision) applyQuoteWorkflow(unlocked);
        else await handleLoadQuote(active.quote_id, active);
      }

      alert(`Quotation #${targetId} has been UNLOCKED. You may now edit and save.`);
    } catch (err) {
      console.error('Unlock quote error:', err);
      alert('Failed to unlock quotation: ' + (err.response?.data?.error || err.message));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveQuote = async () => {
    if (isRevisionOptionReadOnly(quoteData)) return;
    if (quoteData.is_locked) {
      alert(`Quotation #${quoteData.quote_id} is LOCKED by ${quoteData.locked_by || 'System Head'}. Unlock the quotation to make edits.`);
      return;
    }

    if (!quoteData.quote_id || (quoteData.approval_status !== 'approved' && (!quoteData.project_name || !quoteData.client_name))) {
      window.alert('Quote ID, Project Name, and Client Name are required.');
      navigate(`/quote/step1${quoteData?.quote_id ? `?id=${quoteData.quote_id}` : ''}`);
      return;
    }

    try {
      setSaving(true);
      const saved = await persistQuote(quoteData, {
        saved_to_vault: 1,
        vault_only: quoteData.approval_status === 'approved'
      });
      if (!saved.saved_to_vault) throw new Error('The server did not confirm saving to Saved Quotes.');
      window.alert(`Quotation #${saved.quote_id} saved to Saved Quotes.`);
    } catch (err) {
      window.alert(err.response?.data?.error || err.message || 'Failed to save quotation.');
    } finally {
      setSaving(false);
    }
  };

  const handleCloneQuote = async (quoteId) => {
    try {
      setSaving(true);
      const res = await axios.get(`/api/quotes/${quoteId}`);
      if (res.data) {
        const activeDesigner = currentUser && currentUser.department === 'Designers' ? currentUser.name : (res.data.designer_name || '');
        const activeEstimator = currentUser && (currentUser.department === 'Cost Managers' || currentUser.department === 'Admin') ? currentUser.name : (res.data.estimator_name || '');
        
        const draftPayload = {
          ...res.data,
          id: undefined,
          quote_id: undefined,
          quote_number: undefined,
          project_name: `${res.data.project_name || 'Estimate'} (Copy)`,
          quote_date: new Date().toISOString().split('T')[0],
          designer_name: activeDesigner,
          estimator_name: activeEstimator,
          status: 'Designer Part',
          is_locked: 0,
          locked_by: null,
          locked_at: null,
          lock_reason: null,
          currentUser
        };

        const createRes = await axios.post('/api/quotes/create-draft', draftPayload);
        if (createRes.data) {
          const cloned = recalculateQuoteTotals(createRes.data);
          setQuoteData(cloned);
          try {
            localStorage.setItem('interext_active_quote', JSON.stringify(cloned));
            localStorage.setItem('interext_active_quote_id', String(cloned.quote_id));
          } catch (e) {}
          setPast([]);
          setFuture([]);
          setAutosaveStatus({ status: 'saved', lastSaved: new Date(), error: null });
          showToast(`Cloned into new estimate #${cloned.quote_id}`);
          navigate(`/quote/step1?id=${cloned.quote_id}`);
        }
      }
    } catch (err) {
      console.error('Clone quote error:', err);
      showToast('Failed to clone quotation.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleLoadQuoteFromVault = async (quoteRecord, targetStep = null, openReview = false) => {
    if (!quoteRecord) return;
    try {
      // Fetch fresh, full quotation detail from API to ensure complete data consistency across network
      const quoteIdOrNo = quoteRecord.quote_id || quoteRecord.quote_number || quoteRecord.id;
      const { data: record } = await axios.get(`/api/quotes/${quoteIdOrNo}`);

      const dataToLoad = record.quote_data && typeof record.quote_data === 'object' && Object.keys(record.quote_data).length > 0 && Array.isArray(record.quote_data.material_items)
        ? record.quote_data
        : record;

      const recalculated = loadQuoteForEditing({
        ...dataToLoad,
        quote_id: record.quote_number || dataToLoad.quote_id || `Q-${record.id}`,
        client_name: record.client_name || dataToLoad.client_name || '',
        project_name: record.project_name || dataToLoad.project_name || '',
        place: record.place || dataToLoad.place || '',
        category: record.category || dataToLoad.category || 'Signage (BS)',
        category_ref_no: record.category_ref_no || dataToLoad.category_ref_no || ''
      });

      loadedQueryIdRef.current = String(recalculated.quote_id);

      loadedQuote.current = recalculated;
      setQuoteData(recalculated);
      try {
        localStorage.setItem('interext_active_quote', JSON.stringify(recalculated));
        localStorage.setItem('interext_active_quote_id', String(recalculated.quote_id));
      } catch (e) {}
      setPast([]);
      setFuture([]);
      showToast(`Loaded quotation #${record.quote_number || record.id}`);
      const stepToNavigate = targetStep || (recalculated.status && (recalculated.status.includes('FO') || recalculated.status.includes('Coordinator') || recalculated.status.includes('Front Office')) ? 3 : 2);
      navigate(`/quote/step${stepToNavigate}?id=${encodeURIComponent(recalculated.quote_id)}${openReview ? '&review=1' : ''}`);
    } catch (err) {
      console.error('Error in handleLoadQuoteFromVault:', err);
      window.alert(err.response?.data?.error || 'Failed to load quotation details.');
      return false;
    }
  };

  const handleDuplicateQuoteFromVault = async (quoteRecord) => {
    if (!quoteRecord) return;
    try {
      setSaving(true);
      const { data: dataToLoad } = await axios.get(`/api/quotes/${quoteRecord.quote_id || quoteRecord.id}`);
      const activeDesigner = currentUser && currentUser.department === 'Designers' ? currentUser.name : (quoteRecord.designer_name || dataToLoad.designer_name || '');
      const activeEstimator = currentUser && (currentUser.department === 'Cost Managers' || currentUser.department === 'Admin') ? currentUser.name : (quoteRecord.estimator_name || dataToLoad.estimator_name || '');
      const draftPayload = {
        ...dataToLoad,
        id: undefined,
        quote_id: undefined,
        quote_number: undefined,
        project_name: `${quoteRecord.project_name || dataToLoad.project_name || 'Estimate'} (Copy)`,
        quote_date: new Date().toISOString().split('T')[0],
        designer_name: activeDesigner,
        estimator_name: activeEstimator,
        status: 'Designer Part',
        is_locked: 0,
        locked_by: null,
        locked_at: null,
        lock_reason: null,
        currentUser
      };

      const res = await axios.post('/api/quotes/create-draft', draftPayload);
      if (res.data) {
        const duplicated = recalculateQuoteTotals(res.data);
        setQuoteData(duplicated);
        try {
          localStorage.setItem('interext_active_quote', JSON.stringify(duplicated));
          localStorage.setItem('interext_active_quote_id', String(duplicated.quote_id));
        } catch (e) {}
        setPast([]);
        setFuture([]);
        setAutosaveStatus({ status: 'saved', lastSaved: new Date(), error: null });
        showToast(`Duplicated as new estimate #${duplicated.quote_id}`);
        navigate(`/quote/step1?id=${duplicated.quote_id}`);
      }
    } catch (err) {
      console.error('Error duplicating quote from vault:', err);
    } finally {
      setSaving(false);
    }
  };

  // Determine current active step for the workflow stepper on /quote/* routes
  let currentStepNum = 1;
  if (location.pathname === '/quote/step2') currentStepNum = 2;
  if (location.pathname === '/quote/step3') currentStepNum = 3;

  const userDept = currentUser?.department || 'Designers';

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans selection:bg-amber-500 selection:text-slate-950 transition-colors duration-300">
      {/* Multi-Page Navigation Header (Hidden on Login Page) */}
      {!isLoginPage && (
        <Navbar
          currentUser={currentUser}
          onLogout={handleLogout}
          onOpenChangePassword={() => setIsChangePasswordOpen(true)}
          onOpenManageStaff={() => setIsManageStaffOpen(true)}
          theme={theme}
          toggleTheme={toggleTheme}
          currentQuoteId={quoteData.quote_id}
          isLocked={Boolean(quoteData?.is_locked)}
          status={quoteData.status}
          onNewQuote={handleNewQuote}
          canUndo={activeCanUndo}
          canRedo={activeCanRedo}
          undo={activeUndo}
          redo={activeRedo}
          undoCount={activeUndoCount}
          redoCount={activeRedoCount}
          onOpenUndoHistory={() => setIsUndoHistoryOpen(true)}
          onOpenHistory={(qid) => setHistoryModalQuoteId(qid || quoteData.quote_id)}
          onLoadQuote={handleLoadQuote}
          autosaveStatus={autosaveStatus}
        />
      )}

      {/* Change Password Modal */}
      <ChangePasswordModal
        currentUser={currentUser}
        isOpen={isChangePasswordOpen}
        onClose={() => setIsChangePasswordOpen(false)}
        showToast={showToast}
      />

      {/* Manage Staff Accounts Modal */}
      <ManageStaffModal
        currentUser={currentUser}
        isOpen={isManageStaffOpen}
        onClose={() => setIsManageStaffOpen(false)}
        showToast={showToast}
      />

      {/* Quotation Audit Trail & Activity History Modal */}
      <QuotationHistoryModal
        isOpen={Boolean(historyModalQuoteId)}
        quoteId={historyModalQuoteId}
        onClose={() => setHistoryModalQuoteId(null)}
      />

      {/* Visual Undo & Redo Action History Timeline Modal */}
      <UndoHistoryModal
        isOpen={isUndoHistoryOpen}
        onClose={() => setIsUndoHistoryOpen(false)}
        past={past}
        future={future}
        currentQuoteData={quoteData}
        onUndo={undo}
        onRedo={redo}
        onJumpToState={jumpToHistory}
        onClearHistory={clearHistory}
      />

      {/* Workflow Stepper Navigation (Only shown on estimate step pages) */}
      {!isLoginPage && location.pathname.startsWith('/quote/') && (
        <WorkflowStepper
          currentStep={currentStepNum}
          setStep={(s) => navigate(`/quote/step${s}${quoteData?.quote_id ? `?id=${quoteData.quote_id}` : ''}`)}
          currentUser={currentUser}
          quoteData={quoteData}
          autosaveStatus={autosaveStatus}
        />
      )}

      {/* Multi-Page Router Outlet Container */}
      <main className={`flex-1 w-full ${isLoginPage ? '' : 'px-3 sm:px-6 lg:px-8 pb-16'}`}>
        {currentUser && quoteData?.quote_id && location.pathname.startsWith('/quote/') && (
          <QuotationReviewPanel key={quoteData.quote_id} quoteId={quoteData.quote_id} openReview={new URLSearchParams(location.search).get('review') === '1' ? location.key : null} />
        )}
        {location.pathname.startsWith('/quote/') && autosaveStatus.conflict && (
          <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
            <span>{autosaveStatus.error || 'A newer quotation version is available.'} Review it before forwarding.</span>
            <button type="button" onClick={reloadAfterConflict} className="rounded-lg bg-amber-200 px-3 py-1.5 font-semibold text-amber-950 hover:bg-amber-300">
              Reload latest quotation
            </button>
          </div>
        )}
        <ErrorBoundary>
          <Routes>
            {/* Starting Login Route */}
            <Route
              path="/login"
              element={
                currentUser ? (
                  <Navigate to="/dashboard" replace />
                ) : (
                  <LoginPage onLoginSuccess={handleLoginSuccess} theme={theme} toggleTheme={toggleTheme} />
                )
              }
            />

            {/* Protected Routes */}
            <Route
              path="/"
              element={
                currentUser ? <Navigate to="/dashboard" replace /> : <Navigate to="/login" replace />
              }
            />

            <Route
              path="/dashboard"
              element={
                currentUser ? (
                  <DashboardPage
                    currentUser={currentUser}
                    onLoadQuote={handleLoadQuote}
                    onCloneQuote={handleCloneQuote}
                    onNewQuote={handleNewQuote}
                    onLockQuote={handleLockQuote}
                    onUnlockQuote={handleUnlockQuote}
                    onUpdateUndoState={setDashboardUndoState}
                    canUndo={activeCanUndo}
                    canRedo={activeCanRedo}
                    undo={activeUndo}
                    redo={activeRedo}
                    undoCount={activeUndoCount}
                    redoCount={activeRedoCount}
                    onOpenUndoHistory={() => setIsUndoHistoryOpen(true)}
                  />
                ) : (
                  <Navigate to="/login" replace />
                )
              }
            />

            <Route
              path="/quote/step1"
              element={
                currentUser ? (
                  <Step1Designer
                    currentUser={currentUser}
                    quoteData={quoteData}
                    updateQuoteData={updateQuoteData}
                    materialsList={materialsList}
                    onRefreshMaterials={fetchMasterMaterials}
                    persistQuote={persistQuote}
                    saveBeforeApproval={saveBeforeApproval}
                    onWorkflowUpdate={applyQuoteWorkflow}
                    onNextStep={() => navigate(`/quote/step2${quoteData?.quote_id ? `?id=${quoteData.quote_id}` : ''}`)}
                    canUndo={past.length > 0}
                    canRedo={future.length > 0}
                    undo={undo}
                    redo={redo}
                    undoCount={past.length}
                    redoCount={future.length}
                    onOpenUndoHistory={() => setIsUndoHistoryOpen(true)}
                    isLocked={Boolean(quoteData?.is_locked)}
                    onUnlockQuote={handleUnlockQuote}
                  />
                ) : (
                  <Navigate to="/login" replace />
                )
              }
            />

            {/* Step 2 Guard: Restricted for Designers */}
            <Route
              path="/quote/step2"
              element={
                !currentUser ? (
                  <Navigate to="/login" replace />
                ) : userDept === 'Designers' ? (
                  <Navigate to="/quote/step1" replace />
                ) : (
                  <Step2Manager
                    currentUser={currentUser}
                    quoteData={quoteData}
                    updateQuoteData={updateQuoteData}
                    materialsList={materialsList}
                    onRefreshMaterials={fetchMasterMaterials}
                    persistQuote={persistQuote}
                    saveBeforeApproval={saveBeforeApproval}
                    onWorkflowUpdate={applyQuoteWorkflow}
                    onNextStep={() => navigate(`/quote/step3${quoteData?.quote_id ? `?id=${quoteData.quote_id}` : ''}`)}
                    onPrevStep={() => navigate(`/quote/step1${quoteData?.quote_id ? `?id=${quoteData.quote_id}` : ''}`)}
                    canUndo={past.length > 0}
                    canRedo={future.length > 0}
                    undo={undo}
                    redo={redo}
                    undoCount={past.length}
                    redoCount={future.length}
                    onOpenUndoHistory={() => setIsUndoHistoryOpen(true)}
                    isLocked={Boolean(quoteData?.is_locked)}
                    onUnlockQuote={handleUnlockQuote}
                  />
                )
              }
            />

            {/* Step 3 Guard: Restricted for Designers only */}
            <Route
              path="/quote/step3"
              element={
                !currentUser ? (
                  <Navigate to="/login" replace />
                ) : userDept === 'Designers' ? (
                  <Navigate to="/quote/step1" replace />
                ) : (
                  <Step3QuotationView
                    currentUser={currentUser}
                    quoteData={quoteData}
                    updateQuoteData={updateQuoteData}
                    saveBeforeApproval={saveBeforeApproval}
                    onWorkflowUpdate={applyQuoteWorkflow}
                    onSaveQuote={handleSaveQuote}
                    onPrevStep={() => navigate(`/quote/step2${quoteData?.quote_id ? `?id=${quoteData.quote_id}` : ''}`)}
                    saving={saving}
                    canUndo={past.length > 0}
                    canRedo={future.length > 0}
                    undo={undo}
                    redo={redo}
                    undoCount={past.length}
                    redoCount={future.length}
                    onOpenUndoHistory={() => setIsUndoHistoryOpen(true)}
                    isLocked={Boolean(quoteData?.is_locked)}
                    onLockQuote={handleLockQuote}
                    onUnlockQuote={handleUnlockQuote}
                    onOpenHistory={(qid) => setHistoryModalQuoteId(qid || quoteData.quote_id)}
                  />
                )
              }
            />

            {/* Materials Catalog Route */}
            <Route
              path="/materials"
              element={
                !currentUser ? (
                  <Navigate to="/login" replace />
                ) : (
                  <MaterialsPage onUpdateUndoState={setMaterialsUndoState} />
                )
              }
            />
            <Route
              path="/materials/:tab"
              element={
                !currentUser ? (
                  <Navigate to="/login" replace />
                ) : (
                  <MaterialsPage onUpdateUndoState={setMaterialsUndoState} />
                )
              }
            />

            {/* Saved Quotations & Estimates Archive Route */}
            <Route
              path="/saved-quotes"
              element={
                !currentUser ? (
                  <Navigate to="/login" replace />
                ) : (
                  <SavedQuotesPage
                    currentUser={currentUser}
                    onLoadQuote={handleLoadQuoteFromVault}
                    onDuplicateQuote={handleDuplicateQuoteFromVault}
                    onNewQuote={handleNewQuote}
                    onLockQuote={handleLockQuote}
                    onUnlockQuote={handleUnlockQuote}
                    onUpdateUndoState={setSavedQuotesUndoState}
                    onOpenHistory={(qid) => setHistoryModalQuoteId(qid || quoteData.quote_id)}
                    canUndo={activeCanUndo}
                    canRedo={activeCanRedo}
                    undo={activeUndo}
                    redo={activeRedo}
                    undoCount={activeUndoCount}
                    redoCount={activeRedoCount}
                    onOpenUndoHistory={() => setIsUndoHistoryOpen(true)}
                  />
                )
              }
            />

            {/* Work Presets Master Route */}
            <Route
              path="/presets"
              element={
                !currentUser ? (
                  <Navigate to="/login" replace />
                ) : (
                  <PresetsPage
                    onUpdateUndoState={setPresetsUndoState}
                    onLoadQuote={handleLoadQuoteFromVault}
                  />
                )
              }
            />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ErrorBoundary>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <DialogProvider>
        <MainAppContent />
      </DialogProvider>
    </BrowserRouter>
  );
}
