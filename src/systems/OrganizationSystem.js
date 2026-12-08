/**
 * @fileoverview Organization progression system (Grupo -> Facção -> Guilda -> Bunker -> Ordem do Códice).
 * All organization tiers are `canBeLost: false` permanent progression.
 */

export class OrganizationSystem {
  /**
   * @param {import('../core/data/CatalogRepository.js').CatalogRepository} catalogs
   * @param {import('../core/events/EventBus.js').EventBus} eventBus
   */
  constructor(catalogs, eventBus) {
    /** @type {import('../core/data/CatalogRepository.js').CatalogRepository} */
    this.catalogs = catalogs;
    /** @type {import('../core/events/EventBus.js').EventBus} */
    this.eventBus = eventBus;
  }

  /**
   * Returns current tier definition.
   * @param {string} orgTierId
   * @returns {object}
   */
  getCurrentTier(orgTierId) {
    const tiers = this.catalogs.get('orgTiers') || [];
    return tiers.find((t) => t.id === orgTierId) || tiers[0];
  }

  /**
   * Returns next tier definition or null if already at apex rank.
   * @param {string} orgTierId
   * @returns {object|null}
   */
  getNextTier(orgTierId) {
    const tiers = [...(this.catalogs.get('orgTiers') || [])].sort((a, b) => a.rank - b.rank);
    const idx = tiers.findIndex((t) => t.id === orgTierId);
    if (idx < 0 || idx >= tiers.length - 1) return null;
    return tiers[idx + 1];
  }

  /**
   * Checks whether the player satisfies Silver, Influence, and Chapter requirements for next tier.
   * @param {object} gameState
   * @returns {boolean}
   */
  canUpgrade(gameState) {
    const next = this.getNextTier(gameState.orgTierId);
    if (!next) return false;
    const cost = next.unlockCost || {};
    return (
      (gameState.resources.silver || 0) >= (cost.silver || 0) &&
      (gameState.resources.influence || 0) >= (cost.influence || 0) &&
      (gameState.chapter?.chapterNumber || 1) >= (cost.minChapter || 1)
    );
  }

  /**
   * Upgrades the organization to the next tier and deducts costs.
   * @param {object} gameState
   * @returns {{ ok: boolean, tier?: object }}
   */
  upgrade(gameState) {
    if (!this.canUpgrade(gameState)) return { ok: false };
    const next = this.getNextTier(gameState.orgTierId);
    const cost = next.unlockCost || {};
    gameState.resources.silver -= cost.silver || 0;
    gameState.resources.influence -= cost.influence || 0;
    gameState.orgTierId = next.id;
    this.eventBus.emit('org:upgraded', { tier: next });
    return { ok: true, tier: next };
  }
}
