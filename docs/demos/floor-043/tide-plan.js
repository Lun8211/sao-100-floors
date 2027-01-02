// 《凝霜踏潮》的路線和數值：水門濕階、游泳、踏冰、三座航標浮樁、塞壬提斯，以及淺藍花海的囚羽雛怪和判罪鴉羽。
// 不碰畫面，Node 可以直接測。
import { R, gate, span, step, tower } from './layout.js';
import { local, worldPoint } from './realm-plan.js';

const { sin, cos, abs, min, max, hypot, atan2, floor, PI } = Math;
const f = (n) => n / 60;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)),
  smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t)),
  wrap = (a) => a - 2 * PI * floor((a + PI) / (2 * PI));
export const spotOf = (x, r) => worldPoint(1, x, r);

// ---- 海面和岸 ----
export const LEVEL = -2;
// 水門外的濕階：十五級往下走進水裡，兩側是擋土牆。
export const stair = { half: 10, from: gate, count: 15, rise: 0.22, tread: 0.66 };
export const stairEnd = stair.from + stair.count * stair.tread;
// 從水面到水底多深就踩不到，得用游的。
export const DEEP = 1.1;
const lean = atan2(span, R - gate);
// 離岸多遠。城的一側是水門的岸，左右兩側是花海的岸。
export function offing(x, r) {
  const half = (span * (R - r)) / (R - gate);
  return { gate: r - gate, side: (half - abs(x)) * cos(lean) };
}
export function inSea(p) {
  const [x, r] = local(1, p);
  if (r < gate || hypot(x, r) > R - 4) return false;
  return offing(x, r).side > 0;
}
// 孤塔的塔身和前庭。塔門還關著，外圍先不讓人靠上去。
export const keep = [{ x: 0, r: tower, size: 71 }, { x: 0, r: tower - 58, size: 41 }];
// 塔裡一層疊一層，走路的規則在 spire-plan.js。

// ---- 航標浮樁 ----
// 點亮以後底座升起一圈石台，成為站得住的小島。
export const buoys = [
  { id: 'buoy1', x: -36, r: 1030 },
  { id: 'buoy2', x: 44, r: 1165 },
  { id: 'buoy3', x: -18, r: 1296 },
].map((o) => ({ ...o, ...spotOf(o.x, o.r), sea: [o.x, o.r] }));
export const isle = { radius: 3.4, top: LEVEL + 0.28, core: 0.95 };
export const court = { ...spotOf(8, 1319), radius: 24, sea: [8, 1319] };
// 滑索在曬索亭這一頭停下來的地方，也是落水以後被推回的地方。
export const winch = { id: 'winch', ...spotOf(-7.4, gate - 7.4) };
export const landing = { ...spotOf(-4.6, gate - 5.4), yaw: 0 };
export const steps = { ...spotOf(0, gate + 1.2) };

// 水面以下的地形。沒有立足點時傳回 null。
export function bedAt(x, r, lit = none) {
  for (const b of buoys) if (lit.has(b.id) && hypot(x - b.sea[0], r - b.sea[1]) < isle.radius) return isle.top;
  if (abs(x) <= stair.half && r < stairEnd) return -stair.rise * (1 + floor((r - stair.from) / stair.tread)) + 0.05;
  return null;
}
const none = new Set();
// 場地現在的樣子。lit 是已經點亮的航標，frozen 是腳下踩得出冰，walk.js 靠它決定站多高。
export const sea = { lit: new Set(), frozen: false };
export function deckAt(p) {
  const [x, r] = local(1, p),
    bed = bedAt(x, r, sea.lit);
  if (bed === null) return LEVEL;
  if (sea.frozen) return max(bed, LEVEL);
  return LEVEL - bed > DEEP ? LEVEL : bed;
}
export function solids() {
  const disc = (x, r, size, top) => ({ ...spotOf(x, r), r: size, top, base: LEVEL - 4, reach: size }),
    turn = -step,
    wall = (x) => ({ ...spotOf(x, (stair.from + stairEnd) / 2 + 0.2), c: cos(turn), s: sin(turn), hw: 0.45, hd: (stairEnd - stair.from) / 2 + 0.2, top: 0.6, base: LEVEL - 4, reach: hypot(0.45, 6) });
  return [...keep.map((o) => ({ ...disc(o.x, o.r, o.size, 40), keep: true })), ...buoys.map(({ sea: [x, r] }) => disc(x, r, isle.core, 2)), wall(-stair.half - 0.4), wall(stair.half + 0.4)];
}

