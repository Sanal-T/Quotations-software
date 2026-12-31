import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { handleEnterKeyNavigation } from '../utils/keyboardNavigation';
import {
  Calculator,
  Percent,
  Sliders,
  DollarSign,
  Receipt,
  ArrowRight,
  ArrowLeft,
  Wrench,
  Truck,
  UserCheck,
  Shield,
  HelpCircle,
  TrendingUp,
  Layers,
  Send,
  Plus,
  Minus,
  Trash2,
  Copy,
  Edit3,
  Check,
  X,
  ImageIcon,
  FolderArchive,
  ChevronDown,
  Lock,
  Unlock,
  MoveUp,
  MoveDown,
  Grid,
  Box,
  Eye,
  Maximize2,
  Zap,
  Upload
} from 'lucide-react';
import axios from 'axios';
import SearchableSelect from './SearchableSelect';
import UndoRedoButtons from './UndoRedoButtons';
import PresetSelector from './PresetSelector';
import OptionTabs from './OptionTabs';
import EstimateRevisionBar from './EstimateRevisionBar';
import ProductTabs from './ProductTabs';
import ImagePreviewModal from './ImagePreviewModal';
import PowerSupplyCalculatorModal from './PowerSupplyCalculatorModal';
import AddCustomMaterialModal from './AddCustomMaterialModal';
import {
  isAreaUnit,
  isLinearUnit,
  usesMeterLength,
  isDimensionApplicable,
  calculateMaterialMeasure,
  changeMaterialPieceCount,
  syncMeterMeasure,
  getMaterialPieceCount,
  multiplyMaterialMeasure,
  getMaterialPieceEquation,
  getUnitEquationText,
  normalizeUnit,
  getUnitDimensionConfig,
  DIMENSION_UNITS,
  getDefaultDimUnit,
  STANDARD_UNITS,
  isWireLetterWidthItem,
  calculateWireMeters,
  getWireEquationText,
  isSiliconCurveLengthItem,
  calculateSiliconQty,
  getSiliconEquationText,
  isGumCurveLengthItem,
  calculateGumQty,
  getGumEquationText,
  isCurveLengthMaterialItem, parseDimensionsFromSpecs
} from '../utils/unitUtils';
import { PRESET_CATEGORIES } from '../utils/presetUtils';
import {
  POWER_SUPPLY_OPTIONS,
  IMPEX_POWER_SUPPLIES,
  OSRAM_POWER_SUPPLIES,
  isPowerSupplyItem,
  isLightingItem, isLedStripItem,
  matchPowerSupply,
  calculateTotalLightingLoad,
  recommendPowerSupplies,
  createPowerSupplyMaterialRow
} from '../utils/powerSupplyUtils';
import { canUnlockQuote } from '../utils/authUtils';
import { isRevisionOptionReadOnly } from '../utils/optionRevision';
import { getFrameItemWeight, calculateFrameItemAmount, normalizeFrameItem, isFrameWeightApplicable } from '../utils/productUtils';

export const defaultExpenseUnits = {
  cnc: 'Sq.Ft',
  cnc_cutting_charge: 'Sq.Ft',
  bending: 'Mtr',
  channel_bending_charge: 'Mtr',
  fiber_laser: 'Sq.Ft',
  fiber_laser_cutting_charge: 'Sq.Ft',
  ss_titanium_bending: 'Mtr',
  ss_titanium_welding: 'Mtr',
  labor: 'LS',
  production_labour: 'LS',
  erection: 'LS',
  erection_labour: 'LS',
  transport: 'Km',
  transportation: 'Km',
  transportation_charges: 'Km',
  recce: 'LS',
  sampling: 'Job'
};

export const labourUnitOptions = ['Sq.Ft', 'Mtr', 'LS', 'Km', 'Job', 'nos', 'PCS', 'Meter', 'Day', 'Hour', 'Set', 'pkt'];

export const PRODUCTION_LABOUR_PRESETS = [
  { id: 'below_12', label: 'Labour Charge Below 12"', size: 'Below 12"', rate: 250 },
  { id: '12_14', label: 'Labour Charge 12" - 14"', size: '12" - 14"', rate: 300 },
  { id: '15_20', label: 'Labour Charge 15" - 20"', size: '15" - 20"', rate: 350 },
  { id: '20_30', label: 'Labour Charge 20" x 30"', size: '20" x 30"', rate: 400 },
];

export const CNC_CUTTING_THICKNESS_PRESETS = [
  { id: '3mm', label: '3 mm', size: '3 mm', thickness: 3, rate: 15 },
  { id: '4mm', label: '4 mm', size: '4 mm', thickness: 4, rate: 20 },
  { id: '5mm', label: '5 mm', size: '5 mm', thickness: 5, rate: 25 },
  { id: '6mm', label: '6 mm', size: '6 mm', thickness: 6, rate: 30 },
  { id: '8mm', label: '8 mm', size: '8 mm', thickness: 8, rate: 40 },
  { id: '10mm', label: '10 mm', size: '10 mm', thickness: 10, rate: 50 },
  { id: '12mm', label: '12 mm', size: '12 mm', thickness: 12, rate: 60 },
  { id: '18mm', label: '18 mm', size: '18 mm', thickness: 18, rate: 90 },
  { id: '20mm', label: '20 mm', size: '20 mm', thickness: 20, rate: 100 },
  { id: '25mm', label: '25 mm', size: '25 mm', thickness: 25, rate: 125 }
];

export function isCncCuttingCharge(name) {
  if (!name) return false;
  const n = name.toLowerCase().trim();
  return n.includes('cnc') || n.includes('cnc cutting');
}

export function matchCncPreset(size, rate) {
  const cleanSize = (size || '').toLowerCase().replace(/\s+/g, '');
  if (cleanSize && cleanSize !== '-') {
    const matchedBySize = CNC_CUTTING_THICKNESS_PRESETS.find(p => 
      p.size.toLowerCase().replace(/\s+/g, '') === cleanSize ||
      p.id.toLowerCase() === cleanSize ||
      cleanSize === `${p.thickness}mm` ||
      cleanSize === String(p.thickness)
    );
    if (matchedBySize) return matchedBySize;
  }
  const r = parseFloat(rate) || 0;
  if (r > 0) {
    return CNC_CUTTING_THICKNESS_PRESETS.find(p => p.rate === r) || null;
  }
  return null;
}

export const STANDARD_OPERATIONAL_CHARGES = [
  { id: 'cnc_cutting', name: 'CNC Cutting Charge', rate: 15, unit: 'Sq.Ft', size: '3 mm', hint: '15/sqft - 3 mm thickness' },
  { id: 'channel_bending', name: 'Channel Bending Charge', rate: 10, unit: 'Mtr', size: '-', hint: '10/m' },
  { id: 'fiber_laser', name: 'Fiber Laser Cutting Charge', rate: 75, unit: 'Sq.Ft', size: '-', hint: '75-100/sqft' },
  { id: 'ss_titanium_bending', name: 'SS Titanium Bending', rate: 15, unit: 'Mtr', size: '-', hint: '15/m' },
  { id: 'ss_titanium_welding', name: 'SS Titanium Welding', rate: 250, unit: 'Mtr', size: '-', hint: '250/m' },
  { id: 'erection_labour', name: 'Erection Labour', rate: 1500, unit: 'LS', size: '-', hint: '1500' },
  { id: 'transportation', name: 'Transportation', rate: 40, unit: 'Km', size: '-', hint: '40/km' },
  { id: 'transportation_charges', name: 'Transportation Charges', rate: 40, unit: 'Km', size: '-', hint: '40/km' }
];

function isProductionLabourCharge(item) {
  const name = (item.name || '').toLowerCase();
  return Boolean(item.key?.startsWith('production_labour') || item.key === 'labor' ||
    name.includes('production labour') || name.startsWith('labour charge') || name.includes('default'));
}

function labourOrder(item) {
  if (isCncCuttingCharge(item.name) || item.key?.toLowerCase().includes('cnc')) return 0;
  const charge = `${item.name || ''} ${item.key || ''}`.replaceAll('_', ' ');
  if (/channel\s*bending/i.test(charge) || item.key === 'bending') return 1;
  if (/fib(?:er|re)\s*laser/i.test(charge)) return 2;
  if (/titanium\s*bending/i.test(charge)) return 3;
  if (/titanium\s*welding/i.test(charge)) return 4;
  if (isProductionLabourCharge(item)) return 5;
  return 6;
}

function compareLabourCharges(a, b) {
  return labourOrder(a) - labourOrder(b);
}

const LABOUR_CHARGE_GROUPS = [
  { label: 'Operational & Processing', charges: STANDARD_OPERATIONAL_CHARGES },
  {
    label: 'Production Labour',
    charges: [
      { id: 'default_labour', name: 'Labour Charge (Default)', size: '-', unit: 'LS', rate: 0 },
      ...PRODUCTION_LABOUR_PRESETS.map(preset => ({
        ...preset, id: `labour_${preset.id}`, name: preset.label, unit: 'LS'
      }))
    ]
  },
  {
    label: 'CNC Cutting by Thickness',
    charges: CNC_CUTTING_THICKNESS_PRESETS.map(preset => ({
      ...preset, id: `cnc_${preset.id}`, name: 'CNC Cutting Charge', unit: 'Sq.Ft', label: `CNC Cutting - ${preset.size}`
    }))
  }
];

