// road-curve.js — 折線骨架 → 連續曲線路心（圓弧轉彎＋緩彎），全層道路與河道共用。純函式、無依賴。
export function curveRoad(control, { radius = 12, bow = 2.4, step = 3.2 } = {}) {
  const pts = [];
  const push = (x, z, y) => {
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(x - last[0], z - last[1]) > .4) pts.push([x, z, y]);
  };
  // 各折返點的圓弧切點與圓心
  const bends = control.map((b, i) => {
    if (i === 0 || i === control.length - 1) return null;
    const a = control[i - 1], c = control[i + 1];
    const d1 = [b[0] - a[0], b[1] - a[1]], d2 = [c[0] - b[0], c[1] - b[1]];
    const l1 = Math.hypot(...d1), l2 = Math.hypot(...d2); if (!l1 || !l2) return { r: 0, trim: 0, from: [...b], to: [...b], center: [b[0], b[1]] }; // 重複控制點防呆：零長邊不除零
    const u1 = [d1[0] / l1, d1[1] / l1], u2 = [d2[0] / l2, d2[1] / l2];
    const cos = Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1]));
    const delta = Math.acos(cos); if (delta < 1e-6) return { r: 0, trim: 0, from: [...b], to: [...b], center: [b[0], b[1]] }; // delta≈0 共線防呆：tan(delta/2)≈0 使 r=trim/tan 變 0/0 NaN，退化為直通點
    const trim = Math.min(radius * Math.tan(delta / 2), .46 * Math.min(l1, l2));
    const r = trim / Math.tan(delta / 2);
    const bis = [-u1[0] + u2[0], -u1[1] + u2[1]], bl = Math.hypot(...bis) || 1;
    const dist = r / Math.cos(delta / 2);
    return {
      r, trim,
      from: [b[0] - u1[0] * trim, b[1] - u1[1] * trim, b[2] - (b[2] - a[2]) * trim / l1],
      to: [b[0] + u2[0] * trim, b[1] + u2[1] * trim, b[2] + (c[2] - b[2]) * trim / l2],
      center: [b[0] + bis[0] / bl * dist, b[1] + bis[1] / bl * dist],
    };
  });
  for (let i = 0; i < control.length - 1; i++) {
    const start = i === 0 ? control[0] : bends[i].to;
    const end = i === control.length - 2 ? control[i + 1] : bends[i + 1].from;
    const dx = end[0] - start[0], dz = end[1] - start[1], len = Math.hypot(dx, dz);
    const n = Math.max(1, Math.round(len / step));
    const side = i % 2 ? 1 : -1; // 緩彎左右交替，路段不筆直
    const bowAmp = Math.min(bow, len * .09);
    for (let k = i === 0 ? 0 : 1; k <= n; k++) {
      const t = k / n, off = bowAmp * side * Math.sin(Math.PI * t) ** 2;
      push(start[0] + dx * t - dz / (len || 1) * off,
        start[1] + dz * t + dx / (len || 1) * off,
        start[2] + (end[2] - start[2]) * t);
    }
    const bend = bends[i + 1];
    if (bend) { // 圓弧髮夾彎：繞圓心等角取樣，y 沿弧長緩升
      const a0 = Math.atan2(bend.from[1] - bend.center[1], bend.from[0] - bend.center[0]);
      let a1 = Math.atan2(bend.to[1] - bend.center[1], bend.to[0] - bend.center[0]);
      while (a1 - a0 > Math.PI) a1 -= Math.PI * 2;
      while (a1 - a0 < -Math.PI) a1 += Math.PI * 2;
      const m = Math.max(3, Math.round(Math.abs(a1 - a0) * bend.r / step));
      for (let k = 1; k <= m; k++) {
        const t = k / m, ang = a0 + (a1 - a0) * t;
        push(bend.center[0] + Math.cos(ang) * bend.r,
          bend.center[1] + Math.sin(ang) * bend.r,
          bend.from[2] + (bend.to[2] - bend.from[2]) * t);
      }
    }
  }
  return pts;
}
