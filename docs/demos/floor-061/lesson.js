// lesson.js — 走到第一对灯柱时的教学（2026-12-26）
//   ① 石灯的冷火飞出去，在湖心聚成王的幻影 → ② 牠的招式：五招，每招说「看到什么 → 怎么躲」 → ③ 怎麼打：人物的幻影打给你看，画面下面同时亮出要按的键 → ④ 幻影散成光，飞进下一对灯
//   幻影＝kingbody.js 的 uKY；人物自己打＝fight.js 的 demo（不扣血、不接按键）；招式名的毛笔字＝title.js
//   用法：const LS = buildLesson({ R, renderer, cam, me, hero, HL, lang, touch, lo, tick, done })；人物准备好 LS.arm(FT)；LS.start()；每格 dk = LS.step(dt)（回传房间这一格走几秒，外面再叫 R.update）；画完叫 LS.draw()；没在放的时候每格叫 LS.after(dt)
//   ⑤ 放过以后，点一下石灯（或灯旁边的小牌子）就再放一次：每格叫 LS.lamp(能不能点, 点了做什么)；滑鼠点在 (x, y) 时问 LS.hit(x, y)
//   tick(秒)＝外面帮忙让房间多走几秒（开场前先快转）；done()＝放完或跳过了，把人还给玩家
import { RAYCAM } from './raybeam.js';
import * as THREE from 'three';
import { LAIR } from './lair.js';
import { STAR_NAME } from './king.js';
import { buildTitle } from './title.js';
import { IC } from './fighthud.js';

const { sin, cos, min, max, abs, atan2, hypot, exp, PI, random } = Math, clamp = (v, a = 0, b = 1) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const POST = { x: 4.5, y: 4.15, one: 132.5, two: 118 };   // 石堤上第一对、第二对还站着的灯柱（lair.js 的 POSTS）
const KZ = LAIR.KING, STAND = [[-4.5, 132.5], [4.5, 132.5], [-4.5, 118], [4.5, 118]];   // 还站着、有灯的石灯柱

