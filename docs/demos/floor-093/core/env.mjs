// 夜裡的環境反射：三張地圖用同一張，只做一次。每換一次地圖就重做，舊的那張不會被釋放，顯示記憶體會一直增加。
// 庭院沿用的正式 Demo 也經由 index.html 的 scopes 走這裡，所以這裡把 captain.mjs 的其他東西原樣轉出去。
import { makeEnv as make, buildCaptain as captainOf } from '../models/captain.mjs';
import { swiftRoots } from './captain-roots.mjs';
import { fuse } from './fuse.mjs';
import { enliven } from './motion.mjs';
import { refineCaptain } from '../models/captain-armour.mjs';
import { petalWings } from '../models/captain-wings.mjs';
export * from '../models/captain.mjs';
const kept = new WeakMap();
export function makeEnv(renderer) {
  if (!kept.has(renderer)) {
    const t = make(renderer);
    t.userData.shared = true;
    kept.set(renderer, t);
  }
  return kept.get(renderer);
}
// 手機用面數較少的版本。game.mjs 在建場景之前設定
export const quality = { low: false };
// 庭院外層（boss/court.mjs）要拿到團長的劍、翼與骨架，在這裡記下來。分身不記
export const captain = { now: null };
// 團長與分身都經過動作層：腳不滑、姿勢之間有過渡。團長本人另外換上精緻版的鎧甲與裙子
export function buildCaptain(o = {}) {
  const fine = !o.echo && !o.plain,
    c = captainOf(fine ? { ...o, noSkirt: true } : o);
  // 每把劍的正反兩面本來是兩個網格
  for (const s of [c.sword, c.second]) if (s) fuse(s.group);
  if (o.plain) return c;
  if (c.roots) swiftRoots(c.roots);
  if (fine) {
    refineCaptain(c, o.env, quality);
    petalWings(c, o.env, quality);
  }
  enliven(c, { role: o.echo ? 'echo' : 'boss' });
  if (fine) captain.now = c;
  return c;
}
