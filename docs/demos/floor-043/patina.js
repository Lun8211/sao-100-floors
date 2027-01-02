import { T, thrift, sin, cos, pi, tau } from './kit.js';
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
