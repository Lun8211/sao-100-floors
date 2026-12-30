// 地名擺在哪裡才不會互相蓋住。每塊佔住的地方是 {x0, y0, x1, y1}（CSS 像素）。純計算，不碰 DOM。

export const overlap = (a, b, gap = 0) => a.x0 < b.x1 + gap && b.x0 < a.x1 + gap && a.y0 < b.y1 + gap && b.y0 < a.y1 + gap;

const box = (x, y, w, h) => ({ x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2 });

// 名字相對於標記的方向，照順序試：下、上、右、左、四個斜角
const WAYS = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const RINGS = [0, 16, 34, 54]; // 旁邊擠不下時往外移幾像素（再用細線連回標記）

/** taken：已經佔住的地方（按鈕、比例尺……）；edge：離畫布邊緣至少幾像素 */
export function createFitter({ width, height, taken = [], edge = 4, gap = 3 }) {
  const used = [...taken];
  const free = (b) => b.x0 >= edge && b.y0 >= edge && b.x1 <= width - edge && b.y1 <= height - edge && !used.some((o) => overlap(b, o, gap));
  return {
    used, free,
    take(b) { used.push(b); return b; },
    /** 以 (x, y) 為中心佔住一塊 */
    hold(x, y, w, h = w) { return this.take(box(x, y, w, h)); },
    /**
     * 替 (x, y) 的標記找放得下 w×h 名字的地方並佔住。clear 是標記的半徑。
     * 回傳 {x, y, away}（名字中心；away 表示離標記較遠，要畫連線）；到處都擠不下時回傳 null。
     */
    place(x, y, w, h, clear = 10) {
      for (const far of RINGS) for (const [ax, ay] of WAYS) {
        const c = clear + far, cx = x + ax * ((ay ? c * 0.75 : c) + w / 2 + 2) * (ax ? 1 : 0), cy = y + ay * ((ax ? c * 0.6 : c) + h / 2 + 1);
        const b = box(cx, cy, w, h);
        if (free(b)) { this.take(b); return { x: cx, y: cy, away: far > 0, box: b }; }
      }
      return null;
    },
  };
}
