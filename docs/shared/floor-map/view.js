// 全層地圖看到樓層的哪一塊。view 是 {x, y, span}：畫面正中的地圖座標（x 向東、y 向北，公尺）與整個畫面寬度相當於幾公尺；
// size 是 {width, height}，畫布的 CSS 像素。純計算，不碰 DOM。

export const RULES = {
  centre: { x: 0, y: 0 }, // 樓層中心
  reach: 1000,            // 畫面正中離樓層中心最遠可以拖到哪裡（公尺）
  nearest: 120,           // 放到最大時畫面寬度的公尺數
  around: 320,            // 「我的位置」：短邊看得到幾公尺
  least: 0.9,             // 一公尺至少幾個 CSS 像素才認得出房子；目標太遠時就不硬塞進同一個畫面
  room: 150,              // 主角四周留的公尺數，目標四周留一半
  sides: { x: 56, y: 64 },// 看整層時四邊留給名字與比例尺的 CSS 像素
  inner: 0.5,             // 畫面很矮或很窄時，整層至少佔畫面的幾成；0 表示四邊一定留滿
};

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const tall = ({ width, height }) => height / width;

export function createFrame(rules = {}) {
  const R = { ...RULES, ...rules };

  /** 把 view 留在樓層範圍內。widest 是看整層時的 span */
  const hold = ({ x, y, span }, widest) => ({
    x: clamp(x, R.centre.x - R.reach, R.centre.x + R.reach),
    y: clamp(y, R.centre.y - R.reach, R.centre.y + R.reach),
    span: clamp(span, R.nearest, Math.max(widest * 1.25, R.nearest)),
  });

  /** 主角在正中，近到認得出路與房子 */
  const near = (at, size) => ({ x: at.x, y: at.y, span: R.around * Math.max(1, 1 / tall(size)) });

  /** 剛打開的樣子：主角與目標都在畫面裡；兩者太遠就只看主角 */
  function opening(at, goal, size) {
    const close = near(at, size);
    if (!goal) return close;
    const box = (k) => [Math.min(at[k] - R.room, goal[k] - R.room / 2), Math.max(at[k] + R.room, goal[k] + R.room / 2)];
    const [x0, x1] = box('x'), [y0, y1] = box('y');
    const span = Math.max(close.span, x1 - x0, (y1 - y0) / tall(size));
    return size.width / span < R.least ? close : { x: (x0 + x1) / 2, y: (y0 + y1) / 2, span };
  }

  /** 放得下所有 points 的畫面 */
  function whole(points, size) {
    const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const inner = (side, edge) => Math.max(side - 2 * edge, side * R.inner);
    const metre = Math.max((x1 - x0) / inner(size.width, R.sides.x), (y1 - y0) / inner(size.height, R.sides.y));
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, span: metre * size.width };
  }

  /** 放大 factor 倍；畫面上 (u, v)（0..1）底下的那一點不動 */
  function zoomed(view, factor, u, v, size, widest) {
    const next = hold({ ...view, span: view.span / factor }, widest), grown = view.span - next.span;
    return hold({ x: view.x + (u - 0.5) * grown, y: view.y - (v - 0.5) * grown * tall(size), span: next.span }, widest);
  }

  /** 拖動。dx、dy 都以畫面寬度為 1 */
  const panned = (view, dx, dy, widest) => hold({ ...view, x: view.x - dx * view.span, y: view.y + dy * view.span }, widest);

  return { rules: R, hold, near, opening, whole, zoomed, panned };
}

/** 畫面上 (u, v)（0..1）是地圖的哪一點 */
export const pointAt = (view, u, v, size) => ({ x: view.x + (u - 0.5) * view.span, y: view.y - (v - 0.5) * view.span * tall(size) });

/** 地圖上的一點在畫布的哪裡（CSS 像素） */
export function projector(view, size) {
  const k = size.width / view.span;
  return Object.assign((p) => [size.width / 2 + (p.x - view.x) * k, size.height / 2 - (p.y - view.y) * k], { k });
}

/** 畫面外的點停在邊緣內 edge 像素處：{x, y, angle}，angle 自北順時針；看得到時回傳 null */
export function rimMark(view, point, size, edge = 30) {
  const [x, y] = projector(view, size)(point), dx = x - size.width / 2, dy = y - size.height / 2;
  const over = Math.max(Math.abs(dx) / (size.width / 2 - edge), Math.abs(dy) / (size.height / 2 - edge));
  if (over <= 1) return null;
  return { x: size.width / 2 + dx / over, y: size.height / 2 + dy / over, angle: Math.atan2(dx, -dy) };
}

/** 距離的寫法 */
export function metres(a, b) {
  const d = Math.hypot(a.x - b.x, a.y - b.y);
  return d < 995 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`;
}

/** 比例尺：不超過 room 像素的最長整數，{metres, width} */
export function scaleBar(k, room = 110) {
  const steps = [5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
  const m = steps.filter((s) => s * k <= room).pop() ?? steps[0];
  return { metres: m, width: m * k };
}
