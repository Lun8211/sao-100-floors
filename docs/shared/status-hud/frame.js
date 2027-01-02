// Shared HUD frame (part of S36): the frame around the status layer and the touch controls of the floor-024 look.
// The round icon buttons on the top right, the hero name box and place box on the top left, the quest box on the
// bottom left, the key help on the bottom right, the round attack, skill, dodge and guard buttons, the joystick, the
// party switch, the interact button, the minimap button, the SAO menu window and the guard against accidental zoom.
// Nothing here knows a floor: names, buttons, keys, skills and colours come from `config`.
// It builds plain nodes with the ids of floor 24 (#hero, #stick, #combat …) and the class `hf`; frame.css styles them.
// Touch is either/or: by default these keys, and with <html data-hud="shared"> docs/shared/aincrad-hud alone. Then
// frame.css hides the stick, the thumb buttons, the interact button, the hero box and the HP bar, and they send nothing.
// Text from `config` is written with textContent and setAttribute; no markup is put together from strings.
import { touchHudOn, colorVars } from './status-hud.js';
import { promptWords } from './keys.js';

export const FRAME_VERSION = '0.1.0';
export const DEFAULT_KEYS = {dash:'Q',main:'E',guard:'R',burst:'T'};
export const DEFAULT_FRAME_LABELS = {attack:'攻擊',dodge:'閃避',combo:'連擊',hp:'HP',effects:'狀態效果',hero:'切換主角',minimap:'開啟全層地圖',locked:'未學'};
// What each round thumb button sends. guard is held; the others fire once.
export const THUMB_EVENTS = {attack:'combat.attack',dodge:'move.sprint',dash:'combat.dash',main:'combat.skill',burst:'combat.burst'};
const SKILL_SLOTS = ['dash','main','guard','burst'];

// The drawing of an icon: a path, or the shapes of an SVG text such as '<circle cx="10" cy="8" r="3"/><path d="…"/>'.
// Only plain shapes and their geometry are read; anything else in the text is dropped.
const SHAPES = /<(path|circle|ellipse|rect|line|polyline|polygon)\b([^>]*)>/g;
const GEOMETRY = /(?:^|\s)(d|cx|cy|r|rx|ry|x|y|x1|y1|x2|y2|width|height|points|transform)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
export function iconShapes(icon) {
  const text = String(icon ?? '');
  if (!text.trim().startsWith('<')) return [['path',{d:text}]];
  return [...text.matchAll(SHAPES)].map(([,tag,rest]) => [tag,Object.fromEntries([...rest.matchAll(GEOMETRY)].map(([,k,a,b]) => [k,a ?? b]))]);
}

// One node with attributes and children; a value of true makes an empty attribute, false or undefined none.
function make(doc, tag, attrs = {}, ...children) {
  const node = doc.createElement(tag);
  for (const [k,v] of Object.entries(attrs)) if (v !== undefined && v !== false) node.setAttribute(k,v === true ? '' : String(v));
  node.append(...children.map(c => typeof c === 'object' ? c : String(c ?? '')));
  return node;
}
function picture(doc, icon) {
  const NS = 'http://www.w3.org/2000/svg', svg = doc.createElementNS(NS,'svg');
  svg.setAttribute('viewBox','0 0 24 24');
  for (const [tag,attrs] of iconShapes(icon)) {
    const shape = doc.createElementNS(NS,tag);
    for (const [k,v] of Object.entries(attrs)) shape.setAttribute(k,v);
    svg.append(shape);
  }
  return svg;
}

// One round button of the top-right row. `toggle` makes it a switch with a hidden real button inside a label, as the
// sound switch of floor 24; `solo` hides it while the shared touch HUD is on.
export function roundButton(doc, b) {
  const cls = 'round'+(b.solo ? ' hf-solo' : ''), art = picture(doc,b.icon);
  if (b.toggle) return make(doc,'label',{class:cls},art,
    make(doc,'button',{id:b.id,'aria-pressed':String(b.pressed !== false)},b.pressed === false ? b.toggle[1] : b.toggle[0]));
  if (b.href) return make(doc,'a',{class:cls,id:b.id,href:b.href,'aria-label':b.label},art);
  return make(doc,'button',{class:cls,id:b.id,'aria-label':b.label,'aria-pressed':b.pressed === undefined ? undefined : String(b.pressed)},art);
}