// ---- 游泳 ----
// 沒有踏冰的東西，水一深就只能游。水裡拔不了劍，也不能格擋、閃避和用劍技。
export const swim = { pace: 0.42, sprint: 0.32, wade: 0.5, sink: 1.24 };
// 外海的暗潮：離岸六十公尺開始把人往岸邊推，再往外就游不動了。點亮一座航標減三成。
export const tide = { from: 60, over: 50, push: 3.4, ease: 0.3, onIce: 0.2 };
export function shove(p, lit = sea.lit.size) {
  const [x, r] = local(1, p),
    o = offing(x, r),
    d = min(o.gate, o.side),
    power = tide.push * smooth((d - tide.from) / tide.over) * (1 - tide.ease * lit);
  if (power <= 0) return { x: 0, z: 0, power: 0 };
  // 航道上一律往水門退，遠處往最近的岸退。
  const home = abs(x) < 220 && r < 1520 ? 1 : smooth(0.5 + (o.side - o.gate) / 60),
    u = Math.sign(x || 1) * cos(lean) * (1 - home),
    v = (1 - home) * sin(lean) - home,
    n = hypot(u, v) || 1,
    a = spotOf(0, 0),
    b = spotOf((u / n) * power, (v / n) * power);
  return { x: b.x - a.x, z: b.z - a.z, power };
}

// ---- 踏冰 ----
// 靴子一腳一塊六角浮冰。主倉、靴跟的備用夾層和一次性綁帶都以秒計。
export const ice = {
  size: 2.5, thick: 0.12, apart: 1.15, life: 7, crack: 4.5, renew: 3.6, keep: 64, early: 0.18, ahead: 1.35, brittle: 2.6,
  salt: 150, reserve: 45, crawl: 0.6, narrow: 0.56,
  load: 1.2, loading: 0.7,
  vent: 0.2, regain: 0.15,
  box: { below: 0.35, fill: 0.35, every: 60 },
  strap: { seconds: 60, life: 4.5 },
};
// 弧形粗霜：最近八公尺裡轉了六十度以上，那一段冰面就又粗又滑。牠吃過一次虧，十二秒內會看著腳下。
export const arc = { length: 8, turn: 1.05, skid: 1.5, near: 1.7, every: 12 };
// 落水以後多久會被暗潮捲走，捲走要付多少代價。
export const rescue = { time: 3, share: 0.15, from: 40, hook: 32 };
// 塞壬提斯在遠處試探：還沒點亮的航標附近，隔一陣子就有一道水刃掠過來。
export const probe = { near: 5, far: 40, every: 3.1, first: 1.4, warn: 0.95, life: 0.75, off: 13, reach: 26, wide: 1.5, dmg: 0.07, level: 60 };

