// king.js — 守层王「漣漪蜻王」会动、会出招（扣血、打得到牠的部分在 fight.js）
//   设定（floors/floor-061/boss.md）：沒有咒文、只做三件事：掠水、振翅、俯衝；水面先有漣漪，殺機才到
//   · 出场（2026-12-25）：穹顶的黑暗里先滴下几滴水 → 高处亮起两点青光 → 收起翅膀直直坠下来 → 砸进湖里，水冠炸开、浪打上桥墩和石台、灯被震得忽明忽暗 → 水珠像下雨一样落回来 → 猛地张开翅膀把水雾扫掉、吼一声，名字和 7 条血出来
//   · 平常：面对你、隔着八九米慢慢绕；六只脚三只一组轮流走，踩到水就有一圈漣漪
//   · 出招（每招都有看得懂的前摇）：slam 双爪举高重拍、bite 往后缩再冲上来夹、gust 振翅把水推成一圈圈浪、skim 飞起来贴着水面从你头上掠过去
//   · 星塵招式八招在 kingstar.js，发光的东西在 starfx.js（star）
//   · 这支不碰外面的场景和灯；水面、地板问房间（lair.js：floorAt／ripple）；人在哪由外面告诉（who）
import { aim, lift, when, BOW } from './bladeway.js';
import { LAIR } from './lair.js';
import * as THREE from 'three';
import { buildKing, LEGS, BODY_Y } from './kingbody.js';
import { buildCrash } from './crash.js';
import { starMoves, STAR_MOVES, STAR_NAME } from './kingstar.js';
import { SCORE, dancer } from './kingdance.js'; import { handGuard } from './kinghand.js'; import { morphMove } from './kingmorph.js';

const { PI, sin, cos, abs, min, max, hypot, sqrt, exp, atan2, floor } = Math, TAU = PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, wrap = (a) => atan2(sin(a), cos(a)), bell = (a, b, c, d, x) => ss(a, b, x) * ss(d, c, x);   // bell＝a～b 起来、c～d 下去
export const MOVES = ['slam', 'bite', 'gust', 'skim']; export { STAR_MOVES, STAR_NAME };
const POOL = [['slam', 'bite', 'gust', 'skim'], ['slam', 'bite', 'gust', 'skim', 'trail', 'cross', 'cluster', 'rings', 'warp'], ['slam', 'bite', 'skim', 'trail', 'cross', 'cluster', 'rings', 'warp', 'press', 'beam']];   // 打王的三个阶段各用哪几招（boss.md：六成血以前只有基本招，之后混进星尘招，两成半以后最大的两招也出来）
const HARD = [['trail', 'cross', 'cluster', 'rings', 'warp'], ['trail', 'cross', 'cluster', 'rings', 'warp', 'beam'], ['trail', 'cross', 'cluster', 'rings', 'warp', 'press', 'beam']];   // 困難模式：一开始就只放星空那几招（2026-12-27）
export const HK = { gap: 0.75, stun: 2.25, trio: 0.55, turn: 1.4 };   // 可以临时改来试（bug/botfast.cjs）。trio＝三个人一起打：两招之间的停顿再剩几成、turn＝转身快几倍（2026-12-27）
//   gap、stun＝   // 困難：两招之间的停顿剩几成；跌倒趴着少几秒（普通一共 4.5 秒，减半）
const FAR = { slam: 11.5, bite: 13, trail: 13.5, cross: 13.5, cluster: 13.5, rings: 15 }, AIR = { skim: 1, rise: 1, rings: 1, press: 1, die: 1 }, CUT = { slam: 1, bite: 1, gust: 1, trail: 1, cross: 1, cluster: 1 };   // CUT＝打到一半可以被打断的招（在天上的、挪移、光束要等做完）
//   // 人离多远以内才用这一招；这几招会离地
export const KING_SIZE = 3, KING_PACE = 0.76;   // 王有多大（2026-12-25 → 放大 3 倍：翅膀张开 48 米、尾巴举起来 18 米高）、动作多快（越大的东西动得越慢，才有重量）
export const KING_NAME = { zh: '漣漪蜻王', en: 'Ripplewing', sub: 'the Lake Strider', bars: 7, hp: 420000 };

