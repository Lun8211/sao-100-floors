import test from 'node:test';
import assert from 'node:assert/strict';
import { createSolidGrid } from '../docs/demos/floor-024/solid-grid.js';
import { createHidden, createHiddenTwice, outside } from '../docs/demos/floor-024/hidden-houses.js';

// One wall 40 m long and 10 m high along x at z = 0, as two triangles.
const wall = [-20,0,0, 20,0,0, 20,10,0, -20,0,0, 20,10,0, -20,10,0];
const mesh = {isMesh:true,material:{side:2},matrixWorld:{elements:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]},updateWorldMatrix() {},
  geometry:{attributes:{position:{count:wall.length/3,getX:i => wall[i*3],getY:i => wall[i*3+1],getZ:i => wall[i*3+2]}}}};
const {blocked, cast} = createSolidGrid([mesh]);
const box = (x,z,high = 4) => ({min:{x:x-2,y:0,z:z-2},max:{x:x+2,y:high,z:z+2}});

test('blocked 與 cast 對同一條線的答案一致', () => {
  let hits = 0;
  for (let i=0;i<400;i++) {
    const r = k => { const v = Math.sin(i*127.1+k*311.7)*43758.5453; return v-Math.floor(v); };
    const a = [60*r(1)-30,14*r(2),-1-30*r(3)], b = [60*r(4)-30,14*r(5),30*r(6)-10], d = b.map((v,k) => v-a[k]), n = Math.hypot(...d);
    const hit = cast(...a,...d.map(v => v/n),n) < n;
    assert.equal(blocked(...a,...b),hit,JSON.stringify([a,b]));
    hits += hit;
  }
  assert(hits > 50 && hits < 350);
});

test('只有整棟都在屋後的才不畫；還沒查到的先畫', () => {
  const boxes = [box(0,15),box(0,-15),box(60,15),box(0,15,30)];
  const slow = createHidden(blocked,boxes,{ms:-1});
  assert.deepEqual([...slow.update({x:0,y:2,z:-10})],[0,0,0,0]);
  const hidden = createHidden(blocked,boxes,{ms:1e9}), list = hidden.update({x:0,y:2,z:-10});
  // Behind the wall; in front of it; past its end; higher than it.
  assert.deepEqual([...list],[1,0,0,0]);
  assert.equal(hidden.update({x:.5,y:2,z:-10.5}),list);
  let turns = 0;
  while (!slow.done && turns++ < 1000) assert.equal(slow.update({x:0,y:2,z:-10})[1],0);
  assert.deepEqual([...slow.update({x:0,y:2,z:-10})],[1,0,0,0]);
});

test('從高處或離城很遠看，不藏任何東西', () => {
  const hidden = createHidden(blocked,[box(0,15)],{ms:1e9});
  assert.equal(hidden.update({x:0,y:20,z:-10}),null);
  assert.equal(hidden.update({x:0,y:2,z:-900}),null);
});

test('從湖上看也藏屋後的房子，格子較大，跑步時不必一直重算', () => {
  const hidden = createHidden(blocked,[box(0,15),box(60,15),box(0,-15)],{ms:1e9}), list = hidden.update({x:0,y:2,z:-300});
  assert.deepEqual([...list],[1,0,0]);
  assert.equal(hidden.update({x:7,y:2,z:-298}),list);
});

test('檢查點都在物件外面', () => {
  const b = box(0,0);
  for (const [x,y,z] of outside(b)) assert(x < b.min.x || x > b.max.x || y > b.max.y || z < b.min.z || z > b.max.z);
});

