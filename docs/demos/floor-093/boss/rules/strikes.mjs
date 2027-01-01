// 她的劍落下的那一刻：打得到誰、對方是閃開、格擋、彈反還是被打中，各自怎麼結算。
import * as ART from './arts.mjs';
import { CFG, SAFE, SHADE } from './config.mjs';
import { say, dist, toward, target, wrap, rad, tempo, alone, boost, greed, atMost, shove, note, bounds, set } from './base.mjs';
import { party, awake, statsOf, haunted, haunt } from './crew.mjs';
import { read } from './choose.mjs';
import { burst } from './rings.mjs';
import { burden } from '../../core/oath.mjs';
import { fall, bind } from './fallen.mjs';
import { FIXED } from './player.mjs';
import { openCue } from './relay.mjs';
import { brunt } from './raid.mjs';

const { sin, cos, PI, abs, min, max } = Math;

export const parryWindow = k => CFG.moves[k].parry ?? CFG.guard.parry;

function trail(g, step) {
  // 往前踏就沿著腳步，原地揮就沿著劍尖的弧
  const b = g.boss,
    flat = step < 1,
    n = 8,
    pts = Array.from({ length: n }, (_, i) => {
      const v = i / (n - 1);
      if (flat) {
        const a = b.f + (v - 0.5) * 2.3;
        return { x: b.x + sin(a) * 2.8, z: b.z + cos(a) * 2.8 };
      }
      const d = (step + 1.4) * v,
        o = sin(v * PI) * 0.35;
      return { x: b.from.x + sin(b.f) * d + cos(b.f) * o, z: b.from.z + cos(b.f) * d - sin(b.f) * o };
    });
  if (g.path.length >= CFG.path.max) g.path.shift();
  const id = g.pathN++,
    used = new Set(g.path.map(t => t.slot));
  let slot = id % CFG.path.max;
  while (used.has(slot)) slot = (slot + 1) % CFG.path.max; // slot：畫面用的格子，還留著的軌跡不會共用
  const t = { id, slot, pts };
  g.path.push(t);
  say(g, 'trail', t);
}

export function raised(b, a) {
  const d = dist(a, b),
    m = CFG.moves.roots;
  if (d > m.reach) return false;
  const n = Math.floor(((((toward(b, a) - b.slab) / (PI / 4)) % 8) + 8) % 8);
  return (n + (d < m.ring ? 0 : 1)) % 2 === 0;
}

export function inside(g, a, tgt = target(g)) {
  // 這一擊掃不掃得到
  const b = g.boss,
    k = b.move,
    m = CFG.moves[k],
    d = dist(a, b),
    off = wrap(toward(b, a) - b.f),
    art = ART.covers(b, a);
  if (art !== null) return art;
  if (k === 'refuse' || k === 'sweep' || k === 'aurora') return d <= m.reach && abs(off) <= rad(m.half);
  if (k === 'roots') return raised(b, a);
  if (k === 'embrace') return dist(a, b.ring) <= m.reach;
  if (k === 'wing' || k === 'dash' || k === 'chop' || k === 'thrust')
    return d * cos(off) > -0.3 && d * cos(off) <= m.reach && abs(d * sin(off)) <= m.width;
  if (a !== tgt) return false;
  if (k === 'salute' || k === 'shadow' || k === 'echo') return d <= m.reach;
  return d <= (b.petal.k === 0 ? m.reach : m.chase);
}

function reply(g, p) {
  // 玩家怎麼應對
  const b = g.boss,
    k = b.move,
    D = CFG.dodge;
  if (p.safe > 0) return 'dodge';
  if (k === 'embrace') return 'hit';
  if (CFG.moves[k].solid) return p.state === 'guard' ? 'guard' : 'hit'; // 批次 2：極光斷閃不過
  // 前兆期間往對的方向閃，就離開了斬線
  if (k === 'petal') {
    if (p.dodge && p.dodge.at >= b.teleAt && SAFE[b.petal.k].includes(p.dodge.dir)) return 'dodge';
  } else if (k === 'shadow') {
    if (p.dodge && p.dodge.at >= b.teleAt + CFG.moves.shadow.dark * 0.55 && SHADE[b.veil.side].includes(p.dodge.dir))
      return 'dodge';
  } else if (p.state === 'dodge' && p.t >= D.from && p.t <= D.to) return 'dodge';
  if (p.state === 'guard' && k !== 'wing')
    return CFG.moves[k].parried &&
      p.fresh &&
      (k !== 'echo' || dist(p, b) <= CFG.moves.echo.close) &&
      g.time - p.guardAt <= parryWindow(k)
      ? 'parry'
      : 'guard';
  return 'hit';
}

