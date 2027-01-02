import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lampLight, skyLift } from '../docs/demos/floor-024/dawn.js';

const up = el => Math.sin(el*Math.PI/180);
// The sun at the hour, in the first days of January at the latitude of the sky.
const winter = [[5,-25.1],[5.5,-19.1],[6,-13.2],[6.5,-7.4],[7,-1.9],[7.5,3.2],[8,8.3],[10.5,27.9]];

test('the lamps burn until the sun is up in winter, and are out by eight', () => {
  for (const [h,el] of winter.slice(0,5)) assert.ok(lampLight(h,up(el)) > .95,'dark at '+h);
  const half = lampLight(7.5,up(3.2));
  assert.ok(half > .05 && half < .6);
  for (const [h,el] of winter.slice(6)) assert.equal(lampLight(h,up(el)),0);
});

test('a summer morning keeps the old hours: the sun is long up when the lamps go out', () => {
  assert.equal(lampLight(5,up(6)),1);
  assert.equal(lampLight(6.4,up(22)),0);
  assert.ok(Math.abs(lampLight(5.8,up(15))-.5) < .01);
});

test('a winter evening lights its lamps when the sun goes down, not half an hour later', () => {
  const dusk = [[15,17.4],[16,9.4],[16.5,4.4],[17,-.6],[17.5,-6.1],[18,-11.9],[18.5,-17.7]];
  for (const [h,el] of dusk.slice(0,2)) assert.equal(lampLight(h,up(el)),0,'day at '+h);
  assert.ok(lampLight(16.5,up(4.4)) < .1);
  for (const [h,el] of dusk.slice(3)) assert.ok(lampLight(h,up(el)) > .95,'dark at '+h);
  assert.ok(skyLift(17,up(-.6)) > 2.4 && skyLift(17.5,up(-6.1)) > 1.8 && skyLift(18,up(-11.9)) === 1);
  // The hour and the sun move together: no jump on the way into the night.
  let last = null;
  for (let h = 15; h < 19; h += .01) {
    const el = 17.4-(h-15)*10, now = [lampLight(h,up(el)),skyLift(h,up(el))];
    if (last) now.forEach((v,i) => assert.ok(Math.abs(v-last[i]) < .04,h+' '+v+' '+last[i]));
    last = now;
  }
});

test('a summer evening and the night are the ones that were approved', () => {
  for (const h of [0,2,4.9,18.6,21,23.9]) { assert.equal(lampLight(h,up(-60)),1); assert.equal(skyLift(h,up(-60)),1); }
  const summer = [[12,77],[15,48],[16,36],[17,24],[17.2,21],[17.9,13],[18.3,8],[18.6,4.8]], clock = h => { const t = Math.min(1,Math.max(0,(h-17.2)/1.4)); return t*t*(3-2*t); };
  for (const [h,el] of summer) { assert.ok(Math.abs(lampLight(h,up(el))-clock(h)) < 1e-9); assert.ok(skyLift(h,up(el)) < 1.02,h+' '+skyLift(h,up(el))); }
});

test('the sky lights the streets most while the sun is at the horizon, without a jump', () => {
  assert.equal(skyLift(5.5,up(-19)),1);
  assert.equal(skyLift(10,up(25)),1);
  assert.ok(skyLift(6.5,up(-7.4)) > 1.6 && skyLift(7,up(-1.9)) > 2.4 && skyLift(7.5,up(3.2)) > 2.4);
  for (let el = -25; el < 25; el += .1) assert.ok(Math.abs(skyLift(7,up(el+.1))-skyLift(7,up(el))) < .03);
});

test('main.js lights lamps, people and the plaza by the same rule', () => {
  const main = readFileSync(new URL('../docs/demos/floor-024/main.js',import.meta.url),'utf8');
  assert.match(main,/const evening = lampLight\(hours,sky\.lighting\.sunDir\.y\)/);
  assert.match(main,/hemi\.intensity \*= skyLift\(/);
  assert.match(main,/glow\.intensity = Math\.max\(clock\.time\.hours >= 18 \? 7 : 7\*lampLight\(/);
});
