import { fx } from './fx.mjs';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { orb, R } from './orb.mjs';
import { rig, LOCK } from './rig.mjs';
import { title } from './title.mjs';
import { hall } from './hall.mjs';

const role = new URLSearchParams(location.search).get('role') || 'solo'; document.body.className = role;
const $ = s => document.querySelector(s), lerp = (a, b, k) => a + (b - a) * k, sat = x => Math.min(1, Math.max(0, x));
const step = (a, b, x) => { x = sat((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const IGN = 3.4, WORDS = IGN + .22, SWIRL = IGN + 3.05, BORN = IGN + 3.15;      // ignition, words made of sparks, swirl, birth of the sphere; tools/make_sound.py uses the same seconds
let T0 = 0; const now = () => T0 ? (performance.now() - T0) / 1000 : 0;
let beat = 0, S = null, song = 0, skipped = false, endAt = 0, W3 = null;

/* ── the 3D part (main screen) ─────────────────────────────────────────────────────────── */
async function world() {
  const raw = await J.bytes('land.bin'), land = new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)), rnd = mulberry(11);
  const TAU = Math.PI * 2, CORE = new THREE.Vector3(0, 5.15, 0), scene = new THREE.Scene(), body = new THREE.Group(), O = orb(land, rnd); body.position.copy(CORE); scene.add(body); body.add(O.group); const F = fx(R, rnd, innerWidth, innerHeight); scene.add(F.g); const M = rig(R, CORE, IGN, rnd), TT = title(R, CORE.clone().add(new THREE.Vector3(0, .25, 3.2)), rnd), HL = hall(rnd); scene.add(M.g, TT.g, HL.g);
  const ICE = [.35, .72, 1], AMB = [1, .42, .07], mixc = k => ICE.map((v, i) => lerp(v, AMB[i], k));

  /* reactor: ten coils and measuring rings; after ignition the rings spread around the sphere */
  const ring = new THREE.Group(); body.add(ring); const add = (geo, c = 0x9fdcff) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false })); m.renderOrder = 1; ring.add(m); return m; };
  const coils = [...Array(10)].map((_, k) => add(new THREE.RingGeometry(.52, .72, 12, 1, k / 10 * TAU + .07, TAU / 10 - .14)));
  const arcs = [[.80, .812, 0, 1], [.98, 1.0, .4, .62], [.98, 1.0, 4.6, .16], [1.2, 1.206, 0, 1], [1.46, 1.49, 2.2, .3], [1.46, 1.49, 5.2, .12], [1.9, 1.906, 0, 1], [2.35, 2.375, .9, .22], [2.35, 2.375, 3.9, .34]].map(([a, b, s, l], i) => { const m = add(new THREE.RingGeometry(a, b, 128, 1, s, TAU * l)); m.userData = { sp: (i % 2 ? -1 : 1) * (.12 + .07 * (i % 4)), on: .3 + i * .27 }; return m; });
  const tick = new THREE.InstancedMesh(new THREE.PlaneGeometry(.006, .07), new THREE.MeshBasicMaterial({ color: 0x9fdcff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthTest: false }), 120); { const m = new THREE.Object3D(); for (let k = 0; k < 120; k++) { const a = k / 120 * TAU, r = k % 10 ? 1.31 : 1.345; m.position.set(Math.cos(a) * r, Math.sin(a) * r, 0); m.rotation.z = a - Math.PI / 2; m.scale.y = k % 10 ? .6 : 1.5; m.updateMatrix(); tick.setMatrixAt(k, m.matrix); } } tick.renderOrder = 1; ring.add(tick);
  const glowM = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { a: { value: 0 }, w: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float a,w;varying vec2 v;void main(){float r=length(v);float c=exp(-r*r*70.)*1.4+exp(-r*6.5)*.34;c*=smoothstep(1.,.55,r);gl_FragColor=vec4(mix(vec3(.58,.86,1.),vec3(1.,.50,.13),w)*c*a,1.);}' });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), glowM); glow.renderOrder = 5; body.add(glow);

  /* projector floor */
  const U = { t: { value: 0 }, w: { value: 0 } };
  const flo = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { a: { value: 0 }, v: { value: 0 }, ...U }, vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float a,t,w,v;varying vec2 p;float ln(float d,float w){float f=fwidth(d);return 1.-smoothstep(w,w+f*1.4,abs(d));}
    void main(){float r=length(p),an=atan(p.y,p.x);float c=ln(r-3.2,.012)+.6*ln(r-3.55,.006)*step(.2,fract(an*3.2+t*.04))+.5*ln(r-5.2,.008)*step(.55,fract(an*1.6-t*.03))+.35*ln(r-7.6,.006);
    float tk=step(.86,fract(an*22.918))*step(3.24,r)*step(r,3.44);c+=tk*.55;vec2 g=abs(fract(p/1.5-.5)-.5)/fwidth(p/1.5);c+=(1.-min(min(g.x,g.y),1.))*.085*exp(-r*.13);
    c+=.5*exp(-pow((r-mod(t*3.2,16.))*2.2,2.))*exp(-r*.2)*.5;float refl=exp(-r*r*.10)*(.10+.22*v);gl_FragColor=vec4((vec3(.40,.74,.95)*c*smoothstep(26.,8.,r)+vec3(1.,.38,.06)*refl*w)*a,1.);}` })); flo.rotation.x = -Math.PI / 2; flo.renderOrder = -1; scene.add(flo);
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 3.2, 9, 96, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { a: { value: 0 } }, vertexShader: 'varying float h;varying vec3 n,w;void main(){h=uv.y;n=normalize(normalMatrix*normal);w=(modelViewMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*vec4(w,1.);}', fragmentShader: 'uniform float a;varying float h;varying vec3 n,w;void main(){float e=abs(dot(normalize(n),normalize(w)));gl_FragColor=vec4(vec3(.25,.55,.75)*a*pow(clamp(1.-h,0.,1.),2.4)*smoothstep(0.,.75,e)*.055,1.);}' })); cone.position.y = 4.5; cone.renderOrder = -1; scene.add(cone);
  const ND = 420, dp = new Float32Array(ND * 3); for (let i = 0; i < ND; i++) dp.set([(rnd() - .5) * 30, rnd() * 13 - 1, (rnd() - .5) * 16], i * 3);
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); const dust = new THREE.Points(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { a: { value: 0 }, ...U }, vertexShader: 'uniform float t;varying float k;void main(){vec3 p=position;p.y=mod(p.y+1.+t*(.12+.2*fract(p.x*7.)),13.)-1.;p.x+=sin(t*.3+p.z)*.2;k=.35+.65*fract(p.z*9.);vec4 w=modelViewMatrix*vec4(p,1.);gl_PointSize=clamp(46.*k/-w.z,1.,7.);gl_Position=projectionMatrix*w;}', fragmentShader: 'uniform float a,w;varying float k;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(mix(vec3(.5,.8,1.),vec3(1.,.55,.2),w*step(.6,k))*(1.-smoothstep(.1,1.,r))*a*k*.34,1.);}' })); scene.add(dust);

  const rd = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: false, powerPreference: 'high-performance' }); rd.setPixelRatio(Math.min(devicePixelRatio, 1.25)); rd.setSize(innerWidth, innerHeight, false); rd.setClearColor(0x010305, 1);
  $('#gl').addEventListener('webglcontextlost', () => J.phase('lost'));
  const cam = new THREE.PerspectiveCamera(33, innerWidth / innerHeight, .1, 120), pr = rd.getPixelRatio(), rt = new THREE.WebGLRenderTarget(innerWidth * pr, innerHeight * pr, { type: THREE.HalfFloatType, samples: 4 }); O.U.uPx.value = innerHeight * pr / 1080 * 1.5;
  const comp = new EffectComposer(rd, rt); comp.addPass(new RenderPass(scene, cam)); const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), .4, .5, .55); comp.addPass(bloom); comp.addPass(F.rays); comp.addPass(F.film); comp.addPass(new OutputPass()); F.film.uniforms.asp.value = innerWidth / innerHeight;
  const look = new THREE.Vector3(), tmp = new THREE.Vector3(), par = { x: 0, y: 0, tx: 0, ty: 0 }; addEventListener('mousemove', e => { par.tx = e.clientX / innerWidth * 2 - 1; par.ty = e.clientY / innerHeight * 2 - 1; });
  /* headlines run in a ring around the sphere */
  const tc = document.createElement('canvas'); tc.width = 8192; tc.height = 128; const tt = new THREE.CanvasTexture(tc); tt.wrapS = THREE.RepeatWrapping; tt.anisotropy = 8; tt.generateMipmaps = true; tt.minFilter = THREE.LinearMipmapLinearFilter;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.29, R * 1.29, .74, 160, 1, true), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { m: { value: tt }, o: { value: 0 }, s: { value: 0 }, k: { value: 0 } }, vertexShader: 'varying vec2 v;varying float z;void main(){v=uv;vec4 w=modelViewMatrix*vec4(position,1.);z=(w.z-(modelViewMatrix*vec4(0.,0.,0.,1.)).z)/5.;gl_Position=projectionMatrix*w;}',
    fragmentShader: 'uniform sampler2D m;uniform float o,s,k;varying vec2 v;varying float z;void main(){float a=texture2D(m,vec2(v.x+s,v.y)).r,f=smoothstep(-1.,1.,z),e=smoothstep(.0,.012,v.y)*smoothstep(1.,.988,v.y),ln=1.-smoothstep(.0,.03,min(v.y,1.-v.y));float sw=smoothstep(k*1.3-.15,k*1.3-.25,v.x);vec3 c=mix(vec3(.55,.10,.012),vec3(1.,.62,.24),f);gl_FragColor=vec4(c*(a*mix(.22,1.15,f*f)+ln*.16*f)*o*sw,1.);}' }));
  band.rotation.set(.20, 0, -.13); band.renderOrder = 6; band.visible = false; body.add(band); let bandAt = 0;
  let pt = 0, fy = 0, fd = 0; const SIDE = { weather: .17, clock: .11, pc: -.15 }, bell = x => { x = sat(x); return Math.sin(Math.PI * x) * (1 - .25 * x); };
  const W = {
    ticker(list) { const q = tc.getContext('2d'); q.fillStyle = '#000'; q.fillRect(0, 0, 8192, 128); q.fillStyle = '#fff'; q.font = '380 74px G'; q.textBaseline = 'middle'; const one = list.map(s => s + '     ◆     ').join(''), w = q.measureText(one).width, n = Math.max(1, Math.round(8192 / w)); q.save(); q.scale(8192 / (w * n), 1); for (let i = 0; i < n; i++) q.fillText(one, i * w, 68); q.restore(); tt.needsUpdate = true; band.visible = true; bandAt = pt; },
    orb: O,
    draw(t, voice) {
      const wide = role === 'solo' ? 1.12 : 1, dt = Math.min(.05, Math.max(0, t - pt)); pt = t; U.t.value = t; const warm = step(IGN + .1, IGN + 1.7, t), end = endAt ? sat((t - endAt) / .7 / SLOW) : 0;
      O.U.uB.value = sat((t - BORN) / 2.8); const alive = step(BORN + .9, BORN + 2.6, t); O.U.uWarm.value = warm; O.U.uEnd.value = end; U.w.value = warm; flo.material.uniforms.v.value = voice; O.tick(t, dt, voice);
      const back = 1 - Math.pow(1 - sat((t - IGN) / 3.0), 3.4), sw = bell((t - SWIRL + .1) / 5.2), pre = 1 - step(0, IGN, t), kf = 1 - Math.exp(-dt * 1.5); fy = lerp(fy, SIDE[W.focus] || 0, kf); fd = lerp(fd, W.focus ? 1 : 0, kf); par.x = lerp(par.x, par.tx, .05); par.y = lerp(par.y, par.ty, .05);
      look.set(0, 4.35, 0).lerpVectors(CORE, look, back); const dist = lerp(6.4 - step(0, IGN, t) * 1.9, 21.4 * wide * (1 - .27 * sw - .035 * fd), back) - end * end * 3, yaw = lerp(-.72 * pre, Math.sin(t * .13) * .06 * alive + par.x * .10 + .62 * sw + fy, back);
      cam.position.set(look.x + Math.sin(yaw) * dist, look.y + lerp(1.7 * pre, 1.0 - par.y * .9 - 2.6 * sw, back), look.z + Math.cos(yaw) * dist); cam.lookAt(look); body.position.y = CORE.y + Math.sin(t * .7) * .07 * back; body.updateMatrixWorld(); F.g.position.copy(body.position); F.tick(t, warm * alive, 1 - end, voice, O.morphed || 0, cam, innerHeight * pr / 1080, IGN, BORN); tmp.copy(body.position).project(cam); F.film.uniforms.c0.value.set((tmp.x + 1) / 2, (tmp.y + 1) / 2); F.rays.blur.uniforms.c0.value.copy(F.film.uniforms.c0.value);
      const boom = Math.exp(-Math.abs(t - IGN - .05) * (t < IGN ? 4.5 : 2.6)), birth = t > BORN + 1.7 ? Math.exp(-(t - BORN - 1.7) * 2.2) : step(BORN + .2, BORN + 1.7, t) * .6, fin = Math.pow(end, 3); $('#vig').style.opacity = 1 - Math.min(1, 1.7 * boom); F.rays.blur.uniforms.ray.value = .16 + 1.1 * boom + .7 * birth + voice * .42 + fin * 1.2; F.rays.blur.uniforms.streak.value = .03 + 1.1 * boom + .35 * birth + voice * .10 + fin;
      M.tick(t, warm, voice, end, body.position.y - CORE.y, O.morphed || 0); TT.tick(t, WORDS, SWIRL, W.beat, innerHeight * pr / 1080, cam); HL.tick(t, (1 - end) * step(IGN, IGN + .8, t), 1 - .62 * step(BORN + 3.6, BORN + 6, t), warm, voice, step(IGN + .1, IGN + 2.4, t), W.beat ? null : W.bins, W.beat);
      ring.scale.setScalar(lerp(1, 2.12, back)); const off = 1 - end;
      coils.forEach((m, k) => { const a = t - LOCK(k); m.material.opacity = a < 0 ? 0 : (.13 + .9 * Math.exp(-a * 6) + .6 * sat(t / IGN) ** 14) * (1 - step(0, .32, back)); });
      arcs.forEach((m, i) => { const on = step(m.userData.on, m.userData.on + .5, t); m.rotation.z += m.userData.sp * dt * (1 + 5 * Math.exp(-Math.abs(t - IGN) * 2)); m.material.opacity = on * lerp(.42, 0, sat(back * 2)) * off; m.scale.setScalar(lerp(1.25, 1, on)); });
      tick.material.opacity = step(.8, 1.6, t) * lerp(.5, 0, sat(back * 2)); tick.rotation.z = -t * .05;
      glowM.uniforms.w.value = warm; const m = O.morphed; glowM.uniforms.a.value = step(.2, IGN, t) * lerp(.16, .20 * (1 - m * .9) * alive, back) + .9 * birth * (t > BORN ? 1 : 0) + .5 * Math.exp(-Math.abs(t - IGN - .06) * (t < IGN ? 18 : 7)) + voice * lerp(.5, .16 * (1 - m * .8), back) + 1.5 * Math.pow(end, 4) * (1 - step(.75, 1.05, (t - endAt) / .7 / SLOW * (endAt ? 1 : 0))); glow.quaternion.copy(cam.quaternion);
      if (band.visible) { const b = band.material.uniforms; b.k.value = step(0, 1.6, t - bandAt); b.s.value = t * .012; b.o.value = off * (W.focus === 'news' ? 1 : .5); }
      const amb = step(IGN, IGN + 1.6, t) * off; flo.material.uniforms.a.value = amb; cone.material.uniforms.a.value = amb; dust.material.uniforms.a.value = amb;
      bloom.strength = .36 + .5 * Math.exp(-Math.abs(t - IGN) * (t < IGN ? 10 : 3)) + voice * .10; comp.render();
    },
    focus: null, beat: 0, bins: null, tilt: () => par.x * 2.4 + fy * 14,
    hello(a, b) { const half = Math.tan(cam.fov * Math.PI / 360) * 18.4 * cam.aspect; TT.set(a, b, Math.min(19, half * 1.5)); },
    ball() { tmp.copy(body.position).project(cam); const x = (tmp.x + 1) / 2 * innerWidth, y = (1 - tmp.y) / 2 * innerHeight; const d = cam.position.distanceTo(body.position); return [x, y, R / Math.sqrt(d * d - R * R) / Math.tan(cam.fov * Math.PI / 360) * innerHeight / 2]; },
    data(home, clock) { O.digits(clock); if (home) O.home = home; },
  };
  rd.compile(scene, cam); W.hello('Welcome home, sir', ''); for (const t of [0, IGN * .6, IGN + 1, SWIRL + .8, BORN + 5]) W.draw(t, .3); pt = 0; fy = fd = 0; par.x = par.y = 0; O.U.uW.value.set(0, 0, 0, 0);   // warm-up: shaders and buffers are ready before the phrase
  return W;
}
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ── sound ─────────────────────────────────────────────────────────────────────────────────────── */
let ac, voiceBus, musicBus, fxBus, meter, bins; const bufs = {};
async function sound() {
  ac = new AudioContext(); const out = ac.createDynamicsCompressor(); out.threshold.value = -8; out.ratio.value = 6; out.release.value = .15; out.connect(ac.destination);
  const G = (v, to = out) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g; }; musicBus = G(0); fxBus = G(.62);
  // voice: less bass and a short room echo, as if the house itself were speaking
  voiceBus = ac.createGain(); const h = ac.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = 72; const pr = ac.createBiquadFilter(); pr.type = 'peaking'; pr.frequency.value = 3100; pr.gain.value = 2.5; pr.Q.value = .8;
  const cv = ac.createConvolver(), N = ac.sampleRate * .55 | 0, ir = ac.createBuffer(2, N, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < N; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-6.5 * i / N) * (i < 420 ? 0 : 1); } cv.buffer = ir;
  voiceBus.gain.value = 1.1; voiceBus.connect(h); h.connect(pr); pr.connect(out); pr.connect(cv); cv.connect(G(.17)); meter = ac.createAnalyser(); meter.fftSize = 512; meter.smoothingTimeConstant = .72; pr.connect(meter); bins = new Uint8Array(meter.frequencyBinCount);
  const get = async (k, f) => { const b = await J.bytes(f); if (b) try { bufs[k] = await ac.decodeAudioData(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); } catch (e) { /* a broken file: go on without it */ } };
  sound.get = get; await Promise.all([get('boot', 'boot.ogg'), get('final', 'final.ogg'), get('panel', 'panel.ogg')]); ac.suspend();
}
function play(k, bus, when = 0, loop = false) { if (!bufs[k]) return null; const s = ac.createBufferSource(); s.buffer = bufs[k]; s.loop = loop; s.connect(bus); s.start(ac.currentTime + when); return s; }
const ramp = (g, v, s) => { g.gain.cancelScheduledValues(ac.currentTime); g.gain.setTargetAtTime(v, ac.currentTime, s / 3); };
const MUS = { full: .40, loud: .75, duck: .13 }; let amp = 0, speaking = null;
async function speak(key, clip, cues = []) {
  if (skipped || !clip) return; const from = performance.now(), src = play(key, voiceBus, .03), t0 = ac.currentTime + .03; speaking = src || {}; const me = speaking; tune(MUS.duck, .35);      // no recording: subtitles alone, at the pace of speech
  const chunks = []; let c = [], len = 0; for (const w of clip.words || []) { c.push(w); len += w[0].length + 1; if ((/[.?!…]$/.test(w[0]) && len > 44) || len > 104) { chunks.push(c); c = []; len = 0; } } if (c.length) chunks.push(c);
  let ci = -1; const left = [...cues], dur = src ? bufs[key].duration : clip.dur;
  await new Promise(done => { if (src) src.onended = done; (function tick() {
    if (skipped || speaking !== me) return done(); const t = src ? ac.currentTime - t0 : (performance.now() - from) / 1000; if (!src && t > dur + .3) return done(); while (left.length && t >= left[0].at - .12) show(left.shift().panel, true);
    const k = chunks.findIndex((x, i) => t < (chunks[i + 1] ? chunks[i + 1][0][1] - .06 : dur + 1)); if (k !== ci && k >= 0) { ci = k; $('#sub').replaceChildren(...chunks[k].flatMap(w => { const i = el('i', w[0]); i.dataset.w = w[0]; i._t = w; return [i, ' ']; })); }
    for (const i of $('#sub').children) { i.classList.toggle('on', t >= i._t[1] - .04); i.classList.toggle('was', t > i._t[2] + .35); } requestAnimationFrame(tick); })(); });
  speaking = null; if (!skipped) tune(MUS.full, .5);
}

/* ── words around the sphere: phrases, not cards; numbers stand on two arcs ─────────────────────────── */
const shown = new Set(), el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
const plural = (n, f) => put(f[S.lang === 'ru' ? (n % 10 === 1 && n % 100 !== 11 ? 0 : n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14) ? 1 : 2) : n === 1 ? 0 : 2], { n });
const put = (t, v) => t.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m), deg = t => (t > 0 ? '+' : t < 0 ? '−' : '') + Math.abs(t) + '°', clock = () => { const d = new Date(); return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); };
/* a phrase split into words, so that each can glow */
const phrase = (e, ...parts) => e.replaceChildren(...parts.flatMap(p => { const [t, c] = Array.isArray(p) ? p : [p]; return String(t).split(' ').filter(Boolean).flatMap(w => { const s = el('span', c ? null : w, 'w'); if (c) s.append(el('b', w, c)); return [s, ' ']; }); }));
function skyLine(w) {
  const L = S.text, h = new Date().getHours(), out = []; if (Math.abs(w.feels - w.t) >= 3) out.push(put(L.feels, { t: deg(w.feels) }));
  if (w.hours && w.hours.length === 24) { const rest = w.hours.slice(h + 1), mx = Math.max(...rest), mn = Math.min(...rest), i = h + 1 + rest.indexOf(mx); if (rest.length && mx - w.t >= 2) out.push(put(L.warmer, { h: i, t: deg(Math.round(mx)) })); else if (rest.length && w.t - mn >= 2) out.push(put(L.colder, { t: deg(Math.round(mn)) }));
    const p = w.pop.slice(h), pm = Math.max(...p); out.push(pm >= 35 ? put(w.t <= 1 ? L.snow : L.rain, { h: h + p.indexOf(pm) }) : L.dry); }
  return out.join(' ');
}
const span = m => m >= 1440 ? plural(m / 1440 | 0, S.text.daysn) : m >= 60 ? plural(m / 60 | 0, S.text.hours) : put(S.text.m, { m });
function fill() {
  const f = S.facts || {}, L = S.text, w = f.weather, y = f.sys; if (w) { phrase($('#weather h2'), `${deg(w.t)}, ${w.sky}`); phrase($('#weather p'), `${w.city}. ${skyLine(w)}`); }
  phrase($('#clock h2'), clock()); phrase($('#clock p'), S.date);
  if (y) { const row = (a, b, c) => { const e = el('li', null, c); e.append(a + ' ', el('b', b)); return e; }; phrase($('#pc h2'), put(L.memory, { n: y.ram })); phrase($('#pc p'), [y.gpu != null && `${L.gpu} ${y.gpu}°.`, `${L.up} ${span(y.up)}.`].filter(Boolean).join(' '));
    $('#sys ul').replaceChildren(...[S.away >= 1 && row(L.away, S.away >= 60 ? put(L.hm, { h: S.away / 60 | 0, m: S.away % 60 }) : put(L.m, { m: S.away }), 'ice'), y.gpu != null && row(L.gpu, y.gpu + '°'), row(L.ram, y.ram + ' %'), row(L.up, span(y.up))].filter(Boolean)); }
}
function headlines() { const h = S.headlines || []; $('#news ul').replaceChildren(...h.map(x => { const e = el('li'); phrase(e, x); return e; })); if (h.length && W3) W3.ticker(h); return h.length; }
/* words appear red-hot and cool down */
function heat(e, gap = 42) { e.querySelectorAll('.w').forEach((s, i) => s.animate([{ opacity: 0, color: '#ff6a10', textShadow: '0 0 34px #ff7a1a', filter: 'blur(9px)', transform: 'translateY(.22em)' }, { opacity: 1, color: '#ffce86', textShadow: '0 0 22px #ff8f2a', filter: 'blur(0)', transform: 'none', offset: .34 }, { textShadow: '0 0 0 rgba(255,143,42,0)' }], { duration: 1500, delay: i * gap, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' })); }
const born = {};
function show(id, form) {
  if (form && W3) { W3.orb.morph(id, now()); W3.focus = id; } if (skipped) return; const e = $('#' + id), f = S.facts || {}, dim = x => x.animate([{ opacity: x === e ? 1 : .42 }], { duration: 600, fill: 'forwards' });
  if (shown.has(id)) return; if (id === 'news' ? !headlines() : id === 'weather' ? !f.weather : id === 'pc' && !f.sys) return; shown.add(id); born[id] = now(); play('panel', fxBus); e.classList.add('on'); document.querySelectorAll('.p.on').forEach(dim); heat(e);
}
/* two arcs around the sphere: the day by the hour on the left, memory on the right */
const HEAT = k => { const a = [150, 62, 22], b = [255, 160, 64], c = [255, 236, 200], m = k < .5 ? a.map((v, i) => lerp(v, b[i], k * 2)) : b.map((v, i) => lerp(v, c[i], k * 2 - 1)); return m.map(Math.round).join(','); };
const outBack = k => 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
function hud(t) {
  const c = $('#hud'), x = c.getContext('2d'); if (c.width !== innerWidth) { c.width = innerWidth; c.height = innerHeight; } x.clearRect(0, 0, c.width, c.height); if (!S || !W3) return; const [cx, cy, r] = W3.ball(), f = S.facts || {}, u = r / 320, gone = endAt ? 1 - sat((t - endAt) / .4) : 1; if (gone <= 0) return;
  const spoke = (a, r0, r1, w, col) => { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); x.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); x.stroke(); }, note = (a, rr, s, col, al, size = 17) => { x.fillStyle = col; x.font = `300 ${size * u}px G`; x.textAlign = al; x.textBaseline = 'middle'; x.fillText(s, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); };
  const w = f.weather, SP = 54 * Math.PI / 180; x.lineCap = 'round';
  if (w && w.hours && born.weather != null) {
    const T = t - born.weather, d = new Date(), nowH = d.getHours() + d.getMinutes() / 60, mn = Math.min(...w.hours), mx = Math.max(...w.hours), A = h => Math.PI + SP - h / 23.5 * SP * 2, R0 = r * 1.36, foc = W3.focus === 'weather' ? 1 : .62;
    w.hours.forEach((v, h) => { const k = sat((T - .15 - h * .035) / .55); if (!k) return; const q = (v - mn) / (mx - mn || 1), past = h < Math.floor(nowH), cur = h === Math.floor(nowH), l = (9 + q * 44) * u * outBack(k); spoke(A(h), R0, R0 + l, (cur ? 5 : 3) * u, `rgba(${cur ? '159,220,255' : HEAT(.25 + q * .7)},${(cur ? 1 : past ? .30 : .85) * k * foc * gone})`); const p = w.pop[h] / 100; if (p > .2) { x.fillStyle = `rgba(159,220,255,${p * k * (past ? .35 : .9) * foc * gone})`; for (let n = 0; n < Math.round(p * 4); n++) { x.beginPath(); x.arc(cx + Math.cos(A(h)) * (R0 + (66 + n * 9) * u), cy + Math.sin(A(h)) * (R0 + (66 + n * 9) * u), 1.7 * u, 0, 7); x.fill(); } } });
    const k = sat((T - .9) / .7) * foc * gone * (born.clock ? 1 - sat((now() - born.clock) / .6) : 1); for (const [s, name] of [[w.rise, S.text.sunrise], [w.set, S.text.sunset]]) if (s) { const [a, b] = s.split(':').map(Number), an = A(a + b / 60); spoke(an, R0 - 20 * u, R0 - 7 * u, 1.5 * u, `rgba(255,179,90,${k})`); x.save(); x.globalAlpha = k; note(an, R0 - 28 * u, '', '#c98a55', 'left'); x.restore(); note(an, R0 + 112 * u, `${name} ${s}`, `rgba(201,138,85,${k})`, 'right'); }
  }
  if (f.sys && born.pc != null) {                         // memory in use: a ruler of forty marks on the right
    const T = t - born.pc, foc = W3.focus === 'pc' ? 1 : .62, R0 = r * 1.40, n = 40, lit = f.sys.ram / 100 * n;
    for (let i = 0; i < n; i++) { const k = sat((T - .15 - i * .02) / .5); if (!k) continue; const on = i < lit, last = on && i + 1 >= lit; spoke(SP * .92 - i / (n - 1) * SP * 1.84, R0, R0 + (last ? 46 : on ? 26 : 12) * u * outBack(k), (last ? 5 : 3) * u, `rgba(${last ? '255,241,220' : on ? HEAT(.3 + i / n * .5) : '201,138,85'},${(on ? .9 : .28) * k * foc * gone})`); }
  }
}
/* song: the official YouTube player lives in its own small window, the scene only tells it the volume. song: 0 none, 1 waiting, 2 playing */
const tune = (v, s) => { ramp(musicBus, song ? 0 : v, s); if (song) J.say({ mus: [(v === MUS.loud ? S.yt.intro_volume : v === MUS.duck ? S.yt.duck_volume || 30 : S.yt.volume * v / MUS.full) / S.yt.volume, s] }); };

/* ── second screen: the day as a circle (noon on top), the voice as a ring, the time in the middle ───────────────────── */
let side = { a: 0, b: [] };
function sideDraw(t) {
  const c = $('#hud'), x = c.getContext('2d'), D = Math.min(devicePixelRatio, 1.5), W = innerWidth * D | 0, H = innerHeight * D | 0; if (c.width !== W) { c.width = W; c.height = H; } x.clearRect(0, 0, W, H); x.save(); x.translate(W / 2, H * .46);
  const warm = step(IGN, IGN + 1, t), on = step(.3, IGN, t), fl = Math.exp(-Math.abs(t - IGN) * 4), R = H * .185, RD = H * .335, mix3 = (a, b) => a.map((v, i) => Math.round(lerp(v, b[i], warm))).join(','), MAIN = mix3([120, 205, 255], [255, 150, 50]), LIT = mix3([214, 240, 255], [255, 214, 150]), f = (S && S.facts) || {}, TAU = Math.PI * 2, A = h => Math.PI / 2 + h / 24 * TAU, d = new Date(), nowH = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  const arc = (r, a, b, w, col, cap = 'butt') => { x.strokeStyle = col; x.lineWidth = w * D; x.lineCap = cap; x.beginPath(); x.arc(0, 0, r, a, b); x.stroke(); }, ray = (a, r0, r1, w, col) => { x.strokeStyle = col; x.lineWidth = w * D; x.lineCap = 'round'; x.beginPath(); x.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); x.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); x.stroke(); };
  sideDraw.s = lerp(sideDraw.s || 0, side.a, .35); const g = x.createRadialGradient(0, 0, R * .3, 0, 0, R * 1.9); g.addColorStop(0, `rgba(${MAIN},${.05 * on + fl * .5 + sideDraw.s * .20})`); g.addColorStop(1, `rgba(${MAIN},0)`); x.fillStyle = g; x.fillRect(-R * 2, -R * 2, R * 4, R * 4);
  const N = 144; sideDraw.v ||= []; for (let i = 0; i < N; i++) { const a = i / N * TAU - Math.PI / 2, lit = i / N < on, m = Math.min(i, N - i) / (N / 2), v = (side.b[Math.floor(m * 27)] || 0) / 255, l = R * (.035 + v * .42 * (.3 + sideDraw.s)); sideDraw.v[i] = lerp(sideDraw.v[i] || 0, l, .4); ray(a, R, R + sideDraw.v[i], 1.7, lit ? `rgba(${LIT},${.3 + v * .7})` : 'rgba(134,185,214,.10)'); }
  /* the day */
  const sw = step(IGN - .2, IGN + 1.5, t), upTo = h => h / 24 <= sw; const wt = f.weather || {}, hh = s => { const [a, b] = String(s || '0:0').split(':').map(Number); return a + b / 60; }, rise = wt.rise ? hh(wt.rise) : 7, set = wt.set ? hh(wt.set) : 19;
  for (let i = 0; i < 96; i++) { const h = i / 4; if (!upTo(h)) break; const day = h >= rise && h <= set, hour = i % 4 === 0, past = h < nowH; ray(A(h), RD, RD + (hour ? H * .020 : H * .008), hour ? 1.6 : 1.1, `rgba(${day ? '255,190,110' : '159,220,255'},${(hour ? .85 : .42) * (past ? .38 : 1)})`); }
  x.font = `300 ${H * .022}px G`; x.textAlign = 'center'; x.textBaseline = 'middle'; for (const h of [0, 6, 12, 18]) if (upTo(h)) { x.fillStyle = 'rgba(201,138,85,.9)'; x.fillText(h, Math.cos(A(h)) * (RD - H * .022), Math.sin(A(h)) * (RD - H * .022)); }
  if (S && S.away >= 10 && sw > .9) { const a = Math.min(S.away / 60, 23.5), k = step(IGN + 1, IGN + 2, t); arc(RD - H * .046, A(nowH - a * k), A(nowH), 3, 'rgba(159,220,255,.75)', 'round'); }
  if (sw > .5) { const k = step(IGN + .6, IGN + 1.3, t), a = A(nowH); ray(a, R * 1.5, lerp(R * 1.5, RD + H * .030, k), 2.2, `rgba(255,255,255,${.95 * k})`); x.fillStyle = `rgba(255,255,255,${k})`; x.beginPath(); x.arc(Math.cos(a) * (RD + H * .030), Math.sin(a) * (RD + H * .030), 4 * D, 0, 7); x.fill(); }
  x.restore(); $('#time').style.opacity = step(IGN, IGN + 1, t); $('#time').textContent = clock(); if (t > IGN + .3) { $('#sys').classList.add('on'); }
}

/* ── the course of the scene ────────────────────────────────────────────────────────────────────────────────── */
const until = async (fn, s) => { const e = performance.now() + s * 1000; while (!fn() && !skipped && performance.now() < e) await sleep(60); return fn(); };
const SLOW = +new URL(location).searchParams.get('slow') || 1;   // for screenshots only: the finale in slow motion
const portal = (delay, dur, x, y) => { delay *= SLOW; dur *= SLOW; for (const e of [$('#stage'), $('#wave')]) { e.style.setProperty('--x', x); e.style.setProperty('--y', y); e.animate([{ '--r': '-8vmax' }, { '--r': '135vmax' }], { delay, duration: dur, easing: 'cubic-bezier(.55,.02,.75,.6)', fill: 'both' }); } $('#stage').classList.add('open'); $('#wave').animate([{ opacity: 0 }, { opacity: 1, offset: .08 }, { opacity: .55, offset: .6 }, { opacity: 0 }], { delay, duration: dur, fill: 'both' }); };
const spark = (delay, dur, y0, y1, ease) => $('#spark').animate([{ transform: `translate(-50%,-100%) translateY(${y0}vh)`, opacity: 1 }, { transform: `translate(-50%,-100%) translateY(${y1}vh)`, opacity: 1 }], { delay: delay * SLOW, duration: dur * SLOW, easing: ease });
function leave(fast) {
  if (leave.done) return; leave.done = true; const two = role === 'main'; J.say({ end: fast ? 1 : 2 }); if (fast) { tune(0, .3); ramp(voiceBus, 0, .12); ramp(fxBus, 0, .4); } else { tune(0, song ? 3.2 : .9); play('final', fxBus); endAt = now(); }
  if (fast) $('#stage').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 350, easing: 'ease-in-out', fill: 'forwards' });
  else { document.querySelectorAll('.p,#sub,#tv').forEach(e => e.animate([{ opacity: getComputedStyle(e).opacity }, { opacity: 0 }], { duration: 420, fill: 'forwards' })); if (two) spark(690, 300, 50, 135, 'cubic-bezier(.6,0,1,.6)'); portal(730, 1150, '50%', '46%'); }
  setTimeout(() => J.phase('fading'), fast ? 0 : 700 * SLOW); setTimeout(() => J.phase('gone'), fast ? 380 : (two ? 2650 : 1950) * SLOW); setTimeout(() => J.phase('done'), fast ? 700 : 4800 * SLOW);
}
async function run() {
  play('boot', fxBus); musicBus.gain.value = 0; const T = ac.currentTime + IGN, own = () => { if (skipped) return; song = 0; play('music', musicBus, Math.max(0, T - ac.currentTime), true); musicBus.gain.setValueAtTime(speaking ? MUS.duck : MUS.loud, Math.max(T, ac.currentTime)); };
  if (S.yt) { song = 1; J.say({ mus: [S.yt.intro_volume / S.yt.volume, .05], play: 1 }); until(() => song === 2, 6).then(ok => ok || sound.clips.then(() => { J.say({ mus: [0, .1] }); own(); })); } else sound.clips.then(own);      // no network: the built-in theme
  await until(() => now() > IGN + .2, 9); J.phase('speaking'); await sound.clips;
  // music first, at full voice; then it steps back and Jarvis speaks
  await until(() => song !== 1, 7.5); const m0 = now(), sec = (S.yt && S.yt.intro_sec) || 4; beat = Math.max(m0, IGN); await until(() => now() - m0 > sec && now() > BORN + 3.4, sec + 9); beat = 0; if (skipped) return; tune(MUS.duck, 1.1); await sleep(700);
  const list = ['weather', 'clock', 'pc', 'news'], all = async (gap, form) => { for (const id of list) if (!shown.has(id)) { show(id, form); await sleep(skipped ? 0 : gap); } };
  await speak('opener', S.opener); await sleep(skipped ? 0 : 200); if (skipped) return;
  if (S.systems) { const d = S.systems.dur; await speak('systems', S.systems, list.map((panel, i) => ({ panel, at: .15 + d * i * .27 }))); }
  await all(S.systems ? 260 : 1500, !S.systems); $('#sub').replaceChildren(); await sleep(skipped ? 0 : 900); if (skipped) return;
  W3.orb.morph(null, now()); W3.focus = null; const t1 = now(); document.querySelectorAll('.p.on').forEach(x => x.animate([{ opacity: getComputedStyle(x).opacity }, { opacity: 1 }], { duration: 700, fill: 'forwards' }));
  await sleep(350); await speak('closer', S.closer); await until(() => now() > t1 + 2.2, 3); if (!skipped) { await sleep(250); leave(false); }
}
/* entrance: a spark falls from above, hits the centre, and the scene opens from that point; the second screen follows */
function arrive() {
  const st = $('#stage'), two = role === 'side', d = (two ? 420 : 300) * SLOW, D = 950 * SLOW; for (const e of [st, $('#wave')]) { e.style.setProperty('--x', '50%'); e.style.setProperty('--y', '46%'); }
  st.classList.add('in'); $('#wave').classList.add('ice'); st.animate([{ opacity: 1 }, { opacity: 1 }], { duration: 1, fill: 'forwards' });
  if (!two) $('#spark').animate([{ transform: 'translate(-50%,-100%) translateY(-10vh)', opacity: 1 }, { transform: 'translate(-50%,-100%) translateY(46vh)', opacity: 1 }], { duration: d, easing: 'cubic-bezier(.6,0,1,.7)' });
  $('#spark').classList.add('ice'); const k = [{ '--r': '-8vmax' }, { '--r': '3vmax', offset: .22, easing: 'cubic-bezier(.6,0,.3,1)' }, { '--r': '125vmax' }], o = { delay: d, duration: D, easing: 'ease-out', fill: 'both' };
  st.animate(k, o); $('#wave').animate(k, o); $('#wave').animate([{ opacity: 0 }, { opacity: 1, offset: .05 }, { opacity: .8, offset: .6 }, { opacity: 0 }], o).onfinish = () => { st.classList.remove('in'); for (const e of [$('#wave'), $('#spark')]) e.classList.remove('ice'); for (const e of [st, $('#wave')]) e.getAnimations().forEach(a => a.effect.getKeyframes().some(f => '--r' in f) && a.cancel()); };
}
function begin(s) {
  if (S) return; S = s; fill(); document.documentElement.lang = S.lang; if (W3) W3.hello(...S.hello); arrive(); T0 = performance.now(); if (role === 'side') return (function loop() { sideDraw(now()); requestAnimationFrame(loop); })();
  J.say({ go: 1 }); ac.resume(); const get = sound.get; sound.clips = Promise.all([S.music && get('music', S.music), ...['opener', 'systems', 'closer'].map(k => S[k] && S[k].file && get(k, S[k].file))]);
  run(); setTimeout(() => W3.data(S.home, clock()), 30); let last = 0, fr = [], pt = performance.now();
  (function loop() {
    const t = now(), p = performance.now(); fr.push(p - pt); pt = p; meter.getByteFrequencyData(bins); let s = 0; for (let i = 2; i < 40; i++) s += bins[i]; W3.bins = bins; W3.beat = beat && t > beat ? Math.exp(-(((t - beat) * 113 / 60) % 1) * 4) : 0; amp = lerp(amp, beat ? .12 + .5 * W3.beat : Math.min(1, s / 38 / 150), .4); if (leave.done !== 2) W3.draw(t, amp); hud(t); { const k = W3.tilt(); $('#left').style.setProperty('--tilt', k + 'deg'); $('#right').style.setProperty('--tilt', k + 'deg'); }
    if (p - last > 32) { last = p; J.say({ a: amp, b: Array.from(bins.slice(2, 30)) }); } if (leave.done && !loop.s) { loop.s = 1; fr = fr.slice(5).sort((a, b) => a - b); J.say({ stats: { frames: fr.length, med: +fr[fr.length >> 1].toFixed(1), p95: +fr[fr.length * .95 | 0].toFixed(1), max: +fr.at(-1).toFixed(0) } }); } requestAnimationFrame(loop);
  })();
}
(async () => {
  J.on('yt', () => { song = song && 2; $('#tv').classList.add('on'); }); const skip = () => { if (!S) return; if (role === 'side') return J.say({ skip: 1 }); if (skipped) return; skipped = true; leave(true); }; addEventListener('mousedown', skip); J.on('skip', () => role !== 'side' && skip()); J.on('go', begin);
  document.documentElement.style.setProperty('--u', innerHeight / (role === 'side' ? 900 : role === 'solo' ? 1230 : 1080) + 'px'); if (role === 'side') { document.fonts.load('300 40px G', 'Aa5'+'\u0410'); J.on('say', m => { if (m.b) side = m; if (m.end === 1) $('#stage').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 350, fill: 'forwards' }); if (m.end === 2) { document.querySelectorAll('#tv,#sys,#time').forEach(e => e.animate([{ opacity: 1 }, { opacity: 0 }], { delay: 700, duration: 500, fill: 'forwards' })); spark(960, 300, -20, 46, 'cubic-bezier(.1,.5,.3,1)'); portal(1250, 1150, '50%', '46%'); side.hit = now() + 1.25; } }); return J.say({ ready: role }); }
  J.on('say', m => m.skip && skip());
  await Promise.all(['300 40px G', '500 40px G'].map(x => document.fonts.load(x, 'Aa5'+'\u0410'))); [W3] = await Promise.all([world(), sound()]); J.say({ ready: role });
})();
