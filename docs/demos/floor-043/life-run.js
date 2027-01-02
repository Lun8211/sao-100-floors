// 城鎮日常的執行：翻補給箱、敲門、餵動物、逛二十五行、租小屋。規則在 life-plan.js，話在 life-words.js。
import { DYE, WALL, beasts, bondOf, caches, cycle, doors, dueOf, dyes, findOf, holds, lease, nests, pin, poses, ration, reliefs, renew, stocked, stow, tracks, trades, trinkets, wage } from './life-plan.js';
import { counterScript, beastScript, houseScript, knock, onNow, leaseScript, lifeTopics, reliefScript, songs } from './life-words.js';
import { homes, rooms, settleHome } from './rooms-plan.js';
import { step } from './layout.js';
import { placeOf } from './scene-plan.js';
import { boxes, ladders, routes } from './roof-plan.js';
import { spots } from './story.js';
import { loot } from './duel-plan.js';
import { weave } from './side-plan.js';
import { createMess } from './mess-plan.js';
import { COG, CANVAS, GEM, MID, WATERSKIN } from './wares.js';
import { CURE, NUT, nut, setIds, slots } from './carry-plan.js';
import { deskScript, boothScript, fairOpen, hand, make, orderOf, orders, practice, shelf, spots as counters, take as accept } from './stall-plan.js';
import { guardScript, guards } from './night-plan.js';
import { arrive, box, boxScript, camps, dropAt, near as signNear, reached, stopScript, stops, table, tableScript } from './way-plan.js';

const { hypot, floor, min } = Math;
const gap = (o, at) => hypot(o.x - at.x, o.z - at.z);
const money = (n) => n.toLocaleString('en-US');
const nameOf = (id) => [loot[id].name_zh, loot[id].name_en];
const D = [293.66, 329.63, 440, 369.99, 587.33];
// 每扇門的謝禮。keep 記進 found，bag 是城裡的小東西，need 要先交出來的。
const thanks = {
  1: { keep: ['free-dye'], text: ['取得 星芒染布手帕。染坊可以免費染一次', 'Received: Starbloom Handkerchief. One free dye'] },
  2: { items: [{ id: MID, qty: 2 }], bag: { whet: 1 }, text: ['取得 中階回血藥水 ×2、精鍛磨刀石', 'Received: Mid-Grade Potion ×2, Fine Whetstone'] },
  3: { keep: ['ink-lead'], text: ['記下了：偷來的松煙墨，出自木街紙坊', 'Noted: the stolen pine-soot ink came from the mill on Wood Avenue'] },
  4: { need: 'bouquet', bag: { brew: 1 }, text: ['取得 濃泡五色花茶。喝下去撐三十分鐘', 'Received: Long-Steeped Flower Tea. It lasts thirty minutes'] },
  5: { keep: ['crest'], text: ['取得 自訂衣領繡徽', 'Received: Embroidered Collar Crest'] },
  6: { items: [{ id: COG, qty: 1 }], text: ['取得 星盤校準微齒輪', 'Received: Astrolabe Calibration Cog'] },
  7: { keep: ['tide-sketch'], text: ['取得 手繪潮位簡圖', 'Received: Hand-Drawn Tide Sketch'] },
  8: { bag: { tea: 1 }, col: 200, text: ['取得 星芒五色花茶、200 柯爾', 'Received: Five-Colour Flower Tea, 200 Col'] },
  9: { keep: ['panorama'], text: ['取得 老畫師手繪五梭城全景卷', 'Received: The Old Painter’s Panorama'] },
  10: { col: 500, text: ['取得 500 柯爾', 'Received: 500 Col'] },
  11: { need: 'cakebit', items: [{ id: CANVAS, qty: 2 }], text: ['取得 帆布 ×2', 'Received: Canvas ×2'] },
  12: { keep: ['crow-map'], text: ['取得 淺藍花海走位草圖', 'Received: Path Sketch of the Pale Blue Meadow'] },
  14: { items: [{ id: CURE, qty: 1 }], text: ['取得 全解毒結晶', 'Received: Antidote Crystal'] },
  15: { bag: { whet: 1 }, text: ['取得 精鍛磨刀石', 'Received: Fine Whetstone'] },
};
const sold = { char: 200, mud: 350 };
// 洗把臉的兩座噴泉，和旅店門邊的刮泥銅板。
const fountains = [[2.5, 38], [1.5, 48]].map(([k, r], i) => ({ id: 'wash-' + i, x: r * Math.sin(k * step), z: -r * Math.cos(k * step), wide: 2.4, prompt: ['在噴泉邊洗把臉', 'Wash your face at the fountain'] }));
const porch = rooms.inn.door,
  scraper = { id: 'scraper', x: porch.x + 1.5, z: porch.z + 0.9, wide: 0.5, prompt: ['在刮泥銅板上跺兩下', 'Stamp your boots on the scraper'] };
// 屋頂的五只鐵箱。箱子裡的東西只給一次。
const roofs = [
  { id: 'roof-sea', items: [{ id: GEM, qty: 1 }], text: ['晾衣架的影子一格一格鋪在瓦上。鐵箱用麻繩綁在煙囪腳。', 'The drying racks throw their shadows over the tiles, square by square. An iron box is roped to the foot of the chimney.'] },
  { id: 'roof-grove', items: [{ id: 'mat_f043_damascus_ingot', qty: 1 }], text: ['從木陽台看下去，整條木街都是花。鐵箱塞在煙囪後面。', 'From the balconies all of Wood Avenue is in flower. An iron box is wedged behind the chimney.'] },
  { id: 'roof-forge', items: [{ id: 'mat_f043_damascus_ingot', qty: 1 }], text: ['磚窯頂暖烘烘的，墨紋先躺了下來。', 'The kiln roof is warm. Inky lies down first.'] },
  { id: 'roof-plaza', items: [{ id: COG, qty: 2 }], text: ['拱廊頂上看得到五條街同時亮燈。', 'From the arcade roof you can see the lamps come on along all five streets.'] },
  { id: 'roof-hide', items: [{ id: MID, qty: 2 }], keep: 'lookout', text: ['最高的屋簷上有人待過：一只廉價單筒鏡，和一塊寫滿人數的木板。寫的是銀梭先遣船。', 'Someone kept watch on the highest eave. They left a cheap spyglass and a board of tallies: the Silver Shuttle’s advance boat.'] },
];
const pets = { squirrel: { col: 100 }, pigeon: { bag: { tea: 1 } }, shiba: { col: 80 }, cat: { items: [{ id: COG, qty: 1 }] } };

