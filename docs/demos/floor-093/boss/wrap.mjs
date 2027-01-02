// 正式 Demo 的庭院照原樣用，只把交給它的 ctx 包一層：文字依情況換一句、新招借用音色、台詞排隊。
// 這樣正式檔案一個字都不用改。
import { CFG } from './rules/config.mjs';
import { nameOf } from './rules/arts.mjs';
import { keeps } from '../core/oath.mjs';
import { max } from '../core/math.mjs';

// 結果與提示依「怎麼輸的」（g.why）換一句：這些鍵改讀 b4.<原因>.<say｜sub｜res>
const BY_CAUSE = {
  'say.meGone': 'say', 'say.lose': 'say', 'say.meGoneSub': 'sub', 'say.loseSub': 'sub', 'result.gone': 'res',
  'result.lose': 'res',
};

// 放劍技的途中被她打倒：滿血也會這樣（CFG.player.bare），結果頁要寫出原因
const caught = g => g.why === 'dead' && g.stats.lastHit?.was === 'skill';

// 沒有自己聲音的招：前兆借用音色相近的，改音高。[借誰的, 音高, 音量]。音效包裡有同名的就用它自己的
export const BORROWED = {
  triple: ['refuse', 1.16], triple2: ['beat', 1.3], triple3: ['link', 0.82, 1.1], spin: ['gust', 0.78, 0.55],
  stance: ['salute', 0.72, 0.8], riposte: ['link', 1.25], flurry: ['refuse', 1.34], flurry2: ['beat', 1.45],
  flurry3: ['beat', 1.6], flurry4: ['beat', 1.75], flurry5: ['link', 0.74, 1.15], fall: ['wing', 0.82], cross: ['echo', 1.12],
  cross2: ['link', 1.05],
};
// 對劍的三招和別的音效同名（chop 是玩家斬中），前兆另外用舉劍的聲音，三招三種高低
export const RAISE = { chop: 0.86, sweep: 1, thrust: 1.18 };
// 四招劍技發動時的高低
const PITCH = { slant: 1, sonic_leap: 1.14, vertical_arc: 0.9, horizontal_square: 0.82 };

export function wrapContext(ctx, game) {
  // quiet：登場時不說話；hold：重要訊息還要留幾秒；later：排在後面的那一句；after：等連擊打完才說的那一句
  // rest：連擊打完之後，再等幾秒才說
  const queue = { quiet: false, hold: 0, later: null, after: null, rest: 0 };

  const t = (k, v) => {
    const g = game();
    if (k === 'say.intro' && keeps(ctx.world, 'resolve')) k = 'oath.salute';
    if (g?.duel && k.startsWith('say.sleepAlly')) k = k.endsWith('Sub') ? 'duel.startSub' : 'duel.start';
    if (g?.why && BY_CAUSE[k]) k = BY_CAUSE[k] === 'res' && caught(g) ? 'b4.greed.res' : `b4.${g.why}.${BY_CAUSE[k]}`;
    if (g?.over === 'win' && g.last && k === 'result.win') k = g.heir ? 'b4.heir' : 'b4.ring';
    // 連斬的每一劍都用那一招的名字
    const [head, id] = k.split('.');
    if (['move', 'how', 'tell'].includes(head) && CFG.moves[id]?.of) k = head + '.' + nameOf(id);
    return ctx.t(k, v);
  };

  // 庭院的寫法是 sfx(招式名)，所以在這裡換
  const sfx = (name, o) => {
    const g = game(),
      b = g?.boss,
      { sound } = ctx,
      telling = !o && b?.state === 'tele' && b.move === name;
    if (telling && RAISE[name] && sound.has?.('raise')) return sound.sfx('raise', { rate: RAISE[name] });
    if (name === 'skill') return sound.sfx(name, { rate: PITCH[g?.player.skill] ?? 1, ...o });
    // 支援組打散的軌跡：小聲一點，才不會以為是自己掃到的
    if (name === 'sweep' && !o && g?.raid?.swept === g?.time) o = { gain: 0.25, rate: 0.9 };
    const v = name === 'rush' && telling ? ['dash', 1.22, 0.85] : !sound.has?.(name) && BORROWED[name];
    sound.sfx(v ? v[0] : name, v ? { rate: v[1], gain: v[2] ?? 1, ...o } : o);
  };

  // 登場時，台詞等她轉過身才出現。有人睡著的那幾秒，教學句排到後面，不蓋過「她變強了」
  // 連擊（rules/last-arts.mjs）一招三到八秒，說明框就在她臉上：打完再說。被打中的說明比其他的重要，不讓後來的蓋掉
  const REST = 1,
    midArt = () => (game()?.boss.state === 'art' || queue.rest > 0) && !game().over;
  const say = (...a) => {
    if (queue.quiet) return;
    // 喊 Switch 的那一聲浮在玩家頭上（fx/relay-fx.mjs），第一次用到才寫說明
    if (a[0] === ctx.t('say.switch')) return;
    // 亮圈的時候只看圈：不跳出「大破綻」
    if (game()?.relay?.cue > 0 && a[0] === ctx.t('say.stagger')) return;
    if (midArt()) {
      if (a[3] || !queue.after?.[3]) queue.after = a;
      return;
    }
    if (queue.hold > 0 && !a[3] && !game()?.over) queue.later = a;
    else ctx.hud.say(...a);
  };

  // 接棒的短招一下很重（rules/relay.mjs）：傷害數字寫大，隊友剛才那句「彈反」先收掉，才看得清楚這一下打多少
  const num = (label, x, y, z, color, big) => {
    const p = game()?.player,
      heavy = big && typeof label === 'number' && p?.state === 'skill' && p.gain >= 1.5;
    ctx.hud.num(label, x, heavy ? y + 0.2 : y, z, color, big);
    if (!heavy) return;
    for (const e of document.querySelectorAll('#nums .num'))
      if (e.textContent === String(label)) e.style.fontSize = `${Math.round(20 + 5 * p.gain)}px`;
      else if (e.textContent === ctx.t('num.parry')) e.textContent = '';
  };
  const sound = ctx.sound && Object.create(ctx.sound, { sfx: { value: sfx } }),
    hud = Object.create(ctx.hud, { say: { value: say }, num: { value: num } });
  const inner = new Proxy(ctx, {
    get: (o, k) => (k === 't' ? t : k === 'hud' ? hud : k === 'sound' ? sound : Reflect.get(o, k)),
    set: (o, k, v) => Reflect.set(o, k, v),
  });

  // 每一格（真實時間）：重要訊息留夠久了，就把排在後面的那句放出來
  const tick = raw => {
    queue.rest = game()?.boss.state === 'art' ? REST : max(0, queue.rest - raw);
    if (queue.after && !midArt()) {
      if (!game()?.over) ctx.hud.say(...queue.after);
      queue.after = null;
    }
    if (!(queue.hold > 0) || (queue.hold -= raw) > 0 || !queue.later) return;
    if (!game()?.over) ctx.hud.say(...queue.later);
    queue.later = null;
  };
  return { inner, t, queue, tick, say };
}
