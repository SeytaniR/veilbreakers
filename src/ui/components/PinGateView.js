/**
 * @fileoverview Reusable PIN verification gate screen protecting /#/gm and /#/admin routes.
 * Never imported in VITE_APP_FLAVOR=player builds.
 */

import { esc } from '../utils/dom.js';

/**
 * Mounts an interactive PIN unlock screen into `container`.
 * @param {object} opts
 * @param {HTMLElement} opts.container
 * @param {'gm'|'admin'} opts.routeKey
 * @param {import('../../core/security/RouteGuard.js').RouteGuard} opts.guard
 * @param {import('../../core/i18n/I18nService.js').I18nService} opts.i18n
 * @param {(hash: string) => void} opts.onUnlocked
 * @param {() => void} opts.onBack
 * @returns {void}
 */
export function mountPinGate({ container, routeKey, guard, i18n, onUnlocked, onBack }) {
  let errorMsg = '';

  const render = () => {
    const lockedSec = guard.getLockoutRemainingSec();
    container.innerHTML = `
      <div class="vb-modal-backdrop" style="position:static;min-height:100dvh">
        <form class="vb-panel vb-modal" id="vb-pin-form">
          <h2 class="vb-title">${esc(i18n.t('gate.title', { route: routeKey.toUpperCase() }))}</h2>
          <p style="font-size:0.84rem;color:var(--text-ash);margin:0 0 10px">${esc(i18n.t('gate.subtitle'))}</p>
          <div class="vb-field">
            <input type="password" inputmode="numeric" autocomplete="off" id="vb-pin-input" class="vb-input" placeholder="${esc(i18n.t('gate.placeholder'))}" ${lockedSec > 0 ? 'disabled' : ''} autofocus />
          </div>
          ${errorMsg ? `<p style="font-size:0.8rem;color:var(--accent-crimson);margin:4px 0 8px">${esc(errorMsg)}</p>` : ''}
          <div class="vb-actions-row">
            <button type="submit" class="vb-btn vb-btn--amber" ${lockedSec > 0 ? 'disabled' : ''}>${esc(i18n.t('gate.unlock'))}</button>
            <button type="button" class="vb-btn" id="vb-pin-back">${esc(i18n.t('gate.back'))}</button>
          </div>
        </form>
      </div>
    `;

    container.querySelector('#vb-pin-back')?.addEventListener('click', onBack);
    container.querySelector('#vb-pin-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const pin = container.querySelector('#vb-pin-input')?.value || '';
      const res = await guard.verify(pin);
      if (res.ok) {
        onUnlocked(res.hash);
        return;
      }
      if (res.lockedSec) {
        errorMsg = i18n.t('gate.locked', { sec: res.lockedSec });
      } else {
        errorMsg = i18n.t('gate.invalid', { remaining: res.remainingAttempts });
      }
      render();
    });
  };

  render();
}
