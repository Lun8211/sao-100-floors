// Where the main city can be walked and how high the ground is. No DOM and no Three.js here.
// city.json is in map metres: x east, y north. The scene uses z = -y.
export const margin = .35;
const rad = Math.PI/180;

// Asked thousands of times a second, so it takes points apart by index.
export function inside(p, ring) {
  const x = p[0], y = p[1];
  let odd = false;
  for (let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const a = ring[i], b = ring[j], ax = a[0], ay = a[1], bx = b[0], by = b[1];
    if ((ay > y) !== (by > y) && x < (bx-ax)*(y-ay)/(by-ay)+ax) odd = !odd;
  }
  return odd;
}

// Building corners counter-clockwise from front left. The door side faces local -y.
export function local({center,rot = 0}, x, y) {
  const c = Math.cos(rot*rad), s = Math.sin(rot*rad);
  return [center[0]+x*c-y*s,center[1]+x*s+y*c];
}

function span([a,b]) {
  const dx = b[0]-a[0], dy = b[1]-a[1], length = Math.hypot(dx,dy);
  return {length,ux:dx/length,uy:dy/length};
}

// Deck height s metres along a bridge.
export function deckHeight(bridge, s) {
  const {length} = span(bridge.path), [a,mid,b] = bridge.deck;
  const run = bridge.kind === 'pontoon' ? Math.min(4.5,length/3) : (bridge.risers ?? 0)*(bridge.going ?? 0);
  if (!run) return mid;
  if (s < run) return a+(mid-a)*Math.max(0,s)/run;
  if (s > length-run) return mid+(b-mid)*Math.min(run,s-length+run)/run;
  return mid;
}

export function createCity(data) {
  const bridges = data.bridges.map(b => ({...b,...span(b.path)}));
  const stairs = data.stairs.map(s => ({...s,...span([s.bottom,s.top])}));
  const islands = data.islands.map(isle => ({...isle,box:[0,1].map(k => {
    const values = isle.polygon.map(p => p[k]);
    return [Math.min(...values),Math.max(...values)];
  })}));
  // Upright boxes the walker cannot enter. A gate is two piers with a passage between.
  const boxes = [];
  for (const b of data.buildings) {
    const {width,depth,gate,bays} = data.types[b.type];
    const parts = gate ? [-1,1].map(side => [side*(width-bays[0])/2,bays[0]]) : [[0,width]];
    for (const [x,w] of parts) boxes.push({center:local(b,x,0),c:Math.cos(b.rot*rad),s:Math.sin(b.rot*rad),w:w/2,d:depth/2});
  }
  const cell = 12, grid = new Map();
  const key = (x,y) => Math.floor(x/cell)*4096+Math.floor(y/cell);
  for (const box of boxes) {
    const reach = Math.hypot(box.w,box.d)+margin, [x,y] = box.center;
    for (let i=Math.floor((x-reach)/cell);i<=Math.floor((x+reach)/cell);i++) {
      for (let j=Math.floor((y-reach)/cell);j<=Math.floor((y+reach)/cell);j++) {
        const k = i*4096+j;
        grid.has(k) ? grid.get(k).push(box) : grid.set(k,[box]);
      }
    }
  }
  const posts = new Map();
  for (const p of [...data.props.filter(p => p.solid),...[...data.furniture ?? [],...data.yard ?? []].filter(p => p.radius)]) {
    const reach = p.radius+margin, [x,y] = p.center;
    for (let i=Math.floor((x-reach)/cell);i<=Math.floor((x+reach)/cell);i++) {
      for (let j=Math.floor((y-reach)/cell);j<=Math.floor((y+reach)/cell);j++) {
        const k = i*4096+j;
        posts.has(k) ? posts.get(k).push(p) : posts.set(k,[p]);
      }
    }
  }
  // Height of the top walkable surface, or null over water.
  function surface(x, y) {
    for (const b of bridges) {
      const dx = x-b.path[0][0], dy = y-b.path[0][1], s = dx*b.ux+dy*b.uy;
      if (s >= 0 && s <= b.length && Math.abs(dy*b.ux-dx*b.uy) <= b.width/2) return deckHeight(b,s);
    }
    for (const b of stairs) {
      const dx = x-b.bottom[0], dy = y-b.bottom[1], s = dx*b.ux+dy*b.uy;
      if (s >= 0 && s <= b.length && Math.abs(dy*b.ux-dx*b.uy) <= b.width/2) {
        return b.levels[0]+(b.levels[1]-b.levels[0])*s/b.length;
      }
    }
    let best = null;
    for (const isle of islands) {
      const [across,along] = isle.box;
      if (x < across[0] || x > across[1] || y < along[0] || y > along[1]) continue;
      if ((best === null || isle.level > best) && inside([x,y],isle.polygon)) best = isle.level;
    }
    return best;
  }
  function blocked(x, y) {
    for (const {center,c,s,w,d} of grid.get(key(x,y)) ?? []) {
      const dx = x-center[0], dy = y-center[1];
      const ex = Math.max(0,Math.abs(dx*c+dy*s)-w), ey = Math.max(0,Math.abs(dy*c-dx*s)-d);
      if (ex*ex+ey*ey < margin*margin) return true;
    }
    return (posts.get(key(x,y)) ?? []).some(p => Math.hypot(x-p.center[0],y-p.center[1]) < p.radius+margin);
  }
  return {
    ...data, bridges, stairs, surface, blocked,
    // Ground height when the walker fits here and can step from height `from`, otherwise null.
    // `beyond` tells whether ground outside the city continues, so the gates have no seam.
    stand(x, y, from, beyond = () => false) {
      const h = surface(x,y);
      if (h === null || Math.abs(h-from) > .35 || blocked(x,y)) return null;
      for (let i=0;i<8;i++) {
        const px = x+margin*Math.cos(i*Math.PI/4), py = y+margin*Math.sin(i*Math.PI/4);
        const edge = surface(px,py);
        if (edge === null ? !beyond(px,py) : Math.abs(edge-h) > .35) return null;
      }
      return h;
    }
  };
}
