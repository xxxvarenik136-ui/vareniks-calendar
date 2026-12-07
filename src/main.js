/**
 * Внутренний плагин ядра: виджет выбранной даты + часы.
 */
CalendarPlugins.register({
  id: 'core-info',

  sidebar(ctx) {
    const sel = ctx.state.selected;
    if (!sel) {
      return { title: 'selected', html: `<span style="color:var(--text-faint)">кликните по дате…</span>` };
    }
    const d = sel.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    return { title: 'selected', html: `<div class="selected-date">${d}</div>` };
  },
});

CalendarPlugins.register({
  id: 'clock',
  time: '',

  onTick() {
    this.time = new Date().toLocaleTimeString('ru-RU');
    const el = document.getElementById('clock-widget');
    if (el) el.textContent = this.time;
  },

  sidebar() {
    return {
      title: 'local time',
      html: `<div id="clock-widget" style="font-size:20px;color:var(--accent);letter-spacing:2px">${this.time}</div>`,
    };
  },
});

CalendarApp.start();

/* ---------- режим виджета (Electron --widget) ---------- */
if (window.desktop && window.desktop.isWidget) {
  document.body.classList.add('widget-mode');
  // в виджете оставляем только сетку compact + часы
  document.querySelectorAll('.header, .statusbar').forEach(el => el.remove());
}

