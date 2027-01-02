// 支線的執行：把話題接進對話、插旗、送貨計時、回報和領獎。規則在 side-plan.js，模型在 side-props.js。
import { zoneOf } from './walk.js';
import { errand } from './errand.js';
import { spots } from './story.js';
import { hunting, joined, ladder, places, plotKeepsakes, plotPlace, crafts, dawn, quota, runner, stocked, supplyIds } from './plot-plan.js';
import { here } from './rooms-plan.js';
import { indoors, put } from './spire-plan.js';
import { phrase } from './market-tune.js';
import { who } from './spire-words.js';
import { LOG, RISE, SLOPE, kindsOf, leftOf, relay, routes, rush, settled, sideGoals, sideQuests, sideStage, sideTitles, spikes, topicsOf, untouched, weave } from './side-plan.js';

const { hypot, ceil, max } = Math;
const gap = (o, at) => hypot(o.x - at.x, o.z - at.z);
const stepsOf = Object.fromEntries([...sideQuests.values()].map((q) => [q.id, q.steps.map((s) => s.id)]));
const reward = Object.fromEntries([...sideQuests.values()].map((q) => [q.id, q.reward.col]));
// 沒有錢、只有東西的支線，領完說什麼。
const endings = {
  'side-amber-crate': ['取得 五梭銅別針', 'Received: Five-Shuttle Bronze Lapel Pin'],
  'side-fifth-morning': ['窗台上的銅匣是你的了', 'The brass box on the sill is yours'],
};
const HIGH = 'cons_f043_potion_high',
  GROUP = 'cons_f043_guild_teleport';
const money = (n) => n.toLocaleString('en-US');
// 洛安忙著主線的這幾步，先不談支線。
const hauling = ['win-ambers', 'forge-bracers', 'ram-gate', 'slay-gengjun', 'read-plate'];

