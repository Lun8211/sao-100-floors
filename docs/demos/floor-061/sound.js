// 第 61 层的声音（2026-12-24）：背景音乐、湖水和风、界面音、脚步。开好网页以后才悄悄载进来，这一支坏了也不影响画面
//   · 没有用原作动画、游戏的原声带或音效。音乐＝现成的曲子（Scott Buckley，CC BY 4.0，2026-12-26 层主自己听过挑的）；
//     按钮、换时间、环境声、脚步＝现成的真录音（竖琴、管钟、风铃、翻书、走路、鸟、湖浪…；freesound.org 的 CC0／CC BY、Kenney 的 CC0），只剪短、叠、调大小声。每个档的出处见 audio/CREDITS.json
//   · 第一次点画面以后才出声（浏览器的规定）；切到别的分页就停；按 N 或选单「聲音」可以关掉，会记住
//   · 音乐的淡进淡出用全塔共用的 BgmCrossfader（docs/shared/audio/bgm-player.js），只把它的 <audio> 换成下面的 BufEl——iPhone 不准程式改 <audio> 的音量
//   · 界面怎么通知这里：不改界面程式，只看 body 的状态、f61time（换时间）、f61go（去地点）、f61step（脚踩到地）和按钮
//   · 网址：?mute=1 不出声；自动检查的浏览器预设整支不开，要测加 ?snd=1
import { floorFetch, floorKeep } from './files.js';
import { BgmCrossfader } from '../../shared/audio/bgm-player.js';

const DIR = './audio/', D = document, B = D.body, $ = (s) => D.querySelector(s), Q = new URLSearchParams(location.search), EN = Q.get('lang') === 'en' || D.documentElement.lang === 'en', TOUCH = matchMedia('(pointer: coarse)').matches;
const OFF = Q.get('mute') === '1' || (navigator.webdriver && Q.get('snd') !== '1');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, rnd = (a, b) => a + Math.random() * (b - a), sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ───────── 设定：开关、三条音量（0～100），记在这台机器里 ─────────
const KEY = 'f61snd', cfg = { on: 1, m: 70, e: 70, s: 70, seen: 0 };
try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k of Object.keys(cfg)) if (Number.isFinite(o[k])) cfg[k] = clamp(o[k], 0, k === 'on' || k === 'seen' ? 1 : 100); } catch { /* 读不到就用预设 */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { /* 无痕模式存不了，没关系 */ } };
const REF = { m: 0.6, e: 1.5, s: 1.75 }, vol = (k) => REF[k] * (cfg[k] / 70) ** 1.8;   // 70＝预设；拉到底约大 6 分贝

// ───────── 声音怎么走：音乐／环境／界面＋世界 → 总开关 → 只压尖峰的限幅 → 喇叭 ─────────
let ctx = null, bus = null; const log = [], errs = [], note = (...a) => { log.push([Math.round(performance.now()), ...a]); if (log.length > 80) log.shift(); };
function build() {
  const g = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; return n; }, lim = ctx.createDynamicsCompressor();
  lim.threshold.value = -8; lim.knee.value = 4; lim.ratio.value = 14; lim.attack.value = 0.002; lim.release.value = 0.14;
  const back = g(0.70);   // 浏览器的压缩器会自己把整体加大约 3 分贝，这里扣回来
  bus = { m: g(vol('m')), e: g(vol('e')), s: g(vol('s')), all: g(0), lp: ctx.createBiquadFilter() };
  bus.lp.type = 'lowpass'; bus.lp.frequency.value = 20000; bus.lp.Q.value = 0.3;   // 进屋以后外面的声音变闷
  bus.lp.connect(bus.e); bus.mk = g(1); bus.mlp = ctx.createBiquadFilter(); bus.mlp.type = 'lowpass'; bus.mlp.frequency.value = 20000; bus.mlp.Q.value = 0.3; bus.m.connect(bus.mk); bus.mk.connect(bus.mlp); bus.mlp.connect(bus.all);   // 夜里，各区的曲子柔一点（soft）
  for (const k of ['e', 's']) bus[k].connect(bus.all); bus.all.connect(lim); lim.connect(back); back.connect(ctx.destination); bus.out = back;
}
const ramp = (p, v, t = 0.08) => p.setTargetAtTime(v, ctx.currentTime, t);
function levels(t = 0.08) { if (!bus) return; ramp(bus.m.gain, vol('m'), t); ramp(bus.e.gain, vol('e'), t); ramp(bus.s.gain, vol('s'), t); ramp(bus.all.gain, cfg.on && !D.hidden ? 1 : 0, t); }

