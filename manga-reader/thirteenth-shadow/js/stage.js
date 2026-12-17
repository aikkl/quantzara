// One live 3D panel: the world set (world.js), props, rigged characters wearing their ChatGPT designs (charmat.js),
// rain, auras, and the panel's camera. The reader renders it into the panel's rect every frame while it is on screen.
import * as THREE from 'three';
import { loadModel, rigModel, reach, capture, mixHand, setPose } from './rig.js';
import { holdWeapon } from './weapons.js';
import { loadAtlas, charMaterial, handMaterial, outlineMaterial, addOutline, faceOf, setFace, windUniforms } from './charmat.js';
import { loadHand } from './hand.js';
import * as WORLD from './world.js';
import { makeMotion } from './motion.js';

const deg = (d) => (d * Math.PI) / 180;
let charIndex = null;
async function chars() {
  if (!charIndex) charIndex = fetch('chars/index.json', { cache: 'no-store' }).then((r) => r.json()).catch(() => ({}));
  return charIndex;
}

// --- who is who: layouts say GENERIC for the legend silhouettes; the script names them per panel ---
const SON_HEIGHT = { SON01: 1.86, SON02: 1.9, SON03: 1.81, SON04: 2.08, SON05: 1.72, SON06: 1.84, SON07: 1.79, SON08: 1.77, SON09: 1.74, SON10: 1.83, SON11: 1.6, SON12: 1.52 };
const LINEUP = ['SON01', 'SON02', 'SON03', 'SON04', 'SON05', 'SON06', 'SON07', 'SON08', 'SON09', 'SON11', 'SON12'];
const CAST = {
  p04a: ['SON01'], p04b: ['SON02', 'GUARD1'], p04c: ['SON03', 'OVERSEER', 'LEADER', 'GUARD2'], p04d: ['SON04'],
};
// the auras of the legend line-up (script, page 3)
export const AURA = {
  SON01: '#E8EEF4', SON02: '#B3122E', SON03: '#8FB82E', SON04: '#E0402A', SON05: '#9A9AA2', SON06: '#CDA84E',
  SON07: '#2E4FA6', SON08: '#1E6B66', SON09: '#A3206A', SON10: '#C0182A', SON11: '#7FD3E3', SON12: '#E0761F',
};
function castOf(P) {
  const fs = P.figures || [];
  if (CAST[P.id]) { let k = 0; return fs.map((f) => (f.model === 'GENERIC' ? CAST[P.id][k++] || 'SON10' : f.model)); }
  let k = 0;
  return fs.map((f) => (f.model === 'GENERIC' ? (P.set === 'void' ? LINEUP[k++] || 'SON10' : 'CROWD') : f.model));
}
// legend pages, the memory line-up and the Earth page show people as pure silhouettes
const silhouettePanel = (P) => P.set === 'void' || P.set === 'street' || P.set === 'apartment';

// cloth on the hands themselves (fist wraps)
const WRAPS = { SON04: { wrap: '#d9d0c0' }, PIT_KING: { wrap: '#6b1f2b', wrapY: -.30 } };
const swaps = new Map();
// one character's head on another's outfit: the head model is moved from its own neck to the other body's neck
function swapHead(body, head) {
  const key = body.J.name + '+' + head.J.name;
  if (!swaps.has(key)) {
    const k = (body.J.chin / head.J.chin), g = head.geo.head.clone(), p = g.attributes.position, a = head.J.joints.head, b = body.J.joints.head;
    g.attributes.position = p.clone(); const q = g.attributes.position;
    for (let i = 0; i < q.count; i++) q.setXYZ(i, (p.getX(i) - a[0]) * k + b[0], (p.getY(i) - a[1]) * k + b[1], (p.getZ(i) - a[2]) * k + b[2]);
    swaps.set(key, { J: { ...body.J, name: key, hands: head.J.hands }, H: body.H, geo: { body: body.geo.body, head: g } });
  }
  return swaps.get(key);
}

// --- characters ---
const _v = new THREE.Vector3();
function groundTo(root, y) {
  root.updateMatrixWorld(true);
  const mesh = root.userData.mesh, n = mesh.geometry.attributes.position.count;
  let min = Infinity;
  for (let i = 0; i < n; i += 17) { mesh.getVertexPosition(i, _v); _v.applyMatrix4(mesh.matrixWorld); if (_v.y < min) min = _v.y; }
  root.position.y += y - min;
}
const silMat = new THREE.MeshBasicMaterial({ color: 0x050506, fog: false });

