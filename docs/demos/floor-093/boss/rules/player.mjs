// 玩家：按鍵怎麼變成動作（press／release／steer）、每一步怎麼走、攻擊、劍技、閃避、格擋，以及 Switch。
// 攻擊時自己跑向誰、救人，在 seek.mjs。
import { SCENES, say2 } from './finale.mjs';
import { awake, tanker, partner, held, canUse, crew, startUse, stepBrew, stepUse } from './crew.mjs';
import { CFG } from './config.mjs';
import { say, set, dist, toward, bounds, go, push, pivot, wrap } from './base.mjs';
import { keeps } from '../../core/oath.mjs';
import { opened, usable } from './choose.mjs';
import { ringLive } from './rings.mjs';
import { swing, sweep, NORMAL } from './harm.mjs';
import { aidOf, needs, rescueOf, runFor, saving, stepSeek } from './seek.mjs';
import { mark, moved } from '../../core/seek.mjs';
import { floating } from './airborne.mjs';
import { dueArt, spent } from './last-arts.mjs';
import { cueing, handIn, handOut, rush } from './relay.mjs';
export { aidOf, rescueOf, saving };

const { max, min, hypot, sin, cos, PI } = Math;

export const FIXED = ['intro', 'pause', ...SCENES],
  open12 = b => b.state === 'finale' && b.fin.phase === 'gap' && b.fin.n < 12; // 批次 2：十三劍的空檔可以換人。開場、換血條：她停在原地，不能 Switch。主根浮起時可以（boss.md §4），倒數照走
export const canSwitch = g =>
  cueing(g) || // 隊友剛彈開她：可以接回來
  (!g.over &&
    (open12(g.boss) || !FIXED.includes(g.boss.state)) &&
    g.boss.state !== 'art' && // 連擊中不能換人
    g.boss.state !== 'claim' && // 她舉手要單挑：換人會打斷她，隊友就不會被帶走
    awake(g.player) &&
    !tanker(g) &&
    g.cooldown <= 0 &&
    !!partner(g) &&
    (g.switchT > 0 || open12(g.boss) || ['dim', 'root'].includes(g.boss.state) || skillDone(g.player)));
export const skillDone = p => p.state === 'skill' && p.landed > 0 && p.hitN === CFG.skills[p.skill].hits.length; // 劍技打完的硬直：規範寫明這時喊 Switch

/* ---------- 玩家輸入 ---------- */
export function press(g, key, dir) {
  if (g.over) return;
  // 換一件事做：不再跑，也不再救
  if (!['attack', 'skill', 'aid'].includes(key)) g.player.seek = g.player.save = null;
  if (key === 'switch') return doSwitch(g);
  const p = g.player;
  // 亮圈的時候按哪一招劍技，就用那一招衝回去，遠近都一樣（層主 2026-12-28：要能自己選）。只按 Switch 是沿用上一招
  if (key === 'skill' && cueing(g)) return handIn(g, dir);
  if (key === 'guard') {
    g.input.guard = true;
    if (p.state === 'guard' && g.time < (p.flow ?? 0)) return void Object.assign(p, { t: 0, fresh: true, guardAt: g.time }); // 批次 3：連斬途中，不必放下劍就能再彈下一劍
    const h = g.stats.lastHit,
      by = h ? g.time - h.at : 9; // 被打中後才按：記下慢了多少
    if (by < 0.4 && CFG.moves[h.move].parried && !h.late) {
      h.late = by;
      g.stats.timing.push({ move: h.move, by });
      say(g, 'late', { by });
    }
  }
  if (held(p)) return; // 被纏住或睡著時不收招式，免得醒來才放出
  if (floating(p) && key !== 'guard') return; // 浮在半空：只能舉劍
  if (key === 'dodge' && p.state === 'dodge' && p.t < CFG.dodge.redirect) return;
  if (key === 'potion' || key === 'crystal') {
    if (!canUse(g, key)) return void say2(g, 'cannot', { k: key, none: g.items[key] <= 0 });
  }
  if (key === 'aid' && !rescueOf(g)) {
    const m = crew(g).find(a => held(a) && a.sealed);
    if (m) say2(g, 'rootSealed', { x: m.x, z: m.z });
    return;
  }
  // 救人按得早也算：收完招就去
  g.buf = { key, dir, t: key === 'aid' ? CFG.aid.wait : CFG.player.buffer };
}

export function release(g, key) {
  if (key === 'guard') g.input.guard = false;
}