// ───────── 载声音：先只抓档案，要用到才解开；坏了就当没有，不吵 ─────────
const bytes = new Map(), bufs = new Map(), lost = new Set();   // lost＝载不到的档（网路断了、没有那个档）
const url = (f) => DIR + f + (f.startsWith('bgm_') ? '.ogg' : '.mp3');   // 音乐用 ogg；其他用 mp3（每一台 iPhone 都解得开）
const grab = (f) => { if (!bytes.has(f)) bytes.set(f, floorFetch(url(f), { later: f.startsWith('bgm_') }).then((r) => { if (!r.ok) throw new Error(r.status); lost.delete(f); return r.arrayBuffer(); }).catch((e) => { bytes.delete(f); lost.add(f); errs.push(f + ' ' + e.message); return null; })); return bytes.get(f); };
const tags = (b) => { const t = new TextDecoder('latin1').decode(new Uint8Array(b, 0, Math.min(8192, b.byteLength))), g = (k) => { const m = t.match(new RegExp(k + '=(\\d+)')); return m ? m[1] / 48000 : NaN; }, a = g('LOOPSTART'), z = g('LOOPEND'); return z - a > 5 ? [a, z] : null; };   // 曲子的循环接口 [起点, 终点]（秒）
async function decode(f, rate) {   // rate＝解成一秒几个点：环境声、手机上的音乐用少一点，省记忆体
  const b = await grab(f); bytes.delete(f); if (!b) return null; let c = ctx; if (rate && rate !== ctx.sampleRate) try { c = new OfflineAudioContext(2, 1, rate); } catch { /* 旧手机不给别的速率：照原来的 */ }
  const lp = f.startsWith('bgm_') ? tags(b) : null;   // 解开以后原来的档就拿不到了，先读
  try { const o = await c.decodeAudioData(b); if (lp && lp[1] < o.duration) o.f61 = lp; return o; } catch (e) { errs.push(f + ' 解不开 ' + (e && e.message)); return null; }
}
const get = (f, rate) => { if (!bufs.has(f)) { const o = { b: null, p: null }; o.p = decode(f, rate).then((b) => { if (!b) bufs.delete(f); return (o.b = b); }); bufs.set(f, o); } return bufs.get(f); };

// ───────── 放一声 ─────────
let voices = 0;
function shot(f, { g = 1, rate = 1, pan = 0, at = 0, dur = 0, delay = 0, late = 0.35, out = null } = {}) {   // late＝档案还没载好时最多等几秒，超过就算了（晚到的按键声比没有还怪）
  if (!ctx || ctx.state !== 'running' || !cfg.on || D.hidden || voices > 14) return; const t0 = ctx.currentTime, o = get(f);
  const go = (b) => {
    if (!b || !cfg.on || ctx.currentTime - t0 > late + delay) return; const n = ctx.createBufferSource(), v = ctx.createGain(); n.buffer = b; n.playbackRate.value = rate; v.gain.value = g; n.connect(v);
    let e = v; if (pan && ctx.createStereoPanner) { e = ctx.createStereoPanner(); e.pan.value = clamp(pan, -1, 1); v.connect(e); } e.connect(out || bus.s); voices++; n.onended = () => { voices--; e.disconnect(); };
    const when = Math.max(ctx.currentTime, t0 + delay); if (dur) n.start(when, at, dur); else n.start(when, at);
  };
  if (o.b) go(o.b); else o.p.then(go);
}

// ───────── 界面音：同一瞬间常常好几件事一起发生（按钮＋开窗＋关别的窗），收集 26 毫秒，只放最重要的那一个 ─────────
let box = null, lastC = { p: 0, t: -1e9 }, tapN = 0;
function cue(name, p, o = {}) { if (!box) { box = { name, p, o }; setTimeout(flush, 26); } else if (p > box.p) box = { name, p, o: { ...o, then: o.then || box.o.then } }; }
function flush() {
  const c = box, t = performance.now(); box = null; if (!c) return;
  if (t - lastC.t < 260 && c.p < lastC.p) return;   // 刚响过更重要的：后面跟着的小声音就不放了
  if (t - lastC.t < 45) return; lastC = { p: c.p, t }; note(c.name);
  let f = c.name; if (f === 'tap') f = 'tap_' + (tapN = (tapN + 1 + Math.floor(Math.random() * 2)) % 3);
  shot(f, { g: c.o.g || 1, rate: c.p < 30 ? rnd(0.985, 1.015) : 1, late: c.p >= 80 ? 1.2 : 0.35 });
  for (const [n, d, g] of c.o.then || []) { note(n, '+' + d); shot(n, { g: g || 1, delay: d, late: 1.5 }); }
}

