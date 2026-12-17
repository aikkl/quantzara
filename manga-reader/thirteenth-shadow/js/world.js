// The finished 3D world of "The Thirteenth Shadow": sets, props, sky and lighting for the live three.js reader.
// Same coordinates and prop conventions as layout.js (pos = centre; plane with h 0 lies flat, with d 0 stands upright),
// but with finished materials, procedural canvas textures (overridable by design/tex/*.jpg) and merged geometry.
//
//   buildSet(name, group, P)   set geometry (courtyard / aerial / street / apartment / void)
//   buildProp(group, p)        one prop from the layout
//   finish(group)              merge batched props (also runs by itself in a microtask after the build)
//   makeSky(P)                 sky dome mesh (userData.uTime = time uniform)
//   addLights(scene, P)        lights + scene.environment for the set
//   update(t)                  advance every world animation (clouds, ripples, banners, holograms, embers)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

export const WORLD = { reflections: true, reflectionSize: 512, shadowMapSize: 2048 };
const U_TIME = { value: 0 };
export const uTime = U_TIME;
export function update(t) { U_TIME.value = t; }

// ------------------------------------------------------------------ small helpers
const deg = THREE.MathUtils.degToRad;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const R = (seed) => { let s = (seed * 9301 + 49297) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
function hexRGB(hex) { const n = parseInt(String(hex || '#808080').replace('#', ''), 16) || 0; return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }
const vmax = (hex) => Math.max(...hexRGB(hex));
const lumS = (hex) => { const [r, g, b] = hexRGB(hex); return 0.3 * r + 0.59 * g + 0.11 * b; };
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
// linear vertex tint that moves a texture whose mean sRGB colour is `mean` part-way (k, in log space) toward `hex`
function tintOf(hex, mean, k = 0.5) { const c = hexRGB(hex); return c.map((v, i) => clamp(Math.pow(toLin(v) / Math.max(1e-3, toLin(mean[i])), k), 0.12, 2.4)); }
function ih(x, y, s) { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
function vn3(x, y, z) {   // smooth value noise 0..1
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const h = (a, b, c) => ih(a, b, c * 131 + 77);
  const l = (c) => lerp(lerp(h(xi, yi, c), h(xi + 1, yi, c), u), lerp(h(xi, yi + 1, c), h(xi + 1, yi + 1, c), u), v);
  return lerp(l(zi), l(zi + 1), w);
}
let _gs = 12345; const grain = () => ((_gs = (_gs * 16807) % 2147483647) / 2147483647);
const CACHE = new Map();
const cached = (k, f) => { let v = CACHE.get(k); if (v === undefined) { v = f(); CACHE.set(k, v); } return v; };

// ------------------------------------------------------------------ procedural textures
const FIELDS = new Map();
function field(seed, p = 4, oct = 5, size = 256) {   // tileable fbm field 0..1
  const key = `${seed}:${p}:${oct}:${size}`; if (FIELDS.has(key)) return FIELDS.get(key);
  const f = new Float32Array(size * size); let amp = 1;
  for (let o = 0; o < oct; o++) {
    const per = p << o, sc = per / size, sd = seed * 7 + o * 31;
    for (let y = 0; y < size; y++) {
      const fy = y * sc, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), ya = y0 % per, yb = (y0 + 1) % per;
      for (let x = 0; x < size; x++) {
        const fx = x * sc, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), xa = x0 % per, xb = (x0 + 1) % per;
        const a = ih(xa, ya, sd), b = ih(xb, ya, sd), c = ih(xa, yb, sd), d = ih(xb, yb, sd);
        const top = a + (b - a) * sx; f[y * size + x] += amp * (top + (c + (d - c) * sx - top) * sy);
      }
    }
    amp *= 0.5;
  }
  let mn = Infinity, mx = -Infinity; for (const v of f) { if (v < mn) mn = v; if (v > mx) mx = v; }
  for (let i = 0; i < f.length; i++) f[i] = (f[i] - mn) / (mx - mn);
  const F = { f, size }; FIELDS.set(key, F); return F;
}
function fs(F, u, v) {   // wrapped bilinear sample, 1 = one tile
  const n = F.size, x = u * n - 0.5, y = v * n - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), tx = x - x0, ty = y - y0;
  const xa = ((x0 % n) + n) % n, xb = (xa + 1) % n, ya = ((y0 % n) + n) % n, yb = (ya + 1) % n, f = F.f;
  const a = f[ya * n + xa], b = f[ya * n + xb], c = f[yb * n + xa], d = f[yb * n + xb];
  return a + (b - a) * tx + (c - a + (d - c - b + a) * tx) * ty;
}
function cnv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function arrCanvas(w, h, A, ch) {
  const c = cnv(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data;
  for (let i = 0, n = w * h; i < n; i++) {
    if (ch === 1) { const v = clamp(A[i], 0, 1) * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; }
    else { d[i * 4] = clamp(A[i * 3], 0, 1) * 255; d[i * 4 + 1] = clamp(A[i * 3 + 1], 0, 1) * 255; d[i * 4 + 2] = clamp(A[i * 3 + 2], 0, 1) * 255; }
    d[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0); return c;
}
function canvasArr(c) {   // canvas -> Float32 rgb 0..1
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, A = new Float32Array(c.width * c.height * 3);
  for (let i = 0, j = 0; i < d.length; i += 4, j += 3) { A[j] = d[i] / 255; A[j + 1] = d[i + 1] / 255; A[j + 2] = d[i + 2] / 255; }
  return A;
}
function normalCanvas(w, h, H, k, wrapY = true) {
  const c = cnv(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data;
  for (let y = 0; y < h; y++) {
    const yu = wrapY ? (y - 1 + h) % h : Math.max(0, y - 1), yd = wrapY ? (y + 1) % h : Math.min(h - 1, y + 1);
    for (let x = 0; x < w; x++) {
      const xl = (x - 1 + w) % w, xr = (x + 1) % w;
      const nx = -(H[y * w + xr] - H[y * w + xl]) * k, ny = (H[yd * w + x] - H[yu * w + x]) * k;
      const il = 1 / Math.sqrt(nx * nx + ny * ny + 1), i = (y * w + x) * 4;
      d[i] = (nx * il * 0.5 + 0.5) * 255; d[i + 1] = (ny * il * 0.5 + 0.5) * 255; d[i + 2] = (il * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
  }
  g.putImageData(im, 0, 0); return c;
}
function toTex(img, srgb, wrap = true) {
  const t = new THREE.Texture(img); t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; t.userData.shared = true; return t;
}
// design/tex/<name>.jpg replaces the procedural colour map (normal + roughness are derived from it)
const OVR = new Map();
let TEX_DIR = null;   // a directory listing of design/ (dev server) says whether tex/ exists, so missing overrides cost no 404s
function texDirHas(name) {
  if (!TEX_DIR && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) TEX_DIR = Promise.resolve(false);   // overrides are a development aid only
  if (!TEX_DIR) TEX_DIR = fetch(new URL('../design/', import.meta.url).href, { cache: 'no-store' })
    .then((r) => (r.ok ? r.text() : null)).then((t) => (t == null ? false : /Directory listing|Index of/i.test(t) ? /href="tex\/?"/i.test(t) : true)).catch(() => false);   // no design/ folder (the published site): no overrides
  return TEX_DIR;
}
function probeTex(name) {
  if (!OVR.has(name)) {
    let url; try { url = new URL(`../design/tex/${name}.jpg`, import.meta.url).href; } catch (e) { url = null; }
    OVR.set(name, !url ? Promise.resolve(null) : texDirHas(name).then((has) => (has ? fetch(url, { method: 'HEAD', cache: 'no-store' }) : { ok: false }))
      .then((r) => (r.ok ? new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = url; }) : null))
      .catch(() => null));
  }
  return OVR.get(name);
}
function overrideTex(name, s, nk) {
  probeTex(name).then((im) => {
    if (!im) return;
    const w = Math.min(1024, im.naturalWidth), h = Math.min(1024, im.naturalHeight), c = cnv(w, h), g = c.getContext('2d'); g.drawImage(im, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data, H = new Float32Array(w * h), Rf = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) { const l = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255; H[i] = l; Rf[i] = 0.95 - l * 0.4; }
    s.map.image = c; s.map.needsUpdate = true;
    s.normalMap.image = normalCanvas(w, h, H, nk); s.normalMap.needsUpdate = true;
    s.roughnessMap.image = arrCanvas(w, h, Rf, 1); s.roughnessMap.needsUpdate = true;
  }).catch(() => {});
}
function texSet(name, w, h, gen, o = {}) {
  return cached('tex:' + name, () => {
    const r = gen(w, h), n = w * h; let mr = 0, mg = 0, mb = 0;
    for (let i = 0; i < n * 3; i += 3) { mr += r.C[i]; mg += r.C[i + 1]; mb += r.C[i + 2]; }
    const wrap = !o.clamp;
    const s = { mean: [mr / n, mg / n, mb / n], map: toTex(arrCanvas(w, h, r.C, 3), true, wrap), normalMap: toTex(normalCanvas(w, h, r.H, o.nk || 4, !o.noWrapY), false, wrap), roughnessMap: toTex(arrCanvas(w, h, r.Rf, 1), false, wrap) };
    if (r.E) s.emissiveMap = toTex(arrCanvas(w, h, r.E, 3), true, wrap);
    if (o.override) overrideTex(o.override, s, o.nk || 4);
    return s;
  });
}
function crackLines(C, H, W, Hh, n, seed, o = {}) {   // thin random-walk cracks drawn into rgb + height
  const r = R(seed);
  for (let k = 0; k < n; k++) {
    let x = r() * W, y = (o.y0 ?? 0) * Hh + r() * ((o.y1 ?? 1) - (o.y0 ?? 0)) * Hh, a = r() * Math.PI * 2; const len = 30 + r() * (o.len || 120);
    for (let s = 0; s < len; s++) {
      a += (r() - 0.5) * 0.6; if (o.vertical) a = lerp(a, Math.PI / 2 * (a > 0 ? 1 : -1), 0.15);
      x += Math.cos(a); y += Math.sin(a);
      const xi = ((Math.round(x) % W) + W) % W, yi = Math.round(y); if (yi < 0 || yi >= Hh) break;
      const i = yi * W + xi, dk = o.dark ?? 0.45;
      C[i * 3] *= dk; C[i * 3 + 1] *= dk; C[i * 3 + 2] *= dk; H[i] *= 0.4;
    }
  }
}

const TX = {
  // irregular wet flagstones with dark mortar, moss and stains — tile = 4 m
  flag: () => texSet('flag', 1024, 1024, (W, Hh) => {
    const N = 7, r = R(17), pts = [], ton = [], hue = [], mossy = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { pts.push((i + 0.18 + r() * 0.64) / N, (j + 0.18 + r() * 0.64) / N); ton.push(0.84 + r() * 0.32); hue.push(r() - 0.5); mossy.push(r()); }
    const F1 = field(3, 4, 5), F2 = field(5, 8, 4), F3 = field(7, 3, 3), FW = field(9, 16, 3);
    const C = new Float32Array(W * Hh * 3), H = new Float32Array(W * Hh), Rf = new Float32Array(W * Hh);
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      const u = x / W, v = y / Hh;
      const wu = u + (fs(FW, u, v) - 0.5) * 0.03, wv = v + (fs(FW, u + 0.37, v + 0.71) - 0.5) * 0.03;
      const ci = Math.floor(wu * N), cj = Math.floor(wv * N); let d1 = 9, d2 = 9, id = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = ci + di, jj = cj + dj, mi = ((ii % N) + N) % N, mj = ((jj % N) + N) % N, k = mj * N + mi;
        const dx = wu - (pts[k * 2] + (ii - mi) / N), dy = wv - (pts[k * 2 + 1] + (jj - mj) / N), dd = dx * dx + dy * dy;
        if (dd < d1) { d2 = d1; d1 = dd; id = k; } else if (dd < d2) d2 = dd;
      }
      const edge = (Math.sqrt(d2) - Math.sqrt(d1)) * 0.5 * 4;   // metres to the joint
      const n1 = fs(F1, u, v), n2 = fs(F2, u, v), n3 = fs(F3, u, v), gr = grain(), i3 = (y * W + x) * 3, i1 = y * W + x;
      const mw = 0.006 + n2 * 0.009, moss = sstep(0.5, 0.85, mossy[id] * 0.55 + n2 * 0.7);
      let r_, g_, b_;
      if (edge < mw) {
        r_ = lerp(0.07, 0.13, moss); g_ = lerp(0.075, 0.155, moss); b_ = lerp(0.08, 0.1, moss);
        r_ += gr * 0.03; g_ += gr * 0.03; b_ += gr * 0.02;
        H[i1] = 0.05 + moss * 0.28 + gr * 0.05; Rf[i1] = 0.92;
      } else {
        const bev = sstep(mw, mw + 0.03, edge), wet = sstep(0.5, 0.78, n3);
        let t = ton[id] * (0.84 + 0.3 * n1) * (0.88 + 0.12 * bev) * (1 - 0.3 * sstep(0.58, 0.85, n2)) * (1 - wet * 0.12);
        t += 0.05 * sstep(0.7, 0.95, n1);
        r_ = (0.2 + hue[id] * 0.025) * t; g_ = 0.214 * t; b_ = (0.235 - hue[id] * 0.025) * t;
        const me = (1 - sstep(mw, mw + 0.02, edge)) * moss;
        r_ = lerp(r_, 0.13, me * 0.7); g_ = lerp(g_, 0.16, me * 0.7); b_ = lerp(b_, 0.1, me * 0.7);
        r_ += (gr - 0.5) * 0.035; g_ += (gr - 0.5) * 0.035; b_ += (gr - 0.5) * 0.035;
        H[i1] = 0.55 + 0.35 * bev + 0.1 * n1 + gr * 0.04; Rf[i1] = clamp(0.62 - wet * 0.34 + gr * 0.08 + me * 0.25, 0.15, 1);
      }
      C[i3] = r_; C[i3 + 1] = g_; C[i3 + 2] = b_;
    }
    crackLines(C, H, W, Hh, 14, 5, { len: 90 });
    return { C, H, Rf };
  }, { nk: 5, override: 'flagstone' }),

  // grey plaster: rain streaks from the top, rising damp, brick showing through near the bottom — 4 m wide × 2.6 m tall
  plaster: () => texSet('plaster', 1024, 512, (W, Hh) => {
    const F1 = field(21, 3, 5), F2 = field(22, 6, 4), FS = field(23, 48, 2), F4 = field(24, 8, 3), r = R(29);
    const patches = [{ cx: 0.3, cy: 0.5, rx: 0.95, ry: 0.32, s: 2 }, { cx: 0.78, cy: 1.15, rx: 0.32, ry: 0.15, s: 7 }];   // metres: a wide patch of fallen plaster just above the plinth, one small one
    const C = new Float32Array(W * Hh * 3), H = new Float32Array(W * Hh), Rf = new Float32Array(W * Hh);
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      const u = x / W, v = y / Hh, hgt = (1 - v) * 2.6, i1 = y * W + x, i3 = i1 * 3, gr = grain();
      let t = 0.86 + 0.22 * fs(F1, u, v);
      const dl = 0.45 + 0.55 * fs(F2, u, 0.13), damp = 1 - sstep(dl - 0.3, dl + 0.06, hgt);
      const streak = sstep(0.5, 0.86, fs(FS, u, 0.0)) * (0.35 + 0.65 * sstep(0.3, 2.6, hgt)) * (0.55 + 0.45 * fs(F4, u, v * 0.4));
      t *= 1 - 0.3 * streak; t *= 1 - 0.32 * damp; t *= 1 - 0.35 * sstep(2.4, 2.6, hgt);
      let r_ = 0.56 * t, g_ = 0.565 * t, b_ = 0.57 * t; r_ -= damp * 0.03; b_ -= damp * 0.02;
      let h_ = 0.6 + 0.08 * fs(F1, u * 2, v * 2) + gr * 0.04;
      for (const p of patches) {
        const dxm = ((((u - p.cx) % 1) + 1.5) % 1 - 0.5) * 4, dym = hgt - p.cy;
        const e = (dxm / p.rx) ** 2 + (dym / p.ry) ** 2 + (fs(F2, u * 3 + p.s, v * 3) - 0.5) * 1.3 + (fs(F4, u * 2 + p.s, v * 2) - 0.5) * 0.8;
        if (e < 1) {
          if (e > 0.86) { r_ *= 1.08; g_ *= 1.08; b_ *= 1.08; h_ = 0.72; }
          else {
            const row = Math.floor(hgt / 0.075), off = (row % 2) * 0.11, bx = ((u * 4 + off) % 0.22 + 0.22) % 0.22, by = hgt % 0.075;
            if (bx < 0.012 || by < 0.011) { r_ = 0.25; g_ = 0.245; b_ = 0.235; h_ = 0.18; }
            else { const bt = 0.75 + 0.3 * ih(Math.floor((u * 4 + off) / 0.22), row, 3), film = 0.35 * sstep(0.4, 0.85, e); r_ = lerp(0.235 * bt, r_, film); g_ = lerp(0.215 * bt, g_, film); b_ = lerp(0.205 * bt, b_, film);  h_ = 0.3 + gr * 0.05; }   // muted brick: reads as fallen plaster, not rust spots
            r_ *= 1 - damp * 0.35; g_ *= 1 - damp * 0.35; b_ *= 1 - damp * 0.35;
          }
          break;
        }
      }
      C[i3] = r_ + (gr - 0.5) * 0.03; C[i3 + 1] = g_ + (gr - 0.5) * 0.03; C[i3 + 2] = b_ + (gr - 0.5) * 0.03;
      H[i1] = h_; Rf[i1] = 0.9 - damp * 0.18;
    }
    crackLines(C, H, W, Hh, 9, 31, { vertical: true, len: 110, dark: 0.55 });
    return { C, H, Rf };
  }, { nk: 4, override: 'plaster', noWrapY: true }),

  // dark curved roof tiles, channels running down the slope — 1 m
  roof: () => texSet('roof', 512, 512, (W, Hh) => {
    const F1 = field(41, 4, 4), C = new Float32Array(W * Hh * 3), H = new Float32Array(W * Hh), Rf = new Float32Array(W * Hh);
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      const u = x / W, v = 1 - y / Hh, i1 = y * W + x, i3 = i1 * 3, gr = grain();
      const cu = u * 4, ph = cu - Math.floor(cu), col = Math.floor(cu), cv = v * 3, course = Math.floor(cv), pv = cv - course;
      const convex = ph < 0.38; let h_;
      if (convex) h_ = 0.5 + 0.5 * Math.sqrt(Math.max(0, 1 - ((ph - 0.19) / 0.19) ** 2)); else h_ = 0.35 - 0.14 * Math.sin(Math.PI * (ph - 0.38) / 0.62);
      h_ += 0.1 * pv;
      let t = (0.82 + 0.32 * ih(col, course, convex ? 5 : 6)) * (convex ? 1.12 : 0.86) * (pv > 0.92 ? 0.55 : 1) * (0.88 + 0.24 * fs(F1, u, v));
      const lich = sstep(0.74, 0.86, fs(F1, u * 2 + 0.3, v * 2));
      let r_ = lerp(0.13 * t, 0.3, lich * 0.6), g_ = lerp(0.14 * t, 0.32, lich * 0.6), b_ = lerp(0.155 * t, 0.27, lich * 0.6);
      C[i3] = r_ + gr * 0.02; C[i3 + 1] = g_ + gr * 0.02; C[i3 + 2] = b_ + gr * 0.02;
      H[i1] = h_ + gr * 0.03; Rf[i1] = convex ? 0.5 : 0.35;
    }
    return { C, H, Rf };
  }, { nk: 6, override: 'roof' }),

  // bone-white dead wood: silvery grain with long interrupted fissures — u wraps around the branch, v = 1.2 m
  bark: () => texSet('bark', 512, 1024, (W, Hh) => {
    const F1 = field(51, 3, 4), FG = field(52, 96, 2), F2 = field(54, 6, 4), F3 = field(55, 12, 3);
    const C = new Float32Array(W * Hh * 3), H = new Float32Array(W * Hh), Rf = new Float32Array(W * Hh);
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      const u = x / W, v = y / Hh, i1 = y * W + x, i3 = i1 * 3, gr = grain();
      const fib = fs(FG, u, v * 0.05), wv = fs(F2, u * 0.5, v * 0.7);
      const cu = u * 5 + (wv - 0.5) * 0.9, cd = Math.abs(cu - Math.floor(cu) - 0.5), on = sstep(0.42, 0.55, fs(F3, Math.floor(cu) / 5 + 0.1, v * 1.5));
      const cw = 0.025 + 0.03 * fs(F1, u * 3, v * 2), crack = (1 - sstep(cw * 0.4, cw, cd)) * on;
      const grey = sstep(0.55, 0.85, fs(F1, u, v)), stain = sstep(0.62, 0.9, fs(F3, u * 0.5, v * 0.25));
      let t = (0.86 + 0.14 * fs(F1, u * 2, v * 2)) * (0.9 + 0.16 * fib) * (1 - 0.18 * grey) * (1 - 0.22 * stain);
      let r_ = 0.86 * t, g_ = 0.84 * t, b_ = 0.79 * t;
      r_ = lerp(r_, 0.3, crack); g_ = lerp(g_, 0.29, crack); b_ = lerp(b_, 0.27, crack);
      C[i3] = r_ + (gr - 0.5) * 0.03; C[i3 + 1] = g_ + (gr - 0.5) * 0.03; C[i3 + 2] = b_ + (gr - 0.5) * 0.03;
      H[i1] = 0.7 - 0.55 * crack + 0.2 * fib; Rf[i1] = 0.8;
    }
    return { C, H, Rf };
  }, { nk: 3, override: 'bark' }),

  // old weathered planks, grain along v — 1 m
  wood: () => texSet('wood', 512, 512, (W, Hh) => {
    const F1 = field(61, 4, 4), FG = field(62, 96, 2), F2 = field(63, 3, 4);
    const C = new Float32Array(W * Hh * 3), H = new Float32Array(W * Hh), Rf = new Float32Array(W * Hh);
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      const u = x / W, v = y / Hh, i1 = y * W + x, i3 = i1 * 3, gr = grain();
      const pu = u * 5, pk = Math.floor(pu), pf = pu - pk, gap = pf < 0.025 || pf > 0.985;
      const gline = fs(FG, u + pk * 0.13, v * 0.05), rot = sstep(0.68, 0.86, fs(F2, u, v));
      let t = (0.78 + 0.4 * ih(pk, 1, 9)) * (0.82 + 0.3 * gline) * (0.9 + 0.2 * fs(F1, u, v)) * (1 - 0.45 * rot);
      let r_ = 0.33 * t, g_ = 0.3 * t, b_ = 0.27 * t; g_ += rot * 0.015;
      if (gap) { r_ = 0.06; g_ = 0.055; b_ = 0.05; }
      C[i3] = r_ + (gr - 0.5) * 0.03; C[i3 + 1] = g_ + (gr - 0.5) * 0.03; C[i3 + 2] = b_ + (gr - 0.5) * 0.03;
      H[i1] = gap ? 0.1 : 0.6 + 0.25 * gline - rot * 0.2; Rf[i1] = 0.85 - rot * 0.1;
    }
    return { C, H, Rf };
  }, { nk: 4, override: 'wood' }),

  // dark ashlar blocks — 2 m
  stone: () => texSet('stone', 512, 512, (W, Hh) => {
    const F1 = field(71, 4, 5), F2 = field(72, 8, 3), r = R(73), rows = 5, rowsB = [];
    for (let j = 0; j < rows; j++) { const cuts = [0]; let x = r() * 0.3; while (x < 1) { cuts.push(x); x += 0.28 + r() * 0.3; } cuts.push(1); rowsB.push(cuts.slice(1, -1)); }
    const C = new Float32Array(W * Hh * 3), H = new Float32Array(W * Hh), Rf = new Float32Array(W * Hh);
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      const u = x / W, v = y / Hh, i1 = y * W + x, i3 = i1 * 3, gr = grain(), j = Math.floor(v * rows), fv = v * rows - j;
      const cuts = rowsB[j]; let k = 0, dEdge = Math.min(fv, 1 - fv) * 0.4;
      for (let c = 0; c < cuts.length; c++) { if (u > cuts[c]) k = c + 1; dEdge = Math.min(dEdge, Math.abs(u - cuts[c]) * 2); }
      dEdge = Math.min(dEdge, Math.min(u, 1 - u) * 2 + 1);
      const mortar = dEdge < 0.012 + 0.006 * fs(F2, u, v), bev = sstep(0.012, 0.05, dEdge);
      let t = (0.75 + 0.45 * ih(k, j, 11)) * (0.85 + 0.25 * fs(F1, u, v)) * (0.82 + 0.18 * bev);
      let r_ = 0.27 * t, g_ = 0.27 * t, b_ = 0.285 * t;
      if (mortar) { r_ = 0.1; g_ = 0.1; b_ = 0.1; }
      C[i3] = r_ + (gr - 0.5) * 0.04; C[i3 + 1] = g_ + (gr - 0.5) * 0.04; C[i3 + 2] = b_ + (gr - 0.5) * 0.04;
      H[i1] = mortar ? 0.1 : 0.55 + 0.35 * bev + 0.12 * fs(F1, u * 2, v * 2); Rf[i1] = 0.8;
    }
    return { C, H, Rf };
  }, { nk: 4 }),

  // hall facade atlas: 4 bays (door, window, plain, lit window), each 256 px wide; v 0..1 = base..eave
  facade: () => texSet('facade', 1024, 512, (W, Hh) => {
    const c = cnv(W, Hh), g = c.getContext('2d'), hc = cnv(W, Hh), hg = hc.getContext('2d'), ec = cnv(W, Hh), eg = ec.getContext('2d');
    eg.fillStyle = '#000'; eg.fillRect(0, 0, W, Hh);
    const rect = (ctx, col, x, y, w, h) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
    const timber = (x, y, w, h) => { rect(g, '#2d2722', x, y, w, h); rect(hg, '#c8c8c8', x, y, w, h); };
    const lattice = (x, y, w, h, lit) => {
      timber(x - 7, y - 7, w + 14, h + 14);
      rect(g, lit ? '#d8c296' : '#a49b87', x, y, w, h); rect(hg, '#5a5a5a', x, y, w, h);
      if (lit) rect(eg, '#ffa24e', x, y, w, h);
      for (let xx = x + 15; xx < x + w - 4; xx += 16) { rect(g, '#2d2722', xx, y, 3, h); rect(hg, '#b0b0b0', xx, y, 3, h); if (lit) rect(eg, '#000', xx, y, 3, h); }
      for (let yy = y + 19; yy < y + h - 4; yy += 20) { rect(g, '#2d2722', x, yy, w, 3); rect(hg, '#b0b0b0', x, yy, w, 3); if (lit) rect(eg, '#000', x, yy, w, 3); }
    };
    for (let k = 0; k < 4; k++) {
      const x0 = k * 256;
      rect(g, '#8e8b84', x0, 0, 256, Hh); rect(hg, '#909090', x0, 0, 256, Hh);
      if (k === 0) { lattice(x0 + 44, 64, 78, 290); lattice(x0 + 134, 64, 78, 290); timber(x0 + 37, 360, 182, 120); rect(g, '#3a332c', x0 + 48, 372, 74, 96); rect(g, '#3a332c', x0 + 134, 372, 74, 96); }
      else if (k === 1 || k === 3) { timber(x0, 300, 256, 16); lattice(x0 + 60, 96, 136, 160, k === 3); }
      else { timber(x0, 250, 256, 14); }
      timber(x0, 0, 256, 34); timber(x0, Hh - 34, 256, 34); timber(x0, 0, 20, Hh); timber(x0 + 236, 0, 20, Hh);
    }
    const C = canvasArr(c), Hc = canvasArr(hc), E = canvasArr(ec), H = new Float32Array(W * Hh), Rf = new Float32Array(W * Hh);
    const FS = field(81, 64, 2), F1 = field(82, 4, 4);
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      const u = x / W, v = y / Hh, i1 = y * W + x, i3 = i1 * 3, gr = grain();
      const streak = sstep(0.55, 0.9, fs(FS, u, 0)) * (1 - v) * 0.35, grime = sstep(0.6, 1.0, v) * 0.3, n = 0.88 + 0.22 * fs(F1, u, v);
      const t = n * (1 - streak) * (1 - grime);
      C[i3] *= t; C[i3 + 1] *= t; C[i3 + 2] *= t; C[i3] += (gr - 0.5) * 0.03; C[i3 + 1] += (gr - 0.5) * 0.03; C[i3 + 2] += (gr - 0.5) * 0.03;
      H[i1] = Hc[i3] + gr * 0.03; Rf[i1] = 0.85;
      E[i3] *= 0.8 + 0.2 * fs(F1, u * 3, v * 3); E[i3 + 1] *= 0.8 + 0.2 * fs(F1, u * 3, v * 3); E[i3 + 2] *= 0.8;
    }
    return { C, H, Rf, E };
  }, { nk: 3, clamp: true }),

  // light cloth with vertical folds and a faded brush emblem (tinted by the prop colour)
  cloth: () => texSet('cloth', 256, 512, (W, Hh) => {
    const c = cnv(W, Hh), g = c.getContext('2d');
    g.fillStyle = '#e6e0dc'; g.fillRect(0, 0, W, Hh);
    g.strokeStyle = 'rgba(30,10,12,0.55)'; g.lineWidth = 9; g.beginPath(); g.arc(W / 2, Hh * 0.36, 70, 0.2, Math.PI * 2 - 0.4); g.stroke();
    g.lineWidth = 4; g.strokeRect(14, 14, W - 28, Hh - 28);
    g.lineCap = 'round'; g.lineWidth = 14;
    for (const [a, b, cc, d] of [[W / 2, Hh * 0.27, W / 2, Hh * 0.46], [W / 2 - 40, Hh * 0.33, W / 2 + 40, Hh * 0.31], [W / 2 - 30, Hh * 0.43, W / 2 + 34, Hh * 0.41]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(cc, d); g.stroke(); }
    const C = canvasArr(c), H = new Float32Array(W * Hh), Rf = new Float32Array(W * Hh), F1 = field(91, 4, 4);
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      const u = x / W, v = y / Hh, i1 = y * W + x, i3 = i1 * 3, f = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 5 + Math.sin(v * 6) * 0.6 + fs(F1, u, v) * 2);
      const t = 0.8 + 0.2 * f; C[i3] *= t; C[i3 + 1] *= t; C[i3 + 2] *= t; H[i1] = f * 0.8 + grain() * 0.05; Rf[i1] = 0.9;
    }
    return { C, H, Rf };
  }, { nk: 2 }),

  // night city facade: window grid, random lit windows (emissive) — 8 m × 16 m
  city: () => texSet('city', 256, 512, (W, Hh) => {
    const c = cnv(W, Hh), g = c.getContext('2d'), ec = cnv(W, Hh), eg = ec.getContext('2d'), hc = cnv(W, Hh), hg = hc.getContext('2d'), r = R(97);
    g.fillStyle = '#25282e'; g.fillRect(0, 0, W, Hh); eg.fillStyle = '#000'; eg.fillRect(0, 0, W, Hh); hg.fillStyle = '#999'; hg.fillRect(0, 0, W, Hh);
    const cw = W / 4, fh = Hh / 5;
    for (let f = 0; f < 5; f++) {
      g.fillStyle = '#1b1d22'; g.fillRect(0, f * fh + fh - 6, W, 6);
      for (let k = 0; k < 4; k++) {
        const x = k * cw + 6, y = f * fh + 14, w = cw - 12, h = fh - 30;
        g.fillStyle = '#0d1016'; g.fillRect(x, y, w, h); hg.fillStyle = '#444'; hg.fillRect(x, y, w, h);
        const q = r();
        if (q < 0.42) {
          const warm = r() < 0.65, lv = 0.45 + r() * 0.55, blind = r() < 0.4 ? h * (0.2 + r() * 0.5) : 0;
          const col = warm ? `rgb(${255 * lv | 0},${190 * lv | 0},${120 * lv | 0})` : `rgb(${170 * lv | 0},${205 * lv | 0},${255 * lv | 0})`;
          eg.fillStyle = col; eg.fillRect(x, y + blind, w, h - blind); g.fillStyle = col; g.fillRect(x, y + blind, w, h - blind);
          if (blind) { g.fillStyle = '#3a3a40'; g.fillRect(x, y, w, blind); }
        }
        g.fillStyle = '#383c44'; g.fillRect(x + w / 2 - 1, y, 2, h);
      }
    }
    const C = canvasArr(c), E = canvasArr(ec), Hc = canvasArr(hc), H = new Float32Array(W * Hh), Rf = new Float32Array(W * Hh);
    for (let i = 0; i < W * Hh; i++) { H[i] = Hc[i * 3]; Rf[i] = Hc[i * 3] < 0.4 ? 0.15 : 0.8; }
    return { C, H, Rf, E };
  }, { nk: 2 }),

  // street cross-section: x ∈ [-16, 16] across u, 8 m per v tile (asphalt, markings, curb, sidewalk)
  street: () => texSet('street', 1024, 256, (W, Hh) => {
    const F1 = field(101, 8, 4), C = new Float32Array(W * Hh * 3), H = new Float32Array(W * Hh), Rf = new Float32Array(W * Hh);
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      const u = x / W, v = y / Hh, X = u * 32 - 16, ax = Math.abs(X), Z = v * 8, i1 = y * W + x, i3 = i1 * 3, gr = grain(), n = fs(F1, u * 4, v);
      let r_, g_, b_, h_ = 0.5, rf = 0.3;
      if (ax < 3.6) {
        const t = 0.09 + 0.03 * n + gr * 0.04; r_ = t; g_ = t; b_ = t * 1.05; h_ = 0.4 + gr * 0.2; rf = 0.25 + n * 0.2;
        if (ax > 0.06 && ax < 0.16) { r_ = 0.55; g_ = 0.42; b_ = 0.12; rf = 0.4; }
        if (ax > 3.25 && ax < 3.38) { r_ = g_ = b_ = 0.6; rf = 0.45; }
        if (ax > 1.72 && ax < 1.84 && Z % 6 < 3) { r_ = g_ = b_ = 0.55; rf = 0.45; }
        r_ *= 0.92 + n * 0.16; g_ *= 0.92 + n * 0.16; b_ *= 0.92 + n * 0.16;
      } else if (ax < 3.85) { const t = 0.4 + gr * 0.05; r_ = g_ = b_ = t; h_ = 0.9; rf = 0.6; }
      else {
        const tx = ((ax - 3.85) % 0.6) / 0.6, tz = (Z % 0.6) / 0.6, joint = tx < 0.03 || tz < 0.03;
        const t = joint ? 0.12 : (0.26 + 0.08 * ih(Math.floor((ax - 3.85) / 0.6), Math.floor(Z / 0.6), 4)) * (0.9 + 0.2 * n);
        r_ = t; g_ = t; b_ = t * 1.04; h_ = joint ? 0.2 : 0.6; rf = 0.35 + n * 0.2;
      }
      C[i3] = r_; C[i3 + 1] = g_; C[i3 + 2] = b_; H[i1] = h_; Rf[i1] = rf;
    }
    return { C, H, Rf };
  }, { nk: 3 }),

  // fine grey detail for generic props — 1 m
  noise: () => texSet('noise', 256, 256, (W, Hh) => {
    const F1 = field(111, 4, 5), C = new Float32Array(W * Hh * 3), H = new Float32Array(W * Hh), Rf = new Float32Array(W * Hh);
    for (let i = 0; i < W * Hh; i++) { const u = (i % W) / W, v = Math.floor(i / W) / Hh, n = fs(F1, u, v), t = 0.82 + 0.3 * n + (grain() - 0.5) * 0.05; C[i * 3] = C[i * 3 + 1] = C[i * 3 + 2] = t; H[i] = n; Rf[i] = 0.7 + 0.2 * n; }
    return { C, H, Rf };
  }, { nk: 2 }),
};

