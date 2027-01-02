// 第 2 章的位置：從真正蓋好的房子裡挑（scene/house-front.mjs），窗和門才會落在房子該有的地方。沒有依賴 three，Node 測試直接讀。
// 座標是守誓騎士城的：東 +x、北 -z；ry、face 是面向，0 朝南。
import { wallOf, wideWallOf, clearOf, housesNear, outOf, DOOR } from '../scene/house-front.mjs';
const { PI } = Math,
  WEST = { ry: PI / 2, line: -7.3 }, // 南街西側的房子，門面朝東
  EAST = { ry: -PI / 2, line: 7.3 },
  LANE = { ry: 0, line: 313.7 }; // 西巷北側，門面朝南

// 席格回城那一幕在北城門，和房子無關
export const RETURN = {
  near: 146, from: { x: 0.4, z: 119, face: 0 }, stop: { x: 2.9, z: 127.9, face: 0 }, watch: { x: 1.2, z: 134.4 }, away: { x: -3.4, z: 210, face: 0 },
  pass: [{ x: 0.2, z: 129.4 }, { x: -2.8, z: 136 }, { x: -3.4, z: 150 }], // 繞過路石（1.9, 130.9）和站在旁邊的玩家
  wide: [-0.9, 1.6, 129.3], tall: [-2.1, 1.7, 129.9], aim: [3.75, 1.12, 128.5],
};
// 在街角聊天的兩個人
export const GOSSIP = { x: -12.5, z: 338.5 };

// plan：raiseHouses 的房子；things：會擋住窗的東西 [x, z]（街燈、樹）
export function placeStreet(plan, things = []) {
  const used = new Set();
  // 離想要的地方最近、放得下又沒有東西擋著的一塊牆。kinds：要哪幾種房子
  const pick = (want, make, kinds) => {
    for (const h of housesNear(plan, want)) {
      if (used.has(h) || !kinds.includes(h[5])) continue;
      const walls = [1, -1].map(e => make(h, e)).filter(w => w && clearOf(w, things));
      if (!walls.length) continue;
      used.add(h);
      return walls.sort((a, b) => Math.hypot(a.x - want.x, a.z - want.z) - Math.hypot(b.x - want.x, b.z - want.z))[0];
    }
    return null;
  };
  const ground = (h, e) => wallOf(h, e),
    up = (h, e) => wallOf(h, e, 1);
  const hut = pick({ ...WEST, x: -7.3, z: 458 }, wideWallOf, [1]),
    host = pick({ ...WEST, x: -7.3, z: 430 }, ground, [1, 3]) ?? pick({ ...EAST, x: 7.3, z: 430 }, ground, [1, 3]),
    height = pick({ ...EAST, x: 7.3, z: 408 }, ground, [1, 3]) ?? pick({ ...WEST, x: -7.3, z: 408 }, ground, [1, 3]),
    granny = pick({ ...WEST, x: -7.3, z: 378 }, up, [0]) ?? pick({ ...EAST, x: 7.3, z: 378 }, up, [0]),
    empty = pick({ ...LANE, x: -86, z: 313.7 }, ground, [1, 3]);
  if (!hut || !host || !height || !granny || !empty) throw new Error('第 2 章找不到放得下窗的房子');

  const beside = (w, out, side) => outOf(w.door, out, side),
    // 門邊站著的人：面朝街
    stand = (w, out, side, turn = 0) => ({ ...beside(w, out, side), face: w.ry + turn }),
    frame = { ...beside(height, 0.36, height.side * DOOR), ry: height.ry }; // 刻著身高的那一根門框
  const lane = w => outOf(w, 3.6); // 從窗前退回街上
  return {
    HUT_WINDOW: hut,
    HUT: { ...outOf(hut, 2.5, hut.side * -0.4), face: hut.ry },
    WINDOWS: { host, height, granny: { ...granny, y: granny.y0 - 0.32, oriel: true }, empty },
    DOORS: {
      host: stand(host, 1.15, 0),
      mother: stand(height, 1.0, -height.side * 0.35),
      child: stand(height, 0.78, height.side * 1.95, -height.side * 0.4),
      granny: { ...outOf(granny, 0.3, -0.12), face: granny.ry, y: granny.y0 - 0.32 }, // 站在凸窗裡
      porter: { x: -13, z: 338, face: 0 },
      washer: { x: -12, z: 339, face: PI },
      frame: { ...frame, eye: outOf(frame, 1.75, height.side * -0.85), aim: outOf(frame, 0.1, height.side * 0.3), far: outOf(frame, 2.3, height.side * -0.5), mid: outOf(frame, 0.1, height.side * 0.34) },
    },
    GOSSIP,
    // 露米娜帶路：每一段中間經過哪裡。最後一段繞過廣場西南角，走進西巷
    WALK: Object.assign([[lane(host)], [lane(host), lane(height)], [lane(height), lane(granny)], [lane(granny), { x: -3, z: 352 }, { x: -13, z: 334 }, { x: -27, z: 322 }, { x: empty.x + 8, z: 320.4 }]], {
      home: [{ x: -60, z: 320 }, { x: -27, z: 319 }],
    }),
    RETURN,
  };
}
