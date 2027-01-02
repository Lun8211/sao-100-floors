// 廣場拱廊的寄售台和公益攤：單子、價錢、位置和台詞。不碰畫面。
import { quota, stocked, crafts } from './plot-plan.js';

const { max, min, sin, cos } = Math;
const money = (n) => n.toLocaleString('en-US');

// 拱廊的位置，和 plaza.js 的 workshops() 相同。u 沿著廊，v 朝外。
export const arcade = { x: 11.68, z: -26.54, yaw: -0.68 };
const spot = (u, v) => ({ x: arcade.x + u * cos(arcade.yaw) + v * sin(arcade.yaw), z: arcade.z - u * sin(arcade.yaw) + v * cos(arcade.yaw), yaw: arcade.yaw });
const bay = 1.952;
// 三座公益攤，和最靠旅店那一格的寄售台。廊柱之間是花牆，攤子擺在花牆前面、布棚底下。
const OUT = 1.12;
export const booths = crafts.map((craft, k) => ({ id: 'fair-booth' + k, craft, ...spot((k - 1.5) * bay, OUT) }));
export const desk = { id: 'consign', ...spot(1.5 * bay, OUT) };
export const spots = [
  { ...desk, wide: 0.8, talk: true, height: 1.1, name: ['寄售台', 'Consignment Desk'], prompt: ['看看寄售的單子', 'See the consignment orders'] },
  ...booths.map((o) => ({ ...o, wide: 0.8, talk: true, height: 1.1, name: ['公益攤', 'No-Fee Stall'], prompt: ['看看公益攤', 'Look over the no-fee stall'] })),
];
// 擋路的部分：四張台子，和寄售台旁邊堆包裹的地方。
export const stallSolids = () =>
  [...booths.map((o) => [o, 0.66]), [desk, 0.68], [spot(1.5 * bay + 1.18, OUT), 0.4]].map(([o, hw]) => ({ x: o.x, z: o.z, c: cos(arcade.yaw), s: sin(arcade.yaw), hw, hd: 0.3, top: 0.95, base: 0, reach: Math.hypot(hw, 0.3) }));

// ---- 單子 ----
// 每打通一境多開三張。扣掉手續費的淨利，照做工給一千二到一千六，全部加起來最多兩萬一。
export const PER = 3;
export const fee = { poor: 1200, normal: 1300, good: 1450, perfect: 1600, cap: 21000 };
// 單子之外自己練手的工錢，算進探索週期的雜項收入。
export const practice = { poor: 150, normal: 180, good: 210, perfect: 250 };
const [S, A, C] = crafts;
export const orders = [
  [S, '巡邏隊的長戟砥石', 'whetstones for the patrol’s halberds', '五門巡邏隊', 'the Five Gates Patrol'],
  [A, '船工用的止癢膏', 'itch salve for the boatmen', '水街船工', 'the boatmen of Water Street'],
  [C, '夜班的乾糧包', 'ration packs for the night shift', '土街窯場', 'the Earth Avenue kilns'],
  [S, '貨車輪箍的補釘', 'rivets for cartwheel rims', '洛安的車隊', 'Rowan’s carters'],
  [A, '染坊的固色水', 'fixing solution for the dye shop', '水街染坊', 'the dye shop'],
  [C, '木材行的午飯', 'lunch for the timber yard', '木街木材行', 'the timber yard'],
  [S, '工坊的平口鑿', 'flat chisels for the workshop', '製輪院', 'the wheelwrights'],
  [A, '先遣隊的解毒劑', 'antidotes for the scouts', '攻略組先遣隊', 'the vanguard scouts'],
  [C, '守橋人的熱湯料', 'soup packs for the bridge watch', '水門守橋人', 'the Water Gate bridge watch'],
  [S, '船錨的扣環', 'shackles for the anchors', '船塢', 'the boatyard'],
  [A, '禮拜堂的藥草水', 'herb water for the chapel', '禮拜堂', 'the chapel'],
  [C, '行會集會的蜜餅', 'honey cakes for the guild meeting', '五大行會', 'the five guilds'],
  [S, '塔梯用的防滑釘', 'studs for the tower stairs', '指揮所', 'the headquarters'],
  [A, '總攻用的回復藥', 'healing draughts for the assault', '指揮所', 'the headquarters'],
  [C, '進塔的行軍糧', 'marching rations for the climb', '指揮所', 'the headquarters'],
].map(([craft, zh, en, who, whom], k) => ({ id: 'order-' + (k + 1), n: k + 1, craft, text: [zh, en], who: [who, whom] }));
export const orderOf = (id) => orders.find((o) => o.id === id);
export const blankStall = () => ({ order: '', grade: '', done: [], earned: 0 });
// 額度剩不到一張單的底價，就不再接單。
const room = (stall) => fee.cap - stall.earned >= fee.poor;
export const openOrders = (lit, stall) => (room(stall) ? orders.slice(0, lit * PER).filter((o) => !stall.done.includes(o.id) && o.id !== stall.order) : []);
export function take(stall, lit, id) {
  if (stall.order || !openOrders(lit, stall).some((o) => o.id === id)) return false;
  Object.assign(stall, { order: id, grade: '' });
  return true;
}
// 做成一件。手上的單子要的正好是這門手藝，就算是那一件。
export function make(stall, craft, quality) {
  if (!stall.order || stall.grade || orderOf(stall.order)?.craft !== craft) return false;
  stall.grade = quality in practice ? quality : 'normal';
  return true;
}
// 交貨，傳回拿到多少。
export function hand(stall) {
  if (!stall.order || !stall.grade) return 0;
  const col = max(0, min(fee[stall.grade], fee.cap - stall.earned));
  stall.done.push(stall.order);
  stall.earned += col;
  Object.assign(stall, { order: '', grade: '' });
  return col;
}

