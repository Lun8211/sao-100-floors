// 天坑的地面一階高一階低，平的光圈會埋進柱子裡。這裡把它拆成一片片六角形，逐一貼在柱頂上。
import { T } from './kit.js';
import { COUNT, SIZE, around, crater, field } from './crater-plan.js';
import { TOP, inHall, inward } from './spire-plan.js';
import { step } from './layout.js';

const { sin, cos, hypot, PI } = Math;
const LIFT = 0.055,
  CORNERS = Array.from({ length: 6 }, (_, k) => [sin((k * PI) / 3) * SIZE * 0.99, cos((k * PI) / 3) * SIZE * 0.99]);
let order = null;
function indices() {
  if (order) return order;
  order = new Uint32Array(COUNT * 12);
  for (let k = 0, i = 0; k < COUNT; k++) for (const q of [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5]) order[i++] = k * 6 + q;
  return order;
}
// 看得到的柱頂多高，和 crater-scene.js 的擺法一致。站著的柱子不貼。
const high = (k) => TOP + field.base[k] + field.rough[k] * 0.55 + field.lift[k] + field.stub[k] + LIFT;
// 把 mesh 原本的平面換成貼著柱頂的一片。mesh 的位置、方向、大小照舊。
function lay(mesh, far) {
  const geo = (mesh.userData.tiles ??= new T.BufferGeometry()),
    m = mesh.matrix;
  mesh.updateMatrix();
  const back = (mesh.userData.back ??= new T.Matrix4()).copy(m).invert().elements,
    [u, v] = inward(mesh.position),
    list = [];
  around(u, v, far + SIZE, (k) => field.stand[k] <= 0 && list.push(k));
  const need = list.length * 18;
  if (!geo.attributes.position || geo.attributes.position.array.length < need) {
    geo.dispose();
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(Math.ceil(need * 1.4)), 3));
    geo.setIndex(new T.BufferAttribute(indices(), 1));
  }
  const p = geo.attributes.position.array,
    c = cos(step),
    s = sin(step),
    [ou, ov] = [u, v];
  let i = 0;
  for (const k of list) {
    const y = high(k);
    for (const [a, b] of CORNERS) {
      // 塔內的座標轉回世界，再轉進這片光圈自己的座標。
      const du = field.u[k] + a - ou,
        dv = field.v[k] + b - ov,
        x = mesh.position.x + du * c - dv * s,
        z = mesh.position.z + du * s + dv * c;
      p[i++] = back[0] * x + back[4] * y + back[8] * z + back[12];
      p[i++] = back[1] * x + back[5] * y + back[9] * z + back[13];
      p[i++] = back[2] * x + back[6] * y + back[10] * z + back[14];
    }
  }
  geo.attributes.position.needsUpdate = true;
  geo.setDrawRange(0, list.length * 12);
  mesh.frustumCulled = false;
  return geo;
}
// 預警在天坑裡改貼柱頂，別處照舊。
export function drape(warn) {
  const { mesh, show, follow, progress } = warn,
    plain = mesh.geometry;
  let on = false,
    far = 0;
  const fit = () => {
    const a = warn.area;
    if (!a) return;
    on = inHall(mesh.position);
    far = a.radius ?? hypot(a.length, a.width) / 2;
    mesh.geometry = on ? lay(mesh, far) : plain;
  };
  warn.show = (o) => (show(o), fit());
  warn.follow = (o) => {
    show && follow(o);
    if (on) fit();
  };
  warn.progress = (k) => {
    progress(k);
    if (on && crater.busy) mesh.geometry = lay(mesh, far);
  };
  return warn;
}
export const carpet = (mesh, far) => (mesh.geometry = lay(mesh, far));
