// Chapter Fifteen — The Prisoner
import { SKY, LOOK } from './common.js';

// Bubbles may give `to:[x,y,z]` (world point of the speaker's head); the tail is projected from the camera.
function aim(panels) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const nrm = (a) => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
  const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (const P of panels) {
    const c = P.cam, f = nrm(sub(c.look, c.pos)), r = nrm(crs(f, [0, 1, 0])), u = crs(r, f);
    const t = Math.tan((c.fov || 45) * Math.PI / 360), asp = 1 / P.h;
    for (const b of P.bubbles || []) if (b.to) {
      const d = sub(b.to, c.pos), z = dot(d, f);
      if (z > 0.1) b.tail = [Math.max(3, Math.min(97, 50 + 50 * dot(d, r) / z / (t * asp))), Math.max(3, Math.min(97, 50 - 50 * dot(d, u) / z / t))];
      delete b.to;
    }
  }
  return panels;
}

const J = 'jinSword';
const CAGE_DAY = [['ground', { color: '#4a4430', grass: 300, grassArea: 20, grassColor: '#5a5a34' }], ['cage', { at: [0, 0, 0] }], ['tent', { at: [-6, 0, -7], r: 2.6, h: 3, color: '#4a4034' }], ['pines', { at: [0, 0, -30], area: 80, depth: 20, count: 50, h: 12, color: '#1a2a20' }]];
const CAGE_NIGHT = [['ground', { color: '#1e2018', grass: 200, grassArea: 12 }], ['cage', { at: [0, 0, 0] }], ['tent', { at: [-6, 0, -7], r: 2.6, h: 3, color: '#2e2a26' }], ['pines', { at: [0, 0, -30], area: 80, depth: 20, count: 50, h: 12, color: '#0c1218' }]];

