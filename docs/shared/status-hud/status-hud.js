// Shared status layer (S36): hit points, level, effects, quick bar, foe bars, combo, damage numbers, skill title,
// place, objective, message and the folding key hints. It only draws; it never reads keys except the fold key, and it
// knows no floor. A floor passes names, colours and its own nodes in `config`.
// With <html data-hud="shared"> docs/shared/aincrad-hud has the touch controls and the HP bar, so the HP bar here stays
// hidden. Every node this builds carries the class sh-*, and it never touches the nodes of the touch HUD.

export const STATUS_HUD_VERSION = '0.1.0';

export const DEFAULT_LABELS = {hp:'HP',level:'Lv.',max:'MAX',combo:'連擊',currency:'Col',quickSlot:'',effects:'狀態效果',seconds:'秒',fold:'H 說明'};
export const DEFAULT_COLORS = {box:'#132933f2',panel:'#132933d9',line:'#8babae',text:'#dff3ee',bright:'#fff',ink:'#142937',accent:'#ffda92',hp:'#7fdc8f',hpLow:'#f0645a',
  exp:'#7fc8ff',foe:'#f08a5a',foeWeak:'#ffda92',title:'#bbf0e6'};
const PARTS = ['place','objective','message','hints','hp','level','effects','quick','foes','hits','combo','skillName'];

const clamp01 = v => Math.min(1,Math.max(0,v));

// True while docs/shared/aincrad-hud is the touch interface. The floor sets the mark once that HUD has loaded.
export const touchHudOn = doc => doc?.documentElement?.dataset?.hud === 'shared';
// [['--sh-hp-low','#f00']] from {hpLow:'#f00'}
export const colorVars = (prefix, colors = {}) => Object.entries(colors).map(([k,v]) => [prefix+k.replace(/[A-Z]/g,c => '-'+c.toLowerCase()),v]);

// Pure views, tested in node.
export function hpView(hp, lowShare = .3) {
  if (!hp) return null;
  return {text:String(hp.now),share:hp.max ? clamp01(hp.now/hp.max) : 0,low:hp.now < hp.max*lowShare};
}
export function levelView(growth, labels = DEFAULT_LABELS) {
  if (!growth) return null;
  return {title:labels.level+growth.level,detail:growth.need ? growth.exp+' / '+growth.need : labels.max,
    share:growth.need ? clamp01(growth.exp/growth.need) : 1};
}
export const effectsKey = (list = []) => list.map(e => e.id+e.left).join();
export const quickLabel = ({name,count,left,slot}) => (slot ? slot+' ' : '')+name+' ×'+count+(left ? ' '+left : '');
export function titlePlace(title) {
  return {left:`min(${title.x*100}%,100% - ${title.name.length*1.14+1.2}em)`,top:title.y*100+'%',
    opacity:String(Math.min(1,8*title.age,4*(1-title.age)))};
}
export const floatOpacity = age => String(Math.min(1,3*(1-age)));
export function shouldFold({ready,status,chosen,fighting,fought,after,read = false}) {
  return Boolean(ready && !status && (chosen ?? (read || (fighting && fought >= after))));
}

// Builds the part a floor did not hand over. The inner shape matches what render expects.
function build(part, doc, labels) {
  const el = (tag, cls, text) => Object.assign(doc.createElement(tag),{className:cls ?? '',textContent:text ?? ''});
  const box = {place:() => el('h1','sh-place'),objective:() => el('div','sh-objective'),message:() => el('div','sh-message'),
    hints:() => el('output','sh-hints'),foes:() => el('div','sh-foes'),hits:() => el('div','sh-hits'),
    skillName:() => el('div','sh-skill'),quick:() => { const n = el('div','sh-quick'); n.append(el('b')); return n; },
    hp:() => { const n = el('div','sh-hp'); n.append(el('span','',labels.hp),el('i'),el('b')); return n; },
    level:() => { const n = el('div','sh-lv'); n.append(el('b'),el('i'),el('small')); return n; },
    effects:() => el('div','sh-fx'),
    combo:() => { const n = el('div','sh-combo'); n.append(el('b'),labels.combo,el('i')); return n; }}[part]();
  if (part === 'message' || part === 'effects') box.setAttribute('role','status');
  if (part === 'effects') box.setAttribute('aria-label',labels.effects);
  if (part === 'hints') box.setAttribute('aria-live','polite');
  if (!['place','objective','message','hints','foes','hits'].includes(part)) box.hidden = true;
  return box;
}

