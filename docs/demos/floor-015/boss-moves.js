// ai_assisted: true · human_reviewed: true
// What Crassus can do, as data: how long each blow is announced, how hard it lands, and what it may lead into.
// Every blow that hurts, follow-ups included, is announced for at least 0.9 s. How he moves is in crassus/poses.js, what breaks in crassus/fight.js.

/** The drowned sluice in metres, measured from its middle. After the floor has gone the fight goes on in the tide well below. */
export const HALL = Object.freeze({
  radius: 44, height: 43, walk: 38,  // the wall, the eye of the vault, how far feet may go
  columns: 12, ring: 32.5,           // clustered columns that can be brought down
  well: 27.5, deep: 15.5,            // the well: how far feet may go, and how far down it is
  bossOut: 27, bossWell: 17          // how far Crassus goes out by himself
});
/** Crassus as the camera and the targeting see him, against the first design; and how far his edge lies beyond that design's. */
export const BOSS_SCALE = 1.6; // how much larger than his model he stands in the hall: a raid's worth of crab
export const BOSS_SIZE = 1.25 * BOSS_SCALE;
export const GROWN = 4;

/** seconds: `windup` before the blow, `strike` for the blow itself (it lands at 0.4 of it), `recover` after the last one of a string.
 *  claw: damage while a claw travels; land: damage where it comes down, within r metres; ring: a shock through the floor that can be jumped. */
export const BOSS_MOVES = {
  maul: { windup: 1.15, strike: 0.75, recover: 1.9, parry: true, claw: 0, land: 205, r: 5, ring: 120, reach: 21, zh: '重螯碎地 — 閃開後螯會卡進石縫，趁機反擊', en: 'CRUSHER — dodge, then punish the wedged claw', tint: '#f8d288' },
  stab: { windup: 0.92, strike: 0.6, recover: 1.35, parry: true, claw: 0, land: 175, r: 4.2, reach: 19, zh: '鋸螯追刺 — 還有第二下', en: 'SAW STAB — the other claw follows', tint: '#fda4af' },
  scythe: { windup: 1.05, strike: 0.7, recover: 1.1, parry: true, claw: 180, bleed: true, reach: 19, zh: '鋸螯橫掃 — 可彈反，或往螯根翻滾', en: 'SCYTHE — parry it, or roll towards the joint', tint: '#fda4af' },
  scythe_back: { windup: 0.9, strike: 0.7, recover: 1.35, parry: true, claw: 165, bleed: true, reach: 19, zh: '反手回掃', en: 'BACKHAND', tint: '#fda4af' },
  crash: { windup: 1.45, strike: 0.8, recover: 1.7, claw: 0, land: 215, r: 11, ring: 150, reach: 14, zh: '起身壓落 — 離開腹下，跳過震波', en: 'BODY CRASH — get out from under, jump the shock', tint: '#fb7185' },
  charge: { windup: 1.25, strike: 1.05, recover: 1.1, claw: 0, land: 210, r: 8, reach: 40, zh: '破城衝撞 — 引他撞上石柱', en: 'BREACHING CHARGE — lead him into a column', tint: '#7de8ff' },
  uproot: { windup: 1.2, strike: 0.8, recover: 1.3, claw: 150, land: 130, r: 3.6, reach: 34, zh: '掀地拋石 — 整塊地板飛過來了', en: 'UPROOT — he is throwing the floor', tint: '#e8e4dc' },
  fell: { windup: 2.1, strike: 0.8, recover: 1.2, claw: 0, land: 0, r: 0, reach: 60, needs: 'column', zh: '推倒石柱 — 往柱子兩側跑', en: 'FELLED COLUMN — run to either side', tint: '#fde68a' },
  snatch: { windup: 1.2, strike: 0.75, recover: 1.5, claw: 60, grab: true, reach: 19, zh: '雙螯擒抱 — 不可彈反，後撤或側閃', en: 'SNATCH — cannot be parried, step away', tint: '#fb7185' },
  tide_wall: { windup: 1.4, strike: 0.8, recover: 1.3, claw: 0, land: 0, r: 0, wave: 195, reach: 60, zh: '推潮成牆 — 躲到石柱後，或翻滾穿過', en: 'TIDE WALL — shelter behind a column, or roll through', tint: '#7de8ff' },
  whirl: { windup: 1.05, strike: 0.9, recover: 1.55, parry: true, claw: 205, reach: 18, zh: '斷鏈迴旋 — 後退拉開距離', en: 'CHAIN WHIRL — back off', tint: '#f8d288' },
  leap: { windup: 1.35, strike: 0.75, recover: 0.7, claw: 0, land: 220, r: 9.5, ring: 150, reach: 60, zh: '躍起重壓 — 看影子，落地前再閃', en: 'LEAP — watch the shadow, dodge late', tint: '#fb7185' },
  leap_again: { windup: 1.05, strike: 0.75, recover: 2.0, claw: 0, land: 205, r: 9.5, ring: 150, reach: 60, zh: '再躍一次', en: 'AND AGAIN', tint: '#fb7185' },
  shears: { windup: 1.1, strike: 0.7, recover: 1.5, parry: true, claw: 210, reach: 19, zh: '雙螯交剪 — 彈反或後撤', en: 'SHEARS — parry or back away', tint: '#fda4af' },
  ambush: { windup: 1.75, strike: 0.75, recover: 1.7, claw: 0, land: 215, r: 8.5, reach: 60, zh: '潛入井底 — 離開翻湧的水面', en: 'FROM BELOW — leave the boiling water', tint: '#7de8ff' },
  last_tide: { windup: 1.8, strike: 0.9, recover: 3.4, claw: 0, land: 235, r: 12, ring: 170, rings: 3, reach: 60, zh: '最後的潮 — 連跳三道震波，之後是終結窗口', en: 'LAST TIDE — jump three shocks, then finish him', tint: '#fb7185' }
};
export const strikeTime = (id) => BOSS_MOVES[id].strike ?? 0.7;
/** Moves that only bring something else down: the column or the wave is what hurts, and it comes later still. */
export const HARMLESS = new Set(['fell', 'tide_wall']);

