/**
 * @fileoverview Modal presenting safe passive offline patrol gains upon returning to the game.
 */

import { esc, formatDuration } from '../utils/dom.js';

/**
 * Renders the Offline Report modal HTML.
 * @param {import('../../core/i18n/I18nService.js').I18nService} i18n
 * @param {{ elapsedSec: number, huntsCompleted: number, silver: number, intel: number }} report
 * @returns {string}
 */
export function renderOfflineReportModal(i18n, report) {
  if (!report) return '';
  return `
    <div class="vb-modal-backdrop" data-modal="offline">
      <div class="vb-panel vb-modal">
        <h2 class="vb-title">${esc(i18n.t('offline.title'))}</h2>
        <p style="font-size:0.86rem;margin:0 0 8px">${esc(i18n.t('offline.subtitle', { duration: formatDuration(report.elapsedSec) }))}</p>
        <div style="background:var(--bg-inset);padding:10px;border-radius:6px;border:1px solid var(--ink-border);margin-bottom:8px">
          <div style="font-size:0.85rem;margin-bottom:4px">${esc(i18n.t('offline.hunts', { count: report.huntsCompleted }))}</div>
          <div style="font-size:0.9rem;font-weight:700;color:var(--accent-amber)">${esc(i18n.t('offline.rewards', { silver: report.silver, intel: report.intel }))}</div>
        </div>
        <p style="font-size:0.76rem;color:var(--accent-teal);margin:0 0 12px">${esc(i18n.t('offline.safetyNote'))}</p>
        <button class="vb-btn vb-btn--amber" style="width:100%" data-action="claim-offline">${esc(i18n.t('offline.claim'))}</button>
      </div>
    </div>
  `;
}
