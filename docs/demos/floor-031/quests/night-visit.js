/**
 * The first night (floors/floor-031/quests/quest-main-twin-crest.md, act 1 item 4 and act 2 item 1): whoever has won the trial of swords sleeps in one of
 * four places (lodging.js); after dark the sides that took notice come there, and the player joins one, turns it down or thinks it over. ai_assisted: true
 * Who comes, what they offer and what changing sides costs: factions.js. The words of Lu Hengshan and Bai Xiaoman: visit-lines.js. Those of the market are here.
 * They come on that one night only. Whoever thinks it over goes to them later, where they work (PLACES_OF_WORK), and gets what was offered; the market alone takes its offer back.
 * The purse belongs to the page: `purse()` says what is in it, a `pay` event takes something out.
 * No DOM and no three.js. The words are drafts: the floor keeper has the last word.
 */
import { readingTime } from './arrival.js';
import { createFactions, inCol, POINTS, SIDES, visitors } from './factions.js';
import { CAMP_REST, goThere, LIN_MO_SAYS, LODGINGS, lodgingOfRoom, priceTag } from './lodging.js';
import { leaving, LINES } from './visit-lines.js';

const TURNED_AWAY = -50;         // at this karma Bai Xiaoman gives nobody a room, and the guards of the citadel let nobody through
export const PRICES = { room: LODGINGS.inn.price, news: 300 };   // Col, floors/floor-031/npcs/npc-bai-xiaoman.md
export const PRIZE = 3000;       // Col for the winner of the trial, floors/floor-031/environment.yaml
export const MY_ROOM = 3;        // number on the door of the player's room, see rooms/inn-landing.js
const WAIT = { first: 5, next: 4.5, again: 9 };   // seconds until the knock, until the next one, until it is repeated

