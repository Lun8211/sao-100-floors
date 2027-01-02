// 鍛造區的學徒：沒有名字，照配樂的拍子打鐵。打贏團長之後鎚聲停下，他放下鎚子往北看（floors/floor-093/audio.md、npc-blacksmith.md）。
// 長相與衣服在 folk.mjs，這裡把劍換成鍛鎚。
import * as THREE from 'three';
import { pose } from './captain.mjs';
import { buildFolk } from './folk.mjs';
import { smooth, hypot, clamp, wrap, atan2, ease } from '../core/math.mjs';
import { inSteps } from '../core/steps.mjs';
const BASE = {
  hy: -0.07, lean: 0.2, nod: 0.34, lx: 0.2, ly: 0.98, lz: 0.42, le: 0.2, lfx: 0.17, lfz: 0.16, rfx: -0.17, rfz: -0.14, rfa: -0.35,
};
const UP = { ...BASE, lean: 0.06, twist: -0.42, rx: -0.36, ry: 1.62, rz: 0.02, dx: -0.1, dy: 0.75, dz: -0.65 },
  DOWN = { ...BASE, hy: -0.13, lean: 0.36, twist: 0.16, rx: -0.1, ry: 1.02, rz: 0.5, dx: 0.02, dy: -0.12, dz: 1 };
const REST = {
  hy: -0.02, lean: 0.02, nod: -0.06, rx: -0.28, ry: 0.84, rz: 0.12, dx: -0.05, dy: -1, dz: 0.1, lx: 0.26, ly: 0.82, lz: 0.06,
  lfx: 0.14, lfz: 0.04, rfx: -0.14, rfz: -0.03,
};
export const createSmith = inSteps(function* ({ env, scene, x, z, face, y = 0, low = false }) {
  const f = yield* buildFolk.steps({ env, kind: 'smith', low }),
    g = f.sword.group;
  g.clear();
  const wood = new THREE.MeshStandardMaterial({ color: '#5b4433', roughness: 0.9 }),
    iron = new THREE.MeshStandardMaterial({ color: '#59616d', metalness: 0.8, roughness: 0.45, envMap: env }),
    handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.56, 8).translate(0, 0.2, 0), wood),
    head = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.2).translate(0, 0.47, 0), iron);
  g.add(handle, head);
  f.root.position.set(x, y, z);
  f.root.rotation.y = face;
  f.root.name = 'smith';
  scene.add(f.root, f.world);
  f.pose(pose(DOWN), 99, 1);
  let last = -1,
    look = 0;
  return {
    root: f.root,
    // beat：配樂走到第幾拍（沒有聲音時用時鐘代替）。回傳 true 代表這一格剛好落鎚
    update(dt, p, beat, stopped) {
      const d = hypot(p.x - x, p.z - z),
        on = d < 60;
      f.root.visible = f.world.visible = on;
      if (!on) return false;
      const a = wrap(atan2(p.x - x, p.z - z) - face);
      if (stopped) {
        look += ((d < 7 && Math.abs(a) < 1.8 ? clamp(a, -0.95, 0.95) : 0) - look) * ease(3, dt);
        f.pose(pose({ ...REST, look }), 4, dt);
        f.update(dt);
        return false;
      }
      const k = beat - Math.floor(beat),
        n = Math.floor(beat),
        hit = n !== last && last >= 0;
      last = n;
      const lift = k < 0.1 ? 0 : k < 0.62 ? smooth((k - 0.1) / 0.52) : k < 0.86 ? 1 : 1 - smooth((k - 0.86) / 0.14),
        to = {};
      for (const q in UP) to[q] = DOWN[q] + (UP[q] - DOWN[q]) * lift;
      f.pose(pose(to), 40, dt);
      f.update(dt);
      return hit;
    },
    dispose() {
      f.dispose();
    },
  };
});
