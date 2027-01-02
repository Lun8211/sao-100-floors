// 八處房間：在哪裡、多大、擺什麼、哪裡會撞到。不碰畫面，Node 可以直接測。
// 推門進去的六間搭在街道上方四十公尺，人在街上時看不見。窗子望出去就是真的湖和塔。
// 瑪拉和露娜的店朝街敞開，就搭在樓房裡面，從街上直接走進去。
import { gate, point, step, tower } from './layout.js';
import { index, volumes } from './town-plan.js';

const { sin, cos, abs, min, max, hypot, atan2 } = Math;
export const LOFT = 40;
// 敞開的店：地板比街面高一點點。
export const SILL = 0.07;
const PAD = 0.32;
const along = (i, r, x = 0) => {
  const [e, , s] = point(i * step, r, x, 0);
  return { x: e, z: s };
};
const spire = along(1, tower);
// 門牌前的街面。lateral 是往門的左右偏多少。
const porch = (id, more = 1.6) => {
  const q = index.get(id),
    off = q.depth / 2 + more;
  return { x: q.east + sin(q.angle) * off, z: q.south + cos(q.angle) * off };
};
// 真的那扇門在牆面的哪裡，算法和 town-mesh.js 的 panelRow() 相同。off 離牆多遠，side 往旁邊挪多少。
export function stoop(q, off, side = 0) {
  const v = volumes(q)[0],
    n = max(1, min(q.bays, Math.floor(v.width / 3.83))),
    slot = min(n - 1, Math.floor(((q.door + 0.5) * n) / q.bays)),
    x = v.x + ((slot + 0.5 - n / 2) * v.width) / n + side,
    z = v.front + off;
  return { x: q.east + x * cos(q.angle) + z * sin(q.angle), z: q.south - x * sin(q.angle) + z * cos(q.angle) };
}
// 騎樓、過道和縮進去的門面掛不了牌子。
export const plain = (q) => [2, 3, 5, 6].includes(q.model);
const inn = (u, v, a = 0.68) => ({ x: -16.85 + u * cos(a) + v * sin(a), z: -31.84 - u * sin(a) + v * cos(a) });
// 傢俱：半寬、半深、高。高於一公尺八的會擋鏡頭。
export const sizes = {
  table: [0.9, 0.5, 0.8], long: [1.9, 0.55, 0.8], round: [0.55, 0.55, 0.75], bench: [0.9, 0.2, 0.48], chair: [0.26, 0.26, 0.9],
  shelf: [0.9, 0.24, 2.3], bed: [0.62, 1.08, 0.7], chest: [0.55, 0.36, 0.7], counter: [1.7, 0.42, 1.05], stove: [0.75, 0.45, 2.6],
  anvil: [0.45, 0.35, 0.9], furnace: [1.5, 1.1, 4], trough: [0.9, 0.4, 0.7], grinder: [0.5, 0.45, 1.1], crates: [0.75, 0.6, 1.3], barrel: [0.36, 0.36, 0.95],
  sand: [2.1, 1.5, 1.05], board: [1.6, 0.09, 2.5], rack: [2.4, 0.2, 2.4], altar: [1.7, 0.45, 1], pew: [1.5, 0.32, 0.95], stele: [0.95, 0.22, 2.9],
  still: [0.8, 0.45, 1.6], mirror: [0.42, 0.14, 1.9], trophies: [1.7, 0.24, 1], nest: [0.36, 0.36, 0.3], tea: [0.5, 0.4, 0.48], cook: [0.85, 0.4, 1], candles: [0.24, 0.24, 1.4],
  // 貼牆或掛在頭頂，不擋路。
  rug: null, line: null, keys: null, herbs: null, clock: null, photos: null, sill: null, lamp: null, stair: [0.75, 1.9, 2.4],
};
// 每間：w 寬、d 深、h 高，turn 是整間轉多少。u 往右、v 往門。windows 的 wall：n 對著門，e 右，w 左。
const toTower = (p) => atan2(p.x - spire.x, p.z - spire.z);
const make = (id, o) => {
  const q = o.lot && !o.door && index.get(o.lot),
    // 敞開的店貼著樓房朝街的那一面。
    set = q ? q.depth / 2 - o.d / 2 : 0,
    door = o.door ?? null,
    base = q ? { x: q.east + sin(q.angle) * set, z: q.south + cos(q.angle) * set } : (o.base ?? door),
    a = q ? q.angle : (o.turn ?? 0),
    y = q ? SILL : LOFT,
    at = (u, v, more) => ({ ...more, x: base.x + u * cos(a) + v * sin(a), y, z: base.z - u * sin(a) + v * cos(a), u, v });
  return { id, ...o, door, base, a, y, at, open: !!q, exit: o.exit ?? [0, o.d / 2] };
};
// 五條街各一棟可以租的小屋。
export const homes = [
  { id: 'ore', i: 0, lot: 'H1R02-02', name: ['金街・鐘樓頂層閣', 'Clocktower Loft, Metal Avenue'] },
  { id: 'sea', i: 1, lot: 'H2R04-03', name: ['水街・臨湖望塔閣', 'Lakeview Loft, Tower Avenue'] },
  { id: 'grove', i: 2, lot: 'H3R02-02', name: ['木街・花香木陽台閣', 'Flower Balcony Loft, Wood Avenue'] },
  { id: 'forge', i: 3, lot: 'H4R02-02', name: ['火街・暖爐紅磚閣', 'Red-Brick Hearth Loft, Fire Avenue'] },
  { id: 'earth', i: 4, lot: 'H5R02-02', name: ['土街・石砌靜居閣', 'Stone Hermitage, Earth Avenue'] },
].map((o) => {
  // 候選那一塊不是住宅時，取同街最近的一棟。
  const want = along(o.i, 190, 90),
    lots = [...index.values()].filter((q) => q.i === o.i && q.type === 3 && q.col > 0 && plain(q)),
    q = lots.sort((m, n) => hypot(m.east - want.x, m.south - want.z) - hypot(n.east - want.x, n.south - want.z))[0];
  return { ...o, lot: q.id, door: stoop(q, 1.75), yaw: q.angle };
});
// 朝街的三個開間，照進來的是天光。
const bays = [-3.9, 0, 3.9].map((u) => ({ wall: 's', u, w: 1.25, y: 0.4, h: 2.6 }));
const inside8x7 = {
  w: 8, d: 7, h: 3.4,
  windows: [{ wall: 'n', u: 0.6, w: 3.4, y: 0.85, h: 1.9 }],
  lamps: [[-2.4, 2.3, 1.6, 5.5, 1], [2.6, 1.7, -2.4, 4.6, 0.8]],
};
// 水門邊的一條暗巷。
const alley = [...index.values()].filter((q) => q.i === 1 && q.type === 1 && q.r > 760 && q.col <= 1).sort((m, n) => n.r - m.r)[0];
// 小禮拜堂在哪一棟。門外的小劇場也用。
export const west = [...index.values()].filter((q) => q.type === 5 && q.east < -100).sort((m, n) => abs(m.south) - abs(n.south))[0];
export const rooms = Object.fromEntries(
  [
    make('hq', {
      name: ['攻略組前線指揮所', 'Vanguard Command Post'], door: along(1, 126.6, 6.4), w: 16, d: 12, h: 4.8, style: 'stone',
      windows: [{ wall: 'e', u: -2.4, w: 1.8, y: 1.2, h: 2 }, { wall: 'e', u: 2.4, w: 1.8, y: 1.2, h: 2 }, { wall: 'w', u: 0, w: 1.8, y: 1.2, h: 2 }],
      lamps: [[0, 3.4, 0, 9, 1.1], [-6, 2.6, -4, 5.5, 0.8], [6, 2.6, -4, 5.5, 0.8], [6, 2.6, 4, 5, 0.7]],
      furniture: [['rug', 0, 0.2, 0, 3.4, 2.6], ['sand', 0, 0, 0], ['board', -4.4, -5.85, 0], ['board', 4.4, -5.85, 0], ['table', -6.4, 1.8, 1], ['shelf', 0, -5.7, 0], ['crates', 7.1, 4.6, 0], ['crates', 7.1, 3, 1], ['barrel', 5.8, 5.2, 0], ['bench', -3.2, 0, 1], ['bench', 3.2, 0, 1], ['candles', -7.4, -3.4, 0]],
      spots: [['sand', 0, 1.6, ['五境沙盤', 'Relief Map'], ['看沙盤', 'Look at the relief map']], ['foes', -4.4, -5.6, ['首領圖板', 'Boss Board'], ['看首領圖板', 'Read the boss board']], ['roster', 4.4, -5.6, ['編成表和通緝榜', 'Roster and Wanted List'], ['看編成表', 'Read the roster']], ['evidence', -5.6, 1.8, ['證物桌', 'Evidence Table'], ['看證物桌', 'Look at the evidence']]],
    }),
    make('inn', {
      name: ['星芒旅店', 'Starbloom Inn'], door: inn(1.6, 3.3), turn: 0.68, w: 14, d: 12, h: 4.4, style: 'plaster',
      windows: [{ wall: 'w', u: -1.6, w: 1.6, y: 1, h: 1.9 }, { wall: 'w', u: 2, w: 1.6, y: 1, h: 1.9 }, { wall: 'e', u: 3, w: 1.6, y: 1, h: 1.9 }],
      lamps: [[0, 3.2, 1, 8, 1.1], [-4.6, 2.4, -3.8, 6, 1.2], [4.4, 2.6, -2.6, 6, 0.9]],
      furniture: [['rug', 0.4, 1.6, 0, 2.2, 1.7], ['counter', 3.6, -3.2, 0], ['keys', 3.6, -5.92, 0], ['shelf', 5.7, -5.7, 0], ['stove', -4.8, -5.4, 0], ['long', -3.4, -1.2, 1], ['bench', -4.4, -1.2, 1], ['bench', -2.4, -1.2, 1], ['round', 2, 3.4, 0], ['chair', 1.1, 3.4, 1], ['chair', 2.9, 3.4, 3], ['stair', 6.2, 1.2, 0], ['barrel', -6.4, 5.3, 0], ['candles', 6.4, -1.6, 0]],
      spots: [['ledger', 3.6, -2.6, ['寄售大帳本', 'Consignment Ledger'], ['翻開寄售帳本', 'Open the consignment ledger']], ['keys', 2, -3.2, ['客房鑰匙', 'Room Keys'], ['問住宿', 'Ask about a room']], ['up', 5.3, 2.6, ['往二樓的樓梯', 'Stairs to the Second Floor'], ['上樓', 'Go upstairs']], ['hearth', -4.8, -4.7, ['暖爐', 'Hearth'], ['烤烤火', 'Warm yourself']]],
    }),
    make('loft', { name: ['望塔客房', 'Tower-View Room'], base: inn(0, -4), turn: toTower(inn(0, -4)), style: 'plaster', from: 'inn', ...inside8x7,
      furniture: [['rug', 0, 0.6, 0, 2, 1.5], ['bed', -3.1, -2.2, 0], ['chest', -3.2, 0.2, 1], ['mirror', 3.75, 0.8, 1], ['round', 2.6, -2.4, 0], ['chair', 1.7, -2.5, 1], ['shelf', 3.7, 2.3, 1], ['lamp', -3.8, -0.9, 1], ['sill', 0.6, -3.5, 0]],
      spots: [['bed', -2.2, -2.2, ['客房的床', 'Bed'], ['躺下休息', 'Lie down']], ['store', -2.8, 0.2, ['個人倉庫箱', 'Storage Chest'], ['打開倉庫箱', 'Open the storage chest']], ['window', 0.6, -3.1, ['朝塔的窗', 'Tower Window'], ['推開窗', 'Push open the window']], ['mirror', 3.5, 0.8, ['銅框穿衣鏡', 'Brass Mirror'], ['照鏡子', 'Look in the mirror']]] }),
    make('forge', { name: ['瑪拉的鍛造工坊', 'Marla’s Forge'], lot: 'S4R01', w: 12, d: 10, h: 5, style: 'brick',
      windows: bays,
      lamps: [[-3.4, 1.4, -2.6, 8, 1.7], [3.6, 3, 1.4, 6, 0.8], [0, 3.6, -4, 5, 0.6]],
      furniture: [['furnace', -3.6, -3.8, 0], ['anvil', -1, -0.6, 0], ['trough', 1.8, -1.4, 0], ['grinder', 4.9, 1.6, 1], ['rack', 2.8, -4.75, 0], ['barrel', -5.4, 1.2, 0], ['barrel', -5.4, 2.1, 0], ['crates', 5, 4, 0], ['table', 4.9, -1.6, 1]],
      spots: [['blaze', -3.2, -2.5, ['地熱熔爐', 'Geothermal Furnace'], ['看爐火', 'Look into the furnace']], ['anvil', -1.4, -0.1, ['鐵砧', 'Anvil'], ['掄鎚打鐵', 'Work the anvil']], ['rack', 2.8, -4.4, ['限定兵器架', 'Weapon Rack'], ['看兵器架', 'Look at the weapon rack']]] }),
    make('herb', { name: ['露娜的香藥與結晶鋪', 'Luna’s Herb and Crystal Shop'], lot: 'S2R11', w: 10, d: 9, h: 4, style: 'plaster',
      windows: bays,
      lamps: [[0, 3, 0.6, 7, 1], [-3.4, 2.2, -3, 5, 0.9], [3.6, 2.2, -2.8, 5, 0.8]],
      furniture: [['rug', 0, 1.2, 0, 1.9, 1.4], ['counter', 0.4, -1.6, 0], ['shelf', -2, -4.2, 0], ['shelf', 0, -4.2, 0], ['shelf', 2, -4.2, 0], ['still', 4.4, -0.6, 1], ['herbs', 0, -3, 0, 4], ['herbs', 0, 0.4, 0, 4], ['barrel', -4.5, 3.8, 0], ['chest', -4.4, 0.4, 1]],
      spots: [['clinic', -1.2, -1.1, ['銀梭旅團問診簿', 'Silver Shuttle Clinic Notes'], ['翻看問診簿', 'Read the clinic notes']], ['still', 3.9, -0.6, ['蒸餾調藥桌', 'Still'], ['調藥', 'Brew a potion']], ['crystals', -4, 0.4, ['結晶櫃', 'Crystal Cabinet'], ['看結晶櫃', 'Look at the crystals']]] }),
    make('chapel', { name: ['生命紀念小禮拜堂', 'Chapel of Remembrance'], door: porch(west.id, 1.9), w: 9, d: 14, h: 6.4, style: 'stone',
      windows: [{ wall: 'e', u: -3, w: 0.9, y: 1.6, h: 3 }, { wall: 'e', u: 1, w: 0.9, y: 1.6, h: 3 }, { wall: 'w', u: -3, w: 0.9, y: 1.6, h: 3 }, { wall: 'w', u: 1, w: 0.9, y: 1.6, h: 3 }],
      lamps: [[0, 5.4, -4.4, 8, 1.2], [0, 1.6, -4.6, 5, 1], [0, 3.6, 3, 7, 0.6]],
      furniture: [['rug', 0, 1.4, 0, 0.8, 5], ['stele', 0, -6.6, 0], ['altar', 0, -5, 0], ['pew', -2.4, -0.6, 0], ['pew', 2.4, -0.6, 0], ['pew', -2.4, 1.4, 0], ['pew', 2.4, 1.4, 0], ['pew', -2.4, 3.4, 0], ['pew', 2.4, 3.4, 0], ['candles', -3.6, -5.4, 0], ['candles', 3.6, -5.4, 0]],
      spots: [['altar', 0, -4.4, ['獻花石台', 'Stone Altar'], ['在石台前默哀', 'Stand before the altar']]] }),
    make('depot', { name: ['無主的水門貨棧', 'Abandoned Water Gate Depot'], door: porch(alley.id, 1.7), w: 9, d: 7, h: 3.8, style: 'plank',
      windows: [{ wall: 'w', u: 0, w: 0.9, y: 2.1, h: 0.7 }],
      lamps: [[0.6, 2.6, -0.8, 5.5, 0.75], [-3, 2, 2, 3.6, 0.3]],
      furniture: [['line', -1.6, -1.4, 0, 3.6], ['table', 2.6, -2.2, 0], ['chair', 4, -1.4, 0], ['crates', -3.6, -2.8, 0], ['crates', -2, -2.85, 0], ['crates', -3.7, -1.4, 1], ['barrel', 4, 2.8, 0], ['barrel', 3.2, 2.9, 0], ['crates', 3.6, 1.4, 1]],
      spots: [['sheets', -1.6, -1.3, ['晾著的潮汐表', 'Tide Tables on the Line'], ['看晾著的紙', 'Look at the drying sheets']], ['seal', 2.6, -1.4, ['桌上的銅戳', 'Brass Stamp on the Table'], ['查看銅戳', 'Examine the stamp']], ['page', 1, 1.2, ['地上的半本借據', 'Half a Pawn Ledger'], ['撿起地上的紙', 'Pick up the paper']]] }),
    make('cabin', { name: ['我的小屋', 'My Loft'], door: homes[1].door, turn: toTower(homes[1].door), style: 'plaster', ...inside8x7,
      furniture: [['rug', 0, 0.8, 0, 2, 1.5], ['bed', -3.1, -2.2, 0], ['chest', -3.2, 0.2, 1], ['trophies', 2.1, -3.15, 0], ['cook', 3.5, 0.4, 1], ['tea', 0.2, 0.9, 0], ['chair', -0.8, 0.9, 1], ['chair', 1.2, 0.9, 3], ['nest', 3.4, 2.7, 0], ['photos', -3.9, -1.6, 1], ['clock', 3.92, -1.6, 3], ['sill', -0.6, -3.5, 0]],
      windows: [{ wall: 'n', u: -0.9, w: 2.6, y: 0.85, h: 1.9 }],
      spots: [['bed', -2.2, -2.2, ['自己的床', 'Your Bed'], ['躺下休息', 'Lie down']], ['store', -2.8, 0.2, ['倉庫箱', 'Storage Chest'], ['打開倉庫箱', 'Open the storage chest']], ['trophies', 2.1, -2.7, ['五行紀念台', 'Five-Realm Shelf'], ['看紀念台', 'Look at the shelf']], ['cook', 3, 0.4, ['灶台', 'Stove'], ['做點吃的', 'Cook something']], ['tea', 0.2, 1.4, ['茶几', 'Tea Table'], ['泡茶請客', 'Set out tea']], ['nest', 3, 2.4, ['寵物窩', 'Pet Bed'], ['看看小窩', 'Look at the pet bed']], ['echo', -0.9, -3.1, ['窗台', 'Window Sill'], ['看看窗台', 'Look at the sill']], ['photos', -2.4, -0.9, ['床頭的軟木板', 'Corkboard by the Bed'], ['看照片', 'Look at the photos']]] }),
  ].map((o) => [o.id, o]),
);
for (const r of Object.values(rooms)) {
  r.solids = r.furniture.flatMap(([kind, u, v, turn]) => {
    const s = sizes[kind];
    if (!s) return [];
    return [{ kind, u, v, hw: turn % 2 ? s[1] : s[0], hd: turn % 2 ? s[0] : s[1], top: s[2] }];
  });
  // 敞開的店裡掌櫃也站在旁邊，記號縮小一點，不跟人搶。
  r.marks = r.spots.map(([id, u, v, name, prompt]) => r.at(u, v, { id: r.id + '-' + id, room: r.id, name, prompt, wide: r.open ? 0 : 0.7 }));
}
// 住進別條街的小屋時，門口跟著換。
export function settleHome(id) {
  const home = homes.find((o) => o.id === id);
  if (!home) return;
  const fresh = make('cabin', { ...rooms.cabin, door: home.door, base: home.door, turn: toTower(home.door), name: home.name });
  Object.assign(rooms.cabin, fresh, { home: id });
  rooms.cabin.marks = rooms.cabin.spots.map(([key, u, v, name, prompt]) => fresh.at(u, v, { id: 'cabin-' + key, room: 'cabin', name, prompt, wide: 0.7 }));
}

