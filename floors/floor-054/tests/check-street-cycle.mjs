// MIT · ai_assisted: true · human_reviewed: false
import test from 'node:test';
import assert from 'node:assert/strict';
import {streetCycle,dryingTime} from '../../../docs/demos/floor-054/street-cycle.js';
import {forecast} from '../../../docs/demos/floor-054/weather.js';
import {sunState} from '../../../docs/shared/sky/sky-core.js';

function clock(hour,minute,kind='clear',season='spring',source='schedule'){
  const ms=Date.UTC(2026,2,20,hour-9,minute);
  const snapshot=Object.freeze({floor:54,ms,weather:Object.freeze({kind,source}),season});
  return Object.freeze(forecast(ms,{almanac:{now:()=>snapshot}}));
}
test('S04 gives different morning and evening directions without turning noon rain into sunset',()=>{
  const sample=streetCycle();
  const get=(...args)=>sample(clock(...args),'auto',true);
  const dawn=get(6,0),day=get(10,0),shower=get(12,0,'rain'),dusk=get(17,55),night=get(22,0);
  assert.ok(dawn.dusk>0 && dusk.dusk>0 && dawn.dir[0]*dusk.dir[0]<0);
  assert.deepEqual(dusk.dir,sunState(clock(17,55).ms+30000).dir);
  assert.equal(day.active,false);
  assert.equal(shower.wet,1);
  assert.equal(shower.dusk,0);
  assert.equal(dusk.wet,0);
  assert.equal(night.night,1);
  assert.equal(night.dusk,0);
});
test('One session dries over 12 tower minutes even in a shop, clock rewind and reload clear history',()=>{
  const sample=streetCycle();
  const get=(m,r='clear',town=true)=>sample(clock(12,m,r),'auto',town);
  assert.equal(dryingTime,720000);
  assert.equal(get(0,'rain').wet,1);
  assert.equal(get(1,'rain',false).active,false);
  assert.equal(get(2,'clear',false).wet,0);
  assert.equal(get(7).wet,.5);
  assert.equal(streetCycle()(clock(12,7),'auto',true).wet,0);
  assert.ok(get(12).wet>0);
  assert.equal(get(13).active,false);
  assert.equal(get(14,'rain').wet,1);
  assert.equal(get(12).wet,0);
});
test('S45 wet schedule, dry thunder, winter snow and forced views stay distinct',()=>{
  const sample=streetCycle();
  const auto=(...args)=>sample(clock(...args),'auto',true);
  assert.equal(auto(10,0,'storm','spring','story').wet,0);
  assert.equal(auto(10,1,'storm','plum').wet,1);
  assert.equal(auto(10,2,'rain','winter').wet,0);
  assert.equal(auto(10,3,'snow','winter').rain,false);
  const c=clock(10,4);
  for(const [mode,wet,dusk] of [['A',0,0],['B',0,1],['C',1,1],['auto',0,0]]){
    const s=sample(c,mode,true);
    assert.equal(s.wet,wet);
    assert.equal(s.dusk,dusk);
    assert.equal(sample(c,mode,false).active,false);
  }
});
