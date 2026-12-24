/**
 * SAO 100 Floors — Floor 015 Shared Systems Adapter (Pure ES Module)
 * Wraps official shared modules so both the browser engine and Node tests share the exact same logic:
 * - S16 Character stats, SP stamina & durability (../../shared/stats/{stats-core,legacy}.js)
 * - S13 Exploration & fast-travel eligibility (../../shared/exploration/exploration.js)
 * - S15 Quest log & single-claim rewards (../../shared/quest-log/quest-log.js)
 * - S17 Life skills: gathering, crafting & consumable use (../../shared/life-skills/life-skills.js)
 */

import {
  deriveStats, spend, explainAction, staminaTick, applyWear, damageMultFromDurability
} from '../../shared/stats/stats-core.js';
import { fromLegacy, LEGACY_PROFILES } from '../../shared/stats/legacy.js';
import { createExploration } from '../../shared/exploration/exploration.js';
import { defineQuests, createQuestLog } from '../../shared/quest-log/quest-log.js';
import { discQuestDefs } from './disc/story.js';
import { createLifeSkills } from '../../shared/life-skills/life-skills.js';
import { createShop } from '../../shared/shop/shop.js';
import {
  createPuzzle,
  createBullsCows,
  createLightsOut,
  createSequence,
  createTimingBar,
  createLockpick,
  loadPuzzle
} from '../../shared/puzzles/puzzles.js';

export const F15_WEAPON_WEIGHT_KG = Object.freeze({
  hammer: 4.8,
  sword: 1.9,
  rapier: 1.15,
  falchion: 2.35
});

/**
 * Initializes Floor 015 stats/stamina/durability controller using the official
 * `LEGACY_PROFILES.floor015` adapter (0–100% rounded to 0.1%, <25% → ×0.72, min 5%).
 * @param {object} rules Parsed JSON from `docs/shared/stats/stats-rules.json`
 */
export function createFloor15Stats(rules) {
  const L = fromLegacy(rules, LEGACY_PROFILES.floor015);
  const durabilityMax = 100;

  function buildGear({ weaponId = 'hammer', hasBoots = false, hasCoat = false, durabilityPct = 100 } = {}) {
    const wWeight = F15_WEAPON_WEIGHT_KG[weaponId] ?? 1.9;
    const gear = [{
      id: `f015-${weaponId}`,
      slot: 'main_hand',
      weight_kg: wWeight,
      strata_act: 2,
      durability_max: durabilityMax,
      durability: Math.max(0, Math.min(durabilityMax, Number(durabilityPct) || 100))
    }];
    if (hasBoots) {
      gear.push({ id: 'item-f015-hemp-cleat-boots', slot: 'boots', weight_kg: 1.1 });
    }
    if (hasCoat) {
      gear.push({ id: 'item-f015-brine-mist-coat', slot: 'armor', weight_kg: 2.6, modifiers: { hp_max_add: 60 } });
    }
    return gear;
  }

  function derive({ level = 27, weaponId = 'hammer', hasBoots = false, hasCoat = false, durabilityPct = 100, statuses = [] } = {}) {
    const gear = buildGear({ weaponId, hasBoots, hasCoat, durabilityPct });
    return L.derive({ level: Math.max(1, Math.round(level)), gear, statuses });
  }

  function createStamina(derived) {
    return { sp: derived.sp_max, delay: 0, exhausted: false, exhausted_t: 0 };
  }

  function tickStamina(stamina, dt, input, derived) {
    return L.tick(stamina, Math.max(0, dt), input, derived);
  }

  function trySpend(stamina, actionId, derived, ctx) {
    return spend(stamina, actionId, derived, L.rules, ctx);
  }

  function explain(stamina, actionId, derived, ctx) {
    return explainAction(stamina, actionId, derived, L.rules, ctx);
  }

  function wearDurabilityPct(currentPct, pctLoss) {
    const item = L.percentToItem(currentPct, durabilityMax);
    const next = L.wearPercent(item, pctLoss, 'weapon_hit', { mode: 'explore' });
    return L.itemToPercent(next);
  }

  function durabilityDamageMult(currentPct) {
    const item = L.percentToItem(currentPct, durabilityMax);
    return damageMultFromDurability(item, L.rules);
  }

  return {
    rules: L.rules,
    legacy: L,
    deriveStats,
    staminaTick,
    applyWear,
    derive,
    createStamina,
    tickStamina,
    trySpend,
    explain,
    wearDurabilityPct,
    durabilityDamageMult
  };
}

/* ============================================================================
 * S13 — EXPLORATION RECORD & FAST-TRAVEL ELIGIBILITY
 * ============================================================================ */
