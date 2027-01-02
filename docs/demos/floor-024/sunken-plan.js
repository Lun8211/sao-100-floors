// The sunken old town as data: where one can walk and how high, what is in the way, where every piece of sunken.glb
// stands, and the hunting grounds. Map metres outside, metres from the middle of the bell tower inside. No DOM, no Three.js.
import { distanceToLine, inside } from './map-state.js';
import { margin } from './city-map.js';
import { ribbon } from './land.js';

const middle = [1040,1866];
export const deck = 1.4, street = -.35;
const toMap = ([u,v,...rest]) => [middle[0]+u,middle[1]+v,...rest];

// ---------- ground ----------

// The platform runs around the tower, whose inside lies at the height of the street.
const platform = [[-11,-13],[11,-13],[11,-7],[5,-7],[5,-3],[4,-3],[4,-4],[-4,-4],[-4,4],[4,4],[4,3],[5,3],[5,5],[11,5],[11,11],[-11,11]];
const atTower = ([u,v]) => Math.max(Math.abs(u),Math.abs(v)) === 4;
// Paved streets under 35 cm of water: the square before the tower door, the lane behind the gable house, the south court.
const streets = [
  [[4,-7],[11,-7],[12.8,-4.5],[16.2,-3.4],[17.8,-4.2],[21.4,-8.8],[21.2,-15],[12,-15.4],[4,-14.9],[-4,-15.5],[-11.6,-16.6],[-12.4,-20.4],
    [-5,-22.2],[6,-21.8],[14,-22.4],[24.4,-21.9],[25.6,-12],[25.1,-3],[25.6,7.2],[21.6,7.8],[18.4,5.6],[11.4,5.5],[4,5.2]],
  [[-2.8,-2.8],[2.8,-2.8],[2.8,.25],[4.1,.25],[4.1,1.95],[2.8,1.95],[2.8,2.8],[-2.8,2.8]]
];
// Middle line with the height of each point. The last two points of a ramp go down to the street.
const ways = [
  {points:[[10.9,7.4,deck],[18.8,7.4,deck]],width:2.6},
  {points:[[18.8,7.4,deck],[23.7,5,street]],width:2.4},
  {points:[[-10.9,.5,deck],[-16.6,-.1,deck]],width:2.6},
  {points:[[-19.4,4,deck],[-19.4,-4,deck]],width:7.6},
  {points:[[-19.4,-3.9,deck],[-19.8,-11,deck],[-15.4,-17.4,deck]],width:2.6},
  {points:[[-15.4,-17.4,deck],[-10,-18.6,street]],width:2.4},
  {points:[[-18.6,3.9,deck],[-17.6,10.4,deck],[-11,15.4,deck],[-3.2,15.2,deck],[-2.6,10.9,deck]],width:2.4},
  {points:[[2,-12.9,deck],[2,-18.2,street]],width:2.4},
  // The long way from the reed shore comes in over this ramp, down to the 0.8 m of the roads.
  {points:[[-22.5,0,deck],[-34.5,0,.8]],width:4.2}
];
const stairs = {points:[[8,-7,deck],[8,-3.6,street]],width:3.2};

function sloped({points, width}) {
  const ring = ribbon(points,width), last = ring.length-1;
  return points.slice(1).map((b,i) => {
    const a = points[i], length = Math.hypot(b[0]-a[0],b[1]-a[1]);
    return {ring:[ring[i],ring[i+1],ring[last-i-1],ring[last-i]],from:a,length,ux:(b[0]-a[0])/length,uy:(b[1]-a[1])/length,levels:[a[2],b[2]]};
  });
}
const flat = (ring, level) => ({ring,from:[0,0],length:1,ux:0,uy:0,levels:[level,level]});
const boards = ways.map(way => ({...way,parts:sloped(way)}));
const surfaces = [flat(platform,deck),...streets.map(ring => flat(ring,street)),...boards.flatMap(way => way.parts),...sloped(stairs)].map(s => ({...s,
  box:[0,1].flatMap(k => [Math.min(...s.ring.map(p => p[k])),Math.max(...s.ring.map(p => p[k]))])}));
