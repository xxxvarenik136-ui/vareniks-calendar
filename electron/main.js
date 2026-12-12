/**
 * Electron main process — Varenik's Calendar.
 * Окно календаря + значок в трее.
 */
const { app, BrowserWindow, Tray, Menu, nativeImage, shell, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWin = null;
let tray = null;

const MAX_DATA_BYTES = 25 * 1024 * 1024;
const EVENT_FILTERS = [{ name: 'Varenik Calendar', extensions: ['var', 'json'] }];

function fileStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
}

function createMainWindow() {
  mainWin = new BrowserWindow({
    width: 1280, height: 860, minWidth: 900, minHeight: 640,
    backgroundColor: '#0d0e15',
    title: "Varenik's Calendar",
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true },
  });
  mainWin.removeMenu(); // без системного меню File / Edit / View / Window / Help
  mainWin.loadFile(path.join(__dirname, '..', 'index.html'));
  mainWin.once('ready-to-show', () => mainWin.show());
  mainWin.on('close', (e) => {
    if (app.isQuitting) return;
    e.preventDefault(); mainWin.hide();          // закрытие окна = в трей
  });
}

ipcMain.handle('window:minimize', () => mainWin && mainWin.minimize());
ipcMain.handle('window:close', () => mainWin && mainWin.hide());
ipcMain.handle('shell:open', (_e, url) => { if (/^https?:\/\//i.test(url)) shell.openExternal(url); });

/* ---------- экспорт / импорт событий (.var) ---------- */
ipcMain.handle('file:save', async (_e, options = {}) => {
  const content = typeof options.content === 'string' ? options.content : '';
  if (!content) return { canceled: true, error: 'нет данных для сохранения' };
  if (Buffer.byteLength(content, 'utf8') > MAX_DATA_BYTES) {
    return { canceled: true, error: 'файл слишком большой' };
  }

  const defaultName = String(options.defaultName || `varenik-events-${fileStamp()}.var`)
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-');
  const opts = {
    title: options.title || 'Экспорт событий',
    defaultPath: path.join(app.getPath('documents'), defaultName),
    filters: EVENT_FILTERS,
  };
  const res = mainWin ? await dialog.showSaveDialog(mainWin, opts) : await dialog.showSaveDialog(opts);
  if (res.canceled || !res.filePath) return { canceled: true };

  const filePath = path.extname(res.filePath) ? res.filePath : res.filePath + '.var';
  try {
    fs.writeFileSync(filePath, content, 'utf8');
    return { canceled: false, filePath };
  } catch (err) {
    return { canceled: false, error: err.message };
  }
});

ipcMain.handle('file:open', async () => {
  const opts = {
    title: 'Импорт событий',
    properties: ['openFile'],
    filters: EVENT_FILTERS,
  };
  const res = mainWin ? await dialog.showOpenDialog(mainWin, opts) : await dialog.showOpenDialog(opts);
  if (res.canceled || !res.filePaths?.length) return { canceled: true };

  const filePath = res.filePaths[0];
  try {
    const stat = fs.statSync(filePath);
    if (stat.size > MAX_DATA_BYTES) return { canceled: false, error: 'файл слишком большой' };
    return { canceled: false, filePath, content: fs.readFileSync(filePath, 'utf8') };
  } catch (err) {
    return { canceled: false, error: err.message };
  }
});

/** Резервная копия перед импортом — в userData/backups. */
ipcMain.handle('data:backup', async (_e, options = {}) => {
  const content = typeof options.content === 'string' ? options.content : '';
  if (!content) return { canceled: true, error: 'нет данных для резерва' };
  try {
    const dir = path.join(app.getPath('userData'), 'backups');
    fs.mkdirSync(dir, { recursive: true });
    const filePath = path.join(dir, `events-before-import-${fileStamp()}.var`);
    fs.writeFileSync(filePath, content, 'utf8');
    return { canceled: false, filePath };
  } catch (err) {
    return { canceled: false, error: err.message };
  }
});

function createTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, 'tray.png'));
  tray = new Tray(icon.isEmpty() ? path.join(__dirname, '..', 'build', 'icon.ico') : icon);
  tray.setToolTip("Varenik's Calendar");
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Открыть календарь', click: () => { if (!mainWin || mainWin.isDestroyed()) createMainWindow(); else { mainWin.show(); mainWin.focus(); } } },
    { type: 'separator' },
    { label: 'Выход', click: () => { app.isQuitting = true; app.quit(); } },
  ]));
  tray.on('click', () => mainWin && (mainWin.isVisible() ? mainWin.hide() : mainWin.show()));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWin && mainWin.isVisible()) mainWin.focus();
    else if (mainWin) mainWin.show();
    else createMainWindow();
  });

  app.whenReady().then(() => {
    createMainWindow();
    createTray();
  });

  app.on('before-quit', () => { app.isQuitting = true; });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
