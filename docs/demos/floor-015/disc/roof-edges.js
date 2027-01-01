// 屋簷、山牆邊與屋脊的實體瓦片：烘焙模型的屋面是平板，邊緣像刀切的一樣直。這裡沿著屋面外緣逐片鋪上有厚度、長短不一的瓦，屋脊加一排弧形脊瓦。
// ai_assisted: true · human_reviewed: true
import { KIT_INDEX as K } from './kit-layers.js';
const TILED = new Set([K.roof_slate, K.roof_shingle]), LIMIT = 9000;
const sub = (a, b) => a.map((v, k) => v - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
/** 找出模型裡所有朝上屋面的外緣與屋脊 */
function rims(item, [P, , , C, L, I]) {
  const s = item.sc / 65535, at = (w) => [0, 1, 2].map((k) => item.off[k] + P[w * 4 + k] * s), key = (p) => p.map((v) => Math.round(v * 40)).join(), edges = new Map();
  for (let k = item.i0; k < item.i0 + item.ni; k += 3) {
    const w = [0, 1, 2].map((q) => item.v0 + I[k + q]), layer = L[w[0] * 4]; if (!TILED.has(layer)) continue;
    const p = w.map(at), n = unit(cross(sub(p[1], p[0]), sub(p[2], p[0]))); if (n[1] < 0.25 || n[1] > 0.985) continue;
    for (let q = 0; q < 3; q++) {
      const a = p[q], b = p[(q + 1) % 3], ka = key(a), kb = key(b), id = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      (edges.get(id) ?? edges.set(id, []).get(id)).push({ a, b, c: p[(q + 2) % 3], n, layer, tint: Array.from(C.subarray(w[q] * 4, w[q] * 4 + 4)) });
    }
  }
  return [...edges.values()];
}
export function roofEdges(item, views, mesh) {
  if (!views) return; let seed = 7 + item.label.length * 131, used = 0; const R = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const lo = item.off, hi = item.off.map((v, k) => v + item.ext[k] * item.sc / 65535), keep = (p) => p.map((v, k) => Math.min(hi[k] - 0.002, Math.max(lo[k] + 0.002, v)));
  const face = (l, tint, ...p) => { p = p.map(keep); if (Math.hypot(...cross(sub(p[1], p[0]), sub(p[2], p[0]))) > 1e-5) { mesh.tint = tint; mesh.face(l, ...p); mesh.tint = null; } };
  for (const e of rims(item, views)) {
    const { a, b, c, n, layer, tint } = e[0], len = Math.hypot(...sub(b, a)); if (len < 0.16 || used > LIMIT) continue;
    const ax = unit(sub(b, a)), level = Math.abs(ax[1]) < 0.12;
    const shade = (d) => { const v = 0.66 + 0.62 * R(); return [tint[0] * v * d, tint[1] * v * d * (0.95 + 0.08 * R()), tint[2] * v * d * (0.90 + 0.14 * R()), tint[3]].map((x) => Math.min(255, Math.round(x))); };
    if (e.length === 1) {
      // Inwards runs up the slope at an eave and across it at a gable; the tile end hangs a little below the board.
      let into = cross(n, ax); if (dot(into, sub(c, a)) < 0) into = into.map((v) => -v);
      if (level && c[1] < a[1]) continue; // top edge against a wall
      const step = level ? 0.23 : 0.30, count = Math.max(1, Math.round(len / step)), deep = level ? 0.30 : 0.17;
      for (let k = 0; k < count; k++, used++) {
        const w = len / count, s0 = k * w + 0.008, s1 = (k + 1) * w - 0.008, up = 0.026 + 0.026 * R(), out = 0.012 + 0.05 * R(), drop = 0.022 + 0.035 * R(), skew = (R() - 0.5) * 0.022, t = shade(1), P = (s, i, h) => [0, 1, 2].map((q) => a[q] + ax[q] * s + into[q] * i + n[q] * h);
        const A = P(s0, -out, up + skew), B = P(s1, -out, up - skew), T1 = P(s1, deep, 0.006), T0 = P(s0, deep, 0.006), A2 = P(s0, -out, up + skew - drop - 0.02), B2 = P(s1, -out, up - skew - drop - 0.02);
        const quad = (l, d, p, q, r, o, face_) => { const m = cross(sub(q, p), sub(r, p)); dot(m, face_) < 0 ? face(l, d, o, r, q, p) : face(l, d, p, q, r, o); }, dark = shade(0.62), back = into.map((v) => -v);
        quad(layer, t, A, B, T1, T0, n); quad(layer, dark, A2, B2, B, A, back); quad(layer, dark, P(s0, 0.10, 0), A2, A, T0, ax.map((v) => -v)); quad(layer, dark, B2, P(s1, 0.10, 0), T1, B, ax);
      }
    } else if (level && e.every((x) => x.c[1] < a[1] - 0.03) && dot(e[0].n, e[1].n) < 0.93) {
      const side = unit(cross([0, 1, 0], ax)), count = Math.max(1, Math.round(len / 0.36));
      for (let k = 0; k < count; k++, used++) {
        const w = len / count, s0 = k * w, s1 = (k + 1) * w + 0.03, r0 = 0.115 + 0.012 * R(), r1 = r0 - 0.02, t = shade(0.95), P = (s, r, g) => [0, 1, 2].map((q) => a[q] + ax[q] * s + side[q] * r * Math.sin(g) * 1.15 + (q === 1 ? r * Math.cos(g) * 0.72 - 0.012 : 0));
        for (let j = -2; j < 2; j++) { const g = j * 0.86, h = (j + 1) * 0.86, m = [side[0] * Math.sin((g + h) / 2), Math.cos((g + h) / 2), side[2] * Math.sin((g + h) / 2)], p = [P(s0, r0, g), P(s1, r1, g), P(s1, r1, h), P(s0, r0, h)]; dot(cross(sub(p[1], p[0]), sub(p[2], p[0])), m) < 0 ? face(layer, t, p[3], p[2], p[1], p[0]) : face(layer, t, ...p); }
      }
    }
  }
}
