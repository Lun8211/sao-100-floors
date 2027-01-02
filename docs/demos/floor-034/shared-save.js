// 第 34 層 aincrad-save 共用存檔 S06 轉接層（docs/shared/aincrad-save）
// ai_assisted: true | ai_role: 人類層主定機制，AI 協助實作，待層主逐字審校 | human_curator: @jacky013579
// 層主定案（2027-01-01）：舊檔 Col 全額＋素材全搬（w.once 只搬一次、舊鍵保留不刪不寫）；
// 新玩家起始跟共用預設（Col 0、無起始素材，不額外發 5000）；Boss 通關 clearBoss()
// 解鎖 35 層、舊檔已通關補認定、LA 以 claimReward 記錄不重發；背包容量/待拾存
// floor034_world 自管欄位，滿格溢出進待拾不丟。位置/畫質/音效依 MIGRATION 留本地。
// 一般存檔以「與上次基準的差額」patch：Col/物品增減、旗標只寫本頁變動、
// floor034_world 逐欄合併，雙分頁不互相覆寫（換檔由模組 onReplaced 擋下）。

export const F034_ITEMS = {
  leather: { name_zh: "獸皮革", name_en: "Beast Leather", category: "material" },
  "earth-dragon-scale": { name_zh: "地龍鱗片", name_en: "Earth Dragon Scale", category: "material" },
  "highland-mithril": { name_zh: "高地秘銀", name_en: "Highland Mithril", category: "material" },
  "ancient-amber-resin": { name_zh: "古森琥珀樹脂", name_en: "Ancient Amber Resin", category: "material" },
  "beastking-scale": { name_zh: "獸王鱗甲碎片", name_en: "Beastking Scale Shard", category: "material" },
  "cracked-hoof-shard": { name_zh: "裂蹄碎片", name_en: "Cracked Hoof Shard", category: "material" },
  "cracked-hoof-throwers": { name_zh: "裂蹄投擲刃組", name_en: "Cracked Hoof Throwers", category: "equipment" }
};
export const sharedItemId = localId => `f034-${localId}`;
export const LA_SHARED_ID = sharedItemId("cracked-hoof-throwers");
const int = v => Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);

/* 本地序列化資料 → floor034_world（生態/鍛造/背包/目標/HP 等本層狀態） */
export function localToWorld(local) {
  return {
    v: 1,
    hp: int(local.player?.hp) || undefined,
    weaponIdx: int(local.player?.weaponIdx),
    objectiveStage: int(local.player?.objectiveStage),
    objectiveText: String(local.player?.objectiveText || "").slice(0, 300),
    gameMinutes: Number.isFinite(local.player?.gameMinutes) ? local.player.gameMinutes : 480,
    ecology: structuredClone(local.ecology),
    forge: local.forge ? structuredClone(local.forge) : null,
    bag: structuredClone(local.bag || { capacity: 20, pending: [] })
  };
}

/* 共用 doc → 本地資料形狀（與舊 applySaveData 相容）；位置/設定由本地鍵覆蓋 */
export function docToLocal(doc, defaults) {
  const world = isObj(doc?.floor034_world) ? doc.floor034_world : {};
  const inventory = { col: int(doc?.player?.col) };
  for (const it of doc?.inventory?.items || []) {
    if (!it || typeof it.item_id !== "string" || !it.item_id.startsWith("f034-")) continue;
    const localId = it.item_id.slice(5);
    if (!F034_ITEMS[localId]) continue; // 只認本層命名空間已知物品
    inventory[localId] = (inventory[localId] || 0) + int(it.qty);
  }
  const flags = {};
  for (const [k, v] of Object.entries(doc?.world_flags || {}))
    if (/^flag_f034_[a-z0-9_]+$/.test(k) && (typeof v === "boolean" || Number.isFinite(v)))
      flags[k] = v;
  if ((doc?.progression?.cleared_bosses || []).includes(34))
    flags.flag_f034_boss_cleared = true;
  const eco = isObj(world.ecology) ? world.ecology : {};
  return {
    version: 1,
    savedAt: Date.parse(doc?.saved_at_iso || "") || 0,
    playerId: String(doc?.player?.handle || defaults.playerId || "PLAYER").slice(0, 40),
    player: {
      x: defaults.player.x, z: defaults.player.z, yaw: defaults.player.yaw,
      camYaw: defaults.player.camYaw, camPitch: 0.34, camDist: 9.5,
      hp: Math.min(defaults.player.maxHp, Math.max(1, int(world.hp) || defaults.player.hp)),
      weaponIdx: Math.min(2, int(world.weaponIdx)),
      objectiveStage: Math.min(9, int(world.objectiveStage)),
      objectiveText: String(world.objectiveText || "").slice(0, 300),
      gameMinutes: Number.isFinite(world.gameMinutes) ? world.gameMinutes : 480
    },
    inventory,
    bag: isObj(world.bag) ? structuredClone(world.bag) : { capacity: 20, pending: [] },
    forge: isObj(world.forge) ? structuredClone(world.forge) : null,
    ecology: {
      day: int(eco.day),
      pop: { ...defaults.ecology.pop, ...(isObj(eco.pop) ? eco.pop : {}) },
      kills: { ...defaults.ecology.kills, ...(isObj(eco.kills) ? eco.kills : {}) },
      rest: { A: false, B: false, C: false, D: false, E: false,
        ...(isObj(eco.rest) ? eco.rest : {}) }
    },
    flags,
    settings: { ...defaults.settings },
    _world: world
  };
}

