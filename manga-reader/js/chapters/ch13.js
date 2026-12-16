// Chapter Thirteen — The First Job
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
const MINE = [['ground', { color: '#4a4034', grass: 200, grassArea: 30, grassColor: '#5a5030' }], ['mine', { at: [0, 0, -20] }], ['rocks', { at: [0, 0, -4], area: 40, count: 14, size: 1.1, color: '#5a5048' }]];
const DAWN = { ...LOOK.sunrise, sky: SKY.sunrise };

export default aim([
  // PAGE 1 — the village pays
  { h: 1.2, gap: 0, ...LOOK.dust, sky: SKY.overcast,
    set: [['ground', { color: '#4a4034', grass: 300, grassArea: 40, grassColor: '#5a5030' }], ['village', { at: [0, 0, -10], count: 6, area: 40, depth: 14, lit: false }], ['mine', { at: [18, 0, -34], scale: 0.9 }], ['mountains', { far: '#8a8078', near: '#4a4440', layers: 3, h: 60 }]],
    chars: [{ who: 'villager', pose: 'stand', expr: 'sad', at: [-2.4, 0, 1.5], rot: 0.4, over: { seed: 81 } }, { who: 'villagerW', pose: 'stand', expr: 'sad', at: [3, 0, 0.5], rot: -0.4 }],
    particles: [{ count: 80, color: '#7a6a58', size: 0.3, box: [30, 4, 20], at: [0, 1.5, 0], wind: 0.4 }],
    captions: [{ text: 'Chapter Thirteen: The First Job', x: 5, y: 5 }],
    cam: { pos: [0, 2.4, 11], look: [0, 1.8, -4], fov: 48 } },
  { h: 1.1, gap: 0.03, ...LOOK.dust, sky: SKY.overcast,
    set: [['ground', { color: '#4a4034', grass: 200, grassArea: 20 }], ['house', { at: [0, 0, -8], w: 7, d: 5, h: 3.4 }]],
    chars: [{ who: 'elder', pose: 'palmsUp', expr: 'sad', at: [-0.9, 0, 0], rot: 0.5 }, { who: 'rook', pose: 'stand', expr: 'cold', at: [1.1, 0, 0.3], rot: -0.5 }],
    bubbles: [{ text: 'Bandits hold the mine. Please.', x: 30, y: 12, w: 46, to: [-0.9, 1.6, 0] }],
    cam: { pos: [0.1, 1.55, 3.9], look: [0.1, 1.5, 0], fov: 42 } },

  // PAGE 2 — the mine
  { h: 1.15, gap: 0.12, ...LOOK.dust, sky: SKY.overcast,
    set: MINE,
    chars: [{ who: 'bandit', over: { seed: 76 }, pose: 'guard', expr: 'cold', at: [-1.6, 0, -4.2], rot: 0, silhouette: '#0a0806' }, { who: 'bandit', over: { seed: 77 }, pose: 'stand', expr: 'cold', at: [1.8, 0, -4.4], rot: 0, silhouette: '#0a0806' }],
    captions: [{ text: 'Bandits had taken the Stonehill mine.', x: 5, y: 5 }],
    cam: { pos: [0, 3.5, 20], look: [0, 3, -8], fov: 48 } },
  { h: 1.1, gap: 0.03, ...LOOK.dust, sky: SKY.overcast, gradeAmt: 0.5,
    set: [['ground', { color: '#4a4034' }], ['rocks', { at: [0, 0, -6], area: 20, count: 8, size: 1.3, color: '#5a5048' }]],
    chars: [{ who: 'bram', pose: 'handOnHilt', expr: 'smirk', at: [-1.5, 0, 0], rot: 0.4 }, { who: 'rook', pose: 'armsCrossed', expr: 'cold', at: [1.2, 0, 0.2], rot: -0.4 }],
    bubbles: [{ text: 'Burn them out.', x: 28, y: 12, w: 34, to: [-1.5, 1.8, 0] }, { text: "Dead miners don't produce gold.", x: 68, y: 30, w: 48, kind: 'dark', to: [1.2, 1.9, 0.2] }],
    cam: { pos: [0, 1.5, 4.8], look: [0, 1.5, 0], fov: 44 } },

  // PAGE 3 — dawn training
  { h: 1.1, gap: 0.12, ...DAWN,
    set: [['mountains', { far: '#d8a070', near: '#4a3830', layers: 3, h: 50 }], ['ground', { color: '#5a4a32', grass: 400, grassArea: 20, grassColor: '#6a5a30' }]],
    chars: [{ who: J, pose: 'guard', expr: 'determined', at: [-0.9, 0, 0], rot: Math.PI / 2, props: [['wsword', -1]] }, { who: 'rook', pose: 'swing', expr: 'cold', at: [1.2, 0, 0], rot: -Math.PI / 2, props: [['wsword', -1]] }],
    flash: { x: 50, y: 40, r: 24, color: '#fff0c0', opacity: 0.7 },
    sfx: [{ text: 'CLACK!', x: 40, y: 12, size: 0.14, rot: -8 }],
    cam: { pos: [0.1, 1.4, 5.4], look: [0.1, 1.3, 0], fov: 44 } },
  { h: 1.05, gap: 0.03, ...DAWN, hatch: 0.6,
    set: [['ground', { color: '#5a4a32', grass: 200, grassArea: 10, grassColor: '#6a5a30' }]],
    chars: [{ who: J, pose: 'fall', expr: 'shout', at: [-0.4, 0, 0], rot: Math.PI / 2 + 0.3 }, { who: 'rook', pose: 'stand', expr: 'unimpressed', at: [2.4, 0, -1], rot: -Math.PI / 2 }],
    particles: [{ count: 60, color: '#7a6244', size: 0.15, box: [3, 1, 2], at: [-0.4, 0.3, 0], rise: 0.3 }],
    speed: { type: 'radial', focus: [40, 50], clear: 0.3, count: 50, opacity: 0.5 },
    sfx: [{ text: 'THUD!', x: 62, y: 80, size: 0.16, rot: 10 }],
    cam: { pos: [0.6, 0.9, 4.8], look: [0.3, 0.7, 0], fov: 46, roll: 0.1 } },

  // PAGE 4 — up again
  { h: 1.05, gap: 0.12, ...LOOK.sunrise, hatch: 0.6,
    bgColor: '#3a2a22',
    set: [['ground', { color: '#5a4a32' }]],
    chars: [{ who: J, pose: 'kneel', expr: { brow: 0.5, open: 0.3, mouth: 'frown', lookY: -0.5 }, at: [0, 0, 0], rot: 0.2, headTilt: -0.3 }],
    particles: [{ count: 40, color: '#8a7050', size: 0.08, box: [2, 1, 2], at: [0, 0.4, 0], rise: 0.2 }],
    bubbles: [{ text: 'Not yet.', x: 58, y: 14, w: 32, kind: 'think' }],
    cam: { pos: [0.5, 1.2, 1.9], look: [0, 0.8, 0], fov: 42 } },
  { h: 1.15, gap: 0.03, ...DAWN,
    set: [['mountains', { far: '#d8a070', near: '#4a3830', layers: 3, h: 50 }], ['ground', { color: '#5a4a32', grass: 300, grassArea: 14, grassColor: '#6a5a30' }]],
    chars: [{ who: J, pose: 'guard', expr: 'determined', at: [-1.0, 0, 0.3], rot: Math.PI / 2, props: [['wsword', -1]] }, { who: 'rook', pose: 'standWide', expr: 'smirk', at: [1.6, 0, -0.4], rot: -Math.PI / 2 - 0.2, props: [['wsword', -1]] }],
    bubbles: [{ text: 'Again.', x: 72, y: 16, w: 24, to: [1.6, 1.85, -0.4] }],
    speed: { type: 'streak', from: 0, to: 40, top: 5, bottom: 30, count: 20, color: '#f4e2c0', opacity: 0.3 },
    cam: { pos: [0.3, 0.7, 5.6], look: [0.3, 1.5, 0], fov: 46 } },

  // PAGE 5 — Bram
  { h: 1.1, gap: 0.12, ...LOOK.dust, sky: SKY.overcast,
    set: [['tent', { at: [-4, 0, -6], r: 2.6, h: 3, color: '#4a4034' }], ['ground', { color: '#4a4034' }]],
    chars: [{ who: 'bram', pose: 'armsCrossed', expr: 'smirk', at: [0, 0, 0], rot: 0.25 }],
    bubbles: [{ text: "He won't last a week.", x: 60, y: 14, w: 42, to: [0, 1.85, 0] }],
    cam: { pos: [0.4, 1.0, 2.9], look: [0, 1.65, 0], fov: 44 } },
  { h: 1.1, gap: 0.03, ...LOOK.dust, sky: SKY.overcast, hatch: 0.6,
    set: [['ground', { color: '#4a4034' }]],
    chars: [{ who: J, pose: 'stand', expr: 'angry', at: [0, 0, 0], rot: -0.3, headTurn: -0.3 }],
    particles: [{ count: 40, color: '#6a5a48', size: 0.1, box: [3, 2, 2], at: [0, 1.5, 0], wind: 0.4 }],
    cam: { pos: [-0.3, 1.58, 1.0], look: [0, 1.55, 0], fov: 38 } },

  // PAGE 6 — trust
  { h: 1.15, gap: 0.12, ...LOOK.system, bgColor: '#06101e',
    set: [['ground', { color: '#142030' }]],
    chars: [{ who: J, pose: 'stand', expr: 'serious', at: [-0.8, 0, 0.4], rot: 0.4 }, { who: 'rook', pose: 'armsCrossed', expr: 'cold', at: [1.2, 0, -1.2], rot: -0.4 }],
    particles: [{ count: 40, color: '#9ad8ff', size: 0.06, glow: true, box: [4, 3, 3], at: [0, 1.4, 0], rise: 0.3 }],
    system: [{ head: 'SYSTEM', lines: ["Earn Rook's trust 5%"], x: 50, y: 12, w: 70 }],
    cam: { pos: [0.2, 1.4, 4.6], look: [0.2, 1.4, 0], fov: 44 } },
  { h: 1.2, gap: 0.03, ...LOOK.sunset, sky: SKY.sunset,
    set: [...MINE.slice(0, 2), ['mountains', { far: '#b06a6a', near: '#2a2238', layers: 4, h: 60 }]],
    chars: [{ who: 'rook', pose: 'walk', expr: 'cold', at: [0.4, 0, 0], rot: Math.PI }, { who: J, pose: 'walk', expr: 'determined', at: [-1.4, 0, 3.2], rot: Math.PI }],
    captions: [{ text: 'End of Chapter Thirteen', x: 50, y: 92, center: true }],
    cam: { pos: [1, 1.1, 8.6], look: [0, 1.6, -4], fov: 46 } },
]);
