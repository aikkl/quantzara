// Jointed hands. One modelled hand (tools/make_hand.py) is shared by the whole cast: scaled to the character, tinted with
// their skin or glove colour, and hung on the hand bone. 15 finger joints per hand; HANDS below are the shapes it can make.
import * as THREE from 'three';

const FING = ['index', 'middle', 'ring', 'pinky'];
const dec = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };
let data = null;
export function loadHand() {
  if (!data) data = Promise.all([
    fetch('chars/hand.json').then((r) => r.json()),
    new THREE.TextureLoader().loadAsync('chars/hand.jpg'),
  ]).then(([J, map]) => {
    map.colorSpace = THREE.NoColorSpace; map.anisotropy = 8;
    const geo = (side) => {
      const g = new THREE.BufferGeometry(), pos = dec(J.pos, Float32Array), nor = dec(J.nor, Float32Array), ix = dec(J.ix, Uint16Array);
      if (side < 0) { for (let i = 0; i < pos.length; i += 3) { pos[i] *= -1; nor[i] *= -1; } for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(dec(J.uv, Float32Array), 2));
      const si = dec(J.si, Uint8Array); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Uint16Array.from(si), 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(dec(J.sw, Float32Array), 4)); g.setIndex(new THREE.BufferAttribute(ix, 1));
      return g;
    };
    return { J, map, geo: { L: geo(1), R: geo(-1) } };
  });
  return data;
}

// curl values in radians [knuckle, middle joint, end joint]; spread in radians (+ = fan out);
// thumb: [swing across the palm, press toward the palm side, middle joint, end joint, twist]  (solved by tools/hand_thumb.py)
const all = (c, o = {}) => ({ index: c, middle: c, ring: c, pinky: c, spread: 0, thumb: [0, 0, 0, 0, 0], ...o });
export const HANDS = {
  relaxed: { index: [.22, .34, .18], middle: [.32, .42, .24], ring: [.40, .48, .28], pinky: [.46, .50, .30], spread: 0, thumb: [0.12, 0.121, 0.16, 0.18, 0] },
  open: all([.02, .06, .04], { spread: .06, thumb: [-0.05, 0.028, 0.02, 0.05, 0] }),
  splay: all([-.10, .12, .08], { spread: .16, thumb: [-0.3, -0.028, 0, 0, 0] }),
  blade: all([.02, .05, .03], { spread: -.05, thumb: [0.5, 0.138, 0.3, 0.25, 0] }),
  palm: all([-.16, .30, .30], { spread: -.02, thumb: [0.42, 0.165, 0.45, 0.5, 0] }),        // palm strike: wrist back, fingers hooked
  fist: { index: [1.42, 1.72, 1.05], middle: [1.48, 1.74, 1.08], ring: [1.50, 1.74, 1.08], pinky: [1.52, 1.70, 1.05], spread: -.05, thumb: [.25, .72, 0, 1.17, .66] },
  grip: { index: [1.00, 1.45, .70], middle: [1.10, 1.48, .74], ring: [1.16, 1.48, .74], pinky: [1.22, 1.44, .72], spread: -.02, thumb: [.10, .62, .10, .75, .40] },   // around a hilt / shaft
  loose: { index: [.62, .90, .46], middle: [.74, .98, .50], ring: [.82, 1.02, .52], pinky: [.88, 1.00, .50], spread: 0, thumb: [0.34, 0.253, 0.3, 0.36, 0] },
  point: { index: [.04, .06, .04], middle: [1.40, 1.66, 1.00], ring: [1.46, 1.68, 1.00], pinky: [1.48, 1.62, 1.00], spread: 0, thumb: [.25, .72, 0, 1.17, .66] },
  two: { index: [.04, .05, .03], middle: [.04, .05, .03], ring: [1.44, 1.66, 1.0], pinky: [1.46, 1.60, 1.0], spread: -.05, thumb: [-.20, .32, .80, .50, 0] },        // sword fingers (index + middle)
  claw: all([.10, 1.02, .86], { spread: .12, thumb: [-0.05, 0.187, 0.46, 0.62, 0] }),
  grab: all([.42, .74, .50], { spread: .08, thumb: [0.1, 0.341, 0.34, 0.4, 0] }),          // closing on a shoulder, a collar, a wrist
  pinch: { index: [.96, .84, .34], middle: [.62, .70, .36], ring: [.56, .60, .34], pinky: [.50, .56, .30], spread: .03, thumb: [.40, .74, .06, .10, 0] },
  cup: all([.40, .38, .24], { spread: -.02, thumb: [0.1, 0.165, 0.2, 0.2, 0] }),
};
export function handPose(h) {
  if (!h) return HANDS.relaxed;
  if (typeof h === 'string') return HANDS[h] || HANDS.relaxed;
  if (h.mix) { const [a, b, u] = h.mix; return mixHand(handPose(a), handPose(b), u); }
  return { ...HANDS.relaxed, ...h };
}
const lerp = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
export function mixHand(a, b, u) {
  const o = { spread: a.spread + (b.spread - a.spread) * u, thumb: lerp(a.thumb, b.thumb, u) };
  for (const f of FING) o[f] = lerp(a[f], b[f], u); return o;
}

