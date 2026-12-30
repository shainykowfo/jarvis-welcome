// The window: shows what the listener hears and changes its settings. Closing it leaves the listener in the tray.
'use strict';
const { app, BrowserWindow, ipcMain, shell } = require('electron'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const DATA = process.env.JW_DATA || path.join(app.getPath('appData'), 'Jarvis Welcome'), RES = app.isPackaged ? process.resourcesPath : path.resolve(__dirname, '..'), HIDDEN = process.argv.includes('--hidden-test');
app.setPath('userData', path.join(DATA, 'runtime', 'window'));
let win = null, updater = null, started = 0;
const link = () => { try { return JSON.parse(fs.readFileSync(path.join(DATA, 'runtime', 'control.json'), 'utf8')); } catch { return null; } };
async function call(method, where, body) {
  const c = link(); if (!c) return null;
  try { const r = await fetch(`http://127.0.0.1:${c.port}/${where}`, { method, headers: { 'X-Token': c.token }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(where === 'state' ? 1500 : 12000) }); return await r.json(); } catch { return null; }
}
function listener() {
  if (Date.now() - started < 8000) return; started = Date.now();
  const [exe, args] = app.isPackaged ? [path.join(RES, 'listener', 'listener.exe'), []] : [path.join(RES, '.venv', 'Scripts', 'pythonw.exe'), [path.join(RES, 'listen.pyw')]];
  spawn(exe, args, { detached: true, stdio: 'ignore', windowsHide: true, cwd: RES }).on('error', () => {}).unref();
}
async function update() {
  if (!app.isPackaged) return { dev: true };
  if (!updater) { updater = require('electron-updater').autoUpdater; updater.autoDownload = false; updater.autoInstallOnAppQuit = false; updater.on('download-progress', p => win && win.webContents.send('progress', Math.round(p.percent))); updater.on('error', () => {}); }
  try { const r = await updater.checkForUpdates(); return { version: r && r.isUpdateAvailable ? r.updateInfo.version : '' }; } catch { return { error: true }; }
}
async function install() {
  try { await updater.downloadUpdate(); } catch { return { error: true }; }
  started = Infinity; await call('POST', 'cmd', { do: 'quit' }); setTimeout(() => updater.quitAndInstall(false, true), 1200); return { ok: true };          // the listener lets go of its files first
}
function open() {
  if (win) { if (win.isMinimized()) win.restore(); win.show(); return win.focus(); }
  win = new BrowserWindow({ width: 1120, height: 720, minWidth: 900, minHeight: 620, show: false, backgroundColor: '#010305', title: 'Jarvis Welcome', icon: path.join(__dirname, 'assets', 'jarvis.ico'), autoHideMenuBar: true, titleBarStyle: 'hidden', titleBarOverlay: { color: '#010305', symbolColor: '#c98a55', height: 40 }, webPreferences: { preload: path.join(__dirname, 'window-preload.js'), sandbox: true, contextIsolation: true, offscreen: HIDDEN } });
  win.setMenu(null); win.loadFile(path.join(__dirname, 'window.html')); if (!HIDDEN) win.once('ready-to-show', () => win.show()); win.on('closed', () => { win = null; });
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://github.com/shainykowfo/')) shell.openExternal(url); return { action: 'deny' }; }); win.webContents.on('will-navigate', e => e.preventDefault());
}
ipcMain.handle('state', async () => { const s = await call('GET', 'state'); if (!s) listener(); return s; });
ipcMain.handle('cmd', (e, m) => call('POST', 'cmd', m));
ipcMain.handle('texts', (e, l) => JSON.parse(fs.readFileSync(path.join(RES, 'locales', (['de', 'ru'].includes(l) ? l : 'en') + '.json'), 'utf8')).window);
ipcMain.handle('update', update); ipcMain.handle('install', install);
if (!app.requestSingleInstanceLock()) app.quit();
else { app.on('second-instance', open); app.on('window-all-closed', () => app.quit()); app.whenReady().then(() => { open(); if (HIDDEN) require(path.join(RES, 'tests', 'window-shots.js'))(win, app); }); }
