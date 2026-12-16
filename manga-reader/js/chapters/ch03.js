// Chapter 3 — A Promise for Tomorrow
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
const ring = (ctx, THREE, pos, rot = [Math.PI / 2, 0, 0], r = 0.07) => {
  const m = inked(ctx.env, new THREE.TorusGeometry(r, r * 0.22, 8, 24), '#121216', { thick: 0.004 }); m.position.set(...pos); m.rotation.set(...rot); ctx.scene.add(m); return m;
};
const R180 = Math.PI;

const bed = (ctx, THREE) => {
  box(ctx, THREE, [1.1, 0.3, 2.3], [0, 0.2, -0.85], '#5a4028'); box(ctx, THREE, [0.95, 0.12, 2.1], [0, 0.4, -0.85], '#8a7a62', { outline: false });
};
const pinkJin = { skin: '#d8a088' }, pinkMira = { skin: '#eab4a0' };

export default [
  // PAGE 1 — The ring in the grass
  { h: 1.2, gap: 0, ...LOOK.forestDim, gradeAmt: 0.4,
    sky: SKY.morning,
    set: [['ground', { color: '#4a5a2e', size: 300, grass: 900, grassArea: 14, grassColor: '#5a6a34' }], ['pines', { at: [0, 0, -14], area: 60, depth: 40, count: 140, h: 13, color: '#24382a' }]],
    chars: [{ who: 'jin', pose: 'kneel', poseX: { rArm: [-1.2, 0, 0.1], rElbow: -0.1 }, expr: { brow: 0.5, open: 1.0, mouth: 'neutral', lookY: -0.8 }, at: [0.2, 0, 0.3], rot: 0.5, headTilt: 0.25 }],
    build: (ctx, THREE) => {
      const b = inked(ctx.env, new THREE.DodecahedronGeometry(1.1, 1), '#4a5a3a', { thick: 0.02 }); b.scale.set(1.3, 0.9, 1); b.position.set(-1.0, 0.7, -0.5); ctx.scene.add(b);
      const b2 = inked(ctx.env, new THREE.DodecahedronGeometry(0.5, 0), '#5a6a46', { thick: 0.015 }); b2.position.set(-1.7, 0.3, 0.3); ctx.scene.add(b2);
      ring(ctx, THREE, [0.95, 0.05, 0.9], [Math.PI / 2, 0, 0], 0.07);
    },
    particles: [{ count: 40, color: '#8a8a84', size: 3, box: [30, 6, 6], at: [0, 6, -26], wind: 0.2, rise: 0.12 }],
    captions: [{ text: 'Chapter Three: A Promise for Tomorrow', x: 5, y: 5 }],
    cam: { pos: [2.4, 1.2, 3.6], look: [0.2, 0.6, 0.2], fov: 48 } },
  { h: 1.0, gap: 0.03, ...LOOK.forestDim, gradeAmt: 0.45,
    bgColor: '#1a2418',
    set: [['ground', { color: '#3a4a2a', size: 20, grass: 700, grassArea: 2.5, grassColor: '#4a5a34' }]],
    build: (ctx, THREE) => {
      const r = ring(ctx, THREE, [0.08, 0.03, 0], [Math.PI / 2, 0, 0], 0.12);
      for (let i = 0; i < 10; i++) { const a = i * 0.62; box(ctx, THREE, [0.012, 0.004, 0.02], [0.08 + Math.cos(a) * 0.12, 0.052, Math.sin(a) * 0.12], '#c8d0e0', { outline: false, rot: [0, -a, 0] }); }
      for (let k = 0; k < 3; k++) { const f = inked(ctx.env, new THREE.CapsuleGeometry(0.014, 0.1, 4, 8).rotateZ(Math.PI / 2), '#cfa583', { thick: 0.003 }); f.position.set(-0.12, 0.045 + k * 0.001, -0.025 + k * 0.026); f.rotation.y = (k - 1) * 0.06; ctx.scene.add(f); }
      basic(ctx, THREE, new THREE.RingGeometry(0.02, 0.07, 32).rotateX(-Math.PI / 2), '#bfe0ff', [-0.02, 0.058, 0], { op: 0.6, add: true });
      glow(ctx, { at: [-0.02, 0.07, 0], size: 0.35, color: '#9ac8ff', pulse: true });
    },
    particles: [{ count: 25, color: '#bfe0ff', size: 0.012, glow: true, box: [0.6, 0.3, 0.4], at: [0, 0.15, 0], rise: 0.01 }],
    bubbles: [{ text: 'I WANT EVERY INCH OF THIS FOREST SEARCHED!', x: 55, y: 16, w: 78, kind: 'shout', tail: [97, -6] }],
    cam: { pos: [0.1, 0.34, 0.46], look: [0.0, 0.03, 0.0], fov: 40 } },

  // PAGE 2 — Hidden
  { h: 1.15, gap: 0.12, ...LOOK.forestDim,
    sky: SKY.morning,
    set: [['ground', { color: '#4a5a2e', size: 300, grass: 600, grassArea: 24 }], ['pines', { at: [0, 0, -10], area: 50, depth: 40, count: 140, h: 13, color: '#24382a' }], ['road', { path: [[-30, 0, -40], [0, 0, -42], [30, 0, -40]], width: 4 }]],
    chars: [{ who: 'jin', pose: 'pockets', expr: { brow: 0.4, open: 0.8, mouth: 'frown', lookX: 0.8 }, at: [0, 0, 0], rot: -0.5, headTurn: 1.1 },
      ...[[-10, -38], [-6, -41], [-1, -40], [5, -42], [9, -39]].map(([x, z], i) => ({ who: 'bandit', pose: 'walk', expr: 'cold', at: [x, 0, z], rot: 1.6 + i * 0.2, over: { seed: 70 + i } }))],
    particles: [{ count: 30, color: '#8a8a84', size: 2.5, box: [30, 5, 6], at: [0, 6, -30], wind: 0.2, rise: 0.1 }],
    bubbles: [{ text: 'JIN!', x: 80, y: 10, w: 26, kind: 'shout', tail: [100, -4] }, { text: "I'm here!", x: 26, y: 14, w: 32, to: hd('jin', 0, 0) }],
    cam: { pos: [-1.0, 1.4, 3.2], look: [0.3, 1.3, -1], fov: 46 } },
  { h: 1.15, gap: 0.03, ...LOOK.forestDim,
    sky: SKY.morning,
    set: [['ground', { color: '#4a5a2e', size: 300, grass: 800, grassArea: 14 }], ['pines', { at: [0, 0, -12], area: 30, depth: 40, count: 110, h: 14, clear: 1.2, clearZ: -4, color: '#24382a' }],
      ['shaft', { at: [-1.5, 4, -6], w: 2, h: 9, rot: 0.25, color: '#ffe8b0', opacity: 0.2 }], ['shaft', { at: [2.5, 4, -9], w: 2.4, h: 9, rot: 0.25, color: '#ffe8b0', opacity: 0.16 }]],
    chars: [{ who: 'jin', pose: 'run', expr: 'determined', at: [0, 0, 0], rot: R180 }],
    build: (ctx, THREE) => {
      let s = 11; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 70; i++) for (let k = 0; k < 4; k++) { const f = inked(ctx.env, new THREE.ConeGeometry(0.06, 0.8 + R() * 0.5, 4), '#3a6a30', { thick: 0.004 }); const x = (R() - 0.5) * 12, z = 1 - R() * 14; f.position.set(x + (k - 1.5) * 0.12, 0.35, z); f.rotation.set((R() - 0.5) * 0.7, 0, (R() - 0.5) * 0.9); ctx.scene.add(f); }
    },
    particles: [{ count: 70, color: '#8aa040', size: 0.1, box: [6, 3, 6], at: [0, 1.2, -1.5], wind: 0.6, rise: 0.4 }],
    captions: [{ text: 'Neither Daren nor the others had seen the ring.', x: 5, y: 5 }],
    cam: { pos: [0.3, 1.0, 3.8], look: [0, 1.9, -4], fov: 56 } },

  // PAGE 3 — The stream
  { h: 1.05, gap: 0.12, ...LOOK.forestDim, gradeAmt: 0.45,
    sky: SKY.overcast,
    set: [['ground', { color: '#3a4a2a', size: 200, grass: 400, grassArea: 14 }], ['river', { at: [0, 0.03, -3], rot: 0, width: 4 }], ['pines', { at: [0, 0, -12], area: 50, depth: 30, count: 100, h: 16, color: '#24382a' }],
      ['rocks', { at: [0, 0, -3], area: 7, count: 8, size: 0.35, color: '#5a5a58' }]],
    chars: [{ who: 'mira', pose: 'sitKnees', expr: 'sad', at: [-3.0, -0.4, 0.8], rot: 0.3, headTilt: 0.2 },
      { who: 'theo', pose: 'sit', poseX: { rArm: [-2.0, 0, 0.2], rElbow: -2.2 }, expr: 'sad', at: [-1.2, 0, 0.4], rot: 0.3 },
      { who: 'daren', pose: 'standWide', expr: 'angry', at: [0.9, 0, -0.3], rot: 0.2 },
      { who: 'jin', pose: 'pockets', expr: { brow: 0.3, open: 0.6, mouth: 'frown', lookX: -0.5 }, at: [3.1, 0, 0.2], rot: -0.4 }],
    build: (ctx, THREE) => {
      box(ctx, THREE, [0.8, 0.44, 0.7], [-1.2, 0.22, 0.4], '#5a5a58', { rot: [0, 0.3, 0] });
      const t = inked(ctx.env, new THREE.CylinderGeometry(0.28, 0.34, 9, 8), '#3a2c20', { thick: 0.02 }); t.position.set(3.7, 4.5, -0.3); ctx.scene.add(t);
    },
    bubbles: [{ text: 'Did you see that captain? He cut through those men like they were nothing.', x: 55, y: 11, w: 70, to: hd('daren', 0.9, -0.3) }],
    cam: { pos: [0.2, 1.6, 8.8], look: [0.2, 1.0, 0], fov: 44 } },
  { h: 1.1, gap: 0.03, ...LOOK.forestDim, gradeAmt: 0.45,
    sky: SKY.overcast,
    set: [['ground', { color: '#3a4a2a', size: 200 }], ['river', { at: [0, 0.03, -2.5], rot: 0, width: 4 }], ['pines', { at: [0, 0, -12], area: 30, depth: 30, count: 60, h: 14, color: '#24382a' }]],
    chars: [{ who: 'theo', pose: 'sit', expr: { brow: 0.3, open: 0.5, mouth: 'neutral', lookY: -0.9 }, at: [0, 0, 0], rot: 0, headTilt: 0.4 }],
    build: (ctx, THREE) => box(ctx, THREE, [0.8, 0.44, 0.7], [0, 0.22, 0], '#5a5a58'),
    glows: [{ at: [-0.5, 0.5, -1.2], size: 0.5, color: '#cfe0ff', pulse: true }, { at: [0.6, 0.4, -1.5], size: 0.4, color: '#cfe0ff', pulse: true }],
    bubbles: [{ text: 'He was probably a fourth-boundary practitioner.', x: 60, y: 16, w: 52, to: hd('theo', 0, 0, -0.4) }],
    cam: { pos: [0.1, 1.2, 1.05], look: [0, 1.15, 0], fov: 40 } },

  // PAGE 4 — The fork in the road
  { h: 1.0, gap: 0.12, ...LOOK.sunset,
    sky: { ...SKY.sunset, sun: [-0.5, 0.06, -1] },
    set: [['ground', { color: '#8a7a3a', size: 400, grass: 1400, grassArea: 40, grassColor: '#a08a3a' }], ['mountains', { far: '#b06a6a', near: '#4a3a3a', layers: 4, h: 50, dist: 250 }],
      ['road', { path: [[0, 0, 14], [0, 0, 0], [-3, 0, -14], [-8, 0, -45]], width: 3 }], ['road', { path: [[0, 0, 0], [3, 0, -14], [9, 0, -45]], width: 3 }]],
    chars: [{ who: 'daren', pose: 'standWide', poseX: { lArm: [0, 0, 2.8], rArm: [0, 0, 2.8] }, expr: { brow: 0.1, open: 0.8, mouth: 'smile' }, at: [-2.7, 0, 1.2], rot: 0.3 },
      { who: 'theo', pose: 'stand', poseX: { rArm: [-0.7, 0, 0.5], rElbow: -1.6 }, expr: 'neutral', at: [-1.1, 0, 0.2], rot: 0.25 },
      { who: 'mira', pose: 'stand', expr: 'smile', at: [0.9, 0, 1.0], rot: -0.2 },
      { who: 'jin', pose: 'stand', expr: 'smirk', at: [2.2, 0, 1.2], rot: -0.3 }],
    glows: [{ at: [-14, 4, -40], size: 14, color: '#ffc070', pulse: true }],
    particles: [{ count: 40, color: '#ffd090', size: 0.1, glow: true, box: [16, 4, 14], at: [0, 2, 0], wind: 0.5, rise: 0.05 }],
    bubbles: [{ text: "I'm never going near that road again.", x: 26, y: 12, w: 48, to: hd('daren', -2.7, 1.2) }, { text: "That's a first.", x: 78, y: 22, w: 30, to: hd('jin', 2.2, 1.2) }],
    cam: { pos: [0, 1.5, 11], look: [0, 1.3, -2], fov: 44 } },
  { h: 1.1, gap: 0.03, ...LOOK.sunset, gradeAmt: 0.35,
    sky: SKY.sunset,
    set: [['ground', { color: '#8a7a3a', size: 300, grass: 1400, grassArea: 14, grassColor: '#a08a3a' }]],
    chars: [{ who: 'mira', pose: 'stand', poseX: { lArm: [0.6, 0, 0.05], lElbow: -0.3, rArm: [0.6, 0, 0.05], rElbow: -0.3 }, expr: { brow: 0.3, open: 0.6, mouth: 'smile' }, over: pinkMira, at: [-0.5, 0, 0.5], rot: 0.45, headTilt: 0.05 },
      { who: 'daren', pose: 'stand', expr: { brow: 0.8, open: 0.9, mouth: 'grin' }, at: [0.9, 0, -0.7], rot: -0.25 }],
    bubbles: [{ text: "Can you two go ahead? I'll catch up.", x: 32, y: 10, w: 50, to: hd('mira', -0.5, 0.5) }, { text: 'Oh?', x: 82, y: 24, w: 18, to: hd('daren', 0.9, -0.7) }],
    particles: [{ count: 30, color: '#ffd090', size: 0.06, glow: true, box: [5, 3, 4], at: [0, 1.5, 0], wind: 0.5, rise: 0.05 }],
    cam: { pos: [0.2, 1.45, 3.3], look: [0.1, 1.35, 0], fov: 42 } },

  // PAGE 5 — Alone
  { h: 1.0, gap: 0.12, ...LOOK.sunset,
    sky: SKY.sunset,
    set: [['ground', { color: '#8a7a3a', size: 400, grass: 1400, grassArea: 40, grassColor: '#a08a3a' }], ['mountains', { far: '#b06a6a', near: '#4a3a3a', layers: 4, h: 50, dist: 250 }],
      ['road', { path: [[-2, 0, 2], [2, 0, -4], [10, 0, -18], [24, 0, -40]], width: 3 }]],
    chars: [{ who: 'theo', pose: 'walk', poseX: { rArm: [-1.0, 0, -0.4] }, expr: 'serious', at: [4.5, 0, -6.4], rot: 2.1 },
      { who: 'daren', pose: 'walk', poseX: { rArm: [2.4, 0, 0.5], lArm: [0.4, 0, 0.3] }, expr: 'shout', at: [3.5, 0, -5.6], rot: 2.1, headTurn: -0.9 }],
    particles: [{ count: 40, color: '#ffd090', size: 0.1, glow: true, box: [16, 4, 14], at: [3, 2, -5], wind: 0.5, rise: 0.05 }],
    bubbles: [{ text: 'Come on.', x: 74, y: 18, w: 26, to: hd('theo', 4.5, -6.4) }],
    cam: { pos: [0.5, 1.7, 5.5], look: [3.0, 1.3, -6], fov: 44 } },
  { h: 1.15, gap: 0.03, ...LOOK.sunset, rim: '#ffd890', rimAmt: 1.4,
    sky: SKY.sunset,
    set: [['ground', { color: '#8a7a3a', size: 300, grass: 1400, grassArea: 14, grassColor: '#a08a3a' }]],
    chars: [{ who: 'mira', pose: 'stand', poseX: { lArm: [0.6, 0, 0.05], lElbow: -0.3, rArm: [0.6, 0, 0.05], rElbow: -0.3 }, expr: { brow: 0.3, open: 0.7, mouth: 'smile' }, at: [-0.6, 0, 0], rot: 0.5, headTilt: -0.3 },
      { who: 'jin', pose: 'stand', poseX: { rArm: [-2.0, 0, 0.4], rElbow: -2.1 }, expr: { brow: 0.5, open: 0.7, mouth: 'frown', lookX: -0.3 }, at: [0.7, 0, 0.1], rot: -0.5 }],
    particles: [{ count: 50, color: '#ffd090', size: 0.07, glow: true, box: [6, 3, 4], at: [0, 1.6, 0], wind: 0.9, rise: 0.05 }],
    bubbles: [{ text: 'Do you remember when we were little?', x: 40, y: 10, w: 56, to: hd('mira', -0.6, 0) }],
    cam: { pos: [0.1, 1.4, 3.4], look: [0, 1.35, 0], fov: 42 } },

  // PAGE 6 — The river
  { h: 1.1, gap: 0.12, ...LOOK.morning, grade: '#f0d0a0', gradeAmt: 0.5, fog: '#e8d8c0', fogNear: 8, fogFar: 40,
    sky: SKY.morning,
    set: [['ground', { color: '#7a8a50', size: 100, grass: 300, grassArea: 10, grassColor: '#8a9a58' }], ['river', { at: [0, 0.03, -1], rot: 0, width: 12 }], ['willow', { at: [-5, 0, -6], scale: 1.1 }]],
    chars: [{ who: 'jin', pose: 'fall', expr: 'surprised', at: [-0.2, 0.15, 0.2], rot: 0.5, scale: 0.55 },
      { who: 'mira', pose: 'fall', expr: 'smile', at: [0.15, 0.45, -0.1], rot: 0.7, scale: 0.5 }],
    build: (ctx, THREE) => {
      basic(ctx, THREE, new THREE.RingGeometry(0.5, 0.7, 32).rotateX(-Math.PI / 2), '#ffffff', [0, 0.05, 0], { op: 0.7 });
      for (let i = 0; i < 14; i++) { const d = basic(ctx, THREE, new THREE.SphereGeometry(0.04, 6, 4), '#ffffff', [Math.cos(i) * 0.5, 0.3 + (i % 4) * 0.2, Math.sin(i) * 0.3], { op: 0.85 }); }
    },
    particles: [{ count: 60, color: '#ffffff', size: 0.07, box: [2, 1.4, 1.2], at: [0, 0.7, 0], rise: 0.3 }],
    captions: [{ text: 'And you fell in.', x: 5, y: 5 }],
    sfx: [{ text: 'SPLASH!', x: 70, y: 76, size: 0.17, rot: -10 }],
    cam: { pos: [0.4, 0.9, 3.2], look: [0, 0.55, 0], fov: 46 } },
  { h: 1.1, gap: 0.03, ...LOOK.sunset, gradeAmt: 0.3,
    sky: SKY.sunset,
    set: [['ground', { color: '#8a7a3a', size: 300, grass: 1400, grassArea: 14, grassColor: '#a08a3a' }]],
    chars: [{ who: 'mira', pose: 'stand', poseX: { lArm: [0.6, 0, 0.05], rArm: [0.6, 0, 0.05] }, expr: { brow: 0.2, open: 0.4, mouth: 'smile', lookY: -0.7 }, over: pinkMira, at: [-0.7, 0, 0], rot: 0.5, headTilt: 0.35 },
      { who: 'jin', pose: 'stand', poseX: { rArm: [-2.2, 0, 0.3], rElbow: -2.3 }, expr: { brow: 0.4, open: 0.6, mouth: 'smile' }, over: pinkJin, at: [0.7, 0, 0.1], rot: -0.5, headTurn: -0.7 }],
    bubbles: [{ text: "You're also kind.", x: 28, y: 10, w: 36, to: hd('mira', -0.7, 0) }, { text: "Well, you're pretty nice too.", x: 74, y: 24, w: 44, to: hd('jin', 0.7, 0.1) }],
    cam: { pos: [0.1, 1.4, 3.4], look: [0, 1.35, 0], fov: 42 } },

  // PAGE 7 — Something to tell
  { h: 1.1, gap: 0.12, ...LOOK.sunset,
    sky: SKY.sunset,
    set: [['ground', { color: '#8a7a3a', size: 300, grass: 1400, grassArea: 14, grassColor: '#a08a3a' }]],
    chars: [{ who: 'mira', pose: 'stand', poseX: { rArm: [-1.4, 0.3, 0.1], rElbow: -2.1 }, expr: { brow: -0.1, open: 0.0, mouth: 'smile' }, at: [-0.8, 0, 0], rot: 0.4, headTilt: -0.15 },
      { who: 'jin', pose: 'stand', poseX: { lArm: [-1.0, 0, 0.7], lElbow: -1.1, rArm: [-1.0, 0, 0.7], rElbow: -1.1 }, expr: 'surprised', over: pinkJin, at: [0.8, 0, 0.1], rot: -0.4 }],
    bubbles: [{ text: 'Pretty nice?', x: 30, y: 10, w: 34, to: hd('mira', -0.8, 0) }],
    cam: { pos: [0, 1.4, 3.6], look: [0, 1.35, 0], fov: 42 } },
  { h: 1.2, gap: 0.03, ...LOOK.sunset, rim: '#ffd890', rimAmt: 1.4,
    sky: { ...SKY.sunset, sun: [0.1, 0.1, -1], sunSize: 0.01 },
    set: [['ground', { color: '#8a7a3a', size: 300, grass: 1400, grassArea: 14, grassColor: '#a08a3a' }]],
    chars: [{ who: 'mira', pose: 'stand', poseX: { lArm: [-0.5, 0, 0.1], lElbow: -1.8 }, expr: { brow: 0.5, open: 0.9, mouth: 'smile' }, at: [0, 0, 0], rot: 0 }],
    glows: [{ at: [0.4, 1.6, -4], size: 5, color: '#ffc070', pulse: true }],
    bubbles: [{ text: 'Jin. I have something I want to tell you.', x: 50, y: 11, w: 64, to: hd('mira', 0, 0) }],
    cam: { pos: [0, 1.45, 1.6], look: [0, 1.4, 0], fov: 38 } },

  // PAGE 8 — Tomorrow
  { h: 1.1, gap: 0.12, ...LOOK.sunset,
    sky: SKY.sunset,
    set: [['ground', { color: '#8a7a3a', size: 300, grass: 1400, grassArea: 14, grassColor: '#a08a3a' }]],
    chars: [{ who: 'mira', pose: 'stand', expr: { brow: 0.4, open: 0.5, mouth: 'smile', squint: true }, at: [-0.8, 0, 0], rot: 0.4, headTilt: 0.05, headTurn: 0.2 },
      { who: 'jin', pose: 'stand', poseX: { torso: [0.2, 0, 0] }, expr: { brow: 0.6, open: 0.9, mouth: 'open' }, at: [0.8, 0, 0.1], rot: -0.4 }],
    bubbles: [{ text: 'Actually... tomorrow.', x: 30, y: 10, w: 40, to: hd('mira', -0.8, 0) }, { text: 'Tomorrow?', x: 76, y: 24, w: 28, to: hd('jin', 0.8, 0.1) }],
    cam: { pos: [0, 1.4, 3.6], look: [0, 1.35, 0], fov: 42 } },
  { h: 1.2, gap: 0.03, ...LOOK.sunset, rim: '#ffd890', rimAmt: 1.4,
    sky: SKY.sunset,
    set: [['ground', { color: '#8a7a3a', size: 300, grass: 1400, grassArea: 14, grassColor: '#a08a3a' }], ['willow', { at: [-7, 0, -14], scale: 1.3 }]],
    chars: [{ who: 'mira', pose: 'stand', expr: { brow: 0.3, open: 1.0, mouth: 'smile' }, over: pinkMira, at: [0, 0, 0], rot: -0.2, headTilt: -0.05 }],
    particles: [{ count: 40, color: '#ffd090', size: 0.05, glow: true, box: [3, 2, 2], at: [0, 1.5, 0], wind: 1.0, rise: 0.05 }],
    bubbles: [{ text: 'At the old willow tree. At sunset. Promise?', x: 50, y: 11, w: 64, to: hd('mira', 0, 0) }],
    cam: { pos: [0.1, 1.45, 1.5], look: [0, 1.4, 0], fov: 38, roll: 0.03 } },

  // PAGE 9 — Don't be late
  { h: 1.1, gap: 0.12, ...LOOK.sunset, bgColor: '#f0a050',
    sky: { ...SKY.sunset, sun: [0, 0.04, -1], sunSize: 0.012 },
    chars: [],
    build: (ctx, THREE) => {
      const arm = (s, col, r) => { const a = inked(ctx.env, new THREE.CapsuleGeometry(r, 0.7, 4, 8).rotateZ(Math.PI / 2), col, { thick: 0.004 }); a.position.set(s * 0.55, 1.28, 0); a.rotation.z = s * -0.18; ctx.scene.add(a);
        const fist = inked(ctx.env, new THREE.SphereGeometry(r * 1.5, 10, 8), col, { thick: 0.004 }); fist.position.set(s * 0.2, 1.3, 0); fist.scale.set(1.1, 0.9, 0.9); ctx.scene.add(fist);
        const p = inked(ctx.env, new THREE.TorusGeometry(r * 0.55, r * 0.34, 6, 14, Math.PI * 1.3), col, { thick: 0.003 }); p.position.set(s * 0.1, 1.34, 0); p.rotation.set(0, 0, s > 0 ? 0.6 : -0.6 + Math.PI); ctx.scene.add(p); };
      arm(-1, '#cfa583', 0.055); arm(1, '#e8c8aa', 0.036);
      glow(ctx, { at: [0, 1.4, -2], size: 4, color: '#ffe0a0', pulse: true });
      for (const [x, y, s, c] of [[-0.5, 1.0, 0.25, '#ffa060'], [-0.9, 0.8, 0.4, '#ffd080'], [0.6, 1.7, 0.3, '#ff8a60']]) glow(ctx, { at: [x, y, -0.3], size: s * 2, color: c, opacity: 0.4 });
    },
    particles: [{ count: 30, color: '#ffe0a0', size: 0.03, glow: true, box: [2, 1.5, 1], at: [0, 1.4, 0], rise: 0.03 }],
    bubbles: [{ text: 'Promise.', x: 50, y: 14, w: 30, tail: [50, 56] }],
    cam: { pos: [0, 1.35, 1.35], look: [0, 1.35, 0], fov: 38 } },
  { h: 1.2, gap: 0.03, ...LOOK.sunset,
    sky: SKY.sunset,
    set: [['ground', { color: '#8a7a3a', size: 300, grass: 1400, grassArea: 40, grassColor: '#a08a3a' }], ['road', { path: [[-2, 0, 4], [2, 0, -4], [10, 0, -18], [24, 0, -40]], width: 3 }]],
    chars: [{ who: 'jin', pose: 'stand', poseX: { rArm: [-2.6, 0, 0.2] }, expr: 'grin', at: [0.6, 0, 0], rot: R180 },
      { who: 'mira', pose: 'stand', poseX: { rArm: [-2.8, 0, 0.3] }, expr: { brow: 0.3, open: 1, mouth: 'grin' }, at: [4.2, 0, -9], rot: 0.9, headTilt: 0.05 }],
    particles: [{ count: 40, color: '#ffd090', size: 0.1, glow: true, box: [16, 4, 14], at: [3, 2, -5], wind: 0.5, rise: 0.05 }],
    bubbles: [{ text: 'Don\'t be late!', x: 70, y: 12, w: 34, to: hd('mira', 4.2, -9) }, { text: 'When have I ever been late?', x: 26, y: 20, w: 42, to: hd('jin', 0.6, 0) }],
    cam: { pos: [0.6, 1.5, 3.4], look: [1.2, 1.4, -8], fov: 46 } },

  // PAGE 10 — Vargos decides
  { h: 1.1, gap: 0.12, ...LOOK.alleyDusk, gradeAmt: 0.5,
    sky: SKY.dusk,
    set: [['ground', { color: '#3a3226', size: 300 }], ['road', { path: [[-14, 0, 0], [14, 0, 0]], width: 7 }], ['carriage', { at: [-6, 0, -4], rot: 0.8 }], ['pines', { at: [0, 0, -18], area: 70, depth: 20, count: 110, h: 13 }], ['fire', { at: [-10, 0, -9], count: 14, h: 4, area: 3 }]],
    chars: [{ who: 'vargos', pose: 'stand', poseX: { rArm: [-0.4, 0, 0.3], rElbow: -2.3 }, props: [['axe', -1]], expr: { brow: 0.1, open: 0.5, mouth: 'smirk' }, at: [1.6, 0, 0], rot: -0.5 },
      { who: 'bandit', pose: 'kneel', poseX: { rArm: [-1.5, 0.4, 0.1], rElbow: -0.1 }, expr: 'cold', at: [-1.7, 0, 0.6], rot: 0.9 }],
    build: (ctx, THREE) => { box(ctx, THREE, [0.8, 0.5, 0.55], [0, 0.26, 0.9], '#3a3028', { rot: [0, 0.3, 0.05] }); box(ctx, THREE, [0.8, 0.06, 0.55], [-0.3, 0.7, 0.6], '#3a3028', { rot: [0.3, 0.3, 1.2] }); },
    particles: [{ count: 60, color: '#4a4a48', size: 2, box: [20, 8, 8], at: [-4, 4, -6], wind: 0.2, rise: 0.2 }],
    bubbles: [{ text: 'Footprints. They went toward Brookmere.', x: 30, y: 9, w: 54, to: hd('bandit', -1.7, 0.6, -0.5) }, { text: "Then we'll start there.", x: 74, y: 26, w: 40, to: hd('vargos', 1.6, 0) }],
    cam: { pos: [0, 1.6, 8.5], look: [0, 1.4, 0], fov: 44 } },
  { h: 1.15, gap: 0.03, ...LOOK.fire, bgColor: '#0a0604', fog: '#0a0604',
    chars: [{ who: 'vargos', pose: 'stand', expr: { brow: -0.35, open: 0.3, mouth: 'neutral' }, at: [0, 0, 0], rot: 0, headTilt: 0.12 }],
    glows: [{ at: [0.1, 1.45, 0.7], size: 2.6, color: '#ff8a30', flicker: true }, { at: [0.5, 1.9, 0.4], size: 0.8, color: '#ffc070', flicker: true }],
    particles: [{ count: 40, color: '#ffa040', size: 0.03, glow: true, box: [1.5, 1.5, 1], at: [0.1, 1.7, 0.4], rise: 0.4 }],
    bubbles: [{ text: 'Burn a house.', x: 70, y: 88, w: 40, kind: 'dark', to: hd('vargos', 0, 0, -0.25) }],
    cam: { pos: [0.2, 1.45, 1.55], look: [0, 1.95, 0], fov: 42 } },

  // PAGE 11 — Jin's room
  { h: 1.15, gap: 0.12, ...LOOK.warmShop, bgColor: '#14100c', fog: '#14100c',
    set: [['room', { w: 5, d: 4, h: 3.2, wall: '#3a3026', lamp: [0.65, 1.0, -0.9] }]],
    chars: [{ who: 'jin', pose: 'sit', poseX: { lArm: [-0.9, 0, 0.2], lElbow: -0.9, rArm: [-0.9, 0, 0.2], rElbow: -0.9 }, expr: { brow: 0.4, open: 0.8, mouth: 'neutral', lookY: -0.9 }, at: [0, 0, -0.7], rot: 0, headTilt: 0.35 }],
    build: (ctx, THREE) => {
      box(ctx, THREE, [1.4, 0.08, 0.7], [0, 0.78, 0.1], '#5a4028'); for (const x of [-0.6, 0.6]) box(ctx, THREE, [0.07, 0.74, 0.07], [x, 0.37, 0.4], '#4a3420');
      box(ctx, THREE, [0.5, 0.45, 0.4], [0, 0.22, -0.8], '#4a3420');
      ring(ctx, THREE, [0.12, 0.84, 0.15], [Math.PI / 2, 0, 0], 0.045);
      glow(ctx, { at: [0.12, 0.88, 0.15], size: 0.3, color: '#ffe0a0', pulse: true });
    },
    particles: [{ count: 25, color: '#ffd890', size: 0.025, glow: true, box: [2, 1.5, 2], at: [0.5, 1.4, -0.6], rise: 0.04 }],
    bubbles: [{ text: 'What are you?', x: 72, y: 12, w: 34, to: hd('jin', 0, -0.7, -0.45) }],
    cam: { pos: [0.9, 1.55, 2.3], look: [0, 0.95, -0.3], fov: 46 } },
  { h: 1.05, gap: 0.03, ...LOOK.nightBlue, gradeAmt: 0.5, bgColor: '#101828', fog: '#101828',
    set: [['room', { w: 5, d: 4, h: 3, wall: '#2a2c36' }], ['shaft', { at: [0.9, 1.5, -0.6], w: 1.2, h: 3.5, rot: 0.35, color: '#a8c0ff', opacity: 0.18 }]],
    chars: [{ who: 'jin', pose: 'lie', poseX: { lArm: [-2.4, 0, 0.1], lElbow: -2.4, rArm: [-2.4, 0, 0.1], rElbow: -2.4 }, expr: 'grin', at: [0, 0.45, 0.2], rot: 0 }],
    build: (ctx, THREE) => { bed(ctx, THREE); box(ctx, THREE, [0.8, 0.12, 0.4], [0, 0.55, -1.55], '#9a9484', { outline: false }); },
    bubbles: [{ text: 'Tomorrow.', x: 72, y: 14, w: 34, tail: [52, 52] }],
    particles: [{ count: 25, color: '#bcd0ff', size: 0.025, glow: true, box: [2, 1.5, 2], at: [0.5, 1.4, -0.6], rise: 0.02 }],
    cam: { pos: [0.6, 2.6, 1.3], look: [0, 0.5, -0.7], fov: 42 } },

  // PAGE 12 — Brookmere at midnight
  { h: 1.15, gap: 0.12, ...LOOK.fire, bgColor: '#0a0608', fog: '#0a0608',
    set: [['room', { w: 5, d: 4, h: 3, wall: '#2a2226' }]],
    chars: [{ who: 'mira', pose: 'sit', poseX: { lLeg: [-1.5, 0, 0.1], rLeg: [-1.5, 0, 0.1], lArm: [-0.4, 0, 0.3], rArm: [-0.4, 0, 0.3] }, over: { top: '#d8d4cc', vest: undefined, robe: true, skirtColor: '#d8d4cc', pants: '#d8d4cc', hairpin: false }, expr: { brow: 0.8, open: 1, mouth: 'open' }, at: [0, 0.4, -0.5], rot: -0.2 }],
    build: (ctx, THREE) => {
      bed(ctx, THREE); box(ctx, THREE, [0.95, 0.4, 1.2], [0, 0.55, 0.05], '#6a6460', { outline: false });
      box(ctx, THREE, [0.1, 1.2, 1.0], [-2.45, 1.6, -0.8], '#3a2a1e'); basic(ctx, THREE, new THREE.PlaneGeometry(0.05, 0.9).rotateY(Math.PI / 2), '#ff9a40', [-2.4, 1.6, -0.8]);
      glow(ctx, { at: [-2.0, 1.5, -0.8], size: 5, color: '#ff7a20', flicker: true });
    },
    particles: [{ count: 20, color: '#ffa040', size: 0.03, glow: true, box: [1.5, 1.5, 2], at: [-1.2, 1.5, -0.6], rise: 0.2 }],
    sfx: [{ text: 'DONG! DONG!', x: 66, y: 14, size: 0.11, rot: 6 }],
    cam: { pos: [1.3, 1.3, 2.8], look: [0, 1.0, -0.4], fov: 46 } },
  { h: 1.2, gap: 0.03, ...LOOK.nightForest, gradeAmt: 0.45,
    sky: SKY.night,
    set: [['ground', { color: '#ffffff', tex: 'cobble', size: 80 }], ['house', { at: [-9, 0, -7], rot: 0.5, w: 6, d: 5, h: 3.5 }], ['fire', { at: [-9, 0, -7], count: 16, h: 6, area: 4 }], ['house', { at: [10, 0, -9], rot: -0.4, w: 6, d: 5, h: 3.5 }],
      ['torch', { at: [-3.5, 0, -5] }], ['torch', { at: [3.5, 0, -5] }], ['torch', { at: [-6, 0, -2] }], ['torch', { at: [6, 0, -2] }]],
    chars: [{ who: 'vargos', pose: 'stand', poseX: { lArm: [-1.5, 0, 0.3], lElbow: -0.8 }, props: [['axe', -1]], expr: { brow: -0.2, open: 0.5, mouth: 'smirk' }, at: [0, 0, -2], rot: 0 },
      ...[-6, -4.5, -3, -1.8, 2, 3.4, 4.8, 6.2].map((x, i) => ({ who: 'bandit', pose: 'stand', expr: 'cold', at: [x, 0, -5 - (i % 3) * 1.2], rot: 0.1 * (i % 2 ? 1 : -1), over: { seed: 70 + i } })),
      ...[[-3.4, 3.2, 'villager'], [-2.0, 3.8, 'villagerW'], [-0.6, 3.0, 'elder'], [0.9, 3.7, 'villager'], [2.3, 3.2, 'villagerW'], [3.7, 3.9, 'villager']].map(([x, z, who], i) => ({ who, pose: 'stand', expr: 'wide', at: [x, 0, z], rot: R180, over: { seed: 150 + i } }))],
    build: (ctx, THREE) => { box(ctx, THREE, [0.3, 0.42, 0.01], [0.62, 1.78, -1.0], '#d8c8a0', { rot: [0, -0.2, 0.1], thick: 0.004 }); glow(ctx, { at: [-9, 3, -7], size: 16, color: '#ff7a20', flicker: true }); },
    particles: [{ count: 80, color: '#ffa040', size: 0.12, glow: true, box: [8, 6, 6], at: [-9, 4, -7], rise: 0.8 }],
    captions: [{ text: 'End of Chapter Three', x: 50, y: 93, center: true }],
    bubbles: [{ text: 'Which of you would like to tell me where those children are?', x: 50, y: 9, w: 74, to: hd('vargos', 0, -2) }],
    cam: { pos: [0, 1.7, 9.5], look: [0, 1.7, -2], fov: 48 } },
].map(fin);
