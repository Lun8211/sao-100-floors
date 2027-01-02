// 第 61 层 房子的真零件（2026-12-19 第 2 段「整城做细」；2026-12-20 白天近看重做时从 map.js 搬出来，对照第 41 层）
// 全城一千八百多栋都搭模型的话约 30 万个零件，手机一定卡 → 分几级，只在镜头附近搭：
//   近（房子中心离镜头 < R_NEAR）：朝着镜头的墙搭真零件——窗框（方窗：两边框 + 顶框 + 窗楣；拱窗：两边框 + 半圆拱框 + 拱心石）、
//       窗台、花箱 + 一束花、百叶、门（门板、门把、门槛、门楣、山花）、小阳台（石板、托石、铸铁栏杆）、主街门口的小壁灯
//   中（< R_MID）：屋檐（檐沟）、山墙的封檐板、屋脊和脊饰、烟囱的帽沿和陶管
//   远一点（< R_BAND）：只搭每层的线脚、屋顶下的檐口（细长盒子）；老虎窗搭到 R_ROOF
//   再远：照旧是画的（map.js 的 facadeMaterial）
// 位置跟墙上画的窗一一对上：同一套排法（两边各留 0.5 m、约 2.7 m 一开间、每层 H / (层数 + 0.2)）、同一个随机数 fHash。
//   🔴墙那边（facadeMaterial）照同一张 PART_DIST 把画的窗框、窗台、花箱、百叶、线脚一点一点淡掉，玻璃、窗棂和门照样画（夜里亮灯也照样）——改一边必须同步另一边。
// 镜头走了 MOVE 米以上才重搭（rebuild）；重搭那一下画面不会变（见 PART_DIST）。零件只有五个网格，各一次绘制（花分近、远两个：远的省一半多的面）：
//   box＝贴墙的盒子（背面那一片不要：贴着墙看不到，每个省 2 个三角面）、boxS＝六面都要的盒子（屋脊、烟囱帽、屋檐、阳台石板；要投影子的话开这一个，见 castShadow 那里的说明）、
//   arch＝半圆拱框、flower＝花箱里的一束花
// 每个零件 21 个数：16 个数的矩阵 + 3 个数的颜色 + aNL（夜里吃多少路灯光）+ aKind（哪种材料）。
//   花纹全在着色器里照盒子每一面自己的贴图座标（uv × 这一面几米宽几米高）画，一个三角面都不多：
//   石框的假倒角（边缘一道亮线、里面一道暗线）、檐口的齿饰和线脚、百叶片、木板和铁箍、铸铁卷花栏杆（镂空）、门的镶板、石板瓦、深蓝玻璃
import { WIND_U } from './clock.js';
import * as THREE from 'three';
import { NZ_U, NZ_GLSL } from './noise.js';
import { PART_NEAR } from './stone.js';
import { rng, WG, UG, AV_LEN } from './layout.js';
import { BAND_H, SHUT_CLOSED, SHUT_HALF, DOOR_KIND, DOOR_GLSL } from './wall.js';   // 每栋外墙的身份（颜色、门窗样式）
import { windowFlowers, winFloraMaterial } from './winflora.js';   // 花箱的花
import { ivyPatch, ivyStem, growIvy, farIvy, ivyMaterial } from './vine.js';   // 爬墙的藤（2026-12-24 重做）

// 淡入淡出（2026-12-23）：每一种零件属于哪一圈，每个像素照自己离镜头几米决定画不画（点阵，不排序、不半透明）
//   [自己：完全显出来的距离, 完全看不到的距离, 更细的那一版：完全显出来, 完全看不到]；中间那段一点一点换。更细的那版显出来几成，自己就让掉几成 → 两版刚好互补
//   这样跟「什么时候重搭」无关：重搭只要把「再走 MOVE 米也够用」的都放进去，换的那一下画面一点都不变
export const PART_TIER = { always: 0, near: 1, band: 2, mid: 3, fine: 4, roof: 5, roofL: 6, vine: 7, vineM: 8, vineF: 9, flowerN: 10, flowerF: 11, flowerM: 12, flowerK: 13, flowerC: 10, flowerD: 13 };
const NO = [-2, -1];
export const PART_DIST = [[1e7, 1e8, ...NO], [45, 55, ...NO], [156, 180, ...NO], [84, 96, ...NO], [24, 30, ...NO], [50, 58, ...NO], [147, 165, 50, 58], [27, 33, ...NO], [48, 56, 27, 33], [88, 102, 48, 56], [9, 12, ...NO], [24, 29, 17, 21], [45, 55, 24, 29], [17, 21, 9, 12]];   // 2026-12-23 每段收短四成：走路约 2 秒淡完，小点少一半，零件也少搭一点
//   uPK＝点阵有多「硬」：走路时 1（一点一点慢慢换）；镜头停住 1 秒内升到几十（半透明的那圈收拢成一条清楚的分界，不会留一片小黑点），再走动又放开。用的地方自己声明：uniform float uPK，或 #define uPK 1.0（行人：镜头不动人会动，不能收）
export const PART_COV_GLSL = 'float pCov(float d, vec2 r) { return clamp(((r.y - d) / (r.y - r.x) - 0.5) * uPK + 0.5, 0.0, 1.0); }\nfloat pIGN(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }';
export const PART_N = 21;   // 一个零件几个数（map.js 亚丝娜家那段数零件时要用）
// aKind：0 石（窗框、窗台、窗楣、台阶）1 百叶 2 木（花箱）3 铁 5 玻璃（老虎窗：深蓝 + 白窗棂）6 石板瓦 7 铸铁卷花栏杆（镂空）
//        8 灯（铁框 + 发光的玻璃）9 门板 10 黄铜 11 线脚 / 檐口（长条石：齿饰、竖缝）12 素面（陶管、檐沟、屋脊）
//        13 木架的梁柱 14 落水管（竖着的圆管）15 檐沟（横着的圆管）16 勒脚的方石 17 挂着的小雨棚石板 18 凸窗的玻璃（夜里会亮）
const K = { stone: 0, shutter: 1, wood: 2, iron: 3, glass: 5, slate: 6, scroll: 7, lamp: 8, door: 9, brass: 10, band: 11, plain: 12, timber: 13, pipe: 14, gutter: 15, plinth: 16, oriel: 18 };
// 木架的三种颜色（线性色）：跟 map.js 的 msmWall 同一组、同一个随机数
const TIMBER = [[0.45, [0.085, 0.045, 0.026]], [0.8, [0.07, 0.105, 0.15]], [2, [0.17, 0.045, 0.028]]];
export const ORIEL_CLR = 2.84;   // 凸窗的窗台要比墙脚的地高这么多才做（下面三级托石占 0.54 米，剩 2.3 米走得过去；2026-12-23 检查：有的只剩 1.3 米，走过去头插进窗里）；map.js 的墙也用它
export const ORIEL = [0.12, 0.19];   // 凸窗：fHash(bi, fl, seed, 5) 落在这一段（0.12 以下是阳台）；map.js 的墙也用它画影子
// 门上小雨棚装多高、棚面多斜（2026-12-23：以前一律装在门楣上面固定的高度，楼上阳台的托石、二楼楼板的木梁头、檐口的托石会从棚面穿出来 → 现在先降低，再不够就放平一点；连放平都塞不下才不装）
//   hM＝上面那样东西的底、yN＝平常的高度、arch＝拱门（底下要让开的是拱心石；方门是门楣和楔石）；回 [棚面中心高, 斜度 tan] 或 null。🔴map.js 外墙着色器的 hood 是同一条公式，改一边要改另一边
export const hoodFit = (hM, yN, arch) => { const t = Math.min(0.4466, (hM - 0.012 - yN + (arch ? 0.08 : 0.19) - 0.066) / (arch ? 0.18 : 0.26)); return t < 0.2 ? null : [Math.min(yN, hM - 0.045 - 0.42 * t), t]; };
export const CORBEL_SP = 0.62;       // 檐口下面的托石隔多远一块（墙上画的影子也用它）

