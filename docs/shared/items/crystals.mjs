import { hasKeyItem } from '../aincrad-save/save.js';
import { explainAction } from '../stats/stats-core.js';
import { resolveItem } from './catalog.mjs';

const BLOCKED_ZONES = new Set(['anti_crystal_zone', 'crystal_disabled']);
const TRANSFER = new Set(['teleport', 'corridor']);
const ITEM_KIND = new Set(['healing', 'antidote', 'teleport', 'corridor', 'recording']);
const rejected = reason => ({ ok: false, reason });
const validQty = qty => Number.isSafeInteger(qty) && qty > 0;
const sameSave = (doc, expected) => (doc?.save_meta?.save_id ?? null) === expected;
const matchesTown = (place, kind) => place?.visited === true && place.unlocked === true
  && (kind === 'teleport' ? place.town === true : place.corridor === true)
  && Number.isInteger(place.floor) && place.floor >= 1 && place.floor <= 100
  && typeof place.scene === 'string' && place.scene.length > 0 && place.scene.length <= 64
  && (place.safePoint == null || typeof place.safePoint === 'string' && place.safePoint.length <= 64);

export function newCrystalOperation(now = Date.now()) {
  const id = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
  return { id: 'n03:' + id, expiresAt: now + 120_000 };
}

// 樓層特規結晶可使用一般消耗品格；舊的四個計數欄保留為明確對應。
function crystalIds(item, catalog) {
  return [item.item_id, ...Object.keys(catalog?.aliases ?? {}).filter(id => catalog.aliases[id] === item.item_id)];
}

export function crystalCount(doc, item, catalog) {
  if (!item || item.key_item) return 0;
  const ids = crystalIds(item, catalog);
  if (ids.some(id => hasKeyItem(doc, id))) return 0;
  if (item.legacy_crystal_slot) return doc?.inventory?.crystals?.[item.crystal_kind] ?? 0;
  return (doc?.inventory?.items ?? []).filter(row =>
    ids.includes(row.item_id) && row.category === 'consumable' && row.key_item !== true && validQty(row.qty)
  ).reduce((sum, row) => sum + row.qty, 0);
}

export function consumeCrystal(w, item, doc, catalog) {
  const ids = crystalIds(item, catalog);
  if (item.key_item || ids.some(id => hasKeyItem(doc, id))) throw new Error('key-item');
  if (item.legacy_crystal_slot) {
    if (!validQty(doc.inventory.crystals[item.crystal_kind]) || !w.addCrystals(item.crystal_kind, -1)) throw new Error('empty');
    return;
  }
  const index = doc.inventory.items.findIndex(row =>
    ids.includes(row.item_id) && row.category === 'consumable' && row.key_item !== true && validQty(row.qty));
  if (index < 0 || !w.removeItemAt(index, { item_id: doc.inventory.items[index].item_id, qty: 1 })) throw new Error('empty');
}

function validateAction(context) {
  if (!Array.isArray(context?.zoneTags) || context.zoneTags.some(tag => typeof tag !== 'string')) return 'unknown-zone';
  if (context.zoneTags.some(tag => BLOCKED_ZONES.has(tag))) return 'zone-blocked';
  if (!context.stats) return 'unknown-stats';
  const { state, derived, rules } = context.stats;
  return explainAction(state, 'crystal', derived, rules).ok ? null : 'action-locked';
}

const positionOf = ({ floor, scene, safePoint }) => ({ floor, scene, safePoint: safePoint ?? null });

function prepareWithTimeout(prepareTravel, place, controller, timeoutMs) {
  const { signal } = controller;
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      release();
      reject(new Error(typeof signal.reason === 'string' ? signal.reason : 'cancelled'));
    };
    const timer = setTimeout(() => controller.abort('travel-timeout'), timeoutMs);
    signal.addEventListener('abort', onAbort, { once: true });
    const release = () => { clearTimeout(timer); signal.removeEventListener('abort', onAbort); };
    const finish = value => {
      release();
      if (signal.aborted) {
        discard(value);
        return;
      }
      resolve(value);
    };
    Promise.resolve().then(() => {
      if (signal.aborted) return null;
      return prepareTravel(place, { signal });
    }).then(finish, err => {
      release();
      reject(err);
    });
    if (signal.aborted) onAbort();
  });
}

function discard(stage) {
  try { Promise.resolve(stage?.discard?.()).catch(() => {}); } catch { /* 清理失敗不能觸發扣物 */ }
}

