// 第 61 层城堡：照圣米歇尔山修道院的样子自己做（2026-12-20）
// 城堡这一版的做法：
//   「你刚刚发的中间城堡的模型了自己复制画一份啊」（正中间＝圣米歇尔山，塞尔姆堡的原型）→ 自己用程序做，不拿别人的模型档
// 做法学第 1 层黑铁宫正面、第 58 层城塞：程序拼零件、同一种材质合并成一份（绘制次数少）；
//   窗户、石缝、线脚用着色器画（远处也看得到、夜里会亮）；石头凹凸借项目共用的 CC0 贴图（../floor-001/textures/pbr/，Poly Haven）
// 样子（城堡座标：x＝横向（＋x＝从主街往上看的右边＝东边）、z＝往山上（越小越靠主街）、y＝高；f＝−z）：
//   上层平台（106 m）：教堂——中殿、交叉处一座方钟楼（每面两扇钟楼开口）+ 石板金字塔顶 + 很细很高的八角尖塔 + 塔尖金色大天使像；
//     后半段哥德式唱诗堂，朝主街那边一排飞扶壁、扶壁顶上小尖塔；朝主街的横翼山墙上一扇玫瑰窗；平台四角四座挑出去的圆塔
//   下层前庭（77 m）：贴着上层基座墙五栋又高又大的石楼（照「奇迹楼」：一条条扶壁、一排排小窗，最上面一层高大尖拱窗；中间高、两边低），
//     右边一座尖锥顶小圆塔；两边两栋侧楼；前庭城墙加垛口、四角圆塔；正前方大门楼两边挂两座小圆塔
//   2026-12-20 地盘加宽（layout.js 的 CASTLE_FP：前庭 124 → 170 m 宽、上层 92 → 140 m 宽）：
//     上层教堂两边各添一栋高楼（右边修道院长住所、左边客房楼），墓室台基跟着加宽，平台四角的圆塔挪到新的角上
import { worldNow } from './clock.js';
import * as THREE from 'three';
import { addNight } from './lamp.js';
import { TK_GLSL } from './texkit.js';

