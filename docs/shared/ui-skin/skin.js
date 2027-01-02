// ai_assisted: true · human_reviewed: false
// Two looks for the shared interface (S54): "white" floating bars and "holo" projection. One call puts them over the
// shared menu (S02), status layer (S36) and touch HUD (S08), whose code stays as it is. Each floor has its own switch
// and its own colour: a pick made on one floor changes no other.

export const SKINS = [
  { id: 'white', name: ['白色浮列', 'White bars'] },
  { id: 'holo', name: ['全息投影', 'Hologram'] }
];
export const KEY = 'aincrad-ui.skin.v1'; // and the floor after it, see skinKey()
export const DEFAULT_ACCENT = '#f7a51c';

export const isSkin = (id) => SKINS.some((s) => s.id === id);

/** Dark or white lettering, whichever reads better on this colour (#rgb or #rrggbb). */
export function inkOn(hex) {
  const m = /^#?([\da-f]{3}|[\da-f]{6})$/i.exec(String(hex).trim());
  if (!m) return '#1d1503';
  const full = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(full.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? '#1d1503' : '#ffffff';
}

/** Where a floor keeps the player's pick: 15, '15' and '015' are the same floor. */
export const skinKey = (floor) => `${KEY}.${/^\d+$/.test(String(floor)) ? String(floor).padStart(3, '0') : floor}`;
/** The floor in the address: /floor-080/, or ?floor=80 as the tower's main page (S40) writes it. */
const floorOf = ({ pathname = '', search = '' } = {}) => /\/floor-(\d{3})(?:\/|$)/.exec(pathname)?.[1] ?? /[?&]floor=(\d{1,3})(?:&|$)/.exec(search)?.[1] ?? 'page';

/** Which skin to open with: the address bar (?skin=holo), then what the player chose, then the floor's own default. */
export function firstSkin({ search = '', saved = null, fallback = 'white', skins } = {}) {
  const asked = new URLSearchParams(search).get('skin'), open = offered(skins);
  return [asked, saved, fallback].find((id) => open.some((s) => s.id === id)) ?? open[0].id;
}
/** The looks a floor lets the player have: all of them, or those it names. */
const offered = (ids) => { const some = SKINS.filter((s) => ids?.includes(s.id)); return some.length ? some : SKINS; };

const read = (store, key) => { try { return store?.getItem(key) ?? null; } catch { return null; } };
const write = (store, key, id) => { try { store?.setItem(key, id); return true; } catch { return false; } };
const page = () => { try { return globalThis.localStorage; } catch { return null; } };

/**
 * @param {object} [config]
 * @param {string|{white?:string,holo?:string}} [config.accent]  the floor's colour, or one for each skin
 * @param {string|number} [config.floor]    whose pick this is; read from the address (/floor-015/ or ?floor=15) when left out
 * @param {'white'|'holo'} [config.fallback]  used until the player has chosen
 * @param {string[]} [config.skins]          the looks this floor offers, for example ['white'] until its pages are ready for holo; default both
 * @param {'sheet'|'open'} [config.panel]     'sheet' lays menu pages on one panel; 'open' for pages made of .us-* cards
 * @param {boolean} [config.lean]             false keeps the holo panes straight, for pages with video, canvas or lists to pull down
 * @param {string} [config.lang]              'zh' or 'en', for the switch
 * @param {Storage|null} [config.storage]     default localStorage; null keeps nothing
 * @param {string} [config.search]            default location.search
 * @param {(id:string)=>void} [config.onChange]
 */
export function createUiSkin({ accent = DEFAULT_ACCENT, fallback = 'white', panel = 'sheet', lean = true, lang = 'zh', skins, floor, onChange, ...env } = {}) {
  const doc = env.document ?? globalThis.document, root = doc.documentElement, view = doc.defaultView;
  const store = env.storage === undefined ? page() : env.storage, key = skinKey(floor ?? floorOf(view?.location));
  const before = { skin: root.dataset.uiSkin, panel: root.dataset.uiPanel, lean: root.dataset.uiLean, style: ['--us-accent', '--us-on-accent'].map((k) => [k, root.style.getPropertyValue(k)]) };
  const added = [], muted = [], has = (name) => looks.some((s) => s.id === name);
  let id = firstSkin({ search: env.search ?? view?.location?.search ?? '', saved: read(store, key), fallback, skins });
  let looks = offered(skins), on = false, disposed = false, lost = false, plain = null; // plain: why holo.css did not come

  const colour = () => (typeof accent === 'string' ? accent : accent?.[id]) || DEFAULT_ACCENT;
  function paint() {
    if (!on) return;
    root.dataset.uiSkin = id;
    root.dataset.uiPanel = panel;
    if (!lean) root.dataset.uiLean = 'off';
    root.style.setProperty('--us-accent', colour());
    root.style.setProperty('--us-on-accent', inkOn(colour()));
    for (const b of doc.querySelectorAll('[data-ui-skin-set]')) b.setAttribute('aria-pressed', String(b.dataset.uiSkinSet === id));
    for (const c of doc.querySelectorAll('.us-choice')) c.style.setProperty('--choice', place());
    const en = lang === 'en', now = looks[place()].name[en ? 1 : 0], tip = en ? `Interface style: ${now}` : `切換介面風格（目前：${now}）`;
    for (const b of doc.querySelectorAll('[data-ui-skin-next]')) { b.title = tip; b.setAttribute('aria-label', tip); }
    for (const l of doc.querySelectorAll('.us-skin-line')) { // a switch already on the page follows setLang()
      l.querySelector('.us-skin-title').textContent = title();
      l.querySelector('.us-choice').setAttribute('aria-label', title());
      for (const b of l.querySelectorAll('[data-ui-skin-set]')) b.textContent = SKINS.find((s) => s.id === b.dataset.uiSkinSet).name[en ? 1 : 0];
    }
  }
  const title = () => (lang === 'en' ? 'Interface style' : '介面風格');
  const place = () => Math.max(0, looks.findIndex((s) => s.id === id));

  // A failed sheet of this site has no rules, or none that can be read; another site's can never be read.
  const empty = (s) => { try { return s.cssRules?.length === 0; } catch { return new URL(s.href ?? '', view.location.href).origin === view.location.origin; } };
  const came = (link) => !!link.sheet && !empty(link.sheet);
  // The page may already carry the two links, which spares its HUD a first moment without looks.
  function sheet(name) {
    const href = new URL(`./${name}`, import.meta.url).href;
    const there = [...doc.querySelectorAll('link[rel~="stylesheet"]')].find((l) => l.href.split('?')[0] === href);
    return new Promise((done, fail) => {
      const gone = () => fail(new Error(`ui-skin: ${name} did not load`));
      // A module script runs after the page's own sheets have come or failed. A failed one has no .sheet, or in Chrome a hollow one.
      if (there) return came(there) ? done() : gone();
      const link = doc.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.onload = () => (came(link) ? done() : gone()); // an empty answer, or one that is no style sheet, also "loads"
      link.onerror = gone;
      added.push(link);
      doc.head.append(link);
    });
  }
  // The shared menu's own sheet steps aside while a skin is on, and is back at once if the skin cannot load.
  function menuSheet(off) {
    if (!off) { for (const l of muted.splice(0)) l.disabled = false; return; }
    for (const l of doc.querySelectorAll('link[rel~="stylesheet"]')) {
      if (/\/aincrad-ui\/menu\.css$/.test(l.href.split('?')[0]) && !l.disabled) { l.disabled = true; muted.push(l); }
    }
  }
  const dropLines = () => { for (const l of doc.querySelectorAll('.us-skin-line')) l.remove(); };
  function undo() {
    on = false;
    menuSheet(false);
    for (const l of added.splice(0)) l.remove();
    dropLines(); // they have no look and nothing to switch now
    for (const [key, was] of [['uiSkin', before.skin], ['uiPanel', before.panel], ['uiLean', before.lean]]) {
      if (was === undefined) delete root.dataset[key]; else root.dataset[key] = was;
    }
    for (const [k, v] of before.style) { if (v) root.style.setProperty(k, v); else root.style.removeProperty(k); }
  }

  const base = sheet('skin.css'); // first, holo.css builds on it
  const holo = has('holo') && sheet('holo.css').catch((e) => { plain = e; });
  const ready = Promise.all([base, holo]).then(() => {
    if (disposed) return false;
    on = true;
    if (plain) { looks = SKINS.filter((s) => s.id === 'white'); id = 'white'; dropLines(); console.warn(`${plain.message}. Only the white look is available.`); }
    menuSheet(true);
    paint();
    return true;
  }).catch((e) => {
    if (!disposed) { lost = true; deaf(); undo(); console.warn(`${e.message}. The page keeps its own look.`); }
    return false;
  });

  function change(next) {
    if (!has(next) || next === id) return false;
    id = next;
    paint();
    onChange?.(id);
    return true;
  }
  /** Changes the look and remembers it. Returns false for the skin already on, or a name there is none for. */
  function use(next) {
    if (disposed || lost || !has(next)) return false;
    write(store, key, next);
    return change(next);
  }
  const next = () => looks.length > 1 && use(looks[(place() + 1) % looks.length].id);

  /** The switch, one line for the settings page: trusted HTML for menu.render(). Its clicks are handled here.
   *  It borrows no .ac-* class: floors and syncSettings() take the first one they find for the shared settings.
   *  Empty when there is one look only (also when holo.css did not load), and once skin.css has failed or the skin is disposed. */
  function control() {
    if (lost || disposed || looks.length < 2) return '';
    const en = lang === 'en';
    return `<div class="us-skin-line"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 3 21 8 12 13 3 8ZM3 12l9 5 9-5M3 16l9 5 9-5"/></svg><span class="us-skin-title">${title()}</span>`
      + `<div class="us-choice" role="group" aria-label="${title()}" style="--choice:${place()}">`
      + looks.map((s) => `<button type="button" data-ui-skin-set="${s.id}" aria-pressed="${s.id === id}">${s.name[en ? 1 : 0]}</button>`).join('')
      + '</div></div>';
  }

  // Any button of the page can take part: data-ui-skin-set="holo" picks one, data-ui-skin-next goes on to the next.
  const press = (e) => {
    const b = e.target.closest?.('[data-ui-skin-set],[data-ui-skin-next]');
    if (b) b.dataset.uiSkinSet ? use(b.dataset.uiSkinSet) : next();
  };
  const elsewhere = (e) => { if (e.key === key && has(e.newValue)) change(e.newValue); }; // the same floor in another tab
  doc.addEventListener('click', press);
  if (store) view?.addEventListener('storage', elsewhere); // one that keeps nothing takes nothing from other tabs either
  function deaf() {
    doc.removeEventListener('click', press);
    view?.removeEventListener('storage', elsewhere);
  }

  return {
    get id() { return id; },
    get on() { return on; },
    ready, use, next, control,
    setLang(l) { lang = l; paint(); },
    dispose() {
      if (disposed) return;
      disposed = true;
      deaf();
      undo();
    }
  };
}
