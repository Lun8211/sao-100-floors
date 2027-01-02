import { cos, sin, canvas } from './kit.js';
import { gate, step } from './layout.js';

import { streets, shopLots } from './lots.js';
export { streets, shopLots };
// 只在已選擇店面的巡街模式中追蹤鋪位，靠近街心時保留原側。
export function closestShop(n, p) {
  const q = shopLots[n],
    a = q.i * step;
  const x = p.x * cos(a) + p.z * sin(a),
    r = p.x * sin(a) - p.z * cos(a);
  const s = Math.abs(x) < 2 ? q.s : Math.sign(x);
  if (Math.abs(x) > 41 || r < 132 || r > gate) return n;
  if (s === q.s && Math.abs(r - q.r) < 12) return n;
  let best = n,
    d = 33.5;
  for (let k = 0; k < shopLots.length; k++) {
    const item = shopLots[k];
    const delta = Math.abs(item.r - r);
    if (item.i === q.i && item.s === s && delta < d) {
      best = k;
      d = delta;
    }
  }
  return best;
}
