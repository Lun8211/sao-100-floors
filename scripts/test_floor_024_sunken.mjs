import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { barriers, bedDepth, climbers, deck, field, lanterns, mirrors, scenery, street, wilds } from '../docs/demos/floor-024/sunken-plan.js';
import { createLand } from '../docs/demos/floor-024/land.js';
import { inside, mapData } from '../docs/demos/floor-024/map-state.js';
import { slide } from '../docs/demos/floor-024/walk.js';

const read = name => JSON.parse(readFileSync(new URL(`../docs/demos/floor-024/world/${name}.json`,import.meta.url)));
const charted = mapData(read('data'),read('shapes'));
const stop = charted.places.find(p => p.id === 'sunken-town');
const land = createLand(charted,null,[field]), step = .2;
const key = (x,y) => Math.round(x/step)+','+Math.round(y/step);

// The fill below covers the roads of the whole floor and comes to a point from up to four sides, mostly at one height.
// The ground does not change here, so each question is asked once.
const answers = new Map();
function standAt(i,j,from) {
  const id = i*65536+j;
  let known = answers.get(id);
  if (!known) answers.set(id,known = []);
  for (let k=0;k<known.length;k+=2) if (known[k] === from) return known[k+1];
  const h = land.stand(i*step,j*step,from);
  known.push(from,h);
  return h;
}
// Every point a walker can reach from the travel stone on a 20 cm grid, with its height.
const reached = new Map([[key(...stop.arrive),stop.level]]);
for (const queue=[[...stop.arrive.map(v => Math.round(v/step)),stop.level]];queue.length;) {
  const [i,j,h] = queue.pop();
  for (const [a,b] of [[i+1,j],[i-1,j],[i,j+1],[i,j-1]]) {
    const k = a+','+b, next = reached.has(k) ? null : standAt(a,b,h);
    if (next === null) continue;
    reached.set(k,next);
    queue.push([a,b,next]);
  }
}
const at = (u,v) => reached.get(key(1040+u,1866+v));

test('the travel stone stands on the platform and the traveller arrives beside it',() => {
  assert.deepEqual(field.props[0].center,stop.stone);
  assert.equal(field.height(...stop.stone),stop.level);
  assert.equal(land.stand(...stop.arrive,stop.level),deck);
  const gap = Math.hypot(stop.arrive[0]-stop.stone[0],stop.arrive[1]-stop.stone[1]);
  assert.ok(gap > .9 && gap < 2.6,'stone within reach');
  assert.ok(land.props.some(p => p.kind === 'travel-stone' && p.center === field.props[0].center));
});

test('platform, streets, tower, plank ways and every ramp hang together',() => {
  for (const [name,u,v,h] of [['south of the tower',0,-9,deck],['north of the tower',0,8,deck],['square',12,1,street],['inside the tower',0,1,street],
    ['east lane',23,-9,street],['south court',4,-19,street],['plank way at the long house',16,7.4,deck],['west deck',-20,0,deck],['north way',-11,15.2,deck]])
    assert.equal(at(u,v),h,name);
  assert.ok(reached.size*step*step > 900,'walkable square metres '+reached.size*step*step);
});

test('no place to stand is cut off and no hole lies between places to stand',() => {
  let lost = 0, holes = 0;
  for (let x=1014;x<1068;x+=step) for (let y=1840;y<1886;y+=step) {
    const gx = Math.round(x/step)*step, gy = Math.round(y/step)*step, h = field.height(gx,gy);
    const free = h !== null && land.stand(gx,gy,h) !== null, k = key(gx,gy);
    if (free && !reached.has(k)) lost++;
    if (!reached.has(k) && h === null && [[step,0],[-step,0],[0,step],[0,-step]].every(([dx,dy]) => reached.has(key(gx+dx,gy+dy)))) holes++;
  }
  assert.equal(lost,0,'cut off');
  assert.equal(holes,0);
});

