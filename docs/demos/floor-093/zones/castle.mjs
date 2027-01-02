// 守誓騎士城：安全圈。走路、鏡頭、按鍵與其他地圖相同；可以揮劍，但沒有東西會受傷。
import { createStage } from '../quest/stage.mjs';
import { createGate } from '../quest/gate.mjs';
import { createStreet } from '../quest/street.mjs';
import { createWalkZone } from '../core/walk-zone.mjs';
import { buildCastle } from '../scene/castle-scene.mjs';
import { PLACES, SHAPES, PORTAL, TOMBS, VOWS, GUARDS, ANVIL, SMITH, LAMPS, TREES, within } from '../scene/castle-map.mjs';
import { landings } from '../scene/floor-plan.mjs';
import { withStones } from '../scene/waystone.mjs';
import { setHouses } from '../ui/atlas-draw.mjs';
import { pose } from '../core/env.mjs';
import { OATHS, swear } from '../core/oath.mjs';
import { quality } from '../core/env.mjs';
import { inSteps } from '../core/steps.mjs';
import { createGuards } from '../models/guards.mjs';
import { createSmith } from '../models/smith.mjs';
import { createForge } from '../quest/forge.mjs';
import { near as within2 } from '../audio/stage-music.mjs';
import { xmasOn } from '../season/day.mjs';
import { PI, hypot, round, min, smooth } from '../core/math.mjs';
const byId = Object.fromEntries(SHAPES.map(s => [s.id, s]));
const placeOf = p => PLACES.find(([id]) => within(byId[id], p.x, p.z))?.[1] ?? 'w.city';
const VIEWS = {
  overview: [
    [0, 46, 470],
    [0, 4, 300],
  ],
  plaza: [
    [9, 3.2, 344],
    [0, 4, 318],
    [0, 330],
  ],
  forge: [
    [-116, 3, 328],
    [-140, 4, 319],
    [-126, 326],
  ],
  smith: [
    [-125.6, 1.75, 321.2],
    [-128, 1.05, 322.5],
    [-120, 318],
  ],
  west: [
    [-176, 2.7, 320],
    [-198, 4, 320],
    [-170, 324],
  ],
  northwest: [
    [-196, 13, 336],
    [-300, 24, 150],
    [-190, 322],
  ],
  grave: [
    [95, 3.4, 215],
    [95, 2, 190],
    [95, 208],
  ],
  lookout: [
    [46, 10.4, 499],
    [40, 3, 560],
    [48, 504],
  ],
  south: [
    [0, 3, 500],
    [0, 7, 400],
    [0, 490],
  ],
  north: [
    [0, 3, 172],
    [0, 8, 122],
    [0, 165],
  ],
};

