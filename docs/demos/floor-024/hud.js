// Only hud.js and hud-shared.js touch interface elements or listen for input.
// systems.js chooses the interface: create(canvas) returns connect, render, tick, setMinimap/setMap and stage.
import { createGoalMark } from '../../shared/goal-marker/goal-marker.js';
import { createIntent } from './pointer-intent.js';
import { iconFile, rarityOf, rarities } from './icon-data.js';
import { portraitOf } from './portraits.js';
import { createMenu as createSheet, symbol } from '../../shared/aincrad-ui/menu.js';
import { unlockOnTap } from '../../shared/phone/sound.js';
import { createBossBar, createFightFold } from '../../shared/status-hud/boss-bar.js';
import { promptWords } from '../../shared/status-hud/keys.js';
import { mountFieldXp } from '../../shared/status-hud/field-xp.js';

const moves = {KeyW:'move.forward',KeyA:'move.left',KeyS:'move.back',KeyD:'move.right',ArrowUp:'move.forward',ArrowDown:'move.back'};
const fires = {KeyF:{id:'world.interact'},KeyM:{id:'ui.map'},KeyC:{id:'ui.character'},KeyB:{id:'ui.inventory'},
  Digit1:{id:'party.select',slot:1},Digit2:{id:'party.select',slot:2},Digit3:{id:'party.select',slot:3},
  KeyZ:{id:'item.use',slot:1},KeyX:{id:'item.use',slot:2},KeyV:{id:'item.use',slot:3},KeyP:{id:'photo.open'},KeyQ:{id:'combat.dash'},KeyE:{id:'combat.skill'},KeyT:{id:'combat.burst'}};
// Keys that count while they are down. N doubles for Shift, because five quick presses of Shift open Sticky Keys in
// Windows. RFC-0004 leaves N free.
const holds = {...moves,ShiftLeft:'move.sprint',KeyN:'move.sprint',KeyR:'combat.parry'};
const keys = {dash:'Q',main:'E',guard:'R',burst:'T'};
const find = selector => document.querySelector(selector);
const narrow = () => Boolean(globalThis.matchMedia?.('(pointer:coarse),(max-width:640px)').matches);

// The picture of an item with the frame of its rarity; nothing for a piece without one.
function badge(id) {
  const src = id && iconFile(id);
  if (!src) return null;
  const img = document.createElement('img');
  Object.assign(img,{src,alt:'',width:32,height:32,draggable:false,className:'ico r-'+rarityOf(id)});
  img.title = rarities[rarityOf(id)].name;
  return img;
}

function stamp(node, id) {
  const mark = badge(id);
  if (mark) node.prepend(mark);
}

// Keyboard, mouse and drag work with every interface, including none.
function controls(canvas, send, reset) {
  // iOS Safari only starts audio inside touchend or click, not the pointerdown the buttons use, so every tap also asks
  // main.js to enable the sound; without it a phone heard neither the town music nor the blows in the yard.
  unlockOnTap(() => send({id:'audio.unlock'}));
  const turning = new Set(), down = new Set();
  let drag, attacking = false, dodging = false;
  const look = (dx, dy = 0) => send({id:'camera.look',dx,dy});
  // The camera must not turn by itself under a finger that rests after a drag, see foe-turn.js.
  const pressed = new Set(), hold = () => send({id:'camera.look',hold:pressed.size > 0});
  canvas.addEventListener('pointerdown',e => { pressed.add(e.pointerId); hold(); });
  for (const end of ['pointerup','pointercancel']) addEventListener(end,e => { if (pressed.delete(e.pointerId)) hold(); },true);
  function later(run, ms) {
    const id = setTimeout(run,ms);
    return () => clearTimeout(id);
  }
  const intent = createIntent({look,later,send:phase => send({id:'combat.attack',phase})});
  // The right button dodges with a short click and turns the camera when dragged, unless the left one already does.
  const aside = createIntent({later,look:(dx,dy) => { if (!attacking) look(dx,dy); },
    send:phase => phase === 'stop' ? send({id:'move.sprint',phase:'fire'}) : 'accepted'});
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || typingIn(e)) return;
    const id = holds[e.code];
    if (id) {
      // A repeated key walks on after a panel has closed. Shift must not, or it would dodge again.
      const fresh = ![...down].some(code => holds[code] === id);
      down.add(e.code);
      if ((fresh || moves[e.code]) && send({id,phase:'start'}) === 'accepted') e.preventDefault();
    }
    else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') turning.add(e.code);
    else if (fires[e.code] && !e.repeat) send(fires[e.code]);
    // A dialog takes Escape itself; with none open it is the menu key.
    else if (e.code === 'Escape' && !e.repeat && !document.querySelector('dialog[open]')) {
      // Without this the same key would cancel the dialog it has just opened.
      e.preventDefault();
      send({id:'ui.menu'});
    }
  });
  addEventListener('keyup', e => {
    turning.delete(e.code);
    const id = holds[e.code];
    if (down.delete(e.code) && ![...down].some(code => holds[code] === id)) send({id,phase:'stop'});
  });
  // A second mouse button raises no pointerdown while the first is held, so the mouse has its own events.
  canvas.addEventListener('mousedown', e => {
    if (e.button === 0) {
      attacking = true;
      intent.down(e.clientX,e.clientY,e.timeStamp);
    } else if (e.button === 2) {
      dodging = true;
      aside.down(e.clientX,e.clientY,e.timeStamp);
    }
  });
  addEventListener('mousemove', e => {
    if (attacking) intent.move(e.clientX,e.clientY,e.timeStamp);
    if (dodging) aside.move(e.clientX,e.clientY,e.timeStamp);
  });
  addEventListener('mouseup', e => {
    if (e.button === 0 && attacking) {
      attacking = false;
      intent.up(e.clientX,e.clientY,e.timeStamp);
    } else if (e.button === 2 && dodging) {
      dodging = false;
      aside.up(e.clientX,e.clientY,e.timeStamp);
    }
  });
  canvas.addEventListener('contextmenu',e => e.preventDefault());
  let lastX, lastY;
  // A finger on the picture only turns the camera. Cancelling keeps the browser from adding a mouse click.
  canvas.onpointerdown = e => {
    if (e.pointerType === 'mouse') return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    drag = e.pointerId;
    lastX = e.clientX; lastY = e.clientY;
  };
  canvas.onpointermove = e => {
    if (drag !== e.pointerId) return;
    look(e.clientX-lastX,e.clientY-lastY);
    lastX = e.clientX; lastY = e.clientY;
  };
  canvas.onlostpointercapture = () => { drag = undefined; };
  function letGo() {
    const held = new Set([...down].filter(code => !moves[code]).map(code => holds[code]));
    down.clear();
    for (const id of held) send({id,phase:'stop'});
    attacking = dodging = false;
    intent.cancel();
    aside.cancel();
  }
  function release(event) {
    turning.clear();
    drag = undefined;
    letGo();
    reset(event.type);
  }
  for (const type of ['blur','pagehide']) addEventListener(type,release);
  for (const type of ['visibilitychange','freeze','resume']) document.addEventListener(type,release);
  return {letGo,tick(dt) {
    const turn = turning.has('ArrowRight')-turning.has('ArrowLeft');
    if (turn) look(turn*dt*250);
  }};
}

