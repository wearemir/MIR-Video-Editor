const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('mir', {
  pickMedia: () => ipcRenderer.invoke('pick-media'),
  saveExportPath: () => ipcRenderer.invoke('save-export-path'),
  exportMp4: payload => ipcRenderer.invoke('export-mp4', payload),
  onExportProgress: callback => ipcRenderer.on('export-progress', (_e, value) => callback(value))
});