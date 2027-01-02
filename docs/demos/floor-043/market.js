import { shared } from './chance.js';
import { blossom, lintel } from './ornament.js';
import { ridges, flue, shutters, gutter, valance } from './patina.js';
import { shopfront, loft, glass, chestnut, honey, lantern } from './joinery.js';
import { shine, spill } from './glow.js';
import { crown, lupins, thinLeaf } from './grove.js';
import { counter, drapery } from './textiles.js';
import { cascade, tub, carpentry, wrought } from './garden.js';
import {
  T,
  pi,
  tau,
  sin,
  cos,
  canvas,
  Batch,
  group,
  mesh,
  box,
  post,
  round,
  ball,
  ring,
  wood,
  tile,
  metal,
  matte,
  lit,
  iron,
} from './kit.js';
import { limestone, azur, bronze, brass, teal, ebony, sphere, hoop, shade } from './artisan.js';
import { stucco } from './stucco.js';

const linenMap = canvas(512, (c, n) => {
  c.fillStyle = '#d9cfc1';
  c.fillRect(0, 0, n, n);
  for (let i = 0; i < n; i += 2) {
    c.fillStyle = i % 4 ? '#e9dcc8' : '#c6beb4';
    c.fillRect(i, 0, 1, n);
    c.fillStyle = '#ffffff35';
    c.fillRect(0, i, n, 1);
  }
  for (let i = 0; i < 40; i++) {
    c.fillStyle = i % 2 ? '#645a4c15' : '#ffffff0d';
    c.fillRect(11 * i, 0, 6, n);
  }
});
const linen = new T.MeshStandardMaterial({
  map: linenMap,
  bumpMap: linenMap,
  bumpScale: 0.012,
  roughness: 0.93,
});
const rand = shared('market', 2403),
  plane = new T.PlaneGeometry();
const foliage = canvas(256, (c) => {
  // 枝梢、葉片與花序以透明裁切保留縫隙和投影。
  for (let i = 0; i < 46; i++) {
    const a = rand() * tau,
      r = Math.sqrt(rand()) * 104;
    const x = 128 + cos(a) * r,
      y = 128 + sin(a) * r;
    c.beginPath();
    c.moveTo(128, 128);
    c.lineTo(x, y);
    c.strokeStyle = '#95855b';
    c.lineWidth = 2;
    c.stroke();
    c.save();
    c.translate(x, y);
    c.rotate(a + rand());
    c.beginPath();
    c.moveTo(-10, 0);
    c.quadraticCurveTo(1, -16, 23, 0);
    c.quadraticCurveTo(1, 16, -10, 0);
    c.fillStyle = 'hsl(55 14% ' + (55 + rand() * 45) + '%)';
    c.fill();
    c.lineWidth = 0.9;
    c.strokeStyle = '#fff8';
    c.beginPath();
    c.moveTo(-8, 0);
    c.lineTo(20, 0);
    c.stroke();
    c.restore();
  }
});
const roses = canvas(256, (c) => {
  for (let i = 0; i < 23; i++) {
    c.save();
    const a = rand() * tau,
      r = rand() * 95;
    c.translate(128 + cos(a) * r, 128 + sin(a) * r);
    c.rotate(rand() * tau);
    for (let k = 0; k < 6; k++) {
      c.rotate(tau / 6);
      c.beginPath();
      c.ellipse(0, 9, 6, 9, 0.1, 0, tau);
      c.fillStyle = rand() > 0.5 ? '#fff' : '#ffd9de';
      c.fill();
    }
    c.fillStyle = '#ffbf31';
    c.beginPath();
    c.arc(0, 0, 5, 0, tau);
    c.fill();
    c.restore();
  }
});
function leaves(map) {
  return thinLeaf(
    new T.MeshLambertMaterial({
      map,
      side: T.DoubleSide,
      alphaTest: 0.34,
      emissive: map === foliage ? 0x222507 : 0x421725,
    }),
    map !== foliage,
  );
}
const plant = leaves(foliage),
  petals = leaves(roses);
