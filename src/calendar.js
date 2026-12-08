/**
 * Calendar Core — рендер, навигация (месяц/неделя/день), диспетч хуков плагинов.
 */
window.CalendarApp = (() => {
  const MONTHS_RU = ['Январь','Февраль','Март','Апрель','Май','Июнь',
                     'Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
  const MONTHS_RU_GEN = ['января','февраля','марта','апреля','мая','июня',
                         'июля','августа','сентября','октября','ноября','декабря'];
  const WEEKDAYS_RU = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];

  const el = {};
  const state = {
    view: startOfMonth(new Date()), // month: 1-е число; week: понедельник; day: сам день
    mode: 'month',                 // 'month' | 'week' | 'day'
    selected: null,
    pins: new Map(),               // 'YYYY-MM-DD' -> Set<Pin> (динамические, от плагинов)
  };

  /* ---------- utils ---------- */
  // ВАЖНО: локальная дата без toISOString() — иначе UTC сдвигает день в ±часовых поясах
  const key = (d) => d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
  const sameDay = (a, b) => a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const mondayOf = (d) => addDays(d, -((d.getDay() + 6) % 7));
  function startOfMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }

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

  /* ---------- header ---------- */
  function renderHeader() {
    const v = state.view;
    if (state.mode === 'month') {
      el.title.innerHTML = `${MONTHS_RU[v.getMonth()]} <span class="year">${v.getFullYear()}</span>`;
    } else if (state.mode === 'week') {
      const a = state.view, b = addDays(state.view, 6);
      const left = a.getMonth() === b.getMonth()
        ? `${a.getDate()}–${b.getDate()} ${MONTHS_RU_GEN[a.getMonth()]}`
        : `${a.getDate()} ${MONTHS_RU_GEN[a.getMonth()]} – ${b.getDate()} ${MONTHS_RU_GEN[b.getMonth()]}`;
      el.title.innerHTML = `${left} <span class="year">${b.getFullYear()}</span>`;
    } else {
      el.title.innerHTML = `${v.getDate()} ${MONTHS_RU_GEN[v.getMonth()]} <span class="year">${v.getFullYear()}</span>`;
    }
    document.body.classList.toggle('mode-day', state.mode === 'day');
    document.body.classList.toggle('mode-week', state.mode === 'week');
  }

  function renderWeekdays() {
    el.weekdays.innerHTML = WEEKDAYS_RU.map((w, i) =>
      `<div class="weekday" ${i === 5 ? 'data-sat' : i === 6 ? 'data-sun' : ''}>${w}</div>`).join('');
  }

  /* ---------- cells ---------- */
  function cellHtml(dayNum, date, isOther) {
    const today = new Date();
    const classes = ['cell'];
    const extraPins = [];
    let badge = '';

    if (isOther) classes.push('cell--other');
    if (sameDay(date, today)) classes.push('cell--today');
    if (state.selected && sameDay(date, state.selected)) classes.push('cell--selected');
    const dow = date.getDay();
    if (dow === 6) classes.push('cell--sat');
    if (dow === 0) classes.push('cell--sun');

    // ---- хуки плагинов ----
    for (const res of CalendarPlugins.emit('cell', date, ctx)) {
      if (!res) continue;
      if (res.classes) classes.push(...res.classes);
      if (res.pins) extraPins.push(...res.pins);
      if (res.badge) badge = res.badge;
    }
    const dynamic = state.pins.get(key(date));
    if (dynamic) extraPins.push(...dynamic);

    const max = state.mode === 'day' ? Infinity : 3;
    const pinsHtml = extraPins.slice(0, max).map(p => {
      const attrs = p.attrs
        ? Object.entries(p.attrs).map(([k, v]) => `data-${k}="${String(v).replace(/"/g, '&quot;')}"`).join(' ')
        : '';
      const draggable = p.draggable ? ' draggable="true"' : '';
      return `<span class="pin pin--${p.color || 'accent'}" ${attrs}${draggable} title="${p.text}">${p.text}</span>`;
    }).join('');
    const more = extraPins.length > max
      ? `<span class="pin pin--purple">+${extraPins.length - max}</span>` : '';

    return `<div class="${classes.join(' ')}" data-date="${key(date)}">
      <div class="cell__num">${dayNum}</div>
      ${badge ? `<div class="cell__badge">${badge}</div>` : ''}
      <div class="cell__pins">${pinsHtml}${more}</div>
    </div>`;
  }

  function render() {
    renderHeader();
    const v = state.view;

    if (state.mode === 'month') {
      const start = addDays(mondayOf(v), 0);
      let html = '';
      for (let i = 0; i < 42; i++) {
        const d = addDays(start, i);
        html += cellHtml(d.getDate(), d, d.getMonth() !== v.getMonth());
      }
      el.grid.innerHTML = html;
    } else if (state.mode === 'week') {
      let html = '';
      for (let i = 0; i < 7; i++) {
        const d = addDays(v, i);
        html += cellHtml(d.getDate(), d, false);
      }
      el.grid.innerHTML = html;
    } else {
      el.grid.innerHTML = cellHtml(v.getDate(), v, false).replace('class="cell', 'class="cell daypanel');
    }

    CalendarPlugins.emit('onMonthRender', v.getMonth() + 1, v.getFullYear(), ctx);
    renderSidebar();
    positionSidebar();
  }

  function renderSidebar() {
    const widgets = CalendarPlugins.emit('sidebar', ctx).flat().filter(Boolean);
    el.sidebar.innerHTML = widgets.map(w => `<div class="widget ${w.class || ''}">
        <div class="widget__title">${w.title}</div>
        <div class="widget__body">${w.html}</div>
      </div>`).join('');
  }

  /* ---------- sidebar drawer ---------- */
  let sidebarOpen = false;

  function positionSidebar() {
    if (!el.header || !el.sidebarShell) return;
    const top = el.header.offsetTop + el.header.offsetHeight + 16;
    el.sidebarShell.style.top = Math.max(12, top) + 'px';
  }

  function setSidebar(open, persist = true) {
    sidebarOpen = !!open;
    document.body.classList.toggle('sidebar-open', sidebarOpen);

    if (el.sidebarToggle) {
      el.sidebarToggle.setAttribute('aria-expanded', String(sidebarOpen));
    }
    if (el.sidebarShell) {
      el.sidebarShell.setAttribute('aria-hidden', String(!sidebarOpen));
      el.sidebarShell.inert = !sidebarOpen;
    }

    if (persist) {
      try { localStorage.setItem('cal:ui:sidebar', sidebarOpen ? '1' : '0'); } catch {}
    }
  }

  /* ---------- navigation ---------- */
  function shift(delta) {
    if (state.mode === 'month') state.view = new Date(state.view.getFullYear(), state.view.getMonth() + delta, 1);
    else if (state.mode === 'week') state.view = addDays(state.view, 7 * delta);
    else state.view = addDays(state.view, delta);
    render();
  }

  function goToday() {
    const t = new Date();
    state.selected = t;
    state.view = state.mode === 'month' ? startOfMonth(t)
      : state.mode === 'week' ? mondayOf(t) : t;
    render();
  }

  function setMode(mode) {
    if (state.mode === mode) return;
    const anchor = state.selected || state.view;
    state.mode = mode;
    state.view = mode === 'month' ? startOfMonth(anchor)
      : mode === 'week' ? mondayOf(anchor) : anchor;
    el.viewtabs?.querySelectorAll('button').forEach(b =>
      b.classList.toggle('is-active', b.dataset.mode === mode));
    render();
  }

  /* ---------- events ---------- */
  function bind() {
    el.prev.addEventListener('click', () => shift(-1));
    el.next.addEventListener('click', () => shift(1));
    el.today?.addEventListener('click', goToday);

    el.sidebarToggle?.addEventListener('click', () => setSidebar(!sidebarOpen));
    el.sidebarClose?.addEventListener('click', () => setSidebar(false));
    window.addEventListener('resize', () => requestAnimationFrame(positionSidebar));

    // Capture: модалки/меню должны получить Escape первыми.
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && sidebarOpen &&
          !document.querySelector('.modal.is-open, .ctxmenu.is-open')) {
        setSidebar(false);
      }
    }, true);

    el.viewtabs?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-mode]');
      if (b) setMode(b.dataset.mode);
    });

    el.grid.addEventListener('click', (e) => {
      const cellEl = e.target.closest('.cell');
      if (!cellEl) return;
      const [yy, mm, dd] = cellEl.dataset.date.split('-').map(Number);
      state.selected = new Date(yy, mm - 1, dd);
      CalendarPlugins.emit('onDateClick', state.selected, ctx);
      render();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') shift(-1);
      if (e.key === 'ArrowRight') shift(1);
      if (e.key === 't' || e.key === 'е') goToday();
      if (e.key === '1') setMode('month');
      if (e.key === '2') setMode('week');
      if (e.key === '3') setMode('day');
    });
  }

  /* ---------- boot ---------- */
  function start() {
    el.title = document.getElementById('month-title');
    el.grid = document.getElementById('grid');
    el.weekdays = document.getElementById('weekdays');
    el.sidebar = document.getElementById('sidebar');
    el.sidebarShell = document.getElementById('sidebar-shell');
    el.sidebarToggle = document.getElementById('sidebar-toggle');
    el.sidebarClose = document.getElementById('sidebar-close');
    el.header = document.querySelector('.header');
    el.status = document.getElementById('statusbar');
    el.viewtabs = document.getElementById('viewtabs');
    el.prev = document.getElementById('prev-month');
    el.next = document.getElementById('next-month');
    el.today = document.getElementById('today-btn');

    for (const p of CalendarPlugins.all()) {
      try { if (p.init) p.init(ctx); }
      catch (err) { console.error(`[plugin:${p.id}] init failed:`, err); }
    }

    renderWeekdays();
    bind();

    let sidebarSaved = false;
    try { sidebarSaved = localStorage.getItem('cal:ui:sidebar') === '1'; } catch {}
    setSidebar(sidebarSaved, false);
    positionSidebar();
    window.addEventListener('load', positionSidebar);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(positionSidebar).catch(() => {});
    }

    render();

    setInterval(() => CalendarPlugins.emit('onTick', ctx), 1000);
  }

  return { start, ctx, state, key, mondayOf, addDays };
})();
