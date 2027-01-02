// 第 61 层 石头构件（2026-12-24 第十四批）
//   挡土墙、矮墙：不再整面铺同一张砖墙照片（一眼看出重复）→ 一块块自己排：一排排高矮不一、长短不一、深浅冷暖不同，石面贴石头照片（每块取不同的一角）；
//     5～10 米一片的深浅、水渍；雨痕只在几处有、长短不一，远了自己淡掉（以前是等距的竖条纹）
//   压顶石：一米上下一根，边角磨圆、磕掉小口，顶面有石头颗粒、地衣、积水印，接缝长青苔
//   零件（墙角石、勒脚、窗台、线脚）：走近才出现的石头颗粒、凹凸、磕掉的小口

// aWu＝[沿墙几米, 高几米 / 宽几米, 哪种石头, 离墙脚几米]；copeEdges 把压顶石改成：[…, 1 ＋ 这一面的半宽, 离这一面中线几米] → 着色器才知道离边角多近
export function copeEdges(w) {
  const U = new Float32Array(w.uv), P = w.pos, I = w.idx;
  for (let k = 0; k < I.length; k += 3) for (let q = 0; q < 3; q++) {
    let a = I[k + q], b = I[k + (q + 1) % 3]; if (b < a) { const t = a; a = b; b = t; }
    if (b !== a + 1 || U[a * 4 + 2] !== 1 || U[b * 4 + 2] !== 1 || Math.abs(U[a * 4] - U[b * 4]) > 0.004) continue;
    if (Math.abs(U[a * 4 + 3] - 1.2) < 0.003 && Math.abs(U[b * 4 + 3] - 1.2) < 0.003) continue;   // 两头的封口：没有边可磨
    const h = Math.min(0.45, Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]) / 2), s = U[b * 4 + 1] > U[a * 4 + 1] ? 1 : -1; if (h < 0.004) continue;
    U[a * 4 + 2] = U[b * 4 + 2] = 1 + h; U[a * 4 + 3] = -h * s; U[b * 4 + 3] = h * s;
  }
  return U;
}

