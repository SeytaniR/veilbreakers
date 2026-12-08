/**
 * @fileoverview Procedural Chapter Investigation panel showing case narrative, clue meter,
 * discovered weaknesses, active Investigate action, and the chronological Field Log.
 */

import { esc } from '../utils/dom.js';

/**
 * Renders the Investigation & Field Log panel HTML.
 * @param {object} ctx
 * @param {import('../../core/engine/SimulationKernel.js').SimulationKernel} ctx.kernel
 * @param {import('../../core/i18n/I18nService.js').I18nService} ctx.i18n
 * @returns {string}
 */
export function renderInvestigationPanel({ kernel, i18n }) {
  const ch = kernel.state.chapter;
  const title = `${i18n.t(ch.prefixKey)} ${i18n.t(ch.nounKey)}`;
  const ratio = Math.max(0, Math.min(1, ch.cluesCurrent / Math.max(1, ch.cluesRequired)));
  const cd = kernel.state.investigateCooldownSec || 0;
  const latestClueIdx = Math.max(0, Math.min(ch.clueKeys.length - 1, ch.cluesCurrent - 1));
  const clueHint = ch.cluesCurrent > 0 ? i18n.t(ch.clueKeys[latestClueIdx]) : '';

  const weakPills = ch.discoveredWeaknesses.length
    ? ch.discoveredWeaknesses.map((w) => `<span class="vb-pill vb-pill--amber">${esc(i18n.t(`tag.${w}`))}</span>`).join('')
    : `<span style="font-size:0.78rem;color:var(--text-ash)">${esc(i18n.t('case.noneDiscovered'))}</span>`;

  const logsHtml = kernel.state.logs
    .slice(0, 12)
    .map((entry) => {
      const resolvedVars = { ...entry.vars };
      if (resolvedVars.tag) resolvedVars.tag = i18n.t(`tag.${resolvedVars.tag}`);
      if (resolvedVars.monster) resolvedVars.monster = i18n.t(resolvedVars.monster);
      if (resolvedVars.name) resolvedVars.name = i18n.t(resolvedVars.name);
      if (resolvedVars.tier) resolvedVars.tier = i18n.t(resolvedVars.tier);
      if (resolvedVars.item) resolvedVars.item = i18n.t(resolvedVars.item);
      return `<div class="vb-log-item vb-log-item--${esc(entry.tone || 'neutral')}">${esc(i18n.t(entry.key, resolvedVars))}</div>`;
    })
    .join('');

  return `
    <div class="vb-panel">
      <h2 class="vb-title">${esc(i18n.t('case.chapterTitle', { chapter: ch.chapterNumber, title }))}</h2>
      <div style="font-size:0.8rem;color:var(--text-ash);margin-bottom:4px">${esc(i18n.t('case.location', { location: i18n.t(ch.locationKey) }))}</div>
      <div style="font-size:0.78rem;color:var(--accent-crimson);margin-bottom:10px">${esc(i18n.t('case.twist', { twist: i18n.t(ch.twist.nameKey) }))}</div>

      <div style="display:flex;justify-content:space-between;font-size:0.8rem;margin-bottom:4px">
        <span>${esc(i18n.t('case.cluesProgress', { current: ch.cluesCurrent, required: ch.cluesRequired }))}</span>
      </div>
      <div class="vb-bar" style="margin-bottom:8px">
        <div class="vb-bar__fill vb-bar__fill--amber" style="transform:scaleX(${ratio})"></div>
      </div>

      ${clueHint ? `<p style="font-size:0.78rem;font-style:italic;color:var(--text-bone);margin:0 0 8px">"${esc(clueHint)}"</p>` : ''}
      ${ch.bossUnlocked ? `<p style="font-size:0.8rem;color:var(--accent-teal);font-weight:700;margin:0 0 8px">${esc(i18n.t('case.bossReady'))}</p>` : ''}

      <button class="vb-btn vb-btn--amber" style="width:100%;margin-bottom:10px" data-action="investigate" ${cd > 0 || kernel.state.activeHunt ? 'disabled' : ''}>
        ${cd > 0 ? esc(i18n.t('case.investigateCooldown', { sec: cd.toFixed(1) })) : esc(i18n.t('case.investigateBtn'))}
      </button>

      <div style="font-size:0.78rem;color:var(--text-ash);margin-bottom:4px">${esc(i18n.t('case.discoveredWeaknesses'))}</div>
      <div style="display:flex;flex-wrap:wrap;gap:4px">${weakPills}</div>
    </div>

    <div class="vb-panel">
      <h2 class="vb-title">${esc(i18n.t('case.logTitle'))}</h2>
      <div class="vb-log-list">${logsHtml}</div>
    </div>
  `;
}
