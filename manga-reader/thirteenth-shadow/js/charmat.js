// Character look: the drawn turnaround views (front | side | back) painted onto the model. tools/build_char.py worked out per
// point which view can really see it (pw) and a fill colour for what none of them sees. Toon light bands, ink outline of constant width.
// Head paint also has a live face: blink, brows, smile, open mouth - the drawing itself is bent in the shader around landmarks (faces.json).
import * as THREE from 'three';

const texLoader = new THREE.TextureLoader();
const atlases = new Map();
let faces = null;
const loadFaces = () => (faces ||= fetch('chars/faces.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
const tex = (url) => texLoader.loadAsync(url).then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; });

export function loadAtlas(name, v) {   // v = build stamp from chars/index.json
  const qs = typeof v === 'number' ? '?v=' + v : '';
  if (!atlases.has(name)) atlases.set(name, Promise.all([tex(`chars/${name}.jpg${qs}`), tex(`chars/${name}_head.jpg${qs}`), loadFaces()]).then(([body, head, F]) => ({ body, head, face: F[name] || null })));
  return atlases.get(name);
}

let gradient = null;
function toonRamp() {
  if (gradient) return gradient;
  const d = new Uint8Array([120, 120, 120, 255, 190, 190, 190, 255, 255, 255, 255, 255]);   // core shadow, half tone, light
  gradient = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter; gradient.needsUpdate = true;
  return gradient;
}

// face shader: everything in pixels of the front drawing (a 1024 tile, y down). e = eye (cx, cy, half width, half height), a = its slant
const FACE = `
uniform vec4 uEyeL, uEyeR, uMouth, uBrowL, uBrowR; uniform vec2 uSlant, uTile; uniform vec4 uF1, uF2; uniform vec3 uLid;
// uF1 = blinkL, blinkR, brow (-1 down/angry .. 1 up), browTilt ; uF2 = mouth open, smile, wide, narrow
vec2 eyeWarp(vec2 p, vec4 e, float sl, float b){
  vec2 q = p - e.xy; float c = cos(sl), s = sin(sl); q = vec2(c*q.x + s*q.y, -s*q.x + c*q.y) / e.zw;
  if (abs(q.x) > 1.25 || b < .002) return p;
  float edge = smoothstep(1.25, .95, abs(q.x)), arc = max(0., 1. - q.x*q.x*.82);
  float up = -arc, lo = arc*.82, top = -1.95, yb = mix(up, lo, b*edge);
  float y = q.y;
  if (q.y > top && q.y < yb) y = top + (q.y - top) * (up - top) / max(.001, yb - top);
  else if (q.y >= yb) return p;
  q = vec2(q.x, y) * e.zw; return e.xy + vec2(c*q.x - s*q.y, s*q.x + c*q.y);
}
vec2 browWarp(vec2 p, vec4 b, float lift, float tilt, float inner){
  vec2 q = (p - b.xy) / b.zw; float wx = smoothstep(1.6, .8, abs(q.x)), wy = smoothstep(2.6, .7, abs(q.y));
  return p + vec2(0., (lift + tilt * q.x * inner) * b.w * 1.5) * wx * wy;      // sample from below = moves up
}
vec4 faceWarp(inout vec2 p){
  vec4 over = vec4(0.);
  vec2 m = (p - uMouth.xy) / uMouth.z; float ax = abs(m.x);
  // smile / frown: corners up or down, the middle stays
  float sm = uF2.y * smoothstep(1.9, 1.05, ax) * min(1.2, m.x*m.x) * exp(-m.y*m.y*1.6);
  p.y += sm * uMouth.z * .42; m = (p - uMouth.xy) / uMouth.z;
  if (uF2.x > .002) {
    float o = uF2.x * .95, w = 1. - .12 * uF2.x, arc = sqrt(max(0., 1. - (m.x/w)*(m.x/w)));
    float gl = o * arc * (.55 + .45 * arc), gu = o * .17 * arc * arc;      // the jaw drops, the upper lip lifts a little: both edges are curved
    if (arc > 0. && m.y > -gu && m.y < gl) {
      float t = (m.y + gu) / max(.001, gl + gu), xr = ax / w;
      vec3 inside = mix(vec3(.23,.05,.06), vec3(.085,.012,.02), smoothstep(.05, .7, t));
      float tongue = smoothstep(.56, .82, t) * smoothstep(.74, .38, xr); inside = mix(inside, vec3(.47,.14,.15), tongue * .85);
      // upper teeth: a band that follows the lip, thinner and darker toward the corners
      float th = min(.30, o * .42) * (.35 + .65 * arc), ty = (m.y + gu) / max(.001, th);
      float tooth = smoothstep(1., .84, ty) * smoothstep(.97, .78, xr) * step(.10, gl + gu);
      vec3 tc = mix(vec3(.74,.72,.71), vec3(.93,.92,.89), smoothstep(0., .45, ty)) * mix(1., .76, smoothstep(.4, 1., xr));
      tc *= 1. - .10 * smoothstep(.44, .5, abs(fract(m.x / w * 3.2) - .5));
      inside = mix(inside, tc, tooth);
      inside *= mix(.22, 1., smoothstep(0., .055, min(m.y + gu, gl - m.y)));      // the lip line around the opening
      over = vec4(inside, 1.);
    } else if (m.y >= gl) p.y -= gl * uMouth.z * (1. - smoothstep(0., 1.9, m.y - gl));
    else p.y += gu * uMouth.z * (1. - smoothstep(0., 1.2, -gu - m.y));
  }
  p = browWarp(p, uBrowL, uF1.z, uF1.w, 1.); p = browWarp(p, uBrowR, uF1.z, uF1.w, -1.);
  p = eyeWarp(p, uEyeL, uSlant.x, uF1.x); p = eyeWarp(p, uEyeR, uSlant.y, uF1.y);
  return over;
}`;

