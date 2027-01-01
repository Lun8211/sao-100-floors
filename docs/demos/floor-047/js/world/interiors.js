/**
 * 第 47 層 回憶之丘與繁花之城 — 建築室內（2026-12-15 世界擴充）
 * 職責：全部建築的室內家具佈置（一般住家/店屋 + 花店/茶屋/旅店/教堂/溫室特色室內）、
 * 建築本地座標換算、室內判定、特色互動點登記。
 * 家具全部走 put() 合併批次（同材質同區域合併），不增加 Draw Calls。
 * 依賴（kernel 共享）：BOX, CYL, M, MM, RBOX, SPH, TAU, TOR, V3, buildings, colBox,
 *   crate, flowerBucket, lathe, mulberry, put, scene, tube
 * 匯出（kernel 共享）：buildingAt, doorWorld, featureSpots, furnishInteriors,
 *   localToWorld, worldToLocal
 */

let kernel;

/* ---------- 座標換算（本地：正面門 = +Z，x 向右） ---------- */
function localToWorld(b, lx, lz) {
  return { x: b.x + lx * Math.cos(b.ry) + lz * Math.sin(b.ry),
    z: b.z - lx * Math.sin(b.ry) + lz * Math.cos(b.ry) };
}
function worldToLocal(b, x, z) {
  const dx = x - b.x, dz = z - b.z;
  return { lx: dx * Math.cos(b.ry) - dz * Math.sin(b.ry),
    lz: dx * Math.sin(b.ry) + dz * Math.cos(b.ry) };
}
function buildingAt(x, z) {
  for (const b of kernel.buildings) {
    if (Math.abs(x - b.x) > b.w + b.d || Math.abs(z - b.z) > b.w + b.d) continue;
    const { lx, lz } = worldToLocal(b, x, z);
    if (Math.abs(lx) < b.w / 2 - 0.1 && Math.abs(lz) < b.d / 2 - 0.1) return b;
  }
  return null;
}
function doorWorld(b) {
  const d = b.d / 2;
  return { at: localToWorld(b, b.doorX, d),
    out: localToWorld(b, b.doorX, d + 1.7),
    inside: localToWorld(b, b.doorX, d - 1.7) };
}

/* ---------- 家具小工具（全部 put 合批） ---------- */
let Y0 = 0; // 目前佈置樓層的地面高度（本地 Y）；上層家具共用同一批 helper
function P(b, mat, geo, lx, ly, lz, color, ry = 0, rx = 0, rz = 0, sx = 1, sy, sz) {
  kernel.put(mat, geo, kernel.MM(b.base, kernel.M(lx, ly + Y0, lz, ry, rx, rz, sx, sy, sz)), color);
}
function col(b, lx, lz, hw, hd) {
  const p = localToWorld(b, lx, lz);
  // 碰撞帶高度範圍：上層家具不擋一樓、一樓家具不擋上層
  kernel.colBox(p.x, p.z, hw, hd, b.ry, b.gy + Y0 - 0.1, b.gy + Y0 + 2.4);
}
const WOOD = 0x9a7450, DARK = 0x5a4026, CREAM = 0xf4ecd8;
/* 家具互動登記（2026-12-27 Jimmy 新增）：床躺/椅坐/櫃開/物品查看統一在家具生成處登記，
 * expansionInteract 依 kind 給 E 提示與動作；y 帶樓層高度，跨樓層不觸發。 */
