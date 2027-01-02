// 代步：城門之間的順路空車、城外舊運料道的疾行、廣場測繪台的順風車，還有公告板旁的收發木箱。規則和話都在這裡，不碰畫面。
import { gate, step } from './layout.js';
import { fields, locate, margin, trail } from './field-plan.js';
import { local, worlds } from './realm-plan.js';
import { hearth, road } from './root-plan.js';
import { lane, rests as jars } from './kiln-plan.js';
import { rests as posts } from './rail-plan.js';
import { rests as troughs } from './quarry-plan.js';
import { steps as wharf } from './tide-plan.js';

const { abs, atan2, cos, hypot, sin, PI } = Math;
const along = (i, r, x = 0) => ({ x: r * sin(i * step) + x * cos(i * step), z: x * sin(i * step) - r * cos(i * step) });
export const streets = [['金門', 'Metal Gate'], ['水門', 'Water Gate'], ['木門', 'Wood Gate'], ['火門', 'Fire Gate'], ['土門', 'Earth Gate']];

// ---- 順路空車 ----
// 牌子立在街邊，車停在牌子外側。yaw 讓人面向大街。
const stop = (id, i, r, x, name) => ({ id, i, ...along(i, r, x), yaw: atan2(-x * cos(i * step), -x * sin(i * step)), wide: 0.9, talk: true, name, prompt: ['看平車的站牌', 'Read the cart stop sign'] });
export const stops = [
  stop('cart-plaza', 4.5, 24, 0, ['轉移門廣場的平車站', 'Plaza Cart Stop']),
  ...streets.map(([zh, en], i) => stop('cart-' + i, i, gate - 46, i === 0 ? -10.5 : 10.5, [zh + '的平車站', en + ' Cart Stop'])),
];
// 空車停在牌子旁邊，車身順著街。
export const parked = (o) => ({ x: o.x + 2.3 * cos(o.yaw), z: o.z - 2.3 * sin(o.yaw), yaw: o.yaw + PI / 2 });
// 走到這麼近，站牌就點亮了。
export const near = 9;
// 下車站的位置：牌子靠街心的那一側。
export const arrive = (o) => {
  const to = o.id === 'cart-plaza' ? { x: 0, z: 0 } : along(o.i, gate - 46),
    d = hypot(to.x - o.x, to.z - o.z),
    p = { x: o.x + ((to.x - o.x) / d) * 2.6, z: o.z + ((to.z - o.z) / d) * 2.6 };
  return { ...p, look: atan2(p.x - to.x, p.z - to.z) };
};

// ---- 五境的營地 ----
export const camps = [
  { ...hearth, id: 'camp-wood', zone: 'W03', name: ['軸木林營火', 'Axlewood Campfire'] },
  { ...jars[0], id: 'camp-fire', zone: 'W04', name: ['鳴汽谷水缸', 'Steam Canyon Water Jar'] },
  { ...troughs[0], id: 'camp-earth', zone: 'W05', name: ['階硯臺石水槽', 'Stair-Ink Stone Trough'] },
  { ...posts[0], id: 'camp-metal', zone: 'W01', name: ['鳴鉚嶺工棚', 'Rivet Ridge Work Shed'] },
  { ...wharf, id: 'camp-water', zone: 'city', name: ['水門濕階', 'Water Gate Steps'] },
].map(({ id, zone, x, z, name }) => ({ id, zone, x, z, name }));
export const reached = 12;
// 車隊把人放在營地靠城的那一邊，面向營地。
export const dropAt = (o) => {
  const d = hypot(o.x, o.z),
    p = { x: o.x - (o.x / d) * 2.4, z: o.z - (o.z / d) * 2.4 };
  return { ...p, look: atan2(p.x - o.x, p.z - o.z) };
};
export const table = { id: 'map-table', x: 7.2, z: 8.2, yaw: 0, wide: 0.9, talk: true, name: ['銅版地圖測繪台', 'Bronze Map Table'], prompt: ['看地圖測繪台', 'Look at the map table'] };
export const box = { id: 'yard-box', x: 13.6, z: -4.6, yaw: atan2(-13.6, 4.6), wide: 0.8, talk: true, name: ['製輪院收發木箱', 'Wheelwright Drop Box'], prompt: ['打開收發木箱', 'Open the drop box'] };

// 擋路的部分：站牌的柱子、停著的車和收發木箱。
export const waySolids = () => {
  const block = (x, z, a, hw, hd, top) => ({ x, z, c: cos(a), s: sin(a), hw, hd, top, base: 0, reach: hypot(hw, hd) });
  return [...stops.flatMap((o) => [block(o.x, o.z, o.yaw, 0.12, 0.12, 2.3), (({ x, z, yaw }) => block(x, z, yaw, 0.72, 0.95, 1.1))(parked(o))]), block(box.x, box.z, box.yaw, 0.36, 0.26, 1.1)];
};

