// Chapter 11 — The Hunt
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
const GUILD = (lamp) => [['room', { w: 12, d: 9, h: 5, shelves: true, lamp }]];
const FOREST = [['ground', { color: '#1c241a', grass: 400, grassArea: 30, grassColor: '#28382a' }], ['pines', { at: [0, 0, -16], area: 70, depth: 44, count: 160, h: 13, color: '#14201a', clear: 4, clearZ: 0 }]];
const wolfEyes = '#ffc040';

export default aim([
  // PAGE 1 — the guild
  { h: 1.2, gap: 0, ...LOOK.warmShop, bgColor: '#2a1c14',
    set: GUILD([3, 3.8, -2]),
    chars: [{ who: 'han', pose: 'stand', expr: 'serious', at: [0.6, 0, -2.4], rot: -0.1 },
      { who: J, pose: 'stand', expr: 'neutral', at: [-1.2, 0, 0.6], rot: 0.3 }],
    particles: [{ count: 40, color: '#f4d8a0', size: 0.05, glow: true, box: [8, 3, 6], at: [0, 2, -1], rise: 0.04 }],
    captions: [{ text: 'Chapter Eleven: The Hunt', x: 5, y: 5 }],
    cam: { pos: [1.5, 1.9, 6.2], look: [0, 1.3, -1], fov: 46 } },
  { h: 1.1, gap: 0.03, ...LOOK.warmShop, bgColor: '#2a1c14',
    set: GUILD([-3, 3.8, -2]),
    chars: [{ who: 'han', pose: 'point', expr: 'serious', at: [0, 0, 0], rot: 0.15 }],
    bubbles: [{ text: 'Wolves in the Pinewood. Clear them.', x: 40, y: 14, w: 52, to: [0, 1.5, 0] }],
    cam: { pos: [0.5, 1.4, 2.6], look: [0, 1.35, 0], fov: 44 } },

  // PAGE 2 — Lin looks him over
  { h: 1.05, gap: 0.12, ...LOOK.warmShop, bgColor: '#24180f',
    set: GUILD([2, 3.8, -3]),
    chars: [{ who: J, pose: 'stand', expr: 'neutral', at: [-0.9, 0, 1.2], rot: Math.PI - 0.6 },
      { who: 'lin', pose: 'armsCrossed', expr: 'unimpressed', at: [1.2, 0, -0.6], rot: -0.5 }],
    cam: { pos: [-0.2, 1.3, 5.0], look: [0.2, 1.35, 0], fov: 44 } },
  { h: 1.1, gap: 0.03, ...LOOK.warmShop, bgColor: '#24180f',
    set: GUILD([-2, 3.8, -3]),
    chars: [{ who: 'lin', pose: 'armsCrossed', expr: 'cold', at: [0, 0, 0], rot: -0.15, headTilt: 0.1 }],
    bubbles: [{ text: "You're going to die.", x: 66, y: 14, w: 42, to: [0.05, 1.5, 0] }],
    cam: { pos: [0.3, 1.5, 1.7], look: [0, 1.45, 0], fov: 40 } },

  // PAGE 3 — into the forest
  { h: 1.15, gap: 0.12, ...LOOK.forestDim, sky: SKY.dusk,
    set: FOREST,
    chars: [{ who: J, pose: 'walk', expr: 'determined', at: [0, 0, -2], rot: Math.PI }],
    particles: [{ count: 50, color: '#a0b090', size: 0.1, glow: true, box: [14, 4, 14], at: [0, 2, -4], rise: 0.05 }],
    captions: [{ text: 'The Pinewood, at dusk.', x: 5, y: 5 }],
    cam: { pos: [1.2, 2.4, 6.5], look: [0, 1.5, -6], fov: 48 } },
  { h: 1.05, gap: 0.03, ...LOOK.nightForest, sky: SKY.night,
    set: [...FOREST, ['wolf', { at: [-4, 0, -9], rot: -Math.PI / 2 + 0.3, eye: wolfEyes, color: '#0a0a0e' }], ['wolf', { at: [3, 0, -12], rot: -Math.PI / 2 - 0.3, eye: wolfEyes, color: '#0a0a0e' }], ['wolf', { at: [0.5, 0, -17], rot: -Math.PI / 2, eye: wolfEyes, color: '#0a0a0e' }]],
    chars: [{ who: J, pose: 'handOnHilt', expr: 'determined', at: [-0.2, 0, 2.5], rot: Math.PI - 0.15 }],
    sfx: [{ text: 'GRRR...', x: 62, y: 22, size: 0.1, rot: -8 }],
    cam: { pos: [0.2, 1.0, 5.4], look: [0, 1.3, -2], fov: 50 } },

  // PAGE 4 — the attack
  { h: 1.1, gap: 0.12, ...LOOK.nightForest, sky: SKY.night,
    set: [...FOREST, ['wolf', { at: [1.6, 0, 0.2], rot: Math.PI, eye: wolfEyes, color: '#1a1a20' }], ['wolf', { at: [3.2, 0, -1.6], rot: Math.PI + 0.4, eye: wolfEyes, color: '#1a1a20' }], ['wolf', { at: [2.4, 0, 2.2], rot: Math.PI - 0.5, eye: wolfEyes, color: '#1a1a20' }]],
    chars: [{ who: J, pose: 'guard', expr: 'determined', at: [-1.4, 0, 0.2], rot: Math.PI / 2 }],
    bubbles: [{ text: 'Here they come.', x: 26, y: 14, w: 34, to: [-1.4, 1.55, 0.2] }],
    cam: { pos: [0.5, 1.7, 7.6], look: [0.5, 1.0, 0], fov: 46 } },
  { h: 1.1, gap: 0.03, ...LOOK.nightForest, sky: SKY.night, hatch: 0.7,
    set: [...FOREST, ['wolf', { at: [0.5, 0.9, 0], rot: Math.PI + 0.25, eye: '#fff0b0', color: '#050505' }]],
    chars: [{ who: J, pose: 'swing', expr: 'shout', at: [-0.9, 0, 0.1], rot: Math.PI / 2 }],
    flash: { x: 62, y: 44, r: 36, color: '#ffffff', opacity: 0.85 },
    speed: { type: 'radial', focus: [60, 44], clear: 0.3, count: 60, opacity: 0.6, color: '#f4e2c0' },
    sfx: [{ text: 'SHNK!', x: 40, y: 18, size: 0.2, rot: -12, style: 'red' }],
    cam: { pos: [-0.2, 1.1, 3.0], look: [0.1, 1.2, 0], fov: 48, roll: 0.1 } },

  // PAGE 5 — Level 3, and a watcher
  { h: 1.15, gap: 0.12, ...LOOK.system,
    bgColor: '#06101e',
    set: [['ground', { color: '#162030', grass: 200, grassArea: 12 }]],
    chars: [{ who: J, pose: 'stand', expr: 'neutral', at: [0, 0, 0], rot: 0.3, aura: '#7fd0ff' }],
    particles: [{ count: 60, color: '#9ad8ff', size: 0.07, glow: true, box: [4, 3, 3], at: [0, 1.4, 0], rise: 0.3 }],
    system: [{ head: 'SYSTEM', lines: ['Level 3'], x: 50, y: 14, w: 52 }],
    cam: { pos: [0.5, 1.3, 3.8], look: [0, 1.2, 0], fov: 44 } },
  { h: 1.1, gap: 0.03, ...LOOK.nightForest, sky: SKY.night,
    set: [...FOREST],
    chars: [{ who: 'rook', pose: 'armsCrossed', expr: 'smirk', at: [0.4, 0, -9], rot: 0.1 }],
    glows: [{ at: [0.1, 1.55, -8.5], size: 0.3, color: '#d0e0ff', pulse: true }],
    particles: [{ count: 40, color: '#8aa0c0', size: 0.1, glow: true, box: [8, 3, 10], at: [0, 2, -5], rise: 0.04 }],
    cam: { pos: [-1.2, 1.2, 1.5], look: [0.4, 1.4, -9], fov: 36 } },

  // PAGE 6 — Rook speaks
  { h: 1.1, gap: 0.12, ...LOOK.nightForest, sky: SKY.night, rim: '#b8d0ff',
    set: [...FOREST],
    chars: [{ who: 'rook', pose: 'armsCrossed', expr: 'smirk', at: [0, 0, 0], rot: -0.2 }],
    glows: [{ at: [-0.18, 1.5, 0.3], size: 0.22, color: '#e0ecff', pulse: true }],
    bubbles: [{ text: 'Not bad, kid.', x: 68, y: 14, w: 36, to: [0.05, 1.8, 0] }],
    cam: { pos: [0.3, 1.5, 3.2], look: [0, 1.5, 0], fov: 42 } },
  { h: 1.2, gap: 0.03, ...LOOK.nightForest, sky: SKY.night,
    set: [...FOREST],
    chars: [{ who: J, pose: 'guard', expr: 'serious', at: [-1.1, 0, 0.8], rot: 0.6 },
      { who: 'rook', pose: 'armsCrossed', expr: 'smirk', at: [1.6, 0, -2.4], rot: -0.6 }],
    bubbles: [{ text: 'Who are you? What do you want?', x: 32, y: 12, w: 52, to: [-1.1, 1.55, 0.8] },
      { text: 'Depends on the job.', x: 72, y: 36, w: 40, kind: 'dark', to: [1.6, 1.85, -2.4] }],
    captions: [{ text: 'End of Chapter Eleven', x: 50, y: 92, center: true }],
    cam: { pos: [0.4, 1.6, 5.4], look: [0.2, 1.4, -0.6], fov: 46 } },
]);
