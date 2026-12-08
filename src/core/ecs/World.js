/**
 * @fileoverview Strict Entity-Component-System (ECS) World container.
 * Entities are numeric IDs; components are plain JSON-serializable objects stored in Maps.
 * Zero DOM dependencies.
 */

export class World {
  constructor() {
    /** @type {number} */
    this.nextEntityId = 1;
    /** @type {Set<number>} */
    this.entities = new Set();
    /** @type {Map<string, Map<number, object>>} */
    this.stores = new Map();
  }

  /**
   * Allocates and registers a new numeric entity ID.
   * @returns {number} Newly created entity ID.
   */
  createEntity() {
    const id = this.nextEntityId++;
    this.entities.add(id);
    return id;
  }

  /**
   * Destroys an entity and removes all of its attached components.
   * @param {number} entityId
   * @returns {boolean} True if entity existed and was removed.
   */
  destroyEntity(entityId) {
    if (!this.entities.has(entityId)) return false;
    this.entities.delete(entityId);
    for (const store of this.stores.values()) {
      store.delete(entityId);
    }
    return true;
  }

  /**
   * Attaches or replaces a plain-data component on an entity.
   * @param {number} entityId
   * @param {string} componentName
   * @param {object} data
   * @returns {object} Stored component reference.
   */
  addComponent(entityId, componentName, data) {
    if (!this.entities.has(entityId)) {
      throw new Error(`Entity ${entityId} does not exist`);
    }
    let store = this.stores.get(componentName);
    if (!store) {
      store = new Map();
      this.stores.set(componentName, store);
    }
    store.set(entityId, data);
    return data;
  }

  /**
   * Retrieves a component attached to an entity.
   * @param {number} entityId
   * @param {string} componentName
   * @returns {object|undefined}
   */
  getComponent(entityId, componentName) {
    return this.stores.get(componentName)?.get(entityId);
  }

  /**
   * Removes a specific component from an entity.
   * @param {number} entityId
   * @param {string} componentName
   * @returns {boolean}
   */
  removeComponent(entityId, componentName) {
    return this.stores.get(componentName)?.delete(entityId) ?? false;
  }

  /**
   * Checks whether an entity currently has all specified components.
   * @param {number} entityId
   * @param {...string} componentNames
   * @returns {boolean}
   */
  hasComponents(entityId, ...componentNames) {
    if (!this.entities.has(entityId)) return false;
    for (const name of componentNames) {
      if (!this.stores.get(name)?.has(entityId)) return false;
    }
    return true;
  }

  /**
   * Queries all entities possessing every requested component.
   * @param {...string} componentNames
   * @returns {number[]} Array of matching entity IDs.
   */
  query(...componentNames) {
    if (componentNames.length === 0) return Array.from(this.entities);
    const firstStore = this.stores.get(componentNames[0]);
    if (!firstStore || firstStore.size === 0) return [];
    const results = [];
    for (const entityId of firstStore.keys()) {
      let matches = true;
      for (let i = 1; i < componentNames.length; i++) {
        if (!this.stores.get(componentNames[i])?.has(entityId)) {
          matches = false;
          break;
        }
      }
      if (matches) results.push(entityId);
    }
    return results;
  }

  /**
   * Serializes the entire ECS World into a plain JSON-safe snapshot.
   * @returns {{ nextEntityId: number, entities: number[], components: Record<string, Array<[number, object]>> }}
   */
  serialize() {
    const components = {};
    for (const [name, store] of this.stores.entries()) {
      components[name] = Array.from(store.entries());
    }
    return {
      nextEntityId: this.nextEntityId,
      entities: Array.from(this.entities),
      components
    };
  }

  /**
   * Restores the ECS World from a serialized snapshot.
   * @param {{ nextEntityId: number, entities: number[], components: Record<string, Array<[number, object]>> }} snapshot
   * @returns {void}
   */
  deserialize(snapshot) {
    this.nextEntityId = snapshot?.nextEntityId ?? 1;
    this.entities = new Set(snapshot?.entities ?? []);
    this.stores = new Map();
    const components = snapshot?.components ?? {};
    for (const [name, entries] of Object.entries(components)) {
      this.stores.set(name, new Map(entries));
    }
  }
}
