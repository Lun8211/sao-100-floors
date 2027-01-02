// 第 85 層手機：走跑步態與聲音啟用。node scripts/test_floor_085_phone.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { heroes } from '../docs/demos/floor-024/combat-data.js';
import { gaits, createGait } from '../docs/demos/floor-024/gait.js';
import * as kirito from '../docs/demos/floor-024/kirito.js';
import * as asuna from '../docs/demos/floor-024/asuna.js';
import * as yuuki from '../docs/demos/floor-024/yuuki.js';
import { PACE, createPace, gaitMode, topOf, longRun, stepLength } from '../docs/demos/floor-085/pace.js';
import { lookOf } from '../docs/demos/floor-085/look.js';
import { FOE_STATS } from '../docs/demos/floor-085/combat.js';

yuuki.enlist(heroes, gaits); kirito.refit(gaits); asuna.refit(gaits);

// 直線走 6 秒，回傳每秒步數、每步公尺數，以及著地的腳滑了多少
function walk(g, speed) {
  const w = createGait(g), dt = 1 / 60, mode = gaitMode(speed), top = topOf(mode);
  let x = 0, steps = 0, slide = 0, before = {};
  const at = () => ({ x, y: 0, z: 0, yaw: 0, vx: -speed, vz: 0, mode, top });
  w.reset(at());
  for (let i = 0; i < 360; i++) {
    x -= speed * dt; w.step(at(), dt);
    const now = w.planted();
    for (const s of ['left', 'right']) {
      if (i > 120 && now[s] && !before[s]) steps++;
      if (now[s] && before[s]) slide = Math.max(slide, Math.hypot(now[s][0] - before[s][0], now[s][1] - before[s][1]));
    }
    before = now;
  }
  return { rate: steps / 4, slide };
}
test('三位主角走與跑：每秒步數像真人，著地的腳不滑，腳步聲的步長與步態一致', () => {
  for (const id of ['kirito', 'asuna', 'yuuki']) {
    const g = longRun(gaits[id]);
    for (const [speed, low, high] of [[PACE.walk / 2, 1.8, 3], [PACE.walk, 2.8, 3.8], [PACE.boss, 3, 4.3], [PACE.run, 3.3, 4.5]]) {
      const { rate, slide } = walk(g, speed);
      assert.ok(rate >= low && rate <= high, `${id} ${speed} m/s：每秒 ${rate} 步`);
      assert.ok(slide < 1e-6);
      assert.ok(Math.abs(speed / rate - stepLength(g, speed)) < 0.2 * stepLength(g, speed), `${id} ${speed} 步長`);
    }
  }
});
test('搖桿半推是走、推到底是跑，邊界不會來回跳；Boss 戰維持原本的速度', () => {
  const p = createPace(), half = p.speed({ move: 0.5, stick: 0.5 });
  assert.ok(half > 1 && half < PACE.walk);
  assert.equal(p.speed({ move: 0.9, stick: 0.9 }), PACE.walk);
  assert.equal(p.speed({ move: 1, stick: 1 }), PACE.run);
  assert.equal(p.speed({ move: 0.88, stick: 0.88 }), PACE.run);
  assert.equal(p.speed({ move: 0.8, stick: 0.8 }) <= PACE.walk, true);
  assert.equal(p.speed({ move: 1 }), PACE.walk); assert.equal(p.speed({ move: 1, held: true }), PACE.run);
  assert.equal(p.speed({ move: 1, stick: 1, boss: true }), 7); assert.equal(p.speed({ move: 0.5, stick: 0.5, boss: true }), 3.5);
});
test('奔跑甩得開野外魔物', () => { for (const f of Object.values(FOE_STATS)) assert.ok(PACE.run > f.chase * 1.2 * 2); });

