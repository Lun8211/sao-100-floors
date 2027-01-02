// 戰鬥介面。血條、等級、狀態和快捷欄由共用狀態顯示層（S36）填值，本層提供節點和外觀。
// 怪物的弧形多段血條、架勢盤、結算和倒下的視窗共用模組沒有，在這裡畫。
import { indoors } from './spire-plan.js';
import { createStatusHud } from '../../shared/status-hud/status-hud.js';
import { T } from './kit.js';
import { views } from './views.js';
import { ailments, buffs, expToNext, loot, salve, skillOf, skills } from './duel-plan.js';
import { vent } from './kiln-plan.js';
import { inRing, plugs } from './rail-plan.js';
import { ice, inSea, rescue } from './tide-plan.js';
import { pattens } from './quarry-plan.js';
import { zoneOf } from './walk.js';
import { createRaidHud, put } from './raid-hud.js';
import { cueOf, dialOf } from './carry-plan.js';
import { towerHints, towerWords } from './spire-words.js';

const { min, max, round, abs, hypot, PI, exp } = Math;
const clamp = (v) => min(1, max(0, v));
// 綠、黃、紅三段，分界在五成和兩成。
export const toneOf = (share) => (share > 0.5 ? 'fine' : share > 0.2 ? 'hurt' : 'dire');
// n 條血條各剩多少。最上面一條先扣，全部扣完才倒下。
export const barsOf = (share, n) => Array.from({ length: n }, (_, i) => clamp(share * n - (n - 1 - i)));

const glyphs = {
  slant: '<path d="M6 18 18 6"/><path d="m13 5 6 0 0 6" opacity=".55"/>',
  rage_spike: '<path d="M12 20V5"/><path d="m7 10 5-6 5 6"/>',
  horizontal: '<path d="M3 13q9-6 18 0"/><path d="M6 17q6-3 12 0" opacity=".55"/>',
  vertical_arc: '<path d="M6 5l6 14 6-14"/>',
  horizontal_square: '<path d="M12 3 21 12 12 21 3 12Z"/><path d="M12 8 16 12 12 16 8 12Z" opacity=".55"/>',
  potion: '<path d="M10 3h4v4l3 5a5 5 0 0 1-4.4 8h-1.2A5 5 0 0 1 7 12l3-5Z"/><path d="M8 14h8"/>',
  coat: '<path d="M12 3q6 7 6 11a6 6 0 0 1-12 0q0-4 6-11Z"/><path d="M9.5 14.5a3 3 0 0 0 2.5 2.8" opacity=".55"/>',
  salve: '<path d="M5 10h14v9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2Z"/><path d="M7 6h10v4H7Z"/><path d="M9 15q1.5-2 3 0t3 0" opacity=".55"/>',
  salt: '<path d="M6 8h12l1.5 11a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2Z"/><path d="M8 8q0-5 4-5t4 5"/><path d="M12 11v7m-3-5 6 3m0-3-6 3" opacity=".55"/>',
  pattens: '<path d="M5 7h14v3H5Z"/><path d="M8 10v6m8-6v6M6 16h4m4 0h4"/><path d="M9 7q3-4 6 0" opacity=".55"/>',
  straps: '<path d="M4 9q8-5 16 0v6q-8 5-16 0Z"/><path d="M8 7v10m4-11v12m4-11v10" opacity=".55"/>',
  douse: '<path d="M12 3q6 7 6 11a6 6 0 0 1-12 0q0-4 6-11Z"/><path d="M4 21h16" opacity=".55"/>',
  cure: '<path d="M12 2 17 8 12 22 7 8Z"/><path d="M9.5 11h5M12 8.5v5"/>',
  nut: '<path d="M5 10q7-7 14 0v2q-1 8-7 9-6-1-7-9Z"/><path d="M4 11h16M12 3v3m-1 9h2" opacity=".55"/>',
  vent: '<path d="M3 9h8l3 3-3 3H3Z"/><path d="M16 8l5-3m-4 7h5m-6 4 5 3" opacity=".55"/>',
  crystal: '<path d="M12 2 17 8 12 22 7 8Z"/><path d="M7 8h10M12 2v20" opacity=".55"/>',
};
const icon = (id) => `<svg viewBox="0 0 24 24" aria-hidden="true">${glyphs[id]}</svg>`;
const el = (tag, id, html = '') => Object.assign(document.createElement(tag), { id, innerHTML: html });
const again = (node, cls) => {
  node.classList.remove(cls);
  void node.offsetWidth;
  node.classList.add(cls);
};
// 弧形血條的路徑。第二條往下錯開。
const arc = (i) => `M4 ${22 + i * 9}Q64 ${4 + i * 9} 124 ${22 + i * 9}`;

