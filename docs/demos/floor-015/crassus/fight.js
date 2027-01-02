// ai_assisted: true · human_reviewed: true
// How Crassus fights: what he decides, where a claw really is when it hits, and what every blow does to the hall.
// `g` is the running Floor015BossGame. The hero always stands near height 0: when the floor falls, the hall is lifted instead of the people lowered.
import * as THREE from 'three';
import { BOSS_MOVES, HALL, pickString, strikeTime } from '../boss-moves.js';
import { SIZE } from './hall.js';
import { BLOW } from './poses.js';
import { dice } from './mason.js';
import { DROP, DUST, MIST } from './spray.js';

const { sin, cos, hypot, atan2, max, min, PI, exp } = Math, TAU = PI * 2, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const KNEE = 0.72, WELL = 0.34, POISE = 2600;
const KEPT = ['x', 'y', 'z', 'yaw', 'hp', 'hpMax', 'phase', 'state', 'timer', 'stateDur', 'windup', 'attackType', 'queue', 'lastString', 'lastTide', 'count', 'poise', 'saltArmor', 'saltBroken', 'target', 'aimX', 'aimZ', 'dirX', 'dirZ', 'fromX', 'fromZ', 'skid', 'hitApplied', 'landed', 'under', 'free', 'committed', 'rage', 'fellSide'];