// prepareTravel 先把目的地資源與場景準備完成，再傳回同一份存檔的目的樓層 session。
// arrive 在交易已提交後才做畫面交接；所有可能失敗的載入要留在 prepare。
export function createCrystalEngine({
  catalog, save, getContext, findDestination = () => null, prepareTravel, healAmount,
  applyAntidote, applyRecording, timeoutMs = 10_000, cooldownMs = 350, now = () => Date.now(),
} = {}) {
  if (typeof save?.load !== 'function' || typeof save?.patchOnce !== 'function' || typeof getContext !== 'function') {
    throw new TypeError('Crystal engine needs a shared save and scene context');
  }
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || !Number.isFinite(cooldownMs) || cooldownMs < 0) {
    throw new TypeError('Invalid crystal timing');
  }
  let pending = null;
  let lastCommit = -Infinity;
  let lastId = null;

  async function use(itemId, { destinationId, operation } = {}) {
    if (pending) return rejected('busy');
    if (now() - lastCommit < cooldownMs && operation?.id !== lastId) return rejected('cooldown');
    const item = resolveItem(catalog, itemId);
    if (!item || !ITEM_KIND.has(item.crystal_kind)) return rejected('unknown-crystal');
    if (item.key_item) return rejected('key-item');
    if (item.status !== 'active') return rejected('inactive-crystal');
    const kind = item.crystal_kind;
    const abort = new AbortController();
    const flight = { abort, phase: 'preparing' };
    pending = flight;
    let stage;
    let committed = false;
    try {
      const context = getContext();
      const gate = validateAction(context);
      if (gate) return rejected(gate);
      const origin = { floor: context.floor, scene: context.scene };
      if (TRANSFER.has(kind) && (typeof destinationId !== 'string' || !destinationId || destinationId.length > 128)) {
        return rejected('invalid-destination');
      }
      const target = TRANSFER.has(kind) ? findDestination(destinationId) : null;
      if (TRANSFER.has(kind) && (!matchesTown(target, kind) || typeof prepareTravel !== 'function')) return rejected('invalid-destination');
      if (target && target.floor === context.floor && target.scene === context.scene) return rejected('already-there');
      const destination = target ? positionOf(target) : null;
      const ticket = operation ?? newCrystalOperation(now());
      const intent = JSON.stringify([item.item_id, destinationId ?? null, destination]);
      const request = { id: ticket.id, expiresAt: ticket.expiresAt, intent };
      if (typeof request.id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,95}$/.test(request.id)
          || !Number.isSafeInteger(request.expiresAt) || request.expiresAt <= now() || intent.length > 400) {
        return rejected('invalid-operation');
      }
      const loaded = await save.load();
      if (abort.signal.aborted) return rejected('cancelled');
      if (loaded.status !== 'ok' || !loaded.doc) return rejected('save-unavailable');
      const expected = loaded.doc.save_meta?.save_id ?? null;
      const expectedSwap = loaded.swap;
      if (target) {
        try {
          stage = await prepareWithTimeout(prepareTravel, { ...destination, id: destinationId }, abort, timeoutMs);
        } catch {
          return rejected(abort.signal.aborted ? abort.signal.reason : 'travel-load-failed');
        }
        if (stage?.ready !== true || stage.save?.floor !== destination.floor
            || typeof stage.save.patchOnce !== 'function' || typeof stage.arrive !== 'function') {
          return rejected('travel-load-failed');
        }
      }
      if (abort.signal.aborted) return rejected('cancelled');
      flight.phase = 'committing';
      const writer = stage?.save ?? save;
      const commitRequest = expectedSwap === undefined ? request : { ...request, expectedSwap };
      const saved = await writer.patchOnce(commitRequest, w => {
        const doc = w.get();
        if (!sameSave(doc, expected)) throw new Error('save-changed');
        const active = getContext();
        if (active?.floor !== origin.floor || active?.scene !== origin.scene) throw new Error('scene-changed');
        const blocked = validateAction(active);
        if (blocked) throw new Error(blocked);
        if (destination) {
          const latest = findDestination(destinationId);
          if (!matchesTown(latest, kind) || JSON.stringify(positionOf(latest)) !== JSON.stringify(destination)) {
            throw new Error('destination-changed');
          }
        }
        consumeCrystal(w, item, doc, catalog);
        if (destination) {
          // 續玩點和結晶數量同一筆提交；前面任何一步丟錯即整筆拒絕。
          w.enterFloor({ scene: destination.scene, safePoint: destination.safePoint });
        } else if (kind === 'healing') {
          const amount = healAmount?.(doc, item);
          const { hp, hp_max } = doc.player;
          if (!validQty(amount)) throw new Error('unsupported-effect');
          if (hp === hp_max || hp <= 0) throw new Error('no-effect');
          w.setPlayer({ hp: hp + Math.min(amount, hp_max - hp) });
        } else {
          const apply = kind === 'antidote' ? applyAntidote : applyRecording;
          if (typeof apply !== 'function') throw new Error('unsupported-effect');
          // 樓層效果寫入器必須同步，且只能透過 w 更動存檔。
          const result = apply(w, item);
          if (typeof result?.then === 'function') Promise.resolve(result).catch(() => {});
          if (result !== true) throw new Error('no-effect');
        }
        return { item_id: item.item_id, remaining: crystalCount(w.get(), item, catalog), destination };
      });
      if (!saved.ok) return rejected(saved.reason || 'save-rejected');
      if (saved.duplicate) return { ok: true, duplicate: true, ...saved.value, persistent: saved.persistent };
      committed = true;
      lastCommit = now();
      lastId = request.id;
      try {
        await stage?.arrive?.(saved.doc);
        return { ok: true, ...saved.value, persistent: saved.persistent };
      } catch {
        // 交易已完成；頁面可依已保存的續玩點恢復，不再用結晶。
        return { ok: true, ...saved.value, persistent: saved.persistent, handoff: 'resume-required' };
      }
    } catch {
      return rejected('crystal-unavailable');
    } finally {
      if (!committed) discard(stage);
      pending = null;
    }
  }

  return {
    use,
    get busy() { return pending !== null; },
    cancel() {
      if (pending?.phase !== 'preparing') return false;
      pending.abort.abort('cancelled');
      return true;
    },
  };
}
