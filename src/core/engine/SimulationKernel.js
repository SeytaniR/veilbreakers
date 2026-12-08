/**
 * @fileoverview Thin dependency-injected SimulationKernel composing the ECS World,
 * EventBus, CatalogRepository, SaveService, and all 6 gameplay systems.
 * Zero DOM references.
 */

import { World } from '../ecs/World.js';
import { EventBus } from '../events/EventBus.js';
import { ProceduralChapterSystem } from '../../systems/ProceduralChapterSystem.js';
import { InvestigationSystem } from '../../systems/InvestigationSystem.js';
import { AutoBattleSystem } from '../../systems/AutoBattleSystem.js';
import { RosterAndLoyaltySystem } from '../../systems/RosterAndLoyaltySystem.js';
import { OrganizationSystem } from '../../systems/OrganizationSystem.js';
import { OfflineProgressSystem } from '../../systems/OfflineProgressSystem.js';

export class SimulationKernel {
  /**
   * @param {object} deps
   * @param {import('../data/CatalogRepository.js').CatalogRepository} deps.catalogs
   * @param {import('../storage/SaveService.js').SaveService} deps.saveService
   * @param {EventBus} [deps.eventBus]
   */
  constructor({ catalogs, saveService, eventBus = new EventBus() }) {
    /** @type {World} */
    this.world = new World();
    /** @type {EventBus} */
    this.eventBus = eventBus;
    /** @type {import('../data/CatalogRepository.js').CatalogRepository} */
    this.catalogs = catalogs;
    /** @type {import('../storage/SaveService.js').SaveService} */
    this.saveService = saveService;

    /** @type {ProceduralChapterSystem} */
    this.chapters = new ProceduralChapterSystem(catalogs);
    /** @type {InvestigationSystem} */
    this.investigation = new InvestigationSystem(catalogs, eventBus);
    /** @type {AutoBattleSystem} */
    this.battle = new AutoBattleSystem(this.world, catalogs, eventBus);
    /** @type {RosterAndLoyaltySystem} */
    this.roster = new RosterAndLoyaltySystem(this.world, catalogs, eventBus);
    /** @type {OrganizationSystem} */
    this.org = new OrganizationSystem(catalogs, eventBus);
    /** @type {OfflineProgressSystem} */
    this.offline = new OfflineProgressSystem(catalogs, eventBus);

    /** @type {number} */
    this.speedMultiplier = 1;
    /** @type {object|null} */
    this.pendingOfflineReport = null;
    /** @type {object} */
    this.state = this.createInitialState();

    this.bindLogListeners();
  }

  /**
   * Builds a clean initial game state structure.
   * @returns {object}
   */
  createInitialState() {
    const chapter = this.chapters.generateChapter(1);
    return {
      orgTierId: 'crew',
      resources: { silver: 90, intel: 0, influence: 0 },
      inventory: { silver_shells: 2, salt_flare: 1, holy_vial: 1 },
      bestiary: {},
      chapter,
      activeHunt: null,
      marketArchetypeIds: ['drifter', 'occultist', 'purist_veteran'],
      investigateCooldownSec: 0,
      passiveClueTimerSec: 0,
      lastActiveAt: Date.now(),
      logs: []
    };
  }

  /**
   * Starts a fresh campaign or restores from SaveService.
   * @param {boolean} [ignoreSave=false]
   * @returns {void}
   */
  boot(ignoreSave = false) {
    if (!ignoreSave) {
      const loaded = this.saveService.loadLocal();
      if (loaded.ok && loaded.state) {
        this.restoreSnapshot(loaded.state, loaded.savedAt);
        return;
      }
    }
    this.world = new World();
    this.battle.world = this.world;
    this.roster.world = this.world;
    this.state = this.createInitialState();
    this.roster.spawnMember('drifter', 1, 'starter');
    this.roster.spawnMember('occultist', 1, 'starter');
    this.state.marketArchetypeIds = this.roster.generateMarket(this.state.orgTierId);
    this.save();
  }