// ───────── 水花：一颗颗水珠（拉长成一丝）＋一片水雾 ─────────
export function buildSplash(U, lo = false) {
  const px = { value: 0 }, N = lo ? 260 : 1500, M = lo ? 14 : 40, g = new THREE.InstancedBufferGeometry(), q = new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3), T = N + M; g.setAttribute('position', q); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = T;
  const a = new THREE.InstancedBufferAttribute(new Float32Array(T * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(T * 4), 4); a.setUsage(THREE.DynamicDrawUsage); b.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < T; i++) { a.array[i * 4 + 3] = -99; b.array[i * 4 + 3] = i < N ? 0 : 1; } g.setAttribute('aP', a); g.setAttribute('aV', b);   // aP＝从哪里、几秒开始；aV＝多快、哪一种（小数＝大小）
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U, uPx: px }, vertexShader: /* glsl */`
    attribute vec4 aP, aV; uniform vec4 uKF; uniform float uPx; varying float vTh; varying vec3 vK; varying vec2 vQ; varying vec3 vP; varying float vY;
    void main() { float gs = length(modelMatrix[0].xyz), t = uKF.w - aP.w, mist = step(1.0, aV.w), sz = fract(aV.w), life = mist > 0.5 ? 1.9 : 1.6; vec3 p = aP.xyz + aV.xyz * t * (mist > 0.5 ? (1.0 - 0.32 * t) : 1.0) + vec3(0.0, mist > 0.5 ? 0.0 : -4.9 * t * t, 0.0), v = aV.xyz + vec3(0.0, -9.8 * t, 0.0); vTh = 1.0; float ok = step(0.0, t) * step(t, life) * (mist > 0.5 ? 1.0 : step(uKF.z - 0.05, p.y));
      vec4 e = viewMatrix * modelMatrix * vec4(p, 1.0); vP = (modelMatrix * vec4(p, 1.0)).xyz; if (mist > 0.5) { float s = gs * (0.7 + 2.6 * sz) * (0.55 + 0.9 * t); e.xy += vec2(position.x, position.y * 2.0 - 1.0) * s; } else { vec3 d = mat3(viewMatrix) * v; vec2 w = d.xy / max(length(d.xy), 1e-3), n = vec2(-w.y, w.x); float r = (0.005 + 0.013 * sz * sz) * (0.4 + 0.6 * gs), r0 = r; r = max(r, -e.z * uPx * 0.55); vTh = r0 / r; e.xy += n * position.x * r + w * (position.y - 0.5) * (r * 2.0 + 0.026 * gs * length(v)); }
      vY = p.y - uKF.z + (mist > 0.5 ? (position.y * 2.0 - 1.0) * (0.7 + 2.6 * sz) * (0.55 + 0.9 * t) : 9.0); vY *= gs; vK = vec3(mist, 1.0 - t / life, ok); vQ = position.xy; gl_Position = ok > 0.5 ? projectionMatrix * e : vec4(2.0, 2.0, 2.0, 1.0); }`, fragmentShader: /* glsl */`
    uniform vec4 uKD[2], uKF; uniform vec3 uKC[6]; varying vec3 vK; varying vec2 vQ; varying vec3 vP; varying float vY, vTh;
    void main() { vec2 q = vec2(vQ.x, vQ.y * 2.0 - 1.0); float r = dot(q, q); vec3 V = normalize(cameraPosition - vP); float b = 0.25 + 0.75 * pow(max(dot(-V, uKD[0].xyz), 0.0), 2.0); vec3 c = uKC[0] * uKD[0].w * 0.35 * b + uKC[3] * 1.2 + uKC[4] * 1.4; float a = vK.x > 0.5 ? 0.16 * pow(max(0.0, 1.0 - r), 2.0) * vK.y * (1.0 - pow(vK.y, 9.0)) : 0.60 * max(0.0, 1.0 - r) * smoothstep(0.0, 0.25, vK.y); a *= smoothstep(0.0, 1.1, vY) * vTh; gl_FragColor = vec4(c, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const mesh = new THREE.Mesh(g, m); mesh.name = '王的水花'; mesh.frustumCulled = false; mesh.renderOrder = 8; let i0 = 0, m0 = 0;
  const put = (i, x, y, z, t, vx, vy, vz, s) => { a.array.set([x, y, z, t], i * 4); b.array.set([vx, vy, vz, s], i * 4); };
  // 在 (x, z) 溅起来：n 几颗、up 多高、out 往外多快、fog 几团水雾
  const burst = (x, z, n, up, out, fog = 0, r0 = 0.3, y = 0) => { const t = U.uKF.value.w; n = Math.round(n * (lo ? 0.35 : 1)); for (let k = 0; k < n; k++) { const w = Math.random() * TAU, e = sqrt(Math.random()), h = up * (0.35 + 0.75 * Math.random()), o = out * (0.4 + 0.8 * Math.random()); put(i0, x + cos(w) * r0 * e, y + 0.02, z + sin(w) * r0 * e, t + Math.random() * 0.06, cos(w) * o, h, sin(w) * o, Math.random() * 0.98); i0 = (i0 + 1) % N; } for (let k = 0; k < fog; k++) { const w = Math.random() * TAU; put(N + m0, x + cos(w) * r0, y + 0.3, z + sin(w) * r0, t + k * 0.03, cos(w) * out * 0.35, up * 0.22, sin(w) * out * 0.35, 1 + Math.random() * 0.98); m0 = (m0 + 1) % M; } a.needsUpdate = b.needsUpdate = true; };
  return { mesh, burst, px, drip(x, y, z) { put(i0, x, y, z, U.uKF.value.w, 0, -0.2, 0, 0.93); i0 = (i0 + 1) % N; a.needsUpdate = b.needsUpdate = true; } };   // drip＝从高处掉一滴下来
}

// 这里面的「米」都是王自己的尺寸（跟原本 1 倍的时候一样）；size＝放大几倍、pace＝动作快慢。交给外面的位置（bodies、at）是真的米
export function buildKingAI({ parent, camera, lair: hall, who, size = 1, pace = 1, lo = false, geo = null, light, room = null, sound = null, seed = 5, auto = true, star = null, crack = null }) {
  const K = buildKing({ lo, geo, room, ...(light ? { light } : {}) }), SP = buildSplash(K.U, lo), grav = 9.8 / size / (pace * pace), CR = room ? buildCrash({ K: K.U, room, grav, lo }) : null, G = new THREE.Group(); G.name = '王'; G.scale.setScalar(size); G.add(K.root, SP.mesh); if (CR) G.add(CR.group); parent.add(G);   // grav＝真的重力换成王自己的尺寸和快慢
  const lair = { floorAt: (x, z) => hall.floorAt(x * size, z * size) / size, push: (x, z, a, h, hz, sec) => hall.wave && hall.wave.push(x * size, z * size, a, h, hz, sec), sway: (x, z, a, h, hz, ph) => hall.wave && hall.wave.sway(x * size, z * size, a, h, hz, ph), ripple: (x, z, p, w) => hall.ripple(x * size, z * size, p, w, size) }, MZ = LAIR.KING / size, man = { x: 0, y: 0, z: 0 }, see = () => { const w = who(); if (!w) return null; man.x = w.x / size; man.y = (w.y || 0) / size; man.z = w.z / size; return man; }; K.root.visible = SP.mesh.visible = false;
  const X0 = star || new Proxy({}, { get: () => () => {} });   // 没给特效（用数字检查动作的时候）：叫什么都不做
  // 打王（2026-12-26）：HURT＝哪里、几秒后、会打到人（真的米、真的秒），交给 fight.js 去比对。
  //   泡泡、水柱、星刃、光束、星空球、大浪：一放出来就自己登记，所以看得到的地方＝打得到的地方；爪子、嘴巴、尾巴、翅膀在每一招里各写一行
  //   kind：ball 一颗球、col 一根水柱、ring 往外滚的浪、blade 飞过去的星刃、beam 光束、wind 把人推开；k＝扣掉满血的几成；push＝把人撞多远
  const HURT = [], hurt = (kind, k, o) => { const q = { kind, k, m: S.mode, n: S.n, t: -(o.wait || 0), dur: 0.16, push: 1, ...o }; if (crack) crack(q); if (S.fight && !S.dead) HURT.push(q); return q; }; let ray = null, edge = null;   // crack＝扫到桥墩会不会把石头打碎（rubble.js）
  const X = Object.assign(Object.create(X0), {
    pop(x, y, z, rad, delay = 0, dir = null) { hurt('ball', 0.11, { x, y, z, r: rad * 1.2, wait: delay + 0.03, dur: 0.14, push: 0.5 }); X0.pop(x, y, z, rad, delay, dir); },
    geyser(x, z, R, sec, k, delay = 0, push = 0) { const q = X0.geyser(x, z, R, sec, k, delay, push); if (q) hurt('col', 0.05, { x: q[0], z: q[1], r: 1.0 + R * 0.14, h: R * 1.2, wait: delay + 0.06, dur: 0.30, push: 0.3 }); },
    // 开打的时候星刃要对着人：往旁边挪一点（最多 8 米）、太高的压低，刀刃才真的从人身上扫过；X 形的两把一起挪，形状不变
    blade(x, y, z, yaw, roll, R, v, life = 1.2, k = 1, o = null) { const w = S.fight && !S.dead && !(o && o.high) && who(); if (w) { const c = cos(yaw), s = sin(yaw); if (!edge || edge.n !== S.n || abs(S.t - edge.t) > 0.25) { const y1 = min(y, 6.5), side = (w.x - x) * c - (w.z - z) * s, tn = Math.tan(roll), u = (w.x - x) * s + (w.z - z) * c, a1 = aim(x, y1, z, yaw, roll, R, v, u), yp = y1 + (a1 && u > 0 ? a1.up * lift(when(v, u), a1.th, v) : 0); edge = { n: S.n, t: S.t, d: y1 - y, s: max(-8, min(8, abs(tn) < 0.05 ? side : side - (1 - yp) / tn)) }; } x += c * edge.s; y += edge.d; z -= s * edge.s; }
      const A = aim(x, y, z, yaw, roll, R, v, w ? (w.x - x) * sin(yaw) + (w.z - z) * cos(yaw) : 0), bow = o && o.bow !== undefined ? o.bow : BOW, q = { x, y, z, yaw, roll, R, v, bow, dur: A ? A.th : min(life, 1.25), push: 0.9, high: Boolean(o && o.high), ...(A || {}) }; if (o && o.high) { if (crack) crack({ kind: 'blade', k: 0.22, m: S.mode, n: S.n, t: 0, ...q }); } else hurt('blade', 0.22, q); X0.blade(x, y, z, yaw, roll, R, v, life, k, A, bow); },   // A＝一路飞到墙上：几秒撞到、撞在哪里（bladeway.js）；high＝从人头上飞过去的，不打人
    beam(a, b, w, life) { ray = hurt('beam', 0.34, { a, b, w, dur: max(0.2, life - 0.35), push: 1 }); X0.beam(a, b, w, life); }, aim(a, b) { if (ray) { ray.a = a; ray.b = b; } X0.aim(a, b); },
    nova(x, y, z, R) { hurt('ball', 0.28, { x, y, z, r: R * 0.92, wait: 0.03, dur: 0.22, push: 1.3 }); X0.nova(x, y, z, R); },
  });
  const surf = (w) => Object.assign(Object.create(w), { slam(x, z, rad, h, v = 30, foam = 8) { if (h >= 1.6) hurt('ring', h > 3 ? 0.17 : 0.08, { x, z, r: rad, v, h, dur: min(2.6, 100 / v), push: h > 3 ? 1 : 0.4 }); w.slam(x, z, rad, h, v, foam); } });
  let rs = seed; const rnd = (a = 0, b = 1) => { rs = (rs * 16807) % 2147483647; return a + (b - a) * (rs / 2147483647); };
  const S = { mode: 'sleep', t: 0, T: 0, x: 0, z: 0, yaw: 0, vx: 0, vz: 0, yv: 0, dy: 0, wait: 2.5, last: '', hp: 1, side: 1, turn: 0, hits: 0, fly: 0, wake: 0, shake: 0, name: false, still: false, sc: 1, gone: false, pin: null, past: [], fight: 0, phase: 1, pend: '', n: 0, dead: false, near: 10.2, a0: 0 }, ev = [];   // ev＝告诉外面发生什么（声音、标题）；still＝只走动、先不出招（放出场镜头的时候）
  const say = (k, d, a, b) => { ev.push([k, d]); if (sound) sound(k, d, S, a, b); };   // a、b＝声音从哪里来、扫到哪里（真的米 [x, z]）
  // 弹簧：追着目标、有重量、不会一下子到
  const sp = {}, to = (k, g, f, dt, d = 1) => { const s = sp[k] || (sp[k] = { x: g, v: 0 }), w = TAU * f, n = Math.ceil(dt / 0.008); for (let i = 0; i < n; i++) { const h = dt / n; s.v += (w * w * (g - s.x) - 2 * d * w * s.v) * h; s.x += s.v * h; } return s.x; }, snap = (k, g) => { sp[k] = { x: g, v: 0 }; };
  const rot = (x, z, a) => [x * cos(a) + z * sin(a), -x * sin(a) + z * cos(a)], tub = hall.wave && hall.wave.slam ? Object.assign(Object.create(hall), { wave: surf(hall.wave) }) : hall, ripple = (x, z, p, w = 0) => lair.ripple(x, z, p < 0.8 ? p : 0.8 + (p - 0.8) * 0.28, w), wet = (x, z) => lair.floorAt(x, z) < 0;

  // ───────── 六只脚：三只一组轮流走 ─────────
  const F = K.legs.map((g, i) => { const k = i % 3, sd = i < 3 ? 1 : -1; return { g, k, sd, grp: (k + (sd > 0 ? 0 : 1)) % 2, home: V(LEGS[k][3][0] * sd, 0, LEGS[k][3][2]), at: g.home.clone(), from: V(), to: V(), t: 1, dur: 0.3, yaw: 0, y0: 0, y1: 0, ov: V(), w: 0, curl: 0 }; });
  const homeOf = (f, out, lead = 0) => { const [x, z] = rot(f.home.x, f.home.z, S.yaw + S.yv * lead); out.set(S.x + x + S.vx * lead, 0, S.z + z + S.vz * lead); out.y = lair.floorAt(out.x, out.z); return out; }, h1 = V(), h2 = V();
  const guard = handGuard();   // 前手举高时让开头上的角和脸（kinghand.js）
  function feet(dt) {
    const busy = [0, 0]; for (const f of F) if (f.t < 1) busy[f.grp]++;
    for (const f of F) {
      if (S.fly > 0.02) { f.t = 1; homeOf(f, f.at); f.yaw = S.yaw; continue; }
      if (f.t >= 1 && f.w < 0.05) { homeOf(f, h2); const far = hypot(f.at.x - h2.x, f.at.z - h2.z), a = abs(wrap(S.yaw - f.yaw)); homeOf(f, h1, 0.42); const d = hypot(f.at.x - h1.x, f.at.z - h1.z); if ((!busy[1 - f.grp] && (d > (f.k ? 0.55 : 0.70) || a > 0.26)) || far > (f.k ? 1.2 : 1.35)) { f.from.copy(f.at); f.to.copy(h1); f.t = 0; if (wet(f.at.x, f.at.z)) lair.push(f.at.x, f.at.z, 1.2, 0.30, 1.5, 0.8);   // 脚从水里抬起来：也推出一圈波
        f.dur = clamp(0.40 - 0.05 * hypot(S.vx, S.vz) - 0.07 * abs(S.yv) - 0.02 * d, 0.13, 0.42); f.y0 = f.yaw; f.y1 = S.yaw; busy[f.grp]++; } }
      if (f.t < 1) { f.t = min(1, f.t + dt / f.dur); const p = f.t, q = p * p * (3 - 2 * p); f.at.lerpVectors(f.from, f.to, q); f.at.y += sin(PI * p) * (f.k ? 0.62 : S.mode === 'stalk' ? 0.70 : 0.40); if (!f.k) { const [ox, oz] = rot(0.75 * f.sd * sin(PI * p), 0, S.yaw); f.at.x += ox; f.at.z += oz; } /* 前脚跨步抬低一点、往外绕，不会抬进低下来的脸里 */ f.yaw = f.y0 + wrap(f.y1 - f.y0) * q; f.curl = 0.55 * sin(PI * p); if (p >= 1) { f.curl = 0; land(f, f.k ? 0.30 : 0.55); } }
    }
    for (const f of F) { f.g.foot.copy(f.at).lerp(f.ov, f.w); if (S.mode !== 'rise' && S.fly < 0.02) f.g.foot.y = max(f.g.foot.y, lair.floorAt(f.g.foot.x, f.g.foot.z));   // 跨过石头边：脚不陷进石头里
      { const air = f.w > 0.5, q = air ? 1 - exp(-dt * 11) : 1; f.g.yaw = air ? f.g.yaw + wrap(S.yaw - f.g.yaw) * q : f.t < 1 || abs(wrap(f.yaw - f.g.yaw)) < 0.02 ? f.yaw : f.g.yaw + wrap(f.yaw - f.g.yaw) * (1 - exp(-dt * 14)); f.g.curl += (f.curl - f.g.curl) * (S.dance ? 1 - exp(-dt * 14) : 1); }   // 手离地的时候手掌慢慢转过来，不会一下子
      f.g.free = f.free || 0; f.g.wx = f.wx ?? 0.9; f.g.fc = f.fc || 0; f.g.elbow = (f.elbow || 0) + (f.k ? 0 : guard(S, f.sd > 0 ? 0 : 1, f.sd, f.g.foot, dt)); if (f.t >= 1 && f.w < 0.5 && S.fly < 0.02 && wet(f.at.x, f.at.z)) lair.sway(f.at.x, f.at.z, 1.0, 0.075 + 0.035 * sin(S.T * 0.7 + f.k * 2), 1.05 + 0.13 * f.k, f.k * 2.1 + f.sd); }   // 站在水里的脚：身体一直在动，脚边一圈圈小波不会停
  }
  const land = (f, p) => { ripple(f.at.x, f.at.z, p); if (wet(f.at.x, f.at.z)) SP.burst(f.at.x, f.at.z, 14 * p + 4, 1.5 + p, 0.8, 0, 0.35, f.at.y); say('step', p, [f.at.x * size, f.at.z * size]); };
  const local = (f, x, y, z, w, curl = 0) => { const [a, b] = rot(x * f.sd, z, S.yaw); f.ov.set(S.x + a, y, S.z + b); f.w = w; f.curl = curl; }, plant = (f) => { f.at.copy(f.ov); f.at.y = lair.floorAt(f.at.x, f.at.z); f.yaw = S.yaw; f.t = 1; f.w = 0; };   // local＝照身体的方向摆一只脚

  // ───────── 现在要摆成什么样（每招只改这几个数字，弹簧会把它变顺）─────────
  const P0 = { dx: 0, dy: 0, dz: 0, pitch: 0, yaw: 0, roll: 0, np: 0, ny: 0, nr: 0, hc: 0, jaw: 0.15, cock: 0, lash: 0, raise: 1.02, spread: 0, rl: 0, rr: 0, sl: 0, sr: 0, hl: 0, hr: 0, amp: 0.03, hz: 0.55, glow: 1, look: 1, curl: 1, eye: 0, sway: 0 }, P = { ...P0 };   // dx、dz＝身体移多少（脚不动）；yaw＝只有身体转；np、ny、nr＝低头、转头、歪头；hc＝身体歪了头自己摆正几成；rl、rr…＝左右翅膀各自多举、多收多少（l＝左、r＝右、h＝后翅）
  let beat = 0, once = {}, W = null, tail0 = V();
  const first = (k) => (once[k] ? false : (once[k] = true)), go = (m) => { if (m === 'morph' && K.formNo) { if (K.back) K.back(); return; } if (m === 'press' && K.morph && !K.formNo && !(S.force && S.force.stay)) m = 'morph'; /* 放重压以前先蜕变（kingmorph.js），做完自己接重压 */ S.n++; if (lair.scars && lair.scars.tone) lair.scars.tone(K.formNo); if (X.base) X.base(K.formNo ? 0.35 : -1.7, K.formNo ? 0.05 : 0.30); S.mode = m; S.t = 0; once = {}; nsh = 0; X.drop(); for (const f of F) { f.up = false; if (m !== 'skim') f.w = 0; } say('mode', m); };
  // 出场的时间表（王自己的秒数）：几秒放手往下掉、掉几秒、从多高、几秒砸到；浪头打到桥墩、石台边的时候再溅一次
  const fall = { show: 2.97, boom: 4.26, from: 6.36, dur: 0.78, high: 41 / size, hit: 7.14, back: 4.00, open: 5.05, roar: 6.10, end: 9.10 };   // 出场（王自己的秒数）：show＝开始在大圆窗前面拼出来、boom＝大圆窗炸开、from＝开始俯冲、hit＝砸到湖面；back、open、roar、end＝砸到以后几秒时间倒流、张翅膀、吼、演完。：俯冲只有一秒
  const shore = []; { const o = (hall.obstacles || []).map(([x, z, r]) => [x, z - LAIR.KING, r]).filter(([x, z, r]) => r > 1.4 && hypot(x, z) < 112).map(([x, z, r]) => { const d = hypot(x, z); return [x * (1 - (r + 0.8) / d), z * (1 - (r + 0.8) / d), r]; }); for (let i = -4; i <= 4; i++) { const a = PI + i * 0.30; o.push([sin(a) * 10.9, 40 + cos(a) * 10.9, 2.2]); } for (const [x, z, r] of o) { const d = hypot(x, z); shore.push([x / size, (z + LAIR.KING) / size, pace * d / (27 - 0.07 * d), min(1.6, 0.5 + r * 0.22) * clamp(1.5 - d / 95, 0.35, 1.2)]); } shore.sort((a, b) => a[2] - b[2]); } let nsh = 0;
  const bodies = () => (K.root.visible ? [...(size < 1.7 ? [[S.x, S.z, 1.25], [S.x + sin(S.yaw) * 2.6, S.z + cos(S.yaw) * 2.6, 1.05]] : []), ...F.filter((f) => S.fly < 0.02 && f.t >= 1).map((f) => [f.at.x * size, f.at.z * size, 0.30 * size])] : []);   // 挡住人的地方：踩着的脚；王很大的时候身体和头都在头顶上面，人可以从底下跑过去
  const face = (rate, dt) => { if (!W) return 0; const d = wrap(atan2(W.x - S.x, W.z - S.z) - S.yaw); S.yv += (clamp(d * 2.2, -rate, rate) - S.yv) * min(1, dt * 5); return d; };
  const drift = (tx, tz, vm, dt) => { const dx = tx - S.x, dz = tz - S.z, L = hypot(dx, dz) || 1, v = min(vm, L * 1.6), k = min(1, dt * 2.6); S.vx += ((dx / L) * v - S.vx) * k; S.vz += ((dz / L) * v - S.vz) * k; }, stop = (dt, k = 6) => { const q = exp(-dt * k); S.vx *= q; S.vz *= q; S.yv *= q; };
  // 王走动的范围：整片湖都能去（离墙远一点、不上后面的大石阶）；桥墩、倒柱是一个个圆，撞到就贴着滑过去。BODY＝身体加前脚有多宽
  const RO = LAIR.ROAM / size, BODY = 2.7, BIGS = (hall.obstacles || []).filter((o) => o[2] > 3.1 && hypot(o[0], o[1]) < LAIR.ROAM + 12).map(([x, z, r]) => [x / size, z / size, r / size + BODY]);
  const hold = (x, z, m = 0) => { for (let n = 0; n < 3; n++) for (const [a, b, r] of BIGS) { const d = hypot(x - a, z - b); if (d < r) { x = a + (d > 1e-3 ? (x - a) / d : 1) * r; z = b + (d > 1e-3 ? (z - b) / d : 0) * r; } } const d = hypot(x, z); if (d > RO + m) { x *= (RO + m) / d; z *= (RO + m) / d; } return [x, max(z, LAIR.BACK / size - m)]; };
  // 从 (x, z) 直直到 (tx, tz) 会先撞到哪一个（r 再加 g 那么宽）；没有就回 null
  const block = (x, z, tx, tz, g = 0) => { let hit = null, near = 1.02; const dx = tx - x, dz = tz - z, L = dx * dx + dz * dz || 1; for (const o of BIGS) { const u = clamp(((o[0] - x) * dx + (o[1] - z) * dz) / L); if (u < near && u > 0.01 && hypot(x + dx * u - o[0], z + dz * u - o[1]) < o[2] + g) { near = u; hit = o; } } return hit; };
  // 走过去的路上有桥墩：先绕到它旁边（挑比较近的那一边，选了就不改，免得左右摇摆）
  //   挨得太近、中间钻不过去的石头算同一堆，整堆一起绕：以前绕开这根又撞上旁边那根，会在原地磨蹭十几秒
  const HEAP = BIGS.map((o, i) => i), root = (i) => { while (HEAP[i] !== i) i = HEAP[i]; return i; }; BIGS.forEach((a, i) => BIGS.forEach((b, j) => { if (j > i && hypot(a[0] - b[0], a[1] - b[1]) < a[2] + b[2]) HEAP[root(j)] = root(i); })); BIGS.forEach((o, i) => { o[3] = root(i); });
  const way = (tx, tz) => {
    const o = block(S.x, S.z, tx, tz, 0.2); if (!o) { S.by = null; return [tx, tz]; } const dx = tx - S.x, dz = tz - S.z, L = hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
    // 这一堆在左边（sd＝1）、右边（-1）最凸出来的那一颗：绕到它外面一点；要走出场地的那边当成很远
    const edge = (sd) => { let b = o, q = -1e9; for (const c of BIGS) if (c[3] === o[3]) { const v = ((c[0] - S.x) * nx + (c[1] - S.z) * nz) * sd + c[2]; if (v > q) { q = v; b = c; } } const p = [b[0] + nx * sd * (b[2] + 1.3), b[1] + nz * sd * (b[2] + 1.3)]; return [p, q + (hypot(p[0], p[1]) > RO + 1 || p[1] < LAIR.BACK / size - 1 ? 40 : 0)]; };
    const a = edge(1), b = edge(-1), sd = S.by && S.by[0] === o[3] ? S.by[1] : a[1] <= b[1] ? 1 : -1; S.by = [o[3], sd]; return (sd > 0 ? a : b)[0];
  };

  function think(dt) {
    S.t += dt; const t = S.t, d = W ? hypot(W.x - S.x, W.z - S.z) : 99; Object.assign(P, P0); S.dance = false; for (const f of F) { f.free = 0; f.elbow = 0; f.fc = 0; } S.fly = 0; S.sc = 1; S.gone = false; if (S.mode === 'stalk') { S.see = null; S.tun = S.zoom = S.suck = S.grav = 0; }
    if (S.mode === 'sleep') { if (W && S.wake > 0) { S.wake = 0; go('rise'); } }
    else if (S.mode === 'rise') rise(t, dt);
    else if (S.mode === 'stalk' && S.pend) { const m = S.pend; S.pend = ''; go(m); S.last = m; }   // 打王：该跌倒、发怒、或接一招大的
    else if (S.mode === 'stalk') {
      const a = face(S.fight ? [0.95, 1.10, 1.30][S.phase - 1] * (S.trio ? HK.turn : 1) : 0.55, dt); S.turn -= dt; if (S.turn <= 0) { S.turn = rnd(2.5, 5); S.side = rnd() < 0.5 ? -1 : 1; }
      if (W) { const b = atan2(S.x - W.x, S.z - W.z) + S.side * 0.35, [tx, tz] = S.force && S.force.stay ? [S.x, S.z] : hold(W.x + sin(b) * S.near, W.z + cos(b) * S.near); drift(...way(tx, tz), 1.7 + 2.3 * ss(13, 24, d), dt); } else stop(dt); P.jaw = 0.18 + 0.10 * sin(t * 0.9); { const q = S.T, w = ss(0, 1.2, t), u = w * (1 - 0.6 * min(1, hypot(S.vx, S.vz) / 2.5)); P.hc = 0.85; P.dx = 0.24 * u * sin(q * 0.62); P.roll = -0.050 * u * sin(q * 0.62 + 0.4); P.yaw = 0.085 * u * sin(q * 0.62 - 0.7); P.dy = 0.13 * u * sin(q * 1.24 + 0.6); P.pitch = -0.030 * u * sin(q * 0.80); P.nr = 0.10 * u * sin(q * 0.43 + 1.0); P.rl = 0.13 * w * sin(q * 0.62 - 0.9); P.rr = 0.13 * w * sin(q * 0.62 + 1.9); P.sl = 0.07 * w * sin(q * 0.50); P.sr = 0.07 * w * sin(q * 0.50 + 2.2); P.cock = 0.12 * w * (0.5 + 0.5 * sin(q * 0.36)); P.sway = 0.20 * w * sin(q * 0.47 + 0.5); }   // 重心慢慢左右换
      if (!S.still) S.wait -= dt; if (S.wait <= 0 && W && auto && S.auto !== false && abs(a) < 0.45) { const shut = !!block(S.x, S.z, W.x, W.z, -0.4), L0 = (shut ? [star ? 'warp' : 'gust'] : d > 22 ? ['skim', ...(star ? ['warp', 'beam'] : [])] : [...MOVES, ...(star ? STAR_MOVES : [])]).filter((m) => (!S.fight || shut || (S.hard ? HARD : POOL)[S.phase - 1].includes(m)) && (m !== 'skim' || hypot(W.x + (W.x - S.x) / d * 6, W.z + (W.z - S.z) / d * 6) < RO + 8) && d < (FAR[m] || 99)), L = L0.filter((m) => m !== S.last && !(d < 22 && !shut && S.past.includes(m))), old = L0.filter((m) => m !== S.last).sort((p, q) => S.past.lastIndexOf(p) - S.past.lastIndexOf(q))[0], m = L[floor(rnd() * L.length)] || old || (S.hard && star ? (S.last === 'warp' ? (S.phase > 1 ? 'beam' : 'trail') : 'warp') : 'gust'); S.past.push(m); while (S.past.length > (S.hard ? 3 : S.fight && S.phase < 2 ? 2 : 4)) S.past.shift(); go(m); S.last = m; }   // 人离得远：直接飞过来（后面要有地方转弯）、挪过来，或射光束；中间隔着桥墩：只会挪过来（光束和爪子穿不过石头）；最近用过的四招先不用
    } else if (S.mode === 'stun') stun(t, dt); else if (S.mode === 'anger') anger(t, dt); else if (S.mode === 'die') die(t, dt); else if (S.mode === 'slam') slam(t, dt); else if (S.mode === 'bite') bite(t, dt); else if (S.mode === 'gust') gust(t, dt); else if (S.mode === 'skim') skim(t, dt); else if (M2[S.mode]) M2[S.mode](t, dt);
    P.eye = max(P.eye, (K.eye0 ?? 0.25) + 0.42 * max(0, P.glow - 1));   // 要出招了：眼睛先亮起来
    if (S.mode !== 'skim') { S.x += S.vx * dt; S.z += S.vz * dt; [S.x, S.z] = hold(S.x, S.z, 1); } S.yaw = wrap(S.yaw + S.yv * dt);
  }
  const done = (w0 = 1.6, w1 = 3.2) => { S.wait = rnd(w0, w1) * (S.fight ? [0.62, 0.46, 0.30][S.phase - 1] * (S.hard ? HK.gap : 1) * (S.trio ? HK.trio : 1) : 1); go('stalk'); };

  // 出场（2026-12-27 重做）
  //   ① 大钟一格一格停下来，整间暗掉 ② 静静的湖面落下三滴水，看不到牠③ 花瓣和光点从湖面飞上去，在大圆窗前面拼出牠：先抱着翅膀，再慢慢张开，圆窗在背后亮起来
  //   ④ 翅膀一收，直直俯冲 ⑤ 砸进湖里，水幕落下来，两颗複眼亮起来 ⑥ 张开翅膀、仰头吼，大钟重新狂转
  // 影片中途跳过：花瓣已经拼好、灯和大钟回来，直接从俯冲那一刻接下去（不然要在暗暗的大殿里再等八秒）
  const tidy = () => { S.quick = S.short = false; if (hall.fly) hall.fly.off(); if (X && X.rich) X.rich(0); if (hall.shine) hall.shine(1); if (hall.spin && hall.spin.hold) hall.spin.hold(1); if (hall.rain) hall.rain(0); };   // 影片动过的灯、大钟、水面小雨还原
  const EARLY = ['calm', 'dark', 'stopped', 'weave', 'unfold', 'fall', 'creak', 'burst9', 'plain9', ...['d', 'e', 'q'].flatMap((k) => [0, 1, 2].map((i) => k + i))];
  function skip() { if (S.mode === 'sleep' && S.wake) { S.quick = true; return; } S.quick = false; if (S.mode !== 'rise') return; S.short = true; /* 跳过影片的人想快点开打：水落下来、玻璃倒着飞那几秒略过 */ if (S.t >= fall.from - 0.05) return; for (const k of EARLY) once[k] = true; if (K.form) K.form(0); if (K.weave) K.weave(1.2); if (K.petal) Object.assign(K.petal.wind, { pull: 0, lift: 0, out: 0 }); X.dim(0, 0); if (hall.fly) hall.fly.off(); if (hall.calm) hall.calm(); if (hall.rain) hall.rain(0); S.t = fall.from - 0.04; S.gone = false; say('fall', (fall.hit - S.t) / pace); }
  function rise(t, dt) { if (S.quick) { skip(); if (S.t > t) return; }
    if (S.short && t > fall.hit + 1.9) { const j = fall.hit + (once.plain9 ? fall.open - 0.85 : fall.back - 0.02); if (t < j) { S.t = j; return; } }
    const H = fall.hit, a = t - H, air = a < 0, u = max(0, t - fall.from), near = ss(0.34, 0.05, -a), g = t - fall.show, hang = air && u <= 0, real = (q) => q / pace, PT = K.petal, o = [S.x * size, 0, S.z * size]; stop(dt);   // a＝砸下来以后几秒；g＝开始拼以后几秒；near＝快到了：身体拉平、脚往下伸
    S.alt = !air ? 0 : hang ? fall.high + 0.45 * sin(t * 1.1) * ss(0, 0.6, g) * (1 - ss(-0.6, 0, t - fall.from)) : fall.high * (1 - (u / fall.dur) ** 3); S.fly = air ? 1 : 0; P.look = air ? 0 : ss(1.6, 2.6, a); S.gone = g < 0;   // 还没拼出来以前完全看不到，水里的倒影也没有
    if (hall.fly && !once.plain9 && t > fall.show - 0.10 && a < fall.open) {
      const b = (t - fall.boom) / pace, uu = u / pace, k = clamp((a - fall.back) / (fall.open - 0.04 - fall.back)), cr = b < 0 ? 0.24 * ss(-1.62, -1.54, b) + 0.20 * ss(-0.94, -0.87, b) + 0.22 * ss(-0.62, -0.55, b) + 0.34 * ss(-0.36, -0.10, b) : 1 - ss(0.88, 1.0, k); let s = b <= 0 ? 0 : 0.64 * (1 - Math.exp(-b * 6.5)) + 0.045 * b + uu * ss(0, 0.7, uu);   // 炸开的头半秒很快，接着几乎停住；王俯冲的时候时间才又动起来
      if (k > 0) s = 4.4 * (1 - k) ** 1.8; const li = b < 0 ? 0.30 * cr ** 2 : k > 0 ? 0.14 + 1.5 * k ** 2.2 : a > 0 ? 0.24 + 0.10 * Math.exp(-a * 2.4) : (0.30 + 1.20 * Math.exp(-b * 4.2)) * (1 - 0.35 * ss(0, 0.8, uu));
      hall.fly.set({ crack: cr, s: min(s, 4.4), light: li, flood: a > 0 && k <= 0 ? 0.5 : 1, gear: 0.16 * max(b, 0) - 9 * k * k }, t); if (k > 0 && k < 1 && hall.spin && hall.spin.suck) hall.spin.suck(-16 * k);   // 大钟倒着转
      if (b > -1.62 && b < 0 && first('creak')) say('creak', -b);
      if (b >= 0 && first('burst9')) { say('burst9'); X.dim(0.30, real(fall.from - t)); X.flash(1.2); X.shock(0, hall.fly.at[1], hall.fly.at[2], 420, 1.0, 0.075); X.shock(0, hall.fly.at[1], hall.fly.at[2], 230, 0.8, 0.05, 0.16); S.shake = max(S.shake, 1.4); if (hall.wave) hall.wave.push(0, LAIR.KING - 30, 9, 0.35, 1.2, 1.1); }
      if (k > 0 && first('rewind')) say('rewind', real(fall.open - a)); }
    else if (hall.fly && hall.fly.on) { hall.fly.off(); if (a > 0 && first('whole')) { X.flash(0.9); X.shock(0, hall.fly.at[1], hall.fly.at[2], 300, 0.9, 0.05); say('whole'); } }
    if (t > 0.05 && first('calm')) { if (hall.calm) hall.calm(); if (CR) CR.off(); if (K.form) K.form(0); if (K.weave) K.weave(0.0001); if (hall.spin && hall.spin.push) hall.spin.push(7); }
    if (t > 0.62 && first('dark')) X.dim(0.90, real(fall.from - 0.40));
    if (hall.spin && hall.spin.hold) hall.spin.hold(air ? (1 - ss(0.30, 1.36, t)) ** 1.6 : ss(fall.back - 0.1, fall.back + 0.1, a));
    if (hall.shine) hall.shine(air ? mix(1.25, 0.20, ss(0.55, 1.36, t)) + 1.7 * ss(0, 0.10, t - fall.boom) - 0.75 * ss(0.10, 1.6, t - fall.boom) : a < fall.open ? 1.15 - 0.55 * ss(0.3, 2.0, a) : 1 + 1.9 * Math.exp(-(a - fall.open) * 1.5));
    if (t > 1.36 && first('stopped')) { say('thud'); S.shake = max(S.shake, 0.5); }   // 最后一个齿轮卡住
    if (air) {
      const drop = (x, z, p, s) => { hall.ripple(x, z + LAIR.KING, p, 0, s); };
      for (const [i, [w, x, z, p]] of [[1.30, 0.5, 6.6, 0.90], [1.58, -2.4, 3.2, 0.90], [1.83, 2.9, 0.6, 0.92]].entries()) { if (t > w && first('d' + i)) SP.drip(x / size, 1.45, (z + LAIR.KING) / size); if (t > w + 0.52 && first('e' + i)) { drop(x, z, p, 1.15); if (hall.wave) hall.wave.push(x, z + LAIR.KING, 1.1, 0.10, 1.9, 0.9); SP.burst(x / size, (z + LAIR.KING) / size, 12, 1.1, 0.10, 0, 0.05); say('drip', i); } }
      for (const [i, [w, p, h]] of [[2.48, 0.9, 0.09], [2.70, 1.25, 0.15], [2.92, 1.6, 0.24]].entries()) if (t > w && first('q' + i)) { drop(0, -9, p, 2.2); if (hall.wave) hall.wave.push(0, LAIR.KING - 9, 4.0, h, 1.7, 1.1); if (!i) say('quake', real(fall.from - t)); }
      if (hall.rain) hall.rain(t < fall.show + 0.4 ? 0.75 * ss(2.40, 3.05, t) : 0);   // 细细密密的小圈：水在抖
      if (g > -0.25 && first('weave')) say('gather', real(1.75));
      if (PT && g > -0.35) { const q = ss(-0.35, 0.4, g) * (1 - ss(1.1, 1.6, g)), c = [o[0], fall.high * size, o[2]]; Object.assign(PT.wind, { c, spin: 0.75 + 0.5 * q, lift: 15 * q, pull: 11 * q, out: 0 }); const n = floor(90 * q * dt / pace + rnd()); if (n) PT.emit(n, rnd() < 0.16 ? 'gold' : 'petal', () => { const w = rnd(0, TAU), d = rnd(20, 58); return { p: [o[0] + sin(w) * d, rnd(0.4, 26), o[2] + cos(w) * d], v: [cos(w) * 7, rnd(5, 13), -sin(w) * 7], s: rnd(0.8, 1.6), life: rnd(2.0, 3.6) }; }); X.motes(o[0] + rnd(-30, 30), rnd(2, 40), o[2] + rnd(-20, 20), 7, floor(26 * q * dt / pace + rnd()), 1.1); }
      if (K.weave && g > 0) K.weave(1.2 * ss(0.05, 1.50, g));
    }
    if (g > 1.42 && first('unfold')) { say('gust'); X.shock(o[0], fall.high * size, o[2], 60, 1.6, 0.030); if (PT) PT.wind.out = 9; }
    if (t > fall.from - 0.37 && first('fall')) say('fall', real(H - t));
    if (air && hang) {   // 直直挂在半空、像一只刚要出茧的蛾：先抱着，再张到最大，最后猛地一收
      const w9 = t - fall.from, op = ss(1.27, 2.05, g) * (1 - ss(-0.32, -0.04, w9)), go = ss(-0.36, -0.02, w9);
      P.pitch = mix(-1.02, 0.30, go); P.np = mix(1.02, 0.74, op) * (1 - go); P.raise = mix(mix(1.58, 0.70, op), 1.42, go); P.spread = mix(mix(0.04, -0.42, op), -0.42, go); P.hl = P.hr = 0.80 * (1 - op) * (1 - go) - 0.16 * op; P.amp = 0.02 + 0.05 * op; P.hz = 0.5; P.jaw = 0.02 + 0.25 * op + 0.2 * go; P.cock = mix(mix(0.95, 0.10, op), 1, go); P.sway = 0.16 * op * sin(t * 2.1); P.glow = 0.25 + 1.5 * op; P.eye = 0.1 + 1.6 * ss(1.5, 2.0, g); P.dy = 0;
      for (const f of F) { const [A, C] = [[[1.5, 1.7, 3.0], [5.4, 4.0, 2.8]], [[1.8, 0.1, 2.2], [3.8, 0.7, 2.4]], [[1.6, -1.8, 1.0], [2.5, -2.9, 1.2]]][f.k], D = [[1.7, -2.3, 2.6], [2.0, -1.1, 0.5], [1.8, -0.9, -1.9]][f.k], v = [0, 1, 2].map((i) => mix(mix(A[i], C[i], op), D[i], go)); local(f, v[0], BODY_Y + S.alt + v[1] + 0.10 * sin(t * 2 + f.k * 2 + f.sd), v[2], 1); f.free = f.k ? 0.85 : 1; f.wx = 0.9; f.fc = mix(mix(0.9, 0.1, op), 0.7, go); } return; }
    if (air) {   // 收着翅膀、头朝下；快砸到才翻平、六只脚往下张开
      P.raise = mix(1.42, 1.60, near); P.spread = mix(-0.42, -0.10, near); P.amp = 0.05 + 0.10 * (1 - ss(0, 0.2, u)); P.hz = 5; P.pitch = mix(0.30, 0.72, ss(0.0, 0.25, u)) * (1 - near) - 0.22 * near; P.jaw = 0.10 + 0.85 * near; P.cock = 1 - 0.75 * ss(0.05, 0.6, u); P.glow = 1.9; P.eye = 1.7; P.dy = 0;
      for (const f of F) { const [x0, y0, z0] = [[1.7, -2.3, 2.6], [2.0, -1.1, 0.5], [1.8, -0.9, -1.9]][f.k]; homeOf(f, h1); const w = near * near; local(f, mix(x0, f.home.x * f.sd * 1.08, w), BODY_Y + S.alt + mix(y0 + 0.10 * sin(t * 9 + f.k * 2 + f.sd), -BODY_Y, w), mix(z0, f.home.z * 1.05, w), 1, -0.25 * w); f.free = (1 - w) * (f.k ? 0.85 : 1); f.wx = 0.9; f.fc = mix(0.7, -0.3, w); } return; }
    if (first('land')) { S.down = true; snap('dy', 0); snap('fy', 0); for (const f of F) { homeOf(f, f.at); f.yaw = S.yaw; f.t = 1; f.w = 0; f.curl = 0; land(f, 1.0); } if (CR) CR.hit(K.U.uKF.value.w, S.x, S.z, 1.2); if (hall.blast) hall.blast(S.x * size, S.z * size, 1, 0.5); ripple(S.x, S.z, 3); SP.burst(S.x, S.z, 420, 6.5, 6.5, CR ? 0 : 14, 3.2); S.shake = S.still ? 1.6 : 3.2; S.hits++; say('crash'); say('doom'); epic(o); if (hall.spin && hall.spin.push) hall.spin.push(14); if (PT) Object.assign(PT.wind, { c: [o[0], 6, o[2]], spin: 0.4, lift: 0, pull: 0, out: 30 }); }
    // 压得很低 → 水落下来的时候慢慢撑起来、眼睛亮了 → 猛地张开翅膀 → 仰起头吼
    const O = fall.open, Q = fall.roar; if (PT) PT.wind.out *= Math.exp(-dt * 2.2);
    P.dy = -1.62 * ss(0, 0.05, a) * (1 - ss(0.30, 1.0, a)) + 0.34 * bell(0.12, 0.26, 0.30, 0.55, a) - 0.72 * ss(0.35, 1.1, a) * (1 - ss(O - 0.85, O, a)) + 0.62 * bell(O - 0.10, O + 0.30, Q + 1.3, Q + 2.2, a); P.pitch = 0.30 * ss(0, 0.06, a) * (1 - ss(0.5, 1.7, a)) - 0.26 * bell(Q - 0.35, Q + 0.18, Q + 1.3, Q + 2.1, a); P.np = 0.40 * ss(0.4, 1.1, a) * (1 - ss(1.9, 3.2, a)) + 0.16 * bell(O - 0.2, O + 0.1, O + 0.5, Q, a) + 0.10 * bell(Q - 0.1, Q + 0.2, Q + 1.2, Q + 1.9, a);
    P.raise = a < O ? mix(1.60, 0.10, ss(0, 0.13, a)) + 0.24 * ss(0.2, 0.7, a) : 1.00 + 0.42 * bell(O, O + 0.16, O + 0.80, O + 2.0, a); P.spread = -0.34 * (1 - ss(O - 0.04, O + 0.2, a)) - 0.34 * bell(O + 0.25, O + 0.8, Q + 1.4, Q + 2.2, a); P.amp = 0.03 + 0.44 * bell(O + 0.04, O + 0.26, O + 1.2, O + 2.4, a); P.hz = mix(0.8, 2.4, ss(O - 0.2, O + 0.2, a)); P.jaw = 0.12 + 0.35 * (1 - ss(0.2, 1.0, a)) + 0.20 * bell(2.4, 2.8, 3.2, O, a) + 0.95 * bell(Q - 0.08, Q + 0.2, Q + 1.35, Q + 1.95, a);
    P.glow = 0.45 + 1.5 * (1 - ss(0.1, 1.2, a)) + 1.5 * ss(O, O + 1.0, a) * (1 - 0.63 * ss(Q + 1.2, Q + 2.4, a)); P.eye = mix(mix(0.1, 1.7, ss(2.2, 2.9, a)), 0.25, ss(Q + 0.5, Q + 2.0, a)); P.cock = 0.25 + 0.75 * ss(0.1, 0.8, a) * (1 - ss(O, Q + 0.8, a)) - 0.25 * ss(O, Q + 0.8, a);
    for (const [i, f] of F.entries()) for (const [n, q, p] of [[0, 1.3, 0.80], [1, 3.05, 0.92], [2, Q, 0.72], [3, Q + 1.5, 0.66]]) if (a > q + ((i * 5) % 6) * 0.11 && first('f' + i + n)) ripple(f.at.x, f.at.z, p);
    if (a > 0.76 && first('thin') && X.rich) X.rich(1.0e5);   // 影片切到大殿远景：整间房都在画面里，水珠在远处很小，少画一半（留 150 万以内）
    if (a > 0.16 && first('r2')) ripple(S.x, S.z, 2.4); if (a > 0.40 && first('r3')) ripple(S.x, S.z, 1.8); if (hall.rain) hall.rain(0.95 * bell(0.9, 1.7, 3.2, 4.4, a));
    while (nsh < shore.length && a > shore[nsh][2]) { const [x, z, , k] = shore[nsh++]; SP.burst(x, z, 44 * k, 5.4 * k, 1.7 * k, 0, 0.55 * k); if (k > 0.8) ripple(x, z, 0.7); }   // 浪头打到桥墩、倒柱、石台边
    if (a > O + 0.04 && first('open')) { ripple(S.x, S.z, 2.6); SP.burst(S.x, S.z, 300, 4.2, 9.5, 0, 2.4); if (hall.clear) hall.clear(); S.shake = max(S.shake, 1.3); say('gust'); if (PT) PT.wind.out = 24; X.ring(o[0], o[2], 60, 1.5, 1.0); }
    if (a > Q && first('roar')) { ripple(S.x, S.z, 2.2); S.shake = max(S.shake, 2.2); S.name = true; say('scream'); X.shock(o[0], 12, o[2], 130, 1.6, 0.075); X.shock(o[0], 12, o[2], 70, 1.2, 0.045, 0.22); X.ring(o[0], o[2], 96, 1.9, 1.2); X.ring(o[0], o[2], 54, 1.4, 1.0); if (hall.climb) hall.climb(o[0], o[2], 2.6); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) X.geyser(o[0] + s * (36 + 3 * (i % 2)), o[2] - 34 + i * 15, 12, 1.9, 3.3, 0.05 + 0.10 * i); if (hall.spin && hall.spin.push) hall.spin.push(8); } if (a > Q + 0.68 && first('r4')) ripple(S.x, S.z, 1.8);
    if (a > (S.short ? Q + 1.9 : fall.end)) { S.short = false; if (X.rich) X.rich(0); if (hall.rain) hall.rain(0); if (hall.shine) hall.shine(1); done(1.2, 2.2); }
  }
  // 出场砸下来那一下（2026-12-27）：水冠掀到半间房高、中间冲起一根水柱、四圈水柱一圈圈往外炸、一圈光冲上柱子爬到屋顶、石头震起来
  function epic(o) {
    const [x, , z] = o, hill = (n, R, r, sec, k, dl, w = 0) => { for (let i = 0; i < n; i++) { const a = (i + 0.5 * w + rnd(-0.25, 0.25)) / n * TAU, d = R * rnd(0.92, 1.08); X.geyser(x + sin(a) * d, z + cos(a) * d, rnd(...r), sec, k, dl + rnd(0, 0.06)); } };
    if (X.rich) X.rich(2e5); X.flash(0.70); for (const [R, k] of [[54, 1.92], [49, 2.08], [43, 2.30]]) X.water(x, z, R, 3.4, k, 3, 0.62); X.water(x, z, 28, 3.0, 4.2, 2, 0.2); X.surge(x, z, 150, 15, 0.02, 1); X.sweep(x, 12, z, 46, [1.3, 1.7, 0.9], 1.1, 95, 6); X.column(x, z, 6.5, 400, 1.7); X.ring(x, z, 70, 1.3, 1.3); X.ring(x, z, 118, 1.9, 1.1); if (hall.climb) hall.climb(x, z, 3.6);
    hill(8, 66, [9, 12], 2.0, 1.9, 0.36, 1); hill(12, 96, [9, 12], 1.9, 2.1, 0.72);
    X.shock(x, 4, z, 130, 1.4, 0.085); X.shock(x, 4, z, 56, 0.9, 0.055, 0.14); X.chips(x, 0.2, z, lo ? 60 : 240, 34, 8); X.spark(x, 4, z, 460, 70, { life: 2.4, size: 0.13, r0: 4, bright: 1.4 }); X.lamp(x, 8, z, 46, 3.6, 4.2, 2.6, 0.7, 0.06); X.lamp(x, 18, z, 30, 1.4, 1.9, 1.1, 1.6, 0.10);
    if (hall.wave && hall.wave.slam) hall.wave.slam(x, z, 8, 3.2, 44, 9);
  }
  function slam(t, dt) {   // 双爪举高 → 停一下 → 重拍
    if (t < 0.95) face(1.6, dt); else stop(dt, 9); stop(dt, 3); DN.play(SCORE.slam, t, 1);
    const f2 = [F[0], F[3]]; DN.limb(SCORE.slam, 'a', F[0], t); DN.limb(SCORE.slam, 'b', F[3], t);
    if (t > SCORE.slam.hit && first('hit')) { for (const f of f2) { ripple(f.ov.x, f.ov.z, 1.8); SP.burst(f.ov.x, f.ov.z, 170, 6.2, 4.4, 5, 0.7, f.ov.y); } const [a, b] = rot(0, 6.4, S.yaw); ripple(S.x + a, S.z + b, 2.2); { const q = M2.fx, c = [(S.x + a) * size, 0, (S.z + b) * size]; q.punch(1.0); if (q.wet(S.x + a, S.z + b)) X.water(c[0], c[2], 25, 2.2, 1.15); X.dome(c[0], c[2], 52, 1.0, 1.1, 0, 1); X.ring(c[0], c[2], 46, 1.3, 1.2, 1); q.ringOf(c, 10, 19, (x, z) => X.geyser(x, z, rnd(6, 9), 1.7, 1.6, 0.12 + rnd(0, 0.06))); q.ringOf(c, 13, 34, (x, z) => X.geyser(x, z, rnd(6, 9), 1.7, 1.6, 0.32 + rnd(0, 0.08))); X.shock(c[0], 3, c[2], 50, 0.9, 0.055); X.chips(c[0], 0.2, c[2], 90, 19, 4); X.lamp(c[0], 4, c[2], 26, 2.2, 2.4, 4.0, 0.5, 0.05); q.tide(c, 4, 1.9, 34, 4); } S.shake = max(S.shake, 2.6); S.hits++; { const [u, w] = rot(0, 6.4, S.yaw); hurt('ball', 0.30, { x: (S.x + u) * size, y: 0, z: (S.z + w) * size, r: 13, push: 1.3 }); } say('slam'); } if (t > SCORE.slam.end) done();
  }
  function bite(t, dt) {   // 压低、往后缩、颚张到最开 → 冲上来夹
    const back = ss(0, 0.75, t), rush = ss(0.98, 1.22, t), rec = ss(1.75, 2.4, t); if (t < 0.9) face(1.8, dt); else S.yv *= exp(-dt * 8); DN.play(SCORE.bite, t, S.side); P.jaw = mix(mix(0.15, 0.95, back), -0.16, clamp((t - 1.12) / 0.09)); if (t > 1.6) P.jaw = 0.15;
    const fx = sin(S.yaw), fz = cos(S.yaw), v = t < 0.85 ? -1.9 * bell(0, 0.25, 0.6, 0.85, t) : 21 * bell(0.96, 1.05, 1.14, 1.32, t), k = min(1, dt * 26); S.vx += (fx * v - S.vx) * k; S.vz += (fz * v - S.vz) * k;
    if (t > 1.02 && first('go')) { say('rush'); } if (t > 1.02 && t < 1.3 && floor(t * 24) % 1 === 0 && first('s' + floor(t * 18))) { const [a, b] = rot(rnd(-1, 1), 1.5, S.yaw); ripple(S.x + a, S.z + b, 0.6); SP.burst(S.x + a, S.z + b, 26, 2.6, 2.2, 1, 0.6); for (const j of [-1, 1]) { const [u, w] = rot(j * 3.0, 0.5, S.yaw); if (M2.fx.wet(S.x + u, S.z + w)) X.geyser((S.x + u) * size, (S.z + w) * size, 6.5, 1.5, 1.7); } }   // 冲过去的时候两边掀起两道水墙
    if (t > 1.20 && first('hit')) { { const [u, w] = rot(0, 5.2, S.yaw), c = [(S.x + u) * size, 3, (S.z + w) * size]; M2.fx.punch(0.9); if (M2.fx.wet(S.x + u, S.z + w)) X.water(c[0], c[2], 14, 1.7, 1.2); X.ring(c[0], c[2], 30, 1.0, 1.2, 1); X.dome(c[0], c[2], 30, 0.7, 0.8, 0, 1); X.shock(...c, 36, 0.6, 0.060); X.spark(...c, 90, 34, { life: 0.7, size: 0.09, r0: 4 }); X.lamp(...c, 18, 2.6, 2.6, 4.4, 0.35, 0.04); } const [a, b] = rot(0, 5.2, S.yaw); ripple(S.x + a, S.z + b, 1.5); SP.burst(S.x + a, S.z + b, 110, 4.4, 3.6, 3, 0.5); S.shake = max(S.shake, 2.1); S.hits++; hurt('ball', 0.34, { x: (S.x + a) * size, y: 2, z: (S.z + b) * size, r: 7.5, push: 1.4 }); say('snap'); } if (t > 2.5) done();
  }
  function gust(t, dt) {   // 振翅：把水推成一圈圈浪
    face(0.8, dt); stop(dt, 3); const k = bell(0.45, 0.95, 2.6, 3.1, t); DN.play(SCORE.gust, t, S.side); DN.limb(SCORE.gust, 'a', S.side > 0 ? F[0] : F[3], t); DN.limb(SCORE.gust, 'b', S.side > 0 ? F[3] : F[0], t); P.amp = 0.03 + 0.50 * k; for (let i = 0; i < 4; i++) if (t > 0.98 + i * 0.44 && first('p' + i)) { const q = M2.fx, c = [S.x * size, 0, S.z * size]; X.dome(c[0], c[2], 84, 0.95, 1.0, 0, 1); X.ring(c[0], c[2], 70, 1.2, 0.9, 1); for (let j = 0; j < 5; j++) { const w = S.yaw + (j - 2) * 0.24 + rnd(-0.06, 0.06); X.vapor(c[0] + sin(w) * 10, 3 + rnd(0, 10), c[2] + cos(w) * 10, w, rnd(-0.5, 0.5), rnd(12, 20), 70, 0.9, rnd(0, 0.10)); } X.shock(c[0], 6, c[2], 70, 0.8, 0.055); hurt('wind', 0.03, { x: c[0], z: c[2], yaw: S.yaw, a: 0.95, r: 64, dur: 0.30, push: 1 }); q.tide(c, 4, 1.3, 36, 2); q.punch(0.35); S.shake = max(S.shake, 1.7); for (let j = -3; j <= 3; j++) { const w = S.yaw + j * 0.27 + rnd(-0.05, 0.05), d = 17 + 15 * i, x = c[0] + sin(w) * d, z = c[2] + cos(w) * d; if (q.wet(x / size, z / size)) X.geyser(x, z, 6.5 + i, 1.7, 1.6, 0.10 + 0.05 * i); } X.rise(c[0] + sin(S.yaw) * 26, 0.1, c[2] + cos(S.yaw) * 26, 60, 26, 1.6); } P.hz = mix(1.2, 4.4, ss(0.2, 1.1, t)); if (t > 0.3 && first('hum')) say('gust');
    for (let i = 0; i < 9; i++) if (t > 0.95 + i * 0.20 && first('w' + i)) { const s = i % 2 ? 1 : -1, [a, b] = rot(s * (1.2 + 0.25 * i), 2.5 + 0.95 * i, S.yaw); ripple(S.x + a, S.z + b, 0.9); SP.burst(S.x + a, S.z + b, 22, 1.8, 3.4, 2, 1.2); if (i === 2) { S.shake = max(S.shake, 0.5); S.hits++; } } if (t > SCORE.gust.end) done();
  }
  let C = null, cL = 1; const c1 = V();
  function skim(t, dt) {   // 蹲 → 跳起来悬停 → 贴着水从人头上掠过去 → 转身落下
    const up = ss(0.45, 1.35, t); if (t < 2.1) { face(1.6, dt); stop(dt, 4); } P.dy = -0.75 * bell(0, 0.35, 0.40, 0.55, t); P.amp = 0.42 * ss(0.35, 0.7, t) * (1 - ss(4.6, 5.4, t)) + 0.03; P.hz = 4.6; P.raise = 0.72; P.glow = 1 + 0.6 * up; P.jaw = 0.15 + 0.4 * ss(1.6, 2.1, t) * (1 - ss(3.6, 4.0, t)); P.pitch = 0;
    if (t < 0.45) { snap('fy', 0); return; } if (first('jump')) { for (const f of F) { ripple(f.at.x, f.at.z, 0.9); SP.burst(f.at.x, f.at.z, 40, 3.6, 1.6, 1, 0.5); } { const c = [S.x * size, 0, S.z * size]; if (M2.fx.wet(S.x, S.z)) X.water(c[0], c[2], 17, 1.8, 1.1); X.ring(c[0], c[2], 34, 1.2, 1.1, 1); X.dome(c[0], c[2], 38, 0.8, 0.8, 0, 1); X.shock(c[0], 4, c[2], 34, 0.7, 0.040); M2.fx.tide(c, 4, 1.2, 30, 2); M2.fx.punch(0.4); S.shake = max(S.shake, 1.6); } say('jump'); }
    const down = ss(4.55, 5.25, t); S.fly = min(ss(0.45, 0.85, t), 1 - ss(5.0, 5.25, t)); P.hc = 0.85; P.sl = P.sr = 0.10 * up;
    if (t < 2.15) { const o = S.alt; S.alt = to('fy', 4.6, 0.75, dt, 0.8); S.va = (S.alt - o) / max(dt, 1e-3); }
    else { if (first('path')) { const a = W ? atan2(W.x - S.x, W.z - S.z) : S.yaw, L = W ? hypot(W.x - S.x, W.z - S.z) : 8, off = [1, -1].map((k) => { const x = S.x + sin(a) * (L + 0.2) + cos(a) * k * 11, z = S.z + cos(a) * (L + 0.2) - sin(a) * k * 11, [u, w] = hold(x, z); return hypot(u - x, w - z); }); if (abs(off[0] - off[1]) > 1) S.side = off[0] < off[1] ? 1 : -1;   /* 往比较空的那一边绕 */ if (S.force && S.force.sd) S.side = S.force.sd;   /* 连播：镜头排好了，固定绕那一边 */ const sx = cos(a) * S.side, sz = -sin(a) * S.side, q = (l, o, y) => V(S.x + sin(a) * l + sx * o, y, S.z + cos(a) * l + sz * o), h = (l, o, y) => { const b = q(l, o, y), [x, z] = hold(b.x, b.z, 7); return b.set(x, y, z); }; C = new THREE.CatmullRomCurve3([V(S.x, S.alt, S.z), q(L * 0.40, 0, 1.0), q(L * 0.80, 0.2, 1.3), q(L + 1.8, 0.8, 4.2), h(L + 5.2, 3.0, 5.3), h(L + 6.6, 6.6, 5.6), h(L + 4.6, 10.0, 4.9), h(L + 0.2, 11.0, 3.8), h(L - 4.2, 10.4, 2.8)], false, 'centripetal'); C.arcLengthDivisions = 600; cL = C.getLength(); say('dive'); }
      const u = clamp((t - 2.15) / 2.5), x = u < 0.5 ? u * 2 : u * 2 - 1, s = u < 0.5 ? 0.62 * (3 - 2 * x) * x * x + 0.85 * (x - 1) * x * x : 0.62 + 0.38 * (3 - 2 * x) * x * x + 0.85 * x * (1 - x) * (1 - x); C.getPointAt(s, c1); const vx = (c1.x - S.x) / max(dt, 1e-3), vz = (c1.z - S.z) / max(dt, 1e-3); S.vx = clamp(vx, -40, 40); S.vz = clamp(vz, -40, 40); const old = S.alt, b0 = t - 2.15; S.x = c1.x; S.z = c1.z; S.alt = c1.y + (S.va || 0) * 0.18 * (1 - exp(-b0 / 0.18)) * (1 - ss(0.5, 1.3, b0));   // 往上升的劲慢慢用完，不要一下子切断（手肘会抖一下）
       const sp2 = hypot(S.vx, S.vz); if (sp2 > 1.5 && u < 0.97) { const dd = wrap(atan2(S.vx, S.vz) - S.yaw); S.yv = 5.2 * Math.tanh(dd * 1.35); } else face(2.2, dt); P.pitch = clamp(-(S.alt - old) / max(dt, 1e-3) * 0.045, -0.5, 0.55) * ss(0, 0.30, b0); P.roll = clamp(-S.yv * 0.16, -0.7, 0.7) * ss(0, 0.30, b0);
      if (S.fight && S.alt < 2.5 && u > 0.03) hurt('ball', 0.26, { x: S.x * size, y: (S.alt + 0.6) * size, z: S.z * size, r: 7.5, dur: 0.05, push: 1.3 });
      if (S.alt < 2.4 && first('k' + floor(t * 16))) { ripple(S.x, S.z, 0.9); SP.burst(S.x, S.z, 26, 2.4, 3.0, 1, 1.0); for (const j of [-1, 1]) { const [u, w] = rot(j * 2.6, -1.0, S.yaw); if (M2.fx.wet(S.x + u, S.z + w)) X.geyser((S.x + u) * size, (S.z + w) * size, 7, 1.6, 1.9); } } if (s > 0.36 && first('over')) { X.shock(S.x * size, S.alt * size + 5, S.z * size, 46, 0.7, 0.070); X.dome(S.x * size, S.z * size, 56, 0.8, 0.9, 0, 1); M2.fx.punch(0.5); S.shake = max(S.shake, 2.2); S.hits++; say('over'); }
      if (down > 0) { S.alt = mix(S.alt, 0, down); S.vx *= exp(-dt * 4); S.vz *= exp(-dt * 4); } }
    P.dy = max(P.dy, 0); S.sw = (t < 0.5 ? 0 : S.sw || 0) + (min(12, hypot(S.vx, S.vz)) - (S.sw || 0)) * min(1, dt * 7); /* 脚往后拖多少：慢慢跟上速度，起步那一格才不会突然多一截 */ for (const f of F) { const y = BODY_Y + S.alt - [1.35, 1.75, 1.70][f.k] + 0.06 * sin(S.T * 5 + f.k * 2 + f.sd), z = [2.5, 0.1, -2.0][f.k] - 0.05 * S.sw; local(f, [1.75, 1.35, 1.15][f.k], y, z, S.fly, 0); f.free = S.fly * (f.k ? 0.85 : 1); f.wx = 1.15; f.fc = 0.75; }
    if (t > 5.2 && first('land')) { S.alt = 0; for (const f of F) { homeOf(f, f.at); f.yaw = S.yaw; f.w = 0; land(f, 1.1); } SP.burst(S.x, S.z, 120, 3.8, 4, 5, 1.8); { const c = [S.x * size, 0, S.z * size]; if (M2.fx.wet(S.x, S.z)) X.water(c[0], c[2], 20, 2.0, 1.0); X.ring(c[0], c[2], 38, 1.2, 1.1, 1); X.dome(c[0], c[2], 42, 0.9, 0.8, 0, 1); M2.fx.ringOf(c, 9, 20, (x, z) => X.geyser(x, z, rnd(5, 8), 1.6, 1.5, 0.12)); M2.fx.tide(c, 4, 1.4, 30, 3); M2.fx.punch(0.7); } S.shake = max(S.shake, 2.0); hurt('ball', 0.18, { x: S.x * size, y: 0, z: S.z * size, r: 12, push: 1 }); say('land'); } if (t > 5.9) { S.vx = S.vz = 0; done(); }
  }

  // ───────── 打王：跌倒、发怒、倒下（2026-12-26）─────────
  const hush = () => { for (let i = 0; i < 6; i++) X.orb(i, 0, 0, 0, 0); X.hole(0, 0, 0, 0); S.see = null; S.tun = S.zoom = S.suck = S.grav = 0; };   // 放到一半被打断：手上的光球、黑洞收掉
  const flop = (n, R) => { for (const f of F) if (f.k) land(f, 0.8); SP.burst(S.x, S.z, n, 5.2, 6.4, 4, 2.6); ripple(S.x, S.z, 2.4); if (M2.fx.wet(S.x, S.z)) X.water(S.x * size, S.z * size, R, 1.9, 1.0); X.shock(S.x * size, 3, S.z * size, 34, 0.7, 0.045); M2.fx.punch(0.8); S.shake = max(S.shake, 2.2); };
  function stun(t, dt) {   // 撑不住了：整只趴进水里，翅膀摊开、嘴巴张着，头和嘴都打得到（约 5 秒）→ 抖一抖爬起来
    stop(dt, 8); const c = S.hard ? HK.stun : 0, k = ss(0, 0.24, t) * (1 - ss(3.55 - c, 4.35 - c, t)), q = S.T; if (first('in')) { hush(); say('stun'); }
    P.dy = -1.12 * k - 0.22 * bell(0.18, 0.28, 0.32, 0.55, t); P.pitch = 0.08 * k; P.np = 0.16 * k; P.nr = 0.15 * k * sin(q * 2.3); P.ny = 0.20 * k * sin(q * 1.1); P.hc = 0.3; P.jaw = 0.15 + (0.55 + 0.12 * sin(q * 5)) * k; P.raise = mix(1.02, 0.12, k); P.spread = 0.26 * k; P.rl = 0.07 * k * sin(q * 6.1); P.rr = 0.07 * k * sin(q * 5.3 + 1); P.amp = 0.03 + 0.03 * k; P.glow = 1 - 0.55 * k; P.look = 1 - 0.85 * k; P.sway = 0.12 * k * sin(q * 1.7);
    if (t > 0.20 && first('hit')) { flop(240, 22); say('land'); } if (t > 3.7 - c && first('up')) { SP.burst(S.x, S.z, 160, 3.4, 6.5, 2, 2.4); ripple(S.x, S.z, 1.8); say('gust'); } if (t > 4.5 - c) done(0.5, 1.0);
  }
  function anger(t, dt) {   // 换阶段：先缩成一团，再猛地张开翅膀吼一声，把人推开；接着马上放一招大的
    if (t < 0.6) face(1.3, dt); stop(dt, 5); const a = ss(0, 0.55, t), o = ss(0.62, 0.78, t), e = ss(2.5, 3.2, t), c = a * (1 - o), h = o * (1 - e); if (first('in')) hush();
    P.dy = -0.70 * c + 0.42 * h; P.pitch = 0.18 * c - 0.24 * h; P.raise = 1.02 - 0.72 * c + 0.46 * h; P.spread = -0.32 * c; P.amp = 0.03 + 0.44 * h; P.hz = mix(0.8, 3.0, o); P.jaw = 0.15 + 0.95 * bell(0.66, 0.82, 2.2, 2.7, t); P.glow = 1 - 0.4 * c + 1.5 * h; P.eye = 1.5 * h; P.hc = 0.6;
    if (t > 0.70 && first('roar')) { const c0 = [S.x * size, 0, S.z * size]; SP.burst(S.x, S.z, 320, 4.4, 9.5, 2, 2.6); for (const p of [2.6, 2.0]) ripple(S.x, S.z, p); X.dome(c0[0], c0[2], 110, 1.3, 1.2); X.ring(c0[0], c0[2], 80, 1.5, 1.2); X.shock(c0[0], 6, c0[2], 80, 1.1, 0.070); X.lamp(c0[0], 10, c0[2], 46, 3.0, 2.0, 5.4, 1.2, 0.05); X.flash(0.7); M2.fx.punch(1.2); M2.fx.ringOf(c0, 14, 30, (x, z) => X0.geyser(x, z, rnd(7, 11), 1.8, 1.6, 0.10 + rnd(0, 0.10))); hurt('wind', 0, { x: c0[0], z: c0[2], yaw: S.yaw, a: 9, r: 70, dur: 0.35, push: 1.8 }); S.shake = max(S.shake, 3.2); say('howl'); }
    if (t > 3.2) { S.pend = S.phase > 2 ? 'press' : S.phase > 1 ? 'rings' : ''; done(0.2, 0.4); }
  }
  function die(t, dt) {   // 倒下：仰起来叫一声 → 整只垮进湖里 → 从身体里面亮起来 → 碎成一片片光（光片在 shard.js，外面看 S.crack）
    stop(dt, 5); if (first('in')) { hush(); say('howl'); X.flash(0.8); M2.fx.punch(1.5); S.crack = 0; } S.alt = max(0, S.a0 - 0.5 * grav * t * t); S.fly = S.alt > 0.02 ? 1 : 0;
    const u = bell(0.0, 0.34, 1.05, 1.42, t), k = ss(1.18, 1.52, t), g = ss(1.9, 2.9, t), q = S.T;
    P.dy = 0.36 * u - 1.24 * k; P.pitch = -0.36 * u + 0.10 * k; P.np = -0.30 * u + 0.20 * k; P.nr = 0.24 * k; P.jaw = 0.15 + 0.9 * u + 0.40 * k; P.raise = 1.02 + 0.44 * u - 0.94 * k; P.spread = 0.30 * k; P.amp = 0.03 + 0.42 * u; P.hz = 3.6; P.glow = 1 + 0.8 * u + 2.4 * g; P.eye = 1.2 * u + 1.6 * g; P.look = 0.1; P.sl = 0.05 * sin(q * 9) * u; P.hc = 0.3;
    if (t > 1.42 && first('hit')) { flop(420, 34); X.flash(0.4); S.shake = max(S.shake, 3.0); say('slam2', 0); }
    if (t > 2.05 && first('glow')) { X.lamp(S.x * size, 5, S.z * size, 40, 1.6, 2.6, 4.2, 1.6, 0.9); say('star', 0.62 / pace); }
    if (t > 2.72 && first('crack')) { X.flash(1.2); X.shock(S.x * size, 5, S.z * size, 70, 1.1, 0.060); X.dome(S.x * size, S.z * size, 95, 1.4, 1.1); ripple(S.x, S.z, 2.4); S.shake = max(S.shake, 1.6); S.crack = 1; say('shatter'); }
    if (S.crack) { S.crack = 1 + max(0, t - 2.72) / pace; K.U.uKX.value.x = clamp((t - 2.72) / 1.25, 0.001, 1.2); if (t > 4.1) { S.gone = true; S.name = false; } }
  }
  // 身上打得到的地方：一颗颗球（真的米）。w＝打中算几倍（boss.md：翅根、嘴巴、腹侧是弱点，脚上有甲壳）
  const PART = [], pv = V(), spot = (b, r, w, n, dx = 0, dy = 0, dz = 0) => { const e = K.B[b].matrixWorld.elements; PART.push({ x: e[12] + (e[0] * dx + e[4] * dy + e[8] * dz), y: e[13] + (e[1] * dx + e[5] * dy + e[9] * dz), z: e[14] + (e[2] * dx + e[6] * dy + e[10] * dz), r, w, n, b }); };
  function parts() {
    PART.length = 0; if (!K.root.visible || S.gone || S.dead || S.mode === 'sleep') return PART; const open = S.mode === 'stun' || P.jaw > 0.45;
    spot(2, 2.5, 1.25, '頭'); spot(2, 1.7, open ? 1.6 : 1.3, '口器', 0, -0.25, 0.95); spot(1, 2.0, 1.1, '頸'); spot(0, 3.0, 1.0, '胸'); for (const s of [1, -1]) spot(0, 1.7, 1.5, '翅根', s * 0.85, 0.55, 0.1);
    for (let i = 0; i < 20; i += 2) spot(5 + i, mix(2.1, 0.9, i / 19), i < 8 ? 1.2 : 1.0, i < 8 ? '腹側' : '尾');
    for (const g of K.legs) { const a = K.B[g.b + 3].matrixWorld.elements, b = K.B[g.b + 2].matrixWorld.elements, c = K.B[g.b + 1].matrixWorld.elements; PART.push({ x: a[12], y: a[13] + 0.4, z: a[14], r: 1.35, w: 0.85, n: '腳', b: g.b + 3 }, { x: b[12], y: b[13], z: b[14], r: 1.15, w: 0.9, n: '腳', b: g.b + 2 }, { x: mix(b[12], c[12], 0.32), y: mix(b[13], c[13], 0.32), z: mix(b[14], c[14], 0.32), r: 1.0, w: 1.0, n: '關節', b: g.b + 2 }); }
    return PART;
  }
  const cutIn = (m) => { if (S.mode === 'stalk' || CUT[S.mode]) go(m); else S.pend = m; };   // 打断：地上的招马上断，天上的等牠落地
  const war = {   // 交给 fight.js：开打／收掉、换到第几阶段、跌倒、倒下
    HURT, parts, on(v, hard = false, trio = false) { S.trio = v && trio ? 1 : 0; if (K.form) K.form(0); if (K.petal) K.petal.off(); S.fight = v ? 1 : 0; S.hard = v && hard ? 1 : 0; S.phase = 1; S.near = v ? 6.6 : 10.2; S.pend = ''; S.dead = false; S.crack = 0; HURT.length = 0; K.U.uKX.value.x = 0; }, stage(p) { S.phase = p; S.near = [6.6, 6.2, 5.8][p - 1]; S.pend = ''; cutIn(p > 2 && K.morph && !K.formNo ? 'morph' : 'anger'); }, trip() { if (S.mode !== 'anger' && S.pend !== 'anger' && S.mode !== 'morph' && S.pend !== 'morph') cutIn('stun'); },
    kill() { S.dead = true; HURT.length = 0; S.pend = ''; S.a0 = AIR[S.mode] ? S.alt || 0 : 0; S.sc = 1; S.gone = false; go('die'); },
  };

  const DN = dancer({ S, P, F, K, lair, rot, homeOf, plant, land, Z: size, ripple });   // 照编舞谱摆姿势（kingdance.js）
  // ───────── 星塵招式（kingstar.js）─────────
  const hv = V(), MC = { crash: (x, z, p, rock) => { if (CR) CR.hit(K.U.uKF.value.w, x, z, p, rock); }, hurt, S, P, F, K, SP, X, Z: size, pace, BODY_Y, lair, hall: tub, rot, homeOf, plant, land, ripple, face, stop, first, done, say, hold, rnd, W: () => W, head: (o) => { const b = K.bone('頭'); b.getWorldPosition(hv); o.x = hv.x; o.y = hv.y; o.z = hv.z; const e = b.matrixWorld.elements, L = hypot(e[8], e[9], e[10]) || 1; o.fx = e[8] / L; o.fy = e[9] / L; o.fz = e[10] / L; } }, M2 = starMoves(MC); M2.morph = morphMove(MC, M2.fx);   // fx、fy、fz＝脸朝哪

  // 四片翅膀各自追着自己的目标：前翅先到、后翅慢半拍；往上抬翅尖就往下垂、往下压翅尖就往上翘，停下来还会晃一下
  const wg = [0, 1, 2, 3].map((i) => ({ hd: i > 1, sd: i % 2 ? -1 : 1, r: i > 1 ? 0.47 : 1.02, rv: 0, s: 0, sv: 0, b: 0, bv: 0 }));
  function fan(dt) {
    const v = (k) => (sp[k] ? sp[k].v : 0), vy = v('dy'), vr = v('roll'), vt = v('yaw') + S.yv; for (const w of wg) {
      const L = w.sd > 0, R = (P.raise + (L ? P.rl : P.rr)) * (w.hd ? 0.46 : 1) + (w.hd ? (L ? P.hl : P.hr) : 0), A = P.spread + (L ? P.sl : P.sr) * (w.hd ? 1.15 : 1) - w.sd * clamp(vt * 0.09, -0.4, 0.4), f = TAU * (w.hd ? 1.30 : 1.80), n = Math.ceil(dt / 0.008), h = dt / n;
      for (let i = 0; i < n; i++) { w.rv += (f * f * (R - w.r) - 1.24 * f * w.rv) * h; w.r += w.rv * h; w.sv += (f * f * (A - w.s) - 1.36 * f * w.sv) * h; w.s += w.sv * h; const q = TAU * 2.3, B = clamp(0.32 * (w.rv + 0.20 * vy + 0.9 * w.sd * vr), -0.80, 0.90); w.bv += (q * q * (B - w.b) - 0.80 * q * w.bv) * h; w.b += w.bv * h; } }
  }
  // ───────── 每一帧 ─────────
  const ly = new Float32Array(20), lp = new Float32Array(20); let pvx = 0, pvz = 0, T = 0;   // T＝王自己的时间（照 pace 走得慢一点）
  function update(dt) {
    dt = min(dt, 0.05) * pace; T += dt; const t = T; S.T = t; K.U.uKF.value.w = t; W = see(); const vis = S.mode !== 'sleep'; K.root.visible = vis; SP.mesh.visible = vis; if (CR) CR.update(t); if (!vis) { think(dt); return ev.splice(0); } if (dt <= 0) return ev.splice(0);
    think(dt); feet(dt); const b0 = floor(beat); beat += dt * P.hz; if (floor(beat) !== b0 && P.amp > 0.10 && S.mode !== 'rise') say('flap', P.amp); const alt = AIR[S.mode] ? S.alt || 0 : 0;
    // 尾巴一节节慢半拍跟上（转身、冲刺的时候甩起来）
    const q = 1 - exp(-dt * 13), ax = (S.vx - pvx) / dt, az = (S.vz - pvz) / dt; pvx = S.vx; pvz = S.vz; S.af = (S.af || 0) + (clamp((ax * sin(S.yaw) + az * cos(S.yaw)) * 0.0011, -0.05, 0.05) - (S.af || 0)) * (1 - exp(-dt * 11)); const af = S.af; const vt = sp.yaw ? sp.yaw.v : 0, vp = sp.pitch ? sp.pitch.v : 0; let a = clamp(-(S.yv + vt) * 0.055, -0.18, 0.18), b = af + clamp(-vp * 0.035, -0.09, 0.09); for (let i = 0; i < 20; i++) { ly[i] += (a - ly[i]) * q; lp[i] += (b - lp[i]) * q; a = ly[i]; b = lp[i]; K.twist[i * 2] = lp[i] * (1 - P.lash); K.twist[i * 2 + 1] = ly[i] * (1 - P.lash); }
    let lx = 0, lyy = 0; if (W) { const lm = S.mode === 'rise' ? 0.75 : S.mode === 'stalk' ? (K.formNo ? 0.30 : 0.45) : S.mode === 'beam' ? 0.22 + (K.formNo ? 0.08 : 0.23) * ss(1.4, 2.0, S.t) : 0.22; /* 头最多转多少去看人：出招时少转一点，身体会转过去；转太多手会穿过脸 */ lx = clamp(wrap(atan2(W.x - S.x, W.z - S.z) - S.yaw), -lm, lm) * P.look; S.lx = sp.lx ? sp.lx.x : 0; lyy = clamp(atan2(2.0 + alt - (W.y || 0) - 1.4, max(2, hypot(W.x - S.x, W.z - S.z) - 2.5)), -0.35, 0.6) * P.look; }
    const f1 = (k, f, d) => to(k, P[k], f, dt, d); const dy = S.mode === 'rise' ? P.dy : f1('dy', S.dance ? 4.0 : 3.0, 0.75), fl = S.mode === 'skim'; if (S.mode === 'rise') snap('dy', P.dy);
    const D = S.dance, bp = D ? to('pitch', P.pitch, 4.2, dt, 0.72) : f1('pitch', 2.6, 0.8), br = D ? to('roll', P.roll, 3.6, dt, 0.75) : f1('roll', 2.2, 0.9), bt = f1('yaw', D ? 4.2 : 2.4, 0.78), bx = f1('dx', D ? 3.6 : 1.6, 0.8), bz = f1('dz', D ? 3.6 : 1.6, 0.8), hc = f1('hc', 3, 1), [ox, oz] = rot(bx, bz, S.yaw); fan(dt);
    K.pose({ t, neck: [f1('np', 3.4, 0.8) - hc * bp, f1('ny', 3.2, 0.8) - hc * bt, f1('nr', 2.6, 0.75) - 0.8 * hc * br], wing: wg, base: -0.92 * bp * (1 - P.lash), sx: S.x + ox, sz: S.z + oz, dy: dy + alt + (fl ? 0.10 * sin(t * 4.6) : 0), yaw: S.yaw + bt, pitch: bp + clamp(af * 1.2, -0.05, 0.05), roll: br - S.yv * 0.03, look: [to('lx', lx, 1.6, dt), to('ly', lyy, 1.6, dt)], jaw: f1('jaw', 6.5, 0.8), curl: P.curl, cock: f1('cock', 2.6, 0.9), lash: f1('lash', 3, 1), sway: f1('sway', 5, 0.85), amp: f1('amp', 2.4, 1), beat, glow: f1('glow', 1.6, 1), eye: f1('eye', 2.2, 1), feel: [to('fx', clamp(-(S.yv + vt) * 0.10, -0.32, 0.32), 1.5, dt, 0.5), to('fz', clamp(af * 5 - vp * 0.09, -0.34, 0.34), 1.8, dt, 0.45)] }); { const q = max(S.sc, 0.001), c = S.pin; K.root.scale.setScalar(q); if (q < 1 && c) K.root.position.set(c[0] * (1 - q), c[1] * (1 - q), c[2] * (1 - q)); else K.root.position.set(0, 0, 0); if (S.gone) K.root.visible = false; } K.root.updateMatrixWorld(true);   // 挪移：整只缩进星星里、再从另一颗星星里长出来
    { S.lit = (S.lit || 0) + ((S.mode === 'rise' && !S.down ? (S.t > fall.boom + 0.2 ? 0.6 : 0) : 1) - (S.lit || 0)) * min(1, dt * 1.6); K.bone('頭').getWorldPosition(hv); const [a, b] = rot(-1.1, 3.6, S.yaw); K.U.uKH.value.set(hv.x + a * size, hv.y + 1.3 * size, hv.z + b * size, S.lit * (K.faceK ?? 6)); }   // 面光：在脸的前面偏一边、高一点；从天上掉下来的时候不开（只看得到两点眼睛的光）
    K.W.uWe.value.z = clamp(P.amp * 1.6 - 0.1, 0, 0.7);
    if (S.shake > 0) { S.shake = max(0, S.shake - dt / 0.55); const k = (S.far9 ? 0.28 : 1) * S.shake * S.shake * 0.085 * clamp(1.4 - (W ? hypot(W.x - S.x, W.z - S.z) : 10) / 26, 0.25, 1); camera.position.x += k * sin(t * 71); camera.position.y += k * sin(t * 83 + 1); camera.position.z += k * sin(t * 64 + 2); } return ev.splice(0);
  }
  for (const f of F) homeOf(f, f.at);
  return { K, S, P, F, G, size, fall, crash: CR, war, get at() { return { x: S.x * size, z: S.z * size }; }, update, bodies, splash: SP, skip, wake: () => { if (S.mode === 'sleep') S.wake = 1; }, play: (m) => { if (m === 'rise') { if (K.form) K.form(0); S.lit = 0; S.down = false; S.mode = 'sleep'; S.wake = 1; S.x = S.yaw = 0; S.z = MZ; } else if (S.mode === 'stalk' || S.mode === 'sleep') { if (S.mode === 'sleep') { snap('dy', 0); S.name = true; } go(m); S.last = m; } }, sleep() { S.lit = 0; S.down = false; S.mode = 'sleep'; S.t = 0; S.wake = 0; S.name = false; S.x = S.yaw = S.vx = S.vz = S.yv = S.alt = S.fly = 0; S.z = MZ; K.root.visible = SP.mesh.visible = false; if (CR) CR.off(); X.off(); S.sc = 1; S.gone = false; S.past.length = 0; war.on(0); S.see = null; S.tun = S.zoom = S.suck = S.grav = 0; if (hall.calm) hall.calm(); tidy(); }, calm: () => { tidy(); war.on(0); snap('dy', 0); S.name = true; hush(); S.vx = S.vz = S.yv = S.alt = 0; S.past.length = 0; go('stalk'); S.wait = 3; }, moves: star ? [...MOVES, ...STAR_MOVES] : MOVES, tris: K.tris };
}
