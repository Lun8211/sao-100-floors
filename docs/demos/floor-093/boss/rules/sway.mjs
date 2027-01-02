// 變拍（層主 2026-12-29）。她認真起來之後（g.keen，choose.mjs）才有；還不熟的人很少讓她認真起來，幾乎遇不到。
//   四招連擊：圈與圈之間壓短，短多少每次不一樣。動作、特效、鏡頭都讀 b.art.t，那個時鐘走快一點，全部跟著快，不用另外改。
//   十三劍：同一組的四個拍子換順序，整組一樣長。
// 壓短多少在起手時就決定好，亮圈從出現就是準的。數值在 config.mjs 的 CFG.sway。不碰畫面。
import { CFG, FINALE } from './config.mjs';

const { floor, max, min } = Math;
// 隊友擋著的時候不變：玩家看不到圈，變了也沒有意義
const serious = g => g.keen && g.boss.target === 'player';

/* ---------- 四招連擊 ---------- */
// 這一次哪幾段壓短：{ from, to } 是那一招自己的第幾秒到第幾秒，less 短幾秒
export const swayArt = (g, k) =>
  serious(g) ? CFG.sway.art[k].map(([from, to, lo, hi]) => ({ from, to, less: lo + g.rnd() * (hi - lo) })) : [];
// 從現在走到那一招的第 t 秒，真的要幾秒
export function until(q, t) {
  let sec = t - q.t;
  for (const { from, to, less } of q.sway) sec -= (max(0, min(t, to) - max(q.t, from)) / (to - from)) * less;
  return sec / q.rate;
}
// 過了 dt 秒，那一招走到第幾秒。剛好在中間跨過頭尾也要算準，不然圈會差一點
export function onward(q, dt) {
  let left = dt * q.rate,
    { t } = q;
  for (const { from, to, less } of q.sway) {
    if (t >= to) continue;
    const plain = min(left, max(0, from - t));
    t += plain;
    left -= plain;
    if (left <= 0) return t;
    const fast = (to - from) / (to - from - less),
      part = min(left * fast, to - t);
    t += part;
    left -= part / fast;
  }
  return t + left;
}

/* ---------- 十三劍 ---------- */
const orders = l => (l.length < 2 ? [l] : l.flatMap((v, i) => orders(l.filter((_, j) => j !== i)).map(r => [v, ...r]))),
  // 重劍之前至少留 heavy 秒；和原本一樣的不要
  OTHER = FINALE.beats.map(own => orders(own).filter(l => l.at(-1) >= CFG.sway.heavy && l.some((v, i) => v !== own[i])));
// 第 i 組（從 0 算）這一次的拍子
export const swayBeats = (g, i) =>
  serious(g) && g.rnd() < CFG.sway.odds ? OTHER[i][floor(g.rnd() * OTHER[i].length)] : FINALE.beats[i];

// 結果頁：變拍之後的那一劍，玩家怎麼應對。what、gap：沒彈開的是哪一招、和上一圈隔幾秒，看得出多密才接不住
export const tally = (g, r, what, gap) => {
  const s = g.stats.sway;
  s.n++;
  s[r]++;
  if (r === 'hit' || r === 'guard') s.late.push([what, gap, r]);
};
