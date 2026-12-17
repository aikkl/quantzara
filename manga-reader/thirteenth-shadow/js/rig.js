// Auto-rig for Hunyuan3D character models (A-pose, facing +z, feet at the bottom).
// Fits a human skeleton from proportions + the mesh's hand tips, computes skin weights by distance to bone segments,
// and poses the model with the same POSES table the procedural characters use.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { POSES } from './character.js';

const loader = new GLTFLoader();
const cache = new Map();

function segDist(p, a, b) {
  const ab = b.clone().sub(a), ap = p.clone().sub(a);
  const t = THREE.MathUtils.clamp(ap.dot(ab) / ab.lengthSq(), 0, 1);
  return ap.sub(ab.multiplyScalar(t)).length();
}

// Load once, keep the geometry; every rigModel call clones it.
export async function loadModel(url) {
  if (!cache.has(url)) cache.set(url, loader.loadAsync(url).then((g) => {
    let geo = null;
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => { if (o.isMesh && !geo) { geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); } });
    if (!geo.attributes.normal) geo.computeVertexNormals();
    return prepare(geo);
  }));
  return cache.get(url);
}

function prepare(geo) {
  geo.computeBoundingBox();
  const bb = geo.boundingBox, H = bb.max.y - bb.min.y;
  geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  const pos = geo.attributes.position, n = pos.count, v = new THREE.Vector3();
  // hand tips: the furthest-out vertices on each side between hip and shoulder height
  const tip = { 1: new THREE.Vector3(), [-1]: new THREE.Vector3() };
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i);
    if (v.y < 0.38 * H || v.y > 0.8 * H) continue;
    const s = v.x > 0 ? 1 : -1;
    if (Math.abs(v.x) > Math.abs(tip[s].x)) tip[s].copy(v);
  }
  const J = {};                                 // joints in model space
  const y = (f) => f * H;
  J.hips = new THREE.Vector3(0, y(0.52), 0);
  J.spine = new THREE.Vector3(0, y(0.62), 0);
  J.chest = new THREE.Vector3(0, y(0.73), 0);
  J.neck = new THREE.Vector3(0, y(0.835), 0);
  J.head = new THREE.Vector3(0, y(0.875), 0);
  J.top = new THREE.Vector3(0, y(1.0), 0);
  for (const s of [1, -1]) {
    const k = s > 0 ? 'L' : 'R';
    J['shoulder' + k] = new THREE.Vector3(s * y(0.105), y(0.815), 0);
    const sh = J['shoulder' + k], t = tip[s].clone();
    if (t.lengthSq() === 0) t.set(s * y(0.3), y(0.5), 0);
    J['elbow' + k] = sh.clone().lerp(t, 0.43);
    J['wrist' + k] = sh.clone().lerp(t, 0.82);
    J['hand' + k] = t;
    J['hip' + k] = new THREE.Vector3(s * y(0.055), y(0.5), 0);
    J['knee' + k] = new THREE.Vector3(s * y(0.06), y(0.28), y(0.01));
    J['ankle' + k] = new THREE.Vector3(s * y(0.062), y(0.045), -y(0.01));
    J['toe' + k] = new THREE.Vector3(s * y(0.065), 0, y(0.07));
  }
  // bones as segments [name, from, to, side]
  const S = [
    ['hips', 'hips', 'spine', 0], ['spine', 'spine', 'chest', 0], ['chest', 'chest', 'neck', 0],
    ['neck', 'neck', 'head', 0], ['head', 'head', 'top', 0],
  ];
  for (const k of ['L', 'R']) {
    const s = k === 'L' ? 1 : -1;
    S.push(['upperArm' + k, 'shoulder' + k, 'elbow' + k, s], ['foreArm' + k, 'elbow' + k, 'wrist' + k, s],
      ['hand' + k, 'wrist' + k, 'hand' + k, s], ['thigh' + k, 'hip' + k, 'knee' + k, s],
      ['shin' + k, 'knee' + k, 'ankle' + k, s], ['foot' + k, 'ankle' + k, 'toe' + k, s]);
  }
  // skin weights: inverse distance^4 to each segment, top 4, limbs only on their own side
  const idx = new Uint16Array(n * 4), wts = new Float32Array(n * 4), d = new Float32Array(S.length);
  const mid = 0.02 * H;
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i);
    for (let b = 0; b < S.length; b++) {
      const [name, a, c, side] = S[b];
      if (side && v.x * side < -mid) { d[b] = Infinity; continue; }
      let dist = segDist(v, J[a], J[c]);
      if (name.startsWith('thigh') || name.startsWith('shin') || name.startsWith('foot')) {
        if (v.y > J.hips.y + 0.02 * H) dist *= 3;          // keep the torso off the legs
      }
      if (name.startsWith('upperArm') && v.y < J.chest.y && Math.abs(v.x) < Math.abs(J['shoulder' + (side > 0 ? 'L' : 'R')].x)) dist *= 2.5;
      d[b] = dist;
    }
    const order = [...d.keys()].sort((p, q) => d[p] - d[q]).slice(0, 4);
    let sum = 0;
    const w = order.map((b) => { const x = 1 / Math.pow(d[b] + 0.01 * H, 4); sum += x; return x; });
    for (let j = 0; j < 4; j++) { idx[i * 4 + j] = order[j]; wts[i * 4 + j] = w[j] / sum; }
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wts, 4));
  return { geo, H, J, S };
}

