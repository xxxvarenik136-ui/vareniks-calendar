const { contextBridge, ipcRenderer } = require('electron');

/**
 * Мост для рендера (календарь + виджет).
 * Плагины получают window.desktop.*
 */
contextBridge.exposeInMainWorld('desktop', {
  isWidget: false,
  minimize: () => ipcRenderer.invoke('window:minimize'),
  hide: () => ipcRenderer.invoke('window:close'),
  openExternal: (url) => ipcRenderer.invoke('shell:open', url),
  gotoDate: (dateStr) => ipcRenderer.invoke('app:goto', dateStr),
  onGoto: (cb) => ipcRenderer.on('calendar:goto', (_e, d) => cb(d)),
});

contextBridge.exposeInMainWorld('widgetApi', {
  pos: () => ipcRenderer.invoke('widget:pos'),
  dragTo: (x, y) => ipcRenderer.invoke('widget:move', x, y),
  toggle: () => ipcRenderer.invoke('widget:toggle'),
});