// The nodes of the whole frame, in the order floor 24 had them.
export function frameNodes(doc, config = {}) {
  const labels = {...DEFAULT_FRAME_LABELS,...config.labels}, keys = {...DEFAULT_KEYS,...config.keys};
  const el = (tag, attrs, ...children) => make(doc,tag,attrs,...children), hf = {class:'hf'}, hidden = true;
  return {
    main:[
      el('div',{id:'stick',...hf},el('i')),
      el('header',hf,el('button',{id:'hero',title:labels.hero},config.hero),el('h1',{},config.place),
        el('div',{hidden,id:'lv'},el('b'),el('i'),el('small')),el('div',{hidden,id:'hp'},el('span',{},labels.hp),el('i'),el('b')),
        el('div',{hidden,id:'fx',role:'status','aria-label':labels.effects})),
      el('nav',hf,...(config.buttons ?? []).map(b => roundButton(doc,b))),
      el('aside',hf,el('strong',{},config.title),...(config.slots ?? []).map(id => el('div',{id})),
        el('div',{id:'summary'}),el('div',{id:'heroMessage',role:'status'}),
        ...(config.asideButtons ?? []).map(b => el('button',{hidden,id:b.id},b.text))),
      el('div',{id:'foes',...hf}),el('div',{id:'hits',...hf}),el('div',{hidden,id:'combo',...hf},el('b'),labels.combo,el('i')),
      el('div',{hidden,id:'combat',...hf},...SKILL_SLOTS.map(slot => el('button',{'data-act':slot},el('kbd',{},keys[slot]),el('span'),el('b'))),
        el('button',{'data-act':'attack'},labels.attack),el('button',{'data-act':'dodge'},labels.dodge)),
      el('div',{hidden,id:'skillName',...hf}),el('div',{hidden,id:'quick',...hf},el('b')),
      el('button',{hidden,id:'inspect',...hf}),el('output',{...hf,'aria-live':'polite'},config.loading)
    ],
    minimap:el('button',{id:'minimap',...hf,'aria-label':labels.minimap})
  };
}

// The text over a skill button: the seconds left, the energy, or a lock.
export function skillCell({left,seconds,locked,full}, labels = DEFAULT_FRAME_LABELS) {
  return {over:locked ? labels.locked : left ? String(seconds) : full < 1 ? Math.floor(full*100)+'%' : '',
    left:locked ? 1 : full === undefined ? left : 1-full, ready:full === 1 && !locked, locked:Boolean(locked)};
}
// The next hero for the switch button: the first one not playing.
export const nextHero = party => party?.find(p => !p.active);

const place = (doc, nodes, before) => {
  const anchor = typeof before === 'string' ? doc.querySelector(before) : before;
  if (anchor) anchor.before(...nodes); else doc.body.append(...nodes);
};
// What buildHudFrame added to a page, so that dispose() can take exactly that away.
const built = new WeakMap();

/** Builds the frame once; a second call finds the nodes already there. Returns the nodes by name.
 *  `build: false` only finds them, for a page that built the frame itself before its scripts ran. */
export function buildHudFrame(config = {}) {
  const doc = config.document ?? globalThis.document, page = doc.documentElement;
  if (config.build !== false && !page.hasAttribute('data-hud-frame')) {
    const {main,minimap} = frameNodes(doc,config), vars = colorVars('--hf-',config.colors), nodes = [...main];
    place(doc,main,config.before);
    if (config.minimap !== false) { place(doc,[minimap],config.minimapBefore); nodes.push(minimap); }
    page.setAttribute('data-hud-frame',config.name ?? '');
    for (const [k,v] of vars) page.style.setProperty(k,v);
    built.set(doc,{nodes,vars});
  }
  const find = s => doc.querySelector(s);
  return {stick:find('#stick'),header:find('header.hf'),hero:find('#hero'),nav:find('nav.hf'),aside:find('aside.hf'),combat:find('#combat'),
    inspect:find('#inspect'),output:find('output.hf'),minimap:find('#minimap'),
    // The parts createStatusHud draws into (its `nodes`).
    status:{place:find('header.hf h1'),objective:find('#summary'),message:find('#heroMessage'),hints:find('output.hf'),hp:find('#hp'),
      level:find('#lv'),effects:find('#fx'),quick:find('#quick'),foes:find('#foes'),hits:find('#hits'),combo:find('#combo'),skillName:find('#skillName')}};
}

