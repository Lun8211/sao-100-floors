// 第 61 层：换地方的转场（2026-12-25）
//   一下子换到别的地方（点地图、点地點、数字键、看風景、湖上降落）＝传送门（gate，照层主给的影片「我要这种转场呢？」）：
//     ① 画面中间亮起一点光，紫色亮粉聚过来（这时候在背后画要去的地方，第一格最忙）→ ② 鼓起一颗肥皂泡，里面一开始就是要去的地方
//     → ③ 「啪」一下撕开一个发光的洞，洞里就是新地方 → ④ 洞越撕越大冲过镜头，把旧的全部吃掉。画的部分在 portal.js
//   进出亚丝娜的家（door）：往前走一步、暗一下（层主说这个不错，照旧）；使用者说「少一点动画」（soft）：只暗一下
//   这台机器没有后期（最低画质）、或传送门的着色器还没编译好＝镜头失焦（blur）：模糊 → 推进 → 糊着渐变换场景 → 推出
//   为什么顺（层主的屏幕是 4K、显卡是内建的 780M，城里一格要 45 毫秒）：
//     · 转场开始以后 3D 就停着不画，只画「旧画面、新画面两张图合起来」那一张（两三毫秒），所以满 60 帧
//     · 先问显卡忙完没有（fence，最多等一下下），忙完才开始动；最忙的那几格（搬过去、传贴图）全在「只有一点光、亮粉慢慢聚」的时候做完
//     · 撕开的时候 3D 再停着（新画面已经画好了），整个吃完才接回去（人和水照自己走了多久算，不会跳一段）
//   ?warp=0＝关掉（检查脚本用）、?warp=blur＝一律用失焦那种。通知：f61warp（开始，detail＝哪一种）、f61reveal（新场景看得清楚了）
const WAIT = { gate: 90, blur: 150, door: 150, soft: 150 }, IN = { gate: 0, blur: 690, door: 275, soft: 200 }, REST = { blur: 900, door: 430, soft: 350 }, OUT = { gate: 1650, blur: 930, door: 460, soft: 380 }, LAST = 3000;   // 最多等显卡几毫秒才开始、盖满要几毫秒、换过去时 3D 先停几毫秒、多久收干净、最久等新地方多久
const GROW = 390, TEN = 200, SHOW = GROW + TEN + 510;   // 传送门：泡泡鼓起来几毫秒、绷紧几毫秒才撕开；从鼓起来算起几毫秒算「看清楚了」（这时大地名才打出来）
const DARK = '#050B1C', BIG = 1.28, EX = 1.12;   // 失焦：推到几倍；糊图比画面大一圈（四边用镜子翻过来的接上去），糊到边上才不会发黑
const PUSH = 'transform .53s cubic-bezier(.5, 0, .3, 1) .15s', PULL = 'transform .66s cubic-bezier(.45, 0, .18, 1) .22s';