// f: { model, pose, poseX, pos, rotY, height, face (charmat.js EXPR name or values), tint, ghost, bodyOf (wear another character's outfit) }
async function figure(f, who, sil, outline) {
  const idx = await chars();
  const name = idx[who] ? who : (idx[f.model] ? f.model : 'SON10');
  const [own, dressed, hand] = await Promise.all([loadModel(`chars/${name}.glb`, idx[name]), f.bodyOf && idx[f.bodyOf] ? loadModel(`chars/${f.bodyOf}.glb`, idx[f.bodyOf]) : null, loadHand()]);
  const model = dressed ? swapHead(dressed, own) : own;
  let M, sway = null;
  if (sil) M = { body: silMat, head: silMat, hand: { L: silMat, R: silMat } };
  else {
    const at = await loadAtlas(name, idx[name]), bt = dressed ? await loadAtlas(f.bodyOf, idx[f.bodyOf]) : at, o = { tint: f.tint, selfLit: f.selfLit };
    const skin = own.J.hands, wrap = WRAPS[f.bodyOf || name];
    const air = windUniforms(); o.air = air; sway = air;
    M = { body: charMaterial(bt.body, o), head: charMaterial(at.head, { ...o, tint: f.headTint || f.tint, face: at.face }),
      hand: { L: handMaterial(hand.map, skin.L, { ...o, ...wrap }), R: handMaterial(hand.map, skin.R, { ...o, ...wrap }) } };
    // memory ghosts (p15a): pale, see-through, slightly cold, no ink line
    if (f.ghost) for (const m of [M.body, M.head, M.hand.L, M.hand.R]) { m.transparent = true; m.opacity = f.ghost === true ? 0.32 : f.ghost; m.depthWrite = false; m.color?.set('#cfd8ff'); }
  }
  const height = f.height || SON_HEIGHT[who] || (who === 'GUARD2' || who === 'LEADER' ? 1.9 : 1.78);
  const root = rigModel(model, { height, pose: f.pose || 'stand', poseX: f.poseX, materials: M, hand });
  if (!sil && !f.ghost) addOutline(root, outlineMaterial({ share: outline, air: sway }));
  for (const m of [root.userData.mesh, root.userData.head, ...Object.values(root.userData.hands).map((h) => h.userData.mesh)]) { m.castShadow = !sil && !f.ghost; m.frustumCulled = false; }
  setFace(root, faceOf(f.face));
  const [x, y, z] = f.pos || [0, 0, 0];
  root.position.set(x, 0, z); root.rotation.y = deg(f.rotY || 0);
  const lie = f.pose === 'lie' || (f.poseX && f.poseX.lie);
  if (lie) { const a = deg(f.rotY || 0); root.position.x += Math.sin(a) * 0.52 * height; root.position.z += Math.cos(a) * 0.52 * height; }
  if (!f.float) groundTo(root, lie && y < 0.3 ? 0 : y); else root.position.y = y;
  root.userData.f = f; root.userData.who = who; root.userData.height = height; root.userData.air = sway;
  root.userData.rest = capture(root); root.userData.seed = (x * 7.31 + z * 3.17 + height * 11) % 6.283; root.userData.liveFace = { ...faceOf(f.face) };
  if (sway) sway.uAmp.value = .011 * root.userData.H;
  return root;
}

