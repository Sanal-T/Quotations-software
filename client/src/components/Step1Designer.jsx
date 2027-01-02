import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { handleEnterKeyNavigation } from '../utils/keyboardNavigation';
import { 
  Layers, 
  FileText, 
  Ruler, 
  Calendar, 
  MapPin, 
  Phone, 
  User, 
  Plus, 
  Trash2, 
  Upload, 
  Image as ImageIcon, 
  Grid,
  Send,
  Sparkles,
  Search,
  ChevronDown,
  Calculator,
  MoveUp,
  MoveDown,
  Copy,
  X,
  Sun,
  Moon,
  Lock,
  Unlock,
  Zap,
  Check,
  Eye,
  Maximize2
} from 'lucide-react';
import SearchableSelect from './SearchableSelect';
import PresetSelector from './PresetSelector';
import OptionTabs from './OptionTabs';
import EstimateRevisionBar from './EstimateRevisionBar';
import ProductTabs from './ProductTabs';
import PowerSupplyCalculatorModal from './PowerSupplyCalculatorModal';
import AddCustomMaterialModal from './AddCustomMaterialModal';
import ImagePreviewModal from './ImagePreviewModal';
import { isAreaUnit, isLinearUnit, isDimensionApplicable, calculateMaterialMeasure, changeMaterialPieceCount, getMaterialPieceCount, multiplyMaterialMeasure, getMaterialPieceEquation, getUnitEquationText, normalizeUnit, getUnitDimensionConfig, DIMENSION_UNITS, getDefaultDimUnit, STANDARD_UNITS, is8x4SheetItem, convertSheetRateOnUnitChange, isWireLetterWidthItem, calculateWireMeters, getWireEquationText, isSiliconCurveLengthItem, calculateSiliconQty, getSiliconEquationText, isGumCurveLengthItem, calculateGumQty, getGumEquationText, isCurveLengthMaterialItem, parseDimensionsFromSpecs, syncMeterMeasure, usesMeterLength } from '../utils/unitUtils';
import { PRESET_CATEGORIES, isAcpWorkCategory } from '../utils/presetUtils';
import { POWER_SUPPLY_OPTIONS, IMPEX_POWER_SUPPLIES, OSRAM_POWER_SUPPLIES, isPowerSupplyItem, isLightingItem, isLedStripItem, matchPowerSupply, calculateTotalLightingLoad, recommendPowerSupplies, createPowerSupplyMaterialRow } from '../utils/powerSupplyUtils';
import { canUnlockQuote } from '../utils/authUtils';
import { isRevisionOptionReadOnly } from '../utils/optionRevision';
import { getFrameItemWeight, enrichSpecificationWithMaterials } from '../utils/productUtils';
import { orderMaterialsSsBeforeAcpTray } from '../utils/estimateBoq';
import axios from 'axios';
import { useDialog } from '../context/DialogContext';

