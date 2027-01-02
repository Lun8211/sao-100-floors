// The lighter bodies of the monsters: which files belong to a kind, how they get their materials, and who is drawn with which of them.
import { castBy } from './hero-shade.js';

// Kinds with files of their own beside the approved ones: monster_<name>_phone.glb near, _far.glb beyond 15 m, _shade.glb for the shadow.
const kinds = {boiler_golem:'near',drowned_lich:'',frost_siren:'near',gate_shade:'near',goblin_shaman:'near',marsh_hag:'near',prism_warden:'near',storm_eel:'near',vortex_jelly:'near',
  crab:'near far',goblin:'near far',snail:'near far',slime:'',
  lockguard:'near far closed',perch:'near far',reedshade_wolf:'near far',mist_heron:'near far',winter_crab:'near far',gold_perch:'',bellback:''};
const names = {'foe_moss_snail.glb':'snail','slime.glb':'slime','foe_mist_heron.glb':'mist_heron','foe_gold_perch.glb':'gold_perch','winter_crab.glb':'winter_crab','boss.glb':'bellback'};
/** `closed`: made from the older light file, a closed body, and in its colours. `whole`: near on a phone the full body is light enough and stays. `dark`: throws no shadow on a phone, for his room takes none and leaves no triangles over. */
export function filesOf(spec) {
  const file = spec.file.split('/').at(-1), name = names[file] ?? file.match(/^monster_(\w+)\.glb$/)?.[1], has = kinds[name];
  if (has === undefined) return {far:spec.far};
  const own = tier => `monster_${name}_${tier}.glb`;
  return {near:has.includes('near') ? own('phone') : null,far:has.includes('far') ? own('far') : spec.far,shade:own('shade'),closed:has.includes('closed'),whole:name === 'drowned_lich' || name === 'gold_perch',dark:name === 'bellback'};
}

// These files hold no pictures: a body wears what the full one wears, by the names of the materials.
function wear(body, full) {
  const worn = new Map();
  full.traverse(o => { if (o.isMesh) worn.set(o.material.name,o.material); });
  body.traverse(o => { if (o.isMesh) { const bare = o.material; o.material = worn.get(bare.name) ?? bare; if (o.material !== bare) bare.dispose(); } });
  return body;
}
export const triangles = root => { let sum = 0; root.traverse(o => { if (o.isMesh) { const {index,attributes,drawRange} = o.geometry; sum += Math.min(drawRange.count,(index ?? attributes.position).count)/3; } }); return sum; };

/** {fine, near, far, handlers}: the scenes of a kind. `plainFar`: its far body shows as one within 15 m, so it is for beyond that only. What of the lighter files cannot be had is replaced by the older ones. */
export async function loadBodies(T, load, spec) {
  const files = filesOf(spec), extra = file => file ? load(file).then(g => g.scene).catch(() => null) : null;
  const [fine,near,own,shade] = await Promise.all([load(spec.file),extra(files.near),files.far === spec.far ? null : extra(files.far),extra(files.shade)]);
  const old = own && !files.closed ? null : (await load(spec.far)).scene, far = own ?? old, full = fine.scene;
  for (const body of [near,own]) if (body) wear(body,files.closed ? old : full);
  const plain = near ?? (files.whole ? full : far);
  // The stand-in hangs in the largest mesh of each body that comes near enough for a shadow; the rest of the body throws none.
  const casters = new Map();
  let light = null;
  shade?.traverse(o => { if (o.isSkinnedMesh) light = o; });
  if (light) for (const body of new Set([full,plain])) {
    let host = null;
    const all = [];
    body.traverse(o => { if (o.isMesh) all.push(o); if (o.isSkinnedMesh && !o.material.transparent && o.geometry.index.count > (host?.geometry.index.count ?? 0)) host = o; });
    // Once a geometry has it, another group of the same kind only takes over the hooks.
    if (!host.geometry.userData.shade) {
      try { castBy(T,host,light); } catch { continue; }
      host.geometry.userData.shade = [host.onBeforeShadow,host.onAfterShadow];
    }
    for (const o of all) o.userData.shadeless = o !== host;
    casters.set(host.geometry,host.geometry.userData.shade);
  }
  return {fine,full,near:plain,far,plainFar:Boolean(files.closed),light:casters.size > 0 && !files.dark,
    // A copy of a body shares its geometry; what splits the passes has to be hung on it anew.
    dress(o) { const hooks = casters.get(o.geometry); if (hooks) [o.onBeforeShadow,o.onAfterShadow] = hooks; }};
}

/** Who gets the full body: the nearest always, then the next as long as all together stay within `most`. foes: [{away, full, near, fine, shown}]. */
export function share(foes, most) {
  let left = most-foes.reduce((sum,f) => sum+f.near,0);
  const row = [...foes].sort((a,b) => a.away-(a.shown ? 1.5 : 0)-b.away+(b.shown ? 1.5 : 0)), [first] = row;
  for (const f of row) {
    const more = f.full-f.near;
    f.fine = more <= left || f === first;
    if (f.fine) left -= more;
  }
  return foes;
}

/** Who of a crowd is the nearest. He stays it for a second at least, and until another is clearly nearer or he is gone: two at about the
    same distance do not take turns. `away(foe)` in metres, `dt` in seconds since the last call. */
export function nearestOf(crowd, clearly = 1.5, least = 1) {
  let first = null, since = 0;
  return (away, dt) => {
    since += dt;
    const next = crowd.reduce((best,foe) => !foe.gone && (!best || away(foe) < away(best)) ? foe : best,null);
    if (next && next !== first && (!first || first.gone || since > least && away(next) < away(first)-clearly)) { first = next; since = 0; }
    return first;
  };
}