const heightOn = ({from,ux,uy,length,levels:[a,b]}, u, v) => a+(b-a)*Math.min(1,Math.max(0,((u-from[0])*ux+(v-from[1])*uy)/length));

// Highest ground at a point, or null over deep water.
function ground(u, v) {
  let best = null;
  for (const s of surfaces) {
    const [u0,u1,v0,v1] = s.box;
    if (u < u0 || u > u1 || v < v0 || v > v1 || !inside([u,v],s.ring)) continue;
    const h = heightOn(s,u,v);
    if (best === null || h > best) best = h;
  }
  return best;
}

// ---------- houses, walls and loose things ----------

// Piece, middle, turn in radians, height, lean. Neighbours differ in how their roofs have aged: bare, lichen, moss. The first two frame the square, the others stand further out in the lake.
const houses = [
  ['HouseB',18.4,12.15,0,0,0],['HouseA',15.9,-8.8,2.68,0,.012],['HouseB',4.5,-26.8,Math.PI,-.45,.02],['HouseA',-9.5,20.8,.1,-.2,-.03],
  ['HouseC',-26,-12,1.9,-.2,.03],['HouseA',-30,8.5,-1.2,-.9,.04],['HouseC',7.5,19.5,.4,0,-.02],['HouseB',27,25,.25,-.8,.02],
  ['HouseC',31.5,-14,2.4,-.2,.02],['HouseA',15.5,-29,2.75,-.6,-.04],['HouseC',-12.5,-28,.9,-.1,-.03],['HouseB',-43,-4,1.35,-1.2,.02],
  ['HouseC',-39,20,.7,-.4,.04],['HouseA',-54,12,.3,-1,-.03],['HouseC',-56,-14,1.1,.1,-.02],['HouseB',-30,35,-.3,-1.3,.03],
  ['HouseC',-6,37,1.2,.2,.02],['HouseA',-44,-27,2.2,-1.1,.05],['HouseC',41,-30,.5,0,.03],['HouseB',-20,-45,.2,-1,-.02],
  ['HouseA',46,15,-1.3,-1.2,.03],['HouseC',35,41,.8,-.2,-.03]
].map(([piece,u,v,turn,h,lean],i) => ({piece,at:[u,v,h],turn,lean,tone:('210120201120021021012012'[i]*1+.1+.8*((i*.37)%1))/3}));
// Stack on a roof: house, place on its floor plan, height.
const stacks = [[0,-2.7,-.9,5.15],[2,2.9,.7,4.8],[3,.9,1.9,3.3],[5,-.8,1.2,3.4],[7,3.1,-.6,5],[11,-2,.5,5],[13,.7,-1,3.4],[19,2.4,.4,5]].map(([i,x,y,h]) => {
  const {at:[u,v,z],turn} = houses[i], c = Math.cos(turn), s = Math.sin(turn);
  return {piece:'Chimney',at:[u+x*c-y*s,v+x*s+y*c,z+h],turn:turn+.1*i};
});

