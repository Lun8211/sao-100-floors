import { createStatus as createShared } from '../../shared/status/status.js';
// Status effects on the player: poison, bleeding, slowing and a stun. A monster's blow that lands may start one (`casts`). No DOM and no Three.js here.
// Poison and bleeding wear health down but never take the last point, so a fall always comes from a blow. A stun is followed by a short spell in which none can start.
export const kinds = {
  poison:{name:'中毒',glyph:'毒',seconds:12,every:2,percent:.012,text:'每 2 秒損失少量 HP'},
  bleed:{name:'出血',glyph:'血',seconds:8,every:1,percent:.007,text:'每秒損失少量 HP，血止後解除'},
  slow:{name:'緩速',glyph:'緩',seconds:6,pace:.6,text:'移動速度降為六成'},
  stun:{name:'暈眩',glyph:'暈',seconds:1.5,lock:true,text:'短時間無法移動與出招'},
  paralyze:{name:'麻痺',glyph:'痺',seconds:2.5,lock:true,pace:.5,text:'身體僵住，無法移動與出招，解除後仍稍慢'}
};
export const grace = 4; // seconds after a stun in which none starts again
// Chance by monster kind that an unblocked blow adds the effect.
export const casts = {
  crab:{bleed:.35}, wolf:{bleed:.4}, slime:{poison:.5}, goblin:{poison:.3,stun:.1}, perch:{slow:.3,paralyze:.12}, frostcrab:{slow:.6,paralyze:.1}, guard:{stun:.2}, bellback:{stun:.3,slow:.4}
};
export const cures = {'crystal-heal':['poison','bleed']};
// Potion effects that help: a size (`pct`) and a spell. The same kind never stacks: the larger one stays and a new draught of it starts the spell again.
export const buffs = {
  attack:{name:'強攻',glyph:'攻',text:'物理傷害提高'},
  guard:{name:'固守',glyph:'守',text:'受到的物理傷害降低'},
  pace:{name:'輕步',glyph:'步',text:'移動速度提高，緩速仍會生效',pace:true},
  warm:{name:'抗寒',glyph:'暖',text:'冬夜寒氣減輕'},
  night:{name:'夜光',glyph:'光',text:'夜間近處看得更清楚'}
};

// The timer and triggers come from the shared module (S26); this file keeps only floor 24's tables.
// `ctx`: vitals, roll() -> 0..1, immune() -> true while a crystal guards against a stun.
export function createStatus({vitals, roll = Math.random, immune = () => false}) {
  const worn = {get now() { return vitals.now; },get max() { return vitals.max; },hurt:n => (vitals.wear ?? vitals.hurt)(n)};
  return createShared({vitals:worn,kinds,buffs,casts,grace,roll,immune});
}
