import { createPractice } from './practice.js?v=3';
import { mountBar, lessons, slotSummary } from './palette.js?v=2';
import { Floor001TownWorld } from './town-world.js?v=43';
import { createMenu, quality, settingsPanel, syncSettings, paintVolume } from '../../shared/aincrad-ui/menu.js?v=1';
import { registry } from './town-assets.js?v=18';
import { runCanonLinkStart } from './link-start-sequence.js?v=15';
import { bindField, bindAction, chime } from './controls.js?v=4';

const $ = id => document.getElementById(id);
const sheet = $('window'), ask = $('confirm'), canvas = $('world-canvas');
const paths = {
  seal:'M12 1 20 12 12 23 4 12Z M12 7 15 12 12 17 9 12Z M1 12h5m12 0h5',
  menu:'M4 5h16M6 11h12M9 17l3 3 3-3',
  tower:'M3 20h18M5 16h14L16 6H8zM12 2v4M4 11h16M9 20v-4m6 4v-4',
  profile:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21v-2c0-7 16-7 16 0v2',
  storage:'M3 9 6 4h12l3 5v11H3zM3 9h18M9 13h6',
  skills:'M14 2 4 14h7l-1 8 10-13h-7Z',
  settings:'M4 6h3m4 0h9M4 12h9m4 0h3M4 18h3m4 0h9M7 4h4v4H7zM13 10h4v4h-4zM7 16h4v4H7z',
  map:'m2 5 6-2 8 3 6-2v15l-6 2-8-3-6 2zM8 3v15m8-12v15',
  journal:'M5 3h14v18H5zM9 3v18M12 8h4m-4 4h4',
  close:'M6 6l12 12M18 6 6 18',
  check:'M4 12l5 5L20 6',
  next:'m9 5 7 7-7 7',
  jump:'m5 11 7-7 7 7M12 4v12M5 20h14',
  sun:'M12 17a5 5 0 1 1 0-10 5 5 0 0 1 0 10M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  users:'M9 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 20c0-8 14-8 14 0M16 5a3 3 0 0 1 0 6m1 3q5 1 5 6'
};
function icon(key) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[key]}"/></svg>`;
}
document.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));

