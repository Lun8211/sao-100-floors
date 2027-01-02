/**
 * The champion gets the trophy: a short film after the final of the trial of swords, before the whole arena, so that every side of the town knows the winner's face
 * by the evening (quests/quest-main-twin-crest.md act 1; who then comes is in night-visit.js). ai_assisted: true
 * Lin Mo calls the name, Lu Hengshan hands over the cup, Bai Xiaoman watches from the seats and somebody with a hood from the shadow of the gate.
 * No DOM and no three.js. World space as in town-arena.js: metres, the arena centre is the origin, its sand lies at -1.4; seconds; yaw 0 = +Z. The words are drafts.
 */
import { readingTime } from './arrival.js';

export const PLACES = {
  me: { x: -0.52, y: -1.4, z: 0, yaw: 0.85 }, lu: { x: 0.52, y: -1.4, z: 0, yaw: -0.85 }, linmo: { x: 2.35, y: -1.4, z: -0.9, yaw: -0.45 }, zhou: { x: -2.5, y: -1.4, z: -1, yaw: 0.6 },
  bai: { x: 12.2, y: 0.42, z: -1.84, yaw: -1.42 }, spy: { x: 1.15, y: -1.17, z: -12.6, yaw: -0.2 },
};
const NAME = '林默：「今年試劍會的冠軍，是{name}！」';
const WORDS = {
  honorable: { cup: '陸衡山：「恭喜你，贏得很乾淨。這座獎盃是你的了。」', host: '白小滿：「不錯，我要找這位談談生意。」', gate: '有人站在城門的陰影裡，一直看著你。' },
  tactical: { cup: '陸衡山：「恭喜你，規則用得很好。這座獎盃是你的了。」', host: '白小滿：「很聰明，我要找這位談談生意。」', gate: '有人站在城門的陰影裡，一直看著你。' },
  dirty: { cup: '陸衡山：「規則上是你贏，獎盃給你。但是我會一直看著你。」', host: '白小滿：「……這樣也能贏啊。」', gate: '戴兜帽的人：「踢得不錯。晚上去找他談談。」' },
};
// Camera and what it looks at, at the start and at the end; `yaw`: how the player stands in it, if not as in PLACES; `fov`: degrees, `wide`: degrees that have to fit in from left to right.
const SHOTS = [
  { id: 'name', from: [[5.4, 2.5, 9.2], [0, 0.1, -1]], to: [[2.7, 0.7, 5.6], [0, -0.3, 0]], fov: 42, wide: 40, least: 4.2 },
  { id: 'cup', from: [[0.15, 0.25, 2.9], [0, -0.22, 0]], to: [[-0.15, 0.12, 2.45], [-0.05, -0.18, 0]], fov: 40, wide: 46, least: 4.4 },
  { id: 'host', from: [[8.7, 2.15, -0.2], [12.2, 1.72, -1.84]], to: [[9.1, 2.1, -0.45], [12.2, 1.76, -1.84]], fov: 34, wide: 30, least: 3 },
  { id: 'gate', from: [[-0.9, -0.1, -7.4], [0.95, 0.1, -12.6]], to: [[-0.55, -0.05, -8.4], [1, 0.12, -12.6]], fov: 34, wide: 30, least: 3 },
  { id: 'raise', from: [[-1.5, -0.95, 3], [-0.4, 0.1, 0]], to: [[-1.85, -1.05, 3.5], [-0.35, 0.42, 0]], fov: 46, wide: 44, least: 4.6, yaw: -0.3 },
];
/** The shots for this way of winning, with their words and how long they stand. */
export function awardShots(outcome, name) {
  return SHOTS.map((shot) => { const text = shot.id === 'raise' ? '' : shot.id === 'name' ? NAME.replace('{name}', () => name?.trim() || '旅人') : WORDS[outcome][shot.id]; return { ...shot, text, time: Math.max(shot.least, text ? readingTime(text) + 0.3 : 0) }; });
}
const DARK = 0.3;
/** `t` seconds into it: { shot, k: 0 to 1, dark, left: seconds of this shot, over: all shots so far }; null when it is over. */
export function awardAt(shots, t) {
  let left = t;
  for (const [i, shot] of shots.entries()) {
    if (left < shot.time) { const p = left / shot.time; return { shot, k: p * (2 - p), dark: Math.max(0, i === 0 || i === shots.length - 1 ? 1 - left / DARK : 0, i === shots.length - 1 ? 1 - (shot.time - left) / DARK : 0), at: left, first: left < 0.1 }; }
    left -= shot.time;
  }
  return null;
}
/** How far the cup has gone from his hands to the player's, 0 to 1, `at` seconds into the shot of the cup. */
export const handedOver = (at) => { const p = Math.min(1, Math.max(0, (at - 1.5) / 1)); return p * p * (3 - 2 * p); };
/** How far it is lifted, in the last shot. */
export const lifted = (at) => { const p = Math.min(1, Math.max(0, (at - 0.35) / 0.8)); return 1 - (1 - p) ** 3; };
/** What the stands think of it: 1 = cheers, -1 = boos. */
export const mood = (outcome) => (outcome === 'dirty' ? -1 : 1);
