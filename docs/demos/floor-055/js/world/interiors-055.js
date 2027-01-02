/**
 * 第 55 層 — 室內擴建（fix29b，Jimmy 2026-12-29 回報「看不出變寬敞」後再擴）
 * 職責：配合 fortress.js / town.js 外殼大幅擴大（大廳+62%、兩翼+62%、
 *       鐵匠+55%、倉庫+51%、浴場+57%、公寓+53%、兵營東擴+多區），
 *       在新外殼內配置多區隔間與家具互動——總部接待/檔案/醫務、鐵匠
 *       煤倉/辦公室/工作台/展示櫃、倉庫辦公室、兵營軍械間、浴場更衣區、
 *       公寓臥室隔間。民房二樓隔間在 town.js house()。
 * 原則：不動任務/商店/鍛造互動座標；隔牆門洞 ≥1.4m、家具間距 ≥1.6m
 *       動線、門口淨空；全部 merged buckets + addFurniture 登記互動。
 * 依賴：box, solid, addFurniture, flushBuckets
 */
let kernel;

function B(mat, x, y, z, w, h, d, o) { kernel.box(mat, x, y, z, w, h, d, o || {}); }
function S(x, z, w, d, y0, y1) { kernel.solid(x, z, w, d, y0 || 0, y1 || 1.2); }
function F(kind, x, y, z, yaw, name, desc, opts) {
  if (kernel.addFurniture)
    kernel.addFurniture(kind, x, y, z, yaw || 0, name, Object.assign({ desc }, opts || {}));
}
/* 隔牆：沿 z 或 x，segments 為 [中心, 長度]，高 h、底 y0；
   每段牆頂各一根頂梁，段與段之間的門洞上方補門洞楣（同高同材質） */