const wall = 1.2;
// Boxes nobody walks through: middle, half sizes, turn, and how high they reach for the camera.
const boxes = [
  {at:[-4+wall/2,0],half:[wall/2,4],top:4.6},{at:[0,-4+wall/2],half:[4,wall/2],top:6.6},{at:[0,4-wall/2],half:[4,wall/2],top:4.6},
  {at:[4-wall/2,-1.875],half:[wall/2,2.125],top:10},{at:[4-wall/2,2.975],half:[wall/2,1.025],top:5},
  {at:[18.4,12.15],half:[5.25,3.25],top:4.1},{at:[15.9,-8.8],half:[3.2,3.6],turn:2.68,top:1.6}
].map(b => ({turn:0,...b}));
// Street lamps of the town beside the ways. Their arm points along `rot`, the light hangs .55 m out and 2.5 m up.
export const lamps = [{at:[14.9,5.85],rot:0},{at:[3.65,-12.5],rot:20},{at:[-15.75,-1.75],rot:-75}].map(({at,rot}) => ({kind:'lamp',at,rot,level:deck,radius:.2}));
const stone = {kind:'travel-stone',at:[-9,-10],rot:120,radius:.5,level:deck,range:120};
const circles = [
  {...stone},...lamps,{at:[6.8,-.3],radius:.95},{at:[11.6,3.9],radius:1.05},{at:[5.6,4.4],radius:.75},{at:[-1.3,-1.6],radius:1.05},{at:[1.9,-2.1],radius:.6},
  {at:[12.6,-3.9],radius:.7},{at:[-7.6,-21.2],radius:.8},{at:[22.9,-20.7],radius:1},{at:[-9.9,10],radius:.85},{at:[13.5,-16.2],radius:.7}
];
const things = [
  {piece:'Bell',at:[7,-.7,.2],turn:3.67,tilt:1.05},
  {piece:'Rubble0',at:[11.6,3.9,-.4],turn:.4},{piece:'Rubble1',at:[5.6,4.4,-.35],turn:2},{piece:'Rubble1',at:[12.6,-3.9,-.38],turn:1},
  {piece:'Rubble0',at:[22.9,-20.7,-.45],turn:2.6},{piece:'Rubble1',at:[-7.6,-21.2,-.4],turn:.3},{piece:'Rubble1',at:[-9.9,10,1.36],turn:4},
  {piece:'Rubble1',at:[13.5,-16.2,-.4],turn:5},{piece:'Rubble0',at:[12.4,-6.8,-1.0],turn:1.3}
];
const reach = [...Array(8).keys()].map(i => [margin*Math.cos(i*Math.PI/4),margin*Math.sin(i*Math.PI/4)]);

// Gap between a point and the nearest thing in the way, negative inside it.
function clearance(u, v) {
  let best = Infinity;
  for (const {at:[x,y],radius} of circles) best = Math.min(best,Math.hypot(u-x,v-y)-radius);
  for (const {at:[x,y],half:[w,d],turn} of boxes) {
    const c = Math.cos(turn), s = Math.sin(turn), a = Math.abs((u-x)*c+(v-y)*s)-w, b = Math.abs((v-y)*c-(u-x)*s)-d;
    best = Math.min(best,Math.hypot(Math.max(a,0),Math.max(b,0))+Math.min(0,Math.max(a,b)));
  }
  return best;
}

// Edges where the ground ends or drops. They carry the rope rails, and a walker who hits one slides along it.
const sides = surfaces.flatMap(surface => surface.ring.flatMap((a,i) => {
  const b = surface.ring[(i+1)%surface.ring.length], length = Math.hypot(b[0]-a[0],b[1]-a[1]), ux = (b[0]-a[0])/length, uy = (b[1]-a[1])/length;
  const runs = [], at = s => [a[0]+ux*s,a[1]+uy*s];
  let start = null;
  for (let s=.05;;s+=.1) {
    const done = s >= length, [u,v] = at(Math.min(s,length)), h = heightOn(surface,u,v), here = ground(u-uy*.05,v+ux*.05), next = ground(u+uy*.15,v-ux*.15);
    const open = !done && (here === null || here < h+.1) && (next === null || Math.abs(next-h) > .35);
    if (open && start === null) start = s-.05;
    if (!open && start !== null) {
      runs.push({a:at(start),b:at(Math.min(length,s-.05)),ux,uy,length:Math.min(length,s-.05)-start,surface});
      start = null;
    }
    if (done) return runs;
  }
}));
const walls = boxes.flatMap(({at:[x,y],half:[w,d],turn}) => {
  const c = Math.cos(turn), s = Math.sin(turn), ring = [[-w,-d],[w,-d],[w,d],[-w,d]].map(([p,q]) => [x+p*c-q*s,y+p*s+q*c]);
  return ring.map((a,i) => { const b = ring[(i+1)%4], l = Math.hypot(b[0]-a[0],b[1]-a[1]); return {a,b,ux:(b[0]-a[0])/l,uy:(b[1]-a[1])/l}; });
});

