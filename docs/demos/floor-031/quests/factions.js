/**
 * The three sides and what the player is to them: who comes at night, what they offer, joining, thinking it over, and changing sides
 * (floors/floor-031/quests/quest-main-twin-crest.md, act 2, 1). Rules only: no DOM, no three.js, no words but names. ai_assisted: true
 * Test: floors/floor-031/tools/factions.test.mjs. The talks are in night-visit.js.
 */
export const inCol = (n) => `${String(n).replace(/\B(?=(\d{3})+$)/g, ',')} Col`;

/** side -> its name, short name, code in `state.joined`, its flag and who speaks for it (a kind of villagers.js). `at`: where they knock at the inn. */
export const SIDES = {
  order: { zh: '守秩軍', short: '守秩軍', faction: 'Order', flag: 'flag_f031_side_order', who: 'guard', at: 'door' },
  merchants: { zh: '中立商會', short: '商會', faction: 'Neutral', flag: 'flag_f031_side_merchants', who: 'townswoman', at: 'door' },
  market: { zh: '地下暗影黑市', short: '黑市', faction: 'Black Market', flag: 'flag_f031_side_market', who: 'ranger', at: 'window' },   // Bai Xiaoman lets none of them in by the door
};
/** Who takes a liking to the player for the way they won; that is not joining. */
export const LIKED_BY = { honorable: 'Order', tactical: 'Neutral', dirty: 'Black Market' };
/** Story flags of the side one has joined; `won`: on the better terms. */
export const sideFlags = (side, won = false) => (side ? [SIDES[side].flag, ...(won ? ['flag_f031_side_terms_won'] : [])] : []);

/** Who comes, in this order. The limits of karma are those in the files of Lu Hengshan, Bai Xiaoman and Nightcrow; between them somebody always comes. */
export function visitors(outcome, karma) {
  if (!outcome) return [];
  if (outcome === 'dirty' || karma <= -20) return ['market'];
  return outcome === 'honorable' && karma >= 10 ? ['order', 'merchants'] : ['merchants'];
}

/** Points for an answer. 2026-12-30, by the floor keeper: better terms from 2 points on, so that the place one sleeps in counts. `deal` costs 300 Col and is worth it anywhere. */
export const POINTS = { law: 2, reason: 1, gain: -1, clue: 2, deal: 3, agree: 0 };
export const ENOUGH = 2;

/** `saved`: what save() has returned. `closed()`: has the second act begun? Then nobody joins or changes any more. */
export function createFactions({ saved = null, closed = () => false } = {}) {
  const known = (list) => (Array.isArray(list) ? list : []).filter((side) => Object.hasOwn(SIDES, side));
  let joined = known([saved?.joined])[0] ?? null;
  const considering = new Set(known(saved?.considering).filter((side) => side !== joined));
  const left = new Set(known(saved?.left));         // sides one has walked out on: one step lower for good
  const cold = new Set(known(saved?.cold));         // of those, who has not yet said so
  const terms = Object.fromEntries(Object.entries(saved?.terms ?? {}).filter(([side, one]) => Object.hasOwn(SIDES, side) && ['better', 'basic', 'none'].includes(one)));
  return {
    get joined() { return joined; }, get code() { return joined && SIDES[joined].faction; },
    get considering() { return Object.keys(SIDES).filter((side) => considering.has(side)); }, get codes() { return this.considering.map((side) => SIDES[side].faction); },
    termsOf: (side) => terms[side] ?? 'basic', get better() { return !!joined && terms[joined] === 'better'; },
    hasLeft: (side) => left.has(side), standing: (side) => (left.has(side) ? -1 : 0),
    /** The first talk settles the terms; later ones change nothing. */
    rate(side, points, opinion = 0) { terms[side] ??= points + opinion >= ENOUGH ? 'better' : 'basic'; return terms[side]; },
    /** What was offered for one night only is gone. */
    lapse(side) { if (terms[side] === 'better') terms[side] = 'basic'; },
    consider(side) { if (side !== joined && !closed()) considering.add(side); }, refuse(side) { considering.delete(side); },
    /** Would joining mean leaving another side? Then the player has to be asked first. */
    leaves: (side) => (joined && joined !== side ? joined : null),
    /** `sure`: the player has said yes to leaving the other side. Returns whether they are in. */
    join(side, sure = false) {
      if (closed() || joined === side || (joined && !sure)) return false;
      if (joined) { left.add(joined); cold.add(joined); terms[joined] = 'none'; }
      joined = side; considering.delete(side); cold.delete(side); terms[side] ??= 'basic'; return true;
    },
    /** Has this side something to say about being left? Once. */
    reproach(side) { return side !== joined && cold.delete(side); },
    save: () => ({ joined, considering: [...considering], left: [...left], cold: [...cold], terms: { ...terms } }),
  };
}
