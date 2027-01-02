// Roads, platforms and islands outside the main city, in map metres. No DOM and no Three.js here.
// shapes.json is the only source, so collisions, meshes, railings, water and maps always agree.
import { inside, distanceToLine } from './map-state.js';
import { margin } from './city-map.js';

export const level = .8;
const reach = [...Array(8).keys()].map(i => [margin*Math.cos(i*Math.PI/4),margin*Math.sin(i*Math.PI/4)]);

// Counter-clockwise outline of a polyline with mitred corners: right side out, left side back.
export function ribbon(points, width) {
  const unit = (a,b) => { const l = Math.hypot(b[0]-a[0],b[1]-a[1]); return [(b[0]-a[0])/l,(b[1]-a[1])/l]; };
  const right = [], left = [];
  points.forEach(([x,y],i) => {
    const before = unit(points[Math.max(0,i-1)],points[Math.max(1,i)]);
    const after = i < points.length-1 ? unit(points[i],points[i+1]) : before;
    const nx = before[1]+after[1], ny = -before[0]-after[0], k = width/(nx*nx+ny*ny);
    right.push([x+nx*k,y+ny*k]);
    left.unshift([x-nx*k,y-ny*k]);
  });
  return [...right,...left];
}

function remaining([x,y], points) {
  let best = Infinity, left = 0;
  for (let i=1;i<points.length;i++) {
    const a = points[i-1], b = points[i], gap = distanceToLine([x,y],[a,b]), length = Math.hypot(b[0]-a[0],b[1]-a[1]);
    left += length;
    if (gap >= best) continue;
    best = gap;
    left = length-Math.min(length,Math.max(0,((x-a[0])*(b[0]-a[0])+(y-a[1])*(b[1]-a[1]))/length));
  }
  return left;
}

// Height of a climbing road at a point: its first level at the start and its last at the end, along the polyline.
function climb({points, rise:[from,to]}) {
  const total = points.slice(1).reduce((sum,p,i) => sum+Math.hypot(p[0]-points[i][0],p[1]-points[i][1]),0);
  return (x, y) => {
    let best = Infinity, along = 0, run = 0;
    for (let i=1;i<points.length;i++) {
      const [ax,ay] = points[i-1], [bx,by] = points[i], length = Math.hypot(bx-ax,by-ay);
      const t = Math.min(1,Math.max(0,((x-ax)*(bx-ax)+(y-ay)*(by-ay))/(length*length || 1)));
      const gap = Math.hypot(x-ax-t*(bx-ax),y-ay-t*(by-ay));
      if (gap < best) { best = gap; along = run+t*length; }
      run += length;
    }
    return from+(to-from)*along/total;
  };
}

