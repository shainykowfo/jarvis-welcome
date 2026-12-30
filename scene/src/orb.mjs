// The sphere: golden threads, shards and sparks. The graphics card does all the work; the shape follows what is being shown.
import * as THREE from 'three';
const TAU = Math.PI * 2, rad = Math.PI / 180;
const lerpA = (a, b, k) => a + (b - a) * k;
export const R = 3.9;                                       // radius in scene units
const GL = `
uniform float uT,uB,uV,uEnd,uWarm,uG,uYaw,uPx;uniform vec4 uW;
vec3 heat(float x){vec3 a=vec3(.95,.10,.010),b=vec3(1.,.36,.040),c=vec3(1.,.80,.42);x=clamp(x,0.,1.);return x<.5?mix(a,b,x*2.):mix(b,c,x*2.-1.);}
vec3 cold(float x){return mix(vec3(.03,.22,.55),vec3(.62,.90,1.),clamp(x,0.,1.));}
vec3 tint(float x){return mix(cold(x),heat(x),uWarm);}
vec3 ry(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x+s*p.z,p.y,c*p.z-s*p.x);}
vec3 rx(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x,c*p.y-s*p.z,s*p.y+c*p.z);}
float h1(float n){return fract(sin(n*12.9898)*43758.5453);}
float born(float r,float sd){float k=clamp(uB*1.95-r*.72-sd*.2,0.,1.);return 1.-pow(1.-k,3.);}
vec3 fin(vec3 p){float e=uEnd*uEnd;return ry(p,e*5.)*(1.-e);}
float depth(vec4 w){return smoothstep(-1.05,1.05,(w.z-(modelViewMatrix*vec4(0.,0.,0.,1.)).z)/${R.toFixed(2)});}
float morph(){return max(uW.x,max(uW.y,uW.z));}
vec4 put(vec3 p,out float d){vec4 w=modelViewMatrix*vec4(p*${R.toFixed(2)},1.);d=depth(w);return w;}
`;
const LINE_FS = 'varying float vI,vH;' + GL.split('\n').filter(l => /^uniform|^vec3 (heat|cold|tint)/.test(l)).join('\n') + 'void main(){gl_FragColor=vec4(tint(vH)*max(vI,0.),1.);}';

