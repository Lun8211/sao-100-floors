/**
 * 第 47 層 — 交易介面（買/賣/背包防具三頁籤＋商品預覽）
 * 預覽圖全程序化 Canvas 繪製（無外部圖檔、不破圖）；只在開啟/狀態變更時重繪，
 * 不掛每幀迴圈，避免卡頓。價格來自 config/trade-config.js（晚單位換算）。
 */
import { ITEMS, MATERIALS, ARMOR_SLOTS, AFFINITY, affinityTier, priceFor, sellPriceOf, defToMitigation } from '../config/trade-config.js';

const CSS = `
#trade47{position:fixed;inset:0;display:none;align-items:center;justify-content:center;z-index:60;
 background:rgba(var(--us-scrim,24,16,28),.45);backdrop-filter:blur(3px);font-family:inherit}
#trade47.open{display:flex}
#trade47 .panel{width:min(880px,94vw);max-height:92vh;display:flex;flex-direction:column;border-radius:18px;
 background:var(--us-window,linear-gradient(160deg,#fff8ee,#ffeef4 55%,#eef6ff));border:2px solid var(--us-rule,#d98aa8);
 box-shadow:0 18px 50px rgba(0,0,0,.45);color:var(--us-ink,#3a2430);overflow:hidden}
#trade47 header{display:flex;align-items:center;gap:12px;padding:12px 16px 8px;flex-wrap:wrap}
#trade47 h2{margin:0;font-size:20px;letter-spacing:.06em}
#trade47 .keeper{font-size:13px;color:var(--us-ink-2,#8a5a70)}
#trade47 .hearts{color:var(--us-accent,#e86a8a);font-size:15px;letter-spacing:2px}
#trade47 .colbox{margin-left:auto;font-weight:700;background:var(--us-sheet,#fff);border:1.5px solid var(--us-accent,#e8b84d);color:var(--us-ink,inherit);
 border-radius:999px;padding:4px 14px}
#trade47 .tabs{display:flex;gap:8px;padding:0 16px}
#trade47 .tabs button{border:1.5px solid var(--us-rule,#d98aa8);background:var(--us-sheet,#fff);color:var(--us-ink,#7a3a54);border-radius:12px 12px 0 0;
 padding:7px 18px;font-weight:700;cursor:pointer}
#trade47 .tabs button.on{background:var(--us-accent,#e86a8a);color:var(--us-on,#fff)}
#trade47 .body{display:flex;gap:14px;padding:14px 16px;overflow:auto}
#trade47 .list{flex:1.25;display:flex;flex-direction:column;gap:8px;min-width:0}
#trade47 .row{display:flex;align-items:center;gap:10px;background:var(--us-sheet,rgba(255,255,255,.82));color:var(--us-ink,inherit);
 border:1.5px solid var(--us-rule,#ecc4d4);border-radius:12px;padding:6px 10px;cursor:pointer;text-align:left;width:100%}
#trade47 .row.sel{border-color:var(--us-accent,#e86a8a);box-shadow:0 0 0 2px var(--us-mark,#ffc4dc)}
#trade47 .row img{width:44px;height:44px;border-radius:10px;background:var(--us-sheet,#fff)}
#trade47 .row .iname{font-weight:700;color:var(--us-ink,#3a2430)}
#trade47 .row .sub{font-size:12px;color:var(--us-ink-2,#8a5a70)}
#trade47 .row .pr{margin-left:auto;font-weight:800;color:var(--us-mark-ink,#b8860b);white-space:nowrap}
#trade47 .row .pr s{color:var(--us-ink-2,#b09aa4);font-weight:400;margin-right:6px}
#trade47 .prev{flex:1;min-width:230px;background:var(--us-sheet,rgba(255,255,255,.7));border:1.5px solid var(--us-rule,#ecc4d4);
 border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:8px;align-self:flex-start}
#trade47 .prev canvas{width:min(100%,300px);aspect-ratio:1.25;border-radius:12px;margin:0 auto;display:block}
#trade47 .prev .desc{font-size:13.5px;line-height:1.55}
#trade47 .qty{display:flex;align-items:center;gap:10px}
#trade47 .qty button{width:34px;height:34px;border-radius:10px;border:1.5px solid var(--us-rule,#d98aa8);background:var(--us-sheet,#fff);color:var(--us-ink,inherit);
 font-size:18px;font-weight:800;cursor:pointer}
#trade47 .act{background:var(--us-pick,linear-gradient(180deg,#ff8fb8,#e86a8a));color:var(--us-on,#fff);border:0;border-radius:12px;
 padding:11px;font-weight:800;font-size:15px;cursor:pointer}
#trade47 .act:disabled{filter:grayscale(.7);opacity:.55;cursor:not-allowed}
#trade47 .ghost{background:var(--us-sheet,#fff);border:1.5px solid var(--us-rule,#d98aa8);color:var(--us-ink,#7a3a54);border-radius:12px;
 padding:9px;font-weight:700;cursor:pointer}
#trade47 .msg{min-height:20px;font-size:13px;color:var(--us-ink-2,#7a3a54);padding:0 16px 10px}
#trade47 .close{margin-left:8px;border:0;background:var(--us-accent,#7a3a54);color:var(--us-on,#fff);width:32px;height:32px;
 border-radius:50%;font-weight:800;cursor:pointer}
@media(max-width:640px){#trade47 .body{flex-direction:column}#trade47 .prev{order:-1}}`;

