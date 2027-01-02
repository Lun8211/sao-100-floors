// Which pieces of the town are wholly behind houses, as seen from the streets. The ground is divided into squares; for each square the
// pieces that can be seen from it are looked up once, a little every frame. A piece is left out only when it can be seen neither from the
// camera's square nor from the eight round it, so it is back in the picture before the camera comes round the corner. A piece that is
// not looked up yet is drawn. After a quick turn the camera stands in a new square: what lies ahead of it is looked at first, from where the
// camera is, and what cannot be seen from there goes at once. That holds only while the camera stays there, until the squares round it are known. Plain numbers, no three.js; `blocked` says whether a house stands between two points.

// From the lake the view of the town changes slowly, so squares more than `off` metres from it are larger, the more
// the farther: a runner does not outrun them.
const fine = 4, coarse = 16, stay = .35, hurry = 2.5, off = 80, across = 400, storey = 3, highest = 12, most = 4000; // `most` squares are remembered

/** Points round a box, a little outside it, at most `apart` metres from one another along its sides: none of them in sight means the thing itself is not. */
export function outside({min,max}, room = .5, apart = 2) {
  const [x0,x1,z0,z1] = [min.x-room,max.x+room,min.z-room,max.z+room], x = (x0+x1)/2, z = (z0+z1)/2;
  const cuts = (a,b) => { const n = Math.min(12,Math.max(2,2*Math.ceil((b-a)/apart/2))); return Array.from({length:n+1},(_,i) => a+(b-a)*i/n); };
  const alongX = cuts(x0,x1), alongZ = cuts(z0,z1).slice(1,-1);
  // The corners first, then what lies between them.
  const ring = [[x0,z0],[x1,z0],[x1,z1],[x0,z1],...alongX.slice(1,-1).flatMap(v => [[v,z0],[v,z1]]),...alongZ.flatMap(v => [[x0,v],[x1,v]])], round = y => ring.map(([a,b]) => [a,y,b]);
  const low = Math.min(max.y,min.y+1.5), high = max.y+room;
  return [[x,high,z],...round(high),...round(low),...high-low > 2*apart ? round((low+high)/2) : []];
}

/**
 * `boxes` are {min, max}, with `away` for what is not in the town but may stand behind it; `ms` is the time a frame may spend. `update(eye)` gives a list of 0 and 1 (1: hidden), or null when everything
 * is to be drawn. `ahead(box)` says whether a piece may be in the picture. The time is looked at after every line of sight, so a frame goes over by one line at most. The same list object comes back as long as nothing changes.
 */
