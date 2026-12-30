// The first night: where one sleeps, who comes, what each answer leads to, and that nobody is left without a side to join.
//   node --test floors/floor-031/tools/night-visit.test.mjs
// Written anew on 2026-12-30, after the floor keeper's decisions of that day (act1-visit-dialogue.md): four places to sleep; new lines and a score for Lu Hengshan and Bai Xiaoman; one may
// change sides after a yes, for a price; waiting costs nothing with those two; no room without the money (before: written down). Tests of the old rules went with the old rules:
// "asked nothing more by the merchants" after joining the Order, the last question before bedtime, the plain terms for all who come later, 記帳. Everything else is tested as before.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createNight, DOORS, HOST, MARKET, MY_ROOM, NARRATION, nightNote, paidNews, PLACES_OF_WORK, PRICES, PRIZE } from '../../../docs/demos/floor-031/quests/night-visit.js';
import { sideFlags, SIDES, visitors } from '../../../docs/demos/floor-031/quests/factions.js';
import { CAMP_REST, LIN_MO_SAYS, LODGINGS } from '../../../docs/demos/floor-031/quests/lodging.js';
import { leaving, LINES } from '../../../docs/demos/floor-031/quests/visit-lines.js';
import { NOTICES, turnTo } from '../../../docs/demos/floor-031/quests/notices.js';

const OUTCOMES = ['honorable', 'tactical', 'dirty']; const PLACES = Object.keys(LODGINGS); const MINE = `room-${MY_ROOM}`;

/** A night whose talks are read at once. `run(events)` plays the part of the page; `log` keeps every event; `now.at`: the lodging one is in. */
function table(outcome, karma, more = {}) {
  const now = { outcome, karma, col: PRIZE, at: null }; const log = []; const night = createNight({ outcome: () => now.outcome, karma: () => now.karma, purse: () => now.col, where: () => now.at, rng: () => 0.99, ...more });
  const run = (events) => {
    log.push(...events);
    for (const e of events) {
      if (e.type === 'open') run(night.arrived()); else if (e.type === 'leave') run(night.gone()); else if (e.type === 'pay') now.col -= e.col;
      else if (e.type === 'upstairs') { now.at = 'inn'; run(night.enterRoom()); } else if (e.type === 'bed') run(night.enterRoom());
      else if (['landing', 'outside', 'downstairs'].includes(e.type)) now.at = null; else if (e.type === 'board') for (const { clue } of NOTICES) night.read(clue);
    }
  };
  const talk = () => { for (let i = 0; i < 30 && night.speaking; i++) run(night.next()); };
  const options = () => log.filter((e) => e.type === 'ask').at(-1)?.options.map((o) => o.text); const said = (text) => log.some((e) => e.type === 'say' && e.text === text);
  const choose = (n) => { const i = typeof n === 'number' ? n : options().findIndex((text) => (n instanceof RegExp ? n.test(text) : text === n)); assert.ok(night.asking && i >= 0, `no answer ${n} in ${options()}`); run(night.choose(i)); talk(); };
  const wait = () => { for (let i = 0; i < 60 && night.stage === 'evening'; i++) run(night.tick(0.5)); talk(); };
  return { night, now, log, run, talk, options, said, choose, wait, use(step) { run(night.use(step)); talk(); },
    /** Lie down at `place`; the inn over bar and stairs. */
    rest(place = 'inn') { if (place === 'inn') { this.use('bar'); if (night.stage !== 'booked') choose(/房/); else run(night.walkOff()); this.use(MINE); } else { now.at = place; this.use('bed'); } },
    /** Until the next visitor stands there and has asked. */
    meet() { wait(); if (night.stage === 'knock') this.use(night.label('window') ? 'window' : 'door'); assert.equal(night.stage, 'visit'); talk(); },
    hours: () => log.filter(({ type }) => type === 'time').map(({ hour }) => hour) };
}
/** To every visitor of the night: `first` answer to the question about work if there is one, then `last`. */
function through(t, first, last) { for (let guard = 0; t.night.stage !== 'quiet' && guard < 4; guard++) { t.meet(); if (LINES[t.night.here]) t.choose(first); t.choose(last); } assert.equal(t.night.stage, 'quiet'); }
const THINK = '我先考慮'; const NO = '拒絕'; const JOIN = /^加入|^我加入/;
const locked = (t) => t.night.label(MINE).zh === `${MY_ROOM} 號房`;