  /**
   * Restores ECS World and state from a saved snapshot, calculating offline gains.
   * @param {object} snapshot
   * @param {number} savedAt
   * @returns {void}
   */
  restoreSnapshot(snapshot, savedAt) {
    this.world.deserialize(snapshot.world);
    this.state = { ...this.createInitialState(), ...snapshot.gameState };
    this.state.activeHunt = null;
    this.battle.recoverBetweenHunts();
    const squadCount = this.roster.getSquadIds().length;
    if (squadCount === 0) {
      this.roster.ensureSurvivorAfterWipe(this.state.chapter.chapterNumber);
    }
    const lastMs = this.state.lastActiveAt || savedAt;
    this.pendingOfflineReport = this.offline.calculate(
      this.state,
      lastMs,
      Date.now(),
      this.roster.getSquadIds().length
    );
  }

  /**
   * Subscribes internal field log records to EventBus topics.
   * @returns {void}
   */
  bindLogListeners() {
    const pushLog = (key, vars = {}, tone = 'neutral') => {
      this.state.logs.unshift({ ts: Date.now(), key, vars, tone });
      if (this.state.logs.length > 25) this.state.logs.length = 25;
    };
    this.eventBus.on('investigation:clue', ({ cluesCurrent, cluesRequired, revealedWeakness }) => {
      pushLog('log.clueFound', { current: cluesCurrent, required: cluesRequired }, 'amber');
      if (revealedWeakness) pushLog('log.weaknessFound', { tag: revealedWeakness }, 'teal');
    });
    this.eventBus.on('roster:death', ({ name }) => pushLog('log.death', { name }, 'crimson'));
    this.eventBus.on('roster:desertion', ({ name }) => pushLog('log.desertion', { name }, 'crimson'));
    this.eventBus.on('roster:wipeRecovered', () => pushLog('squad.wipeNotice', {}, 'amber'));
    this.eventBus.on('org:upgraded', ({ tier }) => pushLog('log.upgraded', { tier: tier.nameKey }, 'amber'));
  }

  /**
   * Advances simulation systems by `dt` seconds.
   * @param {number} dt
   * @returns {void}
   */
  tick(dt) {
    const scaledDt = Math.min(0.25, Math.max(0, dt)) * this.speedMultiplier;
    this.investigation.tick(this.state, scaledDt);
    this.battle.tick(this.state, scaledDt, {
      onVictory: (hunt) => this.handleHuntVictory(hunt),
      onHunterDeath: (entityId) => this.roster.handleHunterDeath(entityId),
      onSquadWipe: () => this.roster.ensureSurvivorAfterWipe(this.state.chapter.chapterNumber)
    });
    this.state.lastActiveAt = Date.now();
    this.eventBus.emit('sim:tick', { dt: scaledDt });
  }

  /**
   * Handles hunt victory rewards, bestiary cataloging, chapter advancement, and loyalty check.
   * @param {object} hunt
   * @returns {void}
   */
  handleHuntVictory(hunt) {
    this.state.resources.silver += hunt.rewards.silver;
    this.state.resources.intel += hunt.rewards.intel;
    this.state.resources.influence += hunt.rewards.influence;

    const entry = this.state.bestiary[hunt.monsterId] || { count: 0, weaknesses: hunt.weaknesses };
    entry.count += 1;
    this.state.bestiary[hunt.monsterId] = entry;

    this.state.logs.unshift({
      ts: Date.now(),
      key: 'log.victory',
      vars: hunt.rewards,
      tone: 'teal'
    });

    if (hunt.isBoss) {
      const nextNum = this.state.chapter.chapterNumber + 1;
      this.state.chapter = this.chapters.generateChapter(nextNum);
      this.state.logs.unshift({
        ts: Date.now(),
        key: 'log.bossVictory',
        vars: { nextChapter: nextNum },
        tone: 'amber'
      });
    } else if (!this.state.chapter.bossUnlocked) {
      this.investigation.grantClue(this.state, 1);
    }

    this.roster.resolvePostHuntLoyalty(this.state);
    this.roster.ensureSurvivorAfterWipe(this.state.chapter.chapterNumber);
    this.battle.recoverBetweenHunts();
    this.eventBus.emit('combat:victory', { hunt });
    this.save();
  }