// 踏冰和游泳的狀態。step 每格走一次，傳回腳步快慢、往哪裡漂，還有這一格發生的事。
export function createTide({ roll = Math.random } = {}) {
  const s = {
    // dry 在岸上、wade 涉水、swim 游泳、ice 踏冰。
    mode: 'dry',
    depth: 0,
    boots: false,
    salt: ice.salt,
    reserve: ice.reserve,
    strap: 0,
    loading: 0,
    // 落水還剩幾秒自救。fallen 時腳下結不了冰。
    fallen: false,
    left: 0,
    floes: [],
    boxes: new Map(),
    outer: false,
  };
  let bend = [],
    number = 0,
    wait = probe.first,
    // 上一刻站在哪裡，和走得多快多遠。位置每幀才動一次，規則一幀走好幾步，要攤平來算。
    past = null,
    run = { x: 0, z: 0 };
  const lay = (p, small, lead) => {
    const last = s.floes.at(-1),
      heading = last ? atan2(p.x - last.x, p.z - last.z) : 0,
      floe = { id: ++number, x: p.x, z: p.z, lead, age: 0, life: s.boots ? ice.life : ice.strap.life, size: small ? ice.narrow : 1, turn: heading + (number % 5) * 0.21, coarse: false };
    s.floes.push(floe);
    if (s.floes.length > ice.keep) s.floes.shift();
    // 沿路轉了多少。
    if (last) bend.push({ floe, heading, far: hypot(p.x - last.x, p.z - last.z) });
    let far = 0,
      from = bend.length;
    while (from > 0 && far < arc.length) far += bend[--from].far;
    bend = bend.slice(from);
    let turned = 0;
    for (let i = 1; i < bend.length; i++) turned += wrap(bend[i].heading - bend[i - 1].heading);
    const fresh = far >= arc.length * 0.8 && abs(turned) * (s.clasp ? 1.2 : 1) >= arc.turn;
    if (fresh) for (const o of bend) o.floe.coarse = true;
    return { floe, curved: fresh };
  };
  const charged = () => (s.boots && (s.salt > 0 || s.reserve > 0)) || s.strap > 0;
  // 這幾項要即時算，不能跟著 Object.assign 抄成定值。thin 是只剩靴跟那一格，走得慢，也不能衝刺和急排。
  Object.defineProperties(s, {
    charged: { get: charged },
    thin: { get: () => s.boots && s.salt <= 0 && s.strap <= 0 },
    share: { get: () => s.salt / ice.salt },
  });
  return Object.assign(s, {
    // 裝上一包冷鹽。落水時直接捏碎，腳下立刻凍起來。
    pack() {
      if (!s.boots || s.loading > 0 || (!s.fallen && s.salt > ice.salt * 0.95)) return false;
      if (s.fallen) {
        Object.assign(s, { fallen: false, left: 0, salt: ice.salt, reserve: ice.reserve });
        return 'rescue';
      }
      s.loading = ice.load;
      return 'load';
    },
    // 三秒內用鉤爪勾回最近一座點亮的浮樁。太遠就搆不到。
    hook(p) {
      if (!s.fallen) return null;
      const to = refuge(p);
      if (to.id === 'steps' || hypot(to.x - p.x, to.z - p.z) > rescue.hook) return null;
      Object.assign(s, { fallen: false, left: 0, salt: max(s.salt, ice.salt * 0.25) });
      return to;
    },
    strapOn() {
      if (s.strap > ice.strap.seconds - 5 || s.boots) return false;
      Object.assign(s, { strap: ice.strap.seconds, fallen: false, left: 0 });
      return true;
    },
    // 急排：把一口藥量全噴出去。
    // 陸上急排，share 是用掉幾成。
    spill(share) {
      if (!s.boots || s.salt < ice.salt * share) return false;
      s.salt -= ice.salt * share;
      return true;
    },
    vent() {
      if (!s.boots || s.mode !== 'ice' || s.salt < ice.salt * ice.vent) return false;
      s.salt -= ice.salt * ice.vent;
      return true;
    },
    regain(share = ice.regain) {
      if (s.boots) s.salt = min(ice.salt, s.salt + ice.salt * share);
    },
    // 航標的防潮鹽盒。回傳還要等幾秒，零表示剛才補上了，負一表示藥量還夠。
    box(id) {
      if (!s.boots) return -1;
      s.reserve = ice.reserve;
      if (s.salt >= ice.salt * ice.box.below) return -1;
      const left = s.boxes.get(id) ?? 0;
      if (left > 0) return left;
      s.salt = ice.salt * ice.box.fill;
      s.boxes.set(id, ice.box.every);
      return 0;
    },
    // 衝擊震碎一片冰。
    shatter({ x, z, radius }) {
      const gone = s.floes.filter((o) => hypot(o.x - x, o.z - z) < radius);
      s.floes = s.floes.filter((o) => !gone.includes(o));
      if (gone.length) bend = [];
      return gone;
    },
    fall() {
      if (s.mode !== 'ice') return false;
      s.fallen = true;
      s.left = rescue.time;
      s.loading = 0;
      return true;
    },
    // 那裡有沒有粗霜。
    coarseAt: (p, near = arc.near) => s.floes.some((o) => o.coarse && o.age < ice.life - 0.4 && hypot(o.x - p.x, o.z - p.z) < near),
    // 滑過一次就磨掉了。
    scuff(p) {
      for (const o of s.floes) if (o.coarse && hypot(o.x - p.x, o.z - p.z) < arc.length) o.coarse = false;
    },
    reset() {
      Object.assign(s, { mode: 'dry', depth: 0, salt: ice.salt, reserve: ice.reserve, strap: 0, loading: 0, fallen: false, left: 0, floes: [], outer: false });
      s.boxes.clear();
      bend = [];
    },
    // home 是在城裡，補給隨時補滿。carried 是掛在滑索上。
    step(dt, p, { moving = false, sprint = false, home = false, carried = false } = {}) {
      if (dt > 0 && past) {
        const vx = (p.x - past.x) / dt,
          vz = (p.z - past.z) / dt,
          // 傳送和滑索不算在走路的速度裡。
          leap = hypot(p.x - past.x, p.z - past.z) > 2,
          ease = min(1, dt * 12);
        run = leap ? { x: 0, z: 0 } : { x: run.x + (vx - run.x) * ease, z: run.z + (vz - run.z) * ease };
      }
      past = { x: p.x, z: p.z };
      const out = { pace: 1, push: null, events: [] },
        tell = (type, detail) => out.events.push({ type, ...detail }),
        was = s.mode;
      for (const o of s.floes) {
        const before = o.age;
        o.age += dt;
        if (before < ice.crack && o.age >= ice.crack && o.life >= ice.life) tell('crackle', { floe: o });
      }
      s.floes = s.floes.filter((o) => o.age < o.life);
      for (const [id, left] of s.boxes) left > dt ? s.boxes.set(id, left - dt) : s.boxes.delete(id);
      if (s.strap > 0 && (s.strap = max(0, s.strap - dt)) === 0) tell('unstrapped');
      if (s.loading > 0 && (s.loading = max(0, s.loading - dt)) === 0) ((s.salt = ice.salt), (s.reserve = ice.reserve), tell('loaded'));
      if (home) ((s.salt = ice.salt), (s.reserve = ice.reserve));
      const wet = !carried && inSea(p),
        [x, r] = wet ? local(1, p) : [0, 0],
        bed = wet ? bedAt(x, r, sea.lit) : null,
        depth = !wet ? 0 : bed === null ? 99 : max(0, LEVEL - bed);
      s.depth = depth;
      // 踩到地就不算落水了。
      if (s.fallen && depth < DEEP) ((s.fallen = false), (s.left = 0));
      s.mode = depth <= 0.02 ? 'dry' : charged() && !s.fallen ? 'ice' : depth < DEEP ? 'wade' : 'swim';
      sea.frozen = charged() && !s.fallen;
      s.outer = wet && min(...Object.values(offing(x, r))) > rescue.from;
      if (s.mode !== was) tell(s.mode, { from: was });
      const flow = wet && s.mode !== 'dry' ? shove(p) : null;
      if (s.mode === 'ice') {
        // 正在用的那一格往下掉。用完換下一格，全空了就落水。
        if (s.strap <= 0) {
          const main = s.salt > 0;
          if (main) s.salt = max(0, s.salt - dt);
          else s.reserve = max(0, s.reserve - dt);
          if (main && !s.salt) tell('low');
        }
        const thin = s.boots && s.salt <= 0 && s.strap <= 0,
          under = s.floes.at(-1);
        // 跑起來時冰要畫在下一步落腳的地方，不能等人過去了才長出來。規則仍照人站的地方算。
        const pace = moving ? hypot(run.x, run.z) : 0,
          k = pace > 0.5 ? min(ice.ahead, pace * ice.early) / pace : 0;
        if (!under || hypot(under.x - p.x, under.z - p.z) >= ice.apart * (thin ? 0.7 : 1) || under.age > ice.renew) {
          const { floe, curved } = lay(p, thin, k ? { x: run.x * k, z: run.z * k } : null);
          tell('floe', { floe, curved, still: !moving });
        }
        if (thin) out.pace *= ice.crawl;
        if (!charged()) {
          s.fallen = s.outer;
          s.left = s.outer ? rescue.time : 0;
          // 腳下的冰跟著碎掉，人才不會從完整的冰板中間穿下去。
          tell('spent', { floes: s.shatter({ x: p.x, z: p.z, radius: ice.brittle }) });
        }
      } else if (s.mode === 'wade') out.pace *= 1 - swim.wade * (depth / DEEP);
      else if (s.mode === 'swim') out.pace *= sprint ? swim.sprint : swim.pace;
      if (s.loading > 0) out.pace *= ice.loading;
      if (flow?.power) {
        const k = dt * (s.mode === 'ice' ? tide.onIce : 1);
        out.push = { x: flow.x * k, z: flow.z * k };
      }
      if (s.fallen && s.mode === 'swim' && (s.left -= dt) <= 0) {
        s.fallen = false;
        tell('wash', { to: refuge(p) });
      }
      // 試探的水刃。
      const near = s.mode === 'dry' ? null : buoys.find((b) => !sea.lit.has(b.id) && hypot(b.x - p.x, b.z - p.z) < probe.far && hypot(b.x - p.x, b.z - p.z) > probe.near);
      if (!near) wait = probe.first;
      else if ((wait -= dt) <= 0) {
        wait = probe.every * (0.85 + 0.3 * roll());
        // 從外海那一側斜著切過來。
        const a = atan2(court.x - p.x, court.z - p.z) + (roll() - 0.5) * 1.9;
        tell('lash', { x: p.x + sin(a) * probe.off, z: p.z + cos(a) * probe.off, facing: a + PI });
      }
      return out;
    },
  });
}
// 被暗潮推回哪裡：最近一座亮著的航標，一座都沒有就回到濕階。
export function refuge(p) {
  const lit = buoys.filter((b) => sea.lit.has(b.id)).sort((a, b) => hypot(a.x - p.x, a.z - p.z) - hypot(b.x - p.x, b.z - p.z))[0];
  if (!lit) return { id: 'steps', ...steps };
  // 站在石台靠城的那一邊。
  return { id: lit.id, ...spotOf(lit.sea[0], lit.sea[1] - 2.2) };
}