// ───────── 音乐 ─────────
//   一直循环、不会停（2026-12-25）：唱到接口 b 就悄悄接回前面的 a，听不出接的地方
//     · a、b 写在 ogg 档头的标签里（LOOPSTART／LOOPEND，一秒 48000 格），没有标签的就整首从头再来
//   每一区有自己的曲子（2026-12-25）。站在哪一区＝__ui.area()（area.js）；城里一般的街、从上面看整座岛＝照时间放白天／傍晚／夜晚那三首
//     · 用走的、用飞的：在新的一区待满 4.5 秒、而且上一首至少放了 12 秒才换（横穿一条街不会一直换），旧的慢慢小、新的慢慢大；传送过去 0.6 秒就换
//     · 三分钟内走回来：从刚才停的地方接着放
//     · 夜里那一区的曲子柔一点；那一区的档载不到就先放时间那一首
const SONG = { day: 'bgm_day', dusk: 'bgm_dusk', night: 'bgm_night', home: 'bgm_home' }, songs = new Map(), dead = new Set(), left = new Map();
const AREA_SONG = { plaza: 'plaza', pier: 'pier', 'water-gate': 'water-gate', lakeside: 'lakeside', avenue: 'avenue', gate: 'gate', castle: 'castle', asuna: 'home', peak: 'peak', labyrinth: 'labyrinth', beach: 'beach', conifer: 'conifer', lake: 'lake' }; for (const k of 'abcdefgh') AREA_SONG['rock-' + k] = 'lake';   // 八座小岛放湖上那首
for (const k of Object.values(AREA_SONG)) SONG[k] = 'bgm_' + k; const TIMED = { day: 1, dusk: 1, night: 1, home: 1 };
async function song(id) {   // 解开的一首歌约三十多 MB：手机只留一首、电脑留两首
  let o = songs.get(id); if (!o) { o = decode(SONG[id], TOUCH ? 32000 : 0); songs.set(id, o); for (const k of songs.keys()) { if (songs.size <= (TOUCH ? 1 : 2)) break; if (k !== id) songs.delete(k); } }
  const b = await o; if (!b) songs.delete(id); return b;
}
class BufEl {   // 假的 <audio>：长得一样（play / pause / volume / currentTime），里面走 AudioContext
  constructor(id) { this.id = id; this.vol = 0; this.paused = true; this.at = 0; this.muted = false; this.n = null; this.g = ctx.createGain(); this.g.gain.value = 0; this.g.connect(bus.m); }
  get volume() { return this.vol; } set volume(v) { this.vol = v; ramp(this.g.gain, v, 0.03); }
  get lp() { return this.buf ? this.buf.f61 || [0, this.buf.duration] : [0, 1e9]; }   // 循环的起点、终点
  wrap(t) { const [a, b] = this.lp; return t < b ? t : a + (t - b) % (b - a); }
  get currentTime() { return this.n ? this.wrap(ctx.currentTime - this.t0) : this.at; } set currentTime(v) { this.at = v; if (this.n) { this.cut(); this.go(); } }
  async play() {
    if (!this.paused) return; this.paused = false; const b = await song(this.id); if (this.paused) throw new DOMException('stopped', 'AbortError');
    if (!b) { this.paused = true; throw new Error('载不到'); } this.buf = b; if (!this.n) this.go();
  }
  go() { const n = this.n = ctx.createBufferSource(); n.buffer = this.buf; n.loop = true; [n.loopStart, n.loopEnd] = this.lp; n.connect(this.g); this.at = this.wrap(this.at); this.t0 = ctx.currentTime - this.at; n.start(0, this.at); }
  cut() { const n = this.n; this.n = null; if (n) { try { n.stop(); } catch { /* 已经停了 */ } n.disconnect(); } }
  pause() { if (this.paused) return; this.at = this.currentTime; this.paused = true; this.cut(); this.buf = null; }
}
let plain = Q.get('sndel') === '1';   // 真的 <audio>：只有「整首解开」行不通时才用（有的 iPhone 播得了 ogg、却不给程式解）
function realEl(id) {   // 这种放法接不到那么准：快到接口时半秒内收小、跳回起点再放大
  const a = new Audio(), k = ctx.createGain(), g = ctx.createGain(); let v = 0, turn = false; g.gain.value = 0; a.loop = true; ctx.createMediaElementSource(a).connect(k); k.connect(g); g.connect(bus.m); Object.defineProperty(a, 'volume', { get: () => v, set: (x) => { v = x; ramp(g.gain, x, 0.03); } });
  a.lp = [0, 1e9]; const play0 = a.play.bind(a), up = Promise.all([floorKeep(url(SONG[id]), true), floorFetch(url(SONG[id]), { later: true }).then((r) => r.arrayBuffer())]).then(([u, b]) => { a.src = u; a.lp = tags(b) || a.lp; }); up.catch(() => {}); a.play = () => up.then(play0);
  a.addEventListener('timeupdate', () => { const left = a.lp[1] - a.currentTime; if (turn || a.paused || left > 1.1) return; turn = true; setTimeout(() => ramp(k.gain, 0, 0.1), Math.max(0, left - 0.5) * 1000); setTimeout(() => { turn = false; if (!a.paused) a.currentTime = a.lp[0]; ramp(k.gain, 1, 0.12); }, Math.max(0.05, left) * 1000); });
  return a;
}
class Bgm extends BgmCrossfader {
  _ensureElement(id) { if (this.failed.has(id) || !this.trackUrls[id]) return null; let el = this.elements.get(id); if (!el) { el = plain ? realEl(id) : new BufEl(id); this.elements.set(id, el); } return el; }
  prime() { /* 不用先「暖」：全部走同一个 AudioContext，点一下就都解锁了；也不会一次把四首都载下来 */ }
}
let bgm = null, want = '', gapT = 0, plays = 0, startT = -1e9;
function begin(fadeInMs) {
  if (!bgm || !want) return; const el = bgm.elements.get(want), at = el ? el.currentTime : 0, back = at > 3 && performance.now() - (left.get(want) ?? -1e9) < 180e3;   // back＝刚离开不久又回来：接着放
  plays++; startT = performance.now(); note('音乐', want, back ? '接着 ' + Math.round(at) : ''); soft(); bgm.play(want, { fadeInMs, restart: !back });
}
const byArea = (a) => { const k = AREA_SONG[a]; return k && !dead.has(k) ? k : st.t; }, pick = () => (st.in && st.area !== 'conifer' ? 'home' : byArea(st.on ? st.area : ''));   // 針葉島的大木屋里照样放針葉島那首
function soft() { const n = want && !TIMED[want] && st.t === 'night'; ramp(bus.mlp.frequency, n ? 3200 : 20000, 0.9); ramp(bus.mk.gain, n ? 0.82 : 1, 0.9); }
function music(wait = 0, fadeMs = 1900, fadeIn = 2600) { if (st.den) { if (want) left.set(want, performance.now()); want = ''; clearTimeout(gapT); if (bgm) bgm.stop({ fadeMs: 1300 }); return; } const id = pick(); if (!bgm || !SONG[id] || id === want) return; if (want) left.set(want, performance.now()); want = id; clearTimeout(gapT); bgm.stop({ fadeMs }); if (wait > 300 && !plain) song(id); gapT = setTimeout(() => begin(fadeIn), wait); }   // 等的时候先解开，换过去才不会空一段
// 走到别的一区了没（look 一秒叫四次）
function place(e, now) {
  const a = e.on && window.__ui.area ? window.__ui.area() : ''; if (e.on && window.__ui.area && !a) return;   // 岸边两不管的地方：照原来的
  if (byArea(a) === byArea(st.area)) { st.area = a; st.cand = ''; return; } const id = byArea(a); if (st.cand !== id) { st.cand = id; st.candT = now; if (!plain && !songs.has(id)) grab(SONG[id]); }   // 先把档案抓来（还不解开）
  const go = !e.on || !st.on ? 0 : now - goT < 3000 ? 600 : 4500; if (now - st.candT < go || (go > 600 && now - startT < 12000)) return; st.area = a; st.on = e.on; st.cand = ''; music(1400, 2200, 3000);
}

