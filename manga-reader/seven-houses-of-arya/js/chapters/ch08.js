// Chapter 8 — Awakening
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
const REN = { hair: 'short', hairColor: '#0b0b0b', skin: '#b88458', top: '#a02820', sleeves: 'none', bulk: 1.28, height: 1.04, seed: 81, look: { style: 'bold', irisColor: '#2a1a10' } };
const CROSS = { lLeg: [-1.3, 0, 0.75], lKnee: 2.4, rLeg: [-1.3, 0, 0.75], rKnee: 2.4 };
const SYS = LOOK.system;
const lantern = (ctx, T, x, z) => { cyl(ctx, T, [0.05, 0.06, 2.4], [x, 1.2, z], '#3a2a1e', 8); box(ctx, T, [0.3, 0.36, 0.3], [x, 2.55, z], '#ffcf70'); if (glow) glow(ctx, { at: [x, 2.55, z], size: 3, color: '#ffb050', flicker: true }); };

export default [
  // PAGE 1 — The arena
  pn({ h: 1.3, gap: 0, ...LOOK.sunrise, sky: SKY.sunrise,
    set: [['arena', { at: [0, 0, 0] }]],
    chars: [{ who: 'jinSword', pose: 'stand', expr: 'determined', at: [-1, 0, 4], rot: 0.5, scale: 1 }, { who: 'daren', over: REN, pose: 'stand', expr: 'grin', at: [1.5, 0, -2], rot: -0.4 }],
    particles: [{ count: 160, color: '#f0c070', size: 0.35, glow: true, box: [40, 10, 40], at: [0, 6, -5], wind: 0.3, rise: 0.05 }],
    captions: [{ text: 'Chapter 8: Awakening', x: 5, y: 4 }],
    bubbles: [{ text: 'Participant 128! Enter!', x: 70, y: 28, w: 40, kind: 'shout', tail: [90, 6] }],
    cam: { pos: [0, 5.5, 20], look: [0, 6.5, -20], fov: 64, drift: 0.05 } }),
  pn({ h: 1.1, gap: PP, ...LOOK.sunrise, sky: SKY.sunrise,
    set: [['arena', { at: [0, 0, 0] }]],
    chars: [{ who: 'jinSword', pose: 'guard', expr: 'determined', at: [-1.2, 0, 0], rot: 1.2, props: [['wsword', -1]] },
      { who: 'daren', over: REN, pose: 'stand', expr: 'grin', at: [1.3, 0, 0], rot: -1.2, props: [['wsword', -1]], poseX: { lArm: [-0.3, 0, 0.6], torso: [0, 0.2, 0.05] } }],
    particles: [{ count: 60, color: '#d8b070', size: 0.15, box: [8, 2, 6], at: [0, 0.8, 0], wind: 0.4, rise: 0.1 }],
    bubbles: [{ text: "A commoner without Qi? This'll be quick.", x: 72, y: 14, w: 52, at: [1.3, 1.75, 0] }],
    cam: { pos: [0, 1.4, 5.2], look: [0, 1.4, 0], fov: 44 } }),

  // PAGE 2 — Outmatched
  pn({ h: 1.15, gap: NP, ...LOOK.sunrise, sky: SKY.sunrise,
    set: [['arena', { at: [0, 0, 0] }]],
    chars: [{ who: 'daren', over: REN, pose: 'swing', expr: 'shout', at: [-0.8, 0, 0], rot: 1.2, props: [['wsword', -1]], poseX: { rArm: [-2.6, 0, 0.5], torso: [0.3, -0.3, 0] } },
      { who: 'jinSword', pose: 'guard', expr: 'angry', at: [1.1, 0, 0.1], rot: -1.3, props: [['wsword', -1]], poseX: { torso: [-0.1, 0.3, 0] } }],
    particles: [{ count: 70, color: '#c8a070', size: 0.12, box: [2, 0.4, 2], at: [1.2, 0.15, 0], wind: -1.2, rise: 0.3 }, { count: 40, color: '#b89060', size: 0.04, box: [1, 1, 1], at: [0.15, 1.9, 0], wind: 1, rise: 0.5 }],
    flash: { at: [0.15, 1.9, 0], r: 26, opacity: 0.6 },
    speed: { type: 'radial', at: [0.15, 1.9, 0], clear: 0.25, count: 70, opacity: 0.6, color: '#f0d8a0' },
    sfx: [{ text: 'BAM!', x: 24, y: 80, size: 0.2, rot: -12 }],
    cam: { pos: [0.2, 0.9, 4.0], look: [0.1, 1.6, 0], fov: 46, roll: 0.08 } }),
  pn({ h: 1.0, gap: PP, ...LOOK.sunrise, sky: SKY.sunrise,
    set: [['arena', { at: [0, 0, 0] }]],
    chars: [{ who: 'han', over: HAN, pose: 'armsCrossed', expr: 'angry', at: [0, 1.0, -27.0], rot: 0 }],
    particles: [{ count: 40, color: '#f0c070', size: 0.1, glow: true, box: [6, 3, 6], at: [0, 3, -26], rise: 0.05 }],
    bubbles: [{ text: 'That foolish boy...', x: 72, y: 16, w: 34, at: [0, 2.7, -27.0] }],
    cam: { pos: [0.8, 2.7, -23.5], look: [0, 2.7, -27.0], fov: 40 } }),

  // PAGE 3 — Defeat
  pn({ h: 1.15, gap: NP, ...LOOK.sunrise, sky: SKY.sunrise,
    set: [['arena', { at: [0, 0, 0] }]],
    chars: [{ who: 'daren', over: REN, pose: 'swing', expr: 'angry', at: [-0.9, 0, 0.2], rot: 1.2, props: [['wsword', -1]], poseX: { rArm: [-1.4, 0, 0.5] } },
      { who: 'jinSword', pose: 'swing', expr: 'determined', at: [0.9, 0, -0.2], rot: -1.0, props: [['wsword', -1]], poseX: { torso: [0.2, -1.0, 0], lLeg: [-0.6, 0, 0.3] } }],
    flash: { at: [-0.5, 1.5, 0.2], r: 18, opacity: 0.5 },
    speed: { type: 'streak', from: 10, to: 90, top: 10, bottom: 90, count: 35, angle: -4, color: '#f0d8a0', opacity: 0.4 },
    bubbles: [{ text: 'You little...', x: 26, y: 14, w: 30, at: [-0.9, 1.7, 0.2] }],
    cam: { pos: [0, 1.3, 4.0], look: [0, 1.4, 0], fov: 46 } }),
  pn({ h: 1.15, gap: PP, ...LOOK.sunrise, sky: SKY.sunrise,
    set: [['arena', { at: [0, 0, 0] }]],
    chars: [{ who: 'daren', over: REN, pose: 'stand', expr: 'shout', at: [-1.0, 0, 0], rot: 1.2, poseX: { rLeg: [-1.5, 0, 0], rKnee: 0.1, torso: [-0.1, 0, 0], lArm: [-0.8, 0, 0.6] } },
      { who: 'jinSword', pose: 'fall', expr: 'shout', at: [1.1, 0.05, 0], rot: -1.2 }],
    build: (ctx, T) => { const s = box(ctx, T, [0.08, 0.9, 0.04], [1.9, 2.0, -0.5], '#a07a4c'); ctx.anim(t => { s.rotation.z = t * 6; s.position.y = 2.0 + Math.sin(t * 1.5) * 0.12; }); },
    particles: [{ count: 80, color: '#c8a070', size: 0.15, box: [3, 0.6, 2], at: [0.6, 0.2, 0], wind: 1.0, rise: 0.4 }],
    flash: { at: [0.3, 1.0, 0], r: 22, opacity: 0.6 },
    speed: { type: 'radial', at: [0.3, 1.0, 0], clear: 0.26, count: 60, opacity: 0.55, color: '#f0d8a0' },
    sfx: [{ text: 'CRACK!', x: 28, y: 82, size: 0.18, rot: -10 }],
    bubbles: [{ text: 'Winner, Ren!', x: 74, y: 12, w: 34, kind: 'shout', tail: [92, 0] }],
    cam: { pos: [0, 1.2, 4.2], look: [0.1, 1.1, 0], fov: 46, roll: -0.05 } }),

  // PAGE 4 — The first strand
  pn({ h: 1.15, gap: NP, ...LOOK.nightBlue, gutter: '#0b0c12', sky: SKY.night,
    set: [['ground', { color: '#4a4a40', size: 200, grass: 100, grassArea: 12, grassColor: '#3a4a3a' }], ['fence', { at: [-5, 0, -6], n: 12 }]],
    chars: [{ who: 'jinSword', pose: 'swing', expr: 'determined', at: [-0.8, 0, 0.8], rot: 0.6, props: [['wsword', -1]] },
      { who: 'han', over: HAN, pose: 'stand', expr: 'cold', at: [2.0, 0, -4.5], rot: -0.4 }],
    build: (ctx, T) => lantern(ctx, T, 3.4, -2.5),
    particles: [{ count: 30, color: '#ffc880', size: 0.06, glow: true, box: [4, 3, 4], at: [3, 2, -2.5], rise: 0.1 }],
    bubbles: [{ text: 'You lost. Go rest.', x: 74, y: 12, w: 40, at: [2.0, 1.9, -4.5] }, { text: 'One more swing.', x: 28, y: 24, w: 34, at: [-0.8, 1.6, 0.8] }],
    cam: { pos: [-0.2, 1.4, 4.8], look: [0.6, 1.3, -1], fov: 46 } }),
  pn({ h: 1.1, gap: PP, ...LOOK.nightBlue, gutter: '#0b0c12', sky: SKY.night,
    set: [['ground', { color: '#3a4a3a', size: 200, grass: 300, grassArea: 8, grassColor: '#3a5a3a' }], ['willow', { at: [0, 0, -3.2], scale: 1.2 }]],
    chars: [{ who: 'jinSword', pose: 'sit', expr: 'closed', at: [0, -0.35, 0], rot: 0.1, poseX: { ...CROSS, lArm: [-0.5, 0, 0.1], rArm: [-0.5, 0, 0.1] } }],
    glows: [{ at: [0, 0.78, 0.2], size: 0.5, color: '#ffc850', pulse: true }],
    particles: [{ count: 40, color: '#ffd878', size: 0.05, glow: true, box: [2.4, 1.6, 2.4], at: [0, 0.8, 0.2], rise: -0.2 }],
    bubbles: [{ text: 'Is that... Qi?', x: 74, y: 16, w: 30, size: 0.85, at: [0, 1.1, 0] }],
    cam: { pos: [0.7, 0.95, 2.6], look: [0, 0.7, 0], fov: 44 } }),

  // PAGE 5 — System awakened
  pn({ h: 1.15, gap: NP, ...SYS, gutter: '#060a14', bgColor: '#050a16',
    chars: [{ who: 'jinSword', pose: 'reach', expr: 'wide', at: [0, 0, 0], rot: 0.05, aura: '#7fd0ff', poseX: { rArm: [-1.1, 0, 0.1], rElbow: -1.3 } }],
    glows: [{ at: [-0.2, 1.15, 0.45], size: 0.9, color: '#7fd0ff', pulse: true }, { at: [0, 1.3, -0.4], size: 5, color: '#2a70c0', pulse: true, opacity: 0.5 }],
    particles: [{ count: 60, color: '#9ae0ff', size: 0.04, glow: true, box: [3, 3, 2], at: [0, 1.4, 0.4], rise: 0.4 }],
    system: [{ head: 'SYSTEM AWAKENED', lines: ['LEVEL 1', 'JIN'], x: 50, y: 6, w: 58, size: 0.95 }],
    sfx: [{ text: 'DING!', x: 22, y: 82, size: 0.16, rot: -8, style: 'red' }],
    cam: { pos: [0, 1.9, 3.3], look: [0, 1.95, 0], fov: 46 } }),
  pn({ h: 1.05, gap: PP, ...SYS, gutter: '#060a14', bgColor: '#050a16',
    chars: [{ who: 'jinSword', pose: 'reach', expr: 'wide', at: [-0.4, 0, 0], rot: 0.3, aura: '#7fd0ff', poseX: { torso: [-0.3, 0, 0], rArm: [-1.5, 0, 0.1], lLeg: [-0.4, 0, 0.1], rLeg: [0.35, 0, 0.1] } }],
    glows: [{ at: [0.6, 1.1, 0.5], size: 3, color: '#2a70c0', pulse: true, opacity: 0.6 }],
    system: [{ head: 'SYSTEM AWAKENED', lines: ['LEVEL 1', 'JIN'], x: 70, y: 28, w: 44, size: 0.7 }],
    bubbles: [{ text: 'What... is this?!', x: 26, y: 12, w: 40, at: [-0.4, 1.6, 0] }],
    cam: { pos: [0.2, 1.4, 3.0], look: [0, 1.4, 0], fov: 46 } }),

  // PAGE 6 — Level one
  pn({ h: 1.0, gap: NP, ...SYS, gutter: '#060a14', bgColor: '#02060c',
    build: (ctx, T) => { const r = inked(ctx.env, new T.TorusGeometry(0.2, 0.06, 12, 28), '#0a0a10', { emissive: '#18102c', thick: 0.01 }); r.rotation.x = -1.2; r.position.set(0, -0.2, 0); ctx.scene.add(r); glow(ctx, { at: [0, -0.15, 0.1], size: 1.8, color: '#7fd0ff', pulse: true }); },
    particles: [{ count: 50, color: '#9ae0ff', size: 0.03, glow: true, box: [3, 2, 2], at: [0, 0.4, 0], rise: 0.3 }],
    system: [{ head: 'HOST RECOGNIZED.', lines: ['THE PATH TO ASCENSION HAS BEGUN.'], x: 50, y: 14, w: 80, size: 1.0 }],
    cam: { pos: [0, 0.5, 1.5], look: [0, 0.0, 0], fov: 46 } }),
  pn({ h: 1.1, gap: PP, ...SYS, gutter: '#060a14', bgColor: '#04101e', rimAmt: 1.6,
    chars: [{ who: 'jinSword', pose: 'stand', expr: 'smile', at: [0, 0, 0], rot: -0.15, aura: '#7fd0ff', headTilt: 0.05 }],
    glows: [{ at: [0.3, 1.6, 0.9], size: 4, color: '#4a9aff', pulse: true, opacity: 0.6 }],
    particles: [{ count: 30, color: '#9ae0ff', size: 0.03, glow: true, box: [1.2, 1, 1], at: [0, 1.65, 0.3], rise: 0.3 }],
    bubbles: [{ text: 'Level... one?', x: 72, y: 16, w: 34, at: [0, 1.58, 0.1] }],
    captions: [{ text: 'End of Chapter 8', x: 50, y: 91, center: true }],
    cam: { pos: [0.1, 1.66, 0.85], look: [0, 1.62, 0], fov: 40 } }),
];
