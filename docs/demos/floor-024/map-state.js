// What the player knows about the floor. Map coordinates: x east, y north, metres. No DOM here.
import { keys } from './store.js';

export const routeId = route => route.from+'--'+route.to;
const key = keys.map;

// Asked thousands of times a second, so these two take points apart by index.
export function inside(p, polygon) {
  const x = p[0], y = p[1];
  let hit = false;
  for (let i=0,j=polygon.length-1;i<polygon.length;j=i++) {
    const a = polygon[i], b = polygon[j], ax = a[0], ay = a[1], bx = b[0], by = b[1];
    if ((ay>y) !== (by>y) && x < (bx-ax)*(y-ay)/(by-ay)+ax) hit = !hit;
  }
  return hit;
}

export function distanceToLine(p, points) {
  const x = p[0], y = p[1];
  let best = Infinity;
  for (let i=1;i<points.length;i++) {
    const a = points[i-1], b = points[i], ax = a[0], ay = a[1], bx = b[0], by = b[1];
    const dx = bx-ax, dy = by-ay;
    const t = Math.min(1,Math.max(0,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy || 1)));
    best = Math.min(best,Math.hypot(x-ax-t*dx,y-ay-t*dy));
  }
  return best;
}

// A place or route is open to players once shapes.json describes it. `planned` only holds arrival spots for review.
// A route whose shape has "requires" stays closed until that flag is in `flags` (a Set, see flags.js).
export function mapData(world, shapes, flags = new Set()) {
  const places = world.zones.map(({id,name_zh,center}) => {
    const shape = shapes.places[id] ?? shapes.planned[id];
    const circle = Array.from({length:24},(_,i) => [center.x+110*Math.cos(i*Math.PI/12),center.y+110*Math.sin(i*Math.PI/12)]);
    return {outline:circle,arrive:[center.x,center.y],...shape,id,name:name_zh,center:[center.x,center.y],open:id in shapes.places};
  });
  const at = id => places.find(p => p.id === id).center;
  const routes = world.routes.map(route => {
    const id = routeId(route), shape = shapes.routes[id];
    const sailed = route.from === world.ferry.from && route.to === world.ferry.to;
    // open is read live, so a route opens the moment its flag is added to the Set.
    return {width:4,points:sailed ? world.ferry.path : [at(route.from),at(route.to)],...shape,id,from:route.from,to:route.to,name:route.name,get open() { return Boolean(shape) && (!shape.requires || flags.has(shape.requires)); }};
  });
  // Spurs are finished pieces of road that do not lead to a place yet.
  const spurs = Object.entries(shapes.spurs).map(([id,spur]) => ({...spur,id,open:true}));
  // A training yard can be travelled to from the start.
  const yards = world.zones.flatMap(({training_area:yard}) => yard ? [{...yard,open:true,always:true}] : []);
  return {places,routes:[...routes,...spurs],yards};
}

// Outside the circle, the goal becomes a mark on its rim. Angle runs clockwise from north.
export function rim([x,y], goal, radius) {
  const dx = goal[0]-x, dy = goal[1]-y, distance = Math.hypot(dx,dy);
  return {distance,angle:Math.atan2(dx,dy),outside:distance > radius};
}

export function createMapState({places,routes,yards}, storage, review = false) {
  const known = {places:new Set(['panareze']),routes:new Set(),charts:new Set()};
  let warning = '', nav = null, radius = 60;
  // AI-assisted: an unreadable record is not an empty slot.
  let locked = review, raw = null;
  try {
    const store = review ? null : storage();
    if (store?.memoryOnly === true) warning = '瀏覽器無法儲存地圖，重新整理後將失去本次探索紀錄';
    if (!review) raw = store.getItem(key);
    if (raw !== null) {
      const data = JSON.parse(raw);
      const valid = (list,ids) => Array.isArray(list) && list.every(id => ids.some(o => o.id === id));
      if (data?.version !== 1 || !valid(data.places,places) || !valid(data.routes,routes) || !valid(data.charts,places)) throw Error();
      for (const part in known) for (const id of data[part]) known[part].add(id);
    }
  } catch {
    locked = true;
    warning = '地圖紀錄無法讀取，已保留原資料。本次探索不會儲存';
  }
  function save() {
    if (locked) return;
    try {
      const store = storage();
      if (store.getItem(key) !== raw) {
        locked = true;
        warning = '地圖紀錄已變更，已暫停儲存。請重新整理以讀取最新紀錄';
        return;
      }
      const next = JSON.stringify({version:1,places:[...known.places],routes:[...known.routes],charts:[...known.charts]});
      store.setItem(key,next);
      raw = next;
      if (store.memoryOnly !== true) warning = '';
    } catch { warning = '本次地圖紀錄未保存'; }
  }
  const standing = point => places.find(p => p.open && inside(point,p.outline));
  return {
    places, routes, yards, review,
    get warning() { return warning; },
    get nav() { return nav; },
    get radius() { return radius; },
    // Unknown, seen from a route, bought on a chart, or walked.
    level(id) {
      if (review || known.places.has(id)) return 'walked';
      if (known.charts.has(id)) return 'chart';
      return routes.some(r => known.routes.has(r.id) && (r.from === id || r.to === id)) ? 'seen' : 'unknown';
    },
    walked:id => review || known.routes.has(id),
    chart(ids) { for (const id of ids) known.charts.add(id); save(); },
    update(point, dt) {
      const place = standing(point);
      const route = !place && routes.find(r => r.open && distanceToLine(point,r.points) <= r.width/2+.5);
      let fresh = false;
      for (const [set,item] of [[known.places,place],[known.routes,route]]) {
        if (item && !set.has(item.id)) { set.add(item.id); fresh = true; }
      }
      if (fresh) save();
      if (nav && place?.id === nav.id) nav = null;
      const goal = place ? 60 : 250;
      radius += (goal-radius)*(1-Math.exp(-dt*6));
      if (Math.abs(goal-radius) < .2) radius = goal;
      return fresh;
    },
    // Returns a note for the player. Choosing the same place again clears it.
    navigate(id) {
      const place = places.find(p => p.id === id);
      if (!place) return '';
      if (!place.open) return '這裡尚未開放';
      if (this.level(id) === 'unknown') return '';
      nav = nav?.id === id ? null : place;
      return nav ? '導航目標：'+(this.level(id) === 'seen' ? '未知地點' : place.name) : '已取消導航';
    }
  };
}
