// 任務紀錄（S15）。共用任務日誌保存進度，選單和對話都讀這一份。
import { createQuestLog } from '../../shared/quest-log/quest-log.js';
import { arrival } from './entry.js';
import { sideQuests, sideStage } from './side-plan.js';
import { ASCENT, EARTH, FIRE, FLOOR, GROVE, METAL, OIL, QUEST, SUMMIT, WATER, quests, stageOf } from './story.js';

// 直達網址是展示用，任務只留在這一頁，重新整理就清空，不碰玩家的紀錄。
const every = new Map([...quests, ...sideQuests]);
const log = createQuestLog({ quests: every, memoryOnly: !arrival.formal });
const listeners = new Set();
const told = (result) => {
  for (const fn of listeners) fn();
  return result;
};
const claim = async () => {
  const quest = { ready: QUEST, filled: OIL, rooted: GROVE, cooled: FIRE, raised: EARTH, struck: METAL, crossed: WATER, climbed: ASCENT, sounded: SUMMIT }[stageOf(log)];
  return quest ? log.claim(FLOOR, quest) : null;
};
export const errand = {
  kept: arrival.formal,
  get stage() {
    return stageOf(log);
  },
  get warning() {
    return log.warning;
  },
  // 任務日誌裡接過的任務，依接下的先後。
  get taken() {
    return log.entries().map(({ id, done, state }) => ({ id, done, over: state === 'done' }));
  },
  accept: async (id = QUEST) => told((await log.accept(FLOOR, id)).ok),
  // 走完一步。最後一步走完就領取，只有第一次拿得到。
  async advance(id) {
    const quest = [...quests.values()].find((q) => q.steps.some((s) => s.id === id)).id,
      { ok } = await log.advance(FLOOR, quest, id);
    return told({ ok, quest, prize: ok ? await claim() : null });
  },
  // 走完卻沒領到時補領，例如上次寫入失敗。
  settle: async () => told(await claim()),
  // 支線。接、走、領各自分開，不影響主線走到哪一步。
  side: {
    stage: (id) => sideStage(log, id),
    get taken() {
      return errand.taken.filter((t) => [...sideQuests.values()].some((q) => q.id === t.id));
    },
    accept: async (id) => told((await log.accept(FLOOR, id)).ok),
    advance: async (id, step) => told((await log.advance(FLOOR, id, step)).ok),
    claim: async (id) => told(await log.claim(FLOOR, id)),
  },
  onChange: (fn) => (listeners.add(fn), () => listeners.delete(fn)),
};
