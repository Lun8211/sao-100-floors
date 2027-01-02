// lairlight.js — 把事先追踪好的光读进来：data/lair_air.bin＝空气里一格一格的光（形状改了就重跑 bash room2/light/go.sh）；石头、水、雾、人都用这一份（2026-12-27）
//   档案长这样：4 个字节＝表头多长，表头（JSON：每一段叫什么、压过以后多长），后面一段一段接着（deflate-raw 压缩）
//   loadLairLight(电脑版＝true、手机＝false)：两种形状的指纹不一样，光是同一份。读不到就回 null，引擎用自己粗估的
import { floorFetch } from './files.js';
async function open(url) {
  const r = await floorFetch(url); if (!r.ok) throw new Error('读不到 ' + url); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = { H }; let p = 4 + n;
  await Promise.all(H.parts.map(([k, z]) => { const q = new Uint8Array(b, p, z); p += z; return new Response(new Blob([q]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer().then((v) => { o[k] = new Uint8Array(v); }); }));
  // 存的时候是「跟左边那格差多少」（比较好压）：加回来
  //   一次做一小段就让一让（不然走路会顿一下）
  let n0 = 0; for (const [k, , w, c] of H.parts) if (w) { const a = o[k]; for (let y = 0; y < a.length; y += w * c) { for (let i = y + c; i < y + w * c; i++) a[i] += a[i - c]; if ((n0 += w * c) > 1.2e6) { n0 = 0; await new Promise((ok) => setTimeout(ok)); } } }
  return o;
}
export async function loadLairLight(lit = true, base = import.meta.url) {
  try { const { H, vol } = await open(new URL('./data/lair_air.bin', base)); return { NX: H.NX, NY: H.NY, NZ: H.NZ, kv: H.kv, vol, sig: lit ? H.sig : H.sigLo }; } catch (e) { console.warn('大殿的光没读到：' + e.message); return null; }
}
// 反弹光（data/lair_gi.bin；light/gibake.py 算、lairgi.js 用）：读不到就回 null，放招照旧的画法
export async function loadLairGI(base = import.meta.url) {
  try {
    const o = await open(new URL('./data/lair_gi.bin', base)), { H } = o, { RK, NX, NZ, NY } = H, m = NX * NY * NZ, W = NX * 5, a = new Uint8Array(m * RK);
    // 空气：一层一层排成一大张（一排五层）
    for (let c = 0; c < RK; c++) for (let q = 0, i = c * m; q < m; q++, i++) { const x = q % NX, y = (q / NX | 0) % NY, z = q / (NX * NY) | 0; a[(c >> 2) * m * 4 + (((y / 5 | 0) * NZ + z) * W + (y % 5) * NX + x) * 4 + (c & 3)] = o.a[i]; }
    H.V = new Float32Array(o.v.buffer, o.v.byteOffset, o.v.byteLength / 4); return { H, a, d: o.d };
  } catch (e) { console.warn('反彈光没读到：' + e.message); return null; }
}