function weedTex() {
  return cached('weedTex', () => {
    const c = cnv(128, 128), g = c.getContext('2d'), r = R(121);
    g.lineCap = 'round';
    for (let k = 0; k < 22; k++) {
      const x = 64 + (r() - 0.5) * 50, lean = (r() - 0.5) * 70, h = 40 + r() * 80, gcol = 55 + r() * 40, dry = r() < 0.35;
      g.strokeStyle = dry ? `rgb(${gcol * 1.05 | 0},${gcol | 0},${gcol * 0.7 | 0})` : `rgb(${gcol * 0.78 | 0},${gcol | 0},${gcol * 0.55 | 0})`; g.lineWidth = 1.5 + r() * 2.5;
      g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x + lean * 0.3, 128 - h * 0.6, x + lean, 128 - h); g.stroke();
    }
    return toTex(c, true, false);
  });
}
function blobTex() {   // soft irregular blob for stains
  return cached('blobTex', () => {
    const S = 256, c = cnv(S, S), g = c.getContext('2d'), im = g.createImageData(S, S), F = field(131, 4, 4);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = x / S - 0.5, dy = y / S - 0.5, a = Math.atan2(dy, dx), r = Math.hypot(dx, dy) * 2;
      const edge = 0.72 + 0.22 * fs(F, Math.cos(a) * 0.3 + 0.5, Math.sin(a) * 0.3 + 0.5), v = 1 - sstep(edge - 0.12, edge, r), i = (y * S + x) * 4;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = v * 255; im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0); return toTex(c, false, false);
  });
}
function memoryTex(theme) {   // a painted sliver of another life, for the memory shards (p07b)
  return cached('memory:' + theme, () => {
    const W = 512, H = 340, c = cnv(W, H), g = c.getContext('2d'), r = R(theme.length * 31 + 7);
    const sky = (a, b2) => { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, a); gr.addColorStop(1, b2); g.fillStyle = gr; g.fillRect(0, 0, W, H); };
    const fig = (x, y, h, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, y - h * 0.9, h * 0.1, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - h * 0.16, y); g.lineTo(x - h * 0.12, y - h * 0.78); g.lineTo(x + h * 0.12, y - h * 0.78); g.lineTo(x + h * 0.16, y); g.closePath(); g.fill(); };
    if (theme === 'banners') {
      sky('#5a0d16', '#1a0507');
      for (let i = 0; i < 6; i++) { const x = 40 + i * 82, top = 30 + (i % 2) * 18, len = 230; g.fillStyle = '#2a0b0e'; g.fillRect(x - 3, top - 20, 5, 330);
        g.fillStyle = i % 2 ? '#a3192b' : '#8a1222'; g.beginPath(); g.moveTo(x, top); for (let k = 0; k <= 10; k++) g.lineTo(x + 52 + Math.sin(k * 0.9 + i) * 8, top + k * len / 10); for (let k = 10; k >= 0; k--) g.lineTo(x + Math.sin(k * 0.9 + i) * 5 + (k === 10 ? 10 : 0), top + k * len / 10); g.closePath(); g.fill();
        g.strokeStyle = '#120304'; g.lineWidth = 4; g.beginPath(); g.arc(x + 27, top + 70, 15, 0, 7); g.stroke(); g.beginPath(); g.moveTo(x + 27, top + 52); g.lineTo(x + 27, top + 88); g.stroke(); }
    } else if (theme === 'balcony') {
      sky('#2b2630', '#0c0b10'); g.fillStyle = '#07070a'; g.fillRect(0, 230, W, 110); g.fillRect(0, 222, W, 10);
      for (let x = 10; x < W; x += 26) g.fillRect(x, 232, 5, 40);
      const aur = ['#ff3b3b', '#ff4a2a', '#c8e040', '#ff5030', '#e0e0e0', '#ff9a30', '#8a5cff', '#c040c0', '#ff3050', '#ff4040', '#40d8ff', '#ff7020'];
      for (let i = 0; i < 12; i++) { const x = 34 + i * 40, h = 70 + (i % 3) * 6; const gr = g.createRadialGradient(x, 222 - h * 0.5, 2, x, 222 - h * 0.5, h * 0.7); gr.addColorStop(0, aur[i] + 'aa'); gr.addColorStop(1, aur[i] + '00'); g.fillStyle = gr; g.fillRect(x - h, 222 - h * 1.3, h * 2, h * 1.4); fig(x, 222, h, '#050507'); }
    } else if (theme === 'sects') {
      sky('#8d96a3', '#3d434c');
      for (let i = 0; i < 3; i++) { const x0 = -40 + i * 190, y0 = 70 + i * 12; g.fillStyle = '#1d2026'; g.beginPath(); g.moveTo(x0, y0 + 40); g.quadraticCurveTo(x0 + 110, y0 - 10, x0 + 220, y0 + 40); g.lineTo(x0 + 200, y0 + 50); g.lineTo(x0 + 20, y0 + 50); g.closePath(); g.fill(); g.fillRect(x0 + 30, y0 + 50, 160, 60); }
      g.fillStyle = '#545b66'; g.fillRect(0, 200, W, 140);
      for (let row = 0; row < 4; row++) for (let i = 0; i < 9; i++) fig(40 + i * 54 + row * 10, 225 + row * 30, 34 + row * 5, '#121418');
    } else if (theme === 'army') {
      sky('#9a8f84', '#5a5049'); g.fillStyle = '#3a332e'; g.fillRect(0, 150, W, 190);
      for (let row = 0; row < 9; row++) { const y = 160 + row * row * 2.2 + row * 6, h = 10 + row * 4, n = 40 - row * 3; for (let i = 0; i < n; i++) { const x = (i + 0.5) * W / n + (row % 2) * 6; fig(x, y + h, h, '#050404'); g.strokeStyle = '#050404'; g.lineWidth = 1 + row * 0.2; g.beginPath(); g.moveTo(x + h * 0.2, y + h); g.lineTo(x + h * 0.25, y - h * 0.5); g.stroke(); if (r() < 0.2) { g.fillStyle = 'rgba(200,40,40,0.8)'; g.fillRect(x - 1, y - h * 0.15, 2, 2); } } }
    } else if (theme === 'plains') {
      sky('#c9ccc6', '#8f948c');
      const layer = (y, amp, col, seed) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 8) g.lineTo(x, y - amp * Math.abs(Math.sin(x * 0.011 + seed) + 0.5 * Math.sin(x * 0.031 + seed * 2))); g.lineTo(W, H); g.closePath(); g.fill(); };
      layer(150, 50, '#a3a89f', 1); layer(200, 60, '#7b8177', 2); layer(250, 70, '#525850', 3); layer(320, 90, '#262a25', 4);
      g.fillStyle = 'rgba(230,232,226,0.35)'; g.fillRect(0, 175, W, 30);
    } else { sky('#333', '#111'); }
    const v = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.62); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.6)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 2500; k++) { g.fillStyle = `rgba(255,255,255,${r() * 0.05})`; g.fillRect(r() * W, r() * H, 1, 1); }
    return toTex(c, true, false);
  });
}
function glyphTex(kind) {
  return cached('glyph:' + kind, () => {
    const c = cnv(256, 256), g = c.getContext('2d');
    g.strokeStyle = kind === 'lock' ? 'rgba(170,160,190,1)' : 'rgba(232,224,255,1)'; g.fillStyle = g.strokeStyle;
    g.lineWidth = 11; g.lineCap = 'round'; g.lineJoin = 'round'; g.shadowColor = 'rgba(200,180,255,0.9)'; g.shadowBlur = 14;
    const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    if (kind === 'spiral') { g.beginPath(); for (let t = 0; t < 6 * Math.PI; t += 0.05) { const r = 6 + t * 5.2, x = 128 + r * Math.cos(t), y = 128 + r * Math.sin(t); t ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
    else if (kind === 'blade') {
      for (const s of [1, -1]) { g.beginPath(); g.moveTo(128 - s * 78, 50); g.lineTo(128 + s * 70, 200); g.stroke(); g.beginPath(); g.moveTo(128 + s * 44, 168 - 6); g.lineTo(128 + s * 82, 150 + 12); g.stroke(); }
    } else if (kind === 'fist') {
      rr(70, 92, 116, 104, 26); g.stroke();
      for (let i = 0; i < 4; i++) { rr(72 + i * 28, 70, 26, 44, 12); g.stroke(); }
      g.beginPath(); g.moveTo(70, 150); g.quadraticCurveTo(110, 136, 136, 150); g.stroke();
      g.beginPath(); g.moveTo(98, 196); g.lineTo(98, 226); g.moveTo(160, 196); g.lineTo(160, 226); g.stroke();
    } else if (kind === 'lock') {
      g.beginPath(); g.arc(128, 112, 40, Math.PI, 0); g.lineTo(168, 132); g.moveTo(88, 132); g.lineTo(88, 112); g.stroke();
      rr(70, 128, 116, 92, 12); g.stroke(); g.beginPath(); g.arc(128, 166, 10, 0, 2 * Math.PI); g.fill(); g.fillRect(124, 170, 8, 24);
    }
    return toTex(c, true, false);
  });
}
function haloTex() {
  return cached('haloTex', () => { const c = cnv(64, 8), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 8); return toTex(c, false, false); });
}
function screenTex(hex) {   // a dim code-editor screen
  return cached('screen:' + hex, () => {
    const c = cnv(256, 160), g = c.getContext('2d'), r = R(141), [cr, cg, cb] = hexRGB(hex);
    g.fillStyle = `rgb(${cr * 40 | 0},${cg * 50 | 0},${cb * 80 | 0})`; g.fillRect(0, 0, 256, 160);
    g.fillStyle = `rgba(${cr * 255 | 0},${cg * 255 | 0},${cb * 255 | 0},0.25)`; g.fillRect(0, 0, 256, 12);
    const cols = ['#9fd0ff', '#ffffff', '#7fe0c0', '#ffcf7a', '#c7a6ff'];
    for (let y = 20; y < 156; y += 7) { let x = 10 + (r() * 4 | 0) * 8; while (x < 240 && r() < 0.8) { const w = 8 + r() * 40; g.fillStyle = cols[r() * 5 | 0]; g.globalAlpha = 0.55; g.fillRect(x, y, w, 3); x += w + 5; } }
    g.globalAlpha = 1; return toTex(c, true, false);
  });
}
function signTex(seed, hex) {   // vertical neon sign with blocky glyphs
  return cached('sign:' + seed + hex, () => {
    const c = cnv(64, 256), g = c.getContext('2d'), r = R(seed);
    g.fillStyle = '#05060a'; g.fillRect(0, 0, 64, 256); g.strokeStyle = hex; g.lineWidth = 3; g.strokeRect(4, 4, 56, 248); g.fillStyle = hex;
    for (let k = 0; k < 4; k++) { const y = 18 + k * 58; for (let s = 0; s < 4; s++) { const vx = r() < 0.5; g.fillRect(14 + r() * 26, y + r() * 30, vx ? 5 : 22 + r() * 10, vx ? 22 + r() * 14 : 5); } }
    return toTex(c, true, false);
  });
}
function cityViewTex() {   // night city seen through the apartment window
  return cached('cityView', () => {
    const c = cnv(512, 512), g = c.getContext('2d'), r = R(151), gr = g.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, '#060b18'); gr.addColorStop(0.65, '#16203a'); gr.addColorStop(1, '#3a2a30'); g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
    for (let k = 0; k < 26; k++) {
      const x = r() * 512, w = 30 + r() * 70, top = 120 + r() * 280; g.fillStyle = `rgb(${10 + r() * 12 | 0},${12 + r() * 14 | 0},${22 + r() * 16 | 0})`; g.fillRect(x, top, w, 512 - top);
      for (let y = top + 6; y < 512; y += 9) for (let xx = x + 4; xx < x + w - 4; xx += 7) if (r() < 0.3) { g.fillStyle = r() < 0.7 ? 'rgba(255,200,130,0.85)' : 'rgba(170,210,255,0.85)'; g.fillRect(xx, y, 3, 4); }
    }
    g.strokeStyle = 'rgba(180,200,230,0.14)'; g.lineWidth = 1.5; for (let k = 0; k < 90; k++) { const x = r() * 512, y = r() * 512; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 6, y + 20 + r() * 40); g.stroke(); }
    return toTex(c, true, false);
  });
}
// courtyard ambient occlusion: dark bands at the wall feet, under the tree, the lantern and the jars (14 m × 14 m)
function yardAO() {
  return cached('yardAO', () => {
    const S = 512, c = cnv(S, S), g = c.getContext('2d'), P = (m) => ((m + 7) / 14) * S;
    g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
    const band = (x0, z0, x1, z1, gx0, gz0, gx1, gz1) => { const gr = g.createLinearGradient(P(gx0), P(gz0), P(gx1), P(gz1)); gr.addColorStop(0, 'rgba(0,0,0,0.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(P(x0), P(z0), P(x1) - P(x0), P(z1) - P(z0)); };
    band(-6, -6, 6, -4.9, 0, -5.8, 0, -4.9); band(-6, -6, -4.9, 6, -5.8, 0, -4.9, 0); band(4.9, -6, 6, 6, 5.8, 0, 4.9, 0);
    band(-6, 4.9, -0.9, 6, 0, 5.8, 0, 4.9); band(0.9, 4.9, 6, 6, 0, 5.8, 0, 4.9);
    const blob = (x, z, r, a) => { const gr = g.createRadialGradient(P(x), P(z), 0, P(x), P(z), (r / 14) * S); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S); };
    blob(0, -3, 1.9, 0.55); blob(-4.9, -4.9, 0.8, 0.5); blob(4.85, -4.75, 1.0, 0.5); blob(0, 6, 1.3, 0.35);
    const t = toTex(c, false, false); t.channel = 1; return t;
  });
}

// ------------------------------------------------------------------ materials (shared, cached by key)
const MATS = new Map();
const SHADOW = { glass: [false, false], halo: [false, false], ground: [false, true], groundYard: [false, true], floorStone: [false, true], weed: [false, false], glow: [false, false], sign: [false, false], cityView: [false, false], rock: [false, true], cloth: [true, true], city: [false, true], cityGround: [false, true] };
function std(o) { return new THREE.MeshStandardMaterial(o); }
function texMat(t, o = {}) { return std({ map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, roughness: 1, ...o }); }
function mat(key) {
  let m = MATS.get(key); if (m) return m;
  const [kind, arg] = key.split('|');
  switch (kind) {
    case 'ground': m = texMat(TX.flag(), { normalScale: new THREE.Vector2(1.3, 1.3) }); break;
    case 'groundYard': m = texMat(TX.flag(), { normalScale: new THREE.Vector2(1.3, 1.3), aoMap: yardAO(), aoMapIntensity: 1 }); break;
    case 'plaster': m = texMat(TX.plaster(), { vertexColors: true }); break;
    case 'roof': m = texMat(TX.roof(), { vertexColors: true, normalScale: new THREE.Vector2(1.4, 1.4) }); break;
    case 'wood': m = texMat(TX.wood(), { vertexColors: true }); break;
    case 'stone': m = texMat(TX.stone(), { vertexColors: true }); break;
    case 'facade': { const t = TX.facade(); m = texMat(t, { vertexColors: true, emissiveMap: t.emissiveMap, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 0.9 }); break; }
    case 'bark': m = texMat(TX.bark(), { vertexColors: true, normalScale: new THREE.Vector2(1.1, 1.1) }); break;
    case 'bone': m = texMat(TX.bark(), { color: new THREE.Color('#cfcdc6'),   // dim grey bone in the rain (script p01)
                  vertexColors: true, normalScale: new THREE.Vector2(0.5, 0.5) }); break;
    case 'rock': m = std({ vertexColors: true, flatShading: true, roughness: 0.88 }); break;
    case 'metal': m = std({ color: '#2a2a2d', roughness: 0.55, metalness: 0.7 }); break;
    case 'jar': m = std({ color: '#3b2a20', roughness: 0.22, side: THREE.DoubleSide, map: TX.noise().map }); break;
    case 'weed': m = std({ map: weedTex(), vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 }); break;
    case 'cloth': m = texMat(TX.cloth(), { vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 }); break;
    case 'city': { const t = TX.city(); m = texMat(t, { vertexColors: true, emissiveMap: t.emissiveMap, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 1.6 }); break; }
    case 'cityGround': m = texMat(TX.street(), { normalScale: new THREE.Vector2(0.6, 0.6) }); break;
    case 'floorStone': { const t = TX.stone(); m = texMat(t, { color: new THREE.Color(arg || '#0B0B0C').multiplyScalar(1 / Math.max(0.05, toLin(t.mean[0]))), roughness: 0.75, normalScale: new THREE.Vector2(0.45, 0.45) }); break; }
    case 'paint': m = std({ color: arg, map: TX.noise().map, roughness: 0.72 }); break;
    case 'obsidian': { const t = TX.stone(); m = texMat(t, { color: new THREE.Color(arg).multiplyScalar(0.9 / Math.max(0.03, toLin(t.mean[0]))), roughness: 0.6 }); break; }
    case 'gloss': m = std({ color: arg, roughness: 0.18 }); break;
    case 'glaze': m = new THREE.MeshPhysicalMaterial({ color: arg, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.08 }); break;
    case 'glow': m = new THREE.MeshBasicMaterial({ color: new THREE.Color(arg).multiplyScalar(2.6) }); break;
    case 'pill': m = std({ color: arg, emissive: arg, emissiveIntensity: 0.9, roughness: 0.3 }); break;
    case 'holo': m = std({ color: arg, emissive: arg, emissiveIntensity: 1.1, transparent: true, opacity: 0.72, roughness: 0.2, depthWrite: false }); break;
    case 'card': m = std({ color: arg, emissive: arg, emissiveIntensity: lumS(arg) > 0.7 ? 0.55 : 0.18, side: THREE.DoubleSide, roughness: 0.6 }); break;
    case 'stain': m = std({ color: arg, alphaMap: blobTex(), transparent: true, depthWrite: false, roughness: 0.15, polygonOffset: true, polygonOffsetFactor: -2 }); break;
    case 'umbrella': m = std({ color: arg, roughness: 0.28, side: THREE.DoubleSide, flatShading: true }); break;
    case 'halo': m = new THREE.MeshBasicMaterial({ color: arg, alphaMap: haloTex(), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); break;
    case 'sign': m = new THREE.MeshBasicMaterial({ map: signTex(+arg.split('/')[0], arg.split('/')[1]), color: new THREE.Color(2.2, 2.2, 2.2) }); break;
    case 'screen': m = new THREE.MeshBasicMaterial({ map: screenTex(arg), color: new THREE.Color(1.8, 1.8, 1.8) }); break;
    case 'cityView': m = new THREE.MeshBasicMaterial({ map: cityViewTex(), color: new THREE.Color(1.3, 1.3, 1.3) }); break;
    case 'glass': m = std({ color: '#0d1420', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.35, depthWrite: false }); break;
    default: m = std({ color: arg || '#808080', roughness: 0.8 });
  }
  if (kind === 'cloth') addSway(m);
  m.userData.shared = true; MATS.set(key, m); return m;
}
function addSway(m) {   // banners breathe in the wind (top edge pinned)
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U_TIME;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float sw = (1.0 - uv.y); transformed.z += sin(uTime * 1.3 + position.x * 2.1 + position.y * 0.9) * 0.05 * sw + sin(uTime * 2.7 + position.y * 3.0) * 0.015 * sw;`);
  };
  m.customProgramCacheKey = () => 'sway';
}

// ------------------------------------------------------------------ geometry helpers
function newell(pts) { let nx = 0, ny = 0, nz = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); } return [nx, ny, nz]; }
class GB {   // tiny mesh builder: convex polygons and grids, oriented toward a given outward direction
  constructor() { this.P = []; this.U = []; this.I = []; }
  poly(pts, uvs, out) {
    const b = this.P.length / 3, n = newell(pts), flip = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0;
    for (let i = 0; i < pts.length; i++) { this.P.push(pts[i][0], pts[i][1], pts[i][2]); this.U.push(uvs[i][0], uvs[i][1]); }
    for (let i = 1; i < pts.length - 1; i++) { if (flip) this.I.push(b, b + i + 1, b + i); else this.I.push(b, b + i, b + i + 1); }
  }
  grid(rows, uvs, out) {
    const b = this.P.length / 3, nr = rows.length, nc = rows[0].length;
    for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) { this.P.push(...rows[i][j]); this.U.push(...uvs[i][j]); }
    const ring = [...rows[0], ...rows.slice(1).map((r) => r[nc - 1]), ...rows[nr - 1].slice(0, -1).reverse(), ...rows.slice(1, -1).reverse().map((r) => r[0])];
    const n = newell(ring), flip = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0;
    for (let i = 0; i < nr - 1; i++) for (let j = 0; j < nc - 1; j++) {
      const a = b + i * nc + j, c = a + 1, d = a + nc, e = d + 1;
      if (flip) this.I.push(a, d, c, c, d, e); else this.I.push(a, c, d, c, e, d);
    }
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setIndex(this.I); g.computeVertexNormals(); return g; }
}
function paint(g, rgb) { const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { c[i * 3] = rgb[0]; c[i * 3 + 1] = rgb[1]; c[i * 3 + 2] = rgb[2]; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
const grey3 = (v) => [v, v, v];
// world-projected UVs (metres / s) picked by the dominant normal axis; v = (y + vOff) / vs on vertical faces
function worldUV(g, s = 1, o = {}) {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv || new THREE.BufferAttribute(new Float32Array(p.count * 2), 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    let u, v;
    if (ay >= ax && ay >= az) { u = x / s; v = z / s; }
    else { u = (ax >= az ? z : x) / s; v = o.vs ? (y - (o.y0 || 0)) / o.vs : y / s; }
    if (o.swap && !(ay >= ax && ay >= az)) { const t = u; u = v * (o.vs ? o.vs / s : 1); v = t; }
    uv.setXY(i, u, v);
  }
  g.setAttribute('uv', uv); return g;
}
function norm(g) {   // make geometries mergeable: indexed, position/normal/uv/color only
  const n = g.attributes.position.count;
  if (!g.index) { const idx = new Array(n); for (let i = 0; i < n; i++) idx[i] = i; g.setIndex(idx); }
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  if (!g.attributes.color) paint(g, [1, 1, 1]);
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
  for (const k of ['position', 'normal', 'uv', 'color']) { const a = g.attributes[k]; if (!(a.array instanceof Float32Array) || a.isInterleavedBufferAttribute) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(Array.from({ length: a.count * a.itemSize }, (_, i) => a.array[i])), a.itemSize)); }
  g.morphAttributes = {}; g.clearGroups();
  return g;
}
function mergeAll(list) { const m = mergeGeometries(list.map(norm), false); for (const g of list) g.dispose(); m.computeBoundingSphere(); return m; }
function meshFor(key, geo, shared) {
  const m = new THREE.Mesh(geo, mat(key)), s = SHADOW[key.split('|')[0]] || [true, true];
  m.castShadow = s[0]; m.receiveShadow = s[1]; m.matrixAutoUpdate = false; m.updateMatrix(); m.userData.worldKey = key;
  if (shared) geo.userData.shared = true;
  return m;
}
const M4 = (x = 0, y = 0, z = 0, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);

// set geometry is built once per set, merged per material and shared by every panel
function addStatic(group, key, build) {
  const list = cached('static:' + key, () => {
    const acc = new Map(); build((k, g) => { let a = acc.get(k); if (!a) acc.set(k, (a = [])); a.push(g); });
    return [...acc].map(([k, gs]) => [k, mergeAll(gs)]);
  });
  for (const [k, g] of list) group.add(meshFor(k, g, true));
}
// per-panel batches (props): merged by finish(), which also runs by itself in a microtask
function batch(group) {
  let b = group.userData.__world;
  if (!b) b = group.userData.__world = { geo: new Map(), puddles: [], floors: [], halls: [], fallback: [], sched: false };
  return b;
}
function put(b, key, g) { let a = b.geo.get(key); if (!a) b.geo.set(key, (a = [])); a.push(g); }
function sched(group, b) { if (!b.sched) { b.sched = true; queueMicrotask(() => finish(group)); } }
export function finish(group) {
  const b = group.userData.__world; if (!b) return group;
  b.sched = false;
  if (b.halls.length || b.fallback.length) {
    const hit = (a, c) => Math.abs(a.x - c.x) * 2 < a.w + c.w && Math.abs(a.z - c.z) * 2 < a.d + c.d;
    const keep = b.fallback.filter((f) => !b.halls.some((h) => hit(f, h)));
    for (const h of [...b.halls, ...keep]) hallGeos((k, g) => put(b, k, g), h);
    b.halls = []; b.fallback = [];
  }
  for (const [key, list] of b.geo) if (list.length) group.add(meshFor(key, mergeAll(list), false));
  b.geo.clear();
  if (b.puddles.length) { group.add(puddleMesh(b.puddles)); b.puddles = []; }
  for (const f of b.floors) group.add(f); b.floors = [];
  return group;
}

// ------------------------------------------------------------------ roofs and halls
// hip roof over an eave rectangle W × D (local, centred), eave height y0, ridge y1; concave slopes, upturned corners
function hipRoof(W, D, y0, y1, o = {}) {
  const out = [], swap = D > W; if (swap) { const t = W; W = D; D = t; }
  const m = D, K = o.K || 6, up = o.up ?? clamp(m * 0.05, 0.12, 0.75), th = o.thick ?? clamp(m * 0.025, 0.1, 0.3), ov = o.ov ?? m * 0.12;
  const prof = (s) => y0 + (y1 - y0) * (0.3 * s + 0.7 * s * s);
  const hx = (s) => W / 2 - (s * m) / 2, hz = (s) => D / 2 - (s * m) / 2;
  const SG = [[1, 1], [-1, 1], [-1, -1], [1, -1]], corner = (k, s) => [SG[k][0] * hx(s), SG[k][1] * hz(s)];
  const cw = 0.22 * m + 0.4, slope = Math.hypot(m / 2, y1 - y0) * 1.15;
  const pt = (k, s, t, dy = 0) => {
    const a = corner(k, s), b = corner((k + 1) % 4, s), len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const dc = Math.min(t, 1 - t) * len, sg = SG[t < 0.5 ? k : (k + 1) % 4], wgt = Math.exp(-((dc / cw) ** 2)) * (1 - s) ** 2, fl = up * 0.5 * wgt;
    return [lerp(a[0], b[0], t) + sg[0] * fl, prof(s) + up * wgt + dy, lerp(a[1], b[1], t) + sg[1] * fl, len];
  };
  const OUT = [[0, 1, 1], [-1, 1, 0], [0, 1, -1], [1, 1, 0]], SIDE = [[0, 0, 1], [-1, 0, 0], [0, 0, -1], [1, 0, 0]];
  const top = new GB(), under = new GB(), sw = clamp(ov / (m / 2), 0.04, 0.9);
  for (let k = 0; k < 4; k++) {
    const len0 = k % 2 === 0 ? 2 * hx(0) : 2 * hz(0), n = Math.max(2, Math.ceil(len0 / 1.5)), rows = [], uvs = [];
    for (let i = 0; i <= K; i++) { const s = i / K, r = [], u = []; for (let j = 0; j <= n; j++) { const p = pt(k, s, j / n); r.push([p[0], p[1], p[2]]); u.push([(j / n - 0.5) * p[3], s * slope]); } rows.push(r); uvs.push(u); }
    top.grid(rows, uvs, OUT[k]);
    const e = [], f = [], g2 = [], ue = [], uf = [], ug = [];
    for (let j = 0; j <= n; j++) {
      const t = j / n, p = pt(k, 0, t), q = pt(k, 0, t, -th), w = pt(k, sw, t);
      e.push([p[0], p[1], p[2]]); f.push([q[0], q[1], q[2]]); g2.push([w[0], y0 - th * 0.4 + (w[1] - prof(sw)) * 0.4, w[2]]);
      ue.push([(t - 0.5) * p[3], 0.25]); uf.push([(t - 0.5) * p[3], 0]); ug.push([(t - 0.5) * p[3], ov]);
    }
    top.grid([f, e], [uf, ue], SIDE[k]);
    under.grid([f, g2], [uf, ug], [0, -1, 0]);
  }
  out.push(['roof', top.geo()], ['wood', under.geo()]);
  const rh = clamp(m * 0.035, 0.14, 0.55), ridge = W - m;
  if (ridge > 0.05) {
    out.push(['roof', new THREE.BoxGeometry(ridge + rh * 2, rh, rh * 0.9).translate(0, y1 + rh * 0.3, 0)]);
    for (const sx of [-1, 1]) out.push(['roof', new THREE.BoxGeometry(rh * 1.1, rh * 2.4, rh * 0.8).rotateZ(sx * -0.5).translate(sx * (ridge / 2 + rh * 0.9), y1 + rh * 1.0, 0)]);
  } else {
    out.push(['roof', new THREE.ConeGeometry(rh * 0.9, rh * 3, 6).translate(0, y1 + rh * 1.4, 0)], ['roof', new THREE.SphereGeometry(rh * 0.55, 8, 6).translate(0, y1 + rh * 3.1, 0)]);
  }
  for (let k = 0; k < 4; k++) {   // hip ridges
    const pts = []; for (let i = 0; i <= K; i++) { const p = pt(k, i / K, 0); pts.push(new THREE.Vector3(p[0], p[1] + rh * 0.25, p[2])); }
    out.push(['roof', tubeGeo(pts, pts.map(() => rh * 0.42), 5)]);
  }
  if (swap) for (const [, g] of out) g.rotateY(Math.PI / 2);
  return out;
}
// a straight two-slope cap (wall coping, covered corridor): ridge along x
function gableCap(len, half, yE, rise, th, ext = 0.1) {
  const L = len / 2 + ext, g = new GB(), sl = Math.hypot(half, rise);
  for (const s of [-1, 1]) {
    g.poly([[-L, yE, s * half], [L, yE, s * half], [L, yE + rise, 0], [-L, yE + rise, 0]], [[-L, 0], [L, 0], [L, sl], [-L, sl]], [0, 1, s]);
    g.poly([[-L, yE - th, s * half], [L, yE - th, s * half], [L, yE, s * half], [-L, yE, s * half]], [[-L, 0], [L, 0], [L, 0.2], [-L, 0.2]], [0, 0, s]);
  }
  g.poly([[-L, yE - th, -half], [L, yE - th, -half], [L, yE - th, half], [-L, yE - th, half]], [[-L, 0], [L, 0], [L, 2 * half], [-L, 2 * half]], [0, -1, 0]);
  for (const s of [-1, 1]) g.poly([[s * L, yE - th, -half], [s * L, yE - th, half], [s * L, yE, half], [s * L, yE + rise, 0], [s * L, yE, -half]], [[0, 0], [2 * half, 0], [2 * half, 0.1], [half, 0.3], [0, 0.1]], [s, 0, 0]);
  const rr = clamp(half * 0.18, 0.05, 0.12);
  return [g.geo(), new THREE.CylinderGeometry(rr, rr, 2 * L + 0.06, 8).rotateZ(Math.PI / 2).translate(0, yE + rise + rr * 0.3, 0)];
}
// a hall that fills the box w × h × d exactly: stone base, timber-and-plaster facade bays, curved hip roof
function hallGeos(put_, H) {
  const { w, h, d } = H, rnd = R(H.seed || 1);
  const ov = clamp(Math.min(w, d) * 0.12, 0.55, 1.6), yb = clamp(h * 0.06, 0.25, 0.7), y0 = h * (0.5 + rnd() * 0.06), y1 = h - clamp(h * 0.05, 0.15, 0.45);
  const ww = w - 2 * ov, dd = d - 2 * ov, M = M4(H.x, H.y || 0, H.z, H.rotY || 0), ft = H.tint || [0.5, 0.5, 0.52];
  const add = (key, g, o = {}) => { g.applyMatrix4(M); if (o.uv) worldUV(g, o.uv); paint(g, o.tint || [1, 1, 1]); put_(key, g); };
  add('stone', new THREE.BoxGeometry(ww + 0.7, yb + (H.found || 0), dd + 0.7).translate(0, (yb - (H.found || 0)) / 2, 0), { uv: 2, tint: ft.map((v) => clamp(v * 1.4, 0.3, 1.2)) });
  const f = new GB(), storeys = Math.max(1, Math.round((y0 - yb) / 3.8)), sh = (y0 + 0.05 - yb) / storeys;
  const sides = [[[-ww / 2, dd / 2], [ww / 2, dd / 2], [0, 0, 1]], [[ww / 2, dd / 2], [ww / 2, -dd / 2], [1, 0, 0]], [[ww / 2, -dd / 2], [-ww / 2, -dd / 2], [0, 0, -1]], [[-ww / 2, -dd / 2], [-ww / 2, dd / 2], [-1, 0, 0]]];
  for (const [a, b, out] of sides) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 2.8));
    for (let s = 0; s < storeys; s++) for (let k = 0; k < n; k++) {
      const q = rnd(), v = s === 0 && L > 5 && q < 0.22 ? 0 : q < 0.55 ? 1 : q < 1 - (H.lit ?? 0.14) ? 2 : 3;
      const t0 = k / n, t1 = (k + 1) / n, ya = yb + s * sh, yc = ya + sh, u0 = v * 0.25 + 0.003, u1 = (v + 1) * 0.25 - 0.003;
      const p0 = [lerp(a[0], b[0], t0), lerp(a[1], b[1], t0)], p1 = [lerp(a[0], b[0], t1), lerp(a[1], b[1], t1)];
      f.poly([[p0[0], ya, p0[1]], [p1[0], ya, p1[1]], [p1[0], yc, p1[1]], [p0[0], yc, p0[1]]], [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], out);
    }
  }
  add('facade', f.geo(), { tint: ft });
  const rt = H.roofTint || [1, 1, 1];
  for (const [k, g] of hipRoof(w, d, y0, y1, { ov })) add(k, g, { tint: k === 'wood' ? [0.6, 0.6, 0.6] : rt });
  if (H.banners) for (const sx of [-0.28, 0.28]) {   // crimson banners hanging under the eaves
    const bw = clamp(ww * 0.13, 0.6, 2.4), bh = (y0 - yb) * 0.62, g = new THREE.PlaneGeometry(bw, bh, 1, 4).translate(sx * ww, y0 - bh / 2 - 0.15, dd / 2 + 0.06);
    add('cloth', g, { tint: tintOf('#8a1424', TX.cloth().mean, 1) });
  }
}

// ------------------------------------------------------------------ the dead tree (hero of chapter 1)
const _qq = new THREE.Quaternion();
function tubeGeo(pts, radii, radial, o = {}) {
  const n = pts.length, nv = n * (radial + 1), P = new Float32Array(nv * 3), UV = new Float32Array(nv * 2), C = new Float32Array(nv * 3), I = [];
  const T = pts.map((p, i) => new THREE.Vector3().subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize());
  const N = new THREE.Vector3(0, 1, 0), B = new THREE.Vector3();
  if (Math.abs(T[0].y) > 0.9) N.set(1, 0, 0);
  N.crossVectors(T[0], N).normalize();
  let s = 0; const rmean = radii.reduce((a, b) => a + b, 0) / n, rep = Math.max(1, Math.round((2 * Math.PI * Math.max(rmean, 0.03)) / 0.5));
  for (let i = 0; i < n; i++) {
    if (i > 0) { _qq.setFromUnitVectors(T[i - 1], T[i]); N.applyQuaternion(_qq); s += pts[i].distanceTo(pts[i - 1]); }
    B.crossVectors(T[i], N).normalize(); N.crossVectors(B, T[i]).normalize();
    const r = radii[i], ti = i / (n - 1);
    const col = o.color ? o.color(pts[i].y, ti) : null;
    for (let j = 0; j <= radial; j++) {
      const th = (j / radial) * Math.PI * 2, cs = Math.cos(th), sn = Math.sin(th);
      let rr = r;
      if (o.flute) rr *= 1 + o.flute(ti, pts[i].y) * Math.sin(o.lobes * th + o.twist * s + (o.phase || 0));
      const dx = N.x * cs + B.x * sn, dy = N.y * cs + B.y * sn, dz = N.z * cs + B.z * sn;
      let px = pts[i].x + dx * rr, py = pts[i].y + dy * rr, pz = pts[i].z + dz * rr;
      if (o.bump) { const k = o.bump * (vn3(px * 3.3, py * 3.3, pz * 3.3) - 0.5) * r; px += dx * k; py += dy * k; pz += dz * k; }
      const v = i * (radial + 1) + j;
      P[v * 3] = px; P[v * 3 + 1] = py; P[v * 3 + 2] = pz; UV[v * 2] = (j / radial) * rep; UV[v * 2 + 1] = s / 1.2;
      C[v * 3] = col ? col[0] : 1; C[v * 3 + 1] = col ? col[1] : 1; C[v * 3 + 2] = col ? col[2] : 1;
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j, b = a + radial + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setIndex(I); g.computeVertexNormals();
  const nm = g.attributes.normal;   // weld the uv seam normals
  for (let i = 0; i < n; i++) { const a = i * (radial + 1), b = a + radial, x = nm.getX(a) + nm.getX(b), y = nm.getY(a) + nm.getY(b), z = nm.getZ(a) + nm.getZ(b), l = Math.hypot(x, y, z) || 1; nm.setXYZ(a, x / l, y / l, z / l); nm.setXYZ(b, x / l, y / l, z / l); }
  return g;
}
function anyPerp(v) { const a = Math.abs(v.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0); return new THREE.Vector3().crossVectors(v, a).normalize(); }
function treeGeometry(seed = 7) {
  return cached('tree:' + seed, () => {
    const rnd = R(seed), parts = [];
    const barkCol = (y, t) => { const w = sstep(0.5, -0.05, y), tip = t * 0.06; return [1 - 0.5 * w - tip, 1 - 0.49 * w - tip, 1 - 0.53 * w - tip]; };
    // trunk: thick, twisted, fluted into root buttresses at the foot
    const tp = [], tr = [], TN = 28, TL = 2.5;
    for (let i = 0; i <= TN; i++) {
      const t = i / TN, y = -0.25 + t * TL;
      tp.push(new THREE.Vector3(0.11 * Math.sin(t * 2.6 + 0.4) + 0.05 * t, y, 0.08 * Math.sin(t * 3.4 + 1.3) - 0.05 * t));
      tr.push(0.3 * (1 - 0.26 * t) * (1 + 1.05 * Math.exp(-Math.max(0, y) * 4.2)));
    }
    parts.push(tubeGeo(tp, tr, 30, { flute: (t, y) => 0.07 + 0.2 * Math.exp(-Math.max(0, y) * 5), lobes: 5, twist: 1.7, phase: 0.3, bump: 0.5, color: barkCol }));
    // surface roots fanning out (kept away from where Jin lies, toward +x+z)
    for (const az0 of [-2.65, -1.8, -0.8, 0.12, 1.95, 2.8, -1.25]) {
      let az = az0; const len = 1.2 + rnd() * 0.9, pts = [], radii = [], NR = 12;
      for (let i = 0; i <= NR; i++) { const t = i / NR, d = 0.15 + t * len; az += (rnd() - 0.5) * 0.16; pts.push(new THREE.Vector3(Math.cos(az) * d, 0.32 * Math.exp(-t * 5) + 0.02 - 0.2 * t ** 4, Math.sin(az) * d)); radii.push(0.17 * (1 - t) + 0.035); }
      parts.push(tubeGeo(pts, radii, 9, { bump: 0.45, color: barkCol }));
    }
    const segsL = [0, 10, 7, 5, 3], radL = [0, 12, 8, 5, 3], kinkL = [0, 0.15, 0.22, 0.28, 0.32], liftL = [0, 0.05, 0.035, 0.03, 0.06];
    function grow(p0, dir, len, r0, L) {
      const segs = segsL[L], pts = [p0.clone()], d = dir.clone().normalize(), st = len / segs;
      for (let i = 1; i <= segs; i++) {
        d.x += (rnd() - 0.5) * kinkL[L] * 2; d.y += (rnd() - 0.5) * kinkL[L] * 1.4 + liftL[L]; d.z += (rnd() - 0.5) * kinkL[L] * 2;
        if (d.y < -0.15) d.y = -0.15; d.normalize();
        pts.push(pts[i - 1].clone().addScaledVector(d, st));
      }
      const rEnd = L >= 4 ? 0.0012 : r0 * 0.3, collar = L <= 2 ? 0.45 : 0.15;   // branch collar: flare where the limb leaves its parent
      const radii = pts.map((_, i) => lerp(r0, rEnd, Math.pow(i / segs, 0.85)) * (1 + collar * Math.exp(-i * 1.6)));
      parts.push(tubeGeo(pts, radii, radL[L], { bump: L <= 2 ? 0.35 : 0, color: barkCol }));
      if (L >= 4) return;
      const nk = [0, 7, 6, 4][L];
      for (let k = 0; k < nk; k++) {
        const t = 0.24 + ((k + rnd() * 0.8) / nk) * 0.7, i = Math.min(segs - 1, Math.floor(t * segs)), f = t * segs - i;
        const at = pts[i].clone().lerp(pts[i + 1], f), tan = pts[i + 1].clone().sub(pts[i]).normalize(), rr = lerp(radii[i], radii[i + 1], f);
        const ang = deg(30 + rnd() * 32), perp = anyPerp(tan).applyAxisAngle(tan, k * 2.39996 + rnd());
        const outw = new THREE.Vector3(at.x, 0, at.z); if (outw.lengthSq() > 1e-4) outw.normalize();
        const cd = tan.clone().multiplyScalar(Math.cos(ang)).addScaledVector(perp, Math.sin(ang)).addScaledVector(outw, 0.3);
        if (cd.y < -0.1) cd.y = Math.abs(cd.y) * 0.4; cd.normalize();
        grow(at.addScaledVector(cd, -rr * 0.3), cd, len * (0.4 + rnd() * 0.25) * (1 - t * 0.3), rr * (0.55 + rnd() * 0.15), L + 1);
      }
      const tipT = pts[segs].clone().sub(pts[segs - 1]).normalize(), side = anyPerp(tipT).applyAxisAngle(tipT, rnd() * 6.28);
      for (const sg of [-1, 1]) {   // crack-like fork at the tip
        const cd = tipT.clone().applyAxisAngle(side, sg * deg(18 + rnd() * 16)); if (cd.y < -0.1) cd.y = 0; cd.normalize();
        grow(pts[segs - 1].clone(), cd, len * (0.38 + rnd() * 0.18), radii[segs - 1] * 0.72, L + 1);
      }
    }
    const top = tp[TN];
    for (let k = 0; k < 4; k++) {   // main limbs spreading wide
      const az = (k / 4) * Math.PI * 2 + 0.55 + (rnd() - 0.5) * 0.6, el = deg(24 + rnd() * 22);
      const i = Math.round(TN * (0.8 + k * 0.045)), at = tp[Math.min(TN, i)].clone();
      grow(at, new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)), 2.1 + rnd() * 0.6, 0.15 + rnd() * 0.04, 1);
    }
    grow(top.clone(), new THREE.Vector3(0.12, 1, -0.06), 1.7, 0.16, 1);                               // leader
    grow(tp[Math.round(TN * 0.62)].clone(), new THREE.Vector3(-0.95, 0.38, -0.25), 2.3, 0.13, 1);      // low limb reaching west
    return mergeAll(parts);
  });
}
function treeMesh(x, z, s = 1) {
  const m = meshFor('bark', treeGeometry(7), true);
  m.position.set(x, 0, z); m.scale.setScalar(s); m.matrixAutoUpdate = true; m.userData.tree = true;
  return m;
}

// ------------------------------------------------------------------ courtyard pieces
function yardWall(put_, len, M, o = {}) {   // plaster wall on a stone plinth with a tiled coping; local length along x
  const h = o.h || 2.6, t = o.t || 0.4, y0 = o.y0 || 0, tint = o.tint || [1, 1, 1];
  const body = new THREE.BoxGeometry(len, h - 0.34, t).translate(0, y0 + 0.34 + (h - 0.34) / 2, 0).applyMatrix4(M);
  put_('plaster', paint(worldUV(body, 4, { vs: h, y0 }), tint));
  put_('stone', paint(worldUV(new THREE.BoxGeometry(len + 0.06, 0.38, t + 0.1).translate(0, y0 + 0.19, 0).applyMatrix4(M), 2), [0.85, 0.85, 0.85]));
  if (o.coping !== false) for (const g of gableCap(len, t / 2 + 0.2, y0 + h + 0.04, 0.3, 0.08)) put_('roof', paint(g.applyMatrix4(M), [1, 1, 1]));
}
function gateGeos(put_, x, z, ry) {
  const M = M4(x, 0, z, ry), add = (k, g, o = {}) => { if (o.local) g.applyMatrix4(o.local); g.applyMatrix4(M); if (o.uv) worldUV(g, o.uv, o.uvo || {}); put_(k, paint(g, o.tint || [1, 1, 1])); };
  for (const sx of [-1.1, 1.1]) {
    add('wood', worldUV(new THREE.BoxGeometry(0.35, 3.0, 0.35).translate(sx, 1.5, 0), 1), { tint: [0.8, 0.78, 0.76] });
    add('stone', new THREE.BoxGeometry(0.56, 0.28, 0.56).translate(sx, 0.12, 0), { uv: 1.5 });
  }
  add('wood', worldUV(new THREE.BoxGeometry(3.2, 0.3, 0.6).translate(0, 3.1, 0), 1, { swap: true }), { tint: [0.75, 0.73, 0.7] });
  add('wood', worldUV(new THREE.BoxGeometry(2.2, 0.16, 0.26).translate(0, 2.6, 0), 1, { swap: true }), { tint: [0.7, 0.68, 0.66] });
  add('stone', new THREE.BoxGeometry(1.86, 0.05, 0.34).translate(0, 0.02, 0), { uv: 1.5 });
  for (const bx of [-1.25, -0.42, 0.42, 1.25]) add('wood', new THREE.BoxGeometry(0.2, 0.16, 0.8).translate(bx, 3.32, 0), { uv: 1, tint: [0.55, 0.53, 0.5] });
  for (const [k, g] of hipRoof(4.1, 1.8, 3.42, 4.0, { up: 0.2, ov: 0.3, K: 5 })) add(k, g, { tint: k === 'wood' ? [0.55, 0.55, 0.55] : [1, 1, 1] });
  // the half-rotten left door, hanging ajar on its top hinge and dragging on the stones
  const leaf = [], bot = [0.02, 0.14, 0.34, 0.06, 0.24, 0.9], topY = [2.46, 2.46, 2.41, 2.46, 2.43, 2.37];
  for (let i = 0; i < 6; i++) { const b = new THREE.BoxGeometry(0.142, topY[i] - bot[i], 0.055).translate(0.075 + i * 0.15, (topY[i] + bot[i]) / 2, 0); worldUV(b, 1); leaf.push(['wood', b, [0.72, 0.7, 0.66]]); }
  for (const by of [0.62, 1.95]) { const b = new THREE.BoxGeometry(0.86, 0.12, 0.04).translate(0.45, by, -0.05); worldUV(b, 1, { swap: true }); leaf.push(['wood', b, [0.6, 0.58, 0.55]]); }
  const brace = new THREE.BoxGeometry(0.1, 1.5, 0.035).rotateZ(-0.62).translate(0.45, 1.28, -0.05); worldUV(brace, 1); leaf.push(['wood', brace, [0.6, 0.58, 0.55]]);
  for (const sy of [0.5, 2.15]) leaf.push(['metal', new THREE.BoxGeometry(0.5, 0.05, 0.012).translate(0.24, sy, 0.034), [1, 1, 1]]);
  const L = new THREE.Matrix4().makeTranslation(-0.93, 0.07, 0.04).multiply(new THREE.Matrix4().makeRotationY(deg(-74)))
    .multiply(new THREE.Matrix4().makeTranslation(0, 2.3, 0)).multiply(new THREE.Matrix4().makeRotationZ(deg(-4))).multiply(new THREE.Matrix4().makeTranslation(0, -2.3, 0));
  for (const [k, g, t] of leaf) add(k, g, { local: L, tint: t });
  add('metal', new THREE.BoxGeometry(0.05, 0.36, 0.012).rotateZ(0.25).translate(0.92, 0.42, 0.19), {});   // broken hinge strap on the right post
}
function lanternGeos(put_, x, z) {
  const M = M4(x, 0, z, 0.4), parts = [
    new THREE.BoxGeometry(0.56, 0.14, 0.56).translate(0, 0.07, 0), new THREE.CylinderGeometry(0.09, 0.11, 0.62, 8).translate(0, 0.45, 0),
    new THREE.BoxGeometry(0.5, 0.08, 0.5).translate(0, 0.8, 0), new THREE.BoxGeometry(0.34, 0.3, 0.34).translate(0, 0.99, 0),
    new THREE.ConeGeometry(0.44, 0.26, 4).rotateY(Math.PI / 4).translate(0, 1.27, 0), new THREE.SphereGeometry(0.065, 8, 6).translate(0, 1.43, 0)];
  for (const g of parts) put_('stone', paint(worldUV(g.applyMatrix4(M), 1), [0.95, 0.97, 0.95]));
  put_('stone', paint(worldUV(new THREE.BoxGeometry(0.2, 0.17, 0.36).translate(0, 0.99, 0).applyMatrix4(M), 1), [0.12, 0.12, 0.12]));
}
function jarGeos(put_, x, z) {
  const prof = [[0, 0], [0.12, 0], [0.19, 0.07], [0.26, 0.26], [0.25, 0.42], [0.17, 0.54], [0.16, 0.58], [0.18, 0.6], [0.15, 0.6], [0.13, 0.57]].map(([a, b]) => new THREE.Vector2(a, b));
  const r = R(161);
  for (const [dx, dz, s, broken] of [[0, 0, 1, false], [-0.55, -0.12, 0.8, false], [0.3, 0.6, 0.9, true]]) {
    const g = new THREE.LatheGeometry(broken ? prof.slice(0, 6) : prof, 18, 0, broken ? Math.PI * 1.35 : Math.PI * 2).scale(s, s, s);
    if (broken) g.rotateX(-1.45).translate(0, 0.21 * s, 0);
    put_('jar', paint(g.rotateY(r() * 6).translate(x + dx, 0, z + dz), grey3(0.85 + r() * 0.3)));
  }
}
function weedGeos(put_) {
  const r = R(171), spots = [];
  for (let i = 0; i < 36; i++) { const side = i % 4, t = r() * 11.4 - 5.7; spots.push(side === 0 ? [t, -5.74] : side === 1 ? [-5.74, t] : side === 2 ? [5.74, t] : [t, 5.74]); }
  for (let i = 0; i < 12; i++) spots.push([(r() - 0.5) * 11, (r() - 0.5) * 11]);
  for (let i = 0; i < 10; i++) { const a = r() * 6.28, d = 0.6 + r() * 0.8; spots.push([Math.cos(a) * d, -3 + Math.sin(a) * d]); }
  for (const [x, z] of spots) {
    if (Math.abs(x) < 1.1 && z > 1.2) continue;                          // the path from the gate
    if (x > -0.1 && x < 1.7 && z > -2.9 && z < -0.9) continue;          // where Jin lies and kneels
    const s = 0.08 + r() * 0.16, a = r() * 3;
    for (const rot of [a, a + Math.PI / 2]) put_('weed', paint(new THREE.PlaneGeometry(s * 1.4, s).translate(0, s / 2 - 0.01, 0).rotateY(rot).translate(x, 0, z), grey3(0.45 + r() * 0.3)));
  }
}
function twigGeos(put_) {
  const r = R(181);
  for (let i = 0; i < 7; i++) {
    const x = -0.9 - r() * 1.6, z = -2.2 - r() * 1.8, a = r() * 6.28, len = 0.3 + r() * 0.7, pts = [];
    for (let k = 0; k <= 4; k++) pts.push(new THREE.Vector3(x + Math.cos(a) * len * k / 4 + (r() - 0.5) * 0.04, 0.012 + r() * 0.01, z + Math.sin(a) * len * k / 4 + (r() - 0.5) * 0.04));
    put_('bark', tubeGeo(pts, pts.map((_, k) => 0.012 * (1 - k / 5)), 4, { color: () => [0.75, 0.73, 0.7] }));
  }
}
function groundPlane(key, size, uvScale, uv1) {
  const g = new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), uv = g.attributes.uv, p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / uvScale, -p.getZ(i) / uvScale);
  if (uv1) { const a = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { a[i * 2] = (p.getX(i) + 7) / 14; a[i * 2 + 1] = (-p.getZ(i) + 7) / 14; } g.setAttribute('uv1', new THREE.BufferAttribute(a, 2)); }
  const m = new THREE.Mesh(g, mat(key)); m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); return m;
}

// ------------------------------------------------------------------ puddles and reflective floors
const REFL_SHADER = {
  name: 'WorldReflector',
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uTime: { value: 0 },
    uTint: { value: new THREE.Color('#3B424C') }, uTintAmt: { value: 1 }, uF0: { value: 0.3 }, uA0: { value: 0.9 }, uA1: { value: 1 }, uRipple: { value: 1 }, uRough: { value: 0.004 },
  }]),
  vertexShader: /* glsl */`
    uniform mat4 textureMatrix; attribute float aEdge;
    varying vec4 vUv; varying vec3 vWorld; varying float vEdge;
    #include <fog_pars_vertex>
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz; vEdge = aEdge;
      vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform vec3 uTint; uniform float uTime, uTintAmt, uF0, uA0, uA1, uRipple, uRough;
    varying vec4 vUv; varying vec3 vWorld; varying float vEdge;
    #include <fog_pars_fragment>
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    vec2 ripples(vec2 p, float t) {
      vec2 n = vec2(0.0), ip = floor(p);
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        vec2 c = ip + vec2(float(i), float(j));
        float r1 = h21(c), r2 = h21(c + 17.3), r3 = h21(c + 41.7);
        float life = fract(t * (0.55 + 0.5 * r3) + r1);
        vec2 dv = p - (c + 0.5 + (vec2(r1, r2) - 0.5) * 0.8); float d = length(dv);
        float x = d - life * 1.1, env = (1.0 - life) * (1.0 - life) * smoothstep(0.28, 0.0, abs(x));
        n += dv / max(d, 1e-3) * sin(x * 26.0) * env;
      }
      return n;
    }
    void main() {
      vec2 rn = (ripples(vWorld.xz * 4.5, uTime) + ripples(vWorld.xz * 7.0 + 13.0, uTime * 1.3) * 0.6) * uRipple;
      vec2 wob = vec2(sin(vWorld.x * 17.0 + vWorld.z * 3.0), cos(vWorld.z * 15.0 - vWorld.x * 4.0)) * uRough;
      vec4 uv = vUv; uv.xy += (rn * 0.03 + wob) * uv.w;
      vec3 refl = texture2DProj(tDiffuse, uv).rgb;
      vec3 V = normalize(cameraPosition - vWorld);
      float F = uF0 + (1.0 - uF0) * pow(1.0 - clamp(V.y, 0.0, 1.0), 4.0);
      vec3 col = mix(mix(refl, uTint, uTintAmt), refl, F) + (rn.x + rn.y) * 0.02 * uRipple;
      gl_FragColor = vec4(col, vEdge * clamp(uA0 + (uA1 - uA0) * F, 0.0, 1.0));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
};
function reflector(geoXY, o) {
  if (!WORLD.reflections) {
    const m = new THREE.Mesh(geoXY, std({ color: o.tint || '#3B424C', roughness: 0.03, metalness: 0.0, transparent: true, depthWrite: false, vertexColors: true, opacity: o.tintAmt === 0 ? 0.25 : 0.95, envMapIntensity: 1.6 }));
    m.rotation.x = -Math.PI / 2; m.position.y = o.y; m.renderOrder = 1; return m;
  }
  const r = new Reflector(geoXY, { textureWidth: o.size || WORLD.reflectionSize, textureHeight: o.size || WORLD.reflectionSize, clipBias: 0.003, multisample: 0, shader: REFL_SHADER, color: 0xffffff });
  const u = r.material.uniforms;
  u.uTime = U_TIME; u.uTint.value.set(o.tint || '#3B424C'); u.uTintAmt.value = o.tintAmt ?? 1; u.uF0.value = o.f0 ?? 0.3;
  u.uA0.value = o.a0 ?? 0.9; u.uA1.value = o.a1 ?? 1; u.uRipple.value = o.ripple ?? 1; u.uRough.value = o.rough ?? 0.004;
  r.material.transparent = true; r.material.depthWrite = false; r.material.fog = true; r.material.side = THREE.DoubleSide;
  r.rotation.x = -Math.PI / 2; r.position.y = o.y; r.renderOrder = 1; r.userData.reflector = true;
  return r;
}
function puddleMesh(list) {   // all flat puddles of a panel share one reflection pass
  const P = [], E = [], C = [], I = [];
  for (const p of list) {
    const [w, , d] = p.size || [0.5, 0, 0.5], [x, , z] = p.pos || [0, 0, 0], ry = deg(p.rotY || 0), cs = Math.cos(ry), sn = Math.sin(ry);
    const rnd = R(Math.round(Math.abs(x * 1371 + z * 733)) % 65536), N = 30, ph = [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28], base = P.length / 3;
    P.push(x, -z, 0); E.push(1); C.push(1, 1, 1, 1);
    for (const [ring, e] of [[0.74, 1], [1.0, 0]]) for (let k = 0; k < N; k++) {
      const th = (k / N) * Math.PI * 2, rr = ((1 + 0.16 * Math.sin(2 * th + ph[0]) + 0.1 * Math.sin(3 * th + ph[1]) + 0.06 * Math.sin(5 * th + ph[2])) / 1.32) * ring;
      const lx = (Math.cos(th) * w) / 2 * rr, lz = (Math.sin(th) * d) / 2 * rr;
      P.push(x + lx * cs + lz * sn, -(z - lx * sn + lz * cs), 0); E.push(e); C.push(1, 1, 1, e);
    }
    for (let k = 0; k < N; k++) {
      const a = base + 1 + k, b = base + 1 + ((k + 1) % N), c = a + N, e = b + N;
      I.push(base, a, b, a, c, b, b, c, e);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aEdge', new THREE.Float32BufferAttribute(E, 1)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(P.length).fill(0).map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  g.setIndex(I); g.computeBoundingSphere();
  const tint = list[0].color || '#3B424C';
  return reflector(g, { y: 0.004, tint, tintAmt: 1, f0: 0.2, a0: 0.9, a1: 1, ripple: 1 });
}
function planeXY(w, d, x, z) {   // reflector-local plane (local y = -world z)
  const g = new THREE.PlaneGeometry(w, d).translate(x, -z, 0), n = g.attributes.position.count;
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(new Array(n).fill(1), 1)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n * 4).fill(1), 4));
  return g;
}

// ------------------------------------------------------------------ aerial: Mount Tenebris
function fangGeo(rad, h, seed, o = {}) {   // a crooked fang of black rock, base at y = -h/2
  const NR = o.rings || 12, NA = o.seg || 16, rows = [], uvs = [], q = R(seed), sd = q() * 50, lean = (0.25 + q() * 0.2) * rad, ph = q() * 6.28;
  for (let i = 0; i <= NR; i++) {
    const t = i / NR, row = [], uu = [];
    for (let j = 0; j <= NA; j++) {
      const th = (j / NA) * Math.PI * 2, cs = Math.cos(th), sn = Math.sin(th);
      const rg = 1 - Math.abs(2 * vn3(cs * 2.2 + sd, t * 2.5, sn * 2.2) - 1), n = vn3(cs * 4 + sd, t * 6, sn * 4);
      let r = rad * Math.pow(1 - t, 1.1) * (0.66 + 0.42 * rg * rg + 0.22 * n) * (1 + 0.16 * Math.sin(5 * th + ph + t * 3));
      if (i === NR) r = 0;
      row.push([cs * r + t * t * lean, -h / 2 + t * h + (n - 0.5) * h * 0.03 * (i < NR ? 1 : 0), sn * r]); uu.push([j / NA, t]);
    }
    rows.push(row); uvs.push(uu);
  }
  const g = new GB(); g.grid(rows, uvs, [0, 1, 0]);
  // fix orientation: grid normal test uses the outline, so verify with one outward sample
  const geo = g.geo(), p = geo.attributes.position, nrm = geo.attributes.normal;
  if (p.getX(0) * nrm.getX(0) + p.getZ(0) * nrm.getZ(0) < 0) { const ix = geo.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } geo.computeVertexNormals(); }
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const t = (p.getY(i) + h / 2) / h, n = vn3(p.getX(i) * 0.05, p.getY(i) * 0.05, p.getZ(i) * 0.05), v = 0.022 + 0.03 * n * n + 0.018 * t; c[i * 3] = v; c[i * 3 + 1] = v * 1.04; c[i * 3 + 2] = v * 1.15; }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}
function massifGeo() {   // the central peak, shaped so the fortress halls of layout.js sit on its slopes
  const rows = [], uvs = [], NA = 60, ys = [];
  for (let y = 347; y > 300; y -= 5) ys.push(y);
  for (let y = 300; y >= 30; y -= 12) ys.push(y);
  for (const y of ys) {
    const row = [], uu = [];
    for (let j = 0; j <= NA; j++) {
      const th = (j / NA) * Math.PI * 2, cs = Math.cos(th), sn = Math.sin(th);
      const base = Math.max(1.2, (344 - y) / 1.4 - 3), n = vn3(cs * 2.4, y * 0.012, sn * 2.4), rg = 1 - Math.abs(2 * vn3(cs * 7 + 3, y * 0.02, sn * 7 + 3) - 1), st = vn3(cs * 3 + 9, y * 0.06, sn * 3);
      const r = base * (0.82 + 0.2 * n + 0.26 * rg * rg + 0.08 * st);
      row.push([cs * r, y + (vn3(cs * 9, y * 0.1, sn * 9) - 0.5) * 6, -200 + sn * r]); uu.push([j / NA, y / 350]);
    }
    rows.push(row); uvs.push(uu);
  }
  const g = new GB(); g.grid(rows, uvs, [0, 1, 0]);
  const geo = g.geo(), p = geo.attributes.position, nrm = geo.attributes.normal;
  if (p.getX(NA + 3) * nrm.getX(NA + 3) + (p.getZ(NA + 3) + 200) * nrm.getZ(NA + 3) < 0) { const ix = geo.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } geo.computeVertexNormals(); }
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const n = vn3(p.getX(i) * 0.04, p.getY(i) * 0.04, p.getZ(i) * 0.04), v = 0.022 + 0.032 * n * n; c[i * 3] = v; c[i * 3 + 1] = v * 1.03; c[i * 3 + 2] = v * 1.13; }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}
const surfY = (d) => 344 - 1.4 * (d + 3);
function cloudLayer(y, size, o) {
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uLit: { value: new THREE.Color(o.lit) }, uShade: { value: new THREE.Color(o.shade) }, uScale: { value: o.scale }, uAlpha: { value: o.alpha }, uSeed: { value: o.seed } }]),
    vertexShader: `varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vW = (modelMatrix * vec4(position, 1.0)).xyz; vec4 mvPosition = viewMatrix * vec4(vW, 1.0); gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 uLit, uShade; uniform float uTime, uScale, uAlpha, uSeed; varying vec3 vW;
      #include <fog_pars_fragment>
      ${NOISE_GLSL}
      void main(){
        vec2 p = vW.xz * uScale; float t = uTime * 0.015;
        float n = fbm(vec3(p + vec2(t, t * 0.3), uSeed + t * 0.2)), n2 = fbm(vec3(p * 3.1 - vec2(t * 1.7, 0.0), uSeed + 7.0));
        float k = n * 0.8 + n2 * 0.3, c = smoothstep(0.3, 0.8, k);
        vec3 col = mix(uShade, uLit, c);
        float a = uAlpha >= 0.999 ? 1.0 : smoothstep(0.42, 0.8, k) * uAlpha;
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    fog: true, transparent: o.alpha < 1, depthWrite: o.alpha >= 1, side: THREE.DoubleSide,
  });
  m.uniforms.uTime = U_TIME;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), m);
  mesh.position.y = y; mesh.renderOrder = o.alpha < 1 ? 2 : 0; return mesh;
}

// ------------------------------------------------------------------ street (modern night city) and apartment
const LAMPS = []; for (let z = 12; z > -160; z -= 22) LAMPS.push([-4.05, z], [4.05, z - 11]);
const SIGN_COLS = ['#ff3d8b', '#38e1ff', '#ffb43d', '#ff4d4d', '#9d7bff'];
function streetBuildings() {   // same random sequence as layout.js
  const r = R(5), out = [];
  for (const side of [-1, 1]) for (let i = 0; i < 14; i++) { const h = 18 + r() * 60, w = 10 + r() * 6, x = side * (13 + r() * 3); out.push({ side, x, z: 20 - i * 15, w, h, d: 12, i }); }
  return out;
}

// ------------------------------------------------------------------ void: embers drifting up
function embers(P, n = 380) {
  const C = P.camera || {}, look = new THREE.Vector3(...(C.look || [0, 1, 0])), pos = new THREE.Vector3(...(C.pos || [0, 1.6, 5])), ext = clamp(pos.distanceTo(look) * 0.9, 3, 40), r = R(191);
  const a = new Float32Array(n * 3), s = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { a[i * 3] = look.x + (r() - 0.5) * ext * 2; a[i * 3 + 1] = look.y - ext * 0.6; a[i * 3 + 2] = look.z + (r() - 0.5) * ext * 2; s[i * 4] = r(); s[i * 4 + 1] = r(); s[i * 4 + 2] = r(); s[i * 4 + 3] = r(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 4));
  const bg = new THREE.Color(P.bg || '#000'), green = bg.g > bg.r * 1.2;
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: U_TIME, uH: { value: ext * 1.6 }, uSize: { value: clamp(ext * 0.004, 0.012, 0.12) }, uCol: { value: new THREE.Color(green ? '#9dff6a' : '#ff6a3a') } },
    vertexShader: `attribute vec4 seed; uniform float uTime, uH, uSize; varying float vA;
      void main(){ vec3 p = position; float t = uTime * (0.04 + seed.x * 0.05) + seed.y;
        p.y += fract(t) * uH; p.x += sin(uTime * 0.6 + seed.z * 20.0) * uH * 0.03; p.z += cos(uTime * 0.5 + seed.w * 20.0) * uH * 0.03;
        vA = sin(fract(t) * 3.14159) * (0.4 + 0.6 * fract(seed.w * 7.0 + uTime * 0.7 * seed.z));
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uSize * (0.5 + seed.z) * 900.0 / -mv.z; }`,
    fragmentShader: `uniform vec3 uCol; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(uCol * 1.6, vA * smoothstep(0.5, 0.0, d));
      #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; return pts;
}

