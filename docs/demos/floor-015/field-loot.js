// ai_assisted: true · human_reviewed: false
// 本層怪物的 EXP、Col 與基本素材來自 MONSTER_DEFS。
// 層主可在這裡依物種補裝備，使用已登記的 itemId、耐久與 0–1 機率。
export const overrides = {
  // brine_hermit: { exp: 160, col: 135, extraDrops: [{ itemId: 'item-f015-hemp-cleat-boots', category: 'equipment',
  //   name: '麻繩防滑靴', en: 'Hemp Cleat Boots', chance: .02, min: 1, max: 1, durability: 100 }] },
};

export const materialId = key => `item-f015-${key.replaceAll('_', '-')}`;

export function fieldTable(definitions, materials) {
  return Object.fromEntries(Object.values(definitions).map(def => {
    const mat = materials[def.dropMat];
    const drops = mat ? [{ itemId: materialId(def.dropMat), name: mat.name, en: mat.en,
      category: 'material', min: 1, max: 1, chance: 1 }] : [];
    const { extraDrops = [], ...custom } = overrides[def.id] ?? {};
    return [def.id, { exp: def.expReward, col: def.colReward, respawnMs: 42_000,
      drops: [...drops, ...extraDrops], ...custom }];
  }));
}
