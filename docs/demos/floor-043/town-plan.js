import { shared } from './chance.js';
import { gate, step, point } from './layout.js';
import { lot, blocked, shopLots, streets } from './lots.js';

// 地籍與繪製分離。對同一門牌重建時，鄰居和其他地塊的隨機序列不變。
export function seedOf(label) {
  let v = 2166136261;
  for (const c of label) v = Math.imul(v ^ c.charCodeAt(0), 16777619);
  return v >>> 0;
}
function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
const pick = (a, r) => a[Math.floor(r() * a.length)];
export const trades = [
  ['試銀所', '金箔作坊', '鐘錶修造所', '銅燈鑄坊', '衡器檢校所'],
  ['補網棚', '染布院', '帆布裁場', '香藥曬院', '製繩坊'],
  ['木料庫', '育苗圃', '紙漿坊', '車輪作坊', '茶葉焙房'],
  ['玻璃窯', '鍛造間', '麵包烤坊', '燈芯工坊', '鍋具鑄坊'],
  ['陶窯', '石材場', '香料乾倉', '釀酒院', '鮮果分揀場'],
];
const link = [0, 1, 3, 2, 4, 0, 2, 4, 3, 1, 3, 1, 0, 4, 2, 1, 0, 4, 2, 3, 0, 4, 2, 3, 1];
const gear = [
  'balance',
  'bench',
  'clock',
  'forge',
  'balance',
  'net',
  'cloth',
  'cloth',
  'garden',
  'net',
  'wood',
  'garden',
  'vat',
  'wheel',
  'oven',
  'forge',
  'forge',
  'oven',
  'lantern',
  'forge',
  'oven',
  'stone',
  'crate',
  'vat',
  'fruit',
];
const civic = [
  ['街坊水井', 'well'],
  ['洗衣院', 'cloth'],
  ['公共烤房', 'oven'],
  ['郵驛馬車房', 'wheel'],
  ['街坊藥所', 'garden'],
  ['卸貨棧', 'crate'],
  ['學舍', 'bench'],
  ['旅舍', 'lantern'],
  ['果子鋪', 'fruit'],
  ['公秤房', 'balance'],
  ['桶匠院', 'vat'],
  ['守夜鐘樓', 'clock'],
];
const homes = [
  ['合院民居', 'laundry'],
  ['匠人住宅', 'garden'],
  ['花窗公寓', 'balcony'],
  ['學徒宿舍', 'laundry'],
  ['茶館', 'lantern'],
  ['菜圃小宅', 'garden'],
];
export const species = ['香樟', '銀杏', '垂柳', '粉櫻', '赤楓', '白梨', '柏樹', '橘樹'];
export const profiles = ['長脊', '山牆', '雙脊', '偏廈', '採光樓', '坡屋塔樓'];
export const uses = ['臨街店鋪', '行業配套', '公共服務', '住宅生活', '庭園樹木', '廣場拱廊'];
export const wards = streets.map((s) => s[0] + '街');
const greens = [
  [1, 6, 0, 4],
  [2, 5, 0, 2, 6],
  [0, 3, 5, 7, 0],
  [4, 1, 6, 7],
  [7, 5, 1, 4],
];
const roofs = [
  [0x46585a, 0x88513c, 0x507970],
  [0x2b6068, 0x447a80, 0x875347],
  [0x6b5641, 0x9a4e29, 0x755039],
  [0x8d3626, 0xba5431, 0x664538],
  [0x9a613d, 0xb77146, 0x84523d],
];
// 五條街各有主色：奶油金、淺藍、嫩綠、珊瑚粉、暖杏。每街三種深淺，同一排不會連成一片。
const plaster = [
  [0xf5dfa9, 0xf7ecd0, 0xf0cf8a],
  [0xc6dee9, 0xeef2ec, 0xa9cddd],
  [0xd0e2b6, 0xf2f0da, 0xb5d09b],
  [0xf4c6b4, 0xf9e7db, 0xeba995],
  [0xf6d4a4, 0xf8ecd5, 0xecba86],
];
// 屋瓦和木構的顏色。順序對應上面的 roofs 和 trim，選樣時仍認舊的編號，房屋的門窗配置才不會跟著變。
const tiles = [
  [0x5f909c, 0xcf7d54, 0x79ad9f],
  [0x3f86a2, 0x6db2c0, 0xc9795c],
  [0x6f9f6c, 0xc27a4c, 0x93b57b],
  [0xc9583f, 0xdd8156, 0x9c5a68],
  [0xc98a50, 0xdba764, 0xb0705a],
];
const timbers = [
  [0x3f7f7a, 0xa9713f, 0x8f5a35, 0x5f8f86, 0xf0e2c4, 0xb98149],
  [0x3f7391, 0x5b8ea8, 0x9a6f4a, 0x2f6078, 0xeef0ea, 0x7fa9ba],
  [0x5b8052, 0xa5733f, 0x7d9a62, 0x8a5f38, 0xf0ecd6, 0x4c7257],
  [0xb05a48, 0xa8604c, 0xc9836a, 0x9a6a54, 0xf6e6da, 0xb8624e],
  [0xb87d46, 0xa9764a, 0x6f8f7c, 0xc88f52, 0xf5e6cb, 0x97795a],
];
const trim = [0x244c47, 0x713d2b, 0x823923, 0x425345, 0x3f5362, 0x794424];
export const structures = [
  '木柱騎樓',
  '石券連廊',
  '退台曬院',
  '錯落雙翼',
  '穿堂巷宅',
  '拱頂工棚',
  '偏塔角樓',
  '鋸齒天窗',
];
const layouts = {
  wheel: [7, 0, 3],
  wood: [0, 7, 3],
  laundry: [2, 4, 0],
  lantern: [6, 1, 3],
  well: [1, 4],
  forge: [7, 3, 5],
  oven: [5, 6, 1],
  garden: [2, 3, 4, 5],
  clock: [6, 1],
  cloth: [2, 0, 5],
  vat: [5, 3, 0],
  net: [0, 7, 2],
  stone: [7, 1],
  fruit: [2, 1, 4],
  crate: [4, 7, 0],
  balance: [1, 6, 3],
  balcony: [2, 3, 4],
};
export const town = [],
  index = new Map(),
  shops = [],
  garden = [],
  arcades = [],
  blocks = [];
