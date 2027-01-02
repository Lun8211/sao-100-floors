/**
 * 第 55 層 格朗札姆 — 交易介面（2026-12-30）
 * 職責：商人「閒聊/看看商品」選擇、買賣面板（買入/賣出/持有）、
 *       商品預覽（程序化 Canvas 圖示＋屬性條＋效果/賣回價）、數量選擇、
 *       親密度/殺價顯示、成交金幣飛入動畫。樣式在 css/trade.css。
 * 效能：預覽用 2D Canvas 圖示（非 WebGL），面板開啟不新增 draw call；
 *       圖示以 icon+hue 快取 dataURL，列表重繪不重畫。
 * 授權：圖示全部程序化繪製，無外部素材。
 * 依賴（kernel 共享）：expState, P, toast, SFX, tradePriceFor,
 *   tradeAffinityOf, tradeHaggleOf, buyGoods, buyArmor, equipArmor,
 *   sellMaterial, sellBack, useGoods, weaponCatalog, weaponOwned,
 *   currentWeapon, buyWeapon, equipWeapon, armorStats
 * 匯出（kernel 共享）：tradeUI {open, choice, close, panelOpen}
 */

import {
  ECO55, GOODS55, goodsById, ARMORS55, armorById, ARMOR_SLOT_LABEL,
  MATERIAL_PRICES55, MATERIAL_ICON, TRADERS55, sellBackPrice, materialPrice,
  weaponSellBackPrice, materialSellPlan, affinityDiscount,
} from "../systems/economy-config.js";

let kernel;
let rootEl, panelEl, choiceEl;
let cur = null;   // {npc, tab, selected:{kind,id}, qty}
const iconCache = {};

function el(tag, cls, text){
  const e = document.createElement(tag);
  if(cls) e.className = cls;
  if(text != null) e.textContent = text;
  return e;
}
function btn(label, fn, cls){
  const b = el("button", "trBtn" + (cls ? " " + cls : ""), label);
  b.type = "button";
  b.addEventListener("click", e => {
    e.stopPropagation(); b.blur();
    kernel.sfx?.("chime");
    fn();
  });
  return b;
}