// ───────── 环境声：湖水、风、鸟。照离水多远、多高慢慢变；街上人多的地方鸟叫小声一点 ─────────
const LOOP = { shore: 24, wind: 20, birds: 24, falls: 20, river: 20 }, amb = {};   // 秒数＝一圈多长；档案头尾各多 0.25 秒，圈圈接起来刚好
function bed(k, v, p) {   // p＝从左边还是右边来（只有瀑布和河有）
  let a = amb[k]; if (!a) { if (v < 0.015) return; a = amb[k] = { v: 0, g: ctx.createGain() }; a.g.gain.value = 0; if (p === undefined || !ctx.createStereoPanner) a.g.connect(bus.lp); else { a.p = ctx.createStereoPanner(); a.p.pan.value = p; a.g.connect(a.p); a.p.connect(bus.lp); } get('amb_' + k, 24000).p.then((b) => { if (!b) return; const n = a.n = ctx.createBufferSource(); n.buffer = b; n.loop = true; n.loopStart = 0.25; n.loopEnd = 0.25 + LOOP[k]; n.connect(a.g); n.start(0, 0.25 + Math.random() * LOOP[k]); }); }
  if (Math.abs(a.v - v) > 0.004) { a.v = v; ramp(a.g.gain, v, 1.1); } if (a.p && v > 0.01) ramp(a.p.pan, p, 0.3);
}
const st = { area: '', cand: '', candT: 0, t: 'night', in: false, on: false, fly: false, gr: 'stone', third: true, x: 0, y: 0, z: 0 }; let bellT = performance.now() + rnd(60, 110) * 1000, ferryT = performance.now() + rnd(35, 70) * 1000, goT = -1e9;
const side = (x, z, e) => clamp(0.7 * ((x - e.x) * Math.cos(e.yaw) - (z - e.z) * Math.sin(e.yaw)) / (Math.hypot(x - e.x, z - e.z) || 1), -0.7, 0.7);   // 那边在左边还是右边（镜头的右手方向＝(cos yaw, −sin yaw)）
const bell = (n = 1) => { const e = st.e; if (!e) return; const d = Math.hypot(e.cx - e.x, e.cz - e.z, 60), g = 0.95 / (1 + (d / 420) ** 1.3); for (let i = 0; i < n; i++) shot('tower', { g: g * (1 - i * 0.12), pan: side(e.cx, e.cz, e), delay: i * 2.7, late: 3, out: bus.lp }); note('塔钟', n); };
function look() {   // 一秒四次
  if (!ctx || ctx.state !== 'running' || D.hidden) return; const e = window.__ui && window.__ui.snd ? window.__ui.snd() : null; if (!e) return; const now = performance.now(), jump = st.e && Math.hypot(e.x - st.e.x, e.z - st.e.z), v = st.e ? jump / Math.max(0.05, (now - st.at) / 1000) : 0;
  const told = goT >= (st.lk || 0); st.lk = now;   // 上次看过以后已经有人通知「出发」了：电脑忙、看得晚的时候不要再响一次
  if (st.e && e.on && st.e.on && jump > 30 && v > 70 && now - goT > 900 && !told && !e.in && !st.e.in) { goT = now; cue('go', 95); }   // 地图上点一下、按数字键：一下子到了别的地方
  const h = Math.max(0, e.y - 2), hi = ss(20, 170, h), nt = e.t === 'night', cr = clamp((e.n / 5) ** 0.7) * Math.exp(-Math.max(0, h - 4) / 38) * (nt ? 0.5 : 1);
  const dn = st.den ? 0 : 1; bed('shore', dn * (0.10 + 0.9 * Math.exp(-e.w / 24)) * (0.12 + 0.88 * Math.exp(-h / 55)) * Math.exp(-h / 900)); bed('wind', dn * (0.16 + 0.5 * hi + (e.on && e.fly ? 0.12 + clamp(v / 40) * 0.3 : 0) + (nt ? 0.05 : 0))); bed('birds', dn * (e.t === 'day' ? 0.5 : e.t === 'dusk' ? 0.26 : 0) * Math.exp(-h / 130) * (1 - 0.45 * cr) * (1 - 0.6 * (e.q ? e.q.f : 0))); { const q = e.q, F = q ? dn * q.f : 0; bed('falls', F, q ? 0.8 * side(q.fx, q.fz, e) : 0); bed('river', q ? dn * q.r * (1 - 0.5 * q.f) : 0, q ? 0.7 * side(q.rx, q.rz, e) : 0); }   // 迷宮島的瀑布和河
  ramp(bus.lp.frequency, e.in ? 620 : 20000, 0.35);
  if (now > bellT) { bellT = now + rnd(170, 300) * 1000; if (!e.in && h < 420) bell(1); }
  if (now > ferryT) { ferryT = now + rnd(75, 160) * 1000; const d = Math.hypot(e.px - e.x, e.pz - e.z, h); if (!e.in && d < 320) shot('ferry', { g: 0.8 / (1 + d / 90), pan: side(e.px, e.pz, e), late: 3, out: bus.lp }); }
  const who = window.__heroProbe && window.__heroProbe().cur; if (st.who && who && who !== st.who) cue('swap', 45); st.who = who;
  place(e, now); Object.assign(st, { gr: e.gr, third: e.third, fly: e.fly, on: e.on, e, at: now });
}