test('No bed before the trial is won; then Lin Mo names four, and the way leads to the chosen one', () => {
  const t = table(null, 0); t.use('bar'); assert.equal(t.night.asking, false); assert.ok(locked(t)); t.use(MINE); assert.equal(t.night.stage, 'idle'); assert.equal(t.night.has('linmo'), false); t.now.at = 'slum'; assert.equal(t.night.label('bed'), null); t.now.at = null;
  t.now.outcome = 'tactical'; assert.equal(t.night.target.step, 'linmo'); t.use('linmo'); assert.deepEqual(t.options(), [...PLACES.map((id) => LODGINGS[id].name), '讓我想一想']); t.choose(4); assert.equal(t.night.lodging, null); assert.equal(t.night.target.step, 'linmo');
  const ways = { inn: 'greystone-inn', fortress: 'castle-view-room', slum: 'slum-bunk', camp: null };
  for (const id of PLACES) { t.use('linmo'); t.choose(LODGINGS[id].name); assert.ok(t.said(LIN_MO_SAYS.go[id])); assert.equal(t.night.lodging, id); assert.equal(t.night.target.room, ways[id]); assert.ok(t.night.goal.includes(LODGINGS[id].name)); }
  assert.equal(t.night.target.at, CAMP_REST); assert.equal(t.now.col, PRIZE, 'choosing costs nothing');
});

test('Each bed is paid for once, on lying down; one may also go there without asking anybody', () => {
  for (const place of PLACES) {
    const t = table('tactical', 0); t.rest(place); assert.equal(t.now.col, PRIZE - LODGINGS[place].price, place); assert.equal(t.night.stage, 'evening'); assert.equal(t.night.lodging, place); assert.ok(t.said(LODGINGS[place].night)); assert.equal(t.night.label('bed'), null, 'nobody sleeps before the visit');
    t.run(t.night.leaveRoom()); assert.equal(t.night.stage, 'booked'); t.rest(place); assert.equal(t.now.col, PRIZE - LODGINGS[place].price, 'nobody pays twice');
  }
  const t = table('tactical', 0); t.use('bar'); t.choose(/房/); t.use('linmo'); t.choose(LODGINGS.slum.name); assert.ok(locked(t)); t.use('linmo'); t.choose(LODGINGS.inn.name); assert.equal(t.night.stage, 'booked', 'the key is still theirs'); assert.equal(t.now.col, PRIZE - PRICES.room);
});

test('Without the money no bed, but always a hint, and the camp is free', () => {
  const t = table('tactical', 0); t.now.col = 50; t.use('bar'); assert.match(t.log.at(-1).options[0].note, /不夠/); t.choose(0); assert.ok(t.said(HOST.poor)); assert.match(HOST.poor, /通鋪.*營地/);
  for (const place of ['fortress', 'slum']) { t.now.at = place; t.use('bed'); assert.ok(t.said(NARRATION.poor)); assert.equal(t.night.stage, 'idle'); } assert.equal(t.now.col, 50); t.rest('camp'); assert.equal(t.night.stage, 'evening'); assert.equal(t.now.col, 50);
});

test('How they come: door and window at the inn, a knock at the citadel room, on foot where there is no door', () => {
  for (const place of PLACES) for (const [outcome, karma] of [['tactical', 0], ['dirty', -25]]) {
    const t = table(outcome, karma); t.rest(place); for (let i = 0; i < 20 && t.night.stage === 'evening'; i++) t.run(t.night.tick(0.5)); const knock = t.log.filter((e) => e.type === 'knock').at(-1)?.at;
    if (['slum', 'camp'].includes(place)) { assert.equal(knock, undefined); assert.equal(t.night.stage, 'visit'); assert.ok(t.said(NARRATION.walk[place])); continue; }
    assert.equal(knock, place === 'inn' && outcome === 'dirty' ? 'window' : 'door'); assert.equal(!!t.night.label('window'), knock === 'window'); assert.equal(t.night.label('door').zh, knock === 'door' ? '開門' : '離開房間');
  }
});

