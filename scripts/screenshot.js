/* Снимает превью календаря в docs/preview.png (запуск: npx electron scripts/screenshot.js) */
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '..');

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

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1420,
    height: 900,
    show: false,
    backgroundColor: '#0d0e15',
    webPreferences: { offscreen: false, preload: path.join(ROOT, 'electron', 'preload.js'), contextIsolation: true },
  });

  await win.loadFile(path.join(ROOT, 'index.html'));
  await new Promise(r => setTimeout(r, 400));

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
  await new Promise(r => setTimeout(r, 500));
  await win.webContents.executeJavaScript(`
    (() => {
      document.getElementById('sidebar-toggle').click();
      const c = document.querySelector('.cell[data-date="2026-12-07"]');
      if (c) c.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    })()
  `);
  await new Promise(r => setTimeout(r, 500));
  const sel = await win.webContents.executeJavaScript(`document.querySelector('.sel-date')?.textContent || 'no sel'`);
  console.log('selection:', sel);

  // Показать окно на мгновение, чтобы capturePage получил актуальный кадр,
  // а не последний отрисованный при скрытом окне.
  win.showInactive();
  await new Promise(r => setTimeout(r, 400));
  const img = await win.webContents.capturePage();
  win.hide();
  const out = path.join(ROOT, 'docs', 'preview.png');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, img.toPNG());
  console.log('saved', out, img.getSize());
  app.quit();
});