export default aim([
  // PAGE 1 — Finn
  { h: 1.2, gap: 0, ...LOOK.morning, sky: SKY.morning,
    set: CAGE_DAY,
    chars: [{ who: 'finn', pose: 'sitKnees', expr: 'sad', at: [0, 0, 0], rot: 0 }, { who: J, pose: 'stand', expr: 'serious', at: [2.6, 0, 1.6], rot: -0.9 }],
    captions: [{ text: 'Chapter Fifteen: The Prisoner', x: 5, y: 5 }],
    cam: { pos: [2.2, 2.8, 8.5], look: [0.8, 1.0, 0], fov: 46 } },
  { h: 1.1, gap: 0.03, ...LOOK.morning, sky: SKY.morning,
    set: [['ground', { color: '#4a4430' }], ['cage', { at: [0, 0, -0.3] }]],
    chars: [{ who: 'finn', pose: 'sit', expr: { brow: 0.6, open: 0.3, mouth: 'frown', lookX: 0.2 }, at: [0, 0, -0.3], rot: 0 }],
    bubbles: [{ text: 'Are you going to kill me?', x: 36, y: 12, w: 46, to: [0, 1.15, -0.3] }],
    cam: { pos: [0.4, 1.3, 2.1], look: [0, 1.1, 0], fov: 40 } },

  // PAGE 2 — the sale
  { h: 1.1, gap: 0.12, ...LOOK.dust, sky: SKY.overcast,
    set: [['ground', { color: '#4a4430', grass: 200, grassArea: 14 }], ['carriage', { at: [-5, 0, -4], rot: 0.5 }], ['crates', { at: [4, 0, -3] }]],
    chars: [{ who: 'rook', pose: 'palmsUp', expr: 'smirk', at: [-1.0, 0, 0], rot: 0.4 }, { who: 'attendant', over: { seed: 33 }, pose: 'stand', expr: 'cold', at: [1.2, 0, 0.2], rot: -0.6 }],
    bubbles: [{ text: 'Five silver. Take it or leave it.', x: 30, y: 12, w: 52, to: [-1.0, 1.9, 0] }],
    cam: { pos: [0, 1.5, 5.0], look: [0, 1.4, 0], fov: 44 } },
  { h: 1.0, gap: 0.03, ...LOOK.dust, gradeAmt: 0.5, bgColor: '#2a2420',
    chars: [{ who: 'rook', pose: 'palmsUp', expr: 'cold', at: [0, 0, 0], rot: -0.2 }],
    sfx: [{ text: 'CLINK', x: 62, y: 70, size: 0.12, rot: -10 }],
    glows: [{ at: [0.45, 1.05, 0.5], size: 0.4, color: '#e8e8f0', pulse: true }],
    cam: { pos: [0.6, 1.3, 1.6], look: [0.2, 1.1, 0.3], fov: 44 } },

  // PAGE 3 — Jin steps in
  { h: 1.1, gap: 0.12, ...LOOK.dust, sky: SKY.overcast,
    set: [['ground', { color: '#4a4430' }], ['tent', { at: [-6, 0, -7], r: 2.6, h: 3, color: '#4a4034' }]],
    chars: [{ who: 'rook', pose: 'stand', expr: 'cold', at: [0.8, 0, 0.4], rot: -0.6 }, { who: J, pose: 'stand', expr: 'determined', at: [-1.2, 0, 0], rot: 0.6 }],
    bubbles: [{ text: 'Why do you care?', x: 68, y: 12, w: 36, to: [0.8, 1.9, 0.4] }],
    cam: { pos: [0, 1.5, 5.0], look: [0, 1.4, 0], fov: 44 } },
  { h: 1.1, gap: 0.03, ...LOOK.dust, hatch: 0.6, bgColor: '#2a2420',
    chars: [{ who: J, pose: 'stand', expr: 'determined', at: [0, 0, 0], rot: -0.25 }],
    particles: [{ count: 30, color: '#6a5a48', size: 0.08, box: [3, 2, 2], at: [0, 1.6, 0], wind: 0.4 }],
    bubbles: [{ text: 'Because someone should get to go home.', x: 36, y: 14, w: 52, to: [0, 1.62, 0] }],
    cam: { pos: [0.3, 1.6, 1.5], look: [0, 1.58, 0], fov: 38 } },

  // PAGE 4 — mercy and killing
  { h: 1.15, gap: 0.12, ...LOOK.sunset, sky: SKY.sunset,
    set: [['ground', { color: '#4a4028', grass: 400, grassArea: 30, grassColor: '#7a6a34' }]],
    chars: [{ who: 'rook', pose: 'handOnHilt', expr: 'cold', at: [0, 0, 0], rot: 0.2 }],
    bubbles: [{ text: "Mercy doesn't erase what someone has done.", x: 40, y: 12, w: 62, kind: 'dark', to: [0, 1.85, 0] }],
    cam: { pos: [0.3, 0.6, 3.4], look: [0, 1.75, 0], fov: 46, roll: 0.05 } },
  { h: 1.1, gap: 0.03, ...LOOK.sunset, rim: '#ffb060', hatch: 0.7, bgColor: '#2a1a1a',
    chars: [{ who: J, pose: 'stand', expr: { brow: 0.45, open: 0.15, mouth: 'frown', lookX: -0.2 }, at: [0, 0, 0], rot: 0.3 }],
    speed: { type: 'radial', focus: [48, 40], clear: 0.35, count: 50, opacity: 0.45, color: '#f4e2c0' },
    bubbles: [{ text: 'Neither does killing them.', x: 62, y: 14, w: 42, to: [0, 1.62, 0] }],
    cam: { pos: [-0.3, 1.62, 1.1], look: [0, 1.6, 0], fov: 36 } },

  // PAGE 5 — the night he opens the cage
  { h: 1.1, gap: 0.12, ...LOOK.nightForest, sky: SKY.night,
    set: CAGE_NIGHT,
    chars: [{ who: J, pose: 'reach', expr: 'serious', at: [0.2, 0, 1.4], rot: Math.PI + 0.2 }, { who: 'finn', pose: 'sitKnees', expr: 'wide', at: [0, 0, -0.1], rot: 0.2 }],
    glows: [{ at: [-2.6, 2.0, 2.4], size: 2.6, color: '#ff8a30', flicker: true }],
    sfx: [{ text: 'CLINK', x: 66, y: 20, size: 0.1, rot: 8 }],
    cam: { pos: [2.4, 1.7, 5.0], look: [0, 1.0, 0.3], fov: 42 } },
  { h: 1.1, gap: 0.03, ...LOOK.nightForest, hatch: 0.6, bgColor: '#08090c',
    chars: [{ who: J, pose: 'stand', expr: 'serious', at: [-0.7, 0, 0.3], rot: 0.9 }, { who: 'finn', pose: 'stand', expr: 'surprised', at: [0.8, 0, 0], rot: -0.9 }],
    glows: [{ at: [0, 2.2, 1.6], size: 3, color: '#7a90c0', pulse: true }],
    bubbles: [{ text: 'Go. Before sunrise.', x: 28, y: 14, w: 36, to: [-0.7, 1.62, 0.3] }],
    cam: { pos: [0.1, 1.4, 3.6], look: [0, 1.4, 0.1], fov: 42 } },

  // PAGE 6 — running, Level 4
  { h: 1.15, gap: 0.12, ...LOOK.night, sky: SKY.night,
    set: [['ground', { color: '#1a2218', grass: 800, grassArea: 70, grassColor: '#223020' }], ['mountains', { far: '#2a3048', near: '#0e1018', layers: 4, h: 80, dist: 300 }]],
    chars: [{ who: 'finn', pose: 'run', expr: 'determined', at: [0.5, 0, -6], rot: Math.PI }],
    speed: { type: 'streak', from: 0, to: 40, top: 60, bottom: 98, count: 24, color: '#b8d0ff', opacity: 0.3 },
    particles: [{ count: 50, color: '#bfe0ff', size: 0.12, glow: true, box: [30, 6, 30], at: [0, 2, -10], rise: 0.05 }],
    cam: { pos: [-1.5, 1.3, 12], look: [0.5, 2.2, -14], fov: 48 } },
  { h: 1.2, gap: 0.03, ...LOOK.system, bgColor: '#06101e',
    chars: [{ who: J, pose: 'stand', expr: 'neutral', at: [0, 0, 0], rot: Math.PI - 0.4, aura: '#7fd0ff' }],
    particles: [{ count: 60, color: '#9ad8ff', size: 0.06, glow: true, box: [3, 3, 3], at: [0, 1.4, 0], rise: 0.3 }],
    system: [{ head: 'SYSTEM', lines: ['Level 4'], x: 50, y: 12, w: 52 }],
    captions: [{ text: 'End of Chapter Fifteen', x: 50, y: 92, center: true }],
    cam: { pos: [0.6, 1.4, 3.6], look: [0, 1.3, 0], fov: 44 } },
]);
