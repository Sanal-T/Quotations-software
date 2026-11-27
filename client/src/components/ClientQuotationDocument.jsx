import React, { useMemo, useState, useEffect } from 'react';
import { isAcpWorkCategory } from '../utils/presetUtils';
import { Plus, Trash2, Eye, EyeOff, RotateCcw, Layers, FileText } from 'lucide-react';
import { numberToIndianRupeesWords, getQuotationLineItems, getTransportationCharges } from '../utils/productUtils';
import { formatIndianDate } from '../utils/dateUtils';
import { useDialog } from '../context/DialogContext';
import ImagePreviewModal from './ImagePreviewModal';

export default function ClientQuotationDocument({ quoteData = {}, updateQuoteData, editMode = false }) {
  const { confirm } = useDialog();
  const [previewImage, setPreviewImage] = useState(null);
  const [editingSubtotal, setEditingSubtotal] = useState(null);
  const rawOptions = Array.isArray(quoteData.options) && quoteData.options.length > 0
    ? quoteData.options
    : null;

  const hasMultipleOptions = Boolean(rawOptions && rawOptions.length > 1);

  // View Mode: 'combined' (stacked multi-option) or 'single' (individual option view)
  const isCombinedMode = Boolean(
    hasMultipleOptions &&
    (quoteData.optionsViewMode === 'combined' || quoteData.optionsViewMode === 'all' || quoteData.optionsViewMode !== 'single')
  );

  const activeIndex = typeof quoteData.activeOptionIndex === 'number' ? quoteData.activeOptionIndex : 0;

  const products = Array.isArray(quoteData.products) && quoteData.products.length > 0
    ? quoteData.products
    : [quoteData];

  // Line items for the quotation table: validated against active option's products
  const displayLineItems = useMemo(() => {
    return getQuotationLineItems(quoteData);
  }, [quoteData]);

  // Overall sums across all quotation line items
  const tableItemsSubtotal = useMemo(() => {
    return displayLineItems.reduce((acc, p) => acc + (parseFloat(p.amount) || 0), 0);
  }, [displayLineItems]);

  const overallRoundedTotal = quoteData.custom_rounded_total !== undefined && quoteData.custom_rounded_total !== null && quoteData.custom_rounded_total !== '' && parseFloat(quoteData.custom_rounded_total) > 0
    ? parseFloat(quoteData.custom_rounded_total) || 0
    : (displayLineItems.length > 0 ? tableItemsSubtotal : (parseFloat(quoteData.rounded_total) || Math.round(parseFloat(quoteData.grand_total) || 0)));

  const isTaxEnabled = quoteData.include_tax !== undefined
    ? Boolean(quoteData.include_tax)
    : (quoteData.tax_enabled !== undefined
        ? Boolean(quoteData.tax_enabled)
        : (quoteData.hide_tax ? false : (quoteData.gst_percent !== 0)));

  const showSubtotal = quoteData.show_subtotal !== false;
  const transportationTotal = getTransportationCharges(quoteData);
  const taxableTotal = Math.max(0, overallRoundedTotal - transportationTotal);
  const gstPercent = quoteData.gst_percent !== undefined ? parseFloat(quoteData.gst_percent) : 18;
  const gstAmount = !isTaxEnabled
    ? 0
    : (quoteData.gst_amount !== undefined && quoteData._customGstAmount
        ? parseFloat(quoteData.gst_amount)
        : Math.round(taxableTotal * (gstPercent / 100)));

  const taxPrefix = quoteData.tax_prefix !== undefined ? quoteData.tax_prefix : 'ADD';
  const taxLabel = quoteData.tax_label !== undefined ? quoteData.tax_label : 'GST';

  const customAdjustments = Array.isArray(quoteData.custom_adjustments) ? quoteData.custom_adjustments : [];
  const adjustmentsTotal = customAdjustments.reduce((sum, adj) => {
    const amt = parseFloat(adj.amount) || 0;
    return adj.type === 'subtract' ? sum - amt : sum + amt;
  }, 0);

  const totalWithGst = overallRoundedTotal + gstAmount + adjustmentsTotal;
  const autoAmountInWords = numberToIndianRupeesWords(totalWithGst);
  const displayAmountInWords = quoteData.amount_in_words || autoAmountInWords;

  // Pre-calculate full data for all options when in Combined Mode
  const combinedOptionsData = useMemo(() => {
    if (!rawOptions) return [];

    return rawOptions.map((opt, optIdx) => {
      const isCurrentActive = optIdx === activeIndex;
      const optProducts = (isCurrentActive && Array.isArray(quoteData.products) && quoteData.products.length > 0)
        ? quoteData.products
        : (Array.isArray(opt.products) && opt.products.length > 0 ? opt.products : []);

      const optLineItems = getQuotationLineItems({
        ...quoteData,
        ...opt,
        products: optProducts,
        quotation_line_items: (isCurrentActive ? quoteData.quotation_line_items : opt.quotation_line_items) || null
      });

      const rawSubtotal = optLineItems.reduce((acc, p) => acc + (parseFloat(p.amount) || 0), 0);
      const optRoundedTotal = (opt.custom_rounded_total !== undefined && opt.custom_rounded_total !== null && opt.custom_rounded_total !== '' && parseFloat(opt.custom_rounded_total) > 0)
        ? parseFloat(opt.custom_rounded_total)
        : (isCurrentActive && quoteData.custom_rounded_total ? parseFloat(quoteData.custom_rounded_total) : (rawSubtotal || parseFloat(opt.rounded_total) || 0));

      const effectiveSubtotal = optRoundedTotal > 0 ? optRoundedTotal : rawSubtotal;

      const optIsTaxEnabled = opt.include_tax !== undefined
        ? Boolean(opt.include_tax)
        : isTaxEnabled;

      const optTransportTotal = getTransportationCharges(opt);
      const optTaxable = Math.max(0, effectiveSubtotal - optTransportTotal);

      const optGstAmount = !optIsTaxEnabled
        ? 0
        : (opt.gst_amount !== undefined && opt._customGstAmount
            ? parseFloat(opt.gst_amount)
            : Math.round(optTaxable * (gstPercent / 100)));

      const optAdjustments = Array.isArray(opt.custom_adjustments) ? opt.custom_adjustments : customAdjustments;
      const optAdjustmentsTotal = optAdjustments.reduce((sum, adj) => {
        const amt = parseFloat(adj.amount) || 0;
        return adj.type === 'subtract' ? sum - amt : sum + amt;
      }, 0);

      const optTotalWithGst = effectiveSubtotal + optGstAmount + optAdjustmentsTotal;
      const optAmountInWords = opt.amount_in_words || numberToIndianRupeesWords(optTotalWithGst);

      // Mockup image for visual proofs
      const primaryProd = optProducts.find(p => !isAcpWorkCategory(p.category || quoteData.category) && (p.images?.signage || p.mockup_image));
      const mockupImg = primaryProd ? (primaryProd.images?.signage || primaryProd.mockup_image) : null;
      const mainTitle = primaryProd?.title || optLineItems[0]?.title || `Product 1`;
      const proofLabel = `${(opt.title || `OPTION ${optIdx + 1}`).toUpperCase()} : ${mainTitle.toUpperCase()}`;

      return {
        id: opt.id || `opt_${optIdx + 1}`,
        option_key: opt.option_key || `Option ${optIdx + 1}`,
        title: (opt.title || `Option ${optIdx + 1}`).toUpperCase(),
        products: optProducts,
        lineItems: optLineItems,
        subtotal: effectiveSubtotal,
        isTaxEnabled: optIsTaxEnabled,
        gstAmount: optGstAmount,
        totalWithGst: optTotalWithGst,
        amountInWords: optAmountInWords,
        mockupImage: mockupImg,
        proofLabel
      };
    });
  }, [rawOptions, quoteData, activeIndex, isTaxEnabled, gstPercent, customAdjustments]);

  // Combined mode line item update handler
  const handleCombinedLineItemChange = (optIdx, itemIdx, field, value) => {
    if (!updateQuoteData || !rawOptions) return;
    const targetOpt = rawOptions[optIdx];
    if (!targetOpt) return;

    const optData = combinedOptionsData[optIdx];
    const currentItems = optData?.lineItems || [];
    if (!currentItems[itemIdx]) return;

    const updatedLineItems = currentItems.map((it, i) => {
      if (i !== itemIdx) return it;
      const copy = { ...it, [field]: value };

      if (field === 'specification' && copy.show_specification === undefined) {
        copy.show_specification = true;
      }

      if (field === 'quantity') {
        const q = value === '' ? '' : (parseFloat(value) || 0);
        const r = copy.rate === '' ? 0 : (parseFloat(copy.rate) || 0);
        copy.quantity = q;
        if (q !== '') copy.amount = Math.round((parseFloat(q) || 0) * r);
      } else if (field === 'rate') {
        const q = copy.quantity === '' ? 1 : (parseFloat(copy.quantity) || 1);
        const r = value === '' ? '' : (parseFloat(value) || 0);
        copy.rate = r;
        if (r !== '') copy.amount = Math.round(q * (parseFloat(r) || 0));
      } else if (field === 'amount') {
        const q = copy.quantity === '' ? 1 : (parseFloat(copy.quantity) || 1);
        const amt = value === '' ? '' : (parseFloat(value) || 0);
        copy.amount = amt;
        if (amt !== '') copy.rate = q > 0 ? Number(((parseFloat(amt) || 0) / q).toFixed(2)) : (parseFloat(amt) || 0);
      }

      return copy;
    });

    const newSubtotal = updatedLineItems.reduce((acc, it) => acc + (parseFloat(it.amount) || 0), 0);
    const optTransportAmt = getTransportationCharges({ ...targetOpt, quotation_line_items: updatedLineItems });
    const optTaxable = Math.max(0, newSubtotal - optTransportAmt);
    const newGst = isTaxEnabled ? Math.round(optTaxable * (gstPercent / 100)) : 0;
    const optAdjustments = Array.isArray(targetOpt.custom_adjustments) ? targetOpt.custom_adjustments : [];
    const optAdjTotal = optAdjustments.reduce((sum, adj) => {
      const amt = parseFloat(adj.amount) || 0;
      return adj.type === 'subtract' ? sum - amt : sum + amt;
    }, 0);
    const newGrandTotal = newSubtotal + newGst + optAdjTotal;

    const editedLine = updatedLineItems[itemIdx];
    let updatedOptProducts = targetOpt.products;
    if (Array.isArray(updatedOptProducts) && editedLine && typeof editedLine.original_index === 'number' && updatedOptProducts[editedLine.original_index] && !editedLine.is_frame_product) {
      updatedOptProducts = updatedOptProducts.map((p, pIdx) => pIdx === editedLine.original_index ? { ...p, [field]: value } : p);
    }

    const updatedOptions = rawOptions.map((opt, oIdx) => {
      if (oIdx === optIdx) {
        return {
          ...opt,
          quotation_line_items: updatedLineItems,
          products: updatedOptProducts || opt.products,
          rounded_total: newSubtotal,
          custom_rounded_total: newSubtotal,
          grand_total: newGrandTotal
        };
      }
      return opt;
    });

    if (optIdx === activeIndex) {
      updateQuoteData({
        options: updatedOptions,
        quotation_line_items: updatedLineItems,
        products: updatedOptProducts || quoteData.products,
        ...(itemIdx === 0 && (field === 'specification' || field === 'show_specification') ? { [field]: value } : {}),
        rounded_total: newSubtotal,
        custom_rounded_total: newSubtotal,
        gst_amount: newGst,
        grand_total: newGrandTotal,
        grand_total_with_tax: newGrandTotal
      });
    } else {
      updateQuoteData({
        options: updatedOptions
      });
    }
  };

  const handleCombinedAddSpecification = (optIdx, itemIdx) => {
    if (!updateQuoteData || !rawOptions) return;
    const targetOpt = rawOptions[optIdx];
    if (!targetOpt) return;

    const optData = combinedOptionsData[optIdx];
    const currentItems = optData?.lineItems || [];
    const targetItem = currentItems[itemIdx];
    if (!targetItem) return;

    const updatedLineItems = currentItems.map((it, i) =>
      i === itemIdx ? { ...it, specification: it.specification || '', show_specification: true } : it
    );

    let updatedOptProducts = targetOpt.products;
    if (Array.isArray(updatedOptProducts) && typeof targetItem.original_index === 'number' && updatedOptProducts[targetItem.original_index] && !targetItem.is_frame_product) {
      updatedOptProducts = updatedOptProducts.map((p, pIdx) =>
        pIdx === targetItem.original_index ? { ...p, specification: p.specification || '', show_specification: true } : p
      );
    }

    const updatedOptions = rawOptions.map((opt, oIdx) => {
      if (oIdx === optIdx) {
        return {
          ...opt,
          quotation_line_items: updatedLineItems,
          products: updatedOptProducts || opt.products
        };
      }
      return opt;
    });

    if (optIdx === activeIndex) {
      updateQuoteData({
        options: updatedOptions,
        quotation_line_items: updatedLineItems,
        products: updatedOptProducts || quoteData.products,
        ...(itemIdx === 0 ? { specification: targetItem.specification || '', show_specification: true } : {})
      });
    } else {
      updateQuoteData({
        options: updatedOptions
      });
    }
  };

  const handleCombinedToggleShowSpecification = (optIdx, itemIdx) => {
    if (!updateQuoteData || !rawOptions) return;
    const targetOpt = rawOptions[optIdx];
    if (!targetOpt) return;

    const optData = combinedOptionsData[optIdx];
    const currentItems = optData?.lineItems || [];
    const targetItem = currentItems[itemIdx];
    if (!targetItem) return;

    const nextShow = targetItem.show_specification !== true;
    const updatedLineItems = currentItems.map((it, i) =>
      i === itemIdx ? { ...it, show_specification: nextShow } : it
    );

    let updatedOptProducts = targetOpt.products;
    if (Array.isArray(updatedOptProducts) && typeof targetItem.original_index === 'number' && updatedOptProducts[targetItem.original_index] && !targetItem.is_frame_product) {
      updatedOptProducts = updatedOptProducts.map((p, pIdx) =>
        pIdx === targetItem.original_index ? { ...p, show_specification: nextShow } : p
      );
    }

    const updatedOptions = rawOptions.map((opt, oIdx) => {
      if (oIdx === optIdx) {
        return {
          ...opt,
          quotation_line_items: updatedLineItems,
          products: updatedOptProducts || opt.products
        };
      }
      return opt;
    });

    if (optIdx === activeIndex) {
      updateQuoteData({
        options: updatedOptions,
        quotation_line_items: updatedLineItems,
        products: updatedOptProducts || quoteData.products,
        ...(itemIdx === 0 ? { show_specification: nextShow } : {})
      });
    } else {
      updateQuoteData({
        options: updatedOptions
      });
    }
  };

  const handleCombinedDeleteSpecification = (optIdx, itemIdx) => {
    if (!updateQuoteData || !rawOptions) return;
    const targetOpt = rawOptions[optIdx];
    if (!targetOpt) return;

    const optData = combinedOptionsData[optIdx];
    const currentItems = optData?.lineItems || [];
    const targetItem = currentItems[itemIdx];
    if (!targetItem) return;

    const updatedLineItems = currentItems.map((it, i) =>
      i === itemIdx ? { ...it, specification: '', show_specification: false } : it
    );

    let updatedOptProducts = targetOpt.products;
    if (Array.isArray(updatedOptProducts) && typeof targetItem.original_index === 'number' && updatedOptProducts[targetItem.original_index] && !targetItem.is_frame_product) {
      updatedOptProducts = updatedOptProducts.map((p, pIdx) =>
        pIdx === targetItem.original_index ? { ...p, specification: '', show_specification: false } : p
      );
    }

    const updatedOptions = rawOptions.map((opt, oIdx) => {
      if (oIdx === optIdx) {
        return {
          ...opt,
          quotation_line_items: updatedLineItems,
          products: updatedOptProducts || opt.products
        };
      }
      return opt;
    });

    if (optIdx === activeIndex) {
      updateQuoteData({
        options: updatedOptions,
        quotation_line_items: updatedLineItems,
        products: updatedOptProducts || quoteData.products,
        ...(itemIdx === 0 ? { specification: '', show_specification: false } : {})
      });
    } else {
      updateQuoteData({
        options: updatedOptions
      });
    }
  };

  const handleCombinedDeleteLineItem = (optIdx, itemIdx) => {
    if (!updateQuoteData || !rawOptions) return;
    const targetOpt = rawOptions[optIdx];
    const optData = combinedOptionsData[optIdx];
    const currentItems = optData?.lineItems || [];
    if (currentItems.length <= 1) return;

    const updatedLineItems = currentItems.filter((_, i) => i !== itemIdx);
    const newSubtotal = updatedLineItems.reduce((acc, it) => acc + (parseFloat(it.amount) || 0), 0);
    const optTransportAmt = getTransportationCharges({ ...targetOpt, quotation_line_items: updatedLineItems });
    const optTaxable = Math.max(0, newSubtotal - optTransportAmt);
    const newGst = isTaxEnabled ? Math.round(optTaxable * (gstPercent / 100)) : 0;
    const optAdjustments = Array.isArray(targetOpt.custom_adjustments) ? targetOpt.custom_adjustments : [];
    const optAdjTotal = optAdjustments.reduce((sum, adj) => {
      const amt = parseFloat(adj.amount) || 0;
      return adj.type === 'subtract' ? sum - amt : sum + amt;
    }, 0);
    const newGrandTotal = newSubtotal + newGst + optAdjTotal;

    const updatedOptions = rawOptions.map((opt, oIdx) => {
      if (oIdx === optIdx) {
        return {
          ...opt,
          quotation_line_items: updatedLineItems,
          rounded_total: newSubtotal,
          custom_rounded_total: newSubtotal,
          grand_total: newGrandTotal
        };
      }
      return opt;
    });

    if (optIdx === activeIndex) {
      updateQuoteData({
        options: updatedOptions,
        quotation_line_items: updatedLineItems,
        rounded_total: newSubtotal,
        custom_rounded_total: newSubtotal,
        gst_amount: newGst,
        grand_total: newGrandTotal
      });
    } else {
      updateQuoteData({ options: updatedOptions });
    }
  };

  const defaultTerms = [
    "The above mentioned rate is exclusive of all taxes.",
    "Any additional work, change in the specification, area, scope etc. shall be mutually discussed and agreed.",
    "Purchase Order/ Work Order to be issued before the commencement of the works.",
    "80% of the BOQ value as advance, to be released along with the Purchase Order/ Work Order. Balance 20% to be released immediately after the site erection.",
    "Payments to be transferred to:- Account # 125003970057 , IFSC Code- CNRB0000722, Canara Bank Thodupuzha.",
    "Unloading Charges for trade union persons needs to be settled directly by Client."
  ];

  const terms = Array.isArray(quoteData.terms) && quoteData.terms.length > 0
    ? quoteData.terms
    : (typeof quoteData.terms_conditions === 'string' && quoteData.terms_conditions.startsWith('[')
        ? (() => { try { return JSON.parse(quoteData.terms_conditions); } catch(e) { return defaultTerms; } })()
        : defaultTerms);

  const syncWithActiveOption = (updates) => {
    if (!rawOptions) return updates;
    const updatedOptions = rawOptions.map((opt, oIdx) => {
      if (oIdx === activeIndex) {
        return {
          ...opt,
          ...updates
        };
      }
      return opt;
    });
    return {
      ...updates,
      options: updatedOptions
    };
  };

  const handleApplySubtotal = () => {
    if (editingSubtotal === null) return;
    const trimmed = String(editingSubtotal).trim();
    if (trimmed === '') {
      setEditingSubtotal(null);
      return;
    }
    const val = parseFloat(trimmed);
    if (isNaN(val) || val < 0) {
      setEditingSubtotal(null);
      return;
    }
    const transportAmt = getTransportationCharges(quoteData);
    const taxableVal = Math.max(0, val - transportAmt);
    const newGst = isTaxEnabled ? Math.round(taxableVal * (gstPercent / 100)) : 0;
    const newGrand = val + newGst + adjustmentsTotal;

    updateQuoteData(syncWithActiveOption({
      custom_rounded_total: val,
      rounded_total: val,
      gst_amount: newGst,
      grand_total: newGrand,
      grand_total_with_tax: newGrand
    }));
    setEditingSubtotal(null);
  };

  const handleAddRoundOff = () => {
    if (!updateQuoteData) return;
    const nonRoundOffAdjs = customAdjustments.filter(a => !a.label?.toLowerCase().includes('round off'));
    const nonRoundOffTotal = nonRoundOffAdjs.reduce((sum, adj) => {
      const amt = parseFloat(adj.amount) || 0;
      return adj.type === 'subtract' ? sum - amt : sum + amt;
    }, 0);
    const base = overallRoundedTotal + gstAmount + nonRoundOffTotal;
    const rounded = Math.round(base);
    const diff = Math.round((rounded - base) * 100) / 100;

    const newId = `adj_${Date.now()}`;
    const roundOffAdj = {
      id: newId,
      label: 'Round Off',
      type: diff < 0 ? 'subtract' : 'add',
      amount: Math.abs(diff) > 0 ? Math.abs(diff) : ''
    };

    const updatedAdjs = [...nonRoundOffAdjs, roundOffAdj];
    const newAdjTotal = updatedAdjs.reduce((sum, adj) => {
      const amt = parseFloat(adj.amount) || 0;
      return adj.type === 'subtract' ? sum - amt : sum + amt;
    }, 0);

    updateQuoteData(syncWithActiveOption({
      custom_adjustments: updatedAdjs,
      grand_total: overallRoundedTotal + gstAmount + newAdjTotal,
      grand_total_with_tax: overallRoundedTotal + gstAmount + newAdjTotal
    }));

    setTimeout(() => {
      const el = document.getElementById(`adj-input-${newId}`);
      if (el) {
        el.focus();
        el.select();
      }
    }, 60);
  };

  const handleInputKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === 'Escape') {
      e.preventDefault();
      e.target.blur();
    }
  };

  const handleMetaChange = (field, value) => {
    if (!updateQuoteData) return;
    updateQuoteData(syncWithActiveOption({ [field]: value }));
  };

  const handleLineItemChange = (index, field, value) => {
    if (!updateQuoteData) return;
    const currentItems = displayLineItems;
    if (!currentItems[index]) return;

    const updatedLineItems = currentItems.map((it, i) => {
      if (i !== index) return it;
      const copy = { ...it, [field]: value };

      if (field === 'specification' && copy.show_specification === undefined) {
        copy.show_specification = true;
      }

      if (field === 'quantity') {
        const q = value === '' ? '' : (parseFloat(value) || 0);
        const r = copy.rate === '' ? 0 : (parseFloat(copy.rate) || 0);
        copy.quantity = q;
        if (q !== '') {
          copy.amount = Math.round((parseFloat(q) || 0) * r);
        }
      } else if (field === 'rate') {
        const q = copy.quantity === '' ? 1 : (parseFloat(copy.quantity) || 1);
        const r = value === '' ? '' : (parseFloat(value) || 0);
        copy.rate = r;
        if (r !== '') {
          copy.amount = Math.round(q * (parseFloat(r) || 0));
        }
      } else if (field === 'amount') {
        const q = copy.quantity === '' ? 1 : (parseFloat(copy.quantity) || 1);
        const amt = value === '' ? '' : (parseFloat(value) || 0);
        copy.amount = amt;
        if (amt !== '') {
          copy.rate = q > 0 ? Number(((parseFloat(amt) || 0) / q).toFixed(2)) : (parseFloat(amt) || 0);
        }
      }

      return copy;
    });

    const newSubtotal = updatedLineItems.reduce((acc, it) => acc + (parseFloat(it.amount) || 0), 0);
    const transportAmt = getTransportationCharges({ ...quoteData, quotation_line_items: updatedLineItems });
    const taxableVal = Math.max(0, newSubtotal - transportAmt);
    const newGst = isTaxEnabled ? Math.round(taxableVal * (gstPercent / 100)) : 0;
    const newGrandTotal = newSubtotal + newGst + adjustmentsTotal;

    // Sync product title or specification with original product if this line item corresponds to it
    let updatedProducts = products;
    const editedLine = updatedLineItems[index];
    if ((field === 'title' || field === 'specification' || field === 'show_specification') && editedLine && typeof editedLine.original_index === 'number' && products[editedLine.original_index] && !editedLine.is_frame_product) {
      updatedProducts = products.map((p, pIdx) => pIdx === editedLine.original_index ? { ...p, [field]: value } : p);
    }

    const extraRootSync = {};
    if (index === 0 && (field === 'specification' || field === 'show_specification')) {
      extraRootSync[field] = value;
    }

    updateQuoteData(syncWithActiveOption({
      quotation_line_items: updatedLineItems,
      products: updatedProducts,
      ...extraRootSync,
      rounded_total: newSubtotal,
      custom_rounded_total: newSubtotal,
      gst_amount: newGst,
      grand_total: newGrandTotal,
      grand_total_with_tax: newGrandTotal
    }));
  };

  const handleAddSpecification = (index) => {
    if (!updateQuoteData) return;
    const currentItems = [...displayLineItems];
    const targetItem = currentItems[index];
    if (!targetItem) return;

    const updatedLineItems = currentItems.map((it, i) =>
      i === index ? { ...it, specification: it.specification || '', show_specification: true } : it
    );

    let updatedProducts = products;
    if (typeof targetItem.original_index === 'number' && products[targetItem.original_index] && !targetItem.is_frame_product) {
      updatedProducts = products.map((p, pIdx) =>
        pIdx === targetItem.original_index ? { ...p, specification: p.specification || '', show_specification: true } : p
      );
    }

    const extraRootSync = {};
    if (index === 0) {
      extraRootSync.specification = targetItem.specification || '';
      extraRootSync.show_specification = true;
    }

    updateQuoteData(syncWithActiveOption({
      quotation_line_items: updatedLineItems,
      products: updatedProducts,
      ...extraRootSync
    }));
  };

  const handleToggleShowSpecification = (index) => {
    if (!updateQuoteData) return;
    const currentItems = [...displayLineItems];
    const targetItem = currentItems[index];
    if (!targetItem) return;

    const nextShow = targetItem.show_specification !== true;
    const updatedLineItems = currentItems.map((it, i) =>
      i === index ? { ...it, show_specification: nextShow } : it
    );

    let updatedProducts = products;
    if (typeof targetItem.original_index === 'number' && products[targetItem.original_index] && !targetItem.is_frame_product) {
      updatedProducts = products.map((p, pIdx) =>
        pIdx === targetItem.original_index ? { ...p, show_specification: nextShow } : p
      );
    }

    const extraRootSync = {};
    if (index === 0) {
      extraRootSync.show_specification = nextShow;
    }

    updateQuoteData(syncWithActiveOption({
      quotation_line_items: updatedLineItems,
      products: updatedProducts,
      ...extraRootSync
    }));
  };

  const handleDeleteSpecification = (index) => {
    if (!updateQuoteData) return;
    const currentItems = [...displayLineItems];
    const targetItem = currentItems[index];
    if (!targetItem) return;

    const updatedLineItems = currentItems.map((it, i) =>
      i === index ? { ...it, specification: '', show_specification: false } : it
    );

    let updatedProducts = products;
    if (typeof targetItem.original_index === 'number' && products[targetItem.original_index] && !targetItem.is_frame_product) {
      updatedProducts = products.map((p, pIdx) =>
        pIdx === targetItem.original_index ? { ...p, specification: '', show_specification: false } : p
      );
    }

    const extraRootSync = {};
    if (index === 0) {
      extraRootSync.specification = '';
      extraRootSync.show_specification = false;
    }

    updateQuoteData(syncWithActiveOption({
      quotation_line_items: updatedLineItems,
      products: updatedProducts,
      ...extraRootSync
    }));
  };

  const allSpecsStatus = useMemo(() => {
    let itemsToCheck = [];
    if (isCombinedMode && combinedOptionsData.length > 0) {
      combinedOptionsData.forEach(opt => {
        if (Array.isArray(opt.lineItems)) {
          itemsToCheck.push(...opt.lineItems);
        }
      });
    } else {
      itemsToCheck = displayLineItems || [];
    }

    const itemsWithSpec = itemsToCheck.filter(it => (it.specification && String(it.specification).trim()) || it.show_specification === true);
    if (itemsWithSpec.length === 0) {
      return { allVisible: false, allHidden: false, hasSpecs: false };
    }
    const allVisible = itemsWithSpec.every(it => it.show_specification === true);
    const allHidden = itemsWithSpec.every(it => it.show_specification !== true);
    return { allVisible, allHidden, hasSpecs: true };
  }, [isCombinedMode, combinedOptionsData, displayLineItems]);

  const handleToggleAllSpecifications = (show) => {
    if (!updateQuoteData) return;

    if (isCombinedMode && rawOptions) {
      const updatedOptions = rawOptions.map((opt, oIdx) => {
        const optData = combinedOptionsData[oIdx];
        const currentItems = optData?.lineItems || [];
        const updatedLineItems = currentItems.map(it => ({
          ...it,
          show_specification: show
        }));

        let updatedOptProducts = opt.products;
        if (Array.isArray(updatedOptProducts)) {
          updatedOptProducts = updatedOptProducts.map(p => ({
            ...p,
            show_specification: show
          }));
        }

        return {
          ...opt,
          quotation_line_items: updatedLineItems,
          products: updatedOptProducts || opt.products
        };
      });

      const activeOptData = combinedOptionsData[activeIndex];
      const activeLineItems = (activeOptData?.lineItems || []).map(it => ({
        ...it,
        show_specification: show
      }));

      let updatedQuoteProducts = quoteData.products;
      if (Array.isArray(updatedQuoteProducts)) {
        updatedQuoteProducts = updatedQuoteProducts.map(p => ({
          ...p,
          show_specification: show
        }));
      }

      updateQuoteData({
        options: updatedOptions,
        quotation_line_items: activeLineItems,
        products: updatedQuoteProducts,
        show_specification: show
      });
    } else {
      const currentItems = displayLineItems;
      const updatedLineItems = currentItems.map(it => ({
        ...it,
        show_specification: show
      }));

      let updatedProducts = products;
      if (Array.isArray(updatedProducts)) {
        updatedProducts = updatedProducts.map(p => ({
          ...p,
          show_specification: show
        }));
      }

      updateQuoteData({
        quotation_line_items: updatedLineItems,
        products: updatedProducts,
        show_specification: show
      });
    }
  };

  const handleAddProduct = () => {
    if (!updateQuoteData) return;
    const newId = `custom_line_${Date.now()}`;
    const newItem = {
      id: newId,
      title: `PRODUCT ${displayLineItems.length + 1}`,
      specification: '',
      show_specification: false,
      units: 'LS',
      quantity: 1,
      rate: '',
      amount: '',
      is_manual: true,
      is_custom_item: true
    };
    const updatedLineItems = [...displayLineItems, newItem];
    const newSubtotal = updatedLineItems.reduce((acc, it) => acc + (parseFloat(it.amount) || 0), 0);
    const transportAmt = getTransportationCharges({ ...quoteData, quotation_line_items: updatedLineItems });
    const taxableVal = Math.max(0, newSubtotal - transportAmt);
    const newGst = isTaxEnabled ? Math.round(taxableVal * (gstPercent / 100)) : 0;
    const newGrandTotal = newSubtotal + newGst + adjustmentsTotal;

    updateQuoteData(syncWithActiveOption({
      quotation_line_items: updatedLineItems,
      rounded_total: newSubtotal,
      custom_rounded_total: newSubtotal,
      gst_amount: newGst,
      grand_total: newGrandTotal,
      grand_total_with_tax: newGrandTotal
    }));

    setTimeout(() => {
      const el = document.getElementById(`line-item-title-${newId}`);
      if (el) {
        el.focus();
        el.select();
      }
    }, 60);
  };

  const handleRemoveProduct = (index) => {
    if (!updateQuoteData || displayLineItems.length <= 1) return;
    const updatedLineItems = displayLineItems.filter((_, i) => i !== index);
    const newSubtotal = updatedLineItems.reduce((acc, it) => acc + (parseFloat(it.amount) || 0), 0);
    const transportAmt = getTransportationCharges({ ...quoteData, quotation_line_items: updatedLineItems });
    const taxableVal = Math.max(0, newSubtotal - transportAmt);
    const newGst = isTaxEnabled ? Math.round(taxableVal * (gstPercent / 100)) : 0;
    const newGrandTotal = newSubtotal + newGst + adjustmentsTotal;

    updateQuoteData(syncWithActiveOption({
      quotation_line_items: updatedLineItems,
      rounded_total: newSubtotal,
      custom_rounded_total: newSubtotal,
      gst_amount: newGst,
      grand_total: newGrandTotal,
      grand_total_with_tax: newGrandTotal
    }));
  };

  const handleResetLineItems = async () => {
    const isConfirmed = await confirm({
      title: 'Reset Quotation Table Items?',
      message: 'This will reset all quotation table items, discounts, and round-offs back to the auto-calculated product estimations.',
      confirmText: 'Reset Table',
      cancelText: 'Cancel',
      type: 'warning',
      icon: 'warning'
    });
    if (!isConfirmed) return;
    const base = getQuotationLineItems({ ...quoteData, quotation_line_items: undefined });
    const newSubtotal = base.reduce((acc, it) => acc + (parseFloat(it.amount) || 0), 0);
    const transportAmt = getTransportationCharges({ ...quoteData, quotation_line_items: base });
    const taxableVal = Math.max(0, newSubtotal - transportAmt);
    const newGst = isTaxEnabled ? Math.round(taxableVal * (gstPercent / 100)) : 0;
    const newGrandTotal = newSubtotal + newGst;

    updateQuoteData(syncWithActiveOption({
      quotation_line_items: base,
      custom_adjustments: [],
      custom_rounded_total: null,
      rounded_total: newSubtotal,
      gst_amount: newGst,
      grand_total: newGrandTotal,
      grand_total_with_tax: newGrandTotal,
      amount_in_words: undefined
    }));
  };

  const handleTermChange = (index, value) => {
    if (!updateQuoteData) return;
    const updated = [...terms];
    updated[index] = value;
    updateQuoteData({ terms: updated, terms_conditions: JSON.stringify(updated) });
  };

  const handleAddTerm = () => {
    if (!updateQuoteData) return;
    const newIdx = terms.length;
    const updated = [...terms, "New condition / note..."];
    updateQuoteData({ terms: updated, terms_conditions: JSON.stringify(updated) });
    setTimeout(() => {
      const el = document.getElementById(`term-input-${newIdx}`);
      if (el) {
        el.focus();
        el.select();
      }
    }, 60);
  };

  const handleRemoveTerm = (index) => {
    if (!updateQuoteData || terms.length <= 1) return;
    const updated = terms.filter((_, i) => i !== index);
    updateQuoteData({ terms: updated, terms_conditions: JSON.stringify(updated) });
  };

  const handleRemoveTax = () => {
    if (!updateQuoteData) return;
    updateQuoteData(syncWithActiveOption({
      include_tax: false,
      tax_enabled: false,
      hide_tax: true,
      gst_amount: 0,
      grand_total: overallRoundedTotal + adjustmentsTotal,
      grand_total_with_tax: overallRoundedTotal + adjustmentsTotal
    }));
  };

  const handleAddTax = () => {
    if (!updateQuoteData) return;
    const pct = quoteData.gst_percent !== undefined && quoteData.gst_percent > 0 ? parseFloat(quoteData.gst_percent) : 18;
    const transportAmt = getTransportationCharges(quoteData);
    const taxableVal = Math.max(0, overallRoundedTotal - transportAmt);
    const newGstAmt = Math.round(taxableVal * (pct / 100));
    updateQuoteData(syncWithActiveOption({
      include_tax: true,
      tax_enabled: true,
      hide_tax: false,
      gst_percent: pct,
      gst_amount: newGstAmt,
      grand_total: overallRoundedTotal + newGstAmt + adjustmentsTotal,
      grand_total_with_tax: overallRoundedTotal + newGstAmt + adjustmentsTotal
    }));
  };

  const handleGstChange = (newPercent) => {
    if (!updateQuoteData) return;
    const pct = parseFloat(newPercent) || 0;
    const isEnabled = pct > 0;
    const transportAmt = getTransportationCharges(quoteData);
    const taxableVal = Math.max(0, overallRoundedTotal - transportAmt);
    const newGstAmt = isEnabled ? Math.round(taxableVal * (pct / 100)) : 0;
    updateQuoteData(syncWithActiveOption({
      gst_percent: pct,
      gst_amount: newGstAmt,
      _customGstAmount: false,
      include_tax: isEnabled,
      tax_enabled: isEnabled,
      hide_tax: !isEnabled,
      grand_total: overallRoundedTotal + newGstAmt + adjustmentsTotal,
      grand_total_with_tax: overallRoundedTotal + newGstAmt + adjustmentsTotal
    }));
  };

  const handleAddAdjustment = () => {
    if (!updateQuoteData) return;
    const newId = `adj_${Date.now()}`;
    const newAdj = {
      id: newId,
      label: 'Special Discount',
      type: 'subtract',
      amount: ''
    };
    updateQuoteData(syncWithActiveOption({
      custom_adjustments: [...customAdjustments, newAdj]
    }));
    setTimeout(() => {
      const el = document.getElementById(`adj-input-${newId}`);
      if (el) {
        el.focus();
        el.select();
      }
    }, 60);
  };

  const handleUpdateAdjustment = (index, field, value) => {
    if (!updateQuoteData) return;
    const updated = customAdjustments.map((item, i) => {
      if (i !== index) return item;
      return { ...item, [field]: value };
    });
    const newAdjTotal = updated.reduce((sum, adj) => {
      const amt = parseFloat(adj.amount) || 0;
      return adj.type === 'subtract' ? sum - amt : sum + amt;
    }, 0);
    updateQuoteData(syncWithActiveOption({
      custom_adjustments: updated,
      grand_total: overallRoundedTotal + gstAmount + newAdjTotal,
      grand_total_with_tax: overallRoundedTotal + gstAmount + newAdjTotal
    }));
  };

  const handleRemoveAdjustment = (index) => {
    if (!updateQuoteData) return;
    const updated = customAdjustments.filter((_, i) => i !== index);
    const newAdjTotal = updated.reduce((sum, adj) => {
      const amt = parseFloat(adj.amount) || 0;
      return adj.type === 'subtract' ? sum - amt : sum + amt;
    }, 0);
    updateQuoteData(syncWithActiveOption({
      custom_adjustments: updated,
      grand_total: overallRoundedTotal + gstAmount + newAdjTotal,
      grand_total_with_tax: overallRoundedTotal + gstAmount + newAdjTotal
    }));
  };

  const handleSetMsRateMode = (mode) => {
    if (!updateQuoteData) return;
    const updatedQuote = {
      ...quoteData,
      ms_rate_mode: mode,
      quotation_line_items: null
    };

    if (Array.isArray(quoteData.options) && quoteData.options.length > 0) {
      updatedQuote.options = quoteData.options.map(opt => ({
        ...opt,
        ms_rate_mode: mode,
        quotation_line_items: null
      }));
    }

    const freshLineItems = getQuotationLineItems(updatedQuote);
    const newSubtotal = freshLineItems.reduce((acc, it) => acc + (parseFloat(it.amount) || 0), 0);
    const transportAmt = getTransportationCharges(updatedQuote);
    const taxableVal = Math.max(0, newSubtotal - transportAmt);
    const newGst = isTaxEnabled ? Math.round(taxableVal * (gstPercent / 100)) : 0;
    const newGrandTotal = newSubtotal + newGst + adjustmentsTotal;

    updateQuoteData({
      ...updatedQuote,
      quotation_line_items: freshLineItems,
      rounded_total: newSubtotal,
      custom_rounded_total: newSubtotal,
      gst_amount: newGst,
      grand_total: newGrandTotal,
      grand_total_with_tax: newGrandTotal
    });
  };

  useEffect(() => {
    if (!editMode) return;
    const handleGlobalKeyDown = (e) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const key = e.key.toLowerCase();
        if (key === 'd') {
          e.preventDefault();
          handleAddAdjustment();
        } else if (key === 'r') {
          e.preventDefault();
          handleAddRoundOff();
        } else if (key === 'p') {
          e.preventDefault();
          handleAddProduct();
        } else if (key === 't') {
          e.preventDefault();
          handleAddTerm();
        }
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [editMode, customAdjustments, overallRoundedTotal, gstAmount, displayLineItems, terms]);

  return (
    <div className="w-full flex flex-col items-center gap-3 font-['Plus_Jakarta_Sans',sans-serif]">
      {/* On-screen quick settings dock: MS Work rate mode & Specifications visibility (hidden in print & PDF export) */}
      <div className="w-[800px] max-w-full flex flex-col md:flex-row items-center justify-between gap-2.5 p-2 px-3.5 rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200/90 dark:border-slate-800 shadow-sm no-print">
        {/* MS Work Rate Option */}
        <div className="flex flex-wrap items-center justify-between w-full md:w-auto gap-2">
          <div className="flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-amber-500 shrink-0" />
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
              MS Work Rate:
            </span>
          </div>
          <div className="inline-flex p-0.5 rounded-2xl bg-slate-200/60 dark:bg-white/[0.06] border border-slate-300/60 dark:border-white/[0.08] shadow-inner">
            <button
              type="button"
              onClick={() => handleSetMsRateMode('separate')}
              className={`px-2.5 py-1 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${
                (quoteData.ms_rate_mode !== 'combined')
                  ? 'bg-white dark:bg-white/[0.14] text-slate-900 dark:text-white shadow-[0_2px_8px_rgba(0,0,0,0.08)] ring-1 ring-black/5 dark:ring-white/15 font-black'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
              }`}
              title="Display MS Work as a separate line item with its own rate and amount"
            >
              <span>Separate MS Work</span>
            </button>
            <button
              type="button"
              onClick={() => handleSetMsRateMode('combined')}
              className={`px-2.5 py-1 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${
                quoteData.ms_rate_mode === 'combined'
                  ? 'bg-white dark:bg-white/[0.14] text-slate-900 dark:text-white shadow-[0_2px_8px_rgba(0,0,0,0.08)] ring-1 ring-black/5 dark:ring-white/15 font-black'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
              }`}
              title="Display single combined rate including MS Work"
            >
              <span>Single Combined</span>
            </button>
          </div>
        </div>

        {/* Specifications Option */}
        <div className="flex flex-wrap items-center justify-between w-full md:w-auto gap-2 md:border-l md:border-slate-200 dark:md:border-slate-800 md:pl-3">
          <div className="flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-amber-500 shrink-0" />
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
              Specifications:
            </span>
          </div>
          <div className="inline-flex p-0.5 rounded-2xl bg-slate-200/60 dark:bg-white/[0.06] border border-slate-300/60 dark:border-white/[0.08] shadow-inner">
            <button
              type="button"
              onClick={() => handleToggleAllSpecifications(true)}
              className={`px-2.5 py-1 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${
                allSpecsStatus.allVisible
                  ? 'bg-white dark:bg-white/[0.14] text-slate-900 dark:text-white shadow-[0_2px_8px_rgba(0,0,0,0.08)] ring-1 ring-black/5 dark:ring-white/15 font-black'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
              }`}
              title="Unhide and show all specifications on client quotation view & exports"
            >
              <Eye className="w-3.5 h-3.5 text-amber-500" />
              <span>Show Specs</span>
            </button>
            <button
              type="button"
              onClick={() => handleToggleAllSpecifications(false)}
              className={`px-2.5 py-1 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${
                allSpecsStatus.allHidden
                  ? 'bg-white dark:bg-white/[0.14] text-slate-900 dark:text-white shadow-[0_2px_8px_rgba(0,0,0,0.08)] ring-1 ring-black/5 dark:ring-white/15 font-black'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
              }`}
              title="Hide all specifications from client quotation view & exports"
            >
              <EyeOff className="w-3.5 h-3.5 text-slate-400" />
              <span>Hide Specs</span>
            </button>
          </div>
        </div>
      </div>

      <div className="printable-area w-[800px] bg-white text-black p-5 space-y-3 font-['Plus_Jakarta_Sans',sans-serif]">
        
        {/* 1. HEADER BLOCK WITH TWO-COLOR VERTICAL STRIP (TOP BLACK, BOTTOM ORANGE) */}
        <div className="relative pr-4 pb-2 border-b border-transparent overflow-hidden">
          <div className="flex justify-between items-center">
            {/* Top Left Logo Image Asset */}
            <div className="flex items-center">
              <img
                src="/interext-logo.png"
                alt="Quotation & Estimation System Logo"
                className="h-14 w-auto object-contain"
              />
            </div>

            {/* Top Right Address Block */}
            <div className="text-right text-[10px] text-black leading-tight pr-1">
              <p className="font-bold text-black">Vengallor - Kolani Bypass Road, Manakkad P.O.</p>
              <p>Thodupuzha, Idukki District, Kerala Pin: 685608</p>
              <p className="font-mono text-[9.5px]">Mob: +91 4862 225 915 | +91 9562 112 224</p>
              <p className="font-mono text-[9.5px]">Web: www.interext.in | Email: info@interext.in</p>
            </div>
          </div>

          {/* FAR RIGHT TWO-COLOR VERTICAL ACCENT STRIP (TOP BLACK, BOTTOM ORANGE) */}
          <div className="absolute right-0 top-0 bottom-0 w-2.5 flex flex-col overflow-hidden">
            <div className="h-1/2 bg-black" />
            <div className="h-1/2 bg-[#EA580C]" />
          </div>
        </div>

        {/* 2. PEACH QUOTATION BANNER WITH SOLID BLACK BORDERS MATCHING TABLE ALIGNMENT */}
        <table className="pdf-avoid-break w-full border-collapse border border-black box-border" style={{ tableLayout: 'fixed', pageBreakInside: 'avoid', breakInside: 'avoid' }}>
          <tbody>
            <tr>
              <td
                className="w-full bg-[#F5D0A9] text-black text-center font-bold text-xs uppercase tracking-widest px-2"
                style={{
                  height: '28px',
                  lineHeight: '28px',
                  verticalAlign: 'middle',
                  padding: '0px',
                  margin: '0px',
                  textAlign: 'center'
                }}
              >
                {editMode ? (
                  <input
                    type="text"
                    value={quoteData.document_title !== undefined ? quoteData.document_title : 'QUOTATION'}
                    onChange={(e) => handleMetaChange('document_title', e.target.value)}
                    onKeyDown={handleInputKeyDown}
                    placeholder="DOCUMENT TITLE"
                    className="w-full bg-transparent text-black text-center font-black text-xs uppercase tracking-widest outline-none border-b border-dashed border-amber-600 focus:bg-white/80"
                  />
                ) : (
                  quoteData.document_title || 'QUOTATION'
                )}
              </td>
            </tr>
          </tbody>
        </table>

        {/* 3. CLIENT & SITE METADATA BLOCK WITH MATCHING BLACK BORDER */}
        <div className="w-full grid grid-cols-2 gap-4 text-[11px] font-bold border-b border-black pb-1.5 box-border">
          <div className="space-y-1">
            <p className="flex items-start gap-1.5">
              <span className="text-slate-700 font-normal min-w-[95px] shrink-0">CLIENT NAME : </span>
              {editMode ? (
                <input
                  type="text"
                  value={quoteData.client_name || ''}
                  onChange={(e) => handleMetaChange('client_name', e.target.value)}
                  onKeyDown={handleInputKeyDown}
                  placeholder="Enter client name..."
                  className="flex-1 px-1.5 py-0.5 uppercase text-black font-extrabold bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white text-[11px]"
                />
              ) : (
                <span className="uppercase text-black font-extrabold break-words flex-1 leading-snug">{quoteData.client_name || '-'}</span>
              )}
            </p>

            <p className="flex items-start gap-1.5">
              <span className="text-slate-700 font-normal min-w-[95px] shrink-0">SITE ADDRESS : </span>
              {editMode ? (
                <input
                  type="text"
                  value={quoteData.site_address || quoteData.place || ''}
                  onChange={(e) => {
                    handleMetaChange('site_address', e.target.value);
                    handleMetaChange('place', e.target.value);
                  }}
                  onKeyDown={handleInputKeyDown}
                  placeholder="Enter site address..."
                  className="flex-1 px-1.5 py-0.5 uppercase text-black bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white text-[11px]"
                />
              ) : (
                <span className="uppercase text-black break-words flex-1 leading-snug">{quoteData.site_address || quoteData.place || '-'}</span>
              )}
            </p>
          </div>

          <div className="text-right space-y-1">
            <p className="flex items-baseline justify-end gap-1.5">
              <span className="text-slate-700 font-normal shrink-0">DATE : </span>
              {editMode ? (
                <input
                  type="date"
                  value={quoteData.quote_date || new Date().toISOString().split('T')[0]}
                  onChange={(e) => handleMetaChange('quote_date', e.target.value)}
                  onKeyDown={handleInputKeyDown}
                  className="px-1.5 py-0.5 font-mono text-black bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white text-[11px]"
                />
              ) : (
                <span className="font-mono text-black">{formatIndianDate(quoteData.quote_date) || quoteData.quote_date || formatIndianDate(new Date())}</span>
              )}
            </p>

            <p className="flex items-baseline justify-end gap-1.5">
              <span className="text-slate-700 font-normal shrink-0">SITE ID : </span>
              {editMode ? (
                <input
                  type="text"
                  value={quoteData.site_id !== undefined ? quoteData.site_id : (quoteData.quote_id ? `IEPL/26-27/${quoteData.quote_id.split('-').pop()}` : '')}
                  onChange={(e) => handleMetaChange('site_id', e.target.value)}
                  onKeyDown={handleInputKeyDown}
                  placeholder="Site ID..."
                  className="px-1.5 py-0.5 font-mono text-black bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white text-[11px] text-right w-36"
                />
              ) : (
                <span className="font-mono text-black">{quoteData.site_id || (quoteData.quote_id ? `IEPL/26-27/${quoteData.quote_id.split('-').pop()}` : '-')}</span>
              )}
            </p>

            <p className="flex items-baseline justify-end gap-1.5">
              <span className="text-slate-700 font-normal shrink-0">Quot No : </span>
              {editMode ? (
                <input
                  type="text"
                  value={quoteData.quote_no !== undefined ? quoteData.quote_no : (quoteData.quote_id ? `${quoteData.quote_id.split('-').pop()}-V${quoteData.quote_version || 1}` : '')}
                  onChange={(e) => {
                    handleMetaChange('quote_no', e.target.value);
                  }}
                  onKeyDown={handleInputKeyDown}
                  placeholder="Quote No..."
                  className="px-1.5 py-0.5 font-mono text-black font-bold bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white text-[11px] text-right w-28"
                />
              ) : (
                <span className="font-mono text-black font-bold">{quoteData.quote_no || (quoteData.quote_id ? `${quoteData.quote_id.split('-').pop()}-V${quoteData.quote_version || 1}` : '-')}</span>
              )}
            </p>
          </div>
        </div>

        {/* 4. MAIN SPECIFICATIONS SECTION: COMBINED STACKED OPTIONS OR SINGLE OPTION */}
        {isCombinedMode ? (
          <div className="w-full space-y-4">
            {combinedOptionsData.map((optItem, optIdx) => (
              <div
                key={optItem.id || optIdx}
                className="pdf-avoid-break w-full border border-black overflow-hidden box-border shadow-xs"
                style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
              >
                {/* Soft Salmon/Peach Option Header Bar (#FAD4C0) */}
                <div
                  className="w-full bg-[#FAD4C0] text-black text-center font-bold text-xs uppercase tracking-widest px-2 border-b border-black select-none"
                  style={{
                    height: '26px',
                    lineHeight: '26px',
                    verticalAlign: 'middle',
                    textAlign: 'center'
                  }}
                >
                  {optItem.title}
                </div>

                {/* Option Line Items Table */}
                <table className="w-full text-left text-[10.5px] border-collapse table-fixed" style={{ tableLayout: 'fixed' }}>
                  <thead>
                    <tr className="bg-[#0F2C59] text-white font-bold text-[10px] uppercase border-b border-black">
                      <th className="p-1.5 w-10 text-center border-r border-slate-600 align-middle" style={{ width: '40px', verticalAlign: 'middle' }}>Sl No</th>
                      <th className="p-1.5 border-r border-slate-600 align-middle" style={{ verticalAlign: 'middle' }}>Description</th>
                      <th className="p-1.5 w-14 text-center border-r border-slate-600 align-middle" style={{ width: '56px', verticalAlign: 'middle' }}>Units</th>
                      <th className="p-1.5 w-16 text-center border-r border-slate-600 align-middle" style={{ width: '64px', verticalAlign: 'middle' }}>Quantity</th>
                      <th className="p-1.5 w-24 text-right border-r border-slate-600 align-middle" style={{ width: '92px', verticalAlign: 'middle' }}>Rate (₹)</th>
                      <th className="p-1.5 w-28 text-right align-middle" style={{ width: '108px', verticalAlign: 'middle' }}>Amount (₹)</th>
                      {editMode && (
                        <th className="p-1.5 w-8 text-center bg-slate-800 text-amber-300 align-middle no-print" style={{ width: '32px', verticalAlign: 'middle' }}>
                          ✕
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black text-black font-normal">
                    {optItem.lineItems.map((prod, idx) => {
                      const qty = parseFloat(prod.quantity !== undefined ? prod.quantity : 1) || 1;
                      const rate = parseFloat(prod.rate !== undefined ? prod.rate : 0) || 0;
                      const amount = parseFloat(prod.amount !== undefined ? prod.amount : (qty * rate)) || 0;

                      return (
                        <tr key={prod.id || idx}>
                          <td className="p-2 text-center font-bold font-mono border-r border-black align-middle" style={{ verticalAlign: 'middle' }}>
                            {idx + 1}
                          </td>
                          <td className="p-2 border-r border-black align-middle" style={{ verticalAlign: 'middle', wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                            {editMode ? (
                              <div className="space-y-1.5 w-full">
                                <input
                                  id={`comb-title-${optIdx}-${idx}`}
                                  type="text"
                                  value={prod.title || ''}
                                  onChange={(e) => handleCombinedLineItemChange(optIdx, idx, 'title', e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      document.getElementById(`comb-qty-${optIdx}-${idx}`)?.focus();
                                    } else if (e.key === 'Escape') {
                                      e.target.blur();
                                    }
                                  }}
                                  placeholder={`PRODUCT ${idx + 1}`}
                                  className="w-full box-border px-1.5 py-0.5 font-bold text-xs uppercase text-black bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                                />
                                {(prod.show_specification === true || (prod.specification !== undefined && prod.specification !== null && prod.specification !== '')) ? (
                                  <div className="space-y-1 w-full">
                                    <div className={`flex items-start gap-1 w-full p-1 rounded border border-dashed transition-all ${prod.show_specification === true ? 'bg-amber-50/70 border-amber-300' : 'bg-slate-100/90 border-slate-300 opacity-80'}`}>
                                      <textarea
                                        value={prod.specification || ''}
                                        onChange={(e) => handleCombinedLineItemChange(optIdx, idx, 'specification', e.target.value)}
                                        placeholder="Enter specification / sub-description..."
                                        rows={2}
                                        autoFocus={prod.show_specification === true && !prod.specification}
                                        className={`w-full min-w-0 box-border px-1.5 py-0.5 text-[10.5px] rounded outline-none resize-y font-normal bg-transparent ${prod.show_specification === true ? 'text-slate-800' : 'text-slate-500 italic'}`}
                                        style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}
                                      />
                                      <div className="flex flex-col items-center gap-1 shrink-0 pt-0.5">
                                        <button
                                          type="button"
                                          onClick={() => handleCombinedToggleShowSpecification(optIdx, idx)}
                                          title={prod.show_specification === true ? "Hide specification from client quotation view & exports" : "Show specification on client quotation view & exports"}
                                          className={`p-1 rounded transition-colors cursor-pointer ${prod.show_specification === true ? 'text-amber-600 hover:text-amber-800 hover:bg-amber-50' : 'text-slate-400 hover:text-slate-600 hover:bg-slate-200'}`}
                                        >
                                          {prod.show_specification === true ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleCombinedDeleteSpecification(optIdx, idx)}
                                          title="Delete specification"
                                          className="p-1 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded transition-colors cursor-pointer"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                    {prod.show_specification !== true && (
                                      <p className="text-[9px] text-slate-400 italic pl-1 flex items-center gap-1">
                                        <EyeOff className="w-2.5 h-2.5" /> Hidden from Client Quotation View & Exports
                                      </p>
                                    )}
                                  </div>
                                ) : (
                                  <div>
                                    <button
                                      type="button"
                                      onClick={() => handleCombinedAddSpecification(optIdx, idx)}
                                      className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-600 dark:text-amber-400 hover:text-amber-700 hover:underline py-0.5 cursor-pointer"
                                    >
                                      <Plus className="w-3 h-3 text-amber-500" />
                                      Add Specification
                                    </button>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="w-full space-y-0.5" style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                                <p className="font-bold text-xs uppercase text-black tracking-wide leading-normal break-words whitespace-normal" style={{ wordBreak: 'break-word', overflowWrap: 'anywhere', lineHeight: 1.4 }}>
                                  {prod.title || `PRODUCT ${idx + 1}`}
                                </p>
                                {prod.specification && prod.specification.trim() && prod.show_specification === true ? (
                                  <p className="mt-1 text-[10px] text-slate-700 font-normal leading-relaxed whitespace-pre-line break-words" style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                                    {prod.specification.trim()}
                                  </p>
                                ) : null}
                              </div>
                            )}
                          </td>
                          <td className="p-2 text-center border-r border-black align-middle font-medium" style={{ verticalAlign: 'middle' }}>
                            {editMode ? (
                              <input
                                type="text"
                                value={prod.units || 'LS'}
                                onChange={(e) => handleCombinedLineItemChange(optIdx, idx, 'units', e.target.value)}
                                onKeyDown={handleInputKeyDown}
                                className="w-full text-center px-1 py-0.5 text-[10px] uppercase font-bold bg-amber-50 border border-amber-300 rounded"
                              />
                            ) : (
                              prod.units || 'LS'
                            )}
                          </td>
                          <td className="p-2 text-center border-r border-black align-middle font-medium" style={{ verticalAlign: 'middle' }}>
                            {editMode ? (
                              <input
                                id={`comb-qty-${optIdx}-${idx}`}
                                type="number"
                                value={prod.quantity !== undefined && prod.quantity !== null && prod.quantity !== '' && prod.quantity !== 0 && prod.quantity !== '0' ? prod.quantity : (prod.quantity === 0 || prod.quantity === '0' ? '' : (prod.quantity || 1))}
                                placeholder="1"
                                onFocus={(e) => e.target.select()}
                                onChange={(e) => handleCombinedLineItemChange(optIdx, idx, 'quantity', e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    document.getElementById(`comb-rate-${optIdx}-${idx}`)?.focus();
                                  } else if (e.key === 'Escape') {
                                    e.target.blur();
                                  }
                                }}
                                className="w-full text-center px-1 py-0.5 text-[10px] font-bold bg-amber-50 border border-amber-300 rounded"
                              />
                            ) : (
                              qty
                            )}
                          </td>
                          <td className="p-2 text-right border-r border-black align-middle font-mono font-medium" style={{ verticalAlign: 'middle' }}>
                            {editMode ? (
                              <input
                                id={`comb-rate-${optIdx}-${idx}`}
                                type="number"
                                value={prod.rate !== undefined && prod.rate !== null && prod.rate !== '' && prod.rate !== 0 && prod.rate !== '0' ? prod.rate : ''}
                                placeholder="0"
                                onFocus={(e) => e.target.select()}
                                onChange={(e) => handleCombinedLineItemChange(optIdx, idx, 'rate', e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    document.getElementById(`comb-amt-${optIdx}-${idx}`)?.focus();
                                  } else if (e.key === 'Escape') {
                                    e.target.blur();
                                  }
                                }}
                                className="w-full text-right px-1 py-0.5 text-[10px] font-bold bg-amber-50 border border-amber-300 rounded"
                              />
                            ) : (
                              rate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                            )}
                          </td>
                          <td className="p-2 text-right align-middle font-mono font-bold text-black" style={{ verticalAlign: 'middle' }}>
                            {editMode ? (
                              <input
                                id={`comb-amt-${optIdx}-${idx}`}
                                type="number"
                                value={prod.amount !== undefined && prod.amount !== null && prod.amount !== '' && prod.amount !== 0 && prod.amount !== '0' ? prod.amount : ''}
                                placeholder="0"
                                onFocus={(e) => e.target.select()}
                                onChange={(e) => handleCombinedLineItemChange(optIdx, idx, 'amount', e.target.value)}
                                onKeyDown={handleInputKeyDown}
                                className="w-full text-right px-1 py-0.5 text-[10px] font-bold bg-amber-50 border border-amber-300 rounded"
                              />
                            ) : (
                              amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                            )}
                          </td>
                          {editMode && (
                            <td className="p-1 text-center align-middle no-print">
                              <button
                                type="button"
                                onClick={() => handleCombinedDeleteLineItem(optIdx, idx)}
                                className="text-rose-500 hover:text-rose-700 p-1"
                                title="Delete item"
                              >
                                <Trash2 className="w-3.5 h-3.5 mx-auto" />
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="divide-y divide-black text-black">
                    {/* TOTAL AMOUNT */}
                    {showSubtotal && (
                      <tr className="border-t border-black bg-[#F8FAFC]">
                        <td colSpan={5} className="p-1.5 text-left font-bold text-black text-[10.5px] border-r border-black uppercase tracking-wider">
                          TOTAL AMOUNT
                        </td>
                        <td className="p-1.5 text-right font-mono font-bold text-black text-[10.5px]">
                          ₹{optItem.subtotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        {editMode && <td className="p-0 no-print" />}
                      </tr>
                    )}

                    {/* ADD 18% GST */}
                    {optItem.isTaxEnabled && (
                      <tr className="border-t border-black bg-[#F8FAFC]">
                        <td colSpan={5} className="p-1.5 text-left font-bold text-slate-700 text-[10px] border-r border-black uppercase tracking-wider">
                          {taxPrefix} {gstPercent}% {taxLabel}
                        </td>
                        <td className="p-1.5 text-right font-mono font-bold text-slate-700 text-[10.5px]">
                          ₹{optItem.gstAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        {editMode && <td className="p-0 no-print" />}
                      </tr>
                    )}

                    {/* TOTAL AMOUNT (INCLUDING TAX) PURPLE BAR */}
                    <tr className="bg-[#6B21A8] text-white font-bold border-t border-black">
                      <td colSpan={5} className="p-1.5 text-left text-white text-[10.5px] border-r border-black uppercase tracking-wider font-extrabold">
                        TOTAL AMOUNT (INCLUDING TAX)
                      </td>
                      <td className="p-1.5 text-right font-mono text-white text-xs font-black">
                        ₹{optItem.totalWithGst.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      {editMode && <td className="p-0 no-print" />}
                    </tr>

                    {/* TOTAL AMOUNT IN WORDS BANNER */}
                    <tr className="bg-[#FAF5FF] border-t border-black">
                      <td colSpan={editMode ? 7 : 6} className="p-1.5 text-left text-[9.5px] font-bold italic text-[#3B0764]">
                        <span className="font-extrabold uppercase mr-1 not-italic">TOTAL AMOUNT IN WORDS:</span>
                        <span>{optItem.amountInWords}</span>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            ))}
          </div>
        ) : (
          <div
            className="pdf-avoid-break w-full border border-black overflow-hidden box-border"
            style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
          >
          <table className="w-full text-left text-[10.5px] border-collapse table-fixed" style={{ tableLayout: 'fixed' }}>
            <thead>
              <tr className="bg-[#0F2C59] text-white font-bold text-[10px] uppercase border-b border-black">
                <th className="p-1.5 w-10 text-center border-r border-slate-600 align-middle" style={{ width: '40px', verticalAlign: 'middle' }}>Sl No</th>
                <th className="p-1.5 border-r border-slate-600 align-middle" style={{ verticalAlign: 'middle' }}>Description</th>
                <th className="p-1.5 w-14 text-center border-r border-slate-600 align-middle" style={{ width: '56px', verticalAlign: 'middle' }}>Units</th>
                <th className="p-1.5 w-16 text-center border-r border-slate-600 align-middle" style={{ width: '64px', verticalAlign: 'middle' }}>Quantity</th>
                <th className="p-1.5 w-24 text-right border-r border-slate-600 align-middle" style={{ width: '92px', verticalAlign: 'middle' }}>Rate (₹)</th>
                <th className="p-1.5 w-28 text-right align-middle" style={{ width: '108px', verticalAlign: 'middle' }}>Amount (₹)</th>
                {editMode && (
                  <th className="p-1.5 w-8 text-center bg-slate-800 text-amber-300 align-middle no-print" style={{ width: '32px', verticalAlign: 'middle' }}>
                    ✕
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-black text-black font-normal">
              {displayLineItems.map((prod, idx) => {
                const qty = parseFloat(prod.quantity !== undefined ? prod.quantity : 1) || 1;
                const rate = parseFloat(prod.rate !== undefined ? prod.rate : 0) || 0;
                const amount = parseFloat(prod.amount !== undefined ? prod.amount : (qty * rate)) || 0;

                return (
                  <tr key={prod.id || idx}>
                    <td className="p-2 text-center font-bold font-mono border-r border-black align-middle" style={{ verticalAlign: 'middle' }}>
                      {idx + 1}
                    </td>
                    <td className="p-2 border-r border-black align-middle" style={{ verticalAlign: 'middle', wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                      {editMode ? (
                        <div className="space-y-1.5 w-full">
                          <input
                            id={`line-item-title-${prod.id || idx}`}
                            type="text"
                            value={prod.title || ''}
                            onChange={(e) => handleLineItemChange(idx, 'title', e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                document.getElementById(`line-item-qty-${prod.id || idx}`)?.focus();
                              } else if (e.key === 'Escape') {
                                e.target.blur();
                              }
                            }}
                            placeholder={`PRODUCT ${idx + 1}`}
                            className="w-full box-border px-1.5 py-0.5 font-bold text-xs uppercase text-black bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                          />
                          {(prod.show_specification === true || (prod.specification !== undefined && prod.specification !== null && prod.specification !== '')) ? (
                            <div className="space-y-1 w-full">
                              <div className={`flex items-start gap-1 w-full p-1 rounded border border-dashed transition-all ${prod.show_specification === true ? 'bg-amber-50/70 border-amber-300' : 'bg-slate-100/90 border-slate-300 opacity-80'}`}>
                                <textarea
                                  value={prod.specification || ''}
                                  onChange={(e) => handleLineItemChange(idx, 'specification', e.target.value)}
                                  placeholder="Enter specification / sub-description..."
                                  rows={2}
                                  autoFocus={prod.show_specification === true && !prod.specification}
                                  className={`w-full min-w-0 box-border px-1.5 py-0.5 text-[10.5px] rounded outline-none resize-y font-normal bg-transparent ${prod.show_specification === true ? 'text-slate-800' : 'text-slate-500 italic'}`}
                                  style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}
                                />
                                <div className="flex flex-col items-center gap-1 shrink-0 pt-0.5">
                                  <button
                                    type="button"
                                    onClick={() => handleToggleShowSpecification(idx)}
                                    title={prod.show_specification === true ? "Hide specification from client quotation view & exports" : "Show specification on client quotation view & exports"}
                                    className={`p-1 rounded transition-colors ${prod.show_specification === true ? 'text-amber-600 hover:text-amber-800 hover:bg-amber-50' : 'text-slate-400 hover:text-slate-600 hover:bg-slate-200'}`}
                                  >
                                    {prod.show_specification === true ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteSpecification(idx)}
                                    title="Delete specification"
                                    className="p-1 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                              {prod.show_specification !== true && (
                                <p className="text-[9px] text-slate-400 italic pl-1 flex items-center gap-1">
                                  <EyeOff className="w-2.5 h-2.5" /> Hidden from Client Quotation View & Exports
                                </p>
                              )}
                            </div>
                          ) : (
                            <div>
                              <button
                                type="button"
                                onClick={() => handleAddSpecification(idx)}
                                className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-600 dark:text-amber-400 hover:text-amber-700 hover:underline py-0.5 cursor-pointer"
                              >
                                <Plus className="w-3 h-3 text-amber-500" />
                                Add Specification
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="w-full" style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                          <p className="font-bold text-xs uppercase text-black tracking-wide leading-normal break-words whitespace-normal" style={{ wordBreak: 'break-word', overflowWrap: 'anywhere', lineHeight: 1.4 }}>
                            {prod.title || `PRODUCT ${idx + 1}`}
                          </p>
                          {prod.specification && prod.specification.trim() && prod.show_specification === true ? (
                            <p className="mt-1 text-[10px] text-slate-700 font-normal leading-relaxed whitespace-pre-line break-words" style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                              {prod.specification.trim()}
                            </p>
                          ) : null}
                        </div>
                      )}
                    </td>
                    <td className="p-2 text-center font-bold border-r border-black align-middle" style={{ verticalAlign: 'middle' }}>
                      {editMode ? (
                        <input
                          type="text"
                          value={prod.units || 'LS'}
                          onChange={(e) => handleLineItemChange(idx, 'units', e.target.value)}
                          onKeyDown={handleInputKeyDown}
                          className="w-12 text-center px-1 py-0.5 font-bold text-black bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white text-xs"
                        />
                      ) : (
                        prod.units || 'LS'
                      )}
                    </td>
                    <td className="p-2 text-center font-bold border-r border-black align-middle font-mono" style={{ verticalAlign: 'middle' }}>
                      {editMode ? (
                        <input
                          id={`line-item-qty-${prod.id || idx}`}
                          type="number"
                          step="any"
                          value={prod.quantity !== undefined && prod.quantity !== null && prod.quantity !== '' && prod.quantity !== 0 && prod.quantity !== '0' ? prod.quantity : (prod.quantity === 0 || prod.quantity === '0' ? '' : prod.quantity)}
                          placeholder="1"
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => handleLineItemChange(idx, 'quantity', e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              document.getElementById(`line-item-rate-${prod.id || idx}`)?.focus();
                            } else if (e.key === 'Escape') {
                              e.target.blur();
                            }
                          }}
                          className="w-14 text-center px-1 py-0.5 font-bold text-black bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white text-xs font-mono placeholder:text-slate-400"
                        />
                      ) : (
                        qty
                      )}
                    </td>
                    <td className="p-2 text-right font-bold border-r border-black align-middle font-mono" style={{ verticalAlign: 'middle' }}>
                      {editMode ? (
                        <input
                          id={`line-item-rate-${prod.id || idx}`}
                          type="number"
                          step="any"
                          value={prod.rate !== undefined && prod.rate !== null && prod.rate !== '' && prod.rate !== 0 && prod.rate !== '0' ? prod.rate : ''}
                          placeholder="0"
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => handleLineItemChange(idx, 'rate', e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              document.getElementById(`line-item-amt-${prod.id || idx}`)?.focus();
                            } else if (e.key === 'Escape') {
                              e.target.blur();
                            }
                          }}
                          className="w-20 text-right px-1 py-0.5 font-bold text-black bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white text-xs font-mono placeholder:text-slate-400"
                        />
                      ) : (
                        rate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                      )}
                    </td>
                    <td className="p-2 text-right font-bold align-middle font-mono text-xs text-black" style={{ verticalAlign: 'middle' }}>
                      {editMode ? (
                        <input
                          id={`line-item-amt-${prod.id || idx}`}
                          type="number"
                          step="any"
                          value={prod.amount !== undefined && prod.amount !== null && prod.amount !== '' && prod.amount !== 0 && prod.amount !== '0' ? prod.amount : ''}
                          placeholder="0"
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => handleLineItemChange(idx, 'amount', e.target.value)}
                          onKeyDown={handleInputKeyDown}
                          className="w-24 text-right px-1 py-0.5 font-bold text-black bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white text-xs font-mono placeholder:text-slate-400"
                        />
                      ) : (
                        `${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                      )}
                    </td>
                    {editMode && (
                      <td className="p-1.5 text-center align-middle no-print" style={{ verticalAlign: 'middle' }}>
                        <button
                          type="button"
                          onClick={() => handleRemoveProduct(idx)}
                          disabled={displayLineItems.length <= 1}
                          className="text-rose-500 hover:text-rose-700 disabled:opacity-30 p-1 rounded"
                          title="Delete line item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}

              {editMode && (
                <tr className="bg-amber-50/50 no-print">
                  <td colSpan={7} className="p-1.5 text-left">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={handleAddProduct}
                        className="px-2.5 py-1 rounded bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-[10px] font-black inline-flex items-center gap-1 shadow-xs transition cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Product Line Item</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleResetLineItems}
                        className="px-2.5 py-1 rounded bg-slate-600 hover:bg-slate-700 text-white text-[10px] font-bold inline-flex items-center gap-1 shadow-xs transition ml-auto cursor-pointer"
                        title="Reset items to default calculated values from Designer & Manager steps"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset to Calculated BOQ</span>
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              {/* 5. TOTAL AMOUNT (SUBTOTAL) */}
              {showSubtotal && (
                <tr
                  className="bg-slate-100 text-slate-900 border-t border-black font-semibold"
                  style={{ height: '26px', pageBreakInside: 'avoid', breakInside: 'avoid' }}
                >
                  <td
                    colSpan={5}
                    className="px-3 py-1 text-left font-bold text-xs uppercase tracking-wider text-slate-900 align-middle"
                    style={{ verticalAlign: 'middle' }}
                  >
                    {editMode ? (
                      <input
                        type="text"
                        value={quoteData.subtotal_label !== undefined ? quoteData.subtotal_label : 'TOTAL AMOUNT'}
                        onChange={(e) => updateQuoteData({ subtotal_label: e.target.value })}
                        onKeyDown={handleInputKeyDown}
                        placeholder="TOTAL AMOUNT"
                        className="px-1.5 py-0.5 font-bold text-xs uppercase bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white text-slate-900"
                      />
                    ) : (
                      quoteData.subtotal_label || 'TOTAL AMOUNT'
                    )}
                  </td>
                  <td
                    className="px-3 py-1 text-right font-mono font-bold text-xs text-slate-900 tracking-tight align-middle whitespace-nowrap"
                    style={{ verticalAlign: 'middle' }}
                  >
                    {editMode ? (
                      <div className="flex items-center justify-end gap-1 font-mono font-bold text-xs">
                        <span>₹</span>
                        <input
                          type="number"
                          step="any"
                          value={editingSubtotal !== null ? editingSubtotal : overallRoundedTotal}
                          onFocus={(e) => {
                            setEditingSubtotal(String(overallRoundedTotal));
                            e.target.select();
                          }}
                          onChange={(e) => setEditingSubtotal(e.target.value)}
                          onBlur={handleApplySubtotal}
                          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.target.blur(); } }}
                          placeholder={String(overallRoundedTotal)}
                          className="w-24 text-right px-1 py-0.5 font-bold font-mono text-xs bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                        />
                      </div>
                    ) : (
                      `₹${overallRoundedTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                    )}
                  </td>
                  {editMode && (
                    <td className="p-1 text-center align-middle no-print" style={{ verticalAlign: 'middle' }}>
                      <button
                        type="button"
                        onClick={() => updateQuoteData({ show_subtotal: false })}
                        className="text-slate-400 hover:text-rose-600 p-1 rounded transition"
                        title="Remove Subtotal row"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              )}

              {/* 5B. TAX ROW (ADD 18% GST / VAT / CUSTOM) */}
              {isTaxEnabled && (
                <tr
                  className="bg-[#F8FAFC] text-slate-900 border-t border-slate-300"
                  style={{ height: '26px', pageBreakInside: 'avoid', breakInside: 'avoid' }}
                >
                  <td
                    colSpan={5}
                    className="px-3 py-1 text-left align-middle"
                    style={{ verticalAlign: 'middle' }}
                  >
                    {editMode ? (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <input
                          type="text"
                          value={taxPrefix}
                          onChange={(e) => updateQuoteData({ tax_prefix: e.target.value })}
                          onKeyDown={handleInputKeyDown}
                          placeholder="ADD"
                          className="w-14 text-center px-1 py-0.5 bg-amber-50 border border-dashed border-amber-400 rounded text-xs font-bold text-black"
                          title="Tax prefix (e.g. ADD, INCL)"
                        />
                        <input
                          type="number"
                          step="any"
                          value={gstPercent}
                          onChange={(e) => handleGstChange(e.target.value)}
                          onKeyDown={handleInputKeyDown}
                          className="w-12 text-center px-1 py-0.5 bg-amber-50 border border-dashed border-amber-400 rounded text-xs font-bold text-black font-mono"
                          title="Tax rate %"
                        />
                        <span className="font-bold text-xs">%</span>
                        <input
                          type="text"
                          value={taxLabel}
                          onChange={(e) => updateQuoteData({ tax_label: e.target.value })}
                          onKeyDown={handleInputKeyDown}
                          placeholder="GST"
                          className="w-16 text-center px-1 py-0.5 bg-amber-50 border border-dashed border-amber-400 rounded text-xs font-bold text-black uppercase"
                          title="Tax label (e.g. GST, IGST, VAT)"
                        />
                      </div>
                    ) : (
                      <span
                        className="font-bold text-slate-700 text-[10.5px] tracking-wide inline-flex items-center gap-1.5 align-middle"
                        style={{ verticalAlign: 'middle' }}
                      >
                        <span>{taxPrefix}</span>
                        <span>{gstPercent}%</span>
                        <span>{taxLabel}</span>
                      </span>
                    )}
                  </td>
                  <td
                    className="px-3 py-1 text-right font-mono font-bold text-xs text-slate-800 tracking-tight align-middle whitespace-nowrap"
                    style={{ verticalAlign: 'middle', textAlign: 'right' }}
                  >
                    {editMode ? (
                      <div className="flex items-center justify-end gap-1 font-mono font-bold text-xs">
                        <span>₹</span>
                        <input
                          type="number"
                          step="any"
                          value={gstAmount}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value) || 0;
                            updateQuoteData({
                              gst_amount: val,
                              _customGstAmount: true,
                              grand_total: overallRoundedTotal + val + adjustmentsTotal
                            });
                          }}
                          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.target.blur(); } }}
                          className="w-24 text-right px-1 py-0.5 font-bold font-mono text-xs bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                        />
                      </div>
                    ) : (
                      `₹${gstAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                    )}
                  </td>
                  {editMode && (
                    <td className="p-1 text-center align-middle no-print" style={{ verticalAlign: 'middle' }}>
                      <button
                        type="button"
                        onClick={handleRemoveTax}
                        className="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50 transition"
                        title="Remove Tax (Exclude GST)"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              )}

              {/* 5B-2. DISCOUNT / ADJUSTMENT ROWS */}
              {customAdjustments.map((adj, adjIdx) => {
                const isAdd = adj.type === 'add';
                const amtVal = parseFloat(adj.amount) || 0;
                return (
                  <tr
                    key={adj.id || adjIdx}
                    className={`${isAdd ? 'bg-emerald-50/30' : 'bg-amber-50/30'} text-slate-900 border-t border-slate-300`}
                    style={{ height: '26px', pageBreakInside: 'avoid', breakInside: 'avoid' }}
                  >
                    <td
                      colSpan={5}
                      className="px-3 py-1 text-left align-middle"
                      style={{ verticalAlign: 'middle' }}
                    >
                      {editMode ? (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <input
                            type="text"
                            value={adj.label !== undefined ? adj.label : 'Special Discount'}
                            onChange={(e) => handleUpdateAdjustment(adjIdx, 'label', e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                const amtEl = document.getElementById(`adj-input-${adj.id || adjIdx}`);
                                if (amtEl) { amtEl.focus(); amtEl.select(); } else { e.target.blur(); }
                              } else if (e.key === 'Escape') {
                                e.target.blur();
                              }
                            }}
                            placeholder="Adjustment Label"
                            className="w-48 px-1.5 py-0.5 font-bold text-xs bg-amber-50 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white text-slate-900"
                          />
                        </div>
                      ) : (
                        <span className="font-bold text-slate-700 text-[10.5px] tracking-wide">
                          {adj.label || 'Special Discount'}
                        </span>
                      )}
                    </td>
                    <td
                      className="px-3 py-1 text-right font-mono font-bold text-xs text-slate-800 tracking-tight align-middle whitespace-nowrap"
                      style={{ verticalAlign: 'middle', textAlign: 'right' }}
                    >
                      {editMode ? (
                        <div className="flex items-center justify-end gap-1 font-mono font-bold text-xs">
                          <button
                            type="button"
                            onClick={() => handleUpdateAdjustment(adjIdx, 'type', isAdd ? 'subtract' : 'add')}
                            className={`px-1.5 py-0.5 text-xs font-black rounded border cursor-pointer select-none transition ${isAdd ? 'bg-emerald-100 text-emerald-800 border-emerald-400 hover:bg-emerald-200' : 'bg-rose-100 text-rose-800 border-rose-400 hover:bg-rose-200'}`}
                            title={isAdd ? "Addition (+): Click to toggle to Discount (-). Or press '-' in the input" : "Discount (-): Click to toggle to Addition (+). Or press '+' in the input"}
                          >
                            {isAdd ? '+ ₹' : '- ₹'}
                          </button>
                          <input
                            id={`adj-input-${adj.id || adjIdx}`}
                            type="number"
                            step="any"
                            value={adj.amount !== undefined && adj.amount !== null && adj.amount !== '' && adj.amount !== 0 && adj.amount !== '0' ? adj.amount : ''}
                            placeholder="0"
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => handleUpdateAdjustment(adjIdx, 'amount', e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === 'Escape') {
                                e.preventDefault();
                                e.target.blur();
                              } else if (e.key === '-' || e.key === '_') {
                                e.preventDefault();
                                handleUpdateAdjustment(adjIdx, 'type', 'subtract');
                              } else if (e.key === '+' || e.key === '=') {
                                e.preventDefault();
                                handleUpdateAdjustment(adjIdx, 'type', 'add');
                              }
                            }}
                            className="w-24 text-right px-1 py-0.5 font-bold font-mono text-xs bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white placeholder:text-slate-400"
                          />
                        </div>
                      ) : (
                        `${isAdd ? '+' : '-'}₹${amtVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                      )}
                    </td>
                    {editMode && (
                      <td className="p-1 text-center align-middle no-print" style={{ verticalAlign: 'middle' }}>
                        <button
                          type="button"
                          onClick={() => handleRemoveAdjustment(adjIdx)}
                          className="text-rose-500 hover:text-rose-700 p-1 rounded hover:bg-rose-50 transition"
                          title="Remove discount/adjustment"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}

              {/* 5C. DARK PURPLE TOTAL AMOUNT ROW */}
              <tr
                className="bg-[#6B21A8] text-white border-t border-black"
                style={{ height: '30px', pageBreakInside: 'avoid', breakInside: 'avoid' }}
              >
                <td
                  colSpan={5}
                  className="px-3 py-1 text-left font-bold text-xs uppercase tracking-wider text-white align-middle"
                  style={{ verticalAlign: 'middle' }}
                >
                  {editMode ? (
                    <input
                      type="text"
                      value={quoteData.grand_total_label !== undefined ? quoteData.grand_total_label : (isTaxEnabled ? 'TOTAL AMOUNT (INCLUDING GST)' : 'TOTAL AMOUNT')}
                      onChange={(e) => updateQuoteData(syncWithActiveOption({ grand_total_label: e.target.value }))}
                      onKeyDown={handleInputKeyDown}
                      placeholder={isTaxEnabled ? 'TOTAL AMOUNT (INCLUDING GST)' : 'TOTAL AMOUNT'}
                      className="w-full max-w-[320px] px-1.5 py-0.5 font-bold text-xs uppercase bg-purple-900/70 text-white border border-dashed border-purple-300 rounded outline-none focus:bg-purple-950"
                    />
                  ) : (
                    quoteData.grand_total_label || (isTaxEnabled ? 'TOTAL AMOUNT (INCLUDING GST)' : 'TOTAL AMOUNT')
                  )}
                </td>
                <td
                  className="px-3 py-1 text-right font-mono font-black text-sm text-white tracking-tight align-middle whitespace-nowrap"
                  style={{ verticalAlign: 'middle' }}
                >
                  ₹{totalWithGst.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
                {editMode && <td className="no-print"></td>}
              </tr>

              {/* 5D. TOTAL AMOUNT IN WORDS */}
              <tr
                className="bg-[#FAF5FF] border-t border-black text-slate-900"
                style={{ height: '30px', minHeight: '30px', pageBreakInside: 'avoid', breakInside: 'avoid' }}
              >
                <td
                  colSpan={editMode ? 7 : 6}
                  className="px-3 py-1 text-left text-xs align-middle"
                  style={{ height: '30px', verticalAlign: 'middle' }}
                >
                  <div className="flex items-center gap-3 flex-wrap leading-tight">
                    {editMode ? (
                      <input
                        type="text"
                        value={quoteData.amount_in_words_label !== undefined ? quoteData.amount_in_words_label : 'Total Amount in Words:'}
                        onChange={(e) => updateQuoteData({ amount_in_words_label: e.target.value })}
                        onKeyDown={handleInputKeyDown}
                        placeholder="Total Amount in Words:"
                        className="w-44 px-1.5 py-0.5 font-extrabold uppercase tracking-wider text-purple-950 text-[10.5px] bg-purple-100 border border-dashed border-purple-400 rounded outline-none"
                      />
                    ) : (
                      <span className="font-extrabold uppercase tracking-wider text-purple-950 text-[10.5px] whitespace-nowrap">
                        {quoteData.amount_in_words_label || 'Total Amount in Words:'}
                      </span>
                    )}
                    {editMode ? (
                      <div className="flex-1 flex items-center gap-1.5 min-w-[280px]">
                        <input
                          type="text"
                          value={quoteData.amount_in_words !== undefined ? quoteData.amount_in_words : autoAmountInWords}
                          onChange={(e) => updateQuoteData({ amount_in_words: e.target.value })}
                          onKeyDown={handleInputKeyDown}
                          placeholder="e.g. Indian Rupees ... Only"
                          style={{ wordSpacing: '2px' }}
                          className="flex-1 px-2 py-0.5 font-semibold italic text-xs bg-amber-50/90 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white text-purple-950"
                        />
                        {quoteData.amount_in_words && quoteData.amount_in_words !== autoAmountInWords && (
                          <button
                            type="button"
                            onClick={() => updateQuoteData({ amount_in_words: undefined })}
                            title="Reset to automatic words calculation"
                            className="px-1.5 py-0.5 bg-purple-200 hover:bg-purple-300 text-purple-950 text-[10px] font-bold rounded cursor-pointer"
                          >
                            Auto
                          </button>
                        )}
                      </div>
                    ) : (
                      <span
                        className="font-semibold italic text-slate-800 text-[11px] tracking-normal leading-tight"
                        style={{ wordSpacing: '2px' }}
                      >
                        {displayAmountInWords}
                      </span>
                    )}
                  </div>
                </td>
              </tr>

              {/* 5E. EDIT CONTROLS TOOLBAR (ADD TAX / SUB-TOTAL / ADJUSTMENTS) */}
              {editMode && (
                <tr className="bg-slate-50 border-t border-slate-300 no-print">
                  <td colSpan={7} className="px-3 py-1.5 text-left">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        {!isTaxEnabled && (
                          <button
                            type="button"
                            onClick={handleAddTax}
                            className="px-2.5 py-1 rounded bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-[10px] font-black inline-flex items-center gap-1 shadow-xs transition"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add Tax / GST Row</span>
                          </button>
                        )}
                        {!showSubtotal && (
                          <button
                            type="button"
                            onClick={() => updateQuoteData({ show_subtotal: true })}
                            className="px-2.5 py-1 rounded bg-slate-600 hover:bg-slate-700 text-white text-[10px] font-bold inline-flex items-center gap-1 shadow-xs transition"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add Subtotal Row</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleAddAdjustment}
                          className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-[10px] font-black inline-flex items-center gap-1 shadow-xs transition cursor-pointer"
                          title="Add discount line (Alt+D)"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add Discount</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleAddRoundOff}
                          className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-[10px] font-black inline-flex items-center gap-1 shadow-xs transition cursor-pointer"
                          title="Round off grand total to the nearest whole rupee (Alt+R)"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Round Off (Nearest ₹)</span>
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </tfoot>
          </table>
        </div>
        )}

        {/* 6. LIGHT BLUE TERMS & CONDITIONS BOX */}
        <div
          className="pdf-avoid-break pdf-terms-box w-full border border-black space-y-0 overflow-hidden box-border"
          style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
        >
          <table className="w-full border-collapse border-b border-black" style={{ tableLayout: 'fixed' }}>
            <tbody>
              <tr>
                <td
                  className="w-full bg-[#93C5FD] text-black text-center font-bold text-[10px] uppercase tracking-wider px-2"
                  style={{
                    height: '22px',
                    lineHeight: '22px',
                    verticalAlign: 'middle',
                    padding: '0px',
                    margin: '0px',
                    textAlign: 'center'
                  }}
                >
                  {editMode ? (
                    <input
                      type="text"
                      value={quoteData.terms_title || 'TERMS & CONDITIONS'}
                      onChange={(e) => handleMetaChange('terms_title', e.target.value)}
                      onKeyDown={handleInputKeyDown}
                      className="w-full bg-transparent text-black text-center font-bold text-[10px] uppercase tracking-wider outline-none border-b border-dashed border-amber-600 focus:bg-white/80"
                    />
                  ) : (
                    quoteData.terms_title || 'TERMS & CONDITIONS'
                  )}
                </td>
              </tr>
            </tbody>
          </table>
          <div className="divide-y divide-slate-300 text-[9px] text-black">
            {terms.map((term, tIdx) => (
              <div
                key={tIdx}
                className="p-1 flex items-center gap-1.5"
                style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
              >
                <span className="font-bold w-3.5 text-center font-mono text-black text-[9px]">{tIdx + 1}</span>
                {editMode ? (
                  <div className="flex-1 flex items-center gap-1.5">
                    <input
                      id={`term-input-${tIdx}`}
                      type="text"
                      value={term}
                      onChange={(e) => handleTermChange(tIdx, e.target.value)}
                      onKeyDown={handleInputKeyDown}
                      className="flex-1 px-1.5 py-0.5 text-[9px] bg-amber-50/80 border border-dashed border-amber-400 rounded outline-none focus:border-amber-600 focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveTerm(tIdx)}
                      className="text-rose-500 hover:text-rose-700 p-0.5 no-print"
                      title="Delete term"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <span className="leading-tight flex-1 text-[9px]">{term}</span>
                )}
              </div>
            ))}

            {editMode && (
              <div className="p-1 bg-amber-50/60 no-print flex justify-end">
                <button
                  type="button"
                  onClick={handleAddTerm}
                  className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-[9px] font-black inline-flex items-center gap-1 shadow-xs transition cursor-pointer"
                >
                  <Plus className="w-2.5 h-2.5" />
                  <span>Add Term / Condition</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* 7. VISUAL DESIGN PROOFS (EXACT 2-COLUMN SIDE-BY-SIDE MATCHING PDF / EXCEL) */}
        {isCombinedMode ? (
          combinedOptionsData.some(o => !!o.mockupImage) && (
            <div
              className="pt-1 space-y-2 pdf-proofs-section"
              style={{ pageBreakInside: 'auto', breakInside: 'auto' }}
            >
              <table className="pdf-avoid-break w-full border-collapse border border-black box-border" style={{ tableLayout: 'fixed', pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                <tbody>
                  <tr>
                    <td
                      className="w-full bg-[#FEF3C7] text-amber-900 text-center font-bold text-[10px] uppercase tracking-wider"
                      style={{
                        height: '22px',
                        lineHeight: '22px',
                        verticalAlign: 'middle',
                        padding: '0px',
                        margin: '0px',
                        textAlign: 'center'
                      }}
                    >
                      VISUAL DESIGN PROOFS
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* STRICT 2-COLUMN SIDE-BY-SIDE GRID FOR COMBINED OPTIONS */}
              <div className={`grid gap-3 ${combinedOptionsData.filter(o => !!o.mockupImage).length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {combinedOptionsData.map((optItem, oIdx) => {
                  const img = optItem.mockupImage;
                  if (!img) return null;
                  return (
                    <div
                      key={optItem.id || oIdx}
                      className="pdf-avoid-break pdf-proof-card border border-black p-2 bg-white flex flex-col items-center justify-between rounded box-border"
                      style={{
                        pageBreakInside: 'avoid',
                        breakInside: 'avoid',
                        minHeight: '260px'
                      }}
                    >
                      <div className="text-[10px] font-bold uppercase text-black text-center pb-1 border-b border-slate-300 w-full mb-2 truncate">
                        {optItem.proofLabel}
                      </div>
                      <div
                        className="w-full flex-1 flex items-center justify-center bg-slate-50 border border-slate-200 rounded p-2 overflow-hidden"
                        style={{ minHeight: '210px', height: '210px' }}
                      >
                        <img
                          src={img}
                          alt={optItem.proofLabel || 'Design Proof'}
                          className="max-h-full max-w-full w-auto h-auto object-contain block mx-auto drop-shadow-sm"
                          style={{ maxHeight: '200px', maxWidth: '100%', objectFit: 'contain' }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )
        ) : (
          products.some(p => !isAcpWorkCategory(p.category || quoteData.category) && (p.images?.signage || p.mockup_image)) && (
            <div
              className="pt-1 space-y-2 pdf-proofs-section"
              style={{ pageBreakInside: 'auto', breakInside: 'auto' }}
            >
              <table className="pdf-avoid-break w-full border-collapse border border-black box-border" style={{ tableLayout: 'fixed', pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                <tbody>
                  <tr>
                    <td
                      className="w-full bg-[#FEF3C7] text-amber-900 text-center font-bold text-[10px] uppercase tracking-wider"
                      style={{
                        height: '22px',
                        lineHeight: '22px',
                        verticalAlign: 'middle',
                        padding: '0px',
                        margin: '0px',
                        textAlign: 'center'
                      }}
                    >
                      VISUAL DESIGN PROOFS
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className={`grid gap-3 ${products.filter(p => p.images?.signage || p.mockup_image).length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {products.map((prod, pIdx) => {
                  const img = prod.images?.signage || prod.mockup_image;
                  if (!img || isAcpWorkCategory(prod.category || quoteData.category)) return null;
                  const matchingLine = displayLineItems.find((l, lIdx) => l.original_index === pIdx || (l.id && l.id === prod.id) || lIdx === pIdx);
                  const displayTitle = matchingLine?.title || prod.title || `Product ${pIdx + 1}`;
                  return (
                    <div
                      key={prod.id || pIdx}
                      className="pdf-avoid-break pdf-proof-card border border-black p-2 bg-white flex flex-col items-center justify-between rounded box-border"
                      style={{
                        pageBreakInside: 'avoid',
                        breakInside: 'avoid',
                        minHeight: '260px'
                      }}
                    >
                      <div className="text-[10px] font-bold uppercase text-black text-center pb-1 border-b border-slate-300 w-full mb-2 truncate">
                        Item {pIdx + 1}: {displayTitle}
                      </div>
                      <div
                        className="w-full flex-1 flex items-center justify-center bg-slate-50 border border-slate-200 rounded p-2 overflow-hidden cursor-zoom-in group"
                        style={{ minHeight: '210px', height: '210px' }}
                        title="Click to preview & zoom in high resolution"
                        onClick={() => setPreviewImage({ isOpen: true, url: img, title: displayTitle })}
                      >
                        <img
                          src={img}
                          alt={displayTitle || 'Design Proof'}
                          className="max-h-full max-w-full w-auto h-auto object-contain block mx-auto drop-shadow-sm group-hover:scale-105 transition-transform duration-200"
                          style={{ maxHeight: '200px', maxWidth: '100%', objectFit: 'contain' }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )
        )}

      </div>

      {/* High-Resolution Fullscreen Image Preview & Zoom Modal */}
      {previewImage?.isOpen && (
        <ImagePreviewModal
          isOpen={previewImage.isOpen}
          onClose={() => setPreviewImage(null)}
          images={[{ url: previewImage.url, title: previewImage.title }]}
          initialIndex={0}
          productTitle={previewImage.title}
        />
      )}
    </div>
  );
}
