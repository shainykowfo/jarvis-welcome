'use strict';
if (/^Mac/.test(navigator.platform)) document.documentElement.classList.add('mac');
const $ = q => document.querySelector(q), all = q => [...document.querySelectorAll(q)];
let L = {}, S = null, lang = '', misses = 0, upd = { step: 'look' };
const T = (k, v = {}) => (L[k] ?? k).replace(/\{(\w+)\}/g, (m, n) => v[n] ?? m);
const put = (q, t) => { const e = $(q); if (e.textContent !== t) e.textContent = t; };
async function speak(l) { if (l === lang) return; lang = l; L = await J.texts(l); document.documentElement.lang = l; all('[data-t]').forEach(e => { e.textContent = T(e.dataset.t); }); draw(); }

function draw() {
  const on = !!S, c = S && S.settings, m = S && S.model, has = m && m.ready;
  put('#status', !on ? T(misses > 40 ? 'offline' : 'loading') : S.busy ? T('playing') : S.blocked && S.heard < 8 ? T('call', { name: S.blocked }) : S.paused ? T('paused') : !has ? '' : S.mic ? S.heard && S.heard < 4 ? T('heard') : T('listening') : T('nomic'));
  $('#restart').hidden = on || misses <= 40; $('#play').hidden = !on; $('#play').disabled = !on || S.busy;
  $('#steps').hidden = !has; $('#model').hidden = !on || has;
  if (!on) return;
  $('#s1').classList.toggle('hot', !!S.claps && S.claps < 9); $('#s2').classList.toggle('hot', !!S.heard && S.heard < 4);
  put('#phrase', (c.listen === 'both' ? ['en', 'de', 'ru'].filter(l => l === lang) : [c.listen]).map(l => T('phrase_' + l)).join('\n'));
  if (!has) { $('#fill').style.width = m.progress * 100 + '%'; put('#mstep', m.error || (m.step ? `${T(m.step)} ${Math.round(m.progress * 100)} %` : '')); $('#get').hidden = !!m.step; put('#get', T(m.error ? 'retry' : 'model_get')); }
  all('.seg').forEach(s => s.querySelectorAll('button').forEach(b => { const v = c[s.dataset.key] === b.dataset.v; b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); }));
  all('.sw').forEach(b => { b.setAttribute('aria-checked', b.dataset.key === 'autostart' ? S.autostart : c[b.dataset.key]); b.setAttribute('aria-label', b.parentElement.querySelector('b').textContent); });
  if (document.activeElement !== $('#city')) $('#city').value = c.city.name;
  if (document.activeElement !== $('#song')) $('#song').value = c.youtube ? 'https://youtu.be/' + c.youtube.id : '';
  $('#songrow').classList.toggle('off', !c.music); put('#ver', T('version', { v: S.version }));
  if (upd.step === 'look' && S.update) upd = { step: 'update', v: S.update };
  if (['update_error', 'latest'].includes(upd.step) && upd.at && Date.now() - upd.at > 6000) upd = { step: 'look' }; put('#upd', T(upd.step, upd)); $('#upd').classList.toggle('new', upd.step === 'update'); $('#upd').disabled = ['looking', 'updating', 'installing', 'latest', 'dev'].includes(upd.step);
}
async function poll() {
  const s = await J.state(); if (s) { S = s; misses = 0; if (s.settings.lang !== lang) await speak(s.settings.lang); } else { misses++; if (misses > 4) S = null; }
  draw(); setTimeout(poll, s ? 100 : 250);
}
const send = async m => { const r = await J.cmd(m); const s = await J.state(); if (s) { S = s; await speak(s.settings.lang); draw(); } return r; };

all('.seg').forEach(s => s.addEventListener('click', e => e.target.dataset.v && send({ do: 'set', key: s.dataset.key, value: e.target.dataset.v })));
all('.sw').forEach(b => b.addEventListener('click', () => send({ do: 'set', key: b.dataset.key, value: b.getAttribute('aria-checked') !== 'true' })));
$('#play').onclick = () => send({ do: 'play' }); $('#get').onclick = () => send({ do: 'model' }); $('#restart').onclick = () => { misses = 5; J.state(); draw(); };

