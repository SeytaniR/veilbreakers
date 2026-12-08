/**
 * @fileoverview Manages squad recruitment, human vs. supernatural ideological friction,
 * loyalty decay, desertion, permadeath, and softlock-safe squad wipe recovery.
 */

import {
  createIdentity,
  createStats,
  createCombatant,
  createDeck,
  createLoyalty,
  createLossPolicy,
  createOrigin
} from '../core/ecs/components.js';

export class RosterAndLoyaltySystem {
  /**
   * @param {import('../core/ecs/World.js').World} world
   * @param {import('../core/data/CatalogRepository.js').CatalogRepository} catalogs
   * @param {import('../core/events/EventBus.js').EventBus} eventBus
   */
  constructor(world, catalogs, eventBus) {
    /** @type {import('../core/ecs/World.js').World} */
    this.world = world;
    /** @type {import('../core/data/CatalogRepository.js').CatalogRepository} */
    this.catalogs = catalogs;
    /** @type {import('../core/events/EventBus.js').EventBus} */
    this.eventBus = eventBus;
  }

  /**
   * Spawns a hunter or supernatural ally entity into the ECS World.
   * @param {string} archetypeId
   * @param {number} [chapterNumber=1]
   * @param {string} [source='recruit']
   * @param {string|null} [customName=null]
   * @returns {number} Created entity ID.
   */
  spawnMember(archetypeId, chapterNumber = 1, source = 'recruit', customName = null) {
    const arch = this.catalogs.findById('archetypes', archetypeId);
    if (!arch) throw new Error(`Unknown archetype: ${archetypeId}`);

    const entityId = this.world.createEntity();
    this.world.addComponent(entityId, 'Identity', createIdentity({
      archetypeId: arch.id,
      name: customName || arch.nameKey,
      species: arch.species,
      isSupernatural: arch.isSupernatural,
      puristStrictness: arch.puristStrictness,
      portrait: arch.portrait
    }));
    this.world.addComponent(entityId, 'Stats', createStats(arch.baseStats));
    this.world.addComponent(entityId, 'Combatant', createCombatant());
    this.world.addComponent(entityId, 'Deck', createDeck(arch.starterCardIds));
    this.world.addComponent(entityId, 'Loyalty', createLoyalty(arch.isSupernatural ? 78 : 90, 100));
    this.world.addComponent(entityId, 'LossPolicy', createLossPolicy(arch.canBeLost));
    this.world.addComponent(entityId, 'Origin', createOrigin(chapterNumber, source));

    this.eventBus.emit('roster:recruited', { entityId, archetypeId: arch.id });
    return entityId;
  }

  /**
   * Returns current squad entity IDs.
   * @returns {number[]}
   */
  getSquadIds() {
    return this.world.query('Identity', 'Stats', 'LossPolicy');
  }

  /**
   * Checks whether ideological friction exists (human purist + supernatural ally in same squad).
   * @returns {boolean}
   */
  hasSupernaturalTension() {
    const ids = this.getSquadIds();
    let hasSupernatural = false;
    let hasStrictHuman = false;
    for (const id of ids) {
      const ident = this.world.getComponent(id, 'Identity');
      if (ident?.isSupernatural) hasSupernatural = true;
      if (ident && !ident.isSupernatural && ident.puristStrictness > 0) hasStrictHuman = true;
    }
    return hasSupernatural && hasStrictHuman;
  }

  /**
   * Generates available recruitment market choices filtered by current Org Tier.
   * @param {string} orgTierId
   * @returns {string[]} Array of archetype IDs.
   */
  generateMarket(orgTierId) {
    const tiers = this.catalogs.get('orgTiers') || [];
    const currentRank = tiers.find((t) => t.id === orgTierId)?.rank ?? 1;
    const rankById = new Map(tiers.map((t) => [t.id, t.rank]));

    const eligible = (this.catalogs.get('archetypes') || []).filter(
      (a) => (rankById.get(a.minOrgTier) ?? 1) <= currentRank
    );
    const pool = [...eligible];
    const picks = [];
    while (picks.length < 3 && pool.length > 0) {
      const idx = Math.floor(Math.random() * pool.length);
      picks.push(pool.splice(idx, 1)[0].id);
    }
    return picks;
  }

  /**
   * Applies post-hunt loyalty updates and evaluates desertion risk (`canBeLost`).
   * @param {object} gameState
   * @param {(rng?: number) => number} [rngFn=Math.random]
   * @returns {number[]} Entity IDs that deserted.
   */
  resolvePostHuntLoyalty(gameState, rngFn = Math.random) {
    const ids = this.getSquadIds();
    const supernaturalCount = ids.filter((id) => this.world.getComponent(id, 'Identity')?.isSupernatural).length;
    const config = this.catalogs.get('config').balance;
    const hasStabilizer = (gameState.inventory?.bunker_key || 0) > 0;
    const stabilizerFactor = hasStabilizer
      ? 1 - (this.catalogs.findById('items', 'bunker_key')?.effect?.amount ?? 0.35)
      : 1;

    const deserted = [];
    for (const id of ids) {
      const ident = this.world.getComponent(id, 'Identity');
      const loyalty = this.world.getComponent(id, 'Loyalty');
      const lossPolicy = this.world.getComponent(id, 'LossPolicy');
      if (!ident || !loyalty) continue;

      if (!ident.isSupernatural && supernaturalCount > 0 && ident.puristStrictness > 0) {
        const drop = Math.round(
          supernaturalCount * (config.puristPenaltyPerSupernatural || 12) * ident.puristStrictness * stabilizerFactor
        );
        loyalty.current = Math.max(0, loyalty.current - drop);
      } else {
        loyalty.current = Math.min(loyalty.max, loyalty.current + 3);
      }

      if (
        lossPolicy?.canBeLost !== false &&
        loyalty.current <= (config.desertionLoyaltyThreshold ?? 25) &&
        rngFn() < (config.desertionBaseChance ?? 0.35)
      ) {
        const name = ident.name;
        this.world.destroyEntity(id);
        deserted.push(id);
        this.eventBus.emit('roster:desertion', { entityId: id, name });
      }
    }
    return deserted;
  }

  /**
   * Permanently removes a fallen hunter if `LossPolicy.canBeLost` is true.
   * @param {number} entityId
   * @returns {boolean} True if removed.
   */
  handleHunterDeath(entityId) {
    const ident = this.world.getComponent(entityId, 'Identity');
    const lossPolicy = this.world.getComponent(entityId, 'LossPolicy');
    if (lossPolicy?.canBeLost === false) return false;
    const name = ident?.name || 'Hunter';
    this.world.destroyEntity(entityId);
    this.eventBus.emit('roster:death', { entityId, name });
    return true;
  }

  /**
   * Guarantees the player is never softlocked after a full squad wipe:
   * preserves all `canBeLost: false` items/rank/bestiary and provides a free rookie drifter.
   * @param {number} chapterNumber
   * @returns {number|null} Spawned rookie entity ID if squad was empty.
   */
  ensureSurvivorAfterWipe(chapterNumber) {
    if (this.getSquadIds().length > 0) return null;
    const rookieId = this.spawnMember('drifter', chapterNumber, 'wipe_recovery');
    this.eventBus.emit('roster:wipeRecovered', { entityId: rookieId });
    return rookieId;
  }
}
