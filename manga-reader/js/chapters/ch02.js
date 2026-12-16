// Chapter 2 — The Northern Road
import { SKY, LOOK } from './common.js';
import { inked } from '../toon.js';
import { glow } from '../sets.js';

// --- helpers: project a world point to panel % so bubble tails point at heads ---
const HEAD = { jin: 1.58, mira: 1.5, daren: 1.68, theo: 1.5, garrick: 1.72, vargos: 1.95, bandit: 1.7 };
const hd = (who, x, z, y = 0) => [x, y + HEAD[who], z];
const scr = (c, asp, p) => {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const nm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const f = nm(sub(c.look, c.pos)), r = nm(cr(f, [0, 1, 0])), u = cr(r, f), d = sub(p, c.pos);
  const z = dot(d, f), t = Math.tan((c.fov || 35) * Math.PI / 360);
  let nx = dot(d, r) / (z * t * asp), ny = dot(d, u) / (z * t);
  const k = c.roll || 0; [nx, ny] = [nx * Math.cos(k) + ny * Math.sin(k), -nx * Math.sin(k) + ny * Math.cos(k)];
  return [Math.round((nx + 1) * 50), Math.round((1 - ny) * 50)];
};
const fin = (P) => {
  if (P.bubbles) P.bubbles = P.bubbles.map(({ to, ...b }) => (to ? { ...b, tail: scr(P.cam, 1 / P.h, to) } : b));
  return P;
};

// --- small build helpers ---
const box = (ctx, THREE, [w, h, d], pos, color, o = {}) => {
  const m = inked(ctx.env, new THREE.BoxGeometry(w, h, d), color, o); m.position.set(...pos); if (o.rot) m.rotation.set(...o.rot); ctx.scene.add(m); return m;
};
const basic = (ctx, THREE, geo, color, pos, o = {}) => {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: o.op != null || !!o.add, opacity: o.op ?? 1, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: !o.add, side: THREE.DoubleSide }));
  m.position.set(...pos); if (o.rot) m.rotation.set(...o.rot); ctx.scene.add(m); return m;
};
const bread = (ctx, THREE, x, y, z, r) => {
  const g = new THREE.CapsuleGeometry(0.04, 0.16, 4, 8); g.rotateZ(Math.PI / 2);
  const m = inked(ctx.env, g, '#c8944a', { thick: 0.006 }); m.position.set(x, y, z); m.rotation.y = r - Math.PI / 2; ctx.scene.add(m);
};
// wall of a house with a window opening (x -0.55..0.55, y 2.4..3.5); inside is dark; floor at y 1.6
const windowWall = (ctx, THREE, wall = '#7a6650') => {
  box(ctx, THREE, [2.45, 5.5, 0.3], [-1.775, 2.75, 0], wall); box(ctx, THREE, [2.45, 5.5, 0.3], [1.775, 2.75, 0], wall);
  box(ctx, THREE, [1.1, 2.4, 0.3], [0, 1.2, 0], wall); box(ctx, THREE, [1.1, 2.0, 0.3], [0, 4.5, 0], wall);
  box(ctx, THREE, [1.3, 0.1, 0.4], [0, 2.38, 0.05], '#4a3626'); box(ctx, THREE, [1.3, 0.1, 0.4], [0, 3.52, 0.05], '#4a3626');
  for (const s of [-1, 1]) { box(ctx, THREE, [0.1, 1.2, 0.4], [s * 0.6, 2.95, 0.05], '#4a3626'); box(ctx, THREE, [0.5, 1.05, 0.05], [s * 0.95, 2.95, 0.5], '#5a4430', { rot: [0, s * 1.0, 0] }); }
  box(ctx, THREE, [6, 6, 0.1], [0, 3, -1.8], '#1c1814', { outline: false }); box(ctx, THREE, [6, 0.1, 3], [0, 1.55, -1.6], '#2a2018', { outline: false });
};
const horse = (ctx, THREE, at, ry = 0) => {
  const g = new THREE.Group(), c = '#3a2a22';
  const add = (geo, pos, rot) => { const m = inked(ctx.env, geo, c, { thick: 0.012 }); m.position.set(...pos); if (rot) m.rotation.set(...rot); g.add(m); };
  add(new THREE.CapsuleGeometry(0.38, 1.1, 6, 12), [0, 1.0, 0], [Math.PI / 2, 0, 0]);
  add(new THREE.CapsuleGeometry(0.17, 0.6, 6, 10), [0, 1.5, 0.85], [0.7, 0, 0]);
  add(new THREE.BoxGeometry(0.22, 0.24, 0.55), [0, 1.85, 1.2], [0.5, 0, 0]);
  for (const x of [-0.2, 0.2]) for (const z of [-0.6, 0.6]) add(new THREE.CylinderGeometry(0.08, 0.06, 0.95, 6), [x, 0.47, z]);
  add(new THREE.ConeGeometry(0.1, 0.7, 6), [0, 0.95, -0.95], [-2.4, 0, 0]);
  g.position.set(...at); g.rotation.y = ry; ctx.scene.add(g);
};
const arrows = (ctx, THREE, n, area, seed = 1) => {
  let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    const m = basic(ctx, THREE, new THREE.BoxGeometry(0.025, 0.025, 1.0), '#1a1410', [area[0] + (R() - 0.5) * area[3], area[1] + R() * area[4], area[2] + (R() - 0.5) * area[5]], { rot: [0.9 + R() * 0.3, (R() - 0.5) * 2.2, 0] });
    const tip = basic(ctx, THREE, new THREE.ConeGeometry(0.04, 0.12, 4), '#c0c4cc', [0, 0, 0.55]); ctx.scene.remove(tip); tip.rotation.x = Math.PI / 2; m.add(tip);
  }
};
const ring = (ctx, THREE, pos, rot = [Math.PI / 2, 0, 0], r = 0.07) => {
  const m = inked(ctx.env, new THREE.TorusGeometry(r, r * 0.22, 8, 24), '#121216', { thick: 0.004 }); m.position.set(...pos); m.rotation.set(...rot); ctx.scene.add(m); return m;
};
const R180 = Math.PI;

