/**
 * @fileoverview Auto-Battle Arena stage component displaying the current creature/boss,
 * squad cards with live card cooldowns, consumables quick-bar, and hunt controls.
 */

import { esc } from '../utils/dom.js';

/**
 * Renders the Battle Arena HTML inside the center stage.
 * @param {object} ctx
 * @param {import('../../core/engine/SimulationKernel.js').SimulationKernel} ctx.kernel
 * @param {import('../../core/i18n/I18nService.js').I18nService} ctx.i18n
 * @returns {string}
 */
export function renderBattleArena({ kernel, i18n }) {
  const hunt = kernel.state.activeHunt;
  const ch = kernel.state.chapter;
  const squadIds = kernel.roster.getSquadIds();
  const consumables = (kernel.catalogs.get('items') || []).filter((it) => it.type === 'consumable');

  const monsterHtml = hunt
    ? (() => {
        const hpRatio = Math.max(0, Math.min(1, hunt.hp / hunt.maxHp));
        const weakHtml = hunt.weaknesses
          .map((w) => {
            const known = ch.discoveredWeaknesses.includes(w);
            return `<span class="vb-pill ${known ? 'vb-pill--amber' : ''}">${known ? esc(i18n.t(`tag.${w}`)) : esc(i18n.t('arena.unknownWeakness'))}</span>`;
          })
          .join('');
        return `
          <div class="vb-monster-box">
            <img class="vb-portrait" src="${esc(hunt.portrait)}" alt="${esc(i18n.t(hunt.nameKey))}" />
            <div style="flex:1;min-width:0">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                <strong style="font-family:var(--font-display);font-size:1.05rem">${esc(i18n.t(hunt.nameKey))}</strong>
                ${hunt.isBoss ? `<span class="vb-pill vb-pill--crimson">${esc(i18n.t('arena.bossBadge'))}</span>` : ''}
                <span style="font-size:0.74rem;color:var(--text-ash)">${esc(i18n.t('arena.nextAttack', { sec: hunt.attackTimerSec.toFixed(1) }))}</span>
              </div>
              <div style="font-size:0.78rem;color:var(--text-ash);margin:4px 0">${esc(i18n.t('arena.hp', { current: hunt.hp, max: hunt.maxHp }))} · ATK ${hunt.atk}</div>
              <div class="vb-bar"><div class="vb-bar__fill vb-bar__fill--hp" style="transform:scaleX(${hpRatio})"></div></div>
              <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:6px;align-items:center">
                <span style="font-size:0.72rem;color:var(--text-ash)">${esc(i18n.t('arena.weaknesses'))}:</span>
                ${weakHtml}
              </div>
            </div>
          </div>
        `;
      })()
    : `
      <div class="vb-monster-box" style="justify-content:space-between;flex-wrap:wrap">
        <div>
          <strong style="font-family:var(--font-display);font-size:1.05rem;color:var(--accent-amber)">${esc(i18n.t('arena.idleTitle'))}</strong>
          <p style="margin:4px 0 0;font-size:0.8rem;color:var(--text-ash)">${esc(i18n.t('arena.idleHint'))}</p>
        </div>
      </div>
    `;

  const squadHtml = squadIds.length === 0
    ? `<div class="vb-panel" style="color:var(--accent-crimson)">${esc(i18n.t('arena.noSquad'))}</div>`
    : `<div class="vb-squad-grid">${squadIds.map((id) => renderUnitCard(kernel, i18n, id)).join('')}</div>`;

  const controlsHtml = hunt
    ? `
      <div class="vb-actions-row">
        <button class="vb-btn vb-btn--crimson" data-action="retreat-hunt">${esc(i18n.t('arena.retreat'))}</button>
        <span style="font-size:0.76rem;color:var(--text-ash)">${esc(i18n.t('arena.consumables'))}:</span>
        ${consumables.map((item) => {
          const qty = kernel.state.inventory[item.id] || 0;
          return `<button class="vb-btn" data-action="use-item" data-item="${esc(item.id)}" ${qty <= 0 ? 'disabled' : ''}>${esc(i18n.t(item.nameKey))} (${qty})</button>`;
        }).join('')}
      </div>
    `
    : `
      <div class="vb-actions-row">
        <button class="vb-btn vb-btn--amber" data-action="start-minor" ${squadIds.length === 0 ? 'disabled' : ''}>${esc(i18n.t('arena.startMinor'))}</button>
        <button class="vb-btn vb-btn--crimson" data-action="start-boss" ${!ch.bossUnlocked || squadIds.length === 0 ? 'disabled' : ''}>
          ${ch.bossUnlocked ? esc(i18n.t('arena.startBoss')) : esc(i18n.t('arena.bossLocked', { clues: ch.cluesCurrent, req: ch.cluesRequired }))}
        </button>
      </div>
    `;

  return `${monsterHtml}${controlsHtml}${squadHtml}`;
}