// No interface at all, for looking at the map.
export function createBareHud(canvas) {
  let bridge;
  document.documentElement.dataset.hud = 'off';
  const {tick} = controls(canvas,e => bridge?.dispatch(e),reason => bridge?.reset(reason));
  return {
    connect(next) { bridge = next; },
    render(state) { if (state.dialog || state.mapOpen || state.book || state.menu) queueMicrotask(() => bridge.dispatch({id:'ui.back'})); },
    tick, setMinimap() {}, setMap() {}, setPhoto() {}, stage:() => ({x:0,y:0,share:1})
  };
}

function joystick(stick, send) {
  let thumb;
  const knob = stick.firstElementChild;
  function push(x,y) {
    for (const [id,value] of [['move.right',x],['move.left',-x],['move.forward',y],['move.back',-y]]) {
      send(value > 0 ? {id,phase:'start',value} : {id,phase:'stop'});
    }
  }
  stick.onpointerdown = e => {
    stick.setPointerCapture(e.pointerId);
    thumb = e.pointerId;
    stick.onpointermove(e);
  };
  stick.onpointermove = e => {
    if (thumb !== e.pointerId) return;
    const rect = stick.getBoundingClientRect();
    let x = (e.clientX-rect.left-rect.width/2)/36;
    let y = (rect.top+rect.height/2-e.clientY)/36;
    const length = Math.max(1,Math.hypot(x,y));
    x /= length;
    y /= length;
    push(x,y);
    knob.style.transform = `translate(${x*36}px,${-y*36}px)`;
  };
  function release() {
    if (thumb === undefined) return;
    thumb = undefined;
    knob.style.transform = '';
    push(0,0);
  }
  stick.onlostpointercapture = release;
  return release;
}

// Thumb buttons. Each finger is followed on its own, so they work together with the stick.
function thumbButtons(box, send) {
  for (const [name,id] of [['attack','combat.attack'],['dodge','move.sprint'],['dash','combat.dash'],['main','combat.skill'],['burst','combat.burst']]) {
    box.querySelector('[data-act='+name+']').onpointerdown = () => send({id});
  }
  const shield = box.querySelector('[data-act=guard]');
  let finger;
  shield.onpointerdown = e => {
    if (finger !== undefined) return;
    finger = e.pointerId;
    shield.setPointerCapture(finger);
    send({id:'combat.parry',phase:'start'});
  };
  function release() {
    if (finger === undefined) return;
    finger = undefined;
    send({id:'combat.parry',phase:'stop'});
  }
  shield.onlostpointercapture = release;
  box.addEventListener('contextmenu',e => e.preventDefault());
  return release;
}

// Pan, pinch or wheel zoom, and tap to choose a place.
function mapGestures(canvas, send) {
  const points = new Map();
  let travelled = 0;
  const local = e => {
    const rect = canvas.getBoundingClientRect();
    return {x:(e.clientX-rect.left)/rect.width,y:(e.clientY-rect.top)/rect.height,width:rect.width};
  };
  canvas.onpointerdown = e => {
    canvas.setPointerCapture(e.pointerId);
    if (!points.size) travelled = 0;
    points.set(e.pointerId,e);
  };
  canvas.onpointermove = e => {
    const last = points.get(e.pointerId);
    if (!last) return;
    const {width} = local(e);
    const dx = e.clientX-last.clientX, dy = e.clientY-last.clientY;
    travelled += Math.hypot(dx,dy);
    if (points.size === 2) {
      const other = [...points.values()].find(p => p.pointerId !== e.pointerId);
      const gap = p => Math.hypot(p.clientX-other.clientX,p.clientY-other.clientY);
      if (gap(last) > 8) send({id:'map.zoom',factor:gap(e)/gap(last),...local(e)});
    } else send({id:'map.pan',dx:dx/width,dy:dy/width}); // both in shares of the width, like the span of the view
    points.set(e.pointerId,e);
  };
  const end = e => points.delete(e.pointerId);
  canvas.onpointerup = e => {
    if (points.size === 1 && travelled < 8) send({id:'map.pick',...local(e)});
    end(e);
  };
  canvas.onpointercancel = end;
  // The click a browser adds after a tap would take the focus from the chosen place's button.
  canvas.onmousedown = e => e.preventDefault();
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    send({id:'map.zoom',factor:Math.exp(-e.deltaY*.0015),...local(e)});
  },{passive:false});
}

