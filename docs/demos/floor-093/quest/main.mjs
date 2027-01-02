// 主線《晚安，直到花落》的進度。步驟的 ID 與順序照 floors/floor-093/quests/quest-main-bloom-day.md 的狀態機。
// 存檔用全塔共用的任務日誌（接入索引 S15：docs/shared/quest-log/），只引用、不複製。載不到或不能存檔時照樣玩，只是下次從頭來。
export const FLOOR = 93,
  QUEST = 'main-bloom-day',
  TITLE = '晚安，直到花落';
export const STEPS = [
  'take-oath', 'read-petals', 'light-windows', 'bring-ore', 'hear-names', 'see-the-wall', 'hold-the-rope', 'hear-requests',
  'choose-heat', 'pass-the-gate', 'petals-fall', 'carve-the-stone',
];
export const BUILT = 4; // 試玩版做到第幾步。後面的還沒有做，進度停在這裡
export const CHAPTERS = [['take-oath', 'read-petals'], ['light-windows'], ['bring-ore']]; // 地圖上的主線要列的章，一章有哪幾步
export const WHERE = {
  'take-oath': { x: 4.75, z: 129.2 }, 'read-petals': { x: 4.75, z: 129.2 }, 'light-windows': { x: -4.6, z: 452 },
  'bring-ore': { x: -126.4, z: 320.6 },
}; // 那一步要去哪裡，座標同地圖
const shared = () => import('../../../shared/quest-log/quest-log.js');

// memory：檢查用的入口不寫玩家的存檔
export function createStory({ memory = false, load = shared, storage } = {}) {
  let at = 0,
    log = null;
  const story = {
    get at() {
      return at;
    },
    // 下一步；試玩版做完的部分都走完了就是 null
    get next() {
      return at < BUILT ? STEPS[at] : null;
    },
    passed: id => STEPS.indexOf(id) < at,
    // 完成一步。只接受下一步，回傳有沒有往前
    done(id) {
      if (story.next !== id) return false;
      at++;
      log?.advance(FLOOR, QUEST, id).catch(() => {});
      return true;
    },
    // 從頭再走一次。只在這次遊玩有效：存檔只會往前，下次打開還是上次做到的地方
    replay() {
      at = 0;
    },
    ready: null,
  };
  story.ready = (async () => {
    try {
      const { defineQuests, createQuestLog } = await load(),
        quests = defineQuests([{ floor: FLOOR, id: QUEST, title: TITLE, steps: STEPS.map(id => ({ id })) }]),
        one = createQuestLog({ quests, memoryOnly: memory, ...(storage === undefined ? {} : { storage }) });
      await one.accept(FLOOR, QUEST);
      // 讀到的進度和這段時間裡走的，取比較前面的；這段時間走的補寫進去
      const next = one.next(FLOOR, QUEST),
        saved = next ? STEPS.indexOf(next.id) : STEPS.length;
      for (let i = saved; i < at; i++) await one.advance(FLOOR, QUEST, STEPS[i]);
      at = Math.max(at, saved);
      log = one;
    } catch (e) {
      console.warn('[floor-093] 任務日誌沒有載到，這次的進度不會保存', e);
    }
    return story;
  })();
  return story;
}