function wallZ(x, y0, h, segs, mat) {
  segs.forEach(([cz, len], i) => {
    B(mat || "plaster", x, y0 + h / 2, cz, 0.16, h, len); S(x, cz, 0.26, len, y0, y0 + h);
    B("darkWood", x, y0 + h + 0.07, cz, 0.24, 0.14, len);
    if (i > 0) { const gapFrom = segs[i - 1][0] + segs[i - 1][1] / 2, gapTo = cz - len / 2;
      if (gapTo > gapFrom) B("darkWood", x, y0 + h + 0.07, (gapFrom + gapTo) / 2, 0.24, 0.14, gapTo - gapFrom); }
  });
}
function wallX(z, y0, h, segs, mat) {
  segs.forEach(([cx, len], i) => {
    B(mat || "plaster", cx, y0 + h / 2, z, len, h, 0.16); S(cx, z, len, 0.26, y0, y0 + h);
    B("darkWood", cx, y0 + h + 0.07, z, len, 0.14, 0.24);
    if (i > 0) { const gapFrom = segs[i - 1][0] + segs[i - 1][1] / 2, gapTo = cx - len / 2;
      if (gapTo > gapFrom) B("darkWood", (gapFrom + gapTo) / 2, y0 + h + 0.07, z, gapTo - gapFrom, 0.14, 0.24); }
  });
}
function desk(x, y, z, ry, name, desc) {
  const c = Math.cos(ry || 0), s = Math.sin(ry || 0);
  B("wood", x, y + 0.74, z, 2.2, 0.12, 1.0, { ry: ry || 0 });
  [-0.95, 0.95].forEach(o => B("darkWood", x + o * c, y + 0.37, z - o * s, 0.14, 0.74, 0.9, { ry: ry || 0 }));
  B("cream", x - 0.3 * c, y + 0.84, z + 0.3 * s, 0.8, 0.05, 0.55, { ry: ry || 0, nouv: 1 });
  S(x, z, Math.abs(c) > 0.7 ? 2.3 : 1.1, Math.abs(c) > 0.7 ? 1.1 : 2.3, y, y + 0.9);
  F("item", x, y, z, ry || 0, name, desc);
}
function cabinet(x, y, z, ry, name, desc, w) {
  w = w || 2.1;
  B("cabinetWood", x, y + 1.05, z, w, 2.1, 0.5, { ry: ry || 0 });
  [0.45, 1.1, 1.75].forEach(hh => B("wood", x, y + hh, z, w - 0.12, 0.08, 0.56, { ry: ry || 0 }));
  const c = Math.abs(Math.cos(ry || 0)) > 0.7;
  S(x, z, c ? w + 0.1 : 0.62, c ? 0.62 : w + 0.1, y, y + 2.15);
  F("cabinet", x, y, z, ry || 0, name, desc);
}
function bench(x, y, z, ry, name) {
  B("wood", x, y + 0.46, z, 2.1, 0.1, 0.55, { ry: ry || 0 });
  [-0.9, 0.9].forEach(o => {
    const c = Math.cos(ry || 0), s = Math.sin(ry || 0);
    B("darkWood", x + o * c, y + 0.22, z - o * s, 0.12, 0.44, 0.48, { ry: ry || 0 });
  });
  const c = Math.abs(Math.cos(ry || 0)) > 0.7;
  S(x, z, c ? 2.2 : 0.65, c ? 0.65 : 2.2, y, y + 0.55);
  F("chair", x, y, z, ry || 0, name || "長椅", "坐下來歇口氣，看著大廳人來人往。", { seatY: 0.52 });
}
function lockers(x, y, z, ry, n, name) {
  for (let i = 0; i < n; i++) {
    const o = (i - (n - 1) / 2) * 0.66, c = Math.cos(ry), s = Math.sin(ry);
    const lx = x + o * c, lz = z - o * s;
    B(i % 2 ? "steel" : "darkSteel", lx, y + 0.95, lz, 0.6, 1.9, 0.45, { ry });
    B("brass", lx + Math.sin(ry) * 0.26, y + 1.05, lz + Math.cos(ry) * 0.26, 0.08, 0.22, 0.05, { ry, nouv: 1 });
  }
  const c = Math.abs(Math.cos(ry)) > 0.7;
  S(x, z, c ? n * 0.66 + 0.1 : 0.55, c ? 0.55 : n * 0.66 + 0.1, y, y + 1.95);
  F("cabinet", x, y, z, ry, name || "置物櫃", "櫃門上貼著名字，裡面是備用裝備與私人物品。");
}

export function register(context) { kernel = context; }