function reg(kind, b, lx, lz, ryLocal = 0, label = '') {
  const p = localToWorld(b, lx, lz);
  (kernel.furnitureSpots = kernel.furnitureSpots || []).push({
    kind, x: p.x, z: p.z, y: (b.gy || 0) + Y0, ry: b.ry + ryLocal,
    label, bId: b.id, bType: b.type, bName: b.name || '', floor: Y0 > 0.1 ? Math.round((Y0 - 0.55) / 3.7) + 1 : 1 });
}
function table(b, lx, lz, w = 1.7, d = 1.0, ry = 0) {
  P(b, 'wood', kernel.RBOX(w, 0.09, d, 0.03), lx, 0.76, lz, WOOD, ry);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const ox = sx * (w / 2 - 0.12), oz = sz * (d / 2 - 0.12);
    P(b, 'beam', kernel.CYL(0.04, 0.05, 0.74, 8),
      lx + ox * Math.cos(ry) + oz * Math.sin(ry), 0.37,
      lz - ox * Math.sin(ry) + oz * Math.cos(ry), DARK);
  }
  col(b, lx, lz, (ry ? d : w) / 2, (ry ? w : d) / 2);
  if (b.type !== 'flowershop') reg('table', b, lx, lz, ry, '查看桌子'); // 花坊工作桌已有插花互動
}
function chair(b, lx, lz, ry = 0, cushion = 0xc44f5e) {
  P(b, 'wood', kernel.RBOX(0.5, 0.08, 0.48, 0.03), lx, 0.47, lz, WOOD, ry);
  P(b, 'cloth', kernel.RBOX(0.44, 0.07, 0.42, 0.03), lx, 0.54, lz, cushion, ry);
  const bx = lx - Math.sin(ry) * 0.24, bz = lz - Math.cos(ry) * 0.24;
  P(b, 'wood', kernel.RBOX(0.5, 0.62, 0.07, 0.03), bx, 0.86, bz, WOOD, ry, -0.1);
  col(b, lx, lz, 0.3, 0.3);
  reg('chair', b, lx, lz, ry, '坐在椅子上');
}
function counter(b, lx, lz, w = 3.2, ry = 0, topCol = 0xa87e52) {
  P(b, 'wood', kernel.BOX(w, 0.95, 0.85), lx, 0.48, lz, 0x8a6844, ry);
  P(b, 'wood', kernel.RBOX(w + 0.24, 0.1, 1.05, 0.03), lx, 1.0, lz, topCol, ry);
  for (let i = 0; i < Math.max(2, w / 0.8); i++)
    P(b, 'beam', kernel.BOX(0.09, 0.8, 0.06),
      lx - w / 2 + 0.4 + i * 0.8, 0.48, lz + (ry ? 0 : 0.45), DARK, ry);
  col(b, lx, lz, (ry ? 0.55 : w / 2 + 0.1), (ry ? w / 2 + 0.1 : 0.55));
  if (!['flowershop','teahouse','inn'].includes(b.type)) reg('counter', b, lx, lz, ry, '查看櫃台'); // 特色櫃台已有專屬互動
}
function shelf(b, lx, lz, ry, R, goods) {
  // 靠牆貨架：兩側板 + 三層板 + 貨品小盒/瓶/花
  const along = ry !== 0; // ry=PI/2 時沿本地 z 排列
  for (const s of [-1, 1])
    P(b, 'beam', kernel.BOX(along ? 0.36 : 0.08, 2.1, along ? 0.08 : 0.36),
      lx + (along ? 0 : s * 0.98), 1.05, lz + (along ? s * 0.98 : 0), DARK);
  for (let lv = 0; lv < 3; lv++) {
    const y = 0.45 + lv * 0.68;
    P(b, 'wood', kernel.BOX(along ? 0.38 : 2.05, 0.07, along ? 2.05 : 0.38), lx, y, lz, WOOD);
    for (let i = 0; i < 6; i++) {
      const off = -0.82 + i * 0.33, gx = lx + (along ? 0 : off), gz = lz + (along ? off : 0);
      const c = goods[(R() * goods.length) | 0];
      if (R() > 0.45) P(b, 'solid', kernel.RBOX(0.2, 0.3 + R() * 0.16, 0.2, 0.03), gx, y + 0.22, gz, c);
      else P(b, 'solid', kernel.lathe([[0.09, 0], [0.13, 0.1], [0.07, 0.34], [0.09, 0.44]], 10), gx, y + 0.04, gz, c);
    }
  }
  col(b, lx, lz, along ? 0.28 : 1.08, along ? 1.08 : 0.28);
  reg('shelf', b, lx, lz, ry, '打開櫃子查看');
}
function bed(b, lx, lz, ry = 0, blanket = 0x7a9ab0) {
  P(b, 'wood', kernel.RBOX(1.15, 0.34, 2.25, 0.05), lx, 0.28, lz, WOOD, ry);
  P(b, 'cloth', kernel.RBOX(1.05, 0.2, 2.1, 0.07), lx, 0.52, lz, CREAM, ry);
  const fx = lx + Math.sin(ry) * 0.35, fz = lz + Math.cos(ry) * 0.35;
  P(b, 'cloth', kernel.RBOX(1.08, 0.14, 1.35, 0.06), fx, 0.6, fz, blanket, ry);
  const hx = lx - Math.sin(ry) * 0.82, hz = lz - Math.cos(ry) * 0.82;
  P(b, 'cloth', kernel.RBOX(0.72, 0.18, 0.44, 0.08), hx, 0.66, hz, 0xffffff, ry);
  P(b, 'beam', kernel.BOX(1.15, 0.95, 0.09), lx - Math.sin(ry) * 1.14, 0.62, lz - Math.cos(ry) * 1.14, DARK, ry);
  col(b, lx, lz, ry ? 1.2 : 0.65, ry ? 0.65 : 1.2);
  reg('bed', b, lx, lz, ry, b.type === 'inn' ? '在旅館床上休息' : '躺在床上休息');
}
function sofa(b, lx, lz, ry = 0, c = 0x5d7d6a) {
  P(b, 'cloth', kernel.RBOX(2.0, 0.5, 0.9, 0.1), lx, 0.42, lz, c, ry);
  P(b, 'cloth', kernel.RBOX(2.0, 0.75, 0.28, 0.1),
    lx - Math.sin(ry) * 0.38, 0.85, lz - Math.cos(ry) * 0.38, c, ry);
  for (const s of [-1, 1])
    P(b, 'cloth', kernel.RBOX(0.3, 0.42, 0.9, 0.09),
      lx + Math.cos(ry) * s * 0.95, 0.72, lz - Math.sin(ry) * s * 0.95, c, ry);
  col(b, lx, lz, ry ? 0.55 : 1.1, ry ? 1.1 : 0.55);
  reg('sofa', b, lx, lz, ry, '坐在沙發上');
}
function fireplace(b, lx, lz, ry = 0) {
  P(b, 'stone', kernel.BOX(1.5, 1.7, 0.55), lx, 0.85, lz, 0xc9a894, ry);
  P(b, 'solid', kernel.BOX(0.85, 0.85, 0.2),
    lx + Math.sin(ry) * 0.24, 0.55, lz + Math.cos(ry) * 0.24, 0x2a2018, ry);
  P(b, 'lamp', kernel.SPH(0.3, 10, 8),
    lx + Math.sin(ry) * 0.3, 0.42, lz + Math.cos(ry) * 0.3, 0xff9a3c, 0, 0, 0, 1, 0.75, 0.6);
  P(b, 'beam', kernel.BOX(1.7, 0.12, 0.7), lx, 1.76, lz, DARK, ry);
  for (const s of [-0.4, 0, 0.4])
    P(b, 'solid', kernel.CYL(0.035, 0.045, 0.26, 8),
      lx + Math.cos(ry) * s, 1.95, lz - Math.sin(ry) * s, 0xf6ecd2);
  col(b, lx, lz, ry ? 0.4 : 0.85, ry ? 0.85 : 0.4);
  reg('fireplace', b, lx, lz, ry, '在壁爐邊取暖');
}
function plant(b, lx, lz, s = 1, flower = 0xff8fb8) {
  P(b, 'solid', kernel.lathe([[0.2, 0], [0.3, 0.06], [0.34, 0.42], [0.38, 0.5]], 12), lx, 0, lz, 0xa86448, 0, 0, 0, s);
  P(b, 'canopy', kernel.SPH(0.38, 10, 8), lx, 0.78 * s, lz, 0x527242, 0, 0, 0, s, s * 0.85, s);
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * kernel.TAU;
    P(b, 'solid', kernel.SPH(0.075, 7, 5), lx + Math.cos(a) * 0.3 * s, (0.82 + (i % 3) * 0.12) * s,
      lz + Math.sin(a) * 0.3 * s, flower);
  }
  col(b, lx, lz, 0.34 * s, 0.34 * s);
  reg('plant', b, lx, lz, 0, '查看盆栽');
}
function candles(b, lx, ly, lz, n = 3) {
  for (let i = 0; i < n; i++) {
    const ox = (i - (n - 1) / 2) * 0.22;
    P(b, 'gold', kernel.CYL(0.05, 0.07, 0.06, 9), lx + ox, ly + 0.03, lz, 0xc9a04d);
    P(b, 'solid', kernel.CYL(0.032, 0.04, 0.3 + (i % 2) * 0.14, 8), lx + ox, ly + 0.2, lz, 0xf6ecd2);
    P(b, 'lamp', kernel.SPH(0.045, 8, 6), lx + ox, ly + 0.42 + (i % 2) * 0.14, lz, 0xffc06a, 0, 0, 0, 0.7, 1.5, 0.7);
  }
}
function teaSet(b, lx, ly, lz) {
  P(b, 'solid', kernel.lathe([[0.02, 0], [0.13, 0.03], [0.16, 0.13], [0.08, 0.22], [0.05, 0.26]], 12), lx, ly, lz, 0x7a9ab0);
  for (const s of [-1, 1]) {
    P(b, 'solid', kernel.CYL(0.075, 0.055, 0.09, 10), lx + s * 0.3, ly + 0.045, lz + 0.12, 0xffffff);
    P(b, 'solid', kernel.CYL(0.062, 0.062, 0.02, 10), lx + s * 0.3, ly + 0.09, lz + 0.12, 0xb85a42);
  }
}
function spot(id, label, b, lx, lz, r = 2.4) {
  const p = localToWorld(b, lx, lz);
  // y＝一樓地面高度，互動高度判定用（上層玩家 |Δy|>=1.8 不觸發）
  kernel.featureSpots.push({ id, label, x: p.x, z: p.z, y: b.gy || 0, r, building: b.id });
}

