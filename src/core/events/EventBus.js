/**
 * @fileoverview Lightweight synchronous publish/subscribe EventBus for decoupled ECS communication.
 * Zero DOM dependencies.
 */

export class EventBus {
  constructor() {
    /** @type {Map<string, Set<Function>>} */
    this.listeners = new Map();
  }

  /**
   * Subscribes a handler to an event topic.
   * @param {string} event
   * @param {Function} handler
   * @returns {() => void} Unsubscribe callback.
   */
  on(event, handler) {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(handler);
    return () => this.off(event, handler);
  }

  /**
   * Removes a handler from an event topic.
   * @param {string} event
   * @param {Function} handler
   * @returns {void}
   */
  off(event, handler) {
    this.listeners.get(event)?.delete(handler);
  }

  /**
   * Emits an event payload to all registered listeners.
   * @param {string} event
   * @param {*} payload
   * @returns {void}
   */
  emit(event, payload) {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const handler of set) {
      handler(payload);
    }
  }
}
