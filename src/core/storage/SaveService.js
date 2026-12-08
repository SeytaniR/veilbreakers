/**
 * @fileoverview Versioned save persistence with deterministic FNV-1a salted tamper-detection
 * signature, UTF-8 safe base64 encoding, schema migration, and import/export helpers.
 */

const SAVE_STORAGE_KEY = 'veilbreakers.save.v1';
const SIGN_SALT = 'vb-save-integrity-9478';

/**
 * Deterministic 64-bit-like dual FNV-1a checksum hex string for synchronous save signing.
 * @param {string} text
 * @returns {string}
 */
function computeSignature(text) {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  const salted = `${SIGN_SALT}:${text}`;
  for (let i = 0; i < salted.length; i++) {
    const code = salted.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + (i & 255);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * UTF-8 safe base64 encoder working in both browser and Node.
 * @param {string} str
 * @returns {string}
 */
function toBase64(str) {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(str, 'utf8').toString('base64');
  }
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

/**
 * UTF-8 safe base64 decoder working in both browser and Node.
 * @param {string} b64
 * @returns {string}
 */
function fromBase64(b64) {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(b64, 'base64').toString('utf8');
  }
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export class SaveService {
  /**
   * @param {number} [schemaVersion=1]
   */
  constructor(schemaVersion = 1) {
    /** @type {number} */
    this.schemaVersion = schemaVersion;
  }

  /**
   * Wraps and signs a plain state object into an integrity-checked save envelope string.
   * @param {object} state
   * @returns {string}
   */
  encode(state) {
    const payload = JSON.stringify({
      v: this.schemaVersion,
      savedAt: Date.now(),
      data: state
    });
    const sig = computeSignature(payload);
    return `VB1.${sig}.${toBase64(payload)}`;
  }

  /**
   * Verifies signature and decodes a save envelope string.
   * @param {string} code
   * @returns {{ ok: boolean, state?: object, savedAt?: number, error?: string }}
   */
  decode(code) {
    try {
      if (typeof code !== 'string' || !code.startsWith('VB1.')) {
        return { ok: false, error: 'Unsupported save format' };
      }
      const parts = code.trim().split('.');
      if (parts.length !== 3) return { ok: false, error: 'Malformed save envelope' };
      const [, sig, b64] = parts;
      const payload = fromBase64(b64);
      if (computeSignature(payload) !== sig) {
        return { ok: false, error: 'Checksum mismatch' };
      }
      const parsed = JSON.parse(payload);
      const migrated = this.migrate(parsed);
      return { ok: true, state: migrated.data, savedAt: migrated.savedAt };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  /**
   * Applies forward schema migrations if an older save version is loaded.
   * @param {{ v: number, savedAt: number, data: object }} envelope
   * @returns {{ v: number, savedAt: number, data: object }}
   */
  migrate(envelope) {
    const out = { ...envelope };
    if (!out.v) out.v = 1;
    out.v = this.schemaVersion;
    return out;
  }

  /**
   * Saves state into localStorage.
   * @param {object} state
   * @returns {string} Encoded envelope.
   */
  saveLocal(state) {
    const encoded = this.encode(state);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SAVE_STORAGE_KEY, encoded);
    }
    return encoded;
  }

  /**
   * Loads and verifies state from localStorage.
   * @returns {{ ok: boolean, state?: object, savedAt?: number, error?: string }}
   */
  loadLocal() {
    if (typeof localStorage === 'undefined') {
      return { ok: false, error: 'No localStorage' };
    }
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return { ok: false, error: 'No save found' };
    return this.decode(raw);
  }

  /**
   * Clears local save data.
   * @returns {void}
   */
  clearLocal() {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(SAVE_STORAGE_KEY);
    }
  }
}
