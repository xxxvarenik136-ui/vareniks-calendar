/* Генерирует превью для README: docs/preview.png, docs/settings.png, docs/snowflakes.png */
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs');
const PROFILE = path.join(os.tmpdir(), 'varenik-calendar-screenshot');

// отдельный профиль — демо-данные не попадают в реальный календарь
try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch {}
app.setPath('userData', PROFILE);

const DEMO = {
  '2026-12-07': [
    { id: 'd1', text: 'Русский язык', color: 'accent', link: '', est: 90, done: false },
    { id: 'd2', text: 'Проверка ЕГЭ', color: 'red', link: '', est: 45, done: false },
  ],
  '2026-12-09': [
    { id: 'd3', text: 'Тренировка', color: 'blue', link: '', est: 60, done: false },
  ],
  '2026-12-12': [
    { id: 'd4', text: 'Учёба (мат)', color: 'accent', link: '', est: 120, done: false },
  ],
  '2026-12-18': [
    { id: 'd5', text: 'Созвон с командой', color: 'orange', link: 'https://example.com', est: 30, done: false },
  ],
  '2026-12-21': [
    { id: 'd6', text: 'Отчёт за семестр', color: 'red', link: '', est: 180, done: true, doneAt: 1796640000000 },
  ],
};

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const shot = async (win, name) => {
  await sleep(350);
  fs.writeFileSync(path.join(OUT, name), (await win.webContents.capturePage()).toPNG());
  console.log('saved', path.join('docs', name));
};

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1420,
    height: 900,
    show: false,
    backgroundColor: '#0d0e15',
    webPreferences: {
      offscreen: false,
      preload: path.join(ROOT, 'electron', 'preload.js'),
      contextIsolation: true,
      backgroundThrottling: false,
    },
  });

  await win.loadFile(path.join(ROOT, 'index.html'));
  await sleep(400);

  // демо-данные: пишем в localStorage и надёжно перезагружаем страницу
  await win.webContents.executeJavaScript(`
    localStorage.removeItem('cal:ui:sidebar');
    localStorage.setItem('cal:notes', ${JSON.stringify(JSON.stringify(DEMO))});
  `);
  await new Promise((res) => {
    win.webContents.once('did-finish-load', res);
    win.webContents.reload();
  });
  await win.webContents.executeJavaScript('document.fonts.ready.then(() => true)').catch(() => {});
  await sleep(500);

  await win.webContents.executeJavaScript(`
    (() => {
      document.getElementById('sidebar-toggle').click();
      const c = document.querySelector('.cell[data-date="2026-12-07"]');
      if (c) c.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    })()
  `);
  await sleep(500);

  win.showInactive();
  await sleep(400);
  await shot(win, 'preview.png');

  // настройки: плагины и экспорт/импорт событий
  await win.webContents.executeJavaScript(`
    (() => {
      document.getElementById('brand-btn').click();
      document.querySelector('[data-menu-action=settings]').click();
    })()
  `);
  await shot(win, 'settings.png');

  // эффект снежинок под курсором
  await win.webContents.executeJavaScript(`
    (() => {
      document.querySelector('#settings-modal [data-close]').click();
      const cell = document.querySelector('.cell[data-date="2026-12-22"]');
      const r = cell.getBoundingClientRect();
      document.dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true, button: 0, pointerType: 'mouse',
        clientX: r.left + r.width / 2, clientY: r.top + r.height / 2,
      }));
    })()
  `);
  await sleep(180);
  await shot(win, 'snowflakes.png');

  win.hide();
  app.quit();
});