function spray(b, x, y, z, size, tint, flower = false) {
  for (let j = 0; j < 3; j++)
    b.add(
      plane,
      flower ? petals : plant,
      tint,
      x,
      y,
      z,
      size,
      size,
      1,
      rand() + (j * pi) / 3,
      rand() * 0.9 - 0.4,
      rand() * tau,
    );
}
export const tree = crown;
function flowers(b, x, y, z, w, n) {
  b.b(wood, 0x925728, x, y, z, w, 0.43, 0.65);
  for (let s of [-1, 1]) b.b(metal, brass, x, y + s * 0.18, z + 0.34, w + 0.09, 0.043, 0.06);
  for (let j = 0; j < n; j++) {
    const X = x + (rand() - 0.5) * w,
      Y = y + 0.3 + rand() * 0.4;
    spray(b, X, Y, z + 0.22, 0.63 + rand() * 0.28, j % 2 ? 0x678234 : 0x405f20);
    spray(b, X, Y + 0.09, z + 0.39, 0.41, [0xff7ba2, 0xfff5db, 0xffce4b][j % 3], true);
  }
}
export function lamp(b, x, y, z, s = 1) {
  shine(b, x, y, z, 1.7 * s);
  b.add(post, metal, iron, x, y + s * 0.7, z, 0.037 * s, s, 0.037 * s);
  b.add(post, lantern, 0xffdc9a, x, y, z, 0.198 * s, 0.558 * s, 0.198 * s);
  b.add(post, lit, 0xffc052, x, y - 0.08 * s, z, 0.101 * s, 0.325 * s, 0.101 * s);
  for (let k = 0; k < 6; k++) {
    const a = (k * pi) / 3;
    b.add(
      ball,
      lit,
      0xffe887,
      x + cos(a) * 0.204 * s,
      y - 0.027 * s,
      z + sin(a) * 0.204 * s,
      0.023 * s,
      0.135 * s,
      0.026 * s,
    );
  }
  for (let k of [-1, 1])
    b.add(
      ring,
      bronze,
      brass,
      x + k * 0.161 * s,
      y + 0.51 * s,
      z,
      0.117 * s,
      0.149 * s,
      0.116 * s,
      0,
      0,
      k * 0.57,
    );
  for (const t of [-1, 1]) {
    b.add(round, metal, 0x9a6434, x, y + t * 0.185 * s, z, 0.238 * s, 0.034 * s, 0.238 * s);
    b.add(round, metal, brass, x, y + t * 0.387 * s, z, 0.199 * s, 0.031 * s, 0.199 * s);
    b.add(ball, metal, brass, x, y + t * 0.56 * s, z, 0.058 * s, 0.077 * s, 0.058 * s);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i * pi) / 3;
    b.add(
      post,
      metal,
      ebony,
      x + cos(a) * s * 0.22,
      y,
      z + sin(a) * s * 0.22,
      0.025 * s,
      0.62 * s,
      0.025 * s,
    );
  }
  for (const j of [-1, 1]) {
    b.add(round, metal, brass, x, y + j * 0.31 * s, z, 0.29 * s, 0.09 * s, 0.29 * s);
    b.add(ball, bronze, brass, x, y + j * 0.42 * s, z, 0.19 * s, 0.16 * s, 0.19 * s);
  }
}
export function canopy(b, x, y, z, w, d, tint) {
  const n = Math.round(w / 0.5);
  for (let i = 0; i < n; i++) {
    const u = x - w / 2 + ((i + 0.5) * w) / n,
      color = i % 2 ? tint : 0xffefc9;
    b.b(linen, color, u, y, z + d * 0.5, w / n + 0.006, 0.075, d * 1.07, 0, 0.35);
    b.b(linen, color, u, y - d * 0.18 - 0.13, z + d, w / n, 0.26, 0.08);
    b.add(ball, linen, color, u, y - d * 0.18 - 0.25, z + d, (w / n) * 0.5, 0.12, 0.049);
  }
  for (const s of [-1, 1]) {
    const p = x + s * w * 0.5;
    b.beam(metal, brass, [p, y - 1.05, z], [p, y - 0.18 * d, z + d], 0.063);
    b.add(ball, metal, brass, p, y - 0.18 * d, z + d, 0.11, 0.11, 0.11);
  }
  b.add(post, metal, brass, x, y - 0.18 * d, z + d, 0.068, w + 0.2, 0.068, 0, 0, pi / 2);
}
function stoneArch(b, x, y, z, r) {
  for (let k = 0; k < 17; k++) {
    const a = (pi * (k + 0.5)) / 17;
    b.b(
      limestone,
      k === 8 ? 0xffeacc : 0xf9dfb6,
      x + cos(a) * r,
      y + sin(a) * r,
      z,
      k === 8 ? 0.54 : 0.39,
      r * 0.182,
      k === 8 ? 0.58 : 0.41,
      0,
      0,
      a,
    );
  }
  for (const s of [-1, 1]) {
    b.b(limestone, 0xffebcc, x + s * r, y * 0.5, z, 0.39, y, 0.42);
    for (let h of [0.32, y]) b.b(limestone, 0xf1cc9f, x + s * r, h, z, 0.6, 0.29, 0.61);
  }
}
// 近景店面的木作照街道的顏色上漆：深色的樑柱用房子自己的漆色，中間色的換成蜜色原木。門和招牌不動。
const honeyed = new T.Color(0xd9a868),
  shadeOf = new T.Color();
