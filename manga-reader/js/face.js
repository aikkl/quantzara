// Ink-drawn manhwa faces painted on a canvas and wrapped on the front of the head.
// Canvas spans ~115 degrees of the head horizontally, from brow-top to chin vertically.
import * as THREE from 'three';

const W = 1024, H = 512;
const cache = new Map();

// x positions are mirrored around 0.5; eye centre at ex, ey.
function lid(ctx, cx, cy, w, h, side, o) {
  // side: -1 left eye (viewer's left), +1 right eye
  const tilt = (o.tilt ?? 0.18) * side;           // outer corner rises for sharp eyes
  const ix = cx - side * w * 0.5, ox = cx + side * w * 0.5; // inner, outer corner x
  const iy = cy + h * 0.15, oy = cy - h * tilt;
  // eye white
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ix, iy);
  ctx.quadraticCurveTo(cx, cy - h * (o.open ?? 0.9), ox, oy);
  ctx.quadraticCurveTo(cx, cy + h * (o.lower ?? 0.55), ix, iy);
  ctx.closePath();
  ctx.fillStyle = o.white || '#f2efe8';
  if ((o.open ?? 0.9) > 0.05) ctx.fill();
  ctx.clip();
  if ((o.open ?? 0.9) > 0.05) {
    // iris
    const ir = h * (o.iris ?? 0.62);
    const ixc = cx + (o.look ?? 0) * w * 0.25 * side * 0 + (o.lookX ?? 0) * w * 0.3;
    const iyc = cy + (o.lookY ?? 0) * h * 0.4 + h * 0.08;
    const g = ctx.createRadialGradient(ixc, iyc + ir * 0.2, ir * 0.1, ixc, iyc, ir);
    g.addColorStop(0, o.irisLight || '#8a8f99');
    g.addColorStop(1, o.irisColor || '#2a2d35');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(ixc, iyc, ir, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#050507';
    ctx.beginPath(); ctx.arc(ixc, iyc, ir * (o.pupil ?? 0.42), 0, Math.PI * 2); ctx.fill();
    if (o.glow) {
      ctx.fillStyle = o.glow;
      ctx.beginPath(); ctx.arc(ixc, iyc, ir * 0.35, 0, Math.PI * 2); ctx.fill();
    }
    // highlight
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.arc(ixc - side * ir * 0.35, iyc - ir * 0.35, ir * 0.18, 0, Math.PI * 2); ctx.fill();
    // upper-lid shadow over the eye
    ctx.fillStyle = 'rgba(20,16,20,0.45)';
    ctx.beginPath(); ctx.ellipse(cx, cy - h * 0.75, w * 0.62, h * 0.55, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // upper lid: thick black stroke, heavier at the outer corner
  ctx.strokeStyle = '#050507'; ctx.lineCap = 'round';
  ctx.lineWidth = o.lidW ?? 11;
  ctx.beginPath();
  ctx.moveTo(ix - side * 4, iy + 2);
  ctx.quadraticCurveTo(cx, cy - h * (o.open ?? 0.9) - 4, ox + side * 10, oy - 2);
  ctx.stroke();
  if (o.lashes) {
    ctx.lineWidth = 5;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(ox - side * k * 9, oy - 2 + k * 2);
      ctx.lineTo(ox + side * (14 - k * 3), oy - 12 - k * 3);
      ctx.stroke();
    }
  }
  // lower lid: short thin line at the outer half
  if ((o.open ?? 0.9) > 0.05) {
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy + h * (o.lower ?? 0.55) * 0.5 + 2);
    ctx.quadraticCurveTo(cx + side * w * 0.3, cy + h * 0.4, ox + side * 2, oy + 4);
    ctx.stroke();
  }
  // crease line above the lid
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - side * w * 0.1, cy - h * 1.05);
  ctx.quadraticCurveTo(cx + side * w * 0.35, cy - h * 1.15, ox + side * 6, oy - h * 0.35);
  ctx.stroke();
}

