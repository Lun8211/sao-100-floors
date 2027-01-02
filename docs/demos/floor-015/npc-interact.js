// ai_assisted: true · human_reviewed: true
// Unified inter-NPC interaction director (N6): passing greetings, face-to-face chats (2-3 people,
// alternating Talk turns), stall shopping, porter handoffs, kids chasing, and priority story pairings.
// Zero Three.js dependency, deterministic seeded PRNG, zero dialogue text/subtitles/audio.

import { createSeededRng, hashString } from './npc-walk.js';

export const INTERACT_COOLDOWN = 40.0; // seconds minimum per NPC between interactions
export const MEET_DIST_MIN = 1.0;
export const MEET_DIST_MAX = 1.4;

/**
 * Priority lore pairings (checked first before generic proximity interactions).
 * Both direct meetings (within range) and courier/representative meetings for distant lore pairs.
 * Note: Ivo & Nerys are intentionally EXCLUDED from meeting each other (only subtle bearing glance!).
 */
export const STORY_PAIRS = Object.freeze([
  // Mandatory core pairings from N6
  { a: 'core:heinz',   b: 'core:marta',   kind: 'chat', weight: 10, note: '海因茨與瑪爾塔核對潮期與風速' },
  { a: 'core:heinz',   b: 'core:lotti',   kind: 'chat', weight: 10, note: '海因茨與洛緹對照鋼柱與石龕水位' },
  { a: 'core:marta',   b: 'core:lotti',   kind: 'chat', weight: 9,  note: '瑪爾塔與洛緹老酒友寒暄' },
  { a: 'core:marta',   b: 'core:ivo',     kind: 'chat', weight: 10, note: '瑪爾塔走過去念伊沃違規跑副索（伊沃不動）' },
  { a: 'core:heinz',   b: 'core:nerys',   kind: 'chat', weight: 10, note: '海因茨走去鐘樓找妮莉絲對照兩邊報時（妮莉絲不動）' },
  { a: 'core:lotti',   b: 'core:nerys',   kind: 'chat', weight: 10, note: '洛緹走去鐘樓找妮莉絲清點石龕撤離人數（妮莉絲不動）' },
  { a: 'core:marta',   b: 'core:tobias',  kind: 'chat', weight: 9,  note: '瑪爾塔與托比亞斯討價還價（隔峽時由各自渡口代表與巡邏傳遞）', proxyA: 'fill:patrol_1', proxyB: 'fill:torren' },
  { a: 'core:klaus',   b: 'core:mina',    kind: 'chat', weight: 8,  note: '克勞斯與米娜同行交流鍛造（隔區時由港區搬運/巡邏與費利克斯串連）', proxyA: 'fill:patrol_1', proxyB: 'core:felix' },
  // 8+ additional lore pairings from character cards & outer-disc quests
  { a: 'core:tobias',  b: 'fill:marin',   kind: 'shop', weight: 9,  note: '托比亞斯向東岸老鹽婦瑪琳收購粗鹽與煙燻魚排' },
  { a: 'core:tobias',  b: 'fill:torren',  kind: 'chat', weight: 9,  note: '托比亞斯與東岸候船管理員托倫核對瑪爾塔紅旗班次' },
  { a: 'fill:marin',   b: 'fill:torren',  kind: 'chat', weight: 8,  note: '瑪琳與托倫在索爾特崖交流風速與市集行情' },
  { a: 'core:felix',   b: 'core:mina',    kind: 'chat', weight: 9,  note: '西崖海風市集費利克斯與見習鍛造師米娜清點貨單' },
  { a: 'core:klaus',   b: 'fill:patrol_1', kind: 'handoff', weight: 8, note: '西岸巡邏／信差替布魯諾與克勞斯遞送硬木炭消息' },
  { a: 'core:tobias',  b: 'fill:patrol_0', kind: 'handoff', weight: 8, note: '東岸採鹽巡邏向托比亞斯回報曬場產量' },
  { a: 'fill:patrol_1', b: 'core:guard_w', kind: 'greet', weight: 7, note: '西岸港衛巡邏與布萊恩港城門守衛交班點頭' },
  { a: 'fill:patrol_0', b: 'core:guard_e', kind: 'greet', weight: 7, note: '東岸巡邏與索爾特崖守衛交班點頭' }
]);