export const FLOOR15_HUB_ZONE = 'floor-015-brinehold';
export const FLOOR15_ZONE_MAP = Object.freeze({
  brinehold: 'floor-015-brinehold',
  saltledge: 'floor-015-cliffline-walk',
  cliffline: 'floor-015-cliffline-walk',
  anchorpost: 'floor-015-sunken-sluice',
  crustflat: 'floor-015-crustflat',
  rivet_hollow: 'floor-015-crustflat',
  quench_vault: 'floor-015-crustflat',
  fen: 'floor-015-brine-mist-fen',
  labyrinth: 'floor-015-sunken-sluice',
  west_bazaar: 'floor-015-brinehold',
  nw_hamlet: 'floor-015-brinehold',
  nw_ruins: 'floor-015-sunken-sluice',
  reef_cove: 'floor-015-brine-mist-fen',
  windmill_town: 'floor-015-cliffline-walk',
  ne_camp: 'floor-015-cliffline-walk',
  se_village: 'floor-015-cliffline-walk',
  se_lighthouse: 'floor-015-cliffline-walk',
  south_atolls: 'floor-015-crustflat'
});

export function toFloor15SubZone(localZoneId) {
  return FLOOR15_ZONE_MAP[localZoneId] || FLOOR15_HUB_ZONE;
}

export function createFloor15Exploration({ storage = undefined, readOnly = false } = {}) {
  const exp = createExploration({ storage, readOnly });
  exp.enterFloor(15, FLOOR15_HUB_ZONE);
  return {
    raw: exp,
    visitLocal(localZoneId) {
      return exp.visit(15, toFloor15SubZone(localZoneId));
    },
    walkRoute(fromLocal, toLocal) {
      const a = toFloor15SubZone(fromLocal);
      const b = toFloor15SubZone(toLocal);
      if (a === b) return false;
      const route = a < b ? `${a}--${b}` : `${b}--${a}`;
      return exp.walk(15, route);
    },
    chartFjord() {
      exp.chart(15, ['floor-015-crustflat', 'floor-015-cliffline-walk', 'floor-015-brine-mist-fen']);
      return exp.flush();
    },
    levelForLocal(localZoneId) {
      return exp.level(15, toFloor15SubZone(localZoneId));
    },
    canTravelToLocal(localZoneId) {
      return exp.canTravel(15, toFloor15SubZone(localZoneId));
    },
    known() {
      return exp.known(15);
    }
  };
}

/* ============================================================================
 * S15 — QUEST LOG & CROSS-TAB SAFE SINGLE-CLAIM REWARDS
 * ============================================================================ */
export const FLOOR15_QUEST_DEFS = defineQuests([
  {
    floor: 15,
    id: 'salt_convoy',
    title: '潮間帶鹽隊護航',
    steps: [{ id: 'accept' }, { id: 'resolve-route' }, { id: 'report' }],
    reward: { id: 'reward_f015_salt_convoy', col: 1800 }
  },
  {
    floor: 15,
    id: 'bell_listener',
    title: '盲眼測潮人與青銅共鳴管',
    steps: [{ id: 'accept' }, { id: 'plant-pipes' }, { id: 'report' }],
    reward: { id: 'item-f015-tide-gauge-dial', col: 1200 }
  },
  {
    floor: 15,
    id: 'quench_seal',
    title: '退潮底谷的鍛造鐵印',
    steps: [{ id: 'accept' }, { id: 'rub-stele' }, { id: 'report' }],
    reward: { id: 'reward_f015_quench_seal', col: 1200 }
  },
  {
    floor: 15,
    id: 'before_the_bell',
    title: '鐘響之前・沉潮海閘',
    steps: [{ id: 'accept' }, { id: 'unlock-winches' }, { id: 'clear-boss', needs: ['flag_f015_boss_cleared'] }],
    reward: { id: 'item-f015-tide-cleaver-falchion', col: 3000 }
  },
  {
    floor: 15,
    id: 'tide_niche_keeper',
    title: '避潮石龕巡查員（洛緹）',
    steps: [{ id: 'accept' }, { id: 'inspect-niches' }, { id: 'report' }],
    reward: { id: 'item-f015-hemp-cleat-boots', col: 1400 }
  },
  {
    floor: 15,
    id: 'bazaar_delivery',
    title: '西崖市集的急件鹽箱',
    steps: [{ id: 'accept' }, { id: 'deliver-east' }, { id: 'report' }],
    reward: { id: 'reward_f015_bazaar_delivery', col: 650 }
  },
  {
    floor: 15,
    id: 'windmill_sync',
    title: '風車鹽田的轉速校準',
    steps: [{ id: 'accept' }, { id: 'calibrate-windmills' }, { id: 'report' }],
    reward: { id: 'reward_f015_windmill_sync', col: 800 }
  },
  {
    floor: 15,
    id: 'ruin_valves',
    title: '北西古閘的洩壓機關',
    steps: [{ id: 'accept' }, { id: 'solve-valves' }, { id: 'report' }],
    reward: { id: 'reward_f015_ruin_valves', col: 1100 }
  },
  {
    floor: 15,
    id: 'smuggler_vault',
    title: '南西暗礁的走私鹽庫',
    steps: [{ id: 'accept' }, { id: 'crack-vault' }, { id: 'report' }],
    reward: { id: 'reward_f015_smuggler_vault', col: 950 }
  },
  {
    floor: 15,
    id: 'twin_beacon',
    title: '雙岬燈塔的潮鐘和聲',
    steps: [{ id: 'accept' }, { id: 'ring-beacon' }, { id: 'report' }],
    reward: { id: 'reward_f015_twin_beacon', col: 1200 }
  },
  ...discQuestDefs()
]);

