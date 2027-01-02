// 共用系統接入的規則。不碰畫面，Node 可以直接測。
export const FLOOR = 43;
export const PREFS = 'f043.prefs.v1';
const shades = ['auto', 'detail', 'smooth'];
// 共用設定頁的畫質名稱，對應本層原有的三檔。
export const grades = { auto: 'auto', detail: 'high', smooth: 'eco' };

// 首頁網址才算正式進場。帶機位、店鋪、門牌或孵化階段的網址是展示直達，照舊立刻開啟，存檔只讀。
export function entryOf({ search = '', hash = '' } = {}) {
  const args = new URLSearchParams(search);
  const direct = hash.length > 1 || ['shop', 'lot', 'phase', 'macro'].some((k) => args.has(k));
  return { formal: !direct && args.get('dev') !== '1', silent: args.get('linkstart') === '0' };
}
export const needsLogin = (entry, prefs, known) => entry.formal && !entry.silent && !(prefs.skip && known);

export function readPrefs(store, reduced = false) {
  let raw = null;
  try {
    raw = JSON.parse(store.getItem(PREFS));
  } catch {
    // 讀不到或壞掉時用預設值，原文留著。
  }
  const on = (k, fallback) => (typeof raw?.[k] === 'boolean' ? raw[k] : fallback);
  return {
    quality: shades.includes(raw?.quality) ? raw.quality : 'auto',
    quiet: on('quiet', reduced),
    skip: on('skip', false),
    desk: on('desk', false),
    // 戰鬥音效。第一次進來也有聲音，瀏覽器會等玩家按過鍵才播放。
    muted: on('muted', false),
    radar: on('radar', true),
    effects: Number.isFinite(raw?.effects) ? Math.min(100, Math.max(0, raw.effects)) : 70,
    // 配樂比音效小聲，蓋不過出手的提示音。
    music: Number.isFinite(raw?.music) ? Math.min(100, Math.max(0, raw.music)) : 45,
  };
}
export function writePrefs(store, { quality, quiet, skip, desk, muted, radar, effects, music }) {
  try {
    store.setItem(PREFS, JSON.stringify({ quality, quiet, skip, desk, muted, radar, effects, music }));
    return true;
  } catch {
    return false;
  }
}

export const visited = (doc) => {
  const seen = doc?.floor043_world?.viewer?.seen;
  return Array.isArray(seen) ? seen.filter((id) => typeof id === 'string') : [];
};
// 在 patch 裡呼叫。只加本層的瀏覽紀錄。玩家目前在別層，或本層其他玩法已經留下續玩位置時，不去改它。
export function record(w, id) {
  const world = w.world() ?? {},
    seen = visited({ floor043_world: world });
  w.setWorld({ ...world, viewer: { ...world.viewer, last: id, seen: seen.includes(id) ? seen : [...seen, id] } });
  const { current_floor, resume } = w.get().progression,
    ours = resume?.floor !== FLOOR || resume.scene === null || (resume.safe_point === null && seen.includes(resume.scene));
  if (current_floor === FLOOR && ours) w.enterFloor({ scene: id, safePoint: null });
}

// 上次步行走到哪裡。壞掉的資料當作沒有。
export function lastWalk(doc) {
  const at = doc?.floor043_world?.viewer?.walk;
  return at && [at.x, at.z, at.yaw].every(Number.isFinite) && Math.hypot(at.x, at.z) < 2900 ? { x: at.x, y: Number.isFinite(at.y) && at.y > 0 && at.y < 380 ? at.y : 0, z: at.z, yaw: at.yaw } : null;
}
export function recordWalk(w, { x, y = 0, z, yaw }) {
  const world = w.world() ?? {},
    tidy = (v) => Math.round(v * 100) / 100;
  w.setWorld({ ...world, viewer: { ...world.viewer, walk: { x: tidy(x), ...(y > 20 ? { y: tidy(y) } : {}), z: tidy(z), yaw: tidy(yaw) } } });
}

