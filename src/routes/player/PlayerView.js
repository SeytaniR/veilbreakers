/**
 * @fileoverview Commercial Player Route View (/).
 * Strictly isolated from GM and Admin tools: contains zero references or links to privileged routes.
 */

import { renderHeaderBar, renderSaveModal } from '../../ui/components/HeaderBar.js';
import { renderBattleArena } from '../../ui/components/BattleArenaView.js';
import { renderInvestigationPanel } from '../../ui/components/InvestigationPanel.js';
import { renderSquadPanel } from '../../ui/components/SquadPanel.js';
import { renderBasePanel } from '../../ui/components/BasePanel.js';
import { renderOfflineReportModal } from '../../ui/components/OfflineReportModal.js';
import { VfxCanvas } from '../../ui/vfx/VfxCanvas.js';
import { esc } from '../../ui/utils/dom.js';

export class PlayerView {
  /**
   * @param {object} deps
   * @param {HTMLElement} deps.container
   * @param {import('../../core/engine/SimulationKernel.js').SimulationKernel} deps.kernel
   * @param {import('../../core/i18n/I18nService.js').I18nService} deps.i18n
   * @param {import('../../core/audio/AudioEngine.js').AudioEngine} deps.audio
   */
  constructor({ container, kernel, i18n, audio }) {
    this.container = container;
    this.kernel = kernel;
    this.i18n = i18n;
    this.audio = audio;

    this.activeTab = 'hunt';
    this.saveModalOpen = false;
    this.saveCodeBuffer = '';
    this.saveStatusMsg = '';
    this.vfx = null;
    this.loopTimer = null;
    this.lastTickMs = Date.now();
    this.unsubs = [];
  }

  /**
   * Mounts the Player UI shell and starts simulation + VFX loops.
   * @returns {void}
   */
  mount() {
    this.container.innerHTML = `
      <div class="vb-shell">
        <div id="vb-header-slot"></div>
        <main class="vb-main">
          <section class="vb-col" data-tab="case" data-role="side" data-active="false" id="vb-case-slot"></section>
          <section class="vb-col vb-panel vb-arena" data-tab="hunt" data-role="hunt" data-active="true">
            <canvas class="vb-vfx-layer" id="vb-vfx-canvas"></canvas>
            <div class="vb-arena__content" id="vb-arena-slot"></div>
          </section>
          <section class="vb-col" data-tab="squad" data-role="right" data-active="false">
            <div id="vb-squad-slot"></div>
            <div id="vb-base-slot" style="display:none"></div>
          </section>
          <section class="vb-col" data-tab="base" data-role="base-mobile" data-active="false" id="vb-base-mobile-slot"></section>
        </main>
        <nav class="vb-bottom-nav" id="vb-bottom-nav"></nav>
      </div>
      <div id="vb-modal-slot"></div>
    `;

    const canvas = this.container.querySelector('#vb-vfx-canvas');
    if (canvas) {
      this.vfx = new VfxCanvas(canvas, this.kernel.eventBus);
      this.vfx.start();
    }

    this.bindInteractions();
    this.unsubs.push(this.i18n.onChange(() => this.renderAll()));
    this.unsubs.push(this.kernel.eventBus.on('catalog:updated', () => this.renderAll()));

    this.renderAll();
    this.lastTickMs = Date.now();
    this.loopTimer = setInterval(() => {
      const now = Date.now();
      const dt = (now - this.lastTickMs) / 1000;
      this.lastTickMs = now;
      this.kernel.tick(dt);
      this.renderLivePanels();
    }, 100);
  }

  /**
   * Binds delegated click handlers across the shell.
   * @returns {void}
   */
  bindInteractions() {
    this.container.addEventListener('click', (e) => {
      const target = e.target.closest('[data-action], [data-nav]');
      if (!target) return;

      const navTab = target.getAttribute('data-nav');
      if (navTab) {
        this.activeTab = navTab;
        this.syncTabVisibility();
        return;
      }

      const action = target.getAttribute('data-action');
      this.audio.ensureContext();
      this.handleAction(action, target);
    });
  }

