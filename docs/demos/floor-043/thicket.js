// 木境林下的灌木：枝葉用全城共用的葉片圖集，一叢只有十幾片。底下的葉暗，頂上的亮。
import { T } from './kit.js';
import { cells, Fronds } from './verdure.js';
import { random } from './chance.js';

const UP = new T.Vector3(0, 1, 0),
  { sin, cos, sqrt, PI } = Math;
// 一叢寬約二、高約一，底部貼地。bloom 是頂上開花的比例。
function shrub(seed, count, bloom) {
  const f = new Fronds(),
    rand = random(seed);
  for (let k = 0; k < count; k++) {
    const v = (k + 0.5) / count,
      a = k * 2.4 + rand() * 0.6,
      up = sin(1.5 * v ** 1.15),
      ring = sqrt(1 - (0.97 * up) ** 2),
      r = (0.5 + 0.34 * rand()) * ring + 0.06,
      out = new T.Vector3(sin(a) * ring, 0.25 + up * 0.9, cos(a) * ring).normalize(),
      flowering = v > 0.25 && rand() < bloom,
      size = (0.72 + 0.34 * rand()) * (flowering ? 0.66 : 1),
      lift = flowering ? 1.14 : 1,
      shade = flowering ? 0.8 + 0.34 * up : 0.36 + 0.72 * up;
    f.card(
      flowering ? cells.blossom : cells.leaf,
      new T.Vector3(sin(a) * r * lift, 0.1 + 0.6 * up * lift, cos(a) * r * lift),
      out.clone().add(new T.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.7)),
      UP,
      size,
      size,
      flowering ? 0xffabc8 : [0x6d9440, 0x86ab4c, 0x557f3a][k % 3],
      { normal: out, turn: rand() * 2 * PI, sway: 0.25 + 0.5 * up, top: shade * 1.12, low: shade * 0.82, puff: 0.7 },
    );
  }
  return f.build();
}
export const shrubs = [shrub(7, 25, 0), shrub(19, 31, 0.36), shrub(31, 15, 0)];