const CSS = `
#lesson { position: fixed; inset: 0; z-index: 6; pointer-events: none; font-family: var(--zh, serif); color: #F6F1E2; opacity: 0; visibility: hidden; transition: opacity .35s, visibility 0s .35s; --g: #E9D9A8; } #lesson.on { opacity: 1; visibility: visible; transition: opacity .35s; } #lesson * { box-sizing: border-box; }
#lesson .fl { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; transform-origin: 50% 46%; will-change: opacity, transform; }
#lesson .hd { position: absolute; left: 0; right: 0; top: 0; height: 9vh; display: flex; align-items: center; justify-content: center; gap: .55rem; font-size: clamp(1rem, 2.5vh, 1.6rem); letter-spacing: .22em; } #lesson .hd b { font-weight: 600; opacity: .38; transition: opacity .3s, color .3s; } #lesson .hd b.on { opacity: 1; color: var(--g); } #lesson .hd b + b { margin-left: 1.6rem; } #lesson .hd i { width: .5em; height: .5em; transform: rotate(45deg); box-shadow: inset 0 0 0 1px rgba(233, 217, 168, .65); transition: background .25s, box-shadow .25s; } #lesson .hd i.was { background: rgba(233, 217, 168, .55); } #lesson .hd i.now { background: #BFE4FF; box-shadow: 0 0 .7em #6FC3FF; } #lesson .hd b.t2 { margin-left: 1.8rem; }
#lesson .sy { position: absolute; left: 0; right: 0; top: 36%; text-align: center; opacity: 0; transform: scale(1.06); transition: opacity .6s, transform 2.6s cubic-bezier(.2, .7, .2, 1); text-shadow: 0 0 2.2rem rgba(90, 170, 255, .75), 0 3px 10px #000; } #lesson .sy.on { opacity: 1; transform: none; } #lesson .sy b { display: block; font: 400 clamp(2.4rem, 8.4vh, 6rem)/1.1 F61FightA, var(--zh, serif); letter-spacing: .16em; margin-right: -.16em; } #lesson .sy span { font-size: clamp(1rem, 2.4vh, 1.5rem); letter-spacing: .3em; margin-right: -.3em; opacity: .92; }
@media (orientation: portrait) { html[lang=en] #lesson .sy b { font-size: min(8.4vh, 11vw); letter-spacing: .05em; margin-right: -.05em; } html[lang=en] #lesson .sy span { font-size: min(2.4vh, 4.6vw); letter-spacing: .04em; margin-right: -.04em; } }
#lesson .tp { position: absolute; left: 5vw; bottom: calc(9vh + 5.4vh); display: grid; gap: .55rem; opacity: 0; transform: translateX(-1.6rem); transition: opacity .3s, transform .5s cubic-bezier(.15, .85, .25, 1); font-size: clamp(1.1rem, 3.1vh, 2.1rem); letter-spacing: .06em; text-shadow: 0 1px 6px #000, 0 0 1rem rgba(0, 0, 0, .85); } #lesson .tp.on { opacity: 1; transform: none; }
#lesson .tp::before { content: ''; position: absolute; z-index: -1; inset: -7vh -14vw -9vh -9vw; background: radial-gradient(ellipse 78% 50% at 22% 50%, rgba(3, 9, 22, .84), rgba(3, 9, 22, .66) 40%, rgba(3, 9, 22, .22) 74%, transparent 100%); } #lesson .tp div { display: flex; align-items: center; gap: .7rem; white-space: nowrap; } #lesson .tp svg { width: 1.5em; height: 1.5em; flex: none; } #lesson .tp .a { color: #FFC9B8; } #lesson .tp .d { color: #CFEAFF; font-weight: 700; opacity: 0; transform: translateX(-.9rem); transition: opacity .28s, transform .4s cubic-bezier(.15, .85, .25, 1); } #lesson .tp.go .d { opacity: 1; transform: none; }
#lesson .hw { position: absolute; left: 50%; bottom: calc(9vh + 3.4vh); display: flex; align-items: center; gap: 1.5rem; transform: translate(-50%, 1rem); opacity: 0; transition: opacity .3s, transform .5s cubic-bezier(.15, .85, .25, 1); white-space: nowrap; } #lesson .hw.on { opacity: 1; transform: translate(-50%, 0); } #lesson .hw::before { content: ''; position: absolute; z-index: -1; inset: -7vh -16vw -9vh; background: radial-gradient(ellipse 50% 50% at 50% 50%, rgba(3, 9, 22, .84), rgba(3, 9, 22, .66) 40%, rgba(3, 9, 22, .22) 74%, transparent 100%); }
#lesson .hw .w b { display: block; font: 400 clamp(1.9rem, 5vh, 3.3rem)/1.1 F61FightA, var(--zh, serif); letter-spacing: .1em; color: #FFF3CF; text-shadow: 0 0 1.2rem rgba(90, 170, 255, .7), 0 2px 6px #000; } #lesson .hw .w span { display: block; margin-top: .3rem; font-size: clamp(1.05rem, 2.9vh, 1.95rem); letter-spacing: .06em; text-shadow: 0 1px 5px #000; } #lesson .hw .w em { font-style: normal; color: #FFE27A; }
#lesson .k { position: relative; display: flex; gap: .5rem; align-items: center; } #lesson .k kbd { font: 700 clamp(1.05rem, 2.6vh, 1.6rem) var(--zh, serif); min-width: 2.5em; height: 2.5em; padding: 0 .8em; display: inline-grid; place-items: center; color: #FFF6DE; background: linear-gradient(#23407F, #0B1836); box-shadow: inset 0 0 0 1.5px rgba(233, 217, 168, .85), 0 .28em 0 #050C1E, 0 .5em 1.2em rgba(0, 0, 0, .55); transition: transform .06s, box-shadow .06s, background .1s; } #lesson .k kbd.wide { min-width: 8.6em; }
#lesson .k .p kbd, #lesson .k kbd.p { transform: translateY(.22em); box-shadow: inset 0 0 0 1.5px #FFE9A8, 0 .05em 0 #050C1E, 0 0 1.6em rgba(120, 200, 255, .95); background: linear-gradient(#5E9BF0, #24509E); } #lesson .k .ms { width: clamp(2.7rem, 7vh, 4.4rem); display: block; filter: drop-shadow(0 .3rem .7rem rgba(0, 0, 0, .6)); transition: transform .06s; } #lesson .k .ms .b { fill: #12255A; stroke: #E9D9A8; stroke-width: 1.6; } #lesson .k .ms .l { fill: rgba(233, 217, 168, .22); transition: fill .08s; } #lesson .k .ms.p { transform: scale(.94); } #lesson .k .ms.p .l { fill: #8FD0FF; }
#lesson .k .tb { width: clamp(3.4rem, 9vh, 5.4rem); height: clamp(3.4rem, 9vh, 5.4rem); display: grid; place-items: center; background: radial-gradient(circle at 50% 40%, rgba(38, 74, 150, .95), rgba(10, 22, 50, .95)); box-shadow: inset 0 0 0 1.5px rgba(233, 217, 168, .85); clip-path: polygon(16% 0, 100% 0, 100% 84%, 84% 100%, 0 100%, 0 16%); transition: transform .06s, filter .06s; } #lesson .k .tb svg { width: 56%; height: 56%; } #lesson .k .tb.p { transform: scale(.92); filter: brightness(1.9); }
#lesson .k u { position: absolute; inset: 0; border: 3px solid #FFE27A; box-shadow: 0 0 1rem rgba(255, 214, 110, .8), inset 0 0 1rem rgba(255, 214, 110, .30); opacity: 0; pointer-events: none; }
#lesson .k .po { width: clamp(9rem, 22vw, 17rem); height: .8rem; background: rgba(5, 12, 24, .8); box-shadow: 0 0 0 1.5px rgba(245, 227, 176, .7); overflow: hidden; } #lesson .k .po s { display: block; height: 100%; transform: scaleX(0); transform-origin: 50% 50%; background: linear-gradient(90deg, #7fb8ff, #fff, #7fb8ff); } #lesson .k .po.p s { background: linear-gradient(90deg, #ffb44a, #fff, #ffb44a); }
#lesson .sp { position: absolute; right: max(1.6rem, env(safe-area-inset-right)); bottom: 0; height: 9vh; display: flex; align-items: center; font-size: clamp(.9rem, 1.9vh, 1.2rem); letter-spacing: .16em; opacity: .72; } body:not(.denlesson) #lesson .sp { opacity: 0; } body.denlessonout #fight:not(.on) { opacity: 0 !important; visibility: hidden !important; transition: none !important; } body.denlesson #denBar span { display: none; }
#lampTag { position: fixed; left: 0; top: 0; z-index: 5; display: flex; align-items: center; gap: .6em; margin: 0; padding: .5em 1.5em .52em 1.3em; border: 0; font: 600 clamp(.95rem, 1.95vh, 1.2rem)/1.2 var(--zh, serif); letter-spacing: .14em; white-space: nowrap; color: #F6F1E2; background: linear-gradient(90deg, rgba(6, 16, 40, 0), rgba(6, 16, 40, .8) 16%, rgba(6, 16, 40, .8) 84%, rgba(6, 16, 40, 0)); text-shadow: 0 1px 5px #000; opacity: 0; visibility: hidden; transition: opacity .35s, visibility 0s .35s, color .2s; cursor: pointer; user-select: none; -webkit-user-select: none; touch-action: manipulation; }
#lampTag::before, #lampTag::after { content: ''; position: absolute; left: 12%; right: 12%; height: 1px; background: linear-gradient(90deg, transparent, rgba(233, 217, 168, .75), transparent); } #lampTag::before { top: 0; } #lampTag::after { bottom: 0; }
#lampTag i { width: .58em; height: .58em; transform: rotate(45deg); background: #BFE4FF; box-shadow: 0 0 .75em #6FC3FF; } #lampTag.on { opacity: .9; visibility: visible; transition: opacity .35s, color .2s; } #lampTag.hot, #lampTag:hover { opacity: 1; color: #FFF0C2; } #lampTag:focus-visible { outline: 2px solid #E9D9A8; outline-offset: 3px; }
body.denlesson #king, body.denlesson #lairMini { opacity: 0 !important; pointer-events: none !important; } body.denlesson #fight { opacity: 1 !important; visibility: visible !important; } body.denlesson #fight > :not(.nm):not(.big) { display: none !important; } body.denlesson #fight .big { top: 21% !important; }
#lesson.touch .hw { gap: 1rem; } @media (max-width: 900px) { #lesson .tp { left: 4vw; } #lesson .hw .w span { white-space: normal; max-width: 60vw; } } @media (orientation: portrait) { #lesson .hd { letter-spacing: .06em; gap: .32rem; font-size: clamp(.7rem, 3.3vw, 1.3rem); } #lesson .hd b { white-space: nowrap; } #lesson .hd b.t2 { margin-left: .8rem; } #lesson .tp { font-size: clamp(1rem, 4.3vw, 1.7rem); } #lesson .tp { bottom: calc(9vh + 24vh); } #lesson .hw { bottom: calc(9vh + 9vh); width: 92vw; justify-content: center; } #lesson .hw .w span { max-width: 64vw; font-size: clamp(1rem, 4.2vw, 1.6rem); } #lesson .tp div, #lesson .hw { white-space: normal; } #lesson .tp { right: 4vw; } }
@media (prefers-reduced-motion: reduce) { #lesson .sy, #lesson .tp, #lesson .hw { transition: opacity .3s; } }`;
const svg = (d, c = '#F3E6BE') => `<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const EYE = '<path d="M2 12s3.700-6.500 10-6.500S22 12 22 12s-3.700 6.500-10 6.500S2 12 2 12z" /><circle cx="12" cy="12" r="3" />', RUN = '<path d="M3 12h11M10 7l5 5-5 5M17 5v14" />';
const MOUSE = '<svg class="ms" viewBox="0 0 48 64" aria-hidden="true"><path class="b" d="M24 3C12 3 5 11 5 23v18c0 11 7 20 19 20s19-9 19-20V23C43 11 36 3 24 3z" /><path class="l" d="M23 4.600C12.500 5.200 6.600 12.600 6.600 23v3H23z" /><path class="b" style="fill:none" d="M24 3v23M5 26.500h38" /></svg>';

// ───────── 牠的招式 ─────────
//   p 王站哪里（从湖心算）；cut＝[第几秒, 镜头表]：那一刻切过去的远景；swp 远景时先收掉碎块的地方
//   m 哪一招；go 先偷偷快转几秒（从好看的地方开始）；sec 放几秒；v 放多快；who 牠打哪里 [x, z]；cam＝[[招式的第几秒, 镜头 x、y、z, 看哪 x、y、z, 视角, 歪多少]…]，z 从王站的地方算起；see 看到什么、act 怎么躲、at 第几秒跳出「怎么躲」
const MOVES = [
  { m: 'cross', o: { sd: 1 }, go: 0.55, sec: 3.2, v: 1.05, who: [0, 60], at: 1.0, see: ['爪子拖著星光', 'Starlight trails from the claws'], act: ['閃過星刃，站進十字的空格', 'Dodge the blades, stand in a gap'],
    cam: [[0.5, 9, 4.0, 42, 0, 10.2, 7, 54, 0], [1.6, 7.2, 3.5, 40, 0, 9.0, 8, 52, 0.012], [2.5, 6.2, 3.0, 39.5, 0, 7.6, 12, 58, -0.015], [4.0, 5.2, 3.2, 42, 0, 7.8, 12, 54, 0]] },
  { m: 'rings', o: {}, go: 0.95, sec: 3.3, v: 1.05, who: [0, 60], at: 0.8, see: ['牠整隻跳起來', 'It leaps into the air'], act: ['迎著浪閃過去，別往後退', 'Dodge into the wave, not away'],
    cam: [[0.9, 12.5, 2.8, 47, 0, 9.4, 4, 55, 0], [2.0, 13.5, 3.2, 48, 0, 12.0, 4, 58, 0], [2.4, 15.5, 4.4, 51, 0, 6.0, 8, 63, -0.022], [3.4, 19.5, 8.0, 57, 0, 5.4, 8, 62, 0.010], [4.8, 24, 11.5, 61, 0, 5.4, 8, 60, 0]] },
  { m: 'press', o: { stay: 1 }, go: 3.35, sec: 3.7, v: 1.12, who: [0, 60], p: [0, -4], at: 0.7, see: ['雙爪舉起漆黑的漩渦', 'It raises a pitch-black whirlpool'], act: ['跑得越遠越好，炸開那一刻再閃', 'Run far, dodge as it bursts'],
    cam: [[3.3, -16.5, 2.0, 40, 0, 23, 1, 76, -0.025], [4.2, -14.5, 2.0, 46, 0, 38, 0, 88, -0.045], [5.3, -11.5, 2.1, 46, 0, 40, 0, 90, -0.020], [5.95, -7.5, 2.0, 35, 0, 28, 0, 70, 0.020], [6.40, -14, 2.5, 48, 0, 13.5, 8, 76, -0.040], [7.2, -18, 2.6, 47, 5, 17, 4, 72, -0.010], [7.9, -18.8, 2.7, 46.4, 5, 17, 4, 71, -0.004]] },
  { m: 'beam', o: { sd: 1 }, go: 1.35, sec: 4.6, v: 1.05, who: [0, 60], p: [0, 3], at: 0.75, see: ['嘴前聚起一顆光球', 'Light gathers at its mouth'], act: ['繞到牠側面，光會跟著掃過來', 'Circle to its side, the ray sweeps'],
    cam: RAYCAM.fly, cut: RAYCAM.cut, swp: RAYCAM.swp },
];
// 照几个点走一条顺的线：中间不停顿、也不会冲过头（跟试看页的招式連播同一种）
const glide = (K, t) => { const n = K.length - 1; if (t <= K[0][0]) return K[0]; if (t >= K[n][0]) return K[n]; let b = 1; while (K[b][0] < t) b++; const a = b - 1, h = K[b][0] - K[a][0], u = (t - K[a][0]) / h, sl = (k, j) => (K[k + 1][j] - K[k][j]) / (K[k + 1][0] - K[k][0]), tn = (k, j) => { if (k === 0 || k === n) return 0; const p = sl(k - 1, j), q = sl(k, j); return p * q <= 0 ? 0 : 2 * p * q / (p + q); }, u2 = u * u, u3 = u2 * u; return K[a].map((v, j) => (j ? (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * h * tn(a, j) + (3 * u2 - 2 * u3) * K[b][j] + (u3 - u2) * h * tn(b, j) : t)); };

// ───────── 怎麼打 ─────────
//   who 谁、at 人站哪 [x, z]、king 王在哪一刻做什么、key 画面上哪一种键；run(t, dt)＝照时间按键；cam(t)＝[镜头, 看哪, 视角, 歪]，座标都是真的米
//   tap(k) 按一下（画面上的键同时压下去）
//   over：镜头放在人的斜后方——退几米、往右几米、多高；看向他前面几米、多高、偏右几米
let NAR = false;   // 画面是直的（手机直着拿）：左右只剩一小条，镜头就少偏一点、退远一点
const over = (q, back, side, up, ahead, hi, off = 0) => { if (NAR) { side *= 0.32; off *= 0.32; back *= 1.32; } const dx = -q.x, dz = KZ - q.z, d = hypot(dx, dz) || 1, fx = dx / d, fz = dz / d, y = q.y * 0.6; return [[q.x - fx * back - fz * side, y + up, q.z - fz * back + fx * side], [q.x + fx * ahead - fz * off, y + hi, q.z + fz * ahead + fx * off]]; };
const HOW = (T, FT, tap) => { const { P, keys } = FT, S = FT.S, walk = (...k) => { keys.clear(); for (const q of k) keys.add(q); }; return [
  { sec: 3.5, who: 0, at: [11, 38], key: 'atk', name: T('連擊', 'Combo'), say: T('連按左鍵，砍牠的腳', 'Keep clicking: cut at its legs'), sayT: T('連按攻擊，砍牠的腳', 'Keep tapping Attack at its legs'),
    run(t, m) { if (t < 0.85 && !m.near) { walk('f', 'run'); if (FT.gap() < 2.6) m.near = true; } else { walk(); if (t < 3.25 && t - (m.k ?? -9) > 0.30) { m.k = t; tap('atk'); } } },
    cam: (t, q) => { const k = ss(0.2, 1.8, t); return [...over(q, mix(5.4, 4.3, k), mix(2.9, 2.2, k), mix(1.7, 1.5, k), 6, mix(2.1, 1.8, k), -0.2), mix(61, 57, k), 0.01]; } },
  { sec: 4.6, who: 0, at: [2.2, 37], key: 'dash', ring: 1.77, name: T('閃避', 'Dodge'), say: T('紅圈先別急，快打到的那一刻按空白鍵', 'Wait: press Space just before it lands'), sayT: T('紅圈先別急，快打到的那一刻按閃避', 'Wait: tap Dodge just before it lands'),
    run(t, m) { walk(); if (t > 0.10 && !m.go) { m.go = 1; FT.king('slam'); } if (m.go && !m.d && FT.soon() < 0.085) { m.d = t; walk('r'); tap('dash'); } if (m.d && t > m.d + 0.95 && t < m.d + 2.2 && t - (m.k ?? -9) > 0.34) { m.k = t; tap('atk', 1); } },
    cam: (t, q, m) => { const u = m.d ? ss(m.d - 0.1, m.d + 0.9, t) : 0, k = ss(0.1, 1.5, t); return [...over(q, mix(mix(6.0, 4.9, k), 4.3, u), mix(mix(3.7, 3.1, k), 2.6, u), mix(1.8, 1.6, k), 7, mix(mix(2.7, 2.1, k), 1.75, u), 0.5), mix(mix(66, 62, k), 57, u), mix(0, -0.02, u)]; } },
  { sec: 2.7, who: 0, at: [9, 36], key: 'skill', name: T('劍技', 'Sword Skill'), say: T('按 E：跳起來砍高的地方', 'Press E: leap and strike high'), sayT: T('按劍技：跳起來砍高的地方', 'Tap Skill: leap and strike high'),
    run(t, m) { walk(); if (t > 0.45 && !m.go) { m.go = 1; tap('skill'); } }, cam: (t, q) => { const k = ss(0.3, 1.0, t); return [...over(q, mix(4.4, 5.6, k), mix(2.4, 3.0, k), 1.55, 6, mix(1.8, 2.5, k), -0.2), mix(57, 63, k), 0]; } },
  { sec: 4.4, who: 0, at: [3.4, 36], key: 'post', name: T('破勢', 'Break'), say: T('一直打，條滿了牠就跌倒：快砍牠的頭', 'Keep hitting: when the bar fills, it falls. Go for the head'), sayT: null,
    run(t, m) { m.bar = ss(0, 0.75, t); if (t > 0.80 && !m.go) { m.go = 1; FT.king('stun'); } if (t > 1.15 && FT.gap() > 1.7) walk('f', 'run'); else walk(); if (t > 1.5 && FT.gap() < 2.6 && t < 4.1 && t - (m.k ?? -9) > 0.30) { m.k = t; tap('atk', 1); } },
    cam: (t, q) => { const k = ss(0.6, 2.0, t); const w = ss(0.75, 2.1, t); return [...over(q, mix(5.4, 11.5, w), mix(-3.2, -6.4, w), mix(1.7, 3.4, w), 7, mix(2.6, 4.6, w), -0.3), mix(62, 60, k), 0]; } },
  { sec: 3.3, who: 0, at: [0, 58], key: 'swap', name: T('換人', 'Switch'), trio: true, say: T('隊友會自己打；按 1 2 3 換你操作誰，按 R 回血', 'Allies fight on their own. 1 2 3: take over another, R: heal'), sayT: T('隊友會自己打；點頭像換你操作誰，點回復補血', 'Allies fight on their own. Tap a portrait to take over, Heal to recover'),
    run(t, m) { walk(); P.hp.fill(6200); for (const [i, w, k] of [[0, 0.55, 'sw1'], [1, 1.35, 'sw2'], [2, 2.1, 'heal']]) if (t > w && !m['q' + i]) { m['q' + i] = 1; tap(k); } FT.crew().forEach((p, n) => { p.h = 0.12 * sin(t + n * 1.3); }); },
    cam: (t, q) => { const k = ss(0, 3, t), x = q.x * 0.26; if (NAR) return [[x + mix(0.7, 0.4, k), 1.75, q.z + mix(10.4, 9.8, k)], [x, 0.86, q.z], 42, 0]; return [[x + mix(1.5, 0.9, k), 1.55, q.z + mix(6.0, 5.5, k)], [x - 0.1, 0.72, q.z], 42, 0]; }, fo: 5.4 },
]; };

export function buildLesson({ R, renderer, cam, me, hero, HL = null, lang = 'zh', touch = false, lo = false, tick, cut, done = () => {} }) {
  const EN = lang === 'en', T = (a, b) => (EN ? b : a), D = document, B = D.body, AI = R.AI, S = AI.S, Z = AI.size, KY = R.K.U.uKY.value, V = () => new THREE.Vector3(), va = V(), vb = V(), pa = V(), pb = V();
  const css = D.createElement('style'); css.textContent = CSS; D.head.appendChild(css); const el = D.createElement('div'); el.id = 'lesson'; if (touch) el.classList.add('touch'); el.setAttribute('aria-live', 'polite');
  el.innerHTML = `<canvas class="fl"></canvas><div class="hd"><b>${T('牠的招式', 'Its moves')}</b>${'<i></i>'.repeat(MOVES.length)}<b class="t2">${T('怎麼打', 'How to fight')}</b>${'<i></i>'.repeat(5)}</div><div class="sy"><b></b><span></span></div><div class="tp"><div class="a">${svg(EYE, '#FFC9B8')}<span></span></div><div class="d">${svg(RUN, '#CFEAFF')}<span></span></div></div><div class="hw"><div class="k"></div><div class="w"><b></b><span></span></div></div>`; D.body.appendChild(el);
  const $ = (s) => el.querySelector(s), fl = $('.fl'), sy = $('.sy'), tp = $('.tp'), hw = $('.hw'), ky = $('.k'), pip = [...el.querySelectorAll('.hd i')], hb = [...el.querySelectorAll('.hd b')], TL = buildTitle({ renderer, name: STAR_NAME, lo });

  // ───────── 灯火：从灯飞到湖心（w＝1），或从湖心飞回灯（w＝-1）─────────
  const NE = lo ? 420 : 2400, eg = new THREE.BufferGeometry(), ep = new Float32Array(NE * 3), es = new Float32Array(NE * 4); for (let i = 0; i < NE; i++) { const a = random() * PI * 2, c = random() * 2 - 1, q = Math.sqrt(1 - c * c), r = Math.cbrt(random()); ep.set([cos(a) * q * r, c * r, sin(a) * q * r], i * 3); es.set([i % 2 ? 1 : -1, random(), random(), random()], i * 4); }
  eg.setAttribute('position', new THREE.BufferAttribute(ep, 3)); eg.setAttribute('aS', new THREE.BufferAttribute(es, 4)); const EU = { uE: { value: new THREE.Vector4(-1, 1, POST.one, 1) }, uK: { value: new THREE.Vector4(0, 8, KZ, 0) }, uPx: { value: 1 } };
  const embers = new THREE.Points(eg, new THREE.ShaderMaterial({ uniforms: EU, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: /* glsl */`
