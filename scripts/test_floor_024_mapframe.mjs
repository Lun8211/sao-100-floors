import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hold, nearView, nearest, openingView, placeOn, pointAt, rimMark, wholeView, zoomed } from '../docs/demos/floor-024/map-frame.js';
import { mapData } from '../docs/demos/floor-024/map-state.js';

const read = name => JSON.parse(readFileSync(new URL('../docs/demos/floor-024/world/'+name+'.json',import.meta.url),'utf8'));
const {places} = mapData(read('data'),read('shapes'));
// The map's box on a laptop, on an upright phone and on a phone on its side.
const boxes = {laptop:{width:865,height:683},upright:{width:334,height:388},side:{width:470,height:292}};
const start = [0,0], shed = [-430,2.5], isle = [400,700];
const within = ([u,v]) => u >= 0 && u <= 1 && v >= 0 && v <= 1;

test('the map opens on the player at a scale that shows houses, on every screen', () => {
  for (const [name,box] of Object.entries(boxes)) for (const goal of [null,shed,isle,[0,2378]]) {
    const view = openingView(start,goal,box);
    assert.ok(box.width/view.span >= .9,name+' '+box.width/view.span);
    assert.ok(within(placeOn(view,start,box)),name);
    // The whole town of 264 metres is in the picture.
    for (const corner of [[-130,0],[130,0],[0,115],[0,-115]]) assert.ok(within(placeOn(view,corner,box)),name+' '+corner);
  }
});

test('a laptop shows the first goal with the player; elsewhere a mark at the rim points to it', () => {
  assert.equal(rimMark(openingView(start,shed,boxes.laptop),shed,boxes.laptop),null);
  const box = boxes.upright, mark = rimMark(openingView(start,shed,box),shed,box);
  assert.ok(within([mark.u,mark.v]) && mark.u < .15);
  assert.ok(Math.abs(mark.angle+Math.PI/2) < .02,'it points west');
  assert.ok(mark.u*box.width >= 29.9);
});

test('the whole floor fits, with room for the names', () => {
  for (const [name,box] of Object.entries(boxes)) {
    const view = wholeView(places,box);
    for (const place of places) {
      const [u,v] = placeOn(view,place.center,box);
      assert.ok(u*box.width > 50 && (1-u)*box.width > 50 && v*box.height > 60 && (1-v)*box.height > 60,name+' '+place.id);
    }
  }
});

test('zooming keeps the point under the finger and stops at both ends', () => {
  const box = boxes.upright, whole = wholeView(places,box).span, view = nearView(start,box), before = pointAt(view,.7,.3,box);
  const closer = zoomed(view,1.6,.7,.3,box,whole), after = pointAt(closer,.7,.3,box);
  assert.ok(Math.hypot(before[0]-after[0],before[1]-after[1]) < 1e-6 && closer.span < view.span);
  let far = view, near = view, steps = 0;
  while (far.span < whole) { far = zoomed(far,1/1.6,.5,.5,box,whole); steps++; }
  assert.ok(steps <= 7,'from the player to the whole floor in '+steps+' taps');
  for (let i=0;i<20;i++) { far = zoomed(far,.5,.5,.5,box,whole); near = zoomed(near,2,.5,.5,box,whole); }
  assert.equal(near.span,nearest);
  assert.ok(far.span <= whole*1.25+1e-6);
  assert.deepEqual(hold({x:9e9,y:-9e9,span:500},whole),{x:3850,y:-3850,span:500});
});
