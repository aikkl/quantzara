// Characters: a body, its own high-detail head, and two jointed hands on one skeleton (built offline by tools/build_char.py).
// setPose() takes the POSES table (character.js): lArm/rArm [x,y,z] from a hanging arm (negative x = forward), lElbow/rElbow
// (negative = bent), lLeg/rLeg, lKnee/rKnee, torso, head, plus: hips [x,y,z], lHand/rHand (names in hand.js), lWrist/rWrist
// [fold toward palm, toward thumb, twist], lFoot/rFoot, lSh/rSh (shrug), reach {l|r: {to:[x,y,z] world, pole:[x,y,z]}}.
import * as THREE from 'three';
import { POSES } from './character.js';
import { makeHand, handPose, mixHand } from './hand.js';

const cache = new Map();
export function loadModel(url, v) {   // url: chars/NAME.glb (kept for callers) -> chars/NAME.rig.json + NAME.bin; v = build stamp from chars/index.json
  const base = url.replace(/\.glb$/, ''), qs = typeof v === 'number' ? '?v=' + v : '';
  if (!cache.has(base)) cache.set(base, Promise.all([
    fetch(`${base}.rig.json${qs}`).then((r) => r.json()), fetch(`${base}.bin${qs}`).then((r) => r.arrayBuffer()),
  ]).then(([J, buf]) => ({ J, H: J.H, geo: { body: unpack(J.mesh.body, buf, J, false), head: unpack(J.mesh.head, buf, J, true) } })));
  return cache.get(base);
}

function unpack(m, buf, J, isHead) {
  const g = new THREE.BufferGeometry(), n = m.n, q = new Uint16Array(buf, m.pos, n * 4), pos = new Float32Array(n * 3);
  const uF = new Float32Array(n * 2), uS = new Float32Array(n * 2), uB = new Float32Array(n * 2), B = m.box, R = m.rects;
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) pos[i * 3 + k] = m.lo[k] + (q[i * 4 + k] / 65535) * (m.hi[k] - m.lo[k]);
    // where each drawn view shows this point (image y runs down, the texture is flipped: v = 1 - y)
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], t = Math.min((B.y[1] - y) / (B.y[1] - B.y[0]), m.tmax ?? 9);
    const put = (a, r, u) => { a[i * 2] = r[0] + u * (r[2] - r[0]); a[i * 2 + 1] = 1 - (r[1] + t * (r[3] - r[1])); };
    put(uF, R.front, (x - B.front[0]) / (B.front[1] - B.front[0]));
    put(uS, R.side, 1 - (z - B.side[0]) / (B.side[1] - B.side[0]));
    put(uB, R.back, 1 - (x - B.back[0]) / (B.back[1] - B.back[0]));
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const nr = new Int8Array(buf, m.nor, n * 4), nf = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) nf[i * 3 + k] = nr[i * 4 + k] / 127;
  g.setAttribute('normal', new THREE.BufferAttribute(nf, 3));
  g.setAttribute('uvF', new THREE.BufferAttribute(uF, 2)); g.setAttribute('uvS', new THREE.BufferAttribute(uS, 2)); g.setAttribute('uvB', new THREE.BufferAttribute(uB, 2));
  g.setAttribute('pw', new THREE.BufferAttribute(new Uint8Array(buf, m.pw, n * 4), 4, true));
  g.setAttribute('fill', new THREE.BufferAttribute(new Uint8Array(buf, m.fill, n * 4), 4, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(new Uint8Array(buf, m.si, n * 4)), 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(buf, m.sw, n * 4), 4, true));
  const sw = new Float32Array(n), seg = (a, b, x, y, z) => { const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], t = Math.max(0, Math.min(1, ((x - a[0]) * ab[0] + (y - a[1]) * ab[1] + (z - a[2]) * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2))); return Math.hypot(x - a[0] - ab[0] * t, y - a[1] - ab[1] * t, z - a[2] - ab[2] * t); };
  const st = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    if (isHead) sw[i] = st(J.joints.head[1] + .06 * J.H, J.joints.head[1] - .05 * J.H, y) * st(.035 * J.H, .075 * J.H, Math.hypot(x - J.joints.neck[0], z - J.joints.neck[2]));
    else if (y < J.joints.hips[1]) { const s = x >= J.joints.hips[0] ? 'L' : 'R', A = J.joints; sw[i] = st(A.hips[1] - .05 * J.H, .10 * J.H, y) * st(.038 * J.H, .085 * J.H, Math.min(seg(A['thigh' + s], A['shin' + s], x, y, z), seg(A['shin' + s], A['foot' + s], x, y, z), seg(A['foot' + s], A['toe' + s], x, y, z))); }
  }
  g.setAttribute('sway', new THREE.BufferAttribute(sw, 1));
  g.setIndex(new THREE.BufferAttribute(m.ib === 2 ? new Uint16Array(buf, m.ix, m.nf * 3) : new Uint32Array(buf, m.ix, m.nf * 3), 1));
  return g;
}

