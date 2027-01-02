// 眠櫻庭：在正式 Demo 的庭院外面加一層。正式檔案一個字都不改，新的招式、特效、鏡頭都接在這裡。
// 規則由 index.html 的 import map 換成 boss/rules/combat.mjs；每一格的順序看最下面的 update 與 paint。
import * as THREE from 'three';
import { createZone as make } from '../zones/court.mjs';

// 規則與姿勢
import { CFG, FINALE } from './rules/config.mjs';
import { nextBar } from './rules/combat.mjs';
import { away } from './rules/finale.mjs';
import { turn, swat } from './poses/court-poses.mjs';

// 接線：文字與聲音、事件、手感、鏡頭、地上的記號
import { wrapContext } from './wrap.mjs';
import { createCues } from './cues.mjs';
import { createEvents } from './events.mjs';
import { createFeel } from './feel.mjs';
import { AMOUNT } from '../core/petal-amount.mjs';
import { createLens } from './lens.mjs';
import { createLunge, createMateLunge, createRootStep } from './lunge.mjs';
import { createWard } from './ward.mjs';
import { createNests } from './fx/nest.mjs';
import { createFrame } from './frame.mjs';
import { createRig } from './rig.mjs';
import { createMarks } from './marks.mjs';
import { createBlade } from './blade.mjs';
import { createCutRoot } from './cut-root.mjs';
import { createDeclutter } from './declutter.mjs';
import { createOpening } from './opening.mjs';
import { createLastAct } from './last-act.mjs';
import { createArtShot } from './arts-shot.mjs';
import { createArtsTitle } from '../ui/arts-title.mjs';

// 特效：只讀規則，不改數值
import { createAntiAngel } from './fx/anti-angel.mjs';
import { createRaidView } from './fx/raid-view.mjs';
import { createArtsFx } from './fx/arts-fx.mjs';
import { createDouble } from './fx/double.mjs';
import { createDuelFx } from './fx/duel-fx.mjs';
import { createEvenPetals, EVEN } from './fx/even-petals.mjs';
import { createGhostFx } from './fx/ghost-fx.mjs';
import { createGust } from './fx/gust.mjs';
import { createItemFx } from './fx/item-fx.mjs';
import { createRelayFx } from './fx/relay-fx.mjs';
import { createReform } from './fx/reform.mjs';
import { createScatter } from './fx/scatter.mjs';
import { createSlit } from './fx/slit.mjs';
import { createThirteenFx } from './fx/thirteen-fx.mjs';
import { createVignette } from './fx/vignette.mjs';
import { createTrio } from './fx/trio.mjs';
import { createWeight } from './fx/weight.mjs';
import { createBloom } from './fx/bloom.mjs';
import { createAura } from './fx/blade-aura.mjs';
import { createLastArtsFx } from './fx/last-arts-fx.mjs';
import { createShockwave } from './fx/shockwave.mjs';
import { createStow } from './stow.mjs';

// 每張地圖共用的
import { softAurora } from '../core/aurora.mjs';
import { createClash } from '../core/clash.mjs';
import { captain, makeEnv } from '../core/env.mjs';
import { HERE } from '../core/why.mjs';
import { LEAP } from '../core/poses.mjs';
import { current } from '../core/fighter.mjs';
import { clamp, ease, sin, min, max, smooth, PI } from '../core/math.mjs';
import { keeps } from '../core/oath.mjs';
import { createSteady, steerBy, dodgeBy } from '../core/steady.mjs';
import { createPrimer, fill } from '../core/prime.mjs';
import { createStrikeFx } from '../core/strike-fx.mjs';

// 正式 Demo 的掉格紀錄把下面這些全寫成「其他」。分開記，才看得出是登場、走位，還是四招與十三劍
const REST = {
  intro: '登場', move: '走位', sign: '走位', link: '連招之間', stagger: '破綻', pause: '換血條', claim: '單挑開場', root: '主根',
  cough: '過場', oath: '過場', shield: '過場', pull: '最後一擊', crack: '最後一擊',
};
function restOf(g) {
  const b = g.boss;
  if (['tele', 'strike', 'recover', 'dim'].includes(b.state) || g.player.state === 'skill') return '';
  return b.state === 'art' ? CFG.moves[b.art.k].name : b.state === 'finale' ? CFG.moves.finale.name : REST[b.state];
}

// 進來之前先等團長的圖（zones/index.mjs）
export { painted } from '../models/captain-paint.mjs';
// 落櫻斬沒閃的那幾次，當時在做什麼（第 15～17 場 22 次有 10 次沒閃，看不出是來不及還是沒看到）
export function petalWhy(list) {
  const none = list.filter(q => !q.dir && q.r !== 'avoid' && q.r !== 'dodge'),
    n = f => none.filter(f).length,
    busy = q => q.was === 'skill';
  return none.length
    ? `落櫻斬沒閃的 ${none.length} 次：她起手前就在放招 ${n(q => busy(q) && q.at < 0)}、起手後才放招 ${n(q => busy(q) && q.at >= 0)}、沒有動作 ${n(q => q.was === 'free')}、其他 ${n(q => !busy(q) && q.was !== 'free')}\n`
    : '';
}