// ------------------------------------------------------------------ sets
const SETS = {
  courtyard(g) {
    addStatic(g, 'courtyard', (p) => {
      yardWall(p, 12.4, M4(0, 0, -6)); yardWall(p, 12.4, M4(-6, 0, 0, Math.PI / 2)); yardWall(p, 12.4, M4(6, 0, 0, Math.PI / 2));
      yardWall(p, 5.2, M4(-3.6, 0, 6)); yardWall(p, 5.2, M4(3.6, 0, 6));
      gateGeos(p, 0, 6, 0); lanternGeos(p, -4.9, -4.9); jarGeos(p, 4.85, -4.75); weedGeos(p); twigGeos(p);
    });
    g.add(groundPlane('groundYard', 400, 4, true));
    g.add(treeMesh(0, -3, 1));
    // neighbouring halls of layout.js (outer ring only; the inner ring would cut into the yard) — dropped where prop halls stand
    const r = R(3), b = batch(g);
    for (const gx of [-18, -9, 0, 9, 18]) for (const gz of [-18, -9, 0, 9, 18]) {
      if (Math.abs(gx) < 9 && Math.abs(gz) < 9) continue;
      const h = 4.5 + r() * 3.5, w = 7 + r() * 1.5, d = 6 + r() * 1.5, cx = gx + (r() - 0.5), cz = gz + (r() - 0.5);
      if (Math.max(Math.abs(gx), Math.abs(gz)) < 18) continue;
      b.fallback.push({ x: cx, z: cz, w, h, d, rotY: 0, seed: 300 + b.fallback.length, tint: tintOf('#33373D', TX.facade().mean) });
    }
    sched(g, b);
  },
  aerial(g, P) {
    addStatic(g, 'aerial', (p) => {
      const r = R(11), r2 = R(77);
      for (let i = 0; i < 70; i++) {
        const x = (r() - 0.5) * 2400, z = -r() * 2200 + 300, h = 160 + r() * 280, rad = 50 + r() * 90, rot = r() * 6;
        p('rock', fangGeo(rad, h, i + 1).rotateY(rot).translate(x, h / 2, z));
        if (r2() < 0.6) { const zz = z + (r2() - 0.5) * rad; p('rock', fangGeo(rad * 0.45, h * 0.55, i + 101).translate(x + rad * 0.6, h * 0.27, zz)); }
      }
      p('rock', massifGeo());
      const rs = R(13);
      for (let k = 0; k < 16; k++) {   // fang spires on the flanks of the central peak
        const a = (k / 16) * Math.PI * 2 + rs() * 0.3, hh = 40 + rs() * 70, y = 120 + rs() * 130, d = (344 - y) / 1.4 - 6;
        p('rock', fangGeo(10 + rs() * 12, hh, 400 + k, { rings: 8, seg: 10 }).rotateZ(-0.15).rotateY(-a).translate(Math.cos(a) * d, y + hh * 0.4, -200 + Math.sin(a) * d));
      }
      const ft = tintOf('#3A3E46', TX.facade().mean);
      for (let i = 0; i < 120; i++) {   // the fortress climbing the peak (same boxes as layout.js, turned to face outward)
        const a = r() * 6.28, d = 20 + r() * 110, w = 6 + r() * 8, h = 4 + r() * 10, dd = 6 + r() * 8;
        const cx = Math.cos(a) * d, cy = 340 - d * 1.4 + 4, cz = -200 + Math.sin(a) * d;
        hallGeos(p, { x: cx, y: cy - h / 2, z: cz, w, h, d: dd, rotY: Math.PI / 2 - a, seed: 1000 + i, tint: ft, lit: 0.25, banners: i % 3 === 0, found: 40 });
      }
      for (const [rw, n] of [[58, 34], [108, 56]]) {   // ring walls with towers
        const y = surfY(rw);
        for (let k = 0; k < n; k++) {
          const a = (k / n) * Math.PI * 2, seg = ((2 * Math.PI * rw) / n) * 1.04, tower = k % 7 === 0;
          const M = M4(Math.cos(a) * rw, 0, -200 + Math.sin(a) * rw, Math.PI / 2 - a);
          const gw = new THREE.BoxGeometry(tower ? 7 : seg, tower ? 19 : 9, tower ? 7 : 3).translate(0, y + (tower ? 6.5 : 1.5), 0).applyMatrix4(M);
          p('stone', paint(worldUV(gw, 6), grey3(0.55)));
          if (tower) for (const [k2, gg] of hipRoof(9, 9, y + 16, y + 21, { up: 0.6 })) p(k2, paint(gg.applyMatrix4(M), k2 === 'wood' ? grey3(0.5) : grey3(1)));
        }
      }
      const spine = [];
      // the skeleton is turned 40° to the long aerial view, so its ribs read as a receding row of arches instead of one stacked blob
      const turn = new THREE.Matrix4().makeTranslation(0, 0, -200).multiply(new THREE.Matrix4().makeRotationY(0.7)).multiply(new THREE.Matrix4().makeTranslation(0, 0, 200));
      const pb = (geo) => p('bone', geo.applyMatrix4(turn));
      for (let i = 0; i < 9; i++) {   // dragon ribs arching over the summit
        const Rr = 26 - Math.abs(i - 4) * 2.5, z = -268 + i * 16, pts = [], radii = [];
        const foot = (sx) => { const dx = sx * (Rr + 12), dist = Math.hypot(dx, z + 200); return new THREE.Vector3(dx, surfY(dist) - 8, z); };
        pts.push(foot(-1));
        for (let k = 0; k <= 16; k++) { const th = Math.PI - (k / 16) * Math.PI; pts.push(new THREE.Vector3(Math.cos(th) * Rr * (1 + 0.15 * Math.sin(th)), 345 + Math.sin(th) * Rr, z + Math.sin(th) * 3)); }
        pts.push(foot(1));
        for (let k = 0; k < pts.length; k++) { const t = Math.abs(k / (pts.length - 1) - 0.5) * 2; radii.push(lerp(0.9, 2.4, t * t)); }
        pb(tubeGeo(pts, radii, 10));
        pb(new THREE.SphereGeometry(2.2, 10, 8).scale(1.2, 0.9, 1.4).translate(0, 345 + Rr * 0.99, z + 3));
        spine.push(new THREE.Vector3(0, 345 + Rr + 0.5, z + 3));
      }
      spine.unshift(new THREE.Vector3(0, 330, -295)); spine.push(new THREE.Vector3(0, 336, -124));
      pb(tubeGeo(spine, spine.map((_, k) => 2.6 - Math.abs(k / (spine.length - 1) - 0.5) * 1.6), 10));
    });
    const bg = new THREE.Color(P.bg || '#6E7682'), hex = (c) => '#' + c.getHexString();
    g.add(cloudLayer(92, 9000, { lit: hex(bg.clone().lerp(new THREE.Color('#eef1f5'), 0.8)), shade: hex(bg.clone().multiplyScalar(0.95)), scale: 0.0035, alpha: 1, seed: 1 }));
    g.add(cloudLayer(150, 6000, { lit: hex(bg.clone().lerp(new THREE.Color('#ffffff'), 0.45)), shade: hex(bg), scale: 0.005, alpha: 0.55, seed: 4 }));
    g.add(cloudLayer(235, 5000, { lit: hex(bg.clone().lerp(new THREE.Color('#ffffff'), 0.35)), shade: hex(bg), scale: 0.004, alpha: 0.3, seed: 9 }));
  },
  street(g) {
    addStatic(g, 'street', (p) => {
      const r = R(7);
      for (const B of streetBuildings()) {
        const tint = grey3(0.7 + r() * 0.5);
        p('city', paint(worldUV(new THREE.BoxGeometry(B.w, B.h, B.d).translate(B.x, B.h / 2, B.z), 8, { vs: 16 }), tint));
        p('stone', paint(worldUV(new THREE.BoxGeometry(B.w + 0.4, 0.8, B.d + 0.2).translate(B.x, B.h + 0.4, B.z), 4), grey3(0.35)));
        for (let k = 0; k < 2; k++) p('paint|#2a2d33', new THREE.BoxGeometry(1.5 + r() * 2, 1 + r() * 1.5, 1.5 + r() * 2).translate(B.x + (r() - 0.5) * B.w * 0.6, B.h + 1.2, B.z + (r() - 0.5) * 8));
        const fx = B.x - B.side * (B.w / 2 + 0.03);   // shop front facing the street
        p('glow|#ffcf96', new THREE.PlaneGeometry(B.d * 0.8, 2.6).rotateY(-B.side * Math.PI / 2).translate(fx, 1.6, B.z).scale(1, 1, 1));
        if (r() < 0.75) { const sc = SIGN_COLS[(r() * 5) | 0], sw = 1.2, sh = 4 + r() * 4, sy = 4.5 + r() * 6;
          p('sign|' + (B.i * 7 + (B.side > 0 ? 3 : 0)) + '/' + sc, new THREE.PlaneGeometry(sw, sh).rotateY(-B.side * Math.PI / 2).translate(fx - B.side * 0.6, sy, B.z + (r() - 0.5) * 6)); }
      }
      for (const [x, z] of LAMPS) {
        p('metal', new THREE.CylinderGeometry(0.07, 0.09, 6.2, 8).translate(x, 3.1, z));
        p('metal', new THREE.BoxGeometry(1.4, 0.08, 0.1).translate(x - Math.sign(x) * 0.7, 6.1, z));
        p('glow|#ffc27a', new THREE.BoxGeometry(0.5, 0.08, 0.22).translate(x - Math.sign(x) * 1.3, 6.02, z));
      }
    });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(32, 640).rotateX(-Math.PI / 2).translate(0, 0, -260), mat('cityGround'));
    { const uv = road.geometry.attributes.uv, pa = road.geometry.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (pa.getX(i) + 16) / 32, -pa.getZ(i) / 8); }
    road.receiveShadow = true; g.add(road);
    const gp = groundPlane('paint|#0c0d10', 1200, 8, false); gp.position.y = -0.02; gp.updateMatrix(); g.add(gp);
    g.add(reflector(planeXY(32, 340, 0, -130), { y: 0.005, tintAmt: 0, f0: 0.08, a0: 0.05, a1: 0.75, ripple: 0.7, rough: 0.006, size: 1024 }));
  },
  apartment(g) {
    addStatic(g, 'apartment', (p) => {
      const floor = new THREE.PlaneGeometry(6, 6).rotateX(-Math.PI / 2); worldUV(floor, 1.4);
      p('wood', paint(floor, [0.62, 0.55, 0.5]));
      const wall = (w, h, d, x, y, z) => p('paint|#1c2230', worldUV(new THREE.BoxGeometry(w, h, d).translate(x, y, z), 1));
      wall(0.4, 3, 0.1, -2.3, 1.5, -2.5); wall(1.4, 0.9, 0.1, -1.4, 0.45, -2.5); wall(1.4, 0.7, 0.1, -1.4, 2.65, -2.5); wall(3.4, 3, 0.1, 0.8, 1.5, -2.5);
      wall(0.1, 3, 5, -2.5, 1.5, 0); wall(0.1, 3, 5, 2.5, 1.5, 0);
      p('cityView', new THREE.PlaneGeometry(1.6, 1.6).translate(-1.4, 1.6, -2.62));
      p('glass', new THREE.PlaneGeometry(1.4, 1.4).translate(-1.4, 1.6, -2.48));
      for (let k = 0; k < 9; k++) p('paint|#2a2f38', new THREE.BoxGeometry(1.42, 0.025, 0.04).rotateX(0.5).translate(-1.4, 2.27 - k * 0.055, -2.42));
      p('wood', paint(worldUV(new THREE.BoxGeometry(0.3, 0.03, 1.4).translate(2.3, 1.45, -0.6), 1), [0.5, 0.45, 0.42]));
      const r = R(201); for (let k = 0; k < 11; k++) { const bh = 0.18 + r() * 0.1; p('paint|' + ['#3a2a2a', '#22303a', '#2e2e22', '#3a3a3e'][k % 4], new THREE.BoxGeometry(0.18, bh, 0.035 + r() * 0.02).translate(2.3, 1.465 + bh / 2, -1.2 + k * 0.1)); }
    });
  },
  void(g, P) { g.add(embers(P)); },
};
SETS.apartment = ((base) => (g, P) => {   // layout.js desk as its own group: hidden when a panel brings its own desk prop
  base(g, P); const desk = new THREE.Group(); desk.userData.setDesk = true; g.add(desk);
  addStatic(desk, 'apartmentDesk', (p) => {
    p('wood', paint(worldUV(new THREE.BoxGeometry(1.4, 0.06, 0.7).translate(0, 0.75, -1.9), 1, { swap: true }), [0.5, 0.45, 0.42]));
    p('paint|#151820', new THREE.BoxGeometry(0.06, 0.75, 0.6).translate(-0.65, 0.375, -1.9)); p('paint|#151820', new THREE.BoxGeometry(0.06, 0.75, 0.6).translate(0.65, 0.375, -1.9));
  });
})(SETS.apartment);
export function buildSet(name, group, P = {}) {
  const n = SETS[name] ? name : 'void';
  group.userData.worldSet = n; group.userData.worldP = P;
  SETS[n](group, P);
  return group;
}

