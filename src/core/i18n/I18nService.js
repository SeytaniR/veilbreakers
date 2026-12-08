/**
 * @fileoverview Internationalization (i18n) service supporting dynamic catalog reloads,
 * variable interpolation ({key}), and persistent locale switching (pt-BR / en-US).
 */

const LOCALE_STORAGE_KEY = 'veilbreakers.locale.v1';

export class I18nService {
  /**
   * @param {Record<string, Record<string, string>>} localesMap
   * @param {string} [defaultLocale='pt-BR']
   */
  constructor(localesMap = {}, defaultLocale = 'pt-BR') {
    /** @type {Record<string, Record<string, string>>} */
    this.locales = { ...localesMap };
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(LOCALE_STORAGE_KEY) : null;
    /** @type {string} */
    this.currentLocale = saved && this.locales[saved] ? saved : defaultLocale;
    /** @type {Set<Function>} */
    this.subscribers = new Set();
  }

  /**
   * Replaces or updates a locale dictionary (used when /admin updates copy live).
   * @param {string} localeCode
   * @param {Record<string, string>} dict
   * @returns {void}
   */
  setLocaleDictionary(localeCode, dict) {
    this.locales[localeCode] = { ...dict };
    this.notify();
  }

  /**
   * Switches active locale and persists user preference.
   * @param {string} localeCode
   * @returns {void}
   */
  setLocale(localeCode) {
    if (!this.locales[localeCode]) return;
    this.currentLocale = localeCode;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LOCALE_STORAGE_KEY, localeCode);
    }
    this.notify();
  }

  /**
   * Toggles between pt-BR and en-US.
   * @returns {string} Newly selected locale code.
   */
  toggleLocale() {
    const next = this.currentLocale === 'pt-BR' ? 'en-US' : 'pt-BR';
    this.setLocale(next);
    return next;
  }

  /**
   * Translates a key with optional `{placeholder}` interpolation.
   * Falls back to en-US, then raw key if missing.
   * @param {string} key
   * @param {Record<string, string|number>} [vars]
   * @returns {string}
   */
  t(key, vars = {}) {
    const dict = this.locales[this.currentLocale] || {};
    const fallback = this.locales['en-US'] || {};
    let template = dict[key] ?? fallback[key] ?? key;
    for (const [k, v] of Object.entries(vars)) {
      template = template.replaceAll(`{${k}}`, String(v));
    }
    return template;
  }

  /**
   * Subscribes to locale or dictionary change notifications.
   * @param {Function} fn
   * @returns {() => void}
   */
  onChange(fn) {
    this.subscribers.add(fn);
    return () => this.subscribers.delete(fn);
  }

  /** @returns {void} */
  notify() {
    for (const fn of this.subscribers) fn(this.currentLocale);
  }
}
