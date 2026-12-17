// The Thirteenth Shadow — live 3D reader. Every panel is a real three.js scene (world.js + the ChatGPT-designed
// characters on Hunyuan3D bodies), rendered live into its rect of one fixed canvas while it is on screen.
// Pages keep the 1080 x 1920 composition of layouts/chNN.json; lettering comes from the script and is placed
// from the 3D scene (speech tails point at the speaker's head, system text sits on the hologram window).
import * as THREE from 'three';
import { buildStage } from './stage.js';
import * as WORLD from './world.js';

const CHAPTERS = [[1, 'The Weakest Son']];
const PAGE_W = 1080, PAGE_H = 1920, GUTTER = 14;
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setClearColor(0x000000, 0);
renderer.autoClear = false;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
if (WORLD.setupRenderer) WORLD.setupRenderer(renderer);
const strip = document.getElementById('strip'), sel = document.getElementById('chap');
for (const [n, t] of CHAPTERS) { const o = document.createElement('option'); o.value = n; o.textContent = `Chapter ${n}: ${t}`; sel.append(o); }
const clock = new THREE.Clock();
let panels = [];
const Q = new URLSearchParams(location.search);
// the page width follows the screen (clientWidth, not innerWidth: a phone's layout viewport widens to any too-wide content)
const W = () => Math.min(document.documentElement.clientWidth || window.innerWidth, 720);

