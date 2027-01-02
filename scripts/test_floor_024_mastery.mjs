import assert from 'node:assert/strict';
import test from 'node:test';
import { createMastery } from '../docs/demos/floor-024/mastery.js';
import { sourceOf, need, cap, bossFlag } from '../docs/demos/floor-024/mastery-data.js';
import { heroes } from '../docs/demos/floor-024/combat-data.js';
import { createSkillSystem } from '../docs/demos/floor-024/skill-system.js';

const memory = (start = {}) => { const d = new Map(Object.entries(start)); return {getItem:k => d.get(k) ?? null,setItem:(k,v) => d.set(k,v),data:d}; };
const pick = (way, slot) => heroes.kirito.skills.slice(4).find(s => !s.starter && sourceOf(s.id) === way && (!slot || s.slot === slot));
function make(store = memory(), at = {yard:true,beaten:false}) {
  const told = [], lent = [];
  const mastery = createMastery({heroes,store:() => store});
  mastery.bind({flags:n => n === bossFlag && at.beaten,inYard:() => at.yard,tell:t => told.push(t),lend:(h,id) => lent.push([h,id])});
  return {mastery,store,told,lent,at};
}
const hit = (m, n = 1) => m.cast({hero:'kirito',skill:heroes.kirito.skills[0].id,foes:n});

test('mastery: the first skill of each slot is learned from the start, the others are not', () => {
  const {mastery} = make();
  for (const s of heroes.kirito.skills.slice(0,4)) assert.equal(mastery.has('kirito',s.id),true);
  for (const way of ['book','quest','boss']) assert.equal(mastery.has('kirito',pick(way).id),false,way);
});
test('mastery: a cast that landed on foes adds 1 to 3, never more than the cap; dummies and duels add nothing', () => {
  const {mastery} = make(), id = heroes.kirito.skills[0].id;
  mastery.cast({hero:'kirito',skill:id,foes:0,dummies:4});
  assert.equal(mastery.proficiency('kirito'),0);
  hit(mastery,1);
  hit(mastery,2);
  hit(mastery,9);
  assert.equal(mastery.proficiency('kirito'),6);
  for (let i = 0; i < 400; i++) hit(mastery,3);
  assert.equal(mastery.proficiency('kirito'),cap);
  assert.equal(mastery.proficiency('asuna'),0);
});
test('mastery: the book way needs the yard, a rehearsal on a dummy, then the proficiency gate', () => {
  const book = pick('book'), {mastery,at,lent} = make();
  at.yard = false;
  assert.equal(mastery.info('kirito',book.id).action.can,false);
  assert.match(mastery.study('kirito',book.id),/訓練場/);
  at.yard = true;
  assert.ok(mastery.study('kirito',book.id));
  assert.deepEqual(lent.at(-1),['kirito',book.id]);
  mastery.cast({hero:'kirito',skill:book.id,foes:0,dummies:1});
  assert.equal(mastery.has('kirito',book.id),false,'proficiency is still short');
  assert.equal(mastery.info('kirito',book.id).state,'waiting');
  for (let i = 0; i < need.book/3+1; i++) hit(mastery,3);
  assert.equal(mastery.has('kirito',book.id),true);
  assert.equal(mastery.info('kirito',book.id).learned,true);
});
test('mastery: the quest way is finished by a dash, or a parry for a guard skill', () => {
  const dash = pick('quest','dash'), guard = pick('quest','guard');
  for (const spec of [dash,guard].filter(Boolean)) {
    const {mastery} = make();
    mastery.study('kirito',spec.id);
    mastery.cast({hero:'kirito',skill:spec.id,foes:0,dummies:1});
    if (spec.slot === 'dash') assert.equal(mastery.info('kirito',spec.id).state,'waiting');
    else { assert.equal(mastery.info('kirito',spec.id).state,'locked'); mastery.parried('kirito'); assert.equal(mastery.info('kirito',spec.id).state,'waiting'); }
    for (let i = 0; i < need.quest/3+1; i++) hit(mastery,3);
    assert.equal(mastery.has('kirito',spec.id),true);
  }
});
test('mastery: the guardian way needs the flag and the yard, a skill on loan gives no proficiency', () => {
  const boss = pick('boss'), {mastery,at} = make();
  assert.match(mastery.study('kirito',boss.id),/撞鐘/);
  at.beaten = true;
  at.yard = false;
  assert.match(mastery.study('kirito',boss.id),/訓練場/);
  at.yard = true;
  assert.match(mastery.study('kirito',boss.id),/習得|條件/);
  for (let i = 0; i < need.boss/3+1; i++) hit(mastery,3);
  assert.equal(mastery.has('kirito',boss.id),true);
  const book = pick('book'), second = make();
  second.mastery.study('kirito',book.id);
  second.mastery.cast({hero:'kirito',skill:book.id,foes:3,dummies:0});
  assert.equal(second.mastery.proficiency('kirito'),0);
});
test('mastery: leaving the yard ends a trial, and the record comes back on reload', () => {
  const book = pick('book'), a = make();
  a.mastery.study('kirito',book.id);
  a.at.yard = false;
  a.mastery.check();
  assert.deepEqual(a.lent.at(-1),['kirito',null]);
  a.at.yard = true;
  hit(a.mastery,3);
  const b = make(a.store);
  assert.equal(b.mastery.proficiency('kirito'),3);
  assert.equal(b.mastery.legacy,false);
});
test('mastery: a save from before the record keeps every skill; the book will not put on an unlearned skill', () => {
  const old = make(memory({'floor-024:skills':'{"version":1,"learned":[]}'}));
  assert.equal(old.mastery.legacy,true);
  assert.equal(old.mastery.has('kirito',pick('boss').id),true);
  const system = createSkillSystem({heroes,store:memory()}), book = system.book(() => Infinity), id = pick('book').id;
  book.toggle('kirito');
  book.pick('kirito',id);
  assert.equal(book.equip('kirito'),false);
  assert.equal(book.view('kirito').skill.id,id);
  assert.equal(book.view('kirito').learn.learned,false);
  assert.equal(book.view('kirito').list.find(s => s.id === id).locked,true);
});
test('mastery: the list of the book says in a few words what a locked skill still needs', () => {
  const {mastery} = make(), book = pick('book');
  assert.equal(mastery.brief('kirito',heroes.kirito.skills[0].id),'');
  assert.equal(mastery.brief('kirito',book.id),'讀教材＋熟練度 '+need.book);
  assert.equal(mastery.brief('kirito',pick('quest').id),'守衛試課＋熟練度 '+need.quest);
  assert.equal(mastery.brief('kirito',pick('boss').id),'擊敗撞鐘背甲＋熟練度 '+need.boss);
  mastery.study('kirito',book.id);
  mastery.cast({hero:'kirito',skill:book.id,foes:0,dummies:1});
  assert.equal(mastery.brief('kirito',book.id),'熟練度 '+need.book+' 解鎖');
  while (mastery.proficiency('kirito') < need.book) hit(mastery,3);
  assert.equal(mastery.brief('kirito',book.id),'');
});
