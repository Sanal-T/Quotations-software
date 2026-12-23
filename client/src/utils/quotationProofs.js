import { isAcpWorkCategory } from './presetUtils.js';
import { getQuotationLineItems } from './productUtils.js';

export function getQuotationProofs(quote, combined = false) {
  const activeIndex = quote.activeOptionIndex ?? quote.active_option_index ?? 0;
  const options = combined ? (quote.options || []) : [quote];

  return options.flatMap((option, optionIndex) => {
    const active = !combined || optionIndex === activeIndex;
    const products = active && quote.products?.length
      ? quote.products
      : option.products?.length ? option.products : [option];
    const lines = getQuotationLineItems({
      ...option,
      products,
      quotation_line_items: active ? quote.quotation_line_items : option.quotation_line_items
    });

    return products.flatMap((product, productIndex) => {
      const category = product.category || option.category || quote.category || (quote.category_ref_no?.startsWith('AW') ? 'AW' : '');
      if (isAcpWorkCategory(category)) return [];
      const line = lines.find(item => !item.is_frame_product && (item.id === product.id || item.original_index === productIndex));
      const title = line?.title || product.title || product.product_name || option.project_name || `Product ${productIndex + 1}`;
      const prefix = combined ? option.title || `Option ${optionIndex + 1}` : `Item ${productIndex + 1}`;
      return [
        ['Design Proof', product.images?.signage || product.mockup_image],
        ['Night View', product.images?.night_view]
      ].filter(([, url]) => Boolean(url)).map(([view, url]) => ({
        id: `${optionIndex}-${productIndex}-${view}`,
        url,
        title: `${prefix}: ${title} — ${view}`
      }));
    });
  });
}