attribute vec4 aS; uniform vec4 uE, uK; uniform float uPx; varying vec4 vC;   // uE：走到哪（0～1.6）、多亮、哪一对灯、往哪边；uK：王的中心、时间
void main() {
  float u = clamp(uE.x - aS.y * 0.6, 0.0, 1.0), e = u * u * (3.0 - 2.0 * u), h = sin(e * 3.14159); vec3 L = vec3(aS.x * ${POST.x.toFixed(2)}, ${POST.y.toFixed(2)}, uE.z) + position * 0.35, K = uK.xyz + position * vec3(8.5, 8.0, 9.0), p = uE.w > 0.0 ? mix(L, K, e) : mix(K, L, e);
  p.y += h * (1.0 + 6.0 * aS.z); p.x += h * (sin(e * 7.0 + aS.w * 25.0 + uK.w * 1.3) * 1.5 + aS.x * 2.2 * aS.z); p.y = max(p.y, 0.25);
  float a = smoothstep(0.0, 0.05, u) * (1.0 - smoothstep(0.88, 1.0, u)) * uE.y; vec4 q = viewMatrix * vec4(p, 1.0); float d = max(0.4, -q.z), px = (0.020 + 0.075 * aS.w * aS.w * aS.w) * uPx / d; gl_Position = projectionMatrix * q; gl_PointSize = a > 0.0 ? clamp(px * 4.0, 1.6, 20.0) : 0.0;
  vC = vec4(mix(vec3(0.20, 0.72, 1.55), vec3(0.95, 1.60, 2.30), aS.z * aS.z), a * (0.65 + 0.35 * sin(uK.w * 19.0 + aS.w * 60.0)) * min(1.0, px * px * 0.5 + 0.25));
}`, fragmentShader: /* glsl */`varying vec4 vC; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q, q); if (d > 1.0) discard; gl_FragColor = vec4(vC.rgb * (vC.a * (exp(-d * 5.0) * 0.9 + exp(-d * 26.0) * 2.4)), 0.0); }` })); embers.name = '燈火'; embers.frustumCulled = false; embers.renderOrder = 7; R.scene.add(embers);

  // ───────── 王站好、出招 ─────────
  const pose = (x, z, to) => { AI.K.root.visible = true; if (S.mode === 'sleep') AI.calm(); R.star.off(); S.mode = 'stalk'; S.x = x / Z; S.z = z / Z; S.yaw = atan2(to[0] - x, to[1] - z); S.vx = S.vz = S.yv = S.alt = S.fly = 0; S.spot = null; S.still = true; S.name = false; for (const f of AI.F) { const c = cos(S.yaw), s = sin(S.yaw); f.at.set(S.x + f.home.x * c + f.home.z * s, 0, S.z - f.home.x * s + f.home.z * c); f.at.y = R.floorAt(f.at.x * Z, f.at.z * Z) / Z; f.yaw = S.yaw; f.t = 1; f.w = 0; } };
  const clean = () => { R.star.off(); R.BR.clear(); R.mend(); if (R.C2) R.C2.off(); };
  // 画面上的字
  const text = (n, a, b) => { n.children[0].textContent = a; n.children[1].textContent = b; }, say = (a, b) => { if (!a) { sy.classList.remove('on'); return; } text(sy, a, b); sy.classList.add('on'); }, pips = (k) => { pip.forEach((p, i) => { p.className = i < k ? 'was' : i === k ? 'now' : ''; }); hb[0].classList.toggle('on', k < MOVES.length); hb[1].classList.toggle('on', k >= MOVES.length); };
  const KEY = touch ? { atk: 'atk', dash: 'dash', skill: 'skill', heal: 'heal' } : null, btn = (k) => `<span class="tb" data-k="${k}">${svg(IC[k])}</span>`, cap = (k, s, c = '') => `<kbd data-k="${k}" class="${c}">${s}</kbd>`;
  const keyHtml = (k) => (k === 'post' ? '<div class="po"><s></s></div>' : k === 'swap' ? (touch ? btn('heal') : cap('sw0', '1') + cap('sw1', '2') + cap('sw2', '3') + cap('heal', 'R')) : KEY ? btn(k) : k === 'atk' ? MOUSE.replace('class="ms"', 'class="ms" data-k="atk"') : k === 'dash' ? cap('dash', T('空白鍵', 'Space'), 'wide') : cap('skill', 'E')) + (k === 'dash' ? '<u></u>' : '');
  const down = new Map(); const tap = (k, quiet) => { if (FT) { if (k === 'atk') FT.press('atk'); else if (k.startsWith('sw')) FT.demo.swap(+k[2]); else FT.press(k); } if (quiet) return; const n = ky.querySelector(`[data-k="${k}"]`); if (n) { n.classList.add('p'); down.set(n, k === 'dash' ? 0.42 : 0.13); } };

  // ───────── 一段一段 ─────────
  let FT = null, L = null, on = false, i = -1, t = 0, mt = 0, ff = 0, m = {}, clock = 0, fade = 0, tail = -1, who0 = null, rush = false, kw = false, dead = false, kr = 1, ex = 0; const CQ = [];   /* kw＝王还没准备好；dead＝人物载不到；kr＝开头那段飞多快；CQ＝等换镜头那一刻才做的事 */ const at = V(), P0 = { p: V(), q: new THREE.Quaternion(), f: 60 }, N = MOVES.length, home = { x: 0, z: 0 };
  const ghost = (y) => { KY.set(1, y, 0.26, 0); }, real = () => { KY.set(0, 1, 0, 0); }, tint = () => { if (!HL) return; const [a, b, c] = HL.LT, k = i === N + 4 ? 0.36 : 1; a.color.setRGB(0.62, 0.88, 1); a.intensity = 4.6 * k; b.color.setRGB(0.55, 0.80, 1); b.intensity = 2.8 * k; c.color.setRGB(0.58, 0.78, 1); c.intensity = 2.3 * k; };
  // 换段：这一格画完先把画面留下来（draw），下一格开头才真的换；留下来的画面慢慢推近、溶进新的一段
  let due = null, kept = false, fresh = false, push = null; const pic = fl.getContext ? fl.getContext('2d', { alpha: false }) : null, calm9 = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, haze9 = () => { fl.style.opacity = (fade * fade * (3 - 2 * fade)).toFixed(3); if (fade <= 0 && push) { push.cancel(); push = null; } };
  const keep = () => { if (!pic) return; const c = renderer.domElement, k = min(1, (lo ? 1280 : 2560) / max(2, c.width)), w = max(2, Math.round(c.width * k)), h = max(2, Math.round(c.height * k)); if (fl.width !== w || fl.height !== h) { fl.width = w; fl.height = h; } pic.drawImage(c, 0, 0, w, h); kept = true; };
  const turn = () => { const k = due, had = kept; due = null; kept = false; if (k === 'bye') end(true); else go(k); while (CQ.length) CQ.shift()(); fresh = true; if (cut) cut(); if (!had) { fade = 0; return; } haze9(); if (!calm9 && fl.animate) { if (push) push.cancel(); push = fl.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.065)' }], { duration: 1300, easing: 'cubic-bezier(.22, .61, .36, 1)', fill: 'forwards' }); } };   // 推近交给浏览器自己跑：快转那几格再忙，画面也一直在动
  let far = 0; const aside = (L) => { far = 0; S.far9 = false; if (R.men) R.men(L ? L.map(([x, z, r]) => ({ x, z, r })) : null); };   // far＝现在是远景吗（1＝刚切过去那一格）；远景不糊背景、镜头不跟着震
  function go(k) {
    i = k; t = 0; mt = 0; m = {}; aside(null); tp.classList.remove('on', 'go'); hw.classList.remove('on'); pips(k); TL.off();
    if (k < N) { const q = MOVES[k]; fade = 1; clean(); if (R.lair.calm) R.lair.calm(); [me.x, me.z] = q.who; me.y = max(0, R.floorAt(me.x, me.z)); pose(q.p ? q.p[0] : 0, KZ + (q.p ? q.p[1] : 0), q.who); S.force = { stay: 1, ...q.o }; AI.play(q.m); aside(q.swp); ghost(1); ff = q.go; tp.querySelector('.a span').textContent = T(...q.see); tp.querySelector('.d span').textContent = T(...q.act); return; }
    if (!L) L = HOW(T, FT.demo, tap); const q = L[k - N]; if (!q) { end(false); return; }
    fade = 1; clean(); R.lair.calm(); pose(0, KZ, q.at); S.force = { stay: 1 }; if (who0 === null) who0 = whoNow(); if (k === N) FT.demo.on(q.who, ...q.at, PI); else FT.demo.put(q.who, ...q.at, PI); FT.demo.line(!!q.trio, cam.aspect < 1 ? 1.08 : 1.75); ghost(1); at.set(q.at[0], 0, q.at[1]); ky.innerHTML = keyHtml(q.key); down.clear(); text(hw.querySelector('.w'), q.name, ''); hw.querySelector('.w span').textContent = touch ? q.sayT || q.say : q.say; R.fo = q.fo ? (cam.aspect < 1 ? 9.7 : q.fo) : null;
  }
  const look = (p, l, f, roll) => { cam.position.set(p[0], max(0.55, p[1]), p[2]); cam.up.set(0, 1, 0); cam.lookAt(vb.set(...l)); if (roll) cam.rotateZ(roll); cam.fov = f; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
  const whoNow = () => { const r = hero && hero.rig && hero.rig(); return r && r.H && r.H.who ? r.H.who.id : null; };
  // 开头：从人背后往前飞，跟着灯火飞到湖心
  function intro(dt) {
    const want = m.b ? clamp((3.35 - t) / max(0.05, 2.1 - m.g), 0, 1.6) : kw && t > 1 ? min(clamp((2.05 - t) / 0.6), 0.0803 / max(0.05, (t - 0.85) / 2.3 * (3.15 - t) / 2.3 * 6)) : 1; kr += (want - kr) * (1 - exp(-dt * 3.5)); t += dt * (kr - 1); if (kw) t = min(t, 2.05); if (m.b) m.g += dt;   // 王还没准备好（kw）：镜头不停下来等，跟着灯火用固定的速度（每秒 2.8 米）滑过湖面；同时在湖上绕小圈，等再久也不会停住（2026-12-28：以前停在灯旁边干等）。m.g＝幻影出来几秒了
    const k = t; if (!m.a) { m.a = 1; for (const s of [-1, 1]) R.star.lamp(s * POST.x, POST.y + 0.7, POST.one, 17, 1.4, 2.8, 5.0, 1.5, 0.10, 0, true); R.sfx('ghost', 0, [0, 60]); say(T('石燈裡的記憶', 'Memory in the Lamps'), T('牠的招式，和打贏牠的方法', 'Its moves, and how to beat them')); }
    { const f0 = min(1.62, max(0, (k - 0.35) * 0.78)); ex = min(kw ? min(f0, 0.93) : f0, ex + dt * 1.7); EU.uE.value.set(ex, 1, POST.one, 1); }   // 王还没好：灯火先在湖面上飘成一条河，不急着聚起来
    if (!kw && k > 1.25 && !m.b) { m.b = 1; m.g = 0; [me.x, me.z] = [0, 60]; pose(0, KZ, [0, 60]); S.force = { stay: 1 }; } if (m.b) ghost(ss(0.10, 1.70, m.g)); if (m.g > 0.95 && !m.c) { m.c = 1; say(''); R.sfx('eyes'); }
    const e = ss(0, 1.05, k), f = ss(0.85, 3.15, k); va.set(mix(1.5, 0.6, f), mix(4.7, 3.3, f), mix(136.2, 56, f)); vb.set(mix(0.4, 0, f), mix(4.2, 8.2, f), mix(100, KZ, f)); pa.lerpVectors(P0.p, va, e); m.w = (m.w || 0) + dt; m.s = clamp((m.s || 0) + (kw && k > 1.66 ? dt / 3 : -dt / 0.8)); pa.x += m.s * 2.4 * sin(m.w * 0.42); pa.z += m.s * 2.4 * cos(m.w * 0.42); pa.y += m.s * 0.45 * sin(m.w * 0.31 + 1); cam.up.set(0, 1, 0); cam.position.copy(pa); cam.lookAt(vb); if (e < 1) cam.quaternion.slerpQuaternions(P0.q, cam.quaternion.clone(), e); cam.fov = mix(P0.f, mix(56, 52, f) + 13 * sin(f * PI), e); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    R.fo = m.b ? null : max(8, cam.position.distanceTo(va.set(0, 8, KZ)));   // 幻影还没出来：对焦在湖心，不然整个画面糊糊的
    if (k > 3.35 || m.g > 2.25) due = 0; return dt;
  }
  function move(dt) {
    const q = MOVES[i]; if (ff > 0) { R.mute = true; for (const t9 = performance.now(); ff > 0 && performance.now() - t9 < 80;) { const d = min(0.05, ff); tick(d); ff -= d; mt += d; } R.mute = false; if (ff <= 1e-4) { ff = 0; TL.show(q.m); tp.classList.add('on'); } }
    const wide = q.cut && mt >= q.cut[0]; if (wide && !far && cut) cut(); far = wide ? (far ? 2 : 1) : 0; S.far9 = !!far; if (wide && q.swp && R.BR.sweep) R.BR.sweep(q.swp);
    const c = glide(wide ? q.cut[1] : q.cam, mt), w = clock; look([c[1] + 0.03 * sin(w * 1.1 + 2), c[2] + 0.03 * sin(w * 1.3), c[3] + KZ], [c[4], c[5], c[6] + KZ], c[7], c[8]); if (ff > 0) { t = 0; return 0; }
    if (t > q.at) tp.classList.add('go'); mt += dt * q.v; if (t > q.sec) { if (i + 1 < N || FT) due = i + 1; else if (dead) due = 'bye'; } return dt * q.v;
  }
  function teach(dt) {
    const q = L[i - N], u = ky.querySelector('u'); if (t > 0.12) hw.classList.add('on'); q.run(t, m, dt); const dk = FT.frame(dt); if (!on) return dt; const P = FT.P; tint();
    at.lerp(va.set(P.x, P.y, P.z), 1 - exp(-dt * 7)); NAR = cam.aspect < 1; const [p, l, f, ro] = q.cam(t, at, m); look(p, l, f, ro);
    if (u) { const a = q.ring - t, k = clamp(a / 1.15); u.style.opacity = m.d ? max(0, 1 - (t - m.d) * 3) : a < 1.15 ? 1 : 0; u.style.inset = `${(-(m.d ? 0.4 + (t - m.d) * 5 : 0.35 + 7.0 * k)).toFixed(2)}vh`; } if (q.key === 'post') { const o = ky.firstChild; o.firstChild.style.transform = `scaleX(${(m.bar || 0).toFixed(3)})`; o.classList.toggle('p', (m.bar || 0) >= 1); }
    if (t > q.sec) due = i + 1; return dk;
  }
  // 收：把人还给玩家；幻影留在湖心，慢慢散成光、飞进下一对灯（after）
  const bare = () => { B.classList.remove('denlesson'); B.classList.add('denlessonout'); setTimeout(() => B.classList.remove('denlessonout'), 700); setTimeout(() => { if (!on && R.BR) R.BR.tame = false; }, 1500); };   // 收尾：血条、按钮不要淡出（会闪出来半秒），直接藏
  function end(skip) {
    if (!on) return; on = false; aside(null); fade = kw ? 0 : 1; TL.cut(); say(''); tp.classList.remove('on', 'go'); hw.classList.remove('on'); if (FT) { FT.demo.off(); if (hero && who0 !== null) hero.switchTo(max(0, FT.WHO.findIndex((w) => w.id === who0))); } clean(); R.lair.calm(); R.fo = null; bare(); [me.x, me.z] = [home.x, home.z]; me.y = LAIR.STONE; el.querySelector('.hd').style.opacity = 0;
    m = {}; if (kw) { real(); R.ghost = false; S.force = null; S.still = false; AI.sleep(); EU.uE.value.x = -1; el.classList.remove('on'); done(skip); return; }   // 王还没准备好就跳过：直接收掉，不放幻影
    pose(0, KZ, [0, 60]); S.force = { stay: 1 }; ghost(1); tail = 0; done(skip);
  }
  // ───────── 放过以后：点石灯再放一次 ─────────
  const tag = D.createElement('button'), LA = V(), LB = V(), LP = STAND.map(() => ({ x: 0, y: 0, x1: 0, y1: 0, r: 0, d: 0, on: false })); let lampOn = false, lampGo = null, mx = -1e5, my = -1e5, near0 = -1, hbT = -1e4, hbR = null, tw = 0, th = 0; tag.type = 'button'; tag.id = 'lampTag'; tag.innerHTML = `<i></i><span>${T('點石燈・重播記憶', 'Tap the lamp to replay')}</span>`; B.appendChild(tag);
  tag.addEventListener('pointerdown', (e) => e.stopPropagation()); tag.addEventListener('pointerup', (e) => e.stopPropagation()); tag.addEventListener('click', (e) => { e.stopPropagation(); tag.blur(); if (lampOn && lampGo) lampGo(); }); addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { mx = e.clientX; my = e.clientY; } });
  // 六根灯柱在画面上：从底到灯头的一条线、多粗
  function lampAt() { const c = renderer.domElement.getBoundingClientRect(), f = cam.projectionMatrix.elements[5] * c.height * 0.5; STAND.forEach(([x, z], i) => { const q = LP[i]; LA.set(x, 0.9, z).applyMatrix4(cam.matrixWorldInverse); LB.set(x, 4.9, z).applyMatrix4(cam.matrixWorldInverse); q.d = -LB.z; q.on = LA.z < -0.6 && LB.z < -0.6; if (!q.on) return; LA.applyMatrix4(cam.projectionMatrix); LB.applyMatrix4(cam.projectionMatrix); q.x = c.left + (LA.x * 0.5 + 0.5) * c.width; q.y = c.top + (0.5 - LA.y * 0.5) * c.height; q.x1 = c.left + (LB.x * 0.5 + 0.5) * c.width; q.y1 = c.top + (0.5 - LB.y * 0.5) * c.height; q.r = 0.62 * f / q.d; }); }
  function hit(px, py) { let b = -1, bd = 1e9; LP.forEach((q, i) => { if (!q.on || q.d > 46) return; const ux = q.x1 - q.x, uy = q.y1 - q.y, k = clamp(((px - q.x) * ux + (py - q.y) * uy) / max(1, ux * ux + uy * uy)), d = hypot(px - q.x - ux * k, py - q.y - uy * k); if (d < max(touch ? 26 : 14, q.r + 6) && q.d < bd) { bd = q.d; b = i; } }); return b; }
  function lamp(ok, go) {   // 每格叫一次：ok＝现在能不能点
    lampGo = go; if (!ok || on) { if (lampOn) { lampOn = false; near0 = -1; tag.classList.remove('on', 'hot'); renderer.domElement.style.cursor = ''; } return; }
    lampOn = true; lampAt(); let b = -1, bd = 17.5; const W = innerWidth, H = innerHeight, see = (q) => { if (!q.on) return false; const k = q.y1 < H * 0.17 && q.y > q.y1 ? min(1, (H * 0.17 - q.y1) / (q.y - q.y1)) : 0; q.tx = q.x1 + (q.x - q.x1) * k; q.ty = q.y1 + (q.y - q.y1) * k; return k < 0.72 && q.tx > W * 0.06 && q.tx < W * 0.94 && q.ty < H * 0.80; };   // 灯头在画面上缘外面：沿着柱子往下滑到看得到的地方
    LP.forEach((q, i) => { if (see(q) && q.d < bd) { bd = q.d; b = i; } }); if (near0 >= 0 && b !== near0) { const q = LP[near0]; if (b >= 0 && see(q) && q.d < bd + 1.2) b = near0; } near0 = b;   // 两根差不多近的时候不要跳来跳去
    const hot = !touch && mx > 0 && hit(mx, my) >= 0; tag.classList.toggle('hot', hot); tag.classList.toggle('on', b >= 0); if (b >= 0) { const q = LP[b], n = performance.now(); if (n - hbT > 700) { hbT = n; const e = D.getElementById('heroBar'), r = e && e.getBoundingClientRect(); hbR = r && r.width > 4 ? r : null; tw = tag.offsetWidth; th = tag.offsetHeight; } let ty = max(H * 0.11, q.ty - max(16, q.r * 1.5)); if (hbR && q.tx - tw / 2 < hbR.right + 6 && ty - th < hbR.bottom + 4) ty = hbR.bottom + 10 + th; const tx = Math.max(tw / 2 + 8, Math.min(innerWidth - tw / 2 - 8, q.tx));   /* 窄窄的手机：整条字留在画面里 */ tag.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) translate(-50%, -100%)`; }   /* 左上角是人物头像：会盖到就放到头像下面 */ renderer.domElement.style.cursor = hot ? 'pointer' : '';
  }
  const api = {
    lamp, hit: (x, y) => lampOn && hit(x, y) >= 0, tag,
    get dof() { return on && (i < N || i === N + 4); }, get on() { return on; }, get far() { return on ? far : 0; }, get hold() { return on && ff > 0; } /* 正在快转：画面先不重画 */, get fresh() { return fresh; } /* 换段后的第一格：对焦直接跳过去 */, get tail() { return tail >= 0; }, get armed() { return !!FT; }, get bars() { return on && clock > 1.1 ? 0.085 : 0; }, embers, TL, el, get seg() { return i; }, get t() { return t; }, get clock() { return on ? clock : -1; },   /* 放了几秒（没在放＝-1），skip.js 用 */
    arm(f) { FT = f || null; dead = !f; }, get wait() { return kw; }, set wait(v) { kw = Boolean(v); },   // wait＝王还没准备好（den.js、king_page.js 设）
    atCut(f) { if (on && i >= 0 && i < N) CQ.push(f); else f(); },   // 正在放招：等换镜头那一刻才做（例如把会裂的石头换上去，才不会看到墙上突然多出刀疤）
    // 从现在的镜头接过去；who＝现在是谁（放完换回来）
    start(o = {}) { if (on) return; if (R.BR) R.BR.tame = true; /* 示范重压：整间不倒 */ lamp(false); on = true; rush = false; R.ghost = true; tail = -1; i = -1; t = 0; clock = 0; fade = 0; kr = 1; ex = 0; due = null; kept = fresh = false; haze9(); m = {}; home.x = me.x; home.z = me.z; who0 = whoNow(); P0.p.copy(cam.position); P0.q.copy(cam.quaternion); P0.f = cam.fov; ghost(0); B.classList.add('denlesson'); el.classList.add('on'); el.querySelector('.hd').style.opacity = ''; pips(-1); },
    step(dt) {
      clock += dt; t += dt; if (rush && clock > 0.5) { rush = false; due = 'bye'; } if (due !== null) { turn(); if (!on) return dt; } EU.uK.value.w = clock; EU.uPx.value = renderer.domElement.height * 0.5 * cam.projectionMatrix.elements[5]; TL.step(dt); for (const [n, s] of down) { if (s - dt <= 0) { n.classList.remove('p'); down.delete(n); } else down.set(n, s - dt); }
      const dk = i < 0 ? intro(dt) : i < N ? move(dt) : teach(dt); if (ff <= 0) fade = max(0, fade - dt / 0.38); haze9(); return dk;
    },
    skip() { if (!on) return; if (clock > 0.5) due = 'bye'; else rush = true; },   // 刚开始就按：先记住，半秒一到马上跳（不然那一下会被吃掉）
    // 放完以后每格叫：幻影散掉 → 光飞进第二对灯
    after(dt) {
      if (tail < 0) return; tail += dt; clock += dt; fade = max(0, fade - dt / 0.45); haze9(); EU.uK.value.w = clock; EU.uPx.value = renderer.domElement.height * 0.5 * cam.projectionMatrix.elements[5];
      if (tail > 0.25 && !m.s) { m.s = 1; say(T('牠要醒了', 'It is waking'), T('走到下一對燈', 'Walk to the next pair of lamps')); R.sfx('ghost', 1, [0, 60]); } if (!m.z) ghost(1 - ss(0.30, 1.30, tail)); EU.uE.value.set(min(1.62, max(0, (tail - 0.35) * 1.05)), 1, POST.two, -1);
      if (tail > 1.75 && !m.l) { m.l = 1; for (const s of [-1, 1]) R.star.lamp(s * POST.x, POST.y + 0.7, POST.two, 18, 1.2, 2.4, 4.4, 2.4, 0.12, 0, true); } if (tail > 1.35 && !m.z) { m.z = 1; R.ghost = false; S.force = null; S.still = false; AI.sleep(); real(); } if (tail > 2.9) say(''); if (tail > 3.6) { tail = -1; EU.uE.value.x = -1; el.classList.remove('on'); }
    },
    // 房间收掉（走出去、传送走）：全部归零
    off() { const was = on || tail >= 0; if (on) aside(null); if (on && FT) FT.demo.off(); on = false; while (CQ.length) CQ.shift()(); tail = -1; fade = 0; due = null; haze9(); TL.cut(); say(''); EU.uE.value.x = -1; el.classList.remove('on'); bare(); real(); R.ghost = false; R.fo = null; R.mute = false; if (was) { S.force = null; S.still = false; clean(); AI.sleep(); } },
    // 出场或开打了：字先收掉
    hush() { lamp(false); if (tail < 0) return; tail = -1; say(''); EU.uE.value.x = -1; el.classList.remove('on'); if (!m.z) { R.ghost = false; S.force = null; S.still = false; real(); } },
    draw() { if (on) TL.draw(api.bars); fresh = false; if (on && due !== null) keep(); },   // 这一段的最后一格：画完就留一份
    // 先做好等一下要用的东西（毛笔字的贴图一格做一张）
    async warm(rest) { await TL.ready; for (const q of MOVES) { TL.make(q.m); await rest(1); } try { await D.fonts.load('400 40px F61FightA', T('石燈裡的記憶牠要醒了連擊閃避劍技破勢換人', 'Combo')); } catch { } },
    MOVES, get HOW() { return L; }, go: (k) => go(k), probe: () => ({ on, seg: i, t: +t.toFixed(2), armed: !!FT, tail: +tail.toFixed(2), mode: S.mode }),
  };
  return api;
}
