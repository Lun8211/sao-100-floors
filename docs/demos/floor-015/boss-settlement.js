// ai_assisted: true · human_reviewed: false
// Record a Floor 015 boss clear through the shared save writer (docs/shared/aincrad-save).
// The arena runs on demo-scaled HP (1200 / 1480), so its HP only seeds a save that has none.
import { START_CLAIM, unpaid } from './progress.js';

export const FALCHION = 'item-f015-tide-cleaver-falchion';

/** Runs inside patchProgress. Doing it twice grants nothing twice. */
export function settleBossClear(w, { hp, hpMax }) {
  const before = w.get();
  if (before.save_meta?.placeholder_player === true) {
    w.raiseLevel(28);
    if (unpaid(before)) { w.setPlayer({ exp: 0, col: 2800 }); w.claimReward(START_CLAIM, () => {}); } // money another floor has already paid stays
    w.setPlayer({ hp_max: Math.max(1, Math.round(hpMax)), hp: Math.max(0, Math.min(Math.round(hpMax), Math.round(hp))) });
  }
  w.enterFloor();
  w.clearBoss();
  w.addLastAttackBonus(FALCHION);
  w.addKeyItem({ item_id: FALCHION, category: 'equipment', name_zh: '碎潮曲刃', name_en: 'Tide-Cleaver Falchion' });
  if (!before.inventory.equipped.main_hand) w.equip('main_hand', FALCHION);
  w.setFlag('flag_f015_sluice_gate_balanced', true);
  w.setFlag('flag_f015_boss_cleared', true);
}
