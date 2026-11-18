/**
 * Authentication and Role-based Authorization Utilities
 */

/**
 * Checks if current user is authorized to lock quotations.
 * Only Manoj P M (Managing Director & System Head) is permitted.
 */
export function canLockQuote(currentUser) {
  if (!currentUser) return false;
  
  const des = (currentUser.designation || '').toString().trim().toLowerCase();
  const name = (currentUser.name || '').toString().trim().toLowerCase();

  return name.includes('manoj') || des.includes('managing director') || des.includes('system head');
}

/**
 * Checks if current user is authorized to unlock quotations.
 * Only Manoj P M (Managing Director & System Head) is permitted.
 */
export function canUnlockQuote(currentUser, quoteRecordOrData) {
  if (!currentUser) return false;
  
  const des = (currentUser.designation || '').toString().trim().toLowerCase();
  const name = (currentUser.name || '').toString().trim().toLowerCase();

  return name.includes('manoj') || des.includes('managing director') || des.includes('system head');
}

export const DESIGNATED_APPROVERS = [
  { name: 'Manoj P M', role: 'Managing Director & System Head' },
  { name: 'Shinod N T', role: 'Material Cost Manager' },
  { name: 'Anish Kumar M K', role: 'General Manager' },
  { name: 'Manu Mahesh', role: 'Marketing Manager' }
];

/**
 * Checks if current user is authorized to approve quotations from Estimator Part.
 * Designated Approvers: Manoj P M, Shinod N T, Anish Kumar M K, Manu Mahesh (or Developer / Admin).
 */
export function canApproveQuote(currentUser) {
  if (!currentUser) return false;
  
  const des = (currentUser.designation || '').toString().trim().toLowerCase();
  const name = (currentUser.name || currentUser.username || currentUser.user_name || '').toString().trim().toLowerCase();
  const dept = (currentUser.department || '').toString().trim().toLowerCase();

  return (
    name.includes('manoj') ||
    name.includes('shinod') ||
    name.includes('anish') ||
    name.includes('manu') ||
    des.includes('managing director') ||
    des.includes('system head') ||
    des.includes('developer') ||
    des.includes('system admin') ||
    dept === 'admin'
  );
}

