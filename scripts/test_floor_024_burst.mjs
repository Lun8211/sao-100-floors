import assert from 'node:assert/strict';
import test from 'node:test';
import { heroes } from '../docs/demos/floor-024/combat-data.js';
import { yuukiSkills } from '../docs/demos/floor-024/moves-yuuki.js';
import { createCinema, createShown, cinema, peace, pickTurn, softFinal, turns } from '../docs/demos/floor-024/burst-cinema.js';
import { createMastery } from '../docs/demos/floor-024/mastery.js';
import { createLoadout } from '../docs/demos/floor-024/loadout.js';

const memory = (start = {}) => { const d = new Map(Object.entries(start)); return {getItem:k => d.get(k) ?? null,setItem:(k,v) => d.set(k,v)}; };

test('Kirito starts with Howling Octave as burst; Horizontal Square is a main skill he still knows', () => {
  const kit = heroes.kirito.skills.slice(0,4);
  assert.equal(kit[3].id,'howling_octave');
  assert.equal(kit[3].slot,'burst');
  const square = heroes.kirito.skills.find(s => s.id === 'horizontal_square');
  assert.equal(square.slot,'main');
  assert.ok(!square.fixed && square.recover <= 15);
  const total = square.damage.reduce((a,b) => a+b);
  assert.ok(total < kit[3].damage.reduce((a,b) => a+b)/2,'well under a burst');
  const mastery = createMastery({heroes,store:() => memory()});
  assert.equal(mastery.has('kirito','horizontal_square'),true);
  assert.equal(mastery.has('kirito','howling_octave'),true);
  assert.equal(heroes.asuna.skills[3].id,'star_splash');
});
test('an old loadout with Horizontal Square as burst falls back to the new burst', () => {
  const store = memory({'floor-024:loadout':JSON.stringify({version:1,kirito:{burst:'horizontal_square',main:'vertical_arc'}})});
  const loadout = createLoadout(() => store);
  assert.equal(loadout.kit('kirito')[3].id,'howling_octave');
});
test('the cut-in holds the burst, names it, then gives it back; the blows flash and the last the most', () => {
  const c = createCinema(), skill = heroes.kirito.skills[3];
  c.start(skill,'#5ab8ff');
  assert.equal(c.cutting,true);
  const v = c.view();
  assert.deepEqual([v.phase,v.name,v.reading],['cut','咆哮八度','ハウリング・オクターブ']);
  let got = null, n = 0;
  while (!got) { got = c.step(); n++; }
  assert.equal(got,skill);
  assert.equal(n,cinema.length);
  assert.ok(n/60 >= 1 && n/60 <= 1.4);
  assert.equal(c.view().phase,'burst');
  c.hit(false);
  assert.ok(c.view().flash > 0 && !c.view().last);
  c.hit(true);
  assert.equal(c.view().last,true);
  for (let i = 0; i < cinema.final; i++) c.step();
  assert.equal(c.view(),null);
  assert.equal(c.stop(9),Math.round(9*cinema.stop));
});
test('with reduced motion the cut-in is short and nothing flashes or stops longer', () => {
  const c = createCinema({calm:true});
  c.start(heroes.asuna.skills[3],'#ffc8da');
  let n = 0;
  while (!c.step()) n++;
  assert.equal(n+1,cinema.calm);
  c.hit(true);
  assert.equal(c.view().flash,0);
  assert.equal(c.stop(9),9);
});

test('the seven signed skills end a burst on a short, faint flash; other bursts keep the big one; calm never flashes', () => {
  const soft = softFinal.length/60, kirito = heroes.kirito.skills, asuna = heroes.asuna.skills;
  assert.ok(softFinal.peak <= .35 && soft <= .1);
  const last = (skill, calm = false) => {
    const c = createCinema({calm});
    c.start(skill,'#fff');
    while (!c.step());
    c.hit(true);
    const v = c.view();
    let n = 0;
    while (c.view()) { c.step(); n++; }
    return {strength:v.flash*v.peak,n};
  };
  for (const skill of [kirito.find(s => s.id === 'howling_octave'),...asuna.filter(s => s.id === 'star_splash'),yuukiSkills.find(s => s.id === 'mothers_rosario')]) {
    assert.ok(skill);
    const {strength,n} = last(skill);
    assert.ok(strength <= .35 && n <= softFinal.length,`${skill.id} ${strength} ${n}`);
    assert.equal(last(skill,true).strength,0,`${skill.id} calm`);
  }
  const other = asuna.find(s => s.slot === 'burst' && s.id !== 'star_splash');
  assert.ok(other);
  assert.deepEqual(last(other),{strength:1,n:cinema.final});
});
test('the burst overlay stacks over the canvas but under the HUD, in the layer of the skill tint', async () => {
  const { readFileSync } = await import('node:fs');
  const dir = new URL('../docs/demos/floor-024/',import.meta.url);
  const z = (src,re) => Number(src.match(re)?.[1]);
  const overlay = readFileSync(new URL('burst-overlay.js',dir),'utf8'), tint = readFileSync(new URL('skill-fx.js',dir),'utf8');
  const html = readFileSync(new URL('index.html',dir),'utf8');
  const burst = z(overlay,/zIndex:(\d+)/), skill = z(tint,/#?pointer-events:none;z-index:(\d+)/);
  const hud = Math.min(...[...html.matchAll(/(?:header|#minimap|#combat)[^{]*\{[^}]*z-index:(\d+)/g)].map(m => Number(m[1])));
  assert.ok(Number.isFinite(burst) && Number.isFinite(hud));
  assert.equal(burst,skill,'same layer as the skill tint');
  assert.ok(burst < hud,`burst z-index ${burst} under the HUD ${hud}`);
  assert.match(readFileSync(new URL('../../shared/burst/burst-overlay.js',dir),'utf8'),/pointer-events:none;z-index/);
  assert.match(overlay,/foot:true/);
  assert.match(overlay,/hide:'body>:not\(canvas\):not\(#burst-cinema\)'/);
  assert.match(overlay,/doc\.body\.prepend\(root\)/,'first in the body, so later HUD pieces paint over it');
});
test('each hero has one cut-in in a fight; the fight is over after four seconds without an enemy', () => {
  const shown = createShown(), wait = (n, fighting) => { for (let i = 0; i < n; i++) shown.step(fighting); };
  wait(1,true);
  assert.deepEqual([shown.first('kirito',true),shown.first('kirito',true),shown.first('asuna',true)],[true,false,true]);
  wait(peace-1,false);
  assert.equal(shown.first('kirito',false),false,'the fight is not over yet');
  wait(1,true);
  wait(peace,false);
  assert.equal(shown.first('kirito',false),false,'outside a fight only the very first one');
  assert.equal(shown.first('yuuki',false),true);
  wait(peace,false);
  assert.equal(shown.first('kirito',true),true,'a new fight');
  assert.equal(peace,240);
});
test('the camera of the cut-in takes the first side from which the face is free', () => {
  assert.equal(pickTurn(() => true),turns[0]);
  assert.equal(pickTurn(a => a < 0),turns[1]);
  assert.equal(pickTurn(() => false),turns[0]);
});
