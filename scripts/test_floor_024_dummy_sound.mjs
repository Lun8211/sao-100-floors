import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');

// On iOS a context only starts in touchend or click, so every tap also sends audio.unlock (hud.js), which main.js
// lets through to sound.enable() although no action handles it.
test('a phone tap (touchend) unlocks the audio, and music and blows get a running line', async () => {
  const hud = read('docs/demos/floor-024/hud.js'), main = read('docs/demos/floor-024/main.js');
  assert.match(hud,/unlockOnTap\(\(\) => send\(\{id:'audio\.unlock'\}\)\)/);
  assert.match(main,/if \(result === 'unsupported' && event\.id !== 'audio\.unlock'\) return;\s*if \(event\.id !== 'sound\.toggle'\) sound\.enable\(\);/);
  const made = [];
  globalThis.document = {hidden:false,addEventListener() {}};
  globalThis.addEventListener = () => {};
  Object.defineProperty(globalThis,'navigator',{value:{audioSession:{type:'auto'}},configurable:true});
  const node = () => ({connect:n => n ?? node(),gain:{value:1},frequency:{value:0},Q:{value:0},start() {},buffer:null,type:''});
  globalThis.window = globalThis;
  globalThis.AudioContext = class {
    constructor() { this.state = 'suspended'; this.sampleRate = 8000; this.destination = node(); made.push(this); }
    createGain() { return node(); } createBiquadFilter() { return node(); } createBufferSource() { return node(); }
    createBuffer(c,n) { return {getChannelData:() => new Float32Array(n)}; }
    resume() { this.state = 'running'; return Promise.resolve(); }
  };
  const { harborSound } = await import('../docs/demos/floor-024/audio.js');
  const sound = harborSound({x:0});
  assert.equal(sound.line,null);
  sound.enable();
  assert.equal(made.length,1);
  assert.equal(sound.line?.state,'running');
  assert.equal(navigator.audioSession.type,'playback');
});

test('the town picks a town score, the festive piece in the year-end winter, and its files exist', async () => {
  const { createChoice, trackOf } = await import('../docs/demos/floor-024/music.js');
  const choose = createChoice(), kind = choose({fighting:false,inTown:true,zone:'panareze'},.1);
  assert.equal(kind,'town');
  assert.equal(trackOf(kind,12,false),'town-day');
  assert.equal(trackOf(kind,21,false),'town-night');
  assert.equal(trackOf(kind,21,true),'xmas-festive');
  for (const id of ['town-day','town-night','xmas-festive']) assert.equal(JSON.parse(read('docs/demos/floor-024/music/'+id+'.json')).id,id);
});
