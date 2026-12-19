import { recalculateQuoteTotals } from './productUtils.js';

export function revisionOptionIndex(quote) {
  if (!quote?.revision_option_id) return -1;
  return (quote.options || []).findIndex(option => String(option.id) === quote.revision_option_id);
}

export function revisionOptionIndexes(quote) {
  if (!quote?.revision_option_id) return [];
  const ids = new Set([quote.revision_option_id, ...(quote.additional_revision_option_ids || [])]);
  return (quote.options || []).flatMap((option, index) => ids.has(String(option.id)) ? [index] : []);
}

export function isRevisionOptionReadOnly(quote) {
  return Boolean(quote?.revision_option_id) && !revisionOptionIndexes(quote).includes(quote.activeOptionIndex ?? quote.active_option_index);
}

export function viewQuoteOption(quote, index) {
  const option = quote.options[index];
  return recalculateQuoteTotals({
    ...quote,
    activeOptionIndex: index,
    activeProductIndex: option.activeProductIndex ?? 0,
    products: option.products,
    quotation_line_items: option.quotation_line_items ?? null,
    custom_adjustments: option.custom_adjustments ?? [],
    custom_amount_override: option.custom_amount_override ?? false,
    custom_rounded_total: option.custom_rounded_total,
    include_tax: option.include_tax ?? true,
    gst_percent: option.gst_percent ?? 18,
    gst_basis: option.gst_basis ?? null,
    gst_amount: option.gst_amount ?? 0,
    _customGstAmount: option._customGstAmount ?? false,
    amount_in_words: option.amount_in_words ?? null,
    amount_in_words_label: option.amount_in_words_label,
    ms_rate_mode: option.ms_rate_mode ?? quote.ms_rate_mode,
    show_subtotal: option.show_subtotal,
    subtotal_label: option.subtotal_label,
    grand_total_label: option.grand_total_label,
    tax_prefix: option.tax_prefix,
    tax_label: option.tax_label
  });
}

export function loadQuoteForEditing(quote) {
  const index = revisionOptionIndex(quote);
  return index !== -1 && isRevisionOptionReadOnly(quote)
    ? viewQuoteOption(quote, index)
    : recalculateQuoteTotals(quote);
}