// Quarter-metre squares far from the rim of any surface, where only the height is left to ask for. Found out once, for the
// monsters ask often.
const rims = surfaces.flatMap(({ring}) => ring.map((a,i) => [a,ring[(i+1)%ring.length]])), open = new Map();
function roomy(u, v) {
  const i = Math.floor(u*4), j = Math.floor(v*4), key = i*16384+j;
  if (!open.has(key)) {
    const p = [(i+.5)/4,(j+.5)/4], far = margin+.18;
    open.set(key,ground(...p) !== null && clearance(...p) > far && rims.every(rim => distanceToLine(p,rim) > far));
  }
  return open.get(key);
}

export const field = {
  id:'sunken-town', center:middle,
  props:[stone,...lamps].map(p => ({...p,center:toMap(p.at)})),
  on:(x, y) => ground(x-middle[0],y-middle[1]) !== null,
  height:(x, y) => ground(x-middle[0],y-middle[1]),
  // Height when the walker fits here and can step from height `from`, otherwise null.
  stand(x, y, from) {
    const u = x-middle[0], v = y-middle[1], h = ground(u,v);
    if (h === null || Math.abs(h-from) > .35) return null;
    if (roomy(u,v)) return h;
    if (clearance(u,v) < margin) return null;
    return reach.every(([du,dv]) => { const edge = ground(u+du,v+dv); return edge !== null && Math.abs(edge-h) <= .35; }) ? h : null;
  },
  // Direction of the nearest edge or wall.
  along(x, y) {
    const p = [x-middle[0],y-middle[1]];
    let best = Infinity, side;
    for (const s of [...sides,...walls]) {
      const gap = distanceToLine(p,[s.a,s.b]);
      if (gap < best) { best = gap; side = s; }
    }
    return [side.ux,side.uy];
  }
};

// ---------- what lies under the lake ----------

const closed = streets.map(ring => [...ring,ring[0]]);
// Metres from the paving, negative on it.
export function fromStreet(x, y) {
  const p = [x-middle[0],y-middle[1]];
  return Math.min(...streets.map((ring,i) => distanceToLine(p,closed[i])*(inside(p,ring) ? -1 : 1)));
}
// Depth of the lake bed: even on the paving and an uneven stretch beyond it, then falling away.
export function bedDepth(x, y) {
  const shelf = .55+.3*Math.sin(x*1.1+y*.7)+.3*Math.sin(y*1.7-x*.4), d = Math.max(0,fromStreet(x,y)-Math.max(0,shelf)), t = Math.min(1,d/7.5);
  return -street+.25*Math.min(1,d/.5)+2.9*t*t*(3-2*t);
}
export const bedArea = {u:[-27,36],v:[-30,24]};

// ---------- hunting grounds ----------

// `roam` holds a monster, players are safe on every `refuge` as long as they stand above `over`. Spawns are [x, y, yaw, height].
const refuge = [platform,...boards.flatMap(way => way.parts.filter(p => Math.min(...p.levels) > 1).map(p => p.ring))].map(ring => ring.map(toMap));
// The perch swims where nothing stands in the water, over the paving and over the deep. Its height is that of the surface.
const swim = (x, y) => { const u = x-middle[0], v = y-middle[1]; return clearance(u,v) < margin || (ground(u,v) ?? street) > street ? null : 0; };
const slimeRoam = [[12.5,-2.8],[16.4,-2.4],[18.4,-3.4],[22,-8.2],[22.2,-12.6],[24.6,-12.6],[24.2,-3],[24.6,1.6],[20.6,4.6],[14,4.6],[12.8,2]];
const goblinRoam = [[4.4,-15.8],[12,-16.2],[21.6,-16],[21.6,-19],[14,-21.4],[6,-20.9],[-2.6,-21.2],[-.6,-18.9],[4.4,-18.9]];
const perchRoam = [[22.4,3.2],[23.6,-1],[29,-1],[30.5,6],[29.4,14],[25,14.4],[24.7,8.6],[21.8,7.4],[24.6,5.8],[24,3.9]];
const place = ({roam,spawns,patrol,...rest}) => ({...rest,roam:roam.map(toMap),...patrol && {patrol:patrol.map(toMap)},spawns:spawns.map(([u,v,yaw]) => [...toMap([u,v]),yaw,rest.swim ? 0 : street])});
export const wilds = {
  refuge, over:-.1,
  areas:[
    {kind:'slime',stroll:2.5,roam:slimeRoam,
      spawns:[[16.2,1.2,-1.57],[22.8,-6.4,0]]},
    {kind:'goblin',stroll:3,patrol:[[7,-18],[12.5,-18.2],[19,-17.8]],roam:goblinRoam,
      spawns:[[7.5,-18.6,-1.57],[17.6,-18.4,-1.57]]},
    {kind:'guard',stroll:2,roam:[[5.2,-2.6],[12,-3],[17,-2],[17,4],[10,4],[7,3],[5.2,2.4]],spawns:[[10.8,1.3,1.57]]},
    // Below the eaves of the house by the north-east ramp, whose foot stands in its water.
    {kind:'perch',stroll:2,swim,roam:perchRoam,spawns:[[26.8,9.6,0]]}
  ].map(place),
  // Only for the hours of ecology.js: the third of the slimes and goblins, the second perch, and the snails on the dry ground of the slimes and the guard.
  extras:[
    {kind:'slime',stroll:2.5,roam:slimeRoam,spawns:[[19,0,0]]},
    {kind:'goblin',stroll:3,roam:goblinRoam,spawns:[[12,-18.4,-1.57]]},
    {kind:'perch',stroll:2,swim,roam:perchRoam,spawns:[[28,3,0]]},
    {kind:'snail',stroll:1.5,roam:slimeRoam,spawns:[[14.5,-1,1.57],[20,3,0],[23.5,-10,0]]}
  ].map(place)
};