const BAI = '白小滿：'; const SPY = '密探：'; const ENVOY = '傳令暗使：';
/** Where one finds a side after that night, and what the arrow says. */
export const PLACES_OF_WORK = {
  order: { room: 'garrison-hall', step: 'officer', goal: '想加入守秩軍，就到要塞正門，跟衛兵說要找陸衡山。' },
  merchants: { room: 'greystone-inn', step: 'bar', goal: '想加入商會，就到灰石旅宿的櫃檯找白小滿。' },
  market: { room: 'black-market', step: 'messenger', goal: '想加入黑市，就到地下黑市最裡面找傳令暗使。' },
};
export const MARKET = {
  hello: ({ outcome, inn }) => [inn ? `${SPY}「別點燈，也別叫老闆娘。我不想再從二樓跳下去。」` : `${SPY}「別出聲。我說幾句話就走。」`, outcome === 'dirty' ? `${SPY}「今天那把沙子踢得不錯。有人很欣賞你。」` : `${SPY}「你最近做的事，我們都看到了。有人很欣賞你。」`],
  ask: `${SPY}「地下黑市缺人手。要不要來？」`,
  more: ['誰派你來的？', [`${SPY}「大家叫他夜鴉。想見他，先做幾件事給他看。」`]],
  clever: ['貧民窟那個排水鐵柵，就是你們的門吧？', [`${SPY}「眼睛很利。知道那扇門的人，不是我們的人，就是我們的敵人。」`, `${SPY}「你來的話，這塊通行印信就是你的。守門的不會攔你。」`]],
  yes: `${SPY}「好。從貧民窟的排水鐵柵下去，走到最裡面，找傳令暗使。」`, best: `${SPY}「收好印信。下去以後走到最裡面，找傳令暗使，他有事情給你做。」`,
  think: [`${SPY}「可以想。但是我不會再來第二次。」`, `${SPY}「想好了，就從貧民窟的排水鐵柵下去，走到最裡面，找傳令暗使。我來過這件事，別說出去。」`],
  no: `${SPY}「可惜。那就當我今晚沒有來過。」`,
  place: {
    ask: `${ENVOY}「要不要加入我們？」`, more: ['加入之後要做什麼？', [`${ENVOY}「送貨、開門、盯人。做得好，夜鴉會親自見你。」`]],
    hello: `${ENVOY}「密探說你還在想。現在想好了嗎？」`, fresh: `${ENVOY}「夜鴉一直在找你這種人。」`,
    lost: `${ENVOY}「先告訴你，那塊通行印信已經給別人了。現在加入，要從頭做起。」`, yes: `${ENVOY}「好。要做事的時候，再來找我。」`, think: `${ENVOY}「想好了就回來。」`,
  },
};
export const HOST = {
  before: `${BAI}「歡迎來到灰石旅宿。這幾天的房間都留給試劍會的贏家，等你贏了再來找我吧。」`,
  hello: { honorable: `${BAI}「你好，我想你就是今天比賽的冠軍吧？恭喜你。需要什麼嗎？」`, tactical: `${BAI}「你好，我想你就是今天比賽的冠軍吧？恭喜你。需要什麼嗎？」`, dirty: `${BAI}「你好，我想你就是今天踢沙的那位吧？……沒關係，贏了就是贏了。需要什麼嗎？」` },
  again: `${BAI}「你好，又見面了。需要什麼嗎？」`, more: `${BAI}「還需要什麼嗎？」`,
  idle: `${BAI}「你好，又見面了。想休息的話，大廳隨便坐。」`,
  room: `${BAI}「好的，一晚 ${inCol(PRICES.room)}。這是鑰匙，上二樓，${MY_ROOM} 號房就是。」`,
  poor: `${BAI}「對不起，你的錢不夠。西門外的通鋪一晚只要 ${inCol(LODGINGS.slum.price)}，南門外的營地不用錢，你可以去那邊看看。」`,
  offer: `${BAI}「昨晚鎮上發生的事情，你想知道多少？免費的消息只能聽個大概，如果想知道更多內幕，就要付 ${inCol(PRICES.news)}。」`,
  free: [`${BAI}「今晚應該會有人來找你。記住，對方開出的第一個價錢，通常不會是最好的。」`, `${BAI}「想知道更多的話，你可以去看看樓梯旁邊的佈告欄。」`],
  away: `${BAI}「對不起，你現在這個樣子，我不能讓你住。」`,
  order: `${BAI}「守秩軍的人也是客人。要喝茶嗎？」`, merchants: `${BAI}「現在沒有急事，有的話我會叫你。」`, market: `${BAI}「跟你的朋友說一聲，下次請走門，別爬我的窗戶。」`,
};
/** What one hears for the money: who comes tonight and what to talk to them about. */
const PAID = {
  order: [`${BAI}「今晚第一個去找你的，是守秩軍的陸衡山。他想請你加入。」`, `${BAI}「他最近在煩北門夜哨的事，換班表已經改了三次。你跟他提這件事，他會更看重你。」`],
  merchants: ['白小滿壓低聲音：「既然你願意付錢，那我就直接告訴你。商會給熟客的底價是八五折，另外還能提供稀有採集點的情報。這件事可別到處說，我只告訴你一次。」'],
  market: [`${BAI}「今晚來找你的人，是地下黑市的密探。」`, `${BAI}「貧民窟的排水鐵柵，就是他們進出的門。你跟他提這件事，他會更看重你。」`],
};
export const paidNews = (list) => list.flatMap((side) => PAID[side]);
/** The other doors upstairs, by their number. The player's own: before one has the key, and after the night. */
export const DOORS = {
  1: '門上掛著「林默」的名牌。他現在不在房裡。', 2: '門鎖著。裡面有人在打呼。', 4: '門鎖著。門縫裡沒有光，應該沒有人住。', 5: '門上寫著「非請勿進」。這是白小滿的房間。',
};
const MINE = { shut: '門鎖著。想住的話，先到樓下櫃檯找白小滿。', left: '門鎖著。你昨晚住過這間。' };
export const NARRATION = {
  door: '有人敲門。', nextDoor: '又有人敲門。', window: '叩、叩。聲音不是從房門來的，是窗戶。', walk: { slum: '有人掀開布簾，朝你走過來。', camp: '有人朝你的營火走過來。' },
  more: '好像還有人要來，先等一等。', quiet: '今晚應該不會再有人來了。睡吧。', stayed: '你在房裡待到天亮才出來。', stayedCamp: '你離開營地時，天已經亮了。',
  poor: `錢不夠。西門外的通鋪一晚 ${inCol(LODGINGS.slum.price)}，南門外的營地不用錢。`,
};
const HALL = ['陸衡山：「你來了。先熟悉這裡的環境，北門的事等我查清楚，再叫你。」', '陸衡山：「北門的事我還在查。有消息會叫你。」'];

