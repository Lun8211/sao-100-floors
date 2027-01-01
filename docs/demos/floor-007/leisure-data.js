// leisure-data.js — 沃爾普塔城內五處生活場所的純資料：位置、碰撞、看台與聖堂基座踏面。無 Three 依賴。
// 全部只給情報與氣氛：沒有下注、沒有獎勵數值，賽程與演出是固定循環，看懂就能預測。
export const HIPPO = { x: 36, z: -76, hw: 18.4, hd: 9, track: 3.3, name_zh: '潮風馬場', name_en: 'Sea Breeze Riding Ring' }; // 膠囊形跑道，看台在北側、面城
export const STABLE = { x: 59.4, z: -75.5, w: 15.4, d: 4.2, ry: -Math.PI / 2 };
export const CHURCH = { x: -39, z: -82, w: 12, d: 20, y: .62, name_zh: '潮聲聖堂', name_en: 'Shrine of Tides' }; // 正面朝南
export const CAMPANILE = { x: -28.4, z: -76.5, half: 2.1, h: 23 };
export const THEATRE = { x: -66.5, z: 15, r0: 4.4, tiers: 4, run: 1, rise: .38, name_zh: '半月劇場', name_en: 'Half-Moon Theatre' }; // 看台開口朝東
export const CAFE = { x: 68.5, z: 9.5, w: 10, d: 6.4, ry: -Math.PI / 2, name_zh: '鹽風咖啡館', name_en: 'Salt Wind Café' }; // 門面朝西對圓場
export const HUT = { x: -25.4, z: 74.6, ry: .5, name_zh: '落潮先生的提燈小屋', name_en: "Mr. Ebb's Lantern Hut" };
export const CAFE_TABLES = [[-6.4, -5.4], [-6.9, -1.9], [-6.4, 1.7], [-6.9, 5.2], [-9.7, -3.7], [-9.9, 0], [-9.7, 3.6]].map(([x, z]) => ({ x: CAFE.x + x, z: CAFE.z + z }));
/** 看台座席與聖堂基座的踏面高度；其他地方回 null。 */
export function leisureDeckAt(x, z) {
  const T = THEATRE, dx = x - T.x, dz = z - T.z, r = Math.hypot(dx, dz);
  if (r < T.r0 + T.tiers * T.run && r > T.r0 && dx < 1.2) return .1 + T.rise * (1 + Math.floor((r - T.r0) / T.run));
  if (dx > 1.6 && dx < 5.4 && Math.abs(dz) < 4.4) return .55; // 舞台
  if (dx > 5.4 && dx < 6.3 && Math.abs(dz) < 1.6) return .3;
  const C = CHURCH, cz = z - C.z, cx = Math.abs(x - C.x); if (cx < C.w / 2 + 1 && cz > C.d / 2 - .4 && cz < C.d / 2 + 2.4) return C.y; if (cx < 4.6 && cz >= C.d / 2 + 2.4 && cz < C.d / 2 + 3.2) return .34;
  const H = HIPPO, hz = z - (H.z - H.hd - 1.2); if (Math.abs(x - H.x) < 13 && hz < 0 && hz > -3.6) return .1 + .4 * (1 + Math.floor(-hz / .9));
  return null;
}
const seg = (ax, az, bx, bz, hd = .16) => ({ x: (ax + bx) / 2, z: (az + bz) / 2, hw: Math.hypot(bx - ax, bz - az) / 2, hd, ry: Math.atan2(-(bz - az), bx - ax) });
/** 跑道外圍欄杆的節點（南側正中留入口）。 */
export const HIPPO_RAIL = (() => { const H = HIPPO, r = H.hd, L = H.hw - r, p = []; for (let i = 0; i <= 10; i++) { const a = Math.PI / 2 - Math.PI * i / 10; p.push([H.x + L + Math.cos(a) * r, H.z + Math.sin(a) * r]); } for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 - Math.PI * i / 10; p.push([H.x - L + Math.cos(a) * r, H.z + Math.sin(a) * r]); } return [[H.x + 1.8, H.z + r], ...p, [H.x - 1.8, H.z + r]]; })();
export const LEISURE_BOXES = [
  ...HIPPO_RAIL.slice(1).map((b, i) => seg(...HIPPO_RAIL[i], ...b)), { x: STABLE.x, z: STABLE.z, hw: STABLE.w / 2, hd: STABLE.d / 2, ry: STABLE.ry },
  { x: CHURCH.x, z: CHURCH.z, hw: CHURCH.w / 2 + .3, hd: CHURCH.d / 2 - .3, ry: 0 }, { x: CHURCH.x, z: CHURCH.z - 3, hw: CHURCH.w / 2 + 3, hd: 3, ry: 0 }, { x: CAMPANILE.x, z: CAMPANILE.z, hw: CAMPANILE.half + .3, hd: CAMPANILE.half + .3, ry: 0 },
  { x: CAFE.x + .6, z: CAFE.z, hw: CAFE.w / 2, hd: CAFE.d / 2 - .4, ry: CAFE.ry }, { x: HUT.x, z: HUT.z, hw: 1.9, hd: 1.5, ry: HUT.ry },
];
export const LEISURE_CIRCLES = [...CAFE_TABLES.map((t) => ({ ...t, r: .55 })), { x: THEATRE.x + 4.7, z: THEATRE.z - 4, r: .5 }, { x: THEATRE.x + 4.7, z: THEATRE.z + 4, r: .5 }, { x: CHURCH.x, z: CHURCH.z + 17.6, r: 1.7 }];
/** 跑道中線：t 0–1 回傳世界座標與面向（馬與騎手沿此走）。 */
export function hippoAt(t, lane = 0) {
  const H = HIPPO, r = H.hd - 1.7 - lane, L = H.hw - H.hd, P = 4 * L + 2 * Math.PI * r; let s = ((t % 1) + 1) % 1 * P;
  if (s < 2 * L) return { x: H.x - L + s, z: H.z + r, a: 0 }; s -= 2 * L;
  if (s < Math.PI * r) { const a = Math.PI / 2 - s / r; return { x: H.x + L + Math.cos(a) * r, z: H.z + Math.sin(a) * r, a: s / r }; } s -= Math.PI * r;
  if (s < 2 * L) return { x: H.x + L - s, z: H.z - r, a: Math.PI }; s -= 2 * L;
  const a = -Math.PI / 2 - s / r; return { x: H.x - L + Math.cos(a) * r, z: H.z + Math.sin(a) * r, a: Math.PI + s / r };
}
/** 四匹馬的固定習慣：同一時刻必得同一位置，沒有隨機。回傳跑了幾圈。 */
export const HORSES = [
  { name_zh: '白鬃', name_en: 'White Mane', coat: 0xe9e4da, silk: 0x23509c, habit: (q) => q * 2 + .10 * Math.sin(Math.PI * q) },          // 起步快、尾段收
  { name_zh: '赤砂', name_en: 'Red Sand', coat: 0x8a4a2c, silk: 0x7a1f2b, habit: (q) => q * 2 - .12 * Math.sin(Math.PI * q) + .035 * q },   // 前段壓著、最後才放
  { name_zh: '夜潮', name_en: 'Night Tide', coat: 0x2e2a2a, silk: 0xd9bd84, habit: (q) => q * 1.98 + .02 * Math.sin(Math.PI * 4 * q) },      // 彎道外拋、直線追回
  { name_zh: '鹽斑', name_en: 'Salt Dapple', coat: 0xb4aca0, silk: 0x3f7a66, habit: (q) => q * 1.95 },                                   // 全程等速
];
export const RACE_CYCLE = { run: 34, rest: 14 }; // 秒：跑兩圈、回起點整隊
