const { contextBridge, ipcRenderer } = require('electron');

/**
 * Мост для рендера. Плагины получают window.desktop.*
 */
contextBridge.exposeInMainWorld('desktop', {
  minimize: () => ipcRenderer.invoke('window:minimize'),
  hide: () => ipcRenderer.invoke('window:close'),
  openExternal: (url) => ipcRenderer.invoke('shell:open', url),
  saveFile: (options) => ipcRenderer.invoke('file:save', options),
  openFile: () => ipcRenderer.invoke('file:open'),
  backupEvents: (content) => ipcRenderer.invoke('data:backup', { content }),
});