// ---------- placing ----------

const fract = v => v-Math.floor(v);
export const random = (i, salt) => fract(Math.sin(i*127.1+salt*311.7)*43758.5453);

function paving() {
  const list = [[-4,-9],[7,-9],[-4,3],[7,3]].map((p,i) => ({piece:'Paving'+i,at:[...p,deck],turn:0}));
  // One hole is mended with boards.
  for (let k=0;k<11;k++) list.push({piece:'Plank'+k%3,at:[-4,5.05+k*.19,deck+.022],turn:.02*random(k,3),scale:[2.04,1,1]});
  platform.forEach((a,i) => {
    const b = platform[(i+1)%platform.length], length = Math.hypot(b[0]-a[0],b[1]-a[1]);
    if (atTower(a) && atTower(b)) return;
    const count = Math.max(1,Math.round(length/2)), turn = Math.atan2(b[1]-a[1],b[0]-a[0]);
    for (let k=0;k<count;k++) {
      const t = (k+.5)/count;
      list.push({piece:'Bank'+Math.floor(3*random(i*20+k,4)),at:[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,deck],turn,scale:[length/count/2,1,1]});
    }
  });
  list.push({piece:'Steps',at:[8,-7,deck],turn:0},{piece:'Pile',at:[...lamps[0].at,deck-.02],turn:.03});
  return list;
}