// ---------- lettering ----------
function letterEl(L) {
  const e = document.createElement('div');
  if (L.type === 'caption') { e.className = 'lt cap'; e.textContent = L.text; }
  else if (L.type === 'bubble' || L.type === 'thought') { e.className = 'lt bub ' + (L.type === 'thought' ? 'thought ' : '') + (L.style || []).join(' '); e.textContent = L.text; }
  else if (L.type === 'sfx') { e.className = 'lt sfx'; e.textContent = L.text; }
  else if (L.type === 'title') { e.className = 'lt ttl'; const [a, b] = L.text.split(' — '); e.innerHTML = '<div class="a"></div><div class="b"></div>'; e.querySelector('.a').textContent = a; e.querySelector('.b').textContent = b || ''; }
  else if (L.type === 'window') {
    e.className = 'lt win ' + (L.cls || '');
    const hd = document.createElement('div'); hd.className = 'hd'; hd.textContent = L.cls === 'red' ? 'WARNING' : L.cls === 'gold' ? 'COMPLETE' : 'SYSTEM'; e.append(hd);
    for (const s of L.lines || [L.text]) { const d = document.createElement('div'); d.className = 'ln'; d.dataset.full = s; d.textContent = s; e.append(d); }
  }
  e.style.visibility = 'hidden';
  return e;
}
const SPEAKER = { jin: 'JIN', 'tenth son': 'SON10', 'guard one': 'GUARD1', 'guard two': 'GUARD2' };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Place the panel's letters once its stage exists. Coordinates are fractions of the panel (y down).
function placeLetters(p) {
  const st = p.inst, div = p.div, pw = div.clientWidth, ph = div.clientHeight;
  const taken = [];
  const box = (e) => ({ w: e.offsetWidth / pw, h: e.offsetHeight / ph });
  const put = (e, x, y) => { e.style.left = (x * 100) + '%'; e.style.top = (y * 100) + '%'; e.style.visibility = ''; taken.push([x, y, x + e.offsetWidth / pw, y + e.offsetHeight / ph]); };
  const hits = (x, y, w, h) => taken.some(([a, b, c, d]) => x < c && x + w > a && y < d && y + h > b);
  // faces in the shot: system windows keep off them (a box over the eyes hides the reaction)
  const faces = (st.figs ? st.figs.children : []).map((o) => {
    if (!o.userData.bones || !o.userData.bones.head) return null;
    const t = st.project(st.headTop(o)), c = st.project(o.userData.bones.head.getWorldPosition(new THREE.Vector3()));
    if (t[2] > 1 || c[2] > 1) return null;
    const dy = Math.abs(c[1] - t[1]), hw = 0.55 * dy * ph / pw;
    return [c[0] - hw, t[1], c[0] + hw, c[1] + 0.2 * dy];
  }).filter((f) => f && f[2] > 0 && f[0] < 1 && f[3] > 0 && f[1] < 1);
  const onFace = (x, y, w, h) => faces.some(([a, b, c, d]) => x < c && x + w > a && y < d && y + h > b);
  const freeY = (x, w, h, pref) => {   // the preferred height if it is clear, else the first clear one from the top
    const ok = (y) => !hits(x, y, w, h) && !onFace(x, y, w, h);
    if (ok(pref)) return pref;
    for (let y = 0.03; y <= 0.97 - h; y += 0.02) if (ok(y)) return y;
    return pref;
  };
  const caps = p.letters.filter((l) => l.L.type === 'caption');
  caps.forEach(({ L, e }, i) => {
    e.style.maxWidth = (pw * (p.spec.rect[2] < 0.6 ? 0.9 : 0.62)) + 'px';
    const b = box(e);
    if (i === 0) put(e, 0.035, 0.035);
    else put(e, 0.965 - b.w, 0.965 - b.h);
  });
  // windows and speech claim their spots first; sound effects fill the space left over
  const ORDER = { window: 0, bubble: 1, thought: 1, title: 2, sfx: 3 };
  for (const { L, e } of [...p.letters].sort((a, b) => (ORDER[a.L.type] ?? 1) - (ORDER[b.L.type] ?? 1))) {
    if (L.type === 'caption') continue;
    const b = () => box(e);
    if (L.type === 'title') { e.style.width = '86%'; const bb = b(); put(e, 0.965 - bb.w, 0.93 - bb.h); continue; }
    if (L.type === 'sfx') {
      const bb = b(), xs = [0.62 - bb.w / 2, 0.06, 0.94 - bb.w], ys = [0.22, 0.06, 0.5, 0.72];
      let at = null;
      for (const y of ys) { for (const x0 of xs) { const x = clamp(x0, 0.02, 0.98 - bb.w); if (!hits(x, y, bb.w, bb.h)) { at = [x, y]; break; } } if (at) break; }
      at = at || [clamp(xs[0], 0.02, 0.98 - bb.w), ys[0]];
      put(e, at[0], at[1]); continue;
    }
    if (L.type === 'window') {
      const wins = st.windows();
      e.style.width = '74%';
      let placed = false;
      if (wins.length) {
        const k = p.letters.filter((l) => l.L.type === 'window').indexOf(p.letters.find((l) => l.e === e));
        const w = wins[Math.min(k, wins.length - 1)], bb3 = new THREE.Box3().setFromObject(w);
        const cs = [];
        for (const x of [bb3.min.x, bb3.max.x]) for (const y of [bb3.min.y, bb3.max.y]) for (const z of [bb3.min.z, bb3.max.z]) cs.push(st.project(new THREE.Vector3(x, y, z)));
        // only the part of the window inside the panel counts (a window half off the edge keeps its text on the visible half)
        const x0 = clamp(Math.min(...cs.map((c) => c[0])), 0, 1), x1 = clamp(Math.max(...cs.map((c) => c[0])), 0, 1), y0 = clamp(Math.min(...cs.map((c) => c[1])), 0, 1), y1 = clamp(Math.max(...cs.map((c) => c[1])), 0, 1);
        if (x1 - x0 > 0.02 && y1 - y0 > 0.02) {   // the window is in the shot
          const short = (L.lines || [L.text]).join(' ').length <= 14;   // a one-word window stays small
          e.style.width = (clamp(x1 - x0, short ? 0.26 : 0.5, 0.9) * 100) + '%';
          // a window that shows a glyph keeps it visible: its line goes just under the window
          const bb = b(), x = clamp((x0 + x1) / 2 - bb.w / 2, 0.02, 0.98 - bb.w);
          const y = freeY(x, bb.w, bb.h, clamp(w.userData.glyph ? y1 + 0.02 : (y0 + y1) / 2 - bb.h / 2, 0.03, 0.97 - bb.h));
          put(e, x, y); placed = true;
        }
      }
      if (!placed) { const bb = b(); put(e, 0.5 - bb.w / 2, freeY(0.5 - bb.w / 2, bb.w, bb.h, 0.26)); }
      continue;
    }
    // speech / thought: above the speaker's head, tail pointing at it
    e.style.maxWidth = (pw * 0.5) + 'px';
    const key = (L.speaker || '').toLowerCase(), who = SPEAKER[key];
    const fig = who && st.figs.children.find((o) => (who === 'JIN' ? o.userData.who.startsWith('JIN') : o.userData.who === who));
    const bb = b();
    let hx = null, hy = null;
    if (fig && !(L.style || []).includes('off-panel')) {
      const [x, y, z] = st.project(st.headTop(fig));
      if (z < 1 && x > -0.1 && x < 1.1 && y > -0.2 && y < 1.2) { hx = x; hy = y; }
    }
    if (hx === null) { e.classList.add('off-panel'); let y = 0.05; while (hits(0.94 - bb.w, y, bb.w, bb.h) && y < 0.9) y += 0.05; put(e, 0.94 - bb.w, y); continue; }
    const side = hx < 0.5 ? 1 : -1;
    // the tail sits near the bubble's inner end, right above the speaker's head (not beside it)
    let x = clamp(side > 0 ? hx - 0.15 * bb.w : hx - 0.85 * bb.w, 0.03, 0.97 - bb.w);
    let y = clamp(hy - bb.h - 0.06, 0.03, 0.97 - bb.h);
    while (hits(x, y, bb.w, bb.h) && y < 0.97 - bb.h) y += 0.03;
    const tx = clamp((hx - x) / bb.w, 0.1, 0.9);
    e.style.setProperty('--tx', (tx * 100) + '%');
    if (y + bb.h > hy - 0.01) e.classList.add('off-panel');      // no room above the head: drop the tail
    put(e, x, y);
  }
}
function typeOn(e) {
  const lines = [...e.querySelectorAll('.ln')]; const full = lines.map((l) => l.dataset.full); lines.forEach((l) => { l.textContent = ''; });
  let i = 0, j = 0;
  const step = () => { if (i >= lines.length) return; j++; lines[i].textContent = full[i].slice(0, j); if (j >= full[i].length) { i++; j = 0; } setTimeout(step, 16); };
  step();
}
const io = new IntersectionObserver((es) => {
  for (const x of es) if (x.isIntersecting) { const e = x.target; if (e.classList.contains('on')) continue; e.classList.add('on'); if (e.classList.contains('win')) typeOn(e); }
}, { rootMargin: '0px 0px -18% 0px', threshold: 0.5 });