/** Takes away what buildHudFrame added: nodes, colours and the mark on <html>. */
export function removeHudFrame(doc = globalThis.document) {
  const made = built.get(doc);
  if (!made) return;
  for (const node of made.nodes) node.remove();
  for (const [k] of made.vars) doc.documentElement.style.removeProperty(k);
  doc.documentElement.removeAttribute('data-hud-frame');
  built.delete(doc);
}

/** The joystick: sends move.* start with a value from 0 to 1, or stop. `enabled` is asked when a finger comes down.
 *  Returns release(), with release.dispose(). */
export function joystick(stick, send, reach = 36, enabled = () => true) {
  let thumb;
  const knob = stick.firstElementChild;
  function push(x,y) {
    for (const [id,value] of [['move.right',x],['move.left',-x],['move.forward',y],['move.back',-y]]) {
      send(value > 0 ? {id,phase:'start',value} : {id,phase:'stop'});
    }
  }
  stick.onpointerdown = e => {
    if (!enabled()) return;
    stick.setPointerCapture(e.pointerId);
    thumb = e.pointerId;
    stick.onpointermove(e);
  };
  stick.onpointermove = e => {
    if (thumb !== e.pointerId) return;
    const rect = stick.getBoundingClientRect();
    let x = (e.clientX-rect.left-rect.width/2)/reach;
    let y = (rect.top+rect.height/2-e.clientY)/reach;
    const length = Math.max(1,Math.hypot(x,y));
    x /= length;
    y /= length;
    push(x,y);
    knob.style.transform = `translate(${x*reach}px,${-y*reach}px)`;
  };
  function release() {
    if (thumb === undefined) return;
    thumb = undefined;
    knob.style.transform = '';
    push(0,0);
  }
  stick.onlostpointercapture = release;
  release.dispose = () => { release(); stick.onpointerdown = stick.onpointermove = stick.onlostpointercapture = null; };
  return release;
}

/** The round thumb buttons. Each finger is followed on its own, so they work together with the stick.
 *  Returns release(), with release.dispose(). */