// The skill book: both heroes on top, the four slots, the skills that fit the chosen one, and what is known about it.
function bookPage(page, send) {
  let shown = '';
  const make = (tag, text = '', more = {}) => Object.assign(document.createElement(tag),{textContent:text,...more});
  function choice(label, small, on, action) {
    const button = make('button',label,{type:'button',onclick:() => send(action)});
    button.append(make('small',small));
    button.setAttribute('aria-pressed',String(on));
    return button;
  }
  page.querySelector('#wear').onclick = () => send({id:'book.equip'});
  page.querySelector('#keep').onclick = () => send({id:'book.keep'});
  page.querySelector('#study').onclick = () => send({id:'book.study'});
  page.querySelector('#playSkill').onclick = () => send({id:'book.play'});
  // Up and down go through a column, left and right from one to the next.
  page.addEventListener('keydown',e => {
    const here = document.activeElement.closest('[role=group]'), step = {ArrowDown:1,ArrowUp:-1}[e.key], side = {ArrowRight:1,ArrowLeft:-1}[e.key];
    if (!here || !step && !side) return;
    e.preventDefault();
    const groups = [...page.querySelectorAll('[role=group]')], all = [...here.querySelectorAll('button')];
    const next = step ? all[all.indexOf(document.activeElement)+step] : groups[groups.indexOf(here)+side]?.querySelector('[aria-pressed=true],button:not([aria-pressed])');
    next?.focus();
  });
  return {
    render(book, party) {
      const next = JSON.stringify([book,party]);
      if (!book || next === shown) return;
      shown = next;
      const focus = document.activeElement?.dataset?.key;
      const fill = (id, nodes) => page.querySelector(id).replaceChildren(...nodes);
      const keyed = (button, key) => { button.dataset.key = key; return button; };
      fill('#bookHeroes',party.map(h => keyed(choice(h.name,'',h.active,{id:'book.hero',slot:h.slot}),'hero-'+h.id)));
      // The extra slots of a higher level follow the four combat slots; a skill in reserve is picked to be worn or taken out.
      fill('#bookSlots',[...book.slots.map(({slot,kind,name}) => keyed(choice(name,keys[slot]+' '+kind,slot === book.slot,{id:'book.slot',slot}),'slot-'+slot)),
        ...book.reserve.list.map((r, i) => r ? keyed(choice(r.name,'備選 '+(i+1),r.chosen,{id:'book.pick',skill:r.id}),'reserve-'+r.id)
          : Object.assign(make('button','（空）',{type:'button',disabled:true}),{className:'empty'}))]);
      fill('#bookList',book.list.map(({id,name,original,worn,chosen,locked,unlock}) => {
        const button = keyed(choice((locked ? '🔒 ' : '')+name,locked && unlock || original,chosen,{id:'book.pick',skill:id}),'skill-'+id);
        button.classList.toggle('worn',worn);
        button.classList.toggle('locked',Boolean(locked));
        return button;
      }));
      const {skill} = book, wear = page.querySelector('#wear');
      page.querySelector('#skillTitle').replaceChildren(skill.name,make('small',skill.original));
      fill('#skillFacts',skill.facts.flatMap(([name,value]) => [make('dt',name),make('dd',value)]));
      page.querySelector('#skillText').textContent = skill.text;
      page.querySelector('#skillSource').textContent = '出處：'+skill.source;
      // How the skill is come by: the way, the steps, and the proficiency of the weapon of the hero.
      const {learn} = book, study = page.querySelector('#study');
      page.querySelector('#skillMastery').textContent = learn ? learn.weapon.name+'熟練度 '+learn.weapon.value+' / '+learn.weapon.cap+(learn.way === 'start' ? '　初裝' : learn.learned ? '　已習得（'+learn.name+'）' : '　取得：'+learn.name+'，熟練度 '+learn.gate+' 解鎖') : '';
      fill('#skillSteps',(learn?.steps ?? []).map(([text,done]) => make('li',(done ? '✔ ' : '▫ ')+text)));
      study.hidden = !learn?.action;
      study.textContent = learn?.action?.label ?? '';
      study.disabled = !learn?.action?.can;
      study.title = learn?.action?.why ?? '';
      wear.textContent = skill.worn ? '使用中' : learn && !learn.learned ? '未習得' : '裝上';
      wear.disabled = skill.worn || Boolean(book.blocked) || Boolean(learn && !learn.learned);
      const keep = page.querySelector('#keep');
      keep.hidden = !book.keep.room;
      keep.textContent = book.keep.stored ? '移出備選' : '放入備選';
      keep.disabled = !book.keep.can;
      page.querySelector('#bookNote').textContent = book.note || book.blocked || (learn?.action && !learn.action.can ? learn.action.why : '');
      if (focus) page.querySelector(`[data-key="${focus}"]`)?.focus();
      page.querySelector('#bookList [aria-pressed=true]').scrollIntoView({block:'nearest'});
    }
  };
}

