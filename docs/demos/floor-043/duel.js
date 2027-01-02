// 戰鬥規則。時間一格一格往前推，傳回發生了什麼，畫面、聲音和存檔都只聽這些事件。不碰畫面，Node 可以直接測。
import { covers, resolveArea } from '../../shared/ground-warn/ground-warn-core.js';
import { deriveStats, skillTiming, spend, staminaTick } from '../../shared/stats/stats-core.js';
import { createStatus } from '../../shared/status/status.js';
import { ailments, buffs, decay, edge, expToNext, kit, leash, meal, mend, might, planOf, respawn, roam, salve, skillOf, skills, slashes } from './duel-plan.js';
import { heat, homeward as downwind, inCanyon, inHeat, sear, shelter, stash, vent } from './kiln-plan.js';
import { lavaGap } from './lava-plan.js';
import { boulder, carry, confine, createQuarry, crown, guarded, inSand, ledgeAt, pattens, sand, treads, trip } from './quarry-plan.js';
import { bracers, drip, gravity, inRing, plugs, ring, shock } from './rail-plan.js';
import { local, region } from './realm-plan.js';
import { arena, coat, feed } from './root-plan.js';
import { armOf } from './arms-plan.js';
import { nut, tea } from './carry-plan.js';
import { createStride, pace as roads } from './way-plan.js';
import { again, behind, call, centreOf } from './spread-plan.js';
import { zoneOf } from './walk.js';
import { arc, createTide, ice, orb, probe, rescue } from './tide-plan.js';
import { createWarden } from './warden.js';
import { createCrown } from './crown.js';
import { storm } from './crater-plan.js';
import { inKeep, onDeck } from './spire-plan.js';
import { createSpire } from './spire-run.js';

const { sin, cos, hypot, atan2, min, max, round, floor, abs, PI } = Math;
export const wrap = (a) => a - 2 * PI * floor((a + PI) / (2 * PI));
const headingTo = (a, b) => atan2(b.x - a.x, b.z - a.z),
  apart = (a, b) => hypot(a.x - b.x, a.z - b.z);
// 精準彈反的時間窗、一般閃避的長度和距離。
export const JUST = 0.2;
const DODGE = { dur: 0.417, far: 3.3 };
const EASY = { still: 'slant', fore: 'rage_spike', side: 'horizontal', back: 'vertical_arc' };

// 揮劍的判定：身體有半徑，扇形邊上擦到也算。
export function reaches(p, facing, foe, body, reach, half) {
  const d = apart(p, foe);
  if (d > reach + body) return false;
  return d < body + 0.35 || abs(wrap(headingTo(p, foe) - facing)) <= half + Math.asin(min(1, body / d));
}