/* ── 程序化圖示（Canvas 2D，128px，依 kind 畫輪廓＋高光）── */
function drawIcon(g, icon, hue){
  const S = 128, cx = 64, cy = 66;
  const grad = g.createRadialGradient(cx - 18, cy - 24, 8, cx, cy, 62);
  grad.addColorStop(0, "rgba(255,255,255,.28)");
  grad.addColorStop(.45, "rgba(255,255,255,.05)");
  grad.addColorStop(1, "rgba(0,0,0,.28)");
  g.fillStyle = grad;
  g.beginPath(); g.arc(cx, cy, 58, 0, 7); g.fill();
  g.strokeStyle = "rgba(216,201,164,.55)"; g.lineWidth = 2;
  g.beginPath(); g.arc(cx, cy, 58, 0, 7); g.stroke();
  g.fillStyle = hue; g.strokeStyle = hue; g.lineCap = "round"; g.lineJoin = "round";
  const dark = "rgba(20,16,10,.55)", light = "rgba(255,255,255,.75)";
  const poly = pts => {
    g.beginPath();
    pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]));
    g.closePath(); g.fill();
  };

  /* 防具美化（2026-12-31 Jimmy：太醜重做）：分材質多層繪製——
     布裹/皮甲/鐵胸/鱗鎧/斗篷各自輪廓、陰影漸層、扣具鉚釘與高光。 */
  const shade = (hex, f) => {
    const n = parseInt(hex.slice(1), 16);
    const c = v => Math.max(0, Math.min(255, Math.round(v * f)));
    return "rgb(" + c(n >> 16) + "," + c((n >> 8) & 255) + "," + c(n & 255) + ")";
  };
  const torso = (wTop, wBot, yTop, yBot) => { g.beginPath();
    g.moveTo(cx - 13, yTop);
    g.quadraticCurveTo(cx, yTop + 11, cx + 13, yTop);
    g.quadraticCurveTo(cx + wTop, yTop + 5, cx + wTop + 3, yTop + 20);
    g.quadraticCurveTo(cx + wTop - 6, yTop + 34, cx + wBot - 4, (yTop + yBot) / 2);
    g.quadraticCurveTo(cx + wBot, yBot - 8, cx + wBot - 2, yBot);
    g.quadraticCurveTo(cx, yBot + 5, cx - wBot + 2, yBot);
    g.quadraticCurveTo(cx - wBot, yBot - 8, cx - wBot + 4, (yTop + yBot) / 2);
    g.quadraticCurveTo(cx - wTop + 6, yTop + 34, cx - wTop - 3, yTop + 20);
    g.quadraticCurveTo(cx - wTop, yTop + 5, cx - 13, yTop);
    g.closePath(); };
  const fillGrad = (x0, x1, stops) => {
    const gr = g.createLinearGradient(x0, 0, x1, 0);
    stops.forEach(s => gr.addColorStop(s[0], s[1]));
    g.fillStyle = gr; g.fill(); };
  const rivets = pts => pts.forEach(pt => {
    g.beginPath(); g.arc(pt[0], pt[1], 2.3, 0, 7);
    g.fillStyle = "#e8d9a8"; g.fill();
    g.strokeStyle = "rgba(60,44,18,.8)"; g.lineWidth = 1; g.stroke();
    g.beginPath(); g.arc(pt[0] - .8, pt[1] - .8, .9, 0, 7);
    g.fillStyle = "rgba(255,255,255,.9)"; g.fill(); });
  const drawArmorBody = kind => {
    if (kind === "cloak") {                    // 斗篷：兜帽＋垂褶＋金扣
      g.beginPath();
      g.moveTo(cx, 24);
      g.quadraticCurveTo(cx + 30, 30, cx + 34, 58);
      g.quadraticCurveTo(cx + 38, 88, cx + 30, 104);
      g.quadraticCurveTo(cx, 96, cx - 30, 104);
      g.quadraticCurveTo(cx - 38, 88, cx - 34, 58);
      g.quadraticCurveTo(cx - 30, 30, cx, 24);
      g.closePath();
      fillGrad(cx - 36, cx + 36, [[0, shade(hue, .62)], [.4, shade(hue, 1.18)], [.65, hue], [1, shade(hue, .55)]]);
      g.strokeStyle = shade(hue, .4); g.lineWidth = 2; g.stroke();
      g.save(); g.clip();
      g.strokeStyle = shade(hue, .55); g.lineWidth = 3; g.lineCap = "round";
      [-20, -9, 3, 15, 25].forEach((dx, i) => { g.beginPath();
        g.moveTo(cx + dx * .5, 46);
        g.quadraticCurveTo(cx + dx, 74, cx + dx * 1.15, 104);
        g.strokeStyle = shade(hue, i % 2 ? .6 : 1.25); g.stroke(); });
      g.restore();
      g.beginPath(); g.ellipse(cx, 40, 17, 14, 0, 0, 7);       // 兜帽內側
      g.fillStyle = shade(hue, .45); g.fill();
      g.strokeStyle = "#e8ddc4"; g.lineWidth = 4; g.stroke();   // 毛邊
      g.beginPath(); g.ellipse(cx, 41, 11, 9, 0, 0, 7);
      g.fillStyle = "rgba(16,12,8,.85)"; g.fill();
      g.beginPath(); g.arc(cx, 58, 6, 0, 7);                    // 金扣＋鍊
      g.fillStyle = "#ffd75e"; g.fill();
      g.strokeStyle = "#9a7418"; g.lineWidth = 1.6; g.stroke();
      g.strokeStyle = "#d9b84a"; g.lineWidth = 2;
      g.beginPath(); g.moveTo(cx - 18, 52); g.quadraticCurveTo(cx, 62, cx + 18, 52); g.stroke();
      return;
    }
    torso(27, 25, 30, 102);
    fillGrad(cx - 30, cx + 30, [[0, shade(hue, .66)], [.36, shade(hue, 1.22)], [.62, hue], [1, shade(hue, .58)]]);
    g.save(); torso(27, 25, 30, 102); g.clip();
    if (kind === "cloth") {                    // 布裹：斜纏布帶＋縫線＋結
      g.lineWidth = 11; g.lineCap = "round";
      for (let i = 0; i < 6; i++) {
        g.strokeStyle = shade(hue, i % 2 ? .88 : 1.14);
        g.beginPath(); g.moveTo(cx - 32, 44 + i * 12);
        g.quadraticCurveTo(cx, 52 + i * 12, cx + 32, 40 + i * 12); g.stroke(); }
      g.setLineDash([4, 3]); g.strokeStyle = "rgba(90,72,44,.75)"; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(cx, 40); g.lineTo(cx, 100); g.stroke(); g.setLineDash([]);
    } else if (kind === "leather") {           // 皮甲：胸片＋皮帶扣＋鉚釘
      g.strokeStyle = shade(hue, .5); g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(cx, 42); g.lineTo(cx, 100); g.stroke();
      [58, 74, 90].forEach(y => { g.beginPath();
        g.moveTo(cx - 27, y); g.quadraticCurveTo(cx, y + 6, cx + 27, y); g.stroke(); });
      g.fillStyle = "rgba(255,235,200,.16)";
      g.beginPath(); g.ellipse(cx - 13, 56, 9, 15, .25, 0, 7); g.fill();
      g.beginPath(); g.ellipse(cx + 13, 56, 9, 15, -.25, 0, 7); g.fill();
    } else if (kind === "iron") {              // 鐵胸：胸肌弧＋中脊＋裙甲片
      g.fillStyle = "rgba(255,255,255,.28)";
      g.beginPath(); g.ellipse(cx - 13, 55, 10, 16, .3, 0, 7); g.fill();
      g.beginPath(); g.ellipse(cx + 13, 55, 10, 16, -.3, 0, 7); g.fill();
      g.strokeStyle = shade(hue, .48); g.lineWidth = 3;
      g.beginPath(); g.moveTo(cx, 42); g.quadraticCurveTo(cx + 2, 68, cx, 88); g.stroke();
      g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(cx - 3, 44); g.quadraticCurveTo(cx - 1, 68, cx - 3, 86); g.stroke();
      for (let r = 0; r < 3; r++) {             // fauld 裙甲三片
        g.beginPath();
        g.moveTo(cx - 25 + r * 2, 86 + r * 7);
        g.quadraticCurveTo(cx, 94 + r * 7, cx + 25 - r * 2, 86 + r * 7);
        g.lineTo(cx + 23 - r * 2, 93 + r * 7);
        g.quadraticCurveTo(cx, 101 + r * 7, cx - 23 + r * 2, 93 + r * 7);
        g.closePath();
        g.fillStyle = shade(hue, 1.05 - r * .14); g.fill();
        g.strokeStyle = shade(hue, .45); g.lineWidth = 1.6; g.stroke(); }
    } else {                                   // 鱗鎧：交錯鱗片
      for (let r = 0; r < 6; r++) for (let i = -3; i <= 3; i++) {
        const x = cx + i * 11 + (r % 2) * 5.5, y = 46 + r * 10;
        g.beginPath(); g.arc(x, y, 7.2, 0, Math.PI);
        g.fillStyle = shade(hue, (r + i) % 2 ? 1.16 : .9); g.fill();
        g.strokeStyle = shade(hue, .42); g.lineWidth = 1.4; g.stroke();
        g.beginPath(); g.arc(x - 2, y + 1.6, 3.8, .15, Math.PI * .8);
        g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 1.4; g.stroke(); }
    }
    g.fillStyle = "rgba(255,255,255,.14)";     // 左高光
    g.beginPath(); g.ellipse(cx - 15, 64, 6, 30, .1, 0, 7); g.fill();
    g.restore();
    torso(27, 25, 30, 102);
    g.strokeStyle = shade(hue, .38); g.lineWidth = 2.2; g.stroke();
    // 肩甲＋領口滾邊
    [-1, 1].forEach(sgn => {
      g.beginPath(); g.ellipse(cx + sgn * 26, 42, 10, 7.5, sgn * .55, 0, 7);
      g.fillStyle = shade(hue, 1.28); g.fill();
      g.strokeStyle = shade(hue, .42); g.lineWidth = 1.6; g.stroke();
      g.beginPath(); g.ellipse(cx + sgn * 26, 44, 10, 7.5, sgn * .55, .2, Math.PI - .2);
      g.strokeStyle = shade(hue, .6); g.stroke(); });
    g.beginPath(); g.moveTo(cx - 13, 30);
    g.quadraticCurveTo(cx, 41, cx + 13, 30);
    g.strokeStyle = kind === "iron" || kind === "scale" ? "#d9b84a" : shade(hue, .5);
    g.lineWidth = 3.4; g.stroke();
    if (kind === "leather" || kind === "cloth") {   // 腰帶＋金扣/布結
      g.fillStyle = kind === "leather" ? "#4a2f18" : shade(hue, .7);
      g.fillRect(cx - 25, 88, 50, 8);
      g.strokeStyle = "rgba(30,20,10,.7)"; g.lineWidth = 1.2;
      g.strokeRect(cx - 25, 88, 50, 8);
      if (kind === "leather") {
        g.fillStyle = "#ffd75e"; g.beginPath(); g.roundRect(cx - 7, 88.8, 14, 6.4, 2); g.fill();
        g.strokeStyle = "#9a7418"; g.stroke();
        rivets([[cx - 20, 92], [cx + 20, 92], [cx - 18, 52], [cx + 18, 52]]);
      } else {
        g.beginPath(); g.ellipse(cx + 8, 92, 6, 4.4, .5, 0, 7);
        g.fillStyle = shade(hue, 1.2); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(cx + 10, 95); g.quadraticCurveTo(cx + 16, 102, cx + 13, 108);
        g.strokeStyle = shade(hue, .8); g.lineWidth = 4; g.lineCap = "round"; g.stroke(); }
    }
    if (kind === "iron") rivets([[cx - 19, 48], [cx + 19, 48], [cx - 21, 80], [cx + 21, 80], [cx, 46]]);
    if (kind === "scale") rivets([[cx - 20, 44], [cx + 20, 44]]);
  };
  /* 武器/雜貨美化（2026-12-31 比照防具重繪）：分種類輪廓、材質漸層、
     纏繩/木紋/刻紋/鉚釘/寶石與落地陰影，不再共用一把通用劍與扁平色塊。 */
  const groundShadow = (w, y) => {
    g.beginPath(); g.ellipse(cx, y || 106, w || 34, 7, 0, 0, 7);
    g.fillStyle = "rgba(0,0,0,.35)"; g.fill(); };
  const steelGrad = (x0, x1) => {
    const gr = g.createLinearGradient(x0, 0, x1, 0);
    gr.addColorStop(0, "#8d9aa6"); gr.addColorStop(.38, "#eef4f8");
    gr.addColorStop(.55, "#aebcc6"); gr.addColorStop(.75, "#e6eef4");
    gr.addColorStop(1, "#7e8e9a"); return gr; };
  const gemAt = (x, y, r, col) => {
    g.beginPath();
    g.moveTo(x, y - r); g.lineTo(x + r * .72, y); g.lineTo(x, y + r);
    g.lineTo(x - r * .72, y); g.closePath();
    g.fillStyle = col; g.fill();
    g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 1.2; g.stroke();
    g.beginPath(); g.moveTo(x, y - r); g.lineTo(x, y + r);
    g.strokeStyle = "rgba(255,255,255,.55)"; g.stroke();
    g.beginPath(); g.arc(x - r * .25, y - r * .35, r * .18, 0, 7);
    g.fillStyle = "rgba(255,255,255,.95)"; g.fill(); };
  const wrapGrip = (x, y, w, h, base, line) => {
    g.fillStyle = base; g.beginPath(); g.roundRect(x - w / 2, y, w, h, 4); g.fill();
    g.save(); g.beginPath(); g.roundRect(x - w / 2, y, w, h, 4); g.clip();
    g.strokeStyle = line; g.lineWidth = 2.4; g.lineCap = "round";
    for (let i = -2; i < 7; i++) {
      g.beginPath(); g.moveTo(x - w / 2 - 2, y + i * 7);
      g.lineTo(x + w / 2 + 2, y + i * 7 + 9); g.stroke();
      g.beginPath(); g.moveTo(x + w / 2 + 2, y + i * 7);
      g.lineTo(x - w / 2 - 2, y + i * 7 + 9); g.stroke(); }
    g.restore();
    g.strokeStyle = "rgba(20,14,8,.7)"; g.lineWidth = 1.4;
    g.beginPath(); g.roundRect(x - w / 2, y, w, h, 4); g.stroke(); };
  const drawWeapon = kind => {
    groundShadow(38, 108);
    g.save(); g.translate(cx, cy + 2); g.rotate(kind === "spear" ? .62 : .72);
    if (kind === "spear") {                    // 長槍：木柄紋＋葉形槍尖＋紅纓
      const wg = g.createLinearGradient(-6, 0, 6, 0);
      wg.addColorStop(0, "#5d4026"); wg.addColorStop(.45, "#9a7448");
      wg.addColorStop(1, "#4a3018");
      g.fillStyle = wg; g.beginPath(); g.roundRect(-4.5, -34, 9, 92, 4); g.fill();
      g.strokeStyle = "rgba(58,38,18,.65)"; g.lineWidth = 1.3;
      [-2, 1.5].forEach(x => { g.beginPath(); g.moveTo(x, -30);
        g.quadraticCurveTo(x + 2, 10, x - 1, 54); g.stroke(); });
      wrapGrip(0, 14, 13, 30, "#5a4028", "#38260f");       // 握持纏繩
      g.fillStyle = "#b07a3e";                              // 銅套筒＋鉚釘
      g.beginPath(); g.roundRect(-7, -46, 14, 15, 3); g.fill();
      rivets([[-3.5, -38], [3.5, -38]]);
      g.strokeStyle = "#a62b34"; g.lineWidth = 2.6; g.lineCap = "round";
      for (let i = -3; i <= 3; i++) {                       // 紅纓垂絲
        g.beginPath(); g.moveTo(i * 2.2, -30);
        g.quadraticCurveTo(i * 4.4, -14, i * 5.2, -2); g.stroke(); }
      g.beginPath();                                        // 葉形槍尖
      g.moveTo(0, -82); g.quadraticCurveTo(10, -62, 6.5, -45);
      g.lineTo(-6.5, -45); g.quadraticCurveTo(-10, -62, 0, -82);
      g.closePath(); g.fillStyle = steelGrad(-10, 10); g.fill();
      g.strokeStyle = "#5d6a76"; g.lineWidth = 1.6; g.stroke();
      g.beginPath(); g.moveTo(0, -78); g.lineTo(0, -46);
      g.strokeStyle = "rgba(90,104,118,.8)"; g.lineWidth = 2; g.stroke();
      g.beginPath(); g.moveTo(-4, -66); g.quadraticCurveTo(-6, -56, -4.5, -47);
      g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 1.8; g.stroke();
      g.beginPath();                                        // 尾鐏
      g.moveTo(-6, 58); g.lineTo(6, 58); g.lineTo(0, 74); g.closePath();
      g.fillStyle = "#b07a3e"; g.fill(); g.strokeStyle = "#6e4a1e"; g.stroke();
      gemAt(0, 52, 6, hue);
    } else {
      const wide = kind === "greatsword" ? 15 : kind === "dagger" ? 9.5 : 8;
      const len = kind === "greatsword" ? 74 : kind === "dagger" ? 46 : 68;
      const gy = kind === "dagger" ? 2 : -6;                // 護手 y
      g.beginPath();                                        // 刃身
      g.moveTo(-wide, gy); g.lineTo(-wide * .82, gy - len * .78);
      g.quadraticCurveTo(-wide * .55, gy - len * .94, 0, gy - len);
      g.quadraticCurveTo(wide * .55, gy - len * .94, wide * .82, gy - len * .78);
      g.lineTo(wide, gy); g.closePath();
      g.fillStyle = steelGrad(-wide, wide); g.fill();
      g.strokeStyle = "#5d6a76"; g.lineWidth = 1.7; g.stroke();
      g.save(); g.clip();
      g.strokeStyle = "rgba(90,104,118,.75)"; g.lineWidth = kind === "greatsword" ? 5 : 3;
      g.beginPath(); g.moveTo(0, gy - 4); g.lineTo(0, gy - len * .86); g.stroke();
      if (kind === "greatsword") {                          // 銅脊＋鉚釘
        g.fillStyle = "#b07a3e"; g.fillRect(-3.4, gy - len * .82, 6.8, len * .8);
        g.fillStyle = "rgba(255,235,200,.5)"; g.fillRect(-3.4, gy - len * .82, 2, len * .8); }
      g.strokeStyle = shade(hue, .75); g.lineWidth = 1.6;   // 刻紋菱形
      for (let i = 0; i < (kind === "dagger" ? 3 : 5); i++) {
        const y = gy - 12 - i * (len / 6.2), r = kind === "greatsword" ? 4.6 : 3.4;
        g.beginPath(); g.moveTo(0, y - r); g.lineTo(r * .8, y);
        g.lineTo(0, y + r); g.lineTo(-r * .8, y); g.closePath(); g.stroke(); }
      g.strokeStyle = "rgba(255,255,255,.95)"; g.lineWidth = 2;  // 刃口亮邊
      g.beginPath(); g.moveTo(-wide + 1.6, gy - 2);
      g.lineTo(-wide * .8, gy - len * .76); g.stroke();
      g.beginPath(); g.moveTo(wide - 1.6, gy - 2);
      g.lineTo(wide * .8, gy - len * .76); g.stroke();
      g.restore();
      if (kind === "greatsword")
        rivets([[0, gy - 14], [0, gy - 30], [0, gy - 46]]);
      if (kind === "dagger") {                              // 杯型護手
        g.beginPath(); g.ellipse(0, gy + 4, 24, 9, 0, 0, Math.PI);
        g.closePath();
        const cg = g.createLinearGradient(-24, 0, 24, 0);
        cg.addColorStop(0, "#8a5f24"); cg.addColorStop(.5, "#ffd75e");
        cg.addColorStop(1, "#8a5f24");
        g.fillStyle = cg; g.fill();
        g.strokeStyle = "#6e4a1e"; g.lineWidth = 1.6; g.stroke();
        gemAt(-24, gy + 3, 5, hue); gemAt(24, gy + 3, 5, hue);
      } else {                                              // 橫護手＋端珠
        const hw = kind === "greatsword" ? 31 : 25;
        const cg = g.createLinearGradient(-hw, 0, hw, 0);
        cg.addColorStop(0, "#8a5f24"); cg.addColorStop(.5, "#e8c268");
        cg.addColorStop(1, "#8a5f24");
        g.fillStyle = cg;
        g.beginPath(); g.roundRect(-hw, gy, hw * 2, 8.5, 4); g.fill();
        g.strokeStyle = "#6e4a1e"; g.lineWidth = 1.6; g.stroke();
        [-1, 1].forEach(s => {
          g.beginPath(); g.arc(s * hw, gy + 4.2, 6.4, 0, 7);
          g.fillStyle = "#c9973f"; g.fill(); g.stroke();
          gemAt(s * hw, gy + 4.2, 3.8, hue); });
        gemAt(0, gy + 4.2, 6, hue);
      }
      const gripH = kind === "greatsword" ? 30 : kind === "dagger" ? 22 : 26;
      wrapGrip(0, gy + 9, kind === "greatsword" ? 14 : 11.5, gripH,
        kind === "dagger" ? "#1e4a3c" : "#5e1c22",
        kind === "dagger" ? "#123028" : "#380e12");
      if (kind === "greatsword") {                          // 門閂柄頭方塊
        g.fillStyle = "#b07a3e";
        g.beginPath(); g.roundRect(-13, gy + 9 + gripH, 26, 17, 4); g.fill();
        g.strokeStyle = "#6e4a1e"; g.lineWidth = 1.8; g.stroke();
        gemAt(0, gy + 17.5 + gripH, 7.5, hue);
        rivets([[-9, gy + 13 + gripH], [9, gy + 13 + gripH],
          [-9, gy + 22 + gripH], [9, gy + 22 + gripH]]);
      } else {
        g.beginPath(); g.arc(0, gy + 15 + gripH, 8.5, 0, 7);
        g.fillStyle = "#c9973f"; g.fill();
        g.strokeStyle = "#6e4a1e"; g.lineWidth = 1.6; g.stroke();
        gemAt(0, gy + 15 + gripH, 7, hue);
      }
    }
    g.restore();
  };
  const sparkle = (x, y, r, col) => {
    g.strokeStyle = col || "rgba(255,255,255,.95)"; g.lineWidth = 2;
    g.lineCap = "round";
    g.beginPath(); g.moveTo(x - r, y); g.lineTo(x + r, y);
    g.moveTo(x, y - r); g.lineTo(x, y + r); g.stroke(); };
  const drawGoods = kind => {
    groundShadow(36, 107);
    if (kind === "ration") {                   // 乾糧：葉包＋麻繩＋松脂光澤
      g.save(); g.translate(cx, cy + 4); g.rotate(-.16);
      const bg = g.createLinearGradient(-36, 0, 36, 0);
      bg.addColorStop(0, shade(hue, .62)); bg.addColorStop(.42, shade(hue, 1.22));
      bg.addColorStop(1, shade(hue, .58));
      g.beginPath(); g.roundRect(-37, -19, 74, 40, 13);
      g.fillStyle = bg; g.fill();
      g.strokeStyle = shade(hue, .4); g.lineWidth = 2.2; g.stroke();
      g.save(); g.beginPath(); g.roundRect(-37, -19, 74, 40, 13); g.clip();
      g.strokeStyle = "rgba(90,58,24,.5)"; g.lineWidth = 2;
      [-12, 0, 12].forEach(y => { g.beginPath(); g.moveTo(-37, y);
        g.quadraticCurveTo(0, y + 5, 37, y); g.stroke(); });
      g.fillStyle = "rgba(255,240,210,.35)";
      g.beginPath(); g.ellipse(-14, -10, 17, 6, -.2, 0, 7); g.fill();
      g.restore();
      g.strokeStyle = "#6e4a26"; g.lineWidth = 4.4; g.lineCap = "round";
      [-19, 19].forEach(x => { g.beginPath(); g.moveTo(x, -20); g.lineTo(x, 22); g.stroke(); });
      g.strokeStyle = "#a87f4c"; g.lineWidth = 1.6;
      [-19, 19].forEach(x => { g.beginPath(); g.moveTo(x - 1.4, -20); g.lineTo(x - 1.4, 22); g.stroke(); });
      g.beginPath(); g.ellipse(0, -21, 8, 5, .4, 0, 7);      // 繩結
      g.strokeStyle = "#6e4a26"; g.lineWidth = 3.4; g.stroke();
      g.beginPath(); g.moveTo(4, -23); g.quadraticCurveTo(14, -30, 18, -24); g.stroke();
      g.restore();
    } else if (kind === "fodder") {            // 草料捆：草絲＋綁繩
      g.save(); g.translate(cx, cy + 4); g.rotate(-.1);
      const bg = g.createLinearGradient(-36, 0, 36, 0);
      bg.addColorStop(0, shade(hue, .6)); bg.addColorStop(.45, shade(hue, 1.18));
      bg.addColorStop(1, shade(hue, .55));
      g.beginPath(); g.roundRect(-38, -20, 76, 42, 12);
      g.fillStyle = bg; g.fill();
      g.strokeStyle = shade(hue, .38); g.lineWidth = 2.2; g.stroke();
      g.save(); g.beginPath(); g.roundRect(-38, -20, 76, 42, 12); g.clip();
      for (let i = 0; i < 26; i++) {
        const x = -36 + (i * 29) % 72, y = -16 + (i * 13) % 34;
        g.strokeStyle = i % 3 ? "rgba(46,84,32,.55)" : "rgba(230,255,190,.6)";
        g.lineWidth = 1.7; g.lineCap = "round";
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + 13, y + 4); g.stroke(); }
      g.restore();
      g.strokeStyle = "#7a5a30"; g.lineWidth = 4.6;
      [-20, 20].forEach(x => { g.beginPath(); g.moveTo(x, -21); g.lineTo(x, 23); g.stroke(); });
      g.restore();
    } else if (kind === "flask") {             // 甜水瓶：玻璃＋液面＋氣泡＋軟木塞
      g.beginPath();
      g.moveTo(cx - 9, 36); g.lineTo(cx + 9, 36); g.lineTo(cx + 10, 50);
      g.quadraticCurveTo(cx + 30, 62, cx + 30, 82);
      g.quadraticCurveTo(cx + 30, 102, cx + 12, 102);
      g.lineTo(cx - 12, 102);
      g.quadraticCurveTo(cx - 30, 102, cx - 30, 82);
      g.quadraticCurveTo(cx - 30, 62, cx - 10, 50);
      g.closePath();
      const gg = g.createLinearGradient(cx - 30, 0, cx + 30, 0);
      gg.addColorStop(0, "rgba(140,210,230,.35)");
      gg.addColorStop(.4, "rgba(220,248,255,.75)");
      gg.addColorStop(1, "rgba(110,180,210,.4)");
      g.fillStyle = gg; g.fill();
      g.strokeStyle = "rgba(210,240,250,.9)"; g.lineWidth = 2.2; g.stroke();
      g.save(); g.clip();
      const lg = g.createLinearGradient(0, 66, 0, 104);
      lg.addColorStop(0, shade(hue, 1.25)); lg.addColorStop(1, shade(hue, .7));
      g.fillStyle = lg; g.fillRect(cx - 31, 68, 62, 36);
      g.beginPath(); g.ellipse(cx, 68, 30, 5, 0, 0, 7);
      g.fillStyle = "rgba(255,255,255,.65)"; g.fill();
      [[-13, 88, 3.4], [4, 94, 2.6], [14, 80, 2.2], [-4, 78, 1.9]].forEach(b => {
        g.beginPath(); g.arc(cx + b[0], b[1], b[2], 0, 7);
        g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 1.4; g.stroke(); });
      g.fillStyle = "rgba(255,255,255,.55)";
      g.beginPath(); g.ellipse(cx - 17, 74, 4.5, 17, .18, 0, 7); g.fill();
      g.restore();
      g.fillStyle = "#c9a068";                              // 軟木塞
      g.beginPath(); g.roundRect(cx - 10, 24, 20, 15, 4); g.fill();
      g.strokeStyle = "#8a683c"; g.lineWidth = 1.8; g.stroke();
      g.strokeStyle = "rgba(138,104,60,.7)"; g.lineWidth = 1.4;
      [-4, 3].forEach(dx => { g.beginPath();
        g.moveTo(cx + dx, 26); g.lineTo(cx + dx, 37); g.stroke(); });
      g.strokeStyle = "#a62b34"; g.lineWidth = 3;           // 瓶口紅繩
      g.beginPath(); g.moveTo(cx - 11, 44); g.lineTo(cx + 11, 44); g.stroke();
      sparkle(cx + 24, 52, 6);
    } else if (kind === "stone") {             // 磨石：石塊＋刃痕＋火花
      g.beginPath();
      g.moveTo(34, 88); g.lineTo(44, 52); g.quadraticCurveTo(46, 42, 58, 40);
      g.lineTo(86, 44); g.quadraticCurveTo(96, 46, 95, 58);
      g.lineTo(90, 92); g.quadraticCurveTo(88, 100, 78, 100);
      g.lineTo(44, 100); g.quadraticCurveTo(34, 100, 34, 88);
      g.closePath();
      const sg = g.createLinearGradient(34, 0, 96, 0);
      sg.addColorStop(0, shade(hue, .62)); sg.addColorStop(.42, shade(hue, 1.24));
      sg.addColorStop(1, shade(hue, .58));
      g.fillStyle = sg; g.fill();
      g.strokeStyle = shade(hue, .4); g.lineWidth = 2.2; g.stroke();
      g.save(); g.clip();
      g.fillStyle = "rgba(255,255,255,.4)";                 // 磨面
      g.beginPath(); g.ellipse(64, 52, 27, 9, -.06, 0, 7); g.fill();
      g.strokeStyle = "rgba(70,84,98,.55)"; g.lineWidth = 2;
      [66, 78, 90].forEach(y => { g.beginPath(); g.moveTo(38, y);
        g.quadraticCurveTo(64, y + 4, 92, y - 2); g.stroke(); });
      for (let i = 0; i < 22; i++) {                        // 石紋斑點
        g.fillStyle = i % 2 ? "rgba(255,255,255,.35)" : "rgba(50,62,74,.35)";
        g.beginPath(); g.arc(42 + (i * 23) % 48, 56 + (i * 17) % 40, 1.6, 0, 7); g.fill(); }
      g.restore();
      g.save(); g.translate(66, 40); g.rotate(.5);          // 斜靠小刃
      g.beginPath(); g.moveTo(-4, 0); g.lineTo(4, 0); g.lineTo(2.4, -30);
      g.lineTo(0, -38); g.lineTo(-2.4, -30); g.closePath();
      g.fillStyle = steelGrad(-4, 4); g.fill();
      g.strokeStyle = "#5d6a76"; g.lineWidth = 1.4; g.stroke();
      g.restore();
      sparkle(46, 34, 7, "#ffd75e"); sparkle(88, 30, 5, "#ffe9a8");
    } else if (kind === "lamp") {              // 燈油提燈：鐵框＋玻璃＋火焰光暈
      const glow = g.createRadialGradient(cx, 72, 4, cx, 72, 44);
      glow.addColorStop(0, "rgba(255,205,110,.75)");
      glow.addColorStop(1, "rgba(255,170,60,0)");
      g.fillStyle = glow; g.beginPath(); g.arc(cx, 72, 44, 0, 7); g.fill();
      g.strokeStyle = "#4a4238"; g.lineWidth = 3.4; g.lineCap = "round";
      g.beginPath(); g.arc(cx, 34, 13, Math.PI, 0); g.stroke();   // 提把
      g.fillStyle = "#5d5244";
      g.beginPath(); g.roundRect(cx - 17, 32, 34, 10, 4); g.fill();
      g.strokeStyle = "#33291c"; g.lineWidth = 1.8; g.stroke();
      g.beginPath();                                        // 玻璃罩
      g.moveTo(cx - 15, 42); g.lineTo(cx + 15, 42);
      g.quadraticCurveTo(cx + 24, 66, cx + 21, 92);
      g.lineTo(cx - 21, 92);
      g.quadraticCurveTo(cx - 24, 66, cx - 15, 42);
      g.closePath();
      const lg2 = g.createLinearGradient(cx - 24, 0, cx + 24, 0);
      lg2.addColorStop(0, "rgba(255,190,90,.28)");
      lg2.addColorStop(.5, "rgba(255,240,200,.65)");
      lg2.addColorStop(1, "rgba(255,170,70,.3)");
      g.fillStyle = lg2; g.fill();
      g.strokeStyle = "#4a4238"; g.lineWidth = 2.4; g.stroke();
      g.beginPath();                                        // 火焰
      g.moveTo(cx, 52);
      g.quadraticCurveTo(cx + 11, 70, cx + 6, 84);
      g.quadraticCurveTo(cx, 90, cx - 6, 84);
      g.quadraticCurveTo(cx - 11, 70, cx, 52);
      g.closePath();
      const fg = g.createLinearGradient(0, 52, 0, 90);
      fg.addColorStop(0, "#fff3c8"); fg.addColorStop(.55, "#ffd75e");
      fg.addColorStop(1, "#ff8a3e");
      g.fillStyle = fg; g.fill();
      g.beginPath(); g.ellipse(cx, 80, 4, 7, 0, 0, 7);
      g.fillStyle = "#fffbe8"; g.fill();
      g.strokeStyle = "#4a4238"; g.lineWidth = 3;           // 側框條
      [-1, 1].forEach(s => { g.beginPath();
        g.moveTo(cx + s * 15, 42);
        g.quadraticCurveTo(cx + s * 25, 68, cx + s * 21, 92); g.stroke(); });
      g.fillStyle = "#5d5244";                              // 油壺底座
      g.beginPath(); g.roundRect(cx - 24, 92, 48, 12, 5); g.fill();
      g.strokeStyle = "#33291c"; g.lineWidth = 1.8; g.stroke();
      rivets([[cx - 15, 98], [cx + 15, 98]]);
    } else if (kind === "blanket" || kind === "cloth") {
      if (kind === "blanket") {                 // 毛毯：摺疊三層＋條紋＋流蘇
        [[92, 30, .68], [86, 44, .88], [80, 58, 1.08]].forEach((L, i) => {
          const y = L[1], w = L[0];
          const bg = g.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
          bg.addColorStop(0, shade(hue, L[2] * .68));
          bg.addColorStop(.45, shade(hue, L[2] * 1.18));
          bg.addColorStop(1, shade(hue, L[2] * .62));
          g.beginPath(); g.roundRect(cx - w / 2, y, w, 30, 9);
          g.fillStyle = bg; g.fill();
          g.strokeStyle = shade(hue, .42); g.lineWidth = 2; g.stroke();
          g.save(); g.beginPath(); g.roundRect(cx - w / 2, y, w, 30, 9); g.clip();
          g.strokeStyle = i === 2 ? "#b04048" : shade(hue, .55);
          g.lineWidth = 4;
          g.beginPath(); g.moveTo(cx - w / 2, y + 9); g.lineTo(cx + w / 2, y + 9); g.stroke();
          g.strokeStyle = "rgba(255,250,235,.5)"; g.lineWidth = 2;
          g.beginPath(); g.moveTo(cx - w / 2, y + 16); g.lineTo(cx + w / 2, y + 16); g.stroke();
          g.restore(); });
        g.strokeStyle = shade(hue, .6); g.lineWidth = 2.4; g.lineCap = "round";
        for (let i = 0; i < 9; i++) { const x = cx - 34 + i * 8.5;
          g.beginPath(); g.moveTo(x, 88); g.lineTo(x - 1.5, 99); g.stroke(); }
      } else {                                  // 染布：布匹捲＋垂落布面
        g.beginPath();
        g.moveTo(cx - 8, 34); g.lineTo(cx + 34, 40); g.lineTo(cx + 30, 98);
        g.quadraticCurveTo(cx + 8, 92, cx - 4, 100);
        g.lineTo(cx - 14, 44); g.closePath();
        const bg = g.createLinearGradient(cx - 14, 0, cx + 34, 0);
        bg.addColorStop(0, shade(hue, .66)); bg.addColorStop(.5, shade(hue, 1.2));
        bg.addColorStop(1, shade(hue, .6));
        g.fillStyle = bg; g.fill();
        g.strokeStyle = shade(hue, .4); g.lineWidth = 2.2; g.stroke();
        g.save(); g.clip();
        g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 3;
        [0, 12, 24].forEach(dx => { g.beginPath();
          g.moveTo(cx - 6 + dx, 38); g.quadraticCurveTo(cx - 2 + dx, 70, cx - 6 + dx, 100);
          g.stroke(); });
        g.strokeStyle = "#e8ddc4"; g.lineWidth = 4;
        g.beginPath(); g.moveTo(cx - 12, 90); g.lineTo(cx + 31, 88); g.stroke();
        g.restore();
        g.save(); g.translate(cx - 16, 62); g.rotate(.12);  // 布捲
        const rg = g.createLinearGradient(-13, 0, 13, 0);
        rg.addColorStop(0, shade(hue, .6)); rg.addColorStop(.45, shade(hue, 1.28));
        rg.addColorStop(1, shade(hue, .55));
        g.beginPath(); g.roundRect(-13, -34, 26, 68, 12);
        g.fillStyle = rg; g.fill();
        g.strokeStyle = shade(hue, .4); g.lineWidth = 2; g.stroke();
        g.beginPath(); g.ellipse(0, -34, 13, 6, 0, 0, 7);
        g.fillStyle = shade(hue, 1.32); g.fill(); g.stroke();
        g.beginPath(); g.ellipse(0, -34, 7, 3.4, 0, 0, 7);
        g.strokeStyle = shade(hue, .55); g.stroke();
        g.beginPath(); g.ellipse(0, -34, 3, 1.6, 0, 0, 7); g.stroke();
        g.restore();
      }
    } else if (kind === "crystal") {           // 回復結晶：多面切面＋內光＋碎晶
      const glow = g.createRadialGradient(cx, 66, 4, cx, 66, 46);
      glow.addColorStop(0, "rgba(125,242,200,.55)");
      glow.addColorStop(1, "rgba(125,242,200,0)");
      g.fillStyle = glow; g.beginPath(); g.arc(cx, 66, 46, 0, 7); g.fill();
      const facet = (pts, col) => { g.beginPath();
        pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]));
        g.closePath(); g.fillStyle = col; g.fill();
        g.strokeStyle = "rgba(230,255,246,.85)"; g.lineWidth = 1.5; g.stroke(); };
      facet([[cx, 24], [cx + 24, 54], [cx + 13, 100], [cx, 88]], shade(hue, .92));
      facet([[cx, 24], [cx, 88], [cx - 13, 100], [cx - 24, 54]], shade(hue, 1.22));
      facet([[cx, 24], [cx + 9, 54], [cx, 88], [cx - 9, 54]], "rgba(255,255,255,.55)");
      facet([[cx - 24, 54], [cx - 9, 54], [cx - 13, 100]], shade(hue, .68));
      facet([[cx + 24, 54], [cx + 13, 100], [cx + 9, 54]], shade(hue, .74));
      facet([[cx - 34, 78], [cx - 24, 66], [cx - 20, 96], [cx - 30, 100]], shade(hue, 1.05));
      facet([[cx + 30, 84], [cx + 38, 74], [cx + 36, 100], [cx + 26, 100]], shade(hue, .85));
      g.beginPath(); g.ellipse(cx, 64, 7, 15, 0, 0, 7);
      g.fillStyle = "rgba(255,255,255,.75)"; g.fill();
      sparkle(cx - 26, 38, 6); sparkle(cx + 28, 44, 5); sparkle(cx + 18, 24, 4);
    } else if (kind === "spice") {             // 香料包：布袋＋束口＋香料粒
      g.beginPath();
      g.moveTo(cx - 14, 48);
      g.quadraticCurveTo(cx - 34, 62, cx - 32, 86);
      g.quadraticCurveTo(cx - 30, 104, cx - 10, 104);
      g.lineTo(cx + 14, 104);
      g.quadraticCurveTo(cx + 34, 104, cx + 32, 84);
      g.quadraticCurveTo(cx + 30, 60, cx + 14, 48);
      g.closePath();
      const bg = g.createLinearGradient(cx - 34, 0, cx + 34, 0);
      bg.addColorStop(0, shade(hue, .6)); bg.addColorStop(.45, shade(hue, 1.2));
      bg.addColorStop(1, shade(hue, .55));
      g.fillStyle = bg; g.fill();
      g.strokeStyle = shade(hue, .38); g.lineWidth = 2.2; g.stroke();
      g.save(); g.clip();
      g.strokeStyle = "rgba(70,20,24,.45)"; g.lineWidth = 2.4;
      [-16, 0, 16].forEach(dx => { g.beginPath();
        g.moveTo(cx + dx * .5, 52);
        g.quadraticCurveTo(cx + dx, 78, cx + dx * .9, 104); g.stroke(); });
      g.fillStyle = "rgba(255,220,200,.4)";
      g.beginPath(); g.ellipse(cx - 14, 72, 7, 16, .2, 0, 7); g.fill();
      [[-18, 88], [-4, 94], [12, 86], [20, 96], [2, 80]].forEach(p => {
        g.beginPath(); g.arc(cx + p[0], p[1], 3, 0, 7);
        g.fillStyle = "#ffd75e"; g.fill();
        g.strokeStyle = "rgba(120,80,10,.7)"; g.lineWidth = 1; g.stroke(); });
      g.restore();
      g.beginPath();                                        // 束口褶
      g.moveTo(cx - 14, 50); g.lineTo(cx - 18, 32); g.lineTo(cx - 6, 40);
      g.lineTo(cx, 28); g.lineTo(cx + 7, 40); g.lineTo(cx + 18, 32);
      g.lineTo(cx + 14, 50); g.closePath();
      g.fillStyle = shade(hue, 1.05); g.fill();
      g.strokeStyle = shade(hue, .42); g.lineWidth = 1.8; g.stroke();
      g.strokeStyle = "#6e4a26"; g.lineWidth = 4; g.lineCap = "round";
      g.beginPath(); g.moveTo(cx - 16, 50); g.quadraticCurveTo(cx, 56, cx + 16, 50); g.stroke();
      g.beginPath(); g.moveTo(cx + 12, 52);
      g.quadraticCurveTo(cx + 24, 58, cx + 22, 70); g.stroke();
      gemAt(cx, 74, 7, "#ffd75e");
    } else if (kind === "horseshoe") {         // 馬蹄鐵：金屬漸層＋釘孔＋磨痕
      const hg = g.createLinearGradient(cx - 34, 0, cx + 34, 0);
      hg.addColorStop(0, shade(hue, .58)); hg.addColorStop(.42, shade(hue, 1.3));
      hg.addColorStop(1, shade(hue, .55));
      g.lineWidth = 17; g.lineCap = "round";
      g.strokeStyle = hg;
      g.beginPath(); g.arc(cx, 64, 29, Math.PI * .92, Math.PI * 2.08); g.stroke();
      g.lineWidth = 17; g.strokeStyle = "rgba(70,80,90,.35)";
      g.beginPath(); g.arc(cx, 64, 29, Math.PI * 1.55, Math.PI * 2.08); g.stroke();
      g.lineWidth = 3; g.strokeStyle = "rgba(255,255,255,.75)";
      g.beginPath(); g.arc(cx, 64, 35, Math.PI * 1.08, Math.PI * 1.5); g.stroke();
      g.beginPath(); g.arc(cx, 64, 23, Math.PI * 1.05, Math.PI * 1.95);
      g.strokeStyle = "rgba(60,70,80,.55)"; g.stroke();
      for (let i = 0; i < 6; i++) {                         // 釘孔
        const a = Math.PI * (1.08 + i * .17);
        const x = cx + Math.cos(a) * 29, y = 64 + Math.sin(a) * 29;
        g.beginPath(); g.arc(x, y, 3.6, 0, 7);
        g.fillStyle = "#39434c"; g.fill();
        g.beginPath(); g.arc(x - 1, y - 1, 1.3, 0, 7);
        g.fillStyle = "rgba(255,255,255,.85)"; g.fill(); }
      [-1, 1].forEach(s => {                                // 蹄尖
        g.beginPath(); g.roundRect(cx + s * 29 - 8, 82, 16, 13, 4);
        g.fillStyle = shade(hue, .92); g.fill();
        g.strokeStyle = shade(hue, .42); g.lineWidth = 1.8; g.stroke(); });
      sparkle(cx + 26, 34, 5);
    } else if (kind === "chisel") {            // 鑿刀：木柄＋銅箍＋鋼鑿身
      g.save(); g.translate(cx, cy); g.rotate(.62);
      const wg = g.createLinearGradient(-9, 0, 9, 0);
      wg.addColorStop(0, "#6e4c2e"); wg.addColorStop(.45, "#a87f52");
      wg.addColorStop(1, "#54381e");
      g.beginPath(); g.roundRect(-9, -52, 18, 40, 8);
      g.fillStyle = wg; g.fill();
      g.strokeStyle = "#3c2612"; g.lineWidth = 2; g.stroke();
      g.strokeStyle = "rgba(60,38,18,.6)"; g.lineWidth = 1.5;
      [-4, 2].forEach(x => { g.beginPath(); g.moveTo(x, -48);
        g.quadraticCurveTo(x + 2, -32, x, -16); g.stroke(); });
      g.beginPath(); g.ellipse(0, -52, 9, 4.4, 0, 0, 7);
      g.fillStyle = "#c9a068"; g.fill(); g.stroke();
      g.fillStyle = "#b07a3e";                              // 銅箍
      g.beginPath(); g.roundRect(-10.5, -14, 21, 10, 3); g.fill();
      g.strokeStyle = "#6e4a1e"; g.lineWidth = 1.8; g.stroke();
      rivets([[-5, -9], [5, -9]]);
      g.beginPath();                                        // 鋼鑿身
      g.moveTo(-7.5, -4); g.lineTo(7.5, -4); g.lineTo(5.5, 34);
      g.lineTo(7, 46); g.lineTo(-7, 46); g.lineTo(-5.5, 34);
      g.closePath();
      g.fillStyle = steelGrad(-8, 8); g.fill();
      g.strokeStyle = "#5d6a76"; g.lineWidth = 1.8; g.stroke();
      g.strokeStyle = "rgba(90,104,118,.7)"; g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 40); g.stroke();
      g.strokeStyle = "rgba(255,255,255,.95)"; g.lineWidth = 2.6;
      g.beginPath(); g.moveTo(-6.6, 43); g.lineTo(6.6, 43); g.stroke();
      g.restore();
      sparkle(88, 88, 6, "#ffd75e");
    } else if (kind === "trap") {              // 陷阱組：鋸齒夾＋踏板＋鐵鍊
      g.strokeStyle = "#5d5244"; g.lineWidth = 4; g.lineCap = "round";
      for (let i = 0; i < 4; i++) {                         // 鐵鍊
        g.beginPath(); g.ellipse(88 + i * 6, 84 - i * 7, 5, 3.4, .7, 0, 7);
        g.stroke(); }
      const jaw = (flip, col) => {
        g.beginPath();
        g.arc(cx - 6, 76, 31, flip ? Math.PI : 0, flip ? Math.PI * 2 : Math.PI, flip);
        g.strokeStyle = col; g.lineWidth = 7; g.stroke();
        for (let i = 0; i < 7; i++) {                       // 鋸齒
          const a = (flip ? Math.PI : 0) + (i + .5) / 7 * Math.PI;
          const x = cx - 6 + Math.cos(a) * 31, y = 76 + Math.sin(a) * 31;
          const ix = cx - 6 + Math.cos(a) * 21, iy = 76 + Math.sin(a) * 21;
          g.beginPath(); g.moveTo(x - 3.4, y); g.lineTo(ix, iy);
          g.lineTo(x + 3.4, y); g.closePath();
          g.fillStyle = "#c8d4dc"; g.fill();
          g.strokeStyle = "#5d6a76"; g.lineWidth = 1.2; g.stroke(); } };
      jaw(false, shade(hue, .78));
      jaw(true, shade(hue, 1.12));
      g.beginPath(); g.ellipse(cx - 6, 76, 15, 10, 0, 0, 7);   // 踏板
      const pg = g.createRadialGradient(cx - 11, 71, 2, cx - 6, 76, 16);
      pg.addColorStop(0, "#e8c268"); pg.addColorStop(1, "#8a5f24");
      g.fillStyle = pg; g.fill();
      g.strokeStyle = "#6e4a1e"; g.lineWidth = 2; g.stroke();
      rivets([[cx - 6, 76]]);
      [-1, 1].forEach(s => {                                // 彈簧鉸鏈
        g.beginPath(); g.arc(cx - 6 + s * 31, 76, 6.4, 0, 7);
        g.fillStyle = "#b07a3e"; g.fill();
        g.strokeStyle = "#6e4a1e"; g.lineWidth = 1.8; g.stroke();
        g.beginPath(); g.arc(cx - 6 + s * 31, 76, 2.4, 0, 7);
        g.fillStyle = "#39434c"; g.fill(); });
      g.strokeStyle = "#8a6a3a"; g.lineWidth = 3;           // 套索繩圈
      g.beginPath(); g.ellipse(38, 36, 15, 10, -.5, 0, 7); g.stroke();
      g.beginPath(); g.moveTo(48, 42); g.quadraticCurveTo(56, 54, 52, 64); g.stroke();
    }
  };
  switch(icon){
    case "ration": drawGoods("ration"); break;
    case "fodder": drawGoods("fodder"); break;
    case "flask": drawGoods("flask"); break;
    case "stone": drawGoods("stone"); break;
    case "lamp": drawGoods("lamp"); break;
    case "blanket": drawGoods("blanket"); break;
    case "cloth": drawGoods("cloth"); break;
    case "crystal": case "core": case "moss-crystal": drawGoods("crystal"); break;
    case "spice": drawGoods("spice"); break;
    case "horseshoe": drawGoods("horseshoe"); break;
    case "chisel": drawGoods("chisel"); break;
    case "trap": case "rope": drawGoods("trap"); break;
    case "weapon-sword": drawWeapon("sword"); break;
    case "weapon-dagger": drawWeapon("dagger"); break;
    case "weapon-spear": drawWeapon("spear"); break;
    case "weapon-greatsword": drawWeapon("greatsword"); break;
    case "armor-cloth": drawArmorBody("cloth"); break;
    case "armor-leather": drawArmorBody("leather"); break;
    case "armor-iron": drawArmorBody("iron"); break;
    case "armor-scale": drawArmorBody("scale"); break;
    case "cloak": drawArmorBody("cloak"); break;
    case "helm": case "helm-silver": {
      const silver = icon === "helm-silver";
      g.beginPath();                            // 盔體
      g.moveTo(cx - 32, 78);
      g.quadraticCurveTo(cx - 34, 38, cx, 30);
      g.quadraticCurveTo(cx + 34, 38, cx + 32, 78);
      g.quadraticCurveTo(cx, 86, cx - 32, 78);
      g.closePath();
      fillGrad(cx - 34, cx + 34, [[0, shade(hue, .6)], [.38, shade(hue, 1.25)], [.62, hue], [1, shade(hue, .55)]]);
      g.strokeStyle = shade(hue, .38); g.lineWidth = 2.2; g.stroke();
      g.save(); g.clip();
      g.strokeStyle = shade(hue, .55); g.lineWidth = 2.4;   // 盔片縫
      [-18, 0, 18].forEach(dx => { g.beginPath();
        g.moveTo(cx + dx * .4, 32);
        g.quadraticCurveTo(cx + dx, 54, cx + dx * 1.25, 82); g.stroke(); });
      g.fillStyle = "rgba(255,255,255,.4)";     // 高光
      g.beginPath(); g.ellipse(cx - 15, 48, 6, 15, .35, 0, 7); g.fill();
      g.restore();
      if (silver) {                             // 銀盔：中脊＋羽飾座
        g.beginPath(); g.moveTo(cx - 3, 30);
        g.quadraticCurveTo(cx, 18, cx + 3, 30); g.lineTo(cx + 3, 40); g.lineTo(cx - 3, 40);
        g.closePath(); g.fillStyle = "#d9b84a"; g.fill();
        g.strokeStyle = "#9a7418"; g.lineWidth = 1.4; g.stroke(); }
      g.fillStyle = shade(hue, .72);            // 盔簷帶
      g.beginPath(); g.roundRect(cx - 35, 74, 70, 10, 4); g.fill();
      g.strokeStyle = shade(hue, .4); g.lineWidth = 1.8; g.stroke();
      rivets([[cx - 26, 79], [cx - 13, 79], [cx + 13, 79], [cx + 26, 79]]);
      [-1, 1].forEach(sgn => {                  // 護頰片
        g.beginPath();
        g.moveTo(cx + sgn * 30, 82); g.lineTo(cx + sgn * 14, 82);
        g.quadraticCurveTo(cx + sgn * 16, 100, cx + sgn * 24, 104);
        g.quadraticCurveTo(cx + sgn * 31, 96, cx + sgn * 30, 82);
        g.closePath(); g.fillStyle = shade(hue, .88); g.fill();
        g.strokeStyle = shade(hue, .42); g.lineWidth = 1.6; g.stroke(); });
      g.beginPath();                            // 鼻護
      g.moveTo(cx - 5, 82); g.lineTo(cx + 5, 82); g.lineTo(cx + 3.4, 102);
      g.quadraticCurveTo(cx, 105, cx - 3.4, 102); g.closePath();
      g.fillStyle = shade(hue, 1.12); g.fill();
      g.strokeStyle = shade(hue, .42); g.lineWidth = 1.6; g.stroke();
      break; }
    case "boots": case "boots-iron": {
      const iron = icon === "boots-iron";
      [[-19, -5, 1], [7, 3, 0]].forEach(pair => {
        const dx = pair[0], dy = pair[1], back = pair[2];
        g.beginPath();
        g.moveTo(cx + dx - 11, 30 + dy); g.lineTo(cx + dx + 11, 30 + dy);
        g.quadraticCurveTo(cx + dx + 12, 62 + dy, cx + dx + 15, 74 + dy);
        g.quadraticCurveTo(cx + dx + 30, 80 + dy, cx + dx + 30, 94 + dy);
        g.lineTo(cx + dx - 11, 94 + dy);
        g.quadraticCurveTo(cx + dx - 13, 60 + dy, cx + dx - 11, 30 + dy);
        g.closePath();
        fillGrad(cx + dx - 12, cx + dx + 30,
          [[0, shade(hue, back ? .62 : .8)], [.45, shade(hue, back ? .92 : 1.28)], [1, shade(hue, back ? .5 : .68)]]);
        g.strokeStyle = shade(hue, .36); g.lineWidth = 2; g.stroke();
        g.save(); g.clip();
        if (iron) {                             // 脛甲片三段
          [44, 58, 72].forEach((y, i) => {
            g.beginPath(); g.moveTo(cx + dx - 13, y + dy);
            g.quadraticCurveTo(cx + dx, y + 6 + dy, cx + dx + 14, y + dy);
            g.strokeStyle = shade(hue, .45); g.lineWidth = 2.6; g.stroke();
            g.beginPath(); g.moveTo(cx + dx - 13, y + 3 + dy);
            g.quadraticCurveTo(cx + dx, y + 9 + dy, cx + dx + 14, y + 3 + dy);
            g.strokeStyle = "rgba(255,255,255,.5)"; g.lineWidth = 1.4; g.stroke(); });
        } else {                                // 綁帶
          g.strokeStyle = "#e8d9b8"; g.lineWidth = 2.2; g.lineCap = "round";
          for (let i = 0; i < 3; i++) { const y = 44 + dy + i * 11;
            g.beginPath(); g.moveTo(cx + dx - 7, y); g.lineTo(cx + dx + 7, y + 7); g.stroke();
            g.beginPath(); g.moveTo(cx + dx + 7, y); g.lineTo(cx + dx - 7, y + 7); g.stroke(); } }
        g.fillStyle = "rgba(255,255,255,.3)";   // 鞋頭高光
        g.beginPath(); g.ellipse(cx + dx + 19, 86 + dy, 8, 4, -.3, 0, 7); g.fill();
        g.restore();
        g.fillStyle = iron ? shade(hue, 1.15) : "#5a3d22";   // 靴口
        g.beginPath(); g.roundRect(cx + dx - 13, 24 + dy, 26, 10, 4); g.fill();
        g.strokeStyle = shade(hue, .4); g.lineWidth = 1.6; g.stroke();
        if (iron) rivets([[cx + dx - 7, 29 + dy], [cx + dx + 7, 29 + dy]]);
        g.fillStyle = "#2e2012";                // 厚底
        g.beginPath(); g.roundRect(cx + dx - 12, 94 + dy, 43, 7, 3); g.fill(); });
      break; }
    case "scale": case "scale-big":
      poly([[64,30],[92,58],[82,98],[46,98],[36,58]]);
      g.strokeStyle = dark; g.lineWidth = 3;
      [54, 70, 86].forEach(y => {
        g.beginPath(); g.moveTo(42, y); g.lineTo(86, y); g.stroke();
      }); break;
    case "woolball":
      g.beginPath(); g.arc(cx, cy, 34, 0, 7); g.fill();
      g.strokeStyle = dark; g.lineWidth = 3;
      [-18, 0, 18].forEach(o => {
        g.beginPath(); g.arc(cx + o, cy, 24, .4, 2.6); g.stroke();
      }); break;
    case "fang":
      poly([[48,32],[78,38],[70,78],[56,100],[52,66]]);
      g.fillStyle = light; poly([[54,40],[64,44],[58,84],[54,62]]); break;
    case "shard":
      poly([[38,84],[58,36],[76,58],[92,44],[88,92],[52,98]]);
      g.fillStyle = light; poly([[58,36],[66,62],[52,92],[48,60]]); break;
    case "herb":
      g.lineWidth = 5;
      g.beginPath(); g.moveTo(cx, 100); g.quadraticCurveTo(60, 66, 64, 34); g.stroke();
      [[46,58,-.8],[82,52,.8],[48,78,-.7],[80,74,.7]].forEach(p => {
        g.save(); g.translate(p[0], p[1]); g.rotate(p[2]);
        g.beginPath(); g.ellipse(0, 0, 17, 8, 0, 0, 7); g.fill(); g.restore();
      }); break;
    case "coin-old":
      g.beginPath(); g.arc(cx, cy, 34, 0, 7); g.fill();
      g.strokeStyle = dark; g.lineWidth = 4;
      g.beginPath(); g.arc(cx, cy, 25, 0, 7); g.stroke();
      g.fillStyle = dark; g.font = "bold 30px serif";
      g.textAlign = "center"; g.fillText("55", cx, cy + 11); break;
    case "bone":
      g.save(); g.translate(cx, cy); g.rotate(.7);
      g.fillRect(-8, -34, 16, 68);
      [[-10,-38],[10,-38],[-10,38],[10,38]].forEach(p => {
        g.beginPath(); g.arc(p[0], p[1], 11, 0, 7); g.fill();
      });
      g.restore(); break;
    case "wing":
      poly([[34,92],[44,44],[78,30],[94,52],[74,62],[90,78],[58,84],[66,98]]);
      g.strokeStyle = dark; g.lineWidth = 3;
      g.beginPath(); g.moveTo(40, 88); g.lineTo(84, 44); g.stroke(); break;
    case "gear-wood":
      for(let i = 0; i < 8; i++){
        const a = i / 8 * Math.PI * 2;
        g.save(); g.translate(cx, cy); g.rotate(a);
        g.fillRect(-7, -46, 14, 20); g.restore();
      }
      g.beginPath(); g.arc(cx, cy, 30, 0, 7); g.fill();
      g.fillStyle = dark;
      g.beginPath(); g.arc(cx, cy, 11, 0, 7); g.fill(); break;
    case "weapon": drawWeapon("sword"); break;
    default:
      g.beginPath(); g.arc(cx, cy, 30, 0, 7); g.fill();
  }
}
function iconURL(icon, hue){
  const key = icon + "|" + hue;
  if(iconCache[key]) return iconCache[key];
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  drawIcon(c.getContext("2d"), icon, hue);
  return (iconCache[key] = c.toDataURL());
}

