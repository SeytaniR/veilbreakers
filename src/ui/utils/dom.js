/**
 * @fileoverview Safe DOM formatting and element utilities for UI components.
 */

/**
 * Escapes HTML special characters to prevent XSS in template strings.
 * @param {string|number} value
 * @returns {string}
 */
export function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Formats seconds into human-readable duration (e.g., "4h 12m").
 * @param {number} totalSec
 * @returns {string}
 */
export function formatDuration(totalSec) {
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${Math.max(1, mins)}m`;
}
