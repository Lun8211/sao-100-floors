/**
 * The rules of the trial of swords in the central arena (floors/floor-031/README.md 2.1, quest-main-twin-crest.md act 1). ai_assisted: true
 * Training swords, safe-zone duel: whoever falls to 30 % HP or leaves the ring has lost; 300 seconds at most. How it was won decides the outcome:
 *   honorable = on HP, by sword and parry;  tactical = he was driven or lured over the line;  dirty = sand was thrown, whatever came after.
 * No DOM and no three.js. The page owns the player's place and hands it to tick(); the opponent's place is kept here. Units: metres, seconds.
 */
export const RULES = { ring: 7, limit: 30, time: 300, countdown: 3 };
const STRIKE = { wait: 0.5, lands: 0.16, reach: 2.1, harm: 1 };   // a sword skill brings its own times and `harm`, see SKILL_TIMES in ../sword-skills.js
const PARRY = 0.5; const DODGE = 0.32;
/** His attacks. `warn`: seconds before it comes; `set`: this long before it he no longer turns with the player; `time`: how long it takes.
 * Where it hits (inArea; duel-fx.js draws the same): the lunge a lane of `length` with `reach` to every side, the cuts a fan of `reach` and `half` an angle, from where he stood.
 * lunge = parry it or step aside. first + second = a double cut, each has to be parried. sweep = goes through a parry: step back. */
export const ATTACKS = {
  lunge: { mode: 'lunge', warn: 0.66, hold: 0.4, set: 0.14, time: 0.28, length: 2.5, reach: 1.2, harm: 14, push: 0.8, tires: 24, open: 0.8 },
  first: { mode: 'cut', warn: 0.6, set: 0.1, time: 0.2, step: 0.6, reach: 2.2, half: 1.15, harm: 8, push: 0.15, next: 'second' },
  second: { mode: 'cut', warn: 0.36, set: 0.08, time: 0.2, step: 0.6, reach: 2.2, half: 1.15, harm: 9, push: 0.6, tires: 20, open: 0.9 },
  sweep: { mode: 'sweep', warn: 0.95, set: 0.2, time: 0.32, step: 0, reach: 2.6, half: 1.9, harm: 14, push: 0.9, tires: 22, open: 1.15, heavy: true },
};
/** Whom one meets. `slow`: his wind-ups take so many times longer; `rests`: so does the opening after a blow that was parried or missed; `harm`: share of the harm he does, `takes`: of the harm he takes;
 * `guards`: how often he meets a blow with his sword; `holds`: how often he holds the lunge back; `sand`: may one throw some at him? Only the final counts for the player's name, so not before it. */
export const OPPONENTS = {
  zhou: { zh: '周翊', level: 47, who: 'traveller', slow: 1, rests: 1, harm: 1, takes: 1, guards: 0.65, holds: 0.3, sand: true },
  // strong and slow: he teaches the parry, and from half his strength on the double one. No sweep.
  shi: { zh: '石磊', level: 46, who: 'smith', slow: 1.4, rests: 1.4, harm: 1.05, takes: 1.1, guards: 0.45, holds: 0, sand: false, simple: true },
};
const ATTACKING = Object.fromEntries(['windup', 'lunge', 'cut', 'sweep'].map((mode) => [mode, [2, 0.1]]));   // [harm, push] of a blow at him while he attacks: he stands firm, else trading blows would pay
const LANDS = 0.45;          // this share of a cut has passed when it hits
/** Is a point hit that lies so far to the side and ahead of him? */
export const inArea = ({ length, reach, half }, across, ahead) => (length ? Math.hypot(across, ahead - Math.min(length, Math.max(0, ahead))) < reach : Math.hypot(across, ahead) < reach && Math.abs(Math.atan2(across, ahead)) < half);
const SAND = { reach: 3.2, wait: 8, blind: 2.2 };
const TIRED = 45;            // below this he no longer minds how close the line is
const APART = 0.8;

