import test from 'node:test';
import assert from 'node:assert/strict';
import { RULE, markStrength, placeMark, wayText, createGoalMark } from '../goal-marker.js';

const size = {w:844,h:390}, box = {w:117,h:24};
const overlaps = (a, b) => a.x < b.x+b.w && a.x+box.w > b.x && a.y < b.y+b.h && a.y+box.h > b.y;

test('the mark is whole far off, gone at the goal, and gone while quiet', () => {
  assert.equal(markStrength(400),1);
  assert.equal(markStrength(RULE.gone),0);
  const half = markStrength((RULE.gone+RULE.whole)/2);
  assert.ok(half > .4 && half < .6);
  assert.equal(markStrength(400,true),0);
  assert.equal(markStrength(NaN),0);
});

test('distances read in metres, then in kilometres', () => {
  assert.equal(wayText(429.6),'430 m');
  assert.equal(wayText(1240),'1.2 km');
});

test('a goal in the picture has the mark centred just above it', () => {
  const at = placeMark({x:0,y:0,behind:false},size,box);
  assert.equal(at.side,'');
  assert.equal(at.x+box.w/2,size.w/2);
  assert.equal(at.y+box.h+RULE.above,size.h/2);
});

test('a goal out of the picture waits at the edge on the side to turn to, also behind the camera', () => {
  assert.equal(placeMark({x:3,y:0,behind:false},size,box).side,'right');
  assert.equal(placeMark({x:-3,y:0,behind:false},size,box).side,'left');
  // A point behind the camera is projected mirrored.
  assert.equal(placeMark({x:.4,y:0,behind:true},size,box).side,'left');
  assert.equal(placeMark({x:-.4,y:0,behind:true},size,box).side,'right');
  const at = placeMark({x:3,y:0,behind:false},size,box);
  assert.equal(at.x+box.w,size.w-RULE.edge);
});

test('it never covers what it was told to avoid, wherever the goal is', () => {
  const avoid = [{x:0,y:100,w:160,h:90},{x:640,y:60,w:204,h:110},{x:390,y:180,w:64,h:200},{x:20,y:250,w:120,h:120}];
  for (const behind of [false,true]) for (let x = -2; x <= 2; x += .05) for (let y = -1; y <= 1; y += .1) {
    const at = placeMark({x,y,behind},size,box,avoid);
    if (!at) continue;
    assert.ok(!avoid.some(r => overlaps(at,r)));
    assert.ok(at.x >= 0 && at.y >= 0 && at.x+box.w <= size.w && at.y+box.h <= size.h);
  }
});

test('a goal behind a panel has the mark right under the panel, pointing up, unless that is far from it', () => {
  const tall = {w:390,h:844}, panel = {x:10,y:140,w:208,h:226}, hero = {x:160,y:470,w:70,h:300};
  const at = placeMark({x:0,y:.2,behind:false},tall,box,[panel,hero]);
  assert.deepEqual(at,{x:tall.w/2-box.w/2,y:panel.y+panel.h+RULE.gap,side:'up'});
  assert.equal(placeMark({x:0,y:.2,behind:false},tall,box,[{x:0,y:0,w:390,h:700}]),null);
});

test('with no free place there is no mark', () => {
  assert.equal(placeMark({x:3,y:0,behind:false},size,box,[{x:0,y:0,w:844,h:390}]),null);
});

test('on the page: comes gently, goes at once for a panel, and is taken away', () => {
  const made = [], node = () => { const n = {style:{},dataset:{},children:[],hidden:false,offsetWidth:117,offsetHeight:24,append(...c) { n.children.push(...c); },setAttribute() {},remove() { n.removed = true; }}; made.push(n); return n; };
  const body = node(), doc = {createElement:node,body,head:body};
  let asked = 0;
  const mark = createGoalMark({doc,avoid:() => { asked++; return []; },view:() => size}), goal = {x:0,y:0,behind:false,distance:120,name:'紅色浮標'};
  mark.update(goal,.05);
  assert.ok(mark.strength > 0 && mark.strength < .5 && !mark.node.hidden);
  for (let i = 0; i < 40; i++) mark.update(goal,.05);
  assert.equal(mark.strength,1);
  assert.ok(asked <= 10,'boxes are read a few times a second, not every frame');
  mark.update(goal,.05,{quiet:true});
  assert.ok(mark.strength === 0 && mark.node.hidden);
  mark.update(null,.05);
  mark.dispose();
  assert.ok(mark.node.removed);
});