// --- being alive: breath, balance, small head and finger movements, blinking, and cloth and hair that trail behind a move ---
const LIFE = ['spine', 'chest', 'neck', 'head', 'clavL', 'clavR', 'upperArmL', 'upperArmR', 'foreArmL', 'foreArmR', 'handL', 'handR'];
const _lq = new THREE.Quaternion(), _le = new THREE.Euler(), _lv = new THREE.Vector3(), _lq2 = new THREE.Quaternion();
function live(o, t, moving) {
  const U = o.userData, f = U.f, B = U.bones, s = U.seed, C = U.rest; if (f.dead) return;
  if (!moving) { for (const n of LIFE) B[n].quaternion.copy(C.q[n]); }
  const k = f.breath ?? 1, w = 1.5 + .5 * k, sin = (a, p = 0) => Math.sin(t * a + s + p), br = sin(w), b2 = sin(w, -.7), still = f.pose === 'lie' ? 0 : 1, add = (n, x, y, z) => B[n].quaternion.multiply(_lq.setFromEuler(_le.set(x, y, z)));
  add('chest', -.011 * br * k, 0, 0); B.chest.scale.set(1 + br * .003 * k, 1 + br * .004 * k, 1 + br * .011 * k);
  add('clavL', 0, 0, .012 * b2 * k); add('clavR', 0, 0, -.012 * b2 * k);
  add('spine', (.006 * sin(.53) + .004 * br * k) * still, .009 * sin(.37, 1) * still, .006 * sin(.43, 2) * still);
  add('neck', .008 * b2 * k, .008 * sin(.31, 2), 0); add('head', .009 * sin(.57, 1), .014 * sin(.29, 4), .006 * sin(.41));
  add('upperArmL', .010 * sin(.61) * still, 0, .006 * b2); add('upperArmR', .010 * sin(.55, 2) * still, 0, -.006 * b2); add('foreArmL', -.012 * (1 + sin(.49, 1)) * still, 0, 0); add('foreArmR', -.012 * (1 + sin(.45, 3)) * still, 0, 0);
  for (const side of ['L', 'R']) { const h = U.hands[side]; if (!h) continue; const p = moving ? h.userData.pose : C.hand[side]; if (!p) continue;   // fingers are never perfectly still
    const g = (n, q) => { const d = .035 * sin(.8 + q * .07, q * .9 + (side === 'L' ? 2 : 0)); return [p[n][0] + (p[n][0] > 1.2 ? 0 : d), p[n][1] + (p[n][1] > 1.4 ? 0 : d * 1.3), p[n][2]]; };
    h.userData.set({ ...p, index: g('index', 1), middle: g('middle', 2), ring: g('ring', 3), pinky: g('pinky', 4) }); h.userData.pose = p; }
  // blink every few seconds; eyes that are nearly shut stay as they are
  const F = U.liveFace || {}, T = 3.4 + (s % 1.7), q = (t + s * 5) % T, blink = f.noBlink || (F.blink || 0) > .8 ? 0 : q < .07 ? q / .07 : q < .20 ? 1 - (q - .07) / .13 : 0;
  setFace(o, F, blink);
  // cloth and hair lag behind the body
  if (U.air) {
    B.chest.getWorldPosition(_lv); const A = U.air; A.uTime.value = t + s;
    if (U.prev && t > U.prevT && t - U.prevT < .2) { const dt = t - U.prevT, v = _lv.clone().sub(U.prev).divideScalar(dt); v.applyQuaternion(U.mesh.getWorldQuaternion(_lq2).invert()).divideScalar(U.s); const m = .10 * U.H, d = v.multiplyScalar(-.085); if (d.length() > m) d.setLength(m); A.uDrag.value.lerp(d, 1 - Math.exp(-dt * 9)); }
    else if (U.prevT == null || t < U.prevT || t - U.prevT >= .2) A.uDrag.value.set(0, 0, 0);
    U.prev = (U.prev || new THREE.Vector3()).copy(_lv); U.prevT = t;
  }
}

// the point just in front of a figure's face (standing, sitting or lying)
function facePoint(o, fwd = 0.09, up = 0.09) {
  o.updateMatrixWorld(true);
  const U = o.userData, hb = U.bones.head, q = hb.getWorldQuaternion(new THREE.Quaternion()), s = (U.height || 1.78) / 1.78, e = U.J?.face?.eye;
  if (e) {   // the eye line as drawn on this character's own head (tools/build_char.py), a little behind the nose tip
    const j = U.J.joints.head, k = U.mesh.getWorldScale(new THREE.Vector3()).y;
    return hb.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3((e[0] - j[0]) * k, (e[1] - j[1]) * k + (up - .09) * s, (e[2] - j[2] - .014 * U.H) * k + (fwd - .09) * s).applyQuaternion(q));
  }
  return hb.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, up * s, fwd * s).applyQuaternion(q));
}
export function headTop(o) {
  o.updateMatrixWorld(true);
  const hb = o.userData.bones.head, s = (o.userData.height || 1.78) / 1.78;
  return hb.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.2 * s, 0));
}

