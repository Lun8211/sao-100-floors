// The reward of a commission and the note that it was paid: both are in the save or neither, wherever the page is closed. On the floor's own save.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { openSave } from '../docs/demos/floor-024/save.js';
import { keys } from '../docs/demos/floor-024/store.js';
import { createBoard, questId } from '../docs/demos/floor-024/board.js';
import { createLocalBag } from '../docs/demos/floor-024/bag.js';
import { createGrowth } from '../docs/demos/floor-024/growth.js';
import { createProgress } from '../docs/demos/floor-024/progress.js';
import { createWallet, startCol } from '../docs/demos/floor-024/wallet.js';
import { exp, starter, templates } from '../docs/demos/floor-024/board-data.js';

// localStorage that keeps only the first `left` writes: what is there when the page is closed at that moment.
const browser = (start = {}, left = Infinity) => { const m = new Map(Object.entries(start)), s = {map:m,writes:0,get length() { return m.size; },key:i => [...m.keys()][i] ?? null,getItem:k => m.get(k) ?? null,setItem(k,v) { if (s.writes++ < left) m.set(k,String(v)); },removeItem:k => m.delete(k)}; return s; };
const template = starter, {reward} = templates[template], today = () => new Date(2026,11,19,12), tomorrow = () => new Date(2026,11,20,12);
async function game(storage, now = today) {
  const store = await openSave({storage}), bag = createLocalBag({store}), wallet = createWallet(store), growth = createGrowth(store), sfx = {play() {}};
  const progress = createProgress({growth,vitals:{grow() {}},bag,loot:{},sfx,wallet});
  const board = createBoard({store,bag,sfx,now,games:false,ends:() => [[0,0],[1,1]],grant:r => progress.reward(r),owed:r => progress.owed?.(r)});
  await board.settled;
  return {store,bag,wallet,growth,board,progress};
}
const ready = JSON.stringify({version:1,day:'2026-12-19',cards:[{template,params:{who:['board'],count:1},state:'taken',progress:{told:['board']}}]});
const log = done => JSON.stringify({version:1,quests:{['f024:'+questId(template)]:{done,claimed:false}}});
const start = () => ({'floor-024:save':JSON.stringify({format:'floor-024-save',version:1,floor:24,savedAt:null,data:{[keys.board]:ready,[keys.questLog]:log(0)}})});
async function hand(g) {
  g.board.open();
  const at = g.board.cards.findIndex(c => c.template === template);
  g.board.choose('card:'+at); g.board.choose('deliver');
  await g.board.settled;
}
const paid = g => [g.wallet.col-startCol,g.growth.exp];

test('wherever the page is closed, a commission noted as paid was paid, and one handed in is paid at the latest the next time', async () => {
  const whole = browser(start()), all = await game(whole);
  const before = whole.writes;
  await hand(all);
  assert.deepEqual(paid(all),[reward.col,exp]);
  assert.ok(whole.writes > before+2);
  for (let cut = before; cut <= whole.writes; cut++) {
    const storage = browser(start(),cut);
    await hand(await game(storage));
    const left = Object.fromEntries(storage.map), data = JSON.parse(left['floor-024:save']).data;
    const claimed = JSON.parse(data[keys.questLog]).quests['f024:'+questId(template)].claimed;
    const col = JSON.parse(data[keys.wallet] ?? 'null')?.col ?? startCol, got = JSON.parse(data[keys.growth] ?? 'null')?.exp ?? 0;
    assert.deepEqual([col-startCol,got],claimed ? [reward.col,exp] : [0,0],'closed after write '+cut);
    const next = await game(browser(left)), card = next.board.cards.find(c => c.template === template);
    if (card?.state === 'taken') { await hand(next); }
    assert.deepEqual(paid(next),[reward.col,exp],'opened again after '+cut);
    const third = await game(browser({'floor-024:save':next.store.exportText()}));
    assert.deepEqual(paid(third),[reward.col,exp],'and only once');
  }
});

test('a save that refuses the note pays nothing, and the game shows nothing it does not have', async () => {
  const storage = browser(start()), g = await game(storage);
  const {setItems} = g.store;
  let refused = 0;
  storage.setItem = (k, v) => { if (JSON.parse(JSON.parse(v).data[keys.questLog]).quests['f024:'+questId(template)].claimed) { refused++; throw new Error('full'); } storage.map.set(k,String(v)); };
  await hand(g);
  assert.ok(refused && setItems);
  assert.deepEqual([paid(g),g.board.cards.find(c => c.template === template).state],[[0,0],'taken']);
});

test('Col spent while the reward is on its way is not lost and not given back', async () => {
  const g = await game(browser(start()));
  g.board.open();
  g.board.choose('card:'+g.board.cards.findIndex(c => c.template === template)); g.board.choose('deliver');
  g.wallet.spend(30);
  await g.board.settled;
  assert.equal(g.wallet.col,startCol-30+reward.col);
  assert.equal(JSON.parse(g.store.getItem(keys.wallet)).col,g.wallet.col);
});

// Everything up to the note that the card is handed in: the piece is in the bag, the reward is still to come.
async function handedIn() {
  const whole = browser(start()), g = await game(whole);
  for (let cut = whole.writes; ; cut++) {
    const storage = browser(start(),cut);
    await hand(await game(storage));
    const {data} = JSON.parse(storage.map.get('floor-024:save'));
    if (JSON.parse(data[keys.board]).cards.find(c => c.template === template).state === 'done') return Object.fromEntries(storage.map);
  }
}

test('handed in, opened again only the next day and closed at any moment then: the reward still comes, once', async () => {
  const left = await handedIn(), whole = browser(left);
  assert.deepEqual(paid(await game(whole,tomorrow)),[reward.col,exp]);
  for (let cut = 0; cut <= whole.writes; cut++) {
    const storage = browser(left,cut);
    await game(storage,tomorrow);
    const next = await game(browser(Object.fromEntries(storage.map)),tomorrow);
    assert.deepEqual(paid(next),[reward.col,exp],'closed after write '+cut);
    assert.equal(next.board.cards.some(c => c.template === template),false,'it is not offered again');
    const third = await game(browser({'floor-024:save':next.store.exportText()}),tomorrow);
    assert.deepEqual([paid(third),JSON.parse(third.store.getItem(keys.board)).unpaid],[[reward.col,exp],undefined]);
  }
});

test('a reward that comes at the next opening says why, one handed in now does not', async () => {
  const late = await game(browser(await handedIn()));
  assert.ok(late.progress.lines.some(line => line.includes('Col +'+reward.col) && line.includes('補發上次委託的報酬')),late.progress.lines.join());
  const now = await game(browser(start()));
  await hand(now);
  assert.ok(now.progress.lines.some(line => line === 'Col +'+reward.col),now.progress.lines.join());
});

// The board pays without `owed` too, but then in several writes, and all of the above is lost in the game.
test('the game gives the board both: how to pay, and what the payment leaves in the save', () => {
  const code = readFileSync(new URL('../docs/demos/floor-024/main.js',import.meta.url),'utf8'), call = code.slice(code.indexOf('createBoard({')).split('\n')[0];
  assert.match(call,/grant:reward => progress\.reward\(reward\)/);
  assert.match(call,/owed:reward => progress\.owed\(reward\)/);
});
