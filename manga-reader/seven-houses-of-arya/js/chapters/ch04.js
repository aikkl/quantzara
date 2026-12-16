// Chapter 4 — The Promise That Never Came
import { SKY, LOOK } from './common.js';
import { inked } from '../toon.js';
import { glow } from '../sets.js';

const P = Math.PI;
const DK = '#0b0c12'; // dark gutter

// ---- small helpers (custom geometry) ----
const combine = (...fs) => (ctx, THREE) => fs.forEach((f) => f(ctx, THREE));
const box = (at, size, color, rot = [0, 0, 0], opts = {}) => (ctx, THREE) => {
  const m = inked(ctx.env, new THREE.BoxGeometry(...size), color, opts); m.position.set(...at); m.rotation.set(...rot); ctx.scene.add(m);
};
const plane = (at, size, color, rotY = 0, opacity = 1) => (ctx, THREE) => { // unlit flat plane (backlight, doorway glow)
  const m = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: opacity < 1, opacity, fog: false, depthWrite: opacity >= 1 }));
  m.position.set(...at); m.rotation.y = rotY; ctx.scene.add(m);
};
const floorShadow = (at, size, rotY = 0, opacity = 0.6) => (ctx, THREE) => { // dark shadow patch on the ground
  const m = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity, depthWrite: false, fog: false }));
  m.rotation.order = 'YXZ'; m.rotation.set(-P / 2, rotY, 0); m.position.set(at[0], 0.03, at[1]); ctx.scene.add(m);
};
const appleTree = (x, z, s = 1, leaf = '#243424') => (ctx, THREE) => {
  const t = inked(ctx.env, new THREE.CylinderGeometry(0.12 * s, 0.2 * s, 2.2 * s, 7), '#2e2218'); t.position.set(x, 1.1 * s, z); ctx.scene.add(t);
  for (const [dx, dy, dz, r] of [[0, 2.8, 0, 1.5], [-1.0, 2.5, 0.3, 1.1], [1.0, 2.6, -0.2, 1.2]]) {
    const c = inked(ctx.env, new THREE.SphereGeometry(r * s, 10, 8), leaf); c.position.set(x + dx * s, dy * s, z + dz * s); ctx.scene.add(c);
  }
  for (const [dx, dy, dz] of [[-0.6, 2.2, 0.9], [0.5, 2.4, 1.0], [1.3, 2.3, 0.4]]) {
    const a = inked(ctx.env, new THREE.SphereGeometry(0.1 * s, 6, 5), '#8a2a22'); a.position.set(x + dx * s, dy * s, z + dz * s); ctx.scene.add(a);
  }
};
const smokeColumn = (x, z, h, color = '#17100f') => (ctx, THREE) => {
  for (let i = 0; i < 16; i++) {
    const r = 3 + i * 0.9, m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.88, fog: false }));
    m.position.set(x + Math.sin(i * 1.7) * 3 + i * 0.5, 2 + (i / 15) * h, z + Math.cos(i) * 2); ctx.scene.add(m);
  }
};
const ember = (at, box = [30, 16, 20], count = 90) => ({ count, color: '#ff9a40', size: 0.28, glow: true, box, at, rise: 1.6, wind: 0.3 });
const ash = (at, box = [14, 6, 8], wind = 0.8) => ({ count: 70, color: '#8a8480', size: 0.1, box, at, wind, rise: -0.1 });
const burningHouse = (x, z, rot = 0) => ['house', { at: [x, 0, z], rot, w: 6, d: 5, h: 3.2, wall: '#3a2216', roof: '#140c0a', beam: '#0e0806' }];
const stairsDown = (ctx, THREE) => { // cellar stairs, top at +x, descending toward -x
  for (let i = 0; i < 5; i++) {
    const h = 1.6 - i * 0.32;
    const s = inked(ctx.env, new THREE.BoxGeometry(0.56, h, 1.6), '#2a2622'); s.position.set(2 - i * 0.55, h / 2, 0); ctx.scene.add(s);
  }
};
const ruinHouse = (x, z, rot = 0, h = 1.6) => ['house', { at: [x, 0, z], rot, w: 5.5, d: 4.2, h, roofH: 0.5, wall: '#1c1816', roof: '#100c0b', beam: '#080606' }];

