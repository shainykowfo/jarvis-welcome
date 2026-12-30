// The machine: real metal parts. They assemble into the reactor, ignition blows them apart, and the same parts become orbits around the sphere.
import * as THREE from 'three';
const TAU = Math.PI * 2, F1 = x => x.toFixed(3);
export const LOCK = k => .55 + k * .25;                      // when coil k locks in: make_sound.py uses the same seconds
/* metal without environment maps: light from the core, a cold rim light and two softbox strips in the reflection */
const METAL = `uniform float uWarm,uGlow,uFade;varying vec3 N,P;varying vec2 q;varying float em,cz;
vec3 metal(vec3 base,vec3 core,float rough,float grain){vec3 n=normalize(N),v=normalize(cameraPosition-P),l=core-P;float d=length(l);l/=d;vec3 r=reflect(-v,n),lit=mix(vec3(.42,.78,1.),vec3(1.,.50,.14),uWarm);
 float df=max(dot(n,l),0.),sp=pow(max(dot(r,l),0.),mix(60.,14.,rough)),fr=pow(1.-max(dot(n,v),0.),4.);float bar=smoothstep(.55,.75,r.y)*smoothstep(1.,.8,r.y)+.5*smoothstep(.35,.42,-r.x)*smoothstep(.62,.5,-r.x);
 return base*(.05+lit*(df*1.5*uGlow/(1.+d*d*.10)))+lit*sp*uGlow*1.6/(1.+d*d*.05)+mix(vec3(.55,.75,.95),vec3(1.,.75,.5),uWarm*.6)*(bar*.30+fr*.42)*grain;}`;