let typing = 0;
$('#city').addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(async () => {
  const q = $('#city').value.trim(), box = $('#found'); if (q.length < 2) { box.hidden = true; return; }
  const r = await J.cmd({ do: 'cities', q }); if ($('#city').value.trim() !== q) return; box.replaceChildren(); box.hidden = false;
  if (!r || !r.list || !r.list.length) { const p = document.createElement('p'); p.textContent = T(r && r.list ? 'city_none' : 'city_error'); return box.append(p); }
  for (const c of r.list) { const li = document.createElement('li'), b = document.createElement('button'), em = document.createElement('em'); b.textContent = c.name; em.textContent = c.where; b.append(em); b.onclick = () => { box.hidden = true; $('#city').value = c.name; send({ do: 'set', key: 'city', value: c }); }; li.append(b); box.append(li); }
}, 300); });
document.addEventListener('mousedown', e => { if (!e.target.closest('.pick')) $('#found').hidden = true; });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { $('#found').hidden = true; document.activeElement.blur(); } });
$('#song').addEventListener('change', async () => { const v = $('#song').value.trim(), r = await send({ do: 'set', key: 'youtube', value: v || null }); $('#songnote').textContent = T(!v ? 'song_hint' : r && r.ok ? 'song_ok' : 'song_bad'); });
$('#upd').onclick = async () => {
  if (upd.step === 'update') { const v = upd.v; upd = { step: 'updating', p: 0 }; J.progress(p => { if (upd.step === 'updating') upd.p = p; }); await J.update(); const r = await J.install(); upd = r.page ? { step: 'update', v } : r.ok ? { step: 'installing' } : { step: 'update_error', v }; return; }
  upd = { step: 'looking' }; const r = await J.update(); upd = r.dev ? { step: 'dev' } : r.error ? { step: 'update_error', at: Date.now() } : r.version ? { step: 'update', v: r.version } : { step: 'latest', at: Date.now() };
};

// a new version shows up by itself when the window opens
let asked = 0;                                                    // a window can stay open for days: look again when it comes back to the front, and every half hour
const ask = () => { if (Date.now() - asked < 120000 || upd.step !== 'look') return; asked = Date.now(); J.update().then(r => { if (upd.step === 'look' && r && r.version) upd = { step: 'update', v: r.version }; }); };
ask(); setInterval(ask, 1800000); addEventListener('focus', ask);

// the reactor breathes with the microphone: ten coils light up with the level
const cv = $('#reactor'), g = cv.getContext('2d'); let lv = 0, heat = 0, spin = 0, last = 0; const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
function reactor(t) {
  requestAnimationFrame(reactor); if (t - last < 30) return; const dt = Math.min(.1, (t - last) / 1000); last = t;
  const w = cv.clientWidth * devicePixelRatio; if (cv.width !== Math.round(w)) cv.width = cv.height = Math.round(w);
  const on = S && S.mic && !S.paused, to = on ? Math.min(1, Math.sqrt(S.level) * 1.5) : 0, hot = S && (S.claps && S.claps < 9 || S.busy) ? 1 : 0; lv += (to - lv) * (to > lv ? .6 : .16); heat += (hot - heat) * .12; if (!calm) spin += dt * (.12 + heat * .9);
  const c = w / 2, R = c * .92, col = heat > .5 ? '255,179,90' : '159,220,255', a = on ? 1 : .3; g.clearRect(0, 0, w, w); g.lineCap = 'butt';
  const ring = (r, wd, al, from = 0, to = 7) => { g.beginPath(); g.arc(c, c, r, from, to); g.lineWidth = wd; g.strokeStyle = `rgba(${col},${al * a})`; g.stroke(); };
  ring(R, w * .003, .35); ring(R * .56, w * .004, .5);
  for (let i = 0; i < 10; i++) { const s = i / 10 * 6.2832 + spin, k = Math.max(0, Math.min(1, lv * 10 - i * .6)); ring(R * .79, R * .2, .14 + .7 * Math.max(k, heat * .7), s + .07, s + .56); ring(R * .79, R * .035, .5, s + .07, s + .56); }
  for (let i = 0; i < 60; i++) { const s = i / 60 * 6.2832 - spin * .5; ring(R * .955, R * .02, i % 5 ? .22 : .6, s, s + .012); }
  const gl = g.createRadialGradient(c, c, 0, c, c, R * .52); gl.addColorStop(0, `rgba(255,255,255,${(.55 + .45 * Math.max(lv, heat)) * a})`); gl.addColorStop(.22 + .2 * lv, `rgba(${col},${(.4 + .4 * lv) * a})`); gl.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gl; g.beginPath(); g.arc(c, c, R * .52, 0, 7); g.fill();
}
speak('en').then(() => { poll(); requestAnimationFrame(reactor); });