const neighbors = new Map(),
  used = new Set();
const other = (value, size, test) => {
  for (let n = 0; n < size; n++) if (!test((value + n) % size)) return (value + n) % size;
  return value;
};
function record(q, adjacent = []) {
  const { id, i, r, x, side } = q,
    R = random(seedOf(id)),
    s = seedOf(id + 'plan');
  const [east, , south] = point(i * step, r, x, 0);
  q.seed = s;
  q.east = east;
  q.south = south;
  q.angle = -i * step - (side * Math.PI) / 2;
  if (q.type === 4) {
    q.kind = other(q.kind ?? pick(greens[i], R), species.length, (k) =>
      adjacent.some((a) => a?.type === 4 && a.kind === k),
    );
    q.name = species[q.kind];
    q.h = +(q.h ?? 6.3 + R() * 6.6 + (q.kind === 6 ? 3 : 0)).toFixed(2);
    q.width = +((q.kind === 6 ? 0.39 : q.kind === 2 ? 0.94 : 0.76) * q.h * (0.82 + R() * 0.31)).toFixed(
      2,
    );
    q.lean = +(R() * 0.26 - 0.13).toFixed(3);
    q.boughs = 7 + Math.floor(5 * R());
    q.age = 6 + Math.floor(62 * R());
    q.form = ['疏枝', '偏冠', '雙峰', '低展'][s % 4];
    q.bed = s % 3;
  } else {
    const important = ['clock', 'lantern', 'well'].includes(q.gear);
    q.profile = other(important && R() < 0.68 ? 5 : Math.floor(R() * 6), 6, (p) =>
      adjacent.some((a) => a?.profile === p),
    );
    q.form = profiles[q.profile];
    q.bays = 3 + Math.floor(3 * R());
    q.levels = (q.type === 0 ? 3 : q.type === 3 ? 2 : 1) + Math.floor(R() * 2);
    q.h = +(
      q.type === 5
        ? 9 + R() * 2
        : q.type === 0
          ? 10.25 + (s % 3) * 2.7 + R() * 0.58
          : 1.46 + 3.94 * q.levels + R() * 1.17
    ).toFixed(2);
    q.width = +(q.width ?? 15.8 + R() * 3.95).toFixed(2);
    q.depth = +(q.depth ?? 13.3 + R() * 3.7).toFixed(2);
    q.pitch = +(0.32 + R() * 0.33).toFixed(3);
    q.roof = pick(roofs[i], R);
    // 牆色在最後才定，這裡只讓亂數照原來的次數往下走。
    R();
    q.wood = pick(trim, R);
    // 單獨的面寬和進深讓出檐口、鄰間距及前門操作區。
    if (q.type === 5) q.width = 12.54;
    if (q.type === 0) q.width = 19.48;

    q.bays = Math.min(Math.floor(q.width / 3.87), q.bays);
    q.door = Math.floor(R() * q.bays);
    q.trim = s % 4;
    q.age = 9 + Math.floor(R() * 153);
    const kit = q.type === 5 ? [1, 0, 5] : layouts[q.gear] || [2, 3, 4, 5, 6, 0];
    const candidates = kit.filter(
      (k) => !(k === 4 && (q.type === 0 || q.width < 15)) && !adjacent.some((o) => o?.model === k),
    );
    q.model = pick(
      candidates.length
        ? candidates
        : [0, 1, 2, 3, 5, 6, 7].filter((k) => !adjacent.some((o) => o?.model === k)),
      R,
    );
    if ([0, 1, 2, 4].includes(q.model)) q.h = Math.max(q.h, 8.76 + 0.1 * (s % 7));
    if (q.model === 5 || q.model === 7) q.h = Math.min(12.54, q.h);
    q.setback = +(2.55 + R() * 0.82).toFixed(2);
    if (q.type === 0 && q.store < 0)
      q.h = [17.49, 22.56, 18.44, 14.73, 18.9, 14.64, 18.4, 19.21][q.side < 0 ? q.j : 7 - q.j];
    q.form = structures[q.model];
    q.ridge = profiles[q.profile];
    q.workSide = q.door * 2 < q.bays ? 1 : -1;
    // 先檢查可見構件組合，撞款的門面改開間、門位或窗飾，不用門牌及連續尺寸充當差異。
    const style = () =>
      [
        q.model,
        q.profile % 2,
        q.roof,
        q.bays,
        Math.floor((q.h - 4.52) / 3.55),
        q.door,
        q.trim,
        q.wood,
        q.gear,
      ].join('/');
    for (let n = 0; n < 60 && used.has(style()); n++) {
      q.trim = (q.trim + 1) % 4;
      if (n % 4 === 3) q.door = (q.door + 1) % q.bays;
      if (n % 20 === 19) {
        q.bays = 3 + ((q.bays - 2) % Math.max(1, Math.floor(q.width / 3.87) - 2));
        q.door = q.door % q.bays;
      }
    }
    q.surface = style();
    used.add(q.surface);
    q.wall = plaster[i][q.seed % 3];
    q.roof = tiles[i][roofs[i].indexOf(q.roof)];
    q.wood = timbers[i][trim.indexOf(q.wood)];
    q.workSide = q.door * 2 < q.bays ? 1 : -1;
  }
  if (index.has(id)) throw Error(id);
  town.push(q);
  index.set(id, q);
  return q;
}
const pad = (n) => String(n).padStart(2, '0');
for (let i = 0; i < 5; i++)
  for (const side of [-1, 1]) {
    let last;
    for (let j = 0; j < 33; j++) {
      const a = lot(i, j, side);
      if (blocked(a.r)) continue;
      const store = shopLots.findIndex((t) => t.i === i && t.s === side && t.j === j);
      const id = 'S' + (i + 1) + (side > 0 ? 'R' : 'L') + pad(j + 1);
      const q = record(
        {
          id,
          i,
          side,
          j,
          x: side * 33,
          r: a.r,
          type: 0,
          name: a.title[0],
          gear: gear[5 * i + link[a.kind]],
          store,
          width: 20.45,
          depth: 18,
        },
        [last],
      );
      shops.push(q);
      neighbors.set(id, q);
      last = q;
    }
  }
