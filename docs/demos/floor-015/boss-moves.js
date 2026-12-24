// ai_assisted: true · human_reviewed: false
// What Crassus can do, as data: how long each blow is announced, how hard it lands, and what it may lead into.
// The table in floors/floor-015/boss.md comes first; moves marked `extra` were added for this arena.
// Every blow that hurts, follow-ups included, is announced for at least 0.9 s.

/** seconds: `windup` before the blow, `strike` for the blow itself, `recover` after the last one of a string */
export const BOSS_MOVES = {
  slam: { windup: 1.1, recover: 1.65, zh: '重螯砸灘 — 閃避後趁拔螯窗口反擊！', en: 'CRUSHER SLAM — dodge, then punish the stuck claw!', tint: '#f8d288' },
  slam_left: { windup: 0.95, recover: 1.65, extra: true, zh: '左螯追砸 — 還有第二下！', en: 'SECOND SLAM — the other claw follows!', tint: '#f8d288' },
  saw_sweep: { windup: 1.0, recover: 1.05, zh: '鋸螯橫削 — 右鍵可精準彈反！', en: 'SAW SWEEP — parry with RMB!', tint: '#fda4af' },
  slide_charge: { windup: 1.25, strike: 0.65, recover: 1.05, zh: '縮殼低阻滑衝 — 引誘撞上鹽柱觸發暈眩！', en: 'SHELL SLIDE — lure it into a pillar!', tint: '#7de8ff' },
  leg_stomp: { windup: 0.95, recover: 1.15, zh: '步足連踏震殼 — 後跳離開腳邊！', en: 'LEG STOMP — get out from under it!', tint: '#f8d288' },
  salt_fling: { windup: 1.1, recover: 1.2, extra: true, zh: '鏟鹽拋射 — 看地上的落點！', en: 'SALT FLING — watch where it lands!', tint: '#e8e4dc' },
  wave_wall: { windup: 1.35, recover: 1.05, zh: '雙螯拍水浪牆 — 向左右 45° 橫切閃避！', en: 'WAVE WALL — cut across to the side!', tint: '#7de8ff' },
  submerged_sweep: { windup: 1.1, recover: 1.05, zh: '暗潮掃腿 — 翻滾或彈反！', en: 'UNDERTOW SWEEP — roll or parry!', tint: '#93c5fd' },
  chain_spin: { windup: 1.0, recover: 1.4, zh: '甩鏈清場 — 急退避開青銅斷鏈！', en: 'CHAIN SPIN — back off!', tint: '#f8d288' },
  chain_back: { windup: 0.95, recover: 1.5, extra: true, zh: '回身甩鏈 — 反方向再掃一圈！', en: 'CHAIN RETURN — it swings back!', tint: '#f8d288' },
  claw_grab: { windup: 1.2, recover: 1.3, zh: '夾螯拖壓 — 不可彈反，往側面閃！', en: 'CLAW GRAB — cannot be parried, sidestep!', tint: '#fb7185' },
  pillar_smash: { windup: 1.6, recover: 1.05, zh: '⚠ 斷柱撞擊 — 準備趁卡柱 3.2 秒總攻！', en: '⚠ PILLAR SMASH — strike while the claw is stuck!', tint: '#fde68a' },
  platform_sweep: { windup: 1.1, recover: 1.05, zh: '高台橫斬 — 緊貼外牆內側或彈反！', en: 'HIGH SWEEP — hug the outer wall or parry!', tint: '#fda4af' },
  platform_back: { windup: 0.95, recover: 1.2, extra: true, zh: '反手橫斬 — 右螯跟上！', en: 'BACKHAND SWEEP — the other claw follows!', tint: '#fda4af' },
  cable_cut: { windup: 1.4, recover: 1.05, zh: '斷索剪擊 — 立刻攻擊打斷左螯！', en: 'CABLE CUT — hit it to break the cut!', tint: '#fb7185' },
  dive_burst: { windup: 1.7, strike: 0.5, recover: 1.5, extra: true, zh: '潛游突襲 — 離開水紋中心！', en: 'DIVING AMBUSH — leave the ring!', tint: '#7de8ff' },
  dying_tidal: { windup: 1.5, recover: 2.6, zh: '瀕死翻浪重壓 — 撐過巨浪即迎來終結窗口！', en: 'LAST TIDE — survive it for the final opening!', tint: '#fb7185' }
};
export const strikeTime = (id) => BOSS_MOVES[id].strike ?? 0.42;
/** Blows that push or mark something else do not hurt by themselves. */
export const HARMLESS = new Set(['pillar_smash', 'cable_cut']);

/** Openings of each phase: [weight, first move, ...what follows it]. `below`: only under that share of its HP. */
export const OPENINGS = {
  1: [
    { w: 26, moves: ['slam'] }, { w: 24, moves: ['saw_sweep'] }, { w: 20, moves: ['slide_charge'] }, { w: 16, moves: ['leg_stomp'], near: 7 }, { w: 14, moves: ['salt_fling'], far: 5 },
    { w: 16, moves: ['slam', 'slam_left'], below: 0.86 }, { w: 12, moves: ['saw_sweep', 'slam'], below: 0.75 }
  ],
  2: [
    { w: 26, moves: ['wave_wall'] }, { w: 22, moves: ['submerged_sweep'] }, { w: 16, moves: ['chain_spin'] }, { w: 18, moves: ['claw_grab'] }, { w: 10, moves: ['salt_fling'], far: 6 },
    { w: 14, moves: ['chain_spin', 'chain_back'], below: 0.5 }, { w: 12, moves: ['submerged_sweep', 'slam'], below: 0.42 }
  ],
  3: [
    { w: 40, moves: ['pillar_smash'], needs: 'pillar' }, { w: 22, moves: ['platform_sweep'] }, { w: 16, moves: ['cable_cut'], needs: 'bridge' }, { w: 22, moves: ['dive_burst'] },
    { w: 16, moves: ['platform_sweep', 'platform_back'], below: 0.2 }
  ]
};

/** The next string of moves. Never the same opening twice running while another fits. */
export function pickString({ phase, hp, dist, pillars = 0, bridges = 0, last = '' }, roll = Math.random) {
  const fits = OPENINGS[phase].filter((o) => (!o.below || hp <= o.below) && (!o.near || dist <= o.near) && (!o.far || dist >= o.far)
    && (o.needs !== 'pillar' || pillars > 0) && (o.needs !== 'bridge' || bridges > 0));
  const fresh = fits.filter((o) => o.moves.join() !== last);
  const pool = fresh.length ? fresh : fits;
  let at = roll() * pool.reduce((sum, o) => sum + o.w, 0);
  for (const o of pool) { at -= o.w; if (at < 0) return o.moves; }
  return pool.at(-1).moves;
}
