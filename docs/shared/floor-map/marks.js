// 地圖上的標記與文字，全部用 CSS 像素畫，所以縮放地圖時大小不變。ctx 已經縮放成 CSS 像素。
import { createFitter } from './labels.js';
import { rimMark, projector, metres, scaleBar } from './view.js';

export const INK = {
  dark: '#0b2530', light: '#ffffff', gold: '#ffc23d', side: '#58c4ff', found: '#1f8f8c', unknown: '#6f7a78', edge: '#fff3d2', hero: '#1aa0ff',
};
export const FONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif';

/** 帶方向的箭頭；angle 自北順時針（弧度） */
export function arrow(ctx, x, y, angle, size, color, rim = INK.dark) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  ctx.beginPath(); ctx.moveTo(0, -size); ctx.lineTo(size * 0.72, size * 0.8); ctx.lineTo(0, size * 0.4); ctx.lineTo(-size * 0.72, size * 0.8); ctx.closePath();
  ctx.lineJoin = 'round'; ctx.lineWidth = size * 0.34; ctx.strokeStyle = rim; ctx.stroke(); ctx.fillStyle = color; ctx.fill();
  ctx.restore();
}

/** 描深色邊的字 */
export function text(ctx, words, x, y, size, color = INK.light, rim = INK.dark) {
  ctx.font = `700 ${size}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.3; ctx.strokeStyle = rim; ctx.strokeText(words, x, y); ctx.fillStyle = color; ctx.fillText(words, x, y);
}

/**
 * 把所有標記畫上去，回傳 { labels: [{text, x0, y0, x1, y1}], places: [{id, x, y, r}] }，給測試與點選用。
 * marks：{ hero:{x,y,angle}, goals:[{x,y,text,side}], places:[{id,n,x,y,name,found,special}], points:[{x,y,ch,name,color,from}] }
 * points 的 from：每公尺幾個像素以上才畫（遠看時不擠）。blocked：被按鈕佔住的地方。
 */
export function paintMarks(ctx, view, size, marks, { blocked = [], ink = INK, chosen = null } = {}) {
  const C = { ...INK, ...ink }, at = projector(view, size), labels = [], places = [];
  const fit = createFitter({ ...size, taken: blocked });
  const seen = ([x, y], m = 0) => x > -m && y > -m && x < size.width + m && y < size.height + m;
  const words = size.width < 420 ? 13 : 14;
  const waiting = []; // 先畫完所有標記、佔住位置，再放名字

  // 北方與比例尺
  const bar = scaleBar(at.k), bx = 56, by = 40; // 放在上方，下方留給按鈕
  const barBox = { x0: bx - 6, y0: by - 24, x1: bx + bar.width + 6, y1: by + 6 };
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  for (const [w, c] of [[5, C.dark], [2, C.edge]]) {
    ctx.lineWidth = w; ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(bx, by - 6); ctx.lineTo(bx, by); ctx.lineTo(bx + bar.width, by); ctx.lineTo(bx + bar.width, by - 6); ctx.stroke();
  }
  text(ctx, `${bar.metres} m`, bx + bar.width / 2, by - 13, 12, C.edge);
  arrow(ctx, 24, 24, 0, 10, C.edge); text(ctx, '北', 24, 46, 13, C.edge);
  const north = { x0: 8, y0: 8, x1: 40, y1: 56 }, corners = [...blocked, barBox, north];
  fit.take(barBox); fit.take(north);
  // 邊緣上的箭頭不壓在按鈕與比例尺上：往畫面中間挪
  const clearOf = (c) => { for (let i = 0; i < 40 && corners.some((b) => c[0] > b.x0 - 14 && c[0] < b.x1 + 14 && c[1] > b.y0 - 14 && c[1] < b.y1 + 14); i++) { c[0] += (size.width / 2 - c[0]) * 0.05; c[1] += (size.height / 2 - c[1]) * 0.05; } return c; };

  for (const p of marks.points ?? []) {
    const c = at(p); if (at.k < (p.from ?? 0) || !seen(c)) continue;
    ctx.beginPath(); ctx.arc(...c, 11, 0, 7); ctx.fillStyle = p.color; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = C.dark; ctx.stroke();
    text(ctx, p.ch, c[0], c[1] + 0.5, 12);
    fit.hold(...c, 24); waiting.push({ order: 3, c, clear: 16, text: p.name, size: words - 1, color: C.edge });
  }
  for (const p of marks.places ?? []) {
    const c = at(p), r = at.k < 0.3 ? 10 : 13; // 看整層時縮小，才不會疊成一團
    if (!seen(c, r)) continue;
    if (p.id === chosen) { ctx.beginPath(); ctx.arc(...c, r + 5, 0, 7); ctx.lineWidth = 4; ctx.strokeStyle = C.edge; ctx.stroke(); }
    ctx.beginPath(); ctx.arc(...c, r, 0, 7); ctx.fillStyle = p.found ? (p.color ?? C.found) : C.unknown; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = C.dark; ctx.stroke(); ctx.lineWidth = 1.5; ctx.strokeStyle = p.found ? C.light : '#c4ccca'; if (!p.found) ctx.setLineDash([3, 3]); ctx.stroke(); ctx.setLineDash([]);
    text(ctx, String(p.n), c[0], c[1] + 0.5, r > 10 ? 14 : 12, p.found ? C.light : '#e3e8e6');
    fit.hold(...c, r * 2 + 2); places.push({ id: p.id, x: c[0], y: c[1], r });
    if (p.found) waiting.push({ order: 2, c, clear: r + 4, text: p.name, size: words, color: C.light });
  }
  const goals = [...(marks.goals ?? [])].sort((a, b) => Boolean(b.side) - Boolean(a.side)); // 主線最後畫，在最上面
  for (const g of goals) {
    const col = g.side ? C.side : C.gold, away = marks.hero ? ` ${metres(marks.hero, g)}` : '', out = rimMark(view, g, size, 26);
    const c = out ? clearOf([out.x, out.y]) : at(g), order = g.side ? 1 : 0, label = `${g.text}${away}`, ring = at.k < 0.3 ? 15 : 20;
    if (out) {
      arrow(ctx, ...c, out.angle, g.side ? 11 : 14, col); fit.hold(...c, 28);
    } else {
      for (const [w, s] of [[7, C.dark], [3.5, col]]) { ctx.beginPath(); ctx.arc(...c, ring, 0, 7); ctx.lineWidth = w; ctx.strokeStyle = s; ctx.stroke(); }
      const y = c[1] - ring - 10; ctx.beginPath(); ctx.moveTo(c[0], y - 10); ctx.lineTo(c[0] + 8, y); ctx.lineTo(c[0], y + 10); ctx.lineTo(c[0] - 8, y); ctx.closePath();
      ctx.fillStyle = col; ctx.lineWidth = 3; ctx.strokeStyle = C.dark; ctx.stroke(); ctx.fill();
      fit.hold(...c, ring * 2 + 2); fit.hold(c[0], y, 20, 24);
    }
    waiting.push({ order, c, clear: out ? 18 : ring + 5, text: label, size: g.side ? words : words + 2, color: col });
  }
  let hero = null;
  if (marks.hero) {
    const out = rimMark(view, marks.hero, size, 26), c = out ? clearOf([out.x, out.y]) : at(marks.hero);
    hero = { x: c[0], y: c[1], inside: !out };
    if (out) arrow(ctx, ...c, out.angle, 11, C.hero, C.light);
    else {
      ctx.beginPath(); ctx.arc(...c, 19, 0, 7); ctx.fillStyle = 'rgba(26,160,255,.28)'; ctx.fill();
      arrow(ctx, ...c, marks.hero.angle ?? 0, 16, C.light, C.dark); arrow(ctx, ...c, marks.hero.angle ?? 0, 12, C.hero, C.light);
    }
    fit.hold(...c, 32); if (out) waiting.push({ order: 1, c, clear: 19, text: '你', size: words, color: C.light });
  }

  waiting.sort((a, b) => a.order - b.order);
  for (const w of waiting) {
    if (!w.text) continue;
    ctx.font = `700 ${w.size}px ${FONT}`;
    const width = ctx.measureText(w.text).width + w.size * 0.3, height = w.size * 1.35;
    const p = fit.place(...w.c, width, height, w.clear);
    if (!p) continue;
    if (p.away) {
      const ex = Math.max(p.box.x0, Math.min(p.box.x1, w.c[0])), ey = Math.max(p.box.y0, Math.min(p.box.y1, w.c[1])), L = Math.hypot(ex - w.c[0], ey - w.c[1]) || 1;
      const sx = w.c[0] + (ex - w.c[0]) / L * w.clear, sy = w.c[1] + (ey - w.c[1]) / L * w.clear;
      for (const [lw, c] of [[4, C.dark], [1.5, w.color]]) { ctx.lineWidth = lw; ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke(); }
    }
    text(ctx, w.text, p.x, p.y, w.size, w.color);
    labels.push({ text: w.text, x0: p.x - width / 2, y0: p.y - height / 2, x1: p.x + width / 2, y1: p.y + height / 2 });
  }
  return { labels, places, hero, k: at.k };
}
