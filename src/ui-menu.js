/**
 * Brand menu — выпадающее меню «справка / настройки» и модальные окна.
 */
(() => {
  const $ = (id) => document.getElementById(id);
  const brandBtn = $('brand-btn');
  const brandMenu = $('brand-menu');
  const aboutModal = $('about-modal');
  const settingsModal = $('settings-modal');
  const pluginsList = $('plugins-list');
  const dataStatus = $('data-status');
  if (!brandBtn || !brandMenu) return;

  const isMenuOpen = () => brandMenu.classList.contains('is-open');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function setMenu(open) {
    brandMenu.classList.toggle('is-open', open);
    brandBtn.classList.toggle('is-open', open);
    brandBtn.setAttribute('aria-expanded', String(open));
    brandMenu.setAttribute('aria-hidden', String(!open));
  }

  function setModal(modal, open) {
    modal.classList.toggle('is-open', open);
    modal.setAttribute('aria-hidden', String(!open));
  }

  function syncSettings() {
    for (const group of settingsModal.querySelectorAll('[data-setting]')) {
      const current = String(CalendarSettings.get(group.dataset.setting));
      for (const btn of group.querySelectorAll('button')) {
        btn.classList.toggle('is-active', btn.dataset.value === current);
      }
    }
  }

  function setDataStatus(text, kind = '') {
    if (!dataStatus) return;
    dataStatus.textContent = text || '';
    dataStatus.classList.toggle('is-visible', !!text);
    dataStatus.classList.toggle('is-ok', kind === 'ok');
    dataStatus.classList.toggle('is-error', kind === 'error');
  }

  function setDataBusy(busy) {
    for (const btn of settingsModal.querySelectorAll('[data-export-events], [data-import-events]')) {
      btn.disabled = busy;
    }
  }

  function countEvents(payload) {
    return Object.values(payload.notes || {})
      .reduce((sum, list) => sum + (Array.isArray(list) ? list.length : 0), 0);
  }

  async function exportEvents() {
    const notes = CalendarPlugins.get('notes');
    if (!notes || typeof notes.exportPayload !== 'function') {
      setDataStatus('плагин «Задачи» недоступен', 'error');
      return;
    }
    if (!window.desktop || typeof window.desktop.saveFile !== 'function') {
      setDataStatus('экспорт доступен только в приложении', 'error');
      return;
    }

    setDataBusy(true);
    setDataStatus('подготовка файла…');
    try {
      const payload = notes.exportPayload();
      const fileName = `varenik-events-${new Date().toISOString().slice(0, 10)}.var`;
      const res = await window.desktop.saveFile({
        defaultName: fileName,
        content: JSON.stringify(payload, null, 2),
      });

      if (!res || res.canceled) { setDataStatus(''); return; }
      if (res.error) { setDataStatus('ошибка экспорта: ' + res.error, 'error'); return; }
      setDataStatus(`экспортировано событий: ${countEvents(payload)}\n${res.filePath}`, 'ok');
    } catch (err) {
      setDataStatus('ошибка экспорта: ' + (err.message || err), 'error');
    } finally {
      setDataBusy(false);
    }
  }

  async function importEvents() {
    const notes = CalendarPlugins.get('notes');
    if (!notes || typeof notes.importPayload !== 'function') {
      setDataStatus('плагин «Задачи» недоступен', 'error');
      return;
    }
    if (!window.desktop || typeof window.desktop.openFile !== 'function') {
      setDataStatus('импорт доступен только в приложении', 'error');
      return;
    }

    setDataBusy(true);
    setDataStatus('выбор файла…');
    try {
      const file = await window.desktop.openFile();
      if (!file || file.canceled) { setDataStatus(''); return; }
      if (file.error) { setDataStatus('ошибка импорта: ' + file.error, 'error'); return; }

      let payload;
      try { payload = JSON.parse(file.content); }
      catch { throw new Error('файл не является корректным JSON'); }

      // перед слиянием сохраняем текущие события в userData/backups
      let backupPath = '';
      try {
        if (typeof window.desktop.backupEvents === 'function') {
          const backup = await window.desktop.backupEvents(
            JSON.stringify(notes.exportPayload(), null, 2)
          );
          if (backup && !backup.canceled) backupPath = backup.filePath;
        }
      } catch (err) {
        console.warn('[events] backup failed:', err);
      }

      setDataStatus('импорт…');
      const res = notes.importPayload(payload);
      const lines = [
        `добавлено событий: ${res.added}`,
        `пропущено (уже есть): ${res.skipped}`,
      ];
      if (res.invalid) lines.push(`некорректных: ${res.invalid}`);
      if (backupPath) lines.push(`резерв: ${backupPath}`);
      setDataStatus(lines.join('\n'), 'ok');
    } catch (err) {
      setDataStatus('ошибка импорта: ' + (err.message || err), 'error');
    } finally {
      setDataBusy(false);
    }
  }

  function renderPlugins() {
    if (!pluginsList) return;
    const plugins = CalendarPlugins.all();
    if (!plugins.length) {
      pluginsList.innerHTML = '<span class="plugins__empty">плагинов нет</span>';
      return;
    }
    pluginsList.innerHTML = plugins.map((plugin) => {
      const on = CalendarPlugins.isEnabled(plugin.id);
      return `<div class="plugin-row">
        <span class="plugin-row__name">${esc(plugin.name || plugin.id)}</span>
        <button class="switch ${on ? 'is-on' : ''}" type="button" role="switch"
          aria-checked="${on}" data-plugin-toggle="${esc(plugin.id)}"
          title="${on ? 'отключить' : 'включить'}">
          <span class="switch__thumb"></span>
        </button>
      </div>`;
    }).join('');
  }

  brandBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    setMenu(!isMenuOpen());
  });

  document.addEventListener('click', (e) => {
    if (!isMenuOpen()) return;
    if (brandMenu.contains(e.target) || brandBtn.contains(e.target)) return;
    setMenu(false);
  });

  brandMenu.addEventListener('click', (e) => {
    const item = e.target.closest('[data-menu-action]');
    if (!item) return;
    setMenu(false);

    if (item.dataset.menuAction === 'about') setModal(aboutModal, true);
    if (item.dataset.menuAction === 'settings') {
      syncSettings();
      renderPlugins();
      setDataStatus('');
      setModal(settingsModal, true);
    }
  });

  for (const modal of [aboutModal, settingsModal]) {
    modal.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) setModal(modal, false);
    });
  }

  settingsModal.addEventListener('click', (e) => {
    const option = e.target.closest('[data-setting] button');
    if (option) {
      const key = option.closest('[data-setting]').dataset.setting;
      let value = option.dataset.value;
      if (key === 'weekStart') value = Number(value);
      CalendarSettings.set(key, value);
      syncSettings();
      return;
    }

    const toggle = e.target.closest('[data-plugin-toggle]');
    if (toggle) {
      const id = toggle.dataset.pluginToggle;
      CalendarPlugins.setEnabled(id, !CalendarPlugins.isEnabled(id));
      CalendarApp.ctx.rerender();
      renderPlugins();
      return;
    }

    if (e.target.closest('[data-export-events]')) { exportEvents(); return; }
    if (e.target.closest('[data-import-events]')) { importEvents(); return; }

    if (e.target.closest('[data-reset]')) {
      CalendarSettings.set('weekStart', CalendarSettings.DEFAULTS.weekStart);
      CalendarSettings.set('timeFormat', CalendarSettings.DEFAULTS.timeFormat);
      for (const plugin of CalendarPlugins.all()) CalendarPlugins.setEnabled(plugin.id, true);
      CalendarApp.ctx.rerender();
      syncSettings();
      renderPlugins();
      setDataStatus('');
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isMenuOpen()) setMenu(false);
    if (e.key !== 'Escape') return;
    for (const modal of [aboutModal, settingsModal]) {
      if (modal.classList.contains('is-open')) {
        setModal(modal, false);
        break;
      }
    }
  });
})();
