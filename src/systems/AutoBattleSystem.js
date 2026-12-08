/**
 * @fileoverview Fixed-timestep Auto-Battle ECS system.
 * Processes squad card cooldowns, weakness bonus damage, monster counter-attacks,
 * consumables, retreat, and hunter death honoring `LossPolicy.canBeLost`.
 */

export class AutoBattleSystem {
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
   * Advances auto-battle timers, card activations, and monster attacks.
   * @param {object} gameState
   * @param {number} dt
   * @param {object} callbacks
   * @param {(hunt: object) => void} callbacks.onVictory
   * @param {(entityId: number) => void} callbacks.onHunterDeath
   * @param {() => void} callbacks.onSquadWipe
   * @returns {void}
   */
  tick(gameState, dt, { onVictory, onHunterDeath, onSquadWipe }) {
    const hunt = gameState.activeHunt;
    if (!hunt) return;

    const squadIds = this.getAliveSquadIds();
    if (squadIds.length === 0) {
      gameState.activeHunt = null;
      onSquadWipe();
      return;
    }

    const atkBonusMult = this.getRelicAtkMultiplier(gameState);
    const weaknessMult = this.catalogs.get('config').balance.weaknessDamageMultiplier || 1.6;

    // 1. Advance hunter card cooldowns & trigger ready cards
    for (const entityId of squadIds) {
      const stats = this.world.getComponent(entityId, 'Stats');
      const deck = this.world.getComponent(entityId, 'Deck');
      if (!stats || !deck || stats.hp <= 0) continue;

      for (const cardId of deck.cardIds) {
        const card = this.catalogs.findById('cards', cardId);
        if (!card) continue;
        deck.cooldowns[cardId] = Math.max(0, (deck.cooldowns[cardId] ?? 0) - dt * stats.speed);
        if (deck.cooldowns[cardId] <= 0) {
          deck.cooldowns[cardId] = card.cooldownSec;
          this.executeCard({ entityId, card, stats, hunt, squadIds, atkBonusMult, weaknessMult, gameState });
          if (hunt.hp <= 0) {
            gameState.activeHunt = null;
            onVictory(hunt);
            return;
          }
        }
      }
    }

    // 2. Monster attack timer
    hunt.attackTimerSec -= dt;
    if (hunt.attackTimerSec <= 0) {
      hunt.attackTimerSec = hunt.attackIntervalSec;
      const alive = this.getAliveSquadIds();
      if (alive.length > 0) {
        const targetId = alive[Math.floor(Math.random() * alive.length)];
        this.applyMonsterHit(targetId, hunt.atk, onHunterDeath);
      }
      if (this.getAliveSquadIds().length === 0) {
        gameState.activeHunt = null;
        this.eventBus.emit('combat:defeat', { monsterId: hunt.monsterId });
        onSquadWipe();
      }
    }
  }

  /**
   * Executes a single card effect against the enemy or squad.
   * @param {object} ctx
   * @returns {void}
   */
  executeCard({ entityId, card, stats, hunt, squadIds, atkBonusMult, weaknessMult, gameState }) {
    const discovered = gameState.chapter?.discoveredWeaknesses || [];
    const matchedWeakness = card.tags?.some(
      (tag) => hunt.weaknesses.includes(tag) && discovered.includes(tag)
    );
    const rawPower = stats.atk * card.power * atkBonusMult;

    if (card.effectType === 'damage' || card.effectType === 'lifesteal') {
      const amount = Math.max(1, Math.round(rawPower * (matchedWeakness ? weaknessMult : 1)));
      hunt.hp = Math.max(0, hunt.hp - amount);
      if (card.effectType === 'lifesteal') {
        stats.hp = Math.min(stats.maxHp, stats.hp + Math.round(amount * 0.35));
      }
      this.eventBus.emit('combat:card', {
        entityId,
        card,
        amount,
        isWeakness: Boolean(matchedWeakness),
        vfxType: card.vfxType
      });
      return;
    }

    if (card.effectType === 'shield' || card.effectType === 'ward') {
      const shieldAmt = Math.max(4, Math.round(rawPower * 0.75));
      const targets = card.effectType === 'ward' ? squadIds : [entityId];
      for (const tid of targets) {
        const c = this.world.getComponent(tid, 'Combatant');
        if (c) c.shield += Math.round(shieldAmt / (targets.length > 1 ? 1.5 : 1));
      }
      this.eventBus.emit('combat:card', {
        entityId,
        card,
        amount: shieldAmt,
        isWeakness: false,
        vfxType: card.vfxType
      });
      return;
    }

    if (card.effectType === 'heal') {
      let lowestId = entityId;
      let lowestRatio = 2;
      for (const tid of squadIds) {
        const s = this.world.getComponent(tid, 'Stats');
        if (s && s.hp / s.maxHp < lowestRatio) {
          lowestRatio = s.hp / s.maxHp;
          lowestId = tid;
        }
      }
      const targetStats = this.world.getComponent(lowestId, 'Stats');
      const healAmt = Math.max(6, Math.round(rawPower * 1.1));
      if (targetStats) {
        targetStats.hp = Math.min(targetStats.maxHp, targetStats.hp + healAmt);
      }
      this.eventBus.emit('combat:card', {
        entityId,
        card,
        amount: healAmt,
        isWeakness: false,
        vfxType: card.vfxType
      });
    }
  }

