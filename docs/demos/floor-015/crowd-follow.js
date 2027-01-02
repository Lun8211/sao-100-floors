// ai_assisted: true · human_reviewed: false
// How the body of a passer-by walks after his place on the route: a smoothed velocity, never past the goal, round obstacles on
// one side at a time. All rates are per second, so 30, 45 and 120 frames a second give the same walk.
const FAST = 1.9, GAIN = 4;
const FAN = [0.5, 1, 1.5];

function _put(m, x, z, vx, vz, dt, clear) {
  if (!clear(x + vx * dt, z + vz * dt, x, z)) return false;
  m._vx = vx; m._vz = vz; m._wx = x + vx * dt; m._wz = z + vz * dt;
  return true;
}

function _stand(m, x, z, dt, clear) {
  const k = Math.exp(-dt * 10);
  m._vx *= k; m._vz *= k;
  if (!_put(m, x, z, m._vx, m._vz, dt, clear)) m._vx = m._vz = 0;
}

/**
 * Moves `m` ({_wx, _wz, _vx, _vz, _side, _sideT}) towards (goalX, goalZ) for `dt` seconds.
 * Zero per-frame closures.
 * @param {(x: number, z: number, fromX: number, fromZ: number) => boolean} clear whether he may step there
 */
export function followStep(m, goalX, goalZ, dt, clear) {
  const x = m._wx, z = m._wz, dx = goalX - x, dz = goalZ - z, dist = Math.hypot(dx, dz);
  const pace = Math.min(FAST, dist * GAIN), ease = 1 - Math.exp(-dt * 8);

  m._sideT = Math.max(0, m._sideT - dt);
  if (dist < 0.02) { _stand(m, x, z, dt, clear); return; }
  const yaw = Math.atan2(dx, dz);
  // The way is judged a stride ahead: a check of this frame's few centimetres alone would flip from frame to frame
  const reach = Math.min(0.35, dist);
  if (m._sideT <= 0 && clear(x + Math.sin(yaw) * reach, z + Math.cos(yaw) * reach, x, z)) {
    m._side = 0;
    const tvx = (dx / dist) * pace, tvz = (dz / dist) * pace;
    if (_put(m, x, z, m._vx + (tvx - m._vx) * ease, m._vz + (tvz - m._vz) * ease, dt, clear)) return;
  }
  const first = m._side || 1, slow = Math.min(pace, 1.1);
  const nSides = m._sideT > 0 ? 1 : 2;
  for (let si = 0; si < nSides; si++) {
    const side = si === 0 ? first : -first;
    for (let fi = 0; fi < FAN.length; fi++) {
      const a = yaw + side * FAN[fi];
      const sa = Math.sin(a), ca = Math.cos(a);
      if (!clear(x + sa * 0.35, z + ca * 0.35, x, z)) continue;
      if (side !== m._side) { m._side = side; m._sideT = 0.7; }
      const tvx = sa * slow, tvz = ca * slow;
      if (_put(m, x, z, m._vx + (tvx - m._vx) * ease, m._vz + (tvz - m._vz) * ease, dt, clear)) return;
    }
  }
  _stand(m, x, z, dt, clear);
}
