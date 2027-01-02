// fight.js — 打守層王（2026-12-26）
//   左键／J 连击、右键／空白键 闪避（刚好闪过＝时间慢下来、下一刀 1.8 倍）、E 劍技、R／F 回復結晶、1 2 3 换人（Q＝换下一个）、Shift 冲刺；镜头自动对着王
//   王那边：king.js 的 war（什么时候、哪里会打到人；跌倒、换阶段、倒下）；人的动作 fightpose.js、命中 fighthit.js、剑光火花 bladefx.js、画面上的字 fighthud.js；劍技另外放 fightskill.js（没有那个档一样能打）
//   三个人一起上场（2026-12-27）：你操作一个，另外两个由电脑打（mate）；按 1 2 3＝换成操作那一个，原来那个交给电脑接着打；王每出完一招重新挑一个人盯（hunt）
//   数字（README／boss.md）：三个人都 80 级、血 20,000（层主定的；照共用公式 80 级是 14,927，王打人扣多少血照旧用这个 BASE 算）；王七条、共 420,000；血剩六成、两成半换阶段。时间＝真的秒、位置＝真的米
import { floorFetch, pic } from './files.js';
import * as THREE from 'three';
import { LAIR } from './lair.js';
import { buildFighter } from './fightpose.js';
import { buildBladeFx } from './bladefx.js';
import { buildHud } from './fighthud.js';
import { struck, away, reach } from './fighthit.js';
import { tAt, lag } from './bladeway.js';
import { isHard, setHard } from './hard.js';

const { PI, sin, cos, abs, min, max, hypot, atan2, exp, random } = Math, clamp = (v, a = 0, b = 1) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); }, wrap = (a) => atan2(sin(a), cos(a)), rr = (a, b) => a + (b - a) * random();
const CALM = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;   // 电脑设了「减少动态效果」：镜头不震
export const RULE = { HP: 20000, BASE: 14927, KING: 420000, BARS: 7, HIT: 500, CRIT: 0.14, POTS: 10, HEAL: 0.45, TRIP: 170, HARD: 1.3, HMUL: 1.3, ST: [0.60, 0.25], STH: [0.85, 0.50], WALK: 6.2, RUN: 9.6, SPRINT: 14, DASH: 8.2,
  // 三个人一起打：TEAM 0＝照旧只有一个人；MATE＝电脑队友打王几成、MPOST＝累积跌倒几成、MHIT＝挨打几成、EVADE＝闪得掉几成（普通、困難）、AID＝每个队友自己带几颗水晶（你的 10 颗他们不碰）、REGEN＝离开危险三秒以后每秒回几成血
  TEAM: 1, MATE: 0.34, MPOST: 0.5, MHIT: 0.6, EVADE: [0.80, 0.74], AID: 3, REGEN: 0.012 };
const WHO = [{ id: 'kirito', name: '桐人', en: 'Kirito', glow: [0.55, 1.35, 2.5] }, { id: 'asuna', name: '亞絲娜', en: 'Asuna', glow: [2.2, 1.35, 1.75] }, { id: 'yuuki', name: '有紀', en: 'Yuuki', glow: [1.55, 0.75, 2.7] }];
// 每一招的名字、怎么躲
const TELL = {
  slam: ['雙爪重拍', '往兩旁閃，別站在爪子正下方', 'Twin-Claw Slam', 'Dodge sideways, out from under the claws'], bite: ['衝上來咬', '往側邊閃，咬空後打牠的嘴', 'Lunging Bite', 'Sidestep, then hit the mouth'], gust: ['振翅', '貼近牠的腳，風就吹不到', 'Wing Gust', 'Hug a leg, the wind passes over'], skim: ['飛起掠水', '牠飛直線，往旁邊跑', 'Lake Skim', 'It flies straight: run sideways'],
  trail: ['星塵劃痕', '閃過爪子，再避開炸開的星帶', 'Stardust Scar', 'Dodge the claw, then the bursting trail'], cross: ['雙爪交叉', '閃過星刃，站到十字的空格裡', 'Crossing Talons', 'Dodge the blades, stand in a gap of the cross'], cluster: ['掌中星團', '爪子按住水面就往外跑', 'Palm of Stars', 'Run outward when the claw presses the water'],
  rings: ['星環三踏', '迎著浪閃過去，別往外退', 'Threefold Halo', 'Dodge into the wave, do not back away'], press: ['潮汐重壓', '漩渦收緊前跑遠，炸開那一刻閃避', 'Tidal Crush', 'Run far, dodge as it bursts'], warp: ['星湖挪移', '星空球亮起的地方不能站', 'Mirrorlake Shift', 'Keep away from the glowing orb'], beam: ['星光束', '繞到側面，光會跟著掃過來', 'Astral Ray', 'Circle to its side, the ray sweeps after you'],
};

