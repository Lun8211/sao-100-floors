// ai_assisted: true · human_reviewed: false
import { createFieldRewards } from '../../shared/field-rewards/rewards.mjs';
import { items, table } from './drops-data.js';
import { foes, revival } from './foe-data.js';
import { expToNext, killExp, top } from './growth-data.js';
import { keys } from './store.js';
import { slots, stack } from './bag.js';

// 可由各物種覆寫經驗、Col、重生與掉落。既有的普通、稀有、尾刀規則沿用原資料。
export const overrides = {
  // crab: { col: 10, drops: [{ itemId: 'item-f024-...', category: 'equipment',
  //   name: '裝備名稱', chance: .02, min: 1, max: 1, durability: 100 }] },
};

const fromBag = (row, rare) => {
  const [localId, chance] = row;
  return { itemId: `item-f024-${localId}`, localId, name: items[localId][0], category: 'material',
    min: 1, max: 1, rare, chance };
};
export const fieldTable = Object.fromEntries(Object.entries(table).map(([kind, row]) => [kind, {
  exp: player => killExp(player, { kind, level: foes[kind].level }),
  col: 0, respawnMs: Math.round(revival.after * 1000 / 60),
  drops: [...row.common.map(item => fromBag(item, false)), fromBag(row.rare, true), fromBag(row.last, true)],
  ...overrides[kind],
}]));

const parse = (value, fallback) => value ? JSON.parse(value) : fallback;

export function connectFieldLoot(store, growth, vitals, bag, options = {}) {
  if (!store.patchShared) return null;

  function project(w, receipt) {
    const world = w.world() ?? {};
    const kv = { ...world.kv };
    if (receipt.growth) {
      const g = receipt.growth;
      const before = parse(kv[keys.growth], { level: growth.level, str: growth.str, agi: growth.agi });
      const steps = Math.max(0, g.level - before.level);
      kv[keys.growth] = JSON.stringify({ version: 1, level: Math.min(top, g.level), exp: g.exp,
        str: before.str + steps, agi: before.agi + steps });
    }
    const item = receipt.items[0];
    if (receipt.status === 'collected' && item.category === 'material' && item.localId) {
      const localId = item.localId;
      const previous = parse(kv[keys.bag], { version: 1, items: [] });
      const row = previous.items.find(entry => entry.id === localId);
      if (row) {
        if (row.count + item.qty > stack) throw Error('bag-full');
        row.count += item.qty;
      } else {
        if (previous.items.filter(entry => entry.section === item.category).length >= slots) throw Error('bag-full');
        previous.items.push({ id: localId, section: item.category, count: item.qty });
      }
      kv[keys.bag] = JSON.stringify(previous);
    }
    w.setWorld({ ...world, kv });
  }

  const service = createFieldRewards({
    floor: 24, tables: fieldTable, patch: store.patchShared, read: store.readShared, need: expToNext, cap: top,
    pickup: true, lootMs: 180_000, shareGrowth: false, shareItems: false, project,
    readGrowth(w) {
      return parse(w.world()?.kv?.[keys.growth], null) ?? { level: growth.level, exp: growth.exp };
    },
    ...options,
  });

  function update(receipt) {
    if (receipt.status === 'paid') {
      const old = growth.level;
      const saved = parse(store.getItem(keys.growth), null);
      if (saved) growth.adopt(saved);
      if (growth.level > old) vitals.grow(growth.hp);
    } else if (receipt.status === 'collected') {
      bag.adopt(parse(store.getItem(keys.bag), { items: [] }).items);
    }
    return receipt;
  }

  return {
    ...service,
    settle: (ticket, where) => service.settle(ticket, where).then(update),
    collect: key => service.collect(key, item => {
      if (item.category !== 'material' || !item.localId) return true;
      const current = bag.count(item.localId);
      return current ? current + item.qty <= stack : bag.items(item.category).length < slots;
    }).then(update),
  };
}
