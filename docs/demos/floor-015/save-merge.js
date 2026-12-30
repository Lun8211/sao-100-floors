// ai_assisted: true · human_reviewed: false
// How one page's floor-015 progress joins what another tab has already saved. Pure functions, no storage.
// Three versions meet here: `base` is what this page last read or wrote, `page` is what it holds now, `saved` is the newest save.

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export function same(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => same(v, b[i]));
  if (!isObj(a) || !isObj(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && same(a[k], b[k]));
}

/** The page writes only what it changed itself. When both sides changed it, the later write (this page) stands. */
export const changed = (base, page, saved) => (page === undefined || (saved !== undefined && same(page, base)) ? saved : page);

const RANK = { available: 0, active: 1, completed: 2 };
const rank = (q) => RANK[q?.status] ?? 0;

/** Work already done stays done: ticks are kept, counters never drop, a choice made first stands. */
function furthest(base, page, saved) {
  if (page === undefined) return saved;
  if (saved === undefined) return page;
  if (typeof page === 'boolean' && typeof saved === 'boolean') return page || saved;
  if (typeof page === 'number' && typeof saved === 'number') return Math.max(page, saved);
  if (Array.isArray(page) && Array.isArray(saved)) return page.length === saved.length ? page.map((v, i) => furthest(base?.[i], v, saved[i])) : changed(base, page, saved);
  if (isObj(page) && isObj(saved)) return Object.fromEntries([...new Set([...Object.keys(saved), ...Object.keys(page)])].map((k) => [k, furthest(base?.[k], page[k], saved[k])]));
  if (page === null || saved === null) return page ?? saved;
  return same(saved, base) ? page : saved;
}

/** A quest never goes back. Once a tab has completed it, that record (its choice included) is final. */
export function mergeQuest(base, page, saved) {
  if (!isObj(page) || !isObj(saved)) return page ?? saved;
  if (rank(saved) === RANK.completed && rank(page) === RANK.completed) return { ...page, ...saved };
  if (rank(page) !== rank(saved)) return rank(page) > rank(saved) ? { ...saved, ...page } : { ...page, ...saved };
  if (typeof page.step === 'number' && typeof saved.step === 'number' && page.step !== saved.step && 'got' in page) return page.step > saved.step ? page : saved;
  return furthest(base, page, saved);
}

/** Two ways to finish the same quest: the one saved first stands, with what it unlocks. */
const EITHER = [
  ['flag_f015_salt_convoy_canyon_route', 'flag_f015_cableway_reinforced'],
  ['flag_f015_central_niche_cleared_by_force', 'flag_f015_central_niche_nest_relocated'],
  ['flag_f015_north_niche_prioritized', 'flag_f015_south_niche_prioritized']
];
function mergeFlags(page, saved, pageQuests, quests) {
  const out = { ...page };
  for (const [k, v] of Object.entries(saved)) if (k in out && typeof v === 'boolean') out[k] = v || !!out[k];
  for (const pair of EITHER) for (const [mine, other] of [pair, [...pair].reverse()]) if (page[mine] === true && !saved[mine] && saved[other]) out[mine] = false;
  // Ring quests name the flag of the option taken: an option that lost to an earlier one unlocks nothing
  for (const [id, q] of Object.entries(pageQuests)) {
    if (typeof q?.choice === 'string' && q.choice in out && quests[id]?.choice !== q.choice && !saved[q.choice]) out[q.choice] = false;
  }
  return out;
}

const mergeEach = (fn, base, page, saved) => (page === undefined ? saved : Object.fromEntries([...new Set([...Object.keys(saved || {}), ...Object.keys(page || {})])].map((k) => [k, fn(base?.[k], page?.[k], saved?.[k])])));