export const WALL_COLOR = [
  '{',
  '  pvTn = vec3(0.0); pvP = vWu.xy; vec2 dx = dFdx(pvP), dy = dFdy(pvP);',
  '  float ax = abs(dx.x) + abs(dy.x), aa = max(ax, abs(dx.y) + abs(dy.y)), cope = step(0.5, vWu.z), edg = step(1.002, vWu.z), foot = mix(vWu.w, 1.2, edg), near = 1.0 - smoothstep(0.05, 0.22, aa * uPxK);',
  '  float up = abs(vWN.y), side = 1.0 - smoothstep(0.3, 0.7, up), big = pvNoise(vWP.xz * 0.09 + vWP.y * 0.07 + 3.0), mid = pvNoise(vec2(pvP.x * 0.55, pvP.y * 0.8) + 21.0);',
  // 墙身：一排排高矮不一（高度先扭一下）；压顶石：一米上下一根，没有横缝
  '  vec2 wq = (vec2(pvNoise(pvP * 3.1 + 2.0), pvNoise(pvP * 3.1 + 37.0)) - 0.5) * 0.062 + (vec2(pvNoise(pvP * 11.0 + 5.0), pvNoise(pvP * 11.0 + 71.0)) - 0.5) * 0.026;',
  '  vec2 q = cope > 0.5 ? vec2(pvP.x + wq.x * 0.3, 25.0) : vec2(pvP.x, pvP.y + 0.23 * sin(pvP.y * 1.9 + 0.7) + 40.0) + wq;',
  '  pvStone(q, dx, dy, pvP, cope > 0.5 ? vec2(1.02, 50.0) : vec2(0.5, 0.265), cope > 0.5 ? 0.005 : 0.009, 0.0, cope > 0.5 ? vec2(0.36, 0.0) : vec2(0.74, 0.42), 289.0, cope > 0.5 ? 55.0 : 12.0, cope > 0.5 ? 0.3 : 0.0);',
  '  float k = pvS1.x, jn = pvS1.y * mix(0.86, 1.0, cope); vec3 base = diffuseColor.rgb;',
  // 粗凿的石面：每块石头自己鼓鼓的、一块块凿掉的面（近看才算）
  '  vec2 rl = vec2(0.0); if (cope < 0.5 && near > 0.0) { vec2 rp = pvP * vec2(5.2, 6.4) + pvS1.z * 37.0; float r0 = pvNoise(rp), r1 = pvNoise(rp + vec2(0.18, 0.0)), r2 = pvNoise(rp + vec2(0.0, 0.18)); rl = vec2(r0 - r1, r0 - r2) * 3.4 * (0.45 + 0.9 * pvS2.z); k *= 1.0 + 0.3 * (r0 - 0.5); }',
  '  float mN = pvNoise(vWP.xz * 1.1 + vWP.y * 1.7) * 0.6 + pvNoise(vWP.xz * 4.7 + vWP.y * 6.1) * 0.4;',
  '  vec3 stone = base * mix(0.95, k, mix(1.0, 0.86, cope)) * mix(vec3(1.06, 1.0, 0.92), vec3(0.94, 1.0, 1.06), pvS2.z);',
  // 5～10 米一片的深浅、冷暖
  '  float z1 = pvNoise(vec2(pvP.x * 0.17 + 11.0, vWP.y * 0.31)), z2 = pvNoise(vec2(pvP.x * 0.43 + 71.0, vWP.y * 0.7 + 5.0)); stone *= (0.78 + 0.34 * z1 + 0.14 * z2) * mix(vec3(1.03, 1.0, 0.95), vec3(0.97, 1.0, 1.03), big);',
  // 雨痕：从压顶冲下来，只有几处有；离远了照横向淡掉（等距的竖条纹就是它）
  '  float wb = pvNoise(vec2(pvP.x * 1.3, pvP.y * 0.6) + 5.0), stk = pvNoise(vec2(pvP.x * 2.7 + 1.1 * wb, pvP.y * 0.22 + 60.0)) * 0.65 + pvNoise(vec2(pvP.x * 7.9 + wb, pvP.y * 0.4 + 9.0)) * 0.35;',
  '  stone *= 1.0 - 0.42 * smoothstep(0.5, 0.78, stk) * smoothstep(0.46, 0.72, pvNoise(vec2(pvP.x * 0.21 + 33.0, 7.0)) * 0.7 + 0.3 * z2) * side * (1.0 - smoothstep(0.07, 0.3, ax * uPxK));',
  '  float damp = (1.0 - smoothstep(0.0, 0.55 + 0.7 * big, foot + 0.25 * (mid - 0.5))) * side; stone *= 1.0 - 0.4 * damp;',
  // 白、黄的地衣：一小圈一小圈，朝上的面多
  '  float tp = smoothstep(0.7, 0.95, up); if (near > 0.0) { float lc = pvNoise(pvP * 6.3 + 90.0) * 0.62 + pvNoise(pvP * 23.0) * 0.38, l2 = smoothstep(0.66 - 0.07 * tp, 0.74 - 0.05 * tp, lc) * smoothstep(0.4, 0.62, z2 + 0.12 * tp) * near; stone = mix(stone, mix(vec3(0.47, 0.455, 0.39), vec3(0.42, 0.33, 0.115), step(0.62, pvNoise(pvP * 1.7 + 31.0))) * (0.72 + 0.5 * pvNoise(pvP * 61.0)), 0.55 * l2); }',
  // 顶面：积过水的印子（深色一片，外沿一圈浅边）
  '  float pd = pvNoise(vec2(pvP.x * 0.9, pvP.y * 2.2) + 47.0) * 0.75 + mN * 0.25; stone *= 1.0 - tp * (0.22 * smoothstep(0.5, 0.62, pd) + 0.08 * smoothstep(0.03, 0.0, abs(pd - 0.51)) * near);',
  '  float moss = clamp(smoothstep(0.42, 0.75, mN + 0.42 * damp - 0.12 + 0.24 * jn) * (0.3 + 0.7 * damp) + smoothstep(0.6, 0.82, mN + 0.16 * jn) * tp * 0.62, 0.0, 1.0) * smoothstep(0.35, 0.6, big + 0.35 * damp + 0.1 * tp) * (1.0 - 0.65 * cope * side);',
  '  stone = mix(stone, mix(base * 0.52, pvGrout(pvP, moss) * 2.1, 0.45) * (0.75 + 0.5 * mid), jn);',
  '  float mg = 0.6 + 0.8 * pvNoise(pvP * 38.0); stone = mix(stone, mix(vec3(0.07, 0.1, 0.03), vec3(0.13, 0.155, 0.05), mN) * mg, 0.78 * moss);',
  '  pvTn.xy = (pvS2.xy * mix(1.35, 1.0, cope) + pvS3 * mix(1.9, 1.25, cope) + rl * (1.0 - jn)) * near; pvRg = clamp(mix(pvS1.w + 0.1, 1.0, max(moss, jn)), 0.55, 1.0);',
  // 压顶石的边角：磨圆、磕掉几个小口（露出新的石头，颜色浅一点）
  '  if (edg > 0.5) { float e = vWu.z - 1.0 - abs(vWu.w), c1 = pvNoise(vec2(pvP.x * 7.0, sign(vWu.w) * 9.0 + floor(vWP.y * 0.2))), c2 = pvNoise(pvP * 31.0), chip = smoothstep(0.7, 0.86, c1 * 0.8 + c2 * 0.2), r = 0.012 + 0.011 * c2 + 0.034 * chip, b = 1.0 - smoothstep(r * 0.25, r, e), fd = 1.0 - smoothstep(0.012, 0.05, aa * uPxK);',
  '    pvTn.y += sign(vWu.w) * b * fd * (0.7 + 0.5 * chip); pvTn.x += (c2 - 0.5) * b * chip * fd * 1.4; stone *= 1.0 + b * fd * mix(0.13, 0.05 - 0.28 * c2, chip); }',
  '  diffuseColor.rgb = stone;',
  '}',
].join('\n');