export function createFloor15QuestLog({ flags = () => undefined, storage = undefined, memoryOnly = false, readOnly = false } = {}) {
  return createQuestLog({
    quests: FLOOR15_QUEST_DEFS,
    flags,
    storage,
    memoryOnly,
    readOnly
  });
}

/* ============================================================================
 * S17 — LIFE SKILLS (ORE GATHERING, BRINE CRAFTING & CONSUMABLE USE)
 * ============================================================================ */
export function createFloor15LifeSkills({
  onEffect = () => {},
  now = () => Date.now(),
  hour = () => 12
} = {}) {
  return createLifeSkills({
    now,
    hour,
    nodes: [
      // The S24 minigame is the work itself, so no extra waiting time
      { id: 'ore_0', item: 'weathered_steel_ore', respawnMs: 30000, durationMs: 0, xp: 10 },
      { id: 'ore_1', item: 'weathered_steel_ore', respawnMs: 30000, durationMs: 0, xp: 10 },
      { id: 'ore_2', item: 'weathered_steel_ore', respawnMs: 30000, durationMs: 0, xp: 10 },
      { id: 'fish_herring', item: 'fjord_fish', respawnMs: 0, durationMs: 0, xp: 8 }
    ],
    recipes: [
      {
        id: 'smoke_fillet',
        kind: 'cook',
        inputs: { fjord_fish: 1 },
        output: { item: 'item-f015-smoked-fjord-fillet', amount: 1 },
        xp: 10
      },
      {
        id: 'craft_anti_rust_oil',
        kind: 'brew',
        inputs: { salt_shell_shard: 1, weathered_steel_ore: 1 },
        output: { item: 'item-f015-salt-bath-oil', amount: 1 },
        xp: 12
      },
      {
        id: 'craft_hemp_cleat_boots',
        kind: 'forge',
        inputs: { weathered_steel_ore: 2, osprey_tendon: 1 },
        output: { item: 'item-f015-hemp-cleat-boots', amount: 1 },
        xp: 20
      }
    ],
    effects: {
      'item-f015-smoked-fjord-fillet': { hpAdd: 380, filletBuffMin: 45 },
      'item-f015-salt-bath-oil': { oilBuff: true, durabilityAdd: 15 }
    },
    onEffect
  });
}

/* ============================================================================
 * S19 — SHARED SHOP CORE (4 Themed Merchants across the Circular Disc)
 * ============================================================================ */
export const F15_BASE_PRICES = Object.freeze({
  'item-f015-smoked-fjord-fillet': 180,
  'item-f015-salt-bath-oil': 320,
  'item-f015-hemp-cleat-boots': 1450,
  'item-f015-brine-mist-coat': 4800,
  'item-f015-tide-gauge-dial': 2400,
  salted_crab_bait: 90,
  weathered_steel_ore: 160,
  salt_shell_shard: 110,
  fen_leather: 130,
  osprey_tendon: 150,
  sluice_gear_core: 360,
  fjord_fish: 64
});