export default [
  // PAGE 1 — Tap
  { h: 1.15, gap: 0, ...LOOK.nightBlue, gradeAmt: 0.5, bgColor: '#121a2a', fog: '#121a2a',
    set: [['room', { w: 5, d: 4, h: 3, wall: '#3a3430' }]],
    chars: [{ who: 'jin', pose: 'lie', expr: 'closed', at: [0, 0.4, 0.2], rot: 0 }],
    build: (ctx, THREE) => {
      box(ctx, THREE, [1.1, 0.3, 2.3], [0, 0.2, -0.85], '#5a4028');
      box(ctx, THREE, [0.95, 0.12, 2.1], [0, 0.4, -0.85], '#8a7a62', { outline: false });
      const bl = inked(ctx.env, new THREE.CapsuleGeometry(0.34, 1.3, 6, 12).rotateX(Math.PI / 2), '#6a6a70', { thick: 0.012 }); bl.position.set(0, 0.8, -0.55); bl.scale.x = 1.1; ctx.scene.add(bl);
      for (const [x, y, z] of [[0, 0.98, -1.45], [-0.1, 0.94, -1.38], [0.09, 0.95, -1.5]]) { const h = inked(ctx.env, new THREE.SphereGeometry(0.08, 8, 6), '#0b0b0f', { thick: 0.006 }); h.position.set(x, y, z); ctx.scene.add(h); }
      box(ctx, THREE, [0.12, 0.1, 0.28], [0.3, 0.3, 0.55], '#cfa583', { thick: 0.006 });
      box(ctx, THREE, [0.9, 1.1, 0.06], [1.0, 1.7, -1.96], '#3a2a1e'); basic(ctx, THREE, new THREE.PlaneGeometry(0.7, 0.9), '#bcd8ff', [1.0, 1.7, -1.92]);
      glow(ctx, { at: [1.0, 1.7, -1.7], size: 3.2, color: '#9ac0ff', opacity: 0.6 });
      const peb = inked(ctx.env, new THREE.SphereGeometry(0.035, 8, 6), '#8a8a8a', { thick: 0.004 }); ctx.scene.add(peb);
      ctx.anim((t) => { peb.position.set(0.85, 1.55 + Math.abs(Math.sin(t * 3)) * 0.25, -1.88); });
    },
    particles: [{ count: 30, color: '#cfe0ff', size: 0.03, glow: true, box: [3, 2, 3], at: [0.5, 1.4, -0.5], rise: 0.02 }],
    captions: [{ text: 'Chapter Two: The Northern Road', x: 5, y: 5 }],
    sfx: [{ text: 'TAP. TAP.', x: 70, y: 40, size: 0.085, rot: -8 }],
    cam: { pos: [1.7, 1.9, 2.7], look: [0.2, 0.75, -1.0], fov: 52 } },
  { h: 1.15, gap: 0.03, ...LOOK.sunrise, gradeAmt: 0.25,
    sky: SKY.sunrise,
    set: [['ground', { color: '#4a5a3a', size: 200, grass: 300, grassArea: 14, grassColor: '#5a6a40' }]],
    chars: [{ who: 'jin', over: { top: '#d8d0c0', sleeves: 'none' }, pose: 'stand', poseX: { lArm: [-0.4, 0.0, 0.7], lElbow: -1.6, rArm: [0.0, 0, 0.4] }, expr: { brow: 0.3, open: 0.35, mouth: 'frown' }, at: [0, 1.6, -0.35], rot: 0, headTilt: 0.12 }],
    build: (ctx, THREE) => windowWall(ctx, THREE),
    bubbles: [{ text: "Whoever that is, you'd better have a good reason.", x: 50, y: 10, w: 62, to: hd('jin', 0, -0.35, 1.6) }],
    cam: { pos: [0.7, 0.7, 4.2], look: [0, 3.0, 0], fov: 46 } },

  // PAGE 2 — Daren at dawn
  { h: 1.1, gap: 0.12, ...LOOK.morning, fog: '#c8d4d8', fogNear: 5, fogFar: 30,
    sky: SKY.morning,
    set: [['ground', { color: '#5a7a46', size: 200, grass: 600, grassArea: 24, grassColor: '#6a8a50' }], ['fence', { at: [-4, 0, 9], n: 8 }], ['willow', { at: [-6, 0, 12], scale: 1.2 }]],
    chars: [{ who: 'daren', pose: 'stand', poseX: { rArm: [-2.0, 0, 0.3], rElbow: -2.0, lArm: [-0.7, 0, 0.3], lElbow: -1.2 }, expr: 'grin', at: [0, 0, 4.2], rot: R180, headTilt: -0.25 }],
    particles: [{ count: 50, color: '#e8eef0', size: 1.4, box: [16, 2, 12], at: [0, 1, 9], wind: 0.1, rise: 0.02 }],
    bubbles: [{ text: 'Get dressed! Theo found something!', x: 52, y: 12, w: 60, to: hd('daren', 0, 4.2) }],
    cam: { pos: [0, 3.4, 0.6], look: [0, 1.0, 4.2], fov: 48 } },
  { h: 1.0, gap: 0.03, ...LOOK.sunrise, gradeAmt: 0.25,
    sky: SKY.sunrise,
    set: [['ground', { color: '#4a5a3a', size: 200 }]],
    chars: [{ who: 'jin', over: { top: '#d8d0c0', sleeves: 'none' }, pose: 'stand', poseX: { torso: [0.35, 0, 0], rArm: [-1.1, 0, 0.1], rElbow: -2.5 }, expr: { brow: -0.1, open: 0.4, mouth: 'neutral' }, at: [0, 1.6, -0.3], rot: 0, headTilt: 0.08 }],
    build: (ctx, THREE) => windowWall(ctx, THREE),
    bubbles: [{ text: "It's barely morning.", x: 28, y: 14, w: 40, to: hd('jin', 0, -0.3, 1.6) }],
    cam: { pos: [0.15, 3.05, 0.8], look: [0, 3.05, -0.3], fov: 38 } },

  // PAGE 3 — The northern gate
  { h: 1.0, gap: 0.12, ...LOOK.morning,
    sky: SKY.morning,
    set: [['mountains', { far: '#a8b8c0', near: '#4a6a4a', layers: 3, h: 40, dist: 200 }], ['ground', { color: '#5a7a3a', grass: 800, grassArea: 40, grassColor: '#6a8a40' }], ['fence', { at: [0.5, 0, -1.6], n: 7 }]],
    chars: [{ who: 'theo', pose: 'holdBook', poseX: { rArm: [-1.6, 0, 0.1], rElbow: -1.9 }, props: [['map', 1]], expr: 'serious', at: [-2.2, 0, 0.2], rot: 0.4, headTilt: 0.2 },
      { who: 'mira', pose: 'armsCrossed', expr: 'unimpressed', at: [1.0, 0, -1.2], rot: 0.15 },
      { who: 'jin', pose: 'pockets', expr: 'neutral', at: [3.3, 0, 1.2], rot: -1.1 }],
    build: (ctx, THREE) => {
      for (const x of [-1.9, 1.9]) box(ctx, THREE, [0.3, 3.2, 0.3], [x, 1.6, -5], '#4a3a2a');
      box(ctx, THREE, [4.4, 0.3, 0.35], [0, 3.3, -5], '#3a2c20');
      for (const s of [-1, 1]) box(ctx, THREE, [1.6, 2.4, 0.1], [s * 1.2, 1.25, -5.9], '#5a4430', { rot: [0, s * -0.5, 0] });
      box(ctx, THREE, [0.14, 2.3, 0.14], [-3.6, 1.15, 0.6], '#4a3a2a'); box(ctx, THREE, [0.9, 0.22, 0.05], [-3.5, 2.0, 0.6], '#6a5238', { rot: [0, 0, 0.08] }); box(ctx, THREE, [0.8, 0.2, 0.05], [-3.65, 1.65, 0.6], '#6a5238', { rot: [0, 0, -0.1] });
      bread(ctx, THREE, 3.3 - Math.sin(1.1) * 0.1, 1.52, 1.2 + Math.cos(1.1) * 0.1, -1.1);
    },
    bubbles: [{ text: 'Why are we here?', x: 76, y: 14, w: 36, to: hd('jin', 3.3, 1.2) }],
    cam: { pos: [0.6, 1.7, 11.5], look: [0.6, 1.4, -1], fov: 42 } },
  { h: 1.15, gap: 0.03, ...LOOK.morning,
    sky: SKY.morning,
    set: [['ground', { color: '#5a7a3a', size: 100, grass: 400, grassArea: 12 }], ['mountains', { far: '#a8b8c0', near: '#4a6a4a', layers: 3, h: 40, dist: 200 }]],
    chars: [{ who: 'theo', pose: 'holdBook', poseX: { lArm: [-1.8, 0, 0.2], lElbow: -0.7, rArm: [-1.7, -0.3, 0.2], rElbow: -0.3 }, props: [['map', 1]], expr: { brow: 0.6, open: 0.8, mouth: 'smile' }, at: [-0.55, 0, 0], rot: 0.3 },
      { who: 'daren', pose: 'handOnHilt', expr: { brow: 0.5, open: 0.9, mouth: 'grin' }, at: [0.75, 0, 0.1], rot: -0.6, headTilt: 0.1 }],
    bubbles: [{ text: 'There\'s an abandoned watchtower on the old imperial road.', x: 34, y: 9, w: 56, to: hd('theo', -0.55, 0) },
      { text: 'It belonged to a martial sect!', x: 74, y: 25, w: 40, to: hd('daren', 0.75, 0.1) }],
    cam: { pos: [0.1, 1.4, 3.4], look: [0.1, 1.4, 0], fov: 44 } },

  // PAGE 4 — Ten years
  { h: 1.1, gap: 0.12, ...LOOK.morning,
    sky: SKY.morning,
    set: [['ground', { color: '#5a7a3a', size: 100, grass: 400, grassArea: 12 }], ['mountains', { far: '#a8b8c0', near: '#4a6a4a', layers: 3, h: 40, dist: 200 }]],
    chars: [{ who: 'daren', pose: 'point', expr: 'grin', at: [-1.1, 0, 0], rot: R180 / 2 - 0.4, headTilt: -0.1, poseX: { torso: [-0.08, -0.2, 0] } },
      { who: 'jin', pose: 'stand', poseX: { lArm: [-2.4, 0, 0.7], lElbow: -1.6, rArm: [-2.4, 0, 0.7], rElbow: -1.6 }, expr: { brow: -0.2, open: 0.4, mouth: 'smirk' }, at: [1.1, 0, 0.2], rot: -R180 / 2 + 0.35 }],
    bubbles: [{ text: "One day, Jin, I'm going to defeat you.", x: 28, y: 10, w: 48, to: hd('daren', -1.1, 0) },
      { text: "You've been saying that for ten years.", x: 74, y: 28, w: 46, to: hd('jin', 1.1, 0.2) }],
    cam: { pos: [0, 1.5, 4.4], look: [0, 1.45, 0], fov: 42 } },
  { h: 1.0, gap: 0.03, ...LOOK.morning,
    sky: SKY.morning,
    set: [['mountains', { far: '#7a9ac8', near: '#3a5a4a', layers: 4, h: 70, dist: 300 }], ['ground', { color: '#5a7a3a', grass: 900, grassArea: 70, grassColor: '#6a8a40' }],
      ['road', { path: [[0, 0, 10], [1, 0, -20], [-1, 0, -70]], width: 5, color: '#7a7060' }], ['pines', { at: [0, 0, -100], area: 220, depth: 25, count: 160, h: 16, color: '#1e2a1e' }]],
    chars: [{ who: 'theo', pose: 'walk', poseX: { rArm: [-1.3, 0, 0.5], rElbow: -1.0 }, expr: 'smile', at: [-2.3, 0, 0], rot: R180, headTurn: 0.6 },
      { who: 'mira', pose: 'walk', expr: 'neutral', at: [-0.8, 0, -0.3], rot: R180 },
      { who: 'daren', pose: 'walk', poseX: { lArm: [0.7, 0, 0.2], rArm: [-0.7, 0, 0.2] }, expr: 'grin', at: [0.8, 0, 0.2], rot: R180 },
      { who: 'jin', pose: 'walk', poseX: { lArm: [-2.4, 0, 0.7], lElbow: -1.6, rArm: [-2.4, 0, 0.7], rElbow: -1.6 }, expr: 'neutral', at: [2.3, 0, -0.1], rot: R180 }],
    bubbles: [{ text: 'Nine boundaries. The first three strengthen the body.', x: 50, y: 14, w: 66, to: hd('theo', -2.3, 0) }],
    cam: { pos: [0, 1.9, 6.5], look: [0, 1.6, -20], fov: 46 } },

  // PAGE 5 — The mountain and the dream
  { h: 1.1, gap: 0.12, ...LOOK.morning,
    sky: SKY.morning,
    set: [['ground', { color: '#5a7a3a', size: 100, grass: 400, grassArea: 12 }], ['mountains', { far: '#a8b8c0', near: '#4a6a4a', layers: 3, h: 40, dist: 200 }]],
    chars: [{ who: 'daren', pose: 'standWide', poseX: { lArm: [-0.2, 0, 1.2], rArm: [-0.2, 0, 1.2] }, expr: 'wide', at: [-0.9, 0, 0], rot: 0.3, headTilt: -0.1 },
      { who: 'mira', pose: 'armsCrossed', expr: { brow: 0.7, open: 0.6, mouth: 'smirk' }, at: [1.0, 0, 0.2], rot: -0.3 }],
    bubbles: [{ text: 'Aldric Valtheris split an entire mountain!', x: 34, y: 9, w: 56, to: hd('daren', -0.9, 0) },
      { text: 'Your grandfather also claimed he fought a dragon.', x: 74, y: 27, w: 44, to: hd('mira', 1.0, 0.2) }],
    cam: { pos: [0, 1.4, 3.9], look: [0, 1.4, 0], fov: 44 } },
  { h: 1.2, gap: 0.03, ...LOOK.sunrise, gradeAmt: 0.3,
    sky: SKY.sunrise,
    set: [['arena', { at: [0, 0, 0] }], ['banners', { y: 16, z: -30, gap: 9, w: 3, h: 8 }]],
    chars: [{ who: 'jin', pose: 'fistUp', props: [['sword', -1]], expr: 'shout', at: [0, 0, 0], rot: 0.2 }],
    glows: [{ at: [0, 3, -9], size: 22, color: '#ffd890', pulse: true }],
    particles: [{ count: 70, color: '#ffe0a0', size: 0.12, glow: true, box: [14, 8, 10], at: [0, 3, -2], wind: 0.8, rise: 0.2 }],
    captions: [{ text: 'For a moment, Jin imagined thousands shouting his name.', x: 5, y: 90 }],
    cam: { pos: [0.2, 0.3, 3.4], look: [0, 2.4, -1], fov: 58, roll: -0.05 } },

  // PAGE 6 — The watchtower
  { h: 1.0, gap: 0.12, ...LOOK.noon,
    sky: SKY.noon,
    set: [['mountains', { far: '#8aa0b8', near: '#4a6a4a', layers: 3, h: 50, dist: 300 }], ['ground', { color: '#5a7a3a', size: 400, grass: 600, grassArea: 50 }],
      ['road', { path: [[10, 0, 12], [3, 0, 0], [-6, 0, -14], [-3, 0, -50]], width: 4 }], ['pines', { at: [0, 0, -45], area: 150, depth: 25, count: 130, h: 13, color: '#24382a' }]],
    build: (ctx, THREE) => {
      const hill = inked(ctx.env, new THREE.SphereGeometry(8, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), '#4a5a30', { thick: 0.02 }); hill.scale.set(1, 0.35, 1); hill.position.set(0, 0, -6); ctx.scene.add(hill);
      const tw = inked(ctx.env, new THREE.CylinderGeometry(2.2, 2.5, 7, 10), '#7a7468', { thick: 0.025 }); tw.position.set(0, 6.3, -6); ctx.scene.add(tw);
      [[0, 0, 3.4], [1.5, 0, 3.0], [-1.8, 0, 2.7], [2.2, 0, 3.5], [-2.2, 0, 2.2], [0.8, 0, 3.7]].forEach(([a, , h], i) => { const ang = i * 1.05; box(ctx, THREE, [0.9, h * 0.2 + 0.2 * (i % 3), 0.7], [Math.cos(ang) * 2.2, 9.8 + (i % 3) * 0.25, -6 + Math.sin(ang) * 2.2], '#7a7468', { rot: [0, -ang, 0] }); });
      box(ctx, THREE, [1.0, 1.9, 0.2], [0, 3.8, -3.64], '#0a0806', { outline: false }); box(ctx, THREE, [1.3, 0.15, 0.3], [0, 4.8, -3.6], '#3a2a1e');
      for (const [a, y] of [[0.3, 4], [-0.2, 6.2], [0.7, 7.6], [-0.7, 5], [1.1, 6], [-1.0, 8], [0.0, 8.2]]) { const v = inked(ctx.env, new THREE.CapsuleGeometry(0.07, 1.6, 4, 6), '#3a6a30', { thick: 0.006 }); v.position.set(Math.sin(a) * 2.38, y, -6 + Math.cos(a) * 2.38); v.rotation.z = (a % 0.3) - 0.1; ctx.scene.add(v); }
      for (const y of [7, 8.6]) box(ctx, THREE, [0.6, 0.8, 0.2], [Math.sin(0.5) * 2.28, y, -6 + Math.cos(0.5) * 2.28], '#0a0806', { outline: false, rot: [0, -0.5, 0] });
      box(ctx, THREE, [1.8, 1.0, 1.2], [3.6, 0.6, -2.5], '#7a7468', { rot: [0.1, 0.4, 0.2] });
    },
    particles: [{ count: 30, color: '#ffffff', size: 0.3, glow: true, box: [30, 8, 20], at: [0, 6, -4], rise: 0.05 }],
    cam: { pos: [9, 3.0, 12], look: [0, 6, -6], fov: 46 } },
  { h: 1.2, gap: 0.03, ...LOOK.dust, fog: '#2a2018', fogNear: 6, fogFar: 26,
    bgColor: '#16120e',
    set: [['ground', { color: '#ffffff', tex: 'cobble', size: 30 }], ['stoneWall', { at: [-3, 3.5, -1], w: 14, h: 7, rot: R180 / 2 }], ['stoneWall', { at: [0, 3.5, -6], w: 14, h: 7, rot: 0 }],
      ['shaft', { at: [-0.8, 3.5, -1], w: 1.5, h: 7, rot: 0.28, color: '#e8d0a0', opacity: 0.2 }], ['shaft', { at: [2.0, 3.5, -3.5], w: 1.2, h: 7, rot: 0.3, color: '#e8d0a0', opacity: 0.16 }]],
    chars: [{ who: 'theo', pose: 'kneel', props: [['book', 1]], expr: { brow: 0.5, open: 0.8, mouth: 'smile' }, at: [-1.9, 0, 0.2], rot: -1.5, headTilt: 0.15 },
      { who: 'jin', pose: 'armsCrossed', expr: 'unimpressed', at: [1.4, 0, -2.4], rot: -0.3 }],
    build: (ctx, THREE) => {
      let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let row = 0; row < 5; row++) for (let i = 0; i < 9; i++) box(ctx, THREE, [0.01, 0.035, 0.08 + R() * 0.2], [-2.97, 1.0 + row * 0.28, -2.6 + i * 0.5 + R() * 0.2], '#1a1410', { outline: false });
      const p = inked(ctx.env, new THREE.CylinderGeometry(0.42, 0.5, 3.2, 8), '#7a7468', { thick: 0.02 }); p.position.set(2.2, 1.6, -2.9); ctx.scene.add(p);
      box(ctx, THREE, [0.9, 0.6, 0.8], [1.5, 0.3, -4.5], '#6a6458', { rot: [0, 0.4, 0] });
    },
    particles: [{ count: 80, color: '#e8d0a0', size: 0.03, glow: true, box: [6, 4, 6], at: [0, 2, -1], rise: 0.03 }],
    bubbles: [{ text: 'Look at these inscriptions!', x: 34, y: 10, w: 44, to: hd('theo', -1.9, 0.2, -0.45) },
      { text: 'Can we go home now?', x: 76, y: 20, w: 36, to: hd('jin', 1.4, -2.4) }],
    cam: { pos: [0.6, 1.5, 5.6], look: [-0.6, 1.0, -1], fov: 50 } },

  // PAGE 7 — Soldiers on the road
  { h: 1.1, gap: 0.12, ...LOOK.dust, fog: '#2a2018', fogNear: 6, fogFar: 26,
    bgColor: '#16120e',
    set: [['stoneWall', { at: [0, 3.5, -2.5], w: 14, h: 7, rot: 0 }], ['shaft', { at: [-1.4, 3.5, -1], w: 1.4, h: 7, rot: 0.3, color: '#e8d0a0', opacity: 0.2 }]],
    chars: [{ who: 'jin', pose: 'stand', poseX: { rArm: [-1.5, 0.2, 0.2], rElbow: -1.2 }, expr: { brow: 0.4, open: 0.9, mouth: 'neutral', lookX: 0.8 }, at: [0, 0, 0], rot: 0.15, headTurn: 0.8, headTilt: -0.05 }],
    sfx: [{ text: 'CLINK. CLINK.', x: 80, y: 88, size: 0.06, rot: 6 }],
    bubbles: [{ text: 'Wait. Quiet.', x: 28, y: 12, w: 34, to: hd('jin', 0, 0) }],
    cam: { pos: [0.3, 1.5, 2.1], look: [0, 1.4, 0], fov: 40 } },
  { h: 1.2, gap: 0.03, ...LOOK.noon,
    sky: SKY.noon,
    set: [['ground', { color: '#5a7a3a', size: 400, grass: 500, grassArea: 40 }], ['road', { path: [[0, 0, 10], [0, 0, -30], [0, 0, -80]], width: 4.5 }], ['carriage', { at: [0, 0, -26], rot: 0 }],
      ['pines', { at: [0, 0, -50], area: 90, depth: 25, count: 100, h: 13, clear: 6, clearZ: -20, color: '#24382a' }], ['mountains', { far: '#8aa0b8', near: '#4a6a4a', layers: 3, h: 50, dist: 250 }]],
    chars: [{ who: 'mira', pose: 'reach', expr: 'serious', at: [0.2, 6.4, 3.9], rot: R180, poseX: { rArm: [-1.1, 0, 0.1], lArm: [0.1, 0, 0.1] } },
      ...[-2.6, 2.6].flatMap((x, k) => [0, 1, 2, 3, 4, 5].map((i) => ({ who: 'soldier', pose: 'walk', expr: 'cold', at: [x, 0, -17 - i * 3.2], rot: R180, over: { cloak: '#e8e4da', seed: 40 + i + k * 6 } })))],
    build: (ctx, THREE) => {
      box(ctx, THREE, [3.4, 0.8, 0.6], [0, 6.8, 3.0], '#7a7468'); box(ctx, THREE, [3, 7, 0.6], [-3.3, 3.5, 3.0], '#7a7468'); box(ctx, THREE, [3, 7, 0.6], [3.3, 3.5, 3.0], '#7a7468');
      box(ctx, THREE, [3.4, 0.6, 0.6], [0, 6.1, 3.0], '#7a7468');
    },
    bubbles: [{ text: "That's House Aurelion.", x: 66, y: 12, w: 44, to: [0.2, 7.9, 3.9] }],
    cam: { pos: [0.4, 8.0, 7.5], look: [0, 0.5, -24], fov: 42 } },

  // PAGE 8 — Ambush
  { h: 1.15, gap: 0.12, ...LOOK.forestDim,
    sky: SKY.overcast,
    set: [['ground', { color: '#3a4a2a', size: 300, grass: 300, grassArea: 20 }], ['road', { path: [[0, 0, 12], [0, 0, -30]], width: 5 }], ['pines', { at: [0, 0, -14], area: 70, depth: 40, count: 150, h: 13, clear: 4, clearZ: -6 }]],
    chars: [{ who: 'garrick', pose: 'sit', poseX: { lLeg: [-0.7, 0, 0.5], lKnee: 0.6, rLeg: [-0.7, 0, -0.5], rKnee: 0.6, lArm: [-3.0, 0, 0.15], lElbow: -0.1 }, expr: 'serious', at: [0, 0.85, 0], rot: 0, headTurn: 0.3 },
      ...[[-0.8, -3.2], [0.9, -4.6], [-1.0, -6.6], [0.8, -8.2]].map(([x, z], i) => ({ who: 'soldier', pose: 'stand', expr: 'cold', at: [x, 0, z], rot: 0, over: { cloak: '#e8e4da', seed: 40 + i } }))],
    build: (ctx, THREE) => horse(ctx, THREE, [0, 0, 0], 0),
    particles: [{ count: 40, color: '#8a8a80', size: 0.9, box: [10, 4, 14], at: [0, 2, -4], wind: 0.1, rise: 0.05 }],
    bubbles: [{ text: "Something's wrong.", x: 68, y: 14, w: 36, to: hd('garrick', 0, 0, 0.85) }],
    cam: { pos: [3.2, 2.0, 5.2], look: [0, 1.8, 0.4], fov: 42 } },
  { h: 1.2, gap: 0.03, ...LOOK.storm, gradeAmt: 0.4,
    sky: SKY.storm,
    set: [['ground', { color: '#3a3a2e', size: 300 }], ['road', { path: [[0, 0, 14], [0, 0, -40]], width: 6 }], ['pines', { at: [0, 0, -12], area: 90, depth: 40, count: 160, h: 13, clear: 4, clearZ: -6 }]],
    chars: [...[[-1.2, 0], [1.2, -1.5], [-1.0, -3.5], [1.0, -5.0], [0, 2.2]].map(([x, z], i) => ({ who: 'soldier', pose: 'guard', expr: 'shout', at: [x, 0, z], rot: i % 2 ? -1.0 : 1.0, over: { cloak: '#e8e4da', seed: 40 + i } })),
      ...[[-7, 1.5, 1.2], [-6.2, -2.5, 1.4], [-8, -5.5, 1.0], [7, 0.5, -1.2], [6.4, -3.5, -1.4], [8, -6, -1.0], [-5, 4.5, 1.2]].map(([x, z, r], i) => ({ who: 'bandit', pose: i % 2 ? 'swing' : 'run', expr: 'shout', at: [x, 0, z], rot: r, over: { seed: 70 + i } }))],
    build: (ctx, THREE) => arrows(ctx, THREE, 60, [0, 3, -2, 18, 6, 16], 3),
    particles: [{ count: 120, color: '#8a7a60', size: 0.5, box: [18, 3, 18], at: [0, 1, -2], wind: 0.6, rise: 0.1 }],
    speed: { type: 'radial', focus: [50, 55], clear: 0.35, count: 70, opacity: 0.55, color: '#f4e2c0' },
    sfx: [{ text: 'AMBUSH!', x: 50, y: 14, size: 0.2, rot: -6, style: 'red' }],
    cam: { pos: [0, 3.0, 10], look: [0, 1.3, -3], fov: 58 } },

  // PAGE 9 — Energy projection
  { h: 1.15, gap: 0.12, ...LOOK.storm, gradeAmt: 0.35,
    sky: SKY.storm,
    set: [['ground', { color: '#3a3a2e', size: 200 }], ['road', { path: [[-8, 0, 4], [10, 0, -6]], width: 6 }], ['pines', { at: [0, 0, -16], area: 60, depth: 20, count: 90, h: 13 }]],
    chars: [{ who: 'garrick', pose: 'swing', expr: 'shout', at: [0, 0, 0], rot: R180 / 2 },
      { who: 'bandit', pose: 'fall', expr: 'surprised', at: [4.3, 1.4, -1.0], rot: -R180 / 2, over: { seed: 71 } },
      { who: 'bandit', pose: 'fall', expr: 'shout', at: [5.4, 2.3, 0.8], rot: -1.2, over: { seed: 72 } },
      { who: 'bandit', pose: 'fall', expr: 'surprised', at: [3.7, 0.9, 1.6], rot: -2.0, over: { seed: 73 } }],
    build: (ctx, THREE) => {
      const arc = 1.5, g = new THREE.TorusGeometry(2.4, 0.11, 6, 36, arc); g.rotateZ(-arc / 2); g.rotateX(-Math.PI / 2);
      const m = basic(ctx, THREE, g, '#8fd8ff', [0.2, 1.2, 0]); m.rotation.x = 1.0;
      const m2 = basic(ctx, THREE, new THREE.TorusGeometry(2.5, 0.3, 6, 36, arc).rotateZ(-arc / 2).rotateX(-Math.PI / 2), '#3a90ff', [0.2, 1.2, 0], { op: 0.35, add: true }); m2.rotation.x = 1.0;
      glow(ctx, { at: [2.2, 1.3, 0], size: 4, color: '#6ab8ff', pulse: true });
      for (let i = 0; i < 4; i++) box(ctx, THREE, [0.5, 0.5, 0.06], [3.8 + i * 0.5, 1.5 + (i % 2) * 1.0, -0.5 + i * 0.4], '#5a4a38', { rot: [i, i * 0.8, i * 0.4] });
    },
    particles: [{ count: 90, color: '#ffe8b0', size: 0.08, glow: true, box: [6, 4, 4], at: [4.2, 1.8, 0], wind: 1.2, rise: 0.2 }, { count: 50, color: '#7a6a50', size: 0.5, box: [8, 3, 6], at: [3, 1, 0], wind: 0.6, rise: 0.05 }],
    flash: { x: 66, y: 46, r: 28, color: '#cfeaff', opacity: 0.45 },
    speed: { type: 'radial', focus: [62, 46], clear: 0.3, count: 60, opacity: 0.5, color: '#f4e2c0' },
    bubbles: [{ text: 'FORMATION!', x: 26, y: 12, w: 36, kind: 'shout', to: hd('garrick', 0, 0) }],
    sfx: [{ text: 'SHAAA!', x: 62, y: 84, size: 0.15, rot: -10 }],
    cam: { pos: [0.5, 1.3, 6.5], look: [1.8, 1.3, 0], fov: 50, roll: 0.1 } },
  { h: 1.1, gap: 0.03, ...LOOK.system, bgColor: '#080c14', fog: '#080c14',
    set: [],
    chars: [{ who: 'jin', pose: 'kneel', expr: 'wide', at: [-0.95, 0, -0.4], rot: 0.15, headTilt: 0.2 },
      { who: 'daren', pose: 'kneel', poseX: { lArm: [-1.0, 0, 0.2], rArm: [-1.0, 0, 0.2] }, expr: 'surprised', at: [0.05, 0, -0.45], rot: 0, headTilt: 0.2 },
      { who: 'theo', pose: 'kneel', expr: 'surprised', at: [1.0, 0, -0.4], rot: -0.15, headTilt: 0.2 }],
    build: (ctx, THREE) => {
      box(ctx, THREE, [1.4, 3, 0.5], [-2.3, 1.5, 0.3], '#6a6a72'); box(ctx, THREE, [1.4, 3, 0.5], [2.3, 1.5, 0.3], '#6a6a72');
      box(ctx, THREE, [3.2, 0.95, 0.5], [0, 0.47, 0.3], '#6a6a72'); box(ctx, THREE, [3.2, 1.0, 0.5], [0, 2.6, 0.3], '#6a6a72');
      glow(ctx, { at: [0, 1.3, 1.6], size: 4.5, color: '#6ab0ff', pulse: true, opacity: 0.55 });
    },
    particles: [{ count: 30, color: '#9ac8ff', size: 0.04, glow: true, box: [3, 2, 2], at: [0, 1.4, 0.6], rise: 0.03 }],
    bubbles: [{ text: 'Internal energy projection.', x: 70, y: 10, w: 44, to: hd('theo', 1.0, -0.4, -0.35) }],
    cam: { pos: [0, 1.75, 3.2], look: [0, 1.1, 0], fov: 44 } },

  // PAGE 10 — The axe
  { h: 1.1, gap: 0.12, ...LOOK.dust, gradeAmt: 0.45,
    sky: SKY.overcast,
    set: [['ground', { color: '#4a4430', size: 200, grass: 200, grassArea: 14 }], ['road', { path: [[-12, 0, 0], [12, 0, 0]], width: 7 }], ['pines', { at: [0, 0, -16], area: 70, depth: 20, count: 110, h: 13 }]],
    chars: [{ who: 'vargos', pose: 'stand', poseX: { rArm: [-0.4, 0, 0.3], rElbow: -2.3 }, props: [['axe', -1]], expr: { brow: 0.1, open: 0.5, mouth: 'smirk' }, at: [2.6, 0, 0], rot: -R180 / 2 + 0.2 },
      { who: 'garrick', pose: 'guard', expr: 'angry', at: [-2.4, 0, 0.3], rot: R180 / 2 - 0.1 },
      { who: 'bandit', pose: 'lie', expr: 'closed', at: [-0.2, 0, 1.6], rot: 1.5 }, { who: 'bandit', pose: 'lie', expr: 'closed', at: [1.0, 0, -1.2], rot: 0.4, over: { seed: 72 } }],
    particles: [{ count: 50, color: '#5a5a58', size: 1.4, box: [14, 5, 6], at: [0, 2, -1], wind: 0.2, rise: 0.12 }],
    bubbles: [{ text: "Leave the chest. I'll let your remaining men live.", x: 70, y: 10, w: 52, to: hd('vargos', 2.6, 0) },
      { text: 'Then come and take it.', x: 26, y: 26, w: 40, to: hd('garrick', -2.4, 0.3) }],
    cam: { pos: [0, 1.5, 10.5], look: [0, 1.6, 0], fov: 44 } },
  { h: 1.3, gap: 0.03, ...LOOK.storm, gradeAmt: 0.45,
    sky: SKY.storm,
    set: [['ground', { color: '#3a3a2e', size: 200 }], ['road', { path: [[-12, 0, 0], [12, 0, 0]], width: 7 }]],
    chars: [{ who: 'vargos', pose: 'swing', props: [['axe', -1]], expr: 'shout', at: [2.0, 0.2, 0], rot: -R180 / 2 },
      { who: 'garrick', pose: 'swing', expr: 'shout', at: [-2.0, 0.2, 0], rot: R180 / 2 },
      { who: 'bandit', pose: 'fall', expr: 'surprised', at: [-5.5, 1.4, -2.0], rot: 1.0, over: { seed: 71 } }, { who: 'bandit', pose: 'fall', expr: 'surprised', at: [5.5, 2.0, -2.5], rot: -1.0, over: { seed: 72 } }],
    build: (ctx, THREE) => {
      basic(ctx, THREE, new THREE.RingGeometry(0.4, 0.62, 40), '#ffffff', [0, 1.9, 0.2], { op: 0.95 }); basic(ctx, THREE, new THREE.RingGeometry(0.9, 1.5, 40), '#fff0c8', [0, 1.9, 0.1], { op: 0.45, add: true });
      basic(ctx, THREE, new THREE.RingGeometry(2.1, 2.3, 40), '#ffffff', [0, 1.9, 0], { op: 0.6, add: true });
      glow(ctx, { at: [0, 1.9, 0.4], size: 5, color: '#ffffff', pulse: true });
      for (let i = 0; i < 9; i++) box(ctx, THREE, [0.6, 0.3, 0.5], [(i - 4) * 0.9, 0.5 + (i % 3) * 0.5, -1 + (i % 2)], '#5a5448', { rot: [i, i * 1.3, 0.4] });
      for (let i = 0; i < 6; i++) box(ctx, THREE, [0.04, 0.02, 1.4 + i * 0.3], [-2 + i * 0.8, 0.04, 0.4], '#0a0a0a', { outline: false, rot: [0, i * 0.5 - 1.2, 0] });
    },
    particles: [{ count: 100, color: '#a09070', size: 0.15, box: [10, 5, 4], at: [0, 1.5, 0.5], wind: 0.1, rise: 0.4 }],
    flash: { x: 50, y: 40, r: 55, color: '#ffffff', opacity: 0.75 },
    speed: { type: 'radial', focus: [50, 40], clear: 0.22, count: 80, opacity: 0.7, color: '#fff0d0' },
    sfx: [{ text: 'BOOOOM!', x: 50, y: 82, size: 0.2, rot: -4, style: 'red' }],
    cam: { pos: [0, 1.7, 6.2], look: [0, 1.9, 0], fov: 52, roll: 0.05 } },

  // PAGE 11 — The chest
  { h: 1.15, gap: 0.12, ...LOOK.forestDim,
    sky: SKY.noon,
    set: [['ground', { color: '#3a4a2a', size: 300, grass: 400, grassArea: 20 }], ['pines', { at: [0, 0, -18], area: 70, depth: 20, count: 130, h: 13 }]],
    chars: [{ who: 'garrick', pose: 'kneel', poseX: { lArm: [-0.1, 0, 0.5] }, expr: 'shout', at: [-0.5, 0, 1.5], rot: 1.45, headTilt: -0.1 },
      { who: 'soldier', pose: 'run', expr: 'wide', at: [2.6, 0, -2.5], rot: 1.2, over: { cloak: '#e8e4da', seed: 45 } }],
    build: (ctx, THREE) => {
      basic(ctx, THREE, new THREE.CapsuleGeometry(0.1, 0.08, 4, 8), '#7a1a18', [-0.52, 0.97, 1.6], { rot: [0, 0, 1.2] });
      box(ctx, THREE, [0.36, 0.26, 0.26], [2.75, 0.95, -2.2], '#3a3028', { thick: 0.008 });
    },
    particles: [{ count: 60, color: '#6a6a66', size: 1.2, box: [16, 6, 8], at: [0, 3, -8], wind: 0.2, rise: 0.15 }],
    bubbles: [{ text: 'RUN!', x: 30, y: 14, w: 28, kind: 'shout', to: hd('garrick', -0.5, 1.5, -0.5) }],
    cam: { pos: [0, 1.3, 5.6], look: [0.3, 1.2, -0.5], fov: 48 } },
  { h: 1.2, gap: 0.03, ...LOOK.forestDim,
    sky: SKY.noon,
    set: [['ground', { color: '#3a4a2a', size: 300, grass: 500, grassArea: 14 }], ['pines', { at: [0, 0, -14], area: 70, depth: 30, count: 120, h: 13, clear: 3, clearZ: -2 }], ['rocks', { at: [0.5, 0, -0.2], area: 0.3, count: 1, size: 0.5, color: '#5a5a58' }],
      ['shaft', { at: [1.6, 4, -2], w: 2.4, h: 9, rot: 0.2, color: '#ffe8b0', opacity: 0.22 }]],
    chars: [{ who: 'soldier', pose: 'fall', expr: 'wide', at: [-1.9, 0.55, 0.2], rot: R180 / 2, over: { cloak: '#e8e4da', seed: 45 } }],
    build: (ctx, THREE) => {
      box(ctx, THREE, [0.4, 0.22, 0.28], [0.3, 0.45, 0.1], '#3a3028', { rot: [0, 0.3, 0.2] }); box(ctx, THREE, [0.4, 0.06, 0.28], [0.35, 0.8, -0.1], '#3a3028', { rot: [0, 0.3, 1.2] });
      const r = ring(ctx, THREE, [1.2, 2.6, 0], [0.9, 0, 0.4], 0.09); ctx.anim((t) => { r.rotation.x += 0.2; r.rotation.y += 0.13; });
      const path = new THREE.CatmullRomCurve3([new THREE.Vector3(0.4, 0.8, 0), new THREE.Vector3(0.7, 1.7, 0), new THREE.Vector3(1.2, 2.6, 0)]);
      basic(ctx, THREE, new THREE.TubeGeometry(path, 16, 0.012, 4), '#fff0c8', [0, 0, 0.05], { op: 0.7, add: true });
      glow(ctx, { at: [0.35, 0.8, 0], size: 1.6, color: '#ffe0a0', pulse: true }); glow(ctx, { at: [1.2, 2.6, 0], size: 0.9, color: '#a090ff', pulse: true });
    },
    particles: [{ count: 70, color: '#ffe8b0', size: 0.04, glow: true, box: [4, 4, 3], at: [1, 2, 0], rise: 0.05 }],
    sfx: [{ text: 'CRACK!', x: 56, y: 76, size: 0.15, rot: -10 }],
    cam: { pos: [0, 1.4, 6.0], look: [0.6, 1.5, 0], fov: 46 } },

  // PAGE 12 — Find it
  { h: 1.15, gap: 0.12, ...LOOK.dust, gradeAmt: 0.45,
    sky: SKY.overcast,
    set: [['ground', { color: '#4a4430', size: 200 }], ['road', { path: [[-12, 0, 0], [12, 0, 0]], width: 7 }], ['pines', { at: [0, 0, -16], area: 70, depth: 20, count: 110, h: 13 }]],
    chars: [{ who: 'vargos', pose: 'point', poseX: { lArm: [0.1, 0, 0.2] }, expr: 'shout', at: [0, 0, 0], rot: 0.15, headTilt: -0.05 },
      ...[[-4, -7], [3.5, -9], [-1.5, -12], [2, -6]].map(([x, z], i) => ({ who: 'bandit', pose: 'run', expr: 'wide', at: [x, 0, z], rot: R180 + (i - 1.5) * 0.3, over: { seed: 70 + i } }))],
    build: (ctx, THREE) => {
      box(ctx, THREE, [0.9, 0.55, 0.65], [-1.5, 0.28, 1.4], '#3a3028', { rot: [0, 0.4, 0.1] }); box(ctx, THREE, [0.9, 0.08, 0.65], [-1.9, 0.75, 1.0], '#3a3028', { rot: [0.2, 0.4, 1.0] });
    },
    particles: [{ count: 40, color: '#8a7a60', size: 0.6, box: [14, 2, 10], at: [0, 1, -6], wind: 0.4, rise: 0.05 }],
    bubbles: [{ text: 'FIND IT!', x: 74, y: 16, w: 34, kind: 'shout', to: hd('vargos', 0, 0) }],
    cam: { pos: [0.6, 0.7, 4.2], look: [0, 1.8, 0], fov: 48, roll: 0.08 } },
  { h: 1.2, gap: 0.03, ...LOOK.darkChamber, fog: '#0a0806',
    bgColor: '#0a0806',
    set: [['ground', { color: '#ffffff', tex: 'cobble', size: 30 }], ['shaft', { at: [0.3, 3, -0.2], w: 1.2, h: 7, rot: 0.15, color: '#e8d0a0', opacity: 0.25 }]],
    chars: [{ who: 'jin', pose: 'kneel', poseX: { lArm: [-1.0, 0, 0.2], rArm: [-0.9, 0, 0.2] }, expr: { brow: 0.5, open: 1.0, mouth: 'neutral', lookY: -0.8 }, at: [0, 0, -0.5], rot: 0, headTilt: 0.2 }],
    build: (ctx, THREE) => {
      const r = ring(ctx, THREE, [0.05, 0.03, 0.55], [Math.PI / 2 - 0.15, 0, 0], 0.09);
      glow(ctx, { at: [0.05, 0.1, 0.55], size: 0.8, color: '#c8d0ff', pulse: true });
    },
    particles: [{ count: 40, color: '#e8d0a0', size: 0.02, glow: true, box: [2, 1.5, 2], at: [0, 0.7, 0], rise: 0.02 }],
    sfx: [{ text: 'CLINK.', x: 72, y: 62, size: 0.09, rot: -8 }],
    captions: [{ text: 'Something ancient stirred.', x: 5, y: 5 }, { text: 'End of Chapter Two', x: 50, y: 92, center: true }],
    cam: { pos: [0.5, 0.22, 1.5], look: [0, 0.35, -0.3], fov: 52 } },
].map(fin);
