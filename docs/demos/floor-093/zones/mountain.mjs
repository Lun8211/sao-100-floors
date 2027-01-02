// 櫻花山：西側門 → 渣堆 → 山徑 → 礦口平台 → 主礦道。敵人的規則在 field/，走路與鏡頭在 core/walk-zone.mjs。
import * as THREE from 'three';
import { createWalkZone } from '../core/walk-zone.mjs';
import { CFG } from '../rules/config.mjs';
import { buildMountain } from '../scene/mountain-scene.mjs';
import { trail, mouthS, PLACES, BEASTS, SPOTS, CART, ORE, PAD, world as place } from '../scene/mountain-map.mjs';
import { createWild, MOVES, awake } from '../field/wild.mjs';
import { createGolem, G_MOVES, GOLEM } from '../field/golem.mjs';
import { keeps } from '../core/oath.mjs';
import { createBeasts } from '../models/beasts.mjs';
import { createGolem as buildGolem } from '../models/golem.mjs';
import { near } from '../audio/stage-music.mjs';
import { landings } from '../scene/floor-plan.mjs';
import { withStones } from '../scene/waystone.mjs';
import { createShatter } from '../core/shatter.mjs';
import { PI, max, min, round, hypot, atan2, sin, cos, smooth } from '../core/math.mjs';
let song = 'hill';
const top = p => trail.near(p.x, p.z).s,
  sees = (x, y, z, tx, ty, tz, px, pz) => [
    [x, y, z],
    [tx, ty, tz],
    [px, pz],
  ];
const VIEWS = {
  gate: sees(-208, 3, 322, -260, 2, 285, -212, 319),
  slag: sees(-252, 4, 300, -296, 1, 246, -262, 288),
  hill: sees(-316, 7, 232, -385, 58, -60, -318, 214),
  trail: sees(-352, 17, 128, -404, 26, 70, -366, 112),
  grove: sees(-404, 28, 78, -418, 26, 40, -410, 72),
  upper: sees(-352, 41, 14, -334, 48, -50, -346, 0),
  pad: sees(-353, 54, -66, -380, 54, -98, -358, -74),
  mine: sees(-393, 51.6, -112, -404, 49, -142, -396, -118),
  hall: sees(-399, 49.5, -170, -386, 47.5, -190, -398, -170),
  golem: sees(-368.5, 53, -83.5, -374.5, 53, -92.2, -362, -76),
  lizard: sees(-273.2, 2.6, 273.6, -270, 1.2, 270, -262, 288),
  wolf: sees(-417.6, 26.8, 60, -422, 25.9, 56, -404, 92),
  eater: sees(-389.5, 47.8, -184, -386, 46.9, -188, -396, -140),
  ore: sees(-365.5, 48.2, -216, -359, 46.4, -228, -364, -218),
};

const SPAWNS = { ...SPOTS, ...landings('mountain') },
  hunting = e => awake(e) && e.state !== 'return';
export const createZone = ctx => {
  const w = ctx.world;
  w.mountain ??= { gone: new Set(), golem: null, ore: false };
  return createWalkZone(ctx, {
    id: 'mountain', kind: 'field', fight: true, views: VIEWS,
    // 坑道裡只剩低音提琴與滴水聲；人偶旁邊沒有旋律，停手才聽得到大提琴
    music: (p, g) => {
      const X = g.wild.extra,
        by = near(song === 'golem', hypot(p.x - X.foe.x, p.z - X.foe.z), [21, 28]) && !X.open(),
        deep = trail.near(p.x, p.z).s > mouthS + 2,
        fight = !!g.shade?.wild;
      song = by ? 'golem' : 'hill';
      return by
        ? { id: 'golem', mix: { cello: g.time - (X.foe.hurtAt ?? -9) > 5 ? 1 : 0 } }
        : { id: 'hill', mix: { violin: deep ? 0 : fight ? 0.3 : 1, strings: deep ? 0 : 1, drip: deep ? 1 : 0 } };
    },
    build: ({ env, ctx }) => withStones(buildMountain({ env, dawn: ctx.world.cleared }), 'mountain', ctx.world.lit),
    spawns: SPAWNS, exits: [{ id: 'castle', test: p => p.x > -205.4 && p.z > 310, to: 'castle', spawn: 'west' }],
    fresh(g) {
      const s = SPAWNS[ctx.spawn] ?? SPAWNS.south;
      g.foes = [];
      g.shades = [];
      g.home = { x: s.x, z: s.z, f: PI + s.yaw };
      g.wild = createWild(BEASTS, { keep: e => trail.limit(e, 0.8), gone: w.mountain.gone });
      g.wild.extra = createGolem(w.mountain);
    },
    place: (p, t) => {
      const s = top(p);
      return t(PLACES.find(q => s < q[0])[1]);
    },
    goal: p => ['w.oreRoom', trail.length - top(p)],
    // 「朝北」鍵在這張地圖改成朝著路的方向
    ahead: p => {
      const c = trail.at(min(trail.length, top(p) + 5)),
        dx = c.x - p.x,
        dz = c.z - p.z;
      return atan2(-dx, -dz);
    },
    actors,
  });
};