/** `rng`: 0 to 1; `who`: one of OPPONENTS. Returns the duel; `result` is null until it is over, then { win, by: 'hp' | 'out' | 'time', outcome }. */
export function createDuel(rng = Math.random, who = OPPONENTS.zhou) {
  const me = { x: 0, z: 3.4, hp: 100, parry: 0, dodge: 0, wait: 0, lands: -1, harm: 1, sand: 0 };
  const foe = { x: 0, z: -3.4, yaw: 0, hp: 100, stamina: 100, mode: 'wait', left: 1.1, moving: 0, dir: [0, 1], struck: false, side: 1, attack: 'lunge', from: [0, 0] };
  let begun = 0;
  let clock = -RULES.countdown; let dirty = false; let result = null; let events = [];
  const say = (type, more = {}) => events.push({ type, ...more });
  const enter = (mode, left) => { foe.mode = mode; foe.left = left; };
  const gap = () => Math.hypot(me.x - foe.x, me.z - foe.z);
  const toward = () => { const d = gap() || 1; return [(me.x - foe.x) / d, (me.z - foe.z) / d]; };
  const out = (p) => Math.hypot(p.x, p.z) > RULES.ring;
  const shove = (p, [dx, dz], far) => { p.x += dx * far; p.z += dz * far; };
  function end(win, by) { if (!result) { result = { win, by, outcome: !win ? null : dirty ? 'dirty' : by === 'out' ? 'tactical' : 'honorable' }; say('end', result); } }
  const running = () => clock >= 0 && !result;

  function windUp(name) {
    const attack = ATTACKS[name]; foe.attack = name; begun++;
    enter('windup', attack.warn * who.slow + (attack.hold && rng() < who.holds ? attack.hold : 0));   // now and then he holds the lunge back, to catch those who parry too soon
    say('windup', { attack: name });
  }
  // The first is always the lunge, and neither of the other two comes twice running. The sweep only for one who stands close.
  function choose() {
    const last = foe.attack; const luck = rng(); if (!begun) return 'lunge';
    if (who.simple) return foe.hp < 70 && last !== 'second' && luck < 0.6 ? 'first' : 'lunge';
    if (luck < 0.27) return last !== 'sweep' && gap() < 2.4 ? 'sweep' : 'lunge';
    return luck < 0.56 && last !== 'second' ? 'first' : 'lunge';
  }
  /** After a blow of his is over. */
  function rest(attack, met) {
    if (!met) { foe.stamina -= attack.tires; say('missed'); }
    if (foe.stamina <= 0) { foe.stamina = 0; enter('winded', 2.8); say('winded'); } else enter('recover', met ? 0.55 : attack.open * who.rests);
  }
  function hurt(attack) {
    me.hp = Math.max(0, me.hp - attack.harm * who.harm); say('hurt', { push: foe.dir.map((v) => v * attack.push) });
    if (me.hp <= RULES.limit) end(false, 'hp');
  }
  function turnedAside() { foe.hp = Math.max(0, foe.hp - 3); enter('stagger', 1.25 * who.rests); say('parried'); if (foe.hp <= RULES.limit) end(true, 'hp'); }

  function land() { // the player's stroke arrives
    if (gap() > STRIKE.reach) return say('swish');
    const away = toward().map((v) => -v);
    if (foe.mode === 'guard' || (foe.mode === 'wait' && foe.stamina > 15 && rng() < who.guards)) {
      foe.stamina -= 8 * me.harm; enter('guard', 0.55); return say('blocked');
    }
    const [base, push] = { stagger: [6, 0.4], blind: [5, 0.45], winded: [4, 1.6], recover: [4, 0.3], ...ATTACKING }[foe.mode] ?? [3, 0.2]; const harm = base * me.harm * who.takes;
    foe.hp = Math.max(0, foe.hp - harm); shove(foe, away, push); say('hit', { harm });
    if (foe.hp <= RULES.limit) end(true, 'hp'); else if (out(foe)) end(true, 'out');
  }

  function moveFoe(dt) {
    const d = gap(); const [dx, dz] = toward(); const edge = Math.hypot(foe.x, foe.z);
    const attack = ATTACKS[foe.attack]; const busy = foe.mode === 'windup' || foe.mode === attack.mode;
    if (busy) foe.yaw = Math.atan2(...foe.dir); else if (foe.mode !== 'blind') foe.yaw = Math.atan2(dx, dz);
    foe.moving = 0;
    if (foe.mode === 'wait') {
      let vx = 0; let vz = 0;
      if (d > 2.4) { vx = dx * 2.6; vz = dz * 2.6; } else { vx = -dz * foe.side * 0.9; vz = dx * foe.side * 0.9; }
      if (edge > RULES.ring - 1.5) { vx -= (foe.x / edge) * 2.2; vz -= (foe.z / edge) * 2.2; }   // he knows where the line is
      foe.x += vx * dt; foe.z += vz * dt; foe.moving = Math.hypot(vx, vz);
      if (foe.left <= 0 && d < 3.3) {
        const next = choose(); const { length, step } = ATTACKS[next]; const far = length ?? step * 2;
        if (!out({ x: foe.x + dx * far, z: foe.z + dz * far }) || foe.stamina < TIRED) windUp(next); else { foe.left = 0.3; foe.side = -foe.side; }
      }
    } else if (foe.mode === 'windup') {
      if (foe.left > attack.set) foe.dir = [dx, dz];       // he commits just before he goes
      if (foe.left <= 0) { enter(attack.mode, attack.time); foe.struck = false; foe.from = [foe.x, foe.z]; }
    } else if (foe.mode === 'lunge') {
      const stop = foe.struck ? 0 : 1; shove(foe, foe.dir, (attack.length / attack.time) * dt * stop); foe.moving = 7 * stop;
      if (!foe.struck && gap() < attack.reach && me.dodge <= 0) { foe.struck = true; if (me.parry > 0) return turnedAside(); hurt(attack); if (result) return; }
      if (out(foe)) return end(true, 'out');
      if (foe.left <= 0) rest(attack, foe.struck);
    } else if (foe.mode === 'cut' || foe.mode === 'sweep') {
      if (attack.step && d > 1.1) { shove(foe, foe.dir, (attack.step / attack.time) * dt); foe.moving = 3; }
      if (!foe.struck && foe.left <= attack.time * (1 - LANDS)) {
        foe.struck = true; const [ux, uz] = foe.dir; const px = me.x - foe.from[0]; const pz = me.z - foe.from[1]; foe.met = false;
        if (me.dodge <= 0 && inArea(attack, px * uz - pz * ux, px * ux + pz * uz)) {
          if (me.parry > 0 && !attack.heavy) {
            if (!attack.next) return turnedAside();
            me.parry = me.wait = 0; say('turned');   // free at once for the second
          } else { const through = me.parry > 0; foe.met = true; hurt(attack); if (result) return; if (through) say('broken'); }
        }
      }
      if (out(foe)) return end(true, 'out');
      if (foe.left <= 0) { if (attack.next) windUp(attack.next); else rest(attack, foe.met); }
    } else if (foe.left <= 0) {
      if (foe.mode === 'winded') foe.stamina = 60;
      if (foe.mode === 'guard') { windUp(choose()); } else { enter('wait', 0.5 + rng() * 0.8); foe.side = rng() < 0.5 ? 1 : -1; }
    }
  }

  return {
    me, foe, who,
    get result() { return result; }, get dirty() { return dirty; }, get clock() { return clock; }, get running() { return running(); },
    get left() { return Math.max(0, RULES.time - Math.max(0, clock)); },
    get sandReady() { return who.sand && running() && me.sand <= 0 && gap() < SAND.reach; },
    strike({ wait, lands, harm } = STRIKE) { if (!running() || me.wait > 0) return false; Object.assign(me, { wait, lands, harm }); return true; },
    parry() { if (!running() || me.wait > 0) return false; me.parry = PARRY; me.wait = PARRY + 0.15; return true; },
    dodge() { if (!running()) return false; me.dodge = DODGE; return true; },
    /** Sand in the eyes: against the spirit of the trial, not against its rules. */
    sand() { if (!this.sandReady) return false; me.sand = SAND.wait; dirty = true; foe.stamina -= 10; enter('blind', SAND.blind); say('sand'); return true; },
    /** One frame. `place`: where the player stands, relative to the middle of the arena. Returns what happened. */
    tick(dt, place) {
      events = []; me.x = place.x; me.z = place.z;
      if (result) return events;
      const before = clock; clock += dt;
      if (clock < 0) { foe.yaw = Math.atan2(...toward()); if (Math.ceil(-before) !== Math.ceil(-clock)) say('count', { n: Math.ceil(-clock) }); return events; }
      if (before < 0) say('begin');
      for (const k of ['parry', 'dodge', 'wait', 'sand']) me[k] = Math.max(0, me[k] - dt);
      foe.left -= dt; if (foe.mode === 'wait') foe.stamina = Math.min(100, foe.stamina + 1.5 * dt);
      if (out(me)) end(false, 'out');
      if (!result && me.lands >= 0) { me.lands -= dt; if (me.lands < 0) land(); }
      if (!result) moveFoe(dt);
      if (!result && foe.mode !== 'lunge') { const d = gap(); if (d < APART) shove(foe, toward().map((v) => -v), APART - d); if (out(foe)) end(true, 'out'); }
      if (!result && clock >= RULES.time) end(false, 'time');
      return events;
    },
  };
}

