// 《空車撞閘》的路線和數值：高架礦軌、九十秒衝鋒、疊鋼巨閘、庚鈞，以及淺粉花海的藥罐蟲和督軍。
// 不碰畫面，Node 可以直接測。
import { gate, step } from './layout.js';
import { local, region, worldPoint } from './realm-plan.js';
import { height } from './relief.js';

const { sin, cos, abs, min, max, hypot, atan2, floor, PI } = Math;
const f = (n) => n / 60;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)),
  smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));
export const spotOf = (x, r) => worldPoint(0, x, r);

// ---- 決戰的台地 ----
// 台地東側是山壁，巨閘嵌在壁上，朝西開。軌道從台地正中穿過，直直撞上去。
const mid = { x: 34, r: 1527 };
export const court = { ...spotOf(mid.x, mid.r), radius: 24 };
export const doorway = { x: 66, r: mid.r, wide: 12.4, tall: 11, deep: 10 };
export const door = { id: 'gate', ...spotOf(doorway.x, doorway.r) };
// 閘門朝城西開。庚鈞出來時面向台地。
export const outward = -PI / 2;
// 庚鈞碎掉以後，胸口那塊爐蓋落在台地上。
export const plate = { id: 'plate', ...spotOf(43, 1535.5) };
// 撞開以後一扇往外翻，內側朝著台地，爪痕露在外面。
export const claws = { id: 'claws', ...spotOf(doorway.x - 3.4, doorway.r + 8.6) };

// ---- 高架礦軌 ----
// 每一點是橫向位置、離城中心多遠、軌面多高。先由絞盤拉上坡頂，之後一路靠重力往下。
export const LIFT_FROM = 925.6,
  LIFT_TO = 1056;
const yard = { x: -30, y: height(0, false, -30, 927) + 0.35 };
const pins = [
  [yard.x, 906, yard.y], [yard.x, 918, yard.y], [yard.x, LIFT_FROM, yard.y], [yard.x, 944, yard.y + 14], [yard.x, 1002, 53], [yard.x, LIFT_TO, 90], [-26.5, 1084, 93],
  [-3, 1110, 91.2], [40, 1132, 88.5], [56, 1166, 85.5], [40, 1200, 83], [2, 1216, 81], [-34, 1236, 79], [-52, 1270, 77],
  [-44, 1306, 75], [-10, 1326, 73.4], [30, 1346, 71.8], [52, 1378, 70], [42, 1412, 68], [8, 1430, 66], [-26, 1446, 63.8], [-46, 1474, 61.4],
  [-45, 1505, 59.2], [-24, 1523, 58], [2, mid.r, 57.4], [30, mid.r, 57.12], [doorway.x, doorway.r, 57.12],
];
// 平滑曲線先細分，再換成走了幾公尺。
const curve = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
const line = [];
for (let i = 0; i < pins.length - 1; i++) {
  const [a, b, c, d] = [pins[max(0, i - 1)], pins[i], pins[i + 1], pins[min(pins.length - 1, i + 2)]],
    // 碼頭那一段是平的。
    flat = i < 2;
  for (let k = 0; k < 24; k++) line.push([0, 1, 2].map((j) => (j === 2 && flat ? b[2] : curve(a[j], b[j], c[j], d[j], k / 24))));
}
line.push([...pins.at(-1)]);
// 上了台地，軌道就鋪在地面上。
for (const p of line) if (p[1] > 1518 && p[0] > -8) p[2] += (height(0, false, p[0], p[1]) + 0.12 - p[2]) * smooth((p[0] + 8) / 16);
const run = [0];
for (let i = 1; i < line.length; i++) run.push(run[i - 1] + hypot(...line[i].map((v, j) => v - line[i - 1][j])));
export const LENGTH = run.at(-1);
// 走了 s 公尺的地方。yaw 是世界座標裡的朝向，pitch 往上為正，bend 是每公尺轉幾弧度，右轉為正。
const raw = (s) => {
  s = clamp(s, 0, LENGTH);
  let a = 0,
    b = run.length - 1;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    run[m] <= s ? (a = m) : (b = m);
  }
  const k = (s - run[a]) / (run[b] - run[a]);
  return line[a].map((v, j) => v + (line[b][j] - v) * k);
};
export function railAt(s) {
  const [x, r, y] = raw(s),
    p = raw(s - 1.5),
    q = raw(s + 1.5),
    turn = (u, v) => atan2(v[0] - u[0], -(v[1] - u[1])),
    o = raw(s - 5),
    e = raw(s + 5);
  let bend = turn([x, r], e) - turn(o, [x, r]);
  bend -= 2 * PI * floor((bend + PI) / (2 * PI));
  return { x, r, y, ...spotOf(x, r), z: spotOf(x, r).z, yaw: turn(p, q), pitch: atan2(q[2] - p[2], hypot(q[0] - p[0], q[1] - p[1])), bend: -bend / 5 };
}
// 離城多遠的那一段在第幾公尺。同一個 r 可能經過不只一次，取 from 以後的第一次。
export function metreOf(r, from = 0) {
  for (let i = 1; i < line.length; i++) if (run[i] >= from && line[i - 1][1] <= r && line[i][1] > r) return run[i];
  return LENGTH;
}
export const DOCK = metreOf(923),
  HOIST = metreOf(LIFT_FROM),
  CREST = metreOf(LIFT_TO + 6),
  BRINK = metreOf(1515),
  // 洛安和玩家在這裡跳車，只讓空車撞上去。
  LEAP = LENGTH - 50;