// wind and drag for hair ends and hems (attribute sway, 0 = fixed to the body); one set of values per figure
export const windUniforms = () => ({ uTime: { value: 0 }, uWind: { value: 1 }, uAmp: { value: 0 }, uDrag: { value: new THREE.Vector3() } });
const SWAY_DEF = 'attribute float sway; uniform float uTime, uWind, uAmp; uniform vec3 uDrag;\n';
const SWAY = `#include <skinning_vertex>
  if (sway > .001) { float w = sway * sqrt(sway) * uAmp * uWind, ph = position.y * 4.5 + position.x * 2.5;
    transformed += vec3(sin(uTime * 1.15 - ph) * .7 + sin(uTime * 2.4 - ph * 1.9) * .3, 0., cos(uTime * .9 - ph * 1.2 + position.z * 2.) * .55) * w + uDrag * sway * sway + vec3(0., length(uDrag) * .22 * sway * sway, 0.); }`;

const V4 = (a) => new THREE.Vector4(...a);
export const EXPR = {   // blink, brow lift, brow tilt, mouth open, smile
  neutral: {}, calm: { blink: .12 }, sleepy: { blink: .45 }, closed: { blink: 1 }, dead: { blink: .3 },
  angry: { blink: .16, brow: -.55, tilt: -.5 }, rage: { blink: .05, brow: -.6, tilt: -.65, open: .62, smile: -.25 }, shout: { blink: .08, brow: -.35, tilt: -.4, open: .75 },
  strain: { blink: .42, brow: -.6, tilt: -.45, open: .22, smile: -.3 }, pain: { blink: .72, brow: -.35, tilt: .45, open: .34, smile: -.35 },
  shock: { brow: .75, open: .40 }, fear: { brow: .55, tilt: .5, open: .26, smile: -.25 }, worry: { blink: .1, brow: .2, tilt: .5, smile: -.2 }, sad: { blink: .3, brow: .15, tilt: .55, smile: -.35 },
  smile: { blink: .08, smile: .5 }, smirk: { blink: .18, smile: .42, tilt: -.15 }, grin: { blink: .15, smile: .8, open: .12 }, laugh: { blink: .55, brow: .25, smile: .8, open: .5 }, cold: { blink: .26, brow: -.2, smile: -.08 },
  talk: { open: .24 }, focus: { blink: .2, brow: -.3, tilt: -.25 }, breath: { blink: .3, brow: -.1, open: .2 },
};

// o: { selfLit (0..1, how much of the painted colour shows regardless of light), tint, face (landmarks: head only), tile }
export function charMaterial(map, o = {}) {
  const m = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: toonRamp(), side: o.face ? THREE.FrontSide : THREE.DoubleSide });   // sleeves and hems are open: their inside shows
  const U = { uAtlas: { value: map }, uSelfLit: { value: o.selfLit ?? .34 }, uTint: { value: new THREE.Color(o.tint || '#ffffff') } };
  const F = o.face;
  if (F) Object.assign(U, {
    uEyeL: { value: V4(F.eyeL) }, uEyeR: { value: V4(F.eyeR) }, uMouth: { value: V4([...F.mouth, 0]) }, uBrowL: { value: V4(F.browL) }, uBrowR: { value: V4(F.browR) },
    uSlant: { value: new THREE.Vector2(F.slant?.[0] || 0, F.slant?.[1] || 0) }, uTile: { value: new THREE.Vector2(3088, 1024) }, uF1: { value: new THREE.Vector4() }, uF2: { value: new THREE.Vector4() }, uLid: { value: new THREE.Vector3() },
  });
  const air = o.air; if (air) Object.assign(U, air);
  m.userData.U = U; m.userData.face = !!F;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 uvF; attribute vec2 uvS; attribute vec2 uvB; attribute vec4 pw; attribute vec4 fill;
        varying vec2 vF; varying vec2 vS; varying vec2 vB; varying vec4 vPW; varying vec3 vFill;
        ${air ? SWAY_DEF : ''}`).replace('#include <skinning_vertex>', air ? SWAY : '#include <skinning_vertex>')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vF = uvF; vS = uvS; vB = uvB; vPW = pw; vFill = fill.rgb;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uAtlas; uniform float uSelfLit; uniform vec3 uTint;
        varying vec2 vF; varying vec2 vS; varying vec2 vB; varying vec4 vPW; varying vec3 vFill;
        ${F ? FACE : ''}`)
      .replace('#include <map_fragment>', `
        vec4 pwn = vPW / max(vPW.x + vPW.y + vPW.z + vPW.w, 1e-4); vec2 uf = vF; vec4 over = vec4(0.);
        ${F ? 'vec2 gx = dFdx(vF), gy = dFdy(vF); if (pwn.x > .05) { vec2 p = vec2(vF.x, 1. - vF.y) * uTile; over = faceWarp(p); uf = vec2(p.x, uTile.y - p.y) / uTile; } vec3 cF = textureGrad(uAtlas, uf, gx, gy).rgb; cF = mix(cF, over.rgb, over.a);' : 'vec3 cF = texture2D(uAtlas, uf).rgb;'}
        vec3 paint = cF * pwn.x + texture2D(uAtlas, vS).rgb * pwn.y + texture2D(uAtlas, vB).rgb * pwn.z + pow(vFill, vec3(2.2)) * pwn.w;
        paint *= uTint;
        diffuseColor.rgb *= paint;
        totalEmissiveRadiance += paint * uSelfLit;`);
  };
  m.customProgramCacheKey = () => (F ? 'charproj2f' : 'charproj2') + (air ? 'a' : '');
  return m;
}