function actors({ zone, env, scene, ctx, stage }) {
  const { t, flash, tr } = ctx,
    { fx, arc, S, sfx, num, say } = zone,
    H = (x, z) => zone.height(x, z),
    m = ctx.world.mountain;
  let G = null,
    glint = '',
    views = null,
    close = false;
  const golemV = buildGolem({ env }),
    shatter = createShatter(scene);
  scene.add(golemV.root);
  const all = { ...MOVES, ...G_MOVES },
    marks = Object.fromEntries(
      Object.entries(all)
        .filter(([, d]) => d.reach)
        .map(([id, d]) => {
          const g = d.lane
              ? new THREE.PlaneGeometry(d.lane * 2, d.reach).rotateX(-PI / 2).translate(0, 0, d.reach / 2)
              : new THREE.RingGeometry(
                  d.half === 180 ? 0.05 : 0.5,
                  d.reach,
                  48,
                  1,
                  PI / 2 - (d.half * PI) / 180,
                  (d.half * PI) / 90,
                ).rotateX(PI / 2),
            o = new THREE.Mesh(
              g,
              new THREE.MeshBasicMaterial({
                color: '#e08a72', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
              }),
            );
          o.visible = false;
          scene.add(o);
          return [id, o];
        }),
    );
  const ore = {
    ...ORE,
    r: 1.5, kind: 'steel',
    hit() {
      // 主線第 3 章：替布蘭特採一簍，敲三下（quest/forge.mjs）
      const q = ctx.world.ch3;
      if (q?.asked && q.ore < 3 && ctx.story.next === 'bring-ore') {
        q.ore++;
        m.ore = true;
        zone.carry.ore(q.ore);
        sfx('burst', { gain: 0.35, rate: 1.5 });
        sfx('link', { gain: 0.35, rate: 0.8 + q.ore * 0.12 });
        S.shake = max(S.shake, 0.12);
        arc.shower(ORE.x, 48.5, ORE.z, 12);
        if (q.ore < 3) return num(q.ore + '／3', ORE.x, 48.7, ORE.z, '#bfeef2', true);
        sfx('win', { gain: 0.6 });
        return say(t('q.oreFull'), t('q.oreFullSub'), 5);
      }
      if (m.ore) return;
      m.ore = true;
      sfx('win', { gain: 0.6 });
      say(t('w.oreGot'), t('w.oreGotSub'), 5);
      arc.shower(ORE.x, 48.5, ORE.z, 20);
    },
  };
  stage.props.push(
    {
      ...CART,
      r: 0.9, kind: 'steel',
      hit: () => {
        G?.wild.extra.tip(G, (g, type, o = {}) => g.events.push({ type, ...o }));
      },
    },
    ore,
  );
  const who = e => (e === 'g' ? G.wild.extra.foe : G.wild.beasts[e]),
    golemAt = () => G.wild.extra.foe;
  const ON = {
    greet: e => {
      say(t('w.' + e.kind) + (e.n > 1 ? t('w.pack', { n: e.n }) : ''), t('w.' + e.kind + 'Tip'), 4);
      sfx('salute', { gain: 0.5, rate: e.kind === 'eater' ? 0.6 : 0.9 });
    },
    tele: e => {
      sfx(e.id === 'hum' ? 'link' : e.id === 'roll' ? 'sweep' : 'refuse', { gain: 0.6 });
      const d = all[e.id],
        k = e.kind + e.id;
      if (!seen.has(k)) {
        seen.add(k);
        say(tr(d.move), tr(d.tip), 3.2);
      }
    },
    strike: e => {
      sfx(e.id === 'roll' ? 'rush' : 'strike');
      const b = who(e.i);
      if (e.id === 'quake' || e.id === 'howl') {
        S.shake = max(S.shake, 0.22);
        fx.spark(b.x, H(b.x, b.z) + 0.4, b.z, e.id === 'howl' ? '#f2b6c6' : '#9fb4c8', 2.2);
        if (e.id === 'howl') arc.shower(b.x, H(b.x, b.z) + 2.6, b.z, 30);
      }
      if (e.id === 'push') sfx('gust');
    },
    damage: e => {
      const p = G.player,
        y = H(e.x, e.z),
        k = e.kind;
      // 砍在硬殼或甲片上：劍彈開
      if (k === 'block') p.stopped = p.t;
      // 野獸的頭往劍走的方向甩，身體往後一頓（core/kick.mjs）。人偶是一整塊黑鋼，砍在盾上不動，砍到身體只震一下
      if (e.beast !== 'golem') views.struck(e.i, k, arc.way);
      else if (k !== 'block') golemV.nudge(k === 'strong' ? 1 : 0.4);
      if (e.skill && k !== 'block') S.freeze = max(S.freeze, k === 'strong' ? 0.06 : 0.04);
      sfx(k === 'block' ? 'block' : k === 'strong' ? 'strong' : 'chop');
      num(
        k === 'block' && e.dmg < 0.5 ? t('w.shielded') : round(e.dmg),
        e.x + (p.x - e.x) * 0.4,
        y + (e.tall ? 2.6 : 1.7),
        e.z + (p.z - e.z) * 0.4,
        k === 'block' ? '#8fa0b3' : k === 'strong' ? '#f0cf9a' : '#dfe6ee',
        k === 'strong',
      );
      if (k === 'block')
        fx.spark(e.x + (p.x - e.x) * 0.45, y + 1.2, e.z + (p.z - e.z) * 0.45, e.beast === 'lizard' ? '#ff9a4c' : '#5d7088', 0.7);
      else arc.hit(e, p, y, e.skill ? p.skill : 'plain', k === 'strong' || !!e.skill);
    },
    felled: e => {
      sfx('scatter');
      sfx('win', { gain: 0.35 });
      fx.spark(e.x, H(e.x, e.z) + 0.8, e.z, '#9fdcf0', 2);
      const left = G.wild.beasts.filter(b => b.group === who(e.i).group && awake(b)).length;
      if (e.lead) say(t('w.leadDown'), t('w.leadDownSub'), 3.2);
      else if (!left) say(t('w.felled', { name: t('w.' + e.kind) }), '', 2);
    },
    crash: e => {
      sfx('burst');
      S.shake = 0.3;
      fx.spark(e.x, H(e.x, e.z) + 1, e.z, '#ffd9a0', 2.4);
      say(t('w.crash'), t('w.crashSub'), 2.4);
    },
    parry: e => {
      const y = H(e.x, e.z);
      views.stopped(e.i, 'parry');
      sfx('parry');
      num(t('num.parry'), e.x, y + 2.05, e.z, '#f0cf9a', true);
      S.freeze = 0.07;
      S.shake = 0.16;
      S.slowT = 0.55;
      zone.clash();
    },
    guard: e => {
      const y = H(e.x, e.z);
      views.stopped(e.i, 'guard');
      sfx('guard');
      S.shake = 0.12;
      zone.caught('#7fb2e0', 1);
      num(
        e.lead === null
          ? t('num.guard')
          : ctx.touch
            ? t('w.guardSwipe')
            : t('num.guardEarly', { s: max(0, e.lead - CFG.guard.parry).toFixed(2) }),
        e.x,
        y + 2,
        e.z,
        '#9fc6ea',
      );
    },
    hit: e => {
      const y = H(e.x, e.z);
      sfx('hurt');
      ctx.hud.hurt();
      S.shake = 0.3;
      fx.spark(e.x, y + 1.2, e.z, '#ff8a78', 1.2);
      num('-' + e.dmg, e.x, y + 2, e.z, '#ff9d8c', true);
      say(t('w.hitBy', { move: tr(e.move) }), tr(e.tip), 2.8, true);
    },
    down: e => {
      sfx('hurt');
      sfx('scatter');
      shatter.burst(e.x, H(e.x, e.z), e.z);
      say(t('w.down'), t('w.downSub'), 3.2);
    },
    // 黑鋼騎士人偶
    golemMeet: () => {
      sfx('salute', { rate: 0.6 });
      say(t('w.golem'), t(keeps(ctx.world, 'back') ? 'oath.golemMeet' : 'w.golemMeet'), 5.5);
    },
    golemBlocks: () => say(t('w.golemBlocks'), t('w.golemBlocksSub'), 3.4),
    shieldHint: () => say(t('w.golemShield'), t('w.golemShieldSub'), 4.5),
    mistrust: () => say(t('w.mistrust'), t('w.mistrustSub'), 2.6),
    rebound: e => {
      sfx('parry', { rate: 0.7 });
      S.shake = 0.28;
      num(t('w.rebound'), e.x, H(e.x, e.z) + 2, e.z, '#ff9d8c', true);
      fx.spark(e.x, H(e.x, e.z) + 1.2, e.z, '#9fc6ea', 1.8);
    },
    pour: () => {
      sfx('burst', { gain: 0.7 });
      S.shake = 0.14;
      if (dist(golemAt(), { x: PAD.x, z: PAD.z }) < 40) say(t('w.pour'), t('w.pourSub'), 3);
    },
    refill: () => sfx('step'),
    heated: e => {
      sfx('gust', { rate: 0.7 });
      fx.spark(e.x, H(e.x, e.z) + 2.4, e.z, '#ff9a4c', 3.4);
      say(t('w.heated'), t('w.heatedSub'), 3.6);
    },
    gustWarn: () => sfx('petal', { gain: 0.5 }),
    gust: () => sfx('gust', { gain: 0.8 }),
    cracked: e => {
      sfx('burst');
      sfx('parry', { rate: 0.6 });
      S.shake = 0.34;
      fx.spark(e.x, H(e.x, e.z) + 2.6, e.z, '#cfeaff', 4);
      say(t('w.cracked'), t('w.crackedSub'), 3.6);
    },
    mended: () => say(t('w.mended'), t('w.mendedSub'), 2.6),
    golemKneel: () => {
      sfx('salute', { rate: 0.5 });
      say(t('w.kneel'), t('w.kneelSub'), 3.4);
    },
    rockWarn: () => {
      sfx('roots', { gain: 0.7 });
      say(t('w.rock'), t('w.rockSub'), 2.2);
    },
    rockFall: e => {
      sfx('burst');
      S.shake = 0.36;
      G.wild.extra.falling = { ...e, t: 0 };
      fx.spark(e.x, H(e.x, e.z) + (e.safe ? 5.4 : 0.6), e.z, '#c9b8a0', 3);
    },
    sheltered: e => {
      sfx('guard', { rate: 0.6 });
      say(t('w.sheltered', e), t('w.shelteredSub'), 3);
    },
    golemYield: e => {
      sfx('win', { gain: 0.6 });
      say(t('w.golemYield'), t(e.oath ? 'oath.golem' : 'w.golemYieldSub'), 5);
    },
    golemDown: e => {
      sfx('win', { gain: 0.7 });
      sfx('burst');
      S.shake = 0.4;
      fx.spark(e.x, H(e.x, e.z) + 2, e.z, '#9fdcf0', 4);
      say(t('w.golemDown'), t('w.golemDownSub'), 5);
      // 打破它才拿得到古代黑鋼片；讓它讓路的，由布蘭特補一份（quest/forge.mjs）
      plate = 5.4;
    },
  };
  let seen = new Set(),
    plate = 0; // 再幾秒說拿到黑鋼片（等上一句說完）。離開這張地圖就不說了
  const dist = (a, b) => hypot(a.x - b.x, a.z - b.z);
  const old = stage.update;
  stage.update = o => old({ ...o, golem: G?.wild?.extra });
  return {
    // 主線第 3 章：採了幾塊、採滿了就回去
    quest() {
      const q = ctx.world.ch3;
      if (!q?.asked || ctx.story?.next !== 'bring-ore' || ctx.world.cleared) return null;
      return q.ore < 3 ? t('q.goal.ore', { n: q.ore }) : t('q.goal.back');
    },
    get beasts() {
      return views;
    },
    golem: golemV,
    begin(g) {
      G = g;
      seen = new Set();
      glint = '';
      views ??= createBeasts({ parent: scene, env, list: g.wild.beasts, height: H });
      g.wild.beasts.forEach((e, i) => {
        views.views[i].e = e;
      });
      close = false;
    },
    event: e => ON[e.type]?.(e),
    // 盯上你的野獸；人偶守著坑口，還沒動手時畫成空心
    marks: g => [
      ...g.wild.beasts.filter(hunting).map(e => ({ x: e.x, z: e.z, kind: 'foe' })),
      ...(g.wild.extra.open()
        ? []
        : [{ x: g.wild.extra.foe.x, z: g.wild.extra.foe.z, kind: g.wild.extra.foe.provoked ? 'foe' : 'still' }]),
    ],
    hot: g => g.wild.beasts.some(hunting) || !!g.wild.extra.close(g),
    label: foe =>
      foe.golem
        ? { name: t('w.golem') + (foe.crack > 0 ? t('w.isCracked') : foe.hot > 0 ? t('w.isHot') : ''), hp: foe.hp / foe.max }
        : {
            name:
              (foe.lead ? t('w.lead1') : '') +
              t('w.' + foe.kind) +
              (foe.state === 'tele' || foe.state === 'strike' ? t('w.dot') + tr(foe.mv.move) : ''),
            hp: foe.hp / foe.max,
          },
    copied: () => null,
    // 野獸就在附近，先把劍拔出來（core/walk-zone.mjs）
    wary: (p, g) =>
      !!g.shade || (g.wild?.beasts ?? []).some(e => !['dead', 'flee'].includes(e.state) && Math.hypot(p.x - e.x, p.z - e.z) < 16),
    update(dt, g, clock, foe) {
      if (G !== g) this.begin(g);
      const p = g.player;
      views.update(dt, clock, p);
      shatter.update(dt, flash.calm);
      if (plate > 0 && (plate -= dt) <= 0) say(t('q.gotPlate'), t('q.gotPlateDrop'), 4.5);
      const X = g.wild.extra,
        e = X.foe,
        on = hypot(p.x - e.x, p.z - e.z) < 95;
      X.over = hypot(p.x - e.x, p.z - e.z) < GOLEM.shelter;
      if (X.falling) X.falling.t += dt;
      golemV.root.visible = golemV.world.visible = on;
      if (on) golemV.draw(e, dt, clock, PAD.y, p);
      for (const o of Object.values(marks)) o.visible = false;
      for (const b of [...g.wild.beasts, e]) {
        const o = b.mv && marks[b.id];
        if (!o || (b.state !== 'tele' && !(b.state === 'strike' && b.t < 0.14))) continue;
        const s = b.mv.shift;
        if (s && b.state === 'tele' && b.t / b.dur < s.to) continue;
        const q = b.state === 'tele' ? b : (b.from ?? b);
        o.visible = true;
        o.position.set(q.x, H(q.x, q.z) + 0.16, q.z);
        o.rotation.set(-atan2(H(q.x + sin(b.f) * 2, q.z + cos(b.f) * 2) - H(q.x, q.z), 2), b.f, 0, 'YXZ');
        o.material.opacity = b.state === 'tele' ? 0.07 + 0.27 * smooth(b.t / b.dur) : 0.5;
      }
      const act = foe?.mv && foe.state === 'tele' && foe.mv.parried ? foe : null,
        left =
          act && !(act.mv.shift && act.t / act.dur < act.mv.shift.to)
            ? act.dur - act.t + act.mv.hits[0][0] - 0.1 - CFG.guard.cue
            : 9,
        show = !!act && left < 0.9;
      fx.cueAt(show, left, v =>
        v.set(act.x + (p.x - act.x) * 0.25, H(act.x, act.z) + (act.golem ? 2.2 : 1), act.z + (p.z - act.z) * 0.25),
      );
      if (show && left <= 0) {
        const id = act.i + '.' + act.teleId;
        if (glint !== id) {
          glint = id;
          sfx('glint');
        }
      }
      if (zone.S.on && !close && hypot(p.x - ORE.x, p.z - ORE.z) < 7) {
        close = true;
        if (!m.ore) say(t('w.ore'), t('w.oreSub'), 4);
      }
    },
    report: () =>
      `櫻花山 ${round(S.dist)} m，倒下 ${G.stats.falls} 次，打倒 ${m.gone.size}／${BEASTS.length}，人偶：${{ beaten: '打倒', yielded: '讓路' }[m.golem] ?? '還在守'}，礦石：${m.ore ? '有' : '沒有'}`,
    // 測試用：依序跳到下一處
    skip() {
      const g = G,
        e = g.wild.beasts.find(b => !m.gone.has(b.i)),
        go = (x, z) => {
          Object.assign(g.player, { x, z, hp: g.player.max, state: 'free', knock: null });
          zone.home();
          Object.assign(g.player, { x, z });
          S.cx = x;
          S.cz = z;
        };
      if (e && e.i < 5) {
        for (const b of g.wild.beasts)
          if (b.group === e.group) {
            b.state = 'dead';
            b.t = 9;
            m.gone.add(b.i);
          }
        g.shade = null;
        const c = trail.at(top(e.home) + 10);
        go(c.x, c.z);
      } else if (!g.wild.extra.open()) {
        m.golem = 'yielded';
        g.wild.extra = createGolem(m);
        g.shade = null;
        const c = place(-2, 3);
        go(c.x, c.z);
      } else return false;
      return true;
    },
    dispose() {
      views?.dispose();
      golemV.drop();
    },
  };
}