// 鍛造區與墓園有自己的曲子。打贏團長之後鎚聲停下，〈無火之窗〉補上句尾的兩個音
let zoneSong = 'city';
const song = (p, w) => {
  const forge = !w.cleared && within2(zoneSong === 'forge', hypot(p.x + 128, p.z - 320), [26, 34]),
    grave = within2(zoneSong === 'grave', hypot(p.x - 95, p.z - 198), [23, 30]);
  zoneSong = forge ? 'forge' : grave ? 'grave' : 'city';
  return zoneSong;
};
export const createZone = inSteps(function* (ctx) {
  return yield* createWalkZone.steps(ctx, {
    id: 'castle', kind: 'safe', fight: false,
    music: (p, g, zone) =>
      zone.xmas?.song ? { id: 'carol', fade: 1 } : { id: song(p, ctx.world), mix: { answer: ctx.world.cleared ? 1 : 0 } },
    views: VIEWS,
    build: inSteps(function* ({ env, ctx }) {
      const city = yield* buildCastle.steps({ env, dawn: ctx.world.cleared });
      yield;
      return withStones(city, 'castle', ctx.world.lit);
    }),
    spawns: {
      gate: { x: 0, z: 311.8, yaw: 0 }, south: { x: 0, z: 534, yaw: 0 }, north: { x: 0, z: 128, yaw: PI },
      plaza: { x: 0, z: 334, yaw: 0 }, west: { x: -196, z: 320, yaw: -PI / 2 },
      ...landings('castle'),
    },
    exits: [
      { id: 'avenue', test: p => p.z < 120.5, to: 'avenue', spawn: 'south' },
      { id: 'mountain', test: p => p.x < -200.5, to: 'mountain', spawn: 'south' },
    ],
    place: (p, t) => t(placeOf(p)),
    goal: p => (p.z < 505 && Math.abs(p.x) < 31 ? ['w.northGate', p.z - 120] : null),
    actors: inSteps(function* ({ zone, env, scene, stage }) {
      const guards = yield* createGuards.steps({ env, scene, spots: GUARDS, stand: stage.stand, low: quality.low }),
        smith = yield* createSmith.steps({ env, scene, ...SMITH, low: quality.low }),
        { say, sfx } = zone,
        w = ctx.world,
        // 主線：對話怎麼進行在 quest/stage.mjs。第 1 章，艾芮站在北城門（quest/gate.mjs）
        folks = (zone.folk = createStage({ zone, ctx })),
        gate = yield* createGate.steps({ zone, env, scene, stand: stage.stand, ctx, low: quality.low, stage: folks }),
        // 第 2 章：露米娜、四扇窗、傍晚回城的席格（quest/street.mjs）
        street = yield* createStreet.steps({
          zone, env, scene, stand: stage.stand, ctx, low: quality.low, stage: folks, gate, plan: stage.plan,
          things: [...LAMPS, ...TREES], prune: stage.prune,
        });
      // 第 3 章：布蘭特、薇絲娜（quest/forge.mjs）。布蘭特在的時候，鎚聲由他的手決定
      const forge = yield* createForge.steps({
        zone, env, scene, stand: stage.stand, ctx, low: quality.low, stage: folks, smith,
      });
      Object.assign(folks, { gate, street, forge }); // 檢查用
      const walls = stage.limit;
      // 不會從人身上穿過去
      stage.limit = p => {
        for (const [o, r] of [...gate.solid, ...street.solid, ...forge.solid]) {
          const d = hypot(p.x - o.x, p.z - o.z);
          if (d >= r || d < 1e-4) continue;
          p.x = o.x + ((p.x - o.x) * r) / d;
          p.z = o.z + ((p.z - o.z) * r) / d;
        }
        return walls(p); // 聖誕點燈會接著用回傳的位置（season/xmas.mjs）
      };
      let near = -1,
        lit = [-2, 0, false],
        spot = null;
      setHouses(stage.plan);
      // 聖誕點燈：只有那幾天才載入，載好了才接上來。載不到就是平常的城
      let xmas = null;
      if (xmasOn(Date.now(), location.search))
        import('../season/xmas.mjs')
          .then(m => m.createXmas({ zone, root: scene, stage, env, ctx, low: quality.low }))
          .then(x => (zone.dead ? x?.dispose() : (zone.xmas = xmas = x)))
          .catch(e => console.warn('[floor-093] 聖誕點燈沒有載到，城照常', e));
      const folk = [...GUARDS.map(([x, z]) => ({ x, z, kind: 'folk' })), { x: SMITH.x, z: SMITH.z, kind: 'folk' }];
      stage.kindle(w.gate ? 1 : 0);
      zone.kindle = v => stage.kindle(v); // 標題畫面按下進入時，門先亮一次
      // 從轉移門走出來。規格 README 開頭：「街上的人都停下來，看著你身後的門。它從來沒有亮過。」
      // 鏡頭先在前面看著他和亮著的門，再繞回背後；玩家一動就快轉
      zone.arrive = () => {
        w.gate = true;
        stage.kindle(1);
        zone.perform({
          from: { x: 0, z: 317.6 }, to: { x: 0, z: 311.8, f: PI }, walk: 2.2, spin: [PI, 1.1, 3.3], dur: 3.3, bare: true,
          skip: true, at: [[0.3, () => say(ctx.t('w.gateOn'), ctx.t('w.gateOnSub'), 4)]],
        });
      };
      // 立誓：走到門塔前，把左手按在誓詞板上。碰到黑鋼的那一刻才算立下
      const stand = pose({
          hy: -0.03, lean: 0.05, lx: 0.27, ly: 0.84, lz: 0.04, rx: -0.3, ry: 0.84, rz: 0.1, dx: -0.15, dy: -0.6, dz: -0.7,
        }),
        touch = pose({
          hy: -0.03, lean: 0.12, twist: -0.18, nod: 0.26, lx: 0.3, ly: 1.45, lz: 0.5, rx: -0.3, ry: 0.82, rz: 0.06, dx: -0.15,
          dy: -0.7, dz: -0.62, lfz: 0.12, rfz: -0.1,
        });
      zone.vow = {
        // 離誓詞板幾公尺，不在旁邊就是無限遠。艾芮站得近，誰比較近就先和誰互動
        get gap() {
          const p = zone.game.player;
          return spot ? hypot(p.x - spot.x, p.z - spot.z) : Infinity;
        },
        get near() {
          return zone.S.on && !zone.S.act && zone.game.player.state === 'free' && !folks.near && !folks.busy && !gate.lesson.on
            ? spot
            : null;
        },
        // at：在哪一塊誓詞板前；end：手放下來之後接著做什麼（給了就不把操作還給玩家，由它接手）
        swear(id, done, { at: v = spot, end } = {}) {
          if (!v) return false;
          const late = end ? 0.55 : 0; // 從艾芮身邊走過去，路遠一點
          zone.perform({
            to: { ...v, f: PI },
            walk: end ? 1.1 : 0.55,
            dur: end ? Infinity : 3.9,
            cut: !!end,
            pose: t => (t > late + 0.75 && t < late + 3.3 ? [touch, 7] : [stand, 6]),
            view: [
              // 東側的門塔旁邊靠著門閂，鏡頭站過去一點
              [v.x - (v.x > 0 ? 0.85 : 1.35), 1.5, v.z + 2.75],
              [v.x + 0.02, 1.86, v.z - 0.5],
            ],
            at: [
              [
                late + 1.15,
                () => {
                  swear(w.oath, id);
                  sfx('salute', { gain: 0.7 });
                  sfx('glint', { gain: 0.3, rate: 0.7 });
                  zone.fx.spark(v.x - 0.3, 1.45, v.z - 0.5, '#bff5ec', 0.7);
                  say('花開一日，便守一日', ctx.t('oath.sworn', { name: ctx.t('oath.' + id) }), 3.4);
                  done?.();
                },
              ],
              ...(end ? [[late + 3.7, end]] : []),
            ],
          });
          return true;
        },
      };
      return {
        guards,
        label: () => null,
        marks: () => [...folk, gate.marks, ...street.marks, ...forge.marks],
        begin: () => {
          folks.reset();
          gate.reset();
          street.reset();
          forge.reset();
        },
        event: e => gate.event(e),
        petals: (dt, n) => (street.indoors ? 0 : gate.petals(dt, n)),
        quest: () => gate.goal() ?? street.goal() ?? forge.goal(),
        update(dt, g, clock) {
          const p = g.player;
          xmas?.update(dt, p, clock);
          guards.update(dt, clock, p, w.cleared);
          gate.update(dt, clock, p);
          street.update(dt, clock, p);
          forge.update(dt, clock, p);
          if (smith.update(dt, p, ctx.music?.beat ?? (clock * 76) / 60, w.cleared) && hypot(p.x - ANVIL.x, p.z - ANVIL.z) < 30)
            zone.fx.spark(ANVIL.x, 0.95, ANVIL.z, '#ffb56a', 0.5);
          if (!w.gate && zone.S.on && hypot(p.x - PORTAL.x, p.z - PORTAL.z) < 9) {
            w.gate = true;
            sfx('wake');
            say(ctx.t('w.gateOn'), ctx.t('w.gateOnSub'), 4);
          }
          if (w.gate && stage.gate < 1) stage.kindle(Math.min(1, stage.gate + dt / 2.4));
          spot = VOWS.find(v => hypot(p.x - v.x, p.z - v.z) < 2.3) ?? null;
          // 主線會由艾芮帶他立誓，還沒問過他之前不用另外說明
          if (!w.oath.id && !w.vowSeen && zone.S.on && p.z < 141 && ctx.story.next !== 'take-oath') {
            w.vowSeen = true;
            say(ctx.t('oath.gate'), ctx.t(ctx.touch ? 'oath.gateTouch' : 'oath.gateSub'), 4.5);
          }
          {
            const o = w.oath,
              id = OATHS.indexOf(o.id),
              fresh = id !== lit[0] || o.broken !== lit[2],
              k = fresh ? 0 : lit[1];
            if (fresh || k < 1) {
              lit = [id, lit[0] === -2 ? 1 : min(1, k + dt / 0.9), o.broken];
              stage.vows(id, smooth(lit[1]), o.broken);
            }
          }
          const i = TOMBS.findIndex(t => hypot(p.x - t.x, p.z - t.z) < 2.1);
          if (i !== near) {
            near = i;
            if (i >= 0 && zone.S.on && TOMBS[i].carved && hypot(p.x - 95, p.z - 198) > 16 && !w.oathRead) {
              w.oathRead = true;
              ctx.music?.cue('oath-full');
            }
            if (i >= 0 && zone.S.on)
              TOMBS[i].carved && hypot(p.x - 95, p.z - 198) > 16
                ? say(ctx.t('w.back'), ctx.t('w.backSub'), 4.5)
                : say(
                    TOMBS[i].carved ? '花開一日，便守一日' : ctx.t('w.oath'),
                    TOMBS[i].carved ? ctx.t('w.oath') : ctx.t('w.blank'),
                    3.4,
                  );
          }
        },
        report: () => `守誓騎士城 ${round(zone.S.dist)} m，守軍 ${guards.count} 名`,
        dispose: () => {
          zone.dead = true;
          xmas?.dispose();
          folks.reset();
          street.dispose();
          forge.dispose();
          gate.dispose();
          guards.dispose();
          smith.dispose();
        },
      };
    }),
  });
});
