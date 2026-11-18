// Helper utility to standardize Preset categories across Signage (BS), Interior (IS), Exterior (ES), and ACP Work

export const PRESET_CATEGORIES = [
  { id: 'Signage (BS)', code: 'BS', label: 'Signage', fullLabel: 'Signage (BS)' },
  { id: 'Interior (IS)', code: 'IS', label: 'Interior', fullLabel: 'Interior (IS)' },
  { id: 'Exterior (ES)', code: 'ES', label: 'Exterior', fullLabel: 'Exterior (ES)' },
  { id: 'ACP Work', code: 'AW', label: 'ACP Work', fullLabel: 'ACP Work' }
];

export function getCategoryInfo(category = '') {
  const c = (category || '').toString().trim().toLowerCase();
  if (c.includes('acp') || c === 'aw') {
    return { code: 'AW', label: 'ACP Work', fullLabel: 'ACP Work' };
  }
  if (c.includes('interior') || c === 'is') {
    return { code: 'IS', label: 'Interior', fullLabel: 'Interior (IS)' };
  }
  if (c.includes('exterior') || c === 'es') {
    return { code: 'ES', label: 'Exterior', fullLabel: 'Exterior (ES)' };
  }
  return { code: 'BS', label: 'Signage', fullLabel: 'Signage (BS)' };
}

export function formatCategoryRefNo(category = '', index = 1) {
  const info = getCategoryInfo(category);
  const numStr = String(index).padStart(3, '0');
  return `${info.code}-${numStr}`;
}

// ACP Work estimates/quotations have no design proof images
export function isAcpWorkCategory(category = '') {
  return getCategoryInfo(category).code === 'AW';
}