test('It gets dark on lying down; morning comes with sleep, or when one leaves after a visit, and not before', () => {
  for (const place of PLACES) {
    const early = table('honorable', 20); early.rest(place); early.run(early.night.leaveRoom()); assert.deepEqual(early.hours(), ['night'], 'nobody has been yet, so it is still night');
    const sleeps = table('tactical', 0); sleeps.rest(place); through(sleeps, '成交。', JOIN); sleeps.use('bed'); assert.deepEqual(sleeps.hours(), ['night', 'morning']); assert.ok(sleeps.said(LODGINGS[place].morning)); assert.equal(sleeps.log.some(({ type }) => type === (place === 'inn' ? 'downstairs' : 'wake')), true); assert.equal(sleeps.night.stage, 'done');
    const leaves = table('tactical', 0); leaves.rest(place); through(leaves, '成交。', JOIN); leaves.run(leaves.night.leaveRoom()); assert.deepEqual(leaves.hours(), ['night', 'morning']); assert.ok(leaves.said(place === 'camp' ? NARRATION.stayedCamp : NARRATION.stayed));
  }
  const raid = table('tactical', 0, { rng: () => 0.1 }); raid.rest('camp'); through(raid, '成交。', NO); raid.use('bed'); assert.ok(raid.said(LODGINGS.camp.raided)); const calm = table('tactical', 0, { rng: () => 0 }); calm.rest('slum'); through(calm, '成交。', NO); calm.use('bed'); assert.ok(calm.said(LODGINGS.slum.morning));
});

test('Three ways of winning, three lists of visitors, one after the other; each greets the place', () => {
  for (const place of PLACES) for (const [outcome, karma, list] of [['honorable', 20, ['order', 'merchants']], ['tactical', 0, ['merchants']], ['dirty', -25, ['market']]]) {
    const t = table(outcome, karma); t.rest(place); const came = []; while (t.night.stage !== 'quiet' && came.length < 4) { t.meet(); came.push(t.night.here); if (LINES[t.night.here]) { assert.ok(t.said(LINES[t.night.here].hello[place])); t.choose(0); } t.choose(NO); }
    assert.deepEqual(came, list); assert.equal(t.night.side, null); assert.deepEqual(t.night.offers, [], 'whoever has said no is left in peace'); assert.equal(t.log.some(({ text = '' }) => /二樓|老闆娘/.test(text) && text.startsWith('密探')), outcome === 'dirty' && place === 'inn');
  }
});

test('The answers and the place decide the terms, by the points of the floor keeper', () => {
  const terms = (place, answer, before = () => {}) => { const t = table('honorable', 20); before(t); t.rest(place); t.meet(); t.choose(answer); assert.equal(t.said(LINES.order.terms.better) || t.log.some(({ text }) => text === LINES.order.terms.better), t.night.sides.termsOf('order') === 'better'); t.choose(JOIN); return t.night.won; };
  assert.deepEqual(PLACES.map((place) => terms(place, '照軍法辦。')), [true, true, true, false]); assert.deepEqual(PLACES.map((place) => terms(place, '先問清楚原因。')), [false, true, false, false]); assert.deepEqual(PLACES.map((place) => terms(place, '看有什麼好處。')), [false, false, false, false]);
  assert.deepEqual(PLACES.map((place) => terms(place, /夜哨/, (t) => t.use('board'))), [true, true, true, false]);
});

test('八五折 only for those who have paid for the news, and then always; the board gives another way', () => {
  const plain = table('tactical', 0); plain.rest(); plain.meet(); assert.deepEqual(plain.options(), ['成交。', '商會能給我什麼保障？']); plain.choose(1); assert.deepEqual(plain.options(), ['成交。']); plain.choose(0); plain.choose(JOIN); assert.equal(plain.night.won, false);
  for (const place of PLACES) { const t = table('tactical', 0); t.use('bar'); t.choose(/消息/); t.choose(/^付/); assert.equal(t.night.bought, true); t.run(t.night.walkOff()); t.rest(place); t.meet(); assert.deepEqual(t.options(), ['八五折，再加稀有採集點的情報。', '成交。', '商會能給我什麼保障？']); t.choose(0); t.choose(JOIN); assert.equal(t.night.won, true, place); }
  const board = table('tactical', 0); board.use('board'); board.rest(); board.meet(); assert.ok(!board.options().some((text) => /八五折/.test(text))); board.choose(/琥珀/); board.choose(JOIN); assert.equal(board.night.won, true);
});