/* ── 目錄組裝 ── */
const WEAPON_ICON = { "snow-warhammer":"weapon-sword", "rift-greatsword":"weapon-greatsword" };
function catalogFor(npcName){
  const t = TRADERS55[npcName];
  const items = [];
  for(const id of t.goods){
    const g = goodsById(id);
    if(g) items.push({ kind:"goods", id, name:g.name, base:g.price, icon:g.icon,
      hue:g.hue, desc:g.desc, effect:g.effect, stats:g.stats, cat:"雜貨", noDiscount:!!g.noDiscount });
  }
  const weapons = kernel.weaponCatalog ? kernel.weaponCatalog() : [];
  for(const id of t.weapons){
    const w = weapons.find(x => x.id === id);
    if(w) items.push({ kind:"weapon", id, name:w.name, base:w.price, icon:WEAPON_ICON[id] || "weapon-sword",
      hue:w.hue || "#ffd75e", desc:w.desc, effect:"買下即裝備，選單可切換。",
      stats:{ 單發:Math.round(w.dmgMul * 100), 攻速:Math.round(w.speedMul * 100),
        距離:Math.round(w.rangeMul * 100) }, cat:"武器 · " + w.category });
  }
  for(const id of t.armors){
    const a = armorById(id);
    if(a) items.push({ kind:"armor", id, name:a.name, base:a.price, icon:a.icon,
      hue:a.hue, desc:a.desc,
      effect:"裝備欄位：" + ARMOR_SLOT_LABEL[a.slot] + " · 減傷 " +
        Math.round(a.defPct * 100) + "%＋固定 " + a.defFlat + " · 重量 " + a.weight + "kg",
      stats:a.stats, cat:"防具 · " + ARMOR_SLOT_LABEL[a.slot] });
  }
  return items;
}
function ownedCount(item){
  const s = kernel.expState;
  if(item.kind === "goods") return item.bound ? (s.boundPremium || 0)
    : (s.inventory[item.name] || 0);
  if(item.kind === "weapon") return kernel.weaponOwned(item.id) ? 1 : 0;
  if(item.kind === "armor") return s.ownedArmors.includes(item.id) ? 1 : 0;
  return 0;
}
function isEquipped(item){
  const s = kernel.expState;
  if(item.kind === "weapon") return kernel.currentWeapon().id === item.id;
  if(item.kind === "armor"){
    const a = armorById(item.id);
    return a && s.equippedArmor[a.slot] === item.id;
  }
  return false;
}

