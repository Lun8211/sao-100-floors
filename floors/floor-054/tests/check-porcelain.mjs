// ai_assisted: true · human_reviewed: false · MIT
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {soundtrack} from '../../../docs/demos/floor-054/sound.js';
test('錢幣與瓷碗都走原音量控制，取消只停止碗聲，靜音不新增聲音',async t=>{
  const voices=[],target={};
  class Node {
    connect(to){this.to=to}
    disconnect(){this.to=null}
  }
  class Gain extends Node {
    gain={setTargetAtTime(t){this.value=t},setValueAtTime(){},exponentialRampToValueAtTime(){}};
  }
  class Oscillator extends Node {
    frequency={};
    start(){voices.push(this)}
    stop(end){this.stopAt=end}
  }
  class AudioContext {
    destination=target;
    currentTime=40;
    createOscillator(){return new Oscillator}
    createGain(){return new Gain}
    close(){}
  }
  Object.assign(globalThis,{window:{AudioContext},AudioContext,location:new URL('http://localhost/?sfx=local')});
  const audio=await soundtrack();audio.play('change');audio.play('porcelain');assert.equal(voices.length,0);
  audio.unlock();audio.play('change');const coins=voices.length;
  assert.ok(coins>0);audio.play('porcelain');const sounding=voices.length;assert.ok(sounding>coins);
  const bus=voices[0].to.to;
  assert.equal(bus.to,target);assert.equal(bus.gain.value,.46);
  for(const v of voices){assert.equal(v.to.to,bus);assert.ok(v.stopAt>40&&v.stopAt<40.5)}
  audio.stopPorcelain();
  for(const [i,v] of voices.entries())assert.equal(v.stopAt===undefined,i>=coins);
  audio.toggle();assert.equal(bus.gain.value,0);audio.play('change');audio.play('porcelain');
  assert.equal(voices.length,sounding);audio.toggle();audio.play('porcelain');assert.ok(voices.length>sounding);
  for(const v of voices)v.onended();
  audio.close();
});