// host：live(deal)、life()、view() 進度、gear() 身上穿的、hour()、tell、ring、bell(hz)、play(種類)、counter(店)、blink(then)、peer(看單筒鏡)、climb(梯子, 往上) 爬梯子、watch(小劇場) 開演、perch(位置, 朝向) 站上屋頂、
// pass(地點) 黑一下換地方、stuck() 現在為什麼不能搭車、sip(濃的)、yard() 認識製輪院沒有、
// animals() 街上的動物、moved(id) 小屋換地方、after(秒, fn)、flash()。
export function createLife(host) {
  let clock = 0,
    since = 0,
    downs = 0,
    out = 0,
    trail = null,
    cheer = 0,
    home = '';
  const mess = createMess();
  let here = null;
  const life = () => host.life();
  function context() {
    const c = host.view();
    return { ...c, life: life(), gear: host.gear(), mess: mess.now, prints: host.prints, pack: { water: host.has(WATERSKIN) > 0 } };
  }
  const got = (list) => list.map(([zh, en, n]) => [zh + (n > 1 ? ' ×' + n : ''), en + (n > 1 ? ' ×' + n : '')]);
  const receive = (list, tail = ['', '']) => {
    const all = got(list);
    host.ring('pick');
    host.tell('取得 ' + all.map((o) => o[0]).join('、') + tail[0], 'Received: ' + all.map((o) => o[1]).join(', ') + tail[1]);
  };
  const plain = (deal) => host.live(deal);
  // 小額工錢。這一輪領滿了就照實說。
  async function paid(col, zh, en, more) {
    let n = 0;
    const ok = await plain((l) => (more?.(l), (n = wage(l, col)), { col: n }));
    if (!ok) return false;
    host.ring('confirm');
    host.tell(n ? `${zh} ${n} 柯爾` : '工錢這一輪已經領滿了', n ? `${en} ${n} Col` : 'You have earned all the odd-job pay for this round');
    return true;
  }

  // ---- 補給箱 ----
  const first = (o, l) => (o.first || o.note) && !l.found.includes('first-' + o.id);
  const full = (o, l) => first(o, l) || (stocked(l.exploration_cycle.n).includes(o.id) && !l.exploration_cycle.searched.includes(o.id));
  const notes = {
    stamp: ['箱底壓著一張印章草圖，梭子刻反了', 'A sketch of a seal lies at the bottom. The shuttle is carved backwards'],
    diary: ['半頁日記：「潮汐表說二十二點漲潮。萊恩看了三遍，沒有說話。」', 'Half a diary page: “The table says high water at 22:00. Rian read it three times and said nothing.”'],
  };
  async function search(o) {
    let won = [],
      note = null;
    const ok = await plain((l) => {
      const e = l.exploration_cycle,
        gain = { col: 0, items: [] };
      if (!full(o, l)) return null;
      won = [];
      note = null;
      if (first(o, l)) {
        l.found.push('first-' + o.id);
        if (o.first) (gain.items.push({ id: o.first.item, qty: 1 }), won.push([...nameOf(o.first.item), 1]));
        if (o.note) note = notes[o.note];
      }
      if (stocked(e.n).includes(o.id) && !e.searched.includes(o.id)) {
        e.searched.push(o.id);
        const f = findOf(o, e.n);
        if (f.item) (ration(l, f.item, f.qty), gain.items.push({ id: f.item, qty: f.qty }), won.push([...nameOf(f.item), f.qty]));
        else if (f.bag) (stow(l, f.bag, f.qty), won.push([...trinkets[f.bag].name, f.qty]));
        else {
          const n = wage(l, f.col);
          gain.col += n;
          if (n) won.push([n + ' 柯爾', n + ' Col', 1]);
        }
      }
      return gain;
    });
    if (!ok) return false;
    if (trail === o.id) trail = null;
    if (won.length) receive(won, note ? ['。' + note[0], '. ' + note[1]] : ['', '']);
    else if (note) (host.ring('pick'), host.tell(...note));
    else host.tell('箱子裡只剩稻草了', 'Nothing left but straw');
    return true;
  }

  // ---- 代步 ----
  function haul(o, spotOf) {
    if (!o) return false;
    const why = host.stuck();
    if (why) return host.tell(...why), false;
    host.pass(spotOf(o));
    host.after(0.6, () => host.tell('到了：' + o.name[0], 'Arrived: ' + o.name[1]));
    return true;
  }
  // 走到過的城門和營地記下來，以後能搭車。
  let marking = false;
  async function explore(at, zone) {
    if (marking || (at.y ?? 0) > 20) return;
    const { gates, camps: seen } = life().travel,
      sign = zone === 'city' && stops.find((o) => o.i !== 4.5 && !gates.includes(o.id) && gap(o, at) < signNear),
      camp = !sign && camps.find((o) => !seen.includes(o.id) && gap(o, at) < reached);
    if (!sign && !camp) return;
    marking = true;
    const ok = await plain((l) => (sign ? l.travel.gates.push(sign.id) : l.travel.camps.push(camp.id), {})).finally(() => (marking = false));
    if (!ok) return;
    host.ring('confirm');
    if (sign) host.tell(`${sign.name[0]}點亮了，以後可以搭空車過來`, `${sign.name[1]} is lit. You can ride here from now on`);
    else host.tell(`記下了${camp.name[0]}。廣場的測繪台有貨車過來`, `${camp.name[1]} noted. Caravans leave from the map table on the plaza`);
  }

  // ---- 每個動詞 ----
  const later = (fn) => (setTimeout(fn), false);
  const keep = (id) => plain((l) => (l.found.includes(id) ? null : (l.found.push(id), {})));
  const take = (l, id) => stow(l, id, -1);
  const deeds = {
    // ---- 一身狼狽 ----
    gulp() {
      if (mess.gulp()) (host.ring('warn'), host.tell('連灌兩杯，腳步有點飄', 'Two glasses straight down. You aren’t walking quite straight'));
      return true;
    },
    wipe(what) {
      mess.clear(...(what === 'all' ? ['caramel', 'frost'] : [what]));
      host.ring('pick', { pitch: 1.4 });
      host.tell(...(what === 'wet' ? ['擦乾了', 'Dry again'] : ['臉洗乾淨了', 'Your face is clean']));
      return true;
    },
    stamp() {
      mess.clear('frost');
      for (const t of [0, 0.35]) host.after(t, () => host.ring('thud', { pitch: 1.5, gain: 0.7 }));
      host.tell('跺了兩下，鹽霜掉在銅板上', 'Two good stamps, and the salt drops onto the brass');
      return true;
    },
    mop() {
      mess.clear('frost');
      for (const t of [0, 0.8, 1.6]) host.after(t, () => host.ring('swing', { pitch: 0.7, gain: 0.35 }));
      host.after(3, () => host.tell('地板拖乾淨了。賽琳娜：「……手腳真俐落。拖把放回去就好。」', 'The floor shines. Selena: “…You’re quick with that. Just put the mop back.”'));
      return true;
    },
    async cloth() {
      const ok = await plain(() => ({ col: -300 }));
      if (ok) (mess.clear('frost'), host.ring('confirm'), host.tell('換到一條擦鞋布，鹽霜擦掉了', 'You get a boot cloth and wipe off the salt'));
      return !!ok;
    },
    ginger() {
      mess.clear('wet');
      host.warm();
      host.ring('pick', { pitch: 1.1 });
      host.tell('喝完薑茶，身上暖了，生命回滿', 'The ginger tea warms you through. HP restored');
      return true;
    },
    // 用掉一樣能洗臉的東西：香皂，或一袋水。
    async wash(what) {
      const ok = await plain((l) => (what === 'water' ? { take: [{ id: WATERSKIN, qty: 1 }] } : take(l, 'soap') ? {} : null));
      return ok ? deeds.wipe('all') : false;
    },
    // 精鍛磨刀石修回一成耐久，急救箱裡的公用磨刀石修到七成。
    async hone() {
      if (!host.gear().worn) return host.tell('隨身佩劍不會磨損', 'Your own sword never wears'), false;
      const ok = await plain((l) => (take(l, 'whet') ? {} : null));
      if (ok) (await host.restore(0.1), host.ring('confirm', { pitch: 1.2 }), host.tell('磨好了，耐久回復一成', 'Sharpened. 10% durability restored'));
      return !!ok;
    },
    async patch() {
      const share = host.wear();
      if (share === null) return host.tell('隨身佩劍不會磨損', 'Your own sword never wears'), true;
      if (share >= 0.7) return host.tell('武器還在七成以上，先留給別人用', 'Your weapon is above 70%. Leave the kit for someone else'), true;
      await host.restore(0.7 - share);
      host.ring('confirm');
      host.tell('用公用磨刀石修到七成', 'Mended to 70% with the shared whetstone');
      return true;
    },
    lookout: async () => !!(await keep('lookout-told')) && (host.tell('加雷斯把屋頂暗哨的木板歸檔了', 'Gareth files the tally board from the rooftop lookout'), true),
    // ---- 代步 ----
    cart: (id) => haul(stops.find((o) => o.id === id), arrive),
    ride: (id) => haul(camps.find((o) => o.id === id), dropAt),
    async pin(k) {
      const ok = await plain((l) => ((l.travel.pins = l.travel.pins.includes(k) ? l.travel.pins.filter((v) => v !== k) : [...l.travel.pins, k]), {}));
      if (ok) (host.ring('confirm'), host.tell(...(life().travel.pins.includes(k) ? ['小地圖上標出來了', 'Added to your minimap'] : ['從小地圖上收起來了', 'Removed from your minimap'])));
      return !!ok;
    },
    // ---- 隨身包 ----
    async brew(kind = 'tea') {
      const ok = await plain((l) => (take(l, kind) ? {} : null));
      if (ok) (host.ring('pick', { pitch: 1.2 }), host.sip(kind === 'brew'), host.tell(kind === 'brew' ? '三十分鐘內，異常狀態抗性提高兩成' : '十五分鐘內，異常狀態抗性提高兩成', `Ailment resistance up 20% for ${kind === 'brew' ? 'thirty' : 'fifteen'} minutes`));
      return !!ok;
    },
    async outfit(id) {
      if (!setIds.includes(id)) return false;
      return !!(await plain((l) => ((l.outfit.now = id), {})));
    },
    // 換掉某一組裡的一格。輪到下一件手上有的。
    async refit(id, slot, have) {
      const list = Object.keys(slots[slot] ?? {}).filter((k) => have.includes(k));
      if (!list.length) return false;
      return !!(await plain((l) => {
        const pair = l.outfit[id].split('+'),
          at = slot === 'feet' ? 0 : 1;
        pair[at] = list[(list.indexOf(pair[at]) + 1) % list.length];
        l.outfit[id] = pair.join('+');
        return {};
      }));
    },
    manual: async () => !!(await plain((l) => ((l.outfit.manual = !l.outfit.manual), {}))),
    async door(n, alt) {
      const t = thanks[n],
        id = 'knock-' + n,
        ok = await plain((l) => {
          if (l.doors_completed.includes(id)) return null;
          const gain = { col: t.col ?? 0, items: t.items ?? [] };
          if (alt === 'water') gain.take = [{ id: WATERSKIN, qty: 1 }];
          else if (t.need && !take(l, t.need)) return null;
          l.doors_completed.push(id);
          for (const k of t.keep ?? []) l.found.push(k);
          for (const [k, q] of Object.entries(t.bag ?? {})) stow(l, k, q);
          return gain;
        });
      if (ok) (host.ring('confirm'), host.tell(...t.text));
      return !!ok;
    },
    async buy(id) {
      const { price, name } = trinkets[id],
        ok = await plain((l) => (stow(l, id), { col: -price }));
      if (ok) receive([[...name, 1]]);
      return !!ok;
    },
    async sell(id) {
      const ok = await plain((l) => (l.found.includes('sold-' + id) || !take(l, id) ? null : (l.found.push('sold-' + id), { col: sold[id] })));
      if (ok) (host.ring('confirm'), host.tell(`取得 ${sold[id]} 柯爾`, `Received: ${sold[id]} Col`));
      return !!ok;
    },
    tick(what) {
      const beat = (at, pitch, gain = 0.5) => host.after(at, () => host.ring('tell', { pitch, gain }));
      if (what === 'all') for (let k = 0; k < 3; k++) for (let i = 0; i < 8; i++) beat(k * 3 + i * 0.3 + (k === 1 && i % 4 === 3 ? 0.13 : 0), k === 1 && i % 4 === 3 ? 1.7 : 2.4);
      else if (what === 'wheel') for (let i = 0; i < 9; i++) beat(i * 0.16, i === 6 ? 0.9 : 1.5, 0.35);
      else if (what === 'pots') [1.1, 1.25, 2.1].forEach((p, i) => host.after(i * 0.9, () => host.ring(i === 2 ? 'bell' : 'thud', { pitch: p, gain: 0.5 })));
      else host.bell(587.33);
      return true;
    },
    play: (kind) => later(() => game(kind)),
    song: (id) => later(() => perform(id)),
    shop: (who) => later(() => host.counter(who)),
    appraise: () => {
      const n = life().exploration_cycle.n;
      return n % 3 === 1 ? paid(60, '普通的石英，老闆還是買下了：', 'Common quartz, but the jeweller buys it:', (l) => (l.exploration_cycle.gem = true)) : paid(80 + ((n * 47) % 121), '裡頭有一小片碎晶。取得', 'There was a sliver of crystal inside. Received:', (l) => (l.exploration_cycle.gem = true));
    },
    async lamps() {
      if (life().exploration_cycle.lamps) return host.tell('三盞燈都亮著', 'All three lamps are lit'), true;
      return paid(60, '三盞門燈都亮了。取得', 'All three lamps are lit. Received:', (l) => (l.exploration_cycle.lamps = true));
    },
    async coin() {
      const ok = await plain((l) => (l.found.includes('coin') || l.found.push('coin'), { col: -80 }));
      if (ok) receive([['刻著你名字的銅幣', 'a copper coin with your name on it', 1]]);
      return !!ok;
    },
    async dye(key) {
      const color = dyes[key];
      let free = false;
      const ok = await plain((l) => {
        free = l.found.includes('free-dye');
        if (free) l.found = l.found.filter((k) => k !== 'free-dye');
        const list = l.city_minigames.dye_recipes_unlocked;
        // 最後染的那一色排在最後，小屋的窗簾照它換。
        if (color) l.city_minigames.dye_recipes_unlocked = [...list.filter((k) => k !== key), key];
        else (stow(l, 'mud'), stow(l, 'soap'));
        return { col: free ? 0 : -DYE };
      });
      if (!ok) return false;
      host.ring(color ? 'confirm' : 'thud', color ? {} : { pitch: 0.8, gain: 0.5 });
      if (color) host.tell(`染出了「${color[0]}」`, `You dyed “${color[1]}”`);
      else host.tell('一缸泥漿。老闆塞給你一塊香皂，灰布你留著', 'A vat of mud. The dyer hands you a bar of soap. The grey cloth is yours');
      return true;
    },
    async nest(kind) {
      const ok = await plain((l) => (l.player_house.nests.includes(kind) ? null : (l.player_house.nests.push(kind), { col: -nests })));
      if (ok) host.tell('小窩買好了，會送到你的小屋', 'The bed will be delivered to your loft');
      return !!ok;
    },
    polish: () => (host.ring('pick'), host.tell('鏡片擦得很亮', 'The lenses are spotless'), true),
    async wine() {
      const ok = await plain((l) => (l.exploration_cycle.cycle_wine_used ? null : ((l.exploration_cycle.cycle_wine_used = true), stow(l, 'dew'), {})));
      if (ok) receive([[...trinkets.dew.name, 1]]);
      return !!ok;
    },
    async gift(what) {
      if (what === 'pan') return (await keep('pan')) && (host.tell('新的平底鍋有點沉。送去給榛婆吧', 'The new pan is heavy. Take it to Granny Hazel'), true);
      if (what === 'pan-given') return !!(await plain((l) => (l.found.includes('pan-given') ? null : (l.found.push('pan-given'), stow(l, 'cakebit', 3), {})))) && (receive([[...trinkets.cakebit.name, 3]]), true);
      if (what === 'pot') return (await keep('pot')) ? (receive([['無裂的花盆', 'a sound flowerpot', 1]]), true) : true;
      // 牠們每一輪留一次東西。
      const kind = what === 'beetle' ? 'cat' : life().player_house.resident_pet,
        p = pets[kind];
      let n = 0;
      if (!p) return false;
      const ok = await plain((l) => {
        if (l.exploration_cycle.cycle_pet_gift_claimed) return null;
        l.exploration_cycle.cycle_pet_gift_claimed = true;
        for (const [k, q] of Object.entries(p.bag ?? {})) stow(l, k, q);
        n = wage(l, p.col ?? 0);
        return { col: n, items: p.items ?? [] };
      });
      if (!ok) return false;
      receive([...(p.items ?? []).map((o) => [...nameOf(o.id), o.qty]), ...Object.entries(p.bag ?? {}).map(([k, q]) => [...trinkets[k].name, q]), ...(p.col ? [[n + ' 柯爾', n + ' Col', 1]] : [])]);
      return true;
    },
    async courier() {
      const ok = await plain((l) => (l.exploration_cycle.cycle_courier_used >= 3 ? null : (l.exploration_cycle.cycle_courier_used++, {})));
      if (!ok) return false;
      host.ring('dodge', { pitch: 1.6 });
      host.tell('小五拍拍翅膀飛走了', 'Pip claps its wings and is gone');
      host.after(25, () => paid(80, '小五帶著回信回來了。跑腿費', 'Pip is back with a reply. Delivery fee:'));
      return true;
    },
    tide() {
      host.tell('羽毛上結著一層細鹽。水門那邊正起風，下水要穿踏潮靴', 'Its feathers are crusted with fine salt. The wind is up at the Water Gate. Wear tide boots if you go out');
      return true;
    },
    async feed(kind, alt) {
      const what = alt ?? beasts[kind].likes,
        before = bondOf(kind, life(), context()),
        ok = await plain((l) => (take(l, what) ? (l.pets.fed[kind]++, {}) : null));
      if (!ok) return false;
      host.ring('pick', { pitch: 1.3 });
      const now = bondOf(kind, life(), context()),
        [zh, en] = [beasts[kind].name[0].split('・')[1], beasts[kind].name[1].split(' ')[0]];
      host.tell(now > before ? `${zh}和你更熟了（${now} / 3）` : `${zh}吃得很快`, now > before ? `${en} trusts you more (${now} / 3)` : `${en} eats it all`);
      return true;
    },
    async tease(kind) {
      const ok = await plain((l) => (take(l, beasts[kind].dislikes) ? {} : null));
      if (ok) host.tell(...{ pigeon: ['一陣白羽毛拍在你臉上', 'A flurry of white feathers hits you in the face'], squirrel: ['牠一爪把魚乾踢下花台，吱吱罵了一串', 'It kicks the fish off the planter and scolds you'], shiba: ['牠連打三個噴嚏，背對著你坐下', 'It sneezes three times and sits with its back to you'], cat: ['她冷冷看了你一眼，走開了', 'She gives you a cold look and walks off'] }[kind]);
      return !!ok;
    },
    async barter() {
      let what = null,
        n = 0,
        seed = false,
        shells = 0;
      const ok = await plain((l) => {
        const e = l.exploration_cycle;
        what = ['char', 'bouquet', 'nuts'].find((k) => holds(l, k));
        if (!what || e.cycle_barter_used >= 2) return null;
        take(l, what);
        e.cycle_barter_used++;
        e.traded++;
        n = e.traded % 3 ? wage(l, { char: 80, bouquet: 220, nuts: 90 }[what]) : 0;
        // 混熟了，牠會多塞幾顆搖得響的空殼。身上最多帶五顆。
        shells = bondOf('squirrel', l, context()) >= 3 ? Math.max(0, min(nut.each, nut.max - host.has(NUT))) : 0;
        const gain = e.traded % 3 ? { col: n, items: [] } : { items: [{ id: COG, qty: 1 }] };
        if (shells) gain.items.push({ id: NUT, qty: shells });
        // 最要好的時候，牠把藏得最深的花種也掏出來。只有一次。
        if (bondOf('squirrel', l, context()) >= 3 && !l.found.includes('odd-seed')) ((seed = true), l.found.push('odd-seed'));
        return gain;
      });
      if (!ok) return false;
      receive([life().exploration_cycle.traded % 3 ? [`舊銅幣，值 ${n} 柯爾`, `old coins worth ${n} Col`, 1] : [...nameOf(COG), 1], ...(shells ? [[...nameOf(NUT), shells]] : []), ...(seed ? [['五色異變花種', 'a five-coloured seed', 1]] : [])]);
      return true;
    },
    async dig() {
      const ok = await plain((l) => (l.pets.bag_claimed ? null : ((l.pets.bag_claimed = true), stow(l, 'whet'), { col: 600 })));
      if (ok) receive([['600 柯爾', '600 Col', 1], [...trinkets.whet.name, 1]]);
      return !!ok;
    },
    async rub(id) {
      if (id === 'belly') {
        const ok = await plain((l) => (l.exploration_cycle.rubbed ? null : ((l.exploration_cycle.rubbed = true), {})));
        if (ok) (merry(), host.tell('心情很好。十分鐘內，在城裡奔跑不耗體力', 'You’re in high spirits. Sprinting in the city costs no stamina for 10 minutes'));
        else host.tell('牠翻過身，四腳朝天', 'It rolls over with all four paws in the air');
        return true;
      }
      let n = 0,
        five = false;
      const ok = await plain((l) => {
        const list = l.city_minigames.rubbings_collected;
        if (!l.city_minigames.book || list.includes(id)) return null;
        list.push(id);
        n = list.length;
        five = reliefs.slice(0, 5).every((o) => list.includes(o.id)) && !l.found.includes('scroll');
        if (five) l.found.push('scroll');
        if (n === reliefs.length) l.found.push('surveyor');
        return {};
      });
      if (!ok) return false;
      host.ring('pick');
      if (n === reliefs.length) host.tell('十處都拓齊了。取得 五梭城榮譽測繪師徽章', 'All ten rubbings are done. Received: Honorary Surveyor’s Badge');
      else if (five) host.tell('五道門都拓齊了。取得 五紋銅箔拓印長卷', 'All five gates are done. Received: Five-Mark Rubbing Scroll');
      else host.tell(`拓印 ${n} / ${reliefs.length}`, `Rubbings ${n} of ${reliefs.length}`);
      return true;
    },
    async sniff() {
      const l = life(),
        list = caches.filter((o) => full(o, l)),
        // 還沒拿過的優先。
        best = list.find((o) => first(o, l)) ?? list[0];
      if (!best) return host.tell('牠聞了一圈，搖搖頭。這一輪的箱子都翻過了', 'It sniffs around and shakes its head. Every crate is empty this round'), true;
      if (!(await plain((q) => (q.exploration_cycle.cycle_sniff_used ? null : ((q.exploration_cycle.cycle_sniff_used = true), {}))))) return false;
      trail = best.id;
      host.tell(`牠往${'金水木火土'[best.street]}街的後巷跑去。位置標在小地圖上了`, `It trots off toward the lanes behind ${['Metal', 'Tower', 'Wood', 'Fire', 'Earth'][best.street]} Avenue. The spot is on your minimap`);
      return true;
    },
    lead: () => later(follow),
    watch: (id) => later(() => host.watch(id)),
    async own(id) {
      const due = dueOf(context(), life());
      return settle(id, 'owned', due, '這間小屋是你的了', 'The loft is yours');
    },
    rent: (id) => settle(id, 'trial_3500', lease.trial, '短租辦好了。以後買斷可以全額折抵', 'The rental is settled. All of it counts if you buy later'),
    move: (id) => settle(id, 'trial_3500', 0, '搬好了', 'You have moved in'),
    async place() {
      const { lit } = context(),
        ok = await plain((l) => ((l.player_house.trophies_placed = [...new Set([...l.player_house.trophies_placed, ...lit])]), {}));
      if (ok) host.ring('confirm');
      return !!ok;
    },
    async tea(who) {
      return !!(await plain((l) => {
        const cup = ['tea', 'brew', 'dew'].find((k) => holds(l, k));
        if (!cup) return null;
        take(l, cup);
        if (!l.player_house.tea_guests_hosted.includes(who)) l.player_house.tea_guests_hosted.push(who);
        return {};
      }));
    },
    async adopt(kind) {
      const ok = await plain((l) => ((l.player_house.resident_pet = kind), {}));
      if (ok) host.tell(`${beasts[kind].name[0].split('・')[1]}搬進來了`, `${beasts[kind].name[1].split(' ')[0]} has moved in`);
      return !!ok;
    },
    async echo(what) {
      if (what === 'next') await plain((l) => ((l.player_house.echo_box_track = tracks[(tracks.indexOf(l.player_house.echo_box_track) + 1) % tracks.length]), {}));
      const now = life().player_house.echo_box_track;
      if (now === 'lake_bell_7s') host.after(7, () => host.bell(587.33));
      else D.forEach((hz, i) => host.after(i * (now === 'flute' ? 0.42 : 1.1), () => host.flute(now === 'flute' ? hz : hz / 2, now === 'flute' ? 0.38 : 1.2)));
      host.tell(...{ flute: ['早市的木笛', 'The market flute'], night_viola: ['五色花海的夜曲', 'A nocturne of the five meadows'], lake_bell_7s: ['清晨六點的鐘。等七秒', 'The six o’clock bell. Wait seven seconds'] }[now]);
      return true;
    },
    async give(id, item, back) {
      const ok = await plain((l) => {
        if (l.found.includes('gift-' + id) || !take(l, item)) return null;
        l.found.push('gift-' + id);
        if (back in trinkets) stow(l, back);
        return {};
      });
      if (ok && back === 'tip') trail = (caches.find((o) => full(o, life())) ?? {}).id ?? null;
      if (ok && back in trinkets) receive([[...trinkets[back].name, 1]]);
      return !!ok;
    },
    async book() {
      const ok = await plain((l) => (l.city_minigames.book ? null : ((l.city_minigames.book = true), { col: -100 })));
      if (ok) receive([['空頁拓印冊', 'a blank rubbing book', 1]]);
      return !!ok;
    },
    async photo(id) {
      const p = poses.find((o) => o.id === id),
        again = life().city_minigames.photos_album.includes(id);
      // 拍過但影像不在這台電腦上的可以重拍。
      if (!p || (again && host.prints.has(id))) return false;
      const ok = again || (await plain((l) => (l.city_minigames.photos_album.includes(id) ? null : (l.city_minigames.photos_album.push(id), pin(l, id, true), {}))));
      if (!ok) return false;
      host.snap(p.at, p.name, id);
      if (again) return host.tell(`《${p.name[0]}》重新拍好了`, `Took “${p.name[1]}” again`), true;
      host.tell(`《${p.name[0]}》收進相冊（${life().city_minigames.photos_album.length} / ${poses.length}）`, `“${p.name[1]}” is in your album (${life().city_minigames.photos_album.length} / ${poses.length})`);
      return true;
    },
    // 灰袍跑掉以後，地上留了東西。只說一次。
    async glimpse() {
      const ok = await plain((l) => (l.found.includes('grey-robe') ? null : (l.found.push('grey-robe'), {})));
      if (ok) host.tell('灰袍人影拐進巷子就不見了。地上有一滴松煙墨，還沒有乾', 'The grey figure slips round the corner and is gone. A drop of pine-soot ink on the ground is still wet');
      return !!ok;
    },
    // ---- 寄售台 ----
    async consign(what) {
      let col = 0,
        done = 0;
      const held = life().stall.order,
        deal = {
          hand: (l) => ((col = hand(l.stall)), (done = l.stall.done.length), col ? { col } : null),
          drop: (l) => (l.stall.order ? (Object.assign(l.stall, { order: '', grade: '' }), {}) : null),
        }[what] ?? ((l) => (accept(l.stall, context().lit.length, what) ? {} : null));
      if (!(await plain(deal))) return false;
      if (what === 'hand') host.ring('confirm'), host.tell(`交貨了。淨得 ${money(col)} 柯爾（${done} / ${orders.length}）`, `Delivered. You earned ${money(col)} Col (${done} / ${orders.length})`);
      else if (what === 'drop') host.tell(`退回了：${orderOf(held).text[0]}`, `Order returned: ${orderOf(held).text[1]}`);
      else host.ring('pick'), host.tell(`接下單子：${orderOf(what).text[0]}`, `Order taken: ${orderOf(what).text[1]}`);
      return true;
    },
    async hang(id) {
      const ok = await plain((l) => (pin(l, id, true) ? {} : null));
      if (ok) host.tell(`釘上去了（${life().player_house.wall_photos.length} / ${WALL}）`, `Pinned up (${life().player_house.wall_photos.length} / ${WALL})`);
      return !!ok;
    },
    async unhang(id) {
      const ok = await plain((l) => (pin(l, id, false) ? {} : null));
      if (ok) host.tell('拿下來，夾回相冊裡了', 'Taken down and put back in the album');
      return !!ok;
    },
    async seen(id) {
      // 染歪的布可以抵一次染料錢。
      const gift = id === 'quench',
        cloth = id === 'teapot';
      const ok = await plain((l) => (l.vignettes_seen.includes(id) ? null : (l.vignettes_seen.push(id), gift && stow(l, 'whet'), cloth && !l.found.includes('free-dye') && l.found.push('free-dye'), {})));
      if (ok && gift) receive([[...trinkets.whet.name, 1]]);
      if (ok && cloth) receive([['染歪的靛藍碎布', 'a scrap of ruined indigo cloth', 1]]);
      return !!ok;
    },
  };
  async function settle(id, state, col, zh, en) {
    const ok = await plain((l) => {
      const h = l.player_house;
      if (h.lease_state === 'owned') return null;
      h.lease_state = state;
      h.owned_street = id;
      return { col: -col };
    });
    if (!ok) return false;
    dwell();
    host.ring('confirm');
    host.tell(zh, en);
    return true;
  }
  // 小屋的門口跟著存檔走。
  function dwell() {
    const h = life().player_house,
      now = h.lease_state === 'none' ? '' : h.owned_street;
    if (now === home || now === 'none') return;
    home = now;
    if (now) (settleHome(now), host.moved(now));
  }
  const merry = () => (cheer = 600);

  // ---- 小遊戲 ----
  async function game(kind) {
    if (kind === 'watch' && life().exploration_cycle.cycle_watch_used >= 2) return;
    const r = await host.play(kind === 'cooking' ? 'griddle' : kind);
    if (!r) return;
    if (kind === 'knot') return r.ok ? ((await keep('grip')), receive([['防滑纏柄麻繩', 'a hemp wrap for your grip', 1]])) : host.tell('繩結散了，再打一次', 'The knot came apart. Try again');
    if (kind === 'watch') {
      if (!r.ok) return host.tell('游絲彈開了。沒收工錢，再試一次', 'The hairspring slipped. No fee this time. Try again');
      const third = life().city_minigames.watch_repairs_done === 2;
      await paid(r.quality === 'perfect' ? 250 : r.quality === 'good' ? 200 : 150, '修好了。工錢', 'Fixed. Your fee:', (l) => {
        l.exploration_cycle.cycle_watch_used++;
        l.city_minigames.watch_repairs_done++;
        if (third) l.found.push('watch-2117');
      });
      if (third) host.after(3.4, () => host.tell('指針停在 21:17。假潮表寫的漲潮是 22:00，早了四十三分鐘', 'The hands stopped at 21:17. The false table says high water at 22:00, forty-three minutes later'));
      return;
    }
    // 掌鍋：翻早了黏臉，翻晚了變炭。
    const { early = 0, late = 0, hits = 0 } = r;
    await plain((l) => {
      l.city_minigames.cooked++;
      stow(l, 'cakebit', hits >= 4 ? 3 : 1);
      if (late) stow(l, 'char');
      return {};
    });
    if (early) mess.add('caramel');
    if (hits >= 5) (host.eat(true), host.tell('五塊都翻得剛好！榛婆請你吃了一塊特大的，撐二十五分鐘，還包了蜜餅碎', 'Five perfect flips! Granny Hazel gives you an extra-large one that lasts 25 minutes, and a bag of crumbs'));
    else if (late) host.tell(early ? '臉上黏了焦糖，鍋裡還多了一塊黑炭焦餅' : '翻晚了。取得 黑炭焦餅，還有一些蜜餅碎', early ? 'Caramel on your face, and a lump of charcoal in the pan' : 'Too late. Received: charcoal cake, and some crumbs');
    else host.tell(early ? '翻早了，焦糖黏在臉上。取得 蜜餅碎' : '還不錯。取得 蜜餅碎', early ? 'Too early. Caramel on your face. Received: honey-cake crumbs' : 'Not bad. Received: honey-cake crumbs');
  }
  async function perform(id) {
    const r = await host.play('song', { name: songs[id], bpm: songs[id][2] });
    if (!r) return;
    if (r.share < 0.8) return host.tell(`跟上了 ${floor(r.share * 100)}%。到八成就會有人停下來聽`, `You kept up with ${floor(r.share * 100)}%. At 80% people will stop to listen`);
    const again = life().exploration_cycle.cycle_songs.includes(id);
    const learn = (l) => l.city_minigames.music_cleared.includes(id) || l.city_minigames.music_cleared.push(id);
    if (again) return await plain((l) => (learn(l), {})), host.tell('路人又鼓了一次掌', 'The crowd applauds again');
    await paid(200, '路人圍過來鼓掌。打賞', 'A crowd gathers and claps. Tips:', (l) => (learn(l), l.exploration_cycle.cycle_songs.push(id)));
  }
  // 跟著墨紋上屋頂：牠從還沒去過的那一條帶路，箱子的位置標在小地圖上。
  let lured = null,
    peeking = 0;
  function follow() {
    const got = life().pets.roofs,
      box = boxes.find((o) => !got.includes(o.id)) ?? boxes[life().exploration_cycle.n % boxes.length],
      route = routes.find((r) => r.id === box.route),
      from = route.ladders[0];
    lured = got.includes(box.id) ? null : box;
    host.blink(() => {
      host.perch(from.top, from.way + Math.PI);
      if (lured) host.tell('墨紋回頭看了你一眼，沿著木板道往前走。箱子的位置標在小地圖上了', 'Inky looks back at you once, then pads off along the boards. The box is on your minimap');
      else host.tell(...route.name);
    });
  }
  async function unlock(box) {
    const o = roofs.find((r) => r.id === box.id),
      ok = await plain((l) => (l.pets.roofs.includes(o.id) ? null : (l.pets.roofs.push(o.id), o.keep && !l.found.includes(o.keep) && l.found.push(o.keep), { items: o.items })));
    if (!ok) return false;
    if (lured === box) lured = null;
    host.ring('pick', { pitch: 0.8 });
    host.tell(...o.text);
    host.after(3.4, () => receive(o.items.map((i) => [...nameOf(i.id), i.qty])));
    return true;
  }
  // 屋頂上只碰得到屋頂上的東西。
  function above(at) {
    const l = life(),
      close = (o, d = 4) => gap(o, at) < d && Math.abs(o.y - at.y) < 1.6,
      list = [];
    for (const o of ladders) if (close(o.top, 2.4)) list.push({ id: o.id, ...o.top, wide: 0.2, prompt: ['爬下梯子', 'Climb down'], use: () => host.climb(o, false) });
    for (const o of boxes) if (close(o) && !l.pets.roofs.includes(o.id)) list.push({ id: 'box-' + o.id, x: o.x, y: o.y, z: o.z, wide: 0.6, prompt: ['打開鐵箱', 'Open the iron box'], use: () => unlock(o) });
    for (const o of reliefs) if (o.high && close(o)) list.push(o);
    for (const r of routes) if (r.glass && close(r.glass)) list.push({ id: 'spyglass', ...r.glass, wide: 0.3, prompt: ['看單筒鏡', 'Look through the spyglass'], use: () => ((peeking = 6), host.peer(true), true) });
    return list;
  }

  // ---- 走動時 ----
  const all = [
    ...doors.map((o) => [o, (c) => knock(o.n, c)]),
    ...trades.map((o) => [o, (c) => counterScript(o.kind, c)]),
    ...reliefs.map((o) => [o, (c) => reliefScript(o, c)]),
    ...homes.map((h) => [{ id: 'let-' + h.id, ...h.door, wide: 0.8, talk: true, name: h.name, prompt: ['看招租的木牌', 'Read the “To Let” sign'] }, (c) => leaseScript(h, c)]),
    ...stops.map((o) => [o, (c) => stopScript(o, c)]),
    [table, tableScript],
    [box, (c) => boxScript({ ...c, yard: host.yard() })],
    ...counters.map((o) => [o, o.id === 'consign' ? deskScript : boothScript(o)]),
  ];
  const scripts = new Map([...all.map(([o, fn]) => [o.id, fn]), ...guards.map((o) => [o.id, (c) => guardScript(o.id, c)])]);
  return {
    async act(deed, more) {
      const [, verb, ...rest] = deed.split(':');
      return !!(await deeds[verb](...rest, ...(more === undefined ? [] : [more])));
    },
    // 對話的底稿：門、櫃檯、浮雕、動物和小屋裡的擺設。
    script(id) {
      const c = context();
      if (scripts.has(id)) return scripts.get(id)(c);
      if (id.startsWith('beast-')) return beastScript(id.slice(6), c);
      if (id.startsWith('cabin-')) return houseScript(id, c);
      return null;
    },
    // 人物身上多出來的話題。
    weave(id, base) {
      const c = context();
      return base ? weave(base, lifeTopics.filter((t) => t.who === id && t.when(c)).slice(0, 4), c) : base;
    },
    around(at) {
      if (at.high) return above(at);
      if ((at.y ?? 0) > 20) return [];
      const l = life(),
        list = all.map(([o]) => o).filter((o) => !o.high && gap(o, at) < 4 && !(o.id.startsWith('let-') && (l.player_house.lease_state === 'owned' || o.id === 'let-' + home)));
      const dirty = mess.now;
      if (dirty.caramel || dirty.breath) for (const o of fountains) if (gap(o, at) < 6.5) list.push({ ...o, use: () => (dirty.caramel ? deeds.wipe('caramel') : (mess.clear('breath', 'drunk'), host.tell('在噴泉邊吹了一會兒風，酒醒了', 'The breeze off the fountain clears your head'), true)) });
      if (dirty.frost && gap(scraper, at) < 4) list.push({ ...scraper, use: deeds.stamp });
      for (const o of ladders) if (gap(o.foot, at) < 3) list.push({ id: o.id, ...o.foot, wide: 0.4, prompt: ['爬上屋頂', 'Climb to the roof'], use: () => host.climb(o, true) });
      for (const o of caches) if (gap(o, at) < 4 && full(o, l)) list.push({ ...o, talk: false, use: () => search(o) });
      for (const g of host.watchmen()) if (gap(g, at) < 3) list.push({ ...guards.find((o) => o.id === g.id), x: g.x, z: g.z, wide: 0.6, talk: true, height: 1.76 });
      for (const [kind, b] of Object.entries(beasts)) {
        const one = host.animals().filter((a) => a.kind === b.model && !a.air && gap(a, at) < 3).sort((m, n) => gap(m, at) - gap(n, at))[0];
        if (one) list.push({ id: 'beast-' + kind, x: one.x, z: one.z, wide: 0.7, talk: true, height: 0.5, name: b.name, prompt: ['蹲下來看' + b.name[0].split('・')[1], 'Crouch by ' + b.name[1].split(' ')[0]] });
      }
      return list;
    },
    // 小地圖上的位置：阿柴找到的，和測繪師看得到的全部。
    get spots() {
      const l = life();
      if (l.found.includes('surveyor')) return [...caches.filter((o) => full(o, l)), ...boxes.filter((o) => !l.pets.roofs.includes(o.id))];
      return [...(trail ? caches.filter((o) => o.id === trail) : []), ...(lured ? [lured] : [])];
    },
    // 測繪台上挑了要標的東西。
    get flags() {
      const l = life(),
        { pins } = l.travel;
      // 四十公尺內正在演的小劇場，亮一點茶話微光。
      const c = context();
      return [
        ...(here ? onNow(c).map(placeOf).filter((o) => gap(o, here) < 40) : []).map((o) => ({ x: o.x, z: o.z, kind: 'play' })),
        ...(pins.includes('trade') ? trades : []).map((o) => ({ x: o.x, z: o.z, kind: 'trade' })),
        ...(pins.includes('door') ? doors.filter((o) => !l.doors_completed.includes(o.id)) : []).map((o) => ({ x: o.x, z: o.z, kind: 'door' })),
        ...(pins.includes('cache') ? caches.filter((o) => full(o, l)) : []).map((o) => ({ x: o.x, z: o.z, kind: 'cache' })),
        ...(pins.includes('home') && l.player_house.lease_state !== 'owned' ? homes : []).map((h) => ({ x: h.door.x, z: h.door.z, kind: 'home' })),
      ];
    },
    get life() {
      return life();
    },
    // 在工作檯做成一件：手上有單子就算那一張，沒有就領練手的工錢。傳回 'order'，或領到多少。
    async crafted(craft, quality) {
      let n = 0,
        order = false;
      const ok = await plain((l) => ((order = make(l.stall, craft, quality)) ? {} : ((n = wage(l, practice[quality] ?? practice.normal)), { col: n })));
      return !ok ? null : order ? 'order' : n;
    },
    // 拱廊底下擺出來的東西。
    stall: {
      shelf: (craft) => (fairOpen(host.view()) ? shelf(host.view().side, craft) : -1),
      sent: () => floor((life().stall.done.length + 2) / 3),
    },
    // 小劇場要看的進度。
    get now() {
      return context();
    },
    get cabin() {
      return life().player_house.lease_state !== 'none';
    },
    full: (id) => full(caches.find((o) => o.id === id), life()),
    get merry() {
      return cheer > 0;
    },
    cheer: merry,
    // 身上的狼狽，介面和走路要看。
    mess,
    // 回到小屋。阿柴在家就會迎上來。
    entered(id) {
      if (id === 'cabin' && life().player_house.resident_pet === 'shiba') (merry(), host.after(1.4, () => host.tell('阿柴搖著尾巴撲上來。十分鐘內，在城裡奔跑不耗體力', 'Shiba bounds up, tail wagging. Sprinting in the city costs no stamina for 10 minutes')));
    },
    // 在野外打倒了一隻。
    felled: () => downs++,
    quit() {
      if (peeking) (host.peer(false), (peeking = 0));
    },
    update(dt, safe, at, zone, sea = null) {
      mess.step(dt, sea, host.gear().boots, safe && !sea);
      here = at && safe ? at : null;
      dwell();
      if (at) explore(at, zone);
      cheer = Math.max(0, cheer - dt);
      if (peeking && (peeking = Math.max(0, peeking - dt)) === 0) host.peer(false);
      // 探索週期：累積時間、打倒十隻，或出城夠久再回來。
      clock += dt;
      since += dt;
      const e = life().exploration_cycle;
      let due = e.seconds + clock >= cycle.seconds || downs >= 10;
      if (!safe) out += dt;
      else {
        if (out >= cycle.away) due = true;
        out = 0;
      }
      if (due) {
        // 打到一半就先記著，回城才換。
        if (!safe) return;
        clock = since = downs = 0;
        trail = null;
        plain((l) => (renew(l), {})).then((ok) => ok && host.tell('後巷的補給箱換過一輪了', 'The supply crates in the back lanes have been restocked'));
      } else if (since > 180) {
        const add = min(clock, 600);
        clock = since = 0;
        plain((l) => ((l.exploration_cycle.seconds += add), {}));
      }
    },
  };
}
