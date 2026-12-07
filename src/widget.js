/**
 * Desktop widget — «сегодня».
 * Общий формат данных с календарём: localStorage['cal:notes'].
 * Синхронизация окон — событие 'storage' + перезапись.
 */
(() => {
  const KEY = 'cal-…otes';
  const COLORS = ['red', 'accent', 'blue', 'orange'];

  const $ = (s) => document.querySelector(s);
  let selectedColor = 'accent';

  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const save = (d) => localStorage.setItem(KEY, JSON.stringify(d));

  const todayKey = () => {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };

  const fmtMin = (m) => {
    m = +m || 0;
    const h = Math.floor(m / 60), mm = m % 60;
    return (h ? h + 'ч' : '') + (h && mm ? ' ' : '') + (mm ? mm + 'м' : '') || '0м';
  };

  /* ---------- header ---------- */
  function renderHeader() {
    const now = new Date();
    $('#wg-day').textContent = now.toLocaleDateString('ru-RU', { weekday: 'long' });
    $('#wg-date').textContent = now.getDate() + ' ' +
      now.toLocaleDateString('ru-RU', { month: 'long' });
  }

  /* ---------- list ---------- */
  function render() {
    renderHeader();
    const notes = load();
    const list = notes[todayKey()] || [];
    const active = list.filter(n => !n.done);
    const done = list.filter(n => n.done);

    const totalDone = done.reduce((s, n) => s + (+n.est || 0), 0);
    $('#wg-total').textContent = list.length
      ? `выполнено ${done.length}/${list.length} · Σ ${fmtMin(totalDone)}`
      : '';

    $('#wg-list').innerHTML = [...active, ...done].map(n => `
      <li class="wg-task ${n.done ? 'wg-task--done' : ''}" data-id="${n.id}">
        <button class="wg-task__check" title="выполнено (или ПКМ)">${n.done ? '✓' : '○'}</button>
        <span class="wg-dot wg-dot--${n.color}"></span>
        <span class="wg-task__text">${escapeHtml(n.text)}</span>
        ${n.est ? `<span class="wg-task__est">${fmtMin(n.est)}</span>` : ''}
        ${n.link ? '<span class="wg-task__link">↗</span>' : ''}
        <button class="wg-task__del" title="удалить (или ПКМ)">✕</button>
      </li>`).join('')
      || `<li class="wg-empty">задач на сегодня нет · введи ниже</li>`;
  }

  const escapeHtml = (s) => String(s).replace(/[&<>"]/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- interactions ---------- */
  $('#wg-colors').innerHTML = COLORS.map(c =>
    `<button type="button" class="wg-cswg wg-cswg--${c} ${c === selectedColor ? 'is-active' : ''}" data-color="${c}"></button>`).join('');

  $('#wg-colors').addEventListener('click', (e) => {
    const b = e.target.closest('[data-color]');
    if (!b) return;
    selectedColor = b.dataset.color;
    $('#wg-colors').querySelectorAll('.wg-cswg').forEach(x =>
      x.classList.toggle('is-active', x === b));
  });

  $('#wg-add').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('#wg-text').value.trim();
    if (!text) return;
    const notes = load();
    const k = todayKey();
    (notes[k] = notes[k] || []).push({
      id: 'n' + Date.now() + Math.random().toString(36).slice(2, 6),
      text,
      link: $('#wg-link').value.trim(),
      est: parseInt($('#wg-est').value, 10) || 0,
      color: selectedColor,
      done: false,
    });
    save(notes);
    $('#wg-text').value = ''; $('#wg-est').value = ''; $('#wg-link').value = '';
    render();
  });

  $('#wg-list').addEventListener('click', (e) => {
    const li = e.target.closest('.wg-task');
    if (!li) return;
    const id = li.dataset.id;
    if (e.target.closest('.wg-task__check')) return toggleDone(id);
    if (e.target.closest('.wg-task__del')) return removeNote(id);
  });

  $('#wg-list').addEventListener('dblclick', (e) => {
    const li = e.target.closest('.wg-task');
    if (!li) return;
    const n = findNote(li.dataset.id);
    if (n && n.link) openLink(n.link);
  });

  // ПКМ — быстрый toggle done / delete через нативный confirm-free меню? — toggle done
  $('#wg-list').addEventListener('contextmenu', (e) => {
    const li = e.target.closest('.wg-task');
    if (!li) return;
    e.preventDefault();
    toggleDone(li.dataset.id);
  });

  function findNote(id) {
    const notes = load();
    for (const list of Object.values(notes)) {
      const n = list.find(x => x.id === id);
      if (n) return n;
    }
    return null;
  }

  function toggleDone(id) {
    const notes = load();
    const list = notes[todayKey()] || [];
    const n = list.find(x => x.id === id);
    if (!n) return;
    n.done = !n.done;
    if (n.done) n.doneAt = Date.now(); else delete n.doneAt;
    save(notes);
    render();
  }

  function removeNote(id) {
    const notes = load();
    const k = todayKey();
    notes[k] = (notes[k] || []).filter(x => x.id !== id);
    if (!notes[k].length) delete notes[k];
    save(notes);
    render();
  }

  function openLink(url) {
    if (window.desktop && window.desktop.openExternal) window.desktop.openExternal(url);
    else window.open(url, '_blank', 'noopener');
  }

  $('#wg-open').addEventListener('click', () => {
    if (window.desktop && window.desktop.gotoDate) window.desktop.gotoDate(todayKey());
    else window.focus();
  });
  $('#wg-close').addEventListener('click', () => {
    if (window.widgetApi) window.widgetApi.toggle();
    else document.getElementById('wg').style.display = 'none';
  });

  /* ---------- перетаскивание зажатой СКМ ---------- */
  let dragging = false, offX = 0, offY = 0;

  document.addEventListener('mousedown', async (e) => {
    if (e.button !== 1) return;                      // только колесо
    e.preventDefault();
    if (!window.widgetApi) return;
    const [wx, wy] = await window.widgetApi.pos();
    dragging = true;
    offX = e.screenX - wx;
    offY = e.screenY - wy;
    document.body.classList.add('wg--dragging');
  });

  document.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    window.widgetApi.dragTo(e.screenX - offX, e.screenY - offY);
  });

  document.addEventListener('mouseup', (e) => {
    if (e.button !== 1 || !dragging) return;
    dragging = false;
    document.body.classList.remove('wg--dragging');
  });

  // синхронизация с окном календаря
  window.addEventListener('storage', (e) => { if (e.key === KEY) render(); });
  if (window.desktop && window.desktop.onGoto) {
    // виджет на goto не реагирует — это календарь слушает
  }

  render();
  setInterval(renderHeader, 60_000); // пересечение полуночи и т.п.
})();
