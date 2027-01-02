import { lampLit } from './glow.js';
import { T, canvas, Batch, wood } from './kit.js';

// 中距離的窗是一塊平板，黃昏時和近處的玻璃一樣亮燈。著色器沿用木料的，圖換成淡淡的反光。
const dim = wood.clone();
dim.map = dim.bumpMap = canvas(64, (g, n) => {
  const sheen = g.createLinearGradient(0, 0, n, n);
  for (const [t, tone] of [[0, '#dfe6e8'], [0.35, '#f4f7f7'], [0.5, '#d2dbde'], [0.8, '#eef2f2'], [1, '#dfe6e8']]) sheen.addColorStop(t, tone);
  g.fillStyle = sheen;
  g.fillRect(0, 0, n, n);
});
dim.roughness = 0.42;
dim.onBeforeCompile = wood.onBeforeCompile;
dim.customProgramCacheKey = wood.customProgramCacheKey;
lampLit(dim, { strength: 3.4 });
const panel = new T.PlaneGeometry(1, 1);
const boardMaterial = (map) => new T.MeshStandardMaterial({ map, roughness: 0.62 });
// 走近樓房才會做門牌。先給一件樣品，讓著色器提早編好。
export function sample() {
  const b = new Batch(),
    g = new T.Group();
  b.add(panel, boardMaterial(canvas(1, () => {})), 0xffffff, 0, 0, 0, 1, 1, 1);
  b.finish(g, true);
  return g.children;
}
