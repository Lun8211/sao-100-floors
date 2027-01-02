import { inside, rim } from './map-state.js';
import { local } from './city-map.js';
import { hold, nearView, openingView, placeOn, pointAt, rimMark, wholeView, zoomed as zoomedView } from './map-frame.js';
// The full map: water light enough to tell the canals from the frame, streets paler than the ground, roofs dark.
const sheet = {deep:'#0c2d3a',lake:'#1d5a6b',shore:'#2b7587',land:'#d8c9a3',street:'#f7ecca',plaza:'#efe0b4',roof:'#8a6f52',eave:'#5b4735',stall:'#c98f5a',edge:'#fff3d2'};
const ink = {lake:'#123f4d',deep:'#0c2d3a',land:'#d8c9a3',edge:'#fff3d2',road:'#f2dfb0',faint:'#8fb3b5',player:'#ffffff',goal:'#ffb347',stone:'#6fe6e0'};

function trace(ctx, points, project, close) {
  ctx.beginPath();
  points.forEach((p,i) => { const [x,y] = project(p); i ? ctx.lineTo(x,y) : ctx.moveTo(x,y); });
  if (close) ctx.closePath();
}

function arrow(ctx, x, y, angle, size, color) {
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0,-size); ctx.lineTo(size*.7,size*.8); ctx.lineTo(0,size*.4); ctx.lineTo(-size*.7,size*.8);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.strokeStyle = '#0b2530';
  ctx.lineWidth = size*.28;
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}

const metres = (a, b) => { const d = Math.hypot(a[0]-b[0],a[1]-b[1]); return d < 1000 ? Math.round(d)+' m' : (d/1000).toFixed(1)+' km'; };

