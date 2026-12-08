/**
 * @fileoverview Centralized repository for all game data catalogs.
 * Loads default JSON catalogs, overlays /admin overrides from localStorage,
 * validates mandatory `canBeLost` contracts, and syncs edits to disk in Vite dev mode.
 */

import configDefault from '../../data/config.json' with { type: 'json' };
import orgTiersDefault from '../../data/orgTiers.json' with { type: 'json' };
import archetypesDefault from '../../data/archetypes.json' with { type: 'json' };
import cardsDefault from '../../data/cards.json' with { type: 'json' };
import monstersDefault from '../../data/monsters.json' with { type: 'json' };
import itemsDefault from '../../data/items.json' with { type: 'json' };
import chapterTemplatesDefault from '../../data/chapterTemplates.json' with { type: 'json' };
import ptBrDefault from '../../data/locales/pt-BR.json' with { type: 'json' };
import enUsDefault from '../../data/locales/en-US.json' with { type: 'json' };

const OVERRIDE_STORAGE_KEY = 'veilbreakers.admin.overrides.v1';

/**
 * Deep-clones a JSON-serializable value.
 * @template T
 * @param {T} val
 * @returns {T}
 */
function clone(val) {
  return JSON.parse(JSON.stringify(val));
}

export const CATALOG_NAMES = [
  'config',
  'orgTiers',
  'archetypes',
  'cards',
  'monsters',
  'items',
  'chapterTemplates',
  'locales/pt-BR',
  'locales/en-US'
];

export class CatalogRepository {
  /**
   * @param {object} [options]
   * @param {import('../events/EventBus.js').EventBus} [options.eventBus]
   * @param {Record<string, *>} [options.initialOverrides]
   */
  constructor({ eventBus = null, initialOverrides = null } = {}) {
    /** @type {import('../events/EventBus.js').EventBus|null} */
    this.eventBus = eventBus;
    /** @type {Record<string, *>} */
    this.defaults = {
      config: clone(configDefault),
      orgTiers: clone(orgTiersDefault),
      archetypes: clone(archetypesDefault),
      cards: clone(cardsDefault),
      monsters: clone(monstersDefault),
      items: clone(itemsDefault),
      chapterTemplates: clone(chapterTemplatesDefault),
      'locales/pt-BR': clone(ptBrDefault),
      'locales/en-US': clone(enUsDefault)
    };
    /** @type {Record<string, *>} */
    this.catalogs = clone(this.defaults);
    this.loadOverrides(initialOverrides);
  }

  /**
   * Loads persisted /admin catalog overrides from localStorage or provided map.
   * @param {Record<string, *>|null} explicitOverrides
   * @returns {void}
   */
  loadOverrides(explicitOverrides = null) {
    let overrides = explicitOverrides;
    if (!overrides && typeof localStorage !== 'undefined') {
      try {
        const raw = localStorage.getItem(OVERRIDE_STORAGE_KEY);
        overrides = raw ? JSON.parse(raw) : null;
      } catch {
        overrides = null;
      }
    }
    if (overrides && typeof overrides === 'object') {
      for (const name of CATALOG_NAMES) {
        if (overrides[name] !== undefined) {
          this.catalogs[name] = clone(overrides[name]);
        }
      }
    }
  }

  /**
   * Persists current non-default catalog overrides to localStorage.
   * @returns {void}
   */
  persistOverrides() {
    if (typeof localStorage === 'undefined') return;
    const overrides = {};
    for (const name of CATALOG_NAMES) {
      if (JSON.stringify(this.catalogs[name]) !== JSON.stringify(this.defaults[name])) {
        overrides[name] = this.catalogs[name];
      }
    }
    localStorage.setItem(OVERRIDE_STORAGE_KEY, JSON.stringify(overrides));
  }

  /**
   * Retrieves a catalog by name.
   * @param {string} name
   * @returns {*}
   */
  get(name) {
    return this.catalogs[name];
  }

