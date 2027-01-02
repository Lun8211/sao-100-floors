/**
 * A player on foot on Floor 31. LINK START puts them in front of the teleport gate; from there they can walk through the
 * town gates, the slum, the forest, the mine and up to the citadel, and enter every door they can reach.
 * The ground comes from walk-ground.bin outdoors and is measured on the spot indoors.
 */
import * as THREE from 'three';
import { loadKiritoAvatar } from '../../shared/avatar/kirito-rig.js';
import { createSwordPlay, createTrainingSword, SKILL_TIMES } from './sword-skills.js';
import { createGround, loadGround } from './walk-ground.js';
import { LIN_MO } from './world-engine.js';
import { browserVibrate, createFeel } from '../../shared/feel/feel.js';
import { createDrainQuest } from './quests/drain-quest.js';
import { createIronQuest, MENTORED } from './quests/iron-quest.js';
import { createDuel, DUEL_LINES, endLine, lineOf, OPPONENTS } from './quests/duel.js';
import { createDuelStage } from './quests/duel-stage.js';
import { ROUNDS } from './quests/tournament.js';
import { awardAt, awardShots, mood, PLACES as STAND } from './quests/award.js';
import { createListBoard, LIST_BOARD } from './quests/list-board.js';
import { createAwardStage } from './quests/award-stage.js';
import { createTrophy } from './quests/trophy.js';
import { followed, goalsOf, nextRoom, onScreen } from './quests/goals.js';
import { createMarks } from './quests/marks-view.js';
import { createPatience, restOf, whereTo } from './quests/way-help.js';
import { searchPath, smoothPath } from './walk-path.js';
import { createGuide, FILM_TIME, filmAt, GUIDE_LINES, INN_AT, innShotAt, MEET, readingTime, wordsOf } from './quests/arrival.js';
import { createFootShadow, createWalker } from './quests/walker.js';
import { strideOf, walkPose } from './quests/moves.js';
import { createNight, PRIZE } from './quests/night-visit.js';
import { LIKED_BY, SIDES } from './quests/factions.js';
import { CAMP_REACH, CAMP_REST, lodgingOfRoom, MEETING } from './quests/lodging.js';
import { BACK, GATE_LINES, gateFor, goesIn, GUARDS, HOST, PASS, visitPrompt } from './quests/castle-gate.js';
import { createFireGlow } from './assets/landscape/night-camp.js';
import { NOTICES, turnTo } from './quests/notices.js';
import { BOARD } from './rooms/notice-board.js';
import { PLACES } from './rooms/guest-room.js';
import { RUIN_STEPS } from './assets/architecture/slum-ruin.js';
import { bellAnswered, bridgeLabel } from './assets/architecture/drawbridge-lift.js';

function disposeObjectResources(root) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  root.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    object.skeleton?.dispose();   // its bone texture
    const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of objectMaterials) {
      if (!material || materials.has(material)) continue;
      materials.add(material);
      for (const value of Object.values(material)) {
        if (value?.isTexture) textures.add(value);
      }
    }
  });
  for (const texture of textures) texture.dispose();
  for (const material of materials) material.dispose();
  for (const geometry of geometries) geometry.dispose();
}

// The shared player (docs/shared/avatar) with the body of floor 1: the shared movements were made for its bones, and the coat covers the legs.
const PLAYER = { form: 'relaxed', weaponPreset: null, offhandPreset: null };
const GROUND_URL = new URL('./walk-ground.bin', import.meta.url);
const WALK_SPEED = 4;
const RUN_SPEED = 7.5;
/** Where the camera stands. `eye`: the height it looks at, above the feet. Walking: a little over the head, so that the player stands below the middle and the
 * way ahead is free. In a duel: lower and nearer, and it looks at a point between the two (`lead`: that share of the way to the opponent, `most` metres at most);
 * it goes back when they part (`apart` metres for each metre between them). `fov`: degrees, wide enough for the walls beside a lane. */
const CAMERA = { outdoors: 5.2, room: 2.9, near: 0.95, pitch: [-0.35, 1.15], eye: 1.8, eyeRoom: 1.5, fov: 50, leastWide: 40 };
const DUEL_CAMERA = { pitch: 0.17, eye: 1.25, reach: 3.95, apart: 0.3, most: 1.2, lead: 0.3, shoulder: 0.35 };
/** The first seconds of a duel: from the side with both in the picture, then round behind the player before it begins. `side`: radians further round than in the fight;
 * `hold`: seconds before it swings, `swing`: how long that takes, together less than the countdown of duel.js. */
const OPENING = { side: 1.1, pitch: 0.05, eye: 1.05, reach: 5.3, hold: 0.7, swing: 1.8 };
const OFF_INN = [-2.6, -2.05];   // radians his body stands off the inn while he shows it: toward the camera, then half toward the inn
const REFEREE = { x: -7.9, z: 0.3 };   // where Lin Mo stands meanwhile, west of the ring: out of the way of the camera, which comes from the east
const FREE_LOOK = 1500;          // ms the camera is left alone after the player has turned it
const FREE_LOOK_DUEL = 500;      // the same in a duel, where a click to strike easily turns it a little
const FOLLOW = 0.7;              // radians per second at most that the camera swings round behind whoever walks sideways
const CIRCLE = 3;                // radians per second at most that it goes along at once with a player who circles the opponent; the rest comes softly
const STOP = { hurt: 0.09, parried: 0.1, turned: 0.05, hit: 0.04, blocked: 0.03 };   // seconds both hold still when a blow lands
const PERSON_RADIUS = 0.3;
const BESIDE = 0.42;             // how far the camera stands to the side while two people talk or fight, radians
const CLOSE = 0.3;               // so much more in a duel when they are within reach, else the player hides the opponent
const DOOR_REACH = 1.7;          // metres from the spot in front of a door
const CALLS_FROM = 6;            // metres: from there Lin Mo asks the winner by himself
const TALK_REACH = 2.4;
const INDOORS = new Set(['black-market', 'boss-sanctum', 'trap-corridor']);   // markers of places one is not in while standing outside
const PLACE_REACH = 30;          // the name of the nearest landmark is shown within this distance
const ASK_THERE = { x: 0, y: GUARDS[0].y, z: GUARDS[0].z + 1.1 };   // before the two guards

/**
 * Callbacks: onStateChange(state), onDialogue(text), onAction(label), onMenu(page), onPrompt({ kind, zh, en, press } | null),
 * onPlace(landmark | null, room | null). `isMenuOpen()` stops the controls; `behindFade(change)` runs `change` while the screen
 * is dark; `mayEnter(door, from)` returns false (and says why) when a door stays shut; `doorLocks()`: do
 * the conditions of the floor's doors hold? `skills`: { readSlot(code) } of the shared quick bar; onSkill(id | null).
 * `film`: show the opening film first; `playerName`: whom it welcomes; onFilm({ text, dark, horn } | null) draws its words; onDuel(...) draws the trial of swords.
 * onChoice({ text, options: [{ text, note }] } | null) asks for an answer, which comes back by choose(n); onKnock('door' | 'window') is a sound.
 * onBoard({ n, seen, spots } | null) shows notice `n`; `spots` (once the camera stands still) = where the papers are on the screen; boardSpace() = the part of the screen that is free for them.
 * onList({ round } | null) shows the last eight and who comes next; closeList(true) begins the bout. onFilm also gets { result: { col } } and { crowd: 1 | -1 } at the end of the trial.
 * onWay({ x, y, turn, edge, far, plain } | null): where on the screen the arrow to the next goal stands, every frame; waySpace() = the pixels it may use.
 * onMap({ x, z, heading, yaw, far, way, asked, goals } | null): the small map, every frame, null where there is none; miniMap() = is it switched on?; onTip({ title, text, where }): a new goal, or help.
 * `saved`: { world, col } of quests/progress.js, where the player goes on; onKeep(state, { spend, won }): the floor has changed, keep it.
 * `calm()`: does the player want little motion? Then the film has no camera flights either.
 */