export function createHidden(blocked, boxes, {ms = 1.2, near = fine, floor = storey, now = () => performance.now()} = {}) {
  const points = boxes.map(box => outside(box)), squares = new Map(), hint = new Uint8Array(boxes.length);
  const reach = 900, bounds = boxes.filter(b => !b.away).reduce((b,{min,max}) => [Math.min(b[0],min.x),Math.max(b[1],max.x),Math.min(b[2],min.z),Math.max(b[3],max.z)],[Infinity,-Infinity,Infinity,-Infinity]);
  let settled = null, shown = null, last = '', eyes = [], list = null, next = boxes.length, tried = 0, order = boxes.map((_,i) => i), own = null, front = 0, first = 0;
  const early = new Set(); // hidden by the look from the camera alone
  // Whether a house stands between two points. The line over the lake up to the edge of the town meets none, so it is left out.
  function behind([x,y,z], p) {
    let from = 0;
    for (const [a,b,low,high] of [[x,p[0],bounds[0],bounds[1]],[z,p[2],bounds[2],bounds[3]]]) if (a < low-10 || a > high+10) from = Math.max(from,((a < low ? low-10 : high+10)-a)/(b-a));
    return blocked(x+(p[0]-x)*from,y+(p[1]-y)*from,z+(p[2]-z)*from,...p);
  }
  function place(ix, level, iz, eye, square) {
    const key = [square,ix,level,iz].join();
    let s = squares.get(key);
    if (!s) {
      const covered = (x,y,z) => blocked(x,y,z,x,y+60,z), y = (level+1)*floor;
      // The camera's own square is looked at from the camera, its neighbours from their middle. Under a roof there is nothing to see: along the
      // houses, where that is so for most of them, another place in the square does as well, for the camera one a step away with nothing between.
      const steps = [[0,0],[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]], middle = [(ix+.5)*square,y,(iz+.5)*square];
      const spots = (from,room) => steps.map(([a,b]) => [from[0]+a*room,y,from[2]+b*room]), own = eye.own ? [eye.x,y,eye.z] : null;
      const at = (own && spots(own,1).find(p => !covered(...p) && (p[0] === own[0] && p[2] === own[2] || !blocked(...own,...p)))) ?? spots(middle,square*.4).find(p => !covered(...p));
      squares.set(key,s = {at,known:at ? new Uint8Array(boxes.length) : null}); // 0 not looked up, 1 seen from here, 2 not seen
    }
    return s;
  }
  // Looks from square `s` at piece `i`, first at the point that was in sight last time. False when the time is up before the answer.
  function look(s, i, until) {
    const {min,max} = boxes[i], [x,,z] = s.at;
    for (const n=points[i].length;tried<n;) {
      const k = (hint[i]+tried++)%n, [a,b,c] = points[i][k];
      // A point on a side that looks away is behind the thing itself, unless it is seen over the top.
      if (b < max.y && !(a < min.x && x < min.x || a > max.x && x > max.x || c < min.z && z < min.z || c > max.z && z > max.z)) continue;
      if (!behind(s.at,points[i][k])) { hint[i] = k; tried = 0; s.known[i] = 1; return true; }
      if (tried < n && now() > until) return false;
    }
    tried = 0;
    s.known[i] = 2;
    return true;
  }
  const stays = eye => own !== null && Math.hypot(own.at[0]-eye.x,own.at[2]-eye.z) < stay;
  // Goes on with the pieces where the last frame stopped. A piece seen from one square is settled; one that no square sees is hidden at once.
  function work(until) {
    let changed = false;
    const set = (i,hidden) => { if (list[i] === hidden) return; if (!changed) list = list.slice(); changed = true; list[i] = hidden; };
    // First what is ahead, from the camera alone.
    for (;first < front;first++) {
      const i = order[first];
      if (settled?.[i] || list[i] || own.known[i] === 1) continue;
      if (!own.known[i] && !look(own,i,until)) return shown = list;
      if (own.known[i] === 2) { set(i,1); early.add(i); }
      if (now() > until) { first++; return shown = list; }
    }
    while (next < boxes.length) {
      const i = order[next];
      if (settled?.[i]) { next++; continue; }
      if (!eyes.some(s => s.known[i] === 1)) {
        const s = eyes.find(e => !e.known[i]);
        if (s) {
          if (!look(s,i,until) || now() > until) break;
          continue;
        }
        set(i,1);
      } else set(i,0);
      early.delete(i);
      next++;
    }
    return shown = list;
  }
  // Starts a look from where the camera is now at what lies ahead and is not settled yet: from its square `s` when that was looked at
  // from about here, else from a spot of its own that is not remembered.
  function glance(eye, level, ahead, s = null) {
    const y = (level+1)*floor, some = boxes.map(ahead), rest = order.slice(next), before = rest.filter(i => some[i]);
    own = s?.known ? s : null;
    if (!stays(eye)) own = blocked(eye.x,y,eye.z,eye.x,y+60,eye.z) ? null : {at:[eye.x,y,eye.z],known:new Uint8Array(boxes.length)};
    order = [...order.slice(0,next),...before,...rest.filter(i => !some[i])];
    first = next;
    front = own ? next+before.length : 0;
    tried = 0;
  }
  // The camera has left the spot: what was hidden from there alone is drawn until the squares round it are known.
  function leave() {
    list = list.slice();
    for (const i of early) list[i] = 0;
    early.clear();
    first = front;
  }
  return {
    squares,
    get done() { return next >= boxes.length; },
    /** Whether all that lies ahead has been looked at from the camera. */
    get ready() { return first >= front; },
    /** Whether the last look was from the small squares in and near the town. */
    get inTown() { return last.startsWith(near+','); },
    /** `known`: a list of those (1) that need no look, as they are hidden already. `wait`: no further looks in this frame, unless the square is new. */
    update(eye, known = null, {ahead = null, wait = false} = {}) {
      settled = known;
      if (eye.y > highest || eye.x < bounds[0]-reach || eye.x > bounds[1]+reach || eye.z < bounds[2]-reach || eye.z > bounds[3]+reach) { last = ''; next = boxes.length; first = front = 0; early.clear(); return shown = null; }
      const away = Math.max(bounds[0]-eye.x,eye.x-bounds[1],bounds[2]-eye.z,eye.z-bounds[3]), square = away > across ? 3*coarse : away > off ? coarse : near;
      const ix = Math.floor(eye.x/square), iz = Math.floor(eye.z/square), level = Math.max(0,Math.floor(eye.y/floor));
      const key = [square,ix,level,iz].join(), until = now()+(key !== last || first < front ? hurry : 1)*ms;
      if (key === last) {
        if (next < boxes.length && shown && ahead && !stays(eye)) { leave(); glance(eye,level,ahead); shown = list; }
        return next < boxes.length && shown && !wait ? work(until) : shown;
      }
      last = key;
      if (squares.size > most) squares.clear();
      // The camera's own square first, then the others by how near they are.
      const middle = ([dx,dz]) => Math.hypot((ix+dx+.5)*square-eye.x,(iz+dz+.5)*square-eye.z);
      const round = [[1,0],[-1,0],[0,1],[0,-1],...near === fine ? [[1,1],[1,-1],[-1,1],[-1,-1]] : []].sort((a,b) => middle(a)-middle(b));
      const all = [[0,0],...round].map(([dx,dz]) => place(ix+dx,level,iz+dz,{x:eye.x,z:eye.z,own:!dx && !dz},square));
      eyes = all.filter(s => s.known);
      early.clear();
      tried = first = front = 0;
      if (eyes.length < 3) { next = boxes.length; return shown = null; }
      // What the squares know already holds at once; the rest is drawn until it is looked up.
      next = 0;
      if (ahead) glance(eye,level,ahead,all[0]);
      list = Uint8Array.from(boxes,(_,i) => Number(eyes.every(s => s.known[i] === 2)));
      return work(until);
    }
  };
}

/**
 * Looks twice: with the squares above and, once those are known, with squares of one metre and from a metre above the camera at most,
 * so they see less round corners and over roofs. Of these the four beside the camera's own are enough.
 * Only what the small squares add costs time, and someone on the run is helped by the large ones.
 */
export function createHiddenTwice(blocked, boxes, options) {
  const wide = createHidden(blocked,boxes,options), close = createHidden(blocked,boxes,{...options,near:1,floor:1});
  let a = null, b = null, list = null;
  return {
    get done() { return wide.done && close.done; },
    // What lies ahead comes first, with the large squares and then with the small ones, then the rest: a frame spends its time on one of the two.
    update(eye, ahead = null) {
      const one = wide.update(eye,null,{ahead,wait:b !== null && wide.ready && !close.ready}), two = one && wide.ready && wide.inTown ? close.update(eye,one,{ahead,wait:close.ready && !wide.done}) : null;
      if (!two) { a = b = list = null; return one; }
      if (one !== a || two !== b) { a = one; b = two; list = Uint8Array.from(one,(v,i) => v | two[i]); }
      return list;
    }
  };
}
