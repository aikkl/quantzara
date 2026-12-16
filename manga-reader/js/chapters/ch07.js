// Chapter 7 — The Trial
import { SKY, LOOK } from './common.js';
const { inked } = await import('../toon.js').catch(() => ({}));
const { glow } = await import('../sets.js').catch(() => ({}));
const PI = Math.PI, NP = 0.12, PP = 0.03;

// project a world point into panel % (used for bubble tails / flash / speed focus)
const tp = (cam, h, p) => {
  const [px, py, pz] = cam.pos, [lx, ly, lz] = cam.look;
  let f = [lx - px, ly - py, lz - pz]; const n = Math.hypot(...f); f = f.map(v => v / n);
  let r = [-f[2], 0, f[0]]; const rn = Math.hypot(...r); r = r.map(v => v / rn);
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const d = [p[0] - px, p[1] - py, p[2] - pz], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const z = dot(d, f); if (z < 0.05) return [50, 50];
  const t = Math.tan((cam.fov || 35) * PI / 360);
  const X = (dot(d, r) * h / (z * t) + 1) / 2 * 100, Y = (1 - dot(d, u) / (z * t)) / 2 * 100;
  return [Math.round(Math.min(98, Math.max(2, X))), Math.round(Math.min(98, Math.max(2, Y)))];
};
const pn = (o) => {
  const f = (p) => tp(o.cam, o.h, p), r = { ...o };
  if (o.bubbles) r.bubbles = o.bubbles.map(({ at, ...b }) => at ? { ...b, tail: f(at) } : b);
  if (o.flash && o.flash.at) { const { at, ...rest } = o.flash; const [x, y] = f(at); r.flash = { ...rest, x, y }; }
  if (o.speed && o.speed.at) { const { at, ...rest } = o.speed; r.speed = { ...rest, focus: f(at) }; }
  return r;
};
const tilt = (ctx, i, rx, yaw = 0) => { const c = ctx.scene.children.filter(o => o.userData && o.userData.torso)[i]; if (c) { c.rotation.order = 'YXZ'; c.rotation.set(rx, yaw, 0); } };
const textPlane = (T, w, h, lines, bg, fg) => {
  const c = document.createElement('canvas'); c.width = 768; c.height = Math.round(768 * h / w);
  const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const [t, size, y] of lines) { let s = size * c.height; g.font = `bold ${s}px Impact, 'Arial Black', sans-serif`; while (g.measureText(t).width > c.width * 0.9) { s *= 0.93; g.font = `bold ${s}px Impact, 'Arial Black', sans-serif`; } g.fillText(t, c.width / 2, y * c.height); }
  return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c) }));
};
const box = (ctx, T, [w, h, d], [x, y, z], color, rot = 0) => { const m = inked(ctx.env, new T.BoxGeometry(w, h, d), color, { thick: 0.015 }); m.position.set(x, y, z); m.rotation.y = rot; ctx.scene.add(m); return m; };
const cyl = (ctx, T, [rt, rb, h], [x, y, z], color, seg = 24) => { const m = inked(ctx.env, new T.CylinderGeometry(rt, rb, h, seg), color, { thick: 0.015 }); m.position.set(x, y, z); ctx.scene.add(m); return m; };
const CROSS = { lLeg: [-1.3, 0, 0.75], lKnee: 2.4, rLeg: [-1.3, 0, 0.75], rKnee: 2.4 };

const HAN = { hair: 'balding', hairColor: '#b88a68', skin: '#b88a68', top: '#4a3828', robe: false, skirt: 0.25, skirtColor: '#2a2622', pants: '#2a2622', boots: '#1e1814', belt: '#2a1e16', sleeves: 'none', wraps: '#3a2a1e', bulk: 1.5, height: 1.1, seed: 90, look: { style: 'bold', irisColor: '#2a1e14', beard: '#0e0c0c', wrinkles: false } };
const CLERK = { hair: 'balding', hairColor: '#2a2420', top: '#5a5a6a', apron: undefined, belly: false, bulk: 1.0, height: 0.97, seed: 71, look: { beard: undefined, wrinkles: false } };
const NOBLE = (seed, top) => ({ top, skirtColor: top, cloak: '#a0a8b8', hairColor: '#2a2018', seed });
const yardSet = [['ground', { color: '#9a8660', size: 200, grass: 120, grassArea: 14, grassColor: '#8a7a50' }], ['fence', { at: [-6, 0, -5], n: 14 }]];

