// photo.js — 拍照模式（2026-12-25）。第一次按才载进来，平常不占任何东西
//   · 按 C 或下面那颗「拍照」进来：人停在原地，镜头可以繞著人转、也可以自由走；界面全部收起来，只留快门和一块调整的小面板
//   · 点画面哪里，哪里就清楚；背景虛化是真的镜头做法——按快门以后，镜头从几十个不同的位置各看一眼，叠起来才算一张（photofx.js）
//   · 画面和存下来的照片是同一个样子：框里看到什么就拍到什么，照片另外用更大的尺寸重画（最多 3840 × 2160 那么多点）
//   · 程式分四支：这支管镜头、快门、面板；heropose.js＝人物姿势、photofx.js＝虛化和冲洗、photolook.js＝滤镜
//   · 检查用：window.__photo（enter / exit / set / shoot / probe）
import { pic } from './files.js';
import * as THREE from 'three';
import { CLOCK } from './clock.js';
import { POSES, buildPoser, camFloor } from './heropose.js';
import { LOOKS } from './photolook.js';
import { buildPhotoFx } from './photofx.js';
import { CSS, ART, FIG } from './photoui.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, D2R = Math.PI / 180;
const RATIOS = [['full', '滿版', 'Full', 0], ['cine', '21:9', '21:9', 21 / 9], ['wide', '16:9', '16:9', 16 / 9], ['film', '3:2', '3:2', 1.5], ['sq', '1:1', '1:1', 1], ['post', '4:5', '4:5', 0.8], ['tall', '9:16', '9:16', 9 / 16]];
const MM = [[17, '超廣角', 'Ultra wide'], [24, '廣角', 'Wide'], [35, '標準', 'Standard'], [50, '人像', 'Portrait'], [85, '特寫', 'Close-up'], [135, '望遠', 'Telephoto']];
const mmToFov = (mm) => (2 * Math.atan(12 / mm)) / D2R, fovToMm = (f) => 12 / Math.tan((f * D2R) / 2);   // 照 35 毫米底片（高 24 毫米）算
const COUNT = 64, COUNT_FX = 112, LEAST = 28;   // 一张照片叠几次；光斑换形状、慢快門要多叠一点才不会看到一格一格。电脑慢的话到时间就停，最少叠 LEAST 次

// 镜头那块玻璃上的点：先来的几个就已经分得很开（R2 数列），所以叠到一半也是均匀的
function lensPoints(shape) {
  const L = [];
  // 圆的：一个个放，每次挑离别人（和边）最远的地方 → 不管叠到第几张都铺得匀、外圈是圆的。以前拿一串小数当角度，每次加 0.5698 圈、很接近七分之四，亮点会变成 7 瓣的雪花（2026-12-25）
  if (shape === 'round') {
    let h = 5; const R = () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    L.push([0, 0]); while (L.length < 128) { let best = null, far = -1; for (let k = 0; k < 500; k++) { const r = Math.sqrt(R()), a = 6.2831853 * R(), x = Math.cos(a) * r, y = Math.sin(a) * r; let d = (1 - r) * 2; for (const p of L) { d = Math.min(d, Math.hypot(p[0] - x, p[1] - y)); if (d <= far) break; } if (d > far) { far = d; best = [x, y]; } } L.push(best); }
    return L;
  }
  for (let i = 0; L.length < 256 && i < 4000; i++) {
    const u = (0.5 + i * 0.7548776662) % 1, v = (0.5 + i * 0.569840291) % 1;
    const x = u * 2.4 - 1.2, y = v * 2.4 - 1.2; if (shape === 'heart') { const X = x * 1.02, Y = y * 1.02 + 0.12, t = X * X + Y * Y - 1; if (t * t * t - X * X * Y * Y * Y <= 0) L.push([x * 0.95, y * 0.95]); continue; }
    let a = Math.atan2(x, y), r = Math.hypot(x, y); a = Math.abs(((a % 1.2566371) + 1.8849556) % 1.2566371 - 0.6283185); a = 0.6283185 - a; if (r <= (1.2 * 0.52 * 0.5877853) / (1.2 * Math.sin(a) + 0.52 * Math.sin(0.6283185 - a))) L.push([x, y]);   // 五角星
  } return L;
}

