// The monsters of the open grounds. Their rules and files are fetched when the player comes near and put away behind him.
import { guardian, packs, mistPack } from './wild-places.js';
import { periodAt } from './ecology.js';
import { later } from './files.js';

const load = 200, release = 250, none = []; // metres from the travel stone

// `chamber`, `store` and `line` (the sound) are for the floor guardian; without them it stays away. `down(foe)` hears of every kill.
// `seasonal(pack)` may hand back the places of the season instead (winter.js puts the frost crab in the reed shallows).
// `ecology` (ecology.js) and `hours()` choose who is out at the hour of the day; without them the grounds are as the plans have them.
export function createWilds({scene, ground, chamber, store, line, won, down, duelled, seasonal, ecology, life, hours = () => 12}) {
  const mist = ground?.land ? mistPack(ground.land) : null;
  const places = [...packs,...mist ? [mist] : [],...chamber ? [guardian] : []];
  let here = null, period = null, group = null, rival = null, starting = false, wanted = null, waiting = null, held = false, failed = null, light = false;
  async function fetchPack(pack) {
    const plan = pack === guardian || !ecology ? null : ecology.places(pack,hours());
    const planned = plan ? {...pack,places:plan.list} : pack;
    const made = pack === guardian ? await (await import('./boss-group.js')).createGuardian({scene,chamber,store,line,won})
      : await (await import('./foe-group.js')).createGroup({scene,ground,places:seasonal?.(planned) ?? planned.places,refuge:pack.refuge,sparing:true,
        life: (kind, at) => life?.(`${pack.id}.${kind}.${at[0]}.${at[1]}`, kind),
        down:foe => { if (foe.kind === 'goldperch') ecology?.spend(); down?.(foe); }});
    if (wanted !== pack) { made.dispose(); return; }
    period = plan?.period ?? null;
    here = pack;
    group = made;
  }
  function leave() {
    group?.dispose();
    here = group = wanted = waiting = null;
  }
  // Settles when they are there or cannot be had. The ground itself stays open without them.
  function bring(pack) {
    if (wanted === pack) return waiting;
    leave();
    wanted = pack;
    waiting = fetchPack(pack).catch(error => {
      console.error('怪物載入失敗',error);
      failed = pack;
      later(() => { if (failed === pack) failed = null; });
      leave();
    });
    return waiting;
  }
  const live = () => rival ?? group;
  return {
    get targets() { return live()?.targets ?? none; },
    get strikers() { return live()?.strikers ?? none; },
    get engaged() { return Boolean(live()?.engaged); },
    get safe() { return Boolean(live()?.safe); },
    get foes() { return live()?.foes; },
    // A chief at the moment he wakes, see entrance.js: {foe, tick()}, else null.
    get entrance() { return live()?.entrance ?? null; },
    get notice() { return failed ? '怪物載入失敗，這裡暫時沒有怪物' : live()?.notice ?? ''; },
    // Why quick travel is refused while it lasts, see travel.js.
    get busy() { return live()?.busy ?? ''; },
    // The stones answer only after eight quiet seconds here.
    patient:true,
    // For quick travel: `held` keeps them until the traveller has arrived.
    prepare(id) {
      const pack = places.find(p => p.id === id);
      held = Boolean(pack);
      return pack ? bring(pack) : null;
    },
    // Yue takes the place of whatever fights here until the duel is over. options: see createRivalGroup in rival-group.js.
    async duel(options) {
      if (rival || starting) return false;
      starting = true;
      try {
        rival = await (await import('./rival-group.js')).createRivalGroup({scene,...options});
        return true;
      } catch (error) {
        console.error('決鬥載入失敗',error);
        duelled('failed');
        return false;
      } finally { starting = false; }
    },
    get duelling() { return Boolean(rival || starting); },
    update({x,z}, simple) {
      light = simple;
      if (rival?.finished) {
        const result = rival.finished;
        rival.dispose();
        rival = null;
        duelled(result);
      }
      if (rival) return;
      const far = pack => Math.hypot(x-pack.stone[0],z+pack.stone[1]), near = places.find(p => far(p) < load);
      if (near) held = false;
      if (failed && far(failed) > release) failed = null;
      if (near && near !== failed) bring(near);
      else if (wanted && !held && far(wanted) > release) leave();
      // The fish that fled or was lost is gone for the day. The roster changes with the hour, but only out of sight of the player and not in a fight.
      if (group?.foes && ecology && here !== guardian) {
        const all = group.foes.all;
        if (all.some(foe => foe.kind === 'goldperch' && foe.gone)) ecology.spend();
        if (period !== null && periodAt(hours()) !== period && !group.engaged && all.every(foe => Math.hypot(foe.x-x,foe.z-z) > ecology.away)) {
          const pack = here;
          leave();
          bring(pack);
        }
      }
    },
    step(...args) { live()?.step(...args); },
    pushed:out => live()?.pushed(out) ?? false,
    reset() { live()?.reset(); },
    draw(dt, rest, camera, aimed) { live()?.draw(dt,rest,camera,aimed,light); },
    bars:(camera,aimed) => live()?.bars(camera,aimed) ?? none,
    dispose() { rival?.dispose(); rival = null; leave(); }
  };
}