export default function Step2Manager({
  currentUser,
  quoteData,
  updateQuoteData,
  materialsList = [],
  onRefreshMaterials,
  persistQuote,
  saveBeforeApproval,
  onWorkflowUpdate = null,
  onNextStep,
  onPrevStep,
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

  const products = Array.isArray(quoteData.products) && quoteData.products.length > 0
    ? quoteData.products
    : [{ id: 'prod_1', title: '', rounded_total: quoteData.rounded_total || 0 }];
  const activeIndex = typeof quoteData.activeProductIndex === 'number'
    ? Math.min(Math.max(0, quoteData.activeProductIndex), products.length - 1)
    : 0;
  const currentProduct = products[activeIndex] || products[0];
  const productsCombinedTotal = products.reduce((acc, p) => {
    const val = (parseFloat(p.rounded_total) > 0 ? parseFloat(p.rounded_total) : 0) ||
                (parseFloat(p.amount) > 0 ? parseFloat(p.amount) : 0) ||
                Math.round(parseFloat(p.grand_total) || 0);
    return acc + val;
  }, 0) || (parseFloat(quoteData.rounded_total) || 0);
  const currentMaterials = Array.isArray(currentProduct.material_items) ? currentProduct.material_items : [];
  const currentFrameItems = Array.isArray(currentProduct.frame_items) ? currentProduct.frame_items : [];
  const currentExpenses = (currentProduct.expenses && typeof currentProduct.expenses === 'object' && Object.keys(currentProduct.expenses).length > 0)
    ? currentProduct.expenses
    : (quoteData.expenses || {});

  // New Custom Labor Charge Modal / Form State
  const [newLaborName, setNewLaborName] = useState('');
  const [newLaborPreset, setNewLaborPreset] = useState('');
  const [newLaborSize, setNewLaborSize] = useState('-');
  const [newLaborUnit, setNewLaborUnit] = useState('Job');
  const [newLaborQty, setNewLaborQty] = useState('1');
  const [newLaborRate, setNewLaborRate] = useState('');
  const [newLaborAmount, setNewLaborAmount] = useState('');
  const [showAddLaborInput, setShowAddLaborInput] = useState(false);
  const [savingVault, setSavingVault] = useState(false);
  const [vaultSuccessMsg, setVaultSuccessMsg] = useState('');
  const [editingLabourName, setEditingLabourName] = useState({});
  const [editingLabourSize, setEditingLabourSize] = useState({});
  const [recentlyAddedCncId, setRecentlyAddedCncId] = useState(null);

  // Image Preview & Zoom Modal State
  const [imagePreviewState, setImagePreviewState] = useState({
    isOpen: false,
    initialIndex: 0
  });

  const allDesignerImages = useMemo(() => {
    const list = [];
    const mainImg = currentProduct.images?.signage || currentProduct.mockup_image;
    if (mainImg) list.push({ url: mainImg, title: 'Signage Proof' });
    if (currentProduct.images?.day_view) list.push({ url: currentProduct.images.day_view, title: 'Day Placement' });
    if (currentProduct.images?.night_view) list.push({ url: currentProduct.images.night_view, title: 'Night View' });
    if (Array.isArray(currentProduct.images?.consumption)) {
      currentProduct.images.consumption.forEach((cImg, i) => {
        if (cImg) list.push({ url: cImg, title: `CAD Diagram #${i + 1}` });
      });
    }
    if (Array.isArray(currentProduct.frame_images)) {
      currentProduct.frame_images.forEach((fImg, i) => {
        if (fImg) list.push({ url: fImg, title: `Structure & Frame #${i + 1}` });
      });
    }
    return list;
  }, [currentProduct.images, currentProduct.mockup_image, currentProduct.frame_images]);

  const [uploadingFrameImage, setUploadingFrameImage] = useState(false);
  const [showFrameQuickAddMenu, setShowFrameQuickAddMenu] = useState(false);
  const frameQuickAddRef = useRef(null);
  const [showLaborQuickAddMenu, setShowLaborQuickAddMenu] = useState(false);
  const laborQuickAddRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (frameQuickAddRef.current && !frameQuickAddRef.current.contains(e.target)) {
        setShowFrameQuickAddMenu(false);
      }
      if (laborQuickAddRef.current && !laborQuickAddRef.current.contains(e.target)) {
        setShowLaborQuickAddMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Electrical Load & Power Supply Decision Engine (Watts * Meter * 2 -> Next 100W)
  const [showPowerSupplyModal, setShowPowerSupplyModal] = useState(false);
  const [customMaterialInitialData, setCustomMaterialInitialData] = useState(null);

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

  const containerRef = useRef(null);
  const shouldFocusNewRowRef = useRef(false);

  const handleSaveToVault = async () => {
    if (locked) {
      alert(`Quotation #${quoteData.quote_id} is LOCKED by ${quoteData.locked_by || 'System Head'}. Unlock it first to save changes.`);
      return;
    }
    try {
      setSavingVault(true);
      const quoteNo = quoteData.quote_id || `Q-${Date.now().toString().slice(-6)}`;
      const saved = await persistQuote(quoteData, {
        quote_id: quoteNo,
        saved_to_vault: 1,
        vault_only: quoteData.approval_status === 'approved'
      });
      if (!saved.saved_to_vault) throw new Error('The server did not confirm saving to Saved Quotes.');
      setVaultSuccessMsg(`Quotation ${quoteNo} saved to Archive Vault!`);
      setTimeout(() => setVaultSuccessMsg(''), 4000);
    } catch (err) {
      console.error('Failed to save to vault:', err);
      alert(err.response?.data?.error || err.message || 'Failed to save quotation to archive vault.');
    } finally {
      setSavingVault(false);
    }
  };

  // Dynamic list of standard unit options generated from master catalog & standard defaults
  const standardUnits = useMemo(() => {
    const catalogUnits = (materialsList || []).map(m => normalizeUnit(m.unit)).filter(Boolean);
    return Array.from(new Set([...STANDARD_UNITS, ...catalogUnits]));
  }, [materialsList]);

  // Structure & Frame Materials List (55 MS Square Pipe profiles)
  const [structureMaterialsList, setStructureMaterialsList] = useState([]);
  useEffect(() => {
    axios.get('/api/materials/structure')
      .then(res => setStructureMaterialsList(res.data || []))
      .catch(err => console.error('Error fetching structure materials in Step2:', err));
  }, []);

  // Dynamic Custom Dropdowns & Variant Configurations (Power Supply, LED Modules, Squire Pipes, etc.)
  const [customDropdownConfigs, setCustomDropdownConfigs] = useState([]);
  useEffect(() => {
    axios.get('/api/custom-dropdowns')
      .then(res => setCustomDropdownConfigs(res.data || []))
      .catch(err => console.error('Error fetching custom dropdown configs in Step2:', err));
  }, []);

  const matchCustomDropdown = (itemOrName, section = 'all') => {
    if (!itemOrName || !customDropdownConfigs || customDropdownConfigs.length === 0) return null;
    const materialName = typeof itemOrName === 'string' ? itemOrName : (itemOrName.name || '');
    const cleanName = materialName.toLowerCase().trim();
    const dropdownId = typeof itemOrName === 'object' ? itemOrName.custom_dropdown_id : null;
    const dropdownName = typeof itemOrName === 'object' ? itemOrName.custom_dropdown_name : null;

    if (!cleanName && !dropdownId && !dropdownName) return null;

    // 1. Explicit ID / Name match only if cleanName is empty OR actually matches options/keywords in that config
    if (dropdownId) {
      const found = customDropdownConfigs.find(c => String(c.id) === String(dropdownId));
      if (found) {
        if (!cleanName || cleanName === (found.name || '').toLowerCase()) return found;
        const belongs = Array.isArray(found.options) && found.options.some(opt => {
          const optName = (opt.name || '').toLowerCase().trim();
          return optName && (cleanName === optName || optName.includes(cleanName) || cleanName.includes(optName));
        });
        if (belongs) return found;
        const keywords = (found.trigger_keywords || found.name || '').toLowerCase().split(/[,;]+/).map(k => k.trim()).filter(Boolean);
        if (keywords.some(k => k && cleanName.includes(k))) return found;
      }
    }
    if (dropdownName) {
      const found = customDropdownConfigs.find(c => (c.name || '').toLowerCase() === dropdownName.toLowerCase());
      if (found) {
        if (!cleanName || cleanName === (found.name || '').toLowerCase()) return found;
        const belongs = Array.isArray(found.options) && found.options.some(opt => {
          const optName = (opt.name || '').toLowerCase().trim();
          return optName && (cleanName === optName || optName.includes(cleanName) || cleanName.includes(optName));
        });
        if (belongs) return found;
        const keywords = (found.trigger_keywords || found.name || '').toLowerCase().split(/[,;]+/).map(k => k.trim()).filter(Boolean);
        if (keywords.some(k => k && cleanName.includes(k))) return found;
      }
    }

    if (!cleanName) return null;

    for (const config of customDropdownConfigs) {
      if (config.target_section && config.target_section !== 'all' && section !== 'all' && config.target_section !== section) {
        continue;
      }

      // 2. Check if the material matches any of the options configured inside this dropdown
      const hasMatchingOption = Array.isArray(config.options) && config.options.some(opt => {
        const optName = (opt.name || '').toLowerCase().trim();
        return optName && (cleanName === optName || (cleanName.length >= 6 && optName.length >= 6 && (cleanName.startsWith(optName) || optName.startsWith(cleanName))));
      });
      if (hasMatchingOption) {
        return config;
      }

      // 3. Check trigger keywords (comma/semicolon separated)
      const keywords = (config.trigger_keywords || config.name || '')
        .toLowerCase()
        .split(/[,;]+/)
        .map(k => k.trim())
        .filter(Boolean);

      const matchedKeyword = keywords.some(k => {
        if (!k) return false;
        // Ignore overly broad single generic words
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
      case 'rose':
        return {
          box: 'bg-rose-500/10 dark:bg-slate-950/80 border-rose-500/40',
          label: 'text-rose-600 dark:text-rose-400',
          select: 'text-rose-700 dark:text-rose-300 focus:ring-rose-500'
        };
      default:
        return {
          box: 'bg-indigo-500/10 dark:bg-slate-950/80 border-indigo-500/40',
          label: 'text-indigo-600 dark:text-indigo-400',
          select: 'text-indigo-700 dark:text-indigo-300 focus:ring-indigo-500'
        };
    }
  };

  const renderCustomDropdownPicker = (matchedDropdown, item, itemIdx, isFrame = false) => {
    if (!matchedDropdown) return null;
    const colorStyles = getDropdownColorClass(matchedDropdown.badge_color || 'indigo');
    const optionsList = Array.isArray(matchedDropdown.options) ? matchedDropdown.options : [];
    if (optionsList.length === 0) return null;

    const handleSelectOption = (opt) => {
      if (!opt) return;
      if (isFrame) {
        const updated = [...currentFrameItems];
        const curr = { ...updated[itemIdx] };
        curr.name = opt.name;
        curr.custom_dropdown_id = matchedDropdown.id;
        curr.custom_dropdown_name = matchedDropdown.name;
        curr.description = opt.specs || `${opt.group || ''} (${opt.qty ? `${opt.qty} KG` : ''})`.trim();
        curr.gauge = opt.group || '';
        curr.unit = opt.unit || 'Kg';
        if (opt.qty !== undefined && opt.qty !== null && opt.qty !== '') {
          curr.kg = opt.qty;
        }
        if (!curr.sqft || parseFloat(curr.sqft) <= 0) {
          curr.sqft = 1;
        }
        const newRate = (opt.rate !== undefined && opt.rate > 0)
          ? opt.rate
          : ((opt.default_rate !== undefined && opt.default_rate > 0) ? opt.default_rate : 0);
        if (newRate > 0) {
          curr.rate = newRate;
        }
        const isWeight = isFrameWeightApplicable(curr);
        const weight = isWeight ? getFrameItemWeight(curr) : 1;
        const qty = (curr.sqft !== '' && curr.sqft !== undefined && curr.sqft !== null) ? (parseFloat(curr.sqft) || 0) : 0;
        const r = (curr.rate !== '' && curr.rate !== undefined && curr.rate !== null) ? (parseFloat(curr.rate) || 0) : 0;
        curr.total = Number((weight * qty * r).toFixed(2));
        curr.amount = curr.total;
        updated[itemIdx] = curr;
        updateQuoteData({ frame_items: updated });
      } else {
        const updatedItems = [...currentMaterials];
        const curr = { ...updatedItems[itemIdx] };
        curr.name = opt.name;
        curr.custom_dropdown_id = matchedDropdown.id;
        curr.custom_dropdown_name = matchedDropdown.name;
        if (opt.specs || opt.description) {
          curr.description = opt.specs || opt.description;
        }
        if (opt.unit) {
          curr.unit = opt.unit;
        }
        const newRate = (opt.rate !== undefined && opt.rate > 0)
          ? opt.rate
          : ((opt.default_rate !== undefined && opt.default_rate > 0) ? opt.default_rate : 0);
        if (newRate > 0) {
          curr.rate = newRate;
        }
        Object.assign(curr, syncMeterMeasure(curr, 'name', updatedItems[itemIdx]));
        const qty = (curr.sqft !== '' && curr.sqft !== undefined && curr.sqft !== null) ? (parseFloat(curr.sqft) || 0) : 0;
        const r = (curr.rate !== '' && curr.rate !== undefined && curr.rate !== null) ? (parseFloat(curr.rate) || 0) : 0;
        curr.total = Number((qty * r).toFixed(2));
        updatedItems[itemIdx] = curr;
        updateQuoteData({ material_items: updatedItems });
      }
    };

    const matchedOpt = optionsList.find(o => 
      (o.name && o.name.toLowerCase() === (item.name || '').toLowerCase()) ||
      (o.specs && item.description && o.specs.toLowerCase() === item.description.toLowerCase())
    );

    // Group options by their Sub-Section / Optgroup Header (if specified)
    const groupedOptions = {};
    const ungroupedOptions = [];
    optionsList.forEach(o => {
      const grp = (o.group || '').trim();
      if (grp && grp !== 'Standard Options' && grp !== 'Custom Preset') {
        if (!groupedOptions[grp]) groupedOptions[grp] = [];
        groupedOptions[grp].push(o);
      } else {
        ungroupedOptions.push(o);
      }
    });

    return (
      <div className={`mt-1 flex items-center gap-1 ${colorStyles.box} p-1 rounded-lg border`}>
        <span className={`text-[10px] font-bold ${colorStyles.label} shrink-0`}>
          Select:
        </span>
        <select
          value={matchedOpt ? matchedOpt.name : ''}
          onChange={(e) => {
            const selName = e.target.value;
            const opt = optionsList.find(o => o.name === selName);
            if (opt) handleSelectOption(opt);
          }}
          className={`w-full text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-1.5 py-0.5 ${colorStyles.select} focus:outline-none focus:ring-1 cursor-pointer`}
          title={`Select ${matchedDropdown.name} Option`}
        >
          <option value="">-- Select Option --</option>
          {ungroupedOptions.map((p, pIdx) => {
            const cleanSpecs = (p.specs || '').trim();
            const cleanName = (p.name || '').toLowerCase();
            const cleanSpecAlpha = cleanSpecs.toLowerCase().replace(/[^a-z0-9]/g, '');
            const isRedundant = cleanSpecAlpha && cleanName.replace(/[^a-z0-9]/g, '').includes(cleanSpecAlpha);
            return (
              <option key={`ungrouped-${pIdx}`} value={p.name}>
                {p.name} {cleanSpecs && !isRedundant ? `(${cleanSpecs})` : ''} {p.rate > 0 ? `(₹${p.rate})` : ''}
              </option>
            );
          })}
          {Object.entries(groupedOptions).map(([grpName, groupOpts]) => (
            <optgroup key={grpName} label={grpName}>
              {groupOpts.map((p, pIdx) => {
                const cleanSpecs = (p.specs || '').trim();
                const cleanName = (p.name || '').toLowerCase();
                const cleanSpecAlpha = cleanSpecs.toLowerCase().replace(/[^a-z0-9]/g, '');
                const isRedundant = cleanSpecAlpha && cleanName.replace(/[^a-z0-9]/g, '').includes(cleanSpecAlpha);
                return (
                  <option key={pIdx} value={p.name}>
                    {p.name} {cleanSpecs && !isRedundant ? `(${cleanSpecs})` : ''} {p.rate > 0 ? `(₹${p.rate})` : ''}
                  </option>
                );
              })}
            </optgroup>
          ))}
        </select>
      </div>
    );
  };

  const squirePipeOptions = useMemo(() => {
    if (structureMaterialsList && structureMaterialsList.length > 0) {
      return structureMaterialsList.map(m => ({
        id: m.id,
        name: `${m.item} - ${m.unit}${m.kg ? ` (${m.kg} KG)` : ''}`,
        item: m.item,
        gauge: m.unit,
        kg: m.kg,
        default_rate: m.default_rate !== undefined ? m.default_rate : (m.rate || 0),
        unit: 'Kg',
        category: 'Square Pipe'
      }));
    }
    return [
      { name: 'Squire Pipe 1/2" - 14 Gauge (5.5 KG)', item: 'Squire Pipe 1/2"', gauge: '14 Gauge', kg: 5.5, default_rate: 0, unit: 'Kg', category: 'Square Pipe' },
      { name: 'Squire Pipe 1/2" - 16 Gauge (4.0 KG)', item: 'Squire Pipe 1/2"', gauge: '16 Gauge', kg: 4.0, default_rate: 0, unit: 'Kg', category: 'Square Pipe' },
      { name: 'Squire Pipe 1/2" - 18 Gauge (3.2 KG)', item: 'Squire Pipe 1/2"', gauge: '18 Gauge', kg: 3.2, default_rate: 0, unit: 'Kg', category: 'Square Pipe' },
      { name: 'Squire Pipe 3/4" - 14 Gauge (7.2 KG)', item: 'Squire Pipe 3/4"', gauge: '14 Gauge', kg: 7.2, default_rate: 0, unit: 'Kg', category: 'Square Pipe' },
      { name: 'Squire Pipe 3/4" - 16 Gauge (5.0 KG)', item: 'Squire Pipe 3/4"', gauge: '16 Gauge', kg: 5.0, default_rate: 0, unit: 'Kg', category: 'Square Pipe' },
      { name: 'Squire Pipe 1" - 14 Gauge (7.2 KG)', item: 'Squire Pipe 1"', gauge: '14 Gauge', kg: 7.2, default_rate: 0, unit: 'Kg', category: 'Square Pipe' },
      { name: 'Squire Pipe 1" - 16 Gauge (6.3 KG)', item: 'Squire Pipe 1"', gauge: '16 Gauge', kg: 6.3, default_rate: 0, unit: 'Kg', category: 'Square Pipe' },
      { name: 'Squire Pipe 1" - 18 Gauge (5.5 KG)', item: 'Squire Pipe 1"', gauge: '18 Gauge', kg: 5.5, default_rate: 0, unit: 'Kg', category: 'Square Pipe' },
      { name: 'Squire Pipe 1.25" - 16 Gauge (7.4 KG)', item: 'Squire Pipe 1.1/4"', gauge: '16 Gauge', kg: 7.4, default_rate: 0, unit: 'Kg', category: 'Square Pipe' },
      { name: 'Squire Pipe 1.5" - 16 Gauge (9.6 KG)', item: 'Squire Pipe 1.5"', gauge: '16 Gauge', kg: 9.6, default_rate: 0, unit: 'Kg', category: 'Square Pipe' },
      { name: 'Squire Pipe 2" - 16 Gauge (12.8 KG)', item: 'Squire Pipe 2"', gauge: '16 Gauge', kg: 12.8, default_rate: 0, unit: 'Kg', category: 'Square Pipe' },
      { name: 'Squire Pipe 2" x 1" - 16 Gauge (9.6 KG)', item: 'Squire Pipe 2" x 1"', gauge: '16 Gauge', kg: 9.6, default_rate: 0, unit: 'Kg', category: 'Square Pipe' },
      { name: 'Squire Pipe 3" x 1.5" - 16 Gauge (15.4 KG)', item: 'Squire Pipe 3" X 1.5"', gauge: '16 Gauge', kg: 15.4, default_rate: 0, unit: 'Kg', category: 'Square Pipe' },
      { name: 'Squire Pipe 4" x 2" - 14 Gauge (24.8 KG)', item: 'Squire Pipe 4" x 2"', gauge: '14 Gauge', kg: 24.8, default_rate: 0, unit: 'Kg', category: 'Square Pipe' }
    ];
  }, [structureMaterialsList]);

  // Group square pipes by profile type (e.g. Squire Pipe 1/2", Squire Pipe 3/4", Squire Pipe 1", etc.)
  const squirePipeGroups = useMemo(() => {
    const list = (structureMaterialsList && structureMaterialsList.length > 0)
      ? structureMaterialsList
      : squirePipeOptions.map(p => ({
          id: p.id || p.name,
          item: p.item,
          unit: p.gauge,
          kg: p.kg,
          rate: p.default_rate || 0
        }));

    const groups = {};
    list.forEach(m => {
      const groupName = m.item || 'Squire Pipe';
      if (!groups[groupName]) {
        groups[groupName] = [];
      }
      const label = `${m.unit || m.gauge || ''}${m.kg ? ` (${m.kg} KG)` : ''}`.trim();
      const fullName = `${groupName} - ${label}`;
      groups[groupName].push({
        id: m.id || `${groupName}_${m.unit}_${m.kg}`,
        groupName,
        label,
        gauge: m.unit || m.gauge || '',
        kg: m.kg,
        fullName,
        rate: m.rate !== undefined ? m.rate : (m.default_rate || 0)
      });
    });
    return groups;
  }, [structureMaterialsList, squirePipeOptions]);

  const findSelectedSquirePipe = (name, description) => {
    if (!name || name === 'Squire Pipe') return '';
    const cleanName = (name || '').trim().toLowerCase();
    const cleanDesc = (description || '').trim().toLowerCase();

    // 1. Exact full name match
    const exact = squirePipeOptions.find(p => p.name && p.name.trim().toLowerCase() === cleanName);
    if (exact) return String(exact.id);

    // 2. Exact item and description/gauge match
    const matchItemAndGauge = squirePipeOptions.find(p => {
      const pItem = (p.item || '').toLowerCase();
      const pGauge = (p.gauge || '').toLowerCase();
      return (pItem === cleanName || cleanName.includes(pItem)) &&
             (cleanDesc && pGauge && cleanDesc.includes(pGauge));
    });
    if (matchItemAndGauge) return String(matchItemAndGauge.id);

    // 3. Match if item name contains both profile and gauge
    const partialMatch = squirePipeOptions.find(p => {
      return p.name && (
        p.name.toLowerCase().includes(cleanName) ||
        cleanName.includes(p.name.toLowerCase())
      );
    });
    return partialMatch ? String(partialMatch.id) : '';
  };

  // Dynamic list of all structure & frame options (MS Square Pipes, Structure Master Materials, Custom Structure Dropdowns)
  const allStructureOptions = useMemo(() => {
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

    // 1. Custom Dropdown groups and options applicable to structure (target_section === 'structure' || 'all')
    (customDropdownConfigs || []).forEach(config => {
      const isStructureTarget = !config.target_section || config.target_section === 'all' || config.target_section === 'structure';
      if (!isStructureTarget) return;

      const firstOpt = Array.isArray(config.options) && config.options.length > 0 ? config.options[0] : null;

      // Add the dropdown group itself as a selectable master entry
      add({
        id: `custom_grp_${config.id}`,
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

      // Add each individual option inside this dropdown
      (config.options || []).forEach((opt, optIdx) => {
        add({
          id: `custom_opt_${config.id}_${optIdx}`,
          name: opt.name,
          item: opt.name,
          category: config.name,
          unit: opt.unit || 'NOS',
          default_rate: opt.rate !== undefined ? opt.rate : (opt.default_rate || 0),
          rate: opt.rate !== undefined ? opt.rate : (opt.default_rate || 0),
          specs: opt.specs,
          gauge: opt.group || '',
          kg: opt.qty,
          is_custom_dropdown_option: true,
          custom_dropdown_id: config.id,
          custom_dropdown_name: config.name
        });
      });
    });

    // 2. All Square Pipes and Structure Materials (from structureMaterialsList / squirePipeOptions)
    squirePipeOptions.forEach(p => {
      add(p);
    });

    // 3. Master Materials from catalog with category 'Structure' or 'Frame'
    (materialsList || []).forEach(m => {
      const cat = (m.category || '').toLowerCase();
      if (cat.includes('structure') || cat.includes('frame')) {
        add({
          id: `mat_${m.id}`,
          name: m.name,
          item: m.name,
          category: 'Structure Master',
          unit: m.unit || 'NOS',
          default_rate: m.default_rate !== undefined ? m.default_rate : (m.rate || 0),
          rate: m.default_rate !== undefined ? m.default_rate : (m.rate || 0)
        });
      }
    });

    return list;
  }, [customDropdownConfigs, squirePipeOptions, materialsList]);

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

  const structureDropdownConfigs = useMemo(() => {
    return (customDropdownConfigs || []).filter(c => 
      !c.target_section || c.target_section === 'all' || c.target_section === 'structure'
    );
  }, [customDropdownConfigs]);

  const isFrameIncluded = currentProduct.include_frame !== undefined
    ? Boolean(currentProduct.include_frame)
    : (quoteData.include_frame !== undefined ? Boolean(quoteData.include_frame) : false);

  // 1. MAIN MATERIAL ITEM HANDLERS (ADD, EDIT, DELETE)
  const handleMaterialChange = (index, field, value) => {
    if (field === 'name' && currentMaterials[index].name?.trim().toLowerCase() === value.trim().toLowerCase()) return;
    const updatedItems = [...currentMaterials];
    const currentItem = { ...updatedItems[index], [field]: value };

    // If material name changes, auto-populate default rate, unit, and standard width/height specs
    if (field === 'name') {
      const matchedDropdown = matchCustomDropdown(value, 'material');
      if (matchedDropdown) {
        currentItem.custom_dropdown_id = matchedDropdown.id;
        currentItem.custom_dropdown_name = matchedDropdown.name;
      } else {
        currentItem.custom_dropdown_id = null;
        currentItem.custom_dropdown_name = null;
      }

      const matchedOpt = allMaterialOptions.find(o => (o.name || '').trim().toLowerCase() === (value || '').trim().toLowerCase());
      if (matchedOpt && matchedOpt.is_custom_dropdown_option) {
        currentItem.name = matchedOpt.name;
        currentItem.custom_dropdown_id = matchedOpt.custom_dropdown_id;
        currentItem.custom_dropdown_name = matchedOpt.custom_dropdown_name;
        if (matchedOpt.specs) currentItem.description = matchedOpt.specs;
        if (matchedOpt.unit) currentItem.unit = matchedOpt.unit;
        if (matchedOpt.default_rate > 0 || matchedOpt.rate > 0) {
          currentItem.rate = matchedOpt.default_rate || matchedOpt.rate;
        }
      } else if (matchedOpt && matchedOpt.is_custom_dropdown_group) {
        currentItem.name = matchedOpt.name;
        currentItem.custom_dropdown_id = matchedOpt.custom_dropdown_id;
        currentItem.custom_dropdown_name = matchedOpt.custom_dropdown_name;
        const first = Array.isArray(matchedOpt.options) && matchedOpt.options.length > 0 ? matchedOpt.options[0] : null;
        if (first) {
          if (first.specs) currentItem.description = first.specs;
          if (first.unit) currentItem.unit = first.unit;
          if (first.rate > 0) currentItem.rate = first.rate;
        }
      } else if (isPowerSupplyItem(value)) {
        const matchedPs = matchPowerSupply(value, currentItem.description);
        if (matchedPs) {
          currentItem.name = matchedPs.name;
          currentItem.description = `${matchedPs.wattage} - ${matchedPs.warranty}`;
          currentItem.rate = matchedPs.rate !== undefined ? matchedPs.rate : currentItem.rate;
          currentItem.unit = matchedPs.unit || 'nos';
        } else {
          const defaultPs = POWER_SUPPLY_OPTIONS[0];
          currentItem.name = defaultPs.name;
          currentItem.description = `${defaultPs.wattage} - ${defaultPs.warranty}`;
          currentItem.rate = defaultPs.rate;
          currentItem.unit = defaultPs.unit || 'nos';
        }
      } else {
        const matchedMat = materialsList.find(m => (m.name || '').trim().toLowerCase() === (value || '').trim().toLowerCase());
        if (matchedMat) {
          const selectedRate = matchedMat.default_rate !== undefined ? matchedMat.default_rate : (matchedMat.rate !== undefined ? matchedMat.rate : currentItem.rate);
          currentItem.rate = selectedRate;
          currentItem.unit = matchedMat.unit || currentItem.unit || 'Sq.Ft';
          if (!currentItem.dim_unit) {
            currentItem.dim_unit = getDefaultDimUnit(currentItem.unit);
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

        // Auto-calculate channel bending charge in expenses if present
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
                  qty: rawVal,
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
      if (!currentItem.dim_unit) {
        currentItem.dim_unit = getDefaultDimUnit(currentItem.unit);
      }
      const w = parseFloat(currentItem.width) || 0;
      const h = parseFloat(currentItem.height) || 0;
      if (field === 'sqft') {
        // Manual quantity override
        currentItem.sqft = value === '' ? '' : (parseFloat(value) || 0);
      } else if (w > 0 && h > 0) {
        // Standard equation based on unit
        currentItem.sqft = calculateMaterialMeasure(currentItem);
      } else if (field === 'width' || field === 'height' || field === 'unit' || field === 'dim_unit') {
        currentItem.sqft = calculateMaterialMeasure(currentItem);
      }
    } else {
      // Non-dimensional unit (nos, Roll, pkt, LS, Kg, Ltr, PC): Clear width & height
      currentItem.width = '';
      currentItem.height = '';
      currentItem.dim_unit = '';
      if (field === 'sqft') {
        currentItem.sqft = value === '' ? '' : (parseFloat(value) || 0);
      } else if (currentItem.sqft === undefined || currentItem.sqft === '' || currentItem.sqft === 0) {
        currentItem.sqft = 0;
      }
    }

    Object.assign(currentItem, syncMeterMeasure(currentItem, field, updatedItems[index]));
    const qty = (currentItem.sqft !== '' && currentItem.sqft !== undefined && currentItem.sqft !== null) ? (parseFloat(currentItem.sqft) || 0) : 0;
    currentItem.total = Number((qty * rate).toFixed(2));
    updatedItems[index] = currentItem;

    const payload = { material_items: updatedItems };
    if (expensesChanged) {
      payload.expenses = updatedExpenses;
    }
    updateQuoteData(payload);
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

  const saveMaterialRate = async (item, input) => {
    if (readOnly || !item.name?.trim() || !input.value || input.value === input.dataset.initialRate) return;
    const rate = input.valueAsNumber;
    if (!Number.isFinite(rate) || rate < 0) return;
    try {
      await axios.post('/api/materials/quotation-rate', { name: item.name, unit: item.unit, rate });
      onRefreshMaterials?.();
    } catch (err) {
      alert(err.response?.data?.error || 'Could not save the rate in Materials Master.');
    }
  };

  const handleAddMaterialRow = (material = {}) => {
    const newItem = {
      id: Date.now(),
      name: material.name || '',
      description: material.description || '',
      width: '',
      height: '',
      dim_unit: 'in',
      sqft: '',
      unit: material.unit || 'SQFT',
      rate: material.rate ?? 0,
      total: 0
    };
    Object.assign(newItem, syncMeterMeasure(newItem, 'name'));
    newItem.total = Number(((Number(newItem.sqft) || 0) * newItem.rate).toFixed(2));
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
    const defaultPs = POWER_SUPPLY_OPTIONS[0];
    const newItem = {
      id: Date.now(),
      name: defaultPs.name,
      description: `${defaultPs.wattage} - ${defaultPs.warranty}`,
      width: '',
      height: '',
      dim_unit: 'in',
      sqft: 1,
      unit: 'nos',
      rate: defaultPs.rate,
      total: defaultPs.rate,
      custom_dropdown_id: matchedConfig?.id || null,
      custom_dropdown_name: matchedConfig?.name || null,
      custom_dropdown_option_name: ''
    };
    handleApplyPowerSupplies([newItem]);
  };

  const handleAddLedStripRow = () => {
    const matchedConfig = (customDropdownConfigs || []).find(c => {
      const name = (c.name || '').toLowerCase();
      const kw = (c.trigger_keywords || '').toLowerCase();
      return name.includes('strip') || kw.includes('led strip');
    });

    const firstOpt = matchedConfig?.options?.[0];
    const defaultName = firstOpt?.name || 'LED Strip White 14000 K - 9W';
    const defaultRate = firstOpt?.rate !== undefined && firstOpt?.rate !== null && firstOpt?.rate !== '' ? firstOpt.rate : 55;
    const defaultUnit = firstOpt?.unit || 'MTR';
    const defaultSpecs = firstOpt?.specs || '';

    const newItem = {
      id: Date.now(),
      name: defaultName,
      description: defaultSpecs,
      width: '',
      height: '',
      dim_unit: 'in',
      sqft: '',
      unit: defaultUnit,
      rate: defaultRate,
      total: 0,
      custom_dropdown_id: matchedConfig?.id || null,
      custom_dropdown_name: matchedConfig?.name || null
    };
    updateQuoteData({ material_items: [...currentMaterials, newItem] });
    scrollToRowElement('tbody tr[data-material-row="true"]', false);
  };

  const handleAddLedModuleRow = () => {
    const matchedConfig = (customDropdownConfigs || []).find(c => {
      const name = (c.name || '').toLowerCase();
      const kw = (c.trigger_keywords || '').toLowerCase();
      return name.includes('module') || kw.includes('led module');
    });

    const firstOpt = matchedConfig?.options?.[0];
    const defaultName = firstOpt?.name || 'LED Module 1.5 W';
    const defaultRate = firstOpt?.rate !== undefined && firstOpt?.rate !== null && firstOpt?.rate !== '' ? firstOpt.rate : 11;
    const defaultUnit = firstOpt?.unit || 'NOS';
    const defaultSpecs = firstOpt?.specs || '';

    const newItem = {
      id: Date.now(),
      name: defaultName,
      description: defaultSpecs,
      width: '',
      height: '',
      dim_unit: 'in',
      sqft: '',
      unit: defaultUnit,
      rate: defaultRate,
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

    const firstOpt = matchedConfig?.options?.[0];
    const defaultName = firstOpt?.name || 'Eco solvent + lamination';
    const defaultRate = firstOpt?.rate !== undefined && firstOpt?.rate !== null && firstOpt?.rate !== '' ? firstOpt.rate : 41;
    const defaultUnit = firstOpt?.unit || 'SQFT';
    const defaultSpecs = firstOpt?.specs || '';

    const newItem = {
      id: Date.now(),
      name: defaultName,
      description: defaultSpecs,
      width: '',
      height: '',
      dim_unit: 'in',
      sqft: '',
      unit: defaultUnit,
      rate: defaultRate,
      total: 0,
      custom_dropdown_id: matchedConfig?.id || null,
      custom_dropdown_name: matchedConfig?.name || null
    };
    updateQuoteData({ material_items: [...currentMaterials, newItem] });
    scrollToRowElement('tbody tr[data-material-row="true"]', false);
  };

  const handleTableLastField = () => {
    handleAddMaterialRow();
  };

  const handleDeleteMaterialRow = (index) => {
    const updated = currentMaterials.filter((_, i) => i !== index);
    updateQuoteData({ material_items: updated });
  };

  const handleDuplicateMaterialRow = (index) => {
    const itemToCopy = currentMaterials[index];
    if (!itemToCopy) return;
    const newItem = { ...itemToCopy, id: Date.now() };
    const updated = [...currentMaterials];
    updated.splice(index + 1, 0, newItem);
    updateQuoteData({ material_items: updated });
    scrollToRowElement(index + 1, false);
  };

  const handleInsertMaterialRowBelow = (index) => {
    const newItem = {
      id: Date.now(),
      name: '',
      description: '',
      width: '',
      height: '',
      dim_unit: 'in',
      sqft: '',
      unit: 'SQFT',
      rate: 0,
      total: 0
    };
    const updated = [...currentMaterials];
    updated.splice(index + 1, 0, newItem);
    updateQuoteData({ material_items: updated });
    scrollToRowElement(index + 1, true);
  };

  const handleMoveMaterialRow = (index, direction) => {
    const items = [...currentMaterials];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= items.length) return;
    const temp = items[index];
    items[index] = items[targetIndex];
    items[targetIndex] = temp;
    updateQuoteData({ material_items: items });
  };

  const handleCncStep = (materialItem, idx, delta) => {
    const rawVal = parseFloat(materialItem.sqft);
    if (isNaN(rawVal) || rawVal <= 0) return;

    const currentMultiplier = parseInt(materialItem.cnc_multiplier, 10) || 0;
    if (delta < 0 && currentMultiplier <= 0) return;

    const newMultiplier = Math.max(0, currentMultiplier + delta);
    const qtyChange = Number((delta * rawVal).toFixed(2));

    const updatedMaterials = [...currentMaterials];
    updatedMaterials[idx] = {
      ...updatedMaterials[idx],
      cnc_multiplier: newMultiplier
    };

    const raw = currentExpenses;
    let newCncQty = 0;
    let found = false;
    let updatedExpenses;

    if (Array.isArray(raw)) {
      updatedExpenses = raw.map((item, i) => {
        const itemKey = (typeof item === 'object' && item !== null)
          ? (item.key || (item.name ? item.name.trim().toLowerCase().replace(/[^a-z0-9]/g, '_') : `charge_${i + 1}`))
          : `charge_${i + 1}`;
        const name = (typeof item === 'object' && item !== null) ? (item.name || '') : '';
        const isCnc = !found && ((itemKey && itemKey.includes('cnc')) || isCncCuttingCharge(name));
        if (isCnc) {
          found = true;
          const current = (typeof item === 'object' && item !== null) ? { ...item } : { name: 'CNC Cutting Charge', rate: 15, unit: 'Sq.Ft' };
          const oldQty = parseFloat(current.qty !== undefined ? current.qty : 0) || 0;
          newCncQty = Math.max(0, Number((oldQty + qtyChange).toFixed(2)));
          const rate = parseFloat(current.rate !== undefined ? current.rate : 15) || 15;
          current.qty = newCncQty;
          current.amount = Number((newCncQty * rate).toFixed(2));
          return current;
        }
        return item;
      });

      if (!found && delta > 0) {
        newCncQty = rawVal;
        updatedExpenses.push({
          key: 'cnc_cutting_charge',
          name: 'CNC Cutting Charge',
          size: '3 mm',
          unit: 'Sq.Ft',
          qty: newCncQty,
          rate: 15,
          amount: Number((newCncQty * 15).toFixed(2))
        });
      }
    } else {
      updatedExpenses = { ...raw };
      const keys = Object.keys(updatedExpenses);
      const matchedKey = keys.find(k => k === 'cnc_cutting_charge' || k === 'cnc' || k.toLowerCase().includes('cnc') || isCncCuttingCharge(updatedExpenses[k]?.name));

      const targetKey = matchedKey || 'cnc_cutting_charge';
      const current = (typeof updatedExpenses[targetKey] === 'object' && updatedExpenses[targetKey] !== null)
        ? { ...updatedExpenses[targetKey] }
        : {
            name: 'CNC Cutting Charge',
            size: '3 mm',
            unit: 'Sq.Ft',
            qty: 0,
            rate: 15,
            amount: 0
          };

      const oldQty = parseFloat(current.qty !== undefined ? current.qty : 0) || 0;
      newCncQty = Math.max(0, Number((oldQty + qtyChange).toFixed(2)));
      const rate = parseFloat(current.rate !== undefined ? current.rate : 15) || 15;

      updatedExpenses[targetKey] = {
        ...current,
        name: current.name || 'CNC Cutting Charge',
        size: current.size || '3 mm',
        unit: current.unit || 'Sq.Ft',
        qty: newCncQty,
        rate: rate,
        amount: Number((newCncQty * rate).toFixed(2))
      };
    }

    updateQuoteData({
      material_items: updatedMaterials,
      expenses: updatedExpenses
    });

    setRecentlyAddedCncId(materialItem.id || idx);

    setTimeout(() => {
      setRecentlyAddedCncId(null);
    }, 1200);
  };

  // 2. LABOUR & OTHER CHARGES HANDLERS (ADD, EDIT, DELETE, REORDER)
  const handleExpenseFieldChange = (key, field, value) => {
    const raw = currentExpenses;
    let updatedExpenses;

    if (Array.isArray(raw)) {
      updatedExpenses = raw.map((item, idx) => {
        const itemKey = (typeof item === 'object' && item !== null)
          ? (item.key || (item.name ? item.name.trim().toLowerCase().replace(/[^a-z0-9]/g, '_') : `charge_${idx + 1}`))
          : `charge_${idx + 1}`;
        if (itemKey === key) {
          const current = (typeof item === 'object' && item !== null) ? { ...item } : { amount: parseFloat(item) || 0 };
          current[field] = value;
          if (field === 'qty' || field === 'rate') {
            const q = field === 'qty' ? (parseFloat(value) || 0) : (parseFloat(current.qty) || 0);
            const r = field === 'rate' ? (parseFloat(value) || 0) : (parseFloat(current.rate) || 0);
            current.amount = Number((q * r).toFixed(2));
          } else if (field === 'amount') {
            const a = parseFloat(value) || 0;
            const q = parseFloat(current.qty) || 0;
            current.amount = a;
            current.rate = q > 0 ? Number((a / q).toFixed(2)) : a;
          }
          return current;
        }
        return item;
      });
    } else {
      updatedExpenses = { ...raw };
      const currentVal = updatedExpenses[key];
      const defaultName = key.split('_').filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      const currentObj = (typeof currentVal === 'object' && currentVal !== null)
        ? { ...currentVal }
        : {
            name: defaultName,
            size: '-',
            unit: 'Job',
            qty: 0,
            rate: parseFloat(currentVal) || 0,
            amount: 0
          };

      currentObj[field] = value;

      if (field === 'qty' || field === 'rate') {
        const q = field === 'qty' ? (parseFloat(value) || 0) : (parseFloat(currentObj.qty) || 0);
        const r = field === 'rate' ? (parseFloat(value) || 0) : (parseFloat(currentObj.rate) || 0);
        currentObj.amount = Number((q * r).toFixed(2));
      } else if (field === 'amount') {
        const a = parseFloat(value) || 0;
        const q = parseFloat(currentObj.qty) || 0;
        currentObj.amount = a;
        currentObj.rate = q > 0 ? Number((a / q).toFixed(2)) : a;
      }

      updatedExpenses[key] = currentObj;
    }

    updateQuoteData({ expenses: updatedExpenses });
  };

  const handleExpenseMultipleFieldsChange = (key, fieldsObj) => {
    const raw = currentExpenses;
    let updatedExpenses;

    if (Array.isArray(raw)) {
      updatedExpenses = raw.map((item, idx) => {
        const itemKey = (typeof item === 'object' && item !== null)
          ? (item.key || (item.name ? item.name.trim().toLowerCase().replace(/[^a-z0-9]/g, '_') : `charge_${idx + 1}`))
          : `charge_${idx + 1}`;
        if (itemKey === key) {
          const current = (typeof item === 'object' && item !== null) ? { ...item } : { amount: parseFloat(item) || 0 };
          Object.assign(current, fieldsObj);
          const q = parseFloat(current.qty !== undefined ? current.qty : 1) || 1;
          const r = parseFloat(current.rate !== undefined ? current.rate : 0) || 0;
          current.amount = Number((q * r).toFixed(2));
          return current;
        }
        return item;
      });
    } else {
      updatedExpenses = { ...raw };
      const currentVal = updatedExpenses[key];
      const defaultName = key.split('_').filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      const currentObj = (typeof currentVal === 'object' && currentVal !== null)
        ? { ...currentVal }
        : {
            name: defaultName,
            size: '-',
            unit: 'LS',
            qty: 1,
            rate: parseFloat(currentVal) || 0,
            amount: parseFloat(currentVal) || 0
          };

      Object.assign(currentObj, fieldsObj);
      const q = parseFloat(currentObj.qty !== undefined ? currentObj.qty : 1) || 1;
      const r = parseFloat(currentObj.rate !== undefined ? currentObj.rate : 0) || 0;
      currentObj.amount = Number((q * r).toFixed(2));

      updatedExpenses[key] = currentObj;
    }

    updateQuoteData({ expenses: updatedExpenses });
  };

  const appendExpenseRow = ({ name, size = '-', unit = 'Job', qty = 1, rate = 0, amount }) => {
    const cleanName = String(name || '').trim();
    if (!cleanName) return;
    const baseKey = cleanName.toLowerCase().replace(/[^a-z0-9]/g, '_');
    const parsedQty = parseFloat(qty);
    const q = Number.isFinite(parsedQty) ? parsedQty : 1;
    const r = parseFloat(rate) || 0;
    const amt = amount !== undefined && amount !== '' ? (parseFloat(amount) || 0) : Number((q * r).toFixed(2));
    const newRow = { name: cleanName, size: String(size || '-').trim() || '-', unit, qty: q, rate: r, amount: amt };

    const raw = currentExpenses;
    let updatedExpenses;
    if (Array.isArray(raw)) {
      updatedExpenses = [...raw, { key: `${baseKey}_${Date.now()}`, ...newRow }];
    } else {
      const uniqueKey = raw[baseKey] ? `${baseKey}_${Date.now()}` : baseKey;
      updatedExpenses = { ...raw, [uniqueKey]: newRow };
    }
    updateQuoteData({ expenses: updatedExpenses });
    scrollToRowElement('tbody tr[data-labor-row="true"]', false);
  };

  const handleSelectLaborPreset = (id) => {
    setNewLaborPreset(id);
    const preset = LABOUR_CHARGE_GROUPS.flatMap(group => group.charges).find(charge => charge.id === id);
    setNewLaborName(preset?.name ?? '');
    setNewLaborSize(preset?.size ?? '-');
    setNewLaborUnit(preset?.unit ?? 'Job');
    setNewLaborRate(preset ? String(preset.rate) : '');
    setNewLaborAmount(preset ? ((parseFloat(newLaborQty) || 0) * preset.rate).toFixed(2) : '');
  };

  const handleAddCustomLabor = (e) => {
    e.preventDefault();
    if (!newLaborName.trim()) return;
    const r = parseFloat(newLaborRate) || (parseFloat(newLaborAmount) || 0);
    appendExpenseRow({
      name: newLaborName,
      size: newLaborSize,
      unit: newLaborUnit || 'Job',
      qty: newLaborQty,
      rate: r,
      amount: newLaborAmount
    });
    setNewLaborName('');
    setNewLaborPreset('');
    setNewLaborSize('-');
    setNewLaborUnit('Job');
    setNewLaborQty('1');
    setNewLaborRate('');
    setNewLaborAmount('');
    setShowAddLaborInput(false);
  };

  const handleDeleteLaborRow = (key) => {
    const raw = currentExpenses;
    let updatedExpenses;
    if (Array.isArray(raw)) {
      updatedExpenses = raw.filter((item, idx) => {
        const itemKey = (typeof item === 'object' && item !== null)
          ? (item.key || (item.name ? item.name.trim().toLowerCase().replace(/[^a-z0-9]/g, '_') : `charge_${idx + 1}`))
          : `charge_${idx + 1}`;
        return itemKey !== key;
      });
    } else {
      updatedExpenses = { ...raw };
      delete updatedExpenses[key];
    }
    updateQuoteData({ expenses: updatedExpenses });
  };

  const handleInsertLaborRowBelow = (index) => {
    const newRow = {
      key: `charge_${Date.now()}`,
      name: 'Custom Labour Charge',
      size: '-',
      unit: 'Job',
      qty: 1,
      rate: 0,
      amount: 0
    };

    const entries = expenseEntries.map(e => ({ ...e }));
    entries.splice(index + 1, 0, newRow);
    updateQuoteData({ expenses: entries });
    scrollToRowElement('tbody tr[data-labor-row="true"]', false);
  };

  const handleDuplicateLaborRow = (index) => {
    const entries = expenseEntries.map(e => ({ ...e }));
    const itemToCopy = entries[index];
    if (!itemToCopy) return;
    const newRow = { ...itemToCopy, key: `charge_${Date.now()}` };
    entries.splice(index + 1, 0, newRow);
    updateQuoteData({ expenses: entries });
    scrollToRowElement('tbody tr[data-labor-row="true"]', false);
  };

  const handleMoveLaborRow = (index, direction) => {
    const entries = expenseEntries.map(e => ({ ...e }));
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= entries.length) return;
    const temp = entries[index];
    entries[index] = entries[targetIndex];
    entries[targetIndex] = temp;
    updateQuoteData({ expenses: entries });
  };

  // 2. STRUCTURE & FRAME MATERIALS HANDLERS (TOGGLE, ADD, EDIT, DELETE, REORDER)
  const handleToggleIncludeFrame = (enabled) => {
    if (enabled && currentFrameItems.length === 0) {
      handleAddFrameworkRow();
      return;
    }
    updateQuoteData({ include_frame: Boolean(enabled) });
  };

  const handleFrameChange = (index, field, value) => {
    const updated = [...currentFrameItems];
    const currentItem = { ...updated[index], [field]: value };

    if (field === 'name') {
      const cleanVal = (value || '').trim().toLowerCase();
      // 1. Check if matches any item in allStructureOptions
      const matched = allStructureOptions.find(p => 
        (p.name && p.name.trim().toLowerCase() === cleanVal) || 
        (p.item && p.item.trim().toLowerCase() === cleanVal)
      );

      // 2. Check if matches a Custom Dropdown config directly
      const matchedDropdown = matchCustomDropdown(value, 'structure');

      if (matched && matched.is_custom_dropdown_option) {
        currentItem.name = matched.name;
        currentItem.custom_dropdown_id = matched.custom_dropdown_id;
        currentItem.custom_dropdown_name = matched.custom_dropdown_name;
        currentItem.description = matched.specs || matched.gauge || currentItem.description || '';
        currentItem.gauge = matched.gauge || '-';
        currentItem.unit = matched.unit || 'NOS';
        if (matched.kg !== undefined && matched.kg !== null && matched.kg !== '') {
          currentItem.kg = matched.kg;
        }
        if (matched.default_rate > 0 || matched.rate > 0) {
          currentItem.rate = matched.default_rate || matched.rate;
        }
      } else if (matched && matched.is_custom_dropdown_group) {
        currentItem.name = matched.name;
        currentItem.custom_dropdown_id = matched.custom_dropdown_id;
        currentItem.custom_dropdown_name = matched.custom_dropdown_name;
        const firstOpt = Array.isArray(matched.options) && matched.options.length > 0 ? matched.options[0] : null;
        if (firstOpt) {
          currentItem.name = firstOpt.name;
          currentItem.description = firstOpt.specs || firstOpt.group || '';
          currentItem.unit = firstOpt.unit || matched.unit || 'NOS';
          if (firstOpt.rate > 0) currentItem.rate = firstOpt.rate;
          if (firstOpt.qty) currentItem.kg = firstOpt.qty;
        }
      } else if (matchedDropdown) {
        currentItem.name = value;
        currentItem.custom_dropdown_id = matchedDropdown.id;
        currentItem.custom_dropdown_name = matchedDropdown.name;
        const firstOpt = Array.isArray(matchedDropdown.options) && matchedDropdown.options.length > 0 ? matchedDropdown.options[0] : null;
        if (firstOpt && (!currentItem.rate || currentItem.rate === 0)) {
          currentItem.description = firstOpt.specs || firstOpt.group || '';
          currentItem.unit = firstOpt.unit || 'NOS';
          currentItem.rate = firstOpt.rate || 0;
          if (firstOpt.qty) currentItem.kg = firstOpt.qty;
        }
      } else if (matched) {
        currentItem.name = matched.name || matched.item || value;
        currentItem.gauge = matched.gauge || currentItem.gauge || '';
        currentItem.kg = matched.kg !== undefined ? matched.kg : currentItem.kg;
        currentItem.description = `${matched.gauge || ''} (${matched.kg ? `${matched.kg} KG` : ''})`.trim() || currentItem.description;
        currentItem.unit = matched.unit || 'Kg';
        const newRate = (matched.default_rate !== undefined && matched.default_rate > 0)
          ? matched.default_rate
          : ((matched.rate !== undefined && matched.rate > 0) ? matched.rate : 0);
        if (newRate > 0) {
          currentItem.rate = newRate;
        }
      } else {
        currentItem.name = value;
      }

      if (!currentItem.sqft || parseFloat(currentItem.sqft) <= 0) {
        currentItem.sqft = 1;
      }
    }

    if (field === 'description') {
      const match = String(value).match(/([\d.]+)\s*kg/i);
      if (match) {
        const parsedKg = parseFloat(match[1]);
        if (!isNaN(parsedKg) && parsedKg > 0) {
          currentItem.kg = parsedKg;
        }
      }
    }

    const isWeight = isFrameWeightApplicable(currentItem);
    const weight = isWeight ? getFrameItemWeight(currentItem) : 1;
    const qty = (currentItem.sqft !== '' && currentItem.sqft !== undefined && currentItem.sqft !== null) ? (parseFloat(currentItem.sqft) || 0) : 0;
    const rate = (currentItem.rate !== '' && currentItem.rate !== undefined && currentItem.rate !== null) ? (parseFloat(currentItem.rate) || 0) : 0;
    currentItem.total = Number((weight * qty * rate).toFixed(2));
    currentItem.amount = currentItem.total;
    updated[index] = currentItem;
    updateQuoteData({ frame_items: updated });
  };

  const handleAddAluminiumSectionFrameRow = () => {
    const config = (customDropdownConfigs || []).find(c => {
      const kw = (c.trigger_keywords || c.name || '').toLowerCase();
      return kw.includes('aluminium section') || kw.includes('aluminum section') || kw.includes('alu section');
    });
    const firstOpt = config?.options?.[0];
    const newItem = {
      id: Date.now(),
      name: firstOpt?.name || 'Aluminium Section 40 mm X 25 mm 0.9 Kg',
      description: firstOpt?.specs || '40 mm X 25 mm 0.9 Kg',
      gauge: '-',
      kg: firstOpt?.qty || '',
      unit: firstOpt?.unit || 'NOS',
      sqft: 1,
      rate: firstOpt?.rate || 435,
      total: firstOpt?.rate || 435,
      amount: firstOpt?.rate || 435,
      custom_dropdown_id: config?.id || null,
      custom_dropdown_name: config?.name || 'Aluminium Section'
    };
    updateQuoteData({
      include_frame: true,
      frame_items: [...currentFrameItems, newItem]
    });
    scrollToRowElement('tbody tr[data-frame-row="true"]', false);
  };

  const handleAddAluminiumAngleFrameRow = () => {
    const config = (customDropdownConfigs || []).find(c => {
      const kw = (c.trigger_keywords || c.name || '').toLowerCase();
      return kw.includes('aluminium angle') || kw.includes('aluminum angle') || kw.includes('alu angle');
    });
    const firstOpt = config?.options?.[0];
    const newItem = {
      id: Date.now(),
      name: firstOpt?.name || 'Aluminium Angle 25 mm X 25 mm',
      description: firstOpt?.specs || '25 mm X 25 mm',
      gauge: '-',
      kg: firstOpt?.qty || '',
      unit: firstOpt?.unit || 'NOS',
      sqft: 1,
      rate: firstOpt?.rate || 440,
      total: firstOpt?.rate || 440,
      amount: firstOpt?.rate || 440,
      custom_dropdown_id: config?.id || null,
      custom_dropdown_name: config?.name || 'Aluminium Angle'
    };
    updateQuoteData({
      include_frame: true,
      frame_items: [...currentFrameItems, newItem]
    });
    scrollToRowElement('tbody tr[data-frame-row="true"]', false);
  };

  const handleAddFramePipeRow = (pipeOption) => {
    const pipe = pipeOption || (structureMaterialsList && structureMaterialsList.length > 0 ? structureMaterialsList[0] : null);
    const pipeKg = pipe ? (pipe.kg !== undefined ? pipe.kg : '') : '';
    const weight = parseFloat(pipeKg) || 1;
    const rate = pipe ? (pipe.default_rate || '') : '';
    const r = parseFloat(rate) || 0;
    const newItem = {
      id: Date.now(),
      name: pipe ? (pipe.name || pipe.item || 'Squire Pipe') : 'Squire Pipe',
      description: pipe ? `${pipe.gauge || pipe.unit || ''} (${pipe.kg ? `${pipe.kg} KG` : ''})`.trim() : '-',
      gauge: pipe ? (pipe.gauge || pipe.unit || '-') : '-',
      kg: pipeKg,
      unit: 'Kg',
      sqft: 1,
      rate: rate,
      total: Number((weight * 1 * r).toFixed(2)),
      amount: Number((weight * 1 * r).toFixed(2))
    };
    updateQuoteData({
      include_frame: true,
      frame_items: [...currentFrameItems, newItem]
    });
    scrollToRowElement('tbody tr[data-frame-row="true"]', false);
  };

  const handleAddFrameLumpSumRow = (itemName) => {
    const newItem = {
      id: Date.now(),
      name: itemName,
      description: '',
      gauge: '-',
      kg: '',
      unit: 'LS',
      sqft: 1,
      rate: 0,
      total: 0,
      amount: 0
    };
    updateQuoteData({
      include_frame: true,
      frame_items: [...currentFrameItems, newItem]
    });
    scrollToRowElement('tbody tr[data-frame-row="true"]', false);
  };

  const handleAddFrameworkRow = () => handleAddFrameLumpSumRow('Frame Work');
  const handleAddFrameLabourChargeRow = () => handleAddFrameLumpSumRow('Labour Charge');

  const handleFrameImageUpload = async (e) => {
    const files = Array.from(e.target.files || []).filter(f => f && f.type.startsWith('image/'));
    e.target.value = '';
    if (files.length === 0) return;

    setUploadingFrameImage(true);
    try {
      const uploadedUrls = [];
      for (const file of files) {
        let url = null;
        try {
          const formData = new FormData();
          formData.append('category', 'frame');
          formData.append('mockup', file);
          const res = await axios.post('/api/export/upload', formData);
          if (res.data && res.data.imageUrl) url = res.data.imageUrl;
        } catch (err) {
          console.warn('Structure image server upload fallback to FileReader:', err);
        }
        if (!url) {
          url = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(file);
          });
        }
        if (url) uploadedUrls.push(url);
      }

      if (uploadedUrls.length > 0) {
        const existing = Array.isArray(currentProduct.frame_images) ? currentProduct.frame_images : [];
        updateQuoteData({
          include_frame: true,
          frame_images: [...existing, ...uploadedUrls]
        });
      }
    } finally {
      setUploadingFrameImage(false);
    }
  };

  const handleRemoveFrameImage = (idxToRemove) => {
    const existing = Array.isArray(currentProduct.frame_images) ? currentProduct.frame_images : [];
    updateQuoteData({
      frame_images: existing.filter((_, idx) => idx !== idxToRemove)
    });
  };

  const handleAddCustomFrameRow = () => {
    const newItem = {
      id: Date.now(),
      name: '',
      description: '',
      gauge: '-',
      kg: '',
      unit: 'Kg',
      sqft: 1,
      rate: 0,
      total: 0,
      amount: 0
    };
    updateQuoteData({
      include_frame: true,
      frame_items: [...currentFrameItems, newItem]
    });
    scrollToRowElement('tbody tr[data-frame-row="true"]', true);
  };

  const handleDeleteFrameRow = (index) => {
    const updated = currentFrameItems.filter((_, i) => i !== index);
    updateQuoteData({ frame_items: updated });
  };

  const handleDuplicateFrameRow = (index) => {
    const itemToCopy = currentFrameItems[index];
    if (!itemToCopy) return;
    const newItem = { ...itemToCopy, id: Date.now() };
    const updated = [...currentFrameItems];
    updated.splice(index + 1, 0, newItem);
    updateQuoteData({ frame_items: updated });
    scrollToRowElement('tbody tr[data-frame-row="true"]', false);
  };

  const handleInsertFrameRowBelow = (index) => {
    const pipe = (structureMaterialsList && structureMaterialsList.length > 0) ? structureMaterialsList[0] : { item: 'Squire Pipe 1"', unit: '16 Gauge', kg: 6.3, default_rate: 0 };
    const pipeKg = pipe.kg || 6.3;
    const weight = parseFloat(pipeKg) || 1;
    const rate = pipe.default_rate || pipe.rate || '';
    const r = parseFloat(rate) || 0;
    const newItem = {
      id: Date.now(),
      name: pipe.item ? `${pipe.item} - ${pipe.unit || pipe.gauge || ''}${pipe.kg ? ` (${pipe.kg} KG)` : ''}` : 'Squire Pipe 1" - 16 Gauge (6.3 KG)',
      description: `${pipe.unit || pipe.gauge || '16 Gauge'} (${pipeKg ? `${pipeKg} KG` : ''})`.trim(),
      gauge: pipe.unit || pipe.gauge || '16 Gauge',
      kg: pipeKg,
      unit: 'Kg',
      sqft: 1,
      rate: rate,
      total: Number((weight * 1 * r).toFixed(2)),
      amount: Number((weight * 1 * r).toFixed(2))
    };
    const updated = [...currentFrameItems];
    updated.splice(index + 1, 0, newItem);
    updateQuoteData({ frame_items: updated });
    scrollToRowElement('tbody tr[data-frame-row="true"]', false);
  };

  const handleMoveFrameRow = (index, direction) => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= currentFrameItems.length) return;
    const updated = [...currentFrameItems];
    const temp = updated[index];
    updated[index] = updated[targetIndex];
    updated[targetIndex] = temp;
    updateQuoteData({ frame_items: updated });
  };

  // Profit Margin controls
  const handleMarginPercentChange = (val) => {
    const p = Math.max(0, parseFloat(val) || 0);
    const base = (currentProduct.material_total || 0) + (currentProduct.expenses_total || 0);
    const dtPct = Number((p * (15 / 40)).toFixed(2));
    const scPct = Number((p - dtPct).toFixed(2));
    const dtAmt = Number(((base * dtPct) / 100).toFixed(2));
    const scAmt = Number(((base * scPct) / 100).toFixed(2));
    const pAmt = Number((dtAmt + scAmt).toFixed(2));

    updateQuoteData({
      profit_percent: p,
      profit_amount: pAmt,
      design_transport_percent: dtPct,
      service_charge_percent: scPct,
      design_transport_amount: dtAmt,
      service_charge_amount: scAmt,
      _lastProfitEdit: 'percent'
    });
  };

  const handleMarginAmountChange = (val) => {
    const amt = Math.max(0, parseFloat(val) || 0);
    const base = (currentProduct.material_total || 0) + (currentProduct.expenses_total || 0);
    const p = base > 0 ? Number(((amt / base) * 100).toFixed(2)) : 0;
    const dtPct = Number((p * (15 / 40)).toFixed(2));
    const scPct = Number((p - dtPct).toFixed(2));
    const dtAmt = Number(((base * dtPct) / 100).toFixed(2));
    const scAmt = Number((amt - dtAmt).toFixed(2));

    updateQuoteData({
      profit_percent: p,
      profit_amount: amt,
      design_transport_percent: dtPct,
      service_charge_percent: scPct,
      design_transport_amount: dtAmt,
      service_charge_amount: scAmt,
      _lastProfitEdit: 'amount'
    });
  };

  const handleTaxPercentChange = (val) => {
    const t = parseFloat(val) || 0;
    updateQuoteData({ tax_percent: t });
  };

  // Forward Quote to Front Office
  const handleForwardToFrontOffice = async () => {
    try {
      const nextVersion = (Number(quoteData.quote_version) || 0) + 1;
      const baseNo = quoteData.quote_id ? String(quoteData.quote_id).split('-').pop() : '';
      const nextQuoteNo = baseNo ? `${baseNo}-V${nextVersion}` : `V${nextVersion}`;
      const updatedQuote = {
        quote_version: nextVersion,
        quote_no: nextQuoteNo,
        is_estimator_forward: true,
        status: 'Forwarded to Front Office'
      };
      await persistQuote(quoteData, updatedQuote);
      if (onNextStep) {
        onNextStep();
      } else {
        navigate(`/quote/step3${quoteData.quote_id ? `?id=${quoteData.quote_id}` : ''}`);
      }
    } catch (err) {
      console.error('Forward to front office error:', err);
      const errMsg = err.response?.data?.error || err.message || 'Failed to forward quote to Front Office.';
      alert(`Forward Error: ${errMsg}`);
    }
  };

  const expenses = currentExpenses;
  const subtotal = currentProduct.subtotal !== undefined ? currentProduct.subtotal : (quoteData.subtotal || 0);
  const marginPercent = currentProduct.profit_percent !== undefined ? currentProduct.profit_percent : 40;
  const marginAmount = currentProduct.profit_amount !== undefined ? currentProduct.profit_amount : 0;
  const preTaxTotal = currentProduct.pre_tax_total !== undefined ? currentProduct.pre_tax_total : 0;
  const taxPercent = currentProduct.tax_percent !== undefined ? currentProduct.tax_percent : 0;
  const taxAmount = currentProduct.tax_amount !== undefined ? currentProduct.tax_amount : 0;
  const grandTotal = currentProduct.grand_total !== undefined ? currentProduct.grand_total : 0;
  const roundedTotal = currentProduct.rounded_total !== undefined ? currentProduct.rounded_total : Math.round(grandTotal);

  // Label dictionary for default expense keys
  const defaultExpenseLabels = {
    cnc: 'CNC Router Cutting Charge',
    bending: 'Channel Letter Metal Bending Charge',
    labor: 'Production Labour Charge',
    erection: 'Erection & Installation Labour',
    transport: 'Transportation & Freight',
    recce: 'Site Visit & Recce Charge',
    sampling: 'Sampling & Mockup Charge',
    misc: 'Miscellaneous Overhead Charge'
  };

  const handleMetaChange = (field, value) => {
    updateQuoteData({ [field]: value });
  };

  const expenseEntries = useMemo(() => {
    const raw = currentExpenses;
    const defaultLabels = {
      cnc: 'CNC Cutting Charge',
      bending: 'Channel Bending Charge',
      labor: 'Production Labour',
      erection: 'Erection Labour',
      transport: 'Transportation Charges',
      cnc_cutting_charge: 'CNC Cutting Charge',
      channel_bending_charge: 'Channel Bending Charge',
      production_labour: 'Production Labour',
      erection_labour: 'Erection Labour',
      transportation_charges: 'Transportation Charges',
      recce: 'Site Visit & Recce',
      sampling: 'Sampling & Mockup'
    };

    if (Array.isArray(raw)) {
      return raw.map((item, idx) => {
        if (typeof item === 'object' && item !== null) {
          const name = item.name || item.title || `Charge ${idx + 1}`;
          const key = item.key || name.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
          const qty = item.qty !== undefined ? (parseFloat(item.qty) || 0) : 0;
          const rate = item.rate !== undefined ? (parseFloat(item.rate) || 0) : (parseFloat(item.cost ?? item.amount ?? item.total) || 0);
          const amount = item.amount !== undefined ? (parseFloat(item.amount) || 0) : Number((qty * rate).toFixed(2));
          const defaultU = defaultExpenseUnits[key] || defaultExpenseUnits[name.trim().toLowerCase().replace(/[^a-z0-9]/g, '_')] || 'Job';
          return {
            key,
            name,
            size: item.size || '-',
            unit: item.unit && item.unit !== 'Job' ? item.unit : defaultU,
            qty,
            rate,
            amount
          };
        }
        const amt = parseFloat(item) || 0;
        return {
          key: `charge_${idx + 1}`,
          name: `Charge ${idx + 1}`,
          size: '-',
          unit: 'Job',
          qty: 0,
          rate: amt,
          amount: 0
        };
      }).sort(compareLabourCharges);
    }

    if (typeof raw === 'object' && raw !== null) {
      return Object.entries(raw).map(([key, val]) => {
        const defaultName = defaultLabels[key] || key.split('_').filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        const defaultU = defaultExpenseUnits[key] || 'Job';
        if (typeof val === 'object' && val !== null) {
          const name = val.name || defaultName;
          const qty = val.qty !== undefined ? (parseFloat(val.qty) || 0) : 0;
          const rate = val.rate !== undefined ? (parseFloat(val.rate) || 0) : (parseFloat(val.cost ?? val.amount ?? val.total) || 0);
          const amount = val.amount !== undefined ? (parseFloat(val.amount) || 0) : Number((qty * rate).toFixed(2));
          return {
            key,
            name,
            size: val.size || '-',
            unit: val.unit && val.unit !== 'Job' ? val.unit : defaultU,
            qty,
            rate,
            amount
          };
        }
        const amt = parseFloat(val) || 0;
        return {
          key,
          name: defaultName,
          size: '-',
          unit: defaultU,
          qty: 0,
          rate: amt,
          amount: 0
        };
      }).sort(compareLabourCharges);
    }

    return [];
  }, [quoteData.expenses]);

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
          showAmounts={true}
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
                Cost calculations, materials, expenses, and profit margins are frozen in read-only mode.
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

      {/* STEP 2 MAIN CONTENT WRAPPER */}
      <div className={`space-y-8 ${readOnly ? 'opacity-80' : ''}`} inert={readOnly ? '' : undefined}>
        {/* PRESET SELECTOR TOOLBAR */}
        <div data-no-enter-nav="true">
          <PresetSelector quoteData={quoteData} updateQuoteData={updateQuoteData} materialsList={materialsList} mode="manager" />
        </div>

      {/* 1. SECTION HEADER */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Calculator className="w-6 h-6 text-amber-500" />
            Cost Manager Section — Material Rates & Expense Calculations
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Add, edit, or remove material items, unit rates, processing charges, labour costs, frame rates, and profit margins.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={handleForwardToFrontOffice}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs shadow-md shadow-amber-500/20 transition hover:scale-[1.02] active:scale-95"
          >
            <Send className="w-4 h-4" />
            <span>Forward to Front Office for Quotation</span>
          </button>
        </div>
      </div>


      </div>

      {/* ACTIVE PRODUCT ESTIMATE BANNER (LIGHT & DARK MODE READY) */}
      <div className="bg-gradient-to-r from-amber-50/70 via-white to-slate-50 dark:from-amber-950/20 dark:via-slate-900/60 dark:to-slate-900/40 border border-amber-200/80 dark:border-amber-500/30 rounded-2xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-4 transition-colors">
        <div className="flex items-center gap-3">
          <span className="w-8 h-8 rounded-xl bg-amber-500 text-slate-950 font-mono font-black text-sm flex items-center justify-center shadow-md shadow-amber-500/20">
            {activeIndex + 1}
          </span>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs uppercase font-bold text-amber-700 dark:text-amber-400 tracking-wider">Active Product Estimate:</span>
              <span className="text-sm font-black text-slate-900 dark:text-white">{currentProduct.title || `Product ${activeIndex + 1}`}</span>
              <span className="px-2 py-0.5 rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold text-[10px] border border-amber-500/30">
                {currentProduct.category || 'Signage (BS)'}
              </span>
            </div>
            {currentProduct.specification && (
              <p className="text-xs text-slate-600 dark:text-slate-300 font-medium mt-0.5 max-w-xl truncate">
                {currentProduct.specification}
              </p>
            )}
            <div className="flex items-center gap-3 mt-2 flex-wrap text-xs">
              <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Designer:</span>
                <input
                  type="text"
                  readOnly={readOnly}
                  value={currentProduct.designer_name !== undefined ? currentProduct.designer_name : (quoteData.designer_name || '')}
                  onChange={(e) => updateQuoteData({ designer_name: e.target.value })}
                  placeholder="Designer Name"
                  className="bg-transparent font-semibold text-slate-900 dark:text-white text-xs outline-none w-28 focus:text-amber-600 dark:focus:text-amber-400"
                />
              </div>
              <div className="flex items-center gap-1.5 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 rounded-lg border border-amber-300 dark:border-amber-700/60 shadow-sm">
                <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 uppercase tracking-wide">Estimator:</span>
                <input
                  type="text"
                  readOnly={readOnly}
                  value={currentProduct.estimator_name !== undefined ? currentProduct.estimator_name : (quoteData.estimator_name || '')}
                  onChange={(e) => updateQuoteData({ estimator_name: e.target.value })}
                  placeholder="Estimator Name"
                  className="bg-transparent font-bold text-amber-900 dark:text-amber-200 text-xs outline-none w-28 focus:text-amber-600 dark:focus:text-amber-400"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 flex-wrap">
          {/* Individual Product Financial Badges */}
          <div className="flex items-center gap-3 text-xs font-mono bg-white dark:bg-black/40 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700/60 shadow-sm">
            <div>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-sans uppercase">Material:</span>
              <span className="font-bold text-slate-800 dark:text-slate-200">₹{(currentProduct.material_total || 0).toLocaleString()}</span>
            </div>
            <div className="w-px h-6 bg-slate-200 dark:bg-slate-700" />
            <div>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-sans uppercase">Labour/Exp:</span>
              <span className="font-bold text-slate-800 dark:text-slate-200">₹{(currentProduct.expenses_total || 0).toLocaleString()}</span>
            </div>
            <div className="w-px h-6 bg-slate-200 dark:bg-slate-700" />
            <div>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-sans uppercase">Margin ({currentProduct.profit_percent ?? 40}%):</span>
              <span className="font-bold text-amber-600 dark:text-amber-400">₹{(currentProduct.profit_amount || 0).toLocaleString()}</span>
            </div>
            <div className="w-px h-6 bg-slate-200 dark:bg-slate-700" />
            <div>
              <span className="text-[10px] text-amber-700 dark:text-amber-300 block font-sans uppercase font-bold">This Product LS:</span>
              <span className="font-black text-amber-600 dark:text-amber-400 text-sm">₹{(currentProduct.rounded_total || 0).toLocaleString()}</span>
            </div>
          </div>

          {/* Quick Product Switcher buttons */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={activeIndex === 0}
              onClick={() => updateQuoteData({ activeProductIndex: activeIndex - 1 })}
              className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 disabled:opacity-40 disabled:pointer-events-none shadow-sm transition"
            >
              ← Prev
            </button>
            <span className="text-xs text-slate-600 dark:text-slate-400 px-1 font-mono font-bold">
              {activeIndex + 1}/{products.length}
            </span>
            <button
              type="button"
              disabled={activeIndex >= products.length - 1}
              onClick={() => updateQuoteData({ activeProductIndex: activeIndex + 1 })}
              className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 disabled:opacity-40 disabled:pointer-events-none shadow-sm transition"
            >
              Next →
            </button>
          </div>
        </div>
      </div>

      <div className={`space-y-8 ${readOnly ? 'opacity-80' : ''}`} inert={readOnly ? '' : undefined}>
      {/* QUOTATION SPECIFICATIONS & CLIENT METADATA GRID */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-md space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2 pb-2 border-b border-slate-200 dark:border-slate-700">
          <UserCheck className="w-4 h-4 text-amber-500" />
          Quotation Specifications & Client Metadata
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">Quote ID</label>
            <input
              type="text"
              value={quoteData.quote_id || ''}
              disabled={Boolean(quoteData.revision_option_id)}

              onChange={(e) => handleMetaChange('quote_id', e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-amber-700 dark:text-amber-400 font-mono text-xs focus:border-amber-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">Client Name</label>
            <input
              type="text"
              value={quoteData.client_name || ''}
              disabled={Boolean(quoteData.revision_option_id)}

              onChange={(e) => handleMetaChange('client_name', e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs focus:border-amber-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">Contact</label>
            <input
              type="text"
              value={quoteData.contact_number || ''}
              disabled={Boolean(quoteData.revision_option_id)}

              onChange={(e) => handleMetaChange('contact_number', e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs font-mono focus:border-amber-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">Place</label>
            <input
              type="text"
              value={quoteData.place || ''}
              disabled={Boolean(quoteData.revision_option_id)}

              onChange={(e) => handleMetaChange('place', e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs focus:border-amber-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">Date</label>
            <input
              type="date"
              value={quoteData.quote_date || ''}
              disabled={Boolean(quoteData.revision_option_id)}

              onChange={(e) => handleMetaChange('quote_date', e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs focus:border-amber-500 outline-none"
            />
          </div>
        </div>
      </div>

      </div>

      {/* VISUAL PROOF GALLERY FOR COST MANAGER */}
      {((currentProduct.images?.signage || currentProduct.mockup_image) || currentProduct.images?.day_view || currentProduct.images?.night_view || (Array.isArray(currentProduct.images?.consumption) && currentProduct.images.consumption.length > 0)) && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4 transition-colors">
          <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80">
            <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-500">
                <ImageIcon className="w-4 h-4" />
              </div>
              <span>Designer Visual Proofs & Material CAD Diagrams — </span>
              <span className="text-amber-500 font-extrabold">{currentProduct.title || `Product ${activeIndex + 1}`}</span>
            </h3>
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-900/80 px-3 py-1 rounded-full border border-slate-200 dark:border-slate-800 flex items-center gap-1.5 shadow-2xs">
              <Eye className="w-3.5 h-3.5 text-amber-500" />
              <span>Click any image to preview & zoom</span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {(currentProduct.images?.signage || currentProduct.mockup_image) && (
              <div
                role="button"
                tabIndex={0}
                onClick={() => {
                  const url = currentProduct.images?.signage || currentProduct.mockup_image;
                  const idx = allDesignerImages.findIndex(i => i.url === url);
                  setImagePreviewState({ isOpen: true, initialIndex: Math.max(0, idx) });
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    const url = currentProduct.images?.signage || currentProduct.mockup_image;
                    const idx = allDesignerImages.findIndex(i => i.url === url);
                    setImagePreviewState({ isOpen: true, initialIndex: Math.max(0, idx) });
                  }
                }}
                className="group/card relative rounded-2xl bg-slate-50/80 dark:bg-slate-950/50 border border-slate-200/90 dark:border-slate-800 shadow-sm hover:shadow-xl hover:border-amber-500/50 dark:hover:border-amber-400/50 transition-all duration-300 overflow-hidden flex flex-col cursor-pointer"
                title="Click to preview & zoom Signage Proof"
              >
                {/* Media Area */}
                <div className="relative w-full h-44 flex items-center justify-center p-3 bg-white/60 dark:bg-slate-950/60 overflow-hidden">
                  <img
                    src={currentProduct.images?.signage || currentProduct.mockup_image}
                    alt="Signage Design"
                    className="max-h-36 max-w-full object-contain rounded-lg drop-shadow-sm group-hover/card:scale-105 transition-transform duration-300"
                  />
                  {/* Frosted Hover Overlay */}
                  <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover/card:opacity-100 transition-opacity duration-200 flex items-center justify-center backdrop-blur-[2px]">
                    <span className="px-3.5 py-1.5 rounded-full bg-slate-900/95 text-white text-xs font-bold shadow-lg border border-white/10 flex items-center gap-1.5 transform scale-90 group-hover/card:scale-100 transition-transform duration-200">
                      <Maximize2 className="w-3.5 h-3.5 text-amber-400" />
                      <span>Preview</span>
                    </span>
                  </div>
                </div>

                {/* Footer Bar */}
                <div className="px-3.5 py-2.5 bg-white dark:bg-slate-900/90 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between z-10">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                    <div className="p-1 rounded-md bg-amber-500/10 text-amber-500 shrink-0">
                      <ImageIcon className="w-3.5 h-3.5" />
                    </div>
                    <span className="truncate">Signage Proof</span>
                  </div>
                  <span className="text-[10px] font-bold text-amber-500 bg-amber-500/10 dark:bg-amber-500/20 px-2 py-0.5 rounded-md flex items-center gap-1">
                    <Eye className="w-3 h-3" />
                    <span>Zoom</span>
                  </span>
                </div>
              </div>
            )}

            {currentProduct.images?.day_view && (
              <div
                role="button"
                tabIndex={0}
                onClick={() => {
                  const url = currentProduct.images.day_view;
                  const idx = allDesignerImages.findIndex(i => i.url === url);
                  setImagePreviewState({ isOpen: true, initialIndex: Math.max(0, idx) });
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    const url = currentProduct.images.day_view;
                    const idx = allDesignerImages.findIndex(i => i.url === url);
                    setImagePreviewState({ isOpen: true, initialIndex: Math.max(0, idx) });
                  }
                }}
                className="group/card relative rounded-2xl bg-slate-50/80 dark:bg-slate-950/50 border border-slate-200/90 dark:border-slate-800 shadow-sm hover:shadow-xl hover:border-amber-500/50 dark:hover:border-amber-400/50 transition-all duration-300 overflow-hidden flex flex-col cursor-pointer"
                title="Click to preview & zoom Day Placement"
              >
                {/* Media Area */}
                <div className="relative w-full h-44 flex items-center justify-center p-3 bg-white/60 dark:bg-slate-950/60 overflow-hidden">
                  <img
                    src={currentProduct.images.day_view}
                    alt="Day Placement"
                    className="max-h-36 max-w-full object-contain rounded-lg drop-shadow-sm group-hover/card:scale-105 transition-transform duration-300"
                  />
                  {/* Frosted Hover Overlay */}
                  <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover/card:opacity-100 transition-opacity duration-200 flex items-center justify-center backdrop-blur-[2px]">
                    <span className="px-3.5 py-1.5 rounded-full bg-slate-900/95 text-white text-xs font-bold shadow-lg border border-white/10 flex items-center gap-1.5 transform scale-90 group-hover/card:scale-100 transition-transform duration-200">
                      <Maximize2 className="w-3.5 h-3.5 text-amber-400" />
                      <span>Preview</span>
                    </span>
                  </div>
                </div>

                {/* Footer Bar */}
                <div className="px-3.5 py-2.5 bg-white dark:bg-slate-900/90 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between z-10">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                    <div className="p-1 rounded-md bg-sky-500/10 text-sky-500 shrink-0">
                      <ImageIcon className="w-3.5 h-3.5" />
                    </div>
                    <span className="truncate">Day Placement</span>
                  </div>
                  <span className="text-[10px] font-bold text-amber-500 bg-amber-500/10 dark:bg-amber-500/20 px-2 py-0.5 rounded-md flex items-center gap-1">
                    <Eye className="w-3 h-3" />
                    <span>Zoom</span>
                  </span>
                </div>
              </div>
            )}

            {currentProduct.images?.night_view && (
              <div
                role="button"
                tabIndex={0}
                onClick={() => {
                  const url = currentProduct.images.night_view;
                  const idx = allDesignerImages.findIndex(i => i.url === url);
                  setImagePreviewState({ isOpen: true, initialIndex: Math.max(0, idx) });
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    const url = currentProduct.images.night_view;
                    const idx = allDesignerImages.findIndex(i => i.url === url);
                    setImagePreviewState({ isOpen: true, initialIndex: Math.max(0, idx) });
                  }
                }}
                className="group/card relative rounded-2xl bg-slate-50/80 dark:bg-slate-950/50 border border-slate-200/90 dark:border-slate-800 shadow-sm hover:shadow-xl hover:border-amber-500/50 dark:hover:border-amber-400/50 transition-all duration-300 overflow-hidden flex flex-col cursor-pointer"
                title="Click to preview & zoom Night View"
              >
                {/* Media Area */}
                <div className="relative w-full h-44 flex items-center justify-center p-3 bg-white/60 dark:bg-slate-950/60 overflow-hidden">
                  <img
                    src={currentProduct.images.night_view}
                    alt="Night View"
                    className="max-h-36 max-w-full object-contain rounded-lg drop-shadow-sm group-hover/card:scale-105 transition-transform duration-300"
                  />
                  {/* Frosted Hover Overlay */}
                  <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover/card:opacity-100 transition-opacity duration-200 flex items-center justify-center backdrop-blur-[2px]">
                    <span className="px-3.5 py-1.5 rounded-full bg-slate-900/95 text-white text-xs font-bold shadow-lg border border-white/10 flex items-center gap-1.5 transform scale-90 group-hover/card:scale-100 transition-transform duration-200">
                      <Maximize2 className="w-3.5 h-3.5 text-amber-400" />
                      <span>Preview</span>
                    </span>
                  </div>
                </div>

                {/* Footer Bar */}
                <div className="px-3.5 py-2.5 bg-white dark:bg-slate-900/90 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between z-10">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                    <div className="p-1 rounded-md bg-purple-500/10 text-purple-500 shrink-0">
                      <ImageIcon className="w-3.5 h-3.5" />
                    </div>
                    <span className="truncate">Night View</span>
                  </div>
                  <span className="text-[10px] font-bold text-amber-500 bg-amber-500/10 dark:bg-amber-500/20 px-2 py-0.5 rounded-md flex items-center gap-1">
                    <Eye className="w-3 h-3" />
                    <span>Zoom</span>
                  </span>
                </div>
              </div>
            )}

            {Array.isArray(currentProduct.images?.consumption) && currentProduct.images.consumption.map((cImg, cIdx) => (
              <div
                key={cIdx}
                role="button"
                tabIndex={0}
                onClick={() => {
                  const idx = allDesignerImages.findIndex(i => i.url === cImg);
                  setImagePreviewState({ isOpen: true, initialIndex: Math.max(0, idx) });
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    const idx = allDesignerImages.findIndex(i => i.url === cImg);
                    setImagePreviewState({ isOpen: true, initialIndex: Math.max(0, idx) });
                  }
                }}
                className="group/card relative rounded-2xl bg-slate-50/80 dark:bg-slate-950/50 border border-slate-200/90 dark:border-slate-800 shadow-sm hover:shadow-xl hover:border-amber-500/50 dark:hover:border-amber-400/50 transition-all duration-300 overflow-hidden flex flex-col cursor-pointer"
                title={`Click to preview & zoom CAD Diagram #${cIdx + 1}`}
              >
                {/* Media Area */}
                <div className="relative w-full h-44 flex items-center justify-center p-3 bg-white/60 dark:bg-slate-950/60 overflow-hidden">
                  <img
                    src={cImg}
                    alt={`Consumption ${cIdx + 1}`}
                    className="max-h-36 max-w-full object-contain rounded-lg drop-shadow-sm group-hover/card:scale-105 transition-transform duration-300"
                  />
                  {/* Frosted Hover Overlay */}
                  <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover/card:opacity-100 transition-opacity duration-200 flex items-center justify-center backdrop-blur-[2px]">
                    <span className="px-3.5 py-1.5 rounded-full bg-slate-900/95 text-white text-xs font-bold shadow-lg border border-white/10 flex items-center gap-1.5 transform scale-90 group-hover/card:scale-100 transition-transform duration-200">
                      <Maximize2 className="w-3.5 h-3.5 text-amber-400" />
                      <span>Preview</span>
                    </span>
                  </div>
                </div>

                {/* Footer Bar */}
                <div className="px-3.5 py-2.5 bg-white dark:bg-slate-900/90 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between z-10">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                    <div className="p-1 rounded-md bg-amber-500/10 text-amber-500 shrink-0">
                      <ImageIcon className="w-3.5 h-3.5" />
                    </div>
                    <span className="truncate">CAD Diagram #{cIdx + 1}</span>
                  </div>
                  <span className="text-[10px] font-bold text-amber-500 bg-amber-500/10 dark:bg-amber-500/20 px-2 py-0.5 rounded-md flex items-center gap-1">
                    <Eye className="w-3 h-3" />
                    <span>Zoom</span>
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className={`space-y-8 ${readOnly ? 'opacity-80' : ''}`} inert={readOnly ? '' : undefined}>
      {/* 2. MAIN SIGNAGE MATERIAL COST TABLE (WITH ADD, EDIT, DELETE) */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-md space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-700">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-5 h-5 text-amber-500" />
              1. Main Signage Material Cost Grid (Add, Edit & Delete)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Full control to add new materials, edit dimensions, units, rates, or delete rows.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded-full border border-amber-500/20">
              Total: ₹{(currentProduct.material_total || 0).toLocaleString()}
            </span>

            <button
              type="button"
              onClick={handleAddLedStripRow}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-400 border border-cyan-500/30 text-xs font-bold transition hover:scale-[1.02] active:scale-95 cursor-pointer shadow-xs"
              title="Quick Add LED Strip with custom dropdown"
            >
              <Plus className="w-4 h-4 text-cyan-500" />
              <span>LED Strip</span>
            </button>

            <button
              type="button"
              onClick={handleAddLedModuleRow}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-400 border border-indigo-500/30 text-xs font-bold transition hover:scale-[1.02] active:scale-95 cursor-pointer shadow-xs"
              title="Quick Add LED Module with custom dropdown"
            >
              <Plus className="w-4 h-4 text-indigo-500" />
              <span>LED Module</span>
            </button>

            <button
              type="button"
              onClick={handleAddVinylRow}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-400 border border-rose-500/30 text-xs font-bold transition hover:scale-[1.02] active:scale-95 cursor-pointer shadow-xs"
              title="Quick Add Vinyl Print / Substrate with custom dropdown"
            >
              <Plus className="w-4 h-4 text-rose-500" />
              <span>Vinyl</span>
            </button>

            <button
              type="button"
              onClick={handleAddPowerSupplyRow}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30 text-xs font-bold transition hover:scale-[1.02] active:scale-95 cursor-pointer shadow-xs"
              title={lightingLoad.hasLighting ? `Auto-detect & add recommended ${lightingLoad.targetWatts}W power supply` : "Add Power Supply with warranty & wattage options"}
            >
              <Zap className="w-4 h-4 text-amber-500" />
              <span>{lightingLoad.hasLighting ? `Auto PSU (${lightingLoad.targetWatts}W)` : 'Power Supply'}</span>
            </button>

            <button
              type="button"
              disabled={readOnly}
              onClick={() => setCustomMaterialInitialData({})}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30 text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
              title="Create a material in Materials Master and add it to this quotation"
            >
              <Plus className="w-4 h-4" />
              <span>Add Custom Item</span>
            </button>

            <button
              onClick={() => handleAddMaterialRow()}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-xs font-black shadow-md shadow-amber-500/20 transition hover:scale-[1.02] active:scale-95 cursor-pointer"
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

        <div ref={containerRef} className="overflow-x-auto min-h-[360px] pb-36 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900/60">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-purple-100 dark:bg-slate-950/90 text-purple-950 dark:text-purple-300 uppercase tracking-wider font-extrabold border-b border-purple-200 dark:border-slate-700">
                <th className="p-2.5 w-12 text-center">SL NO</th>
                <th className="p-2.5 min-w-[280px]">ITEM / DESCRIPTION</th>
                <th className="p-2.5 min-w-[150px]">SIZE / SPECS</th>
                <th className="p-2.5 w-24 text-center">UNIT</th>
                <th className="p-2.5 w-36 min-w-[135px] text-center">
                  <div className="flex flex-col items-center">
                    <span className="font-bold">W (DIM)</span>
                    <span className="text-[9.5px] font-semibold text-amber-600 dark:text-amber-400 lowercase">unit selectable</span>
                  </div>
                </th>
                <th className="p-2.5 w-36 min-w-[135px] text-center">
                  <div className="flex flex-col items-center">
                    <span className="font-bold">H (DIM)</span>
                    <span className="text-[9.5px] font-semibold text-amber-600 dark:text-amber-400 lowercase">unit selectable</span>
                  </div>
                </th>
                <th className="p-2.5 w-20 min-w-[72px] text-center">NO. OF PIECES</th>
                <th className="p-2.5 w-52 min-w-[200px] text-center">
                  <div className="flex flex-col items-center">
                    <span className="font-bold">QTY / MEASURE</span>
                    <span className="text-[9.5px] font-semibold text-purple-700 dark:text-purple-400 lowercase">std equation</span>
                  </div>
                </th>
                <th className="p-2.5 w-28 text-right">RATE (₹)</th>
                <th className="p-2.5 w-32 text-right">AMOUNT (₹)</th>
                <th className="p-2.5 w-24 text-center">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-800 dark:text-slate-200 font-medium">
              {currentMaterials.length === 0 ? (
                <tr>
                  <td colSpan="11" className="p-8 text-center text-slate-400 italic">
                    No material items added yet. Click <span className="text-amber-600 dark:text-amber-400 font-bold">"Add Material Item"</span> or <span className="text-amber-600 dark:text-amber-400 font-bold">"+ Power Supply"</span> above.
                  </td>
                </tr>
              ) : (
                currentMaterials.map((item, idx) => {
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
                    <tr key={item.id || idx} data-material-row="true" className="hover:bg-slate-100 dark:hover:bg-slate-800/40 transition">
                      <td className="p-2 align-top text-center font-mono text-slate-500">
                        <div className="h-[34px] flex items-center justify-center font-bold text-xs">{idx + 1}</div>
                      </td>
                      <td className="p-2 align-top">
                        <SearchableSelect
                          options={allMaterialOptions}
                          value={item.name || ''}
                          onChange={(val) => handleMaterialChange(idx, 'name', val)}
                          placeholder="Select Material"
                        />

                        {/* Dynamic Custom Dropdown (Configured by User in Materials Master) */}
                        {matchedCustomDropdown && renderCustomDropdownPicker(matchedCustomDropdown, item, idx, false)}

                        {/* Power Supply Fallback Dropdown */}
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
                              <option value="" disabled>-- Select Option --</option>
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
                            if (!isStrip) handleMaterialChange(idx, 'description', value);
                            else if (Number(value) >= 0) handleMaterialChange(idx, 'sqft', multiplyMaterialMeasure(value, getMaterialPieceCount(item)));
                          }}
                          placeholder={isStrip || usesMeterLength(item) ? 'Length' : 'e.g. 48" x 12"'}
                          className="w-full h-[34px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-300 text-xs outline-none focus:border-amber-500"
                        />
                      </td>
                      <td className="p-2 align-top">
                      <select
                        data-no-enter-nav="true"
                        value={normalizeUnit(item.unit || 'SQFT')}
                        onChange={(e) => handleMaterialChange(idx, 'unit', normalizeUnit(e.target.value))}
                        className="w-full h-[34px] px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold focus:border-amber-500 outline-none cursor-pointer"
                      >
                        {standardUnits.map(u => (
                          <option key={u} value={u}>{u}</option>
                        ))}
                      </select>
                    </td>

                      {/* Dimension Columns or Curve Length / Wire Width Inputs */}
                      {isWire ? (
                        <td colSpan={2} className="p-2 align-top">
                          <div className="relative flex items-center h-[34px]">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={item.letter_width_in !== undefined && item.letter_width_in !== '' ? item.letter_width_in : (item.width !== undefined && item.width !== '' ? item.width : '')}
                              onChange={(e) => handleMaterialChange(idx, 'letter_width_in', e.target.value)}
                              placeholder='Letter width in inches'
                              className="w-full h-[34px] px-3 py-1.5 pr-14 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700/80 text-center font-mono text-xs font-bold focus:border-amber-500 outline-none shadow-xs"
                              title='Enter letter width in inches (") - calculates Wire meters using (((width * 7.5)/12)/3.281)*1.5'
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
                              onChange={(e) => handleMaterialChange(idx, 'curve_length', e.target.value)}
                              placeholder='Curve length (m)'
                              className="w-full h-[34px] px-3 py-1.5 pr-11 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700/80 text-center font-mono text-xs font-bold focus:border-amber-500 outline-none shadow-xs"
                              title={isSilicon ? 'Enter curve length in meters (m) - calculates Silicon (Math.ceil(curve_length / 12)) & Channel Bending' : 'Enter curve length in meters (m) - calculates Gum (Math.ceil(curve_length / 30))'}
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
                                    handleMaterialChange(idx, 'layer_count', value === '' ? '' : Number(value));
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
                                  onChange={(e) => handleMaterialChange(idx, 'width', e.target.value)}
                                  placeholder={dimConfig.wPlaceholder}
                                  className="w-full h-[34px] px-2.5 py-1.5 pr-12 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-center font-mono text-xs font-bold outline-none focus:border-amber-500 shadow-xs"
                                  title={dimConfig.wTitle}
                                />
                                <select
                                  data-no-enter-nav="true"
                                  tabIndex={-1}
                                  value={dimConfig.dimUnit}
                                  onChange={(e) => handleMaterialChange(idx, 'dim_unit', e.target.value)}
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
                                  onChange={(e) => handleMaterialChange(idx, 'watts', e.target.value)}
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
                                  onChange={(e) => handleMaterialChange(idx, 'height', e.target.value)}
                                  placeholder={dimConfig.hPlaceholder}
                                  className="w-full h-[34px] px-2.5 py-1.5 pr-12 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-center font-mono text-xs font-bold outline-none focus:border-amber-500 shadow-xs"
                                  title={dimConfig.hTitle}
                                />
                                <select
                                  data-no-enter-nav="true"
                                  tabIndex={-1}
                                  value={dimConfig.dimUnit}
                                  onChange={(e) => handleMaterialChange(idx, 'dim_unit', e.target.value)}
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
                          onChange={(e) => handleMaterialChange(idx, 'piece_count', e.target.value)}
                          onBlur={(e) => { if (e.target.value === '') handleMaterialChange(idx, 'piece_count', '1'); }}
                          className="w-full h-[34px] px-1.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-center font-mono text-xs font-bold focus:border-amber-500 outline-none"
                        />
                      </td>
                      <td className="p-2 align-top text-center">
                        <div className="w-full flex flex-col items-center justify-center gap-1">
                          <div className="flex items-center gap-1.5 w-full">
                            <input
                              type="number"
                              step={isStrip ? 'any' : '1'}
                              min="0"
                              value={item.sqft !== undefined && item.sqft !== null && item.sqft !== '' && item.sqft !== 0 ? item.sqft : ''}
                              onChange={(e) => handleMaterialChange(idx, 'sqft', e.target.value)}
                              placeholder={isStrip ? 'Metres' : '0'}
                              className="flex-1 min-w-[65px] h-[34px] px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-bold font-mono text-center text-xs outline-none focus:border-amber-500 shadow-2xs"
                              title={isWire ? 'Calculated Wire in meters: (((value * 7.5)/12)/3.281)*1.5' : (isSilicon ? 'Calculated Silicon: Math.ceil(curve length / 12)' : (isGum ? 'Calculated Gum: Math.ceil(curve length / 30)' : getUnitEquationText(item.unit, item.width, item.height, item.dim_unit)))}
                            />

                            {/* CNC Stepper Controller: [-] count/CNC [+] */}
                            <div className={`flex items-center h-[34px] rounded-lg border transition-all p-0.5 shrink-0 shadow-2xs ${
                              (item.cnc_multiplier || 0) > 0
                                ? 'bg-sky-100 dark:bg-sky-950/80 border-sky-400 dark:border-sky-600'
                                : 'bg-slate-100 dark:bg-slate-800/80 border-slate-300 dark:border-slate-700'
                            }`}>
                              <button
                                type="button"
                                disabled={!item.cnc_multiplier || item.cnc_multiplier <= 0}
                                onClick={() => handleCncStep(item, idx, -1)}
                                className="w-6 h-full flex items-center justify-center rounded text-slate-500 hover:text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-950/50 disabled:opacity-20 disabled:pointer-events-none transition cursor-pointer"
                                title={`Subtract ${item.sqft || 0} from CNC Cutting (currently ${item.cnc_multiplier || 0}× added)`}
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span
                                className={`px-1.5 text-[10px] font-mono font-extrabold select-none ${
                                  (item.cnc_multiplier || 0) > 0
                                    ? 'text-sky-800 dark:text-sky-200 bg-sky-200/90 dark:bg-sky-800/90 rounded'
                                    : 'text-slate-400 dark:text-slate-500'
                                }`}
                                title={`Added ${item.cnc_multiplier || 0} time(s) to CNC Cutting`}
                              >
                                {(item.cnc_multiplier || 0) > 0 ? `${item.cnc_multiplier}×` : 'CNC'}
                              </span>
                              <button
                                type="button"
                                disabled={!item.sqft || parseFloat(item.sqft) <= 0}
                                onClick={() => handleCncStep(item, idx, 1)}
                                className="w-6 h-full flex items-center justify-center rounded text-slate-600 dark:text-slate-300 hover:text-sky-600 hover:bg-sky-200 dark:hover:bg-sky-800 disabled:opacity-20 disabled:pointer-events-none transition cursor-pointer"
                                title={`Add ${item.sqft || 0} to CNC Cutting (currently ${item.cnc_multiplier || 0}× added)`}
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          {/* Subtitle if CNC added */}
                          {(item.cnc_multiplier || 0) > 0 && item.sqft && parseFloat(item.sqft) > 0 && (
                            <div className="w-full text-center">
                              <span className="inline-block text-[9.5px] font-bold font-mono text-sky-600 dark:text-sky-400 leading-tight">
                                CNC: {item.cnc_multiplier} × {item.sqft} = {Number((item.cnc_multiplier * parseFloat(item.sqft)).toFixed(2))} Sq.Ft
                              </span>
                            </div>
                          )}

                          {isWire && (item.letter_width_in || item.width) ? (
                            <div className="w-full text-center">
                              <span className="inline-block text-[9.5px] font-semibold text-amber-600 dark:text-amber-400 tracking-tight font-mono text-center leading-tight truncate max-w-full mt-0.5" title={getWireEquationText(item.letter_width_in || item.width, (Number(item.sqft) || 0) / getMaterialPieceCount(item))}>
                                {getWireEquationText(item.letter_width_in || item.width, (Number(item.sqft) || 0) / getMaterialPieceCount(item))}
                              </span>
                            </div>
                          ) : isSilicon && (item.curve_length || item.width) ? (
                            <div className="w-full text-center">
                              <span className="inline-block text-[9.5px] font-semibold text-amber-600 dark:text-amber-400 tracking-tight font-mono text-center leading-tight truncate max-w-full mt-0.5" title={getSiliconEquationText(item.curve_length || item.width, (Number(item.sqft) || 0) / getMaterialPieceCount(item))}>
                                {getSiliconEquationText(item.curve_length || item.width, (Number(item.sqft) || 0) / getMaterialPieceCount(item))}
                              </span>
                            </div>
                          ) : isGum && (item.curve_length || item.width) ? (
                            <div className="w-full text-center">
                              <span className="inline-block text-[9.5px] font-semibold text-amber-600 dark:text-amber-400 tracking-tight font-mono text-center leading-tight truncate max-w-full mt-0.5" title={getGumEquationText(item.curve_length || item.width, (Number(item.sqft) || 0) / getMaterialPieceCount(item))}>
                                {getGumEquationText(item.curve_length || item.width, (Number(item.sqft) || 0) / getMaterialPieceCount(item))}
                              </span>
                            </div>
                          ) : getUnitEquationText(item.unit, item.width, item.height, item.dim_unit) ? (
                            <div className="w-full text-center">
                              <span className="inline-block text-[9.5px] font-semibold text-slate-500 dark:text-slate-400 tracking-tight font-mono text-center leading-tight truncate max-w-full mt-0.5" title={getUnitEquationText(item.unit, item.width, item.height, item.dim_unit)}>
                                {getUnitEquationText(item.unit, item.width, item.height, item.dim_unit)}
                              </span>
                            </div>
                          ) : null}
                        {getMaterialPieceEquation(item) && (
                            <span className="text-[10px] font-mono font-semibold text-amber-700 dark:text-amber-300" title={getMaterialPieceEquation(item)}>
                              {getMaterialPieceEquation(item)}
                            </span>
                          )}
                        </div>
                      </td>
                    <td className="p-2 align-top">
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={item.rate !== undefined ? item.rate : ''}
                        onChange={(e) => handleMaterialChange(idx, 'rate', e.target.value)}
                        onFocus={e => { e.target.dataset.initialRate = e.target.value; }}
                        onBlur={e => saveMaterialRate(item, e.target)}
                        title="Changing this rate also updates Materials Master"
                        placeholder="Rate (₹)"
                        className="w-full h-[34px] px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-slate-900 border border-amber-400 text-right font-mono font-bold text-amber-700 dark:text-amber-300 text-xs outline-none focus:border-amber-500"
                      />
                    </td>
                    <td className="p-2 align-top">
                      <div className="h-[34px] flex items-center justify-end font-mono font-extrabold text-slate-900 dark:text-white text-sm">
                        ₹{(item.total || 0).toLocaleString()}
                      </div>
                    </td>
                    <td className="p-2 align-top">
                      <div className="h-[34px] flex items-center justify-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => handleMoveMaterialRow(idx, 'up')}
                          disabled={idx === 0}
                          className="p-1 rounded text-slate-400 hover:text-amber-500 dark:hover:text-white disabled:opacity-20 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
                          title="Move Item Up"
                        >
                          <MoveUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveMaterialRow(idx, 'down')}
                          disabled={idx === currentMaterials.length - 1}
                          className="p-1 rounded text-slate-400 hover:text-amber-500 dark:hover:text-white disabled:opacity-20 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
                          title="Move Item Down"
                        >
                          <MoveDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleInsertMaterialRowBelow(idx)}
                          className="p-1 rounded text-slate-400 hover:text-amber-500 dark:hover:text-amber-400 hover:bg-amber-500/10 dark:hover:bg-amber-500/20 transition"
                          title="Insert Material Just Below"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateMaterialRow(idx)}
                          className="p-1 rounded text-slate-400 hover:text-amber-500 dark:hover:text-amber-400 hover:bg-amber-500/10 dark:hover:bg-amber-500/20 transition"
                          title="Duplicate Item"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMaterialRow(idx)}
                          className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition"
                          title="Delete Item Row"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ); })
              )}

              <tr className="bg-amber-100 dark:bg-amber-950/40 font-black text-slate-900 dark:text-amber-200">
                <td colSpan="9" className="p-3 text-right uppercase text-xs">TOTAL MATERIAL COST:</td>
                <td className="p-3 text-right font-mono text-base text-amber-700 dark:text-amber-300">
                  ₹{(currentProduct.material_total || 0).toLocaleString()}
                </td>
                <td className="p-3"></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. STRUCTURE & FRAME MATERIALS SECTION (WITH TOGGLE MODE & SQUIRE PIPE DROPDOWN) */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-md space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-700">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-xl ${isFrameIncluded ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400' : 'bg-slate-100 dark:bg-slate-700 text-slate-400'}`}>
              <Grid className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  2. Structure & Frame Materials (MS Square Pipes & Grid)
                </h3>
                <span className={`px-2 py-0.5 text-[10px] font-black uppercase rounded-full ${
                  isFrameIncluded
                    ? 'bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
                }`}>
                  {isFrameIncluded ? 'Included in Quote' : 'Optional (Disabled)'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Toggle ON for signage requiring MS Square Pipe framing, truss fabrication, pole structures, or substructure support.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {/* TOGGLE SWITCH */}
            <button
              type="button"
              onClick={() => handleToggleIncludeFrame(!isFrameIncluded)}
              className="inline-flex items-center gap-2.5 cursor-pointer select-none bg-slate-100 dark:bg-slate-900 px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs hover:border-indigo-400 transition"
              title={isFrameIncluded ? "Click to Disable Structure & Frame Materials" : "Click to Enable Structure & Frame Materials"}
            >
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                {isFrameIncluded ? 'Structure Included' : 'Include Structure'}
              </span>
              <div className="relative">
                <div className={`w-10 h-6 rounded-full transition-colors duration-200 ${isFrameIncluded ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'}`}></div>
                <div className={`absolute left-0.5 top-0.5 bg-white w-5 h-5 rounded-full transition-transform duration-200 transform ${isFrameIncluded ? 'translate-x-4' : 'translate-x-0'} shadow-sm`}></div>
              </div>
            </button>

            {isFrameIncluded && (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 px-2.5 py-1 rounded-full border border-indigo-500/20">
                  Structure Subtotal: ₹{(currentProduct.frame_total || 0).toLocaleString()}
                </span>

                <div className="relative" ref={frameQuickAddRef}>
                  <button
                    type="button"
                    onClick={() => setShowFrameQuickAddMenu(prev => !prev)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-xs font-bold transition cursor-pointer shadow-xs"
                    title="Quick add structure material or charge"
                  >
                    <Plus className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Quick Add</span>
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showFrameQuickAddMenu ? 'rotate-180' : ''}`} />
                  </button>

                  {showFrameQuickAddMenu && (
                    <div className="absolute right-0 mt-1.5 w-52 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl py-1.5 z-30">
                      {[
                        { label: 'Custom Item', onClick: handleAddCustomFrameRow },
                        { label: 'Aluminium Section', dot: 'bg-cyan-500', onClick: handleAddAluminiumSectionFrameRow },
                        { label: 'Aluminium Angle', dot: 'bg-amber-500', onClick: handleAddAluminiumAngleFrameRow },
                        { label: 'Square Pipe', dot: 'bg-indigo-500', onClick: () => handleAddFramePipeRow() },
                        { label: 'Frame Work (LS)', dot: 'bg-emerald-500', onClick: handleAddFrameworkRow },
                        { label: 'Labour Charge (LS)', dot: 'bg-rose-500', onClick: handleAddFrameLabourChargeRow },
                        ...['Painting Work', 'ACP Labour', 'CNC Labour', 'Welding Labour'].map(label => ({
                          label, dot: 'bg-rose-500', onClick: () => handleAddFrameLumpSumRow(label)
                        }))
                      ].map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => {
                            opt.onClick();
                            setShowFrameQuickAddMenu(false);
                          }}
                          className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70 flex items-center gap-2 cursor-pointer transition"
                        >
                          {opt.dot ? <span className={`w-2 h-2 rounded-full ${opt.dot}`} /> : <Plus className="w-3.5 h-3.5 text-indigo-500" />}
                          <span>{opt.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleAddCustomFrameRow()}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white text-xs font-extrabold shadow-md shadow-indigo-600/20 transition hover:scale-[1.02] active:scale-95 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Item</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* VIEW WHEN DISABLED */}
        {!isFrameIncluded ? (
          <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Structure & Frame materials are currently excluded for this work item. Toggle the switch ON above to add MS Square Pipes, truss framework, or substructure profiles.
            </p>
            <button
              type="button"
              onClick={() => handleToggleIncludeFrame(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/50 text-indigo-600 dark:text-indigo-300 text-xs font-bold border border-indigo-200 dark:border-indigo-800 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Enable Structure & Frame Materials</span>
            </button>
          </div>
        ) : (
          /* VIEW WHEN ENABLED: STRUCTURE MATERIALS TABLE */
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900/60 shadow-sm">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-700/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="p-3 w-12 text-center">SL</th>
                  <th className="p-3 min-w-[300px]">Structure Profile / Material</th>
                  <th className="p-3 min-w-[180px]">Size / Gauge & Weight Specs</th>
                  <th className="p-3 w-28 text-center">Quantity</th>
                  <th className="p-3 w-28 text-center">Unit</th>
                  <th className="p-3 w-28 text-right">Rate (₹)</th>
                  <th className="p-3 w-32 text-right">Amount (₹)</th>
                  <th className="p-3 w-28 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700/60 text-xs">
                {currentFrameItems.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="p-8 text-center text-slate-500 dark:text-slate-400">
                      <div className="flex flex-col items-center justify-center gap-2.5">
                        <p className="text-xs">
                          No structure materials added yet. Choose a material profile to add:
                        </p>
                        <div className="flex items-center gap-2 flex-wrap justify-center">
                          <button
                            type="button"
                            onClick={handleAddAluminiumSectionFrameRow}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-cyan-50 hover:bg-cyan-100 dark:bg-cyan-950/40 dark:hover:bg-cyan-900/50 text-cyan-700 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800 text-xs font-bold transition hover:scale-[1.02] active:scale-95 cursor-pointer shadow-xs"
                          >
                            <Plus className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                            <span>Aluminium Section</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleAddAluminiumAngleFrameRow}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800 text-xs font-bold transition hover:scale-[1.02] active:scale-95 cursor-pointer shadow-xs"
                          >
                            <Plus className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            <span>Aluminium Angle</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAddFramePipeRow()}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800 text-xs font-bold transition hover:scale-[1.02] active:scale-95 cursor-pointer shadow-xs"
                          >
                            <Plus className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                            <span>Square Pipe</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleAddFrameworkRow}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 text-xs font-bold transition hover:scale-[1.02] active:scale-95 cursor-pointer shadow-xs"
                          >
                            <Plus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>Frame Work</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleAddFrameLabourChargeRow}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800 text-xs font-bold transition hover:scale-[1.02] active:scale-95 cursor-pointer shadow-xs"
                          >
                            <Plus className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                            <span>Labour Charge</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAddCustomFrameRow()}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 text-xs font-bold transition hover:scale-[1.02] active:scale-95 cursor-pointer shadow-xs"
                          >
                            <Plus className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                            <span>Custom Item</span>
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                ) : (
                  currentFrameItems.map((item, idx) => (
                    <tr key={item.id || idx} data-frame-row="true" className="hover:bg-slate-50 dark:hover:bg-slate-700/20 transition">
                      <td className="p-3 text-center font-mono text-slate-400">
                        {idx + 1}
                      </td>

                      {/* STRUCTURE PROFILE DROPDOWN / SEARCHABLE SELECT */}
                      <td className="p-2">
                        <SearchableSelect
                          options={allStructureOptions}
                          value={item.name}
                          onChange={(val) => handleFrameChange(idx, 'name', val)}
                          placeholder="Select Structure Profile (e.g. Aluminium Section, Square Pipe)"
                          className="w-full text-xs font-bold"
                        />

                        {/* Custom Dropdown / Structure Profile Selector */}
                        {(() => {
                          const matchedCustomDropdown = matchCustomDropdown(item, 'structure');
                          if (matchedCustomDropdown) {
                            return renderCustomDropdownPicker(matchedCustomDropdown, item, idx, true);
                          }
                          const normFrameName = (item.name || '').trim().toLowerCase();
                          if (normFrameName === 'framework' || normFrameName === 'labour charge') {
                            return null;
                          }
                          return (
                            <div className="mt-1 flex items-center gap-1 bg-indigo-500/10 dark:bg-slate-950/80 p-1 rounded-lg border border-indigo-500/40">
                              <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 shrink-0">Select:</span>
                              <select
                                value={findSelectedSquirePipe(item.name, item.description)}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val.startsWith('custom_dropdown_')) {
                                    const dropId = val.replace('custom_dropdown_', '');
                                    const drop = (customDropdownConfigs || []).find(c => String(c.id) === String(dropId));
                                    if (drop) {
                                      const firstOpt = drop.options?.[0];
                                      const updated = [...currentFrameItems];
                                      const curr = { ...updated[idx] };
                                      curr.name = firstOpt?.name || drop.name;
                                      curr.custom_dropdown_id = drop.id;
                                      curr.custom_dropdown_name = drop.name;
                                      curr.description = firstOpt?.specs || firstOpt?.group || '';
                                      curr.unit = firstOpt?.unit || 'NOS';
                                      curr.rate = firstOpt?.rate || 0;
                                      curr.kg = firstOpt?.qty || '';
                                      if (!curr.sqft || parseFloat(curr.sqft) <= 0) curr.sqft = 1;
                                      const isWeight = isFrameWeightApplicable(curr);
                                      const weight = isWeight ? getFrameItemWeight(curr) : 1;
                                      const qty = parseFloat(curr.sqft) || 1;
                                      const r = parseFloat(curr.rate) || 0;
                                      curr.total = Number((weight * qty * r).toFixed(2));
                                      curr.amount = curr.total;
                                      updated[idx] = curr;
                                      updateQuoteData({ frame_items: updated });
                                      return;
                                    }
                                  }

                                  const opt = squirePipeOptions.find(p => String(p.id) === String(val));
                                  if (opt) {
                                    const updated = [...currentFrameItems];
                                    const curr = { ...updated[idx] };
                                    curr.name = opt.name;
                                    curr.custom_dropdown_id = null;
                                    curr.custom_dropdown_name = null;
                                    curr.description = `${opt.gauge || ''} (${opt.kg ? `${opt.kg} KG` : ''})`.trim();
                                    curr.gauge = opt.gauge || '';
                                    curr.kg = opt.kg;
                                    curr.unit = 'Kg';
                                    if (!curr.sqft || parseFloat(curr.sqft) <= 0) {
                                      curr.sqft = 1;
                                    }
                                    const newRate = (opt.default_rate !== undefined && opt.default_rate > 0)
                                      ? opt.default_rate
                                      : ((opt.rate !== undefined && opt.rate > 0) ? opt.rate : 0);
                                    if (newRate > 0) {
                                      curr.rate = newRate;
                                    }
                                    const isWeight = isFrameWeightApplicable(curr);
                                    const weight = isWeight ? getFrameItemWeight(curr) : 1;
                                    const qty = (curr.sqft !== '' && curr.sqft !== undefined && curr.sqft !== null) ? (parseFloat(curr.sqft) || 0) : 0;
                                    const r = (curr.rate !== '' && curr.rate !== undefined && curr.rate !== null) ? (parseFloat(curr.rate) || 0) : 0;
                                    curr.total = Number((weight * qty * r).toFixed(2));
                                    curr.amount = curr.total;
                                    updated[idx] = curr;
                                    updateQuoteData({ frame_items: updated });
                                  }
                                }}
                                className="w-full text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-1.5 py-0.5 text-indigo-700 dark:text-indigo-300 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                                title="Select Structure Profile & Gauge"
                              >
                                <option value="">-- Select Profile & Gauge --</option>
                                {structureDropdownConfigs.length > 0 && (
                                  <optgroup label="Custom Structure Dropdowns">
                                    {structureDropdownConfigs.map(c => (
                                      <option key={`cd_${c.id}`} value={`custom_dropdown_${c.id}`}>
                                        {c.name} ({c.options?.length || 0} variants)
                                      </option>
                                    ))}
                                  </optgroup>
                                )}
                                {Object.entries(squirePipeGroups).map(([groupName, groupItems]) => (
                                  <optgroup key={groupName} label={groupName}>
                                    {groupItems.map(p => (
                                      <option key={p.id} value={p.id}>
                                        {p.fullName}{p.rate > 0 ? ` (₹${p.rate})` : ''}
                                      </option>
                                    ))}
                                  </optgroup>
                                ))}
                              </select>
                            </div>
                          );
                        })()}
                      </td>

                      {/* SIZE / SPECS / GAUGE */}
                      <td className="p-2">
                        <input
                          type="text"
                          value={item.description !== undefined ? item.description : ''}
                          onChange={(e) => handleFrameChange(idx, 'description', e.target.value)}
                          placeholder="e.g. 16 Gauge (9.6 KG)"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold outline-none focus:border-indigo-500 shadow-xs"
                        />
                      </td>

                      {/* QUANTITY */}
                      <td className="p-2 text-center">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={item.sqft !== undefined ? item.sqft : ''}
                          onChange={(e) => handleFrameChange(idx, 'sqft', e.target.value)}
                          placeholder="1"
                          className="w-20 px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-center font-mono text-xs font-bold outline-none focus:border-indigo-500 shadow-xs"
                        />
                        {(() => {
                          const isWeight = isFrameWeightApplicable(item);
                          const w = isWeight ? getFrameItemWeight(item) : 1;
                          const q = parseFloat(item.sqft) || 0;
                          if (isWeight && w > 1 && q > 0) {
                            const totWt = Number((w * q).toFixed(2));
                            return (
                              <span
                                className="block text-[10px] text-indigo-600 dark:text-indigo-400 font-bold mt-0.5 whitespace-nowrap"
                                title={`${q} × ${w} KG = ${totWt} KG`}
                              >
                                {totWt} Kg total
                              </span>
                            );
                          }
                          return null;
                        })()}
                      </td>

                      {/* UNIT */}
                      <td className="p-2 text-center">
                        <select
                          value={item.unit || 'Kg'}
                          onChange={(e) => handleFrameChange(idx, 'unit', e.target.value)}
                          className="w-24 px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold outline-none cursor-pointer focus:border-indigo-500"
                        >
                          <option value="Kg">Kg</option>
                          <option value="nos">nos</option>
                          <option value="Length (20ft)">Length (20ft)</option>
                          <option value="Sq.Ft">Sq.Ft</option>
                          <option value="Mtr">Mtr</option>
                          <option value="PCS">PCS</option>
                          <option value="RFT">RFT</option>
                          <option value="Set">Set</option>
                          <option value="LS">LS</option>
                        </select>
                      </td>

                      {/* RATE (₹) */}
                      <td className="p-2 text-right">
                        <input
                          type="number"
                          step="0.01"
                          value={item.rate !== undefined ? item.rate : ''}
                          onChange={(e) => handleFrameChange(idx, 'rate', e.target.value)}
                          placeholder="Rate (₹)"
                          className="w-24 px-2 py-1.5 rounded-lg bg-amber-50 dark:bg-slate-900 border border-amber-400 text-right font-mono text-xs font-bold text-amber-700 dark:text-amber-300 outline-none focus:border-indigo-500 shadow-xs"
                        />
                      </td>

                      {/* AMOUNT (₹) */}
                      <td className="p-3 text-right font-mono font-extrabold text-slate-900 dark:text-white text-sm">
                        <div>₹{(parseFloat(item.total) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                        {(() => {
                          const isWeight = isFrameWeightApplicable(item);
                          const w = isWeight ? getFrameItemWeight(item) : 1;
                          const q = parseFloat(item.sqft) || 0;
                          const r = parseFloat(item.rate) || 0;
                          if (isWeight && w > 1 && q > 0 && r > 0) {
                            return (
                              <span className="block text-[9.5px] font-normal text-slate-400 dark:text-slate-500" title={`Equation: ${w} KG × ${q} × ₹${r}`}>
                                {w} kg × {q} × ₹{r}
                              </span>
                            );
                          }
                          return null;
                        })()}
                      </td>

                      {/* ACTIONS */}
                      <td className="p-2 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleMoveFrameRow(idx, 'up')}
                            disabled={idx === 0}
                            className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 disabled:opacity-30 transition"
                            title="Move Up"
                          >
                            <MoveUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveFrameRow(idx, 'down')}
                            disabled={idx === currentFrameItems.length - 1}
                            className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 disabled:opacity-30 transition"
                            title="Move Down"
                          >
                            <MoveDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleInsertFrameRowBelow(idx)}
                            className="p-1 rounded text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition"
                            title="Insert Below"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicateFrameRow(idx)}
                            className="p-1 rounded text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition"
                            title="Duplicate"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteFrameRow(idx)}
                            className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition"
                            title="Delete Row"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}

                {/* TOTAL ROW */}
                <tr className="bg-indigo-50 dark:bg-indigo-950/40 font-black text-slate-900 dark:text-indigo-200 border-t-2 border-indigo-200 dark:border-indigo-800">
                  <td colSpan="6" className="p-3 text-right uppercase text-xs text-indigo-900 dark:text-indigo-300">
                    TOTAL STRUCTURE & FRAME COST:
                  </td>
                  <td className="p-3 text-right font-mono text-base text-indigo-700 dark:text-indigo-300">
                    ₹{(currentProduct.frame_total || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="p-3"></td>
                </tr>
              </tbody>
            </table>

            {/* STRUCTURE & FRAME REFERENCE IMAGES */}
            <div className="p-4 border-t border-slate-200 dark:border-slate-700/80 bg-white/70 dark:bg-slate-900/80 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-indigo-500" />
                    <span>Structure & Frame Images</span>
                    {Array.isArray(currentProduct.frame_images) && currentProduct.frame_images.length > 0 && (
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                        {currentProduct.frame_images.length}
                      </span>
                    )}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Upload structural drawings, MS frame elevations, or site framework reference photos.
                  </p>
                </div>

                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer transition shadow-sm">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingFrameImage ? 'Uploading...' : 'Upload Structure Images'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleFrameImageUpload}
                    disabled={uploadingFrameImage}
                    className="hidden"
                  />
                </label>
              </div>

              {Array.isArray(currentProduct.frame_images) && currentProduct.frame_images.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
                  {currentProduct.frame_images.map((imgUrl, idx) => (
                    <div
                      key={`${imgUrl.slice(0, 32)}_${idx}`}
                      className="group relative aspect-square rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 cursor-pointer"
                      onClick={() => {
                        const modalIdx = allDesignerImages.findIndex(i => i.url === imgUrl);
                        setImagePreviewState({ isOpen: true, initialIndex: Math.max(0, modalIdx) });
                      }}
                    >
                      <img
                        src={imgUrl}
                        alt={`Structure ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveFrameImage(idx);
                        }}
                        className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-rose-600/90 hover:bg-rose-700 text-white opacity-0 group-hover:opacity-100 transition cursor-pointer shadow"
                        title="Remove image"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 3. LABOUR & OTHER CHARGES TABLE (WITH ADD, EDIT, DELETE) */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-md space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-700">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Wrench className="w-5 h-5 text-amber-500" />
              3. Labour & Other Charges Table (Add, Edit & Delete)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Add new labour charge rows, edit amounts, or remove unwanted operational charges.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded-full border border-amber-500/20">
              Labour Subtotal: ₹{(quoteData.expenses_total || 0).toLocaleString()}
            </span>

            <div className="relative" ref={laborQuickAddRef}>
              <button
                type="button"
                onClick={() => setShowLaborQuickAddMenu(prev => !prev)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-xs font-bold transition cursor-pointer shadow-xs"
                title="Quick add labour or processing preset"
              >
                <Zap className="w-3.5 h-3.5 text-amber-500" />
                <span>Quick Presets</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showLaborQuickAddMenu ? 'rotate-180' : ''}`} />
              </button>

              {showLaborQuickAddMenu && (
                <div className="absolute right-0 mt-1.5 w-72 max-h-80 overflow-y-auto rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl py-1.5 z-30">
                  <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Production Labour</div>
                  {PRODUCTION_LABOUR_PRESETS.map(p => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        appendExpenseRow({ name: p.label, size: p.size, unit: 'LS', qty: 1, rate: p.rate });
                        setShowLaborQuickAddMenu(false);
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-slate-700/70 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span>{p.label}</span>
                      <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400">₹{p.rate}</span>
                    </button>
                  ))}

                  <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-t border-slate-100 dark:border-slate-700 mt-1">CNC Cutting (by Thickness)</div>
                  {CNC_CUTTING_THICKNESS_PRESETS.map(p => (
                    <button
                      key={`cnc_${p.id}`}
                      type="button"
                      onClick={() => {
                        appendExpenseRow({ name: 'CNC Cutting Charge', size: p.size, unit: 'Sq.Ft', qty: 1, rate: p.rate });
                        setShowLaborQuickAddMenu(false);
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-slate-700/70 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span>CNC Cutting {p.size}</span>
                      <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400">₹{p.rate}/Sq.Ft</span>
                    </button>
                  ))}

                  <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-t border-slate-100 dark:border-slate-700 mt-1">Operational & Processing</div>
                  {STANDARD_OPERATIONAL_CHARGES.map(p => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        appendExpenseRow({ name: p.name, size: p.size || '-', unit: p.unit || 'Job', qty: 1, rate: p.rate });
                        setShowLaborQuickAddMenu(false);
                      }}
                      className="w-full px-3 py-1.5 text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-slate-700/70 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span>{p.name}</span>
                      <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400">₹{p.rate}/{p.unit}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              onClick={() => setShowAddLaborInput(!showAddLaborInput)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold shadow-md shadow-amber-500/20 transition hover:scale-[1.02] active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>Add Labour Charge</span>
            </button>
          </div>
        </div>

        {/* Form to Add New Processing / Labour Charge */}
        {showAddLaborInput && (
          <form onSubmit={handleAddCustomLabor} className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700 flex flex-wrap items-center gap-3 animate-fadeIn">
            <div className="flex-1 min-w-[220px]">
              <label htmlFor="new-labour-preset" className="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">Charge Type</label>
              <select
                id="new-labour-preset"
                value={newLaborPreset}
                onChange={(e) => handleSelectLaborPreset(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 text-xs font-bold text-slate-900 dark:text-white outline-none cursor-pointer"
                required
              >
                <option value="" disabled>Select charge type</option>
                {LABOUR_CHARGE_GROUPS.map(group => (
                  <optgroup key={group.label} label={group.label}>
                    {group.charges.map(charge => (
                      <option key={charge.id} value={charge.id}>
                        {charge.label || charge.name} (₹{charge.rate}/{charge.unit})
                      </option>
                    ))}
                  </optgroup>
                ))}
                <option value="custom">Custom Charge</option>
              </select>
              {newLaborPreset === 'custom' && (
                <input
                  type="text"
                  aria-label="Custom charge name"
                  value={newLaborName}
                  onChange={(e) => setNewLaborName(e.target.value)}
                  placeholder="e.g. Special Crane Lift / Sampling"
                  className="mt-2 w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 text-xs font-bold text-slate-900 dark:text-white outline-none"
                  required
                />
              )}
            </div>
            <div className="w-28">
              <label className="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">Size / Specs</label>
              <input
                type="text"
                value={newLaborSize}
                onChange={(e) => setNewLaborSize(e.target.value)}
                placeholder="-"
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 text-xs font-mono font-bold text-slate-900 dark:text-white outline-none text-center"
              />
            </div>
            <div className="w-24">
              <label className="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">Unit</label>
              <select
                value={newLaborUnit}
                onChange={(e) => setNewLaborUnit(e.target.value)}
                className="w-full px-2 py-2 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 text-xs font-bold text-slate-900 dark:text-white outline-none cursor-pointer"
              >
                {labourUnitOptions.map(u => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
            <div className="w-20">
              <label className="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">Quantity</label>
              <input
                type="number"
                step="any"
                min="0"
                value={newLaborQty}
                required
                onChange={(e) => {
                  const q = e.target.value;
                  setNewLaborQty(q);
                  if (newLaborRate) {
                    setNewLaborAmount(((parseFloat(q) || 0) * (parseFloat(newLaborRate) || 0)).toFixed(2));
                  }
                }}
                placeholder="1"
                className="w-full px-2 py-2 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 text-xs font-mono font-bold text-slate-900 dark:text-white outline-none text-center"
              />
            </div>
            <div className="w-28">
              <label className="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">Rate (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={newLaborRate}
                onChange={(e) => {
                  const r = e.target.value;
                  setNewLaborRate(r);
                  setNewLaborAmount(((parseFloat(newLaborQty) || 0) * (parseFloat(r) || 0)).toFixed(2));
                }}
                placeholder="Rate (₹)"
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 text-xs font-mono font-bold text-slate-900 dark:text-white outline-none text-right"
              />
            </div>
            <div className="w-28">
              <label className="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">Amount (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={newLaborAmount}
                onChange={(e) => {
                  const a = e.target.value;
                  setNewLaborAmount(a);
                  const q = parseFloat(newLaborQty) || 0;
                  if (q > 0) {
                    setNewLaborRate(((parseFloat(a) || 0) / q).toFixed(2));
                  }
                }}
                placeholder="Amount (₹)"
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 text-xs font-mono font-bold text-slate-900 dark:text-white outline-none text-right"
              />
            </div>
            <div className="flex items-center gap-2 pt-5">
              <button type="submit" className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-black text-xs shadow">
                Save Row
              </button>
              <button type="button" onClick={() => setShowAddLaborInput(false)} className="p-2 text-slate-500 hover:text-rose-500">
                <X className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900/60">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-purple-100 dark:bg-slate-950/90 text-purple-950 dark:text-purple-300 uppercase tracking-wider font-extrabold border-b border-purple-200 dark:border-slate-700">
                <th className="p-3 w-12 text-center">SL NO</th>
                <th className="p-3 min-w-[200px]">LABOUR & CHARGE TYPE</th>
                <th className="p-3 min-w-[140px]">SIZE / SPECS</th>
                <th className="p-3 w-24 text-center">UNIT</th>
                <th className="p-3 w-24 text-center">QUANTITY</th>
                <th className="p-3 w-28 text-right">RATE (₹)</th>
                <th className="p-3 w-32 text-right">AMOUNT (₹)</th>
                <th className="p-3 w-32 min-w-[130px] text-center">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-800 dark:text-slate-200 font-medium">
              {expenseEntries.length === 0 ? (
                <tr>
                  <td colSpan="8" className="p-8 text-center text-slate-400 italic">
                    No labour charges added yet. Click <span className="text-amber-500 font-bold">"Add Labour Charge"</span> above.
                  </td>
                </tr>
              ) : (
                expenseEntries.map((item, idx) => {
                  const isProductionLabour = isProductionLabourCharge(item);

                  const isCncCutting = !isProductionLabour && (
                    (item.key && item.key.includes('cnc')) ||
                    isCncCuttingCharge(item.name)
                  );

                  const cleanName = (item.name || '').replace(/\s*-\s*₹\d+(\.\d+)?/g, '').trim().toLowerCase();
                  const cleanSize = (item.size || '').replace(/\s*\(₹\d+(\.\d+)?\)/g, '').trim().toLowerCase();

                  const matchedPreset = isProductionLabour ? PRODUCTION_LABOUR_PRESETS.find(
                    p => p.label.toLowerCase() === cleanName ||
                         p.size.toLowerCase() === cleanSize ||
                         p.size.toLowerCase() === cleanName
                  ) : null;

                  const matchedCncPreset = isCncCutting ? matchCncPreset(item.size, item.rate) : null;

                  const isDefault = isProductionLabour && !matchedPreset && (
                    !item.name ||
                    cleanName === 'labour charge (default)' ||
                    cleanName === 'production labour' ||
                    cleanName === 'production labour (default)' ||
                    cleanName.includes('default')
                  );

                  return (
                    <tr key={item.key || idx} data-labor-row="true" className="hover:bg-slate-100 dark:hover:bg-slate-800/40 transition">
                      <td className="p-2.5 text-center font-mono text-slate-500">{idx + 1}</td>
                      
                      {/* Column 2: LABOUR & CHARGE TYPE */}
                      <td className="p-2.5 font-bold text-slate-900 dark:text-white">
                        {isProductionLabour ? (
                          editingLabourName[item.key] ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={item.name || ''}
                                onChange={(e) => handleExpenseFieldChange(item.key, 'name', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-400 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-amber-500/20"
                                placeholder="Labour Charge Type"
                                autoFocus
                              />
                              <button
                                type="button"
                                onClick={() => setEditingLabourName(prev => ({ ...prev, [item.key]: false }))}
                                className="p-1.5 text-slate-400 hover:text-amber-500 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                                title="Switch to Dropdown List"
                              >
                                <ChevronDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1">
                              <select
                                value={matchedPreset?.id || (isDefault ? 'default' : 'custom')}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val === 'custom') {
                                    setEditingLabourName(prev => ({ ...prev, [item.key]: true }));
                                  } else if (val === 'default') {
                                    handleExpenseMultipleFieldsChange(item.key, {
                                      name: 'Labour Charge (Default)',
                                      size: '-',
                                      rate: 0
                                    });
                                  } else {
                                    const preset = PRODUCTION_LABOUR_PRESETS.find(p => p.id === val);
                                    if (preset) {
                                      handleExpenseMultipleFieldsChange(item.key, {
                                        name: preset.label,
                                        size: preset.size,
                                        rate: preset.rate
                                      });
                                    }
                                  }
                                }}
                                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-400 dark:border-amber-600 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-amber-500/20 cursor-pointer shadow-sm"
                              >
                                <option value="default">Labour Charge (Default)</option>
                                {PRODUCTION_LABOUR_PRESETS.map(p => (
                                  <option key={p.id} value={p.id}>
                                    {p.label}
                                  </option>
                                ))}
                                <option value="custom">✏️ Custom / Type Other Name...</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => setEditingLabourName(prev => ({ ...prev, [item.key]: true }))}
                                className="p-1.5 text-slate-400 hover:text-amber-500 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                                title="Edit Name Directly"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )
                        ) : isCncCutting ? (
                          editingLabourName[item.key] ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={item.name || ''}
                                onChange={(e) => handleExpenseFieldChange(item.key, 'name', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-sky-400 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500/20"
                                placeholder="CNC Charge Name"
                                autoFocus
                              />
                              <button
                                type="button"
                                onClick={() => setEditingLabourName(prev => ({ ...prev, [item.key]: false }))}
                                className="p-1.5 text-slate-400 hover:text-sky-500 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                                title="Switch to Dropdown List"
                              >
                                <ChevronDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1">
                              <select
                                value={matchedCncPreset?.id || (item.name === 'CNC Cutting Charge' ? 'default' : 'custom')}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val === 'custom') {
                                    setEditingLabourName(prev => ({ ...prev, [item.key]: true }));
                                  } else if (val === 'default') {
                                    handleExpenseMultipleFieldsChange(item.key, {
                                      name: 'CNC Cutting Charge',
                                      size: '3 mm',
                                      rate: 15,
                                      unit: 'Sq.Ft'
                                    });
                                  } else {
                                    const preset = CNC_CUTTING_THICKNESS_PRESETS.find(p => p.id === val);
                                    if (preset) {
                                      handleExpenseMultipleFieldsChange(item.key, {
                                        name: 'CNC Cutting Charge',
                                        size: preset.size,
                                        rate: preset.rate,
                                        unit: 'Sq.Ft'
                                      });
                                    }
                                  }
                                }}
                                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-sky-400 dark:border-sky-600 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500/20 cursor-pointer shadow-sm"
                              >
                                <option value="default">CNC Cutting Charge (Standard)</option>
                                {CNC_CUTTING_THICKNESS_PRESETS.map(p => (
                                  <option key={p.id} value={p.id}>
                                    CNC Cutting - {p.size} (₹{p.rate}/Sq.Ft)
                                  </option>
                                ))}
                                <option value="custom">✏️ Custom / Type Other Name...</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => setEditingLabourName(prev => ({ ...prev, [item.key]: true }))}
                                className="p-1.5 text-slate-400 hover:text-sky-500 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                                title="Edit Name Directly"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )
                        ) : (
                          <input
                            type="text"
                            value={item.name || ''}
                            onChange={(e) => handleExpenseFieldChange(item.key, 'name', e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-amber-500"
                          />
                        )}
                      </td>

                      {/* Column 3: SIZE / SPECS */}
                      <td className="p-2.5">
                        {isProductionLabour ? (
                          editingLabourSize[item.key] ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={item.size !== undefined ? item.size : '-'}
                                onChange={(e) => handleExpenseFieldChange(item.key, 'size', e.target.value)}
                                placeholder="-"
                                className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-400 text-center font-mono text-xs outline-none focus:ring-2 focus:ring-amber-500/20"
                                autoFocus
                              />
                              <button
                                type="button"
                                onClick={() => setEditingLabourSize(prev => ({ ...prev, [item.key]: false }))}
                                className="p-1.5 text-slate-400 hover:text-amber-500 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                                title="Switch to Size Dropdown"
                              >
                                <ChevronDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1">
                              <select
                                value={matchedPreset?.id || (item.size === '-' || !item.size ? 'none' : 'custom')}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val === 'custom') {
                                    setEditingLabourSize(prev => ({ ...prev, [item.key]: true }));
                                  } else if (val === 'none') {
                                    handleExpenseMultipleFieldsChange(item.key, {
                                      name: 'Labour Charge (Default)',
                                      size: '-',
                                      rate: 0
                                    });
                                  } else {
                                    const preset = PRODUCTION_LABOUR_PRESETS.find(p => p.id === val);
                                    if (preset) {
                                      handleExpenseMultipleFieldsChange(item.key, {
                                        name: preset.label,
                                        size: preset.size,
                                        rate: preset.rate
                                      });
                                    }
                                  }
                                }}
                                className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-400 dark:border-amber-600 text-center font-mono text-xs font-semibold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-amber-500/20 cursor-pointer shadow-sm"
                              >
                                <option value="none">- Select Size -</option>
                                {PRODUCTION_LABOUR_PRESETS.map(p => (
                                  <option key={p.id} value={p.id}>
                                    {p.size}
                                  </option>
                                ))}
                                <option value="custom">✏️ Custom Specs...</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => setEditingLabourSize(prev => ({ ...prev, [item.key]: true }))}
                                className="p-1.5 text-slate-400 hover:text-amber-500 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                                title="Edit Specs Directly"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )
                        ) : isCncCutting ? (
                          editingLabourSize[item.key] ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={item.size !== undefined ? item.size : '3 mm'}
                                onChange={(e) => handleExpenseFieldChange(item.key, 'size', e.target.value)}
                                placeholder="Thickness (e.g. 3 mm)"
                                className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-sky-400 text-center font-mono text-xs outline-none focus:ring-2 focus:ring-sky-500/20"
                                autoFocus
                              />
                              <button
                                type="button"
                                onClick={() => setEditingLabourSize(prev => ({ ...prev, [item.key]: false }))}
                                className="p-1.5 text-slate-400 hover:text-sky-500 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                                title="Switch to Thickness Dropdown"
                              >
                                <ChevronDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1">
                              <select
                                value={matchedCncPreset?.id || (item.size === '-' || !item.size ? 'none' : 'custom')}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val === 'custom') {
                                    setEditingLabourSize(prev => ({ ...prev, [item.key]: true }));
                                  } else if (val === 'none') {
                                    handleExpenseMultipleFieldsChange(item.key, {
                                      size: '-',
                                      rate: 15,
                                      unit: 'Sq.Ft'
                                    });
                                  } else {
                                    const preset = CNC_CUTTING_THICKNESS_PRESETS.find(p => p.id === val);
                                    if (preset) {
                                      handleExpenseMultipleFieldsChange(item.key, {
                                        size: preset.size,
                                        rate: preset.rate,
                                        unit: 'Sq.Ft'
                                      });
                                    }
                                  }
                                }}
                                className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-sky-400 dark:border-sky-600 text-center font-mono text-xs font-semibold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-sky-500/20 cursor-pointer shadow-sm"
                              >
                                <option value="none">- Select Thickness -</option>
                                {CNC_CUTTING_THICKNESS_PRESETS.map(p => (
                                  <option key={p.id} value={p.id}>
                                    {p.size} (₹{p.rate}/Sq.Ft)
                                  </option>
                                ))}
                                <option value="custom">✏️ Custom Thickness...</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => setEditingLabourSize(prev => ({ ...prev, [item.key]: true }))}
                                className="p-1.5 text-slate-400 hover:text-sky-500 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                                title="Edit Thickness Directly"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )
                        ) : (
                          <input
                            type="text"
                            value={item.size !== undefined ? item.size : '-'}
                            onChange={(e) => handleExpenseFieldChange(item.key, 'size', e.target.value)}
                            placeholder="-"
                            className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-center font-mono text-xs outline-none focus:border-amber-500"
                          />
                        )}
                      </td>

                      {/* Column 4: UNIT */}
                      <td className="p-2.5 text-center">
                        <select
                          value={item.unit || (isCncCutting ? 'Sq.Ft' : (defaultExpenseUnits[item.key] || 'Job'))}
                          onChange={(e) => handleExpenseFieldChange(item.key, 'unit', e.target.value)}
                          className="w-full px-1.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold focus:border-amber-500 outline-none cursor-pointer"
                        >
                          {labourUnitOptions.map(u => (
                            <option key={u} value={u}>{u}</option>
                          ))}
                        </select>
                      </td>

                      {/* Column 5: QUANTITY */}
                      <td className="p-2.5 text-center">
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          value={item.qty !== undefined && item.qty !== null && item.qty !== '' && item.qty !== 0 ? item.qty : ''}
                          onChange={(e) => handleExpenseFieldChange(item.key, 'qty', e.target.value)}
                          placeholder="0"
                          className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-bold font-mono text-center text-xs outline-none focus:border-amber-500"
                        />
                      </td>

                      {/* Column 6: RATE (₹) */}
                      <td className="p-2.5">
                        <input
                          type="number"
                          step="1"
                          min="0"
                          value={item.rate !== undefined ? item.rate : ''}
                          onChange={(e) => handleExpenseFieldChange(item.key, 'rate', e.target.value)}
                          placeholder="0"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-right font-mono font-bold text-slate-900 dark:text-white text-xs outline-none focus:border-amber-500"
                        />
                      </td>

                      {/* Column 7: AMOUNT (₹) */}
                      <td className="p-2.5">
                        <input
                          type="number"
                          step="1"
                          min="0"
                          value={item.amount !== undefined ? item.amount : ''}
                          onChange={(e) => handleExpenseFieldChange(item.key, 'amount', e.target.value)}
                          placeholder="0"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-slate-900 border border-amber-400 text-right font-mono font-bold text-amber-700 dark:text-amber-300 text-xs outline-none focus:border-amber-500"
                        />
                      </td>

                      {/* Column 8: ACTIONS */}
                      <td className="p-2.5 text-center">
                        <div className="flex items-center justify-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => handleMoveLaborRow(idx, 'up')}
                            disabled={idx === 0 || labourOrder(item) !== labourOrder(expenseEntries[idx - 1])}
                            className="p-1 rounded text-slate-400 hover:text-amber-600 dark:hover:text-white disabled:opacity-20 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
                            title="Move Charge Up"
                          >
                            <MoveUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveLaborRow(idx, 'down')}
                            disabled={idx === expenseEntries.length - 1 || labourOrder(item) !== labourOrder(expenseEntries[idx + 1])}
                            className="p-1 rounded text-slate-400 hover:text-amber-600 dark:hover:text-white disabled:opacity-20 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
                            title="Move Charge Down"
                          >
                            <MoveDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleInsertLaborRowBelow(idx)}
                            className="p-1 rounded text-slate-400 hover:text-amber-500 dark:hover:text-amber-400 hover:bg-amber-500/10 dark:hover:bg-amber-500/20 transition"
                            title="Insert New Charge Just Below"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicateLaborRow(idx)}
                            className="p-1 rounded text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition"
                            title="Duplicate Charge"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteLaborRow(item.key)}
                            className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition"
                            title="Delete Charge Row"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}

              <tr className="bg-amber-100 dark:bg-amber-950/40 font-black text-slate-900 dark:text-amber-200">
                <td colSpan="6" className="p-3 text-right uppercase text-xs">LABOUR & CHARGES SUB-TOTAL:</td>
                <td className="p-3 text-right font-mono text-base text-amber-700 dark:text-amber-300">
                  ₹{(currentProduct.expenses_total || 0).toLocaleString()}
                </td>
                <td className="p-3"></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. SERVICE MARGIN & PROFIT CONTROLS */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-md space-y-6">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-700">
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sliders className="w-5 h-5 text-amber-500" />
            4. Service Charge / Margin (%) & Profit Calculation
          </h3>
          <span className="text-xs font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded-full border border-amber-500/20">
            Default Margin: 40%
          </span>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Margin Percentage:</span>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min="0"
                max="500"
                step="0.5"
                value={marginPercent !== undefined ? marginPercent : 40}
                onChange={(e) => handleMarginPercentChange(e.target.value)}
                className="w-20 px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-900 border border-amber-500/60 text-base font-black font-mono text-amber-500 text-right outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
              />
              <span className="text-sm font-black font-mono text-amber-500">%</span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="relative pt-2 pb-5">
              <input
                type="range"
                min="0"
                max="100"
                step="1"
                value={Math.min(100, Math.max(0, marginPercent || 0))}
                onChange={(e) => handleMarginPercentChange(e.target.value)}
                className="w-full h-3 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
              />

              {/* Mathematically Accurate Scale Marks aligned to exact percentage */}
              <div className="relative w-full h-4 mt-1">
                {[0, 20, 40, 60, 80, 100].map(tick => (
                  <div
                    key={tick}
                    style={{ left: `${tick}%` }}
                    className="absolute -translate-x-1/2 flex flex-col items-center cursor-pointer select-none"
                    onClick={() => handleMarginPercentChange(tick)}
                  >
                    <div className={`w-0.5 h-1.5 ${Math.round(marginPercent) === tick ? 'bg-amber-500' : 'bg-slate-300 dark:bg-slate-600'}`} />
                    <span className={`text-[10px] font-mono font-bold ${Math.round(marginPercent) === tick ? 'text-amber-500 font-black scale-110' : 'text-slate-400 dark:text-slate-500 hover:text-slate-700'}`}>
                      {tick}%
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Quick 1-Click Margin Preset Pills */}
            <div className="flex items-center gap-1.5 flex-wrap pt-1">
              <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mr-1">
                Quick Presets:
              </span>
              {[0, 15, 25, 35, 40, 50, 75, 100].map(p => (
                <button
                  key={p}
                  type="button"
                  onClick={() => handleMarginPercentChange(p)}
                  className={`px-2.5 py-0.5 rounded-lg text-[11px] font-mono font-bold transition ${
                    marginPercent === p
                      ? 'bg-amber-500 text-slate-950 font-black shadow-sm scale-105 ring-1 ring-amber-400'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-amber-500/20 hover:text-amber-600 dark:hover:text-amber-400'
                  }`}
                >
                  {p}%
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Direct Calculated Margin Amount (₹)
              </label>
              <input
                type="number"
                step="any"
                value={marginAmount !== undefined ? marginAmount : ''}
                onChange={(e) => handleMarginAmountChange(e.target.value)}
                placeholder="₹ Amount"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-amber-500/50 text-xs font-mono font-bold text-amber-600 dark:text-amber-400 outline-none focus:border-amber-400"
              />
            </div>
            <div className="bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between text-[11px]">
              <div>
                <span className="text-slate-500 block text-[10px]">Design & Transport ({((marginPercent || 0) * (15 / 40)).toFixed(1)}%):</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">₹{(currentProduct.design_transport_amount || 0).toLocaleString()}</span>
              </div>
              <div className="text-right">
                <span className="text-slate-500 block text-[10px]">Service Charge ({((marginPercent || 0) - ((marginPercent || 0) * (15 / 40))).toFixed(1)}%):</span>
                <span className="font-mono font-bold text-amber-600 dark:text-amber-400">₹{(currentProduct.service_charge_amount || 0).toLocaleString()}</span>
              </div>
            </div>

          </div>
        </div>
      </div>

      {/* 6. FINANCIAL ESTIMATION SUMMARY */}
      <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-amber-500/50 dark:border-amber-500/30 shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
          <h3 className="text-xs uppercase font-extrabold tracking-widest text-amber-600 dark:text-amber-400">
            Financial Estimation Summary — <span className="text-slate-900 dark:text-white font-black">{currentProduct.title || `Product ${activeIndex + 1}`}</span>
          </h3>
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
            Product {activeIndex + 1} of {products.length}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 text-xs items-center">
          <div>
            <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Active Product Subtotal:</span>
            <span className="text-base font-extrabold font-mono text-slate-900 dark:text-white mt-0.5 block">₹{(currentProduct.subtotal || 0).toLocaleString()}</span>
          </div>

          <div>
            <span className="text-slate-500 dark:text-slate-400 block text-[11px]">Active Margin ({currentProduct.profit_percent ?? 40}%):</span>
            <span className="text-base font-extrabold font-mono text-amber-600 dark:text-amber-400 mt-0.5 block">₹{(currentProduct.profit_amount || 0).toLocaleString()}</span>
          </div>

          <div>
            <span className="text-slate-500 dark:text-slate-400 block text-[11px]">This Product Quoted LS:</span>
            <span className="text-xl font-black font-mono text-amber-600 dark:text-amber-400 mt-0.5 block">₹{(currentProduct.rounded_total || 0).toLocaleString()}</span>
          </div>

          <div className="col-span-2 bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent dark:from-amber-950/30 dark:via-slate-900 dark:to-slate-950 p-3 rounded-xl border border-amber-500/30 text-center shadow-sm">
            <span className="text-amber-700 dark:text-amber-400 block text-[10px] font-bold uppercase tracking-wider">
              ALL PRODUCTS COMBINED TOTAL ({products.length} Products):
            </span>
            <span className="text-2xl font-black font-mono text-amber-500 dark:text-amber-400 mt-0.5 block">
              ₹{(productsCombinedTotal || quoteData.rounded_total || 0).toLocaleString()}
            </span>
          </div>
        </div>
      </div>

      {vaultSuccessMsg && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-xs font-bold text-center animate-fadeIn">
          {vaultSuccessMsg}
        </div>
      )}

      </div>

      {/* BOTTOM NAVIGATION */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 no-print">
        <button
          onClick={onPrevStep}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-300 font-semibold text-xs transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Designer Section (Step 1)</span>
        </button>

        {readOnly ? (
          <button type="button" onClick={onNextStep} className="rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-bold text-slate-950">
            View quotation (Step 3)
          </button>
        ) : (
        <div className="flex items-center gap-3">
          <button
            onClick={handleSaveToVault}
            disabled={savingVault}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-bold text-xs shadow-sm transition active:scale-95 disabled:opacity-50"
          >
            <FolderArchive className="w-4 h-4 text-amber-500" />
            <span>{savingVault ? 'Saving to Vault...' : 'Save to Vault'}</span>
          </button>

          <button
            onClick={handleForwardToFrontOffice}
            className="flex items-center gap-2.5 px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-sm shadow-lg shadow-amber-500/25 transition-all transform hover:scale-[1.02] active:scale-95"
          >
            <Send className="w-5 h-5" />
            <span>Forward to Front Office for Quotation</span>
          </button>
        </div>
        )}
      </div>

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
      <AddCustomMaterialModal
        isOpen={customMaterialInitialData !== null && !readOnly}
        initialData={customMaterialInitialData}
        onClose={() => setCustomMaterialInitialData(null)}
        onMaterialSaved={(material) => {
          handleAddMaterialRow(material);
          onRefreshMaterials?.();
        }}
      />
    </div>
  );
}
