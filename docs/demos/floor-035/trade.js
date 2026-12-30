// 老傑夫的買賣：貨架、價格、看圖測驗。買賣結算用共用的 shop.js，這裡只放第 35 層的內容。不碰畫面，可用 node 測試。
import { createShop } from '../../shared/shop/shop.js';

// 價格是原型暫定值：本層旅店一晚 600–1,100 Col，原作只說地圖很貴。
export const GOODS = {
  'item-f035-compass': { name: '指南針', en: 'Compass', price: 400, note: '看得到東南西北，不知道路通到哪' },
  'item-f035-forest-map': { name: '森林地圖', en: 'Forest Map', price: 1200, note: '看得到每條路現在通往哪一區' },
  'item-f035-potion': { name: '回復藥水', en: 'Healing Potion', price: 150, note: '回復四成的血，最多帶 5 瓶' },
};
export const START_COL = 2000, // 買得起地圖、指南針和兩瓶藥水。沒有地圖不能進森林，所以開場一定要夠
  POTION_MAX = 5,
  MAP = 'item-f035-forest-map',
  COMPASS = 'item-f035-compass',
  POTION = 'item-f035-potion';
export const REFUSE = { not_enough_col: '錢不夠。', bag_full: '你帶不下了。', out_of_stock: '賣完了。' };

// purse：{ col, potions }，由戰鬥模組保管。
export function createTrade({ purse, now = () => 0 }) {
  const has = { [MAP]: false, [COMPASS]: false };
  let tx = 0;
  const inventory = {
    count: (id) => (id === POTION ? purse.potions : +has[id]),
    canAdd: (id, n) => (id === POTION ? purse.potions + n <= POTION_MAX : !has[id] && n === 1),
    add(id, n) {
      if (id === POTION) purse.potions += n;
      else has[id] = true;
    },
    remove(id, n) {
      if (id === POTION) purse.potions -= n;
      else has[id] = false;
      return true;
    },
  };
  const shop = createShop({
    id: 'f035-jeff-stall',
    shelf: Object.fromEntries(Object.entries(GOODS).map(([k, g]) => [k, { price: g.price }])),
    now,
    wallet: {
      col: () => purse.col,
      add: (n) => {
        purse.col += n;
      },
    },
    inventory,
  });
  return {
    has,
    buy: (id) => shop.buy(id, 1, { txId: ++tx }),
    full: (id) => !inventory.canAdd(id, 1),
    price: (id) => shop.quote(id).buy,
  };
}

// 三題都答對才賣地圖。第一題用入口現在真正的路。
export function mapQuiz(roads, random = Math.random) {
  roads = roads.filter((r, i) => roads.findIndex((q) => q.to === r.to) === i); // 兩條路通往同一區時只留一條，答案才唯一
  const pick = roads[Math.floor(random() * roads.length)];
  return [
    {
      ask: `告示板寫著：${roads.map((r) => `${r.dir}邊通 ${r.to}`).join('、')}。你想去 ${pick.to}，往哪邊走？`,
      choices: roads.map((r) => `${r.dir}邊`),
      right: roads.indexOf(pick),
      why: `找到 ${pick.to}，看它前面寫的方向，是${pick.dir}邊。`,
    },
    {
      ask: '你在同一區待太久，會變的是什麼？',
      choices: ['我會被送回入口', '這一區的路會接到別的地方', '什麼都不會變'],
      right: 1,
      why: '人沒有動，是路換了。所以地圖要重新看。',
    },
    {
      ask: '一支隊伍，該有幾個人會看地圖？',
      choices: ['隊長一個就好', '至少兩個'],
      right: 1,
      why: '拿地圖的人倒下，其他人就走不出來了。至少要兩個。',
    },
  ];
}
