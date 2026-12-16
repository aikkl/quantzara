// Environments and props. Each set is SETS[name](ctx, options).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { inked, toon, flat } from './toon.js';

const rnd = (seed) => { let s = (seed * 9301 + 49297) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const V = (a) => new THREE.Vector3(...a);
const col = (c) => new THREE.Color(c);
const place = (o, at = [0, 0, 0], rot = 0, s = 1) => { o.position.set(...at); o.rotation.y = rot; o.scale.multiplyScalar(s); return o; };

// ---------- textures ----------
const texCache = new Map();
function canvasTex(key, w, h, draw) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  texCache.set(key, t); return t;
}
export function glowTex() {
  return canvasTex('glow', 128, 128, (g, w, h) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, h);
  });
}
function dotTex() {
  return canvasTex('dot', 32, 32, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(16, 16, 7, 12, 0.6, 0, Math.PI * 2); g.fill(); });
}
function emblemTex(seed, fg, bg) {
  return canvasTex('emb' + seed + fg + bg, 256, 512, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.lineWidth = 10; g.strokeRect(14, 14, w - 28, h - 28);
    g.lineWidth = 3; g.strokeRect(26, 26, w - 52, h - 52);
    const R = rnd(seed); g.fillStyle = fg; g.strokeStyle = fg; g.lineCap = 'round';
    if (seed === 99) { // golden sun of Valtheris
      g.beginPath(); g.arc(w / 2, h * 0.42, 46, 0, Math.PI * 2); g.fill();
      g.lineWidth = 9; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * 60, h * 0.42 + Math.sin(a) * 60); g.lineTo(w / 2 + Math.cos(a) * (i % 2 ? 84 : 100), h * 0.42 + Math.sin(a) * (i % 2 ? 84 : 100)); g.stroke(); }
    } else {
      // brush glyph
      for (let i = 0; i < 6; i++) {
        g.lineWidth = 10 + R() * 14;
        const x = 60 + R() * 136, y = 90 + i * 55 + R() * 20;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (R() - 0.5) * 120, y + R() * 40, 60 + R() * 136, y + 20 + R() * 50); g.stroke();
      }
      g.beginPath(); g.arc(w / 2, h * 0.8, 24, 0, Math.PI * 2); g.lineWidth = 8; g.stroke();
    }
    // tattered bottom
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 14; i++) { g.beginPath(); g.moveTo(i * 20, h); g.lineTo(i * 20 + 10, h - 20 - R() * 40); g.lineTo(i * 20 + 20, h); g.fill(); }
  });
}
function cobbleTex() {
  return canvasTex('cobble', 512, 512, (g, w, h) => {
    g.fillStyle = '#4a4440'; g.fillRect(0, 0, w, h);
    const R = rnd(4);
    for (let y = 0; y < h; y += 32) for (let x = -(y % 64 ? 24 : 0); x < w; x += 48) {
      const sh = 70 + R() * 40 | 0;
      g.fillStyle = `rgb(${sh + 8},${sh},${sh - 6})`;
      g.beginPath(); g.ellipse(x + 24, y + 16, 21, 13, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#120f0e'; g.lineWidth = 3; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.2)'; g.lineWidth = 2; g.beginPath(); g.ellipse(x + 22, y + 13, 14, 7, 0, Math.PI, Math.PI * 1.7); g.stroke();
    }
  });
}
function plankTex() {
  return canvasTex('plank', 256, 256, (g, w, h) => {
    g.fillStyle = '#6a4a30'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#5e4028' : '#6e4e32'; g.fillRect(0, i * 32, w, 30); g.fillStyle = '#1a120c'; g.fillRect(0, i * 32 + 30, w, 3); }
    g.strokeStyle = 'rgba(20,12,8,0.5)'; g.lineWidth = 1.5; const R = rnd(8);
    for (let k = 0; k < 60; k++) { const y = R() * h; g.beginPath(); g.moveTo(R() * w, y); g.lineTo(R() * w, y + (R() - 0.5) * 4); g.stroke(); }
  });
}

// ---------- sky ----------
const skyVert = `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`;
const skyFrag = `
  uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uBot; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uSunSize;
  uniform float uClouds; uniform vec3 uCloudCol; uniform vec3 uCloudShade; uniform float uStars; uniform float uTime; uniform vec3 uGrade; uniform float uGradeAmt;
  uniform float uMoon;
  varying vec3 vDir;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
  float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
  float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<5;i++){ v+=a*noise(p); p*=2.03; a*=0.5; } return v; }
  void main(){
    vec3 d = normalize(vDir);
    float e = d.y;
    vec3 c = e > 0.0 ? mix(uMid, uTop, smoothstep(0.0, 0.55, e)) : mix(uMid, uBot, smoothstep(0.0, -0.3, e));
    float sd = max(dot(d, normalize(uSunDir)), 0.0);
    c += uSunCol * (pow(sd, 8.0) * 0.55 + pow(sd, 60.0) * 0.6);
    c = mix(c, vec3(1.0, 0.97, 0.9), smoothstep(1.0 - uSunSize, 1.0 - uSunSize * 0.7, sd) * (1.0 - uMoon));
    if (uMoon > 0.5) { float m = smoothstep(1.0 - uSunSize, 1.0 - uSunSize * 0.8, sd); c = mix(c, vec3(0.92, 0.94, 1.0), m); c += vec3(0.4,0.5,0.7) * pow(sd, 30.0) * 0.5; }
    if (uStars > 0.0 && e > 0.0) {
      vec2 sp = d.xz / (d.y + 0.3) * 160.0; float s = hash(floor(sp));
      float tw = 0.6 + 0.4 * sin(uTime * 2.0 + s * 40.0);
      c += vec3(0.9, 0.95, 1.0) * step(0.985, s) * smoothstep(0.5, 0.0, length(fract(sp) - 0.5)) * uStars * tw * smoothstep(0.0, 0.25, e);
    }
    if (uClouds > 0.0) {
      vec2 p = d.xz / (abs(d.y) + 0.18) * 1.6 + vec2(uTime * 0.01, 0.0);
      float n = fbm(p);
      float band = smoothstep(-0.05, 0.12, e) * smoothstep(0.75, 0.15, e);
      float k = smoothstep(0.62 - uClouds * 0.25, 0.72 - uClouds * 0.25, n) * band;
      // painterly two-tone clouds, lit edge toward the sun
      float lit = smoothstep(0.55, 0.75, fbm(p + normalize(uSunDir.xz) * 0.08) - n + 0.6);
      vec3 cc = mix(uCloudShade, uCloudCol, lit);
      cc += uSunCol * pow(sd, 4.0) * 0.5;
      c = mix(c, cc, k);
    }
    float l = dot(c, vec3(0.299,0.587,0.114));
    c = mix(c, l * uGrade * 1.35, uGradeAmt * 0.7);
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;

function sky(ctx, o) {
  const u = {
    uTop: { value: col(o.top || '#1a2238') }, uMid: { value: col(o.mid || o.horizon || '#c08060') }, uBot: { value: col(o.bot || o.mid || '#2a2026') },
    uSunDir: { value: V(o.sun || [0.2, 0.08, -1]).normalize() }, uSunCol: { value: col(o.sunCol || '#ffb860') }, uSunSize: { value: o.sunSize ?? 0.0012 },
    uClouds: { value: o.clouds ?? 0.5 }, uCloudCol: { value: col(o.cloudCol || '#e8c8a8') }, uCloudShade: { value: col(o.cloudShade || '#5a4050') },
    uStars: { value: o.stars ?? 0 }, uTime: { value: 0 }, uGrade: ctx.env.uGrade, uGradeAmt: ctx.env.uGradeAmt, uMoon: { value: o.moon ? 1 : 0 },
  };
  const m = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({ uniforms: u, vertexShader: skyVert, fragmentShader: skyFrag, side: THREE.BackSide, depthWrite: false }));
  m.renderOrder = -10; m.frustumCulled = false;
  ctx.scene.add(m);
  ctx.anim((t) => { u.uTime.value = t; m.position.copy(ctx.camera.position); });
}

// ---------- terrain ----------
function vnoise(seed) {
  const R = rnd(seed), T = []; for (let i = 0; i < 512; i++) T.push(R());
  const n1 = (x) => { const i = Math.floor(x), f = x - i, a = T[i & 511], b = T[(i + 1) & 511]; const u = f * f * (3 - 2 * f); return a + (b - a) * u; };
  return (x) => { let v = 0, a = 0.5, fq = 1; for (let k = 0; k < 6; k++) { v += a * (1 - Math.abs(n1(x * fq + k * 17.3) * 2 - 1)); a *= 0.5; fq *= 2.1; } return v; };
}
function mountains(ctx, o) {
  // shaded heightfield ridges: toon light/shadow sides, hatching and rim; fog separates the layers
  const layers = o.layers || 4, near = col(o.near || '#2a2a36'), far = col(o.far || '#8a8aa0');
  for (let i = 0; i < layers; i++) {
    const t = i / Math.max(1, layers - 1);
    const c = far.clone().lerp(near, t);
    const dist = (o.dist || 420) - t * (o.span || 260), h = (o.h || 70) * (1 - t * 0.45);
    const W = 1600, D = h * 3, nx = 220, nz = 24, N = vnoise((o.seed || 3) + i * 31);
    const g = new THREE.PlaneGeometry(W, D, nx, nz); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k), z = p.getZ(k);
      const ridgeLine = Math.pow(N(x / (h * 2.2) + 7), o.sharp ?? 2.2) * 1.6;
      const prof = Math.max(0, 1 - Math.abs(z) / (D / 2)); // peak along the centre line
      const jag = N(x / 9 + z / 13 + 3) * 0.12;
      p.setY(k, (ridgeLine * Math.pow(prof, 1.3) + jag * prof) * h - (1 - prof) * h * 0.5);
    }
    g.computeVertexNormals();
    const m = inked(ctx.env, g, '#' + c.getHexString(), { thick: 0.0, outline: false });
    m.position.set(o.x || 0, (o.y ?? -6) - t * 4, -dist);
    ctx.scene.add(m);
  }
}
function ridge(ctx, o) { return mountains(ctx, { ...o, layers: 1, far: o.color, near: o.color }); }
function ground(ctx, o) {
  const g = new THREE.PlaneGeometry(o.size || 600, o.size || 600, 1, 1); g.rotateX(-Math.PI / 2);
  let map = null;
  if (o.tex === 'cobble') { map = cobbleTex().clone(); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set((o.size || 600) / 4, (o.size || 600) / 4); map.needsUpdate = true; }
  if (o.tex === 'plank') { map = plankTex().clone(); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set((o.size || 600) / 3, (o.size || 600) / 3); map.needsUpdate = true; }
  const m = new THREE.Mesh(g, toon(ctx.env, o.color || '#3a4a2a', { map }));
  m.position.y = o.y || 0; ctx.scene.add(m);
  if (o.grass) grass(ctx, { count: o.grass, area: o.grassArea || 40, color: o.grassColor || o.color, at: o.grassAt });
}
function grass(ctx, o) {
  const R = rnd(o.seed || 5), n = o.count || 300, a = o.area || 30;
  const blades = [];
  for (let i = 0; i < n; i++) {
    const h = (o.h || 0.5) * (0.5 + R());
    const g = new THREE.ConeGeometry(0.03 * (o.w || 1), h, 3); g.translate(0, h / 2, 0);
    g.rotateZ((R() - 0.5) * 0.6); g.rotateX((R() - 0.5) * 0.4);
    const at = o.at || [0, 0, 0];
    g.translate(at[0] + (R() - 0.5) * a, at[1], at[2] + (R() - 0.5) * a * (o.depth || 1));
    blades.push(g);
  }
  const m = new THREE.Mesh(mergeGeometries(blades), toon(ctx.env, o.color || '#4a5a2a', { side: THREE.DoubleSide }));
  ctx.scene.add(m);
}
function river(ctx, o) {
  const u = { uTime: { value: 0 }, uCol: { value: col(o.color || '#3a5a70') }, uHi: { value: col(o.hi || '#f0e0b0') }, uGrade: ctx.env.uGrade, uGradeAmt: ctx.env.uGradeAmt };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
    fragmentShader: `uniform float uTime; uniform vec3 uCol; uniform vec3 uHi; uniform vec3 uGrade; uniform float uGradeAmt; varying vec2 vUv;
      float h(float x){ return fract(sin(x*91.3)*437.1); }
      void main(){ float row = floor(vUv.y*60.0); float s = fract(vUv.x*3.0 + h(row)*7.0 - uTime*0.05*(0.5+h(row)));
        float glint = step(0.93, s) * step(0.5, h(row+3.0)); vec3 c = mix(uCol, uHi, glint*0.85);
        c = mix(c, uCol*0.6, smoothstep(0.35,0.5,abs(vUv.y-0.5)));
        float l=dot(c,vec3(0.299,0.587,0.114)); c=mix(c,l*uGrade*1.35,uGradeAmt); gl_FragColor=vec4(c,1.0);
        #include <colorspace_fragment>
      }` });
  const g = new THREE.PlaneGeometry(o.len || 300, o.width || 8, 1, 1); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, mat); m.position.set(...(o.at || [0, 0.02, 0])); m.rotation.y = o.rot || 0; ctx.scene.add(m);
  ctx.anim((t) => u.uTime.value = t);
  // stone banks
  const R = rnd(3); const stones = [];
  for (let i = 0; i < (o.stones ?? 60); i++) { const s = new THREE.DodecahedronGeometry(0.4 + R() * 0.4, 0); s.scale(1, 0.5, 1); s.translate((R() - 0.5) * (o.len || 300) * 0.3, 0.1, (R() < 0.5 ? -1 : 1) * (o.width || 8) / 2); stones.push(s); }
  if (stones.length) { const sm = inked(ctx.env, mergeGeometries(stones), '#6a6660', { thick: 0.02 }); sm.position.copy(m.position); sm.rotation.y = m.rotation.y; ctx.scene.add(sm); }
}
function road(ctx, o) {
  const pts = (o.path || [[-10, 0, 20], [0, 0, 0], [10, 0, -40], [0, 0, -120]]).map(V);
  const curve = new THREE.CatmullRomCurve3(pts);
  const N = 80, w = o.width || 4, pos = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const p = curve.getPoint(i / N), t = curve.getTangent(i / N), n = new THREE.Vector3(-t.z, 0, t.x).normalize();
    pos.push(p.x + n.x * w / 2, 0.03, p.z + n.z * w / 2, p.x - n.x * w / 2, 0.03, p.z - n.z * w / 2);
    if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, toon(ctx.env, o.color || '#8a7050', { side: THREE.DoubleSide })); ctx.scene.add(m);
  return curve;
}
function rocks(ctx, o) {
  const R = rnd(o.seed || 9), parts = [];
  for (let i = 0; i < (o.count || 10); i++) {
    const s = (o.size || 1) * (0.4 + R());
    const g = new THREE.DodecahedronGeometry(s, 0); g.scale(1, 0.6 + R() * 0.6, 1); g.rotateY(R() * 6);
    const at = o.at || [0, 0, 0]; g.translate(at[0] + (R() - 0.5) * (o.area || 20), at[1] + s * 0.3, at[2] + (R() - 0.5) * (o.area || 20));
    parts.push(g);
  }
  ctx.scene.add(inked(ctx.env, mergeGeometries(parts), o.color || '#5a5550', { thick: 0.02 }));
}

// ---------- vegetation ----------
function willow(ctx, o) {
  const g = new THREE.Group(), R = rnd(o.seed || 2), s = o.scale || 1;
  const trunkCurve = new THREE.CatmullRomCurve3([V([0, 0, 0]), V([0.4, 2, 0.1]), V([-0.2, 4, 0]), V([0.3, 5.5, 0])]);
  g.add(inked(ctx.env, new THREE.TubeGeometry(trunkCurve, 20, 0.45, 8), o.trunk || '#3a2c22', { thick: 0.03 }));
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2;
    const br = new THREE.CatmullRomCurve3([V([0.2, 4.5, 0]), V([Math.cos(a) * 2, 6.2, Math.sin(a) * 2]), V([Math.cos(a) * 3.6, 6.0, Math.sin(a) * 3.6])]);
    g.add(inked(ctx.env, new THREE.TubeGeometry(br, 10, 0.16, 6), o.trunk || '#3a2c22', { thick: 0.02 }));
  }
  const strands = [];
  for (let i = 0; i < (o.strands || 150); i++) {
    const a = R() * Math.PI * 2, r = 0.5 + R() * 4;
    const top = 6.6 - r * 0.25 + R() * 0.4, len = 2.5 + R() * 3.5;
    const c = new THREE.CylinderGeometry(0.07, 0.02, len, 4, 1); c.translate(Math.cos(a) * r, top - len / 2, Math.sin(a) * r);
    strands.push(c);
  }
  const leaves = inked(ctx.env, mergeGeometries(strands), o.leaf || '#5a7a3a', { thick: 0.012 });
  g.add(leaves);
  ctx.anim((t) => { leaves.rotation.y = Math.sin(t * 0.6) * 0.02; leaves.rotation.z = Math.sin(t * 0.8) * 0.01; });
  ctx.scene.add(place(g, o.at, o.rot || 0, s));
}
function pines(ctx, o) {
  const R = rnd(o.seed || 4), parts = [], trunks = [];
  for (let i = 0; i < (o.count || 60); i++) {
    const at = o.at || [0, 0, 0];
    const x = at[0] + (R() - 0.5) * (o.area || 80), z = at[2] + (R() - 0.5) * (o.depth || o.area || 80);
    if (o.clear && Math.abs(x) < o.clear && Math.abs(z - (o.clearZ || 0)) < o.clear * 2) continue;
    const h = (o.h || 9) * (0.6 + R() * 0.8);
    for (let k = 0; k < 3; k++) { const c = new THREE.ConeGeometry(h * (0.3 - k * 0.07), h * 0.5, 7); c.translate(x, h * (0.35 + k * 0.22), z); parts.push(c); }
    const tr = new THREE.CylinderGeometry(h * 0.03, h * 0.04, h * 0.4, 5); tr.translate(x, h * 0.2, z); trunks.push(tr);
  }
  if (!parts.length) return;
  ctx.scene.add(inked(ctx.env, mergeGeometries(parts), o.color || '#1e2a22', { thick: 0.03 }));
  ctx.scene.add(inked(ctx.env, mergeGeometries(trunks), '#2a2018', { thick: 0.02 }));
}
function bushes(ctx, o) {
  const R = rnd(o.seed || 6), parts = [];
  for (let i = 0; i < (o.count || 20); i++) {
    const at = o.at || [0, 0, 0]; const s = (o.size || 0.7) * (0.5 + R());
    const bx = at[0] + (R() - 0.5) * (o.area || 20), bz = at[2] + (R() - 0.5) * (o.area || 20);
    for (let k = 0; k < 5; k++) { const g = new THREE.IcosahedronGeometry(s * (0.45 + R() * 0.35), 0); g.translate(bx + (R() - 0.5) * s * 1.4, at[1] + s * (0.3 + R() * 0.4), bz + (R() - 0.5) * s * 1.4); parts.push(g); }
  }
  ctx.scene.add(inked(ctx.env, mergeGeometries(parts), o.color || '#2e4a26', { thick: 0.015 }));
}
// ---------- buildings ----------
function house(ctx, o) {
  const g = new THREE.Group(), w = o.w || 6, d = o.d || 5, h = o.h || 3.2;
  const wall = inked(ctx.env, new THREE.BoxGeometry(w, h, d), o.wall || '#7a6650', { thick: 0.025 }); wall.position.y = h / 2; g.add(wall);
  // timber frame lines
  for (const x of [-w / 2 + 0.1, 0, w / 2 - 0.1]) { const b = inked(ctx.env, new THREE.BoxGeometry(0.18, h, 0.05), o.beam || '#3a2a1e', { outline: false }); b.position.set(x, h / 2, d / 2 + 0.03); g.add(b); }
  const hb = inked(ctx.env, new THREE.BoxGeometry(w, 0.18, 0.05), o.beam || '#3a2a1e', { outline: false }); hb.position.set(0, h * 0.62, d / 2 + 0.03); g.add(hb);
  // roof: prism with overhang and slightly upturned look
  const rs = new THREE.Shape(); const rw = d / 2 + 0.9, rh = o.roofH || 2.0;
  rs.moveTo(-rw - 0.3, -0.2); rs.quadraticCurveTo(-rw * 0.6, 0.1, 0, rh); rs.quadraticCurveTo(rw * 0.6, 0.1, rw + 0.3, -0.2); rs.lineTo(rw, 0.1); rs.lineTo(0, rh - 0.25); rs.lineTo(-rw, 0.1); rs.closePath();
  const rg = new THREE.ExtrudeGeometry(rs, { depth: w + 1.4, bevelEnabled: false }); rg.translate(0, 0, -(w + 1.4) / 2); rg.rotateY(Math.PI / 2);
  const roof = inked(ctx.env, rg, o.roof || '#3a3230', { thick: 0.03 }); roof.position.y = h; g.add(roof);
  const roofFill = inked(ctx.env, (() => { const s = new THREE.Shape(); s.moveTo(-rw, 0.1); s.lineTo(0, rh - 0.25); s.lineTo(rw, 0.1); s.closePath(); const e = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); e.translate(0, 0, -w / 2); e.rotateY(Math.PI / 2); return e; })(), o.roof || '#3a3230', { outline: false });
  roofFill.position.y = h; g.add(roofFill);
  // door + windows
  const door = inked(ctx.env, new THREE.BoxGeometry(1.1, 2.0, 0.1), '#2a1c14', { outline: false }); door.position.set(-w * 0.18, 1.0, d / 2 + 0.05); g.add(door);
  const lit = o.lit;
  for (const x of [w * 0.22]) { const win = inked(ctx.env, new THREE.BoxGeometry(1.0, 0.8, 0.1), lit ? '#ffc870' : '#1a1410', { outline: false, emissive: lit ? '#a86a20' : '#000', flat: lit ? 1 : 0 }); win.position.set(x, h * 0.6, d / 2 + 0.05); g.add(win); }
  if (o.porch) { const st = inked(ctx.env, new THREE.BoxGeometry(w, 0.3, 1.2), '#5a4838'); st.position.set(0, 0.15, d / 2 + 0.6); g.add(st); }
  ctx.scene.add(place(g, o.at, o.rot || 0, o.scale || 1));
  return g;
}
function village(ctx, o) {
  const R = rnd(o.seed || 12);
  for (let i = 0; i < (o.count || 6); i++) {
    const at = [(o.at?.[0] || 0) + (R() - 0.5) * (o.area || 40), 0, (o.at?.[2] || 0) + (R() - 0.5) * (o.depth || 20)];
    house(ctx, { at, rot: (R() - 0.5) * 0.6 + (o.rot || 0), w: 5 + R() * 3, d: 4 + R() * 2, h: 2.8 + R(), wall: o.wall || ['#7a6650', '#6a5a48', '#80705a'][i % 3], roof: o.roof || ['#3a3230', '#2e2a2a', '#4a3a30'][i % 3], lit: o.lit });
  }
}
function city(ctx, o) {
  // far fortress city: walls, many roofs, a few towers
  const R = rnd(o.seed || 20), parts = [], roofs = [];
  const at = o.at || [0, 0, -150], n = o.count || 260, area = o.area || 160;
  for (let i = 0; i < n; i++) {
    const x = (R() - 0.5) * area, z = (R() - 0.5) * area * 0.6;
    const w = 3 + R() * 5, h = 2 + R() * 5 + Math.max(0, 30 - Math.hypot(x, z) * 0.4) * 0.25;
    const b = new THREE.BoxGeometry(w, h, w * 0.8); b.translate(x, h / 2, z); parts.push(b);
    const r = new THREE.ConeGeometry(w * 0.85, 1.6, 4); r.rotateY(Math.PI / 4); r.translate(x, h + 0.8, z); roofs.push(r);
  }
  for (let i = 0; i < 7; i++) { // pagoda towers
    const x = (R() - 0.5) * area * 0.7, z = (R() - 0.5) * area * 0.4;
    for (let k = 0; k < 4; k++) { const b = new THREE.BoxGeometry(6 - k, 4, 6 - k); b.translate(x, 2 + k * 5, z); parts.push(b); const r = new THREE.ConeGeometry((6 - k) * 1.05, 1.8, 4); r.rotateY(Math.PI / 4); r.translate(x, 4.9 + k * 5, z); roofs.push(r); }
  }
  // wall ring
  const wallG = new THREE.CylinderGeometry(area * 0.55, area * 0.55, 6, 48, 1, true); wallG.scale(1, 1, 0.6); wallG.translate(0, 3, 0); parts.push(wallG.toNonIndexed());
  const grp = new THREE.Group();
  grp.add(inked(ctx.env, mergeGeometries(parts.map(p => p.index ? p.toNonIndexed() : p)), o.wall || '#6a6058', { thick: 0.05, side: THREE.DoubleSide }));
  grp.add(inked(ctx.env, mergeGeometries(roofs.map(p => p.index ? p.toNonIndexed() : p)), o.roof || '#2a2a30', { thick: 0.05 }));
  ctx.scene.add(place(grp, at, o.rot || 0, o.scale || 1));
}
function stall(ctx, o) {
  const g = new THREE.Group(), w = o.w || 3.2;
  for (const x of [-w / 2, w / 2]) for (const z of [-0.8, 0.8]) { const p = inked(ctx.env, new THREE.CylinderGeometry(0.07, 0.07, 2.6, 6), '#3a2a1e'); p.position.set(x, 1.3, z); g.add(p); }
  const cloth = inked(ctx.env, new THREE.BoxGeometry(w + 0.6, 0.06, 2.2), o.cloth || '#8a6a4a', { thick: 0.015 }); cloth.position.y = 2.6; cloth.rotation.x = 0.18; g.add(cloth);
  const counter = inked(ctx.env, new THREE.BoxGeometry(w, 0.9, 1.0), '#5a3e28', { thick: 0.02 }); counter.position.set(0, 0.45, 0.6); g.add(counter);
  const R = rnd(o.seed || 1), goods = [];
  for (let i = 0; i < 10; i++) { const b = new THREE.CapsuleGeometry(0.11, 0.3, 4, 8); b.rotateZ(Math.PI / 2); b.rotateY(R() * 0.8); b.translate((R() - 0.5) * w * 0.8, 0.98, 0.45 + R() * 0.3); goods.push(b); }
  g.add(inked(ctx.env, mergeGeometries(goods), o.goods || '#b97a3e', { thick: 0.01 }));
  if (o.lantern) { const l = inked(ctx.env, new THREE.CylinderGeometry(0.15, 0.15, 0.35, 8), '#c84030', { emissive: '#6a1a10' }); l.position.set(w / 2, 2.2, 1.0); g.add(l); }
  ctx.scene.add(place(g, o.at, o.rot || 0, o.scale || 1));
}
function fence(ctx, o) {
  const parts = [], n = o.n || 8, gap = o.gap || 0.9;
  for (let i = 0; i < n; i++) {
    const p = new THREE.BoxGeometry(0.22, 1.4, 0.12); p.translate(i * gap, 0.7, 0); parts.push(p.toNonIndexed());
    const tip = new THREE.ConeGeometry(0.16, 0.25, 4); tip.rotateY(Math.PI / 4); tip.translate(i * gap, 1.52, 0); parts.push(tip.toNonIndexed());
  }
  for (const y of [0.45, 1.05]) { const r = new THREE.BoxGeometry(n * gap, 0.12, 0.08); r.translate((n - 1) * gap / 2, y, -0.1); parts.push(r.toNonIndexed()); }
  const m = inked(ctx.env, mergeGeometries(parts), o.color || '#6a4e34', { thick: 0.02 });
  ctx.scene.add(place(m, o.at, o.rot || 0, o.scale || 1));
}
function wallRow(ctx, o) { // two rows of buildings along a street (street runs along z)
  const R = rnd(o.seed || 30);
  for (const side of [-1, 1]) for (let i = 0; i < (o.count || 6); i++) {
    house(ctx, { at: [side * (o.width || 5.5), 0, (o.z0 || 6) - i * 6.5], rot: -side * Math.PI / 2, w: 6, d: 4, h: 3.5 + R() * 2.5, wall: ['#5a5048', '#4a4440', '#62584c'][i % 3], roof: '#2a2626', lit: o.lit && R() < 0.5 });
  }
}
function arena(ctx, o) {
  const g = new THREE.Group(), R = rnd(4);
  const floor = inked(ctx.env, new THREE.CylinderGeometry(22, 22, 0.6, 48), '#8a8070', { thick: 0.03 }); floor.position.y = -0.3; g.add(floor);
  const crowd = [];
  for (let k = 0; k < 8; k++) {
    const r = 26 + k * 3.2, y = 1 + k * 2.2;
    const tier = new THREE.CylinderGeometry(r + 1.6, r + 1.6, 2.2, 64, 1, true); tier.translate(0, y - 1.1, 0);
    g.add(inked(ctx.env, tier, k % 2 ? '#5a5248' : '#4e463e', { side: THREE.DoubleSide, thick: 0.04 }));
    const step = new THREE.RingGeometry(r, r + 3.2, 64); step.rotateX(-Math.PI / 2); step.translate(0, y, 0);
    g.add(new THREE.Mesh(step, toon(ctx.env, '#3e3832')));
    for (let i = 0; i < 150; i++) {
      const a = R() * Math.PI * 2, rr = r + 0.6 + R() * 2;
      const b = new THREE.SphereGeometry(0.42, 5, 4); b.scale(1, 1.5, 1); b.translate(Math.cos(a) * rr, y + 0.7 + R() * 0.2, Math.sin(a) * rr); crowd.push(b);
      const hd = new THREE.SphereGeometry(0.24, 5, 4); hd.translate(Math.cos(a) * rr, y + 1.55, Math.sin(a) * rr); crowd.push(hd);
      if (R() < 0.15) { const arm = new THREE.CylinderGeometry(0.07, 0.07, 0.8, 4); arm.translate(Math.cos(a) * rr + 0.3, y + 2.0, Math.sin(a) * rr); crowd.push(arm); }
    }
  }
  const crowdM = inked(ctx.env, mergeGeometries(crowd.map(c => c.index ? c.toNonIndexed() : c)), o.crowd || '#3a3430', { thick: 0.015 });
  g.add(crowdM);
  ctx.anim((t) => { crowdM.position.y = Math.abs(Math.sin(t * 6)) * 0.06; });
  ctx.scene.add(place(g, o.at, o.rot || 0, o.scale || 1));
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; banner(ctx, { at: [Math.cos(a) * 52, 18, Math.sin(a) * 52], rot: -a - Math.PI / 2, seed: i + 1, w: 3, h: 7, color: ['#8a2a22', '#2a2a30', '#d0c8b0', '#2a4a3a', '#c08030', '#2a3a5a', '#7a6a40'][i % 7], fg: '#e8d8a8' }); }
}
function palace(ctx, o) {
  const g = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 120).rotateX(-Math.PI / 2), toon(ctx.env, o.floor || '#2a2630')); g.add(floor);
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(5, 120).rotateX(-Math.PI / 2), toon(ctx.env, o.carpet || '#6a1a20')); carpet.position.y = 0.02; g.add(carpet);
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) {
    const p = inked(ctx.env, new THREE.CylinderGeometry(0.9, 1.0, 22, 20), o.pillar || '#d8d2c4', { thick: 0.04 }); p.position.set(s * 9, 11, -i * 9); g.add(p);
    const cap = inked(ctx.env, new THREE.BoxGeometry(2.6, 0.8, 2.6), '#c9a040'); cap.position.set(s * 9, 22, -i * 9); g.add(cap);
  }
  const back = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), toon(ctx.env, o.wall || '#1a1820')); back.position.set(0, 20, -70); g.add(back);
  const side = new THREE.Mesh(new THREE.PlaneGeometry(120, 40), toon(ctx.env, o.wall || '#1a1820', { side: THREE.DoubleSide }));
  for (const s of [-1, 1]) { const w = side.clone(); w.rotation.y = s * Math.PI / 2; w.position.set(-s * 16, 20, -40); g.add(w); }
  // throne
  const dais = inked(ctx.env, new THREE.BoxGeometry(10, 1.2, 6), '#3a3440'); dais.position.set(0, 0.6, -58); g.add(dais);
  const throne = new THREE.Group();
  const seat = inked(ctx.env, new THREE.BoxGeometry(2.4, 0.6, 1.8), '#c9a040'); seat.position.y = 0.9; throne.add(seat);
  const backr = inked(ctx.env, new THREE.BoxGeometry(2.0, 3.2, 0.4), '#8a6a30'); backr.position.set(0, 2.4, -0.8); throne.add(backr);
  const sun = inked(ctx.env, new THREE.TorusGeometry(0.5, 0.08, 8, 24), '#ffd870', { emissive: '#5a3a08' }); sun.position.set(0, 3.4, -0.55); throne.add(sun);
  throne.position.set(0, 1.2, -58); g.add(throne);
  // light shafts
  for (let i = 0; i < 4; i++) shaft(ctx, { at: [-6 + i * 4, 18, -20 - i * 10], h: 40, w: 3, rot: 0.3, color: o.shaft || '#ffe8b0', opacity: 0.12, parent: g });
  ctx.scene.add(place(g, o.at, o.rot || 0, o.scale || 1));
}
function shaft(ctx, o) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(o.w || 3, o.h || 30), new THREE.MeshBasicMaterial({ color: o.color || '#fff', transparent: true, opacity: o.opacity ?? 0.15, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.position.set(...(o.at || [0, 10, 0])); m.rotation.z = o.rot || 0.3;
  (o.parent || ctx.scene).add(m);
  ctx.anim((t) => { m.material.opacity = (o.opacity ?? 0.15) * (0.8 + 0.2 * Math.sin(t + m.position.x)); });
}
function roof(ctx, o) { // a rooftop to sit on, viewed from close
  const w = o.w || 10, g = new THREE.Group();
  const s = new THREE.Shape(); s.moveTo(-5, 0); s.lineTo(0, 2.6); s.lineTo(5, 0); s.lineTo(4.6, -0.2); s.lineTo(0, 2.2); s.lineTo(-4.6, -0.2); s.closePath();
  const e = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); e.translate(0, 0, -w / 2);
  const m = inked(ctx.env, e, o.color || '#2a2a32', { thick: 0.03 }); g.add(m);
  // tile lines
  const lines = [];
  for (let i = 0; i < 18; i++) { const b = new THREE.BoxGeometry(0.06, 0.08, 5.6); b.rotateX(0); b.rotateZ(0); const x = -4.6 + i * 0.52; b.translate(0, 0, 0); b.rotateY(0); lines.push(b); }
  ctx.scene.add(place(g, o.at, o.rot || 0, o.scale || 1));
}
function room(ctx, o) { // simple interior: back + side walls, floor planks, shelves
  const g = new THREE.Group(), w = o.w || 10, d = o.d || 8, h = o.h || 4;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), toon(ctx.env, '#ffffff', { map: plankTex() })); g.add(floor);
  const wallMat = toon(ctx.env, o.wall || '#4a3a2c', { side: THREE.DoubleSide, map: plankTex() });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat); back.position.set(0, h / 2, -d / 2); g.add(back);
  for (const s of [-1, 1]) { const sw = new THREE.Mesh(new THREE.PlaneGeometry(d, h), wallMat); sw.rotation.y = s * Math.PI / 2; sw.position.set(-s * w / 2, h / 2, 0); g.add(sw); }
  if (o.shelves) {
    const R = rnd(2), loaves = [];
    for (let k = 0; k < 3; k++) {
      const sh = inked(ctx.env, new THREE.BoxGeometry(w * 0.8, 0.1, 0.6), '#5a3e28'); sh.position.set(0, 0.9 + k * 0.9, -d / 2 + 0.35); g.add(sh);
      for (let i = 0; i < 9; i++) { const b = new THREE.CapsuleGeometry(0.13, 0.35, 4, 8); b.rotateZ(Math.PI / 2); b.translate(-w * 0.35 + i * w * 0.088 + R() * 0.1, 1.08 + k * 0.9, -d / 2 + 0.35); loaves.push(b); }
    }
    g.add(inked(ctx.env, mergeGeometries(loaves), '#b97a3e', { thick: 0.012 }));
  }
  if (o.lamp) { const l = inked(ctx.env, new THREE.CylinderGeometry(0.15, 0.2, 0.4, 6), '#ffcf70', { emissive: '#c07a20', flat: 1 }); l.position.set(...o.lamp); g.add(l); glow(ctx, { at: o.lamp, size: 3, color: '#ffb050', parent: g }); }
  ctx.scene.add(place(g, o.at, o.rot || 0, o.scale || 1));
}

// ---------- props ----------
function banner(ctx, o) {
  const w = o.w || 2, h = o.h || 5, g = new THREE.Group();
  const geo = new THREE.PlaneGeometry(w, h, 10, 16); geo.translate(0, -h / 2, 0);
  const base = geo.attributes.position.array.slice();
  const m = new THREE.Mesh(geo, toon(ctx.env, '#ffffff', { map: emblemTex(o.seed || 1, o.fg || '#d8c080', o.color || '#2a2a30'), side: THREE.DoubleSide, transparent: true }));
  g.add(m);
  const bar = inked(ctx.env, new THREE.CylinderGeometry(0.06, 0.06, w + 0.6, 6), '#c9a040'); bar.rotation.z = Math.PI / 2; g.add(bar);
  if (o.pole) { const p = inked(ctx.env, new THREE.CylinderGeometry(0.07, 0.07, h + 3, 6), '#3a2a1e'); p.position.y = -h / 2 + 1; g.add(p); }
  const ph = (o.seed || 1) * 1.7;
  ctx.anim((t) => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = base[i * 3], y = base[i * 3 + 1];
      const k = -y / h;
      p.setZ(i, Math.sin(t * (o.speed || 2.2) + x * 1.5 + y * 0.9 + ph) * 0.35 * k * (o.wind ?? 1));
      p.setX(i, x + Math.sin(t * 1.3 + y + ph) * 0.08 * k * (o.wind ?? 1));
    }
    p.needsUpdate = true; geo.computeVertexNormals();
  });
  ctx.scene.add(place(g, o.at, o.rot || 0, o.scale || 1));
}
function banners(ctx, o) {
  const cols = ['#7a1e1a', '#d8d0bc', '#1e2a22', '#2a2a30', '#b0602a', '#8a7a40', '#1e2a44'];
  for (let i = 0; i < 7; i++) banner(ctx, { at: [(i - 3) * (o.gap || 7), (o.y || 14) + (i === 3 ? 2 : 0) - Math.abs(i - 3) * 0.6, o.z || 0], seed: i + 1, w: o.w || 2.4, h: (o.h || 6) * (i === 3 ? 1.15 : 1), color: cols[i], fg: '#d8b860', pole: o.pole });
}
function chest(ctx, o) {
  const g = new THREE.Group();
  const box = inked(ctx.env, new THREE.BoxGeometry(1.6, 0.9, 1.0), '#4a3220', { thick: 0.015 }); box.position.y = 0.45; g.add(box);
  const lid = inked(ctx.env, new THREE.CylinderGeometry(0.5, 0.5, 1.6, 16, 1, false, 0, Math.PI), '#4a3220', { thick: 0.015 }); lid.rotation.z = Math.PI / 2; lid.rotation.y = Math.PI / 2; lid.rotation.order = 'YXZ'; lid.rotation.set(0, 0, Math.PI / 2); lid.position.y = 0.9; g.add(lid);
  for (const x of [-0.6, 0, 0.6]) {
    const band = inked(ctx.env, new THREE.BoxGeometry(0.12, 0.92, 1.04), '#2a2a30', { outline: false }); band.position.set(x, 0.45, 0); g.add(band);
    const arc = inked(ctx.env, new THREE.TorusGeometry(0.51, 0.04, 6, 16, Math.PI), '#2a2a30', { outline: false }); arc.rotation.y = Math.PI / 2; arc.position.set(x, 0.9, 0); g.add(arc);
  }
  const lock = inked(ctx.env, new THREE.BoxGeometry(0.22, 0.26, 0.06), '#8a7a50'); lock.position.set(0, 0.75, 0.52); g.add(lock);
  if (o.ring) {
    const r = inked(ctx.env, new THREE.TorusGeometry(0.09, 0.03, 12, 24), '#0a0a0e', { emissive: '#120a1e', thick: 0.006 }); r.rotation.x = Math.PI / 2 - 0.3; r.position.set(0.1, 1.42, 0.1); g.add(r);
    glow(ctx, { at: [0.1, 1.45, 0.1], size: 0.5, color: o.ringGlow || '#7a50ff', parent: g, pulse: true });
  }
  ctx.scene.add(place(g, o.at, o.rot || 0, o.scale || 1));
}
function carriage(ctx, o) {
  const g = new THREE.Group();
  const b = inked(ctx.env, new THREE.BoxGeometry(2.2, 2, 4), o.color || '#2a2026'); b.position.y = 1.8; g.add(b);
  const r = inked(ctx.env, new THREE.CylinderGeometry(1.2, 1.2, 4.2, 16, 1, false, 0, Math.PI), o.color || '#2a2026'); r.rotation.set(Math.PI / 2, 0, 0); r.rotation.z = 0; r.rotation.x = Math.PI / 2; r.position.y = 2.8; r.scale.set(1, 1, 0.4); g.add(r);
  for (const x of [-1.15, 1.15]) for (const z of [-1.3, 1.3]) { const w = inked(ctx.env, new THREE.TorusGeometry(0.6, 0.08, 6, 16), '#3a2a1e'); w.rotation.y = Math.PI / 2; w.position.set(x, 0.6, z); g.add(w); }
  ctx.scene.add(place(g, o.at, o.rot || 0, o.scale || 1));
}
function crates(ctx, o) {
  const R = rnd(o.seed || 3), parts = [];
  for (let i = 0; i < (o.count || 4); i++) { const s = 0.6 + R() * 0.4; const b = new THREE.BoxGeometry(s, s, s); b.rotateY(R()); b.translate((o.at?.[0] || 0) + (R() - 0.5) * 2, (o.at?.[1] || 0) + s / 2 + (i > 2 ? 0.8 : 0), (o.at?.[2] || 0) + (R() - 0.5) * 2); parts.push(b.toNonIndexed()); }
  ctx.scene.add(inked(ctx.env, mergeGeometries(parts), o.color || '#6a4a30', { thick: 0.015 }));
}
function torch(ctx, o) {
  const g = new THREE.Group();
  const st = inked(ctx.env, new THREE.CylinderGeometry(0.05, 0.04, 1.6, 6), '#3a2a1e'); st.position.y = 0.8; g.add(st);
  const fl = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 8), toon(ctx.env, '#ffcc60', { flat: 1, emissive: '#ff9a30' })); fl.position.y = 1.85; g.add(fl);
  g.add(glow(ctx, { at: [0, 1.9, 0], size: o.glow || 3, color: '#ff9a40', parent: g, flicker: true }));
  ctx.anim((t) => { fl.scale.y = 1 + Math.sin(t * 17 + g.position.x) * 0.15; fl.scale.x = 1 + Math.sin(t * 13) * 0.08; });
  ctx.scene.add(place(g, o.at, o.rot || 0, o.scale || 1));
}
export function glow(ctx, o) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: o.color || '#ffffff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: o.opacity ?? 0.9 }));
  s.position.set(...(o.at || [0, 0, 0])); s.scale.setScalar(o.size || 2);
  (o.parent || ctx.scene).add(s);
  if (o.flicker || o.pulse) ctx.anim((t) => { const k = o.flicker ? 0.85 + Math.sin(t * 19 + s.position.x * 3) * 0.08 + Math.sin(t * 7) * 0.07 : 0.75 + Math.sin(t * 2.2) * 0.25; s.scale.setScalar((o.size || 2) * k); });
  return s;
}
function fire(ctx, o) { // burning building flames
  const R = rnd(o.seed || 7), g = new THREE.Group();
  for (let i = 0; i < (o.count || 14); i++) {
    const h = (o.h || 4) * (0.5 + R());
    const f = new THREE.Mesh(new THREE.ConeGeometry(h * 0.28, h, 6), toon(ctx.env, R() < 0.5 ? '#ff7a20' : '#ffc040', { flat: 1, emissive: '#ff5a10' }));
    f.position.set((R() - 0.5) * (o.area || 8), h / 2, (R() - 0.5) * (o.area || 8) * 0.5); g.add(f);
    const ph = R() * 10;
    ctx.anim((t) => { f.scale.y = 1 + Math.sin(t * 9 + ph) * 0.2; f.scale.x = 1 + Math.sin(t * 7 + ph) * 0.1; });
  }
  glow(ctx, { at: [0, (o.h || 4) * 0.6, 0], size: (o.area || 8) * 2.5, color: '#ff6a20', parent: g, flicker: true, opacity: 0.7 });
  ctx.scene.add(place(g, o.at, o.rot || 0, o.scale || 1));
}
export function particles(ctx, o) {
  const n = o.count || 200, R = rnd(o.seed || 11), pos = new Float32Array(n * 3), vel = [];
  const box = o.box || [30, 20, 30], c = o.at || [0, 8, 0];
  for (let i = 0; i < n; i++) { pos[i * 3] = c[0] + (R() - 0.5) * box[0]; pos[i * 3 + 1] = c[1] + (R() - 0.5) * box[1]; pos[i * 3 + 2] = c[2] + (R() - 0.5) * box[2]; vel.push([(R() - 0.5) * 0.3 + (o.wind || 0), (o.rise ?? -0.2) * (0.5 + R()), (R() - 0.5) * 0.3]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.Points(g, new THREE.PointsMaterial({ size: (o.size || 0.15) * (o.glow ? 1 : 0.45), map: o.glow ? glowTex() : dotTex(), color: o.color || '#1a1414', transparent: true, depthWrite: false, alphaTest: o.glow ? 0 : 0.3, blending: o.glow ? THREE.AdditiveBlending : THREE.NormalBlending, sizeAttenuation: true }));
  ctx.scene.add(m);
  let last = 0;
  ctx.anim((t) => {
    const dt = Math.min(0.05, t - last); last = t;
    for (let i = 0; i < n; i++) {
      pos[i * 3] += vel[i][0] * dt; pos[i * 3 + 1] += vel[i][1] * dt; pos[i * 3 + 2] += vel[i][2] * dt;
      if (pos[i * 3 + 1] < c[1] - box[1] / 2) pos[i * 3 + 1] += box[1];
      if (pos[i * 3 + 1] > c[1] + box[1] / 2) pos[i * 3 + 1] -= box[1];
      if (pos[i * 3] > c[0] + box[0] / 2) pos[i * 3] -= box[0];
      if (pos[i * 3] < c[0] - box[0] / 2) pos[i * 3] += box[0];
    }
    g.attributes.position.needsUpdate = true;
  });
}
function hands(ctx, o) { // close-up of open palms (for "Must be nice.")
  const g = new THREE.Group(), skin = o.skin || '#cfa583';
  for (const s of [-1, 1]) {
    const palm = inked(ctx.env, new THREE.BoxGeometry(0.9, 0.22, 1.0, 4, 2, 4), skin, { thick: 0.02 }); palm.position.set(s * 0.75, 0, 0); palm.rotation.z = s * 0.15; g.add(palm);
    for (let f = 0; f < 4; f++) { const fg = inked(ctx.env, new THREE.CapsuleGeometry(0.09, 0.5, 4, 8), skin, { thick: 0.015 }); fg.rotation.x = Math.PI / 2 - 0.25; fg.position.set(s * (0.45 + f * 0.2), 0.08, -0.75 - (f === 1 || f === 2 ? 0.08 : 0)); g.add(fg); }
    const th = inked(ctx.env, new THREE.CapsuleGeometry(0.1, 0.35, 4, 8), skin, { thick: 0.015 }); th.rotation.set(Math.PI / 2, 0, -s * 0.9); th.position.set(s * 0.25, 0.05, -0.1); g.add(th);
    const band = inked(ctx.env, new THREE.BoxGeometry(0.92, 0.24, 0.25), '#d8d0c0', { thick: 0.012 }); band.position.set(s * 0.75, 0.01, 0.3); g.add(band);
    // cuts
    for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.005, 0.02), toon(ctx.env, '#5a1e1e', { flat: 1 })); c.position.set(s * (0.6 + k * 0.1), 0.115, -0.2 + k * 0.15); c.rotation.y = 0.5 * s; g.add(c); }
    if (s === -1 && o.ring) { const r = inked(ctx.env, new THREE.TorusGeometry(0.11, 0.035, 8, 16), '#0a0a0e', { emissive: '#140a24', thick: 0.006 }); r.rotation.x = Math.PI / 2 - 0.25; r.position.set(-0.45, 0.1, -0.9); g.add(r); glow(ctx, { at: [-0.45, 0.15, -0.9], size: 0.5, color: '#8a60ff', parent: g, pulse: true }); }
  }
  ctx.scene.add(place(g, o.at, o.rot || 0, o.scale || 1));
}
function pillarCrack(ctx, o) {
  const g = new THREE.Group();
  const p = inked(ctx.env, new THREE.CylinderGeometry(1.4, 1.4, 10, 32), '#e0dcd2', { thick: 0.02 }); p.position.y = 5; g.add(p);
  const R = rnd(5), segs = [];
  for (let i = 0; i < 14; i++) { const a = R() * Math.PI * 2; const len = 0.4 + R() * 1.2; const b = new THREE.BoxGeometry(0.03, len, 0.03); b.translate(0, len / 2, 0); b.rotateZ(a); b.translate(0, 5, 1.41); segs.push(b); }
  g.add(new THREE.Mesh(mergeGeometries(segs), toon(ctx.env, '#0a0a0a', { flat: 1 })));
  ctx.scene.add(place(g, o.at, o.rot || 0, o.scale || 1));
}
function stoneWall(ctx, o) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(o.w || 30, o.h || 15), toon(ctx.env, '#ffffff', { map: (() => { const t = cobbleTex().clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set((o.w || 30) / 3, (o.h || 15) / 3); t.needsUpdate = true; return t; })() }));
  m.position.set(...(o.at || [0, 7, -10])); m.rotation.y = o.rot || 0; ctx.scene.add(m);
}
function wolf(ctx, o) {
  const g = new THREE.Group(), c = o.color || '#3a3a40';
  const body = inked(ctx.env, new THREE.CapsuleGeometry(0.35, 1.0, 6, 12), c); body.rotation.z = Math.PI / 2; body.position.y = 0.9; g.add(body);
  const head = inked(ctx.env, new THREE.ConeGeometry(0.3, 0.8, 8), c); head.rotation.z = -Math.PI / 2; head.position.set(1.0, 1.1, 0); g.add(head);
  for (const s of [-1, 1]) { const ear = inked(ctx.env, new THREE.ConeGeometry(0.1, 0.3, 4), c); ear.position.set(0.8, 1.45, s * 0.15); g.add(ear); }
  for (const x of [-0.5, 0.5]) for (const z of [-0.2, 0.2]) { const l = inked(ctx.env, new THREE.CylinderGeometry(0.08, 0.06, 0.8, 6), c); l.position.set(x, 0.4, z); g.add(l); }
  const tail = inked(ctx.env, new THREE.ConeGeometry(0.15, 0.8, 6), c); tail.rotation.z = Math.PI / 2 + 0.6; tail.position.set(-1.0, 1.1, 0); g.add(tail);
  for (const s of [-1, 1]) g.add(glow(ctx, { at: [1.15, 1.2, s * 0.13], size: 0.35, color: o.eye || '#ffd040', parent: g }));
  ctx.scene.add(place(g, o.at, o.rot || 0, o.scale || 1));
}
function tent(ctx, o) {
  const m = inked(ctx.env, new THREE.ConeGeometry(o.r || 2.5, o.h || 3, 4), o.color || '#6a5a44', { thick: 0.02 }); m.rotation.y = Math.PI / 4; m.position.set(...(o.at || [0, 0, 0])); m.position.y += (o.h || 3) / 2; ctx.scene.add(m);
}
function campfire(ctx, o) { fire(ctx, { at: o.at, count: 6, h: 1.2, area: 1 }); rocks(ctx, { at: o.at, count: 8, size: 0.25, area: 1.6, color: '#3a3632' }); }
function gate(ctx, o) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) { const t = inked(ctx.env, new THREE.BoxGeometry(4, 14, 4), o.color || '#6a6258', { thick: 0.04 }); t.position.set(s * 6, 7, 0); g.add(t); const r = inked(ctx.env, new THREE.ConeGeometry(3.4, 2.4, 4), '#2a2626'); r.rotation.y = Math.PI / 4; r.position.set(s * 6, 15.2, 0); g.add(r); }
  const top = inked(ctx.env, new THREE.BoxGeometry(16, 3, 4.2), o.color || '#6a6258', { thick: 0.04 }); top.position.y = 11.5; g.add(top);
  for (const s of [-1, 1]) { const w = inked(ctx.env, new THREE.BoxGeometry(40, 9, 3), o.color || '#6a6258', { thick: 0.04 }); w.position.set(s * 28, 4.5, 0); g.add(w); }
  const door = inked(ctx.env, new THREE.BoxGeometry(8, 10, 0.5), '#3a2a1e'); door.position.set(0, 5, -1.2); g.add(door);
  ctx.scene.add(place(g, o.at, o.rot || 0, o.scale || 1));
}
function tower(ctx, o) {
  const g = new THREE.Group();
  for (const x of [-1.2, 1.2]) for (const z of [-1.2, 1.2]) { const l = inked(ctx.env, new THREE.CylinderGeometry(0.15, 0.2, 10, 6), '#3a2a1e'); l.position.set(x, 5, z); g.add(l); }
  const plat = inked(ctx.env, new THREE.BoxGeometry(3.6, 0.3, 3.6), '#4a3626'); plat.position.y = 10; g.add(plat);
  const r = inked(ctx.env, new THREE.ConeGeometry(3, 1.8, 4), '#2a2222'); r.rotation.y = Math.PI / 4; r.position.y = 12.8; g.add(r);
  for (const x of [-1.6, 1.6]) for (const z of [-1.6, 1.6]) { const p = inked(ctx.env, new THREE.CylinderGeometry(0.08, 0.08, 2.0, 5), '#3a2a1e'); p.position.set(x, 11, z); g.add(p); }
  ctx.scene.add(place(g, o.at, o.rot || 0, o.scale || 1));
}
function cage(ctx, o) {
  const g = new THREE.Group(), parts = [];
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; const b = new THREE.CylinderGeometry(0.04, 0.04, 2.2, 5); b.translate(Math.cos(a) * 1.0, 1.1, Math.sin(a) * 0.8); parts.push(b.toNonIndexed()); }
  for (const y of [0.05, 2.2]) { const r = new THREE.TorusGeometry(1.0, 0.06, 5, 20); r.rotateX(Math.PI / 2); r.scale(1, 1, 0.8); r.translate(0, y, 0); parts.push(r.toNonIndexed()); }
  g.add(inked(ctx.env, mergeGeometries(parts), '#2a2a2e', { thick: 0.01 }));
  ctx.scene.add(place(g, o.at, o.rot || 0, o.scale || 1));
}
function mine(ctx, o) {
  const g = new THREE.Group();
  const hill = inked(ctx.env, new THREE.SphereGeometry(14, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), '#5a5048', { thick: 0.04 }); hill.scale.set(1.4, 0.7, 1); g.add(hill);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(2.2, 20, 0, Math.PI), toon(ctx.env, '#050505', { flat: 1 })); hole.position.set(0, 0.05, 13.2); hole.rotation.x = -0.2; g.add(hole);
  for (const s of [-1, 1]) { const b = inked(ctx.env, new THREE.BoxGeometry(0.4, 4, 0.4), '#4a3626'); b.position.set(s * 2.2, 2, 13.4); g.add(b); }
  const t = inked(ctx.env, new THREE.BoxGeometry(5, 0.4, 0.4), '#4a3626'); t.position.set(0, 4, 13.4); g.add(t);
  ctx.scene.add(place(g, o.at, o.rot || 0, o.scale || 1));
}
function mill(ctx, o) {
  const g = new THREE.Group();
  const body = house(ctx, { at: [0, 0, 0], w: 6, d: 6, h: 6, wall: '#6a5a48', roof: '#2e2a28' }); ctx.scene.remove(body); g.add(body);
  const wheel = inked(ctx.env, new THREE.TorusGeometry(2.6, 0.2, 6, 24), '#3a2a1e'); wheel.rotation.y = Math.PI / 2; wheel.position.set(3.4, 2.6, 0); g.add(wheel);
  for (let i = 0; i < 8; i++) { const s = inked(ctx.env, new THREE.BoxGeometry(0.15, 5.2, 0.15), '#3a2a1e', { outline: false }); s.rotation.x = i / 8 * Math.PI; s.position.set(3.4, 2.6, 0); g.add(s); }
  ctx.anim((t) => { wheel.rotation.x = t * 0.3; });
  ctx.scene.add(place(g, o.at, o.rot || 0, o.scale || 1));
}

export const SETS = { sky, ridge, mountains, ground, grass, river, road, rocks, willow, pines, bushes, house, village, city, stall, fence, wallRow, arena, palace, shaft, roof, room,
  banner, banners, chest, carriage, crates, torch, glow, fire, particles, hands, pillarCrack, stoneWall, wolf, tent, campfire, gate, tower, cage, mine, mill };