  /**
   * Triggers active clue investigation.
   * @returns {boolean}
   */
  investigateNow() {
    const ok = this.investigation.investigateNow(this.state);
    if (ok) this.save();
    return ok;
  }

  /**
   * Starts a minor road hunt or the Chapter Boss hunt.
   * @param {boolean} [isBoss=false]
   * @returns {{ ok: boolean, error?: string }}
   */
  startHunt(isBoss = false) {
    if (this.state.activeHunt) return { ok: false, error: 'Hunt already running' };
    if (this.roster.getSquadIds().length === 0) return { ok: false, error: 'No squad' };
    if (isBoss && !this.state.chapter.bossUnlocked) return { ok: false, error: 'Boss locked' };

    this.battle.recoverBetweenHunts();
    this.state.activeHunt = this.chapters.createEncounter(this.state.chapter, isBoss);
    this.state.logs.unshift({
      ts: Date.now(),
      key: 'log.huntStart',
      vars: { monster: this.state.activeHunt.nameKey },
      tone: 'neutral'
    });
    this.eventBus.emit('hunt:started', { hunt: this.state.activeHunt });
    return { ok: true };
  }

  /**
   * Safely retreats from an active hunt to preserve hunters.
   * @returns {boolean}
   */
  retreatHunt() {
    if (!this.state.activeHunt) return false;
    this.state.activeHunt = null;
    this.battle.recoverBetweenHunts();
    this.state.logs.unshift({ ts: Date.now(), key: 'log.retreat', vars: {}, tone: 'neutral' });
    this.save();
    return true;
  }

  /**
   * Uses a consumable supply item mid-hunt.
   * @param {string} itemId
   * @returns {{ ok: boolean }}
   */
  useItem(itemId) {
    const res = this.battle.useConsumable(this.state, itemId, (hunt) => this.handleHuntVictory(hunt));
    if (res.ok) {
      const item = this.catalogs.findById('items', itemId);
      this.state.logs.unshift({
        ts: Date.now(),
        key: 'log.itemUsed',
        vars: { item: item?.nameKey || itemId },
        tone: 'teal'
      });
      this.save();
    }
    return res;
  }

  /**
   * Purchases a consumable or permanent non-losable relic from the Arsenal.
   * @param {string} itemId
   * @returns {{ ok: boolean }}
   */
  buyItem(itemId) {
    const item = this.catalogs.findById('items', itemId);
    if (!item || (this.state.resources.silver || 0) < item.costSilver) return { ok: false };
    if (item.type === 'relic' && (this.state.inventory[itemId] || 0) >= 1) return { ok: false };
    this.state.resources.silver -= item.costSilver;
    this.state.inventory[itemId] = (this.state.inventory[itemId] || 0) + 1;
    this.save();
    return { ok: true };
  }

  /**
   * Recruits a hunter or supernatural ally if silver and squad capacity allow.
   * @param {string} archetypeId
   * @returns {{ ok: boolean, entityId?: number }}
   */
  recruit(archetypeId) {
    const arch = this.catalogs.findById('archetypes', archetypeId);
    const tier = this.org.getCurrentTier(this.state.orgTierId);
    if (!arch || this.roster.getSquadIds().length >= tier.maxSquadSize) return { ok: false };
    if ((this.state.resources.silver || 0) < arch.recruitCost) return { ok: false };

    this.state.resources.silver -= arch.recruitCost;
    const entityId = this.roster.spawnMember(archetypeId, this.state.chapter.chapterNumber, 'recruit');
    this.state.logs.unshift({ ts: Date.now(), key: 'log.recruited', vars: { name: arch.nameKey }, tone: 'teal' });
    this.save();
    return { ok: true, entityId };
  }

