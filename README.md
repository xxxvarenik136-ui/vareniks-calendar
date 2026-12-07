# Varenik's Calendar

Модульный календарь на Electron с системой плагинов («обвесов»).
Шрифт — JetBrains Mono. Тёмная тема.

## Запуск / сборка

```bash
npm install
npm start          # запуск
npm run dist       # собрать portable .exe (dist/VareniksCalendar.exe)
```

## Архитектура

```
index.html            — разметка
styles.css            — дизайн (токены в :root)
electron/main.js      — оболочка: окно приложения + трей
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

## Встроенные плагины

- `holidays` — праздники РФ и выходные.
- `notes` — задачи: **колесо мыши (СКМ) по дню** открывает окно создания;
  время, 4 цвета (красный/зелёный/синий/оранжевый), ссылка; **ПКМ** — выполнить / изменить / удалить;
  **2×клик** по задаче открывает ссылку в браузере; вкладки «Активные / Выполненные / Все»,
  цветные фильтры и сумма времени по выполненным. Данные хранятся в localStorage.

## Режимы просмотра

Месяц / Неделя / День — переключаются в шапке или клавишами `1`/`2`/`3`,
навигация стрелками `←`/`→`, возврат к сегодня — клавиша `T`.

## Планы

- [x] заметки/задачи (время, цвета, выполненные, фильтр)
- [ ] автозагрузка плагинов из папки `plugins/` (через `fs` в Electron)
- [ ] настройки приложения (первый день недели, формат времени)
- [ ] экспорт/импорт заметок в JSON рядом с exe
