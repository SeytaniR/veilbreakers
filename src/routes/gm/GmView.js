/**
 * @fileoverview Game Master (/#/gm) sandbox route.
 * Protected by RouteGuard('gm') and completely tree-shaken out of Play Store builds.
 */

import { PlayerView } from '../player/PlayerView.js';
import { RouteGuard } from '../../core/security/RouteGuard.js';
import { mountPinGate } from '../../ui/components/PinGateView.js';
import { esc } from '../../ui/utils/dom.js';

/**
 * Mounts the GM Sandbox route (PIN-gated) with collapsible cheat drawer and live ECS inspector.
 * @param {object} deps
 * @param {HTMLElement} deps.container
 * @param {import('../../core/engine/SimulationKernel.js').SimulationKernel} deps.kernel
 * @param {import('../../core/i18n/I18nService.js').I18nService} deps.i18n
 * @param {import('../../core/audio/AudioEngine.js').AudioEngine} deps.audio
 * @param {() => void} deps.onGoPlayer
 * @returns {{ destroy: () => void }}
 */
export function mountGmRoute({ container, kernel, i18n, audio, onGoPlayer }) {
  const guard = new RouteGuard('gm', kernel.catalogs.get('config').security);
  let playerView = null;
  let gmHost = null;
  let drawerOpen = true;

  const launchSandbox = () => {
    container.innerHTML = '<div id="gm-player-host"></div><div id="gm-drawer-host" class="gm-drawer"></div>';
    const playerHost = container.querySelector('#gm-player-host');
    gmHost = container.querySelector('#gm-drawer-host');

    playerView = new PlayerView({ container: playerHost, kernel, i18n, audio });
    playerView.mount();

    const renderDrawer = () => {
      const archetypes = kernel.catalogs.get('archetypes') || [];
      const ecsSnapshot = JSON.stringify(kernel.world.serialize(), null, 2);

      gmHost.innerHTML = `
        <button class="vb-btn vb-btn--amber vb-gm-toggle" data-gm="toggle">
          ${drawerOpen ? esc(i18n.t('gm.backToGame')) : 'GM'}
        </button>
        ${
          drawerOpen
            ? `
          <aside class="vb-panel vb-gm-drawer">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <h2 class="vb-title" style="margin:0">${esc(i18n.t('gm.title'))}</h2>
              <button class="vb-btn" data-gm="go-player">${esc(i18n.t('admin.backToPlayer'))}</button>
            </div>
            <button class="vb-btn vb-btn--amber" data-gm="add-res">${esc(i18n.t('gm.addResources'))}</button>
            <button class="vb-btn vb-btn--teal" data-gm="complete-clues">${esc(i18n.t('gm.completeClues'))}</button>
            <button class="vb-btn" data-gm="next-chapter">${esc(i18n.t('gm.nextChapter'))}</button>
            <div class="vb-actions-row">
              <button class="vb-btn" data-gm="speed" data-speed="1">1x</button>
              <button class="vb-btn" data-gm="speed" data-speed="2">2x</button>
              <button class="vb-btn" data-gm="speed" data-speed="5">5x</button>
              <button class="vb-btn vb-btn--amber" data-gm="offline">${esc(i18n.t('gm.simOffline'))}</button>
            </div>
            <div class="vb-field">
              <label>${esc(i18n.t('gm.recruitLabel'))}</label>
              <div style="display:flex;gap:6px">
                <select class="vb-input" id="gm-arch-select" style="flex:1">
                  ${archetypes.map((a) => `<option value="${esc(a.id)}">${esc(i18n.t(a.nameKey))}</option>`).join('')}
                </select>
                <button class="vb-btn vb-btn--teal" data-gm="spawn">${esc(i18n.t('gm.spawnBtn'))}</button>
              </div>
            </div>
            <div class="vb-actions-row">
              <button class="vb-btn vb-btn--crimson" data-gm="kill-first">${esc(i18n.t('gm.killFirst'))}</button>
              <button class="vb-btn vb-btn--crimson" data-gm="drop-loyalty">${esc(i18n.t('gm.dropLoyalty'))}</button>
            </div>
            <details>
              <summary style="cursor:pointer;font-size:0.8rem;color:var(--accent-amber)">${esc(i18n.t('gm.ecsInspector'))}</summary>
              <pre style="font-size:0.68rem;max-height:200px;overflow:auto;background:var(--bg-inset);padding:6px;border-radius:4px">${esc(ecsSnapshot)}</pre>
            </details>
          </aside>
        `
            : ''
        }
      `;
    };

    gmHost.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-gm]');
      if (!btn) return;
      const cmd = btn.getAttribute('data-gm');
      if (cmd === 'toggle') {
        drawerOpen = !drawerOpen;
        renderDrawer();
        return;
      }
      if (cmd === 'go-player') {
        onGoPlayer();
        return;
      }
      if (cmd === 'add-res') kernel.gmExecute('addResources');
      if (cmd === 'complete-clues') kernel.gmExecute('completeClues');
      if (cmd === 'next-chapter') kernel.gmExecute('nextChapter');
      if (cmd === 'speed') kernel.gmExecute('setSpeed', { speed: Number(btn.getAttribute('data-speed')) });
      if (cmd === 'offline') kernel.gmExecute('simOffline', { hours: 4 });
      if (cmd === 'spawn') {
        const archId = gmHost.querySelector('#gm-arch-select')?.value;
        kernel.gmExecute('spawnAlly', { archetypeId: archId });
      }
      if (cmd === 'kill-first') kernel.gmExecute('killFirst');
      if (cmd === 'drop-loyalty') kernel.gmExecute('dropLoyalty');
      playerView.renderAll();
      renderDrawer();
    });

    renderDrawer();
  };

  if (guard.isUnlocked()) {
    launchSandbox();
  } else {
    mountPinGate({
      container,
      routeKey: 'gm',
      guard,
      i18n,
      onUnlocked: () => launchSandbox(),
      onBack: onGoPlayer
    });
  }

  return {
    destroy() {
      playerView?.destroy();
    }
  };
}