// ---- 站在房間裡 ----
export const here = { room: null };
export const within = (p) => (here.room && (p.y ?? 0) > 20 ? here.room : null);
export const local = (r, p) => {
  const dx = p.x - r.base.x,
    dz = p.z - r.base.z;
  return [dx * cos(r.a) - dz * sin(r.a), dx * sin(r.a) + dz * cos(r.a)];
};
// 從 (u, v) 擠出傢俱和牆，傳回站得住的位置。
export function nudge(r, u, v) {
  const mw = r.w / 2 - PAD - 0.1,
    md = r.d / 2 - PAD - 0.1,
    clip = () => ((u = min(mw, max(-mw, u))), (v = min(md, max(-md, v))));
  clip();
  for (let k = 0; k < 6; k++) {
    let moved = false;
    for (const o of r.solids) {
      const du = o.hw + PAD - abs(u - o.u),
        dv = o.hd + PAD - abs(v - o.v);
      if (du <= 1e-6 || dv <= 1e-6) continue;
      if (du < dv) u += du * (u < o.u ? -1 : 1);
      else v += dv * (v < o.v ? -1 : 1);
      moved = true;
      clip();
    }
    if (!moved) return [u, v];
  }
  return null;
}
export function stroll(r, p, dx, dz) {
  const n = Math.ceil(hypot(dx, dz) / 0.12) || 1;
  let at = { x: p.x, y: LOFT, z: p.z };
  for (let k = 0; k < n; k++) {
    const [u, v] = local(r, { x: at.x + dx / n, z: at.z + dz / n }),
      to = nudge(r, u, v);
    if (!to) break;
    const { x, z } = r.at(...to);
    at = { x, y: LOFT, z };
  }
  return at;
}
export function rest(r, p) {
  const [u, v] = local(r, p),
    to = nudge(r, u, v) ?? nudge(r, r.exit[0], r.exit[1] - 0.9),
    { x, z } = r.at(...to);
  return { x, y: LOFT, z };
}
// 鏡頭被牆、天花板和高櫃擋住。
export function glance(r, origin, dir, far) {
  const [u, v] = local(r, origin),
    du = dir.x * cos(r.a) - dir.z * sin(r.a),
    dv = dir.x * sin(r.a) + dir.z * cos(r.a);
  let best = far + 1;
  const wall = (p, d, half) => abs(d) > 1e-6 && (best = min(best, max(0, ((d > 0 ? half : -half) - p) / d)));
  wall(u, du, r.w / 2 - 0.16);
  wall(v, dv, r.d / 2 - 0.16);
  if (dir.y > 1e-6) best = min(best, max(0, (LOFT + r.h - 0.2 - origin.y) / dir.y));
  if (dir.y < -1e-6) best = min(best, max(0, (LOFT + 0.25 - origin.y) / dir.y));
  for (const o of r.solids) {
    if (o.top < 1.8) continue;
    let t0 = 0,
      t1 = best;
    for (const [p, d, c, h] of [[u, du, o.u, o.hw], [v, dv, o.v, o.hd], [origin.y - LOFT, dir.y, o.top / 2, o.top / 2]]) {
      if (abs(d) < 1e-9) {
        if (abs(p - c) > h) t0 = Infinity;
        continue;
      }
      const m = (c - h - p) / d,
        n = (c + h - p) / d;
      t0 = max(t0, min(m, n));
      t1 = min(t1, max(m, n));
    }
    if (t0 <= t1 && t0 > 0.02) best = min(best, t0);
  }
  return best > far ? Infinity : best;
}
// ---- 敞開的店 ----
export const openRooms = Object.values(rooms).filter((r) => r.open);
// 瑪拉站在鐵砧旁邊，露娜站在櫃檯後面，都朝著街。
export const keepers = { marla: { ...rooms.forge.at(0.45, 0.1), yaw: rooms.forge.a }, luna: { ...rooms.herb.at(1, -2.4), yaw: rooms.herb.a } };
// 樓房裡要挖空多大。half 是半寬，high 是高，從臨街那一面往裡 deep。
export const hollows = new Map(openRooms.map((r) => [r.lot, { room: r.id, style: r.style, half: r.w / 2 + 0.3, high: r.h + 0.35, deep: r.d + 0.35 }]));
// 門前的柱子在哪裡，和 market.js 的開間對齊。
export const pillars = (q) => [1, 2, 3, 4].map((k) => (k / q.bays - 0.5) * q.width);
export const PILLAR = 0.29;
export const insideShop = (p) => (p.y ?? 0) < 6 && openRooms.find((r) => local(r, p).every((n, k) => abs(n) < [r.w, r.d][k] / 2)) || null;
// 街上的門。inside 用的出口在門邊。
export const doors = Object.values(rooms).filter((r) => r.door);
// 從望塔客房的窗口看孤塔，給支線最後那個清晨用。
export const overlook = { eye: { ...rooms.loft.at(rooms.loft.windows[0].u + 0.33, -3.1), y: LOFT + 1.5 }, target: { x: spire.x, y: 120, z: spire.z }, zoom: 2.2 };
export const landing = (r) => ({ ...r.at(...(nudge(r, r.exit[0], r.exit[1] - 2) ?? [0, 0])), look: r.a });