export const landing = { ...spotOf(13, mid.r + 3.4), yaw: PI / 2 };
// 車速。絞盤穩穩拉上去，過了坡頂越滑越快，最後一段直衝閘門。
const paces = [[0, 0], [DOCK, 1.2], [HOIST, 6], [HOIST + 20, 8.6], [CREST - 16, 8.6], [CREST, 6], [CREST + 40, 9.4], [CREST + 160, 10.6], [CREST + 320, 11.4], [CREST + 470, 11], [BRINK - 30, 11.6], [BRINK, 13.5], [BRINK + 45, 22], [LENGTH, 27]];
export function paceAt(s) {
  let i = 1;
  while (i < paces.length - 1 && paces[i][0] < s) i++;
  const [a, u] = paces[i - 1],
    [b, v] = paces[i];
  return max(1.2, u + (v - u) * smooth((s - a) / (b - a)));
}
// 從碼頭走到 s 要幾秒。
export function clockAt(s, from = DOCK) {
  let t = 0;
  for (let u = from; u < s; u += 0.5) t += 0.5 / paceAt(u);
  return t;
}
export const seconds = clockAt(LENGTH);

// ---- 九十秒 ----
// 道岔要在車頭壓過去之前用鉤爪撥到對的那一側。飛釘要格擋。
// ready 是道岔燈亮起、飛釘脫出後離抵達還有幾秒，hook 是多早就能撥。
export const ride = { ready: { switch: 2.6, spike: 1.25 }, hook: 1.15, late: 0.12, just: 0.22, start: 0.7, need: 0.5, fault: 0.15, spill: 0.07, tidy: 0.05, clean: 0.03, scratch: 0.045, pierce: 0.012 };
const along = (t) => {
  // 坡頂以後第 t 秒在哪裡。
  let s = CREST;
  for (let k = 0; k < t * 60; k++) s += paceAt(s) / 60;
  return s;
};
// side 負一是左、正一是右。flock 是連著飛來幾根。
export const events = [
  { t: 5, kind: 'switch', side: 1 },
  { t: 9.5, kind: 'spike', side: -1 },
  { t: 13.6, kind: 'spike', side: 1 },
  { t: 18, kind: 'switch', side: -1 },
  { t: 22, kind: 'spike', side: 1 },
  { t: 23.2, kind: 'spike', side: -1 },
  { t: 28, kind: 'switch', side: -1 },
  { t: 32.5, kind: 'spike', side: -1 },
  { t: 36.5, kind: 'switch', side: 1 },
  { t: 40.6, kind: 'spike', side: 1 },
  { t: 41.7, kind: 'spike', side: 1 },
  { t: 42.8, kind: 'spike', side: -1 },
  { t: 47.6, kind: 'switch', side: 1 },
  { t: 51.4, kind: 'switch', side: -1 },
  { t: 55.4, kind: 'spike', side: -1 },
  { t: 56.4, kind: 'spike', side: 1 },
  { t: 60.4, kind: 'switch', side: -1 },
].map((o, i) => ({ ...o, id: o.kind + i, s: along(o.t) }));
// 洛安在車尾喊話。s 是走到第幾公尺，key 對應 story.js 的台詞。
export const calls = [
  { s: HOIST + 6, key: 'hoist' },
  { s: CREST - 4, key: 'crest' },
  { s: events[4].s - 26, key: 'bend' },
  { s: events[8].s - 30, key: 'pink' },
  { s: events[13].s + 16, key: 'snore' },
  { s: BRINK - 8, key: 'final' },
];
// 一趟衝鋒。step 每格走一次，input 有 hook（這一格撥左撥右，沒撥為零）、guard（按著格擋）。
export function createRun({ from = DOCK, again = false } = {}) {
  const run = { s: again ? CREST - 12 : from, v: 1.2, force: ride.start, held: Infinity, guard: false, done: false, hits: 0, faults: 0, missed: 0, clock: 0 },
    left = events.map((e) => ({ ...e, state: 'wait' })),
    said = new Set();
  const lean = (d) => (run.force = clamp(run.force + d));
  return Object.assign(run, {
    left,
    // 還有幾秒到。
    eta: (e) => (e.s - run.s) / max(1, run.v),
    step(dt, { hook = 0, guard = false } = {}) {
      const out = [];
      if (run.done) return out;
      run.clock += dt;
      run.held = guard ? (run.guard ? run.held + dt : 0) : Infinity;
      run.guard = guard;
      // 勁道越足滑得越快，差別不大，時間點仍以公尺算。
      run.v = paceAt(run.s) * (0.9 + 0.14 * run.force);
      run.s = min(LENGTH, run.s + run.v * dt);
      for (const c of calls) if (run.s >= c.s && run.s - c.s < 12 && !said.has(c.key)) said.add(c.key), out.push({ type: 'call', key: c.key });
      let used = !hook;
      for (const e of left) {
        const eta = run.eta(e);
        if (e.state === 'wait' && eta <= ride.ready[e.kind]) ((e.state = 'live'), out.push({ type: 'ready', e, eta }));
        if (e.state !== 'live') continue;
        if (e.kind === 'switch') {
          if (!used && eta <= ride.hook) {
            used = true;
            const ok = hook === e.side;
            e.state = ok ? 'done' : 'miss';
            ok ? (run.hits++, lean(ride.tidy)) : (run.faults++, lean(-ride.fault));
            out.push({ type: ok ? 'thrown' : 'fault', e, eta, wrong: !ok });
          } else if (eta < -ride.late) {
            e.state = 'miss';
            run.faults++;
            lean(-ride.fault);
            out.push({ type: 'fault', e, eta });
          }
        } else if (eta <= 0) {
          const just = guard && run.held <= ride.just;
          e.state = guard ? 'done' : 'miss';
          if (guard) run.hits++, lean(just ? ride.clean : 0);
          else run.missed++, lean(-ride.spill);
          out.push({ type: guard ? (just ? 'swat' : 'ward') : 'stuck', e, dmg: guard ? (just ? 0 : ride.pierce) : ride.scratch });
        }
      }
      if (run.s >= LEAP && !said.has('leap')) said.add('leap'), out.push({ type: 'leap' });
      if (run.s >= LENGTH) {
        run.done = true;
        out.push({ type: run.force >= ride.need ? 'smash' : 'bounce', force: run.force });
      }
      return out;
    },
  });
}