// hand bone children: 15 finger bones. size = hand length in the parent's units
export function makeHand(H, k, size, material) {
  const side = k === 'L' ? 1 : -1, { J } = H, bones = {}, list = [];
  const at = (n) => new THREE.Vector3(J.joints[n][0] * side, J.joints[n][1], J.joints[n][2]);
  for (const n of J.bones) { const b = new THREE.Bone(); b.name = n + k; bones[n] = b; list.push(b); }
  for (const f of ['thumb', ...FING]) {
    bones.hand.add(bones[f + 1]); bones[f + 1].position.copy(at(f + 1));
    for (const i of [2, 3]) { bones[f + (i - 1)].add(bones[f + i]); bones[f + i].position.copy(at(f + i)).sub(at(f + (i - 1))); }
  }
  // each finger folds about its own side axis
  const axes = {};
  for (const f of ['thumb', ...FING]) {
    const tip = new THREE.Vector3(J.tips[f][0] * side, J.tips[f][1], J.tips[f][2]), dir = tip.sub(at(f + 1)).normalize();
    const dor = new THREE.Vector3(J.dorsal[f][0] * side, J.dorsal[f][1], J.dorsal[f][2]);
    axes[f] = { flex: new THREE.Vector3().crossVectors(dor, dir).normalize(), dor: dor.normalize(), dir };
  }
  const mesh = new THREE.SkinnedMesh(H.geo[k], material);
  mesh.add(bones.hand); mesh.bind(new THREE.Skeleton(list)); mesh.frustumCulled = false;
  const g = new THREE.Group(); g.scale.setScalar(size); g.add(mesh);
  const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  g.userData = { mesh, bones, side,
    set(p) {
      g.userData.pose = p;
      FING.forEach((f, i) => {
        const c = p[f], A = axes[f], fan = (1.5 - i) / 1.5 * p.spread * side;
        // fists close toward the base of the thumb: fold axes converge a little as the knuckle bends
        const conv = (i - 1) * .10 * Math.min(1, c[0] / 1.4) * side;
        bones[f + 1].quaternion.copy(q1.setFromAxisAngle(A.dor, -fan * side)).multiply(q2.setFromAxisAngle(A.flex, c[0]));
        if (conv) bones[f + 1].quaternion.premultiply(q1.setFromAxisAngle(Y, -conv));
        bones[f + 2].quaternion.setFromAxisAngle(A.flex, c[1]); bones[f + 3].quaternion.setFromAxisAngle(A.flex, c[2]);
      });
      const t = p.thumb, A = axes.thumb;
      // thumb: swing across the palm (about the forearm axis), press toward the palm, then its two joints
      bones.thumb1.quaternion.copy(q1.setFromAxisAngle(Y, t[0] * side)).multiply(q2.setFromAxisAngle(A.flex, t[1])).multiply(q2.setFromAxisAngle(A.dir, (t[4] || 0) * side));
      bones.thumb2.quaternion.setFromAxisAngle(A.flex, t[2]); bones.thumb3.quaternion.setFromAxisAngle(A.flex, t[3]);
    } };
  g.userData.set(HANDS.relaxed);
  return g;
}
