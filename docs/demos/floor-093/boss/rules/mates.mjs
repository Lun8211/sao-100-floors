// 兩名隊友每一步做什麼：跟著、閃、救人、砍樹根、出劍。
import { statsOf, awake, held, lunge, lunged } from './crew.mjs';
import { note, toward, bounds, say, push, dist, go, rootAt, wrap } from './base.mjs';
import { CFG, FINALE } from './config.mjs';
import { keeps } from '../../core/oath.mjs';
import { ringLive } from './rings.mjs';
import { say2 } from './finale.mjs';
import { swing } from './harm.mjs';
import { TOOLS } from './tools.mjs';
import { stepDash } from './relay.mjs';

const { max, min, abs, sin, cos, hypot, atan2 } = Math;

/* ---------- 隊友 ---------- */
// 不要貼在玩家身上：擋住視線，就看不到自己在操作的人（層主 2026-12-24）。靠太近就往旁邊讓，越近讓得越快
const ROOM = 1.7;
function apart(g, a, dt) {
  const p = g.player,
    d = dist(a, p);
  if (held(p) || a.dashing || d >= ROOM) return;
  const f = d > 0.05 ? toward(p, a) : p.f + a.side * 1.6;
  go(a, f, min(ROOM - d, (2 + (ROOM - d) * 5) * dt));
}
// 最後一擊時站哪裡：她面前（背對樹的那一邊）左右各一個。兩個人在同一側，就由比較靠中間的那一位換到另一側
function watchFrom(g, a) {
  const b = g.boss,
    o = a === g.ally ? g.ally2 : g.ally,
    f = atan2(b.x - FINALE.trunk.x, b.z - FINALE.trunk.z),
    side = q => (q.x - b.x) * cos(f) - (q.z - b.z) * sin(f),
    mine = side(a),
    same = !o.dead && o.state !== 'gone' && mine >= 0 === side(o) >= 0,
    swap = same && (abs(mine) < abs(side(o)) || (mine === side(o) && a === g.ally2)),
    s = (mine >= 0 ? 1 : -1) * (swap ? -1 : 1);
  return { x: b.x + sin(f) * 2.2 + cos(f) * s * 3.4, z: b.z + cos(f) * 2.2 - sin(f) * s * 3.4 };
}
export function stepAlly(g, dt, a) {
  const b = g.boss,
    p = g.player,
    C = statsOf(a),
    other = a === g.ally ? g.ally2 : g.ally,
    mine = b.target === a.who;
  a.t += dt;
  a.safe = max(0, a.safe - dt);
  a.swing = max(0, a.swing - dt);
  if (a.state === 'gone') return;
  if (a.state === 'sleep') {
    if (!a.sealed && (a.sleepT -= dt) <= 0) {
      a.state = 'gone';
      note(g, 'gone', { who: a.who });
    }
    return;
  }
  if (a.state === 'bound') return;
  if (a.dash) return stepDash(g, dt, a, swing); // Switch 換手的那一段
  // 最後一擊：退到她面前的左右兩側看著，不擋在玩家、裂口與主根之間
  if (b.state === 'pull' || b.state === 'crack') {
    const q = watchFrom(g, a),
      d = dist(a, q);
    if (d > 0.2) go(a, toward(a, q), min(d, C.speed * 1.2 * dt));
    a.f = d > 0.7 ? toward(a, q) : toward(a, b);
    return bounds(a);
  }
  // 批次 2：這幾段隊友停手看著她
  if (['cough', 'oath', 'shield', 'claim'].includes(b.state)) {
    a.f = toward(a, b);
    return bounds(a);
  }
  if (b.state === 'finale' && a.tank && b.fin.phase === 'gap' && b.fin.n >= (b.fin.relief ?? 99)) a.tankT = 0;
  if (a.tank) {
    if (b.state !== 'root') a.tankT -= dt; // 主根浮起時換人：等她恢復行動才開始算時間
    // 十三劍只在換位的空檔交接：出劍途中換人，下一劍的亮圈會來不及看（前兆至少 0.8 秒）
    if (
      a.tankT <= 0 &&
      awake(p) &&
      b.state !== 'tele' &&
      b.state !== 'strike' &&
      !(b.state === 'finale' && b.fin.phase !== 'gap')
    ) {
      a.tank = false;
      g.cooldown = CFG.switch.cooldown;
      b.target = 'player';
      say(g, 'tankEnd');
    }
  } else a.hp = min(a.max, a.hp + C.regen * dt);
  push(a, dt);
  if (a.state === 'stun') {
    if (a.t >= CFG.player.stun) a.state = 'free';
    return bounds(a);
  }

  const threat = (b.state === 'tele' || b.state === 'strike') && mine,
    opening = (b.state === 'dim' || b.state === 'stagger') && !(keeps(g, 'crowd') && b.target === 'player'); // 立誓：不以眾凌寡，她面對你時隊友不動手
  if (threat && a.planFor !== b.teleId) {
    // 前兆一開始就決定怎麼應對
    const w = C.plan[b.move] || C.plan.any || {};
    let r = g.rnd();
    a.planFor = b.teleId;
    a.plan = 'hit';
    // 剛接手的第一劍一定彈得開，玩家才有機會接回來（relay.mjs）
    if (a.tank && a.keen && CFG.moves[b.move].parried) {
      a.keen = false;
      a.plan = 'parry';
      r = 9;
    }
    for (const k in w) {
      if (r < w[k]) {
        a.plan = k;
        break;
      }
      r -= w[k];
    }
  }
  const ring = b.rings.find(r => ringLive(r) && r.t > 0.35 && dist(a, r) < CFG.moves.embrace.reach + 0.6);
  if (ring && !(b.move === 'embrace' && b.state === 'tele' && threat && a.plan === 'hit')) {
    // 跑出根紋
    const f = toward(ring, a);
    go(a, f, C.speed * 1.3 * dt);
    a.f = f;
    return bounds(a);
  }
  let aim = b,
    want = null,
    reach = 2.2;
  const ang = toward(b, a);
  const help =
      held(p) && !p.sealed
        ? p
        : !a.tank && held(other) && !other.sealed && (other.state === 'bound' || other.t > C.rescue)
          ? other
          : null,
    dive = !help && !a.tank && !opening && b.state !== 'root' && !keeps(g, 'crowd') && lunge(g, a, dt); // 隊友之間晚一點才互救，反天使才來得及發動
  // 立誓：不背擊，隊友也只從正面與側面進攻
  if (help) {
    aim = help;
    want = help;
    reach = 1.5;
  } else if (b.state === 'root') {
    aim = want = rootAt(b);
    reach = 1.5;
  } else if ((a.tank || opening || dive) && keeps(g, 'back') && b.state !== 'finale') {
    const f = b.f + (wrap(ang - b.f) < 0 ? -1 : 1) * min(1.35, abs(wrap(ang - b.f)));
    want = { x: b.x + sin(f) * 2, z: b.z + cos(f) * 2 };
    reach = 0.3;
  } else if (a.tank || opening || dive) want = b;
  else {
    const pa = toward(b, p) + a.side * C.side;
    want = { x: b.x + sin(pa) * C.hover, z: b.z + cos(pa) * C.hover };
    reach = 0.3;
    if (hypot(want.x, want.z) > CFG.arena.r - 2) a.side *= -1;
  }

  // 十三劍接手的人站定了擋，不追著她跑：她會跟他保持距離，一追就兩個人一路退走，離玩家越來越遠
  const hold = b.state === 'finale' && a.tank && want === b;
  if (hold) reach = b.fin.phase === 'gap' ? 4.4 : 3.4;

  // 砍的是樹根，不是她：只給畫面用（core/poses.mjs 的 stoop）
  a.roots = aim !== b;
  if (threat && a.plan === 'dodge' && b.t > 0.55 * b.dur) {
    const d = C.speed * 1.4 * dt;
    a.x += cos(b.f) * d * a.side;
    a.z -= sin(b.f) * d * a.side;
    a.f = toward(a, b);
  } else if (threat && b.t > 0.6 * b.dur)
    a.f = toward(a, b); // 站定格擋
  else {
    const d = dist(a, want);
    a.f = toward(a, aim === want || !want ? aim : b);
    if (d > reach) {
      const v = a.dashing || dive || p.state === 'bound' ? C.dash : C.speed,
        f = toward(a, want);
      let nx = { x: a.x, z: a.z };
      go(nx, f, min(d - reach, v * dt));
      // 繞過團長
      if (dist(nx, b) < 1.9 && want !== b) {
        const s = wrap(toward(b, want) - ang) > 0 ? 1 : -1;
        nx = { x: b.x + sin(ang + (s * v * dt) / 1.9) * 1.95, z: b.z + cos(ang + (s * v * dt) / 1.9) * 1.95 };
      }
      a.x = nx.x;
      a.z = nx.z;
    } else a.dashing = false;
    if (a.swing <= 0 && d <= (hold ? 2.6 : reach) + 0.3 && want !== null && (aim !== b || a.tank || opening || dive)) {
      a.swing = C.every;
      a.cuts = (a.cuts ?? 0) + 1;
      a.who === 'ally' ? say(g, 'allySwing') : say2(g, 'allySwing2');
      swing(g, a, C.dmg * (dive ? C.dive : 1));
      if (dive) lunged(g, a, TOOLS);
    }
  }
  apart(g, a, dt);
  bounds(a);
}
