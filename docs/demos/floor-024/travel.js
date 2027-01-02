// Quick travel between places the player has walked to, and to the training yard. Works in map coordinates. No DOM and no Three.js here.
import { byDevice } from '../../shared/status-hud/keys.js';

const fade = .2, black = .1, patience = 10, reading = 4; // seconds
const reach = 2.6, close = 10; // metres
const reasons = {
  duel:'決鬥中不能傳送', boss:'守層戰中不能傳送', trial:byDevice('先按 Esc 結束挑戰','先結束挑戰'),
  down:'倒下時不能傳送', combat:'離開敵人 8 秒後再試'
};
// A place with `gate` uses its teleport gate and that name instead of a stone.
const gap = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);

// `at` gives the player's map point, `busy` a code from the table above or ''.
// `prepare` may return a promise that settles when the ground at a far place is ready.
// `stops` are stones outside the places (travel-stops.js), remembered in `store` under `key`; `all` opens every stone (?travel=all).
export function createTravel({map, at, move, busy = () => '', prepare = () => {}, stops = [], store = null, key = 'floor-024:stops', all = false}) {
  // A planned place may share its id with a stop (the lock chamber); the stop then stands for it.
  const stones = [...map.places.filter(p => p.stone && !(p.open === false && stops.some(s => s.id === p.id))),...stops,...map.yards];
  const visited = new Set();
  try { const saved = JSON.parse(store?.getItem(key) ?? '[]'); if (Array.isArray(saved)) for (const id of saved) if (stops.some(s => s.id === id)) visited.add(id); } catch { /* starts empty */ }
  const usable = p => all || map.review || p.always || (p.stop ? visited.has(p.id) : p.open && map.level(p.id) === 'walked');
  const known = new Set(stones.filter(usable));
  let phase = 'idle', t = 0, trip = null, notice = '', left = 0, last = stones.find(p => p.gate) ?? stones[0];
  function tell(text) { notice = text; left = reading; }
  function blocked() {
    const code = busy();
    return code && (reasons[code] ?? '現在不能傳送');
  }
  function go(place) {
    trip = {place,state:'loading'};
    phase = 'out';
    t = 0;
  }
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
      else tell('那裡沒有下載完，請檢查網路後再試一次');
    },
    in() {
      if (t >= fade) { phase = 'idle'; trip = null; }
    }
  };
  return {
    get moving() { return phase !== 'idle'; },
    usable:id => stones.some(p => p.id === id && usable(p)),
    // Stones the world and the map show, with what the player may know about them.
    points:() => stones.map(place => ({place,usable:usable(place)})),
    // Returns '' when the trip starts, otherwise the reason for the player.
    request(id) {
      const place = stones.find(p => p.id === id);
      if (phase !== 'idle') return '正在傳送';
      if (blocked()) return blocked();
      if (!place || !map.review && !place.open) return '這裡尚未開放';
      if (!usable(place)) return '還沒走到過這裡';
      if (gap(at(),place.arrive) < close) return '你已經在這裡';
      go(place);
      return '';
    },
    // Whether the ferry may take the player to a stone now: '' or the reason. Nothing starts.
    canBoard(id) {
      if (!stones.some(p => p.id === id && p.open)) return '這條航線尚未開放';
      if (phase !== 'idle') return '正在傳送';
      return blocked() || '';
    },
    place:id => stones.find(p => p.id === id),
    // The ferry carries the player to a stone that is open, even one not walked to yet. Returns '' when it sails.
    board(id) {
      const place = stones.find(p => p.id === id && p.open);
      if (!place) return '這條航線尚未開放';
      if (phase !== 'idle') return '正在傳送';
      if (blocked()) return blocked();
      go(place);
      return '';
    },
    // Back to the stone the player was at last, whatever stands against travelling.
    recall() { if (phase === 'idle') go(last); },
    // Back to the town, which is always there, from a place whose files are missing (place-guard.js).
    home() { if (phase === 'idle') go(stones.find(p => p.gate) ?? stones[0]); },
    // The way a transfer crystal goes: to the last stone or gate, under the same limits as the map. Returns '' when the trip starts, else the reason.
    warp() {
      if (phase !== 'idle') return '正在傳送';
      if (blocked()) return blocked();
      if (gap(at(),last.arrive) < close) return '你已經在這裡';
      go(last);
      return '';
    },
    // Prompt for the stone within reach, or null.
    near() {
      const place = stones.find(p => p.open && gap(at(),p.stone) <= reach);
      return place ? {target:'stone',label:place.gate ? '使用轉移門' : '使用路石'} : null;
    },
    step(dt) {
      left -= dt;
      if (left <= 0) notice = '';
      for (const s of stops) if (!visited.has(s.id) && gap(at(),s.stone) <= 6) {
        visited.add(s.id);
        try { store?.setItem(key,JSON.stringify([...visited])); } catch { /* kept for this visit */ }
      }
      last = stones.find(p => usable(p) && Math.min(gap(at(),p.stone),gap(at(),p.arrive)) <= reach) ?? last;
      for (const place of stones) {
        if (known.has(place) || !usable(place)) continue;
        known.add(place);
        tell('路石記住你了：'+place.name);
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