test('steps between neighbours stay small and every slope can be walked back up',() => {
  for (const [k,h] of reached) {
    const [i,j] = k.split(',').map(Number);
    for (const [a,b] of [[1,0],[0,1]]) {
      const next = reached.get((i+a)+','+(j+b));
      if (next === undefined || Math.abs(next-h) > .35) continue;
      assert.ok(standAt(i,j,next) !== null,'way back at '+k);
    }
  }
  // Stairs first, then the three ramps.
  for (const [from,to] of [[[8,-8],[8,-2]],[[2,-12],[2,-19.4]],[[18,7.4],[24,4.6]],[[-14.9,-17.5],[-8.5,-18.9]]]) for (const [a,b] of [[from,to],[to,from]]) {
    const p = {x:1040+a[0],y:field.height(1040+a[0],1866+a[1]),z:-1866-a[1]};
    for (let i=0;i<400 && Math.hypot(1040+b[0]-p.x,1866+b[1]+p.z) > .2;i++) {
      const dx = 1040+b[0]-p.x, dz = -1866-b[1]-p.z, l = Math.hypot(dx,dz);
      slide(p,dx/l*.06,dz/l*.06,{land});
    }
    assert.ok(Math.hypot(1040+b[0]-p.x,1866+b[1]+p.z) < .25,`walk ${a} to ${b}, stopped at ${p.x-1040}, ${-p.z-1866}`);
  }
});

test('nobody leaves the ground, whichever way he walks',() => {
  for (let run=0;run<24;run++) {
    const p = {x:stop.arrive[0],y:deck,z:-stop.arrive[1]};
    let turn = run*2.4, stuck = 0;
    for (let i=0;i<2000;i++) {
      const before = [p.x,p.z];
      slide(p,.075*Math.cos(turn),.075*Math.sin(turn),{land});
      assert.ok(Math.abs(land.stand(p.x,-p.z,p.y)-p.y) < 1e-9);
      stuck = Math.hypot(p.x-before[0],p.z-before[1]) < .005 ? stuck+1 : 0;
      if (stuck > 12 || i%190 === 189) { turn += 1.9+(run*i)%3; stuck = 0; }
    }
  }
});

test('walls, the bell and deep water stop a walker',() => {
  for (const [u,v] of [[-3.4,0],[0,3.4],[3.4,-2],[6.8,-.3],[18,12],[15.9,-8.8],[14,16],[-25,0],[30,0]]) assert.equal(land.stand(1040+u,1866+v,street),null);
  assert.ok(bedDepth(1052,1867) === -street,'paving lies 35 cm deep');
  assert.ok(bedDepth(1010,1890) > 3);
});

test('monsters keep to the streets, ten metres from where travellers arrive',() => {
  assert.deepEqual(wilds.areas.map(w => [w.kind,w.spawns.length]),[['slime',2],['goblin',2],['guard',1],['perch',1]]);
  const {refuge} = wilds;
  for (const {kind,roam,spawns,swim} of wilds.areas) {
    for (const [x,y,,h] of spawns) {
      assert.ok(inside([x,y],roam),kind);
      if (swim) assert.equal(swim(x,y),0,'there is water to swim in');
      else assert.equal(reached.get(key(x,y)),h,kind+' can be reached');
    }
    for (const [k] of reached) {
      const p = k.split(',').map(n => n*step);
      if (!inside(p,roam)) continue;
      assert.ok(Math.hypot(p[0]-stop.arrive[0],p[1]-stop.arrive[1]) >= 10,kind+' near the stone at '+k);
      assert.ok(reached.get(k) < deck-.3 || !refuge.some(ring => inside(p,ring)),kind+' on safe ground at '+k);
    }
  }
  assert.ok(refuge.some(ring => inside(stop.arrive,ring)));
});

test('the three lamps stand on the ground or just beside it, and leave every way open',() => {
  const lamps = field.props.filter(p => p.kind === 'lamp');
  assert.equal(lamps.length,3);
  lamps.forEach(({center:[x,y],level},i) => {
    const near = [...Array(16).keys()].map(k => field.height(x+.5*Math.cos(k*Math.PI/8),y+.5*Math.sin(k*Math.PI/8)));
    assert.equal(level,deck);
    assert.ok(near.includes(deck));
    assert.ok(Math.abs(Math.hypot(lanterns[i][0]-x,lanterns[i][1]-y)-.55) < .01);
  });
});