const layout = shared('plan', 4343),
  slope = Math.tan(Math.PI / 5);
for (let i = 0; i < 5; i++)
  for (let row = 0, r = 133; r < 863; r += 27, row++) {
    if (Math.abs(r - 340) < 20 || Math.abs(r - 640) < 18) continue;
    for (const side of [-1, 1]) {
      const prefix = i + 1 + (side === 1 ? 'R' : 'L');
      for (let col = 0, x = 58; x < r * slope - 16; x += 26, col++) {
        const address = (j, k) => prefix + pad(j + 1) + '-' + pad(k + 1),
          key = address(row, col);
        const tree = layout() < 0.17 || Math.floor(x / 26) % 6 === 0;
        // 與舊城配置保持同一棵樹或同一棟房的位置。避開牆根和廣場外沿。
        for (let skip = 0; skip < (tree ? 1 : 4); skip++) layout();
        const id = (tree ? 'T' : 'H') + key,
          R = random(seedOf(id + 'use'));
        const q = {
          id,
          i,
          side,
          row,
          col,
          r: row === 0 ? r + 8 : r,
          x: side * (x + (col === 0 ? 2 : 0)),
          type: 4,
        };
        const adj = [neighbors.get(address(row - 1, col)), neighbors.get(address(row, col - 1))];
        if (!tree) {
          const type =
            col === 0
              ? 1
              : Math.abs(r - 340) < 49 || Math.abs(r - 640) < 49 || col % 6 === 3
                ? 2
                : R() < 0.51
                  ? 3
                  : R() < 0.53
                    ? 2
                    : 1;
          q.type = type;
          if (row === 0) {
            q.width = 14.8;
            q.depth = 12.55;
          }
          if (type === 1) {
            const source = shops
              .filter((a) => a.i === i && a.side === side)
              .reduce((a, b) => (Math.abs(a.r - r) < Math.abs(b.r - r) ? a : b));
            const k = col === 0 ? link[lot(i, source.j, side).kind] : Math.floor(R() * 5);
            q.name = trades[i][k];
            q.gear = gear[i * 5 + k];
            if (col === 0) q.owner = source.id;
          } else {
            const options = type === 2 ? civic : homes;
            const k = other(Math.floor(R() * options.length), options.length, (n) =>
              adj.some((a) => a?.name === options[n][0]),
            );
            [q.name, q.gear] = options[k];
          }
        }
        record(q, adj);
        neighbors.set(key, q);
        blocks.push(q);
      }
    }
  }