test('Thinking it over: written down, no worse for it, and joined later where they work', () => {
  for (const side of ['order', 'merchants']) {
    const t = table('honorable', 20); t.use('board'); t.rest(); through(t, /照軍法辦|琥珀/, THINK); assert.deepEqual(t.night.sides.codes, ['Order', 'Neutral']); t.use('bed'); assert.equal(t.night.asking, false, 'no last question'); assert.equal(t.night.stage, 'rested'); assert.deepEqual(t.night.offers.map((one) => one.side), ['order', 'merchants']);
    t.now.karma = side === 'order' ? 3 : 20; const { step } = PLACES_OF_WORK[side]; assert.ok(t.night.has(step), 'asked to join, so lower karma does not matter'); t.use(step); assert.equal(t.log.at(-1).text, LINES[side].later.ask); t.choose('再考慮一下'); assert.equal(t.night.side, null); t.use(step); t.choose(JOIN); assert.equal(t.night.side, side); assert.ok(t.said(LINES[side].later.yes)); assert.ok(!t.night.sides.considering.includes(side));
    if (side === 'order') assert.equal(t.night.won, true, 'the terms of that night still hold');
  }
  const t = table('honorable', 20); t.rest(); through(t, 0, THINK); t.use('bed'); t.now.karma = -50; assert.equal(t.night.has('officer'), false, 'no outlaws');
});

test('Whoever joined the Order still hears the merchants; changing sides needs a yes', () => {
  const stay = table('honorable', 20); stay.rest(); stay.meet(); stay.choose(0); stay.choose(JOIN); assert.equal(stay.night.side, 'order'); assert.equal(stay.night.stage, 'evening'); stay.meet(); assert.ok(stay.said(LINES.merchants.hello.joined)); stay.choose(0); const offer = stay.options();
  stay.choose(JOIN); const words = leaving('守秩軍', '商會'); assert.equal(stay.log.at(-1).text, words.text); assert.deepEqual(stay.options(), ['確定改投', '維持守秩軍']); stay.choose(1); assert.equal(stay.night.side, 'order'); assert.deepEqual(stay.options(), offer, 'back to the offer'); stay.choose(NO); assert.equal(stay.night.side, 'order'); assert.equal(stay.night.won, true); assert.equal(stay.night.sides.standing('order'), 0);
  const go = table('honorable', 20); go.rest(); go.meet(); go.choose(0); go.choose(JOIN); go.meet(); go.choose(0); go.choose(JOIN); go.choose(0); assert.equal(go.night.side, 'merchants'); assert.equal(go.night.sides.code, 'Neutral'); assert.equal(go.night.sides.standing('order'), -1); go.use('bed'); assert.equal(go.night.stage, 'done');
  assert.ok(go.night.has('officer')); go.use('officer'); assert.ok(go.said(LINES.order.cold)); assert.equal(go.night.asking, false); go.use('officer'); assert.equal(go.log.at(-1).text, LINES.order.back); go.choose(JOIN); go.choose(0); assert.equal(go.night.side, 'order'); assert.equal(go.night.won, false, 'the terms are gone for good');
  go.use('bar'); assert.ok(go.said(LINES.merchants.cold)); go.use('bar'); go.choose(JOIN); go.choose(0); assert.deepEqual([go.night.sides.standing('order'), go.night.sides.standing('merchants')], [-1, -1]); assert.equal(go.now.karma, 20, 'karma is not touched');
});

test('The market: its window, its clue, its old rule that waiting costs the token', () => {
  const t = table('dirty', -25); t.use('board'); t.rest(); t.meet(); t.choose(MARKET.clever[0]); t.choose(THINK); t.use('bed'); assert.equal(t.night.stage, 'rested'); assert.equal(t.night.target.step, 'messenger'); t.use('messenger'); assert.ok(t.said(MARKET.place.lost)); t.choose('讓我再想想。'); t.use('messenger'); assert.equal(t.log.filter(({ text }) => text === MARKET.place.lost).length, 1, 'said once'); t.choose(JOIN); assert.equal(t.night.side, 'market'); assert.equal(t.night.won, false);
  const best = table('dirty', -25); best.use('board'); best.rest(); best.meet(); best.choose(MARKET.clever[0]); best.choose(JOIN); assert.equal(best.night.won, true); assert.deepEqual(sideFlags(best.night.side, best.night.won), ['flag_f031_side_market', 'flag_f031_side_terms_won']);
  const work = table('dirty', -25); work.rest(); through(work, 0, THINK); work.use('bed'); work.use('messenger'); work.choose('有別的工作嗎？'); assert.equal(work.log.at(-1).type, 'work'); assert.equal(work.night.side, null);
});