// Forbidden pairs: Ivo & Nerys care for each other silently and NEVER walk over to meet.
const isForbiddenPair = (aId, bId) =>
  (aId === 'core:ivo' && bId === 'core:nerys') || (aId === 'core:nerys' && bId === 'core:ivo');

const greetPairKey = (a, b) => {
  const sa = a.actor?.slot, sb = b.actor?.slot;
  if (sa && sb) return sa < sb ? (sa * 65536 + sb) : (sb * 65536 + sa);
  return a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
};

function findWalkableNear(tx, tz, y, r, isWalkable, registry, ignoreA, ignoreB) {
  const test = (x, z) => {
    const h = isWalkable ? isWalkable(x, y, z, r) : y;
    if (h === null || h === false || !Number.isFinite(h) || Math.abs(h - y) > 0.65) return null;
    if (registry) {
      const list = registry.list;
      for (let i = 0; i < list.length; i++) {
        const o = list[i];
        if (!o.active || o.id === ignoreA || o.id === ignoreB) continue;
        if (Math.abs(o.y - h) > 1.4) continue;
        const minD = r + o.r + 0.14;
        if ((o.x - x) ** 2 + (o.z - z) ** 2 < minD * minD) return null;
      }
    }
    return { x, y: h, z };
  };
  const direct = test(tx, tz);
  if (direct) return direct;
  for (const rad of [0.35, 0.65]) {
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      const hit = test(tx + Math.sin(a) * rad, tz + Math.cos(a) * rad);
      if (hit) return hit;
    }
  }
  return null;
}

/**
 * Create the unified inter-NPC interaction director.
 */
