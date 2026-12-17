// Weapons that sit in a jointed hand. Built along +Y with the grip centre at the origin; y up = blade / spear head.
// figure.hold = [{ hand:'R', type:'sword'|'saber'|'greatsword'|'spear'|'dagger'|'fan'|'staff', two:true, sheath:false, color, trail:'#hex', len }]
// two:true also puts the other hand on the shaft (it follows every movement).
import * as THREE from 'three';

const std = (o) => new THREE.MeshStandardMaterial(o);
const M = {};
const mat = (k) => (M[k] ||= { steel: std({ color: '#c9ced6', roughness: .28, metalness: .75, emissive: '#39404a', emissiveIntensity: .35 }), dark: std({ color: '#2b2c31', roughness: .38, metalness: .6, emissive: '#111216', emissiveIntensity: .5 }),
  iron: std({ color: '#55575c', roughness: .5, metalness: .6 }), grip: std({ color: '#2a211c', roughness: .85 }), wood: std({ color: '#4a3223', roughness: .75 }), gold: std({ color: '#b8923e', roughness: .35, metalness: .7 }), red: std({ color: '#8c1424', roughness: .8 }) }[k]);

// a blade: diamond section, tapering to a point, optional curve (metres at the tip)
function blade(L, w, th, o = {}) {
  const n = 18, P = [], I = [], y0 = o.y0 || 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n, k = t < .84 ? 1 - .22 * t : (1 - .185) * Math.max(0, (1 - t) / .16) ** (o.curve ? .75 : .9), c = (o.curve || 0) * t * t, wd = w * k * (o.curve ? 1 + .25 * t * (1 - t) * 4 * .4 : 1);
    for (const [a, b] of [[-.5, 0], [0, .5], [.5, 0], [0, -.5]]) P.push(a * wd + c, y0 + t * L, b * th * Math.max(.15, k));
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const a = i * 4 + j, b = i * 4 + (j + 1) % 4, c = a + 4, d = b + 4; I.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const f = g.toNonIndexed(); f.computeVertexNormals(); return f;
}
const cyl = (r, L, y, m, r2 = r) => { const a = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, L, 14), m); a.position.y = y; return a; };

export function makeWeapon(o) {
  const g = new THREE.Group(), add = (...m) => m.forEach((x) => g.add(x)), B = (geo, m) => new THREE.Mesh(geo, m), steel = o.color ? std({ color: o.color, roughness: .3, metalness: .7, emissive: o.color, emissiveIntensity: .18 }) : mat('steel');
  let tip = 1, base = .1;
  if (o.type === 'saber') { const L = o.len || .78; add(B(blade(L, .042, .009, { y0: .11, curve: -.12 }), steel), cyl(.014, .22, 0, mat('grip')), cyl(.034, .012, .108, mat('iron')), cyl(.017, .02, -.115, mat('iron'))); tip = L + .11; }
  else if (o.type === 'greatsword') { const L = o.len || 1.25; add(B(blade(L, .13, .02, { y0: .2 }), steel), cyl(.018, .38, 0, mat('grip')), cyl(.026, .04, -.2, mat('iron'))); const q = B(new THREE.BoxGeometry(.28, .035, .05), mat('iron')); q.position.y = .195; add(q); tip = L + .2; }
  else if (o.type === 'spear') { const L = o.len || 2.1; add(cyl(.0135, L, L * .14, o.shaft ? std({ color: o.shaft, roughness: .6 }) : mat('wood')), B(blade(.30, .052, .016, { y0: L * .64 }), steel), cyl(.018, .07, L * .64 - .02, mat('iron'), .013));
    const t = B(new THREE.ConeGeometry(.034, .13, 10, 1, true), o.tassel ? std({ color: o.tassel, roughness: .85, side: 2 }) : mat('red')); t.position.y = L * .64 - .10; add(t); tip = L * .64 + .3; base = L * .6; }
  else if (o.type === 'staff') { const L = o.len || 1.8; add(cyl(.016, L, L * .1, mat('wood'))); tip = L * .6; base = -L * .4; }
  else if (o.type === 'dagger') { const L = o.len || .22; add(B(blade(L, .028, .008, { y0: .06 }), steel), cyl(.011, .11, 0, mat('grip')), cyl(.02, .01, .058, mat('iron'))); tip = L + .06; }
  else { const L = o.len || .80; const q = B(new THREE.BoxGeometry(.105, .02, .03), mat(o.guard || 'iron')); q.position.y = .108; add(B(blade(L, .036, .009, { y0: .115 }), steel), cyl(.0135, .20, 0, mat('grip')), q, cyl(.018, .026, -.112, mat(o.guard || 'iron'))); tip = L + .115; }
  g.userData = { tip, base, two: o.type === 'spear' ? (o.grip2 ?? -.42) : (o.grip2 ?? -.13) };
  g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; } });
  return g;
}

