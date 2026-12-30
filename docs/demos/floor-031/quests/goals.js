/**
 * Who has something for the player, and where to go next: "!" over somebody who offers a quest, "?" over somebody the quest leads to. ai_assisted: true
 * That rule is the one of the series (a "!" over the head, "?" once the quest is taken, a mark on the map); shapes and colours are our own, see marks-view.js.
 * Only quests that can really be played have a mark. No DOM and no three.js. Units: metres.
 */

/** Where people in rooms stand whom a quest leads to, by step: over their heads the mark floats. The rest are things, or doors. */
export const HEADS = { bar: { x: -4.2, y: 0, z: -0.9 }, officer: { x: -1.6, y: 0, z: 9.5 }, messenger: { x: -1.8, y: 0, z: -29 } };
const PEOPLE_OUTDOORS = new Set(['zhou', 'friend', 'neighbour']);   // steps that are people; they stand where the step is

/** Which rooms join which; null = outdoors. Rooms that are not here have one door, to the outdoors. */
export const JOINED = {
  'guest-room': ['inn-upstairs'], 'inn-upstairs': ['greystone-inn', 'guest-room'], 'greystone-inn': [null, 'inn-upstairs'],
  'black-market': [null, 'sluice-tunnel', 'iron-store'], 'iron-store': [null, 'black-market'], 'sluice-tunnel': ['black-market', 'boss-sanctum'],
  'boss-sanctum': [null, 'sluice-tunnel', 'trap-corridor'], 'trap-corridor': [null, 'boss-sanctum'],
};
const INNER = ['guest-room', 'inn-upstairs', 'sluice-tunnel'];   // no door to the outdoors
const exits = (room) => (room === null ? [...Object.keys(JOINED).filter((id) => !INNER.includes(id))] : JOINED[room] ?? [null]);
/** The next room on the way from `from` to `to` (null = outdoors): the one whose door one has to take now. Undefined if one is there. */
export function nextRoom(from, to) {
  if (from === to) return undefined; if (from === null && !Object.hasOwn(JOINED, to)) return to;
  const came = new Map([[from, undefined]]); const line = [from];
  while (line.length) {
    const room = line.shift();
    for (const next of exits(room)) { if (came.has(next)) continue; came.set(next, room); if (next === to) { let at = next; while (came.get(at) !== from) at = came.get(at); return at; } line.push(next); }
    if (room === null && !came.has(to) && !Object.hasOwn(JOINED, to)) { came.set(to, null); let at = to; while (came.get(at) !== from) at = came.get(at); return at; }
  }
  return undefined;
}

/**
 * `guide`: Lin Mo ({ mode, x, y, z }); `spots`: the steps outdoors, [{ step, x, y, z }]; `outcome`, `round`: of the trial; `night`, `iron`, `drain`: the quests.
 * Returns [{ id, sign: '!' | '?', title, text, room, step, at, head, secret }]: `room` null = outdoors; `at` = a spot outdoors; `head` = whose head the mark is over;
 * for Lin Mo both are `guide` itself, because he walks and the mark must stay with him;
 * `secret`: nobody tells the player of it, so it is on no map.
 */
export function goalsOf({ guide, met, outcome, round, night, iron, drain, spots }) {
  const list = []; const add = (id, sign, title, text, target, more = {}) => list.push({ id, sign, title, text, room: null, step: null, at: null, head: null, secret: false, ...target, ...more });
  const toward = ({ room, step, at: spot = null }) => { const at = room === null ? spot ?? spots.find((one) => one.step === step) : null; return { room, step, at, head: HEADS[step] ?? (PEOPLE_OUTDOORS.has(step) ? at : null) }; };
  const him = { at: guide, head: guide }; const TRIAL = '一年一度試劍會';
  if (!outcome) {
    const fresh = ['idle', 'come', 'talk', 'ask'].includes(guide.mode);
    if (fresh) add('main', '!', TRIAL, '去找廣場旁邊的林默。', him);
    else add('main', '?', TRIAL, guide.mode !== 'host' ? '跟著林默到中央演武場。' : !met ? '在中央演武場向林默報名。' : round === 'final' ? '跟林默說一聲，開始決賽。' : '跟林默說一聲，開始四強賽。', him);
  } else if (night.offers.length) night.offers.forEach(({ side, room, step, goal }, n) => add(n ? `main-${side}` : 'main', '?', '加入哪一邊', goal, toward({ room, step })));   // nobody comes again: one goes to them
  else if (night.target?.step === 'linmo') add('main', '!', '今晚住哪裡', night.goal, him);   // four places to sleep, and he knows them
  else if (night.target) add('main', '?', '晚上的訪客', night.goal, toward(night.target));
  if (outcome && iron.offered) add('iron', '!', '灰燼下的鐵器鋪', '', toward({ room: null, step: 'zhou' }));
  else if (iron.target) add('iron', '?', '灰燼下的鐵器鋪', iron.goal, toward(iron.target));
  if (drain.offered && night.target?.step !== 'messenger') add('drain', '!', '排水道深處的暗門鑰匙', '', toward({ room: 'black-market', step: 'messenger' }), { secret: true });
  else if (drain.target) add('drain', '?', '排水道深處的暗門鑰匙', drain.goal, toward(drain.target));
  return list;
}

/** The one that the arrow follows: what the player has chosen, else the main story, else a quest they have taken. An offer is only followed in the main story. */
export function followed(list, choice = null) {
  const open = list.filter(({ id, sign }) => id === 'main' || sign === '?');
  return open.find(({ id }) => id === choice) ?? open.find(({ id }) => id === 'main') ?? open[0] ?? null;
}

/**
 * Where on the screen the arrow stands. `x`, `y`: the goal on the screen, -1 to 1, y up; `behind`: it lies behind the camera; `box`: { left, right, top, bottom } in pixels that may be used of `w` x `h`.
 * Returns { x, y, turn, edge }: pixels; `turn` = where the arrow points, radians clockwise from up.
 */
export function onScreen({ x, y, behind }, w, h, box) {
  let px = ((x + 1) / 2) * w; let py = ((1 - y) / 2) * h;
  if (behind) { px = w - px; py = h - py; }
  if (!behind && px >= box.left && px <= box.right && py >= box.top && py <= box.bottom) return { x: px, y: py, turn: Math.PI, edge: false };
  const cx = (box.left + box.right) / 2; const cy = (box.top + box.bottom) / 2; let dx = px - cx; let dy = py - cy;
  if (behind) dy = Math.max(dy, Math.abs(dx) * 0.35);   // behind the player: along the lower edge
  if (Math.hypot(dx, dy) < 1) dy = 1;
  const k = Math.min(dx ? (dx > 0 ? box.right - cx : cx - box.left) / Math.abs(dx) : Infinity, dy ? (dy > 0 ? box.bottom - cy : cy - box.top) / Math.abs(dy) : Infinity);
  return { x: cx + dx * k, y: cy + dy * k, turn: Math.atan2(dx, -dy), edge: true };
}
