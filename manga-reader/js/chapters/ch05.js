// Chapter 5 — The Road Beyond Home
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
const plane = (at, size, color, rotY = 0, opacity = 1) => (ctx, THREE) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: opacity < 1, opacity, fog: false, depthWrite: opacity >= 1 }));
  m.position.set(...at); m.rotation.y = rotY; ctx.scene.add(m);
};
const floorShadow = (at, size, rotY = 0, opacity = 0.4) => (ctx, THREE) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity, depthWrite: false, fog: false }));
  m.rotation.order = 'YXZ'; m.rotation.set(-P / 2, rotY, 0); m.position.set(at[0], 0.03, at[1]); ctx.scene.add(m);
};
const appleTree = (x, z, s = 1, leaf = '#3a4a34') => (ctx, THREE) => {
  const t = inked(ctx.env, new THREE.CylinderGeometry(0.12 * s, 0.2 * s, 2.2 * s, 7), '#2e2218'); t.position.set(x, 1.1 * s, z); ctx.scene.add(t);
  for (const [dx, dy, dz, r] of [[0, 2.8, 0, 1.5], [-1.0, 2.5, 0.3, 1.1], [1.0, 2.6, -0.2, 1.2]]) {
    const c = inked(ctx.env, new THREE.SphereGeometry(r * s, 10, 8), leaf); c.position.set(x + dx * s, dy * s, z + dz * s); ctx.scene.add(c);
  }
};
const stool = (x, z, h = 0.45) => box([x, h / 2, z], [0.5, h, 0.5], '#4a3020');
const hill = (x, z, r, sy, color) => (ctx, THREE) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10), new THREE.MeshBasicMaterial({ color, fog: true }));
  m.scale.set(1.6, sy, 1); m.position.set(x, -r * sy * 0.45, z); ctx.scene.add(m);
};
const grave = (x, name, z = 0, rot = 0) => (ctx, THREE) => { // mound + flat stone with crooked carved name
  const g = new THREE.Group();
  const mound = inked(ctx.env, new THREE.SphereGeometry(0.7, 12, 8), '#3a2c20'); mound.scale.set(1.2, 0.3, 0.6); mound.position.set(0, 0.04, 0.5); g.add(mound);
  const stone = inked(ctx.env, new THREE.BoxGeometry(0.7, 0.9, 0.12), '#8a8a86'); stone.position.set(0, 0.45, -0.25); stone.rotation.z = (rot || 0) * 0.5; g.add(stone);
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
  const c2 = cv.getContext('2d'); c2.fillStyle = '#2a2a28'; c2.font = 'bold 54px sans-serif'; c2.textAlign = 'center'; c2.textBaseline = 'middle';
  name.split('').forEach((ch, i, a) => { c2.save(); c2.translate(128 + (i - (a.length - 1) / 2) * 44, 64 + ((i * 7) % 5) * 2); c2.rotate(((i * 5) % 7 - 3) * 0.04); c2.fillText(ch, 0, 0); c2.restore(); });
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.32), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true }));
  lab.position.set(0, 0.55, -0.185); lab.rotation.z = (rot || 0) * 0.5; lab.rotation.y = P; g.add(lab); // faces +z
  g.position.set(x, 0, z); g.rotation.y = rot; ctx.scene.add(g);
};
const graves = (z = 0) => combine(grave(-1.6, 'DAREN', z, 0.06), grave(0, 'THEO', z, -0.05), grave(1.6, 'MIRA', z, 0.04));
const petals = (at = [0, 1.5, 0], box = [10, 3, 6]) => ({ count: 50, color: '#f4d8d8', size: 0.08, box, at, wind: 1.3, rise: -0.1 });
const dad = { who: 'villager', over: { hairColor: '#7a7a7a', top: '#6a5a42', seed: 201 } };
const mum = { who: 'villagerW', over: { hair: 'tied', hairColor: '#2a1e18', seed: 202 } };