// 住宿：望塔客房整修全部，通鋪三成。睡飽以後的經驗加成。
const stay = { loft: { col: 2200, mend: 1 }, bunk: { col: 900, mend: 0.3 } };
export const nap = { gain: 1.15, seconds: 900 };
const craftNames = { smithing: ['砥石', 'whetstones'], alchemy: ['解毒劑', 'antidotes'], cooking: ['行軍乾糧', 'field rations'] };
// host：shared()、tell(zh, en)、ring(name, o)、stage()、formal、now()、hour()、turn(時段)、play(小遊戲)、duel()、
// go(房間)、pass(地點) 黑幕換位置、eat() 吃一塊蜜餅、mend() 補滿生命、menu() 打開背包、peer(鏡頭)、bell(hz)、flute(hz, len)、pay(柯爾)、restore(幾成)。
export function createSide(host) {
  let since = null,
    late = false,
    busy = false,
    creak = 0,
    // 手上的客房鑰匙、睡飽到什麼時候、這一趟領過多少工錢、那個清晨演到第幾秒。
    key = false,
    fresh = -1,
    scene = null,
    wanted = false;
  const shared = () => host.shared(),
    state = () => shared()?.side ?? untouched(),
    step = (id) => errand.side.stage(id);
  function context() {
    const s = shared();
    if (!s) return null;
    return { stage: host.stage(), lit: s.lit, side: state(), step, kinds: kindsOf(s), fork: s.spire.fork, open: s.lit.length === 5, hauling: hauling.includes(host.stage()), cleared: !!s.spire.cleared, hour: host.hour(), noon: host.noon?.() ?? false, key: key || !!s.spire.cleared, owned: Object.keys(s.rack?.owned ?? {}) };
  }
  const change = (fn) => shared().note((a, b, m, t, q, k, side) => fn(side));
  // 走完最後一步就領獎。錢只跟著領取發一次，留在世界裡的痕跡隨時補得回來。
  async function finish(id) {
    const prize = await errand.side.claim(id);
    if (!prize) return false;
    await shared().earn({ exp: 0, col: reward[id] ?? 0, items: id === 'side-silver-chest' ? [{ id: HIGH, qty: 3 }] : [] });
    await traces();
    if (id === 'side-fair-price') await prosper();
    if (id in endings) return host.ring('confirm'), host.tell(`完成支線：${sideTitles[id][0]}。${endings[id][0]}`, `Side quest complete: ${sideTitles[id][1]}. ${endings[id][1]}`), true;
    const sum = money(reward[id]),
      [zh, en] = { [RISE]: ['【焦糖蜜餅的配方】和 ', 'the Caramel Honey Cake Recipe and '], [SLOPE]: ['', ''], [LOG]: ['【五梭繡紋披肩】、「星芒校準師」的稱號和 ', 'the Five-Shuttle Shawl, the title Starbloom Calibrator and '], 'side-rewritten-tide': ['', ''], 'side-silver-chest': ['【鏡湖防滑扣】、三瓶高階回復藥和 ', 'the Mirror Lake Grip Clasp, three high potions and '], 'side-fair-price': ['武器全部修好了，還有 ', 'your weapons repaired, and '] }[id];
    host.ring('confirm');
    host.tell(`完成支線：${sideTitles[id][0]}。${zh.startsWith('武器') ? '' : '取得 '}${zh}${sum} 柯爾`, `Side quest complete: ${sideTitles[id][1]}. Received: ${en}${sum} Col`);
    return true;
  }
  // 日誌已經完成、世界裡還沒留下的。上次可能在兩次寫入之間關了頁面。
  async function traces() {
    const now = state(),
      done = (id) => step(id) === 'done';
    if ((done(RISE) && !now.rod) || (done(LOG) && !now.badge)) await change((side) => ((side.rod ||= done(RISE)), (side.badge ||= done(LOG))));
  }
  // 五大行會的謝禮：全部裝備修好，再吃一塊熱蜜餅。
  async function prosper() {
    await change((side) => (side.prosper = true));
    await host.restore(1);
    host.eat();
  }
  async function pick(list, id, zh, en) {
    if (state()[list].includes(id)) return false;
    host.ring('pick');
    await change((side) => side[list].includes(id) || side[list].push(id));
    host.tell(zh, en);
    return true;
  }
  const keepsake = (id) => plotKeepsakes[id];
  // 小遊戲。為支線做的算進度，平時做的領一點工錢。
  async function play(kind) {
    const fishing = kind === 'fishing' && step('side-silver-chest') === 'fish-chest' && host.hour() !== 2,
      r = await host.play(fishing ? 'chest' : kind);
    if (!r) return;
    if (!r.ok) return host.tell('這次沒有成，再試一次吧', 'That one didn’t work out. Try again');
    if (fishing) {
      await change((side) => (side.box = true));
      const { name_zh, name_en } = keepsake('key_f043_rian_confession');
      return host.tell(`釣起了銀梭的遺物箱。箱底夾著一封信：取得 ${name_zh}`, `You raised the Silver Shuttle’s chest. A letter was hidden at the bottom: received ${name_en}`);
    }
    if (crafts.includes(kind) && step('side-fair-price') === 'fill-orders' && stocked(state(), kind) < quota(state())) {
      await change((side) => side.supplies.push(supplyIds.find((id) => id.startsWith(kind) && !side.supplies.includes(id))));
      const n = stocked(state(), kind),
        of = quota(state());
      return host.tell(`${craftNames[kind][0]}備好了 ${n} / ${of}`, `Batches of ${craftNames[kind][1]} ready: ${n} / ${of}`);
    }
    if (kind === 'fishing') return host.tell(`釣到${r.name ?? '一條魚'}，看了看又放回湖裡`, 'A fine catch. You let it go again');
    // 寄售台接的單子，或是練手的工錢。
    const got = await host.crafted(kind, r.quality);
    if (got === null) return;
    if (got === 'order') return host.tell('單子上的貨做好了，拿回廣場的寄售台交貨', 'The order is ready. Take it back to the consignment desk in the plaza');
    if (!got) return host.tell('做得不錯。這一輪的工錢已經領滿了', 'Nicely done. You’ve earned all the odd-job pay for this round');
    host.tell(`做得不錯。工錢 ${got} 柯爾`, `Nicely done. You earned ${got} Col`);
  }
  // 屋裡做的事。
  async function room(deed) {
    const [, verb, what] = deed.split(':');
    if (verb === 'go') return setTimeout(() => host.go(what)), false;
    if (verb === 'pack') return setTimeout(() => host.menu()), false;
    if (verb === 'play') return setTimeout(() => play(what)), false;
    if (verb === 'pray') return host.mend(true), host.ring('bell', { pitch: 1.1, gain: 0.5 }), host.tell('身上的異常都平復了', 'Your ailments have passed'), true;
    if (verb === 'rent') {
      if (!(await host.pay(stay[what].col))) return false;
      if (what === 'loft') return (key = true), setTimeout(() => host.go('loft')), false;
      await sleep(stay.bunk.mend);
      return false;
    }
    if (verb === 'sleep') {
      const paid = key || what === 'cabin' || shared().spire.cleared;
      if (!paid) return false;
      key = false;
      await sleep(1);
      if (step('side-fifth-morning') === 'sleep-loft' && what === 'loft') await errand.side.advance('side-fifth-morning', 'sleep-loft');
      return false;
    }
    return false;
  }
  async function sleep(share) {
    host.blink(() => {
      host.turn(0);
      host.mend(true);
    });
    fresh = host.now() + nap.seconds * 1000;
    await host.restore(share);
    host.ring('confirm');
    host.tell('早上六點。生命全滿，武器整修過了。十五分鐘內經驗多一成五', 'Six in the morning. HP is full and your weapons are mended. +15% experience for 15 minutes');
  }
  // 把貨棧的鎖撬開。
  async function crack() {
    const r = await host.play('lock');
    if (!r?.ok) return;
    await change((side) => (side.picked = true));
    host.go('depot');
  }
  // 貨棧門外有沒有人在等。
  const waiting = (c) => c.step('side-rewritten-tide') === 'judge-shuttle' && !c.side.choice && c.hour === 2;
  async function act(deed) {
    const [, verb, what] = deed.split(':');
    if (verb === 'clue') return pick('clues', what, `線索 ${state().clues.length + 1} / 4`, `Clue ${state().clues.length + 1} of 4`);
    if (verb === 'take') return pick('depot', what, '證物收好了', 'Evidence secured');
    if (verb === 'play') return setTimeout(() => play(what)), false;
    if (verb === 'hour') return host.blink(() => host.turn(what)), false;
    if (verb === 'dawn') return setTimeout(sunrise), false;
    if (verb === 'pay') {
      if (!(await host.pay({ mercy: 5000, stamp: 500 }[what]))) return false;
      if (what === 'mercy') await change((side) => (side.paid = true));
      return true;
    }
    if (verb === 'truth') return await change((side) => (side.truth ||= what)), host.ring(what === 'revealed' ? 'confirm' : 'crack', { pitch: 0.6, gain: 0.4 }), true;
    if (verb === 'choose') {
      await change((side) => (side.choice ||= what));
      if (what === 'blackmail') await shared().earn({ exp: 0, col: 0, items: [{ id: GROUP, qty: 2 }] });
      return true;
    }
    if (verb === 'set') {
      if (what in routes) {
        since = what === 'field' ? host.now() : null;
        late = false;
      }
      await change((side) => (what in routes ? (side.route ||= what) : (side[what] = true)));
      if (what === 'letter') host.tell('去水門看看那面盾，再找瓦爾談談', 'Look at the shield by the Water Gate, then talk to Val');
      if (what === 'warrant') host.tell('取得 巡查令', 'Received: Search Warrant');
      if (what === 'seed') host.tell('聯運單已簽名，貨會送到第 48 層', 'Waybills signed. The goods will go up to Floor 48');
      return true;
    }
    if (verb === 'accept') {
      const ok = await errand.side.accept(what);
      if (ok) host.tell('接到支線：' + sideTitles[what][0], 'New side quest: ' + sideTitles[what][1]);
      return ok;
    }
    // 走一步。
    const id = Object.keys(stepsOf).find((k) => stepsOf[k].includes(what)),
      ok = await errand.side.advance(id, what);
    if (!ok) return false;
    if (step(id) === 'ready') return finish(id);
    host.tell('支線目標已更新', 'Side quest updated');
    return true;
  }
  async function plant(o) {
    if (busy || state().flags.includes(o.id)) return false;
    busy = true;
    try {
      host.ring('thud', { pitch: 1.5, gain: 0.6 });
      await change((side) => side.flags.includes(o.id) || side.flags.push(o.id));
      const n = state().flags.length;
      host.tell(n < spikes.length ? `紅旗已插好 ${n} / ${spikes.length}` : '三面紅旗都插好了。回金街口找洛安', n < spikes.length ? `Flags planted ${n} / ${spikes.length}` : 'All three flags are up. Return to Rowan by the Metal Gate');
    } finally {
      busy = false;
    }
    return true;
  }
  async function deliver() {
    if (busy) return false;
    busy = true;
    try {
      const left = leftOf(since, host.now());
      if (!(await errand.side.advance(SLOPE, 'walk-route'))) return false;
      since = null;
      host.ring('confirm');
      if (left > 0) {
        await shared().earn({ exp: 0, col: rush.bonus, items: [] });
        host.tell(`早班趕上了。取得加急費 ${money(rush.bonus)} 柯爾`, `Made the early shift. Rush pay: ${money(rush.bonus)} Col`);
      } else host.tell('貨送到了，早班已經出發。回金街口找洛安', 'Delivered, but the early shift has left. Return to Rowan by the Metal Gate');
    } finally {
      busy = false;
    }
    return true;
  }
  // 正在做的支線，最後接的排前面。
  const running = () => errand.side.taken.filter((q) => !q.over).reverse();
  function place(id) {
    const at = sideGoals[id].at;
    return at ? spots.get(at) : plotPlace(id, context());
  }
  const near = (o, at, r = 5) => gap(o, at) < r && Math.abs((o.y ?? 0) - (at.y ?? 0)) < 2.5;
  const rung = Object.fromEntries(Object.entries(ladder).filter(([, o]) => typeof o === 'object').map(([k, o]) => [k, put({ id: 'ladder-' + k, ...o })]));
  function climb(to) {
    if (host.duel().engaged) return host.tell('附近還有敵人，騰不出手', 'You can’t do this with enemies nearby'), false;
    host.pass(rung[to]);
    host.tell(to === 'top' ? '沿著牆縫裡的維修梯，繞過了第一座橋' : '順著維修梯回到下面', to === 'top' ? 'The maintenance ladder in the wall took you past the first bridge' : 'You climbed back down the maintenance ladder');
    return true;
  }
  // 那個清晨。
  function sunrise() {
    host.turn(0);
    scene = { t: 0, at: -1, c: context(), rang: 0, played: 0 };
    host.peer(true);
  }
  function rise(dt) {
    scene.t += dt;
    // 關掉對話會把鏡頭收回來，演的時候一直握著。
    host.peer(true);
    const { t, c } = scene,
      script = dawn.lines(c),
      now = script.findLastIndex(([at]) => t >= at);
    if (now !== scene.at) ((scene.at = now), host.caption(...script[now][1]));
    // 笛子先吹一遍，再趕在鐘聲到以前吹第二遍。
    const notes = phrase(false),
      hit = dawn.strike + dawn.bell,
      gapOf = notes[1].at;
    [0.4, hit - 4 * gapOf].forEach((from, k) => {
      if (scene.played !== k * 10 && scene.played < k * 10) return;
      const i = scene.played - k * 10;
      if (i < 4 && t >= from + notes[i].at) (host.flute(notes[i].hz, notes[i].len), scene.played++, scene.played === k * 10 + 4 && (scene.played = (k + 1) * 10));
    });
    if (!scene.rang && t >= hit) ((scene.rang = 1), host.bell(587.33));
    if (t < dawn.length) return;
    quitScene();
    change((side) => (side.morning = true)).then(() => host.tell('取得 五梭共鳴銅匣', 'Received: Brass Keepsake & Five-Reed Box'));
  }
  function quitScene() {
    if (!scene) return;
    scene = null;
    host.peer(false);
    host.caption(null);
  }
  // 巴頓的位置站著誰：瓦爾歸隊以後就是他。
  function enlist() {
    const tank = spots.get('barton'),
      val = spots.get('val'),
      back = joined(state());
    tank.name = back ? val.name : ['巴頓', 'Barton'];
    tank.role = back ? val.role : ['攻略組二隊盾手', 'Vanguard Shieldman'];
    who.barton.splice(0, 2, ...tank.name);
  }
  const tower = {
    exposed: [['城裡那四個都來了，在外圈。這回，我站最前面。', 'The four from the city are here, out on the ring. This time I stand in front.'], ['喊 Switch 的時候別猶豫。我的盾，等這一天等了三個星期。', 'When you call Switch, don’t hesitate. This shield has waited three weeks for today.']],
    redeemed: [['欠禮拜堂的帳你算清了，孤塔這面盾我來舉。', 'You’ve settled what you owed the chapel. I’ll carry the shield up here.'], ['別指望我替你說好話。', 'Just don’t expect me to speak well of you.']],
  };
  const seat = [['盾背上那兩道，我用銀漆描過了。一轉身就看得見。', 'I’ve lined the two marks on my shield in silver. You’ll see them whenever I turn.']];
  return {
    act,
    room,
    // 房間和擺設看的是這一份。
    view: () => context() ?? { stage: host.stage(), lit: [], side: untouched(), step, kinds: 0, fork: false, open: false, hauling: false, cleared: false, hour: host.hour(), key: false, owned: [] },
    // 進不去的原因。能進就傳回 null。
    shut(id) {
      const c = context();
      if (!c) return ['進度還在載入，等一下再推門', 'Still loading. Try the door again in a moment'];
      if (id === 'cabin') return host.cabin() ? null : ['這間還空著，門上掛著「招租」的木牌', 'Nobody lives here yet. A “To Let” sign hangs on the door'];
      if (id !== 'depot' || c.side.choice) return id === 'depot' && c.side.choice !== 'blackmail' ? ['門上貼著五門巡邏隊的封條', 'The Five Gates Patrol has sealed the door'] : null;
      if (!c.side.warrant) return ['門鎖著，窗後好像有人。沒有巡查令，不能硬闖', 'It’s locked, and someone may be behind the window. You can’t force it without a warrant'];
      if (c.hour !== 2) return ['巷口有人把風。入夜以後再來', 'Someone is keeping watch at the corner. Come back after dark'];
      if (!c.side.picked) return crack(), ['裡面沒有燈。鎖孔很舊，撬得開', 'No light inside. The lock is old enough to pick'];
      return null;
    },
    get lurking() {
      const c = context();
      return !!c && waiting(c);
    },
    entered(id) {
      if (id === 'depot' && state().depot.length < 2) setTimeout(() => host.tell('晾著的紙、桌上的銅戳，還有地上。動作要快', 'The drying sheets, the stamp on the table, and the floor. Be quick'), 1600);
    },
    // 睡飽以後的經驗加成。
    get zeal() {
      return host.now() < fresh ? nap.gain : 1;
    },
    get dawning() {
      return !!scene;
    },
    quit: quitScene,
    script(id, base) {
      const c = context();
      if (!c) return base;
      if (id === 'barton' && joined(c.side)) base = { start: { lines: [...tower[c.side.choice], ...(c.side.truth === 'revealed' ? seat : [])] } };
      return base ? weave(base, topicsOf(id, c), c) : base;
    },
    // 伸手搆得到的鬆釘和驛亭。
    around(at) {
      const c = context();
      if (!c) return [];
      const zone = zoneOf(at),
        { route, flags } = c.side;
      if (indoors(at)) {
        const list = [];
        if (c.side.choice === 'blackmail' && !c.side.posted) for (const [k, to, zh, en] of [['foot', 'top', '撬開牆縫，爬上維修梯', 'Pry open the crack and climb the ladder'], ['top', 'foot', '爬下維修梯', 'Climb down the ladder']]) if (near(rung[k], at)) list.push({ ...rung[k], wide: 1.2, prompt: [zh, en], use: () => climb(to) });
        if (c.step('side-amber-crate') === 'climb-threshold' && near(plotPlace('climb-threshold', c), at, 7)) list.push({ ...plotPlace('climb-threshold', c), wide: 1.6, name: ['柯林', 'Corin'], prompt: ['站到門前', 'Stand before the door'], talk: true });
        return list;
      }
      const seen = places.filter((o) => (o.zone ?? 'city') === zone && gap(o, at) < 5);
      if (seen.length) return seen;
      if (waiting(c) && gap(runner, at) < 5) return [runner];
      if (step(SLOPE) !== 'walk-route') return [];
      if (route === 'ridge' && zone === 'W01') return spikes.filter((o) => gap(o, at) < 6 && !flags.includes(o.id)).map((o) => ({ ...o, wide: 0.8, prompt: ['在鬆釘旁插上紅旗', 'Plant a flag by the loose spike'], use: () => plant(o) }));
      if (route === 'field' && zone === relay.zone && gap(relay, at) < 7) return [{ id: 'relay', x: relay.x, z: relay.z, wide: 1.6, prompt: ['把早班貨交給驛亭', 'Leave the freight at the relay post'], use: deliver }];
      return [];
    },
    // 目標面板的第二行。
    goal(at) {
      const q = running()[0];
      if (!q || !shared()) return null;
      const id = step(q.id);
      if (!sideGoals[id]) return null;
      const { route, flags } = state(),
        out = { quest: q.id, title: sideTitles[q.id], text: sideGoals[id].text, spot: place(id), counts: [] };
      if (id === 'gather-clues') out.counts.push([['線索', 'Clues'], state().clues.length, 4]);
      if (id === 'fill-orders') for (const k of crafts) out.counts.push([craftNames[k], stocked(state(), k), quota(state())]);
      if (id === 'mend-three') out.counts.push([['機偶', 'Kinds'], Math.min(3, kindsOf(shared())), 3]);
      if (id === 'walk-route') {
        if (route) out.text = routes[route];
        if (route === 'field') {
          const left = leftOf(since, host.now());
          out.spot = relay;
          if (left > 0) out.left = ceil(left);
        } else if (route === 'ridge') {
          out.counts.push([['紅旗', 'Flags'], flags.length, spikes.length]);
          out.spot = spikes.filter((o) => !flags.includes(o.id)).sort((a, b) => gap(a, at) - gap(b, at))[0] ?? null;
        }
      }
      return out;
    },
    // 頭上要掛記號的人。
    get marks() {
      const c = context();
      if (!c) return [];
      const seen = new Map(),
        // 人在屋裡只看這間的東西，在外面看街上的人和地方。
        list = here.room ? here.room.marks : [...spots.values(), ...places];
      for (const spot of list) for (const t of topicsOf(spot.id, c)) if (t.mark && seen.get(spot.id)?.mark !== 'turn') seen.set(spot.id, { spot, mark: t.mark });
      return [...seen].map(([who, { spot, mark }]) => ({ who, done: mark === 'turn', spot: spot.height || spots.has(who) ? spot : { ...spot, height: 1.3 } }));
    },
    get state() {
      return state();
    },
    get delivered() {
      return state().route === 'field' && !['new', 'walk-route'].includes(step(SLOPE));
    },
    // 三面旗都插好、也回報過，台地邊上才有洛安插的那一圈。
    get lane() {
      return state().route === 'ridge' && step(SLOPE) === 'done' && state().flags.length === spikes.length;
    },
    // 修好的木傀都說完了，花海裡的箱子才標出來。
    get charted() {
      return step(LOG) === 'done';
    },
    get since() {
      return since;
    },
    update(dt, at) {
      if (scene) rise(dt);
      const c = context();
      if (!c) return;
      enlist();
      host.duel().tide.clasp = c.side.handed;
      // 斷梭客在淺藍花海等著。走近才現身，全倒下就了結。
      if (hunting(c.side) && zoneOf(at) === 'F01') {
        const duel = host.duel();
        if (!wanted && gap(places.find((o) => o.id === 'wreck'), at) < 46) {
          wanted = true;
          duel.ambush();
          host.tell('三個橘色游標從花叢裡站了起來', 'Three orange cursors rise from the flowers');
        } else if (wanted && !duel.outlaws && !busy) {
          busy = true;
          change((side) => ((side.avenged = true), side.choice === 'blackmail' && (side.choice = 'redeemed')))
            .then(() => host.tell('三名斷梭客都倒下了。這筆帳到此為止', 'All three Shuttlebreakers are down. That account is closed'))
            .finally(() => (busy = false));
        }
      }
      if (since !== null && !late && leftOf(since, host.now()) === 0) {
        late = true;
        host.tell('早班時間過了。貨還是要送到驛亭', 'The early shift has left. The freight still needs delivering');
      }
      // 風一吹，鬆掉的釘子就響。越近越清楚。
      if (step(SLOPE) === 'walk-route' && c.side.route === 'ridge' && (creak -= dt) < 0) {
        const near = Math.min(...spikes.filter((o) => !c.side.flags.includes(o.id)).map((o) => gap(o, at)));
        creak = 1.7;
        if (near < 34) host.ring('tell', { pitch: 2.5, gain: 0.45 * max(0.1, 1 - near / 34) });
      }
      if (busy) return;
      // 世界裡已經做到的步驟，不必再說話。
      for (const q of running()) {
        const id = step(q.id);
        if (!settled(id, c)) continue;
        busy = true;
        errand.side
          .advance(q.id, id)
          .then(async (ok) => {
            if (ok && step(q.id) === 'ready') return finish(q.id);
            return ok && id === 'mend-three' && host.tell('三種機偶都聽完了。回製輪院找阿爾登', 'You have heard three kinds. Return to Alden at the Wheelwright Yard');
          })
          .finally(() => (busy = false));
        return;
      }
    },
    // 讀到存檔以後呼叫。
    async resume() {
      if (!shared()) return;
      for (const q of errand.side.taken) if (step(q.id) === 'ready') await finish(q.id);
      await traces();
    },
  };
}