  /**
   * Applies monster attack damage to a hunter, absorbing with shield/def and respecting `canBeLost`.
   * @param {number} targetId
   * @param {number} rawDamage
   * @param {(entityId: number) => void} onHunterDeath
   * @returns {void}
   */
  applyMonsterHit(targetId, rawDamage, onHunterDeath) {
    const stats = this.world.getComponent(targetId, 'Stats');
    const combatant = this.world.getComponent(targetId, 'Combatant');
    const lossPolicy = this.world.getComponent(targetId, 'LossPolicy');
    if (!stats || !combatant) return;

    let dmg = Math.max(2, rawDamage - Math.round(stats.def * 0.45));
    if (combatant.shield > 0) {
      const absorbed = Math.min(combatant.shield, dmg);
      combatant.shield -= absorbed;
      dmg -= absorbed;
    }
    stats.hp = Math.max(0, stats.hp - dmg);
    this.eventBus.emit('combat:monsterHit', { entityId: targetId, amount: dmg });

    if (stats.hp <= 0) {
      if (lossPolicy?.canBeLost === false) {
        stats.hp = 1;
      } else {
        onHunterDeath(targetId);
      }
    }
  }

  /**
   * Applies a consumable supply item mid-hunt (`canBeLost: true`).
   * @param {object} gameState
   * @param {string} itemId
   * @param {(hunt: object) => void} onVictory
   * @returns {{ ok: boolean, error?: string }}
   */
  useConsumable(gameState, itemId, onVictory) {
    const item = this.catalogs.findById('items', itemId);
    if (!item || item.type !== 'consumable') return { ok: false, error: 'Not a consumable' };
    if ((gameState.inventory[itemId] || 0) <= 0) return { ok: false, error: 'Out of stock' };
    if (!gameState.activeHunt) return { ok: false, error: 'No active hunt' };

    if (item.canBeLost) {
      gameState.inventory[itemId] -= 1;
    }

    const hunt = gameState.activeHunt;
    const squadIds = this.getAliveSquadIds();
    const { kind, amount, tag } = item.effect;

    if (kind === 'burst_damage') {
      const discovered = gameState.chapter?.discoveredWeaknesses || [];
      const mult = tag && hunt.weaknesses.includes(tag) && discovered.includes(tag)
        ? (this.catalogs.get('config').balance.weaknessDamageMultiplier || 1.6)
        : 1;
      const dmg = Math.round(amount * mult);
      hunt.hp = Math.max(0, hunt.hp - dmg);
      this.eventBus.emit('combat:card', {
        entityId: squadIds[0] || 0,
        card: { id: item.id, vfxType: 'silver_slash' },
        amount: dmg,
        isWeakness: mult > 1,
        vfxType: 'silver_slash'
      });
      if (hunt.hp <= 0) {
        gameState.activeHunt = null;
        onVictory(hunt);
      }
    } else if (kind === 'squad_shield') {
      for (const id of squadIds) {
        const c = this.world.getComponent(id, 'Combatant');
        if (c) c.shield += amount;
      }
      this.eventBus.emit('combat:card', {
        entityId: squadIds[0] || 0,
        card: { id: item.id, vfxType: 'iron_ward' },
        amount,
        isWeakness: false,
        vfxType: 'iron_ward'
      });
    } else if (kind === 'squad_heal') {
      for (const id of squadIds) {
        const s = this.world.getComponent(id, 'Stats');
        if (s) s.hp = Math.min(s.maxHp, s.hp + amount);
      }
      this.eventBus.emit('combat:card', {
        entityId: squadIds[0] || 0,
        card: { id: item.id, vfxType: 'heal_pulse' },
        amount,
        isWeakness: false,
        vfxType: 'heal_pulse'
      });
    }

    return { ok: true };
  }

  /**
   * Restores squad HP/shields slightly between hunts out of combat.
   * @returns {void}
   */
  recoverBetweenHunts() {
    for (const id of this.world.query('Identity', 'Stats', 'Combatant')) {
      const stats = this.world.getComponent(id, 'Stats');
      const combatant = this.world.getComponent(id, 'Combatant');
      const deck = this.world.getComponent(id, 'Deck');
      if (stats) stats.hp = stats.maxHp;
      if (combatant) combatant.shield = 0;
      if (deck) {
        for (const cid of deck.cardIds) deck.cooldowns[cid] = 0;
      }
    }
  }

  /**
   * Returns entity IDs of all living squad members.
   * @returns {number[]}
   */
  getAliveSquadIds() {
    return this.world.query('Identity', 'Stats', 'Combatant').filter((id) => {
      const s = this.world.getComponent(id, 'Stats');
      return s && s.hp > 0;
    });
  }

  /**
   * Computes attack bonus from permanent Veil Lantern relic.
   * @param {object} gameState
   * @returns {number}
   */
  getRelicAtkMultiplier(gameState) {
    const hasLantern = (gameState.inventory?.veil_lantern || 0) > 0;
    if (!hasLantern) return 1;
    const item = this.catalogs.findById('items', 'veil_lantern');
    return 1 + (item?.effect?.amount ?? 0.15);
  }
}
