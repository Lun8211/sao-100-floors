// The daily board: three cards a day drawn from hand-written templates, taken, done and handed in at the board. No DOM and no Three.js here.
// The dialogue it shows has the shape of the story's dialog (title, text, note, skip, next, choices), so the HUD draws it like any other.
import { keys } from './store.js';
import { types, perDay, changeHour, exp, spots, givers, templates, names, kinds, routeNames, starter, gameTypes, needsGames, grades } from './board-data.js';
import { minigames as gamesOn } from './minigame-flag.js';
import { inHours, zoneNames } from './life.js';
import { items } from './drops-data.js';
import { consumables } from './shop-data.js';
import { defineQuests, createQuestLog } from '../../shared/quest-log/quest-log.js';

// Every template is one hand-written quest of the shared quest log (#414): accept, done, hand in. The log keeps only
// "accepted" and "reward claimed once"; the day's draw and its progress stay in floor-024:board.
export const questId = template => 'board-'+template;
const steps = ['accept','complete','deliver'];
export const boardQuests = defineQuests(Object.entries(templates).map(([id,t]) => ({floor:24,id:questId(id),title:t.title,steps:steps.map(id => ({id})),reward:{id}})));
// Kept inside this floor's save (which takes only floor-024 keys) until the shared save of #386 holds the log's own key.
// `pay(text)`: may write the log's text itself, together with what is paid for it; true when it has.
export const createBoardLog = (store, pay = () => false) => createQuestLog({quests:boardQuests,memoryOnly:!store,key:keys.questLog,
  storage:store ? {getItem:key => store.getItem(key),setItem(key, text) { if (!pay(text)) store.setItem(key,text); }} : null});

const itemName = id => items[id]?.[0] ?? consumables[id]?.name ?? id;

const hours = 3600e3, near = 6; // metres from the end of a road that counts as having reached it

// The game day has no midnight: it turns at 04:00 local time, and the same day always gives the same draw.
export function dayKey(date) {
  const d = new Date(date.getTime()-changeHour*hours), two = n => String(n).padStart(2,'0');
  return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate());
}
function seeded(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h^c.charCodeAt(0),16777619);
  return () => {
    h = (h+0x6D2B79F5)|0;
    let t = Math.imul(h^h>>>15,1|h);
    t = t+Math.imul(t^t>>>7,61|t)^t;
    return ((t^t>>>14)>>>0)/4294967296;
  };
}
// Which cards a day holds: at most one of each type; only the template and its parameters are chosen.
// `games`: the shared minigames are on; without them the fishing and brewing kinds are left out before the shuffle, so the old draws stay.
export function draw(key, available = () => true, games = false) {
  const random = seeded('floor-024:'+key), pool = Object.keys(types).filter(t => games || !gameTypes.includes(t));
  for (let i = pool.length-1; i > 0; i--) { const j = Math.floor(random()*(i+1)); [pool[i],pool[j]] = [pool[j],pool[i]]; }
  const cards = [];
  for (const type of pool) {
    if (cards.length >= perDay) break;
    const ids = Object.keys(templates).filter(id => templates[id].type === type && !templates[id].starter && (games || !needsGames(templates[id])) && available(templates[id]));
    if (!ids.length) continue;
    const template = ids[Math.floor(random()*ids.length)], t = templates[template], params = {};
    if (t.options) {
      const choices = Object.keys(t.options), option = choices[Math.floor(random()*choices.length)], {type:_,...rest} = t.options[option];
      Object.assign(params,{option},rest);
    } else {
      for (const [name,list] of Object.entries(t.params)) {
        if (name === 'count') params.count = list[0]+Math.floor(random()*(list[1]-list[0]+1));
        else if (name !== 'who') params[name] = list[Math.floor(random()*list.length)];
      }
      // Some people are asked, each only once.
      if (t.params.who) {
        const left = [...t.params.who];
        params.who = [];
        while (params.who.length < params.count) params.who.push(left.splice(Math.floor(random()*left.length),1)[0]);
      }
    }
    cards.push({template,params,state:'open',progress:{}});
  }
  return cards;
}

const valid = card => card && templates[card.template] && card.params && ['open','taken','done'].includes(card.state) && card.progress && typeof card.progress === 'object'
  && (!templates[card.template].options || templates[card.template].options[card.params.option])
  && (!(templates[card.template].params?.who) || Array.isArray(card.params.who));
// Cards drawn under another set of templates are dropped and the day is drawn again.
const kindOf = card => { const t = templates[card.template]; return t.options ? t.options[card.params.option].type : t.type; };

