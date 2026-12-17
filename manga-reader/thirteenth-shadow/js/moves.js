// A library of movements. A panel's authored pose is the frame the action ends on (or its peak); a move supplies what leads into it.
// In a layout:  motion.figs = { 0: { move:'punch', side:'r', t:.3 }, 1: [ { move:'guard', t:0 }, { move:'stagger', t:.62, from:[-1,0] } ] }
// t = when the move STARTS (seconds). Common options: side 'r'|'l', speed (1 = normal, 2 = twice as fast), amp (size of the wind-up), dist (metres travelled).
// Conventions: [x,y,z] as in setPose; negative arm/leg x = forward; torso +y = turn to the character's own left; z = away from the body.
const V = { torso: [0, 0, 0], head: [0, 0, 0], hips: [0, 0, 0], lArm: [0, 0, .1], rArm: [0, 0, .1], lLeg: [0, 0, 0], rLeg: [0, 0, 0] };
const FIGHT = { torso: [.12, -.35, 0], head: [.02, .3, 0], lArm: [-1.05, -.15, .12], lElbow: -1.55, rArm: [-.55, 0, .18], rElbow: -2.0, lHand: 'loose', rHand: 'fist', lLeg: [-.42, 0, .1], lKnee: .42, rLeg: [.28, 0, .12], rKnee: .34 };

