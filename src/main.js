/**
 * Встроенные плагины: часы.
 * (задачи и выбранная дата — в plugins/notes.plugin.js)
 */
CalendarPlugins.register({
  id: 'clock',
  name: 'Часы',
  time: '',

  formatTime() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    const h = d.getHours();
    if (CalendarSettings.get('timeFormat') === '12') {
      return `${p(h % 12 || 12)}:${p(d.getMinutes())}:${p(d.getSeconds())} ${h < 12 ? 'AM' : 'PM'}`;
    }
    return `${p(h)}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  },

  onTick() {
    this.time = this.formatTime();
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
