// Motion for action panels: when a panel scrolls into view its fighters move, then hold on the scripted frame.
// P.motion = {
//   loop: seconds (replay forever) | omitted (play once, hold the last key),
//   figs:  { i: [ { t, poseX:{…}, pos:[dx,dy,dz], rotY:deg, ease } ] }      keys relative to the figure's own pose
//   props: { i: [ { t, pos:[dx,dy,dz], rot:[x,y,z] deg, ease } ] }         offsets from the prop's built place
//   follow:{ i: { fig, bone } }                                             prop i rides along with a bone (a spear in a hand)
//   tremble: [ { fig, bones:{ lKnee: amp, … }, freq } ]                     fast shaking (strain), always on
//   fx: [ { type:'shake'|'flash'|'lines', t, amp, decay, color, dir:'radial'|'h', center:[x,y] } ]
// }
// ease: 'snap' (a strike: fast out, hard stop), 'in' (gathering speed), 'out', 'smooth' (default), 'linear'.
// The last key of each track should be the panel's authored still: letters are placed on that frame.
import * as THREE from 'three';
import { setPose } from './rig.js';
import { POSES } from './character.js';

const deg = (d) => (d * Math.PI) / 180;
const EASE = {
  linear: (x) => x,
  smooth: (x) => x * x * (3 - 2 * x),
  in: (x) => x * x * x,
  out: (x) => 1 - (1 - x) ** 3,
  snap: (x) => 1 - (1 - x) ** 6,
};
// rig defaults for a key a pose leaves out (match setPose)
const DEF = (k) => (/Arm$/.test(k) ? [0, 0, 0.1] : /Elbow$/.test(k) ? -0.12 : /Knee$/.test(k) ? 0 : [0, 0, 0]);
const lerpV = (a, b, u) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * u) : a + (b - a) * u);

// which two keys bracket time x, and how far between them (eased by the later key)
function bracket(keys, x) {
  if (x <= keys[0].t) return [keys[0], keys[0], 0];
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1], b = keys[i];
    if (x <= b.t) return [a, b, (EASE[b.ease] || EASE.smooth)((x - a.t) / Math.max(1e-6, b.t - a.t))];
  }
  const z = keys[keys.length - 1]; return [z, z, 0];
}

