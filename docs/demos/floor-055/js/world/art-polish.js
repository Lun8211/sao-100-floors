/**
 * 第 55 層 鋼鐵要塞格朗札姆 — 美術補強（Gemini 回饋 2026-12-15）
 * 職責：參考圖 floor055-granzam-snow.jpg 的場景元素——積雪前景拱門（廣場南口
 *       + 東西城門外）、火盆列（大道/廣場/總部台階/城門橋）、血盟紅旗垂旗與
 *       飄旗、雪冠松樹、冰柱與城牆/屋脊積雪。
 * 效能：靜態件走 merged buckets（init 結尾 flushBuckets）；火焰/冰柱/松樹/
 *       牆頭雪帽用 InstancedMesh（各 1 draw call）；火光暈用單一 Points。
 *       火焰閃爍掛在 applySky 每幀更新（16 個 instance matrix，克制）。
 * 動線：全部不加碰撞、不擋主動線（拱門柱在大道路緣外、火盆/松樹在路側）。
 * 依賴（kernel 共享）：MAT, THREE, V3, bannerPole, box, cone, cyl, flag,
 *       flushBuckets, lathe, makeTex, scene, solid, sph, std, texBannerRed, torus
 * 匯出（kernel 共享）：artPolish（驗收用計數）
 */

let kernel;
let flames, flameData, glowMat, streamers;

function arch(cx, cz, ry, snowy) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const L = (lx, lz) => [cx + lx * c + lz * s, cz - lx * s + lz * c];
  [-1, 1].forEach(function (sd) {
    const p = L(sd * 5.4, 0);
    kernel.box("stone", p[0], 3.1, p[1], 1.5, 6.2, 1.5, { ry: ry });
    kernel.box("steel", p[0], 5.1, p[1], 1.66, 0.55, 1.66, { ry: ry });
    kernel.box("darkSteel", p[0], 0.55, p[1], 1.7, 1.1, 1.7, { ry: ry });
    if (snowy) kernel.box("snow", p[0], 6.32, p[1], 1.85, 0.26, 1.85, { ry: ry });
    kernel.cone("roof", p[0], 7.55, p[1], 0.98, 2.3, 10, { ry: ry });
    kernel.solid(p[0], p[1], 1.75, 1.75, 0, 6.4); /* fix29 拱門柱碰撞，防穿柱 */
    kernel.sph("brass", p[0], 8.85, p[1], 0.17);
    if (snowy) kernel.cone("snow", p[0], 7.95, p[1], 0.62, 1.15, 10, { ry: ry });
  });
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI * i / 12;
    const lx = Math.cos(a) * 5.4, y = 6.2 + Math.sin(a) * 2.6;
    const p = L(lx, 0);
    kernel.box(i % 2 ? "steel" : "stone", p[0], y, p[1], 1.55, 0.95, 1.15,
      { ry: ry, rz: a - Math.PI / 2 });
    if (snowy && i > 0 && i < 12) {
      const q = L(Math.cos(a) * 5.85, 0);
      kernel.box("snow", q[0], 6.2 + Math.sin(a) * 3.05, q[1], 1.35, 0.3, 1.3,
        { ry: ry, rz: a - Math.PI / 2 });
    }
  }
  const key = L(0, 0);
  kernel.box("red", key[0], 8.35, key[1], 0.34, 1.15, 0.14, { ry: ry, nouv: 1 });
  kernel.box("red", key[0], 8.55, key[1], 0.85, 0.34, 0.14, { ry: ry, nouv: 1 });
  return L;
}