// hands: the shared hand's painted detail x this character's skin (or glove); wrap = cloth colour up to the knuckles
export function handMaterial(map, skin, o = {}) {
  const c = new THREE.Color().setRGB(skin[0], skin[1], skin[2], THREE.SRGBColorSpace);
  const m = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: toonRamp() });
  const U = { uDet: { value: map }, uSkin: { value: c }, uSelfLit: { value: o.selfLit ?? .34 }, uTint: { value: new THREE.Color(o.tint || '#ffffff') }, uWrap: { value: new THREE.Color(o.wrap || '#ffffff') }, uWrapY: { value: o.wrap ? (o.wrapY ?? -.47) : 9 } };
  m.userData.U = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vDet; varying vec3 vLoc;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvDet = uv; vLoc = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uDet; uniform vec3 uSkin, uTint, uWrap; uniform float uSelfLit, uWrapY; varying vec2 vDet; varying vec3 vLoc;')
      .replace('#include <map_fragment>', `
        vec3 det = min(texture2D(uDet, vDet).rgb * 1.08, vec3(1.08)); det = pow(det, vec3(1.6)); vec3 paint = uSkin * det;
        if (vLoc.y > uWrapY) { float b = fract((vLoc.y * 13. + vLoc.z * 2.2 + sin(vLoc.x * 9.) * .25)); float ln = smoothstep(.0, .10, b) * smoothstep(1., .93, b); paint = uWrap * mix(.45, 1., ln) * mix(.82, 1., det.g); }
        paint *= uTint; diffuseColor.rgb *= paint; totalEmissiveRadiance += paint * uSelfLit;`);
  };
  m.customProgramCacheKey = () => 'charhand';
  return m;
}

// ink outline that follows the skinned mesh; uPx = line width in pixels, uRes = render size in pixels
export function outlineMaterial(o = {}) {
  const S = o.share?.userData.U, air = o.air, U = { uPx: S ? S.uPx : { value: o.px ?? 2.0 }, uRes: S ? S.uRes : { value: new THREE.Vector2(1080, 1080) }, ...(air || {}) };
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(o.ink || '#08080b'), side: THREE.BackSide, fog: true });
  m.userData.U = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uPx; uniform vec2 uRes;\n' + (air ? SWAY_DEF : ''))
      .replace('#include <skinning_vertex>', air ? SWAY : '#include <skinning_vertex>')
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
  m.customProgramCacheKey = () => 'charoutline' + (air ? 'a' : '');
  return m;
}

// Attach ink twins to every part of a rigged root (body, head, hands); each shares its part's skeleton.
export function addOutline(root, mat) {
  const U = root.userData, parts = [U.mesh, U.head, ...Object.values(U.hands).map((h) => h.userData.mesh)];
  U.outlines = parts.map((mesh) => {
    const ol = new THREE.SkinnedMesh(mesh.geometry, mat);
    ol.bind(mesh.skeleton, mesh.bindMatrix); ol.frustumCulled = false; ol.castShadow = false; ol.raycast = () => {};
    mesh.add(ol); return ol;
  });
  U.outline = U.outlines[0];
  return U.outline;
}

// set the live face. f: an EXPR name or { blink, blinkL, blinkR, brow, tilt, open, smile }
export function faceOf(f) { return typeof f === 'string' ? EXPR[f] || {} : f || {}; }
export function setFace(root, f, extraBlink = 0) {
  const U = root.userData.head?.material?.userData; if (!U || !U.face) return;
  const b = f.blink || 0, close = (x) => Math.min(1, Math.max(x, extraBlink));
  U.U.uF1.value.set(close(f.blinkL ?? b), close(f.blinkR ?? b), f.brow || 0, f.tilt || 0); U.U.uF2.value.set(f.open || 0, f.smile || 0, 0, 0);
}
