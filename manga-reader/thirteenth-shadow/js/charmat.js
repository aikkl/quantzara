// Character look: the ChatGPT turnaround views (front | side | back, packed in chars/NAME.jpg by tools/projtex.py)
// are projected onto the Hunyuan3D model in its bind pose, so the painted design keeps its full resolution.
// The views are orthographic and were cropped to the same bbox the model was fitted to, so
// model bbox -> view rect is a straight linear map. Lit with toon bands; inverted-hull ink outline of constant pixel width.
import * as THREE from 'three';

const texLoader = new THREE.TextureLoader();
const atlases = new Map();

// variant: an alternate painting of the same atlas (same layout), e.g. JIN_S0_smile.jpg for one panel's expression
export function loadAtlas(name, variant) {
  const key = variant ? `${name}_${variant}` : name;
  if (!atlases.has(key)) {
    atlases.set(key, Promise.all([
      fetch(`chars/${name}.json`).then((r) => r.json()),
      texLoader.loadAsync(`chars/${key}.jpg`),
    ]).then(([meta, tex]) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      return { meta, tex };
    }));
  }
  return atlases.get(key);
}

export const PROJ = { p: 8, front: 0.3, back: 0.15, headFront: 0.85, neck: 0.85 };
const _q = new URLSearchParams(location.search);
if (_q.get('pp')) PROJ.p = +_q.get('pp');
if (_q.get('pf')) PROJ.front = +_q.get('pf');

// per-vertex projection coordinates from the bind-pose geometry (once per geometry)
export function addProjection(geo, rects) {
  if (geo.userData.proj) return;
  const pos = geo.attributes.position, nor = geo.attributes.normal, n = pos.count;
  geo.computeBoundingBox();
  const lo = geo.boundingBox.min, hi = geo.boundingBox.max;
  const F = rects.front, S = rects.side, B = rects.back;
  const uvF = new Float32Array(n * 2), uvS = new Float32Array(n * 2), uvB = new Float32Array(n * 2), pw = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ux = (x - lo.x) / (hi.x - lo.x), uz = (z - lo.z) / (hi.z - lo.z), t = (y - lo.y) / (hi.y - lo.y);
    // the atlas is loaded with flipY, so v = t; rect y is measured from the top of the image
    const v = (r) => 1 - (r[1] + (1 - t) * (r[3] - r[1]));
    uvF[i * 2] = F[0] + ux * (F[2] - F[0]); uvF[i * 2 + 1] = v(F);
    // side view: nose points left = seen from +x, so image-right is -z. The -x side uses the same picture mirrored.
    uvS[i * 2] = S[0] + (1 - uz) * (S[2] - S[0]); uvS[i * 2 + 1] = v(S);
    uvB[i * 2] = B[0] + (1 - ux) * (B[2] - B[0]); uvB[i * 2 + 1] = v(B);
    const nx = nor.getX(i), nz = nor.getZ(i);
    // narrow blends (no ghosted double features); the front picture wins up to well past 45 degrees
    // On the head the side picture's profile (eye, nose at its front edge) would land on the cheeks and make a
    // second face, so the head takes the front picture across its whole front half.
    const p = PROJ.p, head = THREE.MathUtils.smoothstep(t, PROJ.neck - 0.03, PROJ.neck + 0.02);
    const fb = PROJ.front + (PROJ.headFront - PROJ.front) * head;
    pw[i * 3] = Math.pow(Math.max(nz + fb, 0), p);
    pw[i * 3 + 1] = Math.pow(Math.abs(nx), p);
    pw[i * 3 + 2] = Math.pow(Math.max(-nz + PROJ.back, 0), p);
    if (pw[i * 3] + pw[i * 3 + 1] + pw[i * 3 + 2] < 1e-4) pw[i * 3 + 1] = 1;    // straight up / down: use the side
  }
  geo.setAttribute('uvF', new THREE.BufferAttribute(uvF, 2));
  geo.setAttribute('uvS', new THREE.BufferAttribute(uvS, 2));
  geo.setAttribute('uvB', new THREE.BufferAttribute(uvB, 2));
  geo.setAttribute('pw', new THREE.BufferAttribute(pw, 3));
  geo.userData.proj = true;
}

let gradient = null;
function toonRamp() {
  if (gradient) return gradient;
  // 3 bands: core shadow, half tone, light
  const d = new Uint8Array([120, 120, 120, 255, 190, 190, 190, 255, 255, 255, 255, 255]);
  gradient = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
  gradient.needsUpdate = true;
  return gradient;
}

// o: { selfLit (0..1, how much of the painted colour shows regardless of light), tint (THREE.Color) }
export function charMaterial(atlas, o = {}) {
  const m = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: toonRamp() });
  const U = {
    uAtlas: { value: atlas.tex },
    uSelfLit: { value: o.selfLit ?? 0.32 },
    uTint: { value: new THREE.Color(o.tint || '#ffffff') },
  };
  m.userData.U = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 uvF; attribute vec2 uvS; attribute vec2 uvB; attribute vec3 pw;
        varying vec2 vF; varying vec2 vS; varying vec2 vB; varying vec3 vPW;`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vF = uvF; vS = uvS; vB = uvB; vPW = pw;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uAtlas; uniform float uSelfLit; uniform vec3 uTint;
        varying vec2 vF; varying vec2 vS; varying vec2 vB; varying vec3 vPW;`)
      .replace('#include <map_fragment>', `
        vec3 pwn = vPW / max(vPW.x + vPW.y + vPW.z, 1e-4);
        vec3 paint = texture2D(uAtlas, vF).rgb * pwn.x + texture2D(uAtlas, vS).rgb * pwn.y + texture2D(uAtlas, vB).rgb * pwn.z;
        paint *= uTint;
        diffuseColor.rgb *= paint;
        totalEmissiveRadiance += paint * uSelfLit;`);
  };
  m.customProgramCacheKey = () => 'charproj';
  return m;
}

// ink outline that follows the skinned mesh; uPx = line width in pixels, uRes = render size in pixels
export function outlineMaterial(o = {}) {
  const U = { uPx: { value: o.px ?? 2.0 }, uRes: { value: new THREE.Vector2(1080, 1080) } };
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(o.ink || '#08080b'), side: THREE.BackSide, fog: true });
  m.userData.U = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uPx; uniform vec2 uRes;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        #ifdef USE_SKINNING
          vec3 nObj = objectNormal;
        #else
          vec3 nObj = normal;
        #endif
        vec4 clipN = projectionMatrix * vec4(normalize(normalMatrix * nObj), 0.0);
        vec2 dir = clipN.xy; float L = length(dir);
        if (L > 1e-5) gl_Position.xy += dir / L * uPx * 2.0 / uRes * gl_Position.w;`);
  };
  m.customProgramCacheKey = () => 'charoutline';
  return m;
}

// Attach an outline twin to a rigged root (from rig.js rigModel) that shares its skeleton.
export function addOutline(root, mat) {
  const mesh = root.userData.mesh;
  const ol = new THREE.SkinnedMesh(mesh.geometry, mat);
  ol.bind(mesh.skeleton, mesh.bindMatrix);
  ol.frustumCulled = false;
  ol.castShadow = false;
  ol.raycast = () => {};
  mesh.add(ol);
  root.userData.outline = ol;
  return ol;
}