const CSS = `
#warpOld { position: fixed; inset: 0; z-index: 1; pointer-events: none; overflow: hidden; display: none; contain: strict; } #warpOld.on { display: block; }
#warpOld div { position: absolute; inset: 0; will-change: transform, opacity; } #warpOld canvas { position: absolute; left: ${(1 - EX) * 50}%; top: ${(1 - EX) * 50}%; width: ${EX * 100}%; height: ${EX * 100}%; opacity: 0; will-change: opacity; }
#warpOld.in .A { z-index: 2; transform: scale(${BIG}); transition: ${PUSH}; } #warpOld.in .a1 { opacity: 1; transition: opacity .2s ease-in; } #warpOld.in .a2 { opacity: 1; transition: opacity .25s ease-in-out .13s; }
#warpOld.hold .A, #warpOld.set .A, #warpOld.out .A { transform: scale(${BIG}); } #warpOld.hold .a1, #warpOld.hold .a2, #warpOld.set .a1, #warpOld.set .a2, #warpOld.out .a1, #warpOld.out .a2 { opacity: 1; }
#warpOld.hold .B, #warpOld.in .B { opacity: 0; } #warpOld.set .B { opacity: 0; transform: scale(${BIG}); z-index: 2; } #warpOld.set .b1, #warpOld.set .b2 { opacity: 1; }
#warpOld.out .B { opacity: 1; transform: none; z-index: 2; transition: opacity .32s cubic-bezier(.4, 0, .6, 1), ${PULL}; } #warpOld.out .A { opacity: 0; transition: opacity 0s linear .33s; }
#warpOld.out .b2 { opacity: 0; transition: opacity .27s ease-in-out .42s; } #warpOld.out .b1 { opacity: 0; transition: opacity .27s ease-out .62s; }
#warp { position: fixed; inset: 0; z-index: 1; pointer-events: none; display: none; contain: strict; background: ${DARK}; opacity: 0; will-change: opacity; } #warp.on { display: block; } #warp.door { z-index: 50; }
#warp.in { opacity: 1; } #warp.out { opacity: 0; } #warp.door.in { transition: opacity .22s ease-in; } #warp.door.out { transition: opacity .42s ease-out; } #warp.soft.in { transition: opacity .18s linear; } #warp.soft.out { transition: opacity .34s linear; }
body.warping #labels { opacity: 0; transition: opacity .2s; }
body.wp-blur #view, body.wp-door #view { will-change: transform; } body.wp-door.wp-in #view { transform: scale(1.22); transition: transform .26s ease-in; }
body.wp-blur.wp-in #view { transform: scale(${BIG}); transition: ${PUSH}; } body.wp-blur.wp-set #view { transform: scale(${BIG}); transition: none; } body.wp-blur.wp-out #view { transform: none; transition: ${PULL}; }`;

