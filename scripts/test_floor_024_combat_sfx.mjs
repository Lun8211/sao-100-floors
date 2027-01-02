// node --test scripts/test_floor_024_combat_sfx.mjs
// The recorded combat sounds (SoundForge takes): files, descriptions, the picking of takes and where the fight plays them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { takes } from '../docs/demos/floor-024/combat-sfx-data.js';
import { bankOf, material, play } from '../docs/demos/floor-024/combat-sfx.js';
import { createStrikeSound } from '../docs/demos/floor-024/strike-sound.js';

const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
const groups = ['hits','boss','skills'].map(g => JSON.parse(read('floors/floor-024/sfx/soundforge/'+g+'.json')));

// A context that only notes the takes started on it; every take of every sound is already in its bank.
function fakeLine() {
  const played = [], ctx = {currentTime:2,destination:{},state:'running',
    createGain:() => ({gain:{value:1},connect(n) { return n; }}),
    createBufferSource() { const s = {playbackRate:{value:1},connect(n) { return n; },start(t) { s.at = t; played.push(s); }}; return s; }};
  const bank = bankOf(ctx,null);
  for (const [id,{n}] of Object.entries(takes)) bank.buffers[id] = Array.from({length:n},(_,i) => ({id,take:i+1}));
  return {ctx,played,ids:() => played.map(s => s.buffer.id)};
}

test('every sound has its takes on disk, small enough for a phone, and is described for SoundForge', () => {
  const described = Object.assign({},...groups.map(g => g.sounds));
  assert.deepEqual(Object.keys(takes).sort(),Object.keys(described).sort());
  for (const [id,{n,gain,spread}] of Object.entries(takes)) {
    assert.equal(n,described[id].takes.length,id);
    assert.ok(n >= 1 && n <= 4 && gain > 0 && gain <= 1 && spread > 0 && spread <= .1,id);
    for (let i = 1; i <= n; i++) {
      const size = statSync(new URL('../docs/demos/floor-024/sfx/combat/'+id+'-'+i+'.mp3',import.meta.url)).size;
      assert.ok(size > 2000 && size <= 200*1024,id+'-'+i);
    }
    // Only the procedural tools: no foley fetcher, vault or outside stems.
    for (const layer of described[id].layers) assert.ok(['weapon','foley','impact'].includes(layer.tool),id);
  }
});

test('a sound picks another take each time, with its own small change of pitch and loudness', () => {
  const {ctx,played} = fakeLine();
  for (let i = 0; i < 30; i++) play(ctx,'hit-fur',{rate:1.2});
  assert.ok(played.slice(1).every((s,i) => s.buffer !== played[i].buffer),'never the same take twice in a row');
  const rates = played.map(s => s.playbackRate.value);
  assert.ok(rates.every(r => Math.abs(r/1.2-1) <= takes['hit-fur'].spread+1e-9));
  assert.ok(new Set(rates).size > 1);
  assert.ok(played.every(s => s.at === ctx.currentTime));
  assert.equal(play(ctx,'no-such-sound'),null);
  // Before its takes are decoded a sound is silent.
  assert.equal(play({currentTime:0,destination:{}},'hit-fur'),null);
});

test('a blade sounds by what it lands on; the guardian sounds by itself', () => {
  assert.equal(material('wolf'),'fur');
  assert.equal(material('crab'),'chitin');
  assert.equal(material('guard'),'armor');
  assert.equal(material('perch'),'wet');
  assert.equal(material('goblin'),'flesh');
  assert.equal(material(null),'wood');
  assert.equal(material('guardian'),null);
  const line = fakeLine(), sound = createStrikeSound(() => line.ctx);
  sound.hit(false,'wolf');
  sound.hit(true,'crab',true);
  sound.hit(false,null);
  sound.hit(true,'guardian');
  assert.deepEqual(line.ids(),['hit-fur','hit-chitin-heavy','crit','hit-wood']);
});

test('swings by hero, thrusts, parries, guards, hurts, misses and bursts each have their own sound', () => {
  const line = fakeLine(), sound = createStrikeSound(() => line.ctx);
  sound.swing('kirito',false); sound.swing('asuna',true); sound.swing('yuuki',false,true);
  sound.parry(); sound.block(); sound.hurt(); sound.whiff('kirito');
  sound.charge('yuuki'); sound.shout('asuna'); sound.boom();
  assert.deepEqual(line.ids(),['swing-kirito','swing-asuna-heavy','thrust','parry','block','hurt','whiff','skill-charge','burst-cut','burst-finish']);
  assert.ok(takes.whiff.gain < takes['swing-kirito'].gain+.01,'a miss is no louder than a swing');
  const off = createStrikeSound(() => null);
  off.hit(true,'wolf'); off.swing('kirito'); off.boom();
});

test('fight.js plays them where they happen, and main.js the fall of a monster', () => {
  const fight = read('docs/demos/floor-024/fight.js'), main = read('docs/demos/floor-024/main.js');
  assert.match(fight,/sound\.hit\(heavy,foes\.targets\.includes\(target\) \? target\.kind : null,crit\)/);
  assert.match(fight,/if \(kind === 'parry'\) sound\.parry\(\); else sound\.block\(\);/);
  assert.match(fight,/sound\.hurt\(\);\s*feel\.emit\('hurt'\);/);
  assert.match(fight,/sound\.swing\(spec\.id,each\(heavy,i\),each\(thrust,i\)\)/);
  assert.match(fight,/if \(raw\.name && raw\.windup >= 12\) sound\.charge\(spec\.id\);/);
  assert.match(fight,/sound\.shout\(spec\.id\)/);
  assert.match(main,/fell:\(\) => sound\.line && playCombat\(sound\.line,'kill'\)/);
  assert.doesNotMatch(read('docs/demos/floor-024/strike-sound.js'),/createOscillator/);
});
