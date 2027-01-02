// 在畫布上拖動、雙指或滾輪縮放、點選。send 收到：
// { do:'pan', dx, dy }（以畫布寬度為 1）、{ do:'zoom', factor, x, y }（x、y 是 0..1，那一點不動）、{ do:'pick', x, y }
export const TAP = 8; // 手指移動不到這麼多像素就算點一下

export function mapGestures(canvas, send) {
  const points = new Map();
  let travelled = 0, two = false;
  const place = (x, y) => { const r = canvas.getBoundingClientRect(); return { x: (x - r.left) / r.width, y: (y - r.top) / r.height, width: r.width }; };
  const listeners = {
    pointerdown(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* 測試送的假事件沒有真的指標 */ }
      if (!points.size) { travelled = 0; two = false; }
      points.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (points.size > 1) two = true;
    },
    pointermove(e) {
      const last = points.get(e.pointerId); if (!last) return;
      const now = { x: e.clientX, y: e.clientY }, dx = now.x - last.x, dy = now.y - last.y, { width } = place(0, 0);
      travelled += Math.hypot(dx, dy);
      if (points.size === 1) send({ do: 'pan', dx: dx / width, dy: dy / width });
      else {
        // 雙指：兩指中點跟著走，兩指距離決定縮放
        const other = [...points].find(([id]) => id !== e.pointerId)[1], gap = (p) => Math.hypot(p.x - other.x, p.y - other.y);
        send({ do: 'pan', dx: dx / 2 / width, dy: dy / 2 / width });
        const mid = place((now.x + other.x) / 2, (now.y + other.y) / 2);
        if (gap(last) > 8) send({ do: 'zoom', factor: gap(now) / gap(last), x: mid.x, y: mid.y });
      }
      points.set(e.pointerId, now);
    },
    pointerup(e) {
      if (!points.delete(e.pointerId)) return;
      if (!points.size && !two && travelled < TAP) { const at = place(e.clientX, e.clientY); send({ do: 'pick', x: at.x, y: at.y }); }
    },
    pointercancel(e) { points.delete(e.pointerId); },
    // 瀏覽器在點擊後補的滑鼠事件會搶走剛選到的按鈕的焦點
    mousedown(e) { e.preventDefault(); },
    wheel(e) {
      e.preventDefault(); // 包含觸控板的雙指縮放（ctrl + 滾輪），不放大整個網頁
      const at = place(e.clientX, e.clientY), step = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      send({ do: 'zoom', factor: Math.exp(-Math.max(-300, Math.min(300, step)) * (e.ctrlKey ? 0.01 : 0.0015)), x: at.x, y: at.y });
    },
  };
  for (const [k, f] of Object.entries(listeners)) canvas.addEventListener(k, f, { passive: false });
  return { release: () => points.clear(), dispose: () => { for (const [k, f] of Object.entries(listeners)) canvas.removeEventListener(k, f); } };
}