function painted(b, house) {
  const known = new Map(),
    coat = (m, c) => {
      if (m !== wood && m !== chestnut) return c;
      if (!known.has(c)) {
        const { r, g, b: blue } = shadeOf.set(c),
          light = 0.3 * r + 0.59 * g + 0.11 * blue;
        known.set(c, light < 0.075 ? house.wood : light < 0.3 ? shadeOf.lerp(honeyed, 0.42).getHex() : c);
      }
      return known.get(c);
    },
    add = (g, m, c, ...at) => b.add(g, m, coat(m, c), ...at);
  return {
    add,
    b: (...at) => add(box, ...at),
    beam: (m, c, ...at) => b.beam(m, coat(m, c), ...at),
  };
}
// style.wide：中間幾個開間朝街敞開，樓下不做門窗，門面由 openFront() 另外砌。
export function hall(b, x, z, w, h, id, close = true, style = null) {
  // 廣場上的店鋪不屬於哪條街，五街的顏色輪著用。
  b = painted(b, style?.building ?? { wood: [0x5a9690, 0xc27a64, 0x769c69, 0x6096b0][id % 4] });
  const plaster = style?.plaster ?? [0xf7ecd0, 0xf9e7db, 0xf2f0da, 0xdcebf0][id % 4];
  const roof = style?.roof ?? [0xcf7d54, 0x5f909c, 0xd9955c][id % 3];
  if (!style?.building) b.b(stucco, plaster, x, h / 2, z - 5, w, h, 10);
  const n = style?.building?.bays ?? Math.max(2, Math.floor(w / 4.5)),
    bay = w / n;
  for (let j = 0; j < n; j++) {
    const u = x - w / 2 + bay * (j + 0.5) + 0.083 * sin(id * 2.483 + j * 1.781);
    const wide = !!style?.wide && j > 0 && j < n - 1;
    if (!wide) {
      b.b(wood, 0x654027, u, 1.53, z + 0.03, 2.81, 3.06, 0.17);
      b.add(round, wood, 0x593627, u, 3.03, z + 0.035, 1.4, 0.18, 1.4, 0, pi / 2);
      stoneArch(b, u, 3, z + 0.14, 1.6);
      b.b(matte, 0x2b3031, u, 2.37, z + 0.145, 2.38, 1.9, 0.13);
      for (let k = -2; k <= 2; k++) b.b(wood, 0x9e6533, u + k * 0.54, 2.45, z + 0.23, 0.075, 2.04, 0.13);
      for (let y of [1.44, 2.54, 3.42]) b.b(wood, 0xb0763f, u, y, z + 0.24, 2.4, 0.1, 0.1);
      b.b(wood, ebony, u, 0.81, z + 0.19, 0.105, 1.5, 0.12);
      b.add(ball, metal, brass, u + 0.21, 1.18, z + 0.28, 0.09, 0.09, 0.09);
    }
    const X = u + bay * 0.5;
    b.b(wood, ebony, X, h * 0.5 + 2.4, z + 0.25, 0.26, h - 4.8, 0.32);
    if (close) {
      if (!wide && (w < 12 || (id + j) % 3 === 0)) shopfront(b, u, z, bay, h, id, j);
      lamp(b, X, 3.45, z + 0.65);
      spill(b, X, 0.13, z + 1.5, 3.1);
      if ((id + j) % 2 === 0) {
        carpentry(b, u, 7, z, bay - 0.25, id + j);
        cascade(b, X, 5.84, z + 0.89, 1.25, 2.91, 4);
      }
      for (const k of wide ? [] : [-1, 1]) {
        for (let h of [1.14, 2.07, 3.11])
          b.b(bronze, brass, u + k * 0.65, h, z + 0.335, 0.76, 0.064, 0.05);
        b.add(ring, bronze, brass, u + k * 0.23, 1.09, z + 0.37, 0.091, 0.128, 0.095);
      }
    }
    for (let y = 7; y < h - 0.7; y += 3.65) {
      if (close && (j + id + Math.round(y)) % 3 === 2) shutters(b, u, y, z, id + j);
      b.b(wood, 0x60341f, u, y, z + 0.25, 3.22, 3.16, 0.49);
      for (const s of [-1, 0, 1]) {
        b.b(glass, 0xc9bfbe, u + s * 0.95, y, z + 0.53, 0.8, 2.57, 0.16);
        if (close) {
          b.b(wood, 0x95643d, u + s * 0.95, y, z + 0.64, 0.055, 2.54, 0.1);
          for (let k of [-1, 0, 1])
            b.b(wood, 0x8d633f, u + s * 0.95, y + k * 0.6, z + 0.64, 0.9, 0.067, 0.12);
        }
      }
      b.b(wood, 0x7e4626, u, y - 1.62, z + 0.43, 3.65, 0.23, 0.86);
      if (close && (j % 2 === id % 2 || y === 7)) {
        flowers(b, u, y - 1.39, z + 0.92, 3.25, 14);
        for (let k = 0; k < 8; k++)
          spray(
            b,
            u + sin(k * 13) * 1.3,
            y - 1.29 - k * 0.1,
            z + 1.13,
            0.58,
            k % 2 ? 0x53631b : 0x7b9328,
          );
      }
    }
    if (close && (j + id) % 3 !== 1 && (w >= 12 || j === 0)) {
      canopy(b, u, 4.14, z + 0.46, bay - 0.3, 2.1, style?.color ?? (id % 3 === 0 ? 0xba6f28 : 0xe0a246));
      if (!wide) flowers(b, u + 1.59, 0.39, z + 1.3, 1.32, 13);
    }
  }
  for (let y = 5; y < h; y += 3.65) b.b(wood, ebony, x, y, z + 0.19, w, 0.35, 0.67);
  b.b(wood, 0x39291c, x, h, z, w + 0.35, 0.46, 1.37);
  if (close) {
    for (let j = 0; j <= w / 0.65; j++) {
      const u = x - w * 0.5 + 0.65 * j;
      b.b(wood, 0x754327, u, h - 0.41, z + 0.52, 0.175, 0.281, 1.03, 0, 0.34);
      b.add(ball, metal, brass, u, h - 0.48, z + 1.02, 0.059, 0.059, 0.059);
    }
    b.add(post, bronze, 0x9d653d, x + w * 0.47, h * 0.47, z + 0.54, 0.091, h * 0.91, 0.091);
    for (let y = 1; y < h - 1; y += 2)
      b.add(round, metal, brass, x + w * 0.47, y, z + 0.54, 0.129, 0.117, 0.129);
  }
  if (!style?.building) {
    // 特寫建築的山牆手工保留，逐幢加裝不同節距的檐下承托與鉚接帶。
    const tone = id % 3 === 1 ? 0x584231 : 0x7b4e2c;
    const braces = Math.max(3, Math.floor(w / (1.7 + 0.19 * (id % 4))));
    for (let k = 0; k < braces; k++) {
      const cx = x + w * ((k + 0.5) / braces - 0.5);
      b.b(wood, tone, cx, h - 0.49, z + 0.31, 0.21, 0.28, 0.82);
      b.beam(wood, tone, [cx, h - 1.13, z + 0.05], [cx, h - 0.41, z + 0.66], 0.112);
      b.add(ball, bronze, brass, cx, h - 0.51, z + 0.731, 0.057, 0.061, 0.027);
    }
  }
  if (style?.building) {
    gutter(b, x, h, z, w);
    return;
  }
  // 瓦屋脊、山牆與煙囪。
  for (const s of [-1, 1]) {
    b.b(tile, roof, x, h + 1.21, z - 5 + s * 2.86, w + 0.67, 0.4, 6.73, 0, s * 0.48);
    b.b(wood, ebony, x, h - 0.32, z - 5 + s * 5.74, w + 0.76, 0.27, 0.31);
    if (close && s < 0)
      for (let j = 0; j < w / 0.41; j++)
        b.add(
          post,
          matte,
          j % 3 ? roof : 0xd68147,
          x - w / 2 + j * 0.41,
          h + 1.43,
          z - 5 + s * 2.86,
          0.12,
          6.65,
          0.12,
          0,
          pi * 0.5 + s * 0.48,
        );
  }
  if (close) {
    ridges(b, x, h, z, w, id);
    gutter(b, x, h, z, w);
  }
  flue(b, x + w * (id % 2 ? 0.297 : -0.29), h, z - 4.2, id);
  if (w > 15 && id % 2 === 1) flue(b, x - w * 0.366, h - 0.5, z - 4.39, id + 1);
  const pitch = w < 12 ? 5.68 : id % 2 === 1 ? 7.32 : 5.83;
  if (close) {
    loft(b, x + (w < 12 ? 0 : id % 2 ? -w * 0.23 : w * 0.22), h, z, pitch, id, roof);
    if (w > 15) loft(b, x + (id % 2 ? w * 0.19 : -w * 0.18), h, z, 4.5, id + 1, roof);
  }
}
export function arcade(b, x, z, w) {
  // 骨架是上過銅綠漆的鐵，和頂上的銅瓦同一個色系，不再是一片黑。
  const frame = 0x9fd6c4;
  const n = 4;
  for (let k = 0; k < n; k++) {
    const u = x - w * 0.5 + ((k + 0.5) * w) / n;
    wrought(b, u, 3.32, z + 0.047, w / n);
    lintel(b, u, 4.91, z + 0.153, w / n);
    for (const side of [-1, 1])
      blossom(b, u + side * ((w / n) * 0.31), 4.476, z + 0.139, 0.179, side * 0.5);
    cascade(b, u, 0.88, z + 0.48, 2.67, 0.64, 11, k % 2 ? 0xffaccb : 0xfff6dd);
    for (let j = 0; j < 17; j++) {
      const a = (pi * j) / 16;
      b.b(
        bronze,
        0xb58751,
        u,
        5 + sin(a) * 2.108,
        z - 2 + cos(a) * 2.108,
        0.06,
        0.09,
        0.438,
        0,
        pi / 2 - a,
      );
    }
  }
  for (let j = 0; j <= n; j++) {
    const u = x + (j / n - 0.5) * w;
    b.add(post, bronze, frame, u, 2.48, z, 0.154, 5, 0.154);
    b.b(limestone, 0xf7e0bd, u, 0.51, z, 0.71, 1, 0.73);
    for (let y of [1.05, 1.35, 4.35, 4.85]) b.add(post, metal, brass, u, y, z, 0.245, 0.14, 0.245);
    for (let s of [-1, 1])
      if (j + s >= 0 && j + s <= n) {
        b.beam(metal, frame, [u, 3.55, z], [u + s * 1.45, 4.92, z], 0.12);
        b.add(ring, metal, brass, u + s * 0.49, 4.52, z, 0.31, 0.31, 0.31);
      }
    // 後排立柱。拱廊四面臨空，只有前排時屋頂後半懸在空中。
    b.add(post, bronze, frame, u, 2.48, z - 4, 0.154, 5, 0.154);
    b.b(limestone, 0xf7e0bd, u, 0.35, z - 4, 0.6, 0.68, 0.6);
    for (let y of [0.76, 4.35, 4.85]) b.add(post, metal, brass, u, y, z - 4, 0.225, 0.13, 0.225);
    for (let s of [-1, 1])
      if (j + s >= 0 && j + s <= n) b.beam(metal, frame, [u, 3.75, z - 4], [u + s * 1.2, 4.88, z - 4], 0.1);
    b.beam(metal, frame, [u, 4.98, z], [u, 4.98, z - 4], 0.13);
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.5) * pi) / 16;
      b.b(bronze, brass, u, 5 + sin(a) * 2.09, z - 2 + cos(a) * 2.09, 0.1, 0.109, 0.43, 0, pi / 2 - a);
    }
    if (j < n) {
      const f = u + w / 8;
      if (j === 1 || j === 3) lupins(b, f, 0.9, z + 0.07, 1.22);
      flowers(b, f, 0.52, z - 0.12, 2.76, 18);
      lamp(b, f, 3.82, z - 0.07, 0.84);
      spill(b, f, 0.13, z + 0.6, 2.9);
      canopy(b, f, 3.3, z - 1, w / n - 0.42, 1.62, 0xe7b450);
    }
  }
  for (let j = 0; j < 16; j++) {
    const a = ((j + 0.5) * pi) / 16;
    b.b(azur, 0x79a194, x, 5 + sin(a) * 2, z - 2 + cos(a) * 2, w + 0.21, 0.175, 0.447, 0, pi / 2 - a);
  }
  for (let j = 0; j < 48; j++)
    b.add(ball, metal, brass, x - w / 2 + (j * w) / 48, 5, z + 0.13, 0.051, 0.051, 0.051);
  for (let y of [4.88, 5.08]) for (const d of [0, 4]) b.b(metal, frame, x, y, z - d, w + 0.5, 0.17, 0.24);
}
export function stalls(parent) {
  for (const s of [-1, 1]) {
    const b = new Batch();
    const stand = group(parent, 0, s * 0.964, 0, 0);
    const front = group(stand, -s * 0.42, 2 * s, 0, -121.35);
    const stage = group(front, 0, -2 * s, 0, 121.35);
    const x = 3.48 * s,
      z = -121.35;
    if (s < 0) {
      for (let j = 0; j < 3; j++) honey(b, -3.14 - j * 0.28, 1.063, z - 0.22, 0.153 - j * 0.007);
    }
    for (let j = 0; j < 17; j++)
      b.b(chestnut, j % 2 ? 0x98552c : 0x85441c, x + (j - 8) * 0.17, 0.55, z + 0.51, 0.16, 0.9, 0.056);
    b.b(chestnut, 0x88451f, x, 0.55, z, 2.95, 1, 0.99);
    for (let y of [0.13, 0.98]) b.b(metal, ebony, x, y, z, 3.12, 0.1, 1.14);
    for (let j = -1; j <= 1; j++) {
      const u = x + j * 0.94;
      for (let t of [-1, 1])
        b.beam(
          chestnut,
          0xb57837,
          [u - 0.43, 0.56 - t * 0.36, z + 0.573],
          [u + 0.43, 0.56 + t * 0.36, z + 0.573],
          0.07,
        );
      b.b(metal, 0x8c6231, u - 0.46, 0.56, z + 0.569, 0.065, 0.9, 0.075);
      for (let k = 0; k < 6; k++)
        b.add(ball, metal, brass, u - 0.46, 0.2 + k * 0.14, z + 0.59, 0.025, 0.025, 0.025);
    }

    b.add(post, metal, iron, 2.09 * s, 1.72, z - 0.45, 0.05, 3.4, 0.05);
    for (let j = 0; j < 3; j++) {
      b.b(bronze, brass, 2.09 * s, 3.29 - j * 0.087, z - 0.45, 0.152, 0.048, 0.166);
      b.b(bronze, 0xb68040, 2.09 * s, 1.09 - j * 0.087, z + 0.56, 0.177, 0.038, 0.048);
    }
    for (let j = 0; j < 16; j++) {
      const X = 2.09 + j * 0.123;
      b.add(ball, metal, brass, X * s, 0.98, z + 0.575, 0.024, 0.024, 0.019);
      b.add(ball, metal, brass, X * s, 0.13, z + 0.575, 0.024, 0.024, 0.019);
    }
    b.add(ring, metal, brass, s * 2.34, 2.83, z - 0.2, 0.066, 0.1, 0.063);
    b.beam(metal, iron, [s * 2.08, 3.1, z - 0.45], [s * 2.34, 2.93, z - 0.2], 0.041);
    flowers(b, s * 3.98, 0.61, z - 1.83, 1.35, 21);
    for (let j = 0; j < 10; j++) {
      const X = s * (2.25 + rand() * 0.82);
      spray(b, X, 3.38 + rand() * 0.6, z + 0.03, 0.73, j % 2 ? 0x88962b : 0x55742a);
      spray(b, X, 3.45 + rand() * 0.47, z + 0.13, 0.38, s > 0 ? 0xff9db3 : 0xffdf97, true);
    }
    for (let j = 0; j < 6; j++)
      b.add(post, metal, brass, 2.09 * s, 1 + j * 0.44, z - 0.45, 0.078, 0.048, 0.078);
    valance(stage, b, s, z);
    for (let j = 0; j < 3; j++) {
      b.add(
        round,
        bronze,
        brass,
        2.01 * s,
        2.93,
        z + 0.33,
        0.09 - j * 0.012,
        0.046,
        0.09 - j * 0.012,
        0,
        0,
        pi / 2,
      );
      b.add(ring, metal, brass, 2.12 * s, 2.65 + j * 0.089, z - 0.328, 0.1, 0.1, 0.1);
    }
    b.b(metal, 0x563622, 2.089 * s, 2.74, z - 0.45, 0.166, 0.253, 0.167);
    b.b(metal, brass, 2.089 * s, 2.74, z - 0.357, 0.128, 0.153, 0.02);
    b.add(ball, metal, iron, 2.089 * s, 2.74, z - 0.324, 0.04, 0.04, 0.04);
    b.add(round, metal, 0xa37037, x, 1.025, z + 0.573, 0.023, 3, 0.023, 0, 0, pi / 2);
    lamp(b, s * 2.34, 2.42, z - 0.2, 0.732);
    for (let i = 0; i < 10; i++) {
      b.add(
        ring,
        bronze,
        brass,
        s * 2.34,
        2.789 + i * 0.04,
        z - 0.2,
        0.029,
        0.043,
        0.035,
        ((i % 2) * pi) / 2,
      );
    }
    for (const y of [0.146, 0.964]) {
      b.b(bronze, 0x9e6a3d, x, y, z + 0.605, 2.99, 0.053, 0.073);
      for (let k = 0; k < 22; k++)
        b.add(ball, metal, brass, x - 1.44 + k * 0.134, y, z + 0.649, 0.013, 0.013, 0.013);
    }
    shade(stage, x, 0.094, z, 4, 2.3);
    if (s === -1) {
      const pot = new T.LatheGeometry(
        [
          [0, 0.03],
          [0.32, 0.03],
          [0.415, 0.16],
          [0.39, 0.35],
          [0.426, 0.39],
          [0.43, 0.43],
          [0.39, 0.44],
          [0.365, 0.33],
          [0.331, 0.17],
          [0.21, 0.09],
          [0, 0.09],
        ].map((p) => new T.Vector2(...p)),
        48,
      );
      counter(b, pot, z);
      for (let k = 0; k < 3; k++)
        b.add(hoop, metal, brass, -2.56, 1.13 + k * 0.149, z - 0.23, 0.393, 0.393, 0.46, 0, pi / 2);
      for (let k = 0; k < 30; k++)
        b.add(
          ball,
          metal,
          brass,
          -2.56 + 0.405 * cos((k * tau) / 30),
          1.34,
          z - 0.23 + 0.405 * sin((k * tau) / 30),
          0.016,
          0.016,
          0.016,
        );
      b.add(round, metal, 0xdd7822, -2.56, 1.38, z - 0.23, 0.37, 0.025, 0.37);
      for (let k of [-1, 1])
        b.add(ring, metal, brass, -2.56 + k * 0.41, 1.34, z - 0.23, 0.116, 0.119, 0.115);

      b.b(wood, 0x9c6b41, -2.66, 1.08, z + 0.289, 1.13, 0.066, 0.53);
    } else {
      const dyes = [0x274268, 0xe69a31, 0x8d4221, 0x1a6263];
      drapery(stage, b, z);
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 3; i++) {
          const x = 2.34 + i * 0.42;
          b.add(
            round,
            linen,
            dyes[(j + i) % 4],
            x,
            1.13 + j * 0.116,
            z + 0.32,
            0.065,
            0.41,
            0.065,
            0,
            0,
            pi / 2,
          );
          for (let f of [-0.15, -0.121, 0.125, 0.15])
            b.add(
              round,
              metal,
              brass,
              x + f,
              1.13 + j * 0.116,
              z + 0.32,
              0.066,
              0.012,
              0.066,
              0,
              0,
              pi / 2,
            );
          b.add(
            round,
            wood,
            ebony,
            x - 0.211,
            1.13 + j * 0.116,
            z + 0.32,
            0.032,
            0.014,
            0.032,
            0,
            0,
            pi / 2,
          );
        }
    }
    b.finish(stage);
  }
}
