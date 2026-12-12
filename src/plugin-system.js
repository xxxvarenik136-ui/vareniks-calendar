/**
 * Plugin System — ядро расширения календаря.
 *
 * Плагин = объект с уникальным id и набором опциональных хуков:
 *
 *   init(ctx)              — вызывается один раз при старте
 *   onMonthRender(month, year, ctx) — при перерисовке сетки
 *   cell(date, ctx)        -> { pins?: Pin[], classes?: string[], badge?: string }
 *   onDateClick(date, ctx) — клик по ячейке
 *   sidebar(ctx)           -> { title, html } | null — виджет в правой панели
 *   onTick(ctx)            — раз в секунду (для часов/таймеров)
 *   onEnabledChange(on)    — плагин включили/отключили в настройках
 *
 * ctx (контекст) даёт плагину доступ к ядру:
 *   ctx.state            — текущая дата/выбор
 *   ctx.setPin / rmPin   — динамические метки на датах
 *   ctx.rerender()       — перерисовать сетку
 *   ctx.store.get / set  — персистентное хранилище (localStorage)
 */
window.CalendarPlugins = (() => {
  const registry = new Map();
  const savedDisabled = CalendarSettings.get('disabledPlugins');
  const disabled = new Set(Array.isArray(savedDisabled) ? savedDisabled : []);

  function register(plugin) {
    if (!plugin || !plugin.id) throw new Error('Plugin must have an id');
    if (registry.has(plugin.id)) throw new Error(`Duplicate plugin id: ${plugin.id}`);
    plugin.enabled = !disabled.has(plugin.id);
    registry.set(plugin.id, plugin);
  }

  function unregister(id) { registry.delete(id); }
  function all() { return [...registry.values()]; }
  function get(id) { return registry.get(id); }
  function isEnabled(id) { return !disabled.has(id); }

  function saveDisabled() {
    CalendarSettings.set('disabledPlugins', [...disabled]);
  }

  function setEnabled(id, enabled) {
    const plugin = registry.get(id);
    if (!plugin) return false;

    const on = !!enabled;
    if (isEnabled(id) !== on) {
      if (on) disabled.delete(id); else disabled.add(id);
      saveDisabled();
    }
    plugin.enabled = on;

    if (typeof plugin.onEnabledChange === 'function') {
      try { plugin.onEnabledChange(on); }
      catch (err) { console.error(`[plugin:${id}] onEnabledChange failed:`, err); }
    }
    return true;
  }

  /** Безопасный вызов хука всех включённых плагинов; ошибки одного не ломают остальные */
  function emit(hook, ...args) {
    const results = [];
    for (const p of registry.values()) {
      if (disabled.has(p.id)) continue;
      try {
        if (typeof p[hook] === 'function') results.push(p[hook](...args));
      } catch (err) {
        console.error(`[plugin:${p.id}] hook "${hook}" failed:`, err);
      }
    }
    return results;
  }

  return { register, unregister, all, get, emit, isEnabled, setEnabled };
})();
