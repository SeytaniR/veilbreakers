/**
 * @fileoverview Salted SHA-256 PIN verification and session guard for /gm and /admin routes.
 * Includes attempt throttling to deter brute-force probing.
 */

const SESSION_KEY_PREFIX = 'veilbreakers.route.auth.';

/**
 * Computes lowercase hex SHA-256 of `salt:pin` using Web Crypto or Node crypto fallback.
 * @param {string} salt
 * @param {string} pin
 * @returns {Promise<string>}
 */
export async function hashPin(salt, pin) {
  const input = `${salt}:${pin}`;
  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    const bytes = new TextEncoder().encode(input);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  const nodeCryptoMod = 'node:crypto';
  const nodeCrypto = await import(/* @vite-ignore */ nodeCryptoMod);
  return nodeCrypto.createHash('sha256').update(input).digest('hex');
}

export class RouteGuard {
  /**
   * @param {'gm'|'admin'} routeKey
   * @param {object} securityConfig
   */
  constructor(routeKey, securityConfig) {
    /** @type {'gm'|'admin'} */
    this.routeKey = routeKey;
    /** @type {object} */
    this.config = securityConfig || {};
    /** @type {number} */
    this.failedAttempts = 0;
    /** @type {number} */
    this.lockedUntilMs = 0;
  }

  /**
   * Returns expected SHA-256 hash for this route.
   * @returns {string}
   */
  getExpectedHash() {
    return this.routeKey === 'admin' ? this.config.adminPinHash : this.config.gmPinHash;
  }

  /**
   * Checks whether this route is already unlocked in the current browser session.
   * @returns {boolean}
   */
  isUnlocked() {
    if (typeof sessionStorage === 'undefined') return false;
    return sessionStorage.getItem(`${SESSION_KEY_PREFIX}${this.routeKey}`) === this.getExpectedHash();
  }

  /**
   * Returns remaining lockout seconds if throttled, else 0.
   * @param {number} [nowMs=Date.now()]
   * @returns {number}
   */
  getLockoutRemainingSec(nowMs = Date.now()) {
    if (nowMs >= this.lockedUntilMs) return 0;
    return Math.ceil((this.lockedUntilMs - nowMs) / 1000);
  }

  /**
   * Attempts to unlock the route with a plaintext PIN.
   * @param {string} pin
   * @param {number} [nowMs=Date.now()]
   * @returns {Promise<{ ok: boolean, lockedSec?: number, remainingAttempts?: number, hash?: string }>}
   */
  async verify(pin, nowMs = Date.now()) {
    const lockSec = this.getLockoutRemainingSec(nowMs);
    if (lockSec > 0) {
      return { ok: false, lockedSec: lockSec };
    }

    const salt = this.config.pinSalt || 'vb-noir-salt-v1';
    const maxAttempts = this.config.maxPinAttempts ?? 5;
    const lockoutSeconds = this.config.lockoutSeconds ?? 30;
    const computed = await hashPin(salt, String(pin).trim());

    if (computed && computed === this.getExpectedHash()) {
      this.failedAttempts = 0;
      this.lockedUntilMs = 0;
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(`${SESSION_KEY_PREFIX}${this.routeKey}`, computed);
      }
      return { ok: true, hash: computed };
    }

    this.failedAttempts += 1;
    if (this.failedAttempts >= maxAttempts) {
      this.lockedUntilMs = nowMs + lockoutSeconds * 1000;
      this.failedAttempts = 0;
      return { ok: false, lockedSec: lockoutSeconds };
    }

    return { ok: false, remainingAttempts: maxAttempts - this.failedAttempts };
  }

  /**
   * Clears unlocked session state.
   * @returns {void}
   */
  lock() {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(`${SESSION_KEY_PREFIX}${this.routeKey}`);
    }
  }
}
