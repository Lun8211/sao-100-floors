// What a kill brings: experience, a level, pieces on the ground, and the lines and sounds that tell the player. No DOM and no Three.js here.
import { roll, rollBoss, items, bossFirst } from './drops-data.js';
import { bossExp, repeatRate } from './growth-data.js';
import { slotCount } from './skill-slots.js';
import { keys } from './store.js';
import { fieldRewardText } from '../../shared/status-hud/field-xp.js';

const showFor = 5, lines = 3; // seconds a line stays, lines shown at once

export function createProgress({growth, vitals, bag, loot, sfx, wallet, field, cheer = () => {}, random = Math.random}) {
  let feed = [];
  const say = text => { feed.push({text,left:showFor}); feed = feed.slice(-lines); };
  // Experience in: the line, the sound, and what a new level brings (health, and a skill slot at the levels of skills-design.md).
  function gain(amount) {
    const before = growth.level, result = growth.add(amount), {gained,levels,hp} = result;
    if (gained) say('經驗值 +'+gained);
    if (levels.length) {
      vitals.grow(growth.hp);
      say('升級！Lv.'+growth.level+'　HP 上限 '+hp[0]+' → '+hp[1]);
      if (slotCount(growth.level) > slotCount(before)) say('技能欄增加：現有 '+slotCount(growth.level)+' 欄，新增的放備選招式');
      sfx.play('level-up');
      cheer();
    } else if (gained) sfx.play('xp-gain');
    return result;
  }
  // A level-up has the sound of its own, which the quieter experience tick must not cover.
  return {
    // `foe` has kind, level, x, y, z. The player always struck last.
    killed(foe) {
      if (field && foe.rewardLife) {
        if (foe.rewardPending) return;
        foe.rewardPending = true;
        field.settle(foe.rewardLife, [foe.x, foe.y, foe.z]).then(receipt => {
          foe.rewardPending = false;
          const line = fieldRewardText(receipt);
          if (line) say(line);
          if (receipt.status !== 'paid') return;
          loot.restore(receipt.ground);
          if (receipt.growth.level > receipt.growth.fromLevel) {
            if (slotCount(receipt.growth.level) > slotCount(receipt.growth.fromLevel))
              say('技能欄增加：現有 '+slotCount(receipt.growth.level)+' 欄，新增的放備選招式');
            sfx.play('level-up');
            cheer();
          } else if (receipt.growth.earned) sfx.play('xp-gain');
          if (receipt.ground.length) sfx.play('drop');
        });
        return;
      }
      const {gained,levels} = gain(growth.worth(foe,true));
      const drops = roll(foe.kind,true,random);
      if (drops.length) {
        loot.drop(foe.x,foe.y,foe.z,drops);
        sfx.play('drop');
        say('掉落：'+drops.map(d => items[d.id][0]).join('、'));
      }
      return {gained,levels,drops};
    },
    // The floor guardian went down. `count` is how often it was beaten before: the first win also gives Col and the key item, and the
    // repeats give less (system-design.md). The player struck last, as the solo player always does.
    bossDown({count = 0, x, y, z}) {
      const {gained,levels} = gain(bossExp(growth.level,count,true));
      const first = count === 0, drops = rollBoss(count,repeatRate(count),random);
      if (first) {
        if (wallet?.add(bossFirst.col)) { say('Col +'+bossFirst.col); sfx.play('col-credit'); }
        if (bag.add(bossFirst.key)) say('取得關鍵物品：'+items[bossFirst.key][0]);
        else drops.push({id:bossFirst.key,rare:true});
      }
      if (drops.length) {
        loot.drop(x,y,z,drops);
        sfx.play('drop');
        say('掉落：'+[...new Set(drops.map(d => items[d.id][0]))].join('、'));
      }
      return {gained,levels,drops};
    },
    // Experience and Col from a finished commission; the piece is already in the bag. `late`: it was handed in at an earlier visit, so the line says what it is for.
    reward({exp,item,col,late}) {
      if (col && wallet?.add(col)) { say('Col +'+col+(late ? '（補發上次委託的報酬）' : '')); sfx.play('col-credit'); }
      gain(exp);
      cheer();
    },
    // What reward() will leave in the save, so that the board can write it together with the note that the reward was paid.
    owed:({exp,col}) => ({...(col && wallet ? {[keys.wallet]:wallet.after(col)} : {}),[keys.growth]:growth.after(exp)}),
    // Takes the nearest piece in reach. Returns false when there is none or the bag has no room.
    take(player) {
      const got = loot.take(player);
      if (!got) return false;
      if (typeof got.then === 'function') {
        got.then(({ receipt, name, rare }) => {
          if (receipt.status === 'full') { say('背包已滿，無法拾取 '+name); sfx.play('inventory-full'); return; }
          const line = fieldRewardText(receipt);
          if (line) say(line);
          if (receipt.status === 'collected') sfx.play(rare ? 'pickup-rare' : 'pickup-common');
        });
        return true;
      }
      if (!got.ok) { say('背包已滿，無法拾取 '+got.name); sfx.play('inventory-full'); return false; }
      say('取得 '+got.name);
      sfx.play(got.rare ? 'pickup-rare' : 'pickup-common');
      return true;
    },
    // The bag as one line, for the inventory key until the shared page exists.
    list() {
      const held = bag.items();
      say(held.length ? '背包：'+held.map(i => i.name+'×'+i.count).join('　') : '背包是空的');
    },
    // A line for the feed: what a potion did, what the inn said.
    say,
    prompt:player => loot.prompt(player),
    update(dt) { feed = feed.filter(line => (line.left -= dt) > 0); },
    get lines() { return feed.map(line => line.text); },
    view:() => ({level:growth.level,exp:growth.exp,need:growth.need,str:growth.str,agi:growth.agi})
  };
}
