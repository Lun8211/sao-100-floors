// 主線第 2 章〈凜夜城〉：陪露米娜換四扇窗的花燈，傍晚在北城門看見席格（quests/quest-main-bloom-day.md 第 2 章）。
// 對話怎麼進行在 stage.mjs，記號與換燈的規則在 marks.mjs，窗在 windows.mjs，位置在 street-map.mjs。這裡只排順序。
import { createPerson } from './cast.mjs';
import { createMark } from './mark.mjs';
import { createRound, HOMES } from './marks.mjs';
import { buildWindow, buildHutWindow, buildNotches, SILL } from './windows.mjs';
import { placeStreet } from './street-map.mjs';
import { buildLampBearer, STAND as L_STAND } from '../models/lamp-bearer.mjs';
import { buildGatekeeper, STAND as S_STAND } from '../models/gatekeeper.mjs';
import { buildResident, STAND as R_STAND } from '../models/townsfolk.mjs';
import { hypot, sin, cos, atan2, min, max, PI, smooth } from '../core/math.mjs';
import { inSteps } from '../core/steps.mjs';

const PACE = 3.3, // 露米娜帶路走多快
  FAR = 13; // 玩家落後幾公尺，她就停下來等
// 露米娜：說話時左手攏著圍巾；低頭換燈；把燈送上二樓
const L_TALK = { ...L_STAND, lx: 0.1, ly: 1.16, lz: 0.22, le: 0.1, nod: 0.05 },
  L_DOWN = { ...L_STAND, nod: 0.62, lean: 0.06, lx: 0.12, ly: 1.02, lz: 0.26 },
  L_GIVE = { ...L_STAND, lx: 0.1, ly: 1.1, lz: 0.42, le: 0, lean: 0.06, nod: 0.1 },
  L_LIFT = {
    ...L_STAND, rx: -0.14, ry: 1.62, rz: 0.2, dx: 0.02, dy: 0.985, dz: 0.17, lx: 0.02, ly: 1.44, lz: 0.24, nod: -0.42,
    lean: -0.05, hy: 0.02,
  },
  L_DROP = { ...L_STAND, rx: -0.2, ry: 1.14, rz: 0.34, dx: 0, dy: 1, dz: 0, nod: 0.12, lfz: 0.1, rfz: -0.08 };
const R_TALK = { ...R_STAND, rx: -0.14, ry: 1.12, rz: 0.26, dx: 0.3, dy: 0.4, dz: 0.8 },
  KID = { ...R_STAND, lx: 0.2, ly: 0.84, lz: 0.06, rx: -0.2, ry: 0.84, rz: 0.06, dx: 0, dy: -0.1, dz: 1, nod: -0.16 };

