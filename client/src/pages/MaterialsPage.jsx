import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Database, Plus, Search, Trash2, Edit3, Check, ArrowLeft, RefreshCw, Layers, Zap, Upload, CheckCircle2, AlertCircle, X, TrendingUp, TrendingDown, History, BarChart3, ArrowUpRight, ArrowDownRight, Activity, Sparkles, Grid, FileSpreadsheet, Box, Sliders, Copy, Eye, Tag, ChevronDown, Settings, RotateCcw, RotateCw } from 'lucide-react';
import axios from 'axios';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

export default function MaterialsPage({ onUpdateUndoState }) {
  const navigate = useNavigate();
  const { tab } = useParams();
  const [searchParams] = useSearchParams();

  // URL-driven active tab: /materials/:tab or /materials?tab=...
  const activeTab = useMemo(() => {
    const raw = (tab || searchParams.get('tab') || 'catalog').toLowerCase();
    if (raw === 'custom' || raw === 'custom-materials') return 'custom';
    if (raw === 'structure' || raw === 'structure-materials' || raw === 'structure-and-frame' || raw === 'structure-frame') return 'structure';
    if (raw === 'dropdowns' || raw === 'custom-dropdowns' || raw === 'dropdown' || raw === 'variants') return 'dropdowns';
    if (raw === 'history' || raw === 'trends' || raw === 'price-history') return 'history';
    return 'catalog';
  }, [tab, searchParams]);

  const handleTabChange = (newTab) => {
    navigate(`/materials/${newTab}`);
    if (newTab === 'custom') {
      fetchCustomMaterials();
    } else if (newTab === 'structure') {
      fetchStructureMaterials();
    } else if (newTab === 'dropdowns') {
      fetchCustomDropdowns();
    }
  };

  const [materials, setMaterials] = useState([]);
  const [rateHistory, setRateHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(() => {
    return localStorage.getItem('interext_materials_category') || 'ALL';
  });

  useEffect(() => {
    if (selectedCategory) {
      localStorage.setItem('interext_materials_category', selectedCategory);
    }
  }, [selectedCategory]);
  const [selectedHistoryItem, setSelectedHistoryItem] = useState('ALL');

  // Tally Sync State
  const [tallySyncing, setTallySyncing] = useState(false);
  const [tallyMessage, setTallyMessage] = useState('');
  const [showTallyModal, setShowTallyModal] = useState(false);

  // History Stack for Materials Master Catalog
  const [past, setPast] = useState([]);
  const [future, setFuture] = useState([]);

  // New Item State
  const [newName, setNewName] = useState('');
  const [newUnit, setNewUnit] = useState('SQFT');
  const [newRate, setNewRate] = useState('');
  const [newCategory, setNewCategory] = useState('General');
  const [error, setError] = useState('');

  // Editing Row State
  const [editingId, setEditingId] = useState(null);
  const [editRate, setEditRate] = useState('');

  // Custom Materials from Presets State
  const [customMaterials, setCustomMaterials] = useState([]);
  const [customLoading, setCustomLoading] = useState(false);
  const [editingCustomName, setEditingCustomName] = useState(null);
  const [customEditRate, setCustomEditRate] = useState('');
  const [customSelectedUnit, setCustomSelectedUnit] = useState('ALL');
  const [customSearchQuery, setCustomSearchQuery] = useState('');
  const [customFilterMaster, setCustomFilterMaster] = useState('ALL'); // 'ALL' | 'IN_MASTER' | 'NOT_IN_MASTER'
  const [expandedPresetsName, setExpandedPresetsName] = useState(null);
  const [customActionMsg, setCustomActionMsg] = useState('');
  const [inlineCustomForm, setInlineCustomForm] = useState({ name: '', unit: 'SQFT', rate: '', category: 'Custom / Preset' });
  const [showAddCustomModal, setShowAddCustomModal] = useState(false);
  const [newCustomModalForm, setNewCustomModalForm] = useState({ name: '', unit: 'SQFT', rate: '', category: 'Custom / Preset' });

  // Structure & Frame Materials State (Square Pipes & Frame Profiles)
  const [structureMaterials, setStructureMaterials] = useState([]);
  const [structureLoading, setStructureLoading] = useState(false);
  const [structureSearchQuery, setStructureSearchQuery] = useState('');
  const [structureGaugeFilter, setStructureGaugeFilter] = useState('ALL');
  const [editingStructureId, setEditingStructureId] = useState(null);
  const [structureEditForm, setStructureEditForm] = useState({ sl_no: '', item: '', unit: '14 Gauge', kg: '', rate: '' });
  const [showAddStructureModal, setShowAddStructureModal] = useState(false);
  const [newStructureForm, setNewStructureForm] = useState({ sl_no: '', item: '', unit: '14 Gauge', kg: '', rate: '' });
  const [inlineStructureForm, setInlineStructureForm] = useState({ item: '', unit: '14 Gauge', kg: '', rate: '' });
  const [structureActionMsg, setStructureActionMsg] = useState('');

  const fetchMaterials = async () => {
    try {
      setLoading(true);
      const res = await axios.get('/api/materials?master_only=true');
      setMaterials(res.data || []);
    } catch (err) {
      console.error('Fetch materials error:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchRateHistory = async () => {
    try {
      const res = await axios.get('/api/materials/rate-history');
      setRateHistory(res.data || []);
    } catch (err) {
      console.error('Fetch rate history error:', err);
    }
  };

  const fetchCustomMaterials = async () => {
    try {
      setCustomLoading(true);
      const res = await axios.get('/api/materials/custom');
      setCustomMaterials(res.data || []);
    } catch (err) {
      console.error('Fetch custom materials error:', err);
    } finally {
      setCustomLoading(false);
    }
  };

  const fetchStructureMaterials = async () => {
    try {
      setStructureLoading(true);
      const res = await axios.get('/api/materials/structure');
      setStructureMaterials(res.data || []);
    } catch (err) {
      console.error('Fetch structure materials error:', err);
    } finally {
      setStructureLoading(false);
    }
  };

  // Custom Dropdowns & Variant Selectors State
  const [customDropdowns, setCustomDropdowns] = useState([]);
  const [dropdownsLoading, setDropdownsLoading] = useState(false);
  const [dropdownSearchQuery, setDropdownSearchQuery] = useState('');
  const [showDropdownModal, setShowDropdownModal] = useState(false);
  const [editingDropdownId, setEditingDropdownId] = useState(null);
  const [dropdownActionMsg, setDropdownActionMsg] = useState('');
  const [showAdvancedRules, setShowAdvancedRules] = useState(false);
  const [dropdownForm, setDropdownForm] = useState({
    name: '',
    trigger_keywords: '',
    label: 'Model:',
    target_section: 'all',
    badge_color: 'indigo',
    dropdown_mode: 'cascading', // 'single' | 'cascading'
    tier1_label: 'Gauge / Series:',
    tier2_label: 'Pipe Size / Model:',
    target_material_category: 'All Categories',
    options: []
  });

  const autoDetectDropdownSettings = (rawName, category = '') => {
    const clean = (rawName || '').toLowerCase().trim();
    let keywords = clean;
    let label = 'Model:';
    let tier1 = 'Group / Series:';
    let tier2 = 'Model / Size:';
    let mode = 'cascading';
    let targetSection = 'all';
    let badgeColor = 'indigo';
    let targetCat = category || 'All Categories';

    if (clean.includes('pipe') || clean.includes('squire') || clean.includes('square') || clean.includes('frame')) {
      keywords = 'squire pipe, square pipe, ms pipe, pipe, ms square pipe, structure, frame';
      label = 'Pipe Size / Gauge:';
      tier1 = 'Gauge / Series:';
      tier2 = 'Pipe Size / Profile:';
      mode = 'cascading';
      targetSection = 'all';
      badgeColor = 'amber';
      targetCat = 'Structure & Frame';
    } else if (clean.includes('power') || clean.includes('supply') || clean.includes('smps') || clean.includes('driver')) {
      keywords = 'power supply, smps, driver, adapter, impex, mean well, osram';
      label = 'Power Supply Model:';
      tier1 = 'Brand / Warranty:';
      tier2 = 'Wattage / Spec:';
      mode = 'cascading';
      targetSection = 'material';
      badgeColor = 'amber';
      targetCat = 'LED & Power';
    } else if (clean.includes('led') || clean.includes('module') || clean.includes('injection')) {
      keywords = 'led module, injection module, samsung led, 3-led, led strip, led';
      label = 'LED Module Type:';
      tier1 = 'Color / Series:';
      tier2 = 'Wattage / Beam:';
      mode = 'cascading';
      targetSection = 'material';
      badgeColor = 'cyan';
      targetCat = 'LED & Power';
    } else if (clean.includes('acrylic') || clean.includes('sheet') || clean.includes('cast')) {
      keywords = 'acrylic, cast acrylic, plexiglass, sheet, 3mm acrylic, 2mm acrylic';
      label = 'Thickness / Color:';
      tier1 = 'Grade / Type:';
      tier2 = 'Thickness & Color:';
      mode = 'cascading';
      targetSection = 'material';
      badgeColor = 'purple';
      targetCat = 'Sheet & Substrate';
    } else if (clean.includes('acp') || clean.includes('cladding') || clean.includes('panel')) {
      keywords = 'acp, acp sheet, aludecor, eurobond, cladding panel';
      label = 'ACP Grade / Color:';
      tier1 = 'Grade / Core:';
      tier2 = 'Color / Finish:';
      mode = 'single';
      targetSection = 'all';
      badgeColor = 'emerald';
      targetCat = 'Sheet & Substrate';
    } else if (clean.includes('vinyl') || clean.includes('film') || clean.includes('radium')) {
      keywords = 'vinyl, radium, 3m vinyl, avery, cast vinyl';
      label = 'Vinyl Series / Color:';
      tier1 = 'Brand / Series:';
      tier2 = 'Color / Finish:';
      mode = 'single';
      targetSection = 'material';
      badgeColor = 'rose';
      targetCat = 'Print & Vinyl';
    } else if (clean) {
      keywords = clean;
    }

    return { keywords, label, tier1, tier2, mode, targetSection, badgeColor, targetCat };
  };

  const handleApplyPresetTemplate = (templateType) => {
    let name = '';
    let sampleOptions = [];

    if (templateType === 'squire_pipes') {
      name = 'MS Squire Pipes & Frame Profiles';
      const structureOpts = (structureMaterials || []).map(s => ({
        group: s.item || 'Squire Pipe',
        name: `${s.item || 'Squire Pipe'} - ${s.unit || '14 Gauge'}${s.kg ? ` (${s.kg} KG)` : ''}`,
        specs: `${s.unit || '14 Gauge'} (${s.kg ? `${s.kg} KG` : '7.2 KG'})`,
        unit: 'Kg',
        qty: s.kg ? parseFloat(s.kg) : 7.2,
        rate: s.rate !== undefined && s.rate !== null && s.rate !== '' ? s.rate : 85
      }));
      sampleOptions = structureOpts.length > 0 ? structureOpts : [
        { group: 'Squire Pipe 1/2"', name: 'Squire Pipe 1/2" - 14 Gauge (5.5 KG)', specs: '14 Gauge (5.5 KG)', unit: 'Kg', qty: 5.5, rate: 85 },
        { group: 'Squire Pipe 1/2"', name: 'Squire Pipe 1/2" - 16 Gauge (4.0 KG)', specs: '16 Gauge (4.0 KG)', unit: 'Kg', qty: 4.0, rate: 85 },
        { group: 'Squire Pipe 1/2"', name: 'Squire Pipe 1/2" - 18 Gauge (3.2 KG)', specs: '18 Gauge (3.2 KG)', unit: 'Kg', qty: 3.2, rate: 85 },
        { group: 'Squire Pipe 3/4"', name: 'Squire Pipe 3/4" - 14 Gauge (7.2 KG)', specs: '14 Gauge (7.2 KG)', unit: 'Kg', qty: 7.2, rate: 85 },
        { group: 'Squire Pipe 3/4"', name: 'Squire Pipe 3/4" - 16 Gauge (5.0 KG)', specs: '16 Gauge (5.0 KG)', unit: 'Kg', qty: 5.0, rate: 85 },
        { group: 'Squire Pipe 3/4"', name: 'Squire Pipe 3/4" - 18 Gauge (4.0 KG)', specs: '18 Gauge (4.0 KG)', unit: 'Kg', qty: 4.0, rate: 85 },
        { group: 'Squire Pipe 1"', name: 'Squire Pipe 1" - 14 Gauge (7.2 KG)', specs: '14 Gauge (7.2 KG)', unit: 'Kg', qty: 7.2, rate: 85 },
        { group: 'Squire Pipe 1"', name: 'Squire Pipe 1" - 16 Gauge (6.3 KG)', specs: '16 Gauge (6.3 KG)', unit: 'Kg', qty: 6.3, rate: 85 },
        { group: 'Squire Pipe 1"', name: 'Squire Pipe 1" - 18 Gauge (5.5 KG)', specs: '18 Gauge (5.5 KG)', unit: 'Kg', qty: 5.5, rate: 85 }
      ];
    } else if (templateType === 'power_supplies') {
      name = 'Power Supplies';
      sampleOptions = [
        { group: '2 Year Warranty Impex', name: 'Impex Power Supply 100W', specs: '100W 12V 8.3A', unit: 'nos', qty: 1, rate: 467 },
        { group: '2 Year Warranty Impex', name: 'Impex Power Supply 150W', specs: '150W 12V 12.5A', unit: 'nos', qty: 1, rate: 550 },
        { group: '2 Year Warranty Impex', name: 'Impex Power Supply 200W', specs: '200W 12V 16.6A', unit: 'nos', qty: 1, rate: 555 },
        { group: '5 Year Warranty Osram', name: 'Osram Power Supply 60W', specs: '60W 12V 5A', unit: 'nos', qty: 1, rate: 1960 },
        { group: '5 Year Warranty Osram', name: 'Osram Power Supply 150W', specs: '150W 12V 12.5A', unit: 'nos', qty: 1, rate: 2970 }
      ];
    } else if (templateType === 'led_modules') {
      name = 'Samsung & Injection LED Modules';
      sampleOptions = [
        { group: 'Samsung High Bright (6500K)', name: 'Samsung 3-LED 1.2W Cool White', specs: '1.2W 12V IP68 6500K', unit: 'nos', qty: 1, rate: 24 },
        { group: 'Samsung High Bright (6500K)', name: 'Samsung 3-LED 1.5W Cool White', specs: '1.5W 12V IP68 7000K', unit: 'nos', qty: 1, rate: 28 },
        { group: 'Samsung Warm White (3000K)', name: 'Samsung 3-LED 1.2W Warm White', specs: '1.2W 12V IP68 3000K', unit: 'nos', qty: 1, rate: 25 },
        { group: 'RGB Multi-Color', name: 'RGB 3-LED Full Color Module 1.5W', specs: '1.5W 12V Multi-Color IP67', unit: 'nos', qty: 1, rate: 36 }
      ];
    } else if (templateType === 'acrylic_sheets') {
      name = 'Cast & Extruded Acrylic Sheets';
      sampleOptions = [
        { group: 'Cast Acrylic (High Grade)', name: '3mm Cast Opal White Sheet', specs: '3mm Opal White 8x4 ft', unit: 'SQFT', qty: 1, rate: 185 },
        { group: 'Cast Acrylic (High Grade)', name: '5mm Cast Clear Transparent Sheet', specs: '5mm Clear 8x4 ft', unit: 'SQFT', qty: 1, rate: 295 },
        { group: 'Extruded Acrylic', name: '2mm Extruded Clear Sheet', specs: '2mm Clear 8x4 ft', unit: 'SQFT', qty: 1, rate: 120 },
        { group: 'Extruded Acrylic', name: '3mm Extruded White Sheet', specs: '3mm White 8x4 ft', unit: 'SQFT', qty: 1, rate: 165 }
      ];
    }

    const detected = autoDetectDropdownSettings(name);
    setDropdownForm({
      name,
      trigger_keywords: detected.keywords,
      label: detected.label,
      target_section: detected.targetSection,
      badge_color: detected.badgeColor,
      dropdown_mode: detected.mode,
      tier1_label: detected.tier1,
      tier2_label: detected.tier2,
      target_material_category: detected.targetCat,
      options: sampleOptions
    });
  };

  const fetchCustomDropdowns = async () => {
    try {
      setDropdownsLoading(true);
      const res = await axios.get('/api/custom-dropdowns');
      setCustomDropdowns(res.data || []);
    } catch (err) {
      console.error('Fetch custom dropdowns error:', err);
    } finally {
      setDropdownsLoading(false);
    }
  };

  const handleOpenCreateDropdown = () => {
    setEditingDropdownId(null);
    setShowAdvancedRules(false);
    setDropdownForm({
      name: '',
      trigger_keywords: '',
      label: 'Model:',
      target_section: 'all',
      badge_color: 'indigo',
      dropdown_mode: 'cascading',
      tier1_label: 'Gauge / Series:',
      tier2_label: 'Pipe Size / Model:',
      target_material_category: 'All Categories',
      options: [
        { group: 'Standard Options', name: '', specs: '', unit: 'nos', qty: 1, rate: '' }
      ]
    });
    setShowDropdownModal(true);
  };

  const handleOpenEditDropdown = (d) => {
    setEditingDropdownId(d.id);
    setShowAdvancedRules(false);
    const optionsList = Array.isArray(d.options) && d.options.length > 0
      ? d.options.map(opt => ({
          group: opt.group || 'Standard Options',
          name: opt.name || '',
          specs: opt.specs || opt.description || '',
          unit: opt.unit || 'nos',
          qty: opt.qty !== undefined && opt.qty !== null ? opt.qty : 1,
          rate: opt.rate !== undefined && opt.rate !== null ? opt.rate : ''
        }))
      : [{ group: 'Standard Options', name: '', specs: '', unit: 'nos', qty: 1, rate: '' }];

    setDropdownForm({
      name: d.name || '',
      trigger_keywords: d.trigger_keywords || '',
      label: d.label || 'Model:',
      target_section: d.target_section || 'all',
      badge_color: d.badge_color || 'indigo',
      dropdown_mode: d.dropdown_mode || 'cascading',
      tier1_label: d.tier1_label || 'Gauge / Series:',
      tier2_label: d.tier2_label || 'Pipe Size / Model:',
      target_material_category: d.target_material_category || 'All Categories',
      options: optionsList
    });
    setShowDropdownModal(true);
  };

  const handleDuplicateDropdown = async (d) => {
    try {
      const duplicateData = {
        name: `${d.name} (Copy)`,
        trigger_keywords: d.trigger_keywords,
        label: d.label,
        target_section: d.target_section,
        badge_color: d.badge_color,
        dropdown_mode: d.dropdown_mode || 'cascading',
        tier1_label: d.tier1_label || 'Gauge / Series:',
        tier2_label: d.tier2_label || 'Pipe Size / Model:',
        target_material_category: d.target_material_category || 'All Categories',
        options: d.options
      };
      const res = await axios.post('/api/custom-dropdowns', duplicateData);
      setPast(prev => [...prev, { type: 'DUPLICATE_DROPDOWN', item: res.data || duplicateData, createdId: res.data?.id }]);
      setFuture([]);
      setDropdownActionMsg(`✅ Duplicated "${d.name}".`);
      fetchCustomDropdowns();
      setTimeout(() => setDropdownActionMsg(''), 5000);
    } catch (err) {
      console.error('Duplicate dropdown error:', err);
      alert(err.response?.data?.error || 'Failed to duplicate dropdown.');
    }
  };

  const handleSaveDropdown = async (e) => {
    e.preventDefault();
    if (!dropdownForm.name.trim()) {
      alert('Dropdown Name is required.');
      return;
    }
    const validOptions = (dropdownForm.options || []).filter(o => o.name && o.name.trim());
    if (validOptions.length === 0) {
      alert('Please add at least one option with an item name.');
      return;
    }

    // Auto-generate keywords if blank
    const autoKeywords = dropdownForm.trigger_keywords.trim() || autoDetectDropdownSettings(dropdownForm.name).keywords;

    const payload = {
      ...dropdownForm,
      name: dropdownForm.name.trim(),
      trigger_keywords: autoKeywords,
      label: (dropdownForm.label || 'Model:').trim(),
      dropdown_mode: dropdownForm.dropdown_mode || 'cascading',
      tier1_label: (dropdownForm.tier1_label || 'Gauge / Series:').trim(),
      tier2_label: (dropdownForm.tier2_label || 'Pipe Size / Model:').trim(),
      target_material_category: dropdownForm.target_material_category || 'All Categories',
      options: validOptions.map(o => ({
        group: (o.group || 'Standard Options').trim(),
        name: o.name.trim(),
        specs: (o.specs || '').trim(),
        unit: o.unit || 'nos',
        qty: parseFloat(o.qty) || 1,
        rate: o.rate !== '' ? (parseFloat(o.rate) || 0) : 0
      }))
    };

    try {
      if (editingDropdownId) {
        const oldD = customDropdowns.find(d => d.id === editingDropdownId);
        const res = await axios.put(`/api/custom-dropdowns/${editingDropdownId}`, payload);
        setPast(prev => [...prev, { type: 'EDIT_DROPDOWN', id: editingDropdownId, oldDropdown: oldD, newDropdown: payload }]);
        setFuture([]);
        setDropdownActionMsg(`✅ Updated custom dropdown "${payload.name}".`);
      } else {
        const res = await axios.post('/api/custom-dropdowns', payload);
        setPast(prev => [...prev, { type: 'CREATE_DROPDOWN', item: res.data || payload, createdId: res.data?.id }]);
        setFuture([]);
        setDropdownActionMsg(`✅ Created custom dropdown "${payload.name}".`);
      }
      setShowDropdownModal(false);
      fetchCustomDropdowns();
      setTimeout(() => setDropdownActionMsg(''), 5000);
    } catch (err) {
      console.error('Save dropdown error:', err);
      alert(err.response?.data?.error || 'Failed to save custom dropdown.');
    }
  };

  // Material Picker for Custom Dropdowns
  const [showMaterialPickerModal, setShowMaterialPickerModal] = useState(false);
  const [materialPickerSearch, setMaterialPickerSearch] = useState('');
  const [materialPickerSourceFilter, setMaterialPickerSourceFilter] = useState('ALL'); // 'ALL' | 'MASTER' | 'STRUCTURE' | 'CUSTOM'
  const [materialPickerSelectedKeys, setMaterialPickerSelectedKeys] = useState([]);
  const [materialPickerGroupingMode, setMaterialPickerGroupingMode] = useState('CATEGORY'); // 'CATEGORY' | 'DROPDOWN_NAME' | 'CUSTOM'
  const [materialPickerCustomGroup, setMaterialPickerCustomGroup] = useState('');

  const allAvailableMaterials = useMemo(() => {
    const list = [];
    const seenNames = new Set();

    // 1. Structure & Frame materials (Square pipes & profiles)
    (structureMaterials || []).forEach(s => {
      const fullName = `${s.item || 'Squire Pipe'} - ${s.unit || '14 Gauge'}${s.kg ? ` (${s.kg} KG)` : ''}`;
      list.push({
        uniqueKey: `structure-${s.id}`,
        id: s.id,
        name: fullName,
        rawItem: s.item || 'Squire Pipe',
        gauge: s.unit || '14 Gauge',
        category: s.item || 'Squire Pipe',
        unit: 'Kg',
        rate: s.rate !== undefined && s.rate !== null ? s.rate : 0,
        qty: s.kg ? parseFloat(s.kg) : 7.2,
        specs: `${s.unit || '14 Gauge'} (${s.kg ? `${s.kg} KG` : '7.2 KG'})`,
        source: 'Structure & Frame',
        sourceType: 'STRUCTURE'
      });
      seenNames.add(fullName.toLowerCase());
    });

    // 2. Master catalog materials
    (materials || []).forEach(m => {
      list.push({
        uniqueKey: `master-${m.id}`,
        id: m.id,
        name: m.name || '',
        category: m.category || 'General',
        unit: m.unit || 'nos',
        rate: m.default_rate !== undefined && m.default_rate !== null ? m.default_rate : (m.rate || 0),
        qty: 1,
        specs: m.category ? `Category: ${m.category}` : '',
        source: 'Master Catalog',
        sourceType: 'MASTER'
      });
      seenNames.add((m.name || '').toLowerCase());
    });

    // 3. Custom materials (from presets)
    (customMaterials || []).forEach(c => {
      if (!seenNames.has((c.name || '').toLowerCase())) {
        list.push({
          uniqueKey: `custom-${c.name}`,
          id: c.name,
          name: c.name || '',
          category: c.category || 'Custom Preset',
          unit: c.unit || 'nos',
          rate: c.rate !== undefined && c.rate !== null ? c.rate : 0,
          qty: 1,
          specs: c.presets ? `Used in ${c.presets.length} presets` : '',
          source: 'Custom Preset',
          sourceType: 'CUSTOM'
        });
        seenNames.add((c.name || '').toLowerCase());
      }
    });

    return list;
  }, [materials, structureMaterials, customMaterials]);

  const filteredPickerMaterials = useMemo(() => {
    return allAvailableMaterials.filter(item => {
      const matchesSource =
        materialPickerSourceFilter === 'ALL' ||
        item.sourceType === materialPickerSourceFilter;
      const q = materialPickerSearch.toLowerCase().trim();
      const matchesQuery =
        !q ||
        (item.name && item.name.toLowerCase().includes(q)) ||
        (item.category && item.category.toLowerCase().includes(q)) ||
        (item.specs && item.specs.toLowerCase().includes(q));
      return matchesSource && matchesQuery;
    });
  }, [allAvailableMaterials, materialPickerSourceFilter, materialPickerSearch]);

  const handleTogglePickerSelection = (uniqueKey) => {
    setMaterialPickerSelectedKeys(prev =>
      prev.includes(uniqueKey) ? prev.filter(k => k !== uniqueKey) : [...prev, uniqueKey]
    );
  };

  const handleSelectAllFilteredPickerMaterials = () => {
    const allFilteredKeys = filteredPickerMaterials.map(m => m.uniqueKey);
    const areAllSelected = allFilteredKeys.length > 0 && allFilteredKeys.every(k => materialPickerSelectedKeys.includes(k));
    if (areAllSelected) {
      setMaterialPickerSelectedKeys(prev => prev.filter(k => !allFilteredKeys.includes(k)));
    } else {
      setMaterialPickerSelectedKeys(prev => Array.from(new Set([...prev, ...allFilteredKeys])));
    }
  };

  const handleImportSelectedMaterials = () => {
    const selectedItems = allAvailableMaterials.filter(m => materialPickerSelectedKeys.includes(m.uniqueKey));
    if (selectedItems.length === 0) return;

    const newRows = selectedItems.map(item => {
      let groupName = 'Standard Options';
      if (materialPickerGroupingMode === 'CATEGORY') {
        groupName = item.category || 'Standard Options';
      } else if (materialPickerGroupingMode === 'DROPDOWN_NAME') {
        groupName = dropdownForm.name.trim() || 'Standard Options';
      } else if (materialPickerGroupingMode === 'CUSTOM' && materialPickerCustomGroup.trim()) {
        groupName = materialPickerCustomGroup.trim();
      }

      return {
        group: groupName,
        name: item.name,
        specs: item.specs || '',
        unit: item.unit || 'nos',
        qty: item.qty !== undefined ? item.qty : 1,
        rate: item.rate !== undefined && item.rate !== null && item.rate !== '' ? item.rate : 0
      };
    });

    setDropdownForm(prev => {
      const isOnlyOneBlank = prev.options.length === 1 && !prev.options[0].name.trim();
      return {
        ...prev,
        options: isOnlyOneBlank ? newRows : [...prev.options, ...newRows]
      };
    });

    setShowMaterialPickerModal(false);
    setMaterialPickerSelectedKeys([]);
    setMaterialPickerSearch('');
  };



  const handleDeleteDropdown = async (d) => {
    if (!window.confirm(`Are you sure you want to delete the custom dropdown "${d.name}"?`)) return;
    try {
      await axios.delete(`/api/custom-dropdowns/${d.id}`);
      setPast(prev => [...prev, { type: 'DELETE_DROPDOWN', item: d }]);
      setFuture([]);
      setDropdownActionMsg(`✅ Deleted custom dropdown "${d.name}".`);
      fetchCustomDropdowns();
      setTimeout(() => setDropdownActionMsg(''), 5000);
    } catch (err) {
      console.error('Delete dropdown error:', err);
      alert('Failed to delete dropdown.');
    }
  };

  const getDropdownThemeStyle = (badgeColor = 'indigo') => {
    switch (badgeColor) {
      case 'amber':
        return {
          pill: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
          dot: 'bg-amber-500',
          box: 'bg-amber-500/10 dark:bg-slate-950/90 border-amber-500/30',
          label: 'text-amber-600 dark:text-amber-400',
          select: 'text-amber-700 dark:text-amber-300 focus:ring-amber-500'
        };
      case 'cyan':
        return {
          pill: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30',
          dot: 'bg-cyan-500',
          box: 'bg-cyan-500/10 dark:bg-slate-950/90 border-cyan-500/30',
          label: 'text-cyan-600 dark:text-cyan-400',
          select: 'text-cyan-700 dark:text-cyan-300 focus:ring-cyan-500'
        };
      case 'emerald':
        return {
          pill: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
          dot: 'bg-emerald-500',
          box: 'bg-emerald-500/10 dark:bg-slate-950/90 border-emerald-500/30',
          label: 'text-emerald-600 dark:text-emerald-400',
          select: 'text-emerald-700 dark:text-emerald-300 focus:ring-emerald-500'
        };
      case 'purple':
        return {
          pill: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
          dot: 'bg-purple-500',
          box: 'bg-purple-500/10 dark:bg-slate-950/90 border-purple-500/30',
          label: 'text-purple-600 dark:text-purple-400',
          select: 'text-purple-700 dark:text-purple-300 focus:ring-purple-500'
        };
      case 'rose':
        return {
          pill: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
          dot: 'bg-rose-500',
          box: 'bg-rose-500/10 dark:bg-slate-950/90 border-rose-500/30',
          label: 'text-rose-600 dark:text-rose-400',
          select: 'text-rose-700 dark:text-rose-300 focus:ring-rose-500'
        };
      default:
        return {
          pill: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
          dot: 'bg-indigo-500',
          box: 'bg-indigo-500/10 dark:bg-slate-950/90 border-indigo-500/30',
          label: 'text-indigo-600 dark:text-indigo-400',
          select: 'text-indigo-700 dark:text-indigo-300 focus:ring-indigo-500'
        };
    }
  };

  const handleAddOptionRow = (groupName = '') => {
    const lastGroup = groupName || (dropdownForm.options.length > 0 ? dropdownForm.options[dropdownForm.options.length - 1].group : 'Standard Options');
    setDropdownForm(prev => ({
      ...prev,
      options: [
        ...prev.options,
        { group: lastGroup || 'Standard Options', name: '', specs: '', unit: 'nos', qty: 1, rate: '' }
      ]
    }));
  };

  const handleOptionFieldChange = (idx, field, value) => {
    setDropdownForm(prev => {
      const updated = [...prev.options];
      updated[idx] = { ...updated[idx], [field]: value };
      return { ...prev, options: updated };
    });
  };

  const handleRemoveOptionRow = (idx) => {
    setDropdownForm(prev => ({
      ...prev,
      options: prev.options.filter((_, i) => i !== idx)
    }));
  };

  const handleDuplicateOptionRow = (idx) => {
    setDropdownForm(prev => {
      const updated = [...prev.options];
      const toCopy = { ...updated[idx] };
      updated.splice(idx + 1, 0, toCopy);
      return { ...prev, options: updated };
    });
  };

  const handleSaveCustomRate = async (materialName) => {
    if (!materialName || customEditRate === '' || isNaN(parseFloat(customEditRate))) {
      alert('Please enter a valid rate.');
      return;
    }

    try {
      const rateNum = parseFloat(customEditRate);
      const currentItem = customMaterials.find(m => m.name === materialName);
      const oldRate = currentItem ? currentItem.rate : 0;

      const res = await axios.put('/api/materials/custom/rate', {
        materialName,
        newRate: rateNum
      });
      setCustomActionMsg(`✅ ${res.data.message || `Updated rate for "${materialName}" to ₹${rateNum}.`}`);
      setEditingCustomName(null);

      if (oldRate !== rateNum) {
        setPast(prev => [...prev, {
          type: 'EDIT_CUSTOM_RATE',
          materialName,
          oldRate,
          newRate: rateNum
        }]);
        setFuture([]);
      }

      fetchCustomMaterials();
      fetchRateHistory();
      setTimeout(() => setCustomActionMsg(''), 5000);
    } catch (err) {
      console.error('Update custom rate error:', err);
      alert(err.response?.data?.error || 'Failed to update rate across presets.');
    }
  };

  const handleAddToMaster = async (item) => {
    try {
      const res = await axios.post('/api/materials/custom/add-to-master', {
        name: item.name,
        unit: item.unit,
        default_rate: item.rate,
        category: 'Preset Custom'
      });
      const createdId = res.data?.id;
      setCustomActionMsg(`✅ ${res.data.message || `Added "${item.name}" to Master Materials Catalog.`}`);

      setPast(prev => [...prev, {
        type: 'ADD_CUSTOM_TO_MASTER',
        item,
        createdId
      }]);
      setFuture([]);

      fetchCustomMaterials();
      fetchMaterials();
      setTimeout(() => setCustomActionMsg(''), 5000);
    } catch (err) {
      console.error('Add custom to master error:', err);
      alert(err.response?.data?.error || 'Failed to add material to master catalog.');
    }
  };

  const handleMakePresetOnly = async (item) => {
    if (!item) return;
    if (!window.confirm(`Change "${item.name}" into 'Preset only'?\n\nThis will remove it from the Master Materials Catalog, but keep it active in all presets.`)) {
      return;
    }

    try {
      const res = await axios.post('/api/materials/custom/remove-from-master', {
        name: item.name,
        master_id: item.master_id
      });

      setCustomActionMsg(`✅ Changed "${item.name}" into Preset Only (removed from Master Catalog).`);

      setPast(prev => [...prev, {
        type: 'MAKE_PRESET_ONLY',
        item,
        masterItem: {
          id: item.master_id,
          name: item.name,
          unit: item.unit,
          default_rate: item.master_rate || item.rate,
          category: item.master_category || 'Preset Custom'
        }
      }]);
      setFuture([]);

      fetchCustomMaterials();
      fetchMaterials();
      setTimeout(() => setCustomActionMsg(''), 5000);
    } catch (err) {
      console.error('Make preset only error:', err);
      alert(err.response?.data?.error || 'Failed to change material to Preset Only.');
    }
  };

  const standardUnitOptions = useMemo(() => {
    const defaults = [
      'SQFT', 'Sq.Ft', 'nos', 'PCS', 'PC', 'Mtr', 'Meter', 'Roll', 'Sq.Mtr', 'Kg', 'pkt', 'LS', 'Ft', 'Ltr', 'Box', 'Set', 'RFT', 'Tube', 'Bottle', 'Sheet', 'Can', 'Pack', 'Job', 'Pair'
    ];
    const catalogUnits = (materials || []).map(m => m.unit).filter(Boolean);
    return Array.from(new Set([...defaults, ...catalogUnits]));
  }, [materials]);

  useEffect(() => {
    fetchMaterials();
    fetchRateHistory();
    fetchCustomMaterials();
    fetchStructureMaterials();
  }, []);

  const handleAddStructureMaterial = async (e) => {
    e.preventDefault();
    if (!newStructureForm.item.trim()) {
      alert('Item specification is required.');
      return;
    }
    try {
      const res = await axios.post('/api/materials/structure', newStructureForm);
      setPast(prev => [...prev, { type: 'ADD_STRUCTURE', item: res.data || newStructureForm }]);
      setFuture([]);
      setStructureActionMsg(`✅ Added "${newStructureForm.item}" to Structure & Frame Materials.`);
      setShowAddStructureModal(false);
      setNewStructureForm({ sl_no: '', item: '', unit: '14 Gauge', kg: '', rate: '' });
      fetchStructureMaterials();
      setTimeout(() => setStructureActionMsg(''), 5000);
    } catch (err) {
      console.error('Add structure material error:', err);
      alert(err.response?.data?.error || 'Failed to add structure material.');
    }
  };

  const handleInlineAddStructure = async (e) => {
    e.preventDefault();
    if (!inlineStructureForm.item.trim()) {
      alert('Pipe specification is required.');
      return;
    }
    try {
      const res = await axios.post('/api/materials/structure', inlineStructureForm);
      setPast(prev => [...prev, { type: 'ADD_STRUCTURE', item: res.data || inlineStructureForm }]);
      setFuture([]);
      setStructureActionMsg(`✅ Added "${inlineStructureForm.item}" to Structure & Frame Materials.`);
      setInlineStructureForm({ item: '', unit: '14 Gauge', kg: '', rate: '' });
      fetchStructureMaterials();
      setTimeout(() => setStructureActionMsg(''), 5000);
    } catch (err) {
      console.error('Add inline structure material error:', err);
      alert(err.response?.data?.error || 'Failed to add structure profile.');
    }
  };

  const handleInlineAddCustomMaterial = async (e) => {
    e.preventDefault();
    if (!inlineCustomForm.name.trim()) {
      alert('Custom material name is required.');
      return;
    }
    try {
      const res = await axios.post('/api/materials/custom', inlineCustomForm);
      setPast(prev => [...prev, { type: 'ADD_CUSTOM_MATERIAL', item: res.data || inlineCustomForm }]);
      setFuture([]);
      setCustomActionMsg(`✅ Added "${inlineCustomForm.name}" to Custom Materials.`);
      setInlineCustomForm({ name: '', unit: 'SQFT', rate: '', category: 'Custom / Preset' });
      fetchCustomMaterials();
      setTimeout(() => setCustomActionMsg(''), 5000);
    } catch (err) {
      console.error('Add custom material error:', err);
      alert(err.response?.data?.error || 'Failed to add custom material.');
    }
  };

  const handleAddCustomModal = async (e) => {
    e.preventDefault();
    if (!newCustomModalForm.name.trim()) {
      alert('Custom material name is required.');
      return;
    }
    try {
      const res = await axios.post('/api/materials/custom', newCustomModalForm);
      setPast(prev => [...prev, { type: 'ADD_CUSTOM_MATERIAL', item: res.data || newCustomModalForm }]);
      setFuture([]);
      setCustomActionMsg(`✅ Added "${newCustomModalForm.name}" to Custom Materials.`);
      setShowAddCustomModal(false);
      setNewCustomModalForm({ name: '', unit: 'SQFT', rate: '', category: 'Custom / Preset' });
      fetchCustomMaterials();
      setTimeout(() => setCustomActionMsg(''), 5000);
    } catch (err) {
      console.error('Add custom material modal error:', err);
      alert(err.response?.data?.error || 'Failed to add custom material.');
    }
  };

  const handleDeleteCustomMaterial = async (item) => {
    if (!window.confirm(`Delete custom material "${item.name}"?`)) return;
    try {
      await axios.delete('/api/materials/custom', { data: { name: item.name, id: item.id } });
      setPast(prev => [...prev, { type: 'DELETE_CUSTOM_MATERIAL', item }]);
      setFuture([]);
      setCustomActionMsg(`✅ Deleted "${item.name}".`);
      fetchCustomMaterials();
      setTimeout(() => setCustomActionMsg(''), 5000);
    } catch (err) {
      console.error('Delete custom material error:', err);
      alert(err.response?.data?.error || 'Failed to delete custom material.');
    }
  };

  const handleStartEditStructure = (item) => {
    setEditingStructureId(item.id);
    setStructureEditForm({
      sl_no: item.sl_no !== null && item.sl_no !== undefined ? item.sl_no : '',
      item: item.item || '',
      unit: item.unit || '14 Gauge',
      kg: item.kg !== null && item.kg !== undefined ? item.kg : '',
      rate: item.rate !== null && item.rate !== undefined ? item.rate : ''
    });
  };

  const handleSaveStructureEdit = async (id) => {
    try {
      const existing = structureMaterials.find(m => m.id === id);
      const res = await axios.put(`/api/materials/structure/${id}`, structureEditForm);
      setPast(prev => [...prev, { type: 'EDIT_STRUCTURE', id, oldItem: existing, newItem: res.data || structureEditForm }]);
      setFuture([]);
      setStructureActionMsg(`✅ Updated structure material.`);
      setEditingStructureId(null);
      fetchStructureMaterials();
      setTimeout(() => setStructureActionMsg(''), 5000);
    } catch (err) {
      console.error('Update structure material error:', err);
      alert('Failed to update structure material.');
    }
  };

  const handleDeleteStructureMaterial = async (item) => {
    if (!window.confirm(`Delete "${item.item}" (${item.unit})?`)) return;
    try {
      await axios.delete(`/api/materials/structure/${item.id}`);
      setPast(prev => [...prev, { type: 'DELETE_STRUCTURE', item }]);
      setFuture([]);
      setStructureActionMsg(`✅ Deleted "${item.item}".`);
      fetchStructureMaterials();
      setTimeout(() => setStructureActionMsg(''), 5000);
    } catch (err) {
      console.error('Delete structure material error:', err);
      alert('Failed to delete structure material.');
    }
  };

  const handleExportStructureCSV = () => {
    if (structureMaterials.length === 0) return;
    let csv = 'Sl. No,Item,Unit / Gauge,KG (Weight),Rate (INR)\n';
    structureMaterials.forEach(m => {
      const sl = m.sl_no || '';
      const item = `"${(m.item || '').replace(/"/g, '""')}"`;
      const unit = `"${(m.unit || '').replace(/"/g, '""')}"`;
      const kg = m.kg !== null && m.kg !== undefined ? m.kg : '';
      const rate = m.rate || 0;
      csv += `${sl},${item},${unit},${kg},${rate}\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Structure_and_Frame_Materials_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Tally Prime Live Sync Request
  const handleSyncTally = async () => {
    try {
      setTallySyncing(true);
      setTallyMessage('');
      const res = await axios.post('/api/materials/sync-tally', {
        tallyHost: '103.25.126.203',
        tallyPort: 9000
      });
      setTallyMessage(`✅ ${res.data.message}`);
      fetchMaterials();
      fetchRateHistory();
    } catch (err) {
      console.error('Tally Sync Error:', err);
      const errMsg = err.response?.data?.error || 'Could not connect to Tally Cloud Server on 103.25.126.203:9000.';
      setTallyMessage(`⚠️ ${errMsg}`);
    } finally {
      setTallySyncing(false);
    }
  };

  // Tally File Batch Rates Import (Excel, XML, or CSV rates array)
  const handleTallyFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
      try {
        const formData = new FormData();
        formData.append('tallyFile', file);
        const res = await axios.post('/api/materials/upload-tally-excel', formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        alert(`✅ ${res.data.message}`);
        setShowTallyModal(false);
        fetchMaterials();
        fetchRateHistory();
      } catch (err) {
        console.error('Tally Excel upload error:', err);
        alert(err.response?.data?.error || 'Failed to parse Tally Excel file.');
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = event.target?.result || '';
        const parsedRates = [];

        if (text.includes('<ENVELOPE>') || text.includes('<DSPDISPNAME>')) {
          const matches = [...text.matchAll(/<DSPDISPNAME>(.*?)<\/DSPDISPNAME>[\s\S]*?<DSPCLRATE>(.*?)<\/DSPCLRATE>/gi)];
          matches.forEach(m => {
            const name = m[1].trim();
            const rawRate = m[2].replace(/[^0-9.]/g, '');
            const rate = parseFloat(rawRate);
            if (name && !isNaN(rate) && rate > 0) {
              parsedRates.push({ name, rate });
            }
          });
        } else {
          const lines = text.split('\n');
          lines.forEach(line => {
            const parts = line.split(/[,;\t]/);
            if (parts.length >= 2) {
              const name = parts[0].trim().replace(/^["']|["']$/g, '');
              const rate = parseFloat(parts[1].trim().replace(/[^0-9.]/g, ''));
              if (name && !isNaN(rate) && rate > 0) {
                parsedRates.push({ name, rate });
              }
            }
          });
        }

        if (parsedRates.length === 0) {
          alert('Could not parse material rates from file. Please ensure the file contains Stock Name and Rates.');
          return;
        }

        const res = await axios.post('/api/materials/sync-tally', { rates: parsedRates });
        alert(`✅ ${res.data.message}`);
        setShowTallyModal(false);
        fetchMaterials();
        fetchRateHistory();
      } catch (err) {
        console.error('Tally import error:', err);
        alert('Failed to parse Tally rates file.');
      }
    };
    reader.readAsText(file);
  };

  const undo = async () => {
    if (past.length === 0) return;
    const action = past[past.length - 1];
    const newPast = past.slice(0, past.length - 1);

    try {
      if (action.type === 'ADD') {
        await axios.delete(`/api/materials/${action.item.id}`);
        setCustomActionMsg(`↩️ Reverted: Deleted "${action.item.name}"`);
      } else if (action.type === 'EDIT_RATE') {
        await axios.put(`/api/materials/${action.item.id}`, {
          name: action.item.name,
          unit: action.item.unit,
          category: action.item.category,
          default_rate: action.oldRate
        });
        setCustomActionMsg(`↩️ Reverted rate for "${action.item.name}" to ₹${action.oldRate}`);
      } else if (action.type === 'DELETE') {
        const res = await axios.post('/api/materials', action.item);
        if (res.data?.id) action.item.id = res.data.id;
        setCustomActionMsg(`↩️ Restored "${action.item.name}"`);
      } else if (action.type === 'ADD_STRUCTURE') {
        if (action.item.id) {
          await axios.delete(`/api/materials/structure/${action.item.id}`);
        } else {
          const sRes = await axios.get('/api/materials/structure');
          const found = (sRes.data || []).find(s => s.item === action.item.item && s.unit === action.item.unit);
          if (found) await axios.delete(`/api/materials/structure/${found.id}`);
        }
        setCustomActionMsg(`↩️ Reverted: Deleted structure profile "${action.item.item}"`);
      } else if (action.type === 'EDIT_STRUCTURE') {
        await axios.put(`/api/materials/structure/${action.id}`, action.oldItem);
        setCustomActionMsg(`↩️ Reverted changes to "${action.oldItem.item}"`);
      } else if (action.type === 'DELETE_STRUCTURE') {
        const res = await axios.post('/api/materials/structure', action.item);
        if (res.data?.id) action.item.id = res.data.id;
        setCustomActionMsg(`↩️ Restored structure profile "${action.item.item}"`);
      } else if (action.type === 'ADD_CUSTOM_MATERIAL') {
        await axios.delete('/api/materials/custom', { data: { name: action.item.name, id: action.item.id } });
        setCustomActionMsg(`↩️ Reverted: Deleted custom material "${action.item.name}"`);
      } else if (action.type === 'DELETE_CUSTOM_MATERIAL') {
        const res = await axios.post('/api/materials/custom', action.item);
        if (res.data?.id) action.item.id = res.data.id;
        setCustomActionMsg(`↩️ Restored custom material "${action.item.name}"`);
      } else if (action.type === 'EDIT_CUSTOM_RATE') {
        await axios.put('/api/materials/custom/rate', {
          materialName: action.materialName,
          newRate: action.oldRate
        });
        setCustomActionMsg(`↩️ Reverted rate for "${action.materialName}" back to ₹${action.oldRate}`);
      } else if (action.type === 'ADD_CUSTOM_TO_MASTER') {
        if (action.createdId) {
          await axios.delete(`/api/materials/${action.createdId}`);
        } else {
          const mRes = await axios.get('/api/materials?master_only=true');
          const found = (mRes.data || []).find(m => m.name.toLowerCase() === action.item.name.toLowerCase());
          if (found) await axios.delete(`/api/materials/${found.id}`);
        }
        setCustomActionMsg(`↩️ Removed "${action.item.name}" from Master Catalog`);
      } else if (action.type === 'MAKE_PRESET_ONLY') {
        await axios.post('/api/materials/custom/add-to-master', {
          name: action.masterItem.name,
          unit: action.masterItem.unit,
          default_rate: action.masterItem.default_rate,
          category: action.masterItem.category
        });
        setCustomActionMsg(`↩️ Restored "${action.item.name}" to Master Catalog`);
      } else if (action.type === 'CREATE_DROPDOWN' || action.type === 'DUPLICATE_DROPDOWN') {
        if (action.createdId) {
          await axios.delete(`/api/custom-dropdowns/${action.createdId}`);
        } else {
          const dRes = await axios.get('/api/custom-dropdowns');
          const found = (dRes.data || []).find(d => d.name === action.item.name);
          if (found) await axios.delete(`/api/custom-dropdowns/${found.id}`);
        }
        setCustomActionMsg(`↩️ Reverted: Deleted dropdown "${action.item.name}"`);
      } else if (action.type === 'EDIT_DROPDOWN') {
        await axios.put(`/api/custom-dropdowns/${action.id}`, action.oldDropdown);
        setCustomActionMsg(`↩️ Reverted changes to dropdown "${action.oldDropdown.name}"`);
      } else if (action.type === 'DELETE_DROPDOWN') {
        const res = await axios.post('/api/custom-dropdowns', action.item);
        if (res.data?.id) action.item.id = res.data.id;
        setCustomActionMsg(`↩️ Restored dropdown "${action.item.name}"`);
      }

      setPast(newPast);
      setFuture(prev => [action, ...prev]);
      fetchMaterials();
      fetchRateHistory();
      fetchCustomMaterials();
      fetchStructureMaterials();
      fetchCustomDropdowns();
      setTimeout(() => setCustomActionMsg(''), 5000);
    } catch (err) {
      console.error('Undo error:', err);
    }
  };

  const redo = async () => {
    if (future.length === 0) return;
    const action = future[0];
    const newFuture = future.slice(1);

    try {
      if (action.type === 'ADD') {
        const res = await axios.post('/api/materials', action.item);
        if (res.data?.id) action.item.id = res.data.id;
        setCustomActionMsg(`↪️ Redone: Re-added "${action.item.name}"`);
      } else if (action.type === 'EDIT_RATE') {
        await axios.put(`/api/materials/${action.item.id}`, {
          name: action.item.name,
          unit: action.item.unit,
          category: action.item.category,
          default_rate: action.newRate
        });
        setCustomActionMsg(`↪️ Redone: Set rate for "${action.item.name}" to ₹${action.newRate}`);
      } else if (action.type === 'DELETE') {
        await axios.delete(`/api/materials/${action.item.id}`);
        setCustomActionMsg(`↪️ Redone: Deleted "${action.item.name}"`);
      } else if (action.type === 'ADD_STRUCTURE') {
        const res = await axios.post('/api/materials/structure', action.item);
        if (res.data?.id) action.item.id = res.data.id;
        setCustomActionMsg(`↪️ Redone: Re-added structure profile "${action.item.item}"`);
      } else if (action.type === 'EDIT_STRUCTURE') {
        await axios.put(`/api/materials/structure/${action.id}`, action.newItem);
        setCustomActionMsg(`↪️ Redone: Updated structure profile "${action.newItem.item}"`);
      } else if (action.type === 'DELETE_STRUCTURE') {
        await axios.delete(`/api/materials/structure/${action.item.id}`);
        setCustomActionMsg(`↪️ Redone: Deleted structure profile "${action.item.item}"`);
      } else if (action.type === 'ADD_CUSTOM_MATERIAL') {
        const res = await axios.post('/api/materials/custom', action.item);
        if (res.data?.id) action.item.id = res.data.id;
        setCustomActionMsg(`↪️ Redone: Re-added custom material "${action.item.name}"`);
      } else if (action.type === 'DELETE_CUSTOM_MATERIAL') {
        await axios.delete('/api/materials/custom', { data: { name: action.item.name, id: action.item.id } });
        setCustomActionMsg(`↪️ Redone: Deleted custom material "${action.item.name}"`);
      } else if (action.type === 'EDIT_CUSTOM_RATE') {
        await axios.put('/api/materials/custom/rate', {
          materialName: action.materialName,
          newRate: action.newRate
        });
        setCustomActionMsg(`↪️ Redone: Rate for "${action.materialName}" to ₹${action.newRate}`);
      } else if (action.type === 'ADD_CUSTOM_TO_MASTER') {
        const res = await axios.post('/api/materials/custom/add-to-master', {
          name: action.item.name,
          unit: action.item.unit,
          default_rate: action.item.rate,
          category: 'Preset Custom'
        });
        action.createdId = res.data?.id;
        setCustomActionMsg(`↪️ Redone: Added "${action.item.name}" to Master Catalog`);
      } else if (action.type === 'MAKE_PRESET_ONLY') {
        await axios.post('/api/materials/custom/remove-from-master', {
          name: action.item.name,
          master_id: action.masterItem.id
        });
        setCustomActionMsg(`↪️ Redone: Changed "${action.item.name}" into Preset Only`);
      } else if (action.type === 'CREATE_DROPDOWN' || action.type === 'DUPLICATE_DROPDOWN') {
        const res = await axios.post('/api/custom-dropdowns', action.item);
        if (res.data?.id) action.createdId = res.data.id;
        setCustomActionMsg(`↪️ Redone: Re-created dropdown "${action.item.name}"`);
      } else if (action.type === 'EDIT_DROPDOWN') {
        await axios.put(`/api/custom-dropdowns/${action.id}`, action.newDropdown);
        setCustomActionMsg(`↪️ Redone: Updated dropdown "${action.newDropdown.name}"`);
      } else if (action.type === 'DELETE_DROPDOWN') {
        await axios.delete(`/api/custom-dropdowns/${action.item.id}`);
        setCustomActionMsg(`↪️ Redone: Deleted dropdown "${action.item.name}"`);
      }

      setFuture(newFuture);
      setPast(prev => [...prev, action]);
      fetchMaterials();
      fetchRateHistory();
      fetchCustomMaterials();
      fetchStructureMaterials();
      fetchCustomDropdowns();
      setTimeout(() => setCustomActionMsg(''), 5000);
    } catch (err) {
      console.error('Redo error:', err);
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

  const handleAddMaterial = async (e) => {
    e.preventDefault();
    if (!newName.trim() || !newRate) {
      setError('Material Name and Default Rate are required.');
      return;
    }

    try {
      setError('');
      const res = await axios.post('/api/materials', {
        name: newName.trim(),
        unit: newUnit,
        default_rate: parseFloat(newRate),
        category: newCategory
      });

      setPast(prev => [...prev, { type: 'ADD', item: res.data }]);
      setFuture([]);
      setNewName('');
      setNewRate('');
      fetchMaterials();
      fetchRateHistory();
    } catch (err) {
      console.error('Add material error:', err);
      setError(err.response?.data?.error || 'Failed to add material.');
    }
  };

  const handleSaveRate = async (item) => {
    const oldRate = item.default_rate;
    const newRateVal = parseFloat(editRate);

    try {
      await axios.put(`/api/materials/${item.id}`, {
        name: item.name,
        unit: item.unit,
        category: item.category,
        default_rate: newRateVal
      });

      setPast(prev => [...prev, { type: 'EDIT_RATE', item, oldRate, newRate: newRateVal }]);
      setFuture([]);
      setEditingId(null);
      fetchMaterials();
      fetchRateHistory();
    } catch (err) {
      console.error('Update rate error:', err);
      alert('Failed to update rate.');
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Delete material "${item.name}"?`)) return;

    try {
      await axios.delete(`/api/materials/${item.id}`);
      setPast(prev => [...prev, { type: 'DELETE', item }]);
      setFuture([]);
      fetchMaterials();
      fetchRateHistory();
    } catch (err) {
      console.error('Delete material error:', err);
      alert('Failed to delete material.');
    }
  };

  const categories = ['ALL', ...Array.from(new Set(materials.map(m => m.category || 'General')))];

  const filteredMaterials = materials.filter(m => {
    const matchesCat = selectedCategory === 'ALL' || m.category === selectedCategory;
    if (!matchesCat) return false;

    if (!searchQuery || !searchQuery.trim()) return true;

    const name = (m.name || '').toLowerCase();
    const cat = (m.category || '').toLowerCase();
    const unit = (m.unit || '').toLowerCase();
    const combined = `${name} ${cat} ${unit}`;
    const cleanCombined = combined.replace(/[^a-z0-9]/g, '');

    const queryTokens = searchQuery.toLowerCase().trim().split(/\s+/).filter(Boolean);
    return queryTokens.every(token => {
      const cleanToken = token.replace(/[^a-z0-9]/g, '');
      return combined.includes(token) || (cleanToken && cleanCombined.includes(cleanToken));
    });
  });

  const filteredHistory = rateHistory.filter(h => {
    const matchesItem = selectedHistoryItem === 'ALL' || h.material_name === selectedHistoryItem;
    if (!matchesItem) return false;

    if (!searchQuery || !searchQuery.trim()) return true;

    const name = (h.material_name || '').toLowerCase();
    const queryTokens = searchQuery.toLowerCase().trim().split(/\s+/).filter(Boolean);
    return queryTokens.every(token => name.includes(token));
  });

  const filteredCustomMaterials = useMemo(() => {
    return customMaterials.filter(item => {
      if (customSelectedUnit !== 'ALL' && item.unit !== customSelectedUnit) return false;
      if (customFilterMaster === 'IN_MASTER' && !item.is_in_master) return false;
      if (customFilterMaster === 'NOT_IN_MASTER' && item.is_in_master) return false;

      if (!customSearchQuery || !customSearchQuery.trim()) return true;

      const q = customSearchQuery.toLowerCase().trim();
      const nameMatch = (item.name || '').toLowerCase().includes(q);
      const unitMatch = (item.unit || '').toLowerCase().includes(q);
      const presetMatch = (item.presets || []).some(p => (p.title || '').toLowerCase().includes(q) || String(p.id).includes(q));

      return nameMatch || unitMatch || presetMatch;
    });
  }, [customMaterials, customSelectedUnit, customFilterMaster, customSearchQuery]);

  const filteredStructureMaterials = useMemo(() => {
    return structureMaterials.filter(item => {
      if (structureGaugeFilter !== 'ALL') {
        const itemGauge = (item.unit || '').toLowerCase();
        const targetGauge = structureGaugeFilter.toLowerCase();
        if (!itemGauge.includes(targetGauge) && itemGauge !== targetGauge) {
          return false;
        }
      }

      if (!structureSearchQuery || !structureSearchQuery.trim()) return true;

      const q = structureSearchQuery.toLowerCase().trim();
      const nameMatch = (item.item || '').toLowerCase().includes(q);
      const unitMatch = (item.unit || '').toLowerCase().includes(q);
      const kgMatch = String(item.kg !== null && item.kg !== undefined ? item.kg : '').includes(q);
      const slMatch = String(item.sl_no !== null && item.sl_no !== undefined ? item.sl_no : '').includes(q);

      return nameMatch || unitMatch || kgMatch || slMatch;
    });
  }, [structureMaterials, structureGaugeFilter, structureSearchQuery]);

  // Structure Material KPIs
  const totalStructureItems = structureMaterials.length;
  const gauge14Count = structureMaterials.filter(m => (m.unit || '').includes('14')).length;
  const gauge16Count = structureMaterials.filter(m => (m.unit || '').includes('16')).length;
  const gauge18Count = structureMaterials.filter(m => (m.unit || '').includes('18')).length;

  // KPI Statistics for History Tab
  const totalRevisions = rateHistory.length;
  const priceIncreases = rateHistory.filter(h => h.rate_diff > 0).length;
  const priceDecreases = rateHistory.filter(h => h.rate_diff < 0).length;
  const avgChangePct = totalRevisions > 0
    ? (rateHistory.reduce((acc, h) => acc + h.change_percent, 0) / totalRevisions).toFixed(1)
    : 0;

  // Render SVG Trend Graph for selected history item
  const renderTrendGraph = () => {
    const chartData = (selectedHistoryItem === 'ALL' ? rateHistory.slice(0, 15) : rateHistory.filter(h => h.material_name === selectedHistoryItem)).reverse();
    if (chartData.length === 0) return null;

    const rates = chartData.map(d => d.new_rate);
    const minRate = Math.min(...rates, 0);
    const maxRate = Math.max(...rates, 100) * 1.1;

    const width = 600;
    const height = 140;
    const points = chartData.map((d, i) => {
      const x = (i / Math.max(chartData.length - 1, 1)) * (width - 40) + 20;
      const y = height - ((d.new_rate - minRate) / (maxRate - minRate || 1)) * (height - 30) - 15;
      return `${x},${y}`;
    }).join(' ');

    return (
      <div className="p-5 rounded-2xl bg-slate-900 text-white border border-slate-800 space-y-3 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-teal-400" />
            <h3 className="text-sm font-extrabold">
              Price Revision Trend Graph ({selectedHistoryItem === 'ALL' ? 'Recent Market Revisions' : selectedHistoryItem})
            </h3>
          </div>
          <span className="text-xs font-mono text-teal-400 bg-teal-500/10 px-2.5 py-1 rounded-lg border border-teal-500/20">
            {chartData.length} Revisions Logged
          </span>
        </div>

        <div className="relative h-36 w-full pt-2">
          <svg className="w-full h-full overflow-visible" viewBox={`0 0 ${width} ${height}`}>
            {/* Grid lines */}
            <line x1="0" y1="20" x2={width} y2="20" stroke="#334155" strokeDasharray="4" strokeWidth="1" />
            <line x1="0" y1="70" x2={width} y2="70" stroke="#334155" strokeDasharray="4" strokeWidth="1" />
            <line x1="0" y1="120" x2={width} y2="120" stroke="#334155" strokeDasharray="4" strokeWidth="1" />

            {/* Polyline */}
            <polyline
              fill="none"
              stroke="#0d9488"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={points}
            />

            {/* Data Circles */}
            {chartData.map((d, i) => {
              const x = (i / Math.max(chartData.length - 1, 1)) * (width - 40) + 20;
              const y = height - ((d.new_rate - minRate) / (maxRate - minRate || 1)) * (height - 30) - 15;
              const isUp = d.rate_diff >= 0;
              return (
                <g key={i}>
                  <circle cx={x} cy={y} r="5" fill={isUp ? "#10b981" : "#ef4444"} stroke="#0f172a" strokeWidth="2" />
                  <text x={x} y={y - 9} textAnchor="middle" fill="#94a3b8" fontSize="10" className="font-mono font-bold">
                    ₹{d.new_rate}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 animate-fadeIn w-full pt-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/dashboard')}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Database className="w-6 h-6 text-teal-600 dark:text-teal-400" />
              Materials Master Catalog & Price Trends
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Manage standardized material items, unit specifications, and automated Tally price change analytics.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Undo / Redo Toolbar */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={undo}
              disabled={past.length === 0}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition disabled:opacity-35 disabled:cursor-not-allowed bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:text-teal-600 dark:hover:text-teal-400 shadow-xs cursor-pointer active:scale-95"
              title="Undo last materials action (Ctrl+Z)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Undo</span>
              {past.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-teal-500/20 text-teal-700 dark:text-teal-300 font-mono font-black">
                  {past.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={future.length === 0}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition disabled:opacity-35 disabled:cursor-not-allowed bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:text-teal-600 dark:hover:text-teal-400 shadow-xs cursor-pointer active:scale-95"
              title="Redo action (Ctrl+Y)"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Redo</span>
              {future.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-teal-500/20 text-teal-700 dark:text-teal-300 font-mono font-black">
                  {future.length}
                </span>
              )}
            </button>
          </div>

          <button
            onClick={handleSyncTally}
            disabled={tallySyncing}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white text-xs font-bold shadow-md shadow-teal-600/20 transition disabled:opacity-50"
            title="Automatically Sync Purchase Rates from Tally Cloud (103.25.126.203:9000)"
          >
            <Zap className="w-4 h-4 text-amber-300 animate-pulse" />
            <span>{tallySyncing ? 'Syncing Tally...' : 'Sync Rates from Tally'}</span>
          </button>

          <label className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold shadow-md shadow-teal-600/20 cursor-pointer transition hover:scale-[1.02] active:scale-95">
            <Upload className="w-4 h-4 text-white" />
            <span>Upload Tally Excel File</span>
            <input
              type="file"
              accept=".xlsx,.xls,.xml,.csv,.txt"
              onChange={handleTallyFileUpload}
              className="hidden"
            />
          </label>

          <button
            onClick={() => { fetchMaterials(); fetchRateHistory(); }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Refresh List</span>
          </button>
        </div>
      </div>

      {tallyMessage && (
        <div className="p-3.5 rounded-2xl bg-teal-500/10 border border-teal-500/20 text-teal-800 dark:text-teal-200 text-xs font-bold flex items-center justify-between shadow-sm">
          <span>{tallyMessage}</span>
          <button onClick={() => setTallyMessage('')} className="text-slate-400 hover:text-slate-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Page Navigation Tabs */}
      <div className="flex items-center gap-2 p-1.5 bg-slate-200 dark:bg-slate-900 rounded-2xl border border-slate-300 dark:border-slate-800 w-fit flex-wrap">
        <button
          onClick={() => handleTabChange('catalog')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-2 cursor-pointer ${
            activeTab === 'catalog'
              ? 'bg-teal-600 text-white shadow-md shadow-teal-600/30'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Database className="w-4 h-4" />
          <span>Master Materials Catalog ({materials.length})</span>
        </button>

        <button
          onClick={() => handleTabChange('structure')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-2 cursor-pointer ${
            activeTab === 'structure'
              ? 'bg-teal-600 text-white shadow-md shadow-teal-600/30'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Grid className="w-4 h-4" />
          <span>Structure & Frame Materials</span>
          <span className={`px-2 py-0.5 rounded-full font-black text-[10px] ${
            activeTab === 'structure' ? 'bg-amber-400 text-slate-950' : 'bg-slate-300 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
          }`}>
            {structureMaterials.length}
          </span>
        </button>

        <button
          onClick={() => handleTabChange('custom')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-2 cursor-pointer ${
            activeTab === 'custom'
              ? 'bg-teal-600 text-white shadow-md shadow-teal-600/30'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Custom Materials</span>
          <span className={`px-2 py-0.5 rounded-full font-black text-[10px] ${
            activeTab === 'custom' ? 'bg-amber-400 text-slate-950' : 'bg-slate-300 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
          }`}>
            {customMaterials.length}
          </span>
        </button>

        <button
          onClick={() => handleTabChange('dropdowns')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-2 cursor-pointer ${
            activeTab === 'dropdowns'
              ? 'bg-teal-600 text-white shadow-md shadow-teal-600/30'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Sliders className="w-4 h-4" />
          <span>Custom Dropdowns & Variants</span>
          <span className={`px-2 py-0.5 rounded-full font-black text-[10px] ${
            activeTab === 'dropdowns' ? 'bg-amber-400 text-slate-950' : 'bg-slate-300 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
          }`}>
            {customDropdowns.length}
          </span>
        </button>

        <button
          onClick={() => handleTabChange('history')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-2 cursor-pointer ${
            activeTab === 'history'
              ? 'bg-teal-600 text-white shadow-md shadow-teal-600/30'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <History className="w-4 h-4" />
          <span>Price Revision History & Trends</span>
          {rateHistory.length > 0 && (
            <span className={`px-2 py-0.5 rounded-full font-black text-[10px] ${
              activeTab === 'history' ? 'bg-amber-400 text-slate-950' : 'bg-slate-300 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}>
              {rateHistory.length}
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: MASTER MATERIALS CATALOG */}
      {activeTab === 'catalog' && (
        <div className="space-y-6">
          {/* Add New Material Form */}
          <div className="bg-white dark:bg-slate-800/90 p-6 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-md space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              Add New Master Material Item
            </h2>

            {error && <p className="text-xs text-rose-500 font-semibold">{error}</p>}

            <form onSubmit={handleAddMaterial} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
              <div className="md:col-span-2">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Material Title / Specification Name"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold focus:border-teal-500 outline-none"
                />
              </div>

              <div>
                <select
                  value={newUnit}
                  onChange={(e) => setNewUnit(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold focus:border-teal-500 outline-none text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  {standardUnitOptions.map(u => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <input
                  type="number"
                  step="0.01"
                  value={newRate}
                  onChange={(e) => setNewRate(e.target.value)}
                  placeholder="Default Rate (₹)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono font-bold text-amber-600 focus:border-teal-500 outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs shadow-md shadow-teal-600/20 transition flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Add Item</span>
              </button>
            </form>
          </div>

          {/* Filter & Search Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search material catalog..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs outline-none focus:border-teal-500"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto pb-2 sm:pb-0">
              {categories.map(cat => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                    selectedCategory === cat
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Material Master Table */}
          <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-md overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-700/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="p-3.5">SL</th>
                    <th className="p-3.5">Material Name / Specification</th>
                    <th className="p-3.5 text-center">Unit</th>
                    <th className="p-3.5 text-right">Default Rate (₹)</th>
                    <th className="p-3.5 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700/60 text-xs">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-slate-400">Loading catalog materials...</td>
                    </tr>
                  ) : filteredMaterials.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-slate-400">No matching materials found.</td>
                    </tr>
                  ) : (
                    filteredMaterials.map((item, idx) => (
                      <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition">
                        <td className="p-3.5 font-mono text-slate-400">{idx + 1}</td>
                        <td className="p-3.5 font-bold text-slate-900 dark:text-white">{item.name}</td>
                        <td className="p-3.5 text-center">
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-[11px]">
                            {item.unit}
                          </span>
                        </td>
                        <td className="p-3.5 text-right">
                          {editingId === item.id ? (
                            <div className="flex items-center justify-end gap-1">
                              <input
                                type="number"
                                step="0.01"
                                value={editRate}
                                onChange={(e) => setEditRate(e.target.value)}
                                className="w-24 px-2 py-1 rounded bg-amber-50 dark:bg-slate-900 border border-amber-400 font-mono font-bold text-right text-xs outline-none"
                              />
                              <button
                                onClick={() => handleSaveRate(item)}
                                className="p-1 rounded text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                            </div>
                          ) : (
                            <span className="font-mono font-extrabold text-amber-600 dark:text-amber-400 text-sm">
                              ₹{item.default_rate.toLocaleString()}
                            </span>
                          )}
                        </td>
                        <td className="p-3.5 text-center">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              onClick={() => { setEditingId(item.id); setEditRate(item.default_rate); }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 transition"
                              title="Edit Rate"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDelete(item)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 transition"
                              title="Delete Material"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: STRUCTURE & FRAME MATERIALS (Square Pipes & Frame Profiles) */}
      {activeTab === 'structure' && (
        <div className="space-y-6 animate-fadeIn">
          {/* Informational Banner */}
          <div className="bg-gradient-to-r from-teal-500/10 via-indigo-500/10 to-blue-500/10 dark:from-teal-500/20 dark:via-indigo-500/20 dark:to-blue-500/20 p-5 rounded-3xl border border-teal-500/20 dark:border-teal-500/30 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-sm">
            <div className="flex items-center gap-3.5">
              <div className="p-3 bg-teal-500/20 rounded-2xl text-teal-600 dark:text-teal-400">
                <Grid className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <span>Structure & Frame Materials</span>
                  <span className="px-2.5 py-0.5 text-[10px] font-extrabold uppercase rounded-full bg-teal-500/20 text-teal-700 dark:text-teal-300 border border-teal-500/30">
                    MS Square Pipes & Profiles
                  </span>
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  Complete specifications of MS Square Pipes, Gauge thicknesses (14G, 16G, 18G), and unit weights (KG) for structure fabrication & truss framework.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap shrink-0">
              <button
                onClick={() => setShowAddStructureModal(true)}
                className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold shadow-md shadow-teal-600/20 flex items-center gap-1.5 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Profile</span>
              </button>

              <button
                onClick={handleExportStructureCSV}
                className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                title="Export Structure Materials to CSV/Excel"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Export CSV</span>
              </button>

              <button
                onClick={fetchStructureMaterials}
                disabled={structureLoading}
                className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-1.5 shadow-sm transition cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${structureLoading ? 'animate-spin' : ''}`} />
                <span>{structureLoading ? 'Refreshing...' : 'Refresh'}</span>
              </button>
            </div>
          </div>

          {/* Feedback Message */}
          {structureActionMsg && (
            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center justify-between shadow-sm">
              <span>{structureActionMsg}</span>
              <button onClick={() => setStructureActionMsg('')} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Quick-Add Structure & Frame Profile Inline Form */}
          <div className="bg-white dark:bg-slate-800/90 p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-md space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <Plus className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>Add Structure & Frame Profile / MS Pipe</span>
            </h3>

            <form onSubmit={handleInlineAddStructure} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 gap-3">
              <div className="md:col-span-2">
                <input
                  type="text"
                  required
                  value={inlineStructureForm.item}
                  onChange={(e) => setInlineStructureForm({ ...inlineStructureForm, item: e.target.value })}
                  placeholder='Pipe Specification (e.g. Squire Pipe 2" x 2")'
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold focus:border-teal-500 outline-none"
                />
              </div>

              <div>
                <select
                  value={inlineStructureForm.unit}
                  onChange={(e) => setInlineStructureForm({ ...inlineStructureForm, unit: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold focus:border-teal-500 outline-none text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  <option value="14 Gauge">14 Gauge</option>
                  <option value="16 Gauge">16 Gauge</option>
                  <option value="18 Gauge">18 Gauge</option>
                  <option value="12 Gauge">12 Gauge</option>
                  <option value="20 Gauge">20 Gauge</option>
                  <option value="PCS">PCS</option>
                  <option value="Kg">Kg</option>
                  <option value="RFT">RFT</option>
                </select>
              </div>

              <div>
                <input
                  type="number"
                  step="0.1"
                  value={inlineStructureForm.kg}
                  onChange={(e) => setInlineStructureForm({ ...inlineStructureForm, kg: e.target.value })}
                  placeholder="KG (Weight, e.g. 14.5)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono font-semibold text-emerald-600 focus:border-teal-500 outline-none"
                />
              </div>

              <div>
                <input
                  type="number"
                  step="0.01"
                  value={inlineStructureForm.rate}
                  onChange={(e) => setInlineStructureForm({ ...inlineStructureForm, rate: e.target.value })}
                  placeholder="Rate (₹, e.g. 85)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono font-bold text-amber-600 focus:border-teal-500 outline-none"
                />
              </div>

              <div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs shadow-md shadow-teal-600/20 transition flex items-center justify-center gap-1.5 cursor-pointer hover:scale-[1.02] active:scale-95"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Profile</span>
                </button>
              </div>
            </form>
          </div>

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
                <Box className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xl font-black font-mono text-slate-900 dark:text-white">
                  {totalStructureItems}
                </div>
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Total Pipe Profiles
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                <Grid className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xl font-black font-mono text-indigo-600 dark:text-indigo-400">
                  {gauge14Count}
                </div>
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  14 Gauge (Heavy)
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                <Grid className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xl font-black font-mono text-blue-600 dark:text-blue-400">
                  {gauge16Count}
                </div>
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  16 Gauge (Standard)
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <Grid className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xl font-black font-mono text-emerald-600 dark:text-emerald-400">
                  {gauge18Count}
                </div>
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  18 Gauge (Light)
                </div>
              </div>
            </div>
          </div>

          {/* Search and Gauge Filters */}
          <div className="bg-white dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-96">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                value={structureSearchQuery}
                onChange={(e) => setStructureSearchQuery(e.target.value)}
                placeholder="Search pipe size, e.g. 1/2, 2x1, 14 Gauge, 8.4 kg..."
                className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold focus:border-teal-500 outline-none"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
              {[
                { label: `All (${totalStructureItems})`, value: 'ALL' },
                { label: `14 Gauge (${gauge14Count})`, value: '14 Gauge' },
                { label: `16 Gauge (${gauge16Count})`, value: '16 Gauge' },
                { label: `18 Gauge (${gauge18Count})`, value: '18 Gauge' }
              ].map(g => (
                <button
                  key={g.value}
                  onClick={() => setStructureGaugeFilter(g.value)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                    structureGaugeFilter === g.value
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow'
                      : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          {/* Structure Materials Data Table (Exact Excel Format) */}
          <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-md overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-700/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="p-3.5 w-16 text-center">SI. No</th>
                    <th className="p-3.5">Item (Pipe Specification)</th>
                    <th className="p-3.5 w-36 text-center">Unit / Gauge</th>
                    <th className="p-3.5 w-32 text-right">KG (Weight)</th>
                    <th className="p-3.5 w-32 text-right">Rate (₹)</th>
                    <th className="p-3.5 w-28 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700/60 text-xs">
                  {filteredStructureMaterials.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-400">
                        {structureLoading ? 'Loading structure materials...' : 'No structure materials found.'}
                      </td>
                    </tr>
                  ) : (
                    filteredStructureMaterials.map((item, idx) => {
                      const isEditing = editingStructureId === item.id;
                      const gaugeStr = (item.unit || '').toLowerCase();
                      const is14G = gaugeStr.includes('14');
                      const is16G = gaugeStr.includes('16');
                      const is18G = gaugeStr.includes('18');

                      const gaugeBadgeStyle = is14G
                        ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                        : is16G
                        ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                        : is18G
                        ? 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800'
                        : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';

                      if (isEditing) {
                        return (
                          <tr key={item.id} className="bg-amber-500/5 dark:bg-amber-500/10">
                            <td className="p-2 text-center">
                              <input
                                type="number"
                                value={structureEditForm.sl_no}
                                onChange={(e) => setStructureEditForm({ ...structureEditForm, sl_no: e.target.value })}
                                className="w-12 px-1.5 py-1 text-center font-mono rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 outline-none"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="text"
                                value={structureEditForm.item}
                                onChange={(e) => setStructureEditForm({ ...structureEditForm, item: e.target.value })}
                                className="w-full px-2 py-1 font-bold rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 outline-none"
                              />
                            </td>
                            <td className="p-2 text-center">
                              <select
                                value={structureEditForm.unit}
                                onChange={(e) => setStructureEditForm({ ...structureEditForm, unit: e.target.value })}
                                className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 outline-none font-bold"
                              >
                                <option value="14 Gauge">14 Gauge</option>
                                <option value="16 Gauge">16 Gauge</option>
                                <option value="18 Gauge">18 Gauge</option>
                                <option value="12 Gauge">12 Gauge</option>
                                <option value="20 Gauge">20 Gauge</option>
                                <option value="PCS">PCS</option>
                                <option value="Kg">Kg</option>
                              </select>
                            </td>
                            <td className="p-2 text-right">
                              <input
                                type="number"
                                step="0.1"
                                value={structureEditForm.kg}
                                onChange={(e) => setStructureEditForm({ ...structureEditForm, kg: e.target.value })}
                                placeholder="KG"
                                className="w-20 px-2 py-1 text-right font-mono font-bold rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 outline-none"
                              />
                            </td>
                            <td className="p-2 text-right">
                              <input
                                type="number"
                                step="0.01"
                                value={structureEditForm.rate}
                                onChange={(e) => setStructureEditForm({ ...structureEditForm, rate: e.target.value })}
                                placeholder="Rate"
                                className="w-20 px-2 py-1 text-right font-mono font-bold rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 outline-none text-amber-600"
                              />
                            </td>
                            <td className="p-2 text-center">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  onClick={() => handleSaveStructureEdit(item.id)}
                                  className="p-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition"
                                  title="Save Changes"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => setEditingStructureId(null)}
                                  className="p-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-300 transition"
                                  title="Cancel"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      }

                      return (
                        <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition">
                          <td className="p-3.5 text-center font-mono text-[11px] text-slate-400">
                            {item.sl_no || idx + 1}
                          </td>
                          <td className="p-3.5">
                            <div className="font-bold text-slate-900 dark:text-white text-sm">
                              {item.item}
                            </div>
                          </td>
                          <td className="p-3.5 text-center">
                            <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold font-mono border ${gaugeBadgeStyle}`}>
                              {item.unit}
                            </span>
                          </td>
                          <td className="p-3.5 text-right font-mono font-bold">
                            {item.kg !== null && item.kg !== undefined && item.kg !== '' ? (
                              <span className="text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20">
                                {item.kg} KG
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="p-3.5 text-right font-mono font-bold text-amber-600 dark:text-amber-400">
                            {item.rate && item.rate > 0 ? `₹${parseFloat(item.rate).toLocaleString()}` : '-'}
                          </td>
                          <td className="p-3.5 text-center">
                            <div className="flex items-center justify-center gap-2">
                              <button
                                onClick={() => handleStartEditStructure(item)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 transition"
                                title="Edit Profile"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDeleteStructureMaterial(item)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 transition"
                                title="Delete Profile"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CUSTOM MATERIALS FROM PRESETS */}
      {activeTab === 'custom' && (
        <div className="space-y-6 animate-fadeIn">
          {/* Informational Banner */}
          <div className="bg-gradient-to-r from-amber-500/10 via-teal-500/10 to-blue-500/10 dark:from-amber-500/20 dark:via-teal-500/20 dark:to-blue-500/20 p-5 rounded-3xl border border-amber-500/20 dark:border-amber-500/30 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-sm">
            <div className="flex items-center gap-3.5">
              <div className="p-3 bg-amber-500/20 rounded-2xl text-amber-600 dark:text-amber-400">
                <Layers className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <span>Custom Materials from Presets Master</span>
                  <span className="px-2.5 py-0.5 text-[10px] font-extrabold uppercase rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                    Live Auto-Aggregated
                  </span>
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  All custom material specifications and unit rates configured across preset templates. Creating or modifying presets automatically updates this section in real-time.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap shrink-0">
              <button
                type="button"
                onClick={() => setShowAddCustomModal(true)}
                className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-md shadow-amber-500/20 flex items-center gap-1.5 transition cursor-pointer hover:scale-[1.02] active:scale-95"
              >
                <Plus className="w-4 h-4" />
                <span>Add Custom Material</span>
              </button>

              <button
                onClick={fetchCustomMaterials}
                disabled={customLoading}
                className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-1.5 shadow-sm transition shrink-0 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${customLoading ? 'animate-spin' : ''}`} />
                <span>{customLoading ? 'Syncing...' : 'Sync Presets'}</span>
              </button>
            </div>
          </div>

          {/* Feedback Message */}
          {customActionMsg && (
            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center justify-between shadow-sm">
              <span>{customActionMsg}</span>
              <button onClick={() => setCustomActionMsg('')} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Quick-Add Custom Material Inline Form */}
          <div className="bg-white dark:bg-slate-800/90 p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-md space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <Plus className="w-4 h-4 text-amber-500" />
              <span>Add New Custom / Preset Material</span>
            </h3>

            <form onSubmit={handleInlineAddCustomMaterial} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
              <div className="md:col-span-2">
                <input
                  type="text"
                  required
                  value={inlineCustomForm.name}
                  onChange={(e) => setInlineCustomForm({ ...inlineCustomForm, name: e.target.value })}
                  placeholder="Custom Material Title / Specification Name"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold focus:border-amber-500 outline-none"
                />
              </div>

              <div>
                <select
                  value={inlineCustomForm.unit}
                  onChange={(e) => setInlineCustomForm({ ...inlineCustomForm, unit: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold focus:border-amber-500 outline-none text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  {standardUnitOptions.map(u => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>

              <div>
                <input
                  type="number"
                  step="0.01"
                  value={inlineCustomForm.rate}
                  onChange={(e) => setInlineCustomForm({ ...inlineCustomForm, rate: e.target.value })}
                  placeholder="Default Rate (₹)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono font-bold text-amber-600 focus:border-amber-500 outline-none"
                />
              </div>

              <div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-md shadow-amber-500/20 transition flex items-center justify-center gap-1.5 cursor-pointer hover:scale-[1.02] active:scale-95"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Custom Item</span>
                </button>
              </div>
            </form>
          </div>

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xl font-black font-mono text-slate-900 dark:text-white">
                  {customMaterials.length}
                </div>
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Total Custom Items
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xl font-black font-mono text-teal-600 dark:text-teal-400">
                  {customMaterials.filter(m => m.is_in_master).length}
                </div>
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  In Master Catalog
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xl font-black font-mono text-blue-600 dark:text-blue-400">
                  {customMaterials.filter(m => !m.is_in_master).length}
                </div>
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Preset-Exclusive Items
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400">
                <BarChart3 className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xl font-black font-mono text-purple-600 dark:text-purple-400">
                  {customMaterials.filter(m => m.preset_count >= 10).length}
                </div>
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  High-Usage (10+ Presets)
                </div>
              </div>
            </div>
          </div>

          {/* Search and Filters Bar */}
          <div className="bg-white dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-96">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                value={customSearchQuery}
                onChange={(e) => setCustomSearchQuery(e.target.value)}
                placeholder="Search custom material, spec, or preset title..."
                className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold focus:border-teal-500 outline-none"
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
              <select
                value={customSelectedUnit}
                onChange={(e) => setCustomSelectedUnit(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 outline-none cursor-pointer"
              >
                <option value="ALL">All Units</option>
                {Array.from(new Set(customMaterials.map(m => m.unit).filter(Boolean))).map(u => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>

              <select
                value={customFilterMaster}
                onChange={(e) => setCustomFilterMaster(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 outline-none cursor-pointer"
              >
                <option value="ALL">All Statuses</option>
                <option value="NOT_IN_MASTER">Preset Exclusive (Not in Master)</option>
                <option value="IN_MASTER">In Master Catalog</option>
              </select>
            </div>
          </div>

          {/* Custom Materials Data Table */}
          <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-md overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-700/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="p-3.5 w-12 text-center">#</th>
                    <th className="p-3.5">Material Name & Specifications</th>
                    <th className="p-3.5 w-24">Unit</th>
                    <th className="p-3.5 w-36 text-right">Preset Rate (₹)</th>
                    <th className="p-3.5">Used In Presets</th>
                    <th className="p-3.5 w-40 text-center">Master Catalog Status</th>
                    <th className="p-3.5 w-48 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700/60 text-xs">
                  {filteredCustomMaterials.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-400">
                        {customLoading ? 'Loading custom materials...' : 'No custom materials found matching your search.'}
                      </td>
                    </tr>
                  ) : (
                    filteredCustomMaterials.map((item, idx) => {
                      const isEditing = editingCustomName === item.name;
                      const isExpanded = expandedPresetsName === item.name;
                      const displayedPresets = isExpanded ? item.presets : item.presets.slice(0, 3);

                      return (
                        <tr key={item.name} className="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition">
                          <td className="p-3.5 text-center font-mono text-[11px] text-slate-400">
                            {idx + 1}
                          </td>

                          <td className="p-3.5">
                            <div className="font-bold text-slate-900 dark:text-white text-sm">
                              {item.name}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              {item.preset_count > 0 ? (
                                `Configured across ${item.preset_count} preset template${item.preset_count > 1 ? 's' : ''}`
                              ) : (
                                <span className="text-amber-600 dark:text-amber-400 font-semibold">Custom Material</span>
                              )}
                            </div>
                          </td>

                          <td className="p-3.5">
                            <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono font-bold text-slate-700 dark:text-slate-300 text-[11px]">
                              {item.unit}
                            </span>
                          </td>

                          <td className="p-3.5 text-right font-mono font-bold">
                            {isEditing ? (
                              <div className="flex items-center justify-end gap-1">
                                <input
                                  type="number"
                                  step="0.01"
                                  value={customEditRate}
                                  onChange={(e) => setCustomEditRate(e.target.value)}
                                  className="w-24 px-2 py-1 bg-white dark:bg-slate-900 border border-teal-500 rounded-lg text-xs font-mono font-bold text-teal-600 dark:text-teal-400 outline-none"
                                  autoFocus
                                />
                                <button
                                  onClick={() => handleSaveCustomRate(item.name)}
                                  className="p-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white"
                                  title="Save Rate"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => setEditingCustomName(null)}
                                  className="p-1 rounded-lg bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-700 dark:text-slate-300"
                                  title="Cancel"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-end gap-1.5 group">
                                <span className="text-amber-600 dark:text-amber-400 text-sm">
                                  ₹{parseFloat(item.rate).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </span>
                                <button
                                  onClick={() => {
                                    setEditingCustomName(item.name);
                                    setCustomEditRate(item.rate);
                                  }}
                                  className="p-1 rounded opacity-0 group-hover:opacity-100 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
                                  title="Edit rate across all presets"
                                >
                                  <Edit3 className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </td>

                          <td className="p-3.5">
                            {item.presets && item.presets.length > 0 ? (
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {displayedPresets.map(p => (
                                  <span
                                    key={p.id}
                                    className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-slate-100 dark:bg-slate-700/60 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-600"
                                    title={`Preset #${p.id}: ${p.title}`}
                                  >
                                    #{p.id} {p.title}
                                  </span>
                                ))}

                                {item.presets.length > 3 && (
                                  <button
                                    onClick={() => setExpandedPresetsName(isExpanded ? null : item.name)}
                                    className="px-1.5 py-0.5 rounded text-[10px] font-bold text-teal-600 dark:text-teal-400 hover:underline"
                                  >
                                    {isExpanded ? 'Show less' : `+${item.presets.length - 3} more`}
                                  </button>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400 text-[11px] italic">Direct Custom Material</span>
                            )}
                          </td>

                          <td className="p-3.5 text-center">
                            {item.is_in_master ? (
                              <button
                                type="button"
                                onClick={() => handleMakePresetOnly(item)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-teal-500/10 hover:bg-rose-500/15 text-teal-700 hover:text-rose-600 dark:text-teal-300 dark:hover:text-rose-400 border border-teal-500/20 hover:border-rose-500/40 transition group cursor-pointer shadow-xs"
                                title="Click to change to 'Preset only' (removes from Master Catalog)"
                              >
                                <CheckCircle2 className="w-3 h-3 group-hover:hidden text-teal-600 dark:text-teal-400" />
                                <X className="w-3 h-3 hidden group-hover:inline text-rose-500" />
                                <span className="group-hover:hidden">Master (₹{item.master_rate})</span>
                                <span className="hidden group-hover:inline font-bold">To Preset Only ↩</span>
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                                <Sparkles className="w-3 h-3 text-amber-500" />
                                <span>Preset Only</span>
                              </span>
                            )}
                          </td>

                          <td className="p-3.5 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => {
                                  setEditingCustomName(item.name);
                                  setCustomEditRate(item.rate);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 font-bold text-[10px] transition flex items-center gap-1"
                                title="Edit rate across all presets"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>Edit Rate</span>
                              </button>

                              {!item.is_in_master ? (
                                <button
                                  onClick={() => handleAddToMaster(item)}
                                  className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold text-[10px] shadow-sm transition flex items-center gap-1 cursor-pointer"
                                  title="Add to Master Materials Catalog"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>To Master</span>
                                </button>
                              ) : (
                                <button
                                  onClick={() => handleMakePresetOnly(item)}
                                  className="px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 font-bold text-[10px] transition flex items-center gap-1 cursor-pointer"
                                  title="Change to Preset Only (remove from Master Catalog)"
                                >
                                  <Sparkles className="w-3 h-3 text-amber-500" />
                                  <span>Preset Only</span>
                                </button>
                              )}

                              {item.is_direct && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCustomMaterial(item)}
                                  className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                                  title="Delete Custom Material"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: CUSTOM DROPDOWNS & DYNAMIC VARIANT SELECTORS */}
      {activeTab === 'dropdowns' && (
        <div className="space-y-6">
          {dropdownActionMsg && (
            <div className="p-3.5 rounded-2xl bg-teal-500/10 border border-teal-500/20 text-teal-800 dark:text-teal-200 text-xs font-bold flex items-center justify-between shadow-sm animate-fadeIn">
              <span>{dropdownActionMsg}</span>
              <button onClick={() => setDropdownActionMsg('')} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Top Info & Action Bar */}
          <div className="bg-white dark:bg-slate-800/90 p-6 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="p-3 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 shrink-0">
                <Sliders className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <span>Custom Dropdowns & Dynamic Variant Selectors</span>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-500/30">
                    {customDropdowns.length} Configured
                  </span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-3xl">
                  Configure custom sub-dropdowns, models, and specifications (e.g. Power Supply models, LED Module types, Squire Pipe profiles, Acrylic grades). When a matching item is selected in Step 2, the custom dropdown appears automatically with auto-populated specs, units, quantities, and rates.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 w-full md:w-auto">
              <button
                type="button"
                onClick={handleOpenCreateDropdown}
                className="w-full md:w-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md shadow-indigo-600/30 transition hover:scale-[1.02] active:scale-95 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create Custom Dropdown</span>
              </button>
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div className="flex items-center justify-between gap-4 bg-white dark:bg-slate-800/80 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={dropdownSearchQuery}
                onChange={(e) => setDropdownSearchQuery(e.target.value)}
                placeholder="Search custom dropdowns by name, trigger keywords, or options..."
                className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 outline-none focus:border-indigo-500"
              />
            </div>
            {dropdownSearchQuery && (
              <button
                onClick={() => setDropdownSearchQuery('')}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-200"
              >
                Clear
              </button>
            )}
          </div>

          {/* Dropdowns Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {customDropdowns
              .filter(d => {
                if (!dropdownSearchQuery.trim()) return true;
                const q = dropdownSearchQuery.toLowerCase().trim();
                const nameMatch = (d.name || '').toLowerCase().includes(q);
                const kwMatch = (d.trigger_keywords || '').toLowerCase().includes(q);
                const optMatch = (d.options || []).some(o => 
                  (o.name || '').toLowerCase().includes(q) || 
                  (o.specs || '').toLowerCase().includes(q) ||
                  (o.group || '').toLowerCase().includes(q)
                );
                return nameMatch || kwMatch || optMatch;
              })
              .map((d) => {
                const optionsList = Array.isArray(d.options) ? d.options : [];
                const groups = Array.from(new Set(optionsList.map(o => o.group || 'General')));
                const theme = getDropdownThemeStyle(d.badge_color || 'indigo');

                // Group options by group name for the preview
                const groupedOptions = {};
                optionsList.forEach(o => {
                  const grp = o.group || 'General';
                  if (!groupedOptions[grp]) groupedOptions[grp] = [];
                  groupedOptions[grp].push(o);
                });

                return (
                  <div
                    key={d.id}
                    className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-md p-5 flex flex-col justify-between space-y-4 hover:border-indigo-400/60 transition"
                  >
                    <div className="space-y-3">
                      {/* Top Row: Name, Label Badge & Action Buttons */}
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm font-black text-slate-900 dark:text-white">
                              {d.name}
                            </h3>
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border flex items-center gap-1.5 capitalize ${theme.pill}`}>
                              <span className={`w-2 h-2 rounded-full ${theme.dot} shrink-0`} />
                              <span>Label: {d.label || 'Model:'}</span>
                            </span>
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                              {optionsList.length} Options ({groups.length} Groups)
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1">
                            <Tag className="w-3 h-3 text-indigo-500" />
                            <span>Triggers when item contains:</span>
                            <span className="font-semibold text-slate-700 dark:text-slate-300 font-mono">
                              "{d.trigger_keywords}"
                            </span>
                          </p>
                        </div>

                        {/* Card Top Actions */}
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleDuplicateDropdown(d)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-600 dark:text-slate-300 transition"
                            title="Duplicate this custom dropdown"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEditDropdown(d)}
                            className="p-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300 transition"
                            title="Edit dropdown settings and options"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDropdown(d)}
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 transition"
                            title="Delete this custom dropdown"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Interactive Live Tester Preview */}
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 space-y-2.5">
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                          <span className={`flex items-center gap-1.5 font-bold ${theme.label}`}>
                            <Eye className="w-3.5 h-3.5" />
                            <span>Live Dropdown Simulation</span>
                            <span className="px-1.5 py-0.2 rounded text-[9.5px] font-bold bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                              {groups.length} Sub-Sections ({optionsList.length} Items)
                            </span>
                          </span>
                          <span className="text-[10px] text-slate-400">Step 2 UI Simulation</span>
                        </div>

                        {/* Grouped Sub-Sections (Optgroups) Dropdown */}
                        <div className={`flex items-center gap-1.5 p-1.5 rounded-lg border ${theme.box}`}>
                          <span className={`text-[10px] font-bold shrink-0 ${theme.label}`}>
                            {d.label || 'Model:'}
                          </span>
                          <select
                            defaultValue=""
                            className={`w-full text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 focus:outline-none focus:ring-1 cursor-pointer ${theme.select}`}
                          >
                            <option value="">-- Select {d.label || 'Option'} --</option>
                            {Object.entries(groupedOptions).map(([grpName, items]) => (
                              <optgroup key={grpName} label={grpName}>
                                {items.map((opt, oIdx) => (
                                  <option key={oIdx} value={opt.name}>
                                    {opt.name} {opt.specs ? `(${opt.specs})` : ''} {opt.rate > 0 ? `(₹${opt.rate})` : ''}
                                  </option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                        </div>

                        {/* Sample Options Pill Summary */}
                        <div className="flex items-center gap-1.5 flex-wrap pt-1">
                          {optionsList.slice(0, 4).map((opt, oIdx) => (
                            <span
                              key={oIdx}
                              className="px-2 py-0.5 rounded text-[10px] font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                            >
                              {opt.name} {opt.rate > 0 ? `• ₹${opt.rate}` : ''}
                            </span>
                          ))}
                          {optionsList.length > 4 && (
                            <span className="text-[10px] font-bold text-indigo-500">
                              +{optionsList.length - 4} more options
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Card Footer */}
                    <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-700/60 text-[11px] text-slate-400">
                      <span>Target: {d.target_section === 'structure' ? 'Structure & Frame' : (d.target_section === 'material' ? 'Main Materials' : 'All Sections')}</span>
                      <button
                        type="button"
                        onClick={() => handleOpenEditDropdown(d)}
                        className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Manage Options ({optionsList.length})</span>
                      </button>
                    </div>
                  </div>
                );
              })}

            {customDropdowns.length === 0 && (
              <div className="col-span-full p-12 text-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40 space-y-3">
                <Sliders className="w-10 h-10 mx-auto text-slate-400" />
                <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">No Custom Dropdowns Configured</h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Create sub-dropdown selectors for Power Supplies, LED modules, Squire Pipe profiles, Acrylic types, or any material variant.
                </p>
                <button
                  type="button"
                  onClick={handleOpenCreateDropdown}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-md shadow-indigo-600/20 transition"
                >
                  + Create Your First Dropdown
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: PRICE REVISION HISTORY & TREND ANALYTICS */}
      {activeTab === 'history' && (
        <div className="space-y-6">
          {/* KPI Analytics Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 shadow-md space-y-1">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>Total Rate Revisions</span>
                <History className="w-4 h-4 text-teal-500" />
              </div>
              <p className="text-2xl font-black text-slate-900 dark:text-white font-mono">{totalRevisions}</p>
              <p className="text-[11px] text-slate-400">Recorded price updates</p>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 shadow-md space-y-1">
              <div className="flex items-center justify-between text-xs font-bold text-rose-500">
                <span>Price Increases</span>
                <ArrowUpRight className="w-4 h-4 text-rose-500" />
              </div>
              <p className="text-2xl font-black text-rose-600 dark:text-rose-400 font-mono">{priceIncreases}</p>
              <p className="text-[11px] text-slate-400">Higher purchase rates</p>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 shadow-md space-y-1">
              <div className="flex items-center justify-between text-xs font-bold text-emerald-500">
                <span>Price Reductions</span>
                <ArrowDownRight className="w-4 h-4 text-emerald-500" />
              </div>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 font-mono">{priceDecreases}</p>
              <p className="text-[11px] text-slate-400">Lower purchase rates</p>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 shadow-md space-y-1">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>Avg Rate Variance</span>
                <Activity className="w-4 h-4 text-teal-500" />
              </div>
              <p className={`text-2xl font-black font-mono ${parseFloat(avgChangePct) >= 0 ? 'text-rose-500' : 'text-emerald-500'}`}>
                {avgChangePct > 0 ? `+${avgChangePct}%` : `${avgChangePct}%`}
              </p>
              <p className="text-[11px] text-slate-400">Average price shift</p>
            </div>
          </div>

          {/* Interactive Material Filter & Trend Graph */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Filter Trend Graph by Material:
              </label>
              <select
                value={selectedHistoryItem}
                onChange={(e) => setSelectedHistoryItem(e.target.value)}
                className="px-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold outline-none focus:border-teal-500"
              >
                <option value="ALL">-- All Recent Material Revisions --</option>
                {Array.from(new Set(rateHistory.map(h => h.material_name))).map(name => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            </div>

            {renderTrendGraph()}
          </div>

          {/* Audit History Log Table */}
          <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-md overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-700/80 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <History className="w-4 h-4 text-teal-500" />
                Material Rate Revision Audit Trail
              </h2>
              <span className="text-xs text-slate-400 font-semibold">
                Showing {filteredHistory.length} audit entries
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-700/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="p-3.5">Timestamp</th>
                    <th className="p-3.5">Material Name</th>
                    <th className="p-3.5 text-right">Old Rate (₹)</th>
                    <th className="p-3.5 text-right">New Rate (₹)</th>
                    <th className="p-3.5 text-center">Price Shift</th>
                    <th className="p-3.5 text-center">Sync Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700/60 text-xs">
                  {filteredHistory.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-400">
                        No rate changes logged yet. Rate changes from Tally Cloud Auto-Sync or manual edits will automatically appear here.
                      </td>
                    </tr>
                  ) : (
                    filteredHistory.map((item) => {
                      const isUp = item.rate_diff >= 0;
                      return (
                        <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition">
                          <td className="p-3.5 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {new Date(item.created_at).toLocaleString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </td>
                          <td className="p-3.5 font-bold text-slate-900 dark:text-white">
                            {item.material_name}
                          </td>
                          <td className="p-3.5 text-right font-mono text-slate-500">
                            ₹{item.old_rate.toLocaleString()}
                          </td>
                          <td className="p-3.5 text-right font-mono font-extrabold text-slate-900 dark:text-white">
                            ₹{item.new_rate.toLocaleString()}
                          </td>
                          <td className="p-3.5 text-center">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold font-mono ${
                              isUp
                                ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                                : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                            }`}>
                              {isUp ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                              <span>{isUp ? `+₹${item.rate_diff.toFixed(2)} (${item.change_percent}%)` : `₹${item.rate_diff.toFixed(2)} (${item.change_percent}%)`}</span>
                            </span>
                          </td>
                          <td className="p-3.5 text-center">
                            <span className="px-2.5 py-1 rounded-lg bg-teal-500/10 text-teal-700 dark:text-teal-300 font-semibold border border-teal-500/20 text-[11px]">
                              {item.source}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tally File Import / Connection Modal (Portaled directly to document.body to avoid parent CSS transforms) */}
      {showTallyModal && createPortal(
        <div
          className="fixed inset-0 z-[99999] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowTallyModal(false);
          }}
        >
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-white rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 relative space-y-5">
            {/* Close button */}
            <button
              type="button"
              onClick={() => setShowTallyModal(false)}
              className="absolute top-4 right-4 p-2 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 transition"
              title="Close modal"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Header */}
            <div className="flex items-center gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="p-3 rounded-2xl bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20">
                <Upload className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  Upload Tally Excel / Rates File
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Import Purchase Rate Export from Tally (.xlsx, .xls, .xml, .csv)
                </p>
              </div>
            </div>

            {/* Information Alert Box */}
            <div className="p-4 rounded-2xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/60 text-slate-800 dark:text-teal-200 text-xs space-y-1.5">
              <div className="font-bold text-teal-900 dark:text-teal-300 flex items-center gap-2">
                <Zap className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                <span>Automated Rate Sync & History Tracking</span>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                Upload your Stock Item Summary file exported from Tally. The system will automatically parse material names, update default rates, and log all price changes into the Audit History graph.
              </p>
            </div>

            {/* File Drag & Drop Upload Zone */}
            <div className="space-y-3">
              <label className="block w-full cursor-pointer group">
                <div className="p-6 border-2 border-dashed border-teal-500/50 hover:border-teal-500 bg-slate-50 hover:bg-teal-50/50 dark:bg-slate-950 dark:hover:bg-slate-800/80 rounded-2xl text-center transition-all shadow-inner">
                  <Upload className="w-8 h-8 text-teal-600 dark:text-teal-400 mx-auto mb-2 group-hover:scale-110 transition-transform" />
                  <span className="text-sm font-extrabold text-slate-900 dark:text-white block">
                    Click to Select Tally Export File
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block mt-1">
                    Supports Tally Excel (.xlsx, .xls), XML, or CSV
                  </span>
                </div>
                <input
                  type="file"
                  accept=".xlsx,.xls,.xml,.csv,.txt"
                  onChange={(e) => {
                    handleTallyFileUpload(e);
                    setShowTallyModal(false);
                  }}
                  className="hidden"
                />
              </label>
            </div>

            {/* Footer buttons */}
            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowTallyModal(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs transition"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Add Structure Material Modal */}
      {showAddStructureModal && createPortal(
        <div
          className="fixed inset-0 z-[99999] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddStructureModal(false);
          }}
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 text-slate-900 dark:text-white rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 relative space-y-4">
            <button
              type="button"
              onClick={() => setShowAddStructureModal(false)}
              className="absolute top-4 right-4 p-2 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 transition"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="p-3 rounded-2xl bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20">
                <Grid className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  Add Structure Material Profile
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  New MS Square Pipe section & weight specification
                </p>
              </div>
            </div>

            <form onSubmit={handleAddStructureMaterial} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Sl. No
                </label>
                <input
                  type="number"
                  value={newStructureForm.sl_no}
                  onChange={(e) => setNewStructureForm({ ...newStructureForm, sl_no: e.target.value })}
                  placeholder={String(structureMaterials.length + 1)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono font-semibold focus:border-teal-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Item / Pipe Specification *
                </label>
                <input
                  type="text"
                  required
                  value={newStructureForm.item}
                  onChange={(e) => setNewStructureForm({ ...newStructureForm, item: e.target.value })}
                  placeholder='e.g. Squire Pipe 2" x 2"'
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold focus:border-teal-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Unit / Gauge *
                  </label>
                  <select
                    value={newStructureForm.unit}
                    onChange={(e) => setNewStructureForm({ ...newStructureForm, unit: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold focus:border-teal-500 outline-none cursor-pointer"
                  >
                    <option value="14 Gauge">14 Gauge</option>
                    <option value="16 Gauge">16 Gauge</option>
                    <option value="18 Gauge">18 Gauge</option>
                    <option value="12 Gauge">12 Gauge</option>
                    <option value="20 Gauge">20 Gauge</option>
                    <option value="PCS">PCS</option>
                    <option value="Kg">Kg</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    KG (Weight)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={newStructureForm.kg}
                    onChange={(e) => setNewStructureForm({ ...newStructureForm, kg: e.target.value })}
                    placeholder="e.g. 14.5"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono font-semibold focus:border-teal-500 outline-none text-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Default Rate (₹) (Optional)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={newStructureForm.rate}
                  onChange={(e) => setNewStructureForm({ ...newStructureForm, rate: e.target.value })}
                  placeholder="e.g. 85"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono font-semibold focus:border-teal-500 outline-none text-amber-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddStructureModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs shadow-md shadow-teal-600/20 transition"
                >
                  Add Profile
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Add Custom Material Modal */}
      {showAddCustomModal && createPortal(
        <div
          className="fixed inset-0 z-[99999] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddCustomModal(false);
          }}
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 text-slate-900 dark:text-white rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 relative space-y-4">
            <button
              type="button"
              onClick={() => setShowAddCustomModal(false)}
              className="absolute top-4 right-4 p-2 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="p-3 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                <Layers className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  Add Custom Material
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  New custom material specification & default rate
                </p>
              </div>
            </div>

            <form onSubmit={handleAddCustomModal} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Material Title / Specification Name *
                </label>
                <input
                  type="text"
                  required
                  value={newCustomModalForm.name}
                  onChange={(e) => setNewCustomModalForm({ ...newCustomModalForm, name: e.target.value })}
                  placeholder="e.g. 3M Reflective Vinyl Sheet"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold focus:border-amber-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Unit Specification *
                </label>
                <select
                  value={newCustomModalForm.unit}
                  onChange={(e) => setNewCustomModalForm({ ...newCustomModalForm, unit: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold focus:border-amber-500 outline-none text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  {standardUnitOptions.map(u => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Default Preset Rate (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={newCustomModalForm.rate}
                  onChange={(e) => setNewCustomModalForm({ ...newCustomModalForm, rate: e.target.value })}
                  placeholder="e.g. 150"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-mono font-bold text-amber-600 focus:border-amber-500 outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddCustomModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-md shadow-amber-500/20 transition cursor-pointer hover:scale-[1.02] active:scale-95"
                >
                  Add Custom Material
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL: CREATE / EDIT CUSTOM DROPDOWN */}
      {showDropdownModal && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn overflow-y-auto">
          <div className="relative w-full max-w-6xl max-h-[92vh] flex flex-col bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-7 py-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                  <Sliders className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-black text-slate-900 dark:text-white">
                    {editingDropdownId ? 'Edit Custom Dropdown' : 'Create Custom Dropdown'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Define trigger keywords and add categorized sub-options, specifications, and default rates.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDropdownModal(false)}
                className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form Content */}
            <form onSubmit={handleSaveDropdown} className="flex-1 overflow-y-auto p-7 space-y-6">
              {/* 1-Click Smart Preset Templates */}
              <div className="p-4 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800/60 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">1-Click Smart Templates (Auto-Configured):</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleApplyPresetTemplate('squire_pipes')}
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-bold text-xs border border-indigo-200 dark:border-indigo-800 shadow-xs transition flex items-center gap-1.5 cursor-pointer hover:scale-105 active:scale-95"
                  >
                    <span>🔩 MS Squire Pipes (Gauge ➔ Pipe Size)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyPresetTemplate('power_supplies')}
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-amber-50 dark:hover:bg-amber-950/50 text-amber-700 dark:text-amber-300 font-bold text-xs border border-amber-200 dark:border-amber-800 shadow-xs transition flex items-center gap-1.5 cursor-pointer hover:scale-105 active:scale-95"
                  >
                    <span>⚡ Power Supplies (Brand ➔ Wattage)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyPresetTemplate('led_modules')}
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-cyan-50 dark:hover:bg-cyan-950/50 text-cyan-700 dark:text-cyan-300 font-bold text-xs border border-cyan-200 dark:border-cyan-800 shadow-xs transition flex items-center gap-1.5 cursor-pointer hover:scale-105 active:scale-95"
                  >
                    <span>💡 LED Modules (Series ➔ Module)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyPresetTemplate('acrylic_sheets')}
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-purple-50 dark:hover:bg-purple-950/50 text-purple-700 dark:text-purple-300 font-bold text-xs border border-purple-200 dark:border-purple-800 shadow-xs transition flex items-center gap-1.5 cursor-pointer hover:scale-105 active:scale-95"
                  >
                    <span>📄 Acrylic Sheets (Grade ➔ Thickness)</span>
                  </button>
                </div>
              </div>


              {/* Basic Details Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Dropdown Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={dropdownForm.name}
                    onChange={(e) => {
                      const newName = e.target.value;
                      const auto = autoDetectDropdownSettings(newName);
                      setDropdownForm(prev => ({
                        ...prev,
                        name: newName,
                        trigger_keywords: (!prev.trigger_keywords || prev.trigger_keywords === autoDetectDropdownSettings(prev.name).keywords) ? auto.keywords : prev.trigger_keywords,
                        label: (!prev.label || prev.label === 'Model:') ? auto.label : prev.label,
                        badge_color: prev.badge_color === 'indigo' ? auto.badgeColor : prev.badge_color
                      }));
                    }}
                    placeholder="e.g. MS Squire Pipes & Profiles, Power Supplies, Samsung LED Modules"
                    className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold focus:border-indigo-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Sub-Dropdown Label
                  </label>
                  <input
                    type="text"
                    value={dropdownForm.label}
                    onChange={(e) => setDropdownForm({ ...dropdownForm, label: e.target.value })}
                    placeholder="e.g. Profile:, Model:, Option:"
                    className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold focus:border-indigo-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Target Quotation Section
                  </label>
                  <select
                    value={dropdownForm.target_section}
                    onChange={(e) => setDropdownForm({ ...dropdownForm, target_section: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold focus:border-indigo-500 outline-none cursor-pointer"
                  >
                    <option value="all">All Sections (Materials & Structure)</option>
                    <option value="material">Main Materials Only</option>
                    <option value="structure">Structure & Frame Only</option>
                  </select>
                </div>

                <div className="md:col-span-4">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Badge Theme Color
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { id: 'indigo', label: 'Indigo', dot: 'bg-indigo-500', selected: 'bg-indigo-600 text-white border-indigo-600 ring-2 ring-indigo-400/40 shadow-xs shadow-indigo-500/20', unselected: 'bg-indigo-50/80 hover:bg-indigo-100/80 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-800/80' },
                      { id: 'amber', label: 'Amber', dot: 'bg-amber-500', selected: 'bg-amber-500 text-white border-amber-500 ring-2 ring-amber-400/40 shadow-xs shadow-amber-500/20', unselected: 'bg-amber-50/80 hover:bg-amber-100/80 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/80' },
                      { id: 'emerald', label: 'Emerald', dot: 'bg-emerald-500', selected: 'bg-emerald-600 text-white border-emerald-600 ring-2 ring-emerald-400/40 shadow-xs shadow-emerald-500/20', unselected: 'bg-emerald-50/80 hover:bg-emerald-100/80 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/80' },
                      { id: 'cyan', label: 'Cyan', dot: 'bg-cyan-500', selected: 'bg-cyan-600 text-white border-cyan-600 ring-2 ring-cyan-400/40 shadow-xs shadow-cyan-500/20', unselected: 'bg-cyan-50/80 hover:bg-cyan-100/80 dark:bg-cyan-950/40 dark:hover:bg-cyan-900/50 text-cyan-700 dark:text-cyan-300 border-cyan-200/80 dark:border-cyan-800/80' },
                      { id: 'purple', label: 'Purple', dot: 'bg-purple-500', selected: 'bg-purple-600 text-white border-purple-600 ring-2 ring-purple-400/40 shadow-xs shadow-purple-500/20', unselected: 'bg-purple-50/80 hover:bg-purple-100/80 dark:bg-purple-950/40 dark:hover:bg-purple-900/50 text-purple-700 dark:text-purple-300 border-purple-200/80 dark:border-purple-800/80' },
                      { id: 'rose', label: 'Rose', dot: 'bg-rose-500', selected: 'bg-rose-600 text-white border-rose-600 ring-2 ring-rose-400/40 shadow-xs shadow-rose-500/20', unselected: 'bg-rose-50/80 hover:bg-rose-100/80 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-800/80' }
                    ].map(color => {
                      const isSelected = dropdownForm.badge_color === color.id;
                      return (
                        <button
                          key={color.id}
                          type="button"
                          onClick={() => setDropdownForm({ ...dropdownForm, badge_color: color.id })}
                          className={`px-2.5 py-1 rounded-xl text-xs font-bold transition-all border flex items-center gap-1.5 cursor-pointer ${
                            isSelected ? `${color.selected} scale-105` : color.unselected
                          }`}
                        >
                          <span className={`w-2.5 h-2.5 rounded-full ${color.dot} shadow-xs ring-1 ring-black/10 shrink-0 ${isSelected ? 'ring-white' : ''}`} />
                          <span>{color.label}</span>
                          {isSelected && <Check className="w-3 h-3 ml-0.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Zero-Effort Auto Trigger Linking */}
              <div className="p-3.5 rounded-2xl bg-slate-100/80 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 overflow-hidden">
                    <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 shrink-0">
                      ⚡ Auto-Linked Keywords:
                    </span>
                    <span className="text-[11px] font-mono text-slate-600 dark:text-slate-300 truncate">
                      {dropdownForm.trigger_keywords || autoDetectDropdownSettings(dropdownForm.name).keywords || '(will auto-generate from name)'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAdvancedRules(!showAdvancedRules)}
                    className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0 cursor-pointer"
                  >
                    {showAdvancedRules ? 'Hide Keywords ▲' : 'Edit Keywords ▼'}
                  </button>
                </div>
                {showAdvancedRules && (
                  <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-700">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Custom Trigger Keywords (Comma separated keywords that activate this dropdown):
                    </label>
                    <input
                      type="text"
                      value={dropdownForm.trigger_keywords}
                      onChange={(e) => setDropdownForm({ ...dropdownForm, trigger_keywords: e.target.value })}
                      placeholder="e.g. squire pipe, square pipe, ms pipe, pipe"
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold focus:border-indigo-500 outline-none font-mono"
                    />
                    <p className="text-[10.5px] text-slate-400 mt-1">
                      When item name in quotation matches any keyword, this custom dropdown activates automatically.
                    </p>
                  </div>
                )}
              </div>

              {/* Options & Variants Table Builder */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <span>Dropdown Options & Variants ({dropdownForm.options.length})</span>
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Options sharing the same Sub-Section (Optgroup Header) are grouped under that header in quotation dropdowns.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMaterialPickerSelectedKeys([]);
                        setMaterialPickerSearch('');
                        setMaterialPickerSourceFilter('ALL');
                        setShowMaterialPickerModal(true);
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 font-bold text-xs border border-emerald-300 dark:border-emerald-800 transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <Database className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Add from Materials List</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddOptionRow()}
                      className="px-3.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300 font-bold text-xs border border-indigo-200 dark:border-indigo-800 transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Option Row</span>
                    </button>
                  </div>
                </div>

                <datalist id="all-available-materials-datalist">
                  {allAvailableMaterials.map((m, idx) => (
                    <option key={`${m.uniqueKey}-${idx}`} value={m.name}>
                      {m.source} • {m.category} (₹{m.rate}/{m.unit})
                    </option>
                  ))}
                </datalist>

                <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-sm">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                        <th className="p-3 w-10 text-center">#</th>
                        <th className="p-3 min-w-[200px]">
                          Sub-Section / Group (Optgroup Header)
                        </th>
                        <th className="p-3 min-w-[220px]">
                          Item / Variant Name *
                        </th>
                        <th className="p-3 min-w-[180px]">Specs / Description</th>
                        <th className="p-3 w-28 text-center">Unit</th>
                        <th className="p-3 w-28 text-center">Default Qty / Weight</th>
                        <th className="p-3 w-32 text-right">Default Rate (₹)</th>
                        <th className="p-3 w-20 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                      {dropdownForm.options.map((opt, oIdx) => (
                        <tr key={oIdx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
                          <td className="p-2.5 text-center text-slate-400 font-mono text-[11px]">
                            {oIdx + 1}
                          </td>
                          <td className="p-2.5">
                            <input
                              type="text"
                              value={opt.group}
                              onChange={(e) => handleOptionFieldChange(oIdx, 'group', e.target.value)}
                              placeholder="e.g. 2 Year Warranty"
                              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-semibold outline-none focus:border-indigo-500"
                            />
                          </td>
                          <td className="p-2.5">
                            <input
                              type="text"
                              required
                              list="all-available-materials-datalist"
                              value={opt.name}
                              onChange={(e) => {
                                const val = e.target.value;
                                handleOptionFieldChange(oIdx, 'name', val);
                                const matched = allAvailableMaterials.find(m => m.name.toLowerCase() === val.toLowerCase());
                                if (matched) {
                                  if (!opt.group || opt.group === 'Standard Options') {
                                    handleOptionFieldChange(oIdx, 'group', matched.category || 'Standard Options');
                                  }
                                  if (!opt.specs && matched.specs) {
                                    handleOptionFieldChange(oIdx, 'specs', matched.specs);
                                  }
                                  if (matched.unit) {
                                    handleOptionFieldChange(oIdx, 'unit', matched.unit);
                                  }
                                  if (matched.qty) {
                                    handleOptionFieldChange(oIdx, 'qty', matched.qty);
                                  }
                                  if (matched.rate !== undefined && (!opt.rate || opt.rate === 0)) {
                                    handleOptionFieldChange(oIdx, 'rate', matched.rate);
                                  }
                                }
                              }}
                              placeholder="e.g. Impex 100W Power Supply or pick..."
                              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 outline-none focus:border-indigo-500"
                            />
                          </td>
                          <td className="p-2.5">
                            <input
                              type="text"
                              value={opt.specs}
                              onChange={(e) => handleOptionFieldChange(oIdx, 'specs', e.target.value)}
                              placeholder="e.g. 100W 12V 5A"
                              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs outline-none focus:border-indigo-500"
                            />
                          </td>
                          <td className="p-2.5 text-center">
                            <select
                              value={opt.unit || 'nos'}
                              onChange={(e) => handleOptionFieldChange(oIdx, 'unit', e.target.value)}
                              className="w-24 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-semibold outline-none cursor-pointer focus:border-indigo-500"
                            >
                              <option value="nos">nos</option>
                              <option value="Kg">Kg</option>
                              <option value="Sq.Ft">Sq.Ft</option>
                              <option value="Mtr">Mtr</option>
                              <option value="Length (20ft)">Length (20ft)</option>
                              <option value="PCS">PCS</option>
                              <option value="Roll">Roll</option>
                              <option value="LS">LS</option>
                              <option value="Set">Set</option>
                            </select>
                          </td>
                          <td className="p-2.5 text-center">
                            <input
                              type="number"
                              step="any"
                              value={opt.qty !== undefined ? opt.qty : 1}
                              onChange={(e) => handleOptionFieldChange(oIdx, 'qty', e.target.value)}
                              placeholder="1"
                              className="w-20 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-center font-mono text-xs font-bold outline-none focus:border-indigo-500"
                            />
                          </td>
                          <td className="p-2.5 text-right">
                            <input
                              type="number"
                              step="0.01"
                              value={opt.rate !== undefined ? opt.rate : ''}
                              onChange={(e) => handleOptionFieldChange(oIdx, 'rate', e.target.value)}
                              placeholder="0"
                              className="w-24 px-2 py-1.5 rounded-lg bg-amber-50/60 dark:bg-slate-950 border border-amber-300/80 dark:border-slate-700 text-right font-mono text-xs font-bold text-amber-700 dark:text-amber-300 outline-none focus:border-indigo-500"
                            />
                          </td>
                          <td className="p-2.5 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDuplicateOptionRow(oIdx)}
                                className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
                                title="Duplicate row"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveOptionRow(oIdx)}
                                disabled={dropdownForm.options.length <= 1}
                                className="p-1 rounded text-slate-400 hover:text-rose-600 disabled:opacity-30 transition"
                                title="Delete row"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Modal Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowDropdownModal(false)}
                  className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md shadow-indigo-600/30 transition hover:scale-[1.02] active:scale-95 cursor-pointer"
                >
                  {editingDropdownId ? 'Update Custom Dropdown' : 'Save Custom Dropdown'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Multi-Select Material Picker Modal */}
      {showMaterialPickerModal && createPortal(
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Select Products from Materials List</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                      {allAvailableMaterials.length} Items Available
                    </span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Search and pick materials to automatically add them with prefilled units, rates, and specifications.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMaterialPickerModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Toolbar & Filters */}
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-900/30 space-y-3">
              <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
                {/* Search */}
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={materialPickerSearch}
                    onChange={(e) => setMaterialPickerSearch(e.target.value)}
                    placeholder="Search materials by name, category, or specifications..."
                    className="w-full pl-10 pr-8 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500 shadow-2xs"
                  />
                  {materialPickerSearch && (
                    <button
                      type="button"
                      onClick={() => setMaterialPickerSearch('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Source Filter Pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
                  {[
                    { id: 'ALL', label: 'All Sources', count: allAvailableMaterials.length },
                    { id: 'MASTER', label: 'Master Catalog', count: materials.length },
                    { id: 'STRUCTURE', label: 'Structure & Frame', count: structureMaterials.length },
                    { id: 'CUSTOM', label: 'Custom Presets', count: customMaterials.length }
                  ].map(src => (
                    <button
                      key={src.id}
                      type="button"
                      onClick={() => setMaterialPickerSourceFilter(src.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap border ${
                        materialPickerSourceFilter === src.id
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-slate-900 shadow-xs'
                          : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{src.label}</span>
                      <span className={`px-1.5 py-0.2 rounded-md text-[10px] ${
                        materialPickerSourceFilter === src.id
                          ? 'bg-slate-700 text-white dark:bg-slate-200 dark:text-slate-900'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                      }`}>
                        {src.count}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Selection Summary & Quick Actions */}
              <div className="flex items-center justify-between text-xs pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSelectAllFilteredPickerMaterials}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-xs transition cursor-pointer"
                  >
                    {filteredPickerMaterials.length > 0 && filteredPickerMaterials.every(k => materialPickerSelectedKeys.includes(k.uniqueKey))
                      ? 'Deselect Filtered'
                      : `Select All Filtered (${filteredPickerMaterials.length})`}
                  </button>
                  {materialPickerSelectedKeys.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setMaterialPickerSelectedKeys([])}
                      className="px-2.5 py-1 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-semibold text-xs transition cursor-pointer"
                    >
                      Clear Selection
                    </button>
                  )}
                </div>
                <div className="text-slate-500 font-medium">
                  Showing <span className="font-bold text-slate-800 dark:text-slate-200">{filteredPickerMaterials.length}</span> matching materials • <span className="font-bold text-emerald-600 dark:text-emerald-400">{materialPickerSelectedKeys.length} selected</span>
                </div>
              </div>
            </div>

            {/* Material Items List / Table */}
            <div className="flex-1 overflow-y-auto p-5">
              {filteredPickerMaterials.length === 0 ? (
                <div className="text-center py-12 text-slate-400 space-y-2">
                  <Database className="w-10 h-10 mx-auto opacity-40 text-slate-400" />
                  <p className="text-sm font-semibold">No materials found matching your search or filters.</p>
                  <p className="text-xs">Try searching for other terms or selecting "All Sources".</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {filteredPickerMaterials.map((mat) => {
                    const isSelected = materialPickerSelectedKeys.includes(mat.uniqueKey);
                    return (
                      <div
                        key={mat.uniqueKey}
                        onClick={() => handleTogglePickerSelection(mat.uniqueKey)}
                        className={`p-3 rounded-xl border transition cursor-pointer flex items-start gap-3 select-none ${
                          isSelected
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-400 dark:border-emerald-600/80 shadow-xs'
                            : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {}} 
                          className="mt-1 w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer accent-emerald-600"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                              {mat.name}
                            </span>
                            <span className="text-xs font-bold font-mono text-emerald-600 dark:text-emerald-400 shrink-0">
                              ₹{mat.rate || 0} <span className="text-[10px] font-normal text-slate-400">/{mat.unit}</span>
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              mat.sourceType === 'STRUCTURE'
                                ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                                : mat.sourceType === 'MASTER'
                                ? 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300'
                                : 'bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300'
                            }`}>
                              {mat.source}
                            </span>
                            <span className="text-slate-500 dark:text-slate-400 truncate">
                              {mat.category}
                            </span>
                            {mat.qty && mat.qty !== 1 && (
                              <span className="text-slate-400 font-mono text-[10px]">
                                • Default {mat.qty} {mat.unit}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Modal Footer: Grouping Options & Submit Button */}
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-slate-600 dark:text-slate-400">Group In Dropdown:</span>
                <select
                  value={materialPickerGroupingMode}
                  onChange={(e) => setMaterialPickerGroupingMode(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-semibold outline-none cursor-pointer"
                >
                  <option value="CATEGORY">Use Material's Category</option>
                  <option value="DROPDOWN_NAME">Use Dropdown Name</option>
                  <option value="CUSTOM">Custom Group Name...</option>
                </select>
                {materialPickerGroupingMode === 'CUSTOM' && (
                  <input
                    type="text"
                    value={materialPickerCustomGroup}
                    onChange={(e) => setMaterialPickerCustomGroup(e.target.value)}
                    placeholder="Enter Group Name (e.g. Standard)"
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs outline-none focus:border-indigo-500"
                  />
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowMaterialPickerModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={materialPickerSelectedKeys.length === 0}
                  onClick={handleImportSelectedMaterials}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-xs shadow-md shadow-emerald-600/30 transition hover:scale-[1.02] active:scale-95 cursor-pointer flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>Add {materialPickerSelectedKeys.length} Selected Product{materialPickerSelectedKeys.length === 1 ? '' : 's'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
