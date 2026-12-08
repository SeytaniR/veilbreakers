/**
 * @fileoverview Top status header displaying organization rank, resources, chapter,
 * language toggle (pt-BR/en-US), audio toggle, and Save Backup modal trigger.
 */

import { esc } from '../utils/dom.js';

/**
 * Renders the HeaderBar HTML string.
 * @param {object} ctx
 * @param {import('../../core/engine/SimulationKernel.js').SimulationKernel} ctx.kernel
 * @param {import('../../core/i18n/I18nService.js').I18nService} ctx.i18n
 * @param {import('../../core/audio/AudioEngine.js').AudioEngine} ctx.audio
 * @returns {string}
 */
export function renderHeaderBar({ kernel, i18n, audio }) {
  const tier = kernel.org.getCurrentTier(kernel.state.orgTierId);
  const res = kernel.state.resources;
  const ch = kernel.state.chapter.chapterNumber;

  return `
    <header class="vb-header">
      <div class="vb-brand">
        <span style="font-size:1.25rem">${esc(tier?.badgeIcon || '🧭')}</span>
        <div>
          <h1 class="vb-brand__title">${esc(i18n.t('app.title'))}</h1>
          <div style="font-size:0.72rem;color:var(--text-ash)">${esc(i18n.t(tier?.nameKey || ''))} · ${esc(i18n.t('header.chapter', { chapter: ch }))}</div>
        </div>
      </div>

      <div class="vb-resources">
        <span class="vb-pill vb-pill--silver">🪙 ${esc(i18n.t('header.silver'))}: ${res.silver}</span>
        <span class="vb-pill vb-pill--amber">🔎 ${esc(i18n.t('header.intel'))}: ${res.intel}</span>
        <span class="vb-pill vb-pill--teal">🕯️ ${esc(i18n.t('header.influence'))}: ${res.influence}</span>
      </div>

      <div class="vb-header__actions">
        <button class="vb-btn" data-action="toggle-lang">${esc(i18n.t('header.langLabel'))}</button>
        <button class="vb-btn" data-action="toggle-audio">${esc(i18n.t(audio.enabled ? 'header.audioOn' : 'header.audioOff'))}</button>
        <button class="vb-btn" data-action="open-save">${esc(i18n.t('header.saveTools'))}</button>
      </div>
    </header>
  `;
}

/**
 * Renders the Save Backup Export/Import modal.
 * @param {import('../../core/i18n/I18nService.js').I18nService} i18n
 * @param {string} codeValue
 * @param {string} statusMsg
 * @returns {string}
 */
export function renderSaveModal(i18n, codeValue = '', statusMsg = '') {
  return `
    <div class="vb-modal-backdrop" data-modal="save">
      <div class="vb-panel vb-modal">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
          <h2 class="vb-title" style="margin:0">${esc(i18n.t('save.modalTitle'))}</h2>
          <button class="vb-btn" data-action="close-save">✕</button>
        </div>
        <textarea class="vb-input" id="vb-save-code" rows="4" style="width:100%;font-family:var(--font-mono)" placeholder="${esc(i18n.t('save.placeholder'))}">${esc(codeValue)}</textarea>
        ${statusMsg ? `<p style="font-size:0.8rem;color:var(--accent-amber);margin:6px 0">${esc(statusMsg)}</p>` : ''}
        <div class="vb-actions-row" style="margin-top:10px">
          <button class="vb-btn vb-btn--amber" data-action="export-save">${esc(i18n.t('save.exportBtn'))}</button>
          <button class="vb-btn vb-btn--teal" data-action="import-save">${esc(i18n.t('save.importBtn'))}</button>
          <button class="vb-btn vb-btn--crimson" data-action="wipe-save">${esc(i18n.t('save.resetBtn'))}</button>
        </div>
      </div>
    </div>
  `;
}