test('Nobody is stuck: at any place, after any answers, one can sleep; whoever thinks it over can join later', () => {
  for (const place of PLACES) for (const outcome of OUTCOMES) for (const karma of [-49, -25, -20, -19, 0, 9, 10, 20]) for (const last of [JOIN, THINK, NO]) {
    const t = table(outcome, karma); t.rest(place); for (let guard = 0; t.night.stage !== 'quiet' && guard < 4; guard++) { t.meet(); if (LINES[t.night.here]) t.choose(0); t.choose(last); if (t.options().includes('確定改投') && t.night.asking) t.choose(0); }
    assert.equal(t.night.stage, 'quiet', `${place} ${outcome} ${karma} ${last}`); t.use('bed'); assert.equal(t.night.stage, last === JOIN ? 'done' : 'rested'); const { col } = t.now; for (let i = 0; i < 100; i++) t.run(t.night.tick(0.5)); assert.ok(['done', 'rested'].includes(t.night.stage), 'nobody knocks again');
    if (last === THINK) { assert.ok(t.night.offers.length); assert.ok(t.night.goal); const { step, side } = t.night.offers.at(-1); t.use(step); t.choose(JOIN); assert.equal(t.night.side, side); assert.equal(t.now.col, col, 'joining costs nothing'); }
    if (last === NO) { const met = visitors(outcome, karma).at(-1); t.use(PLACES_OF_WORK[met].step); t.choose(JOIN); assert.equal(t.night.side, met, 'a refusal shuts no door'); }
  }
});

test('Nobody walks out between two visits; walking off ends a talk', () => {
  const t = table('honorable', 20); t.rest('fortress'); t.meet(); t.choose(0); t.choose(NO); assert.equal(t.night.stage, 'evening'); t.use('door'); assert.equal(t.night.stage, 'evening'); t.meet(); assert.equal(t.night.here, 'merchants');
  const u = table('tactical', 0); u.use('bar'); assert.equal(u.night.spot, 'bar'); u.run(u.night.walkOff()); assert.equal(u.night.asking, false); assert.equal(u.night.stage, 'idle');
});

test('The news: a hint for nothing, everything for 300 Col, and what one has paid for one hears again', () => {
  const free = table('honorable', 20); free.use('bar'); free.choose(/消息/); free.choose('聽免費的'); assert.equal(free.now.col, PRIZE); assert.match(free.log.at(-1).text, /佈告欄/); assert.equal(free.night.bought, false); for (const side of Object.keys(SIDES)) assert.equal(free.night.knows(side), false);
  for (const [outcome, karma] of [['honorable', 20], ['tactical', 0], ['dirty', -25]]) {
    const t = table(outcome, karma); t.use('bar'); t.choose(/消息/); t.choose(/^付/); assert.equal(t.now.col, PRIZE - PRICES.news); const list = visitors(outcome, karma); for (const side of Object.keys(SIDES)) assert.equal(t.night.knows(side), list.includes(side));
    t.choose(/消息/); assert.equal(t.now.col, PRIZE - PRICES.news, 'nobody pays twice'); for (const line of paidNews(list)) assert.ok(t.said(line));
  }
  const poor = table('tactical', 0); poor.now.col = 250; poor.use('bar'); poor.choose(/消息/); assert.deepEqual(poor.options(), ['聽免費的', '不用了，謝謝']);
});

test('Every door upstairs answers, and only the booked one opens', () => {
  const t = table('tactical', 0); t.use('bar'); t.choose(/房/); for (const n of [1, 2, 4, 5]) { const before = t.log.length; t.use(`room-${n}`); assert.deepEqual(t.log.slice(before), [{ type: 'say', text: DOORS[n] }]); } t.use(MINE); assert.equal(t.night.stage, 'evening');
});

test('The board: every side has its clue on it, and one turns from paper to paper', () => {
  assert.deepEqual(NOTICES.map(({ clue }) => clue).filter(Boolean).sort(), Object.keys(SIDES).sort()); assert.equal(new Set(NOTICES.map(({ id }) => id)).size, 8);
  for (const { kind, from, title, lines, place } of NOTICES) assert.ok(kind && from && title && lines.length >= 2 && place);
  assert.match(NOTICES.find(({ id }) => id === 'inn').lines.join(''), new RegExp(`${PRICES.room} Col.*${PRICES.news} Col`)); assert.match(NOTICES.find(({ id }) => id === 'trial').reward, /3,000/);
  assert.equal(turnTo(0, -1), 7); assert.equal(turnTo(7, 1), 0); assert.equal(turnTo(1, 4), 5); assert.equal(turnTo(5, 4), 1); assert.equal(turnTo(1, -4), 5);
  const t = table('honorable', 20); t.night.read('order'); assert.equal(t.night.knows('order'), true); assert.equal(t.night.knows('merchants'), false, 'only what one has read');
});