/** Openings of each phase: [weight, first move, ...what follows it]. `below`: only under that share of its HP. near/far: metres from his middle. */
export const OPENINGS = {
  1: [
    { w: 28, moves: ['maul'], near: 22 }, { w: 24, moves: ['scythe'], near: 21 }, { w: 18, moves: ['crash'], near: 14 }, { w: 30, moves: ['charge'], far: 14 }, { w: 24, moves: ['uproot'], far: 10 },
    { w: 22, moves: ['maul', 'stab'], near: 21, below: 0.88 }, { w: 20, moves: ['scythe', 'scythe_back'], near: 21, below: 0.8 }
  ],
  2: [
    { w: 26, moves: ['tide_wall'], far: 8 }, { w: 28, moves: ['fell'], needs: 'column' }, { w: 20, moves: ['snatch'], near: 21 }, { w: 20, moves: ['whirl'], near: 16 }, { w: 22, moves: ['charge'], far: 21 },
    { w: 22, moves: ['scythe', 'scythe_back'], near: 21 }, { w: 18, moves: ['maul', 'stab', 'scythe'], near: 21, below: 0.48 }, { w: 14, moves: ['uproot', 'charge'], far: 19, below: 0.42 }
  ],
  3: [
    { w: 26, moves: ['leap'] }, { w: 24, moves: ['shears'], near: 21 }, { w: 24, moves: ['ambush'] }, { w: 22, moves: ['scythe', 'scythe_back', 'maul'], near: 21 }, { w: 18, moves: ['whirl', 'stab'], near: 16 },
    { w: 24, moves: ['leap', 'leap_again'], below: 0.2 }, { w: 18, moves: ['snatch'], near: 21 }, { w: 16, moves: ['tide_wall', 'leap'], far: 8, below: 0.18 }
  ]
};

/** The next string of moves. Never the same opening twice running while another fits. */
export function pickString({ phase, hp, dist, columns = 0, last = '' }, roll = Math.random) {
  const all = OPENINGS[phase], open = all.filter((o) => (!o.below || hp <= o.below) && (o.needs !== 'column' || columns > 0));
  const fits = open.filter((o) => (!o.near || dist <= o.near) && (!o.far || dist >= o.far));
  const choice = fits.length ? fits : open, fresh = choice.filter((o) => o.moves.join() !== last), pool = fresh.length ? fresh : choice;
  let at = roll() * pool.reduce((sum, o) => sum + o.w, 0);
  for (const o of pool) { at -= o.w; if (at < 0) return o.moves; }
  return pool.at(-1).moves;
}
