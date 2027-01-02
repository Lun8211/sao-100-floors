// Boss 血條、字幕與提示訊息的擺放：量出畫面上看得到的按鈕與面板，把這三樣放進空位，互不重疊。
// 先放血條，再放字幕，最後放訊息；位置盡量靠近原本想放的地方，放不下時改窄一點換行。
const GAP = 6, EDGE = 8;
const UI = ['header.hf>*', 'nav.hf>*', 'aside.hf', 'output.hf', '#minimap', '#stick', '#quick>*', '#combo', '#combat button', '#inspect',
  '.th-minimap', '.th-hp', '.th-stick', '.th-btn', '.th-btn *', '.th-pm', '.th-face', '.th-interact button'].join();

const overlap = (x, y, w, h, r) => Math.max(0, Math.min(x + w, r.right + GAP) - Math.max(x, r.left - GAP)) * Math.max(0, Math.min(y + h, r.bottom + GAP) - Math.max(y, r.top - GAP));

/** 在 W×H 的畫面裡替 w×h 的框找位置：水平置中、上緣靠近 wantY；cost 含重疊面積，所以沒有空位時會選壓到最少的地方 */
export function freeSpot(w, h, rects, W, H, wantY, mid = (W - w) / 2) {
  const xs = [mid, EDGE, W - EDGE - w], ys = [wantY, EDGE, H - EDGE - h];
  for (const r of rects) { xs.push(r.right + GAP, r.left - GAP - w); ys.push(r.bottom + GAP, r.top - GAP - h); }
  let best = { x: mid, y: wantY, cost: Infinity, hit: Infinity };
  for (const y of ys) {
    if (y < EDGE - 0.5 || y + h > H - EDGE + 0.5) continue;
    for (const x of xs) {
      if (x < EDGE - 0.5 || x + w > W - EDGE + 0.5) continue;
      const near = Math.abs(y - wantY) + Math.abs(x - mid) * 0.6;
      if (near >= best.cost) continue;
      let hit = 0; for (const r of rects) hit += overlap(x, y, w, h, r);
      const cost = near + (hit > 0.5 ? 1e4 + hit : 0);
      if (cost < best.cost) best = { x, y, cost, hit: hit > 0.5 ? hit : 0 };
    }
  }
  return best;
}

export class HudLayout {
  constructor() {
    this.items = [
      { id: 'bossbar', widths: [520, 440, 380, 330, 280], fixed: true, y: () => 12, fightY: (H, h, W) => (H > W && W <= 640 ? 57 : 7) },
      { id: 'subtitle', widths: [760, 520, 400, 300, 230, 180], y: (H, h) => H * 0.82 - h, fightY: (H, h, W) => (W > H ? H - EDGE - h - (H > 520 ? 84 : 0) : H * 0.8 - h) },
      { id: 'toast', widths: [520, 400, 300, 230, 180], y: (H) => H * 0.18, fightY: (H, h, W) => (H > 520 && W > 640 ? 128 : EDGE), side: true },
    ];
    this.next = 0;
  }
  /** 每幀呼叫，實際約每 0.15 秒量一次；now=true 立刻重排（文字剛換時） */
  update(now = false) {
    const t = performance.now();
    if (!now && t < this.next) return;
    this.next = t + 150;
    const live = this.items.filter((i) => (i.el ??= document.getElementById(i.id))?.classList.contains('on')); // 血條在戰鬥程式啟動時才建立
    if (!live.length) return;
    const rects = [...document.querySelectorAll(UI)].filter((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true })).map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height);
    for (const i of live) { this.place(i, rects); rects.push(i.el.getBoundingClientRect()); }
  }
  place(i, rects) {
    // 首領戰中（fight-view.js）上方中央留給三個頭：字幕貼近下緣，訊息靠左
    const { el, widths, fixed } = i, W = innerWidth, H = innerHeight, fight = document.documentElement.classList.contains('chief-fight'), wantY = (h) => (fight && i.fightY ? i.fightY(H, h, W) : i.y(H, h));
    const key = () => [W, H, fight, el.offsetHeight, fixed ? '' : el.textContent, ...rects.map((r) => [r.left, r.top, r.right, r.bottom].map(Math.round))].join();
    if (key() === i.key) return;
    const size = (w) => { el.style.maxWidth = `${w}px`; el.style.width = fixed ? `${w}px` : 'max-content'; };
    let best = null;
    el.style.left = '0px';
    for (const max of widths) {
      if (fixed && max < 330 && W > 640 && H > 520) continue; // 桌機的字較大，血條太窄會擠到
      const w = Math.min(max, W - 2 * EDGE); size(w);
      const r = el.getBoundingClientRect(), s = freeSpot(r.width, r.height, rects, W, H, wantY(r.height), fight && i.side ? EDGE : undefined);
      s.cost += (Math.min(widths[0], W - 2 * EDGE) - w) * 0.2;
      if (!best || s.cost < best.cost) best = { ...s, w };
    }
    size(best.w);
    el.style.left = `${Math.round(best.x)}px`; el.style.top = `${Math.round(best.y)}px`;
    i.key = key();
  }
}