export function orb(land, rnd) {
  const U = { uT: { value: 0 }, uB: { value: 0 }, uV: { value: 0 }, uEnd: { value: 0 }, uWarm: { value: 0 }, uG: { value: 0 }, uYaw: { value: 0 }, uPx: { value: 1 }, uW: { value: new THREE.Vector4() } };
  const G = new THREE.Group(), M = (vs, fs) => new THREE.ShaderMaterial({ uniforms: U, vertexShader: GL + vs, fragmentShader: fs, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
  const geo = o => { const g = new THREE.BufferGeometry(); for (const [k, [a, n]] of Object.entries(o)) g.setAttribute(k, new THREE.BufferAttribute(a instanceof Float32Array ? a : new Float32Array(a), n)); return g; };
  const add = (o, order) => { o.frustumCulled = false; o.renderOrder = order; G.add(o); return o; };
  const dir = () => { const y = rnd() * 2 - 1, a = rnd() * TAU, r = Math.sqrt(1 - y * y); return [r * Math.cos(a), y, r * Math.sin(a)]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };

  /* 1. threads: a tangle in the core, crescent ribbons, torn belts, outer arcs */
  const P = [], A = [], B = [], C = [], strand = (n, a, b, c) => { for (let i = 0; i < n; i++) for (const s of [i / n, (i + 1) / n]) { P.push(s, 0, 0); A.push(...a); B.push(...b); C.push(...c); } };
  for (let i = 0; i < 64; i++) strand(120, [.07 + .36 * Math.pow(rnd(), 1.3), .22 + rnd() * .55, 1 + (rnd() * 4 | 0), 1 + (rnd() * 4 | 0)], [...dir(), rnd() * TAU], [1, (rnd() - .5) * .9, .20 + rnd() * .22, .012]);
  for (let k = 0; k < 8; k++) { const ax = norm([(rnd() - .5) * 1.5, (rnd() - .5) * 1.2, .55 + rnd()]), ph = rnd() * TAU, r = .44 + k * .052, len = .3 + rnd() * .42, sp = (rnd() < .5 ? -1 : 1) * (.16 + rnd() * .22), n = 14 + (rnd() * 12 | 0);
    for (let j = 0; j < n; j++) strand(84, [r + (rnd() - .5) * .05, .012 + rnd() * .02, 2, 3], [ax[0] + (rnd() - .5) * .07, ax[1] + (rnd() - .5) * .07, ax[2], ph + (rnd() - .5) * .3], [len * (.6 + rnd() * .4), sp, .10 + rnd() * .16, .006]); }
  for (let k = 0; k < 6; k++) { const ax = norm([(rnd() - .5) * 1.1, (rnd() - .5) * 1.1, 1]), ph = rnd() * TAU; for (let j = 0; j < 3; j++) strand(300, [.88 + k * .017 + j * .006, .010 + rnd() * .022, 11 + (rnd() * 26 | 0), 7 + (rnd() * 17 | 0)], [...ax, ph + j * .02], [1, (k % 2 ? -1 : 1) * .07, .20 + rnd() * .16, .008]); }
  for (let k = 0; k < 26; k++) { const ax = norm([(rnd() - .5) * .8, (rnd() - .5) * .8, 1]); strand(70, [1.07 + rnd() * .17, .004, 9, 5], [...ax, rnd() * TAU], [.05 + rnd() * .24, (rnd() - .5) * .16, .16 + rnd() * .3, .003]); }
  add(new THREE.LineSegments(geo({ position: [P, 3], a: [A, 4], b: [B, 4], c: [C, 4] }), M(`attribute vec4 a,b,c;varying float vI,vH;
  void main(){float s=position.x,an=TAU*s*c.x+b.w+c.y*uT,core=1.-step(.435,a.x),m=morph(),d;vec3 ax=normalize(b.xyz),u=normalize(cross(ax,vec3(.13,.97,.21))),v=cross(ax,u);
    float r=a.x*(1.+a.y*sin(a.z*an+b.w*3.+uT*(.35+core*.5)))*(1.+core*uV*.55+(1.-core)*uV*.05*sin(an*9.+uT*7.));
    vec3 p=(u*cos(an)+v*sin(an))*r+ax*a.x*a.y*sin(a.w*an-uT*.8+b.w);p+=c.w*vec3(sin(p.y*31.+uT*1.7+b.w),sin(p.z*27.-uT*1.3),sin(p.x*29.+uT*1.1));
    p*=mix(1.,core>.5?.62:1.13,m);float k=born(a.x,h1(b.w));p=fin(ry(p*k,(1.-k)*4.5+uT*(core>.5?.22:.07)));
    vec4 w=put(p,d);float end=c.x<.999?pow(max(sin(3.14159*s),0.),.55):1.,pul=pow(.5+.5*sin(TAU*s*3.-uT*(1.2+c.y*6.)-b.w*5.),8.);
    vI=c.z*end*(.40+1.5*pul+uV*(.45+core*.25))*smoothstep(0.,.35,k)*mix(.34,1.15,d)*mix(1.,core>.5?.03:.16,m)*(1.-smoothstep(.70,1.,uEnd))*mix(1.,.62,core)*(1.+2.*uEnd);
    vH=core>.5?.52+.40*(1.-a.x/.43)+.25*pul:.16+.5*pul+.22*d;gl_Position=projectionMatrix*w;}`.replaceAll('TAU', '6.2831853'), LINE_FS)), 3);

  /* 2. shards: rows of data inside, the crust of the sphere, spokes and the outer lattice */
  const DP = [], DB = [], DC = [], dash = (p, g, t, h, c) => { for (const e of [-1, 1]) { DP.push(...p); DB.push(...t, h * e); DC.push(g, ...c); } };
  for (let i = 0; i < 1500; i++) { const d = dir(), r = .86 * Math.sqrt(rnd()); dash([d[0] * r, Math.round(d[1] * r * 34) / 34 + (rnd() - .5) * .006, d[2] * r], 0, [1, 0, 0], .012 + Math.pow(rnd(), 3) * .15, [rnd(), .10 + rnd() * .34, 1 + rnd() * 5]); }
  const clump = d => .5 + .5 * Math.sin(d[0] * 5.1 + 1.3) * Math.sin(d[1] * 6.3 + .7) * Math.sin(d[2] * 4.7 + 2.1) * 2.2;
  for (let i = 0; i < 9500;) { const d = dir(); if (rnd() > clump(d)) continue; const e = norm(cross(d, [0, 1, .001])), n = cross(d, e), q = rnd() < .72 ? 0 : TAU / 4, r = .90 + Math.pow(rnd(), 2) * .10; dash(d.map(x => x * r), 1, e.map((x, j) => x * Math.cos(q) + n[j] * Math.sin(q)), .004 + Math.pow(rnd(), 4) * .045, [rnd(), .16 + rnd() * .55, 1 + rnd() * 3]); i++; }
  for (let k = 0; k < 9; k++) { const c0 = dir(), ax = norm([(rnd() - .5) * .6, (rnd() - .5) * .6, 1]), u = norm(cross(ax, c0)), v = cross(ax, u), a0 = rnd() * TAU, n = 8 + (rnd() * 12 | 0); for (let j = 0; j < n; j++) { const a = a0 + j * .075, d = u.map((x, i) => x * Math.cos(a) + v[i] * Math.sin(a)), h = .035 + rnd() * .05, r = 1.0 + h; dash(d.map(x => x * r), 2, d, h, [rnd(), .25 + rnd() * .4, 1]); if (rnd() < .6) dash(d.map(x => x * (1.02 + h * 2 * rnd())), 2, norm(cross(ax, d)), .02 + rnd() * .03, [rnd(), .3 + rnd() * .4, 1]); } }
  add(new THREE.LineSegments(geo({ position: [DP, 3], b: [DB, 4], c: [DC, 4] }), M(`attribute vec4 b,c;varying float vI,vH;
  void main(){float g=c.x,sd=c.y,m=morph(),d;vec3 p=position;float r0=length(p),fl=step(.24,h1(floor(uT*c.w+sd*40.)+sd));
    if(g<.5){float sl=fract(sd*7.+uT*(.03+.10*sd))-.5;p.x+=sl*.5*(sd>.5?1.:-1.);if(length(p)>.9)fl=0.;fl*=1.-abs(sl)*1.7;}
    p+=b.xyz*b.w*(1.+uV*1.6);float n=sin(p.x*7.+uT*.8)+sin(p.y*9.-uT*.6)+sin(p.z*8.+uT*.5);float n2=sin(p.x*17.+uT*2.1)*sin(p.y*15.-uT*1.7)+sin(p.z*19.+uT*2.4)*sin(p.x*13.-uT*1.2);if(g>.5)p*=1.+uV*(.014*n+.030*n2)+.010*sin(uT*1.4+sd*6.);
    p*=mix(1.,g<.5?.7:1.12,m);float k=born(r0,sd);p=fin(ry(rx(p*k,g>1.5?.25:0.),(1.-k)*5.+uT*(g<.5?.0:g<1.5?.12:-.08)));
    vec4 w=put(p,d);vI=c.z*fl*smoothstep(0.,.4,k)*mix(.22,1.25,d)*(.80+uV*.55+.25*n*step(.5,g))*mix(1.,g<.5?.0:.24,m)*(1.-smoothstep(.70,1.,uEnd))*(1.+2.*uEnd);vH=.10+.62*fract(sd*5.)*d+.2*uV+(g<.5?.18:0.);gl_Position=projectionMatrix*w;}`, LINE_FS)), 3);

  /* 3. sparks: each has a place in the sphere, on the globe and in the digits */
  const N = 24000, sp = new Float32Array(N * 3), E = new Float32Array(N * 4), gl = new Float32Array(N * 3), tx = new Float32Array(N * 3), mk = new Float32Array(N * 4), L = land.length / 2;
  const at = (lat, lon, r) => [Math.cos(lat * rad) * Math.sin(lon * rad) * r, Math.sin(lat * rad) * r, Math.cos(lat * rad) * Math.cos(lon * rad) * r];
  for (let i = 0; i < N; i++) {
    let d; do d = dir(); while (rnd() > clump(d) + .25); const jet = rnd() < .10, deep = rnd() < .16, r = jet ? 1 : deep ? .2 + .65 * rnd() : .90 + .12 * Math.pow(rnd(), 1.6); sp.set(d.map(x => x * r), i * 3);
    E.set([rnd(), rnd() < .02 ? 3.4 + rnd() * 3 : .65 + Math.pow(rnd(), 4) * 1.9, jet ? 1 : 0, .3 + rnd() * .7], i * 4);
    if (i < N * .74) { const j = i % L; gl.set(at(land[j * 2] / 100 + (rnd() - .5) * .5, land[j * 2 + 1] / 100 + (rnd() - .5) * .5, .93 + (i >= L ? .008 * rnd() : 0)), i * 3); }
    else if (i < N * .88) { const m = rnd() < .5, k = rnd() * 360 - 180; gl.set(m ? at((rnd() - .5) * 170, Math.round(k / 30) * 30, .925) : at(Math.round((rnd() - .5) * 5) * 30, k, .925), i * 3); }
    else gl.set(dir().map(x => x * (1.0 + rnd() * .22)), i * 3);
  }
  tx.set(sp); mk.fill(0);
  const pg = geo({ position: [sp, 3], e: [E, 4], g: [gl, 3], x: [tx, 3], m: [mk, 4] });
  add(new THREE.Points(pg, M(`attribute vec4 e,m;attribute vec3 g,x;varying float vI,vH,vS;varying vec3 vC;
  void main(){float sd=e.x,d,a=1.;vec3 p=position;float r0=length(p);
    if(e.z>.5){float l=fract(sd*17.+uT*(.10+.16*sd)),cl=.5+.5*sin(p.x*6.)*sin(p.y*5.+1.)*sin(p.z*7.+2.)*2.;p=normalize(p)*(.93+l*(.14+.30*cl+.55*uV));a=(1.-l)*smoothstep(0.,.1,l);}
    else p*=1.+uV*.032*(sin(p.x*17.+uT*2.1)*sin(p.y*15.-uT*1.7)+sin(p.z*19.+uT*2.4))+.01*sin(uT*2.+sd*40.);
    float k=born(r0,sd);p=ry(p*k,(1.-k)*5.+uT*.12);
    vec3 st=clamp((uW.xyz*1.5-sd*.5),0.,1.);st=st*st*(3.-2.*st);
    p=mix(p,rx(ry(g,uG),.52),st.x);p=mix(p,ry(x,uYaw),st.y);p=mix(p,rx(ry(m.xyz,uYaw),.20),st.z);
    float mm=max(st.x,max(st.y,st.z)),mid=4.*mm*(1.-mm);p+=mid*.16*vec3(sin(sd*90.+uT*2.),cos(sd*70.+uT*1.6),sin(sd*50.));
    vec4 w=put(fin(p),d);float bok=step(3.,e.y);vS=bok;gl_PointSize=clamp(uPx*e.y*mix(1.,bok>.5?.5:1.15,mm)*(24./-w.z),1.,26.);
    float tw=.65+.35*sin(uT*(2.+sd*5.)+sd*60.);vI=a*e.w*tw*smoothstep(0.,.3,k)*mix(mix(.25,1.2,d),mix(.05,1.7,smoothstep(.42,.72,d)),st.x)*(bok>.5?.10:.85)*(1.+uV*.6)*(1.+2.*uEnd)*mix(1.,e.z>.5?.25:1.35,mm)*(1.-smoothstep(.70,1.,uEnd));
    vH=mix(.18+.5*fract(sd*9.)*d+.2*uV,.62+.25*sd,mm);vC=mix(tint(vH),m.w<-.5?vec3(.85,.07,.02):heat(.72+.2*sd),st.z);gl_Position=projectionMatrix*w;}`,
  'varying float vI,vH,vS;varying vec3 vC;void main(){vec2 q=gl_PointCoord*2.-1.;float r=length(q),a=vS>.5?smoothstep(1.,.75,r)*(.55+.45*smoothstep(.5,.95,r)):smoothstep(1.,.25,r);gl_FragColor=vec4(vC*vI*a,1.);}')), 4);

  /* 4. glass shell and the beacon above the city */
  const shell = add(new THREE.Mesh(new THREE.SphereGeometry(R * 1.0, 64, 48), M('varying vec3 vn,vw;varying float vy;void main(){vec4 w=modelViewMatrix*vec4(position*born(.9,.3)*(1.-uEnd*uEnd),1.);vw=w.xyz;vy=position.y;vn=normalMatrix*normal;gl_Position=projectionMatrix*w;}',
    'uniform float uT,uB,uV,uEnd,uWarm;varying vec3 vn,vw;varying float vy;void main(){float f=pow(clamp(1.-abs(dot(normalize(vn),normalize(vw))),0.,1.),3.2),s=.8+.2*sin(vy*40.-uT*3.);gl_FragColor=vec4(mix(vec3(.05,.25,.5),vec3(.75,.17,.02),uWarm)*f*s*(.12+.16*uV)*smoothstep(.3,1.,uB)*(1.-uEnd),1.);}')), 2);
  const bm = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, side: THREE.DoubleSide }), bea = new THREE.Group(); G.add(bea);
  const rings = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(.94, 1, 64), bm(0xffe0a0)); m.renderOrder = 6; bea.add(m); return m; }), beam = new THREE.Mesh(new THREE.PlaneGeometry(.022, 1.5), bm(0xffd890)), beam2 = beam.clone(); beam.rotation.x = beam2.rotation.x = Math.PI / 2; beam2.rotation.y = Math.PI / 2; beam.position.z = beam2.position.z = .75; const dot = new THREE.Mesh(new THREE.CircleGeometry(.07, 24), bm(0xfff4d8)); [beam, beam2, dot].forEach(m => { m.renderOrder = 6; bea.add(m); });

  /* the digits come from the session */
  function digits(text) {
    const c = document.createElement('canvas'); c.width = 640; c.height = 320; const q = c.getContext('2d', { willReadFrequently: true }); q.font = '600 270px Bahnschrift, "Segoe UI"'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(text, 320, 168); const im = q.getImageData(0, 0, 640, 320).data, on = [];
    for (let y = 0; y < 320; y += 2) for (let x = 0; x < 640; x += 2) if (im[(y * 640 + x) * 4 + 3] > 128) { const rim = [[-4, 0], [4, 0], [0, -4], [0, 4]].some(([a, b]) => im[((y + b) * 640 + x + a) * 4 + 3] < 128); on.push([x, y, rim]); if (rim) on.push([x, y, rim], [x, y, rim]); }
    if (!on.length) return; for (let i = 0; i < N; i++) { const far = i > N * .8; if (far) { tx.set(dir().map(x => x * (1.0 + rnd() * .25)), i * 3); continue; } const [x, y, rim] = on[rnd() * on.length | 0], z = rim ? (rnd() - .5) * .34 : (rnd() < .5 ? -.17 : .17); tx.set([(x - 320 + rnd() * 2) / 165, -(y - 160 + rnd() * 2) / 165, z], i * 3); }
    pg.attributes.x.needsUpdate = true;
  }
  let yaw = 0; const want = [0, 0, 0], tv = new THREE.Vector3(), zero = new THREE.Vector3(); let spin0 = 0;
  return {
    group: G, U, home: { lat: 51.51, lon: -.13 }, digits,
    morph(id, t) { const k = { weather: 0, clock: 1 }[id]; want.fill(0); spin0 = t; if (k != null) want[k] = 1; },
    get morphed() { return Math.max(U.uW.value.x, U.uW.value.y, U.uW.value.z); },
    tick(t, dt, voice) {
      U.uT.value = t; U.uV.value = voice; const w = U.uW.value; ['x', 'y', 'z'].forEach((k, i) => { const d = want[i] - w[k], s = dt / 1.25; w[k] = Math.abs(d) < s ? want[i] : w[k] + Math.sign(d) * s; });
      const turn = 1 - Math.pow(1 - Math.min(1, Math.max(0, (t - spin0) / 3)), 3); U.uG.value = -this.home.lon * rad - (1 - turn) * 3.6 + Math.sin((t - spin0) * .35) * .10 * turn; yaw = lerpA(yaw, Math.sin(t * .55) * .42, Math.min(1, dt * 3)); U.uYaw.value = yaw;
      const [x, y, z] = at(this.home.lat, this.home.lon, .93), a = U.uG.value, c = Math.cos(a), s = Math.sin(a), X = c * x + s * z, Z = c * z - s * x, c2 = Math.cos(.52), s2 = Math.sin(.52); tv.set(X, c2 * y - s2 * Z, s2 * y + c2 * Z).multiplyScalar(R); bea.position.copy(tv); bea.lookAt(tv.clone().multiplyScalar(2).applyMatrix4(G.matrixWorld)); bea.visible = w.x > .02;
      const o = Math.max(0, w.x * 1.6 - .6) * turn * (1 - U.uEnd.value); rings.forEach((m, i) => { const p = (t * .5 + i / 3) % 1; m.scale.setScalar(.08 + p * .75); m.material.opacity = o * (1 - p) * .9; }); beam.material.opacity = o * .55; dot.material.opacity = o;
    },
  };
}