// `ctx`: store, bag, grant({exp,item,col,late}) -> true, owed(the same) -> what grant will leave in the save (names and texts), ends(routeId) -> [[x,y],[x,y]] in map metres, sfx.play(id), now() -> Date.
export function createBoard(ctx) {
  const {store,bag,grant,sfx} = ctx, now = ctx.now ?? (() => new Date());
  let day = '', cards = [], legacy = [], unpaid = [], locked = false, warning = '', screen = null, shown = null, clock = 0, settled = Promise.resolve(), pending = false;
  // The reward and the note that it was paid go into the save in one write: closed in between, or stopped by another tab, neither is there.
  let owing = null; // {id, reward, paid}
  const claimedIn = (text, id) => Boolean(JSON.parse(text ?? 'null')?.quests?.['f024:'+questId(id)]?.claimed);
  function pay(text) {
    if (!owing || owing.paid || !store.setItems || !ctx.owed || !claimedIn(text,owing.id) || claimedIn(store.getItem(keys.questLog),owing.id)) return false;
    store.setItems({[keys.questLog]:text,...ctx.owed(owing.reward)});
    owing.paid = true;
    grant(owing.reward); // at once, before anything else can change the Col
    return true;
  }
  const log = ctx.log ?? createBoardLog(store,pay);
  // Rewards claimed in the log; until the one-time migration below has run, the old save's list counts too.
  const isClaimed = id => legacy.includes(id) || log.state(24,questId(id)) === 'done';
  // Walks a quest up to (but not past) `upto` steps; the log only moves forward, so a repeat is harmless.
  async function reach(id, upto) {
    const q = questId(id);
    await log.accept(24,q);
    for (const step of steps.slice(0,upto)) if (log.next(24,q)?.id === step) await log.advance(24,q,step);
  }
  // `ctx.games()`: the shared minigames have loaded (main.js passes life.on). Until then, and for good when the import fails, the day is
  // drawn as with the flag off; once they load, an untouched draw of today is drawn again with the new kinds (rearm).
  const games = () => (typeof ctx.games === 'function' ? Boolean(ctx.games()) : ctx.games ?? gamesOn);
  let drawnWith = null;
  // The sluice water opens only once the guardian is down.
  const available = t => (t.zone !== 'sluice' || Boolean(ctx.bossDown?.())) && (!t.params?.route || t.params.route.some(id => ctx.ends?.(id))) && (t.needs ?? []).every(id => ctx.places?.(id) ?? true);
  try {
    const raw = store?.getItem(keys.board) ?? null;
    if (raw !== null) {
      const data = JSON.parse(raw);
      if (data?.version !== 1 || typeof data.day !== 'string' || !Array.isArray(data.cards) || (data.claimed !== undefined && !Array.isArray(data.claimed))) throw Error();
      ({day} = data);
      cards = data.cards.filter(valid);
      legacy = (data.claimed ?? []).filter(id => templates[id]);
      unpaid = Array.isArray(data.unpaid) ? data.unpaid.filter(id => templates[id]) : [];
      if (cards.length !== data.cards.length) { cards = []; day = ''; }
    }
  } catch { locked = true; warning = '任務板紀錄無法讀取，已保留原資料'; }
  function save() {
    if (locked) return;
    try { store?.setItem(keys.board,JSON.stringify({version:1,day,cards,...(legacy.length ? {claimed:legacy} : {}),...(unpaid.length ? {unpaid} : {})})); } catch { warning = '本次任務板進度未保存'; }
  }
  // A new day replaces the cards. A clock set back keeps the last draw.
  function sync() {
    const today = dayKey(now());
    if (day && today <= day) return;
    day = today;
    const first = cards.find(c => c.template === starter && c.state !== 'done');
    drawnWith = games();
    cards = [...(first ? [first] : []),...draw(today,available,drawnWith)];
    save();
  }
  // The starter card leads the list until it has been claimed; once handed in it leaves at the next look at the board.
  function welcome() {
    const at = cards.findIndex(c => c.template === starter);
    if (isClaimed(starter)) { if (at >= 0 && cards[at].state === 'done') { cards.splice(at,1); save(); } return; }
    if (at < 0 && !unpaid.includes(starter)) { cards.unshift({template:starter,params:{who:['board'],count:1},state:'open',progress:{}}); save(); }
  }
  // Handed in, and the page was closed before the reward was settled. Looked for before a new day takes the cards away, and kept in the save until paid.
  const noted = unpaid.length;
  unpaid = [...new Set([...unpaid,...cards.filter(c => c.state === 'done' && log.state(24,questId(c.template)) !== 'unknown').map(c => c.template)])].filter(id => !isClaimed(id));
  if (unpaid.length < noted) save();
  sync();
  welcome();
  // One-time migration of a save from before the quest log: its claimed rewards are marked claimed in the log (the reward
  // itself is thrown away, it was paid back then) and its taken cards are marked accepted. The old list is dropped only
  // once every claim is in the log; if the log cannot be written it stays and keeps counting.
  if (!locked) settled = (async () => {
    for (const card of cards) if (card.state !== 'open') await reach(card.template,1);
    for (const id of legacy) { await reach(id,steps.length); if (log.state(24,questId(id)) !== 'done') await log.claim(24,questId(id)); }
    const left = legacy.filter(id => log.state(24,questId(id)) !== 'done');
    if (left.length !== legacy.length) { legacy = left; save(); }
    for (const id of [...unpaid]) {
      await settle(id,true);
      if (isClaimed(id)) { unpaid = unpaid.filter(other => other !== id); save(); }
    }
  })();
  // Called once the import has settled (main.js): an untouched draw of today follows whether the minigames are there. A failed import
  // takes the fishing and brewing cards off again; a loaded one adds them. Taken or handed-in cards are never redrawn.
  function rearm() {
    const want = games(), has = cards.some(c => needsGames(templates[c.template]));
    if (cards.some(c => c.state !== 'open' && c.template !== starter)) return false;
    if (want ? drawnWith === true : !has) return false;
    const first = cards.find(c => c.template === starter);
    drawnWith = want;
    cards = [...(first ? [first] : []),...draw(day,available,want)];
    save();
    return true;
  }
  const spec = card => templates[card.template];
  const need = card => card.params.count ?? 1;
  const ready = card => {
    const p = card.progress, type = kindOf(card);
    if (type === 'patrol') return Boolean(p.a && p.b);
    if (type === 'talk') return card.params.who.every(id => p.told?.includes(id));
    if (type === 'search') return Boolean(p.found);
    if (type === 'collect') return bag.count(card.params.item) >= need(card);
    if (type === 'gather' || type === 'fish' || type === 'alchemy') return (p.n ?? 0) >= need(card) && bag.count(card.params.item) >= need(card);
    return (p.n ?? 0) >= need(card);
  };
  const good = (card, quality) => !spec(card).minQuality || grades.indexOf(quality) >= grades.indexOf(spec(card).minQuality);
  const taken = type => cards.filter(c => c.state === 'taken' && kindOf(c) === type);
  function goal(card) {
    const type = kindOf(card), p = card.params, d = card.progress;
    if (type === 'patrol') return '走到「'+(routeNames[p.route] ?? p.route)+'」的兩端（'+(d.a ? '一端到了' : '還沒到')+'、'+(d.b ? '另一端到了' : '還沒到')+'）';
    if (type === 'talk') return '和'+p.who.map(id => names[id]).join('、')+'說話（已問 '+(d.told?.length ?? 0)+'/'+p.who.length+'）';
    if (type === 'search') return '到'+spots[p.spot].area+'，調查'+spots[p.spot].label.replace('查看','')+(d.found ? '（已調查）' : '');
    if (type === 'gather') return '親手採集'+itemName(p.item)+' ×'+need(card)+(spec(card).night ? '（夜間）' : '')+(spec(card).low ? '（退水時）' : '')+'（已採 '+Math.min(d.n ?? 0,need(card))+'，背包現有 '+bag.count(p.item)+'）';
    if (type === 'fish') return '在'+(zoneNames[spec(card).zone] ?? '')+'親手釣到'+itemName(p.item)+' ×'+need(card)+'（'+spec(card).hours.join('–')+' 時）（已釣 '+Math.min(d.n ?? 0,need(card))+'，背包現有 '+bag.count(p.item)+'）';
    if (type === 'alchemy') return spec(card).goal+'（已調 '+Math.min(d.n ?? 0,need(card))+'，背包現有 '+bag.count(p.item)+'）';
    if (type === 'collect') return '準備'+itemName(p.item)+' ×'+need(card)+'（背包現有 '+bag.count(p.item)+'）';
    return '擊敗'+kinds[p.kind]+' ×'+need(card)+'（已擊敗 '+Math.min(d.n ?? 0,need(card))+'）';
  }
  // Every commission is handed in at the board itself (層主 decision: one place for all hand-ins).
  const atBoard = () => true;
  const where = card => { if (atBoard(card)) return '任務板'; const g = givers[spec(card).giver]; return g.area+'的'+g.name; };
  const text = reward => reward.col+' Col、經驗值 '+exp+'、'+[[reward.item,reward.n ?? 1],...Object.entries(reward.more ?? {})].map(([id,n]) => itemName(id)+' ×'+n).join('、');
  const rewardText = card => {
    const {reward} = spec(card);
    return isClaimed(card.template) ? '此委託已領過獎勵，仍可交件' : text(reward);
  };
  const mark = card => card.state === 'done' ? '已交件' : card.state === 'taken' ? (ready(card) ? '可交件' : '進行中') : '未接';
  function progress(type, change) {
    let any = false;
    for (const card of taken(type)) if (!ready(card) && change(card)) any = true;
    if (any) save();
  }
  // Pays a template once: true when it was paid now. The piece of the reward is in the bag already. `late`: handed in at an earlier visit.
  async function settle(id, late = false) {
    const {reward} = templates[id];
    await reach(id,steps.length);
    const due = owing = {id,reward:{exp,item:reward.item,col:reward.col,late},paid:false};
    try {
      const got = await log.claim(24,questId(id));
      if (got && !due.paid) grant(due.reward);
      return Boolean(got) || due.paid;
    } finally { owing = null; }
  }
  // Handing in: the card is done at once; the reward waits for the log's claim(), which pays a template once across
  // reloads and tabs. A null claim (already paid, or the log cannot be saved) gives the items back and says why.
  function finish(card) {
    const {reward} = spec(card), first = !isClaimed(card.template), all = [[reward.item,reward.n ?? 1],...Object.entries(reward.more ?? {})], put = [];
    if (first) for (const [id,n] of all) {
      if (!bag.add(id,n)) { for (const [b,m] of put) bag.remove(b,m); shown = '背包已滿，騰出位置再來交件。'; return; }
      put.push([id,n]);
    }
    if (['collect','gather','fish','alchemy'].includes(kindOf(card))) bag.remove(card.params.item,need(card));
    card.state = 'done';
    save();
    sfx?.play('quest-complete');
    const said = givers[spec(card).giver].name+'：「'+spec(card).done+'」';
    if (!first) { shown = said+'\n（已領過獎勵）'; return; }
    shown = said+'\n報酬確認中…'; pending = true;
    settled = settled.then(async () => {
      if (await settle(card.template)) { shown = said+'\n獲得 '+text(reward); return; }
      for (const [b,m] of put) bag.remove(b,m);
      shown = said+'\n'+(log.state(24,questId(card.template)) === 'done' ? '這份委託的報酬已經領過了，不會重複發放。' : '委託紀錄暫時無法保存，這次先不發報酬，稍後再試。');
      if (log.state(24,questId(card.template)) !== 'done') card.state = 'taken', save();
    }).finally(() => { pending = false; });
  }
  function setScreen(next) { screen = next; sfx?.play('quest-page'); }
  return {
    get day() { return day; },
    get warning() { return warning; },
    get cards() { return cards; },
    get claimed() { return Object.keys(templates).filter(isClaimed); },
    // Resolves once the reward of the last hand-in (and the save migration) has been settled with the quest log.
    get settled() { return settled; },
    log,
    get opened() { return screen !== null; },
    rearm,
    describe:card => ({title:spec(card).title,type:spec(card).type,state:card.state,goal:goal(card),ready:ready(card),reward:rewardText(card)}),
    update(dt) { clock += dt; if (clock >= 5) { clock = 0; if (screen === null) sync(); } },
    // Spots to look at for the search cards in hand.
    // Where to look for the search cards in hand, and where a finished card is handed back to whoever gave it.
    spots() {
      const looks = taken('search').filter(c => !c.progress.found).map(c => ({name:'search:'+c.params.spot,center:spots[c.params.spot].center,reach:spots[c.params.spot].reach,label:spots[c.params.spot].label}));
      const hands = cards.flatMap((c,i) => c.state === 'taken' && ready(c) && !atBoard(c) ? [{name:'deliver:'+i,center:givers[spec(c).giver].center,reach:givers[spec(c).giver].reach,label:'向'+givers[spec(c).giver].name+'交件：'+spec(c).title}] : []);
      return [...looks,...hands];
    },
    // A finished card is handed in to its giver; the dialogue closes with the answer.
    deliver(name) {
      const i = Number(name.replace('deliver:','')), card = cards[i];
      if (!card || card.state !== 'taken' || !ready(card) || atBoard(card) || screen !== null) return false;
      screen = {card:i,remote:true};
      finish(card);
      return true;
    },
    found(name) {
      const spot = name.replace('search:','');
      progress('search',card => card.params.spot === spot && (card.progress.found = true));
      sfx?.play('quest-complete');
    },
    // The player stands here (map metres). Both ends of a road have to be reached after the card was taken.
    visit(x, y) {
      progress('patrol',card => {
        const ends = ctx.ends?.(card.params.route);
        if (!ends) return false;
        let changed = false;
        for (const [flag,[ex,ey]] of [['a',ends[0]],['b',ends[1]]]) if (!card.progress[flag] && Math.hypot(x-ex,y-ey) <= near) { card.progress[flag] = true; changed = true; }
        return changed;
      });
    },
    talked(id) { progress('talk',card => card.params.who.includes(id) && !card.progress.told?.includes(id) && (card.progress.told = [...(card.progress.told ?? []),id])); },
    // A herb was picked (not bought): counts for the cards taken before it, when the hour or the water asked for fits.
    picked(item, {night = false,low = false,quality = null} = {}) { progress('gather',card => card.params.item === item && (!spec(card).night || night) && (!spec(card).low || low) && good(card,quality) && (card.progress.n = (card.progress.n ?? 0)+1)); },
    // A fish caught after the card was taken, at the card's water, hour and weather.
    caught(item, {zone,hours:h,weather} = {}) { progress('fish',card => { const t = spec(card); return card.params.item === item && t.zone === zone && inHours(h,t.hours) && t.weather.includes(weather) && (card.progress.n = (card.progress.n ?? 0)+1); }); },
    // A bottle brewed (success only) after the card was taken.
    brewed(item, {quality = null,night = false} = {}) { progress('alchemy',card => card.params.item === item && (!spec(card).night || night) && good(card,quality) && (card.progress.n = (card.progress.n ?? 0)+1)); },
    killed(kind) { progress('defeat',card => card.params.kind === kind && (card.progress.n = (card.progress.n ?? 0)+1)); },
    open() { sync(); welcome(); this.talked('board'); screen = 'list'; shown = null; sfx?.play('quest-page'); },
    close() { screen = null; },
    view() {
      if (screen === null) return null;
      if (screen === 'list') {
        return {title:'任務板',text:'今日委託（'+day+'，每日 04:00 換單）\n'+cards.map(c => '・'+spec(c).title+'　'+mark(c)).join('\n'),
          note:'主線委託另列，同一委託的獎勵只領一次',chart:false,skip:true,next:'',
          choices:[...cards.map((c,i) => ({label:'「'+mark(c)+'」'+spec(c).title,to:'card:'+i})),{label:'主線委託紀錄',to:'main'},...(ctx.festival?.() ? [{label:'年末委託',to:'festival'}] : []),{label:'離開',to:'leave'}]};
      }
      if (shown) return {title:'任務板',text:shown,note:'',chart:false,skip:true,next:'返回',choices:[]};
      const card = cards[screen.card], s = spec(card);
      const choices = [];
      if (card.state === 'open') choices.push({label:'接取',to:'accept'});
      if (card.state === 'taken' && ready(card) && atBoard(card)) choices.push({label:'交件',to:'deliver'});
      choices.push({label:'返回',to:'list'});
      return {title:s.title+'（'+types[s.type]+'）',text:givers[s.giver].name+'：「'+s.ask+'」\n目標：'+goal(card)+'\n報酬：'+rewardText(card)+(card.state === 'done' ? '\n已交件' : card.state === 'taken' ? '\n完成後到'+where(card)+'交件' : ''),
        note:'',chart:false,skip:true,next:'',choices};
    },
    advance() {
      if (!shown) return false;
      if (pending) return true;
      shown = null; screen = screen.remote ? null : 'list';
      return true;
    },
    // Returns 'main' when the player asks for the story's own board.
    choose(to) {
      if (screen === null || shown) return false;
      if (to === 'leave') { screen = null; return true; }
      if (to === 'main') { screen = null; return 'main'; }
      if (to === 'festival' && ctx.festival?.()) { screen = null; return 'festival'; }
      if (to === 'list') { setScreen('list'); return true; }
      if (to.startsWith('card:') && screen === 'list') {
        const i = Number(to.slice(5));
        if (!cards[i]) return false;
        setScreen({card:i});
        return true;
      }
      const card = screen?.card !== undefined ? cards[screen.card] : null;
      if (!card) return false;
      if (to === 'accept' && card.state === 'open') {
        card.state = 'taken';
        card.progress = {};
        save();
        settled = settled.then(() => reach(card.template,1));
        sfx?.play('quest-accept');
        return true;
      }
      if (to === 'deliver' && card.state === 'taken' && ready(card) && atBoard(card)) { finish(card); return true; }
      return false;

    },
    skip() { screen = null; shown = null; return true; }
  };
}
