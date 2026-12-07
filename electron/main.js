/**
 * Electron main process.
 * Два режима:
 *   обычный   — полноценное окно приложения
 *   --widget  — виджет: без рамки, поверх всех окон, маленький, draggable,
 *               кликается сквозь неактивные области (для будущего режима виджета на рабочем столе)
 */
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, shell } = require('electron');
const path = require('path');

const WIDGET_MODE = process.argv.includes('--widget');
let win = null;
let tray = null;

function createWindow() {
  const opts = {
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
    },
    show: false,
  };

  if (WIDGET_MODE) {
    const { width, height } = screen.getPrimaryDisplay().workAreaSize;
    Object.assign(opts, {
      width: 340,
      height: 420,
      x: width - 360,
      y: 40,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      hasShadow: true,
    });
  } else {
    Object.assign(opts, {
      width: 1280,
      height: 860,
      minWidth: 900,
      minHeight: 640,
      backgroundColor: '#0b0d10',
      title: "Varenik's Calendar",
    });
  }

  win = new BrowserWindow(opts);
  win.loadFile(path.join(__dirname, '..', 'index.html'), { query: { mode: WIDGET_MODE ? 'widget' : 'app' } });
  win.once('ready-to-show', () => win.show());

  if (WIDGET_MODE) {
    win.setAlwaysOnTop(true, 'screen-saver');
    // при потере фокуса виджет не закрываем — он живёт на десктопе
  }
}

/* IPC: управление из рендера (будущие "обвесы" смогут дёргать окно) */
ipcMain.handle('window:minimize', () => win && win.minimize());
ipcMain.handle('window:close', () => win && win.hide());
ipcMain.handle('shell:open', (_e, url) => {
  if (/^https?:\/\//i.test(url)) shell.openExternal(url);
});
ipcMain.handle('window:toggle-widget', () => {
  app.relaunch({ args: process.argv.slice(1).includes('--widget')
    ? process.argv.filter(a => a !== '--widget')
    : [...process.argv.slice(1), '--widget'] });
  app.quit();
});

function createTray() {
  try {
    tray = new Tray(path.join(__dirname, 'tray.png'));
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Открыть', click: () => { win ? win.show() : createWindow(); } },
      { label: 'Режим виджета', click: () => app.relaunch({ args: ['--widget'] }) || app.quit() },
      { type: 'separator' },
      { label: 'Выход', click: () => app.quit() },
    ]));
    tray.on('click', () => win && (win.isVisible() ? win.hide() : win.show()));
  } catch (e) {
    // иконка трея опциональна
  }
}

app.whenReady().then(() => {
  createWindow();
  if (!WIDGET_MODE) createTray();
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
