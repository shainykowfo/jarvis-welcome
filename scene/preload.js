const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('J', {
  bytes: f => ipcRenderer.invoke('bytes', f),
  say: m => ipcRenderer.send('say', m), phase: p => ipcRenderer.send('phase', p),
  on: (ch, fn) => { if (['go', 'yt', 'skip', 'say'].includes(ch)) ipcRenderer.on(ch, (e, d) => fn(d)); },
});
