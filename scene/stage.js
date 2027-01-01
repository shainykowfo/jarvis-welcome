// The scene: transparent windows over every monitor. It takes its data from the session folder written by jarvis/main.py.
// Usually it is started ahead of time (--standby --parent=<pid>): windows hidden, graphics warmed up, and shown when go.json appears.
// Off-screen test: --shots=<folder> [--sec=2,4,9] draws in memory, without sound, and saves pictures.
'use strict';
const { app, BrowserWindow, screen, ipcMain, globalShortcut } = require('electron');
const fs = require('fs'), http = require('http'), path = require('path');
const arg = n => { const a = process.argv.find(x => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : null; };
const DIR = arg('session'), SHOTS = arg('shots'), RES = app.isPackaged ? process.resourcesPath : path.resolve(__dirname, '..');
app.setPath('userData', path.join(DIR, '..', 'scene' + (SHOTS ? '-shots' : '')));
app.commandLine.appendSwitch('force_high_performance_gpu'); if (arg('mute')) app.commandLine.appendSwitch('mute-audio');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
const read = f => { try { return JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')); } catch (e) { return null; } };
const phase = p => { try { fs.writeFileSync(path.join(DIR, 'scene.json'), JSON.stringify({ phase: p, at: Date.now() })); } catch (e) { /* the folder is gone */ } };
// macOS keeps windows below the menu bar and on one desktop unless told otherwise
const MAC = process.platform === 'darwin', over = w => { w.setAlwaysOnTop(true, 'screen-saver'); if (MAC) w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true }); };
const wins = []; let fadeT = 0, ending = false, gone = false; const ready = new Set(), STANDBY = process.argv.includes('--standby');
const all = (ch, d) => wins.forEach(w => { if (!w.isDestroyed()) w.webContents.send(ch, d); });
const quit = () => { app.quit(); setTimeout(() => app.exit(0), 1500); };

ipcMain.handle('bytes', (e, f) => {                      // sounds and the map: only from our own folders
  const p = path.resolve(__dirname, 'assets', f), ok = [__dirname, path.join(RES, 'voice')].some(d => p.toLowerCase().startsWith(d.toLowerCase() + path.sep));
  if (!ok || !/\.(mp3|ogg|wav|bin|json)$/i.test(p)) return null;
  try { return fs.readFileSync(p); } catch (x) { return null; }
});
ipcMain.on('say', (e, m) => {
  if (m.ready) { ready.add(m.ready); if (ready.size === wins.length) { if (!gone) phase('ready'); if (!STANDBY || fs.existsSync(path.join(DIR, 'go.json'))) go(); } }
  else if (m.stats) { console.log('frames', JSON.stringify(m.stats)); try { fs.writeFileSync(path.join(DIR, 'stats.json'), JSON.stringify(m.stats)); } catch (x) { /* no folder */ } }
  else if (m.mus) { if (tube.w && !tube.w.isDestroyed()) tube.w.webContents.executeJavaScript(`mus(${+m.mus[0]},${+m.mus[1]},${m.play ? 1 : 0})`).catch(() => {}); }
  else all('say', m);                                    // main screen → the others
});
ipcMain.on('phase', (e, p) => {
  if (p === 'lost') { if (!gone) quit(); return; }        // the graphics card restarted while we waited: the listener starts a new scene
  phase(p);
  if (p === 'fading') fadeT = Date.now(); if (p === 'fading') wins.forEach(w => { if (!SHOTS && !w.isDestroyed()) w.setIgnoreMouseEvents(true); });
  if (p === 'fading' && tube.w && !tube.w.isDestroyed()) tube.w.hide();                   // the player disappears with the scene while the song still fades
  if (p === 'gone') wins.forEach(w => { if (!SHOTS && !w.isDestroyed()) w.hide(); });
  if (p === 'done') quit();
});
let list = [];
function go() {                                           // the phrase was said
  if (gone || ready.size < wins.length) return; const s = read('session.json'); if (!s) return quit(); gone = true;
  if (!SHOTS) { wins.forEach((w, i) => { w.showInactive(); w.setBounds(list[i].bounds); over(w); }); globalShortcut.register('Escape', () => all('skip')); setTimeout(quit, 120000); }   // a safety net: no scene lives longer than two minutes
  all('go', s); phase('shown'); if (s.yt) { if (!tube.w || tube.w.isDestroyed() || tube.bad) tube(s.yt); else tube.wake(); }
  setInterval(() => {
    if (!ending && read('stop.json')) { ending = true; all('skip'); }
  }, 100);
  if (SHOTS) shots();
}
/* The song plays in the official YouTube player, a small window at the bottom left. The page comes from localhost: YouTube refuses many songs from 127.0.0.1 or a file. */
function tube(y) {
  tube.bad = false; if (tube.w && !tube.w.isDestroyed()) tube.w.destroy();
  const id = String(y.id).replace(/[^\w-]/g, ''), top = Math.max(0, Math.min(100, +y.volume || 34)), page = `<!doctype html><meta charset="utf-8"><meta name="referrer" content="origin"><style>html,body{margin:0;height:100%;background:#000;overflow:hidden}iframe,#p{width:100%;height:100%;border:0;display:block}</style><div id="p"></div><script>
    let pl, primed = 0, up = 0, want = 0, vol = 0, tm; const set = v => { vol = v; pl.setVolume(Math.round(Math.min(100, v))); };
    function onYouTubeIframeAPIReady() { pl = new YT.Player('p', { videoId: '${id}', playerVars: { controls: 0, playsinline: 1, rel: 0 }, events: { onReady: () => { up = 1; pl.mute(); set(0); pl.playVideo(); }, onStateChange: e => { if (e.data !== 1) return; if (want) return console.log('yt-playing'); if (!primed) { primed = 1; pl.pauseVideo(); pl.seekTo(0, true); console.log('yt-primed'); } }, onError: e => console.log('yt-error ' + e.data) } }); }
    function mus(v, s, go) { if (go) want = 1; clearInterval(tm); const b = v * ${top}; mus.to = b; if (!up) { setTimeout(() => mus(v, s, go), 100); return; } if (go) { primed = 1; pl.unMute(); pl.playVideo(); let n = 0; const w = setInterval(() => { if (pl.getPlayerState() === 1 || ++n > 12) return clearInterval(w); if (n === 6) { pl.mute(); setTimeout(() => pl.unMute(), 700); } pl.playVideo(); console.log('yt-again ' + pl.getPlayerState()); }, 500); } const a = vol, t = Date.now(); tm = setInterval(() => { const k = Math.min(1, (Date.now() - t) / (s * 1000 + 1)); set(a + (b - a) * k); if (k >= 1) { clearInterval(tm); setTimeout(() => console.log('yt-volume ' + pl.getVolume()), 250); if (!b && !go && want) pl.pauseVideo(); } }, 50); }
    </script><script src="https://www.youtube.com/iframe_api"></script>`;
  const srv = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); r.end(page); }).listen(0, 'localhost', () => {
    const d = list[list.length - 1].bounds, W = Math.round(d.height * .37), H = Math.round(W * 9 / 16), solo = list.length < 2;
    const w = tube.w = new BrowserWindow({ x: d.x + Math.round(d.width * (solo ? .034 : .05)), y: d.y + Math.round(d.height * (solo ? .895 : .835)) - H, width: W, height: H, show: false, frame: false, resizable: false, skipTaskbar: true, focusable: false, hasShadow: false, backgroundColor: '#000000', title: 'Jarvis music', webPreferences: { backgroundThrottling: false } });
    if (SHOTS || arg('mute')) w.webContents.setAudioMuted(true); w.setMenu(null); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    w.webContents.on('console-message', ev => { if (SHOTS && /^yt-/.test(ev.message)) console.log(ev.message, Date.now() - tube.t0, 'ms'); if (/^yt-/.test(ev.message)) try { fs.appendFileSync(path.join(DIR, 'song.log'), `${new Date().toLocaleTimeString('en-GB')} ${ev.message}\n`); } catch (x) { /* no folder */ } if (/^yt-error/.test(ev.message)) tube.bad = true; if (ev.message === 'yt-playing') { all('yt', 1); tube.show(); } });
    // the window is visible to Windows (transparent) before the music: a hidden page may not start playing after a dark screen
    tube.wake = () => { if (!SHOTS && !w.isDestroyed()) { w.setOpacity(0); w.showInactive(); over(w); } };
    tube.show = () => { if (SHOTS || !gone || fadeT || w.isDestroyed() || tube.lit) return; tube.lit = true; let o = 0; const t = setInterval(() => { o += .08; if (w.isDestroyed() || o > 1.05) return clearInterval(t); w.setOpacity(Math.min(1, o)); }, 40); };
    if (gone) tube.wake();
    tube.t0 = Date.now(); w.loadURL(`http://localhost:${srv.address().port}/`);
  });
}
async function shots() {
  const t0 = Date.now();
  for (const s of (arg('sec') || '1,2.4,4,7,12').split(',')) {                    // "e0.3" is 0.3 s after the finale has begun
    while (s[0] === 'e' && !fadeT) await new Promise(r => setTimeout(r, 5));
    await new Promise(r => setTimeout(r, Math.max(0, (s[0] === 'e' ? fadeT + s.slice(1) * 1000 : t0 + s * 1000) - Date.now())));
    await Promise.all(wins.map(async (w, i) => { if (!w.isDestroyed()) try { fs.writeFileSync(path.join(SHOTS, `s${String(s).padStart(4, '0')}_${i}.png`), (await w.webContents.capturePage()).toPNG()); } catch (e) { console.log('shot', s, i, e.message); } }));
  }
  if (!arg('full')) quit();
}
app.on('window-all-closed', quit);
if (SHOTS) setTimeout(() => { console.log('too slow, ready:', [...ready]); app.exit(1); }, (Math.max(...(arg('sec') || '12').split(',').map(x => x[0] === 'e' ? 45 : +x)) + 22) * 1000);
app.whenReady().then(() => {
  if (MAC) app.dock.hide();
  list = screen.getAllDisplays();
  if (SHOTS) list = [{ bounds: { x: 0, y: 0, width: 2560, height: 1080 } }, { bounds: { x: 0, y: 0, width: 1536, height: 864 } }].slice(0, arg('solo') ? 1 : 2);
  list = list.slice().sort((a, b) => b.bounds.width * b.bounds.height - a.bounds.width * a.bounds.height);
  if (SHOTS && arg('solo')) list = [{ bounds: { x: 0, y: 0, width: 1536, height: 864 } }];
  list.forEach((d, i) => {
    const w = new BrowserWindow({ ...d.bounds, show: false, frame: false, transparent: true, resizable: false, movable: false, skipTaskbar: true, focusable: !!SHOTS, hasShadow: false, enableLargerThanScreen: true, roundedCorners: false, backgroundColor: '#00000000', title: 'Jarvis Welcome',
      webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false, offscreen: !!SHOTS } });
    w.setMenu(null); over(w); w.setBounds(d.bounds); wins.push(w);
    if (SHOTS) w.webContents.setAudioMuted(true);
    w.webContents.on('console-message', ev => { if (ev.level === 'error' || SHOTS) console.log('[' + i + ']', ev.message); });
    w.webContents.on('render-process-gone', (e, d) => { console.log('page crashed', i, d.reason); quit(); });
    w.webContents.on('did-finish-load', () => SHOTS && console.log('page loaded', i)); w.webContents.on('did-fail-load', (e, c, m) => console.log('did not load', c, m)); w.webContents.on('preload-error', (e, f, x) => console.log('preload', x.message));
    w.loadFile(path.join(__dirname, 'index.html'), { query: { role: i ? 'side' : list.length > 1 ? 'main' : 'solo', ...(SHOTS && arg('slow') ? { slow: arg('slow') } : {}) } });
  });
  if (STANDBY) {
    const y = arg('yt') && JSON.parse(arg('yt')); if (y) { tube(y); setInterval(() => { if (!gone) { tube.bad = false; if (tube.w && !tube.w.isDestroyed()) tube.w.webContents.reload(); } }, 2 * 3600e3); }      // the video link lives a few hours
    try { fs.watch(DIR, (e, f) => { if (f === 'go.json') go(); }); } catch (e) { /* the poll below is the fallback */ }
    setInterval(() => { if (!gone && fs.existsSync(path.join(DIR, 'go.json'))) go(); }, 400);
    for (const ev of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(ev, () => { if (!gone) return quit(); if (ending) return; screen.getAllDisplays().sort((a, b) => b.bounds.width * b.bounds.height - a.bounds.width * a.bounds.height).forEach((d, i) => wins[i] && !wins[i].isDestroyed() && wins[i].setBounds(d.bounds)); });   // the set of screens changed: get ready again
    const pid = +arg('parent'); if (pid) setInterval(() => { if (!gone) try { process.kill(pid, 0); } catch (e) { quit(); } }, 4000);     // the listener is gone: nothing to wait for
  }
});
app.on('will-quit', () => { globalShortcut.unregisterAll(); phase('done'); });
