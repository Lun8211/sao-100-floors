// 紫藤城的早市和廣場小物件：蜜餅攤、布料攤、寄售花廊、公益攤的台子、花苞噴泉、公告圓框、郵筒、測繪台、收發木箱、站牌和日晷。
// 位置、碰撞和走近能做的事都照原本的，只有樣子是新的。全部併進房子那一塊幾何，不多畫一次。
import { T } from './kit.js';
import { gate, step } from './layout.js';
import { consignBox, notice, springs, world } from './city2-plan.js';
import { booths, desk } from './stall-plan.js';
import { box as chest, stops, table } from './way-plan.js';
import { placeOf } from './plot-plan.js';

const { sin, cos, abs, min, max, floor, PI } = Math;
const TAU = PI * 2;
const WOOD = 1, STONE = 2, TILE = 3, GLASS = 4, CLOTH = 5, BLOOM = 7, PAPER = 8;
const metal = (m = 0.85, r = 0.32) => ({ metal: m, rough: r });
const OAK = 0x6e4a33, DARK = 0x46302a, BARK = 0x6b4f3f, PALE = 0xa9794f, BRONZE = 0xb07a3a, GOLD = 0xe0ac4e, COPPER = 0xc46f42, VERDIGRIS = 0x5fa08c, IRON = 0x45434c, IVORY = 0xefe6d8, ROCK = 0xb3acb0;
// 五條街的顏色，和花色裡的五條街一致。
const STREET = [0xe0b04a, 0x5f8fe0, 0x7ab878, 0xe0606e, 0xe09a62];

