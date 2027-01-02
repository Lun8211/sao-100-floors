// The people kit of Floor 1 (wilds/people), downloaded once and shared by everybody on this floor who needs it.
import { openWardrobe } from '../../floor-001/wilds/people/wardrobe.js';
import { openMotion } from '../../floor-001/wilds/people/kit-body.js';

const kits = {}; let motion = null;
/** fine: false gives the lighter figures meant for phones. Resolves to [wardrobe, motion]. */
export function openPeople(fine) {
  const level = fine ? 'high' : 'low'; motion ??= openMotion(); kits[level] ??= openWardrobe(level); const both = Promise.all([kits[level], motion]);
  both.catch(() => { kits[level] = motion = null; }); return both; // if it failed, the next one to ask tries again
}