function addItems(w, inventory, sign = 1) {
  for (const [localId, def] of Object.entries(F034_ITEMS)) {
    const n = int(inventory?.[localId]);
    if (!n) continue;
    if (sign > 0) w.addItem(sharedItemId(localId), n,
      { category: def.category, name_zh: def.name_zh, name_en: def.name_en });
    else if (!w.removeItem(sharedItemId(localId), n))
      throw new Error(`物品不足：${def.name_zh}`);
  }
}
function writeFlags(w, flags, baselineFlags = {}) {
  const keys = new Set([...Object.keys(flags || {}), ...Object.keys(baselineFlags || {})]);
  for (const k of keys) {
    if (!/^flag_f034_[a-z0-9_]+$/.test(k)) continue;
    if (flags?.[k] === baselineFlags?.[k]) continue; // 只寫本頁變動
    if (flags?.[k] === undefined || flags?.[k] === false && baselineFlags?.[k] === undefined)
      { if (flags?.[k] === undefined) w.clearFlag(k); continue; }
    w.setFlag(k, flags[k]);
  }
}
function bossAndLa(w, flags) {
  if (flags?.flag_f034_boss_cleared) w.clearBoss(); // 解鎖 35 層（冪等）
  if (flags?.flag_f034_la_claimed) {
    w.addLastAttackBonus(LA_SHARED_ID);
    // LA 只發一次：物品已隨背包遷移/通關入包，這裡只補領獎紀錄不重發
    w.claimReward("la-cracked-hoof-throwers", () => {});
  }
}

/* 舊本地存檔搬入（在 w.once 內呼叫）：Col 全額、素材全搬、旗標/生態/鍛造/背包 */
export function migrateOldSave(w, old) {
  const col = int(old.inventory?.col);
  if (col && !w.addCol(col)) throw new Error("Col 超過上限，遷移取消");
  addItems(w, old.inventory);
  writeFlags(w, old.flags, w.get().world_flags || {});
  bossAndLa(w, old.flags);
  const now = w.world() || {};
  w.setWorld({ ...localToWorld(old), ...now,
    ecology: now.ecology || localToWorld(old).ecology,
    forge: now.forge || localToWorld(old).forge,
    bag: now.bag || localToWorld(old).bag });
}

/* 一般存檔差額 patch 回呼：baseline 為上次成功存/讀的本地快照 */
export function patchLocal(w, local, baseline) {
  const colDelta = int(local.inventory?.col) - int(baseline?.inventory?.col);
  if (colDelta && !w.addCol(colDelta)) throw new Error("Col 不足或超過上限，存檔取消");
  for (const [localId, def] of Object.entries(F034_ITEMS)) {
    const d = int(local.inventory?.[localId]) - int(baseline?.inventory?.[localId]);
    if (d > 0) w.addItem(sharedItemId(localId), d,
      { category: def.category, name_zh: def.name_zh, name_en: def.name_en });
    else if (d < 0 && !w.removeItem(sharedItemId(localId), -d))
      throw new Error(`物品不足：${def.name_zh}，存檔取消`);
  }
  writeFlags(w, local.flags, baseline?.flags || {});
  bossAndLa(w, local.flags);
  // floor034_world 逐欄合併：只覆寫本頁真的變動的欄位
  const next = localToWorld(local), base = baseline ? localToWorld(baseline) : {};
  const now = { ...(w.world() || {}) };
  for (const k of Object.keys(next))
    if (JSON.stringify(next[k]) !== JSON.stringify(base[k])) now[k] = next[k];
  w.setWorld(now);
  w.enterFloor({ scene: "waystation-town", safePoint: "plaza" });
}