/**
 * `outcome()`, `karma()`: of the trial and the quests; `caseOpen()`: does Lu Hengshan have to do with the ledger of Zhou Yi's quest now?
 * `tunnel()`: has the player taken the quest of the market's messenger? `where()`: the place to sleep the player is in now, or null.
 * `saved`: what save() has returned; `closed()`: has the second act begun? `rng`: 0 to 1.
 * stage: idle (no bed yet) > booked > evening > knock > visit > quiet > rested (slept without joining) or done.
 * Every call returns events: { type: 'say', text } | { type: 'ask', text, options: [{ text, note }] } | { type: 'answered' } | { type: 'knock', at } |
 * { type: 'time', hour: 'night' | 'morning' } (the sky) | { type: 'open', side, at } (then the page calls arrived()) | { type: 'leave' } (then gone()) | { type: 'joined', side } | { type: 'sides' } something else about them has changed |
 * { type: 'pay', col } | { type: 'work' } the messenger's other business, quests/drain-quest.js | { type: 'board' } (then read(clue) for every notice) |
 * { type: 'upstairs' } into the room at the inn, { type: 'bed' } to rest where one is (after both the page calls enterRoom()) | { type: 'landing' }, { type: 'outside' } out of the room | { type: 'downstairs' }, { type: 'wake' } after the night.
 */
