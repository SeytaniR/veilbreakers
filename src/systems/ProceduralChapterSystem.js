/**
 * @fileoverview Procedural endless chapter generator.
 * Deterministically builds infinite supernatural cases, monster scaling, and chapter bosses
 * from data catalogs without hardcoded story scripts.
 */

/**
 * Deterministic 32-bit hash helper for procedural chapter seeding.
 * @param {number} chapterNum
 * @param {number} [salt=17]
 * @returns {number}
 */
function seededIndex(chapterNum, salt = 17) {
  let x = (chapterNum * 2654435761 + salt * 1597334677) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x85ebca6b) >>> 0;
  x ^= x >>> 13;
  return x >>> 0;
}

export class ProceduralChapterSystem {
  /**
   * @param {import('../core/data/CatalogRepository.js').CatalogRepository} catalogs
   */
  constructor(catalogs) {
    /** @type {import('../core/data/CatalogRepository.js').CatalogRepository} */
    this.catalogs = catalogs;
  }

  /**
   * Generates a scaled procedural chapter state for chapter `chapterNumber`.
   * @param {number} chapterNumber
   * @returns {object}
   */
  generateChapter(chapterNumber) {
    const ch = Math.max(1, Math.floor(chapterNumber));
    const templates = this.catalogs.get('chapterTemplates');
    const monsters = this.catalogs.get('monsters') || [];
    const regularMonsters = monsters.filter((m) => !m.isBoss);
    const bosses = monsters.filter((m) => m.isBoss);

    const prefixKey = templates.casePrefixes[seededIndex(ch, 11) % templates.casePrefixes.length];
    const nounKey = templates.caseNouns[seededIndex(ch, 23) % templates.caseNouns.length];
    const locationKey = templates.locations[seededIndex(ch, 37) % templates.locations.length];
    const twist = templates.twistModifiers[seededIndex(ch, 53) % templates.twistModifiers.length];

    const minorMonster = regularMonsters[seededIndex(ch, 71) % Math.max(1, regularMonsters.length)];
    const bossPoolIds = templates.bossPool?.length ? templates.bossPool : bosses.map((b) => b.id);
    const bossId = bossPoolIds[seededIndex(ch, 89) % bossPoolIds.length];
    const bossMonster = this.catalogs.findById('monsters', bossId) || bosses[0] || minorMonster;

    const scale = 1 + (ch - 1) * 0.28;
    const cluesRequired = Math.min(8, 3 + Math.floor((ch - 1) / 2));

    const clueKeys = [];
    for (let i = 0; i < cluesRequired; i++) {
      const key = templates.clueTemplates[seededIndex(ch, 101 + i * 7) % templates.clueTemplates.length];
      clueKeys.push(key);
    }

    return {
      chapterNumber: ch,
      prefixKey,
      nounKey,
      locationKey,
      twist,
      minorMonsterId: minorMonster.id,
      bossMonsterId: bossMonster.id,
      cluesCurrent: 0,
      cluesRequired,
      clueKeys,
      discoveredWeaknesses: [],
      scaleFactor: Number(scale.toFixed(3)),
      bossUnlocked: false
    };
  }

  /**
   * Instantiates scaled combat stats for a chapter's minor monster or boss.
   * @param {object} chapterState
   * @param {boolean} isBoss
   * @returns {object}
   */
  createEncounter(chapterState, isBoss) {
    const monsterId = isBoss ? chapterState.bossMonsterId : chapterState.minorMonsterId;
    const template = this.catalogs.findById('monsters', monsterId);
    const twist = chapterState.twist || { hpMult: 1, atkMult: 1, rewardMult: 1 };
    const scale = chapterState.scaleFactor || 1;

    const maxHp = Math.round(template.baseStats.hp * scale * (twist.hpMult ?? 1));
    const atk = Math.round(template.baseStats.atk * (1 + (scale - 1) * 0.72) * (twist.atkMult ?? 1));
    const rewardScale = (1 + (chapterState.chapterNumber - 1) * 0.22) * (twist.rewardMult ?? 1);

    return {
      monsterId: template.id,
      nameKey: template.nameKey,
      descKey: template.descKey,
      isBoss: Boolean(isBoss),
      portrait: template.portrait,
      weaknesses: [...template.weaknesses],
      hp: maxHp,
      maxHp,
      atk,
      attackIntervalSec: template.baseStats.attackIntervalSec || 2.2,
      attackTimerSec: template.baseStats.attackIntervalSec || 2.2,
      rewards: {
        silver: Math.round(template.rewards.silver * rewardScale),
        intel: Math.round(template.rewards.intel * (1 + (chapterState.chapterNumber - 1) * 0.1)),
        influence: Math.round(template.rewards.influence * rewardScale)
      }
    };
  }
}