// ───────── 脚步：有角色时跟脚踩到地的那一刻对拍（hero.js 的 f61step），两脚一重一轻；第一人称（屋里）照走了多远算 ─────────
const STEP = { stone: 8, wood: 6, grass: 6, sand: 6 }; let stepL = -1, stepT = 0, nStep = 0, fx = null, fz = 0, acc = 0;   // 每种地面一个档，里面每 0.6 秒一脚
function step(foot, run) {
  if (st.den || !ctx || ctx.state !== 'running' || !cfg.on) return; const k = STEP[st.gr] ? st.gr : 'stone', now = performance.now(); if (now - stepT < 120) return; if (run && foot) return;   // 跑步一秒将近六步，隔一步响一次才不吵
  stepT = now; let i = Math.floor(Math.random() * STEP[k]); if (i === stepL) i = (i + 1) % STEP[k]; stepL = i; nStep++;
  shot('step_' + k, { at: i * 0.6, dur: 0.56, g: (run ? 0.95 : foot ? 0.5 : 0.82) * rnd(0.85, 1.05), rate: rnd(0.95, 1.06), pan: foot ? 0.1 : -0.1, late: 0.1 });
}
window.addEventListener('f61step', (e) => step(e.detail.foot, e.detail.run));
function walkFirst() { if (!st.on || st.fly || st.third || !window.__ui) { fx = null; return; } const p = window.__ui.pose(), d = fx === null ? 0 : Math.hypot(p.x - fx, p.z - fz); fx = p.x; fz = p.z; if (d > 4) return; acc += d; if (acc > 2.5) { acc = 0; step(nStep & 1, false); } }