function label(ctx, text, x, y, size, color = '#fff') {
  ctx.font = `600 ${size}px system-ui,sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size*.3;
  ctx.strokeStyle = '#0b2530';
  ctx.strokeText(text,x,y);
  ctx.fillStyle = color;
  ctx.fillText(text,x,y);
}

// Draws onto two canvases handed to whichever interface is installed: a square one and the full map, which takes the shape of its box.
// `shops()` gives small round marks [{center,label,color}] for the places the player may enter now (the HUD only draws the canvas).
export const serviceRadius = 100, serviceSpan = 1500;
// How many shop and people marks the circle holds: fewer when they have to be drawn large.
export const serviceCount = grow => grow > 1.5 ? 4 : 8; // metres: the circle and the full map show shops and people when this close

export function createMapView(state, mini, full, city, stones = () => [], shops = () => []) {
  mini.width = mini.height = 256;
  let view = {x:0,y:0,span:600}; // see map-frame.js
  // The box of the full map in CSS pixels; a stand-in until the interface has laid it out.
  const size = () => ({width:full.clientWidth || 600,height:full.clientHeight || 600});
  const widest = () => wholeView(state.places,size()).span;
  // Unfinished places are always marked. Finished ones wait until the player learns of them.
  const visible = id => state.level(id) !== 'unknown' || !state.places.find(p => p.id === id).open;
  const projection = (size,x,y,span) => ([px,py]) => [size/2+(px-x)*size/span,size/2-(py-y)*size/span];

  // `to` is the id of the place the goal lies in: the road there shows before it has been walked.
  function lines(ctx, project, scale, floor, all, to = null) {
    // Finished roads lie over the dashes of those that are not.
    for (const route of [...state.routes].sort((a,b) => a.open-b.open)) {
      const walked = state.walked(route.id) || Boolean(to) && [[route.from,route.to],[route.to,route.from]].some(([a,b]) => a === to && state.level(b) !== 'unknown');
      // A dashed line must not give away a place the player has not found.
      if (route.open ? !walked : !all || !visible(route.from) || !visible(route.to)) continue;
      trace(ctx,route.points,project);
      ctx.lineCap = 'round';
      ctx.setLineDash(route.open ? [] : [floor*2.5,floor*3]);
      const width = route.open ? Math.max(floor,route.width*scale) : floor*.7;
      if (route.open) {
        ctx.lineWidth = width+floor*.9;
        ctx.strokeStyle = '#0b2530';
        ctx.stroke();
      }
      ctx.lineWidth = width;
      ctx.strokeStyle = route.open ? ink.road : ink.faint;
      ctx.stroke();
      ctx.setLineDash([]);
      for (const stop of route.stops ?? []) {
        trace(ctx,stop.polygon,project,true);
        ctx.fillStyle = ink.road;
        ctx.fill();
      }
    }
  }
  function land(ctx, place, project, width) {
    const level = state.level(place.id);
    trace(ctx,place.outline,project,true);
    ctx.setLineDash(place.open ? [] : [width*3,width*3]);
    if (place.open) { ctx.globalAlpha = level === 'chart' ? .45 : 1; ctx.fillStyle = ink.land; ctx.fill(); }
    ctx.lineWidth = width;
    ctx.strokeStyle = place.open ? ink.edge : ink.faint;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
  }

  // Streets and roofs of the main city, drawn once and then scaled like a picture.
  const plan = city && mini.cloneNode(), reach = 190;
  if (plan) {
    plan.width = plan.height = 1520;
    const ctx = plan.getContext('2d'), project = projection(1520,0,0,reach*2);
    const fill = (ring,color) => { trace(ctx,ring,project,true); ctx.fillStyle = color; ctx.fill(); };
    for (const isle of city.islands) {
      fill(isle.polygon,ink.land);
      ctx.lineWidth = 5;
      ctx.strokeStyle = ink.edge;
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
    for (const b of city.bridges) {
      trace(ctx,b.path,project);
      for (const [extra,color] of [[8,'#0b2530'],[0,ink.road]]) {
        ctx.lineWidth = b.width*4+extra;
        ctx.strokeStyle = color;
        ctx.stroke();
      }
    }
    for (const b of city.buildings) {
      const {width:w,depth:d,gate} = city.types[b.type];
      if (!gate) fill([[-w,-d],[w,-d],[w,d],[-w,d]].map(([x,y]) => local(b,x/2,y/2)),'#8d7f68');
    }
  }
  function streets(ctx, project) {
    const [x0,y0] = project([-reach,reach]), [x1] = project([reach,reach]);
    ctx.drawImage(plan,x0,y0,x1-x0,x1-x0);
  }

  // The same town for the full map, in lines, so it stays sharp at every zoom.
  function town(ctx, project, scale) {
    const fill = (ring, color, line = 0, edge = null) => {
      trace(ctx,ring,project,true);
      if (line) { ctx.lineJoin = 'round'; ctx.lineWidth = line; ctx.strokeStyle = edge; ctx.stroke(); }
      ctx.fillStyle = color;
      ctx.fill();
    };
    // Shallow water along the quays sets the canals off from the open lake.
    for (const isle of city.islands) fill(isle.polygon,sheet.shore,Math.max(6,16*scale),sheet.shore);
    for (const isle of city.islands) fill(isle.polygon,sheet.land,3,sheet.edge);
    ctx.lineCap = 'round';
    for (const s of city.streets) {
      trace(ctx,s.path,project);
      ctx.lineWidth = Math.max(2,s.width*scale);
      ctx.strokeStyle = sheet.street;
      ctx.stroke();
    }
    fill(city.plaza,sheet.plaza);
    ctx.lineCap = 'butt';
    for (const b of city.bridges) {
      trace(ctx,b.path,project);
      const width = Math.max(3,b.width*scale);
      for (const [extra,color] of [[3,'#0b2530'],[0,sheet.street]]) { ctx.lineWidth = width+extra; ctx.strokeStyle = color; ctx.stroke(); }
    }
    for (const b of city.buildings) {
      const {width:w,depth:d,gate,open} = city.types[b.type];
      if (!gate) fill([[-w,-d],[w,-d],[w,d],[-w,d]].map(([x,y]) => local(b,x/2,y/2)),open ? sheet.stall : sheet.roof,Math.min(1.5,scale),sheet.eave);
    }
  }

  return {
    mini(point, heading, goal) {
      const ctx = mini.getContext('2d'), size = 256, c = size/2, radius = state.radius;
      const project = projection(size,point[0],point[1],radius*2);
      ctx.clearRect(0,0,size,size);
      ctx.save();
      ctx.beginPath();
      ctx.arc(c,c,c-3,0,7);
      ctx.clip();
      ctx.fillStyle = ink.lake;
      ctx.fillRect(0,0,size,size);
      for (const ring of [.33,.66]) {
        ctx.beginPath();
        ctx.arc(c,c,c*ring,0,7);
        ctx.strokeStyle = '#ffffff1f';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      lines(ctx,project,size/radius/2,7,false);
      for (const place of state.places) {
        const level = state.level(place.id);
        if (!place.open || level === 'unknown') continue;
        if (level === 'seen') label(ctx,'？',...project(place.center),42,ink.goal);
        else if (plan && place.id === 'panareze') streets(ctx,project);
        else land(ctx,place,project,5);
      }
      // Shops and people only while the circle is zoomed in on a place, so the wide view of the roads stays clear.
      // On a small circle (a phone) the marks grow to stay readable, and only the nearest few are drawn.
      const grow = Math.min(2.6,Math.max(1,size/(mini.clientWidth || size)*.8));
      const near = shops().filter(m => !m.service || state.radius <= serviceRadius)
        .map(m => ({...m,far:Math.hypot(m.center[0]-point[0],m.center[1]-point[1])}))
        .sort((a,b) => a.far-b.far);
      const drawn = [];
      for (const {center,label:text,color,service} of [...near.filter(m => !m.service),...near.filter(m => m.service)]) {
        const [x,y] = project(center);
        if (Math.hypot(x-c,y-c) > c-14*grow) continue;
        // A mark that would cover one already drawn is left for the full map.
        if (service && (drawn.length >= serviceCount(grow) || drawn.some(([dx,dy]) => Math.hypot(x-dx,y-dy) < 19*grow))) continue;
        if (service) drawn.push([x,y]);
        ctx.beginPath();
        ctx.arc(x,y,9*grow,0,7);
        ctx.fillStyle = color;
        ctx.strokeStyle = '#0b2530';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fill();
        label(ctx,text,x,y,13*grow,'#0b2530');
      }
      if (goal) {
        const {angle,distance,outside} = rim(point,goal,radius*.86);
        if (outside) {
          const r = c-24, sin = Math.sin(angle), cos = Math.cos(angle);
          arrow(ctx,c+sin*r,c-cos*r,angle,17,ink.goal);
          label(ctx,distance < 1000 ? Math.round(distance)+' m' : (distance/1000).toFixed(1)+' km',c,cos < -.5 ? c-62 : c+74,36,ink.goal);
        } else {
          const [x,y] = project(goal);
          ctx.beginPath();
          ctx.arc(x,y,11,0,7);
          ctx.fillStyle = ink.goal;
          ctx.strokeStyle = '#0b2530';
          ctx.lineWidth = 5;
          ctx.stroke();
          ctx.fill();
        }
      }
      arrow(ctx,c,c,heading,19,ink.player);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(c,c,c-4,0,7);
      ctx.strokeStyle = '#d9ae70';
      ctx.lineWidth = 6;
      ctx.stroke();
      label(ctx,'北',c,20,24);
    },
    // `goal` is {at, name, place}: the map point, what it is called and the id of the place it lies in.
    full(point, heading, goal, chosen) {
      const box = size(), density = Math.min(2,Math.max(1,globalThis.devicePixelRatio || 1),1800/Math.max(box.width,box.height));
      const w = Math.round(box.width*density), h = Math.round(box.height*density);
      if (full.width !== w || full.height !== h) { full.width = w; full.height = h; }
      // Everything below is in CSS pixels, so names and marks keep their size at any zoom and on any screen.
      const ctx = full.getContext('2d'), scale = box.width/view.span, {width,height} = box;
      const project = p => { const [u,v] = placeOn(view,p,box); return [u*width,v*height]; };
      const sees = ([x,y], room = 0) => x > -room && y > -room && x < width+room && y < height+room;
      ctx.setTransform(density,0,0,density,0,0);
      ctx.fillStyle = sheet.deep;
      ctx.fillRect(0,0,width,height);
      const [ox,oy] = project([0,0]);
      ctx.beginPath();
      ctx.arc(ox,oy,3850*scale,0,7);
      ctx.fillStyle = sheet.lake;
      ctx.fill();
      lines(ctx,project,scale,2.5,true,goal?.place);
      const taken = [];
      // Names go above their mark, or below when that spot is taken, or are left out.
      function name(text, x, y, reach, size, color, force = false) {
        ctx.font = `600 ${size}px system-ui,sans-serif`;
        const w = ctx.measureText(text).width+4, spots = [y-reach-size*.8,y+reach+size*.8].map(at => [x-w/2,at-size*.65,x+w/2,at+size*.65]);
        const free = spots.findIndex(b => !taken.some(t => b[0]<t[2] && b[2]>t[0] && b[1]<t[3] && b[3]>t[1]));
        if (free < 0 && !force) return;
        const spot = spots[Math.max(0,free)];
        taken.push(spot);
        label(ctx,text,x,(spot[1]+spot[3])/2,size,color);
      }
      const shown = state.places.filter(p => visible(p.id) || p.id === goal?.place).map(place => {
        const [x,y] = project(place.center);
        const reach = Math.max(...place.outline.map(p => Math.hypot(p[0]-place.center[0],p[1]-place.center[1])))*scale;
        return {place,x,y,level:state.level(place.id),reach:Math.max(reach,6)};
      });
      for (const {place,x,y,reach,level} of shown) {
        if (place.open && level === 'seen' && place.id !== goal?.place) continue;
        if (city && place.id === 'panareze' && reach > 12) town(ctx,project,scale);
        else if (reach > 6) land(ctx,place,project,2);
        else { // Too small to read at this zoom, so use a fixed mark.
          ctx.beginPath();
          ctx.arc(x,y,6,0,7);
          ctx.fillStyle = ink.land;
          ctx.strokeStyle = '#0b2530';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fill();
        }
      }
      const [px,py] = project(point), out = goal && rimMark(view,goal.at,box), text = goal && goal.name+' '+metres(point,goal.at);
      taken.push([px-16,py-16,px+16,py+16]);
      // The goal comes first, so that its name always has room.
      let ring = null;
      if (goal && !out) {
        ring = project(goal.at);
        taken.push([ring[0]-13,ring[1]-13,ring[0]+13,ring[1]+13]);
        const half = text.length*5+12;
        name(text,Math.min(width-half,Math.max(half,ring[0])),ring[1],15,16,ink.goal,true);
      } else if (out) { // Outside the picture: a mark at the rim that says where it lies and how far.
        const x = out.u*width, y = out.v*height, half = text.length*5+12, low = y > height-60 ? -28 : 28, at = Math.min(width-half,Math.max(half,x));
        ring = [x,y];
        taken.push([x-13,y-13,x+13,y+13],[at-half,y+low-10,at+half,y+low+10]);
      }
      for (const {place,x,y,reach,level} of shown.sort((a,b) => b.place.open-a.place.open)) {
        const known = level === 'walked' || level === 'chart', big = place.id === 'panareze' && reach > 90;
        // Close by, the name of the town would lie over its houses; the streets have their own.
        if (big || level === 'unknown' && place.open) continue;
        if (place.open) name(known ? place.name : '？',x,y,Math.min(reach,height/2),15,known ? '#fff' : ink.goal);
        else name(known ? place.name : '尚未開放',x,y,reach,14,'#d3e4e4');
      }
      // Ripple rings on every stone the player can travel to.
      for (const {place,usable} of stones()) {
        if (!usable) continue;
        const [x,y] = project(place.stone), picked = place.id === chosen;
        for (const [width,color] of [[5,'#0b2530'],[2.2,picked ? ink.goal : ink.stone]]) {
          for (const r of picked ? [5,9,13] : [4.5,8.5]) {
            ctx.beginPath();
            ctx.arc(x,y,r,0,7);
            ctx.strokeStyle = color;
            ctx.lineWidth = width;
            ctx.stroke();
          }
        }
      }
      const zoomed = view.span <= serviceSpan, marks = [];
      for (const mark of shops()) {
        if (mark.service && !zoomed) continue;
        const [x,y] = project(mark.center);
        if (!sees([x,y])) continue;
        if (ring && Math.hypot(ring[0]-x,ring[1]-y) < 17) continue;
        // Close together they would hide each other: the first of a heap shows, the rest wait for a closer look.
        if (mark.service && marks.some(m => Math.hypot(m.x-x,m.y-y) < 15)) continue;
        marks.push({...mark,x,y});
        taken.push([x-9,y-9,x+9,y+9]);
      }
      for (const {x,y,label:glyph,color} of marks) {
        ctx.beginPath();
        ctx.arc(x,y,9,0,7);
        ctx.fillStyle = color;
        ctx.strokeStyle = '#0b2530';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fill();
        ctx.fillStyle = '#0b2530';
        ctx.font = '700 12px system-ui,sans-serif';
        ctx.fillText(glyph,x,y+.5);
      }
      if (scale > 1.7) for (const m of marks) if (m.name) name(m.name,m.x,m.y,9,12,'#fff');
      if (ring && !out) {
        const [x,y] = ring;
        for (const [r,width,color] of [[12,7,'#0b2530'],[12,3.5,ink.goal]]) {
          ctx.beginPath();
          ctx.arc(x,y,r,0,7);
          ctx.lineWidth = width;
          ctx.strokeStyle = color;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(x,y,4,0,7);
        ctx.fillStyle = ink.goal;
        ctx.fill();
      } else if (out) {
        const [x,y] = ring, half = text.length*5+12;
        arrow(ctx,x,y,out.angle,13,ink.goal);
        label(ctx,text,Math.min(width-half,Math.max(half,x)),y+(y > height-60 ? -28 : 28),15,ink.goal);
      }
      ctx.beginPath();
      ctx.arc(px,py,17,0,7);
      ctx.fillStyle = '#1fb6ff55';
      ctx.fill();
      arrow(ctx,px,py,heading,15,ink.player);
      const length = [20,50,100,200,500,1000,2000].find(m => m*scale > 60) ?? 2000, foot = height-14;
      for (const [w,color] of [[5,'#0b2530'],[2,'#fff']]) {
        ctx.lineWidth = w;
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(14,foot); ctx.lineTo(14+length*scale,foot);
        ctx.stroke();
      }
      label(ctx,length < 1000 ? length+' 公尺' : length/1000+' 公里',14+length*scale/2,foot-13,13);
      arrow(ctx,width-22,22,0,9,'#fff');
      label(ctx,'北',width-22,42,14);
      // For tests, which find a place on the map the way a player does.
      full.dataset.view = [view.x,view.y,view.span].map(v => v.toFixed(1)).join();
    },
    /** `to`: 'open' as the map comes up, 'me', 'goal' or 'all'. `goal` is a map point or null. */
    show(to, point, goal) {
      const box = size();
      view = hold(to === 'all' ? wholeView(state.places,box) : to === 'me' ? nearView(point,box) : to === 'goal' && goal ? nearView(goal,box) : openingView(point,goal,box),widest());
    },
    pan(dx, dy) { view = hold({x:view.x-dx*view.span,y:view.y+dy*view.span,span:view.span},widest()); },
    zoom(factor, x = .5, y = .5) { view = zoomedView(view,factor,x,y,size(),widest()); },
    // x and y run from 0 to 1 across the canvas.
    pick(x, y) {
      const spot = pointAt(view,x,y,size());
      let best = null, near = 26*view.span/size().width;
      for (const place of state.places) {
        if (!visible(place.id)) continue;
        const reach = Math.hypot(place.center[0]-spot[0],place.center[1]-spot[1]);
        if (reach < near) { best = place; near = reach; }
      }
      return (best ?? state.places.find(p => visible(p.id) && inside(spot,p.outline)))?.id;
    }
  };
}