/**
 * @param {object} config
 * @param {Document} [config.document]
 * @param {HTMLElement} [config.root]   where built parts go (a .sh-root is made inside document.body if absent)
 * @param {object} [config.nodes]       existing nodes by part name; those parts are not built
 * @param {object} [config.labels]      overrides of DEFAULT_LABELS
 * @param {object} [config.colors]      overrides of DEFAULT_COLORS, set as --sh-* on the root
 * @param {(id:string)=>Node|null} [config.icon]  picture for an item id
 * @param {(event:object)=>void} [config.send]   receives {id:'item.use',item}
 * @param {string} [config.foldKey]     key code that folds the hints (default KeyH, '' for none)
 * @param {number} [config.foldAfter]   seconds of fighting before the hints fold (default 10)
 * @param {number} [config.foldRead]    seconds on screen after which the hints stay folded, in a fight or not (default: never)
 */
export function createStatusHud(config = {}) {
  const doc = config.document ?? globalThis.document;
  const labels = {...DEFAULT_LABELS,...config.labels}, colors = {...DEFAULT_COLORS,...config.colors};
  const send = config.send ?? (() => {}), icon = config.icon ?? (() => null);
  const given = config.nodes ?? {};
  let root = config.root, disposed = false;
  const ownRoot = !root, vars = colorVars('--sh-',colors), hadClass = root?.classList.contains('sh-root');
  const missing = PARTS.filter(p => !given[p]);
  if (!root && missing.length) {
    root = doc.createElement('div');
    root.className = 'sh-root';
    doc.body.append(root);
  }
  if (root) {
    root.classList.add('sh-root');
    if (config.name) root.dataset.floor = config.name;
    for (const [k,v] of vars) root.style.setProperty(k,v);
  }
  const nodes = {...given};
  for (const part of missing) { nodes[part] = build(part,doc,labels); root.append(nodes[part]); }
  const text = (node, value = '') => { if (node && node.textContent !== value) node.textContent = value; };
  const stamp = (node, id) => { const mark = id && icon(id); if (mark) node.prepend(mark); };

  function health(hp) {
    const box = nodes.hp, view = hpView(hp);
    box.hidden = !view || touchHudOn(doc);
    if (!view) return;
    text(box.querySelector('b'),view.text);
    box.classList.toggle('low',view.low);
    box.querySelector('i').style.setProperty('--left',view.share);
  }
  let was = 0;
  function levels(growth) {
    const box = nodes.level, view = levelView(growth,labels);
    box.hidden = !view;
    if (!view) return;
    text(box.querySelector('b'),view.title);
    text(box.querySelector('small'),view.detail);
    box.querySelector('i').style.setProperty('--left',view.share);
    if (was && growth.level > was) { delete box.dataset.up; void box.offsetWidth; box.dataset.up = ''; }
    was = growth.level;
  }
  function effects(list = []) {
    const box = nodes.effects, key = effectsKey(list);
    box.hidden = !list.length;
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    box.replaceChildren(...list.map(({id,name,glyph,left,share,color,text:about}) => {
      const node = doc.createElement('span');
      node.className = id;
      node.textContent = glyph;
      node.title = name+'：'+about;
      node.setAttribute('aria-label',name+' '+left+' '+labels.seconds);
      if (color) node.style.color = color;
      node.dataset.left = left;
      node.style.setProperty('--left',share);
      return node;
    }));
  }
  const quickButtons = new Map();
  function quickBar(list = [], wallet) {
    const box = nodes.quick;
    box.hidden = !list.length && !wallet;
    text(box.querySelector('b'),wallet ? wallet+' '+labels.currency : '');
    for (const [id,node] of quickButtons) if (!list.some(q => q.id === id)) { node.remove(); quickButtons.delete(id); }
    for (const item of list) {
      if (!quickButtons.has(item.id)) {
        const node = doc.createElement('button');
        node.dataset.item = item.id;
        node.onpointerdown = () => send({id:'item.use',item:item.id});
        stamp(node,item.id);
        node.append(doc.createElement('span'));
        box.append(node);
        quickButtons.set(item.id,node);
      }
      const node = quickButtons.get(item.id);
      text(node.lastChild,quickLabel(item));
      node.classList.toggle('wait',item.left > 0);
    }
    const order = list.map(q => q.id).join();
    if (order !== box.dataset.order) { box.dataset.order = order; for (const {id} of list) box.append(quickButtons.get(id)); }
  }
  const bars = new Map();
  function foes(list = []) {
    for (const [id,node] of bars) if (!list.some(f => f.id === id)) { node.remove(); bars.delete(id); }
    for (const {id,name,level,share,weak,named,x,y} of list) {
      if (!bars.has(id)) {
        const node = doc.createElement('div');
        node.append(doc.createElement('span'),doc.createElement('i'));
        node.firstChild.textContent = `${labels.level}${level} ${name}`;
        nodes.foes.append(node);
        bars.set(id,node);
      }
      const node = bars.get(id);
      node.classList.toggle('weak',Boolean(weak));
      node.classList.toggle('named',Boolean(named));
      Object.assign(node.style,{left:x*100+'%',top:y*100+'%'});
      node.lastChild.style.setProperty('--left',share);
    }
  }
  const floats = new Map();
  function strikes(combat) {
    const count = combat?.count ?? 0, numbers = combat?.numbers ?? [];
    const title = nodes.skillName, shown = combat?.title;
    title.hidden = !shown;
    if (shown) { title.textContent = shown.name; Object.assign(title.style,titlePlace(shown)); }
    nodes.combo.hidden = count < 2;
    text(nodes.combo.querySelector('b'),String(count));
    nodes.combo.querySelector('i').style.transform = `scaleX(${combat?.left ?? 0})`;
    for (const [id,node] of floats) if (!numbers.some(n => n.id === id)) { node.remove(); floats.delete(id); }
    for (const {id,value,heavy,x,y,age} of numbers) {
      if (!floats.has(id)) {
        const node = doc.createElement('span');
        node.textContent = value;
        if (heavy) node.className = 'heavy';
        nodes.hits.append(node);
        floats.set(id,node);
      }
      Object.assign(floats.get(id).style,{left:x*100+'%',top:y*100+'%',opacity:floatOpacity(age)});
    }
  }
  // The key hints fold once the hero has fought for a while; the fold key opens or folds them until the fight changes.
  const after = config.foldAfter ?? 10, enough = config.foldRead ?? Infinity, foldKey = config.foldKey ?? 'KeyH';
  let fought = 0, seen = 0, fighting = false, chosen = null, state = {};
  const fold = () => nodes.hints.classList.toggle('folded',shouldFold({ready:state.ready,status:state.status,chosen,fighting,fought,after,read:seen >= enough}));
  const view = doc.defaultView ?? globalThis;
  const onKey = e => {
    if (e.code !== foldKey || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    chosen = !(chosen ?? (seen >= enough || (fighting && fought >= after)));
    fold();
  };
  if (foldKey) view.addEventListener?.('keydown',onKey);
  nodes.hints.dataset.fold = labels.fold;

  return {
    nodes, labels, colors,
    tick(dt) {
      if (disposed) return;
      const now = Boolean(state.combat?.foes?.length);
      if (now) fought += dt;
      if (state.ready && !state.status && !nodes.hints.classList.contains('folded')) seen += dt;
      // Once the hints have been read for long enough, what the player chose with the fold key stays.
      if (now !== fighting) [fighting,chosen] = [now,seen >= enough ? chosen : null];
      fold();
    },
    // state: {place, objective, warning, message, hints:[...], ready, status, hp, growth, effects, quick, wallet, combat}
    render(next) {
      if (disposed) return state;
      state = {...state,...next};
      text(nodes.place,state.place);
      text(nodes.objective,[state.objective,state.warning].filter(Boolean).join('\n'));
      text(nodes.message,state.message);
      text(nodes.hints,[...(state.hints ?? []),state.status].filter(Boolean).join('\n'));
      if (state.ready && !state.status) nodes.hints.dataset.ready = 'true';
      strikes(state.combat);
      foes(state.combat?.foes);
      health(state.hp);
      effects(state.effects);
      levels(state.growth);
      quickBar(state.quick,state.wallet);
      return state;
    },
    /** Removes the key listener and every node made here. Nodes the floor handed over stay, without what was drawn in them. */
    dispose() {
      if (disposed) return;
      disposed = true;
      view.removeEventListener?.('keydown',onKey);
      for (const made of [quickButtons,bars,floats]) { for (const node of made.values()) node.remove(); made.clear(); }
      nodes.effects.replaceChildren();
      for (const k of ['key','order','fold','ready','up']) for (const node of [nodes.effects,nodes.quick,nodes.hints,nodes.level]) delete node.dataset[k];
      nodes.hints.classList.remove('folded');
      for (const part of missing) nodes[part].remove();
      if (!root) return;
      if (ownRoot) { root.remove(); return; }
      for (const [k] of vars) root.style.removeProperty(k);
      if (!hadClass) root.classList.remove('sh-root');
      if (config.name) delete root.dataset.floor;
    }
  };
}