/* ---------- 一般住家 / 店屋 ---------- */
const GOODS = {
  honey: [0xe8a83c, 0xf2c94c, 0xc47a2e, 0x8a5a34], seeds: [0x7d9a54, 0xa87e52, 0x5d7d46, 0xd8cdb4],
  dye: [0xc44f5e, 0x3f6e8a, 0x7a4fa3, 0x2e6e66], familiar: [0x9fd4c8, 0xf2c94c, 0xe86a7a, 0x8ad4f2],
  perfume: [0xf2a0c0, 0xc4a8e8, 0xa8d4e8, 0xffe6a8], warehouse: [0xa87e52, 0x8a6844, 0xc44f7a, 0xffd23e],
  shop: [0xff8fb8, 0xffd23e, 0x9a7fc9, 0xf4e3ea],
};
function furnishGeneric(b, idx) {
  const R = kernel.mulberry(4700 + idx * 97);
  const pick = a => a[(R() * a.length) | 0];
  const hw = b.w / 2 - 0.55, hd = b.d / 2 - 0.55;
  const goods = GOODS[b.type] || GOODS.shop;
  const stair = b.floors > 1; // 多層：左牆樓梯區（約 2.9m 寬）全淨空
  /* 2026-12-29 擴大後分區佈置：入口走道（門心 ±1.05m、front→center）不放家具；
   * 家具靠牆分區（臥眠/起居/餐桌/書牆），彼此留 >=0.55m 間距、主走道 >=1.5m。 */
  if (b.type === 'house') {
    // 2026-12-29b 大室內分區：餐桌前區 / 起居中區（壁爐+沙發）/ 臥眠+書牆後區，區間留白 >=2m
    const tx = stair ? -hw + 4.3 : -hw + 2.3;        // 餐桌區（避樓梯）
    const tz = hd * 0.38;
    table(b, tx, tz, 2.0, 1.15); chair(b, tx + 1.25, tz, -Math.PI / 2); chair(b, tx, tz - 1.0, 0);
    if (hd > 4.6) chair(b, tx - 0.55, tz + 1.0, Math.PI); // 深夠才放前椅，縮深屋不擋門內落點
    teaSet(b, tx, 0.81, tz);
    bed(b, hw - 1.05, -hd + 1.55, 0, pick([0x7a9ab0, 0xc48a9a, 0x7d9a7a, 0xb08ac4])); // 臥眠區右後
    bed(b, hw - 3.15, -hd + 1.55, 0, pick([0x7d9a7a, 0xb08ac4, 0x7a9ab0]));           // 第二張床（客床，床間留取消落點）
    fireplace(b, hw - 0.15, -hd * 0.02, -Math.PI / 2); // 壁爐右牆中段
    sofa(b, hw - 2.35, -hd * 0.02, Math.PI / 2, pick([0x5d7d6a, 0x8a5a6a, 0x54627a])); // 起居沙發面壁爐，中間留 1.4m
    shelf(b, -0.4, -hd + 0.28, 0, R, [0xc44f5e, 0x3f6e8a, 0xe8a83c, 0x5d7d46, 0x7a4fa3]); // 書牆後牆
    if (!stair) shelf(b, -hw + 0.28, -hd * 0.25, Math.PI / 2, R, goods); // 無樓梯才用左牆
    plant(b, hw - 0.65, hd * 0.55, 1.1, pick([0xff8fb8, 0xffd23e])); // 前區右角盆栽（避門口走道）
    // 門口走道淨空：盆栽/木箱避開門心 ±1.6m（2026-12-29 逐棟驗證）
    const doorX=b.doorX||0;
    const plantX=(stair ? -hw + 3.35 : -hw + 0.6);
    const plantFinalX=[plantX,hw-2.1,-hw+1.0,hw-3.4].find(x=>Math.abs(x-doorX)>=1.9) ?? plantX;
    plant(b, plantFinalX, hd - 0.6, 1, pick([0xff8fb8, 0xffd23e, 0xffffff]));
    // 木箱候選位：同時避門心走道與盆栽（逐棟驗證 house12 門內點）
    const crateX=[hw-0.65,-hw+3.4,hw-3.6,-hw+1.0].find(x=>Math.abs(x-doorX)>=1.9&&Math.abs(x-plantFinalX)>=1.2) ?? hw-0.65;
    kernel.crate(b.base, crateX, 0, hd - 0.65, R() * 0.6, 0.9, pick(goods));
    col(b, crateX, hd - 0.65, 0.45, 0.45); reg('crate', b, crateX, hd - 0.65, 0, '打開木箱查看');
  } else if (b.type === 'warehouse') {
    for (let i = 0; i < 8; i++) {                     // 貨箱區：2.1m 網格、走道寬敞
      const lx = (stair ? -hw + 3.9 : -hw + 1.2) + (i % 4) * 2.1, lz = -hd + 1.2 + ((i / 4) | 0) * 2.7;
      if (lx > hw - 1.5) continue;                    // 右牆貨架前留走道
      kernel.crate(b.base, lx, 0, lz, R() * 0.8, 1.05, pick(goods));
      if (i % 2) kernel.crate(b.base, lx + 0.1, 0.52, lz, R() * 0.8, 0.9, pick(goods));
      col(b, lx, lz, 0.55, 0.5); reg('crate', b, lx, lz, 0, '打開木箱查看');
    }
    shelf(b, hw - 0.28, -hd * 0.3, Math.PI / 2, R, goods);
    shelf(b, hw - 0.28, hd * 0.35, Math.PI / 2, R, goods);
    table(b, 0.7, hd - 1.6, 1.7, 1.0); chair(b, 0.7, hd - 2.55, 0); // 盤點桌前區
    plant(b, hw - 0.6, hd - 0.6, 0.9, 0xffd23e);
  } else { // 一般店屋：櫃台後區 / 兩側貨架 / 中央展示桌，入口到櫃台走道全淨空
    counter(b, 0, -hd + 1.4, Math.min(6.2, b.w - 3.4));
    if (!stair) { shelf(b, -hw + 0.28, -hd * 0.35, Math.PI / 2, R, goods);
      shelf(b, -hw + 0.28, hd * 0.32, Math.PI / 2, R, goods); }
    shelf(b, hw - 0.28, -hd * 0.35, Math.PI / 2, R, goods);
    shelf(b, hw - 0.28, hd * 0.32, Math.PI / 2, R, goods);
    // 展示桌兩張沿右側成列，入口→櫃台中央走道（寬約 3m）全淨空
    table(b, hw - 2.5, hd * 0.3, 1.9, 1.1); chair(b, hw - 2.5, hd * 0.3 + 1.05, Math.PI);
    table(b, hw - 2.5, -hd * 0.32, 1.9, 1.1); chair(b, hw - 2.5, -hd * 0.32 - 1.05, 0);
    for (let i = 0; i < 4; i++)
      kernel.flowerBucket(b.base, -1.7 + i * 1.15, 1.06, -hd + 1.4, pick(goods), 0.85);
    plant(b, Math.abs(hw-0.6-(b.doorX||0))<1.7 ? hw - 2.2 : hw - 0.6, hd - 0.6, 1.05, pick(goods));
    if (!stair) { kernel.crate(b.base, -hw + 0.7, 0, hd - 0.65, 0.3, 0.95, pick(goods));
      col(b, -hw + 0.7, hd - 0.65, 0.48, 0.45); reg('crate', b, -hw + 0.7, hd - 0.65, 0, '打開木箱查看'); }
  }
}

