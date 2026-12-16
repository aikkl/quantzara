// Chapter 9 — Level Up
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
const FATHER = { hair: 'short', hairColor: '#1a1a1a', top: '#1e2a4a', skirtColor: '#1e2a4a', cloak: '#1e2a4a', belt: '#c0c8d8', seed: 120, look: { style: 'sharp', beard: '#1a1a1a', irisColor: '#2a2a3a' } };
const SYS = LOOK.system;
const yard = (c = '#8a7a50') => [['ground', { color: '#9a8660', size: 200, grass: 140, grassArea: 14, grassColor: c }], ['fence', { at: [-6, 0, -6], n: 14 }]];

export default [
  // PAGE 1 — It counts
  pn({ h: 1.15, gap: 0, ...LOOK.sunrise, sky: SKY.sunrise,
    set: [...yard('#8a7a40'), ['mountains', { far: '#d8a070', near: '#5a4038', layers: 3, h: 60 }]],
    chars: [{ who: 'jinSword', pose: 'swing', expr: 'wide', at: [-0.3, 0, 0], rot: 0.6, props: [['wsword', -1]], aura: '#7fd0ff' }],
    particles: [{ count: 50, color: '#ffd090', size: 0.1, glow: true, box: [8, 3, 6], at: [0, 1.5, 0], rise: 0.1 }],
    system: [{ lines: ['1/100'], x: 80, y: 30, w: 20, size: 1.0 }],
    captions: [{ text: 'Chapter 9: Level Up', x: 5, y: 4 }],
    bubbles: [{ text: 'It actually counts!', x: 28, y: 14, w: 40, at: [-0.3, 1.62, 0] }],
    cam: { pos: [0.4, 1.3, 4.2], look: [0.3, 1.4, 0], fov: 46 } }),
  pn({ h: 1.1, gap: PP, ...LOOK.sunrise, sky: SKY.sunrise,
    set: [...yard('#8a7a40'), ['mountains', { far: '#d8a070', near: '#5a4038', layers: 3, h: 60 }]],
    chars: [{ who: 'jinSword', pose: 'swing', expr: 'angry', at: [-0.2, 0, 0], rot: 0.5, props: [['wsword', -1]], aura: '#7fd0ff', poseX: { torso: [0.45, -0.5, 0] } }],
    particles: [{ count: 60, color: '#e8f4ff', size: 0.05, glow: true, box: [2, 1.5, 1.5], at: [0, 1.5, 0], wind: 0.8, rise: -0.4 }],
    speed: { type: 'streak', from: 0, to: 70, top: 20, bottom: 95, count: 30, angle: 18, color: '#f4e2c0', opacity: 0.5 },
    system: [{ lines: ['QUEST COMPLETE! +20 XP'], x: 70, y: 8, w: 52, size: 0.85 }],
    sfx: [{ text: 'WHOOSH!', x: 22, y: 82, size: 0.16, rot: -8 }],
    cam: { pos: [0.8, 1.2, 3.8], look: [0.2, 1.3, 0], fov: 46, roll: 0.06 } }),

  // PAGE 2 — Daily quest
  pn({ h: 1.0, gap: NP, ...SYS, gutter: '#060a14', bgColor: '#030a16',
    particles: [{ count: 80, color: '#9ae0ff', size: 0.04, glow: true, box: [6, 4, 3], at: [0, 0, 0], rise: 0.3 }],
    glows: [{ at: [0, 0, -2], size: 9, color: '#2a70c0', pulse: true, opacity: 0.5 }],
    system: [{ head: 'DAILY QUEST', lines: ['100 SWORD STRIKES', '50 PUSH-UPS', 'RUN 5 KM'], x: 50, y: 12, w: 78, size: 1.3 }],
    cam: { pos: [0, 0, 4], look: [0, 0, 0], fov: 46 } }),
  pn({ h: 1.1, gap: PP, ...LOOK.dust, sky: SKY.morning,
    set: [['ground', { color: '#9a8660', size: 200 }], ['rocks', { at: [3, 0, -4], area: 4, count: 4, size: 0.6 }]],
    chars: [{ who: 'jinSword', pose: 'lie', expr: 'grin', at: [0, 0, 1.7], rot: 0, poseX: { lArm: [0, 0, 1.4], rArm: [0, 0, 1.4] } }],
    particles: [{ count: 70, color: '#c8b080', size: 0.1, box: [3, 0.5, 3], at: [0, 0.3, 0.4], rise: 0.2, wind: 0.2 }],
    bubbles: [{ text: 'Even this mysterious ring wants me to suffer.', x: 50, y: 12, w: 70, at: [0, 0.3, 0] }],
    cam: { pos: [1.8, 1.5, 2.7], look: [0, 0.2, 0.4], fov: 52 } }),

  // PAGE 3 — The weakest
  pn({ h: 1.1, gap: NP, ...LOOK.morning, sky: SKY.morning,
    set: [...yard()],
    chars: [{ who: 'han', over: HAN, pose: 'reach', expr: 'wide', at: [-0.6, 0, 0], rot: 1.2, poseX: { rArm: [-1.3, 0.2, 0.1], head: [0.25, 0, 0] } },
      { who: 'jinSword', pose: 'reach', expr: { brow: 0.5, open: 0.2, mouth: 'frown', lookX: -0.5 }, at: [0.6, 0, 0], rot: -1.2, poseX: { rArm: [-1.3, -0.2, 0.1] } }],
    bubbles: [{ text: "You've awakened Qi!", x: 28, y: 12, w: 44, kind: 'shout', at: [-0.6, 1.82, 0] }],
    cam: { pos: [0, 1.5, 3.4], look: [0, 1.4, 0], fov: 44 } }),
  pn({ h: 1.15, gap: PP, ...LOOK.morning, sky: SKY.morning,
    set: [...yard()],
    chars: [{ who: 'han', over: HAN, pose: 'fistUp', expr: 'angry', at: [-0.8, 0, 0], rot: 0.9, poseX: { rArm: [-2.2, 0, 0.3], rElbow: -0.5, torso: [0.25, 0, 0] } },
      { who: 'jinSword', pose: 'slump', expr: 'closed', at: [0.8, 0, 0], rot: -0.9, poseX: { lArm: [-2.7, 0, 0.3], lElbow: -1.9, rArm: [-2.7, 0, 0.3], rElbow: -1.9 } }],
    build: (ctx, T) => { const b = inked(ctx.env, new T.SphereGeometry(0.07, 10, 8), '#e8a888', { thick: 0.006 }); b.position.set(0.7, 1.58, 0); ctx.scene.add(b); },
    flash: { at: [0.8, 1.55, 0], r: 20, opacity: 0.6 },
    sfx: [{ text: 'BONK!', x: 50, y: 84, size: 0.19, rot: -10 }],
    bubbles: [{ text: "You're the weakest first-boundary practitioner I've ever met.", x: 40, y: 12, w: 70, at: [-0.8, 1.85, 0] }],
    cam: { pos: [0, 1.4, 3.6], look: [0, 1.35, 0], fov: 46 } }),

  // PAGE 4 — Level two
  pn({ h: 1.1, gap: NP, ...LOOK.sunrise, sky: SKY.sunrise,
    set: [['ground', { color: '#8a7a50', size: 300, grass: 100, grassArea: 14 }], ['gate', { at: [0, 0, -26], scale: 1.4, color: '#8a7a78' }], ['mountains', { far: '#d8a070', near: '#5a4038', layers: 3, h: 60 }]],
    chars: [{ who: 'jinSword', pose: 'stand', expr: 'closed', at: [-0.85, 0, 0], rot: PI / 2, poseX: { lArm: [-1.27, 0, 0.1], rArm: [-1.27, 0, 0.1], lElbow: -0.05, rElbow: -0.05, head: [-0.9, 0, 0] } },
      { who: 'jinSword', pose: 'run', expr: 'determined', at: [5, 0, -16], rot: -PI / 2, scale: 1.1, silhouette: '#a8c0e8' }],
    build: (ctx) => tilt(ctx, 0, 1.27, PI / 2),
    particles: [{ count: 30, color: '#e8f4ff', size: 0.05, glow: true, box: [0.6, 0.8, 0.6], at: [0.8, 0.3, 0], rise: -0.8 }, { count: 60, color: '#ffd090', size: 0.1, glow: true, box: [20, 5, 20], at: [0, 2, -6], rise: 0.05 }],
    cam: { pos: [0.1, 0.7, 4.2], look: [0, 0.6, 0], fov: 46 } }),
  pn({ h: 1.15, gap: PP, ...SYS, gutter: '#060a14', bgColor: '#050a16',
    chars: [{ who: 'jinSword', pose: 'lookUp', expr: 'surprised', at: [0, 0, 0], rot: 0.1, aura: '#7fd0ff' }],
    glows: [{ at: [0, 3.2, 0.3], size: 5, color: '#3a90ff', pulse: true, opacity: 0.6 }],
    particles: [{ count: 80, color: '#9ae0ff', size: 0.05, glow: true, box: [3, 4, 2], at: [0, 2, 0.3], rise: 0.6 }],
    system: [{ head: 'LEVEL UP!', lines: ['LEVEL 2'], x: 50, y: 5, w: 64, size: 1.25 }],
    bubbles: [{ text: 'Attribute points?', x: 74, y: 56, w: 38, at: [0, 1.55, 0] }],
    cam: { pos: [0, 1.0, 3.6], look: [0, 1.8, 0], fov: 50 } }),

  // PAGE 5 — Faster
  pn({ h: 1.15, gap: NP, ...LOOK.morning, sky: SKY.morning,
    set: [...yard()],
    chars: [{ who: 'jinSword', pose: 'swing', expr: 'surprised', at: [-0.2, 0, 0], rot: -0.7, props: [['wsword', -1]], aura: '#7fd0ff' }],
    build: (ctx, T) => { const a = new T.Mesh(new T.TorusGeometry(1.5, 0.05, 6, 40, 2.0), new T.MeshBasicMaterial({ color: '#f4e2c0', transparent: true, opacity: 0.75, blending: T.AdditiveBlending, depthWrite: false })); a.position.set(0.5, 0.8, 0.5); a.rotation.set(0.2, -0.6, 1.0); ctx.scene.add(a); ctx.anim(t => { a.material.opacity = 0.5 + Math.sin(t * 6) * 0.2; }); },
    particles: [{ count: 90, color: '#c8a870', size: 0.18, box: [4, 0.8, 2], at: [1.2, 0.3, 0.6], wind: 1.2, rise: 0.3 }],
    speed: { type: 'streak', from: 0, to: 80, top: 15, bottom: 90, count: 40, angle: -22, color: '#f4e2c0', opacity: 0.5 },
    sfx: [{ text: 'WHOOSH!', x: 72, y: 84, size: 0.17, rot: 8 }],
    bubbles: [{ text: 'This... is incredible.', x: 26, y: 12, w: 44, at: [-0.2, 1.62, 0] }],
    cam: { pos: [0.5, 1.3, 4.0], look: [0.3, 1.3, 0], fov: 46, roll: -0.06 } }),
  pn({ h: 1.1, gap: PP, ...LOOK.palace, bgColor: '#14100e',
    set: [['room', { w: 8, d: 7, h: 4, wall: '#2a2830', lamp: [-2.6, 3, -2.5] }], ['banner', { at: [-2.4, 2.3, -3.4], w: 1.3, h: 3.2, seed: 5, color: '#1a2a4a', fg: '#d8dce8' }], ['banner', { at: [2.6, 2.3, -3.4], w: 1.3, h: 3.2, seed: 5, color: '#1a2a4a', fg: '#d8dce8' }]],
    chars: [{ who: 'cassian', pose: 'stand', expr: 'serious', at: [-1.2, 0, 0.3], rot: 1.2, headTilt: 0.2 },
      { who: 'aldric', over: FATHER, pose: 'sit', expr: 'serious', at: [1.1, 0, -0.9], rot: -0.4 }],
    build: (ctx, T) => { box(ctx, T, [0.7, 0.1, 0.7], [1.1, 0.42, -0.9], '#3a2a20'); box(ctx, T, [2.0, 0.1, 0.9], [1.0, 0.8, -0.2], '#4a3226', -0.1); box(ctx, T, [1.9, 0.8, 0.8], [1.0, 0.4, -0.2], '#3a281e', -0.1); },
    glows: [{ at: [-2.6, 3, -2.5], size: 3, color: '#ffb050', flicker: true }],
    bubbles: [{ text: 'Lucien Valtheris will be participating.', x: 70, y: 12, w: 48, at: [1.1, 1.5, -0.9] }],
    cam: { pos: [0.2, 1.4, 4.0], look: [0.1, 1.15, -0.3], fov: 46 } }),

  // PAGE 6 — Main quest
  pn({ h: 1.0, gap: NP, ...LOOK.palace, bgColor: '#14100e',
    chars: [{ who: 'cassian', pose: 'stand', expr: 'angry', at: [0, 0, 0], rot: -0.2, poseX: { rArm: [-1.1, 0.3, 0.2], rElbow: -2.3 } }],
    glows: [{ at: [-1, 2, -1], size: 4, color: '#c08040', flicker: true, opacity: 0.5 }],
    bubbles: [{ text: "Then I'll become stronger.", x: 72, y: 14, w: 42, at: [0, 1.58, 0.1] }],
    cam: { pos: [0.2, 1.62, 0.95], look: [-0.05, 1.55, 0], fov: 40 } }),
  pn({ h: 1.2, gap: PP, ...LOOK.nightBlue, gutter: '#0b0c12', sky: SKY.night,
    set: [['ground', { color: '#4a4a40', size: 200, grass: 100, grassArea: 12, grassColor: '#3a4a3a' }], ['fence', { at: [-5, 0, -6], n: 12 }], ['mountains', { far: '#2a3048', near: '#0e1018', layers: 3, h: 50 }]],
    chars: [{ who: 'jinSword', pose: 'stand', expr: 'smirk', at: [-0.4, 0, 0], rot: 0.3, props: [['wsword', -1]], aura: '#7fd0ff' }],
    system: [{ head: 'MAIN QUEST', lines: ['REACH THE SECOND BOUNDARY'], x: 66, y: 8, w: 56, size: 0.85 }],
    particles: [{ count: 40, color: '#bfe0ff', size: 0.1, glow: true, box: [10, 4, 6], at: [0, 2, -2], rise: 0.05 }],
    bubbles: [{ text: "Now that's interesting.", x: 28, y: 60, w: 40, at: [-0.4, 1.6, 0] }],
    captions: [{ text: 'End of Chapter 9', x: 50, y: 92, center: true }],
    cam: { pos: [0.7, 1.2, 4.2], look: [0, 1.4, 0], fov: 46 } }),
];