function close(){
  panelEl.style.display = "none";
  panelEl.innerHTML = "";
  choiceEl.style.display = "none";
  kernel.uiPanelOpen = false; if(kernel.panelOpen==="trade55")kernel.panelOpen=null; kernel.syncModalUI?.();
  cur = null;
}
function panelOpen(){ return panelEl.style.display === "block"; }

function coinFly(fromEl){
  const coin = el("div", "trCoinFly", "◉");
  const r = fromEl.getBoundingClientRect();
  coin.style.left = (r.left + r.width / 2) + "px";
  coin.style.top = (r.top + r.height / 2) + "px";
  document.body.appendChild(coin);
  requestAnimationFrame(() => {
    coin.style.transform = "translate(-38vw,-42vh) scale(.5)";
    coin.style.opacity = "0";
  });
  setTimeout(() => coin.remove(), 750);
}

function statBars(stats){
  const wrap = el("div", "trStats");
  for(const [k, v] of Object.entries(stats || {})){
    const row = el("div", "trStatRow");
    row.appendChild(el("span", "trStatLab", k));
    const bar = el("div", "trStatBar"), fill = el("i");
    fill.style.width = Math.min(100, Math.max(4, v)) + "%";
    bar.appendChild(fill);
    row.appendChild(bar);
    row.appendChild(el("span", "trStatVal", String(v)));
    wrap.appendChild(row);
  }
  return wrap;
}