// Keys, mouse, notes, the numbers of a fight, the map, the book and the dialogue: what the shared interface lacks.
// drop lets go of everything the fingers hold.
// The menu: the shared SAO window of docs/shared/aincrad-ui (round icons on the left, a white panel on the right). Backpack, quest
// log, save and settings are drawn here; the skill book and the map are hosted in the same panel. The panel is rebuilt only when
// the scene's view changes, and keeps the scroll of its lists.
const rail = [['bag','背包','BACKPACK','storage'],['log','任務記錄','JOURNAL','journal'],['gear','裝備','EQUIP','profile'],['skills','技能','SKILLS','skills'],['map','地圖','MAP','map'],['guide','教學','GUIDE','help'],['save','存檔','SAVE','seal'],['settings','設定','SYSTEM','settings']];
function menuPage(dialog, send, hosts, hold) {
  const sheet = createSheet(dialog,Object.fromEntries(rail.map(([id,zh,en]) => [id,[zh,en]])),'24F');
  const buttons = dialog.querySelector('nav').children, body = dialog.querySelector('#body-panel');
  body.id = 'menuBody';
  // The window opens with focus in the page, so Tab reaches its first control and not the rail.
  body.tabIndex = -1;
  body.setAttribute('autofocus','');
  body.style.outline = 'none';
  dialog.querySelector('#heading').id = 'menuTitle';
  dialog.querySelector('.back').id = 'menuBack';
  dialog.querySelector('[data-action=close]').id = 'menuClose';
  rail.forEach(([id,,,icon],i) => {
    const art = document.createElement('template');
    art.innerHTML = symbol(icon);
    buttons[i].firstElementChild.replaceWith(art.content.firstElementChild);
    buttons[i].id = 'rail-'+id;
  });
  const slot = (number, item) => send({id:'menu.slot',slot:number,item});
  let shown = '', drag = null, draft = '', at = '';
  // A click on the rail goes to that page; the close button ends whatever panel is open.
  dialog.addEventListener('click',e => {
    const action = e.target.closest('[data-action]')?.dataset.action;
    if (action === 'close') send({id:'ui.back'});
    else if (rail.some(([id]) => id === action)) hold(action);
  });
  const make = (tag, label, props = {}) => Object.assign(document.createElement(tag),{textContent:label,...props});
  const button = (label, action, props = {}) => make('button',label,{type:'button',onclick:action,...props});
  const group = (label, ...nodes) => { const box = make('div','',{role:'group'}); box.setAttribute('aria-label',label); box.append(...nodes); return box; };
  const note = make('p','',{id:'menuNote'});
  note.setAttribute('role','status');
  // Dragging the handle of a consumable onto a quick slot; a plain tap on a slot with the piece selected does the same.
  function grab(handle, id) {
    handle.onpointerdown = e => {
      drag = {id,over:null};
      handle.setPointerCapture(e.pointerId);
      e.preventDefault();
    };
    handle.onpointermove = e => {
      if (!drag) return;
      const hit = document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-slot]');
      if (hit !== drag.over) { drag.over?.classList.remove('over'); hit?.classList.add('over'); drag.over = hit ?? null; }
    };
    const end = e => {
      if (!drag) return;
      const {over} = drag;
      over?.classList.remove('over');
      if (e.type === 'pointerup' && over) slot(Number(over.dataset.slot),drag.id);
      drag = null;
    };
    handle.onpointerup = handle.onpointercancel = end;
  }
  function bag({tabs,sorts,list,selected,slots,empty,sort,tab,query = ''}) {
    const box = make('div','',{className:'mbag'});
    const tabRow = group('分類',...tabs.map(t => button(t.name+' '+t.count,() => send({id:'menu.tab',tab:t.id}),{className:'mtab'})));
    tabs.forEach((t,i) => { tabRow.children[i].dataset.tab = t.id; tabRow.children[i].setAttribute('aria-pressed',String(t.id === tab)); });
    const sortRow = group('排序',make('span','排序'),...sorts.map(s => button(s.name,() => send({id:'menu.sort',sort:s.id}),{className:'msort'})));
    sorts.forEach((s,i) => sortRow.children[i+1].setAttribute('aria-pressed',String(s.id === sort)));
    const filter = make('input','',{id:'bagFilter',type:'search',placeholder:'篩選名稱',value:query});
    filter.setAttribute('aria-label','依名稱篩選物品');
    filter.maxLength = 20;
    filter.oninput = () => send({id:'menu.filter',text:filter.value});
    sortRow.append(filter);
    const rows = make('div','',{className:'mlist'});
    if (!list.length) rows.append(make('p',empty));
    for (const item of list) {
      const row = make('div','',{className:'mitem'});
      const pick = button('',() => send({id:'menu.select',item:item.id}),{className:'mpick'});
      pick.dataset.item = item.id;
      pick.setAttribute('aria-pressed',String(item.id === selected?.id));
      pick.append(make('span',item.name),make('i','×'+item.count+(item.slot ? '　快捷 '+item.slot : '')));
      stamp(pick,item.id);
      if (item.drag) { const grip = make('span','⠿',{className:'grip',title:'拖到快捷欄'}); grab(grip,item.id); row.append(grip); }
      row.append(pick);
      rows.append(row);
    }
    const detail = make('div','',{className:'mdetail'});
    if (selected) {
      const facts = make('dl'); 
      for (const [k,v] of selected.facts ?? []) facts.append(make('dt',k),make('dd',v));
      const head = make('h3',selected.name+(selected.count > 1 || selected.use || selected.drop ? ' ×'+selected.count : ''));
      stamp(head,selected.id);
      detail.append(head,make('p',selected.text),facts);
      const acts = group('操作');
      if (selected.use) acts.append(button('使用',() => send({id:'menu.use',item:selected.id}),{id:'menuUse'}));
      if (selected.drop) {
        acts.append(button(selected.confirm ? '確定：'+selected.confirm : '丟棄 1 個',() => send({id:'menu.drop',item:selected.id}),{id:'menuDrop'}));
        if (selected.count > 1) acts.append(button('全部丟棄',() => send({id:'menu.drop',item:selected.id,all:true}),{id:'menuDropAll'}));
      }
      if (acts.children.length) detail.append(acts);
      if (selected.slotable) detail.append(group('設為快捷',...slots.map(s => button(String(s.n),() => slot(s.n,selected.id),{className:'mset'}))));
    }
    const quick = group('快捷欄（拖曳或點選後設定）',...slots.map(s => {
      const chip = button('',() => selected?.slotable && slot(s.n,selected.id),{className:'mslot'});
      chip.dataset.slot = s.n;
      chip.append(make('b',[s.n,s.key].filter(Boolean).join(' · ')),make('span',s.name+' ×'+s.count));
      stamp(chip,s.id);
      return chip;
    }));
    quick.className = 'mquick';
    box.append(tabRow,sortRow,rows,detail,quick);
    return box;
  }
  function log({objective,sections}) {
    const box = make('div','',{className:'mlog'});
    if (objective) box.append(make('h3','目前目標'),make('p',objective));
    for (const s of sections) {
      box.append(make('h3',s.title));
      if (!s.rows.length) box.append(make('p','（目前沒有）',{className:'dim'}));
      for (const r of s.rows) {
        const row = make('div','',{className:'mentry'});
        row.append(make('b',r.title+(r.mark ? '　['+r.mark+']' : '')),make('p',r.text));
        box.append(row);
      }
    }
    return box;
  }
  function settings({rows,warning}) {
    const box = make('div','',{className:'mset-page ac-settings'});
    if (warning) box.append(make('p',warning,{className:'warn'}));
    for (const r of rows) {
      const row = make('div','',{className:'mrow2 ac-line'});
      row.dataset.key = r.key;
      row.append(make('span',r.label));
      if (r.kind === 'toggle') {
        const flip = button(r.text,() => send({id:'menu.setting',key:r.key,dir:1}),{className:'mval'});
        row.append(flip);
        flip.setAttribute('aria-pressed',String(r.value === true));
      } else row.append(button('−',() => send({id:'menu.setting',key:r.key,dir:-1}),{className:'mstep'}),make('b',r.text),button('＋',() => send({id:'menu.setting',key:r.key,dir:1}),{className:'mstep'}));
      box.append(row);
    }
    box.append(button('重看操作教學',() => send({id:'menu.page',page:'guide'}),{id:'replayGuide',className:'mval'}));
    return box;
  }
  // The equipment page: one card for each hero (attack, defence, load and the three places), then the pieces in the bag to wear or take off.
  function gear({heroes,pieces,warning,hint}) {
    const box = make('div','',{className:'mgear'});
    if (warning) box.append(make('p',warning,{className:'warn'}));
    const mark = p => p.name+(p.level ? ' +'+p.level : '')+'　耐久 '+p.dur+'/'+p.max+(p.broken ? '（損壞）' : '');
    const cards = make('div','',{className:'mgear-heroes'});
    for (const h of heroes) {
      const card = make('div','',{className:'mgear-hero ac-line'});
      card.dataset.hero = h.id;
      card.append(make('h3',h.name+'　STR '+h.strength+(h.agility ? '　AGI '+h.agility : '')),make('p','攻擊 '+h.attack+'%　防禦 '+h.defense+'　負重 '+h.load+' / '+h.capacity+' kg'+(h.heavy ? '（過重：翻滾變短）' : ''),{className:'gload'}));
      for (const s of h.slots) {
        const row = make('div','',{className:'mgear-slot'});
        row.dataset.slot = s.slot;
        if (s.piece) row.append(Object.assign(badge('f024_'+s.piece.code) ?? make('i','',{className:'ico ph'}),{}));
        row.append(make('span',s.label+'：'+(s.piece ? mark(s.piece)+'　'+(s.piece.atk ? '攻 '+s.piece.atk : '防 '+s.piece.def)+'　'+s.piece.kg+' kg' : '—')));
        if (s.piece) row.append(button('卸下',() => send({id:'menu.gear',hero:h.id,slot:s.slot}),{className:'gtake'}));
        card.append(row);
      }
      cards.append(card);
    }
    box.append(cards,make('h3','持有裝備'));
    const list = make('div','',{className:'mlist'});
    if (!pieces.length) list.append(make('p','還沒有裝備。到回鉚鐵鋪或折帆裁縫舖看看。',{className:'dim'}));
    for (const p of pieces) {
      const row = make('div','',{className:'mgear-piece ac-line'});
      row.dataset.uid = p.uid;
      stamp(row,'f024_'+p.code);
      row.append(make('span',mark(p)+'　'+(p.atk ? '攻 '+p.atk : '防 '+p.def)+'　'+p.kg+' kg　需 STR '+p.str+(p.wornBy ? '　穿戴中' : '')));
      for (const id of Object.keys(p.can)) {
        const why = p.can[id], on = why === '已穿戴';
        const b = button(on ? heroes.find(h => h.id === id).name+'穿著中' : '給'+heroes.find(h => h.id === id).name,() => send({id:'menu.gear',hero:id,uid:p.uid}),{className:'gput',disabled:on || Boolean(why)});
        if (why && !on) b.title = why;
        row.append(b);
      }
      list.append(row);
    }
    box.append(list,make('p',hint,{className:'dim'}));
    return box;
  }
  // The tutorial page: its five steps as tabs, what one says for this device, and the way back and forth.
  function guide({at,count,title,how,tip,titles}) {
    const box = make('div','',{className:'mguide'});
    box.append(group('教學步驟',...titles.map((name,i) => button((i+1)+' '+name,() => send({id:'menu.guide',step:i}),{id:'guide'+i}))));
    titles.forEach((_,i) => box.querySelector('#guide'+i).setAttribute('aria-pressed',String(i === at)));
    box.append(make('h3',(at+1)+' / '+count+'　'+title,{id:'guideTitle'}),make('p',how,{id:'guideHow'}),make('p',tip,{className:'dim'}));
    box.append(group('翻頁',button('上一步',() => send({id:'menu.guide',step:at-1}),{id:'guidePrev',disabled:at === 0}),button(at === count-1 ? '完成' : '下一步',() => send(at === count-1 ? {id:'ui.menu',close:true} : {id:'menu.guide',step:at+1}),{id:'guideNext'})));
    return box;
  }
  // The save page: when it was saved, the text to copy, a box to paste one into, and the reset that asks twice.
  function save({saved,keys,moved,warning,exported,confirm}) {
    const box = make('div','',{className:'msave'});
    if (warning) box.append(make('p',warning,{className:'warn'}));
    box.append(make('p','上次保存：'+saved,{id:'saveTime'}),make('p','共 '+keys+' 項紀錄'+(moved ? '（已從舊鍵搬入 '+moved+' 項）' : ''),{className:'dim'}));
    box.append(group('存檔操作',button('匯出存檔文字',() => send({id:'menu.export'}),{id:'saveExport'})));
    if (exported) {
      const out = make('textarea','',{readOnly:true,id:'saveOut',rows:4,value:exported});
      out.setAttribute('aria-label','存檔文字');
      out.onfocus = () => out.select();
      box.append(out);
    }
    const into = make('textarea','',{id:'saveIn',rows:4,placeholder:'貼上先前匯出的存檔文字',value:draft});
    into.setAttribute('aria-label','要匯入的存檔文字');
    into.oninput = () => { draft = into.value; };
    box.append(into,group('匯入',button('匯入並重新載入',() => send({id:'menu.import',text:into.value}),{id:'saveImport'})));
    box.append(make('h3','重置本層進度'),group('重置',button(confirm ? '確定重置（清除全部進度）' : '重置本層進度…',() => send({id:'menu.reset'}),{id:'saveReset'}),
      ...(confirm ? [button('取消',() => send({id:'menu.reset',cancel:true}),{id:'saveCancel'})] : [])));
    return box;
  }
  // The skill book and the map are not drawn here; their own nodes are mounted in the panel while the page is on.
  function mount(id) {
    for (const [name,host] of Object.entries(hosts)) if (name !== 'home') hosts.home.append(host);
    if (hosts[id]) body.replaceChildren(hosts[id]);
  }
  return {
    // `state` is the scene's view: the menu, the skill book or the map decide which page shows.
    render(state) {
      const view = state.menu, id = view?.page ?? (state.book ? 'skills' : state.mapOpen ? 'map' : '');
      if (!id) { at = ''; shown = ''; return false; }
      if (id !== at) {
        at = id; shown = '';
        mount('');
        sheet.render({id,heading:rail.find(r => r[0] === id).slice(1,3),html:'',info:''});
        mount(id);
      }
      if (!view) return true;
      const key = JSON.stringify(view);
      if (key === shown) return true;
      shown = key;
      const old = body.querySelector('.mlist')?.scrollTop ?? body.scrollTop;
      // Typing in the filter redraws the page: give the new box the focus and the caret back.
      const typing = document.activeElement?.id === 'bagFilter' ? document.activeElement.selectionStart : null;
      note.textContent = view.note ?? '';
      const page = id === 'bag' ? bag(view.bag) : id === 'log' ? log(view.log) : id === 'gear' ? gear(view.gear) : id === 'save' ? save(view.save) : id === 'guide' ? guide(view.guide) : settings(view.settings);
      body.replaceChildren(note,page);
      const list = body.querySelector('.mlist');
      const box = typing !== null && body.querySelector('#bagFilter');
      if (box) { box.focus(); box.setSelectionRange(typing,typing); }
      if (list) list.scrollTop = old;
      else body.scrollTop = old;
      return true;
    }
  };
}

