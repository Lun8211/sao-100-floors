// 第 85 層的 [菁英]：倍率與出現規則取自共用 docs/shared/elite；一場打多久用真正的 fight.js 在 node 裡打出來。
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as T from '../docs/demos/floor-041/three.module.min.js';
import { ELITE, FIELD } from '../docs/shared/elite/elite.js';
import { FOE_STATS, PLAYER, angDiff } from '../docs/demos/floor-085/combat.js';
import { NODES, rng, walkable } from '../docs/demos/floor-085/data.js';
import { DROPS, ITEMS, rollDrops } from '../docs/demos/floor-085/drops.js';
import { fieldElites, statsOf } from '../docs/demos/floor-085/elites.js';
import { LENGTH } from '../docs/demos/floor-085/burst.js';
import { PACE } from '../docs/demos/floor-085/pace.js';
import { KEYS } from '../docs/demos/floor-085/save.js';

const at = (path) => new URL('../docs/demos/' + path, import.meta.url).href;
registerHooks({ resolve: (name, ctx, next) => (name === 'three' ? { url: at('floor-041/three.module.min.js'), shortCircuit: true } : name.startsWith('three/addons/') ? { url: at('floor-010/vendor/' + name.slice(13)), shortCircuit: true } : next(name, ctx)) });
const { foeArea } = await import('../docs/demos/floor-085/ground-mark.js');
const { skillName } = await import('../docs/demos/floor-085/hero.js');

test('菁英的倍率就是共用的那一份；出招時間、追擊速度與特色不變，畫出來的範圍也跟著放大', () => {
  for (const [kind, S] of Object.entries(FOE_STATS)) {
    const E = statsOf({ kind, elite: true }); assert.equal(statsOf({ kind, elite: false }), S);
    assert.deepEqual(E, { ...S, name: `${S.name} [菁英]`, hp: S.hp * ELITE.health, atk: Math.round(S.atk * ELITE.harm), reach: S.reach * ELITE.scale });
    assert.ok(E.atk < PLAYER.hp / 5, '五下打不死主角'); const a = foeArea(kind, 0, 0, 0, ELITE.scale); assert.ok(Math.abs(a.radius - (E.reach + (S.aoe ? 0 : 0.4))) < 1e-9);
  }
});

test('一區一隻、擊倒後十分鐘不再出現且重開網頁照算、不站在傳送點旁；網址參數照樣遵守', () => {
  const far = [5000, 5000], box = new Map(), store = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
  let t = 1e9, dice = 0; const make = (want) => fieldElites({ store, now: () => t, random: () => dice, want }), foe = (zone, x = far[0]) => ({ kind: 'crab', zone, hx: x, hy: far[1] });
  let e = make(); const a = foe('lake'), b = foe('lake');
  assert.deepEqual([e.roll(a), e.roll(b), e.roll(foe('maze'))], [true, false, true]); dice = FIELD.chance; assert.ok(!e.roll(foe('shroud'))); dice = 0;
  e.fell(b); assert.equal(box.has(KEYS.elites), false, '不是菁英的不算'); e.fell(a); assert.ok(!e.roll(a));
  e = make(); assert.ok(!e.roll(foe('lake'))); assert.ok(!make('all').roll(foe('lake'))); t += FIELD.cooldown; assert.ok(make().roll(foe('lake')));
  dice = 0.99; assert.ok(!make('none').roll(foe('lake'))); assert.ok(make('all').roll(foe('lake')));
  for (const n of NODES) for (const kind of Object.keys(FOE_STATS)) assert.ok(!e.may({ kind, hx: n.x + 17, hy: n.y }));
});

test('掉落：最常見的那樣必得，稀有的機率 2.5 倍；一般魔物的掉落不變', () => {
  for (const kind of Object.keys(FOE_STATS)) {
    assert.deepEqual(rollDrops(kind, () => 0.99), []); assert.deepEqual(rollDrops(kind, () => 0.99, ELITE.drops).map((d) => d.item), [DROPS[kind][0][0]]);
    const r = rng(9); let rare = 0; const N = 40000, row = DROPS[kind].find((d) => ITEMS[d[0]].rarity === 'rare'); for (let i = 0; i < N; i++) rare += rollDrops(kind, r, ELITE.drops).some((d) => d.item === row[0]);
    assert.ok(Math.abs(rare / N / row[1] - ELITE.drops.rare) < 0.25, `${kind} ${rare / N}`);
  }
});

// ── 真正打一場 ──
const node = () => ({ style: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, dataset: {}, setAttribute() {}, replaceChildren() {}, appendChild() {}, append() {}, firstElementChild: { style: {} } });
async function arena() {
  globalThis.document ??= { getElementById: node, createElement: node, body: node() };
  globalThis.matchMedia ??= () => ({ matches: false }); globalThis.innerWidth ??= 1280; globalThis.innerHeight ??= 720;
  return (await import('../docs/demos/floor-085/fight.js')).Fight;
}
// 一塊周圍都能走的空地，離圓廳很遠
const open = (() => { for (let x = -200; x < 300; x += 10) for (let y = 100; y < 900; y += 10) { let ok = true; for (let a = 0; a < 6.3 && ok; a += 0.3) for (const r of [8, 16, 24]) ok &&= walkable(x + Math.cos(a) * r, y + Math.sin(a) * r); if (ok) return [x, y]; } })();