// ---- 舊運料道 ----
export const pace = { wait: 2, boost: 1.45 };
// 人是不是踩在壓實的路面上：五條放射貨路，和五片花海裡的舊路。
export function onRoad(zone, p) {
  const f = fields.indexOf(zone);
  if (f >= 0) {
    const [x, r] = locate(f, p);
    return f === 2 ? margin(f, x, r) < 0.6 : abs(x - trail(f, r)) < 3;
  }
  const i = worlds.indexOf(zone);
  if (i < 0 || i === 1) return false;
  const [x, r] = local(i, p),
    mid = i === 2 ? road(r) : i === 3 ? lane(r) : null;
  return mid ? hypot(mid.x - p.x, mid.z - p.z) < 5.5 : abs(x) < 7;
}
// 連續走滿兩秒才跑得順。停下來、離開路面或有怪物追著就重新算。
export function createStride() {
  let t = 0;
  return {
    step(dt, { zone, at, speed, busy }) {
      const ok = !busy && speed > 1 && onRoad(zone, at);
      t = ok ? t + dt : 0;
      return t >= pace.wait;
    },
  };
}

// ---- 話 ----
const bye = { text: ['先這樣。', 'That’s all for now.'] };
const act = (zh, en, ...deeds) => ({ text: [zh, en], do: deeds });
export const pinSets = { trade: ['商鋪', 'shops'], door: ['掛鈴的門', 'doors with bells'], cache: ['後巷箱子', 'supply crates'], home: ['招租的小屋', 'lofts to let'] };
export function stopScript(o, c) {
  const { gates } = c.life.travel,
    others = stops.filter((q) => q !== o && (q.id === 'cart-plaza' || gates.includes(q.id)));
  return {
    start: {
      lines: others.length
        ? [['送完貨的空車正要往回走。車夫拍拍車板：「順路，上來吧。」', 'An empty cart is about to head back. The driver pats the boards. “I’m going that way. Hop on.”']]
        : [['站牌上畫著五座城門，都還沒點亮。', 'The sign shows five gates, none of them lit.'], ['走到哪一座門，那一座的牌子就會亮，以後可以搭空車過去。', 'Walk to a gate and its sign lights up. After that you can ride there.']],
      choices: [...others.map((q) => act(`搭車去${q.id === 'cart-plaza' ? '廣場' : streets[q.i][0]}。`, `Ride to the ${q.id === 'cart-plaza' ? 'plaza' : streets[q.i][1]}.`, 'life:cart:' + q.id)), bye],
    },
  };
}
export function tableScript(c) {
  const known = camps.filter((o) => c.life.travel.camps.includes(o.id)),
    { pins } = c.life.travel;
  return {
    start: {
      lines: [['銅版上刻著五條街和五片境域。旁邊是貨車隊的出發時刻。', 'Five streets and five realms are engraved in the bronze. The caravan times are chalked beside them.'], ...(known.length ? [] : [['還沒走到過任何一處營地。先用腳走一趟，車隊才認得你。', 'You haven’t reached any camp yet. Walk there once and the caravans will know you.']])],
      choices: [
        ...known.map((o) => act(`搭貨車去${o.name[0]}。`, `Ride the caravan to the ${o.name[1]}.`, 'life:ride:' + o.id)),
        { text: ['挑小地圖要標的東西。', 'Choose what the minimap shows.'], to: 'pins' },
        bye,
      ],
    },
    pins: {
      lines: [['插在上面的小旗，會跟著出現在小地圖上。', 'Whatever you flag here will show on your minimap.']],
      choices: [...Object.entries(pinSets).map(([k, [zh, en]]) => act(`${pins.includes(k) ? '收起' : '標出'}${zh}。`, `${pins.includes(k) ? 'Hide' : 'Show'} ${en}.`, 'life:pin:' + k)), bye],
    },
  };
}
export function boxScript(c) {
  return c.yard
    ? { start: { lines: [['箱子裡鋪著木屑。蓋子內側是阿爾登的字：「油壺放進來，錢放旁邊。」', 'The box is lined with sawdust. Alden’s hand is on the inside of the lid: “Flask in here. Money beside it.”']], choices: [act('看看箱子裡的東西。', 'See what’s inside.', 'life:shop:box'), bye] } }
    : { start: { lines: [['箱蓋鎖著，上面烙著製輪院的車輪印。', 'The lid is locked and branded with the wheelwright’s mark.'], ['先去木門的製輪院見阿爾登一面，他才會給你鑰匙。', 'Meet Alden at the yard by the Wood Gate first, and he’ll give you a key.']] } };
}
