// Chapter 10 — The Duel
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

const HAN = { hair: 'balding', hairColor: '#b88a68', skin: '#b88a68', top: '#4a3828', robe: false, skirt: 0.25, skirtColor: '#2a2622', pants: '#2a2622', boots: '#1e1814', belt: '#2a1e16', sleeves: 'none', wraps: '#3a2a1e', bulk: 1.5, height: 1.1, seed: 90, look: { style: 'bold', irisColor: '#2a1e14', beard: '#0e0c0c', wrinkles: false } };
const KAI = { hair: 'tied', hairColor: '#0c0c10', top: '#e8e8ec', skirtColor: '#e8e8ec', robe: true, skirt: 0.5, belt: '#a8aab0', sleeves: 'long', sleeveColor: '#e8e8ec', pants: '#d8d8dc', sword: 'wood', height: 1.0, look: { style: 'sharp', irisColor: '#2a2a30', irisLight: '#9aa0b0' } };
const SYS = LOOK.system;
const yard = [['ground', { color: '#9a8660', size: 200, grass: 140, grassArea: 14, grassColor: '#8a7a50' }], ['fence', { at: [-6, 0, -6], n: 14 }]];
const duel = (kaiPose, jinPose, kx, jx, kPoseX = {}, jPoseX = {}, ke = 'determined', je = 'angry') => [
  { who: 'kai', over: KAI, pose: kaiPose, expr: ke, at: [kx, 0, 0], rot: 1.25, props: [['wsword', -1]], poseX: kPoseX },
  { who: 'jinSword', pose: jinPose, expr: je, at: [jx, 0, 0], rot: -1.25, props: [['wsword', -1]], poseX: jPoseX }];

