// ai_assisted: true · human_reviewed: true
// Who can be played on this floor. The choice is kept with the floor's own world state, so the field and the Boss hall agree.
export const HEROES = {
  kirito: { id: 'kirito', name: '桐人', en: 'Kirito', desc: '黑衣單手劍士', descEn: 'The swordsman in black' },
  swordswoman: { id: 'swordswoman', name: '夜凜', en: 'Yorin', desc: '黑長髮、黑色長大衣的女劍士　·　自帶長劍', descEn: 'Swordswoman with long black hair and a long black coat · brings her own longsword', weapon: { name: '夜凜的長劍', en: 'Yorin’s Longsword' } }
};

export const heroId = (id) => (Object.hasOwn(HEROES, id ?? '') ? id : 'kirito');

/** The hero saved with this floor; `save` is the whole shared save, or null. */
export const savedHero = (save) => heroId(save?.floor015_world?.character);
