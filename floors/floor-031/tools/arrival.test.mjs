// node floors/floor-031/tools/arrival.test.mjs : the opening film and how Lin Mo meets the player and leads them to the arena
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createGround, unpackGround } from '../../../docs/demos/floor-031/walk-ground.js';
import { BACK, createGuide, filmAt, FILM_TIME, GUIDE_LINES, INN_AT, INN_SHOTS, innShotAt, MEET, readingTime, SHOTS, wordsOf } from '../../../docs/demos/floor-031/quests/arrival.js';

const file = gunzipSync(readFileSync(new URL('../../../docs/demos/floor-031/walk-ground.bin', import.meta.url)));
const ground = createGround(unpackGround(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)));
const PLACE = { x: 2.6, y: -1.4, z: 7.6, yaw: 0.35 }; const DT = 1 / 60;
let n = 0; const t = (name, fn) => { fn(); n++; console.log('  ok -', name); };
const fresh = () => createGuide({ start: ground.near(MEET.x, MEET.z, 0.1, 2), place: PLACE, go: ground.move });
const plaza = () => ground.near(0, 47.6, 0.1, 3);
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Runs the guide; `how(p, guide)` moves the player; the camera is back from the inn at once. Returns what he said and did. */
function run(guide, p, how, seconds, until = () => false) {
  const events = []; let s = 0;
  for (; s < seconds && !until(guide, p); s += DT) { how(p, guide); const now = guide.tick(DT, p); events.push(...now); if (now.some((e) => e.type === 'show')) guide.shown(); assert.ok(Number.isFinite(guide.me.x + guide.me.z)); }
  return { events, s };
}
const to = (x, z, v = 4) => (p) => { const d = Math.hypot(x - p.x, z - p.z); if (d > 0.1) ground.move(p, ((x - p.x) / d) * v * DT, ((z - p.z) / d) * v * DT); };
const still = () => {};
const follow = (v) => (p, g) => { if (far(p, g.me) > 1.6) to(g.me.x, g.me.z, v)(p); };
function met() { const g = fresh(); const p = plaza(); run(g, p, to(5, 45), 3); run(g, p, still, 40, () => g.me.mode === 'ask'); return { g, p }; }