// ---- 淺藍花海 ----
const blue = (x, r) => {
  const a = 0.5 * step;
  return { x: r * sin(a) + x * cos(a), z: x * sin(a) - r * cos(a) };
};
export const BLUE = 'F01';
// 雛怪散在花裡各走各的，鴉羽在坡的另一側。
export const brood = [
  { id: 'chick1', kind: 'chick', level: 59, ...blue(14, 1204) },
  { id: 'chick2', kind: 'chick', level: 59, ...blue(-19, 1219) },
  { id: 'chick3', kind: 'chick', level: 60, ...blue(23, 1237) },
  { id: 'gallows', kind: 'gallows', level: 61, ...blue(-5, 1261) },
].map((q) => ({ ...q, zone: 'blue' }));
export const hoard = { id: 'blue1', ...blue(-29, 1256), gift: { id: 'cons_f043_salt_pack', qty: 2 } };
// 冷晶囊：幾秒後爆開。鴉羽在附近就會吸走，爐子過載。被小鈴穩住的那顆會把爐子澆熄。
export const orb = { fuse: 1.5, reach: 20, draw: 1, heal: 0.08, rage: 10, fury: 1.3, chill: 10, below: 0.65, slow: 0.75, brittle: 1.2 };

// ---- 怪物和首領 ----
const strip = (length, width, more) => ({ length, width, ...more }),
  round = (radius, ahead = 0) => ({ radius, halfAngle: PI, ahead }),
  fan = (radius, halfAngle) => ({ radius, halfAngle });
