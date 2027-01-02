// 城裡的守軍：沒有名字，站崗，會看向走近的人。長相與衣甲在 folk.mjs。只畫 55 公尺內的。
import { pose } from './captain.mjs';
import { buildFolk, GUARD_LOOKS } from './folk.mjs';
import { sin, hypot, atan2, clamp, wrap, ease, PI } from '../core/math.mjs';
import { inSteps } from '../core/steps.mjs';
const NEAR = 55;
// 雙手拄劍：劍尖點地，兩手疊在身前
const POST = {
  hy: -0.02, lean: 0.02, nod: 0.06, rx: -0.07, ry: 1.06, rz: 0.34, dx: 0.03, dy: -1, dz: 0.05, lx: 0.06, ly: 1.09, lz: 0.36,
  le: -0.1, lfx: 0.16, lfz: 0.04, rfx: -0.16, rfz: 0.04, rfa: -0.25,
};
const REST = {
  hy: -0.02, lean: 0.02, nod: 0.04, rx: -0.3, ry: 0.84, rz: 0.1, dx: -0.15, dy: -0.8, dz: -0.45, lx: 0.27, ly: 0.82, lz: 0.04,
  lfx: 0.14, lfz: 0.05, rfx: -0.14, rfz: -0.03,
};
// 打贏團長回城：走近時舉劍行禮
const SALUTE = {
  hy: 0, lean: -0.02, nod: 0.04, rx: -0.05, ry: 1.2, rz: 0.29, dx: 0.02, dy: 1, dz: 0.04, re: 0.2, lx: 0.23, ly: 0.79, lz: 0.02,
  lfx: 0.08, lfz: 0, rfx: -0.08, rfz: 0,
};
export const createGuards = inSteps(function* ({ env, scene, spots, stand, low = false }) {
  const kinds = GUARD_LOOKS.length,
    made = [],
    men = [];
  for (const [i, [x, z, f]] of spots.entries()) {
    const b = yield* buildFolk.steps({ env, which: i % kinds, low, share: made[i % kinds]?.parts });
    made[i] = b;
    b.root.name = 'guard-' + i;
    b.root.position.set(x, stand(x, z), z);
    b.root.rotation.y = f;
    scene.add(b.root, b.world);
    b.pose(pose(i % 3 === 2 ? REST : POST), 99, 1);
    men.push({ b, x, z, f, i, look: 0, t: 1 });
    yield;
  }
  return {
    count: men.length,
    men,
    update(dt, clock, p, cheer = false) {
      for (const m of men) {
        const d = hypot(p.x - m.x, p.z - m.z),
          on = d < NEAR;
        m.b.root.visible = m.b.world.visible = on;
        if (!on) continue;
        const a = wrap(atan2(p.x - m.x, p.z - m.z) - m.f),
          to = d < 7 && Math.abs(a) < 1.9 ? clamp(a, -0.95, 0.95) : 0;
        m.look += (to - m.look) * ease(4, dt);
        if (d > 25 && (m.t += dt) < 0.1) continue;
        const step = d > 25 ? m.t : dt;
        m.t = 0; // 遠處每秒更新十次就夠
        const base = m.i % 3 === 2 ? REST : POST,
          breath = sin(clock * 1.3 + m.i * 2) * 0.008;
        if (cheer && d < 8) m.b.pose(pose({ ...SALUTE, hy: breath, look: m.look }), 6, step);
        else m.b.pose(pose({ ...base, hy: base.hy + breath, look: m.look, nod: base.nod - (d < 3.5 ? 0.1 : 0) }), 8, step);
        m.b.update(step);
      }
    },
    dispose() {
      for (const m of men) m.b.dispose?.();
    },
  };
});
void PI;
