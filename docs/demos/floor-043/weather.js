import { random } from './chance.js';

// 石材、金屬貼圖的逐像素風化。純計算，可在背景執行緒執行。
export const pitted = ['quay', 'masonry', 'salt'];
export function weather({ alb, bump, fine, type, seed }) {
  // 每張圖百萬像素。先把不變的條件移出迴圈，三個色頻展開，數值與逐項計算相同。
  const N = 1024,
    rng = random(seed),
    patina = type === 'bronze' || type === 'verdigris' || type === 'forge',
    rugged = pitted.includes(type);
  const A = alb,
    B = bump,
    gain = patina ? 2.11 : type === 'paving' ? 2.22 : type === 'marquetry' ? 1.74 : 1.25,
    spread = rugged ? 46 : 30;
  for (let v = 0, k = 0; v < N; v++) {
    const row = N * ((v * 3) % N);
    for (let u = 0; u < N; u++, k++) {
      const j = 4 * k,
        f = fine[k] - 127,
        n = fine[((u * 3) % N) + row] - 127;
      const pores = (rng() - 0.5) * spread,
        chip = rugged && n > 42 && rng() < 0.32 ? 72 : 0;
      const d = f * gain + pores + n * 0.39 - chip;
      if (patina) {
        const stain = Math.min(1, Math.max(0, (-f - 0.47 * n - 6) / 38));
        A[j] = (A[j] + d) * (1 - stain) + stain * 69;
        A[j + 1] = (A[j + 1] + d) * (1 - stain) + stain * 151;
        A[j + 2] = (A[j + 2] + d) * (1 - stain) + stain * 138;
      } else {
        A[j] += d;
        A[j + 1] += d;
        A[j + 2] += d;
      }
      const e = d * 0.49 + pores * 0.25;
      // Three.js 用紅色讀高度、綠色讀粗糙度。兩者共用同一張線性貼圖。
      B[j] += e;
      B[j + 1] = 202 + f * 0.65 + pores;
      B[j + 3] = 255;
    }
  }
  return { alb: A, bump: B };
}