// ───────── 看着画面发生什么事 ─────────
const has = (k) => B.classList.contains(k), snap = () => ({ walk: has('walking'), fly: has('flying'), clean: has('clean'), gal: has('gallery'), in: has('indoor'), den: has('den'), open: B.dataset.open || '' }); let pv = snap();
new MutationObserver(() => {
  const p = pv, n = pv = snap();
  if (n.in !== p.in || n.den !== p.den) { if (!n.den && !p.den) cue(n.in ? 'door_open' : 'door_shut', 88); st.in = n.in; st.den = n.den; music(n.in ? 900 : 1400, 1300); }   // den＝守层王的大殿：门声、音乐都是那边自己的（bossroom.js）
  if (n.walk && !p.walk) cue(n.fly ? 'fly_up' : 'walk_in', 85); else if (!n.walk && p.walk) cue('glide', 55); else if (n.walk && n.fly !== p.fly) cue(n.fly ? 'fly_up' : 'land', 84);
  if (n.open !== p.open) { if (n.open) cue({ menu: 'menu_open', about: 'cloth', time: 'select' }[n.open] || 'page', 60); else cue(p.open === 'menu' ? 'menu_close' : 'back', 40); }
  if (n.clean !== p.clean) cue(n.clean ? 'clean_on' : 'back', n.clean ? 62 : 38); if (n.gal !== p.gal) cue(n.gal ? 'page' : 'back', n.gal ? 61 : 39);
}).observe(B, { attributes: true, attributeFilter: ['class', 'data-open'] });
const watch = (s, o, f) => { const el = $(s); if (el) new MutationObserver(() => f(el)).observe(el, o); };
{ let op = false; watch('#mapDlg', { attributes: true, attributeFilter: ['open'] }, (el) => { if (el.open === op) return; op = el.open; cue(op ? 'map_open' : 'map_close', op ? 70 : 45); }); }
watch('#bigname', { attributes: true, attributeFilter: ['class'] }, (el) => {   // 左下角打出大地名：到了一个地方
  if (el.className !== 'in' || performance.now() - tpT < 1700) return; if (el.dataset.by === 'walk') return cue('arrive', 58, { g: 0.6 });   // 自己走到的：轻轻一声（传送才有完整的一串）
  const k = el.querySelector('.k'), t = k ? k.textContent : ''; goT = performance.now(); if (/好看的角度|Best view/.test(t)) cue('vista', 87); else if (/^(第 061 層|Floor 061)/.test(t)) cue('glide', 56); else cue('arrive', 80, { then: [['glide', 0, 0.7]] });
});
{ let tx = ''; watch('#toast', { attributes: true, attributeFilter: ['class'], childList: true }, (el) => { const t = el.classList.contains('show') ? el.textContent : ''; if (t === tx) return; tx = t; if (t && !el.dataset.mine && !/^\d+ \/ \d+/.test(t)) cue(/沒有開放|not open|closed/i.test(t) ? 'deny' : 'notice', 20); }); }
{ let tx = ''; watch('#galInfo b', { childList: true, characterData: true, subtree: true }, (el) => { if (el.textContent === tx) return; tx = el.textContent; if (has('gallery')) cue('glide', 57, { g: 0.8 }); }); }
// 「到了」那一声：平常出发后 0.85 秒；转场的门还盖着（第一次去、那边还没画好）就等它打开。只响一次：打出大地名那边看 tpT
let landT = 0; const landing = (ms, tp) => { clearTimeout(landT); landT = setTimeout(() => { if (window.__warp && window.__warp().phase === 'hold') return landing(120, tp); goT = performance.now(); if (tp) tpT = goT; cue('arrive', 80); }, ms); };
window.addEventListener('f61door', (e) => cue(e.detail ? 'door_open' : 'door_shut', 46, { g: 0.55 }));   // 針葉島大木屋的门（2026-12-29）
window.addEventListener('f61go', () => { goT = performance.now(); cue('go', 95); landing(1050, goT - tpT < 400); });   // 跟着转场一起来的：大地名晚一点才打出来，那时候别再响一次「到了」
let tpT = -1e9; window.addEventListener('f61warp', (e) => { if (e.detail === 'door') return; clearTimeout(landT); tpT = goT = performance.now(); if (e.detail === 'vista') return cue('vista', 87); cue('go', 95); landing(850, true); });   // 转场一开始就响，新画面对好焦的时候再响一声（warp.js）
{ let t = 0, bellW = 0; window.addEventListener('f61time', (e) => { const n = e.detail; clearTimeout(t); t = setTimeout(() => { if (n === st.t) return; st.t = n; cue('t_' + n, 90); if (!st.in) music(1500, 1300); if (bus) soft(); clearTimeout(bellW); if (n !== 'day') bellW = setTimeout(() => bell(n === 'dusk' ? 3 : 1), 5500); }, 0); }); }   // 地图拍照时会来回换两次，只看最后一次
D.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button, a[href], summary'); if (!b || b.closest('#joy, #vert')) return; if (b.disabled || b.getAttribute('aria-disabled') === 'true') return cue('deny', 30); if (b.matches('.light, .lobe, .mk, .niche, #places button, #vistas button, #galList button, #cats button')) cue('select', 12); else cue('tap', 10); }, true);