// ------------------------------------------------------------------ props
function marker(group, p) { const o = new THREE.Object3D(); o.position.set(...(p.pos || [0, 0, 0])); o.userData.prop = p; group.add(o); return o; }
function cupGeo() {
  return cached('cupGeo', () => {
    const pts = [[0, 0], [0.016, 0], [0.018, 0.004], [0.0165, 0.007], [0.02, 0.009], [0.028, 0.02], [0.034, 0.036], [0.036, 0.05], [0.0335, 0.05], [0.031, 0.037], [0.025, 0.022], [0.016, 0.0125], [0, 0.0115]].map(([x, y]) => new THREE.Vector2(x, y));
    const g = new THREE.LatheGeometry(pts, 28); g.userData.shared = true; return g;
  });
}
function hologramMat(color, w, h) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uSize: { value: new THREE.Vector2(w, h) }, uTime: U_TIME },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uColor; uniform vec2 uSize; uniform float uTime; varying vec2 vUv;
      void main(){
        vec2 p = vUv * uSize; float e = min(min(p.x, uSize.x - p.x), min(p.y, uSize.y - p.y));
        float bw = 0.01 * clamp(min(uSize.x, uSize.y) / 0.6, 0.5, 2.0);
        float border = smoothstep(bw, bw * 0.35, e), glow = exp(-e / (bw * 5.0)) * 0.55;
        float cx = min(p.x, uSize.x - p.x), cy = min(p.y, uSize.y - p.y), corner = step(cx, bw * 6.0) * step(cy, bw * 6.0) * smoothstep(bw * 2.2, bw * 1.2, e);
        float l = dot(uColor, vec3(0.3, 0.59, 0.11)), dim = smoothstep(0.02, 0.25, l);
        float scan = 0.5 + 0.5 * sin(p.y * 520.0 - uTime * 3.0), sweep = smoothstep(0.08, 0.0, abs(fract(vUv.y - uTime * 0.12) - 0.5) - 0.42);
        float fill = (0.2 + 0.1 * (1.0 - vUv.y) + 0.025 * scan + 0.06 * sweep);
        vec3 bright = mix(uColor, vec3(1.0), 0.6 * dim + 0.25);
        vec3 col = uColor * fill * 1.4 + bright * (border + glow + corner) * mix(0.6, 1.25, dim);
        float a = clamp(fill * mix(2.6, 1.15, dim) + border + glow * 0.8 + corner, 0.0, 0.97);
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
}
export function buildProp(group, p) {
  const set = group.userData.worldSet || 'courtyard', b = batch(group);
  const [w, h, d] = p.size || [0.3, 0.3, 0.3], at = p.pos || [0, 0, 0], color = p.color || '#808080', ry = deg(p.rotY || 0);
  const addMesh = (m) => { group.add(m); return m; };
  switch (p.type) {
    case 'tree': return addMesh(treeMesh(at[0], at[2], p.size ? p.size[1] / 4.5 : 1));
    case 'gate': gateGeos((k, g) => put(b, k, g), at[0], at[2], ry); sched(group, b); return marker(group, p);
    case 'cup': {
      const G = new THREE.Group(), m = new THREE.Mesh(cupGeo(), mat('glaze|' + color));
      m.scale.set((w || 0.07) / 0.072, (h || 0.05) / 0.05, (d || w || 0.07) / 0.072); m.castShadow = m.receiveShadow = true;
      if (ry) { m.rotation.z = Math.PI / 2 - 0.1; m.position.x = 0.025 * m.scale.y; }
      G.add(m); G.rotation.y = ry; G.position.set(at[0], 0, at[2]); group.add(G);
      G.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(m); G.position.y -= bb.min.y - (group.matrixWorld.elements[13] || 0);
      return G;
    }
    case 'ember': {   // a faint warm glow under cloth: soft additive sprite + a small point light
      const tex = cached('emberTex', () => { const c = cnv(128, 128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,220,150,1)'); gr.addColorStop(0.18, 'rgba(255,160,70,0.75)'); gr.addColorStop(0.5, 'rgba(230,110,40,0.22)'); gr.addColorStop(1, 'rgba(200,80,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return toTex(c, true, false); });
      const G = new THREE.Group();
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(color), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85 }));
      sp.scale.set(w * 3.2, w * 3.2, 1); G.add(sp);
      const L = new THREE.PointLight(new THREE.Color(color), 0.012, w * 5, 2); G.add(L);
      G.position.set(...at); return addMesh(G);
    }
    case 'beast': {   // a house-sized horned, scaled beast lying dead (legend silhouettes); variant 'front' / 'rear' = one half of a beast torn in two
      // local frame: +x = head, y up, z = across; the group origin sits on the ground at the middle of the body (the tear)
      const G = new THREE.Group(), m = mat('obsidian|' + color).clone(); m.side = THREE.DoubleSide;
      const v = p.variant || 'dead', front = v !== 'rear', rear = v !== 'front';
      const bl = w * 0.3, bh = h * 0.4, bw = d * 0.4, cy = bh * 0.82, V3 = (a) => new THREE.Vector3(...a), UP = new THREE.Vector3(0, 1, 0);
      const put = (o) => { o.castShadow = o.receiveShadow = true; G.add(o); return o; };
      const ball = (c, r) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), m); o.position.set(...c); return put(o); };
      const limb = (A, B, r1, r2) => { A = V3(A); B = V3(B); const o = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, A.distanceTo(B), 8), m); o.position.copy(A).add(B).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(UP, B.clone().sub(A).normalize()); return put(o); };
      const chain = (pts, r1, r2, tip = 0) => {   // a tapered curve through points, with round joints and an optional spike at the end
        const n = pts.length - 1, r = (i) => r1 + (r2 - r1) * (i / n);
        for (let i = 0; i < n; i++) { limb(pts[i], pts[i + 1], r(i), r(i + 1)); if (i) ball(pts[i], r(i)); }
        if (tip) { const A = V3(pts[n - 1]), B = V3(pts[n]), dir = B.clone().sub(A).normalize(), o = new THREE.Mesh(new THREE.ConeGeometry(r2 * 1.1, tip, 6), m); o.position.copy(B).addScaledVector(dir, tip / 2); o.quaternion.setFromUnitVectors(UP, dir); put(o); }
      };
      const fin = (x, y, z, hgt, tilt = 22) => { const o = new THREE.Mesh(new THREE.ConeGeometry(hgt * 0.42, hgt, 3), m); o.scale.z = 0.3; o.position.set(x, y + hgt * 0.4, z); o.rotation.set(0, 0, deg(tilt)); return put(o); };
      // body: a sprawled ellipsoid, or one half of it
      const body = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18, front && rear ? 0 : front ? 0 : Math.PI, front && rear ? Math.PI * 2 : Math.PI).rotateY(Math.PI / 2).scale(bl, bh, bw), m);
      body.position.set(0, cy, 0); put(body);
      const top = (x) => cy + bh * Math.sqrt(Math.max(0, 1 - (x / bl) ** 2));
      for (let i = -5; i <= 5; i++) { const x = (i / 5.6) * bl; if ((x > 0.05 && !front) || (x < -0.05 && !rear)) continue; fin(x, top(x) - bh * 0.12, 0, bh * (0.62 - Math.abs(i) * 0.07)); }   // spine plates
      if (front) {
        const hx = bl * 1.62, hy = bh * 0.42;
        chain([[bl * 0.78, cy + bh * 0.35, 0], [bl * 1.15, cy + bh * 0.2, 0], [bl * 1.45, bh * 0.62, 0], [hx - w * 0.04, hy, 0]], bh * 0.5, bh * 0.3);   // neck, sagging to the ground
        for (let i = 0; i < 3; i++) fin(bl * (0.95 + i * 0.22), cy + bh * (0.55 - i * 0.28), 0, bh * (0.4 - i * 0.08));
        ball([hx, hy, 0], bh * 0.34).scale.set(1.5, 1, 1.05);                                                  // skull
        chain([[hx, hy + bh * 0.04, 0], [hx + w * 0.08, hy + bh * 0.2, 0], [hx + w * 0.15, hy + bh * 0.3, 0]], bh * 0.27, bh * 0.1);   // upper jaw, raised
        chain([[hx - w * 0.02, bh * 0.16, 0], [hx + w * 0.08, bh * 0.1, 0], [hx + w * 0.14, bh * 0.08, 0]], bh * 0.15, bh * 0.07);    // lower jaw on the ground: the mouth hangs open
        for (let i = 0; i < 4; i++) {   // fangs
          const t = 0.35 + i * 0.2, xu = hx + w * 0.15 * t, yu = hy + bh * (0.04 + 0.26 * t);
          const f1 = put(new THREE.Mesh(new THREE.ConeGeometry(bh * 0.045, bh * 0.22, 5), m)); f1.position.set(xu, yu - bh * 0.2, 0); f1.rotation.z = Math.PI;
          const f2 = put(new THREE.Mesh(new THREE.ConeGeometry(bh * 0.04, bh * 0.16, 5), m)); f2.position.set(hx + w * 0.14 * t, bh * 0.2, 0);
        }
        for (const z of [-1, 1]) {   // two great horns sweeping back and up
          chain([[hx - w * 0.02, hy + bh * 0.25, z * bw * 0.22], [hx - w * 0.07, hy + bh * 0.62, z * bw * 0.36], [hx - w * 0.15, hy + bh * 0.85, z * bw * 0.42], [hx - w * 0.23, hy + bh * 0.8, z * bw * 0.4]], bh * 0.13, bh * 0.035, bh * 0.2);
          chain([[bl * 0.55, cy - bh * 0.2, z * bw * 0.75], [bl * 0.85, bh * 0.45, z * bw * 1.35], [bl * 1.05, bh * 0.08, z * bw * 1.5]], bh * 0.26, bh * 0.15);   // foreleg, sprawled
          for (const c of [-1, 0, 1]) limb([bl * 1.05, bh * 0.08, z * bw * 1.5 + c * bh * 0.1], [bl * 1.05 + bh * 0.3, bh * 0.02, z * bw * 1.5 + c * bh * 0.16], bh * 0.05, bh * 0.01);   // claws
        }
      }
      if (rear) {
        chain([[-bl * 0.92, cy - bh * 0.1, 0], [-bl * 1.35, bh * 0.45, bw * 0.25], [-bl * 1.8, bh * 0.2, bw * 0.65], [-bl * 2.3, bh * 0.12, bw * 0.45]], bh * 0.42, bh * 0.06, bh * 0.4);   // tail
        for (let i = 0; i < 3; i++) fin(-bl * (1.05 + i * 0.35), bh * (0.62 - i * 0.14), bw * (0.1 + i * 0.18), bh * (0.32 - i * 0.07), -10);
        for (const z of [-1, 1]) chain([[-bl * 0.5, cy - bh * 0.15, z * bw * 0.7], [-bl * 0.25, bh * 1.0, z * bw * 1.3], [-bl * 0.78, bh * 0.38, z * bw * 1.5], [-bl * 0.6, bh * 0.06, z * bw * 1.6]], bh * 0.32, bh * 0.15);   // hind leg, knee up
      }
      if (!(front && rear)) {   // the tear: broken ribs curling out of the open side, and ragged flesh
        const sx = front ? 1 : -1;
        for (let k = 0; k < 4; k++) for (const z of [-1, 1]) {
          const x0 = -sx * bl * (0.04 + k * 0.07), a = [0.35, 0.75, 1.15, 1.5];
          chain(a.map((t, i) => [x0 - sx * bl * 0.06 * i, cy + bh * Math.cos(t) * 1.0, z * bw * Math.sin(t) * 1.02 * (1 + i * 0.06)]), bh * 0.06, bh * 0.025, bh * 0.12);
        }
        for (let k = 0; k < 9; k++) { const t = (k / 8) * Math.PI - Math.PI / 2, o = put(new THREE.Mesh(new THREE.ConeGeometry(bh * 0.1, bh * (0.25 + (k % 3) * 0.12), 4), m)); o.position.set(-sx * bh * 0.08, cy + bh * Math.cos(t) * 0.92, bw * Math.sin(t) * 0.92); o.rotation.z = sx * Math.PI / 2; }
      }
      G.position.set(at[0], 0, at[2]); G.rotation.y = ry;
      return addMesh(G);
    }
    case 'sphere': {
      const m = new THREE.Mesh(new THREE.SphereGeometry(w / 2, 20, 14), mat((vmax(color) > 0.55 ? 'pill|' : 'gloss|') + color));
      m.position.set(...at); m.castShadow = true; return addMesh(m);
    }
    case 'cylinder': {
      if (w <= 0.12 && h > 1) {   // spear / staff
        const G = new THREE.Group(), shaft = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, h * 0.88, 8), mat('paint|' + color)), tip = new THREE.Mesh(new THREE.ConeGeometry(w * 0.9, h * 0.12, 6), mat('metal'));
        shaft.position.y = -h * 0.06; tip.position.y = h * 0.44; shaft.castShadow = tip.castShadow = true;
        G.add(shaft, tip); G.position.set(...at); G.rotation.y = ry; return addMesh(G);
      }
      if (h < w * 0.15 && w > 0.5) {   // umbrella in the rain
        const G = new THREE.Group(), can = new THREE.Mesh(new THREE.ConeGeometry(w / 2, w * 0.22, 8, 1, true), mat('umbrella|' + color)), stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.75, 6), mat('metal'));
        can.position.y = w * 0.11 - h / 2; stick.position.y = -0.3; can.castShadow = true;
        G.add(can, stick); G.position.set(...at); G.rotation.y = ry; return addMesh(G);
      }
      const m = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, h, 20), mat('paint|' + color));
      m.position.set(...at); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; return addMesh(m);
    }
    case 'plane': {
      const flat = !h;
      if (flat) {
        const area = (w || 0.5) * (d || 0.5);
        if (set === 'courtyard' && area < 20) { b.puddles.push(p); sched(group, b); return marker(group, p); }
        if (area >= 50) {   // polished black stone floor + reflection overlay
          const fl = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat('floorStone|' + color));
          worldUV(fl.geometry, 6); fl.position.set(at[0], at[1], at[2]); fl.rotation.y = ry; fl.receiveShadow = true; group.add(fl);
          if (set !== 'courtyard') b.floors.push(reflector(planeXY(w, d, at[0], at[2]), { y: at[1] + 0.003, tintAmt: 0, f0: 0.06, a0: 0.08, a1: 0.55, ripple: 0, rough: 0.003 }));
          sched(group, b); return fl;
        }
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w || 0.5, d || 0.5).rotateX(-Math.PI / 2), mat('stain|' + color));
        m.position.set(at[0], at[1] + 0.003, at[2]); m.rotation.y = ry; m.receiveShadow = true; m.renderOrder = 1; return addMesh(m);
      }
      const area = w * h, cloth = area >= 1;
      const geo = cloth ? new THREE.PlaneGeometry(w, h, Math.max(2, Math.round(w * 2)), Math.max(2, Math.round(h * 2))) : new THREE.PlaneGeometry(w, h);
      if (cloth) { paint(geo, tintOf(color, TX.cloth().mean, 1)); const uv = geo.attributes.uv, rep_ = Math.max(1, Math.round(w / (h * 0.5))); for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * rep_); }
      const m = new THREE.Mesh(geo, p.shard ? new THREE.MeshBasicMaterial({ map: memoryTex(p.shard), color: 0xf2f2f2, side: THREE.DoubleSide }) : cloth ? mat('cloth') : mat('card|' + color));
      m.position.set(...at); m.rotation.y = ry; m.castShadow = cloth && area < 30; m.receiveShadow = true;
      return addMesh(m);
    }
    case 'window': {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), hologramMat(color, w, h));
      m.position.set(...at); m.rotation.y = ry; m.renderOrder = 5; m.userData.window = true;
      m.userData.glyph = p.glyph || null;
      if (p.glyph) {   // a simple glowing glyph inside the window (growth paths: fist, blade, spiral, lock)
        const s = Math.min(w, h) * 0.6;
        for (const z of [0.004, -0.004]) {
          const gm = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: glyphTex(p.glyph), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: p.glyph === 'lock' ? 0.55 : 0.95, side: z > 0 ? THREE.FrontSide : THREE.BackSide }));
          gm.position.z = z; gm.renderOrder = 6; m.add(gm);
        }
      }
      return addMesh(m);
    }
    case 'wall': {
      if (set === 'void' || h > 4) {
        const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(0.08, Math.min(w, h, d) * 0.1)), mat('obsidian|' + color));
        worldUV(m.geometry, 2); m.position.set(...at); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; return addMesh(m);
      }
      const alongZ = d > w, len = alongZ ? d : w, t = alongZ ? w : d;
      yardWall((k, g) => put(b, k, g), len, M4(at[0], 0, at[2], ry + (alongZ ? Math.PI / 2 : 0)), { h, t, y0: at[1] - h / 2, coping: false, tint: tintOf(color, TX.plaster().mean, 0.45) });
      sched(group, b); return marker(group, p);
    }
    default: break;
  }
  // ---- box
  const minD = Math.min(w, h, d), bottom = at[1] - h / 2, V = vmax(color), sd = [w, h, d].sort((a, b) => a - b);
  const screenLike = (set === 'street' || set === 'apartment') && V > 0.6 && sd[1] / sd[0] > 3 && sd[2] / sd[1] < 6;
  if (set === 'apartment' && w >= 0.8 && bottom < 0.05 && Math.abs(at[1] + h / 2 - 0.75) < 0.1) for (const o of group.children) if (o.userData.setDesk) o.visible = false;
  if (V > 0.8 && minD <= 0.07 && !screenLike) {
    if (set === 'courtyard') {   // system steps of light
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat('holo|' + color)); m.position.set(...at); m.rotation.y = ry; m.renderOrder = 4;
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color('#fff'), 0.6), transparent: true, opacity: 0.9 })); m.add(e);
      return addMesh(m);
    }
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat('glow|' + color)); m.position.set(...at); m.rotation.y = ry;
    const long = Math.max(w, h, d);
    if (long / minD > 40) { const hw = clamp(long * 0.008, 0.15, 0.5), halo = new THREE.Mesh(new THREE.PlaneGeometry(d > w ? hw : w, d > w ? d : hw).rotateX(-Math.PI / 2), mat('halo|' + color)); m.add(halo); halo.scale.set(1, 1, 1); }
    return addMesh(m);
  }
  if (screenLike) {   // a screen (monitor, phone)
    const face = minD === d ? 4 : minD === h ? 2 : 0, mats = Array.from({ length: 6 }, (_, i) => (i === face ? mat('screen|' + color) : mat('paint|#0b0d12')));
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats); m.position.set(...at); m.rotation.y = ry; m.userData.screen = true; return addMesh(m);
  }
  if (set === 'courtyard' && Math.abs(bottom) < 0.15 && h >= 3 && w >= 3 && d >= 3) {
    b.halls.push({ x: at[0], z: at[2], w, h, d, rotY: ry, seed: Math.round(Math.abs(at[0] * 31 + at[2] * 17)) + 1, tint: tintOf(color, TX.facade().mean, 0.5), roofTint: grey3(clamp(0.8 + (lumS(color) - 0.2) * 1.5, 0.7, 1.2)) });
    sched(group, b); return marker(group, p);
  }
  if (set === 'courtyard' && h <= 0.5 && bottom > 1.5 && w >= 1 && d >= 1) {   // covered-walk roof
    const alongZ = d > w, len = alongZ ? d : w, half = (alongZ ? w : d) / 2, M = M4(at[0], 0, at[2], ry + (alongZ ? Math.PI / 2 : 0));
    for (const g of gableCap(len, half, bottom + h * 0.5, 0.42, h * 0.5, 0)) put(b, 'roof', paint(g.applyMatrix4(M), [1, 1, 1]));
    for (let k = -Math.floor(len / 1.6); k <= Math.floor(len / 1.6); k++) put(b, 'wood', paint(worldUV(new THREE.BoxGeometry(0.12, 0.14, half * 2 - 0.1).translate(k * 0.8, bottom - 0.02, 0).applyMatrix4(M), 1), [0.55, 0.53, 0.5]));
    sched(group, b); return marker(group, p);
  }
  if (Math.abs(bottom) < 0.03 && h <= 0.06 && w * d > 1) {   // paving
    put(b, 'ground', paint(worldUV(new THREE.BoxGeometry(w, h, d).translate(at[0], at[1], at[2]).rotateY(0), 4), [0.9, 0.9, 0.9]));
    sched(group, b); return marker(group, p);
  }
  const key = set === 'void' && minD > 0.15 ? 'obsidian|' + color : 'paint|' + color;
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(0.05, minD * 0.12)), mat(key));
  m.position.set(...at); m.rotation.y = ry; m.castShadow = m.receiveShadow = true;
  if (key.startsWith('obsidian')) worldUV(m.geometry, 2);
  return addMesh(m);
}