function render(){
  if(!cur) return;
  const npc = cur.npc, name = npc.def ? npc.def.name : npc.name, t = TRADERS55[name];
  const s = kernel.expState;
  const aff = kernel.tradeAffinityOf(name);
  const haggle = kernel.tradeHaggleOf(name);
  const offPct = Math.round((affinityDiscount(aff) + haggle) * 100);
  panelEl.innerHTML = "";

  const head = el("div", "trHead");
  const titleBox = el("div");
  titleBox.appendChild(el("h2", null, t.shopName));
  titleBox.appendChild(el("div", "trSub",
    name + " · 親密度 " + aff + "（折扣 " + offPct + "%" +
    (haggle > 0 ? "，含殺價成功 -" + Math.round(haggle * 100) + "%" : "") + "）"));
  head.appendChild(titleBox);
  const coinsEl = el("div", "trCoins", "珂爾 " + (s.coins || 0));
  head.appendChild(coinsEl);
  head.appendChild(btn("×", close, "trClose"));
  panelEl.appendChild(head);
  panelEl.appendChild(el("div", "trGreet",
    haggle > 0 ? name + "：「" + t.haggle + "」" : name + "：「" + t.greet + "」"));

  const tabs = el("div", "trTabs");
  [["buy", "買入"], ["sell", "賣出素材"], ["bag", "持有物品"]].forEach(([id, label]) => {
    const b = btn(label, () => { cur.tab = id; cur.selected = null; cur.qty = 1; render(); },
      "trTab" + (cur.tab === id ? " on" : ""));
    tabs.appendChild(b);
  });
  panelEl.appendChild(tabs);

  const body = el("div", "trBody");
  const list = el("div", "trList");
  const preview = el("div", "trPreview");
  body.appendChild(list);
  body.appendChild(preview);
  panelEl.appendChild(body);
  panelEl.appendChild(el("div", "trFoot",
    "Cardinal 定價 v" + ECO55.version + " · 1 晚 " + ECO55.innNight.toLocaleString("en-US") + " 珂爾 · 今日可重複收入 " + (kernel.dailyColState ? kernel.dailyColState().earned.toLocaleString("en-US") + "/" + ECO55.dailyCap.toLocaleString("en-US") : "") +
    " · Esc 關閉"));

  let items = [];
  if(cur.tab === "buy"){
    items = catalogFor(name).map(it => Object.assign({}, it, {
      price: it.noDiscount ? it.base : kernel.tradePriceFor(name, it.base),
    }));
  }else if(cur.tab === "sell"){
    items = t.buyback
      .filter(m => (s.materials[m] || 0) > 0)
      .map(m => ({ kind:"material", id:m, name:m, base:MATERIAL_PRICES55[m],
        price: materialPrice(m, aff), icon:MATERIAL_ICON[m] || "shard",
        hue:"#c8b88a", desc:"野外素材，" + name + "收購中。",
        effect:"單價 " + materialPrice(m, aff) + " 珂爾（親密度加成後）",
        stats:{ 持有:s.materials[m] }, cat:"素材" }));
    if(!items.length)
      list.appendChild(el("div", "trHint",
        "目前沒有" + name + "收購的素材。去南松林、北無名村或東西野外討伐/採集後再來。"));
  }else{
    if((s.boundPremium || 0) > 0)
      items.push({ kind:"goods", id:"bound-premium", name:ECO55.boundPremiumName, base:0,
        price:0, icon:"crystal", hue:"#ffd75e",
        desc:"軍需送/撿的特級結晶，綁定 55 層：不可賣、不可帶出。",
        effect:"使用：回復 9,000 HP", stats:{ 回復:9000 }, cat:"綁定結晶", bound:true });
    for(const g of GOODS55)
      if((s.inventory[g.name] || 0) > 0)
        items.push({ kind:"goods", id:g.id, name:g.name, base:g.price,
          price:sellBackPrice(g.price), icon:g.icon, hue:g.hue, desc:g.desc,
          effect:g.effect, stats:g.stats, cat:"雜貨", noDiscount:!!g.noDiscount });
    for(const a of ARMORS55)
      if(s.ownedArmors.includes(a.id))
        items.push({ kind:"armor", id:a.id, name:a.name, base:a.price,
          price:sellBackPrice(a.price), icon:a.icon, hue:a.hue, desc:a.desc,
          effect:"欄位：" + ARMOR_SLOT_LABEL[a.slot] + " · 減傷 " +
            Math.round(a.defPct * 100) + "%＋固定 " + a.defFlat,
          stats:a.stats, cat:"防具 · " + ARMOR_SLOT_LABEL[a.slot] });
    const weapons = kernel.weaponCatalog ? kernel.weaponCatalog() : [];
    for(const w of weapons)
      if(kernel.weaponOwned(w.id)){
        const legacy = (s.legacyWeapons || []).includes(w.id);
        items.push({ kind:"weapon", id:w.id, name:w.name, base:w.price, legacy,
          price:weaponSellBackPrice(w.id, legacy), icon:WEAPON_ICON[w.id] || "weapon-sword", hue:w.hue || "#ffd75e",
          desc:w.desc, effect:legacy
            ? "遷移前舊價購入，賣回按舊價四成；賣掉再以新價買入才按新價四成。"
            : "買下即裝備，選單可切換。",
          stats:{ 單發:Math.round(w.dmgMul * 100), 攻速:Math.round(w.speedMul * 100) },
          cat:"武器 · " + w.category });
      }
    if(!items.length)
      list.appendChild(el("div", "trHint", "背包是空的。先到「買入」逛逛。"));
  }

  if(!cur.selected && items.length) cur.selected = items[0];
  const sel = cur.selected &&
    items.find(i => i.kind === cur.selected.kind && i.id === cur.selected.id);
  if(sel) cur.selected = sel;

  for(const it of items){
    const card = el("button", "trCard" + (sel === it ? " on" : ""));
    card.type = "button";
    const img = el("img", "trCardIcon");
    img.src = iconURL(it.icon, it.hue);
    img.alt = it.name;
    card.appendChild(img);
    const info = el("div", "trCardInfo");
    info.appendChild(el("b", null, it.name));
    const own = it.kind === "material" ? (s.materials[it.name] || 0) : ownedCount(it);
    info.appendChild(el("span", null,
      it.cat + (own ? " · 持有 ×" + own : "") + (isEquipped(it) ? " · 裝備中" : "")));
    const priceLine = el("span", "trPrice");
    if(cur.tab === "buy" && it.price < it.base){
      const strike = el("s", null, it.base + "");
      priceLine.appendChild(strike);
      priceLine.appendChild(document.createTextNode(" " + it.price + " 珂爾"));
    }else if(cur.tab === "bag" && it.base === 0){
      priceLine.textContent = "起始裝備";
    }else{
      priceLine.textContent = it.price + " 珂爾" +
        (cur.tab === "bag" ? "（賣回）" : cur.tab === "sell" ? " / 個" : "");
    }
    info.appendChild(priceLine);
    card.appendChild(info);
    card.addEventListener("click", e => {
      e.stopPropagation(); card.blur();
      kernel.sfx?.("chime");
      cur.selected = it; cur.qty = 1; render();
    });
    list.appendChild(card);
  }

  /* ── 預覽 ── */
  if(!sel){
    preview.appendChild(el("div", "trHint", "點左側商品看預覽。"));
    return;
  }
  const big = el("img", "trBigIcon");
  big.src = iconURL(sel.icon, sel.hue);
  big.alt = sel.name;
  preview.appendChild(big);
  preview.appendChild(el("h3", "trPrevName", sel.name));
  preview.appendChild(el("div", "trPrevCat", sel.cat));
  preview.appendChild(el("p", "trPrevDesc", sel.desc));
  preview.appendChild(el("div", "trPrevEffect", sel.effect));
  preview.appendChild(statBars(sel.stats));
  const own = sel.kind === "material" ? (s.materials[sel.name] || 0) : ownedCount(sel);
  preview.appendChild(el("div", "trPrevOwn",
    "持有 ×" + own + (isEquipped(sel) ? " · 裝備中" : "") +
    (cur.tab === "bag" && sel.base > 0 ? " · 賣回價 " + sel.price + " 珂爾" +
      (sel.legacy ? "（舊價四成）" : "") : "")));

  const actions = el("div", "trActions");
  if(cur.tab === "buy"){
    if(sel.kind === "goods"){
      const qtyRow = el("div", "trQty");
      qtyRow.appendChild(btn("−", () => { cur.qty = Math.max(1, cur.qty - 1); render(); }));
      qtyRow.appendChild(el("span", "trQtyVal", "×" + cur.qty));
      qtyRow.appendChild(btn("＋", () => { cur.qty = Math.min(20, cur.qty + 1); render(); }));
      actions.appendChild(qtyRow);
    }
    const total = sel.price * (sel.kind === "goods" ? cur.qty : 1);
    const already = (sel.kind === "weapon" || sel.kind === "armor") && own > 0;
    const buyBtn = btn(already ? "已持有" : "買入 · " + total + " 珂爾", ev => {
      let ok = false;
      if(sel.kind === "goods") ok = kernel.buyGoods(name, sel.id, cur.qty);
      else if(sel.kind === "armor") ok = kernel.buyArmor(name, sel.id);
      else if(sel.kind === "weapon"){
        /* 武器沿用 weapon-shop 購買（價格已上修）；折扣以差額退回 */
        const before = s.coins || 0;
        ok = kernel.buyWeapon(sel.id);
        if(ok && sel.price < sel.base && kernel.refundCol)
          kernel.refundCol(sel.base - sel.price);  // 親密度/殺價差額退回（非收入）
      }
      if(ok) coinFly(buyBtn);
      render();
    }, "trBuy");
    if(already || (s.coins || 0) < total) buyBtn.disabled = true;
    if(!already && (s.coins || 0) < total)
      buyBtn.textContent = "珂爾不夠 · " + total;
    actions.appendChild(buyBtn);
    if(already && (sel.kind === "weapon" || sel.kind === "armor") && !isEquipped(sel)){
      actions.appendChild(btn("裝備", () => {
        if(sel.kind === "weapon") kernel.equipWeapon(sel.id);
        else kernel.equipArmor(sel.id);
        render();
      }));
    }
  }else if(cur.tab === "sell"){
    /* 整件付款（Cardinal #1169）：按今日剩餘額度顯示實收件數/金額，
       不足一件停用，不截斷付款。 */
    const left = kernel.dailyColState ? kernel.dailyColState().left : ECO55.dailyCap;
    const onePlan = materialSellPlan(sel.price, 1, own, left);
    const allPlan = materialSellPlan(sel.price, "all", own, left);
    const sell1 = btn(onePlan.qty ? "賣 1 · +" + onePlan.amount
      : "今日額度不足一件", () => {
      if(kernel.sellMaterial(name, sel.name, 1)) coinFly(actions);
      render();
    }, "trBuy");
    sell1.disabled = !onePlan.qty;
    actions.appendChild(sell1);
    const sellAll = btn(allPlan.qty
      ? "全賣 ×" + allPlan.qty + " · +" + allPlan.amount +
        (allPlan.qty < own ? "（額度內實收）" : "")
      : "今日額度不足一件", () => {
      if(kernel.sellMaterial(name, sel.name, "all")) coinFly(actions);
      cur.selected = null; render();
    });
    sellAll.disabled = !allPlan.qty;
    actions.appendChild(sellAll);
  }else{
    if(sel.kind === "goods"){
      actions.appendChild(btn("使用", () => { kernel.useGoods(sel.name); render(); }, "trBuy"));
    }
    if((sel.kind === "weapon" || sel.kind === "armor") && !isEquipped(sel)){
      actions.appendChild(btn("裝備", () => {
        if(sel.kind === "weapon") kernel.equipWeapon(sel.id);
        else kernel.equipArmor(sel.id);
        render();
      }, "trBuy"));
    }
    if((sel.kind === "weapon" || sel.kind === "armor") && isEquipped(sel)){
      actions.appendChild(btn("卸下", () => {
        if(sel.kind === "weapon") kernel.unequipWeapon?.();
        else kernel.unequipArmor?.(sel.id);
        render();
      }, "trBuy"));
    }
    const starter = sel.bound || (sel.kind === "armor" && armorById(sel.id).starter) ||
      (sel.kind === "weapon" && sel.base === 0);
    const sellBtn = btn(starter ? (sel.bound ? "綁定不可賣" : "起始裝備不可賣") :
      isEquipped(sel) ? "裝備中不可賣" : "賣回 · +" + sel.price, () => {
        if(kernel.sellBack(name, sel.kind, sel.kind === "goods" ? sel.name : sel.id))
          coinFly(actions);
        render();
      });
    if(starter || isEquipped(sel)) sellBtn.disabled = true;
    actions.appendChild(sellBtn);
  }
  preview.appendChild(actions);
  const armorSum = kernel.armorStats ? kernel.armorStats() : null;
  if(armorSum)
    preview.appendChild(el("div", "trArmorSum",
      "目前防具總減傷 " + Math.round(armorSum.defPct * 100) + "%＋固定 " +
      armorSum.defFlat + " · 總重量 " + armorSum.weight.toFixed(1) + "kg" +
      " · 減傷上限 45%"));
}

