// The greeting made of sparks: the blast folds into words, a swirl takes them in, and the sphere is born from it.
import * as THREE from 'three';
const TAU = Math.PI * 2;
export function title(R, CORE, rnd) {
  const N = 26000, W = 2048, H = 512, g = new THREE.Group(), tgt = new Float32Array(N * 3), dir = new Float32Array(N * 4); let ready = false;
  for (let i = 0; i < N; i++) { const z = rnd() * 2 - 1, a = rnd() * TAU, s = Math.sqrt(1 - z * z); dir.set([s * Math.cos(a), s * Math.sin(a), z, rnd()], i * 4); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(tgt, 3)); geo.setAttribute('d', new THREE.BufferAttribute(dir, 4));
  const U = { t: { value: 0 }, a: { value: 0 }, z: { value: 9 }, px: { value: 1 }, beat: { value: 0 }, C: { value: CORE }, map: { value: null }, wd: { value: 16 } }, add = { uniforms: U, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending };
  const pts = new THREE.Points(geo, new THREE.ShaderMaterial({ ...add, vertexShader: `uniform float t,a,z,px,beat;uniform vec3 C;attribute vec4 d;varying vec3 c;varying float k;
    void main(){float s=d.w,s2=fract(s*57.),i=clamp((t-a-s2*.35)/1.15,0.,1.),e=1.-pow(1.-i,3.6),o=clamp((t-z-s*.75)/1.55,0.,1.),q=o*o*(3.-2.*o);
      vec3 b=C+d.xyz*(5.+8.*s2)*(1.-pow(1.-min(i*1.6,1.),3.)),T=position+C;T+=.030*vec3(sin(t*2.+s*70.),cos(t*1.7+s*90.),sin(t*1.3+s*50.));T.z+=beat*(s2-.5)*1.1;T.xy+=beat*(d.xy)*.05;
      vec3 p=mix(b,T,e*e*(3.-2.*e));vec3 l=p-C;float r=length(l.xz),an=atan(l.z,l.x)+q*(4.5+3.*s)+q*q*3.;float R1=${R.toFixed(2)}*(.86+.14*s2);vec3 S=d.xyz*R1;float rr=mix(r,length(S.xz),q)+sin(3.14159*q)*(1.5+3.*s2);vec3 sw=C+vec3(cos(an)*rr,mix(l.y,S.y,q),sin(an)*rr);p=mix(p,sw,smoothstep(0.,.12,o));
      vec4 w=modelViewMatrix*vec4(p,1.);float fl=1.-e,hot=.5+.5*sin(t*(3.+6.*s)+s*80.);k=smoothstep(0.,.06,i)*(1.-smoothstep(.80,1.,o))*(.12+.42*hot*hot+fl*.75+beat*.30);c=mix(mix(vec3(1.,.72,.36),vec3(1.,.86,.62),s2),vec3(1.,.36,.06),clamp(fl*.8+q*.7,0.,1.));c=mix(c,vec3(.45,.8,1.),step(.93,s2)*.8);
      gl_PointSize=clamp(px*(1.15+1.5*s2*s2+fl*1.4+q*.8)*24./-w.z,1.,9.);gl_Position=projectionMatrix*w;}`, fragmentShader: 'varying vec3 c;varying float k;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c*k*smoothstep(1.,.15,r),1.);}' })); pts.frustumCulled = false; pts.renderOrder = 8; g.add(pts);
  /* the letters themselves show inside the cloud, and a glint runs over them */
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const tx = new THREE.CanvasTexture(cv); tx.anisotropy = 8; U.map.value = tx;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1, H / W), new THREE.ShaderMaterial({ ...add, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D map;uniform float t,a,z,beat;varying vec2 v;void main(){float m=texture2D(map,v).r,i=smoothstep(a+.75+v.x*.35,a+1.35+v.x*.35,t),o=1.-smoothstep(z-.05+v.x*.35,z+.35+v.x*.35,t),sw=exp(-pow((v.x-(t-a-1.2)*.75)*7.,2.));vec3 c=mix(vec3(1.,.50,.14),vec3(1.,.90,.70),smoothstep(.36,.72,v.y));gl_FragColor=vec4(c*m*i*o*(.34+sw*.9+beat*.25),1.);}` })); face.renderOrder = 8; face.position.copy(CORE); g.add(face); g.visible = false;
  return { g, U,
    set(text, small, width) {
      const q = cv.getContext('2d', { willReadFrequently: true }); q.fillStyle = '#000'; q.fillRect(0, 0, W, H); q.fillStyle = '#fff'; q.textAlign = 'center'; q.textBaseline = 'middle'; let f = 230; do { f -= 4; q.font = `300 ${f}px G`; q.letterSpacing = -f * .03 + 'px'; } while (q.measureText(text).width > W * .96); q.fillText(text, W / 2, H * .43);
      const im = q.getImageData(0, 0, W, H).data, on = []; for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (im[(y * W + x) * 4] > 130) on.push(x, y); const s = width / W;
      for (let i = 0; i < N; i++) { const k = (rnd() * on.length / 2 | 0) * 2; tgt.set([(on[k] + rnd() * 2 - W / 2) * s, (H / 2 - on[k + 1] - rnd() * 2) * s, (rnd() - .5) * .22], i * 3); }
      if (small) { q.font = '340 46px G'; q.letterSpacing = '1px'; q.globalAlpha = .62; q.fillText(small, W / 2, H * .43 + f * .92); q.globalAlpha = 1; } tx.needsUpdate = true; geo.attributes.position.needsUpdate = true; face.scale.setScalar(width); ready = true;
    },
    tick(t, a, z, beat, px, cam) { U.t.value = t; U.a.value = a; U.z.value = z; U.beat.value = beat; U.px.value = px; g.visible = ready && t > a && t < z + 2.6; face.visible = t < z + 1; },
  };
}
