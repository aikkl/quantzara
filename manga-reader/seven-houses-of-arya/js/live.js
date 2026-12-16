// "Live" panel: a painted manhwa panel (e.g. the Kling repaint of a three.js layout) shown as a
// depth-displaced surface. Depth and character mask come from the original three.js layout render,
// so the painting gets real parallax, character breathing and 3D particles in front.
import * as THREE from 'three';
import { glow, particles } from './sets.js';

const loader = new THREE.TextureLoader();
const vert = `
  uniform sampler2D uDepth; uniform sampler2D uMask; uniform float uStrength; uniform float uTime; uniform float uBreath;
  varying vec2 vUv; varying float vMask;
  void main(){
    vUv = uv;
    float d = texture2D(uDepth, uv).r;
    float m = texture2D(uMask, uv).r;
    vMask = m;
    vec3 p = position;
    p.z += d * uStrength;
    // gentle breathing on the characters: a slow rise and swell, stronger toward the top of the figure
    p.y += m * sin(uTime * 1.7) * uBreath;
    p.x += m * sin(uTime * 0.9 + uv.y * 6.0) * uBreath * 0.35;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;
const frag = `
  uniform sampler2D uMap; uniform float uRim; uniform vec3 uRimColor; uniform float uTime;
  varying vec2 vUv; varying float vMask;
  void main(){
    vec4 c = texture2D(uMap, vUv);
    // faint living light sweep over the characters
    c.rgb += uRimColor * vMask * uRim * (0.5 + 0.5 * sin(uTime * 1.3 + vUv.x * 4.0));
    gl_FragColor = c;
    #include <colorspace_fragment>
  }`;

export function buildLive(P) {
  const L = P.live;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(L.bg || '#000');
  const aspect = 1 / (P.h || 1.2);
  const camera = new THREE.PerspectiveCamera(30, aspect, 0.1, 100);
  const H = 2, W = H * aspect;
  const dist = (H / 2) / Math.tan(THREE.MathUtils.degToRad(15));
  const map = loader.load(L.image); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const depth = loader.load(L.depth);
  const mask = loader.load(L.mask);
  const u = { uMap: { value: map }, uDepth: { value: depth }, uMask: { value: mask }, uStrength: { value: L.strength ?? 0.45 },
    uTime: { value: 0 }, uBreath: { value: L.breath ?? 0.004 }, uRim: { value: L.rim ?? 0.05 }, uRimColor: { value: new THREE.Color(L.rimColor || '#ffd0a0') } };
  // overscan so the parallax never shows the edge
  const os = 1.08;
  const geo = new THREE.PlaneGeometry(W * os, H * os, 320, Math.round(320 / aspect));
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: vert, fragmentShader: frag }));
  scene.add(mesh);
  camera.position.set(0, 0, dist * 1.0 + 0.2);
  camera.lookAt(0, 0, 0);
  const env = { uPR: { value: 1 } };
  const ctx = { scene, env, camera, anim: () => {} };
  const anims = [];
  ctx.anim = (f) => anims.push(f);
  for (const p of (P.particles || [])) particles(ctx, p);
  for (const g of (P.glows || [])) glow(ctx, g);
  const base = camera.position.clone();
  const amp = L.parallax ?? 0.09;
  const update = (t, k) => {
    u.uTime.value = t;
    for (const f of anims) f(t);
    // slow orbit + scroll-linked tilt = the "camera" moving through the painting
    camera.position.set(base.x + Math.sin(t * 0.35) * amp, base.y + (k - 0.5) * amp * 1.6 + Math.cos(t * 0.27) * amp * 0.4, base.z - (L.push ?? 0.15) * (k - 0.5));
    camera.lookAt(0, 0, L.focus ?? 0.15);
  };
  const dispose = () => { geo.dispose(); mesh.material.dispose(); map.dispose(); depth.dispose(); mask.dispose(); };
  return { scene, camera, env, update, dispose, chars: [] };
}