const tabs = {
  profile:['角色','STATUS'], storage:['裝備','EQUIPMENT'], skills:['技能','SKILLS'],
  journal:['日誌','JOURNAL'], map:['地圖','MAP'], settings:['設定','SYSTEM']
};
const gear = {
  sword:['新手單手直劍','STRAIGHT SWORD','垂直四方斬'],
  rapier:['精鋼細劍','TEMPERED RAPIER','線性連刺'],
  curved:['單手曲刀','CURVED SABRE','奪命弧斬']
};
const places = {
  palace:['黑鐵宮','穿過廣場北側的石橋，走進大殿。'],
  plaza:['轉移門廣場','城鎮中央的圓形石台。'],
  plains:['翡翠草原','背對黑鐵宮，從南門出城。'],
  gate:['迷宮之塔','沿草原石道前往南端的青銅巨門。']
};
const skies = {
  realtime:'即時 (JST)', dawn:'晨曦', afternoon:'晴空', dusk:'黃昏', night:'夜空流星', warning:'警報預覽'
};
const coarse = matchMedia('(any-pointer: coarse)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const key = 'f001.journey.v1';
let saved = {};
try { saved = JSON.parse(localStorage.getItem(key)) || {}; } catch {}
const prefs = { radar:false, muted:false, skip:false, show:false, quiet:false, effects:70, ambient:80 };
for (const k in prefs) {
  const value = saved[k];
  if (typeof prefs[k] === 'boolean') prefs[k] = value === true;
  else if (Number.isFinite(value)) prefs[k] = Math.max(0, Math.min(100, value));
}
const visited = new Set(['plaza', ...Object.keys(places).filter(k => saved.visited?.includes?.(k))]);
let quest = ['active','ready','done'].includes(saved.quest) ? saved.quest : 'new';
let target, world, page, npc, resetPointers, lastFocus, afterYes, noticeTimer, zoneTimer, hintTimer, arriving;
let lastCoords = '', lastTab = 'profile';
const exploring = () => world?.mode === 'explore';
const motion = () => !(reduced.matches || prefs.quiet);
function play(action) {
  if (!world || prefs.muted) return;
  if (!world.audio.ctx) {
    if (action === 'hover') return;
    try { world.audio.init(); } catch { return; }
  }
  chime(world.audio,action);
}
const practice = createPractice(play, motion, question, id=>{
  closeWindow();
  world.preview(id);
});
const menu = createMenu(sheet,tabs);
prefs.quality = Object.hasOwn(quality,saved.quality) ? saved.quality : 'auto';
const level = () => visited.size;
const hp = () => 600 + level() * 100;
function save() {
  try { localStorage.setItem(key, JSON.stringify({ ...prefs, visited:[...visited], quest })); }
  catch { $('boot').textContent = '儲存空間不可用，本次進度僅在此頁保留。'; }
}
function sync() {
  document.body.classList.toggle('still', !motion());
  document.querySelector('.sao-radar-wrap').hidden = !prefs.radar;
  document.querySelector('.sao-hp-lv').textContent = `LV. ${level()}`;
  document.querySelector('.sao-hp-num').textContent = `${hp()} / ${hp()}`;
  world?.setQuality?.(prefs.quality);
  world?.setReduceMotion?.(!motion());
  world?.setMuted(prefs.muted);
  world?.audio.setLevels(prefs.effects / 100, prefs.ambient / 100);
}
function notify(message, duration = 2600) {
  $('notice').textContent = message;
  $('notice').classList.add('visible');
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => $('notice').classList.remove('visible'), duration);
}
function discover(id) {
  if (visited.has(id)) return;
  visited.add(id);
  if (id === 'plains' && quest === 'active') quest = 'ready';
  sync();
  save();
  play('discover');
  notify(`${places[id][0]} 已記錄　·　Lv. ${level()}${quest === 'ready' ? '　可回報委託' : ''}`);
}
function row(action, name, sub = '', mark = 'next', selected = false) {
  return `<button class="row" data-action="${action}" ${selected ? 'aria-current="true"' : ''}>
    <span>${name}${sub ? `<small>${sub}</small>` : ''}</span>${icon(mark)}</button>`;
}
function caption(title) { return `<div class="label">${title}</div>`; }
function silhouette() {
  return `<svg class="figure" viewBox="0 0 160 214" aria-hidden="true">
    <g fill="none" stroke="currentColor" opacity=".28">
      <circle cx="80" cy="106" r="70"/><circle cx="80" cy="106" r="61" stroke-dasharray="2 5"/>
      <path d="M0 106h160M80 0v214M17 25l126 162M17 187 143 25"/></g>
    <g fill="currentColor">
      <path d="M68 23l4-9 9-3 10 6 1 10-4 12-8 4-9-6Z"/>
      <path d="M68 42l12 6 12-6 12 9-9 31-3 13H68l-3-13-9-31Z"/>
      <path d="M53 53l9 22-13 26-7 26-8 2-1-10 9-30ZM107 53l-9 22 13 26 7 26 8 2 1-10-9-30Z"/>
      <path d="M68 99h24l7 35 3 56 7 11H91l-11-78-11 78H51l7-11 3-56Z"/>
    </g>
    <g stroke="#ca8721" stroke-width="1.5" fill="white"><path d="M28 124h-14V98M96 64h42V46" fill="none"/>
    <circle cx="34" cy="124" r="5"/><circle cx="94" cy="64" r="5"/></g>
  </svg>`;
}
function profile() {
  const zone = world.zone === 'plains' ? '圈外' : '圈內';
  return `<div class="character"><button data-action="storage" aria-label="檢視隨身裝備" class="figure-slot">${silhouette()}</button><div>
    ${caption('LEVEL　' + level())}<strong>${document.querySelector('.sao-hp-name').textContent}</strong>
    <div class="meter"><b></b></div>HP　${hp()} / ${hp()}
    <div class="meter xp"><b style="width:${level()*25}%"></b></div>探索　${level()} / 4
    <p>${zone}　·　${world.zone === 'palace' ? '黑鐵宮' : world.zone === 'town' ? '起點之鎮' : '翡翠草原'}</p>
    </div></div>
    ${row('storage', gear[world.weaponKey][0], '目前裝備')}
    ${row('bindings','技能快捷欄',slotSummary(),'skills')}
    ${row('journal', '探索記錄', level() === 4 ? '全區已發現' : '每發現一處地標提升一級')}
  `;
}
function journal() {
  const message = {new:'到廣場西側找情報販，領取委託。',active:'穿過南門，記錄翡翠草原的位置。',
    ready:'已記錄草原，向廣場西側的情報販回報。',done:'已將草原的記錄交給情報販。'}[quest];
  return `${caption('第一層委託　/　' + ({new:'未接取',active:'進行中',ready:'可回報',done:'已完成'})[quest])}
    <h3>南門以外</h3><p>${message}</p>
    ${row('map','地標記錄',`已發現 ${visited.size} / 4`,'map')}
    ${row('help','操作手冊','移動、視角與選單手勢','journal')}
    ${row('builders','建造者之碑','參與百層計畫的建造者','users')}`;
}
function trailChart(z) {
  const stops=Object.keys(places);
  const locate=v=>22+Math.max(0,Math.min(1,(v+54)/154))*356;
  const steps=stops.map(id=>locate(destinations[id][1]));
  const px=locate(z);
  return `<svg class="trail-chart" viewBox="0 0 400 82" role="img" aria-label="北至南地標順序，菱形為目前位置">
    <g fill="none" stroke="#d9eefc" stroke-width=".65" opacity=".18">
      ${Array.from({length:7},(_,i)=>`<path transform="translate(0 ${i*6})" d="M0 9 Q45 -17 90 8T180 5T260 12T340 9T430 21"/>`).join('')}
    </g>
    <path d="M22 34H378" stroke="#b5cad8" stroke-dasharray="3 4"/>
    ${steps.map((cx,i)=>`<circle cx="${cx}" cy="34" r="5" stroke="#e4f6ff" stroke-width="1.4" fill="${visited.has(stops[i])?'#88e7d3':'#344b61'}"/>
      <text x="${Math.min(368,Math.max(32,cx))}" y="63" text-anchor="middle">${['黑鐵宮','廣場','草原','迷宮塔'][i]}</text>`).join('')}
    <g transform="translate(${px} 34)"><path d="M0-12 9 0 0 12-9 0Z" fill="#ffb536" stroke="#fff3ca" stroke-width="1.6"/>
      <circle r="3" fill="#65441e"/><path d="M-4-19H4L0-15Z" fill="#fff"/></g>
  </svg>`;
}
function mapPage() {
  const {x,z} = world.player;
  return `${trailChart(z)}${target ? row('untrack','取消引導　·　'+places[target][0],'','close') : ''}<div class="route">
    ${Object.entries(places).map(([id,[name,hint]]) => {
      const open = prefs.show || visited.has(id);
      return row(`spot-${id}`, name, open ? '轉移至此' : hint, open ? 'next' : 'seal', id === (z < -33 ? 'palace' : z > 94 ? 'gate' : z > 27.5 ? 'plains' : 'plaza'));
    }).join('')}</div>
    <p>${prefs.show ? '觀測模式 · 全區開放' : '新地標需先步行抵達。'}　X ${x.toFixed(1)}　Z ${z.toFixed(1)}</p>`;
}
function tools() {
  const sky = world?.getSkySummary?.();
  const shower = sky?.meteors?.length ? ` · ☄️ ${sky.meteors.join('、')}` : '';
  const info = sky?.realTime
    ? `<p style="margin-bottom:10px">🗼 日本時間 ${sky.realTime} · 🌙 月相照明 ${Math.round((sky.moonIllum || 0) * 100)}%${shower}</p>`
    : '';
  return `${caption('SKY　/　天色')}
    ${info}
    <div class="sky">${Object.entries(skies).map(([id,name]) =>
      `<button data-action="sky-${id}" aria-pressed="${world.timeKey===id}">${name}</button>`).join('')}</div>
    ${exploring() ? row('map','自由轉移','全部地標可用','map') : '<p>登入後可使用自由轉移。</p>'}
    ${row('battle','守層挑戰','直接前往青銅巨門','tower')}`;
}