// Boards across the way, beams and piles below it. Phones get boards of twice the width.
function planking(phone) {
  const list = [], pitch = phone ? .384 : .192;
  let n = 0;
  for (const {parts,width} of boards) for (const part of parts) {
    const {ring,from,ux,uy,length,levels:[a,b]} = part, turn = Math.atan2(uy,ux), slope = Math.atan2(b-a,length);
    const local = ring.map(([u,v]) => [(u-from[0])*ux+(v-from[1])*uy,(v-from[1])*ux-(u-from[0])*uy]);
    const place = (piece,s,t,h,more) => ({piece,at:[from[0]+ux*s-uy*t,from[1]+uy*s+ux*t,a+(b-a)*Math.min(1,Math.max(0,s/length))+h],...more});
    // Ends of the board at s: where its line crosses the outline.
    const [s0,s1] = [Math.min(...local.map(p => p[0])),Math.max(...local.map(p => p[0]))];
    for (let s=s0+pitch/2;s<s1;s+=pitch) {
      const cuts = local.flatMap((p,i) => { const q = local[(i+1)%4]; return (p[0] > s) !== (q[0] > s) ? [p[1]+(q[1]-p[1])*(s-p[0])/(q[0]-p[0])] : []; });
      const low = Math.min(...cuts), across = Math.max(...cuts)-low, count = Math.ceil(across/3);
      if (!(across > .25)) continue;
      for (let k=0;k<count;k++) {
        n++;
        const share = across/count, stick = width > 5 ? 0 : .09*(random(n,5)-.35);
        list.push(place('Plank'+Math.floor(3*random(n,6)),s,low+share*(k+.5)+stick/2,-.004+.012*random(n,7),
          {turn:turn+Math.PI/2+.02*(random(n,8)-.5),lean:-slope,scale:[share-.008+stick,phone ? 2.08 : 1.02,1]}));
      }
    }
    const rows = Math.max(1,Math.round(length/2)), lanes = width > 5 ? [-3.5,-1.2,1.2,3.5] : [-width/2+.16,width/2-.16];
    for (const t of lanes) list.push(place('Joist',0,t,-.05,{turn,tip:-slope,scale:[Math.hypot(length,b-a),1,1]}));
    for (let k=0;k<=rows;k++) {
      const s = length*k/rows, h = a+(b-a)*k/rows;
      if (h < .5) continue;
      list.push(place('Joist',s,-width/2-.02,-.22,{turn:turn+Math.PI/2,scale:[width+.04,1,1]}));
      for (const t of lanes) {
        list.push(place('Pile',s,t+.001*k,-.28,{turn:turn+.1*(random(n+k,9)-.5)}));
        if (phone) continue;
        if (k < rows && h > 1.3 && b > 1.3) list.push(place('Brace',s,t,-.1,{turn}));
        if (k && h > 1.3) list.push(place('Brace',s,t,-.1,{turn:turn+Math.PI}));
      }
    }
  }
  return list;
}

// Posts and rope on every edge above the water, a little outside the boards.
function rails(phone) {
  const list = [];
  let n = 0;
  for (const {a,b,ux,uy,length,surface} of sides) {
    const tops = [a,b].map(p => heightOn(surface,...p));
    if (length < .9 || Math.max(...tops) < .6) continue;
    const count = Math.max(1,Math.round(length/(phone ? 4 : 2.4))), turn = Math.atan2(uy,ux), out = surface.ring === platform ? -.16 : .02;
    const at = k => { const s = Math.min(length-.1,Math.max(.1,length*k/count)); return [a[0]+ux*s+uy*out,a[1]+uy*s-ux*out]; };
    const free = p => !boxes.some(({at:[x,y],half:[w,d],turn:t}) => Math.abs((p[0]-x)*Math.cos(t)+(p[1]-y)*Math.sin(t)) < w+.75 && Math.abs((p[1]-y)*Math.cos(t)-(p[0]-x)*Math.sin(t)) < d+.75);
    for (let k=0;k<=count;k++) {
      n++;
      const p = at(k), h = heightOn(surface,...p);
      if (h < .3 || !free(p)) continue;
      if (!list.some(o => o.piece === 'Post' && Math.hypot(o.at[0]-p[0],o.at[1]-p[1]) < .34)) {
        const short = -.12*random(n,10), lean = .05*(random(n,11)-.5);
        list.push({piece:'Post',at:[...p,h+short],turn:turn+.2*(random(n,12)-.5),lean});
        if (!phone) list.push({piece:'Knot',at:[...p,h+.01],turn:6*random(n,13)});
      }
      if (k === count) continue;
      const q = at(k+1), g = heightOn(surface,...q);
      // One rope in fourteen has gone.
      if (g < .3 || !free(q) || random(n,14) < .07) continue;
      const long = Math.hypot(q[0]-p[0],q[1]-p[1]);
      list.push({piece:'Rope',at:[...p,h],turn,rise:g-h,scale:[long/2,1,1]});
    }
  }
  return list;
}