  /**
   * Finds a single item by `id` within an array catalog.
   * @param {string} catalogName
   * @param {string} id
   * @returns {object|undefined}
   */
  findById(catalogName, id) {
    const list = this.catalogs[catalogName];
    if (!Array.isArray(list)) return undefined;
    return list.find((entry) => entry.id === id);
  }

  /**
   * Validates that array-based gameplay catalogs enforce boolean `canBeLost` on every entry.
   * @param {string} catalogName
   * @param {*} data
   * @returns {{ valid: boolean, error?: string }}
   */
  validateCatalog(catalogName, data) {
    const arrayCatalogs = new Set(['orgTiers', 'archetypes', 'cards', 'monsters', 'items']);
    if (arrayCatalogs.has(catalogName)) {
      if (!Array.isArray(data)) return { valid: false, error: 'Catalog must be an array' };
      for (const item of data) {
        if (!item || typeof item !== 'object' || !item.id) {
          return { valid: false, error: 'Every catalog entry must have a valid id' };
        }
        if (typeof item.canBeLost !== 'boolean') {
          return { valid: false, error: `Entry "${item.id}" is missing boolean canBeLost` };
        }
      }
    }
    return { valid: true };
  }

  /**
   * Replaces a catalog in memory and persists locally.
   * @param {string} catalogName
   * @param {*} data
   * @returns {{ ok: boolean, error?: string }}
   */
  updateCatalog(catalogName, data) {
    if (!CATALOG_NAMES.includes(catalogName)) {
      return { ok: false, error: `Unknown catalog: ${catalogName}` };
    }
    const validation = this.validateCatalog(catalogName, data);
    if (!validation.valid) {
      return { ok: false, error: validation.error };
    }
    this.catalogs[catalogName] = clone(data);
    this.persistOverrides();
    this.eventBus?.emit('catalog:updated', { catalogName, data: this.catalogs[catalogName] });
    return { ok: true };
  }

  /**
   * Saves a catalog directly to `src/data/*.json` via Vite dev middleware.
   * @param {string} catalogName
   * @param {string} adminPinHash
   * @returns {Promise<{ ok: boolean, file?: string, error?: string }>}
   */
  async saveCatalogToDisk(catalogName, adminPinHash) {
    if (typeof fetch === 'undefined') {
      return { ok: false, error: 'Fetch unavailable' };
    }
    try {
      const res = await fetch('/__admin/save-catalog', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Pin-Hash': adminPinHash
        },
        body: JSON.stringify({
          catalogName,
          data: this.catalogs[catalogName]
        })
      });
      const json = await res.json();
      return json;
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  /**
   * Exports all catalogs as a single portable JSON object.
   * @returns {Record<string, *>}
   */
  exportPack() {
    return clone(this.catalogs);
  }

  /**
   * Imports a full JSON catalog pack after validating every catalog.
   * @param {Record<string, *>} pack
   * @returns {{ ok: boolean, error?: string }}
   */
  importPack(pack) {
    if (!pack || typeof pack !== 'object') {
      return { ok: false, error: 'Invalid pack object' };
    }
    for (const name of CATALOG_NAMES) {
      if (pack[name] !== undefined) {
        const res = this.validateCatalog(name, pack[name]);
        if (!res.valid) return { ok: false, error: `${name}: ${res.error}` };
      }
    }
    for (const name of CATALOG_NAMES) {
      if (pack[name] !== undefined) {
        this.catalogs[name] = clone(pack[name]);
        this.eventBus?.emit('catalog:updated', { catalogName: name, data: this.catalogs[name] });
      }
    }
    this.persistOverrides();
    return { ok: true };
  }

  /**
   * Clears all local overrides and restores default catalogs.
   * @returns {void}
   */
  resetDefaults() {
    this.catalogs = clone(this.defaults);
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(OVERRIDE_STORAGE_KEY);
    }
    for (const name of CATALOG_NAMES) {
      this.eventBus?.emit('catalog:updated', { catalogName: name, data: this.catalogs[name] });
    }
  }
}
