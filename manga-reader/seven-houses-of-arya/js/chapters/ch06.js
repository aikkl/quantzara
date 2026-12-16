// Chapter 6 — The City of Ravensford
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
const YOUTH = { hair: 'tied', hairColor: '#0b0b0f', top: '#2a4a9a', skirtColor: '#2a4a9a', cloak: '#2a4a9a', sword: 'iron', seed: 61 };
const INSTR = { top: '#6a6c72', skirtColor: '#6a6c72', hairColor: '#e8e8e8', seed: 62 };
const OLDMAN = { top: '#6a5a44', skirtColor: '#6a5a44', hairColor: '#d8d8d8', seed: 63, height: 0.93 };
const STUDENT = (seed) => ({ top: '#7c7e86', skirtColor: '#7c7e86', seed });
const yardSet = [['ground', { color: '#9a8660', size: 200, grass: 120, grassArea: 14, grassColor: '#8a7a50' }]];

export default [
  // PAGE 1 — The walls
  pn({ h: 1.3, gap: 0, ...LOOK.noon, sky: SKY.noon,
    set: [['ground', { color: '#8a7a5a', size: 400 }], ['road', { path: [[0, 0, 30], [0, 0, -20]], width: 12 }], ['gate', { at: [0, 0, -34], scale: 1.5, color: '#7a7a7e' }],
      ['banner', { at: [0, 21, -32], w: 10, h: 14, seed: 77, color: '#c8ccd4', fg: '#2a2e3a', wind: 0.8 }], ['carriage', { at: [-4, 0, -2], rot: 0.2 }], ['carriage', { at: [5, 0, -12], rot: -0.1 }], ['mountains', { far: '#a8b8c8', near: '#5a6a6a', layers: 3, h: 70 }]],
    chars: [{ who: 'jinSword', pose: 'lookUp', expr: 'wide', at: [0, 0, 6], rot: PI, headTilt: -0.15 },
      ...[[-2.5, 3, 0.4], [2.6, 1.5, 0.5], [-5, -3, 0.6], [4.2, -5, 0.7], [-1.2, -8, 0.8], [1.5, -11, 0.9], [-3.4, -14, 1.0], [3.6, -17, 1.1], [0.2, -20, 1.2], [-6, -9, 1.3]].map(([x, z, s], i) => ({ who: i % 3 ? 'villager' : 'villagerW', pose: 'walk', at: [x, 0, z], rot: PI + (i % 2 ? 0.15 : -0.15), over: { seed: 100 + i } }))],
    particles: [{ count: 140, color: '#c8b48a', size: 0.4, box: [30, 4, 40], at: [0, 1.5, -6], wind: 0.3, rise: 0.05 }],
    captions: [{ text: 'Chapter Six: The City of Ravensford', x: 5, y: 4 }],
    bubbles: [{ text: 'So this is a city...', x: 72, y: 66, w: 40, at: [0, 1.7, 6] }],
    cam: { pos: [0.4, 1.0, 10], look: [0, 6.5, -30], fov: 62, drift: 0.05 } }),
  pn({ h: 1.1, gap: PP, ...LOOK.noon, sky: SKY.noon,
    set: [['ground', { color: '#ffffff', tex: 'cobble', size: 120 }], ['wallRow', { width: 5, count: 6, z0: 5 }], ['stall', { at: [-3, 0, -2], rot: PI / 2, cloth: '#a03a2a' }], ['stall', { at: [3.2, 0, -6], rot: -PI / 2, cloth: '#3a6a8a', lantern: true, seed: 4 }],
      ['stall', { at: [-3, 0, -9], rot: PI / 2, cloth: '#c0902a', seed: 9 }], ['shaft', { at: [-1, 6, -4], w: 3, h: 12, rot: 0.3, color: '#fff0c0', opacity: 0.22 }], ['shaft', { at: [2.5, 6, -9], w: 3, h: 12, rot: -0.3, color: '#fff0c0', opacity: 0.18 }]],
    chars: [{ who: 'villager', pose: 'swing', expr: 'shout', at: [0.2, 0, -3.2], rot: 0.2, over: { seed: 120, top: '#8a3a2a' } },
      ...[[-1.6, -2.2, 1], [1.8, -2, 2], [-1.2, -5, 3], [2.0, -4.6, 4], [0.9, -6.2, 5]].map(([x, z, i]) => ({ who: i % 2 ? 'villager' : 'villagerW', pose: 'fistUp', expr: 'grin', at: [x, 0, z], rot: -x * 0.2, over: { seed: 130 + i } })),
      { who: 'villager', pose: 'walk', at: [-0.6, 0, 2], rot: PI, over: { seed: 140 } }],
    glows: [[-3, 3.2, -2], [3.2, 3.2, -6], [-3, 3.2, -9], [-2.4, 3.5, 3], [2.4, 3.5, -1]].map(p => ({ at: p, size: 0.9, color: '#ff8a40', flicker: true })),
    particles: [{ count: 120, color: '#d8c8a0', size: 0.12, box: [8, 5, 14], at: [0, 2.5, -3], rise: 0.05, wind: 0.2 }],
    captions: [{ text: 'Ravensford.', x: 5, y: 5 }],
    build: (ctx, T) => { for (let i = 0; i < 4; i++) box(ctx, T, [0.3, 0.1, 0.18], [-0.35 + i * 0.28, 0.05 + (i % 2) * 0.1, -2.5], '#a05a40', i * 0.2); },
    cam: { pos: [0, 1.8, 7.5], look: [0, 1.9, -5], fov: 54 } }),

  // PAGE 2 — The notice
  pn({ h: 1.15, gap: NP, ...LOOK.noon, sky: SKY.noon,
    set: [['ground', { color: '#ffffff', tex: 'cobble', size: 120 }], ['wallRow', { width: 7, count: 5, z0: 2 }]],
    chars: [{ who: 'jinSword', pose: 'stand', expr: { brow: 0.4, open: 0.35, mouth: 'smile', lookX: 0.5 }, at: [-1.3, 0, 0.2], rot: 0.55, headTurn: 0.3 }],
    build: (ctx, T) => {
      cyl(ctx, T, [2.2, 2.3, 0.6], [2.6, 0.3, -5.5], '#8a8a86'); cyl(ctx, T, [1.9, 1.9, 0.05], [2.6, 0.55, -5.5], '#4a8ab0'); cyl(ctx, T, [0.3, 0.4, 2.4], [2.6, 1.7, -5.5], '#9a9a94'); cyl(ctx, T, [0.9, 0.5, 0.3], [2.6, 3.0, -5.5], '#8a8a86');
      box(ctx, T, [0.15, 3.4, 0.15], [-0.9, 1.7, -2.1], '#4a3626'); box(ctx, T, [0.15, 3.4, 0.15], [2.1, 1.7, -2.1], '#4a3626'); box(ctx, T, [3.5, 2.6, 0.12], [0.6, 2.3, -2.1], '#6a4c34');
      const p = textPlane(T, 3.1, 2.3, [['RAVENSFORD', 0.15, 0.17], ['MARTIAL TOURNAMENT', 0.15, 0.34], ['AGES 16 TO 20', 0.13, 0.6], ['FIRST PRIZE: 500 GOLD', 0.14, 0.84]], '#e8dcc0', '#2a1a10'); p.position.set(0.6, 2.3, -2.03); ctx.scene.add(p);
    },
    particles: [{ count: 40, color: '#fff4d0', size: 0.1, glow: true, box: [8, 4, 8], at: [0, 2.5, 0], rise: 0.05 }],
    bubbles: [{ text: 'Five hundred gold...', x: 72, y: 80, w: 46, at: [-1.3, 1.62, 0.2] }],
    cam: { pos: [1.0, 1.7, 5.0], look: [0.3, 1.9, -1.5], fov: 46 } }),
  pn({ h: 1.05, gap: PP, ...LOOK.noon, sky: SKY.noon,
    set: [['ground', { color: '#ffffff', tex: 'cobble', size: 120 }], ['wallRow', { width: 5, count: 5, z0: 4 }]],
    chars: [{ who: 'cassian', over: YOUTH, pose: 'armsCrossed', expr: 'grin', at: [-0.8, 0, 0], rot: 0.45, headTilt: -0.15 },
      { who: 'jinSword', pose: 'stand', expr: 'unimpressed', at: [0.8, 0, 0.1], rot: -0.4 }],
    bubbles: [{ text: 'Which boundary?', x: 28, y: 12, w: 38, at: [-0.8, 1.62, 0] }, { text: 'None.', x: 74, y: 22, w: 22, at: [0.8, 1.62, 0.1] }],
    cam: { pos: [0, 1.5, 3.3], look: [0, 1.4, 0], fov: 44 } }),

  // PAGE 3 — Ironwood
  pn({ h: 1.15, gap: NP, ...LOOK.grey, sky: SKY.grey,
    set: [['ground', { color: '#8a8a88', tex: 'cobble', size: 80 }], ['stoneWall', { at: [0, 5, -12], w: 40, h: 10 }]],
    chars: [{ who: 'villager', over: STUDENT(150), pose: 'reach', expr: 'determined', at: [-0.4, 0, 0.3], rot: 0.9, poseX: { rArm: [-1.5, 0.1, 0.2] } },
      ...[[-4, -4], [-2, -4], [0, -4.5], [2, -4], [4, -4], [-3, -6.5], [-1, -6.5], [1, -6.5], [3, -6.5]].map(([x, z], i) => ({ who: 'villager', over: STUDENT(160 + i), pose: i % 2 ? 'guard' : 'slapPalm', expr: 'serious', at: [x, 0, z], rot: 0.05 * i - 0.2 }))],
    build: (ctx, T) => { const a = box(ctx, T, [0.45, 2.2, 0.45], [0.5, 1.1, -0.1], '#8a6a44', 0.1); a.rotation.z = -0.12; a.position.x = 0.6; const b = box(ctx, T, [0.45, 2.2, 0.45], [0.2, 1.1, -0.1], '#8a6a44', -0.1); b.rotation.z = 0.12; b.position.x = 0.05; },
    particles: [{ count: 70, color: '#d8b880', size: 0.08, box: [1.5, 2, 1.5], at: [0.35, 1.2, 0], wind: 0.9, rise: 0.4 }],
    flash: { at: [0.35, 1.2, 0], r: 22, opacity: 0.55 },
    speed: { type: 'radial', at: [0.35, 1.2, 0], clear: 0.3, count: 50, opacity: 0.5, color: '#2a2a2a' },
    sfx: [{ text: 'CRACK!', x: 70, y: 22, size: 0.17, rot: -12 }],
    cam: { pos: [2.6, 1.4, 4.4], look: [0.3, 1.2, -0.5], fov: 46 } }),
  pn({ h: 1.05, gap: PP, ...LOOK.grey, sky: SKY.grey,
    set: [['ground', { color: '#8a8a88', tex: 'cobble', size: 80 }], ['gate', { at: [0, 0, -14], scale: 0.7, color: '#7a7a78' }], ['stoneWall', { at: [0, 5, -18], w: 40, h: 10 }]],
    chars: [{ who: 'elder', over: INSTR, pose: 'point', expr: 'cold', at: [-0.9, 0, 0], rot: 0.6, poseX: { rArm: [-1.5, -0.7, 0.1] } },
      { who: 'jinSword', pose: 'palmsUp', expr: 'grin', at: [0.9, 0, 0.1], rot: -0.35 }],
    bubbles: [{ text: 'Do you offer discounts?', x: 72, y: 12, w: 44, at: [0.9, 1.6, 0.1] }, { text: 'Out.', x: 22, y: 20, w: 20, at: [-0.9, 1.55, 0] }],
    cam: { pos: [0, 1.45, 3.7], look: [0, 1.3, 0], fov: 44 } }),

  // PAGE 4 — The fountain
  pn({ h: 1.15, gap: NP, ...LOOK.alleyDusk, gutter: '#14101a', sky: SKY.dusk,
    set: [['ground', { color: '#ffffff', tex: 'cobble', size: 120 }], ['wallRow', { width: 8, count: 5, z0: 2, lit: true }]],
    chars: [{ who: 'jinSword', pose: 'sit', expr: 'closed', at: [0.2, 0, 1.6], rot: -0.15, poseX: { head: [0.65, 0, 0], torso: [0.3, 0, 0] } }],
    build: (ctx, T) => { cyl(ctx, T, [2.6, 2.7, 0.5], [0, 0.25, -1], '#7a7870', 32); cyl(ctx, T, [2.3, 2.3, 0.05], [0, 0.5, -1], '#3a5a78', 32); cyl(ctx, T, [0.3, 0.4, 2.0], [0, 1.3, -1], '#8a8880'); },
    glows: [{ at: [-4, 3.4, -3], size: 2.2, color: '#ff9a50', flicker: true }, { at: [4, 3.4, -5], size: 2.2, color: '#ff9a50', flicker: true }],
    bubbles: [{ text: 'How am I supposed to learn if nobody teaches beginners?', x: 52, y: 14, w: 66, at: [0.2, 1.1, 1.6] }],
    cam: { pos: [1.0, 1.3, 4.6], look: [0, 1.0, 1.2], fov: 46 } }),
  pn({ h: 1.1, gap: PP, ...LOOK.alleyDusk, gutter: '#14101a', sky: SKY.dusk,
    set: [['ground', { color: '#ffffff', tex: 'cobble', size: 120 }], ['wallRow', { width: 6, count: 5, z0: 3, lit: true }]],
    chars: [{ who: 'jinSword', pose: 'sit', expr: 'closed', at: [-1.2, 0, 0], rot: 0.3, poseX: { head: [0.5, 0, 0], torso: [0.25, 0, 0] } },
      { who: 'elder', over: OLDMAN, pose: 'sit', expr: 'smirk', at: [1.0, 0, 0], rot: -0.4, props: [['cup', 1]], headTilt: -0.1 }],
    build: (ctx, T) => { box(ctx, T, [4.2, 0.1, 0.8], [0, 0.43, -0.05], '#6a4a30'); box(ctx, T, [0.15, 0.4, 0.7], [-1.9, 0.2, -0.05], '#4a3220'); box(ctx, T, [0.15, 0.4, 0.7], [1.9, 0.2, -0.05], '#4a3220'); },
    glows: [{ at: [3, 3, -3], size: 2.2, color: '#ff9a50', flicker: true }],
    bubbles: [{ text: 'By finding someone desperate enough to teach you.', x: 54, y: 14, w: 62, at: [1.0, 1.3, 0] }],
    cam: { pos: [0.2, 1.25, 3.9], look: [0, 0.95, 0], fov: 44 } }),

  // PAGE 5 — The western yard
  pn({ h: 1.15, gap: NP, ...LOOK.dust, sky: SKY.overcast,
    set: [...yardSet, ['fence', { at: [-6, 0, -3], n: 14 }], ['fence', { at: [-6, 0, -9], n: 14 }]],
    chars: [{ who: 'han', over: HAN, pose: 'reach', expr: 'cold', at: [0.3, 0, 0], rot: -0.25, poseX: { rArm: [-1.4, 0.1, 0.1] } },
      ...[[-4, -5], [-2.2, -6], [0, -5.5], [2.4, -6.5], [4.2, -5]].map(([x, z], i) => ({ who: 'villager', pose: 'guard', expr: 'serious', at: [x, 0, z], rot: 0.2 - i * 0.1, over: { seed: 170 + i, top: '#6a5a48' } }))],
    build: (ctx, T) => { for (let i = 0; i < 5; i++) { const s = box(ctx, T, [0.05, 3.0, 0.05], [-4 + i * 2.1, 1.5, -5.4 - (i % 2)], '#8a6a44'); s.rotation.z = 0.12; } },
    particles: [{ count: 80, color: '#b8a070', size: 0.2, box: [12, 3, 10], at: [0, 1, -3], wind: 0.4 }],
    bubbles: [{ text: 'Three copper.', x: 72, y: 20, w: 36, at: [0.3, 1.82, 0] }],
    cam: { pos: [-0.2, 1.1, 4.0], look: [0.1, 1.5, 0], fov: 46 } }),
  pn({ h: 1.1, gap: PP, ...LOOK.dust, sky: SKY.overcast,
    set: [...yardSet, ['fence', { at: [-5, 0, -4], n: 12 }]],
    chars: [{ who: 'han', over: HAN, pose: 'carry', expr: 'angry', at: [0, 0, -0.9], rot: 0.05, poseX: { head: [0.15, 0, 0] } },
      { who: 'jinSword', pose: 'carry', expr: 'unimpressed', at: [0.15, 0, 0.3], rot: -0.1, props: [['wsword', 1]], poseX: { head: [0.1, 0, 0] } }],
    bubbles: [{ text: "Stop gripping the sword like you're trying to strangle it.", x: 50, y: 13, w: 74, at: [0, 1.85, -0.9] }],
    cam: { pos: [0.5, 1.5, 3.0], look: [0.05, 1.35, -0.2], fov: 44 } }),

  // PAGE 6 — You listen
  pn({ h: 1.15, gap: NP, ...LOOK.dust, sky: SKY.overcast,
    set: [...yardSet, ['fence', { at: [-5, 0, -5], n: 12 }]],
    chars: [{ who: 'han', over: HAN, pose: 'swing', expr: 'angry', at: [1.2, 0, 0], rot: -1.3, props: [['wsword', -1]] },
      { who: 'jinSword', pose: 'guard', expr: 'shout', at: [-0.9, 0, 0], rot: 1.1, poseX: { lArm: [-0.8, 0, 0.5] } }],
    build: (ctx, T) => { const s = box(ctx, T, [0.08, 1.0, 0.04], [-0.6, 2.0, 0.4], '#9a7448'); ctx.anim(t => { s.rotation.z = t * 8; s.position.y = 2.0 + Math.sin(t * 2) * 0.1; }); },
    flash: { at: [-0.35, 1.2, 0.2], r: 22, opacity: 0.6 },
    speed: { type: 'radial', at: [-0.35, 1.2, 0.2], clear: 0.28, count: 60, opacity: 0.55, color: '#2a2a2a' },
    sfx: [{ text: 'THWACK!', x: 50, y: 46, size: 0.17, rot: -10 }],
    bubbles: [{ text: 'What was that for?!', x: 24, y: 10, w: 40, at: [-0.9, 1.62, 0] }, { text: 'Your guard was open.', x: 76, y: 14, w: 40, at: [1.2, 1.8, 0] }],
    cam: { pos: [0, 1.4, 4.4], look: [0.1, 1.4, 0], fov: 46 } }),
  pn({ h: 1.1, gap: PP, ...LOOK.sunset, sky: SKY.sunset,
    set: [['ground', { color: '#6a5028', size: 200, grass: 200, grassArea: 12, grassColor: '#8a7038' }], ['fence', { at: [-5, 0, -5], n: 12 }], ['mountains', { far: '#b06a6a', near: '#2a2238', layers: 4, h: 60 }]],
    chars: [{ who: 'jinSword', pose: 'kneel', expr: 'closed', at: [-0.5, 0, 0.7], rot: 0.3, poseX: { head: [0.55, 0, 0] } },
      { who: 'han', over: HAN, pose: 'armsCrossed', expr: 'smirk', at: [0.6, 0, -0.6], rot: -0.25 }],
    particles: [{ count: 40, color: '#ffd090', size: 0.1, glow: true, box: [6, 3, 6], at: [0, 1, 0], rise: 0.1 }, { count: 20, color: '#e8e0d0', size: 0.04, box: [0.5, 0.3, 0.5], at: [-0.5, 0.6, 0.8], rise: -0.6 }],
    bubbles: [{ text: "You're terrible. But you listen. Come back tomorrow.", x: 54, y: 12, w: 70, at: [0.6, 1.9, -0.6] }],
    cam: { pos: [1.2, 0.7, 3.8], look: [0, 1.3, -0.1], fov: 46 } }),

  // PAGE 7 — The hairpin
  pn({ h: 1.15, gap: NP, ...LOOK.darkChamber, gutter: '#0b0908', bgColor: '#1a1210',
    set: [['room', { w: 6, d: 5, h: 3.2, wall: '#3a2c22', lamp: [1.4, 1.0, -0.8] }]],
    chars: [{ who: 'jinSword', pose: 'sit', expr: { brow: 0.3, open: 0.1, mouth: 'frown', lookY: -0.8 }, at: [-0.3, 0, 0], rot: 0.3, headTilt: 0.35, poseX: { lArm: [-0.9, 0.3, 0.1], lElbow: -1.6 } }],
    build: (ctx, T) => { box(ctx, T, [2.6, 0.18, 1.5], [-0.3, 0.38, -0.2], '#5a4838'); box(ctx, T, [2.6, 0.12, 1.5], [-0.3, 0.5, -0.2], '#7a6a58'); box(ctx, T, [0.5, 0.6, 0.5], [1.4, 0.3, -0.8], '#4a3626'); cyl(ctx, T, [0.04, 0.04, 0.2], [1.4, 0.7, -0.8], '#e8dcc0', 10); },
    glows: [{ at: [1.4, 0.88, -0.8], size: 2.4, color: '#ffb050', flicker: true }],
    bubbles: [{ text: "You're really not going to do anything, are you?", x: 50, y: 12, w: 66, at: [-0.3, 1.2, 0] }],
    cam: { pos: [0.9, 1.25, 2.6], look: [0, 0.95, -0.1], fov: 46 } }),
  pn({ h: 1.0, gap: PP, ...LOOK.darkChamber, gutter: '#0b0908', bgColor: '#1a1210',
    chars: [{ who: 'jinSword', pose: 'lie', expr: 'smile', at: [0, 0, 1.7], rot: 0, poseX: { rArm: [-2.6, 0, 0.1] } }],
    build: (ctx, T) => {
      box(ctx, T, [3, 0.1, 3], [0, -0.02, 0.5], '#6a5848');
      const pin = new T.Group(); const shaft = inked(ctx.env, new T.CylinderGeometry(0.008, 0.008, 0.2, 8), '#d8dce4', { thick: 0.004 }); const ball = inked(ctx.env, new T.SphereGeometry(0.03, 10, 8), '#e8ecf4', { thick: 0.004 }); ball.position.y = 0.1; pin.add(shaft, ball); pin.position.set(0.04, 0.6, 0.0); pin.rotation.z = 0.5; ctx.scene.add(pin);
    },
    glows: [{ at: [0.04, 0.62, 0.05], size: 0.3, color: '#e8f0ff', pulse: true }, { at: [0.8, 0.9, -0.4], size: 2.4, color: '#ffb050', flicker: true }],
    bubbles: [{ text: 'I started training today.', x: 54, y: 14, w: 50, at: [-0.02, 0.28, -0.05] }],
    cam: { pos: [0.55, 1.0, 0.85], look: [0, 0.38, 0], fov: 40 } }),

  // PAGE 8 — Cassian
  pn({ h: 1.2, gap: NP, ...LOOK.night, gutter: '#0b0c12', sky: SKY.night,
    set: [['ground', { color: '#3a3a44', tex: 'plank', size: 30 }], ['city', { at: [0, -4, -120], scale: 1.0 }], ['banner', { at: [-3.6, 2.6, -2.6], w: 1.3, h: 3.6, seed: 5, color: '#2a3a5a', fg: '#d8dce8' }], ['banner', { at: [3.6, 2.6, -2.6], w: 1.3, h: 3.6, seed: 5, color: '#2a3a5a', fg: '#d8dce8' }]],
    chars: [{ who: 'cassian', pose: 'sit', expr: 'smirk', at: [0, 0, 0], rot: 0.2, props: [['map', 1]], poseX: { rArm: [-0.5, 0, 0.1], lArm: [-0.9, 0, 0.1], lElbow: -1.2 }, headTilt: 0.15 },
      { who: 'attendant', pose: 'bow', expr: 'closed', at: [-1.0, 0, -1.8], rot: 0.1 }],
    build: (ctx, T) => { box(ctx, T, [1.0, 0.1, 0.9], [0, 0.4, 0.05], '#5a2e22'); box(ctx, T, [1.0, 1.2, 0.1], [0, 1.0, -0.4], '#5a2e22'); box(ctx, T, [0.12, 0.4, 0.12], [-0.4, 0.2, 0.3], '#3a1e16'); box(ctx, T, [0.12, 0.4, 0.12], [0.4, 0.2, 0.3], '#3a1e16');
      for (const s of [-1, 1]) { const c = box(ctx, T, [0.2, 5, 1.4], [s * 4.4, 2.5, -2.2], '#7a2a3a'); c.rotation.z = s * 0.05; } box(ctx, T, [10, 0.1, 0.1], [0, 1.0, 4.0], '#4a3a3a'); },
    glows: [{ at: [3.2, 1.6, 1.4], size: 2.6, color: '#ffb060', flicker: true }],
    bubbles: [{ text: 'Only forty-six contestants?', x: 72, y: 13, w: 44, at: [0, 1.25, 0] }],
    cam: { pos: [1.4, 1.5, 4.2], look: [0, 1.0, -0.2], fov: 46 } }),
  pn({ h: 1.0, gap: PP, ...LOOK.night, gutter: '#0b0c12', sky: SKY.night, rim: '#ffb060',
    set: [['city', { at: [0, -3, -60], scale: 0.7 }]],
    chars: [{ who: 'cassian', pose: 'throw', expr: { brow: 0.35, open: 0.25, mouth: 'smirk' }, at: [0, 0, 0], rot: 0.15, headTilt: 0.1 }],
    build: (ctx, T) => { const p = new T.Mesh(new T.PlaneGeometry(0.4, 0.3), new T.MeshBasicMaterial({ color: '#d8c8a0', side: T.DoubleSide })); p.position.set(0.5, 1.35, 0.5); p.rotation.set(-0.5, 0.4, 0.5); ctx.scene.add(p); ctx.anim(t => { p.rotation.z = 0.5 + t * 1.5; }); },
    glows: [{ at: [-0.055, 1.69, 0.13], size: 0.07, color: '#ffc070' }, { at: [0.055, 1.69, 0.13], size: 0.07, color: '#ffc070' }],
    bubbles: [{ text: 'Hopefully someone interesting appears.', x: 50, y: 14, w: 60, at: [0, 1.58, 0.1] }],
    captions: [{ text: 'End of Chapter Six', x: 50, y: 90, center: true }],
    cam: { pos: [0.1, 1.66, 0.85], look: [0, 1.6, 0], fov: 40 } }),
];
