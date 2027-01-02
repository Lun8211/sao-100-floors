// Keeps texture memory inside the 180 MB budget with the shared module (docs/shared/models/texture-budget.js): every
// glb except the heroes, the Boss and the town
// kit is shrunk to 512 px as it loads, so a 1024 px set (about 16 MB) costs 4 MB.
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';
import { limitTextures as limit } from '../../shared/models/texture-budget.js';
export { shrink } from '../../shared/models/texture-budget.js';

const FULL = /(^|\/)(hero_|arms|town|boss|weapon_)/;
export const LIMIT = 512;
// Hand-sized harbor props (rail knots, the fish basket) only ever fill a few dozen pixels, so 256 px is plenty.
const SMALL = /(^|\/)(bridge-knot|fish-basket)/;
export const SMALL_LIMIT = 256;

export function wanted(url) {
  return !FULL.test(String(url));
}

export const limitTextures = () => limit(getSmartGltfLoader(), url => !wanted(url) ? 0 : SMALL.test(url) ? SMALL_LIMIT : LIMIT);

// A deck that is not used is taken out, so its textures are neither counted nor uploaded.
export function dropDecks(model) {
  const decks = [];
  model.traverse(o => { if (/_Deck(_Low)?$/.test(o.name)) decks.push(o); });
  for (const o of decks) o.removeFromParent();
}