export async function buildFight({ R, hero, cam, me, lang = 'zh', touch = false, lo = false, snd = null, params = new URLSearchParams(), onLeave = () => {}, step = null }) {
  const EN = lang === 'en', TT = (a, b) => (EN ? b : a), AI = R.AI, S = AI.S, W = AI.war, Z = AI.size, H = W.HURT; let SK = null; try { SK = await import('./fightskill.js'); } catch { }   // 没有劍技那个档：照样能打，只是没有 E
  await hero.ready; const rig0 = hero.rig(); if (!rig0) throw new Error('人物没有站好'); const F = [null, null, null], start0 = WHO.findIndex((w) => w.id === rig0.H.who.id); for (let i = 0; i < 3; i++) { hero.switchTo(i, true); const g = hero.rig(); if (g && g.H && g.H.back && g.H.who.id === WHO[i].id) F[i] = buildFighter(g.H, g.animate); } if (!F.some(Boolean)) throw new Error('三个人的剑都没有载到'); const has = (i) => (F[i] ? i : F.findIndex(Boolean)), lead0 = has(max(0, start0)); hero.switchTo(lead0, true); const rig = hero.rig(), alive = () => F.map((f, i) => !!f && !KO[i]);
  const FX = buildBladeFx({ scene: R.scene, lo });
  const V = () => new THREE.Vector3(), v1 = V(), v2 = V(), v3 = V(), hd = V(), foc = V(), at = V(), old = V(), dir = V();

  // ───────── 状态 ─────────
  //   TEAM[i]＝每个人自己的一份；ME＝你操作的那个；P＝现在正在算的那个（每格轮流指到每个人，算完指回 ME）。血、倒下、劍技等几秒＝三个人共用同一排
  //   水晶：你操作的人用 G.pots；电脑各自带 RULE.AID 颗（AID）。教学（G.demo）只有 SOLO 一个人，换人是原地换
  const V9 = () => new THREE.Vector3(), HP = [RULE.HP, RULE.HP, RULE.HP], KO = [false, false, false], COOL = [0, 0, 0], AID = [0, 0, 0];
  const one = (i) => ({ i, x: 0, z: 0, y: 0, h: PI, vx: 0, vz: 0, vy: 0, act: 'free', t: 0, T: null, n: 0, last: -9, hit: 0, inv: 0, dx: 0, dz: 0, hp: HP, ko: KO, cool: COOL, counter: 0, bonus: 0, sw: 0, dodge: 0, gone: false, foot: 0, safe: 9, see: 1, seen: new Map(), buf: { k: '', t: 0 }, held: false, go: null, run: false, ai: null, old: V9(), at: V9(), h0: PI, ok: null, get pots() { return this.ai ? AID[this.i] : G.pots; }, set pots(v) { if (this.ai) AID[this.i] = v; else G.pots = v; } });
  const TEAM = [0, 1, 2].map(one), SOLO = one(0); let ME = TEAM[lead0], P = ME, CREW = [ME];   // CREW＝现在场上要算的人
  const C = { ca: PI, co: 0, cp: 0, th: 0, d: 6.0, idle: 9, fov: 62, shake: 0, kick: 0, side: 0.5 };
  const G = { on: false, over: '', t: 0, T: 0, hp: RULE.KING, stage: 1, post: 0, need: RULE.TRIP, mode: '', slow: 0, stop: 0, cd: 0, dmg: [0, 0, 0], hits: 0, best: 0, combo: 0, comboT: 0, deaths: 0, last: 0, stun: false, pots: RULE.POTS, prey: null, same: 0, crack: 0, bot: params.has('bot'), log: [] };
  const keys = new Set(), held = { atk: false }, push1 = (k) => { ME.buf.k = k; ME.buf.t = 0.28; if (C.idle < -0.4 && (k === 'atk' || k === 'skill')) C.idle = -0.4; }, hush = () => { keys.clear(); held.atk = false; for (const p of [...TEAM, SOLO]) { p.buf.k = ''; p.held = false; p.go = null; } };

  // ───────── 声音（audio/fight_*.mp3，开打才载）─────────
  const BANK = { swing: 3, hit: 3, crit: 1, dash: 1, perfect: 1, hurt: 2, ko: 1, heal: 1, sw: 1, charge: 1, skill: 1, win: 1, lose: 1, ready: 1 }, WAV = {}; let asked = false;
  const ctx = () => { const s = snd && snd(); return s && s.ctx && s.ctx.state === 'running' ? s : null; };
  function loadWav() { const s = snd && snd(); if (asked || !s || !s.ctx) return; asked = true; for (const n in BANK) for (let i = 0; i < BANK[n]; i++) { const f = BANK[n] > 1 ? n + '_' + i : n; floorFetch(new URL(`./audio/fight_${f}.mp3`, import.meta.url)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).then((b) => s.ctx.decodeAudioData(b)).then((b) => { WAV[f] = b; }).catch(() => { }); } }
  const say = (n, g = 1, rate = 1) => { if (P !== ME) g *= 0.42 * clamp(1.15 - hypot(P.x - ME.x, P.z - ME.z) / 45, 0.12, 1); /* 队友的：小声一点，越远越小 */ const f = BANK[n] > 1 ? n + '_' + Math.floor(random() * BANK[n]) : n; if (api.onSay) api.onSay(f, g, rate); const s = ctx(); if (!s) return; const b = WAV[f]; if (!b) return; const q = s.ctx.createBufferSource(), v = s.ctx.createGain(); q.buffer = b; q.playbackRate.value = rate * rr(0.96, 1.05); v.gain.value = g; q.connect(v); v.connect(s.s); q.start(); };

  // ───────── 画面上的字 ─────────
  const HUD = buildHud({ who: WHO.map((w) => ({ ...w, pic: pic('ui_face_' + w.id) })), lang, touch, onKing: (k, c) => { if (R.bar) R.bar.set(k, c); }, onKey: (k, down) => key(k, down), onEnd: (a) => (a === 'again' ? restart() : leave('menu')), onExit: () => leave('esc') });
  if (!SK) HUD.el.querySelector('.ac [data-k=skill]').style.display = 'none';

  // ───────── 操作 ─────────
  function key(k, down) {
    if (!G.on) return; if (k === 'atk') { held.atk = down; if (down) push1('atk'); } else if (down && (k === 'dash' || k === 'skill' || k === 'heal')) push1(k); else if (down && /^sw/.test(k)) swap(+k[2]); else if (down && k === 'next') { for (const d of [1, 2]) { const i = (ME.i + d) % 3; if (F[i] && !KO[i]) { swap(i); break; } } }   /* Q＝换下一个站着的人 */
  }
  const MAP = { w: 'f', arrowup: 'f', s: 'b', arrowdown: 'b', a: 'l', arrowleft: 'l', d: 'r', arrowright: 'r', shift: 'run' }, typing = (e) => e.target && e.target.closest && e.target.closest('input, select, textarea');
  const kd = (e) => { if (!G.on || e.ctrlKey || e.metaKey || e.altKey || typing(e)) return; const k = e.key.toLowerCase(); if (G.over) { const hd = k.startsWith('arrow') && e.target && e.target.closest && e.target.closest('.hdP'); if (hd) { stopEv(e); setHard(!isHard()); const on = hd.querySelector('[aria-checked=true]'); if (on) on.focus(); return; }   /* 難度开关：方向键切换 */ if (k === 'escape') { stopEv(e); leave('esc'); } else if (k !== 'enter' && k !== 'tab' && k !== ' ') stopEv(e); else e.stopImmediatePropagation(); return; } if (MAP[k]) keys.add(MAP[k]); else if (k === 'j') { if (!e.repeat) key('atk', true); } else if (k === ' ' || k === 'l') { if (!e.repeat) key('dash', true); } else if (k === 'e' || k === 'k') { if (!e.repeat) key('skill', true); } else if (k === 'r' || k === 'f') { if (!e.repeat) key('heal', true); } else if (k === 'q') { if (!e.repeat) key('next', true); } else if (/^[123]$/.test(k)) key('sw' + (k - 1), true); else if (k === 'escape') leave('esc'); stopEv(e); };
  const stopEv = (e) => { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); }, ku = (e) => { const k = e.key.toLowerCase(); if (MAP[k]) keys.delete(MAP[k]); if (k === 'j') key('atk', false); if (G.on) e.stopImmediatePropagation(); };
  // 滑鼠：左键按着＝砍（拖着也会转）、右键＝闪、按住滚轮拖＝只转视角（跟外面走路一样，2026-12-27）
  //   几个键一起按时，浏览器只在第一个键按下时发 pointerdown、全部放开才发 pointerup，中间的变化夹在 pointermove 里（e.button >= 0）→ 两边都要看，按着滚轮才照样能砍、能闪
  let drag = null, mine = false; const btn = (e, v) => { if (e.button === 0) key('atk', v); else if (e.button === 2 && v) key('dash', true); }; const onUI = (e) => e.target && e.target.closest && e.target.closest('#fight button, #fight .jy, #fight .end, #lairMini button, #lairMap, dialog');
  const pd = (e) => { if (!G.on || onUI(e)) return; stopEv(e); if (G.over) return; if (e.pointerType === 'touch') { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; return; } mine = true; btn(e, true); if (e.button < 2) drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; };
  const pm = (e) => {
    if (!G.on) return; const mouse = e.pointerType !== 'touch'; if (mouse && mine && e.button >= 0 && e.button < 3 && !G.over) { btn(e, (e.buttons & [1, 4, 2][e.button]) > 0); if (!(e.buttons & 5)) drag = null; else if (!drag) drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; }
    if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.mid = mouse && (e.buttons & 4) > 0; if (!dx && !dy) return;
    C.co = drag.mid ? wrap(C.co - dx * 0.005) : clamp(C.co - dx * 0.0045, min(-2.4, C.co), max(2.4, C.co)); C.cp = clamp(C.cp - dy * 0.003, -0.35, 0.35); C.idle = drag.mid ? -3 : 0;   // 滚轮：可以转一整圈，放开后停 3 秒（一出招就 0.4 秒）才慢慢转回去看王
  }, pu = (e) => { if (drag && e.pointerId === drag.id) drag = null; if (e.pointerType !== 'touch') { mine = false; key('atk', false); } }, cm = (e) => { if (G.on) e.preventDefault(); }, wh = (e) => { if (!G.on || onUI(e)) return; C.d = clamp(C.d * exp(e.deltaY * 0.0009), 4.6, 11); stopEv(e); }, bl = () => { keys.clear(); held.atk = false; drag = null; mine = false; };
  const EV = [['keydown', kd], ['keyup', ku], ['pointerdown', pd], ['pointermove', pm], ['pointerup', pu], ['pointercancel', pu], ['contextmenu', cm], ['wheel', wh]], bind = (v) => { for (const [n, f] of EV) (v ? addEventListener : removeEventListener)(n, f, { capture: true, passive: false }); (v ? addEventListener : removeEventListener)('blur', bl); };
  // 换人的数字键会先被 hero.js 接走（它比较早登记）：人已经换了，这里跟上；不能换的时候换回来
  const sync = () => { const r = hero.rig(); if (!r || !F[ME.i] || r.H === F[ME.i].H) return; const j = F.findIndex((f) => f && f.H === r.H), i = ME.i; if (j >= 0) swap(j); if (ME.i === i) hero.switchTo(i); };
  const foot = (run) => (P !== ME ? R.step(P.x, P.z, run, false) : step ? step(run) : R.step(P.x, P.z, run));
  const intent = () => { if (P !== ME) return P.go; let x = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0) + HUD.joy.x, y = (keys.has('f') ? 1 : 0) - (keys.has('b') ? 1 : 0) - HUD.joy.y; const L = hypot(x, y); if (L < 0.12) return null; const k = min(1, L) / L; x *= k; y *= k; const a = C.ca + C.co, s = sin(a), c = cos(a); return { x: s * y - c * x, z: c * y + s * x, k: min(1, L) }; };   // 往镜头看的方向走

  // ───────── 场地 ─────────
  const floorAt = (x, z) => R.floorAt(x, z), obs = R.lair.obstacles;
  const block = (x, z) => { for (const L of [obs, R.bodies()]) for (const [a, b, r0] of L) { const r = r0 + 0.35, dx = x - a, dz = z - b; if (abs(dx) > r || abs(dz) > r) continue; const d = hypot(dx, dz); if (d < r && d > 1e-4) { x = a + (dx / d) * r; z = b + (dz / d) * r; } } if (R.BR) for (const [a, b, r0] of R.BR.rocks) { const r = r0 + 0.3, dx = x - a, dz = z - b; if (abs(dx) > r || abs(dz) > r) continue; const d = hypot(dx, dz); if (d < r && d > 1e-4) { const k = min(r - d, 0.12) / d; x += dx * k; z += dz * k; } }   // 掉下来的石头：慢慢推开（冲刺穿得过去）
    const d = hypot(x, z), E = LAIR.EXIT - 0.45, g = LAIR.GATE - 0.4; if (d > E) { if (z > 0 && abs(x) < g + 0.6) { x = clamp(x, -g, g); z = min(z, E); } else { x *= E / d; z *= E / d; } } return [x, z]; };

  // ───────── 打王 ─────────
  // 最近、打得到（离地三米以内）的那一块
  let PT9 = null; const parts = () => PT9 || (PT9 = W.parts()), target = (far = 12, top = 3.2) => { let best = null, bd = far; for (const q of parts()) { if (q.y - q.r > top) continue; const d = hypot(q.x - P.x, q.z - P.z) - q.r - (q.w > 1.4 ? 1.2 : 0); if (d < bd) { bd = d; best = q; } } return best ? { q: best, d: max(0, hypot(best.x - P.x, best.z - P.z) - best.r) } : null; };
  const color = () => (P.act === 'skill' && SK ? SK.SKILL[WHO[P.i].id].glow : P.counter > 0 ? [2.6, 1.9, 0.7] : WHO[P.i].glow);
  function strike(q, c, k, o = {}) {
    if (G.over || !q) return; const crit = random() < RULE.CRIT + (o.crit || 0), open = S.mode === 'stun', cnt = P.counter > 0 ? 1.8 : 1, d = RULE.HIT * (CREW.length > 1 ? 1 : 1.28) * k * q.w * (open ? 1.25 : 1) * cnt * (P.bonus > 0 ? 1.3 : 1) * (P.ai ? RULE.MATE : 1) * (crit ? 1.6 : 1) * rr(0.93, 1.07), mine9 = P === ME, hv = o.heavy || k > 1.6 || crit; if (!(d > 0)) { if (d !== 0) console.warn('打王：伤害算出坏数字', P.act, WHO[P.i].id, JSON.stringify(q)); return; }
    v1.set(q.x, q.y, q.z).sub(c); const L = v1.length() || 1, p = v2.copy(c).addScaledVector(v1, max(0, L - q.r * 0.92) / L); p.y = clamp(p.y, P.y + 0.35, P.y + (o.high || 3.0)); dir.copy(o.dir || v3.set(sin(P.h), 0, cos(P.h)));
    FX.hit(p, dir, color(), hv ? 1.9 : 1); HUD.num({ x: p.x, y: p.y + 0.35, z: p.z }, d, mine9 ? (crit ? 'c' : '') : 'm'); say(crit ? 'crit' : 'hit', hv ? 0.95 : 0.75); if (cnt > 1 && !o.keep) P.counter = 0;
    if (G.demo) { G.stop = max(G.stop, hv ? 0.075 : 0.030); return; } G.hp -= d; G.dmg[P.i] += d; if (mine9) { G.hits++; G.last = d; G.best = max(G.best, d); G.combo++; G.comboT = 2.4; G.stop = max(G.stop, hv ? 0.075 : 0.030); C.shake = max(C.shake, hv ? 0.55 : 0.22); } /* 停一下、镜头震：只有你自己砍中才有 */ if (!open) G.post += (mine9 ? (CREW.length > 1 ? 1 : 1.7) : RULE.MPOST) * (o.post ?? 2.4 * k) * (q.n === '腳' || q.n === '關節' ? 1.25 : 1);
    HUD.king(max(0, G.hp) / RULE.KING); if (G.hp <= 0) { win(); return; }
    turn();
  }
  // 换阶段、跌倒：剑技还没打完就先等着（不然王突然站起来或倒下，后面几剑全落空）
  function turn() {
    if (G.over || ME.act === 'skill') return;
    const f = G.hp / RULE.KING, sq = G.hard ? RULE.STH : RULE.ST, st = f < sq[1] ? 3 : f < sq[0] ? 2 : 1; if (st > G.stage) { G.stage = st; G.post = 0; W.stage(st); if (R.BR) R.BR.fell({ x: S.x * Z, z: S.z * Z, wait: 1.4, must: true }); HUD.big(TT(st > 2 ? '第三階段' : '第二階段', st > 2 ? 'Phase 3' : 'Phase 2'), TT(st > 2 ? '彩翼狂舞' : '花落滿湖', st > 2 ? 'Stained-wing frenzy' : 'Petals over the lake'), 'bad', 2.2); H.length = 0; return; }
    if (G.post >= G.need && S.mode !== 'stun' && S.mode !== 'anger' && S.mode !== 'morph') { G.post = 0; G.need *= 1.16; W.trip(); G.stun = true; }
  }
  // 剑扫过的地方：人前面一团；高的（跳起来的劍技）另外给
  const blade = (r = 1.7, y = 1.15, ahead = 1.25) => v3.set(P.x + sin(P.h) * ahead, P.y + y, P.z + cos(P.h) * ahead);

  // ───────── 人的动作 ─────────
  const go = (a) => { P.act = a; P.t = 0; };
  function attack() { const f = F[P.i], T = f.attack(P.n); P.T = T; P.n++; P.hit = 0; go('atk'); const g = target(9); P.adv = T.adv; if (g) { P.h1 = atan2(g.q.x - P.x, g.q.z - P.z); P.adv = clamp(g.d - 0.75, 0.05, T.adv + 2.0); } else { const m = intent(); P.h1 = m ? atan2(m.x, m.z) : P.h; } FX.cutTrail(P.i); say('swing', 0.5, T.last ? 0.86 : 1); }
  function dash() { const m = intent(), f = F[P.i]; let x, z; if (m) { x = m.x / m.k; z = m.z / m.k; } else { x = -sin(P.h); z = -cos(P.h); } const g = toKing(); if (m) P.h = g.d < 26 ? g.a : atan2(x, z); P.dx = x; P.dz = z; const s = sin(P.h), c = cos(P.h); f.go('dash', { dx: clamp(x * c - z * s, -1, 1), dz: clamp(x * s + z * c, -1, 1), mix: 0.05 }); P.dodge = 0; go('dash'); say('dash', 0.7); if (floorAt(P.x, P.z) < 0) R.step(P.x, P.z, true, P === ME); }
  function heal() { if (P.pots < 1 || P.hp[P.i] >= RULE.HP * 0.995) { say('dash', 0.2, 1.6); return; } P.pots--; F[P.i].go('heal'); go('heal'); P.healed = false; say('heal', 0.8); }
  // 换人：换成操作另一个人（镜头飞过去），原来那个交给电脑接着打；谁都不会不见
  function swap(i, force) {
    if (G.demo && CREW.length < 2) { swap1(i, force); return; }
    if (i === ME.i || !F[i] || KO[i] || G.over || (!force && ME.sw > 0)) return; const was = ME, to = TEAM[i], good = !force && (S.mode === 'stun' || ME.dodge > 0 || G.after > 0); if (CREW.length < 2) { swap1(i, force); return; }
    if (!KO[was.i] && !G.demo) was.ai = brain(was.i); was.buf.k = ''; was.held = false; was.go = null; to.ai = null; to.buf.k = ''; to.held = false; to.go = null; ME = P = to; hero.switchTo(i); ME.sw = 0.35; ME.inv = max(ME.inv, 0.7); ME.n = 0; C.fly = 0.7; if (C.idle >= 0) C.idle = 2;
    const g = WHO[i].glow; FX.ring(P.x, max(0.06, P.y + 0.08), P.z, 2.6, 0.5, g); FX.motes(P.x, P.y, P.z, 0.7, 26, g, 0.7, 2.6); FX.glow(P.x, P.y + 1.1, P.z, 1.5, 0.28, g); say('sw', 0.85); if (good) { P.bonus = 5; HUD.big('Switch!', TT('傷害提高 5 秒', 'Damage up for 5 s'), 'sw', 1.1); }
  }
  // 原地换人（教学、只有一个人载得到的时候）
  function swap1(i, force) { if (i === P.i || !F[i] || P.ko[i] || (!force && (P.sw > 0 || P.act === 'slide' || P.act === 'ko' || P.act === 'skill')) || G.over) return; F[P.i].show(false); const good = !force && (S.mode === 'stun' || P.dodge > 0 || G.after > 0); P.i = i; hero.switchTo(i); F[i].show(true); if (P !== SOLO) { const q = P; P = ME = TEAM[i]; Object.assign(ME, { x: q.x, y: q.y, z: q.z, h: q.h, act: 'free', t: 0 }); q.i = TEAM.indexOf(q); CREW = [ME]; } P.sw = 1.0; P.inv = max(P.inv, 0.7); P.n = 0; go('free'); FX.cutTrail(P.i); const g = WHO[i].glow; FX.ring(P.x, P.y + 0.08, P.z, 2.6, 0.5, g); FX.motes(P.x, P.y, P.z, 0.7, 26, g, 0.7, 2.6); FX.glow(P.x, P.y + 1.1, P.z, 1.5, 0.28, g); say('sw', 0.85); if (good) { P.bonus = 5; HUD.big('Switch!', TT('傷害提高 5 秒', 'Damage up for 5 s'), 'sw', 1.1); } }
  function hurt(q) {
    const k = q.k, i = P.i, [ax, az] = away(q, P), mine9 = P === ME, d = RULE.BASE * k * RULE.HARD * (G.hard ? RULE.HMUL : 1) * (P.ai ? RULE.MHIT : 1) * rr(0.95, 1.05); if (G.over || G.demo) return; P.hp[i] -= d; P.safe = 0; G.log.push([+G.t.toFixed(1), q.m, q.kind, Math.round(d), i]); if (mine9) { HUD.num({ x: P.x, y: P.y + 1.9, z: P.z }, d, 'o'); HUD.hurt(); } v1.set(P.x, P.y + 1.1, P.z); FX.hurt(v1, k > 0.15 ? 2 : 1); say('hurt', k > 0.15 ? 1 : 0.7); if (mine9) { C.shake = max(C.shake, k > 0.15 ? 1.1 : 0.6); G.combo = 0; } P.counter = 0;
    if (P.hp[i] <= 0) { P.hp[i] = 0; ko(); return; }
    if (k >= 0.14 || q.push > 1.2) { P.h = atan2(-ax, -az); const v = 7.5 + 3.5 * min(1.6, q.push); P.vx = ax * v; P.vz = az * v; P.vy = 4.6; P.inv = 1.75; F[i].go('slide', { air: 0.55, mix: 0.06 }); go('slide'); } else { P.vx = ax * 4.5 * q.push; P.vz = az * 4.5 * q.push; P.inv = 0.95; if (P.act !== 'skill') { F[i].go('hurt', { dx: sin(P.h) * az - cos(P.h) * ax > 0 ? 1 : -1, mix: 0.04 }); go('hurt'); } }
  }
  function ko() { const i = P.i; P.ko[i] = true; G.deaths++; F[i].go('down', { mix: 0.12 }); go('ko'); P.vx = P.vz = 0; P.inv = 9; say('ko', 0.9); HUD.big(TT('倒下了', 'Down'), TT(WHO[i].name, WHO[i].en), 'bad', 1.4); }

  // 离王多远、在哪个方向
  const toKing = () => { const x = S.x * Z - P.x, z = S.z * Z - P.z; return { a: atan2(x, z), d: hypot(x, z) }; };
  function body(dt) {
    const f = F[P.i]; P.t += dt; P.inv = max(0, P.inv - dt); P.sw = max(0, P.sw - dt); P.counter = max(0, P.counter - dt); P.bonus = max(0, P.bonus - dt); P.dodge = max(0, P.dodge - dt); P.safe += dt; const buf = P.buf, hold9 = P === ME ? held.atk : P.held; if (buf.t > 0) buf.t -= dt; else buf.k = ''; COOL[P.i] = max(0, COOL[P.i] - dt); if (P.ai && !KO[P.i] && P.safe > 3) HP[P.i] = min(RULE.HP, HP[P.i] + RULE.HP * RULE.REGEN * dt);
    const m = G.over ? null : intent(), can = P.act === 'free' || (P.act === 'atk' && P.t >= P.T.can) || (P.act === 'dash' && P.t > 0.40) || (P.act === 'heal' && P.t > 0.5) || (P.act === 'hurt' && P.t > 0.22), early = can || (P.act === 'atk' && P.t < P.T.a * 0.7) || (P.act === 'atk' && P.t > P.T.b); if (hold9 && !buf.k && P.act !== 'skill') buf.k = 'atk', buf.t = 0.05;
    if (buf.k && !G.over && P.act !== 'ko' && P.act !== 'slide') {
      if (buf.k === 'dash' && (early || P.act === 'hurt')) { buf.k = ''; dash(); } else if (buf.k === 'skill' && can) { buf.k = ''; if (SK && P.cool[P.i] <= 0) skill(); else say('dash', 0.2, 1.6); } else if (buf.k === 'heal' && can) { buf.k = ''; heal(); } else if (buf.k === 'atk' && can) { buf.k = ''; if (P.act === 'free' && G.t - P.last > 0.45) P.n = 0; attack(); }
    }
    let vx = 0, vz = 0, turn = 10, face = null; const t = P.t;
    if (P.act === 'free') { if (m) { const v = ((P === ME ? keys.has('run') || G.bot === 2 : P.run) ? RULE.SPRINT : RULE.RUN) * m.k; vx = m.x / m.k * v; vz = m.z / m.k * v; face = atan2(m.x, m.z); turn = 13; } else { const g = toKing(); if (g.d < 45) face = g.a; turn = 7; } const e = 1 - exp(-dt * 14); P.vx += (vx - P.vx) * e; P.vz += (vz - P.vz) * e; }
    else if (P.act === 'atk') { const T = P.T, s0 = ss(T.a * 0.5, T.b, t - dt), s1 = ss(T.a * 0.5, T.b, t), v = ((s1 - s0) * P.adv) / max(dt, 1e-4); face = P.h1; turn = t < T.a ? 22 : 4; P.vx = sin(P.h) * v; P.vz = cos(P.h) * v; if (t >= T.hit[0] && t - dt <= T.hit[1] && !P.hit) { const c = blade(), q = reach(parts(), c, 1.75); if (q) { P.hit = 1; strike(q, c.clone(), T.k, { heavy: T.last, dir: f.U.clone().applyAxisAngle(up, P.h) }); } } P.last = G.t; if (t >= T.e) go('free'); }
    else if (P.act === 'dash') { const T = 0.46, s0 = 1 - (1 - clamp((t - dt) / T)) ** 2.6, s1 = 1 - (1 - clamp(t / T)) ** 2.6, v = ((s1 - s0) * RULE.DASH) / max(dt, 1e-4); P.vx = P.dx * v; P.vz = P.dz * v; if (t >= 0.54) go('free'); }
    else if (P.act === 'hurt') { const e = exp(-dt * 7); P.vx *= e; P.vz *= e; if (t >= 0.38) go('free'); }
    else if (P.act === 'slide') { const air = P.y > floorAt(P.x, P.z) + 0.02 || P.vy > 0, e = exp(-dt * (air ? 0.4 : 5.5)); P.vx *= e; P.vz *= e; if (t >= 1.22) go('free'); }
    else if (P.act === 'heal') { P.vx *= exp(-dt * 9); P.vz *= exp(-dt * 9); if (!P.healed && t > 0.30) { P.healed = true; const v = min(RULE.HP - P.hp[P.i], RULE.HP * RULE.HEAL); P.hp[P.i] += v; if (P === ME) HUD.num({ x: P.x, y: P.y + 2, z: P.z }, v, 'h'); FX.motes(P.x, P.y, P.z, 0.8, 34, [0.4, 2.4, 0.9], 1.0, 2.0); FX.ring(P.x, P.y + 0.08, P.z, 1.8, 0.6, [0.4, 2.2, 0.9]); } if (t >= 0.70) go('free'); }
    else if (P.act === 'skill') { SK.move(ctxS, t, dt); if (t >= P.K.end) go('free'); }
    else if (P.act === 'ko') { P.vx = P.vz = 0; if (t > 1.15 && !P.gone) { P.gone = true; FX.shatter(P.x, P.y, P.z, 0.38, 1.6, 70, [0.5, 1.5, 2.6], 0.10); FX.glow(P.x, P.y + 0.9, P.z, 1.6, 0.35, [0.8, 1.8, 3.0]); } if (t > 2.0 && P === ME) { const n = [1, 2].map((k) => (P.i + k) % 3).find((i) => alive()[i]); if (n === undefined) { if (!G.over) lose(); } else if (CREW.length > 1) { swap(n, true); P.inv = max(P.inv, 1.2); return; } else { P.gone = false; P.inv = 1.6; P.sw = 0; swap(n, true); go('free'); P.inv = 1.8; } } }
    // 移动：一步最多 0.3 米地走，才不会穿过柱子
    { const L = hypot(P.vx, P.vz) * dt, n = max(1, Math.ceil(L / 0.3)); for (let i = 0; i < n; i++) [P.x, P.z] = block(P.x + (P.vx * dt) / n, P.z + (P.vz * dt) / n); }
    const fl = floorAt(P.x, P.z), fy = fl > 0 ? fl : -0.12; if (P.act !== 'skill' || !P.K.fly) { if (P.vy || P.y > fy + 0.3) { P.vy -= 15 * dt; P.y += P.vy * dt; if (P.y <= fy) { if (P.vy < -2) { R.step(P.x, P.z, true, P === ME); if (fl < 0) R.lair.ripple(P.x, P.z, 0.7); } P.y = fy; P.vy = 0; } } else P.y += (fy - P.y) * (1 - exp(-dt * 16)); }
    if (Number.isFinite(P.x + P.y + P.z)) { P.ok = [P.x, P.y, P.z]; } else { console.warn('打王：人物的位置变成坏数字了', P.act, WHO[P.i].id, P.x, P.y, P.z); [P.x, P.y, P.z] = P.ok || [LAIR.SPAWN[0], LAIR.STONE, LAIR.SPAWN[1] - 6]; P.vx = P.vy = P.vz = 0; }   // 坏一次就永远坏下去（人会整个不见），所以马上救回来
    if (face !== null) P.h = wrap(P.h + wrap(face - P.h) * (1 - exp(-dt * turn)));
    // 脚踩在水里
    const v = hypot(P.vx, P.vz); if (P.act === 'free' && v > 1) { P.foot += v * dt; if (P.foot > (v > 11 ? 2.6 : 1.9)) { P.foot = 0; foot(v > 8); } }
  }
  const up = new THREE.Vector3(0, 1, 0);
  // 給劍技用的一包东西
  const ctxS = { get P() { return P; }, G, S, FX, R, strike, reach: (c, r) => reach(parts(), c, r), target, block, floorAt, say, get f() { return F[P.i]; }, shake: (k) => { if (P === ME) C.shake = max(C.shake, k); }, zoom: (k) => { if (P === ME) C.kick = k; }, slow: (s) => { if (P === ME) G.slow = max(G.slow, s); }, V: v3 };
  function skill() { const id = WHO[P.i].id, K = SK.SKILL[id]; P.K = K; P.cool[P.i] = K.cool; go('skill'); FX.cutTrail(P.i); const g = target(K.reach || 16, K.top || 3.2) || { q: { x: S.x * Z, y: 1.5, z: S.z * Z, r: 1, w: 0 }, d: toKing().d }; P.h1 = atan2(g.q.x - P.x, g.q.z - P.z); P.aim = g.q; P.gap = g.d; SK.begin(ctxS); say('charge', 0.8); if (P === ME) HUD.skill(TT(K.name, K.en), TT(K.en, K.name), K.glow, K.end + 0.3); }

  // ───────── 王打人 ─────────
  function danger(dt) {
    for (let i = H.length - 1; i >= 0; i--) { const q = H[i]; q.t += dt; if (q.t > q.dur) { H.splice(i, 1); continue; }
      if (!q.w0) { q.w0 = 1; if (q.t < -0.30 && (q.kind === 'ball' || q.kind === 'col') && hypot(q.x - ME.x, q.z - ME.z) < 22) { const r = q.kind === 'col' ? q.r : Math.sqrt(max(0, q.r * q.r - max(0, q.y - 1.2) ** 2)); if (r > 0.7) FX.warn(q.x, q.z, r + 0.2, -q.t, max(0.05, floorAt(q.x, q.z) + 0.04)); } } }
    for (const p of CREW) { P = p; hits(dt); } P = ME;
  }
  function hits(dt) {
    for (let i = H.length - 1; i >= 0; i--) { const q = H[i]; if (G.over || P.act === 'ko') return; if (!q || !struck(q, P, dt, floorAt(P.x, P.z) > 0.2)) continue; const [ax, az] = q.kind === 'wind' ? away(q, P) : [0, 0];
      if (q.kind === 'wind') { if (P.act !== 'dash' && P.act !== 'skill') { P.x += ax * 9 * q.push * dt; P.z += az * 9 * q.push * dt; [P.x, P.z] = block(P.x, P.z); } if (!q.k) continue; }
      const id = q.m + q.n + (q.kind === 'ball' || q.kind === 'col' ? 'b' : q.kind); if (P.act === 'dash' && P.t > 0.02 && P.t < 0.42) { if (P.seen.get(id) !== 1 && P.dodge <= 0) { P.seen.set(id, 1); P.dodge = 1.2; P.counter = 2.2; P.cool[P.i] = max(0, P.cool[P.i] - 2.5); FX.ring(P.x, P.y + 0.1, P.z, 3.2, 0.5, [0.6, 1.8, 3.0]); FX.motes(P.x, P.y, P.z, 0.8, P === ME ? 24 : 10, [0.6, 1.7, 2.9], 0.7, 2.4); say('perfect', 0.9); if (P === ME) { G.slow = max(G.slow, 0.42); G.post += 7; HUD.big(TT('完美閃避', 'Perfect Dodge'), TT('下一刀傷害 1.8 倍', 'Your next hit deals 1.8x damage'), 'sw', 0.9); if (R.sfx) R.sfx('muffle', 0.46); } } continue; }   /* 慢动作、大字：只有你自己闪过才有 */
      if (P.inv > 0 || (P.act === 'skill' && P.K.safe && P.t > P.K.safe[0] && P.t < P.K.safe[1])) continue; hurt(q); }
    if (P.seen.size > 40) P.seen.clear();
  }

  // ───────── 王盯上谁 ─────────
  //   每出完一招重挑一次：正前方的、近的多一点，你也多一点；刚被盯过的少一点，不会连着三次都是同一个
  const PREY = { x: 0, y: 0, z: 0 };
  function hunt(again) {
    if (CREW.length < 2 || G.demo) { G.prey = null; R.prey = null; return; } let g = G.prey; if (again || !g || KO[g.i]) {
      let sum = 0; const L = []; for (const p of CREW) { if (KO[p.i]) continue; const a = abs(wrap(atan2(p.x - S.x * Z, p.z - S.z * Z) - S.yaw)), d = hypot(p.x - S.x * Z, p.z - S.z * Z), w = (p === ME ? 1.35 : 1) * (1.5 - a / PI) * (p === g ? (G.same > 1 ? 0 : 0.6) : 1) / (1 + max(0, d - 22) / 30); L.push([w, p]); sum += w; }
      if (!L.length) return; let k = random() * sum, t = L[L.length - 1][1]; for (const [w, p] of L) { k -= w; if (k <= 0) { t = p; break; } } G.same = t === g ? G.same + 1 : 1; G.prey = g = t; }
    PREY.x = g.x; PREY.y = g.y; PREY.z = g.z; R.prey = PREY;
  }

  // ───────── 电脑队友 ─────────
  //   一大片的招式先跑开：[王这一招的第几秒开始, 到第几秒, 中心在王前面几米, 要离中心几米]（秒数照编舞谱 kingdance.js 的 SCORE、范围照 kingstar.js 登记的那几颗球）
  const AWAY = { press: [[1.72, 4.90, 16, 42]], rings: [[0.25, 1.62, 0, 17]], cluster: [[0.70, 2.70, 25.7, 22]], warp: [[0.25, 1.40, 13.2, 25], [1.90, 3.20, 13.2, 25]] };
  const fleeTo = (cx, cz) => { let best = null, top = -1; const a0 = atan2(P.x - cx, P.z - cz); for (const da of [0, 0.6, -0.6, 1.2, -1.2]) { const x = sin(a0 + da), z = cos(a0 + da), [bx, bz] = block(P.x + x * 8, P.z + z * 8), d = hypot(bx - cx, bz - cz) - 3 * hypot(bx - P.x - x * 8, bz - P.z - z * 8); if (d > top || !best) { top = d; best = { x, z, k: 1 }; } } return best; };
  //   ① 快被打到就闪（每一下只决定一次，不是每次都闪得掉）② 血少先退开、喝自己的水晶 ③ 挑一只没人打的脚，三个人站不同边 ④ 劍技好了就放 ⑤ 不挡在镜头和你中间
  const brain = (i) => ({ i, re: 0, k: -1, seen: new WeakMap(), sk: rr(0.8, 3.0), rest: rr(0, 0.4), side: i & 1 ? 1 : -1, back: false, turn: rr(2, 5), mv: -1, see: true, late: 0 });
  const evade = (q) => {   // 往哪边闪：试八个方向，挑离那一下最远、又不会撞墙的
    let best = null, top = -1e9; const cx = q.kind === 'beam' ? q.a[0] : q.x, cz = q.kind === 'beam' ? q.a[2] : q.z;
    for (let k = 0; k < 8; k++) { const a = k * PI / 4 + rr(-0.2, 0.2), x = sin(a), z = cos(a), [bx, bz] = block(P.x + x * 7, P.z + z * 7); let v = rr(0, 1.5) - 2 * hypot(bx - P.x - x * 7, bz - P.z - z * 7); if (q.kind === 'ring') v -= hypot(bx - cx, bz - cz) * 0.25; else if (q.kind === 'blade') v += min(9, abs((bx - q.x) * cos(q.yaw) - (bz - q.z) * sin(q.yaw))) * 0.5; else v += min(16, hypot(bx - cx, bz - cz)) * 0.5; if (v > top) { top = v; best = { x, z, k: 1 }; } } return best; };   // 大浪：迎着它闪过去
  function pickPart(a) {   // 打哪里：近的、没人在打的；跌倒了大家都去打头
    const L = parts(), down = S.mode === 'stun'; let top = -1e9; a.k = -1; for (let k = 0; k < L.length; k++) { const q = L[k]; if (q.y - q.r > 3.2) continue; let v = -hypot(q.x - P.x, q.z - P.z) + q.w * (down ? 22 : 3); for (const o of CREW) if (o !== P && !KO[o.i] && hypot(q.x - o.x, q.z - o.z) < q.r + (down ? 1.6 : 4.5)) v -= down ? 3 : 11; if (v > top) { top = v; a.k = k; } } a.len = L.length; }
  function mate(dt) {
    const a = P.ai, i = P.i, hp = HP[i] / RULE.HP; P.go = null; P.held = false; P.run = false; if (G.over || P.act === 'ko' || P.act === 'slide') return;
    let thr = 9, who = null; for (const q of H) { const u = soon(q); if (u < thr) { thr = u; who = q; } }
    if (who && thr < 0.30 && P.inv <= 0 && P.act !== 'dash') { let r = a.seen.get(who); if (r === undefined) { r = random() < RULE.EVADE[G.hard ? 1 : 0] ? rr(0.07, 0.24) : -1; a.seen.set(who, r); } if (thr <= r) { P.go = evade(who); P.buf.k = 'dash'; P.buf.t = 0.2; return; } }
    const g = toKing(), free = P.act === 'free', to = (x, z, k = 1) => { const l = hypot(x, z) || 1; P.go = { x: x / l * k, z: z / l * k, k }; };
    { const L = AWAY[S.mode]; if (L) for (const [t0, t1, c0, r0] of L) { if (S.t < t0 || S.t > t1) continue; if (a.mv !== S.n + t0) { a.mv = S.n + t0; a.see = random() < RULE.EVADE[G.hard ? 1 : 0] + 0.08; a.late = rr(0.04, 0.38); } if (!a.see || S.t < t0 + a.late) break;
      const cx = S.x * Z + sin(S.yaw) * c0, cz = S.z * Z + cos(S.yaw) * c0, d = hypot(P.x - cx, P.z - cz); if (d > r0 + 1) return; P.go = fleeTo(cx, cz); P.run = true; if (r0 - d > 10 && P.act !== 'dash' && P.act !== 'skill') { P.buf.k = 'dash'; P.buf.t = 0.2; } return; } }   /* 看到漩渦、星空球就先跑，不等牠砸下來（偶尔会反应不过来） */
    if (hp < 0.36) a.back = true; else if (hp > 0.58) a.back = false;
    if (a.back && S.mode !== 'stun') {   // 退开：离王 24 米以外，绕着走；有水晶就喝
      const x = -sin(g.a), z = -cos(g.a); if (g.d < 24) { const c = hypot(P.x, P.z) > 96 ? 0.2 : 1; to(x * c + z * a.side * 0.6, z * c - x * a.side * 0.6); P.run = true; } else { to(z * a.side, -x * a.side, 0.45); if (AID[i] > 0 && thr > 1.0 && free) { P.buf.k = 'heal'; P.buf.t = 0.2; } } }
    else {
      a.re -= dt; if (a.re < 0 || a.len !== parts().length) { a.re = rr(0.35, 0.65); pickPart(a); } const q = a.k >= 0 ? parts()[a.k] : null;
      if (!q) { a.turn -= dt; if (a.turn < 0) { a.turn = rr(2, 5); a.side = -a.side; } const x = sin(g.a), z = cos(g.a), f = g.d > 19 ? 1 : g.d < 10 ? -1 : 0; to(x * f + z * a.side * 0.7, z * f - x * a.side * 0.7, f ? 1 : 0.45); P.run = g.d > 32; }   // 王在天上：在旁边绕，等牠下来
      else { const dx = q.x - P.x, dz = q.z - P.z, l = hypot(dx, dz) || 1, d = l - q.r; if (d > 1.4) { to(dx, dz); P.run = d > 9; }
        a.sk -= dt; if (SK && COOL[i] <= 0 && a.sk < 0 && free && thr > 0.7 && d < (i === 0 ? 11 : i === 1 ? 12 : 2.6)) { a.sk = rr(0.5, 2.5); P.buf.k = 'skill'; P.buf.t = 0.2; return; }
        a.rest -= dt; if (d < 2.4 && a.rest < 0) { P.held = true; if (P.act === 'atk' && P.T.last && P.t > P.T.b) a.rest = rr(0.25, 0.9); } } }
    // 别挡在镜头和你中间
    if (free) { const c = cam.position, bx = ME.x - c.x, bz = ME.z - c.z, l = hypot(bx, bz) || 1, u = ((P.x - c.x) * bx + (P.z - c.z) * bz) / (l * l), w = ((P.x - c.x) * bz - (P.z - c.z) * bx) / l; if (u > -0.2 && u < 1.3 && abs(w) < 1.0) { const e = w < 0 ? -1 : 1; to(bz * e, -bx * e); } }
  }
  // 彼此不叠在一起（只推电脑，不推你）；站到镜头前面的淡掉
  function apart(dt) { for (const p of CREW) { if (!p.ai || KO[p.i]) continue; for (const o of CREW) { if (o === p || KO[o.i]) continue; const x = p.x - o.x, z = p.z - o.z, d = hypot(x, z); if (d < 0.95 && d > 1e-3) { const k = (0.95 - d) * (o.ai ? 0.5 : 1) / d; [p.x, p.z] = block(p.x + x * k, p.z + z * k); } } const c = cam.position, bx = ME.x - c.x, bz = ME.z - c.z, l = hypot(bx, bz) || 1, u = ((p.x - c.x) * bx + (p.z - c.z) * bz) / (l * l), w = abs(((p.x - c.x) * bz - (p.z - c.z) * bx) / l), want = (u > 0 && u < 0.96 && w < 0.75) || hypot(p.x - c.x, p.z - c.z) < 1.4 ? 0.22 : 1; p.see += (want - p.see) * (1 - exp(-dt * 9)); } }

  // ───────── 镜头 ─────────
  function camera(dt) {
    AI.K.bone('頭').getWorldPosition(hd); const g = toKing(), kx = S.x * Z, kz = S.z * Z; v1.set(mix(kx, hd.x, 0.55), hd.y, mix(kz, hd.z, 0.55)); if (!AI.K.root.visible) v1.set(kx, 6, kz); foc.lerp(v1, 1 - exp(-dt * 6));
    C.idle = drag && drag.mid ? -3 : C.idle < 0 && C.idle + dt >= 0 ? 1.2 : C.idle + dt; if (C.idle > 1.1) { C.co *= exp(-dt * 2.6); C.cp *= exp(-dt * 2.6); } const w = ss(3.0, 9, g.d), want = atan2(foc.x - P.x, foc.z - P.z); if (C.idle >= 0) C.ca = wrap(C.ca + wrap(want - C.ca) * (1 - exp(-dt * (P.act === 'skill' ? 2.2 : 4.2) * w)));   /* 滚轮转开的时候不跟着王转 */
    const e1 = atan2(foc.y - 2, max(5, hypot(foc.x - P.x, foc.z - P.z))), th = clamp(e1 * 0.42 - 0.12, -0.15, 0.15); C.th += (th - C.th) * (1 - exp(-dt * 3.4)); const T = clamp(C.th + C.cp, -0.5, 0.55), a = C.ca + C.co, s = sin(a), c = cos(a);
    C.fly = max(0, (C.fly || 0) - dt); at.lerp(v1.set(P.x, P.y, P.z), 1 - exp(-dt * (C.fly > 0 ? 7.5 : P.act === 'dash' || P.act === 'skill' ? 9 : 16))); const run = P.act === 'free' && hypot(P.vx, P.vz) > 11 ? 1 : 0; let D = C.d + 0.8 * run + (C.kick > 0 ? 0 : 0); const yy = () => max(1.60, 2.40 - D * sin(T) * 0.55), fl = max(0, floorAt(at.x, at.z));
    // 镜头不能钻进墙、柱子：从人往后一段一段退，碰到就停
    let ok = 1.2; for (let d = 1.2; d <= D; d += 0.4) { if (!R.inside(at.x - s * d - c * C.side, at.z - c * d + s * C.side, 0.35)) break; ok = d; } G.cd += (ok < G.cd ? -min(G.cd - ok, 22 * dt) : (ok - G.cd) * (1 - exp(-dt * 4))); D = clamp(G.cd, 1.2, C.d + 1);
    cam.position.set(at.x - s * D - c * C.side, max(at.y, fl * 0.4) + yy(), at.z - c * D + s * C.side); const ct = cos(T); v2.set(cam.position.x + s * ct * 10, cam.position.y + sin(T) * 10, cam.position.z + c * ct * 10); cam.up.set(0, 1, 0); cam.lookAt(v2);
    C.fov += (62 + 5 * run + (S.mode === 'stun' ? -3 : 0) - C.kick - C.fov) * (1 - exp(-dt * 6)); C.kick *= exp(-dt * 4); cam.fov = C.fov; C.shake *= exp(-dt * 7.5); if (C.shake > 0.01 && !CALM) { const k = C.shake * 0.085, q = G.T * 1; cam.position.x += k * sin(q * 71); cam.position.y += k * sin(q * 83 + 1); cam.rotateZ(k * 0.10 * sin(q * 59)); } cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }

  // ───────── 自动打（检查、录影用）─────────
  const soon = (q) => { if (q.kind === 'wind' && !q.k) return 9; if (q.t < 0) { const o = q.t; q.t = 0.001; const h = struck(q, P, 0.02, false); q.t = o; return h ? -o : 9; } if (q.kind === 'blade') { const u = (P.x - q.x) * sin(q.yaw) + (P.z - q.z) * cos(q.yaw), l = ((P.x - q.x) * cos(q.yaw) - (P.z - q.z) * sin(q.yaw)) / max(0.3, abs(cos(q.roll))), t1 = u > 0 ? tAt(q, u + lag(q, l, tAt(q, u))) : -9, t = t1 - q.t; return t > 0 && t < 0.6 && struck({ ...q, t: t1, dur: 9 }, P, 0.03, false) ? t : 9; } if (q.kind === 'ring') { const t = (hypot(P.x - q.x, P.z - q.z) - q.r) / q.v - q.t; return t > 0 ? t : 9; } return struck(q, P, 0.02, false) ? 0 : 9; };
  let botT = 0; function bot(dt) {
    keys.clear(); held.atk = false; if (G.over || P.act === 'ko') return; botT -= dt; const thr = H.reduce((m, q) => min(m, soon(q)), 9), g = target(60), k = toKing(); if (thr < 0.20 && P.act !== 'dash' && P.inv <= 0 && random() < (G.bot === 3 ? 0 : 0.86)) { const side = random() < 0.5 ? 'l' : 'r'; keys.add(side); P.buf.k = 'dash'; P.buf.t = 0.2; return; }
    if (P.hp[P.i] < RULE.HP * 0.38 && P.pots > 0 && thr > 1 && P.act === 'free') { push1('heal'); return; } if (P.hp[P.i] < RULE.HP * 0.30 && botT < 0) { const n = [0, 1, 2].filter((i) => i !== P.i && !P.ko[i] && P.hp[i] > RULE.HP * 0.6)[0]; botT = 1; if (n !== undefined) { swap(n); return; } }
    if (!g) return; const goal = S.mode === 'stun' ? target(60) : g; if (goal.d > 1.6) { const a = wrap(atan2(goal.q.x - P.x, goal.q.z - P.z) - C.ca - C.co); if (cos(a) > 0.38) keys.add('f'); if (cos(a) < -0.38) keys.add('b'); if (sin(a) > 0.38) keys.add('l'); if (sin(a) < -0.38) keys.add('r'); if (goal.d > 10) keys.add('run'); }
    if (SK && P.cool[P.i] <= 0 && goal.d < (P.i === 0 ? 11 : P.i === 1 ? 12 : 2.4) && P.act === 'free') { push1('skill'); return; } if (goal.d < 2.6) held.atk = true;
  }

  // ───────── 开始、结束 ─────────
  function win() { if (G.over) return; G.over = 'win'; G.hp = 0; G.T0 = 0; HUD.king(0); HUD.posture(0); HUD.move(''); H.length = 0; W.kill(); G.slow = 1.3; if (R.sfx) R.sfx('muffle', 1.0); if (R.tune) R.tune(''); G.crack = 0; hush(); if (KO[ME.i]) { const n = CREW.find((p) => !KO[p.i]); if (n) { G.over = ''; swap(n.i, true); G.over = 'win'; } }   /* 你刚倒下、队友打赢：先换到还站着的人 */ const q9 = P; for (const p of CREW) { P = p; if (P.act !== 'skill' && P.act !== 'ko') go('free'); } P = q9; }
  function lose() { G.over = 'lose'; G.T0 = 0; say('lose', 0.9); if (R.tune) R.tune('lose'); HUD.move(''); HUD.big(TT('全滅', 'Party Wiped'), '', 'bad', 1.6); hush(); }
  function result(w) { HUD.end({ win: w, hard: G.hard, left: w ? 0 : G.hp / RULE.KING, time: G.t, best: G.best, falls: G.deaths, dmg: [...G.dmg], ko: P.ko.map(Boolean) }); }
  function after(dt) {
    G.T0 += dt; const t = G.T0; if (G.over === 'win') { if (S.crack && !G.crack) { G.crack = 1; const x = S.x * Z, z = S.z * Z; FX.shatter(x, 0.2, z, 9, 11, lo ? 120 : 300, [0.7, 1.7, 3.0], 0.55); FX.shatter(x + sin(S.yaw) * 8, 0.2, z + cos(S.yaw) * 8, 5, 8, lo ? 50 : 120, [1.6, 1.0, 2.9], 0.42); FX.glow(x, 5, z, 12, 0.7, [0.30, 0.52, 0.90]); FX.motes(x, 0.2, z, 9, 90, [0.5, 1.3, 2.4], 1.6, 5); FX.fling(x, 0.3, z, S.yaw); } if (S.crack && !G.T1) G.T1 = t; if (!G.said && ((t > 5.6 && G.T1 && t > G.T1 + 1.0) || t > 14)) { G.said = t; HUD.big('CONGRATULATIONS!!', TT('守層王已擊破', 'Floor boss defeated'), '', 3.6); say('win', 0.9); if (R.tune) R.tune('win'); for (const p of CREW) if (p.act === 'free' && !KO[p.i]) F[p.i].go('win', { mix: 0.3 }); } if (G.said && t > G.said + 3.6 && !G.shown) { G.shown = 1; result(true); } } else if (t > 1.9 && !G.shown) { G.shown = 1; result(false); }
  }
  function reset() {
    if (R.tune) R.tune(null);   // 音乐回去照房间自己决定
    for (let i = 0; i < 3; i++) { HP[i] = RULE.HP; KO[i] = !F[i]; COOL[i] = 0; AID[i] = RULE.AID; }
    for (const p of [...TEAM, SOLO]) { Object.assign(p, { act: 'free', t: 0, T: null, n: 0, last: -9, inv: 1.2, vx: 0, vz: 0, vy: 0, counter: 0, bonus: 0, sw: 0, dodge: 0, gone: false, foot: 0, safe: 9, see: 1, run: false, ai: null }); p.seen.clear(); } hush(); CREW = [ME]; G.prey = null; R.prey = null; C.fly = 0;
    Object.assign(G, { over: '', t: 0, hp: RULE.KING, stage: 1, post: 0, need: RULE.TRIP, mode: '', slow: 0, stop: 0, dmg: [0, 0, 0], hits: 0, best: 0, combo: 0, deaths: 0, crack: 0, said: 0, T1: 0, shown: 0, stun: false, after: 0, same: 0, pots: RULE.POTS, log: [] }); H.length = 0; HUD.end(null); HUD.king(1); FX.clear();
  }
  // 另外两个人站到你左右两边、稍微后面一点（撞到东西就往里收），交给电脑
  function crew() {
    CREW = [ME]; if (G.demo || !RULE.TEAM) { rig.team(false); return; } let e = 1; const c = cos(ME.h), q = sin(ME.h);
    for (const p of TEAM) { if (p === ME || !F[p.i]) continue; [p.x, p.z] = block(ME.x + c * 3.6 * e - q * 1.3, ME.z - q * 3.6 * e - c * 1.3); const fl = floorAt(p.x, p.z); p.y = fl > 0 ? fl : -0.12; p.h = ME.h; p.ai = brain(p.i); p.ok = [p.x, p.y, p.z]; e = -e; F[p.i].show(true); CREW.push(p); const g = WHO[p.i].glow; FX.ring(p.x, max(0.06, p.y + 0.08), p.z, 2.4, 0.6, g); FX.motes(p.x, p.y, p.z, 0.6, 30, g, 0.9, 3.0); FX.glow(p.x, p.y + 1.0, p.z, 1.6, 0.35, g); }   /* 队友在一圈光里出现 */
    rig.team(CREW.length > 1); hunt(true);
  }
  const tidy = () => { if (R.BR) R.BR.clear(); if (R.C2) R.C2.off(); R.lair.calm(); };   // 场地全部复原：柱子、裂缝、立着的水柱、雾
  const hail = () => { HUD.hard(G.hard); HUD.big(TT('開戰', 'Fight'), TT('漣漪蜻王', 'Ripplewing, the Lake Strider') + (G.hard ? TT('・困難', ' (Hard)') : ''), G.hard ? 'bad' : '', 1.6); };   // 开打那一下的大字、血条旁边的「困難」牌子
  function restart() { G.hard = isHard(); reset(); tidy(); [P.x, P.z] = [LAIR.SPAWN[0], LAIR.SPAWN[1] - 6]; P.y = floorAt(P.x, P.z); P.h = PI; crew(); if (S.mode === 'sleep' || S.gone || S.dead) { W.on(0); AI.calm(); AI.K.root.visible = true; } W.on(0); AI.calm(); S.x = 0; S.z = LAIR.KING / Z; S.yaw = 0; S.gone = false; for (const f of AI.F) { f.at.set(S.x + f.home.x, 0, S.z + f.home.z); f.t = 1; f.w = 0; } W.on(1, G.hard, CREW.length > 1); S.wait = 2.2; at.set(P.x, P.y, P.z); C.ca = PI; C.co = C.cp = 0; hail(); F[P.i].show(true); }
  // 教学示范（lesson.js，走到第一对灯柱的时候）：人照排好的时间自己打给玩家看。不接按键、不出血条，镜头归教学管
  const demo = {
    get P() { return ME; }, crew: () => CREW, keys, S,
    // 三个人站一排（教学「換人」）：另外两个站在左右两边不动，按 1 2 3 换成操作另一个
    line(v, gap9 = 1.75) { rig.team(false); if (!v || F.some((f) => !f)) { ME = P = SOLO; CREW = [SOLO]; return; } const x = SOLO.x, z = SOLO.z; ME = P = TEAM[SOLO.i]; TEAM.forEach((p, i) => { const k = [0, 1, -1][(i - SOLO.i + 3) % 3]; Object.assign(p, { x: x + gap9 * k, z: z - (k ? 0.5 : 0), y: SOLO.y, h: 0.12 * k, act: 'free', t: 0, ai: null, inv: 0, vx: 0, vz: 0, vy: 0, gone: false, sw: 0, see: 1, ok: [x, SOLO.y, z] }); F[i].show(true); }); CREW = [...TEAM]; rig.team(true); }, gap() { const g = target(60); return g ? g.d : 99; }, soon: () => H.reduce((m, q) => min(m, soon(q)), 9), king(m) { if (m === 'stun') W.trip(); else AI.play(m); },
    on(i, x, z, h) { G.on = G.demo = true; G.hard = false; loadWav(); ME = P = SOLO; reset(); CREW = [SOLO]; rig.team(false); W.on(1); demo.put(i, x, z, h); },
    put(i, x, z, h) { HUD.wipe(); rig.team(false); ME = P = SOLO; CREW = [SOLO]; for (const f of F) if (f) f.show(false); P.i = has(i); hero.switchTo(P.i); F[P.i].show(true); Object.assign(P, { x, z, y: floorAt(x, z), h, vx: 0, vz: 0, vy: 0, act: 'free', t: 0, n: 0, last: -9, inv: 0, sw: 0, dodge: 0, counter: 0, bonus: 0, pots: RULE.POTS, gone: false }); COOL.fill(0); demo.S.wait = 99; hush(); H.length = 0; SOLO.seen.clear(); G.slow = G.stop = G.post = 0; me.x = x; me.z = z; me.y = P.y; const g = toKing(); C.ca = g.a; C.co = C.cp = 0; at.set(P.x, P.y, P.z); AI.K.bone('頭').getWorldPosition(foc); FX.clear(); F[P.i].step(0.016, { v: 0, lx: 0, lz: 1, wy: 0 }); at0.set(P.x, P.y, P.z); rig.pose(at0, P.h, true); },
    swap(i) { P.sw = 0; if (P.act !== 'free') go('free'); swap(i); },
    off() { if (!G.demo) return; G.demo = false; api.stop(); rig.team(false); ME = P = TEAM[SOLO.i]; CREW = [ME]; },
  };
  const api = {
    demo, press: push1, onSay: null /* 录影片的工具拿去记 */, get on() { return G.on; }, get P() { return ME; }, G, C, F, FX, HUD, WHO, TEAM, AID, key, swap, keys, hold: (v) => { held.atk = v; },
    // 另外两个人（小地图、血条用）：在哪、朝哪、血几成、倒了没
    mates() { if (!G.on || G.demo) return []; return CREW.filter((p) => p !== ME).map((p) => { const w = WHO[p.i], m = max(...w.glow); return { i: p.i, id: w.id, name: w.name, en: w.en, pic: pic('ui_face_' + w.id), x: p.x, z: p.z, a: p.h, hp: max(0, HP[p.i] / RULE.HP), ko: KO[p.i], color: w.glow.map((v) => v / m) }; }); },
    idle() { keys.clear(); held.atk = false; drag = null; ME.buf.k = ''; } /* 打开大地图：手上按着的先全部放掉 */,
    // 开打：人现在站在 me；王照样在牠站的地方
    start() { if (G.on) return; G.on = true; G.hard = isHard(); loadWav(); bind(true); ME = P = TEAM[has(max(0, WHO.findIndex((w) => w.id === hero.rig().H.who.id)))]; hero.switchTo(ME.i, true); reset(); if (R.BR && R.BR.used) tidy(); P.x = me.x; P.z = me.z; P.y = floorAt(P.x, P.z); const g = toKing(); P.h = g.a; C.ca = g.a; C.co = C.cp = 0; C.th = 0; G.cd = C.d; at.set(P.x, P.y, P.z); crew(); AI.K.bone('頭').getWorldPosition(foc); if (S.mode === 'sleep') { AI.calm(); } W.on(1, G.hard, CREW.length > 1); S.wait = clamp(S.wait, 1.6, 3);   /* 教学示范时会留下 99 秒 */ F[P.i].show(true); HUD.show(true); HUD.king(1); hail(); say('ready', 0.8); },
    stop() { if (!G.on) return; G.on = false; if (R.tune) R.tune(null); R.prey = null; if (R.lair && R.lair.men) R.lair.men(null); if (R.men) R.men(null); rig.team(false); if (R.BR) R.BR.used = true; bind(false); W.on(0); AI.K.U.uKS.value.w = 0; for (const f of F) if (f) f.show(false); FX.clear(); HUD.show(false); const r = hero.rig(); if (r) { r.fade(1); r.free(); } if (S.dead || S.gone) { S.dead = false; S.gone = false; AI.calm(); } },
    // 每一格（在 R.update 前面叫）。回传王和房间这一格要走几秒（慢动作、砸中停一下）
    frame(dt) {
      G.T += dt; let kw = 1, kp = 1; if (G.stop > 0) { G.stop -= dt; kw = 0.06; kp = 0.10; } else if (G.slow > 0) { G.slow -= dt; kw = G.over ? 0.35 : 0.20; kp = G.over ? 0.5 : 0.55; } const dk = dt * kw, dp = dt * kp; if (!G.over) G.t += dk; PT9 = null; P = ME; sync(); if (G.bot) bot(dt);
      for (const p of CREW) { p.old.set(p.x, p.y, p.z); p.h0 = p.h; } G.after = max(0, (G.after || 0) - dp); danger(dk * (R.pace ?? 1));   /* pace＝房间砸中那一下会顿一下：判定也跟着慢，才不会刀还没到就先扣血 */ for (const p of [...CREW]) { P = p; if (P.ai) mate(dp); if (!(P.ai && P.gone)) body(dp); } P = ME; if (CREW.length > 1 && !G.demo) { apart(dp); hunt(false); } turn(); me.x = P.x; me.z = P.z; me.y = P.y; if (G.over) after(dt);
      // 王换招：显示名字和躲法；跌倒了提醒快打
      if (S.mode !== G.mode) { const was = G.mode; G.mode = S.mode; const q = TELL[S.mode]; if (!G.over) { if (q) HUD.move(EN ? q[2] : q[0], EN ? q[3] : q[1]); else if (S.mode === 'stun') { HUD.big('Switch!', TT('牠跌倒了，打牠的頭！', 'It is down: hit the head!'), 'sw', 2.0); say('ready', 0.7); } else if (S.mode === 'stalk') { if (TELL[was]) G.after = 1.4; hunt(true); } } } G.comboT -= dk; if (G.comboT < 0) G.combo = 0; if (S.mode === 'stalk') G.post = max(0, G.post - dk * 0.9);
      // 摆人物
      const dress = (p) => { P = p; const f = F[P.i], v = hypot(P.vx, P.vz), s = sin(P.h), c = cos(P.h), wy = wrap(P.h - P.h0) / max(dt, 1e-3), on9 = !(P.act === 'ko' && P.gone); if (!on9 && P !== ME) { rig.mate(P.i, P.at, P.h, false); return; } f.step(dp, { v: P.act === 'free' ? v : v * 0.35, lx: v > 0.1 ? (P.vx * c - P.vz * s) / v : 0, lz: v > 0.1 ? (P.vx * s + P.vz * c) / v : 1, wy }); P.at.set(P.x, P.y, P.z);
        if (P === ME) { rig.pose(P.at, P.h + f.spin, on9); rig.fade(1); rig.shade(P.at, P.h, dp, true); } else rig.mate(P.i, P.at, P.h + f.spin, on9, P.see);
        if (f.ARC.length) { const a = f.ARC.map(([b, q, ago]) => { const k = dp > 0 ? clamp(1 - ago / dp) : 1, w = (p9) => V().set(p9.x * c + p9.z * s, p9.y, -p9.x * s + p9.z * c).add(v1.lerpVectors(P.old, P.at, k)); return [w(b), w(q), ago]; }); const m = P.act === 'skill' ? 1.5 : P.T && P.T.last ? 1.25 : 1; FX.ribbon(a, color().map((q) => q * m), P.act === 'skill' ? 0.34 : 0.19, P.i); }
        if (P.act === 'skill' && SK) SK.glow(ctxS, P.t, dp); };
      dress(ME); for (const p of CREW) if (p !== ME) dress(p); P = ME;   // 先摆你操作的那个（另外两个的位置是跟他比的）
      FX.step(dt * max(kw, 0.35)); camera(dt); AI.K.U.uKS.value.set(P.x, P.y + 1.0, P.z, G.over ? 0 : 1.3); if (R.lair && R.lair.men) R.lair.men(CREW); if (R.men) R.men(CREW); HUD.party(P.i, P.hp, RULE.HP, P.ko, CREW.length > 1 ? TEAM.map((p) => ({ auto: !!p.ai, cool: SK ? COOL[p.i] / SK.SKILL[WHO[p.i].id].cool : 1, act: p.act })) : undefined); HUD.posture(S.mode === 'stun' || G.over ? 0 : G.post / G.need); HUD.btn({ skill: { cool: SK ? P.cool[P.i] / SK.SKILL[WHO[P.i].id].cool : 1 }, heal: { n: P.pots, cool: P.pots ? 0 : 1 } }); HUD.step(dt, cam, v3);
      if (P.z > LAIR.EXIT - 1.2 && abs(P.x) < LAIR.GATE && !G.over) { if (P.act === 'free' && intent()) leave('door'); else P.z = LAIR.EXIT - 1.2; }   /* 自己走出门才算离开，被打飞不算 */ return dk;
    },
    get over() { return G.over; }, restart, probe: () => ({ on: G.on, hard: !!G.hard, over: G.over, t: +G.t.toFixed(1), hp: P.hp.map(Math.round), ko: P.ko, king: Math.round(G.hp), stage: G.stage, act: P.act, who: WHO[P.i].id, mode: S.mode, hits: G.hits, pots: P.pots, crew: CREW.map((p) => ({ who: WHO[p.i].id, ai: !!p.ai, act: p.act, hp: Math.round(HP[p.i]), aid: AID[p.i], at: [+p.x.toFixed(1), +p.z.toFixed(1)] })), prey: G.prey ? WHO[G.prey.i].id : '', at: [+P.x.toFixed(1), +P.y.toFixed(2), +P.z.toFixed(1)], k: [+(S.x * Z).toFixed(1), +(S.z * Z).toFixed(1)] }),
    dispose() { api.stop(); HUD.dispose(); FX.dispose(); },
  };
  const at0 = V(); function leave(why) { const won = G.over === 'win'; api.stop(); onLeave(why, won); }
  return api;
}