export function thumbButtons(box, send, events = THUMB_EVENTS, enabled = () => true) {
  const wired = [];
  for (const [name,id] of Object.entries(events)) {
    const button = box.querySelector('[data-act='+name+']');
    if (button) { button.onpointerdown = () => { if (enabled()) send({id}); }; wired.push(button); }
  }
  const shield = box.querySelector('[data-act=guard]');
  let finger;
  shield.onpointerdown = e => {
    if (finger !== undefined || !enabled()) return;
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
  const noMenu = e => e.preventDefault();
  box.addEventListener('contextmenu',noMenu);
  release.dispose = () => {
    release();
    for (const button of [...wired,shield]) button.onpointerdown = null;
    shield.onlostpointercapture = null;
    box.removeEventListener('contextmenu',noMenu);
  };
  return release;
}

/** Keeps a phone from zooming on a double tap or a pinch over the interface (the picture handles its own pinch).
 *  Returns a function that puts the page back. */
export function guardZoom(doc = globalThis.document) {
  const meta = doc.querySelector('meta[name=viewport]'), was = meta?.content;
  if (meta && !/user-scalable=no/.test(meta.content)) meta.content = meta.content.replace(/\s*$/,',user-scalable=no');
  // iOS ignores user-scalable=no for pinches; its gesture events can still be cancelled. A double tap is kept from
  // zooming by touch-action in frame.css.
  const types = ['gesturestart','gesturechange'], stop = e => e.preventDefault();
  for (const type of types) doc.addEventListener(type,stop,{passive:false});
  doc.documentElement.dataset.hfZoom = 'off';
  return () => {
    for (const type of types) doc.removeEventListener(type,stop);
    if (meta) meta.content = was;
    delete doc.documentElement.dataset.hfZoom;
  };
}

/**
 * Builds (or finds) the frame and wires its buttons.
 * @param {object} config
 * @param {(event:object)=>any} config.send  receives the events of the buttons, the stick and the thumb buttons
 * @param {Array} [config.buttons]  [{id,label,icon,event,toggle,pressed,solo,href,party}] for the top-right row
 * @param {object} [config.keys]    key letters over the skill buttons (DEFAULT_KEYS)
 * @param {object} [config.events]  what each thumb button sends (THUMB_EVENTS)
 * @param {object} [config.colors]  colours of frame.css (box, panel, line, accent …), set as --hf-* on <html>
 * @param {string} [config.interactKey]  letter before the interact label (default F), not shown on touch screens
 * @param {(id:string)=>Node|null} [config.icon]  picture of an item shown on the interact button
 */
export function createHudFrame(config = {}) {
  const nodes = buildHudFrame(config), send = config.send ?? (() => {});
  const labels = {...DEFAULT_FRAME_LABELS,...config.labels}, icon = config.icon ?? (() => null), key = config.interactKey ?? 'F';
  const doc = config.document ?? globalThis.document, own = () => !touchHudOn(doc);
  const centre = joystick(nodes.stick,send,36,own), lower = thumbButtons(nodes.combat,send,config.events ?? THUMB_EVENTS,own);
  const buttonOf = id => [...nodes.nav.querySelectorAll('[id]')].find(node => node.id === id), clicks = [];
  const click = (node, action) => { node.onclick = action; clicks.push(node); };
  let party = [];
  const swap = () => { const hero = nextHero(party); if (hero) send({id:'party.select',slot:hero.slot}); };
  click(nodes.hero,() => { if (own()) swap(); });
  for (const b of config.buttons ?? []) {
    const node = buttonOf(b.id);
    if (!node || b.href) continue;
    click(node,b.party ? swap : () => send(b.event ?? {id:b.id}));
  }
  if (nodes.minimap) click(nodes.minimap,() => send(config.minimapEvent ?? {id:'ui.map'}));
  click(nodes.inspect,() => { if (own()) send({id:'world.interact'}); });
  const unguard = config.guardZoom ? guardZoom(doc) : null;
  const cells = SKILL_SLOTS.map(slot => [slot,nodes.combat.querySelector('[data-act='+slot+']')]);
  const text = (node, value = '') => { if (node.textContent !== value) node.textContent = value; };
  return {
    nodes,
    /** Lets go of the stick and the guard, as when a panel opens. */
    drop() { centre(); lower(); },
    setToggle(id, on, words) {
      const node = buttonOf(id);
      if (!node) return;
      if (words) text(node,on ? words[0] : words[1]);
      node.setAttribute('aria-pressed',String(Boolean(on)));
    },
    /** [{slot:'dash'|'main'|'guard'|'burst',name,left,seconds,locked,full}]; slots not listed are hidden. */
    setSkills(list) {
      for (const [slot,cell] of cells) cell.hidden = !list.some(s => s.slot === slot);
      for (const s of list) {
        const cell = cells.find(c => c[0] === s.slot)?.[1];
        if (!cell) continue;
        const [,label,over] = cell.children, view = skillCell(s,labels);
        label.textContent = s.name;
        over.textContent = view.over;
        cell.style.setProperty('--left',view.left);
        cell.classList.toggle('ready',view.ready);
        cell.classList.toggle('locked',view.locked);
      }
    },
    /** `state` as floor 24 renders it: {party,prompt:{label,item},combat:{ready,skills},minimap}. */
    render(state) {
      if (state.party) { party = state.party; text(nodes.hero,party.find(p => p.active)?.name); }
      const inspect = nodes.inspect, words = state.prompt ? promptWords(key,state.prompt.label) : '', mark = words+'|'+(state.prompt?.item ?? '');
      if (inspect.dataset.shown !== mark) {
        inspect.dataset.shown = mark;
        inspect.textContent = words;
        const pic = state.prompt?.item && icon(state.prompt.item);
        if (pic) inspect.prepend(pic);
      }
      inspect.hidden = !state.prompt;
      nodes.combat.hidden = !state.combat?.ready;
      if (state.combat?.skills) this.setSkills(state.combat.skills);
      if (nodes.minimap) nodes.minimap.hidden = state.minimap === false;
    },
    setMinimap(node) { nodes.minimap?.replaceChildren(node); },
    /** Lets go of everything held, removes the listeners and the nodes buildHudFrame added, and undoes guardZoom. */
    dispose() {
      centre.dispose();
      lower.dispose();
      for (const node of clicks) node.onclick = null;
      unguard?.();
      removeHudFrame(doc);
    }
  };
}