export function createNight({ outcome = () => null, karma = () => 0, caseOpen = () => false, tunnel = () => false, purse = () => 0, where = () => null, saved = null, closed = () => false, rng = Math.random } = {}) {
  const sides = createFactions({ saved: saved?.sides, closed }); const known = (list) => (Array.isArray(list) ? list : []).filter((side) => Object.hasOwn(SIDES, side));
  const met = new Set(known(saved?.met));       // who has been there on that night
  const left = () => visitors(outcome(), karma()).filter((side) => !met.has(side));
  let lodging = Object.hasOwn(LODGINGS, saved?.lodging ?? '') ? saved.lodging : null;   // the bed the player has chosen
  let paid = Object.hasOwn(LODGINGS, saved?.paid ?? '') ? saved.paid : null;            // the one that is paid for
  let slept = !!saved?.slept; let stage = slept ? (sides.joined ? 'done' : 'rested') : sides.joined && !(lodging && paid === lodging && left().length) ? 'done' : lodging && paid === lodging ? 'booked' : 'idle';
  let bought = !!saved?.bought; let refused = !!saved?.refused; let reported = !!saved?.reported;
  let list = []; let here = null; let been = 0; let raided = false;   // who still comes tonight, who is there or at the door, how many have been
  const told = new Set(); const knows = new Set(known(saved?.knows));   // who has answered the question about the work; about whom one has found something out
  let clock = 0; let events = []; let talk = null; let asking = null; let spot = null;   // spot: the step at which one talks
  const emit = (type, more = {}) => events.push({ type, ...more });
  const take = (act) => { events = []; act?.(); return events; };

  function line() { const text = talk.lines[talk.at]; emit('say', { text }); talk.left = readingTime(text) + 0.3; }
  function speak(lines, then = null) { talk = { lines: [lines].flat(), at: 0, left: 0, then }; line(); }
  function goOn() { talk.at += 1; if (talk.at < talk.lines.length) { line(); return; } const { then } = talk; talk = null; then?.(); }
  function ask(text, options) { asking = options; emit('ask', { text, options: options.map(({ text: words, note = '' }) => ({ text: words, note })) }); }
  const leave = () => emit('leave');

  // ---------- joining ----------

  /** `back`: what comes when the player stays where they are after all. */
  function join(side, then, back) {
    const old = sides.leaves(side); const sure = () => { sides.join(side, true); met.add(side); told.clear(); reported = false; emit('joined', { side }); if (slept || !stageOfNight()) stage = 'done'; then(); };
    if (!old) { sure(); return; }
    const { text, yes, no } = leaving(SIDES[old].short, SIDES[side].short); ask(text, [{ text: yes, act: sure }, { text: no, act: back }]);
  }
  const consider = (side, words, then) => ({ text: '我先考慮', note: '之後可以自己去找他們', act: () => { sides.consider(side); emit('sides'); speak(words, then); } });
  const refuse = (side, words, then) => ({ text: '拒絕', act: () => { sides.refuse(side); emit('sides'); speak(words, then); } });

  /** Lu Hengshan and Bai Xiaoman: a question, the terms that follow from the answer, then the offer. */
  function weigh(side, again = false) {
    const words = LINES[side]; const has = { bought: () => bought, knows: () => knows.has(side) && !(side === 'merchants' && bought) };
    ask(again ? words.again : words.ask, words.answers.filter(({ needs, back }) => (!needs || has[needs]()) && !(back && again)).map(({ text, note, points, needs, back, reply }) => ({ text, note: note ?? (needs === 'knows' ? '你打聽過這件事' : ''), act: () => {
      if (back) { speak(reply, () => weigh(side, true)); return; }
      sides.rate(side, !needs || has[needs]() ? POINTS[points] : 0, LODGINGS[lodging]?.opinion ?? 0); emit('sides'); speak(reply, () => offer(side));
    } })));
  }
  function offer(side) {
    const words = LINES[side];
    ask(words.terms[sides.termsOf(side) === 'better' ? 'better' : 'basic'], [{ text: `加入${SIDES[side].short}`, act: () => join(side, () => speak(words.yes, leave), () => offer(side)) }, consider(side, words.think, leave), refuse(side, words.no, leave)]);
  }
  function offerMarket(best = false) {
    ask(MARKET.ask, [
      { text: '我加入。', note: best ? '條件更好' : '', act: () => join('market', () => { sides.rate('market', best ? POINTS.clue : 0); speak(best ? MARKET.best : MARKET.yes, leave); }, () => offerMarket(best)) },
      ...(best ? [] : knows.has('market') ? [{ text: MARKET.clever[0], note: '你打聽過這件事', act: () => { sides.rate('market', POINTS.clue); emit('sides'); speak(MARKET.clever[1], () => offerMarket(true)); } }]
        : told.has('market') ? [] : [{ text: MARKET.more[0], act: () => { told.add('market'); speak(MARKET.more[1], () => offerMarket()); } }]),
      { ...consider('market', MARKET.think, leave), note: '之後要自己去找，條件比較普通' }, refuse('market', MARKET.no, leave),
    ]);
  }
  function visit() {
    if (here === 'market') { speak(MARKET.hello({ outcome: outcome(), inn: lodging === 'inn' }), () => offerMarket()); return; }
    const { hello, main } = LINES[here]; const side = here;
    speak([(sides.joined && hello.joined) || hello[lodging], ...(side === 'order' ? main : [main[outcome()] ?? main.honorable])], () => weigh(side));
  }

  // ---------- after that night: the player goes to them ----------

  /** Would they take the player? Whoever has met them may come back, whatever has become of the karma, but no outlaw; the market takes everybody it has met or would call on. */
  const opens = (side) => !closed() && side !== sides.joined && (!sides.joined || sides.considering.includes(side) || sides.hasLeft(side)) && (side === 'market' ? met.has(side) || visitors(outcome(), karma()).includes(side) : met.has(side) && karma() > TURNED_AWAY);
  function meet(side) {
    if (side === 'market') { meetMarket(); return; }
    const words = LINES[side];
    if (sides.reproach(side)) { emit('sides'); speak(words.cold); return; }
    const { later } = words; const wait = () => { if (!sides.hasLeft(side)) sides.consider(side); emit('sides'); speak(later.think); };
    ask(sides.hasLeft(side) ? words.back : later.ask, [{ text: `加入${SIDES[side].short}`, act: () => join(side, () => { if (side === 'order') reported = true; speak(later.yes); }, wait) }, { text: '再考慮一下', act: wait }]);
  }
  function meetMarket() {
    const { place } = MARKET; const lost = sides.termsOf('market') === 'better' && met.has('market'); if (lost) { sides.lapse('market'); emit('sides'); }
    const wait = () => { sides.consider('market'); emit('sides'); speak(place.think); };
    const put = () => ask(place.ask, [
      { text: '我加入。', act: () => join('market', () => speak(place.yes), wait) },
      ...(told.has('market') ? [] : [{ text: place.more[0], act: () => { told.add('market'); speak(place.more[1], put); } }]),
      { text: '有別的工作嗎？', act: () => emit('work') },   // his quest is open to everybody
      { text: '讓我再想想。', note: '之後還可以再來', act: wait },
    ]);
    speak([...(refused ? [`${ENVOY}「旅宿不收你？沒關係，我們收。」`] : []), met.has('market') ? place.hello : place.fresh, ...(lost ? [place.lost] : [])], put);
  }

  // ---------- the place to sleep ----------

  const stageOfNight = () => ['evening', 'knock', 'visit', 'quiet'].includes(stage);
  const free = () => !!outcome() && !slept && ['idle', 'booked'].includes(stage);   // may the player still choose a bed?
  const mine = () => stage === 'booked' && lodging === 'inn';                       // does the player hold the key of room 3?
  const atNight = () => stageOfNight() && where() === lodging;
  function pick(id) { lodging = id; stage = paid === id ? 'booked' : 'idle'; }
  function pay(col) { if (purse() < col) return false; if (col) emit('pay', { col }); return true; }
  /** Pay for a bed, once. */
  function book(id) { if (paid !== id && !pay(LODGINGS[id].price)) return false; paid = id; pick(id); return true; }
  const backDown = () => { if (been || stage === 'visit') { const camp = lodging === 'camp'; settle(); emit('say', { text: camp ? NARRATION.stayedCamp : NARRATION.stayed }); } else clear('booked'); };   // nobody has been yet: the night begins again
  /** The night is over. */
  const settle = () => { slept = true; clear(sides.joined ? 'done' : 'rested'); emit('time', { hour: 'morning' }); };
  const clear = (to) => { stage = to; list = []; here = null; talk = null; asking = null; };

  /** At the bar: a room for the night, the news, or nothing. */
  function counter(words) {
    const { room, news } = PRICES;
    ask(words, [
      ...(mine() ? [] : [{ text: '我想要一間房。', note: paid === 'inn' ? '已經付過錢了' : purse() < room ? `一晚 ${inCol(room)}，你的錢不夠` : `一晚 ${inCol(room)}`, act: () => { speak(book('inn') ? HOST.room : HOST.poor); } }]),
      bought ? { text: '剛才的消息，可以再說一次嗎？', act: () => speak(paidNews(visitors(outcome(), karma())), () => counter(HOST.more)) } : { text: '今晚有什麼消息？', act: () => ask(HOST.offer, [
        ...(purse() >= news ? [{ text: `付 ${inCol(news)}`, note: '聽清楚一點', act: () => { if (!pay(news)) return; bought = true; const who = visitors(outcome(), karma()); for (const side of who) knows.add(side); speak(paidNews(who), () => counter(HOST.more)); } }] : []),
        { text: '聽免費的', note: '不用錢', act: () => speak(HOST.free) },
        { text: '不用了，謝謝', act: () => counter(HOST.more) },
      ]) },
      { text: '沒事，我只是看看。', act: () => {} },
    ]);
  }
  function sleep() {
    const { morning, raided: bad } = LODGINGS[lodging]; const words = raided ? bad : morning;
    settle(); emit(lodging === 'inn' ? 'downstairs' : 'wake'); emit('say', { text: words });
  }

  const steps = {
    linmo: {
      label: () => null,         // the page has the prompt to talk to him
      use() {
        ask(lodging ? LIN_MO_SAYS.ask : LIN_MO_SAYS.first, [...Object.entries(LODGINGS).map(([id, { name, about }]) => ({ text: name, note: `${priceTag(id)}。${about}`, act: () => { pick(id); speak(LIN_MO_SAYS.go[id]); } })), { text: '讓我想一想', act: () => speak(LIN_MO_SAYS.later) }]);
      },
    },
    bar: {
      label: () => ['與白小滿交談', 'Talk to Bai Xiaoman'],
      use() {
        if (!outcome()) return speak(HOST.before);
        if (sides.joined === 'merchants') return speak(HOST.merchants);
        if (!slept && !sides.joined) { if (karma() <= TURNED_AWAY) { refused = true; if (lodging === 'inn') lodging = null; return speak(HOST.away); } return counter(stage === 'idle' ? HOST.hello[outcome()] : HOST.again); }
        if (opens('merchants')) return meet('merchants');
        return speak(sides.joined ? HOST[sides.joined] : karma() > TURNED_AWAY ? HOST.idle : HOST.away);   // no more rooms and news: they would be of no use
      },
    },
    board: { label: () => ['看佈告欄', 'Read the notice board'], use() { emit('board'); } },
    ...Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`room-${n}`, {
      label: () => (n === MY_ROOM && mine() ? [`用鑰匙打開 ${n} 號房`, `Unlock room ${n}`] : [`${n} 號房`, `Room ${n}`]),
      use() { if (n !== MY_ROOM) speak(DOORS[n]); else if (mine()) emit('upstairs'); else speak(slept && lodging === 'inn' ? MINE.left : MINE.shut); },
    }])),
    door: {                      // of the place where the player sleeps
      label: () => (!atNight() || stage === 'visit' ? null : stage === 'knock' && siteOf(here) === 'door' ? ['開門', 'Open the door'] : ['離開房間', 'Leave the room']),
      use() { if (stage === 'knock' && siteOf(here) === 'door') return open(); if (stage === 'evening' && been) return speak(NARRATION.more); const inn = lodging === 'inn'; backDown(); return emit(inn ? 'landing' : 'outside'); },
    },
    window: { label: () => (stage === 'knock' && siteOf(here) === 'window' ? ['開窗', 'Open the window'] : null), use: open },
    bed: {
      label() {
        const id = where(); if (!id) return null; if (stage === 'quiet' && atNight()) return ['睡覺', 'Sleep'];
        return id !== 'inn' && free() ? [`在${LODGINGS[id].name}過夜（${paid === id ? '已付錢' : priceTag(id)}）`, `Sleep here: ${LODGINGS[id].price} Col`] : null;
      },
      use() { if (stage === 'quiet') return sleep(); return book(where()) ? emit('bed') : speak(NARRATION.poor); },
    },
    // Whom the inn turns away finds the black market waiting; nobody is left without a side to join.
    messenger: { label: () => ['與傳令暗使交談', 'Talk to the messenger'], use: () => meet('market') },
    officer: { label: () => ['與陸衡山交談', 'Talk to Lu Hengshan'], use() { if (sides.joined !== 'order') return meet('order'); speak(HALL[reported ? 1 : 0]); reported = true; } },
  };
  /** How that side comes to the place where the player sleeps. */
  const siteOf = (side) => { const { visitor } = LODGINGS[lodging]; return visitor === 'inn' ? SIDES[side].at : visitor; };
  function open() { stage = 'visit'; talk = null; emit('open', { side: here, at: siteOf(here) }); }
  const serves = {
    messenger: () => sides.joined !== 'market' && ((refused && karma() <= TURNED_AWAY) || ((slept || !!sides.joined) && opens('market'))),
    officer: () => !caseOpen() && karma() > TURNED_AWAY && (sides.joined === 'order' || ((slept || !!sides.joined) && opens('order'))),
    linmo: free,
  };
  /** Where one can still say yes, after the night. */
  const offers = () => {
    if (sides.joined || !slept) return [];
    const thinking = sides.considering.filter(opens); const all = thinking.length ? thinking : Object.keys(SIDES).filter((side) => side === 'market' && opens(side) && !met.has(side));   // whoever has said no to all is left in peace
    return all.filter((side) => side !== 'order' || !caseOpen()).map((side) => ({ side, ...PLACES_OF_WORK[side] }));
  };

  return {
    sides, get stage() { return stage; }, get side() { return sides.joined; }, get won() { return sides.better; }, get lodging() { return lodging; },
    /** Does the player know what troubles this side? */ knows: (who) => knows.has(who), get bought() { return bought; }, get here() { return here; },
    /** Who will come tonight, so that they can be loaded in time. */
    get expected() { return left(); },
    get offers() { return offers(); },
    /** Is there still a bed to choose? */ get free() { return free(); },
    has: (step) => Object.hasOwn(steps, step) && (serves[step]?.() ?? true),
    label(step) { if (asking) return null; const words = steps[step].label(); return words && { zh: words[0], en: words[1] }; },
    use: (step) => take(() => { spot = step; steps[step].use(); }),
    /** Is somebody speaking (F goes on), or is an answer wanted? */
    get speaking() { return !!talk && (stage === 'visit' || !!talk.then || talk.lines.length > 1); }, get asking() { return !!asking; },
    /** While this holds nobody swings a sword. */
    get occupied() { return stage === 'visit' || !!asking; },
    /** Is the player at the place where the night is spent, between dusk and dawn? */ get dark() { return stageOfNight(); },
    next: () => take(() => { if (talk) goOn(); }),
    choose: (n) => take(() => { const one = asking?.[n]; if (!one) return; asking = null; emit('answered'); one.act(); }),
    /** The player walked off in the middle of a talk. */
    walkOff: () => take(() => { if (stage === 'visit') return; if (asking) emit('answered'); asking = null; talk = null; spot = null; }),
    get spot() { return talk || asking ? spot : null; },
    /** The player lies down where they sleep, and it gets dark. */
    enterRoom: () => take(() => {
      list = left(); here = null; been = 0; clock = WAIT.first; talk = null; asking = null; raided = rng() < LODGINGS[lodging].raid;
      stage = list.length ? 'evening' : 'quiet'; emit('time', { hour: 'night' }); emit('say', { text: LODGINGS[lodging].night });
    }),
    /** Out of there without the door: from the camp, or when something went wrong. */
    leaveRoom: () => take(() => { if (!stageOfNight()) return; if (asking) emit('answered'); backDown(); }),
    /** The visitor stands before the player / is gone again. */
    arrived: () => take(visit),
    gone: () => take(() => { met.add(here); here = null; been += 1; emit('sides'); if (list.length) { stage = 'evening'; clock = WAIT.next; } else { stage = 'quiet'; emit('say', { text: NARRATION.quiet }); } }),
    tick: (dt) => take(() => {
      if (talk && (talk.left -= dt) <= 0) goOn();
      if (stage !== 'evening' && stage !== 'knock') return;
      clock -= dt; if (clock > 0) return;
      const first = stage === 'evening'; if (first) { stage = 'knock'; here = list.shift(); }
      const at = siteOf(here); clock = WAIT.again;
      if (at === 'walk') { emit('say', { text: NARRATION.walk[lodging] }); open(); return; }   // no door to open
      emit('knock', { at }); if (first) emit('say', { text: at === 'window' ? NARRATION.window : been ? NARRATION.nextDoor : NARRATION.door });
    }),
    /** A notice has been read; `clue` as in quests/notices.js. */
    read(clue) { if (clue) knows.add(clue); },
    /** What the shared save keeps. In the middle of the night: who has been has been, the rest come when the player lies down again. */
    save: () => ({ lodging, paid, slept, met: [...met], knows: [...knows], bought, refused, reported, sides: sides.save() }),
    /** Where to go now, { room, step, at }, or null: nowhere. `room` null = outdoors, there `at` says where; 'linmo' stands where he stands. */
    get target() {
      const at = (room, step) => ({ room, step, at: null }); const bed = () => (lodging === 'camp' ? { room: null, step: 'bed', at: CAMP_REST } : at(LODGINGS[lodging].room, 'bed'));
      if (stage === 'knock') return siteOf(here) === 'walk' ? null : at(LODGINGS[lodging].room, siteOf(here)); if (stage === 'quiet') return bed(); if (stage === 'evening' || stage === 'visit') return null;
      const joined = stage !== 'booked' && sides.joined; if (joined === 'order') return reported ? null : at('garrison-hall', 'officer'); if (joined === 'market') return tunnel() ? null : at('black-market', 'messenger');
      if (joined || !outcome()) return null;
      if (stage === 'rested') { const [one] = offers(); return one ? at(one.room, one.step) : null; }
      if (refused && !lodging && karma() <= TURNED_AWAY) return at('black-market', 'messenger');
      if (!lodging) return { room: null, step: 'linmo', at: null };
      return lodging !== 'inn' ? bed() : stage === 'booked' ? at('inn-upstairs', `room-${MY_ROOM}`) : at('greystone-inn', 'bar');
    },
    /** What to do next, one line for the page; '' = nothing. */
    get goal() {
      const tonight = { evening: '等一等。', knock: here && siteOf(here) === 'window' ? '有人敲窗戶，去看看。' : '有人敲門，去開門。', visit: '', quiet: '回到床邊睡覺。' }[stage]; if (tonight != null) return tonight;
      const joined = stage !== 'booked' && sides.joined; if (joined === 'order') return reported ? '' : '到要塞的駐軍大廳找陸衡山。'; if (joined === 'market') return tunnel() ? '' : '到地下黑市最裡面，找傳令暗使。';
      if (joined || !outcome()) return '';
      if (stage === 'rested') return offers()[0]?.goal ?? '';
      if (refused && !lodging && karma() <= TURNED_AWAY) return '旅宿不收你。去地下黑市最裡面，找傳令暗使。';
      if (!lodging) return '問林默今晚可以住哪裡。';
      return stage !== 'booked' ? goThere(lodging) : lodging === 'inn' ? `上二樓，打開 ${MY_ROOM} 號房，休息到晚上。` : `回到${LODGINGS[lodging].name}休息。`;
    },
  };
}
export { lodgingOfRoom, SIDES };

