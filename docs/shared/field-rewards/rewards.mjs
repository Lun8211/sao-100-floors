// ai_assisted: true · human_reviewed: false
// One S06 transaction holds the balance, loot and life number. Only the latest
// life for each spawn is kept. Uncollected drops expire independently.
const validId = value => typeof value === 'string' && /^[a-z0-9][a-z0-9_.-]{0,95}$/.test(value);
const whole = (n, min = 0) => Number.isSafeInteger(n) && n >= min;
const pos = p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);
const field = (world) => world?.fieldRewards ?? { version: 1, spawns: {}, drops: {} };
const validTables = tables => {
  for (const [key, row] of Object.entries(tables)) {
    if (!validId(key) || !(whole(row.exp) || typeof row.exp === 'function') || !whole(row.col ?? 0)
      || !whole(row.respawnMs, 1) || !Array.isArray(row.drops)) throw new TypeError(`Invalid field reward: ${key}`);
    for (const item of row.drops) {
      if (!validId(item.itemId) || !['material', 'equipment'].includes(item.category)
        || !Number.isFinite(item.chance) || item.chance < 0 || item.chance > 1
        || !whole(item.min, 1) || !whole(item.max, item.min) || item.max > 99
        || !item.name || (item.category === 'equipment' && !whole(item.durability, 1))) {
        throw new TypeError(`Invalid field drop: ${key}/${item.itemId}`);
      }
    }
  }
};

export function advanceFieldGrowth(player, earned, need, cap = 150) {
  if (!whole(earned) || !whole(player.level, 1) || !whole(player.exp)) throw new RangeError('EXP');
  let { level, exp } = player;
  const fromLevel = level;
  if (level >= cap) return { level, exp, need: 0, fromLevel, earned: 0 };
  exp += earned;
  if (!whole(exp)) throw new RangeError('EXP limit');
  while (level < cap) {
    const next = need(level);
    if (!whole(next, 1)) throw new RangeError('EXP threshold');
    if (exp < next) return { level, exp, need: next, fromLevel, earned };
    exp -= next;
    level++;
  }
  return { level, exp: 0, need: 0, fromLevel, earned };
}

function give(w, item) {
  const extra = { category: item.category, name_zh: item.name, ...(item.en ? { name_en: item.en } : {}) };
  if (item.category === 'material') {
    w.addItem(item.itemId, item.qty, extra);
  } else {
    for (let i = 0; i < item.qty; i++) w.addItem(item.itemId, 1, {
      ...extra, durability: item.durability, durability_max: item.durability,
    });
  }
}

export function createFieldRewards({
  floor, tables, patch, read, need, cap = 150, growHp, beforeGrant, project,
  shareGrowth = true, shareItems = true, readGrowth,
  now = Date.now, random = Math.random, pickup = false, lootMs = 90_000,
}) {
  validTables(tables);
  if (!whole(floor, 1) || floor > 100 || !whole(cap, 1) || cap > 150 || !whole(lootMs, 1)) throw new RangeError('Field rewards options');
  if (!shareGrowth && typeof readGrowth !== 'function') throw new TypeError('Field rewards needs readGrowth when shareGrowth is false');
  const worldKey = `floor${String(floor).padStart(3, '0')}_world`;
  const current = () => field(read()?.[worldKey]);
  const rolls = new WeakMap();

  function life(spawnId, kind) {
    if (!validId(spawnId) || !Object.hasOwn(tables, kind)) return null;
    const { spawns } = current();
    const record = Object.hasOwn(spawns, spawnId) ? spawns[spawnId] : null;
    return { spawnId, kind, number: (record?.number ?? 0) + 1, wait: Math.max(0, (record?.readyAt ?? 0) - now()) };
  }

  async function settle(ticket, position) {
    if (!ticket || !validId(ticket.spawnId) || !whole(ticket.number, 1) || !Object.hasOwn(tables, ticket.kind)
      || (pickup && !pos(position))) return { ok: false, status: 'invalid' };
    const row = tables[ticket.kind];
    // Keep this roll for the caller's retry of this life, and never roll inside a replayed S06 callback.
    if (!rolls.has(ticket)) rolls.set(ticket, row.drops.filter(item => random() < item.chance).map(item => ({
      ...item, qty: item.min + Math.floor(random() * (item.max - item.min + 1)),
    })));
    const items = rolls.get(ticket);
    const result = await patch(w => {
      const state = field(w.world());
      const last = Object.hasOwn(state.spawns, ticket.spawnId) ? state.spawns[ticket.spawnId] : null;
      const at = now();
      if (ticket.number <= (last?.number ?? 0)) return { status: 'duplicate' };
      if (ticket.number !== (last?.number ?? 0) + 1 || (last && at < last.readyAt)) return { status: 'cooldown' };
      beforeGrant?.(w);
      const player = shareGrowth ? w.get().player : readGrowth(w);
      if (!player) throw new RangeError('Growth state missing');
      const granted = typeof row.exp === 'function' ? row.exp(player.level) : row.exp;
      const growth = advanceFieldGrowth(player, granted, need, cap);
      if (!w.addCol(row.col ?? 0)) throw new RangeError('Reward balance');
      if (shareGrowth) {
        if (!w.addExp(growth.exp - player.exp)) throw new RangeError('Reward balance');
        if (growth.level > player.level) {
          w.raiseLevel(growth.level);
          growHp?.(w, player, growth);
        }
      }
      const drops = {};
      for (const [key, drop] of Object.entries(state.drops)) if (drop.expires > at) drops[key] = drop;
      const ground = [];
      if (pickup) {
        for (const [i, item] of items.entries()) {
          const key = `${ticket.spawnId}:${ticket.number}:${i}`;
          const [x, y, z] = position;
          const angle = i * 2 * Math.PI / items.length;
          const offset = items.length > 1 ? .7 : 0;
          const drop = { key, item, position: [x + offset * Math.cos(angle), y, z + offset * Math.sin(angle)], expires: at + lootMs };
          drops[key] = drop;
          ground.push(drop);
        }
      } else if (shareItems) for (const item of items) give(w, item);
      const receipt = { status: 'paid', growth, col: row.col ?? 0, items, ground };
      const spawns = { ...state.spawns, [ticket.spawnId]: { number: ticket.number, readyAt: at + row.respawnMs } };
      w.setWorld({ ...w.world(), fieldRewards: { version: 1, spawns, drops } });
      project?.(w, receipt);
      return receipt;
    });
    return result.ok ? { ok: true, doc: result.doc, persistent: result.persistent, ...result.value } : result;
  }

  async function collect(key, allow) {
    const result = await patch(w => {
      const state = field(w.world());
      const drop = Object.hasOwn(state.drops, key) ? state.drops[key] : null;
      if (!drop || drop.expires <= now()) return { status: 'missing' };
      if (allow && !allow(drop.item)) return { status: 'full' };
      if (shareItems) give(w, drop.item);
      const drops = { ...state.drops };
      delete drops[key];
      w.setWorld({ ...w.world(), fieldRewards: { ...state, drops } });
      const receipt = { status: 'collected', items: [drop.item] };
      project?.(w, receipt);
      return receipt;
    });
    return result.ok ? { ok: true, doc: result.doc, persistent: result.persistent, ...result.value } : result;
  }

  return { life, settle, collect, ground: () => Object.values(current().drops).filter(drop => drop.expires > now()) };
}
