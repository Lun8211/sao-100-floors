// 推門進屋、上下樓和走出來。黑幕暗下去的時候才換地方。規則在 rooms-plan.js，樣子在 rooms.js。
import { doors, here, landing, local, openRooms, rooms, within } from './rooms-plan.js';
import { state as tower } from './spire-plan.js';
import { lead } from './walk.js';

const { hypot, min, max } = Math;
const IN = 0.26,
  OUT = 0.34,
  // 敞開的店：多近開門面，走多遠收起來。
  WIDE = 78,
  GONE = 96;
// host：trek()、rooms（createRooms 的結果）、state()、shut(id) 進不去的原因、tell、ring、scripts(id)、entered(id)。
export function createHousing(host) {
  let trip = null,
    shade = 0;
  // 走近門口就先把屋裡備好，推門時不用等。樓上的客房在進旅店以後備。
  const ahead = new Set();
  // 街上看得見的那一間。兩家隔了四百多公尺，不會同時開。
  let wide = null;
  function browse(at) {
    if (here.room || trip) return;
    const away = (r) => ((at.y ?? 0) > 20 ? Infinity : hypot(r.base.x - at.x, r.base.z - at.z));
    if (wide && away(wide) > GONE) (host.rooms.show(null), (wide = null));
    const next = !wide && openRooms.find((r) => away(r) < WIDE);
    if (!next) return;
    if (host.rooms.ready(next)) return host.rooms.show((wide = next));
    foresee(next.id);
  }
  function foresee(id) {
    if (ahead.has(id) || trip) return;
    ahead.add(id);
    host.rooms.prepare(rooms[id], host.state()).catch((e) => (ahead.delete(id), console.warn('[floor-043] room', e)));
  }
  const gates = doors.map((r) => ({
    id: 'door-' + r.id,
    room: r.id,
    wide: 0.9,
    name: r.name,
    get x() {
      return r.door.x;
    },
    get z() {
      return r.door.z;
    },
    get prompt() {
      return ['推門進' + rooms[r.id].name[0], 'Enter: ' + rooms[r.id].name[1]];
    },
    use: () => go(r.id),
  }));
  // id 為空就是走出去。
  async function go(id) {
    if (trip) return false;
    const why = id && host.shut(id);
    if (why) return host.ring('denied'), host.tell(...why), false;
    trip = { id, t: 0, ready: false, moved: false, from: here.room };
    host.ring('thud', { pitch: 1.3, gain: 0.5 });
    try {
      if (id) await host.rooms.prepare(rooms[id], host.state());
    } catch (e) {
      console.warn('[floor-043] room', e);
      trip = null;
      host.tell('這扇門現在推不開，請再試一次', 'The door will not open right now. Please try again');
      return false;
    }
    if (trip) trip.ready = true;
    return true;
  }
  function swap() {
    const { id, from } = trip,
      trek = host.trek();
    trip.moved = true;
    wide = null;
    here.room = id ? rooms[id] : null;
    tower.room = !!id;
    host.rooms.show(here.room);
    if (id) {
      // 從樓上下來時站在樓梯口。
      const spot = from?.id === 'loft' && id === 'inn' ? { ...rooms.inn.at(5, 3.7), look: rooms.inn.a } : landing(rooms[id]);
      trek.to(spot, spot.look);
      host.entered(id);
      host.tell(...rooms[id].name);
    } else {
      const r = from?.door ? from : rooms.inn,
        q = rooms[r.id],
        c = { x: r.door.x, z: r.door.z };
      trek.to(c, Math.atan2(q.door.x, q.door.z));
    }
  }
  const out = (r) => {
    const [u, v] = r.exit,
      down = !r.door;
    return { ...r.at(u, v - 0.3), id: 'exit-' + r.id, room: r.id, wide: 0.3, name: r.name, prompt: down ? ['下樓', 'Go downstairs'] : ['推門出去', 'Step outside'], use: () => go(down ? r.from : null) };
  };
  return {
    go,
    // 小屋搬了家，屋子要重新擺到新的位置。
    moved: () => ahead.delete('cabin'),
    get moving() {
      return !!trip;
    },
    get dark() {
      return shade;
    },
    get room() {
      return here.room?.id ?? null;
    },
    // 存檔只記街上的位置：人在屋裡時記門口。
    get street() {
      const r = here.room && (here.room.door ? here.room : rooms.inn);
      return r ? { x: r.door.x, y: 0, z: r.door.z, yaw: Math.atan2(r.door.x, r.door.z) } : null;
    },
    // 回到地圖或倒下時直接離開，不演黑幕。
    quit() {
      trip = null;
      shade = 0;
      here.room = null;
      wide = null;
      tower.room = false;
      host.rooms.show(null);
    },
    around(at) {
      if (trip) return [];
      const r = within(at);
      if (!r) {
        if ((at.y ?? 0) > 20) return [];
        const open = gates.filter((o) => o.room !== 'cabin' || host.cabin()),
          next = open.find((o) => hypot(o.x - at.x, o.z - at.z) < 18);
        if (next) foresee(next.room);
        return [...open.filter((o) => hypot(o.x - at.x, o.z - at.z) < 4), ...(wide ? wide.marks.filter((m) => hypot(m.x - at.x, m.z - at.z) < 3).map((m) => ({ ...m, talk: true })) : [])];
      }
      if (r.id === 'inn') foresee('loft');
      const [u, v] = local(r, at);
      return [out(r), ...r.marks.filter((m) => hypot(m.u - u, m.v - v) < 3).map((m) => ({ ...m, talk: true }))];
    },
    // 目標在屋裡時先指到門口，人在屋裡時先指向出口。
    route(at, goal) {
      const r = within(at);
      if (r) return goal.room === r.id ? goal : goal.room === 'loft' && r.id === 'inn' ? r.marks.find((m) => m.id === 'inn-up') : out(r);
      if (!goal.room || rooms[goal.room].open) return null;
      const door = rooms[goal.room].door ?? rooms.inn.door;
      return lead(at, door);
    },
    script: (id) => host.scripts(id),
    step(dt) {
      browse(host.trek().at);
      if (!trip) return (shade = max(0, shade - dt / OUT));
      trip.t += dt;
      shade = min(1, shade + dt / IN);
      if (shade < 1 || !trip.ready) return shade;
      swap();
      trip = null;
      return shade;
    },
  };
}
