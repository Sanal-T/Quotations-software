import React, { useState, useEffect, useMemo } from 'react';
import { ChevronDown, Layers, Plus, Search, Trash2, Edit3, Check, ArrowLeft, RefreshCw, Sparkles, FileText, Wrench, AlertCircle, Save, X, Hash, FileSpreadsheet, Download, Calculator, TrendingUp, BarChart2, ExternalLink, ArrowUpDown } from 'lucide-react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import SearchableSelect from '../components/SearchableSelect';
import PresetExcelImportModal from '../components/PresetExcelImportModal';
import { calculatePresetProductionCosts } from '../utils/presetCostUtils';
import { isAreaUnit, isDimensionApplicable, calculateQuantity, getUnitEquationText, STANDARD_UNITS, getUnitDimensionConfig, DIMENSION_UNITS, getDefaultDimUnit, convertSheetRateOnUnitChange, normalizeUnit, isWireLetterWidthItem, calculateWireMeters, getWireEquationText, isSiliconCurveLengthItem, calculateSiliconQty, getSiliconEquationText } from '../utils/unitUtils';
import { PRESET_CATEGORIES, getCategoryInfo } from '../utils/presetUtils';
import { PRODUCTION_LABOUR_PRESETS, CNC_CUTTING_THICKNESS_PRESETS, isCncCuttingCharge, matchCncPreset, STANDARD_OPERATIONAL_CHARGES, labourUnitOptions } from '../components/Step2Manager';
import { POWER_SUPPLY_OPTIONS, IMPEX_POWER_SUPPLIES, OSRAM_POWER_SUPPLIES, isPowerSupplyItem, matchPowerSupply } from '../utils/powerSupplyUtils';
import { useDialog } from '../context/DialogContext';