const PARENT = { spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck' };
for (const k of ['L', 'R']) Object.assign(PARENT, { ['clav' + k]: 'chest', ['upperArm' + k]: 'clav' + k, ['foreArm' + k]: 'upperArm' + k, ['hand' + k]: 'foreArm' + k, ['thigh' + k]: 'hips', ['shin' + k]: 'thigh' + k, ['foot' + k]: 'shin' + k });
const DOWN = new THREE.Vector3(0, -1, 0), X = new THREE.Vector3(1, 0, 0), clamp = THREE.MathUtils.clamp;
const Q = () => new THREE.Quaternion(), V = (a) => new THREE.Vector3(...a);

// opts: { height (m), materials: { body, head, hand: {L, R} }, hand (from loadHand), pose, poseX }
export function rigModel(model, opts = {}) {
  const { J, geo, H } = model, bones = {}, list = [];
  for (const n of J.bones) { const b = new THREE.Bone(); b.name = n; bones[n] = b; list.push(b); b.userData.at = V(J.joints[n]); }
  for (const n of J.bones) { const b = bones[n], p = PARENT[n]; if (p) { bones[p].add(b); b.position.copy(b.userData.at).sub(bones[p].userData.at); } else b.position.copy(b.userData.at); }
  const M = opts.materials || {}, mesh = new THREE.SkinnedMesh(geo.body, M.body);
  mesh.add(bones.hips); mesh.bind(new THREE.Skeleton(list));
  const head = new THREE.SkinnedMesh(geo.head, M.head || M.body); head.bind(mesh.skeleton, mesh.bindMatrix); mesh.add(head);
  const bind = {}, hands = {};
  for (const k of ['L', 'R']) {
    const P = (n) => V(J.joints[n + k]), up = P('foreArm').sub(P('upperArm')), fo = P('hand').sub(P('foreArm'));
    const b = { up: up.clone().normalize(), fo: fo.clone().normalize(), lu: up.length(), lf: fo.length() };
    b.qUp = Q().setFromUnitVectors(DOWN, b.up); b.qUpI = b.qUp.clone().invert(); b.hinge = X.clone().applyQuaternion(b.qUp);
    b.straight = Q().setFromUnitVectors(b.fo, b.up);                 // forearm in line with the upper arm
    b.qFo = Q().setFromUnitVectors(DOWN, b.fo); b.el = Math.acos(clamp(-b.up.y, -1, 1)); bind[k] = b;
    const th = P('shin').sub(P('thigh')), sh = P('foot').sub(P('shin'));
    b.leg = { up: th.clone().normalize(), fo: sh.clone().normalize(), lu: th.length(), lf: sh.length(), hinge: X.clone() };
    b.leg.hinge.addScaledVector(b.leg.up, -b.leg.up.x).normalize(); b.leg.straight = Q().setFromUnitVectors(b.leg.fo, b.leg.up);
    if (opts.hand && M.hand) {
      const h = makeHand(opts.hand, k, J.handLen * H, M.hand[k]);
      h.quaternion.copy(b.qFo); bones['hand' + k].add(h); hands[k] = h;
    }
  }
  const root = new THREE.Group(), s = (opts.height || 1.78) / (J.chin / 0.868);   // height counts to the crown, not the topknot or a spear on the back
  mesh.scale.setScalar(s); root.add(mesh);
  root.userData = { mesh, head, hands, bones, H, s, J, bind };
  setPose(root, opts.pose || 'stand', opts.poseX);
  return root;
}

const E = new THREE.Euler(), qa = Q(), qb = Q(), qc = Q(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
const eul = (r, q) => q.setFromEuler(E.set(r[0], r[1], r[2], 'XYZ'));

export function setPose(root, pose, poseX) {
  const U = root.userData, { bones, H, mesh, bind } = U;
  const P = { ...(typeof pose === 'string' ? POSES[pose] || {} : pose), ...(poseX || {}) };
  const torso = P.torso || [0, 0, 0], head = P.head || [0, 0, 0], hips = P.hips || [0, 0, 0];
  eul(hips, bones.hips.quaternion);
  bones.spine.rotation.set(torso[0] * .48, torso[1] * .42, torso[2] * .5); bones.chest.rotation.set(torso[0] * .52, torso[1] * .58, torso[2] * .5);
  bones.neck.rotation.set(head[0] * .42, head[1] * .40, head[2] * .42); bones.head.rotation.set(head[0] * .58, head[1] * .60, head[2] * .58);
  for (const k of ['L', 'R']) {
    const lo = k === 'L' ? 'l' : 'r', side = k === 'L' ? 1 : -1, b = bind[k], mir = (r) => (side > 0 ? r : [r[0], -r[1], -r[2]]);
    // arm: the pose is written from a hanging arm; a raised arm carries the shoulder with it
    const A = eul(mir(P[lo + 'Arm'] || [0, 0, .1]), qa), d = v1.copy(DOWN).applyQuaternion(A), el = Math.acos(clamp(-d.y, -1, 1));
    const lift = (el > b.el ? (el - b.el) * .22 : (el - b.el) * .14) + (P[lo + 'Sh'] || 0), fwd = clamp(d.z, -1, 1) * .20 * Math.min(1, el / 1.2);
    const C = bones['clav' + k].quaternion.setFromEuler(E.set(0, -side * fwd, side * lift));
    bones['upperArm' + k].quaternion.copy(qb.copy(C).invert()).multiply(A).multiply(b.qUpI);
    const bend = P[lo + 'Elbow'] ?? -.12;
    bones['foreArm' + k].quaternion.setFromAxisAngle(b.hinge, bend).multiply(b.straight);
    // wrist in the hand's own frame: -y fingers, +z thumb, palm inward
    const w = P[lo + 'Wrist'] || [0, 0, 0];
    qb.setFromAxisAngle(v2.set(0, 1, 0), -side * w[2]).multiply(qc.setFromEuler(E.set(-w[1], 0, -side * w[0])));
    bones['hand' + k].quaternion.copy(b.qFo).multiply(qb).multiply(qc.copy(b.qFo).invert());
    if (U.hands[k]) U.hands[k].userData.set(typeof P[lo + 'Hand'] === 'object' && P[lo + 'Hand']?.index ? P[lo + 'Hand'] : handPose(P[lo + 'Hand']));
    const leg = mir(P[lo + 'Leg'] || [0, 0, 0]), knee = P[lo + 'Knee'] || 0;
    bones['thigh' + k].rotation.set(leg[0], leg[1], leg[2]); bones['shin' + k].rotation.x = knee;
    // the sole stays flat on the floor unless the pose says otherwise (kneeling toes point back)
    bones['foot' + k].rotation.x = P[lo + 'Foot'] ?? (P.lie || P.kneel ? (knee > 1.2 ? .75 : 0) : clamp(-(leg[0] + knee + hips[0]), -.75, .6));
  }
  bones.hips.position.y = bones.hips.userData.at.y; mesh.rotation.set(0, 0, 0); mesh.position.set(0, 0, 0);
  if (P.sit) bones.hips.position.y -= .24 * H;
  if (P.kneel) bones.hips.position.y -= .255 * H;   // the back knee and shin rest on the ground
  if (P.lie) { mesh.rotation.x = -Math.PI / 2; mesh.position.y = .12; }
  if (P.reach) for (const [lo, r] of Object.entries(P.reach)) if (r) {
    if (!r.on) { reach(root, lo.toUpperCase(), r.to, r.pole, r.mix ?? 1); continue; }
    // on: one of this figure's own bones; off / pole in the body's own frame (x = its left, y = up the body, z = forward), off in body heights
    root.updateMatrixWorld(true);
    const mq = (r.rel ? bones[r.on] : mesh).getWorldQuaternion(Q()), s = mesh.getWorldScale(v2).y * H, o = r.off || [0, 0, 0];   // rel: in the bone's own turned frame
    const to = bones[r.on].getWorldPosition(new THREE.Vector3()).add(v1.set(o[0], o[1], o[2]).multiplyScalar(s).applyQuaternion(mq));
    reach(root, lo.toUpperCase(), to.toArray(), r.pole ? v1.set(...r.pole).applyQuaternion(mq).toArray() : null, r.mix ?? 1);
  }
}

// two-bone chain (arm or leg): put its end at a world point; the middle joint falls toward the pole
const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), m3 = new THREE.Matrix4();
const basis = (u, h, M) => { const y = u.clone().negate(); return M.makeBasis(h, y, new THREE.Vector3().crossVectors(h, y)); };
function solve2(parent, up, fo, c, T, pw, sign, mix) {   // T, pw in the parent's frame; sign -1 = elbow, +1 = knee
  const L = clamp(T.length(), Math.abs(c.lu - c.lf) * 1.02 + 1e-4, (c.lu + c.lf) * .998), dir = T.normalize();
  const a = Math.acos(clamp((c.lu * c.lu + L * L - c.lf * c.lf) / (2 * c.lu * L), -1, 1)), per = pw.addScaledVector(dir, -pw.dot(dir)).normalize();
  const uDir = dir.clone().multiplyScalar(Math.cos(a)).addScaledVector(per, Math.sin(a)), fDir = dir.clone().multiplyScalar(L).addScaledVector(uDir, -c.lu).normalize();
  const n = new THREE.Vector3().crossVectors(fDir, uDir).multiplyScalar(-sign); if (n.lengthSq() < 1e-8) n.copy(X); n.normalize();
  const want = Q().setFromRotationMatrix(basis(uDir, n, m2)).multiply(Q().setFromRotationMatrix(basis(c.up, c.hinge, m3)).invert());
  const wf = Q().setFromAxisAngle(c.hinge, sign * Math.acos(clamp(uDir.dot(fDir), -1, 1))).multiply(c.straight);
  if (mix >= 1) { up.quaternion.copy(want); fo.quaternion.copy(wf); } else { up.quaternion.slerp(want, mix); fo.quaternion.slerp(wf, mix); }
}
export function reach(root, k, to, pole, mix = 1) {      // wrist to a world point; default elbow: down, out and a little back
  const { bones, bind } = root.userData, side = k === 'L' ? 1 : -1, P = bones['clav' + k], up = bones['upperArm' + k];
  root.updateMatrixWorld(true);
  const T = new THREE.Vector3(...to).applyMatrix4(m1.copy(P.matrixWorld).invert()).sub(up.position), q = P.getWorldQuaternion(Q()).invert();
  const pw = (pole ? new THREE.Vector3(...pole) : new THREE.Vector3(side * .55, -1, -.35).applyQuaternion(root.getWorldQuaternion(Q()))).applyQuaternion(q);
  solve2(P, up, bones['foreArm' + k], bind[k], T, pw, -1, mix);
}
export function reachLeg(root, k, to, knee, mix = 1) {   // ankle to a world point; knee = world direction the knee points
  const { bones, bind } = root.userData, up = bones['thigh' + k]; bones.hips.updateWorldMatrix(true, true);
  const T = new THREE.Vector3(...to).applyMatrix4(m1.copy(bones.hips.matrixWorld).invert()).sub(up.position);
  solve2(bones.hips, up, bones['shin' + k], bind[k].leg, T, new THREE.Vector3(...knee).applyQuaternion(bones.hips.getWorldQuaternion(Q()).invert()), 1, mix);
}

// a pose frozen as bone rotations: motion.js blends these, so limbs swing along arcs instead of sliding between angles
export function capture(root) {
  const { bones, mesh, hands } = root.userData, q = {}; for (const n in bones) q[n] = bones[n].quaternion.clone();
  return { q, hips: bones.hips.position.clone(), mq: mesh.quaternion.clone(), mp: mesh.position.clone(), hand: { L: hands.L?.userData.pose, R: hands.R?.userData.pose } };
}
export function restore(root, C) {
  const { bones, mesh, hands } = root.userData; for (const n in C.q) bones[n].quaternion.copy(C.q[n]);
  bones.hips.position.copy(C.hips); mesh.quaternion.copy(C.mq); mesh.position.copy(C.mp); for (const k of ['L', 'R']) if (C.hand[k]) hands[k].userData.set(C.hand[k]);
}
export { handPose, mixHand };