export function steer(g, dir) {
  // 閃避剛開始時改方向
  const p = g.player;
  if (g.buf?.key === 'dodge')
    g.buf.dir = dir; // 閃避還在排隊（同一幀，或等攻擊起手結束）
  else if (p.state === 'dodge' && p.t < CFG.dodge.redirect && p.dodge) p.dodge.dir = dir;
}

function doSwitch(g) {
  const b = g.boss,
    a = tanker(g) || partner(g);
  if (!a) return;
  if (cueing(g)) return handIn(g, g.lastSkill ?? CFG.relay.in.plain);
  if (a.tank && awake(g.player)) {
    if (a.tankT > 0) {
      a.tankT = 0;
      say(g, 'switchBack');
    }
    return;
  }
  if (!canSwitch(g)) return;
  const just = g.switchT > CFG.switch.window - CFG.relay.just;
  Object.assign(a, { tank: true, tankT: CFG.switch.hold, dashing: true });
  g.switchT = 0;
  g.stats.switches++;
  b.target = a.who;
  b.bored = 0;
  b.queue = [];
  b.chain = 0;
  // 隊友接下一組四劍
  if (b.state === 'finale') {
    a.tankT = 99;
    b.fin.relief = b.fin.n + 4;
    return say(g, 'switch');
  }
  if (keeps(g, 'crowd')) say2(g, 'oathMind', { id: 'crowd' }); // 立誓：提醒她現在的對手是隊友
  if (b.state === 'root') return say(g, 'switch');
  const m = CFG.moves[b.move],
    // 打完連擊才換人：她本來還要多久才站得穩，照樣給足
    left = b.state === 'stagger' || spent(b) ? b.dur - b.t : b.state === 'strike' && b.parried ? opened(g, m.parried) : 0,
    going = b.state === 'strike' && !b.parried && m.dim; // 剛彈反就換人：該有的破綻照給。會轉暗的招讓它出完，照常接光環轉暗
  b.ringStop = true;
  for (const r of b.rings)
    // 花眠之擁被打斷：沒收網的圈全部取消
    if (ringLive(r)) {
      r.off = true;
      r.t = 0;
    }
  // 收招走到第幾秒被接手：只給畫面用，見 last-arts.mjs 的 stepSpent
  b.relay = b.state === 'recover' && spent(b) ? { id: b.teleId, t: b.t } : null;
  if (b.state !== 'dim' && !going) set(b, 'stagger', max(CFG.switch.stun, left));
  say(g, 'switch');
  // 她正衝過去的時候沒有破綻，隊友照原本的走過去
  if (!going) handOut(g, a, just, k => !dueArt(g) && usable(g, k));
}

/* ---------- 玩家 ---------- */
// 攻擊或劍技用來救人：轉向隊友、在劍落下之前踏到他面前，砍的是樹根（swing 會先砍 p.aid）
function stepAid(g, p, dt) {
  const m = p.aid,
    skill = p.state === 'skill' ? CFG.skills[p.skill] : null,
    blow = skill ? skill.hits[p.hitN] : p.hitDone ? null : [CFG.attack.combo[p.combo].hit, CFG.attack.combo[p.combo].dmg];
  p.f = toward(p, m);
  if (!blow) return bounds(p);
  const left = dist(p, m) - CFG.aid.stop;
  if (left > 0 && p.t >= (skill?.from ?? 0))
    go(p, p.f, min(left, (left * dt) / max(blow[0] - p.t, dt), CFG.aid.step * (skill?.leap ? 1.6 : 1) * dt));
  bounds(p);
  if (p.t < blow[0]) return;
  if (skill) {
    p.hitN++;
    say(g, 'skillHit', { id: p.skill, n: p.hitN, last: p.hitN === skill.hits.length });
    if (swing(g, p, blow[1] * NORMAL, p.skill)) p.landed++;
  } else {
    p.hitDone = true;
    swing(g, p, blow[1]);
  }
}