// host：en、name()、press(id)、revive()、marks()、goggles()、sights()。
export function createGauge(host) {
  const say = (pair) => pair[+host.en];
  const vital = el(
      'section',
      'vital',
      `<div class="us-plate"><b class="us-name who"></b><div class="us-hp"><div class="us-hp-track beam"><i class="us-hp-trail late"></i><i class="us-hp-fill now"></i><i class="rise"></i></div></div>
       <div class="us-plate-under"><div class="us-sp spirit"><i class="us-sp-fill"></i></div><div class="us-plate-tag"><div class="lv"><b></b><i></i><small></small></div><div class="hp"><span></span><b></b><i hidden></i><small></small></div></div></div></div>
       <div class="brine" aria-hidden="true"><span></span><p><i></i><u></u></p><b></b></div><div class="ills" role="status"></div>`,
    ),
    crowd = el('div', 'foes'),
    marks = el('div', 'marks'),
    rose = el(
      'div',
      'rose',
      `<p><b></b><small></small><kbd>E</kbd></p><span class="burst" data-id="horizontal_square">${icon('horizontal_square')}<kbd>Q</kbd></span><div class="dial"><svg class="ring" viewBox="0 0 148 148" aria-hidden="true"><circle cx="74" cy="74" r="71"/></svg>${skills.slice(0, 4).map((s) => `<span data-id="${s.id}">${icon(s.id)}</span>`).join('')}</div>`,
    ),
    belt = Object.assign(el('div', 'belt', '<b hidden></b>'), { className: 'us-slots us-lean-l' }),
    ward = el('button', 'ward', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 20 6v6c0 5-4 8-8 9-4-1-8-4-8-9V6Z"/></svg>'),
    cry = el('div', 'cry', '<b></b><small></small>'),
    word = el('div', 'word'),
    zone = el('div', 'zone', '<b></b><span></span><small></small>'),
    edge = el('div', 'pain', '<i></i>'),
    spoils = el('section', 'spoils', '<h3></h3><div><dl></dl><p hidden></p></div>'),
    rank = el('div', 'rank', '<b>LEVEL UP</b><span></span>'),
    fall = el('dialog', 'fall', '<div><h2>YOU ARE DEAD</h2><p></p><button type="button"></button></div>'),
    keys = el('div', 'keys'),
    // 首領的血條固定在畫面上方。牠比畫面還高，掛在頭上會看不見。
    lord = el('section', 'lord', '<p><b></b><small></small><em></em></p><div></div>'),
    // 大招時整個場地暗下來，落地的一瞬閃一下。
    veil = el('div', 'veil'),
    voice = el('div', 'voice', '<b></b><p></p>'),
    aside = el('div', 'aside'),
    // 護目鏡：下一次噴氣還有幾秒，以及白灰後面的管子和閥門。
    steam = el('section', 'steam', '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="28"/><circle class="run" cx="32" cy="32" r="28" pathLength="100"/></svg><b></b><p><span></span><small></small></p>'),
    sights = el('div', 'sights'),
    // 節拍懷表：錶面和一句提醒。
    watch = el('div', 'watch', '<i></i><b></b>');
  vital.setAttribute('aria-label', 'HP');
  for (const n of [watch, crowd, marks, rose, cry, word, edge, keys, lord]) n.setAttribute('aria-hidden', 'true');
  zone.setAttribute('role', 'status');
  spoils.setAttribute('role', 'status');
  voice.setAttribute('role', 'status');
  aside.setAttribute('role', 'status');
  sights.setAttribute('aria-hidden', 'true');
  spoils.hidden = rank.hidden = true;
  ward.type = 'button';
  const root = el('div', 'duel');
  veil.setAttribute('aria-hidden', 'true');
  root.append(veil, edge, sights, marks, crowd, cry, word, vital, rose, belt, ward, keys, zone, rank, lord, steam, watch, voice, aside, spoils);
  document.body.append(root, fall);
  const q = (n, s) => n.querySelector(s);

  // 共用狀態層只填值，用不到的部分給一個不顯示的節點。
  const spare = () => el('div', '', '<b></b><i></i><small></small>');
  const status = createStatusHud({
    nodes: {
      hp: q(vital, '.hp'), level: q(vital, '.lv'), effects: q(vital, '.ills'), quick: belt,
      place: spare(), objective: spare(), message: spare(), hints: spare(), foes: spare(), hits: spare(), combo: spare(), skillName: spare(),
    },
    labels: { level: 'LV ' },
    foldKey: '',
    // 圖示裡順便放按鍵和名稱，數量由共用層填在後面。
    icon: (id) => Object.assign(document.createElement('em'), { className: 'ic', innerHTML: `${icon(id)}<kbd></kbd><span class="nm"></span>` }),
    // 冷鹽和綁帶跟冷卻膏共用一個鍵，到了海上才換。
    send: (e) => host.press(e.item === 'douse' ? 'vent' : ['salt', 'straps', 'pattens'].includes(e.item) ? 'salve' : e.item),
  });

  // ---- 視窗和浮字 ----
  const timers = {};
  function later(key, ms, fn) {
    clearTimeout(timers[key]);
    timers[key] = setTimeout(fn, ms);
  }
  const words = { ...towerWords, cured: ['Cure!', 'Cure!'], shrugged: ['抵住了', 'RESISTED'], brittle: ['熱震脆化', 'THERMAL SHOCK'], gapped: ['凍開缺口', 'FROZEN GAP'], hooked: ['勾住浮樁', 'HOOKED'], parry: ['彈反', 'PARRY'], broken: ['破招', 'BREAK'], crushed: ['格擋崩潰', 'GUARD BREAK'], evade: ['閃開', 'EVADE'], doom: ['處決', 'EXECUTED'], heal: ['Heal!', 'Heal!'], oiled: ['上油', 'OILED'], freed: ['掙脫', 'FREED'], seized: ['被樹根鎖住', 'ROOT-BOUND'], reeled: ['紅線收盡', 'THREADS REELED'], yank: ['反向收線', 'REELED BACK'], burl: ['斷根', 'SEVERED'], hedge: ['藤牆枯落', 'WALL DOWN'], final: ['終極彈反', 'PERFECT PARRY'], slain: ['Congratulations!!', 'Congratulations!!'], pipe: ['分流管斷開', 'PIPE CUT'], jammed: ['齒輪卡死', 'JAMMED'], blown: ['冷氣沖擊', 'BLOWN BACK'], mirror: ['釉面折射', 'DEFLECTED'], hush: ['報信中斷', 'SILENCED'], cooled: ['抹上冷卻膏', 'COOLED'], uncork: ['藥瓶撬掉', 'VIAL PRIED OFF'], clog: ['藥瓶糊死', 'VIAL CLOGGED'], deafened: ['晶裂震暈', 'DEAFENED'], plugged: ['塞好耳栓', 'EARS PLUGGED'], caged: ['關進鐵籠', 'CAGED'], loaded: ['冷鹽裝好', 'SALT LOADED'], refrozen: ['重新結冰', 'REFROZEN'], strapped: ['綁好綁帶', 'STRAPPED'], pillar: ['冰柱掩體', 'ICE PILLAR'], sheltered: ['擋下水爆', 'SHELTERED'], skid: ['打滑', 'SKID'], quenched: ['爐火澆滅', 'DOUSED'], tripped: ['咬住槍桿', 'TRIPPED'], buried: ['落石砸中', 'CRUSHED'], quaked: ['震得站不穩', 'QUAKED'], spared: ['沙浪從腳下過去', 'HIGH GROUND'], level: ['橋面放平', 'BRIDGE LEVEL'], pinned: ['插銷卡死', 'PIN SET'], shod: ['木屐板綁好', 'PATTENS ON'] };
  // 一句話的系統提示。同一句短時間內不重複。
  const hints = {
    ...towerHints,
    dull: ['刀刃咬不進去。先塗上鋸刃油', 'The blade won’t bite. Oil it first'],
    dry: ['刃上的油用完了', 'The oil on your blade is gone'],
    empty: ['油壺空了。到營火旁或回火街補油', 'The flask is empty. Refill it at the campfire or on Forge Street'],
    flask: ['還沒有灌好的鋸刃油壺', 'You don’t have a filled oil flask yet'],
    spring: ['壓簧彈開了，快退開', 'The spring is loose. Get back'],
    silence: ['地底的聲音停了。祭壇那邊有動靜', 'The ground falls silent. Something stirs at the altar'],
    hiss: ['白灰揚起來了。快躲到磚墩後面', 'White ash is rising. Get behind a brick pier'],
    sear: ['熔岩踏不得。沿著岸走，從結了殼的黑岩橋過去', 'The lava will not hold you. Follow the bank and cross where it has crusted over'],
    sealed: ['蒸汽停了。頭頂有東西俯衝下來', 'The steam stops. Something is diving from above'],
    salve: ['身上沒有冷卻膏', 'You have no cooling salve'],
    cureNone: ['身上沒有全解毒結晶', 'You have no antidote crystal'],
    cureIdle: ['身上沒有異常狀態', 'Nothing to cure right now'],
    nutNone: ['身上沒有空心果。和拱廊的松鼠混熟了，牠會給你', 'You have no rattle-shell nuts. The arcade squirrel gives them to friends'],
    nutWait: ['手上這顆的鐵砂還沒搖勻，再等一下', 'The grit in the next one hasn’t settled yet. Wait a moment'],
    nutHere: ['空心果要在城外丟', 'Throw the nut outside the city'],
    nutHeard: ['牠回頭去看空心果了', 'It turns to look at the nut'],
    nutLost: ['空心果響著，附近沒有小怪聽見', 'The nut rattles, but nothing small is near enough to hear'],
    stride: ['踩上舊運料道，跑得更快，也不費體力', 'On the old freight road you run faster and spend no stamina'],
    well: ['星盤在把人往中心拉。跑出圈外', 'The dial drags you in. Run out of the circle'],
    brace: ['牠橫戟守著。正面砍會被還擊', 'It is bracing. A frontal cut will be answered'],
    call: ['幼鹿在報信。趁現在打斷牠', 'The fawn is calling. Interrupt it now'],
    called: ['鹿神聽見了，正往這裡來', 'The stag heard and is coming'],
    toll: ['礦晶開始顫了。沒有護腕或耳栓會被震暈', 'The crystals are trembling. Without bracers or earplugs you’ll be stunned'],
    plugs: ['身上沒有耳栓', 'You have no earplugs'],
    shutter: ['雙翼合攏了，正面砍不進去。等牠張開，胸口會露出來', 'Its wings are shut. Wait for them to open and bare the furnace'],
    soar: ['牠飛上去了。離開紅圈', 'It has taken off. Leave the red circle'],
    wave: ['震波推過來了。貼近時閃過去', 'A shockwave is coming. Dodge through it'],
    gravity: ['地面變成熔金，腳步沉得抬不起來', 'The ground turns to molten gold. Your feet grow heavy'],
    gravityEased: ['熔金重域。護腕替你卸掉一半', 'Molten gravity. The bracers shed half of it'],
    infuse: ['牠把藥瓶打進自己身上，動作變快了', 'It injected its vials. It moves faster now'],
    sober: ['藥效退了', 'The dose has worn off'],
    haul: ['藥罐蟲要去替督軍打針。攔下牠', 'A vialbug is off to inject the warlord. Stop it'],
    spill: ['藥液流了一地。別踩進去', 'The vial spilled. Stay out of it'],
    swim: ['水太深，只能游泳。在水裡拔不了劍', 'Too deep to stand. You can only swim, and you can’t draw your sword'],
    soaked: ['在水裡拔不了劍，也用不了劍技', 'You can’t draw your sword or use skills in the water'],
    overboard: ['腳下的冰沒了。按 B 裝鹽，立刻凍回來', 'The ice is gone. Press B for salt and freeze it again'],
    adrift: ['腳下的冰沒了。身上沒有冷鹽，暗潮要把你捲走', 'The ice is gone and you have no salt. The undertow has you'],
    washed: ['暗潮把你推回了站得住的地方', 'The undertow carried you back to solid ground'],
    unstrapped: ['綁帶的冷鹽用完了', 'The strap has run out of salt'],
    reserve: ['主倉見底，換靴跟的備用夾層。四十五秒內找到落腳處', 'The main chamber is empty. The heel reserve lasts 45 seconds. Find footing'],
    saltFull: ['藥倉還是滿的', 'The chamber is still full'],
    saltNone: ['身上沒有冷鹽晶補充包。三十二公尺內有點亮的浮樁，落水後可以用鉤爪勾回去', 'No salt refills. After a fall you can hook a lit buoy within 32 m'],
    strapOn: ['腳上的綁帶還有冷鹽', 'The strap still has salt in it'],
    strapNone: ['沒有踏潮靴，也沒有踏冰綁帶', 'You have neither tide boots nor ice straps'],
    probe: ['遠處有水刃掠過來。閃開，或舉劍擋下', 'A blade of water is coming from afar. Dodge or block it'],
    moonrise: ['牠躍上半空，月亮暗了。離開紅圈，或在落下的一瞬彈反', 'It leaps and the moon goes dark. Leave the circle, or parry the instant it lands'],
    hook: ['戟尖插住了。倒鉤要往回帶，往旁邊閃', 'The halberd has caught. The hook is about to pull back, so step aside'],
    chakram: ['漩流飛過來了。靠近時按 G 急排，凍成冰柱躲著', 'The whirlpool is coming. Press G when it’s near to freeze it into cover'],
    chakramBare: ['漩流飛過來了。別站在水路上', 'The whirlpool is coming. Keep off its path'],
    ventLow: ['冷鹽不夠急排', 'Not enough salt to vent'],
    ventNone: ['附近沒有漩流可以凍', 'There is no whirlpool near enough to freeze'],
    dirge: ['牠躍上半空，羽毛要落下來了。一直走，別停', 'It has leapt. Feathers are about to fall, so keep moving'],
    orb: ['冷晶囊滾出來了。離遠一點，快爆了', 'The cold core rolled out. Get back before it bursts'],
    orbDrawn: ['冷晶囊被牠吸過去了', 'It is drawing in the cold core'],
    overload: ['香爐過載，牠的動作變快了', 'Its censer is overloaded. It moves faster now'],
    scrape: ['斧刃刮著地過來了。音調爬到頂就掄出去，退到圈外或貼身彈反', 'The axe is grinding toward you. It swings when the pitch peaks: back out, or parry up close'],
    resound: ['背上的楔子響了。離開牠腳邊', 'The wedges in its back are ringing. Get away from its feet'],
    sink: ['沙往牠那邊流。橫著跑，別頂著沙走', 'The sand is flowing toward it. Run sideways, not against it'],
    sinkEased: ['沙往牠那邊流。履帶靴吃得住力', 'The sand is flowing toward it. Your treads hold'],
    tomb: ['牠騰空了。現在就往外滾，或在斧頭落下的一瞬彈反', 'It is in the air. Roll out now, or parry the instant the axe lands'],
    sandwave: ['沙浪推過來了。站上岩臺，或貼近時閃過去', 'A wall of sand is coming. Stand on a ledge, or dodge through it'],
    rally: ['槍騎在號令附近的獵犬', 'The lancer is calling the hounds nearby'],
    carry: ['抱著石料跑不快，也拔不了劍。走到吊籃旁放進去', 'You move slowly with the stone and can’t draw your sword. Carry it to the basket'],
    laden: ['兩手抱著石料，騰不出手', 'Both hands are on the stone'],
    stoneLost: ['石料滾下去了。它會被送回原來的地方', 'The stone rolled off. It’s back where you found it'],
    heavy: ['石料太重，橋尾翹過了頭。拿一塊下來', 'Too much weight. The far end is too high, so take a stone out'],
    light: ['石料還不夠重，橋頭還垂著', 'Not enough weight yet. The bridge still hangs low'],
    bare: ['吊籃空了，橋又垂下去了', 'The basket is empty and the bridge has dropped again'],
    treadsOn: ['腳上的履帶靴踩得住流沙，用不著木屐板', 'Your tread boots already grip the sand'],
    pattensOn: ['木屐板還綁在腳上', 'The pattens are still on your feet'],
    pattens: ['身上沒有寬木屐板', 'You have no wooden pattens'],
    bogged: ['流沙陷住了腳。走不快，也滾不遠', 'The quicksand has your feet. You move slowly and roll short'],
    fed: ['樹根還在替牠補血。先把樹瘤砍完', 'The roots are still feeding it. Cut the burls first'],
  };
  const told = {};
  function hint(key) {
    const now = performance.now();
    if (now - (told[key] ?? -1e9) < 7000) return;
    told[key] = now;
    put(aside, say(hints[key]));
    again(aside, 'on');
  }
  function speak(key) {
    put(word, say(words[key]));
    word.dataset.kind = key;
    again(word, 'on');
  }
  let hoard = null;
  function count(node, to) {
    const t0 = performance.now();
    (function tick(t) {
      const k = clamp((t - t0) / 700);
      put(node, round(to * (1 - (1 - k) ** 3)).toLocaleString('en-US'));
      if (k < 1) requestAnimationFrame(tick);
    })(t0);
  }
  function tally() {
    const g = hoard;
    hoard = null;
    put(q(spoils, 'h3'), say(['戰鬥結果', 'RESULT']));
    const dl = q(spoils, 'dl'),
      rows = [['EXP', g.exp], ['COL', g.col], ...[...g.items].map(([id, n]) => [say([loot[id].name_zh, loot[id].name_en]), n, 'item'])];
    dl.replaceChildren(
      ...rows.map(([name, n, kind], i) => {
        const row = document.createElement('div'),
          dt = document.createElement('dt'),
          dd = document.createElement('dd');
        row.style.setProperty('--i', i);
        put(dt, name);
        if (kind) put(dd, '×' + n);
        else count(dd, n);
        if (kind) row.className = kind;
        row.append(dt, dd);
        return row;
      }),
    );
    const note = q(spoils, 'p');
    note.hidden = !g.last;
    put(note, say(['最後一擊　經驗 +15%', 'LAST ATTACK　EXP +15%']));
    spoils.hidden = false;
    spoils.classList.remove('shut');
    again(spoils, 'open');
    later('spoils', g.last ? 6200 : 4400, () => {
      spoils.classList.add('shut');
      later('spoils', 320, () => (spoils.hidden = true));
    });
  }

  const raid = createRaidHud({ host, say, root });

  // ---- 每幀 ----
  const tags = new Map(),
    v = new T.Vector3();
  let mine = { late: 1, wait: 0, share: 1 },
    pose = '',
    toldPose = '';
  const settle = (m, share, dt) => {
    // 先停一下，扣掉的那一段才慢慢收掉。
    if (share < m.share - 1e-4) m.wait = 0.42;
    m.share = share;
    m.wait -= dt;
    if (m.late < share) m.late = share;
    else if (m.wait <= 0) m.late += (share - m.late) * (1 - exp(-7 * dt));
    return m;
  };
  function seat(node, spot, camera, lift = 0) {
    v.copy(spot).project(camera);
    if (v.z > 1 || abs(v.x) > 1.15 || abs(v.y) > 1.2) return false;
    node.style.translate = `${((v.x + 1) / 2) * innerWidth}px ${((1 - v.y) / 2) * innerHeight - lift}px`;
    return true;
  }
  function plate(f) {
    const n = f.plan.bars,
      box = document.createElement('div');
    box.className = 'foe' + (f.plan.named ? ' named' : '');
    box.innerHTML = `<p><span></span><small></small></p><svg viewBox="0 0 128 ${27 + 9 * n}">${Array.from({ length: n }, (_, i) => `<g><path class="bed" d="${arc(i)}"/><path class="late" pathLength="100" d="${arc(i)}"/><path class="now" pathLength="100" d="${arc(i)}"/></g>`).join('')}</svg>`;
    crowd.append(box);
    return { box, groups: [...box.querySelectorAll('g')], late: 1, wait: 0, share: 1 };
  }
  // 首領的四條血疊在一起，最上面一條先空。
  let king = null,
    // 最近一位首領。血條收掉以後還要認得。
    ruler = null;
  function crown(dt, duel) {
    const f = king && duel.foes.find((o) => o.id === king.id),
      on = !!f && !['bound', 'dead', 'return'].includes(f.state);
    lord.classList.toggle('on', on);
    if (f && f.state === 'dead') king = null;
    if (!on) return;
    settle(king, f.hp / f.max, dt);
    put(q(lord, 'b'), say(f.plan.name));
    put(q(lord, 'small'), host.en ? '' : f.plan.name[1]);
    put(q(lord, 'em'), 'Lv.' + f.level);
    const n = f.plan.bars,
      [now, late] = [barsOf(king.share, n), barsOf(king.late, n)];
    // 守層頭目一共六條。上面空的是前一個形態打掉的，下面整條的是還壓著的。
    [...q(lord, 'div').children].slice(king.past, king.past + n).forEach((g, i) => {
      g.style.setProperty('--now', now[i]);
      g.style.setProperty('--late', late[i]);
      g.dataset.tone = i < n - 1 || f.plan.under ? 'fine' : toneOf(now[i]);
      g.classList.toggle('void', late[i] < 0.002);
    });
  }
  function enemies(dt, { duel, foes, camera, at }) {
    // 走遠收起來的野怪，血條也一起收。
    if (tags.size > 16) for (const [id, t] of tags) if (!duel.foes.some((f) => f.id === id)) (t.box.remove(), tags.delete(id));
    for (const f of duel.foes) {
      if (f.plan.boss) {
        if (!king && !['bound', 'dead', 'return'].includes(f.state)) hail(f);
        continue;
      }
      const away = hypot(f.x - at.x, f.z - at.z),
        locked = duel.hero.lock === f.id,
        live = f.plan.inert ? away < 6 || f.hp < f.max : !f.mended && (!['idle', 'pop'].includes(f.state) || locked),
        spot = live && away < 34 && foes.top(f.id, v.clone());
      let t = tags.get(f.id);
      if (!t && !spot) continue;
      if (!t) tags.set(f.id, (t = plate(f)));
      const share = f.hp / f.max;
      settle(t, share, dt);
      const on = !!spot && f.state !== 'dead' && seat(t.box, spot, camera, 20);
      t.box.classList.toggle('on', on);
      if (f.state === 'idle' && !locked) t.late = share;
      if (!on) continue;
      t.box.style.scale = min(1.15, max(0.62, 7.5 / away)).toFixed(3);
      t.box.classList.toggle('lock', locked);
      put(q(t.box, 'span'), say(f.plan.name));
      put(q(t.box, 'small'), 'Lv.' + f.level);
      const n = f.plan.bars,
        [now, late] = [barsOf(share, n), barsOf(t.late, n)];
      t.groups.forEach((g, i) => {
        g.children[2].style.strokeDasharray = now[i] * 100 + ' 200';
        g.children[1].style.strokeDasharray = late[i] * 100 + ' 200';
        // 還有下一條時這一條都算健康，最後一條才變色。
        g.dataset.tone = i < n - 1 ? 'fine' : toneOf(now[i]);
      });
    }
  }
  function hail(f) {
    const { bars, under = 0 } = f.plan,
      past = f.plan.crowned ? 6 - bars - under : 0;
    king = { id: f.id, late: 1, wait: 0, share: 1, past };
    ruler = f.id;
    q(lord, 'div').replaceChildren(
      ...Array.from({ length: past + bars + under }, (_, i) => {
        const bar = el('i', '', '<s></s><u></u>');
        if (i < past) (bar.classList.add('void'), bar.style.setProperty('--now', 0), bar.style.setProperty('--late', 0));
        if (i >= past + bars) bar.classList.add('under');
        return bar;
      }),
    );
    again(lord, 'come');
  }
  const pins = new Map();
  function signs(camera) {
    const list = host.marks();
    for (const [id, n] of pins) if (!list.some((m) => m.id === id)) n.remove(), pins.delete(id);
    for (const m of list) {
      let n = pins.get(m.id);
      if (!n) {
        n = document.createElement('i');
        put(n, m.done ? '?' : '!');
        n.classList.toggle('side', !!m.side);
        marks.append(n);
        pins.set(m.id, n);
      }
      n.classList.toggle('on', seat(n, v.set(m.x, m.y, m.z).clone(), camera));
      n.style.scale = min(1, max(0.5, 7 / m.away)).toFixed(3);
    }
  }
  // 指針一輪走完就噴氣。白灰揚起時轉成紅色，躲好了就變綠。
  let steamed = '';
  function gauges({ kiln }, camera) {
    const on = kiln.near && host.goggles(),
      whole = { calm: vent.calm, warn: vent.warn, blow: kiln.eased ? vent.eased : vent.blow }[kiln.phase];
    steam.classList.toggle('on', on);
    if (on) {
      const safe = kiln.phase !== 'calm' && !!kiln.shelter,
        key = kiln.phase + safe + host.en;
      put(q(steam, 'b'), Math.ceil(kiln.left));
      q(steam, '.run').style.strokeDashoffset = 100 * (1 - clamp(kiln.left / whole));
      if (key !== steamed) {
        steamed = key;
        steam.dataset.phase = safe ? 'safe' : kiln.phase;
        put(q(steam, 'span'), say({ calm: ['平息', 'Calm'], warn: ['即將噴氣', 'Blast incoming'], blow: ['噴氣中', 'Blasting'] }[kiln.phase]));
        put(q(steam, 'small'), safe ? say(['已在掩體後', 'Sheltered']) : say(kiln.phase === 'calm' ? ['趁現在前進', 'Move now'] : ['躲到磚墩後面', 'Get behind a pier']));
      }
    }
    pin(sightings, sights, host.goggles() ? host.sights() : [], camera, (m) => `<span></span><small></small>`, (n, m) => {
      put(q(n, 'span'), say(m.name));
      put(q(n, 'small'), round(m.away) + (host.en ? ' m' : ' 公尺'));
    });
  }
  // 吊橋落下以後倒數八秒，雙梯對拍時看哪一下踩得齊。
  let ticked = '';
  function pocket(timing) {
    const dial = timing?.bridge !== undefined ? dialOf(timing.bridge) : null,
      cue = timing?.stairs !== undefined ? cueOf(timing.stairs) : null,
      key = dial ? dial.phase + Math.ceil(dial.left) : cue ? 'c' + cue.tight + Math.ceil(cue.left) : '';
    watch.classList.toggle('on', !!key);
    if (!key) return void (ticked = '');
    watch.style.setProperty('--left', dial ? dial.share : cue.tight ? 1 : clamp(cue.left / 2.4));
    if (key + host.en === ticked) return;
    ticked = key + host.en;
    watch.dataset.phase = dial ? dial.phase : cue.tight ? 'now' : 'count';
    put(q(watch, 'i'), Math.ceil(dial ? dial.left : cue.left));
    put(q(watch, 'b'), say(dial ? { drop: ['配重正在下墜', 'The weight is falling'], bar: ['橫桿掃過來', 'The bar is sweeping'], run: ['現在過橋', 'Cross now'] }[dial.phase] : cue.tight ? ['踩！', 'Step!'] : ['等第三下', 'Wait for the third beat']));
  }
  // 踏潮靴的藥量：五格，一格正好是一次急排。後面那一小格是焊在靴跟的備用夾層。
  const brine = q(vital, '.brine');
  let salted = '';
  function boots({ tide, hero }, afloat) {
    const strap = tide.strap > 0,
      on = afloat && (tide.boots || strap) && !hero.dead;
    brine.classList.toggle('on', on);
    // 落水以後的三秒，用倒數的圓環提醒。
    const sinking = tide.fallen && tide.mode === 'swim' && !hero.dead;
    if (sinking) {
      steam.classList.add('on');
      steam.dataset.phase = 'blow';
      put(q(steam, 'b'), Math.ceil(tide.left));
      q(steam, '.run').style.strokeDashoffset = 100 * (1 - clamp(tide.left / rescue.time));
      put(q(steam, 'span'), say(['落水', 'Overboard']));
      put(q(steam, 'small'), hero.kit.salt || hero.kit.straps ? say(host.pad ? ['點冷鹽重新結冰', 'Tap the salt to refreeze'] : ['按 B 重新結冰', 'Press B to refreeze']) : say(['暗潮要把你捲走', 'The undertow has you']));
      steamed = '';
    }
    if (!on) return;
    const thin = tide.boots && tide.salt <= 0 && !strap,
      key = [thin, strap, tide.loading > 0, host.en].join();
    brine.style.setProperty('--now', strap ? tide.strap / ice.strap.seconds : tide.salt / ice.salt);
    brine.style.setProperty('--heel', tide.reserve / ice.reserve);
    put(q(brine, 'b'), Math.ceil(strap ? tide.strap : thin ? tide.reserve : tide.salt) + (host.en ? ' s' : ' 秒'));
    if (key === salted) return;
    salted = key;
    brine.dataset.kind = strap ? 'strap' : thin ? 'thin' : tide.loading > 0 ? 'load' : 'boots';
    put(q(brine, 'span'), say(strap ? ['綁帶', 'STRAP'] : thin ? ['備用', 'RESERVE'] : tide.loading > 0 ? ['裝填', 'LOADING'] : ['冷鹽', 'SALT']));
  }
  const sightings = new Map();
  function pin(kept, holder, list, camera, html, fill) {
    for (const [id, n] of kept) if (!list.some((m) => m.id === id)) n.remove(), kept.delete(id);
    for (const m of list) {
      let n = kept.get(m.id);
      if (!n) {
        n = document.createElement('div');
        n.innerHTML = html(m);
        holder.append(n);
        kept.set(m.id, n);
      }
      fill(n, m);
      n.classList.toggle('on', seat(n, v.set(m.x, m.y, m.z).clone(), camera));
    }
  }
  function frame(dt, view) {
    const { duel, camera } = view,
      { hero } = duel,
      ringing = inRing(view.at),
      // 塔立在湖心，但塔裡踩的是石板。
      tall = indoors(view.at),
      afloat = inSea(view.at) && !tall,
      sandy = zoneOf(view.at) === 'W05',
      share = hero.hp / hero.max;
    settle(mine, share, dt);
    const beam = q(vital, '.beam');
    beam.style.setProperty('--now', share);
    beam.style.setProperty('--late', mine.late);
    beam.style.setProperty('--rise', hero.heal ? clamp(share + (hero.heal.left * hero.heal.rate) / hero.max) : 0);
    beam.dataset.zone = { fine: 'ok', hurt: 'warn', dire: 'danger' }[toneOf(share)];
    put(q(vital, '.who'), host.name());
    put(q(vital, '.hp small'), '/ ' + hero.max);
    const sp = duel.stamina;
    q(vital, '.spirit i').style.scale = clamp(sp.now / sp.max) + ' 1';
    q(vital, '.spirit i').classList.toggle('exhausted', !!sp.spent);
    const stock = [
      { id: 'potion', slot: 'Z', name: say(hero.kit.high ? ['高階藍蓮藥水', 'High Potion'] : ['回復藥水', 'Potion']), count: hero.kit.potion + hero.kit.mid + hero.kit.high, left: hero.heal ? Math.ceil(hero.heal.left) : 0 },
      { id: 'crystal', slot: 'X', name: say(['治癒結晶', 'Heal Crystal']), count: hero.kit.crystal + hero.kit.gem, left: 0 },
      ...(hero.kit.cure ? [{ id: 'cure', slot: 'Y', name: say(['全解毒結晶', 'Antidote']), count: hero.kit.cure, left: 0 }] : []),
      ...(hero.kit.nut && !tall ? [{ id: 'nut', slot: 'N', name: say(['空心果', 'Rattle Nut']), count: hero.kit.nut, left: Math.ceil(hero.toss) }] : []),
      ...(host.flask() ? [{ id: 'coat', slot: 'T', name: say(['鋸刃油', 'Blade Oil']), count: hero.kit.oil, left: Math.ceil(hero.oil) }] : []),
      ...(tall ? (hero.kit.water && duel.tide.boots ? [{ id: 'douse', slot: 'G', name: say(['潑水結冰', 'Splash Ice']), count: hero.kit.water, left: 0 }] : []) : afloat ? (duel.tide.boots ? [{ id: 'salt', slot: 'B', name: say(['冷鹽晶', 'Cryo-Salt']), count: hero.kit.salt, left: Math.ceil(duel.tide.loading) }, { id: 'vent', slot: 'G', name: say(['急排', 'Vent']), count: Math.floor(duel.tide.salt / (ice.salt * ice.vent)), left: 0 }] : hero.kit.straps || duel.tide.strap > 0 ? [{ id: 'straps', slot: 'B', name: say(['踏冰綁帶', 'Ice Strap']), count: hero.kit.straps, left: Math.ceil(duel.tide.strap) }] : []) : ringing ? (hero.kit.plugs && !hero.bracers ? [{ id: 'salve', slot: 'B', name: say(['耳栓', 'Earplugs']), count: hero.kit.plugs, left: Math.ceil(hero.plugs) }] : []) : sandy ? (!hero.treads && (hero.kit.pattens || hero.pattens > 0) ? [{ id: 'pattens', slot: 'B', name: say(['木屐板', 'Pattens']), count: hero.kit.pattens, left: Math.ceil(hero.pattens) }] : []) : hero.kit.salve || hero.salve > 0 ? [{ id: 'salve', slot: 'B', name: say(['冷卻膏', 'Salve']), count: hero.kit.salve, left: Math.ceil(hero.salve) }] : []),
    ];
    status.render({
      hp: { now: round(hero.hp), max: hero.max },
      growth: { level: hero.level, exp: host.exp(), need: expToNext(hero.level) },
      effects: duel.ill.view().map((e) => ({ ...e, glyph: (ailments[e.id] ?? buffs[e.id])?.glyph ?? '·' })).concat(
        hero.salve > 0 ? [{ id: 'salve', name: say(['冷卻膏', 'Cooling Salve']), glyph: '膏', left: Math.ceil(hero.salve), share: hero.salve / salve.seconds, text: say(['受到的熱減少七成五', 'Heat reduced by 75%']), good: true }] : [],
        hero.scald > 0 ? [{ id: 'scald', name: say(['熱浪灼傷', 'Heat']), glyph: '熱', left: 0, share: 1, text: say(['生命持續減少', 'Losing HP']) }] : [],
        hero.plugs > 0 ? [{ id: 'plugs', name: say(['耳栓', 'Earplugs']), glyph: '栓', left: Math.ceil(hero.plugs), share: hero.plugs / plugs.seconds, text: say(['礦晶共鳴不會震暈', 'Resonance can’t stun you']), good: true }] : [],
        hero.pattens > 0 ? [{ id: 'pattens', name: say(['木屐板', 'Pattens']), glyph: '屐', left: Math.ceil(hero.pattens), share: hero.pattens / pattens.seconds, text: say(['流沙陷不住腳', 'Quicksand can’t hold you']), good: true }] : [],
        host.mess().map((o) => ({ ...o, name: say(o.name), text: say(o.text) })),
      ),
      // 名稱、按鍵和倒數寫在圖示那一格，共用層只填數量。
      quick: stock.map(({ id, count }) => ({ id, name: '', count, left: 0 })),
    });
    for (const o of stock) {
      const b = belt.querySelector(`[data-item=${o.id}]`),
        key = [o.slot, o.name, o.count, o.left].join();
      if (b.dataset.seen === key) continue;
      b.dataset.seen = key;
      b.className = 'us-slot' + (o.left > 0 ? ' wait' : '') + (o.count ? '' : ' out');
      b.lastChild.className = 'n';
      b.style.setProperty('--i', stock.indexOf(o));
      put(q(b, 'kbd'), o.slot);
      // 還有幾秒寫在名稱後面；觸控時名稱留給朗讀軟體。
      put(q(b, '.nm'), o.name);
      b.dataset.left = o.left || '';
      b.setAttribute('aria-label', `${o.name} ×${o.count}`);
      // 手機上位置有限，用完的就不佔地方。
      b.hidden = !!host.pad && o.id !== 'potion' && !o.count;
    }
    belt.classList.toggle('oiled', hero.oil > 0);
    root.classList.toggle('hot', hero.armed || duel.engaged);
    root.classList.toggle('low', share <= 0.2 && !hero.dead);
    root.classList.toggle('scald', hero.scald > 0 && !hero.dead);
    gauges(duel, camera);
    pocket(host.watch() && !hero.dead ? duel.spire.timing() : null);
    boots(duel, afloat);
    enemies(dt, view);
    crown(dt, duel);
    raid.frame(dt, duel);
    signs(camera);
    // 架勢盤：腳下按著哪個方向，現在按 E 就出哪一招。
    if (view.pose !== pose || host.en !== rose.en) {
      pose = view.pose;
      rose.en = host.en;
      const s = skillOf(pose);
      for (const n of rose.querySelectorAll('[data-id]')) n.classList.toggle('on', n.dataset.id === pose);
      put(q(rose, 'p b'), say(s.name));
      put(q(rose, 'p small'), host.en ? '' : s.name[1]);
      rose.dataset.look = s.look;
    }
    if (host.pad && pose !== toldPose) {
      toldPose = pose;
      // 只寫一種語言，窄螢幕才放得下。
      const label = (id) => [say(skillOf(id).name), ''];
      host.pad.setSkills([{ id: pose, label: label(pose), icon: 'skill' }, { id: 'horizontal_square', label: label('horizontal_square'), icon: 'burst' }]);
    }
    // 打完停一下才結算，連打幾隻併成一張。
    // 首領倒下時先讓恭喜的字走完，結算才出來。
    if (hoard && view.rest > (hoard.wait ?? (hoard.lord ? 3.1 : 0.9)) && !hero.dead) tally();
  }
  q(fall, 'button').onclick = () => {
    fall.close();
    host.revive();
  };
  // 倒下以後不能用 Esc 關掉。
  fall.addEventListener('cancel', (e) => e.preventDefault());
  ward.onpointerdown = (e) => {
    ward.setPointerCapture(e.pointerId);
    host.press('guard');
  };
  ward.onpointerup = ward.onpointercancel = () => host.press('guard-off');
  return {
    root,
    frame,
    on(e) {
      if (e.type === 'kill') {
        hoard ??= { exp: 0, col: 0, items: new Map(), last: false };
        hoard.exp += e.exp;
        hoard.col += e.col;
        hoard.last ||= e.last;
        hoard.lord ||= ruler === e.id;
        // 守層頭目倒下以後先安靜地等完那一聲。
        if (e.id === 'azrael') hoard.wait = 14.5;
        for (const { id, qty } of e.items) hoard.items.set(id, (hoard.items.get(id) ?? 0) + qty);
      }
      if (e.type === 'crystal' || e.type === 'potion') again(vital, 'heal');
    },
    // 劍技名稱：起手時亮出來。
    cry(s) {
      put(q(cry, 'b'), say(s.name));
      put(q(cry, 'small'), host.en ? '' : s.name[1]);
      cry.dataset.look = s.look;
      again(cry, 'on');
    },
    word: speak,
    chime: raid.chime,
    count: raid.count,
    get call() {
      return raid.call;
    },
    gloom: (on) => veil.classList.toggle('on', on),
    blink: () => again(veil, 'flash'),
    hint,
    lord: hail,
    // 木傀的語音，配字幕。
    voice(name, text, sec) {
      put(q(voice, 'b'), say(name));
      put(q(voice, 'p'), say(text));
      voice.classList.add('on');
      later('voice', sec * 1000, () => voice.classList.remove('on'));
    },
    struck: (id) => tags.get(id) && again(tags.get(id).box, 'jolt'),
    stiff(sec) {
      q(rose, '.ring').getAnimations().forEach((a) => a.cancel());
      q(rose, 'circle').animate([{ strokeDashoffset: 0, opacity: 1 }, { strokeDashoffset: 446, opacity: 1 }], { duration: sec * 1000, easing: 'linear' });
    },
    nudge(kind) {
      again(vital, kind === 'tired' ? 'gasp' : 'tug');
    },
    // way 是傷害來自畫面的哪一邊。
    pain(way, heavy) {
      edge.style.setProperty('--way', -way + PI + 'rad');
      edge.dataset.heavy = +heavy;
      again(edge, 'on');
      again(vital, 'jolt');
    },
    zone(kind, id, first) {
      if (first && kind === 'field' && !id) return;
      const place = views.find((o) => o.id === id)?.name;
      const [title, tag, code] = {
        safe: [['五梭城', 'City of Five Shuttles'], ['安全區', 'SAFE HAVEN'], 'ANTI-CRIMINAL CODE'],
        camp: [['前線營地', 'Forward Camp'], ['迷宮內安全地帶', 'SAFETY ZONE'], '175 M'],
        tower: [['孤塔', 'The Lone Tower'], ['迷宮區', 'LABYRINTH'], 'WARNING'],
        field: [place ?? ['第 43 層', 'Floor 43'], ['圈外', 'OUTER FIELD'], 'WARNING'],
      }[kind];
      put(q(zone, 'b'), say(title));
      put(q(zone, 'span'), say(tag));
      put(q(zone, 'small'), code);
      zone.dataset.kind = kind === 'camp' ? 'safe' : kind === 'tower' ? 'field' : kind;
      again(zone, 'on');
    },
    // 城裡出不了招，彈出一面紫色的系統訊息。
    shield() {
      put(word, say(['安全區內不能戰鬥', 'No combat in the safe zone']));
      word.dataset.kind = 'code';
      again(word, 'on');
    },
    rank(lv) {
      put(q(rank, 'span'), 'LV ' + lv);
      rank.hidden = false;
      again(rank, 'on');
      later('rank', 2600, () => (rank.hidden = true));
    },
    fall() {
      hoard = null;
      put(q(fall, 'p'), say(['在艾恩葛朗特，倒下就再也回不來。這裡是試玩，可以從最近的據點重新開始。', 'In Aincrad there is no coming back. This is a trial, so you may start again from the nearest safe point.']));
      put(q(fall, 'button'), say(host.haven()));
      fall.showModal();
    },
    begin() {
      root.classList.add('on');
      king = null;
      tags.forEach((t) => t.box.remove());
      tags.clear();
      mine = { late: 1, wait: 0, share: 1 };
      toldPose = '';
      keys.innerHTML = (host.pad
        ? []
        : [['WASD', ['走動', 'Move']], ['Shift', ['疾跑', 'Sprint']], ['Space', ['閃避／跳', 'Dodge / Jump']], [say(['左鍵', 'Click']), ['攻擊', 'Attack']], [say(['右鍵', 'Right']), ['格擋', 'Guard']], ['E', ['劍技', 'Skill']], ...(host.flask() ? [['T', ['上油', 'Oil']]] : []), ['Tab', ['鎖定', 'Lock on']], ['F', ['互動', 'Talk']], ['Esc', ['選單', 'Menu']]]
      ).map(([k, t]) => `<span><kbd>${k}</kbd>${say(t)}</span>`).join('');
      again(keys, 'on');
    },
    leave() {
      root.classList.remove('on', 'hot', 'low', 'scald');
      steam.classList.remove('on');
      raid.reset();
      king = null;
      veil.classList.remove('on', 'flash');
      for (const n of [lord, voice, aside]) n.classList.remove('on');
      if (fall.open) fall.close();
      hoard = null;
      spoils.hidden = rank.hidden = true;
      for (const n of [cry, word, zone, edge, keys]) n.classList.remove('on');
    },
  };
}
