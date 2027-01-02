// hand-painted.js — 高清手繪貼圖（floor-007）：離屏 Canvas 2D，桌機 2048、手機 1536，零圖片檔。
// 進場先用 256px 小圖；第一幀出來後利用空檔分步重畫石材與立面，畫完才換上，省電檔不換。?paint=0 停用。
export const PAINT_SIZE = Object.freeze({ desktop: 2048, mobile: 1536 });
const rng = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

/** 石板：同一套 4x4 排版，每塊有色差、鑿痕、缺角、水痕與縫裡的暗色。 */
export function* paintStone(g, s) {
  const r = rng(7103), cell = s / 4, u = s / 1024;
  g.fillStyle = '#9d9076'; g.fillRect(0, 0, s, s);
  for (let y = 0; y < 4; y++) { for (let x = 0; x < 4; x++) {
    const X = x * cell + 5 * u, Y = y * cell + 5 * u, W = cell - 10 * u, v = 214 + r() * 26, warm = r() * 12, chip = () => (3 + r() * 9) * u;
    g.save(); g.beginPath(); g.moveTo(X + chip(), Y); g.lineTo(X + W - chip(), Y); g.lineTo(X + W, Y + chip()); g.lineTo(X + W, Y + W - chip()); g.lineTo(X + W - chip(), Y + W); g.lineTo(X + chip(), Y + W); g.lineTo(X, Y + W - chip()); g.lineTo(X, Y + chip()); g.closePath();
    const a = g.createLinearGradient(X, Y, X + W, Y + W); a.addColorStop(0, `rgb(${v + 8},${v - 1},${v - 22 - warm})`); a.addColorStop(1, `rgb(${v - 12},${v - 20},${v - 40 - warm})`); g.fillStyle = a; g.fill(); g.clip();
    for (let i = 0; i < 7; i++) { const cx = X + r() * W, cy = Y + r() * W, q = (24 + r() * 70) * u, b = g.createRadialGradient(cx, cy, 0, cx, cy, q); b.addColorStop(0, r() > .5 ? 'rgba(255,252,240,.20)' : 'rgba(150,134,104,.18)'); b.addColorStop(1, 'rgba(200,190,170,0)'); g.fillStyle = b; g.fillRect(cx - q, cy - q, q * 2, q * 2); }
    for (let i = 0; i < 150; i++) { g.fillStyle = r() > .55 ? 'rgba(112,98,74,.22)' : 'rgba(255,252,244,.35)'; g.fillRect(X + r() * W, Y + r() * W, (1 + r() * 3) * u, (1 + r() * 2) * u); }
    g.lineCap = 'round'; for (let i = 0; i < 9; i++) { let px = X + r() * W, py = Y + r() * W, an = -.7 + r() * .5; g.strokeStyle = `rgba(118,104,80,${.12 + r() * .14})`; g.lineWidth = (1 + r() * 1.6) * u; g.beginPath(); g.moveTo(px, py); for (let k = 0; k < 4; k++) { an += (r() - .5) * .5; px += Math.cos(an) * 16 * u; py += Math.sin(an) * 16 * u; g.lineTo(px, py); } g.stroke(); }
    g.lineWidth = 3 * u; g.strokeStyle = 'rgba(255,253,246,.55)'; g.beginPath(); g.moveTo(X + 3 * u, Y + W); g.lineTo(X + 3 * u, Y + 3 * u); g.lineTo(X + W, Y + 3 * u); g.stroke();
    g.strokeStyle = 'rgba(96,84,62,.38)'; g.beginPath(); g.moveTo(X + W - 3 * u, Y); g.lineTo(X + W - 3 * u, Y + W - 3 * u); g.lineTo(X, Y + W - 3 * u); g.stroke(); g.restore();
  } yield; }
}

