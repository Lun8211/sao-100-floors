// 一棟房子的門面上哪裡放得下東西。沒有依賴 three，Node 測試直接讀。
// 尺寸照 castle-houses.mjs 的 KINDS：門在正中間（寬 2.3，外框到 ±1.49），兩側各有畫上去的窗，每一層樓一排。
const { sin, cos, hypot } = Math;
export const DOOR = 1.32; // 門框的柱子離門的中間幾公尺
// off：門的中間往旁邊幾公尺；wide：到門框、到牆角之間有多寬；row：一層樓幾公尺。第三種一側是塔、窗特別高，不用
const KINDS = [{ off: 2.88, wide: 2.62, row: 2.5 }, { off: 4.875, wide: 2.1, row: 3.1 }, null, { off: 3.6, wide: 2.2, row: 3.15 }];

// house：raiseHouses 的 plan 裡的一筆 [x, z, 寬, 深, 面向, 哪一種, 高的倍率]。面向 0 是朝南（+z）
export const doorOf = ([x, z, , d, ry]) => ({ x: x + (sin(ry) * d) / 2, z: z + (cos(ry) * d) / 2, ry });
// 從一個貼在牆上的點算：往外幾公尺、往（面對牆的）右邊幾公尺 → { x, z }
export const outOf = ({ x, z, ry }, out, side = 0) => ({ x: x + sin(ry) * out + cos(ry) * side, z: z + cos(ry) * out - sin(ry) * side });
// 門的左右兩側（e：1、-1）、第幾層樓（0 是地面）放得下的一塊牆：{ x, z, ry, wide, y0, high, door }
export function wallOf(house, e, floor = 0) {
  const k = KINDS[house[5]];
  if (!k) return null;
  const door = doorOf(house),
    row = k.row * house[6];
  return { ...outOf(door, 0, e * k.off), ry: house[4], wide: k.wide, y0: floor * row, high: row, side: e, door };
}
// 整面：從門框到牆角，夠寬的房子才有（露米娜家的大窗）
export function wideWallOf(house, e) {
  if (house[5] !== 1) return null;
  const door = doorOf(house);
  return { ...outOf(door, 0, e * 3.86), ry: house[4], wide: 4.6, y0: 0, high: 3.1 * house[6], side: e, door };
}
// 街燈、樹會不會擋在正前方：從牆往外看 3.5 公尺，兩側多留一點
export const clearOf = (w, things, side = w.wide / 2 + 0.9) =>
  things.every(([x, z]) => {
    const dx = x - w.x,
      dz = z - w.z,
      out = dx * sin(w.ry) + dz * cos(w.ry),
      off = dx * cos(w.ry) - dz * sin(w.ry);
    return out < 0 || out > 3.5 || Math.abs(off) > side;
  });
// 門面朝 ry、門面的那條線在 (x, z) 附近的房子，由近到遠
export const housesNear = (plan, { x, z, ry, line, within = 40 }) =>
  plan
    .filter(h => Math.abs(h[4] - ry) < 0.01 && Math.abs((Math.abs(sin(ry)) > 0.5 ? doorOf(h).x : doorOf(h).z) - line) < 0.06)
    .map(h => [hypot(doorOf(h).x - x, doorOf(h).z - z), h])
    .filter(([d]) => d < within)
    .sort((a, b) => a[0] - b[0])
    .map(([, h]) => h);