for (const s of shops) {
  let best = Infinity;
  for (const q of blocks)
    if (q.i === s.i && q.side === s.side && q.name === trades[s.i][link[lot(s.i, s.j, s.side).kind]]) {
      const delta = Math.hypot(q.r - s.r, q.x - s.x);
      if (delta < best) {
        best = delta;
        s.rear = q.id;
      }
    }
}
for (const s of shops) {
  const supplier = index.get(s.rear);
  if (supplier && !supplier.owner) supplier.owner = s.id;
}
for (let j = 0; j < 50; j++) {
  if (j % 10 < 2 || j % 10 > 8) continue;
  const a = (j * Math.PI) / 25,
    i = Math.round(j / 10) % 5;
  const make = (type, r) => {
    const q = record({
      id: (type === 4 ? 'P' : 'A') + pad(j),
      type,
      i,
      r: r * Math.cos(a - i * step),
      x: r * Math.sin(a - i * step),
      side: 1,
      j,
      gear: civic[j % 12][1],
      name: civic[j % 12][0],
      width: 15.7,
      depth: 10,
    });
    q.angle = -a;
    return q;
  };
  arcades.push(make(5, 132));
  if (j % 2 === 0) garden.push(make(4, 113));
}
export function townView(q, mode = 'street') {
  const t = q.type === 4;
  const h = mode === 'roof' ? q.h + 18 : t ? 1.77 : 1.86;
  const off =
    mode === 'roof'
      ? 19
      : mode === 'back'
        ? t
          ? -9.65
          : -(q.depth / 2 + (q.type === 5 ? 3.67 : q.type === 0 ? 7.35 : 6.6))
        : t
          ? 9.65
          : q.depth / 2 + (q.type === 5 ? 6.3 : q.col === 1 ? 5.75 : 7.31);
  const work = q.door < q.bays / 2 ? 1 : -1;
  const lateral = mode === 'roof' ? 13 : t ? 3.11 : -work * 0.56;
  const x = q.east + Math.cos(q.angle) * lateral + Math.sin(q.angle) * off;
  const z = q.south - Math.sin(q.angle) * lateral + Math.cos(q.angle) * off;
  const focus = mode === 'roof' || t ? 0 : (mode === 'back' ? -1 : 1) * q.depth * 0.46;
  return {
    eye: [x, h, z],
    target: [
      q.east + Math.sin(q.angle) * focus,
      mode === 'roof' ? q.h * 0.44 : t ? q.h * 0.51 : 3.92,
      q.south + Math.cos(q.angle) * focus,
    ],
  };
}
// 沿地塊的局部 +Z 造街坊，主街商戶反轉以保留前店展示面。
export function volumes(q) {
  const w = q.width,
    z = q.depth / 2,
    h = q.h,
    k = q.model,
    r = q.setback,
    s = q.workSide;
  const block = (x, width, front, base, top, finish = true) => ({ x, width, front, base, top, finish });
  if (k === 0 || k === 1) return [block(0, w, z - r, 0, 4.68, false), block(0, w, z, 4.68, h)];
  if (k === 2) return [block(0, w, z, 0, 4.68, false), block(0, w, z - r, 4.68, h)];
  if (k === 3 || k === 6) {
    const size = w * (k === 6 ? 0.322 : 0.421),
      shoulder = k === 6 ? h + 3.18 : q.type === 0 ? h : Math.max(5.57, h * 0.72);
    return [
      block((-s * size) / 2, w - size, z - r, 0, h),
      block((s * (w - size)) / 2, size, z, 0, shoulder),
    ];
  }
  if (k === 4) {
    const gap = 3.88,
      part = (w - gap) * 0.5;
    return [
      block(-(w - part) / 2, part, z, 0, 4.68, false),
      block((w - part) / 2, part, z, 0, 4.68, false),
      block(0, w, z, 4.68, h),
    ];
  }
  return [block(0, w, z - (k === 7 ? 1.46 : 0.81), 0, h)];
}

