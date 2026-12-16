// 2D manhwa layer over each 3D panel: speed lines, diagonal cuts, bubbles, captions, SFX, titles.
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent && parent.appendChild(e); return e; };
const rnd = (seed) => { let s = (seed * 9301 + 49297) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

export function buildOverlay(div, P, W, H, gutter = '#ffffff') {
  div.innerHTML = '';
  const fs = W * 0.041; // base lettering size
  // speed lines + cuts (under the lettering)
  const fx = el('svg', { class: 'fx', viewBox: `0 0 ${W} ${H}`, width: W, height: H });
  div.appendChild(fx);
  const sp = P.speed;
  if (sp) {
    const R = rnd(sp.seed || 3), color = sp.color || '#0a0a0a', op = sp.opacity ?? 0.85;
    if (sp.type === 'radial') {
      const fx0 = (sp.focus?.[0] ?? 50) / 100 * W, fy0 = (sp.focus?.[1] ?? 50) / 100 * H;
      const n = sp.count || 90, inner = (sp.clear ?? 0.42) * W * 0.75;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + R() * 0.05;
        const r0 = inner * (0.8 + R() * 0.6), r1 = Math.max(W, H) * 1.3, wdt = (0.0015 + R() * 0.005);
        const p = `M${fx0 + Math.cos(a) * r0},${fy0 + Math.sin(a) * r0} L${fx0 + Math.cos(a - wdt) * r1},${fy0 + Math.sin(a - wdt) * r1} L${fx0 + Math.cos(a + wdt) * r1},${fy0 + Math.sin(a + wdt) * r1}Z`;
        el('path', { d: p, fill: color, opacity: op }, fx);
      }
    } else { // streaks: horizontal motion lines in a band
      const n = sp.count || 40, x0 = (sp.from ?? 0) / 100 * W, x1 = (sp.to ?? 100) / 100 * W;
      const y0 = (sp.top ?? 0) / 100 * H, y1 = (sp.bottom ?? 100) / 100 * H, ang = (sp.angle || 0) * Math.PI / 180;
      for (let i = 0; i < n; i++) {
        const y = y0 + R() * (y1 - y0), len = (x1 - x0) * (0.3 + R() * 0.7), xs = x0 + R() * (x1 - x0 - len);
        const t = 1 + R() * 2.5;
        el('path', { d: `M${xs},${y} L${xs + len},${y + Math.tan(ang) * len - t / 2} L${xs + len},${y + Math.tan(ang) * len + t / 2}Z`, fill: color, opacity: op * (0.5 + R() * 0.5) }, fx);
      }
    }
  }
  if (P.flash) { // white impact flash burst
    const g = el('radialGradient', { id: 'fl' + Math.random().toString(36).slice(2) }, el('defs', {}, fx));
    el('stop', { offset: '0', 'stop-color': P.flash.color || '#fff', 'stop-opacity': P.flash.opacity ?? 0.9 }, g);
    el('stop', { offset: '1', 'stop-color': P.flash.color || '#fff', 'stop-opacity': 0 }, g);
    el('circle', { cx: (P.flash.x ?? 50) / 100 * W, cy: (P.flash.y ?? 50) / 100 * H, r: (P.flash.r ?? 40) / 100 * W, fill: `url(#${g.id})` }, fx);
  }
  if (P.cut) {
    const k = (P.cut.size ?? 12) / 100 * H;
    if (P.cut.top === 'left') el('polygon', { points: `0,0 ${W},0 0,${k}`, fill: gutter }, fx);
    if (P.cut.top === 'right') el('polygon', { points: `0,0 ${W},0 ${W},${k}`, fill: gutter }, fx);
    if (P.cut.bottom === 'left') el('polygon', { points: `0,${H} ${W},${H} 0,${H - k}`, fill: gutter }, fx);
    if (P.cut.bottom === 'right') el('polygon', { points: `0,${H} ${W},${H} ${W},${H - k}`, fill: gutter }, fx);
  }
  if (P.vignette !== false) {
    const v = document.createElement('div'); v.className = 'vig'; div.appendChild(v);
  }

  // title
  if (P.title) {
    const t = document.createElement('div'); t.className = 'title'; t.textContent = P.title;
    t.style.fontSize = (W * (P.titleSize || 0.105)) + 'px'; t.style.top = (P.titleY ?? 6) + '%';
    div.appendChild(t);
  }
  // captions
  for (const c of (P.captions || [])) {
    const b = document.createElement('div'); b.className = 'caption' + (c.dark ? ' dark' : '');
    b.textContent = c.text; b.style.fontSize = (fs * (c.size || 0.92)) + 'px';
    b.style.left = (c.x ?? 5) + '%'; b.style.top = (c.y ?? 4) + '%';
    if (c.w) b.style.maxWidth = c.w + '%';
    if (c.center) { b.style.left = '50%'; b.style.transform = 'translateX(-50%)'; }
    div.appendChild(b);
  }
  // system window (blue glowing panel)
  for (const s of (P.system || [])) {
    const b = document.createElement('div'); b.className = 'system';
    b.style.left = (s.x ?? 50) + '%'; b.style.top = (s.y ?? 30) + '%'; b.style.width = (s.w ?? 72) + '%';
    b.style.fontSize = (fs * (s.size || 0.8)) + 'px';
    b.innerHTML = (s.head ? `<div class="sh">${s.head}</div>` : '') + s.lines.map(l => `<div>${l}</div>`).join('');
    div.appendChild(b);
  }
  // bubbles: drawn as one SVG (strokes under fills so the tail joins seamlessly) + HTML text
  const bubbles = P.bubbles || [];
  if (bubbles.length) {
    const svg = el('svg', { class: 'bub', viewBox: `0 0 ${W} ${H}`, width: W, height: H });
    div.appendChild(svg);
    const strokes = el('g', {}, svg), fills = el('g', {}, svg);
    for (const b of bubbles) {
      const kind = b.kind || 'speech';
      const t = document.createElement('div');
      t.className = 'btext ' + kind;
      t.textContent = b.text;
      const size = fs * (b.size || (kind === 'shout' ? 1.15 : kind === 'brush' ? 1.6 : 1));
      t.style.fontSize = size + 'px';
      const bw = (b.w ?? Math.min(62, 14 + b.text.length * 1.35)) / 100 * W;
      t.style.width = bw + 'px';
      div.appendChild(t);
      const th = t.offsetHeight;
      const cx = (b.x ?? 50) / 100 * W, cy = (b.y ?? 15) / 100 * H;
      t.style.left = (cx - bw / 2) + 'px'; t.style.top = (cy - th / 2) + 'px';
      const rx = bw / 2 * (kind === 'think' ? 1.3 : 1.28) + size * 0.4, ry = th / 2 * 1.42 + size * 0.55;
      const sw = Math.max(1.6, W * 0.0032);
      const shape = [];
      if (kind === 'shout') { // spiky burst
        const R = rnd(b.text.length + 3), n = 22; let d = '';
        for (let i = 0; i <= n * 2; i++) { const a = i / (n * 2) * Math.PI * 2; const k = i % 2 ? 1.0 : 1.22 + R() * 0.12; d += (i ? 'L' : 'M') + (cx + Math.cos(a) * rx * k) + ',' + (cy + Math.sin(a) * ry * k); }
        shape.push(['path', { d: d + 'Z' }]);
      } else if (kind === 'box') {
        shape.push(['rect', { x: cx - rx * 0.9, y: cy - ry * 0.8, width: rx * 1.8, height: ry * 1.6 }]);
      } else {
        shape.push(['ellipse', { cx, cy, rx, ry }]);
      }
      if (b.tail) {
        const tx = b.tail[0] / 100 * W, ty = b.tail[1] / 100 * H;
        const ang = Math.atan2(ty - cy, tx - cx), bwid = Math.min(rx, ry) * 0.22;
        const bx = cx + Math.cos(ang) * rx * 0.75, by = cy + Math.sin(ang) * ry * 0.75;
        const px = -Math.sin(ang) * bwid, py = Math.cos(ang) * bwid;
        const bend = (b.bend ?? 0.15) * Math.hypot(tx - bx, ty - by);
        const mx = (bx + tx) / 2 + px / bwid * bend, my = (by + ty) / 2 + py / bwid * bend;
        shape.push(['path', { d: `M${bx + px},${by + py} Q${mx},${my} ${tx},${ty} Q${mx},${my} ${bx - px},${by - py} Z` }]);
      }
      if (kind === 'think') for (let i = 0; i < 2; i++) shape.push(['circle', { cx: cx + rx * (0.9 + i * 0.25), cy: cy + ry * (0.9 + i * 0.4), r: ry * (0.18 - i * 0.07) }]);
      const fill = b.fill || (kind === 'dark' ? '#0c0c10' : '#ffffff');
      for (const [tag, a] of shape) el(tag, { ...a, fill: 'none', stroke: kind === 'dark' ? '#d8d8e0' : '#0a0a0a', 'stroke-width': sw * 2, 'stroke-linejoin': 'round' }, strokes);
      for (const [tag, a] of shape) el(tag, { ...a, fill, stroke: 'none' }, fills);
    }
    // move text above svg
    for (const t of div.querySelectorAll('.btext')) div.appendChild(t);
  }
  // sound effects
  for (const s of (P.sfx || [])) {
    const e = document.createElement('div'); e.className = 'sfx' + (s.style ? ' ' + s.style : '');
    e.textContent = s.text;
    e.style.fontSize = (W * (s.size || 0.12)) + 'px';
    e.style.left = (s.x ?? 50) + '%'; e.style.top = (s.y ?? 50) + '%';
    e.style.transform = `translate(-50%,-50%) rotate(${s.rot ?? -8}deg) skewX(${s.skew ?? -6}deg)`;
    if (s.color) e.style.color = s.color;
    if (s.stroke) e.style.webkitTextStroke = `${W * 0.006}px ${s.stroke}`;
    div.appendChild(e);
  }
}
