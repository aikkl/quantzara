// Builds one manhwa panel (its own scene and camera) from a panel spec.
import * as THREE from 'three';
import { makeEnv } from './toon.js';
import { SETS, glow, particles } from './sets.js';
import { buildCharacter } from './character.js';
import { spec as castSpec } from './cast.js';
import { buildLive } from './live.js';

export function buildPanel(P) {
  if (P.live) return buildLive(P);
  const scene = new THREE.Scene();
  const env = makeEnv(P);
  const c = P.cam || {};
  const camera = new THREE.PerspectiveCamera(c.fov || 35, 1, 0.1, 2000);
  camera.position.set(...(c.pos || [0, 1.6, 6]));
  const look = new THREE.Vector3(...(c.look || [0, 1.4, 0]));
  camera.lookAt(look);
  if (c.roll) camera.rotation.z += c.roll;
  const anims = [];
  const ctx = { scene, env, camera, anim: (f) => anims.push(f) };
  if (P.bgColor) scene.background = new THREE.Color(P.bgColor);
  if (P.sky) SETS.sky(ctx, P.sky);
  for (const [name, o] of (P.set || [])) {
    if (!SETS[name]) { console.warn('no set', name); continue; }
    SETS[name](ctx, o || {});
  }
  const chars = [];
  for (const ch of (P.chars || [])) {
    const s = castSpec(ch.who, ch.over || {});
    const m = buildCharacter(env, s, { pose: ch.pose, poseX: ch.poseX, expr: ch.expr, props: ch.props, headTurn: ch.headTurn, headTilt: ch.headTilt });
    m.position.set(...(ch.at || [0, 0, 0]));
    m.rotation.y = ch.rot || 0;
    if (ch.scale) m.scale.setScalar(ch.scale);
    if (ch.silhouette) m.traverse(o => { if (o.material?.uniforms?.uColor) { o.material.uniforms.uColor.value.set(ch.silhouette); o.material.uniforms.uFlat && (o.material.uniforms.uFlat.value = 1); } });
    scene.add(m); chars.push(m);
    if (ch.aura) glow(ctx, { at: [ch.at?.[0] || 0, 1.2, ch.at?.[2] || 0], size: 4, color: ch.aura, pulse: true });
  }
  if (P.build) P.build(ctx, THREE);
  for (const p of (P.particles || [])) particles(ctx, p);
  for (const g of (P.glows || [])) glow(ctx, g);
  // idle breathing + camera drift
  const base = camera.position.clone();
  const drift = c.drift ?? 0.04;
  const push = c.push ?? 0;
  const dir = look.clone().sub(base).normalize();
  const update = (t, scrollK) => {
    for (const f of anims) f(t);
    for (const ch of chars) {
      const u = ch.userData; if (!u.torso) continue;
      u.torso.scale.y = 1 + Math.sin(t * 1.6 + u.sway) * 0.008;
      u.headG.rotation.z = Math.sin(t * 0.7 + u.sway) * 0.015;
    }
    const dist = base.distanceTo(look);
    camera.position.copy(base)
      .addScaledVector(dir, push * dist * (0.5 - scrollK))
      .add(new THREE.Vector3(Math.sin(t * 0.25) * drift * dist * 0.05, (scrollK - 0.5) * drift * dist * 0.12 + Math.cos(t * 0.21) * drift * dist * 0.03, 0));
    camera.lookAt(look);
    if (c.roll) camera.rotation.z += c.roll;
  };
  const dispose = () => {
    scene.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose());
    });
  };
  return { scene, camera, env, update, dispose, chars };
}
