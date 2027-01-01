/**
 * What the player has done on this floor, kept in the shared save (docs/shared/aincrad-save, read its README first). ai_assisted: true
 * No DOM, no three.js and no storage of its own: the page gives it a session of openSave(). Test: floors/floor-031/tools/progress.test.mjs.
 * `floor031_world` holds one object, SHAPE below. Another tab may have written meanwhile, so only what has changed on this page is merged into what the save holds now.
 */
import { questFlags } from './drain-quest.js';
import { ironFlags } from './iron-quest.js';
import { SIDES, sideFlags } from './factions.js';
import { trialFlags } from '../links.js';

/** For the winner of the trial, whichever way they have won (README of the floor, 2.1). No levels are worked out here. */
export const REWARD = { id: 'trial-of-swords', col: 3000, exp: 6000 };
export const NOTICE = {
  failed: '進度沒有存到，請先不要關掉這一頁。下一次有新進度時會再試。',
  spent: '別的分頁已經花掉這筆錢，這裡的進度存不進去。請重新整理頁面。',
  unusable: '讀不到你的存檔（檔案壞掉或格式不對）。原本的存檔沒有動，你可以照樣玩，但這次的進度不會存。',
  readonly: '你的存檔是比較新的版本，這裡不能寫入。你可以照樣玩，但這次的進度不會存。',
  unavailable: '現在讀不到存檔。你可以照樣玩，但這次的進度不會存。',
  session: '試玩模式：從頭開始，進度不會存。',
};

// Further on = a higher number; a quest that is further on in the save is never set back, and an ending is never exchanged for the other one.
const FAR = { iron: { available: 0, investigate: 1, infiltrate: 2, truth: 3, reported: 4, avenged: 4 }, drain: { available: 0, infiltrate: 1, opened: 2, breached: 3, leaked: 3 } };
const OUTCOMES = ['honorable', 'tactical', 'dirty'];
const isMap = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** `now` with the changes from `before` to `after` put in, thing by thing; of a list only what was added or taken away. */
export function merge(now, before, after) {
  const out = isMap(now) ? { ...now } : {};
  for (const [key, value] of Object.entries(after)) {
    const old = before?.[key]; if (same(old, value)) continue;
    if (Object.hasOwn(FAR, key)) { const far = FAR[key]; const [held, mine] = [far[out[key]?.stage] ?? 0, far[value?.stage] ?? 0]; if (held > mine || (held === mine && held === Math.max(...Object.values(far)))) continue; }
    if (key === 'outcome' && OUTCOMES.includes(out.outcome)) continue;
    if (isMap(value)) out[key] = merge(out[key], old, value);
    else if (Array.isArray(value)) { const was = Array.isArray(old) ? old : []; const held = Array.isArray(out[key]) ? out[key] : []; out[key] = [...new Set([...held.filter((one) => !was.includes(one) || value.includes(one)), ...value.filter((one) => !was.includes(one))])]; }
    else out[key] = value;
  }
  return out;
}

/** The flags that a state of this floor has set. */
export const flagsOf = ({ outcome = null, iron, drain, night } = {}) => { const { joined = null, terms = {} } = night?.sides ?? {}; return [...trialFlags(outcome), ...ironFlags(iron?.stage), ...questFlags(drain?.stage), ...sideFlags(joined, terms?.[joined] === 'better')]; };
const SIDE_FLAGS = [...Object.values(SIDES).map(({ flag }) => flag), 'flag_f031_side_terms_won'];   // these alone can go again: one may change sides

/** What came out of the save, made safe to begin with; the parts of the quests are looked at by the quests themselves. */
export function readWorld(world) {
  if (!isMap(world)) return null;
  return { karma: Number.isFinite(world.karma) ? Math.max(-100, Math.min(100, Math.round(world.karma))) : 0, met: world.met === true, signed: world.signed === true, outcome: OUTCOMES.includes(world.outcome) ? world.outcome : null, round: world.round === 'final' ? 'final' : 'semi',
    night: isMap(world.night) ? world.night : null, iron: isMap(world.iron) ? world.iron : null, drain: isMap(world.drain) ? world.drain : null, read: Array.isArray(world.read) ? world.read.filter((id) => typeof id === 'string') : [] };
}

