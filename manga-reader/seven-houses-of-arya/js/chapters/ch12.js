// Chapter Twelve — The Enemy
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
const CAMP = [['ground', { color: '#2a2418', grass: 300, grassArea: 30, grassColor: '#3a3822' }],
  ['tent', { at: [-7, 0, -5], r: 2.6, h: 3, color: '#4a4034' }], ['tent', { at: [6.5, 0, -6], r: 2.8, h: 3.2, color: '#3e3a34' }], ['tent', { at: [-2, 0, -11], r: 2.4, h: 2.8, color: '#4a4236' }],
  ['tent', { at: [11, 0, -1], r: 2.4, h: 2.8, color: '#403a30' }], ['campfire', { at: [0, 0, -2] }],
  ['banner', { at: [3, 5.5, -9], w: 1.6, h: 3.6, seed: 12, color: '#0c0c10', fg: '#c8ccd4', pole: true }],
  ['pines', { at: [0, 0, -30], area: 90, depth: 30, count: 90, h: 13, color: '#10161a' }]];
const campGlow = [{ at: [0, 0.8, -2], size: 4.5, color: '#ff8a30', flicker: true }];
const fireSparks = { count: 60, color: '#ffa040', size: 0.08, glow: true, box: [2, 4, 2], at: [0, 1.5, -2], rise: 0.8 };