// Keys typed into a text box (the bag filter, the save import) are text, not moves or shortcuts.
const typingIn = e => Boolean(e.target?.closest?.('input,textarea,[contenteditable="true"]'));

// What the mark over the goal steps aside for: every line, button and bar on the picture.
const busy = '#hero,h1,#lv,#hp,#fx,nav,aside,output,#minimap,#stick,#quick,#combo,#combat button,#inspect,.gp-phone,.ruins-compare,.th-root button,.th-root canvas,.th-root .th-stick';
const boxes = () => [...document.querySelectorAll(busy)].map(n => n.getBoundingClientRect()).filter(r => r.width && r.height).map(r => ({x:r.x,y:r.y,w:r.width,h:r.height}));

export function createPages(canvas, drop) {
  let bridge, state = {};
  const send = event => bridge?.dispatch(event);
  const text = (selector,value = '') => {
    const node = find(selector);
    if (node.textContent !== value) node.textContent = value;
  };
  const clue = find('#clueDialog'), chart = find('#mapDialog'), tome = find('#book'), page = bookPage(tome,send);
  const menu = find('#menu'), showing = () => Boolean(state.menu || state.book || state.mapOpen);
  // A click on the rail: the menu pages are the scene's menu, the skill book and the map its own panels. A panel that is open
  // closes first, so the scene never holds two.
  function visit(to) {
    const now = state.menu?.page ?? (state.book ? 'skills' : state.mapOpen ? 'map' : '');
    if (to === now) return;
    if (state.menu) return send({id:'menu.page',page:to});
    send({id:'ui.back'});
    if (to === 'skills') send({id:'ui.character'});
    else if (to === 'map') send({id:'ui.map'});
    else { send({id:'ui.menu'}); send({id:'menu.page',page:to}); }
  }
  const menuUi = menuPage(menu,send,{home:find('#hosts'),skills:tome,map:chart},visit);
  // Escape ends the panel through the scene. A close the page itself made must not be sent back as a second back.
  let quiet = false;
  menu.addEventListener('cancel',e => { e.preventDefault(); send({id:'ui.back'}); });
  menu.addEventListener('close',() => { if (quiet) quiet = false; else if (showing()) send({id:'ui.back'}); });
  const {tick,letGo} = controls(canvas,send,reason => { drop(); bridge?.reset(reason); });
  find('#sound').onclick = () => send({id:'sound.toggle'});
  find('#reset').onclick = () => send({id:'save.reset'});
  // Escape and the close button end a panel in the page first, so tell the scene.
  clue.addEventListener('close',() => { if (state.dialog) send({id:'ui.back'}); });
  // A story scene: continue, skip the whole piece, or choose. They keep the box open, so the scene decides when it ends.
  find('#clueNext').onclick = () => send({id:'story.next'});
  find('#clueSkip').onclick = () => send({id:'story.skip'});
  // Pieces shown with their picture above the text of a dialogue: a row each, or one large picture with its +N corner.
  let carded = '';
  function cards(list) {
    const key = JSON.stringify(list);
    if (key === carded) return;
    carded = key;
    find('#clueCards').replaceChildren(...list.map(c => {
      const row = document.createElement('div');
      row.className = 'ccard'+(c.big ? ' big' : '');
      const frame = document.createElement('span');
      frame.className = 'cframe';
      const pic = badge(c.icon);
      frame.append(pic ?? Object.assign(document.createElement('i'),{className:'ico ph',textContent:'？'}));
      if (c.level) frame.append(Object.assign(document.createElement('b'),{className:'plus',textContent:'+'+c.level}));
      const words = document.createElement('span');
      words.append(Object.assign(document.createElement('strong'),{textContent:c.title}),document.createElement('br'),document.createTextNode(c.line ?? ''));
      row.append(frame,words);
      return row;
    }));
  }
  // A timing bar drawn with CSS: `meter` is {pointer, target, zone} in 0..1; the dialog owner supplies it and the HUD only paints it.
  let gauge = null;
  function meterBar(meter) {
    if (!meter) { if (gauge) gauge.hidden = true; return; }
    if (!gauge) {
      gauge = document.createElement('div');
      gauge.id = 'clueMeter';
      gauge.setAttribute('role','img');
      gauge.setAttribute('aria-label','調藥時機條');
      gauge.innerHTML = '<i class="zone"></i><i class="needle"></i>';
      find('#clueText').after(gauge);
    }
    gauge.hidden = false;
    gauge.classList.toggle('soft',Boolean(meter.soft));
    const [zone,needle] = gauge.children, p = v => (Math.min(1,Math.max(0,v))*100).toFixed(2)+'%';
    zone.style.left = p(meter.target-meter.zone);
    zone.style.width = p(Math.min(1,meter.target+meter.zone)-Math.max(0,meter.target-meter.zone));
    needle.style.left = p(meter.pointer);
  }
  // A lock dial drawn with CSS: `dial` is {angle} in degrees. Dragging it, or pressing its arrow keys, sends story.dial; the owner of the dialogue decides what the angle means.
  let wheel = null;
  function dialBar(dial) {
    if (!dial) { if (wheel) wheel.hidden = true; return; }
    if (!wheel) {
      wheel = document.createElement('div');
      wheel.id = 'clueDial';
      wheel.setAttribute('role','slider');
      wheel.setAttribute('aria-label','撬鎖轉盤');
      wheel.setAttribute('aria-valuemin','0');
      wheel.setAttribute('aria-valuemax','359');
      wheel.tabIndex = 0;
      wheel.innerHTML = '<i class="needle"></i><b class="hub"></b>';
      const turn = e => {
        const box = wheel.getBoundingClientRect();
        send({id:'story.dial',angle:Math.atan2(e.clientX-(box.left+box.width/2),-(e.clientY-(box.top+box.height/2)))*180/Math.PI});
      };
      wheel.addEventListener('pointerdown',e => { wheel.setPointerCapture(e.pointerId); turn(e); });
      wheel.addEventListener('pointermove',e => { if (wheel.hasPointerCapture(e.pointerId)) turn(e); });
      find('#clueText').after(wheel);
    }
    wheel.hidden = false;
    wheel.setAttribute('aria-valuenow',String(Math.round(dial.angle)));
    wheel.firstChild.style.transform = 'rotate('+dial.angle.toFixed(1)+'deg)';
    wheel.style.setProperty('--glow',String(dial.glow ?? 0));
    wheel.classList.toggle('warm',(dial.glow ?? 0) > .85);
  }
  let asked = '';
  function story(dialog) {
    const live = Boolean(dialog.skip || dialog.next || dialog.choices?.length);
    find('#clueClose').hidden = live;
    find('#clueSteps').hidden = !live;
    find('#clueNext').hidden = !dialog.next;
    find('#clueSkip').hidden = !dialog.skip;
    text('#clueNext',dialog.next);
    meterBar(dialog.meter);
    dialBar(dialog.dial);
    const key = JSON.stringify(dialog.choices ?? []), box = find('#clueChoices');
    if (key !== asked) {
      asked = key;
      box.replaceChildren(...(dialog.choices ?? []).map(({label,to,icon,big}) => {
        const button = document.createElement('button');
        button.type = 'button';
        if (big) button.className = 'big';
        button.textContent = label;
        stamp(button,icon);
        button.onclick = () => send({id:'story.choose',to});
        return button;
      }));
    }
  }
  // One button for each place, rebuilt only when the list changes.
  const trips = find('#trips');
  let shown = '';
  function travel({points,chosen,blocked}) {
    const next = JSON.stringify([points,chosen,blocked]);
    if (next === shown) return;
    const picked = chosen !== (shown && JSON.parse(shown)[1]);
    shown = next;
    text('#tripNote',blocked || '傳送到');
    trips.replaceChildren(...points.map(({id,name,here}) => {
      const button = document.createElement('button');
      button.textContent = here ? name+' · 這裡' : name;
      button.dataset.place = id;
      button.disabled = here || Boolean(blocked);
      button.setAttribute('aria-pressed',String(id === chosen));
      button.onclick = () => send({id:'travel.to',place:id});
      return button;
    }));
    if (picked) trips.querySelector('[aria-pressed=true]')?.focus();
  }
  // The five buttons of the map: what each one shows is decided by the scene.
  find('#mapTools').replaceChildren(...[['＋','放大',{id:'map.zoom',factor:1.6}],['－','縮小',{id:'map.zoom',factor:1/1.6}],['我的位置','',{id:'map.show',to:'me'}],['目標','看目標位置',{id:'map.show',to:'goal'}],['全層','看整個樓層',{id:'map.show',to:'all'}]].map(([label,title,event]) => {
    const button = Object.assign(document.createElement('button'),{type:'button',textContent:label,onclick:() => send(event)});
    if (title) button.setAttribute('aria-label',title);
    if (event.to) button.dataset.to = event.to;
    return button;
  }));
  let explained = null;
  function chartNotes(goal, legend) {
    text('#mapGoal',goal ? '目標：'+goal.name : '');
    find('#mapTools [data-to=goal]').disabled = !goal;
    if (!legend || legend === explained) return;
    explained = legend;
    find('#mapLegend').replaceChildren(...legend.map(({label,color,text}) => {
      const row = document.createElement('li'), mark = Object.assign(document.createElement('i'),{textContent:label});
      mark.style.background = color;
      row.append(mark,text);
      return row;
    }));
  }
  function panel(node, open) {
    if (open && !node.open) { drop(); letGo(); node.showModal(); }
    else if (!open && node.open) node.close();
  }
  // Temporary look: the count on the left edge, and numbers that rise where a hit landed.
  const floats = new Map(), bars = new Map();
  // The list of keys covers the fight. It folds away as soon as an enemy fights him, and after ten seconds before the straw dummies, where
  // the keys are learned. H opens or folds it until the fight begins or ends.
  const lesson = 10;
  let fought = 0, fighting = false, chosen = null;
  const folded = () => chosen ?? Boolean(state.fold || fighting && fought >= lesson);
  addEventListener('keydown', e => {
    if (e.code !== 'KeyH' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || typingIn(e)) return;
    chosen = !folded();
    fold();
  });
  function fold() { find('output').classList.toggle('folded',Boolean(state.ready && !state.status && folded())); }
  // A thin bar over every monster in the fight, with a name over the target and those that attack. They are kept and
  // moved, never built anew.
  // A chief has the fixed bar at the top instead.
  const chief = createBossBar(), folding = createFightFold({fold:{
    field:['aside>:not(#heroMessage)','aside:not(:has(#heroMessage:not(:empty)))'],
    chief:['#minimap','#hero','header h1','#lv','nav>:not(#openMenu):not(#switch)','.gp-button']}});
  function foes(all = []) {
    const first = all.find(f => f.chief), list = all.filter(f => !f.chief);
    chief.render(first ? {name:`Lv.${first.level} ${first.name}`,share:first.share,weak:first.weak} : null);
    for (const [id,node] of bars) if (!list.some(f => f.id === id)) { node.remove(); bars.delete(id); }
    for (const {id,name,level,share,weak,named,x,y} of list) {
      if (!bars.has(id)) {
        const node = document.createElement('div');
        node.append(document.createElement('span'),document.createElement('i'));
        node.firstChild.textContent = `Lv.${level} ${name}`;
        find('#foes').append(node);
        bars.set(id,node);
      }
      const node = bars.get(id);
      node.classList.toggle('weak',weak);
      node.classList.toggle('named',named);
      Object.assign(node.style,{left:x*100+'%',top:y*100+'%'});
      node.lastChild.style.setProperty('--left',share);
    }
  }
  function health(hp) {
    find('#hp').hidden = !hp;
    if (!hp) return;
    text('#hp b',String(hp.now));
    find('#hp').classList.toggle('low',hp.now < hp.max*.3);
    find('#hp i').style.setProperty('--left',hp.now/hp.max);
  }
  // Icons of the effects on the hero, kept and updated by their id.
  function effects(list = []) {
    const box = find('#fx'), key = list.map(e => e.id+e.left).join();
    box.hidden = !list.length;
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    box.replaceChildren(...list.map(({id,name,glyph,left,share,text}) => {
      const node = document.createElement('span');
      node.className = id;
      node.textContent = glyph;
      node.title = name+'：'+text;
      node.setAttribute('aria-label',name+' '+left+' 秒');
      node.dataset.left = left;
      node.style.setProperty('--left',share);
      return node;
    }));
  }
  // The quick bar: Col, and a button for each potion or crystal in hand with what is left of its cooldown.
  const quickButtons = new Map();
  function quickBar(list = [], col) {
    const box = find('#quick');
    box.hidden = !list.length && !col;
    text('#quick b',col ? col+' Col' : '');
    for (const [id,node] of quickButtons) if (!list.some(q => q.id === id)) { node.remove(); quickButtons.delete(id); }
    for (const {id,name,count,left,slot} of list) {
      if (!quickButtons.has(id)) {
        const node = document.createElement('button');
        node.dataset.item = id;
        node.onpointerdown = () => send({id:'item.use',item:id});
        stamp(node,id);
        node.append(document.createElement('span'));
        box.append(node);
        quickButtons.set(id,node);
      }
      const node = quickButtons.get(id), label = (slot ? slot+' ' : '')+name+' ×'+count+(left ? ' '+left : '');
      if (node.lastChild.textContent !== label) node.lastChild.textContent = label;
      node.classList.toggle('wait',left > 0);
    }
    // The slots decide the order, so a change in them moves the buttons.
    const order = list.map(q => q.id).join();
    if (order !== box.dataset.order) { box.dataset.order = order; for (const {id} of list) box.append(quickButtons.get(id)); }
  }
  // Level and the bar to the next one. A raised level lights the box once.
  const xpBox = find('#lv');
  xpBox.dataset.fieldXp = '';
  const xpMeter = xpBox.querySelector('i');
  xpMeter.setAttribute('role', 'progressbar');
  xpMeter.setAttribute('aria-label', 'EXP');
  xpMeter.setAttribute('aria-valuemin', '0');
  xpMeter.setAttribute('aria-valuemax', '100');
  const paintXp = mountFieldXp(xpBox);
  let was = 0;
  function levels(growth) {
    const box = find('#lv');
    box.hidden = !growth;
    if (!growth) return;
    paintXp(growth);
    if (was && growth.level > was) { delete box.dataset.up; void box.offsetWidth; box.dataset.up = ''; }
    was = growth.level;
  }
  function strikes(combat) {
    const count = combat?.count ?? 0, numbers = combat?.numbers ?? [];
    const title = find('#skillName'), shown = combat?.title;
    title.hidden = !shown;
    if (shown) {
      title.textContent = shown.name;
      // Near the right edge it moves in, so that it can be read on a narrow screen.
      Object.assign(title.style,{left:`min(${shown.x*100}%,100% - ${shown.name.length*1.14+1.2}em)`,top:shown.y*100+'%',opacity:Math.min(1,8*shown.age,4*(1-shown.age))});
    }
    find('#combo').hidden = count < 2;
    text('#combo b',String(count));
    find('#combo i').style.transform = `scaleX(${combat?.left ?? 0})`;
    for (const [id,node] of floats) if (!numbers.some(n => n.id === id)) { node.remove(); floats.delete(id); }
    for (const {id,value,heavy,miss,x,y,age} of numbers) {
      if (!floats.has(id)) {
        const node = document.createElement('span');
        node.textContent = value;
        if (heavy) node.className = 'heavy';
        if (miss) node.className = 'miss';
        const box = find('#hits');
        // ?dmgfont=1|2|3 picks the face of the numbers, for review.
        if (!box.dataset.font) box.dataset.font = /^[123]$/.test(new URLSearchParams(location.search).get('dmgfont') ?? '') ? new URLSearchParams(location.search).get('dmgfont') : '1';
        box.append(node);
        floats.set(id,node);
      }
      Object.assign(floats.get(id).style,{left:x*100+'%',top:y*100+'%',opacity:(heavy || miss ? 1 : .88)*Math.min(1,3*(1-age))});
    }
  }
  let goalMark = null;
  return {
    send, text,
    // The mark over the goal in the picture (docs/shared/goal-marker), each frame.
    mark(goal,dt,how) { (goalMark ??= createGoalMark({avoid:boxes})).update(goal,dt,how); },
    tick(dt) {
      tick(dt);
      const now = Boolean(state.fold || state.combat?.foes?.length);
      if (now) fought += dt;
      if (now !== fighting) [fighting,chosen] = [now,null];
      fold();
    },
    connect(next) { bridge = next; },
    setMap(node) {
      find('#mapCanvas').replaceChildren(node);
      mapGestures(node,send);
      // The map is drawn for its box, which exists only once the page is up and changes when a phone is turned.
      if (globalThis.ResizeObserver) new ResizeObserver(() => { if (node.clientWidth) send({id:'map.size'}); }).observe(node);
    },
    render(next) {
      state = {...state,...next};
      text('h1',state.place);
      text('#board',narrow() ? state.boardShort ?? state.board : state.board);
      folding.set(state.fold ?? null);
      text('#crossing',state.crossing);
      const veil = find('#cold');
      if (veil) veil.style.opacity = String(state.cold ?? 0);
      text('#summary',[state.objective,state.warning].filter(Boolean).join('\n'));
      text('#heroMessage',state.message);
      text('output',[state.ready && 'WASD、↑ ↓ 或搖桿行走 · 按住左 Shift 或搖桿推到底跑步 · 拖曳或 ← → 轉向 · 1、2 切換主角 · M 地圖 · C 技能書 · H 說明',
        // Also in the safe town, where the keys only say so: the player knows them before the first monster. Touch has buttons instead.
        state.ready && !narrow() && '戰鬥：左鍵攻擊 · Q 突進 · E 劍技 · 按住 R 格擋 · T 大招 · 左 Shift 或右鍵短按翻滾',state.status].filter(Boolean).join('\n'));
      if (state.ready && !state.status) find('output').dataset.ready = 'true';
      strikes(state.combat);
      foes(state.combat?.foes);
      health(state.hp);
      effects(state.effects);
      levels(state.growth);
      quickBar(state.quick,state.wallet);
      find('#reset').hidden = !state.canReset;
      text('#sound',state.sound ? '音效開' : '音效關');
      find('#sound').setAttribute('aria-pressed',String(Boolean(state.sound)));
      if (state.dialog) {
        text('#clue',state.dialog.title);
        // Nobody speaks: no empty line where the name would stand.
        find('#clue').hidden = !state.dialog.title?.trim();
        { const face = find('#cluePortrait'), src = portraitOf(state.dialog.title,state.dialog.mood);
          face.hidden = !src; if (src && face.getAttribute('src') !== src) face.src = src; face.onerror = () => { const calm = portraitOf(state.dialog.title); if (face.getAttribute('src') !== calm) face.src = calm; else face.hidden = true; }; }
        text('#clueText',state.dialog.text);
        text('#clueNote',state.dialog.note);
        cards(state.dialog.cards ?? []);
        find('#clueDialog svg').style.display = state.dialog.chart ? 'block' : 'none';
        story(state.dialog);
      }
      text('#mapNote',state.mapNote);
      if (state.mapOpen) chartNotes(state.mapGoal,state.mapLegend);
      if (state.travel) travel(state.travel);
      panel(clue,Boolean(state.dialog));
      menuUi.render(state);
      if (!showing() && menu.open) quiet = true;
      panel(menu,showing());
      page.render(state.book,state.party);
      return state;
    },
    // The middle of the part of the picture the skill book leaves free, from -1 to 1, and its share of the height.
    stage() {
      const {right,top,width} = menu.getBoundingClientRect();
      return width > innerWidth*.9 ? {x:0,y:1-top/innerHeight,share:top/innerHeight} : {x:right/innerWidth,y:0,share:Math.min(1,(innerWidth-right)/innerHeight*1.1)};
    }
  };
}

