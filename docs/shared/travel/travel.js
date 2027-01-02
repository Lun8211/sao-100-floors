// Quick travel between stones the player has walked to: fade out, move in full darkness, fade in. Map coordinates [x, y] in metres.
// No DOM and no Three.js: the floor draws the fade from view().dark and the stones from points().

export const TEXTS = {
  moving:'正在傳送', closed:'這裡尚未開放', unknown:'還沒走到過這裡', here:'你已經在這裡', lost:'那裡暫時去不了',
  busy:'現在不能傳送', remembered:name => '路石記住你了：'+name, stone:'使用路石', gate:'使用轉移門', route:'這條航線尚未開放'
};
export const REASONS = {
  duel:'決鬥中不能傳送', boss:'守層戰中不能傳送', trial:'先按 Esc 結束挑戰', down:'倒下時不能傳送', combat:'離開敵人 8 秒後再試'
};
export const TIMING = {fade:.2, black:.1, patience:10, reading:4, reach:2.6, close:10, remember:6};

// `?travel=all` opens every stone at once, for testers.
export const allOpen = search => new URLSearchParams(search).get('travel') === 'all';

const gap = (a, b) => Math.hypot(a[0]-b[0],a[1]-b[1]);

// `stones`: [{id, name, stone:[x,y], arrive:[x,y], open, always?, visit?, gate?}]. A stone with `visit` unlocks when the player
// comes within `remember` metres and is kept in `store` under `key`; any other open stone asks `unlocked(place)` (e.g. the floor's
// map record). `always` stones (a training yard) are usable from the start. `review` or `all` opens everything and never saves,
// unless `record` asks to keep the `visit` stones walked to even then.
// `at()` is the player's map point, `move(place)` puts him at place.arrive, `busy()` a code of `reasons` or ''.
// `prepare(id)` may return a promise that settles when the far ground is ready; the screen stays black up to `patience` seconds.
export function createTravel({
  stones, at, move, busy = () => '', prepare = () => {}, unlocked = () => false, store = null, key = 'travel:visited',
  all = false, review = false, record = false, reasons = REASONS, texts = TEXTS, timing = {}
}) {
  const {fade,black,patience,reading,reach,close,remember} = {...TIMING,...timing}, say = {...TEXTS,...texts};
  const visited = new Set(), open = all || review;
  try {
    const saved = JSON.parse(store?.getItem(key) ?? '[]');
    if (Array.isArray(saved)) for (const id of saved) if (stones.some(s => s.visit && s.id === id)) visited.add(id);
  } catch { /* starts empty */ }
  const usable = p => open || p.always || (p.visit ? visited.has(p.id) : p.open && unlocked(p));
  const known = new Set(stones.filter(usable));
  const main = stones.find(p => p.gate) ?? stones[0];
  let phase = 'idle', t = 0, trip = null, notice = '', left = 0, last = main;
  const tell = text => { notice = text; left = reading; };
  const blocked = () => { const code = busy(); return code ? reasons[code] ?? say.busy : ''; };
  const go = place => { trip = {place,state:'loading'}; phase = 'out'; t = 0; };
  const ends = {
    out() {
      if (t < fade) return;
      phase = 'hold';
      t -= fade;
      const own = trip;
      Promise.resolve().then(() => prepare(own.place.id)).then(() => { own.state = 'ready'; },() => { own.state = 'failed'; });
    },
    hold(dt) {
      if (t < black || trip.state === 'loading' && t < patience) return;
      // Keep only the part of this frame past the end, so a long wait still fades in.
      phase = 'in';
      t = Math.min(t-black,dt);
      if (trip.state === 'ready') move(trip.place);
      else tell(say.lost);
    },
    in() { if (t >= fade) { phase = 'idle'; trip = null; } }
  };
  const start = (place, check) => {
    if (phase !== 'idle') return say.moving;
    const why = blocked() || check?.(place) || '';
    if (!why) go(place);
    return why;
  };
  return {
    get moving() { return phase !== 'idle'; },
    usable:id => stones.some(p => p.id === id && usable(p)),
    place:id => stones.find(p => p.id === id),
    points:() => stones.map(place => ({place,usable:usable(place)})),
    // Returns '' when the trip starts, otherwise the reason for the player.
    request(id) {
      const place = stones.find(p => p.id === id);
      if (phase !== 'idle') return say.moving;
      if (blocked()) return blocked();
      if (!place || !review && !place.open) return say.closed;
      if (!usable(place)) return say.unknown;
      if (gap(at(),place.arrive) < close) return say.here;
      go(place);
      return '';
    },
    // A ride (a ferry) to an open stone, walked to or not. canBoard only checks; board starts the trip.
    canBoard(id) {
      if (!stones.some(p => p.id === id && p.open)) return say.route;
      return phase !== 'idle' ? say.moving : blocked();
    },
    board(id) {
      const place = stones.find(p => p.id === id && p.open);
      return place ? start(place) : say.route;
    },
    // The page was loaded again on the way from this stone: it is still the last one.
    was(id) { last = stones.find(p => p.id === id && usable(p)) ?? last; },
    // Back to the last stone whatever stands against travelling (after a defeat, say), or to `place`, a spot with `arrive` like a stone.
    recall(place = null) { if (phase === 'idle') go(place ?? last); },
    // To the gate (or the first stone), whatever stands against travelling: out of a place whose files are missing.
    home() { if (phase === 'idle') go(main); },
    // A transfer crystal: to the last stone, under the usual limits.
    warp() { return start(last,p => gap(at(),p.arrive) < close ? say.here : ''); },
    // Prompt for the stone within reach, or null.
    near() {
      const place = stones.find(p => p.open && gap(at(),p.stone) <= reach);
      return place ? {target:'stone',id:place.id,label:place.gate ? say.gate : say.stone} : null;
    },
    step(dt) {
      left -= dt;
      if (left <= 0) notice = '';
      if (!open || record) for (const s of stones) if (s.visit && !visited.has(s.id) && gap(at(),s.stone) <= remember) {
        visited.add(s.id);
        try { store?.setItem(key,JSON.stringify([...visited])); } catch { /* kept for this visit */ }
      }
      last = stones.find(p => usable(p) && Math.min(gap(at(),p.stone),gap(at(),p.arrive)) <= (p.visit ? remember : reach)) ?? last;
      for (const place of stones) {
        if (known.has(place) || !usable(place)) continue;
        known.add(place);
        tell(say.remembered(place.name));
      }
      t += dt;
      ends[phase]?.(dt);
    },
    view() {
      const dark = {idle:0,out:t/fade,hold:1,in:1-t/fade}[phase];
      return {phase,dark,to:trip?.place.id ?? null,notice,blocked:blocked(),
        points:stones.filter(usable).map(({id,name,gate,arrive}) => ({id,name:gate ?? name,here:gap(at(),arrive) < close}))};
    }
  };
}