// ---- 晶裂震暈 ----
// 風口的礦晶每十五秒一起響。沒有護腕也沒塞耳栓，人會暈一下，濺起的金砂也劃得出血。
export const ring = { from: gate + 60, every: 15, warn: 1.4, stun: 1.5 };
export function inRing(p) {
  const [x, r] = local(0, p);
  return r > ring.from && region(0, x, r);
}

// ---- 沿路 ----
export const post = { id: 'post', x: yard.x, r: 923 };
export const boarding = { id: 'cart', ...spotOf(post.x + 2.2, 924.5) };
// 閘門打通以後，礦車在碼頭和台地之間接駁。台地這一端停在這裡。
export const STOP = LENGTH - 64;
export const upper = { id: 'cart-down', ...spotOf(railAt(STOP).x + 0.4, mid.r + 2.4) };
// 洛安在城外站的兩個地方。
export const stands = {
  dock: { ...spotOf(-24.6, 919.6), yaw: 0.12 },
  terrace: { ...spotOf(6.4, 1515.2), yaw: 2.2 },
};
export const rests = [
  { id: 'post1', ...spotOf(-21, 922) },
  { id: 'post2', ...spotOf(2, 1517) },
];
export const caches = [
  { id: 'rail1', ...spotOf(6.5, 1159), gift: { id: 'cons_f043_potion_high', qty: 2 } },
  { id: 'rail2', ...spotOf(15, 1547), gift: { id: 'cons_f043_heal_crystal', qty: 1 } },
];
// 軌枕、支架和台地上的佔地。支架每九公尺一座，腳往兩側撐開。
export const bents = [];
for (let s = HOIST + 6; s < BRINK - 6; s += 9.2) {
  const o = railAt(s),
    drop = o.y - height(0, false, o.x, o.r);
  if (drop < 1.6) continue;
  // 越高的支架腳撐得越開。
  const foot = 1.25 + drop * 0.085;
  bents.push({ s, ...o, drop, feet: [-1, 1].map((k) => ({ x: o.x - k * foot * cos(o.yaw), r: o.r - k * foot * sin(o.yaw) })) });
}
// 原本散在這裡的礦晶、岩塊要讓開軌道、碼頭和台地。
const near = [];
for (let s = 0; s < LENGTH; s += 3) near.push(railAt(s));
export function clearway(x, r, pad = 0) {
  if (r < 880 || r > 1560) return false;
  if (hypot(x - mid.x, r - mid.r) < 29 + pad || (abs(x - doorway.x) < 9 + pad && abs(r - doorway.r) < 13 + pad)) return true;
  if (hypot(x - 2, r - 1517) < 5 + pad || hypot(x - 6.5, r - 1159) < 3 + pad) return true;
  return near.some((o) => abs(o.r - r) < 4 + pad && hypot(o.x - x, o.r - r) < 3.6 + pad);
}
// 閘樓兩側和壁腳的岩塊。
const luck = (n) => {
  const v = sin(n * 91.7 + 4.1) * 43758.5453;
  return v - floor(v);
};
export const crags = [];
for (const k of [-1, 1])
  for (let i = 0; i < 7; i++) {
    const size = 3.4 + 3.6 * luck(i * 3 + k);
    crags.push({ x: doorway.x + 1.5 - 1.1 * i * luck(i + k * 9) + 2.4 * luck(i + 30), r: doorway.r + k * (15.4 + i * 3.6), size, tall: size * (1.5 + 1.1 * luck(i + 60 * k)), turn: 6.28 * luck(i + k * 5) });
  }