// ---- 几何 ----
// 贴墙的盒子：BoxGeometry 的六面照 +x、-x、+y、-y、+z、-z 排，最后那面（-z＝贴墙的背面）不画
function box5Geo() {
  const g = new THREE.BoxGeometry(1, 1, 1);
  g.setIndex([...g.index.array].slice(0, 30));
  return g;
}
// 半圆拱框：内半径 1、外半径 1.2（窗洞半宽 0.5 → 框宽 0.1），z 从 0（贴墙）到 1（往外）；没有背面（贴着墙看不到）
//   uv：u＝沿着拱 0~1、v＝0 内圈 1 外圈（着色器照它画拱石的缝、边缘的亮线）
// 把近看那束花拆成两份（点共用）：[花头、叶子、藤, 花球上一朵朵小花（aWf.x＝5）]
function splitFlowers(g) {
  const I = g.index.array, K = g.attributes.aWf, A = [], B = []; for (let t = 0; t < I.length; t += 3) (K.getX(I[t]) > 4.5 ? B : A).push(I[t], I[t + 1], I[t + 2]);
  return [A, B].map((L) => { const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(L); return o; });
}
function archGeo() {
  const N = 10, pos = [], uv = [], idx = [];
  for (let k = 0; k <= N; k++) {
    const a = (Math.PI * k) / N, cx = Math.cos(a), cy = Math.sin(a);
    pos.push(cx, cy, 1, cx * 1.2, cy * 1.2, 1, cx, cy, 0, cx * 1.2, cy * 1.2, 0);   // 内前、外前、内后、外后
    uv.push(k / N, 0, k / N, 1, k / N, 0, k / N, 1);
  }
  for (let k = 0; k < N; k++) {
    const a = k * 4, b = a + 4;
    idx.push(a, a + 1, b + 1, a, b + 1, b);              // 正面
    idx.push(a + 1, a + 3, b + 3, a + 1, b + 3, b + 1);  // 外圈
    idx.push(a, b, b + 2, a, b + 2, a + 2);              // 内圈
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const ng = g.toNonIndexed(); ng.computeVertexNormals();
  return ng;
}
// 把很多小零件合成一个几何（位置 + 法线）：list＝[[几何, 矩阵], …]
function mergeGeos(list) {
  const pos = [], nor = [];
  for (const [geo, mtx] of list) {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(mtx);
    g.computeVertexNormals();
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}
// ---- 材质 ----
// 三种网格各一份（盒子 / 拱框 / 花：着色器不一样的地方用 P_ARCH、P_FLOWER 分）。
// 夜里：零件也照地面那张夜灯光照图（墙上的光圈被零件挡住，不照的话一楼的门框、台阶、百叶黑成一块块剪影；第 3 段做店面时发现的）。
//   aNL＝这个零件吃多少路灯光：一楼 1、往上慢慢变 0（灯挂在 4.6 m）、屋顶上的 0；朝上的面全吃，侧面、底面吃一半多
function partMaterial(ctx, variant) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8 });
  if (variant === 'box') mat.alphaToCoverage = true;   // 铁花栏杆照「盖住几成」占抗锯齿的小格（别的零件透明度都是 1，不受影响）
  if (variant === 'arch') mat.defines.P_ARCH = '';       // 材质自己原来的 defines（STANDARD）要留着，只能加不能换
  if (variant === 'flower') mat.defines.P_FLOWER = '';
  if (variant === 'box') { mat.emissive = new THREE.Color(ctx.LAMP_WARM); mat.emissiveIntensity = 0.4; ctx.NIGHT.glowMats.push([mat, 0.4, 1.5]); }   // 只有「灯」那种零件的玻璃发光（见 pLamp），白天微微亮、夜里亮
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uPT = ctx.PARTS_U.uPT; sh.uniforms.uPK = ctx.PARTS_U.uPK; sh.uniforms.uWN = ctx.WALL_NOISE_U; Object.assign(sh.uniforms, NZ_U, ctx.TK.uni('face')); sh.uniforms.uSkyC = ctx.facadeU.uSkyC; sh.uniforms.uDayK = ctx.facadeU.uDayK; sh.uniforms.uLit = ctx.facadeU.uLit; sh.uniforms.uLitC = ctx.facadeU.uLitC;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', [
        '#include <common>',
        'attribute float aNL;', 'attribute float aKind;', 'attribute float aTr;',
        'varying float vNL;', 'varying vec3 vPW3;', 'varying vec2 vPuv;', 'varying vec3 vPdm;', 'varying vec2 vPk;', 'varying float vTr;', 'varying vec3 vPUp;',
        '#ifdef P_FLOWER', 'attribute vec4 aFl;', 'varying vec3 vFl;', '#endif',
      ].join('\n'))
      .replace('#include <begin_vertex>', [
        '#include <begin_vertex>',
        'vNL = aNL;',
        'float pHs = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);',   // 每个零件自己的随机数（照位置算）
        'vPk = vec2(aKind, pHs); vTr = aTr;',
        '#ifdef P_FLOWER',
        '  vFl = aFl.xyz; vPuv = uv;',
        '  float pH2 = fract(sin(pHs * 91.7 + aFl.w * 13.3) * 43758.5453);',                          // 这一束里每一团、每一绺各自的随机数
        '  transformed.y -= aFl.z * (pH2 - 0.3) * 0.26;',                                             // 每绺藤垂多长各不同
        '  transformed.y += aFl.x * (1.0 - step(0.001, aFl.z)) * (pH2 - 0.5) * 0.07;',                // 花团高高低低
        '#else',
        '  vec3 pSc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));',
        '  if (aKind > 0.05 && aKind < 0.15) {',
        '    vPdm = vec3(3.4558 * pSc.x, 0.2 * pSc.x, 0.0);',                                         // 拱框：沿着拱多长、框多宽
        '  } else {',
        // 这一面是盒子的哪一面：0＝正面（朝墙外）、1＝两头、2＝上下面；这一面几米宽、几米高（uv 乘它＝米）
        '    float pF = abs(normal.x) > 0.5 ? 1.0 : (abs(normal.y) > 0.5 ? 2.0 : 0.0);',
        '    vPdm = vec3(pF < 0.5 ? pSc.xy : (pF < 1.5 ? pSc.zy : pSc.xz), pF);',
        '  }',
        '  vPuv = uv;',
        '  vPUp = normalize(mat3(modelViewMatrix) * (mat3(instanceMatrix) * vec3(0.0, 1.0, 0.0)));',   // 零件的「上」在镜头座标里朝哪（百叶片歪法线用）
        '#endif',
        'vec4 pwN = instanceMatrix * vec4(transformed, 1.0);',
        'vPW3 = (modelMatrix * pwN).xyz;',
      ].join('\n'));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', [
        '#include <common>',
        'varying float vNL;', 'varying vec3 vPW3;', 'varying vec2 vPuv;', 'varying vec3 vPdm;', 'varying vec2 vPk;', 'varying float vTr;', 'varying vec3 vPUp;',
        '#ifdef P_FLOWER', 'varying vec3 vFl;', '#endif',
        NZ_GLSL, ctx.TK.decl('face'), 'uniform sampler2D uWN;', 'uniform vec3 uSkyC;', 'uniform float uDayK;', 'uniform float uLit;', 'uniform vec3 uLitC;',
        // pBx：x 落在 [a, b] 里的比例（一个像素宽 w 的方框平均）＝照像素宽柔化的「在不在里面」（跟墙的 fBox 一样）
        'float pBx(float x, float a, float b, float w) { w = max(w, 1e-4); return clamp((min(x + 0.5 * w, b) - max(x - 0.5 * w, a)) / w, 0.0, 1.0); }',
        'float pLn(float d, float t, float w) { return 1.0 - smoothstep(t - 0.5 * w, t + 0.5 * w, d); }',   // 离中线 d 的地方在不在半宽 t 的线里
        'vec4 pWL(vec2 u, float s) { return textureLod(uWN, u, max(0.0, log2(max(s, 1e-5) * 256.0) - 0.4)); }',   // 分支里取噪声图：s＝一个像素跨几张图
        'float pH1(float x) { return fract(sin(x * 127.1) * 43758.5453); }',
        'uniform vec4 uPT[' + PART_DIST.length + '];', 'uniform float uPK;', PART_COV_GLSL,
      ].join('\n'))
      .replace('#include <color_fragment>', [
        '#include <color_fragment>',
        '{ vec4 tq = uPT[int(vTr + 0.5)]; float td = length(vViewPosition), tn = pIGN(gl_FragCoord.xy); if (tn >= pCov(td, tq.xy) || tn < pCov(td, tq.zw)) discard; }',   // 照离镜头几米慢慢显出来 / 让给更细的那版
        'float vLfV = 0.0;',
        'float pA = 1.0, pRgh = 0.8, pGl = 0.0, pLamp = 0.0, pUpB = 0.0, pSelf = 0.0, pSdB = 0.0, pWin = 0.0, pIr = 0.0, pSide = 0.0;',   // 粗糙度、是不是玻璃（反天空）、是不是灯的玻璃（发光）、法线往上歪多少、花自己亮几成
        '#ifdef P_FLOWER',
        '{',
        '  float pHrt = 0.0, lfK = 1.0 - vFl.x, lfW = max(fwidth(vPuv.x), fwidth(vPuv.y));',
        '  if (dot(vPuv, vPuv) > 1e-6 && lfW < 0.5) {',
        '    float an = atan(vPuv.x, -vPuv.y), rr = length(vPuv), rm = mix(0.56 + 0.15 * sqrt(abs(cos(2.5 * an))), 0.5 + 0.17 * cos(5.0 * an) + 0.1 * cos(an), lfK);',   // 叶子五裂、尖朝下；花五瓣
        '    if (rr > rm) discard;',
        '    diffuseColor.rgb *= 1.0; vLfV = lfK * (1.0 - smoothstep(0.02, 0.06 + lfW, abs(vPuv.x))) * 0.35 - 0.3 * lfK * smoothstep(rm - 0.16, rm, rr) + (1.0 - lfK) * (0.18 * smoothstep(0.1, 0.6, rr) - 0.4 * (1.0 - smoothstep(0.0, 0.3, abs(cos(2.5 * an)))) * smoothstep(0.1, 0.3, rr) - 0.06);',
        '    pHrt = (1.0 - lfK) * (1.0 - smoothstep(0.1, 0.15 + lfW, rr));',   // 花心
        '  }',
        '  diffuseColor.rgb = mix(vec3(0.058, 0.2, 0.042), diffuseColor.rgb, vFl.x) * vFl.y * (1.0 + vLfV); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.5, 0.08), pHrt);',   // 叶子固定是绿的、花用这扇窗的颜色；每片深浅不同
        '  pRgh = 0.86; pSelf = mix(0.05, 0.16, vFl.x);',
        '}',
        '#else',
        '{',
        '  float K = vPk.x, hs = vPk.y, fc = vPdm.z; vec2 pmx = dFdx(vPuv * vPdm.xy), pmy = dFdy(vPuv * vPdm.xy);',
        '  vec2 dm = vPdm.xy, pm = vPuv * dm, pe = min(pm, dm - pm);',                       // 这一面多大、这一点在哪（米）、离四边多远
        '  vec2 pwv = fwidth(pm) + 1e-4;',                                                   // 一个像素几米（横、竖）
        '  float pw = max(pwv.x, pwv.y), ed = min(pe.x, pe.y);',
        '  float nr = 1.0 - smoothstep(0.015, 0.05, pw * uPxK), nr2 = 1.0 - smoothstep(0.05, 0.14, pw * uPxK);',   // 细线、粗一点的花纹各看得到多远（离远了淡成平均）
        '  vec4 wn = texture2D(uWN, vec2(vPW3.x + vPW3.z, vPW3.y) * 0.33 + hs * 3.0);',      // 风化（噪声图跟墙共用）
        '  vec4 wg = texture2D(uWN, vec2(pm.x * 0.7, pm.y * 5.5) + hs * 7.0);',              // 木纹（横着拉长）
        '  vec3 c = diffuseColor.rgb; vec4 wf = texture2D(uWN, vec2(vPW3.x + vPW3.z, vPW3.y + vPW3.x * 0.3) * 1.3 + hs);',
        '  if (K < 0.5 || (K > 10.5 && K < 11.5) || (K > 15.5 && K < 16.5)) { c *= (0.9 + 0.2 * wf.b) * (1.0 - 0.1 * smoothstep(0.6, 0.85, wf.a) * nr2); pUpB = (wf.g - 0.5) * 0.26 * nr2; pSdB = (wf.r - 0.5) * 0.26 * nr2; float nk = 1.0 - uDayK; c = mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))), 0.42 * nk) * (1.0 + (K > 15.0 ? 0.25 : 0.0) * nk); }',
        '  float front = 1.0 - step(0.5, fc), vert = 1.0 - step(1.5, fc);',                  // 正面；竖着的面（正面、两头）
        '  float hiE = 1.0 - smoothstep(0.006, 0.006 + pw, ed);',                            // 假倒角：最边上一道亮线
        '  float loE = (1.0 - smoothstep(0.022, 0.022 + pw, ed)) * (1.0 - hiE);',            //   亮线里面一道暗线
        '  if (K < 0.5 || (K > 10.5 && K < 11.5)) {',
        // 石：窗框、窗台、窗楣、台阶（0）；线脚、檐口（11）
        '    c *= 0.94 + 0.12 * wn.b;',
        '    c *= mix(vec3(1.0), vec3(1.03, 1.0, 0.94), smoothstep(0.55, 0.8, wn.a) * 0.6);',
        '    c *= 1.0 + (0.08 * hiE - 0.24 * loE) * nr;',                                    // （白石被色调映射压得很平，暗线要画重一点才看得到）
        '    if (K > 0.2 && K < 0.5) { float tp = step(1.5, fc), w0 = 1.0 - smoothstep(0.12, 0.5, abs(pm.x - dm.x * 0.5)); c *= mix(0.86, 1.12, w0 * tp) * mix(1.0, 0.8, tp * (1.0 - w0)); pRgh = mix(0.86, 0.5, w0 * tp); }   // 门槛：中间被踩得又滑又亮、两边发暗',
        '    if (K > 0.05 && K < 0.15) c *= 1.0 - 0.2 * pLn((0.5 - abs(fract(vPuv.x * 9.0) - 0.5)) * dm.x / 9.0, 0.006, pw) * nr;',   // 拱石之间的缝（九块）
        '    if (K > 10.5) {',
        '      float y = pm.y, h = dm.y;',
        '      float jn = pLn(abs(fract(pm.x / 1.15 + hs) - 0.5) * 1.15, 0.006, pw) * front;',   // 长条石每 1.15 m 一道竖缝
        '      if (h > 0.4) {',
        // 檐口：顶上一道亮的平线、下面一道凹槽，中间一排齿饰（一块块小方石，块之间是暗的），齿饰下面一道小线脚，最底下一道暗边
        `
        float nd = 1.0 - smoothstep(0.014, 0.034, pw * uPxK), inD = front * pBx(y, 0.15, 0.3, pw), g0 = fract(pm.x / 0.17) * 0.17 - 0.1, gap = inD * pBx(g0, 0.0, 0.07, pw), kD = 0.62;
        if (nd * inD > 0.001) {
          vec3 dN = normalize(vNormal), dU = normalize(vPUp), dR = cross(dU, dN), dE = normalize(vViewPosition); vec2 sv = -vec2(dot(dE, dR), dot(dE, dU)) / max(dot(dE, dN), 0.12) * 0.055, q = vec2(g0, y) + sv;
          float tx = q.x < 0.0 ? g0 / max(g0 - q.x, 1e-4) : q.x > 0.07 ? (0.07 - g0) / max(q.x - g0, 1e-4) : 2.0, ty = q.y > 0.3 ? (0.3 - y) / max(q.y - y, 1e-4) : q.y < 0.15 ? (y - 0.15) / max(y - q.y, 1e-4) : 2.0, sdw = 0.0;
#if NUM_DIR_LIGHTS > 0
          { vec3 L = directionalLights[0].direction; float lN = dot(L, dN); if (lN > 0.03) { vec2 ls = q + vec2(dot(L, dR), dot(L, dU)) / lN * 0.055; sdw = max(max(step(ls.x, 0.0), step(0.07, ls.x)), step(0.3, ls.y)); } }
#endif
          if (tx < 1.0 && tx <= ty) { kD = 0.86 - 0.3 * tx; pSdB += (q.x < 0.0 ? 2.2 : -2.2) * gap * nd; } else if (ty < 1.0) { kD = q.y > 0.3 ? 0.42 : 0.95; pUpB += (q.y > 0.3 ? -1.6 : 1.6) * gap * nd; } else kD = 0.66 * (1.0 - 0.42 * sdw) * (0.72 + 0.28 * smoothstep(0.3, 0.2, q.y));
          float be = min(-g0, g0 + 0.1), bv = inD * (1.0 - gap) * nd * nr; c *= 1.0 + bv * (0.1 * (1.0 - smoothstep(0.003, 0.003 + pw, be)) - 0.3 * smoothstep(0.25, 0.3, y)); pSdB += bv * 0.7 * (1.0 - smoothstep(0.0, 0.012, be)) * (g0 > -0.05 ? 1.0 : -1.0);   // 每块的倒角；顶上让冠线压一道影子
        }
        c *= mix(1.0, mix(0.66, kD, nd), gap * mix(nr2, 1.0, nd));
        pUpB += vert * nr2 * (0.9 * pBx(y, h - 0.05, h, pw) - 0.9 * pBx(y, h - 0.135, h - 0.1, pw) + 0.5 * pBx(y, 0.3, 0.335, pw) - 0.5 * pBx(y, 0.105, 0.15, pw) + 0.5 * pBx(y, 0.06, 0.105, pw) - 0.4 * pBx(y, 0.0, 0.03, pw));
        c *= 1.0 + vert * (0.05 * pBx(y, h - 0.1, h, pw) - 0.24 * pBx(y, h - 0.135, h - 0.1, pw) - 0.16 * pBx(y, 0.105, 0.15, pw) - 0.12 * pBx(y, 0.0, 0.03, pw)) * nr2;
        c = mix(c, c * vec3(0.7, 0.71, 0.68), vert * nr2 * 0.55 * smoothstep(0.5, 0.75, wn.a * 0.6 + wf.b * 0.4) * smoothstep(0.0, 0.2, h - y));   // 雨水留下的灰`,
        '      } else {',
        '        c *= 1.0 + vert * (0.05 * pBx(y, h * 0.62, h, pw) - 0.18 * pBx(y, h * 0.5, h * 0.62, pw) - 0.1 * pBx(y, 0.0, 0.03, pw)) * nr2;',   // 每层的线脚：上半亮、中间一道凹线
        '      }',
        '      c *= 1.0 - 0.22 * jn * nr;',
        '    }',
        '  } else if (K < 1.5) {',
        // 百叶：四周一圈边框、中间一道横档，里面一片片横的百叶片（每片上面亮、片缝暗；法线也往上歪，太阳照上去一条条亮）
        '    float nrS = 1.0 - smoothstep(0.02, 0.07, pw * uPxK);',
        '    float body = front * step(0.045, pe.x) * step(0.05, pe.y) * step(0.035, abs(pm.y - dm.y * 0.5));',
        '    float sl = fract(pm.y / 0.085);',
        '    float lit = mix(0.46, 1.0, smoothstep(0.05, 0.25, sl)) * mix(0.94, 1.2, smoothstep(0.25, 1.0, sl));',
        '    c *= mix(1.0, mix(0.95, lit, nrS), body);',
        '    c *= 1.0 + (1.0 - body) * front * (0.14 + 0.1 * hiE) * nr2;',                   // 边框亮一点
        '    c *= 1.0 - 0.32 * front * (1.0 - body) * max(pBx(pe.x, 0.03, 0.045, pw), max(pBx(pe.y, 0.035, 0.05, pw), pBx(abs(pm.y - dm.y * 0.5), 0.022, 0.035, pw))) * nrS;',   // 边框里面一道暗线
        '    c *= 0.92 + 0.16 * wn.b;',
        '    pUpB = body * (smoothstep(0.05, 0.25, sl) * 0.6 - 0.25) * nrS; pRgh = 0.55;',
        '    if (K > 1.1) { float qs = pm.x / 0.105, sm9 = pLn((0.5 - abs(fract(qs) - 0.5)) * 0.105, 0.003, pw) * front, bt = max(pBx(abs(pm.y - 0.24), -1.0, 0.055, pw), pBx(abs(dm.y - pm.y - 0.24), -1.0, 0.055, pw)) * front; vec4 w9 = texture2D(uWN, vec2(pm.x * 4.0, pm.y * 0.45) + hs * 5.0);   // 木板百叶：竖板 + 上下两道横档',
        '      c = diffuseColor.rgb * (0.78 + 0.44 * w9.a) * (0.92 + 0.16 * pH1(floor(qs) + hs * 13.0)) * (1.0 - 0.5 * sm9 * (1.0 - bt) * nrS); c *= 1.0 + 0.16 * bt * nr2 - 0.4 * front * nrS * pBx(min(abs(pm.y - 0.17), abs(dm.y - pm.y - 0.31)), -1.0, 0.014, pw); pUpB = 0.0; }',
        '    { float wr = smoothstep(0.56, 0.68, wn.b * 0.5 + wg.b * 0.4 + 0.3 * hs - 0.12 + 0.12 * (1.0 - smoothstep(0.0, 0.3, pm.y))); c = mix(c, vec3(dot(c, vec3(0.33))) * 1.15, 0.12 + 0.12 * hs); c = mix(c, vec3(0.2, 0.165, 0.125) * (0.7 + 0.6 * wg.a), wr * 0.75 * nr2); pRgh = mix(0.62, 0.9, wr); }   // 掉漆露出灰白的旧木头',
        '  } else if (K < 2.5) {',
        // 木（花箱）：两三条横木板（每条深浅不同、有木纹）、板缝，两头各一道铁箍，箱口一道亮边
        '    float nP = max(1.0, floor(dm.y / 0.11 + 0.5)), q = pm.y / dm.y * nP;',
        '    float sm = pLn((0.5 - abs(fract(q) - 0.5)) * dm.y / nP, 0.005, pw);',
        '    c *= (0.78 + 0.44 * wg.a) * (0.88 + 0.24 * pH1(floor(q) + hs * 37.0));',
        '    c *= 1.0 - 0.5 * sm * nr;',
        '    float strap = pBx(abs(pm.x - dm.x * 0.5), dm.x * 0.5 - 0.17, dm.x * 0.5 - 0.125, pw) * step(0.6, dm.x) * vert;',
        '    c = mix(c, vec3(0.022, 0.03, 0.045), strap * nr2);',
        '    c *= 1.0 + 0.2 * pBx(pm.y, dm.y - 0.03, dm.y, pw) * vert * nr;',
        '    pRgh = mix(0.85, 0.5, strap);',
        '  } else if (K < 3.5) {',
        '    { float rs = smoothstep(0.56, 0.74, wf.a * 0.62 + wn.b * 0.38); c = c * (1.05 + 0.6 * wn.b); c = mix(c, vec3(0.13, 0.062, 0.03) * (0.7 + 0.6 * wf.b), rs * 0.6 * nr2); c = mix(c, vec3(0.2, 0.195, 0.18), 0.22 * step(1.5, fc) * nr2); c += vec3(0.045, 0.05, 0.055) * hiE * nr; pIr = 1.0 - 0.7 * rs; pRgh = mix(0.42, 0.85, rs); }',   // 铁：深色、带一点高光，边上一道亮线
        '  } else if (K < 5.5) {',
        // 玻璃（老虎窗）：下深上浅的蓝、一道斜高光、白的十字窗棂、顶上窗洞的影子；反天空（跟墙上画的窗一样）
        '    c = mix(vec3(0.08, 0.058, 0.04), vec3(0.046, 0.049, 0.049), smoothstep(0.1, 0.75, vPuv.y + 0.14 * sin(vPuv.x * 5.0 + hs * 20.0))) * (0.6 + 0.8 * hs);',   // 里面：下面看得到一点地板、家具，上面暗
        '    float mu = max(pLn(abs(pm.x - dm.x * 0.5), 0.02, pw), pLn(abs(pm.y - dm.y * 0.5), 0.02, pw)) * nr2;',
        '    c = mix(c, vec3(0.8, 0.78, 0.73), mu);',
        '    c *= 1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.12, dm.y - pm.y));',
        '    pGl = (1.0 - mu) * front; pRgh = mix(mix(0.36, 0.16, uDayK), 0.7, mu); { vec2 lq = vec2((vPuv.x - 0.3 - 0.4 * hs) * dm.x, (vPuv.y - 0.4) * dm.y); pWin = (1.0 - 0.85 * mu) * front * step(fract(hs * 7.31), 0.4 * step(0.01, uLit)) * (0.3 + 0.9 * exp(-dot(lq, lq) / 0.12)); }',
        '  } else if (K < 6.5) {',
        // 石板瓦（老虎窗的小屋顶）：一排 0.24 m、每排错半片、每片深浅不同，下缘一道暗线
        '    float rw = pm.y / 0.24, cu = pm.x / 0.3 + 0.5 * mod(floor(rw), 2.0), fd = 1.0 - smoothstep(0.06, 0.16, pw * uPxK);',
        '    float lv = 1.0 - smoothstep(0.1, 0.1 + pw / 0.24 * 1.5, fract(rw)), lu = 1.0 - smoothstep(0.03, 0.03 + pw / 0.3 * 1.5, min(fract(cu), 1.0 - fract(cu)));',
        '    c *= mix(0.95, (0.88 + 0.22 * pH1(floor(cu) + floor(rw) * 17.0 + hs * 31.0)) * mix(1.0, 0.58, max(lv, lu * 0.7)), fd);',
        '    pRgh = 0.92;',
        '  } else if (K < 7.5) {',
        // 铸铁卷花栏杆（一片薄板，没铁的地方挖空）：上下横杆、上面一排圆环、下面一排交叉斜撑、每格一根立柱 + 中间一根细杆串两个小环和一个菱形
        '    if (front > 0.5) {',
        '      float h = dm.y, y = pm.y, n = max(1.0, floor(dm.x / 0.15 + 0.5)), p = dm.x / n, cx = (fract(pm.x / p) - 0.5) * p, ax = abs(cx);',
        '      float tx = max(0.0105, pwv.x * 0.55), ty = max(0.0105, pwv.y * 0.55), t = max(tx, ty);',   // 线的半宽：离远了至少半个像素多一点（不然细铁条一闪一闪）；竖线、横线各照自己那个方向的像素宽
        '      float yA = h - 0.2, yB = 0.2, ym = 0.5 * (yA + yB), sB = (yB - 0.02) / (0.5 * p);',
        '      float cov = max(max(pLn(abs(y - 0.02), 0.02, pwv.y), pLn(abs(y - h + 0.02), 0.02, pwv.y)), max(pLn(abs(y - yA), ty, pwv.y), pLn(abs(y - yB), ty, pwv.y)));',   // 四道横杆
        '      cov = max(cov, pLn(0.5 * p - ax, tx * 1.1, pwv.x));',                         // 立柱
        '      cov = max(cov, pLn(abs(length(vec2(cx, y - (h - 0.11))) - 0.062), t * 0.9, pw));',   // 上面一排圆环
        '      float inB = step(0.02, y) * step(y, yB);',
        '      cov = max(cov, inB * max(pLn(abs(ax * sB - (y - 0.02)) / sqrt(1.0 + sB * sB), t * 0.85, pw), pLn(abs((0.5 * p - ax) * sB - (y - 0.02)) / sqrt(1.0 + sB * sB), t * 0.85, pw)));',   // 下面一排交叉斜撑
        '      float inM = step(yB, y) * step(y, yA);',
        '      cov = max(cov, inM * pLn(ax, tx * 0.7, pwv.x));',                             // 中间的细杆
        '      cov = max(cov, pLn(ax * 1.25 + abs(y - ym) - 0.036, 0.0, pw));',              // 细杆中间一个菱形
        '      cov = max(cov, max(pLn(abs(length(vec2(cx, y - ym - 0.15)) - 0.03), t * 0.8, pw), pLn(abs(length(vec2(cx, y - ym + 0.15)) - 0.03), t * 0.8, pw)));',   // 上下各一个小环
        // 照「盖了几成」占抗锯齿的小格：近处边缘平滑，离远了看起来半透明，不会糊成一块黑板、也不会是雪花点
        //   斜着看（阳台两侧那两片）：只有横向挤在一起，立柱照横向的像素宽加粗＝真的栏杆斜着看也是密成一片，不用随机留点（会是一片杂点）
        '      cov *= min(1.0, 0.0147 / (min(pwv.x, pwv.y) * 0.55)); if (cov < 0.1) discard; pA = cov;',   // 线被加粗到一个像素宽的时候，照真的粗细变淡（斜着看时两侧那两片照旧密成一片）
        '    }',
        '    c *= 0.85 + 0.4 * wn.b; pIr = 0.4; pRgh = 0.42;',
        '  } else if (K < 8.5) {',
        // 灯（主街门口的小壁灯）：四面铁框 + 暖色玻璃（玻璃自己发光）
        '    float inn = step(0.016, pe.x) * step(0.02, pe.y) * vert * (1.0 - pLn(abs(pm.x - dm.x * 0.5), 0.006, pw));',
        '    c = mix(vec3(0.02, 0.03, 0.045), vec3(0.83, 0.62, 0.3), inn); pLamp = inn; pRgh = mix(0.45, 0.3, inn);',
        '  } else if (K < 9.5) {',
        // 门板：对开的两扇，每扇上下两块镶板（镶板四边斜下去：上边暗、下边亮），中缝一道暗线，两个黄铜门把、一个门环
        DOOR_GLSL,
        '  } else if (K < 10.5) {',
        '    c *= 0.9 + 0.2 * wn.b; pRgh = 0.32;',                                           // 黄铜
        '  } else if (K < 12.5) {',
        '    c *= 0.9 + 0.2 * wn.b; c *= 1.0 + (0.05 * hiE - 0.1 * loE) * nr; pRgh = 0.7;',   // 素面：陶管、屋脊
        '  } else if (K < 13.5) {',
        // 木架：顺着长的那边的木纹、边上磨亮一道、旁边一道暗线；一端各一颗木钉
        '    bool lg = dm.x > dm.y; vec2 pl = lg ? pm : pm.yx, dl = lg ? dm : dm.yx;',
        '    vec4 wt = texture2D(uWN, vec2(pl.x * 0.33, pl.y * 4.0) + hs * 9.0);',
        '    vec4 wt2 = texture2D(uWN, vec2(pl.x * 0.9, pl.y * 15.0) + hs * 5.0); c *= (0.62 + 0.76 * wt.a) * (0.84 + 0.32 * hs) * (1.0 - 0.45 * nr * smoothstep(0.62, 0.8, wt2.b)); c = mix(c, vec3(dot(c, vec3(0.333))) * 1.5 + 0.012, 0.35 * smoothstep(0.45, 0.75, wt.b)); pUpB += (lg ? 1.0 : 0.0) * (wt2.a - 0.5) * 0.5 * nr; pSdB += (lg ? 0.0 : 1.0) * (wt2.a - 0.5) * 0.5 * nr;',   // 顺着木头的纹、干裂、晒白的地方
        '    c += (vec3(0.055, 0.05, 0.045) * hiE - c * 0.4 * loE) * nr;',
        '    c *= 1.0 - 0.6 * pLn(length(vec2(abs(pl.x - dl.x * 0.5) - dl.x * 0.5 + 0.1, pl.y - dl.y * 0.5)), 0.013, pw) * step(0.5, dl.x) * front * nr;',
        '    pRgh = 0.72;',
        '  } else if (K < 14.5) {',
        '    float r = vPuv.x * 2.0 - 1.0; pSdB = r * 1.1 * vert; c *= (0.82 + 0.36 * wn.b) * (1.0 - 0.3 * r * r); { float lo = (1.0 - fract(pm.y / 1.7)) * 1.7, col9 = pLn(min(lo, 1.7 - lo), 0.045, pw) * nr2, rs = clamp(smoothstep(0.35, 0.8, wn.b * 0.5 + wf.a * 0.5 + 0.5 * exp(-lo * 3.0) - 0.12), 0.0, 1.0) * nr2, st = smoothstep(0.5, 0.75, pWL(vec2(pm.x * 5.0, pm.y * 0.22) + hs * 5.0, pwv.x * 5.0).a); c *= 1.0 + 0.28 * col9 - 0.4 * pLn(abs(min(lo, 1.7 - lo) - 0.052), 0.008, pw) * nr; c = mix(c, vec3(0.16, 0.075, 0.035) * (0.65 + 0.7 * wf.b), rs * (0.35 + 0.4 * st)); c = mix(c, vec3(0.24, 0.235, 0.22), 0.16 * st * (1.0 - rs)); c = mix(c, vec3(0.16, 0.14, 0.11), 0.4 * (1.0 - smoothstep(0.0, 0.5, pm.y))); pIr = 1.0 - 0.75 * rs; pRgh = mix(0.38, 0.85, rs); }   // 接头一圈箍、箍下面流锈水、灰尘',   // 圆管：法线往两边歪
                '  } else if (K < 15.5) {',
        '    float r = vPuv.y * 2.0 - 1.0; pUpB = r * 0.9 * vert; c *= (0.9 + 0.2 * wn.b) * (1.0 + 0.25 * pBx(pm.y, dm.y - 0.025, dm.y, pw) * vert); pIr = 0.8; pRgh = 0.4;',   // 檐沟：半圆的
        '  } else if (K < 16.5) {',
        // 勒脚：一块块约 0.9 m 的大方石（缝是暗的），越低越湿越暗
        '    float yT = dm.y - pm.y, tall = step(1.3, dm.y), rw = tall * floor(yT / 0.6), fx = pm.x / 0.9 + hs + 0.5 * mod(rw, 2.0);',
        '    float jx = max(pLn((0.5 - abs(fract(fx) - 0.5)) * 0.9, 0.009, pw), tall * pLn(abs(yT - 0.6 * max(1.0, floor(yT / 0.6 + 0.5))), 0.009, pw)) * vert, tn = pH1(floor(fx) + rw * 7.0 + hs * 11.0);',
        '    c *= (0.8 + 0.26 * tn + 0.14 * wn.b) * mix(vec3(1.04, 1.0, 0.94), vec3(0.95, 1.0, 1.05), pH1(tn * 7.0)) * (1.0 - 0.42 * jx * nr2) * (1.0 + (0.06 * hiE) * nr); c = mix(c, vec3(0.1, 0.115, 0.05) * (0.7 + 0.6 * wf.a), vert * 0.38 * smoothstep(0.52, 0.8, wf.b * 0.45 + wn.a * 0.5 + 0.3 * (1.0 - smoothstep(0.3, 0.95, tall > 0.5 ? pm.y - 0.35 : pm.y - dm.y + 0.8))));',
        '    c *= mix(vec3(1.0), vec3(0.72, 0.78, 0.78), (1.0 - smoothstep(0.1, 0.62, tall > 0.5 ? pm.y - 0.5 : pm.y - dm.y + 0.62)) * (0.5 + 0.5 * wn.a) * vert);',
        '    pRgh = 0.88;',
        '  } else {',
        // 凸窗的玻璃：六格白窗棂；夜里照墙上的窗一样的规矩亮灯（vNL 借来放随机数）
        '    c = mix(vec3(0.08, 0.058, 0.04), vec3(0.046, 0.049, 0.049), smoothstep(0.1, 0.75, vPuv.y + 0.1 * sin(pm.x * 4.0 + hs * 20.0))) * (0.6 + 0.8 * hs);',
        '    float mx = abs(fract(vPuv.x * max(1.0, floor(dm.x / 0.42 + 0.5)) + 0.5) - 0.5) * dm.x / max(1.0, floor(dm.x / 0.42 + 0.5)), my = abs(fract(vPuv.y * 3.0 + 0.5) - 0.5) * dm.y / 3.0;',
        '    float mu = max(pLn(mx, 0.018, pw), pLn(my, 0.018, pw)) * front;',
        '    float cw = dm.x * mix(0.3, 0.12, smoothstep(0.0, 1.0, abs(vPuv.y - 0.35) * 1.6)), cu2 = 1.0 - smoothstep(cw - pw, cw + pw, min(pm.x, dm.x - pm.x));',   // 两边拉开的窗帘
        '    c = mix(c, vec3(0.46, 0.44, 0.39) * (0.8 + 0.2 * sin(pm.x * 58.0)) * (0.6 + 0.4 * vPuv.y), cu2 * 0.8);',
        '    c *= 1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.16, dm.y - pm.y));',
        '    c = mix(c, vec3(0.8, 0.78, 0.73), mu);',
        '    pGl = (1.0 - mu) * front; pRgh = mix(mix(0.36, 0.16, uDayK), 0.7, mu); vec2 lq = vec2((vPuv.x - 0.25 - 0.5 * hs) * dm.x, (vPuv.y - 0.75) * dm.y); pWin = (1.0 - 0.85 * mu) * step(vNL, uLit) * front * (0.65 + 0.75 * hs * hs) * (0.62 + 0.9 * exp(-dot(lq, lq) / 0.4)) * mix(1.0, 0.6, cu2);',
        '  }',
        '  pSide = step(0.5, fc) * vert * (K < 0.5 || (K > 10.5 && K < 13.5) ? 1.0 : 0.0);',
        PART_NEAR,
        '  diffuseColor.rgb = c; diffuseColor.a = pA;',
        '}',
        '#endif',
      ].join('\n'))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(pRgh, max(pRgh, 0.9), smoothstep(18.0, 46.0, length(vViewPosition)) * step(pGl, 0.3));')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#ifndef P_FLOWER\nnormal = normalize(normal + normalize(vPUp) * pUpB);\nif (abs(pSdB) > 1e-4) { vec3 pTn = cross(normalize(vPUp), normal); normal = normalize(normal + pTn / max(length(pTn), 1e-3) * pSdB); }\nif (pSide > 0.5) { vec3 pFf = cross(normal, normalize(vPUp)); normal = normalize(normal + pFf * (dot(pFf, vViewPosition) < 0.0 ? -0.62 : 0.62)); }\n#endif');
    // 深色的（百叶、铁栏杆）颜色乘灯光还是黑：按多深补亮，补到亮度约 0.12 为止、最多 3 倍（0.25、4 倍时深蓝被补成薄荷绿）
    ctx.addNightGround(sh, 'vPW3', '(1.0 - pGl)', 'diffuseColor.rgb * clamp(0.1 / max(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)), 0.01), 1.0, 2.0)', variant === 'flower' ? 0.5 : ctx.NG_SIDE);   // 跟墙同一条公式
    sh.fragmentShader = sh.fragmentShader
      // 发光只留给灯的玻璃；玻璃按掠射角加天空色（跟墙上画的窗同一个 uSkyC）；背光的花自己留一点颜色（学第 41 层 world.js 的花丛材质）
      .replace('#include <emissivemap_fragment>', [
        '#include <emissivemap_fragment>',
        'totalEmissiveRadiance *= pLamp; totalEmissiveRadiance += uLitC * pWin;',
        'float pNV = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);',
        'vec3 pRw = (vec4(reflect(-normalize(vViewPosition), normal), 0.0) * viewMatrix).xyz; float pSky = smoothstep(vPk.x > 3.5 && vPk.x < 5.5 ? -0.3 : 0.02, vPk.x > 3.5 && vPk.x < 5.5 ? 0.12 : 0.34, pRw.y + 0.05 * sin(pRw.x * 9.0 + pRw.z * 7.0));',
        'totalEmissiveRadiance += pGl * mix(vec3(0.2, 0.19, 0.17) * uDayK * 0.8 + uSkyC * 0.12, uSkyC * 1.75, pSky) * (0.115 + 0.885 * pow(1.0 - pNV, 5.0)) + diffuseColor.rgb * pSelf * uDayK;',
        'totalEmissiveRadiance += pGl * (1.0 - step(0.01, uDayK)) * vec3(0.006, 0.0095, 0.016) * (0.35 + 1.3 * pSky);   // 夜里的玻璃：映着一点夜空，不是一块纯黑',
      ].join('\n'))
      // 掠射边光（跟墙一样，学第 41 层 world.js 的 edgeLight）：只有白天
      .replace('#include <opaque_fragment>', '#if NUM_DIR_LIGHTS > 0\nif (pSide > 0.5) { vec3 pFf = cross(normalize(vNormal), normalize(vPUp)); pFf *= dot(pFf, vViewPosition) < 0.0 ? -1.0 : 1.0; outgoingLight += diffuseColor.rgb * RECIPROCAL_PI * directLight.color * vec3(1.0, 0.86, 0.72) * max(dot(directLight.direction, pFf), 0.0) * 0.34; }   // 旁边亮墙弹过来的光（太阳照不到的话 directLight.color 已经是 0）\n#endif\nif (pIr > 0.0) { vec3 iR = (vec4(reflect(-normalize(vViewPosition), normal), 0.0) * viewMatrix).xyz; outgoingLight += pIr * mix(vec3(0.1, 0.092, 0.08) * uDayK, uSkyC * 1.35, smoothstep(-0.3, 0.5, iR.y)) * (0.055 + 0.5 * pow(1.0 - pNV, 3.0)); }   // 金属映一点天光和街上的反光\noutgoingLight += mix(vec3(0.009, 0.017, 0.032), vec3(0.075, 0.061, 0.037), pow(1.0 - pNV, 3.0)) * uDayK * min(vec3(1.0), diffuseColor.rgb * 1.6);\n#include <opaque_fragment>');
  };
  return mat;
}