  /**
   * Dispatches UI button actions to SimulationKernel.
   * @param {string} action
   * @param {HTMLElement} el
   * @returns {void}
   */
  handleAction(action, el) {
    switch (action) {
      case 'toggle-lang':
        this.i18n.toggleLocale();
        break;
      case 'toggle-audio':
        this.audio.toggle();
        this.renderHeader();
        break;
      case 'open-save':
        this.saveModalOpen = true;
        this.saveStatusMsg = '';
        this.renderModal();
        break;
      case 'close-save':
        this.saveModalOpen = false;
        this.renderModal();
        break;
      case 'export-save':
        this.saveCodeBuffer = this.kernel.save();
        this.saveStatusMsg = this.i18n.t('save.copied');
        this.renderModal();
        break;
      case 'import-save': {
        const input = this.container.querySelector('#vb-save-code')?.value || '';
        const res = this.kernel.saveService.decode(input);
        if (res.ok && res.state) {
          this.kernel.restoreSnapshot(res.state, res.savedAt);
          this.kernel.save();
          this.saveStatusMsg = this.i18n.t('save.imported');
          this.renderAll();
        } else {
          this.saveStatusMsg = this.i18n.t('save.invalid');
          this.renderModal();
        }
        break;
      }
      case 'wipe-save':
        if (window.confirm(this.i18n.t('save.resetConfirm'))) {
          this.kernel.saveService.clearLocal();
          this.kernel.boot(true);
          this.saveModalOpen = false;
          this.renderAll();
        }
        break;
      case 'claim-offline':
        this.kernel.claimOfflineReport();
        this.renderAll();
        break;
      case 'investigate':
        this.kernel.investigateNow();
        this.renderAll();
        break;
      case 'start-minor':
        this.kernel.startHunt(false);
        this.renderAll();
        break;
      case 'start-boss':
        this.kernel.startHunt(true);
        this.renderAll();
        break;
      case 'retreat-hunt':
        this.kernel.retreatHunt();
        this.renderAll();
        break;
      case 'use-item':
        this.kernel.useItem(el.getAttribute('data-item'));
        this.renderAll();
        break;
      case 'recruit':
        this.kernel.recruit(el.getAttribute('data-archetype'));
        this.renderAll();
        break;
      case 'refresh-market':
        this.kernel.refreshMarket();
        this.renderAll();
        break;
      case 'dismiss-member':
        this.kernel.dismiss(Number(el.getAttribute('data-entity')));
        this.renderAll();
        break;
      case 'buy-item':
        this.kernel.buyItem(el.getAttribute('data-item'));
        this.renderAll();
        break;
      case 'upgrade-org':
        this.kernel.upgradeOrg();
        this.renderAll();
        break;
      default:
        break;
    }
  }

  /**
   * Updates responsive column visibility for mobile portrait / desktop.
   * @returns {void}
   */
  syncTabVisibility() {
    const cols = this.container.querySelectorAll('.vb-col[data-tab]');
    for (const col of cols) {
      const tab = col.getAttribute('data-tab');
      col.setAttribute('data-active', String(tab === this.activeTab));
    }
    const rightSquad = this.container.querySelector('#vb-squad-slot');
    const rightBase = this.container.querySelector('#vb-base-slot');
    if (window.innerWidth >= 1024 && rightSquad && rightBase) {
      rightSquad.style.display = 'block';
      rightBase.style.display = 'block';
    } else if (rightSquad && rightBase) {
      rightSquad.style.display = this.activeTab === 'squad' ? 'block' : 'none';
      rightBase.style.display = 'none';
    }
    this.renderBottomNav();
  }

  /** @returns {void} */
  renderHeader() {
    const slot = this.container.querySelector('#vb-header-slot');
    if (slot) slot.innerHTML = renderHeaderBar({ kernel: this.kernel, i18n: this.i18n, audio: this.audio });
  }

  /** @returns {void} */
  renderBottomNav() {
    const nav = this.container.querySelector('#vb-bottom-nav');
    if (!nav) return;
    const tabs = ['hunt', 'case', 'squad', 'base'];
    nav.innerHTML = tabs
      .map((t) => `<button class="vb-nav-btn ${this.activeTab === t ? 'is-active' : ''}" data-nav="${t}">${esc(this.i18n.t(`nav.${t}`))}</button>`)
      .join('');
  }

  /** @returns {void} */
  renderLivePanels() {
    const arenaSlot = this.container.querySelector('#vb-arena-slot');
    const caseSlot = this.container.querySelector('#vb-case-slot');
    if (arenaSlot) arenaSlot.innerHTML = renderBattleArena({ kernel: this.kernel, i18n: this.i18n });
    if (caseSlot) caseSlot.innerHTML = renderInvestigationPanel({ kernel: this.kernel, i18n: this.i18n });
    this.renderHeader();
  }

  /** @returns {void} */
  renderModal() {
    const slot = this.container.querySelector('#vb-modal-slot');
    if (!slot) return;
    if (this.kernel.pendingOfflineReport) {
      slot.innerHTML = renderOfflineReportModal(this.i18n, this.kernel.pendingOfflineReport);
      return;
    }
    if (this.saveModalOpen) {
      slot.innerHTML = renderSaveModal(this.i18n, this.saveCodeBuffer, this.saveStatusMsg);
      return;
    }
    slot.innerHTML = '';
  }

  /** @returns {void} */
  renderAll() {
    this.renderHeader();
    this.renderLivePanels();
    const squadSlot = this.container.querySelector('#vb-squad-slot');
    const baseDesktop = this.container.querySelector('#vb-base-slot');
    const baseMobile = this.container.querySelector('#vb-base-mobile-slot');
    const baseHtml = renderBasePanel({ kernel: this.kernel, i18n: this.i18n });
    if (squadSlot) squadSlot.innerHTML = renderSquadPanel({ kernel: this.kernel, i18n: this.i18n });
    if (baseDesktop) baseDesktop.innerHTML = baseHtml;
    if (baseMobile) baseMobile.innerHTML = baseHtml;
    this.syncTabVisibility();
    this.renderModal();
    this.vfx?.resize();
  }

  /** @returns {void} */
  destroy() {
    if (this.loopTimer) clearInterval(this.loopTimer);
    this.vfx?.destroy();
    for (const u of this.unsubs) u();
  }
}