/* ---------- 特色室內 ---------- */
function furnishFlowershop(b) {
  const R = kernel.mulberry(8801);
  const hw = b.w / 2 - 0.55, hd = b.d / 2 - 0.55;
  counter(b, 0.3, -hd + 1.4, Math.min(7.0, b.w - 3.2));
  const cols = [0xff8fb8, 0xffd23e, 0xe86a5e, 0x9a7fc9, 0xffffff, 0x6f9fd8];
  for (let i = 0; i < 5; i++)
    kernel.flowerBucket(b.base, -2.1 + i * 1.2, 1.06, -hd + 1.4, cols[i % 6], 0.95);
  if (b.floors < 2) shelf(b, -hw + 0.28, -hd * 0.3, Math.PI / 2, R, cols);
  shelf(b, hw - 0.28, -hd * 0.38, Math.PI / 2, R, cols);
  shelf(b, hw - 0.28, hd * 0.28, Math.PI / 2, R, cols);
  // 右側展示桌（花束陳列），與工作桌留 2m+ 走道
  table(b, hw - 2.3, -hd * 0.05, 1.1, 2.6, Math.PI / 2);
  for (let i = 0; i < 3; i++)
    kernel.flowerBucket(b.base, hw - 2.3, 0.81, -hd * 0.05 - 0.8 + i * 0.8, cols[(i + 3) % 6], 0.75);
  // 中央插花工作桌（小遊戲點）：花材、花瓶、緞帶捲；前區留大片迎賓空地
  const wz = hd * 0.22;
  table(b, -0.4, wz, 3.6, 1.45);
  for (let i = 0; i < 4; i++)
    kernel.flowerBucket(b.base, -1.65 + i * 0.85, 0.81, wz - 0.28, cols[(i + 2) % 6], 0.72);
  P(b, 'solid', kernel.lathe([[0.05, 0], [0.14, 0.06], [0.09, 0.3], [0.12, 0.42]], 12), 0.95, 0.81, wz + 0.32, 0x9fd4e8);
  for (let i = 0; i < 3; i++)
    P(b, 'cloth', kernel.CYL(0.09, 0.09, 0.16, 12), -0.9 + i * 0.28, 0.89, wz + 0.38, cols[i], 0, Math.PI / 2);
  chair(b, -1.5, wz + 1.35, Math.PI, 0xff8fb8); chair(b, 0.7, wz + 1.35, Math.PI, 0xffd23e);
  // 吊掛花環
  for (const wz2 of [-hd + 0.55, hd * 0.22]) for (let i = 0; i < 3; i++) {
    const lx = -2.3 + i * 2.3;
    P(b, 'beam', kernel.CYL(0.012, 0.012, 0.6, 5), lx, 3.45, wz2, DARK);
    P(b, 'canopy', kernel.TOR(0.34, 0.1), lx, 2.95, wz2, 0x4f7040);
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * kernel.TAU;
      P(b, 'solid', kernel.SPH(0.075, 7, 5), lx + Math.cos(a) * 0.35, 2.95 + Math.sin(a) * 0.35, wz2 + 0.11, cols[k % 6]);
    }
  }
  if (b.floors < 2) plant(b, -hw + 0.55, hd - 0.55, 1.15, 0xe86a7a);
  plant(b, Math.abs(hw-0.55-(b.doorX||0))<1.7 ? hw - 2.2 : hw - 0.55, hd - 0.55, 1.15, 0x9a7fc9);
  spot('bouquet', '插花工作桌（選花配色）', b, -0.4, hd * 0.22 + 1.5, 2.4);
  spot('flowershop-counter', '向芙蘿拉買花', b, 0.3, -hd + 2.5, 2.4);
}
function furnishTeahouse(b) {
  const R = kernel.mulberry(8802);
  const hw = b.w / 2 - 0.55, hd = b.d / 2 - 0.55;
  counter(b, 0.3, -hd + 1.3, Math.min(6.0, b.w - 3.0), 0, 0x6a4c2c);
  shelf(b, 0, -hd + 0.25, 0, R, [0x7a9ab0, 0xf4ecd8, 0xb85a42, 0x5d7d46]);
  teaSet(b, -1.1, 1.06, -hd + 1.3); teaSet(b, 1.5, 1.06, -hd + 1.3);
  candles(b, 0.2, 1.06, -hd + 1.3, 3);
  // 低桌 + 坐墊 x3
  for (const [lx, lz] of [[-hw + 3.7, -hd * 0.38], [hw - 2.1, -hd * 0.12], [-0.9, hd * 0.18], [2.9, hd * 0.42]]) { // 低桌四區分散、避樓梯與入口走道，桌間 >=2.4m
    P(b, 'wood', kernel.RBOX(1.5, 0.09, 0.95, 0.03), lx, 0.42, lz, 0x7a5a3c);
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      P(b, 'beam', kernel.CYL(0.04, 0.05, 0.4, 8), lx + sx * 0.62, 0.2, lz + sz * 0.36, DARK);
    teaSet(b, lx, 0.47, lz);
    for (const s of [-1, 1])
      P(b, 'cloth', kernel.RBOX(0.58, 0.14, 0.58, 0.06), lx + s * 0.45, 0.1, lz + 0.85,
        s < 0 ? 0xc44f5e : 0x2e6e66);
    col(b, lx, lz, 0.85, 0.6);
    reg('table', b, lx, lz, 0, '查看茶桌');
    for (const s of [-1, 1]) { const sp = reg('chair', b, lx + s * 0.45, lz + 0.85, Math.PI, '坐在坐墊上');
      const spot = kernel.furnitureSpots[kernel.furnitureSpots.length - 1]; spot.yOff = -0.38; }
  }
  // 說書角：屏風 + 捲軸架
  P(b, 'cloth', kernel.BOX(2.2, 1.9, 0.07), 1.35, 1.0, -hd + 0.5, 0xf2e3c8, 0.25);
  P(b, 'beam', kernel.BOX(2.3, 0.09, 0.1), 1.35, 1.98, -hd + 0.5, DARK, 0.25);
  shelf(b, hw - 0.28, -hd + 1.55, Math.PI / 2, R, [0xf4ecd8, 0xc44f5e, 0x3f6e8a]);
  plant(b, Math.abs(hw-0.55-(b.doorX||0))<1.7 ? hw - 2.2 : hw - 0.55, hd - 0.55, 1.1, 0xffffff);
  if (b.floors < 2) plant(b, -hw + 0.55, hd - 0.55, 1.0, 0xffb7cf);
  spot('tea', '品茶聽故事', b, 0.3, -hd + 2.4, 2.4);
}
function furnishInn(b) {
  const R = kernel.mulberry(8803);
  const hw = b.w / 2 - 0.55, hd = b.d / 2 - 0.55; // 13 x 9
  // 櫃檯（後中，左牆留給實體樓梯）+ 存檔水晶台
  counter(b, 0.2, -hd + 1.45, 7.2);
  shelf(b, -1.6, -hd + 0.28, 0, R, [0xf2c94c, 0x7a9ab0, 0xc44f5e, 0xf4ecd8]);
  shelf(b, 1.9, -hd + 0.28, 0, R, [0x7a9ab0, 0xf4ecd8, 0x5d7d46, 0xf2c94c]);
  P(b, 'stone', kernel.lathe([[0.34, 0], [0.26, 0.2], [0.2, 0.85], [0.3, 1.0]], 14), 5.6, 0, -hd + 1.45, 0xe2d8c2);
  P(b, 'crystal', kernel.lathe([[0.001, 0], [0.2, 0.18], [0.26, 0.5], [0.1, 0.85], [0.001, 1.05]], 10),
    5.6, 1.02, -hd + 1.45, 0x8ad4f2);
  col(b, 5.6, -hd + 1.45, 0.42, 0.42);
  candles(b, -1.6, 1.06, -hd + 1.45, 3);
  teaSet(b, 1.9, 1.06, -hd + 1.45);
  // 壁爐（右牆）+ 沙發
  fireplace(b, hw - 0.15, -2.2, -Math.PI / 2);
  sofa(b, hw - 2.4, -2.2, Math.PI / 2, 0x8a5a6a);
  sofa(b, hw - 2.4, 1.6, Math.PI / 2, 0x5d7d6a);   // 第二組起居沙發
  shelf(b, hw - 0.28, hd - 1.6, Math.PI / 2, R, [0xc44f5e, 0x3f6e8a, 0xe8a83c, 0xf4ecd8]); // 前右書架
  // 餐桌 x4
  for (const [lx, lz] of [[-5.4, -0.6], [-1.6, 2.4], [2.6, -0.9], [5.9, 2.9]]) { // 餐廳區四桌大分散、走道 >=2.2m
    table(b, lx, lz, 1.6, 1.05);
    chair(b, lx - 0.5, lz + 0.85, Math.PI); chair(b, lx + 0.5, lz - 0.85, 0);
    teaSet(b, lx, 0.81, lz);
    kernel.flowerBucket(b.base, lx + 0.55, 0.81, lz - 0.25, 0xff8fb8, 0.6);
  }
  // 客房在二、三樓（實體樓梯左牆，見 furnishUpper）
  // 左前為樓梯起步區，不放盆栽
  plant(b, hw - 0.6, hd - 0.6, 1.25, 0xffd23e);
  plant(b, -3.6, hd - 0.65, 1.15, 0xff8fb8);        // 前區左盆栽（避門心與樓梯起步）
  spot('inn-rest', '在旅店休息・存檔', b, 0.2, -hd + 2.6, 2.6);
  spot('inn-save', '存檔水晶', b, 5.6, -hd + 2.5, 2.1);
}
function furnishChapel(b) {
  const hw = b.w / 2 - 0.55, hd = b.d / 2 - 0.55; // 15 x 20，祭壇在 -Z 端
  // 長椅排 x4 兩側（2026-12-29b）：中央走道 3.2m、排距 3.1m、側走道約 1.6m
  for (let r = 0; r < 4; r++) for (const s of [-1, 1]) {
    const lx = s * 3.95, lz = 6.6 - r * 3.1;
    P(b, 'wood', kernel.RBOX(4.7, 0.12, 0.55, 0.04), lx, 0.5, lz, 0x8a6844);
    P(b, 'wood', kernel.RBOX(4.7, 0.72, 0.1, 0.04), lx, 0.92, lz + 0.34, 0x7a5a3c, 0, -0.12);
    for (const e of [-1.9, 0, 1.9])
      P(b, 'beam', kernel.BOX(0.12, 0.5, 0.5), lx + e, 0.25, lz, DARK);
    P(b, 'chapelRed', kernel.RBOX(4.5, 0.07, 0.44, 0.03), lx, 0.59, lz, 0xa8324a); // #A8324A
    col(b, lx, lz + 0.1, 2.4, 0.45);
    reg('chair', b, lx, lz, Math.PI, '坐在長椅上');
  }
  // 祭壇 + 花拱 + 燭台
  P(b, 'stone', kernel.BOX(4.6, 0.35, 1.7), 0, 0.55, -hd + 1.35, 0xece2cc);
  P(b, 'cloth', kernel.BOX(4.7, 0.5, 1.75), 0, 0.82, -hd + 1.35, 0xf8f4ee);
  P(b, 'chapelRed', kernel.BOX(1.8, 0.56, 1.78), 0, 0.82, -hd + 1.35, 0xa8324a);
  P(b, 'chapelGold', kernel.BOX(4.72, 0.08, 0.12), 0, 1.1, -hd + 2.2, 0xd4af5a); // #D4AF5A 祭壇金邊
  col(b, 0, -hd + 1.35, 2.4, 0.95); reg('altar', b, 0, -hd + 1.35, 0, '查看祭壇');
  candles(b, -1.7, 1.08, -hd + 1.35, 3); candles(b, 1.7, 1.08, -hd + 1.35, 3);
  kernel.flowerBucket(b.base, -0.7, 1.08, -hd + 1.2, 0xffffff, 0.9);
  kernel.flowerBucket(b.base, 0.7, 1.08, -hd + 1.2, 0xffb7cf, 0.9);
  const altarLeaves = [];
  for (const s of [-1, 1]) {
    P(b, 'beam', kernel.CYL(0.08, 0.1, 3.9, 9), s * 2.9, 1.95, -hd + 0.95, DARK);
    const vinePts = [];
    for (let i = 0; i <= 24; i++) { const t = i / 24, a = t * 11 + s;
      vinePts.push([s * 2.9 + Math.cos(a) * 0.15, 0.35 + t * 3.6, -hd + 0.95 + Math.sin(a) * 0.15]); }
    P(b, 'canopy', kernel.tube(vinePts, 0.06, 36), 0, 0, 0, 0x4a6a3a); // 主藤半徑 .06
    for (let i = 0; i < 26; i++) { const t = i / 26, a = t * 11 + s;
      altarLeaves.push({ x: s * 2.9 + Math.cos(a) * 0.22, y: 0.45 + t * 3.5,
        z: -hd + 0.95 + Math.sin(a) * 0.22, ry: a, rx: (i % 5 - 2) * 0.3, rz: (i % 3 - 1) * 0.4,
        s: 1.05, col: i % 4 === 0 ? (i % 8 ? 0xffb7cf : 0xffffff) : 0x5d7d46 }); }
    col(b, s * 2.9, -hd + 0.95, 0.3, 0.3);
  }
  const archPts = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14, a = Math.PI * (1 - t);
    archPts.push([Math.cos(a) * 2.9, 3.9 + Math.sin(a) * 1.5, -hd + 0.95]);
  }
  P(b, 'beam', kernel.tube(archPts, 0.06, 28), 0, 0, 0, DARK);
  P(b, 'canopy', kernel.tube(archPts.map((p, i) => [p[0], p[1] + Math.sin(i * 1.6) * 0.1,
    p[2] + Math.cos(i * 1.6) * 0.12]), 0.06, 36), 0, 0, 0, 0x4a6a3a); // 主藤 .06
  for (let i = 0; i < 44; i++) { const t = i / 44, a = Math.PI * (1 - t);
    altarLeaves.push({ x: Math.cos(a) * 2.9 + Math.sin(i * 2.3) * 0.14,
      y: 3.9 + Math.sin(a) * 1.5 + Math.cos(i * 1.9) * 0.13, z: -hd + 0.95 + Math.sin(i * 2.7) * 0.16,
      ry: i * 0.7, rx: (i % 5 - 2) * 0.28, rz: (i % 3 - 1) * 0.35, s: 1.1,
      col: i % 4 === 0 ? 0xffb7cf : (i % 4 === 2 ? 0xffffff : 0x5d7d46) }); }
  if (kernel.vineLeaves) kernel.vineLeaves(b.base, altarLeaves); // 扁葉片 InstancedMesh 取代圓球
  // 管風琴（側牆）
  const ox = -hw + 0.55, oz = -hd + 3.4;
  P(b, 'wood', kernel.BOX(0.85, 1.25, 2.2), ox, 0.68, oz, 0x6a4c2c);
  P(b, 'cloth', kernel.BOX(0.5, 0.09, 1.7), ox + 0.5, 0.98, oz, 0xffffff);
  for (let i = 0; i < 9; i++)
    P(b, 'gold', kernel.CYL(0.055, 0.07, 1.5 + Math.sin(i / 8 * Math.PI) * 1.5, 9),
      ox - 0.15, 1.3 + (1.5 + Math.sin(i / 8 * Math.PI) * 1.5) / 2, oz - 0.95 + i * 0.24, 0xd8b86a);
  col(b, ox, oz, 0.55, 1.2); reg('organ', b, ox, oz, Math.PI / 2, '查看管風琴');
  // 鐘繩（門邊）+ 許願台 + 花盆走道
  P(b, 'beam', kernel.CYL(0.03, 0.03, 5.6, 7), hw - 0.55, 3.9, hd - 1.3, 0x8a7a5c);
  P(b, 'cloth', kernel.CONE(0.14, 0.42, 9), hw - 0.55, 1.0, hd - 1.3, 0xc44f5e, 0, Math.PI);
  col(b, hw - 0.55, hd - 1.3, 0.25, 0.25);
  P(b, 'stone', kernel.lathe([[0.42, 0], [0.3, 0.25], [0.24, 0.8], [0.4, 0.95]], 14), 4.4, 0, -hd + 2.8, 0xe2d8c2);
  P(b, 'crystal', kernel.SPH(0.21, 14, 11), 4.4, 1.22, -hd + 2.8, 0xffc4dc);
  col(b, 4.4, -hd + 2.8, 0.45, 0.45);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) // 花盆靠側牆，不佔中央/側走道
    plant(b, s * (hw - 0.55), 7.4 - i * 3.1, 1.05, i % 2 ? 0xffffff : 0xffb7cf);
  spot('chapel-wish', '在祭壇前許願', b, 0, -hd + 3.1, 2.6);
  spot('chapel-bell', '拉鐘繩敲鐘', b, hw - 0.55, hd - 1.3, 2.2);
}
function furnishGreenhouse(b) {
  const hw = b.w / 2 - 0.5, hd = b.d / 2 - 0.5; // 5 x 7
  // 兩排種植床
  for (const s of [-1, 1]) {
    const lx = s * 1.58;
    P(b, 'wood', kernel.BOX(1.28, 0.55, 4.6), lx, 0.32, -0.5, 0x8a6844); // 床窄一點、中央走道 1.88m
    P(b, 'solid', kernel.BOX(1.14, 0.16, 4.44), lx, 0.66, -0.5, 0x3d2c1e);
    col(b, lx, -0.5, 0.72, 2.4); reg('plant', b, lx, -0.5, 0, '查看種植床');
    for (let i = 0; i < 14; i++) {
      const lz = -2.5 + i * 0.32, ox = ((i * 37) % 3 - 1) * 0.38;
      P(b, 'canopy', kernel.SPH(0.21, 8, 6), lx + ox, 0.92, lz, i % 2 ? 0x4f7d42 : 0x5d8a4c, 0, 0, 0, 1, 0.8, 1);
    }
  }
  // 可開花花苞（InstancedMesh，澆水後放大綻放；1 draw call）
  const budGeo = kernel.prepGeo(kernel.SPH(0.16, 10, 8), kernel.M(0, 0, 0, 0, 0, 0, 1, 1.25, 1), 0xffffff);
  const buds = new kernel.THREE.InstancedMesh(budGeo,
    new kernel.THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55,
      emissive: 0xff8fb8, emissiveIntensity: 0.18 }), 28);
  const cols = [0xff8fb8, 0xffd23e, 0x9a7fc9, 0xffffff, 0xe86a5e, 0x6f9fd8];
  const cTmp = new kernel.THREE.Color(), spots = [];
  let bi = 0;
  for (const s of [-1, 1]) for (let i = 0; i < 14; i++) {
    const lx = s * 1.58 + ((i * 53) % 3 - 1) * 0.34, lz = -2.5 + i * 0.32;
    const p = localToWorld(b, lx, lz);
    spots.push({ x: p.x, y: 1.12, z: p.z });
    buds.setColorAt(bi, cTmp.set(cols[bi % 6]));
    buds.setMatrixAt(bi, kernel.M(p.x, 1.12, p.z, 0, 0, 0, 0.45));
    bi++;
  }
  buds.instanceMatrix.setUsage(kernel.THREE.DynamicDrawUsage);
  buds.frustumCulled = false;
  kernel.scene.add(buds);
  kernel.anim.greenhouseBloom = { mesh: buds, spots, bloom: 0.45, target: 0.45 };
  // 育苗工作台 + 澆水壺 + 吊盆
  table(b, 0, -hd + 0.75, 2.4, 0.95);
  for (let i = 0; i < 3; i++)
    kernel.flowerBucket(b.base, -0.75 + i * 0.75, 0.81, -hd + 0.75, cols[i * 2 % 6], 0.7);
  P(b, 'metal', kernel.lathe([[0.16, 0], [0.22, 0.1], [0.18, 0.34], [0.1, 0.42]], 12), 1.0, 0, 2.2, 0x7a9ab0); // 避門口走道
  P(b, 'metal', kernel.tube([[1.0, 0.3, 2.2], [1.3, 0.42, 2.35], [1.5, 0.3, 2.45]], 0.035, 10), 0, 0, 0, 0x7a9ab0);
  col(b, 1.0, 2.2, 0.35, 0.35);
  for (let i = 0; i < 4; i++) {
    const lx = -1.5 + (i % 2) * 3, lz = -1.8 + ((i / 2) | 0) * 2.6;
    P(b, 'beam', kernel.CYL(0.012, 0.012, 0.7, 5), lx, 2.95, lz, DARK);
    P(b, 'solid', kernel.lathe([[0.08, -0.24], [0.26, -0.18], [0.3, 0]], 11), lx, 2.62, lz, 0xa86448);
    P(b, 'canopy', kernel.SPH(0.3, 9, 7), lx, 2.72, lz, 0x527242, 0, 0, 0, 1, 0.75, 1);
    P(b, 'solid', kernel.SPH(0.08, 7, 5), lx + 0.18, 2.6, lz + 0.1, cols[i % 6]);
  }
  plant(b, -hw + 0.45, hd - 0.45, 1.1, 0xffd23e);
  plant(b, hw - 0.45, hd - 0.45, 1.1, 0xe86a7a);
  spot('greenhouse-water', '澆水催花', b, 0, 1.9, 2.6);
}


