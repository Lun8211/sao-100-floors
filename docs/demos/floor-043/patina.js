import { shared } from './chance.js';
import {
  T,
  canvas,
  thrift,
  sin,
  cos,
  pi,
  tau,
  post,
  round,
  ring,
  ball,
  metal,
  matte,
  wood,
  iron,
  mesh,
} from './kit.js';
import { brass, bronze, limestone, ebony, azur } from './artisan.js';
import { chestnut } from './joinery.js';
const rand = shared('patina', 599);
const cloth = canvas(1024, (g, n) => {
  for (let j = 0; j < 8; j++) {
    const u = j * 128,
      grad = g.createLinearGradient(u, 0, u + 128, 0);
    const col = j % 2 ? ['#d79340', '#ffd68a', '#ba6022'] : ['#dfc391', '#fff4d8', '#e9d3ae'];
    grad.addColorStop(0, col[0]);
    grad.addColorStop(0.18, col[1]);
    grad.addColorStop(0.86, col[0]);
    grad.addColorStop(1, col[2]);
    g.fillStyle = grad;
    g.fillRect(u, 0, 128, n);
    g.strokeStyle = '#5d372295';
    g.lineWidth = 2;
    g.setLineDash([6, 4]);
    for (const x of [u + 4, u + 123]) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, n);
      g.stroke();
    }
  }
  for (let i = 0; i < 22000; i++) {
    const u = rand() * n,
      v = rand() * n;
    g.fillStyle = rand() < 0.4 ? '#ffefbb35' : '#62370e29';
    g.fillRect(u, v, rand() * 2, rand() * 13);
  }
  for (let j = 0; j < 280; j++) {
    const x = rand() * n,
      y = rand() * n,
      r = 1 + rand() ** 3 * 81;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, '#6b35122f');
    grad.addColorStop(1, '#62361500');
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  for (const y of [6, 23, 985, 1007]) {
    g.fillStyle = '#7a431a80';
    g.fillRect(0, y, n, 4);
  }
});
const clothMat = new T.MeshStandardMaterial({
  map: cloth,
  bumpMap: cloth,
  bumpScale: 0.009,
  side: T.DoubleSide,
  roughness: 0.86,
  emissiveMap: cloth,
  emissive: 0x664321,
});
// 棚布的曲面。u 沿寬度，v 從牆邊到捲邊。
export function drape(s, z) {
  const top = s < 0 ? 3.14 : 3.02;
  return (u, v) => {
    const t = Math.min(1, v / 0.81),
      a = Math.max(0, (v - 0.81) / 0.19) * pi * 1.58;
    const folds = 0.023 * cos(tau * 8 * u) + 0.007 * cos(49 * pi * u + 0.67 * sin(t * 9));
    const y =
      top +
      0.755 * (1 - t) -
      0.124 * sin(t * pi) -
      0.089 * sin(u * pi) +
      folds +
      1.14 * u -
      0.146 * (1 - cos(a));
    return [
      s * (1.987 + 3.42 * u),
      y,
      z - 1.47 + 1.89 * t + 0.134 * sin(a) + 0.14 * u + 0.021 * cos(8 * u),
    ];
  };
}
// 棚布以連續曲面生成下垂與捲邊。
export function valance(parent, b, s, z) {
  const surface = new T.PlaneGeometry(1, 1, 96, 40),
    p = surface.attributes.position,
    uv = surface.attributes.uv,
    shape = drape(s, z);
  for (let k = 0; k < p.count; k++) p.setXYZ(k, ...shape(uv.getX(k), 1 - uv.getY(k)));
  // 開放的布邊加一道有厚度的滾邊。
  for (const u of [0, 1])
    for (let j = 0; j < 15; j++)
      b.beam(bronze, 0xb27939, shape(u, j / 15), shape(u, (j + 1) / 15), 0.028);
  surface.computeVertexNormals();
  mesh(parent, surface, clothMat).castShadow = true;
  for (let i = 0; i < 8; i++)
    b.beam(bronze, 0xab7333, shape(i / 8, 0.855), shape((i + 1) / 8, 0.855), 0.018);
  for (const u of [0, 1]) {
    const [x, y, d] = shape(u, 0.889);
    b.beam(bronze, 0x855130, [x, 2.44, z - 1.39], [x, y, d], 0.043);
    for (let k = 0; k < 4; k++)
      b.add(
        round,
        k % 2 ? metal : bronze,
        k % 2 ? iron : brass,
        x + (u ? 1 : -1) * s * (k * 0.041),
        y - 0.029,
        d - 0.086,
        0.146 - k * 0.016,
        0.044,
        0.146 - k * 0.016,
        0,
        0,
        pi / 2,
      );
    b.add(ball, metal, brass, x + (u ? 1 : -1) * s * 0.156, y - 0.026, d - 0.09, 0.032, 0.055, 0.055);
  }
}
// 瓦片沿長邊是直的，畫面上不必分段。分段的那份留給間接光取樣，存檔才對得上。
const [slate, lean] = [3, 1].map((parts) => {
  const geo = new T.BoxGeometry(1, 1, 1, 2, 1, parts),
    pos = geo.attributes.position;
  for (let j = 0; j < pos.count; j++) pos.setY(j, pos.getY(j) + 0.17 * cos(pos.getX(j) * tau) - pos.getZ(j) * 0.16);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
});
thrift.set(slate.attributes.position, { geo: lean, px: Infinity });
const terra = [0xb8582e, 0xc57848, 0x9f4925, 0xd0804a, 0xc76e3d, 0xab542e, 0xa25939];
export function ridges(b, x, h, z, w, id) {
  const columns = Math.ceil(w / 0.38),
    step = w / columns;
  for (let j = 0; j < columns; j++) {
    const u = x - w * 0.5 + (j + 0.5) * step;
    const drift = 0.014 * sin(j * 0.34 + id) - 0.023 * cos(0.66 * j);
    for (let k = 0; k < 13; k++) {
      const f = (k + 0.5) / 13;
      b.add(
        slate,
        matte,
        terra[Math.floor(rand() * 7)],
        u,
        h + 0.064 + 3.02 * f + drift + rand() * 0.032,
        z + 0.78 - 5.72 * f,
        step * 0.985,
        0.105,
        0.568,
        (rand() - 0.5) * 0.059,
        0.48 + rand() * 0.039,
        drift,
      );
    }
    b.add(post, matte, 0xbd7444, u, h + 2.97, z - 5, 0.188, step + 0.02, 0.188, 0, 0, pi / 2);
  }
}
export function flue(b, x, h, z, id) {
  const level = h + 4.05 + 0.28 * (id % 4),
    span = 1.04 + 0.1 * (id % 2);
  b.b(limestone, 0xdec6a7, x, (level + h + 1) * 0.5, z, span, level - h - 1, span);
  for (const dy of [-1.42, -0.46, -0.24, 0])
    b.b(limestone, dy === 0 ? 0xffe8c2 : 0xd9b489, x, level + dy, z, span + 0.28, 0.14, span + 0.28);
  b.b(matte, 0x352520, x, level + 0.35, z, span * 0.74, 0.59, span * 0.74);
  for (let i of [-1, 1])
    for (let j of [-1, 1])
      b.b(limestone, 0xe2c89b, x + i * 0.42, level + 0.37, z + j * 0.42, 0.21, 0.62, 0.21);
  b.b(limestone, 0xecd4ab, x, level + 0.75, z, 1.57, 0.19, 1.55);
  for (let i of [-1, 1])
    b.b(matte, 0xb97145, x + 0.41 * i, level + 0.96, z, 0.97, 0.16, 1.64, 0, 0, -0.31 * i);
}
export function shutters(b, u, y, z, id) {
  const tone = [0x85431f, 0x4c5b49, 0x976441, 0x543c30][id % 4];
  for (const s of [-1, 1]) {
    const rot = s * (0.23 + rand() * 0.91);
    const x = u + s * (1.62 + 0.24 * cos(rot)),
      d = z + 0.67 + 0.24 * Math.abs(sin(rot));
    b.b(chestnut, tone, x, y, d, 0.46, 2.53, 0.1, rot);
    for (let j = 0; j < 14; j++)
      b.b(
        chestnut,
        tone,
        x + sin(rot) * 0.071,
        y - 1.095 + 0.163 * j,
        d + cos(rot) * 0.071,
        0.396,
        0.12,
        0.067,
        rot,
        0.32,
      );
    for (const t of [-1, 1])
      b.b(
        bronze,
        iron,
        x + sin(rot) * 0.14,
        y + t * 0.92,
        d + cos(rot) * 0.14,
        0.421,
        0.081,
        0.047,
        rot,
      );
  }
}
export function gutter(b, x, h, z, w) {
  b.add(post, azur, 0x839781, x, h - 0.287, z + 1.04, 0.127, w + 0.31, 0.127, 0, 0, pi / 2);
  for (let k = 0; k < w; k += 1.63) {
    b.add(ring, metal, 0x805329, x - w * 0.49 + k, h - 0.28, z + 1.036, 0.168, 0.157, 0.163, pi / 2);
    b.beam(
      wood,
      ebony,
      [x - w * 0.49 + k, h - 0.95, z + 0.34],
      [x - w * 0.49 + k, h - 0.39, z + 0.98],
      0.092,
    );
  }
}