// ---- 台詞 ----
const act = (zh, en, deed) => ({ text: [zh, en], do: [deed] });
const bye = { text: ['先這樣。', 'That’s all for now.'] };
const benches = {
  [S]: ['火街，瑪拉工坊的鐵砧', 'the anvil in Marla’s forge on Forge Street'],
  [A]: ['木街，露娜鋪裡的蒸餾桌', 'the still in Luna’s shop on Wood Avenue'],
  [C]: ['水街口，榛婆的鐵板', 'Granny Hazel’s griddle on Water Street'],
};
const grades = { poor: ['勉強能用', 'just about usable'], normal: ['合格', 'sound'], good: ['手藝不錯', 'well made'], perfect: ['挑不出毛病', 'faultless'] };
export function deskScript(c) {
  const { stall } = c.life,
    held = orderOf(stall.order),
    list = openOrders(c.lit.length, stall).slice(0, 4),
    tally = [`已經交了 ${stall.done.length} 張，淨賺 ${money(stall.earned)} 柯爾。`, `${stall.done.length} orders delivered. ${money(stall.earned)} Col earned, after fees.`];
  if (held && stall.grade)
    return {
      start: {
        lines: [[`（攤開${held.text[0]}，照著光看了一遍。）${grades[stall.grade][0]}。`, `(You lay out the ${held.text[1]} and check them against the light.) ${grades[stall.grade][1][0].toUpperCase() + grades[stall.grade][1].slice(1)}.`]],
        choices: [act(`交給${held.who[0]}。`, `Send them to ${held.who[1]}.`, 'life:consign:hand'), bye],
      },
    };
  if (held)
    return {
      start: {
        lines: [
          [`手上這張：${held.who[0]}要${held.text[0]}。`, `Your order: ${held.text[1]}, for ${held.who[1]}.`],
          [`到${benches[held.craft][0]}做好，再拿回來。`, `Make them at ${benches[held.craft][1]}, then bring them back.`],
        ],
        choices: [act('這張退掉。', 'Give this one back.', 'life:consign:drop'), bye],
      },
    };
  if (list.length)
    return {
      start: {
        lines: [['賽琳娜的字，一行一張單。手續費已經先扣掉了，寫多少就拿多少。', 'Selena’s handwriting, one order to a line. The fee is already taken off, so the figure you see is the figure you get.'], ...(stall.done.length ? [tally] : [])],
        choices: [...list.map((o) => act(`${o.who[0]}：${o.text[0]}。（${money(fee.poor)}–${money(fee.perfect)} 柯爾）`, `${o.text[1][0].toUpperCase() + o.text[1].slice(1)}, for ${o.who[1]}. (${money(fee.poor)}–${money(fee.perfect)} Col)`, 'life:consign:' + o.id)), bye],
      },
    };
  const why = !room(stall)
    ? ['這一層的額度都領完了。想練手就去工作檯，一件一百五到兩百五。', 'You’ve filled the quota for this floor. For practice, any workbench pays 150 to 250 a piece.']
    : c.lit.length < 5
      ? ['現在沒有單子。再亮一道門紋，五大行會才敢多下三張。', 'No orders right now. The guilds will place three more when the next gate mark lights up.']
      : ['單子都交完了。想練手就去工作檯，一件一百五到兩百五。', 'Every order is filled. For practice, any workbench pays 150 to 250 a piece.'];
  return { start: { lines: [why, ...(stall.done.length ? [tally] : [])], choices: [bye] } };
}
// 公益攤三座，接下《平抑結晶潮》以前都用布蓋著。
const goods = {
  [S]: [['砥石一塊一百八，買兩塊不加價。', 'A whetstone is 180. Two cost twice as much, and not a Col more.'], ['架子還空著。瑪拉的鐵砧等人來敲。', 'The rack is still empty. Marla’s anvil is waiting.']],
  [A]: [['解毒劑三百。紅圈價劃掉了，底下是露娜的字：「多的退給你。」', 'Antidotes, 300. The red price is struck out. Under it, in Luna’s hand: “Overcharged? We’ll refund you.”'], ['玻璃架擦得很乾淨，一瓶都還沒有。', 'The glass rack is spotless, and quite empty.']],
  [C]: [['行軍乾糧一包八十。榛婆多放了一撮肉桂。', 'Ration packs, 80 each. Granny Hazel has put in an extra pinch of cinnamon.'], ['籃子鋪好了布，等著裝乾糧。', 'The baskets are lined with cloth, waiting for rations.']],
};
export const fairOpen = (c) => c.step('side-fair-price') !== 'new';
// 架上擺幾批，-1 是還沒開張。
export const shelf = (side, craft) => (side.prosper ? 3 : min(3, Math.round((stocked(side, craft) / quota(side)) * 3)));
export const boothScript = ({ craft }) => (c) => !fairOpen(c) ? { start: { lines: [['攤子用布蓋著，繩結打得很整齊。旅店的人每天早上來掃一次。', 'The stall is covered with a sheet, neatly tied down. Someone from the inn sweeps around it every morning.']], choices: [bye] } } : ({
  start: {
    lines: [
      ['木牌上寫著：「公益攤，不收手續費。每人限買兩份。」', 'The board reads: “No-fee stall. Two per customer.”'],
      shelf(c.side, craft) ? goods[craft][0] : goods[craft][1],
      ...(c.side.prosper ? [['隔壁黑市的價牌翻過去了，背面畫了一隻貓。', 'The black market’s price board next door has been turned around. Someone drew a cat on the back.']] : []),
    ],
    choices: [bye],
  },
});