export function buildPhoto(w) {
  const { renderer, scene, camera, canvas, state } = w, D = document, B = D.body, KIT = window.__uiKit, { T, K, EN } = KIT, say = (zh, en) => (EN ? en : zh);
  const M = () => B.classList.contains('m'), TCH = matchMedia('(pointer: coarse)').matches, el = (t, c = '', h = '') => { const e = D.createElement(t); if (c) e.className = c; if (h) e.innerHTML = h; return e; };
  const C = {   // 现在的设定（离开再进来还在）
    way: 'orbit', roll: 0, blur: 34, shape: 'round', slow: false, tiny: false, auto: true, look: 0, lookK: 100, ev: 0, con: 0, sat: 0, temp: 0, soft: 0, vig: 0, grain: 0,
    hero: true, pose: 'stand', face: 'smile', eye: true, turn: 0, wind: 14, folk: true, bits: true, hold: false, ratio: 'full', grid: false, border: 'none', name: false,
  };
  // 虛化：绕着人转、自由看各记各的（对着人＝背景糊一点好看；拍风景、拍屋里＝预设几乎不糊，不然整间房都是糊的）
  const BL = { orbit: 34, look: 12, was: null }, wayIs = (v) => { if (C.way === v) return; BL[C.way] = C.tiny && BL.was !== null ? BL.was : C.blur; if (C.tiny) BL.was = BL[v]; else C.blur = BL[v]; C.way = v; };
  let on = false, closing = 0, last = 0, tHero = 0, fx = null, fxOn = false, saved = null, hid = false, tab = M() ? '' : 'lens', shot = null, settle = 0, redraw = false, n = 0, lock = false, tied = false;
  // ───────── 镜头 ─────────
  //   way＝orbit：眼睛离 p 点 d 米、绕着它转；look：眼睛就在 p 点（d＝0），转的是头。G＝要去的样子、N＝现在的样子（慢慢靠过去）
  const G = { p: new THREE.Vector3(), d: 3, yaw: 0, pitch: 0, roll: 0, fov: 70 }, N = { p: new THREE.Vector3(), d: 3, yaw: 0, pitch: 0, roll: 0, fov: 70 }, eye = new THREE.Vector3(), fwd = new THREE.Vector3(), rt = new THREE.Vector3(), up = new THREE.Vector3(), vel = new THREE.Vector3(), tmp = new THREE.Vector3(), keys = new Set();
  const dirOf = (y, p, o) => o.set(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)); let still = 0, moved = true, dRoom = 1e9;
  // 这里不能放镜头：钻进地里、墙里、水里
  function bad(x, y, z) { const R = w.home(); if (R) { if (y < R.floorY + 0.12 || y > R.floorY + 2.75) return true; const [a, b] = R.collide(x, z); return Math.hypot(a - x, b - z) > 0.19 || (y < R.floorY + 1.0 && !R.free(x, z)); } return y < w.ground(x, z) + 0.14 || w.solid(x, z, y) || w.solid(x + 0.16, z, y) || w.solid(x - 0.16, z, y) || w.solid(x, z + 0.16, y) || w.solid(x, z - 0.16, y); }
  // 从 p 往后退，最远能退几米
  function room(p, f, d) { let ok = 0; const st = 0.16; for (let s = st; s <= d + st; s += st) { const q = Math.min(s, d); if (bad(p.x - f.x * q, p.y - f.y * q, p.z - f.z * q)) { let a = ok, b = q; for (let k = 0; k < 5; k++) { const m = (a + b) / 2; if (bad(p.x - f.x * m, p.y - f.y * m, p.z - f.z * m)) b = m; else a = m; } return Math.max(0.12, a); } ok = q; if (q === d) break; } return d; }
  const heroHead = (o) => (POSER ? POSER.r.B.Head.bone.getWorldPosition(o).addScaledVector(AYv, 0.1) : null), AYv = new THREE.Vector3(0, 1, 0);
  function control(dt) {
    const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0), s = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0), u = (keys.has('e') ? 1 : 0) - (keys.has('q') ? 1 : 0), run = keys.has('shift') ? 3.5 : 1, orb = C.way === 'orbit';
    const h = Math.max(0, eye.y - w.ground(eye.x, eye.z)), sp = (w.home() ? 1.3 : orb ? clamp(G.d * 0.55, 0.5, 5) : clamp(h * 0.55, 2.6, 90)) * run, zoom = clamp(N.fov / 60, 0.25, 1);
    dirOf(N.yaw, orb ? 0 : N.pitch, fwd); rt.set(Math.cos(N.yaw), 0, -Math.sin(N.yaw)); tmp.set(0, 0, 0).addScaledVector(fwd, f).addScaledVector(rt, s); tmp.y += u; if (tmp.lengthSq() > 1) tmp.normalize(); tmp.multiplyScalar(sp * (orb ? 1 : zoom)); vel.lerp(tmp, 1 - Math.exp(-dt * 9)); if (vel.lengthSq() < 1e-6) vel.set(0, 0, 0);
    if (vel.lengthSq() > 0) push(vel.x * dt, vel.y * dt, vel.z * dt); const r = (keys.has('x') ? 1 : 0) - (keys.has('z') ? 1 : 0); if (r) { C.roll = clamp(C.roll + r * dt * 26, -45, 45); G.roll = C.roll; paint(); }
    // 慢慢靠过去；差一点点就直接到位（定格叠图要完全不动才开始）
    const k = 1 - Math.exp(-dt * 13), k2 = 1 - Math.exp(-dt * 8); const step = (a, q, e) => { const v = G[a] - N[a]; if (Math.abs(v) < e) { if (N[a] !== G[a]) { N[a] = G[a]; } return Math.abs(v) > 0; } N[a] += v * q; return true; };
    let mv = step('yaw', k, 2e-5); mv = step('pitch', k, 2e-5) || mv; mv = step('roll', k2, 0.004) || mv; mv = step('fov', k2, 0.003) || mv; mv = step('d', k2, 0.0006) || mv; const q = tmp.copy(G.p).sub(N.p), L = q.length(); if (L > 0) { if (L < 0.0004) N.p.copy(G.p); else N.p.addScaledVector(q, k); mv = true; }
    dirOf(N.yaw, N.pitch, fwd); let d = N.d; if (orb && d > 0) { const m = room(N.p, fwd, d); dRoom = m < dRoom ? m : dRoom + (m - dRoom) * Math.min(1, dt * 5); if (Math.abs(dRoom - m) < 0.002) dRoom = m; else mv = true; d = Math.min(d, dRoom); }
    eye.copy(N.p).addScaledVector(fwd, -d); eye.y = Math.max(eye.y, lowest(eye.x, eye.z)); moved = mv;
  }
  // 两位女生穿裙子：镜头靠近时不能压到裙摆底下往上看。最低＝从腰往下斜 19 度那条线（1 米外约 0.5 米高、2.5 米外就碰到地了，等于没限制）
  function lowest(x, z) {
    if (!heroOk() || !C.hero) return -1e9; return home0.y + camFloor(w.hero.rig().H.who, C.pose, Math.hypot(x - home0.x, z - home0.z));
  }
  // 挪一段：绕着人转时挪的是绕的那一点（离人最多 9 米），自由看时挪的是眼睛（碰到墙就贴着滑）
  function push(x, y, z) {
    if (C.way === 'orbit') { G.p.x += x; G.p.y += y; G.p.z += z; const o = home0; G.p.x = clamp(G.p.x, o.x - 9, o.x + 9); G.p.z = clamp(G.p.z, o.z - 9, o.z + 9); G.p.y = clamp(G.p.y, w.ground(G.p.x, G.p.z) + 0.05, o.y + 8); return; }
    const was = bad(G.p.x, G.p.y, G.p.z), go = (a, b, c) => { if (!was && bad(G.p.x + a, G.p.y + b, G.p.z + c)) return false; G.p.x += a; G.p.y += b; G.p.z += c; return true; }; if (!go(x, y, z)) { go(x, 0, 0); go(0, 0, z); go(0, y, 0); } G.p.y = Math.max(Math.min(G.p.y, 430), lowest(G.p.x, G.p.z));
  }
  const home0 = new THREE.Vector3();   // 人站的地方
  function turn(dx, dy) { const k = 0.005 * clamp(N.fov / 62, 0.14, 1.1); G.yaw -= dx * k; G.pitch = clamp(G.pitch - dy * k, -1.45, 1.45); }
  function pan(dx, dy) { const d = C.way === 'orbit' ? Math.max(0.6, N.d) : clamp(F.z || 6, 1.5, 60), k = (2 * d * Math.tan((N.fov * D2R) / 2)) / FR.h; dirOf(N.yaw, N.pitch, fwd); rt.set(Math.cos(N.yaw), 0, -Math.sin(N.yaw)); up.crossVectors(rt, fwd); push((-rt.x * dx + up.x * dy) * k, (-rt.y * dx + up.y * dy) * k, (-rt.z * dx + up.z * dy) * k); }
  function near(k) { if (C.way === 'orbit') { G.d = clamp(G.d * k, 0.45, 60); } else setMm(clamp(fovToMm(G.fov) / k, 14, 300)); }
  // 换焦段：绕着人转时人的大小不变（镜头跟着退远），变的是背景有多大；自由看时就是放大
  function setMm(mm, keep = false) { const f = clamp(mmToFov(mm), 4.5, 84); if (C.way === 'orbit' && !keep) G.d = clamp((G.d * Math.tan((G.fov * D2R) / 2)) / Math.tan((f * D2R) / 2), 0.45, 60); G.fov = f; paint(); }
  function setWay(v, first = false) {
    if (v === 'orbit' && !heroOk()) v = 'look'; if (C.way === v && !first) return; const was = C.way; wayIs(v);
    if (v === 'look') { G.p.copy(eye); N.p.copy(eye); G.d = N.d = 0; } else if (was === 'look') { const c = home0.clone(); c.y += 1.25; const d = tmp.copy(c).sub(eye), L = clamp(d.length(), 0.8, 12); G.p.copy(c); G.d = L; N.p.copy(eye).addScaledVector(dirOf(N.yaw, N.pitch, fwd), L); N.d = L; let y = Math.atan2(-d.x, -d.z); y = N.yaw + Math.atan2(Math.sin(y - N.yaw), Math.cos(y - N.yaw)); G.yaw = y; G.pitch = clamp(Math.asin(clamp(d.y / d.length(), -1, 1)), -1.2, 1.2); }
    dRoom = 1e9; paint(); aimFrame(); frMove = true; if (!first) wakeTips();
  }

  // ───────── 取景框：框里的画面跟框放在萤幕哪里、多大都没关系（镜头的正前方永远对着框的正中间）─────────
  const FR = { x: 0, y: 0, w: 1, h: 1 }, FG = { x: 0, y: 0, w: 1, h: 1 }; let frMove = true;
  const rem = () => parseFloat(getComputedStyle(D.documentElement).fontSize) || 16, ratio = () => RATIOS.find((r) => r[0] === C.ratio)[3];
  // 人在整张画面的哪里（像素，从左上角算）；没有人、人在画面外面就回 null
  function spot() {
    if (!heroOk() || !C.hero) return null; const W = innerWidth, H = innerHeight, f = dirOf(G.yaw, G.pitch, fwd), k = 2 * Math.tan((G.fov * D2R) / 2); rt.set(Math.cos(G.yaw), 0, -Math.sin(G.yaw)); up.crossVectors(rt, f);
    const at = (h) => { const q = tmp.copy(home0).sub(G.p).addScaledVector(f, G.d); q.y += h; const z = Math.max(0.05, q.dot(f)); return [W / 2 + (q.dot(rt) / (z * k)) * H, H / 2 - (q.dot(up) / (z * k)) * H, z]; }, a = at(1.75), b = at(0), c = at(1.3);
    return c[2] < 0.2 || c[0] < 0 || c[0] > W || a[1] > H || b[1] < 0 ? null : { x: c[0], w: (0.4 / (c[2] * k)) * H, y0: clamp(a[1], 0, H), y1: clamp(b[1], 0, H) };
  }
  function aimFrame() {
    const W = innerWidth, H = innerHeight, r = ratio(), u = rem(), m = M(), port = H > W, bar = hid ? 1.2 * u : (m ? (port ? 12.6 : 7.2) : 10.4) * u, open = !!tab && !hid, pl = PANE.offsetLeft, pt = PANE.offsetTop;
    if (!r) {   // 滿版：框就是整个萤幕。面板挡到人的话，整张画面挪开一点让人看得到（拍下来照旧是整张）
      let sx = 0, sy = 0; if (open) { const s = spot(); if (m && port) sy = clamp(!s ? (H - pt) / 2 : s.y1 - s.y0 > pt * 0.9 ? s.y0 - pt * 0.06 : (s.y0 + s.y1 - pt) / 2, 0, H - pt); else if (s) sx = clamp(s.x + Math.max(s.w, 2 * u) + u - pl, 0, W - pl); }
      Object.assign(FG, { x: -sx, y: -sy, w: W, h: H }); return;
    }
    let x0 = 1.4 * u, x1 = W - 1.4 * u, y0 = 1.2 * u, y1 = H - bar; if (open) { if (m && port) y1 = Math.max(H * 0.3, pt - 0.8 * u); else x1 = pl - 1.4 * u; }
    const bw = x1 - x0, bh = y1 - y0, wd = Math.min(bw, bh * r), hh = wd / r; Object.assign(FG, { x: x0 + (bw - wd) / 2, y: y0 + (bh - hh) / 2, w: wd, h: hh });
  }
  function moveFrame(dt, jump) { const k = jump ? 1 : 1 - Math.exp(-dt * 11); let mv = false; for (const a of ['x', 'y', 'w', 'h']) { const v = FG[a] - FR[a]; if (Math.abs(v) < 0.3) FR[a] = FG[a]; else { FR[a] += v * k; mv = true; } } if (mv || jump || frMove) paintFrame(); frMove = mv; return mv; }
  // 投影：fov＝框的上下视角。W、H＝画布多大、x…＝框在画布的哪里
  function project(W, H, x, y, fw, fh) {
    const p = 1 / Math.tan((N.fov * D2R) / 2); camera.clearViewOffset(); camera.fov = (2 * Math.atan(H / (p * fh))) / D2R; camera.aspect = W / H; camera.updateProjectionMatrix(); const e = camera.projectionMatrix.elements; e[8] = -(((x + fw / 2) / W) * 2 - 1); e[9] = ((y + fh / 2) / H) * 2 - 1; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  // ───────── 对焦：auto＝对着他的脸（没有人就对画面正中间）；点了画面＝对着那个地方，镜头怎么动都还是对着它 ─────────
  const F = { z: 3, want: 3, at: null, t: -1e9, busy: false };
  const depthOf = (p) => tmp.copy(p).sub(eye).dot(dirOf(N.yaw, N.pitch, fwd));
  // 没有深度图（手机）：从镜头一小步一小步看过去，碰到地或墙就是那里
  function march(o, d) { for (let t = 0.3; t < 600; t += 0.12 + t * 0.03) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, R = w.home(); if (R ? y < R.floorY || y > R.floorY + 2.8 || Math.hypot(R.collide(x, z)[0] - x, R.collide(x, z)[1] - z) > 0.4 : y < w.ground(x, z) || w.solid(x, z, y)) return t; } return 600; }
  const rayAt = (cx, cy, o) => { const u = ((cx - FR.x - FR.w / 2) / FR.h) * 2, v = -((cy - FR.y - FR.h / 2) / FR.h) * 2, t = Math.tan((N.fov * D2R) / 2); dirOf(N.yaw, N.pitch, fwd); rt.set(Math.cos(N.yaw), 0, -Math.sin(N.yaw)); up.crossVectors(rt, fwd); const c = Math.cos(N.roll * D2R), s = Math.sin(N.roll * D2R), X = (u * c - v * s) * t, Y = (u * s + v * c) * t; return o.copy(fwd).addScaledVector(rt, X).addScaledVector(up, Y); };   // 往前走 1 米时画面那一点在哪（没有归一）
  function focusAt(cx, cy) {
    const d = rayAt(cx, cy, new THREE.Vector3()); let z = fx && fxOn && w.fine ? null : NaN; if (z === null) { try { z = fxFar(cx / innerWidth, 1 - cy / innerHeight); } catch (e) { z = NaN; } }
    if (!(z > 0)) { const L = d.length(); z = march(eye, d.clone().normalize()) / L; const h = heroOk() && C.hero && heroHead(new THREE.Vector3()); if (h) { const q = h.sub(eye), k = q.dot(fwd); if (k > 0 && q.sub(d.clone().multiplyScalar(k)).length() < 0.55) z = Math.min(z, k); } }
    F.at = eye.clone().addScaledVector(d, Math.min(z, 3000)); F.want = Math.min(z, 3000); C.auto = false; F.t = performance.now(); mark(cx, cy); paint(); wake(); dirty();
  }
  let fxFar = () => NaN, tAuto = 0;
  function focus(dt) {
    let z = F.want; if (F.at) z = Math.max(0.15, depthOf(F.at)); else if (C.auto && face()) z = Math.max(0.12, FACE.z - 0.075);
    else if (fx && fxOn && w.fine && performance.now() - tAuto > 220 && !F.busy && !(CLOCK.held && n > 2)) { tAuto = performance.now(); F.busy = true; const a = clamp((FR.x + FR.w / 2) / innerWidth, 0.02, 0.98), b = clamp(1 - (FR.y + FR.h * 0.54) / innerHeight, 0.02, 0.98); fx.far(a, b).then((v) => { F.busy = false; if (v) F.want = Math.min(v, 3000); }, () => { F.busy = false; }); } else if (!w.fine && performance.now() - tAuto > 300) { tAuto = performance.now(); F.want = march(eye, dirOf(N.yaw, N.pitch, fwd).clone()); }
    F.want = z; const a = 1 / F.z, b = 1 / Math.max(0.12, z), v = b - a; if (Math.abs(v) < 1e-5 * (1 + b)) { F.z = 1 / b; return false; } F.z = 1 / (a + v * (1 - Math.exp(-dt * 7))); return true;
  }
  const HP = new THREE.Vector3(), FACE = { z: 0 };
  // 他的脸在不在框里（顺便量离镜头几米）
  function face() { if (!heroOk() || !C.hero || !POSER) return false; heroHead(HP); const q = tmp.copy(HP).sub(eye), z = q.dot(dirOf(N.yaw, N.pitch, fwd)); if (z < 0.1) return false; rt.set(Math.cos(N.yaw), 0, -Math.sin(N.yaw)); up.crossVectors(rt, fwd); const t = Math.tan((N.fov * D2R) / 2) * z; FACE.z = z; return Math.abs(q.dot(rt)) < t * (FR.w / FR.h) * 1.02 && Math.abs(q.dot(up)) < t * 1.02; }
  // 虛化有多强：b＝背景无限远的地方糊成画面高的几成（半径）。R＝那块镜头玻璃的半径（米）
  const lensR = () => { if (C.blur <= 0) return 0; const b = 0.05 * Math.pow(C.blur / 100, 1.7), p = 1 / Math.tan((N.fov * D2R) / 2); if (C.tiny) return (2 * 0.16 * Math.pow(C.blur / 100, 1.2) * F.z) / p; return Math.min((2 * b * F.z) / p, 0.04 + 0.56 * Math.pow(C.blur / 100, 2.2)); };   // 镜头那块玻璃有个上限：对着很远的地方时，近处的屋顶才不会糊成一团

  // ───────── 人物 ─────────
  let POSER = null, PH = null, turnTo = null, head0 = 0, hMove = true, HK = null; const heroOk = () => w.walk.on && w.walk.mode === 'walk' && !w.home() && w.hero.rig && !!w.hero.rig(), hc = new THREE.Vector3();
  function person(dt) {
    if (!heroOk()) return; const R = w.hero.rig(); if (PH !== R.H) { if (POSER) POSER.end(); PH = R.H; POSER = buildPoser(R.H, R.animate); HK = R.H.who.id; hMove = true; paintWho(); dirty(400); }
    if (turnTo !== null) { let d = turnTo - C.turn; d -= Math.round(d / 360) * 360; C.turn += d * (1 - Math.exp(-dt * 9)); if (Math.abs(d) < 0.4) { C.turn = turnTo; turnTo = null; } C.turn -= Math.round(C.turn / 360) * 360; paint(); }   // 按了「面向鏡頭」：慢慢转过来
    const h = head0 + C.turn * D2R, snapNow = !tHero; if (!CLOCK.held && !shot) tHero += dt; tHero = tHero || 1e-3; R.pose(home0, h, C.hero);
    hc.copy(eye).sub(home0).applyAxisAngle(AYv, -h); const mv = POSER.apply(C.pose, { t: tHero, dt: shot ? 0 : dt, cam: hc, look: C.eye, wind: C.wind / 100, smile: C.face === 'calm' ? 0 : 0.85, eyes: C.face === 'shut' ? 'shut' : CLOCK.held || shot ? 'open' : 'auto', snap: snapNow }); hMove = !!mv || turnTo !== null;
    const dHead = eye.distanceTo(heroHead(HP)); R.fade(C.hero ? ss(0.16, 0.3, dHead) : 0); if (C.hero) R.shade(home0, h, dt, !CLOCK.held || hMove); else R.shade(null);
  }

  // ───────── 每一格：map.js 的主回圈叫 pre → （城照常更新）→ lens → 画 → done ─────────
  const API = { get on() { return on; }, pre, lens, done, skip };
  const dirty = (ms = 0) => { n = 0; redraw = true; if (ms) settle = Math.max(settle, performance.now() + ms); };
  const HOLDN = () => (shot ? Math.min(C.shape !== 'round' ? 72 : 48, shot.exp || 999) : C.shape !== 'round' ? 96 : 72);   // 大约会叠几张（决定每一张要把缝补多宽）
  // 定格、什么都没变、也叠够了：不用再画，让显卡休息。只改调色的话重新冲洗一次就好
  function skip() {
    if (!on || closing || shot || !CLOCK.held || n < HOLDN() || keys.size || vel.lengthSq() > 0 || frMove || !fxOn || (heroOk() && w.hero.rig().H !== PH)) return false; const t = performance.now(); if (G.yaw !== N.yaw || G.pitch !== N.pitch || G.d !== N.d || G.fov !== N.fov || G.roll !== N.roll || !G.p.equals(N.p) || Math.abs(1 / F.z - 1 / Math.max(0.12, F.at ? depthOf(F.at) : F.want)) > 2e-5) return false;
    last = t; if (redraw) { redraw = false; tone(); w.fx.redraw(() => fx.develop(null)); peeks(); } else peeks(); return true;
  }
  function pre() {
    const now = performance.now(), dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
    if (closing) { const k = Math.min(1, (now - closing) / 260), e = k * k * (3 - 2 * k); if (saved.fly) { camera.position.lerpVectors(saved.from, saved.pos, e); camera.quaternion.slerpQuaternions(saved.q0, saved.quat, e); state.fov = saved.f0 + (saved.fov - saved.f0) * e; w.applyLens(); camera.updateMatrixWorld(); } if (k >= 1) finish(); return; }
    if (shot) { if (shot.phase === 1) bigger(); } else control(dt); person(dt); const fm = shot ? false : moveFrame(dt), fo = shot ? false : focus(dt);
    camera.position.copy(eye); camera.rotation.set(N.pitch, N.yaw, N.roll * D2R, 'YXZ'); project(innerWidth, innerHeight, FR.x, FR.y, FR.w, FR.h); camera.updateMatrixWorld(); state.fov = N.fov; state.target.copy(eye).addScaledVector(dirOf(N.yaw, N.pitch, fwd), 10);
    if (!shot) { if (moved || hMove || fm || fo) { still = now; n = 0; } lock = CLOCK.held && fxOn && now - still > 260 && now > settle && w.fx.res.s > 0.999; } follow();
  }
  const base = new THREE.Vector3(), PTS = { round: lensPoints('round'), star: lensPoints('star'), heart: lensPoints('heart') }; let kT = 0, kL = 0;
  function lens() {
    if (closing || !fxOn) return; let W = renderer.domElement.width, H = renderer.domElement.height; if (shot && shot.phase >= 2) project(W, H, 0, 0, W, H);
    base.copy(camera.position); const e = camera.projectionMatrix.elements, p = e[5], Rt = lensR(), RL = w.fine ? Math.min(Rt, C.tiny ? 0.02 : 0.11) : Math.min(Rt, 0.4); kT = 0.5 * p * Rt; kL = 0.5 * p * RL; const go = shot ? shot.phase === 2 : lock; if (!go) { if (n) n = 0; return; }
    n++; const i = n - 1, a = PTS[C.shape], q = a[i % a.length], jx = ((0.5 + i * 0.7548776662) % 1) - 0.5, jy = ((0.5 + i * 0.569840291) % 1) - 0.5; rt.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
    const dx = q[0] * RL, dy = q[1] * RL; camera.position.addScaledVector(rt, dx).addScaledVector(up, dy); e[8] += (jx * 2) / W - (e[0] * dx) / F.z; e[9] += (jy * 2) / H - (e[5] * dy) / F.z; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); camera.updateMatrixWorld(); if (shot && C.slow) { const t = performance.now(); CLOCK.step(clamp((t - (shot.t2 || t)) * 0.46, 23, 93)); shot.t2 = t; }   // 慢快門：一张照片里大约走过两秒半
  }
  // map.js 的后期做完以后叫：read＝成品（还没调色）、write＝要写到哪
  const LINK = {
    get full() { return !!shot || (CLOCK.held && performance.now() - still > 60); }, get lock() { return !!shot || n > 0; },
    draw(write, read) { tone(); const big = Math.min(0.05, 0.012 + 0.05 * (C.blur / 100)); if (n > 0) { const gap = (C.shape === 'round' ? 1.9 : 1.35) / Math.sqrt(HOLDN()); fx.frame(read, { n, f: F.z, fill: Math.max(0, kT - kL) + kL * gap, max: kT > kL * 1.02 ? big : Math.max(0.004, big * gap) }); } else fx.frame(read, { n: 0, k: kT, f: F.z, max: big }); fx.develop(write); },
  };
  function done() { if (closing) return; if (fxOn && n > 0) { camera.position.copy(base); camera.updateMatrixWorld(); } if (shot) expose(); else peeks(); }
  // 现在的调色 → 冲洗用的数字
  function tone() {
    const L = LOOKS[C.look][4] || {}, k = C.lookK / 100, S = fx.S, t = C.temp / 100, W = renderer.domElement.width ? 1 : 1; S.ex = renderer.toneMappingExposure * Math.pow(2, C.ev / 100 * 1.6) * W; S.look = C.look; S.lookK = k; S.wb = [Math.pow(1.32, t), 1, Math.pow(1.32, -t)]; S.soft = clamp((L.soft || 0) * k + C.soft / 100, 0, 1.2); S.hal = (L.hal || 0) * k; S.grain = clamp((L.grain || 0) * k * 0.55 + C.grain / 100, 0, 1.4);
    S.vig = clamp((w.fx.vig || 0) * (1 + (L.vig || 0) * k) + (C.vig / 100) * 0.75, 0, 1); S.con = C.con / 100; S.sat = C.sat / 100; S.frame = shot && shot.phase >= 2 ? [0, 0, 1, 1] : [FR.x / innerWidth, 1 - (FR.y + FR.h) / innerHeight, FR.w / innerWidth, FR.h / innerHeight];
  }

  // ───────── 快门 ─────────
  const outSize = () => { const r = ratio() || innerWidth / innerHeight, cap = w.fine ? 8.3e6 : Math.min(3.4e6, renderer.domElement.width * renderer.domElement.height * 1.25), lim = w.fine ? 3840 : 2560; let ww = Math.sqrt(cap * r), h = ww / r; const k = Math.min(1, lim / Math.max(ww, h)); return [Math.round((ww * k) / 2) * 2, Math.round((h * k) / 2) * 2]; };
  function shoot() {
    if (!on || shot || closing || !w.ready()) return false; if (PRINT.classList.contains('on')) hidePrint(); const snd = window.__snd; if (snd) snd.cue('shutter', 92); const fancy = C.slow || C.shape !== 'round'; shot = { phase: 0, t: performance.now(), N: fancy ? COUNT_FX : COUNT, ms: fancy ? 5600 : 3400, held: CLOCK.held }; if (POSER) POSER.noBlink(); if (!shot.held) CLOCK.hold(); vel.set(0, 0, 0); keys.clear();
    if (!ratio()) { Object.assign(FR, { x: 0, y: 0, w: innerWidth, h: innerHeight }); paintFrame(); } BAR.classList.add('busy'); FLASH.classList.remove('go'); void FLASH.offsetWidth; FLASH.classList.add('go'); n = 0; return true;
  }
  // 第一格：先把现在这张画面留下来盖住（后面要换尺寸重画），相纸同时冒出来开始显影
  function expose() {
    const s = shot; if (s.phase === 0) {
      const W = canvas.width, H = canvas.height, c = STILL, k = Math.min(1, 1920 / W); c.width = Math.round(W * k); c.height = Math.round(H * k); c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height); c.classList.add('on');
      const sx = FR.x / innerWidth, sy = FR.y / innerHeight, sw = FR.w / innerWidth, sh = FR.h / innerHeight, p = PRE, q = Math.min(1, 1400 / (W * sw)); p.width = Math.max(2, Math.round(W * sw * q)); p.height = Math.max(2, Math.round(H * sh * q)); p.getContext('2d').drawImage(canvas, W * sx, H * sy, W * sw, H * sh, 0, 0, p.width, p.height); showPrint(); s.phase = fxOn ? 1 : 4; if (!fxOn) { grab(p.width === W ? null : p); }
      return;
    }
    if (s.phase === 2) { const t = performance.now(); if (n === 1) s.t1 = t; else if (n > 3) s.exp = clamp(Math.round(s.ms / ((t - s.t1) / (n - 1))), LEAST, s.N);   /* 照现在的速度，时间到了大约叠得到几张：电脑慢、叠得少，缝就要补宽一点，不然亮点会变成一朵朵雪花（2026-12-25） */ const k = Math.max(n / s.N, Math.min((t - s.t1) / s.ms, n / LEAST)); ring(Math.min(1, k)); if (k >= 1) grab(null); }
  }
  function bigger() { const [W, H] = outSize(), pr = renderer.getPixelRatio(); shot.size = [W, H]; shot.back = [renderer.domElement.width, renderer.domElement.height]; renderer.setSize((W + 0.5) / pr, (H + 0.5) / pr, false); shot.phase = 2; n = 0; }
  function grab(from) {   // 叠够了：把画布上的成品抄下来，画布变回原来的大小
    const s = shot; s.n = n; const src = from || canvas, c = el('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d', { alpha: false }).drawImage(src, 0, 0); s.took = Math.round(performance.now() - s.t); if (s.size) renderer.setSize(innerWidth, innerHeight, false); if (!s.held) CLOCK.go(); shot = null; n = 0; still = performance.now(); BAR.classList.remove('busy'); ring(0); LASTSHOT = { size: [c.width, c.height], n: s.n, took: s.took }; dirty(120); finishPhoto(c); setTimeout(() => STILL.classList.remove('on'), 60);
  }
  let LASTSHOT = null; const bits = (v) => { if (w.cine.hide) w.cine.hide(!v); };
  // 相框、地名
  const placeNow = () => { const e = D.querySelector('#where b'); return (e && e.textContent) || say('賽爾姆堡', 'Selmburg'); }, stamp = () => { const d = new Date(), p = (v) => String(v).padStart(2, '0'); return [`${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())}`, `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`]; };
  const TIME = { day: ['白天', 'Day'], dusk: ['黃昏', 'Dusk'], night: ['夜晚', 'Night'] };
  function compose(c) {
    const s = Math.min(c.width, c.height), b = C.border, nm = placeNow(), sub = `${say('第 61 層　賽爾姆堡', 'Floor 61 · Selmburg')}${b === 'card' ? '' : `　${stamp()[0]}`}`; if (b === 'none' && !C.name) return c;
    const pad = b === 'none' ? 0 : Math.round(s * (b === 'card' ? 0.05 : 0.035)), foot = b === 'card' ? Math.round(s * 0.2) : pad, o = el('canvas'), g = o.getContext('2d', { alpha: false }); o.width = c.width + pad * 2; o.height = c.height + pad + foot; g.fillStyle = b === 'card' ? '#F7F3EA' : '#FFFFFF'; g.fillRect(0, 0, o.width, o.height); g.drawImage(c, pad, pad);
    const txt = (t, x, y, px, col, al, ls = 0.06, wt = 600) => { g.font = `${wt} ${Math.round(px)}px ${getComputedStyle(ROOT).fontFamily}`; g.textAlign = al; g.textBaseline = 'alphabetic'; g.fillStyle = col; if ('letterSpacing' in g) g.letterSpacing = `${(px * ls).toFixed(1)}px`; g.fillText(t, x, y); };
    if (b === 'card') { const y = pad + c.height + foot * 0.52, px = s * 0.052; if (C.name) { txt(nm, pad + s * 0.012, y, px, '#33302B', 'left', 0.12); txt(sub, pad + s * 0.012, y + px * 0.98, px * 0.46, '#8A8378', 'left', 0.12, 500); } txt(stamp()[0], pad + c.width - s * 0.012, y + (C.name ? px * 0.98 : 0), px * (C.name ? 0.46 : 0.6), '#B1733A', 'right', 0.1, 500); }
    else if (C.name) { const x = pad + s * 0.045, y = pad + c.height - s * 0.05, px = s * 0.05; g.save(); g.shadowColor = 'rgba(4,8,20,.65)'; g.shadowBlur = s * 0.018; txt(nm, x + s * 0.018, y - px * 0.82, px, '#FFFDF5', 'left', 0.14); txt(sub, x + s * 0.018, y, px * 0.46, 'rgba(255,253,245,.92)', 'left', 0.14, 500); g.fillStyle = '#E2BE74'; g.fillRect(x, y - px * 1.72, Math.max(2, s * 0.003), px * 1.86); g.restore(); }
    return o;
  }

  // ───────── 界面 ─────────
  const css = el('style'); css.textContent = CSS; D.head.appendChild(css);
  const ROOT = el('div', '', `<canvas class="still"></canvas><div class="mask"><i></i><i></i><i></i><i></i></div><div class="fr"><b></b><b></b><b></b><b></b><div class="gr"></div><div class="nm"></div></div><div class="fo">${ART.focus}</div><div class="view"></div><div class="tips"></div>
  <div class="rd"></div><div class="bar"></div><aside class="pane"><div class="frame"></div><div class="bd"></div></aside><nav class="tabs" role="tablist"></nav><div class="flash"></div>
  <div class="print"><div class="card"><div class="im"><canvas></canvas><img alt=""></div><div class="wh"></div></div><div class="act"></div></div>`); ROOT.id = 'ph'; ROOT.hidden = true; D.body.appendChild(ROOT);
  const $ = (s, r = ROOT) => r.querySelector(s), $$ = (s, r = ROOT) => [...r.querySelectorAll(s)], STILL = $('.still'), VIEW = $('.view'), BAR = $('.bar'), PANE = $('.pane'), FLASH = $('.flash'), PRINT = $('.print'), PRE = $('.print canvas'), IMG = $('.print img');
  const icon = (s, wd = 1.6) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${wd}" stroke-linecap="round" stroke-linejoin="round">${ART.ic[s] || ''}</svg>`;
  const slot = (id, i, zh, en, k) => `<button type="button" class="sl" data-a="${id}" title="${say(zh, en)}">${icon(i, 1.7)}${k && !TCH ? K(k) : ''}<span class="cap">${T(zh, en)}</span></button>`;
  BAR.innerHTML = `${slot('hold', 'freeze', '定格', 'Freeze', 'R')}${slot('reset', 'reset', '歸位', 'Reset', 'X')}<button type="button" class="shut" data-a="shoot" aria-label="${say('拍照', 'Take the photo')}">${ART.shutter}</button>${slot('hide', 'hide', '藏按鈕', 'Hide', 'H')}${slot('out', 'out', '離開', 'Leave', 'Esc')}`;
  const TABS = [['lens', 'lens', '鏡頭', 'Lens'], ['look', 'drops', '濾鏡', 'Filters'], ['tone', 'tune', '調色', 'Adjust'], ['who', 'man', '人物', 'Character'], ['frame', 'crop', '構圖', 'Frame'], ['scene', 'scene', '場景', 'Scene']].filter((t) => w.post || !/look|tone/.test(t[0]));   // 最省的那一档没有后期，滤镜、调色做不到
  $('.tabs').innerHTML = TABS.map((t) => `<button type="button" role="tab" data-tab="${t[0]}">${icon(t[1], 1.55)}${T(t[2], t[3])}</button>`).join('');
  // 小零件：滑杆、选一个、开关
  const bar = (k, zh, en, a, b, st = 1, unit = '') => `<label class="rg" data-k="${k}">${T(zh, en)}<input type="range" min="${a}" max="${b}" step="${st}" data-r="${k}" data-u="${unit}"${a < 0 ? ' data-mid' : ''}><output></output></label>`;
  const pick = (k, L, cls = '') => `<div class="ch ${cls}" role="group" data-c="${k}">${L.map((o) => `<button type="button" data-v="${o[0]}"${o[3] ? ` title="${say(o[1], o[2])}"` : ''}>${o[3] || ''}${T(o[1], o[2])}</button>`).join('')}</div>`, tog = (k, zh, en, sm = '') => `<button type="button" class="tg" role="switch" data-t="${k}"><span>${T(zh, en)}${sm ? `<small>${T(...sm)}</small>` : ''}</span><i></i></button>`, sec = (zh, en) => `<div class="sec">${T(zh, en)}</div>`;
  const WHO = [['kirito', '桐人', 'Kirito'], ['asuna', '亞絲娜', 'Asuna'], ['yuuki', '有紀', 'Yuuki']];
  const BODY = {
    lens: () => `${heroOk() ? pick('way', [['orbit', '繞著人轉', 'Around them'], ['look', '自由看', 'Free look']]) : ''}${sec('焦段', 'Lens')}<div class="ch mm" role="group" data-c="mm">${MM.map((m) => `<button type="button" data-v="${m[0]}"><b>${m[0]}</b>${T(m[1], m[2])}</button>`).join('')}</div>${sec('對焦和虛化', 'Focus and blur')}${bar('blur', '背景虛化', 'Blur', 0, 100)}${pick('shape', [['round', '圓', 'Round', ART.sh.round], ['star', '星星', 'Star', ART.sh.star], ['heart', '愛心', 'Heart', ART.sh.heart]], 'sh')}<p class="nt">${T('遠處的燈會糊成這個形狀（拍下來才看得到）', 'Distant lights blur into this shape in the finished photo')}</p>
      ${tog('auto', '自動對焦', 'Auto focus', heroOk() ? ['對著人物的臉；點畫面就改對那裡', 'On the face, or tap the picture'] : ['對著正中間；點畫面就改對那裡', 'On the centre, or tap the picture'])}${bar('roll', '歪頭', 'Tilt', -45, 45, 1, '°')}${tog('slow', '慢快門', 'Long exposure', ['水變成絲、走動的人變成影子', 'Silky water, ghostly walkers'])}${tog('tiny', '小模型', 'Miniature', ['從高處看，城像一座小模型', 'Seen from above, the city looks like a model'])}`,
    look: () => `<div class="lks">${LOOKS.map((l, i) => `<button type="button" data-look="${i}"><canvas width="176" height="99"></canvas>${T(l[1], l[2])}</button>`).join('')}</div>${bar('lookK', '濃淡', 'Strength', 0, 100)}`,
    tone: () => `${bar('ev', '亮度', 'Exposure', -100, 100)}${bar('con', '對比', 'Contrast', -100, 100)}${bar('sat', '鮮豔', 'Colour', -100, 100)}${bar('temp', '冷暖', 'Warmth', -100, 100)}${bar('soft', '柔光', 'Glow', 0, 100)}${bar('vig', '暗角', 'Vignette', -40, 100)}${bar('grain', '顆粒', 'Grain', 0, 100)}<button type="button" class="tx" data-a="tone0">${icon('reset')}${T('全部歸零', 'Reset all')}</button>`,
    who: () => (heroOk() ? `<div class="who">${WHO.map((p, i) => `<button type="button" data-who="${i}"><span style="background-image:url(${pic('ui_face_' + p[0])})"></span>${T(p[1], p[2])}</button>`).join('')}</div>${sec('姿勢', 'Pose')}<div class="ps">${POSES.map((p) => `<button type="button" data-pose="${p[0]}">${FIG[p[0]] || ''}${T(p[1], p[2])}</button>`).join('')}</div>${pick('face', [['smile', '微笑', 'Smile'], ['calm', '平靜', 'Calm'], ['shut', '閉眼', 'Eyes shut']])}<button type="button" class="tx" data-a="faceme">${icon('faceme')}${T('面向鏡頭', 'Face the camera')}</button>${bar('turn', '轉身', 'Turn', -180, 180, 1, '°')}${bar('wind', '吹風', 'Wind', 0, 100)}${tog('eye', '看鏡頭', 'Look at the camera')}${tog('hero', '人物出現', 'Show the character')}` : `<p class="no">${T('走在外面的時候拍，人物才會出現在這裡。', 'Characters appear here when you take photos while walking outside.')}</p>`),
    frame: () => `${sec('照片的形狀', 'Shape')}<div class="ch rt" role="group" data-c="ratio">${RATIOS.map((r) => { const k = r[3] || 16 / 9, a = Math.min(1, k), b = Math.min(1, 1 / k); return `<button type="button" data-v="${r[0]}"><i style="width:${(1.5 * (k > 1 ? 1 : a)).toFixed(2)}rem;height:${(1.5 * (k > 1 ? b : 1)).toFixed(2)}rem"${r[3] ? '' : ' class="fl"'}></i>${T(r[1], r[2])}</button>`; }).join('')}</div>${tog('grid', '格線', 'Grid', ['把人放在線交叉的地方最好看', 'Place your subject where lines cross'])}${sec('相框', 'Border')}${pick('border', [['none', '沒有', 'None'], ['white', '白邊', 'White'], ['card', '相紙', 'Print']])}${tog('name', '印上地名', 'Print the place name')}`,
    scene: () => `<div class="ch tm" role="group" data-c="time">${['day', 'dusk', 'night'].map((t) => `<button type="button" data-v="${t}">${icon(t, 1.7)}${T(...TIME[t])}</button>`).join('')}</div>${tog('hold', '定格', 'Freeze', ['水、風、路人都停住，畫面會更細', 'Everything stops and the picture gets finer'])}${tog('folk', '路人', 'Passers-by')}${tog('bits', '花瓣和浮塵', 'Petals and dust')}`,
  };
  function openTab(t) { tab = tab === t ? '' : t; PANE.classList.toggle('gone', !tab); if (tab) { $('.bd').innerHTML = BODY[tab](); $('.bd').scrollTop = 0; paint(); KIT.sideFrame(PANE, M() ? 0 : 50); if (tab === 'look') { PK.i = 0; PK.t = 0; } if (tab === 'who') paintWho(); } for (const b of $$('.tabs button')) { const o = b.dataset.tab === tab; b.classList.toggle('on', o); b.setAttribute('aria-selected', o); } $('.tabs').classList.toggle('alone', !tab); ROOT.classList.toggle('open', !!tab); aimFrame(); frMove = true; wake(); }
  function paint() {   // 设定 → 按钮的样子
    if (!on) return; const mm = fovToMm(G.fov); for (const i of $$('.rg input')) { const v = Math.round(C[i.dataset.r]); if (+i.value !== v) i.value = v; const a = +i.min, b = +i.max, p = ((v - a) / (b - a)) * 100, z = ((0 - a) / (b - a)) * 100; i.style.setProperty('--a', `${'mid' in i.dataset ? Math.min(p, z) : 0}%`); i.style.setProperty('--b', `${'mid' in i.dataset ? Math.max(p, z) : p}%`); i.parentNode.querySelector('output').textContent = `${v > 0 && 'mid' in i.dataset && i.dataset.u === '' ? '+' : ''}${v}${i.dataset.u}`; }
    const best = MM.reduce((a, m) => (Math.abs(Math.log(m[0] / mm)) < Math.abs(Math.log(a[0] / mm)) ? m : a)); for (const g of $$('[data-c]')) { const k = g.dataset.c, v = k === 'time' ? state.time : k === 'mm' ? (Math.abs(Math.log(best[0] / mm)) < 0.06 ? String(best[0]) : '') : C[k]; for (const b of g.children) { const o = b.dataset.v === v; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o); } }
    for (const b of $$('.tg')) b.setAttribute('aria-checked', !!C[b.dataset.t]); for (const b of $$('[data-look]')) b.classList.toggle('on', +b.dataset.look === C.look); for (const b of $$('[data-pose]')) b.classList.toggle('on', b.dataset.pose === C.pose); $('.sl[data-a=hold]').classList.toggle('on', C.hold);
    const fn = C.blur <= 0 ? '—' : `f/${(16 * Math.pow(1.2 / 16, Math.pow(C.blur / 100, 0.7))).toFixed(1)}`; $('.rd').innerHTML = `<span>${Math.round(mm)} mm</span><span>${fn}</span><span>${C.ev >= 0 ? '+' : '−'}${Math.abs((C.ev / 100) * 1.6).toFixed(1)}</span>${C.look ? T(LOOKS[C.look][1], LOOKS[C.look][2]) : ''}`; ROOT.classList.toggle('grid', C.grid); const r = lensR; void r;
    $('.fr .nm').innerHTML = C.name && C.border !== 'card' ? `<b>${placeNow()}</b><small>${say('第 61 層　賽爾姆堡', 'Floor 61 · Selmburg')}</small>` : '';
  }
  function paintWho() { for (const b of $$('[data-who]')) b.classList.toggle('on', WHO[+b.dataset.who][0] === HK); }
  function paintFrame() { const m = $$('.mask i'), W = innerWidth, H = innerHeight, f = $('.fr').style, q = (e, x, y, a, b) => { e.style.cssText = `left:${x}px;top:${y}px;width:${Math.max(0, a)}px;height:${Math.max(0, b)}px`; }; q(m[0], 0, 0, W, FR.y); q(m[1], 0, FR.y + FR.h, W, H - FR.y - FR.h); q(m[2], 0, FR.y, FR.x, FR.h); q(m[3], FR.x + FR.w, FR.y, W - FR.x - FR.w, FR.h); f.left = `${FR.x}px`; f.top = `${FR.y}px`; f.width = `${FR.w}px`; f.height = `${FR.h}px`; const o = C.ratio === 'full'; ROOT.classList.toggle('full', o); ROOT.classList.toggle('slid', o && Math.abs(FR.x) + Math.abs(FR.y) + Math.abs(FR.w - W) + Math.abs(FR.h - H) > 1); }
  // 对焦框：点哪里就在哪里缩一下；自动对脸时跟着他的脸
  const FO = $('.fo'); let foT = 0; function mark(x, y) { FO.style.transform = `translate(${x}px, ${y}px)`; FO.className = 'fo'; void FO.offsetWidth; FO.className = 'fo go'; foT = performance.now(); }
  function follow() { const t = performance.now(); if (!FO.classList.contains('go') || !F.at) { if (FO.classList.contains('go') && t - foT > 1500) FO.className = 'fo'; if (!F.at) return; } if (t - foT > 1500) { FO.className = 'fo'; return; } const v = tmp.copy(F.at).project(camera); FO.style.transform = `translate(${((v.x + 1) / 2) * innerWidth}px, ${((1 - v.y) / 2) * innerHeight}px)`; }
  const ring = (k) => { const c = $('.shut .pg'); if (c) c.style.strokeDashoffset = String(301.6 * (1 - k)); };
  // 滤镜小图：打开那一页时一张一张做，画面变了再慢慢更新
  const PK = { i: 0, t: 0, busy: false }, cropOf = () => { const W = innerWidth, H = innerHeight, k = 16 / 9, x0 = Math.max(0, FR.x), y0 = Math.max(0, FR.y), a = Math.max(1, Math.min(W, FR.x + FR.w) - x0), b = Math.max(1, Math.min(H, FR.y + FR.h, M() && H > W ? PANE.offsetTop : H) - y0), cw = Math.min(a, b * k), ch = cw / k; return [(x0 + (a - cw) / 2) / W, 1 - (y0 + (b + ch) / 2) / H, cw / W, ch / H]; };
  function peeks() {
    if (tab !== 'look' || !fxOn || !fx.ready || shot || PK.busy || hid) return; const t = performance.now(), L = LOOKS.length; if (PK.i >= L) { if (t - PK.t < 1600 || CLOCK.held && !moved) return; PK.i = 0; } if (t - PK.t < 24) return; const i = PK.i++; PK.t = t; const b = $(`[data-look="${i}"] canvas`); if (!b) return; PK.busy = true; const lk = LOOKS[i][4] || {};
    fx.peek(i, { ...fx.S, soft: lk.soft || 0, hal: lk.hal || 0, grain: 0, vig: (w.fx.vig || 0) * (1 + (lk.vig || 0)), crop: cropOf() }).then((im) => { PK.busy = false; if (im) b.getContext('2d').putImageData(im, 0, 0); b.parentNode.classList.add('ok'); }, () => { PK.busy = false; });
  }
  // 操作提示：进来时放几秒，按 ? 再看
  let tipT = 0; const hk = (k, zh, en) => `<span class="hk">${k ? K(k) : ''}${T(zh, en)}</span>`;
  function wakeTips() { const o = C.way === 'orbit', e = $('.tips'); e.innerHTML = TCH ? hk('', o ? '滑動：繞著人轉' : '滑動：轉鏡頭', o ? 'Swipe: circle' : 'Swipe: turn') + hk('', o ? '兩指：遠近、平移' : '兩指：放大、平移', 'Two fingers: zoom, move') + hk('', '點一下：對焦', 'Tap: focus') : hk(say('拖動', 'Drag'), o ? '繞著人轉' : '轉鏡頭', o ? 'Circle them' : 'Turn') + hk(say('滾輪', 'Wheel'), o ? '遠近' : '放大縮小', o ? 'Nearer, farther' : 'Zoom') + hk('W A S D', '移動', 'Move') + hk('Q E', '高低', 'Down, up') + hk(say('點一下', 'Click'), '對焦', 'Focus') + hk(say('空白鍵', 'Space'), '拍', 'Shoot'); e.classList.add('on'); clearTimeout(tipT); tipT = setTimeout(() => e.classList.remove('on'), 7500); }
  let idleT = 0; function wake() { ROOT.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => { if (!shot) ROOT.classList.add('idle'); }, 6000); }

  // 设定改了
  const SCENE = { blur: 1, shape: 1, tiny: 1, wind: 1, turn: 1, pose: 1, face: 1, eye: 1, hero: 1, folk: 1, bits: 1, way: 1 };
  function set(o) {
    for (const k in o) {
      const v = o[k]; if (k === 'time') { if (v !== state.time) { w.setTime(v); dirty(1600); } continue; } if (k === 'mm') { setMm(+v); continue; } if (k === 'way') { setWay(v); continue; } if (!(k in C)) continue; C[k] = v; if (k === 'turn') turnTo = null; if (k === 'tiny') { if (v) { BL.was = C.blur; C.blur = Math.max(C.blur, 55); } else if (BL.was !== null) { C.blur = BL.was; BL.was = null; } } if (k === 'shape' && v !== 'round') C.blur = Math.max(C.blur, 55);   // 小模型、星星愛心：虛化太小就看不出来，自动调高
      if (k === 'roll') G.roll = v; if (k === 'ratio' || k === 'hero') { aimFrame(); frMove = true; } if (k === 'auto') { F.at = null; F.t = performance.now(); if (!v) { F.at = eye.clone().addScaledVector(dirOf(N.yaw, N.pitch, fwd), F.z); } } if (k === 'hold') { if (v) CLOCK.hold(); else CLOCK.go(); still = performance.now(); }
      if (k === 'folk') w.people.hide(!v); if (k === 'bits') bits(v); if (k === 'hero' && !v && C.way === 'orbit') F.at = null; if (SCENE[k]) dirty();
    } redraw = true; paint();
  }
  const DO = {
    shoot, hold: () => set({ hold: !C.hold }), hide: () => hide(!hid), out: () => exit(), tone0: () => set({ ev: 0, con: 0, sat: 0, temp: 0, soft: 0, vig: 0, grain: 0 }),
    reset() { C.roll = 0; G.roll = 0; if (saved.G) { wayIs(saved.way); const g = saved.G; let y = g.yaw; y = N.yaw + Math.atan2(Math.sin(y - N.yaw), Math.cos(y - N.yaw)); if (C.way !== 'orbit') { N.p.copy(eye); N.d = 0; } else if (N.d < 0.05) { N.p.copy(eye).addScaledVector(dirOf(N.yaw, N.pitch, fwd), g.d); N.d = g.d; } G.p.copy(g.p); G.d = g.d; G.yaw = y; G.pitch = g.pitch; G.fov = g.fov; } F.at = null; C.auto = true; dirty(); if (tab === 'lens') openLens(); aimFrame(); frMove = true; paint(); },
    // 人转过来对着镜头（稍微侧一点比较好看）
    faceme() { const d = tmp.copy(eye).sub(home0); let a = (Math.atan2(d.x, d.z) - head0) / D2R - 12; a = Math.round(((((a + 180) % 360) + 360) % 360) - 180); turnTo = a; dirty(); wake(); },
    save, share, again() { hidePrint(); }, close() { hidePrint(); },
  };
  const openLens = () => { $('.bd').innerHTML = BODY.lens(); paint(); };
  function hide(v) { hid = v; ROOT.classList.toggle('hid', v); if (v) { const e = $('.tips'); e.innerHTML = TCH ? hk('', '點一下畫面，按鈕就回來', 'Tap the picture to bring the buttons back') : hk('H', '按鈕回來', 'Show the buttons') + hk(say('空白鍵', 'Space'), '拍', 'Shoot'); e.classList.add('on'); clearTimeout(tipT); tipT = setTimeout(() => e.classList.remove('on'), 2600); } aimFrame(); frMove = true; }
  ROOT.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || !on) return; wake(); if (e.detail) b.blur(); const d = b.dataset; if (d.a) return DO[d.a](); if (d.tab) return openTab(d.tab); if (d.look) return set({ look: +d.look }); if (d.pose) return set({ pose: d.pose, ...(d.pose !== 'stand' && !C.hero ? { hero: true } : {}) }); if (d.who) { w.hero.switchTo(+d.who); return; } if (d.t) return set({ [d.t]: !C[d.t] }); if (d.v) return set({ [b.parentNode.dataset.c]: d.v });
  });
  { let tM = 0; ROOT.addEventListener('pointermove', () => { const t = performance.now(); if (t - tM > 200) { tM = t; wake(); } }, { passive: true }); }
  let byKey = false; ROOT.addEventListener('pointerdown', () => { byKey = false; }, true);   // 拉条靠近 0 会吸回 0：只给拖的用，键盘一格一格推时不吸（不然永远离不开 0）
  ROOT.addEventListener('input', (e) => { const k = e.target.dataset.r; if (!k) return; let v = +e.target.value; if (!byKey && +e.target.min < 0 && Math.abs(v) <= (+e.target.max - +e.target.min) * 0.012) v = 0; set({ [k]: v }); if (window.__snd) window.__snd.cue('slide_tick', 8); });
  ROOT.addEventListener('dblclick', (e) => { const r = e.target.closest('.rg'); if (r) set({ [r.dataset.k]: { blur: C.way === 'orbit' ? 34 : 12, lookK: 100, wind: 14 }[r.dataset.k] ?? 0 }); });   // 滑杆上连点两下＝回到原来
  // ───────── 滑鼠、手指 ─────────
  const P = new Map(); let tap = null, pin = null;
  VIEW.addEventListener('pointerdown', (e) => { if (!on || shot) return; VIEW.setPointerCapture(e.pointerId); P.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button }); tap = P.size === 1 && e.button === 0 ? { x: e.clientX, y: e.clientY, t: e.timeStamp, hid } : null; if (P.size === 2) pin = two(); wake(); e.preventDefault(); });
  const two = () => { const [a, b] = [...P.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  VIEW.addEventListener('pointermove', (e) => { const p = P.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (P.size === 2) { const q = two(); if (pin) { near(clamp(pin.d / q.d, 0.8, 1.25)); pan(q.x - pin.x, q.y - pin.y); } pin = q; tap = null; return; } if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 6) tap.go = true; if (tap && !tap.go) return; if (p.b === 2 || p.b === 1) pan(dx, dy); else turn(dx, dy); });
  const lift = (e) => { P.delete(e.pointerId); if (P.size < 2) pin = null; if (tap && !tap.go && e.type === 'pointerup' && e.timeStamp - tap.t < 450) { if (TCH && hid) hide(false); else if (PRINT.classList.contains('on')) hidePrint(); else if (inFrame(e.clientX, e.clientY)) focusAt(e.clientX, e.clientY); } tap = null; };
  const inFrame = (x, y) => x >= FR.x && x <= FR.x + FR.w && y >= FR.y && y <= FR.y + FR.h; VIEW.addEventListener('pointerup', lift); VIEW.addEventListener('pointercancel', lift); VIEW.addEventListener('contextmenu', (e) => e.preventDefault());
  VIEW.addEventListener('wheel', (e) => { e.preventDefault(); if (shot) return; const u = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 300 : e.ctrlKey ? 6 : 1; near(Math.exp(clamp(e.deltaY * u, -300, 300) * 0.0011)); wake(); }, { passive: false });
  // ───────── 键盘 ─────────
  const MOVE = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'q', 'e', 'shift'];
  function key(e) {
    if (!on || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase(), t = e.target, rg = t && t.matches && t.matches('input[type=range]'); if (rg) byKey = true; if (/^[1-3]$/.test(k) && !e.repeat && heroOk() && !PRINT.classList.contains('on')) { w.hero.switchTo(+k - 1); e.stopImmediatePropagation(); return; } if (k === 'tab') tabbed = true; if (/^f\d+$/.test(k) || k === 'tab') return; if (/^arrow/.test(k) && tabbed && t && t.closest && t.closest('#ph .tabs')) { const L = $$('.tabs button'), n = L.indexOf(t.closest('button')) + (/right|down/.test(k) ? 1 : -1); L[(n + L.length) % L.length].focus(); e.preventDefault(); e.stopImmediatePropagation(); return; }   /* 分页：方向键一颗颗走 */ if (rg && /^arrow/.test(k)) { e.stopImmediatePropagation(); return; }
    e.stopImmediatePropagation(); if (PRINT.classList.contains('on')) { if (k === 'escape' || k === 'c') { hidePrint(); e.preventDefault(); } else if (k === 'enter' || k === 's') { if (!(t && t.closest && t.closest('.print button'))) { save(); e.preventDefault(); } } else if (k === ' ') { if (tabbed && t && t.closest && t.closest('.print button')) return; hidePrint(); e.preventDefault(); }   /* 用 Tab 走到「存下來」再按空白键＝按那一颗 */ if (!MOVE.includes(k)) return; }
    if ((k === ' ' || k === 'enter') && t && t.closest && t.closest('#ph button') && t.matches(':focus-visible')) return;
    if (MOVE.includes(k)) { keys.add(k); e.preventDefault(); wake(); return; } if (e.repeat) return; const go = { ' ': 'shoot', enter: 'shoot', escape: 'out', c: 'out', h: 'hide', r: 'hold', x: 'reset' }[k]; if (go) { e.preventDefault(); wake(); if (go === 'out' && hid) return hide(false); return DO[go](); } if (e.key === '?') return wakeTips(); if (k === 'g') return set({ grid: !C.grid }); if (k === 'n' && window.__snd) return window.__snd.toggle(); if (k === '[' || k === ']') { set({ look: (C.look + (k === ']' ? 1 : -1) + LOOKS.length) % LOOKS.length }); }
  }
  addEventListener('keydown', key, true); addEventListener('keyup', (e) => { if (on) keys.delete(e.key.toLowerCase()); }, true); addEventListener('blur', () => keys.clear());
  addEventListener('resize', () => { if (!on) return; requestAnimationFrame(() => { aimFrame(); moveFrame(0, true); if (tab) KIT.sideFrame(PANE, M() ? 0 : 50); dirty(200); }); });

  // ───────── 照片洗出来 ─────────
  let BLOB = null, URLS = '', NAME = '';
  let tabbed = false; ROOT.addEventListener('pointerdown', () => { tabbed = false; }, true); const under = (v) => { for (const s of ['.bar', '.tabs', '.pane']) $(s).inert = v; };   // tabbed＝正在用 Tab 走；under＝被照片盖住的按钮不能走到
  function showPrint() { tabbed = false; under(true); IMG.hidden = true; PRE.hidden = false; $('.print .wh').innerHTML = ''; $('.print .act').innerHTML = `<span class="wait">${T('正在顯影…', 'Developing…')}</span>`; PRINT.dataset.b = C.border; PRINT.classList.remove('ok'); PRINT.classList.add('on'); fitPrint(PRE.width, PRE.height); }
  function fitPrint(a, b) { const W = innerWidth, H = innerHeight, u = rem(), mw = W * (M() ? 0.86 : 0.7), mh = H - (M() ? 13 : 13.5) * u, k = Math.min(mw / a, mh / b); $('.print .im').style.cssText = `width:${(a * k).toFixed(1)}px;height:${(b * k).toFixed(1)}px`; }
  async function finishPhoto(c) {
    const o = compose(c), city = say('賽爾姆堡', 'Selmburg'), nm = `${city}${placeNow() === city ? '' : `_${placeNow()}`}_${say(...TIME[state.time])}_${stamp()[1]}`.replace(/[\\/:*?"<>|\s]+/g, '-'); NAME = `${nm}.jpg`; const blob = await new Promise((r) => o.toBlob(r, 'image/jpeg', 0.95)); if (!blob) { $('.print .act').innerHTML = `<span class="wait">${T('這張沒洗出來，再拍一次試試', 'That one failed — try again')}</span>`; return; } if (URLS) URL.revokeObjectURL(URLS); BLOB = blob; URLS = URL.createObjectURL(blob); IMG.src = URLS; try { await IMG.decode(); } catch (e) { /* 解不开也照样能存 */ }
    if (!PRINT.classList.contains('on')) return; fitPrint(o.width, o.height); IMG.hidden = false; PRINT.classList.add('ok'); const can = TCH && navigator.canShare && navigator.canShare({ files: [new File([blob], NAME, { type: 'image/jpeg' })] });
    $('.print .act').innerHTML = `<button type="button" class="big" data-a="${can ? 'share' : 'save'}">${icon('save', 1.8)}${can ? T('存到相簿', 'Save to Photos') : T('存下來', 'Save')}${TCH ? '' : K('Enter')}</button><button type="button" class="big no" data-a="again">${icon('cam', 1.7)}${T('再拍一張', 'Take another')}${TCH ? '' : K(say('空白鍵', 'Space'))}</button>`; $('.print .wh').innerHTML = `${o.width} × ${o.height}${TCH ? `　${say('按住照片也可以存', 'You can also press and hold the photo')}` : ''}`;
    IMG.alt = say('剛拍的照片：', 'Your photo: ') + placeNow(); $('.print .big').focus({ preventScroll: true }); if (window.__snd) window.__snd.cue('page', 40);
  }
  function save() { if (!BLOB) return; const a = el('a'); a.href = URLS; a.download = NAME; a.click(); toast(TCH ? ['照片存好了', 'Photo saved'] : ['存好了，在「下載」資料夾裡', 'Saved to your Downloads folder']); hidePrint(); }
  async function share() { if (!BLOB) return; try { await navigator.share({ files: [new File([BLOB], NAME, { type: 'image/jpeg' })] }); hidePrint(); } catch (e) { if (e && e.name !== 'AbortError') save(); } }
  function hidePrint() { const had = PRINT.contains(D.activeElement); PRINT.classList.remove('on', 'ok'); under(false); if (had) $('.shut').focus({ preventScroll: true }); wake(); }
  const toast = (t) => { const e = D.getElementById('toast'); if (!e) return; e.textContent = say(...t); e.dataset.mine = 1; e.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => { e.classList.remove('show'); delete e.dataset.mine; }, 2600); };

  // ───────── 进来、离开 ─────────
  function enter() {
    if (on || closing) return false; on = true; last = still = performance.now(); if (D.pointerLockElement) D.exitPointerLock(); if (w.walk.go && w.walk.go.on) w.walk.go.stop('拍照'); w.walk.hold(true); keys.clear(); n = 0; tHero = 0; PH = null; if (w.hero.photo) w.hero.photo(true);
    saved = { pos: camera.position.clone(), quat: camera.quaternion.clone(), fov: state.fov, shift: state.shift, tone: renderer.toneMapping, near: camera.near, target: state.target.clone(), way: 'look' }; const R = heroOk() ? w.hero.rig() : null, e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ'); G.yaw = e.y; G.pitch = e.x; G.roll = C.roll; G.fov = clamp((2 * Math.atan(Math.tan((state.fov * D2R) / 2))) / D2R, 4.5, 84);
    if (R) { home0.copy(R.at); head0 = R.heading; saved.head = head0; C.turn = 0; const d = Math.max(0, R.camD); if (d > 0.6) { wayIs('orbit'); G.d = d; G.p.copy(camera.position).addScaledVector(dirOf(G.yaw, G.pitch, fwd), d); } else { wayIs('look'); G.d = 0; G.p.copy(camera.position); } } else { wayIs('look'); G.d = 0; G.p.copy(camera.position); home0.copy(camera.position); } saved.way = C.way;
    N.p.copy(G.p); N.d = G.d; N.yaw = G.yaw; N.pitch = G.pitch; N.fov = G.fov; N.roll = 0; dRoom = 1e9; eye.copy(camera.position); saved.G = { p: G.p.clone(), d: G.d, yaw: G.yaw, pitch: G.pitch, fov: G.fov }; F.at = null; C.auto = true; F.z = F.want = R ? Math.max(0.5, G.d) : 8;
    camera.near = Math.min(camera.near, 0.5); if (!C.folk) w.people.hide(true); if (!C.bits) bits(false); if (C.hold) CLOCK.hold(); hid = false; ROOT.className = ''; ROOT.classList.toggle('tch', TCH); ROOT.hidden = false; B.classList.add('photo'); if (state.shift !== 0.5) { state.shift = 0.5; }
    const t = tab; tab = ''; if (t) openTab(t); else { PANE.classList.add('gone'); $('.tabs').classList.add('alone'); } aimFrame(); moveFrame(0, true); paint(); wakeTips(); wake(); w.tie(API); tied = true;
    if (w.post && !fxOn) { if (!fx) { fx = buildPhotoFx({ renderer, depth: () => w.fx.depth }); fxFar = null; } const go = () => { if (!on || closing) return; fxOn = true; fxFar = (a, b) => { let v = NaN; const p = fx.farNow(a, b); if (p > 0) v = p; return v; }; w.fx.photo(LINK); renderer.toneMapping = THREE.NoToneMapping; dirty(); }; fx.warm().then(go, go); }
    window.dispatchEvent(new CustomEvent('f61photo', { detail: true })); return true;
  }
  function exit() {
    if (!on || closing || shot) return false; hidePrint(); saved.from = camera.position.clone(); saved.q0 = camera.quaternion.clone(); saved.f0 = N.fov; saved.fly = saved.from.distanceTo(saved.pos) < 45; closing = performance.now(); ROOT.classList.add('bye'); off(); if (POSER) { POSER.end(); POSER = null; PH = null; } if (w.hero.rig && w.hero.rig()) { const R = w.hero.rig(); R.fade(1); R.free(); } return true;
  }
  function off() { fxOn = false; w.fx.photo(null); renderer.toneMapping = saved.tone; if (fx) fx.drop(); CLOCK.go(); w.people.hide(false); bits(true); }
  function finish() { if (w.hero.photo) w.hero.photo(false); closing = 0; on = false; tied = false; w.tie(null); state.fov = saved.fov; state.shift = saved.shift; camera.near = saved.near; w.applyLens(); state.target.copy(saved.target); camera.position.copy(saved.pos); camera.quaternion.copy(saved.quat); camera.updateMatrixWorld(); w.walk.hold(false); B.classList.remove('photo'); ROOT.hidden = true; clearTimeout(tipT); clearTimeout(idleT); window.dispatchEvent(new CustomEvent('f61photo', { detail: false })); }
  // 外面要它马上收掉（传送、看图鉴、大地图）
  API.kill = () => { if (!on) return; if (shot) { if (shot.size) renderer.setSize(innerWidth, innerHeight, false); shot = null; STILL.classList.remove('on'); } if (!closing) { hidePrint(); off(); if (POSER) { POSER.end(); POSER = null; PH = null; } if (w.hero.rig && w.hero.rig()) { w.hero.rig().fade(1); w.hero.rig().free(); } } finish(); };
  window.__photo = { enter, exit, set, shoot, near, turn, setMm, focusAt, hide, openTab, C, F, N, G, eye, get blob() { return BLOB; }, get last() { return LASTSHOT; }, probe: () => ({ on, closing: !!closing, fxOn, n, held: CLOCK.held, shot: shot && { p: shot.phase, N: shot.N, n }, way: C.way, fov: +N.fov.toFixed(2), mm: Math.round(fovToMm(N.fov)), d: +N.d.toFixed(2), room: +Math.min(dRoom, 1e6).toFixed(2), fz: +F.z.toFixed(2), R: +lensR().toFixed(4), hero: HK, tab, frame: [FR.x, FR.y, FR.w, FR.h].map(Math.round), moving: moved || hMove, tied }) };
  return { enter, exit, get on() { return on; }, kill: API.kill };
}