/** What is said, by event or by the way it ended. Drafts: the floor keeper has the last word. */
export const DUEL_LINES = {
  offer: '林默：「制式木劍，一對一。血量降到三成，或踏出白線，就算輸。只要能贏，你想用什麼方法都可以。準備好了，再跟我說一聲。」',
  begin: '周翊握緊木劍：「請指教。」',
  first: '林默：「二連斬！兩劍都要擋。」',
  sweep: '林默：「橫掃擋不住，往後退！」',
  winded: '周翊喘不過氣來了。這時一擊能把他推得很遠。',
  sand: '黃土飛起！看台一片噓聲，城牆上的衛兵皺起眉頭。',
  honorable: '林默：「打得很漂亮！你是正面贏的，大家都看到了。今晚守秩軍和商會都會來找你。」',
  tactical: '林默：「你很聰明，會用白線來贏。去灰石旅宿找白小滿聊聊吧。」',
  dirty: '衛兵：「沒犯規，但我記住你的臉了。」人群裡，有人朝你點了點頭。',
  lostHp: '林默：「你的血量剩三成，這場輸了。直刺和連斬可以擋，橫掃要往後退。隨時可以再來。」',
  lostOut: '林默：「你踩出白線了。下次也要注意腳下。隨時可以再來。」',
  lostTime: '林默：「時間到了，這場算平手。休息一下，再比一場吧。」',
  away: '林默：「你的對手周翊不在。等他回來再說吧。」',
};
/** The words of the semi-final where they are not those of the final. */
export const SEMI_LINES = {
  begin: '石磊舉起木劍：「我力氣很大，你小心一點。」',
  lunge: '林默：「他要打過來了！等地上的橘色填滿，再彈反！」',
  first: '林默：「這次是兩劍，兩劍都要擋！」',
  winded: '石磊喘不過氣來了，快打！',
  won: '林默：「贏了！你進決賽了。休息一下，準備好了再跟我說一聲。」',
  lostHp: '林默：「你的血量剩三成，這場輸了。不要急，等地上的橘色填滿再彈反。隨時可以再來。」',
};
/** What is said about `key` in this round, or undefined. */
export const lineOf = (key, round = 'final') => (round === 'semi' ? SEMI_LINES[key] : undefined) ?? DUEL_LINES[key];
export const endLine = ({ win, by, outcome }, round = 'final') => lineOf(win ? (round === 'semi' ? 'won' : outcome) : { hp: 'lostHp', out: 'lostOut', time: 'lostTime' }[by], round);
