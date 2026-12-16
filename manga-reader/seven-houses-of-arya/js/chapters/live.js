// 1-2-1 pipeline demo: Chapter 1, page 5.
// 1) three.js layout (ch01.js panels 9-10)  2) Kling repaint (out/kling_ch01_p05_v3.png (pass 3, 2,127-word prompt + silhouette guide))  3) live depth-parallax panels here.
export default [
  { h: 1338 / 1536, gap: 0, gutter: '#ffffff',
    live: { image: 'live/ch01_p05_top.jpg', depth: 'live/ch01_p05_top_depth.png', mask: 'live/ch01_p05_top_mask.png', strength: 0.35, parallax: 0.08, breath: 0, rimColor: '#ffb070', rim: 0.04 },
    particles: [{ count: 70, color: '#1a1210', size: 0.03, box: [2.6, 2.4, 1.2], at: [0, 0, 0.7], wind: 0.25, rise: -0.05 }],
    speed: { type: 'streak', from: 0, to: 32, top: 35, bottom: 95, count: 30, color: '#e8dcd0', opacity: 0.55 },
    bubbles: [{ text: 'I was going to pay!', x: 50, y: 11, tail: [53, 24], w: 54 }] },
  { h: 1340 / 1536, gap: 0.03, gutter: '#ffffff',
    live: { image: 'live/ch01_p05_bot.jpg', depth: 'live/ch01_p05_bot_depth.png', mask: 'live/ch01_p05_bot_mask.png', strength: 0.3, parallax: 0.07, breath: 0, rimColor: '#ffd0a0', rim: 0.03 },
    particles: [{ count: 40, color: '#ffe0b0', size: 0.05, glow: true, box: [2.6, 2.4, 1.0], at: [0, 0, 0.6], rise: 0.04, wind: 0.05 }],
    bubbles: [{ text: 'COME BACK HERE!', x: 68, y: 12, tail: [99, 4], w: 40 }] },
];