// ---------- chapter ----------
async function loadChapter(n) {
  for (const p of panels) p.inst?.dispose?.();
  panels = []; strip.innerHTML = '';
  const C = await (await fetch(`chapters/ch${String(n).padStart(2, '0')}_live.json`, { cache: 'no-store' })).json();
  const head = document.createElement('div'); head.className = 'chapterhead';
  head.innerHTML = `<div class="series">THE THIRTEENTH SHADOW</div><div class="num">CHAPTER ${n}</div><div class="title"></div><div class="hint">SCROLL</div>`;
  head.querySelector('.title').textContent = C.title; strip.append(head);
  const only = Q.get('page') ? Q.get('page').split(',').map(Number) : null;
  for (const pg of C.pages) {
    if (only && !only.includes(pg.page)) continue;
    const page = document.createElement('div'); page.className = 'page'; page.dataset.page = pg.page; strip.append(page);
    for (const P of pg.panels) {
      P.page = pg.page;
      const [x, y, w, h] = P.rect;
      let x0 = x * PAGE_W, y0 = y * PAGE_H, x1 = (x + w) * PAGE_W, y1 = (y + h) * PAGE_H;
      if (x > 0.001) x0 += GUTTER / 2; if (x + w < 0.999) x1 -= GUTTER / 2;
      if (y > 0.001) y0 += GUTTER / 2; if (y + h < 0.999) y1 -= GUTTER / 2;
      const div = document.createElement('div'); div.className = 'panel'; div.dataset.id = P.id;
      Object.assign(div.style, { left: (x0 / PAGE_W * 100) + '%', top: (y0 / PAGE_H * 100) + '%', width: ((x1 - x0) / PAGE_W * 100) + '%', height: ((y1 - y0) / PAGE_H * 100) + '%' });
      page.append(div);
      const letters = [];
      for (const L of P.letters || []) {
        if (L.type === 'window') L.cls = /EMERGENCY|FAIL|DEATH|WARNING|DANGER|LETHAL|PROBABILITY/i.test((L.lines || []).join(' ')) ? 'red' : /COMPLETE|REWARD|ACQUIRED|LEARNED|OBTAINED/i.test((L.lines || []).join(' ')) ? 'gold' : '';
        const e = letterEl(L); div.append(e); letters.push({ L, e }); io.observe(e);
      }
      panels.push({ spec: P, div, letters, inst: null, building: false, placedAt: 0 });
    }
  }
  const end = document.createElement('div'); end.className = 'end'; end.innerHTML = `End of Chapter ${n}.`; strip.append(end);
  layout();
}