function greenery(phone) {
  const list = [];
  const hang = (u, v, h, turn, size, i) => list.push({piece:'Weed',at:[u,v,h],turn,scale:[size,size,size*(.75+.6*random(i,20))]});
  // Along the foot of the platform and from the edges of the plank ways.
  let n = 0;
  for (const {a,b,ux,uy,length,surface} of sides) {
    const stony = surface.ring === platform, h = heightOn(surface,...a);
    if (h < 1.3 || heightOn(surface,...b) < 1.3 || clearance((a[0]+b[0])/2,(a[1]+b[1])/2) < .1) continue;
    for (let s=.5;s<length-.3;s+=stony ? .9 : 1.5) {
      n++;
      if (random(n,22) > (stony ? .62 : .4)*(phone ? .4 : 1)) continue;
      const out = stony ? .13 : .06, size = (stony ? .65 : .45)+.5*random(n,23);
      hang(a[0]+ux*s+uy*out,a[1]+uy*s-ux*out,h-(stony ? .12 : .06)-.7*random(n,24)*Number(stony),Math.atan2(uy,ux),size,n);
    }
  }
  // Grass in the joints of the platform, thickest at its edges and walls, and weed on the lake bed beside the paving.
  for (let i=0;i<(phone ? 60 : 260);i++) {
    const u = -10.6+21.2*random(i,25), v = -12.6+23.2*random(i,26);
    const rim = Math.min(...platform.map((a,k) => distanceToLine([u,v],[a,platform[(k+1)%platform.length]])));
    if (inside([u,v],platform) && rim < .5+3*random(i,30)**3 && clearance(u,v) > .1) list.push({piece:'Sprig',at:[u,v,deck-.04],turn:i,scale:Array(3).fill(.16+.36*random(i,27)**2)});
  }
  for (let i=0;i<(phone ? 90 : 190);i++) {
    const u = -22+50*random(i,28), v = -26+46*random(i,29), away = fromStreet(middle[0]+u,middle[1]+v);
    if (away < .15 || away > 2.6 || inside([u,v],platform) || clearance(u,v) < .1) continue;
    const h = -bedDepth(middle[0]+u,middle[1]+v), size = Math.min(1.5,-h*1.1);
    list.push({piece:'Sprig',at:[u,v,h-.05],turn:i,scale:[size,size,size],under:true});
  }
  return list;
}

// Slabs that slid off the edge of the street.
function edging() {
  const list = [];
  let n = 0;
  for (const {a,b,ux,uy,length,surface} of sides) {
    if (surface.levels[0] !== street || surface.ring !== streets[0]) continue;
    for (let s=.4;s<length;s+=1.3) {
      n++;
      if (random(n,32) < .45) continue;
      const off = -.2+1.1*random(n,31), u = a[0]+ux*s+uy*off, v = a[1]+uy*s-ux*off;
      list.push({piece:'Slabs',at:[u,v,-bedDepth(middle[0]+u,middle[1]+v)-.03],turn:6*random(n,33)});
    }
  }
  return list;
}

// Everything that stands here: piece, map place and height, turns and size. Houses change their model with distance.
const put = o => ({...o,at:toMap(o.at)});
// What grows on the broken edge of the tower. The model knows its ledges: [u, v, height, direction the wall faces].
export const climbers = ledges => ledges.flatMap(([u,v,h,nx,ny],i) => {
  const turn = Math.atan2(nx,-ny), size = .5+.5*random(i,50), list = [];
  if (random(i,51) < .9) list.push({piece:'Weed',at:[u+nx*.05,v+ny*.05,h-.02],turn,scale:[size,size,size*(.7+.7*random(i,52))]});
  if (random(i,53) < .4) list.push({piece:'Sprig',at:[u-nx*.2,v-ny*.2,h-.03],turn:i,scale:Array(3).fill(.4+.45*random(i,54))});
  return list;
}).map(put);
const distant = o => ({...o,piece:o.piece+'-far'}), square = houses.slice(0,2), front = stacks.filter((_,i) => i === 0);
export const scenery = phone => ({
  fixed:[{piece:phone ? 'Tower-far' : 'Tower',at:[0,0,0],turn:0},...paving(),...planking(phone),...rails(phone),...phone ? things.slice(0,-1).map(o => o.piece === 'Rubble0' ? {...o,piece:'Rubble1'} : o) : things,
    ...phone ? [] : edging()].map(put),
  green:greenery(phone).map(put),
  // The two houses at the square, close up and from afar, and the roofs further out.
  near:phone ? [] : [...square,...front].map(put), same:[...square,...front].map(distant).map(put),
  far:[...houses.slice(2,phone ? 7 : undefined),...stacks.slice(1,phone ? 4 : undefined)].map(distant).map(put)
});

