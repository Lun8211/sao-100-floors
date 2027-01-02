// 花燈的記號與換燈的規則（quests/quest-main-bloom-day.md 第 2 章）。不碰畫面，可以用 Node 測。
// 史坦刻的記號只有直線：一豎，旁邊幾道短刻。居民以為一個記號是一戶人家，其實一個是一個人（npcs/npc-lamp-bearer.md）。
// 窗台上刻著記號，木箱的每一格也有。花瓣要送回同一個記號的窗台，拿錯了露米娜會推回去，沒有懲罰。

// 每個記號是幾條線段 [x0, y0, x1, y1]，畫在寬 1、高 1 的框裡，y 往下
const stem = [0.5, 0.06, 0.5, 0.94],
  // side：1 往右、-1 往左、0 穿過去；tilt：往上斜多少
  cut = (y, side, tilt = 0.12, long = 0.32) => (side ? [0.5, y, 0.5 + side * long, y - tilt] : [0.5 - long * 0.8, y + tilt * 0.8, 0.5 + long * 0.8, y - tilt * 0.8]);
export const MARKS = {
  rin: [stem, cut(0.34, 1), cut(0.56, 1)],
  tak: [stem, cut(0.34, -1), cut(0.56, -1)],
  oru: [stem, cut(0.3, 1), cut(0.48, 1), cut(0.66, 1)],
  lin: [stem, cut(0.36, -1), cut(0.6, 1)],
  sae: [stem, cut(0.36, 1), cut(0.6, -1)],
  kei: [stem, cut(0.42, 0), cut(0.62, 0)],
};
// 箱子的六格，順序固定。最後兩格是別家的，這一趟用不到
export const BOX = ['oru', 'tak', 'sae', 'lin', 'rin', 'kei'];
// 四扇窗照順序走，每一扇刻著哪個記號
export const HOMES = [
  { id: 'host', mark: 'rin' },
  { id: 'height', mark: 'tak' },
  { id: 'granny', mark: 'oru' },
  { id: 'empty', mark: 'lin' },
];

export function createRound() {
  const used = new Set();
  let at = 0,
    wrong = 0;
  return {
    get at() {
      return at;
    },
    get home() {
      return HOMES[at] ?? null;
    },
    get done() {
      return at >= HOMES.length;
    },
    get wrong() {
      return wrong;
    },
    // 箱子現在的樣子：每一格的記號、花瓣還在不在
    cells: () => BOX.map(mark => ({ mark, full: !used.has(mark) })),
    // 拿第 k 格的花瓣：對了就換好這一扇、輪到下一扇
    take(k) {
      const mark = BOX[k];
      if (at >= HOMES.length || !mark || used.has(mark)) return 'empty';
      if (mark !== HOMES[at].mark) {
        wrong++;
        return 'wrong';
      }
      used.add(mark);
      at++;
      return 'right';
    },
    // 重新整理之後接著走：前面 n 扇已經換好
    skip(n) {
      while (at < n && at < HOMES.length) used.add(HOMES[at++].mark);
    },
  };
}
// 給 SVG 用的路徑，框的大小是 s
export const pathOf = (mark, s = 100) => MARKS[mark].map(([a, b, c, d]) => `M${(a * s).toFixed(1)} ${(b * s).toFixed(1)}L${(c * s).toFixed(1)} ${(d * s).toFixed(1)}`).join('');