/* ---------- 上層樓板 + 實體樓梯（多層建築） ----------
 * 幾何與支撐高度共用 expansion-logic 的 stairGeom/floorY/supportLocalY，
 * 畫出來的踏階與 movement 踩到的斜面同一組參數，不穿模。
 * 樓板在樓梯 strip 上留開口；開口邊加欄杆（帶高度碰撞）。 */
function furnishUpper(b, idx) {
  if ((b.floors | 0) < 2) return;
  const L = kernel.ExpansionLogic;
  const g = L.stairGeom(b);
  const hw = b.w / 2 - 0.55, hd = b.d / 2 - 0.55;
  const R = kernel.mulberry(9100 + idx * 131);
  const pick = a => a[(R() * a.length) | 0];
  for (let f = 1; f < b.floors; f++) {
    const yTop = L.floorY(f), yBot = L.floorY(f - 1);
    const strip = f % 2 === 1 ? g.stripA : g.stripB;
    const up = f % 2 === 1; // true: 往後爬升
    // 樓板（分段避開樓梯開口 strip 的爬升段）
    const slab = (lx, lz, w, d) => {
      if (w < 0.05 || d < 0.05) return;
      P(b, 'woodShell', kernel.scaleUV(kernel.BOX(w, 0.16, d), w * 0.3, d * 0.3), lx, yTop - 0.08, lz, 0xa87e52); // 樓板透視（下層看上來）
      P(b, 'beam', kernel.BOX(w, 0.1, 0.12), lx, yTop - 0.2, lz + d / 2 - 0.06, DARK);
    };
    const ox0 = strip - L.STAIR_W / 2, ox1 = strip + L.STAIR_W / 2;
    slab((-g.hw + ox0) / 2, 0, ox0 + g.hw - 0.2, b.d - 0.4);            // 開口左
    slab((ox1 + g.hw) / 2, 0, g.hw - ox1 - 0.2, b.d - 0.4);             // 開口右
    slab(strip, (g.bot + g.hd) / 2, L.STAIR_W, g.hd - g.bot - 0.2);      // 開口前段實心
    slab(strip, (g.top - g.hd) / 2, L.STAIR_W, g.top + g.hd - 0.2);      // 開口後段平台
    // 踏階（實體）+ 踢板 + 斜樑 stringer + 每 3 階欄杆柱 + 扶手
    const steps = Math.round((yTop - yBot) / 0.25);
    const riser = (yTop - yBot) / steps, railX = strip + L.STAIR_W / 2 - 0.05;
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const lz = up ? g.bot - t * g.run : g.top + t * g.run;
      const ly = yBot + t * (yTop - yBot);
      P(b, 'wood', kernel.RBOX(L.STAIR_W, 0.09, g.run / steps + 0.07, 0.02), strip, ly - 0.045, lz, 0xb08a5e);
      // 踢板：整高 riser，封住踏階前緣
      P(b, 'beam', kernel.BOX(L.STAIR_W, riser, 0.05), strip, ly - riser / 2,
        lz + (up ? 1 : -1) * (g.run / steps / 2), DARK);
      if (i % 3 === 0 || i === steps - 1) // 每 3 階一根欄杆柱（末階補柱）
        P(b, 'beam', kernel.CYL(0.034, 0.034, 0.92, 7), railX, ly + 0.46, lz, DARK);
    }
    { // 斜樑 stringer：兩側斜板跟踏階斜面平行（rx 符號依爬升方向）
      const slopeLen = Math.hypot(g.run, yTop - yBot);
      const ang = Math.atan2(yTop - yBot, g.run) * (up ? 1 : -1);
      const midZ = (g.bot + g.top) / 2, midY = (yBot + yTop) / 2 - 0.22;
      for (const sx of [-1, 1])
        P(b, 'beam', kernel.BOX(0.07, 0.34, slopeLen), strip + sx * (L.STAIR_W / 2 - 0.035),
          midY, midZ, DARK, 0, ang);
    }
    const railPts = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      const lz = up ? g.bot - t * g.run : g.top + t * g.run;
      const ly = yBot + t * (yTop - yBot);
      railPts.push([railX, ly + 0.92, lz]);
    }
    P(b, 'beam', kernel.tube(railPts, 0.045, 16), 0, 0, 0, DARK);
    // 樓板開口欄杆（上層防墜，碰撞只在該樓層高度）
    Y0 = yTop;
    const edgeX = ox1 + 0.04, midZ = (g.bot + g.top) / 2;
    for (let i = 0; i <= 5; i++) {
      const lz = g.top + (g.bot - g.top) * i / 5;
      P(b, 'beam', kernel.CYL(0.035, 0.035, 0.95, 7), edgeX, 0.48, lz, DARK);
    }
    P(b, 'beam', kernel.tube([[edgeX, 0.97, g.top], [edgeX, 0.97, g.bot]], 0.05, 4), 0, 0, 0, DARK);
    P(b, 'beam', kernel.tube([[edgeX, 0.55, g.top], [edgeX, 0.55, g.bot]], 0.03, 4), 0, 0, 0, DARK);
    col(b, edgeX, midZ, 0.09, (g.bot - g.top) / 2);
    // 上層房間佈置（臥房/客房/儲藏，依建築類型）
    P(b, b.type === 'inn' ? 'carpetInn' : 'cloth',
      kernel.BOX(Math.min(b.w - 4.2, 6.6), 0.035, Math.min(b.d - 3.4, 5.0)),
      1.2, 0.055, -0.2, b.type === 'inn' ? 0x7e5e82 : pick([0xc44f5e, 0x2e6e66, 0x7a4fa3, 0x3f6e8a]));
    bed(b, hw - 1.05, -hd + 1.55, 0, pick([0xc48a9a, 0x7a9ab0, 0x7d9a7a]));
    bed(b, hw - 3.15, -hd + 1.55, 0, pick([0x7a9ab0, 0xb08ac4, 0x7d9a7a])); // 第二張床（大房間，床間留落點）
    if (b.type === 'inn') bed(b, hw - 4.7, -hd + 1.55, 0, pick([0xb08ac4, 0xc48a9a])); // 旅館客房三床
    table(b, -0.6, hd * 0.12, 1.8, 1.05); chair(b, -0.6, hd * 0.12 + 1.0, Math.PI, pick([0xc44f5e, 0x2e6e66, 0xe8a83c]));
    chair(b, 0.75, hd * 0.12, -Math.PI / 2, pick([0x2e6e66, 0xe8a83c, 0xc44f5e]));
    teaSet(b, -0.6, 0.81, hd * 0.12);
    shelf(b, hw - 0.28, hd * 0.3, Math.PI / 2, R, [0xc44f5e, 0x3f6e8a, 0xe8a83c, 0x5d7d46]); // 與床尾留白
    plant(b, hw - 0.55, hd - 0.55, 1.05, pick([0xff8fb8, 0xffd23e, 0xffffff]));
    candles(b, -1.15, 0.81, hd * 0.12 - 0.2, 2);
    sofa(b, 2.4, hd - 0.95, Math.PI, pick([0x5d7d6a, 0x8a5a6a, 0x54627a])); // 閱讀角前區
    // 上層吊燈 + 內窗光面
    P(b, 'beam', kernel.CYL(0.018, 0.018, 0.7, 6), 1.2, 3.15, 0, DARK);
    P(b, 'lamp', kernel.lathe([[0.001, -0.18], [0.14, -0.12], [0.18, 0], [0.14, 0.12], [0.001, 0.18]], 11),
      1.2, 2.7, 0, 0xffd9a0);
    kernel.lanternPts.push(new kernel.V3(b.x, b.gy + yTop + 2.7, b.z));
    for (const sd of [-1, 1])
      kernel.put('win', new kernel.THREE.PlaneGeometry(1.0, 1.4),
        kernel.MM(b.base, kernel.M(sd * (b.w / 2 - 0.32), yTop + 1.55, 0, sd > 0 ? -Math.PI / 2 : Math.PI / 2)), 0xffffff);
    Y0 = 0;
  }
}