test('At karma -50 the inn turns one away and the market takes one in', () => {
  const t = table('dirty', -50); assert.equal(t.night.has('messenger'), false); t.use('bar'); assert.equal(t.night.stage, 'idle'); assert.equal(t.night.target.step, 'messenger'); t.use('messenger'); t.choose('讓我再想想。'); assert.equal(t.night.side, null); t.use('messenger'); t.choose(JOIN); assert.equal(t.night.side, 'market');
});

test('The ledger of Zhou Yi comes first; then Lu Hengshan greets his own people', () => {
  let open = true; const t = table('honorable', 20, { caseOpen: () => open }); t.rest(); through(t, 0, THINK); t.use('bed'); assert.equal(t.night.has('officer'), false); assert.equal(t.night.target.step, 'bar'); open = false; assert.equal(t.night.target.step, 'officer'); t.use('officer'); t.choose(JOIN); assert.equal(t.night.goal, '', 'one stands before him already');
  const u = table('honorable', 20); u.rest(); u.meet(); u.choose(0); u.choose(JOIN); u.meet(); u.choose(0); u.choose(NO); u.use('bed'); assert.match(u.night.goal, /陸衡山/); u.use('officer'); assert.equal(u.night.goal, '');
});

test('Saved and read again: nobody comes twice, nothing is paid twice', () => {
  const again = (t, more) => { const u = table(t.now.outcome, t.now.karma, { saved: JSON.parse(JSON.stringify(t.night.save())), ...more }); u.now.col = t.now.col; assert.deepEqual(u.night.save(), t.night.save()); return u; };
  const booked = table('honorable', 20); booked.use('bar'); booked.choose(/房/); const b = again(booked); assert.equal(b.night.stage, 'booked'); b.use(MINE); assert.equal(b.now.col, PRIZE - PRICES.room);
  b.meet(); b.choose(0); b.choose(JOIN); const middle = again(b); assert.equal(middle.night.side, 'order'); assert.deepEqual(middle.night.expected, ['merchants'], 'the Order has been');
  middle.now.at = 'inn'; const slept = table('honorable', 20); slept.rest(); through(slept, 0, THINK); slept.use('bed'); const s = again(slept); assert.equal(s.night.stage, 'rested'); assert.deepEqual(s.night.expected, []); assert.deepEqual(s.night.offers.map(({ side }) => side), ['order', 'merchants']);
  for (const bad of [null, 5, 'x', [], { lodging: 'toString', paid: 'x', met: 3, knows: {}, sides: 4 }]) { const t = table('tactical', 0, { saved: bad }); assert.equal(t.night.stage, 'idle'); t.rest(); assert.equal(t.night.stage, 'evening'); }
});

test('Once the second act has begun nobody is taken in', () => {
  let closed = false; const t = table('honorable', 20, { closed: () => closed }); t.rest(); through(t, 0, THINK); t.use('bed'); closed = true; assert.deepEqual(t.night.offers, []); assert.equal(t.night.has('officer'), false); t.use('bar'); assert.equal(t.night.asking, false);
});

test('The journal says what one has, and every line has a speaker and its marks', () => {
  assert.match(nightNote({ side: 'merchants', terms: 'better' })[1], /八五折/); assert.doesNotMatch(nightNote({ side: 'merchants', terms: 'basic' })[1], /八五折/); assert.match(nightNote({ side: 'order', terms: 'none' })[1], /沒有了/); assert.match(nightNote({ outcome: 'tactical', night: 'rested', thinking: 1 })[1], /不會再來/); assert.match(nightNote({ outcome: 'tactical', night: 'idle' })[1], /林默/);
  const lines = (o) => (typeof o === 'string' ? [o] : o && typeof o === 'object' ? Object.entries(o).filter(([key]) => !['text', 'note', 'points', 'needs'].includes(key)).flatMap(([, v]) => lines(v)) : []); const all = lines(LINES); assert.ok(all.length >= 40);
  for (const line of [...all, ...OUTCOMES.flatMap((outcome) => [true, false].flatMap((inn) => MARKET.hello({ outcome, inn })))]) assert.match(line, /^[^：「」]{2,30}：「[^「」]+」$/);
});
