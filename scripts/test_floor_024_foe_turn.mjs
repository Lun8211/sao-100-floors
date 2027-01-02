import test from 'node:test';
import assert from 'node:assert/strict';
import { attacking, createFoeTurn, halfWidth, turning, yawTo } from '../docs/demos/floor-024/foe-turn.js';
import { createActions } from '../docs/demos/floor-024/actions.js';

const dt = 1/60, hero = {x:0,z:0}, wrap = a => Math.atan2(Math.sin(a),Math.cos(a));
const portrait = halfWidth(55,390/844);
// The camera of the floor: 5.8 m behind him. Yaw 0 looks along -x.
const eye = yaw => ({x:5.8*Math.cos(yaw),z:-5.8*Math.sin(yaw)});
const at = (angle, far = 3) => ({x:-far*Math.cos(angle),z:far*Math.sin(angle)});
const foe = (angle, more = {}) => ({kind:'wolf',fighting:true,state:'warning',...at(angle),...more});
function play(foes, seconds, {yaw = 0, half = portrait, ...more} = {}, turn = createFoeTurn(), each = () => {}) {
  let most = 0;
  for (let i = 0; i < seconds*60; i++) {
    const by = turn.step(dt,{yaw,eye:eye(yaw),hero,foes,half,...more});
    most = Math.max(most,Math.abs(by)/dt);
    yaw += by;
    yaw += each(i) ?? 0;
  }
  return {yaw,most,turn};
}

test('the angles: the camera angle that looks at a point, and half the width of the picture', () => {
  assert.ok(Math.abs(wrap(yawTo(hero,at(.7))-.7)) < 1e-9);
  assert.ok(portrait < halfWidth(55,844/390));
});

test('who attacks: winding up, striking, or a chief with a cue; never the partner of the duel', () => {
  assert.deepEqual([{state:'warning'},{state:'attack'},{state:'ready',cue:'raise'},{state:'recover'},{state:'warning',kind:'rival'}].map(f => attacking({fighting:true,...f})),[true,true,true,false,false]);
  assert.equal(attacking({fighting:false,state:'warning'}),false);
});

test('an attacker outside the picture is brought back in, slowly and both ways round', () => {
  for (const angle of [Math.PI/2,-Math.PI/2,2.2]) {
    const {yaw,most} = play([foe(angle)],4);
    assert.ok(Math.abs(wrap(yawTo(eye(yaw),at(angle))-yaw)) < portrait*.6,`${angle} ${yaw}`);
    assert.ok(Math.sign(yaw) === Math.sign(angle) && most <= turning.speed+1e-9,`${most}`);
  }
});

test('nothing turns while an attacker can be seen, while nobody attacks, with the setting off', () => {
  assert.equal(play([foe(0)],2).yaw,0);
  assert.equal(play([foe(0),foe(Math.PI/2)],2).yaw,0);
  assert.equal(play([foe(Math.PI/2,{state:'ready'})],2).yaw,0);
  assert.equal(play([foe(Math.PI/2)],2,{on:false}).yaw,0);
  assert.equal(play([],2).yaw,0);
});

test('the drag of the player always wins, also under a finger at rest, and for a while after', () => {
  const turn = createFoeTurn(), foes = [foe(Math.PI/2)];
  let {yaw} = play(foes,.5,{},turn);
  assert.ok(yaw > 0);
  // Twenty steps of dragging the other way: every step is his alone.
  const from = yaw;
  ({yaw} = play(foes,20/60,{yaw,holding:true},turn,() => -.02));
  assert.ok(yaw <= from-.02*20+turning.speed*dt+1e-9,`${yaw} ${from}`);
  const held = yaw;
  ({yaw} = play(foes,3,{yaw,holding:true},turn));
  assert.equal(yaw,held);
  ({yaw} = play(foes,turning.wait-.1,{yaw},turn));
  assert.equal(yaw,held);
  ({yaw} = play(foes,2,{yaw},turn));
  assert.ok(yaw > held);
});

test('his way is never bent: nothing turns while he walks, and at once again when he stops', () => {
  const turn = createFoeTurn(), foes = [foe(Math.PI/2)];
  let {yaw} = play(foes,.5,{},turn);
  assert.notEqual(yaw,0);
  const before = yaw;
  ({yaw} = play(foes,3,{yaw,walking:true},turn));
  assert.equal(yaw,before);
  ({yaw} = play(foes,.5,{yaw},turn));
  assert.notEqual(yaw,before);
});

test('a turn that has begun ends when he is well inside, or gone', () => {
  const one = foe(Math.PI/2), turn = createFoeTurn();
  let {yaw} = play([one],.5,{},turn);
  one.state = 'recover';
  const before = yaw;
  ({yaw} = play([one],.5,{yaw},turn));
  assert.ok(yaw > before);
  one.fighting = false;
  ({yaw} = play([one],1,{yaw},turn));
  const rest = yaw;
  assert.equal(turn.foe,null);
  assert.equal(play([one],1,{yaw},turn).yaw,rest);
});

test('the actions: a turn of the game changes the angle, a resting finger is known even while a panel is open', () => {
  let paused = false;
  const actions = createActions({},() => paused);
  actions.turn(.25);
  assert.equal(actions.yaw,.25);
  assert.equal(actions.dispatch({id:'camera.look',hold:true}),'accepted');
  assert.equal(actions.holding,true);
  paused = true;
  actions.dispatch({id:'camera.look',hold:false});
  assert.deepEqual([actions.holding,actions.yaw],[false,.25]);
});