// 零件：走近才看得到的石头颗粒、凹凸、磕掉的小口（pm＝这一面上几米、dm＝这一面多大、hs＝这一块自己的随机数；写在 parts.js 的大括号里面）
//   pmx、pmy＝pm 往右 / 往下一个像素差多少（要在 if 外面先算）
export const PART_NEAR = [
  '  if ((K < 0.55 || (K > 10.5 && K < 12.5) || (K > 15.5 && K < 16.5)) && pw * uPxK < 0.035) {',
  '    float f9 = 1.0 - smoothstep(0.01, 0.035, pw * uPxK), f8 = 1.0 - smoothstep(0.003, 0.012, pw * uPxK); vec2 o9 = vec2(hs * 17.3, hs * 7.1), t9 = (pm + o9) / 1.35;',
  '    vec3 s9 = textureGrad(u_faceD, t9, pmx / 1.35, pmy / 1.35).rgb; vec2 n9 = textureGrad(u_faceN, t9, pmx / 1.35, pmy / 1.35).xy * 2.0 - 1.0;',
  '    float L9 = clamp(dot(s9, vec3(0.2126, 0.7152, 0.0722)) / 0.2825, 0.3, 1.5), a9 = nzN(pm * 7.0 + o9), b9 = nzN(pm * 31.0 + o9), g9 = nzN(pm * 150.0) + nzN(pm.yx * 83.0) - 1.0;',
  '    c *= mix(1.0, L9, 0.5 * f9) * (1.0 + 0.2 * g9 * f8) * (1.0 - 0.3 * f8 * smoothstep(0.7, 0.85, nzN(pm * 57.0 + 3.0)));',
  '    pUpB += n9.y * 0.55 * f9 * vert; pSdB += n9.x * 0.55 * f9;',
  '    c = mix(c, vec3(0.44, 0.42, 0.35) * (0.8 + 0.4 * b9), 0.4 * f9 * smoothstep(0.66, 0.76, a9 * 0.6 + b9 * 0.4));',   // 淡淡的地衣
  '    float ch = smoothstep(0.66, 0.85, nzN(vec2(pm.x + pm.y, pm.x - pm.y) * 6.0 + o9) * 0.75 + b9 * 0.25), r9 = 0.007 + 0.007 * b9 + 0.03 * ch * step(0.12, min(dm.x, dm.y)), q9 = (1.0 - smoothstep(r9 * 0.3, r9, ed)) * f8;',
  '    vec2 d9 = pe.x < pe.y ? vec2(sign(pm.x - dm.x * 0.5), 0.0) : vec2(0.0, sign(pm.y - dm.y * 0.5));',
  '    pSdB += d9.x * q9 * 0.6; pUpB += d9.y * q9 * 0.6 * vert; c *= 1.0 + q9 * mix(0.06, 0.02 - 0.3 * b9, ch); pRgh = clamp(0.92 - 0.14 * L9, 0.6, 1.0);',
  '  }',
].join('\n');
