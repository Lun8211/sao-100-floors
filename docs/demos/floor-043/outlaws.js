// 逃出城的斷梭客：站在哪裡、怎麼出手。結案以後才現身，條件見 plot-plan.js 的 hunting()。
import { step } from './layout.js';

const { sin, cos } = Math;
const blue = (x, r) => ({ x: r * sin(0.5 * step) + x * cos(0.5 * step), z: x * sin(0.5 * step) - r * cos(0.5 * step) });
// 逃出城的三名斷梭客，在淺藍花海的碎舟附近。
export const outlaws = [
  { id: 'cutter1', kind: 'cutter', level: 58, ...blue(24, 1186) },
  { id: 'cutter2', kind: 'cutter', level: 58, ...blue(41, 1188) },
  { id: 'cutter3', kind: 'cutter', level: 60, ...blue(34, 1200) },
].map((q) => ({ ...q, zone: 'blue' }));
const fan = (radius, halfAngle) => ({ radius, halfAngle }),
  strip = (length, width) => ({ length, width });
export const outlawPlans = {
  cutter: {
    name: ['斷梭客', 'Shuttlebreaker'],
    model: '../../shared/models/npcs/npc_intel_ranger.glb',
    rig: 'cutter',
    tall: 1.72,
    body: 0.45,
    bars: 1,
    once: true,
    // 平時不在。結案以後才出現，光標是橘色。
    hunted: true,
    toughness: 11,
    poise: 4,
    pace: 3.6,
    sight: 16,
    near: 2,
    exp: 90,
    col: [260, 340],
    drops: [],
    moves: [
      { id: 'cuts', name: ['反手三連', 'Backhand Triple'], clip: 'cuts', wind: 0.62, area: fan(2.4, 1), hits: [{ at: 0, dmg: 0.04 }, { at: 0.2, dmg: 0.045 }], rest: 0.9, from: 0, to: 2.6, odds: 6 },
      { id: 'thrust', name: ['線性突刺', 'Linear'], clip: 'thrust', wind: 0.8, area: strip(5.4, 1), hits: [{ at: 0.08, dmg: 0.1 }], dash: 4, over: 0.26, rest: 1.2, from: 2.2, to: 5.6, odds: 4, crush: true },
      { id: 'throw', name: ['麻痺針', 'Numbing Needle'], clip: 'throw', wind: 0.7, area: strip(9, 0.7), hits: [{ at: 0, dmg: 0.03, gives: 'jarred' }], rest: 1.3, from: 4, to: 9, odds: 3 },
    ],
  },
};
