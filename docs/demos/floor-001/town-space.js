// 城鎮裡腳踩的高度。只做數學，不匯入 three.js，node 可直接測試。
// 數字量自模型：南門樓連著一塊石板，迷宮塔門前有四級石階。
const GATE = { x: 12.1, from: 19.85, to: 32.6, y: 0.19 };
const STEPS = [3, 2, 1, 0].map(i => ({ x: 3.5 + i * 0.25, from: 107.3 - i * 0.64, to: 112, y: 1.1 - i * 0.27 }));
const EDGE = 0.3;   // 公尺。踏上邊緣的這段距離內慢慢升高

function on(slab, x, z) {
  const out = Math.max(Math.abs(x) - slab.x, slab.from - z, z - slab.to, 0) / EDGE;
  return out >= 1 ? 0 : 1 - out * out * (3 - 2 * out);
}

// ground 是沒有石板時的地面高度，loaded 說明哪些模型已經出現。
export function footing(x, z, ground, loaded) {
  let y = ground;
  // 從低到高一塊一塊疊上去。
  for (const slab of [...loaded.gate ? [GATE] : [], ...loaded.tower ? STEPS : []]) if (slab.y > y) y += (slab.y - y) * on(slab, x, z);
  return y;
}