test('every placed piece exists in the model, which keeps its budget',() => {
  const file = readFileSync(new URL('../docs/demos/floor-024/sunken.glb',import.meta.url));
  assert.ok(file.length <= 3_000_000,file.length+' bytes');
  const doc = JSON.parse(file.subarray(20,20+file.readUInt32LE(12))), size = {};
  for (const node of doc.nodes) size[node.name] = doc.accessors[doc.meshes[node.mesh].primitives[0].indices].count/3;
  for (const {name,bufferView} of doc.images) assert.ok(doc.bufferViews[bufferView].byteLength < 500_000,name);
  assert.deepEqual(doc.materials.map(m => m.alphaMode ?? 'OPAQUE'),['OPAQUE','MASK']);
  for (const [phone,most] of [[false,145_000],[true,72_000]]) {
    const {fixed,green,near,same,far} = scenery(phone);
    const all = [...fixed,...green,...far,...near.length ? near : same,...climbers(doc.nodes.find(n => n.name === (phone ? 'Tower-far' : 'Tower')).extras.ledges)];
    for (const {piece,at:spot} of [...all,...same]) {
      assert.ok(size[piece],piece);
      assert.ok(spot.every(Number.isFinite),piece);
    }
    const total = all.reduce((sum,{piece}) => sum+size[piece],0);
    assert.ok(total < most,(phone ? 'phone ' : 'laptop ')+total+' triangles around the player');
  }
  assert.ok(mirrors.length <= 16 && barriers.length > 5);
});

test('the camera stays out of every house beside the streets and the ways',() => {
  const {near,same,far} = scenery(false), houses = [...near,...same,...far].filter(o => o.piece.startsWith('House'));
  for (const {piece,at:[x,y]} of houses) {
    const close = [...reached.keys()].some(k => { const [a,b] = k.split(',').map(n => n*step); return Math.hypot(a-x,b-y) < 9.5; });
    if (close) assert.ok(barriers.some(b => b.ridge && Math.hypot(b.at[0]-x,b.at[1]-y) < .01),`${piece} at ${x-1040}, ${y-1866} has no barrier`);
  }
});

test('on phones the shutters are whole boards, not single triangles',() => {
  const file = readFileSync(new URL('../docs/demos/floor-024/sunken_low.glb',import.meta.url)), from = 20+file.readUInt32LE(12)+8;
  const doc = JSON.parse(file.subarray(20,from-8));
  const rows = (number, read, bytes) => { const a = doc.accessors[number], v = doc.bufferViews[a.bufferView], wide = v.byteStride ?? bytes; return Array.from({length:a.count},(_,i) => read(from+(v.byteOffset ?? 0)+(a.byteOffset ?? 0)+i*wide)); };
  for (const [name,most] of [['HouseA-far',3],['HouseB-far',4],['HouseC-far',4]]) {
    const node = doc.nodes.find(n => n.name === name), {attributes,indices} = doc.meshes[node.mesh].primitives[0], size = node.scale[0]/32767;
    const points = rows(attributes.POSITION,o => [0,2,4].map(k => file.readInt16LE(o+k)*size),6), index = rows(indices,o => file.readUInt16LE(o),2), root = new Map();
    const id = i => points[i].map(v => Math.round(v*1e3)).join(), find = k => { while (root.has(k) && root.get(k) !== k) k = root.get(k); return k; };
    for (let t=0;t<index.length;t+=3) { const [a,b,c] = [0,1,2].map(k => find(id(index[t+k]))); root.set(a,a); root.set(b,a); root.set(c,a); }
    const count = new Map(), corners = new Map();
    for (let t=0;t<index.length;t+=3) { const k = find(id(index[t])); count.set(k,(count.get(k) ?? 0)+1); corners.set(k,(corners.get(k) ?? new Set()).add(id(index[t])).add(id(index[t+1])).add(id(index[t+2]))); }
    const boards = [...count].filter(([k,n]) => n === 12 && corners.get(k).size === 8);
    assert.ok(boards.length >= most,`${name}: ${boards.length} whole boards`);
  }
});
