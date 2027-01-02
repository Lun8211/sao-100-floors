import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { investigation } from '../docs/demos/floor-024/quest.js';
import { talkStory } from '../docs/demos/floor-024/story-talk.js';
import { flags, setFlag } from '../docs/demos/floor-024/flags.js';
import { keys } from '../docs/demos/floor-024/store.js';

const world = {climate:{wind:{speed_m_s_range:[1,9]},weather_cycle:[{state:'clear',probability:1}]},ferry:{interval_game_minutes:30,suspend_weather:['lake_fog'],suspend_at_wind_m_s:8}};
const player = {x:0,y:0,z:0}, there = {center:[400,700]};
const begin = () => { const held = new Map(); return investigation(player,world,{name:'決鬥小島',spots:{table:there,recorder:there}},{ms:0},() => true,() => {},{getItem:k => held.get(k) ?? null,setItem:(k,v) => held.set(k,v)}); };

test('the first goal says what to do and where, and shrinks with what is done', () => {
  const quest = begin();
  assert.equal(quest.view().objective,'到晨曦漁港翻看條紋棚下的航簿');
  assert.equal(quest.goal().name,'條紋棚');
  Object.assign(player,{x:-430,z:-.5});
  quest.update();
  quest.inspect();
  assert.equal(quest.view().objective,'在晨曦漁港拉近南岸的紅色浮標');
  assert.equal(quest.goal().name,'紅色浮標');
  for (const line of ['到晨曦漁港翻看條紋棚下的航簿',quest.view().objective]) assert.ok(line.length <= 15,line);
});

test('after the route map every step to the end says what to do and has its place', () => {
  const held = new Map(), store = {getItem:k => held.get(k) ?? null,setItem:(k,v) => held.set(k,v)};
  const at = {x:0,y:0,z:0};
  store.setItem(keys.bells,JSON.stringify({version:1,found:['logbook','buoy']}));
  const later = talkStory({player:at,store,stone:() => false,idle:() => false,ride() {}},investigation(at,world,{name:'決鬥小島',spots:{table:there,recorder:there}},{ms:0},() => true,() => {},store));
  assert.equal(later.goal().name,'禾恩');
  later.grantRoute();
  const steps = [['控制台',0,-2378.6],['撞鐘背甲',0,-2990],['上行階梯',0,-3022],['澄',-425.6,-2.2]];
  const next = [() => setFlag(store,flags.channelOpen),() => setFlag(store,flags.bellbackDefeated),() => later.story.mark('stairs'),() => later.story.mark('epilogue')];
  const lines = new Set();
  steps.forEach(([name,x,z],i) => {
    const goal = later.goal(), line = later.view().objective;
    assert.deepEqual([goal.name,goal.x,goal.z,goal.far],[name,x,z,true]);
    assert.ok(line.length <= 16,line);
    lines.add(line);
    next[i]();
  });
  assert.equal(lines.size,4);
  assert.equal(later.goal(),null);
  assert.equal(later.view().objective,'主線完成，任務板還有委託');
});

test('the later steps are pointed at from the wild grounds on the way too', () => {
  const main = readFileSync(new URL('../docs/demos/floor-024/main.js',import.meta.url),'utf8');
  assert.match(main,/goal\?\.far \? \[goal\.x,-goal\.z\] : zones\.pointer\(/);
});

test('a phone gets one short line of weather', () => {
  const {board,boardShort} = begin().view();
  assert.match(boardShort,/^晴 · 渡船(正常|停航)$/);
  assert.ok(board.length > boardShort.length*2);
});

test('the goal stands before the weather in the panel', () => {
  const page = readFileSync(new URL('../docs/demos/floor-024/index.html',import.meta.url),'utf8');
  assert.ok(page.indexOf('id="summary"') < page.indexOf('id="heroMessage"') && page.indexOf('id="heroMessage"') < page.indexOf('id="board"'));
});