// level 是玩家等級，rules 是共用數值規則，camp 是營地，safe(p) 判斷是否在安全區，solid(p) 判斷那裡有沒有岩石或樹。
// 第五聲・護手扣：格擋時武器少磨這麼多。
const CLASP = 0.03;
// herds 是散在花海各處的野怪，走近才進場，見 spread-plan.js。
export function createDuel({ level, rules, camp, herds = [], safe = () => false, solid = () => false, roll = Math.random }) {
  let events = [];
  const tell = (type, detail) => events.push({ type, ...detail });
  let stats, sp;
  // 手上的武器，見 arms-plan.js。
  let arm = armOf('');
  const gear = () => [{ slot: 'main_hand', weight_kg: arm.weight, broken: arm.broken, modifiers: arm.traits.drain ? { sp_cost_mult: 1 + arm.traits.drain } : {} }];
  const at = { x: 0, y: 0, z: 0 };
  const hero = {
    level,
    hp: 0,
    max: 0,
    facing: 0,
    act: null,
    armed: false,
    // 按住格擋、從何時按下、無敵還剩多久。
    guard: false,
    held: Infinity,
    ghost: 0,
    heal: null,
    // 刃上的油還能撐幾秒，武器這一陣子磨掉多少耐久。
    oil: 0,
    chipped: 0,
    // potion 和 crystal 是回城就補滿的。oil 是壺裡還能塗幾次。其餘三樣是買來或撿到的，用掉就少一個。
    kit: { potion: 0, crystal: 0, oil: 0, high: 0, mid: 0, gem: 0, salve: 0, plugs: 0, salt: 0, straps: 0, pattens: 0, wedge: 0, water: 0, cure: 0, nut: 0 },
    // 空心果還要幾秒才能再丟。
    toss: 0,
    // 身上帶著替木傀上油的東西。
    tender: 0,
    cog: 0,
    honey: 0,
    bell: 0,
    glaze: 0,
    // 斗篷穿上沒有，冷卻膏還剩幾秒，用斗篷格開光束要隔多久。scald 是目前每秒被熱浪燒掉幾成。
    cloak: false,
    salve: 0,
    mirror: 0,
    scald: 0,
    // 抗震護腕戴上沒有，耳栓還剩幾秒。
    bracers: false,
    plugs: 0,
    // 踏沙靴穿上沒有，木屐板還能撐幾秒，現在是不是陷在沙裡。
    treads: false,
    // 護目鏡戴上沒有，五聲校音叉帶著沒有。
    goggles: false,
    clasp: false,
    // 正順著舊運料道跑。
    striding: false,
    fork: false,
    pattens: 0,
    mired: false,
    lock: null,
    dead: false,
    calm: 99,
  };
  const vitals = {
    get now() {
      return hero.hp;
    },
    get max() {
      return hero.max;
    },
    hurt(n) {
      hero.hp = max(0, hero.hp - n);
      tell('bleed', { amount: n });
    },
  };
  const ill = createStatus({ vitals, kinds: ailments, buffs, roll });
  let fed = 0;
  // 蜜餅的效力開始或結束：上限跟著變，現有的血按數值保留。
  function digest() {
    if (ill.power('meal') === fed) return;
    fed = ill.power('meal');
    const was = hero.max;
    hero.max = round(stats.hp_max * (1 + fed));
    hero.hp = hero.max > was ? hero.hp + hero.max - was : min(hero.hp, hero.max);
  }
  function grow(lv) {
    const share = hero.max ? hero.hp / hero.max : 1;
    hero.level = lv;
    stats = deriveStats({ level: lv, gear: gear() }, rules);
    fed = ill.power('meal');
    hero.max = round(stats.hp_max * (1 + fed));
    hero.hp = round(hero.max * share);
    sp = { sp: stats.sp_max, delay: 0, exhausted: false, exhausted_t: 0 };
  }
  grow(level);
  // 換一把武器。血量和體力照舊，已經出手的那一招用原本的算完。
  function wield(next) {
    if (next.key === arm.key && next.power === arm.power && next.broken === arm.broken) return;
    arm = next;
    stats = deriveStats({ level: hero.level, gear: gear() }, rules);
    sp = { ...sp, sp: min(sp.sp, stats.sp_max) };
  }
  // 磨掉耐久。沒有隔熱斗篷又站在熱浪裡，刀刃燒軟了，磨得快一倍半。扣著第五聲，格擋時少磨一點。
  const chip = (n, guard) => arm.key && (hero.chipped += n * (inHeat(at) && !hero.cloak ? heat.wear : 1) * (guard && hero.clasp ? 1 - CLASP : 1));
  const stride = createStride();
  // 喝過花茶，每次中異常都有兩成機會沒事。
  function afflict(id) {
    if (roll() < ill.power('tea')) return tell('shrug', { ailment: id }), false;
    return ill.apply(id);
  }
  const pack = () => Object.assign(hero.kit, { potion: kit.potion.count, crystal: kit.crystal.count });
  pack();

  const foes = camp.map((spot) => ({ ...spot, home: { x: spot.x, y: spot.y, z: spot.z }, plan: planOf(spot.kind), dozy: !!spot.nap }));
  function raise(q) {
    q.nap = q.dozy;
    q.rallied = 0;
    q.max = round(might(q.level) * q.plan.toughness);
    Object.assign(q, q.home, { hp: q.max, state: 'idle', t: 0, facing: roll() * 2 * PI, poise: q.plan.poise, move: null, last: null, wait: 1, side: roll() < 0.5 ? -1 : 1, slip: 0, gait: 0, seen: false, down: 0, goal: null, rest: roll() * roam.rest[1], mended: false, rage: 0, feed: 0, dim: 0, haste: 0, called: false, cried: false, helped: false, through: false, up: false, vials: q.plan.vials ?? 0, pried: 0, fury: 0, furor: 0, spent: false, numb: 0, pure: false, wary: 0, bare: false, clipped: false, height: 0, perch: 0, dare: false, turned: false, dull: 0 });
    if (q.plan.inert) q.state = 'rooted';
    // 首領半跪在祭壇上，臉朝林道。
    if (q.plan.boss) Object.assign(q, { state: 'bound', facing: q.look ?? 0 });
  }
  foes.forEach(raise);
  // 逃出城的斷梭客，該出現的時候才現身。
  for (const q of foes) if (q.plan.hunted) Object.assign(q, { state: 'dead', hp: 0, t: 99 });
  // ---- 散在花海各處的野怪 ----
  // 一群走到附近才放進 foes，走遠就收起來。收起來的時候倒下多久照樣算。
  const packs = herds.map((g) => ({ ...g, list: null, here: false, left: 0 }));
  let clock = 0,
    tick = 0;
  const seat = (g, m, c) => {
    // 剛好落在石頭或樹裡，就往旁邊挪。
    for (let k = 0; k < 10; k++) {
      const p = { x: c.x + m.dx + sin(k * 2.4) * k * 0.8, z: c.z + m.dz + cos(k * 2.4) * k * 0.8 };
      if (!solid(p)) return p;
    }
    return { x: c.x + m.dx, z: c.z + m.dz };
  };
  function enter(g) {
    const c = centreOf(g, clock),
      away = clock - g.left;
    g.list ??= g.members.map((m) => ({ ...m, herd: g, zone: g.zone, plan: planOf(m.kind), dozy: false, home: null }));
    for (const q of g.list) {
      q.home = { ...seat(g, q, c), y: undefined };
      if (q.state === 'dead' && (q.down += away) < (q.plan.named ? again : respawn.after)) Object.assign(q, q.home);
      else raise(q);
      foes.push(q);
    }
    g.here = true;
  }
  function depart(g) {
    for (const q of g.list) foes.splice(foes.indexOf(q), 1);
    g.here = false;
    g.left = clock;
  }
  function muster(dt) {
    clock += dt;
    if ((tick -= dt) > 0) return;
    tick = 0.4;
    for (const g of packs) {
      if (!g.here || !g.round || g.list.some((q) => fighting(q) || q.state === 'return')) continue;
      // 整群一起慢慢移動。前面走不過去就先停在原地。
      const c = centreOf(g, clock);
      for (const q of g.list) {
        const to = { x: c.x + q.dx, z: c.z + q.dz };
        if (!solid(to)) Object.assign(q.home, to);
      }
    }
    const far = (g) => apart(g, at);
    // 還在打的先留著。人已經傳送到別處就不等了。
    for (const g of packs) if (g.here && (far(g) > call.far * 2 || (far(g) > call.far && !g.list.some(fighting)))) depart(g);
    // 在塔裡或城裡不叫。附近原本就有的也算在上限裡。
    if (!packs.length || at.y > 60 || safe(at)) return;
    let room = call.most - foes.filter((q) => q.plan.model && q.state !== 'dead' && (q.herd || apart(q, at) < call.near)).length;
    for (const g of packs.filter((g) => !g.here && far(g) < call.near).sort((a, b) => far(a) - far(b))) {
      if (g.members.length > room) break;
      room -= g.members.length;
      enter(g);
    }
  }
  // 花海裡的怪物背後看不到人，要很近才聽得見。
  const meadows = new Set(['meadow', 'white', 'orange', 'pink', 'blue']);
  const notices = (q, d) => d < (q.nap ? 4.2 : q.plan.sight) && (!(q.herd || meadows.has(q.zone)) || d < behind.near || abs(wrap(headingTo(q, at) - q.facing)) < behind.half);
  // 留在地上的東西：紅線網和替身。
  const traps = [];
  // 同一時間只有一隻出手，其他的在外圈等。
  let turnTaken = null,
    breather = 0;

  // 修好的木傀不算敵人。
  const alive = (q) => q && q.state !== 'dead' && !q.mended;
  const CALM = ['idle', 'return', 'rooted', 'bound'];
  const fighting = (q) => alive(q) && !CALM.includes(q.state);
  const rooted = () => foes.some((q) => q.kind === 'burl' && q.state !== 'dead');
  // 古窯：總閥關了沒有，副管斷了沒有，噴氣走到哪一步。
  const kiln = { shut: false, eased: false, phase: 'calm', left: vent.calm, next: 0, near: false, shelter: null };
  // 礦軌：巨閘撞開沒有，人在不在車上，礦晶多久以後再響。still 是庚鈞倒下以後不再共振。
  const rail = { open: false, riding: false, still: false, near: false, phase: 'calm', left: ring.every - ring.warn };
  // 鏡堤：腳下是冰還是水，亮了幾座航標。
  const tide = createTide({ roll }),
    beacons = { lit: 0 };
  // 採石場：吊橋、石塊，還有主楔撬起來沒有。
  const quarry = Object.assign(createQuarry(), { pried: false });
  // 首領醒過來之前要先做完的事。
  const asleep = (q) => ({ valve: () => !kiln.shut, gate: () => !rail.open || rail.riding, buoys: () => beacons.lit < 3 || tide.mode !== 'ice', wedge: () => !quarry.pried })[q.plan.wakes]?.() ?? (q.plan.crowned ? raid.asleep(q) : rooted());
  // 盤旋在天上、飛在半空、閃身穿過的時候都碰不到。
  // 守在下面那一層的，隔著斷崖誰也打不到誰。
  // 塔裡一層疊一層，要在同一座橋上才算。
  const near = (q) => guarded(q, at) && onDeck(q, at);
  const solidFoe = (q) => !q.up && near(q) && q.state !== 'pop' && !((q.plan.wakes || q.plan.crowned) && ['bound', 'rise'].includes(q.state));
  const schemed = (q) => q.plan.boss || q.plan.scored;
  // 這一格被拉動或推開多少。
  const drag = { x: 0, z: 0 };
  function tug(way, d) {
    drag.x += sin(way) * d;
    drag.z += cos(way) * d;
  }

  // ---- 玩家 ----
  const free = () => !hero.act && !hero.dead && !ill.stunned && !quarry.held;
  // 游泳時兩隻手都在划水。
  const afloat = () => (tide.mode === 'swim' && (tell('soaked'), true)) || (!!quarry.held && (tell('laden'), true));
  function begin(kind, detail) {
    hero.act = { kind, t: 0, done: 0, ...detail };
    return hero.act;
  }
  // 沒有鎖定時，揮劍朝向面前最近的敵人。
  function aim(facing, reach = 4.6) {
    const locked = foes.find((q) => q.id === hero.lock && alive(q));
    if (locked && solidFoe(locked) && apart(at, locked) < 9) return locked;
    let best = null,
      least = reach;
    for (const q of foes) {
      if (!alive(q) || !solidFoe(q)) continue;
      // 樹瘤和藤牆讓給真正的敵人。
      const d = apart(at, q) + (q.plan.inert ? 1.5 : 0);
      // 貼著大個子的身子時，哪一側都砍得到。
      if (d < least && (d < 1.4 + max(0, q.plan.body - 0.7) || abs(wrap(headingTo(at, q) - facing)) < 1.5)) [best, least] = [q, d];
    }
    return best;
  }
  function draw() {
    // 暈著的時候也拔不了劍。
    if (hero.armed || ['stun', 'held'].includes(hero.act?.kind)) return false;
    hero.armed = true;
    hero.calm = 0;
    begin('draw', { dur: 0.42 });
    tell('draw');
    return true;
  }
  function pay(action, ctx) {
    const r = spend(sp, action, stats, rules, ctx);
    if (r.ok) sp = r.state;
    else tell('tired');
    return r.ok;
  }
  function swing(index, facing) {
    if (!pay('attack', { weapon_kg: arm.weight })) return false;
    // 砍樹瘤時旁邊沒有敵人，也不算收手。
    hero.calm = 0;
    const s = slashes[index],
      k = 1 / stats.attack_speed_mult,
      prey = aim(facing);
    if (prey) hero.facing = headingTo(at, prey);
    begin('slash', { index, plan: s, dur: (s.dur - (index === 2 ? (arm.traits.brisk ?? 0) : 0)) * k, hits: [{ at: s.at * k, power: s.power }], open: s.open * k, stride: s.step, prey });
    tell('slash', { index, clip: s.clip, dur: s.dur * k });
    return true;
  }
  // 起手成立以後由系統接手，直到收招硬直結束都不能取消。
  function cast(skill, facing) {
    if (!pay('skill', { hits: skill.hits.length })) return false;
    hero.calm = 0;
    const { post_motion_delay_ms } = skillTiming({ pre_motion_ms: skill.pre * 1000, post_motion_delay_ms: skill.post * 1000 }, stats, rules),
      prey = aim(facing, 6.5);
    if (prey) hero.facing = headingTo(at, prey);
    begin('skill', { plan: skill, dur: skill.end, hits: skill.hits, stride: skill.step, stiff: post_motion_delay_ms / 1000, prey });
    tell('stance', { skill: skill.id });
    return true;
  }
  const commands = {
    attack(go) {
      if (hero.dead || afloat()) return false;
      if (draw()) return true;
      const a = hero.act;
      if (a?.kind === 'slash') {
        a.next = true;
        return true;
      }
      if (a?.kind === 'draw' || a?.kind === 'dodge') return (a.then = 'attack'), true;
      return free() && swing(0, go ?? hero.facing);
    },
    skill(go, id) {
      if (hero.dead || afloat()) return false;
      if (draw()) return (hero.act.then = id), true;
      const a = hero.act;
      // 普通攻擊砍完以後可以接劍技，劍技之間不能互接。
      if (a?.kind === 'slash') return (a.after = id), true;
      if (a?.kind === 'draw' || a?.kind === 'dodge') return (a.then = id), true;
      return free() && cast(skillOf(id), go ?? hero.facing);
    },
    // 替劍上油。要先拔劍，被打斷就不算用掉。
    coat() {
      if (hero.dead || !hero.kit.oil || afloat()) return false;
      if (draw()) return (hero.act.then = 'coat'), true;
      return free() && spread_oil();
    },
    dodge(go) {
      if (hero.dead || ill.stunned || tide.mode === 'swim') return false;
      // 抱著石塊滾不動，先放手。
      letGo();
      const a = hero.act;
      // 起手架勢還沒完成前可以放棄，出招以後不行。
      const early = a?.kind === 'skill' && a.t < a.plan.pre;
      if (a && !(a.kind === 'slash' && a.t >= a.hits[0].at) && !['draw', 'drink', 'coat', 'mend', 'tend'].includes(a.kind) && !a.graze && !early) return false;
      if (ill.has('bound')) return tell('bound'), false;
      if (!pay(go === null ? 'backstep' : 'dodge')) return false;
      if (early) tell('fizzle');
      const way = go ?? hero.facing + PI;
      begin('dodge', { dur: DODGE.dur, way });
      hero.ghost = stats.iframe_s;
      hero.calm = 0;
      tell('dodge', { way, back: go === null });
      return true;
    },
    guard(on) {
      if (!on) return (hero.guard = false), true;
      if (hero.dead || ill.stunned || (hero.act && !['draw', 'guard'].includes(hero.act.kind)) || afloat()) return false;
      draw();
      hero.act = null;
      hero.guard = true;
      hero.held = 0;
      hero.calm = 0;
      const prey = aim(hero.facing, 6);
      if (prey) hero.facing = headingTo(at, prey);
      tell('raise');
      return true;
    },
    potion() {
      // 有高階藥水就先喝高階的，隨身補給用完才動買來的中階。
      const { kit: bag } = hero,
        id = bag.high ? 'high' : bag.potion ? 'potion' : 'mid',
        high = id === 'high';
      if (!free() || !bag[id] || hero.heal || hero.hp >= hero.max) return false;
      bag[id]--;
      begin('drink', { dur: 0.833 });
      hero.heal = { left: kit.potion.over, rate: (hero.max * (high ? kit.high : kit.potion).heal) / kit.potion.over };
      tell('potion', { id });
      return true;
    },
    // 踏潮靴裝一包冷鹽，或在鞋底綁上一次性的綁帶。
    salt() {
      if (hero.dead || ill.stunned) return false;
      if (tide.boots && !hero.kit.salt) {
        // 冷鹽用完了，還有鉤爪。
        const to = tide.hook(at);
        if (to) tell('hooked', { to });
        return !!to;
      }
      if (!tide.boots && !hero.kit.straps) return false;
      const done = tide.boots ? tide.pack() : tide.strapOn() && 'strap';
      if (!done) return false;
      hero.kit[tide.boots ? 'salt' : 'straps']--;
      tell('salted', { how: done });
      return true;
    },
    // 急排：把飛過來的漩流底座凍成冰柱。
    vent() {
      // 塔裡沒有漩流，靴子的寒氣用來凍潑出去的水。
      if (inKeep(at)) return douse();
      if (hero.dead || ill.stunned || !tide.boots) return false;
      // 庚鈞的甲片燒得通紅，貼身一口寒氣噴上去就脆了。鍋爐谷裡，火牆會被凍出一道缺口。
      const dragon = foes.find((q) => q.kind === 'gengjun' && fighting(q) && apart(q, at) < shock.near + q.plan.body);
      if (dragon) {
        if (!free() || dragon.brittle > 0 || !tide.spill(shock.cost)) return tell('novent', { why: dragon.brittle > 0 ? 'none' : 'low' }), false;
        hero.facing = headingTo(at, dragon);
        begin('drink', { dur: shock.time });
        dragon.brittle = shock.time + shock.last;
        tell('shock', { id: dragon.id, x: dragon.x, z: dragon.z });
        return true;
      }
      const wall = traps.filter((t) => t.look === 'wall' && !t.gone && apart(t, at) < 9).sort((a, b) => apart(a, at) - apart(b, at))[0];
      if (wall) {
        if (!tide.spill(ice.vent)) return tell('novent', { why: 'low' }), false;
        wall.gone = true;
        tell('gap', { x: wall.x, z: wall.z });
        return true;
      }
      const wheel = traps.find((t) => t.kind === 'chakram' && !t.gone && !t.frozen && apart(t, at) < 6.5);
      if (!wheel || !tide.vent()) return tell('novent', { why: wheel ? 'low' : 'none' }), false;
      wheel.frozen = true;
      tell('frozen', { trap: wheel });
      return true;
    },
    // 冷卻膏抹在手臉上，站著就能抹。
    salve() {
      // 在階硯臺，同一個鍵改成綁木屐板。
      if (inCrags(at)) {
        if (!free() || !hero.kit.pattens || hero.treads || hero.pattens > pattens.seconds - 10) return false;
        hero.kit.pattens--;
        hero.pattens = pattens.seconds;
        begin('drink', { dur: 0.7 });
        tell('pattens');
        return true;
      }
      // 在鳴鉚嶺，同一個鍵改成塞耳栓。
      if (inRing(at)) {
        if (!free() || !hero.kit.plugs || hero.bracers || hero.plugs > plugs.seconds - 10) return false;
        hero.kit.plugs--;
        hero.plugs = plugs.seconds;
        begin('drink', { dur: 0.7 });
        tell('plugs');
        return true;
      }
      if (!free() || !hero.kit.salve || hero.salve > salve.seconds - 10) return false;
      hero.kit.salve--;
      hero.salve = salve.seconds;
      begin('drink', { dur: 0.7 });
      tell('salve');
      return true;
    },
    // 結晶立即生效，硬直中也能用。隨身只有一顆，多的要用買的。
    crystal() {
      const id = hero.kit.crystal ? 'crystal' : 'gem';
      if (hero.dead || !hero.kit[id] || hero.hp >= hero.max) return false;
      hero.kit[id]--;
      hero.hp = min(hero.max, hero.hp + round(hero.max * kit.crystal.heal));
      tell('crystal', { id });
      return true;
    },
    lock() {
      const near = foes.filter((q) => alive(q) && solidFoe(q) && apart(at, q) < (q.plan.inert ? 5 : 16)).sort((a, b) => abs(wrap(headingTo(at, a) - hero.facing)) - abs(wrap(headingTo(at, b) - hero.facing)));
      if (!near.length) return (hero.lock = null), false;
      const n = near.findIndex((q) => q.id === hero.lock);
      hero.lock = n < 0 ? near[0].id : near.length > 1 ? near[(n + 1) % near.length].id : null;
      tell('lock', { id: hero.lock });
      return true;
    },
    unlock: () => ((hero.lock = null), true),
    // 全解毒結晶：身上的異常一次清掉，硬直中也能用。
    cure() {
      if (hero.dead || !hero.kit.cure || !ill.ailing(Object.keys(ailments))) return false;
      hero.kit.cure--;
      ill.clear();
      tell('cured');
      return true;
    },
    // 往前丟一顆空心果。附近最近的一隻小怪會過去看，巡邏和追人都會停下來。
    nut() {
      if (!free() || !hero.kit.nut || hero.toss > 0 || safe(at) || afloat()) return false;
      hero.kit.nut--;
      hero.toss = nut.wait;
      const p = { x: at.x + sin(hero.facing) * nut.throw, z: at.z + cos(hero.facing) * nut.throw },
        q = foes
          .filter((o) => ['idle', 'chase', 'alert'].includes(o.state) && !o.plan.boss && !o.plan.named && !o.plan.inert && !o.mended && near(o) && apart(o, p) < nut.reach)
          .sort((a, b) => apart(a, p) - apart(b, p))[0];
      begin('drink', { dur: 0.45 });
      if (q) Object.assign(q, { state: 'idle', t: 0, nap: false, goal: null, lure: { ...p, left: nut.hold } });
      tell('nut', { ...p, id: q?.id ?? null });
      return true;
    },
  };

  function spread_oil() {
    hero.calm = 0;
    begin('coat', { dur: coat.dur });
    tell('coat');
    return true;
  }
  function strike(q, { power, weak = 1, skill = null, last = false }) {
    const m = q.move,
      // 失去平衡或背後挨打算弱點。
      behind = abs(wrap(headingTo(q, at) - q.facing)) > 2.1,
      open = q.state === 'stagger' || behind,
      // 頂針帽衝撞時彈開普通攻擊。
      ping = !skill && m?.plan.armour && m.plan.id === 'thimble';
    // 大招起手和現身時砍不動。
    if (q.plan.boss && warden.immune(q)) return void tell('ward', { id: q.id });
    // 正面砍上轉動的齒盾，劍被帶開，鹿神立刻還一記橫掃。
    const turned = m?.plan.riposte;
    if (turned && !behind && q.t > turned.from && q.t < turned.to) {
      begin('recoil', { dur: 0.36 });
      tell('riposte', { id: q.id });
      drop(q);
      turnTaken = q.id;
      return warden.begin(q, q.plan.moves.find((o) => o.id === turned.into), turned.skip);
    }
    // 塗了油的刀刃專切根瘤和藤蔓。
    const bite = q.plan.fiber && hero.oil > 0 ? coat.bite : 1,
      // 雙翼合成的盾，從正面砍只剩兩成。
      wall = m?.plan.bulwark ?? (q.plan.shield && !q.bare && q.state !== 'stagger' ? { share: q.plan.shield, from: -1, to: 1e9 } : null),
      blocked = !!wall && !behind && q.t > wall.from && q.t < wall.to,
      // 重鐵劍的縱劈劈得開盾勢。
      cloven = blocked && !!skill && skill.id === arm.traits.sunder,
      shut = blocked && !cloven,
      plated = !!(q.plan.named && !q.plan.fiber && q.kind !== 'shears') || !!q.plan.steel;
    let amount = round(might(hero.level) * power * arm.power * (plated ? 1 + (arm.traits.pierce ?? 0) : 1) * (hero.gilt > 0 && q.plan.crowned ? storm.gilt : 1) * edge(hero.level, q.level) * (open || (schemed(q) && warden.open(q)) ? weak : 1) * (schemed(q) && warden.open(q) ? (m.plan.weary ?? 1) : 1) * (ping ? 0.2 : 1) * (shut ? wall.share : 1) * (q.numb > 0 ? orb.brittle : 1) * (q.plan.crowned ? raid.share(q) : 1) * bite);
    // 熱脹冷縮裂開的甲片，正面也砍得進去一些。
    if (q.brittle > 0 && q.brittle < shock.last && !behind) amount = round(amount * (1 + shock.share));
    amount = max(1, amount);
    q.hp = max(0, q.hp - amount);
    chip(1);
    q.seen = true;
    if (['idle', 'return'].includes(q.state)) wake(q);
    tell('hit', { id: q.id, amount, share: q.hp / q.max, skill: skill?.id ?? null, last, open, ping, heavy: !!skill || power > 1.1, oiled: bite > 1, dull: !!q.plan.fiber && bite === 1, shut, cloven });
    if (!q.hp) return fell(q);
    // 倒鉤往回一帶，把個頭小的對手拉近。
    if (last && skill?.id === arm.traits.hook && !q.plan.boss && !q.plan.inert && !q.plan.iron) {
      const pull = min(1.2, max(0, apart(at, q) - q.plan.body - 0.9));
      q.x -= sin(headingTo(at, q)) * pull;
      q.z -= cos(headingTo(at, q)) * pull;
      tell('hooked', { id: q.id, pull });
    }
    // 報信報到一半挨了打，就叫不出聲。
    if (q.state === 'call') {
      q.state = 'chase';
      q.t = 0;
      tell('hush', { id: q.id });
    }
    // 打針打到一半挨了打，針就拔出來了。
    if (q.state === 'drip' || q.state === 'haul') {
      if (q.state === 'drip') tell('spilt', { id: q.id });
      q.state = 'chase';
      q.t = 0;
    }
    // 塗了油的重擊從背後撬瓶塞。兩下撬開一瓶，只撬得動一瓶。
    if (q.vials && q.plan.vials && skill && last && behind && hero.oil > 0 && q.pried < 2 && ++q.pried === 2) {
      q.vials--;
      tell('uncork', { id: q.id, left: q.vials });
    }
    // 落地還沒站穩，吃一記劍技就退開。
    if (skill && q.plan.boss && m && warden.frail(q)) {
      const a = headingTo(at, q);
      q.x += sin(a) * 1.4;
      q.z += cos(a) * 1.4;
      return stumble(q, 1.8, 'broken');
    }
    // 全身的重枷壓著，砍不動牠的架勢。
    if (q.plan.inert || q.state === 'bound' || q.plan.iron) return;
    if (ping) {
      begin('recoil', { dur: 0.36 });
      tell('recoil');
      return;
    }
    // 削韌。劍技一下抵三下。蓄力重擊只有劍技能削。
    if (((m?.plan.armour || (schemed(q) && m && !warden.open(q))) && !skill) || warden.solid(q)) return;
    // 大招之後力竭，多吃兩成。
    q.poise -= (skill ? (q.plan.named ? 2 : 3) : 1) * (schemed(q) && warden.open(q) ? (q.plan.soft ?? 1) : 1) * (m?.plan.last ? 1.2 : 1) * (hero.bracers ? bracers.stagger : 1) * (skill && plated ? 1 + (arm.traits.crush ?? 0) : 1);
    if (q.poise <= 0 && q.state !== 'stagger') stumble(q, q.plan.boss ? 2.6 : q.plan.named ? 1.5 : 0.95, 'broken');
  }
  function fell(q) {
    q.state = 'dead';
    q.t = q.down = 0;
    drop(q);
    if (hero.lock === q.id) hero.lock = null;
    if (q.plan.inert) {
      tell('sever', { id: q.id, kind: q.kind, x: q.x, z: q.z });
      if (q.kind === 'burl' && !rooted()) tell('silence');
      if (q.kind === 'pipe') kiln.eased = true;
      if (q.kind === 'relief') gush(q);
      return;
    }
    if (q.plan.boss) for (const t of traps) t.gone = true;
    if (raid.molt(q)) return;
    if (q.plan.wakes === 'gate') rail.still = true;
    // 藥罐破了，流出一灘藥液。
    const spill = q.plan.spill;
    if (spill) {
      const trap = { kind: 'blaze', id: `${q.id}-spill${roll()}`, from: q.id, look: 'amber', area: resolveArea({ x: q.x, z: q.z, ...spill.area }), x: q.x, z: q.z, level: q.level, t: 0, life: spill.life, every: spill.every, next: 0.8, dmg: spill.dmg, gives: spill.gives, amber: true };
      traps.push(trap);
      tell('spill', { id: q.id, trap });
    }
    // 籠子碎了，冷晶囊滾出來。
    if (q.plan.orb) release(q, false);
    const gain = decay(hero.level, q.level) * (expToNext(q.level) / q.plan.exp),
      last = !!q.plan.named,
      [lo, hi] = q.plan.col;
    const items = q.plan.drops.filter((d) => roll() < d.odds).map((d) => ({ id: q.pure && d.id === 'mat_f043_cold_powder' ? 'mat_f043_pure_cold_powder' : d.id, qty: d.qty ?? 1 }));
    tell('kill', { id: q.id, kind: q.kind, exp: round(gain * (last ? 1.15 : 1)), col: round(lo + (hi - lo) * roll()), items, last });
  }
  // 收回預警和出手權。
  function drop(q) {
    if (q.move) tell('drop', { id: q.id });
    if (schemed(q) && q.move) warden.clear(q);
    q.move = null;
    q.up = q.through = false;
    if (turnTaken === q.id) turnTaken = null;
  }
  function stumble(q, time, why) {
    // 剪娘被破招時會抽身，留下替身。
    const e = q.plan.escape;
    if (e && why === 'broken' && q.slip <= 0 && q.hp < q.max * 0.75) {
      drop(q);
      q.slip = e.every;
      q.poise = q.plan.poise;
      const trap = { kind: 'decoy', id: q.id + '-decoy', from: q.id, x: q.x, z: q.z, facing: q.facing, t: 0, fuse: e.fuse, dmg: e.dmg, level: q.level, area: resolveArea({ x: q.x, z: q.z, ...e.area }) };
      traps.push(trap);
      const a = headingTo(at, q);
      q.x += sin(a) * e.back;
      q.z += cos(a) * e.back;
      q.state = 'chase';
      q.t = 0;
      q.wait = 1.4;
      tell('escape', { id: q.id, trap });
      yank(q, trap);
      return;
    }
    drop(q);
    q.state = 'stagger';
    q.t = 0;
    q.hold = time;
    q.poise = q.plan.poise;
    tell('stagger', { id: q.id, time, why });
  }

  // 玩家挨打。area 是打中的範圍，只有站在裡面才算。
  // just 是彈反的時間窗，負數表示彈不開。firm 是彈反只削架勢、不打斷。pin 是已經被抓住，躲不掉。
  function suffer(from, { dmg, gives, doom, crush, just = JUST, firm, final, big, pin, fling, stun, graze, flame, hot, amber, quake }) {
    if (hero.dead) return null;
    if (hero.ghost > 0 && !pin) return tell('evade'), 'evade';
    const q = foes.find((o) => o.id === from.id) ?? from;
    if (!near(q)) return null;
    letGo();
    if (quake && q.plan?.crowned && hero.bracers) quake = min(quake, 1 / 3);
    // 斗篷和冷卻膏擋得住餘熱和火牆，擋不住刀。
    let amount = hero.max * dmg * edge(from.level, hero.level) * (ill.has('sundered') ? 1.15 : 1) * (1 + 0.05 * raid.marks) * (amber && hero.cloak ? 0.25 : 1) * (hot ? scorch() : flame && (hero.cloak || hero.salve > 0) ? 0.6 : 1);
    const front = abs(wrap(headingTo(at, from) - hero.facing)) < 1.4;
    if (hero.guard && front) {
      if (hero.held <= (just > 0 ? just + (arm.traits.parry ?? 0) : just)) {
        const had = sp.sp;
        sp = spend(sp, 'just_parry', stats, rules).state ?? sp;
        // 抗震護腕吃掉瑟拉菲娜連刺的震動，彈反少花三成體力。
        if (hero.bracers && q.kind === 'seraphina' && sp.sp < had) sp = { ...sp, sp: sp.sp + (had - sp.sp) * 0.3 };
        tell('parry', { id: q.id, big: !!big, final: !!final });
        if (firm) q.poise = max(1, q.poise - 6);
        else if (q.plan?.boss) stumble(q, stun ?? (final ? 3.4 : 1.6), 'parried');
        else if (q.plan) stumble(q, q.plan.named ? 1.5 : 1.9, 'parried');
        return 'parry';
      }
      // 從腳底傳上來的一震，格擋擋不住。戴著抗震護腕扎穩了，才撐得過去。
      if (quake && hero.bracers && sp.sp >= stats.sp_max * 0.45) {
        sp = { ...sp, sp: sp.sp - stats.sp_max * 0.45 };
        hero.hp = max(1, hero.hp - round(amount * 0.2));
        hero.guard = false;
        begin('stun', { dur: 1 / 3 });
        tell('guard', { id: q.id, braced: true });
        return 'guard';
      }
      const r = crush ? { ok: false } : spend(sp, 'guard', stats, rules, { raw_damage: round(amount) });
      if (r.ok) sp = r.state;
      if (r.ok && !sp.guard_break) {
        hero.hp = max(1, hero.hp - round(amount * 0.2));
        chip(2, true);
        tell('guard', { id: q.id });
        return 'guard';
      }
      hero.guard = false;
      chip(5, true);
      begin('stun', { dur: 1.1 });
      amount *= 0.6;
      tell('crushed', { id: q.id });
    }
    if (doom && ill.has('bound')) {
      amount *= doom;
      tell('doom', { id: q.id });
    }
    amount = max(1, round(amount));
    hero.hp = max(0, hero.hp - amount);
    hero.calm = 0;
    const low = hero.act;
    if (low?.kind === 'skill' && low.t < low.plan.pre) tell('fizzle');
    // 劍技發動後由系統帶完，挨打也不中斷。
    if (!(low?.kind === 'skill' && low.t >= low.plan.pre) && !['stun', 'stiff', 'held'].includes(low?.kind)) begin('hurt', { dur: graze ? 0.16 : 0.42, graze });
    tell('hurt', { id: q.id, amount, graze: !!graze, hot: !!(hot || flame), from: { x: from.x, z: from.z }, heavy: dmg > 0.1, big: !!big, fling: !!fling });
    // 踏沙靴的寬底咬得住地，戈爾貢的重劍掃過來只退一半。
    if (fling && hero.hp) begin('hurt', { dur: 0.7, way: headingTo(from, at), toss: 3.4 * (hero.treads && q.kind === 'gorgon' ? 0.5 : 1) });
    // 斗篷的釉面抗腐蝕，藥液黏不住。
    if (gives && hero.hp && !(gives === 'amber' && hero.cloak)) afflict(gives);
    if (quake && hero.hp) {
      ill.apply('quaked');
      begin('stun', { dur: quake });
      tell('quaked', { time: quake });
    }
    if (!hero.hp) perish();
    return 'hurt';
  }
  function perish() {
    letGo();
    Object.assign(hero, { hp: 0, dead: true, guard: false, act: null, lock: null, heal: null });
    tell('death');
  }

  // ---- 古窯 ----
  // 穿著斗篷只剩一成五，抹了冷卻膏剩四分之一。
  const scorch = () => (hero.cloak ? heat.cloak : hero.salve > 0 ? salve.share : 1);
  // 星芒射線：最後八格用斗篷格開，光束偏掉，鹿神也晃一下。
  function mirror(q, b) {
    const front = abs(wrap(headingTo(at, q) - hero.facing)) < 1.4;
    if (!hero.cloak || hero.mirror > 0 || !hero.guard || hero.held > b.just || !front) return false;
    hero.mirror = 15;
    q.dim = 13;
    hero.hp = max(1, hero.hp - round(hero.max * b.dmg * 0.25));
    tell('mirror', { id: q.id });
    stumble(q, 1, 'mirrored');
    return true;
  }
  // 備用洩壓口被打歪，噴出來的冷氣吹散最近的一道火牆，也能把旁邊的凱爾薩斯沖得站不穩。
  function gush(q) {
    const wall = traps.filter((t) => t.look === 'wall' && !t.gone).sort((a, b) => apart(a, at) - apart(b, at))[0],
      lord = foes.find((o) => o.plan.wakes === 'valve' && fighting(o) && solidFoe(o) && !warden.immune(o) && apart(o, q) < 9);
    if (wall) wall.gone = true;
    tell('gush', { id: q.id, x: q.x, z: q.z, wall: !!wall, lord: lord?.id ?? null });
    if (lord && lord.state !== 'stagger') stumble(lord, 1.2, 'blown');
  }
  // 貼著熔岩站會燙傷，關了總閥也一樣。只會剩一口氣，不會燒死。
  function scorchBank(dt) {
    hero.singe = max(0, (hero.singe ?? 0) - dt);
    if (hero.dead || safe(at) || !inHeat(at) || lavaGap(at) > sear.reach) return;
    const share = sear.share * (hero.cloak ? sear.cloak : 1);
    hero.scald += share;
    hero.hp = max(1, hero.hp - hero.max * share * dt);
    if (!hero.singe) tell('sear', {});
    hero.singe = 9;
  }
  // 熱浪和噴氣。總閥關上以後都停了。
  function stepKiln(dt) {
    hero.salve = max(0, hero.salve - dt);
    hero.toss = max(0, hero.toss - dt);
    hero.mirror = max(0, hero.mirror - dt);
    hero.scald = 0;
    scorchBank(dt);
    kiln.shelter = null;
    kiln.near = !kiln.shut && inCanyon(at, 34);
    if (kiln.shut || hero.dead) return;
    if (inHeat(at) && !safe(at)) {
      const share = hero.cloak ? 0 : hero.salve > 0 ? salve.share : 1;
      hero.scald += heat.bare * share;
      // 熱浪會把人逼到只剩一口氣，不會直接燒死。
      if (share) hero.hp = max(1, hero.hp - hero.max * heat.bare * share * dt);
    }
    // 走遠就從頭開始數，回來時總有一段完整的安靜時間。
    if (!kiln.near) return void Object.assign(kiln, { phase: 'calm', left: vent.calm });
    kiln.left -= dt;
    kiln.shelter = shelter(at);
    if (kiln.left <= 0) {
      const [phase, left, sound] = { calm: ['warn', vent.warn, 'hiss'], warn: ['blow', kiln.eased ? vent.eased : vent.blow, 'vent'], blow: ['calm', vent.calm, 'lull'] }[kiln.phase];
      Object.assign(kiln, { phase, left, next: 0.25 });
      tell(sound, { time: left });
    }
    if (kiln.phase !== 'blow' || !inCanyon(at) || kiln.shelter) return;
    // 蒸汽往城的方向推，頂著走很慢。
    tug(downwind, vent.shove * dt);
    if ((kiln.next -= dt) > 0) return;
    kiln.next = vent.every;
    const amount = max(1, round(hero.max * (kiln.eased ? vent.easedDmg : vent.dmg) * scorch()));
    hero.hp = max(0, hero.hp - amount);
    hero.guard = false;
    if (!hero.act || !['held', 'stun', 'dodge'].includes(hero.act.kind)) begin('hurt', { dur: 0.2, graze: true });
    tell('hurt', { id: 'vent', amount, from: { x: at.x - sin(downwind) * 4, z: at.z - cos(downwind) * 4 }, heavy: !hero.cloak, big: false, fling: false, hot: true, graze: true });
    if (!hero.hp) perish();
  }

  // ---- 鳴鉚嶺 ----
  // 礦晶每十五秒一起響。沒有護腕也沒塞耳栓就會暈一下。
  function stepRail(dt) {
    hero.plugs = max(0, hero.plugs - dt);
    rail.near = !rail.still && !rail.riding && !hero.dead && inRing(at);
    if (!rail.near) return void Object.assign(rail, { phase: 'calm', left: ring.every - ring.warn });
    if ((rail.left -= dt) > 0) return;
    if (rail.phase === 'calm') {
      Object.assign(rail, { phase: 'warn', left: ring.warn });
      return void tell('toll', { time: ring.warn });
    }
    Object.assign(rail, { phase: 'calm', left: ring.every - ring.warn });
    const deaf = hero.bracers || hero.plugs > 0;
    tell('resonate', { deaf });
    if (deaf) return;
    if (roll() < ill.power('tea')) return void tell('shrug', { ailment: 'ringing' });
    hero.guard = false;
    begin('stun', { dur: ring.stun });
    ill.apply('ringing');
    ill.apply('bleed');
  }
  // 車上挨飛釘。扶著車斗，不會被打下去，也不會死在半路。
  function jolt(share) {
    const amount = max(1, round(hero.max * share));
    hero.hp = max(1, hero.hp - amount);
    tell('hurt', { id: 'spike', amount, from: { x: at.x, z: at.z }, heavy: false, big: false, fling: false, hot: false, graze: true });
  }
  // ---- 淺藍花海 ----
  // 冷晶囊離了籠子就不穩。鴉羽正在打架又離得近，就把它吸過去。pure 是被小鈴穩住的那一顆。
  function release(q, pure) {
    const lord = foes.find((o) => o.kind === 'gallows' && fighting(o) && apart(o, q) < (pure ? mend.reach : orb.reach)),
      trap = { kind: 'orb', id: `${q.id}-orb${roll()}`, from: q.id, x: q.x, z: q.z, start: { x: q.x, z: q.z }, lord: lord?.id ?? null, pure, level: q.level, t: 0, fuse: lord ? orb.draw : orb.fuse, area: resolveArea({ x: q.x, z: q.z, ...q.plan.orb.area }), dmg: q.plan.orb.dmg, gives: q.plan.orb.gives };
    traps.push(trap);
    tell('orb', { trap });
  }
  function swallow(t, q) {
    t.gone = true;
    if (!alive(q)) return;
    if (t.pure) {
      // 太冷了，爐火當場澆滅。
      Object.assign(q, { fury: 0, dim: orb.chill, numb: orb.chill, pure: true });
      tell('quench', { id: q.id, by: t.from });
      if (q.state !== 'stagger') stumble(q, 1.2, 'quenched');
      return;
    }
    q.hp = min(q.max, q.hp + round(q.max * orb.heal));
    if (q.numb > 0) return;
    q.fury = orb.fury;
    q.furor = orb.rage;
    tell('overload', { id: q.id, time: orb.rage });
  }
  // 聽過小鈴的雛怪躲在一旁，等鴉羽撐不住時把冷晶囊送過去。
  function temper(q, dt) {
    const lord = q.helped ? null : foes.find((o) => o.kind === 'gallows' && fighting(o) && apart(o, q) < mend.reach);
    if (!lord) return stroll(q, dt);
    q.goal = null;
    lookAt(q, headingTo(q, lord), 5, dt);
    if (apart(q, lord) < 6) walkTo(q, headingTo(lord, q), 2.6, dt);
    if (lord.hp > lord.max * orb.below || !solidFoe(lord)) return;
    q.helped = true;
    release(q, true);
  }

  // ---- 鏡堤 ----
  function stepTide(dt, input, wish) {
    const w = tide.step(dt, at, { moving: !!input.moving, sprint: !!input.sprint, home: safe(at), carried: input.carried || inKeep(at) });
    wish.pace *= w.pace;
    if (w.push) ((drag.x += w.push.x), (drag.z += w.push.z));
    for (const { type, ...e } of w.events) {
      if (type === 'swim') {
        // 一入水就把劍收回背上。
        const drawn = hero.armed;
        Object.assign(hero, { guard: false, armed: false });
        if (hero.act && !['held', 'stun', 'hurt'].includes(hero.act.kind)) hero.act = null;
        tell('swim', { ...e, drawn, fallen: tide.fallen });
      } else if (type === 'wash') {
        hero.hp = max(1, hero.hp - round(hero.max * rescue.share));
        hero.act = null;
        tell('wash', e);
      } else if (type === 'lash') {
        const trap = { kind: 'crest', id: `probe${roll()}`, from: 'probe', look: 'probe', ...e, level: probe.level, t: -probe.warn, life: probe.life, near: 0, far: probe.reach, wide: probe.wide, dmg: probe.dmg, tone: 0 };
        traps.push(trap);
        tell('crest', { trap });
      } else tell(type, e);
    }
  }
  // ---- 階硯臺 ----
  const inCrags = (p) => {
    const [x, r] = local(4, p);
    return r > 900 && region(4, x, r);
  };
  // 手一鬆，石塊就落在腳前。
  function letGo() {
    if (!quarry.held) return false;
    const o = quarry.drop({ x: at.x + sin(hero.facing) * 0.9, z: at.z + cos(hero.facing) * 0.9 });
    tell('stone', { how: 'drop', id: o.stone.id, lost: o.lost });
    return true;
  }
  function stepQuarry(dt, wish) {
    hero.pattens = max(0, hero.pattens - dt);
    hero.mired = !hero.dead && !hero.treads && inSand(at) && !safe(at);
    if (hero.mired && !hero.pattens) ill.apply('sunken');
    if (hero.pattens) wish.pace *= pattens.pace;
    if (quarry.held) wish.pace *= carry.pace;
  }
  // 陷在沙裡，翻滾只剩一半遠。
  const bogged = () => (hero.mired && !hero.pattens ? sand.dodge : 1);
  // 王冠威儀：附近的獵犬立刻撲上來，補過釉的那隻不聽。ask 只問叫不叫得動。
  function rally(q, ask) {
    const pack = foes.filter((o) => o.kind === 'hound' && alive(o) && apart(o, q) < crown.reach);
    if (ask) return pack.length > 0 && q.rallied <= 0;
    q.rallied = crown.every;
    for (const o of pack) {
      if (o.state === 'idle' || o.state === 'return') wake(o);
      Object.assign(o, { haste: crown.haste, wait: min(o.wait, 0.2) });
    }
    tell('rally', { id: q.id, pack: pack.map((o) => o.id) });
    return true;
  }
  // 補過釉的獵犬照舊巡邏。槍騎一刺出貫星突刺，牠就竄過去咬住槍桿。
  function fetch(q, dt) {
    const lord = q.helped ? null : foes.find((o) => o.kind === 'lancer' && fighting(o) && apart(o, q) < trip.reach);
    if (!lord) return stroll(q, dt);
    q.goal = null;
    const way = headingTo(q, lord),
      d = apart(q, lord),
      now = lord.move?.plan.id === 'star' && lord.t > 0.25;
    lookAt(q, way, 9, dt);
    if (!now) return d > trip.near ? walkTo(q, way, 5.2, dt) : undefined;
    if (d > lord.plan.body + 0.9) return walkTo(q, way, min(15, (d - lord.plan.body - 0.7) / dt), dt);
    q.helped = true;
    q.voice = 2.4;
    q.t = 0;
    stumble(lord, trip.hold, 'tripped');
    tell('trip', { id: lord.id, by: q.id });
  }
  // 重力場裡閃不遠。
  const heavy = () => (ill.has('gilded') ? (hero.bracers ? gravity.dodgeEased : gravity.dodge) : 1);

  // 被樹根鎖在劍刃上，動不了。
  function seize(time) {
    hero.guard = false;
    begin('held', { dur: time });
  }
  // 塔裡的過橋機關，和塔頂的守層戰。
  const raid = createCrown({ at, hero, foes, traps, tell, stumble, lookAt, headingTo, wrap, roll, might, edge, raise, drop, ill, tug, suffer });
  const spire = createSpire({ at, hero, foes, tell, suffer, stumble, fell, lookAt, headingTo, begin: launch, roll });
  const warden = createWarden({ at, hero, traps, tell, suffer, seize, drop, lookAt, headingTo, wrap, roll, tug, mirror, tide, rally, raid, stumble, rail });

  function stepHero(dt, input, wish) {
    if (hero.oil > 0 && (hero.oil = max(0, hero.oil - dt)) === 0) tell('dry');
    hero.ghost = max(0, hero.ghost - dt);
    hero.held += dt;
    ill.step(dt);
    digest();
    if (hero.dead) return;
    if (!hero.hp) {
      // 持續傷害不會致命，這裡只擋意外。
      hero.hp = 1;
    }
    if (hero.heal) {
      const h = min(dt, hero.heal.left);
      hero.hp = min(hero.max, hero.hp + hero.heal.rate * h);
      hero.heal.left -= h;
      if (hero.heal.left <= 0) hero.heal = null;
    }
    const close = foes.some(fighting);
    hero.calm = close ? 0 : hero.calm + dt;
    // 舊運料道的路面壓得結實，連續跑上兩秒就順了，也不費力。
    const smooth = stride.step(dt, { zone: zoneOf(at), at, speed: input.moving && !hero.act && !hero.armed && !quarry.held && tide.mode === 'dry' ? 4 : 0, busy: close });
    if (smooth !== hero.striding) tell('stride', { on: (hero.striding = smooth) });
    if (smooth) wish.pace *= roads.boost;
    const breath = sp.sp,
      dash = !!input.sprint && !!input.moving && !hero.act && !quarry.held;
    sp = staminaTick(sp, dt, { sprinting: dash && !(hero.merry && safe(at)) && !hero.striding, guarding: hero.guard, in_combat: close }, stats, rules);
    if (fed && sp.sp > breath) sp = { ...sp, sp: min(stats.sp_max, sp.sp + (sp.sp - breath) * meal.breath) };
    // 履帶靴重，跑起來多費一點力。
    if (dash && hero.treads && sp.sp < breath) sp = { ...sp, sp: max(0, sp.sp - (breath - sp.sp) * (treads.sprint - 1)) };
    // 走進安全區慢慢補滿。
    if (safe(at) && hero.hp < hero.max) hero.hp = min(hero.max, hero.hp + hero.max * 0.2 * dt);
    if (hero.armed && !hero.act && hero.calm > 6) {
      hero.armed = false;
      hero.guard = false;
      begin('sheathe', { dur: 0.583 });
      tell('sheathe');
    }
    const a = hero.act;
    if (!a) {
      if (hero.guard) wish.pace = 0.35;
      return;
    }
    const before = a.t;
    a.t += dt;
    if (a.kind === 'dodge') {
      const k = (t) => 1 - (1 - min(1, t / a.dur)) ** 2,
        d = DODGE.far * heavy() * bogged() * stats.roll_distance_mult * (k(a.t) - k(before));
      wish.push = { x: sin(a.way) * d, z: cos(a.way) * d };
    }
    if (a.toss) {
      const k = (t) => 1 - (1 - min(1, t / a.dur)) ** 2,
        d = a.toss * (k(a.t) - k(before));
      wish.push = { x: sin(a.way) * d, z: cos(a.way) * d };
    }
    if (a.hits) {
      // 出手前往目標踏一步，貼到劍長以內就停。
      const lead = a.kind === 'skill' ? a.plan.pre : 0,
        tail = a.hits.at(-1).at;
      if (a.t > lead && before < tail && a.stride) {
        const span = tail - lead,
          part = (min(a.t, tail) - max(before, lead)) / span,
          room = a.prey && alive(a.prey) ? max(0, apart(at, a.prey) - a.prey.plan.body - 1.05) : Infinity,
          d = min(a.stride * part, room);
        wish.push = { x: sin(hero.facing) * d, z: cos(hero.facing) * d };
      }
      if (a.kind === 'skill' && before < a.plan.pre && a.t >= a.plan.pre) tell('launch', { skill: a.plan.id, dur: a.dur - a.plan.pre });
      while (a.done < a.hits.length && a.t >= a.hits[a.done].at) {
        const h = a.hits[a.done++],
          skill = a.kind === 'skill' ? a.plan : null,
          last = a.done === a.hits.length;
        // 多段劍技在兩擊之間可以重新對準。
        if (a.prey && alive(a.prey) && a.done > 1) hero.facing = headingTo(at, a.prey);
        const struck = foes.filter((q) => alive(q) && solidFoe(q) && reaches(at, hero.facing, q, q.plan.body, a.plan.reach + (arm.traits.reach ?? 0), a.plan.half));
        tell('cut', { skill: skill?.id ?? null, index: a.index ?? a.done - 1, landed: struck.length, last });
        for (const q of struck) strike(q, { power: h.power, weak: a.plan.weak ?? 1.15, skill, last });
        sweep(a, !!skill);
        if (raid.stage === 'fight') raid.crater.slash(hero.facing, a.plan.reach + (arm.traits.reach ?? 0), a.plan.half, !!skill);
        // 普通攻擊被彈開。
        if (hero.act !== a) return;
      }
    }
    if (a.kind === 'slash' && a.t >= a.open) {
      if (a.after) return void cast(skillOf(a.after), input.facing ?? hero.facing);
      if (a.next) return void (swing((a.index + 1) % 3, input.facing ?? hero.facing) || (hero.act = null));
    }
    if (a.t < a.dur) return;
    hero.act = null;
    if (a.kind === 'coat') {
      hero.kit.oil--;
      hero.oil = coat.seconds;
      tell('coated');
      return;
    }
    if (a.kind === 'mend') return void finish(a.whom);
    if (a.kind === 'tend') return void (a.task.kind === 'crank' ? spire.wind() && tell('cranked') : raid.finish(a.task));
    if (a.kind === 'skill') {
      begin('stiff', { dur: a.stiff });
      tell('stiff', { time: a.stiff });
    } else if (a.then) a.then === 'attack' ? swing(0, input.facing ?? hero.facing) : a.then === 'coat' ? spread_oil() : cast(skillOf(a.then), input.facing ?? hero.facing);
  }

  // 刀鋒掃過地上的東西。塗了油才斷得了紅線，也才拆得掉替身的引信。
  function sweep(a, skill) {
    const { half } = a.plan,
      reach = a.plan.reach + (arm.traits.reach ?? 0);
    if (hero.oil > 0 && ill.has('bound')) {
      ill.clear(['bound']);
      hero.oil = max(0.01, hero.oil - coat.thread);
      tell('freed');
    }
    for (const t of traps) {
      if (t.gone || ['thorns', 'blaze', 'well', 'wave', 'gravity', 'crest', 'chakram', 'orb', 'wet', 'fuseline', 'blackice'].includes(t.kind) || !reaches(at, hero.facing, t, t.kind === 'net' ? t.r * 0.7 : t.kind === 'pillar' ? t.r : 0.4, reach, half)) continue;
      if (t.kind === 'stake') {
        if (t.t < t.wait) continue;
        t.wear -= skill ? 2 : 1;
        if (t.wear <= 0) t.gone = true;
        tell('clip', { trap: t, through: !!t.gone });
      } else if (t.kind === 'pillar') {
        // 枯木劍林：塗油一刀就斷，沒塗要砍幾下。
        t.wear -= hero.oil > 0 ? 3 : skill ? 2 : 1;
        if (t.wear <= 0) t.gone = true;
        tell('chop', { trap: t, through: !!t.gone });
      } else if (hero.oil > 0) {
        t.gone = true;
        hero.oil = max(0.01, hero.oil - coat.thread);
        tell(t.kind === 'net' ? 'snip' : 'defuse', { trap: t });
      } else if (t.kind === 'decoy' && t.fuse - t.t > 0.3) {
        // 沒塗油硬砍，壓簧提前彈開。
        t.t = t.fuse - 0.3;
        tell('spring', { trap: t });
      }
    }
  }

  // ---- 修木傀和幼鹿 ----
  // 帶對了東西、又沒拔劍，牠們就當你是來保養的。
  const calm = (q) => !hero.armed && ((q.kind === 'puppet' && hero.tender > 0) || (q.kind === 'fawn' && hero.cog > 0) || (q.kind === 'vialbug' && hero.honey > 0) || (q.kind === 'chick' && hero.bell > 0) || (q.kind === 'hound' && hero.glaze > 0));
  const mendable = (q) => calm(q) && q.state === 'idle' && !q.mended;
  function finish(id) {
    const q = foes.find((o) => o.id === id);
    if (!q || q.state === 'dead') return;
    Object.assign(q, { mended: true, state: 'idle', t: 0, voice: mend.voice, goal: null, rest: mend.voice + 0.6, reeled: false, pulled: false, reel: 0 });
    tell('mended', { id, kind: q.kind });
  }
  // 剪娘收線抽身時，修好的木傀順著同一條紅線把它扯回來，替身的引信也一起斷。
  function yank(q, trap) {
    const help = foes.find((o) => o.mended && !o.pulled && apart(o, q) < mend.reach);
    if (!help) return;
    help.pulled = true;
    trap.gone = true;
    Object.assign(q, { x: trap.x, z: trap.z });
    q.state = 'stagger';
    q.t = 0;
    q.hold = mend.pull;
    tell('yank', { id: q.id, by: help.id, trap });
  }
  // 修好的木傀：平時照舊遊蕩，剪娘一開打就靠過來收線。
  function assist(q, dt) {
    if (q.kind === 'fawn') return guide(q, dt);
    if (q.kind === 'vialbug') return syrup(q, dt);
    if (q.kind === 'chick') return temper(q, dt);
    if (q.kind === 'hound') return fetch(q, dt);
    const boss = foes.find((o) => o.kind === 'shears' && fighting(o) && apart(o, q) < mend.reach);
    if (!boss) return stroll(q, dt);
    q.goal = null;
    const d = apart(q, boss),
      a = headingTo(q, boss);
    lookAt(q, a, 6, dt);
    if (d > 5.5) walkTo(q, a, 3.3, dt);
    const nets = traps.filter((t) => t.kind === 'net' && !t.gone);
    if (q.reeled || !nets.length) return;
    if (!q.reel) tell('reel', { id: q.id });
    if ((q.reel += dt) < mend.reel) return;
    q.reeled = true;
    for (const t of nets) t.gone = true;
    if (ill.has('bound')) ill.clear(['bound']);
    tell('reeled', { id: q.id });
  }

  // 換好齒輪的幼鹿：鹿神開打就去卡住牠的齒盾或光束，一次。平時帶路去找藏起來的箱子。
  function guide(q, dt) {
    if (q.helped === 'sat') return;
    const stag = foes.find((o) => o.kind === 'stag' && fighting(o) && apart(o, q) < 40);
    if (stag && !q.helped) {
      const d = apart(q, stag);
      lookAt(q, headingTo(q, stag), 6, dt);
      if (d > 7) return walkTo(q, headingTo(q, stag), 5, dt);
      if (!['ratchet', 'starlight'].includes(stag.move?.plan.id) || stag.t < 0.3) return;
      q.helped = 'sat';
      stumble(stag, 2, 'jammed');
      return void tell('jam', { id: stag.id, by: q.id });
    }
    if (q.t < q.voice || q.helped) return;
    const left = apart(q, stash);
    if (left < 2.2) return;
    // 人沒跟上就停下來等。
    if (apart(q, at) > 9) return lookAt(q, headingTo(q, at), 4, dt);
    lookAt(q, headingTo(q, stash), 3, dt);
    walkTo(q, headingTo(q, stash), min(3.2, left / dt), dt);
  }

  const warlord = (q) => foes.find((o) => o.kind === 'hornet' && fighting(o) && apart(o, q) < drip.reach);
  // 餵過蜂蜜的藥罐蟲：督軍半血時照舊衝上去打針，灌進去的卻是糖漿。
  function syrup(q, dt) {
    const lord = q.helped ? null : warlord(q);
    if (!lord) return stroll(q, dt);
    q.goal = null;
    const d = apart(q, lord),
      due = lord.hp < lord.max * drip.below;
    lookAt(q, headingTo(q, lord), 6, dt);
    if (d > (due ? 1.5 : 8)) return walkTo(q, headingTo(q, lord), due ? 7 : 3.2, dt);
    if (!due) return;
    q.helped = true;
    if (lord.vials) lord.vials--;
    lord.rage = max(lord.rage, drip.clog);
    // 翅膀也被黏住，十五秒內飛不起來。
    lord.dim = drip.clog;
    tell('clog', { id: lord.id, by: q.id, left: lord.vials });
  }
  // 沒修的藥罐蟲會丟下人，跑去替半血的督軍打針。傳回 true 表示這一格在忙這件事。
  function nurse(q, dt) {
    if (q.kind !== 'vialbug' || q.spent || !['idle', 'chase', 'haul', 'drip'].includes(q.state)) return false;
    const lord = warlord(q);
    if (!lord || lord.hp >= lord.max * drip.below) return q.state === 'haul' || q.state === 'drip' ? ((q.state = 'chase'), false) : false;
    const d = apart(q, lord);
    lookAt(q, headingTo(q, lord), 8, dt);
    if (q.state !== 'drip') {
      if (q.state !== 'haul') ((q.state = 'haul'), (q.t = 0), tell('haul', { id: q.id }));
      if (d > lord.plan.body + 1) return walkTo(q, headingTo(q, lord), 6, dt), true;
      q.state = 'drip';
      q.t = 0;
      tell('drip', { id: q.id, lord: lord.id, time: drip.time });
      return true;
    }
    if (d > lord.plan.body + 1.6) walkTo(q, headingTo(q, lord), 6, dt);
    if (q.t < drip.time) return true;
    q.spent = true;
    q.state = 'chase';
    q.t = 0;
    lord.hp = min(lord.max, lord.hp + round(lord.max * drip.share));
    lord.haste = drip.haste;
    tell('dripped', { id: lord.id, by: q.id });
    return true;
  }

  // ---- 怪物 ----
  // 幼鹿站住報信，鹿神就會快步趕來。
  function summon(q) {
    const stag = foes.find((o) => o.kind === 'stag' && alive(o) && apart(o, q) < q.plan.call.reach);
    tell('called', { id: q.id, stag: stag?.id ?? null });
    if (!stag) return;
    stag.haste = 7;
    if (stag.state === 'idle' || stag.state === 'return') wake(stag);
  }
  const herald = (q) => q.plan.call && foes.some((o) => o.kind === 'stag' && o.state === 'idle' && apart(o, q) < q.plan.call.reach);
  function wake(q) {
    q.nap = false;
    q.lure = null;
    q.state = 'alert';
    q.t = 0;
    tell('alert', { id: q.id });
    // 附近的同伴跟著過來。
    for (const o of foes) if (o !== q && o.state === 'idle' && !o.plan.named && !q.plan.named && apart(o, q) < 9) ((o.state = 'alert'), (o.nap = false), (o.t = -0.35), tell('alert', { id: o.id }));
  }
  function choose(q, d) {
    const late = q.hp < q.max * 0.5,
      near = q.plan.moves.filter((m) => d >= m.from && d <= m.to && (!m.late || late) && !(m.needs === 'shield' && q.bare)),
      // 盡量不連用同一招。這個距離只剩那一招，就照樣用。
      fresh = near.filter((m) => m !== q.last),
      open = fresh.length ? fresh : near;
    let n = open.reduce((s, m) => s + m.odds, 0) * roll();
    return open.find((m) => (n -= m.odds) <= 0) ?? open.at(-1) ?? null;
  }
  function walkTo(q, a, speed, dt) {
    q.x += sin(a) * speed * dt;
    q.z += cos(a) * speed * dt;
    q.gait = speed;
  }
  function lookAt(q, a, rate, dt) {
    q.facing = wrap(q.facing + wrap(a - q.facing) * (1 - Math.exp(-rate * dt)));
  }
  // 平時在花叢裡走走停停。散在野外的照自己那一群的習性走。
  function stroll(q, dt) {
    if (!q.goal) {
      if ((q.rest -= dt) > 0) return;
      const a = roll() * 2 * PI,
        r = (q.herd?.reach ?? roam.reach) * Math.sqrt(roll());
      q.goal = { x: q.home.x + sin(a) * r, z: q.home.z + cos(a) * r };
    }
    const a = headingTo(q, q.goal),
      left = apart(q, q.goal);
    if (left < 0.2) {
      q.goal = null;
      // 巡邏的隊伍不停下來。
      q.rest = q.herd?.round > 30 ? 0 : roam.rest[0] + roll() * (roam.rest[1] - roam.rest[0]);
      return;
    }
    // 前面是石頭或樹就換個方向。
    if (q.herd && solid({ x: q.x + sin(q.facing) * 0.8, z: q.z + cos(q.facing) * 0.8 })) {
      q.goal = null;
      q.rest = 0.6;
      q.facing = wrap(q.facing + (roll() < 0.5 ? -1 : 1) * 1.9);
      return;
    }
    lookAt(q, a, 2.5, dt);
    // 還沒轉過去就先原地轉身。
    if (abs(wrap(a - q.facing)) < 0.6) walkTo(q, a, min(q.herd?.pace ?? roam.pace, left / dt), dt);
  }
  function stepFoe(q, dt) {
    // 灌了藥液，出手快兩成。
    if (q.fury && q.state === 'attack') dt *= 1 + 0.22 * q.fury;
    if (q.numb > 0 && q.state === 'attack') dt *= orb.slow;
    q.t += dt;
    if (q.fury && (q.furor -= dt) <= 0) ((q.fury = 0), tell('sober', { id: q.id }));
    q.gait = 0;
    q.slip -= dt;
    q.haste -= dt;
    q.dim -= dt;
    q.numb -= dt;
    q.wary -= dt;
    if (q.brittle > 0) q.brittle -= dt;
    q.rallied -= dt;
    // 洩壓口過一陣子又蓄滿氣。
    if (q.plan.renew && q.state === 'dead' && q.t > 20) {
      Object.assign(q, { state: 'rooted', hp: q.max });
      tell('renew', { id: q.id });
    }
    if (q.plan.inert) return;
    if (q.state === 'dead') {
      q.down += dt;
      if (!q.plan.once && q.down > (q.herd && q.plan.named ? again : respawn.after) && apart(q.home, at) > respawn.beyond) {
        raise(q);
        q.state = 'pop';
        tell('pop', { id: q.id });
      }
      return;
    }
    if (q.state === 'pop') return void (q.t > 1.2 && ((q.state = 'idle'), (q.t = 0)));
    if (q.mended) return assist(q, dt);
    if (nurse(q, dt)) return;
    // 主坦喊了換手，牠就轉過去盯著主坦。
    const prey = raid.mark(q),
      d = apart(q, prey),
      way = headingTo(q, prey),
      rim = q.plan.arena ?? arena,
      // 被叫來的鹿神追得比較遠。天坑裡沒有地方可退。
      far = apart(q, q.home) > (q.plan.crowned ? Infinity : ['stag', 'hornet', 'gallows', 'lancer'].includes(q.kind) ? leash + 24 : leash) || hero.dead || safe(at) || !near(q) || (q.plan.boss && apart(q.home, at) > rim + 14);
    if (q.plan.vials) {
      q.rage -= dt;
      // 剛跌破半血，先等餵過蜂蜜的藥罐蟲趕到。
      if (!q.cried && q.hp < q.max * 0.5) {
        q.cried = true;
        if (foes.some((o) => o.kind === 'vialbug' && o.mended && !o.helped && apart(o, q) < drip.reach)) q.rage = max(q.rage, 7);
      }
    }
    if (q.plan.boss) {
      q.rage -= dt;
      // 根還連著的時候，每三秒補一成。
      if (q.kind === 'canggu' && rooted() && q.hp < q.max && (q.feed += dt) >= feed.every) {
        q.feed = 0;
        q.hp = min(q.max, q.hp + round(q.max * feed.share));
        tell('fed', { id: q.id });
      }
      if (q.state === 'bound') {
        if (!asleep(q) && !hero.dead && apart(q.home, at) < rim * (q.plan.wakes || q.plan.crowned ? 1.15 : 0.72)) {
          q.state = 'rise';
          q.t = 0;
          q.hp = q.max;
          tell('rise', { id: q.id });
        }
        return;
      }
      if (q.state === 'rise') {
        lookAt(q, way, 1.4, dt);
        if (q.t > (q.plan.entry ?? 2.8)) ((q.state = 'chase'), (q.t = 0), (q.wait = 0.5));
        return;
      }
    }
    if (q.state === 'idle' && q.lure) {
      // 圍著空心果打轉。挨了打或時間到了才回神。
      if ((q.lure.left -= dt) <= 0) q.lure = null;
      else {
        const a = headingTo(q, q.lure);
        lookAt(q, a, 6, dt);
        if (apart(q, q.lure) > 0.9 + q.plan.body) walkTo(q, a, 3, dt);
        return;
      }
    }
    if (q.state === 'idle') {
      if (calm(q) && !q.seen) return stroll(q, dt);
      if (!hero.dead && !safe(at) && near(q) && notices(q, d)) return wake(q);
      // 睡著的不動。
      if (q.nap) return;
      return stroll(q, dt);
    }
    if (q.state === 'return') {
      const back = apart(q, q.home);
      q.hp = min(q.max, q.hp + q.max * 0.25 * dt);
      if (back < 0.3 && q.plan.boss) return void raise(q);
      if (back < 0.3) return void ((q.nap = q.dozy && q.hp === q.max), (q.state = 'idle'), (q.t = 0), (q.poise = q.plan.poise));
      const a = headingTo(q, q.home);
      lookAt(q, a, 8, dt);
      return walkTo(q, a, min(5, back / dt), dt);
    }
    if (far && q.state !== 'attack') {
      drop(q);
      q.state = 'return';
      tell('leave', { id: q.id });
      return;
    }
    if (spire.flap(q, dt, way, () => turnTaken)) return;
    if (q.state === 'alert') {
      lookAt(q, way, 8, dt);
      if (q.t <= 0.55) return;
      q.t = 0;
      q.state = 'chase';
      if (!q.called && herald(q)) {
        q.called = true;
        q.state = 'call';
        tell('call', { id: q.id, time: q.plan.call.time });
      }
      return;
    }
    if (q.state === 'call') {
      lookAt(q, way, 5, dt);
      if (q.t < q.plan.call.time) return;
      q.state = 'chase';
      q.t = 0;
      return summon(q);
    }
    if (q.state === 'stagger') return void (q.t > q.hold && ((q.state = 'chase'), (q.t = 0), (q.wait = max(q.wait, 0.35))));
    if (q.state === 'attack' && schemed(q)) {
      const done = warden.step(q, dt, way);
      if (q.state !== 'attack') return;
      // 滑過弧形的粗霜，尾鰭一歪就失去平衡。
      const skid = q.move?.plan.skids;
      if (skid && q.t > skid[0] && q.t < skid[1] && q.wary <= 0 && tide.coarseAt(q)) {
        q.wary = arc.every;
        tide.scuff(q);
        tide.regain();
        stumble(q, arc.skid, 'skid');
        return void tell('skid', { id: q.id });
      }
      q.up = warden.aloft(q);
      if (!done) return;
      q.last = q.move.plan;
      drop(q);
      q.state = 'chase';
      q.t = 0;
      // 半血以後逼得更緊。
      q.wait = (q.hp < q.max * 0.5 ? 0.45 : 0.85) + roll() * 0.6 + (q.plan.boss ? (q.plan.pause ?? 0) : 0.35);
      return;
    }
    if (q.state === 'attack') return assault(q, dt, way);
    // 追上去，輪到自己才出手。
    q.wait -= dt;
    lookAt(q, way, q.plan.swing ?? 9, dt);
    // 快倒下時再叫一次。
    if (q.plan.call && !q.cried && q.hp < q.max * q.plan.call.low && herald(q)) {
      Object.assign(q, { cried: true, state: 'call', t: 0 });
      return void tell('call', { id: q.id, time: q.plan.call.time });
    }
    const mine = q.wait <= 0 && breather <= 0 && !turnTaken;
    if (mine && schemed(q)) {
      const move = warden.choose(q, d - 0.4);
      if (move) {
        turnTaken = q.id;
        return warden.begin(q, move);
      }
    } else if (mine) {
      const move = choose(q, d);
      if (move) return launch(q, move);
    }
    const ring = turnTaken && turnTaken !== q.id ? q.plan.near + 2 : q.plan.near;
    const pace = q.plan.pace * (q.haste > 0 ? 1.4 : 1) * (1 + 0.3 * q.fury);
    if (d > ring + 0.35) walkTo(q, way, d > ring + 5 ? pace * 1.35 : pace, dt);
    else if (d < ring - 0.7) walkTo(q, way + PI, q.plan.pace * 0.55, dt);
    else walkTo(q, way + (PI / 2) * q.side, q.plan.pace * 0.32, dt);
    if (q.t > 2.6) ((q.t = 0), roll() < 0.45 && (q.side *= -1));
  }
  function launch(q, move) {
    turnTaken = q.id;
    q.state = 'attack';
    q.t = 0;
    const { x, z } = move.prey ? at : q;
    q.move = { plan: move, done: 0, area: resolveArea({ x, z, facing: q.facing, ...move.area }), locked: false, landed: false };
    tell('wind', { id: q.id, move: move.id, area: q.move.area, crush: !!move.crush, time: move.wind });
  }
  function assault(q, dt, way) {
    const { move: m } = q,
      { plan } = m,
      after = q.t - plan.wind;
    // 蓄力前段跟著人轉，最後三成鎖定方向，留給玩家閃開的時間。
    if (after < 0) {
      if (q.t < plan.wind * 0.7) {
        lookAt(q, way, plan.named ? 5 : 7, dt);
        Object.assign(m.area, plan.prey ? { x: at.x, z: at.z } : { x: q.x, z: q.z, facing: q.facing });
      }
      return;
    }
    // 從半空撲到剛才鎖定的地方。
    if (plan.prey && after - dt < plan.over) {
      const left = max(dt, plan.over - after + dt),
        k = min(1, dt / left);
      q.x += (m.area.x - q.x) * k;
      q.z += (m.area.z - q.z) * k;
    }
    if (plan.dash) {
      const k = (t) => min(1, max(0, t) / plan.over),
        d = plan.dash * (k(after) - k(after - dt)),
        // 左右折著衝，兩頭都落在原來那條線上。
        w = (plan.weave ?? 0) * (sin(k(after) * 3 * PI) - sin(k(after - dt) * 3 * PI));
      q.x += sin(q.facing) * d + cos(q.facing) * w;
      q.z += cos(q.facing) * d - sin(q.facing) * w;
      q.gait = 8;
      if (plan.jam && d > 0 && solid({ x: q.x + sin(q.facing) * 0.9, z: q.z + cos(q.facing) * 0.9 })) return stumble(q, plan.jam, 'jammed');
    }
    while (m.done < plan.hits.length && after >= plan.hits[m.done].at) {
      const h = plan.hits[m.done++];
      tell('blow', { id: q.id, move: plan.id, last: m.done === plan.hits.length });
      if (covers(m.area, at.x, at.z)) suffer(q, { ...h, crush: plan.crush });
      // 被彈反。
      if (q.move !== m) return;
      if (plan.nets && m.done === plan.hits.length)
        for (let i = 0; i < plan.nets; i++) {
          const a = q.facing + (i - (plan.nets - 1) / 2) * 0.36,
            r = 4 + 2 * (i % 2),
            net = { kind: 'net', id: q.id + '-net' + i + floor(roll() * 1e6), from: q.id, x: q.x + sin(a) * r, z: q.z + cos(a) * r, t: 0, life: 7, r: 1.25 };
          traps.push(net);
          tell('net', { trap: net });
        }
    }
    if (after < plan.hits.at(-1).at + (plan.over ?? 0.1) + plan.rest) return;
    q.last = plan;
    drop(q);
    q.state = 'chase';
    q.t = 0;
    q.wait = 0.5 + roll() * (q.plan.named ? 0.7 : 1.3);
    breather = 0.35;
  }
  function stepTraps(dt) {
    for (const t of traps) {
      t.t += dt;
      if (t.kind === 'net') {
        if (!t.gone && !hero.dead && apart(t, at) < t.r && !ill.has('bound') && hero.ghost <= 0) ill.apply('bound') && tell('snared');
        t.gone ||= t.t > t.life;
      } else if (t.kind === 'thorns') {
        // 外圈的荊棘每十五格跳一次。
        const d = apart(t, at),
          within = d >= t.inner && d <= t.outer;
        // 踏沙靴的鋼履帶把荊棘直接壓斷，纏不住腳。
        if (within && !hero.dead && !hero.treads) ill.apply('thorned');
        if (t.t >= (t.ticks + 1) * t.every) {
          t.ticks++;
          if (within) suffer(t, { dmg: t.dmg, just: -1 });
        }
        t.gone ||= t.t > t.life;
      } else if (t.kind === 'blaze') {
        const on = !hero.dead && hero.ghost <= 0 && covers(t.area, at.x, at.z) && !(t.inner && apart(t, at) < t.inner);
        t.next -= dt;
        if (on && t.next <= 0) {
          t.next = t.every;
          suffer({ ...t, id: t.from, facing: hero.facing }, { dmg: t.dmg, just: -1, crush: true, hot: t.hot, graze: true, gives: t.gives, amber: t.amber });
        }
        t.gone ||= t.t > t.life;
      } else if (t.kind === 'well') {
        const d = apart(t, at);
        if (d < t.r && !hero.dead) {
          if (d > 0.4 && hero.ghost <= 0) tug(headingTo(at, t), t.pull * dt);
          ill.apply('drawn');
        }
        if (t.t >= t.life) {
          t.gone = true;
          tell('collapse', { trap: t });
          if (d < t.r) suffer({ ...t, id: t.from }, { dmg: t.dmg, just: -1 });
        }
      } else if (t.kind === 'pillar' || t.kind === 'stake') {
        // 站著的枯木和鋼釘擋路，見 block()。
      } else if (t.kind === 'wave') {
        const reach = (s) => t.near + (t.far - t.near) * min(1, s / t.life),
          d = apart(t, at);
        if (!t.done && d > reach(t.t - dt) - 0.4 && d <= reach(t.t) + 0.4) {
          t.done = true;
          // 貼地的沙浪從岩臺底下過去。
          if (t.low && ledgeAt(...local(4, at))) tell('spared', { trap: t });
          // 站在隆起的白晶上，震波從腳下過去。
          else if (foes.find((q) => q.id === t.from)?.plan.crowned && raid.crater.clears(t, 'wave')) tell('overstep', { trap: t });
          else suffer({ ...t, id: t.from }, { dmg: t.dmg, just: -1, quake: t.quake });
        }
        t.gone ||= t.t > t.life;
      } else if (t.kind === 'crest') {
        // 水刃掃到腳下的那一刻才算。
        const reach = (s) => t.near + (t.far - t.near) * min(1, max(0, s) / t.life),
          dx = at.x - t.x,
          dz = at.z - t.z,
          along = dx * sin(t.facing) + dz * cos(t.facing);
        if (t.t > 0 && !t.done && along > reach(t.t - dt) - 0.35 && along <= reach(t.t) + 0.35 && abs(dx * cos(t.facing) - dz * sin(t.facing)) < t.wide) {
          t.done = true;
          t.line || t.look === 'silver' || t.look === 'abyss' ? rent(t) : suffer({ ...t, x: t.x, z: t.z, id: t.from }, { dmg: t.dmg, just: -1, graze: !t.tall, fling: t.tall });
        }
        t.gone ||= t.t > t.life;
      } else if (t.kind === 'chakram') {
        const [a, b, c] = t.points,
          ease = (k) => 1 - (1 - min(1, max(0, k))) ** 2,
          u = t.t < t.out + t.hang ? ease(t.t / t.out) : min(1, (t.t - t.out - t.hang) / t.back) ** 1.6,
          [from, to] = t.t < t.out + t.hang ? [a, b] : [b, c];
        if (!t.frozen) Object.assign(t, { x: from.x + (to.x - from.x) * u, z: from.z + (to.z - from.z) * u });
        const d = apart(t, at);
        if (!t.frozen && !hero.dead) {
          if (d < t.reach && d > 0.5 && hero.ghost <= 0) tug(headingTo(at, t), t.pull * dt);
          if (t.t >= t.next) {
            t.next += t.every;
            if (d < t.r) suffer({ ...t, id: t.from }, { dmg: t.dmg, just: -1, graze: true });
          }
        }
        t.gone ||= t.t > t.life + 0.6;
      } else if (t.kind === 'orb') {
        const lord = t.lord && foes.find((q) => q.id === t.lord);
        if (lord) {
          const k = min(1, t.t / t.fuse) ** 2;
          Object.assign(t, { x: t.start.x + (lord.x - t.start.x) * k, z: t.start.z + (lord.z - t.start.z) * k });
          if (t.t >= t.fuse) swallow(t, lord);
        } else if (t.t >= t.fuse) {
          t.gone = true;
          tell('rupture', { trap: t });
          if (covers(t.area, at.x, at.z)) suffer(t, { dmg: t.dmg, just: -1, gives: t.gives });
        }
      } else if (t.kind === 'wet') {
        if (!hero.dead && covers(t.area, at.x, at.z)) ill.apply('waterlogged');
        t.gone ||= t.t > t.life;
      } else if (t.kind === 'blackice') {
        // 踩上去的頭目腳下一滑。越滑越穩，第三次就乾了。
        const q = foes.find((o) => o.plan.crowned && fighting(o) && solidFoe(o) && o.state !== 'stagger' && apart(o, t) < t.r + o.plan.body * 0.6);
        if (q && !t.used) {
          t.used = t.gone = true;
          const time = [1.5, 0.8][slips++] ?? 0;
          if (time) stumble(q, time, 'skid');
          tell('iced', { id: q.id, time });
        }
        t.gone ||= t.t > t.life;
      } else if (t.kind === 'gravity') {
        if (!hero.dead && apart(t, at) < t.r) ill.apply('gilded');
        t.gone ||= t.t > t.life;
      } else if (!t.gone && t.t >= t.fuse) {
        t.gone = true;
        if (t.kind === 'fuseline') {
          tell('ignite', { trap: t });
          if (covers(t.area, at.x, at.z)) suffer({ ...t, id: t.from }, { dmg: t.dmg, just: -1, flame: true, gives: 'scorched' });
          continue;
        }
        tell('burst', { trap: t });
        if (covers(t.area, at.x, at.z)) suffer(t, { dmg: t.dmg, crush: true });
      }
    }
    for (let i = traps.length; i--; ) if (traps[i].gone) tell('clear', { trap: traps.splice(i, 1)[0] });
  }
  // 圓廳裡的劍氣掃到人。翼片擋得住一道，金行的那一道擋不住。
  function rent(t) {
    const from = { ...t, id: t.from },
      shard = t.line !== 'metal' && !t.tall && raid.cover(t);
    if (shard) return void raid.chip(shard, 6);
    if (t.tall) raid.topple({ x: t.x, z: t.z, facing: t.facing, length: t.far, width: t.wide * 2 });
    if (t.weak || !t.line) return void suffer(from, { dmg: t.dmg, just: -1, graze: !t.tall, fling: t.tall, crush: t.tall });
    const q = foes.find((o) => o.id === t.from),
      r = suffer(from, { dmg: t.dmg, just: t.line === 'wood' && hero.oil > 0 ? 8 / 60 : -1, firm: true, crush: t.crush, fling: t.line === 'earth', quake: t.line === 'earth' ? 1 : undefined, gives: t.line === 'water' ? 'waterlogged' : undefined });
    if (t.line !== 'wood' || !q || q.state === 'dead') return;
    if (r === 'hurt' || r === 'guard') {
      q.hp = min(q.max, q.hp + round(q.max * 0.035));
      tell('siphon', { id: q.id, share: q.hp / q.max });
    } else if (r === 'parry') {
      // 劍上抹了油，斬斷寄生的紅線。貼得夠近，收招還會多拖一會兒。
      if (apart(q, at) <= 4 + q.plan.body && q.move) q.move.total += 12 / 60;
      tell('severed', { id: q.id });
    }
  }
  // 潑一袋水，腳前結出一片黑冰。沒有踏潮靴就只是一灘水。
  let slips = 0;
  function douse() {
    if (!free() || !hero.kit.water || !tide.boots) return tell('nodouse', { why: hero.kit.water ? 'boots' : 'water' }), false;
    hero.kit.water--;
    begin('drink', { dur: 0.6 });
    const trap = { kind: 'blackice', id: 'blackice' + roll(), from: 'hero', x: at.x + sin(hero.facing) * 2.2, z: at.z + cos(hero.facing) * 2.2, r: 2.25, t: 0, life: 14 };
    traps.push(trap);
    // 濕痕整條凍住，踩過去的更容易滑倒。
    for (const t of traps) if (t.kind === 'wet' && apart(t, at) < 22 && covers(t.area, trap.x, trap.z)) ((t.gone = true), (trap.r = 3.4));
    tell('blackice', { trap });
    return true;
  }
  // 怪物之間、怪物和人之間留出距離。
  function spread() {
    const live = foes.filter((q) => alive(q) && !q.plan.inert && solidFoe(q) && !q.through && !['idle', 'bound', 'rise'].includes(q.state));
    for (const q of live) {
      const others = [...live.filter((o) => o !== q).map((o) => [o, o.plan.body]), [at, 0.34]];
      for (const [o, r] of others) {
        const gap = q.plan.body + r + (o === at ? 0.15 : 0.5),
          d = apart(q, o);
        if (d >= gap || q.move?.plan.dash || (q.plan.boss && o === at)) continue;
        const a = d > 1e-3 ? headingTo(o, q) : q.home.x;
        q.x += sin(a) * (gap - d) * 0.5;
        q.z += cos(a) * (gap - d) * 0.5;
      }
    }
  }

  // 守著一層石台的走不出去。
  function pens() {
    for (const q of foes) {
      if (q.state === 'dead') continue;
      if (q.pen) confine(q);
      spire.hold(q);
      if (q.plan.crowned) raid.keep(q);
    }
  }

  // 首領、樹瘤和枯木劍林都推不動，人要繞開。
  function block(wish) {
    let x = 0,
      z = 0;
    const off = (o, r) => {
      const d = apart(o, at);
      if (d >= r) return;
      const a = d > 1e-3 ? headingTo(o, at) : 0;
      x += sin(a) * (r - d);
      z += cos(a) * (r - d);
    };
    for (const q of foes) if (q.state !== 'dead' && solidFoe(q) && !q.through && (q.plan.boss || q.kind === 'burl' || q.plan.steel)) off(q, q.plan.body + 0.3);
    // 凍住的漩流是一根實心的冰柱。
    for (const t of traps) if (t.kind === 'chakram' && t.frozen && !t.gone) off(t, 1.3);
    for (const t of traps) if ((t.kind === 'pillar' || (t.kind === 'stake' && t.t >= t.wait)) && !t.gone) off(t, t.r + 0.34);
    // 被吸過去、被風推開或頂著蒸汽。
    x += drag.x;
    z += drag.z;
    if (x || z) wish.push = { x: (wish.push?.x ?? 0) + x, z: (wish.push?.z ?? 0) + z };
  }

  return {
    hero,
    foes,
    traps,
    ill,
    get at() {
      return at;
    },
    get stats() {
      return stats;
    },
    get arm() {
      return arm;
    },
    wield,
    get stamina() {
      return { now: sp.sp, max: stats.sp_max, spent: sp.exhausted };
    },
    get engaged() {
      return foes.some(fighting);
    },
    grow,
    // 走到旁邊、沒拔劍、帶著油，這隻才修得了。
    get ailing() {
      return free() ? (foes.filter(mendable).sort((a, b) => apart(a, at) - apart(b, at)).find((q) => apart(q, at) < mend.near + 0.4) ?? null) : null;
    },
    mend(id) {
      const q = foes.find((o) => o.id === id);
      if (!q || !mendable(q) || !free() || apart(q, at) > mend.near + 0.6) return false;
      hero.facing = headingTo(at, q);
      q.goal = null;
      q.rest = 99;
      begin('mend', { dur: mend.dur, whom: id });
      tell('mending', { id });
      return true;
    },
    // 花茶。long 是木街那壺泡得久的，撐三十分鐘。
    sip(long) {
      ill.boost('tea', tea.share, tea.seconds * (long ? 2 : 1));
    },
    // big 是自己掌鍋五塊全對的那一塊特大號，撐二十五分鐘。
    eat(big) {
      ill.boost('meal', meal.share, big ? meal.big : meal.seconds);
      digest();
    },
    get rooted() {
      return rooted();
    },
    kiln,
    // 總閥關上了，蒸汽停下來，凱爾薩斯俯衝而下。
    shut() {
      if (kiln.shut) return;
      kiln.shut = true;
      tell('sealed');
    },
    rail,
    tide,
    beacons,
    quarry,
    raid,
    spire,
    // 圓廳裡要花幾秒做完的事：踢碎渣、清銅槽、插翼片、釘楔子。
    tend(task) {
      const o = task ?? raid.near();
      if (!o || !free() || apart(o, at) > 3.2) return false;
      hero.guard = false;
      hero.facing = headingTo(at, o);
      begin('tend', { dur: o.time, task: o });
      tell('tend', { kind: o.kind, id: o.id, time: o.time });
      return true;
    },
    // 斷梭客現身。已經在場就不重來。
    ambush() {
      for (const q of foes)
        if (q.plan.hunted && q.state === 'dead') {
          raise(q);
          q.state = 'pop';
          tell('pop', { id: q.id });
        }
    },
    get outlaws() {
      return foes.filter((q) => q.plan.hunted && q.state !== 'dead').length;
    },
    order: (name) => raid.order(name),
    // 抱起一塊石頭。空著手、沒在打架才行。
    haul(id) {
      if (!free() || foes.some(fighting)) return false;
      const o = quarry.lift(id);
      if (!o) return false;
      hero.armed = hero.guard = false;
      tell('stone', { how: 'lift', id });
      return true;
    },
    letGo,
    // 放進籃子，或從籃子裡拿出最上面那一塊。
    fill(id) {
      const r = quarry.held ? quarry.load(id) : free() ? quarry.unload(id) : null;
      if (!r) return false;
      if (quarry.held) hero.armed = false;
      tell('stone', { how: quarry.held ? 'take' : 'load', id: r.stone.id, bridge: id, load: r.bridge.load, need: r.bridge.need, level: r.bridge.level });
      return true;
    },
    pin(id) {
      const b = free() && quarry.pin(id);
      if (!b) return false;
      tell('pinned', { id, open: quarry.open });
      return true;
    },
    // 主楔撬起來了，底下的重刑官站起身。
    pry() {
      if (quarry.pried) return;
      quarry.pried = true;
      tell('pried');
    },
    // 推下去的鬆石砸中底下的殘兵。
    crush() {
      quarry.loose = false;
      const hit = foes.filter((q) => q.kind === 'hound' && alive(q) && apart(q, boulder.fall) < boulder.reach);
      for (const q of hit) {
        const amount = min(q.hp, round(q.max * boulder.share));
        q.hp -= amount;
        q.seen = true;
        q.nap = false;
        tell('hit', { id: q.id, amount, share: q.hp / q.max, skill: null, last: true, open: false, ping: false, heavy: true, oiled: false, dull: false, shut: false });
        if (q.hp) stumble(q, 1.6, 'crushed');
        else fell(q);
      }
      return hit.length;
    },
    jolt,
    // 巨閘被撞開。
    breach() {
      if (rail.open) return;
      rail.open = true;
      tell('breach');
    },
    // 存檔裡已經做完的部分：斷掉幾處樹瘤、首領倒了沒有。
    clear({ burls = [], warden: gone = false, pipe = false, valve = false, kael = false, gate = false, gengjun = false, serentis = false, targon = false, wedge = false, garrison = [], crowned = false } = {}) {
      if (crowned) raid.reset(true);
      kiln.eased ||= pipe;
      kiln.shut ||= valve;
      rail.open ||= gate;
      rail.still ||= gengjun;
      quarry.pried ||= wedge || targon;
      for (const q of foes) {
        // 砍過藤牆後面的樹瘤，那道牆也算開了。
        const past = burls.some((id) => q.kind === 'hedge' && id.slice(-1) > q.id.slice(-1)),
          done = (gone && q.zone === 'grove') || burls.includes(q.id) || past || (pipe && q.kind === 'pipe') || (kael && q.kind === 'kael') || (gengjun && q.kind === 'gengjun') || (serentis && q.kind === 'serentis') || (targon && q.kind === 'targon') || garrison.includes(q.id) || (crowned && q.plan.crowned);
        if (done && q.state !== 'dead') Object.assign(q, { state: 'dead', hp: 0, down: 0, t: 99 });
      }
    },
    do: (name, ...args) => commands[name]?.(...args) ?? false,
    // 腳下的方向鍵決定架勢。go 是要走的方向，沒有按時為 null。
    poseOf(go) {
      if (go === null) return EASY.still;
      const prey = aim(hero.facing, 7),
        front = prey ? headingTo(at, prey) : hero.facing,
        turn = abs(wrap(go - front));
      return turn < 0.8 ? EASY.fore : turn > 2.35 ? EASY.back : EASY.side;
    },
    // 走一格。position 是人站的地方，input 有 moving、sprint、facing。
    // 傳回要不要停下腳步、被帶著移動多少、面向哪裡，還有這一格發生的事。
    step(dt, position, input = {}) {
      at.x = position.x;
      at.y = position.y ?? 0;
      at.z = position.z;
      const wish = { hold: false, pace: 1, push: null, face: null, events: null };
      drag.x = drag.z = 0;
      stepHero(dt, input, wish);
      stepKiln(dt);
      stepRail(dt);
      stepTide(dt, input, wish);
      stepQuarry(dt, wish);
      spire.step(dt, at.y);
      raid.step(dt);
      breather -= dt;
      muster(dt);
      for (const q of foes) stepFoe(q, dt);
      stepTraps(dt);
      spread();
      pens();
      if (hero.lock) {
        const q = foes.find((o) => o.id === hero.lock);
        if (!alive(q) || apart(at, q) > (q.plan.boss ? 36 : 20) || (q.state === 'bound' && !solidFoe(q))) hero.lock = null;
      }
      const act = hero.act;
      wish.mode = tide.mode;
      wish.hold = hero.dead || (!!act && !['draw', 'sheathe', 'drink', 'coat'].includes(act.kind));
      if (act?.kind === 'drink' || act?.kind === 'coat') wish.pace *= 0.4;
      wish.pace *= ill.pace * (stats.move_mult ?? 1) * (ill.has('gilded') ? (hero.bracers ? gravity.eased : gravity.pace) : 1);
      if (act?.kind === 'dodge') wish.face = act.way;
      else if (act || hero.guard) wish.face = wish.hold || hero.guard ? hero.facing : null;
      else if (input.facing !== null && input.facing !== undefined) hero.facing = input.facing;
      if (hero.guard && hero.lock) wish.face = hero.facing = headingTo(at, foes.find((o) => o.id === hero.lock));
      if (!hero.dead) block(wish);
      wish.events = events;
      events = [];
      return wish;
    },
    // 倒下以後在城門重新開始，怪物回到原位。
    revive() {
      hero.dead = false;
      hero.act = null;
      hero.armed = false;
      hero.hp = hero.max;
      pack();
      hero.calm = 99;
      ill.clear();
      sp = { sp: stats.sp_max, delay: 0, exhausted: false, exhausted_t: 0 };
      traps.length = 0;
      turnTaken = null;
      tide.reset();
      quarry.reset();
      spire.reset();
      slips = 0;
      // 守層戰沒打完就整場重來。
      const again = !['idle', 'over'].includes(raid.stage);
      if (raid.stage !== 'over') raid.reset();
      for (const q of foes) if ((alive(q) && !q.plan.inert) || (again && q.plan.crowned)) raise(q);
    },
    // 回城補滿補給。
    supply: pack,
  };
}
export { skills };
