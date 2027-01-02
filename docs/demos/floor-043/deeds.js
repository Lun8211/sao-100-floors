// 境域裡走到哪裡做什麼：修機偶、採花、開箱、整備、關閥、搭礦車、看刻文，以及每件事做成以後記到存檔。
import { chests, hearth, burls, altar, spears, coat, blooming } from './root-plan.js';
import { caches, court, herd, pipe, rests, stash, valve } from './kiln-plan.js';
import { boarding, caches as crates, claws, court as terrace, hoard, plate, rests as posts, stands, swarm, upper } from './rail-plan.js';
import { BLUE, arbiter, brood, buoys, court as pool, hoard as saltbox, isle, refuge, steps, winch } from './tide-plan.js';
import { ORANGE, baskets, boulder, caches as vaults, court as scaffold, hoard as orangebox, marks, patrol, pins, rests as troughs, wedge, wedges } from './quarry-plan.js';
import { entrance, camp, loot, mend } from './duel-plan.js';
import { bills, sites, spots } from './story.js';
import { anvil, ascent, summit } from './passage.js';
import { heart } from './crown-plan.js';
import { BEARING, JOINT } from './wares.js';
import { AMBER, BLOSSOM, CANVAS, GEAR, GLASS, NITRATE, POWDER, PURE, SPIKE, WOOL } from './wares.js';
import { corner, step } from './layout.js';
import { zoneOf } from './walk.js';
import { battleSights } from './sight-plan.js';
import { WEDGE } from './wares.js';
import { GATE, TOP, bridges, camp as aloft, caches as lofts, crank, door, foot, garrison, gateway, golden, inCamp, inHall, inKeep, indoors, passed, purse, state as tower, storey, threshold, doorstep, twins, waystone, wayTo } from './spire-plan.js';
import { chore } from './raid-hud.js';
import { lead } from './walk.js';
import { everyScene, people, vanguard } from './story.js';

const { hypot, atan2, sin, cos, PI, min } = Math;
const parts = bills['fit-goggles'].items,
  cloth = bills['forge-cloak'].items,
  steel = bills['forge-bracers'].items,
  brew = bills['forge-boots'].items,
  sole = bills['fit-treads'].items,
  // 做斗篷以前的這幾步才需要採花。
  picking = ['win-gears', 'fit-goggles', 'pack-cloak'];
// 淺白花海的入口。倒下以後從這裡重新開始，幼鹿看不到這麼遠。
const mouth = (k) => {
  const a = k * step,
    r = corner + 41,
    x = 2;
  return { x: r * sin(a) + x * cos(a), z: x * sin(a) - r * cos(a) };
};
const verge = mouth(2.5),
  brim = mouth(4.5),
  bank = mouth(0.5),
  rim = mouth(3.5),
  // 洛安平時停車的地方。
  curb = (({ x, z, yaw }) => ({ x, z, yaw }))(spots.get('rowan')),
  street = (({ x, z, yaw }) => ({ x, z, yaw }))(spots.get('corin'));
