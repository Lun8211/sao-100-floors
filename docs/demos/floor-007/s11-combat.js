// s11-combat.js — S11 戰鬥接入（最小）：數值對齊 systems/CORE_MECHANICS_SPEC.md §1–3，
// 判定沿用本層 combat-core.js（input buffer／parry／Switch／Boss FSM），供之後戰鬥大 PR 接線。
// 無魔法、無 MP、無自由配點。純邏輯、無 DOM/Three，可單元測試。
import { createInputBuffer, resolveParry, createSwitch, createBossFsm } from './combat-core.js';

export const hpMax = (lv) => Math.round(342 + (lv - 1) * 128.356 + Math.pow(lv - 1, 1.52) * 5.8);
export const expToNext = (lv) => Math.round(120 * Math.pow(lv, 1.85));
// 等級差衰減：低 8 級以上 10%，低 12 級以上 0。
export const expScale = (playerLv, mobLv) => (playerLv - mobLv >= 12 ? 0 : playerLv - mobLv >= 8 ? 0.1 : 1);
// 血條色：>=50% 綠、20–49% 黃、<20% 紅（門檻為專案設計）。
export const hpBarState = (ratio) => (ratio >= 0.5 ? 'green' : ratio >= 0.2 ? 'amber' : 'red');
// 熟練度上限 1000，命中完整施放 +1~+3。
export const addProficiency = (now, gain) => Math.min(1000, now + Math.max(1, Math.min(3, gain)));

export function createS11Combat({ level = 1 } = {}) {
  const max = hpMax(level);
  return {
    level, hpMax: max, hp: max,
    input: createInputBuffer(), switcher: createSwitch(), boss: createBossFsm(),
    parry: resolveParry,
    barState() { return hpBarState(this.hp / this.hpMax); },
  };
}
export function initS11Combat(opts) {
  const combat = createS11Combat(opts);
  if (typeof window !== 'undefined') window.__F007_S11__ = combat;
  return combat;
}