/* 程序化商品圖：依 icon 種類繪製，hue 主色；回傳 dataURL 快取 */
const iconCache = new Map();
export function itemIconURL(icon, hue, size = 176) {
  const key = icon + hue + size;
  if (iconCache.has(key)) return iconCache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = size;
  drawItem(c.getContext('2d'), size, icon, hue);
  const url = c.toDataURL(); iconCache.set(key, url); return url;
}
function drawItem(g, s, icon, hue) {
  const u = s / 100, cx = 50 * u, cy = 54 * u;
  const bg = g.createRadialGradient(cx, 42 * u, 6 * u, cx, cy, 58 * u);
  bg.addColorStop(0, '#ffffff'); bg.addColorStop(1, hue + '33');
  g.fillStyle = bg; g.fillRect(0, 0, s, s);
  g.strokeStyle = 'rgba(122,58,84,.25)'; g.lineWidth = 1.4 * u;
  g.beginPath(); g.ellipse(cx, 86 * u, 30 * u, 7 * u, 0, 0, 7); g.fillStyle = 'rgba(90,50,70,.14)'; g.fill();
  const petal = (x, y, r, col, rot = 0) => {
    g.save(); g.translate(x, y); g.rotate(rot);
    for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3);
      g.beginPath(); g.ellipse(0, -r * .62, r * .42, r * .66, 0, 0, 7);
      g.fillStyle = col; g.fill(); g.stroke(); }
    g.beginPath(); g.arc(0, 0, r * .34, 0, 7); g.fillStyle = '#ffd23e'; g.fill(); g.stroke(); g.restore();
  };
  const leaf = (x, y, r, rot) => { g.save(); g.translate(x, y); g.rotate(rot);
    g.beginPath(); g.ellipse(0, 0, r * .34, r, 0, 0, 7); g.fillStyle = '#7d9a5e'; g.fill(); g.stroke();
    g.beginPath(); g.moveTo(0, -r); g.lineTo(0, r); g.strokeStyle = '#4a6a34'; g.stroke(); g.restore(); };
  const bottle = (col, neck = 16) => {
    const path = () => { g.beginPath(); g.moveTo(cx - 7 * u, 22 * u); g.lineTo(cx + 7 * u, 22 * u);
      g.lineTo(cx + 7 * u, (22 + neck) * u); g.quadraticCurveTo(cx + 24 * u, 52 * u, cx + 22 * u, 72 * u);
      g.quadraticCurveTo(cx + 20 * u, 86 * u, cx, 86 * u); g.quadraticCurveTo(cx - 20 * u, 86 * u, cx - 22 * u, 72 * u);
      g.quadraticCurveTo(cx - 24 * u, 52 * u, cx - 7 * u, (22 + neck) * u); g.closePath(); };
    path(); const gr = g.createLinearGradient(cx - 22 * u, 0, cx + 22 * u, 0);
    gr.addColorStop(0, col); gr.addColorStop(.35, '#ffffff'); gr.addColorStop(.55, col); gr.addColorStop(1, col);
    g.globalAlpha = .92; g.fillStyle = gr; g.fill(); g.globalAlpha = 1; g.stroke();
    g.save(); path(); g.clip();                       // 液面波紋＋氣泡
    g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath();
    g.ellipse(cx, (46 + neck * .4) * u, 23 * u, 5 * u, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.65)';
    for (const [x, y, r] of [[40, 70, 2.4], [56, 76, 3], [62, 62, 1.8], [45, 58, 1.6], [52, 68, 1.4]]) {
      g.beginPath(); g.arc(x * u, y * u, r * u, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath();   // 玻璃高光
    g.ellipse(cx - 11 * u, 60 * u, 4.6 * u, 15 * u, .28, 0, 7); g.fill(); g.restore();
    g.fillStyle = '#fff8ee'; g.beginPath();           // 標籤
    g.roundRect(cx - 12 * u, 60 * u, 24 * u, 17 * u, 3 * u); g.fill();
    g.strokeStyle = 'rgba(122,58,84,.5)'; g.lineWidth = u; g.stroke();
    g.fillStyle = '#c98a5e'; g.beginPath();           // 軟木塞＋木紋
    g.roundRect(cx - 8 * u, 12 * u, 16 * u, 11 * u, 3 * u); g.fill();
    g.strokeStyle = '#8a6844'; g.lineWidth = 1.2 * u; g.stroke();
    g.beginPath(); g.moveTo(cx - 5 * u, 15 * u); g.lineTo(cx + 5 * u, 15 * u);
    g.moveTo(cx - 5 * u, 19 * u); g.lineTo(cx + 5 * u, 19 * u); g.stroke();
    g.strokeStyle = '#e8b84d'; g.lineWidth = 2.6 * u;  // 瓶頸金環
    g.beginPath(); g.moveTo(cx - 8 * u, 24 * u); g.lineTo(cx + 8 * u, 24 * u); g.stroke();
  };

  /* 防具美化（2026-12-31 Jimmy：太醜重做）：分材質多層繪製——
     輪廓/陰影漸層/二級細節（鱗片、藤編、縫線、扣具）/高光。 */
  const shade = (hex, f) => {
    const n = parseInt(hex.slice(1), 16);
    const c = v => Math.max(0, Math.min(255, Math.round(v * f)));
    return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
  };
  const vestPath = () => { g.beginPath();
    g.moveTo(cx - 15 * u, 18 * u);
    g.quadraticCurveTo(cx, 30 * u, cx + 15 * u, 18 * u);           // 領口
    g.quadraticCurveTo(cx + 27 * u, 24 * u, cx + 29 * u, 38 * u);  // 肩
    g.quadraticCurveTo(cx + 22 * u, 44 * u, cx + 21 * u, 52 * u);  // 袖窿
    g.quadraticCurveTo(cx + 19 * u, 66 * u, cx + 23 * u, 86 * u);  // 腰→下襬
    g.quadraticCurveTo(cx, 90 * u, cx - 23 * u, 86 * u);
    g.quadraticCurveTo(cx - 19 * u, 66 * u, cx - 21 * u, 52 * u);
    g.quadraticCurveTo(cx - 22 * u, 44 * u, cx - 29 * u, 38 * u);
    g.quadraticCurveTo(cx - 27 * u, 24 * u, cx - 15 * u, 18 * u);
    g.closePath(); };
  const drawVest = kind => {
    vestPath();
    const gr = g.createLinearGradient(cx - 26 * u, 0, cx + 26 * u, 0);
    gr.addColorStop(0, shade(hue, .72)); gr.addColorStop(.38, shade(hue, 1.18));
    gr.addColorStop(.62, hue); gr.addColorStop(1, shade(hue, .6));
    g.fillStyle = gr; g.fill();
    g.save(); vestPath(); g.clip();
    if (kind === 'petal') {           // 花瓣鱗：交錯半圓鱗片三排
      for (let r = 0; r < 5; r++) for (let i = -3; i <= 3; i++) {
        const x = cx + (i * 11 + (r % 2) * 5.5) * u, y = (40 + r * 10) * u;
        g.beginPath(); g.arc(x, y, 6.4 * u, 0, Math.PI);
        g.fillStyle = shade(hue, r % 2 ? 1.12 : .92); g.fill();
        g.strokeStyle = shade(hue, .55); g.lineWidth = 1.1 * u; g.stroke();
        g.beginPath(); g.arc(x - 1.6 * u, y + 1.4 * u, 3.4 * u, .15, Math.PI * .8);
        g.strokeStyle = 'rgba(255,255,255,.5)'; g.stroke(); }
    } else {                          // 藤編：斜交編織＋葉
      g.lineWidth = 4.6 * u; g.lineCap = 'round';
      for (let i = -6; i <= 6; i++) {
        g.strokeStyle = shade(hue, i % 2 ? 1.15 : .8);
        g.beginPath(); g.moveTo(cx + (i * 8 - 18) * u, 34 * u);
        g.lineTo(cx + (i * 8 + 14) * u, 90 * u); g.stroke();
        g.strokeStyle = shade(hue, i % 2 ? .78 : 1.08);
        g.beginPath(); g.moveTo(cx + (i * 8 + 18) * u, 34 * u);
        g.lineTo(cx + (i * 8 - 14) * u, 90 * u); g.stroke(); }
      leaf(cx - 17 * u, 46 * u, 8 * u, -.9); leaf(cx + 18 * u, 58 * u, 8 * u, .9);
      leaf(cx - 15 * u, 74 * u, 7 * u, -.7);
    }
    g.fillStyle = 'rgba(255,255,255,.20)';                        // 左側高光
    g.beginPath(); g.ellipse(cx - 12 * u, 52 * u, 6 * u, 26 * u, .12, 0, 7); g.fill();
    g.restore();
    vestPath(); g.strokeStyle = shade(hue, .45); g.lineWidth = 2 * u; g.stroke();
    // 領口滾邊＋肩甲片
    g.beginPath(); g.moveTo(cx - 15 * u, 18 * u);
    g.quadraticCurveTo(cx, 30 * u, cx + 15 * u, 18 * u);
    g.strokeStyle = '#e8b84d'; g.lineWidth = 3.4 * u; g.stroke();
    for (const sgn of [-1, 1]) {
      g.beginPath(); g.ellipse(cx + sgn * 24 * u, 33 * u, 8 * u, 6 * u, sgn * .5, 0, 7);
      g.fillStyle = shade(hue, .98); g.fill();
      g.strokeStyle = shade(hue, .5); g.lineWidth = 1.4 * u; g.stroke(); }
    // 中襟扣＋腰帶金扣
    g.strokeStyle = shade(hue, .5); g.lineWidth = 1.6 * u;
    g.beginPath(); g.moveTo(cx, 30 * u); g.lineTo(cx, 74 * u); g.stroke();
    for (const y of [38, 48, 58]) { g.beginPath(); g.arc(cx, y * u, 2.2 * u, 0, 7);
      g.fillStyle = '#ffd23e'; g.fill(); g.strokeStyle = '#b8860b'; g.lineWidth = u; g.stroke(); }
    g.fillStyle = '#6a4c2c'; g.fillRect(cx - 22 * u, 74 * u, 44 * u, 7 * u);
    g.strokeStyle = '#4a3418'; g.lineWidth = 1.2 * u; g.strokeRect(cx - 22 * u, 74 * u, 44 * u, 7 * u);
    g.fillStyle = '#ffd23e'; g.beginPath(); g.roundRect(cx - 6 * u, 74.6 * u, 12 * u, 5.8 * u, 2 * u); g.fill();
    g.strokeStyle = '#b8860b'; g.stroke();
    petal(cx, 33 * u, 6.5 * u, '#ffffff');
  };
  switch (icon) {
    case 'bouquet': {
      for (const dx of [-16, -8, 0, 8, 16]) {          // 花莖
        g.strokeStyle = dx % 16 ? '#6d8a52' : '#55703e'; g.lineWidth = 3 * u; g.lineCap = 'round';
        g.beginPath(); g.moveTo(cx, 90 * u);
        g.quadraticCurveTo(cx + dx * u * .45, 64 * u, cx + dx * u, 42 * u); g.stroke(); }
      leaf(cx - 22 * u, 52 * u, 12 * u, -.85); leaf(cx + 22 * u, 52 * u, 12 * u, .85);
      leaf(cx - 13 * u, 44 * u, 9 * u, -.5); leaf(cx + 13 * u, 44 * u, 9 * u, .5);
      const wrap = g.createLinearGradient(cx - 20 * u, 0, cx + 20 * u, 0);  // 包裝紙摺面
      wrap.addColorStop(0, '#e8d8c2'); wrap.addColorStop(.5, '#fff6e6'); wrap.addColorStop(1, '#dcc4a4');
      g.fillStyle = wrap; g.beginPath(); g.moveTo(cx - 20 * u, 56 * u); g.lineTo(cx + 20 * u, 56 * u);
      g.lineTo(cx + 6 * u, 92 * u); g.lineTo(cx - 6 * u, 92 * u); g.closePath(); g.fill();
      g.strokeStyle = '#b89a72'; g.lineWidth = 1.4 * u; g.stroke();
      g.strokeStyle = 'rgba(184,154,114,.7)'; g.lineWidth = u;
      for (const dx of [-12, 0, 12]) { g.beginPath(); g.moveTo(cx + dx * u, 57 * u);
        g.lineTo(cx + dx * .3 * u, 90 * u); g.stroke(); }
      g.strokeStyle = '#e86a8a'; g.lineWidth = 4.4 * u;  // 緞帶＋蝴蝶結
      g.beginPath(); g.moveTo(cx - 13 * u, 68 * u); g.lineTo(cx + 13 * u, 68 * u); g.stroke();
      for (const sgn of [-1, 1]) { g.beginPath();
        g.ellipse(cx + sgn * 8 * u, 68 * u, 8 * u, 4.6 * u, sgn * .5, 0, 7);
        g.fillStyle = '#ff8fb8'; g.fill(); g.strokeStyle = '#c44f7a'; g.lineWidth = 1.2 * u; g.stroke(); }
      g.beginPath(); g.arc(cx, 68 * u, 3.4 * u, 0, 7); g.fillStyle = '#e86a8a'; g.fill(); g.stroke();
      petal(cx - 17 * u, 38 * u, 12 * u, hue); petal(cx + 17 * u, 36 * u, 11.5 * u, '#ffffff');
      petal(cx - 7 * u, 27 * u, 11 * u, '#ffffff'); petal(cx + 8 * u, 26 * u, 11 * u, hue);
      petal(cx, 34 * u, 14.5 * u, hue);
      g.fillStyle = 'rgba(180,225,245,.9)';            // 露珠
      for (const [x, y] of [[34, 30], [66, 28], [50, 20]]) {
        g.beginPath(); g.arc(x * u, y * u, 2 * u, 0, 7); g.fill(); }
      break; }
    case 'crown':
      for (const sgn of [-1, 1]) {              // 緞帶尾
        g.beginPath(); g.moveTo(cx + sgn * 26 * u, 66 * u);
        g.quadraticCurveTo(cx + sgn * 34 * u, 80 * u, cx + sgn * 28 * u, 92 * u);
        g.lineTo(cx + sgn * 20 * u, 86 * u);
        g.quadraticCurveTo(cx + sgn * 24 * u, 76 * u, cx + sgn * 20 * u, 68 * u);
        g.closePath(); g.fillStyle = '#e86a8a'; g.fill();
        g.strokeStyle = '#b84a6c'; g.lineWidth = 1.3 * u; g.stroke(); }
      g.beginPath(); g.ellipse(cx, cy + 6 * u, 33 * u, 21 * u, 0, 0, 7);
      g.lineWidth = 8 * u; g.strokeStyle = '#5d7d46'; g.stroke();
      g.beginPath(); g.ellipse(cx, cy + 4 * u, 33 * u, 21 * u, 0, 0, 7);
      g.lineWidth = 3 * u; g.strokeStyle = '#93b874'; g.stroke();
      for (let i = 0; i < 9; i++) { const a = Math.PI * (0.04 + i * 0.115);
        leaf(cx + Math.cos(a) * 35 * u, cy + 6 * u - Math.sin(a) * 23 * u, 8 * u, -a + Math.PI / 2); }
      g.strokeStyle = '#c46a8a'; g.lineWidth = 1.5 * u;
      for (let i = 0; i < 7; i++) { const a = Math.PI * (0.08 + i * 0.14);
        petal(cx + Math.cos(a) * 32 * u, cy + 5 * u - Math.sin(a) * 21 * u,
          (i === 3 ? 13 : 9.5) * u, i % 2 ? '#ffffff' : hue); }
      for (const [x, y] of [[26, 58], [74, 58], [36, 72], [64, 72]]) {
        g.beginPath(); g.arc(x * u, y * u, 2.6 * u, 0, 7);
        g.fillStyle = '#ffd23e'; g.fill(); g.strokeStyle = '#b8860b'; g.lineWidth = u; g.stroke(); }
      break;
    case 'potion': {
      const glow = g.createRadialGradient(cx, 62 * u, 6 * u, cx, 62 * u, 36 * u);
      glow.addColorStop(0, hue + '55'); glow.addColorStop(1, hue + '00');
      g.fillStyle = glow; g.beginPath(); g.arc(cx, 62 * u, 36 * u, 0, 7); g.fill();
      bottle(hue); petal(cx, 68.5 * u, 6.4 * u, hue); break; }
    case 'perfume': {
      bottle(hue, 7); petal(cx, 68.5 * u, 6.4 * u, hue);
      const cap = g.createRadialGradient(cx - 3 * u, 7 * u, 2 * u, cx, 11 * u, 10 * u);
      cap.addColorStop(0, '#fff3c8'); cap.addColorStop(1, '#c9973a');
      g.fillStyle = cap; g.beginPath(); g.arc(cx, 11 * u, 8.4 * u, 0, 7); g.fill();
      g.strokeStyle = '#9a742a'; g.lineWidth = 1.3 * u; g.stroke();
      petal(cx, 11 * u, 4.6 * u, hue);
      g.fillStyle = hue;                               // 香霧點
      for (const [x, y, r] of [[26, 18, 2], [20, 28, 1.5], [74, 16, 2.2], [80, 27, 1.5], [68, 8, 1.4]]) {
        g.globalAlpha = .55; g.beginPath(); g.arc(x * u, y * u, r * u, 0, 7); g.fill(); }
      g.globalAlpha = 1; break; }
    case 'jar': {
      const gr = g.createLinearGradient(cx - 22 * u, 0, cx + 22 * u, 0);
      gr.addColorStop(0, shade(hue, .78)); gr.addColorStop(.35, shade(hue, 1.22));
      gr.addColorStop(.62, hue); gr.addColorStop(1, shade(hue, .68));
      g.fillStyle = gr; g.beginPath(); g.roundRect(cx - 22 * u, 36 * u, 44 * u, 50 * u, 11 * u); g.fill();
      g.strokeStyle = shade(hue, .5); g.lineWidth = 1.6 * u; g.stroke();
      g.fillStyle = 'rgba(255,255,255,.38)';           // 內容物滴落紋
      for (const [x, h] of [[36, 16], [50, 22], [63, 13]]) { g.beginPath();
        g.ellipse(x * u, (42 + h / 2) * u, 3.4 * u, h / 2 * u, 0, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath();
      g.ellipse(cx - 14 * u, 62 * u, 4 * u, 15 * u, .15, 0, 7); g.fill();
      g.fillStyle = '#fff8ee'; g.beginPath();          // 標籤＋花
      g.roundRect(cx - 13 * u, 58 * u, 26 * u, 19 * u, 4 * u); g.fill();
      g.strokeStyle = 'rgba(122,58,84,.45)'; g.lineWidth = u; g.stroke();
      petal(cx, 67.5 * u, 6.6 * u, hue);
      const lid = g.createLinearGradient(0, 22 * u, 0, 38 * u);  // 木蓋＋紋理
      lid.addColorStop(0, '#c49a68'); lid.addColorStop(1, '#8a6844');
      g.fillStyle = lid; g.beginPath(); g.roundRect(cx - 24 * u, 22 * u, 48 * u, 15 * u, 6 * u); g.fill();
      g.strokeStyle = '#6a4c2c'; g.lineWidth = 1.5 * u; g.stroke();
      g.strokeStyle = 'rgba(106,76,44,.65)'; g.lineWidth = u;
      for (const y of [27, 31]) { g.beginPath(); g.moveTo(cx - 20 * u, y * u);
        g.quadraticCurveTo(cx, (y + 2) * u, cx + 20 * u, y * u); g.stroke(); }
      g.strokeStyle = '#e86a8a'; g.lineWidth = 3 * u;  // 蓋下緞帶
      g.beginPath(); g.moveTo(cx - 22 * u, 39 * u); g.lineTo(cx + 22 * u, 39 * u); g.stroke();
      break; }
    case 'tea': {
      g.fillStyle = 'rgba(90,50,70,.16)'; g.beginPath();   // 杯碟影
      g.ellipse(cx, 86 * u, 32 * u, 6 * u, 0, 0, 7); g.fill();
      const saucer = g.createLinearGradient(cx - 30 * u, 0, cx + 30 * u, 0);
      saucer.addColorStop(0, '#e8d8e2'); saucer.addColorStop(.5, '#ffffff'); saucer.addColorStop(1, '#d8c2d0');
      g.fillStyle = saucer; g.beginPath(); g.ellipse(cx, 82 * u, 31 * u, 7.5 * u, 0, 0, 7); g.fill();
      g.strokeStyle = '#c4a4b4'; g.lineWidth = 1.3 * u; g.stroke();
      g.beginPath(); g.ellipse(cx, 81 * u, 19 * u, 4.4 * u, 0, 0, 7);
      g.strokeStyle = '#e8b84d'; g.lineWidth = 1.6 * u; g.stroke();
      g.strokeStyle = '#d8c2d0'; g.lineWidth = 5 * u; g.lineCap = 'round';  // 杯把
      g.beginPath(); g.arc(cx + 27 * u, 60 * u, 10 * u, -1.15, 1.15); g.stroke();
      const cup = g.createLinearGradient(cx - 26 * u, 0, cx + 26 * u, 0);
      cup.addColorStop(0, '#e9dce6'); cup.addColorStop(.38, '#ffffff'); cup.addColorStop(1, '#dcc8d8');
      g.fillStyle = cup; g.beginPath(); g.moveTo(cx - 27 * u, 46 * u); g.lineTo(cx + 27 * u, 46 * u);
      g.quadraticCurveTo(cx + 23 * u, 79 * u, cx, 81 * u); g.quadraticCurveTo(cx - 23 * u, 79 * u, cx - 27 * u, 46 * u);
      g.closePath(); g.fill(); g.strokeStyle = '#c4a4b4'; g.lineWidth = 1.5 * u; g.stroke();
      const tea = g.createRadialGradient(cx - 7 * u, 44 * u, 3 * u, cx, 46 * u, 27 * u);
      tea.addColorStop(0, '#ffffff'); tea.addColorStop(.4, hue); tea.addColorStop(1, shade(hue, .8));
      g.fillStyle = tea; g.beginPath(); g.ellipse(cx, 46 * u, 27 * u, 6.4 * u, 0, 0, 7); g.fill(); g.stroke();
      petal(cx - 9 * u, 45.5 * u, 4.6 * u, '#ffffff');  // 茶面漂花
      petal(cx + 11 * u, 47 * u, 3.8 * u, '#ffffff');
      g.strokeStyle = '#e8b84d'; g.lineWidth = 2.2 * u;  // 金邊
      g.beginPath(); g.ellipse(cx, 46 * u, 27 * u, 6.4 * u, 0, .15, Math.PI - .15); g.stroke();
      petal(cx, 65 * u, 8 * u, hue);                    // 杯身花紋
      leaf(cx - 13 * u, 70 * u, 6 * u, -.8); leaf(cx + 13 * u, 70 * u, 6 * u, .8);
      g.strokeStyle = 'rgba(150,120,140,.55)'; g.lineWidth = 2.6 * u; g.lineCap = 'round'; // 蒸氣
      for (const dx of [-11, 1, 12]) { g.beginPath(); g.moveTo(cx + dx * u, 37 * u);
        g.bezierCurveTo(cx + (dx - 7) * u, 27 * u, cx + (dx + 7) * u, 21 * u, cx + dx * u, 11 * u); g.stroke(); }
      break; }
    case 'crystal': {
      const glow = g.createRadialGradient(cx, 58 * u, 5 * u, cx, 58 * u, 38 * u);
      glow.addColorStop(0, hue + '66'); glow.addColorStop(1, hue + '00');
      g.fillStyle = glow; g.beginPath(); g.arc(cx, 58 * u, 38 * u, 0, 7); g.fill();
      const shard = (dx, h, w, lean) => {
        const tipX = cx + (dx + lean) * u, tipY = (88 - h) * u;
        const facets = [[cx + (dx - w) * u, 88 * u, tipX, tipY, cx + dx * u, 88 * u, shade(hue, .72)],
                        [cx + dx * u, 88 * u, tipX, tipY, cx + (dx + w) * u, 88 * u, hue]];
        for (const [x1, y1, x2, y2, x3, y3, col] of facets) {
          g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineTo(x3, y3); g.closePath();
          const gr = g.createLinearGradient(0, tipY, 0, 88 * u);
          gr.addColorStop(0, '#ffffff'); gr.addColorStop(.35, col); gr.addColorStop(1, shade(hue, .62));
          g.fillStyle = gr; g.fill(); g.strokeStyle = shade(hue, .5); g.lineWidth = 1.2 * u; g.stroke(); }
        g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1.6 * u;
        g.beginPath(); g.moveTo(tipX, tipY); g.lineTo(cx + (dx - w * .3) * u, 84 * u); g.stroke(); };
      shard(-19, 36, 12, -4); shard(19, 30, 11, 5); shard(0, 58, 16, 2);
      g.fillStyle = '#8a7460'; g.beginPath();           // 基座岩
      g.ellipse(cx, 89 * u, 30 * u, 6.5 * u, 0, 0, 7); g.fill();
      g.fillStyle = '#a89078'; g.beginPath();
      g.ellipse(cx - 8 * u, 87 * u, 16 * u, 4.4 * u, 0, 0, 7); g.fill();
      petal(cx, 62 * u, 6 * u, 'rgba(255,255,255,.92)'); // 內含花
      break; }
    case 'seed': {
      const gr = g.createLinearGradient(cx - 24 * u, 0, cx + 24 * u, 0);
      gr.addColorStop(0, '#e2cda6'); gr.addColorStop(.4, '#f8ecd2'); gr.addColorStop(1, '#d4ba8e');
      g.fillStyle = gr; g.beginPath(); g.roundRect(cx - 24 * u, 26 * u, 48 * u, 60 * u, 7 * u); g.fill();
      g.strokeStyle = '#a8885c'; g.lineWidth = 1.6 * u; g.stroke();
      g.fillStyle = hue; g.beginPath();                 // 封口色帶＋鋸齒
      g.roundRect(cx - 24 * u, 26 * u, 48 * u, 14 * u, 7 * u); g.fill();
      g.fillRect(cx - 24 * u, 34 * u, 48 * u, 6 * u);
      g.strokeStyle = shade(hue, .6); g.lineWidth = 1.3 * u;
      g.beginPath(); for (let i = 0; i <= 8; i++) { const x = cx + (-24 + i * 6) * u;
        g.lineTo(x, (40 + (i % 2) * 3) * u); } g.stroke();
      g.setLineDash([3.4 * u, 2.6 * u]);                // 縫線邊
      g.strokeStyle = 'rgba(138,104,68,.75)'; g.lineWidth = 1.3 * u;
      g.beginPath(); g.roundRect(cx - 19 * u, 46 * u, 38 * u, 34 * u, 5 * u); g.stroke();
      g.setLineDash([]);
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(cx, 60 * u, 13.5 * u, 0, 7); g.fill();
      g.strokeStyle = hue; g.lineWidth = 2 * u; g.stroke();
      petal(cx, 60 * u, 9.5 * u, hue);
      g.strokeStyle = '#5d7d46'; g.lineWidth = 2.4 * u; g.lineCap = 'round'; // 新芽
      g.beginPath(); g.moveTo(cx, 86 * u); g.quadraticCurveTo(cx, 78 * u, cx, 74 * u); g.stroke();
      leaf(cx - 5 * u, 75 * u, 5.4 * u, -.9); leaf(cx + 5 * u, 75 * u, 5.4 * u, .9);
      g.fillStyle = '#7a5c3a';                          // 種子粒
      for (const [x, y] of [[34, 82], [40, 85], [62, 83], [67, 80]]) {
        g.beginPath(); g.ellipse(x * u, y * u, 2.4 * u, 1.6 * u, .6, 0, 7); g.fill(); }
      break; }
    case 'herb': {
      for (let i = -3; i <= 3; i++) {                   // 莖束
        g.strokeStyle = i % 2 ? '#6d8a52' : '#55703e'; g.lineWidth = 3 * u; g.lineCap = 'round';
        g.beginPath(); g.moveTo(cx + i * 2.4 * u, 90 * u);
        g.quadraticCurveTo(cx + i * 5 * u, 62 * u, cx + i * 8.5 * u, 34 * u); g.stroke(); }
      for (let i = -2; i <= 2; i++) leaf(cx + i * 11 * u, 42 * u, 17 * u, i * .34);
      for (let i = -1; i <= 1; i++) leaf(cx + i * 13 * u, 58 * u, 13 * u, i * .5);
      petal(cx - 15 * u, 30 * u, 7 * u, '#ffffff'); petal(cx + 15 * u, 30 * u, 7 * u, hue);
      petal(cx, 24 * u, 8 * u, '#ffffff');
      g.strokeStyle = '#a87e52'; g.lineWidth = 5.4 * u; g.lineCap = 'round'; // 麻繩綑綁
      for (const y of [74, 79]) { g.beginPath(); g.moveTo(cx - 13 * u, y * u);
        g.quadraticCurveTo(cx, (y + 3) * u, cx + 13 * u, y * u); g.stroke(); }
      for (const sgn of [-1, 1]) { g.beginPath();       // 繩結
        g.ellipse(cx + sgn * 7 * u, 82 * u, 6.4 * u, 3.6 * u, sgn * .55, 0, 7);
        g.fillStyle = '#c49a68'; g.fill(); g.strokeStyle = '#8a6844'; g.lineWidth = 1.1 * u; g.stroke(); }
      g.beginPath(); g.arc(cx, 80 * u, 3 * u, 0, 7); g.fillStyle = '#a87e52'; g.fill(); g.stroke();
      break; }
    case 'vest-petal': drawVest('petal'); break;
    case 'vest-vine': drawVest('vine'); break;
    case 'vest': drawVest('petal'); break;
    case 'boots':
      for (const [dx, dy, back] of [[-16, -4, 1], [10, 2, 0]]) {
        const gr = g.createLinearGradient(cx + (dx - 10) * u, 0, cx + (dx + 24) * u, 0);
        gr.addColorStop(0, shade(hue, back ? .7 : .95));
        gr.addColorStop(.45, shade(hue, back ? .95 : 1.3));
        gr.addColorStop(1, shade(hue, back ? .55 : .75));
        g.beginPath();
        g.moveTo(cx + (dx - 10) * u, (20 + dy) * u); g.lineTo(cx + (dx + 10) * u, (20 + dy) * u);
        g.quadraticCurveTo(cx + (dx + 11) * u, (52 + dy) * u, cx + (dx + 13) * u, (64 + dy) * u);
        g.quadraticCurveTo(cx + (dx + 27) * u, (70 + dy) * u, cx + (dx + 27) * u, (82 + dy) * u);
        g.lineTo(cx + (dx - 10) * u, (82 + dy) * u);
        g.quadraticCurveTo(cx + (dx - 12) * u, (50 + dy) * u, cx + (dx - 10) * u, (20 + dy) * u);
        g.closePath(); g.fillStyle = gr; g.fill();
        g.strokeStyle = shade(hue, .42); g.lineWidth = 1.8 * u; g.stroke();
        // 花邊靴口
        g.fillStyle = back ? '#e8a8bc' : '#ffb7cf';
        g.beginPath(); g.roundRect(cx + (dx - 12) * u, (15 + dy) * u, 24 * u, 10 * u, 5 * u); g.fill();
        g.strokeStyle = '#c46a8a'; g.lineWidth = 1.3 * u; g.stroke();
        for (let i = 0; i < 4; i++) petal(cx + (dx - 7 + i * 5) * u, (20 + dy) * u, 3.2 * u, '#ffffff');
        // 綁帶交叉＋金扣帶
        g.strokeStyle = '#f4e3c2'; g.lineWidth = 2 * u; g.lineCap = 'round';
        for (let i = 0; i < 3; i++) { const y = 34 + dy + i * 9;
          g.beginPath(); g.moveTo(cx + (dx - 6) * u, y * u); g.lineTo(cx + (dx + 6) * u, (y + 6) * u); g.stroke();
          g.beginPath(); g.moveTo(cx + (dx + 6) * u, y * u); g.lineTo(cx + (dx - 6) * u, (y + 6) * u); g.stroke(); }
        g.fillStyle = '#e8b84d'; g.fillRect(cx + (dx - 10) * u, (60 + dy) * u, 22 * u, 5 * u);
        g.strokeStyle = '#b8860b'; g.lineWidth = u; g.strokeRect(cx + (dx - 10) * u, (60 + dy) * u, 22 * u, 5 * u);
        // 鞋頭高光＋厚底
        g.fillStyle = 'rgba(255,255,255,.35)';
        g.beginPath(); g.ellipse(cx + (dx + 18) * u, (74 + dy) * u, 7 * u, 3.4 * u, -.3, 0, 7); g.fill();
        g.fillStyle = '#3d2a16'; g.beginPath();
        g.roundRect(cx + (dx - 11) * u, (82 + dy) * u, 39 * u, 6 * u, 3 * u); g.fill(); }
      break;
    case 'gloves':
      for (const [dx, sgn] of [[-16, -1], [16, 1]]) {
        const gr = g.createLinearGradient(cx + (dx - 13) * u, 0, cx + (dx + 13) * u, 0);
        gr.addColorStop(0, shade(hue, .75)); gr.addColorStop(.45, shade(hue, 1.25));
        gr.addColorStop(1, shade(hue, .65));
        g.fillStyle = gr; g.strokeStyle = shade(hue, .42); g.lineWidth = 1.7 * u;
        for (let i = 0; i < 4; i++) {           // 四指（長短不一）
          const fx = dx - 10.5 + i * 7, fh = [26, 32, 30, 23][i];
          g.beginPath(); g.roundRect(cx + (fx - 3.2) * u, (46 - fh) * u, 6.4 * u, fh * u, 3.2 * u);
          g.fill(); g.stroke(); }
        g.beginPath();                          // 拇指
        g.ellipse(cx + (dx + sgn * 14) * u, 56 * u, 5 * u, 11 * u, sgn * .7, 0, 7);
        g.fill(); g.stroke();
        g.beginPath();                          // 掌身
        g.roundRect(cx + (dx - 13) * u, 42 * u, 26 * u, 32 * u, 9 * u); g.fill(); g.stroke();
        g.fillStyle = 'rgba(255,240,214,.5)';  // 掌心皮革補片＋縫線
        g.beginPath(); g.ellipse(cx + dx * u, 58 * u, 8 * u, 10 * u, 0, 0, 7); g.fill();
        g.setLineDash([3 * u, 2.4 * u]); g.strokeStyle = '#f4e3c2'; g.lineWidth = 1.4 * u;
        g.beginPath(); g.ellipse(cx + dx * u, 58 * u, 8 * u, 10 * u, 0, 0, 7); g.stroke();
        g.setLineDash([]);
        const cg = g.createLinearGradient(0, 72 * u, 0, 88 * u);   // 袖口
        cg.addColorStop(0, '#e8d2ac'); cg.addColorStop(1, '#b89868');
        g.fillStyle = cg; g.beginPath();
        g.roundRect(cx + (dx - 14) * u, 72 * u, 28 * u, 15 * u, 4 * u); g.fill();
        g.strokeStyle = '#8a6c42'; g.lineWidth = 1.5 * u; g.stroke();
        petal(cx + dx * u, 79.5 * u, 4.6 * u, '#ff8fb8'); }
      break;
    case 'scarf': {
      const loop = (y, r, wdt, col) => { g.strokeStyle = col; g.lineWidth = wdt * u; g.lineCap = 'round';
        g.beginPath(); g.arc(cx, y * u, r * u, .15, Math.PI - .15); g.stroke(); };
      loop(40, 25, 15, shade(hue, .72)); loop(40, 25, 11, hue); loop(40, 25, 4, shade(hue, 1.28));
      g.strokeStyle = '#f2c94c'; g.lineWidth = 2.6 * u;  // 金線條紋
      g.beginPath(); g.arc(cx, 40 * u, 25 * u, .45, Math.PI - .45); g.stroke();
      const tail = g.createLinearGradient(cx + 8 * u, 0, cx + 30 * u, 0);  // 垂尾
      tail.addColorStop(0, shade(hue, 1.15)); tail.addColorStop(1, shade(hue, .7));
      g.fillStyle = tail; g.beginPath(); g.moveTo(cx + 12 * u, 52 * u);
      g.quadraticCurveTo(cx + 30 * u, 66 * u, cx + 26 * u, 86 * u); g.lineTo(cx + 10 * u, 84 * u);
      g.quadraticCurveTo(cx + 14 * u, 68 * u, cx + 6 * u, 56 * u); g.closePath(); g.fill();
      g.strokeStyle = shade(hue, .5); g.lineWidth = 1.4 * u; g.stroke();
      g.strokeStyle = '#f2c94c'; g.lineWidth = 2.2 * u;
      g.beginPath(); g.moveTo(cx + 11 * u, 78 * u); g.lineTo(cx + 26 * u, 80 * u); g.stroke();
      g.strokeStyle = shade(hue, .85); g.lineWidth = 2 * u; g.lineCap = 'round'; // 流蘇
      for (let i = 0; i < 5; i++) { g.beginPath();
        g.moveTo(cx + (12 + i * 3.4) * u, 85 * u); g.lineTo(cx + (11 + i * 3.4) * u, 92 * u); g.stroke(); }
      g.beginPath(); g.arc(cx + 16 * u, 54 * u, 6 * u, 0, 7);  // 結
      g.fillStyle = shade(hue, .9); g.fill(); g.strokeStyle = shade(hue, .5); g.stroke();
      petal(cx - 14 * u, 62 * u, 6.4 * u, '#ffb7cf');   // 花別針
      break; }
    case 'charm': {
      for (let i = 0; i <= 12; i++) {           // 金鍊環
        const a = Math.PI * (0.12 + i * 0.0633);
        g.beginPath(); g.arc(cx + Math.cos(a) * 25 * u, 38 * u - Math.sin(a) * 22 * u, 2.4 * u, 0, 7);
        g.strokeStyle = i % 2 ? '#d9a83e' : '#b8860b'; g.lineWidth = 1.6 * u; g.stroke(); }
      const glow = g.createRadialGradient(cx, 66 * u, 4 * u, cx, 66 * u, 30 * u);
      glow.addColorStop(0, hue + '66'); glow.addColorStop(1, hue + '00');
      g.fillStyle = glow; g.beginPath(); g.arc(cx, 66 * u, 30 * u, 0, 7); g.fill();
      const drop = () => { g.beginPath(); g.moveTo(cx, 42 * u);
        g.bezierCurveTo(cx + 17 * u, 60 * u, cx + 15 * u, 76 * u, cx, 88 * u);
        g.bezierCurveTo(cx - 15 * u, 76 * u, cx - 17 * u, 60 * u, cx, 42 * u);
        g.closePath(); };
      drop(); const gr = g.createRadialGradient(cx - 6 * u, 56 * u, 3 * u, cx, 68 * u, 26 * u);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(.45, hue); gr.addColorStop(1, shade(hue, .55));
      g.fillStyle = gr; g.fill();
      g.save(); drop(); g.clip();               // 切面
      g.strokeStyle = 'rgba(255,255,255,.65)'; g.lineWidth = 1.4 * u;
      for (const dx of [-9, 0, 9]) { g.beginPath(); g.moveTo(cx, 42 * u);
        g.quadraticCurveTo(cx + dx * u, 64 * u, cx + dx * .6 * u, 88 * u); g.stroke(); }
      g.beginPath(); g.moveTo(cx - 16 * u, 64 * u);
      g.quadraticCurveTo(cx, 70 * u, cx + 16 * u, 64 * u); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.85)';
      g.beginPath(); g.ellipse(cx - 7 * u, 58 * u, 3.4 * u, 7 * u, .35, 0, 7); g.fill();
      g.restore();
      drop(); g.strokeStyle = '#b8860b'; g.lineWidth = 2.4 * u; g.stroke();
      g.beginPath(); g.arc(cx, 42 * u, 4.4 * u, 0, 7);   // 金鑲座
      g.fillStyle = '#ffd23e'; g.fill(); g.strokeStyle = '#b8860b'; g.lineWidth = 1.4 * u; g.stroke();
      petal(cx, 70 * u, 5.4 * u, 'rgba(255,255,255,.9)'); break; }
    case 'box': {
      petal(cx - 17 * u, 34 * u, 10 * u, hue);          // 箱口探出的花
      petal(cx + 16 * u, 33 * u, 9.5 * u, '#ffffff'); petal(cx, 29 * u, 11 * u, hue);
      leaf(cx - 24 * u, 42 * u, 8 * u, -.8); leaf(cx + 24 * u, 42 * u, 8 * u, .8);
      const wood = g.createLinearGradient(cx - 29 * u, 0, cx + 29 * u, 0);
      wood.addColorStop(0, '#a8744a'); wood.addColorStop(.4, '#d09c66'); wood.addColorStop(1, '#96683e');
      g.fillStyle = wood; g.beginPath(); g.roundRect(cx - 29 * u, 46 * u, 58 * u, 40 * u, 5 * u); g.fill();
      g.strokeStyle = '#6f4a28'; g.lineWidth = 1.7 * u; g.stroke();
      g.strokeStyle = 'rgba(111,74,40,.75)'; g.lineWidth = 1.4 * u;  // 木板縫＋紋
      for (const y of [59, 72]) { g.beginPath(); g.moveTo(cx - 29 * u, y * u);
        g.lineTo(cx + 29 * u, y * u); g.stroke(); }
      g.lineWidth = u; g.strokeStyle = 'rgba(111,74,40,.45)';
      for (const [y, off] of [[52, 3], [66, -4], [79, 2]]) { g.beginPath();
        g.moveTo(cx - 24 * u, y * u); g.quadraticCurveTo(cx, (y + off) * u, cx + 24 * u, y * u); g.stroke(); }
      const lid = g.createLinearGradient(0, 36 * u, 0, 50 * u);
      lid.addColorStop(0, shade(hue, 1.18)); lid.addColorStop(1, shade(hue, .8));
      g.fillStyle = lid; g.beginPath(); g.roundRect(cx - 31 * u, 38 * u, 62 * u, 14 * u, 6 * u); g.fill();
      g.strokeStyle = shade(hue, .55); g.lineWidth = 1.5 * u; g.stroke();
      g.fillStyle = '#e86a8a';                          // 緞帶十字
      g.fillRect(cx - 4 * u, 38 * u, 8 * u, 48 * u);
      g.strokeStyle = '#c44f7a'; g.lineWidth = u; g.strokeRect(cx - 4 * u, 38 * u, 8 * u, 48 * u);
      for (const sgn of [-1, 1]) { g.beginPath();       // 蝴蝶結
        g.ellipse(cx + sgn * 9 * u, 38 * u, 9 * u, 5 * u, sgn * .5, 0, 7);
        g.fillStyle = '#ff8fb8'; g.fill(); g.strokeStyle = '#c44f7a'; g.lineWidth = 1.2 * u; g.stroke(); }
      g.beginPath(); g.arc(cx, 39 * u, 3.8 * u, 0, 7); g.fillStyle = '#e86a8a'; g.fill(); g.stroke();
      g.fillStyle = '#5d4630';                          // 箱角鉚釘
      for (const [x, y] of [[25, 51], [75, 51], [25, 81], [75, 81]]) {
        g.beginPath(); g.arc(x * u, y * u, 1.9 * u, 0, 7); g.fill(); }
      break; }
    default: petal(cx, cy, 26 * u, hue);
  }
  // 星光點綴（固定位置，不閃爍）
  g.fillStyle = 'rgba(232,184,77,.85)';
  for (const [x, y] of [[18, 20], [84, 26], [78, 78], [14, 70]]) {
    g.beginPath(); g.moveTo(x * u, (y - 5) * u); g.lineTo((x + 1.6) * u, y * u);
    g.lineTo(x * u, (y + 5) * u); g.lineTo((x - 1.6) * u, y * u); g.closePath(); g.fill(); }
}

export function createTradeUI(kernel, trade) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const root = document.createElement('div'); root.id = 'trade47';
  root.innerHTML = `<div class="panel" role="dialog" aria-label="交易">
    <header><h2 class="ttl"></h2><span class="keeper"></span><span class="hearts"></span>
    <span class="colbox"></span><button class="close" aria-label="關閉">✕</button></header>
    <div class="tabs"><button data-t="buy">購買</button><button data-t="sell">賣出素材</button>
    <button data-t="bag">背包・防具</button></div>
    <div class="body"><div class="list"></div><div class="prev"></div></div>
    <div class="msg"></div></div>`;
  document.body.appendChild(root);
  const $ = s => root.querySelector(s);
  let shop = null, npc = null, tab = 'buy', sel = null, qty = 1, msg = '';
  const affinity = () => npc ? trade.affinityOf(npc.id) : 0;

  function rows() {
    if (tab === 'buy') return shop.items.map(id => ({ id, def: ITEMS[id], mat: false }));
    if (tab === 'sell') return Object.keys(MATERIALS)
      .filter(id => trade.state.materials[id] > 0 && (!shop.buys.length || shop.buys.includes(id)))
      .map(id => ({ id, def: MATERIALS[id], mat: true }));
    const owned = Object.keys(trade.state.items).filter(id => trade.state.items[id] > 0);
    const armor = Object.keys(ITEMS).filter(id => ITEMS[id].kind === 'armor' && trade.state.armorOwned.includes(id));
    return [...new Set([...owned, ...armor])].map(id => ({ id, def: ITEMS[id], mat: false }));
  }
  function render() {
    if (!shop) return;
    const a = affinity(), tier = affinityTier(a);
    $('.ttl').textContent = shop.name;
    $('.keeper').textContent = npc ? `${npc.name}・${AFFINITY.tierNames[tier]}（親密度 ${a}）` : shop.keeper;
    $('.hearts').textContent = '♥'.repeat(tier + 1) + '♡'.repeat(4 - tier);
    $('.colbox').textContent = `Col ${kernel.player.col.toLocaleString()}`;
    root.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
    const list = rows();
    if (!list.some(r => r.id === sel)) { sel = list[0]?.id || null; qty = 1; }
    $('.list').innerHTML = list.length ? '' :
      `<div style="padding:18px;color:#8a5a70">${tab === 'sell' ? '沒有這間店收購的素材。去野外打怪/採集再來吧。' : '背包是空的。'}</div>`;
    for (const r of list) {
      const b = document.createElement('button');
      b.className = 'row' + (r.id === sel ? ' sel' : '');
      let priceHtml = '', sub = r.def.desc;
      if (tab === 'buy') { const p = priceFor(r.def, a, trade.haggleOff);
        priceHtml = (p.off ? `<s>${p.base.toLocaleString()}</s>` : '') + p.final.toLocaleString() + ' Col';
        sub = `${r.def.nights} 晚・${r.def.kind === 'armor' ? ARMOR_SLOTS[r.def.slot] + '防具 防禦+' + r.def.def : r.def.desc}`; }
      else if (tab === 'sell') { priceHtml = sellPriceOf(r.id).toLocaleString() + ' Col';
        sub = `持有 ${trade.state.materials[r.id]}・收購價`; }
      else { const n = trade.state.items[r.id] || 0;
        const eq = r.def.kind === 'armor' && trade.state.equipped[r.def.slot] === r.id;
        priceHtml = eq ? '裝備中' : (n ? '×' + n : '已持有');
        sub = r.def.kind === 'armor' ? `${ARMOR_SLOTS[r.def.slot]}防具 防禦+${r.def.def}` : r.def.desc; }
      b.innerHTML = `<img alt="" src="${itemIconURL(r.def.icon, r.def.hue, 96)}">
        <span><span class="iname">${r.def.name}</span><br><span class="sub">${sub}</span></span>
        <span class="pr">${priceHtml}</span>`;
      b.onclick = () => { sel = r.id; qty = 1; render(); };
      $('.list').appendChild(b);
    }
    renderPrev(list.find(r => r.id === sel));
    $('.msg').textContent = msg;
  }
  function renderPrev(r) {
    const prev = $('.prev');
    if (!r) { prev.innerHTML = '<div class="desc">選擇左側商品查看預覽。</div>'; return; }
    const a = affinity();
    const maxQty = tab === 'sell' ? trade.state.materials[r.id] : tab === 'buy' ? 99 : (trade.state.items[r.id] || 1);
    qty = Math.max(1, Math.min(qty, Math.max(1, maxQty)));
    let priceLine = '', actLabel = '', actDisabled = false;
    if (tab === 'buy') { const p = priceFor(r.def, a, trade.haggleOff);
      priceLine = `單價 ${p.final.toLocaleString()} Col（${r.def.nights} 晚${p.off ? `，已折 ${(p.off * 100).toFixed(0)}%` : ''}）× ${qty} ＝ <b>${(p.final * qty).toLocaleString()} Col</b>`;
      actLabel = '購買'; actDisabled = kernel.player.col < p.final * qty; }
    else if (tab === 'sell') { const p = sellPriceOf(r.id);
      priceLine = `收購 ${p.toLocaleString()} Col × ${qty} ＝ <b>${(p * qty).toLocaleString()} Col</b>`;
      actLabel = '賣出'; }
    else if (r.def.kind === 'armor') {
      const eq = trade.state.equipped[r.def.slot] === r.id;
      priceLine = `${ARMOR_SLOTS[r.def.slot]}防具・防禦 +${r.def.def}（總減傷 ${(defToMitigation(trade.totalDef()) * 100).toFixed(1)}%）・裝備後外觀上身`;
      actLabel = eq ? '卸下' : '裝備'; }
    else { const eff = [r.def.heal && `HP+${r.def.heal}`, r.def.buff && `劍技 ${r.def.buff}秒`,
        r.def.stealth && `感知縮短 ${r.def.stealth}秒`, r.def.gather && `採集+1 ×${r.def.gather}次`,
        r.def.dye && '防具染色上身', r.def.openCrate && '拆出隨機素材',
        r.def.equipScarf && (trade.state.scarfOn ? '使魔圍著（點取下）' : '替使魔圍上')]
        .filter(Boolean).join('・');
      priceLine = `持有 ${trade.state.items[r.id] || 0} 個${eff ? '・' + eff : ''}`
        + (trade.state.gatherCharges ? `（採集加成剩 ${trade.state.gatherCharges} 次）` : '');
      actLabel = r.def.equipScarf ? (trade.state.scarfOn ? '取下' : '圍上') : '使用'; }
    prev.innerHTML = `<canvas width="440" height="352"></canvas>
      <div style="font-weight:800;font-size:17px">${r.def.name}</div>
      <div class="desc">${r.def.desc}</div><div class="desc">${priceLine}</div>
      ${tab !== 'bag' ? `<div class="qty"><button data-q="-1">−</button><b>數量 ${qty}</b><button data-q="1">＋</button></div>` : ''}
      <button class="act" ${actDisabled ? 'disabled' : ''}>${actLabel}</button>
      ${tab === 'buy' && npc ? `<button class="ghost haggle">殺價看看（親密度越高越容易）</button>` : ''}`;
    const cv = prev.querySelector('canvas'), g = cv.getContext('2d');
    const img = new Image();
    img.onload = () => { g.drawImage(img, 72, 8, 296, 296);
      g.fillStyle = 'rgba(58,36,48,.75)'; g.font = '700 17px sans-serif'; g.textAlign = 'center';
      g.fillText(r.def.name, 220, 336); };
    img.src = itemIconURL(r.def.icon, r.def.hue, 352);
    prev.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { qty += +b.dataset.q; render(); });
    prev.querySelector('.act').onclick = () => { msg = trade.act(tab, r.id, qty, shop, npc) || ''; render(); };
    const hg = prev.querySelector('.haggle');
    if (hg) hg.onclick = () => { msg = trade.tryHaggle(npc) || ''; render(); };
  }
  root.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { tab = b.dataset.t; sel = null; qty = 1; render(); });
  $('.close').onclick = () => close();
  root.addEventListener('pointerdown', e => { if (e.target === root) close(); });
  addEventListener('keydown', e => { if (e.code === 'Escape' && root.classList.contains('open')) close(); });
  function open(s, n) { if (npc && npc !== n) npc.talking = false;
    shop = s; npc = n || null; tab = 'buy'; sel = null; qty = 1; msg = '';
    trade.haggleOff = 0; if (npc) npc.talking = true; /* 店主交易中不被作息帶走（晝夜切換也不走） */
    root.classList.add('open'); kernel.tradeOpen = true; render(); }
  function close() { root.classList.remove('open'); kernel.tradeOpen = false; shop = null;
    trade.haggleOff = 0; if (npc) npc.talking = false; npc = null; } /* 殺價折扣/店主狀態不殘留到下一間店 */
  return { open, close, render, get isOpen() { return root.classList.contains('open'); } };
}