const extras = {
  help:['操作手冊','CONTROLS'], tools:['觀測工具','OBSERVATORY'], builders:['建造者之碑','ARCHITECTS'],
  monument:['生命之碑','MONUMENT OF LIFE'], npc:['交談','DIALOGUE']
};
function content(id) {
  switch (id) {
    case 'profile': return profile();
    case 'journal': return journal();
    case 'map': return mapPage();
    case 'settings': return settingsPanel(prefs);
    case 'tools': return tools();
    case 'skills': return practice.markup();
    case 'storage':
      return caption('隨身物品　/　3') +
        Object.entries(gear).map(([k,[name,en]]) => {
          const current = world.weaponKey===k;
          return row('equip-'+k, name, (current?'已裝備　':'')+en,current?'check':'next',current);
        }).join('') + '<p>選擇項目後確認換裝。裝備會保留至守層挑戰。</p>';
    case 'help':
      return `<h3>移動與視角</h3><p>WASD 移動，Shift 奔跑，空白鍵跳躍，E 互動。拖曳轉動視角，滾輪縮放。</p>
        <h3>呼出選單</h3><p>按住滑鼠右鍵下拉，或按 M。I 開啟裝備，K 管理技能，J 查看日誌，Esc 返回。</p>
        <h3>技能快捷欄</h3><p>預設 1、2、3 或點按圖示發動。探索時為演示，守層挑戰時會使用既有技能動作。按 K 選擇技能，點欄位登錄，下拉選單可改鍵。</p>
        <h3>觸控操作</h3><p>左半邊拖動行走，推到外圈奔跑。右半邊拖動轉向，可以邊走邊轉。兩指都放在右半邊時縮放，或一起下滑呼出選單。</p>`;
    case 'npc':
      if (npc.id === 'argo') return `<p>「替我看看南門外的路吧。到了草原，記得回來告訴我。」</p>`+
        ({new:row('accept','接取委託','南門以外'), active:row('journal','查看進度'), ready:row('report','回報委託','南門以外'),done:'<p>「收到啦。謝謝你的記錄！」</p>'})[quest];
      return `<p>${npc.id === 'blacksmith' ? '「先看看身上的裝備吧。準備好了，再從南門出發。」' : '「我會在迷宮的青銅巨門前等你。準備好了，就一起出發吧。」'}</p>` + row('storage','檢視裝備') + row('map','查看地圖');
    case 'monument':
    case 'builders':
      return `<p>${id === 'monument' ? '2022.11.06　13:00 JST　·　開服碑文節錄' : '百層計畫　·　建造者與參與樓層'}</p>
        <input id="query" type="search" placeholder="搜尋名稱" aria-label="搜尋名稱" autocomplete="off">
        <div id="count" role="status"></div><ul id="results"></ul>`;
  }
}
function filterList() {
  const term = $('query').value.trim().toLowerCase();
  const records = page === 'monument' ? registry.map(name => [name, '已登錄']) :
    world._liveBuilders.map(b => ['@'+b.handle,(b.floors || []).map(f=>'F'+f).join(' · ') || 'Pioneer']);
  const list = records.filter(([name]) => name.toLowerCase().includes(term));
  $('count').textContent = !records.length ? '名錄暫時無法讀取' : list.length ? `共 ${list.length} 筆` : '查無記錄';
  $('results').replaceChildren(...list.map(([name,detail]) => {
    const li = document.createElement('li'), span = document.createElement('span');
    li.textContent = name;
    span.textContent = detail;
    li.append(span);
    return li;
  }));
}
const stack = [];
function lock() {
  if (!world) return;
  world.blocked = sheet.open || ask.open;
  if (world.blocked) {
    world.resetInput();
    world.lightTrace.clear();
    $('guide').classList.remove('visible');
  }
}
function show(id, update = false) {
  const first = !sheet.open;
  if (!first && !update && page === id) return;
  if (first) {
    lastFocus = document.activeElement;
    stack.length = 0;
  } else if (!update) {
    if (!tabs[id] || !tabs[page]) stack.push(page);
    else stack.length = 0;
  }
  practice.stop();
  page = id;
  if (tabs[id] && exploring()) lastTab = id;
  const rail = exploring() && !!tabs[id];
  const [name,en] = tabs[id] || extras[id];
  menu.render({ id,heading:[id==='npc'?npc.name.split('（')[0]:name,en],html:content(id),
    nav:rail,hasBack:stack.length>0,info:prefs.show?'觀測模式':'探索模式',animate:!update && motion() });
  if (id === 'skills') practice.bind();
  if ($('query')) filterList();
  if (first) sheet.showModal();
  if (first) lock();
  const focus=sheet.querySelector(rail?'nav [aria-pressed=true]':'[data-action=close]');
  if (focus!==document.activeElement) focus.focus({preventScroll:true});
  if (!update) play(first ? ((id === 'npc' || id === 'monument') ? 'npc' : 'open') : 'select');
}
function closeWindow() {
  if (!sheet.open) return;
  practice.stop();
  sheet.close();
  lock();
  if (lastFocus?.isConnected) lastFocus.focus({preventScroll:true});
  play('back');
}
function back() {
  if (ask.open) { answer(false); return; }
  if (stack.length) show(stack.pop(),true);
  else closeWindow();
}
function question(text, desc, yes) {
  afterYes = yes;
  ask.innerHTML = `<div class="panel"><small>CONFIRMATION</small><h2 id="question"></h2><p></p>
    <div class="choice"><button data-action="yes">${icon('check')}確認</button>
    <button autofocus data-action="no">${icon('close')}取消</button></div></div>`;
  $('question').textContent = text;
  ask.querySelector('p').textContent = desc;
  ask.showModal();
  lock();
  play('open');
}
function answer(ok) {
  const done = afterYes;
  afterYes = null;
  ask.close();
  lock();
  play(ok ? 'confirm' : 'back');
  if (ok) done?.();
}
for (const d of [sheet,ask]) {
  d.addEventListener('cancel', e => { e.preventDefault(); back(); });
  d.addEventListener('click', e => { if (e.target === d) back(); });
}
function gate() {
  question('前往守層大廳？','挑戰使用 Lv.4、1,000 HP 的預設數值，保留目前裝備。', () => {
    try { sessionStorage.setItem('f001.return',exploring() ? 'gate' : 'title'); } catch {}
    world?.audio?.fadeOutBgm?.(280);
    setTimeout(() => play('gate'), 35);
    document.body.classList.add('depart');
    setTimeout(() => location.assign('./boss.html'), motion() ? 420 : 140);
  });
}
function use(action) {
  if (action === 'yes' || action === 'no') return answer(action === 'yes');
  if (ask.open) return;
  if (action === 'back') return back();
  if (action === 'bindings') return show('skills');
  if (action === 'untrack') { track(null); return show('map',true); }
  if (action === 'close') return closeWindow();
  if (action === 'battle') return gate();
  if (action === 'home') return question('返回觀測塔？','本機的探索進度會保留。',()=>location.assign('../../'));
  if (action === 'accept' || action === 'report') {
    quest = action === 'accept' ? (visited.has('plains') ? 'ready' : 'active') : 'done';
    save();
    closeWindow();
    play('discover');
    notify(quest === 'done' ? '委託完成　·　南門以外' : '已接取　·　南門以外');
    return;
  }
  if (tabs[action] || extras[action]) return show(action);
  const [type,k] = action.split('-');
  if (type === 'quality' && Object.hasOwn(quality,k)) {
    prefs.quality = k;
    world?.setQuality?.(k);
    save();
    syncSettings(sheet,prefs);
    play('select');
  } else if (type === 'toggle') {
    prefs[k] = !prefs[k];
    if (k === 'show' && !prefs.show) world?.setTimeOfDay('realtime');
    sync();
    save();
    play('select');
    syncSettings(sheet,prefs);
    if (k==='show') menu.mode(prefs.show?'觀測模式':'探索模式');
  } else if (type === 'sky' && prefs.show) {
    world.setTimeOfDay(k);
    if (k !== 'warning') play('select');
    if (exploring()) closeWindow();
    else show(page,true);
  } else if (type === 'spot') {
    if (!visited.has(k) && !prefs.show) {
      return question('標記探索方向？',places[k][1], () => { closeWindow(); track(k); notify(places[k][1],4000); });
    }
    question('轉移至'+places[k][0]+'？', k==='gate' || k==='plains' ? '目的地位於圈外。' : '目的地位於安全區。', () => {
      closeWindow();
      world.teleportTo(k);
    });
  } else if (type === 'equip') {
    if (world.weaponKey === k) {
      const current = sheet.querySelector(`[data-action="equip-${k}"] small`);
      current.textContent = `守層挑戰　·　${gear[k][2]}`;
      play('select');
      return;
    }
    question('更換裝備？',gear[k][0], () => {
      world.setWeapon(k);
      show(page,true);
    });
  }
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (el) use(el.dataset.action);
});
let lastHoverTarget = null;
document.addEventListener('pointerover', e => {
  if (e.pointerType === 'touch') return;
  const el = e.target.closest?.('button:not(:disabled), [role="button"], .row, .sao-radar');
  if (!el || el === lastHoverTarget) return;
  lastHoverTarget = el;
  play('hover');
}, { passive: true });
document.addEventListener('pointerout', e => {
  if (lastHoverTarget && !lastHoverTarget.contains(e.relatedTarget)) lastHoverTarget = null;
}, { passive: true });
sheet.addEventListener('input', e => {
  if (e.target.id==='query') return filterList();
  const key = e.target.dataset.level;
  if (!key) return;
  prefs[key] = e.target.valueAsNumber;
  paintVolume(e.target);
  world.audio.setLevels(prefs.effects/100,prefs.ambient/100);
});
sheet.addEventListener('change', e => {
  if (e.target.dataset.level) { save(); play('select'); }
});
window.addEventListener('keydown', e => {
  if (e.target.matches?.('select')) return;
  if (sheet.open && !ask.open && page==='skills' && e.code==='Space') {
    e.preventDefault();
    if (!e.repeat) $('beat').click();
    return;
  }
  if (sheet.open && e.target.closest('nav') && ['ArrowUp','ArrowLeft','ArrowDown','ArrowRight'].includes(e.code)) {
    e.preventDefault();
    const keys = Object.keys(tabs);
    const step = ['ArrowLeft','ArrowUp'].includes(e.code) ? -1 : 1;
    show(keys[(keys.indexOf(page)+step+keys.length)%keys.length]);
    return;
  }
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || ask.open || !exploring() || e.target.matches('input[type=search]')) return;
  const id = {KeyI:'storage', KeyK:'skills', KeyM:lastTab, KeyJ:'journal'}[e.code];
  if (id) {
    e.preventDefault();
    if (sheet.open && (e.code==='KeyM' || page===id)) closeWindow();
    else show(id);
  }
  if (e.target === $('sao-radar') && ['Enter','Space'].includes(e.code)) {
    e.preventDefault();
    show('map');
  }
});


