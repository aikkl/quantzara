// Manhwa toon shading: hard light/shadow split, ink hatching in shadow, coloured rim light,
// one grade colour per panel, atmospheric fog. Plus inverted-hull ink outlines.
import * as THREE from 'three';

// Per-panel shared uniforms (set by the panel before rendering).
export function makeEnv(o = {}) {
  return {
    uLightDir: { value: new THREE.Vector3(...(o.light || [0.5, 0.8, 0.6])).normalize() },
    uRimColor: { value: new THREE.Color(o.rim || '#ffffff') },
    uRimAmt: { value: o.rimAmt ?? 0.9 },
    uGrade: { value: new THREE.Color(o.grade || '#ffffff') },
    uGradeAmt: { value: o.gradeAmt ?? 0.35 },
    uFogColor: { value: new THREE.Color(o.fog || '#888888') },
    uFogNear: { value: o.fogNear ?? 30 },
    uFogFar: { value: o.fogFar ?? 140 },
    uShade: { value: o.shade ?? 0.38 },
    uHatch: { value: o.hatch ?? 0.55 },
    uPR: { value: 1 },
  };
}

const vert = /* glsl */`
  varying vec3 vN; varying vec3 vView; varying vec2 vUv; varying float vDepth; varying vec3 vWN;
  void main(){
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position,1.0);
    vWN = normalize(mat3(modelMatrix) * normal);
    vec4 mv = viewMatrix * wp;
    vView = normalize(cameraPosition - wp.xyz);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;

const frag = /* glsl */`
  uniform vec3 uColor; uniform vec3 uLightDir; uniform vec3 uRimColor; uniform float uRimAmt;
  uniform vec3 uGrade; uniform float uGradeAmt; uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar;
  uniform float uShade; uniform float uHatch; uniform float uPR; uniform vec3 uEmissive; uniform float uFlat;
  uniform sampler2D uMap; uniform float uUseMap; uniform float uOpacity;
  varying vec3 vN; varying vec3 vView; varying vec2 vUv; varying float vDepth; varying vec3 vWN;
  void main(){
    vec3 n = normalize(vWN);
    if(!gl_FrontFacing) n = -n;
    vec3 col = uColor;
    float alpha = uOpacity;
    if(uUseMap > 0.5){ vec4 t = texture2D(uMap, vUv); col *= t.rgb; alpha *= t.a; }
    if(alpha < 0.02) discard;
    float ndl = dot(n, uLightDir);
    float lit = smoothstep(0.02, 0.06, ndl);
    lit = mix(lit, 1.0, uFlat);
    vec3 c = mix(col * uShade, col, lit);
    // ink hatching in the half-shadow band, screen-space diagonal strokes
    vec2 fc = gl_FragCoord.xy / uPR;
    float band = (1.0 - lit) * smoothstep(-0.45, 0.0, ndl);
    float stroke = abs(fract((fc.x * 0.8 + fc.y) / 5.0) - 0.5);
    float lineMask = 1.0 - smoothstep(0.08, 0.16, stroke);
    // break strokes into short dashes
    float dash = step(0.35, fract((fc.x - fc.y * 0.3) / 23.0));
    c *= 1.0 - uHatch * band * lineMask * dash * (1.0 - uFlat);
    // deep shadow core goes to near-black ink
    float core = smoothstep(-0.25, -0.6, ndl) * (1.0 - uFlat);
    c = mix(c, c * 0.35, core * 0.8);
    // rim light (hard edge)
    float fr = 1.0 - max(dot(n, normalize(vView)), 0.0);
    float rim = smoothstep(0.74, 0.8, fr) * smoothstep(-0.6, 0.3, dot(n, -uLightDir) + 0.3);
    c += uRimColor * rim * uRimAmt * (1.0 - uFlat * 0.7);
    c += uEmissive;
    // grade toward the panel's dominant hue
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    c = mix(c, l * uGrade * 1.35, uGradeAmt);
    // atmospheric fog
    float f = smoothstep(uFogNear, uFogFar, vDepth);
    c = mix(c, uFogColor, f);
    gl_FragColor = vec4(c, alpha);
    #include <colorspace_fragment>
  }`;

export function toon(env, color, o = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms: {
      ...env,
      ...(o.rimAmt != null ? { uRimAmt: { value: o.rimAmt } } : {}),
      uColor: { value: new THREE.Color(color) },
      uEmissive: { value: new THREE.Color(o.emissive || '#000000') },
      uFlat: { value: o.flat ?? 0 },
      uMap: { value: o.map || null },
      uUseMap: { value: o.map ? 1 : 0 },
      uOpacity: { value: o.opacity ?? 1 },
    },
    vertexShader: vert, fragmentShader: frag,
    side: o.side ?? THREE.FrontSide,
    transparent: !!o.transparent || (o.opacity ?? 1) < 1,
    depthWrite: o.depthWrite ?? true,
  });
  return m;
}

// Inverted-hull ink outline.
const outlineVert = /* glsl */`
  uniform float uThick; varying float vDepth;
  void main(){
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vec3 nv = normalize(normalMatrix * normal);
    // constant-ish screen thickness, thinner far away
    float d = -mv.z;
    mv.xyz += nv * uThick * clamp(d * 0.06, 0.4, 3.0);
    vDepth = d;
    gl_Position = projectionMatrix * mv;
  }`;
const outlineFrag = /* glsl */`
  uniform vec3 uInk; uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar; varying float vDepth;
  void main(){ float f = smoothstep(uFogNear, uFogFar, vDepth); gl_FragColor = vec4(mix(uInk, uFogColor, f), 1.0);
    #include <colorspace_fragment>
  }`;

export function outlineMat(env, thick = 0.012, ink = '#07070a') {
  return new THREE.ShaderMaterial({
    uniforms: { uThick: { value: thick }, uInk: { value: new THREE.Color(ink) },
      uFogColor: env.uFogColor, uFogNear: env.uFogNear, uFogFar: env.uFogFar },
    vertexShader: outlineVert, fragmentShader: outlineFrag, side: THREE.BackSide,
  });
}

// Mesh with toon material and ink outline.
export function inked(env, geo, color, o = {}) {
  const mesh = new THREE.Mesh(geo, toon(env, color, o));
  if (o.outline !== false) {
    const ol = new THREE.Mesh(geo, outlineMat(env, o.thick ?? 0.012, o.ink));
    ol.raycast = () => {};
    mesh.add(ol);
  }
  return mesh;
}

// Unlit flat colour (silhouettes, far layers).
export function flat(env, color, o = {}) {
  return toon(env, color, { ...o, flat: 1 });
}