// every entry: (o) => keys [{ dt: seconds from the move's start, back: metres behind the final place, p: poseX, … }]; a key without p = the authored pose
const MOVES = {
  // ---- strikes: gather, then snap into the authored frame
  punch: (o) => [{ dt: 0, p: { ...FIGHT }, back: .22 }, { dt: .30, p: { ...FIGHT, torso: [.10, -.75, 0], rArm: [.50, 0, .16], rElbow: -2.15, rWrist: [0, 0, 1.2], lArm: [-1.25, 0, .1], lElbow: -.9, rKnee: .5 }, back: .30, ease: 'out' }, { dt: .40, ease: 'snap', len: .13, face: o.face }],
  palm: (o) => [{ dt: 0, p: { ...FIGHT, rHand: 'open' }, back: .22 }, { dt: .34, p: { torso: [.06, -.7, 0], rArm: [.25, 0, .22], rElbow: -2.1, rHand: 'palm', rWrist: [-.9, 0, 0], lArm: [-1.1, -.2, .1], lElbow: -1.2, lHand: 'blade', lKnee: .6, rKnee: .6, lLeg: [-.5, 0, .1], rLeg: [.1, 0, .12] }, back: .34, ease: 'out' }, { dt: .46, ease: 'snap', len: .15 }],
  uppercut: () => [{ dt: 0, p: { ...FIGHT }, back: .15 }, { dt: .30, p: { torso: [.38, -.5, -.12], rArm: [.15, 0, .2], rElbow: -1.3, rHand: 'fist', lArm: [-1.1, 0, .1], lElbow: -1.6, lKnee: .9, rKnee: .9, lLeg: [-.75, 0, .1], rLeg: [-.35, 0, .12] }, back: .12, ease: 'out' }, { dt: .42, ease: 'snap', len: .14 }],
  elbow: () => [{ dt: 0, p: { ...FIGHT }, back: .2 }, { dt: .26, p: { torso: [.1, -.8, 0], rArm: [-.4, 0, .9], rElbow: -2.3, rHand: 'fist' }, back: .26, ease: 'out' }, { dt: .36, ease: 'snap', len: .12 }],
  headbutt: () => [{ dt: 0, p: { torso: [0, 0, 0], head: [0, 0, 0] }, back: .05 }, { dt: .28, p: { torso: [-.22, 0, 0], head: [-.42, 0, 0] }, back: .16, ease: 'out', face: 'strain' }, { dt: .40, ease: 'snap', len: .12 }],
  kick: () => [{ dt: 0, p: { ...FIGHT }, back: .25 }, { dt: .28, p: { torso: [-.05, -.3, 0], rLeg: [-1.25, 0, .1], rKnee: 1.9, lLeg: [-.08, 0, .05], lKnee: .2, lArm: [-.9, 0, .3], lElbow: -1.4, rArm: [-.5, 0, .4], rElbow: -1.6 }, back: .12, ease: 'smooth' }, { dt: .40, ease: 'snap', len: .13 }],
  roundhouse: () => [{ dt: 0, p: { ...FIGHT }, back: .2, turn: 0 }, { dt: .28, p: { torso: [.05, -.9, 0], rLeg: [.2, 0, .5], rKnee: 1.5, lLeg: [-.1, 0, .05], lKnee: .25, lArm: [-.9, 0, .6], lElbow: -.9, rArm: [-.2, 0, .7], rElbow: -.8 }, back: .1, turn: -70, ease: 'in' }, { dt: .42, ease: 'snap', len: .16 }],
  knee: () => [{ dt: 0, p: { ...FIGHT }, back: .3 }, { dt: .28, p: { torso: [-.1, -.2, 0], rLeg: [.5, 0, .1], rKnee: .6, lLeg: [-.2, 0, .05], lKnee: .3 }, back: .18 }, { dt: .40, ease: 'snap', len: .13 }],
  stomp: () => [{ dt: 0, p: {}, back: 0 }, { dt: .30, p: { rLeg: [-1.1, 0, .1], rKnee: 1.3, torso: [.1, 0, 0] }, ease: 'smooth' }, { dt: .42, ease: 'snap', len: .10 }],
  // ---- blades
  slash: () => [{ dt: 0, p: { torso: [.08, -.3, 0], rArm: [-1.2, -.2, .5], rElbow: -1.2, rHand: 'grip', lArm: [-.4, 0, .3], lElbow: -1.0 }, back: .25 }, { dt: .32, p: { torso: [-.02, -.95, .06], rArm: [-2.35, .2, .75], rElbow: -1.35, rHand: 'grip', rWrist: [.3, .4, 0], lArm: [-.9, 0, .5], lElbow: -.7, lLeg: [-.35, 0, .1], lKnee: .35, rLeg: [.25, 0, .12], rKnee: .5 }, back: .32, ease: 'out' }, { dt: .46, ease: 'snap', len: .15 }],
  rising: () => [{ dt: 0, p: { torso: [.15, -.4, 0], rArm: [-.1, 0, .3], rElbow: -.5, rHand: 'grip' }, back: .2 }, { dt: .30, p: { torso: [.36, -.85, -.1], rArm: [.55, 0, .35], rElbow: -.35, rHand: 'grip', lArm: [-.9, 0, .3], lElbow: -1.1, lKnee: .8, rKnee: .8, lLeg: [-.7, 0, .1], rLeg: [-.1, 0, .14] }, back: .26, ease: 'out' }, { dt: .44, ease: 'snap', len: .15 }],
  overhead: () => [{ dt: 0, p: { rArm: [-1.5, 0, .2], rElbow: -1.2, lArm: [-1.5, 0, .2], lElbow: -1.2, lHand: 'grip', rHand: 'grip' }, back: .3 }, { dt: .38, p: { torso: [-.22, 0, 0], rArm: [-2.95, 0, .12], rElbow: -1.0, lArm: [-2.95, 0, .12], lElbow: -1.0, lHand: 'grip', rHand: 'grip', head: [-.1, 0, 0] }, back: .35, ease: 'out' }, { dt: .54, ease: 'snap', len: .14 }],
  thrust: () => [{ dt: 0, p: { torso: [.05, -.4, 0], rArm: [-.5, 0, .3], rElbow: -1.5, rHand: 'grip' }, back: .3 }, { dt: .34, p: { torso: [.08, -.8, 0], rArm: [.35, 0, .34], rElbow: -1.75, rHand: 'grip', lArm: [-1.2, -.2, .1], lElbow: -.6, lHand: 'two', lKnee: .5, rKnee: .7, lLeg: [-.45, 0, .1], rLeg: [.1, 0, .12] }, back: .42, ease: 'out' }, { dt: .48, ease: 'snap', len: .13 }],
  draw: () => [{ dt: 0, p: { torso: [.12, .35, 0], rArm: [-.35, -.9, 0], rElbow: -1.35, rHand: 'grip', lArm: [.1, 0, .2], lElbow: -1.1, lHand: 'grip' } }, { dt: .42, p: { torso: [.2, .5, 0], rArm: [-.35, -1.0, 0], rElbow: -1.45, rHand: 'grip', lArm: [.15, 0, .2], lElbow: -1.2, lHand: 'grip', lKnee: .4, rKnee: .4, lLeg: [-.35, 0, .1], rLeg: [.1, 0, .12] }, ease: 'out' }, { dt: .56, ease: 'snap', len: .16 }],
  // ---- defence
  block: () => [{ dt: 0, p: { ...FIGHT } }, { dt: .16, p: { ...FIGHT, torso: [.18, -.1, 0] }, ease: 'smooth' }, { dt: .26, ease: 'snap', len: .10 }, { dt: .42, recoil: .10, ease: 'out' }],
  dodge: (o) => [{ dt: 0, p: { ...FIGHT }, side: -(o.dist ?? .35) }, { dt: .12, p: { ...FIGHT, lKnee: .7, rKnee: .7, lLeg: [-.6, 0, .1], rLeg: [.0, 0, .12] }, side: -(o.dist ?? .35), ease: 'out' }, { dt: .30, ease: 'snap', len: .18 }],
  parry: () => [{ dt: 0, p: { rArm: [-1.0, 0, .2], rElbow: -1.3, rHand: 'grip', torso: [.1, -.3, 0] } }, { dt: .18, p: { rArm: [-1.1, -.4, .1], rElbow: -1.6, rHand: 'grip', torso: [.1, -.5, 0] }, ease: 'smooth' }, { dt: .28, ease: 'snap', len: .10 }],
  // ---- taking a hit: from = [x, z] world direction the blow pushes (default: straight back)
  stagger: (o) => [{ dt: 0, p: { ...FIGHT }, back: -(o.dist ?? .45) }, { dt: .02, p: { ...FIGHT }, back: -(o.dist ?? .45) }, { dt: .14, p: { torso: [-.42, .25, .1], head: [-.35, .3, 0], lArm: [-1.2, 0, .9], lElbow: -.5, rArm: [-.9, 0, 1.0], rElbow: -.4, lHand: 'splay', rHand: 'splay', lLeg: [-.65, 0, .1], lKnee: .4, rLeg: [.35, 0, .1], rKnee: .25 }, back: -(o.dist ?? .45) * .55, ease: 'snap', face: 'pain' }, { dt: .52, ease: 'out' }],
  knockback: (o) => [{ dt: 0, p: { ...FIGHT }, back: -(o.dist ?? 2) }, { dt: .10, p: { torso: [.65, 0, 0], head: [.25, 0, 0], lArm: [-1.6, 0, .4], lElbow: -.2, rArm: [-1.6, 0, .4], rElbow: -.2, lLeg: [-1.0, 0, .15], lKnee: .3, rLeg: [-.8, 0, .15], rKnee: .4 }, back: -(o.dist ?? 2) * .8, ease: 'snap', face: 'pain', air: 1 }, { dt: .50, ease: 'out' }],
  fall: (o) => [{ dt: 0, p: { torso: [-.1, 0, 0] }, back: -(o.dist ?? .4) }, { dt: .30, p: { torso: [-.35, 0, .1], lArm: [-1.8, 0, .6], rArm: [-1.5, 0, .8], lKnee: .5, rKnee: .7, lLeg: [-.6, 0, .1], rLeg: [-.4, 0, .1], lHand: 'splay', rHand: 'splay' }, back: -(o.dist ?? .4) * .5, ease: 'in', air: 1, face: 'shock' }, { dt: .58, ease: 'in' }],
  buckle: () => [{ dt: 0, p: { torso: [.04, 0, 0], lKnee: .12, rKnee: .12, lLeg: [-.06, 0, .05], rLeg: [-.06, 0, .05] } }, { dt: .18, p: { torso: [.04, 0, 0], lKnee: .12, rKnee: .12, lLeg: [-.06, 0, .05], rLeg: [-.06, 0, .05] } }, { dt: .50, ease: 'in', len: .3, face: 'strain' }],
  flinch: () => [{ dt: 0, p: {} }, { dt: .12, p: { torso: [-.12, 0, 0], head: [-.14, 0, 0], lArm: [-.25, 0, .25], rArm: [-.25, 0, .25], lSh: .2, rSh: .2 }, ease: 'snap', face: 'shock' }, { dt: .6, ease: 'smooth' }],
  // ---- travel
  dash: (o) => [{ dt: 0, p: { torso: [.45, 0, 0], lKnee: 1.0, rKnee: .9, lLeg: [-1.0, 0, .05], rLeg: [.1, 0, .05], lArm: [.5, 0, .2], rArm: [.5, 0, .2] }, back: (o.dist ?? 2.5) }, { dt: .22, p: { torso: [.55, 0, 0], lKnee: 1.1, rKnee: 1.0, lLeg: [-1.1, 0, .05], rLeg: [.1, 0, .05], lArm: [.7, 0, .2], rArm: [.7, 0, .2] }, back: (o.dist ?? 2.5), ease: 'out' }, { dt: .42, ease: 'snap', len: .2, air: 1 }],
  leap: (o) => [{ dt: 0, p: { torso: [.4, 0, 0], lKnee: 1.3, rKnee: 1.3, lLeg: [-1.1, 0, .1], rLeg: [-1.1, 0, .1], lArm: [.6, 0, .2], rArm: [.6, 0, .2] }, back: (o.dist ?? 1.5) }, { dt: .24, p: { torso: [.5, 0, 0], lKnee: 1.45, rKnee: 1.45, lLeg: [-1.2, 0, .1], rLeg: [-1.2, 0, .1], lArm: [.8, 0, .2], rArm: [.8, 0, .2] }, back: (o.dist ?? 1.5), ease: 'out' }, { dt: .62, ease: 'out', air: 1 }],
  land: (o) => [{ dt: 0, p: { torso: [.1, 0, 0], lArm: [-1.2, 0, .9], rArm: [-1.2, 0, .9], lLeg: [-.5, 0, .1], lKnee: .6, rLeg: [.2, 0, .1], rKnee: .5 }, up: (o.up ?? 1.6), air: 1 }, { dt: .30, p: { torso: [.45, 0, 0], lKnee: 1.4, rKnee: 1.4, lLeg: [-1.15, 0, .15], rLeg: [-1.1, 0, .15], lArm: [-.6, 0, .6], rArm: [-.6, 0, .6] }, ease: 'in' }, { dt: .72, ease: 'smooth' }],
  step: (o) => [{ dt: 0, p: {}, back: (o.dist ?? .5) }, { dt: .7, ease: 'smooth' }],
  turn: (o) => [{ dt: 0, p: {}, turn: (o.deg ?? 90) }, { dt: .10, p: { head: [0, -(o.deg ?? 90) / 130, 0] }, turn: (o.deg ?? 90) * .92, ease: 'smooth' }, { dt: .75, ease: 'smooth' }],
  // ---- acting
  guard: () => [{ dt: 0, p: {} }, { dt: .35, p: { ...FIGHT }, ease: 'over' }],
  raise: () => [{ dt: 0, p: { rArm: [0, 0, .1], rElbow: -.2, rHand: 'relaxed' } }, { dt: .15, p: { rArm: [.05, 0, .1], rElbow: -.25, rHand: 'relaxed' } }, { dt: .85, ease: 'over' }],
  raiseBoth: () => [{ dt: 0, p: { rArm: [0, 0, .1], rElbow: -.2, lArm: [0, 0, .1], lElbow: -.2 } }, { dt: .9, ease: 'over' }],
  point: () => [{ dt: 0, p: { rArm: [0, 0, .12], rElbow: -.3, rHand: 'relaxed' } }, { dt: .22, p: { rArm: [-.7, 0, .2], rElbow: -1.6, rHand: 'point' }, ease: 'smooth' }, { dt: .42, ease: 'over', len: .22 }],
  grab: () => [{ dt: 0, p: { rHand: 'splay' } }, { dt: .22, p: { rHand: 'splay' }, back: .05 }, { dt: .36, ease: 'snap', len: .12 }],
  clench: () => [{ dt: 0, p: { rHand: 'open', lHand: 'open' } }, { dt: .25, p: { rHand: 'open', lHand: 'open' } }, { dt: .65, ease: 'smooth' }],
  openHand: () => [{ dt: 0, p: { rHand: 'fist', lHand: 'fist' } }, { dt: .3, p: { rHand: 'fist', lHand: 'fist' } }, { dt: 1.0, ease: 'smooth' }],
  look: (o) => [{ dt: 0, p: { head: o.from3 || [.12, -.55, 0] } }, { dt: .25, p: { head: o.from3 || [.12, -.55, 0] } }, { dt: .75, ease: 'smooth' }],
  lift: () => [{ dt: 0, p: { head: [.45, 0, 0], torso: [.12, 0, 0] } }, { dt: .35, p: { head: [.45, 0, 0], torso: [.12, 0, 0] } }, { dt: 1.15, ease: 'smooth' }],
  nod: () => [{ dt: 0, p: {} }, { dt: .3, p: { head: [.22, 0, 0] }, ease: 'smooth' }, { dt: .7, ease: 'smooth' }],
  bow: () => [{ dt: 0, p: { torso: [0, 0, 0], head: [0, 0, 0] } }, { dt: .2, p: { torso: [0, 0, 0], head: [.05, 0, 0] } }, { dt: 1.0, ease: 'smooth' }],
  kneel: () => [{ dt: 0, p: { kneel: false, torso: [.05, 0, 0], lLeg: [0, 0, .05], lKnee: .05, rLeg: [0, 0, .05], rKnee: .05 }, air: 1 }, { dt: .8, ease: 'in' }],
  rise: () => [{ dt: 0, p: { torso: [.55, 0, 0], head: [.3, 0, 0], lKnee: 1.3, rKnee: 1.3, lLeg: [-1.1, 0, .1], rLeg: [-.9, 0, .1], lArm: [-.9, 0, .2], rArm: [-.9, 0, .2] } }, { dt: .25, p: { torso: [.6, 0, 0], head: [.25, 0, 0], lKnee: 1.35, rKnee: 1.35, lLeg: [-1.15, 0, .1], rLeg: [-.95, 0, .1], lArm: [-.9, 0, .2], rArm: [-.9, 0, .2] } }, { dt: 1.3, ease: 'smooth' }],
  sway: () => [{ dt: 0, p: { torso: [.2, 0, -.2], lKnee: .42 }, side: .05 }, { dt: .7, p: { torso: [.06, 0, -.04], lKnee: .24 }, side: -.02 }, { dt: 1.4 }],
  gather: () => [{ dt: 0, p: { lArm: [-.2, 0, .5], lElbow: -.5, rArm: [-.2, 0, .5], rElbow: -.5, lHand: 'open', rHand: 'open' } }, { dt: .9, ease: 'smooth' }, { dt: 1.0 }],
};
// cycles for motion.loop: whole strides, in place (the set or the camera moves) or travelling
export function cycle(kind, period = kind === 'run' ? .62 : 1.1) {
  const run = kind === 'run', A = run ? .95 : .42, K = run ? 1.5 : .75, R = run ? -1.45 : -.35, S = run ? .85 : .34, tz = run ? .28 : .05, keys = [];
  for (let i = 0; i <= 8; i++) {
    const p = (i / 8) * Math.PI * 2, leg = (q) => [-Math.sin(q) * A, 0, .02], kn = (q) => .12 + Math.max(0, Math.cos(q)) * K;
    keys.push({ t: (i / 8) * period, ease: 'linear', air: run ? 1 : 0, poseX: { lLeg: leg(p), rLeg: leg(p + Math.PI), lKnee: kn(p), rKnee: kn(p + Math.PI), lArm: [Math.sin(p) * S, 0, .1], rArm: [-Math.sin(p) * S, 0, .1], lElbow: R - Math.max(0, -Math.sin(p)) * .4, rElbow: R - Math.max(0, Math.sin(p)) * .4, torso: [tz, Math.sin(p) * .14, 0], head: [run ? -.16 : 0, -Math.sin(p) * .10, 0] } });
  }
  return keys;
}