// 變拍之後的那一劍怎麼應對、血怎麼掉又怎麼回來。變拍對真人有多難，模擬量不出來，調難度時看這兩行
export function wearText({ sway: s, hp: h }) {
  const n = v => v.toFixed(0),
    all = h.lost.reduce((a, v) => a + v, 0),
    // 連擊一串會扣很多次小的，中位數只看有感覺的那幾下
    big = h.lost.filter(v => v >= 4).sort((a, b) => a - b);
  return (
    `變拍 ${s.n} 次：閃開 ${s.avoid + s.dodge}、格擋 ${s.guard}、彈反 ${s.parry}、被打中 ${s.hit}` +
    (s.late.length
      ? `（沒彈開的隔幾秒：${s.late.map(([k, gap, r]) => `${CFG.moves[k].name} ${gap.toFixed(2)}${r === 'hit' ? ' 中' : ''}`).join('、')}）`
      : '') +
    '\n' +
    `受傷 ${n(all)}（放劍技時 ${n(h.open)}；中位 ${n(big[big.length >> 1] ?? 0)}、最重 ${n(big.at(-1) ?? 0)}）；` +
    `補血：藥水 ${n(h.brew)}、有人頂著 ${n(h.rest)}、其他 ${n(h.gift)}；最低剩 ${n(h.low)}；平均步調 ${(h.heat / max(1, h.sec)).toFixed(2)}\n`
  );
}

// 攻略組這一場的紀錄
const squadText = R =>
  R
    ? `攻略組：睡著 ${R.stats.slept} 人次、救回 ${R.stats.saved}、沉下去 ${R.stats.gone}、最多同時亮 ${R.stats.most} 根；盾衛頂住 ${R.stats.blocks} 次、換手 ${R.stats.swaps} 次；衝進去 ${R.stats.charges} 次\n`
    : '';