// ink line for a weapon: every part gets a slightly blown-up black shell
const ink = new THREE.MeshBasicMaterial({ color: '#08080b', side: THREE.BackSide });
function inkShell(g) { const list = []; g.traverse((m) => { if (m.isMesh) list.push(m); }); for (const m of list) { const s = new THREE.Mesh(m.geometry, ink.clone()); s.material.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(normal) * .0022;'); }; m.geometry.computeVertexNormals?.(); s.raycast = () => {}; m.add(s); } }

// motion trail of a blade: a fading ribbon between base and tip over the last moments
function makeTrail(color) {
  const N = 22, pos = new Float32Array(N * 6), a = new Float32Array(N * 2), I = []; for (let i = 0; i < N; i++) { a[i * 2] = a[i * 2 + 1] = 1 - i / (N - 1); if (i < N - 1) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('a', new THREE.BufferAttribute(a, 1)); g.setAttribute('e', new THREE.BufferAttribute(Float32Array.from({ length: N * 2 }, (_, i) => i % 2), 1)); g.setIndex(I);
  const m = new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color(color) }, uK: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float a, e; varying float vA, vE; void main(){ vA = a; vE = e; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 uCol; uniform float uK; varying float vA, vE; void main(){ float k = vA*vA * smoothstep(0., .9, vE) * uK; gl_FragColor = vec4(uCol * k * 1.5, k); }' });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.userData = { N, hist: [] }; return mesh;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion();
// put a weapon into a figure's hand. returns { update(t) } for the second hand and the trail
export function holdWeapon(root, o, scene, reach, outlined) {
  const U = root.userData, k = (o.hand || 'R').toUpperCase(), h = U.hands[k], side = k === 'L' ? 1 : -1, other = k === 'L' ? 'R' : 'L';
  const w = makeWeapon(o); if (outlined) inkShell(w);
  const g = new THREE.Group(); g.add(w); h.add(g);
  // the hand's own frame: wrist 0, fingertips -y, palm side -x·side, thumb +z. The shaft runs through the curled fingers toward the thumb
  g.position.set(-.155 * side, -.47, .02); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(side * (o.tilt ?? -.10), -.30, 1).normalize()); if (o.flip) g.rotateX(Math.PI);
  const ws = h.getWorldScale(_a).x || 1; g.scale.setScalar(1 / ws); w.position.y = o.slide || 0; w.rotation.y = o.roll ?? Math.PI / 2;
  const trail = o.trail ? makeTrail(o.trail) : null; if (trail) scene.add(trail);
  let last = null;
  return { weapon: w, hand: k, o,
    update(t) {
      root.updateMatrixWorld(true);
      if (o.two) {
        w.localToWorld(_a.set(0, w.userData.two, 0)); const d = w.getWorldQuaternion(_q), ax = new THREE.Vector3(0, 1, 0).applyQuaternion(d);
        // the wrist sits a hand's width from the shaft, on the side of that arm
        const sh = U.bones['upperArm' + other].getWorldPosition(new THREE.Vector3()), away = sh.sub(_a); away.addScaledVector(ax, -away.dot(ax)).normalize();
        const L = U.J.handLen * U.H * U.s * .52; reach(root, other, _a.clone().addScaledVector(away, L).toArray()); root.updateMatrixWorld(true);
        // turn that hand so its palm lies on the shaft with the thumb toward the blade
        const B = U.bones['hand' + other], hh = U.hands[other], s2 = -side, y = away.clone(), z = ax.clone().addScaledVector(y, -ax.dot(y)).normalize(), x = new THREE.Vector3().crossVectors(y, z), m = new THREE.Matrix4().makeBasis(x, y, z);
        const want = new THREE.Quaternion().setFromRotationMatrix(m), pq = B.parent.getWorldQuaternion(new THREE.Quaternion()).invert(); B.quaternion.copy(pq.multiply(want).multiply(hh.quaternion.clone().invert())); B.updateMatrixWorld(true);
      }
      if (trail) {
        w.localToWorld(_a.set(0, w.userData.base, 0)); w.localToWorld(_b.set(0, w.userData.tip, 0)); const H = trail.userData.hist, N = trail.userData.N;
        const dt = last == null ? 0 : t - last; if (dt < 0 || dt > .3) H.length = 0; last = t; H.unshift([_a.clone(), _b.clone()]); if (H.length > N) H.pop();
        const P = trail.geometry.attributes.position; for (let i = 0; i < N; i++) { const q = H[Math.min(i, H.length - 1)]; P.setXYZ(i * 2, q[0].x, q[0].y, q[0].z); P.setXYZ(i * 2 + 1, q[1].x, q[1].y, q[1].z); } P.needsUpdate = true;
        const v = H.length > 3 ? H[0][1].distanceTo(H[3][1]) : 0; trail.material.uniforms.uK.value = Math.min(1, v * 2.2);
      }
    } };
}