const MIR = { torso: 1, head: 1, hips: 1 };
function mirror(p) {
  const o = {}; for (const [k, v] of Object.entries(p)) { const m = /^[lr][A-Z]/.test(k) ? (k[0] === 'l' ? 'r' : 'l') + k.slice(1) : k; o[m] = MIR[k] ? [v[0], -v[1], -v[2]] : v; }
  return o;
}
const deg = (d) => (d * Math.PI) / 180;

// raw: key list (returned as is), one move, or a list mixing moves and keys
export function expandMoves(raw, f = {}) {
  if (!raw) return [];
  if (Array.isArray(raw) && !raw.some((r) => r.move)) return raw;
  const seq = Array.isArray(raw) ? raw : [raw], out = [], a = deg(f.rotY || 0), fwd = [Math.sin(a), Math.cos(a)], lft = [Math.cos(a), -Math.sin(a)];
  for (const m of seq) {
    if (!m.move) { out.push(m); continue; }
    const t0 = m.t || 0, sp = m.speed || 1, amp = m.amp ?? 1;
    if (m.move === 'walk' || m.move === 'run') { for (const k of cycle(m.move, m.period)) out.push({ ...k, t: k.t + t0 }); continue; }
    const def = MOVES[m.move]; if (!def) { console.warn('unknown move', m.move); continue; }
    const keys = def(m), off = m.pos || [0, 0, 0];
    for (const [i, k] of keys.entries()) {
      const b = (k.back || 0) * amp, s = (k.side || 0) * amp, dir = m.from && k.back ? [m.from[0], m.from[1]] : [-fwd[0], -fwd[1]], l = m.from ? Math.hypot(...m.from) || 1 : 1;
      // a blow given by 'from' pushes along it: before the hit the figure stands on the near side
      const px = m.from && k.back ? (dir[0] / l) * b : dir[0] * b, pz = m.from && k.back ? (dir[1] / l) * b : dir[1] * b;
      const t = t0 + k.dt / sp;
      // strikes hold the wind-up for a beat and then go: len = the strike's own duration
      if (k.len && i) { const hold = t0 + (k.dt - k.len) / sp, last = out[out.length - 1]; if (last && hold > last.t + .01) out.push({ ...last, t: hold, ease: 'linear' }); }
      out.push({ t, ease: k.ease, air: k.air || m.air, face: k.face ?? (k.p && m.faceIn) ?? undefined, poseX: k.p ? (m.side === 'l' ? mirror(k.p) : k.p) : (m.poseX || {}), rotY: (k.turn || 0) * (m.side === 'l' ? -1 : 1) + (m.rotY || 0),
        pos: [off[0] + px + lft[0] * s, off[1] + (k.up || 0), off[2] + pz + lft[1] * s] });
    }
  }
  out.sort((p, q) => p.t - q.t); if (out.length && out[0].t > 0) out.unshift({ ...out[0], t: 0 });
  return out;
}
export const MOVE_NAMES = Object.keys(MOVES);
