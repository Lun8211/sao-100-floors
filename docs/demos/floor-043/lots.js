import { storeR } from './city2-plan.js';

export const streets = [
  ['金', 'Ore'],
  ['水', 'Sea'],
  ['木', 'Grove'],
  ['火', 'Forge'],
  ['土', 'Earth'],
];
const trades = [
  ['銀器', '珠寶', '銅燈', '鐘錶', '金工'],
  ['漁具', '帆布', '纜繩', '香藥', '染坊'],
  ['木輪', '花坊', '木器', '茶葉', '紙坊'],
  ['刀具', '玻璃', '鍋具', '麵包', '風燈'],
  ['陶壺', '果鋪', '香料', '酒窖', '石器'],
];
const english = [
  'Silver',
  'Jewels',
  'Lamplight',
  'Clockwork',
  'Gold',
  'Tackle',
  'Sailcloth',
  'Cordage',
  'Herbs',
  'Dyes',
  'Wheels',
  'Florist',
  'Timber',
  'Tea',
  'Paper',
  'Blades',
  'Glass',
  'Cookware',
  'Bakery',
  'Lanterns',
  'Pottery',
  'Fruit',
  'Spices',
  'Wine',
  'Stone',
];
const palettes = [
  [0x185568, 0xcd9233, 0x682435],
  [0x226c91, 0x367a7a, 0x43548a],
  [0x3d663d, 0x658446, 0xa54d35],
  [0xa83921, 0xc37622, 0x763127],
  [0x933e26, 0xb3813d, 0x586035],
];
export const shopLots = [];
export const blocked = (d) => Math.abs(d - 340) < 18 || Math.abs(d - 640) < 18;
export function lot(i, j, s) {
  const k = (j * 3 + (s === 1 ? 2 : 0) + i) % 5;
  return {
    i,
    j,
    s,
    r: 150 + j * 22.3,
    kind: i * 5 + k,
    title: [trades[i][k], english[i * 5 + k]],
    color: palettes[i][(j + (s + 1)) % 3],
  };
}
for (let i = 0; i < 5; i++)
  for (let j = i === 1 ? 8 : 0; j < 33; j++)
    for (let s of [-1, 1]) {
      const q = lot(i, j, s);
      if (blocked(q.r)) continue;
      // 只留右側有櫃檯的鋪位，離廣場的遠近照新的街道。
      if ((q.r = storeR(i, s, j)) === null) continue;
      shopLots.push(Object.freeze(q));
    }