/** 主角走近、繞到側面、能出手就出手，style：平砍、劍技、會閃（劍技，看到預兆就翻滾）；回傳打倒要幾秒、幾下、扣多少 HP */
function duel(Fight, kind, elite, seed, style) {
  const careful = style === '會閃', arts = style !== '平砍'; let cut = 0;
  const real = Math.random, r = Math.random = rng(seed); let hits = 0;
  try {
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(), player = new T.Group(); player.userData = { pivot: new T.Group(), rig: new T.Group() };
    const act = { getClip: () => ({ duration: 1 }) }, [x0, y0] = open, g = new T.Group(); g.add(new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial()));
    const foe = { kind, zone: 'lake', g, acts: { Attack: act, Hit: act, Death: act }, mixer: { update() {} }, x: x0, y: y0, hx: x0, hy: y0, tx: x0, ty: y0, yaw: 0, speed: 0.6, wait: 0, trough: false };
    camera.position.set(x0, 8, 12 - y0);
    const state = { x: x0, y: y0 - 6, yaw: 0 }, move = (x, y) => { state.x = x; state.y = y; };
    const fight = new Fight({ scene, camera, player, state, lowSpec: false, tryMove: move, heading: () => undefined, hud: { flash() {} }, quest: { flag: () => true }, music: null,
      foes: { list: [foe], play() {}, pick() {}, collider: { blocked: () => false } }, boss: { dead: true, radius: 7, g: new T.Group(), col: {} } });
    fight.useElites({ roll: () => elite, fell() {} }); assert.equal(foe.max, statsOf({ kind, elite }).hp);
    const resolve = fight.resolveSwing.bind(fight); fight.resolveSwing = (...a) => { const was = foe.hp; resolve(...a); if (foe.hp < was) hits++; };
    const dt = 1 / 60, shy = kind.endsWith('crab'), pc = fight.pc; let t = 0, lost = 0, side = r() < 0.5 ? 1 : -1;
    for (; foe.st !== 'dead' && t < 240; t += dt) {
      const dx = foe.x - state.x, dy = foe.y - state.y, d = Math.hypot(dx, dy) || 1, was = pc.hp;
      const rel = angDiff(Math.PI - foe.g.rotation.y, Math.atan2(-dx, -dy)), blocked = shy && rel < Math.PI / 3 && foe.st !== 'windup';
      state.yaw = Math.atan2(dx, dy);
      if (careful && foe.st === 'windup' && foe.tt < 0.3 && pc.cd.dodge <= 0) fight.dodge();
      else if (d < 2.9 && !blocked && pc.canAct()) { if (arts && pc.cd.leap <= 0 && pc.sp >= 35 && fight.skill('leap')) cut = LENGTH / 60; else if (!(arts && pc.cd.arc <= 0 && pc.sp >= 25 && fight.skill('arc'))) fight.attack(); }
      const v = PACE.run * fight.moveMul() * dt; // 太遠就靠近；蟹舉鉗時繞到旁邊
      if (d > 2.4) move(state.x + dx / d * v, state.y + dy / d * v); else if (blocked) move(state.x - dy / d * v * side, state.y + dx / d * v * side);
      fight.update(dt, t); lost += Math.max(0, was - pc.hp); pc.hp = PLAYER.hp; pc.dead = false;
    }
    assert.equal(foe.st, 'dead', `${kind} 打不倒`);
    return { t: t + cut, hits, lost }; // 大招的特寫一場播一次，戰鬥暫停但玩家在等
  } finally { Math.random = real; }
}

test('一般魔物普通攻擊約十下倒；三位主角打菁英的時間約為一般的兩倍，不會更久', async () => {
  const Fight = await arena(), mean = (list, k) => list.reduce((n, d) => n + d[k], 0) / list.length;
  for (const [h, id] of ['kirito', 'asuna', 'yuuki'].entries()) for (const kind of Object.keys(FOE_STATS)) {
    assert.ok(skillName(id, 'arc') && skillName(id, 'leap'));
    for (const style of ['平砍', '劍技', '會閃']) {
      const seeds = Array.from({ length: 8 }, (_, i) => 1000 * h + i * 7 + 1), [plain, elite] = [false, true].map((e) => seeds.map((s) => duel(Fight, kind, e, s, style)));
      const long = mean(elite, 't') / mean(plain, 't');
      if (process.env.SHOW) console.log(id, kind, style, `${mean(plain, 't').toFixed(1)}s ${mean(plain, 'hits').toFixed(1)}下 -${mean(plain, 'lost').toFixed(0)}　→　${mean(elite, 't').toFixed(1)}s ${mean(elite, 'hits').toFixed(1)}下 -${mean(elite, 'lost').toFixed(0)}　${long.toFixed(2)} 倍`);
      if (style === '平砍' && !process.env.SHOW) assert.ok(mean(plain, 'hits') >= 9 && mean(plain, 'hits') <= 11, `${kind} ${mean(plain, 'hits')} 下`);
      if (!process.env.SHOW) assert.ok(long > 1.6 && long < 2.3, `${id} ${kind} ${long.toFixed(2)} 倍`);
    }
  }
});
