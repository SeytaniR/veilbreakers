/**
 * @fileoverview Veilbreakers application entry point and 3-route dispatcher.
 * Uses a direct compile-time `import.meta.env.VITE_APP_FLAVOR !== 'player'` guard
 * so commercial Play Store builds dead-code-eliminate GM and Admin chunks completely.
 */

import './ui/styles/theme.css';
import './ui/styles/layout.css';
import { EventBus } from './core/events/EventBus.js';
import { CatalogRepository } from './core/data/CatalogRepository.js';
import { I18nService } from './core/i18n/I18nService.js';
import { SaveService } from './core/storage/SaveService.js';
import { AudioEngine } from './core/audio/AudioEngine.js';
import { SimulationKernel } from './core/engine/SimulationKernel.js';
import { PlayerView } from './routes/player/PlayerView.js';

const rootEl = document.getElementById('app');

const eventBus = new EventBus();
const catalogs = new CatalogRepository({ eventBus });
const i18n = new I18nService({
  'pt-BR': catalogs.get('locales/pt-BR'),
  'en-US': catalogs.get('locales/en-US')
});
const saveService = new SaveService(catalogs.get('config').balance.saveSchemaVersion);
const audio = new AudioEngine(eventBus);
const kernel = new SimulationKernel({ catalogs, saveService, eventBus });

kernel.boot();

/** @type {{ destroy?: () => void }|null} */
let activeRoute = null;

/**
 * Resolves the requested route from URL hash or pathname.
 * @returns {'player'|'gm'|'admin'}
 */
function resolveRoute() {
  const hash = window.location.hash.toLowerCase();
  const path = window.location.pathname.toLowerCase();
  if (hash.startsWith('#/admin') || path === '/admin') return 'admin';
  if (hash.startsWith('#/gm') || path === '/gm') return 'gm';
  return 'player';
}

/**
 * Navigates back to the commercial Player view cleanly.
 * @returns {void}
 */
function navigateToPlayer() {
  if (window.location.hash) {
    window.location.hash = '#/';
  } else if (window.location.pathname !== '/') {
    window.history.pushState({}, '', '/');
    mountCurrentRoute();
  }
}

/**
 * Unmounts previous route view and mounts the active route.
 * @returns {Promise<void>}
 */
async function mountCurrentRoute() {
  activeRoute?.destroy?.();
  activeRoute = null;
  rootEl.innerHTML = '';

  const route = resolveRoute();

  if (import.meta.env.VITE_APP_FLAVOR !== 'player') {
    if (route === 'admin') {
      const { mountAdminRoute } = await import('./routes/admin/AdminView.js');
      activeRoute = mountAdminRoute({
        container: rootEl,
        kernel,
        i18n,
        onGoPlayer: navigateToPlayer
      });
      return;
    }

    if (route === 'gm') {
      const { mountGmRoute } = await import('./routes/gm/GmView.js');
      activeRoute = mountGmRoute({
        container: rootEl,
        kernel,
        i18n,
        audio,
        onGoPlayer: navigateToPlayer
      });
      return;
    }
  }

  const player = new PlayerView({ container: rootEl, kernel, i18n, audio });
  player.mount();
  activeRoute = player;
}

window.addEventListener('hashchange', () => {
  mountCurrentRoute();
});

mountCurrentRoute();
