// 主線第 3 章〈黑鋼與鎖鏈〉在鍛造區的部分（quests/quest-main-bloom-day.md 第 3 章）：
//   去之前：布蘭特看了一眼玩家的劍，要一簍礦石；薇絲娜來檢查風門，繞開爐邊的毯子，用手背試了一下。
//   回來：他夾起燒紅的鎖環，說出這十二年打的是什麼，接著打。手肘抬高，鎚子自己落下去，每一下都一樣重（團長終招的第 11 劍「搖籃曲」）。
// 山上採礦的部分在 zones/mountain.mjs。對話怎麼進行在 stage.mjs，小東西在 forge-props.mjs。
import * as THREE from 'three';
import { createPerson } from './cast.mjs';
import { createMark } from './mark.mjs';
import { buildBasket, buildBlanket, buildLink, buildVent } from './forge-props.mjs';
import { buildForgeKeeper, STAND as B_STAND } from '../models/forge-keeper.mjs';
import { buildPipeKeeper, STAND as V_STAND } from '../models/pipe-keeper.mjs';
import { ANVIL, FURNACE } from '../scene/castle-map.mjs';
import { hypot, sin, cos, min, PI, smooth, ease, mix } from '../core/math.mjs';
import { inSteps } from '../core/steps.mjs';

/* ---------- 位置 ---------- */
const POST = { x: ANVIL.x, z: ANVIL.z + 0.98, face: PI }, // 站在鐵砧南邊，面向北
  // 鋪在爐口南邊的地上，和爐壁平行
  BLANKET = { x: FURNACE.x + 3.6, z: FURNACE.z + 4.7, ry: PI / 2 },
  PIPE = { x: FURNACE.x + 1, z: FURNACE.z - 4.6, r: 0.5 }, // 爐子北側那根直管（scene/castle-scene.mjs）
  VENT = (ry => ({ x: PIPE.x + sin(ry) * (PIPE.r + 0.02), z: PIPE.z + cos(ry) * (PIPE.r + 0.02), ry }))(PI * 0.64),
  // 薇絲娜走的路：由南邊的小路進來，在看得見毯子的地方停下；改從鐵錠堆外側、爐子前面繞到北側
  COME = [
    { x: -136.2, z: 335.8 },
    { x: -135.9, z: 329.3 },
    { x: -133.3, z: 329 },
    { x: -131.9, z: 325.4 },
    { x: -133.6, z: 318.6 },
    { x: -134.8, z: 316.3 },
  ],
  // 站到手背碰得到風門的地方：離 0.5 公尺，往旁邊讓 0.09，左手剛好在葉片上
  AT_VENT = {
    x: VENT.x + sin(VENT.ry) * 0.5 + cos(VENT.ry) * 0.09, z: VENT.z + cos(VENT.ry) * 0.5 - sin(VENT.ry) * 0.09,
    face: VENT.ry + PI,
  },
  NEAR_VENT = { x: AT_VENT.x + sin(VENT.ry) * 1.7 - cos(VENT.ry) * 0.5, z: AT_VENT.z + cos(VENT.ry) * 1.7 + sin(VENT.ry) * 0.5 },
  LEAVE = [
    { x: -136, z: 316 },
    { x: -131.4, z: 315.6 },
    { x: -124.6, z: 317.8 },
    { x: -112, z: 319.4 },
  ];

/* ---------- 姿勢 ---------- */
// 打鐵：UP 手肘抬得比肩高，鎚頭在腦後；DOWN 鎚子自己落在砧上，身體只跟著沉一點
const WORK = {
    hy: -0.05, lean: 0.17, nod: 0.36, lfx: 0.2, lfz: 0.14, rfx: -0.2, rfz: -0.12, lfa: 0.3, rfa: -0.35, lx: 0.18, ly: 1.06,
    lz: 0.43, le: 0.45,
  },
  UP = { ...WORK, lean: 0.05, twist: -0.4, nod: 0.24, rx: -0.4, ry: 1.56, rz: 0.06, re: 0.9, dx: 0.06, dy: 0.8, dz: -0.6 },
  DOWN = { ...WORK, hy: -0.1, lean: 0.3, twist: 0.14, rx: -0.1, ry: 1.04, rz: 0.46, re: 0.3, dx: 0.02, dy: -0.1, dz: 1 },
  LISTEN = { ...B_STAND, nod: 0.1 },
  // 夾起鎖環：左手的火鉗往前抬高，看著它
  HOLD = {
    ...B_STAND, rx: -0.33, ry: 0.86, rz: 0.12, dx: -0.1, dy: -0.95, dz: 0.2, re: 0.1, lx: 0.17, ly: 1.1, lz: 0.36, le: 0.3,
    nod: 0.3, lean: 0.05, twist: -0.06,
  };