test('blocked 在一片高低不同的房子之間也與 cast 一致', () => {
  const r = (i,k) => { const v = Math.sin(i*127.1+k*311.7)*43758.5453; return v-Math.floor(v); }, spots = [];
  for (let i=0;i<60;i++) {
    const x = 160*r(i,1)-80, z = 160*r(i,2)-80, h = 2+12*r(i,3), a = 6.28*r(i,4), dx = 5*Math.cos(a), dz = 5*Math.sin(a);
    spots.push(x-dx,0,z-dz, x+dx,0,z+dz, x+dx,h,z+dz, x-dx,0,z-dz, x+dx,h,z+dz, x-dx,h,z-dz);
  }
  const many = {...mesh,geometry:{attributes:{position:{count:spots.length/3,getX:i => spots[i*3],getY:i => spots[i*3+1],getZ:i => spots[i*3+2]}}}}, grid = createSolidGrid([many]);
  let hits = 0;
  for (let i=0;i<4000;i++) {
    const p = k => [300*r(i+99,k)-150,15*r(i+99,k+1),300*r(i+99,k+2)-150], a = p(1), b = p(5), d = b.map((v,k) => v-a[k]), n = Math.hypot(...d);
    const hit = grid.cast(...a,...d.map(v => v/n),n) < n;
    assert.equal(grid.blocked(...a,...b),hit,JSON.stringify([a,b]));
    hits += hit;
  }
  assert(hits > 500 && hits < 3500,String(hits));
});

test('小格子再查一次：從鏡頭的高度看不到的，不因為高處看得到就畫', () => {
  // Seen from 6 m up, over the wall, but not from 4 m.
  const boxes = [box(0,15),{min:{x:-2,y:10.5,z:8},max:{x:2,y:12.5,z:12}},box(0,-15)], eye = {x:0,y:3.5,z:-10}, all = {ms:1e9};
  assert.deepEqual([...createHidden(blocked,boxes,all).update(eye)],[1,0,0]);
  const twice = createHiddenTwice(blocked,boxes,all), list = twice.update(eye);
  assert.deepEqual([...list],[1,1,0]);
  assert.equal(twice.update({x:.1,y:3.5,z:-10}),list);
  assert.equal(twice.update({x:0,y:20,z:-10}),null);
});

test('城外的東西也能藏在屋後，但不把城的範圍變大', () => {
  const far = {...box(0,700),away:true}, hidden = createHidden(blocked,[box(0,15),far,box(0,-15)],{ms:1e9});
  assert.deepEqual([...hidden.update({x:0,y:2,z:-10})],[1,1,0]);
  assert(hidden.inTown);
  hidden.update({x:0,y:2,z:400});
  assert(!hidden.inTown);
});

test('快速轉身：前方的先查，從鏡頭看不到的馬上收起；離開原地就先畫回來，周圍查完再收', () => {
  // Forty things behind the camera and two ahead: one behind the wall, one in front of it. One look a frame.
  const boxes = [...Array.from({length:40},(_,i) => box(60+i,-60)),box(0,15),box(0,-6)], eye = {x:0,y:2,z:-10};
  const ahead = ({min}) => min.z > -20, run = way => { const h = createHidden(blocked,boxes,{ms:-1}); let n = 0; while (h.update(eye,null,way)[40] === 0) if (++n > 5000) break; return [h,n]; };
  const [quick,few] = run({ahead}), [,many] = run({});
  assert(few < 60 && many > 5*few,`${few} against ${many}`);
  for (let i=0;i<50 && !quick.ready;i++) quick.update(eye,null,{ahead});
  assert.deepEqual([...quick.update(eye,null,{ahead})].slice(40),[1,0]);
  assert.equal(quick.done,false);
  assert.equal(quick.update({...eye,x:.5},null,{ahead})[40],0);
  for (let i=0;i<20000 && !quick.done;i++) quick.update({...eye,x:.5},null,{ahead});
  assert.deepEqual([...quick.update({...eye,x:.5},null,{ahead})].slice(40),[1,0]);
});

test('先查前方與全部查完的結果相同，等一下的那幀不再查', () => {
  const boxes = [box(0,15),box(0,-15),box(60,15),box(10,15),box(0,15,30)], eye = {x:0,y:2,z:-10}, plain = createHiddenTwice(blocked,boxes,{ms:1e9}).update(eye);
  const slow = createHiddenTwice(blocked,boxes,{ms:-1});
  for (let i=0;i<50000 && !(slow.done && i > 5);i++) for (const [k,v] of slow.update(eye,({min}) => min.z > 0)?.entries() ?? []) assert(v <= plain[k]);
  assert.deepEqual([...slow.update(eye,({min}) => min.z > 0)],[...plain]);
  const h = createHidden(blocked,boxes,{ms:-1}), first = h.update(eye);
  assert.equal(h.update(eye,null,{wait:true}),first);
});
