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

