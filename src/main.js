/**
 * Встроенные плагины: часы.
 * (виджет выбранной даты и задачи — в plugins/notes.plugin.js)
 */
CalendarPlugins.register({
  id: 'clock',
  time: '',
  dateLine: '',

  onTick() {
    const now = new Date();
    this.time = now.toLocaleTimeString('ru-RU');
    this.dateLine = now.toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
    const el = document.getElementById('clock-widget');
    if (el) el.textContent = this.time;
    const dl = document.getElementById('clock-date');
    if (dl) dl.textContent = this.dateLine;
  },

  sidebar() {
    return {
      title: 'Локальное время',
      class: 'widget--night',
      html: `
        <div class="clock-big" id="clock-widget">${this.time || '--:--:--'}</div>
        <div class="clock-date" id="clock-date">${this.dateLine || ''}</div>
        <svg class="decor" viewBox="0 0 300 70" preserveAspectRatio="none">
          <g fill="#0c0d16">
            <path d="M0 70 L0 40 Q30 30 60 42 L60 70 Z"/>
            <path d="M95 70 L95 38 L100 26 L105 38 L105 70 Z"/>
            <path d="M120 70 L128 44 L136 70 Z"/>
            <path d="M150 70 L156 40 L162 70 Z"/>
            <path d="M185 70 L185 20 L190 20 L190 12 L196 20 L202 20 L202 70 Z"/>
            <path d="M210 70 L210 28 L215 16 L220 28 L220 70 Z"/>
            <path d="M235 70 L245 34 L255 70 Z"/>
            <path d="M270 70 L270 42 Q285 34 300 44 L300 70 Z"/>
          </g>
        </svg>`,
    };
  },
});

CalendarApp.start();

/* ---------- режим виджета (Electron --widget) — legacy, теперь отдельное окно widget.html ---------- */
if (window.desktop && window.desktop.isWidget) {
  document.body.classList.add('widget-mode');
}