// 與街坊共用同一座標表。首列因廣場向外退八米，僅容納人行巷。
export function streetsOfWard() {
  const result = [];
  for (let i = 0; i < 5; i++)
    for (let s of [-1, 1]) {
      const angle = -i * step;
      function line(x, r, width, depth, curb = 0) {
        const [east, , south] = point(-angle, r, x, 0);
        result.push({ i, x, r, angle, east, south, width, depth, curb });
      }
      for (let k = 0; k < 23; k++) {
        const x = k === 0 ? 46.8 : k === 1 ? 72 : 45 + k * 26;
        const start = Math.max(137, (x + 4) / Math.tan(Math.PI / 5)),
          length = gate - start - 9;
        if (length >= 10) line(s * x, start + length / 2, k ? 5.6 : 7.5, length, 0.24);
      }
      for (let d = 146.5; d < 864; d += 27) {
        if (Math.abs(d - 340) < 12 || Math.abs(d - 640) < 11) continue;
        const r = d === 146.5 ? 149.27 : d;
        const len = r * Math.tan(Math.PI / 5) - 46;
        line(s * (46 + len * 0.5), r, len, d === 146.5 ? 1.18 : 4.68);
      }
    }
  return result;
}

// 按 96 米分格，只有進入市區才建立。候選仍按原有的各類距離精確判定。
export function nearbyLots() {
  const width = 96, reach = 168, blocks = new Map();
  const cell = (v) => Math.floor(v / width);
  for (let i = 0; i < town.length; i++) {
    const q = town[i], key = cell(q.east) * 256 + cell(q.south);
    const limit = q.type === 5 ? reach : q.type !== 4 ? 112 : q.id.startsWith('P') ? 152 : 52;
    if (!blocks.has(key)) blocks.set(key, []);
    blocks.get(key).push({ i, limit });
  }
  return (x, z, visit) => {
    for (let u = cell(x - reach); u <= cell(x + reach); u++)
      for (let v = cell(z - reach); v <= cell(z + reach); v++) {
        const block = blocks.get(u * 256 + v);
        if (!block) continue;
        for (const { i, limit } of block) {
          const dx = town[i].east - x, dz = town[i].south - z;
          if (Math.abs(dx) > limit || Math.abs(dz) > limit) continue;
          const d = Math.hypot(dx, dz);
          if (d <= limit) visit(i, d);
        }
      }
  };
}