function start(g, p, key, dir) {
  // 救人：記下是誰，之後和攻擊走同一條路，一劍接一劍砍到他醒（層主 2026-12-24）
  if (key === 'aid') {
    const m = rescueOf(g);
    if (!m) return;
    p.save = { who: m.who, t: 0, ...mark(g) };
    key = 'attack';
  }
  p.gain = 1;
  p.dash = null;
  if (key === 'skill') g.lastSkill = dir;
  p.aid = key === 'attack' || key === 'skill' ? aidOf(g) : null;
  // 這一劍砍的是樹根：只給畫面用，劍往低處砍（core/poses.mjs 的 stoop）。砍斷之後 aid 會清掉，這個記號留到這一劍收完
  p.roots = !!p.aid || g.boss.state === 'root';
  p.seek = runFor(g, key, dir);
  if (p.seek) {
    p.state = 'free';
    return;
  }
  if (key === 'attack') {
    p.combo = p.comboT > 0 ? (p.combo + 1) % CFG.attack.combo.length : 0;
    // stopped：這一劍在第幾秒被擋下（畫面記的，core/rebound.mjs 用），每次出劍重新算
    Object.assign(p, { state: 'attack', t: 0, hitDone: false, busy: 0, stopped: null });
    say(g, 'swing', { combo: p.combo });
  } else if (key === 'dodge') {
    // way：起步時往世界的哪個方向。她從身邊衝過去時照這個走，不會衝到一半左右相反
    const way = toward(pivot(g.boss), p) + ({ right: PI / 2, left: -PI / 2, fwd: PI }[dir] ?? 0);
    Object.assign(p, { state: 'dodge', t: 0, dodge: { dir: dir || 'back', at: g.time, way } });
    say(g, 'dodge');
  } else if (key === 'skill') {
    Object.assign(p, { state: 'skill', t: 0, skill: dir, hitN: 0, landed: 0, busy: 0, stopped: null });
    g.stats.skills[dir].n++;
    say(g, 'skill', { id: dir });
  } else if (key === 'guard') {
    Object.assign(p, {
      state: 'guard', t: 0,
      fresh: g.time < (p.flow ?? 0) || g.time - p.guardEnd > CFG.guard.rearm,
      guardAt: g.time,
    });
  } else if (key === 'potion' || key === 'crystal') startUse(g, p, key);
}
const ready = (p, key) =>
  p.state === 'free'
    ? key !== 'dodge' || p.rest <= 0
    : p.state === 'guard'
      ? ['attack', 'skill', 'aid', 'potion', 'crystal'].includes(key) || (key === 'dodge' && p.rest <= 0)
      : p.state === 'use'
        ? key === 'dodge' || (key === 'guard' && p.used)
        : p.state === 'attack'
          ? key === 'attack'
            ? p.t >= CFG.attack.combo[p.combo].t
            : key === 'dodge' || p.hitDone
          : false; // 普通攻擊揮到一半就能閃，不用等打到（那一劍就不算）