// Platform, stairs and boardwalks as plain slabs for the shadow: outline, height of the top at each corner, thickness.
// The platform comes in the four quarters that sunken.js draws apart, so that each quarter keeps to its own place.
const cut = (ring, axis, at, above) => ring.flatMap((p,i) => {
  const q = ring[(i+1)%ring.length], keep = (p[axis] > at) === above, out = keep ? [p] : [];
  if (keep !== ((q[axis] > at) === above)) { const t = (at-p[axis])/(q[axis]-p[axis]); out.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]); }
  return out;
});
const quarters = [0,1,2,3].map(k => cut(cut(platform,0,3,k%2 === 1),1,-5,k > 1)).map(ring => ({ring:ring.map(toMap),tops:ring.map(() => deck-.03),deep:2}));
export const slabs = [...quarters,...[...surfaces.slice(1+streets.length)].map((s,i,all) => ({ring:s.ring.map(toMap),tops:s.ring.map(p => heightOn(s,...p)-.03),
  deep:i < all.length-1 ? .12 : 2}))];

// What the camera must not pass through: walls as upright boxes, roofs as ridged ones. Map places.
const shells = {HouseA:[[[3.2,3.6],0,1.6],[[3.95,3.5],Math.PI/2,5.2,1.1]],HouseB:[[[5.25,3.6],0,4.1],[[5.6,4.09],0,6.8,3.3]],HouseC:[[[4.7,3.4],Math.PI/2,3.3,-.6]]};
const shell = ({piece,at:[u,v,h],turn}) => shells[piece].map(([half,more,top,foot]) => ({at:toMap([u,v]),half,turn:turn+more,foot:foot === undefined ? -1 : foot+h,top:top+h,ridge:foot !== undefined}));
const framing = [houses[0],houses[1]].flatMap(shell).filter(b => b.ridge);
export const barriers = [
  ...boxes.map(b => ({...b,at:toMap(b.at),foot:-1})),
  {at:toMap([4-wall/2,1.1]),half:[wall/2,.85],turn:0,foot:2.15,top:6.2}, // over the door
  {at:toMap([6.8,-.4]),half:[.8,.8],turn:0,foot:-1,top:1.4}, // the fallen bell
  ...framing,
  ...[2,3,4,5,6,8,9,10,11,13,18].flatMap(i => shell(houses[i])) // the houses in the lake next to the streets and the ways
];
// What the water mirrors: the tower with its arch and steps, the platform, both houses at the square and the near plank way.
const seen = (u0, u1, v0, v1, foot, top) => ({at:toMap([(u0+u1)/2,(v0+v1)/2]),half:[(u1-u0)/2,(v1-v0)/2],turn:0,foot,top});
export const mirrors = [
  seen(2.8,4,-4,-2.5,-1,10.9),seen(2.8,4,-2.5,-1.1,-1,6.3),seen(2.8,4,-2.5,-1.1,9.2,10.4),seen(2.8,4,-1.1,-.3,-1,9.2),seen(2.8,4,-.3,1.6,-1,6),seen(-4,4,1.6,4,-1,4.6),
  seen(-11,4,-13,11,-1,deck),seen(4,11,5,11,-1,deck),seen(4,11,-13,-7,-1,deck),seen(11,18.8,6.1,8.7,1.15,deck),
  ...framing,...boxes.slice(-2).map(b => ({...b,at:toMap(b.at),foot:-1}))
];
export const lanterns = lamps.map(({at:[u,v],rot}) => [...toMap([u+.55*Math.sin(rot*Math.PI/180),v-.55*Math.cos(rot*Math.PI/180)]),deck+2.5]);
export const pieces = {clearance,fromPlatform:(u, v) => inside([u,v],platform) ? 0 : distanceToLine([u,v],[...platform,platform[0]])};