// 第一幕在共用存檔裡留下什麼：到過本層、幕末旗標、阿爾登給的兩件東西。
// 第一幕走完以後的進度，見 story.js 的 stageOf()。done 是第一幕已領獎、還沒接下一件事。
// oiled 之後是斷根之林的七步，rooted 走完未領，regrown 已領。再來是減壓古窯的八步，cooled 走完未領，rekindled 已領。
const woods = ['oiled', 'mend-puppet', 'cut-root-1', 'cut-root-2', 'cut-root-3', 'slay-canggu', 'read-spears', 'report-corin', 'rooted', 'regrown'];
export const furnace = ['win-gears', 'fit-goggles', 'pack-cloak', 'forge-cloak', 'shut-valve', 'slay-kael', 'read-lid', 'report-fire', 'cooled', 'rekindled'];
// 空車撞閘的六步，struck 走完未領，ringing 已領。
export const anvil = ['win-ambers', 'forge-bracers', 'ram-gate', 'slay-gengjun', 'read-plate', 'report-metal', 'struck', 'ringing'];
// 凝霜踏潮的八步，crossed 走完未領，stilled 已領。
export const tideway = ['win-powder', 'forge-boots', 'light-buoy-1', 'light-buoy-2', 'light-buoy-3', 'slay-serentis', 'read-wax', 'report-water', 'crossed', 'stilled'];
// 階硯鎮楔的九步，前面是等人來接的 windblown，raised 走完未領。領完接著走還沒打通的那一境，見 stageOf()。
export const strata = ['windblown', 'win-joints', 'fit-treads', 'pin-bridge-1', 'pin-bridge-2', 'pin-bridge-3', 'pry-wedge', 'slay-targon', 'read-marks', 'report-earth', 'raised'];
// 雙螺旋之誓的五步，climbed 走完未領，encamped 等著接最後一戰。五行墮神・第五聲的四步，sounded 走完未領，dawned 已領。
export const ascent = ['enter-tower', 'cross-bridge-1', 'cross-bridge-2', 'light-waystone', 'take-wedges', 'climbed', 'encamped'];
export const summit = ['cross-bridge-3', 'open-hall', 'slay-azrael', 'hear-market', 'sounded', 'dawned'];
export const afterOil = (stage) => [woods, furnace, strata, anvil, tideway, ascent, summit].some((list) => list.includes(stage));
export const pastAct1 = (stage) => ['done', 'cut-shears', 'fill-flask', 'filled'].includes(stage) || afterOil(stage);
const ARRIVED = 'flag_f043_arrived',
  ACT1 = 'flag_f043_story_act1';
export const owesAct = (doc, stage) => !!doc && ((stage !== 'new' && !doc.world_flags?.[ARRIVED]) || (pastAct1(stage) && !doc.world_flags?.[ACT1]));
// 在 patch 裡呼叫。旗標和物品一次寫完，寫過就不再給，之後劇情收走的也不會補回來。
export function recordAct(w, stage, gifts) {
  if (stage === 'new') return;
  w.setFlag(ARRIVED, true);
  if (!pastAct1(stage) || w.get().world_flags[ACT1]) return;
  w.setFlag(ACT1, true);
  for (const g of gifts) if (!w.hasKeyItem(g.item_id)) w.addKeyItem(g);
}

const held = {
  'move.forward': 'w',
  'move.back': 's',
  'move.left': 'a',
  'move.right': 'd',
  // 自由鏡頭會飛，沿用候選鍵表的飛行上升與下降。
  'move.jump': 'e',
  'move.drop': 'q',
};
const fights = { 'combat.attack': 'attack', 'combat.skill': 'skill', 'combat.burst': 'burst', 'combat.parry': 'guard', 'combat.lock': 'lock', 'item.gadget': 'potion', 'item.crystal': 'crystal' };
// 共用動作 → 本層已有的操作。host 由 main.js 提供。拖曳環視仍由畫布的指標事件處理。
export function actionAdapter(host) {
  const once = {
    'world.interact': (e) => (host.afoot ? host.interact(e) : e.target === 'egg' && host.hatch()),
    'world.special': () => host.gust(),
    'ui.environment': () => host.pause(),
    'ui.back': () => host.menu('settings'),
    'ui.map': () => host.menu('map'),
    'ui.quests': () => host.menu('journal'),
    'ui.character': () => host.menu('profile'),
    'ui.handbook': () => host.help(),
    'ui.tutorial': () => host.help(),
  };
  return {
    dispatch(e) {
      const key = held[e.id];
      // 步行時：劍技、攻擊和閃避交給戰鬥。按住的格擋要記得放開。
      if (host.afoot && fights[e.id]) {
        const name = fights[e.id];
        if (e.phase === 'stop') return name === 'guard' && host.fight('guard-off') ? 'accepted' : 'rejected';
        return host.fight(name) ? 'accepted' : 'rejected';
      }
      if (host.afoot && e.id === 'move.sprint' && e.phase === 'tap') return host.fight('dodge') ? 'accepted' : 'rejected';
      // 步行時還沒有跳躍和下降。
      if (host.afoot && (key === 'e' || key === 'q')) return 'rejected';
      if (key || (e.id === 'move.sprint' && e.phase !== 'tap')) {
        if (e.phase === 'stop') host.keys.delete(key ?? 'shift');
        else host.keys.add(key ?? 'shift');
        return 'accepted';
      }
      if (e.id === 'camera.zoom') {
        host.zoom(Math.exp(-0.001 * e.delta * [1, 33, 800][e.unit ?? 0]));
        return 'accepted';
      }
      if (e.id === 'camera.focus' && e.phase === 'tap') {
        host.reset();
        return 'accepted';
      }
      if (!once[e.id]) return 'unsupported';
      return once[e.id](e) === false ? 'rejected' : 'accepted';
    },
    reset: () => host.release(),
  };
}