export default [
  // PAGE 1 — Three graves
  { h: 1.15, gap: 0, ...LOOK.alleyDusk,
    sky: SKY.dusk,
    set: [['ground', { color: '#3a3a28', grass: 500, grassArea: 24, grassColor: '#4a4a30' }]],
    chars: [{ who: 'jin', pose: 'slump', expr: 'sad', at: [0, 0, 0], rot: 0.6, poseX: { torso: [0.9, 0, 0], lArm: [-0.7, 0, 0.1], rArm: [-0.7, 0, 0.1], lElbow: -0.3, rElbow: -0.3 }, over: { top: '#3a3028', seed: 21 } }],
    build: combine(appleTree(-2.5, -3, 1.3), appleTree(3, -5, 1.2), box([0.5, 0.04, 0.3], [0.8, 0.08, 0.5], '#2a1c12'), box([0.8, 0.3, 0.2], [0.04, 0.6, 0.04], '#5a4a30', [0, 0, 0.5], { outline: false })),
    particles: [{ count: 50, color: '#8a8480', size: 0.08, box: [10, 4, 8], at: [0, 2, 0], wind: 0.6, rise: -0.05 }],
    captions: [{ text: 'Chapter Five: The Road Beyond Home', x: 5, y: 5 }],
    cam: { pos: [1.8, 1.2, 3.4], look: [0, 0.9, 0], fov: 46 } },
  { h: 1.0, gap: 0.03, ...LOOK.alleyDusk,
    sky: SKY.dusk,
    set: [['ground', { color: '#3a3a28', grass: 600, grassArea: 24, grassColor: '#4a4a30' }]],
    build: combine(appleTree(-1.2, -2.5, 1.6), appleTree(3.5, -4, 1.3), graves(0),
      box([-1.6, 0.14, 0.7], [0.5, 0.03, 0.05], '#a8aeb8', [0, 0.5, 0.1], { outline: false }), box([-1.3, 0.1, 0.8], [0.4, 0.03, 0.05], '#a8aeb8', [0, -0.5, 0.3], { outline: false }),
      (ctx, THREE) => { const b = inked(ctx.env, new THREE.TorusGeometry(0.07, 0.025, 6, 12), '#6a4a2a'); b.rotation.x = P / 2; b.position.set(-1.1, 0.12, 0.9); ctx.scene.add(b); }),
    particles: [petals([0, 1.2, 0.5])],
    cam: { pos: [0, 1.7, 7], look: [0, 0.5, 0], fov: 52 } },

  // PAGE 2 — I'll come back
  { h: 1.15, gap: 0.12, ...LOOK.alleyDusk,
    sky: SKY.dusk,
    set: [['ground', { color: '#3a3a28', grass: 500, grassArea: 24, grassColor: '#4a4a30' }]],
    chars: [{ who: 'jin', pose: 'kneel', expr: 'sad', at: [0, 0, 1.2], rot: P, poseX: { head: [0.7, 0, 0], torso: [0.5, 0, 0], lArm: [-0.3, 0, 0.05], rArm: [-0.3, 0, 0.05] } }],
    build: combine(appleTree(-1.2, -3.5, 1.6), graves(-0.4)),
    particles: [petals([0, 1.2, 0])],
    bubbles: [{ text: "I'm sorry.", x: 72, y: 14, w: 30, tail: [52, 52] }],
    cam: { pos: [0.9, 1.7, 4.2], look: [0, 0.7, 0], fov: 46 } },
  { h: 1.15, gap: 0.03, ...LOOK.sunset,
    sky: SKY.sunset,
    set: [['mountains', { far: '#b06a6a', near: '#2a2238', layers: 4, h: 50, rim: '#ffb070' }], ['ground', { color: '#4a4a28', grass: 400, grassArea: 20, grassColor: '#6a5a2a' }]],
    chars: [{ who: 'jin', pose: 'stand', expr: 'determined', at: [0, 0, 0], rot: 0.2, poseX: { lArm: [-1.2, 0, 0.1], lElbow: -1.6, head: [0.15, 0, 0] } }],
    particles: [{ count: 30, color: '#ffd090', size: 0.08, glow: true, box: [6, 3, 5], at: [0, 1.5, 0], wind: 0.5 }],
    bubbles: [{ text: "I'll come back. And when I do... I'll have something to tell you.", x: 50, y: 13, w: 74, tail: [50, 40] }],
    cam: { pos: [0.4, 1.5, 1.2], look: [0, 1.5, 0], fov: 38 } },

  // PAGE 3 — Willowbrook
  { h: 1.15, gap: 0.12, ...LOOK.grey,
    sky: SKY.grey,
    set: [['ground', { color: '#8a8a84', tex: 'cobble', size: 120 }], ['gate', { at: [0, 0, -8], scale: 0.4, color: '#8a867e' }], ['mountains', { far: '#8a9096', near: '#5a6060', layers: 3, h: 40 }]],
    chars: [{ ...dad, over: { hairColor: '#9a9a9a', top: '#5a4a3a', seed: 211 }, pose: 'reach', expr: 'surprised', at: [-1.2, 0, -1.5], rot: 0.7 },
      { who: 'jin', pose: 'walk', expr: { brow: 0, open: 0.5, mouth: 'neutral', lookY: -0.3 }, at: [0.9, 0, 0.2], rot: 0.9, over: { top: '#3a3028', seed: 21 } }],
    build: box([-2.2, 1.1, -2], [0.05, 2.4, 0.05], '#5a4a30', [0, 0, 0.15], { outline: false }),
    bubbles: [{ text: 'Jin? What happened to you?', x: 27, y: 10, w: 44, tail: [26, 40] }, { text: "Brookmere. It's gone.", x: 72, y: 24, w: 38, tail: [74, 38] }],
    cam: { pos: [0.2, 1.4, 4.8], look: [0, 1.35, -0.5], fov: 46 } },
  { h: 1.15, gap: 0.03, ...LOOK.warmShop,
    bgColor: '#2a1c14',
    set: [['room', { w: 6, d: 6, h: 3, shelves: false }], ['fire', { at: [-2.4, 0, -2.5], count: 5, h: 0.7, area: 0.8 }]],
    chars: [{ ...mum, pose: 'stand', expr: 'surprised', at: [-0.5, 0, -0.3], rot: 0.9 },
      { who: 'jin', pose: 'stand', expr: 'sad', at: [1.3, 0, -2.2], rot: 0, over: { top: '#3a3028', seed: 21 } }],
    build: combine(box([1.3, 1.1, -2.9], [1.4, 2.2, 0.1], '#0e0a08'), plane([1.3, 1.1, -3.0], [1.4, 2.2], '#8a8a88'),
      (ctx, THREE) => { const p = inked(ctx.env, new THREE.SphereGeometry(0.3, 10, 8), '#3a3a3e'); p.position.set(-2.4, 0.95, -2.5); ctx.scene.add(p); }),
    glows: [{ at: [-2.4, 0.5, -2.4], size: 3.5, color: '#ff8a30', flicker: true }],
    bubbles: [{ text: 'Jin? Where have you—', x: 30, y: 12, w: 40, tail: [27, 38] }],
    cam: { pos: [0, 1.4, 4.6], look: [0.4, 1.2, -0.8], fov: 48 } },

  // PAGE 4 — Mira's dead
  { h: 1.1, gap: 0.12, ...LOOK.warmShop,
    bgColor: '#1a0e08',
    set: [['room', { w: 6, d: 6, h: 3, wall: '#3a2a1e' }]],
    chars: [{ who: 'jin', pose: 'stand', expr: 'sad', at: [0, 0, 0], rot: 0, headTilt: 0.4, over: { top: '#3a3028', seed: 21 } },
      { ...mum, pose: 'stand', expr: 'sad', at: [0, 0, -0.45], rot: 0, poseX: { lArm: [-1.3, 0, -0.5], rArm: [-1.3, 0, -0.5], lElbow: -0.2, rElbow: -0.2 } }],
    glows: [{ at: [1.6, 1.4, 0.3], size: 3, color: '#ffb050', flicker: true }],
    bubbles: [{ text: "Mira's dead. Daren too. And Theo.", x: 50, y: 10, w: 74, tail: [50, 45] }],
    cam: { pos: [0.2, 1.6, 1.4], look: [0, 1.55, 0], fov: 40 } },
  { h: 1.15, gap: 0.03, ...LOOK.warmShop,
    bgColor: '#1a0e08',
    set: [['room', { w: 6, d: 6, h: 3, wall: '#3a2a1e' }]],
    chars: [{ ...mum, pose: 'reach', expr: 'closed', at: [-0.15, 0, 0], rot: 0.5, poseX: { lArm: [-1.2, 0, -0.2], rArm: [-1.2, 0, -0.2], lElbow: -0.3, rElbow: -0.3 } },
      { who: 'jin', pose: 'reach', expr: 'sad', at: [0.45, 0, 0.1], rot: -1.2, poseX: { head: [0.3, 0.5, 0], lArm: [-1.2, 0, 0.2], rArm: [-1.2, 0, 0.2], lElbow: -0.3, rElbow: -0.3 }, over: { top: '#3a3028', seed: 21 } },
      { ...dad, pose: 'reach', expr: 'sad', at: [1.4, 0, 0.3], rot: -0.8, poseX: { rArm: [-1.0, 0, 0.3] } }],
    glows: [{ at: [-1.5, 1.0, -0.8], size: 3.5, color: '#ffb050', flicker: true }],
    cam: { pos: [0.4, 1.4, 3.6], look: [0.3, 1.3, 0], fov: 46 } },

  // PAGE 5 — Nothing happens
  { h: 1.15, gap: 0.12, gutter: DK, ...LOOK.warmShop,
    bgColor: '#0e0806',
    set: [['room', { w: 6, d: 5, h: 3, wall: '#2a1c14' }]],
    chars: [{ who: 'jin', pose: 'sit', expr: 'serious', at: [0, 0, -0.9], rot: 0, poseX: { rArm: [-1.1, 0, -0.1], rElbow: -0.9, lArm: [-0.6, 0, 0.1] }, over: { top: '#3a3028', seed: 21 } }],
    build: combine(stool(0, -0.9), box([0, 0.75, -0.2], [1.8, 0.08, 0.8], '#4a3020'), box([-0.8, 0.37, 0.1], [0.08, 0.74, 0.08], '#3a2418'), box([0.8, 0.37, 0.1], [0.08, 0.74, 0.08], '#3a2418'),
      box([-0.55, 0.82, -0.1], [0.28, 0.04, 0.2], '#5a3a2a', [0, 0.2, 0]), box([-0.15, 0.8, -0.05], [0.16, 0.01, 0.025], '#c8cdd4', [0, 0.4, 0], { outline: false }),
      (ctx, THREE) => { const r = inked(ctx.env, new THREE.TorusGeometry(0.035, 0.012, 6, 12), '#0a0a0e'); r.rotation.x = P / 2; r.position.set(0.18, 0.8, 0.05); ctx.scene.add(r);
        const cd = inked(ctx.env, new THREE.CylinderGeometry(0.03, 0.03, 0.2, 8), '#d8d0b8'); cd.position.set(0.55, 0.92, -0.2); ctx.scene.add(cd); }),
    glows: [{ at: [0.55, 1.1, -0.2], size: 2.2, color: '#ffb050', flicker: true }],
    particles: [{ count: 20, color: '#ffd090', size: 0.04, glow: true, box: [2, 2, 2], at: [0, 1.3, -0.3], rise: 0.1 }],
    cam: { pos: [0.5, 1.6, 2.8], look: [0, 0.9, -0.4], fov: 44 } },
  { h: 1.05, gap: 0.03, gutter: DK, ...LOOK.warmShop,
    bgColor: '#0e0806',
    chars: [{ who: 'jin', pose: 'reach', expr: 'unimpressed', at: [0, 0, 0], rot: 0, headTilt: 0.05, over: { top: '#3a3028', seed: 21 } }],
    build: combine(box([-0.45, 0.62, 0.5], [0.4, 0.04, 0.4], '#4a3020'), box([-0.45, 0.35, 0.5], [0.06, 0.6, 0.06], '#3a2418'),
      (ctx, THREE) => { const cd = inked(ctx.env, new THREE.CylinderGeometry(0.03, 0.03, 0.2, 8), '#d8d0b8'); cd.position.set(-0.45, 0.74, 0.5); ctx.scene.add(cd); }),
    glows: [{ at: [-0.45, 0.92, 0.5], size: 1.4, color: '#ffb050', flicker: true }],
    bubbles: [{ text: 'Seriously?', x: 72, y: 14, w: 30, tail: [52, 38] }],
    cam: { pos: [0.3, 1.45, 1.6], look: [-0.1, 1.4, 0.1], fov: 40 } },

  // PAGE 6 — I'm leaving
  { h: 1.15, gap: 0.12, ...LOOK.morning,
    sky: SKY.morning,
    set: [['ground', { color: '#5a7a3a', grass: 500, grassArea: 24, grassColor: '#6a8a40' }], ['house', { at: [-1, 0, -7], rot: 0.15, w: 6, d: 5, h: 3.2 }], ['pines', { at: [0, 0, -30], area: 60, depth: 20, count: 30, color: '#2a3a2a' }]],
    chars: [{ ...dad, pose: 'sit', expr: 'surprised', at: [-1.0, 0, 0], rot: 0.8, props: [['axe', -1]], headTilt: -0.3 },
      { who: 'jin', pose: 'stand', expr: 'determined', at: [0.9, 0, 0.8], rot: -0.9, over: { seed: 21 } }],
    build: combine(stool(-1.0, 0, 0.45), box([-0.5, 0.45, -0.6], [2.4, 0.08, 0.6], '#5a3e28'), box([-1.5, 0.22, -0.6], [0.1, 0.44, 0.1], '#3a2418'), box([0.5, 0.22, -0.6], [0.1, 0.44, 0.1], '#3a2418')),
    particles: [{ count: 20, color: '#ffffff', size: 0.1, glow: true, box: [8, 3, 6], at: [0, 2, 0], rise: 0.05 }],
    bubbles: [{ text: "I'm leaving.", x: 68, y: 12, w: 34, tail: [84, 36] }],
    cam: { pos: [0.2, 1.3, 4.2], look: [0, 1.2, 0], fov: 46 } },
  { h: 1.1, gap: 0.03, ...LOOK.morning,
    sky: SKY.morning,
    set: [['ground', { color: '#5a7a3a', grass: 300, grassArea: 14, grassColor: '#6a8a40' }], ['house', { at: [-2, 0, -6], rot: 0.2, w: 6, d: 5, h: 3.2 }]],
    chars: [{ ...dad, pose: 'point', expr: 'angry', at: [0, 0, 0], rot: -0.2 }],
    bubbles: [{ text: "No. You've never trained with a sword.", x: 50, y: 12, w: 72, tail: [50, 44] }],
    cam: { pos: [0.3, 1.55, 1.5], look: [0, 1.5, 0], fov: 42 } },

  // PAGE 7 — I can learn
  { h: 1.1, gap: 0.12, ...LOOK.morning,
    sky: SKY.morning,
    set: [['mountains', { far: '#a8b8c0', near: '#4a5a4a', layers: 4, h: 80 }], ['ground', { color: '#5a7a3a', grass: 400, grassArea: 14, grassColor: '#6a8a40' }]],
    chars: [{ who: 'jin', pose: 'lookUp', expr: { brow: 0.5, open: 0.8, mouth: 'frown' }, at: [0, 0, 0], rot: 0.15 }],
    particles: [{ count: 20, color: '#ffffff', size: 0.06, glow: true, box: [4, 3, 3], at: [0, 1.6, 0], rise: 0.05 }],
    bubbles: [{ text: "I know I can't defeat them. But I can learn.", x: 50, y: 11, w: 76, tail: [50, 50] }],
    cam: { pos: [0.3, 0.8, 2.6], look: [0, 1.7, 0], fov: 42 } },
  { h: 1.1, gap: 0.03, ...LOOK.morning,
    sky: SKY.morning,
    set: [['ground', { color: '#5a7a3a', grass: 300, grassArea: 14, grassColor: '#6a8a40' }], ['house', { at: [-1, 0, -7], rot: 0.15, w: 6, d: 5, h: 3.2 }]],
    chars: [{ ...dad, pose: 'sit', expr: { brow: -0.3, open: 0.7, mouth: 'smile' }, at: [-0.6, 0, 0], rot: 0.7 },
      { who: 'jin', pose: 'stand', expr: 'sad', at: [1.2, 0, 0.5], rot: -1.0 }],
    build: stool(-0.6, 0, 0.45),
    bubbles: [{ text: 'When I was your age, I wanted to travel.', x: 40, y: 10, w: 62, tail: [26, 42] }],
    cam: { pos: [0.2, 1.2, 4.2], look: [0.3, 1.0, 0], fov: 46 } },

  // PAGE 8 — Grandfather's sword
  { h: 1.15, gap: 0.12, gutter: DK, ...LOOK.chest,
    bgColor: '#1a1410',
    set: [['room', { w: 6, d: 5, h: 3, wall: '#3a2c1e' }], ['chest', { at: [-1.3, 0, -1.2] }],
      ['shaft', { at: [0.8, 3, -0.6], w: 0.35, h: 6, rot: 0.2, color: '#d0b888', opacity: 0.22 }], ['shaft', { at: [-0.4, 3, -1.2], w: 0.25, h: 6, rot: 0.15, color: '#d0b888', opacity: 0.2 }]],
    chars: [{ ...dad, pose: 'kneel', expr: 'serious', at: [-0.8, 0, -0.2], rot: 0.6, props: [['sword', -1]], poseX: { rArm: [-1.4, 0, 0.1] } },
      { who: 'jin', pose: 'stand', expr: 'surprised', at: [1.2, 0, 0.5], rot: -0.8 }],
    particles: [{ count: 50, color: '#d8c8a0', size: 0.05, glow: true, box: [4, 3, 3], at: [0, 1.5, -0.5], rise: 0.03 }],
    bubbles: [{ text: 'This belonged to my father.', x: 28, y: 10, w: 48, tail: [24, 34] }],
    cam: { pos: [0.1, 1.3, 4.2], look: [0, 1.0, -0.4], fov: 46 } },
  { h: 1.15, gap: 0.03, gutter: DK, ...LOOK.chest,
    bgColor: '#1a1410',
    set: [['room', { w: 6, d: 5, h: 3, wall: '#3a2c1e' }], ['shaft', { at: [0.8, 3, -0.6], w: 0.35, h: 6, rot: 0.2, color: '#d0b888', opacity: 0.22 }]],
    chars: [{ ...dad, pose: 'reach', expr: 'serious', at: [-0.8, 0, 0.5], rot: 0.9, poseX: { rArm: [-1.1, 0, 0.3] } },
      { who: 'jin', pose: 'carry', expr: 'surprised', at: [0.5, 0, 0.4], rot: -0.2, headTilt: 0.2 }],
    build: combine(box([0.4, 1.05, 0.9], [1.3, 0.06, 0.1], '#5a3a22'), box([-0.15, 1.05, 0.9], [0.22, 0.05, 0.05], '#2a1a10')),
    particles: [{ count: 40, color: '#d8c8a0', size: 0.05, glow: true, box: [4, 3, 3], at: [0, 1.5, 0], rise: 0.03 }],
    bubbles: [{ text: "Don't confuse courage with foolishness.", x: 32, y: 8, w: 56, tail: [22, 32] }, { text: 'I promise.', x: 78, y: 24, w: 32, tail: [68, 32] }],
    cam: { pos: [0.1, 1.35, 3.8], look: [0, 1.1, 0.4], fov: 42 } },

  // PAGE 9 — My little boy
  { h: 1.15, gap: 0.12, ...LOOK.warmShop,
    bgColor: '#2a1c14',
    set: [['room', { w: 7, d: 6, h: 3, wall: '#4a3322', lamp: [2.5, 2.6, -1.5] }]],
    chars: [{ ...mum, pose: 'armsCrossed', expr: { brow: 0.7, open: 0.8, mouth: 'smirk' }, at: [-0.6, 0, -0.3], rot: 0.5 },
      { who: 'jin', pose: 'stand', expr: 'smile', at: [0.9, 0, 0.5], rot: -0.5, over: { top: '#3a3028', seed: 21 } }],
    build: combine(box([0, 0.75, -1.3], [2.0, 0.08, 1.0], '#5a3e28'), box([-0.9, 0.37, -1.3], [0.1, 0.74, 0.1], '#3a2418'), box([0.9, 0.37, -1.3], [0.1, 0.74, 0.1], '#3a2418'),
      box([0.2, 1.0, -1.3], [0.6, 0.4, 0.4], '#6a4a2a'), box([0.2, 1.22, -1.3], [0.62, 0.05, 0.42], '#3a2a1a')),
    bubbles: [{ text: 'Did you think your father could keep a secret from me?', x: 40, y: 11, w: 68, tail: [28, 38] }],
    cam: { pos: [0.2, 1.35, 4.0], look: [0.1, 1.2, 0], fov: 46 } },
  { h: 1.1, gap: 0.03, ...LOOK.warmShop,
    bgColor: '#2a1c14',
    set: [['room', { w: 7, d: 6, h: 3, wall: '#4a3322', lamp: [-2, 2.6, -2] }]],
    chars: [{ ...mum, pose: 'reach', expr: { brow: -0.5, open: 0.5, mouth: 'smile' }, at: [-0.3, 0, 0], rot: 0.9, poseX: { lArm: [-1.2, 0, -0.2], rArm: [-1.2, 0, -0.2], lElbow: -0.3, rElbow: -0.3 } },
      { who: 'jin', pose: 'reach', expr: 'closed', at: [0.3, 0, 0.05], rot: -0.9, poseX: { lArm: [-1.2, 0, 0.2], rArm: [-1.2, 0, 0.2], lElbow: -0.3, rElbow: -0.3 }, over: { top: '#3a3028', seed: 21 } }],
    bubbles: [{ text: 'My little boy.', x: 28, y: 10, w: 40, tail: [32, 34] }, { text: "I'm seventeen.", x: 72, y: 12, w: 36, tail: [68, 34] }],
    cam: { pos: [0.2, 1.5, 2.2], look: [0, 1.4, 0], fov: 42 } },

  // PAGE 10 — The southern gate
  { h: 1.15, gap: 0.12, ...LOOK.morning,
    sky: SKY.morning,
    set: [['ground', { color: '#8a8a7a', tex: 'cobble', size: 120 }], ['gate', { at: [0, 0, -9], scale: 0.4, color: '#8a867e' }], ['mountains', { far: '#a8b8c0', near: '#4a5a4a', layers: 3, h: 50 }]],
    chars: [{ who: 'jinSword', pose: 'stand', expr: 'serious', at: [-0.7, 0, 0], rot: 1.1 },
      { ...dad, pose: 'reach', expr: 'sad', at: [0.8, 0, 0], rot: -1.2, poseX: { rArm: [-1.1, 0, 0.1] } },
      { ...mum, pose: 'stand', expr: 'sad', at: [1.7, 0, 0.3], rot: -1.0, poseX: { rArm: [-2.0, 0, 0.1], rElbow: -1.8 } }],
    bubbles: [{ text: 'Twenty silver coins. Consider it an investment.', x: 62, y: 11, w: 64, tail: [58, 36] }],
    cam: { pos: [0.5, 1.4, 5.0], look: [0.5, 1.3, 0], fov: 48 } },
  { h: 1.05, gap: 0.03, ...LOOK.morning,
    sky: SKY.morning,
    set: [['ground', { color: '#8a8a7a', tex: 'cobble', size: 120 }], ['gate', { at: [0, 0, -10], scale: 0.4, color: '#8a867e' }]],
    chars: [{ who: 'jinSword', pose: 'bow', expr: 'closed', at: [0, 0, 0], rot: 0 }],
    bubbles: [{ text: 'Thank you.', x: 50, y: 12, w: 36, tail: [50, 46] }],
    cam: { pos: [0.2, 1.3, 3.0], look: [0, 1.1, 0], fov: 46 } },

  // PAGE 11 — Goodbye
  { h: 1.2, gap: 0.12, ...LOOK.morning,
    sky: SKY.morning,
    set: [['mountains', { far: '#a8b8c0', near: '#4a5a4a', layers: 3, h: 60 }], ['ground', { color: '#6a8a3a', grass: 600, grassArea: 40, grassColor: '#7a9a46' }],
      ['road', { path: [[-12, 0, -28], [-6, 0, -10], [-3, 0, 0], [3, 0, 8]], width: 4 }], ['gate', { at: [-14, 0, -30], scale: 0.6, color: '#8a867e' }]],
    chars: [{ who: 'jinSword', pose: 'fistUp', expr: 'smile', at: [0.5, 0, 0], rot: 0.2, poseX: { head: [-0.1, -1.0, 0] } },
      { ...dad, pose: 'stand', at: [-13.4, 0, -28], rot: 0.5 },
      { ...mum, pose: 'fistUp', expr: 'smile', at: [-12.4, 0, -28], rot: 0.5 }],
    particles: [{ count: 30, color: '#ffffff', size: 0.2, glow: true, box: [30, 6, 30], at: [0, 3, -10], rise: 0.05 }],
    bubbles: [{ text: 'Goodbye!', x: 72, y: 14, w: 36, kind: 'shout', tail: [36, 44] }],
    cam: { pos: [4, 1.7, 6], look: [-4, 2, -14], fov: 52 } },
  { h: 1.1, gap: 0.03, ...LOOK.morning,
    sky: SKY.morning,
    set: [['ground', { color: '#6a8a3a', grass: 500, grassArea: 20, grassColor: '#7a9a46' }], ['river', { at: [0, 0.03, -3], rot: 0.1, width: 3 }], ['willow', { at: [3, 0, -4], scale: 1.2 }]],
    chars: [{ who: 'jinSword', pose: 'reach', expr: 'smirk', at: [0, 0, 0], rot: 0.3 }],
    glows: [{ at: [-0.2, 1.3, 0.55], size: 0.25, color: '#ffffff', pulse: true }],
    particles: [{ count: 40, color: '#ffffff', size: 0.07, glow: true, box: [6, 1, 3], at: [0, 0.3, -3], rise: 0.2 }],
    bubbles: [{ text: "Well, I suppose you're coming with me.", x: 50, y: 10, w: 74, tail: [48, 38] }],
    cam: { pos: [0.5, 1.5, 1.8], look: [0, 1.35, 0.3], fov: 40 } },

  // PAGE 12 — The long road
  { h: 1.2, gap: 0.12, ...LOOK.morning,
    sky: SKY.morning,
    set: [['mountains', { far: '#9ab0c0', near: '#4a5a6a', layers: 5, h: 160, dist: 700, span: 400 }], ['ground', { color: '#6a8a3a', grass: 600, grassArea: 40, grassColor: '#7a9a46' }],
      ['road', { path: [[0, 0, 2], [3, 0, -12], [-4, 0, -30], [2, 0, -60], [-3, 0, -100], [0, 0, -160]], width: 4 }]],
    chars: [{ who: 'jinSword', pose: 'walk', at: [0, 0, 0], rot: P + 0.1 }],
    build: combine(hill(-50, -80, 40, 0.7, '#5a7a3a'), hill(60, -100, 50, 0.6, '#4a6a34'), hill(-20, -140, 60, 0.5, '#5a7840'), floorShadow([1.6, -0.6], [0.6, 5], -0.35, 0.35)),
    particles: [{ count: 30, color: '#ffffff', size: 0.1, glow: true, box: [20, 6, 30], at: [0, 3, -10], rise: 0.05 }],
    cam: { pos: [0, 1.4, 7], look: [0, 3, -80], fov: 55 } },
  { h: 1.1, gap: 0.03, ...LOOK.morning,
    sky: SKY.morning,
    chars: [{ who: 'jinSword', pose: 'stand', expr: 'determined', at: [0, 0, 0], rot: P / 2 }],
    speed: { type: 'streak', from: 0, to: 40, top: 20, bottom: 80, count: 30, color: '#ffffff', opacity: 0.35 },
    particles: [{ count: 40, color: '#4a6a30', size: 0.1, box: [4, 2, 3], at: [0, 1.6, 0], wind: 3, rise: 0.1 }],
    captions: [{ text: 'For the first time in his life, Jin had somewhere he needed to go.', x: 5, y: 6 }, { text: 'End of Chapter Five', x: 50, y: 92, center: true }],
    cam: { pos: [0.1, 1.62, 1.1], look: [0, 1.62, 0], fov: 36 } },
];
