// Export one manhwa page (two panels) as a 9:16 layout render + depth map + character mask,
// for the 1-2-1 pipeline: three.js layout -> Kling repaint -> three.js live page.
import * as THREE from 'three';
import { buildPanel } from './panel.js';

const depthMat = new THREE.ShaderMaterial({
  uniforms: { uFar: { value: 40 } },
  vertexShader: `varying float vD; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform float uFar; varying float vD; void main(){ float d = clamp(vD / uFar, 0.0, 1.0); gl_FragColor = vec4(vec3(1.0 - sqrt(d)), 1.0); }`,
  side: THREE.DoubleSide,
});
const white = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
const black = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide });

export async function exportPage(specs, name, W = 768) {
  const H = Math.round(W * 16 / 9), gut = Math.round(W * 0.03);
  const ph = Math.round((H - gut) / 2);
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = ph;
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1);
  const pages = { color: mk(W, H, '#ffffff'), depth: mk(W, H, '#000000'), mask: mk(W, H, '#000000') };
  for (let i = 0; i < specs.length; i++) {
    const inst = buildPanel(specs[i]);
    inst.env.uPR.value = 1;
    inst.camera.aspect = W / ph; inst.camera.updateProjectionMatrix();
    inst.update(0, 0.5);
    const y = i * (ph + gut);
    // colour
    r.setClearColor(0x000000, 1); r.clear(); r.render(inst.scene, inst.camera);
    pages.color.ctx.drawImage(canvas, 0, y);
    // hide points / sprites for the data passes
    const hidden = [];
    inst.scene.traverse(o => { if ((o.isPoints || o.isSprite) && o.visible) { o.visible = false; hidden.push(o); } });
    // depth
    const sky = []; inst.scene.traverse(o => { if (o.renderOrder === -10 && o.visible) { o.visible = false; sky.push(o); } });
    const bg = inst.scene.background; inst.scene.background = null;
    inst.scene.overrideMaterial = depthMat; r.setClearColor(0x000000, 1); r.clear(); r.render(inst.scene, inst.camera);
    pages.depth.ctx.drawImage(canvas, 0, y);
    // character mask
    const charSet = new Set(); for (const c of inst.chars) c.traverse(o => charSet.add(o));
    const saved = [];
    inst.scene.traverse(o => { if (o.isMesh) { saved.push([o, o.material]); o.material = charSet.has(o) ? white : black; } });
    inst.scene.overrideMaterial = null; r.clear(); r.render(inst.scene, inst.camera);
    pages.mask.ctx.drawImage(canvas, 0, y);
    for (const [o, m] of saved) o.material = m;
    for (const o of hidden.concat(sky)) o.visible = true;
    inst.scene.background = bg;
    inst.dispose();
  }
  r.dispose();
  const out = {};
  for (const k of Object.keys(pages)) {
    const blob = await new Promise(res => pages[k].c.toBlob(res, 'image/png'));
    const res = await fetch(`/save?name=${name}_${k}.png`, { method: 'POST', body: blob });
    out[k] = res.status;
  }
  return out;
}
function mk(w, h, fill) { const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d'); ctx.fillStyle = fill; ctx.fillRect(0, 0, w, h); return { c, ctx }; }
