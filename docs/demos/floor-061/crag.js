// 第 61 层：峭壁的石头（2026-12-24）
//   大山（mtmat.js）、城堡脚下的岩坡（abbeymat.js 料号 12）、岸边和小岛的岩石、崩落的大石头（crags.js）全部叫这一份，所以颜色、裂缝接得起来
//   贴图：textures/crag_a.jpg（深浅、缝有多暗、第几块）、crag_n.jpg（朝向、高低），是自己算的裂岩（一张铺 40 米，上下左右接得起来）
//   同一张图用四种大小叠起来：150 米（远看整座山的大断面）、40 米（岩板、大裂缝）、9 米（棱角、岩架）、2.2 米（站在面前看得到的细裂、颗粒）。太小看不出来的那几层不取，省显卡
//   用之前要有：u_cliffD / u_cliffN（TK.decl('cliff')）、nzN / nzH（noise.js）

export const CRAG_GLSL = `
vec3 cgN3 = vec3(0.0);   // 40 米那层往哪边斜（mtmat.js 拿来把大岩脊的边弄利）
vec3 cgW(vec3 n) { vec3 w = pow(abs(n), vec3(7.0)); w = max(w / (w.x + w.y + w.z) - 0.12, 0.0); return w / (w.x + w.y + w.z); }   // 三个方向各占几成（只在转角那一窄条混）
// 一种大小：回〔深浅、缝暗、号码〕，bn＝往哪边斜（世界方向）
vec3 cgTri(vec3 p, vec3 dx, vec3 dy, vec3 w, float s, out vec3 bn) {
  vec3 c = vec3(0.0); bn = vec3(0.0); p *= s; dx *= s; dy *= s;
  if (w.x > 0.0) { c += w.x * textureGrad(u_cliffD, p.zy, dx.zy, dy.zy).rgb; vec2 n = textureGrad(u_cliffN, p.zy, dx.zy, dy.zy).xy * 2.0 - 1.0; bn += w.x * vec3(0.0, n.y, n.x); }
  if (w.z > 0.0) { c += w.z * textureGrad(u_cliffD, p.xy, dx.xy, dy.xy).rgb; vec2 n = textureGrad(u_cliffN, p.xy, dx.xy, dy.xy).xy * 2.0 - 1.0; bn += w.z * vec3(n.x, n.y, 0.0); }
  if (w.y > 0.0) { c += w.y * textureGrad(u_cliffD, p.xz, dx.xz, dy.xz).rgb; vec2 n = textureGrad(u_cliffN, p.xz, dx.xz, dy.xz).xy * 2.0 - 1.0; bn += w.y * vec3(n.x, 0.0, n.y); }
  return c;
}
// 光秃秃的石头长什么样。P＝世界座标、N＝这一面大概朝哪、px＝一个像素几米、cv＝0 沟里～1 岩脊、wk＝0 冷灰（大山）～1 偏黄褐（城堡脚下南边）
//   回颜色；bn＝凹凸、ao＝缝和岩架底下多暗、gp＝哪里会积土（缝里、岩架上，给草用）
vec3 cragRock(vec3 P, vec3 dX, vec3 dY, vec3 N, float px, float cv, float wk, out vec3 bn, out float ao, out float gp) { px *= uPxK;
  vec3 w = cgW(N), n4, n3, n2 = vec3(0.0), n1 = vec3(0.0); float st = 1.0 - clamp(N.y, 0.0, 1.0), wb = nzN(P.xz * 0.013 + P.y * 0.009 + 5.0);
  vec3 q = P + vec3(9.0, 6.0, 9.0) * (nzN(P.xz * 0.021 + 60.0) - 0.5);   // 整张图轻轻扭一下，看不出一格一格重复
  vec3 a4 = cgTri(q.zyx * vec3(-1.0, 1.0, 1.0), dX.zyx * vec3(-1.0, 1.0, 1.0), dY.zyx * vec3(-1.0, 1.0, 1.0), w.zyx, 1.0 / 151.0, n4), a3 = cgTri(q, dX, dY, w, 1.0 / 40.0, n3), a2 = vec3(0.5, 0.78, 0.5), a1 = a2; n4 = n4.zyx * vec3(1.0, 1.0, -1.0);
  float k2 = 1.0 - smoothstep(1.3, 3.0, px), k1 = 1.0 - smoothstep(0.16, 0.5, px), k0 = 1.0 - smoothstep(0.012, 0.05, px);
  if (k2 > 0.0) a2 = mix(a2, cgTri(P + 3.7, dX, dY, w, 1.0 / 9.3, n2), k2);
  if (k1 > 0.0) a1 = mix(a1, cgTri(P.zyx * vec3(1.0, 1.0, -1.0), dX.zyx * vec3(1.0, 1.0, -1.0), dY.zyx * vec3(1.0, 1.0, -1.0), w.zyx, 1.0 / 2.3, n1), k1);
  n1 = n1.zyx * vec3(-1.0, 1.0, 1.0);
  float kf = smoothstep(0.06, 0.45, px);   // 150 米那层的缝有半米粗，站近了会像绳子 → 近看只留一点点起伏
  float k3 = smoothstep(0.012, 0.11, px), k00 = 1.0 - smoothstep(0.012, 0.04, px); vec3 n0 = vec3(0.0), a0 = vec3(0.5, 0.78, 0.5);   // 40 米那层的裂缝也有二三十公分粗：站近了一样像绳子 → 近看收小，换成更细的一层
  if (k00 > 0.0) { bool my = w.y > max(w.x, w.z), mx = w.x > w.z; vec2 q0 = (my ? P.xz : mx ? P.zy : P.xy) / 0.71, gx = (my ? dX.xz : mx ? dX.zy : dX.xy) / 0.71, gy = (my ? dY.xz : mx ? dY.zy : dY.xy) / 0.71; a0 = mix(a0, textureGrad(u_cliffD, q0, gx, gy).rgb, k00); vec2 n = textureGrad(u_cliffN, q0, gx, gy).xy * 2.0 - 1.0; n0 = my ? vec3(n.x, 0.0, n.y) : mx ? vec3(0.0, n.y, n.x) : vec3(n, 0.0); }
  bn = n4 * mix(0.32, 1.0, kf) + n3 * mix(0.42, 1.15, k3) + n2 * (0.95 * k2) + n1 * (0.8 * k1) + n0 * (0.6 * k00);
  cgN3 = n3; float ck = 0.4 + 0.6 * smoothstep(0.35, 0.62, nzN(P.xz * 0.07 + P.y * vec2(0.055, 0.04) + 71.0));   // 裂缝有的地方又黑又深、有的地方只有浅浅一条
  ao = mix(1.0, clamp(a4.g * 0.6 + 0.5, 0.0, 1.0), kf) * mix(1.0, clamp(a3.g * 1.24, 0.0, 1.0), ck * mix(0.55, 1.0, k3)) * mix(1.0, clamp(a2.g * 1.2, 0.0, 1.0), 0.62 * k2) * mix(1.0, clamp(a1.g * 1.2, 0.0, 1.0), 0.7 * k1);
  float tn = clamp(0.5 + mix(0.6, 1.7, kf) * (a4.r - 0.5) + 1.5 * (a3.r - 0.5) + 1.2 * (a2.r - 0.5) + 0.9 * (a1.r - 0.5) + 0.7 * (a0.r - 0.5) + 0.5 * (cv - 0.5) + 0.3 * (wb - 0.5), 0.0, 1.0);
  // 花岗岩：深的偏蓝灰、亮的带一点点暖；一块块颜色不一样（刚崩开的偏粉褐、老的发黑）
  vec3 c = mix(mix(vec3(0.088, 0.093, 0.104), vec3(0.205, 0.206, 0.207), smoothstep(0.0, 0.5, tn)), vec3(0.4, 0.385, 0.362), smoothstep(0.42, 1.0, tn));
  float id = a3.b * 0.6 + a4.b * 0.4; c *= mix(vec3(0.9, 0.95, 1.04), vec3(1.1, 1.03, 0.93), smoothstep(0.3, 0.7, id + 0.5 * (wb - 0.5)));
  c = mix(c, c * vec3(1.32, 0.98, 0.76), 0.5 * smoothstep(0.6, 0.72, id) * smoothstep(0.35, 0.6, st));   // 铁锈色的断面
  c = mix(c, c * vec3(1.2, 1.0, 0.76) + vec3(0.02, 0.012, 0.0), wk * 0.75);
  // 雨水：从岩架往下流的黑痕（长黑藻），旁边一条条白的（水里的矿物）
  float hz = P.x * w.z + P.z * w.x + (P.x + P.z) * w.y, sv = smoothstep(0.32, 0.6, st);
  if (sv > 0.0) { float s1 = nzN(vec2(hz * 0.16 + 3.0 * n3.x, P.y * 0.011 + 3.0)), s2 = nzN(vec2(hz * 0.9 + 2.0 * n2.x, P.y * 0.03 + 9.0)), bs = smoothstep(0.52, 0.78, s1 * 0.62 + s2 * 0.38 + 0.12 * (0.5 - cv)) * sv; c *= mix(vec3(1.0), vec3(0.4, 0.42, 0.45), bs * 0.72); c = mix(c, vec3(0.5, 0.49, 0.465), 0.32 * sv * smoothstep(0.74, 0.86, s2 * 0.6 + 0.4 * (1.0 - s1)) * (1.0 - bs) * (1.0 - smoothstep(0.5, 2.5, px))); }
  // 地衣：灰白的一大片一大片、橘黄的一小点一小点（长在晒得到的棱上，不长在缝里）
  float l1 = nzN(P.xz * 0.31 + P.y * vec2(0.19, 0.27)) * 0.6 + nzN(P.zx * 1.7 + P.y * vec2(1.3, 0.9)) * 0.4, lk = a2.g * a3.g;
  c = mix(c, vec3(0.33, 0.345, 0.3) * (0.7 + 0.6 * a1.r), 0.42 * smoothstep(0.56, 0.7, l1) * lk);
  float l3 = smoothstep(0.42, 0.66, nzN(P.xz * 0.09 + P.y * vec2(0.07, 0.05) + 33.0)); if (px < 0.25 && l3 > 0.0) { float l2 = nzN(P.xz * 4.3 + P.y * vec2(3.3, 2.9) + 20.0) * 0.5 + nzN(P.zx * 17.0 + P.y * vec2(11.0, 13.0)) * 0.3 + nzN(P.xz * 61.0 + P.y * vec2(43.0, 53.0)) * 0.2, o = smoothstep(0.6, 0.66, l2 + 0.22 * (l1 - 0.5)) * smoothstep(0.5, 0.75, lk) * (1.0 - smoothstep(0.05, 0.25, px)) * l3; c = mix(c, mix(vec3(0.36, 0.2, 0.04), vec3(0.42, 0.33, 0.13), nzN(P.xz * 1.1 + P.y)) * (0.6 + 0.8 * a1.r) * (0.75 + 0.5 * nzN(P.xz * 37.0 + P.y * 29.0)), o * 0.7); }
  if (k0 > 0.0) { vec2 g = (P.xz * (w.y + w.z) + P.zy * w.x + vec2(0.0, P.y) * w.z) * 130.0; float s = nzN(g) + nzN(g * 0.47 + 7.0); c *= mix(1.0, 0.62 + 0.38 * s, k0) ; c += 0.05 * k0 * smoothstep(1.45, 1.75, s); }   // 长石、云母的颗粒
  gp = clamp((0.72 - a3.g) * 1.1 + (0.7 - a2.g) * 0.7 * k2, -0.3, 0.6) + 0.75 * clamp(bn.y, -0.3, 0.9);
  c *= mix(0.4, 1.0, smoothstep(0.05, 0.75, ao)); return c;
}
// 山上的草（草＋矮矮的石楠、刺柏）：p＝平面座标、px＝一个像素几米、k＝草多旺；hb＝矮树丛几成、bn＝草丛的凹凸
vec3 cragTurf(vec2 p, float px, float k, out float hb, out vec3 bn) { px *= uPxK;
  float n0 = nzN(p * 0.06 + 19.0), n1 = nzN(p * 0.45), n2 = nzN(p * 0.031 + 88.0), far = smoothstep(0.8, 3.0, px); vec2 e = vec2(-0.35, 0.5);
  vec3 gc = mix(vec3(0.062, 0.084, 0.024), vec3(0.2, 0.178, 0.07), 0.6 * n0 + 0.4 * n1);
  float b0 = nzN(p * 0.47 + 3.0) * 0.58 + nzN(p * 1.45 + 9.0) * 0.42, b1 = nzN((p + e) * 0.47 + 3.0) * 0.58 + nzN((p + e) * 1.45 + 9.0) * 0.42, th = 0.78 - 0.5 * clamp(k * 0.75 + 0.9 * (n2 - 0.5), 0.0, 1.0);   // 矮树丛：一片有、一片没有，边是碎的，朝太阳那侧亮
  hb = mix(smoothstep(th - 0.03, th + 0.05, b0), smoothstep(0.75, 0.35, th), far * 0.8); float lt = clamp(0.5 + 2.6 * (b0 - b1), 0.0, 1.0);
  bn = vec3(nzN(p * 1.45 + 9.0) - nzN(p * 1.45 + vec2(9.7, 9.0)), 0.0, nzN(p * 1.45 + 9.0) - nzN(p * 1.45 + vec2(9.0, 9.7))) * (1.1 * (1.0 - far));
  gc = mix(gc, mix(vec3(0.02, 0.034, 0.012), vec3(0.078, 0.108, 0.034), lt) * (0.75 + 0.5 * n1), hb * 0.88);
  float m1 = 1.0 - smoothstep(0.25, 1.0, px);
  if (m1 > 0.0) {   // 一丛一丛（半米大）：丛顶亮、丛脚暗
    float t3 = nzN(p * 1.9 + 4.0) * 0.5 + nzN(p * 5.3) * 0.5; gc *= mix(1.0, 0.42 + 1.16 * smoothstep(0.15, 0.85, t3), m1); bn += vec3(t3 - 0.5, 0.0, 0.5 - t3) * 0.35 * m1;
    float w1 = 1.0 - smoothstep(0.02, 0.09, px); if (w1 > 0.0) {   // 靠近：一根根的草，倒的方向一块一块不一样；夹着枯草、露出一点土
      float an = 6.3 * nzN(p * 0.9 + 50.0), ca = cos(an), sa = sin(an); vec2 q = vec2(p.x * ca - p.y * sa, p.x * sa + p.y * ca); float f1 = nzN(q * vec2(46.0, 7.0)), f2 = nzN(q.yx * vec2(38.0, 6.0) + 17.0), f3 = nzN(q * vec2(120.0, 15.0) + 31.0), w2 = 1.0 - smoothstep(0.006, 0.022, px), bl = max(f1, f2);
      gc *= mix(1.0, 0.28 + 1.05 * bl, w1 * 0.9) * mix(1.0, 0.5 + f3, w2 * 0.8); gc = mix(gc, gc * vec3(1.75, 1.42, 0.8) + vec3(0.012, 0.009, 0.0), w1 * smoothstep(0.66, 0.85, bl) * 0.75); bn += vec3(f1 - 0.5, 0.0, f2 - 0.5) * 0.9 * w1; }
  }
  return gc;
}
`;
