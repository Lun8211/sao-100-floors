// s06-save.js — S06 共用存檔接入（最小）：舊鍵一次遷移進 floor007_world，舊鍵保留不刪。
// 對照 docs/shared/aincrad-save/MIGRATION.md 第 7 層；lang/ui 留本地。
import { migrateBagData } from './bag.js';
export const S06_OLD_KEYS = {
  bag: 'f007_bag_v1', life: 'f007_life_v1', discovery: 'f007_discovery_v1',
  explore: 'f007_explore_v1', casino: 'floor007-casino-v1',
};
const parse = (raw) => { try { return JSON.parse(raw); } catch { return raw; } };
export function readOldKeys(storage) {
  const out = {};
  for (const [k, key] of Object.entries(S06_OLD_KEYS)) {
    const raw = storage?.getItem?.(key);
    if (raw != null) out[k] = parse(raw);
  }
  return out;
}
export async function initS06Save({ storage, openSaveFn } = {}) {
  const open = openSaveFn ?? (await import('../../shared/aincrad-save/save.js')).openSave;
  const save = open({ floor: 7, onReplaced: () => location.reload() });
  const loaded = await save.load();
  if (loaded.status !== 'ok' && loaded.status !== 'empty') return { save, status: loaded.status };
  let old;
  try { old = readOldKeys(storage ?? localStorage); }
  catch { return { save, status: 'old-unreadable' }; }
  await save.patch((w) => {
    if (Object.keys(old).length) w.once('f007-old-keys-v1', () => {
      const now = w.world() ?? {};
      const next = { ...now };
      for (const k of ['life', 'discovery', 'explore']) if (old[k] != null && next[k] == null) next[k] = old[k];
      if (old.casino != null && next.casino == null) {
        const { owned, claimed, unlocked, balance } = old.casino ?? {};
        next.casino = { owned, claimed, unlocked, balance };
      }
      if (old.bag != null && next.bag_legacy == null) next.bag_legacy = old.bag;
      w.setWorld(next);
      if (migrateBagData(old.bag).la_wyrm_reverse_scale > 0) w.clearBoss();
    });
    w.enterFloor({ scene: 'volupta', safePoint: 'spawn' });
  });
  return { save, status: loaded.status, migrated: Object.keys(old) };
}