test('聲音：點擊後才啟用，切到背景暫停、回來繼續，靜音時不會自己響起', async () => {
  let ogg = '';
  const doc = Object.assign(new EventTarget(), { hidden: false }), ctxs = [], els = [];
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const node = () => ({ gain: param(), frequency: param(), Q: param(), connect: (n) => n, start() {}, stop() {} });
  Object.assign(globalThis, { document: doc, localStorage: { getItem: () => null, setItem() {} },
    Audio: class extends EventTarget { constructor() { super(); this.paused = true; els.push(this); } canPlayType() { return ogg; } play() { this.paused = false; return Promise.resolve(); } pause() { this.paused = true; } },
    AudioContext: class {
      constructor() { this.state = 'suspended'; this.sampleRate = 100; this.currentTime = 0; ctxs.push(this); }
      createBuffer(c, n) { return { getChannelData: () => new Float32Array(n) }; }
      resume() { this.state = 'running'; return Promise.resolve(); } suspend() { this.state = 'suspended'; return Promise.resolve(); } close() { this.state = 'closed'; return Promise.resolve(); }
    } });
  for (const k of ['createGain', 'createOscillator', 'createBufferSource', 'createBiquadFilter']) AudioContext.prototype[k] = node;
  globalThis.addEventListener ??= () => {};
  const { startSound } = await import('../docs/demos/floor-085/phone.js'), { Music } = await import('../docs/demos/floor-085/audio.js'), { Sfx } = await import('../docs/demos/floor-085/sfx.js');
  const music = new Music(null), sfx = new Sfx(music), see = (hidden) => { doc.hidden = hidden; doc.dispatchEvent(new Event('visibilitychange')); };
  startSound(music, sfx); music.play('town');
  see(true); see(false); assert.equal(ctxs.length + els.length, 0, '還沒點擊，切換背景不會啟用聲音');
  doc.dispatchEvent(new Event('touchend')); await null;
  assert.equal(ctxs[0].state, 'running'); assert.equal(els[0].paused, false); assert.match(els[0].src, /niedelat-town\.mp3$/, '不支援 Ogg 時用 mp3');
  see(true); music.update(1); assert.equal(sfx.play('click'), false);
  assert.equal(ctxs[0].state, 'suspended'); assert.equal(els[0].paused, true);
  see(false); await null; assert.equal(ctxs[0].state, 'running'); assert.equal(els[0].paused, false);
  music.setMute(true); see(true); see(false); assert.equal(els[0].paused, true); assert.equal(sfx.play('click'), false);
  const strict = new Music(null, { getItem: () => null, setItem() { throw new Error('QuotaExceededError'); } }); strict.setMute(true); assert.equal(strict.muted, true, '設定存不進去，靜音照樣有效');
  ogg = 'maybe'; const other = new Music(null); other.unlock(); other.play('cave'); const a = els.at(-1);
  assert.match(a.src, /stone-cave\.ogg$/); a.paused = true; a.dispatchEvent(new Event('error'));
  assert.match(a.src, /stone-cave\.mp3$/, '說能播卻失敗時換 mp3'); assert.equal(a.paused, false);
});
test('流水迴廊的水聲：靠近才有、遠離變小，比雨聲小；靜音、切到背景或走遠後整組拆掉', async () => {
  const { Sfx, flowAt, RAIN, FLOW } = await import('../docs/demos/floor-085/sfx.js'), { PASSAGE: P, NODES } = await import('../docs/demos/floor-085/data.js');
  const at = (s, o) => { const q = P.at(s, o); return flowAt(q.x, q.y); }, mid = (P.head + P.tail) / 2;
  for (const s of [P.head, mid, P.tail]) assert.ok(at(s, 0) > 0.999, '橋上最大聲');
  for (const go of [(d) => at(mid, d), (d) => at(mid, -d), (d) => at(P.head - d, 0), (d) => at(P.tail + d, 0)]) { let last = 1; for (let d = 0; d <= 60; d += 0.5) { const v = go(d); assert.ok(v <= last + 1e-9 && last - v < 0.04, `${d} 公尺處突然變化`); last = v; if (d >= 40) assert.ok(v < 1e-9); } }
  for (const n of NODES) if (n.id !== 'passage') assert.equal(flowAt(n.x, n.y), 0, n.id);
  // 只記帳的 AudioContext：正在播的來源有幾個，音量設成多少
  const live = new Set(), sets = []; const param = () => ({ value: 0, setTargetAtTime(v) { this.value = v; sets.push(v); } });
  const made = () => ({ gain: param(), frequency: param(), Q: param(), playbackRate: param(), out: null, connect(n) { this.out = n; return n; }, disconnect() { this.out = null; }, start() { live.add(this); }, stop() { live.delete(this); } });
  const c = { state: 'running', currentTime: 0, resume: () => Promise.resolve(), createGain: made, createOscillator: made, createBufferSource: made, createBiquadFilter: made };
  const music = { muted: false, away: false }, sfx = new Sfx(music); sfx.flow(1); assert.deepEqual(sfx.loops, {}, '還沒點擊就不發聲');
  Object.assign(sfx, { ctx: c, out: made(), noise: {} }); const level = () => sfx.loops.flow?.g.gain.value;
  sfx.flow(0); assert.equal(live.size, 0, '一開始就在遠處：什麼都不建立');
  sfx.flow(1); const n = live.size, near = level(); assert.ok(n > 0 && near === FLOW); assert.equal(sfx.loops.flow.g.out, sfx.out, '走同一條音效音量');
  for (let i = 0; i < 1000; i++) sfx.flow(0.5); assert.equal(live.size, n, '不會愈疊愈多'); assert.ok(level() < near);
  for (const [name, set, back] of [['走遠', () => {}, () => {}], ['靜音', () => { music.muted = true; }, () => { music.muted = false; }], ['切到背景', () => { music.away = true; }, () => { music.away = false; }]]) {
    set(); const v = name === '走遠' ? 0 : 1; sfx.flow(v); assert.equal(level(), 0, `${name}立刻收小`); for (let i = 0; i < 260; i++) sfx.flow(v); assert.equal(live.size, 0, `${name}後還在播`); assert.deepEqual(sfx.loops, {});
    const before = sets.length; for (let i = 0; i < 100; i++) sfx.flow(v); assert.equal(sets.length, before, `${name}後還在算`); back(); sfx.flow(1); assert.equal(live.size, n, `${name}之後回來要有聲音`);
  }
  sfx.rain(1); assert.equal(sfx.loops.rain.g.gain.value, RAIN); sfx.flow(0); assert.equal(sfx.loops.rain.g.gain.value, RAIN, '雨聲與水聲各管各的'); for (let i = 0; i < 260; i++) { sfx.rain(1); sfx.flow(0); } assert.deepEqual(Object.keys(sfx.loops), ['rain']);
  // 白雜訊過濾之後的響度（RBJ 帶通的功率積分）
  const loud = (bands, volume) => { let sum = 0; for (const [freq, q, share] of bands) for (let f = 20; f < 20000; f += 20) { const x = Math.tan(Math.PI * f / 48000) / Math.tan(Math.PI * freq / 48000); sum += share ** 2 * 20 / (1 + (q * (x - 1 / x)) ** 2); } return volume * Math.sqrt(sum); };
  const bandsOf = (l) => l.run.filter((s) => s.out?.type === 'bandpass').map(({ out: f }) => [f.frequency.value, f.Q.value, f.out.gain.value]);
  sfx.flow(1); const flow = loud(bandsOf(sfx.loops.flow), FLOW), rain = loud(bandsOf(sfx.loops.rain), RAIN), step = loud([[1400, 2.5, 1]], 0.4); // step：合成的石面腳步
  assert.ok(flow > 0 && flow < rain * 0.4 && flow < step * 0.4, `水聲是雨聲的 ${(flow / rain).toFixed(2)} 倍、腳步的 ${(flow / step).toFixed(2)} 倍`);
});
test('畫質降級：每一步都不比前一步重，手機不會被套上桌機的泛光與陰影', () => {
  const cost = (l) => l.ratio * 1e6 + l.shadow * 10 + l.props + l.tunnel + (l.grass ? 5 : 0) + (l.post ? 1e4 : 0);
  for (const [low, levels, dpr] of [[false, ['laptop', 'phone', 'low'], 2], [true, ['phone', 'low'], 3]]) {
    let last = Infinity;
    for (const level of levels) for (const trim of [0, 1, 2]) { const c = cost(lookOf(level, trim, { low, dpr, post: !low })); assert.ok(c <= last, `${level} ${trim}`); last = c; }
  }
  assert.deepEqual(lookOf('laptop', 0, { low: false, dpr: 3, post: true }), { ratio: 2, post: true, shadow: 2048, props: 160, tunnel: 110, grass: true });
  assert.deepEqual(lookOf('phone', 0, { low: true, dpr: 3, post: false }), { ratio: 1.5, post: false, shadow: 0, props: 90, tunnel: 70, grass: true });
});
