/**
 * @fileoverview Organization progression, Arsenal & Relics shop (`canBeLost` vs permanent),
 * and permanent Bestiary panel.
 */

import { esc } from '../utils/dom.js';

/**
 * Renders the Base / Organization / Arsenal / Bestiary panel HTML.
 * @param {object} ctx
 * @param {import('../../core/engine/SimulationKernel.js').SimulationKernel} ctx.kernel
 * @param {import('../../core/i18n/I18nService.js').I18nService} ctx.i18n
 * @returns {string}
 */
export function renderBasePanel({ kernel, i18n }) {
  const current = kernel.org.getCurrentTier(kernel.state.orgTierId);
  const next = kernel.org.getNextTier(kernel.state.orgTierId);
  const canUpgrade = kernel.org.canUpgrade(kernel.state);
  const tiers = [...(kernel.catalogs.get('orgTiers') || [])].sort((a, b) => a.rank - b.rank);
  const items = kernel.catalogs.get('items') || [];
  const bestiaryEntries = Object.entries(kernel.state.bestiary || {});

  const ladderHtml = tiers
    .map((t) => {
      const active = t.id === current.id;
      const reached = t.rank <= current.rank;
      return `<span class="vb-pill ${active ? 'vb-pill--amber' : reached ? 'vb-pill--teal' : ''}">${esc(t.badgeIcon)} ${esc(i18n.t(t.nameKey))}</span>`;
    })
    .join('');

  const itemsHtml = items
    .map((item) => {
      const qty = kernel.state.inventory[item.id] || 0;
      const ownedRelic = item.type === 'relic' && qty > 0;
      const canAfford = (kernel.state.resources.silver || 0) >= item.costSilver;
      return `
        <div style="padding:8px;background:var(--bg-inset);border:1px solid var(--ink-border);border-radius:var(--radius-sm);margin-bottom:6px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
            <strong style="font-size:0.84rem">${esc(i18n.t(item.nameKey))}</strong>
            <span class="vb-pill ${item.canBeLost ? 'vb-pill--crimson' : 'vb-pill--amber'}">
              ${esc(i18n.t(item.canBeLost ? 'squad.canBeLost' : 'squad.cannotBeLost'))}
            </span>
          </div>
          <p style="font-size:0.75rem;color:var(--text-ash);margin:4px 0 6px">${esc(i18n.t(item.descKey))}</p>
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span style="font-size:0.75rem;color:var(--text-ash)">${ownedRelic ? esc(i18n.t('base.relicOwned')) : esc(i18n.t('base.qty', { qty }))}</span>
            <button class="vb-btn" data-action="buy-item" data-item="${esc(item.id)}" ${ownedRelic || !canAfford ? 'disabled' : ''}>
              ${ownedRelic ? '✓' : esc(i18n.t('base.buyItem', { cost: item.costSilver }))}
            </button>
          </div>
        </div>
      `;
    })
    .join('');

  const bestiaryHtml = bestiaryEntries.length === 0
    ? `<p style="font-size:0.78rem;color:var(--text-ash)">${esc(i18n.t('base.bestiaryEmpty'))}</p>`
    : bestiaryEntries
        .map(([monsterId, data]) => {
          const m = kernel.catalogs.findById('monsters', monsterId);
          if (!m) return '';
          const wPills = (data.weaknesses || m.weaknesses || [])
            .map((w) => `<span class="vb-pill vb-pill--amber">${esc(i18n.t(`tag.${w}`))}</span>`)
            .join('');
          return `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--ink-border);gap:6px">
              <div>
                <div style="font-weight:700;font-size:0.82rem">${esc(i18n.t(m.nameKey))}</div>
                <div style="font-size:0.72rem;color:var(--text-ash)">${esc(i18n.t('base.defeatedCount', { count: data.count }))}</div>
              </div>
              <div style="display:flex;gap:3px;flex-wrap:wrap">${wPills}</div>
            </div>
          `;
        })
        .join('');

  return `
    <div class="vb-panel">
      <h2 class="vb-title">${esc(i18n.t('base.orgTitle'))}</h2>
      <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px">${ladderHtml}</div>
      <div style="font-size:0.86rem;font-weight:700">${esc(current.badgeIcon)} ${esc(i18n.t(current.nameKey))}</div>
      <p style="font-size:0.76rem;color:var(--text-ash);margin:4px 0 8px">${esc(i18n.t(current.descKey))}</p>
      <div style="font-size:0.76rem;color:var(--text-bone);margin-bottom:8px">
        ${esc(i18n.t('base.squadCap', { max: current.maxSquadSize }))} · ${esc(i18n.t('base.offlineMult', { mult: current.offlineBonusMultiplier }))}
      </div>
      ${
        next
          ? `<button class="vb-btn vb-btn--amber" style="width:100%" data-action="upgrade-org" ${!canUpgrade ? 'disabled' : ''}>
              ${esc(i18n.t('base.upgradeBtn', {
                next: i18n.t(next.nameKey),
                silver: next.unlockCost.silver,
                influence: next.unlockCost.influence,
                chapter: next.unlockCost.minChapter
              }))}
            </button>`
          : `<div class="vb-pill vb-pill--amber">${esc(i18n.t('base.maxTier'))}</div>`
      }
    </div>

    <div class="vb-panel">
      <h2 class="vb-title">${esc(i18n.t('base.inventoryTitle'))}</h2>
      ${itemsHtml}
    </div>

    <div class="vb-panel">
      <h2 class="vb-title">${esc(i18n.t('base.bestiaryTitle'))}</h2>
      ${bestiaryHtml}
    </div>
  `;
}