/* ---------- 組裝入口（flushBatches 之前呼叫） ---------- */
function furnishInteriors() {
  kernel.featureSpots = [];
  kernel.furnitureSpots = kernel.furnitureSpots || []; // 露台椅已在 buildTown 登記，保留
  kernel.buildings.forEach((b, i) => {
    if (b.type === 'flowershop') furnishFlowershop(b);
    else if (b.type === 'teahouse') furnishTeahouse(b);
    else if (b.type === 'inn') furnishInn(b);
    else if (b.type === 'chapel') furnishChapel(b);
    else if (b.type === 'greenhouse') furnishGreenhouse(b);
    else furnishGeneric(b, i);
    furnishUpper(b, i);
    if (!b.name) b.name = (b.type === 'house' ? '花街住家' : '花街店屋') + '・' + (i + 1) + '號';
  });
}

export function register(context) {
  kernel = context;
  kernel.localToWorld = localToWorld;
  kernel.worldToLocal = worldToLocal;
  kernel.buildingAt = buildingAt;
  kernel.doorWorld = doorWorld;
  kernel.furnishInteriors = furnishInteriors;
}
export async function init(context) {
  kernel = context;
  kernel.featureSpots = [];
  kernel.furnitureSpots = kernel.furnitureSpots || [];
}
