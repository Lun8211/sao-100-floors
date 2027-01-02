// The exploration record (exploration.js) kept inside a floor's own save, so that it goes along when the player exports, imports or
// starts again. No DOM here. Each find is a name of its own in the save, `<key>/<floor>/<kind>/<id>` = '1', and finds are only ever added.
import { createExploration, VERSION } from './exploration.js';

const UNREAD = '地圖紀錄無法讀取，已保留原資料。本次探索不會儲存';
const NEWER = '地圖紀錄來自較新的版本，已保留原資料。本次探索不會儲存。請重新整理頁面';

/**
 * store: the floor's save, getItem and setItem as in localStorage; with setItems(entries) the old record goes in with one write.
 * key: the name of the record there. floor: its number. hub: the main town, always known.
 * zones, routes: every id of the floor. Only these are read, so a damaged entry, or one of a place this version does not know,
 * hides nothing else and stays where it is.
 * old(): what the floor kept before, {visited, walked, charted} as lists, or null. It is read at every opening and only adds, so a tab with the
 * older code may go on writing it. This module never writes it.
 */
export function exploreInSave({store, key, floor, hub, zones, routes = [], old = () => null}) {
  const known = {visited:zones,walked:routes,charted:zones}, kinds = Object.keys(known), found = {visited:[],walked:[],charted:[]};
  const nameOf = (kind, id) => `${key}/${String(floor).padStart(3,'0')}/${kind}/${id}`;
  createExploration({storage:null}).chart(floor,[hub,...zones,...routes]); // throws for a wrong id: a mistake in the floor's data
  let problem = '', skipped = 0, before = null, mark = null, names = [];
  if (store) {
    try {
      mark = store.getItem(key);
      names = kinds.flatMap(kind => known[kind].map(id => nameOf(kind,id))).filter(name => store.getItem(name) === '1');
    } catch { problem = 'unread'; }
  }
  let version = null;
  try { version = JSON.parse(mark)?.version ?? null; } catch { /* a mark that cannot be read counts as missing */ }
  if (Number.isInteger(version) && version > VERSION) problem = 'newer';
  try { before = old(); } catch { /* it stays as it is, and is read again at the next opening */ }
  for (const kind of kinds) {
    const list = before?.[kind];
    if (list === undefined || list === null) continue;
    if (!Array.isArray(list)) { skipped++; continue; }
    for (const id of list) if (known[kind].includes(id)) found[kind].push(id); else skipped++;
  }
  const usable = store && !problem;
  if (usable) {
    const fresh = kinds.flatMap(kind => found[kind].map(id => nameOf(kind,id))).filter(name => !names.includes(name));
    if (fresh.length) {
      const entries = Object.fromEntries([...(version === VERSION ? [] : [[key,JSON.stringify({version:VERSION})]]),...fresh.map(name => [name,'1'])]);
      try {
        if (store.setItems) store.setItems(entries); else for (const [name, text] of Object.entries(entries)) store.setItem(name,text);
        version = VERSION;
        names = [...new Set([...names,...fresh])];
      } catch { /* no room: they are added below and wait there */ }
    }
  }
  const record = createExploration({key,storage:!usable ? null : {
    get length() { return names.length; },
    key:i => names[i] ?? null,
    getItem:name => name === key ? version === VERSION ? JSON.stringify({version}) : null : names.includes(name) ? '1' : null,
    setItem(name, text) { store.setItem(name,text); if (name === key) version = VERSION; else names.push(name); }
  }});
  const add = {visited:ids => record.visit(floor,ids),walked:ids => record.walk(floor,ids),charted:ids => record.chart(floor,ids)};
  for (const kind of kinds) if (found[kind].length) add[kind](found[kind]);
  const level = id => id === hub ? 'visited' : record.level(floor,id);
  return {
    // 'visited', 'charted' or 'hidden'.
    level,
    walked:route => record.walked(floor,route),
    // Each returns whether something new was found. The main town goes into the record with the first place.
    visit:ids => { const list = [].concat(ids).filter(id => id !== hub); return list.length > 0 && record.visit(floor,[hub,...list]); },
    walk:add.walked,
    chart:add.charted,
    known() { const all = record.known(floor); return {...all,visited:[...new Set([...all.visited,hub])].sort()}; },
    flush:record.flush,
    get unsaved() { return record.unsaved; },
    // Why nothing is written: '', 'unread' or 'newer'; and what to tell the player.
    problem,
    get warning() { return problem ? problem === 'newer' ? NEWER : UNREAD : record.warning; },
    // How many entries of the old record could not be used. They are still in the old record.
    skipped
  };
}