const destinations = {palace:[0,-53.5], plaza:[0,2], plains:[-3.5,50], gate:[0,100]};
function track(id) {
  target = id;
  $('waypoint').hidden = !id;
}
function direction(x,z) {
  if (!target) return;
  if (visited.has(target)) return track(null);
  const [tx,tz] = destinations[target];
  const angle = Math.atan2(tx-x,z-tz) + world.camYaw;
  $('needle').style.transform = `rotate(${angle}rad)`;
  const info = `${places[target][0]}　${Math.round(Math.hypot(tx-x,tz-z))} m`;
  if ($('range').textContent !== info) $('range').textContent = info;
}
function banner(title, sub) {
  $('zb-title').textContent = title;
  $('zb-sub').textContent = sub;
  $('zone-banner').classList.add('show');
  clearTimeout(zoneTimer);
  zoneTimer = setTimeout(() => $('zone-banner').classList.remove('show'), 2400);
}
const hud = {
  preview(id) {
    $('guide').classList.remove('visible');
    notify(`${lessons[id][0]}　·　${lessons[id][1]}　/　演示`,950);
    play('note'+id);
  },
  resetPointers() { resetPointers?.(); },
  cinematic: () => motion() && !prefs.skip && !returning,
  playHyperTunnel(done,audioEngine) {
    $('arrival').inert = true;
    $('arrival').classList.add('gone');
    const overlay = $('ls-overlay');
    const finish = () => {
      overlay.inert = true;
      overlay.setAttribute('aria-hidden','true');
      if (hud.cinematic()) canvas.classList.add('eye-open');
      done();
    };
    if (!hud.cinematic()) return finish();
    overlay.inert = false;
    overlay.removeAttribute('aria-hidden');
    runCanonLinkStart({overlayEl:overlay,canvasEl:$('ls-canvas'), audioEngine,onComplete:finish});
    $('ls-skip').focus({preventScroll:true});
  },
  onEnterWorld() {
    $('hud-layer').inert = false;
    $('hud-layer').classList.add('visible');
    // 從首領房回來：預設停在塔門前，結算畫面的「回到起點之鎮」則站在廣場。
    const back = returning;
    returning = '';
    if (back === 'gate') world.teleportTo('gate');
    else banner('起點之鎮　·　轉移門廣場', world?.christmasMode ? 'FLOOR 01　 /　 聖誕冬日祭 · INNER AREA' : 'FLOOR 01　 /　 INNER AREA');
    $('guide').textContent = coarse.matches ? '左移動　右轉向　點技能發動，長按管理' : 'WASD 移動　·　拖曳轉向　·　M 選單　·　K 配置技能';
    $('guide').classList.add('visible');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => $('guide').classList.remove('visible'), 6500);
  },
  showZoneBanner:banner,
  arrive(spot) {
    arriving = true;
    banner(places[spot][0], spot==='plains' || spot==='gate' ? 'OUTER AREA　 /　 圈外' : 'INNER AREA　 /　 圈內');
  },
  setZone(z) {
    if (arriving) return;
    play(z==='plains' ? 'alert' : 'open');
    if (z === 'plains') banner('翡翠草原','OUTER AREA　 /　 已離開安全區');
    else banner(z==='palace' ? '黑鐵宮' : '起點之鎮', world?.christmasMode && z==='town' ? 'INNER AREA　 /　 聖誕冬日祭' : 'INNER AREA　 /　 圈內');
  },
  updateCoords(x,z,zone) {
    arriving = false;
    if (zone==='palace') discover('palace');
    if (zone==='plains') discover('plains');
    if (z>94 && Math.abs(x)<12) discover('gate');
    direction(x,z);
    if (!prefs.radar) return;
    const coords = `X ${x.toFixed(1)}　Z ${z.toFixed(1)}`;
    if (coords===lastCoords) return;
    lastCoords = coords;
    $('coords-text').textContent = coords;
    $('radar-player').style.left = `${50+x*0.54}%`;
    $('radar-player').style.top = `${44+z*0.41}%`;
  },
  setInteractPrompt(it) {
    const button = $('interact-prompt');
    if (it) {
      $('guide').classList.remove('visible');
      const name = {boss_gate:'推開青銅巨門',monument:'查閱生命之碑',npc:'交談　·　'+it.name?.split('（')[0]}[it.type];
      button.textContent = (coarse.matches?'':'E　')+name;
    }
    button.disabled = !it;
    button.classList.toggle('show',!!it);
  },
  interact(it) {
    if (it.type === 'boss_gate') return gate();
    npc = it;
    show(it.type);
  }
};
let returning = '';
try {
  const back = new URLSearchParams(location.search).get('return');
  if (back && sessionStorage.getItem('f001.return')==='gate') returning = back === 'town' ? 'town' : 'gate';
  sessionStorage.removeItem('f001.return');
} catch {}
$('ls-overlay').inert = true;
try {
  world = new Floor001TownWorld({canvas,hud});
  mountBar(id=>world.preview(id),id=>{
    if (!exploring() || sheet.open || ask.open) return;
    show('skills');
    if (id!==null) practice.select(id);
  });
  resetPointers = bindField(canvas,world,()=>exploring() && !world.blocked,()=>show(lastTab));
  // 略過開場的人馬上就站在廣場上：等身邊的模型到齊再進去，最多四秒，才不會看到它們當面換掉。
  const enter = async () => {
    if (world.mode !== 'orbit' || $('enter').disabled) return;
    if (!hud.cinematic()) {
      $('enter').disabled = true;
      $('boot').textContent = '連接中…';
      await Promise.race([world.nearby, new Promise(done => setTimeout(done, 4000))]);
      $('boot').textContent = '';
    }
    world.startLinkStart();
  };
  $('enter').onclick = enter;
  world.ready.finally(() => {
    $('enter').disabled = false;
    $('boot').textContent = '';
    if (returning) enter();
  });
  sync();
  bindAction($('jump'),() => world.jump());
  bindAction($('interact-prompt'),() => world.triggerInteract(),true);
  bindAction($('system'),() => show('profile'),true);
  if (returning) {
    history.replaceState(null,'',location.pathname);
  }
} catch (error) {
  console.error(error);
  $('boot').textContent = '無法啟動 3D 畫面，請開啟硬體加速後重新整理。';
  $('arrival').querySelector('button[data-action]').disabled = true;
}
window.addEventListener('pageshow', e => {
  document.body.classList.remove('depart');
  if (e.persisted && world) { closeWindow(); world.resetInput(); }
});
for (const event of ['pointerdown','keydown']) {
  window.addEventListener(event, () => {
    if (world?.audio.ctx?.state === 'suspended') world.audio.ctx.resume();
  }, {passive:true});
}
reduced.addEventListener('change',sync);
