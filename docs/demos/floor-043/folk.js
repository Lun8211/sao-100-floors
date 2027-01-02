// 城裡的人和任務用的物件，只在步行時出現。模型用共用 NPC，走近才下載，走遠就不畫。
import { loadModelFromUrl } from '../../shared/models/rig-loader.js';
import { createAssets } from '../../shared/assets/assets.js';
import { T, Batch, ball, canvas, group, matte, metal, ring, round, wood } from './kit.js';
import { bronze, brass } from './artisan.js';
import { forged } from './crew.js';
import { restore } from './plaza-props.js';
import { createFigure } from './figure.js';
import { wheel } from './yard.js';
import { people, things } from './story.js';
import { createCarter } from './carter.js';
import { halberd } from './halberd.js';
import { runner } from './plot-plan.js';
import { cloak, guards } from './night-plan.js';
import { lantern, robe } from './night-props.js';

const { sin, cos, hypot, atan2, PI } = Math;
const wrap = (a) => a - 2 * PI * Math.floor((a + PI) / (2 * PI));
// 離多近開始下載、離多近看得見。
const NEAR = 130,
  SEEN = 75,
  SHADED = 28;

// 斷根鋸刃油壺：扁圓的鋼壺、黃銅壺嘴，壺底一圈磨刃用的鋸齒。
function flask(root, x, y, z) {
  const at = group(root, 0.4, x, y, z),
    turned = (profile, mat) => at.add(new T.Mesh(new T.LatheGeometry(profile.map((p) => new T.Vector2(...p)), 20), mat)),
    steel = new T.MeshStandardMaterial({ color: 0x59626a, roughness: 0.42, metalness: 0.7 }),
    trim = new T.MeshStandardMaterial({ color: 0xc08a3e, roughness: 0.36, metalness: 0.75 });
  turned([[0, 0.022], [0.074, 0.022], [0.082, 0.04], [0.08, 0.1], [0.05, 0.135], [0.022, 0.15]], steel);
  turned([[0, 0], [0.088, 0], [0.088, 0.022], [0.07, 0.024]], trim);
  turned([[0.024, 0.145], [0.026, 0.165], [0.013, 0.172], [0.01, 0.215], [0.016, 0.218], [0.016, 0.232], [0, 0.234]], trim);
  const teeth = new T.InstancedMesh(new T.ConeGeometry(0.009, 0.022, 4), trim, 16),
    m = new T.Matrix4();
  for (let k = 0; k < 16; k++) teeth.setMatrixAt(k, m.makeRotationZ(-PI / 2).setPosition(0.095, 0.011, 0).premultiply(new T.Matrix4().makeRotationY((k * PI) / 8)));
  at.add(teeth);
}
// 瓦爾的鋼心塔盾，斜背在身後。湖水和鹽霜把邊緣蝕得泛白，舊布條遮著徽記。
// 盾心有兩道細劍刺出的直槽，第二道往上偏十五度。
function shield(socket) {
  const s = new T.Shape(),
    [w, h] = [0.31, 0.56];
  s.moveTo(-w, -h + 0.16);
  s.quadraticCurveTo(-w * 0.8, -h, 0, -h - 0.05);
  s.quadraticCurveTo(w * 0.8, -h, w, -h + 0.16);
  s.lineTo(w, h - 0.08);
  s.quadraticCurveTo(0, h + 0.07, -w, h - 0.08);
  s.closePath();
  const at = group(socket, 0, 0.02, -0.06, -0.085);
  at.rotation.set(0.15, PI, 0.2);
  // 兩側往前彎，貼著背。
  const bend = (g) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - 0.55 * p.getX(i) ** 2);
    g.computeVertexNormals();
    return g;
  };
  const slab = new T.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 14 });
  at.add(new T.Mesh(bend(slab), new T.MeshStandardMaterial({ color: 0x8b949b, roughness: 0.5, metalness: 0.65 })));
  // 盾面用一片格狀的薄面，才彎得順。
  const face = new T.PlaneGeometry(2 * w - 0.05, 2 * h - 0.2, 12, 1);
  face.translate(0, 0.005, 0.0325);
  at.add(
    new T.Mesh(
      bend(face),
      new T.MeshStandardMaterial({
        roughness: 0.55,
        metalness: 0.45,
        map: canvas(512, (c) => {
          // 畫布是正方形，盾面高寬約為 1.65 比 1。
          c.scale(512 / 0.57, 512 / 0.92);
          c.translate(0.285, 0.46);
          c.fillStyle = '#7d8890';
          c.fillRect(-0.3, -0.5, 0.6, 1);
          for (const [x, y, r] of [[-0.28, -0.4, 0.2], [0.3, 0.1, 0.22], [-0.3, 0.36, 0.24], [0.2, 0.46, 0.2], [0.24, -0.46, 0.18]]) {
            const g = c.createRadialGradient(x, y, 0, x, y, r);
            g.addColorStop(0, '#dfe4e2cc');
            g.addColorStop(1, '#dfe4e200');
            c.fillStyle = g;
            c.fillRect(-0.3, -0.5, 0.6, 1);
          }
          c.strokeStyle = '#4d565d';
          c.lineWidth = 0.008;
          c.strokeRect(-0.25, -0.425, 0.5, 0.85);
          c.fillStyle = '#8d7f6c';
          c.beginPath();
          for (const [x, y] of [[-0.285, -0.33], [0.285, -0.25], [0.285, -0.16], [-0.285, -0.24]]) c.lineTo(x, y);
          c.fill();
          for (const [x, y, a] of [[-0.035, 0.05, PI / 2], [0.05, 0.045, PI / 2 - PI / 12]]) {
            c.save();
            c.translate(x, y);
            c.rotate(a);
            // 兩頭尖的深槽，一側翻起一道亮邊。
            for (const [color, dy, half] of [['#c3ccd1', 0.005, 0.0115], ['#1b1f23', 0, 0.009]]) {
              c.fillStyle = color;
              c.beginPath();
              for (const [u, v] of [[-0.14, 0], [-0.1, half], [0.11, half], [0.14, 0], [0.11, -half], [-0.1, -half]]) c.lineTo(u, v + dy);
              c.fill();
            }
            c.restore();
          }
        }),
      }),
    ),
  );
}
// 製輪院的工作桌：一塊厚木板、兩副木架、攤開的工圖和靠著的車輪。
function table(root) {
  const b = new Batch(),
    oak = 0xa86c3a;
  b.b(wood, oak, 0, 0.84, 0, 1.9, 0.08, 0.95);
  for (const s of [-1, 1]) {
    for (const d of [-1, 1]) b.beam(wood, 0x74451f, [s * 0.72, 0, d * 0.4], [s * 0.72, 0.8, d * 0.12], 0.085);
    b.b(wood, 0x74451f, s * 0.72, 0.36, 0, 0.07, 0.07, 0.56);
    b.b(metal, 0x4a3a30, s * 0.94, 0.84, 0, 0.02, 0.09, 0.96);
  }
  b.b(wood, 0x74451f, 0, 0.36, 0, 1.44, 0.07, 0.07);
  b.b(bronze, brass, 0.52, 0.892, 0.2, 0.5, 0.012, 0.045, 0.5);
  wheel(b, -1.2, 0.5, -0.3, 0.5, PI / 2 - 0.2, 10);
  b.finish(root, false);
  const paper = new T.Mesh(
    new T.PlaneGeometry(0.98, 0.66),
    new T.MeshStandardMaterial({
      roughness: 0.92,
      side: T.DoubleSide,
      map: canvas(512, (c) => {
        c.fillStyle = '#e6d6ae';
        c.fillRect(0, 0, 512, 512);
        c.strokeStyle = '#3d5f78';
        c.lineWidth = 3;
        // 五套裝備的草圖，以五個齒輪表示。
        for (let i = 0; i < 5; i++) {
          const x = 92 + (i % 3) * 164 + (i > 2 ? 82 : 0),
            y = i > 2 ? 356 : 150;
          for (const r of [16, 44, 58]) {
            c.beginPath();
            c.arc(x, y, r, 0, 2 * PI);
            c.stroke();
          }
          for (let k = 0; k < 10; k++) {
            const a = (k * PI) / 5;
            c.beginPath();
            c.moveTo(x + 16 * cos(a), y + 16 * sin(a));
            c.lineTo(x + 68 * cos(a), y + 68 * sin(a));
            c.stroke();
          }
          c.fillStyle = '#6b5a3c';
          for (let k = 0; k < 3; k++) c.fillRect(x - 50, y + 80 + k * 12, 100 - k * 22, 3);
        }
        c.strokeRect(14, 14, 484, 484);
      }),
    }),
  );
  paper.rotation.set(-PI / 2, 0, 0.14);
  paper.position.set(-0.16, 0.888, 0);
  const gifts = group(root);
  gifts.name = 'gifts';
  gifts.add(paper);
  flask(gifts, 0.66, 0.88, -0.24);
}
// 染坊的貨台：垂著三塊靛藍布，台面上排著幾瓶桐油。
function dyeing(root) {
  const b = new Batch(),
    oak = 0x9a6a3e;
  b.b(wood, oak, 0, 0.84, 0, 1.9, 0.07, 0.9);
  for (const s of [-1, 1]) for (const d of [-1, 1]) b.b(wood, 0x6b431f, s * 0.86, 0.41, d * 0.36, 0.08, 0.82, 0.08);
  b.b(wood, 0x6b431f, 0, 0.2, 0, 1.7, 0.05, 0.7);
  for (const s of [-1, 1]) b.b(wood, 0x6b431f, s * 0.86, 1.5, -0.36, 0.06, 1.3, 0.06);
  b.b(wood, 0x6b431f, 0, 2.13, -0.36, 1.86, 0.06, 0.06);
  b.finish(root, false);
  const bolt = (color, x, w, drop) => {
      // 布搭在橫桿上，下襬有一點波。
      const g = new T.PlaneGeometry(w, drop, 10, 8),
        p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, 0.035 * sin(p.getX(i) * 17) * (0.5 - p.getY(i) / drop));
      g.computeVertexNormals();
      const m = new T.Mesh(g, new T.MeshStandardMaterial({ color, roughness: 0.94, side: T.DoubleSide }));
      m.position.set(x, 2.13 - drop / 2, -0.33);
      root.add(m);
    },
    glass = new T.MeshStandardMaterial({ color: 0x9c4a22, roughness: 0.2, metalness: 0.1 }),
    cork = new T.MeshStandardMaterial({ color: 0xb58a5a, roughness: 0.9 }),
    silk = new T.MeshStandardMaterial({ color: 0xb01c2c, roughness: 0.6 }),
    body = new T.LatheGeometry([[0, 0], [0.05, 0], [0.056, 0.02], [0.054, 0.12], [0.022, 0.16], [0.02, 0.2]].map((q) => new T.Vector2(...q)), 14);
  bolt(0x22386f, -0.56, 0.52, 1.02);
  bolt(0x2f5596, 0, 0.5, 0.9);
  bolt(0x17284f, 0.56, 0.52, 1.1);
  for (let i = 0; i < 5; i++) {
    const at = group(root, i, -0.5 + i * 0.2, 0.876, 0.18 + 0.05 * (i % 2));
    at.add(new T.Mesh(body, glass));
    const top = new T.Mesh(new T.CylinderGeometry(0.018, 0.018, 0.03, 8), cork);
    top.position.y = 0.212;
    // 瓶頸纏一圈紅絲。
    const tie = new T.Mesh(new T.TorusGeometry(0.024, 0.006, 5, 14).rotateX(PI / 2), silk);
    tie.position.y = 0.176;
    at.add(top, tie);
  }
  for (let i = 0; i < 3; i++) {
    const roll = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 0.62, 14).rotateX(PI / 2), new T.MeshStandardMaterial({ color: [0x22386f, 0x41669f, 0x8d2a3a][i], roughness: 0.95 }));
    roll.position.set(0.56 + (i % 2) * 0.15 + (i === 2 ? -0.07 : 0), 0.95 + (i === 2 ? 0.12 : 0), 0);
    root.add(roll);
  }
}
// 漁具鋪的攤台：後面一架釣竿和一排冷銀小鈴，台上是線軸、浮標和一盤麻繩。
function tackling(root) {
  const b = new Batch(),
    oak = 0x8d6a48,
    dark = 0x54402c,
    silver = new T.MeshStandardMaterial({ color: 0xd6e4ea, roughness: 0.2, metalness: 0.85 });
  for (let k = 0; k < 6; k++) b.b(wood, k % 2 ? oak : 0x97734f, 0, 0.84, -0.375 + k * 0.15, 1.9, 0.06, 0.142);
  for (const s of [-1, 1]) {
    for (const d of [-1, 1]) b.b(wood, dark, s * 0.86, 0.4, d * 0.36, 0.08, 0.8, 0.08);
    b.b(wood, dark, s * 0.86, 1.52, -0.36, 0.06, 1.32, 0.06);
  }
  b.b(wood, dark, 0, 0.22, 0, 1.7, 0.05, 0.7);
  b.b(wood, dark, 0, 2.15, -0.36, 1.86, 0.06, 0.06);
  b.b(wood, dark, 0, 1.5, -0.36, 1.7, 0.045, 0.045);
  // 斜靠在架上的六根竿子，尾端包著軟木。
  for (let k = 0; k < 6; k++) {
    const x = -0.72 + k * 0.13;
    b.beam(wood, [0xb58a4e, 0x7d4f2c, 0xc49a58][k % 3], [x, 0.24, 0.02], [x + 0.1, 2.72 + (k % 3) * 0.12, -0.44], 0.014);
    b.beam(matte, 0xc9a06a, [x + 0.004, 0.3, 0.01], [x + 0.018, 0.68, -0.06], 0.034);
  }
  // 線軸、紅白浮標和一盤麻繩。
  for (let k = 0; k < 4; k++) {
    const x = -0.68 + k * 0.17;
    b.add(round, wood, 0xb08250, x, 0.885, 0.26, 0.055, 0.015, 0.055);
    b.add(round, matte, [0xe6e0cf, 0x3f7f9a, 0xb5402f, 0x2f4a5c][k], x, 0.925, 0.26, 0.042, 0.07, 0.042);
    b.add(round, wood, 0xb08250, x, 0.965, 0.26, 0.055, 0.015, 0.055);
  }
  for (let k = 0; k < 5; k++) {
    const x = 0.02 + k * 0.1;
    b.add(ball, matte, k % 2 ? 0xc23b2c : 0xf0eadc, x, 0.9, 0.3 - (k % 2) * 0.08, 0.034, 0.04, 0.034);
    b.add(round, matte, 0x5c3a22, x, 0.95, 0.3 - (k % 2) * 0.08, 0.006, 0.07, 0.006);
  }
  for (let k = 0; k < 4; k++) b.add(ring, matte, 0xb99a63, 0.7, 0.885 + k * 0.032, 0.14, 0.15, 0.15, 0.32, 0, PI / 2);
  // 掛在架上的網，搭著兩片軟木。
  for (let k = 0; k < 7; k++) b.beam(matte, 0x7f8f86, [0.34 + k * 0.075, 1.48, -0.33], [0.42 + k * 0.06, 0.98, -0.3], 0.008);
  for (let k = 0; k < 5; k++) b.beam(matte, 0x7f8f86, [0.35 + k * 0.012, 1.4 - k * 0.095, -0.325], [0.8 - k * 0.006, 1.4 - k * 0.095, -0.325], 0.008);
  b.finish(root, false);
  const bell = new T.LatheGeometry([[0.001, 0.075], [0.016, 0.073], [0.024, 0.05], [0.029, 0.02], [0.042, 0], [0.039, 0], [0.026, 0.018], [0.02, 0.05]].map((q) => new T.Vector2(...q)), 20);
  for (let k = 0; k < 7; k++) {
    const g = group(root, k, -0.2 + k * 0.15, 1.86 - 0.05 * (k % 2), -0.32),
      cord = new T.Mesh(new T.CylinderGeometry(0.003, 0.003, 0.24 + 0.05 * (k % 2), 5), new T.MeshStandardMaterial({ color: 0x39708f, roughness: 0.9 })),
      tongue = new T.Mesh(new T.SphereGeometry(0.009, 10, 8), silver);
    cord.position.y = 0.2;
    tongue.position.y = -0.004;
    g.add(new T.Mesh(bell, silver), cord, tongue);
  }
}
// 噴泉邊的五管銅鐘。架子靠左那根柱子上掛著音叉。
function chiming(root) {
  const b = new Batch(),
    oak = 0x6b4c30,
    copper = new T.MeshStandardMaterial({ color: 0xc98a4e, roughness: 0.24, metalness: 0.9 });
  for (const s of [-1, 1]) {
    b.b(wood, oak, s * 0.72, 0.86, 0, 0.075, 1.72, 0.075);
    b.b(wood, oak, s * 0.72, 0.04, 0, 0.1, 0.08, 0.52);
    for (const d of [-1, 1]) b.beam(wood, oak, [s * 0.72, 0.07, d * 0.24], [s * 0.72, 0.5, 0], 0.04);
  }
  b.b(wood, 0x7f5c3c, 0, 1.75, 0, 1.68, 0.09, 0.12);
  b.b(wood, oak, 0, 0.42, 0, 1.4, 0.05, 0.05);
  for (let k = 0; k < 5; k++) {
    const x = -0.5 + k * 0.25,
      long = 1 - k * 0.13;
    b.add(round, copper, 0xffffff, x, 1.62 - long / 2, 0, 0.03, long, 0.03);
    b.add(ring, metal, 0x8a6a3a, x, 1.6, 0, 0.034, 0.034, 0.5, 0, PI / 2);
    b.beam(matte, 0xd9cba6, [x, 1.62, 0], [x, 1.72, 0], 0.006);
  }
  // 木牌和兩根包了布頭的小槌。
  b.b(wood, 0xb08a58, 0.93, 1.12, 0.02, 0.32, 0.24, 0.02, 0, 0, -0.03);
  for (const [i, x] of [-0.2, -0.08].entries()) {
    b.beam(wood, 0x9c7446, [x, 0.462, -0.02], [x + 0.03, 0.462, 0.34], 0.012);
    b.add(ball, matte, i ? 0xb5402f : 0x2f4a5c, x + 0.03, 0.47, 0.36, 0.03, 0.03, 0.03);
  }
  // 音叉：兩根齒一根柄。拿走以後就空著。
  const fork = group(root, -0.8, 1.2, 0.05);
  fork.name = 'gifts';
  const steel = new T.MeshStandardMaterial({ color: 0xdfe6ea, roughness: 0.16, metalness: 0.95 });
  for (const [x, y, h] of [[-0.02, 0.07, 0.16], [0.02, 0.07, 0.16], [0, -0.09, 0.12]]) {
    const m = new T.Mesh(new T.CylinderGeometry(0.0055, 0.0055, h, 10), steel);
    m.position.set(x, y, 0);
    fork.add(m);
  }
  const bend = new T.Mesh(new T.TorusGeometry(0.02, 0.0055, 8, 16, PI), steel);
  bend.position.y = -0.01;
  bend.rotation.z = PI;
  fork.add(bend);
  b.finish(root, false);
}
// 銀器店的攤台：深藍絨布上擺護手扣和銀盤，旁邊一排封蠟的小瓷罐。
function silverware(root) {
  const b = new Batch(),
    oak = 0x5e3f28,
    silver = new T.MeshStandardMaterial({ color: 0xdfe3e6, roughness: 0.16, metalness: 0.92 }),
    china = new T.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.18, metalness: 0 }),
    velvet = new T.MeshStandardMaterial({ color: 0x24365e, roughness: 1 });
  b.b(wood, oak, 0, 0.42, 0, 1.8, 0.8, 0.7);
  for (let k = 0; k < 4; k++) b.b(wood, 0x744f33, -0.66 + k * 0.44, 0.42, 0.355, 0.36, 0.62, 0.02);
  b.b(velvet, 0xffffff, 0, 0.84, 0, 1.92, 0.04, 0.82);
  b.b(velvet, 0xffffff, 0, 0.76, 0.415, 1.92, 0.16, 0.012);
  b.b(metal, 0xb89a5a, 0, 0.69, 0.42, 1.92, 0.014, 0.014);
  // 後排的階梯架，立著三只銀盤。
  b.b(wood, oak, -0.3, 0.95, -0.27, 1.1, 0.18, 0.2);
  for (let k = 0; k < 3; k++) {
    const x = -0.66 + k * 0.36;
    b.add(round, silver, 0xffffff, x, 1.17, -0.28, 0.14 - 0.012 * k, 0.012, 0.14 - 0.012 * k, 0, PI / 2 - 0.22);
    b.add(ring, silver, 0xffffff, x, 1.17, -0.268, 0.115 - 0.01 * k, 0.115 - 0.01 * k, 0.1, 0, -0.22);
  }
  // 前排的護手扣，兩兩成對。
  for (let k = 0; k < 6; k++) {
    const x = -0.78 + k * 0.15,
      z = 0.1 + 0.13 * (k % 2);
    b.add(ring, silver, 0xffffff, x, 0.872, z, 0.044, 0.03, 0.16, 0.3 * k, PI / 2);
    b.b(silver, 0xffffff, x, 0.872, z, 0.012, 0.01, 0.06, 0.3 * k);
  }
  // 白瓷補釉膏：矮胖小罐，紅蠟封口，繫一圈細繩。
  for (let k = 0; k < 7; k++) {
    const x = 0.3 + (k % 4) * 0.155 + (k > 3 ? 0.075 : 0),
      z = k > 3 ? 0.2 : 0.02;
    b.add(ball, china, 0xffffff, x, 0.918, z, 0.056, 0.056, 0.056);
    b.add(round, china, 0xffffff, x, 0.972, z, 0.034, 0.024, 0.034);
    b.add(round, matte, 0xa8372c, x, 0.988, z, 0.038, 0.016, 0.038);
    b.add(round, matte, 0xc9a96a, x, 0.96, z, 0.037, 0.006, 0.037);
  }
  b.finish(root, false);
}
// 洛安的鐵輪貨車：空車斗、一對鐵箍大輪、纏著紅油布的推柄。前面是局部的 +z。
export function handcart(root) {
  const b = new Batch(),
    oak = 0x94673a,
    dark = 0x5f4022,
    steel = 0x565a60;
  for (let k = 0; k < 7; k++) b.b(wood, k % 2 ? oak : 0x8a5f34, -0.45 + k * 0.15, 0.7, 0, 0.14, 0.045, 1.5);
  for (const s of [-1, 1]) {
    b.b(wood, dark, s * 0.53, 0.86, 0, 0.05, 0.28, 1.5);
    b.beam(wood, dark, [s * 0.4, 0.66, -0.7], [s * 0.34, 1.02, -1.55], 0.065);
    b.b(metal, steel, s * 0.565, 0.72, 0, 0.02, 0.05, 1.52);
    for (const d of [-0.6, 0.6]) b.b(metal, steel, s * 0.565, 0.86, d, 0.02, 0.3, 0.05);
    wheel(b, s * 0.68, 0.46, 0.05, 0.46, PI / 2, 10);
    b.b(wood, dark, s * 0.42, 0.33, -0.62, 0.06, 0.66, 0.06);
  }
  b.b(wood, dark, 0, 0.86, 0.74, 1.06, 0.28, 0.05);
  b.b(metal, steel, 0, 0.46, 0.05, 1.4, 0.06, 0.06);
  b.b(wood, dark, 0, 1.02, -1.55, 0.86, 0.06, 0.06);
  // 紅油布和貨運清單。
  for (const x of [-0.2, 0.2]) b.b(matte, 0xb3261e, x, 1.02, -1.55, 0.2, 0.078, 0.078);
  for (let k = 0; k < 4; k++) b.b(matte, k % 2 ? 0xe8dcc0 : 0xd9caa6, 0.42, 0.9 - k * 0.004, -1.51 - k * 0.006, 0.13, 0.19, 0.006, 0, 0.06);
  // 車斗裡只有一捲麻繩和兩塊墊木。
  for (let k = 0; k < 3; k++) b.add(ring, matte, 0xb99a63, -0.24, 0.74 + k * 0.035, 0.42, 0.17, 0.17, 0.3, 0, PI / 2);
  b.b(wood, 0x7a5430, 0.2, 0.755, 0.35, 0.36, 0.08, 0.1, 0.3);
  b.b(wood, 0x7a5430, 0.16, 0.755, 0.05, 0.34, 0.08, 0.1, -0.2);
  b.finish(root, false);
}
async function lookout(root) {
  const { whole, parts, instanced } = await restore('telescope', await forged('telescope'));
  const one = (geo, mat) => {
    const m = new T.InstancedMesh(geo, mat, 1);
    m.setMatrixAt(0, new T.Matrix4());
    root.add(m);
  };
  for (const { geo, mat } of whole.length ? whole : parts) one(geo, mat);
  if (!whole.length)
    for (const { geo, mat, rel, arr, count } of instanced) {
      const m = new T.InstancedMesh(geo, mat, count);
      for (let k = 0; k < count; k++) m.setMatrixAt(k, rel.clone().multiply(new T.Matrix4().fromArray(arr, k * 16)));
      root.add(m);
    }
}

