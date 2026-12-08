/**
 * @fileoverview No-Code Admin Studio (/#/admin) providing full CRUD over all catalogs,
 * balance parameters, i18n strings, and mandatory `canBeLost` flags.
 * Protected by RouteGuard('admin') and stripped completely from Play Store builds.
 */

import { CATALOG_NAMES } from '../../core/data/CatalogRepository.js';
import { RouteGuard } from '../../core/security/RouteGuard.js';
import { mountPinGate } from '../../ui/components/PinGateView.js';
import { esc } from '../../ui/utils/dom.js';

/**
 * Mounts the No-Code Admin CRUD Studio into `container`.
 * @param {object} deps
 * @param {HTMLElement} deps.container
 * @param {import('../../core/engine/SimulationKernel.js').SimulationKernel} deps.kernel
 * @param {import('../../core/i18n/I18nService.js').I18nService} deps.i18n
 * @param {() => void} deps.onGoPlayer
 * @returns {{ destroy: () => void }}
 */
export function mountAdminRoute({ container, kernel, i18n, onGoPlayer }) {
  const security = kernel.catalogs.get('config').security;
  const guard = new RouteGuard('admin', security);

  let selectedCatalog = 'archetypes';
  let selectedIndex = 0;
  let searchQuery = '';
  let rawMode = false;
  let statusMessage = '';
  let adminHash = security.adminPinHash;

  const launchStudio = () => {
    const render = () => {
      const data = kernel.catalogs.get(selectedCatalog);
      const isArray = Array.isArray(data);
      const filtered = isArray
        ? data
            .map((item, idx) => ({ item, idx }))
            .filter(({ item }) => JSON.stringify(item).toLowerCase().includes(searchQuery.toLowerCase()))
        : [];

      if (isArray && selectedIndex >= data.length) selectedIndex = Math.max(0, data.length - 1);
      const activeEntry = isArray ? data[selectedIndex] : data;

      container.innerHTML = `
        <div class="vb-admin-shell admin-studio">
          <header class="vb-header">
            <div>
              <h1 class="vb-brand__title">${esc(i18n.t('admin.title'))}</h1>
              <div style="font-size:0.75rem;color:var(--text-ash)">${esc(i18n.t('admin.subtitle'))}</div>
            </div>
            <div class="vb-actions-row">
              <button class="vb-btn vb-btn--amber" data-adm="save-disk">${esc(i18n.t('admin.saveDisk'))}</button>
              <button class="vb-btn" data-adm="export-pack">${esc(i18n.t('admin.exportPack'))}</button>
              <label class="vb-btn" style="display:inline-flex;align-items:center">
                ${esc(i18n.t('admin.importPack'))}
                <input type="file" accept="application/json" id="adm-import-file" style="display:none" />
              </label>
              <button class="vb-btn vb-btn--crimson" data-adm="reset">${esc(i18n.t('admin.resetDefaults'))}</button>
              <button class="vb-btn" data-adm="go-player">${esc(i18n.t('admin.backToPlayer'))}</button>
            </div>
          </header>

          <div class="vb-admin-body">
            <aside class="vb-panel" style="overflow-y:auto">
              <div class="vb-field">
                <label>${esc(i18n.t('admin.catalogLabel'))}</label>
                <select class="vb-input" id="adm-catalog-select">
                  ${CATALOG_NAMES.map((c) => `<option value="${esc(c)}" ${c === selectedCatalog ? 'selected' : ''}>${esc(c)}</option>`).join('')}
                </select>
              </div>
              ${
                isArray
                  ? `
                <div class="vb-field">
                  <input class="vb-input" id="adm-search" value="${esc(searchQuery)}" placeholder="${esc(i18n.t('admin.search'))}" />
                </div>
                <div class="vb-actions-row" style="margin-bottom:8px">
                  <button class="vb-btn vb-btn--teal" data-adm="new">${esc(i18n.t('admin.newItem'))}</button>
                  <button class="vb-btn" data-adm="dup" ${!activeEntry ? 'disabled' : ''}>${esc(i18n.t('admin.duplicate'))}</button>
                  <button class="vb-btn vb-btn--crimson" data-adm="del" ${!activeEntry || data.length <= 1 ? 'disabled' : ''}>${esc(i18n.t('admin.delete'))}</button>
                </div>
                <div style="display:flex;flex-direction:column;gap:4px">
                  ${filtered
                    .map(
                      ({ item, idx }) => `
                    <button class="vb-btn" style="text-align:left;border-color:${idx === selectedIndex ? 'var(--accent-amber)' : 'var(--ink-border)'}" data-adm-idx="${idx}">
                      <strong>${esc(item.id)}</strong>
                      <span style="float:right;font-size:0.72rem;color:${item.canBeLost ? '#f08a94' : 'var(--accent-teal)'}">${item.canBeLost ? 'canBeLost' : 'safe'}</span>
                    </button>
                  `
                    )
                    .join('')}
                </div>
              `
                  : `<p style="font-size:0.8rem;color:var(--text-ash)">${esc(selectedCatalog)} (Object JSON)</p>`
              }
            </aside>

            <section class="vb-panel" style="overflow-y:auto">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
                <strong style="color:var(--accent-amber)">${esc(isArray ? activeEntry?.id || '-' : selectedCatalog)}</strong>
                <div class="vb-actions-row">
                  <button class="vb-btn" data-adm="toggle-raw">${esc(i18n.t('admin.rawJson'))}</button>
                  <button class="vb-btn vb-btn--amber" data-adm="apply">${esc(i18n.t('admin.applyLive'))}</button>
                </div>
              </div>
              ${statusMessage ? `<p style="font-size:0.82rem;color:var(--accent-teal);margin:0 0 8px">${esc(statusMessage)}</p>` : ''}
              ${renderEditorBody(activeEntry, isArray, rawMode, i18n)}
            </section>
          </div>
        </div>
      `;
    };

    const applyEditorChanges = () => {
      const current = JSON.parse(JSON.stringify(kernel.catalogs.get(selectedCatalog)));
      const isArray = Array.isArray(current);

      if (rawMode || !isArray) {
        const rawText = container.querySelector('#adm-raw-json')?.value || '{}';
        const parsed = JSON.parse(rawText);
        if (isArray) {
          current[selectedIndex] = parsed;
        } else {
          const res = kernel.catalogs.updateCatalog(selectedCatalog, parsed);
          if (!res.ok) throw new Error(res.error);
          syncI18nIfLocale(selectedCatalog, parsed, i18n);
          return;
        }
        const res = kernel.catalogs.updateCatalog(selectedCatalog, current);
        if (!res.ok) throw new Error(res.error);
        return;
      }

      const entry = current[selectedIndex];
      const fields = container.querySelectorAll('[data-field-path]');
      for (const input of fields) {
        const path = input.getAttribute('data-field-path').split('.');
        let target = entry;
        for (let i = 0; i < path.length - 1; i++) target = target[path[i]];
        const key = path[path.length - 1];
        if (input.type === 'checkbox') target[key] = input.checked;
        else if (input.type === 'number') target[key] = Number(input.value);
        else if (input.getAttribute('data-kind') === 'csv') {
          target[key] = input.value.split(',').map((s) => s.trim()).filter(Boolean);
        } else {
          target[key] = input.value;
        }
      }
      const res = kernel.catalogs.updateCatalog(selectedCatalog, current);
      if (!res.ok) throw new Error(res.error);
    };

    container.addEventListener('change', async (e) => {
      if (e.target.id === 'adm-catalog-select') {
        selectedCatalog = e.target.value;
        selectedIndex = 0;
        statusMessage = '';
        render();
      } else if (e.target.id === 'adm-import-file' && e.target.files?.[0]) {
        try {
          const text = await e.target.files[0].text();
          const res = kernel.catalogs.importPack(JSON.parse(text));
          statusMessage = res.ok ? i18n.t('admin.savedLocal') : res.error;
          syncAllLocales(kernel.catalogs, i18n);
        } catch (err) {
          statusMessage = err.message;
        }
        render();
      }
    });

    container.addEventListener('input', (e) => {
      if (e.target.id === 'adm-search') {
        searchQuery = e.target.value;
        render();
        const input = container.querySelector('#adm-search');
        if (input) {
          input.focus();
          input.setSelectionRange(searchQuery.length, searchQuery.length);
        }
      }
    });

    container.addEventListener('click', async (e) => {
      const idxBtn = e.target.closest('[data-adm-idx]');
      if (idxBtn) {
        selectedIndex = Number(idxBtn.getAttribute('data-adm-idx'));
        statusMessage = '';
        render();
        return;
      }

      const btn = e.target.closest('[data-adm]');
      if (!btn) return;
      const cmd = btn.getAttribute('data-adm');

      try {
        if (cmd === 'go-player') {
          onGoPlayer();
          return;
        }
        if (cmd === 'toggle-raw') {
          rawMode = !rawMode;
          render();
          return;
        }
        if (cmd === 'apply') {
          applyEditorChanges();
          statusMessage = i18n.t('admin.savedLocal');
        } else if (cmd === 'save-disk') {
          applyEditorChanges();
          const res = await kernel.catalogs.saveCatalogToDisk(selectedCatalog, adminHash);
          statusMessage = res.ok ? i18n.t('admin.savedDisk', { file: res.file }) : i18n.t('admin.diskUnavailable');
        } else if (cmd === 'new') {
          const arr = JSON.parse(JSON.stringify(kernel.catalogs.get(selectedCatalog)));
          const cloneItem = JSON.parse(JSON.stringify(arr[selectedIndex] || { id: 'new_entry', canBeLost: true }));
          cloneItem.id = `${cloneItem.id}_${Date.now().toString().slice(-4)}`;
          arr.push(cloneItem);
          kernel.catalogs.updateCatalog(selectedCatalog, arr);
          selectedIndex = arr.length - 1;
        } else if (cmd === 'dup') {
          const arr = JSON.parse(JSON.stringify(kernel.catalogs.get(selectedCatalog)));
          const copy = JSON.parse(JSON.stringify(arr[selectedIndex]));
          copy.id = `${copy.id}_copy`;
          arr.splice(selectedIndex + 1, 0, copy);
          kernel.catalogs.updateCatalog(selectedCatalog, arr);
          selectedIndex += 1;
        } else if (cmd === 'del') {
          const arr = JSON.parse(JSON.stringify(kernel.catalogs.get(selectedCatalog)));
          arr.splice(selectedIndex, 1);
          kernel.catalogs.updateCatalog(selectedCatalog, arr);
          selectedIndex = Math.max(0, selectedIndex - 1);
        } else if (cmd === 'export-pack') {
          const blob = new Blob([JSON.stringify(kernel.catalogs.exportPack(), null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'veilbreakers-catalogs.json';
          a.click();
          URL.revokeObjectURL(url);
        } else if (cmd === 'reset') {
          kernel.catalogs.resetDefaults();
          syncAllLocales(kernel.catalogs, i18n);
          statusMessage = i18n.t('admin.savedLocal');
        }
      } catch (err) {
        statusMessage = err.message;
      }
      render();
    });

    render();
  };

  if (guard.isUnlocked()) {
    launchStudio();
  } else {
    mountPinGate({
      container,
      routeKey: 'admin',
      guard,
      i18n,
      onUnlocked: (hash) => {
        adminHash = hash || security.adminPinHash;
        launchStudio();
      },
      onBack: onGoPlayer
    });
  }

  return {
    destroy() {}
  };
}

function syncI18nIfLocale(catalogName, dict, i18n) {
  if (catalogName === 'locales/pt-BR') i18n.setLocaleDictionary('pt-BR', dict);
  if (catalogName === 'locales/en-US') i18n.setLocaleDictionary('en-US', dict);
}

function syncAllLocales(catalogs, i18n) {
  i18n.setLocaleDictionary('pt-BR', catalogs.get('locales/pt-BR'));
  i18n.setLocaleDictionary('en-US', catalogs.get('locales/en-US'));
}

function renderEditorBody(entry, isArray, rawMode, i18n) {
  if (!entry) return '';
  if (rawMode || !isArray) {
    return `<textarea class="vb-input" id="adm-raw-json" rows="20" style="width:100%;font-family:var(--font-mono)">${esc(JSON.stringify(entry, null, 2))}</textarea>`;
  }

  const fields = [];
  if (entry.portrait) {
    fields.push(`<img class="vb-portrait" src="${esc(entry.portrait)}" alt="" style="margin-bottom:8px" />`);
  }
  if (typeof entry.canBeLost === 'boolean') {
    fields.push(`
      <label style="display:flex;align-items:center;gap:8px;margin-bottom:10px;padding:8px;background:var(--bg-inset);border:1px solid var(--accent-amber);border-radius:6px">
        <input type="checkbox" data-field-path="canBeLost" ${entry.canBeLost ? 'checked' : ''} />
        <span>${esc(i18n.t('admin.canBeLostField'))}</span>
      </label>
    `);
  }

  const walk = (obj, prefix = '') => {
    for (const [k, v] of Object.entries(obj)) {
      if (k === 'canBeLost' && prefix === '') continue;
      const path = prefix ? `${prefix}.${k}` : k;
      if (Array.isArray(v)) {
        fields.push(`
          <div class="vb-field">
            <label>${esc(path)} (csv)</label>
            <input class="vb-input" data-field-path="${esc(path)}" data-kind="csv" value="${esc(v.join(', '))}" />
          </div>
        `);
      } else if (v && typeof v === 'object') {
        walk(v, path);
      } else if (typeof v === 'boolean') {
        fields.push(`
          <label style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
            <input type="checkbox" data-field-path="${esc(path)}" ${v ? 'checked' : ''} />
            <span>${esc(path)}</span>
          </label>
        `);
      } else {
        fields.push(`
          <div class="vb-field">
            <label>${esc(path)}</label>
            <input class="vb-input" type="${typeof v === 'number' ? 'number' : 'text'}" step="any" data-field-path="${esc(path)}" value="${esc(v)}" />
          </div>
        `);
      }
    }
  };
  walk(entry);
  return fields.join('');
}