const parentOf = {
  spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck',
  upperArmL: 'chest', foreArmL: 'upperArmL', handL: 'foreArmL', upperArmR: 'chest', foreArmR: 'upperArmR', handR: 'foreArmR',
  thighL: 'hips', shinL: 'thighL', footL: 'shinL', thighR: 'hips', shinR: 'thighR', footR: 'shinR',
};

// Build a posable SkinnedMesh. opts: { height (m), material, pose, poseX }
export function rigModel(model, opts = {}) {
  const { geo, H, J, S } = model;
  const bones = {}, list = [];
  for (const [name, a] of S) { const b = new THREE.Bone(); b.name = name; bones[name] = b; list.push(b); b.userData.at = J[a]; }
  for (const [name] of S) {
    const b = bones[name], p = parentOf[name];
    if (p) { bones[p].add(b); b.position.copy(b.userData.at).sub(bones[p].userData.at); }
    else b.position.copy(b.userData.at);
  }
  const mat = opts.material || new THREE.MeshToonMaterial({ vertexColors: true });
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.add(bones.hips);
  mesh.bind(new THREE.Skeleton(list));
  // bind rotations: the A-pose arm angle, so POSES (written for hanging arms) map directly
  const aAngle = {};
  for (const k of ['L', 'R']) {
    const dir = J['wrist' + k].clone().sub(J['shoulder' + k]).normalize();
    aAngle[k] = Math.atan2(Math.abs(dir.x), -dir.y);          // 0 = hanging straight down
  }
  const root = new THREE.Group();
  const s = (opts.height || 1.78) / H;
  mesh.scale.setScalar(s);
  root.add(mesh);
  root.userData = { mesh, bones, H, s, aAngle };
  setPose(root, opts.pose || 'stand', opts.poseX);
  return root;
}

// POSES use: lArm/rArm [x,y,z] shoulder rotation from hanging, lElbow/rElbow, lLeg/rLeg, lKnee/rKnee, torso, head,
// plus flags sit / kneel / lie.  The bind pose has the arms at the A angle, so a bone's posed local rotation is
// (pose rotation) * inverse(bind rotation) applied as a delta.
export function setPose(root, pose, poseX) {
  const { bones, H, aAngle, mesh } = root.userData;
  const P = { ...(typeof pose === 'string' ? POSES[pose] || {} : pose), ...(poseX || {}) };
  for (const b of Object.values(bones)) b.rotation.set(0, 0, 0);
  const q = (r) => new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2]));
  const torso = P.torso || [0, 0, 0];
  bones.spine.rotation.set(torso[0] * 0.5, torso[1] * 0.5, torso[2] * 0.5);
  bones.chest.rotation.set(torso[0] * 0.5, torso[1] * 0.5, torso[2] * 0.5);
  const head = P.head || [0, 0, 0];
  bones.neck.rotation.set(head[0] * 0.4, head[1] * 0.4, head[2] * 0.4);
  bones.head.rotation.set(head[0] * 0.6, head[1] * 0.6, head[2] * 0.6);
  for (const k of ['L', 'R']) {
    const side = k === 'L' ? 1 : -1, mir = (r) => (side > 0 ? r : [r[0], -r[1], -r[2]]);
    const arm = mir(P[(k === 'L' ? 'l' : 'r') + 'Arm'] || [0, 0, 0.1]);
    const bind = q([0, 0, side * aAngle[k]]);
    bones['upperArm' + k].quaternion.copy(q(arm)).multiply(bind.invert());
    bones['foreArm' + k].rotation.x = P[(k === 'L' ? 'l' : 'r') + 'Elbow'] ?? -0.12;
    const leg = mir(P[(k === 'L' ? 'l' : 'r') + 'Leg'] || [0, 0, 0]);
    bones['thigh' + k].rotation.set(leg[0], leg[1], leg[2]);
    bones['shin' + k].rotation.x = P[(k === 'L' ? 'l' : 'r') + 'Knee'] || 0;
  }
  // POSES rotate the procedural limbs with negative x = forward; Hunyuan models face +z the same way.
  bones.hips.position.y = root.userData.mesh ? bones.hips.userData.at.y : 0;
  mesh.rotation.set(0, 0, 0); mesh.position.set(0, 0, 0);
  const sc = root.userData.s, hipsY = bones.hips.userData.at.y;
  if (P.sit) bones.hips.position.y = hipsY - 0.24 * H;
  if (P.kneel) bones.hips.position.y = hipsY - 0.2 * H;
  if (P.lie) { mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0.12; }
  void sc;
}