// 撞飛的那一扇，斜靠在南側的墩座上。
export const fallen = { x: doorway.x - 3.5, r: doorway.r - 14.5 };
// 軌道下到閘門前的那一段，離地不到一個人高，鑽不過去也跨不上去。兩頭都繞得過。
function ramp() {
  const list = [];
  for (let s = BRINK - 6; s < STOP; s += 2) {
    const o = railAt(s),
      up = o.y - height(0, false, o.x, o.r);
    if (up > 0.32 && up < 1.95) list.push({ ...spotOf(o.x, o.r), c: cos(o.yaw), s: sin(o.yaw), hw: 1.15, hd: 1.05, top: up + 0.1, base: 0, reach: 1.56 });
  }
  return list;
}
export function railSolids(torn = false) {
  const slab = (x, r, hw, hd, top, yaw = 0) => ({ ...spotOf(x, r), c: cos(yaw), s: sin(yaw), hw, hd, top, base: 0, reach: hypot(hw, hd) }),
    disc = (x, r, size, top) => ({ ...spotOf(x, r), r: size, top, base: 0, reach: size });
  if (torn) return [slab(fallen.x + 1.2, fallen.r + 3.1, 1.5, 3.1, 11)];
  return [
    ...bents.flatMap((b) => b.feet.map((o) => disc(o.x, o.r, 0.5, 0))),
    ...crags.map((c) => disc(c.x, c.r, c.size * 0.8, c.tall)),
    ...ramp(),
    // 閘門框的兩根柱子和門洞。門打開以後裡面只有熔渣，不讓人走進去。
    ...[-1, 1].map((k) => slab(doorway.x + 1.5, doorway.r + k * (doorway.wide / 2 + 1.7), 2.2, 1.9, doorway.tall + 3)),
    slab(doorway.x + 1.2, doorway.r, 0.9, doorway.wide / 2, doorway.tall),
    // 碼頭的月台、絞盤和擋車墩。
    slab(post.x - 3.4, 925, 1.5, 4, 0),
    slab(post.x, 925, 0.9, 1.6, 0),
    ...rests.map((o) => ({ ...o, r: 0.62, top: 0, base: 0, reach: 0.62 })),
    ...caches.map((o) => ({ x: o.x, z: o.z, r: 0.5, top: 0, base: 0, reach: 0.5 })),
  ];
}