  /**
   * Refreshes recruitment market choices for Silver.
   * @returns {boolean}
   */
  refreshMarket() {
    const cost = this.catalogs.get('config').balance.recruitRefreshCostSilver || 40;
    if ((this.state.resources.silver || 0) < cost) return false;
    this.state.resources.silver -= cost;
    this.state.marketArchetypeIds = this.roster.generateMarket(this.state.orgTierId);
    this.save();
    return true;
  }

  /**
   * Dismisses a squad member cleanly (keeps at least 1 hunter to avoid softlock).
   * @param {number} entityId
   * @returns {boolean}
   */
  dismiss(entityId) {
    if (this.roster.getSquadIds().length <= 1 || this.state.activeHunt) return false;
    const removed = this.world.destroyEntity(entityId);
    if (removed) this.save();
    return removed;
  }

  /**
   * Promotes the organization to the next tier.
   * @returns {{ ok: boolean, tier?: object }}
   */
  upgradeOrg() {
    const res = this.org.upgrade(this.state);
    if (res.ok) {
      this.state.marketArchetypeIds = this.roster.generateMarket(this.state.orgTierId);
      this.save();
    }
    return res;
  }

  /**
   * Claims pending passive offline patrol rewards.
   * @returns {object|null}
   */
  claimOfflineReport() {
    const report = this.pendingOfflineReport;
    if (!report) return null;
    this.offline.applyReport(this.state, report);
    this.pendingOfflineReport = null;
    this.save();
    return report;
  }

  /**
   * Executes sandbox GM actions (only wired by /#/gm route).
   * @param {string} action
   * @param {object} [payload={}]
   * @returns {*}
   */
  gmExecute(action, payload = {}) {
    switch (action) {
      case 'addResources':
        this.state.resources.silver += payload.silver ?? 500;
        this.state.resources.influence += payload.influence ?? 100;
        this.state.resources.intel += payload.intel ?? 50;
        break;
      case 'completeClues':
        this.investigation.grantClue(this.state, this.state.chapter.cluesRequired);
        break;
      case 'nextChapter':
        this.state.activeHunt = null;
        this.state.chapter = this.chapters.generateChapter(this.state.chapter.chapterNumber + 1);
        break;
      case 'setSpeed':
        this.speedMultiplier = Number(payload.speed) || 1;
        break;
      case 'spawnAlly':
        return this.roster.spawnMember(payload.archetypeId || 'fallen_angel', this.state.chapter.chapterNumber, 'gm');
      case 'killFirst': {
        const ids = this.roster.getSquadIds();
        if (ids.length > 0) this.roster.handleHunterDeath(ids[0]);
        this.roster.ensureSurvivorAfterWipe(this.state.chapter.chapterNumber);
        break;
      }
      case 'dropLoyalty':
        for (const id of this.roster.getSquadIds()) {
          const l = this.world.getComponent(id, 'Loyalty');
          if (l) l.current = Math.max(0, l.current - 50);
        }
        this.roster.resolvePostHuntLoyalty(this.state);
        this.roster.ensureSurvivorAfterWipe(this.state.chapter.chapterNumber);
        break;
      case 'simOffline': {
        const hours = payload.hours || 4;
        const report = this.offline.calculate(
          this.state,
          Date.now() - hours * 3600 * 1000,
          Date.now(),
          this.roster.getSquadIds().length
        );
        if (report) this.pendingOfflineReport = report;
        break;
      }
      case 'hardReset':
        this.saveService.clearLocal();
        this.boot(true);
        return true;
      default:
        return false;
    }
    this.save();
    return true;
  }

  /**
   * Persists ECS World and gameState via SaveService.
   * @returns {string}
   */
  save() {
    this.state.lastActiveAt = Date.now();
    return this.saveService.saveLocal({
      world: this.world.serialize(),
      gameState: { ...this.state, activeHunt: null }
    });
  }
}