function lineTex(dir) {
  const W = 1024, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.strokeStyle = '#fff'; g.lineCap = 'round';
  if (dir === 'h') {   // horizontal speed streaks, thin and broken, thicker toward the top and bottom
    for (let i = 0; i < 70; i++) {
      const y = r() * H, edge = Math.abs(y / H - 0.5) * 2, x0 = r() * W * 0.6, len = W * (0.25 + r() * 0.55);
      g.globalAlpha = 0.25 + edge * 0.6; g.lineWidth = 1 + r() * 2.5 * (0.4 + edge);
      g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + len, y); g.stroke();
    }
  } else {   // radial focus lines: wedges from the frame edge toward an empty centre
    g.translate(W / 2, H / 2);
    for (let i = 0; i < 150; i++) {
      const a = r() * Math.PI * 2, r0 = W * (0.24 + r() * 0.16), r1 = W * 0.75, wd = (0.002 + r() * 0.006);
      g.globalAlpha = 0.35 + r() * 0.5; g.fillStyle = '#fff';
      g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      g.lineTo(Math.cos(a - wd) * r1, Math.sin(a - wd) * r1); g.lineTo(Math.cos(a + wd) * r1, Math.sin(a + wd) * r1); g.closePath(); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// build the motion player for one panel; returns null when the panel has no motion
export function makeMotion(P, { scene, cam, look, list, propObjs, ground }) {
  const M = P.motion;
  if (!M) return null;
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let end = 0;
  const figTracks = [], propTracks = [], follows = [], trembles = M.tremble || [], fx = M.fx || [];

  // figures: each key is the figure's own pose plus the key's poseX; the ground height is solved per key once here
  for (const [k, keys] of Object.entries(M.figs || {})) {
    const o = list[+k]; if (!o || !keys.length) continue;
    const f = o.userData.f, base = { ...(POSES[f.pose] || {}), ...(f.poseX || {}) };
    const basePos = o.position.clone(), baseRot = o.rotation.y;
    const K = keys.map((kk) => ({ ...kk, pose: { ...base, ...(kk.poseX || {}) } }));
    for (const kk of K) {   // feet stay on the ground: settle each key's pose and record its height
      setPose(o, f.pose, kk.pose); o.position.copy(basePos);
      kk.y = f.float || f.pose === 'lie' ? 0 : ground(o, (f.pos || [0, 0, 0])[1] || 0) - basePos.y;
    }
    setPose(o, f.pose, base); o.position.copy(basePos);
    const names = [...new Set(K.flatMap((kk) => Object.keys(kk.pose)))].filter((n) => typeof K[0].pose[n] !== 'boolean' && typeof K[0].pose[n] !== 'string');
    figTracks.push({ o, f, K, base, basePos, baseRot, names });
    end = Math.max(end, K[K.length - 1].t);
  }
  for (const [k, keys] of Object.entries(M.props || {})) {
    const o = propObjs[+k]; if (!o || !keys.length) continue;
    propTracks.push({ o, K: keys, p0: o.position.clone(), r0: o.rotation.clone() });
    end = Math.max(end, keys[keys.length - 1].t);
  }
  for (const [k, F] of Object.entries(M.follow || {})) {
    const o = propObjs[+k], fig = list[F.fig || 0];
    if (!o || !fig || !fig.userData.bones[F.bone]) continue;
    fig.updateMatrixWorld(true);
    follows.push({ o, b: fig.userData.bones[F.bone], p0: o.position.clone(), b0: fig.userData.bones[F.bone].getWorldPosition(new THREE.Vector3()) });
  }
  for (const e of fx) end = Math.max(end, e.t + (e.decay || 0.3) * 3);

  // screen overlays ride on the camera, just past its near plane
  scene.add(cam);
  const D = cam.near * 1.5, overlay = (mat) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); m.position.z = -D; m.renderOrder = 999; m.frustumCulled = false; m.visible = false; cam.add(m); return m; };
  const flash = fx.some((e) => e.type === 'flash') ? overlay(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })) : null;
  const lines = {};
  for (const e of fx) if (e.type === 'lines' && !lines[e.dir || 'radial']) lines[e.dir || 'radial'] = overlay(new THREE.MeshBasicMaterial({ map: lineTex(e.dir || 'radial'), transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
  const fit = () => {
    const h = 2 * D * Math.tan(deg(cam.fov) / 2), w = h * cam.aspect;
    if (flash) flash.scale.set(w, h, 1);
    for (const m of Object.values(lines)) { const s = Math.max(w, h) * 1.15; m.scale.set(s, s, 1); }
  };
  const camPos = cam.position.clone(), camQ = cam.quaternion.clone(), shakeM = 0.012 * Math.max(0.3, camPos.distanceTo(look));   // shake in proportion to the shot
  const tracked = new Set(figTracks.map((T) => T.o)), rest = new Map();
  const tmp = new THREE.Vector3();

  function apply(x, tAbs) {
    for (const T of figTracks) {
      const [a, b, u] = bracket(T.K, x), pose = { ...T.base };
      for (const n of T.names) pose[n] = lerpV(a.pose[n] ?? DEF(n), b.pose[n] ?? DEF(n), u);
      setPose(T.o, T.f.pose, pose);
      const pa = a.pos || [0, 0, 0], pb = b.pos || [0, 0, 0];
      T.o.position.set(T.basePos.x + lerpV(pa[0], pb[0], u), T.basePos.y + lerpV(a.y, b.y, u) + lerpV(pa[1], pb[1], u), T.basePos.z + lerpV(pa[2], pb[2], u));
      T.o.rotation.y = T.baseRot + deg(lerpV(a.rotY || 0, b.rotY || 0, u));
    }
    for (const T of propTracks) {
      const [a, b, u] = bracket(T.K, x), pa = a.pos || [0, 0, 0], pb = b.pos || [0, 0, 0], ra = a.rot || [0, 0, 0], rb = b.rot || [0, 0, 0];
      T.o.position.set(T.p0.x + lerpV(pa[0], pb[0], u), T.p0.y + lerpV(pa[1], pb[1], u), T.p0.z + lerpV(pa[2], pb[2], u));
      T.o.rotation.set(T.r0.x + deg(lerpV(ra[0], rb[0], u)), T.r0.y + deg(lerpV(ra[1], rb[1], u)), T.r0.z + deg(lerpV(ra[2], rb[2], u)));
    }
    // strain: a fast shiver on top of the pose (always on, also at rest)
    for (const R of trembles) {
      const o = list[R.fig || 0]; if (!o) continue;
      const B = o.userData.bones, fq = R.freq || 15;
      for (const [n, amp] of Object.entries(R.bones || {})) {
        const s = Math.sin(tAbs * fq * 6.283 + n.length) * 0.6 + Math.sin(tAbs * fq * 1.7 * 6.283 + 1.3) * 0.4;
        const bn = { lKnee: 'shinL', rKnee: 'shinR', torso: 'spine', head: 'head', lArm: 'upperArmL', rArm: 'upperArmR' }[n] || n;
        if (!B[bn]) continue;
        const key = o.uuid + bn; if (tracked.has(o)) rest.set(key, B[bn].rotation.x); else if (!rest.has(key)) rest.set(key, B[bn].rotation.x);
        B[bn].rotation.x = rest.get(key) + s * amp;
      }
    }
    const ptracked = new Set(propTracks.map((T) => T.o));   // a tracked prop that also follows a bone: its own move plus the bone's
    for (const F of follows) { F.b.getWorldPosition(tmp); tmp.sub(F.b0); if (ptracked.has(F.o)) F.o.position.add(tmp); else F.o.position.copy(F.p0).add(tmp); }
    // camera shake, flash, speed lines
    cam.position.copy(camPos); cam.quaternion.copy(camQ);
    let fl = 0; for (const k in lines) lines[k].material.opacity = 0;
    for (const e of fx) {
      const dt = x - e.t; if (dt < 0) continue;
      const k = Math.exp(-dt / (e.decay || 0.3)) * (e.amp ?? 1);
      if (k < 0.002) continue;
      if (e.type === 'shake') {
        const n = (s) => Math.sin(tAbs * 61 + s) * 0.6 + Math.sin(tAbs * 97 + s * 2) * 0.4;
        cam.position.add(tmp.set(n(1), n(2), n(3) * 0.3).applyQuaternion(camQ).multiplyScalar(k * shakeM));
        cam.rotateZ(n(4) * k * 0.012);
      } else if (e.type === 'flash') fl = Math.max(fl, k);
      else if (e.type === 'lines') { const m = lines[e.dir || 'radial']; m.material.opacity = Math.max(m.material.opacity, Math.min(1, k)); m.material.color.set(e.color || '#ffffff'); if (e.center) m.position.set((e.center[0] - 0.5) * m.scale.x * 0.8, (0.5 - e.center[1]) * m.scale.y * 0.8, -D); }
    }
    if (flash) { flash.material.opacity = fl; flash.visible = fl > 0.003; flash.material.color.set((fx.find((e) => e.type === 'flash') || {}).color || '#ffffff'); }
    for (const k in lines) lines[k].visible = lines[k].material.opacity > 0.003;
  }

  return {
    end,
    fit,
    // lt: seconds since the panel came into view; null = rest on the authored still (used to place the letters)
    update(lt, tAbs) {
      if (lt == null || reduce) { apply(1e6, tAbs); return; }
      const x = M.loop ? lt % M.loop : Math.min(lt, end);
      apply(x, tAbs);
    },
  };
}