export async function startFloor31Game(viewer, {
  onStateChange, onDialogue, onAction, onMenu, onPrompt, onPlace, onDuel, onFilm, onChoice, onKnock, onBoard, boardSpace, onList, onWay, waySpace, onMap, onTip, miniMap, touchScreen, film: filmFirst, saved, onKeep, playerName, isMenuOpen, behindFade, mayEnter, doorLocks, hasFlag, skills, onSkill, calm,
} = {}) {
  const { contract } = await viewer.ready;
  const camera = viewer.getCamera();
  const controls = viewer.getControls();
  const canvas = viewer.getRenderer().domElement;
  const phone = window.matchMedia('(pointer: coarse)').matches;
  const [avatar, town, guideBody, firstStage] = await Promise.all([loadKiritoAvatar(PLAYER), loadGround(GROUND_URL),
    createWalker('traveller', { coat: 0x2f5fa8 }), filmFirst ? createDuelStage(createTrainingSword, LIN_MO.y, { camera, phone, calm }) : null]);
  if (!avatar?.group || !avatar.rightHandSocket) throw new Error('The shared player model did not load.');
  const doors = viewer.getDoors().map((door) => ({ ...door, spot: town.near(door.x + door.out[0] * 0.9, door.z + door.out[1] * 0.9, door.y, 1.2) })).filter((door) => door.spot);
  // The old drain has no door outdoors: one comes and goes through the black market or the sanctum.
  const market = doors.find((door) => door.room === 'black-market');
  if (market) doors.push({ ...market, room: 'sluice-tunnel', variant: 0, name_zh: '舊排水道：泄洪鐵閘', name_en: 'Old Drain: Sluice Gate', inner: true });
  // The inn has a hall, a corridor upstairs and the player's room there, see quests/night-visit.js.
  const inn = doors.find((door) => door.room === 'greystone-inn'); const upstairs = { ...inn, room: 'guest-room', variant: 0, name_zh: '灰石旅宿：客房', name_en: 'Greystone Inn: Guest Room', inner: true };
  const landing = { ...inn, room: 'inn-upstairs', variant: 0, name_zh: '灰石旅宿：二樓', name_en: 'Greystone Inn: Upstairs', inner: true };
  // While the drawbridge is not down, nobody walks on it.
  const bridge = viewer.getDrawbridge();
  bridge.onChange = () => town.setGap(bridge.lift.passable ? null : bridge.zone);
  bridge.onChange();
  const places = contract.map.markers.filter((mark) => mark.world && !INDOORS.has(mark.id));
  const plaza = contract.map.markers.find((mark) => mark.id === 'teleport-plaza').world;

  // `round`: 'semi' or 'final', which bout of the trial comes next; `goals`: what quests/goals.js says, for the map and the journal
  // `faction`: the side that likes how the player has won; `joined`: the one they have joined, 'Order', 'Neutral', 'Black Market' or null; `considering`: those they think about
  // `col`: the player's money; `earned`: has there ever been any?
  const state = { morality: 0, col: 0, earned: false, faction: null, outcome: null, round: 'semi', goals: [], night: 'idle', side: null, terms: 'basic', joined: null, considering: [], lodging: null, goal: '', linmoSeen: false, lastAction: 'Arrived', quest: 'available', ironworks: 'available' };
  const past = saved?.world ?? {}; Object.assign(state, { col: saved?.col ?? 0, earned: !!saved?.col || !!past.outcome, morality: past.karma ?? 0, outcome: past.outcome ?? null, faction: LIKED_BY[past.outcome] ?? null, round: past.round ?? 'semi', linmoSeen: !!past.signed });
  const drain = createDrainQuest({ locked: () => !!doorLocks?.(), mayTake: () => state.morality <= -20 || state.outcome === 'dirty', saved: past.drain });

  const iron = createIronQuest({ locked: () => !!doorLocks?.(), mentored: () => !!hasFlag?.(MENTORED), karma: () => state.morality, saved: past.iron });
  state.quest = drain.stage; state.ironworks = iron.stage;
  const night = createNight({ outcome: () => state.outcome, karma: () => state.morality, caseOpen: () => iron.stage === 'truth', tunnel: () => drain.stage !== 'available', purse: () => state.col, where: whereToSleep, saved: past.night });
  /** The place to sleep in which the player is now, see quests/lodging.js. */
  function whereToSleep() { if (room) return lodgingOfRoom(room.door.room); return Math.hypot(position.x - CAMP_REST.x, position.z - CAMP_REST.z) < (night.dark ? CAMP_REACH : TALK_REACH) && Math.abs(position.y - CAMP_REST.y) < 1.5 ? 'camp' : null; }
  const questOf = (step) => (night.has(step) ? night : iron.has(step) ? iron : drain);
  let duel = null;               // the trial while it is fought, see quests/duel.js
  let stage = firstStage;        // what one sees of it; loaded for the film or the first bout
  let duelOver = 0;
  let award = null;              // the film of the trophy, see quests/award.js: { shots, t, outcome, made }
  // Zhou Yi is where his quest needs him; nobody walks through those who are there.
  const listBoard = createListBoard(); const across = [-0.8, 0, 0.8].map((s) => ({ x: LIST_BOARD.x + Math.cos(LIST_BOARD.yaw) * s, y: LIST_BOARD.y, z: LIST_BOARD.z - Math.sin(LIST_BOARD.yaw) * s, radius: 0.42 }));
  const standing = () => [...viewer.getPeople().map(({ x, y, z }) => ({ x, y, z, radius: PERSON_RADIUS })), ...across];   // what is not in the walking map
  function placeZhou() {
    for (const at of ['arena', 'ruin']) viewer.showPeople(`zhou-${at}`, iron.zhou === at && !((award || (duel && state.round === 'final')) && at === 'arena'));
    viewer.showPeople('arena_floor', !duel && !award); viewer.showPeople('arena_line', !!duel || !!award);
    town.setPeople(standing());
  }
  placeZhou();
  // Lin Mo walks: he is not one of the crowd while somebody plays.
  viewer.showPeople('linmo', false); town.setPeople(standing());
  const guide = createGuide({ start: town.near(MEET.x, MEET.z, 0.1, 2), place: LIN_MO, go: town.move, there: past.met });
  viewer.getScene().add(guideBody.group);

  const player = avatar.group;
  player.name = 'floor31_player';
  const sword = createTrainingSword();
  player.traverse((object) => { if (object.isMesh) object.castShadow = false; });
  const feel = createFeel({ vibrate: phone ? browserVibrate() : null });   // the floor shakes under heavy machines
  const play = createSwordPlay({ avatar, sword, camera, phone, onSkill, calm });
  const footShadow = createFootShadow();
  player.add(footShadow);

  const at = town.near(plaza[0], plaza[2] + 6.6, 0.1, 3);   // in front of the steps, facing the gate and the town behind it
  const position = { x: at.x, y: at.y, z: at.z };
  let ground = town;
  let room = null;               // { interior, door } while indoors
  let busy = false;              // walking through a door
  const look = { yaw: 0, pitch: 0.12, distance: CAMERA.outdoors };
  let turnedAt = -Infinity;      // when the player last turned the camera
  const seesFree = () => !!drag?.moved || performance.now() - turnedAt < (duel ? FREE_LOOK_DUEL : FREE_LOOK);
  let heading = Math.PI;         // the way the player faces: 0 = +Z (south), PI = north; the camera at yaw 0 stands south of them
  const marks = createMarks();
  await Promise.all([player, play.stage, guideBody.group, marks.group, listBoard.group, firstStage?.group].filter(Boolean).map(viewer.prepare));
  viewer.getScene().add(player, play.stage, marks.group, listBoard.group); play.warm();

  const movement = new Set();
  const held = { run: false };
  const timer = new THREE.Timer();
  const step = new THREE.Vector3();
  const focus = new THREE.Vector3();
  const wanted = new THREE.Vector3();
  const dodgeWay = new THREE.Vector3();
  let disposed = false;
  let dodgeUntil = 0;
  let walkPhase = 0;
  let pace = 0;
  let target = null;             // what F does here
  let place = null;
  let nextLook = 0;

  const emitState = () => { findGoals(); listBoard.show(state.round, !!state.outcome, playerName); Object.assign(state, { night: night.stage, side: night.side, terms: night.side ? night.sides.termsOf(night.side) : 'basic', joined: night.sides.code, considering: night.sides.codes, lodging: night.lodging, boughtNews: night.bought, goal: aimed?.text ?? '' }); onStateChange?.({ ...state }); keep(); };
  /** Everything of this floor that lasts goes to the shared save as soon as it changes; what is paid goes with what it was paid for. */
  let owed = { spend: 0, won: false };
  function keep() { const money = owed; owed = { spend: 0, won: false }; onKeep?.({ karma: state.morality, met: guide.me.mode === 'host', signed: state.linmoSeen, outcome: state.outcome, round: state.round, night: night.save(), iron: iron.save(), drain: drain.save(), read: [...seen] }, money); }
  function setAction(label) {
    state.lastAction = label;
    onAction?.(label);
    emitState();
  }

  function attack() {
    if (disposed || busy || night.occupied || !play.free || (duel && !duel.strike())) return;
    if (duel) faceFoe();
    play.cut(); setAction('Trial strike'); strikeFoe();
  }
  function parry() {
    if (disposed || busy || night.occupied || !play.free || (duel && !duel.parry())) return;
    if (duel) faceFoe();
    play.parry(); setAction('Parry ready');
  }
  // The assassin of the trap corridor is open to a blow after a thrust that missed.
  function strikeFoe() { if (room?.interior.machine?.strike?.(position, heading)) { setAction('Assassin felled'); onDialogue?.('擊倒刺客！面具下傳來夜鴉的暗號聲。 The assassin is down. Nightcrow knows you are coming.'); } }
  // In the trial a sword skill hits harder than a cut, but whoever uses one can neither walk nor parry until its stiffness is over.
  function useSkill(id) {
    if (disposed || busy || night.occupied || !SKILL_TIMES[id] || isMenuOpen?.() || !play.free || (duel && !duel.strike(SKILL_TIMES[id]))) return false;
    if (duel) faceFoe();
    play.skill(id); setAction(['Horizontal', 'Slant', 'Vertical'][id]); strikeFoe();
    return true;
  }
  // Where the held keys point, seen from the camera; false = standing still.
  function readKeys(out) {
    const ahead = (movement.has('move.forward') ? 1 : 0) - (movement.has('move.back') ? 1 : 0);
    const aside = (movement.has('move.right') ? 1 : 0) - (movement.has('move.left') ? 1 : 0);
    if (!ahead && !aside) return false;
    // in a duel "forward" is toward the opponent, whichever way the camera looks
    const facing = duel ? Math.atan2(position.x - duel.foe.x, position.z - duel.foe.z) : look.yaw;
    const sin = Math.sin(facing); const cos = Math.cos(facing);
    out.set(-sin * ahead + cos * aside, 0, -cos * ahead - sin * aside).normalize();
    return true;
  }
  function dodge() {
    if (disposed || busy || performance.now() < dodgeUntil || !play.dodge()) return;
    dodgeUntil = performance.now() + 300; duel?.dodge();
    if (!readKeys(dodgeWay)) dodgeWay.set(Math.sin(heading), 0, Math.cos(heading));
    setAction('Dodge');
  }

  function guideSays(events) {
    for (const e of events) {
      if (e.type === 'say') onDialogue?.(e.text);
      else if (e.type === 'show') startHero();
      else if (e.type === 'alone') onDialogue?.(GUIDE_LINES.alone);
      else if (e.type === 'there' && Math.hypot(position.x - guide.me.x, position.z - guide.me.z) < 8) talkToLinMo();
    }
    if (events.length) nextLook = 0;
  }
  let guideSteps = 0;
  let facing = 0;                // seconds the camera still swings round to him
  function moveGuide(dt) {
    const { me } = guide;
    const before = me.mode;
    if (!duel && !busy) guideSays(guide.tick(dt, position));
    if (me.mode === 'talk' && before === 'come') facing = 1.2;
    // whoever stands still while he speaks looks at him, and the camera shows both
    if ((me.mode === 'talk' || me.mode === 'ask') && pace < 0.25 && !movement.size && !busy) {
      const yaw = Math.atan2(me.x - position.x, me.z - position.z); const ease = (from, to, rate) => { const d = to - from; return from + Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * rate); };
      if (Math.hypot(me.x - position.x, me.z - position.z) < 4) heading = ease(heading, yaw, 6);
      if (drag) facing = 0; else if (facing > 0) { facing -= dt; look.yaw = ease(look.yaw, yaw + Math.PI + BESIDE, 4); }
    }
    guideSteps += me.pace * dt * (me.pace > 2.6 ? 2.2 : strideOf(me.pace));
    guideBody.group.position.set(me.x, guideBody.group.position.y + (me.y - guideBody.group.position.y) * (Math.abs(me.y - guideBody.group.position.y) > 1.2 ? 1 : Math.min(1, dt * 16)), me.z);
    guideBody.group.rotation.y = me.yaw;
    walkPose(guideBody, { pace: me.pace, phase: guideSteps, time: timer.getElapsed(), run: Math.min(1, me.pace / RUN_SPEED) });
    if (hero !== null) lookAtInn();
    // nobody walks through him
    const dx = position.x - me.x; const dz = position.z - me.z; const d = Math.hypot(dx, dz);
    if (d > 1e-3 && d < 0.6 && Math.abs(position.y - me.y) < 1.5) ground.move(position, (dx / d) * (0.6 - d), (dz / d) * (0.6 - d));
  }

  let asked = 0;                 // how often the winner has spoken to him
  function talkToLinMo() {
    if (night.free && (!night.lodging || asked++ % 2 === 0)) { runNight(night.use('linmo')); return; }   // where to sleep first, then his other news
    const more = state.linmoSeen && iron.linMo();
    state.linmoSeen = true;
    setAction('Lin Mo dialogue');
    onDialogue?.(more || (state.outcome ? DUEL_LINES[state.outcome] : state.round === 'final' ? lineOf('won', 'semi') : DUEL_LINES.offer));
  }

  // ---------- the trial of swords ----------

  const said = (line) => onDialogue?.(line);
  function faceFoe() { heading = Math.atan2(duel.foe.x - position.x, duel.foe.z - position.z); }
  async function loadStage(who = 'traveller') { if (stage) { await stage.cast(who); await viewer.prepare(stage.group); } else { const made = await createDuelStage(createTrainingSword, LIN_MO.y, { camera, phone, calm }); await made.cast(who); await viewer.prepare(made.group); stage = made; } }
  const opponentThere = () => iron.zhou === 'arena';
  function startDuel() {
    if (state.outcome || duel || award) return;
    const final = state.round === 'final'; const foe = OPPONENTS[ROUNDS[state.round].foe];
    if (final && !opponentThere()) { said(DUEL_LINES.away); return; }
    goThrough(async () => {
      await loadStage(foe.who);
      if (disposed) return;
      if (final) loadAward();
      duel = createDuel(Math.random, foe); duelOver = 0; hold = 0; stage.clear();
      viewer.getScene().add(stage.group); placeZhou();
      const spot = town.near(duel.me.x, duel.me.z, LIN_MO.y, 1);
      Object.assign(position, spot); heading = Math.PI; look.yaw = BESIDE; look.pitch = DUEL_CAMERA.pitch + 0.2 * (1 - wide()); look.distance = DUEL_CAMERA.reach; turnedAt = -Infinity;
      guide.watch({ ...town.near(REFEREE.x, REFEREE.z, LIN_MO.y, 1), yaw: Math.PI / 2 });
      opening = calm?.() ? 0 : 1; swung = 0; broad = THREE.MathUtils.smoothstep(camera.aspect, 1, 1.7); fight = 1; lead.x = lead.z = 0; apart = Math.hypot(position.x - duel.foe.x, position.z - duel.foe.z); settled = false;
      dodgeUntil = 0; play.clear(); setAction('Trial of swords'); tellDuel();
    });
  }
  const tellDuel = () => onDuel?.(duel && { round: state.round, who: duel.who, me: duel.me.hp, foe: duel.foe.hp, stamina: Math.max(0, duel.foe.stamina), left: duel.left, clock: duel.clock, mode: duel.foe.mode, result: duel.result });
  function endDuel() {
    const { result } = duel; duel = null; stage.group.removeFromParent(); placeZhou(); tellDuel(); nextLook = 0;
    if (!result.win) setAction('Trial lost');
    else if (state.round === 'final') startAward(result.outcome);
    else { state.round = 'final'; setAction('Semi-final won'); openList(); }
  }
  // The last eight: shown before each bout and after the first one, see quests/tournament.js.
  let list = false;
  function openList() { if (duel || state.outcome) return; list = true; busy = true; movement.clear(); setTarget(null); play.clear(); onList?.({ round: state.round }); }
  /** `go`: on to the bout. */
  function closeList(go = false) { if (!list) return; list = false; busy = false; onList?.(null); nextLook = performance.now() + 300; if (go) startDuel(); }
  const ATTACK_NAMES = new Set(['lunge', 'first', 'second', 'sweep']);
  const warned = new Set();      // the attacks Lin Mo has called out already
  let hold = 0;                  // seconds until both move again after a blow
  /** Whoever circles the opponent takes the camera along at once; easing alone would always be behind. Steps of the opponent do not count: they are followed softly. */
  const was = { x: 0, z: 0 };    // where the player stood in the last frame
  function followCircle(dt) {
    const { x, z } = duel.foe; const turn = Math.atan2(position.x - x, position.z - z) - Math.atan2(was.x - x, was.z - z);
    look.yaw += THREE.MathUtils.clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -CIRCLE * dt, CIRCLE * dt);
  }
  function runDuel(dt) {
    const still = hold > 0; if (still) hold -= dt;
    for (const e of still ? [] : duel.tick(dt, position)) {
      stage.event(e.type, position, duel.foe);
      if (STOP[e.type] && !calm?.()) { hold = STOP[e.type]; feel.setReducedMotion(false); feel.emit({ hurt: 'hurt', parried: 'heavy' }[e.type] ?? 'hit'); }
      if (e.push) ground.move(position, ...e.push);
      if (e.type === 'sand') stage.throwDust(position.x, position.z, [Math.sin(heading), Math.cos(heading)]);
      else if (e.type === 'blocked' || e.type === 'parried' || e.type === 'hit') stage.throwDust((position.x + duel.foe.x) / 2, (position.z + duel.foe.z) / 2, [0, 0], e.type === 'parried' ? 34 : 14);
      if (e.type === 'end') { duelOver = 1.8; movement.clear(); if (!(e.win && state.round === 'final')) said(endLine(e, state.round)); } else if (lineOf(e.type, state.round) && !ATTACK_NAMES.has(e.type)) said(lineOf(e.type, state.round));   // the words about the winner come after the trophy
      if (e.type === 'turned') play.readyAgain();
      if (e.type === 'windup' && lineOf(e.attack, state.round) && !warned.has(e.attack)) { warned.add(e.attack); said(lineOf(e.attack, state.round)); }   // Lin Mo calls it out the first time
      onDuel?.({ event: e.type, n: e.n });
    }
    // nobody walks through him
    const dx = position.x - duel.foe.x; const dz = position.z - duel.foe.z; const d = Math.hypot(dx, dz); if (d > 1e-3 && d < 0.7) ground.move(position, (dx / d) * (0.7 - d), (dz / d) * (0.7 - d));
    // the camera stays behind the player and to his right, so that he does not hide the opponent; whoever turns it keeps it for a moment
    if (!seesFree() && !duel.result) { followCircle(dt); const turn = Math.atan2(position.x - duel.foe.x, position.z - duel.foe.z) + (BESIDE + CLOSE * THREE.MathUtils.smoothstep(3.4 - apart, 0, 1.6)) * Math.max(0.75, wide()) - look.yaw; look.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 3); }
    stage.update(dt, duel, still); tellDuel();
    if (duelOver > 0 && (duelOver -= dt) <= 0) endDuel();
  }
  let later = null;              // a line that waits until the one before has been read: { text, left }
  /** What a win means: karma and the flag of links.js. Which side it brings to the player's door is in night-visit.js. */
  function settleTrial(outcome) {
    const choices = {
      honorable: { morality: 20 },
      tactical: { morality: 0 },
      dirty: { morality: -25 },
    };
    if (disposed || state.outcome || !Object.hasOwn(choices, outcome)) return false;
    const { morality } = choices[outcome];
    Object.assign(state, { outcome, faction: LIKED_BY[outcome], col: state.col + PRIZE, earned: true, morality: THREE.MathUtils.clamp(state.morality + morality, -100, 100) });   // on top of what the quests did
    owed.won = true; setAction(`${outcome} trial outcome`);
    return true;
  }

  // ---------- the trophy, see quests/award.js ----------

  // Light of the player's own for the close pictures of the film, as the walkers have it in `fill`.
  const skins = new Set(); player.traverse(({ material }) => { for (const one of [material].flat()) if (one?.map && one.emissive && !one.emissiveMap) skins.add(one); });
  function glowOf(v) { for (const skin of skins) skin.emissive.setScalar(v); }
  for (const skin of skins) { skin.emissiveMap = skin.map; skin.emissiveIntensity = 1; skin.needsUpdate = true; } glowOf(0);
  let awardStage = null;         // a promise of it, begun with the final, so that nobody waits for it afterwards
  function loadAward() { awardStage ??= createAwardStage({ avatar, guide: guideBody, loser: stage.rig }).then(async (made) => { await viewer.prepare(made.group); return made; }); awardStage.catch(() => { awardStage = null; }); }
  function startAward(outcome) {
    if (disposed) return;
    loadAward();
    goThrough(async () => {
      const made = await awardStage.catch((error) => { console.warn('Floor 31: no film of the trophy.', error); return null; });
      if (disposed) return;
      if (!made) { crowned(outcome); return; }
      award = { made, outcome, t: 0, shots: awardShots(outcome, playerName), shot: null }; placeZhou();
      made.group.add(stage.rig.group); stage.rig.group.visible = true; viewer.getScene().add(made.group); Object.assign(position, { x: STAND.me.x, y: STAND.me.y, z: STAND.me.z }); heading = STAND.me.yaw; play.clear(); play.rest(); glowOf(0.16);
      made.shade = 0.35 + 0.65 * Math.min(1, viewer.getScene().environmentIntensity ?? 1); guideBody.fill.value = 0.1; viewer.cheer(mood(outcome) > 0 && !calm?.() ? 1 : 0);
      runAward(0);
    });
  }
  function runAward(dt) {
    award.t += dt; const now = awardAt(award.shots, award.t);
    if (!now) { endAward(); return; }
    const { shot, dark } = now; const still = !!calm?.(); const k = still ? 1 : now.k; const { me } = STAND; const cut = award.shot !== shot; award.shot = shot;
    player.position.set(me.x, me.y, me.z); player.rotation.y = shot.yaw ?? me.yaw; player.visible = true; guideBody.group.visible = true; player.updateMatrixWorld(true);
    award.made.update(dt, now, award.outcome, still);
    eye.fromArray(shot.from[0]).lerp(point.fromArray(shot.to[0]), k); aim.fromArray(shot.from[1]).lerp(point.fromArray(shot.to[1]), k);
    setFov(Math.max(shot.fov, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(shot.wide / 2)) / camera.aspect))));
    camera.position.copy(eye); camera.lookAt(aim); controls.target.copy(aim); viewer.setCovered(ground.covered(eye));
    onFilm?.({ text: shot.text, dark, horn: cut && shot.id === 'name', crowd: cut && (shot.id === 'name' || shot.id === 'raise') ? mood(award.outcome) : 0, result: shot.id === 'raise' ? { col: PRIZE, outcome: award.outcome } : null });
  }
  function endAward() {
    if (!award) return;
    const { made, outcome } = award; award = null; busy = false; awardStage = null; viewer.cheer(0); guideBody.fill.value = 0; glowOf(0); made.end();
    stage.group.add(stage.rig.group); made.group.removeFromParent(); made.own.forEach(disposeObjectResources); placeZhou();
    Object.assign(position, town.near(0.6, 4.4, LIN_MO.y, 1) ?? position); heading = Math.atan2(LIN_MO.x - position.x, LIN_MO.z - position.z); look.yaw = heading + Math.PI + BESIDE; look.pitch = 0.12; turnedAt = -Infinity; settled = false; setFov(null);
    onFilm?.(null); crowned(outcome);
  }
  /** The champion: the prize, then what the winner hears, then the way to the inn. */
  function crowned(outcome) { if (!settleTrial(outcome)) return; const words = DUEL_LINES[outcome]; said(words); later = { left: readingTime(words) + 0.2 }; nextLook = 0; }

  // ---------- who has something for the player, and where to go: quests/goals.js ----------

  let goals = []; let aimed = null; let choice = null;   // the goal the arrow follows; the one the player has chosen
  let sees = false;              // is the mark of that goal in plain sight?
  /** Once in a while: what is there to do now? Returns whether the words have changed. */
  function findGoals() {
    const { me } = guide; const before = aimed?.text; const taken = new Set(goals.filter(({ sign }) => sign === '?').map(({ id }) => id));
    goals = goalsOf({ guide: me, met: state.linmoSeen, outcome: state.outcome, round: state.round, night, iron, drain, spots: RUIN_STEPS });
    for (const { id, sign } of goals) if (!id.startsWith('main') && sign === '?' && !taken.has(id)) choice = id;   // a quest just taken is the one the player wants
    if (!goals.some(({ id, sign }) => id === choice && sign === '?')) choice = choice === 'main' ? 'main' : null;
    aimed = followed(goals, choice); if (aimed) { const spot = spotOf(aimed); sees = !!spot?.head && Math.hypot(spot.x - position.x, spot.z - position.z) < 28 && ground.sight(camera.position, { x: spot.x, y: spot.y + 2.2, z: spot.z }) === 1; }
    state.goals = goals.map((goal) => ({ id: goal.id, sign: goal.sign, title: goal.title, text: goal.text, secret: goal.secret, followed: goal === aimed, ...outdoorsAt(goal) }));
    return before !== aimed?.text;
  }
  const doorTo = (id) => doors.filter((door) => door.room === id && !door.inner).sort((a, b) => Math.hypot(a.x - position.x, a.z - position.z) - Math.hypot(b.x - position.x, b.z - position.z))[0];
  /** For the map: rooms are where their outdoor door is. */
  const byGuard = (id) => id === HOST.room && !atGate().open && position.z > GUARDS[0].z;   // one does not get to that door on one's own
  function outdoorsAt({ room: id, at: spot }) { if (!room && byGuard(id)) return ASK_THERE; if (id === null) return { x: spot.x, z: spot.z }; const door = doorTo(nextRoom(null, id)); return door ? { x: door.spot.x, z: door.spot.z } : { x: null, z: null }; }
  /** Where the player has to go next for this goal, in the place they are in: { x, y, z, head } or null. */
  function spotOf(goal) {
    const here = room ? room.door.room : null; const next = nextRoom(here, goal.room); const { steps = [], autos = [], ways = [], door: way, closed } = room?.interior ?? {};
    const step = (name) => steps.find((one) => one.step === name); const on = (spot) => spot && { x: spot.x, y: spot.y ?? (room ? position.y : 0), z: spot.z, head: false };
    if (next === undefined) return goal.head ? { ...goal.head, head: true } : on(goal.at ?? step(goal.step));
    if (!room) { if (byGuard(next)) return { ...ASK_THERE, head: false }; const to = doorTo(next); return to ? on(to.spot) : null; }
    return on(next === 'guest-room' ? step('room-3') : closed ? step('door') : autos.find(({ to }) => to === next) ?? (next === null ? way : ways.find(({ to }) => to === next)));
  }
  const onView = new THREE.Vector3(); const onBody = guideBody.group.position;   // where he is drawn: on steps that is softer than guide.me
  function showGoals(dt) {
    const quiet = !!duel || busy || film !== null || hero !== null || !!board || night.occupied || !!isMenuOpen?.();
    const here = room ? room.door.room : null; marks.update(dt, quiet && !(busy && !list && !board && film === null && hero === null && !award) ? [] : goals.filter(({ head, room: id }) => head && id === here).map((goal) => (goal.head === guide.me ? { sign: goal.sign, head: onBody, walks: guide.me.pace > 0.25 } : goal)), camera, !!calm?.());
    const spot = !quiet && aimed ? spotOf(aimed) : null; const far = spot ? Math.hypot(spot.x - position.x, spot.z - position.z) : 0;
    showMap(dt, quiet, spot, far);
    if (!spot || far < 3.2 || !(room || !miniMap?.() || pointing > 0 || far < MARK_WITHIN)) { onWay?.(null); return; }
    onView.set(spot.x, spot.y + (spot.head ? 2.95 : 1.5), spot.z).applyMatrix4(camera.matrixWorldInverse); const back = onView.z > -0.05; onView.applyMatrix4(camera.projectionMatrix);
    const { clientWidth: w, clientHeight: h } = canvas; const mark = { ...onScreen({ x: onView.x, y: onView.y, behind: back }, w, h, waySpace?.() ?? { left: 60, right: w - 60, top: 90, bottom: h - 160 }), far: Math.round(far), plain: sees };
    onWay?.(mark.edge && !room && miniMap?.() && pointing <= 0 ? null : mark);   // near by and out of sight: the map is enough
  }

  // ---------- the small map, see mini-map.js and quests/way-help.js ----------

  const MARK_WITHIN = 20;        // metres: from here on the goal itself is marked in the picture
  const patience = createPatience(); let route = null; let search = null; let pointing = 0;   // the way on the map; the one being looked for; seconds that the mark in the picture still stands
  let told = null; let telling = 0;   // the goal whose tip has been shown; seconds before the next one is shown
  /** Look for the way a little in every frame. The old one stays until the new one is there. */
  function findRoute(spot) {
    if (!search) search = { spot, steps: searchPath(ground, { ...position }, spot, { reach: spot.head ? 1.6 : 0.8, most: 900000 }) };
    const until = performance.now() + 4; do { const { done, value } = search.steps.next(); if (!done) continue; route = value ? { spot: search.spot, points: smoothPath(value, Infinity, 1).points } : null; search = null; return; } while (performance.now() < until);
  }
  function showMap(dt, quiet, spot, far) {
    if (pointing > 0) pointing -= dt;
    if (quiet || room) { search = null; if (room) route = null; onMap?.(null); if (quiet || !aimed) return; }
    if (aimed && told !== aimed.text) { told = aimed.text; telling = 0.8; if (!room) pointing = 6; route = search = null; }
    if (telling > 0 && !busy) { telling -= dt; if (telling <= 0 && aimed?.text) onTip?.({ title: aimed.title, text: aimed.text, where: spot && !room ? whereTo(position, spot) : '' }); }
    if (room) return;
    if (spot && patience.tick(dt, { key: aimed.text, far, walking: movement.size > 0 }) && !route) onTip?.({ title: '找不到路嗎？', text: touchScreen?.() ? '點地圖下面的距離，地圖上會畫出路線。' : '按 T，地圖上會畫出路線。', where: whereTo(position, spot) });
    if (route && spot) {
      const { points, off } = restOf(route.points, position); route.points = points; const moved = Math.hypot(route.spot.x - spot.x, route.spot.z - spot.z);
      if (search || off > 7 || moved > 6) findRoute(spot); if (far < 4) route = search = null;
    } else if (search && spot) findRoute(spot);
    onMap?.({ x: position.x, z: position.z, heading, yaw: look.yaw, far: spot ? Math.round(route ? Math.max(far, route.points.length - 1) : far) : null, way: route?.points ?? null, asked: !!(route || search), goals: state.goals.filter((one) => !one.secret && one.x !== null) });
  }
  /** T: the way on the small map, until one has arrived or presses it again; and the goal in the picture for some seconds. */
  function showWay() {
    if (busy || duel || night.occupied || isMenuOpen?.()) return false;
    findGoals(); const spot = aimed && spotOf(aimed);
    if (!spot) { onDialogue?.('現在沒有一定要去的地方。打開地圖，看看哪裡有「!」。'); return false; }
    if (Math.hypot(spot.x - position.x, spot.z - position.z) < 2) return false;
    patience.asked(); if (room) { onTip?.({ title: aimed.title, text: aimed.text, where: '' }); return true; }
    if (route || search) { route = search = null; pointing = 0; return true; }
    pointing = 6; findRoute(spot); return true;
  }

  // ---------- doors ----------

  function goThrough(change) {
    busy = true;
    movement.clear();
    setTarget(null);
    const done = () => (disposed ? undefined : change());
    Promise.resolve(behindFade ? behindFade(done) : done()).catch((error) => {
      console.error('Floor 31 door failed.', error);
      if (disposed) return;
      goOutside(room?.door);
    }).finally(() => { busy = !!award || list; });
  }
  // `door`: the outdoor door of that room; `from`: the room one comes from when two rooms join.
  function goInside(door, from = null) {
    const interior = viewer.openRoom(door.room, door.room === 'iron-store' && iron.stage === 'avenged' ? 1 : door.variant);
    if (!interior) return;
    room = { interior, door };
    ground = interior.measure();
    const entry = interior.ways.find((way) => way.to === from) ?? { ...interior.door, yaw: Math.PI };
    const spot = ground.near(entry.x, entry.z, entry.y ?? 0, 1.5);
    if (!spot) throw new Error(`No floor behind the door of ${door.room}.`);
    Object.assign(position, spot);
    heading = entry.yaw; look.yaw = heading + Math.PI; look.pitch = 0.2; look.distance = CAMERA.room;
    interior.machine?.setIntel(state.joined === 'Order');
    if (interior.machine && 'onSlam' in interior.machine) interior.machine.onSlam = ({ z, light }) => { const far = Math.abs(z - position.z); feel.setReducedMotion(!!calm?.()); if (far < 11 && !calm?.()) feel.emit(far < 5 && !light ? 'slam' : 'guard'); };
    if (interior.machine?.setSluice) {
      interior.machine.setSluice(drain.open, true); interior.machine.setStage(drain.stage);
      interior.machine.onClear = () => { if (room?.interior === interior) ground.setPeople(interior.obstacles()); };
      ground.setPeople(interior.obstacles());
    }
    if (interior.machine?.setQuest) { interior.machine.setQuest(iron); ground.setPeople(interior.obstacles()); }
    play.clear(); interior.scene.add(player, play.stage, marks.group);
    if (door === upstairs && state.outcome) { const cup = createTrophy(); cup.position.set(-2.55, 0.765, -0.66); cup.rotation.y = 1.2; interior.scene.add(cup); }   // on the table: it is theirs
    place = null;
    onPlace?.(null, door);
    return Promise.resolve(interior.machine?.ready).then(() => { if (room?.interior === interior) ground.setPeople(interior.obstacles()); return viewer.roomReady(); });
  }
  function goOutside(door) {
    if (room?.door === upstairs) runNight(night.leaveRoom());   // only when something went wrong up there
    viewer.closeRoom(); placeZhou();
    play.clear(); viewer.getScene().add(player, play.stage, marks.group);
    room = null; ground = town;
    const led = guest && !atGate().open && town.near(BACK.x, BACK.z, BACK.y, 1.5); guest = false;   // whoever has joined the Order meanwhile walks out into the citadel
    if (led) { Object.assign(position, led); heading = 0; look.yaw = Math.PI; onDialogue?.(GATE_LINES.back); } else if (door) {
      Object.assign(position, { x: door.spot.x, y: door.spot.y, z: door.spot.z });
      heading = Math.atan2(door.out[0], door.out[1]); look.yaw = heading + Math.PI;
    }
    look.pitch = 0.16; look.distance = 1.5; guests.clear();
    place = undefined; nextLook = 0;   // not null: the name of the room must go even where no landmark is near
  }

  // ---------- the night at the inn, see quests/night-visit.js ----------

  const guests = {               // whoever comes to the guest room; made while one goes up, so that nobody waits for them at the door
    ready: new Map(), now: null,
    load(side) { if (!this.ready.has(side)) this.ready.set(side, createWalker(SIDES[side].who)); return this.ready.get(side); },
    clear() { this.now = null; for (const made of this.ready.values()) made.then(({ group }) => { group.removeFromParent(); disposeObjectResources(group); }, () => {}); this.ready.clear(); },
  };
  /** The sky of the story changes in the dark: at the camp one would see it jump. */
  function setHour(next) {
    hour = next; const apply = () => { viewer.setStoryTime(hour); fireGlow.visible = hour === 'night' && night.lodging === 'camp'; glowOf(fireGlow.visible ? 0.16 : 0); };
    if (room || busy) apply(); else goThrough(apply);
  }
  const fireGlow = createFireGlow(); fireGlow.visible = false; viewer.getScene().add(fireGlow);
  /** Rest where one sleeps until it is dark; those who will come are made meanwhile. */
  function lieDown() { guests.clear(); for (const side of night.expected) guests.load(side).catch(() => {}); runNight(night.enterRoom()); }
  const meeting = (at) => (night.lodging === 'inn' ? PLACES[at] : MEETING[night.lodging]);
  const toRoom = (door, from, then) => goThrough(async () => { guests.clear(); await goInside(door, from); then?.(); });
  /** Do what the rules say. */
  function runNight(events) {
    for (const e of events) {
      if (e.type === 'say') onDialogue?.(e.text);
      else if (e.type === 'ask') { onChoice?.({ text: e.text, options: e.options }); play.clear(); }
      else if (e.type === 'answered') onChoice?.(null);
      else if (e.type === 'knock') onKnock?.(e.at);
      else if (e.type === 'joined') setAction(`Joined: ${SIDES[e.side].faction}`);
      else if (e.type === 'time') setHour(e.hour);
      else if (e.type === 'pay') { state.col -= e.col; owed.spend += e.col; }
      else if (e.type === 'work') doStep('messenger', drain);
      else if (e.type === 'board') openBoard();
      else if (e.type === 'upstairs') toRoom(upstairs, 'inn-upstairs', lieDown);
      else if (e.type === 'bed') goThrough(lieDown);
      else if (e.type === 'outside') { const { door } = room; goThrough(() => goOutside(door)); }
      else if (e.type === 'wake') { if (room) goThrough(() => guests.clear()); else guests.clear(); }
      else if (e.type === 'landing') toRoom(landing, 'guest-room', emitState);
      else if (e.type === 'downstairs') toRoom(inn, 'inn-upstairs', emitState);
      else if (e.type === 'open') letIn(e);
      else if (e.type === 'leave' && guests.now) { const inn = night.lodging === 'inn'; guests.now.way = (inn && guests.now.at === 'door') || !room ? [...meeting('door').way].reverse() : undefined; if (guests.now.way) machineOf()?.open?.('door', true); else goThrough(() => { guests.now?.body.group.removeFromParent(); guests.now = null; runNight(night.gone()); }); }
    }
    if (!events.length) return;
    emitState(); nextLook = 0;
  }
  /** A cut, as in a film: the player stands in the middle of the room and looks at the door that opens. */
  const machineOf = () => room?.interior.machine;
  function letIn({ side, at }) {
    goThrough(async () => {
      const body = await guests.load(side); if (disposed || whereToSleep() !== night.lodging) return;
      const { player: spot, way } = meeting(at); const end = way.at(-1); const scene = room ? room.interior.scene : viewer.getScene();
      Object.assign(position, ground.near(spot.x, spot.z, position.y, 0.8) ?? spot); player.position.set(position.x, position.y, position.z);
      heading = Math.atan2(end.x - position.x, end.z - position.z); look.yaw = heading + Math.PI + BESIDE; look.pitch = 0.12; look.distance = CAMERA.room; turnedAt = -Infinity;
      guests.now = { body, at, x: way[0].x, y: position.y, z: way[0].z, yaw: heading + Math.PI, pace: 0, steps: 0, way: way.slice(1) };
      machineOf()?.open?.(at, true); if (at === 'window') machineOf().dark(true);
      body.fill.value = room ? 0 : 0.24; if (room) scene.add(body.group); else await viewer.prepare(body.group); scene.add(body.group); moveGuest(0);
      if (room) await viewer.getRenderer().compileAsync(scene, camera).catch(() => {});
    });
  }
  function moveGuest(dt) {
    const guest = guests.now; if (!guest) return;
    if (!room) guest.y = town.near(guest.x, guest.z, guest.y, 0.6)?.y ?? guest.y;
    const turn = (yaw) => { const d = yaw - guest.yaw; guest.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 7); };
    guest.pace = 0;
    if (busy) { guest.body.group.position.set(guest.x, guest.y, guest.z); guest.body.group.rotation.y = guest.yaw; return; }   // still dark: only put them there
    if (guest.way?.length) {
      const [to] = guest.way; const dx = to.x - guest.x; const dz = to.z - guest.z; const d = Math.hypot(dx, dz); const far = Math.min(d, 1.5 * dt);
      if (d > 1e-3) { guest.x += (dx / d) * far; guest.z += (dz / d) * far; turn(Math.atan2(dx, dz)); guest.pace = 1.5; }
      if (d - far < 0.04) guest.way.shift();
    } else if (guest.way) {
      if (night.stage === 'visit' && !guest.came) { guest.way = undefined; guest.came = true; machineOf()?.open?.('door', false); runNight(night.arrived()); }
      else { guest.body.group.removeFromParent(); guests.now = null; machineOf()?.open?.('door', false); runNight(night.gone()); return; }
    } else turn(Math.atan2(position.x - guest.x, position.z - guest.z));
    guest.steps += guest.pace * dt * strideOf(guest.pace);
    guest.body.group.position.set(guest.x, guest.y, guest.z); guest.body.group.rotation.y = guest.yaw;
    guest.shown = (guest.shown ?? 0) + (guest.pace - (guest.shown ?? 0)) * Math.min(1, dt * 9); walkPose(guest.body, { pace: guest.shown, phase: guest.steps, time: timer.getElapsed() });
    // whoever is in the way steps aside; whoever stands still looks at the visitor
    const dx = position.x - guest.x; const dz = position.z - guest.z; const d = Math.hypot(dx, dz);
    if (d > 1e-3 && d < 0.6) ground.move(position, (dx / d) * (0.6 - d), (dz / d) * (0.6 - d));
    if (guest.came && pace < 0.25 && !movement.size && !busy && d > 0.1) { const to = Math.atan2(-dx, -dz) - heading; heading += Math.atan2(Math.sin(to), Math.cos(to)) * Math.min(1, dt * 5); }
  }
  /** Stairs: whoever walks on them goes on, without a key. */
  function takeStairs() {
    const flight = !busy && !night.occupied && room?.interior.autos.find(({ x, z, r }) => Math.hypot(position.x - x, position.z - z) < r); if (!flight) return;
    toRoom(flight.to === 'inn-upstairs' ? landing : inn, room.door.room, emitState);
  }

  // ---------- the notice board, see quests/notices.js and rooms/notice-board.js ----------

  let board = null;              // { n: the paper being read, t: 0 = the camera of a walk, 1 = in front of the board, closing, size }
  const seen = new Set(past.read);   // ids of the papers read so far
  function openBoard() { board = { n: 0, t: 0, closing: false, size: '' }; busy = true; movement.clear(); setTarget(null); readNotice(0); }
  function readNotice(n) {
    if (!board || board.closing || !NOTICES[n]) return;
    board.n = n; seen.add(NOTICES[n].id); night.read(NOTICES[n].clue); keep(); room.interior.machine.board.pick(n); board.size = '';
    onBoard?.({ n, seen: [...seen], spots: null });
  }
  /** Before the view goes back the page takes its words away. */
  function closeBoard() { if (!board || board.closing) return; board.closing = true; room.interior.machine.board.pick(-1); onBoard?.(null); }
  function endBoard() { if (!board) return; board = null; busy = false; camera.clearViewOffset(); setFov(null); nextLook = performance.now() + 300; }
  const spin = new THREE.Quaternion();
  function runBoard(dt) {
    const quick = calm?.() ? 1e3 : 1; board.t = THREE.MathUtils.clamp(board.t + (board.closing ? -dt * 2.6 : dt * 1.7) * quick, 0, 1);
    if (board.closing && board.t === 0) { endBoard(); return; }
    // from straight ahead, so near that the board fills the free part of the screen; the rest is a shift of the picture, no turn of the camera
    const { clientWidth: W, clientHeight: H } = canvas; const free = boardSpace?.() ?? { left: 0, top: 0, width: W, height: H };
    const tall = H / Math.min(free.width / BOARD.w, free.height / BOARD.h); const far = Math.min(2.6, tall / (2 * Math.tan(THREE.MathUtils.degToRad(20)))); const k = THREE.MathUtils.smootherstep(board.t, 0, 1);
    spin.copy(camera.quaternion); eye.set(BOARD.wall - 0.13 - far, BOARD.y + 0.09, BOARD.z); point.copy(camera.position); camera.position.copy(eye); camera.lookAt(BOARD.wall, eye.y, BOARD.z); camera.quaternion.slerpQuaternions(spin, camera.quaternion.clone(), k); camera.position.lerpVectors(point, eye, k);
    setFov(THREE.MathUtils.lerp(walkFov(), THREE.MathUtils.radToDeg(2 * Math.atan(tall / (2 * far))), k));
    camera.setViewOffset(W, H, (W / 2 - free.left - free.width / 2) * k, (H / 2 - free.top - free.height / 2) * k, W, H);
    player.visible = k < 0.35; camera.updateMatrixWorld();
    if (board.t === 1 && board.size !== `${W}x${H}x${free.width}`) { board.size = `${W}x${H}x${free.width}`; onBoard?.({ n: board.n, seen: [...seen], spots: room.interior.machine.board.spots(camera, W, H) }); }
  }

  let talkTo = null;             // whom the player has just spoken to downstairs: the camera shows both
  function moveNight(dt) {
    if (talkTo && !busy) {
      const yaw = Math.atan2(talkTo.x - position.x, talkTo.z - position.z); const ease = (from, to) => { const d = to - from; return from + Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 7); };
      heading = ease(heading, yaw); if (!drag) look.yaw = ease(look.yaw, yaw + Math.PI + BESIDE); if ((talkTo.left -= dt) <= 0 || movement.size) talkTo = null;
    }
    if (later && !duel && !busy && (later.left -= dt) <= 0) { later = null; if (night.free && Math.hypot(position.x - guide.me.x, position.z - guide.me.z) < CALLS_FROM) { asked = 1; runNight(night.use('linmo')); } }   // Lin Mo asks where the winner wants to sleep
    if (busy) return;
    const { spot } = night;      // a talk downstairs ends when the player walks off
    if (spot && night.stage !== 'visit') { const at = spot === 'linmo' ? guide.me : spot === 'bed' && !room ? CAMP_REST : room?.interior.steps.find((one) => one.step === spot); if (!at || Math.hypot(position.x - at.x, position.z - at.z) > (spot === 'linmo' ? CALLS_FROM + 1 : TALK_REACH + 0.8)) runNight(night.walkOff()); }
    if (!room && guests.now?.came && night.stage === 'visit') { const { x, z } = guests.now; const d = Math.hypot(position.x - x, position.z - z); if (d > 4) ground.move(position, ((x - position.x) / d) * (d - 4), ((z - position.z) / d) * (d - 4)); }   // no door to keep one in: nobody walks off in the middle of a visit
    if (!room && night.dark && !guests.now && whereToSleep() !== 'camp') runNight(night.leaveRoom());   // walked away from the camp
    runNight(night.tick(dt)); if (!busy) moveGuest(dt);
    if (room?.interior.machine?.visit?.(position, ground)) ground.setPeople(room.interior.obstacles());   // a guest of the inn has sat down or got up
  }

  function interact() {
    if (disposed || busy || !target) return false;
    const { kind, door } = target;
    if (kind === 'night') { runNight(night.next()); return true; }
    if (kind === 'use') { target.thing.use(); setTarget(null); nextLook = 0; return true; }
    if (kind === 'step') { doStep(target.step); return true; }
    if (kind === 'bridge') { workBridge(target.end); return true; }
    if (kind === 'sand') return throwSand();
    if (kind === 'duel') { openList(); return true; }
    if (kind === 'guide') { guideSays(guide.use()); return true; }
    if (kind === 'gate') { onDialogue?.(GATE_LINES[atGate().why]); return true; }
    if (kind === 'visit') { visitHost(); return true; }
    if (kind === 'talk') talkToLinMo();
    else if (kind === 'exit') goThrough(() => goOutside(room.door));
    else if (!mayEnter || mayEnter(door, room?.door.room)) { const from = room?.door.room; goThrough(() => goInside(door, from)); }
    return true;
  }
  // A key of its own: F starts the trial, and one press too many must not cost the player their good name.
  function throwSand() { if (busy || isMenuOpen?.() || !duel?.sand()) return false; faceFoe(); setTarget(null); return true; }
  function workBridge(end) {
    const { state: now } = bridge.lift; const { zone } = bridge; const up = now === 'down';
    if (end === 'town' && !bellAnswered({ locked: !!doorLocks?.(), karma: state.morality, state: now })) {
      onDialogue?.('城樓上的衛兵：「橘名罪犯？吊橋不為你放下。」 Guard on the gatehouse: “An outlaw? The bridge stays up.”');
    } else if (position.z > zone.z0 - 0.3 && position.z < zone.z1 + 0.3 && Math.abs(position.x) < zone.x1 && !room) {
      onDialogue?.('請先離開吊橋。 Step off the bridge first.');
    } else if (bridge.send(up)) {
      setAction(up ? 'Drawbridge raised' : 'Drawbridge lowered');
      onDialogue?.(up ? '鐵鏈絞緊，吊橋緩緩升起。 The chains tighten and the bridge goes up.' : '鐵鏈鬆開，吊橋緩緩放下。等它落定再走。 The chains run out and the bridge comes down. Wait until it is down.');
    }
    setTarget(null); nextLook = performance.now() + 500;
  }
  // A step of the tunnel quest, see drain-quest.js.
  function doStep(step, quest = questOf(step)) {
    if (quest === night) { const { face } = room?.interior.steps.find((one) => one.step === step) ?? {}; talkTo = face ? { ...face, left: 0.9 } : null; runNight(night.use(step)); setTarget(null); nextLook = performance.now() + 500; return; }
    const { text, karma, action, passing, fire } = quest.use(step);
    state.morality += karma; state.quest = drain.stage;
    if (state.ironworks !== iron.stage) { state.ironworks = iron.stage; if (!room) placeZhou(); }
    onDialogue?.(text);
    if (action) setAction(action); else emitState();
    const machine = room?.interior.machine;
    machine?.setStage?.(drain.stage);
    if (drain.open || passing) machine?.setSluice?.(true);
    if (machine?.setQuest) { machine.setQuest(iron); ground.setPeople(room.interior.obstacles()); }
    if (fire) {   // watch it catch, then out by the shaft
      busy = true; movement.clear(); machine.burn();
      setTimeout(() => { if (!disposed) goThrough(() => goOutside(room.door)); }, 2600);
    }
    setTarget(null); nextLook = performance.now() + 700;   // no second step with the same key press
  }
  function setTarget(next) {
    if (next?.key === target?.key) return;
    target = next;
    onPrompt?.(next && { kind: next.kind, zh: next.zh, en: next.en, press: next.press });
  }
  function findTarget() {
    if (night.asking) return null;
    if (night.speaking) return { key: 'night', kind: 'night', zh: '繼續' };
    if (night.stage === 'visit') return null;
    if (duel) return duel.sandReady ? { key: 'sand', kind: 'sand', press: 'G', zh: '踢起黃土遮他的眼（下三濫）' } : null;
    if (room) {
      const { door, ways, steps, closed, machine } = room.interior; const close = (spot) => Math.hypot(position.x - spot.x, position.z - spot.z) < (spot.reach ?? DOOR_REACH);
      const thing = machine?.things.find(close);
      if (thing) { const label = thing.label(); return { key: label.en, kind: 'use', thing, ...label }; }
      const far = (spot) => Math.hypot(position.x - spot.x, position.z - spot.z);
      for (const { step } of steps.filter((spot) => close(spot) && (closed || far(spot) < far(door) || spot.step === 'door')).sort((a, b) => far(a) - far(b))) { const label = questOf(step).label(step); if (label) return { key: label.en, kind: 'step', step, ...label }; }
      if (!closed && close(door)) return { key: 'exit', kind: 'exit', zh: '離開', en: 'Leave' };
      const next = ways.find((way) => !way.hidden && close(way)); const to = next && doors.find((one) => one.room === next.to);
      return to ? { key: to, kind: 'door', door: to, zh: `進入${to.name_zh}`, en: `Enter ${to.name_en}` } : null;
    }
    if (whereToSleep() === 'camp' && night.has('bed') && Math.hypot(position.x - CAMP_REST.x, position.z - CAMP_REST.z) < TALK_REACH) { const label = night.label('bed'); if (label) return { key: label.en, kind: 'step', step: 'bed', ...label }; }
    if (GUARDS.some((at) => Math.hypot(position.x - at.x, position.z - at.z) < TALK_REACH && Math.abs(position.y - at.y) < 1.5)) return atGate().guest ? { key: 'citadel-visit', kind: 'visit', zh: visitPrompt } : { key: 'citadel-gate', kind: 'gate', zh: '與守門衛兵交談' };
    const { me } = guide; const beside = Math.hypot(position.x - me.x, position.z - me.z) < TALK_REACH && Math.abs(position.y - me.y) < 1.5;
    if (beside && guide.prompt) return { key: `guide-${guide.prompt}`, kind: 'guide', zh: guide.prompt };
    if (beside && me.mode === 'host') return state.linmoSeen && !state.outcome ? { key: `duel-${state.round}`, kind: 'duel', zh: `準備${ROUNDS[state.round].zh}` } : { key: 'linmo', kind: 'talk', zh: '與林默交談', en: 'Talk to Lin Mo' };
    let task = null; let gap = DOOR_REACH;
    for (const spot of RUIN_STEPS) { if (spot.step === 'zhou' && !state.outcome) continue;   // first he fights in the trial
      const far = Math.hypot(position.x - spot.x, position.z - spot.z); const label = far < gap && Math.abs(position.y - spot.y) < 1.5 && iron.label(spot.step); if (label) { gap = far; task = { key: label.en, kind: 'step', step: spot.step, ...label }; } }
    if (task) return task;
    const post = bridge.spots.find((spot) => Math.hypot(position.x - spot.x, position.z - spot.z) < DOOR_REACH && Math.abs(position.y - spot.y) < 1.2);
    const words = post && bridgeLabel(post.end, bridge.lift.state);
    if (words) return { key: words.en, kind: 'bridge', end: post.end, ...words };
    let best = null; let least = DOOR_REACH;
    for (const door of doors) {
      if (door.inner) continue;
      if (Math.abs(door.spot.y - position.y) > 1.2) continue;
      const gap = Math.hypot(position.x - door.spot.x, position.z - door.spot.z);
      if (gap < least) { least = gap; best = door; }
    }
    return best && { key: best, kind: 'door', door: best, zh: best.enter_zh ?? `進入${best.name_zh}`, en: best.enter_en ?? `Enter ${best.name_en}` };
  }
  function findPlace() {
    let best = null; let least = PLACE_REACH;
    for (const mark of places) { const gap = Math.hypot(position.x - mark.world[0], position.z - mark.world[2]); if (gap < least) { least = gap; best = mark; } }
    return best;
  }

  const TRAP_WORDS = {
    swing: '被擺斧掃中！看準斧刃盪開，再走過它的正下方。 The axe caught you. Let the blade swing away, then cross under it.',
    blade: '鍘刀落下！刀身抖動時別站在拱門底下。 The blade came down. Keep out from under the arch while it shudders.',
    stone: '踩中裂石板，巨石滾過來了！石板一沉就往前走，別停。 The slab gave way and the stone rolled over you. Keep moving when it sinks.',
    spear: '牆後竄出刺客！聽見石牆滑動就側移、閃避，或在槍尖刺到時彈反。 An assassin behind the wall. Step aside, dodge, or parry as the spear comes.',
  };
  // A fallen blade bars the way until it is wound up again.
  function bounceOff(z0) {
    if (room?.interior.machine?.barred?.(z0, position.z)) position.z = z0;
    if (room || !goesIn(z0, position)) return;
    const { open, why } = atGate(); const now = performance.now(); if (!open) position.z = z0;
    if (now > gateSaid) { gateSaid = now + (open ? 60000 : 7000); onDialogue?.(GATE_LINES[why]); if (!open) setAction('Stopped at the citadel gate'); }
  }
  // ---------- the two guards at the gate of the citadel, see quests/castle-gate.js ----------
  let gateSaid = 0; let guest = false;   // guest: led to the host by a guard, and back again; between the two they see nothing of the place
  function atGate() { return gateFor({ karma: state.morality, joined: night.sides.code, invited: night.sides.considering.includes('order') || night.sides.hasLeft('order'), pass: !!hasFlag?.(PASS), errand: iron.stage === 'truth' }); }
  function visitHost() {
    const door = doors.find((one) => one.room === HOST.room); if (!door || !atGate().guest) return;
    goThrough(async () => { await goInside(door); guest = true; onDialogue?.(GATE_LINES.lead); }); setAction('Led to the garrison hall');
  }
  // A trap got the player: back to the last safe bay they stood in. A dodge gets them through.
  function meetTraps(now) {
    const hit = room?.interior.machine?.track(position);
    if (!hit || now < dodgeUntil || isMenuOpen?.()) return;
    if (hit.kind === 'seen') {
      setAction('Seen by a guard');
      onDialogue?.('看守發現你了！兩人退回格柵外，再試一次。 A guard has seen you. Back out through the grate, and try again.');
      goThrough(() => goOutside(room.door));
      return;
    }
    if (hit.kind === 'spear') {
      if (play.parrying) { room.interior.machine.parried(); setAction('Spear parried'); onDialogue?.('彈開長槍！刺客失去平衡倒地。 You turned the spear aside, and the assassin falls.'); return; }
      room.interior.machine.speared();
    }
    setAction(hit.kind === 'spear' ? 'Ambushed' : 'Caught in a trap');
    onDialogue?.(`${TRAP_WORDS[hit.kind]} 退回上一處安全區。 Back to the last safe bay.`);
    goThrough(() => { Object.assign(position, ground.near(hit.spot.x, hit.spot.z, hit.spot.y, 1.5) ?? hit.spot); });
  }

  // ---------- input ----------

  const KEYS = { KeyW: 'move.forward', KeyA: 'move.left', KeyS: 'move.back', KeyD: 'move.right', ArrowUp: 'move.forward', ArrowLeft: 'move.left', ArrowDown: 'move.back', ArrowRight: 'move.right' };
  const TYPING = 'input, textarea, select, [contenteditable="true"]';
  function onKeyDown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.target.closest?.(TYPING)) return;
    if (isMenuOpen?.()) {
      if (event.code === 'KeyM') { event.preventDefault(); onMenu?.('profile'); }
      return;   // the dialog handles Escape itself
    }
    const onButton = event.target.closest?.('button, a[href]');
    if (award) { if (!event.repeat && ['Escape', 'Enter', 'Space', 'KeyF'].includes(event.code)) { event.preventDefault(); skipFilm(); } return; }
    if (list) { if (event.code === 'Escape') { event.preventDefault(); closeList(); } else if (!event.repeat && (event.code === 'KeyF' || (event.code === 'Enter' && !onButton))) { event.preventDefault(); closeList(true); } return; }
    if (film !== null) { if (['Escape', 'Enter', 'Space'].includes(event.code)) { event.preventDefault(); skipFilm(); } return; }
    if (board) {
      const step = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1, ArrowUp: -4, KeyW: -4, ArrowDown: 4, KeyS: 4 }[event.code];
      if (step) { event.preventDefault(); readNotice(turnTo(board.n, step)); } else if (!event.repeat && ['KeyF', 'Escape'].includes(event.code)) { event.preventDefault(); closeBoard(); }
      return;
    }
    if (hero !== null && ['Escape', 'Enter', 'Space', 'KeyF'].includes(event.code)) { event.preventDefault(); endHero(); return; }
    if (KEYS[event.code]) {
      if (onButton && event.code.startsWith('Arrow')) return;
      event.preventDefault();
      movement.add(KEYS[event.code]);
      return;
    }
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') { held.run = true; return; }
    if (event.code === 'Space' && onButton) return;
    const action = { Space: dodge, KeyF: () => { if (target?.kind !== 'sand') interact(); }, KeyG: throwSand, KeyT: showWay, KeyM: () => onMenu?.('profile'), KeyK: () => onMenu?.('skills'), KeyJ: () => onMenu?.('journal') }[event.code];
    const answer = night.asking && /^(?:Digit|Numpad)[1-9]$/.test(event.code) ? Number(event.code.at(-1)) - 1 : null;
    if (answer !== null) { event.preventDefault(); if (!event.repeat) choose(answer); return; }
    const skill = action ? null : skills.readSlot(event.code);
    if (!action && skill == null) return;
    event.preventDefault();
    if (!event.repeat) { if (action) action(); else useSkill(skill); }
  }
  /** Give answer number `n` (from 0) to what onChoice asked. */
  function choose(n) { if (busy || isMenuOpen?.() || !night.asking) return false; runNight(night.choose(n)); return true; }
  function onKeyUp(event) {
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') held.run = false;
    movement.delete(KEYS[event.code]);
  }
  function turnCamera(dx, dy) {
    if (film !== null) return;
    turnedAt = performance.now();
    look.yaw -= dx * 0.0042;
    look.pitch = THREE.MathUtils.clamp(look.pitch + dy * 0.0036, ...CAMERA.pitch);
  }
  let drag = null;
  function onPointerDown(event) {
    if (isMenuOpen?.()) return;
    if (event.button === 2) { event.preventDefault(); parry(); return; }
    if (event.button !== 0 || drag) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    canvas.setPointerCapture(event.pointerId);
  }
  function onPointerMove(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x; const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true; drag.x = event.clientX; drag.y = event.clientY;
    turnCamera(dx, dy);
  }
  function onPointerUp(event) {
    if (!drag || event.pointerId !== drag.id) return;
    if (!drag.moved && event.type === 'pointerup') attack();
    drag = null;
  }
  // Keys released while the window or a menu has focus never reach onKeyUp.
  function releaseInput() {
    movement.clear();
    held.run = false;
    drag = null;
  }
  const onContextMenu = (event) => event.preventDefault();
  const listeners = [[window, 'keydown', onKeyDown], [window, 'keyup', onKeyUp], [window, 'blur', releaseInput], [canvas, 'pointerdown', onPointerDown],
    [canvas, 'pointermove', onPointerMove], [canvas, 'pointerup', onPointerUp], [canvas, 'pointercancel', onPointerUp], [canvas, 'contextmenu', onContextMenu]];
  for (const [element, name, listener] of listeners) element.addEventListener(name, listener);

  let hour = 'morning';          // of the story: 'morning' or 'night', see night-visit.js; the film is always in the morning
  viewer.setWalking(true); viewer.setStoryTime(hour);
  viewer.setRainGround(town);

  // ---------- every frame ----------

  const viewerFov = camera.fov;  // the map and the opening film keep it
  const wide = () => Math.min(1, camera.aspect / 1.4);   // on an upright phone nothing may stand far from the middle
  /** An upright screen gets a taller angle, so that it still shows CAMERA.leastWide degrees across. */
  const walkFov = () => Math.max(CAMERA.fov, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(CAMERA.leastWide / 2)) / camera.aspect)));
  function setFov(fov, ease = 1) {
    const value = fov ?? walkFov();
    if (Math.abs(camera.fov - value) > 0.01) { camera.fov += (value - camera.fov) * ease; camera.updateProjectionMatrix(); }
  }
  let fight = 0;                 // 0 = the camera of a walk, 1 = that of a duel
  const lead = { x: 0, z: 0 };   // from the player toward the opponent
  // ---------- the opening film, see quests/arrival.js ----------
  let film = null;               // seconds since it began
  const eye = new THREE.Vector3(); const aim = new THREE.Vector3(); const point = new THREE.Vector3();
  function startFilm() {
    if (film !== null || duel || room || busy || !stage) return;
    stage.cast('traveller'); film = 0; busy = true; movement.clear(); setTarget(null); viewer.setStoryTime('morning');
    viewer.showPeople('zhou-arena', false); viewer.showPeople('arena_floor', false); viewer.showPeople('arena_line', true);
    viewer.getScene().add(stage.group);
    onFilm?.({ text: '', dark: 1 });   // black from the first moment on
  }
  function endFilm() {
    if (film === null) return;
    film = null; busy = false; nextLook = 0; viewer.setStoryTime(hour); stage.group.removeFromParent(); placeZhou(); viewer.showPeople('linmo', false);
    onFilm?.(null);
  }
  /** The player has seen enough: on to the dark at its end, in which the hour of the story comes back. */
  function skipFilm() { if (award) endAward(); else if (hero !== null) endHero(); else if (film !== null) film = Math.max(film, FILM_TIME); }
  let hornBlown = null;
  function runFilm(dt) {
    film += dt; const now = filmAt(film);
    if (!now) { endFilm(); return; }
    const { shot, dark, over } = now; if (over) viewer.setStoryTime(hour); const k = calm?.() ? 1 : now.k;
    stage.practise(dt);
    if (shot.to) { eye.fromArray(shot.from[0]).lerp(point.fromArray(shot.to[0]), k); aim.fromArray(shot.from[1]).lerp(point.fromArray(shot.to[1]), k); }
    else if (Math.hypot(position.x - plaza[0], position.z - plaza[2]) > 40) { eye.fromArray(shot.from[0]); aim.fromArray(shot.from[1]); }   // seen again from somewhere else on the floor
    else { eye.fromArray(shot.from[0]).lerp(camera.position, k); aim.fromArray(shot.from[1]).lerp(focus, k); }   // placeCamera has just set both
    camera.position.copy(eye); camera.lookAt(aim); controls.target.copy(aim); player.visible = true;
    const horn = !!shot.horn && hornBlown !== shot; if (horn) hornBlown = shot;
    onFilm?.({ text: over ? '' : wordsOf(shot, playerName), dark, horn });
  }
  // ---------- Lin Mo shows the inn, see INN_SHOTS in quests/arrival.js ----------
  let hero = null;               // seconds since it began
  let head = null; guideBody.group.traverse((o) => { if (o.isBone && o.name === 'Head') head = o; });
  function startHero() {
    if (hero !== null || film !== null || duel || room || busy) { guide.shown(); return; }
    hero = 0; busy = true; guideBody.fill.value = 0.16; setTarget(null); dodgeUntil = 0;
  }
  function endHero() {
    if (hero === null) return;
    hero = null; busy = false; nextLook = 0; guideBody.fill.value = 0; setFov(null); guide.shown(); onFilm?.(null);
  }
  /** At first he looks at the player, that is into the camera; then head and body turn to the inn. No arm goes up: it is one piece with his cape. */
  function lookAtInn() {
    const { me } = guide; const { turned } = innShotAt(hero) ?? { turned: 1 };
    const d = Math.atan2(INN_AT[0] - me.x, INN_AT[2] - me.z) + THREE.MathUtils.lerp(...OFF_INN, turned) - me.yaw; me.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * (hero < 0.1 ? 1 : 0.14);
    if (head) head.rotation.y += 0.3 * turned;
  }
  function runHero(dt) {
    hero += dt; const now = innShotAt(hero);
    if (!now) { endHero(); return; }
    const { shot, dark } = now; const k = calm?.() ? 0.5 : now.k;
    eye.fromArray(shot.from[0]).lerp(point.fromArray(shot.to[0]), k); aim.fromArray(shot.from[1]).lerp(point.fromArray(shot.to[1]), k);
    setFov(Math.max(shot.fov, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(shot.wide / 2)) / camera.aspect))));
    camera.position.copy(eye); camera.lookAt(aim); controls.target.copy(aim); player.visible = false; guideBody.group.visible = !!shot.him; viewer.setCovered(ground.covered(eye));
    onFilm?.({ text: shot.text, dark });
  }
  let apart = 3;                 // metres between the two, smoothed
  let settled = true;            // false: the camera is put in its place at once, behind the dark of the fade
  let broad = 1;                 // 0 on an upright phone: both do not fit in from the side, so it starts behind the player
  let opening = 0; let swung = 0;   // 1 = the side view a duel begins with, 0 = the camera of the fight; seconds since it began
  function openDuel(dt) {
    if (!opening) return;
    if (!duel) { opening = 0; return; }
    swung += dt;
    const left = broad * (1 - THREE.MathUtils.smootherstep(swung, OPENING.hold, OPENING.hold + OPENING.swing));
    opening = seesFree() || movement.size ? Math.max(0, Math.min(left, opening - dt * 2.5)) : Math.min(left, opening);   // whoever moves or looks round gets their camera sooner
  }
  function placeCamera(dt) {
    const soft = settled ? Math.min(1, dt * 4) : 1; settled = true; openDuel(dt); fight += ((duel ? 1 : 0) - fight) * soft;
    const dx = duel ? duel.foe.x - position.x : 0; const dz = duel ? duel.foe.z - position.z : 0; const gap = Math.hypot(dx, dz);
    const share = gap ? Math.min(DUEL_CAMERA.lead, DUEL_CAMERA.most / gap) : 0; const near = duel && soft < 1 ? Math.min(1, dt * 10) : soft; lead.x += (dx * share - lead.x) * near; lead.z += (dz * share - lead.z) * near;
    const more = (0.5 - share) * opening;   // at first it looks at the middle between the two
    if (duel) apart += (gap - apart) * soft;
    const { lerp } = THREE.MathUtils; const yaw = look.yaw + OPENING.side * opening; const pitch = lerp(look.pitch, OPENING.pitch, opening);
    const shoulder = DUEL_CAMERA.shoulder * fight * wide() * (1 - opening); const height = room ? CAMERA.eyeRoom : lerp(lerp(CAMERA.eye, DUEL_CAMERA.eye, fight), OPENING.eye, opening);
    focus.set(position.x + lead.x + dx * more + Math.cos(yaw) * shoulder, player.position.y + height, position.z + lead.z + dz * more - Math.sin(yaw) * shoulder);
    const reach = room ? CAMERA.room : lerp(lerp(CAMERA.outdoors, DUEL_CAMERA.reach + DUEL_CAMERA.apart * apart, fight), OPENING.reach, opening);
    const flat = Math.cos(pitch);
    wanted.set(focus.x + Math.sin(yaw) * flat * reach, focus.y + Math.sin(pitch) * reach, focus.z + Math.cos(yaw) * flat * reach);
    const free = Math.max(0.35, ground.sight(focus, wanted) * reach - 0.12);
    // in at once, so that no wall gets between; out again slowly
    look.distance = free < look.distance ? free : Math.min(free, look.distance + dt * 5);
    camera.position.lerpVectors(focus, wanted, look.distance / reach); room?.interior.machine?.keepIn?.(camera.position);
    camera.lookAt(focus);
    const jolt = feel.step(dt, !!isMenuOpen?.());
    camera.position.x += jolt.x; camera.position.y += jolt.y; camera.position.z += jolt.z; camera.rotateZ(jolt.roll);
    if (film !== null) setFov(viewerFov); else if (!board) setFov(null, Math.min(1, dt * 5));   // no jump where the film ends
    controls.target.copy(focus);   // the viewer's fog reads this distance
    player.visible = look.distance > CAMERA.near;
    if (!room) viewer.setCovered(ground.covered(camera.position));
  }

  /** Does somebody stand between the camera and the player? The crowd does the same in its shader (villagers.js). */
  let hides = false;
  function blocksView({ x, z }) {
    const vx = focus.x - camera.position.x; const vz = focus.z - camera.position.z; const px = x - camera.position.x; const pz = z - camera.position.z; const along = (px * vx + pz * vz) / Math.max(vx * vx + vz * vz, 0.01);
    hides = along > -0.1 && along < 0.7 && Math.hypot(px - vx * along, pz - vz * along) < (hides ? 0.75 : 0.6);
    return hides;
  }

  function animate(timestamp) {
    if (disposed) return;
    timer.update(timestamp);
    const dt = Math.min(timer.getDelta(), 0.05);
    const now = performance.now();
    const paused = !!isMenuOpen?.();
    if (paused) releaseInput();

    let moving = false; const z0 = position.z;
    if (!busy) {
      const before = { x: position.x, z: position.z };
      if (now < dodgeUntil) {
        ground.move(position, dodgeWay.x * 8.5 * dt, dodgeWay.z * 8.5 * dt);
        heading = Math.atan2(dodgeWay.x, dodgeWay.z);
      } else if (!play.held && !(duel && hold > 0) && readKeys(step)) {
        const speed = held.run ? RUN_SPEED : WALK_SPEED;
        ground.move(position, step.x * speed * dt, step.z * speed * dt);
        const turn = Math.atan2(step.x, step.z) - heading;
        heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 14);
        // slowly round behind whoever runs sideways; not for one who runs toward the camera, nor against the player's own hand
        if (!duel && !seesFree() && !calm?.()) look.yaw += Math.sin(heading + Math.PI - look.yaw) * FOLLOW * Math.min(1, pace / WALK_SPEED) * dt;
      }
      const made = Math.hypot(position.x - before.x, position.z - before.z) / Math.max(dt, 1e-3);
      pace += (made - pace) * Math.min(1, dt * 12);
      moving = pace > 0.25;
      walkPhase += dt * pace * 2.2;
    }
    if (duel && !busy && !paused) runDuel(dt);
    // steps and slopes: the body follows the ground softly
    const climb = position.y - player.position.y;
    const y = Math.abs(climb) > 1.2 ? position.y : player.position.y + climb * Math.min(1, dt * 16);
    player.position.set(position.x, y, position.z);
    player.rotation.y = heading;
    if (duel) play.ready();
    play.update(duel && hold > 0 ? 0 : dt, { speed: moving ? Math.min(1, pace / RUN_SPEED) : 0, walkPhase, time: timer.getElapsed() });

    if (!busy && now >= nextLook) {
      nextLook = now + 120;
      setTarget(findTarget()); if (findGoals()) emitState();
      if (!room) { const next = findPlace(); if (next !== place || nextLook === 0) { place = next; onPlace?.(place, null); } }
    }
    if (!room) moveGuide(dt);
    if (!paused && film === null) moveNight(dt);
    guideBody.group.visible = !room && (!!award || !blocksView(guide.me));
    if (!busy) { bounceOff(z0); meetTraps(now); takeStairs(); }
    placeCamera(dt); was.x = position.x; was.z = position.z;
    if (film !== null && !paused) runFilm(Math.min(timer.getDelta(), 0.25));
    if (hero !== null) runHero(paused ? 0 : dt);
    if (board) runBoard(paused ? 0 : dt);
    if (award) runAward(paused ? 0 : dt);
    showGoals(dt);
  }
  viewer.setBeforeFrame(animate);

  function dispose() {
    if (disposed) return;
    disposed = true;
    viewer.setBeforeFrame(null);
    for (const [element, name, listener] of listeners) element.removeEventListener(name, listener);
    bridge.onChange = null;
    play.dispose();
    player.removeFromParent();
    if (stage) { stage.group.removeFromParent(); disposeObjectResources(stage.group); }
    duel = null; onDuel?.(null); viewer.showPeople('zhou-arena', true); viewer.showPeople('arena_floor', true); viewer.showPeople('arena_line', false); viewer.showPeople('linmo', true);
    guideBody.group.removeFromParent(); disposeObjectResources(guideBody.group); guests.clear(); onChoice?.(null);
    if (film !== null || hero !== null || award) onFilm?.(null);
    if (award) { award.made.group.removeFromParent(); viewer.cheer(0); } awardStage?.then((made) => made.own.forEach(disposeObjectResources), () => {}); if (list) onList?.(null); onWay?.(null);
    for (const thing of [marks.group, listBoard.group, fireGlow]) { thing.removeFromParent(); disposeObjectResources(thing); }
    if (board) { onBoard?.(null); endBoard(); }
    disposeObjectResources(player);
    timer.dispose();
    onPrompt?.(null);
    setFov(viewerFov);
    viewer.setWalking(false);
  }

  emitState();
  onPlace?.(findPlace(), null);
  if (filmFirst) startFilm();
  return {
    interact, choose,
    /** The notice board: read paper `n`, or go back to the hall. */
    readNotice, closeBoard,
    /** The list of the last eight: close it, or begin the bout. */
    closeList,
    /** The way to the next goal on the small map; `follow(id)`: which quest that is. */
    setCol(col) { if (disposed || col === state.col) return; Object.assign(state, { col, earned: true }); emitState(); },   // another floor or tab may have used the purse
    showWay, follow(id) { choice = id; findGoals(); emitState(); return aimed?.id === id; },
    attack, parry, dodge,
    /** One of the three shared sword skills, by its id in floor-001/palette.js. */
    useSkill,
    skipFilm,
    /** See the film again. False when this is no moment for it. */
    async showFilm() {
      if (duel || room || busy || film !== null) return false;
      await loadStage();   // Zhou Yi practises in it
      hornBlown = null; if (!disposed) startFilm();
      return film !== null;
    },
    /** For touch controls: hold or release a direction, run, turn the camera. */
    hold(direction, on) { if (on && !isMenuOpen?.()) movement.add(direction); else movement.delete(direction); },
    run(on) { held.run = on; },
    turnCamera,
    releaseInput,
    getState: () => ({ ...state }),
    getPosition: () => ({ ...position, heading, room: room ? room.door.room : null }),
    /** Where the player is on the map of the floor: inside a room that is its outdoor door. */
    getMapSpot() {
      if (!room) return { way: route?.points.map((p) => [Math.round(p.x * 10) / 10, Math.round(p.z * 10) / 10]) ?? null, x: position.x, z: position.z, heading, room: null };
      const { spot, room: id, name_zh } = room.door;
      return { x: spot.x, z: spot.z, heading: null, room: name_zh || id };
    },
    getPlace: () => place ?? findPlace(),
    /** Test helpers: the ground and the doors as the player meets them, and a jump to any free spot. */
    debug: { zones: () => viewer.getPeople().map((p) => p.zone), settleTrial, resetTrial() { state.outcome = null; state.round = 'semi'; }, duel: () => duel, startDuel, round(name) { state.round = name; }, startAward, award: () => award && { t: award.t, shot: award.shot?.id, long: award.shots.reduce((sum, { time }) => sum + time, 0) }, goals: () => goals, lead: () => aimed, spotOf, route: () => route, marks, guide, night, guest: () => guests.now && { x: guests.now.x, z: guests.now.z, at: guests.now.at }, room: () => room, enter(id) { const door = doors.find((one) => one.room === id); goThrough(() => goInside(door)); }, film: () => film, hero: () => hero, board: () => board && { ...board }, town, doors, ground: () => ground, camera: look, jump(x, z, y = 0) { const spot = ground.near(x, z, y, 3); if (spot) Object.assign(position, spot); return spot; } },
    dispose,
  };
}
