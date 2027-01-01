// The window: shows what the listener hears and changes its settings. Closing it leaves the listener in the tray.
'use strict';
const { app, BrowserWindow, ipcMain, shell, Tray, Menu, nativeImage, Notification, systemPreferences } = require('electron'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const DATA = process.env.JW_DATA || path.join(app.getPath('appData'), 'Jarvis Welcome'), RES = app.isPackaged ? process.resourcesPath : path.resolve(__dirname, '..'), HIDDEN = process.argv.includes('--hidden-test'), MAC = process.platform === 'darwin', RELEASE = 'https://github.com/shainykowfo/jarvis-welcome/releases/latest';
app.setPath('userData', path.join(DATA, 'runtime', 'window'));
let win = null, updater = null, started = 0, allowed = false;
const link = () => { try { return JSON.parse(fs.readFileSync(path.join(DATA, 'runtime', 'control.json'), 'utf8')); } catch { return null; } };
async function call(method, where, body) {
  const c = link(); if (!c) return null;
  try { const r = await fetch(`http://127.0.0.1:${c.port}/${where}`, { method, headers: { 'X-Token': c.token }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(where === 'state' ? 1500 : 12000) }); return await r.json(); } catch { return null; }
}
function listener() {
  if (MAC && !allowed || Date.now() - started < 8000) return; started = Date.now();
  const [exe, args] = app.isPackaged ? [path.join(RES, 'listener', MAC ? 'listener' : 'listener.exe'), []] : [path.join(RES, '.venv', ...(MAC ? ['bin', 'python'] : ['Scripts', 'pythonw.exe'])), [path.join(RES, 'listen.pyw')]];
  spawn(exe, args, { detached: true, stdio: 'ignore', windowsHide: true, cwd: RES }).on('error', () => {}).unref();
}
async function update() {
  if (MAC) { const r = await call('POST', 'cmd', { do: 'update' }); return r && 'version' in r ? { version: r.version } : { error: true }; }      // macOS replaces only apps with a paid Apple signature: show the download instead
  if (!app.isPackaged) return { dev: true };
  if (!updater) { updater = require('electron-updater').autoUpdater; updater.autoDownload = false; updater.autoInstallOnAppQuit = false; updater.on('download-progress', p => win && win.webContents.send('progress', Math.round(p.percent))); updater.on('error', () => {}); }
  try { const r = await updater.checkForUpdates(); return { version: r && r.isUpdateAvailable ? r.updateInfo.version : '' }; } catch { return { error: true }; }
}
async function install() {
  if (MAC) { shell.openExternal(RELEASE); return { page: true }; }
  try { await updater.downloadUpdate(); } catch { return { error: true }; }
  started = Infinity; await call('POST', 'cmd', { do: 'quit' }); setTimeout(() => updater.quitAndInstall(false, true), 1200); return { ok: true };          // the listener lets go of its files first
}
function open() {
  if (win) { if (win.isMinimized()) win.restore(); win.show(); if (MAC) app.focus({ steal: true }); return win.focus(); }
  if (MAC) app.dock.show();
  win = new BrowserWindow({ width: 1120, height: 720, minWidth: 900, minHeight: 620, show: false, backgroundColor: '#010305', title: 'Jarvis Welcome', icon: path.join(__dirname, 'assets', 'jarvis.ico'), autoHideMenuBar: true, titleBarStyle: 'hidden', ...(MAC ? { trafficLightPosition: { x: 16, y: 13 } } : { titleBarOverlay: { color: '#010305', symbolColor: '#c98a55', height: 40 } }), webPreferences: { preload: path.join(__dirname, 'window-preload.js'), sandbox: true, contextIsolation: true, offscreen: HIDDEN } });
  win.setMenu(null); win.loadFile(path.join(__dirname, 'window.html')); if (!HIDDEN) win.once('ready-to-show', () => win.show()); win.on('closed', () => { win = null; if (MAC) app.dock.hide(); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://github.com/shainykowfo/')) shell.openExternal(url); return { action: 'deny' }; }); win.webContents.on('will-navigate', e => e.preventDefault());
}
ipcMain.handle('state', async () => { const s = await call('GET', 'state'); if (!s) listener(); return s; });
ipcMain.handle('cmd', (e, m) => call('POST', 'cmd', m));
const words = l => JSON.parse(fs.readFileSync(path.join(RES, 'locales', (['de', 'ru'].includes(l) ? l : 'en') + '.json'), 'utf8'));
ipcMain.handle('texts', (e, l) => { const t = words(l).window; return MAC ? { ...t, autostart: t.autostart_mac, tray_note: t.tray_note_mac } : t; });
ipcMain.handle('update', update); ipcMain.handle('install', install);

/* On a Mac this app stays in the menu bar and keeps the listener: the microphone permission belongs to it. */
let tray = null, seen = '', told = '';
async function host() {
  app.dock.hide();
  if (process.argv.includes('--smoke') || systemPreferences.getMediaAccessStatus('microphone') === 'granted') { allowed = true; listener(); }
  else systemPreferences.askForMediaAccess('microphone').finally(() => { allowed = true; listener(); });       // the listener waits for the answer, or it would hear silence
  const icon = n => nativeImage.createFromPath(path.join(__dirname, 'assets', n + 'Template.png'));
  tray = new Tray(icon('tray')); setInterval(look, 2000);
}
async function look() {
  const s = await call('GET', 'peek'); if (!s) { if (started !== Infinity) listener(); return; }
  const now = [s.settings.lang, s.paused, s.update, s.model.ready].join(); if (now === seen) return; seen = now;
  const t = words(s.settings.lang).app, img = nativeImage.createFromPath(path.join(__dirname, 'assets', (s.paused ? 'pause' : 'tray') + 'Template.png')); img.setTemplateImage(true); tray.setImage(img); tray.setToolTip('Jarvis Welcome: ' + (s.paused ? t.tray_paused : t.tray_on));
  tray.setContextMenu(Menu.buildFromTemplate([{ label: t.tray_open, click: open }, { label: t.tray_play, click: () => call('POST', 'cmd', { do: 'play' }) },
    { label: s.update ? t.tray_update.replace('{v}', s.update) : t.tray_look, click: () => s.update ? shell.openExternal(RELEASE) : open() },
    { label: t.tray_listen, type: 'checkbox', checked: !s.paused, click: () => call('POST', 'cmd', { do: 'pause', value: !s.paused }) }, { type: 'separator' }, { label: t.tray_quit, click: () => app.quit() }]));
  if (s.update && s.update !== told) { told = s.update; new Notification({ title: 'Jarvis Welcome', body: t.update_ready.replace('{v}', s.update) }).show(); }
}
if (MAC) app.on('activate', open).on('will-quit', () => { started = Infinity; });       // the listener notices that the app is gone and leaves too

if (!app.requestSingleInstanceLock()) app.quit();
else { app.on('second-instance', open); app.on('window-all-closed', () => { if (!MAC || HIDDEN) app.quit(); }); app.whenReady().then(() => { if (MAC && !HIDDEN) host(); if (!process.argv.includes('--background')) open(); if (HIDDEN) require(path.join(RES, 'tests', 'window-shots.js'))(win, app); }); }
