import { lantern } from './joinery.js';
import { shine } from './glow.js';
import { pi, sin, cos, mesh, post, round, ball, ring, metal, lit, iron } from './kit.js';
import { bronze, brass, ebony, sphere } from './artisan.js';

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