// `fields` are grounds with heights of their own: {id, props, on(x,y), stand(x,y,from), along(x,y)}.
export function createLand({places,routes}, city, fields = []) {
  const islands = places.filter(p => p.open && p.id !== 'panareze' && !p.bare && !fields.some(f => f.id === p.id)), bare = places.filter(p => p.open && p.bare), under = (x,y) => fields.find(f => f.on(x,y));
  // A road behind a flag is built anyway and walked only while its route is open (the flag can be set during play).
  const open = routes.filter(r => r.open || r.requires).map(r => Object.defineProperty({...r,polygon:ribbon(r.points,r.width)},'open',{get:() => r.open,enumerable:true}));
  // A road with "rise":[from,to] climbs evenly along its length. It is walked like the rest, but drawn by causeway.js.
  const grades = open.filter(r => r.rise).map(r => Object.defineProperty({...r,heightAt:climb(r)},'open',{get:() => r.open,enumerable:true})), roads = open.filter(r => !r.rise && r.open);
  const stops = roads.flatMap(road => (road.stops ?? []).map(stop => ({...stop,road})));
  const decks = [...roads,...stops];
  const surfaces = [...islands.map(i => i.outline),...decks.map(d => d.polygon)].map(ring => ({ring,
    box:[0,1].map(k => [Math.min(...ring.map(p => p[k])),Math.max(...ring.map(p => p[k]))])}));
  const props = [...islands,...bare,...decks].flatMap(d => d.props ?? []);
  const solids = [...islands.flatMap(i => Object.values(i.spots ?? {})),...props.filter(p => p.radius)];
  // A ledge is solid along its length, everything else is a circle.
  const distance = (p,{center:[x,y],length = 0,radius,rot = 0}) => {
    const half = length/2-radius, ux = Math.cos(rot*Math.PI/180)*half, uy = Math.sin(rot*Math.PI/180)*half;
    return (length ? distanceToLine(p,[[x-ux,y-uy],[x+ux,y+uy]]) : Math.hypot(p[0]-x,p[1]-y))-radius;
  };
  // Low mounds ({rise, reach}) are walked over: the ground rises smoothly to `rise` metres at the centre.
  const mounds = props.filter(p => p.rise && p.reach);
  const bump = (x,y) => {
    let h = 0;
    for (const {center:[cx,cy],rise,reach:r} of mounds) {
      const d = Math.hypot(x-cx,y-cy);
      if (d < r) h = Math.max(h,rise*(1-(d/r)**2)**2);
    }
    return h;
  };
  const clearance = (x,y) => {
    const p = [x,y];
    let best = Infinity;
    // A circle that is farther off along x alone than the nearest one so far cannot be nearer.
    for (const s of solids) if (s.length || !(Math.abs(x-s.center[0])-s.radius >= best)) best = Math.min(best,distance(p,s));
    return best;
  };
  // The same as clearance(x,y) < margin, without measuring the solids that are nowhere near. The list is live: people come and go.
  const blocked = (x,y) => solids.some(s => {
    const far = Math.max(s.length ?? 0,2*s.radius)/2+margin;
    return Math.abs(x-s.center[0]) <= far && Math.abs(y-s.center[1]) <= far && distance([x,y],s) < margin;
  });
  const on = (x,y) => surfaces.some(({ring,box:[[x0,x1],[y0,y1]]}) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && inside([x,y],ring));
  // Where two climbing roads meet at an angle, the outer side of the bend is filled up round the corner; the open wedge between them would hold the walker.
  const ends = g => [g.points[0],g.points.at(-1)], joints = grades.flatMap((g,i) => grades.slice(i+1).flatMap(o => ends(g).filter(([x,y]) => ends(o).some(([u,v]) => Math.hypot(u-x,v-y) < .1)).map(at => ({at,g,o}))));
  const joint = (x,y) => joints.find(({at,g,o}) => g.open && o.open && Math.hypot(x-at[0],y-at[1]) <= Math.min(g.width,o.width)/2);
  const ground = (x,y) => on(x,y) || Math.abs((city?.surface(x,y) ?? -9)-level) < .35;
  // The climbing road under a point whose height the walker can step to, or null.
  const grade = (x,y,from) => {
    let best = null;
    for (const g of grades) {
      if (!g.open || !inside([x,y],g.polygon)) continue;
      const h = g.heightAt(x,y);
      if (Math.abs(h-from) <= .35 && (best === null || Math.abs(h-from) < Math.abs(best-from))) best = h;
    }
    if (best === null) { const h = joint(x,y)?.g.heightAt(x,y); if (Math.abs(h-from) <= .35) best = h; }
    return best;
  };
  const spans = grades.map(g => ({g,box:[0,1].map(k => [Math.min(...g.polygon.map(p => p[k])),Math.max(...g.polygon.map(p => p[k]))])}));
  const gradeOn = (x,y) => spans.some(({g,box:[[x0,x1],[y0,y1]]}) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && g.open && inside([x,y],g.polygon)) || Boolean(joint(x,y));

  // Open sides of every deck. They carry the railings, and a walker who hits one slides along it.
  const sides = [];
  for (const deck of decks) {
    const ring = deck.polygon, half = ring.length/2;
    ring.forEach((a,i) => {
      const b = ring[(i+1)%ring.length], length = Math.hypot(b[0]-a[0],b[1]-a[1]), ux = (b[0]-a[0])/length, uy = (b[1]-a[1])/length;
      const at = s => [a[0]+ux*s,a[1]+uy*s], barrier = Boolean(deck.barrier) && i === half-1;
      let start = null;
      for (let s=.05;;s+=.1) {
        const [x,y] = at(s), open = s < length && !ground(x+uy*.15,y-ux*.15);
        if (open && start === null) start = s-.05;
        if (open || start === null) { if (s >= length) break; continue; }
        const end = Math.min(length,s-.05);
        // The left side of a road runs backwards, so count its lamps from the far end.
        sides.push({deck,barrier,a:at(start),b:at(end),ux,uy,length:end-start,back:'points' in deck && i >= half});
        start = null;
      }
    });
  }
  const shores = [...sides,...[...grades.map(g => ({outline:g.polygon,grade:g})),...islands.map(i => ({outline:i.outline}))].flatMap(({outline,grade}) => outline.map((a,i) => {
    const b = outline[(i+1)%outline.length], length = Math.hypot(b[0]-a[0],b[1]-a[1]);
    // The two ends of a climbing road: where another begins there it is no edge.
    return {a,b,ux:(b[0]-a[0])/length,uy:(b[1]-a[1])/length,grade,end:Boolean(grade) && (i+1)%(outline.length/2) === 0};
  }))];

  const walkable = (x,y) => gradeOn(x,y) || ground(x,y) || Boolean(under(x,y));
  return {
    islands, roads, grades, stops, decks, sides, solids, clearance, bump,
    props:[...props,...fields.flatMap(f => f.props)],
    on:(x,y) => on(x,y) || gradeOn(x,y) || Boolean(under(x,y)),
    signs:decks.flatMap(d => d.signs ?? []),
    // Height when the walker fits here, otherwise null.
    stand(x, y, from = level) {
      const own = under(x,y);
      if (own) {
        // A road may run into the ground, so where its edge is not yet fully its own the road is asked as well.
        const h = own.stand(x,y,from);
        if (h !== null) return h;
      }
      if (gradeOn(x,y)) {
        const h = grade(x,y,from);
        if (h !== null && !blocked(x,y) && reach.every(([dx,dy]) => gradeOn(x+dx,y+dy) || ground(x+dx,y+dy) || under(x+dx,y+dy))) return h;
      }
      const h = level+bump(x,y);
      if (!on(x,y) || Math.abs(h-from) > .35 || city?.blocked(x,y)) return null;
      if (blocked(x,y)) return null;
      return reach.every(([dx,dy]) => ground(x+dx,y+dy)) ? h : null;
    },
    // Direction of the nearest open side.
    along(x, y) {
      const own = under(x,y), road = own && grades.find(g => g.open && inside([x,y],g.polygon));
      // Where only a climbing road carries him, although a ground of its own begins there, it is the edge of the road that holds him.
      if (own && !(road && own.stand(x,y,road.heightAt(x,y)) === null)) return own.along(x,y);
      let best = Infinity, side;
      for (const s of shores) {
        if (s.grade && !s.grade.open) continue;
        const gap = distanceToLine([x,y],[s.a,s.b]);
        if (gap < best && !(s.end && walkable((s.a[0]+s.b[0])/2+s.uy*.2,(s.a[1]+s.b[1])/2-s.ux*.2))) { best = gap; side = s; }
      }
      // A solid nearer than any side is slid around, so a walker aimed at the middle of a small one goes by.
      let near = null, nearest = best;
      for (const s of solids) {
        const gap = distance([x,y],s);
        if (gap < nearest) { nearest = gap; near = s; }
      }
      if (near) {
        // Round its middle, or round the nearest point of the middle line of a long one: along its side and round its ends.
        const turn = (near.rot ?? 0)*Math.PI/180, ux = Math.cos(turn), uy = Math.sin(turn), half = near.length ? near.length/2-near.radius : 0;
        const s = Math.max(-half,Math.min(half,(x-near.center[0])*ux+(y-near.center[1])*uy)), dx = x-near.center[0]-ux*s, dy = y-near.center[1]-uy*s, away = Math.hypot(dx,dy) || 1;
        return [-dy/away,dx/away,true];
      }
      return side && [side.ux,side.uy];
    },
    // Road or platform under a point, with the metres left to the middle of the place it leads to.
    road(x, y) {
      const stop = stops.find(s => inside([x,y],s.polygon));
      const road = stop?.road ?? roads.find(r => inside([x,y],r.polygon)) ?? grades.find(r => r.open && inside([x,y],r.polygon));
      if (!road) return null;
      const goal = places.find(p => p.id === road.to), end = road.points.at(-1);
      return {name:road.name,stop:stop?.name,to:goal?.name,
        left:goal && remaining([x,y],road.points)+Math.hypot(goal.center[0]-end[0],goal.center[1]-end[1])};
    }
  };
}
