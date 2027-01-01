// 規則送出的事件 → 畫面、聲音與訊息。正式 Demo 不認得的事件都在這張表；要加新事件就在這裡加一列。
import { CFG, FINALE } from './rules/config.mjs';
import { floating } from './rules/airborne.mjs';
import { sin, cos, atan2, max } from '../core/math.mjs';
import { oathEvents } from '../ui/oath.mjs';
import { lookOf } from './fx/thirteen-fx.mjs';

export function createEvents({
  path, game, xiii, sfx, S, flash, strikes, t, say, ctx, hud, me, cap, reform, sound, music, duel, ghosts, ring, items, fire,
  shards, queue, barrage, exposed,
}) {
  // 地上的軌跡依序亮起
  const order = list => {
    const N = list.length || 1,
      mark = (attr, n, slot, v) => {
        for (let i = 0; i < n; i++) attr.setZ(slot * n + i, v);
        attr.needsUpdate = true;
      },
      pn = path.geometry.attributes.aS.count / CFG.path.max;
    list.forEach((q, i) => mark(path.geometry.attributes.aS, pn, q.slot, (i / N) * 6));
    path.material.uniforms.uWin.value = 0;
  };
  const last13 = hit => {
    const b = game().boss;
    xiii.sword(13, b.x, b.z, b.f, hit);
    sfx('strike', { rate: 0.7 });
    sfx('petal', { gain: 0.8, rate: 0.6 });
    sfx('gust', { gain: 0.9, rate: 0.7 });
    S.quake = flash.calm ? 0 : 1.2;
    S.kick = 1.4;
    S.chime = 0;
  };
  // 單挑開場：劍插進石板，裂紋一路竄到兩名隊友腳下
  function grip(g) {
    const b = g.boss,
      x = b.x + sin(b.f) * 0.62,
      z = b.z + cos(b.f) * 0.62;
    strikes.crack({ x, z, f: b.f, size: 3 });
    strikes.dust({ x, z, size: 4.2 });
    strikes.chips({ x, z, kind: 'stone', size: 3, up: 1.1 });
    strikes.chips({ x, z, kind: 'dusk', size: 4.6, up: 1, color: '#8f6bff' });
    for (const a of [g.ally, g.ally2]) {
      const dx = a.x - x,
        dz = a.z - z,
        f = atan2(dx, dz);
      for (const [i, k] of [0.3, 0.62, 0.95].entries())
        strikes.crack({ x: x + dx * k, z: z + dz * k, f, size: 1.1 + 0.25 * i, long: 1.5, delay: 0.05 + i * 0.07 });
      strikes.dust({ x: a.x, z: a.z, size: 2.2, delay: 0.2 });
    }
  }
  // 連擊的特效在 fx/last-arts-fx.mjs，這裡只補聲音與文字
  const play = Object.fromEntries(Object.entries(barrage.ON).map(([k, f]) => [k, e => f(e, game())]));
  const ON = {
    ...oathEvents({ t, say, sfx, world: ctx.world }),
    ...play,
    // 起手就把音樂壓下去，打完再回來：安靜的時候，每一劍才聽得清楚
    art: e => {
      play.art(e);
      // 還掛著的說明先收起來，不擋她的臉
      document.querySelector('#msg')?.classList.add('off');
      sfx('dim', { gain: 0.8 });
      sound.intensity(e.k === 'demise' ? 0.12 : 0.3, 350);
    },
    artEnd: e => {
      play.artEnd(e);
      sound.intensity(1, 1400);
    },
    // 櫻滅踏地：人還在空中的話，最後一刀彈不開，先說清楚
    stomp: e => {
      play.stomp(e);
      // 放在她的圈旁邊：人飛得很高，放在他頭上會疊到血條。直拿時圈的上方是招式大字，所以放下面
      if (floating(game().player)) hud.num(t('art.shut'), e.x, innerWidth < innerHeight ? -0.75 : 2.1, e.z, '#b9d6f2', true);
    },
    // 分出勝負：前兆、熄燈與連擊壓低的配樂都放回來，不然回到別的地圖還是小聲的
    over: () => sound.intensity(1, 900),
    scratch: e => {
      if (e.open) {
        hud.hurt();
        sfx('hurt', { gain: 0.8 });
        return exposed(e);
      }
      hud.num(
        (e.r === 'hit' ? '-' : '') + Math.max(1, Math.round(e.dmg)),
        e.x,
        2 + (game().player.air ?? 0),
        e.z,
        e.r === 'hit' ? '#ee9484' : '#9fc6ea',
      );
      if (e.r === 'hit') {
        hud.hurt();
        me.jolt?.(1.6, 1, 0.8);
        sfx('hurt', { gain: 0.5, rate: 1.15 });
      } else {
        me.jolt?.(1.4, 0.4, 0.5);
        sfx('guard', { gain: 0.4, rate: 1.2 });
      }
    },
    // 反英雄：第一次說明，之後只有聲音與介面上的格子
    heroUp: e => {
      sfx('dim', { gain: 0.35 + e.n * 0.06, rate: 0.8 + e.n * 0.07 });
      cap.jolt?.(-0.6, 0.2, 0);
      if (S.solo) return;
      S.solo = true;
      say(t('hero.first'), t('hero.firstSub'), 3.6, true);
    },
    heroOff: () => sfx('unbind', { gain: 0.45, rate: 1.2 }),
    counter: e => {
      sfx('parry', { rate: 0.8 });
      sfx('guard', { gain: 0.6 });
      S.slow = max(S.slow, flash.calm ? 0 : 0.22);
      S.quake = max(S.quake, 0.6);
      hud.num(t('num.counter'), e.x, 2.3, e.z, '#ffd9a0', true);
      if (e.who === 'player') {
        me.jolt?.(3.4, 0.8, 0.8);
        say(t('say.counter'), t('say.counterSub'), 1.5, true);
      }
    },
    // 步調第一次升到頂，她從此認真到底。十三劍打到一半不插話
    keen: () => {
      if (game().boss.state === 'finale') return;
      cap.jolt?.(-0.8, 0.3, 0);
      sfx('salute', { gain: 0.45, rate: 1.1 });
      if (S.keened) return;
      S.keened = true;
      say(t('say.keen'), t('say.keenSub'), 2.6);
    },
    lowered: () => {
      sfx('wake', { gain: 0.5 });
      say(t('say.lowered'), t('say.loweredSub'), 1.4);
    },
    flow: e => hud.num(t('num.flow', { n: e.n }), game().boss.x, 2.5, game().boss.z, '#f0cf9a', true),
    cough: () => {
      sfx('dim');
      say(t('b4.halt'), t('b4.haltSub'), 5);
      S.coughs = 0;
    },
    roused: e => e.who === 'player' && say(t('b4.roused'), '', 2),
    oath: () => {
      say(t('b4.oath'), '', 4);
      S.cut = false;
    },
    bloomAway: e => reform.away(e.x, e.z),
    bloomBack: e => {
      reform.back(e.x, e.z);
      S.quake = max(S.quake, flash.calm ? 0 : 0.5);
    },
    finale: () => {
      sound.intensity(0.4, 0);
      order(game().path);
      S.still = FINALE.still;
      say(t('move.finale'), t('b4.finaleSub'), 3.4);
      sfx('petal');
      xiii.begin();
    },
    go: () => {
      sound.stop();
      // 靜止時壓到四成，第一劍開始就要回來，不然〈歸誓〉整段都聽不清楚。留兩成給劍的提示音
      sound.intensity(0.8, 0);
      S.vow = true;
    },
    // 每一劍都有劍壓、地上的痕與震動；每組的第四劍再加一層低音、衝擊圈和極短的慢動作
    sword: e => {
      const L = lookOf(e.n),
        big = e.heavy || L.slam;
      sfx('strike', { rate: 0.92 + e.n * 0.018 });
      sfx(big ? 'burst' : L.k === 1 ? 'rush' : 'gust', { gain: big ? 0.85 : 0.5, rate: big ? 0.72 : 1.15 + e.n * 0.02 });
      // 她出劍時會往前踏（lunge.mjs），花瓣從模型現在的位置飛出去
      xiii.sword(e.n, cap.root.position.x, cap.root.position.z, e.f);
      S.quake = max(S.quake, flash.calm ? 0 : big ? 1 : 0.5);
      S.kick = big ? 1 : 0.5;
      if (e.heavy && !flash.calm) S.slow = max(S.slow, 0.09);
    },
    allyGuard: e => {
      sfx('guard', { gain: 0.7 });
      hud.num(t('num.guard'), e.x, 2, e.z, '#f0d9a6');
    },
    // 第十三劍的說明先講完：舉劍時畫面全留給花刃，名字在她血條下面那一列
    gap: e => {
      const g = game();
      e.n < 12
        ? say(t('b4.gap'), g.ally.dead || g.ally.tank ? '' : t('b4.gapSub'), 1.4)
        : say(t('b4.pause'), t('b4.raiseSub'), 2);
    },
    // 花與極光往劍上收：沙沙聲一次比一次高（paint）
    raise: () => {
      music?.hush(true);
      sfx('salute', { rate: 0.82 });
      sfx('gust', { gain: 0.7, rate: 0.5 });
      S.swirl = 0;
    },
    caught: e => {
      last13(e);
      sfx('parry', { rate: 0.8 });
      sfx('parry', { gain: 0.6, rate: 1.24 });
      sfx('burst', { gain: 0.9, rate: 0.6 });
      sfx('glint', { gain: 0.5 });
      xiii.clash((e.x + game().boss.x) / 2, (e.z + game().boss.z) / 2, true);
      S.slow = flash.calm ? 0 : 0.5;
      music?.hush(false);
      hud.num(t('b4.caughtNum'), e.x, 2.1, e.z, '#f0cf9a', true);
      // 先看花開（fx/last-drop.mjs），花開滿了再說
      queue.hold = 2.6;
      queue.later = [t('b4.caught'), t('b4.caughtSub'), 2.8];
    },
    unanswered: e => {
      last13();
      sfx('burst', { gain: 0.9, rate: 0.6 });
      music?.hush(false);
      say(t(e.last ? 'b4.noOne' : 'b4.waits'), e.last ? '' : t('b4.raiseAgain'), e.last ? 1.8 : 1.3);
    },
    duel: () => {
      path.material.uniforms.uWin.value = -1;
      say(t('b4.duel'), t('b4.duelSub'), 2.8);
      // 撐過十三劍，喘一口氣：回了多少血要看得到（rules/finale.mjs）
      const p = game().player;
      if (p.state === 'down' || p.hp <= 0) return;
      sfx('wake', { gain: 0.6 });
      hud.num('+' + Math.round(FINALE.breath * 100), p.x, 2.2, p.z, '#8ff2b0', true);
    },
    // 石板多半在她露出破綻時亮起來，那時畫面寫著「快進攻」：換一句，叫人打完一招就走
    wild: () => {
      sfx('roots', { gain: 0.5 });
      if (game().boss.state === 'stagger') say(t('say.stagger'), t('b4.slabSub'), 1.8);
    },
    erupt: () => sfx('burst', { gain: 0.5 }),
    shield: () => {
      sfx('guard');
      say(t('b4.shield'), t('b4.shieldSub'), 3);
    },
    // 第二名隊友：正式 Demo 的畫面不認得，訊息在這裡出
    sleep2: () => {
      sfx('sleep');
      say(t('say.sleep2'), t('say.sleepAllySub'), 3, true);
    },
    wake2: () => {
      sfx('wake');
      say(t('say.wake2'), '', 1.6);
    },
    bind2: () => {
      sfx('bind');
      say(t('say.bind2'), t('say.bindAllySub'), 2.2, true);
    },
    unbind2: () => sfx('unbind'),
    gone2: () => say(t('say.gone2'), '', 2.4, true),
    hit2: e => hud.num('-' + Math.round(e.dmg), e.x, 2, e.z, '#ee9484'),
    // 單挑：她收走兩名隊友，光幕圍成一圈
    duelCall: () => {
      sfx('dim');
      sfx('embrace', { gain: 0.9, rate: 0.7 });
      S.her = 1.9;
      S.quake = flash.calm ? 0 : 0.7;
      sound.intensity(0.35, 500);
      say(t('duel.start'), t('duel.startSub'), 3.8, true);
    },
    taken: () => {
      sfx('bind');
      sfx('burst', { gain: 0.95, rate: 0.62 });
      sfx('roots', { gain: 0.8, rate: 0.8 });
      S.quake = flash.calm ? 0 : 1.5;
      sound.intensity(1, 900);
      grip(game());
    },
    duelOpen: e => {
      const b = game().boss;
      sfx('unbind', { gain: 0.5, rate: 1.2 });
      hud.num(t('duel.open', { n: e.n, all: CFG.duel.need }), b.x, 2.6, b.z, '#bff7ec', true);
    },
    duelEnd: e => {
      duel.end();
      sfx('unbind');
      sfx('wing', { gain: 0.6 });
      say(t('duel.end.' + e.how), t(e.how === 'lost' ? 'duel.end.lostSub' : 'duel.end.sub'), 3);
    },
    rootSealed: e => {
      const now = game().time;
      if (now - (S.shut ?? -9) < 0.8) return;
      S.shut = now;
      hud.num(t('num.rootSealed'), e.x, 1.7, e.z, '#b9a4ff');
    },
    // 殘影：第一次出現時說明
    ghost: e => {
      ghosts.start(game().boss, e.id, e.k);
      S.tags = (S.tags ?? 0) + 1;
      if (S.tags <= 6) {
        const q = game().ghosts.at(-1),
          s = q.id % 2 ? 1.25 : -1.25;
        hud.num(t('ghost.tag'), q.x + cos(q.f) * s, 2.55, q.z - sin(q.f) * s, '#cdb4ff');
      }
      if (!S.ghosted) {
        S.ghosted = true;
        say(t('ghost.first'), t('ghost.firstSub'), 3.2, true);
      }
    },
    ghostHit: e => {
      me.jolt?.(1.8, 1, 0.8);
      hud.hurt();
      sfx('hurt', { gain: 0.7 });
      hud.num('-' + Math.round(e.dmg), e.x, 2, e.z, '#c3a6ff');
    },
    ghostGuard: e => {
      sfx(e.parry ? 'parry' : 'guard', { gain: 0.7, rate: 1.2 });
      if (e.parry) ring({ move: 'ghost' }, 0.8, { color: '#c3a6ff', ember: '#7a5cff' });
      else me.jolt?.(1.6, 0.6, 0.4);
      hud.num(t(e.parry ? 'num.parry' : 'num.ghost'), e.x, 2, e.z, '#c3a6ff');
    },
    ghostMiss: e => {
      if (e.near) hud.num(t('num.evade'), e.x, 2, e.z, '#6fe3d2');
    },
    // 藥水與回復結晶
    use: e => {
      const p = game().player;
      if (e.k === 'crystal') {
        sfx('salute', { gain: 0.4, rate: 1.4 });
        hud.num(t('item.word'), p.x, 2.2, p.z, '#8ff2b0', true);
      }
    },
    used: e => {
      items.used(e.k);
      sfx(e.k === 'crystal' ? 'glint' : 'wake', { gain: 0.7 });
    },
    // 連按時不要一直冒出同一句，疊在一起看不清楚
    cannot: e => {
      const p = game().player,
        now = game().time;
      if (now - (S.refused ?? -9) < 1) return;
      S.refused = now;
      hud.num(t(e.none ? 'item.none' : 'item.full'), p.x, 2.1, p.z, '#9fb2c2');
    },
    dead: e => {
      sfx('lose');
      fire(shards, e.x, e.z);
      if (e.who !== 'player') say(t(e.who === 'ally' ? 'b4.allyDead' : 'b4.allyDead2'), t('b4.allyDeadSub'), 3, true);
    },
    pull: () => {
      S.vow = false;
      sound.stop();
      sfx('root');
      say(t('b4.pull'), '', 1.6);
    },
    crack: () => {
      sfx('burst');
      say(t('b4.now'), t('b4.nowSub'), 5);
    },
  };
  return { ON };
}
