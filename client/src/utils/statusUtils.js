// Helper utility for quotation workflow statuses, badge color schemes, and filter options

export const STANDARD_QUOTE_STATUSES = [
  'Designer Part',
  'Estimator Part',
  'FO/Coordinator Part',
  'Approved'
];

/**
 * Normalizes legacy status names to the updated workflow naming:
 * - "Draft" -> "Designer Part"
 * - "Forwarded to Cost Manager" -> "Estimator Part"
 * - "Forwarded to Front Office" -> "FO/Coordinator Part"
 * @param {string} status 
 * @returns {string}
 */
export function formatStatusLabel(status = 'Designer Part') {
  const s = String(status || '').trim().toLowerCase();
  if (!s || s === 'draft' || s.includes('designer')) {
    return 'Designer Part';
  }
  if (s.includes('cost manager') || s.includes('estimator')) {
    return 'Estimator Part';
  }
  if (s.includes('front office') || s.includes('fo/coordinator') || s.includes('coordinator')) {
    return 'FO/Coordinator Part';
  }
  if (s.includes('approved')) {
    return 'Approved';
  }
  if (s.includes('saved')) {
    return 'Saved';
  }
  if (s.includes('reject') || s.includes('cancel')) {
    return 'Rejected';
  }
  return status;
}

/**
 * Returns distinct styling classes and canonical display label for each quotation status.
 * @param {string} status 
 * @returns {{ badge: string, dot: string, label: string }}
 */
export function getStatusStyle(status = 'Designer Part') {
  const s = String(status || 'Designer Part').trim().toLowerCase();

  // FO/Coordinator Part (previously Forwarded to Front Office) -> Vibrant Sky / Cyan Blue
  if (s.includes('front office') || s.includes('fo/coordinator') || s.includes('coordinator')) {
    return {
      label: 'FO/Coordinator Part',
      badge: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30',
      dot: 'bg-sky-500 ring-2 ring-sky-500/20'
    };
  }

  // Estimator Part (previously Forwarded to Cost Manager) -> Royal Purple / Violet
  if (s.includes('cost manager') || s.includes('estimator')) {
    return {
      label: 'Estimator Part',
      badge: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30',
      dot: 'bg-purple-500 ring-2 ring-purple-500/20'
    };
  }

  // Designer Part (previously Draft) -> Warm Amber / Orange
  if (!s || s === 'draft' || s.includes('draft') || s.includes('designer')) {
    return {
      label: 'Designer Part',
      badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30',
      dot: 'bg-amber-500 ring-2 ring-amber-500/20'
    };
  }

  // Approved -> Rich Emerald Green
  if (s.includes('approved')) {
    return {
      label: 'Approved',
      badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30',
      dot: 'bg-amber-500 ring-2 ring-amber-500/20'
    };
  }

  // Saved / Vault -> Deep Indigo
  if (s.includes('saved')) {
    return {
      label: 'Saved',
      badge: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30',
      dot: 'bg-indigo-500 ring-2 ring-indigo-500/20'
    };
  }

  // Rejected / Cancelled -> Crimson Rose
  if (s.includes('reject') || s.includes('cancel')) {
    return {
      label: 'Rejected',
      badge: 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30',
      dot: 'bg-rose-500 ring-2 ring-rose-500/20'
    };
  }

  // Fallback for any other custom status -> Slate
  return {
    label: status || 'Designer Part',
    badge: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border border-slate-500/30',
    dot: 'bg-slate-400 ring-2 ring-slate-400/20'
  };
}