export async function init(context) {
  kernel = context;
  const hz = -25.9, FY = 1.72, GY = 4.7;

  /* ===== 血盟總部大廳（21.2x13.0）：接待櫃台拉至兩側、檔案櫃、迴廊閱覽 ===== */
  [-1, 1].forEach(sd => {
    const dx = sd * 8.2, dz = hz + 3.4;
    B("cabinetWood", dx, FY + 0.55, dz, 2.4, 1.1, 1.0);
    B("darkWood", dx, FY + 1.16, dz, 2.6, 0.12, 1.15);
    B("red", dx, FY + 0.62, dz + 0.53, 1.6, 0.5, 0.05, { nouv: 1 });
    S(dx, dz, 2.5, 1.1, FY, FY + 1.25);
    F("cabinet", dx, FY, dz, 0, "總部接待櫃台", "櫃台上是訪客登記簿與巡邏排班，值勤騎士剛離開一下。");
    cabinet(sd * 5.6, FY, hz - 5.85, 0, "大廳檔案櫃", "檔案櫃裡是歷屆攻略會議紀錄，按樓層編號排好。", 2.4);
    bench(sd * 8.85, GY, hz - 1.2, Math.PI / 2, "迴廊長椅");
    bench(sd * 8.6, FY, hz - 3.4, Math.PI / 2, "大廳長椅");
  });
  desk(4.6, GY, hz - 4.35, 0, "迴廊閱覽桌", "閱覽桌上攤著西山地形圖，紅筆圈了白龍巢穴。");
  bench(4.6, GY, hz - 2.9, 0, "閱覽長椅");

  /* ===== 西翼（x -28..-12.4）：東端檔案室（隔牆 x=-16.2，門洞 1.7m） ===== */
  wallZ(-16.2, 0.14, 2.9, [[-30.8, 4.0], [-24.55, 5.1]]);
  cabinet(-14.1, 0.14, -31.9, 0, "西翼檔案架", "檔案架上是血盟的人事與物資帳冊。", 2.6);
  desk(-14.3, 0.14, -29.8, Math.PI / 2, "檔案室書桌", "書桌上是待核的補給申請，印章還沒蓋。");
  bench(-24.5, 0.14, -23.6, 0, "會議廳長椅");
  /* ===== 東翼（x 12.4..28）：西端醫務室（隔牆 x=16.2，含醫務床）+ 置物櫃 ===== */
  wallZ(16.2, 0.14, 2.9, [[-30.8, 4.0], [-24.55, 5.1]]);
  cabinet(14.1, 0.14, -31.9, 0, "醫務藥櫃", "藥櫃裡是回復結晶與繃帶，標籤寫得整整齊齊。", 2.0);
  lockers(24.2, 0.14, -23.0, 0, 6, "騎士置物櫃");
  bench(22.4, 0.14, -25.2, 0, "宿舍長椅");

  /* ===== 鐵匠鋪（19.0x12.2）：煤倉 / 辦公室 / 工作台 / 展示櫃（不動鐵砧與商店架） ===== */
  const fx = -31, fz = 17;
  wallZ(fx - 7.6, 0, 2.7, [[fz + 4.9, 1.9]], "stone");       /* 煤倉隔牆（門洞朝爐，寬敞開口） */
  [[fx - 8.7, fz + 5.0], [fx - 7.9, fz + 5.2], [fx - 8.3, fz + 4.0]].forEach(p => {
    kernel.sph("black", p[0], 0.36, p[1], 0.7, { sy: 0.55, seg: 10 });
  });
  S(fx - 8.3, fz + 4.7, 2.4, 1.8, 0, 0.85);
  F("item", fx - 8.3, 0, fz + 4.7, 0, "煤倉", "煤堆旁放著鐵鏟，爐火一天要吃掉好幾車。");
  wallZ(fx + 4.2, 0, 2.7, [[fz + 4.9, 1.9]]);               /* 辦公室隔牆（夾層下，門洞朝工作區） */
  desk(fx + 6.6, 0, fz + 4.8, 0, "工坊辦公桌", "桌上是訂單簿與未付的礦石帳，布洛克的字很潦草。");
  cabinet(fx + 8.9, 0, fz + 3.1, Math.PI / 2, "工坊文件櫃", "文件櫃裡是武器圖紙與客戶名單。", 2.0);
  B("darkWood", fx + 0.2, 0.5, fz + 4.6, 3.8, 1.0, 0.95);   /* 後牆工作台加長 */
  B("steel", fx - 0.9, 1.12, fz + 4.6, 0.8, 0.24, 0.55);
  B("brass", fx + 1.1, 1.14, fz + 4.55, 0.45, 0.28, 0.45);
  S(fx + 0.2, fz + 4.6, 3.9, 1.05, 0, 1.1);
  F("item", fx + 0.2, 0, fz + 4.6, 0, "後牆工作台", "工作台上是半成品劍胚與量具，刃口還沒開。");
  B("darkWood", fx + 5.4, 0.5, fz - 2.6, 2.6, 1.0, 0.9);    /* 展示櫃（東移拉開與武器架間距） */
  B("cream", fx + 5.4, 1.04, fz - 2.6, 2.45, 0.08, 0.76, { nouv: 1 });
  [-0.75, 0, 0.75].forEach(o => B("silver", fx + 5.4 + o, 1.32, fz - 2.6, 0.09, 0.5, 0.32, { nouv: 1 }));
  S(fx + 5.4, fz - 2.6, 2.7, 1.0, 0, 1.1);
  F("item", fx + 5.4, 0, fz - 2.6, 0, "成品展示櫃", "展示櫃裡是剛淬好的短劍，刃口亮得能照人。");
  bench(fx - 7.9, 0, fz - 3.6, Math.PI / 2, "工坊長椅");
  cabinet(fx - 8.9, 0, fz - 0.6, Math.PI / 2, "工坊工具櫃", "工具櫃裡是錘子、鉗子與淬火油，排得整整齊齊。", 2.2);

  /* ===== 軍需倉庫（21.0x17.6）：西側辦公室（隔牆 x=28.2，門洞 1.6m） ===== */
  wallZ(28.2, 0, 2.9, [[15.9, 2.2], [20.9, 2.2]]);
  desk(26.8, 0, 16.2, Math.PI / 2, "軍需辦公桌", "桌上是領用登記簿，奧黛特的字跡一絲不苟。");
  cabinet(26.4, 0, 20.9, Math.PI / 2, "軍需文件櫃", "文件櫃裡是各隊的補給配額表。", 2.1);
  bench(40.5, 0, 13.8, 0, "倉庫長椅");

  /* ===== 兵營（x 32.5..46.4）：西側軍械間（門洞對齊 NPC 進門路徑 z=-30.1） ===== */
  wallZ(35.6, 0, 2.9, [[-32.1, 2.3], [-25.6, 6.4]]);
  lockers(33.9, 0, -32.45, 0, 4, "兵營置物櫃");
  B("darkWood", 33.6, 1.15, -27.6, 0.35, 2.3, 2.4);
  for (let i = 0; i < 4; i++) {
    B("silver", 33.85, 1.2, -28.45 + i * 0.56, 0.07, 1.7, 0.16, { nouv: 1 });
    B("brass", 33.85, 2.1, -28.45 + i * 0.56, 0.1, 0.09, 0.42);
  }
  S(33.65, -27.6, 0.7, 2.5, 0, 2.4);
  F("cabinet", 33.65, 0, -27.6, Math.PI / 2, "軍械架", "軍械架上是前鋒隊的備用劍盾，保養得很好。");
  lockers(36.0, 0, -25.6, Math.PI / 2, 5, "兵營置物櫃");
  bench(37.5, 0, -25.6, Math.PI / 2, "兵營長椅");

  /* ===== 浴場（x -43.75..-30.25）：更衣區置物櫃 + 屏風 + 長椅 ===== */
  lockers(-42.95, 0, -9.5, Math.PI / 2, 7, "浴場置物櫃");
  wallZ(-41.85, 0, 2.3, [[-13.6, 3.2]], "canvas");
  bench(-42.3, 0, -5.4, Math.PI / 2, "更衣長椅");
  bench(-31.6, 0, -13.8, Math.PI / 2, "浴場長椅");

  /* ===== 公寓（x -44..-30）：西側臥室隔間（門洞對齊大門動線 z=-21.25） ===== */
  wallZ(-38.5, 0, 2.9, [[-26.1, 8.2], [-18.9, 3.0]]); /* 門洞寬 1.7m，北段避樓梯 */
  cabinet(-43.25, 0, -24.2, Math.PI / 2, "公寓衣櫃", "衣櫃裡是換季衣物與一床備用棉被。", 2.2);
  bench(-31.6, 0, -18.6, Math.PI / 2, "公寓長椅");
  desk(-31.9, 0, -27.8, Math.PI / 2, "公寓書桌", "書桌上是寫到一半的信與樓層地圖。");

  kernel.flushBuckets();
  kernel.interiors055 = { rooms: ["總部接待", "西翼檔案室", "東翼醫務室", "鐵匠鋪煤倉", "鐵匠鋪辦公室",
    "軍需辦公室", "兵營軍械間", "浴場更衣區", "公寓臥室"],
    areas: { hall: "21.2x13.0", wing: "15.6x10.8", forge: "19.0x12.2", warehouse: "21.0x17.6",
      barracks: "13.9x13.0", bath: "13.5x14.0", apartment: "14.0x15.0" } };
}
