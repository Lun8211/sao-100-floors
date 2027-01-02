// 圓廳守層戰的進程：換形態、蛋殼、導流、翼片、攻略組和五聲校音叉。招式在 crown-plan.js，出招在 warden.js。
// 不碰畫面，Node 可以直接測。
import { covers } from '../../shared/ground-warn/ground-warn-core.js';
import { createCrater } from './crater.js';
import { chores, drive, eggs, fork, forms, heaps, heart, heat, limit, mercy, mounts, orders, party, reversal, shell, slots } from './crown-plan.js';
import { inHall, state as spire } from './spire-plan.js';

const { sin, cos, hypot, abs, min, max, PI, round } = Math;
const apart = (a, b) => hypot(a.x - b.x, a.z - b.z);

// tools 由 duel.js 提供。might、edge 換算隊友的傷害，raise 讓下一個形態回到滿血。
export function createCrown({ at, hero, foes, traps, tell, stumble, lookAt, headingTo, wrap, roll, might, edge, raise, drop, ill, tug, suffer }) {
  const lord = (k) => foes.find((q) => q.id === forms[k]);
  const s = {
    // idle 還沒進門，fight 打鬥，egg 蛋殼，over 打完了。
    stage: 'idle',
    form: 0,
    egg: null,
    lines: slots.map((o) => ({ ...o, caked: false, half: false, left: 0 })),
    // 導流離下一次預熱還有多久，正在開的那扇窗還剩多久。
    clock: heat.every - 6,
    window: 0,
    // 踢進場的碎渣，插好的翼片，刮下來的銘文。
    grit: 0,
    kicked: new Set(),
    shards: mounts.map((o) => ({ ...o, wear: 0 })),
    marks: 0,
    lucid: 0,
    fifth: false,
    cools: {},
    allies: [],
    lure: null,
    rush: 0,
    wait: { switch: 0, wedge: 0, rush: 0 },
    brought: 0,
    // 三個城市線索之外，塔裡讀到幾句銘文。
    five: false,
  };
  const enlist = () =>
    (s.allies = party.map((o) => ({ ...o, x: o.home.x, z: o.home.z, facing: headingTo(o.home, heart), hp: 1, state: 'ready', t: 0, wait: 1 + roll(), gait: 0, side: roll() < 0.5 ? 1 : -1, job: null })));
  enlist();
  const boss = () => (s.stage === 'idle' || s.stage === 'over' ? null : lord(s.form)),
    wedged = () => s.lines.filter((o) => o.left > 0),
    live = (q) => q && q.state !== 'dead' && !['bound', 'rise'].includes(q.state);

  // ---- 導流 ----
  function plant(line) {
    if (line.left > 0) return null;
    // 同時最多兩條，第三枚會被彈出來。
    if (wedged().length >= limit.wedged) return tell('ejected', { id: line.id }), 'ejected';
    Object.assign(line, { left: heat.hold, half: false });
    tell('wedged', { id: line.id, i: line.i, count: wedged().length });
    return 'wedged';
  }
  function stepLines(dt) {
    for (const o of s.lines) if (o.left > 0 && (o.left = max(0, o.left - dt)) === 0) tell('unwedged', { id: o.id, i: o.i });
    if (s.form < 2 || s.stage !== 'fight' || !live(boss())) return;
    if (s.window > 0) {
      if ((s.window = max(0, s.window - dt)) === 0) tell('cooled');
      return;
    }
    const before = s.clock;
    s.clock -= dt;
    if (before > heat.early && s.clock <= heat.early) tell('warming', { early: true });
    if (s.clock > 0) return;
    s.clock = heat.every - heat.open;
    s.window = heat.open;
    tell('heated', { time: heat.open });
  }

  // ---- 玩家可以動手的地方 ----
  // 走到哪裡能做什麼。蛋殼期間整理場地，第三形態在預熱窗裡釘楔子。
  function tasks() {
    const out = [];
    if (s.stage === 'egg') {
      if (s.form === 0) for (const o of heaps) if (!s.kicked.has(o.id)) out.push({ kind: 'slag', id: o.id, x: o.x, z: o.z, time: chores.slag });
      if (s.form === 1) for (const o of s.shards) if (!o.wear) out.push({ kind: 'shard', id: o.id, x: o.x, z: o.z, time: chores.shard });
      for (const o of s.lines) {
        if (o.caked && s.egg.scoured < limit.scour) out.push({ kind: 'scour', id: o.id, x: o.x, z: o.z, time: chores.scour });
        else if (s.form === 1 && !o.caked && !o.half && hero.kit.wedge > 0 && !s.lines.some((l) => l.half)) out.push({ kind: 'preset', id: o.id, x: o.x, z: o.z, time: chores.preset });
      }
      return out;
    }
    if (s.stage !== 'fight') return out;
    out.push(...s.crater.tasks());
    if (s.window > 0) for (const o of s.lines) if (o.left <= 0 && (hero.kit.wedge > 0 || o.half)) out.push({ kind: 'drive', id: o.id, x: o.x, z: o.z, time: o.half ? drive.half : o.caked ? drive.caked : drive.clean });
    return out;
  }
  function finish({ kind, id }) {
    if (kind === 'gilt') return s.crater.take(id);
    const line = s.lines.find((o) => o.id === id);
    if (kind === 'slag') {
      if (s.kicked.has(id)) return;
      s.kicked.add(id);
      s.grit++;
      return tell('chore', { kind, id, count: s.grit });
    }
    if (kind === 'shard') {
      Object.assign(s.shards.find((o) => o.id === id), { wear: 6 });
      return tell('chore', { kind, id });
    }
    if (kind === 'scour') {
      line.caked = false;
      if (s.egg) s.egg.scoured++;
      return tell('chore', { kind, id });
    }
    if (kind === 'preset') {
      if (hero.kit.wedge <= 0) return;
      hero.kit.wedge--;
      line.half = true;
      return tell('chore', { kind, id });
    }
    // 釘到一半窗口關了，就只卡住半截。
    if (s.window <= 0 && !line.half) {
      hero.kit.wedge--;
      line.half = true;
      return tell('chore', { kind: 'preset', id });
    }
    const spare = line.half ? 1 : 0;
    if (plant(line) === 'wedged') {
      if (!spare) hero.kit.wedge--;
      line.caked = false;
    }
  }

  // ---- 翼片 ----
  // 人和頭目之間、離人不遠的地方立著一片，就替人擋一下。
  function cover(from) {
    return s.shards.find((o) => {
      if (!o.wear || apart(o, at) > 3) return false;
      const a = headingTo(at, from),
        b = headingTo(at, o),
        d = apart(at, o);
      return d < 0.8 || (abs(wrap(a - b)) < Math.asin(min(1, 1.1 / d)) && d < apart(at, from));
    });
  }
  function chip(o, by) {
    o.wear = max(0, o.wear - by);
    tell('shield', { id: o.id, x: o.x, z: o.z, left: o.wear });
  }
  function topple(area) {
    for (const o of s.shards) if (o.wear && (!area || covers(area, o.x, o.z))) chip(o, 99);
  }

  // ---- 隊友 ----
  function wound(a, share) {
    if (a.hp <= 0) return;
    const guard = a.role === 'tank' ? 0.45 : 1;
    a.hp = max(0.02, a.hp - (share * guard) / a.tough);
    tell('allyhurt', { id: a.id, hp: a.hp });
    // 釘到一半被打斷，楔子卡住半截。
    if (a.job) {
      const line = a.job;
      a.job = null;
      if (a.t > 1.2) ((line.half = true), tell('chore', { kind: 'preset', id: line.id, by: a.id }));
      else hero.kit.wedge++;
      tell('allyquit', { id: a.id });
    }
    if (a.hp < orders.retreat && a.state !== 'retreat') {
      a.state = 'retreat';
      if (s.lure?.id === a.id) s.lure = null;
      tell('retreat', { id: a.id });
    }
  }
  function smite(area, dmg, near = 0) {
    for (const a of s.allies) if (covers(area, a.x, a.z) && hypot(a.x - area.x, a.z - area.z) >= near && a.dodge <= 0.12) wound(a, dmg);
  }
  function walk(a, to, pace, dt) {
    const d = apart(a, to);
    if (d < 0.15) return true;
    const way = headingTo(a, to),
      go = min(d, pace * dt);
    a.x += sin(way) * go;
    a.z += cos(way) * go;
    a.gait = pace;
    a.facing = wrap(a.facing + wrap(way - a.facing) * (1 - Math.exp(-9 * dt)));
    return false;
  }
  function stepAlly(a, q, dt) {
    a.t += dt;
    a.wait -= dt;
    a.gait = 0;
    a.dodge = max(0, (a.dodge ?? 0) - dt);
    if (a.state === 'retreat') {
      if (!walk(a, a.home, 5.6, dt)) return;
      a.hp = min(1, a.hp + dt / orders.heal);
      if (a.hp > 0.72) ((a.state = 'ready'), tell('rejoin', { id: a.id }));
      return;
    }
    // 蛋殼期間大家退回外圈換氣，順便喝藥。
    if (!live(q) || s.stage !== 'fight') {
      a.hp = min(1, a.hp + dt * 0.06);
      if (walk(a, a.home, 4.4, dt)) a.facing = wrap(a.facing + wrap(headingTo(a, heart) - a.facing) * min(1, dt * 5));
      return;
    }
    // 腳下快要落招就先閃開。
    if (q.move && a.dodge <= 0) {
      for (const [, o] of q.move.areas) {
        const due = (o.due ?? 0) - q.t;
        if (due > 0.75 || due < 0 || !covers(o.area, a.x, a.z)) continue;
        // 不是每一次都閃得掉。
        if (a.seen === o) continue;
        a.seen = o;
        if (roll() < (a.role === 'tank' ? 0.45 : 0.82)) {
          a.dodge = 0.5;
          a.away = headingTo(q, a) + (roll() - 0.5) * 1.2;
          tell('allydodge', { id: a.id });
        }
      }
    }
    if (a.dodge > 0) {
      a.x += sin(a.away) * 8.5 * dt;
      a.z += cos(a.away) * 8.5 * dt;
      a.gait = 8.5;
      return;
    }
    if (a.job) {
      const line = a.job;
      if (!a.near) return void ((a.near = walk(a, line, 6.4, dt)) && (a.t = 0));
      if (a.t < (line.half ? 1.2 : drive.ally)) return;
      a.job = null;
      a.near = false;
      if (s.window > 0 || line.half) plant(line) !== 'wedged' && hero.kit.wedge++;
      else ((line.half = true), tell('chore', { kind: 'preset', id: line.id, by: a.id }));
      return;
    }
    const lured = s.lure?.id === a.id,
      front = headingTo(q, a),
      // 主坦頂在正面，柯林繞到側後，灰雀留在遠處。
      want = a.role === 'tank' ? (lured ? front : headingTo(q, at) + 0.9 * a.side) : a.role === 'archer' ? front : q.facing + PI * 0.72 * a.side,
      far = q.plan.body + (a.role === 'archer' ? a.reach : a.reach * 0.72),
      goal = { x: q.x + sin(want) * far, z: q.z + cos(want) * far };
    if (apart(a, goal) > (a.role === 'archer' ? 3 : 0.9)) walk(a, goal, a.pace, dt);
    a.facing = wrap(a.facing + wrap(headingTo(a, q) - a.facing) * (1 - Math.exp(-10 * dt)));
    // 尾刀留給玩家。
    if (a.wait > 0 || apart(a, q) > q.plan.body + a.reach + 0.4 || q.up || q.hp <= q.max * mercy) return;
    a.wait = a.every * (0.85 + 0.3 * roll()) * (s.rush > 0 ? 0.6 : 1);
    a.t = 0;
    const amount = max(1, round(might(hero.level) * a.power * edge(hero.level, q.level) * share(q)));
    q.hp = max(Math.ceil(q.max * mercy), q.hp - amount);
    tell('assist', { id: a.id, foe: q.id, amount, share: q.hp / q.max });
  }

  // ---- 頭目 ----
  // 這一刻打在牠身上剩幾成。
  function share(q) {
    const m = q.move,
      v = m?.plan.shroud;
    let k = s.rush > 0 ? orders.rush.gain : 1;
    if (s.lucid > 0) k *= fork.soft;
    k *= s.crater.soft(q);
    // 兩條線一起斷，蓄力的護體劍氣就散了。
    if (v && q.t >= v.from && q.t <= v.to && !(v.line && wedged().length >= limit.wedged)) k *= v.share;
    return k;
  }
  // 牠現在盯著誰。
  function mark(q) {
    if (!q.plan.crowned) return at;
    const a = s.lure && s.allies.find((o) => o.id === s.lure.id && o.state !== 'retreat');
    return a ?? at;
  }
  const poised = (id) => !(s.cools[id] > 0);
  // 第三形態照順序想：該逆亂了沒有，再看劍陣、劍氣、墜劍，最後才近身。
  function mind(q, d) {
    const move = (id) => q.plan.moves.find((m) => m.id === id),
      can = (id) => poised(id) && move(id),
      left = q.hp / q.max;
    if (left <= reversal.at && !q.turned) return (q.turned = true), move('reversal');
    if (left <= 0.65 && can('myriad')) return move('myriad');
    const busy = ['drink', 'tend'].includes(hero.act?.kind);
    if ((d > 9 || busy) && can('fivefold')) return move('fivefold');
    if ((d <= 4.5 || (d >= 6 && d <= 14)) && can('verdict') && roll() < 0.5) return move('verdict');
    if (d <= 12 && can('duplex')) return move('duplex');
    return can('verdict') || can('fivefold') || null;
  }
  // 出一招之後要等多久。五成五以下快兩成。
  const spend = (q, m) => m.cool && (s.cools[m.id] = m.total + m.cool * (q.turned ? 0.8 : 1));
  // 血條打空：換下一個形態，或整場結束。傳回 true 表示還沒完。
  function molt(q) {
    if (!q.plan.crowned) return false;
    for (const t of traps) t.gone = true;
    s.lure = null;
    s.rush = 0;
    if (q.id === forms[2]) {
      s.stage = 'over';
      s.crater.unbar();
      for (const a of s.allies) a.job = null;
      return false;
    }
    s.stage = 'egg';
    // 蛋殼要佔住坑心。
    s.crater.scatter();
    s.egg = { t: 0, total: eggs[q.id], beat: 0, scoured: 0 };
    tell('molt', { id: q.id, next: forms[s.form + 1], time: s.egg.total });
    return true;
  }
  function hatch() {
    s.form++;
    s.stage = 'fight';
    s.egg = null;
    s.cools = { myriad: 4 };
    s.clock = heat.every - 12;
    // 沒用掉的翼片一直立到第三形態。
    raise(lord(s.form));
    if (s.form === 2) s.crater.overturn();
    tell('hatch', { id: forms[s.form] });
  }
  // 重擊濺出熔渣，封住附近的銅槽。
  function splash(area) {
    if (s.form > 0) return;
    const o = s.lines.filter((l) => !l.caked && covers({ ...area, x: area.x, z: area.z, ...(area.radius ? { radius: area.radius + 5 } : { length: area.length + 6, width: area.width + 4 }) }, l.x, l.z))[0];
    if (o) ((o.caked = true), tell('caked', { id: o.id, i: o.i }));
  }
  // 敲響第五聲。四聲之後空著的那一拍，離廳心八公尺以內。
  function ring() {
    const q = boss(),
      due = q?.move?.plan.fifth;
    if (!hero.fork || s.fifth || !due || q.state !== 'attack') return tell('nofork', { why: !hero.fork ? 'none' : s.fifth ? 'done' : 'quiet' }), false;
    if (apart(at, heart) > fork.reach) return tell('nofork', { why: 'far' }), false;
    if (q.dull > 0) return false;
    if (abs(q.t - due) > fork.slack) return (q.dull = 0.7), tell('offkey', { early: q.t < due }), false;
    s.fifth = true;
    s.lucid = fork.lucid;
    stumble(q, fork.lucid, 'lucid');
    tell('fifth', { id: q.id, five: s.five });
    return true;
  }

  s.crater = createCrater({ at, hero, foes, tell, suffer, stumble, ill, floor: mercy, smite });
  return Object.assign(s, {
    lord: boss,
    share,
    mark,
    mind,
    poised,
    spend,
    molt,
    cover,
    chip,
    topple,
    smite,
    splash,
    tasks,
    finish,
    ring,
    keep: (q) => s.crater.keep(q),
    wedged,
    // 這條線斷著沒有。
    cut: (id) => s.lines.some((o) => o.id === id && o.left > 0),
    asleep: (q) => s.stage !== 'fight' || q.id !== forms[s.form],
    // 推門進來，全隊就位。
    enter() {
      if (s.stage !== 'idle') return;
      s.stage = 'fight';
      s.brought = hero.kit.wedge;
      tell('muster');
    },
    near(p = at, reach = heat.reach) {
      return tasks().filter((o) => apart(o, p) < reach).sort((a, b) => apart(a, p) - apart(b, p))[0] ?? null;
    },
    order(name) {
      const q = boss();
      if (name === 'fifth') return ring();
      if (!live(q) || hero.dead) return false;
      if (s.wait[name] > 0) return tell('order', { name, ok: false, why: 'wait', left: s.wait[name] }), false;
      if (name === 'switch') {
        const a = s.allies.find((o) => o.role === 'tank');
        if (a.state === 'retreat') return tell('order', { name, ok: false, why: 'hurt' }), false;
        s.lure = { id: a.id, left: orders.switch.hold };
        s.wait.switch = orders.switch.every;
      } else if (name === 'wedge') {
        const lines = s.lines.filter((o) => o.left <= 0 && !s.allies.some((a) => a.job === o)),
          a = s.allies.filter((o) => o.state === 'ready' && !o.job && o.role !== 'tank').sort((m, n) => min(...lines.map((l) => apart(l, m))) - min(...lines.map((l) => apart(l, n))))[0];
        if (s.window <= 0 || !lines.length || wedged().length >= limit.wedged) return tell('order', { name, ok: false, why: s.window <= 0 ? 'cold' : 'full' }), false;
        if (!a) return tell('order', { name, ok: false, why: 'hurt' }), false;
        const line = lines.sort((m, n) => apart(m, a) - apart(n, a))[0];
        if (!line.half && hero.kit.wedge <= 0) return tell('order', { name, ok: false, why: 'none' }), false;
        if (!line.half) hero.kit.wedge--;
        Object.assign(a, { job: line, near: false, t: 0 });
        s.wait.wedge = orders.wedge.every;
        return tell('order', { name, ok: true, who: a.id, line: line.id }), true;
      } else {
        // 倒地或跪著的時候才值得一起上。
        if (q.state !== 'stagger' && !(q.move?.plan.open && q.t >= q.move.plan.open[0])) return tell('order', { name, ok: false, why: 'closed' }), false;
        s.rush = orders.rush.hold;
        s.wait.rush = orders.rush.every;
        for (const a of s.allies) a.wait = min(a.wait, 0.3);
      }
      tell('order', { name, ok: true });
      return true;
    },
    step(dt) {
      spire.shell = s.stage === 'egg' ? shell.radius * min(1, s.egg.t / shell.close) : 0;
      if (s.stage === 'idle') return;
      s.crater.step(dt);
      if (s.stage === 'over') return;
      // 一點點就夠，走路那一段會把人放到殼外。
      if (spire.shell && apart(at, heart) < spire.shell) tug(headingTo(heart, at), 0.02);
      const q = boss();
      s.lucid = max(0, s.lucid - dt);
      s.rush = max(0, s.rush - dt);
      if (q.dull > 0) q.dull -= dt;
      for (const k in s.wait) s.wait[k] = max(0, s.wait[k] - dt);
      for (const k in s.cools) s.cools[k] = max(0, s.cools[k] - dt);
      if (s.lure && (s.lure.left -= dt) <= 0) s.lure = null;
      if (s.marks > 0 && !ill.has('branded')) s.marks = 0;
      stepLines(dt);
      if (!hero.dead) for (const a of s.allies) stepAlly(a, q, dt);
      for (const a of s.allies) {
        const p = { x: a.x, z: a.z, plan: { body: 0.4 } };
        const d = apart(p, heart);
        if (d < spire.shell) Object.assign(p, { x: heart.x + ((p.x - heart.x) / (d || 1)) * spire.shell, z: heart.z + ((p.z - heart.z) / (d || 1)) * spire.shell });
        s.crater.keep(p);
        Object.assign(a, { x: p.x, y: p.y, z: p.z });
      }
      if (s.stage !== 'egg') return;
      const e = s.egg,
        before = e.t;
      e.t += dt;
      // 破殼前三聲心跳。
      for (const n of [3, 2, 1]) if (before < e.total - n && e.t >= e.total - n) tell('heartbeat', { n: 4 - n });
      if (e.t >= e.total) hatch();
    },
    // 全隊倒下，從第一形態重來。帶進來的楔子補回去。
    reset(done = false) {
      // 打過的那一趟，劍塚早就碎了，大門前也空著。
      if (done) return s.crater.reset(), s.crater.scatter(), s.crater.unbar(true), void (s.stage = 'over');
      if (s.stage !== 'idle') hero.kit.wedge = max(hero.kit.wedge, s.brought);
      Object.assign(s, { stage: 'idle', form: 0, egg: null, clock: heat.every - 6, window: 0, grit: 0, marks: 0, lucid: 0, fifth: false, cools: {}, lure: null, rush: 0, wait: { switch: 0, wedge: 0, rush: 0 } });
      s.kicked.clear();
      s.crater.reset();
      spire.shell = 0;
      for (const o of s.lines) Object.assign(o, { caked: false, half: false, left: 0 });
      for (const o of s.shards) o.wear = 0;
      enlist();
    },
    present: (p) => inHall(p),
    // 被白刃劃到：身上多一道印記，越多越痛。
    brand() {
      s.marks = min(6, s.marks + 1);
      ill.apply('branded');
    },
  });
}
