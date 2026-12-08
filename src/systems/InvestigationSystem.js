/**
 * @fileoverview Investigation system handling passive and active clue gathering,
 * permanent weakness discovery, and Chapter Boss unlocking.
 */

export class InvestigationSystem {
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
   * Advances passive investigation timers during idle play.
   * @param {object} gameState
   * @param {number} dt
   * @returns {void}
   */
  tick(gameState, dt) {
    if (gameState.activeHunt) return;
    const config = this.catalogs.get('config').balance;

    if (gameState.investigateCooldownSec > 0) {
      gameState.investigateCooldownSec = Math.max(0, gameState.investigateCooldownSec - dt);
    }

    const chapter = gameState.chapter;
    if (!chapter || chapter.bossUnlocked) return;

    const tierBonus = this.getInvestigationMultiplier(gameState);
    gameState.passiveClueTimerSec = (gameState.passiveClueTimerSec || 0) + dt * tierBonus;

    const interval = config.passiveClueIntervalSec || 6;
    if (gameState.passiveClueTimerSec >= interval) {
      gameState.passiveClueTimerSec -= interval;
      this.grantClue(gameState, 1);
    }
  }

  /**
   * Computes investigation speed multiplier from Org Tier and permanent relics.
   * @param {object} gameState
   * @returns {number}
   */
  getInvestigationMultiplier(gameState) {
    const tier = this.catalogs.findById('orgTiers', gameState.orgTierId);
    let mult = tier?.investigationBonus ?? 1;
    const codexCount = gameState.inventory?.iron_codex || 0;
    if (codexCount > 0) {
      const codex = this.catalogs.findById('items', 'iron_codex');
      mult += codex?.effect?.amount ?? 0.25;
    }
    return mult;
  }

  /**
   * Triggers active player investigation if off cooldown.
   * @param {object} gameState
   * @returns {boolean} True if investigation succeeded.
   */
  investigateNow(gameState) {
    if (gameState.investigateCooldownSec > 0) return false;
    const config = this.catalogs.get('config').balance;
    gameState.investigateCooldownSec = config.activeInvestigateCooldownSec || 2.5;
    this.grantClue(gameState, 1);
    return true;
  }

  /**
   * Adds clues to the current chapter, uncovers monster weaknesses, and unlocks the Boss.
   * @param {object} gameState
   * @param {number} [amount=1]
   * @returns {void}
   */
  grantClue(gameState, amount = 1) {
    const ch = gameState.chapter;
    if (!ch) return;
    ch.cluesCurrent = Math.min(ch.cluesRequired, ch.cluesCurrent + amount);

    const boss = this.catalogs.findById('monsters', ch.bossMonsterId);
    const minor = this.catalogs.findById('monsters', ch.minorMonsterId);
    const allWeaknesses = Array.from(new Set([...(minor?.weaknesses || []), ...(boss?.weaknesses || [])]));

    let revealed = null;
    for (const tag of allWeaknesses) {
      if (!ch.discoveredWeaknesses.includes(tag)) {
        ch.discoveredWeaknesses.push(tag);
        revealed = tag;
        break;
      }
    }

    if (ch.cluesCurrent >= ch.cluesRequired) {
      ch.bossUnlocked = true;
    }

    this.eventBus.emit('investigation:clue', {
      cluesCurrent: ch.cluesCurrent,
      cluesRequired: ch.cluesRequired,
      revealedWeakness: revealed,
      bossUnlocked: ch.bossUnlocked
    });
  }
}
