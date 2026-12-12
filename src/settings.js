/**
 * Settings — общие настройки приложения (localStorage + подписки).
 *
 *   CalendarSettings.get(name)        — текущее значение
 *   CalendarSettings.set(name, value) — сохранить и оповестить подписчиков
 *   CalendarSettings.subscribe(fn)    — fn(name, value) при изменении
 */
window.CalendarSettings = (() => {
  const KEY = 'cal:settings';
  const DEFAULTS = {
    weekStart: 1,        // 1 — понедельник, 0 — воскресенье
    timeFormat: '24',    // '24' | '12'
    disabledPlugins: [], // id отключённых плагинов
  };

  const data = { ...DEFAULTS };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (saved && typeof saved === 'object') Object.assign(data, saved);
  } catch {}

  const listeners = new Set();

  function get(name) {
    return data[name] !== undefined ? data[name] : DEFAULTS[name];
  }

  function set(name, value) {
    if (get(name) === value) return;
    data[name] = value;
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {}
    for (const fn of listeners) {
      try { fn(name, value); } catch (err) { console.error('[settings] listener failed:', err); }
    }
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  return { get, set, subscribe, DEFAULTS };
})();