/** `session`: of openSave({ floor: 31 }); `say(words)`: tell the player; `onCol(col)`: the purse as the save has it. */
export function createProgress(session, { say = () => {}, onCol = () => {} } = {}) {
  let kept = null;               // the state of this page that is in the save
  let next = null; let spent = 0; let prize = false;   // what is not in it yet
  let off = true; let running = null; let warned = '';
  const warn = (words) => { if (words && words !== warned) { warned = words; say(words); } };

  function write(w, mine, col, win) {
    const world = merge(w.world(), kept, mine); w.setWorld({ ...world, v: 1 });
    if (win) w.claimReward(REWARD.id, () => { if (!w.addCol(REWARD.col) || !w.addExp(REWARD.exp)) throw new Error('prize not paid'); });
    if (col && !w.addCol(-col)) throw new Error('insufficient Col');
    const flags = flagsOf(world); for (const flag of flags) if (w.flag(flag) !== true) w.setFlag(flag, true);
    for (const flag of SIDE_FLAGS) if (!flags.includes(flag) && w.flag(flag) !== undefined) w.clearFlag(flag);
  }
  async function run() {
    while (next && !off) {
      const [mine, col, win] = [next, spent, prize]; next = null; spent = 0; prize = false;
      let result; try { result = await session.patch((w) => write(w, mine, col, win)); } catch (error) { result = { ok: false, reason: String(error?.message ?? error) }; }
      if (!result.ok) { next ??= mine; spent += col; prize ||= win; warn(/insufficient Col/.test(result.reason) ? NOTICE.spent : result.notice?.zh ?? NOTICE.failed); return; }   // tried again with the next change
      kept = mine; if (result.persistent === false) warn(result.notice?.zh ?? NOTICE.failed); else warned = '';
      onCol(result.doc.player.col - spent + (prize ? REWARD.col : 0));
    }
  }
  return {
    get saving() { return !off; }, get waiting() { return !!next; },
    /** { world, col }: `world` null = begin at the beginning. Whatever is wrong with the save, the floor can be played. */
    async load() {
      if (running) await running; next = null; spent = 0; prize = false;   // the floor begins again with what the save holds
      let state; try { state = await session.load(); } catch { state = { status: 'unavailable' }; }
      const { status, doc, notice } = state;
      if (status !== 'ok' && status !== 'empty') { off = true; warn(notice?.zh ?? NOTICE[status] ?? NOTICE.unavailable); return { world: null, col: 0 }; }
      off = false; let entered; try { entered = await session.patch((w) => w.enterFloor()); } catch { entered = { ok: false }; }
      if (!entered.ok && entered.reason === 'session') { off = true; warn(NOTICE.session); return { world: null, col: 0 }; }   // ?dev=1: a fresh start to try things out
      if (!entered.ok) warn(entered.notice?.zh ?? NOTICE.failed); else if (entered.persistent === false) warn(entered.notice?.zh ?? NOTICE.failed);
      const now = entered.ok ? entered.doc : doc; const world = readWorld(now?.floor031_world); kept = now?.floor031_world ?? null; return { world, col: now?.player?.col ?? 0 };
    },
    /** The floor has changed: `state` in the shape of readWorld(); `spend`: Col paid since the last call; `won`: the prize is due. */
    keep(state, { spend = 0, won = false } = {}) {
      if (off) return Promise.resolve(); const mine = JSON.parse(JSON.stringify(state)); spent += spend; prize ||= won;
      if (!spent && !prize && !next && same(mine, kept) && !running) return Promise.resolve();
      next = mine; running ??= run().finally(() => { running = null; }); return running;
    },
  };
}