/** Practice adds up; everything else in the life-skill record follows the page that used it last. */
function mergeSkills(base, page, saved) {
  if (!isObj(page) || !isObj(saved) || !isObj(base) || same(page, base)) return page && !same(page, base) ? page : saved ?? page;
  const add = (b, p, s) => (typeof p === 'number' ? (s || 0) + Math.max(0, p - (b || 0)) : s);
  return { ...page, proficiency: mergeEach(add, base.proficiency, page.proficiency || {}, saved.proficiency) };
}
/** Each piece of gear is worked on by itself; if both tabs worked on the same one, the higher level stands. */
function mergeForge(base, page, saved) {
  if (!isObj(page) || !isObj(saved)) return page ?? saved;
  if (same(page, base)) return saved;
  const gear = mergeEach((b, p, s) => (isObj(p) && isObj(s) && !same(p, b) && !same(s, b) ? ((s.level || 0) > (p.level || 0) ? s : p) : changed(b, p, s)), base?.gear, page.gear || {}, saved.gear);
  return { ...page, gear, serial: Math.max(page.serial || 0, saved.serial || 0), done: { ...saved.done, ...page.done } };
}

const OWNED = ['hasBoots', 'hasCoat', 'hasDial', 'hasFalchion'];
/** `base`, `page`: { world, flags }. `saved`: the shared save. Returns the { world, flags } to write. */
export function mergeWorld(base, page, saved) {
  const was = base?.world || {}, now = page.world, old = saved.floor015_world || {}, oldFlags = saved.world_flags || {};
  const world = {};
  for (const k of Object.keys(now)) world[k] = changed(was[k], now[k], old[k]);
  if (now.quests) world.quests = mergeEach(mergeQuest, was.quests, now.quests, old.quests);
  for (const k of ['openedChests', 'visitedSites']) if (now[k]) world[k] = { ...old[k], ...now[k] };
  if (now.tideEvents) world.tideEvents = furthest(was.tideEvents, now.tideEvents, old.tideEvents);
  if (now.shops) world.shops = mergeEach(changed, was.shops, now.shops, old.shops);
  if (now.equippedSkills) world.equippedSkills = mergeEach(changed, was.equippedSkills, now.equippedSkills, old.equippedSkills);
  if (now.lifeSkills) world.lifeSkills = mergeSkills(was.lifeSkills, now.lifeSkills, old.lifeSkills);
  if (now.forge) world.forge = mergeForge(was.forge, now.forge, old.forge);
  for (const k of OWNED) if (k in now) world[k] = !!(now[k] || old[k]);
  const flags = mergeFlags(page.flags, oldFlags, now.quests || {}, world.quests || {});
  if ('freeCablePass' in now) {
    const lost = page.flags.flag_f015_cableway_reinforced && !flags.flag_f015_cableway_reinforced;
    world.freeCablePass = !!(old.freeCablePass || (now.freeCablePass && !lost));
  }
  return { world, flags };
}

/** What a page holds that is certain only once the save agrees; it is safe to update while the page runs. */
export const SHOWN = ['quests', 'openedChests', 'visitedSites', 'tideEvents', 'freeCablePass', ...OWNED];
/** Brings `live` up to `merged`, in place, wherever it still holds what was sent (`sent`). Quests this floor does not know stay out. */
export function adopt(live, sent, merged, known = false) {
  for (const [k, v] of Object.entries(merged || {})) {
    if (known && !(k in live)) continue;
    if (live[k] !== null && typeof live[k] === 'object' && v !== null && typeof v === 'object' && Array.isArray(v) === Array.isArray(live[k])) adopt(live[k], sent?.[k] || {}, v, k === 'quests');
    else if (same(live[k], sent?.[k]) && !same(live[k], v)) live[k] = structuredClone(v);
  }
}

/**
 * Level and EXP after adding this page's gains to a save where another tab levelled up too. Level-ups are paid for one after
 * another, as if everything had been earned in one tab. Returns null when the page's own numbers can be added as they are.
 */
export function mergeLevel(before, now, saved) {
  const gained = now.lv - before?.lv, others = saved.level - before?.lv;
  if (!(gained > 0) || !(others > 0) || !(before.expNext > 0)) return null;
  const dearer = (n) => Math.round(n * 1.28); // as in gainExp()
  let earned = now.exp - before.exp, next = before.expNext;
  for (let i = 0, cost = before.expNext; i < gained; i++) { earned += cost; cost = dearer(cost); }
  for (let i = 0; i < others; i++) next = dearer(next);
  let level = saved.level, exp = Math.max(0, saved.exp + earned);
  while (level < 150 && exp >= next) { exp -= next; level += 1; next = dearer(next); }
  return { level, exp, ups: level - saved.level };
}
