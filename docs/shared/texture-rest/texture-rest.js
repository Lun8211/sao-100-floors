// Lets go of the pictures of places nobody can see and puts them back, a few at a time, before they are near again. The graphics card
// then holds the part of a floor the hero is in instead of all of it. Whatever is drawn before its turn is put back by three.js itself,
// so the picture is always right; the turns only keep a frame from uploading everything at once. No three.js import: r170 and r187 both work.
// It only deals with textures; geometry, shaders and the downloaded images stay.

const slots = m => [...Object.values(m), ...Object.values(m.uniforms ?? {}).map(u => u?.value)].filter(t => t?.isTexture);
// Not what is drawn into, nor small tables of numbers such as the bones: only pictures that can be read again.
const again = t => !t.isRenderTargetTexture && !t.isDataTexture && !t.isVideoTexture && t.image;
const size = t => (t.image?.width ?? 0) * (t.image?.height ?? 0);
/** Calls `run(texture, mark)` for all that `root` and its children wear; `markOf(object, mark)` may change the mark on the way down. */
function worn(root, run, markOf = (o, mark) => mark, mark) {
  mark = markOf(root, mark);
  for (const m of [root.material, root.customDepthMaterial].flat()) if (m) for (const t of slots(m)) run(t, mark);
  for (const c of root.children ?? []) worn(c, run, markOf, mark);
}

/** The textures that only `outside` wears, objects whose children count too. `rest`: the scene; whoever stands in it but not under `outside` keeps what he wears. */
export function onlyOf(outside, rest) {
  const out = new Set(outside), theirs = new Set(), kept = new Set();
  worn(rest, (t, away) => (away ? theirs : kept).add(t), (o, away) => away || out.has(o), false);
  for (const t of [rest.environment, rest.background]) if (t?.isTexture) kept.add(t);
  return [...theirs].filter(t => !kept.has(t) && again(t));
}

/** One place, in or out. `after`: seconds inside before anything is let go. `most`: pixels put back in one picture, one texture at least. */
export function createRest({after = 2, most = 600000} = {}) {
  let away = 0, gone = null;
  return {
    get gone() { return gone?.length ?? 0; },
    /** Once a picture. `deep`: far from every way out. `list()` tells the textures, asked once a visit. `up(texture)` puts one on the card. */
    update(dt, deep, list, up) {
      if (deep) {
        if ((away += dt) < after || gone && !gone.back) return;
        gone = gone ? [...new Set([...gone, ...gone.back])] : list();
        for (const t of gone) t.dispose();
        return;
      }
      away = 0;
      if (!gone) return;
      gone.back ??= [];
      for (let left = most; gone.length && left > 0;) { const t = gone.pop(); gone.back.push(t); left -= size(t); up(t); }
      if (!gone.length) gone = null;
    }
  };
}

/**
 * A whole floor of places. Each place is `{list, near}`: `list()` gives the objects that are only drawn there, or textures no material shows by itself, and
 * `near(more)` says whether they may be drawn with the hero `more` metres closer than he is (0: as he stands). A texture stays while any
 * place that wears it is near, and always when something in `scene` outside the places wears it.
 * Pictures under `least` pixels stay: they are hardly any memory, and a small canvas can stop a frame for 40 ms when it is read again.
 * `lead`: metres ahead at which it is put back; it is let go `slack` metres further out, after `after` seconds. `up(texture)`: renderer.initTexture.
 */
export function createPlaceRest({scene, places, up, lead = 20, slack = 8, after = 1, most = 600000, least = 70000}) {
  const all = places.map(p => ({...p, away: 0, resting: false}));
  const named = new Set(), can = t => named.has(t) || again(t) && size(t) >= least; // a table of numbers only when the floor names it: three.js reads it again as well
  let wearers = new Map(), wanted = [], asked = [];
  const card = new WeakMap(); // texture -> true: put on the card here, false: let go here. Nothing for one this file never touched
  const release = t => { card.set(t, false); t.dispose(); };
  /** Who wears what now: texture -> its places, or null when it has to stay. */
  function look() {
    const by = new Map(), of = new Map(), seen = new Set();
    const wear = (t, set) => {
      if (!set) by.set(t, null);
      else if (by.get(t) !== null) by.set(t, new Set([...by.get(t) ?? [], ...set]));
    };
    for (const p of all) for (const o of p.list()) if (o.isTexture) named.add(o), wear(o, [p]); else of.set(o, [...of.get(o) ?? [], p]);
    const mark = (o, set) => { seen.add(o); return of.has(o) ? [...set ?? [], ...of.get(o)] : set; };
    worn(scene, wear, mark, null);
    for (const o of of.keys()) if (!seen.has(o)) worn(o, wear, mark, null); // not in the scene at the moment, such as a hero waiting for his turn
    for (const t of [scene.environment, scene.background]) if (t?.isTexture) by.set(t, null);
    return by;
  }
  const held = t => asked.some(a => a.mine.has(t)), idle = t => wearers.get(t) && !held(t) && [...wearers.get(t)].every(p => p.resting);
  function letGo() {
    wearers = look(); wanted = wanted.filter(t => !idle(t));
    for (const t of wearers.keys()) if (can(t) && idle(t)) release(t);
  }
  const want = list => { for (const t of list) if (card.get(t) === false && !wanted.includes(t)) wanted.push(t); }; // one that was never let go is still there
  return {
    /** How many places are let go, and how many textures wait for their turn. */
    get resting() { return all.filter(p => p.resting).length; },
    get waiting() { return wanted.length; },
    /** Lets go of every place that is not near, at once: when the floor has been built, or after a jump. What was never drawn is put on the card in turns too. */
    settle() { for (const p of all) if (!p.near(lead + slack)) { p.resting = true; p.away = 0; } letGo(); },
    /**
     * Puts what `object` wears on the card before it is shown for the first time or again, ahead of what already waits; the promise is kept when all
     * of it is there. After `ms` it is kept anyway, so nobody waits for good when no pictures are drawn: three.js puts back what is missing.
     */
    bring(object, ms = 300) {
      const mine = new Set(); worn(object, t => { if (can(t) && !card.get(t)) mine.add(t); }); wanted = [...mine, ...wanted.filter(t => !mine.has(t))];
      return new Promise(done => { const one = {object, mine, done}; asked.push(one); setTimeout(() => { asked = asked.filter(a => a !== one); done(); }, ms); });
    },
    /** `object` is not going to be shown after all: what `bring` still had to do for it is dropped, and what is on the card for it alone is let go. */
    drop(object) {
      for (const a of asked) if (a.object === object) a.done();
      asked = asked.filter(a => a.object !== object); letGo();
      const alone = new Set(); worn(object, t => { if (can(t) && !wearers.has(t) && !held(t)) alone.add(t); }); // worn by nobody the floor knows of
      wanted = wanted.filter(t => !alone.has(t)); for (const t of alone) release(t);
    },
    /** Once a picture. */
    update(dt) {
      let leaving = false;
      for (const p of all) {
        if (p.resting) { if (p.near(lead)) { p.resting = false; p.away = 0; want([...wearers].filter(([, set]) => set?.has(p)).map(([t]) => t)); } }
        else if (p.near(lead + slack)) p.away = 0;
        else if ((p.away += dt) >= after) p.resting = leaving = true;
      }
      if (leaving) letGo();
      for (let left = most; wanted.length && left > 0;) { const t = wanted.shift(); left -= size(t); card.set(t, true); up(t); }
      asked = asked.filter(a => { const wait = wanted.some(t => a.mine.has(t)); if (!wait) a.done(); return wait; });
    }
  };
}