export function rig(R, CORE, IGN, rnd) {
  const U = { uT: { value: 0 }, uWarm: { value: 0 }, uGlow: { value: 0 }, uFade: { value: 1 }, uEnd: { value: 0 }, uV: { value: 0 }, uIgn: { value: IGN }, uC: { value: CORE } }, g = new THREE.Group();

  /* 1. segments: three rings of the hull, the blast, three orbits */
  const PER = 150, N = PER * 3, a = new Float32Array(N * 4), b = new Float32Array(N * 4), r0 = [.93, 1.36, 1.92], r1 = [R * 1.24, R * 1.335, R * 1.45];
  for (let i = 0; i < N; i++) { const k = i / PER | 0, j = i % PER; a.set([k, j / PER * TAU, rnd(), j % 15 ? 0 : 1], i * 4); const u = rnd() * TAU, z = rnd() * 2 - 1, s = Math.sqrt(1 - z * z); b.set([s * Math.cos(u), s * Math.sin(u), z, rnd()], i * 4); }
  const box = new THREE.BoxGeometry(1, 1, 1), geo = new THREE.InstancedBufferGeometry(); geo.index = box.index; geo.setAttribute('position', box.attributes.position); geo.setAttribute('normal', box.attributes.normal); geo.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4)); geo.setAttribute('b', new THREE.InstancedBufferAttribute(b, 4)); geo.instanceCount = N;
  const vs = `uniform float uT,uIgn,uEnd,uV;uniform vec3 uC;attribute vec4 a,b;varying vec3 N,P;varying vec2 q;varying float em,cz;
    mat3 rot(vec3 x,float s){float c=cos(s),n=sin(s),o=1.-c;return mat3(o*x.x*x.x+c,o*x.x*x.y+x.z*n,o*x.z*x.x-x.y*n,o*x.x*x.y-x.z*n,o*x.y*x.y+c,o*x.y*x.z+x.x*n,o*x.z*x.x+x.y*n,o*x.y*x.z-x.x*n,o*x.z*x.z+c);}
    float eo(float x){return 1.-pow(1.-clamp(x,0.,1.),4.);}float ss(float x){x=clamp(x,0.,1.);return x*x*(3.-2.*x);}
    void main(){float k=a.x,sd=a.z,big=a.w,dirn=k==1.?-1.:1.;
      float in0=.15+k*.55+sd*.75,ka=eo((uT-in0)/1.1),lock=exp(-max(uT-in0-.75,0.)*5.)*step(in0+.75,uT);
      float kb=clamp((uT-uIgn-sd*.22)/2.9,0.,1.),u=1.-pow(1.-kb,2.6),set=ss((kb-.35)/.65),e=uEnd*uEnd*(3.-2.*uEnd);
      float an=a.y+dirn*uT*mix(.10+.05*k,.12+.03*k,set)+(1.-ka)*dirn*(2.2+sd*2.)+dirn*.9*pow(clamp(uT/uIgn,0.,1.),5.)*(1.-set);
      vec3 ra=vec3(cos(an),sin(an),0.),ta=vec3(-sin(an),cos(an),0.),nz=vec3(0.,0.,1.);
      float ra0=k==0.?${F1(r0[0])}:k==1.?${F1(r0[1])}:${F1(r0[2])},ra1=k==0.?${F1(r1[0])}:k==1.?${F1(r1[1])}:${F1(r1[2])};
      vec3 s1=ra*(ra0+lock*.05)+nz*(-.10+.07*k),fa=b.xyz*vec3(9.,6.,3.)*(.7+b.w)+vec3(0.,0.,2.5);
      mat3 T=rot(vec3(0.,0.,1.),.42-k*.46)*rot(vec3(1.,0.,0.),1.5708-.30-k*.20);vec3 r2=T*ra,t2=T*ta,n2=T*nz,s2=r2*ra1*(1.+uV*.015*sin(an*8.+uT*6.));
      vec3 p0=mix(fa,s1,ka),bl=normalize(ra+b.xyz*.55)*(9.+7.*b.w),p=mix(mix(p0,bl,u),mix(bl,s2,u),u);
      float tum=(1.-ka)*(4.+5.*sd)+sin(3.14159*u)*(5.+6.*sd);mat3 W=rot(normalize(b.xyz+.01),tum);
      vec3 X=W*normalize(mix(ta,t2,set)),Y=W*normalize(mix(ra,r2,set)),Z=normalize(cross(X,Y));Y=cross(Z,X);
      vec3 z0=vec3(6.2832*ra0/${PER}.*.78,.050+.055*big,.085+.05*big),z1=vec3(big>.5?.42:.120,.075+.07*big,.11+.06*big),z=mix(z0,z1,u)*(1.-e)*smoothstep(0.,.12,ka);
      p*=1.-e;p=rot(vec3(0.,1.,0.),e*4.)*p;vec3 w=uC+p+X*position.x*z.x+Y*position.y*z.y+Z*position.z*z.z;N=X*normal.x+Y*normal.y+Z*normal.z;P=w;q=position.xy*2.;
      em=(big*.9+lock*1.6+.35*step(.86,sd))*step(.5,normal.z+abs(normal.y))+pow(sin(3.14159*u),2.)*1.6;vec4 c=viewMatrix*vec4(uC,1.),m=viewMatrix*vec4(w,1.),o=viewMatrix*vec4(uC+p,1.);cz=o.z-c.z;gl_Position=projectionMatrix*m;}`;
  const fs = side => METAL + `uniform vec3 uC;void main(){${side ? 'if(cz<0.)discard;' : 'if(cz>=0.)discard;'}float ln=smoothstep(.80,.92,abs(q.y))*.5;vec3 c=metal(mix(vec3(.30,.36,.42),vec3(.17,.105,.06),uWarm),uC,.4,1.-ln);c+=mix(vec3(.30,.72,1.),vec3(1.,.58,.18),uWarm)*em*(1.-smoothstep(.2,.62,abs(q.y)))*1.5+vec3(1.,.42,.10)*uWarm*smoothstep(.70,.95,max(abs(q.y),abs(q.x)))*.26;gl_FragColor=vec4(c,uFade);}`;
  const seg = side => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: vs, fragmentShader: fs(side), transparent: true })); m.frustumCulled = false; m.renderOrder = side ? 7 : -.5; g.add(m); return m; }; seg(0); seg(1);

  /* 2. ten copper coils fly in one by one and lock with a click */
  const A0 = .07, A1 = TAU / 10 - .07, sh = new THREE.Shape(); sh.absarc(0, 0, .765, A0, A1, false); sh.absarc(0, 0, .50, A1, A0, true); sh.closePath();
  const cg = new THREE.ExtrudeGeometry(sh, { depth: .20, bevelEnabled: true, bevelSize: .014, bevelThickness: .014, bevelSegments: 2, curveSegments: 14 }); cg.translate(0, 0, -.235);
  const coils = [...Array(10)].map((_, k) => { const m = new THREE.Mesh(cg, new THREE.ShaderMaterial({ transparent: true, blending: THREE.NoBlending, uniforms: { ...U, uL: { value: 0 } }, vertexShader: 'varying vec3 N,P,o;varying vec2 q;varying float em,cz;void main(){o=position;q=vec2(0.);em=0.;cz=0.;N=mat3(modelMatrix)*normal;P=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}',
    fragmentShader: METAL.replace('varying float em,cz;', 'varying float em,cz;varying vec3 o;uniform float uL;uniform vec3 uC;') + `void main(){float r=length(o.xy),w=smoothstep(.535,.55,r)*smoothstep(.735,.72,r),s=.5+.5*sin(atan(o.y,o.x)*170.);vec3 b=mix(vec3(.26,.31,.37),vec3(.62,.27,.10)*(.45+.75*s),w);vec3 c=metal(b,uC+vec3(0.,0.,.35),.55,mix(1.,.3+.7*s,w));c+=vec3(.30,.72,1.)*uL*(.10+.55*pow(s,3.)*w);gl_FragColor=vec4(c,1.);}` })); m.renderOrder = -.4; m.userData = { a: k / 10 * TAU, dir: [Math.cos((k + .5) / 10 * TAU), Math.sin((k + .5) / 10 * TAU)] }; g.add(m); return m; });

  /* 3. back plate: grooves and spokes show only where light falls */
  const plate = new THREE.Mesh(new THREE.CircleGeometry(3.1, 128), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uB: { value: 0 } }, vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float uT,uGlow,uFade,uB;varying vec2 p;float gr(float x,float w){float f=fwidth(x);return smoothstep(w+f,w,abs(fract(x)-.5));}
    void main(){float r=length(p),an=atan(p.y,p.x),k=an*1.59155,sec=abs(fract(k*2.)-.5);float gv=gr(r*5.2,.045)*.7+gr(r*31.,.12)*.12*step(1.05,r),sp=smoothstep(.03,.0,(sec-.02)*r)*step(.85,r)*step(r,2.6),bolt=smoothstep(.035,.02,length(vec2((fract(k*3.)-.5)*r/1.59155/3.*1.,r-2.18)));
    float br=.55+.45*pow(abs(cos(an*2.+.6)),6.),lit=uGlow*(1.5*exp(-pow((r-.62)*2.2,2.))+.55*exp(-r*.75));vec3 c=vec3(.30,.56,.78)*lit*(.20*br+gv*.85+sp*.8+bolt*1.4);float cut=smoothstep(uB*3.6-.5,uB*3.6,r);float ed=exp(-pow((r-uB*3.6)*5.,2.))*step(.001,uB);
    gl_FragColor=vec4((c*cut+vec3(.5,.85,1.)*ed*1.4)*smoothstep(3.1,2.5,r),1.);}`, blending: THREE.AdditiveBlending })); plate.position.z = -.32; plate.renderOrder = -.8; g.add(plate);

  /* 4. core lens: rayed glass that fills with light towards ignition */
  const lens = new THREE.Mesh(new THREE.CircleGeometry(.50, 96), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, uO: { value: 0 }, uP: { value: 0 } }, vertexShader: 'varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform float uT,uO,uP;varying vec2 p;void main(){float r=length(p),an=atan(p.y,p.x);float ray=pow(.5+.5*sin(an*12.+uT*1.3),5.)*.5+pow(.5+.5*sin(an*30.-uT*2.1),9.)*.35,ring=exp(-pow((r-.93)*26.,2.))+.55*exp(-pow((r-.62)*34.,2.))+.4*exp(-pow((r-.36)*38.,2.));float tri=0.;for(int i=0;i<3;i++){float a=float(i)*2.0944+1.5708;tri=max(tri,dot(p,vec2(cos(a),-sin(a))));}float tr=exp(-pow((tri-.30)*30.,2.))*step(r,.66);
    float core=exp(-r*r*mix(34.,3.5,uP*uP))*(.5+3.2*uP*uP);gl_FragColor=vec4((vec3(.34,.72,1.)*(ray*(1.-r)*(.35+uP)+ring*.75+tr*.55)+vec3(.75,.92,1.)*core)*uO*smoothstep(1.,.96,r),1.);}` })); lens.renderOrder = 2; g.add(lens);
  coils.forEach(m => m.position.copy(CORE)); [plate, lens].forEach(m => { m.position.x += CORE.x; m.position.y += CORE.y; m.position.z += CORE.z; });
  const eo = x => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
  return { g, U, coils, tick(t, warm, voice, end, bob, shy) {
    U.uT.value = t; U.uWarm.value = warm; U.uV.value = voice; U.uEnd.value = end; const p = Math.min(1, t / IGN), up = coils.reduce((s, _, k) => s + (t > LOCK(k) ? Math.exp(-(t - LOCK(k)) * 6) * .5 + .1 : 0), 0);
    U.uGlow.value = t < IGN ? .15 + up * .62 + 1.1 * p ** 14 : .55 + voice * .5 + 3 * Math.exp(-(t - IGN) * 3); U.uFade.value = 1 - .72 * shy; g.position.y = bob;
    const gone = Math.min(1, Math.max(0, (t - IGN) / .55)), boot = t < IGN + .6; coils.forEach((m, k) => { m.visible = boot; if (!boot) return; const q = (t - LOCK(k) + .55) / .55, e = eo(q), hit = t > LOCK(k) ? Math.exp(-(t - LOCK(k)) * 9) : 0, [dx, dy] = m.userData.dir, far = (1 - e), out = gone * gone * 9; m.visible = q > 0;
      m.position.set(CORE.x + dx * (far * 2.4 + out), CORE.y + dy * (far * 2.4 + out), CORE.z + far * 3.4 - hit * .05 + out * .6); m.rotation.set(far * 2.2 + gone * 5 * dy, far * -1.7 + gone * 4 * dx, m.userData.a + far * 1.2); m.scale.setScalar(1 - .55 * gone); m.material.uniforms.uL.value = t > LOCK(k) ? .16 + hit * 1.7 + 1.0 * p ** 14 : 0; });
    plate.visible = lens.visible = boot || t < IGN + 1; plate.material.uniforms.uB.value = Math.min(1, Math.max(0, (t - IGN) / .7)); lens.material.uniforms.uP.value = .12 + .30 * p + .58 * p ** 12; lens.material.uniforms.uO.value = Math.min(1, Math.max(0, (t - .2) / .7)) * (1 - gone); lens.scale.setScalar(.8 + .2 * eo((t - .2) / .8) + gone * 6);
  } };
}
