/**
 * Встроенные плагины: часы.
 * (задачи и выбранная дата — в plugins/notes.plugin.js)
 */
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
      html: `<div class="clock-big" id="clock-widget">${this.time || '--:--:--'}</div>`,
    };
  },
});

CalendarApp.start();

if (window.desktop && window.desktop.isWidget) {
  document.body.classList.add('widget-mode');
}