export function createHud(canvas) {
  const pages = createPages(canvas,() => { centre(); lower(); }), {send,text} = pages;
  const centre = joystick(find('#stick'),send), lower = thumbButtons(find('#combat'),send);
  let state = {};
  find('#hero').onclick = find('#switch').onclick = () => {
    const hero = state.party?.find(p => !p.active);
    if (hero) send({id:'party.select',slot:hero.slot});
  };
  find('#inspect').onclick = () => send({id:'world.interact'});
  find('#openBook').onclick = () => send({id:'ui.character'});
  find('#openMenu').onclick = () => send({id:'ui.menu'});
  find('#openMap').onclick = find('#minimap').onclick = () => send({id:'ui.map'});
  // The four skills: a key, a name, and over it the seconds left, the energy or a lock.
  const cells = Object.keys(keys).map(slot => [slot,find('[data-act='+slot+']')]);
  for (const [slot,cell] of cells) cell.innerHTML = `<kbd>${keys[slot]}</kbd><span></span><b></b>`;
  function skills(list) {
    for (const [slot,cell] of cells) cell.hidden = !list.some(s => s.slot === slot);
    for (const {slot,name,left,seconds,locked,full} of list) {
      const cell = cells.find(c => c[0] === slot)[1], [,label,over] = cell.children;
      label.textContent = name;
      over.textContent = locked ? '未學' : left ? seconds : full < 1 ? Math.floor(full*100)+'%' : '';
      cell.style.setProperty('--left',locked ? 1 : full === undefined ? left : 1-full);
      cell.classList.toggle('ready',full === 1 && !locked);
      cell.classList.toggle('locked',locked);
    }
  }
  return {
    ...pages,
    setMinimap(node) { find('#minimap').replaceChildren(node); },
    // The group photo (S37): the camera beside the menu button, and the small one for touch above the skill keys.
    setPhoto(desk, phone) { find('#openMenu').before(desk); document.body.append(phone); },
    render(next) {
      state = pages.render(next);
      if (state.party) text('#hero',state.party.find(p => p.active)?.name);
      const inspect = find('#inspect'), words = state.prompt ? promptWords('F',state.prompt.label) : '', mark = words+'|'+(state.prompt?.item ?? '');
      if (inspect.dataset.shown !== mark) {
        inspect.dataset.shown = mark;
        inspect.textContent = words;
        stamp(inspect,state.prompt?.item);
      }
      find('#inspect').hidden = !state.prompt;
      find('#combat').hidden = !state.combat?.ready;
      if (state.combat?.skills) skills(state.combat.skills);
      find('#minimap').hidden = state.minimap === false;
    }
  };
}

/** A button at the lower edge for a comparison during a review. `press` runs on every tap; the returned function writes its label. */
export function reviewButton(press) {
  const button = Object.assign(document.createElement('button'),{type:'button',className:'ruins-compare'});
  Object.assign(button.style,{position:'fixed',left:'50%',bottom:'calc(max(8px,env(safe-area-inset-bottom)) + 30px)',transform:'translateX(-50%)',zIndex:60,minWidth:'132px',minHeight:'44px',border:'1px solid #7fb5b0',background:'#0f2f3ae6',color:'#fff',font:'600 14px/1.2 system-ui,sans-serif'});
  button.addEventListener('click',press);
  document.body.append(button);
  return label => { button.textContent = label; };
}