function brow(ctx, cx, cy, w, side, ang, thick) {
  // ang > 0 = angry (inner end down)
  ctx.fillStyle = '#060608';
  const ix = cx - side * w * 0.55, ox = cx + side * w * 0.6;
  const iy = cy + ang * 26, oy = cy - ang * 6 - 6;
  ctx.beginPath();
  ctx.moveTo(ix, iy);
  ctx.quadraticCurveTo(cx, cy - 16 - thick * 0.3, ox, oy);
  ctx.lineTo(ox - side * 6, oy + thick * 0.35);
  ctx.quadraticCurveTo(cx, cy - 8 + thick * 0.4, ix + side * 2, iy + thick);
  ctx.closePath();
  ctx.fill();
}

function hatch(ctx, x, y, w, h, n, ang, alpha = 0.5, lw = 2) {
  ctx.save();
  ctx.strokeStyle = `rgba(10,8,12,${alpha})`; ctx.lineWidth = lw; ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const t = i / Math.max(1, n - 1);
    const sx = x + t * w, sy = y + Math.sin(t * 7.3) * 3;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(ang) * h, sy + Math.sin(ang) * h); ctx.stroke();
  }
  ctx.restore();
}

function mouth(ctx, kind, cx, cy, o) {
  ctx.strokeStyle = '#070608'; ctx.lineCap = 'round'; ctx.fillStyle = '#1a0a0c';
  const w = o.mouthW ?? 100;
  switch (kind) {
    case 'grin': {
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.75, cy - 12);
      ctx.quadraticCurveTo(cx, cy + 34, cx + w * 0.85, cy - 16);
      ctx.quadraticCurveTo(cx, cy + 6, cx - w * 0.75, cy - 12);
      ctx.fillStyle = '#f4efe6'; ctx.fill();
      ctx.lineWidth = 5; ctx.stroke();
      ctx.lineWidth = 2.5;
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(cx + i * 16, cy - 2); ctx.lineTo(cx + i * 15, cy + 12); ctx.stroke(); }
      break; }
    case 'smirk':
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(cx - w * 0.5, cy + 2); ctx.quadraticCurveTo(cx + w * 0.1, cy + 8, cx + w * 0.6, cy - 12); ctx.stroke();
      break;
    case 'shout': {
      ctx.beginPath();
      ctx.ellipse(cx, cy + 10, w * 0.62, 34, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#2a0b0e'; ctx.fill(); ctx.lineWidth = 5; ctx.stroke();
      ctx.fillStyle = '#f1ece2';
      ctx.fillRect(cx - w * 0.5, cy - 20, w, 12);
      ctx.fillRect(cx - w * 0.4, cy + 30, w * 0.8, 8);
      ctx.fillStyle = '#8a2a30';
      ctx.beginPath(); ctx.ellipse(cx, cy + 26, w * 0.3, 8, 0, 0, Math.PI * 2); ctx.fill();
      break; }
    case 'open':
      ctx.beginPath(); ctx.ellipse(cx, cy + 4, w * 0.3, 16, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#2a0b0e'; ctx.fill(); ctx.lineWidth = 4; ctx.stroke();
      break;
    case 'frown':
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(cx - w * 0.45, cy + 6); ctx.quadraticCurveTo(cx, cy - 6, cx + w * 0.45, cy + 6); ctx.stroke();
      break;
    case 'smile':
      ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.moveTo(cx - w * 0.5, cy - 4); ctx.quadraticCurveTo(cx, cy + 14, cx + w * 0.5, cy - 4); ctx.stroke();
      break;
    case 'teeth': // gritted
      ctx.beginPath(); ctx.rect(cx - w * 0.5, cy - 10, w, 22);
      ctx.fillStyle = '#efe9de'; ctx.fill(); ctx.lineWidth = 4.5; ctx.stroke();
      ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - w * 0.5, cy + 1); ctx.lineTo(cx + w * 0.5, cy + 1); ctx.stroke();
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(cx + i * 14, cy - 10); ctx.lineTo(cx + i * 14, cy + 12); ctx.stroke(); }
      break;
    default: // neutral line
      ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.moveTo(cx - w * 0.4, cy); ctx.quadraticCurveTo(cx, cy + 3, cx + w * 0.4, cy - 1); ctx.stroke();
  }
  // lower-lip shadow
  if (kind !== 'shout') { ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,6,8,0.6)'; ctx.beginPath(); ctx.moveTo(cx - 14, cy + 22); ctx.lineTo(cx + 14, cy + 22); ctx.stroke(); }
}

