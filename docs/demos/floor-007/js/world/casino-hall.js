// casino-hall.js — 3D 賭場大廳室內（Tier2 增量；只呼叫 casino.js API，不改數值）
// 美術：程序化 Canvas 紋理（大理石棋盤/木紋/紅毯/菱格壁紙/絨布桌布/輪盤數字格/公告板/招牌）、
// 雙層水晶吊燈（instanced 垂墜）、拱窗+窗簾、凹槽列柱、前景拱門框景+金字招牌、精細籌碼/牌/骰子。
// 依賴：THREE 注入、config、characters/casino-npcs。匯出：createCasinoHall(THREE, opts)
// opts: { casino:{openPanel,buyTellHint}, onStatus(msg), RoundedBoxGeometry?, eco? }
// eco 降級：關閉大廳 castShadow、3 盞吊燈點光源只留 1 盞、隱藏火焰/燭杯/蠟燭/水晶 instanced 裝飾；互動/NPC/碰撞不變。
// 回傳 { group, colliders:[{min,max}], interactables:[{id,label,pos,action}], update(t), nearestInteract(pos) }
// 注意：Lathe/Tube/Instanced/Sprite 等幾何做 feature-detect，精簡 mock THREE 下自動退化為基本幾何。
import { HALL_CONFIG } from '../config.js';
import { createCasinoNpcs } from '../characters/casino-npcs.js';
import { DETERMINISTIC } from '../../casino.js'; // 公告板收入單一來源：以 casino.js 為準，不另抄數字

