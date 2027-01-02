// 首領和鹿神的出招。照 root-plan.js、kiln-plan.js 的時間表逐拍發生，傷害、彈反和失衡仍由 duel.js 結算。
import { covers, resolveArea } from '../../shared/ground-warn/ground-warn-core.js';
import { treads } from './quarry-plan.js';
import { court } from './rail-plan.js';
import { inLane } from './side-plan.js';

const { sin, cos, hypot, abs, min, max, PI, floor: floorOf } = Math;

// tools 由 duel.js 提供。tug 把人往某個方向帶，mirror 是用斗篷格開光束。
// raid 是圓廳守層戰的進程，牠盯著誰由它決定，傷害仍只看玩家站在哪裡。
export function createWarden({ at, hero, traps, tell, suffer, seize, drop, lookAt, headingTo, wrap, roll, tug, mirror, tide, rally, raid, stumble, rail }) {
  const mark = (q) => raid?.mark(q) ?? at,
    span = (q) => hypot(q.x - mark(q).x, q.z - mark(q).z);
  const place = (q, a, b = {}) => {
    const { ahead = 0, ...shape } = a;
    // 弦線橫過場地，離圓心 off 公尺。hunt 以人為中心，斜著攔過去。其餘從自己腳下往前。
    if (b.chord) {
      const { off, turn } = b.chord;
      return resolveArea({ x: q.home.x + cos(turn) * off - (sin(turn) * a.length) / 2, z: q.home.z - sin(turn) * off - (cos(turn) * a.length) / 2, facing: turn, ...shape });
    }
    if (b.hunt !== undefined) {
      const turn = headingTo(q, at) + b.hunt;
      return resolveArea({ x: at.x - (sin(turn) * a.length) / 2, z: at.z - (cos(turn) * a.length) / 2, facing: turn, ...shape });
    }
    // 以人為中心，起手期間一路跟著。
    if (b.prey) return resolveArea({ x: mark(q).x, z: mark(q).z, facing: q.facing, ...shape });
    if (b.home) return resolveArea({ ...q.home, facing: 0, ...shape });
    if (b.back) return resolveArea({ x: q.x, z: q.z, facing: q.facing + PI, ...shape, length: q.move.slid ?? a.length });
    return resolveArea({ x: q.x + sin(q.facing) * ahead, z: q.z + cos(q.facing) * ahead, facing: q.facing, ...shape });
  };
  // 依距離挑一招。半血以後大招優先，時間到了再放一次。
  function choose(q, d) {
    if (q.plan.mind) return raid.mind(q, d);
    const moves = q.plan.moves,
      end = moves.find((m) => m.last);
    // 督軍的藥瓶全被堵死，就沒有東西可以灌。
    if (end && q.hp < q.max * 0.5 && q.rage <= 0 && (!end.needs || q[end.needs] > 0)) return end;
    // 專治繞背的招，人在背後時更常用。身邊沒有獵犬可叫，或剛叫過，就不叫。
    const past = abs(wrap(headingTo(q, mark(q)) - q.facing)) > 1.9,
      odds = (m) => m.odds * (past ? (m.behind ?? 1) : 1),
      open = moves.filter((m) => m.odds && !(m.rally && !rally(q, true)) && d >= m.from && d <= m.to && m !== q.last && !(m.light && q.dim > 0) && !(m.wings && q.dim > 0) && !(m.cool && !raid.poised(m.id)));
    let n = open.reduce((s, m) => s + odds(m), 0) * roll();
    return open.find((m) => (n -= odds(m)) <= 0) ?? open.at(-1) ?? null;
  }
  // skip 是接招時略過的起手。
  function begin(q, plan, skip = 0) {
    q.state = 'attack';
    q.t = skip - (plan.lead ?? 0);
    q.move = { plan, done: 0, areas: new Map(), total: plan.total, seized: false };
    q.through = false;
    if (plan.last) q.rage = plan.every;
    if (q.plan.crowned) {
      raid.spend(q, plan);
      // 越到後面收得越快。
      if (q.turned && plan.late) q.move.total -= plan.late;
    }
    tell('begin', { id: q.id, move: plan.id, name: plan.name, crush: !!plan.crush, last: !!plan.last });
  }
  const strip12 = { length: 12, width: 2.2 };
  // ---- 圓廳的三個形態 ----
  function forms() {
    // 一劍。打在自己腳邊、打在人身上，或打在整片羽幕裡。
    function cut(q, b) {
      const m = q.move,
        cell = m.areas.get('cross')?.area ?? m.cell;
      let area;
      if (b.of) area = m.areas.get(b.of)?.area;
      else if (b.prey) {
        const to = mark(q),
          k = min(1, b.leash / (hypot(to.x - cell.x, to.z - cell.z) || 1)),
          p = { x: cell.x + (to.x - cell.x) * k, z: cell.z + (to.z - cell.z) * k },
          // 東、西、南、北輪著來。
          a = [PI / 2, -PI / 2, 0, PI][b.side];
        area = resolveArea({ ...p, facing: 0, ...b.area });
        Object.assign(q, { x: p.x + sin(a) * 1.9, z: p.z + cos(a) * 1.9, facing: a + PI });
      } else area = place(q, b.area);
      if (!area) return;
      tell('slice', { id: q.id, area, tone: b.tone ?? 0, side: b.side ?? null, flurry: !!b.flurry, facing: q.facing });
      raid.smite(area, b.dmg);
      if (!covers(area, at.x, at.z)) return;
      const r = suffer(b.flurry ? { ...q, x: at.x + sin(b.tone * 2.4), z: at.z + cos(b.tone * 2.4) } : q, { dmg: b.dmg, just: b.just ?? -1, firm: true, graze: !b.tally, big: false });
      if (!b.tally || r !== 'parry') return;
      m.tally = (m.tally ?? 0) + 1;
      if (m.tally === 4) (tell('foursome', { id: q.id }), stumble(q, 1.4 * (hero.bracers ? 1.15 : 1), 'parried'));
    }
    return {
      cut,
      strain: (q, b) => tell('strain', { id: q.id, time: b.time }),
      tremble: (q) => tell('tremble', { id: q.id }),
      // 拖過一圈，圈上燒著。中間不燙。
      scorch(q, b) {
        const area = resolveArea({ x: q.x, z: q.z, facing: 0, radius: b.ring[1], halfAngle: PI }),
          trap = { kind: 'blaze', id: `${q.id}-scorch${roll()}`, from: q.id, look: 'ring', area, x: q.x, z: q.z, inner: b.ring[0], level: q.level, t: 0, life: b.life, every: b.every, next: 0.3, dmg: b.dmg, hot: true, gives: 'scorched' };
        traps.push(trap);
        tell('blaze', { trap });
      },
      glide(q, b) {
        const { area } = q.move.areas.get(b.key);
        q.move.areas.delete(b.key);
        q.facing = area.facing;
        q.move.slid = b.far;
        q.move.slip = { t: q.t, over: b.over };
        q.through = true;
        tell('smash', { id: q.id, key: b.key, move: 'pirouette', area, blade: false, tone: null, quiet: true });
        tell('glide', { id: q.id, time: b.over });
      },
      pivot(q, b) {
        q.facing = headingTo(q, mark(q)) + 0.3 * b.side;
        const shape = { length: 9, width: 3 },
          area = place(q, shape);
        q.move.areas.set(b.next, { area, shape, beat: { home: true }, due: q.t + b.time, fixed: true });
        if (b.grit && raid.grit) {
          q.move.stall = (raid.grit * 4) / 60 + 0.12;
          tell('grit', { id: q.id, x: q.x, z: q.z });
          if (b.side < 0) raid.grit = 0;
        }
        tell('omen', { id: q.id, key: b.next, area, time: b.time + max(0, q.move.stall ?? 0), crush: false, thread: false });
        tell('pivot', { id: q.id });
      },
      shades(q, b) {
        q.move.cell = { x: q.x, z: q.z };
        tell('shades', { id: q.id, x: q.x, z: q.z, time: b.time });
      },
      veil(q, b) {
        q.move.chase = { key: b.key, speed: 3.1 };
        tell('veil', { id: q.id, key: b.key });
      },
      hue: (q, b) => tell('hue', { id: q.id, line: b.line, n: b.n, cut: raid.cut(b.line) }),
      array: (q, b) => tell('array', { id: q.id, time: b.time }),
      toll: (q, b) => tell('tone', { id: q.id, hz: b.hz, n: b.n }),
      // 一道劍氣。那條線被釘住，就只剩一層薄薄的刀鋒。
      rend(q, b) {
        const { area } = q.move.areas.get(b.key),
          weak = raid.cut(b.line),
          wide = (b.line === 'earth' ? 2.4 : 1.25) * (weak ? 0.55 : 1),
          trap = { kind: 'crest', id: `${q.id}-rend${roll()}`, from: q.id, x: q.x, z: q.z, facing: q.facing, level: q.level, t: 0, life: b.over, near: 1.2, far: 22, wide, dmg: b.dmg * (weak ? 0.3 : 1), tone: 0, line: b.line, weak, crush: b.crush && !weak, look: 'rend' };
        if (b.end) (q.move.areas.delete(b.key), tell('smash', { id: q.id, key: b.key, move: 'fivefold', area, blade: false, quiet: true }));
        traps.push(trap);
        tell('crest', { trap });
        if (weak) return;
        // 水的那一道留下濕痕，火的那一道慢一拍才炸開。
        if (b.line === 'water') {
          const wet = { kind: 'wet', id: `${q.id}-wet${roll()}`, from: q.id, x: q.x, z: q.z, area: resolveArea({ x: q.x, z: q.z, facing: q.facing, length: 20, width: 2.6 }), t: 0, life: 6, level: q.level };
          traps.push(wet);
          tell('wet', { trap: wet });
        }
        if (b.line === 'fire') {
          const fuse = { kind: 'fuseline', id: `${q.id}-fuse${roll()}`, from: q.id, x: q.x, z: q.z, facing: q.facing, area: resolveArea({ x: q.x, z: q.z, facing: q.facing, length: 20, width: 2.6 }), t: -b.over * 0.6, fuse: 20 / 60, dmg: 0.075, level: q.level };
          traps.push(fuse);
          tell('fuseline', { trap: fuse });
        }
      },
      // 一輪刃雨。單數是白刃，雙數是黑刃，一輪落在腳下，一輪落在前面。
      bolts(q, b) {
        const m = q.move,
          to = mark(q),
          old = (m.trail ??= { x: to.x, z: to.z }),
          k = b.n % 2 ? 2.6 : 0,
          spot = resolveArea({ x: to.x + (to.x - old.x) * k, z: to.z + (to.z - old.z) * k, radius: 1.15 });
        m.trail = { x: to.x, z: to.z };
        const white = b.n % 2 === 0,
          last = m.rain,
          shard = raid.cover(q);
        m.rain = spot;
        tell('bolts', { id: q.id, n: b.n, white, x: spot.x, z: spot.z, blocked: shard?.id ?? null });
        // 這一輪落在上一格瞄準的地方。
        if (!last) return;
        raid.smite(last, b.dmg * 2);
        if (!covers(last, at.x, at.z)) return;
        if (shard) return raid.chip(shard, 1);
        const r = suffer(q, { dmg: b.dmg, just: -1, graze: true });
        if (r !== 'hurt') return;
        if (white) return raid.brand();
        q.hp = min(q.max, q.hp + Math.round(q.max * 0.012));
        tell('siphon', { id: q.id, share: q.hp / q.max });
      },
    };
  }
  const acts = {
    warn(q, b) {
      if (b.face) q.facing = headingTo(q, at);
      const area = place(q, b.area, b);
      q.move.areas.set(b.key, { area, shape: b.area, beat: b, due: b.at + b.time });
      tell('omen', { id: q.id, key: b.key, area, time: b.time / (1 + 0.22 * (q.fury ?? 0)), crush: !!b.crush, thread: !!b.chord });
    },
    glint: (q) => tell('glint', { id: q.id, move: q.move.plan.id }),
    cry: (q) => tell('roar', { id: q.id }),
    blow(q, b) {
      const m = q.move,
        { area } = m.areas.get(b.key);
      if (!b.keep) m.areas.delete(b.key);
      tell('smash', { id: q.id, key: b.key, move: m.plan.id, area, blade: !!b.blade, tone: b.tone, thread: !!b.thread, flame: !!b.flame, stamp: !!b.stamp, quake: !!b.quake });
      // 落地的衝擊把附近的浮冰震碎。
      if (b.breaks) tell('shatter', { x: area.x, z: area.z, floes: tide.shatter({ x: area.x, z: area.z, radius: b.breaks }) });
      if (q.plan.crowned) {
        raid.smite(area, b.dmg, b.near);
        if (b.slag) raid.splash(area);
        if (b.crush) raid.topple(area);
        raid.crater.impact(q, area, b);
        // 裂開的地方還燒著。
        if (b.pyre) acts.blaze(q, { area: strip12, look: 'slag', life: 2.2, every: 0.6, dmg: 0.014, hot: true });
        // 身上帶著白刃的印記，這一刀連印記一起引爆。
        if (b.marks && raid.marks > 0) ((b = { ...b, dmg: b.dmg + 0.012 * raid.marks }), (raid.marks = 0), tell('brandburst', { x: at.x, z: at.z }));
      }
      if (!covers(area, at.x, at.z) || (b.near && hypot(at.x - area.x, at.z - area.z) < b.near)) return;
      // 腳下的白晶隆起來了，貼地的一擊搆不到。
      if (q.plan.crowned && !b.final && raid.crater.clears(area, 'blow')) return tell('overstep', { id: q.id });
      if (b.ray && mirror(q, b)) return;
      const r = suffer(q, { dmg: b.dmg, fling: b.fling, gives: q.fury >= 1 && b.blade ? 'scorched' : b.gives, crush: b.crush, just: b.ray ? -1 : (b.just ?? (b.blade ? q.plan.just : -1)), firm: b.firm ?? m.plan.firm, final: b.final, big: b.big ?? b.blade, stun: b.stun, graze: b.graze, flame: b.flame, quake: b.quake });
      if (b.breaks && r === 'hurt' && tide.fall()) tell('plunged');
      // 抓住以後先絞兩下，再整個挑飛。
      if (r === 'hurt' && b.seize && hero.hp) {
        m.seized = { ...b.seize, t: 0, done: 0 };
        m.total = b.seize.total;
        seize(b.seize.hold + 8 / 60);
        tell('seize', { id: q.id });
      }
    },
    thorns(q, b) {
      const trap = { kind: 'thorns', id: q.id + '-thorns' + roll(), from: q.id, x: q.x, z: q.z, level: q.level, t: 0, life: b.life, every: b.every, ticks: 0, inner: b.inner, outer: b.outer, dmg: b.dmg };
      traps.push(trap);
      tell('thorns', { trap });
    },
    pillars(q, b) {
      for (let k = 0; k < b.count; k++) {
        const a = q.facing + b.turn + ((k + 0.5) * 2 * PI) / b.count,
          trap = { kind: 'pillar', id: `${q.id}-pillar${b.radius}-${k}-${roll()}`, from: q.id, x: q.x + sin(a) * b.radius, z: q.z + cos(a) * b.radius, r: 0.72, blast: 2.2, t: 0, wear: 3, turn: a + k };
        traps.push(trap);
        tell('pillar', { trap });
      }
      tell('erupt', { id: q.id, radius: b.radius, x: q.x, z: q.z });
    },
    // ---- 凱爾薩斯 ----
    // 閃身突進，從人身上穿過去。不出場地。
    slip(q, b) {
      const rim = (q.plan.arena ?? 1e4) - 3,
        dx = q.x - q.home.x,
        dz = q.z - q.home.z,
        dot = dx * sin(q.facing) + dz * cos(q.facing),
        room = Math.sqrt(max(0, dot * dot + rim * rim - dx * dx - dz * dz)) - dot;
      q.move.slid = min(b.far, max(3, room));
      q.move.slip = { t: q.t, over: b.over };
      q.through = true;
      tell('slip', { id: q.id, x: q.x, z: q.z, facing: q.facing, far: q.move.slid, time: b.over });
    },
    flare: (q) => tell('flare', { id: q.id }),
    fling: (q, b) => tell('fling', { id: q.id, area: q.move.areas.get(b.key).area }),
    vanish(q) {
      q.x = q.home.x;
      q.z = q.home.z;
      tell('vanish', { id: q.id });
    },
    streak: (q, b) => tell('streak', { id: q.id, area: place(q, { length: 50, width: 1.6 }, b), time: b.over }),
    plunge: (q) => tell('plunge', { id: q.id }),
    // 八條殘焰一起炸開。站在線與線之間就沒事。
    threads(q, b) {
      const lines = q.move.plan.beats.filter((o) => o.do === 'streak').map((o) => place(q, { length: 50, width: b.half * 2 }, o));
      tell('threads', { id: q.id, lines });
      if (lines.some((area) => covers(area, at.x, at.z))) suffer(q, { dmg: b.dmg, just: -1, flame: true, gives: 'scorched' });
    },
    // 地上留下的火、熱縫和星軌裂隙。
    blaze(q, b) {
      const m = q.move,
        from = b.of ? m.areas.get(b.of).area : place(q, b.area),
        area = b.width ? { ...from, width: b.width } : from;
      if (b.of) m.areas.delete(b.of);
      const trap = { kind: 'blaze', id: `${q.id}-blaze${roll()}`, from: q.id, look: b.look, area, x: from.x, z: from.z, level: q.level, t: 0, life: b.life, every: b.every, next: 0.35, dmg: b.dmg, hot: b.hot, gives: b.gives };
      traps.push(trap);
      tell('blaze', { trap });
    },
    // ---- 鹿神 ----
    // 地上的星盤往裡拉，時間到就炸開。
    well(q, b) {
      const trap = { kind: 'well', id: `${q.id}-well${roll()}`, from: q.id, x: at.x, z: at.z, level: q.level, t: 0, life: b.time, r: b.radius, pull: b.pull, dmg: b.dmg };
      traps.push(trap);
      tell('well', { trap });
    },
    brace: (q) => tell('brace', { id: q.id }),
    // ---- 督軍和庚鈞 ----
    hum: (q) => tell('hum', { id: q.id }),
    charge: (q) => tell('charge', { id: q.id, move: q.move.plan.id }),
    // 藥瓶灌進盔甲：兩瓶是全力，一瓶減半，也撐不久。
    infuse(q) {
      q.fury = q.vials > 1 ? 1 : 0.5;
      q.furor = q.vials > 1 ? 1e9 : 20;
      tell('infuse', { id: q.id, vials: q.vials });
      q.vials = 0;
    },
    ringing: (q) => tell('ringing', { id: q.id }),
    shutter: (q) => tell('shutter', { id: q.id }),
    // 礦刺一波接一波往外冒。站在哪一圈，就在哪一刻閃。
    ore(q, b) {
      const { area } = q.move.areas.get(b.key),
        d = hypot(at.x - area.x, at.z - area.z);
      if (b.end) q.move.areas.delete(b.key);
      tell('ore', { id: q.id, key: b.key, area, near: b.near, far: b.far, tone: b.tone, end: !!b.end, look: b.look });
      if (d >= b.near && d < b.far && covers(area, at.x, at.z)) suffer(q, { dmg: b.dmg, just: -1, graze: b.tone > 0 });
    },
    // 背刺射出去，釘在扇形裡。釘子擋路，砍得斷。
    volley(q, b) {
      const { area } = q.move.areas.get(b.key),
        stakes = [];
      for (let k = 0; k < b.count; k++) {
        // 五行三列錯開，間隔不一，中間留得出縫。
        const row = k % 5,
          a = area.facing + ((row - 2 + (roll() - 0.5) * 0.7) / 2.5) * area.halfAngle,
          r = b.near + ((floorOf(k / 5) + 0.2 + 0.6 * roll()) / 3) * (area.radius - b.near - 0.6),
          trap = { kind: 'stake', id: `${q.id}-stake${k}-${roll()}`, from: q.id, x: area.x + sin(a) * r, z: area.z + cos(a) * r, r: 0.3, t: 0, wear: 2, turn: a, wait: b.time * (0.6 + 0.4 * roll()), number: k };
        // 台地邊插了紅旗，那一圈不落釘子。
        if (rail?.flagged && inLane(trap, q.home, court.radius)) continue;
        traps.push(trap);
        stakes.push(trap);
      }
      tell('volley', { id: q.id, stakes, time: b.time });
    },
    // 罡風引爆還立著的釘子。砍掉身邊幾根，就有一塊站得住的地方。
    gale(q, b) {
      const { area } = q.move.areas.get(b.key),
        mine = traps.filter((t) => t.kind === 'stake' && t.from === q.id && !t.gone);
      q.move.areas.delete(b.key);
      tell('gale', { id: q.id, key: b.key, area, stakes: mine });
      for (const t of mine) t.gone = t.blown = true;
      if (covers(area, at.x, at.z) && mine.some((t) => hypot(t.x - at.x, t.z - at.z) <= b.near)) suffer(q, { dmg: b.dmg, just: -1, crush: true });
    },
    soar: (q) => tell('soar', { id: q.id }),
    meteor(q) {
      q.x = q.home.x;
      q.z = q.home.z;
      tell('meteor', { id: q.id });
    },
    flash: (q) => tell('flash', { id: q.id }),
    hush: (q) => tell('hush5', { id: q.id }),
    // 一圈波往外推。掃到腳下的那一刻閃開或格擋。
    wave(q, b) {
      const { x, z } = b.own ? q : q.home,
        trap = { kind: 'wave', id: `${q.id}-wave${roll()}`, from: q.id, x, z, quake: b.quake, look: b.look ?? (b.own ? 'water' : 'gold'), low: !!b.low, level: q.level, t: 0, life: b.time, near: b.from, far: b.to, dmg: b.dmg };
      traps.push(trap);
      tell('wave', { trap });
    },
    gravity(q, b) {
      const trap = { kind: 'gravity', id: `${q.id}-gravity${roll()}`, from: q.id, x: q.home.x, z: q.home.z, level: q.level, t: 0, life: b.time, r: b.radius };
      traps.push(trap);
      tell('gravity', { trap });
    },
    // ---- 塞壬提斯 ----
    // 離手的水刃。它自己往前飛，和人的動作、頓幀都無關。
    crest(q, b) {
      for (const turn of b.turns) {
        const trap = { kind: 'crest', id: `${q.id}-crest${roll()}`, from: q.id, x: q.x, z: q.z, facing: q.facing + turn, level: q.level, t: 0, life: b.over, near: b.near ?? 1.2, far: b.far, wide: b.wide, dmg: b.dmg, tone: b.tone, tall: !!b.tall, look: b.look };
        traps.push(trap);
        tell('crest', { trap });
      }
    },
    // 旋身往後躍開，不出場地。
    leap(q, b) {
      const x = q.x - sin(q.facing) * b.far - q.home.x,
        z = q.z - cos(q.facing) * b.far - q.home.z;
      q.move.slid = hypot(x, z) > q.plan.arena - 2 ? 0 : -b.far;
      q.move.slip = { t: q.t, over: b.over };
      q.through = true;
      tell('leap', { id: q.id, time: b.over });
    },
    // 戟脫手飛出去，在遠處停一下，再飛向本體的新位置。
    chakram(q, b) {
      const { area } = q.move.areas.get(b.key),
        a = area.facing,
        rim = q.plan.arena - 3,
        inside = (p) => {
          const x = p.x - q.home.x,
            z = p.z - q.home.z,
            k = min(1, rim / (hypot(x, z) || 1));
          return { x: q.home.x + x * k, z: q.home.z + z * k };
        },
        far = inside({ x: q.x + sin(a) * b.far, z: q.z + cos(a) * b.far }),
        way = a + (roll() < 0.5 ? -1 : 1) * (1.5 + roll() * 0.7),
        next = inside({ x: at.x + sin(way) * 8, z: at.z + cos(way) * 8 }),
        trap = { kind: 'chakram', id: `${q.id}-chakram${roll()}`, from: q.id, x: q.x, z: q.z, points: [{ x: q.x, z: q.z }, far, next], level: q.level, t: 0, life: b.out + b.hang + b.back + 0.1, out: b.out, hang: b.hang, back: b.back, r: b.r, reach: b.reach, pull: b.pull, every: b.every, next: b.every, dmg: b.dmg, frozen: false };
      q.move.areas.delete(b.key);
      q.move.wheel = trap;
      traps.push(trap);
      tell('chakram', { id: q.id, key: b.key, trap });
    },
    mirage(q) {
      const { wheel } = q.move,
        [a, b, c] = wheel.points;
      tell('mirage', { id: q.id, x: q.x, z: q.z });
      Object.assign(q, { x: c.x, z: c.z });
      // 回程要塌下來的水路，先畫出來。
      [[a, b], [b, c]].forEach(([u, v], i) => {
        const area = resolveArea({ x: u.x, z: u.z, facing: headingTo(u, v), length: max(1, hypot(v.x - u.x, v.z - u.z)), width: 2.9 });
        q.move.areas.set('trail' + i, { area, shape: null, beat: { home: true } });
        tell('omen', { id: q.id, key: 'trail' + i, area, time: 32 / 60, crush: false, thread: false });
      });
    },
    appear(q) {
      q.facing = headingTo(q, at);
      tell('appear', { id: q.id, x: q.x, z: q.z });
    },
    // 接戟的一刻整條水路往內塌。躲在凍起來的冰柱旁邊就沒事。
    implode(q, b) {
      const { wheel, areas } = q.move,
        lines = [0, 1].map((i) => areas.get('trail' + i).area),
        shield = wheel.frozen && hypot(wheel.x - at.x, wheel.z - at.z) < 3.4;
      lines.forEach((_, i) => areas.delete('trail' + i));
      wheel.gone = true;
      tell('implode', { id: q.id, lines, shield, pillar: wheel.frozen ? wheel : null });
      if (wheel.frozen) tide.regain();
      if (!shield && lines.some((area) => covers(area, at.x, at.z))) suffer(q, { dmg: b.dmg, just: -1, fling: true, big: true });
    },
    // ---- 塔爾貢 ----
    scrape: (q, b) => tell('scrape', { id: q.id, time: b.time }),
    resound: (q) => tell('resound', { id: q.id }),
    steam: (q, b) => tell('steam', { id: q.id, time: b.time }),
    sink(q, b) {
      const { area } = q.move.areas.get(b.key);
      q.move.areas.delete(b.key);
      tell('sink', { id: q.id, key: b.key, area, time: b.time });
    },
    ...forms(),
    // ---- 槍騎 ----
    rally: (q) => rally(q),
    dive(q, b) {
      const { area } = q.move.areas.get(b.key);
      Object.assign(q, { x: area.x, z: area.z });
      tell('dive', { id: q.id, x: q.x, z: q.z, time: b.over, move: q.move.plan.id });
    },
    drizzle: (q) => tell('drizzle', { id: q.id, time: 50 / 60 }),
    detonate(q, b) {
      const mine = traps.filter((t) => t.kind === 'pillar' && !t.gone),
        near = mine.some((t) => hypot(t.x - at.x, t.z - at.z) <= b.radius);
      for (const t of mine) ((t.gone = true), (t.blown = true));
      tell('detonate', { id: q.id, count: mine.length, x: q.x, z: q.z });
      if (near) suffer(q, { dmg: b.dmg, just: -1 });
    },
  };
  return {
    choose,
    begin,
    // 現在是不是破綻。
    open(q) {
      const o = q.move?.plan.open;
      return (!!o && !q.move.seized && q.t >= o[0] && q.t <= o[1]) || q.move?.stall > 0;
    },
    // 飛在半空或離開視線時砍不到。
    aloft(q) {
      const p = q.move?.plan;
      return !!p && [p.aloft, p.gone].some((s) => s && q.t >= s[0] && q.t <= s[1]);
    },
    // 霸體：這段時間削不動架勢。
    solid(q) {
      const s = q.move?.plan.solid;
      return !!s && q.t >= s[0] && q.t <= s[1];
    },
    frail: (q) => !!q.move?.plan.frail && q.t >= q.move.plan.frail[0] && q.t <= q.move.plan.frail[1],
    immune: (q) => q.state === 'rise' || (!!q.move?.plan.immune && q.t < q.move.plan.immune),
    // 出招的一格。傳回 true 表示這一招做完了。
    step(q, dt, way) {
      const m = q.move,
        { plan } = m,
        before = q.t - dt;
      // 碎渣卡進腳下的滾輪，折返的時候頓住。
      if (m.stall > 0) {
        m.stall -= dt;
        q.t -= dt;
        return false;
      }
      // 羽幕跟著人飄，只是比人跑得慢。
      if (m.chase) {
        const { area } = m.areas.get(m.chase.key) ?? {};
        if (!area) m.chase = null;
        else {
          const to = mark(q),
            d = hypot(to.x - area.x, to.z - area.z),
            go = min(d, m.chase.speed * dt),
            a = headingTo(area, to);
          Object.assign(area, { x: area.x + sin(a) * go, z: area.z + cos(a) * go });
          Object.assign(q, { x: area.x, z: area.z });
          tell('shift', { id: q.id, key: m.chase.key, area });
        }
      }
      if (q.t < plan.turn || (plan.track && q.t < plan.track[0])) {
        lookAt(q, way, q.t >= plan.turn ? plan.track[1] : (q.plan.swing ?? (plan.last ? 3 : 4.6)), dt);
        for (const [key, o] of m.areas) {
          if (o.beat.chord || o.beat.home || o.fixed || (o.beat.prey && q.t >= (o.beat.hold ?? plan.turn))) continue;
          Object.assign(o.area, place(q, o.shape, o.beat));
          tell('shift', { id: q.id, key, area: o.area });
        }
      }
      if (plan.lunge) {
        const { from, to, far } = plan.lunge,
          k = (t) => min(1, max(0, (t - from) / (to - from))),
          // 不衝進人的身體裡。
          d = min(far * (k(q.t) - k(before)), max(0, span(q) - q.plan.body - 0.5));
        q.x += sin(q.facing) * d;
        q.z += cos(q.facing) * d;
        if (d > 0) q.gait = 8;
      }
      if (m.slip) {
        const { t, over } = m.slip,
          k = (now) => min(1, max(0, (now - t) / over)),
          d = m.slid * (k(q.t) - k(before));
        q.x += sin(q.facing) * d;
        q.z += cos(q.facing) * d;
        if (q.t > t + over) ((m.slip = null), (q.through = false));
      }
      // 把人往身邊帶，或用翅膀的風推開。
      const g = plan.pull;
      const off = hypot(q.x - at.x, q.z - at.z);
      if (g && q.t >= g.from && q.t < g.to && off < g.reach && off > q.plan.body + 0.9) tug(headingTo(at, q), g.speed * dt * (hero.treads ? (g.sand ? (g.still ? 0 : treads.pull) : ['kael', 'serentis'].includes(q.kind) && g.speed > 0 ? 0.4 : 1) : 1));
      while (q.move === m && m.done < plan.beats.length && q.t >= plan.beats[m.done].at) {
        const b = plan.beats[m.done++];
        acts[b.do](q, b);
      }
      // 被彈反或打斷。
      if (q.move !== m) return false;
      if (m.seized) {
        const s = m.seized;
        s.t += dt;
        if (s.done < s.ticks && s.t >= ((s.done + 1) * s.hold) / (s.ticks + 0.5)) {
          s.done++;
          suffer(q, { dmg: s.dmg, just: -1, pin: true });
        } else if (s.done === s.ticks && s.t >= s.hold) {
          s.done++;
          suffer(q, { dmg: s.fling, just: -1, fling: true });
        }
        if (q.move !== m) return false;
      }
      // 重劈收劍前，人還貼在正前方就直接接橫掃。
      const c = plan.chain;
      if (c && (!c.late || q.hp < q.max * 0.5) && before < c.at && q.t >= c.at && span(q) < c.near + q.plan.body && abs(wrap(way - q.facing)) < 1.1) {
        const next = q.plan.moves.find((o) => o.id === c.into);
        drop(q);
        begin(q, next);
        return false;
      }
      return q.t >= m.total;
    },
    // 大招被打斷時，立著的枯木也跟著碎掉。
    clear() {
      for (const t of traps) if (['pillar', 'stake', 'chakram'].includes(t.kind) && !t.gone) t.gone = true;
    },
    headingTo,
  };
}