// ---- 淺粉花海 ----
// 藥罐蟲在花叢裡各走各的，督軍在坡的另一側。
const pink = (x, r) => {
  const a = 4.5 * step;
  return { x: r * sin(a) + x * cos(a), z: x * sin(a) - r * cos(a) };
};
export const PINK = 'F09';
export const swarm = [
  { id: 'bug1', kind: 'vialbug', level: 58, ...pink(-13, 1206) },
  { id: 'bug2', kind: 'vialbug', level: 58, ...pink(18, 1222) },
  { id: 'bug3', kind: 'vialbug', level: 59, ...pink(-24, 1238) },
  { id: 'hornet', kind: 'hornet', level: 60, ...pink(6, 1259) },
].map((q) => ({ ...q, zone: 'pink' }));
export const hoard = { id: 'pink1', ...pink(27, 1254), gift: { id: 'mat_f043_amber_damper', qty: 1 } };
// 藥罐蟲替督軍打針：在多遠以內會趕過去，要多久，補多少血。塗了蜂蜜的那隻只會把藥瓶糊死。
export const drip = { reach: 42, below: 0.5, time: 1.5, share: 0.14, haste: 9, clog: 15 };

// ---- 怪物和首領 ----
const strip = (length, width, more) => ({ length, width, ...more }),
  round = (radius, ahead = 0) => ({ radius, halfAngle: PI, ahead }),
  fan = (radius, halfAngle) => ({ radius, halfAngle });