const SERIF = 'Georgia,"Noto Serif TC","Songti TC","PMingLiU",serif';
function mulberry32(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rnd = mulberry32(20261216);
const rr = (a, b) => a + rnd() * (b - a);

function canvasTex(THREE, draw, w = 512, h = 512, opts = {}) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
  if (opts.clamp) { if (THREE.ClampToEdgeWrapping) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; }
  else t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (opts.repeat) t.repeat.set(opts.repeat[0], opts.repeat[1]);
  return t;
}
function speckle(x, w, h, n, alpha) {
  for (let i = 0; i < n; i++) { x.fillStyle = rnd() < .5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`; x.fillRect(rnd() * w, rnd() * h, 1.6, 1.6); }
}
function goldText(x, text, cx, cy, font, align = 'center') {
  x.font = font; x.textAlign = align; x.textBaseline = 'middle';
  const g = x.createLinearGradient(0, cy - 40, 0, cy + 40);
  g.addColorStop(0, '#fff3c4'); g.addColorStop(.45, '#f0c75e'); g.addColorStop(.55, '#b8860b'); g.addColorStop(1, '#ffe9a8');
  x.shadowColor = 'rgba(0,0,0,.65)'; x.shadowBlur = 6; x.shadowOffsetY = 3;
  x.fillStyle = g; x.fillText(text, cx, cy);
  x.shadowBlur = 0; x.shadowOffsetY = 0;
  x.strokeStyle = 'rgba(90,60,0,.55)'; x.lineWidth = 1; x.strokeText(text, cx, cy);
}
function doubleFrame(x, w, h, inset, color = '#c9a227') {
  x.strokeStyle = color; x.lineWidth = 5; x.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
  x.lineWidth = 1.6; x.strokeRect(inset + 11, inset + 11, w - (inset + 11) * 2, h - (inset + 11) * 2);
  x.fillStyle = color;
  for (const [cx, cy] of [[inset, inset], [w - inset, inset], [inset, h - inset], [w - inset, h - inset]]) {
    x.save(); x.translate(cx, cy); x.rotate(Math.PI / 4); x.fillRect(-7, -7, 14, 14); x.restore();
  }
}

// ---------- 程序化紋理繪製 ----------
function drawMarble(x, w, h) { // 4x4 大理石棋盤＋金邊＋石紋
  const T = w / 4;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const dark = (i + j) % 2, px = i * T, py = j * T;
    const g = x.createLinearGradient(px, py, px + T, py + T);
    if (dark) { g.addColorStop(0, '#4a1a26'); g.addColorStop(.5, '#33101b'); g.addColorStop(1, '#451824'); }
    else { g.addColorStop(0, '#f4ecd8'); g.addColorStop(.5, '#e7dbc0'); g.addColorStop(1, '#efe4cb'); }
    x.fillStyle = g; x.fillRect(px, py, T, T);
    for (let v = 0; v < 6; v++) { // 石紋隨機漫步
      let vx = px + rnd() * T, vy = py; x.beginPath(); x.moveTo(vx, vy);
      while (vy < py + T) { vy += rr(14, 34); vx += rr(-26, 26); x.lineTo(vx, vy); }
      x.strokeStyle = dark ? `rgba(212,175,55,${rr(.1, .3)})` : `rgba(130,110,80,${rr(.15, .4)})`;
      x.lineWidth = rr(.7, 2.2); x.stroke();
    }
    x.strokeStyle = dark ? 'rgba(212,175,55,.5)' : 'rgba(160,125,60,.55)'; x.lineWidth = 2;
    x.strokeRect(px + 9, py + 9, T - 18, T - 18); // 金邊細框
    x.fillStyle = dark ? 'rgba(212,175,55,.8)' : 'rgba(160,125,60,.8)';
    x.save(); x.translate(px + T / 2, py + T / 2); x.rotate(Math.PI / 4); x.fillRect(-5, -5, 10, 10); x.restore();
  }
  x.strokeStyle = '#8a6d3b'; x.lineWidth = 4;
  for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * T, 0); x.lineTo(i * T, h); x.stroke(); x.beginPath(); x.moveTo(0, i * T); x.lineTo(w, i * T); x.stroke(); }
  const sheen = x.createLinearGradient(0, 0, w, h);
  sheen.addColorStop(0, 'rgba(255,255,255,.10)'); sheen.addColorStop(.5, 'rgba(255,255,255,0)'); sheen.addColorStop(1, 'rgba(255,255,255,.07)');
  x.fillStyle = sheen; x.fillRect(0, 0, w, h); speckle(x, w, h, 1400, .05);
}
function drawWood(x, w, h) { // 木紋＋木板縫＋節疤
  const g = x.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, '#6f4726'); g.addColorStop(.5, '#5b3a1e'); g.addColorStop(1, '#66401f');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 130; i++) {
    const gx = rnd() * w; x.beginPath(); x.moveTo(gx, 0);
    for (let y = 0; y <= h; y += 32) x.lineTo(gx + Math.sin(y * .02 + i) * 5 + rr(-2, 2), y);
    x.strokeStyle = rnd() < .6 ? `rgba(40,22,8,${rr(.12, .35)})` : `rgba(214,164,96,${rr(.08, .22)})`;
    x.lineWidth = rr(.8, 2.6); x.stroke();
  }
  for (let k = 0; k < 5; k++) {
    const kx = rnd() * w, ky = rnd() * h;
    for (let r = 12; r > 2; r -= 3) { x.beginPath(); x.ellipse(kx, ky, r, r * 1.7, 0, 0, 7); x.strokeStyle = 'rgba(35,18,6,.5)'; x.lineWidth = 1.6; x.stroke(); }
  }
  x.fillStyle = 'rgba(25,12,4,.85)';
  for (let i = 0; i <= 4; i++) x.fillRect(i * w / 4 - 1.5, 0, 3, h);
  speckle(x, w, h, 700, .04);
}
function drawWallpaper(x, w, h) { // 翡翠綠菱格壁紙＋金紋花
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#12573a'); g.addColorStop(1, '#0a3a27');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.05)'; x.fillRect(i * w / 8, 0, w / 8, h); }
  x.strokeStyle = 'rgba(212,175,55,.5)'; x.lineWidth = 2;
  const S = 128;
  for (let d = -h; d < w + h; d += S) {
    x.beginPath(); x.moveTo(d, 0); x.lineTo(d + h, h); x.stroke();
    x.beginPath(); x.moveTo(d + h, 0); x.lineTo(d, h); x.stroke();
  }
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { // 交點四瓣金花
    const cx = i * S, cy = j * S; x.fillStyle = 'rgba(240,199,94,.85)';
    for (let p = 0; p < 4; p++) { const a = p * Math.PI / 2; x.beginPath(); x.ellipse(cx + Math.cos(a) * 8, cy + Math.sin(a) * 8, 7, 4, a, 0, 7); x.fill(); }
    x.beginPath(); x.arc(cx, cy, 3.4, 0, 7); x.fillStyle = '#fff3c4'; x.fill();
  }
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    x.save(); x.translate(i * S + S / 2, j * S + S / 2); x.rotate(Math.PI / 4);
    x.strokeStyle = 'rgba(212,175,55,.4)'; x.lineWidth = 1.6; x.strokeRect(-11, -11, 22, 22); x.restore();
  }
  speckle(x, w, h, 600, .03);
}
function drawWainscot(x, w, h) { // 木質護牆板（單格重複）
  drawWood(x, w, h);
  x.strokeStyle = 'rgba(20,10,3,.9)'; x.lineWidth = 10; x.strokeRect(26, 26, w - 52, h - 52);
  x.strokeStyle = 'rgba(230,190,110,.75)'; x.lineWidth = 3; x.strokeRect(40, 40, w - 80, h - 80);
  x.strokeStyle = 'rgba(20,10,3,.7)'; x.lineWidth = 4; x.strokeRect(54, 54, w - 108, h - 108);
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(255,230,180,.14)'); g.addColorStop(1, 'rgba(0,0,0,.22)');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
}
function drawCeiling(x, w, h) { // 藻井天花
  x.fillStyle = '#f1e5c9'; x.fillRect(0, 0, w, h);
  for (const [inset, col, lw] of [[14, '#c9a227', 6], [44, '#a98a4a', 3], [78, '#c9a227', 4], [104, '#8a6d3b', 2]]) {
    x.strokeStyle = col; x.lineWidth = lw; x.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
  }
  x.fillStyle = 'rgba(160,125,60,.16)'; x.fillRect(104, 104, w - 208, h - 208);
  const cx = w / 2, cy = h / 2;
  for (let p = 0; p < 12; p++) { const a = p / 12 * Math.PI * 2; x.beginPath(); x.ellipse(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52, 30, 13, a, 0, 7); x.fillStyle = 'rgba(201,162,39,.5)'; x.fill(); }
  x.beginPath(); x.arc(cx, cy, 30, 0, 7); x.fillStyle = '#e8d9ae'; x.fill(); x.strokeStyle = '#c9a227'; x.lineWidth = 4; x.stroke();
  speckle(x, w, h, 500, .03);
}
function drawCarpet(x, w, h) { // 紅毯＋金花邊框＋中央紋章
  const g = x.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, h * .62);
  g.addColorStop(0, '#96222f'); g.addColorStop(.7, '#7f1d2d'); g.addColorStop(1, '#5f1220');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.strokeStyle = 'rgba(240,199,94,.14)'; x.lineWidth = 1.6;
  for (let i = -8; i < 16; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64 + h / 2, h); x.stroke(); x.beginPath(); x.moveTo(i * 64 + h / 2, 0); x.lineTo(i * 64, h); x.stroke(); }
  x.fillStyle = '#c9a227'; x.fillRect(0, 0, w, 16); x.fillRect(0, h - 16, w, 16); x.fillRect(0, 0, 16, h); x.fillRect(w - 16, 0, 16, h);
  x.fillStyle = '#4d0a14'; x.fillRect(24, 24, w - 48, 44); x.fillRect(24, h - 68, w - 48, 44); x.fillRect(24, 24, 44, h - 48); x.fillRect(w - 68, 24, 44, h - 48);
  const diamond = (cx, cy, s, col) => { x.save(); x.translate(cx, cy); x.rotate(Math.PI / 4); x.fillStyle = col; x.fillRect(-s / 2, -s / 2, s, s); x.restore(); };
  for (let px = 46; px < w; px += 46) { diamond(px, 46, 17, '#f0c75e'); diamond(px, h - 46, 17, '#f0c75e'); diamond(px, 46, 8, '#96222f'); diamond(px, h - 46, 8, '#96222f'); }
  for (let py = 92; py < h - 60; py += 46) { diamond(46, py, 17, '#f0c75e'); diamond(w - 46, py, 17, '#f0c75e'); diamond(46, py, 8, '#96222f'); diamond(w - 46, py, 8, '#96222f'); }
  x.strokeStyle = '#f0c75e'; x.lineWidth = 3; x.strokeRect(80, 80, w - 160, h - 160);
  x.lineWidth = 1.4; x.strokeRect(92, 92, w - 184, h - 184);
  for (const my of [h * .22, h * .5, h * .78]) { // 中央紋章
    x.beginPath(); x.ellipse(w / 2, my, 86, 118, 0, 0, 7); x.strokeStyle = 'rgba(240,199,94,.85)'; x.lineWidth = 4; x.stroke();
    x.beginPath(); x.ellipse(w / 2, my, 66, 96, 0, 0, 7); x.lineWidth = 1.6; x.stroke();
    diamond(w / 2, my, 52, 'rgba(240,199,94,.9)'); diamond(w / 2, my, 30, '#7f1d2d'); diamond(w / 2, my, 15, '#f0c75e');
  }
  speckle(x, w, h, 2600, .05);
}
function drawCurtain(x, w, h) { // 絨布窗簾摺紋＋金流蘇
  for (let px = 0; px < w; px++) {
    const s = .5 + .5 * Math.sin(px / w * Math.PI * 10);
    x.fillStyle = `rgb(${86 + s * 86 | 0},${14 + s * 26 | 0},${24 + s * 30 | 0})`; x.fillRect(px, 0, 1, h);
  }
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(0,0,0,.35)'); g.addColorStop(.25, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.3)');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.fillStyle = '#c9a227'; x.fillRect(0, h - 34, w, 7);
  for (let px = 6; px < w; px += 14) { x.fillStyle = '#e8c766'; x.fillRect(px, h - 27, 4, 24); x.beginPath(); x.arc(px + 2, h - 2, 3.4, 0, 7); x.fill(); }
  speckle(x, w, h, 500, .04);
}
function drawWindow(x, w, h) { // 拱窗：夕陽玻璃＋窗櫺（透明底）
  x.clearRect(0, 0, w, h);
  const arch = () => { x.beginPath(); x.moveTo(10, h - 6); x.lineTo(10, w / 2); x.arc(w / 2, w / 2, w / 2 - 10, Math.PI, 0); x.lineTo(w - 10, h - 6); x.closePath(); };
  arch(); x.save(); x.clip();
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#fff6cf'); g.addColorStop(.45, '#ffd98a'); g.addColorStop(.8, '#ffab63'); g.addColorStop(1, '#e87f4e');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  const sun = x.createRadialGradient(w / 2, h * .38, 6, w / 2, h * .38, 120);
  sun.addColorStop(0, 'rgba(255,255,240,.95)'); sun.addColorStop(1, 'rgba(255,220,150,0)');
  x.fillStyle = sun; x.fillRect(0, 0, w, h);
  x.fillStyle = 'rgba(122,31,43,.55)'; // 遠景山巒/屋頂剪影
  x.beginPath(); x.moveTo(0, h * .86);
  for (let px = 0; px <= w; px += 32) x.lineTo(px, h * .86 - Math.abs(Math.sin(px * .05)) * 46 - rr(0, 14));
  x.lineTo(w, h); x.lineTo(0, h); x.fill();
  x.strokeStyle = 'rgba(74,48,20,.92)'; x.lineWidth = 9; // 窗櫺
  for (const fx of [1 / 3, 2 / 3]) { x.beginPath(); x.moveTo(w * fx, 30); x.lineTo(w * fx, h); x.stroke(); }
  for (const fy of [.34, .55, .76]) { x.beginPath(); x.moveTo(0, h * fy); x.lineTo(w, h * fy); x.stroke(); }
  for (let s = 0; s <= 4; s++) { const a = Math.PI + s / 4 * Math.PI; x.beginPath(); x.moveTo(w / 2, w / 2); x.lineTo(w / 2 + Math.cos(a) * w / 2, w / 2 + Math.sin(a) * w / 2); x.stroke(); }
  x.restore(); arch(); x.strokeStyle = '#8a6d1f'; x.lineWidth = 13; x.stroke();
  arch(); x.strokeStyle = 'rgba(255,240,190,.8)'; x.lineWidth = 3; x.stroke();
}
function drawCofferDark(x, w, h) { // 黑漆藻井：硃砂底格、描金框、中央八瓣花（鍍金版）
  x.fillStyle = '#12070b'; x.fillRect(0, 0, w, h);
  for (const [inset, col, lw] of [[10, '#c9a227', 9], [30, '#6e4a18', 3], [66, '#b88a44', 5]]) { x.strokeStyle = col; x.lineWidth = lw; x.strokeRect(inset, inset, w - inset * 2, h - inset * 2); }
  const g = x.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w * .4); g.addColorStop(0, '#8f1d18'); g.addColorStop(1, '#2e0710'); x.fillStyle = g; x.fillRect(80, 80, w - 160, h - 160);
  for (let p = 0; p < 16; p++) { const a = p / 16 * Math.PI * 2, L = p % 2 ? 74 : 104; x.save(); x.translate(w / 2, h / 2); x.rotate(a); x.beginPath(); x.moveTo(26, 0); x.quadraticCurveTo(L * .6, -20, L, 0); x.quadraticCurveTo(L * .6, 20, 26, 0); x.fillStyle = p % 2 ? '#8a6420' : '#d9ae4c'; x.fill(); x.restore(); }
  x.beginPath(); x.arc(w / 2, h / 2, 24, 0, 7); x.fillStyle = '#f0d79a'; x.fill();
  for (const [cx, cy] of [[48, 48], [w - 48, 48], [48, h - 48], [w - 48, h - 48]]) { x.beginPath(); x.arc(cx, cy, 11, 0, 7); x.fillStyle = '#d4af37'; x.fill(); }
}
function drawStained(x, w, h) { // 彩繪玻璃壁龕：大廳在地下，沒有夕陽；玻璃背後是燈室（鍍金版）
  x.clearRect(0, 0, w, h);
  const arch = () => { x.beginPath(); x.moveTo(10, h - 6); x.lineTo(10, w / 2); x.arc(w / 2, w / 2, w / 2 - 10, Math.PI, 0); x.lineTo(w - 10, h - 6); x.closePath(); };
  arch(); x.save(); x.clip(); x.fillStyle = '#2e0710'; x.fillRect(0, 0, w, h);
  const cols = ['#a3241c', '#7a1226', '#c98a2e', '#5a0f20', '#b8452a', '#1f4a42'], cx = w / 2, cy = h * .4;
  for (let r = 5; r > 0; r--) for (let p = 0; p < 12; p++) { const a = p / 12 * Math.PI * 2 + (r % 2) * .26, R = r * 62; x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, R, a, a + Math.PI / 6); x.closePath(); x.fillStyle = cols[(p * 5 + r * 3) % cols.length]; x.fill(); x.strokeStyle = '#120608'; x.lineWidth = 5; x.stroke(); }
  const g = x.createRadialGradient(cx, cy, 8, cx, cy, h * .55); g.addColorStop(0, 'rgba(255,226,160,.85)'); g.addColorStop(.35, 'rgba(255,170,80,.28)'); g.addColorStop(1, 'rgba(10,2,4,.62)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.beginPath(); x.arc(cx, cy, 30, 0, 7); x.fillStyle = '#ffe2a8'; x.fill(); x.lineWidth = 5; x.strokeStyle = '#120608'; x.stroke(); x.restore();
  arch(); x.strokeStyle = '#b88a44'; x.lineWidth = 13; x.stroke(); arch(); x.strokeStyle = 'rgba(255,226,160,.8)'; x.lineWidth = 3; x.stroke();
}
function drawFlute(x, w, h) { // 列柱凹槽陰影
  for (let px = 0; px < w; px++) {
    const s = .5 + .5 * Math.cos(px / w * Math.PI * 2);
    x.fillStyle = `rgb(${196 + s * 48 | 0},${182 + s * 42 | 0},${148 + s * 36 | 0})`; x.fillRect(px, 0, 1, h);
  }
  speckle(x, w, h, 350, .04);
}
function drawFelt(kind, base, light) {
  return (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 80, w / 2, h / 2, w * .62);
    g.addColorStop(0, light); g.addColorStop(1, base);
    x.fillStyle = g; x.fillRect(0, 0, w, h); speckle(x, w, h, 5200, .055);
    x.strokeStyle = '#e8c766'; x.lineWidth = 5; x.strokeRect(26, 26, w - 52, h - 52);
    x.lineWidth = 1.8; x.strokeRect(44, 44, w - 88, h - 88);
    x.fillStyle = 'rgba(240,199,94,.9)';
    for (const [cx, cy] of [[26, 26], [w - 26, 26], [26, h - 26], [w - 26, h - 26]]) { x.save(); x.translate(cx, cy); x.rotate(Math.PI / 4); x.fillRect(-8, -8, 16, 16); x.restore(); }
    const betCircle = (cx, cy, r, label) => {
      x.beginPath(); x.arc(cx, cy, r, 0, 7); x.strokeStyle = 'rgba(255,240,190,.92)'; x.lineWidth = 4; x.stroke();
      x.beginPath(); x.arc(cx, cy, r - 12, 0, 7); x.lineWidth = 1.6; x.stroke();
      goldText(x, label, cx, cy, `700 ${r * .52}px ${SERIF}`);
    };
    if (kind === 'prediction') {
      goldText(x, '預 測 三 籤', w / 2, 96, `700 62px ${SERIF}`);
      betCircle(w * .24, h * .58, 92, '平潮'); betCircle(w * .5, h * .58, 92, '漲潮'); betCircle(w * .76, h * .58, 92, '暗潮');
      goldText(x, '只登記判讀・不下注不派彩', w / 2, h - 78, `600 30px ${SERIF}`);
    } else if (kind === 'tell') {
      goldText(x, '前 搖 提 示', w / 2, 96, `700 62px ${SERIF}`);
      goldText(x, '觀察對手・不改勝率', w / 2, h * .5, `600 40px ${SERIF}`);
      goldText(x, '遊戲幣僅供遊戲內使用', w / 2, h - 78, `600 30px ${SERIF}`);
    } else {
      goldText(x, '委 託 領 取', w / 2, 96, `700 62px ${SERIF}`);
      goldText(x, '確定收入・完成委託後領取', w / 2, h * .5, `600 40px ${SERIF}`);
      goldText(x, '不可兌換現金或實體獎品', w / 2, h - 78, `600 30px ${SERIF}`);
    }
  };
}
function drawBoard(x, w, h) { // 確定收入公告板（項目/金額來自 casino.js DETERMINISTIC）
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#1d2a3a'); g.addColorStop(1, '#10161f');
  x.fillStyle = g; x.fillRect(0, 0, w, h); speckle(x, w, h, 900, .03);
  doubleFrame(x, w, h, 22);
  goldText(x, '確 定 收 入 公 告', w / 2, 70, `700 68px ${SERIF}`);
  x.fillStyle = '#e8d9ae'; x.font = `600 30px ${SERIF}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  const boardTotal = DETERMINISTIC.reduce((a, it) => a + it.amount, 0);
  x.fillText(`確定收入・七項共 ${boardTotal.toLocaleString('en-US')} VC，完成對應委託後解鎖（原創擴充）`, w / 2, 128);
  x.strokeStyle = 'rgba(201,162,39,.7)'; x.lineWidth = 2;
  x.beginPath(); x.moveTo(90, 162); x.lineTo(w - 90, 162); x.stroke();
  DETERMINISTIC.forEach(({ name, amount }, i) => { // 列 y 228/316/404，頁腳 468，互不重疊
    const col = i % 2, row = i / 2 | 0, bx = 110 + col * (w / 2 - 60), by = 228 + row * 88;
    x.beginPath(); x.arc(bx + 26, by, 25, 0, 7); x.fillStyle = '#7a1f2b'; x.fill();
    x.strokeStyle = '#e8c766'; x.lineWidth = 3; x.stroke();
    goldText(x, String(i + 1), bx + 26, by + 2, `700 32px ${SERIF}`);
    x.fillStyle = '#f3ead2'; x.font = `700 38px ${SERIF}`; x.textAlign = 'left'; x.fillText(name, bx + 74, by + 2);
    x.fillStyle = 'rgba(232,217,174,.55)'; x.font = `400 28px ${SERIF}`;
    x.fillText('·'.repeat(5), bx + 330, by + 4);
    goldText(x, `${amount} VC`, bx + 560, by + 2, `700 42px ${SERIF}`, 'right');
  });
  x.fillStyle = 'rgba(232,217,174,.85)'; x.font = `600 27px ${SERIF}`; x.textAlign = 'center';
  x.fillText('遊戲幣僅供遊戲內使用・完成對應委託後解鎖領取', w / 2, h - 44);
}
function drawSign(main, sub) {
  return (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#5f1220'); g.addColorStop(.5, '#7a1f2b'); g.addColorStop(1, '#4d0a14');
    x.fillStyle = g; x.fillRect(0, 0, w, h); speckle(x, w, h, 700, .04);
    doubleFrame(x, w, h, 16);
    x.fillStyle = 'rgba(240,199,94,.9)'; x.font = `700 ${h * .2}px ${SERIF}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('♠', 62, h / 2); x.fillText('♥', w - 62, h / 2);
    goldText(x, main, w / 2, sub ? h * .42 : h / 2, `700 ${h * (sub ? .44 : .52)}px ${SERIF}`);
    if (sub) { x.fillStyle = '#e8d9ae'; x.font = `600 ${h * .17}px ${SERIF}`; x.fillText(sub.split('').join(' '), w / 2, h * .76); }
  };
}
function drawCard(rank, suit, red) {
  return (x, w, h) => {
    x.fillStyle = '#fdfbf4'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#c9b98a'; x.lineWidth = 4; x.strokeRect(7, 7, w - 14, h - 14);
    x.fillStyle = red ? '#c0273a' : '#1c2430'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = `700 52px ${SERIF}`; x.fillText(rank, 42, 44); x.font = '44px serif'; x.fillText(suit, 42, 96);
    x.save(); x.translate(w - 42, h - 44); x.rotate(Math.PI); x.font = `700 52px ${SERIF}`; x.fillText(rank, 0, 0); x.restore();
    if ('KQJ'.includes(rank)) {
      x.strokeStyle = '#c9a227'; x.lineWidth = 4; x.strokeRect(58, 78, w - 116, h - 156);
      x.fillStyle = red ? '#c0273a' : '#1c2430'; x.font = '110px serif'; x.fillText(suit, w / 2, h / 2 - 18);
      goldText(x, rank === 'K' ? '♛' : rank === 'Q' ? '♕' : '♞', w / 2, h / 2 + 78, '64px serif');
    } else { x.font = '150px serif'; x.fillText(suit, w / 2, h / 2); }
  };
}
function drawCardBack(x, w, h) {
  x.fillStyle = '#7a1f2b'; x.fillRect(0, 0, w, h);
  x.strokeStyle = 'rgba(240,199,94,.75)'; x.lineWidth = 2;
  for (let d = -h; d < w + h; d += 34) { x.beginPath(); x.moveTo(d, 0); x.lineTo(d + h, h); x.stroke(); x.beginPath(); x.moveTo(d + h, 0); x.lineTo(d, h); x.stroke(); }
  x.strokeStyle = '#f0c75e'; x.lineWidth = 6; x.strokeRect(12, 12, w - 24, h - 24);
  x.fillStyle = '#f0c75e'; x.font = '84px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('♠', w / 2, h / 2);
}
function drawDiceFace(n) {
  return (x, w, h) => {
    x.fillStyle = '#fdf6e3'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#c9b98a'; x.lineWidth = 5; x.strokeRect(6, 6, w - 12, h - 12);
    const P = { 1: [[.5, .5]], 2: [[.28, .28], [.72, .72]], 3: [[.25, .25], [.5, .5], [.75, .75]], 4: [[.28, .28], [.72, .28], [.28, .72], [.72, .72]], 5: [[.25, .25], [.75, .25], [.5, .5], [.25, .75], [.75, .75]], 6: [[.28, .22], [.72, .22], [.28, .5], [.72, .5], [.28, .78], [.72, .78]] }[n];
    for (const [fx, fy] of P) {
      x.beginPath(); x.arc(fx * w, fy * h, n === 1 ? 30 : 17, 0, 7);
      x.fillStyle = n === 1 ? '#c0273a' : '#1c2430'; x.fill();
      x.beginPath(); x.arc(fx * w - 5, fy * h - 5, 5, 0, 7); x.fillStyle = 'rgba(255,255,255,.5)'; x.fill();
    }
  };
}
const CHIP_DEFS = [
  { color: '#c0273a', hex: 0xc0273a, denom: '5' }, { color: '#2456a6', hex: 0x2456a6, denom: '25' },
  { color: '#1e7a46', hex: 0x1e7a46, denom: '100' }, { color: '#23262e', hex: 0x23262e, denom: '500' },
  { color: '#7b3fa0', hex: 0x7b3fa0, denom: '1000' },
];
function drawChipSide(def) {
  return (x, w, h) => {
    x.fillStyle = def.color; x.fillRect(0, 0, w, h);
    x.fillStyle = '#fdfbf4';
    for (let i = 0; i < 8; i++) x.fillRect(i * w / 8 + 5, 0, w / 16, h);
    x.fillStyle = 'rgba(0,0,0,.22)'; x.fillRect(0, 0, w, 5); x.fillRect(0, h - 5, w, 5);
  };
}
function drawChipTop(def) {
  return (x, w, h) => {
    x.fillStyle = def.color; x.fillRect(0, 0, w, h);
    x.fillStyle = '#fdfbf4';
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; x.save(); x.translate(w / 2 + Math.cos(a) * w * .42, h / 2 + Math.sin(a) * h * .42); x.rotate(a); x.fillRect(-13, -17, 26, 34); x.restore(); }
    x.beginPath(); x.arc(w / 2, h / 2, w * .31, 0, 7); x.fillStyle = '#fdf6e3'; x.fill();
    x.strokeStyle = '#c9a227'; x.lineWidth = 4; x.stroke();
    x.fillStyle = def.color; x.font = `700 ${def.denom.length > 3 ? 52 : 66}px ${SERIF}`;
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(def.denom, w / 2, h / 2 + 2);
  };
}
function drawRouletteDisc(x, w, h) { // 18 格數字輪盤面
  const cx = w / 2, cy = h / 2, R = w / 2;
  x.fillStyle = '#3a2410'; x.fillRect(0, 0, w, h);
  x.beginPath(); x.arc(cx, cy, R - 4, 0, 7); x.fillStyle = '#5b3a1e'; x.fill();
  const nums = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23];
  const reds = new Set([32, 19, 21, 25, 34, 27, 36, 30, 23]);
  const N = nums.length;
  for (let i = 0; i < N; i++) {
    const a0 = i / N * Math.PI * 2, a1 = (i + 1) / N * Math.PI * 2, n = nums[i];
    x.beginPath(); x.arc(cx, cy, R * .97, a0, a1); x.arc(cx, cy, R * .6, a1, a0, true); x.closePath();
    x.fillStyle = n === 0 ? '#0e7a3d' : reds.has(n) ? '#b01e2e' : '#16181f'; x.fill();
    x.strokeStyle = '#e8c766'; x.lineWidth = 3; x.stroke();
    const am = (a0 + a1) / 2;
    x.save(); x.translate(cx + Math.cos(am) * R * .79, cy + Math.sin(am) * R * .79); x.rotate(am + Math.PI / 2);
    x.fillStyle = '#fff8e6'; x.font = `700 52px ${SERIF}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(String(n), 0, 0); x.restore();
    x.beginPath(); x.arc(cx + Math.cos(a0) * R * .6, cy + Math.sin(a0) * R * .6, 7, 0, 7); x.fillStyle = '#e8c766'; x.fill();
  }
  x.beginPath(); x.arc(cx, cy, R * .585, 0, 7); x.fillStyle = '#0f5132'; x.fill();
  x.strokeStyle = '#e8c766'; x.lineWidth = 5; x.stroke();
  x.beginPath(); x.arc(cx, cy, R * .46, 0, 7); x.lineWidth = 2; x.stroke();
  speckle(x, w, h, 1600, .04);
  x.beginPath(); x.arc(cx, cy, R * .3, 0, 7);
  const g = x.createRadialGradient(cx - 40, cy - 40, 10, cx, cy, R * .3);
  g.addColorStop(0, '#ffe9a8'); g.addColorStop(1, '#a87c1e'); x.fillStyle = g; x.fill();
}
function drawSlotScreen(x, w, h) {
  x.fillStyle = '#141a26'; x.fillRect(0, 0, w, h);
  doubleFrame(x, w, h, 12);
  goldText(x, 'JACKPOT', w / 2, 44, `700 40px ${SERIF}`);
  const syms = ['7', '♠', '♥'];
  syms.forEach((s, i) => {
    const bx = 36 + i * ((w - 72) / 3);
    x.fillStyle = '#fdf6e3'; x.fillRect(bx + 6, 84, (w - 72) / 3 - 12, 150);
    x.strokeStyle = '#c9a227'; x.lineWidth = 4; x.strokeRect(bx + 6, 84, (w - 72) / 3 - 12, 150);
    x.fillStyle = i === 0 ? '#c0273a' : '#1c2430'; x.font = `700 104px ${SERIF}`;
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, bx + (w - 72) / 6, 162);
  });
  goldText(x, '黃 金 老 虎 機', w / 2, h - 42, `700 38px ${SERIF}`);
}
function drawPainting(variant) {
  return (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h);
    if (variant) { g.addColorStop(0, '#2b3a67'); g.addColorStop(.6, '#c96f4a'); g.addColorStop(1, '#f2b880'); }
    else { g.addColorStop(0, '#8fd0f2'); g.addColorStop(.6, '#ffe9b0'); g.addColorStop(1, '#ffb37a'); }
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.beginPath(); x.arc(w * .72, h * .34, 40, 0, 7); x.fillStyle = 'rgba(255,246,200,.95)'; x.fill();
    x.fillStyle = variant ? 'rgba(30,32,58,.9)' : 'rgba(90,70,110,.75)';
    x.beginPath(); x.moveTo(0, h * .78);
    for (let px = 0; px <= w; px += 42) x.lineTo(px, h * .78 - Math.abs(Math.sin(px * .016 + variant * 2)) * h * .34);
    x.lineTo(w, h); x.lineTo(0, h); x.fill();
    if (variant) { // 城堡剪影
      x.fillStyle = '#191c33'; x.fillRect(w * .16, h * .34, 26, h * .44); x.fillRect(w * .3, h * .26, 32, h * .52); x.fillRect(w * .16, h * .52, w * .2, h * .26);
      x.beginPath(); x.moveTo(w * .14, h * .34); x.lineTo(w * .185, h * .2); x.lineTo(w * .23, h * .34); x.fill();
      x.beginPath(); x.moveTo(w * .28, h * .26); x.lineTo(w * .36, h * .1); x.lineTo(w * .44, h * .26); x.fill();
      x.fillStyle = '#ffd98a'; for (let i = 0; i < 7; i++) x.fillRect(w * rr(.18, .4), h * rr(.4, .7), 6, 9);
    }
    x.fillStyle = variant ? 'rgba(20,24,48,.85)' : 'rgba(46,110,150,.8)'; x.fillRect(0, h * .82, w, h * .18);
    x.strokeStyle = 'rgba(255,240,190,.65)'; x.lineWidth = 3;
    for (let i = 0; i < 12; i++) { const y = h * rr(.85, .97); x.beginPath(); x.moveTo(w * rr(.55, .7), y); x.lineTo(w * rr(.76, .92), y); x.stroke(); }
  };
}
function drawGlow(x, w, h) {
  const g = x.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
  g.addColorStop(0, 'rgba(255,240,200,1)'); g.addColorStop(.35, 'rgba(255,205,120,.45)'); g.addColorStop(1, 'rgba(255,190,90,0)');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
}

