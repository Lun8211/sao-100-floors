/**
 * How the main story opens (floors/floor-031/quests/quest-main-twin-crest.md 2 and act 1, npcs/npc-lin-mo.md): a short film of the floor, then Lin Mo,
 * who waits at the edge of the teleport plaza, comes up to the player, talks, and shows the way to the arena. ai_assisted: true
 * No DOM and no three.js. Units: metres, seconds; yaw 0 = +Z.
 */

/** Seconds a text stays: Chinese is read by the character, everything else by the letter. */
export function readingTime(text) {
  const signs = (text.match(/[\u3400-\u9fff]/g) ?? []).length;
  return Math.max(2.6, 1 + signs * 0.14 + (text.length - signs) * 0.045);
}

// ---------- the film ----------

// Camera and what it looks at, at the start and at the end of each shot. `to: null` = where the game's own camera stands.
// The words are those of somebody from the town who welcomes the player; {name} is the name typed at the login. The first and the second line are the floor curator's own.
export const SHOTS = [
  { id: 'town', time: 6.5, from: [[26, 40, 96], [0, 2, 6]], to: [[11, 17, 64], [0, 0, 4]], text: '你好，{name}。歡迎來到灰石鎮。' },
  { id: 'arena', time: 6, from: [[-4.6, 0.7, 4.2], [0, -0.35, 0]], to: [[-2.2, -0.1, 3.3], [0, -0.35, 0]], text: '現在我們這裡在舉辦著一年一度的試劍會。', horn: 1 },
  { id: 'citadel', time: 6.5, from: [[-34, 46, -104], [0, 38, -190]], to: [[-16, 40, -128], [4, 41, -196]], text: '上面那座是雙徽要塞，城主沈霜就在那裡。' },
  { id: 'plaza', time: 5.5, from: [[7, 10, 66], [0, 2.5, 38]], to: null, text: '有興趣的話，就去中央演武場看看吧。' },
];
/** The words of a shot for this player. */
export const wordsOf = (shot, name) => shot.text.replace('{name}', () => name?.trim() || '旅人');
const DARK = 0.45;             // seconds of fading at a cut
export const FILM_TIME = SHOTS.reduce((sum, { time }) => sum + time, 0);
export const BACK = 0.9;       // the film is in the morning; then a moment of dark in which the sky goes to the hour of the story
export const NOTICE = ['區域事件', '雙徽要塞試劍會開啟！', '勝者可獲賞金、聲望與勢力青睞'];

/** The shot at `t` seconds: { shot, k: 0 to 1 eased, dark: 0 to 1, over: the words and the morning of the film are gone }; null when the film is over. */
export function filmAt(t) {
  let left = t;
  for (const shot of SHOTS) {
    if (left < shot.time) {
      const p = left / shot.time;
      const dark = Math.max(1 - left / DARK, 1 - (shot.time - left) / DARK, 0);
      return { shot, k: p * p * (3 - 2 * p), dark, over: false };
    }
    left -= shot.time;
  }
  return left < BACK ? { shot: SHOTS.at(-1), k: 1, dark: Math.min(1, (BACK - left) / DARK), over: true } : null;
}

// ---------- Lin Mo ----------

export const MEET = { x: 6.6, z: 37.5 };
export const WAY = [[5.4, 30], [4, 25.5], [1.5, 21], [0, 16.5], [0, 9.4]];   // past the south stairs; his place in the arena comes last
export const SHOW = 1;         // at this point of the way he stops and shows the inn, see INN_SHOTS
const NOTICED = 11; const CLOSE = 1.9; const LOST = 16; const BEHIND = 7; const TOGETHER = 4.5;
const STROLL = 2.8; const LEAD = 3.9; const RUN = 6.8;
export const GUIDE_LINES = {
  call: '林默：「嘿，新面孔！等我一下。」',
  talk: ['林默：「你好，我叫林默，是個到處旅行的玩家。」',
    '林默：「試劍會上大家都用一樣的木劍，等級高也沒有用。」',
    '林默：「贏的方法不同，來找你的人也會不同。看你怎麼打，到了晚上，會有不同的勢力來敲你的房門。」',
    '林默：「木劍是免費的。想參加的話，我帶你過去。」'],
  lead: '林默：「跟我來，就在前面。」',
  inn: ['林默：「右手邊那頭是灰石旅宿，我就租在二樓。」', '林默：「想打聽消息，找老闆白小滿。」'],
  wait: '林默：「不急，我等你。」',
  alone: '林默：「你走得真快，我還在廣場找你呢。」',
};

// While he tells of the inn the game has the camera of a film: first he, who turns from the player to it, then the inn itself.
// Camera and what it looks at, at the start and at the end; `wide`: degrees that have to fit in from left to right.
export const INN_AT = [30.4, 4.2, 21.7];   // what he tells about
export const INN_SHOTS = [
  { text: GUIDE_LINES.inn[0], from: [[1.75, 1.2, 27.35], [9, 2.05, 24.6]], to: [[2, 1.28, 27.1], [9, 2.15, 24.45]], fov: 38, wide: 48, him: true },
  { text: GUIDE_LINES.inn[1], from: [[16, 1.6, 18.4], [30.4, 3.7, 22]], to: [[21, 2, 18], [31, 3.4, 22.2]], fov: 40, wide: 44 },
].map((shot) => ({ ...shot, time: readingTime(shot.text) + 0.5 }));
const CUT = 0.28;              // seconds of dark on each side of a cut
/** `t` seconds into it: { shot, k: 0 to 1, dark: 0 to 1, turned: how far he has turned to the inn, 0 to 1 }; null when it is over. */
export function innShotAt(t) {
  let left = t;
  for (const shot of INN_SHOTS) {
    if (left < shot.time) { const p = left / shot.time; const s = Math.min(1, Math.max(0, (t - 0.7) / 1.1)); return { shot, k: p * (2 - p), dark: Math.max(0, 1 - left / CUT, 1 - (shot.time - left) / CUT), turned: s * s * (3 - 2 * s) }; }
    left -= shot.time;
  }
  return null;
}

