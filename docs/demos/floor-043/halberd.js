// 加雷斯的長戟。共用模型沒有帶兵器，另外做一支立在左手邊。說話時舉的是右手，不會穿過去。
import { T, Batch, ball, group, iron, matte, metal, post, round, wood } from './kit.js';
import { brass, bronze } from './artisan.js';

// 平面輪廓拉成薄片，中間厚、邊緣薄。
function blade(root, outline, mat, y) {
  const s = new T.Shape(outline.map((p) => new T.Vector2(...p))),
    g = new T.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.007, bevelSegments: 1, curveSegments: 10 });
  g.translate(0, 0, -0.004);
  const m = new T.Mesh(g, mat);
  m.position.y = y;
  root.add(m);
}
// made 是 rig-loader.js 傳回的人。root 是整個人，腳底在原點。
export function halberd(root, made) {
  // 先擺好站姿，再量左手在哪裡。
  made.updatePose?.({ time: 0 });
  made.mixer?.update(0);
  root.updateMatrixWorld(true);
  const hand = made.leftHandBone?.getWorldPosition(new T.Vector3()) ?? new T.Vector3(0.36, 0.85, 0.06),
    at = group(root, 0.35, hand.x + 0.03, 0, hand.z + 0.03),
    b = new Batch(),
    steel = new T.MeshStandardMaterial({ color: 0xc6ccd1, roughness: 0.28, metalness: 0.88 });
  b.add(post, wood, 0x6d4526, 0, 1.06, 0, 0.019, 2.06, 0.019);
  b.add(round, metal, iron, 0, 0.05, 0, 0.024, 0.1, 0.024);
  for (const y of [1.72, 2.06]) b.add(round, bronze, brass, 0, y, 0, 0.026, 0.035, 0.026);
  // 握手的地方纏著皮條，槍頭底下一束酒紅的纓。
  for (let k = 0; k < 9; k++) b.add(round, matte, k % 2 ? 0x4a2c1c : 0x5a3623, 0, hand.y - 0.12 + k * 0.03, 0, 0.0235, 0.027, 0.0235);
  for (let k = 0; k < 10; k++) {
    const a = k * 0.63;
    b.beam(matte, k % 2 ? 0x7a1f2b : 0x922a36, [0.02 * Math.cos(a), 1.7, 0.02 * Math.sin(a)], [0.05 * Math.cos(a), 1.53 - 0.02 * (k % 3), 0.05 * Math.sin(a)], 0.012);
  }
  b.add(ball, bronze, brass, 0, 2.12, 0, 0.03, 0.03, 0.03);
  b.finish(at, false);
  // 槍尖、月牙斧和背後的鉤。
  blade(at, [[-0.022, 0], [0.022, 0], [0.03, 0.08], [0, 0.34], [-0.03, 0.08]], steel, 2.13);
  blade(at, [[0.015, -0.05], [0.1, -0.075], [0.2, -0.15], [0.232, 0], [0.2, 0.15], [0.1, 0.075], [0.015, 0.05]], steel, 1.89);
  blade(at, [[-0.015, 0.035], [-0.1, 0.03], [-0.17, -0.06], [-0.09, -0.022], [-0.015, -0.035]], steel, 1.89);
}
