# Varenik's Calendar

Модульный календарь на Electron с системой плагинов («обвесов»).
Шрифт — JetBrains Mono. Тёмная тема. Готов к режиму виджета на рабочем столе.

## Запуск / сборка

```bash
npm install
npm start          # обычное окно
npm run widget     # режим виджета (без рамки, поверх всех окон)
npm run dist       # собрать portable .exe (dist/VareniksCalendar.exe)
```


## Архитектура

```
index.html            — разметка
styles.css            — дизайн (токены в :root)
electron/main.js      — оболочка: окно приложения + режим виджета + трей
electron/preload.js   — мост window.desktop.* для плагинов
src/plugin-system.js  — реестр и диспетчер хуков (CalendarPlugins)
src/calendar.js       — ядро календаря (CalendarApp)
src/main.js           — встроенные плагины + старт
plugins/*.plugin.js   — внешние плагины, подключаются в index.html
```

## Как написать плагин

Плагин — объект, зарегистрированный до `CalendarApp.start()`:

```js
CalendarPlugins.register({
  id: 'my-plugin',                 // уникальные id — обязателен

  init(ctx) {},                    // один раз при старте
  cell(date, ctx) {                // на каждую ячейку при перерисовке
    return {
      pins:    [{ id: 'x', text: 'до 3', color: 'red' }], // цвета: accent|blue|red|yellow
      classes: ['cell--mine'],     // свои CSS-классы ячейки
      badge:   'W42',              // маленький текст в углу ячейки
    };
  },
  onDateClick(date, ctx) {},       // клик по дате
  onMonthRender(month, year, ctx) {},
  onTick(ctx) {},                  // раз в секунду
  sidebar(ctx) {                   // виджет в правой панели
    return { title: 'мой виджет', html: '<b>ok</b>' };
  },
});
```

`ctx` даёт плагину:
- `ctx.state` — `view` (отображаемый месяц), `selected` (выбранная дата);
- `ctx.setPin(date, pin)` / `ctx.rmPin(date, pinId)` — динамические метки;
- `ctx.rerender()` — перерисовать сетку;
- `ctx.store.get(key, fallback)` / `ctx.store.set(key, val)` — персистентное хранилище.

Ошибки в одном плагине изолированы — остальные продолжают работать.

Подключить плагин: добавить `<script src="plugins/my.plugin.js"></script>`
в `index.html` до `src/main.js`.

## Режим виджета

`electron/main.js` при флаге `--widget` создаёт frameless-окно
`alwaysOnTop` в углу экрана; `styles.css` (`body.widget-mode`) переключает
компактную сетку. Фон прозрачный + blur, перетаскивание за виджет-панель.

## Встроенные плагины

- `holidays` — праздники РФ и выходные.
- `notes` — заметки: **колесо мыши (СКМ) по дню** открывает окно создания;
  4 цвета (красный/зелёный/синий/оранжевый), поле ссылки; заметки
  сохраняются в localStorage и переживают закрытие; **двойной клик**
  по заметке открывает её ссылку в браузере, одиночный клик — редактирование/удаление.

## Планы

- [x] заметки (см. плагин `notes`)
- [ ] автозагрузка плагинов из папки `plugins/` (через `fs` в Electron)
- [ ] настройки приложения (первый день недели, формат времени)
- [ ] клики сквозь прозрачные области виджета
- [ ] экспорт/импорт заметок в JSON рядом с exe
