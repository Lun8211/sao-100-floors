// 街上的路人走哪裡、何時多何時少、嘴裡說什麼。不碰畫面，Node 可以直接測。
import { point, step } from './layout.js';
import { index } from './town-plan.js';
import { alleyAt, lane, OUTER, world } from './city2-plan.js';

const { abs, cos, hypot, sin } = Math;
const at = (i, r, x) => {
  const [e, , s] = point(i * step, r, x, 0);
  return [e, s];
};

// 敞開的工坊、指揮所和染坊院子不當作回家的門。
const busy = new Set(['S4R01', 'S2R11', 'S2R04', 'S2R13']);
// 店屋的門開在正面正中間，off 是離門面多遠。
export const doorstep = (q, off) => ({ x: q.east + (q.depth / 2 + off) * sin(q.angle), z: q.south + (q.depth / 2 + off) * cos(q.angle) });
// 會有人進出的店門，同一側相鄰的兩家一組，路人從一家走到另一家。
export const thresholds = [0, 1, 2, 3, 4].flatMap((i) => {
  const pairs = [],
    row = [...index.values()].filter((q) => q.i === i && !q.ghost && !q.original && q.type === 0 && !busy.has(q.id)).sort((a, b) => a.side - b.side || a.r - b.r);
  for (let k = 1; k < row.length; k++) if (row[k].side === row[k - 1].side) (pairs.push([row[k - 1], row[k]]), k++);
  return pairs;
});

// 走法：街心兩側各一條，店後的巷子一條。
const strip = (i, s) => [50, 94, OUTER.to].map((r) => ((p) => [p.x, p.z])(world(i, r, lane(i, r) + s * (i === 1 ? 1.5 : 1.7))));
const behind = (i, s) => [OUTER.from, OUTER.to].map((r) => at(i, r, alleyAt(i, s)));
const inward = [[0, -27], [26, -8], [16, 22], [-16, 22], [-26, -8]];
// 廣場上繞開花壇和噴泉的走法。
const plaza = [
  { id: 'plaza-0', points: [[-5, -136], [0, -126], [0, -27]] },
  { id: 'plaza-1', points: [[131, -37], [110, -37], [26, -8]] },
  { id: 'plaza-2', points: [[84, 107], [16, 22]] },
  { id: 'plaza-3', points: [[-84, 107], [-16, 22]] },
  { id: 'plaza-4', points: [[-131, -37], [-26, -8]] },
  { id: 'plaza-ring', points: [[0, -27], [13, -9], [23, -4], [26, -8], [16, 22], [-16, 22], [-26, -8], [-18, -22]], loop: true },
  { id: 'plaza-across', points: [[57, -19], [-35, 49]] },
];
for (const o of plaza) {
    const i = +o.id.at(-1);
    // 紫藤城的廣場擺回了測繪台、日晷和長椅，路人繞開走。
    if (o.id === 'plaza-across') o.points = [[34, -8], [10, 11.5], [-4, 15.5], [-20, 28]];
    else if (o.id === 'plaza-ring') o.points.splice(4, 2, [17, 26], [-17, 26]);
    else if (!o.loop) o.points = [at(i, 50, lane(i, 50)), inward[i]];
  }
// points 是場景座標 [x, z]。wide 是可以往兩旁偏多少。
export const routes = [
  ...plaza.map((o) => ({ ...o, wide: 0.6, dense: true })),
  ...[0, 1, 2, 3, 4].flatMap((i) =>
    [-1, 1].flatMap((s) => [
      { id: `front-${i}0${s}`, points: strip(i, s), wide: 0.6, dense: true },
      { id: `back-${i}0${s}`, points: behind(i, s), wide: 0.8 },
    ]),
  ),
  // 起點和終點在門板後面，走進去就看不見了。
  ...thresholds.map(([a, b], k) => {
    const out = (q, d) => ((p) => [p.x, p.z])(doorstep(q, d));
    return { id: 'home-' + k, points: [out(a, -0.9), out(a, 4.2), out(b, 4.2), out(b, -0.9)], wide: 0.3, home: true };
  }),
];

// 清晨、日暮、夜晚、正午各有幾成的人在外面。
export const share = (hour) => [0.8, 0.7, 0.2, 1][hour] ?? 1;
export const crowd = { pool: 110, caps: { laptop: 44, phone: 16 }, reach: { laptop: 58, phone: 36 } };

