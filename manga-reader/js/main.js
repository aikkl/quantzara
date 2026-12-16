// Vertical webtoon reader: one fixed WebGL canvas, each panel rendered into its own scissor rect.
import * as THREE from 'three';
import { buildPanel } from './panel.js';
import { buildOverlay } from './overlay.js';

export const CHAPTERS = [
  [1, 'The Boy from Willowbrook'], [2, 'The Road North'], [3, 'The Ring'], [4, 'Brookmere Burns'], [5, 'The Road Beyond Home'],
  [6, 'The City of Ravensford'], [7, 'The Trial'], [8, 'Awakening'], [9, 'Level Up'], [10, 'The Duel'],
  [11, 'The Hunt'], [12, 'The Enemy'], [13, 'The First Job'], [14, 'Blood Money'], [15, 'The Prisoner'],
];

const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setClearColor(0x000000, 0);
renderer.autoClear = false;
const strip = document.getElementById('strip');
const sel = document.getElementById('chap');
for (const [n, t] of CHAPTERS) { const o = document.createElement('option'); o.value = n; o.textContent = `Chapter ${n}: ${t}`; sel.appendChild(o); }

let panels = []; // {spec, div, built, inst}
let current = 1;
const clock = new THREE.Clock();

function stripWidth() { return Math.min(window.innerWidth, 720); }

async function loadChapter(n) {
  current = n; sel.value = n;
  for (const p of panels) p.inst?.dispose();
  panels = []; strip.innerHTML = '';
  let mod;
  try { mod = await import(n === 'live' ? './chapters/live.js' : `./chapters/ch${String(n).padStart(2, '0')}.js`); }
  catch (e) { strip.innerHTML = `<div class="end">Chapter ${n} is not built yet.</div>`; console.error(e); return; }
  const W = stripWidth();
  const head = document.createElement('div'); head.className = 'chapterhead';
  head.innerHTML = n === 'live' ? `<h1>Live page</h1><h2>Chapter 1, page 5: three.js, Kling, three.js</h2>` : `<h1>Chapter ${n}</h1><h2>${(CHAPTERS[n - 1] || [])[1] || ''}</h2>`;
  strip.appendChild(head);
  for (const spec of mod.default) {
    const gap = document.createElement('div'); gap.className = 'gap';
    gap.style.height = (W * (spec.gap ?? 0.06)) + 'px'; gap.style.background = spec.gutter || '#ffffff';
    strip.appendChild(gap);
    const div = document.createElement('div'); div.className = 'panel';
    div.style.height = (W * (spec.h || 1.2)) + 'px';
    strip.appendChild(div);
    panels.push({ spec, div, inst: null, gapEl: gap });
  }
  const tail = document.createElement('div'); tail.className = 'gap'; tail.style.height = (W * 0.08) + 'px'; tail.style.background = '#fff'; strip.appendChild(tail);
  const end = document.createElement('div'); end.className = 'end';
  end.innerHTML = n === 'live' ? `End of the live test page.` : n < CHAPTERS.length ? `End of Chapter ${n}<br><button id="nextch">Chapter ${n + 1}: ${CHAPTERS[n][1]} ▶</button>` : `To be continued.`;
  strip.appendChild(end);
  end.querySelector('#nextch')?.addEventListener('click', () => go(n + 1));
  layoutOverlays();
  window.scrollTo(0, 0);
  location.hash = 'ch=' + n;
}

function layoutOverlays() {
  const W = stripWidth();
  for (const p of panels) {
    p.div.style.height = (W * (p.spec.h || 1.2)) + 'px';
    p.gapEl.style.height = (W * (p.spec.gap ?? 0.06)) + 'px';
    buildOverlay(p.div, p.spec, W, W * (p.spec.h || 1.2), p.spec.gutterNext || p.spec.gutter || '#ffffff');
  }
}

function go(n) { if (n >= 1 && n <= CHAPTERS.length) loadChapter(n); }
sel.onchange = () => go(+sel.value);
document.getElementById('prev').onclick = () => go(current - 1);
document.getElementById('next').onclick = () => go(current + 1);

function resize() { renderer.setSize(window.innerWidth, window.innerHeight, false); }
window.addEventListener('resize', () => { resize(); layoutOverlays(); });
resize();

function frame() {
  requestAnimationFrame(frame);
  const t = clock.getElapsedTime();
  const vh = window.innerHeight, pr = renderer.getPixelRatio();
  renderer.setScissorTest(false); renderer.clear();
  renderer.setScissorTest(true);
  let builtThisFrame = 0;
  for (const p of panels) {
    const r = p.div.getBoundingClientRect();
    const near = r.bottom > -vh * 1.5 && r.top < vh * 2.5;
    if (!near) { if (p.inst && (r.bottom < -vh * 4 || r.top > vh * 5)) { p.inst.dispose(); p.inst = null; } continue; }
    if (!p.inst) { if (builtThisFrame >= 1) continue; p.inst = buildPanel(p.spec); builtThisFrame++; }
    if (r.bottom < 0 || r.top > vh) continue;
    const { scene, camera, env, update } = p.inst;
    env.uPR.value = pr;
    camera.aspect = r.width / r.height; camera.updateProjectionMatrix();
    const k = Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height)));
    update(t, k);
    renderer.setViewport(r.left, vh - r.bottom, r.width, r.height);
    renderer.setScissor(r.left, vh - r.bottom, r.width, r.height);
    renderer.render(scene, camera);
  }
}

await document.fonts.ready;
const m = /ch=(\w+)/.exec(location.hash);
await loadChapter(m ? (m[1] === 'live' ? 'live' : +m[1]) : 1);
document.getElementById('loading').remove();
frame();
window.__reader = { panels, go };
window.show = (i) => { panels[i].div.scrollIntoView({ block: "start" }); window.scrollBy(0, -45); return scrollY; };
window.exportPage = async (chapter, page, W = 768) => {
  const { exportPage } = await import('./export.js');
  const mod = await import(`./chapters/ch${String(chapter).padStart(2, '0')}.js`);
  const specs = mod.default.slice((page - 1) * 2, page * 2);
  return exportPage(specs, `ch${String(chapter).padStart(2, '0')}_p${String(page).padStart(2, '0')}`, W);
};