// 正式 Demo 彈反時的慢動作（zones/court.mjs 的 SLOW），從外面關不掉
const LULL = { time: 0.55, rate: 0.18 };
export function createZone(ctx) {
  let zone = null;
  // 攻略組其他四十五個人：只有這座庭院有（boss/rules/raid.mjs）
  CFG.raid.on = !new URLSearchParams(location.search).has('trio');
  const game = () => zone?.game;
  const { inner, t, queue, tick, say } = wrapContext(ctx, game);
  zone = make(inner);
  const { root } = zone,
    { camera, sound, music, hud, flash, sky, SKY } = ctx,
    sfx = (n, o) => sound?.sfx(n, o),
    cap = captain.now,
    phone = !!ctx.touch;
  // 在正式 Demo 的庭院裡找第一個符合的物件。有些東西它沒有命名，只能看材質認
  const first = test => {
      let r = null;
      root.traverse(o => {
        if (!r && test(o)) r = o;
      });
      return r;
    },
    find = n => first(o => o.name === n);
  // me 是玩家、pal 是亞絲娜（兩人的模型）；mate 是她在正式 Demo 裡的物件
  const mate = find('fighter.ally'),
    me = current.player,
    pal = current.ally;
  // cue：彈反圈；path、band、time：花瓣的軌跡、底下的光帶與時間；each：一道軌跡幾片花瓣；air：空中的花瓣
  let cue = null,
    time = null,
    path = null,
    band = null,
    each = 0,
    air = null;
  root.traverse(o => {
    const u = o.material?.uniforms;
    if (!u) return;
    if (u.uHit && u.uR) cue = o;
    if (o.name === 'petal-trail') {
      path = o;
      each = o.geometry.instanceCount / CFG.path.max;
      time = u.uTime;
    }
    // 光帶沒有名字，只有它的形狀帶著和軌跡一樣的 aS
    if (o.geometry.attributes.aS && o.geometry.index && !o.geometry.isInstancedBufferGeometry) band = o;
    if (u.uYaw && u.uFade) air = o;
  });
  // 正式 Demo 的樹根繭（七根一樣粗的管子）不畫，換成 fx/nest.mjs
  root.traverse(o => {
    if (o.geometry?.type === 'TorusGeometry' && o.geometry.parameters.radius === 0.8 && o.geometry.parameters.arc < 4)
      o.visible = false;
  });
  const add = m => {
      root.add(m);
      m.visible = false;
      m.frustumCulled = false;
      return m;
    },
    glow = (frag, uni = {}, o = {}) =>
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        uniforms: { uA: { value: 1 }, uP: { value: 0 }, uT: { value: 0 }, uC: { value: new THREE.Color('#dfe9f2') }, ...uni },
        vertexShader:
          'varying vec2 vP; void main(){ vP = vec2(position.x, position.z); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: 'uniform float uA, uP, uT; uniform vec3 uC; varying vec2 vP; ' + frag,
        ...o,
      });
  const { wild, bark, draw: drawMarks } = createMarks({ add, glow, flash });
  const arts = createArtsFx({ root, phone, flash });
  const { swing, trail } = createBlade({ root, camera, phone, cap, arts, sfx, game });
  cap.lift = () => game()?.boss.air || 0;
  // 庭院是平的：劍尖碰到地就停住（core/motion.mjs）
  for (const f of [cap, me, pal]) f.ground = () => 0;
  // 她跳起來時，影子留在地上、光環的光跟著上去
  const shadow = cap.root.children.find(o => o.renderOrder === -1 && o.isMesh && o !== cap.halo),
    mine = me.root.children.find(o => o.renderOrder === -1 && o.isMesh),
    glowOf = first(o => o.isPointLight && o.parent === root),
    crown = first(o => o.isInstancedMesh && o.material.alphaTest === 0.5),
    dome = find('sky-threads'),
    stream = first(o => {
      const u = o.material?.uniforms;
      return u?.uTo && u.uK && u.uT;
    });
  // 庭院的極光與收光：細線換成光幕
  softAurora({ dome, stream, phone });
  const vignette = createVignette(root);
  const xiii = createThirteenFx({
    root,
    vignette,
    cap,
    phone,
    flash,
    arts,
    halo: glowOf,
    camera,
    petal: air.geometry, fog: ctx.scene.fog,
    sky: dome?.material.uniforms,
    crown,
    prefs: ctx.prefs,
    drain: stream?.material.uniforms.uK,
  });
  const { old, hush } = createDeclutter({ root, wild, bark, game });
  const scatter = createScatter({ add, phone });
  const env3 = makeEnv(ctx.renderer),
    clash = createClash({ root, camera, renderer: ctx.renderer, phone, flash }),
    framing = createFrame({ camera, phone: !!phone }),
    steady = createSteady(),
    slit = createSlit({ root, camera, petals: air, flash }),
    even = createEvenPetals({ air, path }),
    strikes = createStrikeFx({ root, phone }),
    trio = createTrio({ root, env: env3, mate: pal, strikes, phone, flash }),
    severed = createCutRoot({ root, cap, game, strikes, flash }),
    wind = createGust(air),
    // 震波、地裂、炸開的花與劍氣：四招連擊和她其他的招式共用
    primer = createPrimer({ renderer: ctx.renderer, scene: ctx.scene, camera }),
    roll = createShockwave({ root, phone, flash, late: o => primer.add(o) }),
    bloom = createBloom({ root, phone }),
    aura = createAura({ root, cap, phone, flash }),
    weight = createWeight({
      root,
      camera,
      strikes,
      roll,
      bloom,
      aura,
      gust: wind,
      sfx,
      flash,
      petals: () => EVEN.trail[ctx.prefs.density] ?? 1,
      slow: s => {
        if (!flash.calm) S.slow = max(S.slow, s);
      },
    }),
    duel = createDuelFx({ root, cap, phone, flash }),
    double = createDouble({ root, env: env3 }),
    ghosts = createGhostFx({ root, double, strikes, flash, sfx, camera }),
    reform = createReform({ double, strikes, flash, sfx }),
    items = createItemFx({ root, me, phone });
  // 攻略組其他的人
  const raid = createRaidView({ root, env: env3, game, camera, phone, sfx });
  // 反天使：樁的光走到她身上，她就變強一截；鏡頭、慢動作與訊息都在那一刻
  const anti = createAntiAngel({
    root,
    cap,
    camera,
    phone,
    flash,
    sfx,
    me: current.player, mate: current.ally, kin: trio.kin, crowd: raid,
    gain: (n, who) => {
      const g = game(),
        mine = g.player.state === 'sleep';
      // 攻略組的人睡著：樁照亮，不停下來、不跳字
      if (raid.find(who)) return;
      S.quake = max(S.quake, flash.calm ? 0 : 0.9);
      S.slow = max(S.slow, flash.calm ? 0 : mine ? 0.5 : 0.22);
      S.her = mine ? 1.7 : 0;
      if (!g.over)
        say(t('anti.gain', { n: n * Math.round(CFG.sleep.power * 100) }), t(mine ? 'anti.gainMe' : 'anti.gainAlly'), 2.4, true);
    },
    // 你自己醒來時不說，留著「隊友先替你擋 3 秒」那句
    lose: (n, who) => {
      if (!game().over && who === 'ally' && !n) say(t('say.wakeAlly'), t('anti.fade'), 2.2);
    },
  });
  // 亮著樁的時候，雙翼收不攏
  {
    const pose = cap.pose;
    const stow = createStow(cap);
    cap.pose = (to, rate, dt) => {
      pose(anti.ascend.wing > (to.open ?? 0) ? { ...to, open: anti.ascend.wing } : to, rate, dt);
      stow(dt, !!to.stow);
    };
  }

  const opening = createOpening({
      env: makeEnv(ctx.renderer),
      root,
      cap,
      camera,
      hud,
      sfx,
      sound,
      flash,
      t,
      burst: scatter.burst, wings: scatter.wings,
      fade: (k, dt) => ctx.fade?.(k, dt),
    }),
    cut = () => opening.on && opening.stop(game().boss);

  /* ---------- 事件 ---------- */
  // 畫面自己的狀態，規則用不到。events、feel、lens、last-act 都會讀寫
  const S = {
    // 鏡頭震動、往前一頓、慢動作還剩幾秒
    quake: 0, kick: 0, slow: 0,
    // 正式 Demo 彈反的慢動作還剩幾秒；喊了 Switch 之後，還要補回時間幾秒
    lull: 0, rush: 0,
    // 鏡頭的各種動作做到幾成（0～1）：繞到側面、過肩、貼近、抬高、抬頭、看樁、看她。her 是還要看她幾秒
    side: 0, lens: 0, near: 0, high: 0, up: 0, pole: 0, toHer: 0, her: 0,
    // 花瓣還要靜止幾秒、總共凍住了多少秒
    still: 0, lag: 0,
    // 這一場已經說過或放過的：被動說明、斬斷主根、化為光片、最後一個音、咳嗽第幾聲、往劍上捲的第幾聲（5 是放完）、花開的第幾聲
    told: false, cut: false, gone: false, final: false, coughs: 0, swirl: 5, chime: 9,
  };
  const lunge = createLunge({ game }),
    ward = createWard({ game, cap }),
    nests = createNests({
      root,
      game,
      onBreak: (x, z) => strikes.chips({ x, z, y: 0.7, f: 0, kind: 'petal', size: 2, spread: PI, up: 0.9, color: '#f3c9d6' }),
    });
  // 音速衝擊貼著地面射出去：正式 Demo 把人抬到 0.9 公尺，這裡壓低（只有畫面）
  me.floor = 0;
  me.lift = () => {
    const p = game()?.player,
      y = me.root.position.y;
    // air：被櫻滅打離地面
    return (p?.state === 'skill' && CFG.skills[p.skill].leap ? (y / 0.9) * LEAP : y) + (p?.air ?? 0);
  };
  cap.lunge = lunge.step;
  me.lunge = createRootStep({ game });
  pal.lunge = createMateLunge({ game, who: 'ally' });
  trio.kin.lunge = createMateLunge({ game, who: 'ally2' });
  trio.kin.ground = () => 0;
  const { shoulder, lens, gaze } = createLens({ game, S, camera, anti, at: steady.at, spot: (...a) => last.spot(...a) }),
    rig = createRig({ camera, S, steady });
  // 誰的身體。盾衛接手時，一整組一起震
  const bodyOf = who => ({ player: me, ally: pal, ally2: trio.kin, wall: raid.line })[who];
  const { ring, FELT, exposed } = createFeel({
    me, trio, pal, raid, game, weight, old, clash, sfx, strikes, cap, xiii, queue, S, flash, arts, ward, roll, hud, t,
  });
  S.camera = camera;
  const title = createArtsTitle({ t, flash }),
    shot = createArtShot({ game, S, camera, calm: () => flash.calm }),
    barrage = createLastArtsFx({
      root,
      vignette,
      cap,
      phone,
      flash,
      strikes,
      roll,
      bloom,
      aura,
      gust: wind,
      sfx,
      S,
      clash,
      title,
      jolt: (who, ...to) => bodyOf(who)?.jolt?.(...to),
    });
  const { ON } = createEvents({
    path, game, xiii, sfx, S, flash, strikes, t, say, ctx, hud, me, cap, reform, sound, music, duel, ghosts, ring, items,
    fire: scatter.fire, shards: scatter.shards, queue, barrage, exposed,
  });
  // Switch 換手：衝過去、亮圈、一起斬
  const relay = createRelayFx({
    root,
    camera,
    game,
    strikes,
    roll,
    bloom,
    gust: wind,
    sfx,
    S,
    flash,
    hud,
    say,
    t,
    touch: phone,
    jolt: (who, ...to) => bodyOf(who)?.jolt?.(...to),
  });
  Object.assign(ON, relay.ON);
  FELT.switch = relay.shout;
  const felt = FELT.damage;
  FELT.damage = e => {
    felt(e);
    relay.blow(e);
  };
  // 攻略組：自己的畫面先反應，再告訴反天使誰睡著、誰醒來
  const tell = type => e => {
    raid.ON[{ sleep: 'raidSleep', wake: 'raidWake', gone: 'raidGone' }[type]]?.(e);
    if (e.saved !== false) anti.on({ type, who: 'r' + e.i, wait: (e.nth ?? 0) * 0.22 }, game());
  };
  Object.assign(ON, raid.ON, {
    raidSleep: e => {
      tell('sleep')(e);
      // 第一次有人倒下才說明
      if (S.fell || game().over) return;
      S.fell = true;
      say(t('raid.fall'), t('raid.fallSub'), 4);
    },
    raidWake: tell('wake'),
    raidGone: tell('gone'),
  });
  const last = createLastAct({ add, cap, me, S, sfx, say, t, sound, music, sky, SKY, scatter, strikes, camera });

  // 規則送來的事件：正式 Demo 不認得的在 events.mjs，手感在 feel.mjs
  function react(g) {
    for (const e of g.extra?.splice(0) ?? []) ON[e.type]?.(e);
    for (const e of g.felt?.splice(0) ?? []) {
      FELT[e.type]?.(e);
      anti.on(e, g);
      if (g.raid && e.who === 'player' && (e.type === 'guard' || e.type === 'parry')) raid.brave();
    }
  }

  // 角色身上的小事：她離地時的影子、誰睡著了、她的眼睛、隊友倒下
  function people(g) {
    const b = g.boss,
      up = b.air || 0;
    if (shadow) {
      shadow.position.y = 0.012 - up;
      shadow.scale.setScalar(1 + up * 0.22);
    }
    if (glowOf) glowOf.position.y += up;
    if (mine) mine.position.y = 0.012 - (g.player.air || 0);
    me.hero?.sleep(g.player.state === 'sleep' ? 1 : 0);
    pal.hero?.sleep(g.ally.state === 'sleep' ? 1 : 0);
    // 前三條血眼瞼半垂，斬斷主根之後才完全睜開
    cap.face?.open((b.bar === 3 && b.state !== 'pull') || (b.state === 'oath' && b.t > FINALE.reform.clear) ? 1 : 0);
    if (away(b)) cap.root.visible = cap.world.visible = false;
    if (mate) mate.visible = !g.ally.dead;
  }

  // 花瓣與地上的軌跡：靜止時凍住花瓣的時間，之後接著走；第四階段疏一些，才看得清她的劍
  function petals(dt, g) {
    const b = g.boss,
      win = path.material.uniforms.uWin;
    if (S.still > 0) {
      S.still -= dt;
      S.lag += dt;
    }
    if (S.lag) time.value -= S.lag;
    // 地上的軌跡一格一道，共 36 格，全部照畫要一萬八千個面：只畫到最後一道還看得到的。被掃掉的花瓣 0.8 秒就散完
    const slots = path.geometry.attributes.aS.array;
    let top = 0;
    for (let k = 0; k < CFG.path.max; k++) {
      const born = slots[k * each * 3],
        gone = slots[k * each * 3 + 1];
      if (born > 0 && (gone <= 0 || time.value - gone < 1)) top = k + 1;
    }
    path.geometry.instanceCount = top * each;
    if (band) band.geometry.setDrawRange(0, (band.geometry.index.count / CFG.path.max) * top);
    even.update(dt, g, ctx.prefs.density);
    if (b.state === 'finale' && win.value >= 0) win.value = min(0.95, win.value + dt * 0.55);
    // 正式 Demo 每格都會重算數量，這裡接著乘
    if (air)
      air.geometry.instanceCount = Math.round(
        air.geometry.instanceCount * AMOUNT * (b.bar === 3 && !g.over ? 0.4 * xiii.air : 1),
      );
  }

  // 第十三劍舉起來的時候，花瓣一陣一陣往劍上捲：四聲，越來越高；凝成一滴的時候，只剩一聲。
  // 落劍之後，她背後的花一片一片打開，一片一個音。沒有人接，只開得出三個音
  const CHIME = [1, 1.125, 1.265, 1.5, 1.685];
  function swirl(b) {
    const f = b.fin;
    if (b.state !== 'finale') return;
    if (f.phase === 'raise') {
      while (S.swirl < 4 && f.t > 0.12 + S.swirl * 0.3) {
        sfx('petal', { gain: 0.34 + S.swirl * 0.1, rate: 0.82 + S.swirl * 0.2 });
        S.swirl++;
      }
      if (S.swirl === 4 && f.dur - f.t < 0.42) {
        S.swirl++;
        sfx('glint', { gain: 0.8, rate: 1.75 });
      }
    } else
      while (S.chime < (f.phase === 'caught' ? 5 : f.phase === 'sheathe' ? 3 : 0) && f.t > 0.1 + S.chime * 0.13) {
        sfx('glint', { gain: 0.34, rate: CHIME[S.chime] });
        S.chime++;
      }
  }

  const cues = createCues({ cue, add, camera, cap, sfx });
  // 斬主根到她在中央重新現身：這段誰都打不到誰，先收起介面，字放到畫面下方（和登場同一個樣式）
  let film = false;
  const curtain = on => {
    if (on === film) return;
    film = on;
    document.body.classList.toggle('film', on);
  };
  // 每一格，規則與正式 Demo 的畫面走完之後。先處理事件，再讓每個特效照規則的狀態更新
  function paint(dt) {
    const g = game(),
      b = g.boss;
    react(g);
    if (!opening.on) curtain(b.state === 'oath' && b.t > FINALE.release.grab - 0.15 && b.t < FINALE.reform.clear + 0.6);
    g.anti = anti;
    // 第一次進庭院：說明她的被動
    if (!S.told && b.state === 'move' && b.bar < 3 && !g.over) {
      S.told = true;
      say(t('anti.start'), t('anti.startSub'), 4.2);
    }
    trio.update(dt, g);
    raid.update(dt, g);
    relay.update(dt, g);
    hush();
    arts.update(dt, g);
    anti.update(dt, g);
    duel.update(dt, g, anti.lit);
    ghosts.update(dt, g);
    reform.update(dt, g);
    people(g);
    items.update(dt, g);
    weight.update(dt, g);
    reading(dt, g);
    strikes.update(dt);
    if (glowOf) glowOf.intensity *= 1 + 2.4 * weight.flare;
    xiii.update(dt, g);
    for (const q of [roll, bloom]) q.update(dt);
    barrage.update(dt, g);
    aura.update(dt);
    // 她的步調越高，劍光越盛
    if (b.bar < 3 && cap.sword.aura) cap.sword.aura.uniforms.uA.value *= 1 + 0.7 * max(0, g.heat - 0.5) * 2;
    swirl(b);
    severed.update(dt, g);
    last.update(dt, g);
    petals(dt, g);
    drawMarks(dt, g);
    cues.draw(b);
    scatter.update(dt);
    swing(dt, b);
  }

  // 花瓣讀劍：落櫻斬的前兆期間，玩家放劍技或隊友正在出劍，縫就畫亮一點，別的刀光淡一點
  let busy = 0;
  const reading = (dt, g) => {
    const on = g.boss.state === 'tele' && g.boss.move === 'petal' && g.boss.target === 'player',
      noisy = ['skill', 'attack'].includes(g.player.state) || g.ally.state === 'attack' || g.ally2.swing > 0;
    busy += ((noisy ? 1 : 0) - busy) * ease(9, dt);
    zone.reading = on;
    strikes.soften(on ? 0.4 : 1);
    slit.update(dt, busy);
  };
  // 打鬥中的鏡頭由 rig 決定。過場（登場、行禮、最後）與睡著時看向外圍的樁，鏡頭本來就不拍玩家，照正式 Demo 的
  const rigged = () => {
    const g = game(),
      b = g?.boss,
      s = g?.player.state;
    return !(
      !g ||
      g.over ||
      !zone.on ||
      opening.on ||
      ['intro', 'oath', 'freed', 'pull', 'still', 'crack', 'cough'].includes(b.state) ||
      s === 'sleep' ||
      s === 'gone' ||
      (S.pole ?? 0) > 0.02
    );
  };
  // 每一格最後：站好位置 → 過肩等動作 → 保證看得到自己
  function eyes(dt, raw) {
    const on = (S.eyes = rigged());
    shoulder(dt);
    if (on) {
      // 正式 Demo 在彈反的慢動作時把視野收窄，照它收了幾成把鏡頭也推近
      S.zoomed = clamp((1 - camera.fov / (camera.aspect < 1 ? 66 : 50)) / 0.16);
      rig.follow(game(), raw);
    } else rig.rest();
    lens(dt);
    gaze(dt);
    // 連擊的鏡頭自己會把玩家留在畫面裡，不再往回轉
    if (on && shot.update(dt) < 0.4) framing.keep(game().player);
    shot.rest(raw);
    // 規則要知道「畫面上的往前」是哪個方向：她從身邊衝過的那一下，走位才不會左右顛倒
    if (game()) game().input.face = steady.face;
  }
  // 鏡頭還在轉的時候，搖桿照畫面的方向走；轉完就和規則一樣，不必換算
  const stick = { x: 0, y: 0, bent: false },
    aimStick = () => {
      const g = game(),
        bent = Math.abs(steady.lag) > 0.02;
      if (!g) return;
      if (bent || stick.bent) [g.input.x, g.input.y] = steerBy(steady.lag, stick.x, stick.y);
      Object.assign(g.input, { sx: stick.x, sy: stick.y });
      stick.bent = bent;
    };
  // 劍技的轉身：庭院的轉向是從目前角度慢慢靠過去，所以每格先扣掉上一格加的，再加新的，不然會越轉越多
  let spun = 0;
  const unspin = () => {
      me.root.rotation.y -= spun;
      spun = 0;
    },
    spin = () => {
      spun = turn.player;
      me.root.rotation.y += spun;
    };
  // 選單開著：正式 Demo 的庭院自己會停，外面這一層的特效、鏡頭與排好的下一段也要停
  let held = false;
  const begin = () => {
    held = false;
    music?.uncue();
    cut(); // 開場播到一半就按再來一場
    curtain(false);
    unspin();
    turn.player = 0;
    lunge.clear();
    Object.assign(S, {
      refused: -9, shut: -9, vow: false, final: false, still: 0, lag: 0, slow: 0, gone: false, cut: false, lens: 0, high: 0,
      coughs: 0, chime: 9, hitch: null, drops: [], early: [], rest: {}, scale: [], gaps: [0, 0, 0], streak: 0, longest: null,
      gripped: 0, shot: '', freed: false,
    });
    cap.root.visible = true;
    last.clear();
    shot.clear();
    scatter.clear();
    trail.clear();
    arts.clear();
    anti.clear();
    trio.reset();
    raid.clear();
    for (const q of [duel, ghosts, reform, items, weight, strikes, roll, bloom, aura, clash, even, severed, barrage, relay])
      q.clear();
    swat.t = 9;
    xiii.clear();
    cues.reset();
    S.quake = S.kick = S.her = S.toHer = S.lull = S.rush = queue.hold = 0;
    queue.later = null;
    const first = !ctx.world.metCaptain;
    ctx.world.metCaptain = true;
    queue.quiet = first;
    zone.begin();
    ctx.why?.reset();
    queue.quiet = false;
    // 正式 Demo 拿電腦的上限當分母，手機沒降過也寫 81%。照這台裝置自己的上限算
    ctx.res = ctx.renderer.getPixelRatio() / ctx.sharp();
    game().oath = ctx.world.oath;
    game().boss.honour = keeps(ctx.world, 'resolve');
    if (game().boss.honour && !first) sfx('salute', { gain: 0.5 });
    S.told = !first;
    if (first) opening.start(game().boss);
  };
  // 自動調整解析度的時候記下來：第幾秒、變成幾成
  ctx.scaled = k => zone.game && zone.on && (S.scale ??= []).push([zone.game.time, k]);
  const api = Object.create(
    zone,
    Object.getOwnPropertyDescriptors({
      begin,
      restart: begin,
      get game() {
        return zone.game;
      },
      get on() {
        return zone.on;
      },
      // 現在打到哪一段（core/why.mjs 分段記）
      get stage() {
        const b = zone.game.boss;
        if (b.state === 'intro') return '登場';
        if (b.state === 'cough' || b.state === 'oath') return '斬主根';
        return b.state === 'finale' ? '十三劍' : b.bar < 3 ? `第${'一二三'[b.bar]}條血` : '對劍與四招';
      },
      get report() {
        const o = ctx.world.oath;
        return (
          // 正式 Demo 寫的倍率是電腦的上限；手機的上限低一截，照實際的寫，也註明是哪一種裝置
          zone.report
            .replace(/（倍率 [\d.]+）/, `（倍率 ${ctx.sharp().toFixed(2)}）`)
            // 25.0 是手機的晚半拍，另外數（core/why.mjs）；這裡只數真的掉一格的（game.mjs）
            .replace('超過 25 ms', '超過 29 ms')
            // 正式 Demo 的對照表沒有「使用道具」
            .replace(/undefined (?=\d)/g, '使用道具 ') +
          '\n' +
          petalWhy(zone.game.stats.petals) +
          wearText(zone.game.stats) +
          squadText(zone.game.raid) +
          // 越後面越多是手機發燙，整場平均是別的原因
          (S.drops?.length ? `每分鐘掉格：${Array.from(S.drops, n => n ?? 0).join('、')}\n` : '') +
          (S.early?.length ? `第一分鐘每 10 秒：${Array.from(S.early, n => n ?? 0).join('、')}\n` : '') +
          // 一直連著掉是顯示卡來不及，零零星星是系統偶爾搶走時間
          (S.longest
            ? `掉格長短：差一格 ${S.gaps[0]}、差兩格 ${S.gaps[1]}、更久 ${S.gaps[2]}；最長連續 ${S.longest.n} 格（開打 ${S.longest.at.toFixed(0)} 秒）${S.longest.n > 300 ? '，像是更新率被鎖住，手機可能開著低耗電模式' : ''}\n`
            : '') +
          (Object.keys(S.rest ?? {}).length
            ? `「其他」裡面：${Object.entries(S.rest)
                .sort((a, b) => b[1] - a[1])
                .map(([k, n]) => `${k} ${n}`)
                .join('、')}\n`
            : '') +
          (S.scale?.length
            ? `解析度變化：${S.scale.map(([at, k]) => `${at.toFixed(0)} 秒 ${Math.round(k * 100)}%`).join('、')}\n`
            : '') +
          (S.hitch ? `最久那一格：${Math.round(S.hitch.ms)} ms，開打 ${S.hitch.at.toFixed(0)} 秒，她在${S.hitch.what}\n` : '') +
          (ctx.why?.text() ?? '') +
          // 2026-12-26 第 16 場：以為打的是試玩連結，其實是官網，差點把舊版的掉格算到新版頭上
          `哪一版：${HERE}，${new Date(performance.timeOrigin).toLocaleTimeString('sv').slice(0, 5)} 開的頁面\n` +
          `裝置：${phone ? '手機' : '電腦'} ${innerWidth}×${innerHeight}；減少閃爍：${flash.calm ? '開' : '關'}\n` +
          (o.id ? `誓約：${ctx.t('oath.' + o.id)}（${o.broken ? '違誓' : '守住'}）` : '誓約：沒有立誓')
        );
      },
      // 記下最久那一格掉在哪裡：真機第 7 場有一次 248 ms，查不出是哪一刻
      slow(ms, cost, parts) {
        const g = zone.game,
          minute = Math.floor((g?.time ?? 0) / 60);
        ctx.why?.slow(g?.time ?? 0);
        if (g) (S.drops ??= [])[minute] = (S.drops[minute] ?? 0) + 1;
        if (g && !minute) {
          const ten = Math.floor(g.time / 10);
          (S.early ??= [])[ten] = (S.early[ten] ?? 0) + 1;
        }
        if (g) {
          (S.gaps ??= [0, 0, 0])[ms < 42 ? 0 : ms < 59 ? 1 : 2]++;
          S.streak = (S.streak ?? 0) + 1;
          if (S.streak > (S.longest?.n ?? 0)) S.longest = { n: S.streak, at: g.time };
        }
        const what = g && restOf(g);
        if (what) (S.rest ??= {})[what] = (S.rest[what] ?? 0) + 1;
        if (g && ms > (S.hitch?.ms ?? 0))
          S.hitch = { ms, at: g.time, what: `「${CFG.moves[g.boss.move]?.name ?? '沒有出招'}」（${g.boss.state}）` };
        zone.slow(ms, cost, parts);
      },
      // 攻略組其他人現在站在哪裡（檢查用）
      get raid() {
        return raid;
      },
      // 手機手勢讀的是最先落下的那一個圈。場上同時有好幾個圈，不能讓外面自己去找
      get cue() {
        return cue;
      },
      get opening() {
        return opening.on;
      },
      get reading() {
        return !!zone.reading;
      },
      pause() {
        held = true;
        zone.pause();
      },
      resume() {
        held = false;
        zone.resume();
      },
      update(dt, raw = dt) {
        if (held) dt = raw = 0;
        tick(raw);
        primer.step();
        if (raw <= 0.029) S.streak = 0;
        S.slow = max(0, S.slow - raw);
        S.quake = max(0, S.quake - raw * 2.6);
        S.kick = max(0, S.kick - raw * 3.2);
        swat.t += raw;
        unspin();
        aimStick();
        let pace = S.slow > 0 ? dt * 0.25 : game()?.boss.state === 'freed' && game().boss.fin ? dt * 0.6 : dt;
        // 喊了 Switch：彈反的慢動作不等它走完，把正式 Demo 放慢的那幾成補回來，隊友才衝得快
        S.rush = max(0, S.rush - raw);
        if (S.rush > 0) pace /= 1 - (1 - LULL.rate) * smooth(min(1, S.lull / LULL.time / 0.45));
        S.lull = max(0, S.lull - pace);
        ward.update(pace);
        nests.update();
        zone.update(pace, raw);
        spin();
        paint(dt);
        // 無光之影熄燈：黑衣服會和夜色混在一起，把玩家自己的輪廓光加亮（層主 2026-12-23）
        const b = game()?.boss,
          out = b?.move === 'shadow' && b.state === 'tele' && !game().over;
        S.outline = (S.outline ?? 0) + ((out ? 1 : 0) - (S.outline ?? 0)) * ease(out ? 9 : 4, dt);
        me.hero?.outline(S.outline);
        eyes(dt, raw);
        cues.keep();
        if (weight.dip) {
          camera.position.y += weight.dip;
          camera.updateMatrixWorld();
        }
        if (S.quake > 0 && !held && !flash.calm && !ctx.prefs?.calm) {
          const q = S.quake * S.quake * 0.07,
            c = performance.now() / 1000;
          camera.position.x += sin(c * 67) * q;
          camera.position.y += sin(c * 79) * q;
          camera.updateMatrixWorld();
        }
        clash.update(raw);
        opening.update(dt, game().boss);
        // 前三條血放哪一首由正式 Demo 的庭院決定（sound.play），第四階段換成〈歸誓〉
        if (zone.on) music?.scene(S.vow && !game().over ? 'vow' : sound.state().track, null, S.vow ? 2.4 : 1.4);
      },
      // 每格畫完之後（game.mjs）
      painted: renderer => barrage.painted(renderer),
      warm() {
        const off = [];
        root.traverse(o => {
          if (!o.visible) {
            off.push(o);
            o.visible = true;
          }
        });
        ctx.renderer.compile(ctx.scene, camera);
        for (const o of off) o.visible = false;
        barrage.warm(ctx.renderer);
        const empty = fill(root);
        zone.warm();
        // 替身有兩種外皮（fx/double.mjs），上面只畫到櫻花那種。殘影的黑影也先畫一次，第一次有人睡著時才不會頓一下
        double.wear('shadow');
        zone.warm();
        double.wear('petal');
        empty();
      },
      // jumpBar(4)：直接到她停下劍的那一刻
      dev: {
        ...zone.dev,
        jumpBar(n) {
          zone.dev.jumpBar(min(n, 3));
          if (n > 3) nextBar(zone.game);
        },
      },
      input: {
        ...zone.input,
        press: (key, arg) => {
          cut();
          zone.input.press(key, key === 'dodge' ? dodgeBy(steady.lag, arg) : arg);
        },
        steer: d => {
          cut();
          zone.input.steer(dodgeBy(steady.lag, d));
        },
        move: (x, y) => {
          if (x || y) cut();
          Object.assign(stick, { x, y });
          zone.input.move(x, y);
        },
      },
      dispose() {
        curtain(false);
        sound.intensity(1, 600); // 打到一半離開：壓低的配樂要還回去
        ctx.scaled = null;
        hud.release();
        cues.dispose();
        opening.dispose();
        arts.dispose();
        anti.dispose();
        trio.dispose();
        raid.dispose();
        for (const q of [duel, ghosts, double, items, weight, strikes, roll, bloom, aura, clash, slit, barrage, relay])
          q.dispose();
        xiii.dispose();
        vignette.dispose();
        trail.dispose();
        zone.dispose();
      },
    }),
  );
  return api;
}
