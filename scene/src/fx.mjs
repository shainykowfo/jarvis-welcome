// The second layer: plasma in the core, a hexagon shield, three streams of particles and the film look.
import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
const NOISE = `float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*ns(p);p=p*2.03+7.1;a*=.5;}return s;}`;
/* rays from the core and the horizontal lens streak: computed at quarter size, the film pass mixes them in */
class Rays extends Pass {
  constructor(w, h) { super(); this.needsSwap = false; const o = { type: THREE.HalfFloatType, depthBuffer: false }; this.a = new THREE.WebGLRenderTarget(w >> 2, h >> 2, o); this.b = new THREE.WebGLRenderTarget(w >> 2, h >> 2, o);
    const vs = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
    this.pick = new THREE.ShaderMaterial({ uniforms: { m: { value: null } }, vertexShader: vs, fragmentShader: 'uniform sampler2D m;varying vec2 u;void main(){vec3 c=min(texture2D(m,u).rgb,vec3(6.));float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.55,1.5,l),1.);}' });
    this.blur = new THREE.ShaderMaterial({ uniforms: { m: { value: this.a.texture }, c0: { value: new THREE.Vector2(.5, .5) }, ray: { value: 0 }, streak: { value: 0 } }, vertexShader: vs, fragmentShader: `uniform sampler2D m;uniform vec2 c0;uniform float ray,streak;varying vec2 u;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){vec3 r=vec3(0.),s=vec3(0.);float j=h(u),w=1.;vec2 d=(c0-u)*.62/22.;vec2 p=u+d*j;for(int i=0;i<22;i++){r+=texture2D(m,p).rgb*w;w*=.925;p+=d;}for(int i=-9;i<=9;i++){float x=(float(i)+j-.5)*.020;s+=texture2D(m,u+vec2(x,0.)).rgb*exp(-abs(x)*13.);}gl_FragColor=vec4(r/11.*ray+s/9.*streak*vec3(.45,.75,1.3),1.);}` });
    this.q = new FullScreenQuad(); }
  render(rd, wb, rb) { const t = rd.getRenderTarget(); this.pick.uniforms.m.value = rb.texture; this.q.material = this.pick; rd.setRenderTarget(this.a); this.q.render(rd); this.q.material = this.blur; rd.setRenderTarget(this.b); this.q.render(rd); rd.setRenderTarget(t); }
}
export function fx(R, rnd, pw, ph) {
  const g = new THREE.Group(), add = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }, U = { t: { value: 0 }, a: { value: 0 }, v: { value: 0 }, m: { value: 0 } };
  /* plasma: curls drawn to the centre; the voice fans them */
  const plasma = new THREE.Mesh(new THREE.PlaneGeometry(R * 1.5, R * 1.5), new THREE.ShaderMaterial({ ...add, uniforms: U, vertexShader: 'varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float t,a,v,m;varying vec2 q;${NOISE}
    void main(){float r=length(q);if(r>1.)discard;float s=2.4/(r+.35)+t*.35,c=cos(s),n=sin(s);vec2 p=mat2(c,-n,n,c)*q;float f=fbm(vec3(p*3.2,t*.28)),w=fbm(vec3(p*5.5+f*2.,t*.42+4.));
    float rim=smoothstep(1.,.15,r),vein=pow(1.-abs(2.*w-1.),7.);float e=(vein*1.1+pow(f,3.)*.8)*rim*rim*(.55+v*1.5);
    vec3 col=mix(vec3(1.,.30,.05),vec3(1.,.78,.40),vein);col=mix(col,vec3(.30,.66,1.),smoothstep(.55,.95,r)*smoothstep(.45,.7,f)*.9);gl_FragColor=vec4(col*e*a*(1.-.92*m)*.62,1.);}` })); plasma.renderOrder = 2; g.add(plasma);
  /* shield: hexagons light up where a wave passes */
  const shield = new THREE.Mesh(new THREE.IcosahedronGeometry(R * 1.10, 24), new THREE.ShaderMaterial({ ...add, uniforms: { ...U, hit: { value: 0 } }, vertexShader: 'varying vec3 p,n,w;void main(){p=normalize(position);n=normalize(normalMatrix*normal);vec4 k=modelViewMatrix*vec4(position,1.);w=normalize(-k.xyz);gl_Position=projectionMatrix*k;}',
    fragmentShader: `uniform float t,a,v,m,hit;varying vec3 p,n,w;float hex(vec2 u){u=abs(u);return max(dot(u,normalize(vec2(1.,1.7320508))),u.x);}
    void main(){vec2 u=vec2(atan(p.z,p.x)*5.7295,asin(clamp(p.y,-1.,1.))*6.4);vec2 s=vec2(1.,1.7320508),A=mod(u,s)-s*.5,B=mod(u-s*.5,s)-s*.5,c=dot(A,A)<dot(B,B)?A:B,id=u-c;float d=.5-hex(c),fw=fwidth(d);
    float line=1.-smoothstep(.02,.02+fw*1.6,d),face=clamp(dot(n,w),0.,1.),fr=pow(1.-face,2.6)*step(0.,dot(n,w));float k=fract(sin(dot(floor(id*3.),vec2(12.99,78.23)))*43758.5),wave=exp(-pow((p.y+1.1-mod(t*.55,3.4))*4.2,2.)),burst=exp(-pow((hit*2.6-(1.-p.y))*3.5,2.))*step(.001,hit);
    float cell=smoothstep(.93,1.,sin(t*(.5+k)+k*40.))*smoothstep(0.,.3,d);float e=(line*(fr*.95+wave*.42*(.3+fr)+burst*1.3)+cell*fr*.8)*(1.-smoothstep(.86,.97,abs(p.y)));
    gl_FragColor=vec4(mix(vec3(.26,.62,1.),vec3(1.,.55,.18),clamp(wave+k*.35,0.,1.))*e*a*(.34+v*.35),1.);}` })); shield.renderOrder = 4; g.add(shield);
  /* three orbits: particles flow at different speeds and leave tails */
  const N = 2400, a0 = new Float32Array(N * 4), pos = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const o = i % 3, c = Math.floor(rnd() * 5) / 5; a0.set([o, (c + Math.pow(rnd(), 2.2) * .17) % 1, (rnd() + rnd() - 1), rnd()], i * 4); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('q', new THREE.BufferAttribute(a0, 4)); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), R * 3);
  const flow = new THREE.Points(geo, new THREE.ShaderMaterial({ ...add, uniforms: { ...U, px: { value: 1 } }, vertexShader: `uniform float t,a,v,px;attribute vec4 q;varying vec3 c;varying float k;mat3 rx(float s){float c=cos(s),n=sin(s);return mat3(1,0,0,0,c,n,0,-n,c);}mat3 rz(float s){float c=cos(s),n=sin(s);return mat3(c,n,0,-n,c,0,0,0,1);}
    void main(){float o=q.x,an=(q.y+t*(.045+.02*o)*(o==1.?-1.:1.))*6.2832,r=${(R * 1.42).toFixed(3)}+o*.34+q.z*(.05+.10*q.w);vec3 p=vec3(cos(an)*r,q.z*.06+sin(an*3.+t)*.05,sin(an)*r);p=rz(.55-o*.62)*rx(.32+o*.21)*p;c=o==0.?vec3(1.,.62,.24):o==1.?vec3(.34,.72,1.):vec3(1.,.32,.20);
    vec4 w=modelViewMatrix*vec4(p,1.);float z=(w.z-(modelViewMatrix*vec4(0.,0.,0.,1.)).z);k=a*(.35+.65*smoothstep(-5.,5.,z))*(.4+.6*q.w)*(1.+v);float hide=step(z,0.)*step(length(w.xy-(modelViewMatrix*vec4(0.,0.,0.,1.)).xy),${(R * .98).toFixed(3)});k*=1.-.8*hide;gl_PointSize=px*(2.1+4.2*q.w*q.w)*20./-w.z;gl_Position=projectionMatrix*w;}`,
    fragmentShader: 'varying vec3 c;varying float k;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c*k*exp(-r*r*3.2)*1.5,1.);}' })); flow.renderOrder = 6; g.add(flow);
  /* gathering: sparks from the whole room swirl into the reactor as it lights up */
  const NI = 1500, ip = new Float32Array(NI * 3), iq = new Float32Array(NI * 4); for (let i = 0; i < NI; i++) iq.set([rnd() * 6.2832, 2.2 + rnd() * 4.5, rnd(), rnd() - .5], i * 4);
  const ig = new THREE.BufferGeometry(); ig.setAttribute('position', new THREE.BufferAttribute(ip, 3)); ig.setAttribute('q', new THREE.BufferAttribute(iq, 4)); ig.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 9);
  const pull = new THREE.Points(ig, new THREE.ShaderMaterial({ ...add, uniforms: { t: U.t, px: { value: 1 }, ign: { value: 2.6 } }, vertexShader: `uniform float t,px,ign;attribute vec4 q;varying float k;void main(){float sc=ign/2.6,s=(.15+q.z*1.35)*sc,l=1.05*sc,u=clamp((t-s)/l,0.,1.),e=u*u*u,r=mix(q.y,.42,e),a=q.x+e*2.6+t*.15;vec3 p=vec3(cos(a)*r,sin(a)*r,q.w*2.4*(1.-e));
    k=smoothstep(0.,.25,u)*(1.-smoothstep(.93,1.,u))*(.35+.65*fract(q.z*17.))*step(t,ign);vec4 w=modelViewMatrix*vec4(p,1.);gl_PointSize=clamp(px*(1.6+3.*fract(q.z*31.))*(1.+e)*5./-w.z,1.,14.);gl_Position=projectionMatrix*w;}`,
    fragmentShader: 'varying float k;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(mix(vec3(.30,.66,1.),vec3(.9,.97,1.),exp(-r*r*9.))*k*exp(-r*r*3.)*1.3,1.);}' })); pull.renderOrder = 3; g.add(pull);
  /* film: shock wave at ignition, colour fringe at the edges, cold shadows and warm light, grain */
  const film = new ShaderPass({ uniforms: { tDiffuse: { value: null }, t: { value: 0 }, hit: { value: 0 }, warm: { value: 0 }, asp: { value: 1 }, c0: { value: new THREE.Vector2(.5, .5) }, rays: { value: null }, flash: { value: 0 }, shake: { value: new THREE.Vector2() } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `uniform sampler2D tDiffuse,rays;uniform vec2 shake;uniform float t,hit,warm,asp,flash;uniform vec2 c0;varying vec2 u;void main(){vec2 d=u+shake-c0;d.x*=asp;float r=length(d),w=0.;if(hit>0.&&hit<1.){float q=(r-hit*1.7)*7.;w=exp(-q*q)*q*(1.-hit);}
    vec2 dir=d/(r+1e-4);dir.x/=asp;vec2 p=u+shake-dir*w*.055,ca=dir*(.0009*r*r+abs(w)*.006);vec3 c=vec3(texture2D(tDiffuse,p+ca).r,texture2D(tDiffuse,p).g,texture2D(tDiffuse,p-ca).b);
    c+=texture2D(rays,p).rgb;if(flash>.001){float a=atan(d.y,d.x),k=.75+.25*sin(a*14.+sin(a*5.)*2.)*smoothstep(.12,.7,r);c=min(c,vec3(1.6))+vec3(.72,.90,1.)*flash*(1.5*exp(-r*r*9./(.25+flash))+.6*k*exp(-r*2.0));c=mix(c,1.-exp(-c*1.15),smoothstep(0.,.5,flash));}float l=dot(c,vec3(.3,.6,.1));c+=vec3(-.002,.0025,.006)*(1.-smoothstep(0.,.25,l))*warm;c=mix(vec3(l),c,1.12);float n=fract(sin(dot(u*vec2(917.,613.)+fract(t)*31.,vec2(12.9898,78.233)))*43758.5453);c*=1.+(n-.5)*.045;gl_FragColor=vec4(max(c,0.),1.);}` });
  const rays = new Rays(pw, ph); film.uniforms.rays.value = rays.b.texture;
  return { g, film, rays, tick(t, warm, off, voice, morphed, cam, px, ign, born) {
    U.t.value = t; U.a.value = warm * off; U.v.value = voice; U.m.value = morphed; plasma.quaternion.copy(cam.quaternion); shield.rotation.y = t * .05; flow.material.uniforms.px.value = pull.material.uniforms.px.value = px; pull.visible = t < ign; pull.material.uniforms.ign.value = ign;
    const wave = s => { const h = Math.max(0, Math.min(1, (t - s) / 1.5)); return h < 1 ? h : 0; }; shield.material.uniforms.hit.value = wave(born + 1.7); film.uniforms.flash.value = Math.exp(-Math.abs(t - ign - .03) * (t < ign + .03 ? 15 : 6.5)); film.uniforms.hit.value = wave(ign) || wave(born + 1.7) * .999; const q = t > ign ? Math.exp(-(t - ign) * 3.4) * .012 : t > ign * .6 ? (t / ign - .6) ** 2 * .006 : 0; film.uniforms.shake.value.set(Math.sin(t * 61) * q, Math.sin(t * 47 + 1) * q); film.uniforms.t.value = t; film.uniforms.warm.value = warm; } };
}