/** For the journal: [state, text]. */
const GOT = {
  order: { better: '武庫的武器打九折，你還拿到一枚巡邏徽章。', basic: '先從一般的任務開始。', none: '之前的徽章和折扣已經沒有了。' },
  merchants: { better: '補給品打八五折，你還拿到一份稀有採集點的地圖。', basic: '補給品打九五折。', none: '之前的優惠已經沒有了。' },
  market: { better: '你拿到了黑市通行印信。', basic: '先從一般的委託做起。', none: '之前的通行印信已經沒有了。' },
};
export function nightNote({ night, side, terms = 'basic', outcome, lodging = null, thinking = 0 }) {
  if (side) return ['已決定', `你加入了${SIDES[side].zh}。${GOT[side][terms]}`];
  if (!outcome) return ['尚未開始', '先贏一場試劍會。看你怎麼贏，晚上會有不同的勢力來找你。'];
  if (night === 'rested') return thinking ? ['還沒決定', '你還在考慮要加入哪一邊。他們不會再來了，想加入的話，就自己去找他們。'] : ['沒有加入', '你沒有加入任何一邊。'];
  return ['進行中', lodging ? `今晚住${LODGINGS[lodging].name}（${priceTag(lodging)}）。天黑以後會有人來找你。` : '今晚要找個地方睡。問問演武場的林默，鎮上有四個地方可以住。'];
}
