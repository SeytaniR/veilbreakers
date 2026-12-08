/**
 * @fileoverview Passive offline road patrol calculator.
 * Rewards capped low-risk minor hunts when returning after >= 60s away.
 * Guarantees 0 deaths, 0 desertions, and 0 chapter/boss advancement while offline.
 */

export class OfflineProgressSystem {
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
   * Computes passive offline gains without modifying squad survival or chapter progress.
   * @param {object} gameState
   * @param {number} lastActiveMs
   * @param {number} [nowMs=Date.now()]
   * @param {number} [squadCount=1]
   * @returns {{ elapsedSec: number, huntsCompleted: number, silver: number, intel: number }|null}
   */
  calculate(gameState, lastActiveMs, nowMs = Date.now(), squadCount = 1) {
    if (!lastActiveMs || squadCount <= 0) return null;
    const rawElapsedSec = Math.max(0, Math.floor((nowMs - lastActiveMs) / 1000));
    if (rawElapsedSec < 60) return null;

    const balance = this.catalogs.get('config').balance;
    const capSec = (balance.offlineCapHours || 8) * 3600;
    const clampedSec = Math.min(capSec, rawElapsedSec);
    const interval = balance.offlineHuntIntervalSec || 300;
    const huntsCompleted = Math.floor(clampedSec / interval);
    if (huntsCompleted <= 0) return null;

    const minorMonster = this.catalogs.findById('monsters', gameState.chapter?.minorMonsterId)
      || (this.catalogs.get('monsters') || [])[0];
    const orgTier = this.catalogs.findById('orgTiers', gameState.orgTierId);
    const orgMult = orgTier?.offlineBonusMultiplier ?? 1.0;
    const passiveMult = balance.offlineRewardMultiplier ?? 0.45;
    const chapterScale = 1 + ((gameState.chapter?.chapterNumber || 1) - 1) * 0.18;

    const silver = Math.max(1, Math.round(huntsCompleted * minorMonster.rewards.silver * passiveMult * orgMult * chapterScale));
    const intel = Math.max(1, Math.round(huntsCompleted * minorMonster.rewards.intel * passiveMult * orgMult));

    const report = {
      elapsedSec: clampedSec,
      huntsCompleted,
      silver,
      intel
    };
    this.eventBus.emit('offline:report', report);
    return report;
  }

  /**
   * Applies claimed offline patrol resources safely.
   * @param {object} gameState
   * @param {{ silver: number, intel: number }} report
   * @returns {void}
   */
  applyReport(gameState, report) {
    if (!report) return;
    gameState.resources.silver += report.silver || 0;
    gameState.resources.intel += report.intel || 0;
  }
}
