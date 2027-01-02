// Floor 26 in 3D. This file only starts things and runs each frame in order.
import * as THREE from 'three';
import { AincradClock } from '../../../shared/sky/sky-core.js';
import { AincradSky, loadSkyData, loadPreset } from '../../../shared/sky/sky-render.js';
import { launchLinkStartLogin } from '../../../shared/link-start-login.js';
import { loadKiritoAvatar } from '../../../shared/avatar/kirito-rig.js';
import { windClock } from '../../floor-001/vegetation/wind.js';
import { ON_THE_PATH, WALK_LIMIT } from './map.js';
import { measureLand, groundAt, distanceTo, southPath } from './land.js';
import { createGround, landUniforms } from './ground.js';
import { createGrass } from './grass.js';
import { createFar } from './far.js';
import { createTown } from './town.js';
import { createTownSolid } from './town-solid.js';
import { createGarden } from './garden.js';
import { TOWN } from './town-plan.js';
import { createStones } from './stones.js';
import { createTree } from './tree.js';
import { createPlayer } from './player.js';
import { createPost } from './post.js';
import { createDay } from './day.js';
import { createLights } from './lights.js';
import { createRest } from './rest.js';
import { createSound } from './sound.js';
import { createFlock } from './flock.js';
import { createFlockDay } from './flock-day.js';
import { createLamb } from './lamb.js';
import { createQuest } from './quest.js';
import { createHollows } from './hollows.js';
import { createPits } from './pit.js';
import { createBirds } from './birds.js';
import { createEscape } from './escape.js';
import { createCarry } from './carry.js';
import { createNaming } from './naming.js';
import { createKeep } from './keep.js';
import { createShepherd } from './shepherd.js';
import { createScout } from './scout.js';
import { createTownsfolk } from './townsfolk.js';
import { uniforms as houseUniforms } from './house-look.js';
import { createSpeech } from './speech.js';
import { createTalk } from './talk.js';
import { createChat } from './chat.js';
import { createPull } from './pull.js';
import { onTouch } from './touch.js';
import { createDynres, enabled } from '../../../shared/dynres/dynres.js';
import { watchOrientation } from '../../../shared/phone/orient.js';
import { stopZoom } from '../../../shared/phone/zoom.js';
import './mist.js';
import { say, setLanguage, getLanguage } from './text.js';
import { fail, failed } from './boot.js';
import { calm, onCalm, setCalm } from './calm.js';

const $ = id => document.getElementById(id), query = new URLSearchParams(location.search);
const testing = query.has('test'); // skips the start screen, for checking pictures
// The start screen picks its name box by itself, a moment after it opens. On a phone that brings up the keyboard, which
// held sideways covers everything. So that first time is undone; the keyboard still opens when somebody taps the box.
function keepKeyboardShut() {
  const undo = e => { if (e.target.matches('.sao-ls-login-input')) { stop(); e.target.blur(); } }, stop = () => removeEventListener('focusin', undo);
  addEventListener('focusin', undo); setTimeout(stop, 1000);
}
document.body.classList.toggle('touch', onTouch()); watchOrientation(); if (onTouch()) stopZoom();
$('language').onclick = () => setLanguage(getLanguage() === 'en' ? 'zh' : 'en');
$('help').onclick = () => { const open = $('controls').toggleAttribute('hidden') === false; $('help').setAttribute('aria-expanded', open); };

let noteTimer = 0;
function note(key) {
  const n = $('note'); if (n.dataset.say === key && !n.hidden) return;
  n.dataset.say = key; n.textContent = say(key); n.hidden = false; clearTimeout(noteTimer); noteTimer = setTimeout(() => { n.hidden = true; }, 4200);
}

