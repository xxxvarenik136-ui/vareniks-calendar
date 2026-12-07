const { contextBridge, ipcRenderer } = require('electron');

/**
 * Мост для плагинов: window.desktop.* доступен из рендера.
 * Плагины смогут сворачивать/скрывать окно, переключать режим виджета и т.д.
 */
contextBridge.exposeInMainWorld('desktop', {
  isWidget: new URLSearchParams(location.search).get('mode') === 'widget',
  minimize: () => ipcRenderer.invoke('window:minimize'),
  hide: () => ipcRenderer.invoke('window:close'),
  toggleWidget: () => ipcRenderer.invoke('window:toggle-widget'),
  openExternal: (url) => ipcRenderer.invoke('shell:open', url),
});