function brazier(x, y, z, plinth) {
  let base = y;
  if (plinth) { kernel.box("stone", x, y + 0.25, z, 0.95, 0.5, 0.95); base = y + 0.5; }
  kernel.lathe("darkSteel", x, base, z,
    [[0.42, 0], [0.16, 0.2], [0.12, 0.85], [0.5, 1.05], [0.58, 1.25], [0.42, 1.3]], 12);
  if (kernel.registerFlame) kernel.registerFlame(x, base + 1.26, z, 0.95); /* fix29 shader 火焰 */
  flameData.push({ x: x, y: base + 1.3, z: z, ph: flameData.length * 1.7 });
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;
  flameData = [];
  streamers = [];
  const icicles = [];

  /* ---- 積雪前景拱門：出生視角（廣場南口）+ 西門外雪原 + 東門外 ---- */
  const mainArch = arch(0, 17, 0, true);
  const westArch = arch(-56, 4, Math.PI / 2, true);
  arch(56, 4, Math.PI / 2, false);
  [mainArch, westArch].forEach(function (L) {
    for (let i = 1; i < 12; i++) {
      const a = Math.PI * i / 12;
      [-0.55, 0.55].forEach(function (lz) {
        const p = L(Math.cos(a) * 5.05, lz);
        icicles.push([p[0], 5.95 + Math.sin(a) * 2.35, p[1], 0.7 + (i % 3) * 0.35]);
      });
    }
  });
  /* 總部大門拱與城牆走道外緣的冰柱 */
  for (let i = 1; i < 14; i++) {
    const a = Math.PI * i / 14;
    icicles.push([Math.cos(a) * 2.85, 5.7 + Math.sin(a) * 2.7, -17.9, 0.55 + (i % 3) * 0.3]); /* fix29b 門廊前移 */
  }
  for (let x = -44; x <= 44; x += 8) {
    icicles.push([x, 6.15, -37.85, 0.8]);
    icicles.push([x + 4, 6.15, 37.85, 0.65]);
  }
  for (let z = -28; z <= 32; z += 8) {
    icicles.push([-49.85, 6.15, z, 0.75]);
    icicles.push([49.85, 6.15, z + 4, 0.6]);
  }
  /* 要塞屋簷冰柱（Gemini 二級細節）：側翼簷口 + 主塔兩層石台簷口，同一 InstancedMesh */
  [-20.2, 20.2].forEach(function (wx) { /* fix29b 兩翼外移擴大 */
    for (let o = -7.2; o <= 7.2; o += 1.8)
      icicles.push([wx + o, 10.32, -21.55, 0.55 + (Math.abs(o * 2) % 3) * 0.16]);
  });
  for (let x = -6; x <= 6; x += 2) icicles.push([x, 20.5, -21.68, 0.6 + (Math.abs(x) % 3) * 0.14]);
  for (let x = -4.5; x <= 4.5; x += 1.5) icicles.push([x, 31.95, -22.48, 0.5 + (Math.abs(x * 2) % 3) * 0.13]);

  /* ---- 火盆列：大道、廣場、總部台階、城門外、城門橋上 ---- */
  [[-5.6, 13.5], [5.6, 13.5], [-5.6, -4.5], [5.6, -4.5],
   [-14.5, 4], [14.5, 4], [-12.6, -13.8], [12.6, -13.8], /* fix29b 台階加寬，火盆外移 */
   [-53.5, -1.5], [-53.5, 9.5], [53.5, -1.5], [53.5, 9.5]
  ].forEach(function (p) { brazier(p[0], 0, p[1], true); });
  [[-48, 0.5], [-48, 7.5], [48, 0.5], [48, 7.5]
  ].forEach(function (p) { brazier(p[0], 11.65, p[1], false); });

  /* ---- 血盟紅旗：拱門垂旗 + 大道旗桿垂旗 + 塔頂飄旗 ---- */
  /* fix29 拱門垂旗只留 beautify wind banner 一組（原兩組同柱重疊穿插） */
  [[-7.2, 10], [7.2, 10], [-7.2, -8], [7.2, -8]].forEach(function (p) {
    kernel.cyl("darkSteel", p[0], 2.6, p[1], 0.055, 0.075, 5.2, 8);
    kernel.sph("brass", p[0], 5.35, p[1], 0.11);
    kernel.bannerPole(p[0], 5.05, p[1], 0, kernel.texBannerRed, 0.9);
    kernel.solid(p[0], p[1], 0.4, 0.4, 0, 5.2);
  });
  [[-7.7, 36.8, -21.9, 0.5], [7.7, 36.8, -21.9, -0.4],
   [-47, 18.2, -34.8, 0.9], [47, 18.2, -34.8, -0.9],
   [-47, 18.2, 34.8, 0.9], [47, 18.2, 34.8, -0.9]].forEach(function (p, i) {
    const f = kernel.flag(p[0], p[1], p[2], p[3], kernel.texBannerRed, 0.55, 2.9, i * 1.3);
    f.userData.amp = 0.45; /* fix29 靠塔減波幅防穿牆 */
    f.rotation.order = "YXZ";
    f.rotation.z = 1.32; /* 垂旗轉成橫向飄旗，布料擺動沿用 loop 的 flagMeshes 更新 */
    streamers.push({ m: f, ph: i * 1.3 });
  });

  /* ---- 雪冠松樹（InstancedMesh，不加碰撞） ---- */
  const pines = [
    [-9.5, 15, 1.1], [9.5, 15, 1.15], [-10.5, 6, 1.3], [10.5, 6, 1.25],
    [-9.5, -6, 1.0], [9.5, -6, 1.05], [-14.5, -10.5, 1.2], [14.5, -10.5, 1.15],
    [-25, -16, 1.2], [19, -16, 1.25], [-30, -33.6, 1.4], [30, -33.6, 1.35], /* fix29b 松移出擴大兩翼 */
    /* fix29 ±16,20.5 與 beautify 松重複，移除 */
    [-60, -5, 1.3], [-60, 13, 1.1], [-68, -3, 1.5], [-68, 11, 1.2], [-76, 15, 1.4]
  ];
  const THREE = kernel.THREE;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(),
    e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  function inst(geo, mat, list, shadow) {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach(function (t, i) {
      e.set(t.rx || 0, t.ry || 0, t.rz || 0); q.setFromEuler(e);
      m4.compose(v.set(t.x, t.y, t.z), q, sc.set(t.sx, t.sy, t.sz));
      im.setMatrixAt(i, m4);
    });
    im.castShadow = shadow !== false;
    im.receiveShadow = true;
    im.instanceMatrix.needsUpdate = true;
    kernel.scene.add(im);
    return im;
  }
  const trunks = [], foliage = [], snowCaps = [];
  pines.forEach(function (p, idx) {
    const s = p[2], ry = idx * 2.39;
    trunks.push({ x: p[0], y: 1.1 * s, z: p[1], sx: s, sy: s, sz: s, ry: ry });
    for (let i = 0; i < 4; i++) {
      const t = i / 3, r = (2.0 - t * 1.35) * s;
      foliage.push({ x: p[0], y: (2.55 + i * 1.05) * s, z: p[1],
        sx: r, sy: 1.9 * s, sz: r, ry: ry + i * 0.7 });
      snowCaps.push({ x: p[0], y: (2.98 + i * 1.05) * s, z: p[1],
        sx: r * 0.72, sy: 0.9 * s, sz: r * 0.72, ry: ry + i * 0.7 + 0.4 });
    }
  });
  inst(new THREE.CylinderGeometry(0.14, 0.22, 2.2, 7), kernel.MAT.trunk, trunks);
  inst(new THREE.ConeGeometry(1, 1, 10), kernel.MAT.pineSnow, foliage);
  inst(new THREE.ConeGeometry(1, 1, 10), kernel.MAT.cream, snowCaps);

  /* ---- 冰柱 + 城牆牆頭雪帽（InstancedMesh） ---- */
  inst(new THREE.ConeGeometry(0.09, 0.7, 6), kernel.MAT.ice,
    icicles.map(function (p) {
      return { x: p[0], y: p[1] - p[3] * 0.35, z: p[2],
        sx: 1, sy: p[3], sz: 1, rx: Math.PI };
    }), false);
  const wallSnow = [];
  for (let x = -46; x <= 46; x += 4.4) {
    wallSnow.push({ x: x, y: 7.76, z: -37.62, sx: 1, sy: 1, sz: 1 });
    wallSnow.push({ x: x, y: 7.76, z: 37.62, sx: 1, sy: 1, sz: 1 });
  }
  for (let z = -32; z <= 32; z += 4.4) {
    if (Math.abs(z - 4) < 7) continue; /* 城門段跳過 */
    wallSnow.push({ x: -49.62, y: 7.76, z: z, sx: 1, sy: 1, sz: 1, ry: Math.PI / 2 });
    wallSnow.push({ x: 49.62, y: 7.76, z: z, sx: 1, sy: 1, sz: 1, ry: Math.PI / 2 });
  }
  inst(new THREE.BoxGeometry(1.35, 0.14, 0.55), kernel.MAT.cream, wallSnow);

  /* ---- 屋脊與台座積雪、廣場雪堆（雪陰影偏天藍） ---- */
  [-20.2, 20.2].forEach(function (x) {
    kernel.box("snow", x, 13.98, -27.4, 16.2, 0.22, 0.95);
  });
  kernel.box("snow", 0, 21.24, -21.9, 14.8, 0.18, 0.7);
  kernel.box("snow", 0, 32.64, -22.6, 11.8, 0.18, 0.7);
  [[-20, 18, 3.2], [21, 17, 2.6], [-24, -12, 3.6], [24, -11, 3.0],
   [-34, 7.6, 2.8], [20, 14, 3.4], [-18, -18, 2.4], [18, -18, 2.7] /* fix29b 雪堆移出鐵匠新前牆 */
  ].forEach(function (p, i) {
    kernel.sph(i % 2 ? "snowShade" : "snow", p[0], -0.18, p[1], p[2],
      { sy: 0.13, seg: 14 });
  });

  /* ---- 要塞二級細節（Gemini）：階梯扶壁、垛口、雪積、稜線鑲邊環 ----
     全部 merged buckets（trim 多一個合併桶），扶壁/翼墩加碰撞防穿模；
     避開玫瑰窗（y17.6 中心）、大門、旗桿（x±8.2）與雕像（x±6.8,z-17.6）。 */
  [-1, 1].forEach(function (sd) {
    const bx = sd * 7.3; /* 主塔前角階梯扶壁 */
    kernel.box("stone", bx, 3.5, -18.9, 1.4, 7, 1.3);   /* fix29b 大廳前牆前移，扶壁階梯退向主塔 */
    kernel.box("stone", bx, 10, -20.3, 1.15, 6, 1.0);
    kernel.box("stone", bx, 15.5, -21.85, 0.9, 5, 0.8);
    [[7.08, -18.9, 1.55, 1.45], [13.08, -20.3, 1.3, 1.15], [18.08, -21.85, 1.05, 0.95]]
      .forEach(function (cap) {
        kernel.box("trim", bx, cap[0], cap[1], cap[2], 0.18, cap[3]);
        kernel.box("snow", bx, cap[0] + 0.15, cap[1], cap[2] + 0.06, 0.13, cap[3] + 0.06);
      });
    kernel.solid(bx, -18.9, 1.5, 1.5, 0, 7);
    const wx = sd * 20.2; /* 側翼立面扶壁墩（fix29b 兩翼外移，避開門洞與窗） */
    [-7.4, 0, 7.4].forEach(function (o) {
      kernel.box("stone", wx + o, 5.1, -21.75, 0.65, 10.2, 0.55);
      kernel.box("trim", wx + o, 10.32, -21.75, 0.82, 0.18, 0.7);
      kernel.box("snow", wx + o, 10.47, -21.75, 0.86, 0.12, 0.74);
      kernel.solid(wx + o, -21.65, 0.8, 0.7, 0, 10.4);
    });
    /* 側翼簷口垛口 + 簷雪 */
    kernel.box("snow", wx, 10.6, -21.55, 15.8, 0.15, 0.6);
    for (let o = -7.2; o <= 7.2; o += 1.8) {
      kernel.box("stone", wx + o, 10.98, -21.7, 0.85, 0.72, 0.4);
      kernel.box("snow", wx + o, 11.4, -21.7, 0.9, 0.12, 0.45);
    }
  });
  /* 主塔石台垛口（兩層）+ 台面雪積 */
  kernel.box("snow", 0, 21.22, -22.35, 14.2, 0.14, 0.85);
  for (let x = -6.75; x <= 6.75; x += 1.5) {
    kernel.box("stone", x, 21.5, -21.55, 0.9, 0.7, 0.45);
    kernel.box("snow", x, 21.91, -21.55, 0.95, 0.12, 0.5);
  }
  for (let x = -5.25; x <= 5.25; x += 1.5) {
    kernel.box("stone", x, 32.87, -22.35, 0.85, 0.68, 0.42);
    kernel.box("snow", x, 33.27, -22.35, 0.9, 0.12, 0.47);
  }
  /* 稜線鑲邊環：角塔尖頂基座、中央尖塔基座、大門屋脊 */
  [[-6.6, -31.2], [6.6, -31.2], [-6.6, -22.8], [6.6, -22.8]].forEach(function (p) {
    kernel.torus("trim", p[0], 30.65, p[1], 2.02, 0.1, { rx: Math.PI / 2 });
  });
  kernel.torus("trim", 0, 40.35, -27, 4.05, 0.13, { rx: Math.PI / 2 });
  kernel.cyl("trim", 0, 12.16, -21.2, 0.1, 0.1, 8.6, 8, { rz: Math.PI / 2 });
  kernel.artPolishDetail = { fortressButtresses: 2, wingPiers: 6, merlons: 18 + 10 + 8 };

  /* fix29 統一路燈（原 beautify garland 燈柱移除後同位補 lampPost） */
  if (kernel.lampPost) [[-6.4, 8], [6.4, 8], [-6.4, -13.8], [6.4, -13.8]]
    .forEach(function (p) { kernel.lampPost(p[0], p[1]); });
  kernel.flushBuckets();

  /* ---- 飄旗 tick（火焰改 flame-fx 統一）+ 火光暈（Points），applySky 每幀克制更新 ---- */
  const fm4 = new THREE.Matrix4(), fq = new THREE.Quaternion(),
    fe = new THREE.Euler(), fv = new THREE.Vector3(), fs = new THREE.Vector3();
  function tick(t) {
    streamers.forEach(function (s) {
      s.m.rotation.z = 1.32 + Math.sin(t * 2.1 + s.ph) * 0.07;
    });
  }
  tick(0);
  const prevApplySky = kernel.applySky;
  if (prevApplySky) {
    kernel.applySky = function () {
      prevApplySky();
      tick(performance.now() / 1000);
    };
  }
  kernel.artPolish = { braziers: flameData.length, icicles: icicles.length,
    pines: pines.length, streamers: streamers.length, wallSnow: wallSnow.length };
}