// 薇絲娜：手背貼在風門上
const FEEL = { ...V_STAND, lx: 0.13, ly: 1.19, lz: 0.385, le: -0.2, lean: 0.06, nod: 0.24, lfz: 0.08, rfz: -0.08 },
  LOOK_DOWN = { ...V_STAND, nod: 0.5, lean: 0.05 };
const blend = (a, b, k) => {
  const o = {};
  for (const n of new Set([...Object.keys(a), ...Object.keys(b)])) o[n] = mix(a[n] ?? 0, b[n] ?? 0, k);
  return o;
};
// 照配樂〈只為鎖鏈〉的拍子，每兩拍一鎚（76 BPM，約 1.6 秒）：落鎚的那一刻對著鋼琴的低音。
// 一鎚分成：讓聲音走完、慢慢抬起來、停一下、鎚子自己落下去
const EVERY = 2,
  PART = { rest: 0.14, up: 0.66, fall: 0.88 };

export const createForge = inSteps(function* ({ zone, env, scene, stand, ctx, low, stage, smith }) {
  const { S, say: tell, sfx } = zone,
    { t, story, world: w } = ctx,
    { me, play, wait, meet, look, say, ask } = stage,
    H = stand,
    mark = createMark({ parent: scene, calm: () => ctx.flash.calm }),
    blanket = buildBlanket(),
    vent = buildVent({ env }),
    link = buildLink({ env }),
    full = buildBasket({ env }); // 交出去的那一簍，放在鐵砧旁邊
  blanket.root.position.set(BLANKET.x, H(BLANKET.x, BLANKET.z), BLANKET.z);
  blanket.root.rotation.y = BLANKET.ry;
  vent.root.position.set(VENT.x, H(VENT.x, VENT.z) + 1.28, VENT.z);
  vent.root.rotation.y = VENT.ry;
  full.root.position.set(ANVIL.x + 1.7, H(ANVIL.x + 1.7, ANVIL.z + 1.5) + 0.195, ANVIL.z + 1.5);
  full.root.rotation.y = 0.8;
  full.root.fill(3);
  full.root.name = 'quest-basket-down';
  scene.add(blanket.root, vent.root, link.mesh, full.root);
  yield;
  full.root.visible = false;

  const cast = {},
    need = who =>
      (cast[who] ??=
        who === 'brandt'
          ? createPerson({ f: buildForgeKeeper({ env, low }), scene, stand, post: POST, idle: LISTEN, name: 'brandt', near: 60 })
          : createPerson({
              f: buildPipeKeeper({ env, low }),
              scene,
              stand,
              post: { ...COME[0], face: PI }, idle: V_STAND, pace: 1.55, name: 'vesna', near: 60,
            })),
    // off 還沒輪到 → meet 等玩家來 → ore 上山 → back 帶著礦石回來 → over
    turn = () =>
      story.passed('bring-ore')
        ? 'over'
        : story.next !== 'bring-ore'
          ? 'off'
          : !w.ch3?.asked
            ? 'meet'
            : w.ch3.ore >= 3
              ? 'back'
              : 'ore';
  let phase = 'off',
    nth = -1, // 打到第幾鎚
    hits = 0,
    time = 0,
    working = false,
    raised = 0, // 鎚子抬到幾成
    heat = 0.75, // 砧上那一節多紅
    want = 0.75,
    held = 0; // 鎖環夾起來幾成
  // 場景裡本來就擺在砧上的那一節（scene/forge-yard.mjs）：布蘭特在的時候換成會被夾起來的這一節
  const prop = scene.getObjectByName('hot-link');
  const B = () => cast.brandt,
    tall = () => ctx.camera.aspect < 1,
    y0 = H(ANVIL.x, ANVIL.z),
    // 鎖環躺在砧上的位置；火鉗夾著靠他的那一邊
    LYING = new THREE.Vector3(ANVIL.x + 0.04, y0 + 0.905, ANVIL.z),
    EDGE = new THREE.Vector3(ANVIL.x + 0.02, y0 + 0.915, ANVIL.z + 0.06);

  /* ---------- 打鐵 ---------- */
  // 每一鎚都一樣重、一樣慢。回傳 true 是這一格剛好落鎚。沒有配樂的時候用時鐘數拍子
  function hammer() {
    const b = (ctx.music?.beat ?? (time * 76) / 60) / EVERY,
      n = Math.floor(b),
      k = b - n,
      lift =
        k < PART.rest
          ? 0
          : k < PART.up
            ? smooth((k - PART.rest) / (PART.up - PART.rest))
            : k < PART.fall
              ? 1
              : 1 - ((k - PART.fall) / (1 - PART.fall)) ** 2,
      hit = n !== nth && nth >= 0;
    raised = lift;
    B().act(blend(DOWN, UP, lift), 40);
    nth = n;
    return hit;
  }
  function clang() {
    hits++;
    zone.fx.spark(ANVIL.x, y0 + 0.95, ANVIL.z, '#ffb56a', 0.8);
    sfx('block', { gain: 0.26, rate: 0.62 });
    heat = min(1, heat + 0.05);
  }
  // 打鐵的時候左手的火鉗夾著砧上的鎖環，停手就垂下來
  const resume = () => {
    working = true;
    B().figure.reach = EDGE;
    nth = -1;
    B().face(null);
  };
  const rest = (p = LISTEN) => {
    working = false;
    B().figure.reach = null;
    B().act(p, 5);
  };
  // 等他打完 n 鎚
  const blows = n => {
    resume();
    const to = hits + n;
    return stage.until(ok => {
      const step = () => (hits < to && !zone.dead ? setTimeout(step, 30) : setTimeout(ok, 700));
      step();
    });
  };

  /* ---------- 鏡頭 ---------- */
  const eye = (x, h, z) => [x, y0 + h, z],
    // 打鐵、夾鎖環都從爐火那一側（西北邊）拍：火光照在他臉上，玩家站在另一邊，不會擋住
    ANVIL_SHOT = () =>
      tall()
        ? [eye(ANVIL.x - 1.75, 1.42, ANVIL.z - 1.7), eye(ANVIL.x + 0.12, 1.1, ANVIL.z + 0.45), 54]
        : [eye(ANVIL.x - 1.95, 1.36, ANVIL.z - 1.3), eye(ANVIL.x + 0.25, 1.16, ANVIL.z + 0.5), 42];

  /* ---------- 去之前 ---------- */
  async function first() {
    const A = need('brandt');
    need('vesna');
    // 他沒有停手，只看了一眼玩家的劍
    const near = meet(A, { base: PI / 2 + 0.35, spread: 0.5, shot: 'both', high: 1.72 });
    await wait(near * 0.8);
    await say('brandt', 'q.brandt.last');
    rest();
    A.face(me());
    look('her');
    await ask('brandt', 'q.brandt.ore', ['q.me.sword']);
    // 鐵燒紅了，他轉回去接著打
    want = 1;
    look(ANVIL_SHOT());
    resume();
    await say('brandt', 'q.brandt.hot');
    stage.close();
    await vesna();
    w.ch3 = { ...w.ch3, asked: true, ore: w.ch3?.ore ?? 0 };
    zone.carry.basket(true);
    zone.carry.ore(w.ch3.ore);
    sfx('link', { gain: 0.3, rate: 0.9 });
    phase = 'ore';
    tell(t('q.gotBasket'), t('q.gotBasketSub'), 5);
  }
  // 薇絲娜來檢查風門：看見毯子，從爐子另一邊繞過去。這一段沒有人說話
  async function vesna() {
    const V = need('vesna');
    V.show(true);
    V.put({ ...COME[0], face: PI });
    V.go(COME.slice(1, 2), 1.55);
    look(
      tall() ? [eye(-131.6, 1.7, 325.6), eye(-136.1, 0.95, 331.2), 56] : [eye(-131.2, 1.6, 325.8), eye(-136.1, 0.95, 331), 44],
    );
    await stop(V);
    V.act(LOOK_DOWN, 4);
    V.face(BLANKET);
    await wait(0.3);
    look(
      tall()
        ? [eye(-134.9, 1.3, 327.3), eye(-135.92, 1.36, 329.3), 40]
        : [eye(-135.3, 1.32, 327.45), eye(-135.9, 1.4, 329.3), 32],
    );
    await wait(1.5);
    // 越過她的手臂，看到她看見的：一條小孩尺寸的毯子，鋪得很平
    look(
      tall()
        ? [eye(-134.63, 1.5, 330.46), eye(-137.93, 0.6, 324.97), 46]
        : [eye(-134.75, 1.3, 330.5), eye(-137.2, 0.3, 325.1), 26],
    );
    await wait(2.3);
    // 她走開，畫面裡只剩那條毯子
    V.act(V_STAND, 4);
    V.face(null);
    V.go(COME.slice(2), 1.9);
    await wait(1.5);
    // 毯子在左邊，她往右邊繞，從爐火前面走過去
    look(
      tall() ? [eye(-125.8, 1.9, 325.6), eye(-136.5, 1.2, 323.4), 60] : [eye(-127.3, 1.8, 325.6), eye(-136.6, 1.1, 322.8), 46],
    );
    await wait(4.3);
    const s = VENT.ry,
      side = (u, v, h) => [VENT.x + sin(s) * u + cos(s) * v, y0 + h, VENT.z + cos(s) * u - sin(s) * v];
    look(tall() ? [side(1.55, -1.5, 1.5), side(0.28, 0.04, 1.2), 52] : [side(1.35, -1.75, 1.48), side(0.6, 0.1, 1.27), 34]);
    // 換鏡頭的時候她已經快到了，不用空等她走完
    V.put({ ...NEAR_VENT, face: VENT.ry + PI });
    V.go([AT_VENT], 1.55);
    await stop(V);
    V.post = AT_VENT;
    await say('brandt', 'q.brandt.new');
    V.act(FEEL, 5);
    V.figure.feel = 1;
    await wait(1.3);
    await say('vesna', 'q.vesna.leak');
    stage.close();
    V.act(V_STAND, 4);
    V.figure.feel = 0;
    await wait(0.5);
    V.go(LEAVE, 1.7);
  }
  // 等一個人走到
  const stop = A =>
    stage.until(ok => {
      const step = () => (A.walking && !zone.dead ? setTimeout(step, 60) : ok());
      step();
    });

  /* ---------- 回來 ---------- */
  async function last() {
    const A = need('brandt'),
      near = meet(A, { base: PI / 2 + 0.35, spread: 0.5, shot: 'both', high: 1.72 });
    await wait(near * 0.8);
    rest();
    A.face(me());
    // 人偶讓了路：古代黑鋼片要打破它才有，所以由他補一份（npcs/npc-blacksmith.md）
    const gift = w.mountain?.golem === 'yielded',
      down = () => {
        zone.carry.basket(false);
        full.root.visible = true;
        sfx('chop', { gain: 0.3, rate: 0.6 });
      };
    if (gift) {
      await say('brandt', 'q.brandt.there');
      // 換到他的臉，簍子放下的那一格就不在畫面裡
      look('her');
      down();
      await ask('brandt', 'q.brandt.passed', ['q.me.sword']);
    } else {
      await ask('brandt', 'q.brandt.there', ['q.me.sword']);
      down();
    }
    stage.close();
    // 他把燒紅的鎖環從爐裡夾起來
    A.face(null);
    want = 1;
    A.act(HOLD, 3.2);
    held = 0.001;
    look(ANVIL_SHOT());
    sfx('gust', { gain: 0.25, rate: 1.4 });
    await wait(1.5);
    // 鎖環要整個露在對話框上面
    look(
      tall()
        ? [eye(ANVIL.x - 1.0, 1.45, ANVIL.z - 1.3), eye(ANVIL.x - 0.04, 1.1, ANVIL.z + 0.4), 52]
        : [eye(ANVIL.x - 1.6, 1.42, ANVIL.z - 1.05), eye(ANVIL.x + 0.18, 1.14, ANVIL.z + 0.45), 34],
    );
    await wait(0.9);
    const go = ask('brandt', 'q.brandt.chain', ['q.me.where']);
    await go;
    stage.close();
    held = 0;
    // 接著打：三鎚，每一下都一樣重
    look(
      tall()
        ? [eye(ANVIL.x - 2.5, 1.5, ANVIL.z - 0.7), eye(ANVIL.x + 0.16, 1.12, ANVIL.z + 0.48), 62]
        : [eye(ANVIL.x - 2.5, 1.45, ANVIL.z - 0.8), eye(ANVIL.x + 0.4, 1.15, ANVIL.z + 0.5), 44],
    );
    await blows(3);
    await say('brandt', 'q.brandt.north');
    stage.close();
    // 鎖鏈一路拖向裝好的板車，再過去是北邊
    look(
      tall()
        ? [eye(ANVIL.x + 0.4, 1.6, ANVIL.z - 0.9), eye(ANVIL.x + 6.1, 0.2, ANVIL.z - 9.3), 60]
        : [eye(ANVIL.x + 0.5, 1.55, ANVIL.z - 1), eye(ANVIL.x + 5.8, 0.6, ANVIL.z - 8.5), 50],
    );
    await wait(2.6);
    phase = 'over';
    story.done('bring-ore');
    sfx('wake', { gain: 0.6 });
    tell(t('q.ch3'), t('q.ch3Done'), 6.5);
    if (gift) setTimeout(() => !zone.dead && tell(t('q.gotPlate'), t('q.gotPlateSub'), 4.5), 7000);
  }

  stage.spots.push({
    at: POST, near: 3.1, text: 'q.talk',
    when: () => phase === 'meet' || phase === 'back',
    act: () => (phase === 'meet' ? first() : last()),
  });

  const lp = new THREE.Vector3(),
    way = new THREE.Vector3(),
    T = {
      cast,
      props: { blanket, vent, link },
      get phase() {
        return phase;
      },
      get hits() {
        return hits;
      },
      get lift() {
        return raised;
      },
      get marks() {
        return phase === 'meet' || phase === 'back' ? [{ x: POST.x, z: POST.z, kind: 'goal' }] : [];
      },
      goal() {
        return phase === 'ore' ? t('q.goal.ore', { n: w.ch3?.ore ?? 0 }) : phase === 'back' ? t('q.goal.back') : null;
      },
      get solid() {
        const list = [[BLANKET, 0.42]];
        if (cast.vesna?.shown && cast.vesna.root.visible) list.push([cast.vesna.at, 0.45]);
        return list;
      },
      reset() {
        phase = w.cleared ? 'off' : turn();
        held = 0;
        if (cast.vesna) cast.vesna.figure.feel = 0;
        cast.vesna?.show(false);
        const here = !w.cleared && phase !== 'off';
        // 第 3 章起他在爐邊，徒弟去拉風箱；之前是徒弟在打
        smith.pump(here);
        if (prop) prop.visible = !here;
        if (here) {
          need('brandt').show(true);
          resume();
        } else cast.brandt?.show(false);
        full.root.visible = story.passed('bring-ore');
        zone.carry.basket(phase === 'ore' || phase === 'back');
        zone.carry.ore(w.ch3?.ore ?? 0);
      },
      // 回傳 true 是這一格落鎚：鎚聲由他的手決定，不跟徒弟的拍子
      update(dt, clock, p) {
        time = clock;
        if ((phase === 'off' && story.next === 'bring-ore') || (phase !== 'off' && !story.passed('light-windows')))
          if (!stage.busy) T.reset();
        const far = hypot(p.x - ANVIL.x, p.z - ANVIL.z),
          A = B();
        blanket.root.visible = vent.root.visible = far < 60;
        for (const q of Object.values(cast)) q.update(dt, clock, p);
        link.mesh.visible = !!A?.shown && far < 60;
        if (A?.shown && far < 60) {
          if (working && hammer()) clang();
          // 鎖環：平常躺在砧上，夾起來的時候跟著火鉗的尖端
          heat += (want - heat) * ease(0.5, dt);
          want += (0.72 - want) * ease(0.12, dt);
          link.heat = heat;
          vent.glow.color.setRGB(1, 0.54 + 0.06 * sin(clock * 7), 0.26);
          if (held > 0) {
            // 火鉗往前、往玩家那邊抬，鎖環掛在鉗口上往下垂
            held = min(1, held + dt * 1.4);
            const f = A.turn - 0.32,
              k = smooth(held);
            A.figure.reach = way.set(sin(f) * 2, 0.28, cos(f) * 2).add(A.figure.bones.LeftHand.getWorldPosition(lp));
            link.mesh.position.copy(A.figure.jaw).sub(lp.set(0, 0.092, 0));
            link.mesh.position.lerp(LYING, 1 - k);
            link.mesh.rotation.set(mix(PI / 2, 0.05 * sin(clock * 1.7), k), mix(0, f + PI / 2 - 0.25 - PI, k), mix(PI / 2, 0, k));
          } else {
            link.mesh.position.copy(LYING);
            link.mesh.rotation.set(PI / 2, 0, PI / 2);
          }
        }
        const goal = phase === 'meet' || phase === 'back';
        mark.update(dt, clock, goal && !stage.busy && S.on, POST, y0 + 0.24, hypot(p.x - POST.x, p.z - POST.z));
      },
      dispose() {
        mark.dispose();
        for (const q of Object.values(cast)) q.dispose();
        for (const q of [blanket, vent, link, full]) q.dispose();
      },
    };
  return T;
});