// 屋門現在開多大，零到一。有人在門口兩公尺半內就打開。
export function swing(door, members, dt) {
  const by = members.some((m) => m.fade > 0.05 && m.route?.home && abs(m.x - door.x) < 2.5 && hypot(m.x - door.x, -m.y - door.z) < 2.5),
    to = by ? 1 : 0;
  return door.open + Math.sign(to - door.open) * Math.min(abs(to - door.open), dt * 2.6);
}

// 靠近時偶爾聽到的一句。後面的消息比前面的新，先講新的。
export const gossip = [
  { when: (c) => c.cleared, lines: [['CONGRATULATIONS 亮起來那一刻，整座廣場都在歡呼！', 'When CONGRATULATIONS lit up, the whole plaza cheered!'], ['聽，清晨孤塔的鐘聲把早市木笛的第五拍補上了！', 'Listen. The tower bell fills in the fifth beat of the market flute!'], ['第四十四層啊……先讓我再吃一塊蜜餅。', 'Floor 44, huh… Let me have one more honey cake first.']] },
  { when: (c) => c.lit.length === 5 && !c.cleared, lines: [['五道鐘聲震得我茶杯都在響！', 'Those five bells made my teacup rattle!'], ['榛婆激動得連煎鍋都敲凹了，還好鍋具鋪替她備著新鍋！', 'Granny Hazel got so excited she dented her pan. Good thing the pan shop kept a spare!']] },
  { when: (c) => c.side.choice === 'exposed', lines: [['賣假潮表的斷梭客，終於被趕出五座城門了！', 'The Shuttlebreakers who sold false tide tables have been thrown out of all five gates!'], ['瓦爾大哥今天把盾擦亮，重新背上去了。', 'Val polished his shield today and put it on again.']] },
  { when: (c) => c.kinds >= 1, lines: [['真的假的？帶蜂蜜進淺粉花海，那些藥罐蟲居然會講舊工坊的天氣？', 'For real? Bring honey to the pink meadow and those jar beetles recite the old workshop weather?'], ['難怪最近鐘錶店的微齒輪賣到缺貨。', 'No wonder the clock shop ran out of micro gears.']] },
  { when: (c) => !c.cleared, lines: [['銀梭旅團的先遣船真可惜……沒看準潮汐就出海了。', 'A pity about the Silver Shuttle’s scout boat… They sailed without checking the tide.'], ['火街的疊鋼斷了三個月，刀都不敢用力砍。', 'No folded steel from Fire Avenue for three months. I’m afraid to swing my blade hard.']] },
  { when: (c) => c.lit.length < 5, lines: [['今早木笛又少一拍，不知道哪天才聽得全。', 'The flute dropped a beat again this morning. I wonder when we’ll hear the whole tune.']] },
  { when: (c) => c.hour === 2, lines: [['這麼晚還在外面？早點休息吧。', 'Out this late? Get some rest.']] },
];
export const talkOf = (c) => {
  const heard = gossip.filter((o) => o.when(c));
  return [...(heard[0]?.lines ?? []), ...heard.slice(1).flatMap((o) => o.lines)];
};
export const murmur = { near: 4, chance: 0.25, seconds: 2.5, rest: 5 };
// 路人經過時會不會開口。每個人走近一次只擲一次。
export function createMurmurs(rng = Math.random) {
  const met = new Set();
  let calm = 0,
    now = null,
    last = -1;
  return {
    get now() {
      return now;
    },
    update(dt, me, members, view) {
      calm = Math.max(0, calm - dt);
      if (now && ((now.left -= dt) <= 0 || hypot(now.who.x - me.x, -now.who.y - me.z) > murmur.near * 2.2)) (now = null), (calm = murmur.rest);
      for (const m of members) {
        const d = abs(m.x - me.x) > 12 || m.fade < 0.6 ? 99 : hypot(m.x - me.x, -m.y - me.z);
        if (d > murmur.near * 1.8) met.delete(m);
        else if (d < murmur.near && !met.has(m)) {
          met.add(m);
          if (now || calm || rng() >= murmur.chance) continue;
          const lines = talkOf(view());
          let k = Math.floor(rng() * lines.length);
          if (k === last) k = (k + 1) % lines.length;
          last = k;
          now = { who: m, text: lines[k], left: murmur.seconds };
        }
      }
      return now;
    },
    hush() {
      now = null;
      met.clear();
    },
  };
}