// ------------------------------------------------------------------ sky
const NOISE_GLSL = /* glsl */`
  float h13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * n3(p); p = p * 2.03 + vec3(3.1, 1.7, 5.3); a *= 0.5; } return s; }`;
const SKY_GEO = new THREE.SphereGeometry(1, 48, 24);
function skyParams(P) {
  const set = P.set || 'void', bg = new THREE.Color(P.bg || '#6E7682'), C = (x) => new THREE.Color(x), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const o = { uHorizon: bg.clone(), uZenith: bg.clone().multiplyScalar(0.6).add(C(0x000102)), uGround: bg.clone(), uLit: V(1.16, 1.16, 1.18), uDark: V(0.7, 0.72, 0.8),
    uPeakNear: bg.clone().multiplyScalar(0.7), uPeakFar: bg.clone().multiplyScalar(0.84), uGlow: bg.clone().multiplyScalar(0.25), uSunDir: V(-0.35, 0.5, -0.8).normalize(),
    uClouds: 1, uScale: 1.3, uPeaks: 0, uSeed: 3, uSpeed: 1, uHorizonBand: 0 };
  if (set === 'courtyard') o.uPeaks = 1;
  if (set === 'aerial') { o.uScale = 0.9; o.uZenith = bg.clone().multiplyScalar(0.62); o.uGlow = bg.clone().multiplyScalar(0.4); o.uPeaks = 0; o.uSeed = 8; o.uHorizonBand = 0.12; }
  if (set === 'street' || set === 'apartment') {
    o.uZenith = bg.clone().multiplyScalar(0.45); o.uHorizon = bg.clone().multiplyScalar(1.6).add(C('#1d0f14')); o.uGround = o.uHorizon.clone();
    o.uLit = V(1.8, 1.35, 1.3); o.uDark = V(0.55, 0.58, 0.7); o.uGlow = C('#2a1418'); o.uSunDir = V(0, 0.05, -1);
  }
  if (set === 'void') {
    const red = bg.r > bg.g * 1.3, green = bg.g > bg.r * 1.2, tint = C(red || (!green && bg.r + bg.g + bg.b < 0.03) ? '#3a050b' : green ? '#0f2a08' : '#14161c');
    o.uZenith = bg.clone().multiplyScalar(0.35); o.uHorizon = bg.clone().multiplyScalar(1.25).add(tint.clone().multiplyScalar(0.4)); o.uGround = bg.clone().multiplyScalar(0.8);
    o.uLit = V(1.9, 1.25, 1.25); o.uDark = V(0.45, 0.42, 0.45); o.uScale = 0.6; o.uGlow = tint.clone().multiplyScalar(0.6); o.uSunDir = V(0, 0.15, -1).normalize(); o.uSpeed = 2;
  }
  return o;
}
export function makeSky(P = {}) {
  const sp = skyParams(P), uniforms = { uTime: U_TIME };
  for (const [k, v] of Object.entries(sp)) uniforms[k] = { value: v };
  const m = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = vec4(p.xy, p.w * 0.99999, p.w); }`,
    fragmentShader: `uniform vec3 uHorizon, uZenith, uGround, uLit, uDark, uPeakNear, uPeakFar, uGlow, uSunDir; uniform float uTime, uClouds, uScale, uPeaks, uSeed, uSpeed, uHorizonBand;
      varying vec3 vDir;
      ${NOISE_GLSL}
      float ridge(vec3 d, float f, float s) { vec2 a = normalize(d.xz + 1e-5) * f; return 1.0 - abs(2.0 * n3(vec3(a, s)) - 1.0); }
      void main(){
        vec3 d = normalize(vDir); float h = d.y;
        vec3 col = mix(uHorizon, uZenith, smoothstep(0.0, 0.85, h));
        col = mix(col, uGround, smoothstep(0.0, -0.06, h));
        float hc = max(h, 0.015); vec2 q = d.xz / (hc + 0.22) * uScale; float t = uTime * 0.012 * uSpeed;
        float c1 = fbm(vec3(q + vec2(t, t * 0.4), t * 0.6)), c2 = fbm(vec3(q * 2.4 - vec2(t * 1.6, 0.0), 4.0 + t));
        float dens = smoothstep(0.36, 0.78, c1 * 0.78 + c2 * 0.34);
        float fade = smoothstep(-0.02, 0.3, h) * uClouds;
        col = mix(col, col * mix(uLit, uDark, dens), fade);
        col += uGlow * pow(max(dot(d, uSunDir), 0.0), 6.0) * (1.0 - dens * 0.6);
        if (uPeaks > 0.0) {
          float aa = fwidth(h) * 1.5;
          float far = 0.03 + 0.06 * pow(ridge(d, 2.6, uSeed), 1.6) + 0.015 * n3(vec3(normalize(d.xz + 1e-5) * 22.0, uSeed));
          float mf = smoothstep(far + aa, far - aa, h);
          col = mix(col, mix(uPeakFar, uHorizon, smoothstep(far, -0.01, h) * 0.75), mf * uPeaks);
          float near = 0.008 + 0.045 * pow(ridge(d, 4.5, uSeed + 7.0), 2.4) + 0.01 * n3(vec3(normalize(d.xz + 1e-5) * 40.0, uSeed + 3.0));
          float mn = smoothstep(near + aa, near - aa, h);
          col = mix(col, mix(uPeakNear, uHorizon, smoothstep(near, -0.01, h) * 0.6), mn * uPeaks);
        }
        col = mix(col, uHorizon, (1.0 - smoothstep(0.0, uHorizonBand + 1e-4, h)) * step(1e-5, uHorizonBand));   // fog-coloured haze at the horizon
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    depthWrite: false, depthTest: false, side: THREE.BackSide, fog: false, toneMapped: false,   // untone-mapped, like fog colour, so fogged geometry meets the sky without a seam
  });
  const mesh = new THREE.Mesh(SKY_GEO, m);
  mesh.frustumCulled = false; mesh.renderOrder = -1000; mesh.userData.uTime = U_TIME; mesh.userData.sky = true;
  return mesh;
}

