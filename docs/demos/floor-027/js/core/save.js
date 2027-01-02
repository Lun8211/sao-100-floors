// Progress persistence through the shared aincrad-save module (replaces the old floor-local key).
// Floor-private state lives in floor027_world; story flags named flag_f027_* go to world_flags.
import { openSave, resumePoint } from '../../../../shared/aincrad-save/save.js';

export const LEGACY_KEY = ['floor027', 'save', 'v1'].join('-');
export const WORLD_KEY = 'floor027_world';

export const DEFAULT_WORLD = Object.freeze({
  version: 1,
  position: null,          // [x, y, z] feet position, written at safe points
  yaw: 0,
  breathTime: 0,
  cycle: 120,
  vibration: 0,
  heat: 0,
  flags: {},               // local story steps: breath, heat, survey, corridor ...
  branch: null,            // 'A' | 'B' | 'C'
  corridorStep: 0,
  bellStep: -1,
  letterStep: 0,
  bossHp: 46667,
  ended: false,
  snow: true,
});

const BOSS_FLAG = 'flag_f027_vigil_handover';
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const clone = (v) => JSON.parse(JSON.stringify(v));
const isStoryFlag = (k, v) => /^flag_f027_[a-z0-9_]+$/.test(k) && (typeof v === 'boolean' || typeof v === 'string' || Number.isFinite(v));

function contentCleared(content) {
  const q = isObj(content) && isObj(content.quests) ? content.quests : null;
  return !!(q && ((isObj(q.flags) && q.flags[BOSS_FLAG]) || (isObj(q.quests) && isObj(q.quests.main) && q.quests.main.status === 'complete')));
}

export async function createSaveStore({ onNotice } = {}) {
  const save = openSave({ floor: 27, onStorageIssue: info => onNotice?.(info) });
  const loaded = await save.load();
  if (loaded.status === 'unavailable' || loaded.notice) onNotice?.(loaded);

  let world = { ...DEFAULT_WORLD, ...(loaded.doc?.[WORLD_KEY] ?? {}) };
  world.flags = { ...(world.flags || {}) };

  // One-time read of the previous floor-local save, only if shared state has none yet.
  if (!loaded.doc?.[WORLD_KEY]) {
    let legacy = null;
    try { legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) || 'null'); } catch { legacy = null; }
    if (legacy && legacy.v === 1) {
      world = {
        ...world,
        breathTime: Number(legacy.t) || 0,
        cycle: Number(legacy.cycle) || 120,
        vibration: Number(legacy.vib) || 0,
        heat: Number(legacy.heat) || 0,
        flags: { ...(legacy.flags || {}) },
        branch: legacy.branch ?? null,
        corridorStep: Number(legacy.corrStep) || 0,
        bellStep: legacy.bellStep ?? -1,
        letterStep: Number(legacy.letterStep) || 0,
        bossHp: legacy.bossHp ?? 46667,
        ended: !!legacy.ended,
        legacyX: Number.isFinite(legacy.x) ? legacy.x : null,
        migratedFromLegacy: true,
      };
      if (isObj(legacy.content)) world.content = clone(legacy.content);
    }
  }

  const resume = loaded.doc ? resumePoint(loaded.doc) : null;
  const sharedFlags = {};
  for (const [k, v] of Object.entries(loaded.doc?.world_flags || {})) {
    if (isStoryFlag(k, v)) sharedFlags[k] = v;
  }

  const progression = loaded.doc?.progression;
  let bossRecorded = !!(progression?.cleared_bosses?.includes(27) && progression?.unlocked_floors?.includes(28));
  let bossCleared = !!(
    progression?.cleared_bosses?.includes(27) || sharedFlags[BOSS_FLAG] ||
    world.ended || world.flags[BOSS_FLAG] ||
    (typeof world.bossHp === 'number' && world.bossHp <= 0) ||
    contentCleared(world.content)
  );

  // Capture each requested snapshot immediately, then commit writes in call order.
  let projected = world;
  let tail = null;
  let pending = 0;

  function enqueue(forceBoss = false) {
    const next = clone(projected);
    const clear = bossCleared || forceBoss;
    const commit = async () => {
      const current = clone(next);
      // A previous queued boss clear must survive a later write as well.
      if (coreBossCleared) {
        current.ended = true;
        current.bossHp = 0;
      }
      const settledBoss = clear || committedBoss;
      const res = await save.patch(w => {
        const previous = w.world() || {};
        if (!isObj(current.content) && isObj(previous.content)) current.content = clone(previous.content);
        w.setWorld(current);
        const flags = {
          ...(current.flags || {}),
          ...(isObj(current.content?.quests?.flags) ? current.content.quests.flags : {}),
        };
        for (const [k, v] of Object.entries(flags)) {
          if (isStoryFlag(k, v)) w.setFlag(k, v);
        }
        if (forceBoss || coreBossCleared) w.setFlag(BOSS_FLAG, true);
        if (settledBoss || current.ended || contentCleared(current.content)) w.clearBoss();
      });
      if (res?.ok !== false) {
        world = coreBossCleared ? { ...current, ended: true, bossHp: 0 } : current;
        if (settledBoss || current.ended || contentCleared(current.content)) {
          committedBoss = true;
          bossRecorded = true;
        }
      }
      return res;
    };

    pending++;
    let result;
    if (tail === null) {
      // Start idle writes immediately so pagehide can begin saving.
      try {
        result = Promise.resolve(commit());
      } catch (error) {
        result = Promise.reject(error);
      }
    } else {
      result = tail.then(commit);
    }
    const done = () => {
      pending--;
      if (pending === 0) {
        tail = null;
        projected = world;
        // Retain a requested clear for the next save if its write failed.
        bossCleared = bossCleared || committedBoss;
      }
    };
    tail = result.then(done, done);
    return result;
  }

  let coreBossCleared = false;
  let committedBoss = !!(progression?.cleared_bosses?.includes(27));
  async function write(mutator) {
    const next = { ...clone(projected), flags: { ...projected.flags } };
    mutator?.(next);
    if (!isObj(next.content) && isObj(projected.content)) next.content = projected.content;
    projected = clone(next);
    if (projected.ended || contentCleared(projected.content)) bossCleared = true;
    return enqueue();
  }

  return {
    save,
    get world() { return world; },
    get doc() { return loaded.doc; },
    get savedContent() {
      const flags = { ...sharedFlags };
      for (const [k, v] of Object.entries(world.flags || {})) if (isStoryFlag(k, v)) flags[k] = v;
      const content = isObj(world.content) ? clone(world.content) : null;
      const quests = isObj(content?.quests) ? content.quests : {};
      for (const [k, v] of Object.entries(isObj(quests.flags) ? quests.flags : {})) flags[k] = v;
      const cleared = bossCleared || !!world.ended || contentCleared(content);
      if (!content && Object.keys(flags).length === 0 && !cleared) return null;
      if (cleared) flags[BOSS_FLAG] = true;
      return { ...(content || {}), quests: { ...quests, flags } };
    },
    get needsBossSync() { return bossCleared && !bossRecorded; },
    status: loaded.status,
    resume,
    write,
    setFlag: (name, value) => write(n => { n.flags[name] = value; }),
    async markBossCleared() {
      coreBossCleared = true;
      bossCleared = true;
      projected = { ...clone(projected), ended: true, bossHp: 0 };
      world = { ...world, ended: true, bossHp: 0 };
      return enqueue(true);
    },
    close: () => save.close?.(),
  };
}
