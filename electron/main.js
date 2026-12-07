/**
 * Electron main process — Varenik's Calendar.
 *
 *  • Обычный запуск          → окно приложения + виджет «сегодня» на десктопе
 *  • --widget (автостарт)    → только виджет
 *  • Виджет: frameless, transparent, alwaysOnTop; перетаскивание зажатой СКМ;
 *    позиция запоминается; открывается автоматически при включении Windows.
 */
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const WIDGET_ONLY = process.argv.includes('--widget');
let mainWin = null;
let widgetWin = null;
let tray = null;

/* ---------- widget position persistence ---------- */
const cfgPath = () => path.join(app.getPath('userData'), 'widget.json');
function loadPos() {
  try { return JSON.parse(fs.readFileSync(cfgPath(), 'utf8')); } catch { return null; }
}
function savePos(p) {
  try { fs.mkdirSync(app.getPath('userData'), { recursive: true });
        fs.writeFileSync(cfgPath(), JSON.stringify(p)); } catch {}
}

/* ---------- windows ---------- */
function createMainWindow() {
  mainWin = new BrowserWindow({
    width: 1280, height: 860, minWidth: 900, minHeight: 640,
    backgroundColor: '#0b0d10',
    title: "Varenik's Calendar",
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true },
  });
  mainWin.loadFile(path.join(__dirname, '..', 'index.html'));
  mainWin.once('ready-to-show', () => mainWin.show());
  mainWin.on('close', (e) => {
    if (app.isQuitting) return;
    e.preventDefault(); mainWin.hide();          // закрытие = в трей
  });
}

function createWidgetWindow() {
  const { width } = screen.getPrimaryDisplay().workAreaSize;
  const W = 330, H = 470;
  const saved = loadPos();
  widgetWin = new BrowserWindow({
    width: W, height: H,
    x: saved && Number.isFinite(saved.x) ? saved.x : width - W - 24,
    y: saved && Number.isFinite(saved.y) ? saved.y : 24,
    frame: false, transparent: true, alwaysOnTop: true,
    skipTaskbar: true, resizable: true, minimizable: false,
    maximizable: false, fullscreenable: false, hasShadow: true,
    focusable: true, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true },
  });
  widgetWin.setAlwaysOnTop(true, 'screen-saver');
  widgetWin.loadFile(path.join(__dirname, '..', 'widget.html'));
  widgetWin.once('ready-to-show', () => widgetWin.showInactive());

  const persist = () => { const [x, y] = widgetWin.getPosition(); savePos({ x, y }); };
  widgetWin.on('moved', persist);
  widgetWin.on('resized', persist);
  widgetWin.on('closed', () => { widgetWin = null; });
}

/* ---------- IPC ---------- */
ipcMain.handle('window:minimize', () => mainWin && mainWin.minimize());
ipcMain.handle('window:close', () => mainWin && mainWin.hide());
ipcMain.handle('shell:open', (_e, url) => { if (/^https?:\/\//i.test(url)) shell.openExternal(url); });

ipcMain.handle('widget:move', (_e, x, y) => { widgetWin && widgetWin.setPosition(Math.round(x), Math.round(y)); });
ipcMain.handle('widget:pos', () => widgetWin ? widgetWin.getPosition() : [0, 0]);
ipcMain.handle('widget:toggle', () => {
  if (!widgetWin) createWidgetWindow();
  else widgetWin.isVisible() ? widgetWin.hide() : widgetWin.showInactive();
});

// «перейти к дате» из виджета → главное окно
ipcMain.handle('app:goto', (_e, dateStr) => {
  if (!mainWin) createMainWindow();
  if (!mainWin.isVisible()) mainWin.show();
  mainWin.focus();
  mainWin.webContents.once('did-finish-load', () => mainWin.webContents.send('calendar:goto', dateStr));
  if (mainWin.webContents.getURL()) mainWin.webContents.send('calendar:goto', dateStr);
});

function setAutoStart(enabled) {
  if (!app.isPackaged) return;   // в дев-режиме не трогаем автостарт
  app.setLoginItemSettings({
    openAtLogin: enabled,
    args: ['--widget'],
    path: process.execPath,
  });
}

/* ---------- tray ---------- */
function createTray() {
  try {
    const icon = require('electron').nativeImage.createFromPath(path.join(__dirname, 'tray.png'));
    tray = new Tray(icon.isEmpty() ? path.join(__dirname, '..', 'build', 'icon.ico') : icon);
    tray.setToolTip("Varenik's Calendar");
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Открыть календарь', click: () => { if (!mainWin || mainWin.isDestroyed()) createMainWindow(); else { mainWin.show(); mainWin.focus(); } } },
      { label: 'Виджет на столе', type: 'checkbox', checked: !!(widgetWin && widgetWin.isVisible()), click: (it) => {
          if (it.checked && (!widgetWin || widgetWin.isDestroyed())) createWidgetWindow();
          else widgetWin && widgetWin.showInactive();
        } },
      { label: 'Автозапуск с Windows', type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin, click: (it) => setAutoStart(it.checked) },
      { type: 'separator' },
      { label: 'Выход', click: () => { app.isQuitting = true; app.quit(); } },
    ]));
    tray.on('click', () => mainWin && (mainWin.isVisible() ? mainWin.hide() : mainWin.show()));
  } catch (e) { console.error('tray:', e.message); }
}

/* ---------- boot ---------- */
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWin && mainWin.isVisible()) mainWin.focus();
    else if (mainWin) mainWin.show();
    else createMainWindow();
  });

  app.whenReady().then(() => {
    createWidgetWindow();
    if (!WIDGET_ONLY) createMainWindow();
    if (!WIDGET_ONLY) setAutoStart(true);   // при первой установке — включаем автостарт виджета
    if (!WIDGET_ONLY) createTray();
  });

  app.on('before-quit', () => { app.isQuitting = true; });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
