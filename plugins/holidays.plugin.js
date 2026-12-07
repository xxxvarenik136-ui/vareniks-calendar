/**
 * Пример плагина: выходные + праздники РФ.
 * Демонстрирует хуки: cell (маркеры дат) и sidebar (виджет).
 */
CalendarPlugins.register({
  id: 'holidays',
  name: 'Праздники РФ',

  HOLIDAYS: {
    '01-01': 'Новый год',
    '01-07': 'Рождество',
    '02-23': '23 фев',
    '03-08': '8 мар',
    '05-09': 'День Победы',
    '06-12': 'День России',
    '11-04': 'Народное единство',
  },

  cell(date) {
    const mmdd = String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
    const out = { pins: [], classes: [] };

    if (this.HOLIDAYS[mmdd]) {
      out.pins.push({ id: 'hol', text: this.HOLIDAYS[mmdd], color: 'red' });
      out.classes.push('cell--holiday');
    } else {
      const dow = date.getDay();
      if (dow === 0 || dow === 6) {
        out.pins.push({ id: 'we', text: 'off', color: 'yellow' });
      }
    }
    return out;
  },

  sidebar() {
    const today = new Date();
    const mmdd = String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
    const hol = this.HOLIDAYS[mmdd];
    if (hol) return { title: 'Сегодня', html: `🎉 <b style="color:var(--danger)">${hol}</b>` };
    return null;
  },
});