export default [
  // PAGE 1 — Kai
  pn({ h: 1.15, gap: 0, ...LOOK.morning, sky: SKY.morning,
    set: [...yard, ['mountains', { far: '#a8b8c0', near: '#4a5a4a', layers: 3, h: 60 }]],
    chars: [{ who: 'han', over: HAN, pose: 'swing', expr: 'cold', at: [-0.9, 0, 0], rot: 1.25, props: [['wsword', -1]], poseX: { rArm: [-1.5, 0, 0.3] } },
      { who: 'jinSword', pose: 'guard', expr: 'shout', at: [0.9, 0, 0.1], rot: -1.2, props: [['wsword', -1]], poseX: { torso: [0.3, 0.6, 0.1], lLeg: [-0.7, 0, 0.2] } }],
    flash: { at: [0, 1.45, 0.1], r: 18, opacity: 0.6 },
    speed: { type: 'radial', at: [0, 1.45, 0.1], clear: 0.3, count: 50, opacity: 0.45, color: '#2a2a2a' },
    particles: [{ count: 40, color: '#c8b080', size: 0.1, box: [3, 0.5, 2], at: [0.9, 0.3, 0], wind: 0.8, rise: 0.3 }],
    captions: [{ text: 'Chapter 10: The Duel', x: 5, y: 4 }],
    sfx: [{ text: 'CLACK!', x: 50, y: 84, size: 0.17, rot: -10 }],
    cam: { pos: [0, 1.4, 4.4], look: [0, 1.4, 0], fov: 46, roll: 0.04 } }),
  pn({ h: 1.1, gap: PP, ...LOOK.morning, sky: SKY.morning, rim: '#fff0c0', rimAmt: 1.4,
    set: [['ground', { color: '#9a8660', size: 200, grass: 100, grassArea: 10, grassColor: '#8a7a50' }], ['fence', { at: [-6, 0, -2.5], n: 6 }], ['fence', { at: [2.2, 0, -2.5], n: 6 }], ['shaft', { at: [0, 4, -3], w: 3, h: 9, rot: 0.1, color: '#fff0c0', opacity: 0.25 }]],
    chars: [{ who: 'kai', over: KAI, pose: 'bow', expr: 'smile', at: [0, 0, 0], rot: 0.1, props: [['wsword', -1]], poseX: { torso: [0.35, 0, 0] } }],
    build: (ctx, T) => { box(ctx, T, [0.3, 3, 0.3], [-1.6, 1.5, -2.6], '#6a4a30'); box(ctx, T, [0.3, 3, 0.3], [1.6, 1.5, -2.6], '#6a4a30'); box(ctx, T, [3.8, 0.3, 0.35], [0, 3.05, -2.6], '#6a4a30'); },
    glows: [{ at: [0.4, 2.2, -3.2], size: 9, color: '#fff0c0', pulse: true, opacity: 0.55 }],
    particles: [{ count: 50, color: '#fff4d0', size: 0.08, glow: true, box: [6, 4, 5], at: [0, 2, -1], rise: 0.05 }],
    bubbles: [{ text: 'Master Han. Care for a friendly duel?', x: 50, y: 12, w: 62, at: [0, 1.5, 0.3] }],
    cam: { pos: [0, 0.9, 3.8], look: [0, 1.4, 0], fov: 46 } }),

  // PAGE 2 — Survival quest
  pn({ h: 1.15, gap: NP, ...LOOK.morning, sky: SKY.morning,
    set: [...yard],
    chars: duel('swing', 'guard', -1.0, 0.85, { rArm: [-1.5, 0, 0.3], torso: [0.5, -0.6, 0], rLeg: [0.9, 0, 0.1] }, { torso: [-0.2, 0.3, 0], lArm: [-1.6, 0.3, 0.2], rArm: [-1.5, -0.2, 0.2] }, 'determined', 'wide'),
    particles: [{ count: 140, color: '#c8a870', size: 0.2, box: [3.5, 0.8, 2], at: [0, 0.3, 0], wind: 1.0, rise: 0.5 }],
    speed: { type: 'streak', from: 0, to: 100, top: 25, bottom: 95, count: 45, angle: 0, color: '#f4e2c0', opacity: 0.55 },
    flash: { at: [0, 1.4, 0], r: 16, opacity: 0.45 },
    sfx: [{ text: 'WHOOSH!', x: 28, y: 84, size: 0.17, rot: -10 }],
    cam: { pos: [0, 0.7, 3.8], look: [0, 1.3, 0], fov: 46, roll: -0.07 } }),
  pn({ h: 1.0, gap: PP, ...SYS, gutter: '#060a14', bgColor: '#06101e',
    chars: [{ who: 'jinSword', pose: 'stand', expr: 'wide', at: [0, 0, 0], rot: 0.35, aura: '#7fd0ff' }],
    particles: [{ count: 40, color: '#9ae0ff', size: 0.03, glow: true, box: [2, 2, 2], at: [0, 1.6, 0.4], rise: 0.3 }],
    system: [{ head: 'SURVIVAL QUEST', lines: ['ENDURE 20 EXCHANGES'], x: 70, y: 28, w: 52, size: 0.9 }],
    cam: { pos: [0.1, 1.66, 0.9], look: [0.3, 1.62, 0], fov: 40 } }),

  // PAGE 3 — Stubborn
  pn({ h: 1.15, gap: NP, ...LOOK.morning, sky: SKY.morning,
    set: [...yard],
    chars: duel('swing', 'guard', -1.0, 0.85, { rArm: [-1.8, 0, 0.5], torso: [0.3, -0.5, 0] }, { torso: [-0.25, 0.3, 0.1], lArm: [-0.3, 0, 0.3], rArm: [-0.4, 0, 0.3] }, 'cold', 'angry'),
    flash: { at: [0.7, 1.45, 0], r: 20, opacity: 0.6 },
    speed: { type: 'radial', at: [0.7, 1.45, 0], clear: 0.3, count: 55, opacity: 0.5, color: '#2a2a2a' },
    sfx: [{ text: 'CRACK!', x: 70, y: 84, size: 0.18, rot: -10 }],
    bubbles: [{ text: "You're surprisingly stubborn.", x: 30, y: 12, w: 46, at: [-1.0, 1.62, 0] }],
    cam: { pos: [0, 1.3, 4.0], look: [0, 1.4, 0], fov: 46 } }),
  pn({ h: 1.1, gap: PP, ...LOOK.morning, sky: SKY.morning,
    set: [...yard],
    chars: duel('stand', 'guard', -1.0, 0.75, { rArm: [-1.5, 0, 0.1], rElbow: -0.1, torso: [0.35, -0.2, 0], lLeg: [-0.5, 0, 0.1], rLeg: [0.6, 0, 0.1] }, { torso: [0.1, -0.5, 0], lArm: [-1.0, 0.3, 0.2], rArm: [-1.3, -0.3, 0.2], lLeg: [-0.3, 0, 0.4] }, 'cold', 'determined'),
    flash: { at: [-0.1, 1.35, 0.1], r: 14, opacity: 0.7, color: '#fff4d0' },
    system: [{ lines: ['20/20 QUEST COMPLETE! +50 XP'], x: 74, y: 6, w: 44, size: 0.7 }],
    particles: [{ count: 30, color: '#ffe8a0', size: 0.05, glow: true, box: [0.4, 0.4, 0.3], at: [-0.1, 1.35, 0.1], wind: 0.5, rise: 0.4 }],
    cam: { pos: [0.1, 1.4, 3.7], look: [-0.1, 1.4, 0], fov: 46, roll: 0.05 } }),

  // PAGE 4 — Qi Sense
  pn({ h: 1.1, gap: NP, ...LOOK.morning, sky: SKY.morning,
    set: [...yard],
    chars: [{ who: 'jinSword', pose: 'lie', expr: 'closed', at: [1.7, 0, 0.4], rot: PI / 2 },
      { who: 'kai', over: KAI, pose: 'stand', expr: 'grin', at: [0.2, 0, -1.0], rot: 0.15, props: [['wsword', -1]], headTilt: -0.3, poseX: { rArm: [-0.4, 0, 0.3], rElbow: -2.3 } }],
    particles: [{ count: 30, color: '#c8b080', size: 0.1, box: [3, 0.4, 1.5], at: [0.8, 0.3, 0.4], rise: 0.3 }],
    bubbles: [{ text: "Could've mentioned you were that strong.", x: 30, y: 14, w: 52, at: [0.0, 0.3, 0.4] }],
    cam: { pos: [0.4, 1.0, 4.4], look: [0.3, 0.8, 0], fov: 46 } }),
  pn({ h: 1.0, gap: PP, ...SYS, gutter: '#060a14', bgColor: '#10141e',
    set: [['room', { w: 6, d: 5, h: 3, wall: '#2a2a34', lamp: [-1.8, 0.8, -1.2] }]],
    chars: [{ who: 'jinSword', pose: 'sit', expr: 'surprised', at: [0, 0, 0], rot: -0.25, aura: '#7fd0ff' }],
    build: (ctx, T) => { box(ctx, T, [2.4, 0.2, 1.4], [0, 0.38, -0.1], '#5a4838'); },
    glows: [{ at: [-1.8, 0.8, -1.2], size: 2, color: '#ffb050', flicker: true }],
    system: [{ lines: ['NEW SKILL: QI SENSE - BASIC'], x: 68, y: 22, w: 54, size: 0.85 }],
    cam: { pos: [0.5, 1.2, 3.2], look: [0, 1.0, 0], fov: 46 } }),

  // PAGE 5 — A tiny spark
  pn({ h: 1.15, gap: NP, ...LOOK.night, gradeAmt: 0.65, grade: '#101820', gutter: '#05060a', bgColor: '#03040a',
    chars: [{ who: 'han', over: HAN, pose: 'stand', expr: 'cold', at: [-1.1, 0, 0], rot: 0.3, silhouette: '#07080d' },
      { who: 'kai', over: KAI, pose: 'stand', expr: 'cold', at: [1.1, 0, 0], rot: -0.3, silhouette: '#07080d' }],
    glows: [...[0.4, 0.8, 1.2, 1.6, 2.0].map((y, i) => ({ at: [-1.1 + (i % 2 ? 0.05 : -0.05), y, 0.1], size: 1.6 - i * 0.1, color: '#3a8aff', pulse: true, opacity: 0.8 })),
      ...[0.5, 1.0, 1.5].map((y, i) => ({ at: [1.1, y, 0.1], size: 0.9, color: '#ff8a30', flicker: true, opacity: 0.85 })), { at: [1.1, 1.7, 0.1], size: 0.5, color: '#ffc060', flicker: true }],
    particles: [{ count: 90, color: '#5aa0ff', size: 0.07, glow: true, box: [0.9, 2.2, 0.5], at: [-1.1, 1.1, 0.1], rise: 0.9 }, { count: 60, color: '#ff9a40', size: 0.06, glow: true, box: [0.5, 1.6, 0.4], at: [1.1, 1.0, 0.1], rise: 1.2 }],
    cam: { pos: [0, 1.4, 6.0], look: [0, 1.3, 0], fov: 40 } }),
  pn({ h: 1.1, gap: PP, ...SYS, gutter: '#060a14', bgColor: '#080c16', rimAmt: 1.0,
    chars: [{ who: 'jinSword', pose: 'palmsUp', expr: 'determined', at: [0, 0, 0], rot: 0.05, poseX: { head: [0.5, 0, 0] } }],
    glows: [{ at: [0.2, 0.98, 0.4], size: 0.28, color: '#ffe8a0', flicker: true }, { at: [0.2, 0.98, 0.4], size: 0.7, color: '#ffc050', flicker: true, opacity: 0.35 }],
    particles: [{ count: 16, color: '#ffe8a0', size: 0.02, glow: true, box: [0.2, 0.2, 0.2], at: [0.2, 1.0, 0.4], rise: 0.4 }],
    bubbles: [{ text: 'So that\'s how far behind I am. Not forever.', x: 50, y: 12, w: 70, at: [0, 1.5, 0.12] }],
    captions: [{ text: 'End of Chapter 10', x: 50, y: 92, center: true }],
    cam: { pos: [0, 1.5, 1.7], look: [0, 1.2, 0.2], fov: 42 } }),
];
