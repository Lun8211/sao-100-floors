// 天坑的地形怎麼跟著打鬥變：重擊壓沉黑岩、對面的白晶隆起，柱林被砍斷，金脈引雷，冰崖灌水再結冰。
// 位置和數值在 crater-plan.js。不碰畫面，Node 可以直接測。
import { covers } from '../../shared/ground-warn/ground-warn-core.js';
import { SIZE, WALK, above, around, balance, barred, basin, clear, cliff, columnAt, crater, crush, felled, field, groves, heightAt, lode, molten, nuggets, pace, redress, restore, shift, storm, stubOf, cairn, plinth, trunk, TRUNK, alongTrunk, wading, wear } from './crater-plan.js';
import { TOP, inward, spireAt } from './spire-plan.js';

const { sin, cos, hypot, abs, min, max, atan2, ceil, PI } = Math;
const smooth = (t) => ((t = min(1, max(0, t))), t * t * (3 - 2 * t));
const local = (p) => inward(p),
  world = (u, v) => spireAt(u, v, TOP + heightAt(u, v));

export function createCrater({ at, hero, foes, tell, suffer, stumble, ill, floor, smite }) {
  restore();
  const s = {
    // 金脈和冰崖還剩多少耐久。state 依序往下走，t 是這一段過了幾秒。
    metal: { wear: wear.full, state: 'still', t: 0, spot: null, tick: 0 },
    wood: { wear: wear.full, state: 'whole', t: 0 },
    // 正在升降的幾批柱子，和正要滑落的斷柱。
    moves: [],
    falls: [],
    // 冷卻以後留在地上的金渣。
    gilt: [],
  };
  const lords = () => foes.filter((q) => q.plan.crowned && !['bound', 'dead', 'rise'].includes(q.state)),
    bruise = (q, share) => (q.hp = max(min(q.hp, ceil(q.max * floor)), q.hp - q.max * share)),
    // 同一種意外要隔一陣子才絆得倒同一個頭目。
    trip = (q, time, why, every = 14) => {
      if ((q.tripped ??= {})[why] > 0) return false;
      q.tripped[why] = every;
      stumble(q, time, why);
      return true;
    };

  // ---- 升降 ----
  function heave(plan, warn = shift.warn, over = shift.over) {
    if (!plan) return false;
    const list = [...plan.down, ...plan.up];
    for (const [k, y] of list) field.goal[k] = y;
    s.moves.push({ list, from: null, t: -warn, over, ...world(plan.u, plan.v), r: plan.r });
    if (warn) tell('stir', { x: plan.u, z: plan.v, down: plan.down.map(([k]) => k), up: plan.up.map(([k]) => k), time: warn });
    crater.moved = true;
    return true;
  }
  function stepMoves(dt) {
    for (const m of s.moves) {
      m.t += dt;
      if (m.t < 0) continue;
      if (!m.from) {
        m.from = m.list.map(([k]) => field.lift[k]);
        tell('terrace', { x: m.x, z: m.z, y: m.y, r: m.r, count: m.list.length, time: m.over });
      }
      const k = smooth(m.t / m.over);
      m.list.forEach(([i, to], n) => (field.lift[i] = m.from[n] + (to - m.from[n]) * k));
      m.gone = m.t >= m.over;
    }
    crater.busy = s.moves.some((m) => m.t >= 0);
    if (s.moves.some((m) => m.gone)) s.moves = s.moves.filter((m) => !m.gone);
  }

  // ---- 柱林 ----
  // 砍中的柱子先裂出斜口，再往 way 的方向滑落。
  function hew(test, way, most) {
    const list = felled((k) => !s.falls.some((f) => f.list.includes(k)) && test(k), most);
    if (!list.length) return 0;
    s.falls.push({ list, way, t: 0 });
    tell('hewn', { list, way, time: pace.crack });
    return list.length;
  }
  function stepFalls(dt) {
    for (const f of s.falls) {
      if ((f.t += dt) < pace.crack) continue;
      f.gone = true;
      crater.moved = true;
      const spots = f.list.map((k) => ({ u: field.u[k] + sin(f.way) * 2.2, v: field.v[k] + cos(f.way) * 2.2 }));
      tell('slide', { list: f.list, heights: f.list.map((k) => field.stand[k]), way: f.way, time: pace.crumble });
      for (const k of f.list) ((field.stand[k] = 0), (field.stub[k] = stubOf(k)));
      const under = (p, r) => {
        const [u, v] = local(p);
        return spots.filter((o) => hypot(o.u - u, o.v - v) < r).length;
      };
      if (!hero.dead && under(at, 1.6)) suffer({ ...world(spots[0].u, spots[0].v), id: lords()[0]?.id, level: lords()[0]?.level ?? 66 }, { dmg: 0.06, just: -1, graze: true });
      for (const q of lords()) {
        const n = q.up ? 0 : under(q, crush.reach);
        if (!n) continue;
        bruise(q, crush.share * min(4, n));
        tell('crushed_foe', { id: q.id, n });
        if (n >= 3) trip(q, 1.8, 'crushed');
      }
    }
    if (s.falls.some((f) => f.gone)) s.falls = s.falls.filter((f) => !f.gone);
  }
  function scatter() {
    if (!crater.cairn) return;
    crater.cairn = false;
    tell('scatter', world(0, 0));
  }

  // ---- 金脈 ----
  function strain(o, amount, spot) {
    if (o === s.metal ? o.state !== 'still' : ['flood', 'ice', 'fall'].includes(o.state)) return;
    o.wear = max(0, o.wear - amount);
    tell('strain_organ', { id: o === s.metal ? 'metal' : 'wood', left: o.wear / wear.full, ...spot });
    if (o === s.metal && o.wear <= wear.full / 2) {
      Object.assign(o, { state: 'omen', t: 0, spot });
      tell('attract', { area: { ...spot, facing: 0, radius: storm.blast, halfAngle: PI }, time: pace.omen });
    }
    if (o === s.wood && o.state === 'whole' && o.wear <= wear.full / 2) {
      o.state = 'cracked';
      tell('cracked', {});
    }
    if (o === s.wood && !o.wear) {
      Object.assign(o, { state: 'fall', t: 0 });
      tell('timber', { time: pace.split, line: trunk.map(([u, v]) => world(u, v)) });
    }
  }
  function thunder() {
    const { spot } = s.metal,
      area = { ...spot, facing: 0, radius: storm.blast, halfAngle: PI };
    tell('thunder', { ...spot, area });
    smite(area, storm.dmg);
    for (const q of lords())
      if (!q.up && hypot(q.x - spot.x, q.z - spot.z) < storm.blast + q.plan.body) {
        bruise(q, 0.03);
        trip(q, 1.8, 'thunder');
      }
    if (!hero.dead && hypot(at.x - spot.x, at.z - spot.z) < storm.blast) suffer({ ...spot, id: lords()[0]?.id, level: lords()[0]?.level ?? 66 }, { dmg: storm.dmg, crush: true, just: -1, fling: true, big: true });
  }
  function stepMetal(dt) {
    const o = s.metal;
    o.t += dt;
    if (o.state === 'still') return;
    if (o.state === 'omen' && o.t >= pace.omen) {
      Object.assign(o, { state: 'molten', t: 0, tick: 0 });
      thunder();
    } else if (o.state === 'molten') {
      o.tick -= dt;
      if (o.tick <= 0 && !hero.dead && molten(...local(at))) {
        o.tick = storm.every;
        suffer({ ...world(lode.u, lode.v), id: lords()[0]?.id, level: lords()[0]?.level ?? 66 }, { dmg: storm.burn, graze: true, just: -1, hot: true });
      }
      if (o.t < pace.molten) return;
      Object.assign(o, { state: 'still', wear: wear.full, t: 0 });
      s.gilt = nuggets.map((n) => ({ ...n, ...world(n.u, n.v) }));
      tell('gilded_slag', {});
    }
  }

  // ---- 冰崖 ----
  function stepWood(dt) {
    const o = s.wood;
    o.t += dt;
    if (o.state === 'fall' && o.t >= pace.split) {
      // 窪地先沉到底，水才有地方去。
      heave(balance(basin.u, basin.v, basin.r, 3), 0, 1.6);
      crater.trunk = true;
      Object.assign(o, { state: 'flood', t: 0 });
      crater.moved = true;
      crater.frost = 0;
      tell('flood', { ...world(basin.u, basin.v), r: basin.r, time: pace.flood });
      const p = alongTrunk(...local(at));
      if (!hero.dead && p.far < TRUNK + 0.4) suffer({ ...world(p.u, p.v), id: lords()[0]?.id, level: lords()[0]?.level ?? 66 }, { dmg: 0.16, just: -1, crush: true, fling: true, big: true });
      for (const q of lords()) if (!q.up && alongTrunk(...local(q)).far < TRUNK + q.plan.body) (bruise(q, 0.03), trip(q, 2, 'crushed'));
    } else if (o.state === 'flood') {
      crater.flood = min(1, o.t / pace.flood);
      around(basin.u, basin.v, basin.r + 1.5, (k) => field.goal[k] < -0.7 && !field.wet[k] && field.goal[k] < -1.4 + 1.1 * crater.flood && (field.wet[k] = 2));
      if (o.t < pace.flood + pace.freeze) return;
      for (let k = 0; k < field.wet.length; k++) if (field.wet[k]) field.wet[k] = 1;
      Object.assign(o, { state: 'ice', t: 0 });
      tell('lidded', { ...world(basin.u, basin.v), r: basin.r });
    } else if (o.state === 'ice') crater.frost = min(1, crater.frost + dt / 0.8);
  }
  // 冰面裂成碎塊，底下是淺水。
  function shatter(test) {
    const cells = [];
    around(basin.u, basin.v, basin.r + 1.5, (k) => field.wet[k] === 1 && test(k) && cells.push(k));
    if (!cells.length) return 0;
    for (const k of cells) field.wet[k] = 2;
    tell('icebreak', { cells });
    for (const q of lords()) {
      const k = columnAt(...local(q));
      if (!q.up && cells.includes(k)) trip(q, crush.sunk, 'sunk');
    }
    return cells.length;
  }

  const point = (k) => spireAt(field.u[k], field.v[k]),
    // 範圍碰不碰得到冰崖的崖腳。
    atCliff = (test) => {
      for (let a = -cliff.wide; a <= cliff.wide; a += 0.045) {
        const p = spireAt(sin(a) * (WALK + 0.9), -cos(a) * (WALK + 0.9));
        if (test(p.x, p.z)) return { ...p, y: TOP };
      }
      return null;
    };
  // 一下重擊掃過 area。most 是最多砍斷幾根柱子，by 是對奇觀的損耗。
  function strikeAt(area, { most, by, way }) {
    const hit = (x, z) => covers(area, x, z),
      out = { cut: hew((k) => { const p = point(k); return hit(p.x, p.z); }, way, most), organ: false };
    const spire = lode.spires.map((o) => ({ ...o, ...spireAt(o.u, o.v, TOP) })).find((o) => {
      // 碑有厚度，量到碑面。
      const a = atan2(area.x - o.x, area.z - o.z);
      return hit(o.x, o.z) || hit(o.x + sin(a) * o.r, o.z + cos(a) * o.r) || hit(o.x + sin(a) * o.r * 1.35, o.z + cos(a) * o.r * 1.35);
    });
    if (spire) ((out.organ = true), strain(s.metal, by, { x: spire.x, z: spire.z, y: TOP }));
    const ice = atCliff(hit);
    if (ice) ((out.organ = true), strain(s.wood, by, ice));
    return out;
  }

  return Object.assign(s, {
    // 頭目的重擊落地。stamp 是整把劍或整個身子砸下來，地形會跟著沉。
    impact(q, area, { stamp = false, crush: heavy = false } = {}) {
      const [u, v] = local(area),
        [qu, qv] = local(q),
        far = area.radius === undefined ? area.length * 0.72 : 0,
        // 世界的朝向換回塔裡的朝向。
        [hu, hv] = local({ x: area.x + sin(area.facing ?? 0) * far, z: area.z + cos(area.facing ?? 0) * far });
      if (!heavy && !stamp) return;
      strikeAt(area, { most: 20, by: wear.slam, way: hypot(hu - qu, hv - qv) > 0.5 ? atan2(hu - qu, hv - qv) : atan2(u, v) });
      if (crater.cairn && covers(area.radius === undefined ? { ...area, width: area.width + cairn.r } : { ...area, radius: area.radius + cairn.r * 0.7 }, ...((p) => [p.x, p.z])(spireAt(0, 0)))) scatter();
      shatter((k) => { const p = point(k); return covers(area, p.x, p.z); });
      const r = min(6.4, max(4.2, (area.radius ?? 3.4) + 1));
      if (stamp) heave(balance(hu, hv, r) ?? redress(hu, hv, r));
    },
    // 玩家砍過去。劍技才砍得斷柱子。
    slash(facing, reach, half, skill) {
      const area = { x: at.x, z: at.z, facing, radius: reach + 0.5, halfAngle: half },
        [u, v] = local(at),
        [a, b] = local({ x: at.x + sin(facing), z: at.z + cos(facing) });
      return strikeAt(area, { most: skill ? 8 : 0, by: skill ? wear.skill : wear.hit, way: atan2(a - u, b - v) });
    },
    // 頭目衝過去的路上，柱子和劍塚都攔不住。
    plough(q) {
      const [u, v] = local(q),
        [a, b] = local({ x: q.x + sin(q.facing), z: q.z + cos(q.facing) });
      if (groves.some((g) => hypot(u - g.u, v - g.v) < g.r + 3)) hew((k) => hypot(field.u[k] - u, field.v[k] - v) < q.plan.body + SIZE, atan2(a - u, b - v), 20);
      if (hypot(u, v) < cairn.r + q.plan.body * 0.7) scatter();
    },
    scatter,
    // 第三形態降臨，整座坑翻一次。
    overturn: () => heave(balance(16, -5, 9.5, 2), 0.6),
    // 站得夠高，貼地的震波從腳下過去，平掃也搆不到。
    clears(from, kind) {
      return heightAt(...local(at)) - heightAt(...local(from)) > above[kind];
    },
    // 熔區裡的頭目護甲變軟。
    soft: (q) => (s.metal.state === 'molten' && molten(...local(q)) ? storm.soft : 1),
    tasks: () => (hero.gilt > 0 ? [] : s.gilt.map((o) => ({ kind: 'gilt', id: o.id, x: o.x, y: o.y, z: o.z, time: storm.time }))),
    take(id) {
      if (!s.gilt.some((o) => o.id === id)) return;
      s.gilt = s.gilt.filter((o) => o.id !== id);
      hero.gilt = storm.last;
      tell('gilt', { id });
    },
    // 不走出坑，也不穿過柱林、劍塚和王座台。順便把腳放到地上。
    keep(q) {
      let [u, v] = local(q);
      const d = hypot(u, v),
        body = q.plan.body,
        far = WALK - body;
      if (d > far) ((u *= far / d), (v *= far / d));
      if (q.state !== 'attack' && !q.up) ({ u, v } = clear(u, v, body * 0.6, heightAt(u, v)));
      // 王座台釘死在岩盤上，衝撞也推不開。
      [u, v] = barred(u, v, body * 0.6);
      Object.assign(q, spireAt(u, v, TOP + heightAt(u, v)));
    },
    // 打贏了，王座台開始往下沉。now 是早就打贏過，門前本來就空著。
    unbar(now = false) {
      crater.bar = now ? 0 : min(crater.bar, plinth.sink);
    },
    step(dt) {
      if (crater.bar < Infinity) crater.bar = max(0, crater.bar - dt);
      if (hero.gilt > 0) hero.gilt = max(0, hero.gilt - dt);
      for (const q of lords()) {
        for (const k in q.tripped) q.tripped[k] -= dt;
        if (q.state === 'attack' && !q.up) s.plough(q);
      }
      stepMoves(dt);
      stepFalls(dt);
      stepMetal(dt);
      stepWood(dt);
      if (!hero.dead && wading(...local(at))) ill.apply('waterlogged');
    },
    reset() {
      restore();
      hero.gilt = 0;
      Object.assign(s, { moves: [], falls: [], gilt: [] });
      Object.assign(s.metal, { wear: wear.full, state: 'still', t: 0, spot: null, tick: 0 });
      Object.assign(s.wood, { wear: wear.full, state: 'whole', t: 0 });
      for (const q of foes) if (q.tripped) q.tripped = {};
    },
  });
}
