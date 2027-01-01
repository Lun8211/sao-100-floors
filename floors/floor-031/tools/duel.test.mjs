// node floors/floor-031/tools/duel.test.mjs : the trial of swords, played by simple hands
import assert from 'node:assert/strict';
import { ATTACKS, createDuel, DUEL_LINES, endLine, inArea, RULES } from '../../../docs/demos/floor-031/quests/duel.js';

let n = 0; const t = (name, fn) => { fn(); n++; console.log('  ok -', name); };
const dice = (seed) => { let a = seed; return () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; };
const DT = 1 / 60;
/** `hand(duel, place)` acts once per frame and may move `place`. */
function play(seed, hand, most = RULES.time + 10) {
  const duel = createDuel(dice(seed)); const place = { x: 0, z: 3.4 }; const seen = {};
  for (let i = 0; i < most / DT && !duel.result; i++) {
    hand(duel, place);
    for (const e of duel.tick(DT, place)) { seen[e.type] = (seen[e.type] ?? 0) + 1; if (e.push) { place.x += e.push[0]; place.z += e.push[1]; } }
  }
  return { duel, seen, place };
}
const step = (p, x, z, far) => { const d = Math.hypot(x - p.x, z - p.z); if (d > 1e-3) { const s = Math.min(far, d) / d; p.x += (x - p.x) * s; p.z += (z - p.z) * s; } };
const near = (duel, p, to = 1.7) => { const d = Math.hypot(duel.foe.x - p.x, duel.foe.z - p.z); if (d > to) step(p, duel.foe.x, duel.foe.z, 4 * DT); };
const open = (duel) => ['stagger', 'recover', 'winded', 'blind'].includes(duel.foe.mode);
// Since he has three attacks (2026-12-29) the simple hands must tell them apart, as a player has to: before that a parry was right every time.
/** Is a blow about to land? */
const coming = ({ foe }, before) => (foe.mode === 'windup' && foe.left < before) || foe.mode === 'lunge' || (['cut', 'sweep'].includes(foe.mode) && !foe.struck);
const back = (duel, p) => { const { foe } = duel; const d = Math.hypot(p.x - foe.x, p.z - foe.z) || 1; step(p, p.x + (p.x - foe.x) / d, p.z + (p.z - foe.z) / d, 4 * DT); };
const swordsman = (duel, p) => {
  if (duel.foe.attack === 'sweep' && ['windup', 'sweep'].includes(duel.foe.mode)) { if (Math.hypot(duel.foe.x - p.x, duel.foe.z - p.z) < ATTACKS.sweep.reach + 0.2) back(duel, p); return; }
  near(duel, p); if (coming(duel, 0.12)) duel.parry(); else if (open(duel)) duel.strike();
};
const SKILL = { wait: 0.98, lands: 0.31, harm: 2 };   // Horizontal, the middle one of SKILL_TIMES in sword-skills.js (that file needs three.js)
const SEEDS = Array.from({ length: 40 }, (_, i) => i * 977 + 5);