/**
 * `place`: his place in the arena { x, y, z, yaw }; `go(self, dx, dz)` moves him along the ground.
 * modes: idle (waits for somebody) > come > talk > ask (the player decides) > lead > host (in the arena). On the way he stops once: show, until shown().
 */
/** `there`: the player has met him before, so he waits in the arena. */
export function createGuide({ start, place, go, there = false }) {
  const me = { ...start, yaw: Math.atan2(-MEET.x, 47.6 - MEET.z), pace: 0, mode: 'idle', line: 0, ...(there && { ...place, mode: 'host' }) };
  const way = [...WAY, [place.x, place.z]];
  let next = 0; let left = 0; let stuck = 0; let waiting = false; let called = -99; let time = 0; let events = [];
  const say = (text) => { events.push({ type: 'say', text }); left = readingTime(text); };
  const turn = (yaw, dt) => { const d = yaw - me.yaw; me.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 7); };
  function walk(x, z, speed, dt) {
    const dx = x - me.x; const dz = z - me.z; const d = Math.hypot(dx, dz); if (d < 0.01) return true;
    const far = Math.min(d, speed * dt); const was = { x: me.x, z: me.z }; go(me, (dx / d) * far, (dz / d) * far);
    const made = Math.hypot(me.x - was.x, me.z - was.z); me.pace = made / dt; turn(Math.atan2(dx, dz), dt);
    stuck = made < far * 0.25 ? stuck + dt : 0;
    return d - far < 0.25;
  }
  function settle() { Object.assign(me, place, { pace: 0, mode: 'host' }); events.push({ type: 'there' }); }
  function talk() { me.mode = 'talk'; say(GUIDE_LINES.talk[me.line]); }
  return {
    me,
    /** What F does beside him, or null. */
    get prompt() { return me.mode === 'talk' ? '繼續' : me.mode === 'ask' ? '請林默帶路' : null; },
    use() {
      events = [];
      if (me.mode === 'talk') left = 0;
      else if (me.mode === 'ask') { me.mode = 'lead'; say(GUIDE_LINES.lead); }
      return events;
    },
    /** The camera is back with the player: on he goes. */
    shown() { if (me.mode === 'show') { me.mode = 'lead'; left = 0; } },
    /** During a duel he stands beside the ring like a referee: `spot` { x, y, z, yaw }. */
    watch(spot) { if (me.mode === 'host') { Object.assign(me, spot, { pace: 0 }); stuck = 0; } },
    tick(dt, player) {
      events = []; time += dt; me.pace = 0; left -= dt;
      const gap = Math.hypot(player.x - me.x, player.z - me.z); const toPlayer = Math.atan2(player.x - me.x, player.z - me.z);
      if (me.mode === 'host') {   // after a duel he walks back to his place; if something is in the way he stays where he is
        if (Math.hypot(place.x - me.x, place.z - me.z) > 0.3 && stuck < 1.5) walk(place.x, place.z, STROLL, dt); else turn(gap < 6 ? toPlayer : place.yaw, dt);
        return events;
      }
      // The player found the arena without him: he is there already when they come down the stairs.
      if (gap > 14 && Math.hypot(player.x - place.x, player.z - place.z) < 14) { settle(); events = [{ type: 'alone' }]; return events; }   // the rules come when the player speaks to him
      if (me.mode === 'idle') {
        if (gap < 20) turn(toPlayer, dt);
        if (gap < NOTICED) { me.mode = 'come'; stuck = 0; if (time - called > 20) { called = time; say(GUIDE_LINES.call); } }
      } else if (me.mode === 'come') {
        if (gap > LOST) me.mode = 'idle';
        else if (gap < CLOSE || (stuck > 0.8 && gap < 6)) talk();
        else if (stuck > 2) me.mode = 'idle';
        else walk(player.x, player.z, gap > 5 ? LEAD : STROLL, dt);
      } else if (me.mode === 'talk' || me.mode === 'ask') {
        turn(toPlayer, dt);
        if (gap > BEHIND) { me.mode = gap > LOST ? 'idle' : me.mode; return events; }   // he goes on when they are back
        if (me.mode === 'talk' && left <= 0) { if (me.line < GUIDE_LINES.talk.length - 1) { me.line += 1; talk(); } else me.mode = 'ask'; }
      } else if (me.mode === 'lead') {
        const goal = (p) => Math.hypot(p.x - place.x, p.z - place.z); const ahead = goal(player) < goal(me);
        waiting = !ahead && gap > (waiting ? TOGETHER : BEHIND);
        if (waiting) { turn(toPlayer, dt); if (time - called > 12) { called = time; say(GUIDE_LINES.wait); } return events; }
        if (walk(...way[next], ahead && gap > 3 ? RUN : LEAD, dt) || stuck > 1.5) {
          stuck = 0; next += 1; if (next === way.length) { settle(); return events; }
          if (next === SHOW + 1) { if (gap < BEHIND + 2) me.mode = 'show'; else say(GUIDE_LINES.inn.join('').replace('」林默：「', '')); }   // far ahead one only hears him
        }
      } else if (me.mode === 'show' && left <= 0) {   // his last words have been read
        left = Infinity; events.push({ type: 'show' });
      }
      return events;
    },
  };
}
