// ground-tint.js — 東部地表底色：平原、主島外圍、驛站三張面片共用，接縫兩側算出同一個顏色。
// 顏色跟著成因走：近河濕綠、遠河乾黃、近海沙色、河床淤泥、路旁塵土、城外田區。
import { LECTIO_CORE, SEA_Y, eastRoadInfo, riverInfo, shoreDistance } from './east-plain.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoothstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
// 田區（世界座標，順著平原路與縱貫路排）：[中心x, 中心z, 半寬, 半長, 轉角, 種類]
export const FIELDS = [
  [330, -176, 22, 15, .22, 'wheat'], [338, -138, 24, 16, .16, 'olive'], [332, -98, 24, 15, -.1, 'wheat'],
  [286, -76, 17, 12, -.2, 'olive'], [222, -92, 9, 12, .5, 'wheat'], [287, -226, 24, 13, .12, 'olive'], [380, -118, 17, 24, .1, 'wheat'],
  [246, -44, 12, 14, .15, 'olive'], [382, -178, 18, 18, .2, 'olive'],
];
export const fieldAt = (x, z) => {
  for (const f of FIELDS) {
    const dx = x - f[0], dz = z - f[1], c = Math.cos(f[4]), s = Math.sin(f[4]), u = dx * c + dz * s, v = -dx * s + dz * c;
    const inset = Math.min(f[2] - Math.abs(u), f[3] - Math.abs(v)); if (inset > -1.5) return { kind: f[5], inset, u, v };
  }
  return null;
};

export function groundTint(THREE) {
  const C = (h) => new THREE.Color(h);
  const dry = C(0xb9ad72), grass = C(0x8ea25f), lush = C(0x5f8747), sand = C(0xdcc99a), silt = C(0x94815a), wheat = C(0xd0b160), soil = C(0xa58a5c), dust = C(0xcdb98d), bedC = C(0x6f7a5e), deep = C(0x3f6f74);
  return (c, x, z, y) => {
    const rv = riverInfo(x, z), s = shoreDistance(x, z);
    const n = .5 + .5 * Math.sin(x * .037 + Math.sin(z * .029) * 2.2) * Math.sin(z * .033 + Math.sin(x * .021) * 1.8);
    const moist = clamp01(1 - smoothstep(9, 23.5, rv.d) + .3 * smoothstep(-120, 40, z)); // 離河近、地勢低就濕
    c.copy(dry).lerp(grass, .35 + .5 * n).lerp(lush, moist * (.45 + .4 * n));
    const f = fieldAt(x, z); if (f) { const e = smoothstep(-1.5, 1.2, f.inset); c.lerp(f.kind === 'wheat' ? wheat : soil, e * (f.kind === 'wheat' ? .85 : .42)); }
    c.lerp(sand, 1 - smoothstep(9, 21, s + n * 6 - 3));
    if (rv.d < 12) c.lerp(silt, (1 - smoothstep(5.4, 9.5, rv.d)) * .8).lerp(bedC, 1 - smoothstep(3.5, 5.6, rv.d));
    if (y < SEA_Y) c.lerp(deep, smoothstep(.4, 5, SEA_Y - y));
    const rd = eastRoadInfo(x, z).d; if (rd < 6.4) c.lerp(dust, (1 - smoothstep(2.8, 6.4, rd)) * .6);
    const cd = Math.hypot(x - LECTIO_CORE.x, z - LECTIO_CORE.z); if (cd < 62) c.lerp(dust, (1 - smoothstep(49, 62, cd)) * .55);
    return c;
  };
}