export function buildCastle(o) {
  const { scene, CASTLE, FP, Y1, PHI_A, NIGHT, LAMP_WARM, FHASH_GLSL, fHash, uLitC, archPanel, TK } = o;   // o.ramparts：湖边城墙、塔楼、城门（世界座标）
  const Y0 = CASTLE.y, LO = FP.low, UP = FP.up;
  const yaw = PHI_A + Math.PI / 2, ax = Math.cos(PHI_A), az = Math.sin(PHI_A), px = -az, pz = ax;
  // 左右照圣米歇尔山从南边（引道）看过去的样子：唱诗堂、飞扶壁、尖锥顶小圆塔在右边（东边）＝城堡座标 +x 摆到世界的东边（整组左右翻：scale.x ＝ −1，
  //   three 画的时候遇到翻过来的物体会自动把正反面换过来；夜里光点的位置也照同一个翻法算）
  const toW = (x, z) => [CASTLE.x - px * x - ax * z, CASTLE.z - pz * x - az * z];   // 城堡座标 (x, z) → 世界 (x, z)
  const G = new THREE.Group();
  G.position.set(CASTLE.x, 0, CASTLE.z); G.rotation.y = -yaw; G.scale.x = -1;   // 跟 toW 同一个转法
  scene.add(G);

  // ---------- 贴图（项目共用的 CC0 贴图；载不到就印警告、照样往下，只是少了凹凸）----------
  const PBR = new URL('../floor-001/textures/pbr/', import.meta.url).href;
  const loader = new THREE.TextureLoader(), T = {};
  const ready = Promise.all([['plaster_nor', 0.4], ['castle_stone_nor', 1 / 8], ['castle_stone_rough', 1 / 8]].map(([k, rep]) => new Promise((res) => {
    const t = loader.load(PBR + k + '.webp', () => res(t), undefined, () => { console.warn('城堡贴图载不到：' + k); res(t); });
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 4; t.colorSpace = THREE.NoColorSpace;
    T[k] = t;
  })));

  // ---------- 材质 ----------
  // 石头颜色：2026-12-20 层主发圣米歇尔山的照片「我的主岛就要像圣米歇尔山修道院这样的风格」→ 从灰米色改成暖暖的蜂蜜色花岗岩
  // uCLit：几成窗户亮灯（白天 0、黄昏 1、夜晚 1）；uCLitFar：远处窗户看不清时整面墙平均亮多少（跟民房一样的算法）
  // uCFar：远处的窗要不要画（检查用：网址加 ?castlefar=0 关掉；拍开 / 关两张比，确定一公里外真的看得到）
  const U = { uCLit: { value: 0 }, uCLitFar: { value: 0 }, uCFlood: { value: 0 }, uGLamp: o.uGLamp || { value: 0 }, uCFar: { value: typeof location !== 'undefined' && new URLSearchParams(location.search).get('castlefar') === '0' ? 0 : 1 } };
  const LIT_NIGHT = 1.0, LIT_DUSK = 1.0;   // 2026-12-21 层主给的表：城堡夜晚、黄昏窗户全亮（以前 0.25 / 0.1）
  const CASTLE_GLSL = [
    // 等边尖拱窗的距离（米，<0＝里面）：x 离窗中线、y 离窗底、w 宽、hs 直的那段多高
    'float cLancet(float x, float y, float w, float hs) { float hw = 0.5 * w; if (y < hs) return max(abs(x) - hw, -y);',
    '  return max(length(vec2(x - hw, y - hs)), length(vec2(x + hw, y - hs))) - w; }',
    'float cRect(float x, float y, float w, float h) { return max(abs(x) - 0.5 * w, max(-y, y - h)); }',
    // 风化用的平滑噪声（只在着色器里用，不用跟 JS 对得上）
    'float cHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
    'float cNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(cHash(i), cHash(i + vec2(1.0, 0.0)), f.x), mix(cHash(i + vec2(0.0, 1.0)), cHash(i + vec2(1.0, 1.0)), f.x), f.y); }',
    '// castle-weather-2',
    'vec3 cVt = vec3(0.0, 0.0, 1.0);',   // 看过来的方向（墙面座标：x、y 沿墙面，z 朝外），castlePattern 一开头算好
    // 画一扇窗（2026-12-20 做细；学第 41 层窗框画好几道亮边暗边的做法）：
    //   dO＝离整个窗洞多远、d＝扣掉竖棂 / 横档 / 窗花以后的玻璃（<0＝里面）；wx、wy＝离窗中线、窗底多远；ww、wh＝窗宽、窗高；kind 1＝钟楼开口；lan 1＝尖拱
    //   外面：一道亮的线脚 + 贴着窗洞一道暗缝；窗底下：亮的窗台 + 一道影子
    //   2026-12-20：窗洞有深度（视差）——玻璃在墙面后 D 米，照看过来的方向 cVt 往里推一点；
    //     斜着看就看得到窗洞侧边、窗楣底（暗）、窗台面（亮），走动时跟着变，不再像画在墙上的黑框；竖棂、窗花在墙面那层（厚石条）
    //   玻璃：深蓝灰、上面反一点天光，近处一格格菱形铅条；亮的窗近处画、远了交给光点（nearL，跟民房一样 0.12~0.3 米/像素交接）
    'float cInW = 0.0;',
    'void cWin(inout vec3 col, inout float lit, float d, float dO, float px, float nearW, float nearL, float kind, bool isLit, float wx, float wy, float ww, float wh, float lan) {',
    '  float a = 1.0 - smoothstep(0.05, 0.14, px);',
    '  float inside = 1.0 - smoothstep(-0.5 * px, 0.5 * px, dO);',
    '  float open = 1.0 - smoothstep(-0.5 * px, 0.5 * px, d);',
    '  float mull = clamp(inside - open, 0.0, 1.0);',
    '  float D = 0.3 + 0.12 * ww;',
    '  vec2 off = cVt.xy / max(cVt.z, 0.3) * D;',
    '  float gx = wx - off.x, gy = wy - off.y;',
    '  float dG = lan > 0.5 ? cLancet(gx, gy, ww, max(wh - 0.866 * ww, 0.0)) : cRect(gx, gy, ww, wh);',
    '  float glass = open * (1.0 - smoothstep(-0.5 * px, 0.5 * px, dG));',
    '  col *= 1.0 + nearW * (0.13 * fBox(dO, 0.05, 0.17, px) - 0.28 * fBox(dO, 0.0, 0.05, px));',
    '  if (kind < 0.5) {',
    '    float sx = fBox(abs(wx), -1.0, 0.5 * ww + 0.14, px);',
    '    col *= 1.0 + nearW * sx * (0.16 * fBox(wy, -0.16, -0.02, px) - 0.3 * fBox(wy, -0.34, -0.16, px));',
    '  }',
    '  float sill = 1.0 - smoothstep(-0.03, 0.03, gy), head = smoothstep(wh - 0.45, wh - 0.05, gy) * (1.0 - sill);',
    '  vec3 rev = col * mix(mix(0.48, 0.78, sill), 0.28, head);',
    '  vec3 g = vec3(0.02, 0.02, 0.022);',
    '  if (kind < 0.5) {',
    '    g = mix(vec3(0.045, 0.055, 0.075), vec3(0.16, 0.19, 0.24), 0.55 * smoothstep(0.2 * wh, wh, gy));',
    '    float l1 = abs(fract((gx + gy) * 2.4) - 0.5) * 0.42, l2 = abs(fract((gx - gy) * 2.4) - 0.5) * 0.42;',
    '    float lead = 1.0 - smoothstep(0.012, 0.012 + px, min(l1, l2));',
    '    g *= 1.0 - 0.45 * lead * a;',
    '    if (isLit) g = mix(g, vec3(0.36, 0.25, 0.13) * (1.0 - 0.3 * lead * a), nearL);',
    '  }',
    '  vec3 cin = mix(mix(rev, g, glass), col * 0.82, mull);',
    '  col = mix(col, cin, inside * nearW); cInW = inside * nearW;',
    '  if (isLit) lit += glass * nearW * nearL;',
    '}',
    'vec2 tkU = vec2(0.0); ',   // 石头贴图的位置（几米）
    'void castlePattern(inout vec3 col, inout float lit) {',
    '  vec2 q = vCU;',
    '  vec2 pw = max(fwidth(q), vec2(1e-4));',
    '  float px = max(pw.x, pw.y);',
    // 墙面座标系（2026-12-20 真实感）：照 q 的微分算出 q.x、q.y 在世界里往哪走（镜射过的城堡也对）；cVt＝看过来的方向换成墙面座标
    '  vec3 dpx = dFdx(vCWP), dpy = dFdy(vCWP);',
    '  vec3 N0 = normalize(cross(dpx, dpy) + vec3(1e-9));',
    '  vec3 Vw = normalize(cameraPosition - vCWP);',
    '  vec2 dqx = dFdx(q), dqy = dFdy(q);',
    '  vec3 p2 = cross(dpy, N0), p1 = cross(N0, dpx);',
    '  vec3 Tq = p2 * dqx.x + p1 * dqy.x, Bq = p2 * dqx.y + p1 * dqy.y;',
    '  float iq = inversesqrt(max(max(dot(Tq, Tq), dot(Bq, Bq)), 1e-20));',
    '  cVt = vec3(dot(Vw, Tq * iq), dot(Vw, Bq * iq), abs(dot(Vw, N0)));',
    '  float sty = floor(vCW.z + 0.5);',
    '  bool cTop = abs(N0.y) > 0.7, cBox = abs(dqx.y) + abs(dqy.y) < 0.06 * (length(dpx) + length(dpy));',   // cBox＝小零件（盒子）：顶面的 q.y 不会变，只能照世界座标
    '  tkU = cTop ? (cBox ? vCWP.xz : q + vec2(0.0, 0.17)) : q; vec2 tdx = cTop && cBox ? dpx.xz : dqx, tdy = cTop && cBox ? dpy.xz : dqy;',
    '  float nearW = 1.0 - smoothstep(0.5, 0.95, px * uPxK);',
    '  float nearL = 1.0 - smoothstep(0.3, 0.7, min(px, 2.2 * pw.y) * uPxK);',
    '  float farA = 1.0 - smoothstep(1.6, 2.6, px * uPxK);',   // 远处窗（按像素盖住多少算深浅）画到哪：约 2 km（≈1.06 km）
    // 6：玫瑰窗（q＝离圆心多少米；vCW.w＝玻璃半径）：外圈、中圈、圆心石头，12 根辐条，红蓝彩色玻璃；夜里透出灯光
    '  if (sty > 5.5 && sty < 6.5) {',
    '    float R = vCW.w, r = length(q), a = atan(q.y, q.x);',
    '    float sp = abs(fract(a / 6.28318 * 12.0) - 0.5) * 6.28318 / 12.0 * r;',
    '    float stone = clamp(fBox(r, R - 0.25, R + 1.0, px) + fBox(r, 0.0, 0.45, px) + fBox(r, R * 0.56 - 0.09, R * 0.56 + 0.09, px)',
    '      + (1.0 - smoothstep(0.06, 0.06 + px, sp)) * step(0.45, r), 0.0, 1.0);',
    '    vec3 g = mix(vec3(0.05, 0.06, 0.14), vec3(0.16, 0.04, 0.05), step(0.5, fract(a / 6.28318 * 6.0 + 0.04)));',
    '    if (uCLit > 0.05) { g = mix(g, vec3(0.5, 0.33, 0.16), 0.6 * nearL); lit += (1.0 - stone) * nearW * nearL * 1.2; }',
    '    col = mix(col * 0.75, mix(g, col * 1.05, stone), nearW);',
    '    return;',
    '  }',
    '  float bw = vCW.x, fh = vCW.y, H = vCW.w, hw = vCF.x, y0 = vCF.w;',
    '  float pid = floor(vCF.y + 0.5), fk = floor(vCF.z + 0.5);',   // 整数（插值会有一点误差，要跟 JS 的随机数对得上）
    // 石块：一排 0.62 m（q.y 是绝对高度，所以上下几栋楼的石缝对得齐）；2026-12-20 做细：每排石块 1.05~1.95 m 长、错缝随便错开，
    //   每块深浅 ±9%、少数偏灰偏暖（圣米歇尔山的花岗岩）；每块上缘亮一点、下缘暗一点，石缝深一点（一块块凸出来）
    // 2026-12-22：以前石块是用算式画的（一样高、边笔直、面是平的），
    //   换成真的凿面砂岩照片（texkit.js；一张铺 4.2 m，一层石头约 0.6 m）；颜色只拿「比平均亮多少」，墙还是原来的蜂蜜色
    '  float nearA = 1.0 - smoothstep(0.05, 0.14, px);',
    '  float rowI = floor(q.y / 0.62);',
    '  vec3 st = ' + TK.tex('stone', 'tkU', 4.2, ['tdx', 'tdy']) + ';',
    '  st = mix(vec3(dot(st, vec3(0.3, 0.6, 0.1))), st, 0.7);',
    '  if (cTop) { tkN *= 0.45; st = mix(vec3(1.0), st, 0.72); }',   // 顶面：人走过、雨打过，磨平了
    '  col *= mix(vec3(1.0), st, 0.92);',
    // 风化（照圣米歇尔山的老石头）：几十米一块的大斑驳 + 几米一块的小斑驳，深的地方偏灰；频率低，远了也不会闪
    "  float wn = 0.6 * cNoise(q * vec2(0.045, 0.03)) + 0.4 * cNoise(q * vec2(0.22, 0.1) + 17.0);",
    '  col *= 0.84 + 0.2 * wn;',
    '  col = mix(col * vec3(0.9, 0.9, 0.9), col, smoothstep(0.3, 0.7, wn));',
    // 风化 2（2026-12-20）：花纹都是几米大，一公里外也看得到
    //   墙脚（vCG＝这面墙的墙脚高；小零件、山墙三角没有墙脚）：溅水发黑、带一点青苔绿，墙越矮这段越短
    '  float hG = vCLY - vCG, zone = clamp(0.3 * (H - vCG), 0.3, 3.5);',
    '  float foot = 1.0 - smoothstep(0.0, zone, hG);',
    '  float fn2 = cNoise(q * vec2(0.7, 0.45) + 3.0);',
    '  col *= 1.0 - 0.36 * foot * (0.55 + 0.45 * fn2);',
    '  col = mix(col, col * vec3(0.84, 0.92, 0.74), foot * smoothstep(0.4, 0.8, fn2) * 0.7);',
    //   雨水痕：一条条竖的（横向一两米一条、往下拉长十几米），墙顶下面最浓；细的那层近处才画（远了会闪）
    '  float skC = cNoise(vec2(q.x * 0.55, q.y * 0.03) + 9.0), skF = cNoise(vec2(q.x * 1.6, q.y * 0.05) + 4.0);',
    '  float sk = mix(skC, skC * (0.4 + 0.9 * skF), 1.0 - smoothstep(0.15, 0.45, px));',
    '  float topM = 1.0 - smoothstep(0.0, 16.0, H - q.y);',
    '  col *= 1.0 - 0.24 * smoothstep(0.38, 0.76, sk) * (0.35 + 0.65 * topM);',
    //   几米一块的深色斑（偏灰）、零星黄色地衣（地衣近处才画）
    '  float dk = cNoise(q * vec2(0.16, 0.1) + 41.0);',
    '  col = mix(col, col * vec3(0.8, 0.81, 0.83), smoothstep(0.6, 0.85, dk) * 0.65);',
    //   每栋楼（每块石楼）的石头颜色差一点：有的偏灰、有的偏暖（圣米歇尔山不同年代盖的楼石头不一样），不再整片同一种米色
    '  float bt2 = fHash(pid + 300.0, 3.0, 0.0, 12.0);',
    '  col *= mix(vec3(1.0), bt2 < 0.5 ? vec3(0.92, 0.93, 0.95) : vec3(1.03, 1.0, 0.93), abs(bt2 - 0.5) * 1.6);',
    '  float li = cNoise(q * 1.3 + 77.0);',
    '  col = mix(col, col * vec3(1.06, 1.0, 0.8), smoothstep(0.75, 0.9, li) * 0.4 * (1.0 - foot) * (1.0 - smoothstep(0.2, 0.5, px)));',
    //   转角石：盒子那几面的两个直角边，每排一长一短交错（跟隔壁那面相反），颜色干净一点、里侧一道石缝；远了只剩一条浅色边
    '  float hwq = vCF.x;',
    '  if (hwq > 0.01) {',
    '    float Lq = mix(mod(rowI + (fk > 1.5 ? 1.0 : 0.0), 2.0) < 0.5 ? 0.95 : 0.55, 0.75, smoothstep(0.15, 0.4, px));',
    '    float eq = hwq - abs(q.x);',
    '    float qn = 1.0 - smoothstep(Lq - 0.5 * pw.x, Lq + 0.5 * pw.x, eq);',
    '    col = mix(col, col * 1.08, qn * 0.85 * (1.0 - nearA));',
    '  }',
    '  if (sty < 0.5) return;',
    // 顶上一道檐口（亮）、下面一道阴影
    '  float ct = H - q.y;',
    '  col *= 1.0 + nearW * (0.07 * fBox(ct, 0.0, 0.55, pw.y) - 0.15 * fBox(ct, 0.55, 0.8, pw.y));',
    '  col *= 1.0 - 0.18 * (1.0 - smoothstep(0.7, 3.5, ct));',   // 屋檐下面淋不到雨、偏暗（2026-12-20 真实感）
    // 开间：盒子的面以中间为 0 对称排；圆塔（hw＝0）和钟楼（两扇开口）从边上半间开始排；圆塔单数层错开半间
    '  bool cyl = hw < 0.01, off = cyl || (sty > 3.5 && sty < 4.5);',
    '  float fl = floor((q.y - y0) / fh), yl = q.y - y0 - fl * fh;',
    '  float sh3 = (sty > 2.5 && sty < 3.5) ? 0.5 * mod(max(fl, 0.0), 2.0) : 0.0;',
    '  float bi = off ? floor(q.x / bw - sh3) : floor(q.x / bw + 0.5);',
    '  float xc = off ? (bi + 0.5 + sh3) * bw : bi * bw;',
    '  float x = q.x - xc;',
    '  bool inFace = cyl || abs(xc) < hw - ((sty > 3.5 && sty < 4.5) ? 1.0 : 1.6);',
    '  float d = 1e3, dO = 1e3, kind = 0.0, hfl = max(fl, 0.0), wx = 0.0, wy = 0.0, ww = 1.0, wh = 1.0, lan = 0.0, nolit = 0.0;',
    '  if (sty > 7.5) {',
    // 8：奇迹楼——下面每层一道细线脚、小方窗；最上面 13 m 一层高大的尖拱窗（每间一扇、中间一根竖棂）；每三间一道扶壁（那间不开窗）
    '    float zt = H - 14.0;',
    '    bool bay = inFace && mod(bi, 3.0) > 0.5;',
    '    if (q.y < zt) {',
    // 2026-12-20：以前每层每间一扇小方窗，像公寓。现在每间只有上面 kT 层（2~4 层）开小尖拱窗；
    //   再下面是厚城墙（不分层、没有线脚），偶尔一道射箭的窄缝（不亮灯）。JS 夜里亮窗的光点用同一套 fHash（见下面「夜晚」那段）
    '      float nF = ceil((zt - 4.7 - y0) / fh), kT = 2.0 + floor(fHash(bi + 700.0, 0.0, pid / 64.0, 31.0) * 3.0);',
    '      col *= 1.0 + nearW * step(y0 - 0.3, q.y) * step(nF - 4.0, fl) * (0.05 * fBox(yl, -0.12, 0.12, pw.y) + 0.05 * fBox(yl - fh, -0.12, 0.12, pw.y) - 0.1 * fBox(yl, fh - 0.3, fh - 0.12, pw.y));',
    '      if (bay && fl >= 0.0 && q.y - yl + 3.7 < zt - 1.0) {',
    '        if (fl >= nF - kT) { d = cLancet(x, yl - 1.3, 0.8, 1.507); wx = x; wy = yl - 1.3; ww = 0.8; wh = 2.2; lan = 1.0; }',
    '        else if (fHash(bi + 700.0, fl, pid / 64.0, 32.0) < 0.3) { d = cRect(x, yl - 0.9, 0.26, 1.5); wx = x; wy = yl - 0.9; ww = 0.26; wh = 1.5; nolit = 1.0; }',
    '      }',
    '    } else {',
    '      col *= 1.0 + nearW * 0.06 * fBox(q.y - zt, -0.3, 0.3, pw.y);',
    '      if (bay) { dO = cLancet(x, q.y - (zt + 1.5), 1.7, 8.0); d = max(dO, 0.05 - abs(x)); hfl = 99.0; wx = x; wy = q.y - (zt + 1.5); ww = 1.7; wh = 9.47; lan = 1.0; }',
    '    }',
    '  } else if (sty < 1.5 || sty > 6.5) {',
    // 1 / 7：住所楼——每层一道细线脚；每三间一道扶壁（那间不开窗，扶壁是真的模型）；长方窗（1.0 x 2.4，7 那栋 0.7 宽）；7 再加每间一个高高的盲拱
    '    col *= 1.0 + nearW * step(y0 - 0.3, q.y) * (0.05 * fBox(yl, -0.12, 0.12, pw.y) + 0.05 * fBox(yl - fh, -0.12, 0.12, pw.y) - 0.1 * fBox(yl, fh - 0.3, fh - 0.12, pw.y));',
    '    bool bay = inFace && mod(bi, 3.0) > 0.5;',
    '    if (sty > 6.5 && bay) {',
    '      float zb = q.y - (y0 + 2.0), hs = (H - 6.0) - (y0 + 2.0) - 0.866 * 2.3;',
    '      float db = cLancet(x, zb, 2.3, hs), ib = 1.0 - smoothstep(-0.5 * px, 0.5 * px, db);',
    '      col *= 1.0 - nearW * (0.12 * ib + 0.09 * (1.0 - smoothstep(0.0, 0.16 + px, abs(db))) * (1.0 - ib));',
    '    }',
    '    if (bay && fl >= 0.0 && q.y - yl + 3.7 < H - 2.4) { ww = sty > 6.5 ? 0.7 : 1.0; d = cRect(x, yl - 1.3, ww, 2.4); wx = x; wy = yl - 1.3; wh = 2.4; }',
    '  } else if (sty < 2.5) {',
    // 2：教堂尖拱长窗（一排；fh＝直的那段多高），中间一根竖棂、一道横档
    '    if (inFace && (cyl || abs(xc) < hw - 2.0)) {',
    '      dO = cLancet(x, q.y - y0, 1.6, fh);',
    '      d = max(dO, max(0.05 - abs(x), 0.05 - abs(q.y - y0 - fh * 0.55)));',
    '      if (q.y - y0 > fh) d = max(d, 0.05 - abs(length(vec2(x, q.y - y0 - fh - 0.62)) - 0.3));',   // 尖拱头里一圈圆形窗花
    '      hfl = 0.0; wx = x; wy = q.y - y0; ww = 1.6; wh = fh + 1.39; lan = 1.0;',
    '    }',
    '  } else if (sty < 3.5) {',
    // 3：圆塔窄窗（不亮灯）；顶上一圈托石（一个个小黑缝）
    '    col *= 1.0 - nearW * 0.35 * fBox(ct, 1.3, 2.2, pw.y) * step(0.62, fract(q.x / 1.1));',
    '    if (inFace && fl >= 0.0 && q.y - yl + 3.6 < H - 2.6) { d = cRect(x, yl - 1.9, 0.45, 1.7); wx = x; wy = yl - 1.9; ww = 0.45; wh = 1.7; }',
    '  } else if (sty < 4.5) {',
    // 4：钟楼开口（每面两扇高尖拱，黑的、一条条百叶），下面一道栏杆线脚
    '    if (inFace && q.y > y0 - 0.5) { d = cLancet(x, q.y - y0, 2.4, fh); kind = 1.0; wx = x; wy = q.y - y0; ww = 2.4; wh = fh + 2.08; lan = 1.0; }',
    '    col *= 1.0 + nearW * (0.07 * fBox(q.y - y0, -1.0, -0.6, pw.y) - 0.12 * fBox(q.y - y0, -0.6, -0.4, pw.y));',
    '  } else if (sty < 5.5) {',
    // 5：基座墙——上面一排高尖拱窗、下面窄窗；每两间一道扶壁
    '    if (inFace && mod(bi, 2.0) > 0.5) {',
    '      float du2 = cLancet(x, q.y - (y0 + 10.0), 1.8, 5.8), dl = cRect(x, q.y - (y0 + 2.0), 0.5, 2.2);',
    '      if (du2 < dl) { d = du2; hfl = 1.0; wy = q.y - (y0 + 10.0); ww = 1.8; wh = 7.36; lan = 1.0; } else { d = dl; hfl = 0.0; wy = q.y - (y0 + 2.0); ww = 0.5; wh = 2.2; }',
    '      wx = x;',
    '    }',
    '  }',
    '  if (d < 1e2) {',
    '    bool isLit = kind < 0.5 && nolit < 0.5 && (sty < 2.5 || sty > 3.5) && fHash(bi + 512.0, hfl, pid / 64.0, fk) < uCLit;',
    '    if (dO > 1e2) dO = d;',
    // 窗台底下雨水往下流的痕（每扇窗底下一两条，2026-12-20 真实感）
    '    if (kind < 0.5) col *= 1.0 - 0.2 * smoothstep(0.5 * ww + 0.25, 0.5 * ww - 0.1, abs(wx)) * (1.0 - smoothstep(0.1, 3.0, -wy)) * step(wy, -0.12) * (0.45 + 0.55 * cNoise(vec2(wx * 2.5 + bi * 7.0, wy * 0.35)));',
    '    cWin(col, lit, d, dO, px, nearW, nearL, kind, isLit, wx, wy, ww, wh, lan);',
    // 远处的窗（2026-12-20）：一扇窗缩成按像素盖住多少算深浅的暗格（不闪），一直画到约 2 km
    '    float ex = 0.45 * px * smoothstep(0.8, 1.6, px);',   // 远了把窗画大一点点（连窗洞的影子），一公里外还认得出一个个窗
    '    float cvx = clamp((min(wx + 0.5 * px, 0.5 * ww + ex) - max(wx - 0.5 * px, -0.5 * ww - ex)) / px, 0.0, 1.0);',
    '    float cvy = clamp((min(wy + 0.5 * px, wh + ex) - max(wy - 0.5 * px, -ex)) / px, 0.0, 1.0);',
    '    col = mix(col, kind > 0.5 ? vec3(0.03) : vec3(0.06, 0.065, 0.075), cvx * cvy * farA * (1.0 - nearW) * 0.95 * uCFar);',
    '    if (kind > 0.5) col += vec3(0.05) * step(0.5, fract((q.y - y0) / 0.38)) * (1.0 - smoothstep(-0.5 * px, 0.5 * px, d)) * nearW;',
    '  }',
    // 远处窗户看不清：整面墙压暗一点（窗的平均）；夜里有窗的墙平均亮一点（近处的亮窗换成光点那段）
    '  col *= mix(0.95, 1.0, max(nearW, farA));',
    '  if (sty < 2.5 || sty > 4.5) lit += uCLitFar * (1.0 - nearL) * (sty > 7.5 ? 0.6 : 1.0);',
    '}',
  ].join('\n');
  const GTU = { uGtP: { value: [new THREE.Vector4(1e6, 1e6, 1, 0), new THREE.Vector4(1e6, 1e6, 1, 0)] }, uGtS: { value: [new THREE.Vector3(1, 1, 0), new THREE.Vector3(1, 1, 0)] } };   // 两道城门：[x, z, cos, sin]、[门洞半宽, 半深, 门脚高]
  const wallMat = new THREE.MeshStandardMaterial({ color: '#CDC0AA', roughness: 0.9 });
  wallMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, TK.uni('stone'), GTU); sh.uniforms.uCLit = U.uCLit; sh.uniforms.uCLitFar = U.uCLitFar; sh.uniforms.uCFar = U.uCFar; sh.uniforms.uLitC = uLitC; sh.uniforms.uCFlood = U.uCFlood;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aCU;\nattribute vec4 aCW;\nattribute vec4 aCF;\nattribute float aCG;\nvarying vec2 vCU;\nvarying vec4 vCW;\nvarying vec4 vCF;\nvarying float vCG;\nvarying float vCLY;\nvarying vec3 vCWP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCU = aCU; vCW = aCW; vCF = aCF; vCG = aCG; vCLY = transformed.y; vCWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCU;\nvarying vec4 vCW;\nvarying vec4 vCF;\nvarying float vCG;\nvarying float vCLY;\nvarying vec3 vCWP;\nuniform float uCLit;\nuniform float uCLitFar;\nuniform float uCFar;\nuniform vec3 uLitC;\nuniform float uCFlood;\nuniform vec4 uGtP[2]; uniform vec3 uGtS[2];\n' + TK.decl('stone') + TK_GLSL + FHASH_GLSL + '\n' + CASTLE_GLSL)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(clamp(roughnessFactor * tkR / 0.84, 0.3, 1.0), 0.25, cInW);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = tkBump(-vViewPosition, normal, tkU, tkN * (1.0 - cInW));')
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat cLit = 0.0;\ncastlePattern(diffuseColor.rgb, cLit);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += cLit * uLitC;'
        // 夜晚墙面打灯（2026-12-21）：每面墙从自己的墙脚往上打暖金色的光，墙脚最亮、越高越淡；
        //   沿墙每 9 m 一盏灯，墙脚看得出一团一团、往上散开连成一片；没有墙脚的小零件（vCG 很小）给一点平均的光。uCFlood：夜晚 1、其他 0（换时间时 map.js 照比例慢慢调）
        + '\n{ float fH = vCLY - vCG;'
        + '\n  float fy = max(fH, 0.0), fU = fH > 5000.0 ? 0.24 : 0.045 + 0.1 * exp(-fy / 9.0);'
        + '\n  float fB = (fract(vCU.x / 8.4) - 0.5) * 8.4;'
        + '\n  if (fH < 5000.0) { float cw = 1.0 + 0.36 * fy, c0 = 1.0 + fB * fB / (cw * cw), fe = 8.4 - abs(fB), c1 = 1.0 + fe * fe / (cw * cw); fU += (1.0 / (c0 * sqrt(c0)) + 1.0 / (c1 * sqrt(c1))) * 1.05 / (1.0 + pow(fy / 6.0, 1.7)) * smoothstep(-0.5, 0.7, fy); }   // 一盏灯一个往上张开的扇形：灯前最亮、两盏中间暗、越高越淡'
        + '\n  if (uCFlood > 0.0) for (int i = 0; i < 2; i++) { vec2 gd = vCWP.xz - uGtP[i].xy; float gx = abs(gd.x * uGtP[i].z - gd.y * uGtP[i].w), gz = uGtS[i].y - abs(gd.x * uGtP[i].w + gd.y * uGtP[i].z), gy = vCWP.y - uGtS[i].z; if (gx < uGtS[i].x && gz > 0.05 && gy > -1.0 && gy < 16.0) fU *= mix(0.85, 0.12, smoothstep(0.0, 3.0, gz)); }   // 门洞里面：洗墙的灯照不进去'
        + '\n  totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.56, 0.2) * (mix(0.4, 2.2, smoothstep(60.0, 420.0, length(cameraPosition - vCWP))) * uCFlood * fU); }');
    addNight(sh, 'vCWP');
    wallMat.userData.real = sh.fragmentShader.includes('castle-weather-2') && sh.vertexShader.includes('vCG = aCG');   // 检查用
  };
  wallMat.customProgramCacheKey = () => 'castle-wall-8';
  const baseMat = new THREE.MeshStandardMaterial({ color: '#C2B59F', roughness: 1, roughnessMap: T.castle_stone_rough, normalMap: T.castle_stone_nor, normalScale: new THREE.Vector2(0.9, 0.9) });
  // 屋顶：2026-12-20 做细起不用 floor-001 的 roof_nor（那张是陶土筒瓦、一条条竖的，跟圣米歇尔山的石板瓦不像），石板瓦改用着色器画（roofPattern）
  const roofMat = new THREE.MeshStandardMaterial({ color: '#56606D', roughness: 0.6, side: THREE.DoubleSide });
  const leadMat = new THREE.MeshStandardMaterial({ color: '#4C5560', roughness: 0.45, metalness: 0.35, flatShading: true });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#E2B85A', roughness: 0.3, metalness: 0.7, emissive: '#6A4A14', emissiveIntensity: 0.6 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#5B3E28', roughness: 0.85 });   // 大门门板（2026-12-20 做细）
  // 生活感（2026-12-20）：顶点色一份（爬藤、树、百叶窗、花箱）、布一份（挂旗、三角旗）
  const decoMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  // 布的花样（canvas 画）：一张 512×512 分四直条——蓝底金十字、红底白圆徽、白底红十字（血盟骑士团那种）三种长挂旗 + 三角旗（上红下金）；细横纹 + 杂点当布纹
  function paintCloth() {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 512;
    const c = cv.getContext('2d');
    [['#1F3D74', '#D8A946'], ['#8A1D27', '#D8A946'], ['#EEE6D3', '#A3232C']].forEach(([bg, fg], i) => {
      const x0 = i * 128;
      c.fillStyle = bg; c.fillRect(x0, 0, 128, 512);
      c.fillStyle = fg; c.fillRect(x0 + 8, 0, 7, 512); c.fillRect(x0 + 113, 0, 7, 512); c.fillRect(x0, 0, 128, 16); c.fillRect(x0, 452, 128, 7);
      if (i === 0) { c.fillRect(x0 + 56, 118, 16, 120); c.fillRect(x0 + 30, 158, 68, 16); }
      if (i === 1) { c.fillStyle = '#F2EAD8'; c.beginPath(); c.arc(x0 + 64, 176, 34, 0, Math.PI * 2); c.fill(); c.fillStyle = fg; c.beginPath(); c.arc(x0 + 64, 176, 18, 0, Math.PI * 2); c.fill(); }
      if (i === 2) { c.fillRect(x0 + 54, 108, 20, 146); c.fillRect(x0 + 22, 150, 84, 20); }
    });
    c.fillStyle = '#B0262E'; c.fillRect(384, 0, 128, 256); c.fillStyle = '#E2B24A'; c.fillRect(384, 256, 128, 256);
    c.fillStyle = 'rgba(0,0,0,0.05)';
    for (let y = 0; y < 512; y += 3) c.fillRect(0, y, 512, 1);
    let sd = 7;
    const rnd = () => (sd = (sd * 48271) % 2147483647) / 2147483647;
    for (let k = 0; k < 2500; k++) { c.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)'; c.fillRect(rnd() * 512, rnd() * 512, 2, 2); }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }
  const clothTex = paintCloth();
  const clothMat = new THREE.MeshStandardMaterial({ map: clothTex, roughness: 0.92, side: THREE.DoubleSide });
  const UC = { uCTime: { value: 0 } };
  clothMat.onBeforeCompile = (sh) => {
    sh.uniforms.uCTime = UC.uCTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uCTime;')
      .replace('#include <begin_vertex>', [
        '#include <begin_vertex>',
        '{ // castle-cloth-wave：长挂旗下摆轻轻晃（uv.x < 0.75）；三角旗离旗杆越远飘越大（uv.x ≥ 0.75）',
        '  float isF = step(0.75, uv.x), f = clamp((uv.x - 0.75) * 4.0, 0.0, 1.0);',
        '  float wv = mix(sin(uCTime * 1.3 + position.x * 0.8 + position.z * 0.8) * 0.07 * (1.0 - uv.y), sin(uCTime * 4.5 - f * 7.0 + position.y * 0.7) * 0.22 * f, isF);',
        '  transformed += objectNormal * wv;',
        '}',
      ].join('\n'));
    clothMat.userData.wave = sh.vertexShader.includes('castle-cloth-wave');   // 检查用
  };
  clothMat.customProgramCacheKey = () => 'castle-cloth-1';
  // 屋顶、铅皮的花纹（2026-12-20 做细）：
  //   石板（roofMat）：照屋面自己的 uv（两坡＝沿屋脊几米、离屋脊几米；圆锥＝绕一圈几米、离尖几米，越往尖越窄跟真的一样）；
  //     每排 0.34 m、一块 0.48 m 错半块，每块深浅不一，每排上缘一道暗线（上一排压下来的影子）
  //   铅皮（leadMat）：一张 1.4 m 高、0.55 m 宽；横的方向用「这一面」的法线（dFdx / dFdy 算，尖塔八个面各自一格格），
  //     竖的接缝亮一点（立边）、横的接缝暗一点，每张深浅差一点
  //   离远了（一格比一个像素还小）都淡掉，不闪
  const roofPattern = (mat, lead, key) => {
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vRW;\nvarying vec2 vRUv;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvRUv = uv;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vRW;\nvarying vec2 vRUv;\nvec3 rpJ = vec3(0.0); float rpM = 0.0;\nfloat rpHash(vec2 c) { return fract(sin(dot(mod(c, 289.0), vec2(127.1, 311.7))) * 43758.5453); }\n'
          + 'float rpNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(rpHash(i), rpHash(i + vec2(1.0, 0.0)), f.x), mix(rpHash(i + vec2(0.0, 1.0)), rpHash(i + vec2(1.0, 1.0)), f.x), f.y); }')
        .replace('#include <color_fragment>', (lead ? [
          '#include <color_fragment>',
          '{ // castle-roof-pattern lead',
          '  vec3 fn = normalize(cross(dFdx(vRW), dFdy(vRW)));',
          '  vec2 t = normalize(vec2(-fn.z, fn.x) + vec2(1e-4, 0.0));',
          '  float uu = dot(vRW.xz, t) / 0.55, vv = vRW.y / 1.4;',
          '  vec2 f = fract(vec2(uu, vv)), w = fwidth(vec2(uu, vv));',
          '  float fu = 1.0 - smoothstep(0.25, 0.6, w.x), fv = 1.0 - smoothstep(0.25, 0.6, w.y);',
          '  float lu = (1.0 - smoothstep(0.04, 0.04 + w.x * 1.5, min(f.x, 1.0 - f.x))) * fu;',
          '  float lv = (1.0 - smoothstep(0.03, 0.03 + w.y * 1.5, min(f.y, 1.0 - f.y))) * fv;',
          '  float tone = mix(1.0, 0.94 + 0.12 * rpHash(floor(vec2(uu, vv))), fu * fv);',
          '  diffuseColor.rgb *= tone * (1.0 + 0.35 * lu) * (1.0 - 0.25 * lv);',
          '}',
        ] : [
          '#include <color_fragment>',
          '{ // castle-roof-pattern slate',
          '  float row = floor(vRUv.y / 0.34);',
          '  float uu = vRUv.x / 0.48 + 0.5 * mod(row, 2.0), vv = vRUv.y / 0.34;',
          '  vec2 f = fract(vec2(uu, vv)), w = fwidth(vRUv / vec2(0.48, 0.34));',
          '  float fu = 1.0 - smoothstep(0.25, 0.6, w.x), fv = 1.0 - smoothstep(0.25, 0.6, w.y);',
          '  float lv = (1.0 - smoothstep(0.1, 0.1 + w.y * 1.5, f.y)) * fv;',
          '  float lu = (1.0 - smoothstep(0.05, 0.05 + w.x * 1.5, min(f.x, 1.0 - f.x))) * fu;',
          '  float tone = mix(1.0, 0.88 + 0.24 * rpHash(vec2(floor(uu), row)), fu * fv);',
          '  diffuseColor.rgb *= tone * mix(1.0, 0.7, max(lv, lu * 0.6));',
          // 风化（2026-12-20 真实感）：几米一块的深浅、淡淡的青苔（屋檐那头多）、顺着坡往下的雨水痕；一公里外也看得到
          '  // castle-roof-weather',
          '  float rn1 = rpNoise(vRUv * 0.11 + vRW.xz * 0.013);',
          '  float moss = smoothstep(0.6, 0.86, rpNoise(vRUv * vec2(0.3, 0.42) + 13.0)) * (0.35 + 0.65 * smoothstep(0.0, 9.0, vRUv.y));',
          '  float rs = rpNoise(vec2(vRUv.x * 0.8, vRUv.y * 0.06) + 5.0);',
          '  diffuseColor.rgb *= 0.86 + 0.26 * rn1;',
          '  float h1 = rpHash(vec2(floor(uu), row + 41.0)), h2 = rpHash(vec2(floor(uu), row + 87.0)), fd = fu * fv, pxR = max(w.x * 0.48, w.y * 0.34), nf = 1.0 - smoothstep(0.02, 0.1, pxR);',
          '  diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.9, 0.97, 1.08), vec3(1.1, 1.0, 0.9), h1) * (h2 > 0.965 ? 1.45 : (h2 < 0.05 ? 0.7 : 1.0)), fd);',   // 每片冷暖、换过的新瓦、特别旧的瓦
          '  vec3 rN = normalize(cross(dFdx(vRW), dFdy(vRW))), rT = normalize(vec3(-rN.z, 1e-4, rN.x)); rpJ = (rT * (h1 - 0.5) * 0.2 + cross(rN, rT) * ((h2 - 0.5) * 0.14 + 0.3 * lv)) * fd;',
          '  { vec2 q = vRUv + vec2(vRW.x * 0.02, 0.0); float c1 = rpNoise(q * 2.3), c2 = rpNoise(q * 7.1 + 13.0), kM = smoothstep(0.52, 0.86, rpNoise(vRW.xz * 0.14 + 7.0) * 0.5 + 0.045 * vRUv.y + 0.16 * (0.5 - 0.5 * rN.z)), ms = smoothstep(0.58, 0.72, c1 * 0.55 + c2 * 0.33 + max(lv, lu * 0.7) * 0.22 + (kM - 0.5) * 0.42) * mix(0.55, 1.0, fd);',
          '    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.05, 0.062, 0.02), vec3(0.135, 0.15, 0.052), c2), ms * 0.8); rpM = ms; float li = smoothstep(0.86, 0.92, rpNoise(q * 11.0 + 51.0) * 0.72 + 0.36 * c2) * nf; diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.34, 0.34, 0.28), vec3(0.32, 0.25, 0.1), step(0.5, h1)), li * 0.5); }',   // 苔藓、地衣
          '  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.05, 1.08, 0.88), moss * 0.4);',
          '  diffuseColor.rgb *= 1.0 - 0.13 * smoothstep(0.55, 0.85, rs);',
          '}',
        ]).join('\n'));
      if (!lead) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * rpJ * (gl_FrontFacing ? 1.0 : -1.0));').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.95, rpM);');
      // 检查用：花纹真的编进去了
      mat.userData.pattern = sh.fragmentShader.includes('castle-roof-pattern') && sh.vertexShader.includes('vRUv = uv;');
      mat.userData.weather = sh.fragmentShader.includes('castle-roof-weather');
    };
    mat.customProgramCacheKey = () => key;
  };
  roofPattern(roofMat, false, 'castle-roof-4');
  roofPattern(leadMat, true, 'castle-lead-2');
  // 各种小零件数一下（检查用）
  const CNT = { corbel: 0, band: 0, setoff: 0, crocket: 0, turretRing: 0, gargoyle: 0, cap: 0, gate: 0, parapet: 0, spireCrocket: 0, ridge: 0, talus: 0, batter: 0, coping: 0, chimney: 0, dormer: 0, ivy: 0, shutter: 0, flowerBox: 0, tree: 0, lantern: 0, banner: 0, flag: 0 };
  const nT = () => (AD.p.length + AL.p.length + AK.p.length + AG.p.length) / 9;   // 这几份现在一共几个三角形

  // ---------- 拼几何的小工具（全部在城堡座标）----------
  const acc = () => ({ p: [], n: [], uv: [], cw: [], cf: [], cg: [] });
  let FOOT = -1e4;   // 现在画的这面墙的墙脚高（2026-12-20 真实感：着色器画墙脚发黑、青苔用；-1e4＝没有墙脚，例如小零件、山墙三角）
  let AW = acc(), AB = acc(), AR = acc(), AL = acc(), AG = acc();   // 墙（画窗）、基座、石板屋顶、铅灰尖塔、金色天使（城墙那段会换成新的一组）
  let AD = acc(), AK = acc();   // 2026-12-20 做细：石头小零件（墙的材质、只画石缝；太小、影子图也照不出来，不投影子省一半面）、木头（大门门板）
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nn = new THREE.Vector3(), od = new THREE.Vector3();
  // 一个三角形：out＝朝外的大概方向（绕向反了就自动换过来）；cw / cf＝画窗用的资料（只有墙要）
  function tri(A, pa, pb, pc, ua, ub, uc, cw, cf, out) {
    e1.set(pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]); e2.set(pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]);
    nn.crossVectors(e1, e2);
    if (out && nn.dot(od.set(out[0], out[1], out[2])) < 0) { [pb, pc] = [pc, pb]; [ub, uc] = [uc, ub]; nn.negate(); }
    nn.normalize();
    for (const [p, u] of [[pa, ua], [pb, ub], [pc, uc]]) {
      A.p.push(p[0], p[1], p[2]); A.n.push(nn.x, nn.y, nn.z); A.uv.push(u[0], u[1]);
      if (cw) { A.cw.push(cw[0], cw[1], cw[2], cw[3]); A.cf.push(cf[0], cf[1], cf[2], cf[3]); A.cg.push(FOOT); }
    }
  }
  const quad = (A, P, Uv, cw, cf, out) => { tri(A, P[0], P[1], P[2], Uv[0], Uv[1], Uv[2], cw, cf, out); tri(A, P[0], P[2], P[3], Uv[0], Uv[2], Uv[3], cw, cf, out); };
  // three 的几何（套 m4 变换）加进去；uvFn(本地点, 原 uv, 变换后的点) → [u, v]
  const pv = new THREE.Vector3(), qv = new THREE.Vector3(), nv = new THREE.Vector3(), nm = new THREE.Matrix3();
  function addGeo(A, geo, m4, uvFn, cw, cf) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    const P = g.attributes.position, N = g.attributes.normal, UV = g.attributes.uv;
    nm.getNormalMatrix(m4);
    const order = m4.determinant() < 0 ? [0, 2, 1] : [0, 1, 2];
    for (let i = 0; i < P.count; i += 3) for (const k of order) {
      const j = i + k;
      pv.fromBufferAttribute(P, j); qv.copy(pv).applyMatrix4(m4); nv.fromBufferAttribute(N, j).applyMatrix3(nm).normalize();
      A.p.push(qv.x, qv.y, qv.z); A.n.push(nv.x, nv.y, nv.z);
      const uv0 = UV ? [UV.getX(j), UV.getY(j)] : [0, 0], uv = uvFn ? uvFn(pv, uv0, qv) : uv0;
      A.uv.push(uv[0], uv[1]);
      if (cw) { A.cw.push(cw[0], cw[1], cw[2], cw[3]); A.cf.push(cf[0], cf[1], cf[2], cf[3]); A.cg.push(FOOT); }
    }
  }
  const M = (x, y, z, ry = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s));
  const uvA = (r, arc = Math.PI * 2) => (p, uv, q) => [uv[0] * arc * r, q.y];   // 圆的零件：横的＝绕一圈几米（2026-12-22：以前也用 x + z，转到斜 45 度那一面石头被挤成一条条横线）
  const uvW = (p, uv, q) => [q.x + q.z, q.y];   // 小零件：石缝照位置画就好
  const uvC = (o) => { const e = Math.abs(o * 0.618 % 1) * 4.2, v = 0.6 * (Math.floor(Math.abs(o) * 1.7) % 7) + 0.3; return (p) => [(p.x + p.z) * 0.9 + e, p.y * 0.6 + v]; };   // 托石：一块一块，照自己的宽、高贴（o 让每块取到贴图不同的地方）
  // 整圈的圆塔：花纹绕一圈要接得上（贴图 4.2 m、夜里墙脚的灯 8.4 m 一盏 → 一圈算成 8.4 的整数倍；以前接口那里夜里一条笔直的明暗线）
  const wrapA = (r) => Math.max(1, Math.round((Math.PI * 2 * r) / 8.4)) * 8.4, uvR = (r) => { const A = wrapA(r); return (p, uv, q) => [uv[0] * A, q.y]; };
  let PID = 0;
  const FACES = [];   // 有窗的面：夜里在亮着的窗前放光点（跟着色器同一套随机数）
  const stone0 = () => [[3, 4, 0, 0], [0, (PID++) % 64, 5, 0]];
  // 一块石楼：x0..x1、y0..y1、z0..z1；st.front / back / side（x1 那面）/ side2（x0 那面）＝窗户样式（0 只有石缝、-1 不画）、
  //   bw 开间、fh 层高、wy＝窗从多高开始排、top＝要不要顶面、backFrom＝背面从多高起才看得到（下面埋在基座里，不放光点）
  function block(x0, x1, y0, y1, z0, z1, st = {}) {
    const pid = (PID++) % 64, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0, F0 = FOOT;
    FOOT = st.foot ?? y0;
    const bw = st.bw || 3, fh = st.fh || 4.5, wy = st.wy ?? y0 + 4;
    const faces = [
      [st.front ?? 0, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], (p) => p[0] - cx, w / 2, 0, [0, 0, -1]],
      [st.back ?? 0, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], (p) => p[0] - cx, w / 2, 1, [0, 0, 1]],
      [st.side ?? 0, [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], (p) => p[2] - cz, d / 2, 2, [1, 0, 0]],
      [st.side2 ?? st.side ?? 0, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], (p) => p[2] - cz, d / 2, 3, [-1, 0, 0]],
    ];
    for (const [sty, P, uf, hw, fk, out] of faces) {
      if (sty < 0) continue;
      quad(AW, P, P.map((p) => [uf(p), p[1]]), [bw, fh, sty, y1], [hw, pid, fk, wy], out);
      if (sty > 0) FACES.push({ sty, bw, fh, H: y1, hw, pid, fk, y0: wy, vmin: fk === 1 && st.backFrom ? st.backFrom : y0, out,
        at: (u, v) => (fk < 2 ? [cx + u, v, fk === 0 ? z0 : z1] : [fk === 2 ? x1 : x0, v, cz + u]) });
    }
    if (st.top !== false) quad(AW, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], [3, 4, 0, y1], [0, pid, 4, 0], [0, 1, 0]);
    FOOT = F0;
  }
  // 圆塔（或半圆的后殿）墙：th0 / thL＝从哪个角度开始、转多少（three 的圆柱：x＝r sinθ、z＝r cosθ）
  function cylWall(cx, cz, r, y0, y1, st = {}, seg = 24, th0 = 0, thL = Math.PI * 2) {
    const H = y1 - y0, pid = (PID++) % 64, arc = st.wrap ? wrapA(r) : thL * r, cols = Math.max(2, Math.round(arc / (st.bw || 3.6))), bw = arc / cols, sty = st.sty ?? 3;
    const F0 = FOOT; FOOT = y0;
    addGeo(AW, new THREE.CylinderGeometry(r, r, H, seg, 1, true, th0, thL), M(cx, y0 + H / 2, cz, st.rot || 0), (p, uv) => [uv[0] * arc, y0 + uv[1] * H], [bw, st.fh || 6, sty, y1], [0, pid, 6, st.wy ?? y0 + 4]);
    FOOT = F0;
    if (sty === 2) FACES.push({ sty, cyl: true, cols, bw, fh: st.fh, H: y1, hw: 0, pid, fk: 6, y0: st.wy, vmin: y0, at: (u, v) => { const t = th0 + u / r; return [cx + (r + 0.3) * Math.sin(t), v, cz + (r + 0.3) * Math.cos(t)]; } });
  }
  // 圆锥 / 四角锥屋顶（石板）；th0 / thL 同上
  function cone(A, cx, cz, r, yb, h, seg = 24, th0 = 0, thL = Math.PI * 2) {
    const sl = Math.hypot(r, h);
    addGeo(A, new THREE.ConeGeometry(r, h, seg, 1, true, th0, thL), M(cx, yb + h / 2, cz), (p, uv) => [uv[0] * thL * r, (1 - uv[1]) * sl]);
  }
  // 两坡屋顶：屋脊沿 x（axis 'x'）或沿 z；两坡进石板，两头的山墙三角进墙；ends＝[这头, 那头] 要不要山墙
  function gable(x0, x1, z0, z1, yb, rh, axis = 'x', ov = 0.5, ends = [true, true]) {
    const pid = (PID++) % 64, sw = axis === 'x';
    const [a0, a1, b0, b1] = sw ? [x0, x1, z0, z1] : [z0, z1, x0, x1];   // a＝沿屋脊、b＝横过去
    const bc = (b0 + b1) / 2, hb = (b1 - b0) / 2, k = rh / hb, ye = yb - ov * k, aa = a0 - 0.3, ab = a1 + 0.3, sl = Math.hypot(hb + ov, rh + ov * k);
    const P = (a, y, b) => (sw ? [a, y, b] : [b, y, a]), O = (oa, oy, ob) => (sw ? [oa, oy, ob] : [ob, oy, oa]);
    for (const [be, sg] of [[b0 - ov, -1], [b1 + ov, 1]]) quad(AR, [P(aa, ye, be), P(ab, ye, be), P(ab, yb + rh, bc), P(aa, yb + rh, bc)], [[aa, sl], [ab, sl], [ab, 0], [aa, 0]], null, null, O(0, 1, sg));
    for (const [ae, on, fk] of [[a0, ends[0], 3], [a1, ends[1], 2]]) if (on) {
      tri(AW, P(ae, yb, b0), P(ae, yb, b1), P(ae, yb + rh, bc), [b0 - bc, yb], [b1 - bc, yb], [0, yb + rh], [3, 4, 0, yb + rh], [0, pid, fk, 0], O(ae === a0 ? -1 : 1, 0, 0));
    }
    // 2026-12-20 真实感：有山墙那头，两条斜边上一排压顶石（高出屋面、盖住石板瓦那 0.3 m 的薄边）、
    //   屋檐那头各一块肩石、屋脊那头一个小石墩 + 石球（照圣米歇尔山修道院的山墙）
    const pbox = (pa0, pa1, py0, py1, pb0, pb1) => { const u = P(pa0, py0, pb0), v = P(pa1, py1, pb1); dbox(Math.min(u[0], v[0]), Math.max(u[0], v[0]), py0, py1, Math.min(u[2], v[2]), Math.max(u[2], v[2])); };
    for (const [ae, on] of [[a0, ends[0]], [a1, ends[1]]]) if (on) {
      const c0 = nT();
      for (const be of [b0 - ov, b1 + ov]) {
        copingStone(P(ae, ye, be), P(ae, yb + rh, bc), sw ? [1, 0, 0] : [0, 0, 1]);
        const bi = be + (be < bc ? 0.3 : -0.3);
        pbox(ae - 0.45, ae + 0.45, ye - 0.4, ye + 0.5, bi - 0.45, bi + 0.45);
      }
      pbox(ae - 0.32, ae + 0.32, yb + rh - 0.2, yb + rh + 0.75, bc - 0.32, bc + 0.32);
      const pa = P(ae, yb + rh + 1.02, bc);
      addGeo(AD, new THREE.SphereGeometry(0.3, 8, 6), M(pa[0], pa[1], pa[2]), uvW, ...stoneD());
      CNT.coping += nT() - c0;
    }
    // 2026-12-20 做细：屋脊一条铅皮压条
    const r0 = P(aa, 0, bc - 0.2), r1 = P(ab, 0, bc + 0.2), q0 = nT();
    dbox(Math.min(r0[0], r1[0]), Math.max(r0[0], r1[0]), yb + rh - 0.12, yb + rh + 0.16, Math.min(r0[2], r1[2]), Math.max(r0[2], r1[2]), AL);
    CNT.ridge += nT() - q0;
  }
  // 小尖塔：方柱 + 四角锥（石头）
  function pinnacle(cx, cz, yb, w, hs, hp) {
    block(cx - w / 2, cx + w / 2, yb, yb + hs, cz - w / 2, cz + w / 2, {});
    const [cw, cf] = stone0();
    addGeo(AW, new THREE.ConeGeometry(w * 0.75, hp, 4, 1, true, Math.PI / 4), M(cx, yb + hs + hp / 2, cz), uvW, cw, cf);
    // 2026-12-20 做细：四条棱上各两个卷叶（小尖钩往外翘）、顶上一颗石球
    const [cw2, cf2] = stoneD(), r = w * 0.75, axv = new THREE.Vector3(), t0 = nT();
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      for (const t of [0.3, 0.62]) {
        const rr = r * (1 - t) + 0.05, y = yb + hs + hp * t;
        addGeo(AD, new THREE.ConeGeometry(w * 0.11, w * 0.34, 4, 1), new THREE.Matrix4().compose(new THREE.Vector3(cx + Math.sin(a) * rr, y, cz + Math.cos(a) * rr),
          new THREE.Quaternion().setFromAxisAngle(axv.set(Math.cos(a), 0, -Math.sin(a)), 0.75), new THREE.Vector3(1, 1, 1)), uvW, cw2, cf2);
      }
    }
    addGeo(AD, new THREE.SphereGeometry(w * 0.14, 8, 6), M(cx, yb + hs + hp + w * 0.08, cz), uvW, cw2, cf2);
    CNT.crocket += nT() - t0;
  }
  // 飞扶壁：扶壁墩在 (bx, bz)、朝 (dx, dz)（单位向量，从墩指向墙）伸 L 米接到墙上；yp＝墩顶、yw＝接墙的高度
  function flyer(bx, bz, dx, dz, L, yp, yw) {
    const s = new THREE.Shape();
    s.moveTo(0, yp - 1.6); s.lineTo(0, yp + 0.25); s.lineTo(L, yw + 0.7); s.lineTo(L, yw - 2.4);
    s.quadraticCurveTo(L * 0.5, Math.max(yp - 1.6, yw - 2.4) + 0.5, 0.4, yp - 1.6);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -0.45);
    const [cw, cf] = stone0();
    addGeo(AW, g, new THREE.Matrix4().set(dx, 0, -dz, bx, 0, 1, 0, 0, dz, 0, dx, bz, 0, 0, 0, 1), uvW, cw, cf);
  }
  // 圆塔：（corbel＞0 时）下面一圈倒锥托座＝挑出去的塔；塔身窄窗、顶上一圈托石和挑出的矮墙、圆锥石板顶、铅灰尖顶
  function turret(cx, cz, r, yb, yt, capH, corbel = 0, seg = 20, rot = null, wy = yb + 2.5) {
    if (corbel > 0) { const [cw, cf] = stone0(); addGeo(AW, new THREE.CylinderGeometry(r, r * 0.3, corbel, seg, 1, false), M(cx, yb - corbel / 2, cz), uvA(r * 0.7), cw, cf); }
    cylWall(cx, cz, r, yb, yt, { sty: 3, fh: 5.5, bw: 7, wy, wrap: rot !== null, rot: rot || 0 }, seg);
    const [cw, cf] = stone0();
    addGeo(AW, new THREE.CylinderGeometry(r + 0.35, r + 0.35, 1.3, seg, 1, false), M(cx, yt - 0.65, cz), uvA(r), cw, cf);
    cone(AR, cx, cz, r + 0.6, yt, capH, seg);
    const fh = Math.max(1.2, r * 0.45);
    addGeo(AL, new THREE.ConeGeometry(Math.max(0.12, r * 0.06), fh, 6, 1), M(cx, yt + capH + fh / 2 - 0.1, cz));
    // 2026-12-20 做细：塔身中间一道线脚、矮墙底下一圈托石、尖顶上一颗铅球
    const [cw3, cf3] = stoneD(), t0 = nT();
    addGeo(AD, new THREE.CylinderGeometry(r + 0.14, r + 0.14, 0.32, seg, 1, false), M(cx, (yb + yt) / 2, cz), uvA(r), cw3, cf3);
    const nc = Math.max(8, Math.floor((2 * Math.PI * r) / 1.0));
    for (let k = 0; k < nc; k++) { const t = ((k + 0.5) / nc) * Math.PI * 2; addGeo(AD, corbelG, M(cx + (r + 0.2) * Math.sin(t), yt - 1.65, cz + (r + 0.2) * Math.cos(t), t), uvC(k * 1.37 + cx), cw3, cf3); }
    addGeo(AL, new THREE.SphereGeometry(Math.max(0.14, r * 0.07), 8, 6), M(cx, yt + capH + fh * 0.3, cz));
    CNT.turretRing += nT() - t0;
    FLAGS.push([cx, yt + capH + fh - 0.1, cz]);   // 塔尖插三角旗（2026-12-20 生活感；只有主体那几座会真的插，湖边的盖在合并以后、不算）
  }
  // 托石（2026-12-22 精细版）：侧面是两级圆弧往外挑出去；只做看得到的面（贴墙那面、顶面不做）。z＝往外、y＝高（中心在 0）
  const corbelG = (() => {
    const S = [[-0.225, -0.4], [-0.02, -0.29], [0.02, -0.05], [0.19, 0.07], [0.225, 0.4]], w = 0.19, P = [];
    for (let i = 0; i + 1 < S.length; i++) { const [z0, y0] = S[i], [z1, y1] = S[i + 1]; P.push(-w, y0, z0, w, y0, z0, w, y1, z1, -w, y0, z0, w, y1, z1, -w, y1, z1); }
    for (const sd of [-1, 1]) for (let i = 0; i + 1 < S.length; i++) { const [z0, y0] = S[i], [z1, y1] = S[i + 1], T3 = [[sd * w, y0, z0], [sd * w, y1, z1], [sd * w, 0.4, -0.225]]; if (sd > 0) T3.reverse(); if (i < S.length - 2) P.push(...T3.flat()); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.computeVertexNormals(); return g;
  })();
  // 平顶圆塔（照圣米歇尔山湖边的塔：矮胖、顶上一圈往外挑出的矮墙，底下一圈托石＝突堞）：塔身窄窗；
  //   矮墙那圈用几段旋转面拼（每段自己的法线，边角才利落）；托石一块块是真的模型
  function bastion(cx, cz, r, yb, yt, seg = 20, rot = 0, wy = yb + 2.5) {
    cylWall(cx, cz, r, yb, yt, { sty: 3, fh: 5.5, bw: 6, wy, wrap: true, rot }, seg);
    const [cw, cf] = stone0();
    const prof = [[r, yt - 0.4], [r + 0.45, yt - 0.35], [r + 0.45, yt + 0.82], [r + 0.56, yt + 0.9], [r + 0.48, yt + 1.12], [r - 0.4, yt + 1.12], [r - 0.36, yt], [0.01, yt]];   // 矮墙底面 → 外面 → 顶 → 里面 → 塔顶地面
    for (let k = 0; k + 1 < prof.length; k++) {
      addGeo(AW, new THREE.LatheGeometry([new THREE.Vector2(...prof[k]), new THREE.Vector2(...prof[k + 1])], seg), M(cx, 0, cz, rot), uvR(r), cw, cf);
    }
    const n = Math.max(8, Math.floor((2 * Math.PI * r) / 1.1));
    for (let k = 0; k < n; k++) {
      const t = ((k + 0.5) / n) * Math.PI * 2, [cw2, cf2] = stone0();
      addGeo(AW, corbelG, M(cx + (r + 0.22) * Math.sin(t), yt - 0.8, cz + (r + 0.22) * Math.cos(t), t), uvC(k * 1.37 + cx), cw2, cf2);
    }
  }
  // 突堞（照圣米歇尔山的湖边城墙）：墙顶外侧一道往外挑出 0.45 m 的矮墙（从墙顶下 0.9 m 到墙顶上 1.3 m），底下一排托石（每 1.1 m 一块）
  function machicolation(a, b, y, out, t, u0 = 0, J = null) {
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), ry = -Math.atan2(dz, dx), half = t / 2, rc = Math.atan2(out[0], out[1]);
    const [cw, cf] = stone0();
    // 矮墙断面（2026-12-22 精细版）：[离墙中线多远, 比墙顶高多少]；最上面一条压顶石两边挑出、上缘削斜
    const SEC = [[half - 0.02, -0.9], [half + 0.45, -0.85], [half + 0.45, 1.02], [half + 0.56, 1.1], [half + 0.48, 1.33], [half - 0.2, 1.33], [half - 0.16, 0]];
    const ux = dx / L, uz = dz / L, W = (u, i) => [a[0] + ux * u + out[0] * SEC[i][0], y + SEC[i][1], a[1] + uz * u + out[1] * SEC[i][0]], xe = (k, i) => (k ? L : 0) + (k ? 1 : -1) * (J ? J[k].ext(SEC[i][0]) : 0.6);
    for (let i = 0; i + 1 < SEC.length; i++) {
      const [t0, h0] = SEC[i], [t1, h1] = SEC[i + 1], up = Math.abs(h1 - h0) > Math.abs(t1 - t0), v0 = up ? y + h0 : t0, v1 = up ? y + h1 : t1;
      quad(AW, [W(xe(0, i), i), W(xe(1, i), i), W(xe(1, i + 1), i + 1), W(xe(0, i + 1), i + 1)], [[u0 + xe(0, i), v0], [u0 + xe(1, i), v0], [u0 + xe(1, i + 1), v1], [u0 + xe(0, i + 1), v1]], cw, cf, [out[0] * (h1 - h0), -(t1 - t0), out[1] * (h1 - h0)]);
    }
    for (const [k, sg] of [[0, -1], [1, 1]]) if (!(J && J[k].nb && Math.abs(J[k].nb.y1 - y) < 0.02)) for (let i = 0; i < 5; i++) { const q = [6, i, i + 1]; tri(AW, W(xe(k, q[0]), q[0]), W(xe(k, q[1]), q[1]), W(xe(k, q[2]), q[2]), ...q.map((e) => [SEC[e][0], y + SEC[e][1]]), cw, cf, [ux * sg, 0, uz * sg]); }   // endCap：矮墙两头也封
    const n = Math.max(1, Math.floor(L / 1.1));
    for (let k = 0; k < n; k++) {
      const f = (k + 0.5) / n, [cw2, cf2] = stone0();
      addGeo(AW, corbelG, M(a[0] + dx * f + out[0] * (half + 0.2), y - 1.3, a[1] + dz * f + out[1] * (half + 0.2), rc), uvC(k * 1.37 + u0), cw2, cf2);
    }
  }
  // 垛口：沿墙（a → b）每 2.2 m 一块；out＝朝外（单位向量）、off＝离墙中线多远
  function merlons(a, b, y, out, off = 0.85) {
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), n = Math.floor(L / 2.2), ry = -Math.atan2(dz, dx);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, [cw, cf] = stone0();
      addGeo(AW, new THREE.BoxGeometry(1.1, 1.3, 0.9), M(a[0] + dx * t + out[0] * off, y + 0.65, a[1] + dz * t + out[1] * off, ry), uvW, cw, cf);
      const c0 = nT();
      addGeo(AD, new THREE.BoxGeometry(1.3, 0.16, 1.1), M(a[0] + dx * t + out[0] * off, y + 1.38, a[1] + dz * t + out[1] * off, ry), uvW, ...stoneD());   // 压顶石（2026-12-20 做细）
      CNT.cap += nT() - c0;
    }
  }
  // 一段城墙（a → b，厚 t）：外面、里面、顶面；两头各多伸 0.6 m 接缝
  function wallSeg(a, b, y0, y1, t, out, u0 = 0, J = null) {
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
    const hx = out[0] * t / 2, hz = out[1] * t / 2, pid = (PID++) % 64, cw = [3, 4, 0, y1], cf = [0, pid, 5, 0], F0 = FOOT;
    const ex = (k, sg) => (J ? J[k].ext(sg * t / 2) : 0.6), C = (k, sg, y, m = 1) => { const g = (k ? 1 : -1) * ex(k, sg), P = k ? b : a; return [P[0] + ux * g + hx * sg * m, y, P[1] + uz * g + hz * sg * m]; };   // 四个角：k＝哪一头、sg＝外面 1 / 里面 -1
    FOOT = y0;
    for (const sg of [1, -1]) { const ua = u0 - ex(0, sg), ub = u0 + L + ex(1, sg); quad(AW, [C(0, sg, y0), C(1, sg, y0), C(1, sg, y1), C(0, sg, y1)], [[ua, y0], [ub, y0], [ub, y1], [ua, y1]], cw, cf, [out[0] * sg, 0, out[1] * sg]); }
    quad(AW, [C(0, 1, y1), C(1, 1, y1), C(1, -1, y1), C(0, -1, y1)], [[0, 0], [L, 0], [L, t], [0, t]], cw, cf, [0, 1, 0]);
    for (const [k, sg] of [[0, -1], [1, 1]]) {   // endCap：两头封板。隔壁一样高（或更高）就不用；只比隔壁高出来的那截才看得到
      const nb = J ? J[k].nb : null; if (nb && nb.y1 >= y1 - 0.01) continue;
      const lo = nb ? nb.y1 - 0.3 : y0, m = nb ? 1 : 1 - 0.024 / t, y2 = nb ? y1 : y1 - 0.012; quad(AW, [C(k, 1, lo, m), C(k, -1, lo, m), C(k, -1, y2, m), C(k, 1, y2, m)], [[0, lo], [t, lo], [t, y2], [0, y2]], cw, cf, [ux * sg, 0, uz * sg]);
    }
    FOOT = F0;
  }

  // ---------- 小零件（2026-12-20：学第 41 层，檐口、线脚、托石一块块真的做出来）----------
  //   小零件不占 PID（PID 决定夜里哪几扇窗亮；插进来的零件不占号，别的楼面照旧）
  const stoneD = () => [[3, 4, 0, 0], [0, 0, 5, 0]];
  // 小方块（六面）：A＝哪一份（AD 石头、AK 木头、AL 铅 / 铁）
  function dbox(x0, x1, y0, y1, z0, z1, A = AD) {
    const st = A === AD || A === AW, cw = st ? [3, 4, 0, y1] : null, cf = st ? [0, 0, 5, 0] : null;
    const V = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    for (const [a, b, c, d, out] of [[0, 1, 2, 3, [0, 0, -1]], [5, 4, 7, 6, [0, 0, 1]], [1, 5, 6, 2, [1, 0, 0]], [4, 0, 3, 7, [-1, 0, 0]], [3, 2, 6, 7, [0, 1, 0]], [4, 5, 1, 0, [0, -1, 0]]]) {
      const Q = [V[a], V[b], V[c], V[d]];
      quad(A, Q, Q.map((p) => (out[1] ? [p[0], p[2]] : [out[0] ? p[2] : p[0], p[1]])), cw, cf, out);
    }
  }
  // 贴着一面墙摆方块：axis 'x'＝墙面沿 x、在 z＝fixed；'z'＝墙面沿 z、在 x＝fixed；dir＝往哪边挑出（±1）；u＝沿墙、t＝离墙面
  const fbox = (axis, fixed, dir, u0, u1, t0, t1, y0, y1, A = AD) => {
    const p = fixed + dir * t0, q = fixed + dir * t1, w0 = Math.min(p, q), w1 = Math.max(p, q);
    if (axis === 'x') dbox(u0, u1, y0, y1, w0, w1, A); else dbox(w0, w1, y0, y1, u0, u1, A);
  };
  // 檐口托石（照圣米歇尔山的墙顶）：一条挑出 0.5 m 的石带（y 到 y + 0.45）+ 底下每 1.1 m 一块小托石
  function corbelTable(axis, fixed, dir, a0, a1, y) {
    const t0 = nT();
    fbox(axis, fixed, dir, a0 - 0.25, a1 + 0.25, -0.05, 0.5, y, y + 0.45);
    const n = Math.max(1, Math.round((a1 - a0) / 1.1));
    for (let k = 0; k < n; k++) { const u = a0 + ((k + 0.5) * (a1 - a0)) / n; fbox(axis, fixed, dir, u - 0.16, u + 0.16, -0.05, 0.4, y - 0.55, y); }
    CNT.corbel += nT() - t0;
  }
  // 横线脚：挑出 0.28 m 的一条石带
  function band(axis, fixed, dir, a0, a1, y, h) { const t0 = nT(); fbox(axis, fixed, dir, a0 - 0.1, a1 + 0.1, -0.05, 0.28, y, y + h); CNT.band += nT() - t0; }
  // 斜坡顶：前缘 (z＝zA, y) 斜着往后上到 (z＝zB, y + h)（zA < zB）
  function wedge(x0, x1, zA, zB, y, h) {
    const cw = [3, 4, 0, y + h], cf = [0, 0, 5, 0];
    quad(AD, [[x0, y, zA], [x1, y, zA], [x1, y + h, zB], [x0, y + h, zB]], [[x0, y], [x1, y], [x1, y + h], [x0, y + h]], cw, cf, [0, 1, -1]);
    tri(AD, [x0, y, zA], [x0, y + h, zB], [x0, y, zB], [zA, y], [zB, y + h], [zB, y], cw, cf, [-1, 0, 0]);
    tri(AD, [x1, y, zA], [x1, y + h, zB], [x1, y, zB], [zA, y], [zB, y + h], [zB, y], cw, cf, [1, 0, 0]);
  }
  // 扶壁往上一段段收（照圣米歇尔山奇迹楼的扶壁）：朝 -z 的扶壁（墙面 z＝zw、半宽 hw），stages＝[[y0, y1, 厚], ...]（由下往上越来越薄），
  //   core＝原本那根扶壁的厚；每段顶上一道斜坡收到上面那段
  function setoffs(bx, hw, zw, stages, core) {
    const t0 = nT(), F0 = FOOT;
    FOOT = stages[0][0];
    for (let i = 0; i < stages.length; i++) {
      const [y0, y1, d] = stages[i], dn = i + 1 < stages.length ? stages[i + 1][2] : core;
      dbox(bx - hw - 0.08, bx + hw + 0.08, y0, y1, zw - d, zw - core);
      wedge(bx - hw - 0.08, bx + hw + 0.08, zw - d, zw - dn, y1, (d - dn) * 1.2);
    }
    FOOT = F0;
    CNT.setoff += nT() - t0;
  }
  // 滴水兽：从 (x, z) 朝 (dx, dz) 伸出去一只（身体 + 头）
  function gargoyle(x, z, y, dx, dz) {
    const ry = Math.atan2(dx, dz), [cw, cf] = stoneD(), t0 = nT();
    addGeo(AD, new THREE.BoxGeometry(0.42, 0.42, 1.5), M(x + dx * 0.75, y, z + dz * 0.75, ry), uvW, cw, cf);
    addGeo(AD, new THREE.BoxGeometry(0.55, 0.6, 0.55), M(x + dx * 1.55, y + 0.05, z + dz * 1.55, ry), uvW, cw, cf);
    CNT.gargoyle += nT() - t0;
  }

  // ---------- 真实感的零件（2026-12-20）----------
  // 一条斜放的压顶石：从 p0 到 p1（城堡座标），宽 0.8（沿 aAx）、厚 0.42，坐在那条斜线上面
  const cpX = new THREE.Vector3(), cpY = new THREE.Vector3(), cpZ = new THREE.Vector3(), cpM = new THREE.Matrix4();
  function copingStone(p0, p1, aAx) {
    cpX.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    const L = cpX.length(); cpX.normalize();
    cpZ.set(aAx[0], aAx[1], aAx[2]); cpY.crossVectors(cpZ, cpX);
    if (cpY.y < 0) { cpZ.negate(); cpY.negate(); }
    cpM.makeBasis(cpX, cpY, cpZ).setPosition((p0[0] + p1[0]) / 2 + cpY.x * 0.18, (p0[1] + p1[1]) / 2 + cpY.y * 0.18, (p0[2] + p1[2]) / 2 + cpY.z * 0.18);
    addGeo(AD, new THREE.BoxGeometry(L + 0.2, 0.42, 0.8), cpM, uvW, ...stoneD());
  }
  // 墙脚斜裙（照真的城堡：墙脚往外斜出去一圈，楼像从地里长出来，不是盒子放在地上）：pts＝沿墙脚的折线 [x, z]、cen＝楼中心（往外推的方向），
  //   从 y0 起、高 h、往外 w；转角两段接成一条斜脊（不留缺口）；两头开口用三角形封起来；顶上一道挑出的压顶
  function skirt(pts, cen, y0, h, w) {
    const t0 = nT(), F0 = FOOT, yt = y0 + h, cw = [3, 4, 0, yt], cf = [0, 0, 5, 0], nr = [];
    FOOT = y0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az);
      let n = [(bz - az) / L, -(bx - ax) / L];
      if (n[0] * ((ax + bx) / 2 - cen[0]) + n[1] * ((az + bz) / 2 - cen[1]) < 0) n = [-n[0], -n[1]];
      nr.push(n);
    }
    const off = pts.map((p, i) => {
      const n1 = nr[Math.max(0, i - 1)], n2 = nr[Math.min(nr.length - 1, i)], k = 1 + n1[0] * n2[0] + n1[1] * n2[1];
      return [p[0] + (w * (n1[0] + n2[0])) / k, p[1] + (w * (n1[1] + n2[1])) / k];
    });
    let u = 0;
    for (let i = 0; i < nr.length; i++) {
      const a = pts[i], b = pts[i + 1], oa = off[i], ob = off[i + 1], n = nr[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      quad(AD, [[oa[0], y0, oa[1]], [ob[0], y0, ob[1]], [b[0], yt, b[1]], [a[0], yt, a[1]]], [[u - w, y0], [u + L + w, y0], [u + L, yt], [u, yt]], cw, cf, [n[0], w / h, n[1]]);
      addGeo(AD, new THREE.BoxGeometry(L + 0.3, 0.2, 0.34), M((a[0] + b[0]) / 2 + n[0] * 0.07, yt + 0.06, (a[1] + b[1]) / 2 + n[1] * 0.07, -Math.atan2(b[1] - a[1], b[0] - a[0])), uvW, cw, cf);
      u += L;
    }
    const e0 = pts[0], e1 = pts[pts.length - 1], o0 = off[0], o1 = off[off.length - 1], q0 = pts[1], q1 = pts[pts.length - 2];
    tri(AD, [e0[0], y0, e0[1]], [o0[0], y0, o0[1]], [e0[0], yt, e0[1]], [0, y0], [w, y0], [0, yt], cw, cf, [e0[0] - q0[0], 0, e0[1] - q0[1]]);
    tri(AD, [e1[0], y0, e1[1]], [o1[0], y0, o1[1]], [e1[0], yt, e1[1]], [0, y0], [w, y0], [0, yt], cw, cf, [e1[0] - q1[0], 0, e1[1] - q1[1]]);
    FOOT = F0;
    CNT.talus += nT() - t0;
  }
  // 圆塔（或半圆后殿）墙脚：一圈往外斜的喇叭口（截头圆锥）+ 压顶环
  function batterRing(cx, cz, r, y0, h, w, seg = 20, th0 = 0, thL = Math.PI * 2, rot = null) {
    const t0 = nT(), F0 = FOOT, cw = [3, 4, 0, y0 + h], cf = [0, 0, 5, 0];
    FOOT = y0;
    addGeo(AD, new THREE.CylinderGeometry(r, r + w, h, seg, 1, true, th0, thL), M(cx, y0 + h / 2, cz, rot || 0), rot === null ? uvA(r + w / 2, thL) : uvR(r), cw, cf);
    addGeo(AD, new THREE.CylinderGeometry(r + 0.14, r + 0.14, 0.2, seg, 1, thL < 6.28, th0, thL), M(cx, y0 + h + 0.06, cz, rot || 0), rot === null ? uvA(r, thL) : uvR(r), cw, cf);
    FOOT = F0;
    CNT.batter += nT() - t0;
  }
  // 烟囱盖：一块挑出的盖板 + 一层小一点的 + 两个烟囱帽（陶，借木头那份的颜色）
  function chimneyCap(cx, cz, hx, hz, y) {
    const t0 = nT();
    dbox(cx - hx - 0.14, cx + hx + 0.14, y, y + 0.2, cz - hz - 0.14, cz + hz + 0.14);
    dbox(cx - hx + 0.12, cx + hx - 0.12, y + 0.2, y + 0.42, cz - hz + 0.12, cz + hz - 0.12);
    for (const sx of [-0.38, 0.38]) addGeo(AK, new THREE.CylinderGeometry(0.15, 0.18, 0.55, 8, 1, false), M(cx + sx * hx * 1.2, y + 0.69, cz));
    CNT.chimney += nT() - t0;
  }
  // 屋顶老虎窗（大片石板屋顶中间开几扇，屋顶不再是一整块平板；一公里外也看得到一个个小山头）：
  //   坐在「朝 -z、从 zf（墙面）往 +z 升高」的屋面上（y＝top + (z − zf)·k）；石墙正面开一扇尖拱窗（样式 2，夜里会亮、跟着色器同一套）、两边三角侧墙、小两坡石板顶 + 屋脊铅条
  const DORM = [];
  function dormer(xd, zf, top, k) {
    const nT2 = () => nT() + (AW.p.length + AR.p.length) / 9;   // 老虎窗大部分在墙、屋顶那两份，一起数
    const t0 = nT2(), pid = (PID++) % 64, hw = 1.1, zd = zf + 1.1, ys = top + 1.1 * k, yw = ys + 2.9, yr = yw + 1.25, F0 = FOOT;
    const zAt = (y) => zf + (y - top) / k;   // 主屋面上这个高度在哪个 z
    FOOT = ys;
    quad(AW, [[xd - hw, ys - 0.4, zd], [xd + hw, ys - 0.4, zd], [xd + hw, yw, zd], [xd - hw, yw, zd]], [[-hw, ys - 0.4], [hw, ys - 0.4], [hw, yw], [-hw, yw]], [2.2, 1.2, 2, yw], [2.5, pid, 0, ys + 0.12], [0, 0, -1]);
    FACES.push({ sty: 2, bw: 2.2, fh: 1.2, H: yw, hw: 2.5, pid, fk: 0, y0: ys + 0.12, vmin: ys, out: [0, 0, -1], at: (u, v) => [xd + u, v, zd] });
    FOOT = -1e4;
    tri(AW, [xd - hw, yw, zd], [xd + hw, yw, zd], [xd, yr - 0.1, zd], [-hw, yw], [hw, yw], [0, yr - 0.1], [3, 4, 0, yr], [0, pid, 0, 0], [0, 0, -1]);
    const zW = zAt(yw);
    for (const sg of [-1, 1]) tri(AW, [xd + sg * hw, ys - 0.4, zd], [xd + sg * hw, yw, zd], [xd + sg * hw, yw, zW], [zd, ys - 0.4], [zd, yw], [zW, yw], [3, 4, 0, yw], [0, pid, 0, 0], [sg, 0, 0]);
    const ov = 0.25, ye = yw - 0.12, zE = zAt(ye), zR = zAt(yr), zF0 = zd - ov, slv = Math.hypot(hw + ov, yr - ye);
    for (const sg of [-1, 1]) {
      const xe = xd + sg * (hw + ov);
      quad(AR, [[xd, yr, zF0], [xd, yr, zR], [xe, ye, zE], [xe, ye, zF0]], [[zF0, 0], [zR, 0], [zE, slv], [zF0, slv]], null, null, [sg * (yr - ye), hw + ov, 0]);
    }
    dbox(xd - 0.14, xd + 0.14, yr - 0.08, yr + 0.12, zF0, zR, AL);
    FOOT = F0;
    CNT.dormer += nT2() - t0;
  }

  // ---------- 生活感（2026-12-20：学第 41 层，到处有花、树、旗子、灯）----------
  const DC = { p: [], n: [], c: [] }, CL = { p: [], n: [], uv: [] };   // 顶点色那份、布那份
  const FLAGS = [], BANNERS = [], LANTERNS = [];   // 盖完主体以后才做（尖顶圆塔顶、奇迹楼正面、前庭城墙）
  const tmpC = new THREE.Color(), dq = new THREE.Quaternion(), dvp = new THREE.Vector3(), dvs = new THREE.Vector3(), dmx = new THREE.Matrix4();
  // 加一块顶点色的几何：hex 颜色，jit＝深浅随机差多少
  function deco(geo, m4, hex, jit = 0, nrm = null) {   // nrm：给了就每个顶点都用这个法线（爬藤叶子整片照墙面的光）
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    const Pg = g.attributes.position, Ng = g.attributes.normal;
    nm.getNormalMatrix(m4);
    const order = m4.determinant() < 0 ? [0, 2, 1] : [0, 1, 2];
    tmpC.set(hex);
    // 深浅随机按比例变（±jit）：以前用 offsetHSL 在线性亮度上加减，深绿（线性亮度才 0.05）一减就到 0，叶子变全黑
    if (jit) tmpC.multiplyScalar(1 + (fHash(DC.p.length % 9973, 7, 0, 3) - 0.5) * 2 * jit);
    for (let i = 0; i < Pg.count; i += 3) for (const k of order) {
      const j = i + k;
      pv.fromBufferAttribute(Pg, j); qv.copy(pv).applyMatrix4(m4);
      if (nrm) nv.set(nrm[0], nrm[1], nrm[2]); else nv.fromBufferAttribute(Ng, j).applyMatrix3(nm).normalize();
      DC.p.push(qv.x, qv.y, qv.z); DC.n.push(nv.x, nv.y, nv.z); DC.c.push(tmpC.r, tmpC.g, tmpC.b);
    }
  }
  const decoBox = (x0, x1, y0, y1, z0, z1, hex, jit = 0) => deco(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), M((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), hex, jit);
  // 布：几何自己的 uv（花样在 clothTex 的哪一条）
  function cloth(geo, m4) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.computeVertexNormals();
    const Pg = g.attributes.position, Ng = g.attributes.normal, Ug = g.attributes.uv;
    nm.getNormalMatrix(m4);
    for (let i = 0; i < Pg.count; i++) {
      pv.fromBufferAttribute(Pg, i); qv.copy(pv).applyMatrix4(m4); nv.fromBufferAttribute(Ng, i).applyMatrix3(nm).normalize();
      CL.p.push(qv.x, qv.y, qv.z); CL.n.push(nv.x, nv.y, nv.z); CL.uv.push(Ug.getX(i), Ug.getY(i));
    }
  }
  const LEAF = new THREE.OctahedronGeometry(1, 0), BLOB = new THREE.IcosahedronGeometry(1, 1), BUD = new THREE.IcosahedronGeometry(1, 0);
  const IVY = ['#3B6A2E', '#4C7D36', '#2E5526', '#5A8A3C', '#6E7F2E'];
  // 爬藤：从墙脚（y0）往上爬的几条藤，一路长叶子（压扁的八面体贴着墙）；axis 'x'＝墙沿 x、在 z＝fixed；'z'＝墙沿 z、在 x＝fixed；dir＝墙面朝哪边
  const IVYAL = { s: 0, c: 0 };
  function ivy(axis, fixed, dir, uc, y0, w, h, seed) {
    const t0 = DC.p.length, strands = Math.max(3, Math.round(w * 1.4));
    for (let sI = 0; sI < strands; sI++) {
      let u = uc + (fHash(seed, sI, 0, 1) - 0.5) * w, y = y0;
      const hs = h * (0.45 + 0.55 * fHash(seed, sI, 0, 2));
      for (let k = 0; y < y0 + hs && k < 80; k++) {
        const r1 = fHash(seed, sI, k, 3), r2 = fHash(seed, sI, k, 4), r3 = fHash(seed, sI, k, 5);
        u += (r1 - 0.5) * 0.35;
        for (const side of r3 > 0.5 ? [0, 1] : [0]) {
          const uu = u + (side ? (r2 - 0.5) * 0.7 : 0), sz = 0.3 + 0.28 * (side ? r3 : r2), off = 0.05 + 0.13 * r3;
          dq.setFromAxisAngle(axis === 'x' ? dvp.set(0, 0, 1) : dvp.set(1, 0, 0), (r2 - 0.5) * 1.4 + side);
          if (axis === 'x') dmx.compose(dvp.set(uu, y, fixed + dir * off), dq, dvs.set(sz, sz * 0.85, sz * 0.08));
          else dmx.compose(dvp.set(fixed + dir * off, y, uu), dq, dvs.set(sz * 0.08, sz * 0.85, sz));
          // 法线朝墙外、每片歪一点点：整片叶子跟墙一起受光（以前用八面体自己的法线，一片片亮暗分明像绿水晶）
          const tu = (r2 - 0.5) * 0.6, tv = (r1 - 0.5) * 0.5, nn = axis === 'x' ? [tu, tv, dir] : [dir, tv, tu], nl = Math.hypot(nn[0], nn[1], nn[2]);
          deco(LEAF, dmx, IVY[Math.floor(r1 * 97 + side * 3) % IVY.length], 0.16, [nn[0] / nl, nn[1] / nl, nn[2] / nl]);
        }
        y += 0.26 + 0.12 * r1;
      }
    }
    CNT.ivy += (DC.p.length - t0) / 9;
    for (let i = t0; i < DC.n.length; i += 3) { IVYAL.s += dir * (axis === 'x' ? DC.n[i + 2] : DC.n[i]); IVYAL.c++; }
  }
  // 树（照第 41 层的圆冠树：树干 + 几团叶子）种在一圈石头花台里
  function tree(x, z, y0, seed) {
    addGeo(AD, new THREE.CylinderGeometry(1.25, 1.35, 0.55, 12, 1, false), M(x, y0 + 0.27, z), uvW, ...stoneD());
    deco(new THREE.CylinderGeometry(0.2, 0.28, 3.6, 7), M(x, y0 + 1.8, z), '#5B4330');
    for (let k = 0; k < 7; k++) {
      const a = k * 2.4 + seed, r = k === 0 ? 0 : 1.1 + 0.5 * fHash(seed, k, 0, 7), sc = k === 0 ? 2.0 : 1.3 + 0.4 * fHash(seed, k, 0, 8);
      deco(BLOB, M(x + Math.cos(a) * r, y0 + 4.9 + (k === 0 ? 0.7 : (fHash(seed, k, 0, 9) - 0.3) * 1.5), z + Math.sin(a) * r, a, sc), ['#4E7A3A', '#5E8C42', '#3F6A31'][k % 3], 0.12);
    }
    CNT.tree++;
  }
  // 贴在有窗那面（FACES 的一面）摆一块顶点色方块：u 沿墙（以面中间为 0）、y 高度、t 离墙面（往外）
  function faceBox(F, u0, u1, y0, y1, t0, t1, hex, jit = 0) {
    const a = F.at(u0, y0), b = F.at(u1, y1), o = F.out;
    const ax = a[0] + o[0] * t0, az = a[2] + o[2] * t0, bx = b[0] + o[0] * t1, bz = b[2] + o[2] * t1;
    decoBox(Math.min(ax, bx), Math.max(ax, bx), y0, y1, Math.min(az, bz), Math.max(az, bz), hex, jit);
  }
  const SHUT = ['#3E5C76', '#4F6B4A', '#6E3B2E'], FLOW = ['#E86A92', '#C8323C', '#F4EFE6', '#E8C34A', '#9A62C2'];
  // 壁灯：墙面那点 (x, z)、往外 (ox, oz)；铁架、金色灯罩（夜里亮，跟大门那两盏一样）
  function wallLantern(x, y, z, ox, oz) {
    addGeo(AL, new THREE.BoxGeometry(0.06, 0.06, 0.55), M(x + ox * 0.27, y + 0.55, z + oz * 0.27, Math.atan2(ox, oz)));
    addGeo(AG, new THREE.CylinderGeometry(0.17, 0.13, 0.46, 6, 1, false), M(x + ox * 0.52, y, z + oz * 0.52));
    addGeo(AL, new THREE.ConeGeometry(0.24, 0.3, 6, 1), M(x + ox * 0.52, y + 0.38, z + oz * 0.52));
    const [wx, wz] = toW(x + ox * 0.52, z + oz * 0.52);
    NIGHT.halos.push([wx, y, wz, 2.2, LAMP_WARM, { k: 'glow' }]);
    CNT.lantern++;
  }
  // 长挂旗：挂在朝 -z 的墙前面（墙面 z＝zw），上缘 yTop、宽 w、长 h；col＝哪一种花样（0 蓝、1 红、2 白）；下摆燕尾
  function banner(cx, zw, yTop, w, h, col) {
    const g = new THREE.PlaneGeometry(w, h, 2, 8), pa = g.attributes.position, ua = g.attributes.uv;
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i), y = pa.getY(i), t = (h / 2 - y) / h;
      pa.setXYZ(i, x, t > 0.99 && Math.abs(x) < 0.01 ? y + h * 0.1 : y, Math.sin(t * 3 + cx) * 0.05 * t);
      ua.setX(i, (col + 0.02 + ua.getX(i) * 0.96) * 0.25);
    }
    cloth(g, M(cx, yTop - h / 2, zw - 0.16, Math.PI));
    dbox(cx - w / 2 - 0.12, cx + w / 2 + 0.12, yTop - 0.04, yTop + 0.05, zw - 0.2, zw - 0.12, AL);
    for (const sg of [-1, 1]) dbox(cx + sg * (w / 2 + 0.06) - 0.03, cx + sg * (w / 2 + 0.06) + 0.03, yTop - 0.04, yTop + 0.04, zw - 0.2, zw, AL);
    CNT.banner++;
  }
  // 三角旗：旗杆顶在 (x, y, z)，旗往 +x 飘（城堡座标，全部同一个风向）
  function pennant(x, y, z) {
    addGeo(AL, new THREE.CylinderGeometry(0.035, 0.045, 2.5, 5, 1, false), M(x, y + 1.25, z));
    const L = 2.2, H = 0.85, g = new THREE.PlaneGeometry(L, H, 8, 2), pa = g.attributes.position, ua = g.attributes.uv;
    for (let i = 0; i < pa.count; i++) {
      const x0 = pa.getX(i) + L / 2, y0 = pa.getY(i) - H / 2;   // x 0..L（0＝旗杆）、y −H..0（0＝上缘）
      pa.setXYZ(i, x0, y0 * (1 - 0.85 * (x0 / L)), 0);
      ua.setXY(i, 0.75 + 0.25 * (0.02 + 0.96 * (x0 / L)), 1 + y0 / H);
    }
    cloth(g, M(x + 0.05, y + 2.45, z));
    CNT.flag++;
  }

  // 2026-12-23：城堡本体换成 abbey.js（照真平面图盖的圣米歇尔山修道院），这里只剩湖边城墙、塔楼、城门；同一种石头、同一组窗灯开关
  const rose = null, SPIRE_B = 0, SPIRE_H = 0, footFrac = 1;

  // ---------- 合并成几份（一份一次绘制）----------
  let WN = 0;   // 城墙第几段（很远版认名字，lowidx.js）
  function finish(A, mat, extra, parent = G, shadow = true) {
    if (!A.p.length) return 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(A.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(A.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(A.uv, 2));
    if (extra) {
      g.setAttribute('aCU', new THREE.Float32BufferAttribute(A.uv, 2));
      g.setAttribute('aCW', new THREE.Float32BufferAttribute(A.cw, 4));
      g.setAttribute('aCF', new THREE.Float32BufferAttribute(A.cf, 4));
      g.setAttribute('aCG', new THREE.Float32BufferAttribute(A.cg, 1));
    }
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.receiveShadow = true; parent.add(m); if (o.cut && parent !== G && mat === wallMat) { m.name = 'castle-w' + (WN += 1); o.cut(m); }   // 城墙：座标就是世界座标，可以照小格挑
    const nt = A.p.length / 9; for (const k of ['p', 'n', 'uv', 'cw', 'cf', 'cg']) if (A[k]) A[k] = []; return nt;
  }
  const tris = finish(AW, wallMat, true) + finish(AB, o.flat ? o.flat(baseMat) : baseMat) + finish(AR, roofMat) + finish(AL, leadMat) + finish(AG, goldMat);
  const detailTris = finish(AD, wallMat, true, G, false) + finish(AK, woodMat, false, G, false);   // 小零件（2026-12-20 做细）
  let decoTris = 0;   // 生活感那两份（2026-12-20）
  if (DC.p.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(DC.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(DC.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(DC.c, 3));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, decoMat); m.receiveShadow = true; G.add(m);
    decoTris += DC.p.length / 9;
  }
  if (CL.p.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(CL.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(CL.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(CL.uv, 2));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, clothMat); m.receiveShadow = true;
    m.onBeforeRender = () => { UC.uCTime.value = worldNow() / 1000; };   // 旗子飘
    G.add(m);
    decoTris += CL.p.length / 9;
  }

  // ---------- 湖边城墙、塔楼、城门、水门（2026-12-20）----------
  //   照圣米歇尔山的城墙：高石墙 + 顶上突堞（挑出的矮墙 + 托石，朝湖那边）、湖边的塔矮胖平顶同样突堞；城门、水门两边的塔照旧尖顶；
  //   跟城堡同一种石头（石缝、风化）；世界座标（不跟城堡那组转），另外合并成一份
  let rampTris = 0;
  if (o.ramparts) {
    const RP = o.ramparts, RG = new THREE.Group();
    scene.add(RG);
    AR = acc(); AL = AR;   // 塔尖那几颗铅球并进石板屋顶，少一次绘制
    // 2026-12-22 分 4 段（以前整圈一个网格，从来不会被裁掉，站在主街上也在画看不到的那半圈）；小零件跟墙同一种材质，并进同一份
    const NS = 4, SEC = Array.from({ length: NS }, () => acc()), use = (k) => { AW = AD = SEC[Math.min(NS - 1, Math.max(0, k))]; };
    const secAt = (x, z) => { let b = 0, bd = 1e18; RP.wall.forEach((s, i) => { const d = (s.a[0] - x) ** 2 + (s.a[1] - z) ** 2; if (d < bd) { bd = d; b = i; } }); return Math.floor((b / RP.wall.length) * NS); };
    let run = 0;
    const WL = RP.wall.map(({ a, b, top, out: o2 }) => {   // RP.wall 可以自己带墙顶高（top）、朝哪边（out）：两头拐进山里的那两段
      const ys = [RP.ground(a[0], a[1]), RP.ground(b[0], b[1]), RP.ground((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let out = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L];   // 垂直于墙，朝岛外面
      if (out[0] * ((a[0] + b[0]) / 2 - RP.IC.x) + out[1] * ((a[1] + b[1]) / 2 - RP.IC.z) < 0) out = [-out[0], -out[1]];
      return { a, b, L, u: [(b[0] - a[0]) / L, (b[1] - a[1]) / L], out: o2 || out, y0: Math.min(...ys, 0) - 2, y1: top ?? Math.max(...ys) + 9 };   // 每段从水下 / 地下（最低那点 − 2 m）盖到最高那点 + 9 m（跟以前一样高）
    });
    // 接头：外面、里面各自刚好碰到隔壁的面。ext(s)＝离墙中线 s 米（往外为正）的那条边，这一头要多伸几米（负＝缩短）；没有隔壁（塔、城门）就多伸 0.6 米
    const miterExt = (i, end) => {
      const w = WL[i], P = end ? w.b : w.a, d = end ? w.u : [-w.u[0], -w.u[1]], X = (p, q) => p[0] * q[1] - p[1] * q[0];
      for (let j = 0; j < WL.length; j++) for (const e2 of [0, 1]) {
        const v = WL[j], Q = e2 ? v.b : v.a; if (j === i || Math.hypot(Q[0] - P[0], Q[1] - P[1]) > 0.06) continue;
        const e = e2 ? [-v.u[0], -v.u[1]] : v.u, D = X(d, e); if (X(d, w.out) * X(e, v.out) < 0) break;   // e＝从接头往隔壁那段走
        return { nb: v, ext: (s) => (Math.abs(D) < 2e-3 ? 0 : Math.max(-2.6, Math.min(2.6, (s * X([v.out[0] - w.out[0], v.out[1] - w.out[1]], e)) / D))) };
      }
      return { nb: null, ext: () => 0.6 };
    };
    for (const [wi, w] of WL.entries()) {
      use(Math.floor((wi / RP.wall.length) * NS)); const J = [miterExt(wi, 0), miterExt(wi, 1)];
      wallSeg(w.a, w.b, w.y0, w.y1, 3.2, w.out, run, J); run += w.L;
      machicolation(w.a, w.b, w.y1, w.out, 3.2, run - w.L, J);   // 城墙近景：一圈挑出的矮墙 + 托石（不是一齿一齿的垛口）
    }
    for (const t of RP.towers) {
      use(secAt(t.x, t.z));
      const g = Math.max(0, RP.ground(t.x, t.z));
      let lo = g; for (let i = 0; i < 16; i++) lo = Math.min(lo, RP.ground(t.x + Math.cos(i * 0.3927) * (t.r + 1), t.z + Math.sin(i * 0.3927) * (t.r + 1)));
      const yb = Math.min(g - 3, lo - 1.5), yf = g - lo > 1.6 ? Math.max(lo, -0.4) - 0.6 : g - 0.6;   // 斜坡上的塔：塔身、喇叭口都做到下坡那边的地面
      const near = (L, f) => L.reduce((m, e) => { const [x, z] = f(e), d = Math.hypot(x - t.x, z - t.z); return d < m[0] ? [d, x, z] : m; }, [1e9, 0, 0]), nw = t.gate ? near(RP.gates, (e) => [e.x, e.z]) : near(RP.wall, (e) => [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2]), rot = Math.atan2(nw[1] - t.x, nw[2] - t.z), wy = yf + 2.1;
      batterRing(t.x, t.z, t.r, yf, 3.2, 1.0, 20, 0, Math.PI * 2, rot);   // 塔脚喇叭口（2026-12-20 真实感）
      if (t.gate) turret(t.x, t.z, t.r, yb, g + t.h, t.r * 1.6, 0, 20, rot, wy);   // 城门、水门两边：尖顶
      else bastion(t.x, t.z, t.r, yb, g + t.h, 20, rot, wy);                    // 湖边：平顶带城齿
    }
    RP.gates.slice(0, 2).forEach((gt, i) => { GTU.uGtP.value[i].set(gt.x, gt.z, Math.cos(gt.ry || 0), Math.sin(gt.ry || 0)); GTU.uGtS.value[i].set(gt.args[2] / 2 + 1.1, gt.args[6] / 2, gt.y); });
    for (const gt of RP.gates) { use(secAt(gt.x, gt.z)); const [cw, cf] = stone0(), F0 = FOOT; FOOT = gt.y; addGeo(AW, archPanel(...gt.args), M(gt.x, gt.y, gt.z, gt.ry || 0), uvW, cw, cf); FOOT = F0; }
    rampTris = SEC.reduce((n, A) => n + finish(A, wallMat, true, RG), 0) + finish(AR, roofMat, false, RG);
  }

  // ---------- 夜晚：亮着的窗的光点（远处接手；跟着色器同一套随机数：fHash(开间 + 512, 第几层, 面的编号 / 64, 哪一面) < 0.25）----------
  //   交给 map.js 跟民房的远处窗灯一起画（一样 0.12~0.3 米/像素交接）
  const wins = [], MERV = { slots: 0, grid: 0 };
  const lit = (bi, fl, F) => fHash(bi + 512, fl, Math.fround(F.pid / 64), F.fk) < LIT_NIGHT;
  for (const F of FACES) {
    const win = [];
    if (F.sty === 1 || F.sty === 7) {
      for (let bi = -40; bi <= 40; bi++) {
        const xc = bi * F.bw;
        if (!(Math.abs(xc) < F.hw - 1.6) || ((bi % 3) + 3) % 3 === 0) continue;
        for (let fl = 0; F.y0 + fl * F.fh + 3.7 < F.H - 2.4; fl++) win.push([bi, fl, xc, F.y0 + fl * F.fh + 2.5]);
      }
    } else if (F.sty === 2) {
      if (F.cyl) for (let bi = 0; bi < F.cols; bi++) win.push([bi, 0, (bi + 0.5) * F.bw, F.y0 + F.fh * 0.6]);
      else for (let bi = -40; bi <= 40; bi++) { const xc = bi * F.bw; if (Math.abs(xc) < F.hw - 2.0) win.push([bi, 0, xc, F.y0 + F.fh * 0.6]); }
    } else if (F.sty === 8) {   // 奇迹楼：最上面一层高大尖拱窗（层号记 99）；下面每间只有上面 kT 层（2~4 层）开小尖拱窗，射箭窄缝不亮灯——跟着色器一样
      const zt = F.H - 14;
      let nF = 0;
      while (F.y0 + nF * F.fh + 3.7 < zt - 1.0) nF++;
      for (let bi = -40; bi <= 40; bi++) {
        const xc = bi * F.bw;
        if (!(Math.abs(xc) < F.hw - 1.6) || ((bi % 3) + 3) % 3 === 0) continue;
        const kT = 2 + Math.floor(fHash(bi + 700, 0, Math.fround(F.pid / 64), 31) * 3);
        for (let fl = Math.max(0, nF - kT); fl < nF; fl++) win.push([bi, fl, xc, F.y0 + fl * F.fh + 2.4]);
        MERV.grid += nF;
        win.push([bi, 99, xc, zt + 6.5]);
      }
      MERV.slots += win.filter((w) => w[1] !== 99).length;   // 数真的排进去的（不另外算），JS 这边排错检查才抓得到
    } else if (F.sty === 5) {
      for (let bi = -40; bi <= 40; bi++) { const xc = bi * F.bw; if (Math.abs(xc) < F.hw - 1.6 && ((bi % 2) + 2) % 2 === 1) win.push([bi, 1, xc, F.y0 + 13.5]); }
    }
    for (const [bi, fl, u, v] of win) {
      if (v < F.vmin || !lit(bi, fl, F)) continue;
      const p = F.at(u, v), oo = F.out || [0, 0, 0], [wx, wz] = toW(p[0] + oo[0] * 0.3, p[2] + oo[2] * 0.3);
      wins.push([wx, p[1], wz, 1.4, '#FFC27A']);
    }
  }
  if (rose) wins.push(rose);

  return {
    ready,
    textures: [...Object.values(T), clothTex],
    wins, U, goldMat,   // U、goldMat：慢慢换时间时 map.js 要照比例调
    setTime(name) {
      U.uCLit.value = name === 'night' ? LIT_NIGHT : name === 'dusk' ? LIT_DUSK : 0;
      U.uCLitFar.value = U.uCLit.value * (name === 'night' ? 0.03 : 0.12);   // 跟民房同一个算法
      U.uCFlood.value = name === 'night' ? 1 : 0;   // 墙面打灯只有夜晚开
      U.uGLamp.value = name === 'dusk' ? 0.42 : 0;   // 大门门洞里那盏灯：黄昏先点起来（夜里跟着上面的打灯一起亮）；修道院和地面的着色器用
      goldMat.emissiveIntensity = name === 'night' ? 1.8 : 0.6;
    },
    probe: () => ({ tris, detailTris, rampTris, cnt: { ...CNT }, roofPat: !!roofMat.userData.pattern, leadPat: !!leadMat.userData.pattern,
      real: !!wallMat.userData.real, roofW: !!roofMat.userData.weather, footFrac, dormers: DORM.length, decoTris, clothWave: !!clothMat.userData.wave,
      mervNF: FACES.filter((F) => F.sty === 8).map((F) => (F.H - 14 - 4.7 - F.y0) / F.fh), merv: MERV, ivyAlign: IVYAL.c ? IVYAL.s / IVYAL.c : 0,
      decoInScene: G.children.filter((o) => o.material === decoMat || o.material === clothMat).length,   // 顶点色 / 布那两份真的加进场景（要 2）
      winsPos: wins.map((w) => [w[0], w[1], w[2]]),   // 亮窗位置（跟着色器画的亮窗对不对得上）
      decoMin: (() => { let mn = 9; for (let i = 0; i < DC.c.length; i += 3) mn = Math.min(mn, DC.c[i] + DC.c[i + 1] + DC.c[i + 2]); return DC.c.length ? mn : 0; })(),   // 最暗的顶点色（全黑＝深浅随机算坏了）
      cgOk: G.children.every((m) => !m.geometry || !m.geometry.attributes.aCF || (m.geometry.attributes.aCG && m.geometry.attributes.aCG.count === m.geometry.attributes.position.count)), faces: FACES.length, wins: wins.length, parts: PID, meshes: G.children.length, spireTop: SPIRE_B + SPIRE_H + 3.8,
      tex: Object.fromEntries(Object.entries(T).map(([k, t]) => [k, !!(t.image && t.image.width)])) }),
  };
}