/**
 * Renders an individual hunter/ally card with live HP, loyalty, and card cooldown bars.
 * @param {import('../../core/engine/SimulationKernel.js').SimulationKernel} kernel
 * @param {import('../../core/i18n/I18nService.js').I18nService} i18n
 * @param {number} id
 * @returns {string}
 */
function renderUnitCard(kernel, i18n, id) {
  const ident = kernel.world.getComponent(id, 'Identity');
  const stats = kernel.world.getComponent(id, 'Stats');
  const combatant = kernel.world.getComponent(id, 'Combatant');
  const deck = kernel.world.getComponent(id, 'Deck');
  const loyalty = kernel.world.getComponent(id, 'Loyalty');
  const loss = kernel.world.getComponent(id, 'LossPolicy');

  const hpRatio = Math.max(0, Math.min(1, stats.hp / stats.maxHp));
  const chips = (deck?.cardIds || []).map((cid) => {
    const card = kernel.catalogs.findById('cards', cid);
    if (!card) return '';
    const rem = deck.cooldowns[cid] ?? 0;
    const progress = Math.max(0, Math.min(1, 1 - rem / card.cooldownSec));
    const tags = (card.tags || []).map((t) => i18n.t(`tag.${t}`)).join('/');
    return `
      <div class="vb-card-chip">
        <div style="display:flex;justify-content:space-between;gap:4px">
          <span>${esc(i18n.t(card.nameKey))}</span>
          <span style="color:var(--text-ash)">${esc(tags)}</span>
        </div>
        <div class="vb-bar" style="height:4px;margin-top:3px">
          <div class="vb-bar__fill vb-bar__fill--teal" style="transform:scaleX(${progress})"></div>
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="vb-unit-card">
      <div class="vb-unit-card__head">
        <img class="vb-portrait vb-portrait--sm" src="${esc(ident.portrait)}" alt="${esc(i18n.t(ident.name))}" />
        <div style="min-width:0;flex:1">
          <div style="font-weight:700;font-size:0.86rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(i18n.t(ident.name))}</div>
          <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:2px">
            <span class="vb-pill ${ident.isSupernatural ? 'vb-pill--teal' : ''}">${esc(i18n.t(`squad.species.${ident.species}`))}</span>
            ${combatant.shield > 0 ? `<span class="vb-pill vb-pill--silver">🛡️ ${combatant.shield}</span>` : ''}
            <span class="vb-pill ${loss?.canBeLost ? 'vb-pill--crimson' : 'vb-pill--amber'}">${loss?.canBeLost ? '☠️' : '🛡️'}</span>
          </div>
        </div>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:0.72rem;color:var(--text-ash)">
        <span>${esc(i18n.t('arena.hp', { current: stats.hp, max: stats.maxHp }))}</span>
        <span>${esc(i18n.t('arena.loyalty', { value: loyalty?.current ?? 100 }))}</span>
      </div>
      <div class="vb-bar"><div class="vb-bar__fill vb-bar__fill--hp" style="transform:scaleX(${hpRatio})"></div></div>
      <div class="vb-card-chips">${chips}</div>
    </div>
  `;
}