export const forges = {
  vialbug: {
    name: ['雙針藥罐蟲', 'Twin-Needle Vialbug'],
    model: 'models/monsters/pink-twin-needle-vialbug.glb',
    rig: 'vialbug',
    tall: 1.28,
    body: 0.55,
    bars: 1,
    toughness: 6.6,
    poise: 3,
    pace: 3.1,
    sight: 11,
    near: 1.9,
    exp: 78,
    col: [150, 210],
    drops: [{ id: 'mat_f043_amber_damper', odds: 1 }],
    // 倒下時藥罐破裂，留下一灘燒人的藥液。
    spill: { area: round(1.75), life: 9, every: 0.7, dmg: 0.028, gives: 'amber' },
    moves: [
      { id: 'jab', name: ['雙針穿刺', 'Twin Jab'], clip: 'jab', wind: 0.56, area: strip(2.7, 1.3), hits: [{ at: 0.03, dmg: 0.045 }, { at: 0.27, dmg: 0.05 }], rest: 0.75, from: 0, to: 2.5, odds: 5 },
      { id: 'mist', name: ['琥珀毒霧', 'Amber Mist'], clip: 'mist', wind: 0.95, area: fan(5.4, 0.48), hits: [{ at: 0.12, dmg: 0.035, gives: 'amber' }, { at: 0.5, dmg: 0.035, gives: 'amber' }], rest: 0.9, from: 1.8, to: 5.2, odds: 4 },
    ],
  },
  hornet: {
    name: ['鎏金蜂蠍督軍', 'Gilded Hornet-Scorpion Warlord'],
    model: 'models/monsters/pink-gilded-hornet-scorpion.glb',
    rig: 'hornet',
    tall: 2.3,
    body: 0.55,
    bars: 2,
    named: true,
    scored: true,
    toughness: 96,
    poise: 11,
    pace: 4.2,
    sight: 13,
    near: 2.7,
    exp: 11,
    col: [980, 1300],
    just: 0.13,
    vials: 2,
    drops: [{ id: 'mat_f043_amber_damper', odds: 1, qty: 2 }, { id: 'mat_f043_hornet_stinger', odds: 1, qty: 1 }],
    moves: [
      {
        id: 'royal', name: ['皇室雙劍連刺', 'Royal Twin Thrusts'], turn: f(30), total: f(118), open: [f(84), f(116)], from: 0, to: 4.4, odds: 6,
        lunge: { from: f(28), to: f(36), far: 1.7 },
        beats: [
          { at: 0, do: 'warn', key: 'left', area: strip(4.5, 1.1), time: f(34) },
          { at: f(25), do: 'glint' },
          { at: f(34), do: 'blow', key: 'left', dmg: 0.055, blade: true, firm: true, graze: true, gives: 'sundered', tone: 0 },
          { at: f(35), do: 'warn', key: 'right', area: strip(4.8, 1.1), time: f(15), face: true },
          { at: f(50), do: 'blow', key: 'right', dmg: 0.055, blade: true, firm: true, graze: true, tone: 1 },
          { at: f(51), do: 'warn', key: 'cross', area: fan(4, 1.15), time: f(23) },
          { at: f(66), do: 'glint' },
          { at: f(74), do: 'blow', key: 'cross', dmg: 0.1, blade: true, gives: 'bleed', tone: 2 },
        ],
      },
      {
        id: 'sting', name: ['蠍尾致命蟄擊', 'Lethal Sting'], turn: f(38), total: f(134), open: [f(74), f(130)], from: 0, to: 5.2, odds: 4,
        lunge: { from: f(49), to: f(58), far: 2 },
        beats: [
          { at: 0, do: 'warn', key: 'tail', area: strip(5.8, 1.5), time: f(58), crush: true },
          { at: f(26), do: 'charge' },
          { at: f(46), do: 'glint' },
          { at: f(58), do: 'blow', key: 'tail', dmg: 0.15, crush: true, blade: true, gives: 'venom', fling: true },
        ],
      },
      {
        id: 'skim', name: ['琥珀掠影突襲', 'Amber Skim'], turn: f(34), total: f(104), open: [f(64), f(102)], from: 4.8, to: 14, odds: 8, wings: true,
        beats: [
          { at: 0, do: 'warn', key: 'dash', area: strip(14, 1.5), time: f(46) },
          { at: f(4), do: 'hum' },
          { at: f(38), do: 'glint' },
          { at: f(45), do: 'slip', far: 13, over: f(8) },
          { at: f(47), do: 'blow', key: 'dash', dmg: 0.12, blade: true },
        ],
      },
      // 藥瓶灌進盔甲。剩幾瓶就只有幾分力。
      { id: 'overdose', name: ['雙瓶超載注入', 'Twin-Vial Overdose'], turn: f(8), total: f(112), open: [f(6), f(68)], from: 0, to: 60, odds: 0, last: true, needs: 'vials', every: 1e9, beats: [{ at: 0, do: 'cry' }, { at: f(70), do: 'infuse' }] },
    ],
  },
  gengjun: {
    name: ['鎏金重鎧龍・庚鈞', 'Geng Jun, the Gilded Foundry Dragon'],
    model: 'models/boss/realm-metal-geng-jun.glb',
    rig: 'gengjun',
    tall: 6.9,
    body: 2.05,
    bars: 4,
    named: true,
    boss: true,
    scored: true,
    once: true,
    arena: court.radius,
    wakes: 'gate',
    entry: 4.2,
    toughness: 470,
    poise: 22,
    pace: 3,
    // 身子重，轉得慢。繞著牠跑就能甩開正面。
    swing: 2.2,
    sight: 0,
    near: 4.9,
    exp: 2.75,
    col: [3000, 3600],
    drops: [{ id: 'mat_f043_damascus_ingot', odds: 1, qty: 2 }, { id: 'mat_f043_jet_valve', odds: 1 }],
    just: f(7),
    moves: [
      {
        id: 'claw', name: ['千鈞碎地爪', 'Thousand-Weight Claw'], turn: f(38), total: f(120), open: [f(69), f(98)], solid: [f(36), f(68)], from: 0, to: 9.2, odds: 6,
        lunge: { from: f(43), to: f(53), far: 2.4 },
        chain: { at: f(99), near: 4.2, into: 'wings', late: true },
        beats: [
          { at: 0, do: 'warn', key: 'paw', area: round(4, 5.2), time: f(53), crush: true },
          { at: f(20), do: 'warn', key: 'vein', area: fan(15.4, 0.6), time: f(37) },
          { at: f(36), do: 'ringing' },
          { at: f(45), do: 'glint' },
          { at: f(53), do: 'blow', key: 'paw', dmg: 0.19, crush: true, gives: 'sundered', fling: true, big: true, just: f(7) },
          { at: f(57), do: 'ore', key: 'vein', near: 5.6, far: 9, dmg: 0.1, tone: 0 },
          { at: f(61), do: 'ore', key: 'vein', near: 9, far: 12.2, dmg: 0.09, tone: 1 },
          { at: f(65), do: 'ore', key: 'vein', near: 12.2, far: 15.4, dmg: 0.08, tone: 2, end: true },
        ],
      },
      {
        id: 'rain', name: ['百煉棘輪雨', 'Ratchet Rain'], turn: f(28), total: f(150), open: [f(109), f(135)], from: 5.6, to: 18, odds: 6,
        beats: [
          { at: f(2), do: 'charge' },
          { at: f(20), do: 'warn', key: 'field', area: fan(15, 0.62), time: f(32) },
          { at: f(45), do: 'volley', key: 'field', count: 15, near: 4.6, time: f(9) },
          { at: f(54), do: 'blow', key: 'field', dmg: 0.07, graze: true, just: -1, keep: true },
          { at: f(61), do: 'warn', key: 'gale', area: fan(15.5, 0.66), time: f(33), crush: true },
          { at: f(86), do: 'glint' },
          { at: f(94), do: 'gale', key: 'gale', dmg: 0.16, near: 3 },
        ],
      },
      {
        // 合翼成盾：正面砍上去只剩兩成。張開以後胸口的熔爐露出來。
        id: 'wings', name: ['鎏金鐵翼震', 'Gilded Wing Quake'], turn: f(14), total: f(108), open: [f(59), f(90)], solid: [0, f(58)], weary: 1.25, bulwark: { from: f(12), to: f(48), share: 0.2 }, from: 0, to: 6.6, odds: 5,
        beats: [
          { at: 0, do: 'warn', key: 'quake', area: round(6.6), time: f(49), crush: true },
          { at: f(14), do: 'shutter' },
          { at: f(41), do: 'glint' },
          { at: f(49), do: 'blow', key: 'quake', dmg: 0.14, crush: true, fling: true, big: true, just: f(7) },
          { at: f(50), do: 'warn', key: 'tips', area: round(8.8), time: f(6) },
          { at: f(55), do: 'blow', key: 'tips', dmg: 0.05, graze: true, just: -1, gives: 'bleed' },
        ],
      },
      {
        id: 'verdict', name: ['庚金神罰・熔金重域', 'Verdict of Molten Gold'], turn: f(40), total: f(240), open: [f(145), f(210)], solid: [0, f(144)], immune: f(121), gone: [f(78), f(85)], aloft: [f(41), f(114)], from: 0, to: 60, odds: 0, crush: true, last: true, every: 34, weary: 1.3,
        beats: [
          { at: 0, do: 'cry' },
          { at: f(24), do: 'warn', key: 'core', area: round(7.2), home: true, time: f(91), crush: true },
          { at: f(41), do: 'soar' },
          { at: f(85), do: 'meteor' },
          { at: f(100), do: 'flash' },
          { at: f(110), do: 'hush' },
          { at: f(115), do: 'blow', key: 'core', dmg: 0.3, crush: true, just: -1, final: true, big: true, fling: true },
          { at: f(121), do: 'wave', from: 6, to: 26, time: f(23), dmg: 0.13 },
          { at: f(144), do: 'gravity', radius: 25, time: 6 },
        ],
      },
    ],
  },
};
// 重力場：走多慢、閃多遠。護腕讓兩樣都減半。
export const gravity = { pace: 0.45, eased: 0.72, dodge: 0.55, dodgeEased: 0.78 };
export const bracers = { stagger: 1.1 };
// 踏潮靴的寒氣噴在燒紅的甲片上：多近才噴得到、噴多久、用掉幾成冷鹽、脆化撐幾秒、正面多吃幾成。
export const shock = { near: 3, time: 1, cost: 0.3, last: 12, share: 0.15 };
export const plugs = { seconds: 120 };
export const foundry = [{ id: 'gengjun', kind: 'gengjun', level: 62, look: outward, x: court.x, z: court.z, zone: 'rail' }];
