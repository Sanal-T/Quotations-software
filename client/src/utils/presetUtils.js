// Helper utility to standardize Preset categories across Signage (BS), Interior (IS), and Exterior (ES)

export const PRESET_CATEGORIES = [
  { id: 'Signage (BS)', code: 'BS', label: 'Signage', fullLabel: 'Signage (BS)' },
  { id: 'Interior (IS)', code: 'IS', label: 'Interior', fullLabel: 'Interior (IS)' },
  { id: 'Exterior (ES)', code: 'ES', label: 'Exterior', fullLabel: 'Exterior (ES)' }
];

export function getCategoryInfo(category = '') {
  const c = (category || '').toString().trim().toLowerCase();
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