t('sword and parry win on HP: honorable', () => {
  const games = SEEDS.map((s) => play(s, swordsman)); const won = games.filter(({ duel }) => duel.result.win);
  assert.ok(won.length >= 36, `${won.length} of 40`); assert.ok(won.filter(({ duel }) => duel.result.outcome === 'honorable').length >= won.length * 0.8);
  const long = won.map(({ duel }) => duel.clock).sort((a, b) => a - b); assert.ok(long[0] > 10 && long.at(-1) < 150, `${long[0]} to ${long.at(-1)} s`);
});
t('stepping aside with the line behind you lures him out: tactical', () => {
  // stand near the line, step aside when he comes, strike only when he is out of breath
  let side = 1;
  const lure = (duel, p) => {
    const { foe } = duel; const r = Math.hypot(foe.x, foe.z) || 1;
    if (foe.mode === 'winded') { const [ux, uz] = [foe.x / r, foe.z / r]; const inside = { x: foe.x - ux * 1.2, z: foe.z - uz * 1.2 }; step(p, inside.x, inside.z, 6 * DT); if (Math.hypot(p.x - inside.x, p.z - inside.z) < 0.5) duel.strike(); return; }
    if (coming(duel, 0.1)) { duel.dodge(); step(p, p.x + foe.dir[1] * side, p.z - foe.dir[0] * side, 6 * DT); if (Math.hypot(p.x, p.z) > 6.5) side = -side; return; }
    const a = Math.atan2(p.z, p.x); step(p, Math.cos(a) * 5.4, Math.sin(a) * 5.4, 4 * DT);
  };
  const games = SEEDS.map((s) => play(s, lure)); const out = games.filter(({ duel }) => duel.result.outcome === 'tactical');
  assert.ok(out.length >= 30, `${out.length} of 40: ${games.map(({ duel }) => `${duel.result.win}/${duel.result.by}`).join(' ')}`);
});
t('sand makes it dirty, however the rest is fought, and it is easier', () => {
  const games = SEEDS.map((s) => play(s, (duel, p) => { if (duel.sandReady) duel.sand(); swordsman(duel, p); }));
  assert.ok(games.every(({ duel }) => !duel.result.win || duel.result.outcome === 'dirty')); assert.ok(games.filter(({ duel }) => duel.result.win).length >= 38);
});
t('hitting blindly does not win', () => { const won = SEEDS.filter((s) => play(s, (duel, p) => { near(duel, p); duel.strike(); }).duel.result.win).length; assert.ok(won <= 12, `${won} of 40`); });
t('hitting blindly with sword skills does not win either', () => { const won = SEEDS.filter((s) => play(s, (duel, p) => { near(duel, p); duel.strike(SKILL); }).duel.result.win).length; assert.ok(won <= 12, `${won} of 40`); });
t('a sword skill hits twice as hard, later, and leaves one open', () => {
  const blow = (kind) => { const duel = createDuel(dice(1)); const p = { x: 0, z: 0 }; for (let i = 0; i < 3.1 / DT; i++) duel.tick(DT, p); Object.assign(duel.foe, { x: 0, z: -1.5, mode: 'stagger', left: 9 }); duel.strike(kind); let hit = null; let i = 0;
    for (; i < 60 && !hit; i++) hit = duel.tick(DT, p).find((e) => e.type === 'hit'); return { harm: hit.harm, at: i * DT, parry: duel.parry() }; };
  const cut = blow(); const skill = blow(SKILL); assert.equal(skill.harm, cut.harm * 2); assert.ok(skill.at > cut.at);
  const duel = createDuel(dice(1)); for (let i = 0; i < 3.1 / DT; i++) duel.tick(DT, { x: 0, z: 3.4 }); assert.ok(duel.strike(SKILL)); for (let i = 0; i < 0.6 / DT; i++) duel.tick(DT, { x: 0, z: 3.4 }); assert.ok(!duel.parry() && !duel.strike());
});
t('standing still loses on HP, at the limit and not below zero', () => { const { duel } = play(3, () => {}); assert.deepEqual([duel.result.win, duel.result.by, duel.result.outcome], [false, 'hp', null]); assert.ok(duel.me.hp <= RULES.limit && duel.me.hp > 0); });
t('leaving the ring loses at once', () => { const { duel } = play(3, (_, p) => { p.z += 4 * DT; }); assert.deepEqual([duel.result.win, duel.result.by], [false, 'out']); assert.ok(duel.clock < 2); });
t('nothing counts during the countdown', () => { const duel = createDuel(dice(1)); for (let i = 0; i < 2.9 / DT; i++) { assert.ok(!duel.strike() && !duel.parry() && !duel.sand()); duel.tick(DT, { x: 0, z: 3.4 }); } assert.equal(duel.foe.hp, 100); assert.ok(!duel.dirty); });
t('after 300 seconds nobody has won', () => { const { duel } = play(3, (d, p) => { const a = Math.atan2(d.foe.z, d.foe.x) + Math.PI; p.x = Math.cos(a) * 6.5; p.z = Math.sin(a) * 6.5; d.dodge(); }); assert.deepEqual([duel.result.win, duel.result.by], [false, 'time']); });
t('he does not walk out by himself while he is fresh', () => { for (const s of SEEDS) { const { duel } = play(s, (d, p) => { d.dodge(); near(d, p, 3); }, 12); assert.ok(!duel.result, JSON.stringify(duel.result)); } });
/** He stands at (0, -2), looks south and is about to do `name`; `hand` as in play(). What happened? */
function face(name, p, hand = () => {}, seconds = 0.5) {
  const duel = createDuel(dice(1)); for (let i = 0; i < 3.1 / DT; i++) duel.tick(DT, { x: 0, z: 3.4 });
  Object.assign(duel.foe, { x: 0, z: -2, mode: 'windup', attack: name, left: ATTACKS[name].set / 2, dir: [0, 1] }); const seen = [];
  for (let i = 0; i < seconds / DT && !duel.result; i++) { hand(duel, p, i * DT); seen.push(...duel.tick(DT, p).map((e) => e.type)); }
  return { duel, seen, harm: 100 - duel.me.hp };
}
t('what is drawn on the ground (quests/duel-fx.js) is where each attack hits, and nowhere else', () => {
  for (const [name, attack] of Object.entries(ATTACKS)) {
    let hits = 0; let misses = 0;
    for (let across = -3; across <= 3; across += 0.25) for (let ahead = attack.length ? 0.9 : -1.5; ahead <= 4.4; ahead += 0.25) {
      if (Math.hypot(across, ahead) < 0.85) continue;                                        // nobody stands inside him
      const sure = [[0.06, 0], [-0.06, 0], [0, 0.06], [0, -0.06]].map(([a, b]) => inArea(attack, across + a, ahead + b)); if (new Set(sure).size > 1) continue;   // on the line itself: either
      const hurt = face(name, { x: across, z: ahead - 2 }, undefined, 0.42).seen.includes('hurt'); assert.equal(hurt, sure[0], `${name}: ${across} across, ${ahead} ahead`); if (hurt) hits++; else misses++;
    }
    assert.ok(hits > 40 && misses > 40, `${name}: ${hits} hits, ${misses} misses`);
  }
});
t('the sweep goes through a parry; a step back or a dodge gets away from it', () => {
  const stands = face('sweep', { x: 0, z: -0.3 }, (d) => d.parry()); assert.ok(stands.seen.includes('hurt') && stands.seen.includes('broken') && !stands.seen.includes('parried')); assert.equal(stands.harm, ATTACKS.sweep.harm);
  assert.equal(face('sweep', { x: 0, z: -0.3 }, (d) => d.dodge()).harm, 0); assert.equal(face('sweep', { x: 0, z: -2 + ATTACKS.sweep.reach + 0.1 }).harm, 0);
  // from arm's length there is time to walk out of it, and even to be a little slow
  const time = ATTACKS.sweep.warn + ATTACKS.sweep.time * 0.45; assert.ok((time - 0.5) * 4 > ATTACKS.sweep.reach - 1.7, 'half a second to notice it');
});
t('the double cut needs two parries, one press for both is not enough', () => {
  const both = face('first', { x: 0, z: -0.6 }, (d) => { if (coming(d, 0.12)) d.parry(); }, 1.2); assert.deepEqual([both.harm, both.seen.filter((e) => ['turned', 'parried'].includes(e))], [0, ['turned', 'parried']]);
  for (let press = 0; press < 0.12; press += DT) { let done = false; const once = face('first', { x: 0, z: -0.6 }, (d, p, at) => { if (!done && at >= press) done = d.parry(); }, 1.2); assert.equal(once.harm, ATTACKS.second.harm, `pressed at ${press}`); }
  assert.equal(face('first', { x: 0, z: -0.6 }, undefined, 1.2).harm, ATTACKS.first.harm + ATTACKS.second.harm);
});
t('he uses all three attacks, opens with the lunge, and does not sweep or double twice running', () => {
  const count = { lunge: 0, first: 0, sweep: 0 };
  for (const s of SEEDS) {
    const list = []; const duel = createDuel(dice(s)); const p = { x: 0, z: 3.4 };
    for (let i = 0; i < 60 / DT && !duel.result; i++) { swordsman(duel, p); for (const e of duel.tick(DT, p)) { if (e.push) { p.x += e.push[0]; p.z += e.push[1]; } if (e.type === 'windup' && e.attack !== 'second') list.push(e.attack); } }
    assert.equal(list[0], 'lunge'); list.forEach((name, i) => { count[name]++; assert.ok(!i || name === 'lunge' || name !== list[i - 1], list.join(' ')); });
  }
  const all = count.lunge + count.first + count.sweep; assert.ok(count.lunge / all > 0.35 && count.first / all > 0.12 && count.sweep / all > 0.12, JSON.stringify(count));
});
t('who answers seven attacks in ten rightly mostly wins, who manages four in ten does not', () => {
  const wins = (right) => SEEDS.filter((s) => { const luck = dice(s + 3); let knows = true; let last = null;
    return play(s, (duel, p) => { const { foe } = duel; if (foe.mode === 'windup' && last !== 'windup') knows = luck() < right; last = foe.mode; if (knows || open(duel)) swordsman(duel, p); else near(duel, p); }).duel.result.win; }).length;
  const [good, poor] = [wins(0.7), wins(0.4)]; console.log(`      ${good} and ${poor} of ${SEEDS.length}`); assert.ok(good >= 26 && poor <= 22, `${good} and ${poor} of 40`);
});
t('parrying all the time does not win without a scratch', () => { const games = SEEDS.map((s) => play(s, (duel, p) => { near(duel, p); if (open(duel)) duel.strike(); else duel.parry(); })); const whole = games.filter(({ duel }) => duel.me.hp === 100).length; assert.ok(whole <= 4, `${whole} of 40 unhurt`); });
t('there are words for every end', () => { for (const line of Object.values(DUEL_LINES)) assert.ok(typeof line === 'string' && line.length > 5); for (const r of [{ win: true, by: 'hp', outcome: 'honorable' }, { win: true, by: 'out', outcome: 'tactical' }, { win: true, by: 'hp', outcome: 'dirty' }, { win: false, by: 'hp' }, { win: false, by: 'out' }, { win: false, by: 'time' }]) assert.ok(endLine(r)); });
console.log(`${n} tests passed`);