export function stepPlayer(g, dt) {
  const p = g.player,
    b = g.boss,
    C = CFG.player;
  p.t += dt;
  p.safe = max(0, p.safe - dt);
  p.rest = max(0, p.rest - dt);
  p.comboT = max(0, p.comboT - dt);
  p.busy += dt;
  if (held(p)) return;
  stepBrew(g, dt);
  if (p.state === 'use') stepUse(g, p);
  if (tanker(g))
    p.hp = min(p.max, p.hp + dt * (p.busy > 0.8 ? CFG.switch.heal : CFG.switch.healBusy) * (g.keen ? CFG.boss.heat.rest : 1));
  push(p, dt);
  if (p.state === 'stun' && p.t >= C.stun) p.state = 'free';
  if (p.state === 'dodge' && p.t >= CFG.dodge.t) {
    p.state = 'free';
    p.rest = CFG.dodge.rest;
  }
  if (p.state === 'skill' && p.t >= CFG.skills[p.skill].t) {
    p.state = 'free';
    say(g, 'skillEnd');
  }
  if (p.state === 'guard' && !g.input.guard && p.t >= CFG.guard.hold) {
    p.state = 'free';
    p.guardEnd = g.time;
  }
  if (p.state === 'attack' && p.t >= CFG.attack.combo[p.combo].t && g.buf?.key !== 'attack') {
    p.state = 'free';
    p.comboT = 0.25;
  }
  if (g.buf) {
    if (ready(p, g.buf.key)) {
      if (p.state === 'attack') p.comboT = 0.25;
      if (p.state === 'guard') p.guardEnd = g.time;
      start(g, p, g.buf.key, g.buf.dir);
      g.buf = null;
    } else if ((g.buf.t -= dt) <= 0) g.buf = null;
  }
  if (p.state === 'free' && g.input.guard && !g.buf) start(g, p, 'guard');
  if (p.save && (!saving(g) || (p.save.t += dt) > CFG.aid.most || moved(g, p.save))) p.save = p.seek = null;
  // 還沒醒就接著砍，不用一直按
  if (p.state === 'free' && p.save && !p.seek && !g.buf) start(g, p, 'attack');

  if (p.aid && !needs(p.aid)) p.aid = null;
  if (p.seek) {
    const s = p.seek,
      at = stepSeek(g, p, dt);
    if (at === 'run') return void sweep(g, p, 0, CFG.path.width);
    if (at === 'there') {
      p.seek = null;
      start(g, p, s.key, s.dir);
    }
  }
  if (p.aid && ['attack', 'skill'].includes(p.state)) return stepAid(g, p, dt);
  if (p.state !== 'skill') p.dash = null;
  if (rush(g, p, dt)) return; // 接棒：衝回她面前的途中

  // 以團長為圓心移動：左右是繞圈，前後是遠近
  const o = pivot(b);
  let r = max(dist(p, o), 0.01),
    a = toward(o, p),
    { x, y } = g.input;
  const n = hypot(x, y);
  if (n > 1) {
    x /= n;
    y /= n;
  }
  const k = floating(p)
    ? 0
    : p.state === 'free'
      ? 1
      : p.state === 'guard' || p.state === 'use'
        ? C.guardMove
        : p.state === 'attack'
          ? C.attackMove
          : 0;
  const fast = (g.input.run || g.boss.state === 'crack') && p.state === 'free' ? C.run : 1;
  // 姿勢用：正在往前跑
  p.fast = fast > 1 && y > 0.4;
  a += (x * C.side * fast * k * dt) / max(r, 1);
  r -= y * (y > 0 ? C.fwd * fast : C.back) * k * dt;
  if (p.state === 'dodge') {
    const v = (CFG.dodge.dist / CFG.dodge.t) * 1.5 * (1 - (p.t / CFG.dodge.t) * 0.67),
      d = p.dodge.dir;
    if (d === 'left' || d === 'right') a += ((d === 'right' ? 1 : -1) * v * dt) / max(r, 1);
    else r += (d === 'fwd' ? -1 : 1) * v * dt;
    if (p.dodge.slip) a += (p.dodge.slip * CFG.relay.slip * v * dt) / max(r, 1); // 交棒：往斜後方讓開
  }
  const still = b.state === 'root'; // 斬她的主根時不往前衝
  if (p.state === 'skill') {
    const k = CFG.skills[p.skill],
      next = k.hits[p.hitN];
    if (next && !still) {
      if (k.leap) {
        if (p.t > k.from) r = min(r, max(1.7, r - (k.leap / (next[0] - k.from)) * dt));
      } else if (r < CFG.attack.lungeFrom) r = min(r, max(1.6, r - (k.step / (next[0] - (k.hits[p.hitN - 1]?.[0] ?? 0))) * dt));
    }
    if (next && p.t >= next[0]) {
      p.hitN++;
      p.x = o.x + sin(a) * r;
      p.z = o.z + cos(a) * r;
      say(g, 'skillHit', { id: p.skill, n: p.hitN, last: p.hitN === k.hits.length });
      if (swing(g, p, next[1] * NORMAL * (p.gain ?? 1), p.skill)) p.landed++;
    }
  }
  if (p.state === 'attack') {
    const c = CFG.attack.combo[p.combo];
    if (!p.hitDone && !still && r > 1.6 && r < CFG.attack.lungeFrom) r = max(1.6, r - (CFG.attack.lunge * dt) / c.hit);
    if (!p.hitDone && p.t >= c.hit) {
      p.hitDone = true;
      swing(g, p, c.dmg);
    }
  }
  if (b.state === 'strike' && b.move === 'dash') {
    // 她正從身邊衝過，前後左右一瞬間相反：這一下照畫面的方向走（face 是畫面上的「往前」，鏡頭給的）。
    // 沒有鏡頭時（Node 測試）當作鏡頭還看著她衝過來的方向
    const v = p.state === 'dodge' ? CFG.dodge.dist / CFG.dodge.t : 0,
      f = g.input.face ?? b.f + PI,
      sx = (g.input.face === undefined ? x : (g.input.sx ?? 0)) * C.side * fast * k,
      sy = (g.input.face === undefined ? y : (g.input.sy ?? 0)) * C.back * k;
    p.x += (sin(f) * sy - cos(f) * sx + (v ? sin(p.dodge.way) * v : 0)) * dt;
    p.z += (cos(f) * sy + sin(f) * sx + (v ? cos(p.dodge.way) * v : 0)) * dt;
    p.f = toward(p, b);
    return bounds(p);
  }
  r = max(CFG.player.near, r);
  p.x = o.x + sin(a) * r;
  p.z = o.z + cos(a) * r;
  p.f = wrap(a + PI);
  bounds(p);
}