/** 白牆立面：上排三拱窗、下排一門，位置與 256px 版相同，加窗格、百葉、過樑、門釘與雨痕。 */
export function* paintFacade(g, s) {
  const r = rng(7104), u = s / 256; g.fillStyle = '#f3ecdc'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 260; i++) { const x = r() * s, y = r() * s, w = (8 + r() * 26) * u, h = (2 + r() * 5) * u; g.fillStyle = r() > .5 ? 'rgba(255,253,246,.30)' : 'rgba(206,190,158,.16)'; g.beginPath(); g.ellipse(x, y, w, h, (r() - .5) * .5, 0, 7); g.fill(); } yield;
  for (let i = 0; i < 2600; i++) { g.fillStyle = r() > .5 ? 'rgba(160,144,112,.20)' : 'rgba(255,255,250,.40)'; g.fillRect(r() * s, r() * s, (.3 + r() * .6) * u, (.3 + r() * .5) * u); } yield;
  const arch = (x, y, w, h, fill) => { g.fillStyle = fill; g.beginPath(); g.moveTo(x * u, (y + h) * u); g.lineTo(x * u, (y + w / 2) * u); g.arc((x + w / 2) * u, (y + w / 2) * u, w / 2 * u, Math.PI, 0); g.lineTo((x + w) * u, (y + h) * u); g.closePath(); g.fill(); };
  const line = (c, w, ...p) => { g.strokeStyle = c; g.lineWidth = w * u; g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * u, y * u)); g.stroke(); };
  for (const [i, x] of [28, 106, 184].entries()) {
    arch(x - 4, 48, 52, 82, 'rgba(120,104,74,.28)'); arch(x - 3, 47, 50, 81, '#e2d8c1'); arch(x, 52, 44, 76, i === 1 ? '#2d6db3' : '#2456a6'); arch(x + 6, 58, 32, 64, i === 1 ? '#8cc3d4' : '#173d75');
    g.save(); g.beginPath(); g.rect((x + 6) * u, 58 * u, 32 * u, 64 * u); g.clip();
    if (i === 1) { const sky = g.createLinearGradient(0, 58 * u, 0, 122 * u); sky.addColorStop(0, 'rgba(236,248,250,.7)'); sky.addColorStop(1, 'rgba(40,86,110,.45)'); arch(x + 6, 58, 32, 64, sky); line('rgba(255,255,255,.4)', 3, [x + 8, 112], [x + 30, 66]); }
    else for (let y = 76; y < 122; y += 3.4) { line('rgba(120,168,222,.42)', .8, [x + 7, y], [x + 37, y]); line('rgba(6,18,42,.5)', .9, [x + 7, y + 1.4], [x + 37, y + 1.4]); }
    g.restore(); line(i === 1 ? '#e9f0ee' : '#1d4a90', 1.6, [x + 22, 58], [x + 22, 122]); line(i === 1 ? '#e9f0ee' : '#1d4a90', 1.6, [x + 6, 86], [x + 38, 86]);
    g.fillStyle = '#d8cbb0'; g.fillRect((x - 5) * u, 128 * u, 54 * u, 5 * u); g.fillStyle = 'rgba(92,78,54,.4)'; g.fillRect((x - 5) * u, 133 * u, 54 * u, 2 * u);
    for (let k = 0; k < 5; k++) { const sx = x + r() * 44, len = 14 + r() * 40, a = g.createLinearGradient(0, 134 * u, 0, (134 + len) * u); a.addColorStop(0, 'rgba(136,118,86,.26)'); a.addColorStop(1, 'rgba(136,118,86,0)'); g.fillStyle = a; g.fillRect(sx * u, 134 * u, (1 + r() * 2) * u, len * u); } yield;
  }
  arch(98, 146, 60, 110, '#dccfb4'); arch(102, 150, 52, 106, '#2456a6'); arch(110, 158, 36, 98, '#163a6e'); line('#0c2449', 1.4, [128, 160], [128, 256]);
  for (const x of [112, 130]) for (const y of [186, 220]) { g.strokeStyle = 'rgba(128,174,226,.5)'; g.lineWidth = u; g.strokeRect(x * u, y * u, 14 * u, 26 * u); }
  for (let y = 180; y < 250; y += 12) for (const x of [106, 150]) { g.fillStyle = '#c9a24c'; g.beginPath(); g.arc(x * u, y * u, 1.1 * u, 0, 7); g.fill(); }
  g.fillStyle = '#ffd166'; g.beginPath(); g.arc(140 * u, 208 * u, 3.4 * u, 0, 7); g.fill();
  for (const x of [18, 178]) { g.fillStyle = 'rgba(183,93,67,.88)'; g.fillRect(x * u, 140 * u, 60 * u, 8 * u); for (let k = 0; k < 10; k++) { g.fillStyle = 'rgba(94,38,24,.35)'; g.fillRect((x + k * 6) * u, 140 * u, .8 * u, 8 * u); g.fillStyle = ['#6f8a52', '#87a064', '#c45a6c'][k % 3]; g.beginPath(); g.arc((x + 3 + k * 6) * u, (138 - r() * 3) * u, (2.4 + r() * 2) * u, 0, 7); g.fill(); } }
}

/** 逐步重畫並換上；每步讓出主執行緒。 */
export function upgradePaint(tex, size, onSwap = () => {}, ready = () => true) {
  const jobs = [[tex.stone, paintStone], [tex.facade, paintFacade]].map(([t, draw]) => { const c = document.createElement('canvas'); c.width = c.height = size; return { t, c, it: draw(c.getContext('2d'), size) }; });
  const step = () => { const j = jobs[0]; if (!j) return; if (!ready()) return setTimeout(step, 250);
    if (j.it.next().done) { j.t.dispose(); j.t.image = j.c; j.t.needsUpdate = true; jobs.shift(); onSwap(jobs.length); }
    setTimeout(step, 40); };
  setTimeout(step, 0);
}
