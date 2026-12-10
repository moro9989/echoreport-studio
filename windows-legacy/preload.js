const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getStorageConfig: () => ipcRenderer.invoke('get-storage-config'),
  chooseReportsFolder: () => ipcRenderer.invoke('choose-reports-folder'),
  resetReportsFolder: () => ipcRenderer.invoke('reset-reports-folder'),
  openReportsFolder: () => ipcRenderer.invoke('open-reports-folder'),
  saveReportFile: (payload) => ipcRenderer.invoke('save-report-file', payload),
  generatePdfToFolder: (payload) => ipcRenderer.invoke('generate-pdf-to-folder', payload),
  syncAppData: (payload) => ipcRenderer.invoke('sync-app-data', payload),
  loadAppData: () => ipcRenderer.invoke('load-app-data')
});
