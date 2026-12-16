// Test sheet (open #ch=0): face close-ups and full bodies of the main cast.
import { SKY, LOOK } from './common.js';
const portrait = (who, expr, look = LOOK.morning) => ({ h: 0.8, gap: 0.02, ...look, bgColor: '#8a8a90',
  chars: [{ who, pose: 'stand', expr, at: [0, 0, 0] }], cam: { pos: [0.25, 1.68, 0.75], look: [0, 1.64, 0], fov: 40, drift: 0 } });
const full = (who) => ({ h: 1.2, gap: 0.02, ...LOOK.morning, bgColor: '#9a9aa0',
  chars: [{ who, pose: 'stand', expr: 'neutral', at: [-0.5, 0, 0], rot: 0.3 }, { who, pose: 'stand', expr: 'neutral', at: [0.6, 0, 0], rot: Math.PI - 0.3 }],
  cam: { pos: [0, 1.0, 4.6], look: [0, 0.95, 0], fov: 40, drift: 0 } });
export default [
  portrait('jin', 'neutral'), portrait('jin', 'grin'), portrait('jin', 'angry'), full('jin'),
  portrait('mira', 'neutral'), portrait('mira', 'smile'), full('mira'),
  portrait('daren', 'grin'), portrait('daren', 'shout'), full('daren'),
  portrait('theo', 'serious'), portrait('baker', 'shout'), portrait('lucien', 'cold'), portrait('aldric', 'cold'), portrait('vargos', 'smirk'),
];
