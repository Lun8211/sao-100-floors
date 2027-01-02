// 碰撞的手感：格擋、彈反、挨打、她落劍時，兩邊的身體、鏡頭、時間與聲音怎麼反應。事件名稱同規則的 note()。
import { atan2, sin, cos, PI, max, min } from '../core/math.mjs';
import { between } from '../core/clash.mjs';
import { swat } from './poses/court-poses.mjs';
import { CFG } from './rules/config.mjs';

export function createFeel({
  me, trio, pal, raid, game, weight, old, clash, sfx, strikes, cap, xiii, queue, S, flash, arts, ward, roll, hud, t,
}) {
  // 碰撞的重量：格擋、彈反、挨打時兩邊的身體都要震一下。side：從哪一邊來
  const bodyOf = who => (who === 'player' ? me : who === 'ally2' ? trio.kin : who === 'wall' ? raid.line : pal),
    sideOf = (o, b) => {
      const d = atan2(b.x - o.x, b.z - o.z) - o.f;
      return sin(d);
    };
  // 玩家彈開她的劍：兩劍相碰的地方炸開，她的劍被撥到一邊、人往後仰，玩家順勢把劍揮出去
  let flip = 1;
  const ring = (e, power, tint = {}) => {
    const g = game(),
      b = g.boss,
      p = g.player,
      way = -(weight.WEIGHT[e.move]?.cut?.dir ?? (flip = -flip)),
      at = between(p, b);
    for (const o of old.sparks) if (o.visible && o.userData.t < 0.05 && o.userData.size > 1.5) o.visible = false;
    swat.t = 0;
    clash.hit({ ...at, side: way, power, ...tint });
    sfx('clang', { gain: 0.55 + 0.3 * power, rate: 1.06 - 0.1 * power + Math.random() * 0.05 });
    strikes.dust({ x: p.x - sin(at.f) * 0.35, z: p.z - cos(at.f) * 0.35, size: 1.9 * power, power: 0.9 });
    strikes.chips({ ...at, kind: 'petal', size: 3.2 * power, spread: PI, up: 1.1, color: '#f6cfda' });
    me.jolt?.(1.6 * power, 0.5, way * 0.9);
    if (!tint.color) cap.jolt?.(4.6 * power, 0.5, -way * 3.4 * power);
  };
  // 十三劍：兩劍相碰的地方炸開花瓣
  const mid = (g, e, big) => {
    const a = g[e.who];
    if (a) xiii.clash((a.x + g.boss.x) / 2, (a.z + g.boss.z) / 2, big);
  };
  // 劍技還沒收招就挨打，這一下比平常痛（CFG.player.greed）：跳一行大一點的紅字，聲音與震動都重一層
  const exposed = e => {
    const g = game(),
      p = g.player;
    // 放在身側、胸口的高度：頭上那裡正好是他打在她身上的傷害數字，會疊成一團
    hud.num(
      t('num.greed', { n: max(1, Math.round(e.dmg)) }),
      e.x + cos(p.f) * 0.95,
      1.45 + (p.air ?? 0),
      e.z - sin(p.f) * 0.95,
      '#ff6f5c',
      true,
    );
    sfx('heavy', { gain: 0.7, rate: 0.86 });
    me.jolt?.(3.2, 1.6, sideOf(p, g.boss) * 3);
    if (!flash.calm) S.quake = max(S.quake, 1.1);
  };
  const FELT = {
    sleep: () => {
      queue.hold = 4.2;
      S.slow = max(S.slow, flash.calm ? 0 : 0.8);
      S.quake = max(S.quake, 0.8);
    },
    guard: e => {
      const g = game(),
        big = arts.heavy(e.move) || e.move === 'finale4' ? 1.5 : 1;
      if (g.boss.state === 'finale') mid(g, e, false);
      bodyOf(e.who)?.jolt?.(4.6 * big, 1.8 * big, sideOf(g[e.who], g.boss) * 2.4);
      cap.jolt?.(1.6, 0, 0);
      if (e.who === 'player') S.quake = max(S.quake, 0.35 * big);
    },
    // 劍技最後一擊、主根浮起、被纏住：鏡頭震一下
    skillHit: e => {
      // 最後一擊多疊一層重的：地面跟著震
      if (e.last) sfx('finisher', { gain: e.id === 'horizontal_square' ? 1 : 0.75, rate: e.id === 'vertical_arc' ? 0.88 : 1 });
      if (e.last) {
        const p = game().player,
          big = e.id === 'horizontal_square';
        roll.roll({
          x: p.x + (big ? 0 : sin(p.f) * 1.4),
          z: p.z + (big ? 0 : cos(p.f) * 1.4),
          from: 0.4,
          reach: big ? 7 : 5,
          speed: 20,
          tall: big ? 1.3 : 0.9,
          color: '#5fa8ff', power: 0.7,
        });
      }
      if (e.last && !flash.calm) S.quake = max(S.quake, e.id === 'horizontal_square' ? 0.8 : 0.5);
    },
    root: () => {
      S.quake = max(S.quake, 1.2);
    },
    bind: () => {
      S.quake = max(S.quake, 0.65);
    },
    parry: e => {
      const g = game(),
        b = g.boss,
        mine = e.who === 'player',
        big = arts.heavy(e.move) ? 1.3 : 1;
      bodyOf(e.who)?.jolt?.(1.2, 0.9, 0.5);
      if (mine) {
        S.quake = max(S.quake, 0.5);
        S.lull = 0.55; // 和正式 Demo 的慢動作同時開始（court.mjs 的 LULL）
      }
      // 十三劍照原樣
      if (b.state === 'finale') {
        mid(g, e, true);
        if (!flash.calm) S.slow = max(S.slow, e.move === 'finale4' ? 0.16 : 0.06);
        return;
      }
      // 櫻滅的最後一刀在黑幕裡，火花小一點，畫面定住時才看得到那一線
      if (mine) e.move === 'sakura' ? ring(e, 0.4, { color: '#ffe3ec', ember: '#ff5f97' }) : ring(e, big);
    },
    hit: e => {
      const g = game();
      if (e.who === 'player' && e.was === 'skill') return exposed(e);
      bodyOf(e.who)?.jolt?.(2, 1.4, sideOf(g[e.who], g.boss) * 2.6);
      if (e.who === 'player') S.quake = max(S.quake, arts.heavy(e.move) ? 1 : 0.6);
    },
    damage: e => {
      if (e.kind === 'block') {
        // 雙翼擋下正面的攻擊（ward.mjs）：玩家的劍彈開，不會穿過去；羽瓣離開翼面，把光放掉，變回淡粉色
        const g = game(),
          p = g.player;
        ward.hit();
        if (e.who === 'player') {
          p.stopped = p.t;
          const at = between(p, g.boss, { reach: 1.5, y: 1.2 });
          strikes.chips({ ...at, f: at.f + PI, kind: 'petal', size: 1.5, spread: 1.3, up: 0.7, color: '#f3c9d6' });
        }
        return bodyOf(e.who)?.jolt?.(-1, 0.2, 0.6);
      }
      const g = game(),
        k = e.kind === 'strong' ? 1.7 : 0.8;
      cap.jolt?.(3.2 * k, 1.1 * k, sideOf(g.boss, g[e.who]) * 3 * k);
    },
    strike: e => {
      const b = game().boss;
      if (e.move === 'fall') {
        arts.slam(b.mark.x, b.mark.z, CFG.moves.fall.reach);
        S.quake = 1;
      }
      if (e.move === 'cross' || e.move === 'cross2') sfx('gust', { gain: 0.5, rate: 1.3 });
      weight.land(game(), e.move, e.echo);
      if (!flash.calm) S.quake = max(S.quake, min(1, (weight.WEIGHT[e.move]?.sag ?? 0) * 5));
    },
  };
  return { ring, FELT, exposed };
}
