import { keys } from './store.js';
import { items as known } from './drops-data.js';

// The shared backpack is proposed in issue #386, whose four sections these are. Until it lands this floor keeps its own under floor-024:bag.
export const sections = ['equipment','consumable','material','key'];

// Empty and not to be written to.
export function createEmptyBag() {
  return {
    items:() => [],
    count:() => 0,
    add:() => false,
    remove:() => false,
    hasKeyItem:() => false,
    subscribe:() => () => {}
  };
}

export const stack = 99, slots = 40; // pieces to a stack, kinds to a section

// The local backpack. dd returns false when it is full or the piece is unknown, and the piece is then left where it is.
export function createLocalBag({store} = {}) {
  let list = [], warning = '', listeners = [];
  try {
    const data = JSON.parse(store?.getItem(keys.bag) ?? 'null');
    if (data !== null) {
      if (data?.version !== 1 || !Array.isArray(data.items)) throw Error();
      list = data.items.filter(i => i && typeof i.id === 'string' && sections.includes(i.section) && Number.isInteger(i.count) && i.count > 0)
        .map(i => ({id:i.id,section:i.section,count:Math.min(stack,i.count)}));
    }
  } catch { warning = '背包紀錄無法讀取，背包暫時是空的'; }
  const label = ({id,section,count}) => ({id,section,count,name:known[id]?.[0] ?? id});
  function changed() {
    try { store?.setItem(keys.bag,JSON.stringify({version:1,items:list})); }
    catch { warning = '本次背包紀錄未保存'; }
    listeners.forEach(run => run());
  }
  return {
    get warning() { return warning; },
    items:section => list.filter(i => !section || i.section === section).map(label),
    count:id => list.find(i => i.id === id)?.count ?? 0,
    adopt(items) { list = items.map(item => ({ ...item })); listeners.forEach(run => run()); },
    // The shared form is add({item_id, qty}); add(id, count) works too.
    add(id, count = 1) {
      if (id && typeof id === 'object') ({item_id:id,qty:count = 1} = id);
      const section = known[id]?.[1];
      if (!section || !Number.isInteger(count) || count < 1) return false;
      const held = list.find(i => i.id === id);
      if (held ? held.count+count > stack : list.filter(i => i.section === section).length >= slots) return false;
      if (held) held.count += count;
      else list.push({id,section,count});
      changed();
      return true;
    },
    remove(id, count = 1) {
      const held = list.find(i => i.id === id);
      if (!held || held.count < count) return false;
      held.count -= count;
      if (!held.count) list = list.filter(i => i !== held);
      changed();
      return true;
    },
    hasKeyItem:id => list.some(i => i.section === 'key' && i.id === id),
    subscribe(run) { listeners.push(run); return () => { listeners = listeners.filter(r => r !== run); }; }
  };
}