async function start() {
  const canvas = $('view');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch (error) { return fail('noWebgl', error); }
  const quality = query.get('quality') === 'smooth' || (onTouch() && query.get('quality') !== 'fine') ? .45 : 1, sharpness = () => Math.min(devicePixelRatio, quality < 1 ? 1.25 : 1.55);
  renderer.setPixelRatio(sharpness());
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('lost'); });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.info.autoReset = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(52, 1, .22, 9000);
  scene.fog = new THREE.FogExp2(0xbfd4e6, .00021);
  const sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xffffff, 0x445533, .5);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .05;
  Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 20, far: 520 });
  scene.add(sun, sun.target, hemi);

  // The start screen runs while the hill is being made.
  const signedIn = testing ? Promise.resolve() : launchLinkStartLogin({ floorNumber: 26, floorTitle: say('name'), allowCustomId: true, muted: true });
  if (!testing && onTouch()) keepKeyboardShut();
  await new Promise(r => setTimeout(r, testing ? 0 : 560)); // let it cover the page before the heavy work starts
  // Checking pictures writes nothing down (?save=1 does), and starting beside the lost lamb is as if you had never brought it back.
  const keep = createKeep({ readOnly: testing && !query.has('save'), blind: ['lamb', 'back'].includes(query.get('at')), onTrouble: () => note('notKept') }), remembered = keep.load();
  const starData = loadSkyData(), avatarLoad = loadKiritoAvatar({ offhandPreset: null });
  const preset = await loadPreset(new URL('../sky.json', import.meta.url).href);
  const sky = new AincradSky({ renderer, scene, camera, preset, quality: 'auto' }), clock = new AincradClock();
  const day = createDay({ sky, clock, start: query.get('time'), length: Number(query.get('day')) || undefined }); // ?time=night, ?time=74 (a minute of the day) and ?day=6 (minutes) are for checking
  onCalm(on => { sky.setReduceFlicker(on); const b = $('calm'); b.setAttribute('aria-checked', on); b.dataset.say = on ? 'on' : 'off'; b.textContent = say(b.dataset.say); });
  $('calm').onclick = e => { setCalm(!calm.matches); if (calm.matches) note('calmed'); if (e.detail) canvas.focus({ preventScroll: true }); };
  measureLand();
  const ground = createGround(scene), stones = createStones(scene), tree = createTree(scene, renderer), town = createTown(scene, quality === 1), townSolid = createTownSolid();
  ground.finish(town.map);
  const grass = createGrass(scene, quality), far = createFar(scene), lights = createLights(scene, far.houses), post = createPost(renderer), flock = createFlock(scene);
  const sound = createSound({ onChange: soundLabel, onFail: () => note('noSound') });
  function soundLabel() { const b = $('sound'); b.dataset.say = sound.on ? 'soundOn' : 'soundOff'; b.textContent = say(b.dataset.say); }
  soundLabel(); $('sound').onclick = e => { sound.set(!sound.on); if (e.detail) canvas.focus({ preventScroll: true }); }; // pressed by keyboard, it keeps the focus
  const garden = createGarden(scene, far.garden, far.lumps);
  const solid = [...stones.solid, ...tree.solid, ...far.garden.map(([x, z, size]) => ({ x, z, r: .15 * size }))], herd = createFlockDay({ flock, solid, tree }), lamb = createLamb({ flock, herd, solid, tree });
  const pitsSeen = createPits(scene), hollows = createHollows({ route: herd.route, life: herd.life, rocks: stones.rocks, draw: pitsSeen, faller: lamb.lamb }), birds = createBirds(scene);
  const player = createPlayer({ canvas, camera, solid, town: townSolid, tall: tree.tall, still: calm, onKey: (code, walking) => code === 'KeyM' ? (sound.set(!sound.on), true) : rest.key(code, walking) || carry.key(code) || escape.key(code) || naming?.key(code) || pull?.key(code) || talk?.key(code) || chat?.key(code), onFall: () => note('fell'), onStep: (x, z, running) => sound.step(sound.surface(x, z), running), onEdge: () => note(Math.hypot(player.at.x - TOWN.x, player.at.z - TOWN.z) < WALK_LIMIT.town + 5 ? 'edge' : 'edgeHill') });
  scene.add(player.body);
  const speech = createSpeech($('speech')); let talk = null, pull = null, chat = null, quest = null, naming = null;
  const people = createShepherd({ scene, camera, flock, herd, solid, day, speech, says: note, stone: stones.seat, fine: quality === 1, met: query.has('met') }).catch(error => { console.error('Halden did not load', error); return null; });
  const someone = createScout({ scene, camera, solid, day, speech, fine: quality === 1, met: query.has('met') }).catch(error => { console.error('Wren did not load', error); return null; });
  const crowd = createTownsfolk({ scene, camera, solid, day }).catch(error => { console.error('The townspeople did not load', error); return null; });
  if (query.get('at') === 'tree') player.place(.3, 9, Math.PI); // for checking: start beside the trunk, or half way up the south path
  if (query.get('at') === 'path') player.place(ON_THE_PATH[0], -ON_THE_PATH[1], Math.PI);
  const rest = createRest({ player, tree, canvas, hud: $('hud'), button: $('rest') }), carry = createCarry({ lamb, player, tree, canvas, button: $('lift'), giving: $('give'), quest: () => quest }), escape = createEscape({ player, canvas, button: $('climb'), busy: () => carry.shown });
  const avatar = await avatarLoad;
  if (avatar) player.wear(avatar);
  const scout = await someone, shepherd = await people, townsfolk = await crowd; if (scout) chat = createChat({ scout, player, canvas, speech, button: $('talk'), list: $('questions') }); if (shepherd) { pull = createPull({ shepherd, player, canvas, button: $('pull') }); talk = createTalk({ shepherd, player, rest, day, canvas, surface: sound.surface, button: $('ask'), pull, taken: () => !!naming?.shown }); }
  quest = createQuest({ lamb, hollows, herd, shepherd, player, rest, day, camera, speech, says: note, keep: (what, tell) => keep.save(what, tell) });
  const past = await remembered; if (past.returned) quest.recall(past.name); // on an earlier visit
  naming = createNaming({ quest, lamb, shepherd, player, rest, camera, speech, canvas, button: $('nameLamb'), form: $('naming'), tag: $('tag'), hush: seconds => talk?.hush(seconds) });
  if (query.get('at') === 'halden' || query.get('at') === 'slope') shepherd?.visit(player, query.get('at') === 'slope'); // for checking: start near Halden, or beside his stone facing the east slope. ?met=1 is as if you had met before
  if (query.get('at') === 'lamb') { herd.settle(day.minute); lamb.visit(player); } // for checking: start a few steps from the lamb
  if (query.get('at') === 'back' && shepherd) { const f = shepherd.plan.front, a = f.facing + .5; shepherd.known = true; herd.settle(day.minute); player.place(f.x + 26 * Math.sin(a), f.z + 26 * Math.cos(a), a + Math.PI); player.look(a, .14); player.lift(lamb.lamb); } // for checking: start with the lamb on your shoulders, on your way to Halden
  if (query.get('at') === 'wren') scout?.visit(player); // for checking: start in front of the bench by the inn
  await starData.catch(error => console.warn('Star data did not load', error));

  const resize = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
  addEventListener('resize', resize); resize();
  sky.setEnvironment(true);
  await sky.precompile({ renderTarget: post.target });

  const aim = new THREE.Vector3(), seenAt = new THREE.Vector3();
  let hints = true, time = 0, flame = 0, before = performance.now(), place = '', fixed = null;
  function step(dt) {
    time += dt; if (!calm.matches) flame += dt; windClock.value += dt * (calm.matches ? .35 : 1); landUniforms.uDrift.value = time;
    player.update(dt, time); rest.update(dt); carry.update(); escape.update();
    if (fixed?.position) camera.position.set(...fixed.position);
    if (fixed?.target) camera.lookAt(...fixed.target);
    if (hollows.shake && !calm.matches) { const s = hollows.shake * .035; camera.position.x += s * Math.sin(time * 61); camera.position.y += s * Math.sin(time * 73 + 1); }
    camera.updateMatrixWorld();
    const now = clock.tick(dt); day.tick(dt); sky.update(now, dt); // the tower clock first, so both agree on the date at midnight
    // Shadows follow you, moving in whole steps so their edges don't shimmer.
    const snap = 92 / 2048 * 8; sun.target.position.set(Math.round(player.at.x / snap) * snap, player.at.y, Math.round(player.at.z / snap) * snap);
    sky.applyLighting({ sun, hemi, fog: scene.fog, scene, distance: 260 });
    const lit = day.adapt(sky.lighting);
    sun.intensity = lit.keyIntensity; hemi.intensity *= lit.land; scene.environmentIntensity *= lit.land;
    // The light turns in small steps, so the edges of shadows don't crawl.
    if (aim.dot(lit.keyDir) < .9999993) aim.copy(lit.keyDir);
    sun.position.copy(sun.target.position).addScaledVector(aim, 260);
    tree.update(lit, calm.matches ? null : sound.airTime, camera.position); ground.update(camera, lit); stones.update(camera); town.update(camera, lit, day.minute); garden.update(camera); grass.update(camera, player.at, lit, shepherd?.burr); hollows.update(dt, { player, minute: day.minute, head: herd.route.head(day.minute), resting: rest.seconds > 0 }); herd.warn(hollows.active); herd.update(dt, { player, rest, day }); lamb.update(dt, { player, minute: day.minute, rest }); shepherd?.update(dt, { player, rest }); quest.update(dt); scout?.update(dt, { player, light: lit }); townsfolk?.update(dt, { player }); if (scout) landUniforms.uCarried.value.set(scout.lamp.x, scout.lamp.y - .2, scout.lamp.z, scout.lit * lit.dark), houseUniforms.uCarried.value.copy(landUniforms.uCarried.value), seenAt.set(scout.lamp.x, scout.lamp.y - .2, scout.lamp.z).applyMatrix4(camera.matrixWorldInverse), Object.assign(houseUniforms.uCarried.value, { x: seenAt.x, y: seenAt.y, z: seenAt.z }); pull?.update(); talk?.update(dt); chat?.update(); naming.update(dt); speech.update(dt); pitsSeen.update(lit); birds.update(dt, { flock: herd.beasts, camera, player: player.at, awake: !herd.asleep && lit.sunHeight > 0, scared: hollows.active?.stop && hollows.active.t < 6 ? hollows.active : null, few: herd.few && Math.hypot(herd.among.x - camera.position.x, herd.among.z - camera.position.z) < 90 ? herd.few : null }); flock.update(dt, camera, herd.asleep, player.body.visible); far.update(time, lit, scene.fog);
    lights.update(flame, lit, scene.fog, camera, canvas.height, day, player.at, scout);
    sound.update(dt, { camera, player, day, rest, lights, herd, hollows, shepherd, lamb });
    post.render(scene, camera, lit);
    if (hints && player.walked > 14) { hints = false; if (!$('controls').hidden) $('help').click(); }
    const r = Math.hypot(player.at.x, player.at.z), here = r < (place === 'top' ? 76 : 70) ? 'top' : Math.hypot(player.at.x - TOWN.x, player.at.z - TOWN.z) < TOWN.wall + (place === 'town' ? 4 : 0) ? 'town' : distanceTo(southPath, player.at.x, player.at.z) < (place === 'south' ? 17 : 13) ? 'south' : 'slope'; // a little slack, so it doesn't flicker along the line
    if (here !== place) { place = here; $('place').dataset.say = here; $('place').textContent = say(here); }
  }
  // When a computer can't keep up, the picture gets a little softer until it can.
  const dynres = createDynres({ on: enabled(query.get('dynres')), high: 21, apply: scale => renderer.setPixelRatio(sharpness() * scale) });
  document.addEventListener('visibilitychange', () => dynres.reset(performance.now()));
  function frame(now) {
    const dt = Math.min(.05, (now - before) / 1000); dynres.sample(now, now - before); before = now;
    step(dt);
    requestAnimationFrame(frame);
  }
  // For the shared picture checks (docs/shared/acceptance), which send one view. Two points work too. setView() gives the camera back.
  function setView(view, to) {
    const { position, target } = Array.isArray(view) ? { position: view, target: to } : view?.camera ?? {};
    fixed = position || target ? { position, target } : null;
  }
  window.__demo = { keep, renderer, scene, camera, ground, town, townSolid, far, player, rest, sound, tree, stones, sky, day, lights, flock, herd, lamb, quest, carry, naming, shepherd, scout, townsfolk, speech, talk, chat, pull, hollows, birds, clock, sun, step, groundAt, setView };
  step(.016);
  await signedIn;
  if (failed()) return; // the picture was lost while the start screen was up
  if (!testing) sound.start();
  $('loading').hidden = true; $('hud').hidden = false; document.body.classList.add('playing'); canvas.focus({ preventScroll: true });
  player.enable(true); before = performance.now(); if (!avatar || avatar.isProceduralRig) note('plain'); else if (!shepherd) note(scout ? 'noHalden' : 'noPeople'); else if (!scout) note('noWren');
  requestAnimationFrame(frame);
}
start().catch(error => fail('failed', error));