// is the point inside a figure? cast a ray to it from far outside and count the crossings
const _ray = new THREE.Raycaster();
function insideAny(list, p) {
  for (const o of list) {
    const mesh = o.userData.mesh, side = mesh.material.side;
    mesh.material.side = THREE.DoubleSide;
    o.updateMatrixWorld(true);
    let n = 0;
    for (const dir of [new THREE.Vector3(0.31, 0.9, 0.3), new THREE.Vector3(-0.7, 0.2, 0.68)]) {
      dir.normalize();
      _ray.set(p.clone().addScaledVector(dir, 50), dir.clone().negate());
      _ray.far = 50;
      const hits = _ray.intersectObject(mesh, false);
      if (hits.length % 2 === 1) n++;
    }
    mesh.material.side = side;
    if (n === 2) return o;
  }
  return null;
}
// near clip is 3 cm; also treat "less than 12 cm from the surface along the view" as buried
function unbury(list, pos, look) {
  const dir = look.clone().sub(pos).normalize();
  const buried = insideAny(list, pos) || insideAny(list, pos.clone().addScaledVector(dir, 0.12));
  if (!buried) return null;
  let best = null;
  for (const o of list) { const fp = facePoint(o); const d = fp.distanceTo(look); if (!best || d < best.d) best = { d, fp }; }
  let dist = Math.max(0.45, pos.distanceTo(look));
  for (let k = 0; k < 12; k++) {
    const p = best.fp.clone().addScaledVector(dir, -dist);
    if (!insideAny(list, p) && !insideAny(list, p.clone().addScaledVector(dir, 0.12))) return { pos: p, look: best.fp };
    dist *= 1.25;
  }
  return { pos: best.fp.clone().addScaledVector(dir, -dist), look: best.fp };
}

// --- aura (legend line-up): a flame-like additive billboard behind a silhouette ---
const auraVert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const auraFrag = `uniform vec3 uCol; uniform float uTime, uSeed; varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
void main(){
  vec2 p = vUv; float x = (p.x - 0.5) * 2.0;
  float body = exp(-x*x*5.0) * smoothstep(0.0, 0.12, p.y) * (1.0 - smoothstep(0.55, 1.0, p.y));
  float fl = n(vec2(p.x*6.0 + uSeed, p.y*4.0 - uTime*1.4)) * 0.6 + n(vec2(p.x*13.0 - uSeed, p.y*9.0 - uTime*2.3)) * 0.4;
  float a = body * smoothstep(0.25, 0.85, fl + 0.35 - p.y*0.35);
  gl_FragColor = vec4(uCol * a * 1.6, a);
}`;
function aura(color, height, seed) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color(color) }, uTime: { value: 0 }, uSeed: { value: seed } },
    vertexShader: auraVert, fragmentShader: auraFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const g = new THREE.Mesh(new THREE.PlaneGeometry(height * 1.3, height * 1.9), m);
  g.position.y = height * 0.8; g.position.z = -0.35;
  g.userData.uTime = m.uniforms.uTime;
  return g;
}

