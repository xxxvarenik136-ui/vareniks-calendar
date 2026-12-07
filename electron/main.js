/**
 * Electron main process — Varenik's Calendar.
 * Окно календаря + значок в трее.
 */
const { app, BrowserWindow, Tray, Menu, nativeImage, shell, ipcMain } = require('electron');
const path = require('path');

let mainWin = null;
let tray = null;

function createMainWindow() {
  mainWin = new BrowserWindow({
    width: 1280, height: 860, minWidth: 900, minHeight: 640,
    backgroundColor: '#0d0e15',
    title: "Varenik's Calendar",
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true },
  });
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