// plan：城裡的房子；things：會擋住窗的東西；prune(x, z, r)：把門前的矮叢拿掉
export const createStreet = inSteps(function* ({ zone, env, scene, stand, ctx, low, stage, gate, plan, things, prune }) {
  const place = placeStreet(plan, things),
    { HUT, HUT_WINDOW, WINDOWS, WALK, GOSSIP, RETURN, DOORS } = place;
  const { S, say: tell, sfx } = zone,
    { t, story, world: w } = ctx,
    { H, me, play, wait, until, meet, look } = stage,
    say = stage.say,
    ask = stage.ask,
    mark = createMark({ parent: scene, calm: () => ctx.flash.calm }),
    windows = HOMES.map((h, i) => buildWindow({ env, mark: h.mark, spot: WINDOWS[h.id], seed: i, room: h.id === 'empty' }));
  for (const W of windows) scene.add(W.root);
  yield;
  const hut = buildHutWindow({ env, spot: HUT_WINDOW }),
    notches = buildNotches({ env, spot: DOORS.frame });
  scene.add(hut, notches);
  for (const w of [HUT_WINDOW, ...Object.values(WINDOWS)]) prune?.(w.x + sin(w.ry), w.z + cos(w.ry), w.wide / 2 + 0.7);
  prune?.(DOORS.frame.x, DOORS.frame.z, 1.6);

  /* ---------- 出場的人：用到才做，一次一個，趁對話停著的時候做，走路時才不會頓 ---------- */
  const cast = {},
    MAKE = {
      lumina: () =>
        createPerson({
          f: buildLampBearer({ env, low }),
          scene,
          stand,
          post: HUT, idle: L_STAND, pace: PACE, name: 'lumina', near: 70,
        }),
      sieg: () =>
        createPerson({
          f: buildGatekeeper({ env, low }),
          scene,
          stand,
          post: RETURN.from, idle: S_STAND, pace: 1.7, name: 'sieg', near: 70,
        }),
      ...Object.fromEntries(
        ['host', 'mother', 'child', 'granny', 'porter', 'washer'].map(who => [
          who,
          () =>
            createPerson({
              f: buildResident({ env, who, low }),
              scene,
              stand: who === 'granny' ? () => DOORS.granny.y : stand,
              post: DOORS[who],
              idle: who === 'child' ? KID : R_STAND,
              name: who, near: 45,
            }),
        ]),
      ),
    },
    need = who => (cast[who] ??= MAKE[who]()),
    queue = [],
    later = (...list) => queue.push(...list.filter(k => !cast[k] && !queue.includes(k)));
  stage.onLine = () => queue.length && setTimeout(() => !zone.dead && queue.length && need(queue.shift()), 60);

  let round = createRound(),
    phase = 'off', // off 還沒輪到 → meet 等玩家來找她 → walk 走去下一扇 → at 在窗前等 → home 都換好了 → gate 等玩家回北城門 → over
    heard = false,
    leg = -1;
  // 席格那一幕，這次遊玩看過就不再演
  // 先去找了布蘭特（第 3 章）也算過了那個傍晚
  const later3 = () => !!w.ch3?.asked || story.passed('bring-ore'),
    turn = () =>
      story.next === 'light-windows'
        ? 'meet'
        : !story.passed('light-windows')
          ? 'off'
          : w.seen.has('dusk') || later3()
            ? 'over'
            : 'gate',
    here = () => !w.cleared && phase !== 'off' && phase !== 'over',
    lumina = () => cast.lumina,
    // 露米娜走到窗的左邊；換燈的時候玩家站右邊，中間空出來給燈和記號
    beside = W => {
      const p = W.from(1.2, -1.2, 0);
      return { x: p.x, z: p.z, face: W.spot.ry + PI - 0.5 };
    };

  /* ---------- 一段一段的戲 ---------- */
  // 玩家與鏡頭：站在窗前看著窗台。二樓的窗要站遠一點，讓出位子給露米娜的長桿
  function atWindow(W, { cut = false, view } = {}) {
    const p = me(),
      to = W.spot.y ? W.from(2.3, 1.75, 0) : W.from(0.98, 0.9, 0),
      walk = max(0.3, hypot(p.x - to.x, p.z - to.z) / 2.8);
    zone.perform({
      ...(cut ? { from: { x: to.x, z: to.z } } : {}),
      to: { x: to.x, z: to.z, f: W.spot.ry + PI },
      walk: cut ? 0.01 : walk,
      dur: Infinity, bare: true,
      cut,
      view,
      at: [],
    });
    return walk;
  }
  const at3 = v => [v.x, v.y, v.z],
    tall = () => ctx.camera.aspect < 1,
    // 看窗台與記號的近鏡頭
    close = W =>
      tall()
        ? [at3(W.from(2.2, -0.26, SILL + 0.5)), at3(W.from(0.36, -0.17, SILL - 0.22)), 56]
        : [at3(W.from(1.72, -0.34, SILL + 0.42)), at3(W.from(0.36, 0.02, SILL - 0.05)), 34];
  async function brighten(W, sec = 1.5) {
    const from = performance.now();
    sfx('glint', { gain: 0.22, rate: 0.62 });
    await until(ok => {
      const step = () => {
        const k = min(1, (performance.now() - from) / (sec * 1000));
        W.glow = smooth(k);
        if (k < 1 && !zone.dead) setTimeout(step, 16);
        else ok();
      };
      step();
    });
  }
  // 挑花瓣：和窗台上的記號一樣的那一格
  async function choose() {
    for (;;) {
      const k = await until(ok => ctx.box.pick(round.cells()).then(ok));
      if (k === null) continue;
      const r = round.take(k);
      if (r === 'right') {
        zone.carry.fill(round.cells().map(c => c.full));
        ctx.box.close();
        return;
      }
      ctx.box.shake(k, t('q.wrong'));
      sfx('block', { gain: 0.16, rate: 1.7 });
      await wait(0.36);
    }
  }
  async function first() {
    const L = need('lumina'),
      near = meet(L, { base: HUT.face, shot: 'both' });
    L.act(L_TALK);
    later('host', 'mother', 'child', 'granny', 'porter', 'washer', 'sieg');
    await wait(near * 0.8);
    await ask('lumina', 'q.lumina.hello', ['q.me.lamp']);
    look('her');
    L.act(L_GIVE);
    await say('lumina', 'q.lumina.walk');
    zone.carry.box(true);
    zone.carry.fill(round.cells().map(c => c.full));
    L.act(L_STAND);
    setOut();
  }
  // 往下一扇窗走
  function setOut() {
    const L = need('lumina');
    leg = round.at;
    if (round.done) return;
    phase = 'walk';
    L.face(null);
    L.act(L_STAND);
    L.post = beside(windows[leg]);
    L.go([...WALK[leg], beside(windows[leg])]);
  }
  async function change() {
    const i = round.at,
      W = windows[i],
      id = HOMES[i].id,
      L = need('lumina');
    L.put(beside(W));
    const near = atWindow(W, { view: close(W) });
    await wait(near + 0.5);
    if (id === 'granny') {
      const G = need('granny');
      look(grannyView(W));
      G.act(R_TALK);
      await say('granny', 'q.granny.dim');
      L.act(L_DOWN);
      await say('lumina', 'q.lumina.keep');
      look(close(W));
    }
    // 舊的燈取下來
    sfx('link', { gain: 0.24, rate: 1.4 });
    W.lamp.root.visible = false;
    L.act(L_DOWN);
    if (i === 0) await say('lumina', 'q.lumina.frost');
    stage.close();
    await choose();
    if (id === 'granny') await raise(W, L);
    W.lamp.root.visible = true;
    await brighten(W);
    if (id === 'empty') await inside(W, L);
    else await say('lumina', 'q.lumina.lit');
    await TALES[id]?.(W, L);
    if (round.done) return finish(L);
    setOut();
  }
  const grannyView = W => [
    at3(W.from(tall() ? 2.9 : 2.5, 0.75, SILL + 0.3)),
    at3(W.from(-0.2, -0.02, SILL + 0.34)),
    tall() ? 44 : 38,
  ];
  // 二樓搆不到：用長桿把燈送上去。收桿時手腕一沉，桿尾筆直垂下來，停了一下（團長終招的第 7 劍「燈花」）
  async function raise(W, L) {
    const p = W.from(0.62, 0.14, 0);
    L.put({ x: p.x, z: p.z, face: W.spot.ry + PI });
    L.act(L_LIFT, 3.2);
    slide = 0.62 + (W.spot.y - 2.2); // 窗有多高，桿子就往上送多少
    look([at3(W.from(4.3, -2.1, 1.45 - W.spot.y)), at3(W.from(0.3, 0.1, 2.45 - W.spot.y)), tall() ? 60 : 50]);
    await wait(1.9);
  }
  async function dropPole(W, L) {
    look([at3(W.from(2.5, -1.15, 0.5 - (W.spot.y ?? 0))), at3(W.from(0.62, 0.12, 0.72 - (W.spot.y ?? 0))), tall() ? 50 : 40]);
    L.act(L_DROP, 14);
    slide = 0.16;
    await wait(0.34);
    sfx('step-last', { gain: 0.5, rate: 1.1 });
    zone.fx.spark(L.at.x - 0.2, H(L.at.x, L.at.z) + 0.14, L.at.z, '#ffd3e1', 0.5);
    await wait(1.25);
    L.act(L_STAND, 4);
    slide = 0;
    await wait(0.5);
  }
  // 布蘭特家的空房間：換到屋裡看。沒有人說話，只有燈照著那張小床
  async function inside(W, L) {
    W.room.visible = true;
    // 從屋裡往外看，左右和街上相反。兩個人站開，中間看得到窗外的燈
    const p = W.from(-0.72, 0.98, 0),
      q = W.from(-0.36, -1.3, 0);
    L.put({ x: p.x, z: p.z, face: W.spot.ry });
    L.act(L_DOWN);
    zone.perform({
      from: { x: q.x, z: q.z }, to: { x: q.x, z: q.z, f: W.spot.ry - 0.45 }, walk: 0.01, dur: Infinity, bare: true, cut: true,
      at: [], view: [at3(W.from(-2.95, 0.12, 1.58)), at3(W.from(0.2, 0.1, 1.14)), tall() ? 62 : 50],
    });
    await wait(1.4);
    await say('lumina', 'q.lumina.lit');
    stage.close();
    look([at3(W.from(-0.42, 0.42, 1.72)), at3(W.from(-2.4, -1.0, 0.4)), tall() ? 56 : 46]);
    await wait(2.6);
    W.room.visible = false;
    L.put(beside(W));
    L.act(L_STAND);
    atWindow(W, { cut: true, view: close(W) });
  }
  const TALES = {
    // 主人堅稱看過天使。露米娜沒有抬頭
    async host(W, L) {
      const M = need('host');
      meet(M, { cut: true, base: DOORS.host.face });
      M.act(R_TALK);
      await ask('host', 'q.host.saw', ['q.me.how']);
      await say('host', 'q.host.angel');
      M.act(R_STAND);
      stage.close();
      L.act(L_DOWN);
      const y = H(L.at.x, L.at.z);
      look([
        [L.at.x + sin(L.turn - 0.7) * 1.7, y + 1.3, L.at.z + cos(L.turn - 0.7) * 1.7],
        [L.at.x, y + 1.3, L.at.z],
        tall() ? 40 : 34,
      ]);
      await wait(1.7);
    },
    // 門框上的身高：最上面那一道已經比孩子矮了
    async height() {
      const M = need('mother'),
        K = need('child'),
        D = DOORS.frame;
      K.act(KID);
      // 直式畫面窄，站遠一點，刻痕和孩子才都看得到
      const [e, a] = tall() ? [D.far, D.mid] : [D.eye, D.aim];
      look([[e.x, 1.3, e.z], [a.x, tall() ? 0.72 : 0.96, a.z], tall() ? 54 : 38]);
      await wait(1.5);
      await ask('mother', 'q.mother.kid', ['q.me.marks']);
      await say('mother', 'q.mother.top');
      meet(M, { cut: true, base: DOORS.mother.face });
      M.act(R_TALK);
      await say('mother', 'q.mother.ask');
      M.act(R_STAND);
    },
    async granny(W, L) {
      stage.close();
      await dropPole(W, L);
    },
  };
  // 四扇都亮了：她把隨身花燈遞過來
  async function finish(L) {
    meet(L, { cut: true, base: windows.at(-1).spot.ry });
    L.act(L_GIVE);
    zone.carry.box(false);
    L.figure.gift.root.visible = true;
    await say('lumina', 'q.lumina.day');
    L.figure.gift.root.visible = false;
    zone.carry.lamp(true);
    sfx('glint', { gain: 0.3, rate: 0.8 });
    story.done('light-windows');
    L.act(L_STAND);
    // 傍晚她還要去墓園門口留一盞
    L.go(WALK.home, PACE);
    phase = 'gate';
    stage.close();
    tell(t('q.gotLamp'), t('q.gotLampSub'), 5);
  }
  // 傍晚，席格回城領糧
  async function dusk() {
    phase = 'over';
    w.seen.add('dusk');
    const K = need('sieg'),
      A = gate.airi,
      y = H(RETURN.stop.x, RETURN.stop.z);
    K.show(true);
    K.put(RETURN.from);
    zone.perform({
      to: { ...RETURN.watch, f: atan2(RETURN.stop.x - RETURN.watch.x, RETURN.stop.z - RETURN.watch.z) }, walk: 1.2, dur: Infinity,
      bare: true, view: [tall() ? RETURN.tall : RETURN.wide, RETURN.aim, tall() ? 58 : 44], at: [],
    });
    K.go(RETURN.stop, 1.9);
    A.face(K.at);
    await wait(1.2);
    await until(ok => {
      const step = () => (K.walking && !zone.dead ? setTimeout(step, 60) : ok());
      step();
    });
    K.face(A.at);
    await wait(0.5);
    await say('airi', 'q.airi.north');
    await say('sieg', 'q.sieg.fine');
    stage.close();
    // 走之前，他看了一眼玩家的劍
    const p = me(),
      a = atan2(p.x - K.at.x, p.z - K.at.z);
    K.face(p);
    look([
      [K.at.x + sin(a) * 1.3 + cos(a) * 0.62, y + 1.62, K.at.z + cos(a) * 1.3 - sin(a) * 0.62],
      [K.at.x, y + 1.52, K.at.z],
      tall() ? 40 : 34,
    ]);
    await wait(1.9);
    look([[p.x - sin(p.f) * 1.5 + 0.9, y + 1.72, p.z - cos(p.f) * 1.5], [p.x, y + 1.3, p.z], tall() ? 44 : 36]);
    await wait(1.5);
    A.face(null);
    K.face(null);
    K.post = RETURN.away;
    K.go([...RETURN.pass, RETURN.away], 1.7);
    sfx('wake', { gain: 0.6 });
    tell(t('q.ch2'), t('q.ch2Done'), 6.5);
  }

  let slide = 0, // 長桿在手裡往上送多少公尺
    slid = 0;
  stage.spots.push(
    { at: HUT, near: 3, text: 'q.talk', when: () => phase === 'meet', act: first },
    ...windows.map((W, i) => {
      const p = W.from(1.1, -0.1, 0);
      return { at: { x: p.x, z: p.z }, near: 2.6, text: 'q.lamp', when: () => phase === 'at' && i === round.at, act: change };
    }),
  );
  const T = {
    place,
    // 鏡頭在屋子裡：花瓣飄不進來
    get indoors() {
      return windows.some(W => W.room?.visible);
    },
    windows,
    get round() {
      return round;
    },
    cast,
    get phase() {
      return phase;
    },
    // 小地圖上的人與下一扇窗
    get marks() {
      if (!here()) return [];
      const L = lumina(),
        W = windows[round.at],
        list = L?.shown ? [{ x: L.at.x, z: L.at.z, kind: phase === 'meet' ? 'goal' : 'folk' }] : [];
      if (W && (phase === 'walk' || phase === 'at')) list.push({ x: W.sill.x, z: W.sill.z, kind: 'goal' });
      return list;
    },
    goal() {
      if (!here()) return null;
      if (phase === 'walk' || phase === 'at') return t('q.goal.lamps', { n: round.at, of: HOMES.length });
      return phase === 'gate' ? t('q.goal.dusk') : null;
    },
    get solid() {
      return Object.values(cast)
        .filter(A => A.shown && A.root.visible && A !== cast.granny)
        .map(A => [A.at, 0.5]);
    },
    // 進到這張地圖、重新開始
    reset() {
      phase = w.cleared ? 'off' : turn();
      heard = false;
      leg = -1;
      slide = slid = 0;
      ctx.box.close();
      zone.carry.box(false);
      zone.carry.lamp(story.passed('light-windows'));
      const lit = w.cleared || story.passed('light-windows');
      if (lit) round.skip(HOMES.length);
      else if (phase === 'off') round = createRound();
      windows.forEach((W, i) => {
        W.lamp.root.visible = true;
        W.glow = w.cleared ? 0 : i < round.at ? 1 : 0.04;
        if (W.room) W.room.visible = false;
      });
      if (phase === 'meet') {
        // 換到一半離開過：箱子裡剩幾格就從哪一扇接著走
        const L = need('lumina');
        L.show(true);
        L.post = HUT;
        L.face(null);
        L.act(L_STAND);
        L.put(HUT);
        if (round.at) setOut();
      } else cast.lumina?.show(false);
      cast.sieg?.show(false);
    },
    update(dt, clock, p) {
      if (phase === 'off' && story.next === 'light-windows' && !stage.busy) {
        // 剛做完第 1 章：她已經在家門口了
        phase = 'meet';
        need('lumina');
      }
      // 從大地圖選了「從頭再走一次」
      if (phase !== 'off' && !story.passed('read-petals') && !stage.busy) T.reset();
      if (phase === 'gate' && later3()) phase = 'over';
      const L = lumina();
      for (const A of Object.values(cast)) A.update(dt, clock, p);
      for (const W of windows) W.far(hypot(p.x - W.spot.x, p.z - W.spot.z));
      hut.far(hypot(p.x - HUT_WINDOW.x, p.z - HUT_WINDOW.z));
      notches.visible = hypot(p.x - DOORS.frame.x, p.z - DOORS.frame.z) < 24;
      if (L?.shown) {
        const g = L.figure.sword.group;
        slid += (slide - slid) * min(1, dt * (slide < slid ? 16 : 3));
        g.position.y = 0;
        L.figure.parts.grip.position.y = slid;
        L.figure.lamp.root.position.y = 1.335 + slid;
        if (phase === 'walk') {
          const W = windows[round.at],
            d = hypot(p.x - L.at.x, p.z - L.at.z),
            mine = hypot(p.x - W.sill.x, p.z - W.sill.z),
            hers = hypot(L.at.x - W.sill.x, L.at.z - W.sill.z),
            ahead = mine < 3.4 || mine < hers - 6;
          // 玩家落後太多就停下來回頭等。要真的在她後面才算：先跑到下一扇窗的人，等的是她
          L.pause(d > FAR && !ahead, p);
          if (!L.walking) phase = 'at';
          // 玩家走在前面，她就快步跟上
          L.pace(ahead ? 6 : PACE + 0.12 * max(0, 5 - d));
        } else if (round.done && hypot(p.x - L.at.x, p.z - L.at.z) > 42) L.show(false);
        const [a, b] = [cast.porter, cast.washer];
        if (!heard && a && b && round.at === 3 && S.on && !S.act && hypot(p.x - GOSSIP.x, p.z - GOSSIP.z) < 10) {
          heard = true;
          a.face(b.at);
          b.face(a.at);
          tell(t('q.gossip.night'), t('porter.name'), 2.8);
          setTimeout(() => !zone.dead && (a.face(L.at), tell(t('q.gossip.oath'), t('q.gossip.pole'), 3)), 3000);
        }
      }
      mark.update(
        dt,
        clock,
        phase === 'meet' && !stage.busy && !w.cleared,
        HUT,
        H(HUT.x, HUT.z) + 0.1,
        hypot(p.x - HUT.x, p.z - HUT.z),
      );
      if (phase === 'gate' && S.on && !S.act && !stage.busy && p.z < RETURN.near && Math.abs(p.x) < 9) play(dusk);
    },
    dispose() {
      ctx.box.close();
      mark.dispose();
      for (const W of windows) W.dispose();
      for (const A of Object.values(cast)) A.dispose();
    },
  };
  return T;
});