export const tides = {
  chick: {
    name: ['囚羽雛怪', 'Caged Chick'],
    model: 'models/monsters/blue-caged-chick.glb',
    rig: 'chick',
    tall: 1.25,
    body: 0.5,
    bars: 1,
    toughness: 6.8,
    poise: 3,
    pace: 2.9,
    sight: 11,
    near: 1.7,
    exp: 78,
    col: [160, 220],
    drops: [{ id: 'mat_f043_cold_powder', odds: 1 }],
    // 倒下時籠子碎開，冷晶囊滾出來，過一會兒爆。
    orb: { area: round(2.5), dmg: 0.1, gives: 'chilled' },
    moves: [
      { id: 'flurry', name: ['雙刃亂擊', 'Sickle Flurry'], clip: 'flurry', wind: 0.58, area: fan(2.5, 0.95), hits: [{ at: 0, dmg: 0.035 }, { at: 0.24, dmg: 0.035 }, { at: 0.48, dmg: 0.045, gives: 'bleed' }], rest: 0.8, from: 0, to: 2.4, odds: 5 },
      { id: 'peck', name: ['突刺喙擊', 'Lunging Peck'], clip: 'peck', wind: 0.86, area: strip(6, 1.2), hits: [{ at: 0.12, dmg: 0.1, fling: true }], dash: 5, over: 0.3, rest: 1.1, from: 2.6, to: 6.2, odds: 4, jam: 1.8, crush: true },
    ],
  },
  gallows: {
    name: ['判罪鴉羽', 'Gallows Feather'],
    model: 'models/monsters/blue-gallows-feather.glb',
    rig: 'gallows',
    tall: 2.65,
    body: 0.55,
    bars: 2,
    named: true,
    scored: true,
    toughness: 100,
    poise: 11,
    pace: 3.4,
    sight: 13,
    near: 3.2,
    exp: 11,
    col: [1000, 1350],
    just: 0.13,
    drops: [{ id: 'mat_f043_cold_powder', odds: 1, qty: 2 }],
    moves: [
      {
        id: 'lash', name: ['無常鎖擊', 'Fickle Chain'], turn: f(30), total: f(122), open: [f(88), f(120)], from: 0, to: 5.6, odds: 6,
        beats: [
          { at: 0, do: 'warn', key: 'left', area: fan(5.3, 1.05), time: f(38) },
          { at: f(28), do: 'glint' },
          { at: f(38), do: 'blow', key: 'left', dmg: 0.075, blade: true, firm: true, graze: true, tone: 0 },
          { at: f(40), do: 'warn', key: 'right', area: fan(5.6, 1.05), time: f(36), face: true },
          { at: f(66), do: 'glint' },
          { at: f(76), do: 'blow', key: 'right', dmg: 0.11, blade: true, fling: true, tone: 1 },
        ],
      },
      {
        // 焦油煙留在地上五秒，看不清也走不快。戴著護目鏡看得穿。
        id: 'incense', name: ['暗影香薰', 'Shadow Incense'], turn: f(36), total: f(116), open: [f(70), f(112)], from: 0, to: 9, odds: 4, light: true,
        beats: [
          { at: 0, do: 'charge' },
          { at: f(4), do: 'warn', key: 'slam', area: round(2.8, 2.1), time: f(50), crush: true },
          { at: f(44), do: 'glint' },
          { at: f(54), do: 'blow', key: 'slam', dmg: 0.12, crush: true, big: true, fling: true },
          { at: f(56), do: 'blaze', look: 'smoke', area: round(5.2, 2.1), life: 5, every: 0.5, dmg: 0.013, gives: 'smothered' },
        ],
      },
      {
        // 躍起以後羽毛成片落下，最後鐵籠從腳下彈出來。
        id: 'dirge', name: ['黑羽葬歌', 'Black Feather Dirge'], turn: f(40), total: f(196), open: [f(146), f(192)], aloft: [f(26), f(118)], from: 0, to: 13, odds: 0, crush: true, last: true, every: 24,
        beats: [
          { at: 0, do: 'cry' },
          { at: f(20), do: 'warn', key: 'rain', area: round(4.4), prey: true, time: f(34) },
          { at: f(24), do: 'soar' },
          { at: f(54), do: 'blow', key: 'rain', dmg: 0.04, graze: true, keep: true, tone: 0 },
          { at: f(64), do: 'blow', key: 'rain', dmg: 0.04, graze: true, keep: true, tone: 1 },
          { at: f(74), do: 'blow', key: 'rain', dmg: 0.04, graze: true, tone: 2 },
          { at: f(76), do: 'warn', key: 'cage', area: round(1.9), prey: true, time: f(36), crush: true },
          { at: f(102), do: 'glint' },
          { at: f(112), do: 'blow', key: 'cage', dmg: 0.05, crush: true, seize: { hold: 3, ticks: 4, dmg: 0.02, fling: 0.05, total: f(330) } },
        ],
      },
    ],
  },
  serentis: {
    name: ['潮汐裁決者・塞壬提斯', 'Tide-Arbiter Serentis'],
    model: 'models/boss/realm-water-serentis.glb',
    rig: 'serentis',
    tall: 4.2,
    body: 0.88,
    bars: 4,
    named: true,
    boss: true,
    scored: true,
    once: true,
    arena: court.radius,
    wakes: 'buoys',
    entry: 4.4,
    toughness: 390,
    poise: 19,
    pace: 5.4,
    swing: 5,
    sight: 0,
    near: 4.7,
    exp: 2.7,
    col: [3200, 3800],
    drops: [{ id: 'mat_f043_porcelain_shard', odds: 1, qty: 2 }],
    just: f(8),
    // 出招又短又快，兩招之間多繞半圈，給人喘口氣。
    pause: 0.9,
    moves: [
      {
        // 刀身搆不到的地方才輪到水刃。貼著水面滑過來，兩道水刃一前一後，第二道交叉。滑到粗霜上會打滑。
        id: 'crescent', name: ['弦月掠影斬', 'Crescent Skim'], lead: f(20), turn: f(12), total: f(58), open: [f(42), f(56)], from: 0, to: 11, odds: 6, skids: [-f(20), f(42)],
        lunge: { from: -f(18), to: f(10), far: 6.4 },
        beats: [
          { at: -f(20), do: 'warn', key: 'one', area: fan(5, 1.1), time: f(36) },
          { at: f(9), do: 'glint' },
          { at: f(16), do: 'blow', key: 'one', dmg: 0.06, blade: true, firm: true, graze: true, tone: 0 },
          { at: f(16), do: 'crest', turns: [0], over: f(40), near: 4.2, far: 17, wide: 1.8, dmg: 0.05, tone: 0 },
          { at: f(17), do: 'warn', key: 'two', area: fan(5.2, 1.1), time: f(12), face: true },
          { at: f(28), do: 'blow', key: 'two', dmg: 0.075, blade: true, tone: 1 },
          { at: f(28), do: 'crest', turns: [-0.42, 0.42], over: f(40), near: 4.2, far: 17, wide: 1.4, dmg: 0.05, tone: 1 },
          { at: f(33), do: 'leap', far: 5.4, over: f(10) },
        ],
      },
      {
        // 先後退，再一口氣刺過來。停一下才抽回戟，倒鉤把人往回帶。
        id: 'riptide', name: ['逆潮貫刺', 'Riptide Impale'], lead: f(12), turn: f(20), total: f(84), open: [f(50), f(82)], from: 0.6, to: 16, odds: 7, skids: [f(22), f(32)],
        pull: { from: f(40), to: f(48), reach: 9, speed: 11 },
        beats: [
          { at: -f(12), do: 'warn', key: 'thrust', area: strip(14.5, 1.7), time: f(35) },
          { at: f(1), do: 'leap', far: 2.6, over: f(16) },
          { at: f(18), do: 'hum' },
          { at: f(20), do: 'glint' },
          { at: f(23), do: 'slip', far: 13, over: f(7) },
          { at: f(24), do: 'blow', key: 'thrust', dmg: 0.11, blade: true, gives: 'sundered' },
          { at: f(30), do: 'warn', key: 'hook', area: strip(8, 2.4), back: true, time: f(12), crush: true },
          { at: f(30), do: 'brace' },
          { at: f(42), do: 'blow', key: 'hook', dmg: 0.1, crush: true, fling: true, tone: 1 },
        ],
      },
      {
        // 戟脫手飛出去，人躲進水幕換位置。接住的那一刻整條水路往內塌。
        id: 'maelstrom', name: ['漩流絞殺輪', 'Maelstrom Chakram'], lead: f(8), turn: f(22), total: f(96), open: [f(70), f(94)], gone: [f(35), f(60)], from: 0, to: 14, odds: 6,
        beats: [
          { at: 0, do: 'charge' },
          { at: f(1), do: 'warn', key: 'path', area: strip(11, 2.8), time: f(26) },
          { at: f(21), do: 'glint' },
          { at: f(27), do: 'chakram', key: 'path', out: f(18), hang: f(6), back: f(18), far: 11, r: 1.7, reach: 5.4, pull: 3.4, every: f(6), dmg: 0.025 },
          { at: f(35), do: 'mirage' },
          { at: f(60), do: 'appear' },
          { at: f(67), do: 'implode', wide: 2.9, dmg: 0.14 },
        ],
      },
      {
        id: 'moonfall', name: ['朔月裁決墜', 'New Moon Guillotine'], turn: f(44), total: f(146), open: [f(92), f(142)], immune: f(50), aloft: [f(4), f(53)], solid: [0, f(91)], from: 0, to: 60, odds: 0, crush: true, last: true, every: 30, weary: 1.25,
        beats: [
          { at: 0, do: 'cry' },
          { at: f(2), do: 'soar' },
          { at: f(14), do: 'warn', key: 'moon', area: round(5), prey: true, time: f(40), crush: true },
          { at: f(25), do: 'charge' },
          { at: f(44), do: 'hush' },
          { at: f(48), do: 'dive', key: 'moon', over: f(6) },
          { at: f(54), do: 'blow', key: 'moon', dmg: 0.27, crush: true, just: -1, final: true, big: true, fling: true, breaks: 6.5 },
          { at: f(55), do: 'wave', from: 4, to: 13, time: f(16), dmg: 0.09, own: true },
          { at: f(59), do: 'warn', key: 'lift', area: strip(24, 3.6), time: f(18), face: true, crush: true },
          { at: f(70), do: 'glint' },
          { at: f(73), do: 'blow', key: 'lift', dmg: 0.12, crush: true, fling: true, tone: 2 },
          { at: f(77), do: 'crest', turns: [0], over: f(16), far: 26, wide: 2.1, dmg: 0.16, tall: true, tone: 2 },
          { at: f(91), do: 'drizzle' },
        ],
      },
    ],
  },
};
export const arbiter = [{ id: 'serentis', kind: 'serentis', level: 63, look: -step, x: court.x, z: court.z, zone: 'tide' }];