// ------------------------------------------------------------------ environment map + lights
function envMap(P) {
  const set = P.set || 'void', sp = skyParams(P);
  return cached('env:' + set + (P.bg || ''), () => {
    const W = 256, H = 128, c = cnv(W, H), g = c.getContext('2d'), s = (col) => '#' + col.getHexString(THREE.SRGBColorSpace);
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, s(sp.uZenith)); gr.addColorStop(0.47, s(sp.uHorizon)); gr.addColorStop(0.53, s(sp.uGround.clone().multiplyScalar(0.6)));
    gr.addColorStop(1, set === 'courtyard' ? '#1d2024' : s(sp.uGround.clone().multiplyScalar(0.25)));
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const blob = (x, y, r, col) => { const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
    if (set === 'courtyard' || set === 'aerial') blob(W * 0.62, H * 0.22, 50, 'rgba(255,255,255,0.18)');
    if (set === 'street' || set === 'apartment') { const r = R(211); for (let k = 0; k < 40; k++) blob(r() * W, H * (0.4 + r() * 0.12), 3 + r() * 6, ['rgba(255,190,120,0.9)', 'rgba(255,60,140,0.8)', 'rgba(60,220,255,0.8)', 'rgba(255,255,240,0.9)'][k % 4]); }
    if (set === 'void') { g.fillStyle = 'rgba(160,20,30,0.35)'; g.fillRect(0, H * 0.4, W, H * 0.12); }
    const t = toTex(c, true, false); t.mapping = THREE.EquirectangularReflectionMapping; t.wrapS = THREE.RepeatWrapping; return t;
  });
}
export function addLights(scene, P = {}) {
  const set = P.set || 'void', bg = new THREE.Color(P.bg || '#6E7682'), L = new THREE.Group(); L.name = 'world-lights';
  const dir = (color, i, pos, target = [0, 0, 0]) => { const l = new THREE.DirectionalLight(color, i); l.position.set(...pos); l.target.position.set(...target); L.add(l, l.target); return l; };
  const shadow = (l, half, near, far, size = WORLD.shadowMapSize) => {
    l.castShadow = true; l.shadow.mapSize.set(size, size); const c = l.shadow.camera;
    c.left = -half; c.right = half; c.top = half; c.bottom = -half; c.near = near; c.far = far; c.updateProjectionMatrix();
    l.shadow.bias = -0.0004; l.shadow.normalBias = 0.025; l.shadow.radius = 3;
  };
  const point = (color, i, pos, dist) => { const l = new THREE.PointLight(color, i, dist, 2); l.position.set(...pos); L.add(l); return l; };
  let envI = 0.6;
  if (set === 'courtyard') {
    L.add(new THREE.HemisphereLight(bg.clone().lerp(new THREE.Color('#d3dce8'), 0.55), new THREE.Color('#2b2f35'), 2.5));
    shadow(dir('#e8edf4', 1.3, [-6, 16, 7], [0, 0, -1.5]), 10.5, 2, 45);
    dir('#a8b7cc', 0.55, [5, 7, -14], [0, 1, 0]);
    envI = 0.75;
  } else if (set === 'aerial') {
    L.add(new THREE.HemisphereLight(bg.clone().lerp(new THREE.Color('#dfe6ef'), 0.5), new THREE.Color('#15171b'), 2.2));
    dir('#e6ebf2', 1.8, [-400, 500, -600], [0, 200, -200]); dir('#9aa8bb', 0.7, [0, 300, 600], [0, 200, -200]);
    envI = 0.5;
  } else if (set === 'street') {
    L.add(new THREE.HemisphereLight(new THREE.Color('#1c2a4a'), new THREE.Color('#08080c'), 0.8));
    dir('#6f86b5', 0.35, [10, 30, 20], [0, 0, -20]);
    for (const [x, z] of LAMPS.filter(([, z]) => z > -60)) point('#ffb36b', 60, [x - Math.sign(x) * 1.3, 5.8, z], 22);
    point('#ff3d8b', 25, [-9, 6, -18], 18); point('#38e1ff', 25, [9, 7, -30], 18);
    envI = 1.0;
  } else if (set === 'apartment') {
    L.add(new THREE.HemisphereLight(new THREE.Color('#1b2436'), new THREE.Color('#050608'), 0.45));
    point('#8fc3ff', 3.5, [0.8, 1.05, -1.45], 4.5);
    const s = new THREE.SpotLight('#7a94c9', 9, 9, deg(40), 0.6, 2); s.position.set(-1.4, 1.8, -2.75); s.target.position.set(0.4, 0.2, 0.5); L.add(s, s.target);
    s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.bias = -0.0005;
    envI = 0.4;
  } else {   // void: legend pages — cold key from the front, crimson rims from behind
    const C = P.camera || {}, look = C.look || [0, 1, 0], pos = C.pos || [0, 1.6, 5], dist = Math.hypot(pos[0] - look[0], pos[1] - look[1], pos[2] - look[2]);
    const green = bg.g > bg.r * 1.2, rim = green ? '#7dff4a' : '#ff2236', rim2 = green ? '#3f9a2a' : '#b0142a';
    L.add(new THREE.HemisphereLight(bg.clone().multiplyScalar(2.5).lerp(new THREE.Color('#9aa3b5'), 0.35), new THREE.Color(green ? '#0a1406' : '#1a0306'), 1.4));
    const half = clamp(dist * 0.9, 6, 40), cx = look[0], cy = look[1], cz = look[2];
    const k = dir('#e9e4e6', 1.6, [cx + pos[0] * 0.2 + 4, cy + half * 1.2 + 6, cz + (pos[2] - cz) * 0.6 + 3], [cx, cy * 0.3, cz]); shadow(k, half, 0.5, half * 6);
    dir(rim, 3.2, [cx - half, cy + half * 0.5, cz - half * 1.5], [cx, cy, cz]); dir(rim2, 2.2, [cx + half, cy + half * 0.3, cz - half * 1.2], [cx, cy, cz]);
    envI = 0.5;
  }
  scene.add(L);
  scene.environment = envMap(P); scene.environmentIntensity = envI;
  return L;
}

// renderer settings the world is tuned for
export function setupRenderer(renderer) {
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
}
// everything for one panel in one call: set + props + sky + lights + fog. Returns { group, sky, lights }.
export function buildWorld(scene, P) {
  const group = new THREE.Group(); scene.add(group);
  buildSet(P.set, group, P);
  for (const p of P.props || []) buildProp(group, p);
  finish(group);
  const sky = makeSky(P); scene.add(sky);
  const lights = addLights(scene, P);
  scene.fog = new THREE.FogExp2(P.bg || '#6E7682', P.fog || 0);
  return { group, sky, lights };
}