export function snapshotLocal(local) {
  return structuredClone({ inventory: local.inventory, flags: local.flags,
    player: local.player, ecology: local.ecology, forge: local.forge, bag: local.bag });
}

/* 控制器：load（含 once 遷移/restarted 詢問）→ patch 差額；壞檔不覆寫 */
export async function createSharedSave({ oldData, askRestart, onNotice, onReplaced,
    openSaveImpl } = {}) {
  const openSave = openSaveImpl ||
    (await import("../../shared/aincrad-save/save.js")).openSave;
  const save = openSave({ floor: 34,
    onStorageIssue: ({ notice }) => onNotice?.(notice?.zh || "共用存檔儲存異常"),
    onReplaced: ({ notice } = {}) => onReplaced?.(notice?.zh) });
  globalThis.addEventListener?.("pagehide", () => { try { save.close(); } catch (_) {} }, { once: true });

  async function load() {
    const state = await save.load();
    if (state.status !== "ok" && state.status !== "empty") return state;
    if (!oldData) {
      // 無舊檔：仍進場登記（新玩家跟共用預設，不發起始 Col/素材）
      const r = await save.patch(w => w.enterFloor(
        { scene: "waystation-town", safePoint: "plaza" }));
      return r.ok ? { status: "ok", doc: r.doc, persistent: r.persistent, migrated: false }
        : { ...r, status: r.status || "unavailable" };
    }
    let r = await save.patch(w => w.once("old-save", w2 => migrateOldSave(w2, oldData)));
    while (r.ok && r.value === "restarted") {
      const asked = r.doc.save_meta?.restarted_at;
      const snapshot = asked === undefined ? JSON.stringify(r.doc) : null;
      const yes = askRestart ? await askRestart() : false;
      r = await save.patch(w => {
        if (snapshot !== null) {
          const cur = w.get();
          if (cur.save_meta?.moved_old?.f034?.includes("old-save")) return "already";
          if (JSON.stringify(cur) !== snapshot) return "restarted";
        }
        return w.once("old-save", yes ? w2 => migrateOldSave(w2, oldData) : () => {},
          { afterRestart: asked });
      });
    }
    if (!r.ok) return { ...r, status: r.status || "unavailable" };
    const entered = await save.patch(w => w.enterFloor(
      { scene: "waystation-town", safePoint: "plaza" }));
    return { status: "ok", doc: entered.ok ? entered.doc : r.doc,
      persistent: r.persistent, migrated: r.value === "ran" };
  }
  return {
    save, load,
    patch: (local, baseline) => save.patch(w => patchLocal(w, local, baseline)),
    // 本層重置：同一次寫入保留待拾清單（容量回 20），否則畫面保留的待拾
    // 與存檔不一致、重讀即遺失（Cardinal-git 於 #1191 指出）。
    resetFloor: keepBag => save.patch(w => {
      const pending = (Array.isArray(keepBag?.pending) ? keepBag.pending
        : w.world()?.bag?.pending || [])
        .filter(p => F034_ITEMS[p?.id] && int(p.n) > 0)
        .map(p => ({ id: p.id, n: int(p.n) }));
      w.setWorld({ bag: { capacity: 20, pending } }); // 只清本層；共用 Col/物品/通關/領獎紀錄保留
      for (const k of Object.keys(w.get().world_flags || {}))
        if (k.startsWith("flag_f034_")) w.clearFlag(k);
      w.enterFloor({ scene: null, safePoint: null });
    }),
    replaceAll: () => save.replace(null, { confirmed: true }),
    exportFile: () => save.exportFile(),
    backupStatus: () => save.backupStatus?.()
  };
}
