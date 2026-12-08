/**
 * @fileoverview Squad roster management and Recruitment Market panel.
 * Highlights human vs. supernatural ideological tension and `canBeLost` risk per unit.
 */

import { esc } from '../utils/dom.js';

/**
 * Renders the Squad & Recruitment panel HTML.
 * @param {object} ctx
 * @param {import('../../core/engine/SimulationKernel.js').SimulationKernel} ctx.kernel
 * @param {import('../../core/i18n/I18nService.js').I18nService} ctx.i18n
 * @returns {string}
 */
export function renderSquadPanel({ kernel, i18n }) {
  const squadIds = kernel.roster.getSquadIds();
  const tier = kernel.org.getCurrentTier(kernel.state.orgTierId);
  const tension = kernel.roster.hasSupernaturalTension();
  const penalty = kernel.catalogs.get('config').balance.puristPenaltyPerSupernatural || 12;
  const refreshCost = kernel.catalogs.get('config').balance.recruitRefreshCostSilver || 40;
  const isFull = squadIds.length >= tier.maxSquadSize;

  const rosterRows = squadIds
    .map((id) => {
      const ident = kernel.world.getComponent(id, 'Identity');
      const stats = kernel.world.getComponent(id, 'Stats');
      const loyalty = kernel.world.getComponent(id, 'Loyalty');
      const loss = kernel.world.getComponent(id, 'LossPolicy');
      return `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid var(--ink-border)">
          <div style="display:flex;align-items:center;gap:8px;min-width:0">
            <img class="vb-portrait vb-portrait--sm" src="${esc(ident.portrait)}" alt="" />
            <div style="min-width:0">
              <div style="font-weight:700;font-size:0.84rem">${esc(i18n.t(ident.name))}</div>
              <div style="font-size:0.72rem;color:var(--text-ash)">
                ATK ${stats.atk} · HP ${stats.maxHp} · ${esc(i18n.t('arena.loyalty', { value: loyalty.current }))}
              </div>
              <span class="vb-pill ${loss?.canBeLost ? 'vb-pill--crimson' : 'vb-pill--amber'}" style="margin-top:2px">
                ${esc(i18n.t(loss?.canBeLost ? 'squad.canBeLost' : 'squad.cannotBeLost'))}
              </span>
            </div>
          </div>
          <button class="vb-btn" data-action="dismiss-member" data-entity="${id}" ${squadIds.length <= 1 || kernel.state.activeHunt ? 'disabled' : ''}>
            ${esc(i18n.t('squad.dismiss'))}
          </button>
        </div>
      `;
    })
    .join('');

  const marketRows = (kernel.state.marketArchetypeIds || [])
    .map((archId) => {
      const arch = kernel.catalogs.findById('archetypes', archId);
      if (!arch) return '';
      const canAfford = (kernel.state.resources.silver || 0) >= arch.recruitCost;
      return `
        <div style="padding:8px;background:var(--bg-inset);border:1px solid var(--ink-border);border-radius:var(--radius-sm);margin-bottom:8px">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
            <img class="vb-portrait vb-portrait--sm" src="${esc(arch.portrait)}" alt="" />
            <div style="flex:1;min-width:0">
              <div style="font-weight:700;font-size:0.86rem">${esc(i18n.t(arch.nameKey))}</div>
              <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:2px">
                <span class="vb-pill ${arch.isSupernatural ? 'vb-pill--teal' : ''}">${esc(i18n.t(`squad.species.${arch.species}`))}</span>
                <span class="vb-pill ${arch.canBeLost ? 'vb-pill--crimson' : 'vb-pill--amber'}">${esc(i18n.t(arch.canBeLost ? 'squad.canBeLost' : 'squad.cannotBeLost'))}</span>
              </div>
            </div>
          </div>
          <p style="font-size:0.76rem;color:var(--text-ash);margin:4px 0 6px">${esc(i18n.t(arch.descKey))}</p>
          <button class="vb-btn vb-btn--teal" style="width:100%" data-action="recruit" data-archetype="${esc(arch.id)}" ${isFull || !canAfford ? 'disabled' : ''}>
            ${isFull ? esc(i18n.t('squad.full')) : esc(i18n.t('squad.recruit', { cost: arch.recruitCost }))}
          </button>
        </div>
      `;
    })
    .join('');

  return `
    <div class="vb-panel">
      <h2 class="vb-title">${esc(i18n.t('squad.activeTitle', { count: squadIds.length, max: tier.maxSquadSize }))}</h2>
      ${tension ? `<div style="padding:6px 8px;margin-bottom:8px;border:1px solid var(--accent-crimson);border-radius:6px;font-size:0.75rem;color:#f09aa2">${esc(i18n.t('squad.tensionWarn', { penalty }))}</div>` : ''}
      ${rosterRows}
    </div>

    <div class="vb-panel">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:6px">
        <h2 class="vb-title" style="margin:0">${esc(i18n.t('squad.marketTitle'))}</h2>
        <button class="vb-btn" data-action="refresh-market" ${(kernel.state.resources.silver || 0) < refreshCost ? 'disabled' : ''}>
          ${esc(i18n.t('squad.refreshMarket', { cost: refreshCost }))}
        </button>
      </div>
      ${marketRows}
    </div>
  `;
}