t('the film has a shot for every moment, and ends', () => { for (let s = 0; s < FILM_TIME; s += 0.05) { const { k, dark } = filmAt(s); assert.ok(k >= 0 && k <= 1 && dark >= 0 && dark <= 1); } assert.equal(filmAt(FILM_TIME + BACK + 1e-6), null); });
// 2026-12-29: the film is in daylight now, so a dark moment follows in which the sky goes to the hour of the story
t('the daylight goes in the dark, not before the eyes of the player', () => { assert.ok(filmAt(FILM_TIME - 0.01).dark > 0.95 && !filmAt(FILM_TIME - 0.01).over); assert.deepEqual([filmAt(FILM_TIME).dark, filmAt(FILM_TIME + BACK * 0.4).dark], [1, 1]); assert.ok(filmAt(FILM_TIME).over && filmAt(FILM_TIME + BACK - 0.01).dark < 0.05); });
t('there is time to read each line of the film', () => { for (const s of SHOTS) assert.ok(readingTime(wordsOf(s, 'W'.repeat(18))) < s.time, s.id); });
t('the film welcomes the player by name, and somebody without one too', () => { const first = SHOTS[0]; assert.equal(wordsOf(first, 'KIRITO'), '你好，KIRITO。歡迎來到灰石鎮。'); assert.equal(wordsOf(first, '$&'), '你好，$&。歡迎來到灰石鎮。'); for (const name of [undefined, '', ' ']) assert.equal(wordsOf(first, name), '你好，旅人。歡迎來到灰石鎮。'); });
t('he waits until the player comes closer', () => { const g = fresh(); run(g, plaza(), still, 30); assert.equal(g.me.mode, 'idle'); });
t('then he walks up to the player and speaks', () => {
  const g = fresh(); const p = plaza(); const from = { ...g.me }; run(g, p, to(3, 46), 1.5); const { events } = run(g, p, still, 10, () => g.me.mode === 'talk');
  assert.equal(g.me.mode, 'talk'); assert.ok(far(g.me, from) > 3, 'he hardly moved'); assert.ok(far(g.me, p) < 2.2); assert.equal(events.at(-1).text, GUIDE_LINES.talk[0]);
});
t('from both sides of the teleport gate', () => { for (const [x, z] of [[-6.5, 37], [6.5, 44]]) { const g = fresh(); const p = plaza(); run(g, p, to(x, 47), 4); run(g, p, to(x, z), 4); run(g, p, to(0, 31), 20, () => g.me.mode === 'talk'); assert.equal(g.me.mode, 'talk', `x ${x}`); } });
t('he says all he has to say and then asks; F goes on sooner', () => {
  const { g } = met(); assert.equal(g.me.mode, 'ask'); assert.ok(g.prompt);
  const h = fresh(); const p = plaza(); run(h, p, to(5, 45), 6, () => h.me.mode === 'talk'); let presses = 0; const { s } = run(h, p, () => { if (h.me.mode === 'talk') { h.use(); presses += 1; } }, 5, () => h.me.mode === 'ask'); assert.ok(s < 1 && presses === GUIDE_LINES.talk.length, `${s} ${presses}`);
});
t('without a yes he does not go', () => { const { g, p } = met(); const at = { ...g.me }; run(g, p, still, 60); assert.ok(far(g.me, at) < 0.1 && g.me.mode === 'ask'); });
t('he leads all the way down to his place in the arena', () => {
  for (const v of [4, 7.5]) { const { g, p } = met(); g.use(); const { events, s } = run(g, p, follow(v), 60, () => g.me.mode === 'host');
    assert.equal(g.me.mode, 'host'); assert.ok(far(g.me, PLACE) < 0.01); assert.ok(events.some((e) => e.type === 'there')); assert.equal(events.filter((e) => e.type === 'show').length, 1); assert.ok(far(p, g.me) < 5); assert.ok(s < 20, `${s} s`); }
});
// 2026-12-29: he used to tell of the inn while walking, and one saw neither him nor the inn. Now he stops and the camera shows both, so the test above looks for the event `show` instead of his line.
t('he shows the inn once, close to the player, and stands still until the camera is back', () => {
  const { g, p } = met(); g.use(); let shown = null; for (let i = 0; i < 1200 && !shown; i++) { follow(4)(p, g); if (g.tick(DT, p).some((e) => e.type === 'show')) shown = { ...g.me }; }
  assert.ok(shown && far(shown, p) < 9); for (let i = 0; i < 600; i++) assert.deepEqual(g.tick(DT, p), []); assert.ok(far(g.me, shown) < 0.01);
  g.shown(); const { events } = run(g, p, follow(4), 40, () => g.me.mode === 'host'); assert.equal(g.me.mode, 'host'); assert.ok(!events.some((e) => e.type === 'show'));
});
t('the shots of the inn: time to read, a free view of him and of the inn, never dark in the middle', () => {
  const place = ground.near(4, 25.5, 0, 1); const seen = (a, b) => ground.sight({ x: a[0], y: a[1], z: a[2] }, { x: b[0], y: b[1], z: b[2] });
  let end = 0; for (const s of INN_SHOTS) { assert.ok(readingTime(s.text) < s.time); assert.ok(s.time < 6); const mid = innShotAt(end + s.time / 2); assert.equal(mid.shot, s); assert.equal(mid.dark, 0); end += s.time;
    for (const [eye] of [s.from, s.to]) { assert.ok(seen(eye, [INN_AT[0] - 3, 3, INN_AT[2] - 1]) > 0.99, `${s.text} ${eye}`); if (s.him) assert.ok(seen(eye, [place.x, place.y + 1.5, place.z]) > 0.99); } }
  assert.equal(innShotAt(end + 1e-6), null); assert.deepEqual(INN_SHOTS.map((s) => s.text), GUIDE_LINES.inn);
});
t('he never leaves the ground or jumps on the way', () => { const { g, p } = met(); g.use(); let last = { ...g.me }; run(g, p, (q, h) => { assert.ok(far(h.me, last) < 0.35, `jump of ${far(h.me, last)} at ${h.me.z}`); last = { ...h.me }; assert.ok(ground.height(h.me.x, h.me.z, h.me.y) !== null); follow(4)(q, h); }, 40, () => g.me.mode === 'host'); });
t('he waits for a player who stays behind, and goes on with them', () => { const { g, p } = met(); g.use(); const { events } = run(g, p, still, 15); assert.equal(g.me.mode, 'lead'); assert.ok(far(g.me, p) < 8); assert.ok(events.some((e) => e.text === GUIDE_LINES.wait)); run(g, p, follow(4), 60, () => g.me.mode === 'host'); assert.equal(g.me.mode, 'host'); });
t('who finds the arena alone finds him there too', () => { const g = fresh(); const p = ground.near(0, 9, -1.4, 1); const { events } = run(g, p, still, 1); assert.equal(g.me.mode, 'host'); assert.ok(events.some((e) => e.type === 'alone')); });
t('after a duel he walks back from the side of the ring, without a jump', () => {
  const g = fresh(); const p = ground.near(0, 9, -1.4, 1); run(g, p, still, 1); g.watch({ ...ground.near(-7.9, 0.3, -1.4, 1), yaw: Math.PI / 2 }); assert.ok(far(g.me, PLACE) > 10);
  let last = { ...g.me }; run(g, p, (q, h) => { assert.ok(far(h.me, last) < 0.35); last = { ...h.me }; }, 12); assert.ok(far(g.me, PLACE) < 0.5, `${far(g.me, PLACE)} m away`); assert.equal(g.me.mode, 'host');
});
t('only once he is in the arena does he go to the side of the ring', () => { const g = fresh(); const at = { ...g.me }; g.watch({ x: -7.9, y: -1.4, z: 0.3, yaw: 0 }); assert.ok(far(g.me, at) < 0.01, 'he is still on the plaza'); });
t('who walks off in the middle of the talk can come back to it', () => { const g = fresh(); const p = plaza(); run(g, p, to(5, 45), 6, () => g.me.mode === 'talk'); run(g, p, to(-25, 45, 7), 6); assert.equal(g.me.mode, 'idle'); run(g, p, to(4, 45), 30, () => g.me.mode === 'ask'); assert.equal(g.me.mode, 'ask'); });
console.log(`${n} tests passed`);