function open(npc){
  cur = { npc, tab:"buy", selected:null, qty:1 };
  choiceEl.style.display = "none";
  panelEl.style.display = "block";
  kernel.uiPanelOpen = true; kernel.panelOpen="trade55"; kernel.syncModalUI?.();
  kernel.sfx?.("chime");
  render();
  return true;
}

function choice(npc, onChat, onTrade){
  choiceEl.innerHTML = "";
  const t = TRADERS55[npc.def ? npc.def.name : npc.name];
  choiceEl.appendChild(el("div", "trChoiceName", npc.def ? npc.def.name : npc.name));
  choiceEl.appendChild(el("div", "trChoiceSub",
    t.shopName + " · 親密度 " + kernel.tradeAffinityOf(npc.def ? npc.def.name : npc.name)));
  const row = el("div", "trChoiceRow");
  row.appendChild(btn("閒聊", () => {
    choiceEl.style.display = "none";
    kernel.uiPanelOpen = false; if(kernel.panelOpen==="trade55")kernel.panelOpen=null; kernel.syncModalUI?.();
    onChat();
  }));
  row.appendChild(btn("看看商品", () => {
    choiceEl.style.display = "none";
    onTrade();
  }, "trBuy"));
  row.appendChild(btn("離開", () => {
    choiceEl.style.display = "none";
    kernel.uiPanelOpen = false; if(kernel.panelOpen==="trade55")kernel.panelOpen=null; kernel.syncModalUI?.();
  }));
  choiceEl.appendChild(row);
  choiceEl.style.display = "block";
  kernel.uiPanelOpen = true; kernel.panelOpen="trade55"; kernel.syncModalUI?.();
  kernel.sfx?.("chime");
}

function buildUI(){
  rootEl = el("div"); rootEl.id = "trRoot";
  panelEl = el("div"); panelEl.id = "trPanel"; panelEl.style.display = "none";
  choiceEl = el("div"); choiceEl.id = "trChoice"; choiceEl.style.display = "none";
  rootEl.appendChild(panelEl);
  rootEl.appendChild(choiceEl);
  document.body.appendChild(rootEl);
  kernel.tradeUI = { open, choice, close, panelOpen,
    choiceOpen: () => choiceEl.style.display === "block" };
}

export function register(context){
  kernel = context;
}

export async function init(context){
  kernel = context;
  buildUI();
}
