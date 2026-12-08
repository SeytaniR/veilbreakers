/**
 * @fileoverview Pure JSON-serializable ECS component factories.
 * Components hold only plain data — never methods or DOM references.
 */

/**
 * Creates an Identity component for a hunter or supernatural ally.
 * @param {object} opts
 * @returns {object}
 */
export function createIdentity({
  archetypeId,
  name,
  species = 'human',
  isSupernatural = false,
  puristStrictness = 0,
  portrait = '/assets/hunter-drifter.svg'
}) {
  return {
    archetypeId,
    name,
    species,
    isSupernatural: Boolean(isSupernatural),
    puristStrictness: Number(puristStrictness) || 0,
    portrait
  };
}

/**
 * Creates a Stats component.
 * @param {{ hp: number, atk: number, def?: number, speed?: number }} stats
 * @returns {object}
 */
export function createStats({ hp, atk, def = 4, speed = 1 }) {
  return {
    hp: Math.max(1, Math.round(hp)),
    maxHp: Math.max(1, Math.round(hp)),
    atk: Math.max(1, Math.round(atk)),
    def: Math.max(0, Math.round(def)),
    speed: Math.max(0.2, Number(speed) || 1)
  };
}

/**
 * Creates a Combatant state component.
 * @param {object} [opts]
 * @returns {object}
 */
export function createCombatant({ active = true, shield = 0, wardCharges = 0 } = {}) {
  return {
    active: Boolean(active),
    shield: Math.max(0, Math.round(shield)),
    wardCharges: Math.max(0, Math.round(wardCharges))
  };
}

/**
 * Creates a Deck component tracking card IDs and per-card cooldown timers.
 * @param {string[]} cardIds
 * @returns {object}
 */
export function createDeck(cardIds = []) {
  const cooldowns = {};
  for (const id of cardIds) {
    cooldowns[id] = 0;
  }
  return {
    cardIds: [...cardIds],
    cooldowns
  };
}

/**
 * Creates a Loyalty component tracking morale and desertion risk.
 * @param {number} [current=85]
 * @param {number} [max=100]
 * @returns {object}
 */
export function createLoyalty(current = 85, max = 100) {
  return {
    current: Math.max(0, Math.min(max, current)),
    max
  };
}

/**
 * Creates a mandatory LossPolicy component indicating whether the entity can be permanently lost.
 * @param {boolean} [canBeLost=true]
 * @returns {{ canBeLost: boolean }}
 */
export function createLossPolicy(canBeLost = true) {
  return {
    canBeLost: Boolean(canBeLost)
  };
}

/**
 * Creates an Origin component recording where and when the entity joined.
 * @param {number} [recruitedChapter=1]
 * @param {string} [source='recruit']
 * @returns {{ recruitedChapter: number, source: string }}
 */
export function createOrigin(recruitedChapter = 1, source = 'recruit') {
  return {
    recruitedChapter,
    source
  };
}
