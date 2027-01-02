// 路人進出的三十六扇屋門：有人走近就打開，走遠再關上。門洞是一塊深色的底，門板繞著邊轉。
// 日暮和夜裡，街上的人手上提一盞燈。
import * as T from 'three';
import { lantern } from './joinery.js';
import { box, iron, metal, wood } from './kit.js';
import { stoop } from './rooms-plan.js';
import { swing, thresholds } from './passers-plan.js';

// 尺寸照著 town-mesh.js 的 doorway()：兩扇門板，下緣在石階上。蓋在原本關著的門前面，連門環一起遮住。
const size = { leaf: 1.24, foot: 0.23, tall: 2.9, out: 0.36 };
export function createDoorways({ scene, height, small }) {
  const doors = thresholds.flat().map((q) => {
    const p = stoop(q, size.out);
    return { x: p.x, z: p.z, yaw: q.angle, y: null, open: 0 };
  });
  const make = (mat, n, name) => {
    const m = new T.InstancedMesh(box, mat, n);
    m.name = name;
    m.count = 0;
    m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  const dark = make(new T.MeshStandardMaterial({ color: 0x17110c, roughness: 1 }), doors.length, 'floor43_doorways'),
    leaf = make(wood, doors.length * 2, 'floor43_doorleaves'),
    band = make(metal, doors.length * 6, 'floor43_doorbands'),
    lamps = make(lantern, small ? 16 : 44, 'floor43_handlamps');
  const m = new T.Matrix4(),
    spin = new T.Matrix4(),
    grow = new T.Matrix4(),
    hinge = new T.Matrix4();
  const oak = new T.Color(0x8a5832),
    dull = new T.Color(iron);
  for (let k = 0; k < doors.length * 6; k++) (k < doors.length * 2 && leaf.setColorAt(k, oak), band.setColorAt(k, dull));
  return {
    hide() {
      dark.visible = leaf.visible = band.visible = lamps.visible = false;
    },
    // members 是街上的人，y 軸和場景的 z 相反。
    update(dt, members, hour, me) {
      let n = 0;
      for (const d of doors) {
        const near = Math.hypot(d.x - me.x, d.z - me.z) < 60;
        d.open = near ? swing(d, members, dt) : 0;
        if (d.open < 0.01) continue;
        d.y ??= height({ x: d.x, z: d.z }) ?? 0;
        m.makeRotationY(d.yaw).setPosition(d.x, d.y, d.z);
        dark.setMatrixAt(n, spin.copy(m).multiply(grow.makeScale(size.leaf * 2, size.tall, 0.03).setPosition(0, size.foot + size.tall / 2, 0)));
        // 左右兩扇各繞外側的邊往外開。
        for (const s of [-1, 1]) {
          const k = n * 2 + (s > 0 ? 1 : 0);
          hinge.copy(m).multiply(spin.makeRotationY(s * 1.6 * d.open).setPosition(s * size.leaf, 0, 0.05));
          leaf.setMatrixAt(k, spin.copy(hinge).multiply(grow.makeScale(size.leaf, size.tall, 0.08).setPosition((-s * size.leaf) / 2, size.foot + size.tall / 2, 0)));
          for (let j = 0; j < 3; j++) band.setMatrixAt(k * 3 + j, spin.copy(hinge).multiply(grow.makeScale(0.82, 0.095, 0.11).setPosition(-s * 0.42, 0.5 + j * 1.12, 0)));
        }
        n++;
      }
      dark.count = n;
      leaf.count = n * 2;
      band.count = n * 6;
      dark.visible = leaf.visible = band.visible = n > 0;
      if (n) for (const o of [dark, leaf, band]) o.instanceMatrix.needsUpdate = true;
      let k = 0;
      if (hour > 0)
        for (const p of members) {
          if (k >= lamps.instanceMatrix.count) break;
          // 三個人裡有兩個提燈，小孩不提。
          if (p.slot % 3 === 0 || p.kid || p.fade < 0.6 || p.seen === false || Math.hypot(p.x - me.x, -p.y - me.z) > 45) continue;
          const c = Math.cos(p.yaw),
            s = Math.sin(p.yaw);
          m.makeRotationY(p.yaw).setPosition(p.x - 0.34 * c + 0.14 * s, (p.h ?? 0) + 0.68, -p.y + 0.34 * s + 0.14 * c);
          lamps.setMatrixAt(k++, m.multiply(grow.makeScale(0.11, 0.17, 0.11).setPosition(0, 0, 0)));
        }
      lamps.count = k;
      lamps.visible = k > 0;
      if (k) lamps.instanceMatrix.needsUpdate = true;
    },
  };
}