export function createFight(g, stage, crab, rig, shed) {
  const { hall, frame, spray } = stage, F = frame.u, seg = new THREE.Line3(), chest = new THREE.Vector3(), near = new THREE.Vector3();
  /* Everything that decides the fight is drawn from one seeded source, so that two machines given the same seed and the same
     blows come to the same fight. Dust, chips and sparks are for the eye only and stay with Math.random. */
  let seed = 1, drawn = 0, roll = dice(1); const luck = () => { drawn++; return roll(); };
  const sow = (s, skip = 0) => { seed = s >>> 0; roll = dice(seed); drawn = 0; while (drawn < skip) luck(); };
  let rings = [], waves = [], rocks = [], fall = 0, scene = null, shock = 0, flash = 0, power = 1, stoneCd = 0, soundCd = 0, trail = 0, was = 0;
  const say = (zh, en) => g._say(zh, en), B = () => g.boss, P = () => g.player;
  const heard = (x, z) => clamp(1.25 - hypot(x - P().x, z - P().z) / 46, 0.15, 1);
  const shake = (kind) => g.feel.emit(kind);
  const wet = () => F.water.value > 0.15;

  /** Something heavy meets the floor. */
  function impact(x, z, r, { deep = 0.55, strength = 1, loud = true } = {}) {
    hall.smash(x, z, r, deep); const y = max(0, F.water.value);
    spray.dust(x, 0.1, z, r * (wet() ? 0.6 : 1), strength); spray.sparks(x, 0.4, z, Math.round(14 * strength), 9);
    if (wet() || hall.fallen.on) spray.splash(x, y, z, r * 0.9, strength); frame.ring(x, z, min(1.7, 0.5 + r * 0.16));
    if (loud) { shake(strength > 1.2 ? 'quake' : 'slam'); shock = max(shock, 0.35 * strength * heard(x, z)); }
  }
  const ring = (x, z, dmg, { max: far = 19, speed = 15, wait = 0 } = {}) => rings.push({ x, z, r: 1.5, was: 1.5, far, speed, dmg, wait, hit: false });
  const hurtNear = (x, z, r, dmg, parry) => hypot(P().x - x, P().z - z) <= r && P().air < 2.4 && g._damagePlayer(dmg, parry);
  const clawAt = (n) => rig.claws[n];
  /** Distance from the hero's chest to a claw. */
  function clawGap(n, ent = P()) { const c = clawAt(n); seg.start.copy(c.wrist); seg.end.copy(c.tip); chest.set(ent.x, ent.y + (ent.air || 0) + 1, ent.z); seg.closestPointToPoint(chest, true, near); return near.distanceTo(chest); }
  /** The same to the whole forearm, claw included: whoever stands close is swept away by the arm. Its thickness reaches down to people on the floor. */
  function armGap(n) { const c = clawAt(n), tip = clawGap(n); seg.start.copy(c.elbow); seg.end.copy(c.wrist); seg.closestPointToPoint(chest, true, near); return min(tip, hypot(near.x - chest.x, max(0, Math.abs(near.y - chest.y) - 2.4), near.z - chest.z)); }

  function bounds() { const b = B(), far = b.free ? 38.5 : hall.fallen.on ? HALL.bossWell : HALL.bossOut, r = hypot(b.x, b.z); if (r > far) { b.x *= far / r; b.z *= far / r; } }
  const face = (x, z, rate, dt) => { const b = B(), d = atan2(sin(atan2(x - b.x, z - b.z) - b.yaw), cos(atan2(x - b.x, z - b.z) - b.yaw)); b.yaw += clamp(d, -rate * dt, rate * dt); return Math.abs(d); };
  const go = (state, sec) => { const b = B(); b.state = state; b.timer = b.stateDur = sec; };
  const quiet = () => { const b = B(); b.queue = []; b.under = b.free = false; b.y = 0; hall.bulge?.(0); };

  function choose() {
    const b = B(), t = target(), dist = hypot(t.x - b.x, t.z - b.z); let string;
    if (b.phase === 3 && !b.lastTide && b.hp <= b.hpMax * 0.1) { b.lastTide = true; string = ['last_tide']; }
    else string = pickString({ phase: b.phase, hp: b.hp / b.hpMax, dist, last: b.lastString, columns: hall.columns.filter((c) => c.intact).length }, luck);
    b.lastString = string.join(); b.queue = string.slice(1); begin(string[0]);
  }
  const target = () => B().target === 'ally' ? g.ally : P();

  function begin(id) {
    const b = B(), m = BOSS_MOVES[id], t = target(); if (!m) return;
    if (id === 'fell' && !hall.columns.some((c) => c.intact)) return begin('charge');
    Object.assign(b, { state: 'windup', attackType: id, windup: m.windup, timer: m.windup, stateDur: m.windup, hitApplied: false, landed: false, under: false, free: false, column: null, fromX: b.x, fromZ: b.z, aimX: t.x, aimZ: t.z, glint: false }); b.count++;
    if (id === 'fell') { // the column nearest to the hero; he goes beside it and batters it over
      b.column = hall.columns.filter((c) => c.intact).sort((p, q) => hypot(p.x - t.x, p.z - t.z) - hypot(q.x - t.x, q.z - t.z))[0]; b.free = true; b.fellSide = b.fromX * b.column.z - b.fromZ * b.column.x >= 0 ? 1 : -1;
      g.audio.duckForTelegraph(m.windup);
    }
    g.audio.warn(id, m.windup); g.audio.boss.tell(id); if (id === 'ambush' || id === 'tide_wall') g.audio.playWaterWave(true);
    if (b.told?.[id] !== true) { (b.told ??= {})[id] = true; g.hud.showCallout(say(m.zh, m.en), m.tint); } // the words come once; after that his body is the warning
  }

  /* ---------------------------------------------------------------- while he gathers himself */
  function windup(dt) {
    const b = B(), id = b.attackType, m = BOSS_MOVES[id], t = target(), k = 1 - max(0, b.timer) / b.windup;
    const set = id === 'charge' ? 0.72 : id === 'scythe' || id === 'whirl' || id === 'shears' ? 0.6 : id === 'fell' ? 0.66 : id === 'leap' || id === 'leap_again' ? 0.9 : 0.8; b.committed = k > set;
    if (!b.committed) { b.aimX = t.x; b.aimZ = t.z; }
    if (id === 'fell') {
      const c = b.column, dx = c.x - b.aimX, dz = c.z - b.aimZ, l = hypot(dx, dz) || 1, e = smooth(0, 0.45, k), cr = hypot(c.x, c.z), sd = b.fellSide, tx = c.x * 0.9 + c.z / cr * 10 * sd, tz = c.z * 0.9 - c.x / cr * 10 * sd, far = 1;
      b.x = lerp(b.fromX, tx * far, e); b.z = lerp(b.fromZ, tz * far, e); face(k < 0.3 ? tx : c.x, k < 0.3 ? tz : c.z, 6, dt);
      if (k > 0.5) { for (const p of hall.stones.list.slice(c.from, c.to)) if (Math.random() < 0.06) { p.at.x = p.home.x + (Math.random() - 0.5) * 0.12 * k; p.at.z = p.home.z + (Math.random() - 0.5) * 0.12 * k; hall.stones.write(p); } if (Math.random() < dt * 40) spray.one(DUST, c.x + (Math.random() - 0.5) * 3, 6 + Math.random() * 15, c.z + (Math.random() - 0.5) * 3, 0, -2, 0, 1.6, 0.9); }
    } else if (id === 'leap' || id === 'leap_again') {
      const up = smooth(0.5, 1, k); b.y = up * 20; b.under = up > 0.3; if (k < 0.5) face(t.x, t.z, 4, dt); else { const e = 1 - exp(-dt * (b.committed ? 0 : 7)); b.x += (b.aimX - b.x) * e; b.z += (b.aimZ - b.z) * e; }
      if (was < 0.5 && k >= 0.5) { impact(b.x, b.z, 6.5, { deep: 0.4, strength: 1.3 }); }
      if (k > 0.55 && Math.random() < dt * 30) { const a = Math.random() * TAU, r = 8 + Math.random() * 2; spray.one(DUST, b.x + sin(a) * r, 0.3, b.z + cos(a) * r, sin(a) * -3, 0.6, cos(a) * -3, 0.8, 0.8); if (wet()) frame.ring(b.x, b.z, 0.35); }
    } else if (id === 'ambush') {
      b.under = k > 0.3 && k < 1; if (k > 0.45 && !b.committed) { const e = 1 - exp(-dt * 5); b.x += (t.x - b.x) * e; b.z += (t.z - b.z) * e; }
      if (was < 0.3 && k >= 0.3) { spray.splash(b.x, F.water.value, b.z, 9, 1.4); shake('slam'); }
      if (k > 0.35) { const heat = k * k; for (let i = 0; i < 3; i++) if (Math.random() < dt * 60 * heat) { const a = Math.random() * TAU, r = Math.random() * 8; spray.one(MIST, b.x + sin(a) * r, F.water.value + 0.1, b.z + cos(a) * r, 0, 2 + 3 * heat, 0, 1.2, 1.1); spray.one(DROP, b.x + sin(a) * r, F.water.value, b.z + cos(a) * r, sin(a) * 2, 4 + 7 * heat, cos(a) * 2, 0.9, 0.07); } if (Math.random() < dt * 5) { frame.ring(b.x, b.z, 0.5 + heat); g.feel.emit('heavy'); } }
    } else {
      const turnRate = id === 'charge' ? 3.2 : 3.6; if (!b.committed) face(t.x, t.z, turnRate, dt);
      if (id !== 'charge' && id !== 'whirl' && !b.committed && m.reach < 24) { const d = hypot(t.x - b.x, t.z - b.z), want = id === 'crash' ? 5 : 14.6; if (d > want + 0.5) { const s = min(12, (d - want) * 3) * dt; b.x += (t.x - b.x) / d * s; b.z += (t.z - b.z) / d * s; } } // he comes with it
      if (id === 'charge' && k > 0.45 && Math.random() < dt * 34) spray.one(DUST, b.x - sin(b.yaw) * 6 + (Math.random() - 0.5) * 11, 0.2, b.z - cos(b.yaw) * 6 + (Math.random() - 0.5) * 11, -sin(b.yaw) * 6, 2, -cos(b.yaw) * 6, 1.4, 1);
      if (id === 'uproot' && k > 0.4) { const c = clawAt(0).tip; if (Math.random() < dt * 30) { hall.ripple(c.x, c.z, 0, 4, 1.4); hall.chips(c.x, 0.1, c.z, 1, 5); } }
      if (id === 'tide_wall' && wet() && Math.random() < dt * 26) for (const c of rig.claws) spray.line(DROP, c.wrist, c.tip, 3, 4, 2, 0.9, 0.06);
    }
    if (!b.glint && b.timer < 0.34) { b.glint = true; flash = m.parry ? 0.22 : 0.12; const c = clawAt(id === 'maul' || id === 'uproot' ? 0 : 1).tip; if (!b.under) spray.sparks(c.x, c.y, c.z, m.parry ? 16 : 8, 4); crab.uniforms.uFlash.value = max(crab.uniforms.uFlash.value, 0.35); } // the last beat before it lands
    was = k;
    if (b.timer <= 0) { was = 0; b.state = 'strike'; b.timer = b.stateDur = strikeTime(id); b.dirX = sin(b.yaw); b.dirZ = cos(b.yaw); b.fromX = b.x; b.fromZ = b.z; b.skid = 0; if (!g.audio.boss.swing(id)) g.audio.playSlash(true); }
  }

  /* ---------------------------------------------------------------- the blow */
  function strike(dt) {
    const b = B(), id = b.attackType, m = BOSS_MOVES[id], k = 1 - max(0, b.timer) / strikeTime(id), p = P();
    if (id === 'charge') {
      const v = 31 * smooth(0, 0.12, k) * (1 - smooth(0.88, 1, k)); b.x += b.dirX * v * dt; b.z += b.dirZ * v * dt; b.skid += v * dt;
      if ((trail -= dt) < 0) { trail = 0.05; hall.furrow(b.x - b.dirX * 2, b.z - b.dirZ * 2, b.dirX, b.dirZ, 5, 5.4, 0.5); spray.dust(b.x, 0.1, b.z, 4.4, 0.8); if (wet()) { spray.splash(b.x + b.dirX * 7, F.water.value, b.z + b.dirZ * 7, 5, 1); frame.ring(b.x, b.z, 0.8); } shake('heavy'); }
      if (!b.hitApplied && hypot(p.x - b.x - b.dirX * 3, p.z - b.z - b.dirZ * 3) < 8) { if (g._damagePlayer(m.land, false)) { knock(b.dirX, b.dirZ, 15); b.hitApplied = true; } }
      const c = hall.columns.find((q) => q.intact && hypot(q.x - b.x - b.dirX * 5.5, q.z - b.z - b.dirZ * 5.5) < q.r + 4.2);
      if (c) { g.pillarStuckCount++; hall.breakColumn(c.i, b.dirX, b.dirZ, landed); refreshBlockers(); impact(c.x, c.z, 7, { deep: 0.6, strength: 1.8 }); g.audio.playSaltCrack(true, 'pillar_hit'); quiet(); go('claw_stuck', 4); b.poise = 0; b.x -= b.dirX * 1.2; b.z -= b.dirZ * 1.2; g.hud.showCallout(say('撞進石柱 — 他站不起來了', 'INTO THE COLUMN — he is down'), '#fde68a'); return; }
      if (hypot(b.x, b.z) > (hall.fallen.on ? HALL.bossWell : 29) && b.skid > 4) { b.timer = 0; impact(b.x + b.dirX * 7, b.z + b.dirZ * 7, 6.5, { strength: 1.5 }); }
    } else if (id === 'leap' || id === 'leap_again') { b.under = k < BLOW * 0.75; b.y = 20 * (1 - min(1, k / BLOW) ** 2.2); }
    else if (id === 'ambush') { b.under = false; b.y = k < BLOW ? 0 : sin((k - BLOW) / (1 - BLOW) * PI) * 1.5; }

    // A claw hurts where it is, while it is moving
    if (m.claw && k > 0.24 && k < 0.72 && !b.hitApplied) {
      const arms = id === 'uproot' ? [0] : id === 'scythe' || id === 'scythe_back' ? [1] : [0, 1];
      if (arms.some((n) => armGap(n) < (n ? 2.3 : 3) + (id === 'whirl' ? 0.8 : 0))) {
        const got = g._damagePlayer(m.claw, !!m.parry); if (b.state !== 'strike') return; if (p.invuln <= 0 || got) b.hitApplied = true;
        if (got && m.grab && g.state === 'playing') { go('grab', 2.6); b.gripT = 0.5; b.queue = []; Object.assign(p, { action: 'held', struggle: 0, move: null, air: 0 }); g.playerAvatar?.playAction?.('StatusParalysis', { fadeIn: 0.08, duration: 3, loop: true }); g.hud.showCallout(say('被夾住了！連按攻擊掙脫', 'CAUGHT! Tap attack to break free'), '#fb7185'); return; }
        if (got && m.bleed) { const e = g.ailments?.afflict('saw_sweep'); if (e?.length) g.hud.showCallout(say('出血 — 每秒失去少量 HP', 'BLEEDING — losing HP over time'), '#fb7185'); }
        if (got) knock(b.dirX, b.dirZ, 8);
      }
    }
    if (m.claw && k > 0.2 && k < 0.7) for (const n of id === 'uproot' ? [0] : id.startsWith('scythe') ? [1] : [0, 1]) { const c = clawAt(n); if (c.tip.y < 4) { spray.line(DUST, c.wrist, c.tip, 1, 1.5, 1, 1.1, 0.8); if (wet()) spray.line(DROP, c.wrist, c.tip, 6, 7, 3, 0.9, 0.07); if (Math.random() < dt * 24) { hall.ripple(c.tip.x, c.tip.z, 0, 4, 1.8); hall.chips(c.tip.x, 0.1, c.tip.z, 1, 4); } if (n && Math.random() < 0.5) spray.sparks(c.tip.x, 0.2, c.tip.z, 3, 7); } }

    if (!b.landed && k >= BLOW) { b.landed = true; g.audio.boss.land(id); land(id, m); if (b.state !== 'strike') return; }
    if (b.timer <= 0) { b.y = 0; b.under = false; const next = b.queue.shift(); if (next) begin(next); else go('recover', m.recover); b.free = false; }
  }

  function land(id, m) {
    const b = B(), p = P(), R = clawAt(0).tip, L = clawAt(1).tip;
    switch (id) {
      case 'maul': impact(R.x, R.z, 6, { deep: 0.85, strength: 1.4 }); hurtNear(R.x, R.z, m.r, m.land, true); if (b.state === 'strike') ring(R.x, R.z, m.ring, { max: 19 }); break;
      case 'stab': impact(L.x, L.z, 4, { deep: 0.85, strength: 1 }); hurtNear(L.x, L.z, m.r, m.land, true); break;
      case 'crash': impact(b.x + sin(b.yaw) * 4, b.z + cos(b.yaw) * 4, 11, { deep: 0.8, strength: 2 }); hurtNear(b.x, b.z, m.r, m.land, false); ring(b.x, b.z, m.ring, { max: 34, speed: 18 }); break;
      case 'leap': case 'leap_again': impact(b.x, b.z, 10.5, { deep: 0.85, strength: 2.2 }); hurtNear(b.x, b.z, m.r, m.land, false); ring(b.x, b.z, m.ring, { max: 34, speed: 18 }); break;
      case 'ambush': impact(b.x, b.z, 8, { strength: 2 }); spray.splash(b.x, F.water.value, b.z, 11, 1.9); if (hurtNear(b.x, b.z, m.r, m.land, false)) { p.air = 0.01; p.airV = 9; } break;
      case 'last_tide': impact(b.x, b.z, 13, { strength: 2.4 }); spray.splash(b.x, F.water.value, b.z, 13, 1.8); hurtNear(b.x, b.z, m.r, m.land, false); for (let i = 0; i < m.rings; i++) ring(b.x, b.z, m.ring, { max: 38, speed: 16, wait: i * 0.85 }); break;
      case 'whirl': shake('heavy'); spray.dust(b.x, 0.2, b.z, 10, 0.9); frame.ring(b.x, b.z, 1.2); break;
      case 'shears': shake('slam'); spray.sparks((R.x + L.x) / 2, 2, (R.z + L.z) / 2, 60, 13); shock = max(shock, 0.2); break;
      case 'uproot': { // three lumps of the floor: one at the hero, two where he would run
        impact(R.x, R.z, 6.5, { deep: 0.95, strength: 1.3 }); const side = p.vx * cos(b.yaw) - p.vz * sin(b.yaw) > 0 ? 1 : -1;
        for (let i = 0; i < 4; i++) { const lead = i ? 4.4 + i * 1.8 : 0.4, a = b.yaw + PI / 2 * side; throwRock(R.x, 7, R.z, p.x + p.vx * 0.4 + sin(a) * lead * (i === 3 ? -1 : 1), p.z + p.vz * 0.4 + cos(a) * lead * (i === 3 ? -1 : 1), 0.95 + i * 0.13, m); } break; }
      case 'fell': { const c = b.column, dx = b.aimX - c.x, dz = b.aimZ - c.z, l = hypot(dx, dz) || 1; hall.breakColumn(c.i, dx / l, dz / l, landed); refreshBlockers(); shake('quake'); g.audio.playSaltCrack(true, 'pillar_hit'); spray.dust(c.x, 2.5, c.z, 5, 1.2); break; }
      case 'tide_wall': { const dx = sin(b.yaw), dz = cos(b.yaw); waves.push(stage.wave(b.x + dx * 9, b.z + dz * 9, dx, dz, 18, 4.6)); waves.at(-1).dmg = m.wave; shake('heavy'); g.audio.playWaterWave(false); break; }
      default:
    }
  }
  const landed = (at) => { shake('quake'); shock = max(shock, 0.5 * heard(at.x, at.z)); };
  const knock = (x, z, v) => { P().vx += x * v; P().vz += z * v; };
  function throwRock(x, y, z, tx, tz, t, m) { const list = hall.stones.list, spare = list.filter((q) => q.info.spare && q.r > 0.55 && !rocks.some((o) => o.p === q)), p = spare[Math.floor(luck() * spare.length)]; if (!p) return; hall.stones.live.delete(p); p.mode = 9; p.size = 2.7 + luck() * 0.8; rocks.push({ p, x, y, z, tx, tz, t: 0, dur: t, m, w: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize() }); }

  /* ---------------------------------------------------------------- things already on their way */
  function flying(dt) {
    const p = P(), hot = g.state === 'playing';
    for (let i = rings.length - 1; i >= 0; i--) { const o = rings[i]; if (o.wait > 0) { o.wait -= dt; if (o.wait <= 0) { impact(o.x, o.z, 5, { strength: 1.3 }); } continue; }
      o.was = o.r; o.r += o.speed * dt; const d = hypot(p.x - o.x, p.z - o.z); hall.ripple(o.x, o.z, o.was, o.r + 0.4, 3.4 * (1 - o.r / o.far * 0.6));
      const n = Math.round(o.r * (stage.lite ? 0.5 : 1.3)); for (let j = 0; j < n; j++) { const a = Math.random() * TAU, x = o.x + sin(a) * o.r, z = o.z + cos(a) * o.r; if (hypot(x, z) > hall.radius) continue; if (wet()) spray.one(DROP, x, F.water.value, z, sin(a) * 3, 3 + Math.random() * 3.5, cos(a) * 3, 0.6, 0.06); else spray.one(DUST, x, 0.15, z, sin(a) * 5, 1.2 + Math.random(), cos(a) * 5, 0.8, 0.75); }
      if (hot && !o.hit && d > o.was - 0.7 && d < o.r + 0.7 && p.air < 0.45) { o.hit = true; g._damagePlayer(o.dmg, false); } if (o.r > o.far) rings.splice(i, 1); }
    for (let i = rocks.length - 1; i >= 0; i--) { const o = rocks[i]; o.t += dt; const k = min(1, o.t / o.dur); o.p.at.set(lerp(o.x, o.tx, k), lerp(o.y, 0.5, k) + sin(k * PI) * 5.5 - hall.lift, lerp(o.z, o.tz, k)); o.p.q.setFromAxisAngle(o.w, o.t * 6); hall.stones.write(o.p); if (Math.random() < 0.5) spray.one(DUST, o.p.at.x, o.p.at.y + hall.lift, o.p.at.z, 0, 0, 0, 0.8, 0.5);
      if (k >= 1) { impact(o.tx, o.tz, 3.6, { deep: 0.6, strength: 0.8 }); g.audio.playSaltCrack(false); if (hot) hurtNear(o.tx, o.tz, o.m.r, o.m.land, false); hall.chips(o.tx, 0.5, o.tz, 6, 8, { size: 1.6 }); o.p.mode = 4; hall.stones.write(o.p); rocks.splice(i, 1); } }
    for (let i = waves.length - 1; i >= 0; i--) { const w = waves[i], alive = w.step(dt); const dx = p.x - w.x, dz = p.z - w.z, ahead = dx * w.dx + dz * w.dz, off = dx * w.dz - dz * w.dx; g.audio.mix?.wave?.(w, p, g.camera, alive);
      if (hot && !w.hit && Math.abs(ahead) < 1.7 && Math.abs(off) < w.half) { const safe = hall.columns.some((c) => { if (!c.intact) return false; const a = (p.x - c.x) * w.dx + (p.z - c.z) * w.dz, s = (p.x - c.x) * w.dz - (p.z - c.z) * w.dx; return a > 0 && a < 8 && Math.abs(s) < 2.6; }); if (safe) w.hit = true; else if (p.invuln <= 0) { w.hit = true; if (g._damagePlayer(w.dmg, false)) knock(w.dx, w.dz, 16); } }
      if (!alive) waves.splice(i, 1); }
  }
  /** Stones that come down hurt whoever is under them, and everybody hears them. */
  hall.onImpact = (hit) => {
    spray.dust(hit.x, 0.1, hit.z, min(3.4, hit.r * 1.3), min(1, hit.v / 14)); if (wet() || hall.fallen.on) spray.splash(hit.x, F.water.value, hit.z, min(3, hit.r), min(1.1, hit.v / 12));
    if (hit.r > 1 && !hall.fallen.on) hall.ripple(hit.x, hit.z, 0, 3 + hit.r, 1.6); if (soundCd <= 0 && hit.v > 4) { soundCd = 0.09; g.audio.playSaltCrack(false); if (hit.r > 1) shake('heavy'); }
    if (g.state === 'playing' && !scene && stoneCd <= 0 && hit.v > 7 && hypot(P().x - hit.x, P().z - hit.z) < hit.r + 0.9 && P().air < 3) { if (g._damagePlayer(150, false)) stoneCd = 1.4; }
  };
  function refreshBlockers() { g._setBlockers?.(hall.fallen.on ? [] : hall.columns.filter((c) => c.intact)); }

  /* ---------------------------------------------------------------- the three great moments */
  /** Runs a list of [second, what happens]. While it runs nobody can be hurt. */
  function stopWaves() {
    for (const w of waves) {
      g.audio.mix?.wave?.(w, P(), g.camera, false);
      w.end();
    }
    waves = [];
  }
  function play(name, dur, cues, tick, done) { const b = B(); quiet(); rings = []; stopWaves(); scene = { name, t: 0, dur, cues: cues.slice(), tick, done }; b.untouchable = true; P().invuln = max(P().invuln, 0.5); if (P().action === 'held') g._letGo(); }
  function acting(dt) {
    const s = scene; s.t += dt; P().invuln = max(P().invuln, 0.4); while (s.cues.length && s.t >= s.cues[0][0]) s.cues.shift()[1](); s.tick?.(s.t, dt);
    if (s.t >= s.dur) { scene = null; g.cine = null; B().untouchable = false; s.done?.(); }
  }
  const shot = (from, to, fov = 48) => { g.cine = { from, to, fov, t: 0 }; };

  function wake() {
    const b = B(); go('sleep', 9); b.rigState = 'sleep'; let begun = 0;
    play('wake', 7.2, [
      [0.02, () => shot((t) => [8.5 - t * 1.5, 1.4 + t * 0.4, b.z + 23 - t * 2.4], () => [0.5, 4, b.z + 3], 48)],
      [1.7, () => { b.rigState = 'wake'; begun = 1.7; b.stateDur = 4.6; g.audio.boss.event('waking'); shake('heavy'); hall.ripple(b.x, b.z, 0, 9, 1.6); spray.dust(b.x, 0.3, b.z, 5, 0.7); }],
      [3.0, () => { shot((t) => [-12 - t * 0.8, 1.2, b.z + 19 + t * 2.2], (t) => [0, 7 + min(4.5, t * 4), b.z], 62); hall.ripple(b.x, b.z, 0, 18, 2.4); hall.chips(b.x, 3, b.z, 16, 6); }],
      [4.35, () => { g.audio.boss.event('roar'); shake('quake'); shock = 0.9; ring(b.x, b.z, 0, { max: 30, speed: 22 }); spray.dust(b.x, 0.3, b.z, 12, 1.2); }],
      [6.25, () => { impact(b.x, b.z + 7, 9, { deep: 0.6, strength: 1.8 }); g.cine = null; }]
    ], (t) => { b.rigK = b.rigState === 'wake' ? min(1, (t - begun) / 4.6) : 0; }, () => { b.rigState = null; go('stalk', 0.5); });
  }

  function flood() { // act two: he batters the sea gate until the sea answers
    const b = B(); b.phase = 2; go('flood_cast', 7); const sx = b.x, sz = b.z, gz = -25.5; let rams = 0, last = 0;
    g.audio.setPhase(2);
    play('flood', 7.4, [
      [0.05, () => { b.rigState = 'stalk'; g.audio.boss.event('roar'); }],
      [1.35, () => { b.rigState = 'ram'; g.audio.playSluiceFlood(false); shot((t) => [13, 2.2 + t * 0.2, -9 + t * 1.1], () => [0, 8.5, -38], 64); }],
      [4.2, () => { hall.burst(); shake('quake'); shock = 1; flash = 0.5; stage.set(2); g.audio.playSaltCrack(true); g.audio.boss.event('flood'); for (let i = 0; i < 5; i++) spray.splash(-8 + i * 4, 3 + (i % 2) * 5, -39, 6, 1.5); const w = stage.wave(0, -36, 0, 1, 30, 4.6); w.hit = true; waves.push(w); }],
      [4.5, () => { b.rigState = 'roar'; b.stateDur = 2.4; last = 4.5; }],
      [4.9, () => { hall.toppleStatue(1, -0.55, 0.83, landed); shot((t) => [-17 + t * 0.8, 3, 7 + t * 2], () => [5, 8, -30], 64); }],
      [6.9, () => { g.cine = null; }]
    ], (t, dt) => {
      const e = smooth(0.05, 1.35, t); b.x = lerp(sx, 0, e); b.z = lerp(sz, gz, e); face(0, t < 4.4 ? -60 : 60, 5, dt); b.rigK = b.rigState === 'roar' ? min(1, (t - last) / 2.4) : undefined;
      if (b.rigState === 'ram') { const n = Math.floor((t - 1.35 + 0.9 * 0.28) / 0.9); if (n > rams) { rams = n; impact(0, -36, 5, { deep: 0.3, strength: 1.3 }); g.audio.playSaltCrack(false); spray.splash(0, 6, -41, 3, 0.8); } hall.bulge(min(1, rams / 3)); }
      F.water.value = lerp(0.03, KNEE, smooth(4.3, 6.8, t)); if (t > 4.2) b.z = lerp(gz, -15, smooth(5, 7, t));
    }, () => { b.rigState = null; F.water.value = KNEE; go('stalk', 0.6); });
    g.hud.showBanner(say('海閘崩毀', 'THE SEA GATE BREAKS'), say('潮水灌入大廳，倒下的石柱與巨浪都是他的武器', 'The tide is in the hall: falling columns and great waves are his weapons now'));
  }

  function moult() { // act three: the old shell bursts, and the floor cannot carry what comes out of it
    const b = B(); b.phase = 3; go('flood_cast', 9); let base = 0, v = 0, down = false;
    g.audio.setPhase(3);
    play('moult', 9.6, [
      [0.05, () => { b.rigState = 'moult'; g.audio.boss.event('waking'); shot((t) => [b.x + sin(b.yaw) * 21 + cos(b.yaw) * (8 - t * 1.6), 2.6 + t * 0.3, b.z + cos(b.yaw) * 21 - sin(b.yaw) * (8 - t * 1.6)], () => [b.x, 6.5, b.z], 50); }],
      [2.45, () => { shed.burst(); crab.shell.visible = false; crab.setSalt(false); crab.uniforms.uMoult.value = 1; flash = 0.8; shock = 1; shake('quake'); g.audio.playSaltCrack(true, 'armour_off'); spray.dust(b.x, 6, b.z, 11, 1.6); spray.sparks(b.x, 8, b.z, 110, 20); ring(b.x, b.z, 0, { max: 34, speed: 26 }); }],
      [2.7, () => { g.audio.boss.event('roar'); shot((t) => [b.x + sin(b.yaw + 0.7) * (22 + t * 1.4), 1.6, b.z + cos(b.yaw + 0.7) * (22 + t * 1.4)], () => [b.x, 10, b.z], 62); }],
      [4.35, () => { b.rigState = 'windup'; b.rigMove = 'crash'; base = 4.35; b.count++; shot((t) => [P().x * 0.4 + 16, 9 - t, P().z * 0.4 + 14], () => [b.x * 0.5, 1.5, b.z * 0.5], 66); }],
      [5.3, () => { b.rigState = 'strike'; base = 5.3; }],
      [5.62, () => { impact(b.x, b.z, 18, { deep: 0.95, strength: 2.6 }); shock = 1.2; flash = 0.6; g.audio.playSluiceFlood(true); g.audio.playSaltCrack(true); hall.ripple(0, 0, 0, 40, 4); }],
      [5.95, () => { hall.collapse(); refreshBlockers(); stage.set(3); down = true; v = 1; F.water.value = -SIZE.deep + WELL; g.arenaRadius = hall.radius; g._newBossCam?.(); shot((t) => [P().x + 7, 5 - t * 1.6, P().z + 9], () => [b.x * 0.5 + P().x * 0.5, 1.5, b.z * 0.5 + P().z * 0.5], 70); b.rigState = 'fall'; }],
      [8.2, () => { g.cine = null; }]
    ], (t, dt) => {
      if (b.rigState === 'moult') { b.rigK = min(1, t / 4.2); crab.uniforms.uRage.value = smooth(0.6, 2.4, t); if (t < 2.45 && Math.random() < dt * 30) hall.chips(b.x + (Math.random() - 0.5) * 7, 6, b.z + (Math.random() - 0.5) * 6, 1, 3); }
      else if (b.rigState === 'windup') b.rigK = min(1, (t - base) / 0.95); else if (b.rigState === 'strike') b.rigK = min(1, (t - base) / 0.8);
      const pull = down ? 1 - exp(-dt * 1.5) : 0; for (const o of [b, P(), g.ally]) { const r = hypot(o.x, o.z), far = o === b ? 9 : 21; if (r > far) { o.x += (o.x / r * far - o.x) * pull * 2; o.z += (o.z / r * far - o.z) * pull * 2; } }
      if (down && fall < SIZE.deep) {
        v += 13.5 * dt; fall = min(SIZE.deep, fall + v * dt); hall.lift = fall; F.water.value = -SIZE.deep + WELL + fall; P().falling = true;
        for (let i = 0; i < 3; i++) spray.one(DUST, P().x + (Math.random() - 0.5) * 26, -4 + Math.random() * 6, P().z + (Math.random() - 0.5) * 26, 0, v * 0.9, 0, 1, 1.3);
        if (fall >= SIZE.deep) { P().falling = false; F.water.value = WELL; for (let i = 0; i < 9; i++) { const a = i * 0.7, r = 4 + i * 2; spray.splash(sin(a) * r, WELL, cos(a) * r, 4, 1.2); } impact(b.x, b.z, 13, { strength: 2.6 }); frame.ring(P().x, P().z, 1.2); shock = 1.1; b.rigState = 'strike'; b.rigMove = 'leap'; b.rigK = BLOW; base = t - BLOW * 0.8; g.playerAvatar?.playAction?.('HitStagger', { fadeIn: 0.05, duration: 0.7, loop: false }); }
      }
    }, () => { b.rigState = null; hall.lift = SIZE.deep; F.water.value = WELL; b.rage = 1; go('stalk', 0.5); });
    g.hud.showBanner(say('蛻殼', 'THE MOULT'), say('舊殼與地板一起碎裂。他更快了，但沒有鹽甲可擋', 'Shell and floor give way together. He is faster now, and nothing shields him'));
  }

  /* ---------------------------------------------------------------- every frame */
  const api = {
    get scene() { return scene; }, get rings() { return rings; },
    /** What is on its way through the air or the water. */
    get coming() { return { rocks, waves }; },
    wake, flood, moult, begin, refreshBlockers,
    /** Is his body, a leg or a claw within reach of a blade? Several people can each take a limb of their own. */
    reachable(x, z, reach, clawReach) { const b = B(); if (b.under || b.y > 4) return false; return hypot(b.x - x, b.z - z) <= reach || rig.footGap(x, z) < clawReach + 0.6 || [0, 1].some((n) => clawAt(n).wrist.y < 6.5 && clawGap(n, { x, y: 0, z }) < clawReach + 1.2); },
    /** A blow that got through. Enough of them bring him down. */
    poise(n) { const b = B(); b.poise = (b.poise || 0) + n; if (b.poise > POISE * (b.phase === 3 ? 1.25 : 1) && ['stalk', 'recover', 'windup'].includes(b.state) && !b.under && !b.y && !scene) { b.poise = 0; quiet(); go('claw_stuck', 3.4); g.audio.boss.hush(); g.audio.boss.event('stuck'); impact(b.x, b.z, 9, { deep: 0.35, strength: 1.5 }); g.hud.showCallout(say('架勢崩潰 — 弱點全開', 'POSTURE BROKEN — strike now'), '#fde68a'); } },
    update(dt) {
      const b = B(); stoneCd -= dt; soundCd -= dt; b.timer -= dt; if (b.poise > 0 && b.state === 'stalk') b.poise = max(0, b.poise - dt * 18);
      if (scene) acting(dt);
      else if (b.state === 'stalk') {
        const t = target(), dist = hypot(t.x - b.x, t.z - b.z) || 1, want = b.phase === 3 ? 15 : 16, speed = (b.phase === 3 ? 11 : b.phase === 2 ? 8 : 7); const off = face(t.x, t.z, b.phase === 3 ? 3.6 : 2.7, dt);
        if (dist > want) { const s = min(speed, (dist - want) * 3) * dt; b.x += (t.x - b.x) / dist * s; b.z += (t.z - b.z) / dist * s; } else { const s = (b.count % 2 ? 1 : -1) * 2.8 * dt; b.x += (t.z - b.z) / dist * s; b.z -= (t.x - b.x) / dist * s; }
        if (b.timer <= 0 && (off < 0.7 || b.timer < -1.5)) choose();
      } else if (b.state === 'windup') windup(dt);
      else if (b.state === 'strike') strike(dt);
      else if (b.state === 'recover') { if (b.timer <= 0) go('stalk', b.phase === 3 ? 0.35 + luck() * 0.5 : 0.6 + luck() * 0.8); }
      else if (b.state === 'stagger' || b.state === 'claw_stuck') { if (b.timer <= 0) go('stalk', 0.6); }
      else if (b.state === 'grab') {
        const p = P(); b.gripT -= dt; if (b.gripT <= 0) { b.gripT = 0.5; p.invuln = 0; g._damagePlayer(38, false); p.invuln = 0; shake('heavy'); } if (g.state !== 'playing') return;
        const free = p.struggle >= 6; if (free || b.timer <= 0) { g._letGo(); go(free ? 'stagger' : 'recover', free ? 1.9 : 1.3); if (free) g.hud.showCallout(say('掙脫！螯鬆開了，反擊', 'BROKE FREE — strike back'), '#fde68a'); }
      }
      bounds();
    },
    /** Pose, sparks in the air, light. Also runs after the fight and in the menu. */
    show(dt, t) {
      const b = B(), acts = { sleep: 'sleep', stagger: 'stagger', claw_stuck: 'toppled', grab: 'hold', flood_cast: 'roar', dead: 'dead' }; let state = b.rigState || acts[b.state] || b.state, move = b.rigState ? b.rigMove : b.attackType, k = b.rigState ? b.rigK : undefined, y = b.y;
      if (state === 'fall') { state = 'windup'; move = 'leap'; k = 1; y = 1.2; }
      if (!b.rigState && ['windup', 'strike', 'recover'].includes(b.state)) k = clamp(1 - max(0, b.timer) / max(0.01, b.state === 'windup' ? b.windup : b.stateDur), 0, 1); if (b.state === 'dead') k = min(1, b.deadT / 1.9);
      const steps = rig.update(dt, { state, move, k, count: b.count, x: b.x, y, z: b.z, yaw: b.yaw, ground: 0, height: hall.walkAt, fast: b.phase === 3, lowest: b.attackType === 'ambush' && b.state === 'windup' ? undefined : 0.9, target: BOSS_MOVES[move]?.land || move === 'maul' ? { x: b.aimX ?? 0, z: b.aimZ ?? 0 } : null });
      if (!b.under) for (const s of steps) { if (g.state === 'playing' && !scene) g.audio.boss.step(hypot(s.x - P().x, s.z - P().z), s.speed); if (wet()) { spray.splash(s.x, F.water.value, s.z, 1.5, 0.7); frame.ring(s.x, s.z, 0.35 + s.speed * 0.02); } else { for (let i = 0; i < 4; i++) spray.one(DUST, s.x, 0.1, s.z, (Math.random() - 0.5) * 4, 0.8, (Math.random() - 0.5) * 4, 1.4, 1); hall.ripple(s.x, s.z, 0, 3, 1.1); } }
      if (b.state === 'dead') F.water.value = max(-0.1, F.water.value - dt * 0.09);
      flying(dt); hall.update(dt); shed.update(dt, hall.lift); stage.update(dt, t, power);
      const U = crab.uniforms; U.uTime.value = t; U.uFlash.value *= exp(-dt * 9); U.uWeak.value += ((b.state === 'claw_stuck' || b.state === 'stagger' || b.saltBroken && b.phase < 3 ? 1 : 0) - U.uWeak.value) * min(1, dt * 5); if (b.phase === 3) U.uRage.value = 0.75 + 0.25 * sin(t * 3) + (b.state === 'windup' ? 0.5 : 0);
      shock *= exp(-dt * 5.5); flash *= exp(-dt * 8); F.shock.value = g.stillPicture ? 0 : shock; F.flash.value = g.stillPicture ? flash * 0.2 : flash; near.set(b.x, 5 + b.y, b.z).project(g.camera); if (near.z < 1) F.at.value.set(clamp(near.x * 0.5 + 0.5, 0, 1), clamp(near.y * 0.5 + 0.5, 0, 1));
      const low = g.state === 'playing' ? 1 - P().hp / P().hpMax : 0; F.hurt.value += ((low > 0.6 ? (low - 0.6) * 1.6 : 0) + max(0, P().invuln - 0.45) * (P().stung ? 1.6 : 0) - F.hurt.value) * min(1, dt * 7);
    },
    /** The whole fight as a small plain object: enough for somebody who joins late, or for a saved moment. */
    snapshot() {
      const b = B(), s = { v: 1, seed, drawn, water: F.water.value, fallen: hall.fallen.on, gate: hall.gate.open, statues: hall.statues.map((q) => !!q.down), columns: hall.columns.map((c) => c.intact ? 0 : [c.dx, c.dz]), scars: hall.scars.map((q) => q.slice()), boss: {} };
      for (const k of KEPT) if (b[k] !== undefined) s.boss[k] = Array.isArray(b[k]) ? b[k].slice() : b[k]; if (b.column) s.boss.columnIndex = b.column.i; return s;
    },
    /** Takes over such a moment. A great scene in progress is taken as finished. */
    restore(s) {
      if (s?.v !== 1) return false; api.reset(s.seed); sow(s.seed, s.drawn); const b = B(); Object.assign(b, s.boss, { queue: [...(s.boss.queue || [])], rigState: null, untouchable: false, column: hall.columns[s.boss.columnIndex] || null }); stoneCd = 6;
      for (const q of s.scars) hall.smash(...q); if (s.gate) hall.burst(); s.statues.forEach((down, i) => { if (down) hall.toppleStatue(i, -0.55, 0.83); }); s.columns.forEach((c, i) => { if (c) hall.breakColumn(i, c[0], c[1]); });
      if (b.saltBroken) crab.setSalt(false); if (b.phase >= 2) stage.set(b.phase);
      if (s.fallen) { hall.collapse(); fall = hall.lift = SIZE.deep; g.arenaRadius = hall.radius; crab.shell.visible = false; crab.uniforms.uMoult.value = 1; g._newBossCam?.(); }
      F.water.value = s.fallen ? WELL : b.phase === 2 ? KNEE : s.water; if (['flood_cast', 'sleep', 'grab'].includes(b.state)) go('stalk', 0.6); refreshBlockers(); return true;
    },
    reset(next = Math.random() * 2 ** 32) { sow(next); rings = []; stopWaves(); rocks = []; fall = 0; scene = null; g.cine = null; shock = flash = 0; hall.lift = 0; stage.clear(); shed.reset(); F.water.value = 0.03; crab.shell.visible = true; crab.setSalt(true); const U = crab.uniforms; U.uMoult.value = U.uRage.value = U.uGone.value = U.uWeak.value = U.uFlash.value = 0; crab.root.visible = true; rig.reset(); refreshBlockers(); },
    /** Leaves the awakening; whoever has seen it wants to fight. */
    skip() { if (!scene) return; const s = scene; scene = null; g.cine = null; B().untouchable = false; g.audio.boss.hush(); rings = []; s.done?.(); },
    parried() { quiet(); rings = rings.filter((o) => o.hit); },
    crash(x, z) { impact(x, z, 11, { strength: 2 }); },
    /** He is beaten: everything still on its way is called off, and the sea lets go. */
    end() { scene = null; quiet(); rings = []; stopWaves(); stage.dry(); const b = B(), a0 = hypot(b.x, b.z) > 3 ? atan2(-b.x, -b.z) - 0.6 : 0; shot((t) => t > 4.4 ? (g.cine = null, g.camera.position.toArray()) : [b.x + sin(a0 + 0.5 + t * 0.09) * (24 - t * 0.6), 5 + t * 0.7, b.z + cos(a0 + 0.5 + t * 0.09) * (24 - t * 0.6)], () => [b.x, 5.5, b.z], 58); },
    get columnsLeft() { return hall.columns.filter((c) => c.intact).length; }
  };
  return api;
}