export function furnish({ k, shapes, out, flap, pend, spin, eaves, hang, steams }) {
  const { go, box, cyl, ball, ring, turned, sleek, tube, plate } = shapes;
  const slab = (w, d, t, e = 4) => {
    // 圓角的厚板，平放。
    const n = 36,
      p = Array.from({ length: n }, (_, j) => {
        const a = (j / n) * TAU,
          c = cos(a),
          s = sin(a);
        return [(w / 2) * Math.sign(c) * abs(c) ** (2 / e), (d / 2) * Math.sign(s) * abs(s) ** (2 / e)];
      });
    return plate(p, t, 0.012).rotateX(-PI / 2);
  };
  // 兩股絞在一起的藤柱。
  const vine = (x, z, h, r = 0.055, turn = 1.6, y = 0) => {
    for (const s of [0, PI]) k.add(tube(Array.from({ length: 9 }, (_, j) => [x + r * 0.85 * cos(s + (j / 8) * TAU * turn), y - 0.05 + (h * j) / 8, z + r * 0.85 * sin(s + (j / 8) * TAU * turn)]), r, 20, 6), s ? OAK : BARK, { kind: WOOD });
  };
  // 一圈花瓣的盆：角度上起伏，邊緣往上翹。
  const petals = (pts, n, amp, lift, seg = 50) => {
    const g = sleek(pts, seg, pts.length * 4),
      P = g.attributes.position,
      top = Math.max(...pts.map((q) => q[1]));
    for (let j = 0; j < P.count; j++) {
      const x = P.getX(j),
        z = P.getZ(j),
        y = P.getY(j),
        f = abs(cos((Math.atan2(x, z) * n) / 2)) ** 0.7,
        t = max(0, y / top) ** 1.5,
        q = 1 + amp * t * (f - 0.55);
      P.setXYZ(j, x * q, y + lift * t * f, z * q);
    }
    g.computeVertexNormals();
    return g;
  };
  // 一根藤上掛一盞小紙燈。
  const lamp = (x, y, z, r = 0.11, c = 0xffcf86, phase = 0) => {
    const o = pend(0.1, phase);
    k.at(go(x, y, z), () => {
      k.add(cyl(0.008, 0.008, 0.16, 4, 0, -0.08, 0), DARK, o);
      k.add(ball(r, 0, -0.16 - r, 0, 10).scale(1, 1, 1), c, { kind: PAPER, glow: 1, ...o });
    });
  };

  // ---- 望塔街口的兩座攤子：藤架撐起一片花瓣似的薄棚，最高不過三公尺 ----
  for (const s of [-1, 1]) {
    const p = world(1, 122.4, s * 5.9),
      cake = s < 0,
      dye = cake ? [0xf3c566, 0xfff3d8] : [0x3f5fb0, 0xe8ecfb];
    k.at(go(p.x, 0, p.z, -step), () => {
      for (const u of [-1.5, 1.5]) for (const v of [-0.95, 0.95]) vine(u, v, 2.5);
      const arc = (u, lift = 0) => Array.from({ length: 9 }, (_, j) => ((t) => [u, 2.44 + 0.42 * (1 - t * t) + lift, t * 1.28])(j / 4 - 1));
      for (const u of [-1.5, 0, 1.5]) k.add(tube(arc(u, -0.03), 0.032, 16, 5), OAK, { kind: WOOD });
      for (const v of [-0.95, 0.95]) k.add(tube([[-1.7, 2.58, v], [0, 2.64, v], [1.7, 2.58, v]], 0.035, 12, 5), OAK, { kind: WOOD });
      // 棚布一瓣一瓣鼓起來，兩色相間，邊緣剪成花瓣垂下來。
      const n = 9,
        w = 3.5 / n;
      for (let j = 0; j < n; j++) {
        const g = new T.PlaneGeometry(1, 1, 6, 12),
          P = g.attributes.position,
          u0 = -1.75 + (j + 0.5) * w;
        for (let q = 0; q < P.count; q++) {
          const a = P.getX(q) * 2,
            t = P.getY(q) * 2;
          P.setXYZ(q, u0 + (a * w) / 2, 2.43 + 0.42 * (1 - t * t) + 0.055 * (1 - a * a), t * 1.3);
        }
        g.computeVertexNormals();
        k.add(g, dye[j % 2], { kind: CLOTH, rough: 0.95, glow: 0.12 });
        for (const e of [-1, 1]) k.at(go(u0, 2.45, e * 1.3, e < 0 ? PI : 0), () => k.add(plate([[-w / 2, 0], [w / 2, 0], [w / 2, -0.13], [w * 0.28, -0.26], [0, -0.31], [-w * 0.28, -0.26], [-w / 2, -0.13]], 0.008, 0), dye[(j + 1) % 2], { kind: CLOTH, rough: 0.95, move: { type: 'sway', at: [0, 0, 0], axis: [1, 0, 0], rate: 1.4, amp: 0.13, phase: j * 0.7 } }));
      }
      // 攤台：彎木拼的腰身，藤條編花，厚板檯面包銅邊。
      k.add(box(2.4, 0.82, 1.3, 0, 0.46, 0), 0x8a5f41, { kind: WOOD });
      for (const e of [-1, 1]) {
        for (let j = 0; j < 8; j++) for (const q of [-1, 1]) k.add(tube([[-1.2 + j * 0.3 + (q < 0 ? 0.3 : 0), 0.08, e * 0.68], [-1.05 + j * 0.3, 0.47, e * (0.7 + 0.02 * q)], [-1.2 + j * 0.3 + (q < 0 ? 0 : 0.3), 0.86, e * 0.68]], 0.024, 6, 5), q < 0 ? OAK : PALE, { kind: WOOD });
        k.add(box(2.5, 0.06, 0.06, 0, 0.07, e * 0.69), BRONZE, metal());
      }
      k.add(slab(2.85, 1.7, 0.07, 6).translate(0, 0.95, 0), PALE, { kind: WOOD });
      k.add(slab(2.9, 1.75, 0.03, 6).translate(0, 0.9, 0), BRONZE, metal());
      if (cake) {
        // 中間一階木架放蜜罐，兩面檯上都是一疊一疊的蜜餅，靠街心那頭是銅煎鍋。
        k.add(box(1.5, 0.05, 0.34, -0.35, 1.3, 0), OAK, { kind: WOOD });
        for (const u of [-1.02, 0.32]) k.add(box(0.05, 0.32, 0.3, u, 1.15, 0), OAK, { kind: WOOD });
        for (let j = 0; j < 5; j++) {
          const u = -0.95 + j * 0.3;
          k.add(sleek([[0, 0], [0.09, 0], [0.12, 0.08], [0.11, 0.17], [0.065, 0.21], [0.07, 0.23]], 14).translate(u, 1.33, 0), [0xffb02e, 0xf08a1e, 0xffc95a][j % 3], { kind: GLASS, glow: 0.75, rough: 0.1 });
          k.add(cyl(0.085, 0.085, 0.035, 12, u, 1.575, 0), 0xf3e2c0, { kind: CLOTH });
        }
        for (const e of [-1, 1]) for (let j = 0; j < 5; j++) {
          const u = -1.1 + j * 0.37,
            m = 3 + ((j * 2 + (e > 0 ? 1 : 0)) % 4);
          k.add(slab(0.36, 0.36, 0.02, 2).translate(u, 1, e * 0.5), 0xd8c19a, { kind: WOOD });
          for (let q = 0; q < m; q++) {
            k.add(cyl(0.135, 0.145, 0.045, 14, u + 0.012 * sin(q * 4 + j), 1.04 + q * 0.05, e * 0.5), q % 2 ? 0xd9943e : 0xc77a2c, { rough: 0.35 });
          }
          k.add(ball(0.04, u, 1.05 + m * 0.05, e * 0.5, 7), [0xb08ae0, 0xfff0c4][j % 2], { kind: BLOOM });
        }
        k.at(go(0.98, 1, 0), () => {
          k.add(turned([[0, 0.02], [0.32, 0.02], [0.37, 0.1], [0.36, 0.11], [0.3, 0.05], [0, 0.05]], 24), COPPER, metal(0.9, 0.25));
          k.add(new T.CircleGeometry(0.3, 20).rotateX(-PI / 2).translate(0, 0.06, 0), 0x6e3a1c, { rough: 0.2 });
          for (let j = 0; j < 5; j++) k.add(cyl(0.085, 0.09, 0.03, 12, 0.18 * sin(j * 1.256), 0.08, 0.18 * cos(j * 1.256)), 0xe8a650, { rough: 0.35 });
          for (const e of [-1, 1]) k.add(tube([[-0.1, 0.1, e * 0.37], [0, 0.14, e * 0.46], [0.1, 0.1, e * 0.37]], 0.018, 8, 5), BRONZE, metal());
        });
        steams.push([...out({ x: p.x, z: p.z, yaw: -step }, 0.98, 1.15, 0), 0.9, 0.35]);
      } else {
        // 布卷疊成小山，中間的橫桿垂著剛染好的布，從白一路染到深藍。
        const tone = [0xf4f1fb, 0xc3cdf2, 0x8c9fe0, 0x5a70c6, 0x3d4aa0, 0x2b2f74];
        const wrap = [0x7a63c8, 0xe7a6c4, 0x3f5fb0, 0xf0d38a, 0x9fc7a8, 0xb8455e];
        for (const e of [-1, 1]) [[0, 0], [1, 0], [2, 0], [0.5, 1], [1.5, 1], [1, 2]].forEach(([a, b], j) => {
          const u = e * 0.72 - 0.24 + a * 0.24,
            y = 1.1 + b * 0.2;
          k.add(cyl(0.115, 0.115, 1.15, 14).rotateX(PI / 2).translate(u, y, 0), wrap[(j + (e > 0 ? 2 : 0)) % 6], { kind: CLOTH, rough: 0.95 });
          for (const f of [-1, 1]) {
            k.add(cyl(0.04, 0.04, 0.05, 8).rotateX(PI / 2).translate(u, y, f * 0.59), PALE, { kind: WOOD });
            k.add(ring(0.078, 0.01, 12, 3).translate(u, y, f * 0.578), IVORY, { kind: CLOTH });
          }
        });
        k.add(tube([[-1.5, 2.34, 0], [1.5, 2.34, 0]], 0.025, 4, 5), OAK, { kind: WOOD });
        for (let j = 0; j < 6; j++) flap(-1.2 + j * 0.48, 2.34, 0.01 * (j % 2), 0.4, 0.62 + 0.1 * (j % 3), tone[j], 0.05, j * 1.1);
      }
    });
    for (const e of [-1, 1]) for (const v of [-1, 1]) hang(...out({ x: p.x, z: p.z, yaw: -step }, e * 1.72, 2.62, v * 1.2), -step, 0.5, 0.5, 9 + e * 2 + v);
  }

  // ---- 寄售花廊：五道藤圈拱，翹簷瓦頂，簷下一排垂花 ----
  {
    const { hw, hd } = consignBox,
      n = 5,
      wide = (2 * hw) / n;
    k.at(go(consignBox.x, 0, consignBox.z, consignBox.angle), () => {
      k.add(box(2 * hw, 0.24, 2 * hd, 0, 0.1, 0), ROCK, { kind: STONE });
      k.add(box(2 * hw, 3.5, 0.16, 0, 1.95, -hd + 0.1), 0x8a6a80, { kind: WOOD });
      for (const s of [-1, 1]) for (let j = 0; j < 5; j++) for (const q of [-1, 1]) k.add(tube([[s * (hw - 0.08), 0.2, -hd + 0.1 + j * 0.9 + (q < 0 ? 0.9 : 0)], [s * (hw - 0.08 + 0.04 * q), 1.9, -hd + 0.55 + j * 0.9], [s * (hw - 0.08), 3.6, -hd + 0.1 + j * 0.9 + (q < 0 ? 0 : 0.9)]], 0.045, 10, 5), q < 0 ? OAK : BARK, { kind: WOOD });
      for (let j = 0; j <= n; j++) {
        const u = min(hw - 0.12, max(-hw + 0.12, -hw + j * wide));
        vine(u, hd - 0.15, 3.5, 0.085, 1.4, 0.2);
        k.add(ring(0.17, 0.03, 14, 5).rotateX(PI / 2).translate(u, 2.5, hd - 0.15), BRONZE, metal());
        k.add(turned([[0.22, 0.2], [0.24, 0.34], [0.14, 0.44]], 12).translate(u, 0, hd - 0.15), ROCK, { kind: STONE });
      }
      for (let j = 0; j < n; j++) {
        const u = -hw + (j + 0.5) * wide;
        k.add(ring(wide / 2 - 0.06, 0.055, 24, 6, PI).translate(u, 2.65, hd - 0.15), OAK, { kind: WOOD });
        k.add(ring(wide / 2 - 0.2, 0.02, 24, 5, PI).translate(u, 2.65, hd - 0.15), GOLD, metal());
        // 後牆一格一幅染布，顏色由左到右走過五條街。
        flap(u, 3.3, -hd + 0.26, wide - 0.22, 2.3, [0xe9c987, 0x9fb4ee, 0xa8d3ae, 0xe79aa6, 0xe8b894][j], 0.05, j * 1.3);
        // 架上捆好的包裹。
        k.add(box(wide - 0.2, 0.06, 0.7, u, 1.0, -hd + 0.75), PALE, { kind: WOOD });
        for (let q = 0; q < 4; q++) {
          const w = 0.3 + 0.09 * ((j + q * 2) % 3),
            h = 0.22 + 0.08 * ((j * 3 + q) % 3),
            x = u - 0.48 + (q % 3) * 0.46,
            y = 1.03 + h / 2 + (q > 2 ? 0.32 : 0);
          k.add(box(w, h, 0.36, x, y, -hd + 0.75), [0xc79d6c, 0xa9805a, 0xd9bd94, 0x9a87b8][(j + q) % 4], { kind: PAPER });
          k.add(box(0.03, h + 0.012, 0.37, x, y, -hd + 0.75), 0xb04860);
        }
      }
      eaves(hw, hd, 3.72, 0x6d5a80, 0.75, 1.15);
      k.add(plate([[-hd, 4.1], [-hd * 0.55, 4.55], [-0.25, 5.35], [0, 5.5], [0.25, 5.35], [hd * 0.55, 4.55], [hd, 4.1]], 2 * hw, 0).rotateY(PI / 2), 0x6d5a80, { kind: TILE });
      k.add(tube([[-hw - 0.35, 5.72, 0], [-hw * 0.6, 5.5, 0], [0, 5.52, 0], [hw * 0.6, 5.5, 0], [hw + 0.35, 5.72, 0]], 0.08, 24, 6), BRONZE, metal());
      // 玩家市集的記號：兩枚相扣的圓環，掛在正中那道拱下。
      k.at(go(0, 3.42, hd - 0.1), () => {
        for (const q of [-1, 1]) k.add(ring(0.17, 0.028, 22, 6).rotateY(q * 0.35).translate(q * 0.1, -0.35, 0), GOLD, { ...metal(), glow: 0.12, ...pend(0.08) });
        k.add(cyl(0.01, 0.01, 0.2, 4, 0, -0.1, 0), BRONZE, { ...metal(), ...pend(0.08) });
      });
    });
    for (let u = -hw - 0.5, j = 0; u <= hw + 0.5; u += 0.72, j++) hang(...out(consignBox, u, 3.72, hd + 0.95), consignBox.angle, 0.85, 0.35 + 0.4 * abs(sin(j * 1.9)), j + 3);
  }
  // 花廊前面的四張台：老根托著一塊圓角板，前面垂一幅街色的布。
  for (const [j, o] of [...booths, desk].entries()) k.at(go(o.x, 0, o.z, o.yaw), () => {
    const w = 1.34,
      c = [STREET[3], STREET[2], STREET[1], 0x8d6fc4][j];
    k.add(slab(w, 0.62, 0.05, 5).translate(0, 0.885, 0), PALE, { kind: WOOD });
    k.add(slab(w + 0.03, 0.65, 0.022, 5).translate(0, 0.855, 0), BRONZE, metal());
    for (const s of [-1, 1]) for (let q = 0; q < 4; q++) k.add(tube([[s * (0.5 + 0.1 * sin(q * 2.1)), 0, 0.24 * cos(q * 1.57)], [s * (0.42 - 0.02 * q), 0.4, 0.07 * cos(q * 1.57)], [s * (0.47 + 0.05 * sin(q)), 0.85, 0.2 * cos(q * 1.57 + 0.6)]], 0.05 - 0.005 * q, 9, 6), BARK, { kind: WOOD });
    k.add(box(w * 0.66, 0.008, 0.64, 0, 0.917, 0), c, { kind: CLOTH, rough: 0.95 });
    flap(0, 0.92, 0.325, w * 0.66, 0.42, c, 0.03, j);
    for (let q = 0; q < 7; q++) k.add(ball(0.022, (q - 3) * 0.14, 0.49, 0.335, 6), GOLD, metal());
  });

  // ---- 花苞噴泉：十瓣石蓮托水，中間一莖銅藤，水從五只花鈴落下來 ----
  for (const [e, o] of springs.entries()) k.at(go(o.x, 0, o.z, e * 0.6), () => {
    k.add(petals([[0.5, 0], [1.1, 0.04], [1.32, 0.2], [1.5, 0.5], [1.84, 0.78], [1.76, 0.82], [1.4, 0.55], [1.2, 0.4]], 10, 0.12, 0.1, 80), 0xe4dbe2, { kind: STONE });
    k.add(petals([[0.45, 0.02], [1.35, 0.02], [1.7, 0.16], [1.9, 0.14]], 10, 0.1, 0.03, 60), 0xb7a8c4, { kind: STONE });
    k.add(petals([[0.12, 0.5], [0.3, 0.75], [0.52, 1.0], [0.72, 1.08], [0.5, 0.95], [0.14, 0.86]], 5, 0.35, 0.16, 40), 0xefe6ee, { kind: STONE });
    for (const s of [0, TAU / 3, (2 * TAU) / 3]) k.add(tube(Array.from({ length: 9 }, (_, j) => [0.09 * cos(s + j * 0.9), 0.5 + j * 0.24, 0.09 * sin(s + j * 0.9)]), 0.045, 22, 5), VERDIGRIS, metal(0.6, 0.5));
    for (let j = 0; j < 5; j++) {
      const a = (j / 5) * TAU,
        at = (r, y) => [r * sin(a), y, r * cos(a)];
      k.add(tube([at(0.04, 2.3), at(0.2, 2.72), at(0.52, 2.74), at(0.66, 2.42)], 0.028, 12, 5), VERDIGRIS, metal(0.6, 0.5));
      k.at(go(...at(0.66, 2.44), a), () => k.add(petals([[0.03, 0], [0.09, -0.06], [0.11, -0.18], [0.19, -0.3]].map(([r, y]) => [r, y + 0.3]), 5, 0.25, 0, 20).translate(0, -0.3, 0), 0xa98be6, { kind: 0, rough: 0.35, metal: 0.25, glow: 0.18 }));
      // 一線水，落進石蓮。
      k.add(tube([at(0.66, 2.2), at(0.72, 1.6), at(0.84, 0.66)], 0.022, 10, 5), 0xdff1ff, { kind: PAPER, glow: 0.35, rough: 0.05, move: { type: 'sway', at: [0.66 * sin(a), 2.2, 0.66 * cos(a)], axis: [cos(a), 0, -sin(a)], rate: 5 + j, amp: 0.018, phase: j } });
      k.add(ring(0.12, 0.012, 14, 4).rotateX(PI / 2).translate(...at(0.84, 0.68)), 0xffffff, { kind: PAPER, glow: 0.3 });
    }
    k.add(petals([[0, 0.5], [0.14, 0.4], [0.17, 0.22], [0.08, 0.03], [0.03, 0]].reverse().map(([r, y]) => [r, y]), 5, 0.2, 0, 24).translate(0, 2.36, 0), 0xd7b7f4, { rough: 0.35, glow: 0.3 });
  });

  // ---- 公告圓框：兩股老藤長成一個圓，紙片夾在中間的木板上 ----
  k.at(go(notice.x, 0, notice.z, notice.yaw), () => {
    for (const s of [-1, 1]) {
      k.add(tube([[s * 1.02, -0.05, 0.06], [s * 0.9, 0.5, 0], [s * 1.04, 1.2, 0], [s * 0.98, 1.95, 0], [s * 0.5, 2.52, 0], [-s * 0.18, 2.72, 0.02]], 0.085, 30, 7), s < 0 ? OAK : BARK, { kind: WOOD });
      for (const e of [-1, 1]) k.add(tube([[s * (1.02 + 0.2 * e), -0.05, 0.2 * e], [s * 0.96, 0.3, 0.05 * e], [s * 0.92, 0.75, 0]], 0.05, 8, 5), BARK, { kind: WOOD });
    }
    k.add(plate([[-0.88, 0.95], [0.88, 0.95], [0.96, 1.4], [0.9, 1.95], [0.5, 2.38], [0, 2.52], [-0.5, 2.38], [-0.9, 1.95], [-0.96, 1.4]], 0.07, 0.01), 0x9a7150, { kind: WOOD });
    k.add(tube([[-0.9, 0.93, 0], [0.9, 0.93, 0]], 0.045, 4, 6), BRONZE, metal());
    for (const e of [0, 1]) k.at(go(0, 0, 0, e * PI), () => {
      for (let j = 0; j < 8; j++) {
        const u = -0.62 + (j % 4) * 0.41 + 0.04 * sin(j * 5),
          y = (j < 4 ? 2.13 - 0.1 * abs(j % 4 - 1.5) : 1.5) + 0.05 * sin(j * 3),
          w = 0.27 + 0.05 * (j % 3);
        k.at(go(u, y, 0.05, 0, 0, 0.07 * sin(j * 7)), () => {
          k.add(new T.PlaneGeometry(w, 0.38, 2, 4).translate(0, -0.19, 0), [0xfbf3df, 0xe9def5, 0xfdf7ea, 0xf8dfe6][j % 4], { kind: PAPER, move: { type: 'wave', at: [0, 0, 0], axis: [0, 0, 1], rate: 1.6, amp: 0.09, phase: j } });
          for (let q = 0; q < 3; q++) k.add(box(w * (0.7 - 0.12 * (q % 2)), 0.012, 0.004, 0, -0.1 - q * 0.07, 0.012), 0x6a5a74, { move: { type: 'wave', at: [0, 0, 0], axis: [0, 0, 1], rate: 1.6, amp: 0.09, phase: j } });
          k.add(ball(0.018, 0, -0.01, 0.015, 6), GOLD, metal());
        });
      }
    });
    lamp(0.0, 2.68, 0.16, 0.1, 0xffcf86, 1);
  });
  for (let j = 0; j < 5; j++) hang(...out(notice, -0.9 + j * 0.45, 2.66 - 0.12 * abs(j - 2), 0.02), notice.yaw, 0.5, 0.22 + 0.16 * (j % 2), j + 41);

  // ---- 銅綠郵筒：一只含苞的花筒 ----
  {
    const o = placeOf('mailbox');
    k.at(go(o.x, 0, o.z, Math.atan2(-o.x, -o.z)), () => {
      k.add(turned([[0.34, 0], [0.36, 0.08], [0.26, 0.16]], 16), ROCK, { kind: STONE });
      k.add(sleek([[0.24, 0.12], [0.2, 0.3], [0.26, 0.62], [0.28, 1.0], [0.27, 1.2]], 20), VERDIGRIS, metal(0.45, 0.5));
      k.add(petals([[0.27, 0], [0.34, 0.05], [0.3, 0.2], [0.16, 0.38], [0.02, 0.48]], 5, 0.1, 0, 30).translate(0, 1.18, 0), 0x8f78cc, { rough: 0.4, metal: 0.3 });
      k.add(ball(0.045, 0, 1.69, 0, 9), GOLD, metal());
      for (const y of [0.34, 1.16]) k.add(ring(y > 1 ? 0.275 : 0.215, 0.022, 24, 5).rotateX(PI / 2).translate(0, y, 0), GOLD, metal());
      k.add(box(0.26, 0.035, 0.03, 0, 1.02, 0.277), 0x1b1f22);
      k.add(box(0.32, 0.02, 0.05, 0, 1.055, 0.285), GOLD, metal());
      k.add(plate([[-0.1, 0], [0.1, 0], [0.1, 0.13], [-0.1, 0.13]], 0.012, 0).translate(0, 0.72, 0.285), IVORY, { kind: PAPER });
      // 藤蔓從腳邊繞上來。
      k.add(tube(Array.from({ length: 12 }, (_, j) => [(0.3 + 0.02 * sin(j)) * sin(j * 0.75 + 1), 0.05 + j * 0.1, (0.3 + 0.02 * sin(j)) * cos(j * 0.75 + 1)]), 0.02, 40, 5), BARK, { kind: WOOD });
      for (let j = 0; j < 7; j++) k.add(ball(0.045, 0.33 * sin(j * 1.25 + 1), 0.18 + j * 0.16, 0.33 * cos(j * 1.25 + 1), 6), [0xc6a5f2, 0xf0bfdc][j % 2], { kind: BLOOM });
    });
  }

  // ---- 銅版地圖測繪台：樹根托一面斜的圓銅盤，盤上就是這座城 ----
  k.at(go(table.x, 0, table.z, table.yaw), () => {
    for (let j = 0; j < 5; j++) {
      const a = (j / 5) * TAU;
      k.add(tube([[0.42 * sin(a), -0.04, 0.42 * cos(a)], [0.14 * sin(a + 0.5), 0.35, 0.14 * cos(a + 0.5)], [0.1 * sin(a + 1.3), 0.66, 0.1 * cos(a + 1.3)], [0.34 * sin(a + 1.8), 0.96, 0.34 * cos(a + 1.8)]], 0.055, 16, 6), j % 2 ? OAK : BARK, { kind: WOOD });
    }
    k.at(go(0, 1.04, 0, 0, 0.3), () => {
      k.add(cyl(0.56, 0.52, 0.07, 36), BRONZE, metal(0.85, 0.35));
      k.add(ring(0.56, 0.035, 40, 6).rotateX(PI / 2).translate(0, 0.03, 0), GOLD, metal());
      // 五邊形的城牆、五條街、一圈圈年輪、中間那棵樹。
      const five = Array.from({ length: 5 }, (_, j) => [0.46 * sin(((j + 0.5) * TAU) / 5), 0.045, -0.46 * cos(((j + 0.5) * TAU) / 5)]);
      five.forEach((a, j) => ((b) => k.add(tube([a, a.map((v, q) => (v + b[q]) / 2), b], 0.011, 2, 5), IVORY, metal(0.4, 0.4)))(five[(j + 1) % 5]));
      for (let j = 0; j < 5; j++) k.at(go(0, 0.045, 0, -(j * TAU) / 5), () => k.add(box(0.016, 0.012, 0.3, 0, 0, -0.21), STREET[j], { glow: 0.25 }));
      for (const r of [0.12, 0.2, 0.28, 0.36]) k.add(ring(r, 0.004, 32, 3).rotateX(PI / 2).translate(0, 0.04, 0), GOLD, metal());
      k.add(ball(0.06, 0, 0.07, 0, 9).scale(1, 0.8, 1), 0xb48cf0, { kind: BLOOM, glow: 0.3 });
    });
  });

  // ---- 製輪院收發木箱：弧蓋的老木箱，正面一只銅車輪 ----
  k.at(go(chest.x, 0, chest.z, chest.yaw), () => {
    for (const x of [-0.27, 0.27]) for (const z of [-0.17, 0.17]) k.add(tube([[x * 1.25, -0.03, z * 1.3], [x, 0.2, z], [x, 0.36, z]], 0.045, 6, 6), BARK, { kind: WOOD });
    k.add(box(0.7, 0.5, 0.46, 0, 0.6, 0), 0x8a5f41, { kind: WOOD });
    k.add(new T.CylinderGeometry(0.25, 0.25, 0.74, 18, 1, false, -PI / 2, PI).rotateZ(PI / 2).rotateX(-PI / 2).scale(1, 0.75, 1).translate(0, 0.85, 0), 0x6d8f74, { kind: WOOD });
    for (const x of [-0.28, 0.28]) k.add(box(0.045, 0.52, 0.48, x, 0.6, 0), BRONZE, metal());
    k.add(box(0.72, 0.035, 0.49, 0, 0.855, 0), BRONZE, metal());
    k.add(box(0.3, 0.03, 0.02, 0, 0.79, 0.232), 0x1f1612);
    k.at(go(0, 0.58, 0.25), () => {
      k.add(ring(0.13, 0.02, 24, 6), GOLD, metal());
      for (let j = 0; j < 5; j++) k.add(box(0.016, 0.12, 0.016, 0, 0.06, 0).rotateZ((j * TAU) / 5), GOLD, metal());
      k.add(ball(0.03, 0, 0, 0, 8), GOLD, metal());
    });
  });

  // ---- 平車站牌：彎藤吊一只車輪，輪心是那條街的顏色。燈在 life-props.js，到過才亮 ----
  for (const o of stops) k.at(go(o.x, 0, o.z, o.yaw), () => {
    const c = o.id === 'cart-plaza' ? 0xa884e8 : STREET[o.i];
    vine(0, 0, 2.3, 0.05, 2);
    k.add(turned([[0.26, 0], [0.24, 0.12], [0.1, 0.2]], 14), ROCK, { kind: STONE });
    k.add(tube([[0, 2.2, 0], [0, 2.42, 0.06], [0, 2.44, 0.22], [0, 2.3, 0.32]], 0.028, 14, 5), OAK, { kind: WOOD });
    k.at(go(0, 1.62, 0.1), () => {
      k.add(ring(0.33, 0.045, 32, 7), OAK, { kind: WOOD });
      k.add(ring(0.285, 0.012, 32, 5).translate(0, 0, 0.03), GOLD, metal());
      for (let j = 0; j < 8; j++) k.add(cyl(0.014, 0.018, 0.3, 5, 0, 0.16, 0).rotateZ((j * TAU) / 8), PALE, { kind: WOOD });
      for (const s of [-1, 1]) k.add(cyl(0.11, 0.11, 0.04, 18).rotateX(PI / 2).translate(0, 0, s * 0.02), c, { rough: 0.5, glow: 0.12 });
    });
  });

  // ---- 日晷：石蓮托著銅盤 ----
  {
    const s = -Math.sin(2.5 * step) * 0,
      p = world(2.5, 21, 5.4);
    k.at(go(p.x, 0, p.z, s), () => {
      k.add(petals([[0.34, 0], [0.24, 0.14], [0.13, 0.4], [0.15, 0.7], [0.42, 0.92], [0.4, 0.96], [0, 0.94]], 8, 0.14, 0.03, 40), 0xe4dbe2, { kind: STONE });
      k.add(cyl(0.33, 0.33, 0.03, 30, 0, 0.99, 0), BRONZE, metal());
      for (let j = 0; j < 12; j++) k.at(go(0, 1.01, 0, (j * TAU) / 12), () => k.add(box(0.014, 0.012, j % 3 ? 0.05 : 0.09, 0, 0, 0.27), GOLD, metal()));
      k.add(plate([[0, 0], [0.26, 0], [0, 0.3]], 0.016, 0.003).rotateY(PI / 2).translate(0, 1, 0.1), GOLD, metal());
    });
  }
}