export default function PresetsPage({ onUpdateUndoState, onLoadQuote }) {
  const navigate = useNavigate();
  const { confirm, alert } = useDialog();
  const [presets, setPresets] = useState([]);
  const [materialsList, setMaterialsList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [navigatingQuoteId, setNavigatingQuoteId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(() => {
    return localStorage.getItem('interext_presets_category') || 'ALL';
  });

  const [past, setPast] = useState([]);
  const [future, setFuture] = useState([]);
  const [actionMsg, setActionMsg] = useState('');

  const undo = async () => {
    if (past.length === 0) return;
    const action = past[past.length - 1];
    const newPast = past.slice(0, past.length - 1);

    try {
      if (action.type === 'ADD') {
        await axios.delete(`/api/presets/${action.item.id}`);
        setActionMsg(`↩️ Reverted: Deleted preset "${action.item.title}"`);
      } else if (action.type === 'EDIT') {
        await axios.put(`/api/presets/${action.id}`, action.oldPreset);
        setActionMsg(`↩️ Reverted changes to preset "${action.oldPreset.title}"`);
      } else if (action.type === 'DELETE') {
        await axios.post('/api/presets', action.item);
        setActionMsg(`↩️ Restored preset "${action.item.title}"`);
      } else if (action.type === 'IMPORT') {
        for (const item of (action.items || [])) {
          try { await axios.delete(`/api/presets/${item.id}`); } catch (e) {}
        }
        setActionMsg(`↩️ Reverted imported presets`);
      }

      setPast(newPast);
      setFuture(prev => [action, ...prev]);
      fetchPresets();
      setTimeout(() => setActionMsg(''), 5000);
    } catch (err) {
      console.error('Presets undo error:', err);
    }
  };

  const redo = async () => {
    if (future.length === 0) return;
    const action = future[0];
    const newFuture = future.slice(1);

    try {
      if (action.type === 'ADD') {
        await axios.post('/api/presets', action.item);
        setActionMsg(`↪️ Redone: Re-added preset "${action.item.title}"`);
      } else if (action.type === 'EDIT') {
        await axios.put(`/api/presets/${action.id}`, action.newPreset);
        setActionMsg(`↪️ Redone changes to preset "${action.newPreset.title}"`);
      } else if (action.type === 'DELETE') {
        await axios.delete(`/api/presets/${action.item.id}`);
        setActionMsg(`↪️ Redone: Deleted preset "${action.item.title}"`);
      } else if (action.type === 'IMPORT') {
        for (const item of (action.items || [])) {
          try { await axios.post('/api/presets', item); } catch (e) {}
        }
        setActionMsg(`↪️ Redone imported presets`);
      }

      setFuture(newFuture);
      setPast(prev => [...prev, action]);
      fetchPresets();
      setTimeout(() => setActionMsg(''), 5000);
    } catch (err) {
      console.error('Presets redo error:', err);
    }
  };

  useEffect(() => {
    if (onUpdateUndoState) {
      onUpdateUndoState({
        canUndo: past.length > 0,
        canRedo: future.length > 0,
        undo,
        redo
      });
    }
  }, [past, future]);

  useEffect(() => {
    return () => {
      if (onUpdateUndoState) {
        onUpdateUndoState({
          canUndo: false,
          canRedo: false,
          undo: () => {},
          redo: () => {}
        });
      }
    };
  }, []);

  useEffect(() => {
    if (selectedCategory) {
      localStorage.setItem('interext_presets_category', selectedCategory);
    }
  }, [selectedCategory]);
  const [showEditorModal, setShowEditorModal] = useState(false);
  const [editingPreset, setEditingPreset] = useState(null);
  const [showExcelModal, setShowExcelModal] = useState(false);

  const fetchMaterials = async () => {
    try {
      const res = await axios.get('/api/materials');
      setMaterialsList(res.data || []);
    } catch (err) {
      console.error('Failed to load materials catalog:', err);
    }
  };

  // Form State for create/edit preset modal
  const [formData, setFormData] = useState({
    title: '',
    category: 'General',
    description: '',
    material_items: [],
    frame_items: [],
    labour_items: []
  });

  const [saving, setSaving] = useState(false);
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [showQuickAddLabour, setShowQuickAddLabour] = useState(false);
  const [error, setError] = useState('');

  // Production Cost Analytics State
  const [productionCosts, setProductionCosts] = useState({});
  const [loadingCosts, setLoadingCosts] = useState(false);
  const [showCostOption, setShowCostOption] = useState(() => {
    return localStorage.getItem('interext_show_preset_costs') !== 'false';
  });
  const [costSortOption, setCostSortOption] = useState('DEFAULT'); // 'DEFAULT', 'COST_DESC', 'COST_ASC', 'QUOTES_DESC'
  const [selectedCostModalPreset, setSelectedCostModalPreset] = useState(null);

  const fetchProductionCosts = async (currentPresets = presets) => {
    try {
      setLoadingCosts(true);
      // Attempt 1: Fetch from backend endpoint if available
      try {
        const res = await axios.get('/api/presets/production-costs');
        if (res.data && typeof res.data === 'object' && !res.data.error) {
          setProductionCosts(res.data);
          return;
        }
      } catch (e) {
        // Fallback to client calculation
      }

      // Attempt 2: Compute in client from /api/quotes
      const quotesRes = await axios.get('/api/quotes');
      const calculated = calculatePresetProductionCosts(currentPresets, quotesRes.data || []);
      setProductionCosts(calculated);
    } catch (err) {
      console.error('Failed to load preset production costs:', err);
    } finally {
      setLoadingCosts(false);
    }
  };

  const fetchPresets = async () => {
    try {
      setLoading(true);
      const res = await axios.get('/api/presets');
      const data = res.data || [];
      setPresets(data);
      fetchProductionCosts(data);
    } catch (err) {
      console.error('Failed to load presets:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPresets();
    fetchMaterials();
  }, []);

  // Standard preset categories
  const categoryOptions = useMemo(() => [
    { id: 'ALL', label: 'ALL' },
    ...PRESET_CATEGORIES
  ], []);

  // Summary statistics for production cost analytics
  const costAnalyticsSummary = useMemo(() => {
    const list = Object.values(productionCosts);
    const withHistorical = list.filter(p => p.has_historical_data);
    const totalQuotesCount = withHistorical.reduce((acc, p) => acc + (p.quote_count || 0), 0);
    const totalAvgCost = withHistorical.length > 0
      ? Math.round(withHistorical.reduce((acc, p) => acc + (p.avg_cost || 0), 0) / withHistorical.length)
      : 0;

    return {
      totalPresets: presets.length,
      withHistoricalCount: withHistorical.length,
      totalQuotesCount,
      totalAvgCost
    };
  }, [productionCosts, presets]);

  // Calculate sequential number per department / category starting from 1
  const categoryIndexMap = useMemo(() => {
    const map = new Map();
    const countByCat = {};
    const sorted = [...presets].sort((a, b) => (parseInt(a.id) || 0) - (parseInt(b.id) || 0));
    sorted.forEach(p => {
      const cat = getCategoryInfo(p.category).fullLabel;
      countByCat[cat] = (countByCat[cat] || 0) + 1;
      map.set(p.id, countByCat[cat]);
    });
    return map;
  }, [presets]);

  // Filtered & sorted presets (matches Title, Specs, or Department # or ID)
  const filteredPresets = useMemo(() => {
    let list = presets.filter(p => {
      const catInfo = getCategoryInfo(p.category);
      const matchCat = selectedCategory === 'ALL' || catInfo.fullLabel === selectedCategory || catInfo.label === selectedCategory || catInfo.code === selectedCategory;
      const q = searchQuery.trim().toLowerCase();
      const deptNum = categoryIndexMap.get(p.id);
      const matchSearch = !q ||
        String(deptNum) === q ||
        `#${deptNum}`.toLowerCase() === q ||
        String(p.id).toLowerCase() === q ||
        String(p.id).toLowerCase().includes(q) ||
        `#${p.id}`.toLowerCase().includes(q) ||
        `id: #${p.id}`.toLowerCase().includes(q) ||
        `id:#${p.id}`.toLowerCase().includes(q) ||
        `id: ${p.id}`.toLowerCase().includes(q) ||
        `id:${p.id}`.toLowerCase().includes(q) ||
        p.title.toLowerCase().includes(q) ||
        (p.description && p.description.toLowerCase().includes(q));
      return matchCat && matchSearch;
    });

    if (costSortOption === 'COST_DESC') {
      list.sort((a, b) => {
        const costA = productionCosts[a.id]?.avg_cost || 0;
        const costB = productionCosts[b.id]?.avg_cost || 0;
        return costB - costA;
      });
    } else if (costSortOption === 'COST_ASC') {
      list.sort((a, b) => {
        const costA = productionCosts[a.id]?.avg_cost || 0;
        const costB = productionCosts[b.id]?.avg_cost || 0;
        return costA - costB;
      });
    } else if (costSortOption === 'QUOTES_DESC') {
      list.sort((a, b) => {
        const countA = productionCosts[a.id]?.quote_count || 0;
        const countB = productionCosts[b.id]?.quote_count || 0;
        return countB - countA;
      });
    }

    return list;
  }, [presets, selectedCategory, searchQuery, categoryIndexMap, costSortOption, productionCosts]);

  // Seamlessly transition to Quote Step 3 without screen flickering
  const handleViewQuote = async (q) => {
    const targetQuoteId = q.quote_id || q.quote_number || q.quote_db_id;
    setNavigatingQuoteId(targetQuoteId);
    try {
      if (onLoadQuote) {
        await onLoadQuote({ id: q.quote_db_id, quote_id: q.quote_id, quote_number: q.quote_id }, 3);
      } else {
        navigate(`/quote/step3?id=${targetQuoteId}`);
      }
    } catch (e) {
      console.error('Failed to view quote:', e);
      setNavigatingQuoteId(null);
    }
  };

  // Open Create Modal
  const handleOpenCreate = () => {
    const maxId = presets.reduce((max, p) => Math.max(max, parseInt(p.id) || 0), 0);
    const nextSuggestedId = maxId + 1;
    const targetCat = selectedCategory !== 'ALL' ? selectedCategory : 'Signage (BS)';
    const catPresets = presets.filter(p => getCategoryInfo(p.category).fullLabel === targetCat);
    setEditingPreset(null);
    setFormData({
      id: nextSuggestedId,
      catNumber: catPresets.length + 1,
      title: '',
      category: targetCat,
      description: '',
      material_items: [],
      frame_items: [],
      labour_items: []
    });
    setError('');
    setShowEditorModal(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (preset) => {
    setEditingPreset(preset);
    const catLabel = getCategoryInfo(preset.category).fullLabel;
    setFormData({
      id: preset.id,
      catNumber: categoryIndexMap.get(preset.id) || preset.id,
      title: preset.title || '',
      category: catLabel,
      description: preset.description || '',
      material_items: Array.isArray(preset.material_items) ? [...preset.material_items] : [],
      frame_items: Array.isArray(preset.frame_items) ? [...preset.frame_items] : [],
      labour_items: Array.isArray(preset.labour_items) ? preset.labour_items.map(l => {
        const rateVal = l.rate !== undefined && l.rate !== '' ? l.rate : (l.cost !== undefined ? l.cost : '');
        return {
          ...l,
          size: l.size !== undefined ? l.size : '-',
          unit: l.unit || 'Job',
          rate: rateVal,
          cost: rateVal
        };
      }) : []
    });
    setError('');
    setShowEditorModal(true);
  };

  // When category changes in modal, re-calculate department sequence number starting from 1
  const handleCategoryChange = (newCat) => {
    const catPresets = presets.filter(p => getCategoryInfo(p.category).fullLabel === newCat);
    setFormData(prev => ({
      ...prev,
      category: newCat,
      catNumber: catPresets.length + 1
    }));
  };

  // Delete Preset
  const handleDeletePreset = async (id, title) => {
    const isConfirmed = await confirm({
      title: `Delete Preset "${title}"?`,
      message: `Are you sure you want to delete preset "${title}" (ID: #${id})?`,
      confirmText: 'Yes, Delete',
      cancelText: 'Cancel',
      type: 'danger',
      icon: 'trash'
    });
    if (!isConfirmed) return;
    try {
      const presetToDelete = presets.find(p => p.id === id);
      await axios.delete(`/api/presets/${id}`);
      if (presetToDelete) {
        setPast(prev => [...prev, { type: 'DELETE', item: presetToDelete }]);
        setFuture([]);
        setActionMsg(`Deleted preset "${title}"`);
        setTimeout(() => setActionMsg(''), 5000);
      }
      fetchPresets();
    } catch (err) {
      console.error('Delete error:', err);
      await alert({
        title: 'Error Deleting Preset',
        message: 'Failed to delete preset template from database.',
        type: 'danger'
      });
    }
  };

  // Save Preset Form
  const handleSavePreset = async (e) => {
    e.preventDefault();
    if (!formData.title || !formData.title.trim()) {
      setError('Preset Title is required.');
      return;
    }

    try {
      setSaving(true);
      setError('');
      const maxGlobalId = presets.reduce((max, p) => Math.max(max, parseInt(p.id) || 0), 0);
      const assignedId = editingPreset ? editingPreset.id : (formData.id && !isNaN(parseInt(formData.id)) ? parseInt(formData.id) : (maxGlobalId + 1));
      const payload = {
        ...formData,
        id: assignedId,
        labour_items: (formData.labour_items || []).map(l => {
          const rateVal = parseFloat(l.rate !== undefined && l.rate !== '' ? l.rate : l.cost) || 0;
          return {
            ...l,
            size: l.size !== undefined ? l.size : '-',
            unit: l.unit || 'Job',
            rate: rateVal,
            cost: rateVal
          };
        })
      };

      if (editingPreset) {
        await axios.put(`/api/presets/${editingPreset.id}`, payload);
        setPast(prev => [...prev, { type: 'EDIT', id: editingPreset.id, oldPreset: editingPreset, newPreset: payload }]);
        setFuture([]);
        setActionMsg(` Updated preset "${payload.title}"`);
      } else {
        const res = await axios.post('/api/presets', payload);
        const created = res.data || payload;
        setPast(prev => [...prev, { type: 'ADD', item: created }]);
        setFuture([]);
        setActionMsg(`Created preset "${payload.title}"`);
      }
      setTimeout(() => setActionMsg(''), 5000);
      setShowEditorModal(false);
      fetchPresets();
    } catch (err) {
      console.error('Save preset error:', err);
      setError(err.response?.data?.error || 'Failed to save preset.');
    } finally {
      setSaving(false);
    }
  };

  // Resequence all preset IDs (1, 2, 3...)
  const handleResequencePresets = async () => {
    const isConfirmed = await confirm({
      title: 'Renumber All Presets?',
      message: 'Renumber all presets sequentially starting from 1 (1, 2, 3...)? This will clean up all preset IDs.',
      confirmText: 'Renumber Presets',
      cancelText: 'Cancel',
      type: 'warning',
      icon: 'warning'
    });
    if (!isConfirmed) return;
    try {
      setLoading(true);
      const res = await axios.post('/api/presets/resequence');
      await alert({
        title: 'Presets Renumbered',
        message: res.data.message || 'Presets renumbered sequentially starting from 1.',
        type: 'success'
      });
      fetchPresets();
    } catch (err) {
      console.error('Resequence error:', err);
      await alert({
        title: 'Renumbering Failed',
        message: err.response?.data?.error || 'Failed to renumber presets.',
        type: 'danger'
      });
    } finally {
      setLoading(false);
    }
  };

  // Helper form updates
  const handleMaterialChange = (idx, field, val) => {
    const updated = [...formData.material_items];
    const currentItem = { ...updated[idx], [field]: val };

    if (field === 'name') {
      if (isPowerSupplyItem(val)) {
        const matched = matchPowerSupply(val, currentItem.description);
        if (matched) {
          currentItem.name = matched.name;
          currentItem.description = `${matched.wattage} - ${matched.warranty}`;
          currentItem.rate = matched.rate !== undefined ? matched.rate : currentItem.rate;
          currentItem.unit = matched.unit || 'nos';
        } else {
          const defaultPs = POWER_SUPPLY_OPTIONS[0];
          currentItem.name = defaultPs.name;
          currentItem.description = `${defaultPs.wattage} - ${defaultPs.warranty}`;
          currentItem.rate = defaultPs.rate;
          currentItem.unit = defaultPs.unit || 'nos';
        }
      } else {
        const matchedMat = materialsList.find(m => (m.name || '').trim().toLowerCase() === (val || '').trim().toLowerCase());
        if (matchedMat) {
          const selectedRate = matchedMat.default_rate !== undefined ? matchedMat.default_rate : (matchedMat.rate !== undefined ? matchedMat.rate : currentItem.rate);
          currentItem.rate = selectedRate;
          currentItem.unit = matchedMat.unit || currentItem.unit || 'Sq.Ft';
        }
      }
    }

    if (field === 'unit') {
      const prevUnit = editingPreset.material_items[index]?.unit || 'Sq.Ft';
      currentItem.rate = convertSheetRateOnUnitChange(currentItem.name, currentItem.rate, prevUnit, val, materialsList);
      currentItem.dim_unit = getDefaultDimUnit(val);
    }

    const isWire = isWireLetterWidthItem(currentItem.name);
    const isSilicon = isSiliconCurveLengthItem(currentItem.name);
    const unitHasDimensions = !isWire && !isSilicon && isDimensionApplicable(currentItem.unit);
    const rate = parseFloat(currentItem.rate) || 0;

    if (isWire) {
      currentItem.unit = 'MTR';
      currentItem.height = '';
      if (field === 'letter_width_in' || field === 'width') {
        currentItem.letter_width_in = val;
        currentItem.width = val;
        const rawVal = val === '' ? 0 : (parseFloat(val) || 0);
        currentItem.sqft = rawVal > 0 ? calculateWireMeters(rawVal) : 0;
      } else if (field === 'sqft') {
        currentItem.sqft = val === '' ? '' : (parseFloat(val) || 0);
      }
    } else if (isSilicon) {
      currentItem.unit = 'NOS';
      currentItem.height = '';
      currentItem.dim_unit = 'm';
      if (field === 'curve_length' || field === 'width') {
        currentItem.curve_length = val;
        currentItem.width = val;
        const rawVal = val === '' ? 0 : (parseFloat(val) || 0);
        currentItem.sqft = rawVal > 0 ? calculateSiliconQty(rawVal) : 0;
      } else if (field === 'sqft') {
        currentItem.sqft = val === '' ? '' : (parseFloat(val) || 0);
      }
    } else if (unitHasDimensions) {
      const w = parseFloat(currentItem.width) || 0;
      const h = parseFloat(currentItem.height) || 0;
      const dimUnit = currentItem.dim_unit || getDefaultDimUnit(currentItem.unit);
      currentItem.dim_unit = dimUnit;
      if (w > 0 || h > 0) {
        currentItem.sqft = calculateQuantity(w, h, currentItem.unit, currentItem.sqft, dimUnit);
      } else if (field === 'sqft') {
        currentItem.sqft = val === '' ? '' : (parseFloat(val) || 0);
      } else if (field === 'width' || field === 'height' || field === 'unit' || field === 'dim_unit') {
        currentItem.sqft = calculateQuantity(w, h, currentItem.unit, currentItem.sqft, dimUnit);
      } else {
        currentItem.sqft = 0;
      }
    } else {
      // Non-dimension unit (nos, PC, Kg, Ltr, etc.): Clear unnecessary W & H
      currentItem.width = '';
      currentItem.height = '';
      if (field === 'sqft') {
        currentItem.sqft = val === '' ? '' : (parseFloat(val) || 0);
      } else if (currentItem.sqft === undefined || currentItem.sqft === '' || currentItem.sqft === 0) {
        currentItem.sqft = 0;
      }
    }

    const qty = (currentItem.sqft !== '' && currentItem.sqft !== undefined && currentItem.sqft !== null) ? (parseFloat(currentItem.sqft) || 0) : 0;
    currentItem.total = Number((qty * rate).toFixed(2));

    updated[idx] = currentItem;
    setFormData(prev => ({ ...prev, material_items: updated }));
  };

  const handleAddMaterial = () => {
    setFormData(prev => ({
      ...prev,
      material_items: [
        ...prev.material_items,
        { id: Date.now(), name: '', description: '', width: '', height: '', dim_unit: 'in', sqft: 0, unit: 'SQFT', rate: '', total: 0 }
      ]
    }));
  };

  const handleCreateCustomMaterial = async (idx, nameToCreate) => {
    if (!nameToCreate || !nameToCreate.trim()) return;
    const cleanName = nameToCreate.trim();
    try {
      await axios.post('/api/materials/custom', {
        name: cleanName,
        unit: 'SQFT',
        rate: 0,
        category: 'Custom / Preset'
      });
      setMaterialsList(prev => [...prev, { name: cleanName, unit: 'SQFT', default_rate: 0, rate: 0, is_custom: true }]);
    } catch (e) {
      console.warn('Custom material save error:', e);
    }
    handleMaterialChange(idx, 'name', cleanName);
    handleMaterialChange(idx, 'unit', 'SQFT');
  };

  const handleAddPowerSupply = () => {
    setFormData(prev => ({
      ...prev,
      material_items: [
        ...prev.material_items,
        {
          id: Date.now(),
          name: 'Power Supply',
          description: '',
          width: '',
          height: '',
          dim_unit: 'in',
          sqft: 0,
          unit: 'nos',
          rate: 0,
          total: 0
        }
      ]
    }));
  };

  const handleAddLedStrip = () => {
    setFormData(prev => ({
      ...prev,
      material_items: [
        ...prev.material_items,
        {
          id: Date.now(),
          name: 'LED Strip White 14000 K - 9W',
          description: '9W 12V 14000K',
          width: '',
          height: '',
          dim_unit: 'in',
          sqft: 0,
          unit: 'MTR',
          rate: 55,
          total: 0
        }
      ]
    }));
  };

  const handleAddLedModule = () => {
    setFormData(prev => ({
      ...prev,
      material_items: [
        ...prev.material_items,
        {
          id: Date.now(),
          name: 'LED Module 1.5 W',
          description: '1.5W 12V Standard',
          width: '',
          height: '',
          dim_unit: 'in',
          sqft: 0,
          unit: 'NOS',
          rate: 11,
          total: 0
        }
      ]
    }));
  };

  const handleAddLed = handleAddLedStrip;

  const handleAddVinyl = () => {
    setFormData(prev => ({
      ...prev,
      material_items: [
        ...prev.material_items,
        {
          id: Date.now(),
          name: 'Vinyl Print',
          description: '',
          width: '',
          height: '',
          dim_unit: 'in',
          sqft: 0,
          unit: 'SQFT',
          rate: 0,
          total: 0
        }
      ]
    }));
  };

  const handleAddFlex = () => {
    setFormData(prev => ({
      ...prev,
      material_items: [
        ...prev.material_items,
        {
          id: Date.now(),
          name: 'Flex Print',
          description: '',
          width: '',
          height: '',
          dim_unit: 'in',
          sqft: 0,
          unit: 'SQFT',
          rate: 0,
          total: 0
        }
      ]
    }));
  };

  const handleAddAcp = () => {
    setFormData(prev => ({
      ...prev,
      material_items: [
        ...prev.material_items,
        {
          id: Date.now(),
          name: 'ACP',
          description: '',
          width: '',
          height: '',
          dim_unit: 'in',
          sqft: 0,
          unit: 'SQFT',
          rate: 0,
          total: 0
        }
      ]
    }));
  };

  const handleDeleteMaterial = (idx) => {
    setFormData(prev => ({
      ...prev,
      material_items: prev.material_items.filter((_, i) => i !== idx)
    }));
  };

  const handleMultipleLabourFields = (idx, fieldsObj) => {
    const updated = [...formData.labour_items];
    updated[idx] = { ...updated[idx], ...fieldsObj };
    setFormData(prev => ({ ...prev, labour_items: updated }));
  };

  const handleLabourChange = (idx, field, val) => {
    const updated = [...formData.labour_items];
    const current = { ...updated[idx], [field]: val };
    if (field === 'rate' || field === 'cost') {
      current.rate = val;
      current.cost = val;
    }
    if (field === 'name') {
      const cleanVal = (val || '').toLowerCase().trim();
      if (current.type !== 'custom') {
        const matched = PRODUCTION_LABOUR_PRESETS.find(
          p => p.label.toLowerCase() === cleanVal || p.size.toLowerCase() === cleanVal
        );
        if (matched) {
          if (!current.rate && current.rate !== 0) {
            current.rate = matched.rate;
            current.cost = matched.rate;
          }
          if (!current.size || current.size === '-') current.size = matched.size;
          if (!current.unit) current.unit = 'LS';
        }
        if (cleanVal === 'cnc cutting charge' || cleanVal === 'cnc cutting') {
          if (!current.size || current.size === '-') current.size = '3 mm';
          if (!current.rate) {
            current.rate = 15;
            current.cost = 15;
          }
          current.unit = 'Sq.Ft';
          current.type = 'cnc';
        }
        const matchedOp = STANDARD_OPERATIONAL_CHARGES.find(
          o => o.name.toLowerCase() === cleanVal || o.id === cleanVal || cleanVal.includes(o.id)
        );
        if (matchedOp) {
          if (!current.rate && current.rate !== 0) {
            current.rate = matchedOp.rate;
            current.cost = matchedOp.rate;
          }
          if (matchedOp.unit) current.unit = matchedOp.unit;
          if (matchedOp.hint) current.hint = matchedOp.hint;
          if (matchedOp.size) current.size = matchedOp.size;
        }
      }
    }
    updated[idx] = current;
    setFormData(prev => ({ ...prev, labour_items: updated }));
  };

  const handleAddDefaultLabour = () => {
    setFormData(prev => ({
      ...prev,
      labour_items: [
        ...prev.labour_items,
        { id: Date.now(), name: 'Labour Charge (Default)', size: '-', unit: 'LS', rate: 0, cost: 0, type: 'production', hint: 'Per job' }
      ]
    }));
  };

  const handleAddCncCutting = () => {
    setFormData(prev => ({
      ...prev,
      labour_items: [
        ...prev.labour_items,
        { id: Date.now(), name: 'CNC Cutting Charge', size: '3 mm', unit: 'Sq.Ft', rate: 15, cost: 15, type: 'cnc', hint: '15/sqft - 3 mm' }
      ]
    }));
  };

  const handleAddOtherCharge = () => {
    setFormData(prev => ({
      ...prev,
      labour_items: [
        ...prev.labour_items,
        { id: Date.now(), name: '', size: '-', unit: 'Job', rate: '', cost: '', type: 'custom', hint: 'Per job' }
      ]
    }));
  };

  const handleDeleteLabour = (idx) => {
    setFormData(prev => ({
      ...prev,
      labour_items: prev.labour_items.filter((_, i) => i !== idx)
    }));
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 p-4 md:p-8 space-y-6 transition-colors duration-200">
      
      {/* 1. TOP HEADER & BREADCRUMB */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate('/quote/step1')}
            className="p-2 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 rounded-xl transition text-slate-700 dark:text-slate-200"
            title="Back to Quotation Workflow"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 bg-amber-500/10 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 rounded-lg">
                <Layers className="w-5 h-5" />
              </span>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                Work & Product Presets Master
              </h1>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Manage pre-configured product specification templates and default material breakdown catalogs
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={fetchPresets}
            className="p-2.5 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading || loadingCosts ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            onClick={handleResequencePresets}
            title="Renumber all preset IDs sequentially (1, 2, 3...)"
            className="p-2.5 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <Hash className="w-4 h-4 text-amber-500" />
            <span>Renumber IDs (1, 2, 3...)</span>
          </button>

          <button
            onClick={() => setShowExcelModal(true)}
            title="Import or update presets in bulk from Excel (.xlsx / .csv)"
            className="px-3.5 py-2.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 rounded-xl text-xs font-bold flex items-center gap-2 transition shadow-sm"
          >
            <FileSpreadsheet className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>Import from Excel</span>
          </button>

          <button
            onClick={handleOpenCreate}
            className="px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl shadow-md transition flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Create New Preset</span>
          </button>
        </div>
      </div>

      {/* 2. SEARCH & CATEGORY FILTER BAR */}
      <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
        
        {/* Left Side: View Toggle, Search & Sort */}
        <div className="flex items-center gap-3 w-full md:w-auto flex-wrap">
          {/* Segmented View Mode Toggle */}
          <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700/80 shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowCostOption(false);
                localStorage.setItem('interext_show_preset_costs', 'false');
              }}
              className={`h-8 px-3 text-xs rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                !showCostOption
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold shadow-xs ring-1 ring-black/5 dark:ring-white/10'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-medium'
              }`}
            >
              <Layers className={`w-3.5 h-3.5 shrink-0 ${!showCostOption ? 'text-amber-500' : 'text-slate-400'}`} />
              <span>Standard</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowCostOption(true);
                localStorage.setItem('interext_show_preset_costs', 'true');
              }}
              className={`h-8 px-3 text-xs rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                showCostOption
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold shadow-xs ring-1 ring-black/5 dark:ring-white/10'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-medium'
              }`}
            >
              <Calculator className={`w-3.5 h-3.5 shrink-0 ${showCostOption ? 'text-amber-500' : 'text-slate-400'}`} />
              <span>Avg Cost View</span>
              {costAnalyticsSummary.withHistoricalCount > 0 && (
                <span className={`leading-none px-1.5 py-0.5 text-[10px] font-mono font-bold rounded-md border transition-colors ${
                  showCostOption
                    ? 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-600'
                    : 'bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-transparent'
                }`}>
                  {costAnalyticsSummary.withHistoricalCount}
                </span>
              )}
            </button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by ID, Title, or Specs..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          {showCostOption && (
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 hidden sm:inline">Sort:</span>
              <select
                value={costSortOption}
                onChange={(e) => setCostSortOption(e.target.value)}
                className="px-2.5 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer"
              >
                <option value="DEFAULT">Sort by ID (Default)</option>
                <option value="COST_DESC">Highest Avg Cost (₹)</option>
                <option value="COST_ASC">Lowest Avg Cost (₹)</option>
                <option value="QUOTES_DESC">Most Quotes (Usage)</option>
              </select>
            </div>
          )}
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-1.5 w-full md:w-auto overflow-x-auto">
          {categoryOptions.map((cat) => {
            const label = cat.fullLabel || cat.label;
            const targetCat = cat.id === 'ALL' ? 'ALL' : cat.fullLabel;
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(targetCat)}
                className={`px-3 py-1.5 text-xs font-bold rounded-xl transition cursor-pointer ${
                  selectedCategory === targetCat
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2b. PRODUCTION COST STATUS STRIP */}
      {showCostOption && costAnalyticsSummary.totalPresets > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs text-slate-600 dark:text-slate-300 shadow-2xs animate-fadeIn">
          <div className="flex items-center gap-3 sm:gap-4 flex-wrap">
            <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
              <span className="w-2 h-2 rounded-full bg-amber-500"></span>
              <span>Cost of Production Active</span>
            </div>
            <span className="text-slate-300 dark:text-slate-600 hidden sm:inline">•</span>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Quotations Analyzed:</span>{' '}
              <span className="font-mono font-bold text-slate-900 dark:text-white">{costAnalyticsSummary.totalQuotesCount} quotes</span>
            </div>
            <span className="text-slate-300 dark:text-slate-600 hidden sm:inline">•</span>
            <div>
              <span className="text-slate-500 dark:text-slate-400">In Production:</span>{' '}
              <span className="font-mono font-bold text-amber-600 dark:text-amber-400">{costAnalyticsSummary.withHistoricalCount} / {costAnalyticsSummary.totalPresets} presets</span>
            </div>
            <span className="text-slate-300 dark:text-slate-600 hidden sm:inline">•</span>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Catalog Mean Cost:</span>{' '}
              <span className="font-mono font-bold text-slate-900 dark:text-white">₹{costAnalyticsSummary.totalAvgCost.toLocaleString('en-IN')}</span>
            </div>
          </div>

          {costSortOption !== 'DEFAULT' && (
            <button
              onClick={() => setCostSortOption('DEFAULT')}
              className="text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
            >
              Reset Sort
            </button>
          )}
        </div>
      )}

      {/* 3. PRESETS CATALOG GRID */}
      {loading ? (
        <div className="p-12 text-center text-slate-500 dark:text-slate-400 font-semibold text-xs">
          Loading presets catalog...
        </div>
      ) : filteredPresets.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
          <p className="font-bold text-sm">No matching preset templates found.</p>
          <p className="text-xs mt-1">Try adjusting your search query or create a new preset template.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredPresets.map((preset) => {
            const costStat = productionCosts[preset.id];
            return (
              <div
                key={preset.id}
                className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 shadow-sm hover:shadow-md hover:border-amber-500/50 transition-all flex flex-col justify-between group"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 text-xs font-mono font-black bg-amber-500 text-slate-950 rounded-lg shadow-sm">
                        #{categoryIndexMap.get(preset.id) || preset.id}
                      </span>
                      <h3 className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-amber-500 transition-colors">
                        {preset.title}
                      </h3>
                    </div>
                    <span className="px-2.5 py-1 text-[10px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 rounded-lg border border-amber-500/20 shrink-0">
                      {getCategoryInfo(preset.category).fullLabel}
                    </span>
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-300 whitespace-pre-line line-clamp-2">
                    {preset.description || 'No work specification text defined.'}
                  </div>

                  {/* Production Cost Card Section */}
                  {showCostOption && (
                    <div className="pt-1">
                      {costStat && costStat.has_historical_data ? (
                        <div className="p-3 bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700/80 rounded-xl transition-all hover:border-slate-300 dark:hover:border-slate-600">
                          <div className="flex items-center justify-between gap-1 mb-1.5">
                            <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              <Calculator className="w-3.5 h-3.5 text-amber-500" />
                              Avg Cost of Production
                            </span>
                            <span className="px-2 py-0.5 text-[10px] font-bold font-mono bg-amber-500/10 text-amber-700 dark:text-amber-300 rounded-md border border-amber-500/20">
                              {costStat.quote_count} {costStat.quote_count === 1 ? 'quote' : 'quotes'}
                            </span>
                          </div>

                          <div className="flex items-baseline justify-between gap-2">
                            <div className="flex items-baseline gap-1">
                              <span className="text-xl font-black font-mono text-slate-900 dark:text-white tracking-tight">
                                ₹{costStat.avg_cost.toLocaleString('en-IN')}
                              </span>
                              <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                                / unit
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedCostModalPreset(costStat);
                              }}
                              title="View cost breakdown and quote history"
                              className="px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:text-amber-600 dark:hover:text-amber-400 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700/80 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xs transition flex items-center gap-1 cursor-pointer"
                            >
                              <span>Breakdown</span>
                              <ExternalLink className="w-3 h-3 text-slate-400" />
                            </button>
                          </div>

                          {/* Cost Breakdown Line */}
                          <div className="mt-2.5 pt-2 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 font-mono flex-wrap gap-x-2 gap-y-1">
                            <span title="Average Material Cost">
                              Materials: <b className="text-slate-800 dark:text-slate-200">₹{costStat.avg_material_cost.toLocaleString('en-IN')}</b>
                            </span>
                            <span title="Average Labour Cost">
                              Labour: <b className="text-slate-800 dark:text-slate-200">₹{costStat.avg_labour_cost.toLocaleString('en-IN')}</b>
                            </span>
                            {costStat.avg_frame_cost > 0 && (
                              <span title="Average Frame Cost">
                                Frame: <b className="text-slate-800 dark:text-slate-200">₹{costStat.avg_frame_cost.toLocaleString('en-IN')}</b>
                              </span>
                            )}
                          </div>
                        </div>
                      ) : costStat ? (
                        <div className="p-3 bg-slate-50/70 dark:bg-slate-900/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-700/80">
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                              <Calculator className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                              Avg Cost of Production
                            </span>
                            <span className="px-2 py-0.5 text-[10px] font-bold font-mono bg-slate-200/70 dark:bg-slate-800 text-slate-500 dark:text-slate-400 rounded-md">
                              0 quotes
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                            Not used in any quotations yet — average cost unavailable.
                          </p>
                        </div>
                      ) : costStat ? (
                        <div className="p-3 bg-slate-50/70 dark:bg-slate-900/50 rounded-xl border border-dashed border-slate-200 dark:border-slate-700/80 text-center space-y-0.5">
                          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            No quotations created with this preset yet
                          </div>
                          <div className="text-[10px] text-slate-400 dark:text-slate-500">
                            Average cost of production will appear once used in a quotation
                          </div>
                        </div>
                      ) : costStat && !costStat.has_historical_data ? (
                        <div className="p-3 bg-slate-50/70 dark:bg-slate-900/50 rounded-xl border border-dashed border-slate-200 dark:border-slate-700/80 flex items-center justify-center gap-2 text-center">
                          <Calculator className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                            Not used in any quotations yet — average cost unavailable
                          </span>
                        </div>
                      ) : (
                        <div className="p-2.5 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 text-[10px] text-slate-400 text-center animate-pulse">
                          Calculating cost analytics...
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-medium pt-1">
                    <span className="flex items-center gap-1">
                      <FileText className="w-3.5 h-3.5 text-amber-500" />
                      {preset.material_items?.length || 0} Material Items
                    </span>
                    <span className="flex items-center gap-1">
                      <Wrench className="w-3.5 h-3.5 text-sky-500" />
                      {preset.labour_items?.length || 0} Labour Charges
                    </span>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-700/80 flex items-center justify-between">
                  <span className="text-xs text-amber-700 dark:text-amber-300 font-mono font-bold bg-amber-500/10 px-2.5 py-1 rounded-lg border border-amber-500/20">
                    ID: #{categoryIndexMap.get(preset.id) || preset.id}
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleOpenEdit(preset)}
                    className="px-3 py-1.5 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 text-xs font-semibold rounded-xl transition flex items-center gap-1"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-amber-500" />
                    <span>Edit</span>
                  </button>

                  <button
                    onClick={() => handleDeletePreset(preset.id, preset.title)}
                    className="px-3 py-1.5 bg-slate-100 dark:bg-slate-700 hover:bg-red-500/10 text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 text-xs font-semibold rounded-xl transition flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
        </div>
      )}

      {/* 4. EDIT / CREATE PRESET MODAL */}
      {showEditorModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-fadeIn">
            
            {/* Modal Header */}
            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-xl">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white uppercase tracking-wide">
                    {editingPreset ? 'Edit Preset Template' : 'Create New Preset Template'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Configure default specifications, materials, and labour charges</p>
                </div>
              </div>

              <button
                onClick={() => setShowEditorModal(false)}
                className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSavePreset} className="p-6 flex-1 overflow-y-auto space-y-5">
              
              {error && (
                <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-600 dark:text-red-400 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* ID, Title & Category Inputs */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wide mb-1">
                    Preset #
                  </label>
                  <div className="w-full bg-amber-500/10 dark:bg-slate-900 border border-amber-400 dark:border-amber-600/70 rounded-xl px-3 py-2 text-xs font-mono font-black text-amber-800 dark:text-amber-300 text-center">
                    #{editingPreset ? (categoryIndexMap.get(editingPreset.id) || editingPreset.id) : (formData.catNumber || (presets.filter(p => getCategoryInfo(p.category).fullLabel === (formData.category || 'Signage (BS)')).length + 1))}
                  </div>
                </div>

                <div className="md:col-span-6">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide mb-1">
                    Preset Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder="e.g. 3D Acrylic LED Letters (8' x 3')"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 font-semibold"
                  />
                </div>

                <div className="md:col-span-4">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide mb-1">
                    Category / Department
                  </label>
                  <select
                    value={formData.category || 'Signage (BS)'}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 font-medium cursor-pointer"
                  >
                    {PRESET_CATEGORIES.map(c => (
                      <option key={c.id} value={c.fullLabel}>{c.fullLabel}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Specification Text Template */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide mb-1">
                  Work Specification Description Template
                </label>
                <textarea
                  rows={3}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Enter detailed work specification text..."
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 font-mono"
                />
              </div>

              {/* Materials Grid */}
              <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h4 className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1.5 whitespace-nowrap">
                    <FileText className="w-4 h-4" />
                    <span>Default Material Items ({formData.material_items.length})</span>
                  </h4>
                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setShowQuickAdd(v => !v)}
                        className="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-600 transition flex items-center gap-1.5 shadow-sm"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>Quick Add</span>
                        <ChevronDown className="w-3 h-3" />
                      </button>
                      {showQuickAdd && (
                        <div className="absolute right-0 top-full mt-1 w-44 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 py-1">
                          {[
                            ['LED Strip', handleAddLedStrip],
                            ['LED Module', handleAddLedModule],
                            ['Vinyl Print', handleAddVinyl],
                            ['Flex Print', handleAddFlex],
                            ['ACP', handleAddAcp],
                            ['Power Supply', handleAddPowerSupply]
                          ].map(([label, fn]) => (
                            <button
                              key={label}
                              type="button"
                              onClick={() => { fn(); setShowQuickAdd(false); }}
                              className="w-full text-left px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-slate-800 transition"
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleAddMaterial}
                      className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold rounded-lg transition flex items-center gap-1.5 shadow-sm"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Item</span>
                    </button>
                  </div>
                </div>

                {formData.material_items.length > 0 && (
                  <div className="grid grid-cols-12 gap-2 px-3 py-1.5 bg-slate-100 dark:bg-slate-800/80 rounded-lg text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    <div className="col-span-3">Material / Item Name</div>
                    <div className="col-span-2 text-center">W (Width/Qty/Inches)</div>
                    <div className="col-span-2 text-center">H (Height/Calc Mtr)</div>
                    <div className="col-span-2 text-center">Unit</div>
                    <div className="col-span-2 text-right">Rate (₹)</div>
                    <div className="col-span-1 text-center">Del</div>
                  </div>
                )}

                <div className="space-y-2">
                  {formData.material_items.length === 0 ? (
                    <div className="py-4 px-3 text-center text-xs text-slate-400 dark:text-slate-500 italic bg-white dark:bg-slate-800/50 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
                      No material items added. Click <span className="text-amber-500 font-bold">+ Add Item</span> or <span className="text-amber-500 font-bold">+ Power Supply</span> to add materials to this preset.
                    </div>
                  ) : (
                    formData.material_items.map((mat, idx) => {
                      const isWire = isWireLetterWidthItem(mat.name);
                      const isSilicon = isSiliconCurveLengthItem(mat.name);
                      const dimConfig = getUnitDimensionConfig(mat.unit, mat.dim_unit);
                      const isDim = !isWire && !isSilicon && isDimensionApplicable(mat.unit);
                      const isPs = isPowerSupplyItem(mat.name);
                      const matchedPs = isPs ? matchPowerSupply(mat.name, mat.description, mat.rate) : null;

                      return (
                        <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-white dark:bg-slate-800 p-2 rounded-xl border border-slate-200 dark:border-slate-700">
                          <div className="col-span-3">
                            <SearchableSelect
                              options={materialsList}
                              value={mat.name || ''}
                              onChange={(val) => handleMaterialChange(idx, 'name', val)}
                              onCreateCustomMaterial={(val) => handleCreateCustomMaterial(idx, val)}
                              placeholder="Select/Search Material..."
                            />
                            {isPs && (
                              <div className="mt-1.5 flex items-center gap-1 bg-amber-500/10 dark:bg-slate-900 p-1 rounded-lg border border-amber-500/40">
                                <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 shrink-0">Select:</span>
                                <select
                                  value={matchedPs?.id || ''}
                                  onChange={(e) => {
                                    const selId = e.target.value;
                                    const opt = POWER_SUPPLY_OPTIONS.find(o => o.id === selId);
                                    if (opt) {
                                      const updated = [...formData.material_items];
                                      const curr = { ...updated[idx] };
                                      curr.name = opt.name;
                                      curr.description = `${opt.wattage} - ${opt.warranty}`;
                                      curr.rate = opt.rate;
                                      curr.unit = opt.unit || 'nos';
                                      curr.width = '';
                                      curr.height = '';
                                      const qty = (curr.sqft !== '' && curr.sqft !== undefined && curr.sqft !== null) ? (parseFloat(curr.sqft) || 0) : 0;
                                      curr.total = Number((qty * opt.rate).toFixed(2));
                                      updated[idx] = curr;
                                      setFormData(prev => ({ ...prev, material_items: updated }));
                                    }
                                  }}
                                  className="w-full text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded px-1.5 py-0.5 text-amber-700 dark:text-amber-300 focus:outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer"
                                  title="Select Power Supply Model"
                                >
                                  <option value="">Choose option</option>
                                  <optgroup label="1: 2 Year Warranty Impex">
                                    {IMPEX_POWER_SUPPLIES.map(p => (
                                      <option key={p.id} value={p.id}>{p.name} (₹{p.rate})</option>
                                    ))}
                                  </optgroup>
                                  <optgroup label="2: 5 Year Warranty Osram">
                                    {OSRAM_POWER_SUPPLIES.map(p => (
                                      <option key={p.id} value={p.id}>{p.name} (₹{p.rate})</option>
                                    ))}
                                  </optgroup>
                                </select>
                              </div>
                            )}
                          </div>

                          <div className="col-span-2">
                            {isWire ? (
                              <div className="relative flex items-center">
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  placeholder='Value (")'
                                  title='Enter letter width in inches (")'
                                  value={mat.letter_width_in !== undefined && mat.letter_width_in !== '' ? mat.letter_width_in : (mat.width !== undefined && mat.width !== '' ? mat.width : '')}
                                  onChange={(e) => handleMaterialChange(idx, 'letter_width_in', e.target.value)}
                                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 pr-11 text-xs text-slate-900 dark:text-slate-100 text-center font-mono font-bold focus:ring-1 focus:ring-amber-500"
                                />
                                <span className="absolute right-1 text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-slate-100 dark:bg-slate-800 rounded px-1.5 py-0.5 border border-slate-200 dark:border-slate-700 pointer-events-none select-none">
                                  in (")
                                </span>
                              </div>
                            ) : isSilicon ? (
                              <div className="relative flex items-center">
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  placeholder='Curve (m)'
                                  title='Enter curve length in meters (m) - calculates Silicon & Channel Bending'
                                  value={mat.curve_length !== undefined && mat.curve_length !== '' ? mat.curve_length : (mat.width !== undefined && mat.width !== '' ? mat.width : '')}
                                  onChange={(e) => handleMaterialChange(idx, 'curve_length', e.target.value)}
                                  className="w-full bg-slate-50 dark:bg-slate-900 border border-amber-300 dark:border-amber-700/80 rounded-lg px-2 py-1 pr-11 text-xs text-slate-900 dark:text-slate-100 text-center font-mono font-bold focus:ring-1 focus:ring-amber-500"
                                />
                                <span className="absolute right-1 text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-100 dark:bg-slate-800 rounded px-1.5 py-0.5 border border-amber-200 dark:border-slate-700 pointer-events-none select-none">
                                  m
                                </span>
                              </div>
                            ) : isDim ? (
                              <div className="relative flex items-center">
                                <input
                                  type="number"
                                  step="any"
                                  placeholder={dimConfig.wPlaceholder}
                                  title={dimConfig.wTitle}
                                  value={mat.width !== undefined ? mat.width : ''}
                                  onChange={(e) => handleMaterialChange(idx, 'width', e.target.value)}
                                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 pr-11 text-xs text-slate-900 dark:text-slate-100 text-center font-mono"
                                />
                                <select
                                  data-no-enter-nav="true"
                                  tabIndex={-1}
                                  value={dimConfig.dimUnit}
                                  onChange={(e) => handleMaterialChange(idx, 'dim_unit', e.target.value)}
                                  className="absolute right-1 text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded px-1 py-0.5 cursor-pointer outline-none border border-slate-200 dark:border-slate-700 transition"
                                  title="Select dimension unit (in, ft, m, mm, cm)"
                                >
                                  {DIMENSION_UNITS.map(d => (
                                    <option key={d.id} value={d.id}>{d.label}</option>
                                  ))}
                                </select>
                              </div>
                            ) : (
                              <input
                                type="number"
                                step="any"
                                placeholder="0"
                                title="Quantity"
                                value={mat.sqft !== undefined && mat.sqft !== null && mat.sqft !== '' && mat.sqft !== 0 ? mat.sqft : ''}
                                onChange={(e) => handleMaterialChange(idx, 'sqft', e.target.value)}
                                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-900 dark:text-slate-100 text-center font-mono"
                              />
                            )}
                          </div>

                          <div className="col-span-2">
                            {isWire ? (
                              <div className="relative flex items-center" title="Calculated Wire in meters: (((value * 7.5)/12)/3.281)*1.5">
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  placeholder="0 m"
                                  title='Calculated: (((value * 7.5)/12)/3.281)*1.5'
                                  value={mat.sqft !== undefined && mat.sqft !== null && mat.sqft !== '' && mat.sqft !== 0 ? mat.sqft : ''}
                                  onChange={(e) => handleMaterialChange(idx, 'sqft', e.target.value)}
                                  className="w-full bg-amber-50/70 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-700 rounded-lg px-2 py-1 pr-8 text-xs text-amber-900 dark:text-amber-300 text-center font-mono font-extrabold focus:outline-none focus:ring-1 focus:ring-amber-500"
                                />
                                <span className="absolute right-1 text-[10px] font-extrabold text-amber-700 dark:text-amber-400 bg-amber-100/90 dark:bg-amber-900/40 rounded px-1 py-0.5 pointer-events-none select-none">
                                  m
                                </span>
                              </div>
                            ) : isSilicon ? (
                              <div className="relative flex items-center" title="Calculated Silicon: Math.ceil(curve length / 12)">
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  placeholder="0 NOS"
                                  title={getSiliconEquationText(mat.curve_length || mat.width, mat.sqft) || 'Calculated: Math.ceil(curve length / 12)'}
                                  value={mat.sqft !== undefined && mat.sqft !== null && mat.sqft !== '' && mat.sqft !== 0 ? mat.sqft : ''}
                                  onChange={(e) => handleMaterialChange(idx, 'sqft', e.target.value)}
                                  className="w-full bg-amber-50/70 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-700 rounded-lg px-2 py-1 pr-11 text-xs text-amber-900 dark:text-amber-300 text-center font-mono font-extrabold focus:outline-none focus:ring-1 focus:ring-amber-500"
                                />
                                <span className="absolute right-1 text-[10px] font-extrabold text-amber-700 dark:text-amber-400 bg-amber-100/90 dark:bg-amber-900/40 rounded px-1 py-0.5 pointer-events-none select-none">
                                  NOS
                                </span>
                              </div>
                            ) : isDim ? (
                              <div className="relative flex items-center">
                                <input
                                  type="number"
                                  step="any"
                                  placeholder={dimConfig.hPlaceholder}
                                  title={dimConfig.hTitle}
                                  value={mat.height !== undefined ? mat.height : ''}
                                  onChange={(e) => handleMaterialChange(idx, 'height', e.target.value)}
                                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 pr-11 text-xs text-slate-900 dark:text-slate-100 text-center font-mono"
                                />
                                <select
                                  data-no-enter-nav="true"
                                  tabIndex={-1}
                                  value={dimConfig.dimUnit}
                                  onChange={(e) => handleMaterialChange(idx, 'dim_unit', e.target.value)}
                                  className="absolute right-1 text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded px-1 py-0.5 cursor-pointer outline-none border border-slate-200 dark:border-slate-700 transition"
                                  title="Select dimension unit (in, ft, m, mm, cm)"
                                >
                                  {DIMENSION_UNITS.map(d => (
                                    <option key={d.id} value={d.id}>{d.label}</option>
                                  ))}
                                </select>
                              </div>
                            ) : (
                              <div className="text-center font-mono text-xs text-slate-400 py-1 bg-slate-100 dark:bg-slate-900/50 rounded-lg border border-slate-200 dark:border-slate-800" title="Not applicable for unit">
                                -
                              </div>
                            )}
                          </div>

                          <div className="col-span-2">
                            <select
                              value={normalizeUnit(mat.unit || 'SQFT')}
                              onChange={(e) => handleMaterialChange(idx, 'unit', normalizeUnit(e.target.value))}
                              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-900 dark:text-slate-100 font-semibold cursor-pointer"
                            >
                              {STANDARD_UNITS.map(u => (
                                <option key={u} value={u}>{u}</option>
                              ))}
                            </select>
                          </div>

                          <div className="col-span-2">
                            <input
                              type="number"
                              placeholder="Rate ₹"
                              value={mat.rate !== undefined ? mat.rate : ''}
                              onChange={(e) => handleMaterialChange(idx, 'rate', e.target.value)}
                              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-900 dark:text-slate-100 text-right font-mono"
                            />
                          </div>

                          <button
                            type="button"
                            onClick={() => handleDeleteMaterial(idx)}
                            className="col-span-1 p-1 text-slate-400 hover:text-red-500 flex justify-center transition"
                            title="Remove Material"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Labour / Processing Charges Grid */}
              <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-3">
                {(() => {
                  const hasDefaultLabour = (formData.labour_items || []).some(
                    l => (l.name || '').toLowerCase().includes('labour charge (default)') ||
                         (l.name || '').toLowerCase() === 'production labour'
                  );

                  return (
                    <>
                      <div className="flex items-center justify-between gap-3 pb-1">
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1.5 whitespace-nowrap">
                            <Wrench className="w-4 h-4" />
                            <span>Default Labour &amp; Processing Charges ({formData.labour_items.length})</span>
                          </h4>
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            Add the default labour charge, CNC cutting, or any operational charge.
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() => setShowQuickAddLabour(v => !v)}
                              className="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-600 transition flex items-center gap-1.5 shadow-sm"
                            >
                              <Layers className="w-3.5 h-3.5" />
                              <span>Quick Add</span>
                              <ChevronDown className="w-3 h-3" />
                            </button>
                            {showQuickAddLabour && (
                              <div className="absolute right-0 top-full mt-1 w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 py-1">
                                {[
                                  ['Labour Charge (Default)', handleAddDefaultLabour],
                                  ['CNC Cutting Charge', handleAddCncCutting]
                                ].map(([label, fn]) => (
                                  <button
                                    key={label}
                                    type="button"
                                    onClick={() => { fn(); setShowQuickAddLabour(false); }}
                                    className="w-full text-left px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-slate-800 transition"
                                  >
                                    {label}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={handleAddOtherCharge}
                            className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold rounded-lg transition flex items-center gap-1.5 shadow-sm"
                            title="Add custom charge (Bending, Painting, Transportation, etc.)"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Charge</span>
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {formData.labour_items.length === 0 ? (
                          <div className="py-4 px-3 text-center text-xs text-slate-400 dark:text-slate-500 italic bg-white dark:bg-slate-800/50 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
                            No labour charges added yet. Use <span className="font-bold text-slate-700 dark:text-slate-300">Quick Add</span> or <span className="text-amber-500 font-bold">Add Charge</span> above.
                          </div>
                        ) : (
                          <>
                            <div className="grid grid-cols-12 gap-2 px-2 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                              <div className="col-span-4">Charge / Expense Name</div>
                              <div className="col-span-3 text-center">Size / Spec</div>
                              <div className="col-span-2 text-center">Unit</div>
                              <div className="col-span-2 text-right">Rate (₹)</div>
                              <div className="col-span-1"></div>
                            </div>
                            {formData.labour_items.map((lab, idx) => {
                              const isCnc = (lab.type === 'cnc' || (lab.name && lab.name.toLowerCase().trim() === 'cnc cutting charge')) && lab.type !== 'custom';
                              const matchedCnc = isCnc ? matchCncPreset(lab.size, lab.rate) : null;

                              return (
                              <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-white dark:bg-slate-800 p-2 rounded-xl border border-slate-200 dark:border-slate-700">
                                <div className="col-span-4">
                                  <input
                                    type="text"
                                    placeholder="Expense Name (e.g. Scaffolding, Bending, Transport)"
                                    value={lab.name || ''}
                                    onChange={(e) => handleLabourChange(idx, 'name', e.target.value)}
                                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs text-slate-900 dark:text-slate-100 font-semibold outline-none focus:border-amber-500"
                                  />
                                </div>
                                <div className="col-span-3">
                                  {isCnc && !lab.is_custom_size ? (
                                    <div className="flex items-center gap-1">
                                      <select
                                        value={matchedCnc?.id || (lab.size === '-' || !lab.size ? 'none' : 'custom')}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          if (val === 'custom') {
                                            handleMultipleLabourFields(idx, { is_custom_size: true });
                                          } else if (val === 'none') {
                                            handleMultipleLabourFields(idx, { size: '-', rate: 15, cost: 15, unit: 'Sq.Ft' });
                                          } else {
                                            const p = CNC_CUTTING_THICKNESS_PRESETS.find(x => x.id === val);
                                            if (p) {
                                              handleMultipleLabourFields(idx, { size: p.size, rate: p.rate, cost: p.rate, unit: 'Sq.Ft' });
                                            }
                                          }
                                        }}
                                        className="w-full bg-slate-50 dark:bg-slate-900 border border-sky-400 dark:border-sky-600 rounded-lg px-2 py-1 text-xs text-slate-800 dark:text-slate-200 font-mono font-semibold text-center outline-none focus:border-sky-500 cursor-pointer shadow-sm"
                                        title="Select CNC cutting thickness"
                                      >
                                        <option value="none">- Select Thickness -</option>
                                        {CNC_CUTTING_THICKNESS_PRESETS.map(p => (
                                          <option key={p.id} value={p.id}>
                                            {p.size} (₹{p.rate}/sqft)
                                          </option>
                                        ))}
                                        <option value="custom">Custom...</option>
                                      </select>
                                    </div>
                                  ) : (
                                    <div className="flex items-center gap-1">
                                      <input
                                        type="text"
                                        placeholder="-"
                                        value={lab.size && lab.size !== '-' ? lab.size : ''}
                                        onChange={(e) => handleLabourChange(idx, 'size', e.target.value)}
                                        className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-800 dark:text-slate-200 font-mono text-center outline-none focus:border-amber-500 placeholder:text-slate-400/40 dark:placeholder:text-slate-500/40 placeholder:opacity-30 placeholder:font-light"
                                      />
                                      {isCnc && (
                                        <button
                                          type="button"
                                          onClick={() => handleMultipleLabourFields(idx, { is_custom_size: false })}
                                          className="p-1 text-sky-600 hover:text-sky-700 dark:text-sky-400 text-[10px] font-bold shrink-0"
                                          title="Switch back to thickness presets dropdown"
                                        >
                                          Presets
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                                <div className="col-span-2">
                                  <select
                                    value={lab.unit || (isCnc ? 'Sq.Ft' : 'Job')}
                                    onChange={(e) => handleLabourChange(idx, 'unit', e.target.value)}
                                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-1.5 py-1 text-xs font-semibold text-slate-800 dark:text-slate-200 outline-none focus:border-amber-500 cursor-pointer"
                                  >
                                    {labourUnitOptions.map(u => (
                                      <option key={u} value={u}>{u}</option>
                                    ))}
                                  </select>
                                </div>
                                <div className="col-span-2">
                                  <input
                                    type="number"
                                    step="any"
                                    min="0"
                                    placeholder="Rate ₹"
                                    value={lab.rate !== undefined && lab.rate !== '' ? lab.rate : (lab.cost !== undefined ? lab.cost : '')}
                                    onChange={(e) => handleLabourChange(idx, 'rate', e.target.value)}
                                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-900 dark:text-slate-100 text-right font-mono font-bold outline-none focus:border-amber-500"
                                  />
                                </div>
                                <div className="col-span-1 flex justify-center">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteLabour(idx)}
                                    className="p-1 text-slate-400 hover:text-red-500 flex justify-center"
                                    title="Delete Charge Row"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                            })}
                          </>
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>

              {/* Form Action Buttons */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowEditorModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-300 font-semibold text-xs rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl shadow-md transition flex items-center gap-1.5"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Saving...' : 'Save Preset Template'}</span>
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* 5. EXCEL BULK IMPORT MODAL */}
      <PresetExcelImportModal
        isOpen={showExcelModal}
        onClose={() => setShowExcelModal(false)}
        onImportSuccess={() => {
          fetchPresets();
        }}
      />

      {/* 6. COST DETAILS & QUOTATION HISTORY MODAL */}
      {selectedCostModalPreset && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-fadeIn">
            {/* Header */}
            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-xl">
                  <Calculator className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 text-xs font-mono font-black bg-amber-500 text-slate-950 rounded-lg shadow-sm">
                      #{categoryIndexMap.get(selectedCostModalPreset.preset_id) || selectedCostModalPreset.preset_id}
                    </span>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      {selectedCostModalPreset.title}
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Production Cost Analytics & Historical Quotations
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedCostModalPreset(null)}
                className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-6 overflow-y-auto">
              {/* KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-amber-500/10 dark:bg-amber-500/15 border border-amber-500/30 p-3.5 rounded-xl">
                  <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wide">Avg Production Cost</div>
                  <div className="text-xl font-black font-mono text-amber-700 dark:text-amber-400 mt-1">
                    ₹{selectedCostModalPreset.avg_cost.toLocaleString('en-IN')}
                  </div>
                  <div className="text-[10px] text-amber-700/80 dark:text-amber-300/80 mt-0.5">
                    {selectedCostModalPreset.has_historical_data ? `From ${selectedCostModalPreset.quote_count} quotes` : 'Template estimate'}
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3.5 rounded-xl">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Avg Materials</div>
                  <div className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1">
                    ₹{selectedCostModalPreset.avg_material_cost.toLocaleString('en-IN')}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Raw materials avg</div>
                </div>

                <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3.5 rounded-xl">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Avg Labour & Process</div>
                  <div className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1">
                    ₹{selectedCostModalPreset.avg_labour_cost.toLocaleString('en-IN')}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Fabrication & cutting</div>
                </div>

                <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3.5 rounded-xl">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Cost Range (Min-Max)</div>
                  <div className="text-sm font-black font-mono text-slate-900 dark:text-white mt-1.5">
                    ₹{selectedCostModalPreset.min_cost.toLocaleString('en-IN')} - ₹{selectedCostModalPreset.max_cost.toLocaleString('en-IN')}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Historical spread</div>
                </div>
              </div>

              {/* Quotations List */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <FileText className="w-4 h-4 text-amber-500" />
                    <span>Historical Quotations Using This Preset ({selectedCostModalPreset.quote_count})</span>
                  </h3>
                  {selectedCostModalPreset.quote_count > 0 && (
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Most recent estimations
                    </span>
                  )}
                </div>

                {selectedCostModalPreset.quotes_history && selectedCostModalPreset.quotes_history.length > 0 ? (
                  <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-sm">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-900/80 text-slate-500 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-700">
                        <tr>
                          <th className="p-3">Quote #</th>
                          <th className="p-3">Client</th>
                          <th className="p-3">Date</th>
                          <th className="p-3 text-right">Materials</th>
                          <th className="p-3 text-right">Labour</th>
                          <th className="p-3 text-right">Frame</th>
                          <th className="p-3 text-right">Total Unit Cost</th>
                          <th className="p-3 text-center">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60 font-mono">
                        {selectedCostModalPreset.quotes_history.map((q, idx) => (
                          <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors">
                            <td className="p-3 font-bold text-amber-600 dark:text-amber-400">
                              #{q.quote_id}
                            </td>
                            <td className="p-3 font-sans font-medium text-slate-900 dark:text-slate-200 max-w-[150px] truncate">
                              {q.client_name || 'N/A'}
                            </td>
                            <td className="p-3 text-slate-500 dark:text-slate-400">
                              {q.quote_date || '-'}
                            </td>
                            <td className="p-3 text-right text-slate-700 dark:text-slate-300">
                              ₹{q.material_cost.toLocaleString('en-IN')}
                            </td>
                            <td className="p-3 text-right text-slate-700 dark:text-slate-300">
                              ₹{q.labour_cost.toLocaleString('en-IN')}
                            </td>
                            <td className="p-3 text-right text-slate-700 dark:text-slate-300">
                              ₹{q.frame_cost.toLocaleString('en-IN')}
                            </td>
                            <td className="p-3 text-right font-bold text-slate-900 dark:text-white">
                              ₹{q.production_cost.toLocaleString('en-IN')}
                            </td>
                            <td className="p-3 text-center">
                              <button
                                disabled={navigatingQuoteId === (q.quote_id || q.quote_number || q.quote_db_id)}
                                onClick={() => handleViewQuote(q)}
                                className="px-2.5 py-1 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 font-sans font-bold text-[11px] rounded-lg transition cursor-pointer disabled:opacity-50 min-w-[80px]"
                              >
                                {navigatingQuoteId === (q.quote_id || q.quote_number || q.quote_db_id) ? (
                                  <span className="flex items-center justify-center gap-1">
                                    <RefreshCw className="w-3 h-3 animate-spin text-amber-500" />
                                    <span>Loading</span>
                                  </span>
                                ) : (
                                  <span>View Quote</span>
                                )}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-8 text-center bg-slate-50 dark:bg-slate-900 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                    <Calculator className="w-8 h-8 text-slate-400 mx-auto mb-2 opacity-50" />
                    <p className="font-bold text-sm">No historical quotations yet for this preset</p>
                    <p className="text-xs mt-1 max-w-lg mx-auto">
                      The displayed average is calculated from this template's default raw material items and labour charges (₹{selectedCostModalPreset.template_cost.toLocaleString('en-IN')}).
                      As soon as quotations are created with this preset, actual historical production costs will appear here automatically.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-3 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 flex justify-end">
              <button
                onClick={() => setSelectedCostModalPreset(null)}
                className="px-4 py-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 font-bold text-xs rounded-xl transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