// --- rain: straight streaks in a box around the look point ---
const rainVert = `attribute vec4 seed; uniform float uTime; uniform vec3 uBox; uniform vec3 uCenter; uniform float uLen; varying float vA;
void main(){
  float speed = 9.0 + seed.w * 4.0;
  vec3 p = uCenter + (seed.xyz - 0.5) * uBox;
  p.y = uCenter.y - uBox.y*0.5 + mod(seed.y * uBox.y - uTime * speed, uBox.y);
  p.y += position.y * uLen * (0.7 + seed.w * 0.6);
  p.x += position.y * uLen * 0.04;
  vA = 0.18 + seed.w * 0.32;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const rainFrag = `uniform vec3 uCol; varying float vA; void main(){ gl_FragColor = vec4(uCol, vA); }`;
function rain(center, size, count, color, len) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 6), seed = new Float32Array(count * 8);
  for (let i = 0; i < count; i++) {
    pos.set([0, 0, 0, 0, 1, 0], i * 6);
    const s = [Math.random(), Math.random(), Math.random(), Math.random()];
    seed.set(s, i * 8); seed.set(s, i * 8 + 4);
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uBox: { value: new THREE.Vector3(...size) }, uCenter: { value: center.clone() },
      uLen: { value: len }, uCol: { value: new THREE.Color(color) } },
    vertexShader: rainVert, fragmentShader: rainFrag, transparent: true, depthWrite: false,
  });
  const ls = new THREE.LineSegments(g, m);
  ls.frustumCulled = false;
  ls.userData.uTime = m.uniforms.uTime;
  return ls;
}

// ---------- build a panel ----------
// returns { scene, camera, figs, update(t), resize(w, h), project(vec3) -> [x, y] in 0..1 panel coords (y down) }
export async function buildStage(P, opts = {}) {
  const scene = new THREE.Scene();
  const set = new THREE.Group(), figs = new THREE.Group(), fx = new THREE.Group();
  scene.add(set, figs, fx);
  const bg = new THREE.Color(P.bg || '#6E7682');
  scene.background = bg;
  if (P.fog) scene.fog = new THREE.FogExp2(bg, P.fog);
  WORLD.buildSet(P.set || 'void', set, P);
  const propObjs = (P.props || []).map((p) => WORLD.buildProp(set, p));
  if (WORLD.finish) WORLD.finish(set);
  const sky = WORLD.makeSky ? WORLD.makeSky(P) : null;
  if (sky) scene.add(sky);
  WORLD.addLights(scene, P);

  const sil = silhouettePanel(P);
  const outline = outlineMaterial({ px: opts.outlinePx ?? 1.7 });
  const cast = castOf(P);
  const list = await Promise.all((P.figures || []).map((f, i) => figure(f, cast[i], sil && f.sil !== false, outline)));
  list.forEach((o) => figs.add(o));
  // touch: a hand laid on someone else. f.touch = { l|r: { fig: index in this panel, bone, off: [x,y,z] in that body's frame (body heights), pole: in the toucher's frame } }
  figs.updateMatrixWorld(true);
  for (const o of list) {
    const f = o.userData.f; if (!f.touch) continue;
    const rc = { ...(f.poseX?.reach || {}) };
    for (const [h, t] of Object.entries(f.touch)) {
      const T = list[t.fig]; if (!T) continue;
      const U = T.userData, mq = U.mesh.getWorldQuaternion(new THREE.Quaternion()), sc = U.mesh.getWorldScale(new THREE.Vector3()).y * U.H;
      const to = U.bones[t.bone].getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(...(t.off || [0, 0, 0])).multiplyScalar(sc).applyQuaternion(mq));
      rc[h] = { to: to.toArray(), pole: t.pole ? new THREE.Vector3(...t.pole).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion())).toArray() : undefined };
    }
    f.poseX = { ...(f.poseX || {}), reach: rc }; setPose(o, f.pose || 'stand', f.poseX); o.updateMatrixWorld(true); o.userData.rest = capture(o);
  }
  const auras = [];
  if (P.set === 'void' && (P.id === 'p03a' || P.id === 'p07b')) {
    list.forEach((o, i) => {
      const col = AURA[o.userData.who];
      if (!col) return;
      const a = aura(col, o.userData.height, i * 3.1);
      o.add(a); auras.push(a);
    });
  }

  // camera
  const C0 = P.camera || { pos: [0, 1.6, 5], look: [0, 1, 0], fov: 40 };
  const cam = new THREE.PerspectiveCamera(C0.fov || 40, 1, 0.03, 20000);
  let pos = new THREE.Vector3(...C0.pos), look = new THREE.Vector3(...(C0.look || [0, 1, 0]));
  for (const o of list) {
    const f = o.userData.f;
    if (f.pov === 'eyes') { o.userData.bones.head.scale.setScalar(0.001); pos = facePoint(o, 0.06, 0.07); }
    if (f.pov === 'chin') pos = facePoint(o, 0.2, -0.1);
  }
  // camera.face = { fig, dist, yaw, pitch, fwd, up, upright }: frame a figure's face from its real head bone,
  // yaw/pitch in degrees around the face direction (0,0 = straight on); upright keeps the head vertical in frame
  if (C0.face) {
    const F = C0.face, o = list[F.fig || 0];
    if (o) {
      o.updateMatrixWorld(true);
      const hb = o.userData.bones.head, q = hb.getWorldQuaternion(new THREE.Quaternion()), s = (o.userData.height || 1.78) / 1.78;
      const eye = facePoint(o, F.fwd ?? 0.07, F.up ?? 0.09);
      const fUp = new THREE.Vector3(0, 1, 0).applyQuaternion(q), fFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      const dir = fFwd.clone().applyAxisAngle(fUp, deg(F.yaw || 0));
      dir.applyAxisAngle(new THREE.Vector3().crossVectors(dir, fUp).normalize(), deg(F.pitch || 0));
      pos = eye.clone().addScaledVector(dir, (F.dist || 0.45) * s);
      look = eye.clone().add(new THREE.Vector3(...(F.shift || [0, 0, 0])).applyQuaternion(q).multiplyScalar(s));
      if (F.upright) C0.up = fUp.toArray();
    }
  }
  // camera.at = { fig, bone, off:[x,y,z], shift:[x,y,z] }: aim at a bone (e.g. a hand), camera at bone + off (world metres)
  if (C0.at) {
    const A = C0.at, o = list[A.fig || 0];
    if (o && o.userData.bones[A.bone]) {
      o.updateMatrixWorld(true);
      const t = o.userData.bones[A.bone].getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(...(A.shift || [0, 0, 0])));
      look = t; pos = t.clone().add(new THREE.Vector3(...(A.off || [0, 0.3, 0.3])));
    }
  }
  const aim = () => { cam.position.copy(pos); cam.up.set(...(C0.up || [0, 1, 0])); cam.lookAt(look); if (C0.roll) cam.rotateZ(deg(C0.roll)); };
  aim();
  // Close-ups were blocked on the old bodies; if the camera now sits inside a body (or right against it),
  // re-aim at the nearest face from outside, keeping the shot's direction and distance.
  // close-ups: the inked outline (a fixed pixel width) pokes through the face at concave spots; the painted
  // texture already carries line art there, so thin the outline to nothing as the camera nears a face
  if (list.length && !sil) {
    let near = Infinity; for (const o of list) near = Math.min(near, facePoint(o).distanceTo(pos));
    outline.userData.U.uPx.value *= THREE.MathUtils.smoothstep(near, 0.5, 1.4);
  }
  let retargeted = false;
  const povPanel = list.some((o) => o.userData.f.pov);
  if (!povPanel && list.length) {
    const fixed = unbury(list, pos, look);
    if (fixed) { pos = fixed.pos; look = fixed.look; aim(); retargeted = true; }
  }

  // rain where the script has it (everything outdoors in chapter 1 except the legend pages)
  const rains = [];
  if (opts.rain ?? (P.set === 'courtyard' || P.set === 'aerial' || P.set === 'street')) {
    // rain only reads near the lens: a box just in front of the camera, sized to the shot but never huge
    const d = Math.max(1.5, Math.min(14, pos.distanceTo(look)));
    const fwd = look.clone().sub(pos).normalize();
    const center = pos.clone().addScaledVector(fwd, d * 0.7);
    const r = rain(center, [d * 2.2, d * 2.0, d * 1.6], 6000, P.set === 'street' ? '#9fc4ff' : '#c9d2de', Math.max(0.06, d * 0.045));
    fx.add(r); rains.push(r);
  }

  // weapons in hands (figure.hold), wind strength
  const held = []; for (const o of list) { for (const h of [].concat(o.userData.f.hold || [])) if (Object.keys(o.userData.hands).length) held.push(holdWeapon(o, h, scene, reach, !sil)); if (o.userData.air) o.userData.air.uWind.value = P.wind ?? (P.set === 'courtyard' ? 1 : .45); }

  // action panels move when they come into view (P.motion, see motion.js)
  const motion = makeMotion(P, { scene, cam, look, list, propObjs, ground: (o, y) => { groundTo(o, y); return o.position.y; } });

  const st = {
    P, scene, camera: cam, figs, set, fx, outline, retargeted, motion,
    // lt: seconds since the panel came into view (reader); left out = the authored still
    update(t, lt) {
      for (const r of rains) r.userData.uTime.value = t;
      for (const a of auras) a.userData.uTime.value = t;
      if (sky?.userData?.uTime) sky.userData.uTime.value = t;
      if (WORLD.update) WORLD.update(t);
      if (motion) motion.update(lt === undefined ? null : lt, t);
      for (const o of list) live(o, t, motion ? motion.moves(o) : false);
      for (const h of held) h.update(t);
    },
    resize(w, h) {
      cam.aspect = w / h; cam.updateProjectionMatrix();
      outline.userData.U.uRes.value.set(w, h);
      if (motion) motion.fit();
    },
    project(v) { const p = v.clone().project(cam); return [(p.x + 1) / 2, (1 - p.y) / 2, p.z]; },
    who(name) { return list.find((o) => o.userData.who === name || (name === 'Jin' && o.userData.who.startsWith('JIN'))); },
    headTop,
    windows() { const w = []; set.traverse((o) => { if (o.userData.window) w.push(o); }); return w; },
    dispose() {
      scene.traverse((o) => { if (o.isMesh || o.isLineSegments) { if (!o.isSkinnedMesh) o.geometry?.dispose?.(); } });
    },
  };
  return st;
}