export default function Step1Designer({
  currentUser,
  quoteData,
  updateQuoteData,
  materialsList = [],
  onRefreshMaterials,
  persistQuote,
  saveBeforeApproval,
  onWorkflowUpdate = null,
  onNextStep,
  canUndo,
  canRedo,
  undo,
  redo,
  undoCount = 0,
  redoCount = 0,
  onOpenUndoHistory = null,
  isLocked,
  onUnlockQuote
}) {
  const navigate = useNavigate();
  const { alert } = useDialog();
  const [uploadingCategory, setUploadingCategory] = useState(null);
  const [uploadError, setUploadError] = useState('');

  const containerRef = useRef(null);
  const shouldFocusNewRowRef = useRef(false);

  const products = Array.isArray(quoteData.products) && quoteData.products.length > 0
    ? quoteData.products
    : [{ id: 'prod_1', title: '', rounded_total: quoteData.rounded_total || 0 }];
  const activeIndex = typeof quoteData.activeProductIndex === 'number'
    ? Math.min(Math.max(0, quoteData.activeProductIndex), products.length - 1)
    : 0;
  const currentProduct = products[activeIndex] || products[0];

  const rawImages = currentProduct.images || {};
  const images = {
    signage: rawImages.signage || currentProduct.mockup_image || '',
    day_view: rawImages.day_view || '',
    night_view: rawImages.night_view || '',
    consumption: Array.isArray(rawImages.consumption)
      ? rawImages.consumption
      : (rawImages.consumption ? [rawImages.consumption] : [])
  };

  const currentMaterials = Array.isArray(currentProduct.material_items) ? currentProduct.material_items : [];
  const orderedMaterialEntries = useMemo(
    () => orderMaterialsSsBeforeAcpTray(currentMaterials.map((item, idx) => ({ item, idx })), entry => entry.item),
    [currentMaterials]
  );
  const currentFrameItems = Array.isArray(currentProduct.frame_items) ? currentProduct.frame_items : [];

  const [showPowerSupplyModal, setShowPowerSupplyModal] = useState(false);
  const [showAddCustomModal, setShowAddCustomModal] = useState(false);
  const [customModalInitialData, setCustomModalInitialData] = useState(null);
  const [customModalTargetRow, setCustomModalTargetRow] = useState(null);
  const [customModalTargetSection, setCustomModalTargetSection] = useState('material');

  const handleOpenAddCustomModal = (initialName = '', rowIndex = null, section = 'material') => {
    setCustomModalInitialData({ name: initialName });
    setCustomModalTargetRow(rowIndex);
    setCustomModalTargetSection(section);
    setShowAddCustomModal(true);
  };

  const handleCustomMaterialSaved = (savedMaterial) => {
    if (typeof onRefreshMaterials === 'function') {
      onRefreshMaterials();
    }

    if (savedMaterial.target_section === 'structure') {
      // Structure material handling if needed
    } else {
      if (customModalTargetRow !== null && currentMaterials[customModalTargetRow]) {
        const updatedItems = [...currentMaterials];
        const curr = { ...updatedItems[customModalTargetRow] };
        curr.name = savedMaterial.name;
        curr.unit = savedMaterial.unit || curr.unit || 'SQFT';
        curr.rate = savedMaterial.rate !== undefined ? savedMaterial.rate : (savedMaterial.default_rate || curr.rate || 0);
        if (savedMaterial.description) curr.description = savedMaterial.description;
        
        const qty = (curr.sqft !== '' && curr.sqft !== undefined && curr.sqft !== null) ? (parseFloat(curr.sqft) || 0) : 0;
        const r = parseFloat(curr.rate) || 0;
        curr.total = Number((qty * r).toFixed(2));
        updatedItems[customModalTargetRow] = curr;
        updateQuoteData({ material_items: updatedItems });
      } else {
        const newItem = {
          id: Date.now(),
          name: savedMaterial.name,
          description: savedMaterial.description || '',
          width: '',
          height: '',
          dim_unit: 'in',
          sqft: 0,
          unit: savedMaterial.unit || 'SQFT',
          rate: savedMaterial.rate !== undefined ? savedMaterial.rate : (savedMaterial.default_rate || 0),
          total: 0
        };
        updateQuoteData({ material_items: [...currentMaterials, newItem] });
        scrollToRowElement('tbody tr[data-material-row="true"]', true);
      }
    }
  };

  // Electrical Load & Power Supply Decision Engine (Watts * Meter * 2 -> Next 100W)
  const lightingLoad = useMemo(() => {
    return calculateTotalLightingLoad(currentMaterials);
  }, [currentMaterials]);

  const psRecommendations = useMemo(() => {
    return recommendPowerSupplies(lightingLoad.targetWatts, 'LED Power Supply');
  }, [lightingLoad.targetWatts]);

  const handleApplyPowerSupplies = (newRows = []) => {
    if (!newRows || newRows.length === 0) return;

    // Remove any existing default/placeholder or uncalculated power supplies
    const cleanList = currentMaterials.filter(item => !isPowerSupplyItem(item.name));

    // Find index of the last lighting / LED strip item
    let lastLightingIndex = -1;
    for (let i = cleanList.length - 1; i >= 0; i--) {
      if (isLightingItem(cleanList[i])) {
        lastLightingIndex = i;
        break;
      }
    }

    let updatedList = [];
    if (lastLightingIndex !== -1) {
      // Insert right below the last lighting item
      updatedList = [
        ...cleanList.slice(0, lastLightingIndex + 1),
        ...newRows,
        ...cleanList.slice(lastLightingIndex + 1)
      ];
    } else {
      updatedList = [...cleanList, ...newRows];
    }

    updateQuoteData({ material_items: updatedList });
    scrollToRowElement('tbody tr[data-material-row="true"]', false);
  };

  // Dynamic Custom Dropdowns & Variant Configurations (Power Supply, LED Modules, Vinyl Print, Flex Print, etc.)
  const [customDropdownConfigs, setCustomDropdownConfigs] = useState([]);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const quickMenuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (quickMenuRef.current && !quickMenuRef.current.contains(event.target)) {
        setQuickAddOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    axios.get('/api/custom-dropdowns')
      .then(res => setCustomDropdownConfigs(res.data || []))
      .catch(err => console.error('Error fetching custom dropdown configs in Step1:', err));
  }, [materialsList]);

  const matchCustomDropdown = (itemOrName, section = 'all') => {
    if (!itemOrName || !customDropdownConfigs || customDropdownConfigs.length === 0) return null;
    const materialName = typeof itemOrName === 'string' ? itemOrName : (itemOrName.name || '');
    const cleanName = materialName.toLowerCase().trim();
    const dropdownId = typeof itemOrName === 'object' ? itemOrName.custom_dropdown_id : null;
    const dropdownName = typeof itemOrName === 'object' ? itemOrName.custom_dropdown_name : null;

    if (!cleanName && !dropdownId && !dropdownName) return null;

    // Filter candidate configs by target_section FIRST
    const validConfigs = customDropdownConfigs.filter(config => {
      if (!config.target_section || config.target_section === 'all' || section === 'all') return true;
      return config.target_section === section;
    });

    if (dropdownId) {
      const found = validConfigs.find(c => String(c.id) === String(dropdownId));
      if (found) {
        if (!cleanName) return found;
        const belongs = Array.isArray(found.options) && found.options.some(opt => {
          const optName = (opt.name || '').toLowerCase().trim();
          return optName && (cleanName === optName || optName.includes(cleanName) || cleanName.includes(optName));
        });
        if (belongs) return found;
      }
    }
    if (dropdownName) {
      const found = validConfigs.find(c => (c.name || '').toLowerCase() === dropdownName.toLowerCase());
      if (found) {
        if (!cleanName) return found;
        const belongs = Array.isArray(found.options) && found.options.some(opt => {
          const optName = (opt.name || '').toLowerCase().trim();
          return optName && (cleanName === optName || optName.includes(cleanName) || cleanName.includes(optName));
        });
        if (belongs) return found;
      }
    }

    if (!cleanName) return null;

    for (const config of validConfigs) {

      const hasMatchingOption = Array.isArray(config.options) && config.options.some(opt => {
        const optName = (opt.name || '').toLowerCase().trim();
        return optName && (cleanName === optName || (cleanName.length >= 6 && optName.length >= 6 && (cleanName.startsWith(optName) || optName.startsWith(cleanName))));
      });
      if (hasMatchingOption) {
        return config;
      }

      const keywords = (config.trigger_keywords || config.name || '')
        .toLowerCase()
        .split(/[,;]+/)
        .map(k => k.trim())
        .filter(Boolean);

      const matchedKeyword = keywords.some(k => {
        if (!k) return false;
        if (['led', 'strip', 'sheet', 'pipe', 'supply', 'print', 'film'].includes(k)) return false;
        if (k.length <= 3) {
          const reg = new RegExp(`(^|[^a-zA-Z0-9])${k}([^a-zA-Z0-9]|$)`, 'i');
          return reg.test(cleanName);
        }
        return cleanName.includes(k);
      });
      if (matchedKeyword) {
        return config;
      }
    }
    return null;
  };

  const getDropdownColorClass = (color = 'indigo') => {
    switch (color) {
      case 'amber':
        return {
          box: 'bg-amber-500/10 dark:bg-slate-950/80 border-amber-500/40',
          label: 'text-amber-600 dark:text-amber-400',
          select: 'text-amber-700 dark:text-amber-300 focus:ring-amber-500'
        };
      case 'cyan':
        return {
          box: 'bg-cyan-500/10 dark:bg-slate-950/80 border-cyan-500/40',
          label: 'text-cyan-600 dark:text-cyan-400',
          select: 'text-cyan-700 dark:text-cyan-300 focus:ring-cyan-500'
        };
      case 'emerald':
        return {
          box: 'bg-amber-500/10 dark:bg-slate-950/80 border-amber-500/40',
          label: 'text-amber-600 dark:text-amber-400',
          select: 'text-amber-700 dark:text-amber-300 focus:ring-amber-500'
        };
      case 'purple':
        return {
          box: 'bg-purple-500/10 dark:bg-slate-950/80 border-purple-500/40',
          label: 'text-purple-600 dark:text-purple-400',
          select: 'text-purple-700 dark:text-purple-300 focus:ring-purple-500'
        };
      case 'violet':
        return {
          box: 'bg-violet-500/10 dark:bg-slate-950/80 border-violet-500/40',
          label: 'text-violet-600 dark:text-violet-400',
          select: 'text-violet-700 dark:text-violet-300 focus:ring-violet-500'
        };
      case 'blue':
        return {
          box: 'bg-amber-500/10 dark:bg-slate-950/80 border-amber-500/40',
          label: 'text-amber-600 dark:text-amber-400',
          select: 'text-amber-700 dark:text-amber-300 focus:ring-amber-500'
        };
      case 'rose':
        return {
          box: 'bg-rose-500/10 dark:bg-slate-950/80 border-rose-500/40',
          label: 'text-rose-600 dark:text-rose-400',
          select: 'text-rose-700 dark:text-rose-300 focus:ring-rose-500'
        };
      default:
        return {
          box: 'bg-amber-500/10 dark:bg-slate-950/80 border-amber-500/40',
          label: 'text-amber-600 dark:text-amber-400',
          select: 'text-amber-700 dark:text-amber-300 focus:ring-amber-500'
        };
    }
  };

  const renderCustomDropdownPicker = (matchedDropdown, item, itemIdx) => {
    if (!matchedDropdown) return null;
    const colorStyles = getDropdownColorClass(matchedDropdown.badge_color || 'indigo');
    const optionsList = Array.isArray(matchedDropdown.options) ? matchedDropdown.options : [];
    if (optionsList.length === 0) return null;

    const handleSelectOption = (opt) => {
      if (!opt) return;
      const updatedItems = [...currentMaterials];
      const curr = { ...updatedItems[itemIdx] };
      curr.name = opt.name;
      curr.custom_dropdown_id = matchedDropdown.id;
      curr.custom_dropdown_name = matchedDropdown.name;
      if (opt.specs || opt.description) {
        curr.description = opt.specs || opt.description;
      }
      curr.custom_dropdown_option_name = opt.name;
      if (opt.specs || opt.description) {
        curr.description = opt.specs || opt.description;
      }
      if (opt.unit) {
        curr.unit = opt.unit;
      }
      curr.rate = opt.rate ?? opt.default_rate ?? curr.rate;
      Object.assign(curr, syncMeterMeasure(curr, 'name', updatedItems[itemIdx]));
      const qty = (curr.sqft !== '' && curr.sqft !== undefined && curr.sqft !== null) ? (parseFloat(curr.sqft) || 0) : 0;
      const r = (curr.rate !== '' && curr.rate !== undefined && curr.rate !== null) ? (parseFloat(curr.rate) || 0) : 0;
      curr.total = Number((qty * r).toFixed(2));
      updatedItems[itemIdx] = curr;
      updateQuoteData({ material_items: updatedItems });
    };

    const handleClearOption = () => {
      const baseName = matchedDropdown.name || item.name || '';
      const updatedItems = [...currentMaterials];
      const curr = { ...updatedItems[itemIdx] };
      curr.name = baseName;
      curr.custom_dropdown_option_name = '';
      curr.description = '';
      curr.rate = 0;
      curr.total = 0;
      Object.assign(curr, syncMeterMeasure(curr, 'name', updatedItems[itemIdx]));
      updatedItems[itemIdx] = curr;
      updateQuoteData({ material_items: updatedItems });
    };

    const cleanItemName = (item.name || '').trim().toLowerCase();
    const cleanItemDesc = (item.description || '').trim().toLowerCase();

    // Check if the current item name is just the generic category/parent name
    const isGenericPlaceholder = () => {
      if (!cleanItemName) return true;
      // If no option was explicitly chosen and rate is 0/empty/not set, always treat as placeholder
      if (!item.custom_dropdown_option_name && (!item.rate || parseFloat(item.rate) === 0)) {
        return true;
      }
      const ddName = (matchedDropdown.name || '').toLowerCase().trim();
      if (cleanItemName === ddName) return true;

      const triggers = (matchedDropdown.trigger_keywords || '')
        .toLowerCase()
        .split(/[,;]+/)
        .map(t => t.trim())
        .filter(Boolean);
      if (triggers.includes(cleanItemName)) return true;

      const genericList = [
        'squire pipe', 'square pipe', 'ms pipe', 'ms flat', 'ms channel', 'ms channel / joist',
        'ms angle', 'acp', 'acp sheet', 'vinyl', 'vinyl print', 'flex', 'flex print',
        'aluminium section', 'aluminum section', 'aluminium angle', 'aluminum angle',
        'led strip', 'led module', 'power supply', 'multiwood'
      ];
      return genericList.includes(cleanItemName);
    };

    let matchedOpt = null;

    // 1. Explicitly recorded option from previous selection
    if (item.custom_dropdown_option_name) {
      matchedOpt = optionsList.find(o => o.name && o.name.trim().toLowerCase() === item.custom_dropdown_option_name.trim().toLowerCase());
    }

    // 2. Only match by name or spec if NOT a generic category placeholder!
    if (!matchedOpt && !isGenericPlaceholder()) {
      // Exact name match
      matchedOpt = optionsList.find(o => o.name && o.name.trim().toLowerCase() === cleanItemName);

      // Match if item.name is longer and contains the option name exactly
      if (!matchedOpt && cleanItemName) {
        matchedOpt = optionsList.find(o => {
          const oName = (o.name || '').trim().toLowerCase();
          return oName && oName.length >= 4 && cleanItemName.includes(oName);
        });
      }

      // Match by unique non-generic description/specs
      if (!matchedOpt && cleanItemDesc) {
        const genericSpecs = ['mtr', 'sqft', 'sq.ft', 'sqft.', 'nos', 'pcs', 'kg', 'ls', 'ft', 'rft', 'pc', 'pkt', 'roll', 'set', 'box', '-', ''];
        if (!genericSpecs.includes(cleanItemDesc)) {
          matchedOpt = optionsList.find(o => {
            const oSpec = (o.specs || '').trim().toLowerCase();
            return oSpec && oSpec === cleanItemDesc;
          });
        }
      }
    }

    const groupedOptions = {};
    const ungroupedOptions = [];
    optionsList.forEach(o => {
      const grp = (o.group || o.tier1 || '').trim();
      if (grp && grp !== 'Standard Options' && grp !== 'Custom Preset') {
        if (!groupedOptions[grp]) groupedOptions[grp] = [];
        groupedOptions[grp].push(o);
      } else {
        ungroupedOptions.push(o);
      }
    });

    const getOptName = (p) => p.name || (p.tier1 ? `${p.tier1} ${p.tier2 || ''}`.trim() : (p.specs || 'Option'));

    return (
      <div className={`mt-1 flex items-center gap-1 ${colorStyles.box} p-1 rounded-lg border`}>
        <span className={`text-[10px] font-bold ${colorStyles.label} shrink-0`}>
          {matchedDropdown.label || 'Select:'}
        </span>
        <select
          value={matchedOpt ? getOptName(matchedOpt) : ''}
          onChange={(e) => {
            const selName = e.target.value;
            if (!selName) {
              handleClearOption();
              return;
            }
            const opt = optionsList.find(o => getOptName(o) === selName || o.name === selName);
            if (opt) handleSelectOption(opt);
          }}
          className={`w-full text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-1.5 py-0.5 ${colorStyles.select} focus:outline-none focus:ring-1 cursor-pointer`}
          title={`Select ${matchedDropdown.name} Option`}
        >
          <option value="">Choose option</option>
          {ungroupedOptions.map((p, pIdx) => {
            const optVal = getOptName(p);
            const cleanSpecs = (p.specs || p.tier2 || '').trim();
            const cleanName = optVal.toLowerCase();
            const cleanSpecAlpha = cleanSpecs.toLowerCase().replace(/[^a-z0-9]/g, '');
            const isRedundant = cleanSpecAlpha && cleanName.replace(/[^a-z0-9]/g, '').includes(cleanSpecAlpha);
            return (
              <option key={`ungrouped-${pIdx}`} value={optVal}>
                {optVal} {cleanSpecs && !isRedundant ? `(${cleanSpecs})` : ''} {p.rate > 0 ? `(₹${p.rate})` : ''}
              </option>
            );
          })}
          {Object.entries(groupedOptions).map(([grpName, groupOpts]) => (
            <optgroup key={grpName} label={grpName}>
              {groupOpts.map((p, pIdx) => {
                const optVal = getOptName(p);
                const cleanSpecs = (p.specs || p.tier2 || '').trim();
                const cleanName = optVal.toLowerCase();
                const cleanSpecAlpha = cleanSpecs.toLowerCase().replace(/[^a-z0-9]/g, '');
                const isRedundant = cleanSpecAlpha && cleanName.replace(/[^a-z0-9]/g, '').includes(cleanSpecAlpha);
                return (
                  <option key={`grp-${pIdx}`} value={optVal}>
                    {optVal} {cleanSpecs && !isRedundant ? `(${cleanSpecs})` : ''} {p.rate > 0 ? `(₹${p.rate})` : ''}
                  </option>
                );
              })}
            </optgroup>
          ))}
        </select>
      </div>
    );
  };

  // Update top-level metadata fields
  const handleMetaChange = (field, value) => {
    updateQuoteData({ [field]: value });
  };

  // Forward Quote from Designer to Cost Manager
  const handleForwardToCostManager = async () => {
    let currentId = quoteData.quote_id;

    // Auto-fetch next Quote ID if blank
    if (!currentId) {
      try {
        const nextRes = await axios.get('/api/quotes/next-id');
        if (nextRes.data && nextRes.data.nextQuoteId) {
          currentId = nextRes.data.nextQuoteId;
        }
      } catch (e) {
        console.error('Error auto-generating quote ID:', e);
      }
    }

    const clientName = quoteData.client_name || 'Client Unspecified';
    const projectName = quoteData.project_name || 'Signage Project';

    try {
      const updatedQuote = {
        quote_id: currentId || `QT-${Date.now()}`,
        client_name: clientName,
        project_name: projectName,
        status: 'Estimator Part'
      };
      await persistQuote(quoteData, updatedQuote);
      if (currentUser?.department === 'Designers') {
        await alert({
          title: 'Quotation Forwarded',
          message: `Quote #${updatedQuote.quote_id} has been successfully forwarded to Cost Manager!`,
          type: 'success'
        });
        navigate('/dashboard');
      } else if (onNextStep) {
        onNextStep();
      } else {
        navigate(`/quote/step2?id=${updatedQuote.quote_id}`);
      }
    } catch (err) {
      console.error('Forward quote error:', err);
      const errMsg = err.response?.data?.error || err.message || 'Failed to forward quote to Cost Manager.';
      await alert({
        title: 'Forwarding Error',
        message: errMsg,
        type: 'danger'
      });
    }
  };

  // Dynamic list of standard unit options generated from master catalog & standard defaults
  const standardUnits = useMemo(() => {
    const catalogUnits = (materialsList || []).map(m => normalizeUnit(m.unit)).filter(Boolean);
    return Array.from(new Set([...STANDARD_UNITS, ...catalogUnits]));
  }, [materialsList]);

  // Dynamic list of all material options for Main Material Grid (Master Materials + All Material/All Custom Dropdowns & Variants)
  const allMaterialOptions = useMemo(() => {
    const list = [];
    const seen = new Set();

    const add = (opt) => {
      if (!opt || !opt.name) return;
      const key = `${(opt.name || '').toLowerCase().trim()}::${(opt.unit || '').toLowerCase().trim()}`;
      if (!seen.has(key)) {
        seen.add(key);
        list.push(opt);
      }
    };

    // 1. Custom Dropdown groups and options applicable to material (target_section === 'material' || 'all')
    (customDropdownConfigs || []).forEach(config => {
      const isMaterialTarget = !config.target_section || config.target_section === 'all' || config.target_section === 'material';
      if (!isMaterialTarget) return;

      const firstOpt = Array.isArray(config.options) && config.options.length > 0 ? config.options[0] : null;

      add({
        id: `mat_custom_grp_${config.id}`,
        name: config.name,
        item: config.name,
        category: `Custom Dropdown: ${config.name}`,
        unit: firstOpt?.unit || 'NOS',
        default_rate: firstOpt?.rate || firstOpt?.default_rate || 0,
        rate: firstOpt?.rate || firstOpt?.default_rate || 0,
        is_custom_dropdown_group: true,
        custom_dropdown_id: config.id,
        custom_dropdown_name: config.name,
        options: config.options
      });

      (config.options || []).forEach((opt, optIdx) => {
        add({
          id: `mat_custom_opt_${config.id}_${optIdx}`,
          name: opt.name,
          item: opt.name,
          category: config.name,
          unit: opt.unit || 'NOS',
          default_rate: opt.rate !== undefined ? opt.rate : (opt.default_rate || 0),
          rate: opt.rate !== undefined ? opt.rate : (opt.default_rate || 0),
          specs: opt.specs,
          is_custom_dropdown_option: true,
          custom_dropdown_id: config.id,
          custom_dropdown_name: config.name
        });
      });
    });

    // 2. Master Materials from catalog
    (materialsList || []).forEach(m => {
      add(m);
    });

    return list;
  }, [customDropdownConfigs, materialsList]);

  // Main Material Grid updates
  const handleGridChange = (index, field, value) => {
    if (field === 'name' && currentMaterials[index].name?.trim().toLowerCase() === value.trim().toLowerCase()) return;
    const updatedItems = [...currentMaterials];
    const currentItem = { ...updatedItems[index], [field]: value };

    // Material dropdown selection auto-populates unit, rate, and standard width & height specs
    if (field === 'name') {
      const matchedOpt = allMaterialOptions.find(o => (o.name || '').trim().toLowerCase() === (value || '').trim().toLowerCase());
      if (matchedOpt && matchedOpt.is_custom_dropdown_option) {
        currentItem.name = matchedOpt.name;
        currentItem.custom_dropdown_id = matchedOpt.custom_dropdown_id;
        currentItem.custom_dropdown_name = matchedOpt.custom_dropdown_name;
        if (matchedOpt.specs) currentItem.description = matchedOpt.specs;
        if (matchedOpt.unit) currentItem.unit = matchedOpt.unit;
        currentItem.rate = matchedOpt.default_rate ?? matchedOpt.rate ?? currentItem.rate;
      } else if (matchedOpt && matchedOpt.is_custom_dropdown_group) {
        currentItem.name = matchedOpt.name;
        currentItem.custom_dropdown_id = matchedOpt.custom_dropdown_id;
        currentItem.custom_dropdown_name = matchedOpt.custom_dropdown_name;
        const first = Array.isArray(matchedOpt.options) && matchedOpt.options.length > 0 ? matchedOpt.options[0] : null;
        if (first) {
          if (first.specs) currentItem.description = first.specs;
          if (first.unit) currentItem.unit = first.unit;
          currentItem.rate = first.rate ?? first.default_rate ?? currentItem.rate;
        }
      } else if (isPowerSupplyItem(value)) {
        const matchedPs = matchPowerSupply(value, currentItem.description);
        if (matchedPs) {
          currentItem.name = matchedPs.name;
          currentItem.description = `${matchedPs.wattage} - ${matchedPs.warranty}`;
          currentItem.rate = matchedPs.rate !== undefined ? matchedPs.rate : currentItem.rate;
          currentItem.unit = matchedPs.unit || 'nos';
        } else {
          currentItem.name = value || 'Power Supply';
          currentItem.description = '';
          currentItem.rate = 0;
          currentItem.unit = 'nos';
          currentItem.custom_dropdown_option_name = '';
        }
      } else {
        const matchedMat = materialsList.find(m => (m.name || '').trim().toLowerCase() === (value || '').trim().toLowerCase());
        if (matchedMat) {
          const selectedRate = matchedMat.default_rate !== undefined ? matchedMat.default_rate : (matchedMat.rate !== undefined ? matchedMat.rate : currentItem.rate);
          const masterUnit = matchedMat.unit || 'NOS';
          const targetUnit = currentItem.unit || masterUnit;

          // If current row is already set to an Area unit (e.g. SQFT) and the 8x4 sheet item has a full-sheet master rate in NOS, convert to SQFT rate immediately
          if (is8x4SheetItem(value) && isAreaUnit(targetUnit) && !isAreaUnit(masterUnit)) {
            currentItem.rate = Number((selectedRate / 32).toFixed(2));
            currentItem.unit = targetUnit;
          } else {
            currentItem.rate = selectedRate;
            currentItem.unit = masterUnit;
          }

          // Auto-extract width & height from material title e.g. "8 X 4", "144" x 48"", "10x4", "8x4"
          const dimMatch = value.match(/(\d+(?:\.\d+)?)\s*(?:"|'|ft|in)?\s*[\*xX]\s*(\d+(?:\.\d+)?)/);
          if (dimMatch) {
            const parsedW = parseFloat(dimMatch[1]);
            const parsedH = parseFloat(dimMatch[2]);
            if (!isNaN(parsedW) && !isNaN(parsedH) && parsedW > 0 && parsedH > 0) {
              currentItem.width = parsedW;
              currentItem.height = parsedH;
              if (!currentItem.description || currentItem.description.trim() === '') {
                currentItem.description = `${parsedW}' x ${parsedH}'`;
              }
            }
          } else if (is8x4SheetItem(value)) {
            if (!currentItem.description || currentItem.description.trim() === '') {
              currentItem.description = "8' x 4'";
            }
          } else if (isSiliconCurveLengthItem(value) || isGumCurveLengthItem(value)) {
            currentItem.unit = 'NOS';
            currentItem.dim_unit = 'm';
            currentItem.height = '';
            // Auto-inherit curve length from any already-filled curve length item in the product
            const existingCurve = updatedItems.find((it, i) => i !== index && (isSiliconCurveLengthItem(it.name) || isGumCurveLengthItem(it.name)) && (it.curve_length || it.width));
            if (existingCurve && (existingCurve.curve_length || existingCurve.width)) {
              const cVal = existingCurve.curve_length || existingCurve.width;
              const rawCVal = parseFloat(cVal) || 0;
              currentItem.width = cVal;
              currentItem.curve_length = cVal;
              if (isSiliconCurveLengthItem(value)) {
                currentItem.sqft = rawCVal > 0 ? multiplyMaterialMeasure(calculateSiliconQty(rawCVal), getMaterialPieceCount(currentItem)) : '';
              } else {
                currentItem.sqft = rawCVal > 0 ? multiplyMaterialMeasure(calculateGumQty(rawCVal), getMaterialPieceCount(currentItem)) : '';
              }
            }
          }
        }
      }
    }

    if (field === 'unit') {
      const prevUnit = updatedItems[index]?.unit || 'SQFT';
      currentItem.rate = convertSheetRateOnUnitChange(currentItem.name, currentItem.rate, prevUnit, value, materialsList);
      currentItem.dim_unit = getDefaultDimUnit(value);
    }

    if (field === 'description' && !isWireLetterWidthItem(currentItem.name) && !isSiliconCurveLengthItem(currentItem.name) && !isGumCurveLengthItem(currentItem.name) && isDimensionApplicable(currentItem.unit)) {
      const parsed = parseDimensionsFromSpecs(value);
      if (parsed) {
        currentItem.width = parsed.width;
        currentItem.height = parsed.height;
        if (parsed.dimUnit) {
          currentItem.dim_unit = parsed.dimUnit;
        }
      }
    }

    // Auto-calculate Quantity and Total Amount based on standard equations
    const isWire = isWireLetterWidthItem(currentItem.name);
    const isSilicon = isSiliconCurveLengthItem(currentItem.name);
    const isGum = isGumCurveLengthItem(currentItem.name);
    const isCurve = isSilicon || isGum;
    const applicable = !isWire && !isCurve && isDimensionApplicable(currentItem.unit);
    const rate = parseFloat(currentItem.rate) || 0;

    let updatedExpenses = quoteData.expenses;
    let expensesChanged = false;

    if (field === 'piece_count') {
      Object.assign(currentItem, changeMaterialPieceCount(updatedItems[index], value));
      if (value === '') currentItem.piece_count = '';
    } else if (isWire) {
      currentItem.unit = 'MTR';
      currentItem.height = '';
      if (field === 'width' || field === 'letter_width_in') {
        currentItem.width = value;
        currentItem.letter_width_in = value;
        const rawVal = value === '' ? 0 : (parseFloat(value) || 0);
        currentItem.sqft = rawVal > 0 ? multiplyMaterialMeasure(calculateWireMeters(rawVal), getMaterialPieceCount(currentItem)) : 0;
      } else if (field === 'sqft') {
        currentItem.sqft = value === '' ? '' : (parseFloat(value) || 0);
      }
    } else if (isCurve) {
      currentItem.unit = 'NOS';
      currentItem.height = '';
      currentItem.dim_unit = 'm';
      if (field === 'width' || field === 'curve_length') {
        const rawVal = value === '' ? 0 : (parseFloat(value) || 0);
        const cleanVal = value === '' ? '' : value;

        // Synchronize curve length across ALL curve length items (Silicon & Gum) in the product
        updatedItems.forEach((it) => {
          const itSilicon = isSiliconCurveLengthItem(it.name);
          const itGum = isGumCurveLengthItem(it.name);
          if (itSilicon || itGum) {
            it.width = cleanVal;
            it.curve_length = cleanVal;
            it.unit = 'NOS';
            it.dim_unit = 'm';
            it.height = '';
            if (itSilicon) {
              it.sqft = rawVal > 0 ? multiplyMaterialMeasure(calculateSiliconQty(rawVal), getMaterialPieceCount(it)) : '';
            } else if (itGum) {
              it.sqft = rawVal > 0 ? multiplyMaterialMeasure(calculateGumQty(rawVal), getMaterialPieceCount(it)) : '';
            }
            const itRate = parseFloat(it.rate) || 0;
            const itQty = (it.sqft !== '' && it.sqft !== undefined && it.sqft !== null) ? (parseFloat(it.sqft) || 0) : 0;
            it.total = Number((itQty * itRate).toFixed(2));
          }
        });

        // Also ensure currentItem reflects updated fields
        currentItem.width = cleanVal;
        currentItem.curve_length = cleanVal;
        currentItem.unit = 'NOS';
        currentItem.dim_unit = 'm';
        currentItem.height = '';
        if (isSilicon) {
          currentItem.sqft = rawVal > 0 ? multiplyMaterialMeasure(calculateSiliconQty(rawVal), getMaterialPieceCount(currentItem)) : '';
        } else if (isGum) {
          currentItem.sqft = rawVal > 0 ? multiplyMaterialMeasure(calculateGumQty(rawVal), getMaterialPieceCount(currentItem)) : '';
        }

        // Auto-calculate channel bending charge in expenses
        if (updatedExpenses) {
          if (Array.isArray(updatedExpenses)) {
            updatedExpenses = updatedExpenses.map(exp => {
              const k = (exp.key || exp.name || '').toLowerCase();
              if (k.includes('channel_bending') || k.includes('channel bending')) {
                const expRate = parseFloat(exp.rate) || 10;
                expensesChanged = true;
                return { ...exp, qty: rawVal, amount: Number((rawVal * expRate).toFixed(2)) };
              }
              return exp;
            });
          } else if (typeof updatedExpenses === 'object') {
            const expObj = updatedExpenses.channel_bending_charge || updatedExpenses.channel_bending;
            if (expObj) {
              const expRate = parseFloat(expObj.rate) || 10;
              updatedExpenses = {
                ...updatedExpenses,
                channel_bending_charge: {
                  ...expObj,
                  name: expObj.name || 'Channel Bending Charge',
                  unit: expObj.unit || 'Mtr',
                  qty: rawVal,
                  rate: expRate,
                  amount: Number((rawVal * expRate).toFixed(2))
                }
              };
              expensesChanged = true;
            }
          }
        }
      } else if (field === 'sqft') {
        currentItem.sqft = value === '' ? '' : (parseFloat(value) || 0);
      }
    } else if (applicable) {
      const w = parseFloat(currentItem.width) || 0;
      const h = parseFloat(currentItem.height) || 0;
      const dimUnit = currentItem.dim_unit || getDefaultDimUnit(currentItem.unit);
      currentItem.dim_unit = dimUnit;
      if (field === 'sqft') {
        currentItem.sqft = value === '' ? '' : (parseFloat(value) || 0);
      } else if (w > 0 && h > 0) {
        currentItem.sqft = calculateMaterialMeasure(currentItem);
      } else if (field === 'width' || field === 'height' || field === 'unit' || field === 'dim_unit') {
        currentItem.sqft = calculateMaterialMeasure(currentItem);
      }
    } else {
      // Non-dimensional unit (nos, Roll, pkt, LS, Kg, Ltr, PC): Clear width & height
      currentItem.width = '';
      currentItem.height = '';
      if (field === 'sqft') {
        currentItem.sqft = value === '' ? '' : (parseFloat(value) || 0);
      } else if (currentItem.sqft === undefined || currentItem.sqft === '' || currentItem.sqft === 0) {
        currentItem.sqft = 0;
      }
    }

    Object.assign(currentItem, syncMeterMeasure(currentItem, field, updatedItems[index]));
    const qtyOrSqft = (currentItem.sqft !== '' && currentItem.sqft !== undefined && currentItem.sqft !== null) ? (parseFloat(currentItem.sqft) || 0) : 0;
    currentItem.total = Number((qtyOrSqft * rate).toFixed(2));
    updatedItems[index] = currentItem;

    const quotePayload = { material_items: field === 'name' ? orderMaterialsSsBeforeAcpTray(updatedItems) : updatedItems };
    if (expensesChanged) {
      quotePayload.expenses = updatedExpenses;
    }
    updateQuoteData(quotePayload);
  };

  const scrollToRowElement = (selectorOrIndex, andFocus = false) => {
    requestAnimationFrame(() => {
      setTimeout(() => {
        let targetEl = null;
        if (typeof selectorOrIndex === 'string') {
          const matching = document.querySelectorAll(selectorOrIndex);
          if (matching && matching.length > 0) {
            targetEl = matching[matching.length - 1];
          }
        } else if (typeof selectorOrIndex === 'number') {
          const matching = document.querySelectorAll('tbody tr[data-material-row="true"]');
          if (matching && matching[selectorOrIndex]) {
            targetEl = matching[selectorOrIndex];
          }
        }
        if (targetEl) {
          const rect = targetEl.getBoundingClientRect();
          const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
          const isComfortable = rect.top >= 130 && rect.bottom <= (viewportHeight - 140);
          if (!isComfortable) {
            const targetTop = Math.max(160, Math.min(viewportHeight * 0.55, viewportHeight - 200));
            const scrollOffset = rect.top - targetTop;
            window.scrollBy({
              top: scrollOffset,
              behavior: 'smooth'
            });
          }
          if (andFocus) {
            const trigger = targetEl.querySelector('button[data-enter-nav="true"]') || targetEl.querySelector('input, select');
            trigger?.focus({ preventScroll: true });
          }
        }
      }, 60);
    });
  };

  // Add row to Main Material Grid
  const handleAddRow = () => {
    const newItem = {
      id: Date.now(),
      name: '',
      description: '',
      width: '',
      height: '',
      dim_unit: 'in',
      sqft: 0,
      unit: 'SQFT',
      rate: 0,
      total: 0
    };
    updateQuoteData({ material_items: [...currentMaterials, newItem] });
    scrollToRowElement('tbody tr[data-material-row="true"]', true);
  };

  const handleAddPowerSupplyRow = () => {
    if (lightingLoad.hasLighting && lightingLoad.targetWatts > 0) {
      const recs = recommendPowerSupplies(lightingLoad.targetWatts, 'LED Power Supply');
      if (recs.length > 0) {
        const newRows = recs.map(p => createPowerSupplyMaterialRow(p, p.count || 1));
        handleApplyPowerSupplies(newRows);
        return;
      }
    }
    const matchedConfig = (customDropdownConfigs || []).find(c => {
      const kw = (c.trigger_keywords || c.name || '').toLowerCase();
      return kw.includes('power supply') || kw.includes('smps') || kw.includes('driver');
    });
    const newItem = {
      id: Date.now(),
      name: 'Power Supply',
      description: '',
      width: '',
      height: '',
      dim_unit: 'in',
      sqft: 1,
      unit: 'nos',
      rate: 0,
      total: 0,
      custom_dropdown_id: matchedConfig?.id || null,
      custom_dropdown_name: matchedConfig?.name || null,
      custom_dropdown_option_name: ''
    };
    handleApplyPowerSupplies([newItem]);
  };

  const handleAddLedStripRow = () => {
    const matchedConfig = (customDropdownConfigs || []).find(c => {
      const kw = (c.trigger_keywords || c.name || '').toLowerCase();
      return kw.includes('strip') || kw.includes('led strip');
    });

    const newItem = {
      id: Date.now(),
      name: 'LED Strip',
      description: '',
      width: '',
      height: '',
      dim_unit: 'in',
      sqft: 0,
      unit: 'MTR',
      rate: 0,
      total: 0,
      custom_dropdown_id: matchedConfig?.id || null,
      custom_dropdown_name: matchedConfig?.name || null
    };
    updateQuoteData({ material_items: [...currentMaterials, newItem] });
    scrollToRowElement('tbody tr[data-material-row="true"]', false);
  };

  const handleAddLedModuleRow = () => {
    const matchedConfig = (customDropdownConfigs || []).find(c => {
      const kw = (c.trigger_keywords || c.name || '').toLowerCase();
      return kw.includes('module') || kw.includes('led module');
    });

    const newItem = {
      id: Date.now(),
      name: 'LED Module',
      description: '',
      width: '',
      height: '',
      dim_unit: 'in',
      sqft: 0,
      unit: 'NOS',
      rate: 0,
      total: 0,
      custom_dropdown_id: matchedConfig?.id || null,
      custom_dropdown_name: matchedConfig?.name || null
    };
    updateQuoteData({ material_items: [...currentMaterials, newItem] });
    scrollToRowElement('tbody tr[data-material-row="true"]', false);
  };

  const handleAddLedRow = handleAddLedStripRow;

  const handleAddVinylRow = () => {
    const matchedConfig = (customDropdownConfigs || []).find(c => {
      const kw = (c.trigger_keywords || c.name || '').toLowerCase();
      return kw.includes('vinyl') || kw.includes('print') || kw.includes('radium') || kw.includes('film');
    });

    const newItem = {
      id: Date.now(),
      name: 'Vinyl Print',
      description: '',
      width: '',
      height: '',
      dim_unit: 'in',
      sqft: 0,
      unit: 'SQFT',
      rate: 0,
      total: 0,
      custom_dropdown_id: matchedConfig?.id || null,
      custom_dropdown_name: matchedConfig?.name || null
    };
    updateQuoteData({ material_items: [...currentMaterials, newItem] });
    scrollToRowElement('tbody tr[data-material-row="true"]', false);
  };

  const handleAddFlexRow = () => {
    const matchedConfig = (customDropdownConfigs || []).find(c => {
      const kw = (c.trigger_keywords || c.name || '').toLowerCase();
      return kw.includes('flex') || kw.includes('hoarding') || kw.includes('star');
    });

    const newItem = {
      id: Date.now(),
      name: 'Flex Print',
      description: '',
      width: '',
      height: '',
      dim_unit: 'in',
      sqft: 0,
      unit: 'SQFT',
      rate: 0,
      total: 0,
      custom_dropdown_id: matchedConfig?.id || null,
      custom_dropdown_name: matchedConfig?.name || null
    };
    updateQuoteData({ material_items: [...currentMaterials, newItem] });
    scrollToRowElement('tbody tr[data-material-row="true"]', false);
  };

  const handleAddAcpRow = () => {
    const matchedConfig = (customDropdownConfigs || []).find(c => {
      const kw = (c.trigger_keywords || c.name || '').toLowerCase();
      return kw.includes('acp') || kw.includes('archer') || kw.includes('eurobond') || kw.includes('alstone');
    });

    const newItem = {
      id: Date.now(),
      name: 'ACP',
      description: '',
      width: '',
      height: '',
      dim_unit: 'in',
      sqft: 0,
      unit: 'SQFT',
      rate: 0,
      total: 0,
      custom_dropdown_id: matchedConfig?.id || null,
      custom_dropdown_name: matchedConfig?.name || null
    };
    updateQuoteData({ material_items: [...currentMaterials, newItem] });
    scrollToRowElement('tbody tr[data-material-row="true"]', false);
  };

  const handleAddMultiwoodRow = () => {
    const matchedConfig = (customDropdownConfigs || []).find(c => {
      const kw = (c.trigger_keywords || c.name || '').toLowerCase();
      return kw.includes('multiwood') || kw.includes('bestwood') || kw.includes('thomson');
    });

    const newItem = {
      id: Date.now(),
      name: 'Multiwood',
      description: '',
      width: '',
      height: '',
      dim_unit: 'in',
      sqft: 0,
      unit: 'NOS',
      rate: 0,
      total: 0,
      custom_dropdown_id: matchedConfig?.id || null,
      custom_dropdown_name: matchedConfig?.name || null
    };
    updateQuoteData({ material_items: [...currentMaterials, newItem] });
    scrollToRowElement('tbody tr[data-material-row="true"]', false);
  };

  const handleAddAluminiumRow = () => {
    const matchedConfig = (customDropdownConfigs || []).find(c => {
      const kw = (c.trigger_keywords || c.name || '').toLowerCase();
      return kw.includes('aluminium section') || kw.includes('aluminum section') || kw.includes('alu section');
    });

    const newItem = {
      id: Date.now(),
      name: 'Aluminium Section',
      description: '',
      width: '',
      height: '',
      dim_unit: 'in',
      sqft: 0,
      unit: 'NOS',
      rate: 0,
      total: 0,
      custom_dropdown_id: matchedConfig?.id || null,
      custom_dropdown_name: matchedConfig?.name || null
    };
    updateQuoteData({ material_items: [...currentMaterials, newItem] });
    scrollToRowElement('tbody tr[data-material-row="true"]', false);
  };

  const handleAddAluminiumAngleRow = () => {
    const matchedConfig = (customDropdownConfigs || []).find(c => {
      const kw = (c.trigger_keywords || c.name || '').toLowerCase();
      return kw.includes('aluminium angle') || kw.includes('aluminum angle') || kw.includes('alu angle');
    });

    const newItem = {
      id: Date.now(),
      name: 'Aluminium Angle',
      description: '',
      width: '',
      height: '',
      dim_unit: 'in',
      sqft: 0,
      unit: 'NOS',
      rate: 0,
      total: 0,
      custom_dropdown_id: matchedConfig?.id || null,
      custom_dropdown_name: matchedConfig?.name || null
    };
    updateQuoteData({ material_items: [...currentMaterials, newItem] });
    scrollToRowElement('tbody tr[data-material-row="true"]', false);
  };

  const handleTableLastField = () => {
    handleAddRow();
  };

  const handleDeleteRow = (index) => {
    const updatedItems = currentMaterials.filter((_, i) => i !== index);
    updateQuoteData({ material_items: updatedItems });
  };

  const handleDuplicateRow = (index) => {
    const itemToCopy = currentMaterials[index];
    if (!itemToCopy) return;
    const newItem = { ...itemToCopy, id: Date.now() };
    const updatedItems = [...currentMaterials];
    updatedItems.splice(index + 1, 0, newItem);
    updateQuoteData({ material_items: updatedItems });
    scrollToRowElement(index + 1, false);
  };

  const handleInsertRowBelow = (index) => {
    const newItem = {
      id: Date.now(),
      name: '',
      description: '',
      width: '',
      height: '',
      dim_unit: 'in',
      sqft: 0,
      unit: 'SQFT',
      rate: 0,
      total: 0
    };
    const updatedItems = [...currentMaterials];
    updatedItems.splice(index + 1, 0, newItem);
    updateQuoteData({ material_items: updatedItems });
    scrollToRowElement(index + 1, true);
  };

  const handleMoveRow = (displayIndex, direction) => {
    const items = [...orderMaterialsSsBeforeAcpTray(currentMaterials)];
    const targetIndex = direction === 'up' ? displayIndex - 1 : displayIndex + 1;
    if (targetIndex < 0 || targetIndex >= items.length) return;
    const temp = items[displayIndex];
    items[displayIndex] = items[targetIndex];
    items[targetIndex] = temp;
    updateQuoteData({ material_items: orderMaterialsSsBeforeAcpTray(items) });
  };

  // Substructure Frame Grid updates
  const handleFrameGridChange = (index, field, value) => {
    const updatedItems = [...currentFrameItems];
    const currentItem = { ...updatedItems[index], [field]: value };
    if (field === 'description') {
      const match = String(value).match(/([\d.]+)\s*kg/i);
      if (match) {
        const parsedKg = parseFloat(match[1]);
        if (!isNaN(parsedKg) && parsedKg > 0) currentItem.kg = parsedKg;
      }
    }
    const weight = getFrameItemWeight(currentItem);
    const rate = parseFloat(currentItem.rate) || 0;
    const qty = (currentItem.sqft !== '' && currentItem.sqft !== undefined && currentItem.sqft !== null) ? (parseFloat(currentItem.sqft) || 0) : 0;

    currentItem.total = Number((weight * qty * rate).toFixed(2));
    currentItem.amount = currentItem.total;
    updatedItems[index] = currentItem;
    updateQuoteData({ frame_items: updatedItems });
  };

  const handleAddFrameRow = () => {
    const newItem = {
      id: Date.now(),
      name: 'ACP base ER 130 solid gray',
      description: '144" x 48"',
      width: 12,
      height: 4,
      sqft: 48,
      unit: 'SQFT',
      rate: 125,
      total: 6000
    };
    updateQuoteData({ frame_items: [...currentFrameItems, newItem] });
  };

  const handleDeleteFrameRow = (index) => {
    const updated = currentFrameItems.filter((_, i) => i !== index);
    updateQuoteData({ frame_items: updated });
  };

  const [imagePreviewState, setImagePreviewState] = useState({
    isOpen: false,
    initialIndex: 0
  });

  const allDesignerImages = useMemo(() => {
    const list = [];
    if (images.signage) list.push({ url: images.signage, title: 'Signage Proof' });
    if (images.day_view) list.push({ url: images.day_view, title: 'Day Placement' });
    if (images.night_view) list.push({ url: images.night_view, title: 'Night View' });
    if (Array.isArray(images.consumption)) {
      images.consumption.forEach((cImg, i) => {
        if (cImg) list.push({ url: cImg, title: `CAD Diagram #${i + 1}` });
      });
    }
    return list;
  }, [images]);

  // Helper to process and upload a single file, returning image URL
  const uploadSingleFile = async (file, category) => {
    if (!file || !file.type.startsWith('image/')) return null;

    const formData = new FormData();
    formData.append('category', category);
    formData.append('mockup', file);

    try {
      const res = await axios.post('/api/export/upload', formData);
      if (res.data && res.data.imageUrl) {
        return res.data.imageUrl;
      }
    } catch (err) {
      console.warn('Server upload fallback to FileReader:', err);
    }

    try {
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });
    } catch (e) {
      return null;
    }
  };

  // Single Categorized Image Upload handler
  const handleSingleUpload = async (e, category) => {
    const file = e.target.files[0];
    if (file) {
      setUploadingCategory(category);
      setUploadError('');
      const url = await uploadSingleFile(file, category);
      if (url) {
        const updatedImages = { ...images, [category]: url };
        updateQuoteData({
          images: updatedImages,
          mockup_image: category === 'signage' ? url : (currentProduct.mockup_image || '')
        });
      }
      setUploadingCategory(null);
      e.target.value = '';
    }
  };

  // Single Image Drag & Drop Handler
  const handleSingleDrop = async (e, category) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) {
      setUploadingCategory(category);
      setUploadError('');
      const url = await uploadSingleFile(file, category);
      if (url) {
        const updatedImages = { ...images, [category]: url };
        updateQuoteData({
          images: updatedImages,
          mockup_image: category === 'signage' ? url : (currentProduct.mockup_image || '')
        });
      }
      setUploadingCategory(null);
    }
  };

  const handleRemoveSingleImage = (category) => {
    const updatedImages = { ...images, [category]: '' };
    updateQuoteData({
      images: updatedImages,
      mockup_image: category === 'signage' ? '' : (currentProduct.mockup_image || '')
    });
  };

  // Batch Multi-Image Upload handler for Material Consumption Images (Select Multiple Files at Once)
  const handleAddConsumptionImage = async (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;

    setUploadingCategory('consumption');
    setUploadError('');

    const uploadedUrls = [];
    for (const file of files) {
      const url = await uploadSingleFile(file, 'consumption');
      if (url) uploadedUrls.push(url);
    }

    if (uploadedUrls.length > 0) {
      const currentConsumption = images.consumption || [];
      const updatedConsumption = [...currentConsumption, ...uploadedUrls];
      updateQuoteData({
        images: {
          ...images,
          consumption: updatedConsumption
        }
      });
    }

    setUploadingCategory(null);
    e.target.value = '';
  };

  // Drag & Drop Multiple Images for Material Consumption
  const handleConsumptionDrop = async (e) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0) return;

    setUploadingCategory('consumption');
    setUploadError('');

    const uploadedUrls = [];
    for (const file of files) {
      const url = await uploadSingleFile(file, 'consumption');
      if (url) uploadedUrls.push(url);
    }

    if (uploadedUrls.length > 0) {
      const currentConsumption = images.consumption || [];
      const updatedConsumption = [...currentConsumption, ...uploadedUrls];
      updateQuoteData({
        images: {
          ...images,
          consumption: updatedConsumption
        }
      });
    }

    setUploadingCategory(null);
  };

  const handleRemoveConsumptionImage = (index) => {
    const updatedConsumption = images.consumption.filter((_, i) => i !== index);
    const updatedImages = {
      ...images,
      consumption: updatedConsumption
    };
    updateQuoteData({ images: updatedImages });
  };

  const singleImageCategories = [
    {
      key: 'signage',
      title: 'Signage Details / Design Proof',
      subtitle: 'Graphic rendering or vector layout proof',
      icon: ImageIcon,
      color: 'text-amber-500 bg-amber-500/10'
    },
    {
      key: 'day_view',
      title: 'Site Location / Day View',
      subtitle: 'Daytime photograph of site placement',
      icon: Sun,
      color: 'text-sky-500 bg-sky-500/10'
    },
    {
      key: 'night_view',
      title: 'Illuminated Night View',
      subtitle: 'LED illuminated night render/photo',
      icon: Moon,
      color: 'text-purple-500 bg-purple-500/10'
    }
  ];

  const locked = Boolean(isLocked || quoteData?.is_locked);
  const canUnlock = canUnlockQuote(currentUser, quoteData);
  const readOnly = locked || quoteData.approval_status === 'approved' || isRevisionOptionReadOnly(quoteData);

  return (
    <div
      ref={containerRef}
      data-enter-container="true"
      onKeyDown={(e) => !readOnly && handleEnterKeyNavigation(e, containerRef.current, handleTableLastField)}
      className="space-y-8 animate-fadeIn w-full"
    >
      <div data-no-enter-nav="true">
        <OptionTabs
          quoteData={quoteData}
          updateQuoteData={updateQuoteData}
          onWorkflowUpdate={onWorkflowUpdate}
          saveBeforeApproval={saveBeforeApproval}
          editRequestAction={(quoteData.approval_status === 'approved' || isRevisionOptionReadOnly(quoteData)) && (!locked || quoteData.edit_request) && (
            <EstimateRevisionBar compact quoteData={quoteData} currentUser={currentUser}
              updateQuoteData={updateQuoteData} onWorkflowUpdate={onWorkflowUpdate} saveBeforeApproval={saveBeforeApproval} />
          )}
          isLocked={locked}
          readOnly={readOnly}
          canUndo={canUndo}
          canRedo={canRedo}
          undo={undo}
          redo={redo}
          undoCount={undoCount}
          redoCount={redoCount}
          onOpenUndoHistory={onOpenUndoHistory}
        />
        <ProductTabs
          quoteData={quoteData}
          updateQuoteData={updateQuoteData}
          showAmounts={false}
          readOnly={readOnly}
          canUndo={canUndo}
          canRedo={canRedo}
          undo={undo}
          redo={redo}
          undoCount={undoCount}
          redoCount={redoCount}
          onOpenUndoHistory={onOpenUndoHistory}
        />
      </div>

      {/* LOCKED STATUS BANNER */}
      {locked && (
        <div className="bg-amber-500/10 dark:bg-amber-950/40 border-2 border-amber-500/60 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm animate-fadeIn">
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
                Locked by <span className="font-bold text-slate-900 dark:text-white">{quoteData.locked_by || 'System Head'}</span>.
                All designer inputs and specifications are frozen in read-only mode.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canUnlock ? (
              <button
                type="button"
                onClick={() => onUnlockQuote && onUnlockQuote(quoteData.quote_id)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-amber-400 dark:bg-amber-500 dark:hover:bg-amber-400 dark:text-slate-950 font-extrabold text-xs rounded-xl shadow-md transition flex items-center gap-2 cursor-pointer hover:scale-[1.02] active:scale-95 pointer-events-auto"
              >
                <Unlock className="w-4 h-4" />
                <span>Unlock Quotation</span>
              </button>
            ) : (
              <span className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                Contact Manoj P M (Managing Director & System Head) to unlock.
              </span>
            )}
          </div>
        </div>
      )}

      {(readOnly && !locked || quoteData.edit_request) && (
        <EstimateRevisionBar quoteData={quoteData} currentUser={currentUser}
          updateQuoteData={updateQuoteData} onWorkflowUpdate={onWorkflowUpdate} saveBeforeApproval={saveBeforeApproval} />
      )}

      {/* STEP 1 MAIN CONTENT WRAPPER */}
      <div className={`space-y-8 ${readOnly ? 'opacity-80' : ''}`} inert={readOnly ? '' : undefined}>
        {/* 1. PROJECT METADATA CARD */}
        <div className="card-elevated p-5 sm:p-6 transition-colors">
        <div className="flex items-center justify-between gap-3 mb-5 pb-3.5 border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-slate-950 font-black flex items-center justify-center shadow-md shadow-amber-500/25 shrink-0">
              <Layers className="w-6 h-6 stroke-[2.2]" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
                Designer Section — Project Specifications & Metadata
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-medium">
                Enter client information, quote identifiers, and key project metadata.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <button
              onClick={handleForwardToCostManager}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-xs font-black shadow-md shadow-amber-500/20 transition-all hover:scale-[1.02] active:scale-95 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>Forward to Cost Manager</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
          <div className="space-y-1">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Quote ID <span className="text-amber-500 font-bold">*</span>
            </label>
            <input
              type="text"
              value={quoteData.quote_id || ''}
              disabled={Boolean(quoteData.revision_option_id)}

              onChange={(e) => handleMetaChange('quote_id', e.target.value)}
              placeholder="e.g. 201"
              className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-amber-700 dark:text-amber-400 font-mono text-xs font-bold focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none transition"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Client Name <span className="text-rose-500 font-bold">*</span>
            </label>
            <input
              type="text"
              value={quoteData.client_name || ''}
              disabled={Boolean(quoteData.revision_option_id)}

              onChange={(e) => handleMetaChange('client_name', e.target.value)}
              placeholder="e.g. Signature Foam"
              className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-bold focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none transition"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Contact Number
            </label>
            <input
              type="text"
              value={quoteData.contact_number || ''}
              disabled={Boolean(quoteData.revision_option_id)}

              onChange={(e) => handleMetaChange('contact_number', e.target.value)}
              placeholder="e.g. +91 98470 12345"
              className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-mono font-bold focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none transition"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Place / Location
            </label>
            <input
              type="text"
              value={quoteData.place || ''}
              disabled={Boolean(quoteData.revision_option_id)}

              onChange={(e) => handleMetaChange('place', e.target.value)}
              placeholder="e.g. Kalayanthani"
              className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none transition"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Date
            </label>
            <input
              type="date"
              value={quoteData.quote_date || ''}
              disabled={Boolean(quoteData.revision_option_id)}

              onChange={(e) => handleMetaChange('quote_date', e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none transition"
            />
          </div>
        </div>
      </div>


      {/* PRESET SELECTOR TOOLBAR (Above Configuring Product Section) */}
      <div data-no-enter-nav="true">
        <PresetSelector quoteData={quoteData} updateQuoteData={updateQuoteData} materialsList={materialsList} mode="designer" />
      </div>

      {/* ACTIVE PRODUCT HEADER & SPECIFICATION CARD */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-slate-100 dark:border-slate-700/60">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-amber-500 to-orange-500 text-slate-950 font-mono font-black text-xs flex items-center justify-center shadow-xs">
              {activeIndex + 1}
            </span>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Configuring Product: <span className="text-amber-600 dark:text-amber-400 font-extrabold">{currentProduct.title || `Product ${activeIndex + 1}`}</span>
            </h3>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400 font-medium hidden sm:inline">
              Product {activeIndex + 1} of {products.length}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-3">
            <label className="block text-xs font-bold text-amber-600 dark:text-amber-400 mb-1">
              Category
            </label>
            <select
              value={currentProduct.category || 'Signage (BS)'}
              onChange={(e) => updateQuoteData({ category: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-amber-500/10 dark:bg-amber-500/20 border border-amber-500/30 text-slate-900 dark:text-white font-bold text-xs focus:border-amber-500 outline-none cursor-pointer"
            >
              {PRESET_CATEGORIES.map(c => (
                <option key={c.id} value={c.fullLabel}>{c.fullLabel}</option>
              ))}
            </select>
          </div>

          <div className="md:col-span-5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Product / Signage Title <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={currentProduct.title || ''}
              onChange={(e) => updateQuoteData({ title: e.target.value })}
              placeholder="e.g. Main Entrance ACP Sign Board"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-bold focus:border-amber-500 outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Designer Name
            </label>
            <input
              type="text"
              value={currentProduct.designer_name !== undefined ? currentProduct.designer_name : (quoteData.designer_name || '')}
              onChange={(e) => updateQuoteData({ designer_name: e.target.value })}
              placeholder="e.g. Designer Name"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs focus:border-amber-500 outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Estimator Name
            </label>
            <input
              type="text"
              value={currentProduct.estimator_name !== undefined ? currentProduct.estimator_name : (quoteData.estimator_name || '')}
              onChange={(e) => updateQuoteData({ estimator_name: e.target.value })}
              placeholder="e.g. Estimator Name"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs focus:border-amber-500 outline-none"
            />
          </div>

          <div className="md:col-span-12">
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Product Specification / Size Details
              </label>
              <button
                type="button"
                onClick={() => updateQuoteData({
                  specification: enrichSpecificationWithMaterials(currentProduct.specification || '', currentMaterials)
                })}
                className="text-[11px] font-semibold text-amber-600 hover:text-amber-700 dark:text-amber-400 cursor-pointer"
                title="Update specification with full material names, colors & finishes from the Materials table"
              >
                Sync from Materials
              </button>
            </div>
            <input
              type="text"
              value={currentProduct.specification || ''}
              onChange={(e) => updateQuoteData({ specification: e.target.value })}
              placeholder="e.g. 144&quot; x 48&quot; ACP Backing with 3D Acrylic LED Letters..."
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs focus:border-amber-500 outline-none"
            />
          </div>
        </div>
      </div>
      </div>

      {!isAcpWorkCategory(currentProduct.category) && (
      <>
      {/* 2. CATEGORIZED MULTI-IMAGE PROOF UPLOADER GRID */}
      <div data-no-enter-nav="true" className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-md dark:shadow-xl space-y-6 transition-colors">
        <div className="pb-3 border-b border-slate-200 dark:border-slate-700/80">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-wide flex items-center gap-2">
            <ImageIcon className="w-5 h-5 text-amber-500" />
            <span>Visual Proof & Images — <span className="text-amber-600 dark:text-amber-400">{currentProduct.title || `Product ${activeIndex + 1}`}</span></span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Upload single visual proofs (Signage Render, Day View, Night View) and multiple dynamic Material Consumption CAD cutting diagrams.
          </p>
        </div>

        {/* Section A: Single Proof Images (3 Cards) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {singleImageCategories.map(cat => {
            const Icon = cat.icon;
            const imgUrl = images[cat.key];
            const isUploading = uploadingCategory === cat.key;

            return (
              <div key={cat.key} className="bg-slate-50 dark:bg-slate-900/60 p-4 rounded-xl border border-slate-200 dark:border-slate-700/80 flex flex-col justify-between space-y-3">
                <div className="flex items-center gap-2">
                  <div className={`p-2 rounded-lg ${cat.color}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white">{cat.title}</h3>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">{cat.subtitle}</p>
                  </div>
                </div>

                <div
                  onDragOver={(e) => { if (!readOnly) e.preventDefault(); }}
                  onDrop={(e) => { if (!readOnly) handleSingleDrop(e, cat.key); }}
                  className="relative min-h-[160px] flex flex-col items-center justify-center rounded-2xl bg-white dark:bg-slate-900 transition group"
                >
                  {imgUrl ? (
                    <div className="relative w-full h-44 rounded-2xl overflow-hidden bg-slate-50 dark:bg-slate-950/70 border border-slate-200/90 dark:border-slate-800 shadow-sm flex flex-col group/card transition-all duration-200 hover:border-amber-500/50 hover:shadow-lg">
                      {/* Image Viewer Area */}
                      <div
                        onClick={() => {
                          const foundIdx = allDesignerImages.findIndex(i => i.url === imgUrl);
                          setImagePreviewState({ isOpen: true, initialIndex: Math.max(0, foundIdx) });
                        }}
                        className="relative w-full flex-1 flex items-center justify-center p-3 cursor-pointer overflow-hidden"
                        title="Click to expand & preview in high resolution"
                      >
                        <img
                          src={imgUrl}
                          alt={cat.title}
                          className="max-h-28 max-w-full object-contain rounded-lg drop-shadow-sm group-hover/card:scale-105 transition-transform duration-300"
                        />
                        {/* Hover Overlay with Frosted Pill */}
                        <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover/card:opacity-100 transition-opacity duration-200 flex items-center justify-center backdrop-blur-[2px]">
                          <span className="px-3 py-1.5 rounded-full bg-slate-900/95 text-white text-xs font-bold shadow-lg border border-white/10 flex items-center gap-1.5 transform scale-90 group-hover/card:scale-100 transition-transform duration-200">
                            <Maximize2 className="w-3.5 h-3.5 text-amber-400" />
                            <span>Preview</span>
                          </span>
                        </div>
                      </div>

                      {/* Card Footer Bar */}
                      <div className="px-3 py-2 bg-white/95 dark:bg-slate-900/95 border-t border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between z-10">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300 truncate">
                          <Eye className="w-3 h-3 text-amber-500 shrink-0" />
                          <span className="truncate">{cat.title}</span>
                        </div>

                        {/* Sleek Delete Action */}
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveSingleImage(cat.key);
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 dark:hover:bg-rose-500/20 transition cursor-pointer"
                            title="Remove Image"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <label
                      inert={readOnly ? '' : undefined}
                      className={`w-full h-44 flex flex-col items-center justify-center p-4 text-center border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl bg-white dark:bg-slate-900 transition ${readOnly ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:border-amber-500'}`}
                    >
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleSingleUpload(e, cat.key)}
                        className="hidden"
                      />
                      <Upload className="w-6 h-6 text-slate-400 mb-1 group-hover:scale-110 transition" />
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {isUploading ? 'Uploading...' : 'Upload or Drag & Drop'}
                      </span>
                      <span className="text-[10px] text-slate-400 mt-0.5">PNG, JPG, WEBP, GIF, SVG</span>
                    </label>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Section B: DYNAMIC MULTI-IMAGE MATERIAL CONSUMPTION UPLOADER */}
        <div className="bg-slate-50 dark:bg-slate-900/60 p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200 dark:border-slate-700/80">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg text-amber-500 bg-amber-500/10">
                <Grid className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  Material Consumption Images (Customizable Multiple Diagrams)
                  <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                    {images.consumption.length} Attached
                  </span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Upload CAD cutting diagrams, frame elevation drawings, and nesting layout sheets.
                </p>
              </div>
            </div>

            {!readOnly && (
              <label className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-xs font-black shadow-md shadow-amber-500/20 cursor-pointer transition hover:scale-[1.02] active:scale-95">
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleAddConsumptionImage}
                  className="hidden"
                />
                <Plus className="w-4 h-4" />
                <span>Add Consumption Diagram(s)</span>
              </label>
            )}
          </div>

          {/* Grid of Uploaded Consumption Images */}
          {images.consumption.length === 0 ? (
            <div className="p-8 text-center border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-900 text-slate-400 text-xs">
              <Grid className="w-8 h-8 mx-auto mb-2 opacity-30 text-amber-500" />
              <span>No Material Consumption diagrams attached yet.</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {images.consumption.map((imgUrl, cIdx) => (
                <div
                  key={cIdx}
                  className="relative group/cad bg-gradient-to-b from-white to-slate-50 dark:from-slate-900 dark:to-slate-950 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col transition-all duration-300 hover:shadow-xl hover:border-amber-500/50"
                >
                  {/* Image Viewer Area */}
                  <div
                    onClick={() => {
                      const foundIdx = allDesignerImages.findIndex(i => i.url === imgUrl);
                      setImagePreviewState({ isOpen: true, initialIndex: Math.max(0, foundIdx) });
                    }}
                    className="relative w-full h-48 flex items-center justify-center p-3 cursor-pointer overflow-hidden bg-slate-50/50 dark:bg-slate-950/50"
                    title={`Click to preview & zoom Diagram #${cIdx + 1}`}
                  >
                    <img
                      src={imgUrl}
                      alt={`Consumption Diagram ${cIdx + 1}`}
                      className="max-h-full max-w-full object-contain drop-shadow-sm group-hover/cad:scale-105 transition-transform duration-300"
                    />

                    {/* Hover Overlay with Frosted Pill */}
                    <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover/cad:opacity-100 transition-opacity duration-200 flex items-center justify-center backdrop-blur-[2px]">
                      <span className="px-3.5 py-1.5 rounded-full bg-slate-900/95 text-white text-xs font-bold shadow-lg border border-white/10 flex items-center gap-1.5 transform scale-90 group-hover/cad:scale-100 transition-transform duration-200">
                        <Maximize2 className="w-3.5 h-3.5 text-amber-400" />
                        <span>Preview</span>
                      </span>
                    </div>
                  </div>

                  {/* Card Footer Bar */}
                  <div className="px-3.5 py-2 bg-white/95 dark:bg-slate-900/95 border-t border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between z-10">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200 truncate font-mono">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                      <span>CAD Diagram #{cIdx + 1}</span>
                    </div>

                    {!readOnly && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveConsumptionImage(cIdx);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 dark:hover:bg-rose-500/20 transition cursor-pointer"
                        title="Remove Diagram"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {uploadError && (
          <p className="text-xs text-rose-500 font-medium">{uploadError}</p>
        )}
      </div>

      </>
      )}

      <div className={`space-y-8 ${readOnly ? 'opacity-80' : ''}`} inert={readOnly ? '' : undefined}>
      {/* 3. MAIN SIGNAGE MATERIAL BOQ GRID */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-md dark:shadow-xl space-y-4 transition-colors">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-700/80">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-wide flex items-center gap-2">
              <Calculator className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              <span>Material Specification Grid — <span className="text-amber-600 dark:text-amber-400">{currentProduct.title || `Product ${activeIndex + 1}`}</span></span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Specify component sizes (Width x Height), materials, and quantities for Cost Manager estimation.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* 1. Sleek Quick-Add Presets Dropdown */}
            <div className="relative" ref={quickMenuRef}>
              <button
                type="button"
                onClick={() => setQuickAddOpen(prev => !prev)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold transition shadow-xs cursor-pointer select-none ${
                  quickAddOpen
                    ? 'bg-amber-500 text-slate-950 border-amber-400 ring-2 ring-amber-400/30'
                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                }`}
                title="Quick insert predefined materials & custom dropdown presets"
              >
                <Layers className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Quick Material Presets</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${quickAddOpen ? 'rotate-180' : ''}`} />
              </button>

              {quickAddOpen && (
                <div className="absolute right-0 mt-2 w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl z-50 p-2.5 space-y-2.5 animate-in fade-in zoom-in-95 duration-150">
                  {/* Category 1: Lighting & Electrical */}
                  <div>
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-2 py-0.5">
                      Lighting & Power
                    </div>
                    <div className="grid grid-cols-1 gap-1 mt-0.5">
                      <button
                        type="button"
                        onClick={() => { handleAddLedStripRow(); setQuickAddOpen(false); }}
                        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-cyan-50 dark:hover:bg-cyan-950/40 hover:text-cyan-700 dark:hover:text-cyan-300 transition text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-cyan-500"></span>
                          <span>LED Strip</span>
                        </span>
                        <span className="text-[10px] text-cyan-600 dark:text-cyan-400 font-mono bg-cyan-500/10 px-1.5 py-0.5 rounded">Preset</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => { handleAddLedModuleRow(); setQuickAddOpen(false); }}
                        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-amber-950/40 hover:text-amber-700 dark:hover:text-amber-300 transition text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                          <span>LED Module</span>
                        </span>
                        <span className="text-[10px] text-amber-600 dark:text-amber-400 font-mono bg-amber-500/10 px-1.5 py-0.5 rounded">Preset</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => { handleAddPowerSupplyRow(); setQuickAddOpen(false); }}
                        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-amber-950/40 hover:text-amber-700 dark:hover:text-amber-300 transition text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                          <span>Power Supply</span>
                        </span>
                        <span className="text-[10px] text-amber-600 dark:text-amber-400 font-mono bg-amber-500/10 px-1.5 py-0.5 rounded">Impex / Osram</span>
                      </button>
                    </div>
                  </div>

                  <div className="h-px bg-slate-100 dark:bg-slate-800" />

                  {/* Category 2: Printing */}
                  <div>
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-2 py-0.5">
                      Printing & Media
                    </div>
                    <div className="grid grid-cols-1 gap-1 mt-0.5">
                      <button
                        type="button"
                        onClick={() => { handleAddVinylRow(); setQuickAddOpen(false); }}
                        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 dark:hover:text-rose-300 transition text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                          <span>Vinyl Print</span>
                        </span>
                        <span className="text-[10px] text-rose-600 dark:text-rose-400 font-mono bg-rose-500/10 px-1.5 py-0.5 rounded">Eco / Latex</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => { handleAddFlexRow(); setQuickAddOpen(false); }}
                        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-amber-950/40 hover:text-amber-700 dark:hover:text-amber-300 transition text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                          <span>Flex Print</span>
                        </span>
                        <span className="text-[10px] text-amber-600 dark:text-amber-400 font-mono bg-amber-500/10 px-1.5 py-0.5 rounded">Star / Backlit</span>
                      </button>
                    </div>
                  </div>

                  <div className="h-px bg-slate-100 dark:bg-slate-800" />

                  {/* Category 3: Cladding & Aluminium */}
                  <div>
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-2 py-0.5">
                      Sheets & Profiles
                    </div>
                    <div className="grid grid-cols-1 gap-1 mt-0.5">
                      <button
                        type="button"
                        onClick={() => { handleAddAcpRow(); setQuickAddOpen(false); }}
                        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-amber-950/40 hover:text-amber-700 dark:hover:text-amber-300 transition text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                          <span>ACP Sheet</span>
                        </span>
                        <span className="text-[10px] text-amber-600 dark:text-amber-400 font-mono bg-amber-500/10 px-1.5 py-0.5 rounded">Euro / Viva / Alstone</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => { handleAddAluminiumRow(); setQuickAddOpen(false); }}
                        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-cyan-50 dark:hover:bg-cyan-950/40 hover:text-cyan-700 dark:hover:text-cyan-300 transition text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-cyan-500"></span>
                          <span>Aluminium Section</span>
                        </span>
                        <span className="text-[10px] text-cyan-600 dark:text-cyan-400 font-mono bg-cyan-500/10 px-1.5 py-0.5 rounded">40x25 / 50x25</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => { handleAddAluminiumAngleRow(); setQuickAddOpen(false); }}
                        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-amber-950/40 hover:text-amber-700 dark:hover:text-amber-300 transition text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                          <span>Aluminium Angle</span>
                        </span>
                        <span className="text-[10px] text-amber-600 dark:text-amber-400 font-mono bg-amber-500/10 px-1.5 py-0.5 rounded">25x25</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 2. Custom Material Modal Trigger */}
            <button
              type="button"
              onClick={() => handleOpenAddCustomModal('', null, 'material')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-xs font-bold transition shadow-xs cursor-pointer"
              title="Add and save new custom material to system catalog"
            >
              <Plus className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Add Custom Item</span>
            </button>

            {/* 3. Primary Add Material Row */}
            <button
              onClick={handleAddRow}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-xs font-black shadow-md shadow-amber-500/25 transition hover:scale-[1.02] active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Material Item</span>
            </button>
          </div>
        </div>

        {/* Smart Power Supply Load & Recommendation Banner */}
        {lightingLoad.hasLighting && (
          <div className="p-3 px-4 rounded-xl bg-gradient-to-r from-amber-500/15 via-amber-500/10 to-amber-500/5 border border-amber-500/30 flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
                <Zap className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <span className="font-extrabold text-slate-800 dark:text-slate-100">
                  Electrical Load: <strong className="text-amber-600 dark:text-amber-400 font-mono">{lightingLoad.totalRawWatts}W</strong>
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 ml-1.5 font-medium">
                  ({lightingLoad.detectedItems.map(d => `${d.watts}W × ${d.meters}m × 2`).join(' + ')})
                </span>
                <span className="text-xs font-bold text-amber-700 dark:text-amber-300 ml-2">
                  → Required Ceiling: <strong className="font-mono">{lightingLoad.targetWatts}W</strong>
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleAddPowerSupplyRow}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-white font-bold text-xs shadow-xs transition hover:scale-105 active:scale-95 cursor-pointer"
                title="Add recommended power supply directly to materials table"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add {psRecommendations.map(p => `${p.count}x ${p.wattage}`).join(' + ')} PSU</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPowerSupplyModal(true)}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs border border-slate-300 dark:border-slate-700 transition cursor-pointer shadow-xs"
                title="Open detailed power supply calculation tool"
              >
                <Calculator className="w-3.5 h-3.5 text-amber-500" />
                <span>Decision Tool</span>
              </button>
            </div>
          </div>
        )}

        {/* Material Table */}
        <div ref={containerRef} className="overflow-x-auto min-h-[360px] pb-36 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900/60">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-950/80 text-slate-700 dark:text-slate-300 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-700/80">
                <th className="p-2.5 w-12 text-center">SL NO</th>
                <th className="p-2.5 min-w-[280px]">ITEM / DESCRIPTION</th>
                <th className="p-2.5 min-w-[150px]">SIZE / SPECS</th>
                <th className="p-2.5 w-24 text-center">UNIT</th>
                <th className="p-2.5 w-36 min-w-[135px] text-center">
                  <div className="flex flex-col items-center">
                    <span className="font-bold">W (DIM)</span>
                    <span className="text-[9.5px] font-semibold text-amber-700 dark:text-amber-400 lowercase">unit selectable</span>
                  </div>
                </th>
                <th className="p-2.5 w-36 min-w-[135px] text-center">
                  <div className="flex flex-col items-center">
                    <span className="font-bold">H (DIM)</span>
                    <span className="text-[9.5px] font-semibold text-amber-700 dark:text-amber-400 lowercase">unit selectable</span>
                  </div>
                </th>
                <th className="p-2.5 w-20 min-w-[72px] text-center">NO. OF PIECES</th>
                <th className="p-2.5 w-44 min-w-[160px] text-center">
                  <div className="flex flex-col items-center">
                    <span className="font-bold">QTY / MEASURE</span>
                    <span className="text-[9.5px] font-semibold text-slate-500 lowercase">std equation</span>
                  </div>
                </th>
                <th className="p-2.5 w-24 text-center">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
              {currentMaterials.length === 0 ? (
                <tr>
                  <td colSpan="9" className="p-8 text-center text-slate-400">
                    No items added yet. Click <span className="text-amber-600 dark:text-amber-400 font-semibold">"Add Item Row"</span>, <span className="text-amber-600 dark:text-amber-400 font-semibold">"Add Custom Item"</span>, <span className="text-cyan-600 dark:text-cyan-400 font-semibold">"+ LED"</span>, <span className="text-rose-600 dark:text-rose-400 font-semibold">"+ Vinyl Print"</span>, <span className="text-blue-600 dark:text-blue-400 font-semibold">"+ Flex Print"</span>, or <span className="text-amber-600 dark:text-amber-400 font-semibold">"+ Power Supply"</span> to start.
                  </td>
                </tr>
              ) : (
                orderedMaterialEntries.map(({ item, idx }, displayIdx) => {
                  const dimConfig = getUnitDimensionConfig(item.unit, item.dim_unit);
                  const matchedCustomDropdown = matchCustomDropdown(item, 'material');
                  const isPs = isPowerSupplyItem(item.name) && !matchedCustomDropdown;
                  const matchedPs = isPs ? matchPowerSupply(item.name, item.description) : null;
                  const isWire = isWireLetterWidthItem(item.name);
                  const isStrip = isLedStripItem(item);
                  const isSilicon = isSiliconCurveLengthItem(item.name);
                  const isGum = isGumCurveLengthItem(item.name);
                  const isCurve = isSilicon || isGum;

                  return (
                    <tr key={item.id || idx} data-material-row="true" className="hover:bg-slate-100 dark:hover:bg-slate-800/40 transition group">
                      <td className="p-2 align-top text-center text-slate-500 font-mono">
                        <div className="h-[34px] flex items-center justify-center font-bold text-xs">{displayIdx + 1}</div>
                      </td>
                      <td className="p-2 align-top">
                        <SearchableSelect
                          options={allMaterialOptions}
                          value={item.name || ''}
                          onChange={(val) => handleGridChange(idx, 'name', val)}
                          onCreateCustomMaterial={(term) => handleOpenAddCustomModal(term, idx, 'material')}
                          placeholder="Select Material"
                        />
                        {matchedCustomDropdown && renderCustomDropdownPicker(matchedCustomDropdown, item, idx)}
                        {isPs && (
                          <div className="mt-1 flex items-center gap-1 bg-amber-500/10 dark:bg-slate-950/80 p-1 rounded-lg border border-amber-500/40">
                            <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 shrink-0">Select:</span>
                            <select
                              value={matchedPs?.id || ''}
                              onChange={(e) => {
                                const selId = e.target.value;
                                const opt = POWER_SUPPLY_OPTIONS.find(o => o.id === selId);
                                if (opt) {
                                  const updatedItems = [...currentMaterials];
                                  const curr = { ...updatedItems[idx] };
                                  curr.name = opt.name;
                                  curr.description = `${opt.wattage} - ${opt.warranty}`;
                                  curr.rate = opt.rate;
                                  curr.unit = opt.unit || 'nos';
                                  curr.width = '';
                                  curr.height = '';
                                  const qty = (curr.sqft !== '' && curr.sqft !== undefined && curr.sqft !== null) ? (parseFloat(curr.sqft) || 0) : 0;
                                  curr.total = Number((qty * opt.rate).toFixed(2));
                                  updatedItems[idx] = curr;
                                  updateQuoteData({ material_items: updatedItems });
                                }
                              }}
                              className="w-full text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-1.5 py-0.5 text-amber-700 dark:text-amber-300 focus:outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer"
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
                      </td>
                      <td className="p-2 align-top">
                        <input
                          type={isStrip ? 'number' : 'text'}
                          min={isStrip ? 0 : undefined}
                          step={isStrip ? 'any' : undefined}
                          aria-label={isStrip ? 'Length per piece in metres' : undefined}
                          value={isStrip ? multiplyMaterialMeasure(item.sqft || '', 1 / getMaterialPieceCount(item)) : (item.description || '')}
                          onChange={(e) => {
                            const value = e.target.value;
                            if (!isStrip) handleGridChange(idx, 'description', value);
                            else if (Number(value) >= 0) handleGridChange(idx, 'sqft', multiplyMaterialMeasure(value, getMaterialPieceCount(item)));
                          }}
                          placeholder={isStrip || usesMeterLength(item) ? 'Length' : 'e.g. 48" x 12"'}
                          className="w-full h-[34px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-300 text-xs focus:border-amber-500 outline-none"
                        />
                      </td>
                      <td className="p-2 align-top">
                      <select
                        data-no-enter-nav="true"
                        value={normalizeUnit(item.unit || 'SQFT')}
                        onChange={(e) => handleGridChange(idx, 'unit', normalizeUnit(e.target.value))}
                        className="w-full h-[34px] px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-mono font-bold focus:border-amber-500 outline-none cursor-pointer"
                      >
                        {standardUnits.map(u => (
                          <option key={u} value={u}>{u}</option>
                        ))}
                      </select>
                    </td>
                      {isWire ? (
                        <td colSpan={2} className="p-2 align-top">
                          <div className="relative flex items-center h-[34px]">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={item.letter_width_in !== undefined && item.letter_width_in !== '' ? item.letter_width_in : (item.width !== undefined && item.width !== '' ? item.width : '')}
                              onChange={(e) => handleGridChange(idx, 'letter_width_in', e.target.value)}
                              placeholder='Letter width in inches (")'
                              className="w-full h-[34px] px-3 py-1.5 pr-14 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-center font-mono text-xs font-bold focus:border-amber-500 outline-none shadow-xs"
                              title='Enter letter width in inches (")'
                            />
                            <span className="absolute right-1 text-[10px] font-bold text-amber-700 dark:text-amber-400 bg-slate-100 dark:bg-slate-800 rounded px-2 py-0.5 border border-slate-200 dark:border-slate-700 pointer-events-none select-none">
                              in (")
                            </span>
                          </div>
                        </td>
                      ) : isCurve ? (
                        <td colSpan={2} className="p-2 align-top">
                          <div className="relative flex items-center h-[34px]">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={item.curve_length !== undefined && item.curve_length !== '' ? item.curve_length : (item.width !== undefined && item.width !== '' ? item.width : '')}
                              onChange={(e) => handleGridChange(idx, 'curve_length', e.target.value)}
                              placeholder='Curve length in meters'
                              className="w-full h-[34px] px-3 py-1.5 pr-11 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700/80 text-center font-mono text-xs font-bold focus:border-amber-500 outline-none shadow-xs"
                              title='Enter curve length in meters (m) - calculates Silicon, Gum & Channel Bending'
                            />
                            <span className="absolute right-1 text-[10px] font-bold text-amber-700 dark:text-amber-400 bg-amber-100 dark:bg-slate-800 rounded px-2 py-0.5 border border-amber-200 dark:border-slate-700 pointer-events-none select-none">
                              m
                            </span>
                          </div>
                        </td>
                      ) : (
                        <>
                          <td className="p-2 align-top">
                            {isStrip ? (
                              <input
                                type="number"
                                min="1"
                                step="1"
                                aria-label="Number of layers"
                                placeholder="Layers"
                                value={item.layer_count ?? ''}
                                onChange={(e) => {
                                  const value = e.target.value;
                                  if (value === '' || /^[1-9]\d*$/.test(value)) {
                                    handleGridChange(idx, 'layer_count', value === '' ? '' : Number(value));
                                  }
                                }}
                                className="w-full h-[34px] px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-center outline-none focus:border-amber-500"
                              />
                            ) : isDimensionApplicable(item.unit) ? (
                              <div className="relative flex items-center h-[34px]">
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  value={item.width !== undefined ? item.width : ''}
                                  onChange={(e) => handleGridChange(idx, 'width', e.target.value)}
                                  placeholder={dimConfig.wPlaceholder}
                                  className="w-full h-[34px] px-2.5 py-1.5 pr-12 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-center font-mono text-xs font-bold focus:border-amber-500 outline-none shadow-xs"
                                  title={dimConfig.wTitle}
                                />
                                <select
                                  data-no-enter-nav="true"
                                  tabIndex={-1}
                                  value={dimConfig.dimUnit}
                                  onChange={(e) => handleGridChange(idx, 'dim_unit', e.target.value)}
                                  className="absolute right-1 text-[10px] font-bold text-amber-700 dark:text-amber-400 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded px-1.5 py-0.5 cursor-pointer outline-none border border-slate-200 dark:border-slate-700 transition"
                                  title="Select dimension unit (in, ft, m, mm, cm)"
                                >
                                  {DIMENSION_UNITS.map(d => (
                                    <option key={d.id} value={d.id}>{d.label}</option>
                                  ))}
                                </select>
                              </div>
                            ) : (
                              <div className="h-[34px] flex items-center justify-center font-mono text-xs text-slate-400 bg-slate-100 dark:bg-slate-900/50 rounded-lg border border-slate-200 dark:border-slate-800/80" title="Width not applicable for count/bulk unit">
                                -
                              </div>
                            )}
                          </td>
                          <td className="p-2 align-top">
                            {isStrip ? (
                              <div className="relative flex items-center h-[34px]">
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  value={item.watts ?? ''}
                                  onChange={(e) => handleGridChange(idx, 'watts', e.target.value)}
                                  placeholder="Watts"
                                  aria-label="LED strip watts per metre"
                                  title="Watts per metre"
                                  className="w-full h-[34px] px-2 py-1.5 pr-6 rounded-lg bg-amber-50/60 dark:bg-slate-900 border border-amber-300 dark:border-amber-700/80 text-center font-mono text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-amber-500"
                                />
                                <span className="absolute right-1.5 text-[10px] font-bold text-amber-600 dark:text-amber-400 pointer-events-none select-none">W</span>
                              </div>
                            ) : isDimensionApplicable(item.unit) ? (
                              <div className="relative flex items-center h-[34px]">
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  value={item.height !== undefined ? item.height : ''}
                                  onChange={(e) => handleGridChange(idx, 'height', e.target.value)}
                                  placeholder={dimConfig.hPlaceholder}
                                  className="w-full h-[34px] px-2.5 py-1.5 pr-12 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-center font-mono text-xs font-bold focus:border-amber-500 outline-none shadow-xs"
                                  title={dimConfig.hTitle}
                                />
                                <select
                                  data-no-enter-nav="true"
                                  tabIndex={-1}
                                  value={dimConfig.dimUnit}
                                  onChange={(e) => handleGridChange(idx, 'dim_unit', e.target.value)}
                                  className="absolute right-1 text-[10px] font-bold text-amber-700 dark:text-amber-400 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded px-1.5 py-0.5 cursor-pointer outline-none border border-slate-200 dark:border-slate-700 transition"
                                  title="Select dimension unit (in, ft, m, mm, cm)"
                                >
                                  {DIMENSION_UNITS.map(d => (
                                    <option key={d.id} value={d.id}>{d.label}</option>
                                  ))}
                                </select>
                              </div>
                            ) : (
                              <div className="h-[34px] flex items-center justify-center font-mono text-xs text-slate-400 bg-slate-100 dark:bg-slate-900/50 rounded-lg border border-slate-200 dark:border-slate-800/80" title="Height not applicable for count/bulk unit">
                                -
                              </div>
                            )}
                          </td>
                        </>
                      )}
                      <td className="p-2 align-top">
                        <input
                          type="number"
                          min="1"
                          step="1"
                          aria-label="Number of pieces"
                          title="Multiply the measured quantity by this number"
                          value={item.piece_count ?? 1}
                          onChange={(e) => handleGridChange(idx, 'piece_count', e.target.value)}
                          onBlur={(e) => { if (e.target.value === '') handleGridChange(idx, 'piece_count', '1'); }}
                          className="w-full h-[34px] px-1.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-center font-mono text-xs font-bold focus:border-amber-500 outline-none"
                        />
                      </td>
                    <td className="p-2 align-top text-center">
                        <div className="w-full flex flex-col items-center justify-center gap-1">
                          <input
                            type="number"
                            step={isStrip ? 'any' : 'any'}
                            min="0"
                            value={item.sqft !== undefined && item.sqft !== null && item.sqft !== '' && item.sqft !== 0 ? item.sqft : ''}
                            onChange={(e) => handleGridChange(idx, 'sqft', e.target.value)}
                            placeholder={isStrip ? 'Metres' : '0'}
                            className={`w-full h-[34px] px-2.5 py-1.5 rounded-lg border text-center font-mono text-xs font-bold focus:border-amber-500 outline-none ${
                              isWire || isCurve
                                ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-300' 
                                : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100'
                            }`}
                            title={isWire ? 'Calculated Wire in meters: (((value * 7.5)/12)/3.281)*1.5' : (isSilicon ? 'Calculated Silicon: Math.ceil(curve length / 12)' : (isGum ? 'Calculated Gum: Math.ceil(curve length / 30)' : "Quantity calculated automatically from standard equations or enter manually"))}
                          />
                          {isWire ? (
                            (item.letter_width_in || item.width) ? (
                              <div className="w-full text-center">
                                <span className="inline-block text-[9.5px] font-mono font-bold text-amber-600 dark:text-amber-400 truncate max-w-full text-center mt-0.5" title={getWireEquationText(item.letter_width_in || item.width, (Number(item.sqft) || 0) / getMaterialPieceCount(item))}>
                                  {getWireEquationText(item.letter_width_in || item.width, (Number(item.sqft) || 0) / getMaterialPieceCount(item))}
                                </span>
                              </div>
                            ) : null
                          ) : isSilicon ? (
                            (item.curve_length || item.width) ? (
                              <div className="w-full text-center">
                                <span className="inline-block text-[9.5px] font-mono font-bold text-amber-600 dark:text-amber-400 truncate max-w-full text-center mt-0.5" title={getSiliconEquationText(item.curve_length || item.width, (Number(item.sqft) || 0) / getMaterialPieceCount(item))}>
                                  {getSiliconEquationText(item.curve_length || item.width, (Number(item.sqft) || 0) / getMaterialPieceCount(item))}
                                </span>
                              </div>
                            ) : null
                          ) : isGum ? (
                            (item.curve_length || item.width) ? (
                              <div className="w-full text-center">
                                <span className="inline-block text-[9.5px] font-mono font-bold text-amber-600 dark:text-amber-400 truncate max-w-full text-center mt-0.5" title={getGumEquationText(item.curve_length || item.width, (Number(item.sqft) || 0) / getMaterialPieceCount(item))}>
                                  {getGumEquationText(item.curve_length || item.width, (Number(item.sqft) || 0) / getMaterialPieceCount(item))}
                                </span>
                              </div>
                            ) : null
                          ) : (
                            getUnitEquationText(item.unit, item.width, item.height, item.dim_unit) ? (
                              <div className="w-full text-center">
                                <span className="inline-block text-[9.5px] font-mono font-medium text-slate-500 dark:text-slate-400 truncate max-w-full text-center mt-0.5" title={getUnitEquationText(item.unit, item.width, item.height, item.dim_unit)}>
                                  {getUnitEquationText(item.unit, item.width, item.height, item.dim_unit)}
                                </span>
                              </div>
                            ) : null
                          )}
                          {getMaterialPieceEquation(item) && (
                            <span className="text-[10px] font-mono font-semibold text-amber-700 dark:text-amber-300" title={getMaterialPieceEquation(item)}>
                              {getMaterialPieceEquation(item)}
                            </span>
                          )}
                        </div>
                      </td>
                    <td className="p-2 align-top">
                      <div className="h-[34px] flex items-center justify-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => handleMoveRow(displayIdx, 'up')}
                          disabled={displayIdx === 0}
                          className="p-1 rounded text-slate-400 hover:text-amber-500 dark:hover:text-white disabled:opacity-20 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
                          title="Move Item Up"
                        >
                          <MoveUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveRow(displayIdx, 'down')}
                          disabled={displayIdx === orderedMaterialEntries.length - 1}
                          className="p-1 rounded text-slate-400 hover:text-amber-500 dark:hover:text-white disabled:opacity-20 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
                          title="Move Item Down"
                        >
                          <MoveDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleInsertRowBelow(idx)}
                          className="p-1 rounded text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-500/10 transition"
                          title="Insert Material Just Below"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateRow(idx)}
                          className="p-1 rounded text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-500/10 transition"
                          title="Duplicate Item"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(idx)}
                          className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition"
                          title="Delete Item Row"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        </div>
                    </td>
                  </tr>
                ); })
              )}
            </tbody>
          </table>
        </div>
      </div>

      </div>

      {/* BOTTOM ACTION: FORWARD TO COST MANAGER */}
      {readOnly ? (
        currentUser?.department !== 'Designers' && (
          <button type="button" onClick={onNextStep} className="rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-bold text-slate-950">
            View cost estimate (Step 2)
          </button>
        )
      ) : (
      <div className="flex flex-wrap items-center justify-end gap-3 pt-4 no-print">
        <button
          onClick={handleForwardToCostManager}
          className="flex items-center gap-2.5 px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-sm shadow-lg shadow-amber-500/25 transition-all transform hover:scale-[1.02] active:scale-95"
        >
          <Send className="w-4 h-4" />
          <span>Forward Design Specifications to Cost Manager</span>
        </button>
      </div>
      )}

      {/* PROFESSIONAL IMAGE PREVIEW & ZOOM MODAL */}
      <ImagePreviewModal
        isOpen={imagePreviewState.isOpen}
        onClose={() => setImagePreviewState(prev => ({ ...prev, isOpen: false }))}
        images={allDesignerImages}
        initialIndex={imagePreviewState.initialIndex}
        productTitle={currentProduct.title || `Product ${activeIndex + 1}`}
      />

      {/* POWER SUPPLY DECISION CALCULATOR MODAL */}
      <PowerSupplyCalculatorModal
        isOpen={showPowerSupplyModal}
        onClose={() => setShowPowerSupplyModal(false)}
        materialItems={currentMaterials}
        onApplyPowerSupplies={handleApplyPowerSupplies}
      />

      {/* ADD CUSTOM MATERIAL MODAL */}
      <AddCustomMaterialModal
        isOpen={showAddCustomModal}
        onClose={() => {
          setShowAddCustomModal(false);
          setCustomModalInitialData(null);
          setCustomModalTargetRow(null);
        }}
        initialData={customModalInitialData || {}}
        onMaterialSaved={handleCustomMaterialSaved}
        targetSection={customModalTargetSection}
      />
    </div>
  );
}
