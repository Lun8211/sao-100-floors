// 金境的白石大山：擋路範圍要貼著看得見的石面，人不能走進石頭裡，也不能被空氣擋住；山兩側要繞得過去。
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
// 網頁由 importmap 找 three，這裡自己指過去。
registerHooks({ resolve: (id, at, next) => next(id === 'three' ? new URL('../floor-041/three.module.min.js', import.meta.url).href : id, at) });
// 金脈圖要用畫布畫，這裡只看形狀，給一張空白的。
const blank = new Uint8ClampedArray(1024 * 1024 * 4);
const pen = new Proxy(function () {}, {
  get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'getImageData' ? () => ({ data: blank }) : pen),
  apply: () => pen,
  set: () => true,
});
globalThis.Path2D ??= class { constructor() { return pen; } };
globalThis.window ??= globalThis;
globalThis.addEventListener ??= () => {};
globalThis.location ??= { search: '', hash: '' };
globalThis.document ??= { createElement: () => ({ getContext: () => pen, style: {} }), addEventListener() {} };

const { massif, peak } = await import('./whitestone.js');
const { drape, hullGap, pose, slice } = await import('./footprint.js');
const { height } = await import('./relief.js');
const { H, tower } = await import('./layout.js');
const x0 = peak.x,
  r0 = tower + peak.r,
  floor = (x, r) => height(0, false, x, r),
  hulls = [],
  edge = [],
  slopes = [];
massif(
  (geo, _, dx, dr, y, wide, ...rest) => {
    const at = [x0 + dx, y, -(r0 + dr), wide, ...rest],
      m = pose(...at),
      p = geo.attributes.position.array;
    let top = -Infinity;
    for (let k = 0; k < p.length; k += 3) top = Math.max(top, m[1] * p[k] + m[5] * p[k + 1] + m[9] * p[k + 2] + m[13]);
    slopes.push(top);
    if (wide < 14) return;
    const list = drape(0, geo, floor, 12, ...at).filter(Boolean);
    assert.ok(list.length > 3, '每座峰都有擋路範圍');
    hulls.push(...list);
    // 看得見的石面在膝蓋到頭頂之間的輪廓。
    const flat = new Float32Array(p.length);
    for (let k = 0; k < p.length; k += 3) {
      const [x, h, z] = [0, 1, 2].map((j) => m[j] * p[k] + m[4 + j] * p[k + 1] + m[8 + j] * p[k + 2] + m[12 + j]);
      flat.set([x, h - floor(x, -z), z], k);
    }
    edge.push(...slice({ attributes: { position: { array: flat } }, index: geo.index }, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], 0, 0.5, 1.6));
  },
  (dx, dr) => floor(x0 + dx, r0 + dr),
);
const highest = Math.max(...slopes);
assert.ok(highest > 330 && highest < H - 5, '峰頂要高，但不能頂穿第 44 層的底盤：' + highest.toFixed(1));

const n = {},
  gap = (x, z) => Math.min(...hulls.map((o) => (Math.hypot(o.x - x, o.z - z) > o.reach + 40 ? 1e3 : hullGap(o.hull, x, z, n))));
// 石面上的每一點都該在範圍裡面或邊上。
const poke = edge.map(([x, z]) => gap(x, z)).sort((a, b) => a - b);
assert.ok(poke.at(-1) < 0.6, '石面露在擋路範圍外 ' + poke.at(-1).toFixed(2));
// 從外面走過來，停下的地方離石面多遠。
const stops = [];
for (let k = 0; k < 180; k++) {
  const a = (k * Math.PI) / 90;
  for (let d = 200; d > 8; d -= 0.25) {
    const x = x0 + Math.sin(a) * d,
      z = -r0 - Math.cos(a) * d;
    if (gap(x, z) > 0.3) continue;
    // 峭壁上人走不到，不算。
    if (Math.hypot(floor(x + 2, -z) - floor(x - 2, -z), floor(x, -z + 2) - floor(x, -z - 2)) > 6) break;
    stops.push([Math.min(...edge.map(([u, v]) => Math.hypot(u - x, v - z))), k * 2, d]);
    break;
  }
}
stops.sort((a, b) => a[0] - b[0]);
console.log('峰頂', highest.toFixed(1), '外框', hulls.length, '停步距離 中位', stops[stops.length >> 1][0].toFixed(2), '最遠', stops.slice(-4).map((s) => s.map((v) => +v.toFixed(1)).join('/')).join(' '));
assert.ok(stops[stops.length >> 1][0] < 1.5 && stops.at(-1)[0] < 5, '有空氣牆');
console.log('peak-check ok');
// 引進來的材質還排著隊要畫貼圖，這裡用不到。
process.exit(0);
