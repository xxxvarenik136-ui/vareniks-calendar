/**
 * Calendar Core — рендер сетки, навигация, диспетч хуков плагинов.
 */
window.CalendarApp = (() => {
  const MONTHS_RU = ['Январь','Февраль','Март','Апрель','Май','Июнь',
                     'Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
  const WEEKDAYS_RU = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];

  const el = {};
  const state = {
    view: new Date(),          // первый день отображаемого месяца
    selected: null,            // выбранная дата (Date)
    pins: new Map(),           // 'YYYY-MM-DD' -> Set<Pin>  (динамические, от плагинов)
  };

  /* ---------- utils ---------- */
  // ВАЖНО: локальная дата без toISOString() — иначе UTC сдвигает день в ±часовых поясах
  const key = (d) => d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
  const sameDay = (a, b) => a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

  const store = {
    get(k, fallback) {
      try { const v = localStorage.getItem('cal:' + k); return v === null ? fallback : JSON.parse(v); }
      catch { return fallback; }
    },
    set(k, v) { try { localStorage.setItem('cal:' + k, JSON.stringify(v)); } catch {} },
  };

  const ctx = {
    state,
    store,
    setPin(date, pin) {
      const k = key(date);
      if (!state.pins.has(k)) state.pins.set(k, new Set());
      state.pins.get(k).add(pin);
      render();
    },
    rmPin(date, pinId) {
      const s = state.pins.get(key(date));
      if (s) { for (const p of s) if (p.id === pinId) s.delete(p); render(); }
    },
    rerender: () => render(),
  };

  /* ---------- rendering ---------- */
  function renderHeader() {
    const m = state.view.getMonth(), y = state.view.getFullYear();
    el.title.innerHTML = `${MONTHS_RU[m]} <span class="year">${y}</span>`;
  }

  function renderWeekdays() {
    el.weekdays.innerHTML = WEEKDAYS_RU.map((w, i) =>
      `<div class="weekday" ${i >= 5 ? 'data-weekend' : ''}>${w}</div>`).join('');
  }

  function renderCell(dayNum, date, isOther) {
    const today = new Date();
    const classes = ['cell'];
    const extraPins = [];
    let badge = '';

    if (isOther) classes.push('cell--other');
    if (dayNum === today.getDate() && date.getMonth() === today.getMonth()
        && date.getFullYear() === today.getFullYear()) classes.push('cell--today');
    if (state.selected && sameDay(date, state.selected)) classes.push('cell--selected');
    const dow = date.getDay();
    if (dow === 0 || dow === 6) classes.push('cell--weekend');

    // ---- хуки плагинов ----
    for (const res of CalendarPlugins.emit('cell', date, ctx)) {
      if (!res) continue;
      if (res.classes) classes.push(...res.classes);
      if (res.pins) extraPins.push(...res.pins);
      if (res.badge) badge = res.badge;
    }
    const dynamic = state.pins.get(key(date));
    if (dynamic) extraPins.push(...dynamic);

    const pinsHtml = extraPins.slice(0, 3).map(p => {
      const attrs = p.attrs
        ? Object.entries(p.attrs).map(([k, v]) => `data-${k}="${String(v).replace(/"/g, '&quot;')}"`).join(' ')
        : '';
      return `<span class="pin pin--${p.color || 'accent'}" ${attrs} title="${p.text}">${p.text}</span>`;
    }).join('');
    const more = extraPins.length > 3 ? `<span class="pin pin--blue">+${extraPins.length - 3}</span>` : '';

    return `<div class="${classes.join(' ')}" data-date="${key(date)}">
      <div class="cell__num"><span>${dayNum}</span>${badge ? `<span class="cell__badge">${badge}</span>` : ''}</div>
      <div class="cell__pins">${pinsHtml}${more}</div>
    </div>`;
  }

  function render() {
    renderHeader();
    const y = state.view.getFullYear(), m = state.view.getMonth();
    const first = new Date(y, m, 1);
    const startOffset = (first.getDay() + 6) % 7; // Пн=0 … Вс=6
    const start = new Date(y, m, 1 - startOffset);

    let html = '';
    for (let i = 0; i < 42; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      html += renderCell(d.getDate(), d, d.getMonth() !== m);
    }
    el.grid.innerHTML = html;

    CalendarPlugins.emit('onMonthRender', m + 1, y, ctx);
    renderSidebar();
  }

  function renderSidebar() {
    el.sidebar.innerHTML = CalendarPlugins.emit('sidebar', ctx)
      .filter(Boolean)
      .map(w => `<div class="widget">
        <div class="widget__title">${w.title}</div>
        <div class="widget__body">${w.html}</div>
      </div>`).join('');
  }

  function renderStatus() {
    const plugins = CalendarPlugins.all();
    el.status.innerHTML = `
      <span><span class="dot"></span>core v0.1</span>
      <span>plugins: ${plugins.length}</span>
      <span>${plugins.map(p => p.id).join(' · ') || '—'}</span>
      <span class="statusbar__plugins">electron-ready · widget-mode: off</span>`;
  }

  /* ---------- navigation ---------- */
  function shiftMonth(delta) {
    state.view = new Date(state.view.getFullYear(), state.view.getMonth() + delta, 1);
    render();
  }

  /* ---------- events ---------- */
  function bind() {
    el.prev.addEventListener('click', () => shiftMonth(-1));
    el.next.addEventListener('click', () => shiftMonth(1));
    el.today.addEventListener('click', () => { state.view = new Date(); state.view.setDate(1); render(); });

    el.grid.addEventListener('click', (e) => {
      const cellEl = e.target.closest('.cell');
      if (!cellEl) return;
      const [yy, mm, dd] = cellEl.dataset.date.split('-').map(Number);
      state.selected = new Date(yy, mm - 1, dd);
      CalendarPlugins.emit('onDateClick', state.selected, ctx);
      render();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') shiftMonth(-1);
      if (e.key === 'ArrowRight') shiftMonth(1);
      if (e.key === 't' || e.key === 'е') { state.view = new Date(); state.view.setDate(1); render(); }
    });
  }

  /* ---------- boot ---------- */
  function start() {
    el.title = document.getElementById('month-title');
    el.grid = document.getElementById('grid');
    el.weekdays = document.getElementById('weekdays');
    el.sidebar = document.getElementById('sidebar');
    el.status = document.getElementById('statusbar');
    el.prev = document.getElementById('prev-month');
    el.next = document.getElementById('next-month');
    el.today = document.getElementById('today-btn');

    for (const p of CalendarPlugins.all()) {
      try { if (p.init) p.init(ctx); }
      catch (err) { console.error(`[plugin:${p.id}] init failed:`, err); }
    }

    renderWeekdays();
    bind();
    render();
    renderStatus();

    // виджет может попросить «перейти к дате»
    if (window.desktop && window.desktop.onGoto) {
      window.desktop.onGoto((ds) => {
        const [yy, mm, dd] = ds.split('-').map(Number);
        state.selected = new Date(yy, mm - 1, dd);
        state.view = new Date(yy, mm - 1, 1);
        render();
      });
    }

    setInterval(() => CalendarPlugins.emit('onTick', ctx), 1000);
  }

  return { start, ctx, state };
})();