// again()＝把旧地方整个再画一次；last＝{ ok, draw() }：上一格的成品还在不在、再送到画布一次
// gate＝传送门的画面（map.js 的 FX.gate）：{ ok, take(还在撕吗), cover(要不要盖着), bind(), pose(那一刻), paint(那一刻)＝摆好再画一格（画不了回 false）, rest() }；没有＝用失焦那种
export function buildWarp({ canvas, again, last = null, gate = null, off = false, look = '' }) {
  const D = document, B = D.body, none = { on: false, cover: false, hold() {}, go() {}, idle() {}, urgent: false, held: 0, skip: () => false, frame() {}, probe: () => ({ off: true }) }; if (off) return none;
  const less = matchMedia('(prefers-reduced-motion: reduce)'), gl = canvas.getContext('webgl2'), el = (t, c = '') => { const e = D.createElement(t); if (c) e.className = c; return e; }, st = el('style'), box = el('div'), dim = el('div'), A = el('div', 'A'), Bx = el('div', 'B');
  const [a1, a2, b1, b2] = ['a1', 'a2', 'b1', 'b2'].map((c) => el('canvas', c)), raw = el('canvas'), src = el('canvas'), tmp = [el('canvas'), el('canvas')];
  st.textContent = CSS; D.head.appendChild(st); box.id = 'warpOld'; dim.id = 'warp'; for (const e of [box, dim]) e.setAttribute('aria-hidden', 'true'); A.append(a1, a2); Bx.append(b1, b2); box.append(A, Bx); canvas.after(box, dim);
  const gated = () => look !== 'blur' && !!gate && gate.ok;

  // ---------- 镜头失焦（传送门用不了时）----------
  const pen = (c, w) => { const W = Math.round(w * EX), H = Math.max(2, Math.round((W * innerHeight) / Math.max(1, innerWidth))); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const g = c.getContext('2d', { alpha: false }); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; return g; };
  // 画布上现在这一格 → 缩成 960 宽，放中间，四边镜子翻过来接上一小圈
  function take() {
    const w0 = 960, h0 = Math.max(2, Math.round((w0 * innerHeight) / Math.max(1, innerWidth))); if (raw.width !== w0 || raw.height !== h0) { raw.width = w0; raw.height = h0; } const q = raw.getContext('2d', { alpha: false }); q.imageSmoothingQuality = 'medium'; q.drawImage(canvas, 0, 0, w0, h0);
    const g = pen(src, w0), W = src.width, H = src.height, w = W / EX, h = H / EX, x = (W - w) / 2, y = (H - h) / 2; for (const i of [-1, 1, 0]) for (const j of [-1, 1, 0]) { g.setTransform(i ? -1 : 1, 0, 0, j ? -1 : 1, i ? 2 * (i > 0 ? x + w : x) : 0, j ? 2 * (j > 0 ? y + h : y) : 0); g.drawImage(raw, x, y, w, h); } g.setTransform(1, 0, 0, 1, 0, 0);
  }
  const draw = (g, s, dx, dy) => { const W = g.canvas.width, H = g.canvas.height, u = W / EX; g.drawImage(s, dx * u, dy * u, W, H); };
  // 平均成糊的：分三趟，每趟只叠五下、一趟比一趟小（一趟叠太多下，暗的地方只有 256 级、四舍五入会偏色发灰）。每趟第一下放正中间
  function mean(out, s, w, R) { let from = s; for (let p = 0; p < 3; p++) { const to = p === 1 ? tmp[0] : p === 2 ? out : tmp[1], g = pen(to, w), r = R * [0.74, 0.42, 0.2][p]; for (let i = 0; i < 5; i++) { const a = (i * 2 * Math.PI) / 5 + p * 0.7; g.globalAlpha = 1 / (i + 1); draw(g, from, i ? Math.cos(a) * r : 0, i ? Math.sin(a) * r : 0); } g.globalAlpha = 1; from = to; } }
  // R＝多糊（占画面宽几成）、n＝光斑叠几下、glow＝光斑多亮
  function blur(s, out, w, R, n, glow) {
    mean(out, s, w, R); const h = pen(tmp[0], w), g = out.getContext('2d', { alpha: false }), px = EX / out.width;
    // 比旁边亮很多的小灯单独挑出来（比糊掉以后亮多少，自己乘自己两次：只剩真的亮的），弄大一点点，叠成一颗颗圆的
    draw(h, s, 0, 0); h.globalCompositeOperation = 'lighten'; h.drawImage(out, 0, 0); h.globalCompositeOperation = 'difference'; h.drawImage(out, 0, 0); h.globalCompositeOperation = 'multiply'; h.drawImage(tmp[0], 0, 0); h.drawImage(tmp[0], 0, 0);
    const d = pen(tmp[1], w); draw(d, tmp[0], 0, 0); d.globalCompositeOperation = 'lighten'; for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) draw(d, tmp[0], x * px, y * px);
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = glow; for (let i = 0; i < n; i++) { const r = Math.sqrt((i + 0.5) / n) * R, a = i * 2.39996; draw(g, tmp[1], Math.cos(a) * r, Math.sin(a) * r); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  const melt = (c1, c2) => { const t = performance.now(); try { take(); blur(src, c1, 720, 0.0055, 10, 0.3); blur(src, c2, 480, 0.021, 44, 0.42); took.melt = +(performance.now() - t).toFixed(1); return true; } catch (e) { return false; } };

  // ---------- 一步一步 ----------
  let phase = '', kind = '', tAsk = 0, t0 = 0, tHold = 0, tFrame = 0, tSet = 0, tOut = 0, tFlow = 0, tShow = 0, frames = 0, sync = null, tEnd = 0, tMax = 0, n = 0, held = 0; const took = {}, WHERE = ['wait', 'in', 'hold', 'set'];
  const body = (...c) => { for (const k of ['wp', 'wp-gate', 'wp-blur', 'wp-door', 'wp-soft', 'wp-in', 'wp-set', 'wp-out']) B.classList.toggle(k, c.includes(k)); };
  const drop = () => { if (sync) { gl.deleteSync(sync); sync = null; } }, ask = () => { drop(); if (gl && !gl.isContextLost()) { sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); } }, idle = () => !sync || gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.SIGNALED;   // ask＝请显卡画完说一声、idle＝画完了没
  const announce = (k) => window.dispatchEvent(new CustomEvent('f61warp', { detail: k })), fresh = () => held && performance.now() - held < 400, shown = () => { clearTimeout(tShow); B.classList.remove('warping'); window.dispatchEvent(new CustomEvent('f61reveal', { detail: kind })); };
  function hold() { if (!WHERE.includes(phase) && !gated() && !(last && last.ok) && !less.matches) { again(); held = melt(a1, a2) ? performance.now() : 0; } }   // 大地图关掉以前叫一次：没有「上一格」可用的机器，要趁地图还开着先拍
  function go(k = 'go', tell = k) {   // tell＝告诉声音那边是哪一种（看風景跟传送同一种转场、不同的声音）
    if (D.hidden || B.classList.contains('booting')) return;   // 开场画面还盖着、分页没在看：不用转场
    if (k === 'go') k = gated() ? 'gate' : 'blur'; if (less.matches) k = 'soft'; const now = performance.now(); clearTimeout(tEnd); clearTimeout(tMax); clearTimeout(tShow); tMax = setTimeout(reveal, LAST); n++; frames = 0;
    if (phase === 'wait' || phase === 'in') return announce(tell);   // 还没换过去又要去别的地方：接着糊，画的就是新的那个
    if (phase === 'hold' || phase === 'set') { drop(); phase = 'hold'; tHold = tFrame = now; return announce(tell); }   // 已经盖住：等新的那个画好
    if (kind === 'gate' && k !== 'gate') gate.cover(false);
    if (k === 'gate') gate.take(phase === 'out' && kind === 'gate'); else if (k === 'blur' && !fresh()) { if (last && last.ok) last.draw(); else again(); melt(a1, a2); }
    held = 0; kind = k; phase = 'wait'; tAsk = now; ask(); B.classList.add('warping'); announce(tell);
  }
  function start() {   // 显卡闲下来了：开始动
    const k = kind; drop(); phase = 'in'; t0 = tFlow = performance.now(); took.wait = Math.round(t0 - tAsk);
    if (k === 'gate') box.className = dim.className = '';
    else if (k === 'blur') { dim.className = ''; box.className = 'on'; const m = getComputedStyle(canvas).transform; A.style.transition = 'none'; A.style.transform = m === 'none' ? '' : m; void A.offsetWidth; A.style.transition = A.style.transform = ''; box.className = 'on in'; }   // 上一次还没退完又要走：从现在的大小接着推
    else { box.className = ''; if (!dim.className) { dim.className = 'on ' + k; void dim.offsetWidth; } dim.className = 'on in ' + k; }
    body('wp', 'wp-' + k, 'wp-in');
  }
  function reveal() {
    if (!WHERE.includes(phase)) return; clearTimeout(tMax); drop(); phase = 'out'; tOut = performance.now(); took.cover = Math.round(tOut - t0); took.frames = frames;
    if (kind === 'gate') { gate.cover(false); gate.bind(); tShow = setTimeout(shown, SHOW); body('wp', 'wp-gate', 'wp-out'); tEnd = setTimeout(end, OUT.gate + 400); return; }   // 平常由 skip 里收尾；分页藏起来就靠这个闹钟
    if (kind === 'blur') { box.className = 'on set'; body('wp', 'wp-blur', 'wp-set'); void canvas.offsetWidth; box.className = 'on out'; } else dim.className = 'on out ' + kind;   // 先把新场景也摆成「很糊、推到底」，再开始换
    body('wp', 'wp-' + kind, 'wp-out'); shown(); tEnd = setTimeout(end, OUT[kind]);
  }
  const at = (t, o) => ({ t: (t - tFlow) / 1000, g: Math.min(1, (t - tFlow) / 260), ...o });   // 传送门：现在这一刻的样子（没写别的＝还在聚亮粉）
  function end() { clearTimeout(tEnd); clearTimeout(tMax); drop(); if (kind === 'gate' && gate) { gate.cover(false); gate.rest(); } if (B.classList.contains('warping')) shown(); phase = ''; box.className = dim.className = ''; body(); }
  return {
    hold, go, get on() { return !!phase; }, get cover() { return WHERE.includes(phase); },   // cover＝还盖着：人先站着别动
    // 这一格要不要先不画 3D：等显卡、泡泡鼓起来、等新地方画完、正在换过去的时候
    skip() {
      if (!phase) return false; const t = performance.now(), G = kind === 'gate';
      if (phase === 'wait') { if (idle() || t - tAsk > WAIT[kind]) start(); else return true; }
      if (phase === 'in') {
        if (t - t0 < IN[kind]) { if (G) gate.paint(at(t)); return true; }
        phase = 'hold'; tHold = tFrame = t; if (G) { gate.pose(at(t)); gate.cover(true); } else if (kind === 'blur') { box.className = 'on hold'; body('wp', 'wp-blur', 'wp-set'); } return false;   // 盖得满满的了：下面才开始画新地方
      }
      if (phase === 'hold') { if (G) gate.pose(at(t)); return false; }
      if (phase === 'set') { if (idle() || t - tSet > 900) reveal(); else if (G) gate.paint(at(t)); if (!G || phase === 'set') return true; }
      if (!G) return phase === 'out' && t - tOut < REST[kind];
      if (phase !== 'out') return false; const u = performance.now() - tOut; if (u >= OUT.gate) { end(); return false; }
      if (gate.paint(at(t, { b: Math.min(1, u / GROW), ten: Math.min(1, Math.max(0, (u - GROW) / TEN)), s: u < GROW + TEN ? -1 : (u - GROW - TEN) / 1000 }))) return true; end(); return false;   // 画不了（刚好拉了窗口大小）：直接收掉
    },
    // 新地方的东西还没补齐、这一格不画的时候叫一次：亮粉照样飘，不会整个停住（2026-12-25 先开门后补货，later.js）
    //   more＝还要多等一下（屋里的着色器还没编好）：最久的那个闹钟往后拨，总共最多盖 9 秒
    idle(more = false) { const t = performance.now(); if (phase === 'hold' && kind === 'gate') gate.paint(at(t)); if (more && phase === 'hold' && t - tHold < 6000) { clearTimeout(tMax); tMax = setTimeout(reveal, LAST); } },
    get held() { return phase === 'hold' ? performance.now() - tHold : 0; },   // 盖着等了几毫秒
    get urgent() { return phase === 'hold' && performance.now() - tHold > 1800; },   // 盖了 1.8 秒，那边还没补齐：先画再说（画满几格才散开；等到最久的那个闹钟才散开的话，洞里看到的还是旧地方）
    // 每画好一格叫一次：盖着的时候先画几格，等一格的时间稳下来；失焦那种，最后那一格趁画布上还有东西，做成糊的新场景
    frame() {
      if (phase !== 'hold') return; const t = performance.now(), gap = t - tFrame; tFrame = t;
      if (!(++frames >= 4 && (gap < 60 || frames >= 9 || t - tHold > 700))) return; if (kind === 'blur') melt(b1, b2); phase = 'set'; tSet = t; ask();
    },
    probe: () => { const u = phase === 'out' ? performance.now() - tOut : 0; return { phase, kind, n, frames, ...took, gate: gated(), cov: !phase ? 0 : WHERE.includes(phase) ? 1 : kind === 'gate' ? Math.max(0, 1 - u / OUT.gate) : 0 }; },
  };
}
