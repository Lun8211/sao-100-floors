// 城裡的小動物：柴犬、橘白貓、白鴿和松鼠。蹲下來餵牠們、街上的小劇場都從這裡借。
// 走近廣場才做，做好一種放一種。位置在 town-animals-plan.js。
import { group } from './kit.js';
import { menagerie } from './critters.js';
import { animals, forged } from './crew.js';
import { restore } from './restore.js';
import { placements, terrain } from './town-animals-plan.js';

// 傳回的函式每幀問一次：看得到廣場時給動物，走遠了給 null。tour 是城門附近正在演小劇場。
export function createTownAnimals(scene, sun) {
  const root = group(scene);
  root.name = 'floor43_town_animals';
  let zoo = null,
    begun = false;
  async function begin() {
    begun = true;
    animals();
    zoo = menagerie(sun, terrain());
    for (const [name, list] of Object.entries(placements())) {
      try {
        const made = await restore(name, await forged(name)),
          set = zoo.join(group(root), name, made, list);
        // 會動的角色不寫入靜態間接光。
        set.traverse((o) => (o.userData.lively = true));
        set.visible = false;
        window.dispatchEvent(new CustomEvent('floor43-props-built', { detail: set }));
      } catch (e) {
        console.warn('[floor-043] failed to build animal:', name, e);
      }
      await new Promise((next) => setTimeout(next));
    }
  }
  return (p, atlas, tour = false) => {
    const d = Math.hypot(p.x, p.z),
      show = !atlas && (d < 220 || tour);
    root.visible = show;
    if (!begun && !atlas && (d < 420 || tour)) begin();
    return show ? zoo : null;
  };
}
