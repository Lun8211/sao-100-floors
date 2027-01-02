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
test('畫質降級：每一步都不比前一步重，手機不會被套上桌機的泛光與陰影', () => {
  const cost = (l) => l.ratio * 1e6 + l.shadow * 10 + l.props + l.tunnel + (l.grass ? 5 : 0) + (l.post ? 1e4 : 0);
  for (const [low, levels, dpr] of [[false, ['laptop', 'phone', 'low'], 2], [true, ['phone', 'low'], 3]]) {
    let last = Infinity;
    for (const level of levels) for (const trim of [0, 1, 2]) { const c = cost(lookOf(level, trim, { low, dpr, post: !low })); assert.ok(c <= last, `${level} ${trim}`); last = c; }
  }
  assert.deepEqual(lookOf('laptop', 0, { low: false, dpr: 3, post: true }), { ratio: 2, post: true, shadow: 2048, props: 160, tunnel: 110, grass: true });
  assert.deepEqual(lookOf('phone', 0, { low: true, dpr: 3, post: false }), { ratio: 1.5, post: false, shadow: 0, props: 90, tunnel: 70, grass: true });
});
