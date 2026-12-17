// Posable manhwa characters built from primitives, toon-shaded with ink outlines.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { inked, toon } from './toon.js';
import { faceTexture } from './face.js';

const rnd = (seed) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

function limb(r, len, rTop) {
  const g = rTop ? new THREE.CylinderGeometry(rTop, r, len, 12, 1) : new THREE.CapsuleGeometry(r, len, 4, 12);
  g.translate(0, -len / 2, 0);
  return g;
}

export function headGeo(r, scale = 1) {
  const g = new THREE.SphereGeometry(r * scale, 40, 28);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const R = r * scale;
    if (y < 0) {
      const t = Math.min(1, -y / R);
      x *= 1 - 0.5 * Math.pow(t, 1.3);
      y *= 1.32;
      if (z > 0) z *= 1 - 0.12 * t;
    }
    if (z < 0) z *= 1.1;
    x *= 0.86; y *= 1.06;
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

function decalGeo(r) {
  // front sphere segment matching headGeo deformation, slightly larger
  const L = 1.5;
  const g = new THREE.SphereGeometry(r * 1.015, 48, 32, Math.PI / 2 - L / 2, L, Math.PI * 0.27, Math.PI * 0.6);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const R = r * 1.015;
    if (y < 0) { const t = Math.min(1, -y / R); x *= 1 - 0.5 * Math.pow(t, 1.3); y *= 1.32; if (z > 0) z *= 1 - 0.12 * t; }
    x *= 0.86; y *= 1.06;
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}

// ---------- hair ----------
function spike(len, rad, from, dir) {
  const g = new THREE.ConeGeometry(rad, len, 5, 1);
  g.translate(0, len / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  g.applyQuaternion(q);
  g.translate(from.x, from.y, from.z);
  return g;
}

function hairGeo(style, r, seed = 7) {
  const R = rnd(seed);
  const parts = [];
  // cap: full crown on top, wraps the back and sides but leaves the face open
  const top = new THREE.SphereGeometry(r * 1.07, 24, 8, 0, Math.PI * 2, 0, Math.PI * 0.3);
  top.translate(0, r * 0.04, -r * 0.03);
  const back = new THREE.SphereGeometry(r * 1.06, 24, 12, Math.PI / 2 + 0.85, Math.PI * 2 - 1.7, 0, Math.PI * 0.66);
  back.translate(0, r * 0.04, -r * 0.03);
  parts.push(top, back);
  const on = (theta, phi, k = 1.0) => new THREE.Vector3(Math.sin(theta) * Math.cos(phi) * r * k, Math.cos(theta) * r * k + r * 0.05, Math.sin(theta) * Math.sin(phi) * r * k - r * 0.04);
  if (style === 'messy' || style === 'spiky' || style === 'wild') {
    const n = style === 'spiky' ? 56 : style === 'wild' ? 110 : 120;
    for (let i = 0; i < n; i++) {
      const theta = 0.15 + R() * (style === 'spiky' ? 1.25 : 1.75);
      const phi = R() * Math.PI * 2;
      const from = on(theta, phi, 0.95);
      // don't cover the lower face
      const front = Math.sin(phi) > 0.55 && theta > 1.0;
      if (front) continue;
      const nrm = from.clone().normalize();
      const grav = style === 'spiky' ? new THREE.Vector3(0, 0.5, -1) : new THREE.Vector3((R() - 0.5) * 0.4, -1, -0.35);
      const tan = grav.clone().sub(nrm.clone().multiplyScalar(grav.dot(nrm))).normalize();
      const dir = tan.add(nrm.multiplyScalar(style === 'spiky' ? 0.7 : 0.12 + R() * 0.2)).add(new THREE.Vector3((R() - 0.5) * 0.25, (R() - 0.5) * 0.15, (R() - 0.5) * 0.25));
      const len = r * (style === 'spiky' ? 0.6 + R() * 0.5 : style === 'wild' ? 1.2 + R() * 1.4 : 0.9 + R() * 1.1);
      parts.push(spike(len, r * (style === 'spiky' ? 0.2 + R() * 0.12 : 0.13 + R() * 0.1), from, dir));
    }
    // fringe falling over the forehead and eyes
    const nf = style === 'spiky' ? 6 : 16;
    for (let i = 0; i < nf; i++) {
      const phi = Math.PI / 2 + (i / (nf - 1) - 0.5) * 1.7;
      const from = on(0.45 + R() * 0.15, phi, 1.02);
      const dir = new THREE.Vector3(Math.cos(phi) * 0.5 + (R() - 0.5) * 0.5, -1, 0.75);
      if (style === 'spiky') dir.set(Math.cos(phi) * 0.3, 0.6, 0.6);
      const len = r * (style === 'spiky' ? 0.45 + R() * 0.3 : 0.55 + R() * 0.35);
      parts.push(spike(len, r * (0.1 + R() * 0.07), from, dir));
    }
  } else if (style === 'long' || style === 'longSilver' || style === 'longBlack') {
    // back sheet down to the waist
    const back = new THREE.CylinderGeometry(r * 1.02, r * 1.35, r * (style === 'long' ? 5.2 : 4.4), 20, 6, true, Math.PI * 0.36, Math.PI * 1.28);
    back.translate(0, -r * (style === 'long' ? 2.2 : 1.8), -r * 0.12);
    // ragged tips
    const p = back.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < -r * 4) p.setY(i, p.getY(i) - R() * r * 0.6);
    back.computeVertexNormals();
    parts.push(back);
    // side locks framing the face
    for (const s of [-1, 1]) {
      const lock = new THREE.CylinderGeometry(r * 0.22, r * 0.12, r * 3.0, 8, 1);
      lock.translate(s * r * 0.9, -r * 1.0, r * 0.35);
      parts.push(lock);
    }
    // parted fringe
    for (let i = 0; i < 8; i++) {
      const phi = Math.PI / 2 + (i / 7 - 0.5) * 1.8;
      const from = on(0.5, phi, 1.0);
      const dir = new THREE.Vector3(Math.cos(phi) * 0.9, -1, 0.3);
      parts.push(spike(r * (0.6 + R() * 0.3), r * 0.2, from, dir));
    }
  } else if (style === 'neat') {
    const bowl = new THREE.SphereGeometry(r * 1.1, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5);
    bowl.scale(1, 0.9, 1); bowl.translate(0, r * 0.12, -r * 0.03);
    parts.push(bowl);
    for (let i = 0; i < 9; i++) {
      const phi = Math.PI / 2 + (i / 8 - 0.5) * 1.6;
      parts.push(spike(r * 0.4, r * 0.18, on(0.75, phi, 1.05), new THREE.Vector3(Math.cos(phi) * 0.2, -1, 0.25)));
    }
  } else if (style === 'tied') {
    for (let i = 0; i < 9; i++) {
      const phi = Math.PI / 2 + (i / 8 - 0.5) * 1.5;
      parts.push(spike(r * 0.5, r * 0.17, on(0.6, phi, 1.03), new THREE.Vector3(Math.cos(phi) * 0.4, -1, 0.2)));
    }
    const tail = new THREE.CylinderGeometry(r * 0.25, r * 0.08, r * 3, 8);
    tail.translate(0, -r * 1.2, -r * 1.15);
    parts.push(tail);
  } else if (style === 'balding') {
    parts.length = 0;
    for (const s of [-1, 1]) {
      const tuft = new THREE.SphereGeometry(r * 0.45, 12, 8);
      tuft.scale(0.6, 1, 1.3); tuft.translate(s * r * 0.85, r * 0.15, -r * 0.2);
      parts.push(tuft);
    }
  } else if (style === 'short') {
    for (let i = 0; i < 26; i++) {
      const theta = 0.2 + R() * 1.2, phi = R() * Math.PI * 2;
      const from = on(theta, phi, 0.98);
      parts.push(spike(r * (0.35 + R() * 0.25), r * 0.2, from, from.clone().normalize().add(new THREE.Vector3(0, -0.4, -0.3))));
    }
  }
  return mergeGeometries(parts.map(g => g.index ? g.toNonIndexed() : g).map(g => { g.deleteAttribute('uv'); return g; }), false);
}

// ---------- poses ----------
// rotations in radians. Right-side limbs are written mirrored (same numbers = same motion).
export const POSES = {
  stand:      {},
  standWide:  { lLeg: [0, 0, 0.12], rLeg: [0, 0, 0.12], lArm: [0, 0, 0.12], rArm: [0, 0, 0.12] },
  walk:       { lLeg: [-0.35, 0, 0], rLeg: [0.3, 0, 0], rKnee: 0.3, lArm: [0.3, 0, 0.08], rArm: [-0.3, 0, 0.08], lElbow: -0.2, rElbow: -0.3 },
  pockets:    { lLeg: [-0.3, 0, 0], rLeg: [0.25, 0, 0], rKnee: 0.25, lArm: [0.15, 0, 0.18], rArm: [0.15, 0, 0.18], lElbow: -0.9, rElbow: -0.9, torso: [0.06, 0, 0] },
  run:        { torso: [0.32, 0, 0], lLeg: [-1.0, 0, 0], lKnee: 0.9, rLeg: [0.65, 0, 0], rKnee: 1.4, lArm: [0.9, 0, 0.1], lElbow: -1.4, rArm: [-1.1, 0, 0.1], rElbow: -1.5, head: [-0.2, 0, 0] },
  runLookBack:{ torso: [0.28, -0.35, 0], lLeg: [-1.0, 0, 0], lKnee: 0.9, rLeg: [0.65, 0, 0], rKnee: 1.4, lArm: [0.9, 0, 0.15], lElbow: -1.2, rArm: [-1.2, 0, 0.25], rElbow: -0.8, head: [-0.1, -1.1, 0] },
  armsCrossed:{ lArm: [-0.3, -1.35, 0.12], lElbow: -2.0, rArm: [-0.25, -1.35, 0.12], rElbow: -1.85 },
  fistUp:     { torso: [0.15, -0.2, 0], rArm: [-2.4, 0, 0.35], rElbow: -0.9, lArm: [-0.6, 0, 0.3], lElbow: -1.3, lLeg: [-0.4, 0, 0], rLeg: [0.3, 0, 0], head: [-0.15, 0, 0] },
  slapPalm:   { lArm: [-1.1, 0.5, 0.25], lElbow: -1.3, rArm: [-0.9, -0.3, 0.1], rElbow: -1.2, lLeg: [0, 0, 0.12], rLeg: [0, 0, 0.12] },
  holdBook:   { lArm: [-0.4, 0, 0.12], lElbow: -1.5, rArm: [0.05, 0, 0.1], head: [-0.25, 0, 0] },
  lookUp:     { head: [-0.45, 0, 0], lArm: [0.0, 0, 0.12], rArm: [0.0, 0, 0.12] },
  sitKnees:   { sit: true, lLeg: [-1.7, 0, 0.12], lKnee: 2.2, rLeg: [-1.7, 0, 0.12], rKnee: 2.2, lArm: [-0.9, 0, 0.2], lElbow: -0.6, rArm: [-0.9, 0, 0.2], rElbow: -0.6, head: [-0.35, 0, 0], torso: [0.25, 0, 0] },
  sit:        { sit: true, lLeg: [-1.5, 0, 0.1], lKnee: 1.5, rLeg: [-1.5, 0, 0.1], rKnee: 1.5, lArm: [-0.4, 0, 0.1], lElbow: -0.8, rArm: [-0.4, 0, 0.1], rElbow: -0.8 },
  kneel:      { kneel: true, lLeg: [-1.5, 0, 0.05], lKnee: 1.5, rLeg: [0.12, 0, 0.05], rKnee: 1.45, torso: [0.2, 0, 0], head: [0.35, 0, 0], rArm: [-0.4, 0, 0.1], rElbow: -0.9, lArm: [-0.4, 0, 0.1], lElbow: -1.0 },
  bow:        { torso: [0.7, 0, 0], head: [0.3, 0, 0], lArm: [-0.4, 0, 0.05], rArm: [-0.4, 0, 0.05] },
  point:      { rArm: [-1.5, -0.3, 0.1], rElbow: -0.1, lArm: [0, 0, 0.1], torso: [0.05, -0.2, 0] },
  handOnHilt: { rArm: [0.2, 0, 0.35], rElbow: -1.6, lArm: [0.0, 0, 0.12], lLeg: [0, 0, 0.15], rLeg: [0, 0, 0.15] },
  guard:      { torso: [0.15, 0.3, 0], lArm: [-1.2, 0.3, 0.2], lElbow: -1.2, rArm: [-1.3, -0.2, 0.2], rElbow: -1.0, lLeg: [-0.5, 0, 0.15], lKnee: 0.4, rLeg: [0.4, 0, 0.15], rKnee: 0.4 },
  swing:      { torso: [0.25, -0.6, 0], rArm: [-1.8, 0, 0.6], rElbow: -0.2, lArm: [-1.6, 0, 0.5], lElbow: -0.3, lLeg: [-0.6, 0, 0.15], lKnee: 0.5, rLeg: [0.5, 0, 0.15], rKnee: 0.3 },
  slump:      { torso: [0.35, 0, 0], head: [0.5, 0, 0], lArm: [0.05, 0, 0.05], rArm: [0.05, 0, 0.05] },
  reach:      { rArm: [-1.4, 0, 0.1], rElbow: -0.2, torso: [0.25, 0, 0], head: [0.2, 0, 0] },
  palmsUp:    { lArm: [-0.6, 0, 0.1], lElbow: -1.0, rArm: [-0.6, 0, 0.1], rElbow: -1.0, head: [0.45, 0, 0], handsUp: true },
  fall:       { torso: [-0.4, 0, 0.2], lArm: [-2.6, 0, 0.5], rArm: [-2.2, 0, 0.8], lLeg: [-0.9, 0, 0.2], rLeg: [-0.2, 0, 0.2], head: [-0.4, 0, 0] },
  carry:      { lArm: [-1.0, 0, 0.1], lElbow: -1.3, rArm: [-1.0, 0, 0.1], rElbow: -1.3 },
  throw:      { torso: [0.1, 0.6, 0], rArm: [-1.6, 0.6, 1.2], rElbow: -0.2, lArm: [-0.8, 0, 0.3], lElbow: -0.9, lLeg: [-0.4, 0, 0.1], rLeg: [0.3, 0, 0.1] },
  lie:        { lie: true },
};

// ---------- build ----------
export function buildCharacter(env, spec, opts = {}) {
  const S = spec;
  const h = S.height ?? 1.0;          // scale factor
  const bulk = S.bulk ?? 1.0;         // shoulder/chest width
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  body.scale.setScalar(h);
  const thick = (S.thick ?? 0.011);
  const M = (g, c, o = {}) => inked(env, g, c, { thick, ...o });
  const skin = S.skin || '#d9b08c';

  const hips = new THREE.Group(); hips.position.y = 0.95; body.add(hips);
  const torso = new THREE.Group(); hips.add(torso);

  // pelvis + legs
  const pelvis = M(new THREE.SphereGeometry(0.15, 16, 12), S.pants || '#1d1b1f');
  pelvis.scale.set(1.05 * bulk, 0.7, 0.8); hips.add(pelvis);
  const legs = {};
  for (const s of [1, -1]) {
    const L = new THREE.Group(); L.position.set(s * 0.09, -0.02, 0); hips.add(L);
    const thigh = M(limb(0.068 * Math.max(1, bulk * 0.95), 0.36), S.pants || '#1d1b1f'); L.add(thigh);
    const knee = new THREE.Group(); knee.position.y = -0.42; L.add(knee);
    const shin = M(limb(0.058, 0.32), S.pants || '#1d1b1f'); knee.add(shin);
    const boot = M(limb(0.062, 0.16, 0.066), S.boots || '#3a2a1e'); boot.position.y = -0.26; knee.add(boot);
    const foot = M(new THREE.CapsuleGeometry(0.05, 0.12, 4, 8), S.boots || '#3a2a1e'); foot.rotation.x = Math.PI / 2; foot.position.set(0, -0.43, 0.06); knee.add(foot);
    legs[s] = { L, knee };
  }

  // chest
  const chest = M(new THREE.CapsuleGeometry(0.135, 0.2, 6, 16), S.top || '#4a3828');
  chest.scale.set(1.28 * bulk, 1, 0.78); chest.position.y = 0.3; torso.add(chest);
  const waist = M(new THREE.CylinderGeometry(0.14 * bulk, 0.15, 0.2, 16), S.top || '#4a3828');
  waist.position.y = 0.1; waist.scale.z = 0.8; torso.add(waist);
  // tunic skirt (torn hem)
  if (S.skirt !== 0) {
    const len = S.skirt ?? 0.3, R = rnd(S.seed || 3);
    const g = new THREE.CylinderGeometry(0.155 * bulk, (S.robe ? 0.34 : 0.21) * Math.max(1, bulk * 0.9), len, 20, 3, true);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < -len / 2 + 0.001 && !S.robe) p.setY(i, p.getY(i) - R() * 0.07 * (S.torn ?? 1));
    g.computeVertexNormals();
    g.translate(0, -len / 2, 0);
    const sk = M(g, S.skirtColor || S.top || '#4a3828', { side: THREE.DoubleSide });
    sk.scale.z = 0.85; sk.position.y = 0.08; torso.add(sk);
  }
  if (S.vest) { const v = M(new THREE.CapsuleGeometry(0.14, 0.16, 6, 16), S.vest); v.scale.set(1.3 * bulk, 1, 0.83); v.position.y = 0.26; torso.add(v); }
  if (S.armor) {
    const a = M(new THREE.CapsuleGeometry(0.145, 0.2, 6, 16), S.armor, { thick: thick * 1.2 }); a.scale.set(1.32 * bulk, 1, 0.84); a.position.y = 0.3; torso.add(a);
    for (const s of [1, -1]) { const pad = M(new THREE.SphereGeometry(0.085, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), S.armor); pad.position.set(s * 0.21 * bulk, 0.46, 0); pad.rotation.z = -s * 0.5; torso.add(pad); }
  }
  if (S.apron) { const a = M(new THREE.CylinderGeometry(0.2, 0.26, 0.6, 16, 1, true, -0.9, 1.8), S.apron, { side: THREE.DoubleSide }); a.position.set(0, 0.0, 0.01); a.scale.z = 1.05; torso.add(a); }
  if (S.belly) { const b = M(new THREE.SphereGeometry(0.18, 16, 12), S.top); b.position.set(0, 0.14, 0.05); b.scale.set(1.1, 0.9, 1.0); torso.add(b); }
  // belt
  const belt = M(new THREE.TorusGeometry(0.152 * bulk, 0.022, 6, 20), S.belt || '#8a7a5a'); belt.rotation.x = Math.PI / 2; belt.scale.y = 0.82; belt.position.y = 0.1; torso.add(belt);
  if (S.cloak) {
    const c = M(new THREE.CylinderGeometry(0.2 * bulk, 0.42, 1.15, 20, 4, true, Math.PI * 0.55, Math.PI * 0.9), S.cloak, { side: THREE.DoubleSide });
    c.position.set(0, -0.08, -0.04); torso.add(c);
  }
  if (S.fur) { const f = M(new THREE.TorusGeometry(0.17 * bulk, 0.07, 8, 16), S.fur); f.rotation.x = Math.PI / 2; f.position.y = 0.48; f.scale.set(1.15, 0.8, 1); torso.add(f); }
  if (S.strap) { const st = M(new THREE.TorusGeometry(0.2 * bulk, 0.012, 4, 24), S.strap); st.position.y = 0.25; st.rotation.set(Math.PI / 2, 0.75, 0); st.scale.y = 0.75; torso.add(st); }

  // neck + head
  const neck = M(new THREE.CylinderGeometry(0.036, 0.045, 0.12, 10), skin); neck.position.y = 0.5; torso.add(neck);
  const headG = new THREE.Group(); headG.position.y = 0.6; torso.add(headG);
  const HR = 0.105;
  const head = M(headGeo(HR), skin, { thick: thick * 0.9 }); head.position.y = 0.06; headG.add(head);
  const face = new THREE.Mesh(decalGeo(HR), toon(env, '#ffffff', { map: faceTexture(S.look || {}, opts.expr || 'neutral'), transparent: true, depthWrite: false }));
  face.position.copy(head.position); face.renderOrder = 2; headG.add(face);
  for (const s of [1, -1]) { const ear = M(new THREE.SphereGeometry(0.022, 8, 6), skin); ear.scale.set(0.5, 1, 0.8); ear.position.set(s * HR * 0.9, 0.055, -0.005); headG.add(ear); }
  if (S.hair) {
    const hair = M(hairGeo(S.hair, HR, S.seed || 11), S.hairColor || '#0c0c10', { thick: thick * 0.6, rimAmt: 0.35 });
    hair.position.y = 0.06; headG.add(hair);
  }
  if (S.helmet) {
    const hm = M(new THREE.SphereGeometry(HR * 1.22, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), S.helmet);
    hm.position.y = 0.075; headG.add(hm);
    const visor = M(new THREE.BoxGeometry(HR * 1.9, HR * 0.5, HR * 0.3), S.helmet); visor.position.set(0, 0.04, HR * 0.95); headG.add(visor);
  }
  if (S.hood) {
    const hd = M(new THREE.SphereGeometry(HR * 1.35, 20, 14, Math.PI * 0.85, Math.PI * 1.3 + Math.PI * 0, 0, Math.PI * 0.75), S.hood, { side: THREE.DoubleSide });
    hd.rotation.y = Math.PI; hd.position.set(0, 0.07, -0.01); headG.add(hd);
  }
  if (S.hairpin) {
    const pin = M(new THREE.ConeGeometry(0.018, 0.075, 4), '#d8dde6', { emissive: '#222', thick: 0.006 });
    pin.position.set(-HR * 0.95, 0.13, 0.02); pin.rotation.z = 0.9; headG.add(pin);
  }

  // arms
  const arms = {};
  for (const s of [1, -1]) {
    const A = new THREE.Group(); A.position.set(s * 0.2 * bulk, 0.45, 0); torso.add(A);
    const sleeve = S.sleeves === 'none' ? skin : (S.sleeveColor || S.top || '#4a3828');
    const upper = M(limb(0.05 * Math.max(1, bulk * 0.95), 0.24), sleeve); A.add(upper);
    if (S.sleeves !== 'none') { const cuff = M(new THREE.CylinderGeometry(0.065, 0.07, 0.06, 10), sleeve); cuff.position.y = -0.27; A.add(cuff); }
    const elbow = new THREE.Group(); elbow.position.y = -0.29; A.add(elbow);
    const fore = M(limb(0.043, 0.21), S.sleeves === 'long' ? sleeve : (S.wraps || skin)); elbow.add(fore);
    const handG = new THREE.Group(); handG.position.y = -0.27; elbow.add(handG);
    const glove = (s === -1 && S.glove) || (S.gloves);
    const hand = M(new THREE.SphereGeometry(0.045, 12, 10), glove ? (S.glove || S.gloves) : skin);
    hand.scale.set(0.85, 1.25, 0.6); hand.position.y = -0.02; handG.add(hand);
    const thumb = M(new THREE.CapsuleGeometry(0.014, 0.03, 3, 6), glove ? (S.glove || S.gloves) : skin);
    thumb.position.set(-s * 0.03, 0.005, 0.02); thumb.rotation.z = s * 0.6; handG.add(thumb);
    arms[s] = { A, elbow, handG };
  }

  // hip weapons
  if (S.sword) {
    const g = new THREE.Group();
    const sheath = M(new THREE.CylinderGeometry(0.022, 0.016, 0.8, 8), S.sword === 'wood' ? '#9a7448' : '#2a211c'); sheath.position.y = -0.4; g.add(sheath);
    const hilt = M(new THREE.CylinderGeometry(0.016, 0.016, 0.2, 8), '#3a2a20'); hilt.position.y = 0.1; g.add(hilt);
    const guard = M(new THREE.BoxGeometry(0.11, 0.02, 0.05), '#6a5a40'); g.add(guard);
    g.position.set(S.sword === 'wood' ? -0.2 : 0.19, 0.12, 0.05); g.rotation.set(0.15, 0, S.sword === 'wood' ? 0.45 : -0.45);
    torso.add(g);
  }
  if (S.bag) { const b = M(new THREE.BoxGeometry(0.16, 0.18, 0.07), S.bag); b.position.set(-0.22, 0.02, 0.02); torso.add(b); }

  // props in hands
  const prop = (name, side = -1) => {
    const hg = arms[side].handG; let m;
    switch (name) {
      case 'bread': m = M(new THREE.CapsuleGeometry(0.06, 0.22, 6, 12), '#b9773b', { thick: 0.008 }); m.rotation.z = Math.PI / 2; m.position.set(0, -0.06, 0.06); break;
      case 'book': m = M(new THREE.BoxGeometry(0.2, 0.26, 0.05), '#5a3622'); m.position.set(0, -0.06, 0.06); m.rotation.y = 0.2; break;
      case 'map': m = M(new THREE.BoxGeometry(0.28, 0.2, 0.01), '#d5c39a'); m.position.set(0, -0.06, 0.08); break;
      case 'torch': {
        m = new THREE.Group();
        const st = M(new THREE.CylinderGeometry(0.02, 0.016, 0.5, 6), '#4a3220'); st.position.y = 0.15; m.add(st);
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 8), toon(env, '#ffb040', { flat: 1, emissive: '#ff8a20' }));
        fl.position.y = 0.48; fl.userData.flame = true; m.add(fl);
        m.rotation.x = -Math.PI / 2 + 0.3; m.position.set(0, -0.04, 0.02); break; }
      case 'sword': case 'wsword': {
        m = new THREE.Group();
        const blade = M(new THREE.BoxGeometry(0.035, 0.85, 0.01), name === 'wsword' ? '#a07a4c' : '#c8ced8', { thick: 0.006, emissive: name === 'wsword' ? '#000' : '#1a1e26' });
        blade.position.y = 0.52; m.add(blade);
        const gd = M(new THREE.BoxGeometry(0.12, 0.022, 0.04), '#5a4a30'); gd.position.y = 0.08; m.add(gd);
        const hl = M(new THREE.CylinderGeometry(0.016, 0.016, 0.16, 8), '#2a1e16'); m.add(hl);
        m.rotation.x = -Math.PI / 2; m.position.set(0, -0.04, 0.02); break; }
      case 'axe': {
        m = new THREE.Group();
        const sh = M(new THREE.CylinderGeometry(0.022, 0.022, 1.1, 8), '#3a2a20'); sh.position.y = 0.3; m.add(sh);
        const hd = M(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 3, 1), '#4a4c55', { thick: 0.01 }); hd.rotation.z = Math.PI / 2; hd.position.set(0.14, 0.75, 0); m.add(hd);
        m.rotation.x = -Math.PI / 2; m.position.set(0, -0.04, 0.02); break; }
      case 'cup': m = M(new THREE.CylinderGeometry(0.035, 0.03, 0.08, 10), '#8a6a4a'); m.position.set(0, -0.06, 0.05); break;
      default: return;
    }
    hg.add(m);
  };
  for (const [name, side] of (S.props || []).concat(opts.props || [])) prop(name, side);

  // apply pose
  const P = { ...POSES[opts.pose || 'stand'], ...(opts.poseX || {}) };
  const set = (o, r) => r && o.rotation.set(r[0], r[1], r[2]);
  set(torso, P.torso); set(headG, P.head);
  if (P.head && opts.headTurn) headG.rotation.y += opts.headTurn;
  else if (opts.headTurn) headG.rotation.y = opts.headTurn;
  if (opts.headTilt) headG.rotation.x += opts.headTilt;
  const mir = (r) => r && [r[0], -r[1], -r[2]];
  set(arms[1].A, P.lArm || [0, 0, 0.1]); set(arms[-1].A, mir(P.rArm || [0, 0, 0.1]));
  arms[1].elbow.rotation.x = P.lElbow || -0.12; arms[-1].elbow.rotation.x = P.rElbow || -0.12;
  set(legs[1].L, P.lLeg); set(legs[-1].L, mir(P.rLeg));
  legs[1].knee.rotation.x = P.lKnee || 0; legs[-1].knee.rotation.x = P.rKnee || 0;
  if (P.sit) hips.position.y = 0.5;
  if (P.kneel) hips.position.y = 0.55;
  if (P.lie) { body.rotation.x = -Math.PI / 2; body.position.y = 0.15; }
  if (P.run || opts.pose === 'run' || opts.pose === 'runLookBack') hips.position.y = 0.9;

  root.userData = { headG, torso, arms, hips, sway: Math.random() * 6 };
  return root;
}