export function createFloor15Shops({
  state,
  persist = () => true,
  now = () => Date.now()
} = {}) {
  const isMaterial = (id) => ['salted_crab_bait', 'weathered_steel_ore', 'salt_shell_shard', 'fen_leather', 'osprey_tendon', 'sluice_gear_core', 'fjord_fish'].includes(id);

  const wallet = {
    col: () => Math.max(0, Math.floor(Number(state.col) || 0)),
    add: (n) => {
      state.col = Math.max(0, Math.floor(Number(state.col) || 0) + Math.floor(n));
    }
  };
  const inventory = {
    count: (id) => isMaterial(id)
      ? Math.max(0, Math.floor(Number(state.materials?.[id]) || 0))
      : Math.max(0, Math.floor(Number(state.items?.[id]) || 0)),
    add: (id, n = 1) => {
      const bucket = isMaterial(id) ? state.materials : state.items;
      bucket[id] = Math.max(0, Math.floor(Number(bucket[id]) || 0) + Math.floor(n));
      if (id === 'item-f015-hemp-cleat-boots') state.hasBoots = true;
      if (id === 'item-f015-brine-mist-coat') state.hasCoat = true;
      if (id === 'item-f015-tide-gauge-dial') state.hasDial = true;
      return true;
    },
    remove: (id, n = 1) => {
      const bucket = isMaterial(id) ? state.materials : state.items;
      const cur = Math.max(0, Math.floor(Number(bucket[id]) || 0));
      if (cur < n) return false;
      bucket[id] = cur - Math.floor(n);
      return true;
    }
  };

  const basePrice = (id) => F15_BASE_PRICES[id];
  const makePersister = (shopId) => (snap) => {
    try {
      state.shops = state.shops || {};
      state.shops[shopId] = snap;
      const r = persist(state);
      return r !== false;
    } catch {
      return false;
    }
  };

  const defs = {
    brinehold_bazaar: {
      id: 'brinehold_bazaar',
      name: '海風市集・費利克斯雜貨攤',
      shelf: {
        'item-f015-smoked-fjord-fillet': { price: 180, stock: 12 },
        'item-f015-salt-bath-oil': { price: 320, stock: 8 },
        salted_crab_bait: { price: 90, stock: 10 },
        'item-f015-tide-gauge-dial': { price: 2400, stock: 1 }
      },
      sellRatio: 0.5,
      buyBackBudget: 4000,
      restock: { mode: 'daily' }
    },
    saltledge_market: {
      id: 'saltledge_market',
      name: '東岸鹽市・托比亞斯商盟倉',
      shelf: {
        'item-f015-smoked-fjord-fillet': { price: 165, stock: 16 },
        'item-f015-salt-bath-oil': { price: 300, stock: 10 },
        'item-f015-hemp-cleat-boots': { price: 1450, stock: 2 },
        'item-f015-brine-mist-coat': { price: 4800, stock: 1 }
      },
      sellRatio: 0.5,
      buyBackBudget: 5000,
      restock: { mode: 'daily' }
    },
    smithy_exchange: {
      id: 'smithy_exchange',
      name: '鹽崖鍛造街・防鏽補給鋪',
      shelf: {
        'item-f015-salt-bath-oil': { price: 290, stock: 14 },
        'item-f015-hemp-cleat-boots': { price: 1400, stock: 2 },
        weathered_steel_ore: { price: 240, stock: 6 }
      },
      sellRatio: 0.55,
      buyBackBudget: 6000,
      restock: { mode: 'daily' }
    },
    wharf_fishmonger: {
      id: 'wharf_fishmonger',
      name: '礁灣漁村碼頭・鮮鹽魚排攤',
      shelf: {
        'item-f015-smoked-fjord-fillet': { price: 150, stock: 20 },
        salted_crab_bait: { price: 75, stock: 14 },
        fjord_fish: { price: 120, stock: 4 }
      },
      sellRatio: 0.5,
      buyBackBudget: 2500,
      restock: { mode: 'daily' }
    }
  };

  const shops = {};
  for (const [id, d] of Object.entries(defs)) {
    const s = createShop({
      id: d.id,
      shelf: d.shelf,
      restock: d.restock,
      sellRatio: d.sellRatio,
      basePrice,
      buyBackBudget: d.buyBackBudget,
      now,
      wallet,
      inventory,
      persist: makePersister(id)
    });
    if (state.shops?.[id]) {
      try { s.load(state.shops[id]); } catch {}
    }
    s.meta = { id: d.id, name: d.name, shelfIds: Object.keys(d.shelf) };
    shops[id] = s;
  }
  return shops;
}

/* ============================================================================
 * SHARED PUZZLES WRAPPER (Timing-Bar, Lights-Out, Lockpick, Sequence)
 * ============================================================================ */
export { createPuzzle, createBullsCows, createLightsOut, createSequence, createTimingBar, createLockpick, loadPuzzle };

export function createFloor15Puzzle(kind, { now = () => Date.now(), rng = Math.random } = {}) {
  switch (kind) {
    case 'windmill_sync':
      return createTimingBar({ speed: 0.85, zone: 0.22, target: 0.5, attempts: 3, hintAfter: 1, skipAfter: 2, skipCost: 120, now });
    case 'ruin_valves':
      return createLightsOut({ size: 3, presses: 3, maxMoves: 14, hintAfter: 2, skipAfter: 4, skipCost: 150, rng });
    case 'smuggler_vault':
      return createBullsCows({ length: 3, unique: true, maxTries: 9, hintAfter: 3, skipAfter: 5, skipCost: 150, rng });
    case 'twin_beacon':
      return createSequence({ length: 4, symbols: ['鐘', '潮', '風', '礁'], maxFails: 4, hintAfter: 1, skipAfter: 2, skipCost: 150, rng });
    default:
      return createLightsOut({ size: 3, presses: 2, maxMoves: 12, rng });
  }
}
