const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('J', { state: () => ipcRenderer.invoke('state'), cmd: m => ipcRenderer.invoke('cmd', m), texts: l => ipcRenderer.invoke('texts', l), update: () => ipcRenderer.invoke('update'), install: () => ipcRenderer.invoke('install'), progress: f => ipcRenderer.on('progress', (e, p) => f(p)) });
