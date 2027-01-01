// ai_assisted: true · human_reviewed: true
// Pure camera solver for the Floor 015 Boss Arena (no Three.js dependency).
// Lock-on keeps the over-the-shoulder framing, and gives way only so far that the hero stays in the picture.
// Unlocked mode keeps horizontal facing fixed (-Z) and stays low, so that Crassus always towers over the hero;
// whatever of him comes between the camera and the hero is dissolved by his own material (uClear in crassus/skin.js).

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

export const BOSS_CAM_DEFAULTS = Object.freeze({
  lockDist: 7.6,
  lockPitch: 0.24,
  lockLift: 2.4,         // extra height when a wall leaves the camera no room behind the hero
  lockHeroDrop: 0.31,    // radians the hero's chest may sit below the middle of the picture (its edge is at 0.45)
  freeDist: 8.4,
  freePitch: 0.34,
  pivotLift: 2.0,
  chestHeight: 1.1,
  camClearance: 1.8,     // the camera itself stays this far above the shell
  maxCamY: 19.5,         // stay well below the 24m arena ceiling
  arenaRadius: 23.6,
  wallMargin: 0.9,
  posRate: 6.5,
  lookRate: 8.0,
  maxStepPerSec: 30.0    // <= 0.5m per 1/60s frame
});

// Highest point of the standing Boss in every 2 m square of the running arena, read from the model's vertices on 2026-12-31 at `size` 2:
// rows from 8 m behind his middle to 16 m ahead of it, columns from 14 m to one side to 14 m to the other. 0: nothing there.
const SHELL = [
  [0, 0, 6, 10, 10, 10, 10, 11, 11, 10, 10, 10, 7, 0, 0], [0, 4, 8, 11, 11, 11, 14, 14, 15, 15, 14, 14, 8, 0, 0], [0, 9, 10, 10, 15, 15, 14, 14, 14, 13, 14, 14, 11, 8, 0],
  [0, 6, 11, 11, 14, 15, 14, 15, 15, 13, 12, 11, 11, 6, 0], [0, 8, 11, 11, 13, 13, 14, 15, 16, 16, 13, 11, 10, 8, 0], [0, 9, 11, 10, 11, 13, 13, 14, 13, 13, 13, 11, 10, 9, 0],
  [0, 6, 10, 11, 11, 12, 13, 13, 13, 12, 11, 11, 10, 6, 0], [0, 4, 9, 9, 10, 10, 12, 12, 11, 12, 10, 10, 9, 4, 0], [0, 0, 7, 8, 8, 11, 12, 11, 11, 10, 10, 9, 9, 0, 0],
  [0, 0, 5, 9, 9, 8, 8, 0, 8, 8, 7, 7, 0, 0, 0], [0, 0, 0, 7, 8, 7, 7, 0, 8, 7, 6, 3, 0, 0, 0], [0, 0, 0, 0, 5, 6, 6, 7, 7, 5, 4, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 5, 6, 4, 4, 0, 0, 0, 0, 0]
];

/** Height of Crassus above boss.y at a world point, 0 outside the body. `boss.size` enlarges all of it. */
export function bossShellHeight(boss, x, z) {
  const yaw = boss.yaw || 0, c = Math.cos(yaw), s = Math.sin(yaw), k = boss.size || 1, wx = (x - boss.x) / k, wz = (z - boss.z) / k;
  const u = wx * c - wz * s + 7, v = wx * s + wz * c + 4, i = Math.floor(u), j = Math.floor(v), at = (n, m) => SHELL[m]?.[n] || 0;
  const near = at(i, j) + (at(i + 1, j) - at(i, j)) * (u - i), far = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * (u - i);
  return k / 2 * (near + (far - near) * (v - j));
}

/** Lock-on looks at the Boss; when that would push the hero out through the bottom edge, look lower. */
function keepHeroInFrame(pos, look, player, playerVisualY, o) {
  const flat = Math.hypot(look.x - pos.x, look.z - pos.z);
  const hero = Math.atan2(pos.y - playerVisualY - o.chestHeight, Math.max(0.5, Math.hypot(player.x - pos.x, player.z - pos.z)));
  const down = Math.min(1.35, Math.max(Math.atan2(pos.y - look.y, flat), hero - o.lockHeroDrop));
  return { x: look.x, y: pos.y - Math.tan(down) * flat, z: look.z };
}

/**
 * Computes the target { position, lookAt } for the Boss arena camera.
 * In lock-on mode, `followPos` (from shared createFollowCamera) is kept unless a wall or the Boss itself is in the way.
 * In unlocked mode, keeps camera directly south (+Z) of player at a low angle.
 */