export function createFolk({ scene, sun, ground, admit }) {
  const crowd = group(scene);
  crowd.name = 'floor43_folk';
  // runner 只在該出現的夜裡出現，見 appear()。
  const cast = [...people, ...things, runner, ...guards, cloak].map((spec) => ({
    spec,
    at: { x: spec.x, y: spec.y ?? ground.heightAt(spec) ?? 0, z: spec.z },
    yaw: spec.yaw,
    state: 'away',
    gone: !!spec.gone,
    away: Infinity,
    // 說話的對象。
    heed: null,
    // 要換去的地方，以及坐在車上時由誰決定位置。
    move: null,
    ride: null,
    // 演小劇場的時候：原本站的地方、眼睛看著誰、走去哪裡、是不是正在說話。
    home: null,
    gaze: null,
    walk: null,
    voice: false,
    course: 0,
    phase: 0,
    age: spec.x % 7,
  }));
  const find = (id) => cast.find((c) => c.spec.id === id);
  let veil = null;
  // 小劇場的道具，和人畫在同一層。
  const extras = new Set();

  const store = createAssets({ base: import.meta.url, manifest: './asset-manifest.json' });
  async function summon(c) {
    c.state = 'coming';
    const root = new T.Group(),
      { spec } = c;
    root.name = 'floor43_' + spec.id;
    try {
      if (spec.model) {
        // 本層專屬的模型放在資產倉，全塔共用的就在站上。
        const own = !spec.model.startsWith('../'),
          url = own ? await store.blobUrl(spec.model) : new URL(spec.model, import.meta.url).href;
        const made = await loadModelFromUrl(url, { targetHeight: spec.height, role: spec.tune, frustumCulled: false });
        if (own) store.release(url);
        if (!made) throw Error('model unavailable');
        root.add(made.group);
        if (spec.shield && made.backSocket) shield(made.backSocket);
        if (spec.id === 'rowan') c.gear = createCarter(made);
        if (spec.id === 'gareth' || spec.lamp) halberd(root, made);
        if (spec.lamp) lantern(root, made);
        if (spec.grey) robe(root, made);
        c.pose = made.updatePose;
        c.bones = made.bones;
        if (!c.pose && made.animations.length) {
          c.mixer = new T.AnimationMixer(made.model);
          const clip = (name) => made.animations.find((a) => a.name === name);
          c.idle = c.mixer.clipAction(clip('Idle') ?? made.animations[0]).play();
          c.talk = clip('Talk') && c.mixer.clipAction(clip('Talk'));
          c.step = clip('Walk') && c.mixer.clipAction(clip('Walk'));
          c.perch = clip('Ride') && c.mixer.clipAction(clip('Ride'));
          c.habit = clip('Gesture') && c.mixer.clipAction(clip('Gesture'));
          c.itch = c.age + 7 + (Math.abs(spec.x) % 7);
        }
      } else if (spec.id === 'telescope') await lookout(root);
      else if (spec.id === 'dyer') dyeing(root);
      else if (spec.id === 'tackle') tackling(root);
      else if (spec.id === 'silver') silverware(root);
      else if (spec.id === 'wagon') handcart(root);
      else if (spec.id === 'chimes') chiming(root);
      else table(root);
      c.body = createFigure(root, spec.model ? { wide: 0.7, tall: 1.9 } : { wide: 1.6, tall: 1.6 });
      c.body.dress();
      c.body.plant(c.at, c.yaw, sun);
      root.visible = false;
      crowd.add(root);
      crowd.updateMatrixWorld(true);
      admit(root, () => (c.state = 'here'));
    } catch (e) {
      // 模型下載失敗時人不出現，對話和任務照常。走遠再回來會重試。
      console.warn('[floor-043] folk', spec.id, e);
      c.state = 'missing';
    }
  }
  // 站著、說話、走路、坐車，閒著的時候偶爾做一下習慣動作。換的時候淡過去。
  function act(c) {
    let next = c.ride && c.perch ? 'perch' : c.walk ? 'step' : c.heed || c.voice ? 'talk' : 'idle';
    if (next === 'idle' && c.habit && c.age > c.itch) {
      const long = c.habit.getClip().duration;
      if (c.age < c.itch + long - 0.25) next = 'habit';
      else c.itch = c.age + 15 + (Math.abs(c.spec.x) % 9);
    }
    if (next === (c.doing ?? 'idle')) return;
    const from = c[c.doing ?? 'idle'] ?? c.idle,
      to = c[next] ?? c.idle;
    c.doing = next;
    if (from === to || !to) return;
    to.reset().fadeIn(0.25).play();
    from.fadeOut(0.25);
  }
  return {
    // 說話時看著對方。to 為 null 表示說完了。
    attend(id, to) {
      const c = find(id);
      if (!c?.spec.model) return;
      c.heed = to;
    },
    // ---- 小劇場 ----
    // 借去別的地方站，演完還回來。這段時間別處安排的位置先記著。
    loan(id, spot, now = false) {
      const c = find(id);
      if (!c || c.ride) return false;
      // 還沒回到家又被借走的，家是正要回去的那個地方。
      const { x, y, z, yaw } = c.move ?? c.spec;
      c.home ??= { x, y, z, yaw };
      c.move = { ...spot };
      c.rush = now;
      return true;
    },
    restore(id, now = false) {
      const c = find(id);
      Object.assign(c, { gaze: null, walk: null, voice: false });
      if (!c.home) return;
      const same = c.spec.x === c.home.x && c.spec.z === c.home.z;
      c.move = same ? null : c.home;
      if (same) c.spec.yaw = c.home.yaw;
      c.home = null;
      c.rush = now;
    },
    loaned: (id) => !!find(id)?.home,
    // 已經站到借去的地方了沒有。
    set: (id) => find(id).state === 'here' && !find(id).move,
    stroll(id, to, pace = 1.15) {
      find(id).walk = { ...to, pace };
    },
    gaze(id, to) {
      find(id).gaze = to;
    },
    voice(id, on) {
      find(id).voice = on;
    },
    prop(body, on) {
      if (on) extras.add(body);
      else extras.delete(body);
      body.root.visible = on;
    },
    // 看望遠鏡時不畫鏡筒。
    veil(id) {
      veil = id;
    },
    state: (id) => find(id).state,
    // 正在跟誰說話。
    heeding: (id) => find(id).heed,
    // 現在站在哪裡。劇情裡會換地方，不能看名冊上的座標。
    spot: (id) => find(id)?.at ?? null,
    // 只在某些時候才在場的人。
    appear(id, on) {
      find(id).gone = !on;
    },
    // 換一個地方站。正被看著的時候不動，等對方走開或轉過身去。
    station(id, spot, now = false) {
      const c = find(id);
      if (c.home) return void (c.home = { ...spot });
      c.move = c.spec.x === spot.x && c.spec.z === spot.z ? null : spot;
      c.rush = now;
    },
    // 坐上車。at() 傳回位置、朝向和身體壓低多少，傳 null 就下車。
    // 巡夜的人也這樣走，at() 另外帶著 pace 和 phase。
    seat(id, at) {
      find(id).ride = at;
    },
    // 音叉拿走了沒有。
    unhook(gone) {
      const fork = find('chimes').body?.root.getObjectByName('gifts');
      if (fork) fork.visible = !gone;
    },
    // 工圖和油壺收下以後桌上就不再有。
    take(gone) {
      const gifts = find('desk').body?.root.getObjectByName('gifts');
      if (gifts) gifts.visible = !gone;
    },
    leave() {
      veil = null;
      for (const c of cast) {
        if (c.heed) this.attend(c.spec.id, null);
        if (c.body) c.body.root.visible = false;
      }
      for (const o of extras) o.root.visible = false;
    },
    // 傳回有沒有人出現、離開或轉身。
    advance(dt, eye, lively, camera) {
      let changed = false;
      for (const c of cast) {
        const ride = c.ride?.(),
          spot = ride ?? c.at;
        c.away = hypot(spot.x - eye.x, spot.z - eye.z, spot.y > 20 || eye.y > 60 ? spot.y - eye.y : 0);
        if (c.move && !c.heed && !c.ride) {
          const seen = (p) => (p.x - eye.x) * -sin(camera.rotation.y) + (p.z - eye.z) * -cos(camera.rotation.y) > -1;
          // 要去的地方也得沒人看著，不然會憑空冒出來。
          // 去演小劇場的人，隔著六十公尺換位置就看不出來。
          const far = c.home ? 60 : SEEN,
            bare = hypot(c.move.x - eye.x, c.move.z - eye.z) > far || !seen(c.move);
          if (c.rush || c.state !== 'here' || (bare && (c.away > far || (c.away > 5 && !seen(c.at))))) {
            c.walk = null;
            Object.assign(c.spec, { x: c.move.x, y: c.move.y, z: c.move.z, yaw: c.move.yaw });
            Object.assign(c.at, { x: c.move.x, y: c.move.y ?? ground.heightAt(c.move) ?? 0, z: c.move.z });
            c.yaw = c.move.yaw;
            c.move = null;
            // 身體也得一起搬，不然會一直拿原來的位置判斷看不看得到。
            c.body?.plant(c.at, c.yaw, sun);
            ground.shift(c.spec.id, c.spec);
            c.away = hypot(c.at.x - eye.x, c.at.z - eye.z, c.at.y > 20 || eye.y > 60 ? c.at.y - eye.y : 0);
            changed = true;
          }
        }
        if (c.state === 'away' && c.away < NEAR && !c.gone) summon(c);
        if (c.state === 'missing' && c.away > NEAR + 40) c.state = 'away';
        if (c.state !== 'here') continue;
        // 車會一下子換到遠處，先放到新的位置，再看有沒有在畫面裡。
        if (ride) c.body.plant(ride, ride.yaw, sun);
        const { root } = c.body,
          // 灰袍先載入好等著，走出來才看得到。
          show = c.away < SEEN && !c.gone && !(c.spec.grey && !ride) && veil !== c.spec.id && !!c.body.patch(camera);
        if (root.visible !== show) {
          root.visible = show;
          changed = true;
        }
        if (!show) continue;
        c.body.cast(c.away < SHADED);
        let pace = 0;
        if (c.walk && !ride) {
          const dx = c.walk.x - c.at.x,
            dz = c.walk.z - c.at.z,
            left = hypot(dx, dz);
          pace = lively ? Math.min(c.walk.pace, left / Math.max(dt, 1e-3)) : 0;
          const go = lively ? Math.min(left, pace * dt) : left;
          if (left > 1e-4) {
            c.at.x += (dx / left) * go;
            c.at.z += (dz / left) * go;
          }
          c.at.y = ground.heightAt(c.at) ?? c.at.y;
          c.phase += go * 4.4;
          changed = true;
          if (left - go < 0.02) {
            c.walk = null;
            Object.assign(c.spec, { x: c.at.x, z: c.at.z });
            ground.shift(c.spec.id, c.spec);
          } else c.course = atan2(dx, dz);
        }
        act(c);
        const look = c.heed ?? (c.walk ? null : c.gaze),
          want = look ? atan2(look.x - c.at.x, look.z - c.at.z) : c.walk ? c.course : c.spec.yaw,
          turn = wrap(want - c.yaw);
        if (Math.abs(turn) > 0.004) {
          c.yaw = wrap(c.yaw + turn * (1 - Math.exp(-6 * dt)));
          changed ||= !lively;
        }
        if (lively) {
          c.age += dt;
          c.gear?.before();
          c.mixer?.update(dt);
          if (c.pose) {
            const going = ride?.pace ?? pace;
            c.pose({ time: c.age, speed: going > 2.4 ? 1 : going > 0.05 ? 0.5 : 0, walkPhase: ride?.phase ?? c.phase });
            // 提燈的手抬著，不跟著步子甩。
            if (c.spec.lamp) Object.assign(c.bones.rightArm.rotation, { x: -0.42, z: -0.12 }), (c.bones.rightForeArm.rotation.x = -0.95);
            if (!c.walk && (c.heed || c.voice)) {
              c.bones.rightArm.rotation.x -= 0.28 + 0.1 * sin(c.age * 2.3);
              c.bones.rightForeArm.rotation.x -= 0.75 + 0.2 * sin(c.age * 3.1);
              c.bones.head.rotation.x += 0.05 * sin(c.age * 3.7);
            }
          }
          c.gear?.after(c.age, dt, ride);
        }
        if (ride) changed = true;
        else c.body.plant(c.at, c.yaw, sun);
      }
      for (const o of extras) {
        o.root.visible = true;
        o.plant(o.spot, o.spot.yaw, sun);
        if (o.live) changed = true;
      }
      return changed;
    },
    patches: (view) => [...cast.map((c) => c.body), ...extras].filter((o) => o?.root.visible).map((o) => o.patch(view)),
    dispose() {
      for (const c of cast) c.body?.dispose();
      crowd.removeFromParent();
    },
  };
}