// host：shared()、clash()、stage()、valve()、formal、ride()、glide(id, back)、folk()、tell(zh, en)、pack()。
export function createDeeds(host) {
  const shared = () => host.shared(),
    duel = () => host.clash().duel,
    act2 = () => shared()?.grove,
    kiln = () => shared()?.kiln,
    ridge = () => shared()?.rail,
    mere = () => shared()?.tide,
    ink = () => shared()?.quarry,
    spire = () => shared()?.spire,
    foe = (id) => duel().foes.find((q) => q.id === id),
    // 採過的地方要隔開，不能站著不動一直採。
    picked = [];
  // 花海裡的隱藏鐵箱。阿爾登標過以後才上小地圖。
  const meadow = ['F06', 'F07', 'F08', 'F09', BLUE];
  const boxes = [...chests.map((c) => ({ ...c, zone: 'W03', book: act2, scene: 'grove' })), ...caches.map((c) => ({ ...c, zone: 'W04', book: kiln, scene: 'kiln' })), { ...stash, zone: 'F07', book: kiln, scene: 'kiln' }, ...crates.map((c) => ({ ...c, zone: 'W01', book: ridge, scene: 'rail' })), { ...hoard, zone: 'F09', book: ridge, scene: 'rail' }, { ...saltbox, zone: BLUE, book: mere, scene: 'mirror' }, ...vaults.map((c) => ({ ...c, zone: 'W05', book: ink, scene: 'quarry' })), { ...orangebox, zone: ORANGE, book: ink, scene: 'quarry' }, ...[...lofts, golden].map((c) => ({ ...c, zone: 'tower', book: spire, scene: 'keep', col: purse }))].map((c) => ({ ...c, wide: 0.3, prompt: c.id === golden.id ? ['打開黃金鐵箱', 'Open the gilt chest'] : ['打開鐵箱', 'Open the iron chest'], use: () => open(c) }));
  const havens = [
    { id: 'hearth', zone: 'W03', ...hearth, wide: 0.6, prompt: ['在營火旁整備', 'Rest at the campfire'], use: rest },
    ...rests.map((o) => ({ id: o.id, zone: 'W04', x: o.x, z: o.z, wide: 0.6, prompt: ['在水缸旁整備', 'Rest at the water jar'], use: () => rest(o) })),
    ...posts.map((o) => ({ id: o.id, zone: 'W01', x: o.x, z: o.z, wide: 0.6, prompt: ['在工棚旁整備', 'Rest at the work shed'], use: () => rest(o) })),
    ...troughs.map((o) => ({ id: o.id, zone: 'W05', x: o.x, z: o.z, wide: 0.6, prompt: ['在石水槽旁整備', 'Rest at the stone trough'], use: () => rest(o) })),
  ];
  const mark = { spears: { id: 'spears', ...spears, wide: 0.6, prompt: sites.get('spears').prompt, talk: true }, lid: { id: 'lid', x: valve.x, z: valve.z, wide: 0.7, prompt: sites.get('lid').prompt, talk: true }, valve: { id: 'valve', x: valve.x, z: valve.z, wide: 0.7, prompt: ['轉動總減壓銅閥', 'Turn the main relief valve'], use: () => host.valve() }, claws: { id: 'claws', ...claws, wide: 1.6, prompt: sites.get('claws').prompt, talk: true }, plate: { id: 'plate', ...plate, wide: 0.9, prompt: sites.get('plate').prompt, talk: true }, cart: { id: 'cart', ...boarding, wide: 0.9, use: () => board() }, down: { id: 'cart-down', ...upper, wide: 0.9, prompt: ['搭接駁車回碼頭', 'Ride the shuttle to the dock'], use: () => board() } };
  const aboard = { ride: ['坐上礦車', 'Board the mine cart'], up: ['搭接駁車到台地', 'Ride the shuttle to the terrace'], idle: ['看看礦車', 'Look at the mine cart'] };
  // 接了任務，洛安才在碼頭裝配重。直達網址是展示，直接能坐。
  const manned = () => !host.formal || anvil.includes(host.stage());
  function board() {
    if (duel().engaged) return host.tell('附近還有敵人，不能上車', 'You can’t board with enemies nearby'), false;
    if (!duel().rail.open && !manned()) return host.tell('車斗裡還沒裝配重。這輛車歸洛安管，人在金門裡的金街口', 'There’s no ballast in it yet. The cart is Rowan’s, just inside the Metal Gate'), false;
    host.ride().then((ok) => ok || host.tell('礦車還沒備好，再等一下', 'The cart isn’t ready yet'));
    return true;
  }
  // ---- 階硯臺 ----
  const etched = { wedge1: { ...wedges[0], wide: 0.7, prompt: sites.get('wedge1').prompt, talk: true }, wedge2: { ...wedges[1], wide: 0.7, prompt: sites.get('wedge2').prompt, talk: true }, marks: { ...marks, wide: 1.5, prompt: sites.get('marks').prompt, talk: true } },
    heft = (n) => [['一', '兩', '三', '四'][n - 1], ['one', 'two', 'three', 'four'][n - 1]];
  // 採石場裡伸手搆得到的：石料、吊籃、定位銷、鬆石和主楔。
  function crags(at, near) {
    const { quarry } = duel(),
      clash = host.clash(),
      held = quarry.carrying,
      list = [];
    for (const o of baskets) {
      const b = quarry.bridge(o.id),
        pile = quarry.within(o.id);
      if (!near(o)) continue;
      if (held && !b.pinned) list.push({ ...o, id: 'load-' + o.id, wide: 1, prompt: ['放進吊籃', 'Load the basket'], use: () => duel().fill(o.id) });
      else if (!held && pile.length) {
        const [zh, en] = heft(pile.at(-1).weight);
        list.push({ ...o, id: 'take-' + o.id, wide: 1, prompt: [`取出${zh}份重的石料`, `Take out the ${en}-dot stone`], use: () => duel().fill(o.id) });
      }
    }
    // 花了力氣才放下，比旁邊的吊籃都遠一點，不搶提示。
    if (held) return list.length ? list : [{ id: 'drop', x: at.x, z: at.z, wide: -1.6, prompt: ['放下石料', 'Set the stone down'], use: () => duel().letGo() }];
    for (const o of quarry.stones)
      if (o.where === 'ground' && near(o)) {
        const [zh, en] = heft(o.weight);
        list.push({ id: 'lift-' + o.id, x: o.x, z: o.z, wide: 0.5, prompt: [`抱起${zh}份重的石料`, `Lift the ${en}-dot stone`], use: () => duel().haul(o.id) || (duel().engaged && host.tell('附近還有敵人，騰不出手', 'You can’t lift it with enemies nearby'), false) });
      }
    for (const o of pins) if (near(o) && quarry.bridge(o.id).level && !quarry.bridge(o.id).pinned) list.push({ ...o, id: 'pin-' + o.id, wide: 0.6, prompt: ['插上定位銷', 'Set the locking pin'], use: () => duel().pin(o.id) });
    if (quarry.loose && near(boulder)) list.push({ ...boulder, id: 'boulder', wide: 1, prompt: ['推下鬆石', 'Push the loose boulder'], use: () => (quarry.loose = false, clash.shove(), true) });
    if (!quarry.pried && near(wedge)) list.push({ ...wedge, wide: 0.9, prompt: ['撬起三號楔', 'Pry wedge #03 loose'], use: () => pry() });
    for (const o of wedges) if (near(o)) list.push(etched[o.id]);
    if (ink().cleared && near(marks)) list.push(etched.marks);
    return list;
  }
  function pry() {
    if (duel().engaged) return host.tell('附近還有敵人，騰不出手', 'You can’t do this with enemies nearby'), false;
    if (!duel().quarry.open) return host.tell('鏈子另一頭還吊著斷橋，拉得死緊。先把三座橋都放平、插上定位銷', 'The chains are still holding up a broken bridge. Level all three and set their pins first'), false;
    host.valve('wedge');
    return true;
  }
  // ---- 鏡堤 ----
  const lamps = buoys.map((o) => ({
    id: o.id,
    x: o.x,
    z: o.z,
    wide: 1.5,
    prompt: ['點亮航標', 'Light the buoy'],
    use: () => kindle(o),
  }));
  const lines = buoys.map((o) => ({ id: 'line-' + o.id, x: o.x, z: o.z, wide: 1.5, prompt: ['搭滑索回曬索亭', 'Ride the cable to the winch shed'], use: () => slide(o.id, true) }));
  const shed = { ...winch, wide: 0.8, prompt: ['搭滑索到最遠的航標', 'Ride the cable to the farthest lit buoy'], use: () => slide(buoys.filter((o) => mere().lit.includes(o.id)).at(-1).id, false) };
  function slide(id, back) {
    if (duel().engaged) return host.tell('附近還有敵人，不能上滑索', 'You can’t take the cable with enemies nearby'), false;
    return host.glide(id, back);
  }
  async function kindle(o) {
    // 浮筒又滑又晃，泡在水裡搆不到燈。
    if (duel().tide.mode !== 'ice') return host.tell('浮筒太滑，在水裡爬不上去。要站在冰上才點得到', 'The float is too slick to climb from the water. You have to stand on ice to reach the lamp'), false;
    if (mere().lit.includes(o.id)) return false;
    host.clash().light(o.id);
    const n = mere().lit.length + 1;
    host.tell(`航標已點亮 ${n} / 3。銅座裡抽出一片防潮蠟紙`, `Buoy lit ${n} / 3. A waxed slip was sealed in the brass`);
    await shared().note((a, b, m, t) => t.lit.includes(o.id) || t.lit.push(o.id));
    if (n < 3) setTimeout(() => host.tell('外海的暗潮弱了三成。石台上可以歇腳，也搭得到回城的滑索', 'The undertow has weakened by 30%. You can rest on the stone and ride the cable home'), 4200);
    else setTimeout(() => host.tell('三座航標都亮了。塔前的水面起了一道弧光', 'All three buoys are lit. A crescent of light rises on the water before the tower'), 4200);
    return true;
  }
  // ---- 孤塔 ----
  // 這一趟開始以前就過了幾座橋。那幾座的守衛不再出現，走在橋上的時候不會憑空消失。
  let settled = null,
    here = null,
    knocking = false;
  const beside = (o, at, r = 6) => hypot(o.x - at.x, o.z - at.z) < r && Math.abs((o.y ?? 0) - (at.y ?? 0)) < 2.5,
    calm = () => !duel().engaged || (host.tell('附近還有敵人，騰不出手', 'You can’t do this with enemies nearby'), false),
    pair = twins.map((o) => ({ ...o, wide: 0.6, prompt: ['踩下共振踏板', 'Step on the plate'], use: () => duel().spire.stamp() !== null })),
    beatNow = ['對準拍子踩下去', 'Step on the beat'],
    wheel = { ...crank, wide: 0.5, prompt: ['搖動絞盤', 'Turn the winch'], use: () => duel().tend({ ...crank, kind: 'crank', time: 5.8 }) },
    stoneOf = { camp: { ...aloft.stone, id: 'camp', wide: 0.7, prompt: sites.get('camp').prompt, name: sites.get('camp').name, talk: true }, base: { ...waystone, id: 'base', wide: 0.7, prompt: sites.get('base').prompt, name: sites.get('base').name, talk: true }, plaza: { ...sites.get('plaza'), wide: 3.4, talk: true } },
    unlit = { ...stoneOf.camp, prompt: ['點亮路石', 'Light the waystone'], talk: false, use: () => brighten() },
    hearthfire = { ...aloft.fire, wide: 0.2, prompt: ['在營火旁整備', 'Rest at the campfire'], use: rest },
    gates = { ...gateway, wide: 1.4, prompt: ['推開圓廳大門', 'Push open the hall doors'], use: () => knock() },
    leave = { id: 'leave', x: threshold.x, y: TOP, z: threshold.z, wide: 1.2, prompt: ['離開圓廳', 'Leave the hall'], use: () => host.pass(doorstep) },
    above = { id: 'upward', ...sideOf(-41.6), wide: 1.6, prompt: ['通往第 44 層的門', 'The door to Floor 44'], use: () => (host.tell('第 44 層已經解鎖。那一層還沒有做出來，先回五梭城歇一歇', 'Floor 44 is unlocked. It hasn’t been built yet, so rest in the City of Five Shuttles for now'), true) };
  function sideOf(v) {
    // 出口在大門的正對面。
    const k = v / 40.4;
    return { x: threshold.x * k + (1 - k) * heart.x, y: TOP, z: threshold.z * k + (1 - k) * heart.z };
  }
  async function brighten() {
    if (spire().camp) return false;
    host.clash().ring('bell', { pitch: 1.2 });
    await shared().note((a, b, m, t, q, k) => (k.camp = true));
    host.tell('路石點亮了。倒下以後從這裡重新開始', 'The waystone is lit. If you fall, you start again from here');
    return true;
  }
  // 推門要用上全身的力氣，門縫開了才一起衝進去。
  function knock() {
    if (knocking || !calm()) return false;
    const clash = host.clash(),
      { raid } = clash.duel;
    if (!clash.foes.arena.here && !spire().cleared) return clash.foes.arena.summon(), host.tell('大家還在就位，再等一下', 'Everyone is still getting into place'), false;
    knocking = true;
    clash.foes.keep.part();
    clash.ring('crack', { pitch: 0.3, gain: 1.1 });
    clash.rumble.creak(2.4);
    setTimeout(() => {
      host.pass(threshold, () => {
        knocking = false;
        if (spire().cleared || raid.stage !== 'idle') return;
        raid.five = [act2, kiln, ridge, mere, ink].every((book) => book().read);
        raid.enter();
        shared().note((a, b, m, t, q, k) => (k.opened = true));
      });
    }, 1300);
    return true;
  }
  // 走到多高記到多高，鐵閘卡死了也記下來。
  let told = 0;
  function climb(at) {
    const k = spire(),
      n = indoors(at) ? passed(at.y) : 0;
    if (!indoors(at)) return void (told = 0);
    const gate = duel().spire.gate.forever;
    if ((k.entered && n <= k.climbed && (k.gate || !gate)) || told === n + 10 * gate + 1) return;
    told = n + 10 * gate + 1;
    shared().note((a, b, m, t, q, o) => ((o.entered = true), (o.climbed = Math.max(o.climbed, n)), (o.gate ||= gate)));
  }
  // 塔裡伸手搆得到的。
  function aloftAround(at) {
    const list = [],
      floor = storey(at),
      { spire: run, raid, hero } = duel();
    // 手上正忙著，提示先收起來。
    if (hero.act?.kind === 'tend') return list;
    if (floor === 'hall') {
      const job = raid.near();
      if (job) list.push({ id: 'chore-' + job.kind + job.id, x: job.x, y: TOP, z: job.z, wide: 0.9, prompt: chore(job), use: () => duel().tend(job) });
      if (raid.stage === 'over') {
        if (beside(leave, at)) list.push(leave);
        if (beside(above, at) && host.clash().finale.door > 0.6) list.push(above);
      }
      return list;
    }
    for (const c of boxes) if (c.scene === 'keep' && beside(c, at) && !spire().chests.includes(c.id) && (c.id !== golden.id || run.gate.chest > 0)) list.push(c);
    if (floor === 'bridge3' && !run.gate.forever && run.gate.left <= 0) {
      for (const o of pair) if (beside(o, at)) list.push(run.gate.count ? { ...o, prompt: beatNow } : o);
      if (beside(wheel, at)) list.push(wheel);
    }
    if (floor === 'bridge1' && beside(sites.get('relic'), at)) list.push({ ...sites.get('relic'), wide: 0.4, talk: true });
    if (floor === 'camp') {
      list.push(...[spire().camp ? stoneOf.camp : unlit, hearthfire, { ...sites.get('aidbox'), wide: 0.5, talk: true }].filter((o) => beside(o, at)));
    }
    if (beside(stoneOf.base, at)) list.push(stoneOf.base);
    if (beside(gates, at) && !knocking) list.push(spire().cleared ? { ...gates, prompt: ['走進圓廳', 'Enter the hall'] } : gates);
    return list;
  }
  let camped = null,
    seen = null;
  function rest(jar) {
    const clash = host.clash(),
      { hero } = clash.duel;
    if (clash.duel.engaged) return host.tell('附近還有敵人，沒辦法休息', 'You can’t rest with enemies nearby'), false;
    if (jar?.id) camped = jar.id;
    clash.supply();
    hero.hp = hero.max;
    // 有了榛婆的配方，歇腳的地方就能自己烤。
    if (shared().side.rod) clash.duel.eat();
    const full = act2().oil >= coat.charges,
      mixed = !full && shared().brew();
    host.pack();
    clash.ring('confirm');
    host.tell(
      '生命和隨身補給已補滿。' + (shared().side.rod ? '順手烤了一塊焦糖蜜餅。' : '') + (mixed ? '用一份桐油補滿了油壺' : full ? '' : '身上沒有桐油，油壺沒有補'),
      'HP and supplies restored. ' + (shared().side.rod ? 'You baked a honey cake. ' : '') + (mixed ? 'One tung oil refilled the flask' : full ? '' : 'No tung oil, so the flask was not refilled'),
    );
    return true;
  }
  const named = ({ id, qty }, i = 0) => [loot[id].name_zh, loot[id].name_en][i] + ' ×' + qty;
  // 拿到幾樣東西，記帳並說一聲。
  async function gain(items, col = 0) {
    items = [].concat(items);
    await shared().earn({ exp: 0, col, items });
    host.pack();
    const sum = col ? [col.toLocaleString('en-US') + ' 柯爾', col.toLocaleString('en-US') + ' Col'] : null;
    host.tell('取得 ' + [...items.map((o) => named(o)), ...(sum ? [sum[0]] : [])].join('、'), 'Received: ' + [...items.map((o) => named(o, 1)), ...(sum ? [sum[1]] : [])].join(', '));
  }
  async function open(c) {
    if (c.book().chests.includes(c.id)) return;
    const clash = host.clash();
    clash.foes[c.scene][['rail', 'mirror', 'quarry', 'keep'].includes(c.scene) ? 'chest' : 'open'](c.id);
    clash.ring('pick');
    if (c.id === golden.id) clash.duel.spire.settle({ chest: true });
    await shared().note((a, b, m, t, q, k) => ({ grove: a, kiln: b, rail: m, mirror: t, quarry: q, keep: k })[c.scene].chests.push(c.id));
    await gain(c.gift, c.col);
  }
  async function pick(at) {
    const n = shared().pack.blossom + 1;
    picked.push({ x: at.x, z: at.z });
    host.clash().pluck();
    await shared().earn({ exp: 0, col: 0, items: [{ id: BLOSSOM, qty: 1 }] });
    host.pack();
    host.tell(`林下粉英 ${n} / ${cloth[BLOSSOM]}`, `Woodland Blossom ${n} / ${cloth[BLOSSOM]}`);
  }
  return {
    board,
    // 花海裡還沒打開的鐵箱。
    stashes: () => boxes.filter((c) => meadow.includes(c.zone) && !c.book().chests.includes(c.id)).map((c) => ({ x: c.x, z: c.z })),
    // 身邊能互動的東西。
    around(at) {
      if (!shared() || !host.clash()) return [];
      if (indoors(at)) return aloftAround(at);
      const list = [],
        zone = zoneOf(at),
        near = (o) => hypot(o.x - at.x, o.z - at.z) < 6,
        ailing = duel().ailing;
      if (ailing) list.push({ id: 'mend-' + ailing.id, x: ailing.x, z: ailing.z, wide: mend.near - 1.8, prompt: { fawn: ['替幼鹿換上微齒輪', 'Fit the fawn’s cog'], vialbug: ['替藥罐蟲抹上蜂蜜', 'Honey the vialbug'], chick: ['搖小鈴給雛怪聽', 'Ring the bell for the chick'], hound: ['替獵犬補釉', 'Reglaze the hound'] }[ailing.kind] ?? ['替木傀上油', 'Oil the puppet'], use: () => duel().mend(ailing.id) });
      for (const o of havens) if (o.zone === zone && near(o)) list.push(o);
      for (const c of boxes) if (c.zone === zone && near(c) && !c.book().chests.includes(c.id)) list.push(c);
      if (zone === 'W03') {
        if (act2().cleared && near(spears)) list.push(mark.spears);
        if (!list.length && picking.includes(host.stage()) && shared().pack.blossom < cloth[BLOSSOM] && blooming(at) && !duel().engaged && picked.every((o) => hypot(o.x - at.x, o.z - at.z) > 2.6))
          // 花就在腳邊，比其他東西都遠一點，不搶提示。
          list.push({ id: 'blossom', x: at.x, z: at.z, wide: -1.6, prompt: ['採一束林下粉英', 'Pick a woodland blossom'], use: () => pick(at) });
      }
      if (zone === 'W04' && near(valve)) {
        if (!duel().kiln.shut) list.push(mark.valve);
        else if (kiln().cleared) list.push(mark.lid);
      }
      if (zone === 'W01' && !duel().rail.riding) {
        const { open } = duel().rail;
        if (near(boarding) && !host.clash().foes.rail.up) list.push({ ...mark.cart, prompt: aboard[open ? 'up' : manned() ? 'ride' : 'idle'] });
        if (open && near(upper) && host.clash().foes.rail.up) list.push(mark.down);
        if (open && near(claws)) list.push(mark.claws);
        if (ridge().cleared && near(plate)) list.push(mark.plate);
      }
      if (zone === 'W05') list.push(...crags(at, near));
      for (const [i, o] of buoys.entries()) if (near(o) && !list.length) list.push(mere().lit.includes(o.id) ? lines[i] : lamps[i]);
      if (mere().lit.length && near(shed)) list.push(shed);
      // 進過塔以後，廣場的轉移門才認得路石。
      if (zone === 'city' && spire().entered && hypot(at.x, at.z) < 8) list.push(stoneOf.plaza);
      return list;
    },
    // 站上亮著的航標，鹽盒自動補一次。
    rest(at) {
      const { tide } = duel();
      if (!tide.boots || tide.mode !== 'dry') return;
      const o = buoys.find((b) => mere()?.lit.includes(b.id) && hypot(b.x - at.x, b.z - at.z) < isle.radius);
      if (o && tide.box(o.id) === 0) {
        host.clash().ring('confirm', { pitch: 1.3 });
        host.tell('航標的鹽盒補上三成五的冷鹽。一分鐘後才會再滿', 'The buoy’s salt box refilled the chamber to 35%. It takes a minute to fill again');
      }
    },
    // 洛安該站在哪裡：接了任務在碼頭，撞開閘門以後在台地邊，事情了結回金街口。
    muster(at) {
      const folk = host.folk(),
        stage = host.stage(),
        rail = duel()?.rail;
      if (!folk || !rail) return;
      here = at;
      climb(at);
      // 接了雙螺旋之誓，柯林就先上去。打完守層戰才回城裡。
      const up = !spire().cleared && stage !== 'stilled' && (indoors(at) || ascent.includes(stage) || summit.includes(stage));
      folk.station('corin', up ? vanguard : street);
      tower.camp = spire().camp;
      tower.captain = !!people.find((p) => p.id === 'corin').y;
      folk.unhook(spire().fork);
      if (rail.riding) return;
      const busy = ['win-ambers', 'forge-bracers', 'ram-gate', 'slay-gengjun', 'read-plate'].includes(stage) || (!host.formal && !rail.still);
      // 接駁車停在離玩家近的那一端。離兩端都遠，或是剛換過地方，才換位置。
      if (rail.open) {
        const [low, high] = [boarding, upper].map((o) => hypot(o.x - at.x, o.z - at.z)),
          jumped = !seen || hypot(seen.x - at.x, seen.z - at.z) > 40,
          ferry = host.clash().foes.rail;
        if ((jumped || min(low, high) > 70) && (!ferry.parked || ferry.up !== high < low)) ferry.fetch(high < low);
        seen = { x: at.x, z: at.z };
      }
      folk.station('rowan', !busy ? curb : rail.open ? stands.terrace : stands.dock);
    },
    // 塔裡沿樓梯和橋指路，塔外指到塔門。
    route(at, goal) {
      const high = (goal.y ?? 0) > 20 || goal.id === 'base';
      if (indoors(at)) {
        if (inHall(at)) return high ? goal : threshold;
        // 要回城的人，去最近的那顆路石。
        return wayTo(at, high ? goal : spire().camp && at.y > 90 ? aloft.stone : waystone);
      }
      return high ? lead(at, door) : null;
    },
    // 有些話要看人在哪裡、東西拿了沒有。
    script(id, stage) {
      if (stoneOf[id]) return host.stones().script(id);
      if (id === 'chimes' && spire().fork) return everyScene.chimes.dawned;
      if (id === 'corin' && inCamp(people.find((p) => p.id === 'corin')) && ![...ascent, ...summit].includes(stage)) return everyScene.corin.camped;
      return null;
    },
    // 任務箭頭指的地方。樹瘤不必照順序砍，指最近的一處。
    place(stage) {
      if (!host.clash()) return null;
      if (/^cut-root/.test(stage)) return burls.find((o) => foe(o.id)?.state !== 'dead') ?? altar;
      if (stage === 'mend-puppet') return foe(camp.find((q) => q.kind === 'puppet').id);
      if (stage === 'slay-canggu') return foe('canggu');
      if (stage === 'win-gears') return herd.map((q) => foe(q.id)).find((q) => q.state !== 'dead' && !q.mended) ?? herd[0];
      if (stage === 'win-ambers') return swarm.map((q) => foe(q.id)).filter((q) => q.state !== 'dead' && !q.mended).sort((p, q) => (p.kind === 'hornet') - (q.kind === 'hornet'))[0] ?? swarm[0];
      if (stage === 'win-powder') return brood.map((q) => foe(q.id)).filter((q) => q.state !== 'dead' && !q.mended).sort((p, q) => (p.kind === 'gallows') - (q.kind === 'gallows'))[0] ?? brood[0];
      if (stage === 'win-joints') return patrol.map((q) => foe(q.id)).filter((q) => q.state !== 'dead' && !q.mended).sort((p, q) => (p.kind === 'lancer') - (q.kind === 'lancer'))[0] ?? patrol[0];
      if (/^pin-bridge/.test(stage)) {
        // 沒過的第一座：放平了指對岸的插銷，還沒放平指橋頭的吊籃。
        const { quarry } = duel(),
          b = quarry.bridges.find((o) => !o.pinned);
        if (!b) return wedge;
        return (b.level ? pins : baskets).find((o) => o.id === b.id);
      }
      if (stage === 'pry-wedge') return wedge;
      if (stage === 'slay-targon') return foe('targon') ?? scaffold;
      if (/^light-buoy/.test(stage)) return buoys.find((o) => !mere()?.lit.includes(o.id)) ?? pool;
      if (stage === 'slay-serentis') return foe(arbiter[0].id) ?? pool;
      if (stage === 'slay-azrael' && here && inHall(here)) return duel().raid.lord() ?? null;
      if (stage === 'slay-azrael') return gateway;
      if (stage === 'slay-gengjun') return duel().rail.open ? foe('gengjun') : boarding;
      if (stage === 'pack-cloak' && shared()?.pack.blossom >= cloth[BLOSSOM]) return spots.get('dyer');
      return null;
    },
    // 這一步要湊的東西，各有幾個。
    tally(stage) {
      const pack = shared()?.pack;
      if (!pack) return [];
      const row = (name, n, of) => [name, Math.min(n, of), of],
        goal = { 'cross-bridge-1': bridges[0].y, 'cross-bridge-2': bridges[1].y, 'light-waystone': 175, 'cross-bridge-3': bridges[2].y, 'open-hall': GATE, 'slay-azrael': GATE }[stage];
      if (goal) return here && indoors(here) && here.y < goal - 1 ? [row(['高度', 'Height'], Math.max(0, Math.round(here.y)), Math.round(goal))] : [];
      return { 'win-gears': [row(['齒輪', 'Gears'], pack.gear, parts[GEAR]), row(['鏡片', 'Glass'], pack.glass, parts[GLASS])], 'pack-cloak': [row(['粉英', 'Blossoms'], pack.blossom, cloth[BLOSSOM]), row(['帆布', 'Canvas'], pack.canvas, cloth[CANVAS])], 'win-joints': [row(['球關節', 'Ball joints'], pack.joint, sole[JOINT])], 'win-ambers': [row(['琥珀液', 'Amber'], pack.amber, steel[AMBER])], 'win-powder': [row(['冷晶粉', 'Powder'], pack.powder, brew[POWDER])] }[stage] ?? [];
    },
    // 護目鏡看得見的管子和閥門，打鬥時還有對手的真身和拖曳的邊界。
    sights(at, ground) {
      const hints = (p) => battleSights(duel().foes, p).map((o) => ({ ...o, y: (p.y ?? ground.heightAt(o) ?? 0) + o.up }));
      const k = duel().kiln;
      if (k.shut || zoneOf(at) !== 'W04') return hints(at);
      return [
        { ...valve, name: ['總減壓銅閥', 'Main Relief Valve'], up: 2.7 },
        ...(k.eased ? [] : [{ ...pipe, name: ['分流氣管', 'Side Pipe'], up: 2.5 }]),
      ]
        .map((o) => ({ ...o, y: (ground.heightAt(o) ?? 0) + o.up, away: hypot(o.x - at.x, o.z - at.z) }))
        .filter((o) => o.away > 5 && o.away < (o.id === 'pipe' ? 90 : 460))
        .concat(hints(at));
    },
    // 戰鬥裡發生的事。
    async done(what, id) {
      if (what === 'feather') return host.shared().feather();
      const s = shared(),
        realm = { canggu: 'wood', kael: 'fire', gengjun: 'metal', serentis: 'water', targon: 'earth' }[what];
      // 最後一枚刻紋：等結算收起來，塔上五口鐘依序響過，門才打開。
      if (realm && s && !s.lit.includes(realm) && s.lit.length === 4) (host.bells.hold(), host.bells.play(15));
      if (what === 'fifth') {
        const whole = !!id;
        await s?.note((a, b, m, t, q, k) => ((k.fifth = true), (k.lucid ||= whole)));
      } else if (what === 'splashed') {
        await s?.spend('water');
      } else if (what === 'crown') {
        if (id !== 'azrael' || !s) return;
        const { raid, hero } = duel();
        for (let n = raid.brought - hero.kit.wedge; n > 0; n--) await s.spend('wedge');
        await s.note((a, b, m, t, q, k) => (k.cleared = true));
        host.clash().foes.keep.recall({ cleared: true });
        host.pack();
      } else if (what === 'mended') {
        await s?.spend('tender');
        await s?.note((a) => a.mended++);
      } else if (what === 'tuned') {
        await s?.spend('cog');
        await s?.note((a, b) => b.tuned++);
        await gain({ id: GEAR, qty: 1 }, { id: GLASS, qty: 1 });
        // 頭一隻修好的時候說一次就夠。
        if (s && kiln().tuned === 1 && !kiln().chests.includes(stash.id)) setTimeout(() => host.tell('幼鹿朝坡後面點了點頭。那邊藏著一只鐵箱', 'The fawn nods toward the far slope. An iron chest is hidden there'), 4200);
      } else if (what === 'honeyed') {
        await s?.spend('honey');
        await s?.note((a, b, m) => m.honeyed++);
        await gain({ id: AMBER, qty: 1 });
      } else if (what === 'settled') {
        await s?.spend('bell');
        await s?.note((a, b, m, t) => t.settled++);
        await gain({ id: PURE, qty: 1 });
      } else if (what === 'glazed') {
        await s?.spend('glaze');
        await s?.note((a, b, m, t, q) => q.glazed++);
        await gain({ id: JOINT, qty: 1 });
        if (s && ink().glazed === 1 && !ink().chests.includes(orangebox.id)) setTimeout(() => host.tell('獵犬往花海深處望了一眼。那邊藏著一只鐵箱', 'The hound glances deeper into the meadow. An iron chest is hidden there'), 4200);
      } else if (what === 'bridge') {
        const n = duel().quarry.bridges.filter((o) => o.pinned).length;
        host.tell(`吊橋已固定 ${n} / 3`, `Bridges pinned ${n} / 3`);
        await s?.note((a, b, m, t, q) => (q.bridges = Math.max(q.bridges, n)));
      } else if (what === 'wedge') {
        await s?.note((a, b, m, t, q) => (q.wedge = true));
      } else if (what === 'targon') {
        await s?.note((a, b, m, t, q) => (q.cleared = true));
        setTimeout(() => host.tell('階硯臺已打通。孤塔的土紋亮了', 'Stair-Ink Terrace is open. The Earth mark on the tower is lit'), 9800);
      } else if (what === 'serentis') {
        await s?.note((a, b, m, t) => (t.cleared = true));
        setTimeout(() => host.tell('鏡堤已打通。孤塔的水紋亮了', 'Mirror Levee is open. The Water mark on the tower is lit'), 9800);
      } else if (what === 'gate') {
        await s?.note((a, b, m) => (m.gate = true));
      } else if (what === 'gengjun') {
        host.clash().foes.rail.lid(true);
        await s?.note((a, b, m) => (m.cleared = true));
        setTimeout(() => host.clash().foes.rail.fetch(), 4000);
        setTimeout(() => host.tell('鳴鉚嶺已打通。孤塔的金紋亮了', 'Rivet Ridge is open. The Metal mark on the tower is lit'), 9800);
      } else if (what === 'burl') {
        const n = duel().foes.filter((q) => q.kind === 'burl' && q.state === 'dead').length;
        host.tell(`樹瘤已斷 ${n} / 3`, `Burls severed ${n} / 3`);
        await s?.note((a) => a.burls.includes(id) || a.burls.push(id));
      } else if (what === 'pipe') {
        host.tell('背壓降下來了。後面的噴氣會短一些、弱一些', 'Back pressure is falling. The blasts will be shorter and weaker');
        await s?.note((a, b) => (b.pipe = true));
      } else if (what === 'valve') {
        await s?.note((a, b) => (b.valve = true));
      } else if (what === 'canggu') {
        host.clash().foes.grove.lances(true);
        await s?.note((a) => (a.cleared = true));
        // 等結算收起來再說。
        setTimeout(() => host.tell('軸木林已打通。孤塔的木紋亮了', 'The Axle Woods are open. The Wood mark on the tower is lit'), 9800);
      } else if (what === 'kael') {
        await s?.note((a, b) => (b.cleared = true));
        setTimeout(() => host.tell('鳴汽谷已打通。孤塔的火紋亮了', 'Steam Valley is open. The Fire mark on the tower is lit'), 9800);
      }
    },
    // 記下一處刻文，傳回一共讀過幾處。
    async read(what) {
      await shared().note((a, b, m, t, q) => (({ 'read-spears': a, 'read-lid': b, 'read-plate': m, 'read-wax': t, 'read-marks': q })[what].read = true));
      return act2().read + kiln().read + ridge().read + mere().read + ink().read;
    },
    // 五管銅鐘敲完一遍。
    async tuned() {
      if (spire().fork) return;
      await shared().note((a, b, m, t, q, k) => (k.fork = true));
      host.tell('取得 五聲校音叉', 'Received: Five-Note Tuning Fork');
    },
    // 任務一開始給的東西。材料只補缺的，做好裝備以後也不再給。傳回實際給了什麼。
    async gift(what) {
      const s = shared(),
        short = (id, n) => (s.has(id) < n ? [{ id, qty: n - s.has(id) }] : []),
        items = { wedges: () => short(WEDGE, s.flag('flag_f043_town_prosperity') ? 10 : 5), bearing: () => (ink().treads ? [] : short(BEARING, 1)), wool: () => (ridge().bracers ? [] : short(WOOL, 1)), frost: () => (mere().boots ? [] : [...short(NITRATE, 1), ...short(SPIKE, 2)]) }[what]?.() ?? [{ id: 'mat_f043_silk_oil', qty: 1 }];
      if (items.length) await s.earn({ exp: 0, col: 0, items });
      if (what === 'wedges') (await s.note((a, b, m, t, q, k) => (k.wedges = true)), host.pack());
      return items;
    },
    // 存檔讀進來以後，把已經做完的部分擺好。
    resume() {
      const a = act2(),
        b = kiln(),
        m = ridge(),
        t = mere(),
        q = ink();
      if (!a || !host.clash()) return;
      if (settled === null || !here || !indoors(here)) settled = spire().climbed;
      const k = spire(),
        held = garrison.filter((o) => bridges.slice(0, k.cleared ? 3 : settled).some((o2) => o2.id === o.deck)).map((o) => o.id);
      host.clash().resume({ garrison: held, crowned: k.cleared, spire: { gate: k.gate, chests: k.chests, cleared: k.cleared }, burls: a.burls, warden: a.cleared, chests: a.chests, pipe: b.pipe, valve: b.valve || b.cleared, kael: b.cleared, kiln: { chests: b.chests, valve: b.valve || b.cleared }, gate: m.gate, gengjun: m.cleared, rail: { gate: m.gate, chests: m.chests, lid: m.cleared }, serentis: t.cleared, tide: { lit: t.lit, chests: t.chests }, targon: q.cleared, wedge: q.wedge, quarry: { bridges: q.bridges, chests: q.chests, pried: q.wedge, slain: q.cleared } });
    },
    // 倒下以後從哪裡重新開始：境域裡回到休息過的地方，花海回到入口。
    haven(at) {
      if (indoors(at)) return spire()?.camp ? { ...aloft.spot, name: ['從前線營地重新開始', 'Start again at the forward camp'] } : { ...foot, name: ['從塔底重新開始', 'Start again at the foot of the tower'] };
      const zone = zoneOf(at),
        beside = (o, to, name) => {
          const way = atan2(to.x - o.x, to.z - o.z) + 1.9,
            p = { x: o.x + 1.9 * sin(way), z: o.z + 1.9 * cos(way) };
          return { ...p, look: atan2(to.x - p.x, to.z - p.z) + PI, name };
        };
      if (zone === 'W03') return { x: hearth.x + 1.6, z: hearth.z + 1.2, look: atan2(altar.x - hearth.x - 1.6, altar.z - hearth.z - 1.2) + PI, name: ['從林道營火重新開始', 'Start again at the campfire'] };
      if (zone === 'W04') {
        const late = kiln()?.valve || camped === 'jar2';
        return beside(rests[+late], court, late ? ['從窯口的水缸旁重新開始', 'Start again at the jar by the kiln'] : ['從峽道口的水缸旁重新開始', 'Start again at the jar by the canyon']);
      }
      if (zone === 'W01') {
        const late = duel().rail.open || camped === 'post2';
        return beside(posts[+late], late ? terrace : boarding, late ? ['從台地邊的工棚重新開始', 'Start again at the shed by the terrace'] : ['從碼頭的工棚重新開始', 'Start again at the dock shed']);
      }
      if (zone === 'W05') {
        const late = duel().quarry.open || camped === 'rest-brink';
        return beside(troughs[+late], late ? scaffold : baskets[0], late ? ['從斷崖邊的石水槽重新開始', 'Start again at the trough by the last cliff'] : ['從採石場口的石水槽重新開始', 'Start again at the trough by the quarry mouth']);
      }
      if (zone === 'W02') {
        const to = refuge(at),
          shore = to.id === 'steps';
        return { x: to.x, z: to.z, look: atan2(pool.x - to.x, pool.z - to.z) + PI, name: shore ? ['從水門的濕階重新開始', 'Start again on the Water Gate steps'] : ['從亮著的航標重新開始', 'Start again at the lit buoy'] };
      }
      const p = { F07: verge, F09: brim, [ORANGE]: rim, [BLUE]: bank }[zone] ?? entrance,
        to = { F07: herd[0], F09: swarm[0], [ORANGE]: patrol[0], [BLUE]: brood[0] }[zone] ?? camp[0];
      return { ...p, look: atan2(to.x - p.x, to.z - p.z) + PI, name: ['從花海入口重新開始', 'Start again at the meadow'] };
    },
  };
}