function layout() {
  const w = W();
  document.documentElement.style.setProperty('--w', w + 'px');
  document.documentElement.style.setProperty('--fs', (w * 0.034) + 'px');
  for (const pg of strip.querySelectorAll('.page')) pg.style.height = (w * PAGE_H / PAGE_W) + 'px';
  for (const p of panels) p.placedAt = 0;
}
function resize() { renderer.setSize(window.innerWidth, window.innerHeight, false); layout(); }
window.addEventListener('resize', resize);

let lastY = 0; const bar = document.getElementById('bar');
const prog = document.getElementById('prog');
window.addEventListener('scroll', () => { bar.classList.toggle('hide', scrollY > lastY && scrollY > 200); lastY = scrollY; prog.style.width = (100 * scrollY / Math.max(1, document.body.scrollHeight - innerHeight)) + '%'; }, { passive: true });

// rain ambience (generated noise, no file)
let audio = null;
document.getElementById('snd').onclick = (ev) => {
  if (!audio) {
    const ac = new AudioContext(), len = ac.sampleRate * 2, b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
    let last = 0; for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5 + (Math.random() * 2 - 1) * 0.05; }
    const src = ac.createBufferSource(); src.buffer = b; src.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600;
    const g = ac.createGain(); g.gain.value = 0.25; src.connect(f).connect(g).connect(ac.destination); src.start();
    audio = { ac, g, on: true };
  } else { audio.on = !audio.on; audio.g.gain.value = audio.on ? 0.25 : 0; }
  ev.currentTarget.classList.toggle('on', audio.on);
};

let building = 0;
async function build(p) {
  p.building = true; building++;
  try { p.inst = await buildStage(p.spec); p.div.classList.add('ready'); }
  catch (err) { console.error('panel', p.spec.id, err); p.failed = true; }
  building--; p.building = false;
}

function frame() {
  requestAnimationFrame(frame);
  const t = clock.getElapsedTime(), vh = window.innerHeight;
  // action time moves by the frame's time, at most 1/20 s: when building other panels stalls the page, an action pauses instead of skipping ahead
  const dt = Math.min(0.05, Math.max(0, t - (frame.lastT ?? t))); frame.lastT = t;
  // a scene background leaves its colour as the clear colour: reset to transparent before wiping the whole canvas
  renderer.setClearColor(0x000000, 0); renderer.setScissorTest(false); renderer.clear(); renderer.setScissorTest(true);
  for (const p of panels) {
    const r = p.div.getBoundingClientRect();
    const near = r.bottom > -vh * 1.0 && r.top < vh * 2.5;
    if (!near) { p.seenAt = null; if (p.inst && (r.bottom < -vh * 5 || r.top > vh * 6)) { p.inst.dispose(); p.inst = null; p.placedAt = 0; p.div.classList.remove('ready'); } continue; }
    if (!p.inst) { if (!p.building && !p.failed && building < 2) build(p); continue; }
    // aim the camera first (update) and refresh its matrices, so letters land on the real projected heads and windows
    if (p.placedAt !== r.width) { p.inst.resize(r.width, r.height); p.inst.update(t); p.inst.camera.updateMatrixWorld(); placeLetters(p); p.placedAt = r.width; }
    if (r.bottom < 0 || r.top > vh) { p.seenAt = null; continue; }   // off screen: its action replays next time it comes into view
    // action panels start moving once they are well into view
    if (p.seenAt == null && r.top < vh * 0.72 && r.bottom > vh * 0.28) { p.seenAt = t; p.lt = 0; }
    else if (p.seenAt != null) p.lt += dt;
    p.inst.resize(r.width, r.height);
    p.inst.update(t, p.seenAt == null ? 0 : p.lt);
    renderer.setViewport(r.left, vh - r.bottom, r.width, r.height);
    renderer.setScissor(r.left, vh - r.bottom, r.width, r.height);
    renderer.render(p.inst.scene, p.inst.camera);
  }
}

await document.fonts.ready.catch(() => {});
await loadChapter(1);
resize();
document.getElementById('loading').remove();
frame();
window.__reader = { panels, renderer, frame };   // for checks: frame() steps the reader once
