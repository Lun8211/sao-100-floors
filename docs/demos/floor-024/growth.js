// The player's level and experience, kept in the browser under floor-024:growth. No DOM and no Three.js here.
import { keys } from './store.js';
import { start, top, perLevel, expToNext, hpMax, killExp } from './growth-data.js';

const whole = value => Number.isInteger(value) && value >= 0;

export function createGrowth(store) {
  let level = start, exp = 0, str = 0, agi = 0, warning = '', listeners = [];
  try {
    const data = JSON.parse(store?.getItem(keys.growth) ?? 'null');
    if (data !== null) {
      if (data?.version !== 1 || !whole(data.level) || data.level < 1 || data.level > top || !whole(data.exp) || !whole(data.str) || !whole(data.agi)) throw Error();
      ({level,exp,str,agi} = data);
      exp = Math.min(exp,expToNext(level)-1);
    }
  } catch { warning = '成長紀錄無法讀取，從 Lv.'+start+' 重新開始'; }
  function adopt(next) {
    if (next.level < level || (next.level === level && next.exp < exp)) return;
    str += (next.level - level) * perLevel.str;
    agi += (next.level - level) * perLevel.agi;
    level = next.level;
    exp = next.exp;
  }
  const shared = store?.readShared?.();
  if (shared?.player && !shared.save_meta?.placeholder_player) {
    const current = Math.min(top, shared.player.level);
    adopt({ level: current, exp: current < top ? shared.player.exp : 0 });
  }
  const text = now => JSON.stringify({version:1,level:now.level,exp:now.exp,str:now.str,agi:now.agi});
  // What `amount` makes of the present state, and the levels passed on the way.
  function grown(amount) {
    const now = {level,exp,str,agi}, levels = [];
    if (level >= top || !(amount > 0)) return {now,levels};
    now.exp += amount;
    while (now.level < top && now.exp >= expToNext(now.level)) {
      now.exp -= expToNext(now.level);
      now.level++;
      now.str += perLevel.str;
      now.agi += perLevel.agi;
      levels.push(now.level);
    }
    if (now.level >= top) now.exp = 0;
    return {now,levels};
  }
  function save() {
    try { store?.setItem(keys.growth,text({level,exp,str,agi})); }
    catch { warning = '本次成長紀錄未保存'; }
  }
  return {
    get level() { return level; },
    get exp() { return exp; },
    get need() { return level >= top ? 0 : expToNext(level); },
    get str() { return str; },
    get agi() { return agi; },
    get hp() { return hpMax(level); },
    get warning() { return warning; },
    adopt,
    // The experience a kill would give now.
    worth:(foe, last = true) => killExp(level,foe,last),
    // Adds experience. Returns {gained, levels:[new levels], hp:[old max, new max]}; the surplus carries over into the next level.
    add(amount) {
      const before = hpMax(level), gained = level < top && amount > 0 ? amount : 0, {now,levels} = grown(amount);
      if (gained) { ({level,exp,str,agi} = now); save(); }
      return {gained,levels,hp:[before,hpMax(level)]};
    },
    // The record as add(amount) would leave it, for a write that has to hold more than the experience.
    after:amount => text(grown(amount).now)
  };
}