export default [
  // PAGE 1 — Too slow
  pn({ h: 1.15, gap: 0, ...LOOK.morning, sky: SKY.morning,
    set: [...yardSet, ['mountains', { far: '#a8b8c0', near: '#4a5a4a', layers: 3, h: 60 }]],
    chars: [{ who: 'han', over: HAN, pose: 'swing', expr: 'angry', at: [1.0, 0, 0], rot: -1.3, props: [['wsword', -1]] },
      { who: 'jinSword', pose: 'swing', expr: 'closed', at: [-0.8, 0, 0], rot: 1.2, props: [['wsword', -1]], poseX: { head: [0.25, 0.3, 0] } }],
    flash: { at: [-0.8, 1.4, 0.1], r: 22, opacity: 0.6 },
    speed: { type: 'radial', at: [-0.8, 1.4, 0.1], clear: 0.3, count: 55, opacity: 0.5, color: '#2a2a2a' },
    particles: [{ count: 50, color: '#c8b080', size: 0.1, box: [6, 2, 4], at: [0, 0.6, 0], wind: 0.5, rise: 0.3 }],
    captions: [{ text: 'Chapter 7: The Trial', x: 5, y: 4 }],
    sfx: [{ text: 'CRACK!', x: 50, y: 82, size: 0.17, rot: -12 }],
    bubbles: [{ text: 'Too slow!', x: 76, y: 14, w: 30, kind: 'shout', at: [1.0, 1.82, 0] }],
    cam: { pos: [0, 1.4, 4.2], look: [0.1, 1.4, 0], fov: 46 } }),
  pn({ h: 1.1, gap: PP, ...LOOK.morning, sky: SKY.morning,
    set: [...yardSet, ['mountains', { far: '#a8b8c0', near: '#4a5a4a', layers: 3, h: 60 }]],
    chars: [{ who: 'jinSword', pose: 'slump', expr: 'sad', at: [-0.8, 0, 0], rot: 0.35, props: [['wsword', -1]], poseX: { rArm: [0.1, 0, 0.1] } },
      { who: 'han', over: HAN, pose: 'armsCrossed', expr: 'unimpressed', at: [0.9, 0, 0], rot: -0.4 }],
    bubbles: [{ text: 'Master, when will you teach me cultivation?', x: 30, y: 12, w: 54, at: [-0.8, 1.45, 0] }, { text: "You can't even swing properly.", x: 74, y: 30, w: 42, at: [0.9, 1.82, 0] }],
    cam: { pos: [0, 1.4, 3.5], look: [0, 1.35, 0], fov: 44 } }),

  // PAGE 2 — Revenge
  pn({ h: 1.15, gap: NP, ...LOOK.morning, sky: SKY.morning,
    set: [...yardSet],
    chars: [{ who: 'han', over: HAN, pose: 'armsCrossed', expr: 'shout', at: [-0.7, 0, 0], rot: 0.35, headTilt: -0.55 },
      { who: 'jinSword', pose: 'stand', expr: 'serious', at: [1.0, 0, 0.1], rot: -0.4 }],
    bubbles: [{ text: "Boy, you'll be lucky to survive the first round!", x: 50, y: 11, w: 72, at: [-0.7, 1.85, 0] }],
    cam: { pos: [0.2, 0.9, 3.7], look: [0, 1.5, 0], fov: 46 } }),
  pn({ h: 1.1, gap: PP, ...LOOK.morning, sky: SKY.morning,
    set: [...yardSet],
    chars: [{ who: 'han', over: HAN, pose: 'throw', expr: 'smirk', at: [-1.2, 0, 0], rot: 0.9 },
      { who: 'jinSword', pose: 'reach', expr: 'determined', at: [1.2, 0, 0], rot: -0.9 }],
    build: (ctx, T) => { const b = textPlane(T, 0.5, 0.36, [['BASIC QI', 0.2, 0.3], ['BREATHING', 0.2, 0.62]], '#cdbf98', '#2a1a10'); b.position.set(0.1, 1.9, 0.9); b.rotation.set(-0.2, 0, 0.25); ctx.scene.add(b); ctx.anim(t => { b.rotation.z = 0.25 + Math.sin(t * 2) * 0.1; }); },
    bubbles: [{ text: "There's someone I need to defeat.", x: 74, y: 12, w: 46, at: [1.2, 1.62, 0] }, { text: "Practice every night. And don't expect miracles.", x: 28, y: 86, w: 52, at: [-1.2, 1.8, 0] }],
    cam: { pos: [0, 1.5, 4.6], look: [0, 1.5, 0], fov: 46 } }),

  // PAGE 3 — Breathing
  pn({ h: 1.15, gap: NP, ...LOOK.nightBlue, gutter: '#0b0c12', bgColor: '#080a12',
    set: [['room', { w: 6, d: 5, h: 3, wall: '#2a2c3a', lamp: [1.2, 0.5, 0.4] }], ['shaft', { at: [-1.6, 2.2, -1.5], w: 1.4, h: 5, rot: 0.6, color: '#a8c0ff', opacity: 0.22 }]],
    chars: [{ who: 'jinSword', pose: 'sit', expr: 'closed', at: [0, -0.35, 0], rot: 0.15, poseX: { ...CROSS, lArm: [-0.5, 0, 0.1], rArm: [-0.5, 0, 0.1], head: [0.1, 0, 0] } }],
    build: (ctx, T) => { box(ctx, T, [0.5, 0.03, 0.36], [0, 0.04, 0.75], '#d8c8a0', 0.1); },
    glows: [{ at: [1.2, 0.25, 0.4], size: 1.4, color: '#ffb050', flicker: true }],
    particles: [{ count: 30, color: '#bfe0ff', size: 0.04, glow: true, box: [3, 2, 3], at: [0, 1.2, 0], rise: 0.04 }],
    captions: [{ text: 'An hour passed. Nothing.', x: 5, y: 4 }],
    cam: { pos: [1.3, 1.2, 3.4], look: [0, 0.65, 0], fov: 46 } }),
  pn({ h: 1.0, gap: PP, ...LOOK.nightBlue, gutter: '#0b0c12', bgColor: '#080a12',
    chars: [{ who: 'jinSword', pose: 'stand', expr: { brow: 0.55, open: 0.1, mouth: 'frown', lookX: 0.2, lookY: -0.6 }, at: [0, 0, 0], rot: 0, poseX: { lArm: [-1.3, 0.5, 0.2], lElbow: -1.7 }, headTilt: 0.12 }],
    glows: [{ at: [0.17, 1.38, 0.3], size: 0.2, color: '#9a70ff', pulse: true }],
    bubbles: [{ text: "You're useless too.", x: 72, y: 14, w: 36, kind: 'think', at: [0.17, 1.36, 0.3] }],
    cam: { pos: [0.1, 1.55, 1.0], look: [0, 1.5, 0], fov: 40 } }),

  // PAGE 4 — Participant 128
  pn({ h: 1.15, gap: NP, ...LOOK.warmShop, bgColor: '#2a2018',
    set: [['room', { w: 12, d: 8, h: 4.5, wall: '#4a3a2c', lamp: [3, 3.4, -2.5] }]],
    chars: [{ who: 'baker', over: CLERK, pose: 'stand', expr: 'unimpressed', at: [1.3, 0, 0], rot: -1.35 },
      { who: 'jinSword', pose: 'stand', expr: 'determined', at: [-1.3, 0, 0.1], rot: 1.3 },
      ...[[-4, -2.5, 0], [-2.5, -3, 1], [-0.5, -3, 2], [2, -2.8, 3], [3.8, -2.4, 4], [-3.2, -1.2, 5], [4.2, -0.4, 6]].map(([x, z, i]) => ({ who: i % 2 ? 'villager' : 'daren', pose: i % 3 ? 'stand' : 'armsCrossed', expr: 'serious', at: [x, 0, z], rot: 0.3 - i * 0.1, over: { seed: 200 + i, top: ['#6a3a3a', '#3a5a6a', '#5a6a3a', '#6a5a3a'][i % 4] } }))],
    build: (ctx, T) => { box(ctx, T, [1.0, 0.9, 2.4], [0.2, 0.45, 0], '#6a4a30'); box(ctx, T, [0.4, 0.02, 0.5], [0.3, 0.92, 0.3], '#d8c8a0', 0.2); },
    bubbles: [{ text: 'Cultivation boundary?', x: 76, y: 14, w: 40, at: [1.3, 1.55, 0] }, { text: 'Not yet.', x: 24, y: 22, w: 24, at: [-1.3, 1.62, 0.1] }],
    cam: { pos: [0, 1.5, 4.8], look: [0, 1.25, 0], fov: 46 } }),
  pn({ h: 1.0, gap: PP, ...LOOK.warmShop, bgColor: '#2a2018',
    chars: [],
    build: (ctx, T) => {
      box(ctx, T, [3, 0.2, 2.4], [0, -0.1, 0], '#6a4a30'); box(ctx, T, [0.9, 0.01, 0.65], [0, 0.01, 0], '#d8c8a0', 0.1);
      const ink = new T.Mesh(new T.CircleGeometry(0.17, 20), new T.MeshBasicMaterial({ color: '#b01818' })); ink.rotation.x = -PI / 2; ink.position.set(0.05, 0.02, 0); ctx.scene.add(ink);
      cyl(ctx, T, [0.14, 0.14, 0.1], [0.05, 0.08, 0], '#2a1a12', 16); cyl(ctx, T, [0.05, 0.06, 0.3], [0.05, 0.3, 0], '#3a2418', 12);
      box(ctx, T, [0.34, 0.2, 0.3], [0.05, 0.5, 0], '#c8a080'); box(ctx, T, [0.5, 0.18, 0.28], [0.35, 0.6, 0.05], '#4a4a5a', 0.3);
    },
    flash: { at: [0.05, 0.08, 0], r: 22, opacity: 0.5 },
    speed: { type: 'radial', at: [0.05, 0.1, 0], clear: 0.28, count: 50, opacity: 0.5, color: '#2a2a2a' },
    particles: [{ count: 40, color: '#d8c8a0', size: 0.04, box: [1.2, 0.4, 1.2], at: [0.05, 0.2, 0], rise: 0.3 }],
    sfx: [{ text: 'THUNK!', x: 24, y: 80, size: 0.17, rot: -10 }],
    bubbles: [{ text: 'Participant 128. Next!', x: 62, y: 16, w: 46, tail: [74, -6] }],
    cam: { pos: [0.3, 1.2, 1.2], look: [0.05, 0.1, 0], fov: 46 } }),

  // PAGE 5 — Without a miracle
  pn({ h: 1.15, gap: NP, ...LOOK.morning, sky: SKY.morning,
    set: [['ground', { color: '#ffffff', tex: 'cobble', size: 120 }], ['wallRow', { width: 7, count: 6, z0: 4 }]],
    chars: [{ who: 'cassian', pose: 'armsCrossed', expr: 'smirk', at: [-0.7, 0, 0], rot: 0.3, headTurn: 0.55, headTilt: -0.08 },
      { who: 'cassian', over: NOBLE(111, '#4a2a5a'), pose: 'stand', expr: 'grin', at: [0.6, 0, -0.9], rot: 0.1 },
      { who: 'cassian', over: NOBLE(112, '#2a5a4a'), pose: 'standWide', expr: 'smirk', at: [1.9, 0, -0.3], rot: -0.2 },
      { who: 'cassian', over: NOBLE(113, '#5a2a2a'), pose: 'armsCrossed', expr: 'grin', at: [-2.2, 0, -1.2], rot: 0.4 },
      { who: 'jinSword', pose: 'walk', expr: 'neutral', at: [3.4, 0, -14], rot: -0.6, props: [['wsword', -1]] }],
    bubbles: [{ text: "He's not even a cultivator. Perhaps he'll entertain us.", x: 54, y: 12, w: 70, at: [-0.7, 1.62, 0] }],
    cam: { pos: [0.5, 1.5, 3.9], look: [0.6, 1.35, -2], fov: 46 } }),
  pn({ h: 1.1, gap: PP, ...LOOK.nightBlue, gutter: '#0b0c12', sky: SKY.night,
    set: [['ground', { color: '#4a4a40', size: 200, grass: 100, grassArea: 12, grassColor: '#3a4a3a' }], ['fence', { at: [-5, 0, -5], n: 12 }], ['mountains', { far: '#2a3048', near: '#0e1018', layers: 3, h: 50 }]],
    chars: [{ who: 'jinSword', pose: 'swing', expr: 'determined', at: [0, 0, 0], rot: -0.6, props: [['wsword', -1]], poseX: { lLeg: [-0.6, 0.0, 0.25] } }],
    particles: [{ count: 50, color: '#d8ecff', size: 0.05, glow: true, box: [2.4, 1.6, 1.6], at: [0, 1.5, 0], wind: 0.9, rise: -0.3 }],
    speed: { type: 'streak', from: 10, to: 90, top: 20, bottom: 90, count: 25, angle: 0, color: '#b8d0ff', opacity: 0.35 },
    bubbles: [{ text: "Then I'll do it without one.", x: 50, y: 12, w: 54, at: [0, 1.62, 0] }],
    captions: [{ text: 'End of Chapter 7', x: 50, y: 91, center: true }],
    cam: { pos: [1.4, 1.2, 3.8], look: [0, 1.3, 0], fov: 46, roll: 0.06 } }),
];