/** 大廳西牆的鬥技場樓梯口：本地 z，與回來時的落腳點。 */
export const ARENA_STAIR = { z: -2.6, landing: [-10.7, -2.6] };
export function createCasinoHall(THREE, opts = {}) {
  const { casino, onStatus = () => {} } = opts;
  const RB = opts.RoundedBoxGeometry;
  const box = (w, h, d) => RB ? new RB(w, h, d, 3, Math.min(.06, h / 4)) : new THREE.BoxGeometry(w, h, d);
  const cyl = (rt, rb, h, seg = 20) => new THREE.CylinderGeometry(rt, rb, h, seg);
  const sph = (r, seg = 18) => new THREE.SphereGeometry(r, seg, Math.max(8, seg * 3 / 4 | 0));
  const tor = (r, t, arc) => new THREE.TorusGeometry(r, t, 10, 40, arc);
  const group = new THREE.Group(); group.name = 'casino-hall';
  group.position.set(...HALL_CONFIG.center);
  const colliders = [], interactables = [], spinners = [], flickers = []; let lastT = 0, rouletteBall = null;
  const { w: W, d: D, h: H } = HALL_CONFIG.size;
  // 材質快取：同 color/roughness/metalness/extra（含 map 身分）共用一份，
  // 減少 program 變體與狀態切換；本檔不就地改材質屬性，共用安全。
  const matCacheOn = opts.matCache ?? !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('matcache') === '0');
  const matCache = new Map(); const texIds = new WeakMap(); let texSeq = 0;
  const M = (color, roughness = .6, metalness = 0, extra = {}) => {
    // 快取鍵含全部貼圖身分（map/emissiveMap/bumpMap/alphaMap…）：只含 map 會讓
    // 同色不同 emissiveMap 的材質共用錯貼圖；貼圖物件本身不進 JSON。
    const texKey = []; const restKey = [];
    for (const [k, v] of Object.entries(extra).sort(([a], [b]) => a < b ? -1 : 1)) {
      if (v && typeof v === 'object' && v.isTexture) {
        let id = texIds.get(v); if (!id) { id = ++texSeq; texIds.set(v, id); }
        texKey.push(k + '#' + id);
      } else if (v && typeof v === 'object' && v.isColor) restKey.push(k + '=#' + v.getHexString());
      else if (typeof v === 'function') restKey.push(k + '=fn:' + (v.name || 'anon')); // JSON 會丟棄函式造成鍵碰撞
      else restKey.push(k + '=' + JSON.stringify(v));
    }
    const key = [color?.isColor ? color.getHex() : color, roughness, metalness, texKey.sort().join(','), restKey.join(',')].join('|');
    let m = matCacheOn ? matCache.get(key) : null;
    if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra }); matCache.set(key, m); }
    return m;
  };
  const MT = (tex, fallback, roughness = .6, metalness = 0, extra = {}) =>
    M(tex ? 0xffffff : fallback, roughness, metalness, tex ? { map: tex, ...extra } : extra);
  // shadow caster 只留大件（柱/桌/櫃/牆體量級）：小裝飾/籌碼/牌/薄片投不出
  // 可辨陰影，卻每幀進 shadow map。判準：非平面幾何、最大邊 >=0.4m 且
  // 次大邊 >=0.12m（桌板/柱身過、桌腳/細桿/小件不過）。呼叫端仍可覆寫。
  const shadowGateOn = opts.shadowGate ?? !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('shadowgate') === '0');
  const shadowWorthy = (geo) => {
    if (!geo || geo.type === 'PlaneGeometry' || geo.type === 'CircleGeometry') return false;
    if (!geo.boundingBox) geo.computeBoundingBox?.();
    const b = geo.boundingBox; if (!b) return true;
    const dims = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z].sort((a, c) => c - a);
    return dims[0] >= .4 && dims[1] >= .12;
  };
  const add = (geo, material, x, y, z, parent = group) => {
    const m = new THREE.Mesh(geo, material); m.position.set(x, y, z);
    m.castShadow = shadowGateOn ? shadowWorthy(geo) : true; m.receiveShadow = true; parent.add(m); return m; // ?shadowgate=0 rollback 全投射
  };
  // Lathe 旋轉體（mock 退化為圓台）
  const latheAdd = (points, material, x, y, z, parent = group, seg = 28) => {
    if (THREE.LatheGeometry && THREE.Vector2)
      return add(new THREE.LatheGeometry(points.map(p => new THREE.Vector2(Math.max(p[0], .001), p[1])), seg), material, x, y, z, parent);
    const y0 = points[0][1], y1 = points[points.length - 1][1];
    return add(cyl(points[points.length - 1][0], points[0][0], Math.max(y1 - y0, .01), seg), material, x, y + (y0 + y1) / 2, z, parent);
  };
  const coneAdd = (r, h, material, x, y, z, parent = group, seg = 14) =>
    add(THREE.ConeGeometry ? new THREE.ConeGeometry(r, h, seg) : cyl(.001, r, h, seg), material, x, y, z, parent);
  const discAdd = (r, material, x, y, z, parent = group) =>
    add(THREE.CircleGeometry ? new THREE.CircleGeometry(r, 36) : new THREE.PlaneGeometry(r * 2, r * 2), material, x, y, z, parent);
  const tubeBetween = (p1, p2, r, material, parent = group) => {
    const dx = p2[0] - p1[0], dy = p2[1] - p1[1], dz = p2[2] - p1[2];
    const len = Math.hypot(dx, dy, dz);
    const m = add(cyl(r, r, len, 8), material, (p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, (p1[2] + p2[2]) / 2, parent);
    if (THREE.Vector3 && THREE.Quaternion)
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dy / len, dz / len));
    return m;
  };
  const collide = (x, z, hw, hd, y0 = 0, y1 = 3) =>
    colliders.push({ min: [x - hw, y0, z - hd], max: [x + hw, y1, z + hd] });

  // ---------- 紋理與材質 ----------
  const G0 = Boolean(opts.gilded);
  const marbleTex = canvasTex(THREE, drawMarble, 1024, 1024, { repeat: [W / 8, D / 8] });
  const woodTex = canvasTex(THREE, drawWood, 512, 512);
  const wallTex = canvasTex(THREE, drawWallpaper, 512, 512);
  const wainscotTex = canvasTex(THREE, drawWainscot, 512, 256);
  const ceilTex = canvasTex(THREE, G0 ? drawCofferDark : drawCeiling, 512, 512, { repeat: [6.5, 5] });
  const carpetTex = canvasTex(THREE, drawCarpet, 512, 1024, { clamp: true });
  const curtainTex = canvasTex(THREE, drawCurtain, 256, 512, { repeat: [2, 1] });
  const windowTex = canvasTex(THREE, G0 ? drawStained : drawWindow, 256, 512, { clamp: true });
  const fluteTex = canvasTex(THREE, drawFlute, 256, 256, { repeat: [10, 1] });
  const glowTex = canvasTex(THREE, drawGlow, 128, 128, { clamp: true });
  // opts.gilded：與地下鬥技場共用的黑漆描金材質組（gilded-materials.js）；沒給就用本檔原本的配色（測試與獨立預覽）
  const G = opts.gilded ?? null, tiled = (geo, u, v) => { const a = geo.attributes?.uv; if (G && a) for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * u, a.getY(i) * v); return geo; };
  const gold = G?.gold ?? M(0xd4af37, .27, .95), goldBright = G?.gold ?? M(0xf0c75e, .2, 1, { emissive: 0x664d00, emissiveIntensity: .3 });
  const brass = G?.goldSoft ?? M(0xb08d3e, .36, .9), bronze = G?.goldSoft ?? M(0x6e5426, .45, .85);
  const cream = G?.goldSoft ?? M(0xf1e6c8, .58), ivory = M(0xfdf6e3, .35), marbleDark = G?.ink ?? M(0x2a1c20, .28, .12);
  const woodDark = G?.lacquer ?? MT(woodTex, 0x5b3a1e, .48), woodMid = G?.cinnabar ?? MT(woodTex, 0x7a5230, .52, 0, { color: woodTex ? 0xd8b490 : 0x7a5230 });
  const leather = G?.wine ?? M(0x6e1423, .5), velvet = G?.wine ?? M(0x7a1220, .92);
  const curtainMat = G?.velvet ?? MT(curtainTex, 0x7a1220, .92, 0, { side: THREE.DoubleSide ?? 2 });
  const fluteMat = G?.lacquer ?? MT(fluteTex, 0xe8ddc2, .5, 0, fluteTex ? { bumpMap: fluteTex, bumpScale: .6 } : {});
  const glassMat = M(0xcfe8ff, .06, .1, { transparent: true, opacity: .18, depthWrite: false });
  const flameMat = M(0xffd98a, .3, 0, { emissive: 0xffa63d, emissiveIntensity: 2.6, transparent: true, opacity: .96 });
  const crystalMat = M(0xfff2d8, .08, .15, { emissive: 0xffdf9e, emissiveIntensity: .45, transparent: true, opacity: .82 });
  const glowSprite = (x, y, z, scale, opacity = .32) => {
    if (!THREE.Sprite || !THREE.SpriteMaterial || !glowTex) return null;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending ?? 2 }));
    s.position.set(x, y, z); s.scale.set(scale, scale, 1); group.add(s); return s;
  };
  // instanced 收集器（籌碼/火焰/燭杯/蠟燭/水晶）
  const chipXforms = CHIP_DEFS.map(() => []), flameXforms = [], cupXforms = [], candleXforms = [], crystalXforms = [];
  const chipStack = (x, y, z, ci, n) => {
    for (let i = 0; i < n; i++) chipXforms[ci].push({ p: [x + rr(-.008, .008), y + .018 + i * .036, z + rr(-.008, .008)], r: [0, rnd() * 3, 0] });
  };
  const chipSideMats = CHIP_DEFS.map(d => MT(canvasTex(THREE, drawChipSide(d), 256, 64), d.hex, .42));
  const chipTopMats = CHIP_DEFS.map(d => MT(canvasTex(THREE, drawChipTop(d), 256, 256, { clamp: true }), d.hex, .42));
  const chipAnchors = [];
  const chipMesh = (x, y, z, ci, parent) => { // 單顆籌碼（櫃台/老虎機用，局部座標）
    if (THREE.InstancedMesh && THREE.Matrix4 && THREE.Object3D) { // anchor only; drawn by the shared chip InstancedMesh
      const a = new THREE.Object3D(); a.position.set(x, y, z); a.rotation.y = rnd() * 3; parent.add(a);
      chipAnchors.push({ a, ci }); return a;
    }
    const m = add(cyl(.11, .11, .035, 20), [chipSideMats[ci], chipTopMats[ci], chipTopMats[ci]], x, y, z, parent);
    m.rotation.y = rnd() * 3; m.castShadow = false; return m;
  };

  // ---------- 地面：大理石棋盤＋紅毯＋光池 ----------
  const floor = add(tiled(new THREE.PlaneGeometry(W, D), W / 9, D / 9), G?.obsidian ?? MT(marbleTex, 0xe9e2d0, .16, .08, { envMapIntensity: .9, side: THREE.DoubleSide ?? 2 }), 0, 0, 0);
  floor.rotation.x = -Math.PI / 2; floor.castShadow = false;
  const carpet = add(new THREE.PlaneGeometry(4.4, D - 2), MT(carpetTex, 0x8b1e2d, .94), 0, .02, 0);
  carpet.rotation.x = -Math.PI / 2; carpet.castShadow = false; carpet.receiveShadow = true;
  for (const lx of [-6, 0, 6]) { // 吊燈光池（假反射暖光）
    const pool = discAdd(3.3, M(0xffd9a0, 1, 0, { transparent: true, opacity: .09, depthWrite: false, blending: THREE.AdditiveBlending ?? 2 }), lx, .035, -2);
    pool.rotation.x = -Math.PI / 2; pool.castShadow = false; pool.receiveShadow = false;
  }

  // ---------- 牆面：菱格壁紙＋護牆板＋金腰線＋踢腳板＋天花藻井 ----------
  const wallPlane = (len, x, z, ry) => {
    const tex = wallTex ? wallTex.clone() : null;
    if (tex) { tex.repeat.set(len / 4, H / 4); tex.needsUpdate = true; }
    const m = add(tiled(new THREE.PlaneGeometry(len, H), len / 3.2, H / 3.2), G?.cinnabar ?? MT(tex, 0x0f5132, .82, 0, { side: THREE.DoubleSide ?? 2 }), x, H / 2, z);
    m.rotation.y = ry; m.castShadow = false; return m;
  };
  wallPlane(W, 0, -D / 2, 0); wallPlane(W, 0, D / 2, Math.PI);
  wallPlane(D, W / 2, 0, -Math.PI / 2); wallPlane(D, -W / 2, 0, Math.PI / 2);
  const ceil = add(new THREE.PlaneGeometry(W, D), MT(ceilTex, 0xf1e5c9, G0 ? .4 : .85, 0, { side: THREE.DoubleSide ?? 2 }), 0, H, 0);
  ceil.rotation.x = Math.PI / 2; ceil.castShadow = false;
  const wallTrim = (len, x, z, ry) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; group.add(g);
    const wTex = wainscotTex ? wainscotTex.clone() : null;
    if (wTex) { wTex.repeat.set(len / 2.6, 1); wTex.needsUpdate = true; }
    add(tiled(box(len, 1.1, .09), len / 1.1, 1), G?.nacre ?? MT(wTex, 0x5b3a1e, .5), 0, .55, .05, g).castShadow = false; // 護牆板
    add(box(len, .1, .16), gold, 0, 1.15, .07, g); // 金腰線（椅牆線）
    add(box(len, .24, .13), marbleDark, 0, .12, .06, g); // 踢腳板
    add(box(len, .07, .07), gold, 0, 2.6, .04, g); // 畫框金線
    add(box(len, .06, .06), brass, 0, 7.55, .04, g);
    add(box(len, .3, .2), cream, 0, 8.72, .09, g); // 冠線
    add(box(len, .09, .14), gold, 0, 8.5, .07, g);
    return g;
  };
  wallTrim(W, 0, -D / 2, 0); wallTrim(W, 0, D / 2, Math.PI);
  wallTrim(D, W / 2, 0, -Math.PI / 2); wallTrim(D, -W / 2, 0, Math.PI / 2);

  // ---------- 拱窗＋窗簾 ----------
  const wavePlane = (w, h, amp, freq) => {
    const geo = new THREE.PlaneGeometry(w, h, 28, 1);
    const pos = geo.attributes?.position;
    if (pos) {
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i), py = pos.getY(i);
        pos.setZ(i, Math.sin((px / w + .5) * Math.PI * freq) * amp * (1 - (py / h + .5) * .35));
      }
      geo.computeVertexNormals?.();
    }
    return geo;
  };
  const windowMat = MT(windowTex, 0xffe9b0, .4, 0, windowTex
    ? { transparent: true, alphaTest: .35, emissive: 0xffdf9e, emissiveMap: windowTex, emissiveIntensity: G0 ? .5 : .95 } : { emissive: 0xffc46b, emissiveIntensity: .55 });
  const makeWindow = (x, z, ry) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; group.add(g);
    const glass = add(new THREE.PlaneGeometry(2.2, 3.6), windowMat, 0, 4.6, .04, g);
    glass.castShadow = false;
    for (const s of [-1, 1]) {
      add(box(.2, 2.6, .18), cream, s * 1.16, 4.0, .07, g); // 窗框立柱
      add(box(.3, .22, .24), gold, s * 1.16, 5.36, .07, g);
      add(box(.3, .3, .26), cream, s * 1.16, 2.62, .08, g);
      const drape = add(wavePlane(.82, 3.9, .075, 6), curtainMat, s * 1.52, 4.52, .3, g); // 窗簾
      drape.rotation.z = -s * .035; drape.castShadow = false;
      const tie = add(tor(.17, .032), gold, s * 1.56, 3.62, .34, g); tie.rotation.x = .5;
      coneAdd(.07, .3, goldBright, s * 1.56, 3.34, .36, g).rotation.x = Math.PI; // 流蘇墜
      add(sph(.095), goldBright, s * 1.92, 6.64, .3, g); // 窗簾桿頭
    }
    const arch = add(tor(1.16, .11, Math.PI), cream, 0, 5.3, .07, g); // 拱框
    add(tor(1.03, .038, Math.PI), gold, 0, 5.3, .12, g);
    add(box(.34, .62, .22), gold, 0, 6.52, .08, g); // 拱心石
    add(box(2.75, .17, .34), cream, 0, 2.72, .12, g); // 窗台
    add(box(2.75, .06, .38), gold, 0, 2.62, .12, g);
    const rod = add(cyl(.035, .035, 3.85, 10), brass, 0, 6.64, .3, g); rod.rotation.z = Math.PI / 2;
    const valance = add(wavePlane(3.35, .58, .06, 12), curtainMat, 0, 6.32, .32, g); // 簾幔
    valance.castShadow = false;
  };
  for (const wx of [-9.2, -4.6, 4.6, 9.2]) { makeWindow(wx, -D / 2 + .02, 0); makeWindow(wx, D / 2 - .02, Math.PI); }
  for (const wz of [-4.5, 4.5]) { makeWindow(W / 2 - .02, wz, -Math.PI / 2); makeWindow(-W / 2 + .02, wz, Math.PI / 2); }

  // ---------- 往地下鬥技場的樓梯口（西牆，兩根列柱之間） ----------
  { const g = new THREE.Group(); g.position.set(-W / 2 + .06, 0, ARENA_STAIR.z); g.rotation.y = Math.PI / 2; group.add(g);
    add(box(2.1, 2.9, .06), M(0x050203, .9), 0, 1.45, .03, g).castShadow = false; // 門洞暗部
    for (let i = 0; i < 5; i++) add(box(1.96 - i * .13, .07, .05), i % 2 ? gold : brass, 0, .1 + i * .19, .08, g).castShadow = false; // 往下的階緣，越遠越窄
    for (const s of [-1, 1]) { add(box(.42, .3, .5), marbleDark, s * 1.32, .15, .26, g); latheAdd([[.19, 0], [.19, .08], [.14, .16], [.13, 2.3], [.19, 2.42], [.21, 2.55]], fluteMat, s * 1.32, .3, .26, g, 16); add(box(.46, .16, .46), gold, s * 1.32, 2.93, .26, g);
      const d = add(new THREE.PlaneGeometry(.62, 2.7), curtainMat, s * .84, 1.6, .14, g); d.rotation.z = -s * .1; d.castShadow = false; add(sph(.12, 12), flameMat, s * 1.32, 3.18, .26, g).castShadow = false; glowSprite(-W / 2 + .4, 3.2, ARENA_STAIR.z - s * 1.32, 1.3, .3); }
    add(tor(1.02, .12, Math.PI), gold, 0, 2.62, .14, g); add(box(3.2, .2, .6), marbleDark, 0, 3.1, .28, g); add(box(3.3, .07, .66), gold, 0, 3.23, .28, g);
    const st = add(new THREE.PlaneGeometry(1.9, .42), MT(canvasTex(THREE, drawSign('地下鬥技場', 'THE UNDERCROFT ARENA'), 768, 176, { clamp: true }), 0x5f1220, .5), 0, 3.5, .2, g); st.castShadow = false; add(box(2.02, .52, .08), gold, 0, 3.5, .14, g);
    interactables.push({ id: 'arena-down', label: 'E 下樓到地下鬥技場', pos: [-W / 2 + 1.7, 1, ARENA_STAIR.z], action: () => onStatus('go-arena') }); }

  // ---------- 列柱：凹槽柱身＋柱礎＋柱頭 ----------
  for (const sx of [-9, 9]) for (const sz of [-6, 0, 6]) {
    const g = new THREE.Group(); g.position.set(sx, 0, sz); group.add(g);
    add(box(1.28, .28, 1.28), marbleDark, 0, .14, 0, g);
    add(box(1.36, .07, 1.36), gold, 0, .31, 0, g);
    latheAdd([[.62, 0], [.62, .1], [.5, .24], [.45, .42]], cream, 0, .34, 0, g); // 柱礎
    add(cyl(.42, .46, 6.95, 26), fluteMat, 0, 4.24, 0, g); // 凹槽柱身
    const band = add(tor(.465, .05), gold, 0, 2.6, 0, g); band.rotation.x = Math.PI / 2;
    const band2 = add(tor(.445, .035), gold, 0, 6.9, 0, g); band2.rotation.x = Math.PI / 2;
    const neck = add(tor(.46, .06), brass, 0, 7.72, 0, g); neck.rotation.x = Math.PI / 2;
    latheAdd([[.44, 0], [.5, .1], [.42, .2], [.56, .4], [.66, .55]], cream, 0, 7.78, 0, g); // 柱頭
    add(box(1.32, .24, 1.32), cream, 0, 8.45, 0, g);
    add(box(1.4, .08, 1.4), gold, 0, 8.6, 0, g);
    collide(sx, sz, .55, .55, 0, H);
  }

  // ---------- 吊燈：雙層環＋水晶垂墜＋暖光 ----------
  const makeChandelier = (lx, lz, phase) => {
    const g = new THREE.Group(); g.position.set(lx, 0, lz); group.add(g);
    const med = discAdd(.58, cream, 0, H - .03, 0, g); med.rotation.x = Math.PI / 2; med.castShadow = false;
    const medRing = add(tor(.58, .045), gold, 0, H - .05, 0, g); medRing.rotation.x = Math.PI / 2;
    add(cyl(.035, .035, 1.75, 8), brass, 0, 8.15, 0, g); // 吊桿
    latheAdd([[.05, 0], [.2, .18], [.09, .45], [.22, .72], [.07, 1.0], [.16, 1.18]], brass, 0, 6.15, 0, g); // 中央瓶身
    add(sph(.13), goldBright, 0, 6.05, 0, g);
    for (const [ringR, ringY, candles] of [[1.15, 6.4, 12], [.72, 7.12, 8]]) {
      const ring = add(tor(ringR, .055), gold, 0, ringY, 0, g); ring.rotation.x = Math.PI / 2;
      const trim = add(tor(ringR, .02), goldBright, 0, ringY - .085, 0, g); trim.rotation.x = Math.PI / 2;
      for (let i = 0; i < 6; i++) { // 輻條
        const a = i / 6 * Math.PI * 2;
        tubeBetween([0, ringY + .34, 0], [Math.cos(a) * ringR, ringY, Math.sin(a) * ringR], .022, brass, g);
      }
      for (let i = 0; i < candles; i++) {
        const a = i / candles * Math.PI * 2, cx = lx + Math.cos(a) * ringR, cz = lz + Math.sin(a) * ringR;
        cupXforms.push({ p: [cx, ringY + .07, cz] });
        candleXforms.push({ p: [cx, ringY + .17, cz] });
        flameXforms.push({ p: [cx, ringY + .27, cz], s: [1, rr(.92, 1.12), 1] });
      }
      const drops = ringR > 1 ? 24 : 16;
      for (let i = 0; i < drops; i++) { // 水晶垂墜
        const a = i / drops * Math.PI * 2;
        crystalXforms.push({ p: [lx + Math.cos(a) * ringR, ringY - .24 - (i % 2) * .13, lz + Math.sin(a) * ringR], s: [1, i % 2 ? 1.7 : 1.25, 1] });
      }
    }
    for (let i = 0; i < 3; i++) { // 吊鏈
      const a = i / 3 * Math.PI * 2 + .5;
      tubeBetween([Math.cos(a) * .72, 7.12, Math.sin(a) * .72], [0, 8.35, 0], .016, bronze, g);
    }
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; crystalXforms.push({ p: [lx + Math.cos(a) * .8, 6.02, lz + Math.sin(a) * .8], s: [1, 1.45, 1] }); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; crystalXforms.push({ p: [lx + Math.cos(a) * .27, 5.98, lz + Math.sin(a) * .27], s: [1, 1.3, 1] }); }
    crystalXforms.push({ p: [lx, 5.78, lz], s: [1.9, 3.1, 1.9] }); // 中央大墜
    glowSprite(lx, 6.55, lz, 5.2, .3);
    const pl = new THREE.PointLight(G0 ? 0xffb666 : 0xffc98a, G0 ? 62 : 20, G0 ? 19 : 17, 1.8); pl.position.set(lx, 6.15, lz); group.add(pl);
    flickers.push({ light: pl, base: 20, phase });
  };
  makeChandelier(-6, -2, 0); makeChandelier(0, -2, 2.1); makeChandelier(6, -2, 4.2);

  // ---------- 賭桌三張（潮汐/骰子/21點）：絨布標線＋皮革扶手＋車旋桌腳 ----------
  const cardFaces = [['A', '♠', 0], ['K', '♥', 1], ['Q', '♦', 1], ['J', '♣', 0], ['10', '♠', 0]]
    .map(([r, s, red]) => MT(canvasTex(THREE, drawCard(r, s, red), 256, 360, { clamp: true }), 0xffffff, .65));
  const cardBackMat = MT(canvasTex(THREE, drawCardBack, 256, 360, { clamp: true }), 0x7a1f2b, .65);
  const diceMats = [1, 6, 3, 4, 2, 5].map(n => MT(canvasTex(THREE, drawDiceFace(n), 128, 128, { clamp: true }), 0xfdf6e3, .4));
  const tables = [
    { id: 'prediction', label: '預測三籤桌', x: -7, z: -1.6, felt: drawFelt('prediction', '#0d3d24', '#1a6b40'), fallback: 0x14532d },
    { id: 'tell', label: '前搖提示桌', x: 0, z: -4.2, felt: drawFelt('tell', '#57101c', '#8b2436'), fallback: 0x7a1f2b },
    { id: 'commission', label: '委託領取桌', x: 7, z: -1.6, felt: drawFelt('commission', '#16294d', '#27508c'), fallback: 0x1f3a5f },
  ];
  for (const t of tables) {
    const g = new THREE.Group(); g.position.set(t.x, 0, t.z); group.add(g);
    add(box(3.7, .17, 2.2), woodDark, 0, .99, 0, g); // 桌面木框
    add(box(3.78, .06, 2.28), gold, 0, .9, 0, g); // 金邊
    const felt = add(new THREE.PlaneGeometry(3.34, 1.84),
      MT(canvasTex(THREE, t.felt, 1024, 576, { clamp: true }), t.fallback, .94), 0, 1.082, 0, g);
    felt.rotation.x = -Math.PI / 2; felt.castShadow = false;
    for (const s of [-1, 1]) { // 皮革包邊扶手
      const rail = add(cyl(.095, .095, 3.7, 14), leather, 0, 1.1, s * 1.06, g); rail.rotation.z = Math.PI / 2;
      const rail2 = add(cyl(.095, .095, 2.12, 14), leather, s * 1.81, 1.1, 0, g); rail2.rotation.x = Math.PI / 2;
      for (const s2 of [-1, 1]) add(sph(.098, 14), leather, s * 1.81, 1.1, s2 * 1.06, g);
    }
    add(box(3.15, .24, 1.65), woodDark, 0, .76, 0, g); // 桌裙
    add(box(3.2, .045, 1.7), gold, 0, .63, 0, g);
    const plaque = add(new THREE.PlaneGeometry(1.35, .3),
      MT(canvasTex(THREE, drawSign(t.label, ''), 640, 144, { clamp: true }), 0x7a1f2b, .5), 0, .76, .845, g);
    plaque.castShadow = false;
    for (const sx of [-1.55, 1.55]) for (const sz of [-.85, .85]) { // 車旋桌腳＋黃銅腳輪
      latheAdd([[.1, 0], [.12, .07], [.06, .2], [.09, .44], [.06, .64], [.11, .8]], woodDark, sx, .04, sz, g, 16);
      add(sph(.065, 12), brass, sx, .05, sz, g);
    }
    for (const s of [-1, 1]) { const bar = add(cyl(.035, .035, 3.1, 10), brass, 0, .24, s * .85, g); bar.rotation.z = Math.PI / 2; }
    // 荷官籌碼盤＋籌碼山（instanced，世界座標）
    add(box(1.25, .055, .4), marbleDark, -.85, 1.1, -.66, g);
    for (let i = 0; i < 5; i++) chipStack(t.x - 1.32 + i * .24, 1.128, t.z - .66, i, 6 + (i % 3) * 2);
    chipStack(t.x + .95, 1.082, t.z + .52, 0, 9); chipStack(t.x + 1.22, 1.082, t.z + .34, 1, 7);
    chipStack(t.x - 1.25, 1.082, t.z + .48, 2, 6); chipStack(t.x + .35, 1.082, t.z - .55, 3, 5);
    for (let i = 0; i < 7; i++) chipStack(t.x + rr(-1.3, 1.3), 1.082, t.z + rr(-.5, .62), i % 5, 1); // 散籌碼
    // 牌（牌面/牌背）
    for (let i = 0; i < 5; i++) {
      const card = add(box(.3, .012, .44), i === 4 ? cardBackMat : cardFaces[i], -.55 + i * .3, 1.092 + i * .002, .18 - (i % 2) * .3, g);
      card.rotation.y = rr(-.4, .4); card.castShadow = false;
    }
    if (t.id === 'tell') { // 前搖提示牌＋銅鈴
      for (let i = 0; i < 3; i++) {
        const die = add(box(.17, .17, .17), diceMats, .55 + i * .3, 1.17, -.18 + (i % 2) * .22, g);
        die.rotation.y = rr(0, 3); die.rotation.x = (i % 2) * Math.PI / 2;
      }
      latheAdd([[.17, 0], [.19, .04], [.15, .26], [.1, .34]], leather, 1.35, 1.082, -.55, g, 20);
      const cupBand = add(tor(.165, .02), gold, 1.35, 1.2, -.55, g); cupBand.rotation.x = Math.PI / 2;
    } else if (t.id === 'blackjack') { // 發牌靴
      const shoe = add(box(.34, .3, .62), marbleDark, 1.38, 1.23, -.5, g); shoe.rotation.x = -.22;
      add(box(.28, .05, .5), ivory, 1.38, 1.36, -.52, g).rotation.x = -.22;
      add(box(.36, .05, .64), gold, 1.38, 1.09, -.5, g);
    } else { // 預測籤筒＋銅鈴
      latheAdd([[.14, 0], [.16, .05], [.13, .3], [.15, .36]], brass, 1.35, 1.082, -.55, g, 20);
      for (let i = 0; i < 5; i++) { const stick = add(cyl(.012, .012, .5, 6), ivory, 1.35 + rr(-.06, .06), 1.55, -.55 + rr(-.06, .06), g); stick.rotation.z = rr(-.16, .16); stick.castShadow = false; }
      latheAdd([[.02, .16], [.09, .12], [.13, .02], [.14, 0]], goldBright, -1.42, 1.082, -.5, g, 20);
    }
    collide(t.x, t.z, 1.85, 1.1, 0, 1.2);
    interactables.push({ id: t.id, label: `E ${t.label}・開啟委託面板`, pos: [t.x, 1, t.z + 1.6],
      action: () => { casino?.openPanel?.(); onStatus(`${t.label}：不下注、不派彩；遊戲幣僅供遊戲內使用`); } });
  }

  // ---------- 輪盤：數字格盤面＋中心錐＋十字把手＋球軌 ----------
  const rg = new THREE.Group(); rg.position.set(0, 0, 3.4); group.add(rg);
  latheAdd([[.88, 0], [.92, .12], [.48, .3], [.4, .6], [.58, .8]], woodDark, 0, 0, 0, rg, 32); // 底座
  const baseRing = add(tor(.9, .04), gold, 0, .13, 0, rg); baseRing.rotation.x = Math.PI / 2;
  latheAdd([[.58, .78], [1.22, .87], [1.58, 1.0], [1.67, 1.15], [1.6, 1.21]], woodDark, 0, 0, 0, rg, 40); // 碗身
  const rim = add(tor(1.63, .06), gold, 0, 1.21, 0, rg); rim.rotation.x = Math.PI / 2;
  const track = add(tor(1.44, .045), marbleDark, 0, 1.17, 0, rg); track.rotation.x = Math.PI / 2; // 球軌
  for (let i = 0; i < 4; i++) { // 菱形擋球釘
    const a = i / 4 * Math.PI * 2 + .4;
    const pin = add(THREE.OctahedronGeometry ? new THREE.OctahedronGeometry(.075) : sph(.07, 10), goldBright,
      Math.cos(a) * 1.52, 1.2, Math.sin(a) * 1.52, rg);
    pin.scale.set(1, .55, 1);
  }
  const discGroup = new THREE.Group(); discGroup.position.set(0, 1.13, 0); rg.add(discGroup);
  const discTop = MT(canvasTex(THREE, drawRouletteDisc, 1024, 1024, { clamp: true }), 0x8b1e2d, .42);
  add(cyl(1.34, 1.34, .07, 48), [marbleDark, discTop, marbleDark], 0, 0, 0, discGroup);
  latheAdd([[.36, 0], [.31, .1], [.13, .32], [.07, .44]], brass, 0, .03, 0, discGroup, 28); // 中心錐
  const arm1 = add(cyl(.032, .032, 1.05, 10), gold, 0, .36, 0, discGroup); arm1.rotation.z = Math.PI / 2; // 十字把手
  const arm2 = add(cyl(.032, .032, 1.05, 10), gold, 0, .36, 0, discGroup); arm2.rotation.x = Math.PI / 2;
  for (const [ax, az] of [[.53, 0], [-.53, 0], [0, .53], [0, -.53]]) add(sph(.072, 14), goldBright, ax, .36, az, discGroup); // 把手端金球（白球只留軌道上 1 顆）
  add(sph(.095, 16), goldBright, 0, .54, 0, discGroup);
  rouletteBall = add(sph(.085, 18), ivory, Math.cos(.65) * 1.44, 1.24, Math.sin(.65) * 1.44, rg); // 象牙球（唯一白球）
  spinners.push(discGroup); colliders.push({ shape: 'circle', x: 0, z: 3.4, r: 1.7 }); // 圓形貼合輪盤半徑1.67：舊方形 collider 四角隱形擋斜向通道
  const roulette = { spinUntil: -1, result: null };
  interactables.push({ id: 'roulette', label: 'E 輪盤・轉動（展示，不下注）', pos: [0, 1, 5.6],
    action: () => { roulette.spinUntil = lastT + 3.2; roulette.result = Math.floor(rnd() * 37);
      onStatus('輪盤轉動中…（展示桌不扣籌碼；委託請開面板）'); } });

  // ---------- 兌換櫃台＋玻璃展示櫃 ----------
  const eg = new THREE.Group(); eg.position.set(-11.6, 0, 4); eg.rotation.y = Math.PI / 2; group.add(eg);
  add(box(5.4, 1.15, 1.1), woodDark, 0, .58, 0, eg);
  const eTex = wainscotTex ? wainscotTex.clone() : null; if (eTex) { eTex.repeat.set(2, 1); eTex.needsUpdate = true; }
  add(new THREE.PlaneGeometry(5.15, .88), MT(eTex, 0x5b3a1e, .5), 0, .55, .56, eg).castShadow = false;
  add(box(5.62, .1, 1.34), MT(marbleTex, 0xe9e2d0, .18, .05), 0, 1.2, 0, eg); // 大理石檯面
  add(box(5.62, .05, 1.34), gold, 0, 1.13, 0, eg);
  const footRail = add(cyl(.035, .035, 5.2, 10), brass, 0, .2, .74, eg); footRail.rotation.z = Math.PI / 2;
  add(box(4.7, 2.25, .16), woodDark, 0, 2.38, -.44, eg); // 展示櫃背板
  for (const sy of [1.82, 2.56]) add(box(4.45, .07, .62), woodMid, 0, sy, -.14, eg);
  const glass = add(new THREE.PlaneGeometry(4.7, 2.25), glassMat, 0, 2.38, .2, eg);
  glass.castShadow = false; glass.receiveShadow = false;
  for (const sx of [-2.35, 2.35]) add(box(.1, 2.35, .1), gold, sx, 2.38, .2, eg);
  add(box(4.95, .2, .92), woodDark, 0, 3.6, -.12, eg); // 櫃頂
  add(box(4.95, .06, .96), gold, 0, 3.48, -.12, eg);
  const eSign = add(new THREE.PlaneGeometry(2.5, .52),
    MT(canvasTex(THREE, drawSign('兌 換 櫃', 'EXCHANGE'), 768, 160, { clamp: true }), 0x7a1f2b, .45), 0, 3.6, .35, eg);
  eSign.castShadow = false;
  for (let i = 0; i < 5; i++) for (let k = 0; k < 5 + i; k++) chipMesh(-1.9 + i * .42, 1.88 + k * .037, -.14, i, eg);
  for (let i = 0; i < 4; i++) for (let k = 0; k < 4 + i; k++) chipMesh(.55 + i * .42, 2.62 + k * .037, -.14, (i + 2) % 5, eg);
  for (const [ix, iy] of [[-1.5, 2.66], [-1.08, 2.66], [-1.29, 2.79]]) { // 金條
    const ingot = add(cyl(.15, .21, .13, 4), goldBright, ix, iy, -.14, eg);
    ingot.rotation.y = Math.PI / 4; ingot.scale.set(1.5, 1, .75);
  }
  collide(-11.6, 4, .7, 2.8, 0, 1.3);
  interactables.push({ id: 'exchange', label: 'E 兌換櫃・開啟賭場', pos: [-10.2, 1, 4],
    action: () => { casino?.openPanel?.(); onStatus('兌換櫃：門檻與每日上限沿用既有 provisional 數值'); } });

  // ---------- 情報角落 ----------
  const ig = new THREE.Group(); ig.position.set(11.6, 0, 5); ig.rotation.y = -Math.PI / 2; group.add(ig);
  add(box(3.6, 1.15, 1.1), MT(woodTex, 0x3b2a5e, .52, 0, { color: woodTex ? 0x9a86c8 : 0x3b2a5e }), 0, .58, 0, ig);
  add(box(3.82, .1, 1.34), MT(marbleTex, 0xe9e2d0, .18, .05), 0, 1.2, 0, ig);
  add(box(3.82, .05, 1.34), gold, 0, 1.13, 0, ig);
  const iSign = add(new THREE.PlaneGeometry(2.1, .5),
    MT(canvasTex(THREE, drawSign('情 報 販 子', 'INFORMATION'), 768, 184, { clamp: true }), 0x3b2a5e, .45), 0, 2.05, .1, ig);
  iSign.castShadow = false;
  for (const sx of [-1.15, 1.15]) add(cyl(.03, .03, .85, 8), brass, sx, 1.62, .1, ig);
  for (let i = 0; i < 3; i++) { // 卷軸
    const scroll = add(cyl(.07, .07, .78, 14), ivory, -1.15 + (i % 2) * .15, 1.32 + (i === 2 ? .13 : 0), .18, ig);
    scroll.rotation.z = Math.PI / 2;
    const band = add(tor(.072, .018), velvet, -1.15 + (i % 2) * .15, 1.32 + (i === 2 ? .13 : 0), .18, ig);
    band.rotation.y = Math.PI / 2;
  }
  const bookCols = [0x7a1f2b, 0x1f3a5f, 0x14532d, 0x5e3a8c];
  bookCols.forEach((c, i) => { // 書堆
    const bk = add(box(.52 - i * .04, .09, .38), M(c, .65), .15, 1.3 + i * .095, .15, ig);
    bk.rotation.y = rr(-.22, .22);
    add(box(.53 - i * .04, .02, .39), gold, .15, 1.3 + i * .095, .15, ig).rotation.y = bk.rotation.y;
  });
  latheAdd([[.13, 0], [.05, .06], [.035, .3], [.09, .38]], brass, 1.25, 1.25, .2, ig, 16); // 燭台
  flameXforms.push({ p: [11.6 - .2, 1.72, 5 + 1.25], s: [1.15, 1.25, 1.15] });
  glowSprite(11.4, 1.85, 6.25, 1.5, .3);
  add(cyl(.09, .11, .12, 14), marbleDark, .85, 1.31, .32, ig); // 墨水瓶
  coneAdd(.05, .55, ivory, .92, 1.55, .32, ig).rotation.z = -.5; // 羽毛筆
  collide(11.6, 5, .7, 1.9, 0, 1.3);
  interactables.push({ id: 'info', label: 'E 情報販子・買前搖提示', pos: [10.2, 1, 5],
    action: () => { const r = casino?.buyTellHint?.(); onStatus(r?.msg ?? '情報販子：鬥技場弊端線索（原創擴充）'); } });

  // ---------- 確定收入公告板（Canvas 有字） ----------
  const bg = new THREE.Group(); bg.position.set(0, 0, -D / 2 + .28); group.add(bg);
  add(box(6.65, 2.4, .16), woodDark, 0, 3.1, 0, bg);
  add(box(6.8, .12, .22), gold, 0, 4.36, 0, bg); add(box(6.8, .12, .22), gold, 0, 1.84, 0, bg);
  for (const s of [-1, 1]) add(box(.12, 2.55, .22), gold, s * 3.36, 3.1, 0, bg);
  const boardFace = add(new THREE.PlaneGeometry(6.35, 2.12),
    MT(canvasTex(THREE, drawBoard, 1536, 512, { clamp: true }), 0x1f2937, .55), 0, 3.1, .095, bg);
  boardFace.castShadow = false;
  for (const s of [-1, 1]) { // 畫燈
    tubeBetween([s * 2.1, 4.42, 0], [s * 2.1, 4.58, .42], .028, brass, bg);
    const shade = coneAdd(.3, .22, brass, s * 2.1, 4.56, .46, bg, 18); shade.rotation.x = .5;
    add(sph(.07, 12), flameMat, s * 2.1, 4.48, .5, bg).castShadow = false;
    glowSprite(s * 2.1, 4.48, -D / 2 + .82, 1.6, .26);
  }
  interactables.push({ id: 'board', label: 'E 確定收入公告板', pos: [0, 1, -D / 2 + 1.8],
    action: () => onStatus(`確定收入七項共 ${DETERMINISTIC.reduce((a, it) => a + it.amount, 0)} VC，完成對應委託後解鎖（原創擴充標明）`) });

  // ---------- 老虎機列（北牆兩側，純裝飾） ----------
  const slotTex = canvasTex(THREE, drawSlotScreen, 384, 320, { clamp: true });
  const slotMat = MT(slotTex, 0x141a26, .4, 0, slotTex ? { emissive: 0xffffff, emissiveMap: slotTex, emissiveIntensity: .8 } : {});
  for (const sx of [-10.7, -7.7, 7.7, 10.7]) {
    const g = new THREE.Group(); g.position.set(sx, 0, -D / 2 + .68); group.add(g);
    add(box(1.18, .2, .88), marbleDark, 0, .1, 0, g);
    add(box(1.05, 1.78, .72), M(0x6e1423, .42, .15), 0, 1.08, 0, g);
    for (const s of [-1, 1]) add(box(.06, 1.78, .06), gold, s * .53, 1.08, .34, g);
    add(box(1.12, .1, .8), gold, 0, 2.0, 0, g);
    const screen = add(new THREE.PlaneGeometry(.86, .72), slotMat, 0, 1.42, .37, g); screen.castShadow = false;
    const deck = add(box(.92, .1, .34), marbleDark, 0, .92, .42, g); deck.rotation.x = -.28;
    [0xd43d3d, 0xd69e2e, 0x38a169, 0x2b6cb0, 0xd43d3d].forEach((c, i) => {
      const btn = add(cyl(.045, .05, .04, 12), M(c, .35, 0, { emissive: c, emissiveIntensity: .55 }), -.32 + i * .16, .99, .46, g);
      btn.rotation.x = -.28; btn.castShadow = false;
    });
    add(box(.16, .3, .04), brass, .38, 1.02, .37, g);
    add(box(.72, .12, .3), bronze, 0, .52, .42, g); // 出幣盤
    for (let i = 0; i < 4; i++) chipMesh(rr(-.24, .24), .6, .44, 3, g);
    tubeBetween([.56, 1.55, .1], [.72, 1.95, .1], .028, brass, g); // 拉桿
    add(sph(.085, 14), M(0xc0273a, .3), .73, 1.98, .1, g);
    glowSprite(sx, 1.5, -D / 2 + 1.25, 1.7, .16);
  }

  // ---------- 壁畫＋壁燈 ----------
  for (const [px, ry, variant] of [[W / 2 - .06, -Math.PI / 2, 0], [-W / 2 + .06, Math.PI / 2, 1]]) {
    const g = new THREE.Group(); g.position.set(px, 4.85, -1.2); g.rotation.y = ry; group.add(g);
    add(box(2.85, 1.95, .1), woodDark, 0, 0, 0, g);
    add(box(2.95, .09, .13), gold, 0, 1.0, 0, g); add(box(2.95, .09, .13), gold, 0, -1.0, 0, g);
    for (const s of [-1, 1]) add(box(.09, 2.05, .13), gold, s * 1.46, 0, 0, g);
    const art = add(new THREE.PlaneGeometry(2.62, 1.72),
      MT(canvasTex(THREE, drawPainting(variant), 640, 420, { clamp: true }), 0x8fd0f2, .7), 0, 0, .06, g);
    art.castShadow = false;
  }
  const sconce = (x, z, dx, dz) => { // 壁燈（火焰走 instanced）
    add(box(.16, .52, .07), brass, x, 4.5, z).rotation.y = Math.atan2(dx, dz);
    tubeBetween([x, 4.42, z], [x + dx * .38, 4.62, z + dz * .38], .026, brass);
    cupXforms.push({ p: [x + dx * .42, 4.66, z + dz * .42] });
    candleXforms.push({ p: [x + dx * .42, 4.76, z + dz * .42] });
    flameXforms.push({ p: [x + dx * .42, 4.86, z + dz * .42], s: [1, 1.05, 1] });
    glowSprite(x + dx * .48, 4.95, z + dz * .48, 1.25, .26);
  };
  for (const sx of [-6.9, -2.3, 2.3, 6.9]) { sconce(sx, -D / 2 + .08, 0, 1); sconce(sx, D / 2 - .08, 0, -1); }
  sconce(W / 2 - .08, 0, -1, 0); sconce(-W / 2 + .08, 0, 1, 0);

  // ---------- 角落棕櫚盆栽 ----------
  const leafMats = [M(0x1e7a46, .8), M(0x2e9e57, .8)];
  for (const [px, pz] of [[-5.8, -8.4], [5.8, -8.4], [-5.8, 8.4], [5.8, 8.4]]) { // 貼南北牆、避開列柱視線，葉尖離牆 ≥0.36m 不穿牆/柱
    const g = new THREE.Group(); g.position.set(px, 0, pz); group.add(g);
    latheAdd([[.36, 0], [.44, .1], [.39, .55], [.48, .7]], bronze, 0, 0, 0, g, 20);
    const potRing = add(tor(.47, .035), gold, 0, .7, 0, g); potRing.rotation.x = Math.PI / 2;
    discAdd(.4, M(0x2e1c10, .95), 0, .68, 0, g).rotation.x = -Math.PI / 2;
    tubeBetween([0, .6, 0], [.12, 1.7, .05], .075, M(0x6b4a2a, .85), g);
    tubeBetween([.12, 1.7, .05], [.2, 2.35, .08], .055, M(0x6b4a2a, .85), g);
    for (let i = 0; i < 3; i++) add(sph(.1, 12), M(0x5b3a1e, .7), .2 + Math.cos(i * 2.1) * .16, 2.32, .08 + Math.sin(i * 2.1) * .16, g);
    for (let i = 0; i < 10; i++) {
      const fg = new THREE.Group(); fg.position.set(.2, 2.42, .08); fg.rotation.y = i / 10 * Math.PI * 2; g.add(fg);
      const frond = coneAdd(.15, 1.3, leafMats[i % 2], .55, .22, 0, fg, 8);
      frond.rotation.z = -1.22 - (i % 3) * .14; frond.scale.set(1, 1, .26); frond.castShadow = false;
    }
  }

  // ---------- 入口拱門框景＋金字招牌＋絨繩欄 ----------
  for (const s of [-1, 1]) {
    const px = s * 2.2, pz = D / 2 - .6;
    add(box(.92, .5, .92), marbleDark, px, .25, pz);
    add(box(.98, .08, .98), gold, px, .54, pz);
    add(box(.7, 4.35, .7), fluteMat, px, 2.76, pz);
    add(box(.94, .34, .94), cream, px, 5.1, pz);
    add(box(1.0, .09, 1.0), gold, px, 5.31, pz);
    // 吊掛燈籠
    const lx = s * 3.55, lz = D / 2 - .85;
    add(cyl(.018, .018, 1.0, 6), bronze, lx, 8.1, lz);
    coneAdd(.3, .26, brass, lx, 7.62, lz, group, 18);
    add(cyl(.17, .2, .42, 16), M(0xffd98a, .4, 0, { emissive: 0xffb84d, emissiveIntensity: 1.5, transparent: true, opacity: .92 }), lx, 7.3, lz).castShadow = false;
    latheAdd([[.02, 0], [.12, .08], [.2, .16]], brass, lx, 6.94, lz, group, 16);
    glowSprite(lx, 7.3, lz, 2.0, .3);
    // 絨繩欄柱
    for (const rz of [6.0, 8.4]) {
      latheAdd([[.3, 0], [.32, .05], [.08, .14]], brass, s * 2.58, 0, rz, group, 18);
      add(cyl(.04, .04, .92, 10), brass, s * 2.58, .55, rz);
      add(sph(.095, 14), goldBright, s * 2.58, 1.06, rz);
    }
    const ropePts = [];
    for (let i = 0; i <= 16; i++) { const f = i / 16; ropePts.push([s * 2.58, .98 - Math.sin(f * Math.PI) * .24, 6.0 + f * 2.4]); }
    if (THREE.TubeGeometry && THREE.CatmullRomCurve3 && THREE.Vector3) {
      const curve = new THREE.CatmullRomCurve3(ropePts.map(p => new THREE.Vector3(...p)));
      add(new THREE.TubeGeometry(curve, 32, .045, 8), velvet, 0, 0, 0);
    } else for (const p of ropePts) add(sph(.05, 8), velvet, ...p).castShadow = false;
  }
  add(tor(2.2, .3, Math.PI), cream, 0, 5.4, D / 2 - .6); // 主拱
  add(tor(2.2, .1, Math.PI), gold, 0, 5.4, D / 2 - .82);
  add(tor(1.88, .13, Math.PI), velvet, 0, 5.4, D / 2 - .6);
  add(box(.46, .85, .52), gold, 0, 7.62, D / 2 - .62); // 拱心石
  add(sph(.17, 16), goldBright, 0, 7.62, D / 2 - .95);
  add(box(5.0, 1.18, .2), woodDark, 0, 8.28, D / 2 - .5); // 招牌背板
  add(box(5.1, .09, .24), gold, 0, 8.9, D / 2 - .5); add(box(5.1, .09, .24), gold, 0, 7.66, D / 2 - .5);
  const signTex = canvasTex(THREE, drawSign('黃金潮汐賭場', 'GOLDEN TIDE CASINO'), 1280, 272, { clamp: true });
  const mainSign = add(new THREE.PlaneGeometry(4.8, 1.02),
    MT(signTex, 0x7a1f2b, .42, 0, signTex ? { emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: .28 } : {}), 0, 8.28, D / 2 - .62);
  mainSign.rotation.y = Math.PI; mainSign.castShadow = false;
  // 不就地改 material.emissiveMap：材質經快取共用，就地改會污染同鍵其他 mesh。
  interactables.push({ id: 'exit', label: 'E 離開賭場大廳', pos: [0, 1, D / 2 - 1.6], action: () => onStatus('exit-hall') });

  // ---------- instanced 收尾（籌碼/火焰/燭杯/蠟燭/水晶） ----------
  const finalizeInstanced = (geo, material, xforms, castShadow = false, ecoHide = false) => {
    if (!xforms.length) return;
    if (THREE.InstancedMesh && THREE.Matrix4 && THREE.Quaternion && THREE.Euler && THREE.Vector3) {
      const im = new THREE.InstancedMesh(geo, material, xforms.length);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
      xforms.forEach((t, i) => {
        e.set(...(t.r ?? [0, 0, 0])); q.setFromEuler(e); v.set(...t.p); sc.set(...(t.s ?? [1, 1, 1]));
        m4.compose(v, q, sc); im.setMatrixAt(i, m4);
      });
      im.castShadow = castShadow; im.receiveShadow = true; if (ecoHide) (im.userData ??= {}).ecoHide = true; group.add(im);
    } else for (const t of xforms) {
      const m = add(geo, material, ...t.p);
      if (t.r) { m.rotation.x = t.r[0]; m.rotation.y = t.r[1]; m.rotation.z = t.r[2]; }
      if (t.s) m.scale.set(...t.s);
      m.castShadow = castShadow; if (ecoHide) (m.userData ??= {}).ecoHide = true;
    }
  };
  if (chipAnchors.length) { // loose chips: anchor transform -> hall-local position/rotation
    group.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), e = new THREE.Euler();
    for (const { a, ci } of chipAnchors) {
      new THREE.Matrix4().multiplyMatrices(inv, a.matrixWorld).decompose(p, q, s); e.setFromQuaternion(q, 'YXZ');
      chipXforms[ci].push({ p: [p.x, p.y, p.z], r: [0, e.y, 0] }); a.parent.remove(a);
    }
  }
  const chipGeo = cyl(.11, .11, .035, 20);
  const chipTopGeo = THREE.CircleGeometry ? new THREE.CircleGeometry(.108, 20) : new THREE.PlaneGeometry(.2, .2);
  CHIP_DEFS.forEach((def, ci) => {
    finalizeInstanced(chipGeo, chipSideMats[ci], chipXforms[ci]);
    finalizeInstanced(chipTopGeo, chipTopMats[ci],
      chipXforms[ci].map(t => ({ p: [t.p[0], t.p[1] + .019, t.p[2]], r: [-Math.PI / 2, 0, t.r[1]] })));
  });
  const flameGeo = (THREE.LatheGeometry && THREE.Vector2)
    ? new THREE.LatheGeometry([[.001, 0], [.036, .02], [.046, .09], [.02, .18], [.001, .25]].map(p => new THREE.Vector2(p[0], p[1])), 12)
    : sph(.045, 10);
  finalizeInstanced(flameGeo, flameMat, flameXforms, false, true);
  finalizeInstanced(cyl(.058, .03, .075, 12), brass, cupXforms, false, true);
  finalizeInstanced(cyl(.027, .03, .17, 10), ivory, candleXforms, false, true);
  finalizeInstanced(THREE.OctahedronGeometry ? new THREE.OctahedronGeometry(.07) : sph(.07, 8), crystalMat, crystalXforms, false, true);

  const npcs = createCasinoNpcs(THREE); group.add(npcs.group);
  // 靜態矩陣凍結：大廳件除轉盤(spinners)/輪盤球/NPC 外永不移動，
  // matrixAutoUpdate=false 省逐幀矩陣更新（1657 mesh 遍歷成本）。
  // ?hallfreeze=0 可 rollback 對照。
  const hallFreeze = opts.hallFreeze ?? !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('hallfreeze') === '0');
  if (hallFreeze) {
    const dynamic = new Set([...spinners, rouletteBall].filter(Boolean));
    group.traverse(o => {
      for (let a = o; a; a = a.parent) if (a === npcs.group || dynamic.has(a)) return;
      o.matrixAutoUpdate = false; o.updateMatrix();
    });
  }
  const eco = opts.eco ?? (typeof location !== 'undefined' && new URLSearchParams(location.search).get('eco') === '1');
  if (eco) { // eco 降級（見檔頭）：陰影關、點光源 3→1、裝飾 instanced 隱藏
    group.traverse(m => { if (m.isMesh) m.castShadow = false; if (m.userData?.ecoHide) m.visible = false; });
    flickers.forEach((f, i) => { if (i > 0) f.light.visible = false; });
  }
  // 靜態合批（沿用室外 perfMergeStats 同邏輯；BufferGeometry 手工合併本地化，不依賴 CDN BufferGeometryUtils）：大廳延後建立、室外合批跑時不存在，
  // 故在此對 hall group 跑同判準。依 (material, castShadow, receiveShadow, 屬性簽名) 分組，
  // 幾何烘進 group 本地座標合併。排除：NPC、spinners、rouletteBall、sprites（非 Mesh）、
  // instanced、多材質、透明（保排序）、shader 材質、隱藏件。colliders/interactables 為座標式，不受影響。
  // rollback：?merge=0（與室外合批同一開關）或 opts.merge=false。
  const mergeStats = { before: 0, after: 0, mergedMeshes: 0, mergedGroups: 0, disabled: false };
  const mergedCells = [];
  const hallMerge = opts.merge ?? !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('merge') === '0');
  if (!hallMerge) mergeStats.disabled = true;
  else if (THREE.BufferGeometry && THREE.BufferAttribute && THREE.Matrix4?.prototype?.invert) {
    group.updateMatrixWorld?.(true);
    const dynamic = new Set([...spinners, rouletteBall].filter(Boolean));
    // detectAnimated：動態標記／spinner／輪盤球／NPC 子樹一律排除合併
    const detectAnimated = (o) => {
      for (let a = o; a; a = a.parent) {
        if (a === npcs.group || dynamic.has(a) || a.visible === false || a.userData?.dynamic || a.userData?.animated) return true;
      }
      return false;
    };
    const groups = new Map();
    group.traverse(o => {
      if (o.isMesh && o.visible) mergeStats.before++;
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material)) return;
      if (!o.material || o.material.transparent || o.material.isShaderMaterial || o.userData?.noMerge || o.userData?.dynamic) return; // skip dynamic 標記
      if (detectAnimated(o)) return;
      const g = o.geometry;
      if (!g?.attributes?.position?.array || g.morphAttributes?.position?.length) return;
      if (typeof g.clone !== 'function' || typeof g.applyMatrix4 !== 'function') return;
      const sig = ['position', 'normal', 'uv', 'color'].filter(a => g.attributes[a]).join(',');
      const wp = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
      // key = 材質 + 陰影旗標 + 10m 格（保 frustum culling 與距離門檻裁切）
      const cell = `${Math.floor((wp.x - HALL_CONFIG.center[0]) / 10)},${Math.floor((wp.z - HALL_CONFIG.center[2]) / 10)}`;
      const key = `${cell}|${o.material.uuid}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}|${sig}`;
      if (!groups.has(key)) groups.set(key, { material: o.material, cast: o.castShadow, receive: o.receiveShadow, sig, cell, items: [] });
      groups.get(key).items.push(o);
    });
    const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
    const removed = [];
    for (const grp of groups.values()) {
      if (grp.items.length < 2) continue;
      const parts = grp.items.map(o => {
        const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
        g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
        return g;
      });
      const attrs = grp.sig.split(',');
      const total = parts.reduce((n, g) => n + g.attributes.position.count, 0);
      const merged = new THREE.BufferGeometry();
      for (const a of attrs) {
        const itemSize = parts[0].attributes[a].itemSize;
        const arr = new Float32Array(total * itemSize); let off = 0;
        for (const g of parts) { arr.set(g.attributes[a].array, off); off += g.attributes[a].array.length; }
        merged.setAttribute(a, new THREE.BufferAttribute(arr, itemSize));
      }
      merged.computeBoundingSphere?.();
      const m = new THREE.Mesh(merged, grp.material);
      m.name = 'hall-merged-static'; m.castShadow = grp.cast; m.receiveShadow = grp.receive;
      m.raycast = () => {}; // 合併格不參與 raycast（互動走座標式 colliders/interactables）
      m.userData.mergedCell = grp.cell;
      mergedCells.push(m);
      m.matrixAutoUpdate = false; m.updateMatrix();
      group.add(m);
      mergeStats.mergedMeshes += grp.items.length; mergeStats.mergedGroups++;
      removed.push(...grp.items);
    }
    removed.forEach(o => o.parent?.remove(o));
    group.traverse(o => { if (o.isMesh && o.visible) mergeStats.after++; });
    if (typeof console !== 'undefined') console.info('[floor-007 hall] 靜態合批',
      `${mergeStats.mergedMeshes}→${mergeStats.mergedGroups} 組，mesh ${mergeStats.before}→${mergeStats.after}`);
  }
  for (const n of npcs.npcs) interactables.push({ id: 'npc-' + n.name, label: `E 與${n.name}對話`,
    pos: [n.x, 1, n.z], npc: n, action: () => onStatus(`${n.name}：「${npcs.talk(n)}」`) });
  function nearestInteract(pos) { // pos: 世界座標 {x,y,z}
    let best = null, bd = HALL_CONFIG.interactRadius;
    for (const it of interactables) {
      const wx = it.pos[0] + HALL_CONFIG.center[0], wy = it.pos[1] + HALL_CONFIG.center[1], wz = it.pos[2] + HALL_CONFIG.center[2];
      if (Math.abs(pos.y - wy) > HALL_CONFIG.maxDeltaY) continue;
      const d = Math.hypot(pos.x - wx, pos.z - wz);
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }
  return { group, colliders, interactables, npcs, nearestInteract, mergeStats, mergedCells,
    update(t) {
      lastT = t;
      for (const s of spinners) s.rotation.y = t * (t < roulette.spinUntil ? 4.5 : .7);
      if (rouletteBall) { const a = t * (t < roulette.spinUntil ? -6 : -.7) + .65;
        rouletteBall.position.set(Math.cos(a) * 1.44, 1.24, Math.sin(a) * 1.44); }
      if (roulette.result !== null && t >= roulette.spinUntil) {
        onStatus(`輪盤停在 ${roulette.result}（展示，不扣籌碼）`); roulette.result = null; }
      for (const it of interactables) if (it.npc?.mood === 'guard')
        it.pos = [it.npc.group.position.x, 1, it.npc.z];
      for (const s of spinners) void s;
      for (const f of flickers) f.light.intensity = f.base * (1 + .035 * Math.sin(t * 11 + f.phase) + .025 * Math.sin(t * 23 + f.phase * 2));
      npcs.update(t);
    } };
}
