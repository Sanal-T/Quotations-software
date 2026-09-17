/**
 * Date and Time Formatting Utilities for India (IST - UTC+5:30)
 */

/**
 * Normalizes any timestamp string from SQLite (UTC or ISO) to a valid ISO UTC date string
 */
export function normalizeUtcTimestamp(dateStr) {
  if (!dateStr) return null;
  if (dateStr instanceof Date) return dateStr;
  
  const str = String(dateStr).trim();
  // If format is "YYYY-MM-DD HH:MM:SS" (standard SQLite UTC)
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/.test(str)) {
    return str.replace(' ', 'T') + 'Z';
  }
  // If format is "YYYY-MM-DDTHH:MM:SS" without Z
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(str)) {
    return str + 'Z';
  }
  return str;
}

/**
 * Formats a timestamp in India Standard Time (IST - Asia/Kolkata) with 12-hour AM/PM format
 * Example output: "16 Sept 2026, 09:17 am" or "16 Sep 2026, 09:17 am"
 */
export function formatIndianDateTime(dateStr) {
  if (!dateStr) return '';
  try {
    const normalized = normalizeUtcTimestamp(dateStr);
    const d = new Date(normalized);
    if (isNaN(d.getTime())) return String(dateStr);

    return d.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  } catch (e) {
    return String(dateStr);
  }
}

/**
 * Formats a date only in India Standard Time
 * Example output: "16 Sep 2026"
 */
export function formatIndianDate(dateStr) {
  if (!dateStr) return '';
  try {
    const normalized = normalizeUtcTimestamp(dateStr);
    const d = new Date(normalized);
    if (isNaN(d.getTime())) return String(dateStr);

    return d.toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  } catch (e) {
    return String(dateStr);
  }
}
