// Chapter Fourteen — Blood Money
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
const MILL = [['ground', { color: '#3a4228', grass: 500, grassArea: 40, grassColor: '#4a5a30' }], ['river', { at: [0, 0.03, 6], rot: 0.1, width: 5 }], ['mill', { at: [0, 0, -4] }], ['pines', { at: [0, 0, -40], area: 120, depth: 30, count: 70, h: 12, color: '#1a2a20' }]];
const merc = (x, z, i, rot = 0) => ({ who: i % 2 ? 'soldier' : 'bandit', over: { seed: 90 + i }, pose: 'run', expr: 'shout', at: [x, 0, z], rot, silhouette: '#08080c' });

export default aim([
  // PAGE 1 — Stonehill mill
  { h: 1.2, gap: 0, ...LOOK.sunrise, gradeAmt: 0.25, sky: SKY.sunrise,
    set: MILL,
    chars: [{ who: 'rook', pose: 'handOnHilt', expr: 'cold', at: [-3.5, 0, 14], rot: Math.PI }, { who: J, pose: 'handOnHilt', expr: 'determined', at: [-5.2, 0, 15], rot: Math.PI }],
    particles: [{ count: 40, color: '#ffe0b0', size: 0.2, glow: true, box: [20, 4, 20], at: [0, 2, 6], rise: 0.05 }],
    captions: [{ text: 'Chapter Fourteen: Blood Money', x: 5, y: 5 }],
    cam: { pos: [4, 2.6, 22], look: [0, 2.5, -4], fov: 48 } },
  { h: 1.1, gap: 0.03, ...LOOK.sunrise, sky: SKY.sunrise,
    set: [['ground', { color: '#3a4228', grass: 200, grassArea: 12 }], ['pines', { at: [0, 0, -20], area: 40, depth: 20, count: 40, h: 12, color: '#1a2a20' }]],
    chars: [{ who: 'rook', pose: 'point', expr: 'cold', at: [0, 0, 0], rot: -0.2 }],
    bubbles: [{ text: 'Quick and quiet.', x: 66, y: 14, w: 36, to: [0, 1.85, 0] }],
    cam: { pos: [0.6, 1.5, 3.0], look: [0, 1.6, 0], fov: 42 } },

  // PAGE 2 — the raid
  { h: 1.15, gap: 0.12, ...LOOK.fire, sky: SKY.blood,
    set: [...MILL.slice(0, 3), ['fire', { at: [0, 0, -4], count: 8, h: 3, area: 5 }]],
    chars: [merc(-4, 6, 0, 0.3), merc(-1.5, 8, 1, 0.1), merc(2, 7, 2, -0.2), merc(5, 9, 3, -0.3)],
    speed: { type: 'streak', from: 0, to: 40, top: 40, bottom: 98, count: 30, color: '#f4c890', opacity: 0.4 },
    sfx: [{ text: 'CHARGE!', x: 18, y: 14, size: 0.12, rot: -8 }],
    cam: { pos: [0, 1.6, 14], look: [0, 1.6, 0], fov: 50 } },
  { h: 1.1, gap: 0.03, ...LOOK.fire, hatch: 0.7, bgColor: '#1a0c08',
    chars: [{ who: J, pose: 'swing', expr: 'shout', at: [-0.9, 0, 0], rot: Math.PI / 2 }, { who: 'bandit', over: { seed: 78 }, pose: 'guard', expr: 'angry', at: [1.1, 0, 0], rot: -Math.PI / 2, props: [['axe', -1]] }],
    flash: { x: 50, y: 40, r: 30, color: '#fff0c0', opacity: 0.85 },
    speed: { type: 'radial', focus: [50, 42], clear: 0.3, count: 60, opacity: 0.55, color: '#f4e2c0' },
    sfx: [{ text: 'CLANG!', x: 60, y: 14, size: 0.18, rot: 10, style: 'red' }],
    cam: { pos: [0, 1.4, 4.2], look: [0.1, 1.3, 0], fov: 46, roll: -0.08 } },

  // PAGE 3 — surrender
  { h: 1.1, gap: 0.12, ...LOOK.dust, sky: SKY.overcast,
    set: [['ground', { color: '#3a3a28', grass: 200, grassArea: 12 }], ['mill', { at: [-6, 0, -9] }]],
    chars: [{ who: 'bandit', over: { seed: 79 }, pose: 'kneel', expr: 'wide', at: [0.8, 0, 0], rot: -0.5, poseX: { lArm: [-2.6, 0, 0.2], rArm: [-2.6, 0, -0.2] } }, { who: J, pose: 'swing', expr: 'serious', at: [-1.4, 0, 0.6], rot: 1.1 }],
    bubbles: [{ text: "I yield! Don't!", x: 72, y: 14, w: 40, to: [0.8, 1.1, 0] }],
    cam: { pos: [0.3, 2.3, 4.6], look: [-0.2, 1.1, 0.2], fov: 44 } },
  { h: 1.1, gap: 0.03, ...LOOK.dust, gradeAmt: 0.5, hatch: 0.6, bgColor: '#2a2420',
    chars: [{ who: J, pose: 'stand', expr: { brow: 0.55, open: 0.2, mouth: 'frown', lookY: -0.3 }, at: [0, 0, 0], rot: 0.15 }],
    particles: [{ count: 30, color: '#6a5a48', size: 0.08, box: [2, 1, 2], at: [0, 1.6, 0.4], wind: 0.2 }],
    bubbles: [{ text: '...', x: 66, y: 14, w: 20, kind: 'think' }],
    cam: { pos: [0.1, 1.62, 0.95], look: [0, 1.6, 0], fov: 36 } },

  // PAGE 4 — "tie him up"
  { h: 1.15, gap: 0.12, ...LOOK.dust, sky: SKY.overcast,
    set: [['ground', { color: '#3a3a28', grass: 200, grassArea: 12 }], ['mill', { at: [-7, 0, -10] }]],
    chars: [{ who: 'rook', pose: 'armsCrossed', expr: 'unimpressed', at: [1.2, 0, 0.8], rot: -0.7 }, { who: J, pose: 'stand', expr: 'serious', at: [-1.2, 0, -0.4], rot: 0.5 }, { who: 'bandit', over: { seed: 79 }, pose: 'kneel', expr: 'wide', at: [-0.2, 0, 0.8], rot: 0.2 }],
    bubbles: [{ text: 'Then tie him up, idiot.', x: 66, y: 12, w: 46, to: [1.2, 1.9, 0.8] }],
    cam: { pos: [0.3, 1.5, 5.2], look: [0, 1.3, 0.2], fov: 44 } },
  { h: 1.0, gap: 0.03, ...LOOK.dust, gradeAmt: 0.45,
    bgColor: '#2a2420',
    chars: [{ who: J, pose: 'kneel', expr: 'serious', at: [0, 0, 0], rot: 0.4, poseX: { head: [0.5, 0, 0] } }],
    cam: { pos: [0.6, 1.4, 1.8], look: [0, 0.7, 0], fov: 42 } },

  // PAGE 5 — mercy is expensive
  { h: 1.1, gap: 0.12, ...LOOK.sunset, sky: SKY.sunset,
    set: [['ground', { color: '#4a4028', grass: 400, grassArea: 30, grassColor: '#7a6a34' }], ['road', { path: [[0, 0, 20], [0, 0, -40]], width: 4 }]],
    chars: [{ who: 'rook', pose: 'walk', expr: 'cold', at: [0.6, 0, 0], rot: 0.3 }, { who: J, pose: 'walk', expr: 'neutral', at: [-0.9, 0, -0.3], rot: 0.3 }],
    particles: [{ count: 40, color: '#ffd090', size: 0.1, glow: true, box: [10, 3, 8], at: [0, 1.5, 0], wind: 0.5 }],
    cam: { pos: [-0.6, 1.2, 6.2], look: [0, 1.4, 0], fov: 44 } },
  { h: 1.1, gap: 0.03, ...LOOK.sunset, rim: '#ffb060', hatch: 0.6, bgColor: '#2a1a1a',
    chars: [{ who: 'rook', pose: 'stand', expr: 'cold', at: [0, 0, 0], rot: -0.25 }],
    bubbles: [{ text: 'Mercy is expensive.', x: 36, y: 14, w: 44, kind: 'dark', to: [0, 1.85, 0] }],
    cam: { pos: [0.4, 1.8, 1.6], look: [0, 1.82, 0], fov: 38 } },

  // PAGE 6 — the cage
  { h: 1.15, gap: 0.12, ...LOOK.nightForest, sky: SKY.night,
    set: [['ground', { color: '#1e2018' }], ['cage', { at: [0, 0, 0] }], ['torch', { at: [-2.4, 0, 1] }], ['tent', { at: [5, 0, -6], r: 2.6, h: 3, color: '#2e2a26' }]],
    chars: [{ who: 'finn', pose: 'sitKnees', expr: 'sad', at: [0, 0, 0], rot: 0, silhouette: '#050507' }],
    glows: [{ at: [-2.4, 2.2, 1], size: 3, color: '#ff8a30', flicker: true }],
    captions: [{ text: 'That night.', x: 5, y: 5 }],
    cam: { pos: [2.5, 2.2, 7], look: [0, 1.0, 0], fov: 44 } },
  { h: 1.1, gap: 0.03, ...LOOK.nightForest, hatch: 0.6, bgColor: '#08090c',
    set: [['cage', { at: [0, 0, -0.8] }]],
    chars: [{ who: J, pose: 'reach', expr: 'serious', at: [0, 0, 1.0], rot: Math.PI, props: [['cup', -1]] }, { who: 'finn', pose: 'sitKnees', expr: 'sad', at: [0, 0, -0.8], rot: 0, silhouette: '#050507' }],
    glows: [{ at: [-1.2, 1.6, 1.8], size: 2.4, color: '#ff8a30', flicker: true }],
    captions: [{ text: 'End of Chapter Fourteen', x: 50, y: 92, center: true }],
    cam: { pos: [1.8, 1.6, 2.6], look: [0, 1.0, 0], fov: 42 } },
]);