export default aim([
  // PAGE 1 — the camp
  { h: 1.2, gap: 0, ...LOOK.fire, gradeAmt: 0.3, sky: SKY.dusk,
    set: CAMP,
    chars: [{ who: 'bandit', over: { seed: 71 }, pose: 'sit', expr: 'cold', at: [-1.8, 0, -1], rot: 0.9 }, { who: 'soldier', over: { seed: 72 }, pose: 'sit', expr: 'neutral', at: [1.8, 0, -1], rot: -0.9 }],
    glows: campGlow, particles: [fireSparks],
    captions: [{ text: 'Chapter Twelve: The Enemy', x: 5, y: 5 }],
    cam: { pos: [2, 3.2, 12], look: [0, 1.5, -4], fov: 50 } },
  { h: 1.1, gap: 0.03, ...LOOK.fire, sky: SKY.dusk,
    set: CAMP,
    chars: [{ who: 'rook', pose: 'stand', expr: 'smirk', at: [0.6, 0, 2.2], rot: -0.35 }, { who: J, pose: 'stand', expr: 'serious', at: [-1.7, 0, 0.2], rot: 0.3 }],
    glows: campGlow,
    bubbles: [{ text: "Name's Rook.", x: 70, y: 14, w: 38, to: [0.6, 1.85, 2.2] }],
    cam: { pos: [0.2, 1.5, 6.4], look: [-0.2, 1.4, 1], fov: 44 } },

  // PAGE 2 — the banner
  { h: 1.15, gap: 0.12, ...LOOK.dust, gradeAmt: 0.25, sky: SKY.overcast,
    set: [['banner', { at: [0, 8, 0], w: 4.4, h: 9, seed: 12, color: '#0c0c10', fg: '#c8ccd4', wind: 1.2 }], ['pines', { at: [0, 0, -40], area: 90, depth: 20, count: 60, h: 14, color: '#10161a' }]],
    captions: [{ text: 'The Black Fang. A company of sellswords.', x: 5, y: 92, dark: false }],
    cam: { pos: [1.5, -1.5, 12], look: [0, 4.5, 0], fov: 46, roll: -0.07 } },
  { h: 1.1, gap: 0.03, ...LOOK.fire, sky: SKY.dusk,
    set: CAMP,
    chars: [{ who: 'rook', pose: 'handOnHilt', expr: 'cold', at: [0, 0, 0.5], rot: 0.15 }],
    glows: campGlow,
    bubbles: [{ text: 'We work for Captain Vargos.', x: 36, y: 14, w: 50, to: [0, 1.85, 0.5] }],
    cam: { pos: [0.5, 1.5, 3.4], look: [0, 1.5, 0.3], fov: 42 } },

  // PAGE 3 — "Boy! Water!"
  { h: 1.1, gap: 0.12, ...LOOK.fire, sky: SKY.dusk,
    set: CAMP,
    chars: [{ who: 'bandit', over: { seed: 73 }, pose: 'fistUp', expr: 'shout', at: [0.5, 0, 1.2], rot: -0.3 }, { who: J, pose: 'stand', expr: 'neutral', at: [-1.5, 0, -1.8], rot: 0.4 }],
    glows: campGlow,
    speed: { type: 'radial', focus: [58, 38], clear: 0.35, count: 60, opacity: 0.5, color: '#f4e2c0' },
    bubbles: [{ text: 'Boy! Water!', x: 30, y: 12, w: 40, kind: 'shout', to: [0.5, 1.85, 1.2] }],
    cam: { pos: [0.4, 0.5, 4.6], look: [0, 1.7, 0], fov: 46, roll: 0.05 } },
  { h: 1.1, gap: 0.03, ...LOOK.fire, gradeAmt: 0.3, sky: SKY.dusk,
    set: CAMP,
    chars: [{ who: J, pose: 'carry', expr: 'cold', at: [0, 0, 1.5], rot: Math.PI / 2 - 0.3, props: [['cup', -1]] }],
    glows: campGlow,
    speed: { type: 'streak', from: 0, to: 40, top: 55, bottom: 98, count: 26, color: '#f4e2c0', opacity: 0.35 },
    sfx: [{ text: 'SPLASH', x: 70, y: 76, size: 0.09, rot: 8 }],
    captions: [{ text: 'Jin carried water across the camp.', x: 5, y: 5 }],
    cam: { pos: [1.2, 1.3, 7.2], look: [0, 1.1, 0], fov: 46 } },

  // PAGE 4 — mockery
  { h: 1.1, gap: 0.12, ...LOOK.fire, sky: SKY.dusk,
    set: CAMP,
    chars: [{ who: 'bandit', over: { seed: 74 }, pose: 'sit', expr: 'smirk', at: [-1.8, 0, -1.2], rot: 0.8 }, { who: 'soldier', over: { seed: 75 }, pose: 'sit', expr: 'unimpressed', at: [1.9, 0, -1.2], rot: -0.8 },
      { who: J, pose: 'bow', expr: 'cold', at: [0.1, 0, 1.6], rot: Math.PI - 0.5 }],
    glows: campGlow, particles: [fireSparks],
    bubbles: [{ text: 'Slow, boy.', x: 22, y: 16, w: 30, to: [-1.8, 1.2, -1.2] }],
    cam: { pos: [0.3, 2.0, 6.0], look: [0, 1.0, -0.5], fov: 44 } },
  { h: 1.1, gap: 0.03, ...LOOK.fire, rim: '#ff8a30', hatch: 0.6, bgColor: '#140a06',
    chars: [{ who: J, pose: 'stand', expr: { brow: 0.35, open: 0.1, mouth: 'frown', lookX: 0.4 }, at: [0, 0, 0], rot: 0.35 }],
    glows: [{ at: [0.8, 1.5, 0.7], size: 2.6, color: '#ff8a30', flicker: true }],
    bubbles: [{ text: 'Keep your head down.', x: 52, y: 14, w: 42, kind: 'think' }],
    cam: { pos: [0.2, 1.62, 1.1], look: [0, 1.6, 0], fov: 38 } },

  // PAGE 5 — hidden quest
  { h: 1.15, gap: 0.12, ...LOOK.system, bgColor: '#06101e',
    chars: [{ who: J, pose: 'stand', expr: 'wide', at: [0, 0, 0], rot: -0.25, aura: '#7fd0ff' }],
    particles: [{ count: 60, color: '#9ad8ff', size: 0.06, glow: true, box: [3, 3, 3], at: [0, 1.4, 0], rise: 0.3 }],
    system: [{ head: 'HIDDEN QUEST', lines: ['Survive the Black Fang'], x: 50, y: 14, w: 66 }],
    cam: { pos: [0.1, 1.55, 2.3], look: [0, 1.5, 0], fov: 42 } },
  { h: 1.05, gap: 0.03, ...LOOK.nightBlue, sky: SKY.night,
    set: CAMP,
    chars: [{ who: J, pose: 'sitKnees', expr: 'serious', at: [3.5, 0, 3], rot: -1.0 }],
    glows: campGlow, particles: [fireSparks],
    captions: [{ text: 'That night.', x: 5, y: 5 }],
    cam: { pos: [-2, 5.5, 14], look: [1, 0.8, -2], fov: 46 } },

  // PAGE 6 — awake
  { h: 1.15, gap: 0.12, ...LOOK.fire, sky: SKY.night,
    set: [['ground', { color: '#2a2418' }], ['campfire', { at: [0.9, 0, -0.3] }], ['tent', { at: [-3, 0, -5], r: 2.6, h: 3, color: '#3e3a34' }]],
    chars: [{ who: J, pose: 'lie', expr: 'neutral', at: [-0.7, 0, 0.6], rot: 0.5 }],
    glows: [{ at: [0.9, 0.8, -0.3], size: 3.6, color: '#ff8a30', flicker: true }], particles: [{ count: 40, color: '#ffa040', size: 0.06, glow: true, box: [1.5, 3, 1.5], at: [0.9, 1, -0.3], rise: 0.8 }],
    cam: { pos: [-0.2, 3.6, 2.8], look: [-0.5, 0, 0.2], fov: 44 } },
  { h: 1.0, gap: 0.03, ...LOOK.fire, rim: '#ff8a30', hatch: 0.7, bgColor: '#0a0604',
    chars: [{ who: J, pose: 'stand', expr: 'wide', at: [0, 0, 0], rot: 0 }],
    glows: [{ at: [0.5, 1.55, 0.6], size: 2.2, color: '#ff8a30', flicker: true }],
    captions: [{ text: 'End of Chapter Twelve', x: 50, y: 90, center: true }],
    cam: { pos: [0.04, 1.66, 0.55], look: [0, 1.66, 0], fov: 34 } },
]);