export default [
  // PAGE 1 — Brookmere burns
  { h: 1.2, gap: 0, ...LOOK.fire,
    sky: SKY.blood,
    set: [['mountains', { far: '#3a1410', near: '#120606', layers: 3, h: 40, dist: 300 }], ['ground', { color: '#2a1a14', size: 400 }],
      ['road', { path: [[0, 0, 20], [0, 0, -30]], width: 5 }], ['village', { at: [0, 0, -30], count: 8, area: 50, depth: 18, lit: true }],
      burningHouse(1, -18, 0.1), ['fire', { at: [1, 0, -18], count: 22, h: 9, area: 7 }], ['fire', { at: [-12, 0, -26], count: 10, h: 5, area: 5, seed: 3 }],
      ['fire', { at: [14, 0, -24], count: 8, h: 4, area: 4, seed: 5 }], ['tower', { at: [-9, 0, -14] }]],
    chars: [[3, -6, 1.5], [-2.2, -9, 4.7], [5.5, -12, 1.4], [-4, -13, P]].map(([x, z, r]) => ({ who: 'villager', pose: 'run', at: [x, 0, z], rot: r, silhouette: '#050202' })),
    glows: [{ at: [1, 6, -18], size: 26, color: '#ff6a20', flicker: true }],
    particles: [ember([0, 12, -15], [50, 26, 40], 140)],
    captions: [{ text: 'Chapter Four: The Promise That Never Came', x: 5, y: 4 }, { text: 'The first house burned shortly after midnight.', x: 5, y: 90 }],
    sfx: [{ text: 'DONG!', x: 20, y: 40, size: 0.12, rot: -8 }],
    cam: { pos: [1, 2.5, 14], look: [-1, 6, -18], fov: 55, drift: 0.1 } },
  { h: 1.15, gap: 0.03, gutter: DK, ...LOOK.fire,
    sky: SKY.blood,
    set: [['ground', { color: '#2a1a14', tex: 'cobble', size: 120 }], burningHouse(-7, -7, 0.4), ['fire', { at: [-7, 0, -7], count: 14, h: 6, area: 5 }],
      burningHouse(8, -9, -0.5), ['fire', { at: [8, 0, -9], count: 12, h: 5, area: 5, seed: 9 }]],
    chars: [{ who: 'elder', pose: 'kneel', expr: 'sad', at: [-0.9, 0, 0.4], rot: 0.9 },
      { who: 'vargos', pose: 'swing', expr: 'angry', at: [1.5, 0, -0.6], rot: -0.9, props: [['axe', -1]] },
      ...[[-3.2, -5], [-0.5, -6], [2.6, -5.5]].map(([x, z], i) => ({ who: i % 2 ? 'villagerW' : 'villager', pose: 'stand', at: [x, 0, z], rot: 0, silhouette: '#080303', over: { seed: 150 + i } }))],
    build: floorShadow([-0.5, 1.2], [4.2, 1.8], 0.5, 0.6),
    glows: [{ at: [-7, 4, -7], size: 16, color: '#ff6a20', flicker: true }, { at: [8, 3, -9], size: 14, color: '#ff6a20', flicker: true }],
    particles: [ember([0, 5, -3], [24, 10, 12], 70)],
    bubbles: [{ text: "We don't know anything about a ring.", x: 27, y: 9, w: 48, tail: [21, 52] }, { text: "That's unfortunate.", x: 72, y: 24, w: 36, tail: [78, 38] }],
    cam: { pos: [0.3, 1.1, 5.2], look: [0.3, 1.55, 0], fov: 46 } },

  // PAGE 2 — Seal the roads
  { h: 1.05, gap: 0.12, gutter: DK, ...LOOK.fire,
    sky: SKY.blood,
    set: [['ground', { color: '#2a1a14', tex: 'cobble', size: 120 }], burningHouse(-5, -9, 0.2), ['fire', { at: [-5, 0, -9], count: 14, h: 6, area: 5 }]],
    chars: [{ who: 'vargos', pose: 'stand', expr: 'cold', at: [0, 0, 0], rot: 0.5 },
      { who: 'bandit', pose: 'stand', expr: 'cold', at: [-1.3, 0, -0.5], rot: 0.3, silhouette: '#050202' }],
    glows: [{ at: [-1.6, 2.0, 1.2], size: 3.5, color: '#ff6a20', flicker: true }],
    particles: [ember([0, 3, -2], [10, 6, 8], 40)],
    bubbles: [{ text: 'Seal the roads. None leave.', x: 70, y: 12, w: 46, tail: [55, 38] }],
    cam: { pos: [0.9, 2.0, 1.7], look: [0, 2.0, 0], fov: 36 } },
  { h: 1.15, gap: 0.03, gutter: DK, ...LOOK.fire,
    bgColor: '#150a08',
    set: [['room', { w: 7, d: 6, h: 3.2, wall: '#3a2418' }]],
    chars: [{ who: 'villager', over: { hairColor: '#2a1a10', top: '#6a4a30', seed: 160 }, pose: 'fistUp', expr: 'shout', at: [1.2, 0, 1.5], rot: -1.5, props: [['axe', -1]] },
      { who: 'daren', pose: 'guard', expr: 'surprised', at: [-1.6, 0, -1.4], rot: 0.7, props: [['sword', -1]] }],
    build: combine(box([-2.6, 0.3, -2.2], [1.5, 0.5, 2.3], '#4a3424'), box([-2.6, 0.58, -2.3], [1.4, 0.12, 1.8], '#6a2a22', [0, 0, 0.1])),
    glows: [{ at: [-3.4, 1.7, 0], size: 4.5, color: '#ff5a20', flicker: true }, { at: [3.2, 1.6, -0.5], size: 3.5, color: '#ff6a20', flicker: true }],
    bubbles: [{ text: 'Get your mother. Now!', x: 58, y: 10, w: 48, kind: 'shout', tail: [82, 38] }],
    cam: { pos: [0.2, 1.5, 5.2], look: [0, 1.2, -0.5], fov: 50 } },

  // PAGE 3 — Daren
  { h: 1.2, gap: 0.12, gutter: DK, ...LOOK.fire,
    bgColor: '#1a0806',
    set: [['ground', { color: '#2a1a14', tex: 'plank', size: 40 }]],
    chars: [{ who: 'villager', over: { hairColor: '#2a1a10', top: '#6a4a30', seed: 160 }, pose: 'swing', expr: 'shout', at: [0.5, 0, 0.4], rot: P, props: [['axe', -1]] },
      ...[[-0.9, -2.8, 0.1], [0.3, -3.1, -0.1], [1.2, -2.7, 0.2]].map(([x, z, r]) => ({ who: 'bandit', pose: 'guard', expr: 'angry', at: [x, 0, z], rot: r, silhouette: '#0a0404', over: { seed: 71 } }))],
    build: combine(plane([0, 3, -4.2], [22, 10], '#ff8a30'), box([-3.1, 1.8, -2], [3, 3.6, 0.3], '#2a1610'), box([3.1, 1.8, -2], [3, 3.6, 0.3], '#2a1610'), box([0, 3.2, -2], [3.4, 1.2, 0.3], '#2a1610'),
      box([-0.9, 2.2, -1.5], [0.08, 0.7, 0.04], '#8a6a40', [0, 0, 0.6], { outline: false }), box([1.0, 1.4, -1.0], [0.06, 0.5, 0.03], '#8a6a40', [0.4, 0, -0.3], { outline: false })),
    glows: [{ at: [0, 2.2, -3.6], size: 12, color: '#ff8a30', flicker: true }],
    particles: [{ count: 70, color: '#c8a070', size: 0.1, box: [5, 3, 4], at: [0, 1.8, -1.2], wind: 0.2, rise: 0.3 }, ember([0, 3, -6], [10, 6, 4], 30)],
    flash: { x: 50, y: 40, r: 38, color: '#ffd9a0', opacity: 0.45 },
    speed: { type: 'radial', focus: [50, 42], clear: 0.3, color: '#f4e2c0', opacity: 0.5 },
    sfx: [{ text: 'CRASH!', x: 28, y: 18, size: 0.2, rot: -12, style: 'red' }],
    cam: { pos: [-0.8, 1.3, 3.6], look: [0, 1.5, -3], fov: 52 } },
  { h: 1.15, gap: 0.03, gutter: DK, ...LOOK.fire,
    sky: SKY.blood,
    set: [['ground', { color: '#2a1a14', tex: 'plank', size: 40 }], ['fire', { at: [0, 0, -8], count: 14, h: 6, area: 8 }]],
    chars: [{ who: 'villager', over: { hairColor: '#2a1a10', top: '#6a4a30', seed: 160 }, pose: 'kneel', expr: 'sad', at: [-0.3, 0, 0.5], rot: P - 0.2, poseX: { rArm: [1.3, 0, 0.4] }, silhouette: '#0a0404' },
      { who: 'daren', pose: 'swing', expr: 'shout', at: [0.5, 0, -1.2], rot: 0.15, props: [['sword', -1]] }],
    glows: [{ at: [0, 2, -4], size: 14, color: '#ff6a20', flicker: true }],
    particles: [ember([0, 4, -3], [14, 8, 8], 50)],
    speed: { type: 'radial', focus: [58, 42], clear: 0.3, color: '#f4e2c0', opacity: 0.45 },
    bubbles: [{ text: 'RUN...', x: 20, y: 30, w: 22, tail: [25, 52] }],
    cam: { pos: [0.2, 1.0, 3.0], look: [0.2, 1.3, -1.2], fov: 50, roll: 0.1 } },

  // PAGE 4 — Theo
  { h: 1.15, gap: 0.12, gutter: DK, ...LOOK.nightBlue,
    sky: SKY.night,
    set: [['ground', { color: '#2a2622', tex: 'cobble', size: 120 }], ['wallRow', { width: 2.4, count: 7, z0: 5 }]],
    chars: [{ who: 'theo', pose: 'holdBook', expr: 'wide', at: [-0.7, 0, 0.8], rot: P + 0.2, props: [['book', 1]] },
      { who: 'villager', over: { top: '#4a4a5a', hairColor: '#5a5a5a', seed: 171 }, pose: 'guard', expr: 'determined', at: [0.3, 0, -0.4], rot: P },
      { who: 'bandit', pose: 'standWide', expr: 'grin', at: [-0.4, 0, -3.5], rot: 0, over: { seed: 72 } },
      { who: 'bandit', pose: 'guard', expr: 'grin', at: [0.7, 0, -3.3], rot: 0.1, over: { seed: 73 } }],
    build: combine(box([1.6, 2.4, -2], [0.25, 0.4, 0.25], '#2a1c10', [0, 0, 0], { emissive: '#c07a20', flat: 1 })),
    glows: [{ at: [1.6, 2.4, -2], size: 4, color: '#ffb050', flicker: true }],
    particles: [{ count: 30, color: '#ffd090', size: 0.08, glow: true, box: [5, 3, 6], at: [1, 2, -2], rise: 0.1 }],
    bubbles: [{ text: 'Going somewhere?', x: 72, y: 10, w: 40, tail: [64, 38] }, { text: 'RUN!', x: 28, y: 12, w: 22, kind: 'shout', tail: [53, 40] }],
    cam: { pos: [0.2, 1.6, 3.6], look: [0, 1.4, -2.5], fov: 50 } },
  { h: 1.05, gap: 0.03, gutter: DK, ...LOOK.nightBlue,
    sky: SKY.night,
    set: [['ground', { color: '#243024', grass: 500, grassArea: 24, grassColor: '#2a3c2a' }]],
    chars: [{ who: 'theo', pose: 'lie', expr: 'sad', at: [0, 0, 0], rot: 1.9, props: [['book', 1]], headTilt: 0.3 },
      { who: 'bandit', pose: 'guard', at: [2.0, 0, -2.6], rot: -0.4, silhouette: '#000000' }],
    build: combine(floorShadow([0.9, -1.2], [3.2, 1.0], -0.5, 0.5), box([-1.2, 0.5, 0.45], [0.025, 0.9, 0.025], '#6a5a40', [0, 0, 0.55], { outline: false }), box([-1.0, 0.8, 0.45], [0.1, 0.12, 0.01], '#c8c8c8', [0, 0, 0.55], { outline: false }),
      appleTree(-3.5, -3, 1.1), appleTree(3.5, -5, 1.2), appleTree(-1, -7, 1.3), appleTree(6, -2, 1)),
    particles: [{ count: 40, color: '#bfe0ff', size: 0.1, glow: true, box: [10, 4, 8], at: [0, 2, -2], rise: 0.05 }],
    sfx: [{ text: 'THWIP!', x: 70, y: 28, size: 0.12, rot: -10 }],
    cam: { pos: [1.0, 2.6, 3.2], look: [-0.7, 0.2, 0.2], fov: 48 } },

  // PAGE 5 — You must survive
  { h: 1.15, gap: 0.12, gutter: DK, ...LOOK.fire,
    bgColor: '#160c08',
    set: [['room', { w: 6, d: 5, h: 3, wall: '#4a3322' }]],
    chars: [{ who: 'villager', over: { hairColor: '#4a3a2a', top: '#6a5a3a', seed: 181 }, pose: 'kneel', expr: 'sad', at: [-0.6, 0, 0.3], rot: 0.9, poseX: { lArm: [-1.3, 0, 0.1], rArm: [-1.3, 0, 0.1], lElbow: -0.2, rElbow: -0.2 } },
      { who: 'mira', pose: 'stand', expr: 'sad', at: [0.7, 0, 0.3], rot: -1.2 }],
    build: combine(box([0, 0.5, -1.7], [2.4, 0.14, 1.2], '#4a3020', [0.5, 0, 0]), box([-0.9, 0.6, -1.5], [0.12, 1.2, 0.12], '#3a2418'), box([0.9, 0.6, -1.5], [0.12, 1.2, 0.12], '#3a2418')),
    glows: [{ at: [-2.9, 1.7, -0.5], size: 4, color: '#ff5a20', flicker: true }, { at: [2.9, 1.5, -1], size: 3, color: '#ff6a20', flicker: true }],
    bubbles: [{ text: 'Listen carefully. You must survive.', x: 50, y: 10, w: 64, tail: [28, 40] }],
    cam: { pos: [0.1, 1.3, 3.8], look: [0, 1.2, 0.3], fov: 44 } },
  { h: 1.15, gap: 0.03, gutter: DK, ...LOOK.fire,
    bgColor: '#0a0606',
    set: [['ground', { color: '#222020', size: 40 }]],
    chars: [{ who: 'villagerW', over: { hair: 'tied', hairColor: '#7a4a28', seed: 182 }, pose: 'reach', expr: 'shout', at: [2.2, 1.6, 0], rot: -P / 2 },
      { who: 'mira', pose: 'fall', expr: 'surprised', at: [0.6, 0.9, 0], rot: P / 2 },
      { who: 'bandit', pose: 'guard', at: [3.4, 1.6, 0.3], rot: -P / 2, silhouette: '#000000' }],
    build: combine(stairsDown, plane([0, 2, -2], [16, 8], '#1a1614'), plane([4.2, 3.0, 0], [3.6, 3.2], '#ff6a28', -P / 2)),
    glows: [{ at: [4, 3, 0], size: 9, color: '#ff6a20', flicker: true }],
    bubbles: [{ text: 'RUN!', x: 40, y: 12, w: 24, kind: 'shout', tail: [72, 26] }],
    cam: { pos: [0.5, 2.4, 6.8], look: [1.2, 2.0, 0], fov: 44, roll: -0.06 } },

  // PAGE 6 — The cellar
  { h: 1.15, gap: 0.12, gutter: DK, ...LOOK.fire,
    bgColor: '#070404',
    set: [['room', { w: 6, d: 6, h: 3, wall: '#2a2622' }]],
    chars: [{ who: 'mira', pose: 'sit', expr: 'wide', at: [0.1, -0.4, 0.3], rot: 0.3 },
      { who: 'bandit', pose: 'guard', at: [3.0, 1.6, -1.8], rot: -0.6, props: [['sword', -1]], silhouette: '#000000' }],
    build: combine((ctx, THREE) => { for (let i = 0; i < 5; i++) { const h = 0.32 * (i + 1), s = inked(ctx.env, new THREE.BoxGeometry(0.56, h, 1.8), '#2a2622'); s.position.set(0.6 + i * 0.55, h / 2, -1.5); ctx.scene.add(s); } },
      plane([3.2, 2.9, -2.45], [2.2, 2.2], '#ff7a30')),
    glows: [{ at: [3.2, 2.9, -2.3], size: 8, color: '#ff6a20', flicker: true }],
    cam: { pos: [0.6, 0.8, 3.6], look: [0.8, 1.8, -1.2], fov: 52 } },
  { h: 1.05, gap: 0.03, gutter: DK, ...LOOK.blood,
    bgColor: '#080404',
    set: [['room', { w: 4, d: 4, h: 3, wall: '#2a2422' }], ['shaft', { at: [0.1, 2.5, -1.3], w: 0.6, h: 4, rot: 0.35, color: '#ff3a20', opacity: 0.35 }]],
    chars: [{ who: 'mira', pose: 'sit', expr: 'sad', at: [0, -0.4, -1.4], rot: 0, poseX: { head: [0.2, 0, 0.3], rArm: [-0.8, 0, -0.1], rElbow: -1.3 } }],
    glows: [{ at: [0.8, 2.4, -1.8], size: 3.5, color: '#ff3018', pulse: true }],
    particles: [{ count: 30, color: '#ff6a40', size: 0.05, glow: true, box: [2, 3, 2], at: [0.2, 1.5, -1.3], rise: 0.05 }],
    captions: [{ text: 'Tomorrow.', x: 6, y: 5 }],
    cam: { pos: [0.2, 1.0, 0.8], look: [0, 0.9, -1.4], fov: 40 } },

  // PAGE 7 — Twelve miles away
  { h: 1.15, gap: 0.12, ...LOOK.morning,
    sky: SKY.morning,
    set: [['mountains', { far: '#a8b8c0', near: '#4a5a4a', layers: 3, h: 60 }], ['ground', { color: '#5a7a3a', grass: 800, grassArea: 30, grassColor: '#6a8a40' }],
      ['house', { at: [3.4, 0, -4], rot: -0.35, w: 6, d: 5, h: 3.2, porch: true }], ['pines', { at: [0, 0, -40], area: 80, depth: 20, count: 30, color: '#2a3a2a' }]],
    chars: [{ who: 'jin', pose: 'carry', expr: 'shout', at: [-0.9, 0, 0.3], rot: 0.5 },
      { who: 'villager', over: { hairColor: '#8a8a8a', top: '#6a5a42', seed: 191 }, pose: 'standWide', expr: 'grin', at: [0.5, 0, -0.3], rot: -0.3 },
      { who: 'villagerW', over: { hair: 'tied', hairColor: '#2a1e18', seed: 192 }, pose: 'armsCrossed', expr: 'smirk', at: [1.8, 0, 0], rot: -0.6 }],
    build: box([-0.9, 1.6, 0.5], [3.4, 0.2, 0.24], '#a8855a', [0, 0.55, 0.05]),
    particles: [{ count: 30, color: '#ffffff', size: 0.12, glow: true, box: [10, 4, 8], at: [0, 2, 0], rise: 0.1 }],
    bubbles: [{ text: 'Is there a girl?', x: 72, y: 10, w: 36, tail: [84, 38] }, { text: "There's no girl!", x: 27, y: 10, w: 36, kind: 'shout', tail: [24, 38] }],
    cam: { pos: [0.3, 1.4, 5.2], look: [0.3, 1.4, 0], fov: 52 } },
  { h: 1.2, gap: 0.03, ...LOOK.sunset, gradeAmt: 0.22,
    sky: SKY.sunset,
    set: [['mountains', { far: '#b06a6a', near: '#2a2238', layers: 4, h: 60, rim: '#ffb070' }], ['ground', { color: '#5a6a30', grass: 1000, grassArea: 30, grassColor: '#7a8a3a' }],
      ['river', { at: [0, 0.03, -9], rot: 0.05, width: 6 }], ['willow', { at: [-1.5, 0, -3], scale: 1.8 }]],
    chars: [{ who: 'jin', pose: 'sit', expr: { brow: 0.3, open: 0.8, mouth: 'neutral', lookX: 0.5 }, at: [0.2, -0.4, -1], rot: 1.1 }],
    particles: [{ count: 40, color: '#ffd090', size: 0.1, glow: true, box: [14, 5, 12], at: [0, 2, -2], rise: 0.05, wind: 0.2 }],
    captions: [{ text: 'Mira did not come.', x: 5, y: 92 }],
    cam: { pos: [4, 2.2, 9], look: [-0.5, 1.5, -3], fov: 50 } },

  // PAGE 8 — Smoke
  { h: 1.15, gap: 0.12, ...LOOK.sunset,
    sky: SKY.sunset,
    set: [['mountains', { far: '#b06a6a', near: '#2a2238', layers: 4, h: 40, rim: '#ffb070' }], ['ground', { color: '#5a5028', grass: 900, grassArea: 24, grassColor: '#8a7a3a' }],
      ['willow', { at: [-3.5, 0, -1.5], scale: 1.5 }]],
    chars: [{ who: 'jin', pose: 'stand', expr: { brow: 0.5, open: 0.8, mouth: 'frown', lookX: 0.6, lookY: 0.2 }, at: [-0.5, 0, 1.5], rot: 1.0, headTurn: 0.3 }],
    build: smokeColumn(14, -70, 55),
    particles: [{ count: 40, color: '#ffd090', size: 0.1, glow: true, box: [10, 4, 10], at: [0, 1.5, 0], wind: 0.6 }],
    cam: { pos: [0, 1.1, 5.5], look: [3, 4, -30], fov: 50 } },
  { h: 1.15, gap: 0.03, ...LOOK.sunset, gradeAmt: 0.35,
    sky: SKY.sunset,
    set: [['ground', { color: '#4a4a28', grass: 400, grassArea: 30, grassColor: '#5a5a2a' }], ['road', { path: [[-6, 0, 10], [0, 0, 0], [2, 0, -20], [0, 0, -60]], width: 4 }], ['pines', { at: [0, 0, -30], area: 60, depth: 30, count: 40, color: '#2a2a1a' }]],
    chars: [{ who: 'jin', pose: 'run', expr: 'wide', at: [0, 0, 0], rot: 0.5 }],
    speed: { type: 'streak', from: 0, to: 45, top: 15, bottom: 90, count: 50, color: '#f4e2c0', opacity: 0.6 },
    particles: [{ count: 140, color: '#b08a5a', size: 0.4, box: [10, 3, 14], at: [-1.5, 0.8, -3], rise: 0.1, wind: -0.8 }],
    bubbles: [{ text: 'Brookmere?', x: 72, y: 14, w: 34, tail: [56, 38] }],
    cam: { pos: [-0.8, 0.8, 3.4], look: [0, 1.2, 0], fov: 48, roll: 0.08 } },

  // PAGE 9 — The ruins
  { h: 1.2, gap: 0.12, ...LOOK.sunset,
    sky: SKY.sunset,
    set: [['mountains', { far: '#b06a6a', near: '#2a2238', layers: 4, h: 50, rim: '#ffb070' }], ['ground', { color: '#2a2218', grass: 500, grassArea: 40, grassColor: '#3a3020' }],
      ruinHouse(-8, -40), ruinHouse(2, -45, 0.3), ruinHouse(10, -38, -0.2, 1.2), ruinHouse(-2, -55, 0.1), ruinHouse(14, -52, 0.5, 1.0), ruinHouse(-14, -50, -0.3, 1.3)],
    chars: [{ who: 'jin', pose: 'stand', at: [0.5, 0, 1], rot: P + 0.2 }],
    glows: [{ at: [-2, 1.5, -45], size: 4, color: '#ff6a20', flicker: true }, { at: [10, 1, -38], size: 3, color: '#ff6a20', flicker: true }],
    particles: [{ count: 80, color: '#2a2220', size: 1.2, box: [60, 20, 20], at: [0, 8, -48], rise: 0.8, wind: 0.5 }],
    bubbles: [{ text: 'Mira?', x: 30, y: 12, w: 22, tail: [44, 48] }],
    cam: { pos: [1.5, 1.8, 6.5], look: [0, 1.8, -20], fov: 50 } },
  { h: 1.0, gap: 0.03, ...LOOK.alleyDusk,
    bgColor: '#1a1412',
    set: [['room', { w: 7, d: 5, h: 3, wall: '#2a2018' }], ['shaft', { at: [-0.5, 3, 0], w: 1.2, h: 6, rot: 0.3, color: '#b0a090', opacity: 0.22 }]],
    chars: [{ who: 'daren', pose: 'lie', expr: 'closed', at: [0.6, 0, -0.3], rot: P / 2 },
      { who: 'jin', pose: 'kneel', expr: 'sad', at: [-0.3, 0, 0.9], rot: P - 0.5, poseX: { rArm: [-1.0, 0, 0.3] } }],
    build: combine(box([0.9, 0.55, -0.1], [4, 0.3, 0.3], '#3a2a1c', [0, 0.3, 0.1]), box([2.9, 0.3, -0.3], [0.5, 0.5, 0.5], '#2a2018'),
      box([-1.5, 0.05, -0.8], [0.9, 0.03, 0.07], '#a8aeb8', [0, 0.3, 0]), box([-1.9, 0.05, -0.9], [0.18, 0.04, 0.05], '#3a2a1c', [0, 0.3, 0])),
    particles: [ash([0, 2, 0], [6, 4, 4], 0.1)],
    bubbles: [{ text: 'Stop messing around.', x: 62, y: 10, w: 42, tail: [34, 26] }],
    cam: { pos: [0.2, 1.8, 3.6], look: [-0.2, 0.5, 0], fov: 48 } },

  // PAGE 10 — Theo and the cellar
  { h: 1.15, gap: 0.12, ...LOOK.grey,
    sky: SKY.grey,
    set: [['ground', { color: '#3a4030', grass: 500, grassArea: 24, grassColor: '#4a5238' }]],
    chars: [{ who: 'theo', pose: 'lie', expr: 'closed', at: [0.4, 0, 0], rot: P / 2, headTilt: 0.2 },
      { who: 'jin', pose: 'kneel', expr: 'sad', at: [-0.1, 0, 1.0], rot: P - 0.4, poseX: { rArm: [-0.9, 0, 0.2], head: [0.5, 0, 0] } }],
    build: combine(appleTree(-3, -3, 1.3, '#3a4a34'), appleTree(3, -4, 1.2, '#3a4a34'), appleTree(0, -7, 1.5, '#3a4a34'), box([-1.3, 0.04, 0.2], [0.14, 0.02, 0.1], '#c8c8c8', [0, 0.4, 0], { outline: false })),
    particles: [{ count: 30, color: '#f4d8d8', size: 0.08, box: [10, 4, 8], at: [0, 2, 0], wind: 0.5, rise: -0.1 }],
    bubbles: [{ text: 'You were supposed to tell me about the tournament.', x: 50, y: 11, w: 66, tail: [46, 32] }],
    cam: { pos: [0.5, 2.2, 3.4], look: [0, 0.6, 0], fov: 46 } },
  { h: 1.15, gap: 0.03, ...LOOK.sunset, gradeAmt: 0.3,
    sky: SKY.sunset,
    set: [['ground', { color: '#2a2218', grass: 300, grassArea: 14, grassColor: '#3a3020' }], ruinHouse(-5, -9, 0.2, 1.8), ruinHouse(6, -12, -0.3, 1.4)],
    chars: [{ who: 'jin', pose: 'reach', expr: 'shout', at: [0.2, 0, 0.4], rot: 1.2 }],
    build: combine(box([1.3, 0.8, 0], [2.2, 0.2, 0.2], '#241a14', [0, 0.1, 0.8]), box([1.4, 0.5, -0.4], [2.0, 0.2, 0.2], '#1c140e', [0, -0.3, -0.5]), box([1.9, 0.3, 0.3], [1.6, 0.2, 0.2], '#241a14', [0, 0.5, 0.1]), box([2.0, 0.02, -0.1], [1.4, 0.04, 1.2], '#0a0806', [0, 0.1, 0])),
    particles: [{ count: 60, color: '#6a4a30', size: 0.1, box: [3, 2, 3], at: [1.0, 1.2, 0], wind: 0.8, rise: 0.4 }],
    speed: { type: 'radial', focus: [58, 52], clear: 0.35, color: '#f4e2c0', opacity: 0.4 },
    bubbles: [{ text: 'MIRA!', x: 28, y: 12, w: 30, kind: 'shout', tail: [44, 36] }, { text: '...Jin?', x: 78, y: 84, w: 24, tail: [68, 72] }],
    cam: { pos: [0.3, 1.3, 3.4], look: [0.7, 1.1, 0], fov: 46, roll: 0.1 } },

  // PAGE 11 — Terrible liar
  { h: 1.15, gap: 0.12, gutter: DK, ...LOOK.blood,
    bgColor: '#0a0505',
    set: [['room', { w: 6, d: 6, h: 3, wall: '#2a2422' }], ['shaft', { at: [1.5, 3, -0.5], w: 0.7, h: 5, rot: 0.3, color: '#ff3a20', opacity: 0.3 }]],
    chars: [{ who: 'jin', pose: 'kneel', expr: 'sad', at: [0, 0, 0], rot: 0.3, poseX: { lArm: [-1.0, 0, 0.1], rArm: [-1.0, 0, 0.1] } },
      { who: 'mira', pose: 'lie', expr: 'closed', at: [1.2, 0.65, 0.5], rot: P / 2 }],
    glows: [{ at: [2, 2.6, -1], size: 3, color: '#ff3018', pulse: true }],
    bubbles: [{ text: "You're alive. You're going to be fine.", x: 62, y: 10, w: 62, tail: [43, 36] }],
    cam: { pos: [0.3, 1.4, 3.0], look: [0.2, 0.9, 0.2], fov: 46 } },
  { h: 1.1, gap: 0.03, gutter: DK, ...LOOK.blood,
    bgColor: '#0a0505',
    chars: [{ who: 'jin', pose: 'stand', expr: 'sad', at: [-0.15, 0, 0.15], rot: 0, headTilt: 0.35 },
      { who: 'mira', pose: 'lie', expr: 'smile', at: [2.05, 0.95, 0.3], rot: P / 2, poseX: { rArm: [-2.9, 0, 0.2] } }],
    glows: [{ at: [1.5, 2.2, 1], size: 3, color: '#ff3018', pulse: true }],
    bubbles: [{ text: "You're... a terrible liar.", x: 62, y: 12, w: 42, tail: [38, 58] }],
    cam: { pos: [0.2, 2.6, 1.8], look: [0.2, 1.0, 0.1], fov: 36 } },

  // PAGE 12 — I love you
  { h: 1.15, gap: 0.12, gutter: DK, ...LOOK.blood,
    bgColor: '#0c0606',
    chars: [{ who: 'mira', pose: 'stand', expr: { brow: -0.4, open: 0.35, mouth: 'smile' }, at: [0, 0, 0], rot: 0.2, headTilt: 0.25 }],
    glows: [{ at: [-0.5, 1.7, 0.4], size: 2.6, color: '#ff5a28', flicker: true }],
    particles: [{ count: 20, color: '#ff8a50', size: 0.05, glow: true, box: [2, 2, 2], at: [0, 1.6, 0], rise: 0.1 }],
    bubbles: [{ text: 'I wanted to tell you... that I love you.', x: 50, y: 12, w: 66, tail: [50, 44] }],
    cam: { pos: [0.2, 1.6, 0.9], look: [0, 1.6, 0], fov: 36 } },
  { h: 1.1, gap: 0.03, gutter: DK, ...LOOK.nightBlue,
    bgColor: '#0a0c14',
    chars: [{ who: 'jin', pose: 'stand', expr: 'sad', at: [0, 0, 0], rot: -0.15, headTilt: -0.15 }],
    particles: [{ count: 30, color: '#bfe0ff', size: 0.04, glow: true, box: [2, 2, 2], at: [0, 1.6, 0], rise: -0.1 }],
    bubbles: [{ text: 'I love you too.', x: 50, y: 12, w: 40, tail: [52, 44] }],
    cam: { pos: [0.1, 1.6, 0.9], look: [0, 1.6, 0], fov: 36 } },

  // PAGE 13 — Idiot
  { h: 1.15, gap: 0.12, gutter: DK, ...LOOK.blood,
    bgColor: '#0a0505',
    set: [['room', { w: 6, d: 6, h: 3, wall: '#2a2422' }]],
    chars: [{ who: 'jin', pose: 'kneel', expr: 'sad', at: [0, 0, 0], rot: 0.3, poseX: { lArm: [-1.0, 0, 0.1], rArm: [-1.0, 0, 0.1] } },
      { who: 'mira', pose: 'lie', expr: 'grin', at: [1.2, 0.65, 0.5], rot: P / 2 }],
    glows: [{ at: [2, 2.6, -1], size: 3, color: '#ff3018', pulse: true }],
    bubbles: [{ text: "Idiot. You're... such an idiot.", x: 32, y: 10, w: 56, tail: [22, 44] }],
    cam: { pos: [0.4, 1.5, 2.4], look: [0.1, 0.9, 0.2], fov: 46 } },
  { h: 1.0, gap: 0.03, gutter: DK, ...LOOK.darkChamber,
    bgColor: '#06040a',
    chars: [{ who: 'jin', pose: 'reach', expr: 'wide', at: [0, 0, 0], rot: 0.4, poseX: { rArm: [-2.0, 0, 0.2] } }],
    build: combine(box([0.18, 1.35, 0.25], [0.07, 0.5, 0.07], '#e2bd9c', [0, 0, -0.35]), (ctx, THREE) => { const h = inked(ctx.env, new THREE.SphereGeometry(0.06, 8, 6), '#e2bd9c'); h.position.set(0.28, 1.1, 0.25); ctx.scene.add(h); }),
    particles: [{ count: 20, color: '#8a8480', size: 0.03, box: [2, 1, 2], at: [0, 1.5, 0], wind: 0.2, rise: -0.1 }],
    bubbles: [{ text: 'Mira?', x: 72, y: 14, w: 26, tail: [50, 50] }],
    cam: { pos: [0.4, 1.65, 0.75], look: [0.05, 1.5, 0], fov: 40 } },

  // PAGE 14 — Every single one
  { h: 1.2, gap: 0.12, gutter: DK, ...LOOK.night,
    sky: SKY.night,
    set: [['ground', { color: '#1a1a18', grass: 300, grassArea: 24, grassColor: '#1e2220' }], ruinHouse(-5, -5, 0.3, 1.8), ruinHouse(7, -9, -0.2, 1.3)],
    chars: [{ who: 'jin', pose: 'kneel', expr: 'sad', at: [0, 0, 0], rot: 0.3, headTilt: 0.2, poseX: { lArm: [-1.0, 0, 0.1], rArm: [-1.0, 0, 0.1] } },
      { who: 'mira', pose: 'lie', expr: 'closed', at: [1.2, 0.65, 0.5], rot: P / 2 }],
    particles: [ash([0, 2, -2], [24, 8, 14], 1.2), { count: 40, color: '#ff8a40', size: 0.08, glow: true, box: [14, 5, 8], at: [-3, 2, -4], rise: 0.4 }],
    captions: [{ text: "I came, Mira. But you weren't there.", x: 5, y: 5 }],
    cam: { pos: [3.5, 2.2, 8], look: [0, 0.9, 0], fov: 40 } },
  { h: 1.1, gap: 0.03, gutter: DK, ...LOOK.darkChamber, light: [0.9, 0.2, 0.4], rim: '#8060ff', rimAmt: 0.8,
    bgColor: '#040306',
    chars: [{ who: 'jin', pose: 'fistUp', expr: 'cold', at: [0, -0.1, 0], rot: 0.35 }],
    glows: [{ at: [-0.3, 1.75, 0.25], size: 0.35, color: '#9a70ff', pulse: true }],
    bubbles: [{ text: "I'll find them. Every single one.", x: 62, y: 10, w: 52, tail: [50, 52] }],
    captions: [{ text: 'End of Chapter Four', x: 50, y: 92, center: true }],
    cam: { pos: [0, 1.55, 1.3], look: [-0.1, 1.6, 0], fov: 44 } },
];