const EXPR = {
  neutral:  { brow: 0.1, open: 0.8, mouth: 'neutral' },
  cold:     { brow: 0.35, open: 0.55, mouth: 'neutral' },
  serious:  { brow: 0.4, open: 0.75, mouth: 'frown' },
  grin:     { brow: 0.15, open: 0.55, mouth: 'grin', squint: true },
  smirk:    { brow: 0.2, open: 0.6, mouth: 'smirk' },
  angry:    { brow: 0.9, open: 0.7, mouth: 'teeth' },
  shout:    { brow: 1.0, open: 0.95, mouth: 'shout', iris: 0.45 },
  surprised:{ brow: -0.5, open: 1.1, mouth: 'open', iris: 0.48 },
  sad:      { brow: -0.6, open: 0.6, mouth: 'frown' },
  closed:   { brow: 0.0, open: 0.0, mouth: 'neutral' },
  smile:    { brow: -0.1, open: 0.6, mouth: 'smile', squint: true },
  unimpressed: { brow: 0.3, open: 0.5, mouth: 'frown' },
  determined: { brow: 0.6, open: 0.8, mouth: 'frown' },
  wide:     { brow: -0.3, open: 1.15, mouth: 'neutral', iris: 0.4 },
};

// look: {style, irisColor, irisLight, lashes, glasses, scar, beard, wrinkles, blush, glow, skin}
export function faceTexture(look, expr = 'neutral') {
  const key = JSON.stringify([look, expr]);
  if (cache.has(key)) return cache.get(key);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const e = { ...EXPR[expr] || EXPR.neutral, ...(typeof expr === 'object' ? expr : {}) };
  const style = look.style || 'sharp';
  const ey = H * 0.45, ex = W * 0.5, sep = W * (look.sep ?? 0.2);
  const ew = style === 'soft' ? 150 : style === 'round' ? 130 : 160;
  const eh = style === 'sharp' ? 46 : style === 'soft' ? 60 : 52;
  const tilt = style === 'sharp' ? 0.32 : style === 'soft' ? 0.12 : style === 'old' ? 0.05 : 0.2;
  // nose shadow side (left of nose, hatched) and cheek hatching
  hatch(ctx, ex + 14, H * 0.5, 30, 60, 5, 1.9, 0.35, 3.5);
  if (style !== 'soft') {
    hatch(ctx, ex - sep - 70, H * 0.6, 30, 40, 4, 2.0, 0.25, 2);
    hatch(ctx, ex + sep + 50, H * 0.6, 30, 40, 4, 1.2, 0.25, 2);
  }
  if (look.blush || e.blush) {
    ctx.fillStyle = 'rgba(214,90,90,0.28)';
    ctx.beginPath(); ctx.ellipse(ex - sep - 10, H * 0.62, 60, 22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(ex + sep + 10, H * 0.62, 60, 22, 0, 0, Math.PI * 2); ctx.fill();
  }
  for (const side of [-1, 1]) {
    const cx = ex + side * sep;
    const open = e.squint ? Math.min(e.open, 0.45) : e.open;
    if (open <= 0.05) {
      ctx.strokeStyle = '#050507'; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx - ew * 0.5, ey); ctx.quadraticCurveTo(cx, ey + 14, cx + ew * 0.5, ey - side * 6); ctx.stroke();
    } else {
      lid(ctx, cx, ey, ew, eh, side, { open, tilt, iris: e.iris ?? (style === 'soft' ? 0.7 : 0.6),
        irisColor: look.irisColor, irisLight: look.irisLight, lashes: look.lashes, glow: look.glow,
        lookX: (e.lookX ?? 0), lookY: e.lookY ?? 0, lidW: style === 'soft' ? 15 : 18 });
    }
    brow(ctx, cx, ey - eh - 40 + (e.brow > 0 ? e.brow * 8 : e.brow * 14), ew * 1.05, side, e.brow, style === 'soft' ? 14 : 24);
  }
  // shadow under the brows (heavy for angry/cold)
  if (e.brow > 0.3) hatch(ctx, ex - sep - 50, ey - eh - 26, sep * 2 + 100, 18, 30, 1.2, 0.25, 2);
  // nose
  ctx.strokeStyle = '#0a0809'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ex + 8, H * 0.5); ctx.lineTo(ex + 20, H * 0.58); ctx.lineTo(ex + 2, H * 0.6); ctx.stroke();
  // mouth
  mouth(ctx, e.mouth, ex + 4, H * 0.69, { mouthW: style === 'soft' ? 76 : 92 });
  if (look.wrinkles) {
    ctx.strokeStyle = 'rgba(10,8,8,0.55)'; ctx.lineWidth = 3;
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(ex + s * 50, H * 0.6); ctx.quadraticCurveTo(ex + s * 80, H * 0.7, ex + s * 70, H * 0.8); ctx.stroke();
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(ex + s * (sep + 52), ey - 6 + k * 10); ctx.lineTo(ex + s * (sep + 76), ey - 2 + k * 12); ctx.stroke(); }
    }
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(ex - 90, H * 0.16 + k * 14); ctx.quadraticCurveTo(ex, H * 0.13 + k * 14, ex + 90, H * 0.16 + k * 14); ctx.stroke(); }
  }
  if (look.scar) { // scar across left cheek (viewer's right)
    ctx.strokeStyle = '#5a1e22'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(ex + sep - 20, ey + 20); ctx.lineTo(ex + sep + 50, H * 0.72); ctx.stroke();
    ctx.lineWidth = 2; for (let k = 0; k < 4; k++) { const t = k / 3; const x = ex + sep - 20 + 70 * t, y = ey + 20 + (H * 0.72 - ey - 20) * t; ctx.beginPath(); ctx.moveTo(x - 8, y + 4); ctx.lineTo(x + 8, y - 4); ctx.stroke(); }
  }
  if (look.foreheadScar) {
    ctx.strokeStyle = '#5a1e22'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(ex - 30, H * 0.05); ctx.lineTo(ex + 10, ey - 70); ctx.stroke();
  }
  if (look.beard) {
    ctx.fillStyle = look.beard;
    ctx.beginPath(); ctx.moveTo(ex - 150, H * 0.6); ctx.quadraticCurveTo(ex - 120, H * 1.02, ex, H * 1.0);
    ctx.quadraticCurveTo(ex + 120, H * 1.02, ex + 150, H * 0.6); ctx.lineTo(ex + 80, H * 0.68);
    ctx.quadraticCurveTo(ex, H * 0.64, ex - 80, H * 0.68); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 2;
    for (let k = 0; k < 18; k++) { const x = ex - 120 + k * 14; ctx.beginPath(); ctx.moveTo(x, H * 0.75); ctx.lineTo(x + 4, H * 0.9); ctx.stroke(); }
    mouth(ctx, e.mouth, ex + 4, H * 0.69, { mouthW: 92 });
  }
  if (look.glasses) {
    ctx.strokeStyle = '#141414'; ctx.lineWidth = 7;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(ex + side * sep, ey + 2, 74, 52, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(ex + side * sep - 40, ey - 30); ctx.lineTo(ex + side * sep - 10, ey - 40); ctx.stroke(); ctx.restore();
    }
    ctx.beginPath(); ctx.moveTo(ex - sep + 74, ey); ctx.quadraticCurveTo(ex, ey - 16, ex + sep - 74, ey); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ex - sep - 74, ey); ctx.lineTo(0, ey - 10); ctx.moveTo(ex + sep + 74, ey); ctx.lineTo(W, ey - 10); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}