export function computeBossCameraTarget({
  player,
  boss,
  lockOn = false,
  bossAlive = true,
  followPos = null,
  playerVisualY = player.y,
  opts = {}
}) {
  const o = { ...BOSS_CAM_DEFAULTS, ...opts };

  // Lock-on mode: keep existing framing unchanged
  if (lockOn && bossAlive) {
    const yaw = Math.atan2(player.x - boss.x, player.z - boss.z);
    const cp = Math.cos(o.lockPitch);
    const pos = followPos
      ? { x: followPos.x, y: followPos.y, z: followPos.z }
      : {
          x: player.x + Math.sin(yaw) * cp * o.lockDist,
          y: playerVisualY + o.pivotLift + Math.sin(o.lockPitch) * o.lockDist,
          z: player.z + Math.cos(yaw) * cp * o.lockDist
        };
    const look = {
      x: player.x * 0.24 + boss.x * 0.76,
      y: boss.y + 2.8 * (boss.size || 1),
      z: player.z * 0.24 + boss.z * 0.76
    };
    // With a wall behind him the camera cannot back off, so what it loses in distance it gains in height
    const room = clamp(Math.hypot(pos.x - player.x, pos.z - player.z) / (cp * o.lockDist), 0, 1);
    pos.y += o.lockLift * (1 - smoothstep(0.35, 0.85, room));
    const over = boss.under ? 0 : bossShellHeight(boss, pos.x, pos.z);
    if (over > 0) pos.y = Math.max(pos.y, boss.y + over + o.camClearance);
    return { position: pos, lookAt: keepHeroInFrame(pos, look, player, playerVisualY, o) };
  }

  // Unlocked mode: fixed -Z facing (camera strictly south of player, no horizontal twist), so WASD never swings around.
  let dz = Math.cos(o.freePitch) * o.freeDist;
  const cy = Math.min(o.maxCamY, playerVisualY + o.pivotLift + Math.sin(o.freePitch) * o.freeDist);

  // Keep camera inside circular arena wall along +Z without changing X
  const maxR = o.arenaRadius - o.wallMargin;
  const maxZAtX = Math.sqrt(Math.max(0, maxR * maxR - player.x * player.x));
  let squeeze = 1; // below 1 when the south wall keeps the camera from backing off
  if (player.z + dz > maxZAtX) {
    const free = Math.max(2.6, maxZAtX - player.z);
    squeeze = Math.min(1, free / dz);
    dz = free;
  }
  return {
    position: { x: player.x, y: cy, z: player.z + dz },
    lookAt: { x: player.x, y: playerVisualY + 2.2, z: player.z - 5 * squeeze * squeeze }
  };
}

/**
 * Stateful smoothed Boss camera stepper (pure math, unit-testable at any dt).
 */
export function createBossCameraState(opts = {}) {
  const o = { ...BOSS_CAM_DEFAULTS, ...opts };
  let pos = null;
  let look = null;

  return {
    reset() {
      pos = null;
      look = null;
    },
    get current() {
      return { position: pos, lookAt: look };
    },
    step(input, dt) {
      const target = computeBossCameraTarget({ ...input, opts: o });
      if (!pos || !look || dt <= 0) {
        pos = { ...target.position };
        look = { ...target.lookAt };
        return { position: { ...pos }, lookAt: { ...look }, target };
      }
      const ap = 1 - Math.exp(-o.posRate * dt);
      const al = 1 - Math.exp(-o.lookRate * dt);
      let dx = (target.position.x - pos.x) * ap;
      let dy = (target.position.y - pos.y) * ap;
      let dz = (target.position.z - pos.z) * ap;
      const stepDist = Math.hypot(dx, dy, dz);
      const maxStep = o.maxStepPerSec * dt;
      if (stepDist > maxStep && stepDist > 1e-6) {
        const scale = maxStep / stepDist;
        dx *= scale;
        dy *= scale;
        dz *= scale;
      }
      pos.x += dx;
      pos.y += dy;
      pos.z += dz;

      look.x += (target.lookAt.x - look.x) * al;
      look.y += (target.lookAt.y - look.y) * al;
      look.z += (target.lookAt.z - look.z) * al;

      // The eased view lags behind a charge, so the hero is kept in frame once more on what is actually shown
      const shown = input.lockOn && input.bossAlive !== false
        ? keepHeroInFrame(pos, look, input.player, input.playerVisualY ?? input.player.y, o)
        : { ...look };
      return { position: { ...pos }, lookAt: shown, target };
    }
  };
}