// ───────── 第一次点画面：开声音 ─────────
function hint(zh, en, ms = 3200) { const el = $('#toast'); if (!el || Q.get('nolabels')) return; el.dataset.mine = 1; el.textContent = EN ? en : zh; el.classList.add('show'); clearTimeout(hint.t); hint.t = setTimeout(() => { el.classList.remove('show'); delete el.dataset.mine; }, ms); }
let ready = false;
function wake() {
  if (OFF || !cfg.on) return; if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); } catch (e) { errs.push('开不了 ' + e.message); return; } build(); ctx.addEventListener('statechange', () => { if (ctx.state === 'running') begun(); }); }
  if (ctx.state === 'running') begun(); else if (!D.hidden) ctx.resume().then(begun, () => {});
}
function begun() {
  if (ctx.state !== 'running') return; levels(0.25); if (ready) return; ready = true; note('开始');
  bgm = new Bgm({ tracks: SONG, defaultVolume: 1, fadeInMs: 2600, fadeOutMs: 1900, onFallback: (id) => { if (plain || lost.has(SONG[id])) { if (TIMED[id]) { setTimeout(() => { if (plain) bgm.elements.delete(id); bgm.failed.delete(id); lost.delete(SONG[id]); if (id === want) begin(1200); }, 60e3); note('这首载不到，一分钟后再试', id); return; } dead.add(id); setTimeout(() => { if (plain) bgm.elements.delete(id); dead.delete(id); bgm.failed.delete(id); lost.delete(SONG[id]); }, 60e3); note('这首载不到，先放时间那首', id); if (id === want) { want = ''; music(0, 200); } return; } plain = true; bgm.failed.clear(); bgm.elements.clear(); note('音乐改用一般播放'); if (want) begin(1200); } }); bgm.setMasterVolume(1, 0); bgm.unlocked = true;
  const e = window.__ui && window.__ui.snd && window.__ui.snd(); if (e) { st.t = e.t; st.in = e.in; st.on = e.on; st.area = e.on && window.__ui.area ? window.__ui.area() : ''; } look(); setInterval(look, 250); setInterval(walkFirst, 60); music(700, 50);
  for (const f of UI) if (!f.startsWith('t_')) get(f); if (!cfg.seen) { cfg.seen = 1; save(); setTimeout(() => hint(TOUCH ? '有聲音了・想關掉：選單 → 聲音' : '有聲音了・按 N 可以關掉', TOUCH ? 'Sound is on · to turn it off: Menu → Sound' : 'Sound is on · press N to turn it off', 4200), 1800); }
}
for (const t of ['pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(t, wake, { capture: true, passive: true });
D.addEventListener('visibilitychange', () => { if (!ctx) return; levels(0.06); if (D.hidden) setTimeout(() => { if (D.hidden && ctx.state === 'running') ctx.suspend(); }, 450); else if (cfg.on) ctx.resume().then(() => levels(0.3), () => {}); });

// ───────── 界面用的：看设定、改设定、开关 ─────────
const heard = new Set();   // 设定改了要通知谁（「聲音」小窗）
function set(o) {
  const was = cfg.on; Object.assign(cfg, o); save(); if (cfg.on && !was) { if (!ctx) wake(); else { if (ctx.state !== 'running') ctx.resume(); if (bgm) bgm.setMuted(false, 700); } } levels(cfg.on ? 0.08 : 0.12); if (!cfg.on && was) { if (bgm) bgm.setMuted(true, 250); setTimeout(() => { if (!cfg.on && ctx && ctx.state === 'running') ctx.suspend(); }, 1200); }
  for (const f of heard) f(cfg);
}
window.__snd = {
  cfg, set, cue, vol: (k) => (OFF || !cfg.on ? 0 : clamp(cfg[k] / 70)), sub: (f) => heard.add(f), off: OFF,
  toggle() { if (OFF) return; set({ on: cfg.on ? 0 : 1 }); hint(cfg.on ? '聲音：開' : '聲音：關', cfg.on ? 'Sound on' : 'Sound off', 1500); if (cfg.on) setTimeout(() => cue('select', 30), 60); },
  probe: () => ({ off: OFF, on: cfg.on, ctx: ctx ? ctx.state : null, rate: ctx ? ctx.sampleRate : 0, want, plays, song: bgm && want && bgm.elements.get(want) ? { at: +bgm.elements.get(want).currentTime.toFixed(2), vol: +bgm.elements.get(want).volume.toFixed(3), paused: bgm.elements.get(want).paused, loop: bgm.elements.get(want).lp.map((v) => +v.toFixed(2)) } : null, amb: Object.fromEntries(Object.entries(amb).map(([k, a]) => [k, +a.v.toFixed(3)])), st: { t: st.t, in: st.in, gr: st.gr, third: st.third, area: st.area, cand: st.cand }, soft: bus ? [Math.round(bus.mlp.frequency.value), +bus.mk.gain.value.toFixed(2)] : null, all: bgm ? Object.fromEntries([...bgm.elements].map(([k, v]) => [k, [+(v.currentTime || 0).toFixed(1), +v.volume.toFixed(2), v.paused]])) : {}, dead: [...dead], steps: nStep, voices, bufs: [...bufs].filter(([, o]) => o.b).map(([k]) => k), songs: [...songs.keys()], log: log.slice(), errs: errs.slice() }),
  tap: () => (bus ? { ctx, ...bus } : null), seek: (t) => { const el = bgm && bgm.elements.get(want), d = el && el.lp[1] < 1e9 && el.lp[1]; if (d) el.currentTime = t < 0 ? d + t : t; },   // 检查用：把声音接出来量大小、跳到曲子的某一秒（负数＝从循环的接口倒数）
};

// 常用的界面音先把档案抓好（不解开、不出声）：第一次点下去才不会慢半拍
const UI = ['tap_0', 'tap_1', 'tap_2', 'select', 'menu_open', 'menu_close', 'walk_in', 'go', 'arrive', 'page', 'back', 'cloth', 'map_open', 'map_close', 'fly_up', 'land', 'vista', 'glide', 'notice', 'clean_on', 'swap', 't_day', 't_dusk', 't_night', 'door_open', 'door_shut', 'deny', 'shutter'];
if (!OFF) { (async () => { await sleep(600); for (const f of [...UI, 'step_stone']) { await grab(f); await sleep(15); } })(); if (navigator.userActivation && navigator.userActivation.hasBeenActive) wake(); }
