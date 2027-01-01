// 倒下之後：花眠、被細根纏住、醒來，以及分出勝負。第四階段倒下就是死。
import { CFG } from './config.mjs';
import { note, say } from './base.mjs';
import { tanker, party, endDuel, awake, cover, wallUp } from './crew.mjs';
import { say2 } from './finale.mjs';
import { closeArt } from './last-arts.mjs';
import { breakRelay } from './relay.mjs';
import { wallDown } from './raid.mjs';

export function fall(g, a, taken = false) {
  // taken：單挑開始時被她收走，不是被打倒的
  const b = g.boss,
    me = a.who === 'player';
  breakRelay(g, a);
  if (a === g.wall) {
    // 頂不住了：兩個盾衛睡著，剩下的退下去換一組
    const held = b.target === 'wall';
    wallDown(g);
    if (held) b.target = 'player';
    if (held && !awake(g.player) && !cover(g)) end(g, 'lose');
    return;
  }
  if (b.bar === 3) {
    // 批次 2：第四階段會死
    a.hp = 0;
    a.state = 'gone';
    a.dead = true;
    a.t = 0;
    a.knock = null;
    a.tank = false;
    if (b.target === a.who) b.target = 'player';
    (g.extra ??= []).push({ type: 'dead', who: a.who, x: a.x, z: a.z });
    if (me) {
      g.why = 'dead';
      end(g, 'lose');
    }
    return;
  }
  a.hp = 1;
  a.sleeps++;
  a.state = 'sleep';
  a.t = 0;
  a.knock = null;
  a.sleepT = CFG.sleep.time;
  a.lunge = false;
  a.rootHp = a.rootMax = CFG.sleep.rootHp * (1 + CFG.sleep.grow * (a.sleeps - 1));
  // 單挑輸了：Corin 掙脫出來，還有人能救
  if (me) {
    g.stats.sleeps++;
    g.buf = null;
    g.switchT = 0;
    if (g.duel) endDuel(g, 'lost');
  } else {
    if (a.tank || a === g.ally) g.cooldown = CFG.switch.cooldown;
    a.tank = false;
  }
  b.queue = [];
  b.chain = 0;
  note(g, 'sleep', { who: a.who, taken });
  if (!party(g).some(awake) && !wallUp(g)) return end(g, 'lose');
  if (me || (b.target === a.who && !awake(g.player))) cover(g);
  else if (b.target === a.who) b.target = 'player';
}

export function bind(g, a) {
  // 花眠之擁：隊友 6 秒內斬斷細根，逾時直接睡著
  Object.assign(a, {
    state: 'bound', t: 0, knock: null, bindT: CFG.bind.time, rootHp: CFG.bind.rootHp, rootMax: CFG.bind.rootHp, lunge: false,
  });
  breakRelay(g, a);
  g.boss.queue = [];
  g.boss.chain = 0;
  g.stats.binds++;
  if (a.who === 'player') {
    g.buf = null;
    g.switchT = 0;
    cover(g);
  } else {
    a.tank = false;
    if (g.boss.target === a.who) g.boss.target = 'player';
  }
  note(g, 'bind', { who: a.who });
}

export function wake(g, a) {
  const t = tanker(g);
  if (a.state === 'bound') {
    Object.assign(a, { state: 'free', t: 0, safe: CFG.bind.safe });
    g.stats.unbinds++;
    if (a.who === 'player' && t) t.tankT = CFG.bind.cover;
    return note(g, 'unbind', { who: a.who });
  }
  Object.assign(a, { state: 'free', t: 0, hp: CFG.sleep.wakeHp, safe: CFG.sleep.safe });
  g.stats.rescues++;
  if (a.who === 'player' && t) t.tankT = CFG.sleep.cover;
  note(g, 'wake', { who: a.who });
}

export function end(g, result) {
  if (g.over) return;
  // 打到一半就分出勝負：連擊也要收掉，不然大字與黑幕會一直蓋著。人還在空中的話，由 combat.mjs 讓他落下來
  const { air } = g.boss;
  closeArt(g);
  g.boss.air = air;
  g.over = result;
  say2(g, 'over', { result });
  g.boss.state = result === 'win' ? 'freed' : 'still';
  g.boss.t = 0;
  say(g, result);
}
