// The bar of a chief, fixed at the top of the picture, and the folding of the interface while a fight lasts. A bar that floats over a
// chief's head ends up below the minimap, below the hero's own bar or outside the picture. Looks in boss-bar.css. No floor names here.

export const FIGHT_CLASSES = {field:'field-fight',chief:'chief-fight'};
const clamp01 = v => Math.min(1,Math.max(0,v));

// Pure views, tested in node. A chief with several bars shows the one being emptied and how many are left.
export function barView({now, max, bars = 1}) {
  const share = max > 0 ? clamp01(now/max) : 0;
  if (bars < 2) return {share,left:share > 0 ? 1 : 0};
  const left = Math.max(0,Math.ceil(share*bars-1e-9));
  return {share:left ? share*bars-(left-1) : 0,left};
}

/**
 * parent: where the bar goes, document.body by default. ids: ids for {bar, name, count, parts, note}, if the floor or its tests need them.
 * render(view) every frame, null hides it. view:
 *   name        with the level if wanted, 'Lv.45 …'
 *   share       0 to 1 of the bar
 *   marks       shares of the bar at which he changes, each a notch: [.6, .25]
 *   count       a short text at the right, '×7'
 *   parts       [{id, text, color, off}] what else can be broken, between name and count
 *   note        one line below: what just happened or what to do
 *   weak        it can be struck hard now
 */
export function createBossBar({document:doc = globalThis.document, parent = doc.body, ids = {}} = {}) {
  const make = (name, tag = 'div') => { const node = doc.createElement(tag); node.className = 'sh-boss-'+name; if (ids[name]) node.id = ids[name]; return node; };
  const root = doc.createElement('div'), name = make('name','b'), parts = make('parts'), count = make('count','span'), line = make('line'), note = make('note'), fill = doc.createElement('i');
  root.className = 'sh-boss';
  if (ids.bar) root.id = ids.bar;
  root.setAttribute('role','group');
  line.append(fill);
  root.append(name,parts,count,line,note);
  parent.append(root);
  const text = (node, value = '') => { value = String(value ?? ''); if (node.textContent !== value) node.textContent = value; };
  let drawn = '', notched = '';
  function notches(list) {
    const key = list.join();
    if (key === notched) return;
    notched = key;
    line.replaceChildren(fill,...list.map(at => { const node = doc.createElement('em'); node.style.setProperty('--at',at); return node; }));
  }
  function chips(list) {
    const key = JSON.stringify(list);
    if (key === drawn) return;
    drawn = key;
    parts.replaceChildren(...list.map(({id, text:says, color, off}) => {
      const node = doc.createElement('span');
      if (id) node.dataset.part = id;
      node.textContent = says;
      if (color) node.style.borderColor = color;
      node.classList.toggle('broken',Boolean(off));
      return node;
    }));
  }
  return {
    node:root,
    get shown() { return root.classList.contains('on'); },
    render(view) {
      root.classList.toggle('on',Boolean(view));
      if (!view) return;
      text(name,view.name);
      text(count,view.count);
      chips(view.parts ?? []);
      notches(view.marks ?? []);
      text(note,view.note);
      root.classList.toggle('weak',Boolean(view.weak));
      const share = clamp01(view.share ?? 0).toFixed(4);
      if (fill.dataset.share !== share) { fill.dataset.share = share; fill.style.setProperty('--left',share); }
    },
    dispose() { root.remove(); }
  };
}

/**
 * What steps aside while he fights, on touch screens and narrow windows only.
 * fold: {field: [selectors], chief: [selectors]}. `field` goes in every fight, `chief` only while a chief is fought.
 * set('field' | 'chief' | null) every frame. The interface is back the moment it says null.
 * With <html data-hud="shared"> the touch HUD owns the screen and nothing is folded.
 * It works through one style sheet, so nodes built anew during the fight stay folded too.
 */
export function createFightFold({document:doc = globalThis.document, fold = {}} = {}) {
  const root = doc.documentElement, sheet = doc.createElement('style');
  const rule = (kind, list = []) => list.length ? `.${FIGHT_CLASSES[kind]}:not([data-hud=shared]) :is(${list.join(',')}){display:none!important}\n` : '';
  sheet.textContent = `@media(pointer:coarse),(max-width:640px){\n${rule('field',fold.field)}${rule('chief',[...fold.field ?? [],...fold.chief ?? []])}}`;
  doc.head.append(sheet);
  let now = null;
  return {
    get now() { return now; },
    set(kind = null) {
      if (kind === now) return;
      if (kind && !FIGHT_CLASSES[kind]) throw Error('createFightFold: '+kind);
      now = kind;
      for (const [id,name] of Object.entries(FIGHT_CLASSES)) root.classList.toggle(name,id === kind);
    },
    dispose() { this.set(null); sheet.remove(); }
  };
}