export function createInteractDirector({ seed = 15060 } = {}) {
  const rng = createSeededRng(seed);
  const active = []; // active interactions
  const cooldownUntil = new Map(); // walkerId -> simTime when next interaction allowed
  const greetSeen = new Map(); // integer slot key (or string fallback) -> simTime
  const byId = new Map(); // reused per-scan lookup (zero GC)
  let nextSeq = 1;
  let scanTimer = 0.6;

  function canParticipate(w, now, playerPos = null) {
    if (!w || w.talking || w.interacting || w.hasInteractGoal) return false;
    if (playerPos && Math.abs(playerPos.y - w.y) < 2.2) {
      if ((playerPos.x - w.x) ** 2 + (playerPos.z - w.z) ** 2 < 3.5 * 3.5) return false;
    }
    const cd = cooldownUntil.get(w.id) ?? -1e9;
    return now >= cd;
  }

  function countLocalInteracting(cx, cz, walkers, radius = 28) {
    let total = 0, busy = 0;
    const r2 = radius * radius;
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i];
      if (!w) continue;
      const dx = w.x - cx, dz = w.z - cz;
      if (dx * dx + dz * dz <= r2) {
        total++;
        if (w.interacting || w.hasInteractGoal) busy++;
      }
    }
    return { total, busy };
  }

  function underQuota(cx, cz, walkers, adding = 2) {
    const { total, busy } = countLocalInteracting(cx, cz, walkers);
    if (total < 2) return false;
    // Strictly <= 1/3 concurrent interacting when total >= 6; for small settlements (2..5 NPCs) allow 1 pair at a time.
    const cap = total >= 6 ? Math.floor(total / 3) : 2;
    return busy + adding <= cap;
  }

  function endInteraction(it, now) {
    for (let i = 0; i < it.members.length; i++) {
      const m = it.members[i];
      const w = m.w;
      w.interacting = false;
      w.hasInteractGoal = false;
      w.interactClip = 'Idle';
      if (w.actor) w.actor.interactId = null;
      if (w._host) w._host._interactId = null;
      cooldownUntil.set(w.id, now + INTERACT_COOLDOWN);
    }
    it.done = true;
  }

  /** Try starting a 2-person (or 3-person) meeting interaction between walkers a & b. */
  function startMeeting(a, b, kind, now, isWalkable, registry, c = null) {
    const aStat = a.stationary || a.unrigged;
    const bStat = b.stationary || b.unrigged;
    if (aStat && bStat) return false;

    const minCenter = Math.max(MEET_DIST_MIN, a.r + b.r + 0.18);
    const meetDist = Math.min(MEET_DIST_MAX, Math.max(1.18, minCenter));
    if (meetDist > MEET_DIST_MAX + 0.01) return false;

    let posA = null, posB = null;
    const dx = b.x - a.x, dz = b.z - a.z;
    const d = Math.hypot(dx, dz) || 1;
    const ux = dx / d, uz = dz / d;

    if (aStat && !bStat) {
      posA = { x: a.x, y: a.y, z: a.z };
      // Visitor B walks to front/nearby of stationary A at meetDist
      const baseAng = Math.atan2(b.x - a.x, b.z - a.z);
      for (const off of [0, 0.5, -0.5, 1.0, -1.0, 1.6, -1.6]) {
        const ang = baseAng + off;
        const cand = findWalkableNear(a.x + Math.sin(ang) * meetDist, a.z + Math.cos(ang) * meetDist, a.y, b.r, isWalkable, registry, a.id, b.id);
        if (cand) {
          const cd = Math.hypot(cand.x - posA.x, cand.z - posA.z);
          if (cd >= MEET_DIST_MIN - 0.02 && cd <= MEET_DIST_MAX + 0.02) { posB = cand; break; }
        }
      }
    } else if (bStat && !aStat) {
      posB = { x: b.x, y: b.y, z: b.z };
      const baseAng = Math.atan2(a.x - b.x, a.z - b.z);
      for (const off of [0, 0.5, -0.5, 1.0, -1.0, 1.6, -1.6]) {
        const ang = baseAng + off;
        const cand = findWalkableNear(b.x + Math.sin(ang) * meetDist, b.z + Math.cos(ang) * meetDist, b.y, a.r, isWalkable, registry, a.id, b.id);
        if (cand) {
          const cd = Math.hypot(cand.x - posB.x, cand.z - posB.z);
          if (cd >= MEET_DIST_MIN - 0.02 && cd <= MEET_DIST_MAX + 0.02) { posA = cand; break; }
        }
      }
    } else {
      // Both movable: meet near midpoint along current line
      const mx = (a.x + b.x) * 0.5, mz = (a.z + b.z) * 0.5, my = (a.y + b.y) * 0.5;
      const half = meetDist * 0.5;
      posA = findWalkableNear(mx - ux * half, mz - uz * half, my, a.r, isWalkable, registry, a.id, b.id);
      posB = findWalkableNear(mx + ux * half, mz + uz * half, my, b.r, isWalkable, registry, a.id, b.id);
      if (posA && posB) {
        const cd = Math.hypot(posA.x - posB.x, posA.z - posB.z);
        if (cd < MEET_DIST_MIN - 0.02 || cd > MEET_DIST_MAX + 0.02) {
          // Re-anchor B at exact meetDist from posA
          const ax = posB.x - posA.x, az = posB.z - posA.z, ad = Math.hypot(ax, az) || 1;
          posB = findWalkableNear(posA.x + (ax / ad) * meetDist, posA.z + (az / ad) * meetDist, posA.y, b.r, isWalkable, registry, a.id, b.id);
        }
      }
    }
    if (!posA || !posB) return false;
    const finalDist = Math.hypot(posA.x - posB.x, posA.z - posB.z);
    if (finalDist < Math.max(MEET_DIST_MIN - 0.02, a.r + b.r + 0.08) || finalDist > MEET_DIST_MAX + 0.05) return false;

    const members = [
      { w: a, gx: posA.x, gz: posA.z, arrived: aStat },
      { w: b, gx: posB.x, gz: posB.z, arrived: bStat }
    ];

    // Optional 3rd participant for 3-person chat (forms clean ~1.2m triangle)
    if (c && kind === 'chat' && !(c.stationary || c.unrigged)) {
      const mx = (posA.x + posB.x) * 0.5, mz = (posA.z + posB.z) * 0.5;
      const px = -(posB.z - posA.z) / (finalDist || 1), pz = (posB.x - posA.x) / (finalDist || 1);
      const triH = Math.sqrt(Math.max(0.4, 1.22 * 1.22 - (finalDist * 0.5) ** 2));
      const posC = findWalkableNear(mx + px * triH, mz + pz * triH, posA.y, c.r, isWalkable, registry, a.id, b.id);
      if (posC && Math.hypot(posC.x - posA.x, posC.z - posA.z) >= MEET_DIST_MIN && Math.hypot(posC.x - posB.x, posC.z - posB.z) >= MEET_DIST_MIN) {
        members.push({ w: c, gx: posC.x, gz: posC.z, arrived: false });
      }
    }

    const id = `int:${kind}:${nextSeq++}`;
    const duration = kind === 'chat' ? (6.5 + rng() * 8.0) : kind === 'shop' ? (6.5 + rng() * 4.5) : (4.5 + rng() * 3.0);
    const it = {
      id,
      kind,
      phase: 'approach', // 'approach' -> 'active'
      startedAt: now,
      activeAt: 0,
      duration,
      turnIdx: 0,
      turnTimer: 2.6 + rng() * 1.4,
      members,
      done: false
    };

    for (let i = 0; i < members.length; i++) {
      const m = members[i];
      const w = m.w;
      const other = members[(i + 1) % members.length];
      w.interacting = true;
      w.interactFaceX = other.gx;
      w.interactFaceZ = other.gz;
      if (!m.arrived) {
        w.hasInteractGoal = true;
        w.interactGoalX = m.gx;
        w.interactGoalZ = m.gz;
      } else {
        w.hasInteractGoal = false;
      }
      w.interactClip = 'Idle';
      if (w.actor) w.actor.interactId = id;
      if (w._host) w._host._interactId = id;
    }

    active.push(it);
    return true;
  }

  /** Start a non-stopping passing greeting (slow slightly, glance, Wave only if clip exists). */
  function startPassingGreet(a, b, now) {
    const id = `int:greet:${nextSeq++}`;
    const it = {
      id,
      kind: 'greet',
      phase: 'active',
      startedAt: now,
      activeAt: now,
      duration: 1.8 + rng() * 0.8,
      members: [{ w: a }, { w: b }],
      done: false
    };
    for (let i = 0; i < 2; i++) {
      const w = it.members[i].w;
      const o = it.members[1 - i].w;
      // Do NOT stop walker — keep moving, just slow slightly & wave if supported
      w.speed = Math.min(w.speed, w.maxSpeed * 0.65);
      w.interactFaceX = o.x;
      w.interactFaceZ = o.z;
      w.interactClip = (w.clips && w.clips.Wave) ? 'Wave' : 'Idle';
      if (w.actor) w.actor.interactId = id;
      if (w._host) w._host._interactId = id;
    }
    greetSeen.set(greetPairKey(a, b), now);
    active.push(it);
    return true;
  }

  /** Start playful kids chasing (rotating chaser every 6-9s, staying near adults). */
  function startKidChase(a, b, now) {
    const id = `int:chase:${nextSeq++}`;
    const it = {
      id,
      kind: 'chase',
      phase: 'active',
      startedAt: now,
      activeAt: now,
      duration: 11 + rng() * 5,
      chaserIdx: rng() < 0.5 ? 0 : 1,
      swapTimer: 5.5 + rng() * 2.5,
      members: [{ w: a }, { w: b }],
      done: false
    };
    for (let i = 0; i < 2; i++) {
      const w = it.members[i].w;
      w.interacting = true;
      w.hasInteractGoal = true;
      if (w.actor) w.actor.interactId = id;
      if (w._host) w._host._interactId = id;
    }
    active.push(it);
    return true;
  }

  /**
   * Update active interactions and scan for new ones.
   * `walkers`: array of active walker states (from disc, core, fill).
   */
  function update(dt, now, { walkers = [], playerPos = null, talkingNpcId = null, isWalkable = null, registry = null } = {}) {
    // 1. Update ongoing interactions & yield immediately if player approaches or talks
    for (let i = active.length - 1; i >= 0; i--) {
      const it = active[i];
      let yieldToPlayer = false;
      for (let k = 0; k < it.members.length; k++) {
        const w = it.members[k].w;
        if (w.talking || (talkingNpcId && (w.id === talkingNpcId || w.id === `core:${talkingNpcId}` || w.id === `disc:${talkingNpcId}`))) {
          yieldToPlayer = true; break;
        }
        if (playerPos && Math.abs(playerPos.y - w.y) < 2.2) {
          const pd = Math.hypot(playerPos.x - w.x, playerPos.z - w.z);
          if (pd < 3.2) { yieldToPlayer = true; break; }
        }
      }
      if (yieldToPlayer) {
        if (it.kind === 'greet') {
          for (const m of it.members) {
            if (m.w.actor) m.w.actor.interactId = null;
            if (m.w._host) m.w._host._interactId = null;
            cooldownUntil.set(m.w.id, now + INTERACT_COOLDOWN);
          }
          it.done = true;
        } else {
          endInteraction(it, now);
        }
        active.splice(i, 1);
        continue;
      }

      if (it.kind === 'greet') {
        if (now - it.activeAt >= it.duration) {
          for (const m of it.members) {
            if (m.w.actor) m.w.actor.interactId = null;
            if (m.w._host) m.w._host._interactId = null;
            cooldownUntil.set(m.w.id, now + INTERACT_COOLDOWN);
          }
          active.splice(i, 1);
        }
        continue;
      }

      if (it.kind === 'chase') {
        it.swapTimer -= dt;
        if (it.swapTimer <= 0) {
          it.chaserIdx = 1 - it.chaserIdx;
          it.swapTimer = 5.5 + rng() * 2.5;
        }
        const chaser = it.members[it.chaserIdx].w;
        const runner = it.members[1 - it.chaserIdx].w;
        const dx = runner.x - chaser.x, dz = runner.z - chaser.z, d = Math.hypot(dx, dz) || 1;
        // Chaser aims 1.1m behind runner; runner loops around home keeping <= 9m from home adult area
        chaser.hasInteractGoal = true;
        chaser.interactGoalX = runner.x - (dx / d) * 1.05;
        chaser.interactGoalZ = runner.z - (dz / d) * 1.05;
        chaser.interactFaceX = runner.x; chaser.interactFaceZ = runner.z;
        const ang = Math.atan2(runner.z - runner.homeZ, runner.x - runner.homeX) + 0.75;
        const rx = runner.homeX + Math.cos(ang) * 4.5;
        const rz = runner.homeZ + Math.sin(ang) * 4.5;
        runner.hasInteractGoal = true;
        runner.interactGoalX = rx; runner.interactGoalZ = rz;
        runner.interactFaceX = rx; runner.interactFaceZ = rz;
        if (now - it.activeAt >= it.duration) {
          endInteraction(it, now);
          active.splice(i, 1);
        }
        continue;
      }

      // Meeting interactions (chat / shop / handoff)
      if (it.phase === 'approach') {
        let allArrived = true;
        let aborted = false;
        for (let k = 0; k < it.members.length; k++) {
          const m = it.members[k];
          if (!m.arrived) {
            const dist = Math.hypot(m.w.x - m.gx, m.w.z - m.gz);
            if (dist < 0.16) {
              m.arrived = true;
              m.w.hasInteractGoal = false;
            } else if (!m.w.hasInteractGoal) {
              if (dist < 0.25) { m.arrived = true; }
              else { aborted = true; break; }
            } else {
              allArrived = false;
            }
          }
        }
        if (aborted) {
          endInteraction(it, now);
          active.splice(i, 1);
          continue;
        }
        if (allArrived) {
          // Verify actual pairwise spacing is within [1.0, 1.4]m before entering active chat
          const a0 = it.members[0].w, b0 = it.members[1].w;
          const pairD = Math.hypot(a0.x - b0.x, a0.z - b0.z);
          if (pairD < MEET_DIST_MIN - 0.04 || pairD > MEET_DIST_MAX + 0.06) {
            endInteraction(it, now);
            active.splice(i, 1);
            continue;
          }
          it.phase = 'active';
          it.activeAt = now;
        } else if (now - it.startedAt > 14.5) {
          // Could not reach meeting spot cleanly -> abort without stalling
          endInteraction(it, now);
          active.splice(i, 1);
          continue;
        }
      }

      if (it.phase === 'active') {
        // Compute group centroid so all 2-3 members face directly toward each other
        let cx = 0, cz = 0;
        for (let k = 0; k < it.members.length; k++) { cx += it.members[k].w.x; cz += it.members[k].w.z; }
        cx /= it.members.length; cz /= it.members.length;

        // Alternate Talk turns: ONLY ONE speaker talks at a time!
        it.turnTimer -= dt;
        if (it.turnTimer <= 0) {
          it.turnIdx = (it.turnIdx + 1) % it.members.length;
          it.turnTimer = 2.6 + rng() * 1.6;
        }
        for (let k = 0; k < it.members.length; k++) {
          const w = it.members[k].w;
          if (it.members.length === 2) {
            const o = it.members[1 - k].w;
            w.interactFaceX = o.x; w.interactFaceZ = o.z;
          } else {
            w.interactFaceX = cx; w.interactFaceZ = cz;
          }
          const isSpeaker = (k === it.turnIdx);
          const hasTalk = !w.clips || Boolean(w.clips.Talk);
          if (it.kind === 'handoff') {
            w.interactClip = (isSpeaker && hasTalk && k === 0) ? 'Talk' : 'Idle';
          } else {
            w.interactClip = (isSpeaker && hasTalk) ? 'Talk' : 'Idle';
          }
        }
        if (now - it.activeAt >= it.duration) {
          endInteraction(it, now);
          active.splice(i, 1);
        }
      }
    }

    // 2. Periodically scan for new interactions (every ~0.85s)
    scanTimer -= dt;
    if (scanTimer > 0 || walkers.length < 2) return;
    scanTimer = 0.85;

    // Build quick lookup by id (reused Map, zero GC)
    byId.clear();
    for (let i = 0; i < walkers.length; i++) byId.set(walkers[i].id, walkers[i]);

    // 2a. Priority STORY_PAIRS first! (zero temporary array allocations)
    const tryStoryPair = (idA, idB, kind) => {
      const wa = byId.get(idA);
      const wb = byId.get(idB);
      if (!wa || !wb || !canParticipate(wa, now, playerPos) || !canParticipate(wb, now, playerPos)) return false;
      if (Math.abs(wa.y - wb.y) > 1.4) return false;
      const d = Math.hypot(wa.x - wb.x, wa.z - wb.z);
      if (d > 17.5) return false;
      if (!underQuota((wa.x + wb.x) * 0.5, (wa.z + wb.z) * 0.5, walkers, 2)) return false;
      if (kind === 'greet' && d <= 3.5) {
        startPassingGreet(wa, wb, now);
        return true;
      }
      if (d <= 17.0) {
        return startMeeting(wa, wb, kind === 'greet' ? 'chat' : kind, now, isWalkable, registry);
      }
      return false;
    };
    for (let i = 0; i < STORY_PAIRS.length; i++) {
      const sp = STORY_PAIRS[i];
      if (tryStoryPair(sp.a, sp.b, sp.kind)) continue;
      if (sp.proxyA && tryStoryPair(sp.a, sp.proxyA, sp.kind)) continue;
      if (sp.proxyB) tryStoryPair(sp.b, sp.proxyB, sp.kind);
    }

    // 2b. Nearby walkers: kids chasing, unrigged named visits, stall shopping, porter handoffs, chats, passing greets
    for (let i = 0; i < walkers.length; i++) {
      const a = walkers[i];
      if (!canParticipate(a, now, playerPos)) continue;
      for (let j = i + 1; j < walkers.length; j++) {
        const b = walkers[j];
        if (!canParticipate(b, now, playerPos)) continue;
        if (isForbiddenPair(a.id, b.id)) continue;
        if (Math.abs(a.y - b.y) > 1.4) continue;
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        if (d > 12.5) continue;
        const mx = (a.x + b.x) * 0.5, mz = (a.z + b.z) * 0.5;
        if (!underQuota(mx, mz, walkers, 2)) continue;

        // Kids chasing
        if ((a.role === 'kid' || a.look === 'child') && (b.role === 'kid' || b.look === 'child') && d < 8.5) {
          if (startKidChase(a, b, now)) break;
        }

        // Stall shopping (buyer/crowd/walk visits merchant/cook)
        const aShop = a.role === 'merchant' || a.role === 'cook';
        const bShop = b.role === 'merchant' || b.role === 'cook';
        const aCust = a.role === 'buyer' || a.role === 'crowd' || a.role === 'walk';
        const bCust = b.role === 'buyer' || b.role === 'crowd' || b.role === 'walk';
        if ((aShop && bCust) || (bShop && aCust)) {
          if (d < 9.0 && rng() < 0.52 && startMeeting(a, b, 'shop', now, isWalkable, registry)) break;
        }

        // Porter delivery handoff when porter is dwelling near another NPC
        const aPorter = a.role === 'porter' && a.dwell > 1.0;
        const bPorter = b.role === 'porter' && b.dwell > 1.0;
        if ((aPorter || bPorter) && d < 4.5) {
          if (startMeeting(aPorter ? a : b, aPorter ? b : a, 'handoff', now, isWalkable, registry)) break;
        }

        // Someone walks over to visit an unrigged / stationary named or sentry resident (N2 & N6!)
        const aStatVisit = a.unrigged || (a.stationary && (a._isNamed || a.group === 'core'));
        const bStatVisit = b.unrigged || (b.stationary && (b._isNamed || b.group === 'core'));
        if ((aStatVisit && !b.unrigged && !b.stationary) || (bStatVisit && !a.unrigged && !a.stationary)) {
          if (d < 12.5 && rng() < 0.6 && startMeeting(a, b, 'chat', now, isWalkable, registry)) break;
        }

        // Passing greeting when two moving walkers pass close by (1.5..2.8m)
        if (!a.stationary && !b.stationary && a.speed > 0.3 && b.speed > 0.3 && d >= 1.4 && d <= 2.8) {
          const lastG = greetSeen.get(greetPairKey(a, b)) ?? -1e9;
          if (now - lastG >= INTERACT_COOLDOWN && rng() < 0.45) {
            startPassingGreet(a, b, now);
            break;
          }
        }

        // General face-to-face chat (2 or occasionally 3 people)
        if (d < 9.5 && rng() < 0.36) {
          let third = null;
          if (rng() < 0.25 && underQuota(mx, mz, walkers, 3)) {
            for (let k = j + 1; k < walkers.length; k++) {
              const c = walkers[k];
              if (!canParticipate(c, now, playerPos) || c.stationary || c.unrigged) continue;
              if (Math.abs(c.y - a.y) <= 1.4 && Math.hypot(c.x - mx, c.z - mz) < 5.0) { third = c; break; }
            }
          }
          if (startMeeting(a, b, 'chat', now, isWalkable, registry, third)) break;
        }
      }
    }
  }

  return {
    active,
    cooldownUntil,
    update,
    startMeeting,
    get count() { return active.length; }
  };
}