// ---- 搭零件 ----
// ctx：map.js 传进来的（场景、房子资料、fHash、颜色和比例、夜灯、阴影…；名字跟 map.js 里的一样）
export const earlyParts = (ctx) => partMaterial(ctx, 'box');   // 提早编译用：真零件（盒子那种）的材质
export function buildParts(ctx) {
  const { scene, allHouses, houseFloors, roofH, MSM_HOUSES, ROOF_PL, HOUSE_FAC, HOUSE_COL, HOUSE_GC, HOUSE_ROOF, fHash, SHUTTER_HEX, FLOWER_HEX, SHUT_P, FBOX_P, PARTS_U, PARTS_SKIP, NIGHT, LAMP_WARM, SHADOW } = ctx;
  const chims = ctx.chims || [];
  const PD = PART_DIST, PT = PART_TIER, R_NEAR = PD[PT.near][1], R_MID = PD[PT.mid][1], R_BAND = PD[PT.band][1], R_ROOF = PD[PT.roofL][1], MOVE = 4, GS = 50;   // 各圈最远看得到几米（见 PART_DIST）；每走 MOVE 米重搭一次
  const VINE_GEO = ivyPatch(), VINE_LITE = ivyPatch(true), [FLOWER_GEO, FLOWER_CHIP] = splitFlowers(windowFlowers()), FLOWER_CHIP2 = splitFlowers(windowFlowers(0, 18, 0.46))[1], FLOWER_MID = windowFlowers(0.5), FLOWER_FAR = windowFlowers(1), FLOWER_MIN = windowFlowers(2);   // 见 winflora.js；10 米内用整束，17 米内同样每一片叶子但一片两面，再远叶子少一半，24 米外用更省的；花球上一朵朵小花（CHIP）另外一个网格：只有天竺葵、绣球那两种、`CHIP_FAR` 米内才送；10 米外换成少一半、大一点的（CHIP2）
  const CHIP_FAR = 21, CHIP_KIND = new Set([0, 3]);   // 2026-12-28：一箱花两千多片是这些小花，矮牵牛、雏菊、万寿菊根本不长（着色器里缩成一点），二十米外一朵只剩一个像素
  const CAP = { flowerC: 3000, flowerM: 6000, flowerK: 3000, flowerD: 3000, box: 70000, boxS: 14000, arch: 8000, flowerN: 3000, flowerF: 6000, vine: 3000, vineL: 6000 };
  const TRIS = { box: 10, boxS: 12, arch: 60, flowerN: FLOWER_GEO.index.count / 3, flowerC: FLOWER_CHIP.index.count / 3, flowerM: FLOWER_MIN.index.count / 3, flowerK: FLOWER_MID.index.count / 3, flowerD: FLOWER_CHIP2.index.count / 3, flowerF: FLOWER_FAR.index.count / 3, vine: VINE_GEO.index.count / 3, vineL: VINE_LITE.index.count / 3 };
  const FLINK = { FL: null, time: { value: 0 }, self: { value: new THREE.Vector4(0.95, 0.95, 0.93, 0.06) } };   // 植物合图、风的时钟：街上的植物（dress.js）盖好才有，见 setFlora
  const mk = (geo, n, variant) => {
    const dyn = () => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); a.setUsage(THREE.DynamicDrawUsage); return a; };
    geo.setAttribute('aNL', dyn()); geo.setAttribute('aKind', dyn()); geo.setAttribute('aTr', dyn());
    const im = new THREE.InstancedMesh(geo, MATS[variant], n);
    im.setColorAt(0, new THREE.Color(1, 1, 1)); im.count = 0; im.frustumCulled = false; im.receiveShadow = true;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.instanceColor.setUsage(THREE.DynamicDrawUsage);
    im.layers.set(1);   // 倒影里不画（第 7 段）
    scene.add(im); return im;
  };
  const MATS = { box: partMaterial(ctx, 'box'), flower: winFloraMaterial(ctx, FLINK, PART_DIST, PART_COV_GLSL), ivy: ivyMaterial(ctx, FLINK, PART_DIST, PART_COV_GLSL) };
  const meshes = { box: mk(box5Geo(), CAP.box, 'box'), boxS: mk(new THREE.BoxGeometry(1, 1, 1), CAP.boxS, 'box'), arch: mk(archGeo(), CAP.arch, 'box'),
    flowerN: mk(FLOWER_GEO, CAP.flowerN, 'flower'), flowerC: mk(FLOWER_CHIP, CAP.flowerC, 'flower'), flowerM: mk(FLOWER_MIN, CAP.flowerM, 'flower'), flowerK: mk(FLOWER_MID, CAP.flowerK, 'flower'), flowerD: mk(FLOWER_CHIP2, CAP.flowerD, 'flower'), flowerF: mk(FLOWER_FAR, CAP.flowerF, 'flower'), vine: mk(VINE_GEO, CAP.vine, 'ivy'), vineL: mk(VINE_LITE, CAP.vineL, 'ivy') };
  // 贴墙的盒子：一个有五面，可是站在哪里都最多看得到三面（正面、左右其中一面、上下其中一面），背对镜头的显卡照样要算 → 8 米外照镜头在哪边分成四种「只有三面」的（2026-12-28，画面一模一样）
  const SIDES = [[0, 2], [0, 3], [1, 2], [1, 3]].map((f) => { const g = box5Geo(), I = [...g.index.array], m = mk(g, 16000, 'box'); g.setIndex([...f, 4].flatMap((k) => I.slice(k * 6, k * 6 + 6))); m.name = 'parts-box3'; m.visible = false; return m; });
  for (const k in meshes) meshes[k].name = 'parts-' + k;
  // 投影子：量过，开了也看不出来，所以关着。太阳的阴影图一格 0.15 m，而且查影子时先沿法线往外挪 0.8 m（sun.shadow.normalBias，防墙面起条纹）
  //   → 贴墙 0.8 m 以内的零件在自己那面墙上投不出影子；同一个机位拍「投 / 不投」两张，不一样的像素只有会飘的旗子和藤。
  //   开着还要每次重搭都重画整张阴影图（走 15 m 一次）。墙上那些影子改用画的（map.js 的 FSHD_GLSL，照太阳方向、位置跟这里的零件一样）。
  //   要再比一次：window.__partsCast(true)
  meshes.boxS.castShadow = false;
  // 颜色：窗框、窗台、窗楣、线脚、檐口一律白石（#EBE7DF＝项目规定的底色上限），只带三成这栋墙自己的冷暖 → 比墙亮一档，窗才跳得出来
  const TRIM0 = new THREE.Color('#EBE7DF');
  const SHUTTER = SHUTTER_HEX.map((x) => new THREE.Color(x));   // 百叶：每栋一种（跟墙上画的共用）
  const WOOD = new THREE.Color('#6B4A32'), FLK = FLOWER_HEX.length, FLW = new THREE.Color(1, 1, 1);   // 花的颜色在合图里：料号 0~4＝红、粉、白、紫蓝、黄橙（跟 FLOWER_HEX 同一个顺序）
  const IRON = new THREE.Color('#1F2B3D'), STONE = new THREE.Color('#B9B2A4'), STEPC = new THREE.Color('#C4BDAF'), BRASS = new THREE.Color('#B8923F'), PIPES = ['#777A7B', '#4A564F', '#53565A', '#7A6F62'].map((x) => new THREE.Color(x)), CLAY = new THREE.Color('#A9694A'), WHITE = new THREE.Color(1, 1, 1);   // 铁跟街上的灯、长椅一样是深蓝黑（dress.js）
  // 门的颜色：跟墙上画的门同一组、同一个随机数（facadeMaterial 的 dCol；线性色）
  const DOORS = [[0.3, [0.022, 0.13, 0.15]], [0.52, [0.02, 0.06, 0.16]], [0.68, [0.03, 0.1, 0.055]], [0.84, [0.17, 0.026, 0.03]], [2, [0.21, 0.11, 0.05]]].map(([t, c]) => [t, new THREE.Color().setRGB(...c)]);
  const WALL_ANG = [0, Math.PI, Math.PI / 2, -Math.PI / 2];   // 四面墙：+z、-z、+x、-x（盒子的 z 轴朝墙外）
  // 主街两排楼朝街的是哪面墙（门口两侧挂小壁灯）：跟 dress.js 的 frontWall 一样算
  const AV_FRONT = new Map();
  {
    const AX = (UG.x - WG.x) / AV_LEN, AZ = (UG.z - WG.z) / AV_LEN, NX = -AZ, NZ = AX;
    allHouses.forEach((h, hi) => {
      if (h.kind !== 'avenue') return;
      const sg = Math.sign((h.x - WG.x) * NX + (h.z - WG.z) * NZ), c = Math.cos(h.yaw), sn = Math.sin(h.yaw);
      AV_FRONT.set(hi, -sn * -sg * NX + c * -sg * NZ > 0 ? 0 : 1);
    });
  }
  const WOOD_D = new THREE.Color().setRGB(0.12, 0.062, 0.03);
  const cache = new Map();
  // 一串零件（每个 21 个数）另外拆成四份连续的（矩阵 / 颜色 / 夜灯 / 材料）：重搭时整段拷，不用一个个拷（转头也要重搭，要快）
  const pack = (a) => {
    const f = new Float32Array(a), n = f.length / PART_N, pk = { n, M: new Float32Array(n * 16), C: new Float32Array(n * 3), NL: new Float32Array(n), KD: new Float32Array(n) };
    for (let k = 0, o = 0; k < n; k++, o += PART_N) { pk.M.set(f.subarray(o, o + 16), k * 16); pk.C.set(f.subarray(o + 16, o + 19), k * 3); pk.NL[k] = f[o + 19]; pk.KD[k] = f[o + 20]; }
    f.pk = pk; return f;
  };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pv = new THREE.Vector3(), sv = new THREE.Vector3();
  const q2 = new THREE.Quaternion(), e2 = new THREE.Euler();
  const push = (list, col, nl, kind) => { const E = m4.elements; list.push(E[0], E[1], E[2], E[3], E[4], E[5], E[6], E[7], E[8], E[9], E[10], E[11], E[12], E[13], E[14], E[15], col.r, col.g, col.b, nl, kind); };
  // 一面墙的零件（算一次记下来）
  function wallParts(hi, wi) {
    const key = hi * 4 + wi;
    if (cache.has(key)) return cache.get(key);
    const skip = PARTS_SKIP.get(key);
    const h = allHouses[hi], seed = HOUSE_FAC[hi * 3 + 2], nf = h.floors, { g0, FH } = houseFloors(h), H = h.top - h.base - g0, b0 = h.base + g0;
    const flB = (fl) => fl * FH;                                     // 第 fl 层的地板离一楼地板多高（地下室 fl < 0）
    const flMin = Math.floor(-g0 / FH);                              // 最底下那层（坡下的地下室）
    const k4 = hi * 4, [gL, gR] = wi === 0 ? [HOUSE_GC[k4 + 2], HOUSE_GC[k4 + 3]] : wi === 1 ? [HOUSE_GC[k4], HOUSE_GC[k4 + 1]] : wi === 2 ? [HOUSE_GC[k4 + 1], HOUSE_GC[k4 + 3]] : [HOUSE_GC[k4], HOUSE_GC[k4 + 2]];
    const W = wi < 2 ? h.w : h.d, half = wi < 2 ? h.d / 2 : h.w / 2;
    const c = Math.cos(h.yaw), sn = Math.sin(h.yaw);
    const yawW = -h.yaw + WALL_ANG[wi], xs = wi === 0 || wi === 3 ? 1 : -1;   // xs：站在墙外看，沿墙 u 变大是往右（1）还是往左（-1）
    q.setFromEuler(e.set(0, yawW, 0));
    const out = { box: [], boxS: [], arch: [], flower: [], band: [], mid: [], fine: [], vine: [], vineF: [] };
    const fancy = h.kind !== 'asuna', ID = ctx.WID.of(hi), msm = ctx.WID.msm[hi];   // 哪种墙（跟 map.js 的 HOUSE_MSM 一样）：1 石块、2 木筋、3 楼上石板
    const F = out.fine, woodC = ID.woodC;
    const wallC = new THREE.Color(HOUSE_COL[hi * 3], HOUSE_COL[hi * 3 + 1], HOUSE_COL[hi * 3 + 2]);
    const frameC = ID.trimC ? ID.trimC.clone() : TRIM0.clone().lerp(wallC.clone().multiplyScalar(1.1), 0.3); frameC.r = Math.min(frameC.r, TRIM0.r); frameC.g = Math.min(frameC.g, TRIM0.g); frameC.b = Math.min(frameC.b, TRIM0.b);
    // u：沿墙（跟着色器的 u 一样：+z/-z 墙是房子本地 x，+x/-x 墙是本地 z）；v：离一楼地板多高（地下室是负的）；n：离墙面往外多远（零件中心）
    //   rz：在墙面上转（站在墙外看，正的＝逆时针）；ry：绕竖轴转（阳台两侧的栏杆板）
    const put = (list, u, v, n, sx, sy, sz, col, kind = K.stone, rz = 0, ry = 0, rx = 0, nl = -1) => {   // rx：往外低头（正的＝外沿往下）；nl：指定 aNL（凸窗玻璃放随机数）
      const lx = wi === 0 || wi === 1 ? u : (wi === 2 ? half + n : -(half + n)), lz = wi === 2 || wi === 3 ? u : (wi === 0 ? half + n : -(half + n));
      if (kind === K.timber && !ry && !rx) rz += 0.016 * Math.sin(u * 37.7 + v * 23.1 + hi);   // 老木头没有一根是笔直的
      m4.compose(pv.set(h.x + lx * c - lz * sn, b0 + v, h.z + lx * sn + lz * c), rz || ry || rx ? q2.setFromEuler(e2.set(rx, yawW + ry, rz, 'YXZ')) : q, sv.set(sx, sy, sz));
      push(list, col, nl >= 0 ? nl : Math.min(1, Math.max(0, (FH * 1.6 - v) / (FH * 0.8))), kind);   // aNL：0.8 层以下 1、1.6 层以上 0
    };
    const arch = fHash(0, 0, seed, 1) >= 0.5, shutC = ID.shutC, boxC = ID.boxC || WOOD, lin = ID.lin, shK = ID.shSt ? 1.2 : K.shutter;
    const doorC = ID.doorC, doorK = DOOR_KIND(ID.dst), pedim = fHash(0, 0, seed, 20) < 0.5;   // 这栋的门什么颜色、方门上面有没有三角山花
    const bays = Math.max(1, Math.floor((W - 1) / 2.7)), bw = (W - 1) / bays;
    const B = out.box, avFront = AV_FRONT.get(hi) === wi, rcH = HOUSE_ROOF[hi], roofCol = rcH ? new THREE.Color(...rcH) : new THREE.Color(0.06, 0.08, 0.12);
    const awn = (bi) => ctx.AWN_BAYS.has(hi * 64 + wi * 16 + bi);
    const isOriel = (uc, bi, fl) => { if (!fancy || fl < 1 || (fl === 1 && awn(bi)) || flB(fl) + 0.3 < gAt(bi) + ORIEL_CLR) return false; const x = fHash(bi, fl, seed, 5); return x > ORIEL[0] && x <= ORIEL[1] && !ctx.nearOther(...outAt(uc, 1.9), hi); };
    const outAt = (u, n) => { const lx = wi < 2 ? u : (wi === 2 ? half + n : -(half + n)), lz = wi >= 2 ? u : (wi === 0 ? half + n : -(half + n)); return [h.x + lx * c - lz * sn, h.z + lx * sn + lz * c]; };   // 墙外 n 米那一点的世界座标
    const gAt = (bi) => { const t = Math.min(1, Math.max(0, (0.5 + (bi + 0.5) * bw) / W)); return gL * (1 - t) + gR * t; };   // 跟着色器的 gB 一样
    // 台阶（2026-12-24 重做）：门口一块平台 → 一级级往外往下，直到碰到真正的地面；每一级是「石头身子＋一块踏面石板」，身子往下埋到两侧最低的地底下
    let nStairs = 0;
    const slopeWall = (run, drop, top0, bt, box, band) => { const lo = top0 - drop; box(0, run, Math.min(bt, lo - 0.1), lo); for (let y = lo; y < top0 - 0.06; y += 0.4) { const t = Math.min(y + 0.4, top0), xe = (run * (top0 - t)) / drop; if (xe > 0.15) box(0, xe, y, t); } band(run / 2, (top0 + lo) / 2 - 0.24, Math.hypot(run, drop) - 0.08, 0.5); };   // 斜的侧墙：底下一整块、上面一层层横砌，斜边一条顺着坡的石带收口
    const steps = (uc, D, wid, steep) => {
      if (D <= 0.12) return;
      nStairs++;
      const T0 = D > 0.3 || steep ? 0.62 : 0.36, T = 0.29, low = (n) => Math.min(gV(uc - wid * 0.32, n), gV(uc, n), gV(uc + wid * 0.32, n));
      let n = 1, Df = D; for (let k = 0; k < 5; k++) { Df = Math.min(1.5, Math.max(0.12, -low(T0 + (n - 1) * T + 0.1))); n = Math.min(9, Math.max(1, Math.round(Df / 0.165))); }
      if (n > 8) {   // 正前方掉得太低（以前是一整块上不去的大石墩）：门口做一块平台，台阶贴着墙往比较高的那一侧下去，外缘一道矮墙
        const DP = 1.05, gS = (s, x) => gV(uc + s * (wid / 2 + x), 0.5), ok = (s) => ![0.6, 1.6].some((x) => ctx.nearOther(...outAt(uc + s * (wid / 2 + x), 0.5), hi)); let s = gS(1, 1.2) > gS(-1, 1.2) ? 1 : -1; if (!ok(s) && ok(-s)) s = -s;
        let m = 3, Ds = D; for (let k = 0; k < 6; k++) { Ds = Math.min(1.9, Math.max(0.17, -gS(s, (m - 1) * T + 0.12))); m = Math.min(11, Math.max(1, Math.round(Ds / 0.17))); }
        const rs = Math.min(0.185, Ds / m), run = (m - 1) * T, U = (x) => uc + s * (wid / 2 + x), lowB = (x0, x1) => Math.min(gV(U(x0), 0.1), gV(U(x1), 0.1), gV(U(x0), DP + 0.1), gV(U(x1), DP + 0.1)) - 0.4;
        const b0L = Math.min(-0.4, lowB(-wid, 0)); put(B, uc, (-0.067 + b0L) / 2, DP / 2, wid, -0.067 - b0L, DP, STONE, K.plinth); put(B, uc, -0.04, DP / 2 + 0.02, wid + 0.04, 0.056, DP + 0.04, STEPC, 0.3);
        for (let i = 1; i < m; i++) { const x = (i - 0.5) * T, tp = -0.012 - i * rs, bt = Math.min(tp - 0.3, lowB(x - T / 2, x + T / 2)); put(B, U(x), (tp - 0.055 + bt) / 2, DP / 2, T, tp - 0.055 - bt, DP - 0.03, STONE, tp - bt > 0.75 ? K.plinth : K.stone); put(B, U(x + 0.018), tp - 0.028, DP / 2, T + 0.036, 0.056, DP, STEPC, 0.3); }
        const BS = out.boxS;   // 外缘的矮墙从门口也看得到里面那面：用六面都有的盒子
        const nw = DP + 0.06, hw = 0.62; put(BS, uc, (hw + b0L) / 2, nw, wid + 0.2, hw - b0L, 0.2, STONE, K.plinth); put(BS, uc, hw + 0.035, nw, wid + 0.26, 0.08, 0.3, STEPC, K.stone);   // 平台外缘的矮墙和压顶石
        put(B, uc - s * (wid / 2), (hw + b0L) / 2, DP / 2, 0.2, hw - b0L, DP, STONE, K.plinth); put(B, uc - s * (wid / 2), hw + 0.035, DP / 2, 0.3, 0.08, DP, STEPC, K.stone);
        if (m > 1) slopeWall(run, run * rs / T, hw, lowB(0, run), (a, b, y0, y1) => put(BS, U((a + b) / 2), (y0 + y1) / 2, nw, b - a, y1 - y0, 0.2, STONE, K.plinth), (x, y, L, t) => put(BS, U(x), y, nw, L, t, 0.196, STONE, K.plinth, xs * Math.atan2(-rs * s, T)));
        if (m > 1) put(BS, U(run / 2), hw + 0.035 - run / 2 * rs / T, nw, Math.hypot(run, run * rs / T) + 0.05, 0.1, 0.29, STEPC, K.stone, xs * Math.atan2(-rs * s, T));
        return;
      }
      const rise = Math.min(0.185, Df / n), wall = steep || Df > 0.55;
      for (let i = 0; i < n; i++) {
        const tp = -0.012 - i * rise, a = i ? T0 + (i - 1) * T : 0, b = T0 + i * T, m = (a + b) / 2, side = (s) => Math.min(gV(uc + s * (wid / 2 + 0.12), m), gV(uc + s * wid * 0.4, b)), bot = Math.min(tp - 0.3, Math.min(side(-1), side(1)) - 0.35);
        put(B, uc, (tp - 0.055 + bot) / 2, m, wid - 0.04, tp - 0.055 - bot, b - a, STONE, tp - bot > 0.75 ? K.plinth : K.stone);
        put(B, uc, tp - 0.028, m + 0.018, wid + (wall ? -0.02 : 0.05), 0.056, b - a + 0.036, STEPC, 0.3);
        // 侧墙：身子贴着台阶一级级下来，顶上一条斜斜的压顶石（跟着台阶的坡度），坡低的那侧一直垫到土里
        if (wall && !i) for (const s of [-1, 1]) { const bw2 = Math.min(tp - 0.3, side(s) - 0.35); put(B, uc + s * (wid / 2 + 0.08), (0.2 + bw2) / 2, T0 / 2, 0.2, 0.2 - bw2, T0, STONE, K.plinth); }
      }
      if (wall) for (const s of [-1, 1]) { const u = uc + s * (wid / 2 + 0.08), run = (n - 1) * T + 0.05, th = Math.atan2(rise, T); if (n > 1) slopeWall(run, run * rise / T, 0.2, Math.min(gV(u, T0), gV(u, T0 + run / 2), gV(u, T0 + run)) - 0.35, (a, b, y0, y1) => put(B, u, (y0 + y1) / 2, T0 + (a + b) / 2, 0.2, y1 - y0, b - a, STONE, K.plinth), (x, y, L, t) => put(B, u, y, T0 + x, 0.196, t, L, STONE, K.plinth, 0, 0, th)); put(B, u, 0.225, T0 / 2, 0.29, 0.1, T0 + 0.02, STEPC, K.stone); if (n > 1) put(B, u, 0.225 - run / 2 * rise / T, T0 + run / 2, 0.285, 0.11, run / Math.cos(th), STEPC, K.stone, 0, 0, th); }
    };
    const gR0 = (u, n = 0.2) => (ctx.gnd ? ctx.gnd(...outAt(u, n)) - b0 : gU(u));   // 墙外 n 米那一点真正的地面（2026-12-23：落水管和藤的脚要碰到它）
    const gV = (u, n) => (ctx.gndV ? ctx.gndV(...outAt(u, n)) - b0 : gR0(u, n));   // 墙外 n 米看得到的地面（路上＝路面）
    const gU = (u) => { const t = Math.min(1, Math.max(0, u / W + 0.5)); return gL * (1 - t) + gR * t; };   // 沿墙 u 那里的地面离一楼地板多高
    // 门上面最低的那样东西（阳台托石 / 凸窗托石 / 木梁头 / 线脚 / 檐口托石）的底离一楼地板多高
    const hoodCeil = (uc, bi) => {
      if (nf < 2) return H - 0.835;
      const m = msm === 2 ? 0.2 : 0.02; if (skip && skip.some(([u0, u1, f]) => f === 1 && uc + 1.05 > u0 && uc - 1.05 < u1)) return FH - m;
      if (fHash(bi, 1, seed, 5) <= 0.12) return FH - Math.max(m, [-1, 0, 1].some((s) => ctx.nearOther(...outAt(uc + s * 0.93, 0.45), hi)) ? 0.02 : 0.32);
      return FH - Math.max(m, isOriel(uc, bi, 1) ? 0.165 : 0);
    };
    const doorCuts = [], opens = [];   // doorCuts：勒脚要让开的地方；opens：门窗的位置（爬藤要让开）
    let nBalc = 0, nShut = 0, nDoor = 0, nOriel = 0;
    for (let fl = flMin; fl < nf; fl++) for (let bi = 0; bi < bays; bi++) {
      const cell = fHash(bi, fl, seed, 0), g = fl === 0, low = ctx.lowWin ? ctx.lowWin(hi, wi, bi, fl) : 0;
      if (low > 1) continue;   // 窗台 / 阳台底碰到地：整扇不搭（map.js 的 LOW_WIN，墙上画的那扇也没有）
      if (fl < 0 && flB(fl) + FH * 0.84 < gAt(bi) + 0.5) continue;
      { const dr0 = g && ctx.doorIs(hi, wi, bi), bc0 = !g && fHash(bi, fl, seed, 5) <= 0.12; if (!dr0 && flB(fl) + (bc0 ? 0.08 : FH * 0.3) < gAt(bi) + 0.2) continue; }   // 2026-12-21：窗台埋进地里的窗不搭（跟着色器的 keep 一样）                                                   // 地下室的窗：跟着色器的 keep 一样
      const balc = !g && fHash(bi, fl, seed, 5) <= 0.12, door = g && ctx.doorIs(hi, wi, bi);                 // 阳台：落地窗 + 小阳台（跟着色器一样）
      const ww = door ? 0.62 : balc ? 0.55 : 0.5, y0 = flB(fl) + (door ? 0 : balc ? 0.08 : FH * 0.3), y1 = flB(fl) + FH * (door ? 0.74 : 0.84), yc = y1 - (arch ? ww : 0);
      const uc = -W / 2 + 0.5 + (bi + 0.5) * bw, fb = door || balc ? y0 : y0 - 0.1;
      if (skip && skip.some(([u0, u1, f]) => f === fl && uc + 1.05 > u0 && uc - 1.05 < u1)) continue;   // 这格让给别的东西（窗框、百叶、花箱最宽到 uc ± 1.05）
      if (balc) nBalc++;
      opens.push([uc, ww, flB(fl) - (door ? 9 : 0) + (door ? 0 : y0 - flB(fl)), y1]);
      if (door) doorCuts.push([uc - ww - 0.16, uc + ww + 0.16]);
      // 凸窗（2026-12-22）：楼上少数几格，窗整个往外凸 0.7 m：身子 + 正面两扇、两侧各一扇玻璃 + 上下石框 + 小石板顶 + 底下一级级收进去的托石
      if (isOriel(uc, bi, fl)) {
        nOriel++;
        const v0 = flB(fl) + 0.3, v1 = flB(fl) + FH * 0.84, hh = v1 - v0, vm = (v0 + v1) / 2, D = 0.7, hw = 0.94, bodyC = msm === 2 ? woodC : frameC, lit = Math.min(0.999, cell), M = out.mid;
        put(M, uc, vm, D / 2, 2 * hw, hh, D, bodyC, msm === 2 ? K.timber : K.plain);
        for (const s of [-1, 1]) {
          put(M, uc + s * hw * 0.47, vm + 0.06, D + 0.012, hw * 0.8, hh - 0.62, 0.03, WHITE, K.oriel, 0, 0, 0, lit);
          put(M, uc + s * (hw + 0.012), vm + 0.06, D * 0.52, D * 0.66, hh - 0.62, 0.03, WHITE, K.oriel, 0, s * xs * Math.PI / 2, 0, lit);
          put(M, uc + s * (hw - 0.04), vm, D - 0.03, 0.14, hh, 0.14, bodyC, msm === 2 ? K.timber : K.stone);
        }
        put(M, uc, v0 + 0.05, D / 2 + 0.03, 2 * hw + 0.16, 0.12, D + 0.06, frameC); put(M, uc, v0 + 0.3, D / 2 + 0.035, 2 * hw + 0.12, 0.07, D + 0.07, frameC);   // 比转角柱（凸到 D + 0.04）再出来 3 厘米：一样平的话两层会抢着显示、走动时一闪一闪
        put(M, uc, v1 - 0.06, D / 2 + 0.04, 2 * hw + 0.2, 0.16, D + 0.08, frameC);
        put(M, uc, v1 + 0.21, 0.4, 2 * hw + 0.34, 0.07, 1.0, roofCol.clone().lerp(new THREE.Color(0.2, 0.21, 0.23), 0.75), K.slate, 0, 0, 0.5);          // 小石板顶
        put(M, uc, v1 + 0.12, 0.2, 2 * hw + 0.1, 0.3, 0.4, frameC, K.plain); put(M, uc, v1 + 0.075, 0.355, 2 * hw + 0.16, 0.2, 0.94, frameC, K.plain, 0, 0, 0.5);
        for (const [w, dp, k] of [[0.88, 0.58, 0], [0.7, 0.4, 1], [0.48, 0.22, 2]]) put(M, uc, v0 - 0.09 - k * 0.15, dp / 2, 2 * hw * w, 0.15, dp, frameC);
        continue;
      }
      const fw = door ? 0.14 : 0.12;                                                                            // 框多宽、凸出来多少（以前 0.1）
      for (const s of [-1, 1]) put(B, uc + s * (ww + fw / 2), (fb + yc) / 2, fw / 2, fw, yc - fb, fw, frameC);   // 两边框
      if (arch) {
        put(out.arch, uc, yc, 0.004, ww, ww, fw, frameC, 0.1);                                                        // 半圆拱框
        put(B, uc, yc + ww * 1.2 - 0.05, 0.09, 0.2, 0.32, 0.18, frameC);                                         // 拱心石
      } else {
        put(B, uc, y1 + fw / 2, fw / 2, 2 * (ww + fw), fw, fw, frameC);                                          // 顶框
        if (door || lin === 0 || lin === 1) put(B, uc, y1 + fw + 0.06, door ? 0.15 : 0.1, 2 * ww + (door ? 0.74 : 0.52), 0.12, door ? 0.3 : 0.2, frameC);
        if (!door && lin === 1) { const a = ww + 0.26, r = 0.2, L = Math.hypot(a, r), ang = Math.atan2(r, a); for (const s of [-1, 1]) put(B, uc + s * a / 2, y1 + fw + 0.12 + r / 2, 0.1, L + 0.03, 0.075, 0.2, frameC, K.stone, -s * xs * ang); put(F, uc, y1 + fw + 0.175, 0.03, 0.62, 0.11, 0.06, frameC, K.plain); }   // 三角楣
        if (!door && lin === 2) { put(out.arch, uc, y1 + fw - 0.02, 0.004, ww + 0.14, 0.2, 0.17, frameC, 0.1); put(B, uc, y1 + fw + 0.075, 0.03, 2 * ww + 0.2, 0.17, 0.06, frameC, K.plain); }   // 弧形楣
        if (!door && lin === 3) put(B, uc, y1 + fw + 0.03, 0.075, 2 * ww + 0.62, 0.2, 0.15, woodC, K.timber);   // 老橡木过梁
        if (!door && lin === 4) put(F, uc, y1 + fw + 0.05, 0.05, 2 * ww + 0.3, 0.1, 0.1, frameC);   // 窗楣 / 门楣（往外凸；门的更宽更深）
      }
      if (fancy && !arch && (door || lin === 0 || lin === 4)) put(F, uc, y1 + 0.13, 0.13, 0.2, 0.34, 0.26, frameC);              // 方窗、方门正中一块楔石
      if (fancy && !door && !balc && !(!g && cell <= FBOX_P)) for (const s of [-1, 1]) put(F, uc + s * (ww - 0.02), y0 - 0.21, 0.075, 0.11, 0.15, 0.15, frameC);   // 窗台底下两块小托石
      // 门上的小雨棚（没有三角山花的门，一半有）：石板顶 + 前沿木条 + 两根斜撑
      if (fancy && door && !(pedim && !arch) && fHash(bi, fl, seed, 23) < 0.5 && !awn(bi)) {
        const ft = hoodFit(hoodCeil(uc, bi), arch ? yc + ww * 1.2 + 0.2 : y1 + fw + 0.36, arch), hw = ww + 0.48, wc = msm === 2 ? woodC : WOOD_D;
        if (ft && ![-1, 0, 1].some((s) => ctx.nearOther(...outAt(uc + s * 0.5, 0.25), hi))) {   // 隔壁房子顶到门前的也不装（以前有 4 个插进人家墙里）
          // 木柱：顶端伸进棚面里（以前差 6 厘米，看得到后面的墙）；方门的往外挪到门楣旁边（以前插在门楣里）；主街拱门的往里挪 4 厘米，让开旁边的小壁灯（方门的让不开，改收短）
          // 斜撑：两头伸到木柱、前沿木条的正中（以前外头差 0.7 厘米没碰到木条）
          const [yh, t] = ft, yr = yh - 0.41 * t - 0.007, pt = yh + 0.37 * t, pb = Math.max(yh - 0.76, avFront && !arch ? 2.3 : -9), pu = arch ? hw - (avFront ? 0.165 : 0.12) : hw - 0.055, bv = pb + 0.06;
          put(B, uc, yh, 0.42, 2 * hw, 0.06, 0.95, roofCol, K.slate, 0, 0, Math.atan(t));
          put(B, uc, yr, 0.83, 2 * hw + 0.04, 0.1, 0.06, wc, K.timber);
          for (const s of [-1, 1]) {
            put(B, uc + s * pu, (pt + pb) / 2, 0.05, 0.09, pt - pb, 0.09, wc, K.timber);
            put(B, uc + s * pu, (bv + yr) / 2, 0.44, 0.08, 0.08, Math.hypot(0.78, yr - bv), wc, K.timber, 0, 0, -Math.atan2(yr - bv, 0.78));
          }
        }
      }
      if (door) {
        nDoor++;
        const dGl = gR0(uc - 0.95, 0.5), dGr = gR0(uc + 0.95, 0.5), dD = -ctx.doorDrop(hi, wi, bi);
        steps(uc, dD, 2 * ww + 0.5, Math.abs(dGl - dGr) > 0.42);   // 照门口真正的地面搭；门口左右一高一低的：加侧墙，低的那侧垫实
        { // 石板桥（map.js 的 DOOR_BR）：从门口搭到上面那条路的路边——一块厚石板、两边矮石栏、中间一根石墩
          const bl = ctx.doorBridge ? ctx.doorBridge(hi, wi, bi) : 0;
          if (bl) {
            const rE = (u) => { for (let n = 0.4; n < bl + 1.6; n += 0.04) { const r = ctx.roadInfo && ctx.roadInfo(...outAt(u, n)); if (r && r.edge <= 0.27 && Math.abs(r.y - b0) < 0.6) return n; } return bl; }, wT = 2 * ww + 0.8;
            for (let i = 0; i < 5; i++) { const a = uc + (i / 5 - 0.5) * wT, b = uc + ((i + 1) / 5 - 0.5) * wT, e0 = rE(a), e1 = rE(b), L = Math.max(0.5, Math.min(Math.max(e0, e1), Math.min(e0, e1) + 0.24)); put(B, (a + b) / 2, -0.17 - 0.005 * (i % 2), L / 2, wT / 5 - 0.012, 0.34, L, STONE, K.stone); }
            for (const s of [-1, 1]) { const u = uc + s * (ww + 0.34), L = Math.max(0.5, Math.min(rE(u - 0.1), rE(u + 0.1)) + 0.02); put(B, u, 0.28, L / 2, 0.16, 0.56, L, STONE, K.stone); put(B, u, 0.6, L / 2, 0.24, 0.08, L + 0.06, STONE, K.stone); }
            put(B, uc, -2.3, bl * 0.55, 0.7, 4.0, 0.5, STONE);
          }
        }
        // 门板（盖住画的那扇；上面的亮窗照旧是画的）、门板和亮窗之间的横档、门把、门槛石
        const yT = arch ? yc : y1 - 0.42;
        put(B, uc, yT / 2 + 0.005, 0.028, 2 * ww - 0.01, yT - 0.01, 0.05, doorC, doorK);
        put(B, uc, yT + 0.03, 0.045, 2 * ww, 0.07, 0.085, frameC);
        for (const s of ID.dst === 0 || ID.dst === 4 ? [-1, 1] : ID.dst === 1 ? [] : [0]) put(B, uc + (s ? s * 0.055 : xs * (ww - 0.075)), 1.02, 0.075, 0.05, 0.05, 0.05, BRASS, K.brass);
        { const hS = ctx.doorSill ? ctx.doorSill(hi, wi, bi) : 0.06, bS = hS > 0.061 ? -0.12 : 0; put(B, uc, (hS + bS) / 2, 0.15, 2 * ww + 0.36, hS - bS, 0.3, STONE, 0.3); }   // 门槛石：以前一律 6 公分高，斜斜的地面 / 路边石比它高就把门底吃掉 → 照 map.js 量到的垫高盖过去
        if (!arch) {
          // 门楣两头各一块托石；一半的房子门楣上面再加三角山花（两条斜的石条）
          for (const s of [-1, 1]) put(B, uc + s * (ww + 0.25), y1 - 0.02, 0.11, 0.12, 0.3, 0.22, frameC);
          if (pedim) {
            const a = ww + 0.37, r = 0.32, L = Math.hypot(a, r), ang = Math.atan2(r, a), yb = y1 + fw + 0.12;
            for (const s of [-1, 1]) put(B, uc + s * xs * a / 2, yb + r / 2 + 0.04, 0.13, L + 0.05, 0.1, 0.26, frameC, K.stone, -s * ang);
          }
        }
      } else {
        if (!balc) put(B, uc, y0 - 0.07, 0.1, 2 * (ww + 0.2), 0.14, 0.2, frameC);                                // 窗台
        // 窗棂（原作的窗是一格格的）：2026-12-20 改回墙上画（白的、细一点）——一扇窗三四根小盒子，近处两千多扇窗白白多七万个三角面
      }
      if (balc) {   // 小阳台：石板（往外 0.8 m）+ 两块托石 + 铸铁栏杆（正面、两侧各一片卷花镂空板；扶手、两根角柱和柱头是真的）
        const bwid = 2 * ww + 0.8, fy = flB(fl) + 0.06, hx = bwid / 2 - 0.02, near = (n) => [-1, 0, 1].some((s) => ctx.nearOther(...outAt(uc + s * hx, n), hi));
        if (near(0.45)) {   // 隔壁房子就在一米内：阳台会穿进人家墙里 → 只在窗前贴墙装一片栏杆（2026-12-23）
          put(out.boxS, uc, fy + 0.475, 0.09, 2 * ww + 0.3, 0.95, 0.02, IRON, K.scroll); put(B, uc, fy + 0.97, 0.09, 2 * ww + 0.34, 0.04, 0.05, IRON, K.iron); put(B, uc, fy - 0.03, 0.08, 2 * ww + 0.4, 0.08, 0.16, frameC);
          for (const s of [-1, 1]) for (const v of [0.08, 0.9]) put(B, uc + s * (ww + 0.13), fy + v, 0.05, 0.03, 0.03, 0.1, IRON, K.iron);
          continue;
        }
        put(out.boxS, uc, fy - 0.06, 0.4, bwid, 0.12, 0.8, frameC);
        for (const s of [-1, 1]) put(B, uc + s * (bwid / 2 - 0.22), fy - 0.25, 0.28, 0.14, 0.26, 0.56, frameC);
        put(out.boxS, uc, fy + 0.475, 0.775, bwid - 0.04, 0.95, 0.02, IRON, K.scroll);   // 三片都用六面的盒子：从旁边、下面看过去，对面那片的里侧也看得到（2026-12-23 整座城扫破洞）
        for (const s of [-1, 1]) {
          put(out.boxS, uc + s * hx, fy + 0.475, 0.39, 0.76, 0.95, 0.02, IRON, K.scroll, 0, s * xs * Math.PI / 2);   // 两侧
          put(B, uc + s * hx, fy + 0.97, 0.39, 0.05, 0.04, 0.8, IRON, K.iron);
          put(B, uc + s * hx, fy + 0.5, 0.775, 0.04, 1.0, 0.04, IRON, K.iron);
          put(B, uc + s * hx, fy + 1.03, 0.775, 0.075, 0.075, 0.075, IRON, K.iron);
        }
        put(B, uc, fy + 0.97, 0.775, bwid, 0.04, 0.06, IRON, K.iron);
        if (fHash(bi, fl, seed, 21) < 0.45 && !near(0.8)) {   // 四成多的阳台栏杆上挂一个花箱
          put(B, uc, fy + 0.83, 0.9, bwid * 0.7, 0.2, 0.22, boxC, K.wood);
          put(out.flower, uc, fy + 0.93, 0.9, bwid * 0.72, 0.9, 0.75, FLW, Math.floor(fHash(bi, fl, seed, 4) * FLK));
        }
      }
      if (!g && !balc && cell <= FBOX_P && !low) {                                                                      // 花箱 + 花（跟画的一样：二楼以上 FBOX_P）
        put(B, uc, y0 - 0.28, 0.17, 2 * (ww + 0.06), 0.28, 0.32, boxC, K.wood);
        for (const s of [-1, 1]) put(B, uc + s * (ww - 0.14), y0 - 0.47, 0.13, 0.035, 0.11, 0.24, IRON, K.iron);   // 箱底两个铁托
        const fs = 0.92 + 0.3 * fHash(bi, fl, seed, 22);                                                         // 每束花大小不同
        put(out.flower, uc, y0 - 0.14, 0.17, 2 * ww * 1.04, fs, 0.9 + 0.1 * fs, FLW, Math.floor(fHash(bi, fl, seed, 4) * FLK));
      }
      if (!door && !arch && fHash(bi, fl, seed, 2) < SHUT_P) {                                                 // 百叶：一对打开、贴在窗两边的墙上（跟画的一样：方窗 SHUT_P）
        nShut++;
        if (fancy && fHash(bi, fl, seed, 44) <= SHUT_CLOSED) for (const s of [-1, 1]) put(B, uc + s * (ww + 0.1) / 2, (y0 + y1) / 2, 0.15, ww + 0.09, y1 - y0, 0.045, shutC, shK);   // 整扇关上
        else for (const s of [-1, 1]) {
          const a = fancy && fHash(bi * 2 + (s > 0 ? 1 : 0), fl, seed, 43) <= SHUT_HALF ? 2.5 + 0.4 * fHash(bi, fl, seed, 25) : fancy ? 0.06 + 0.3 * fHash(bi * 2 + (s > 0 ? 1 : 0), fl, seed, 25) ** 2 : 0;                    // 每扇开得不一样大（外边那条边离墙 3~15 cm）
          put(B, uc + s * (ww + fw + 0.005 + 0.21 * Math.cos(a)), (y0 + y1) / 2, 0.03 + 0.21 * Math.sin(a), 0.42, y1 - y0, 0.05, shutC, shK, 0, -s * xs * (a > 1.6 ? a - Math.PI : a));
        }
      }
    }
    const tim = msm === 2 && fancy;
    const bdH = BAND_H[ID.band];
    for (let fl = flMin + 1; fl < nf; fl++) if (fl !== 0) { const jet = tim && fl === 1; if (!tim && ID.band) { if (bdH) put(out.band, 0, flB(fl) + bdH / 2, bdH > 0.2 ? 0.055 : 0.035, W + (bdH > 0.2 ? 0.22 : 0.14), bdH, bdH > 0.2 ? 0.11 : 0.07, frameC, K.band); continue; } put(out.band, 0, flB(fl) + 0.1, jet ? 0.11 : 0.045, W + (jet ? 0.44 : 0.18), jet ? 0.24 : 0.2, jet ? 0.22 : 0.09, tim && fl > 0 ? woodC : frameC, tim && fl > 0 ? K.timber : K.band); }   // 每层的线脚（两头多伸出去，包住墙角）
    put(out.band, 0, H - 0.275, 0.11, W + 0.44, 0.55, 0.22, frameC, K.band);                                   // 檐口
    put(out.band, 0, H - 0.605, 0.05, W + 0.2, 0.11, 0.1, frameC, K.band);                                     // 檐口下面一道小台阶
    const topC = H - 0.66;   // 檐口底
    if (fancy) wallFine();
    // 2026-12-22「屋子要精致 对比41层的」：以前这些只是画在平墙上，现在是真的凸出来
    function wallFine() {
      { // 檐口底下一排托石（木筋房子是木头的）：上半截伸得远、下半截收进去
        const n = Math.max(2, Math.floor((W - 0.3) / CORBEL_SP + 0.5)), sp = (W - 0.3) / (n - 1), cC = tim ? woodC : frameC, k = tim ? K.timber : K.stone;
        for (let i = 0; i < n; i++) { const u = -W / 2 + 0.15 + i * sp; put(B, u, H - 0.63, 0.105, 0.15, 0.16, 0.21, cC, k); put(F, u, H - 0.77, 0.06, 0.13, 0.13, 0.12, cC, k); }
      }
      { // 勒脚：一楼地板往上 0.62 m，凸出 8 cm，顶上一道压顶；门那里断开；坡下露出地下室窗的那头只做成一条腰线
        const cs = doorCuts.sort((a, b) => a[0] - b[0]), segs = []; let u0 = -W / 2 - 0.08;
        for (const [a, b] of cs) { if (a - u0 > 0.12) segs.push([u0, a]); u0 = Math.max(u0, b); }
        if (W / 2 + 0.08 - u0 > 0.12) segs.push([u0, W / 2 + 0.08]);
        const pC = (ID.old ? wallC : ID.stoneC).clone().multiplyScalar(0.88);
        for (const [a, b] of segs) {
          const gm = Math.min(gU(a), gU(b)), bot = gm < -0.85 ? -0.28 : gm - 0.5, um = (a + b) / 2;
          if (Math.max(gU(a), gU(b)) > 0.6 && Math.min(gU(a), gU(b)) > 0.6) continue;
          // 2026-12-23：以前底边是一条平线（-0.28），坡低下去的那头悬在草地上、底下露出里层的墙角 → 照看得到的地面往下接到土里；
          //   底下露出一整层地下室（有窗、或高过一层楼）的，低过 1.2 m 的那一段照旧是一条腰线
          const m = Math.max(2, Math.ceil((b - a) / 0.6)), du = (b - a) / m, G = []; for (let i = 0; i <= m; i++) G.push(gV(a + i * du, 0.11));
          const cel = opens.filter(([uc, , v0]) => v0 < -0.3 && v0 > -9 && uc > a - 0.5 && uc < b + 0.5), deep = cel.length > 0 || Math.min(...G) < -FH - 0.1, hiG = G.map((v, i) => !(deep && v < -1.48) && !cel.some(([uc, w]) => Math.abs(a + i * du - uc) < w + 0.3)), nHi = hiG.filter(Boolean).length; if (deep && nHi && nHi < (m + 1) * 0.25) hiG.fill(false);   // 露地下室的墙，只有不到四分之一接得到地：整条照旧是腰线（不然像一个倒着的 L）
          for (let i = 0; i <= m;) {   // 一段段：接到地的 / 腰线
            let j = i; while (j < m && hiG[j + 1] === hiG[i]) j++;
            const p = i ? a + (i - 0.5) * du : a, r = j < m ? a + (j + 0.5) * du : b, bt = hiG[i] ? Math.min(bot, Math.min(...G.slice(Math.max(0, i - 1), j + 2).filter((v) => !deep || v >= -1.9)) - 0.5) : -0.28;
            put(B, (p + r) / 2, (0.6 + bt) / 2, 0.04, r - p, 0.6 - bt, 0.08, hiG[i] || ID.old ? pC : wallC.clone().multiplyScalar(0.9), hiG[i] || ID.old ? K.plinth : K.stone); i = j + 1;
          }
          put(B, um, 0.635, 0.055, b - a + 0.04, 0.09, 0.11, frameC);
        }
      }
      if (ID.quoin) { // 角石：跟墙上画的同一排法（一排 0.44 m，一长一短），一块块凸出 5 cm；木筋、石板的只做一楼
        const kT = Math.floor((msm > 1 ? Math.min(topC, FH - 0.2) : topC) / 0.44), pr = wi < 2 ? 0.046 : 0.052;
        const quoinBack = frameC.clone().multiplyScalar(0.6); for (const s of [-1, 1]) { const v0 = Math.floor((s < 0 ? gL : gR) / 0.44) * 0.44 + 0.02, v1 = kT * 0.44 - 0.02, pb = pr - 0.014; if (v1 > v0) put(F, s * (W / 2 + pb - 0.06), (v0 + v1) / 2, pb / 2, 0.12, v1 - v0, pb, quoinBack); }   // 石缝后面垫一根（以前角上看得穿）
        for (const s of [-1, 1]) for (let k = Math.floor((s < 0 ? gL : gR) / 0.44); k < kT; k++) {
          if (k === 0) continue;   // 被勒脚盖住
          const qw = k % 2 ? 0.5 : 0.3; put(F, s * (W / 2 + pr - (qw + pr) / 2), (k + 0.5) * 0.44, pr / 2, qw + pr, 0.424, pr, frameC);
        }
      }
      if (ROOF_PL.gut(hi) && ROOF_PL.side(hi, wi) === 'e') { // 落水管（檐沟在 roof.js；没有檐沟的乡下屋顶、山墙那面不装）：檐沟 → 弯头 → 接水斗 → 竖管 → 离地一个弯口
        const s = fHash(wi, 5, seed, 26) < 0.5 ? -1 : 1, u = s * (W / 2 - 0.64), g0 = Math.max(gU(u) - 6, Math.min(gR0(u, 0.15), gR0(u, 0.35))) + 0.12, vt = H - 1.0;
        if (!opens.some(([uc, w, a, b]) => Math.abs(u - uc) < w + 0.2)) {
          const pn = tim ? 0.29 : 0.15;   // 木筋房子：绕到挑出来的那根木梁外面
          const PC = PIPES[Math.floor(fHash(0, 6, seed, 26) * PIPES.length)];
          put(B, u, (g0 + vt) / 2, pn, 0.1, vt - g0, 0.1, PC, K.pipe); put(B, u, H - 0.94, pn + 0.01, 0.25, 0.26, 0.24, PC, K.iron);
          put(B, u, H - 0.41, tim ? 0.31 : 0.25, 0.09, 0.86, 0.09, PC, K.pipe, 0, 0, tim ? 0.04 : 0.2);
          put(F, u, g0 + 0.02, pn + 0.09, 0.11, 0.1, 0.24, PC, K.iron, 0, 0, 0.35);
          for (let v = g0 + 1.1; v < vt - 0.4; v += 1.8) put(F, u, v, (pn + 0.05) / 2, 0.2, 0.05, pn + 0.07, PC, K.iron);
        }
      }
      if (tim) wallTimber();
      if (msm < 2 && (avFront ? Math.abs(fHash(hi, 23, 0, 12) - 0.15) < 0.04 : fHash(wi, 9, seed, 24) < 0.24)) wallVine();   // 主街正面：藤也在这里长（以前 dress.js 另外摆一种，现在那边只剩紫藤），挑的房子一样
    }
    // 木架：楼上每层——横梁（在线脚那里）、窗台下和窗顶上各一道横木、开间交界和墙角的立柱、窗台下的叉形斜撑、窗顶上的短柱；没有百叶的窗两侧再加斜撑
    //   跟 map.js 的 msmWall 画的位置一样（远处看到的就是画的那套）
    function wallTimber() {
      const T = (list, u, v, w, hh, dp, rz = 0) => put(list, u, v, dp / 2, w, hh, dp, woodC, K.timber, rz);
      const diag = (list, ua, va, ub, vb, w, dp) => { const L = Math.hypot(ub - ua, vb - va); T(list, (ua + ub) / 2, (va + vb) / 2, L, w, dp, xs * Math.atan2(vb - va, ub - ua)); };
      for (let fl = 1; fl < nf; fl++) {
        const b = flB(fl), y0 = b + FH * 0.3, y1 = b + FH * 0.84, vt = fl === nf - 1 ? topC : b + FH;
        for (const s of [-1, 1]) T(B, s * (W / 2 - 0.06), (b + 0.2 + vt) / 2, 0.26, vt - b - 0.2, 0.07);
        for (let k = 0; k <= bays; k++) T(k % bays ? B : F, -W / 2 + 0.5 + k * bw, (b + 0.2 + vt) / 2, 0.18, vt - b - 0.2, 0.06);
        if (y1 + 0.19 < vt) T(B, 0, y1 + 0.12, W, 0.14, 0.05);
        let run = -1;
        for (let bi = 0; bi <= bays; bi++) {
          const bal = bi === bays || fHash(bi, fl, seed, 5) <= 0.12;
          if (!bal && run < 0) run = bi;
          if (bal && run >= 0) { const a = run ? -W / 2 + 0.5 + run * bw : -W / 2, e2_ = bi === bays ? W / 2 : -W / 2 + 0.5 + bi * bw; T(B, (a + e2_) / 2, y0 - 0.05, e2_ - a, 0.14, 0.05); run = -1; }
          if (bi === bays) break;
          const uc = -W / 2 + 0.5 + (bi + 0.5) * bw, pw = 0.67;
          for (const s of [-1, 0, 1]) if (vt - y1 > 0.32) T(F, uc + s * pw, (y1 + 0.19 + vt) / 2, 0.11, vt - y1 - 0.19, 0.045);
          if (bal || isOriel(uc, bi, fl)) continue;
          for (const s of [-1, 1]) T(F, uc + s * pw, (b + 0.2 + y0 - 0.12) / 2, 0.12, y0 - b - 0.32, 0.05);
          { const ya = b + 0.2, yb = y0 - 0.12, ym = (ya + yb) / 2, pat = ID.pat, sg = ((bi % 2) + 2) % 2 ? -1 : 1, D = (a1, v1, a2, v2) => diag(F, uc + a1, v1, uc + a2, v2, 0.1, 0.042), S = (x) => T(F, uc + x, ym, 0.1, yb - ya, 0.046);
            if (pat === 0) { D(-pw, ya, pw, yb); diag(F, uc - pw, yb, uc + pw, ya, 0.1, 0.038); } else if (pat === 1) { S(0); S(-0.335); S(0.335); } else if (pat === 2) { S(0); D(-pw, ya, 0, yb); D(pw, ya, 0, yb); }
            else if (pat === 3) { D(0, ya, pw, ym); D(pw, ym, 0, yb); D(0, yb, -pw, ym); D(-pw, ym, 0, ya); } else { S(0); D(-pw * sg, ya, 0, yb); D(0, ya, pw * sg, yb); } }
          if (arch || fHash(bi, fl, seed, 2) >= SHUT_P) for (const s of [-1, 1]) { const xa = 0.72, xb = bw / 2 - 0.12, ys = y0 + 0.04, yt = y1 + 0.04, ym = (ys + yt) / 2, pat = ID.pat, D = (a1, v1, a2, v2) => diag(F, uc + s * a1, v1, uc + s * a2, v2, 0.12, 0.045);
            if (pat === 0) D(xb, ys, xa, yt); else if (pat === 1) T(F, uc + s * (xa + xb) / 2, ym, 0.12, yt - ys, 0.045); else if (pat === 2) D(xa, ys, xb, yt); else if (pat === 3) { D(xa, ym, xb, yt); D(xa, ym, xb, ys); } else { D(xb, ys, xa, ym); T(F, uc + s * (xa + bw / 2 - 0.09) / 2, ym, bw / 2 - 0.09 - xa + 0.05, 0.12, 0.05); } }
        }
      }
      if (nf > 1) { const n = Math.max(2, Math.floor((W - 0.2) / 0.55 + 0.5)), sp = (W - 0.2) / (n - 1); for (let i = 0; i < n; i++) put(B, -W / 2 + 0.1 + i * sp, FH - 0.11, 0.09, 0.17, 0.18, 0.18, woodC, K.timber); }   // 二楼楼板的梁头：一楼顶上一排
    }
    // 爬墙的常春藤（2026-12-24 再重做，长法和叶子在 vine.js）：墙脚一根主茎往上分叉，越往上越稀；离窗框、墙角、檐口太近就长小一点或停住
    function wallVine() {
      const Rv = rng(1 + Math.floor(seed * 60000) + wi * 131), j = Math.floor(Rv() * (bays + 1));
      const gFoot = (u) => Math.max(gU(u) - 6, Math.min(gR0(u, 0.1), gR0(u, 0.3)));
      const shut = arch ? 0 : 0.14;   // 方窗有百叶：让开一点（老房子的藤会爬到百叶边上）
      const aw = []; for (let bi = 0; bi < bays; bi++) if (awn(bi)) aw.push(-W / 2 + 0.5 + (bi + 0.5) * bw);   // 店面的遮阳棚
      const room = (u, v) => { let r = Math.min(W / 2 - 0.04 - Math.abs(u), H - 0.72 - v); for (const uc of aw) if (Math.abs(v - FH * 0.9) < 1.1) r = Math.min(r, Math.abs(u - uc) - bw / 2 - 0.1); for (const [uc, w, a, b] of opens) { const x = Math.abs(u - uc) - w - 0.12 - shut, y = Math.max(a - 0.2 - v, v - b - 0.24); r = Math.min(r, x > 0 && y > 0 ? Math.hypot(x, y) : Math.max(x, y)); } return r; };
      // 根：两扇窗中间（或墙角）那几条，挑一条从墙脚往上最通的
      let best = null; for (let k = 0; k <= bays; k++) { const q = (j + k) % (bays + 1), u = Math.max(-W / 2 + 0.6, Math.min(W / 2 - 0.6, -W / 2 + 0.5 + q * bw)); if (ctx.nearOther(...outAt(u, 0.7), hi)) continue; const g = gFoot(u); let up = 0; while (up < 6 && room(u, g + 0.3 + up) > 0.12) up += 0.3; if (g > -FH * 1.6 && (!best || up > best[2] + 1.2)) best = [u, g, up]; }
      if (!best || best[2] < 1.5) return;   // 夹在两栋楼的缝里、或一点空墙都没有：不长
      const [u0, g0] = best, vm = g0 + (H - 0.8 - g0) * (0.6 + 0.4 * Rv());
      const off = (v) => (v < 0.72 ? 0.085 : v > 1 && Math.abs(v / FH - Math.round(v / FH) - 0.03) * FH < 0.3 ? 0.06 : 0.008);   // 勒脚、线脚凸出来的地方：藤也往外让一点，不会被石头盖住
      const list = growIvy(Rv, u0, g0, vm, room, Math.min(110, Math.round(16 + 11 * (vm - g0))));
      if (list.filter((c) => c.k > 0).length < 14 || Math.max(...list.map((c) => c.v)) - g0 < 2.6) return;   // 长不开的小苗不要：贴在墙上像插了一根树枝
      for (const c of list) {
        const ca = Math.cos(c.a), sa = Math.sin(c.a), dx = xs * c.du, st = ivyStem(c.sh, (dx * ca + c.dv * sa) / c.s, (c.dv * ca - dx * sa) / c.s, c.w / c.s, c.k);
        put(out.vine, c.u, c.v, off(c.v), c.s, c.s, 0.4 + 0.6 * c.k, st, st.kind, c.a);
      }
      for (const c of farIvy(list)) { const st = ivyStem(c.sh, 0, 0, 0, Math.min(1, c.k + 0.12)); put(out.vineF, c.u, c.v, off(c.v), c.s * 1.22, c.s * 1.22, 0.4 + 0.6 * c.k, st, st.kind, c.a); }
    }
    const f32 = pack;
    const res = { fine: f32(out.fine), vine: f32(out.vine), vineF: f32(out.vineF), nOriel, box: f32(out.box), boxS: f32(out.boxS), arch: f32(out.arch), flower: f32(out.flower), flowerC: f32(chipsOf(out.flower)), band: f32(out.band), mid: f32(out.mid), nBalc, nStairs, nShut, nDoor, isArch: arch };
    cache.set(key, res);
    return res;
  }
  // 老虎窗（第 3 段）：尖顶房子前后两面屋顶（四坡顶的 ±z 两面）各开 1~3 个；小屋身（墙色）+ 小尖顶（屋顶色的石板瓦，转 45 度的方块，下半截埋在屋身里）+ 白石窗框 + 深蓝玻璃 + 窗台。
  //   屋顶跟房子那段一样：底 (w+0.6)×(d+0.6)、高 rh＝roofH(h)（一般 min(w,d)×0.38+1，圣米歇尔山式更陡）、屋脊在中间；老虎窗正面站在坡上 28% 高的地方，屋身往屋里伸到坡面盖过它为止
  const roofCache = new Map(), roofFar = new Map();
  function roofParts(hi, lite = false) {   // lite：90 m 外用的省面版（屋身、整块的小尖顶、窗框、玻璃）
    const CC = lite ? roofFar : roofCache;
    if (CC.has(hi)) return CC.get(hi); if (MSM_HOUSES.has(allHouses[hi])) return null;   // 主岛的老虎窗在 roof.js，这里只剩亚丝娜家
    const h = allHouses[hi], both = []; let out = []; const rh = roofH(h), Wr = h.w + 0.6, Dr = h.d + 0.6, k = rh / (Dr / 2);   // k＝坡度（每往里 1 m 高多少）
    const c = Math.cos(h.yaw), sn = Math.sin(h.yaw), wallC = new THREE.Color(HOUSE_COL[hi * 3], HOUSE_COL[hi * 3 + 1], HOUSE_COL[hi * 3 + 2]);
    const roofC = new THREE.Color(...HOUSE_ROOF[hi]), frameC = TRIM0.clone().lerp(wallC, 0.25);
    const t = 0.28, ys = h.top + t * rh, zs = (0.5 - 0.5 * t) * Dr, Dd = Math.min(zs - 0.3, Math.max(2.2, 2.4 / k));   // 屋身往里伸多深：背后那头要埋进坡里
    const n = Math.max(1, Math.min(3, Math.floor((Wr * (0.5 - 0.25 * t) * 2 - 1) / 3.4)));
    if (rh < 3.2 || Dd < 1.6 || !h.floors) { CC.set(hi, null); return null; }
    for (const s of [-1, 1]) {
      out = []; both.push(out);
      q.setFromEuler(e.set(0, -h.yaw + (s > 0 ? 0 : Math.PI), 0));
      const at = (lx, y, lzOut, sx, sy, sz, col, kind, rz = 0) => {   // lzOut：离屋脊往外多远（沿这面坡的外方向）
        const lz = s * lzOut;
        m4.compose(pv.set(h.x + lx * c - lz * sn, y, h.z + lx * sn + lz * c), rz ? q2.setFromEuler(e2.set(0, -h.yaw + (s > 0 ? 0 : Math.PI), rz, 'YXZ')) : q, sv.set(sx, sy, sz));
        push(out, col, 0, kind);   // 屋顶上的不吃路灯光
      };
      for (let j = 0; j < n; j++) {
        const lx = n === 1 ? 0 : (j / (n - 1) - 0.5) * Math.min(Wr * 0.5, (n - 1) * 3.4);
        at(lx, ys + 0.6, zs - Dd / 2, 1.5, 1.6, Dd, wallC, K.plain);                                 // 屋身（下面 0.2 m 埋在坡里）
        if (lite) {
          at(lx, ys + 1.4, zs - Dd / 2 + 0.1, 1.2, 1.2, Dd + 0.2, roofC, K.slate, Math.PI / 4); at(lx, ys + 0.7, zs + 0.03, 1.02, 1.12, 0.07, frameC, K.stone); at(lx, ys + 0.7, zs + 0.055, 0.78, 0.88, 0.04, WHITE, K.glass);
          at(lx, ys + 1.2, zs + 0.13, 0.9, 0.9, 0.1, wallC, K.plain, Math.PI / 4);
          continue;
        }
        // 小尖顶（2026-12-22 重做：以前是一整个转 45 度的石板方块，正面看是一块黑菱形）：墙色的山墙（转 45 度的方块）+ 两片石板坡 + 前沿两条白石封檐板
        at(lx, ys + 1.38, zs - Dd / 2, 1.06, 1.06, Dd - 0.02, wallC, K.plain, Math.PI / 4);
        for (const g of [-1, 1]) {
          at(lx + g * 0.455, ys + 1.4 + 0.375, zs - Dd / 2 + 0.12, 1.3, 0.08, Dd + 0.3, roofC, K.slate, -g * s * Math.PI / 4);
          at(lx + g * 0.425, ys + 1.4 + 0.345, zs + 0.24, 1.24, 0.13, 0.07, frameC, K.stone, -g * s * Math.PI / 4);
        }
        at(lx, ys + 0.7, zs + 0.03, 1.02, 1.12, 0.07, frameC, K.stone);                              // 窗框
        at(lx, ys + 0.7, zs + 0.055, 0.78, 0.88, 0.04, WHITE, K.glass);                              // 玻璃（深蓝；十字窗棂画在上面）
        at(lx, ys + 0.12, zs + 0.07, 1.2, 0.08, 0.14, frameC, K.stone);                              // 窗台
      }
    }
    const res = both.map(pack);   // [朝 -z 的那面坡, 朝 +z 的那面坡]
    CC.set(hi, res);
    return res;
  }
  // 烟囱的帽沿和陶管（烟囱本身是 map.js 房子那段的一个盒子，帽是画的）：帽下面一圈白石凸出来、顶上一两根赤陶烟管
  //   chims＝[x, 底 y, z, 高, 朝向, 宽 x, 宽 z]（房子那段记下来的）
  const chimCache = new Map(), chimGrid = new Map();
  chims.forEach((cm, ci) => { const k = `${Math.floor(cm[0] / GS)},${Math.floor(cm[2] / GS)}`; if (!chimGrid.has(k)) chimGrid.set(k, []); chimGrid.get(k).push(ci); });
  function chimParts(ci) {
    if (chimCache.has(ci)) return chimCache.get(ci);
    const [x, y, z, hh, yaw, sx, sz] = chims[ci], out = [], c = Math.cos(yaw), sn = Math.sin(yaw), top = y + hh;
    q.setFromEuler(e.set(0, -yaw, 0));
    m4.compose(pv.set(x, top - 0.27, z), q, sv.set(sx + 0.2, 0.13, sz + 0.2)); push(out, TRIM0, 0, K.stone);
    for (const o of sz >= 1.15 ? [-0.26, 0.26] : [0]) { m4.compose(pv.set(x - o * sz * sn, top + 0.2, z + o * sz * c), q, sv.set(0.26, 0.42, 0.26)); push(out, CLAY, 0, K.plain); }
    const res = pack(out);
    chimCache.set(ci, res);
    return res;
  }
  // 主街门口的小壁灯：夜里的灯晕、灯后面墙上一小圈亮（位置跟 wallParts 里搭的灯一样；要在 map.js「夜晚的灯光」那段之前登记）
  let nDoorLamps = 0;
  for (const [hi, wi] of AV_FRONT) {
    const h = allHouses[hi], seed = HOUSE_FAC[hi * 3 + 2], { g0 } = houseFloors(h), b0 = h.base + g0, W = wi < 2 ? h.w : h.d, half = wi < 2 ? h.d / 2 : h.w / 2;
    const k4 = hi * 4, [gL, gR] = wi === 0 ? [HOUSE_GC[k4 + 2], HOUSE_GC[k4 + 3]] : [HOUSE_GC[k4], HOUSE_GC[k4 + 1]];
    const bays = Math.max(1, Math.floor((W - 1) / 2.7)), bw = (W - 1) / bays, c = Math.cos(h.yaw), sn = Math.sin(h.yaw), sg = wi === 0 ? 1 : -1, nx = -sn * sg, nz = c * sg;
    for (let bi = 0; bi < bays; bi++) {
      const t = Math.min(1, Math.max(0, (0.5 + (bi + 0.5) * bw) / W));
      if (!ctx.doorIs(hi, wi, bi)) continue;
      const uc = -W / 2 + 0.5 + (bi + 0.5) * bw;
      for (const s of [-1, 1]) {
        const u = uc + s * (0.62 + 0.46), lz = sg * (half + 0.2), x = h.x + u * c - lz * sn, z = h.z + u * sn + lz * c;
        { const yaw = Math.atan2(nz, nx); NIGHT.halos.push([x, b0 + 2.02, z, 1.5, LAMP_WARM, { k: 'door', yaw }]); NIGHT.fix.push({ k: 'door', x, y: b0 + 2.02, z, yaw, s: 1 }); }
        nDoorLamps++;
      }
    }
  }
  // 房子按 50 m 一格分格（只要有层数、会画窗的）
  const grid = new Map();
  allHouses.forEach((h, i) => {
    if (!HOUSE_FAC[i * 3]) return;
    const k = `${Math.floor(h.x / GS)},${Math.floor(h.z / GS)}`;
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  });
  function chipsOf(a) { const o = []; for (let k = 0; k < a.length; k += PART_N) if (CHIP_KIND.has(Math.round(a[k + 20]))) for (let i = 0; i < PART_N; i++) o.push(a[k + i]); return o; }
  const ZERO = { flowerC: 0, flowerM: 0, flowerK: 0, flowerD: 0, walls: 0, bandWalls: 0, roofs: 0, balconies: 0, stairs: 0, doors: 0, chimneys: 0, box: 0, boxS: 0, arch: 0, flowerN: 0, flowerF: 0, vine: 0, vineL: 0, flower: 0, oriels: 0, over: 0, maxD: 0 };   // flower＝花一共几束（近的整束 flowerN + 远的省面版 flowerF）
  const stats = { ...ZERO, rebuilds: 0, doorLamps: nDoorLamps, tris: 0 };
  function append(name, arr, tier) {
    const im = meshes[name], pk = arr.pk, n = pk.n, at = stats[name];
    if (!n) return;
    if (at + n > CAP[name]) { stats.over += n; return; }
    const s = POOL[name].cap < at + n ? grow(name, at + n) : POOL[name]; if (!at) s.L.length = 0;
    s.M.set(pk.M, at * 16); s.C.set(pk.C, at * 3); s.NL.set(pk.NL, at); s.KD.set(pk.KD, at); s.T.fill(tier, at, at + n); s.L.push(pk, at);   // 每个零件的球等 pick 才算，重搭这一下不多花时间
    stats[name] = at + n;
  }
  // 只送看得到的（2026-12-26）：上面搭好的先放在 POOL（记忆体里），画之前一个个挑：整个在画面外的、离得太远或太近而每个像素都会被点阵丢掉的（见 PART_DIST），不送显卡
  //   以前一面墙只要有一角进了 24 米，整面墙的花箱都送最细的那版；镜头两旁、背后多搭的那一圈也照样送。一格白送二、三十万片，画面一模一样
  //   照「再走 PMV 米、再转 PTA 弧度也够用」挑，超过才重挑；挑出来的跟上次一样就不用重传
  const POOL = {}, POOL_W = [['M', 16], ['C', 3], ['NL', 1], ['KD', 1], ['T', 1], ['B', 4]], PMV = 0.6, PTA = 0.05;
  function grow(name, need) { const o = POOL[name], cap = Math.min(CAP[name], Math.max(need, o ? o.cap * 2 : 0)), s = POOL[name] = { cap, on: new Uint8Array(cap), n: -1, L: o ? o.L : [] }; for (const [k, w] of POOL_W) { s[k] = new Float32Array(cap * w); if (o) s[k].set(o[k]); } return s; }
  for (const [k, n] of Object.entries({ box: 16384, boxS: 2048, arch: 1024, flowerN: 256, flowerC: 256, flowerM: 512, flowerK: 256, flowerD: 256, flowerF: 512, vine: 1024, vineL: 4096 })) grow(k, n);   // 先开够平常用的，不够再加倍
  const BOX3 = {}; for (const k in meshes) { const p = meshes[k].geometry.attributes.position, b = new THREE.Box3().setFromBufferAttribute(p), c = b.getCenter(new THREE.Vector3()), h = b.getSize(new THREE.Vector3()).multiplyScalar(0.5); BOX3[k] = [c.x, c.y, c.z, h.x, h.y, h.z]; }
  // 每个零件的球（中心、半径）：花会摇、每箱高矮不同，藤的茎长在颜色那三个数里（见 vine.js）→ 都多留一点
  function balls(name, pk) {
    const g = name === 'boxS' ? 'box' : name === 'flowerF' || name === 'flowerC' || name === 'flowerM' || name === 'flowerK' || name === 'flowerD' ? 'flowerN' : name === 'vineL' ? 'vine' : name, key = 'B' + g; if (pk[key]) return pk[key];
    const [cx, cy, cz, hx, hy, hz] = BOX3[g], M = pk.M, B = new Float32Array(pk.n * 4), pad = g === 'flowerN' ? 0.3 : g === 'vine' ? 0.8 : 0.02, mul = g === 'flowerN' || g === 'vine' ? 1.4 : 1;
    for (let i = 0; i < pk.n; i++) {
      const o = i * 16, s2 = (k) => M[k] * M[k] + M[k + 1] * M[k + 1] + M[k + 2] * M[k + 2], sx = s2(o); let R = Math.sqrt(sx * hx * hx + s2(o + 4) * hy * hy + s2(o + 8) * hz * hz) * mul;   // 不用 Math.hypot：慢好几倍
      if (g === 'vine') R = Math.max(R, Math.sqrt(sx) * 1.1 * Math.hypot(pk.C[i * 3 + 1], pk.C[i * 3 + 2]));
      B[i * 4] = M[o] * cx + M[o + 4] * cy + M[o + 8] * cz + M[o + 12]; B[i * 4 + 1] = M[o + 1] * cx + M[o + 5] * cy + M[o + 9] * cz + M[o + 13]; B[i * 4 + 2] = M[o + 2] * cx + M[o + 6] * cy + M[o + 10] * cz + M[o + 14]; B[i * 4 + 3] = R + pad;
    }
    let x0 = 1e9, y1 = -1e9, z0 = 1e9, x1 = -1e9, y0 = 1e9, z1 = -1e9; for (let i = 0; i < B.length; i += 4) { const r = B[i + 3]; x0 = Math.min(x0, B[i] - r); x1 = Math.max(x1, B[i] + r); y0 = Math.min(y0, B[i + 1] - r); y1 = Math.max(y1, B[i + 1] + r); z0 = Math.min(z0, B[i + 2] - r); z1 = Math.max(z1, B[i + 2] + r); } pk[key + 'b'] = [x0, y0, z0, x1, y1, z1];   // 这一串（一面墙的）整个占多大
    return (pk[key] = B);
  }
  // 这一面墙的零件整个躲在别的房子（或山）后面吗（2026-12-28）：leaf.js 的房子盒子只算到屋檐，保守；照「镜头再走 PMV 米也还是看不到」留余地
  const HC = ctx.CUT, gone = (cam, b, ex, ey, ez) => { if (!HC || !HC.on || !b) return false; const d = Math.hypot(Math.max(b[0] - ex, 0, ex - b[3]), Math.max(b[2] - ez, 0, ez - b[5])); if (d < 10) return false; const p = 0.3 + (d - 9) * 0.067; return HC.behind(cam, b[0] - p, b[4] + 0.3 + 0.4 * p, b[2] - p, b[3] + p, b[5] + p); };
  const pVP = new THREE.Matrix4(), pPl = new Float32Array(20), pAt = new THREE.Vector3(1e9, 0, 0), pPr = new Float32Array(16), pQ = new THREE.Quaternion(), pQ1 = new THREE.Quaternion(), pickS = { ms: 0, n: 0 }; let pForce = true;
  function pick(cam, all = false) {   // 画整座城之前叫（镜头已经摆好）。all＝全部都送（检查用：跟挑过的逐点比）
    if (!stats.rebuilds) return; cam.updateMatrixWorld(); pQ1.setFromRotationMatrix(cam.matrixWorld); const W = cam.matrixWorld.elements, ex = W[12], ey = W[13], ez = W[14], pe = cam.projectionMatrix.elements;
    let same = !pForce && !all && (ex - pAt.x) ** 2 + (ey - pAt.y) ** 2 + (ez - pAt.z) ** 2 < PMV * PMV && Math.abs(pQ1.dot(pQ)) > Math.cos(PTA / 2); for (let i = 0; same && i < 16; i++) if (Math.abs(pPr[i] - pe[i]) > 0.004) same = false; if (same) return;
    const t0 = performance.now(), force = pForce; pForce = all; pAt.set(ex, ey, ez); pQ.copy(pQ1); pPr.set(pe);
    const e = pVP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements; for (let p = 0, k = 0; p < 5; p++) { const a = p >> 1, s = p & 1 ? -1 : 1; for (let i = 0; i < 4; i++) pPl[k++] = e[i * 4 + 3] + s * e[i * 4 + a]; const L = Math.hypot(pPl[k - 4], pPl[k - 3], pPl[k - 2]); for (let i = 1; i < 5; i++) pPl[k - i] /= L; }   // 左右、上下、近
    for (const name in meshes) {
      const s = POOL[name], n = stats[name], im = meshes[name], { on, B, T } = s, near = name === 'flowerD' ? CHIP_FAR * Math.max(1, pe[5] / 1.732) : 1e9; if (force) s.G = []; for (let i = 0; i < s.L.length; i += 2) { const pk = s.L[i], g = name === 'boxS' ? 'box' : name === 'flowerF' || name === 'flowerC' || name === 'flowerM' || name === 'flowerK' || name === 'flowerD' ? 'flowerN' : name === 'vineL' ? 'vine' : name; B.set(balls(name, pk), s.L[i + 1] * 4); s.G.push(s.L[i + 1] + pk.n, pk['B' + g + 'b']); } s.L.length = 0; let m = 0, diff = force || s.n !== n, gi = 0, ge = 0, hide = false;
      for (let i = 0; i < n; i++) {
        while (i >= ge && gi < s.G.length) { ge = s.G[gi]; if (i < ge) hide = !all && gone(cam, s.G[gi + 1], ex, ey, ez); gi += 2; } if (hide) { if (on[i]) { on[i] = 0; diff = true; } continue; }
        const x = B[i * 4], y = B[i * 4 + 1], z = B[i * 4 + 2], R = B[i * 4 + 3], d = Math.sqrt((x - ex) * (x - ex) + (y - ey) * (y - ey) + (z - ez) * (z - ez)), q = PD[T[i]]; let v = d - R - PMV < q[1] && d + R + PMV > q[2] && d - PMV < near ? 1 : 0; if (all) v = 1;
        else if (v) { const lim = -(R + PMV + (d + R) * PTA); for (let p = 0; p < 20; p += 4) if (pPl[p] * x + pPl[p + 1] * y + pPl[p + 2] * z + pPl[p + 3] < lim) { v = 0; break; } }
        if (name === 'box' && v && on[i]) v = on[i]; if (on[i] !== v) { on[i] = v; diff = true; } m += v;
      }
      if (name === 'box' && !all) { const M = s.M; for (let i = 0; i < n; i++) if (on[i]) { const o = i * 16, x = ex - M[o + 12], y = ey - M[o + 13], z = ez - M[o + 14], v = x * x + y * y + z * z < 64 ? 1 : 2 + (x * M[o] + y * M[o + 1] + z * M[o + 2] > 0 ? 0 : 2) + (x * M[o + 4] + y * M[o + 5] + z * M[o + 6] > 0 ? 0 : 1); if (on[i] !== v) { on[i] = v; diff = true; } } }   // 1＝五面、2～5＝三面的那四种
      s.n = n; if (!diff) continue;
      if (name === 'box') { spread(s, n, im, all); continue; }
      const A = [im.instanceMatrix, im.instanceColor, im.geometry.attributes.aNL, im.geometry.attributes.aKind, im.geometry.attributes.aTr], F = [s.M, s.C, s.NL, s.KD, s.T];
      for (let k = 0; k < 5; k++) { const w = A[k].itemSize, to = A[k].array, from = F[k]; let o = 0; for (let i = 0; i < n;) { if (!on[i]) { i++; continue; } let j = i + 1; while (j < n && on[j]) j++; to.set(from.subarray(i * w, j * w), o); o += (j - i) * w; i = j; } A[k].clearUpdateRanges(); if (m) { A[k].addUpdateRange(0, m * w); A[k].needsUpdate = true; } }   // 一段一段拷，先后次序不变
      im.count = m; im.visible = m > 0;
    }
    pickS.ms = +(performance.now() - t0).toFixed(2); pickS.n++;
  }
  function spread(s, n, im, all) {   // 盒子照 on 里的号码分到五个网格
    const T = [im, ...SIDES], A = T.map((m) => [m.instanceMatrix, m.instanceColor, m.geometry.attributes.aNL, m.geometry.attributes.aKind, m.geometry.attributes.aTr]), a = A.map((q) => q.map((e) => e.array)), c = [0, 0, 0, 0, 0], { on, M, C, NL, KD, T: tr } = s;
    for (let i = 0; i < n; i++) { let v = on[i]; if (!v) continue; v = all ? 0 : v - 1; if (v && c[v] >= 16000) v = 0; const q = a[v], k = c[v]++; let p = q[0], o = k * 16, f = i * 16; for (let e = 0; e < 16; e++) p[o + e] = M[f + e]; p = q[1]; o = k * 3; f = i * 3; p[o] = C[f]; p[o + 1] = C[f + 1]; p[o + 2] = C[f + 2]; q[2][k] = NL[i]; q[3][k] = KD[i]; q[4][k] = tr[i]; }
    T.forEach((m, v) => { m.count = c[v]; m.visible = c[v] > 0; for (const e of A[v]) { e.clearUpdateRanges(); if (c[v]) { e.addUpdateRange(0, c[v] * e.itemSize); e.needsUpdate = true; } } });
  }
  let lastS = 0;
  window.__partsCast = (on) => { meshes.boxS.castShadow = on; SHADOW.markDirty(); };   // 检查用：零件投不投影子（拍开 / 关两张比）
  // 只搭镜头看得到的那一圈（2026-12-22：省下来的三角面拿去把看得到的房子做细）：dir＝镜头朝哪、half＝画面半对角几弧度，另外多留 TURN + 0.12 弧度；
  //   镜头转过 TURN 就重搭。不给 dir＝四面八方都搭（检查用、进出门用）
  let todo = null, warmN = 0;   // 空闲时先把附近 130 m 内每面墙的零件算好（算一栋要零点几毫秒，等转头时才一次算几十栋会顿一下）：近的先算，每帧最多花 1.2 毫秒
  function idle(pc) {
    if (!todo) {
      todo = []; const gx = Math.floor(pc.x / GS), gz = Math.floor(pc.z / GS), r = Math.ceil((R_BAND + 20) / GS), lim = (R_BAND + 20) ** 2;
      for (let i = gx - r; i <= gx + r; i++) for (let j = gz - r; j <= gz + r; j++) for (const hi of grid.get(`${i},${j}`) || []) {
        const h = allHouses[hi], d2 = (pc.x - h.x) ** 2 + (pc.z - h.z) ** 2;
        if (d2 < lim && !(cache.has(hi * 4) && cache.has(hi * 4 + 1) && cache.has(hi * 4 + 2) && cache.has(hi * 4 + 3))) todo.push([d2, hi]);
      }
      todo.sort((a, b) => b[0] - a[0]);   // 最近的放最后（从尾巴拿）
    }
    const t0 = performance.now();
    while (todo.length && performance.now() - t0 < 1.2) { const hi = todo.pop()[1]; for (let wi = 0; wi < 4; wi++) wallParts(hi, wi); if (HOUSE_ROOF[hi]) { roofParts(hi); roofParts(hi, true); } warmN++; }
  }
  const TURN = 0.3, builtDir = new THREE.Vector3(), camDir = new THREE.Vector3(); let builtHalf = 9;
  function rebuild(pc, dir = null, half = 9) {
    const t0 = performance.now(), lim = half + TURN + 0.12, any = !dir || lim >= Math.PI;
    if (dir) builtDir.copy(dir); builtHalf = dir ? half : 9;
    todo = null;   // 换了地方：等下从头排一次「先算好哪些墙」
    const MG = MOVE + 1;   // 重搭以前镜头最多再走这么远：这段路上可能看得到的都要先放好
    const seen = (dx, dy, dz, rad) => {   // (dx, dy, dz)＝镜头减去那栋的中心；rad＝那栋的半径
      if (any) return true;
      const L = Math.hypot(dx, dy, dz); if (L < rad + MG + 3) return true;
      return Math.acos(Math.max(-1, Math.min(1, -(dx * dir.x + dy * dir.y + dz * dir.z) / L))) < lim + Math.asin((rad + MG) / L);
    };
    const need = (t, d0, d1) => d0 - MG < PD[t][1] && d1 + MG > PD[t][2];   // 这一圈（t）在「离镜头 d0 ~ d1 米」这一段里，走 MG 米以内会不会看得到
    PARTS_U.uPC.value.copy(pc);
    Object.assign(stats, ZERO); stats.rebuilds++;
    const RB2 = (R_BAND + MG + 14) ** 2, gx = Math.floor(pc.x / GS), gz = Math.floor(pc.z / GS), r = Math.ceil((R_BAND + MG + 14) / GS);
    for (let i = gx - r; i <= gx + r; i++) for (let j = gz - r; j <= gz + r; j++) {
      const list = grid.get(`${i},${j}`);
      if (!list) continue;
      for (const hi of list) {
        const h = allHouses[hi], dx = pc.x - h.x, dy = pc.y - (h.base + (h.top - h.base) / 2), dz = pc.z - h.z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > RB2) continue;
        if (!seen(dx, dy, dz, Math.hypot(h.w, h.d, h.top - h.base) / 2 + 4)) continue;
        const c = Math.cos(h.yaw), sn = Math.sin(h.yaw), hx = dx * c + dz * sn, hz = -dx * sn + dz * c;   // 镜头在这栋自己的座标里
        // 屋顶那一截离镜头最近、最远几米（老虎窗、屋脊用）
        const rh = roofH(h), ox = Math.max(0, Math.abs(hx) - h.w / 2 - 0.5), oz = Math.max(0, Math.abs(hz) - h.d / 2 - 0.5), oy = Math.max(0, h.top - pc.y, pc.y - h.top - rh - 1);
        const r0 = Math.hypot(ox, oz, oy), r1 = Math.hypot(Math.abs(hx) + h.w / 2, Math.abs(hz) + h.d / 2, Math.max(Math.abs(pc.y - h.top), Math.abs(pc.y - h.top - rh)));
        if (HOUSE_ROOF[hi]) for (const t of [PT.roof, PT.roofL]) { if (!need(t, r0, r1)) continue; const rp = roofParts(hi, t === PT.roofL); if (!rp) continue;
          const hd = (h.d + 0.6) / 2, zl = -dx * Math.sin(h.yaw) + dz * Math.cos(h.yaw), up = (pc.y - h.top - rh) * hd, LN = Math.hypot(rh, hd);   // 镜头在这面坡的外面（或只埋进去不到 1.8 m：老虎窗是凸出来的；再留 MG 米的余地）、或从檐外仰看露出来的，才搭
          rp.forEach((a, k) => {
            const sg = k ? 1 : -1, dn = (sg * zl * rh + up) / LN, out = ((sg * zl - hd) * hd + (h.top - pc.y) * rh) / LN;   // 离这面坡的平面几米（负的＝在坡下面）、顺着坡往外离屋檐几米
            if (dn > -2.4 - MG || dn > -3.4 * Math.max(0, out + MG + 1)) { append('box', a, t); stats.roofs++; }   // 站在街上仰看：小窗凸出坡面约 1.8 m，离屋檐够远就会从檐上面露出来（2026-12-23：以前要走近才冒出来）
          });
        }   // 老虎窗
        if (Math.abs(hx) < h.w / 2 && Math.abs(hz) < h.d / 2 && pc.y > h.base - 1 && pc.y < h.top + 1) continue;   // 镜头在这栋屋里（亚丝娜家）：外墙零件不搭，不然窗框、百叶挡在室内的窗外
        for (let wi = 0; wi < 4; wi++) {
          // 墙外的方向（房子自己的座标）、镜头离这面墙的平面几米（负的＝在墙后面）、沿墙偏几米
          const n = wi === 0 ? hz - h.d / 2 : wi === 1 ? -hz - h.d / 2 : wi === 2 ? hx - h.w / 2 : -hx - h.w / 2, t = Math.abs(wi < 2 ? hx : hz), hw = (wi < 2 ? h.w : h.d) / 2;
          if (n < -MG) continue;   // 背对镜头、走几步也绕不到正面
          const y0 = Math.max(0, pc.y - h.top - 1, h.base - 3 - pc.y), nn = Math.max(0, Math.abs(n) - 1.4), d0 = Math.hypot(Math.max(0, t - hw), nn, y0);
          if (!need(PT.band, d0, 1e9)) continue;
          const d1 = Math.hypot(t + hw, n, Math.max(Math.abs(pc.y - h.top), Math.abs(pc.y - h.base))), P = wallParts(hi, wi);
          stats.maxD = Math.max(stats.maxD, d0);   // 搭了零件的墙最远离多远（检查用）
          append('box', P.band, PT.band); stats.bandWalls++;
          if (need(PT.mid, d0, d1)) append('boxS', P.mid, PT.mid);
          if (need(PT.vine, d0, d1)) append('vine', P.vine, PT.vine);
          if (need(PT.vineM, d0, d1)) append('vineL', P.vine, PT.vineM);
          if (need(PT.vineF, d0, d1)) append('vineL', P.vineF, PT.vineF);
          if (need(PT.fine, d0, d1)) append('box', P.fine, PT.fine);
          if (need(PT.near, d0, d1)) {
            stats.oriels += P.nOriel; append('box', P.box, PT.near); append('boxS', P.boxS, PT.near); append('arch', P.arch, PT.near);
            if (need(PT.flowerN, d0, d1)) append('flowerN', P.flower, PT.flowerN); if (need(PT.flowerK, d0, d1)) { append('flowerK', P.flower, PT.flowerK); append('flowerD', P.flowerC, PT.flowerD); } if (need(PT.flowerC, d0, d1)) append('flowerC', P.flowerC, PT.flowerC);
            if (need(PT.flowerF, d0, d1)) append('flowerF', P.flower, PT.flowerF); if (need(PT.flowerM, d0, d1)) append('flowerM', P.flower, PT.flowerM);
            stats.walls++; stats.balconies += P.nBalc; stats.stairs += P.nStairs; stats.doors += P.nDoor;
          }
        }
      }
    }
    const rc = Math.ceil((R_MID + MG) / GS), RM2 = (R_MID + MG) ** 2;
    for (let i = gx - rc; i <= gx + rc; i++) for (let j = gz - rc; j <= gz + rc; j++) {
      const list = chimGrid.get(`${i},${j}`);
      if (!list) continue;
      for (const ci of list) { const cm = chims[ci], dx = pc.x - cm[0], dy = pc.y - cm[1], dz = pc.z - cm[2]; if (dx * dx + dy * dy + dz * dz <= RM2 && seen(dx, dy, dz, 2)) { append('boxS', chimParts(ci), PT.mid); stats.chimneys++; } }
    }
    stats.tris = 0; stats.flower = stats.flowerN + stats.flowerF + stats.flowerM + stats.flowerK;
    for (const name in meshes) {
      const im = meshes[name]; im.visible = im.count > 0 && stats[name] > 0; stats.tris += stats[name] * TRIS[name];   // 送哪几个给显卡：画之前 pick 才挑
    }
    pForce = true;
    if (meshes.boxS.castShadow && (stats.boxS || lastS)) SHADOW.markDirty();   // 会投影子的零件换了一批：影子下一帧重画一次（平常没开投影子，见上面）
    lastS = stats.boxS;
    stats.ms = +(performance.now() - t0).toFixed(1);   // 重搭一次花了几毫秒（第一次要算零件，比较久）
  }
  // 镜头停住没有：停住 → uPK 约 1 秒升到 60 以上；走动 → 约 0.3 秒降回 1（uPK 见 PART_COV_GLSL）
  let kS = 0, kT = -1, kHold = null; const kP = new THREE.Vector3(1e9, 0, 0);
  function settle(p, hold) {
    if (hold !== undefined) kHold = hold; const now = performance.now(), dt = Math.min(0.1, Math.max(0.001, (now - kT) / 1000)); kT = now;
    const v = kP.distanceTo(p) / dt; kP.copy(p); const to = v < 0.25 ? 1 : 0; kS += (to - kS) * (1 - Math.exp(-dt * (to ? 2.4 : 9)));
    PARTS_U.uPK.value = kHold !== null ? kHold : 1 / Math.max(0.015, 1 - kS);
  }
  return {
    R_NEAR, R_MID, R_BAND: R_BAND + MOVE + 1, N: PART_N, CAP, stats, meshes, rebuild, pick, pickS, wallParts, roofParts,   // wallParts / roofParts：素材图鉴找墙用
    forget(hi) { for (let wi = 0; wi < 4; wi++) cache.delete(hi * 4 + wi); },   // 那栋的墙零件重算（PARTS_SKIP 改了以后）
    settle,
    setFlora(FL, U) { Object.assign(FLINK, { FL, time: WIND_U, self: U.uDSelf }); for (const m of [MATS.flower, MATS.ivy]) { m.map = FL.A; m.needsUpdate = true; } },   // map.js：街上的植物盖好、合图拍好以后叫一次
    update(cam) {   // cam＝镜头本身：走远了、转头了、画面变宽了都要重搭
      settle(cam.position);
      cam.getWorldDirection(camDir);
      const t = Math.tan((cam.fov * Math.PI) / 360) / (cam.zoom || 1), half = Math.atan(Math.hypot(t, t * cam.aspect));
      if (cam.position.distanceToSquared(PARTS_U.uPC.value) > MOVE * MOVE || camDir.dot(builtDir) < Math.cos(TURN) || half > builtHalf + 0.06 || builtHalf > 8) rebuild(cam.position, camDir, half);
      else idle(cam.position);
    },
  };
}