export function strike(g) {
  const b = g.boss,
    k = b.move,
    m = CFG.moves[k],
    tgt = target(g),
    p0 = g.player,
    one = k === 'embrace';
  let parried = false,
    caught = false,
    soft = 1,
    got = 'avoid';
  b.guarded = b.answered = b.met = false;
  const all = tgt === g.wall ? [...party(g), tgt] : party(g);
  for (const a of one ? [tgt, ...all.filter(q => q !== tgt)] : all) {
    // 花眠之擁一次只纏一個人，原本的目標優先：兩人都被纏住就沒人能救
    if (!awake(a)) continue;
    const me = a.who === 'player',
      hit = inside(g, a, tgt); // tgt 先記下來：玩家倒下時目標會換人
    let r = !hit
      ? 'avoid'
      : me
        ? reply(g, a)
        : a.safe > 0
          ? 'dodge'
          : k === 'embrace'
            ? a === tgt && a.plan === 'hit'
              ? 'hit'
              : 'dodge'
            : a !== tgt
              ? g.rnd() < statsOf(a).slip
                ? 'hit'
                : 'guard'
              : a.plan || 'guard';
    if (one && caught && r === 'hit') r = 'dodge';
    if (a === tgt) got = r;
    if (one && r === 'hit') caught = true;
    if (me && (hit || a === tgt)) {
      const s = g.stats.moves[ART.nameOf(k)];
      s.n++;
      s[r]++;
      soft = tempo(g, 'dmg');
      read(g, r, k);
      if (k === 'petal') {
        const d = a.dodge && a.dodge.at >= b.teleAt ? a.dodge : null;
        // was、at：這時在做什麼、從她起手後第幾秒開始做的（負數是起手之前），用來分辨是來不及還是沒看到
        g.stats.petals.push({
          k: b.petal.k,
          dir: d?.dir || null,
          rt: d ? d.at - b.teleAt : null,
          r,
          was: a.state, at: g.time - a.t - b.teleAt,
        });
      }
    }
    if (r === 'avoid' || r === 'dodge') {
      if (me && hit) say(g, 'evade', { move: k });
      continue;
    }
    const lone = me ? alone(g) : false,
      dmg = (m.dmg + (k === 'echo' ? m.each * b.echo.filter(c => !c.dead).length : 0)) * CFG.boss.power[b.bar] * boost(g),
      far = k === 'echo' && dist(a, b) > m.close;
    const lead = me && (p0.state === 'guard' || p0.guardAt >= b.teleAt) ? g.time - p0.guardAt : null; // 比落下早了幾秒按格擋
    if (lead !== null && m.parried) g.stats.timing.push({ move: k, by: -lead, r });
    if (r === 'parry') {
      parried = parried || a === tgt;
      shove(g, a, CFG.guard.parryKnock * (lone ? CFG.guard.lone : 1));
      if (me) {
        g.switchT = CFG.switch.window;
        b.answered = true;
        b.clean++;
        if (m.then) a.flow = g.time + 1;
      }
      note(g, 'parry', { who: a.who, x: a.x, z: a.z, move: k, lone });
      if (!me) openCue(g, a);
      continue;
    }
    const full = (me ? burden(g, dmg) * soft : dmg) * (r === 'guard' ? (k === 'wing' ? 0.3 : m.guard) : greed(a)),
      real = me ? min(full, atMost(g, a)) : full;
    a.hp -= real;
    if (me && r === 'guard') b.guarded = true;
    // 她的目標擋住了這一劍：劍會彈回去（core/rebound.mjs），只給畫面用
    if (a === tgt && r === 'guard') b.met = true;
    if (r === 'guard') {
      shove(g, a, (m.then ? 0.5 : CFG.guard.knock) * (lone ? CFG.guard.lone : 1));
      if (me && a.hp > 0) g.switchT = CFG.switch.window;
      if (me && m.then) a.flow = g.time + 1;
      note(g, 'guard', {
        who: a.who, x: a.x, z: a.z, move: k, dmg: real,
        lone,
        lead: m.parried ? lead : null,
        fresh: g.player.fresh,
        far,
      });
    } else {
      const was = a.state;
      if (me) g.stats.caught[was] = (g.stats.caught[was] || 0) + 1;
      shove(g, a, m.knock);
      a.state = 'stun';
      a.t = 0;
      const info = {
        was,
        lead: m.parried ? lead : null,
        at: g.time, who: a.who, x: a.x, z: a.z, move: k, dmg: real,
        k: b.petal?.k,
        dir: a.dodge && a.dodge.at >= b.teleAt ? a.dodge.dir : null,
        side: b.veil?.side,
      };
      if (me) {
        g.stats.lastHit = info;
        g.buf = null;
      }
      note(g, 'hit', info);
    }
    if (a.hp <= 0) fall(g, a);
    else if (k === 'embrace') bind(g, a);
  }
  brunt(g, k, got);
  // 往前踏：橫斬停在原距離，其餘追到目標面前
  const d = dist(b, tgt),
    step =
      k === 'wing' || k === 'refuse' || k === 'sweep' || k === 'aurora' || k === 'roots' || k === 'embrace'
        ? 0
        : k === 'dash'
          ? min(m.reach, d + m.past)
          : k === 'petal' && b.petal.k === 0
            ? max(0, min(1, d - 3.4))
            : max(0, min(5, d - CFG.boss.near));
  b.from = { x: b.x, z: b.z };
  b.goal = m.shape ? ART.goalOf(b, tgt) : { x: b.x + sin(b.f) * step, z: b.z + cos(b.f) * step };
  b.air = 0;
  if (g.over || b.state === 'root' || FIXED.includes(b.state)) return;
  if (k === 'embrace') burst(g, b.ring);
  bounds(b.goal);
  set(b, 'strike', k === 'dash' || ART.swift(k) ? 0.28 : m.then ? 0.16 : 0.2);
  b.parried = parried;
  say(g, 'strike', { move: k, echo: k === 'echo' ? b.echo.map(c => ({ ...c })) : null }); // echo：出劍當下的分身。同一次 step 裡血條可能接著被打空，b.echo 就清掉了
  if (CFG.path.by.includes(k)) trail(g, m.shape ? dist(b.from, b.goal) : step);
  if (haunted(g, k)) haunt(g, k);
}
