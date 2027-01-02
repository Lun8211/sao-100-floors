// 第 35 層・迷路森林：機制原型。走到巨型樅樹，途中每區停留滿一分鐘就換位。
import * as THREE from 'three';
import { AincradClock } from '../../shared/sky/sky-core.js';
import { AincradSky, loadSkyData, loadPreset } from '../../shared/sky/sky-render.js';
import { createFollowCamera } from '../../shared/camera/follow-camera.js';
import { createSeeThrough } from '../../shared/camera/see-through.js';
import { loadKiritoAvatar } from '../../shared/avatar/kirito-rig.js';
import { WarpGrid, DwellClock, DIRS, mulberry32 } from './warp.js';
import { createForest, LANDMARKS, EXIT, HALF, GAP } from './forest.js';
import { createSound } from './sound.js';
import { createFight } from './fight.js';
import { createStall } from './stall.js';
import { createTrade, mapQuiz, GOODS, START_COL, REFUSE, MAP, COMPASS, POTION } from './trade.js';
import { createInteractTargets } from '../../shared/interact/target.js';

const $ = (id) => document.getElementById(id),
  NAME = { N: '北', E: '東', S: '南', W: '西' };
const RUN = 5.5,
  SPRINT = 11,
  JUMP = 7.6,
  GRAVITY = 15, // 跳高約 1.9 公尺，過得了倒木
  TELEGRAPH = 3;
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
const mobile = matchMedia('(pointer:coarse)').matches;
renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.25 : 1.55));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2('#8a9484', 0.016);
const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 4000);
const sun = new THREE.DirectionalLight('#fff', 1),
  hemi = new THREE.HemisphereLight('#fff', '#333', 1),
  lantern = new THREE.PointLight('#b9cfd2', 0, 20, 1.3);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(mobile ? 1024 : 2048);
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.06;
Object.assign(sun.shadow.camera, { left: -58, right: 58, top: 58, bottom: -58, near: 1, far: 220 });
scene.add(sun, sun.target, hemi, lantern);
const resize = () => {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
};
addEventListener('resize', resize);
resize();

const sound = createSound(),
  clock = new AincradClock(),
  see = createSeeThrough();
await loadSkyData();
const preset = await loadPreset(new URL('./sky-preset.json', import.meta.url).href);
const snowPreset = {
  ...preset,
  time: { lock: 'midnight' },
  dome: { ...preset.dome, lightingFrom: 'dome' },
  weather: { type: 'snow', intensity: 0.6 },
  fog: { ...preset.fog, density: 0.011 },
};
const sky = new AincradSky({ renderer, scene, camera, preset, reduceFlicker: 'auto' });
sky.setLightingInterval(0);
const forest = await createForest(renderer, scene, { patch: see.patch });
const hero = await loadKiritoAvatar();
scene.add(hero.group);
hero.group.traverse((o) => {
  if (o.isMesh) o.castShadow = true;
});
sun.shadow.intensity = 0.86;
const ui = {
  foes: $('foes'),
  hurt() {
    const e = $('hurt');
    e.style.transition = 'none';
    e.style.opacity = opt.calm ? 0.35 : 0.8;
    void e.offsetWidth;
    e.style.transition = 'opacity .6s';
    e.style.opacity = 0;
  },
  vitals(me, stats) {
    const e = $('vitals');
    e.style.setProperty('--hp', me.hp / me.max);
    e.style.setProperty('--sp', me.stamina.sp / stats.sp_max);
    e.classList.toggle('low', me.hp < me.max * 0.3);
    e.classList.toggle('tired', me.stamina.exhausted);
    $('hp').textContent = `${Math.round(me.hp).toLocaleString()}／${me.max.toLocaleString()}`;
    $('kit').textContent =
      `E 突刺 ${me.thrustCd > 0 ? Math.ceil(me.thrustCd) + ' 秒' : '可用'}　Z 藥水 ${me.potions} 瓶　${me.col.toLocaleString()} Col`;
  },
  boss(b, move = '') {
    $('hud').classList.toggle('boss', !!b);
    $('boss').hidden = !b;
    if (!b) return;
    [...$('bars').children].forEach((e, i) =>
      e.style.setProperty('--v', Math.max(0, Math.min(1, b.hp / 20000 - (3 - i)))),
    );
    $('bossMove').textContent = move;
  },
  ten(s) {
    $('ten').hidden = s === null;
    if (s !== null) $('ten').firstElementChild.textContent = s;
  },
  won() {
    toast('打倒背教者尼可拉斯。得到：聖誕紀念飾品（每人每年一件）、古森琥珀樹脂。按 P 可以再打一次。', 9);
    $('result').textContent += '\n打倒了背教者尼可拉斯';
  },
  cleared(count) {
    toast(
      `${count > 1 ? `這群猿人（${count} 隻）解決了` : '這隻猿人解決了'}。你現在有 ${fight.me.col.toLocaleString()} Col。`,
      4.5,
    );
  },
};
const cam = createFollowCamera({ distance: 4.6, height: 1.55 });
const body = {
  get player() {
    return player;
  },
  get heading() {
    return heading;
  },
  set heading(v) {
    heading = v;
  },
  yaw: () => yaw,
};
let yaw = 0,
  heading = Math.PI;
const player = new THREE.Vector3();
const fight = await createFight({
  scene,
  camera,
  hero,
  forest,
  sound,
  body,
  patch: see.patch,
  ui,
  toast,
  guide,
  mobile,
});
const stall = await createStall({ scene, oak: forest.materials.oak });
await sky.precompile();

const opt = {
  hasCompass: false,
  hasMap: false,
  xmas: false,
  calm: matchMedia('(prefers-reduced-motion:reduce)').matches,
};
const now = new Date(Date.now() + 9 * 3600e3);
// 測試用網址：?hour=22 指定時刻；?xmas 不管日期都開聖誕活動；?tree 直接到巨樅下練尼可拉斯。
const query = new URLSearchParams(location.search),
  PERIOD = 60, // 原作：一分鐘換位
  practice = query.has('tree');
opt.xmas =
  practice || query.has('xmas') || (now.getUTCMonth() === 11 && now.getUTCDate() >= 11 && now.getUTCDate() <= 25);
$('calm').checked = opt.calm;
let trade,
  talk = null,
  folded = false,
  passed = false, // 看圖測驗考過一次就不用再考
  mapAnim = 0,
  grid,
  dwell,
  run,
  area = -1,
  playing = false,
  moving = false,
  warned = false,
  pitch = 0.2,
  shake = 0,
  stride = 0,
  toastTimer,
  speedNow = 0,
  vy = 0,
  airborne = false,
  jumpAsked = 0,
  snowing = false;
const keys = new Set();

function toast(text, seconds = 3.5) {
  $('toast').textContent = text;
  $('toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('on'), seconds * 1000);
}
const kindOf = (a) => (a === grid.goal ? 'goal' : a === grid.entrance ? 'entrance' : '');
const nameOf = (a) =>
  a === grid.goal ? '巨型樅樹' : a === grid.entrance ? '森林入口' : LANDMARKS[run.marks[a]] + '之地';
function buildArea(a) {
  const kind = kindOf(a),
    open = Object.fromEntries(DIRS.map((d) => [d, grid.to(a, d) >= 0 || (kind === 'entrance' && d === 'S')])),
    snow = kind === 'goal' && opt.xmas;
  forest.build({
    index: a,
    seed: run.seed + a,
    landmark: LANDMARKS[run.marks[a]],
    open,
    shuffle: run.shuffles[a],
    kind,
    snow,
  });
  if (snow !== snowing) {
    snowing = snow;
    sky.setPreset(snow ? snowPreset : preset);
  }
  stall.place(forest.area);
  cam.clearBlockers();
  for (const c of forest.area.colliders) cam.addBlocker({ a: [c.x, 0, c.z], b: [c.x, c.top, c.z], radius: c.r * 0.85 });
}
function enter(a, x, z, walk = false) {
  const was = { ...player };
  area = a;
  if (a === grid.goal) finish();
  else run.done = false;
  dwell.enter();
  warned = false;
  run.visited.add(a);
  run.entered++;
  buildArea(a);
  fight.show(a);
  player.set(x, forest.area.height(x, z), z);
  forest.resolve(player);
  player.y = forest.area.height(player.x, player.z);
  if (!walk) {
    vy = 0;
    airborne = false;
  }
  const p = cam.state.pivot;
  if (walk && p) {
    p.x += player.x - was.x;
    p.y += player.y - was.y;
    p.z += player.z - was.z;
  } else cam.reset(); // 走過去時鏡頭跟著平移，不重來
  mapAnim++;
  $('map').classList.remove('changed'); // 離開後不留上一區的換位結果
  drawMap();
}
async function travel(a, x, z, after) {
  moving = true;
  $('veil').classList.add('on');
  await new Promise((r) => setTimeout(r, 230));
  enter(a, x, z);
  after?.();
  $('veil').classList.remove('on');
  moving = false;
}
function leave(dir) {
  const to = grid.to(area, dir),
    back = EXIT - 2.5;
  if (to >= 0 && noMap()) {
    // 老傑夫不讓沒地圖的人進森林：退回入口裡面
    const axis = dir === 'N' || dir === 'S' ? 'z' : 'x',
      across = Math.abs(axis === 'z' ? player.x : player.z);
    player[axis] = (dir === 'N' || dir === 'W' ? -1 : 1) * (across <= GAP ? EXIT - 1.5 : HALF - 2.5);
    toast('老傑夫：「站住。沒有地圖，別進去。先過來找我。」', 4);
    return;
  }
  if (to < 0) {
    player.z = EXIT - 1.5;
    toast('這條路回密歇。村莊還沒做，先往森林裡走。');
    return;
  }
  // 從路中間走過去，照原位置接上；從樹縫鑽過去，就從隔壁那排樹的裡面出來，不會夾在樹外
  const side = dir === 'N' || dir === 'S' ? player.x : player.z,
    mid = Math.abs(side) <= GAP,
    a = mid ? side : Math.max(-20, Math.min(20, side)),
    b = mid ? back : HALF - 2.5;
  const from = { N: [a, b], S: [a, -b], E: [-b, a], W: [b, a] }[dir];
  const label = `往${NAME[dir]}走　${grid.label(area)} → ${grid.label(to)}`,
    seen = run.visited.has(to);
  dissolve();
  enter(to, ...from, true);
  showStep(label + (seen ? '（去過）' : ''));
}
// 走進隔壁：把上一個畫面疊在上面淡掉，人不停、畫面不變暗。
function dissolve() {
  const g = $('ghost'),
    src = renderer.domElement;
  renderer.render(scene, camera);
  g.width = src.width;
  g.height = src.height;
  g.getContext('2d').drawImage(src, 0, 0);
  g.style.transition = 'none';
  g.style.opacity = 1;
  void g.offsetWidth;
  g.style.transition = 'opacity .5s';
  g.style.opacity = 0;
}
let stepTimer;
function showStep(text) {
  $('step').textContent = text;
  $('step').classList.add('on');
  clearTimeout(stepTimer);
  stepTimer = setTimeout(() => $('step').classList.remove('on'), 2600);
}
function warp() {
  const old = grid.links(area);
  grid.rewire(area);
  run.shuffles[area]++;
  run.warps++;
  warned = false;
  sound.warp();
  shake = 2.2;
  dissolve();
  buildArea(area);
  forest.resolve(player);
  shuffleMap(old);
  toast(
    opt.hasMap ? '森林換位了。你沒有移動，是這一區的路全部改接到別的地方。' : '森林換位了。剛才記住的路已經不能用。',
    4,
  );
}
function crystal() {
  if (!playing || moving) return;
  if (!run.crystals) return toast('轉移結晶用完了。');
  let a;
  do a = Math.floor(Math.random() * grid.count);
  while (a === area || a === grid.goal);
  run.crystals--;
  sound.crystal();
  travel(a, 0, 4, () => toast(`結晶沒有送你回城，只把你丟到森林另一區。還剩 ${run.crystals} 顆。`, 4.5));
}
const mmss = (s) => `${Math.floor(s / 60)} 分 ${String(Math.floor(s % 60)).padStart(2, '0')} 秒`;
function finish() {
  run.done = true;
  if (run.found) return;
  run.found = true;
  if (!opt.xmas) sound.arrive();
  const k = `打倒 ${fight.me.kills} 隻猿人`;
  toast(
    `找到巨型樅樹。花了 ${mmss(run.time)}，走過 ${run.entered} 區，遇到 ${run.warps} 次換位，${k}。${opt.xmas ? '這裡安靜得不太對勁。' : '按 P 可以重新出發。'}`,
    opt.xmas ? 5 : 12,
  );
  $('result').textContent = `上一趟\n${mmss(run.time)}，走過 ${run.entered} 區，換位 ${run.warps} 次，${k}`;
}
// 換位時，地圖上的連線從舊目的地掃到新目的地，旁邊列出「原本 → 現在」。
function shuffleMap(old) {
  const id = ++mapAnim,
    start = performance.now(),
    length = opt.calm ? 0 : 1400;
  $('map').classList.add('changed');
  const go = () => {
    if (id !== mapAnim) return;
    const k = length ? Math.min(1, (performance.now() - start) / length) : 1;
    drawMap(old, k * k * (3 - 2 * k));
    if (k < 1) requestAnimationFrame(go);
  };
  go();
  setTimeout(() => {
    if (id === mapAnim) {
      $('map').classList.remove('changed');
      drawMap();
    }
  }, 9000);
}
// 左上角的操作提示，戰鬥第一次遇到新對手時用。
function guide(text) {
  $('guide').hidden = !text;
  $('guide').firstElementChild.textContent = text || '';
}
// 還在入口、還沒買地圖
const noMap = () => area === grid.entrance && !trade.has[MAP];
// 現在手上看得到什麼：買了才有。
function syncGear() {
  opt.hasMap = trade.has[MAP] && !folded;
  opt.hasCompass = trade.has[COMPASS];
  $('compass').hidden = !opt.hasCompass;
}
function drawMap(old = null, sweep = 1) {
  const c = $('plan').firstElementChild,
    g = c.getContext('2d'),
    n = grid.size,
    s = c.width / n,
    mid = (a) => [((a % n) + 0.5) * s, (Math.floor(a / n) + 0.5) * s];
  g.clearRect(0, 0, c.width, c.height);
  for (let a = 0; a < grid.count; a++) {
    const x = (a % n) * s,
      y = Math.floor(a / n) * s,
      seen = run.visited.has(a),
      known = opt.hasMap && a === grid.goal;
    g.fillStyle = a === area ? '#d9b36c' : seen ? '#64724f' : '#ffffff12';
    g.fillRect(x + 4, y + 4, s - 8, s - 8);
    if (seen || known || opt.hasMap) {
      g.fillStyle = a === area ? '#1b1a12' : seen || known ? '#f1efe0' : '#ffffff60';
      g.font = `${known || (a === grid.goal && seen) ? 700 : 500} ${known ? 26 : 22}px sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(known || (seen && a === grid.goal) ? '樅' : grid.label(a), x + s / 2, y + s / 2);
    }
  }
  if (opt.hasMap) {
    g.strokeStyle = '#ffe2a8';
    g.lineWidth = 3;
    g.setLineDash([7, 6]);
    for (const to of grid.links(area))
      if (to >= 0) {
        const [x, y] = mid(area),
          i = grid.links(area).indexOf(to),
          o = mid(old && old[i] >= 0 ? old[i] : to),
          e = mid(to),
          u = o[0] + (e[0] - o[0]) * sweep,
          v = o[1] + (e[1] - o[1]) * sweep,
          l = Math.hypot(u - x, v - y) || 1,
          k = Math.min(0.5, 24 / l);
        g.beginPath();
        g.moveTo(x + (u - x) * k, y + (v - y) * k);
        g.lineTo(u - (u - x) * k, v - (v - y) * k);
        g.stroke();
      }
    g.setLineDash([]);
  }
  $('exits').replaceChildren(
    ...DIRS.flatMap((d) => {
      const to = grid.to(area, d),
        town = to < 0 && kindOf(area) === 'entrance';
      if (to < 0 && !town) return [];
      const e = document.createElement('div');
      e.textContent = `${NAME[d]}　${town ? '密歇' : opt.hasMap ? (to === grid.goal ? '巨型樅樹' : grid.label(to) + (run.visited.has(to) ? '（去過）' : '')) : '不知道通往哪裡'}`;
      if (old && opt.hasMap && !town) {
        const s = document.createElement('s'),
          n = document.createElement('em');
        s.textContent = grid.label(old[DIRS.indexOf(d)]);
        n.textContent = to === grid.goal ? '巨型樅樹' : grid.label(to);
        e.replaceChildren(`${NAME[d]}　`, s, ' → ', n);
      }
      return [e];
    }),
  );
  labelCompass();
  $('where').firstElementChild.textContent = nameOf(area);
  $('where').lastElementChild.textContent = `迷路森林 ${grid.label(area)}　走過 ${run.visited.size}／${grid.count} 區`;
}
// 指南針：看得到面向哪一邊；手上也有地圖時，方位下面多寫那條路通往哪一區。
const needles = DIRS.map((d, i) => {
  const e = document.createElement('div');
  e.innerHTML = '<b></b><span></span>';
  e.firstChild.textContent = NAME[d];
  $('compass').append(e);
  return { e, angle: (i * Math.PI) / 2 };
});
function labelCompass() {
  needles.forEach(({ e }, i) => {
    const to = grid.to(area, DIRS[i]),
      town = to < 0 && kindOf(area) === 'entrance' && DIRS[i] === 'S';
    e.classList.toggle('shut', to < 0 && !town);
    e.lastChild.textContent =
      to < 0 ? (town ? '密歇' : '沒有路') : opt.hasMap ? (to === grid.goal ? '巨型樅樹' : grid.label(to)) : '';
  });
  const m = $('facing');
  m.hidden = !opt.hasCompass;
  m.style.left = `${(((area % grid.size) + 0.5) / grid.size) * 100}%`;
  m.style.top = `${((Math.floor(area / grid.size) + 0.5) / grid.size) * 100}%`;
}
function turnCompass() {
  for (const { e, angle } of needles) {
    const off = Math.atan2(Math.sin(angle + yaw), Math.cos(angle + yaw)),
      k = off / 1.75;
    e.style.transform = `translateX(${(k * 170).toFixed(1)}px) translateX(-50%)`;
    e.style.opacity = Math.max(0, Math.min(1, (1 - Math.abs(k)) * 5));
  }
  $('facing').style.transform = `translate(-50%,-50%) rotate(${(-yaw).toFixed(3)}rad)`;
}
function readOptions() {
  opt.calm = $('calm').checked;
  fight.setEvent(opt.xmas);
  if (query.has('hour')) clock.setHours(+query.get('hour'));
  else clock.sync(); // 跟全塔共用的塔鐘走：現實的日本時間
  sky.setReduceFlicker(opt.calm ? true : 'auto');
  sound.setVolume(+$('volume').value);
  fight.feel.setReducedMotion(opt.calm);
}
function newRun(seed = (Math.random() * 1e9) | 0) {
  grid = new WarpGrid({ size: 6, seed });
  dwell = new DwellClock(PERIOD, TELEGRAPH);
  // 地標沿對角線錯開，相鄰的兩區不會長一樣。
  const shift = Math.floor(mulberry32(seed)() * 6),
    marks = Array.from({ length: grid.count }, (_, a) => ((a % 6) + Math.floor(a / 6) * 2 + shift) % LANDMARKS.length);
  run = {
    seed: seed % 100000,
    marks,
    shuffles: new Array(grid.count).fill(0),
    visited: new Set(),
    entered: 0,
    warps: 0,
    crystals: 3,
    time: 0,
    done: false,
    found: false,
    practice: playing && practice,
  };
  guide('');
  fight.reset(grid, seed, true);
  fight.me.col = START_COL;
  folded = false;
  trade = createTrade({ purse: fight.me, now: () => run.time * 1000 });
  syncGear();
  yaw = 0;
  pitch = 0.16;
  if (run.practice) {
    syncGear();
    run.found = true;
    enter(grid.goal, 0, 21);
  } else enter(grid.entrance, 0, 20);
}
function lock() {
  if (!mobile) renderer.domElement.requestPointerLock?.()?.catch?.(() => {});
} // 不能鎖定滑鼠時，改用按住拖曳
function openMenu() {
  playing = false;
  sound.hush(true);
  keys.clear();
  document.exitPointerLock?.();
  $('menu').hidden = false;
  $('hud').hidden = true;
  $('start').textContent = '重新出發';
  $('resume').hidden = false;
}

$('menu').firstElementChild.addEventListener('submit', (e) => {
  e.preventDefault();
  sound.start();
  sound.hush(false);
  readOptions();
  playing = true;
  newRun();
  $('menu').hidden = true;
  $('hud').hidden = false;
  playing = true;
  lock();
  if (run.practice) toast('往前走近巨樅。', 4);
  else toast('左前方是老傑夫的攤位，靠近按 F。買了地圖才能進森林。', 8);
});
$('resume').addEventListener('click', () => {
  readOptions();
  $('menu').hidden = true;
  $('hud').hidden = false;
  playing = true;
  sound.hush(false);
  drawMap();
  lock();
});
$('volume').addEventListener('input', () => sound.setVolume(+$('volume').value));
addEventListener('keydown', (e) => {
  if (!playing) return;
  if (talk) {
    if (['Escape', 'KeyP', 'KeyF'].includes(e.code)) {
      e.preventDefault();
      if (!e.repeat) hush();
    }
    const c = !e.repeat && /^(Digit|Numpad)[1-9]$/.test(e.code) && talk[+e.code.at(-1) - 1];
    if (c && !c.off) c.go();
    return;
  }
  if (e.code === 'Space') e.preventDefault();
  keys.add(e.code);
  if (e.repeat) return;
  if (e.code === 'Space') jumpAsked = 0.14; // 落地前一瞬間按也算
  if (e.code === 'KeyM') {
    if (!trade.has[MAP]) toast('你還沒有地圖。老傑夫在森林入口賣。', 2.5);
    else {
      folded = !folded;
      syncGear();
      drawMap();
      toast(folded ? '收起地圖。' : '拿出地圖。', 1.5);
    }
  }
  if (e.code === 'KeyF') pick.dispatch({ id: 'world.interact', target: pick.getInteractTarget() });
  if (e.code === 'KeyK') fight.skipLesson();
  if (e.code === 'KeyE') fight.thrust();
  if (e.code === 'KeyZ') fight.drink();
  if (e.code.startsWith('Shift')) shiftAt = performance.now();
  if (e.code === 'KeyT') noMap() ? toast('先跟老傑夫買地圖。', 2.5) : crystal();
  if (e.code === 'KeyP') openMenu();
});
addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (playing && e.code.startsWith('Shift') && performance.now() - shiftAt < 190) dodge();
}); // 點一下 Shift 是閃避，按住是快跑
addEventListener('blur', () => keys.clear());
let shiftAt = -1e9,
  drag = 0,
  pressed = 0,
  travelled = 0;
const wish = () => {
  const f = (keys.has('KeyW') || keys.has('ArrowUp')) - (keys.has('KeyS') || keys.has('ArrowDown')),
    r = (keys.has('KeyD') || keys.has('ArrowRight')) - (keys.has('KeyA') || keys.has('ArrowLeft'));
  return f || r
    ? new THREE.Vector3(-Math.sin(yaw) * f + Math.cos(yaw) * r, 0, -Math.cos(yaw) * f - Math.sin(yaw) * r).normalize()
    : null;
};
function dodge() {
  if (!airborne && !moving) fight.dodge(wish());
}
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
// 滑鼠已鎖定：按下就砍。還沒鎖定：按住拖曳是轉視角，點一下才是砍。
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (!playing || talk) return;
  if (e.button === 2) return dodge();
  if (e.button) return;
  if (document.pointerLockElement) return fight.attack();
  drag = 1;
  pressed = performance.now();
  travelled = 0;
  lock();
});
addEventListener('pointerup', (e) => {
  if (drag && !e.button && playing && travelled < 6 && performance.now() - pressed < 250) fight.attack();
  drag = 0;
});
addEventListener('pointermove', (e) => {
  if (playing && !talk && (drag || document.pointerLockElement)) {
    travelled += Math.abs(e.movementX) + Math.abs(e.movementY);
    yaw -= e.movementX * 0.0026;
    pitch = Math.min(1.1, Math.max(-0.45, pitch + e.movementY * 0.0022));
  }
});

// ── 老傑夫的對話 ──
const pick = createInteractTargets({ blocked: () => !!talk || !playing || moving || !fight.control });
function say(text, choices) {
  talk = choices;
  $('line').textContent = text;
  $('purse').textContent = `${fight.me.col.toLocaleString()} Col`;
  $('choices').replaceChildren(
    ...choices.map((c, i) => {
      const b = document.createElement('button'),
        n = document.createElement('kbd'),
        t = document.createElement('span');
      b.type = 'button';
      n.textContent = i + 1;
      t.textContent = c.label;
      b.append(n, t);
      if (c.note) {
        const m = document.createElement('small');
        m.textContent = c.note;
        t.append(m);
      }
      if (c.tag) {
        const g = document.createElement('em');
        g.textContent = c.tag;
        b.append(g);
      }
      b.disabled = !!c.off;
      b.addEventListener('click', c.go);
      return b;
    }),
  );
  $('talk').hidden = false;
  $('choices').querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
}
function hush() {
  talk = null;
  $('talk').hidden = true;
  $('hud').classList.remove('talking');
  lock();
}
function meet() {
  keys.clear();
  drag = 0;
  document.exitPointerLock?.();
  $('hud').classList.add('talking');
  counter(noMap() ? '要進森林？先買地圖。沒有地圖的人，我不讓他從這裡進去。' : '還要什麼？');
}
function counter(text) {
  const item = (id) => {
    const g = GOODS[id],
      full = trade.full(id),
      short = g.price - fight.me.col;
    return {
      label: `${g.name} ${g.en}`,
      note: g.note,
      tag: full ? (id === POTION ? '帶滿了' : '已經有了') : `${g.price.toLocaleString()} Col`,
      off: full,
      go: () =>
        short > 0
          ? counter(
              `${REFUSE.not_enough_col}還差 ${short.toLocaleString()} Col。森林裡的醉狂猿人，一隻有 260 到 380 Col。`,
            )
          : id === MAP && !passed
            ? exam()
            : sold(id),
    };
  };
  say(text, [item(COMPASS), item(MAP), item(POTION), { label: '離開', go: hush }]);
}
function sold(id) {
  if (noMap() && id !== MAP && fight.me.col - GOODS[id].price < GOODS[MAP].price)
    return counter('買了這個，你就沒錢買地圖了。先買地圖。');
  const r = trade.buy(id);
  if (!r.ok) return counter(REFUSE[r.reason] || `沒有成交（${r.reason}）。`);
  sound.coin();
  syncGear();
  drawMap();
  counter(
    {
      [MAP]: '拿好，可以進去了。巨型樅樹在最北邊。同一個地方站滿一分鐘，路就會換，換了就重新看一次。',
      [COMPASS]: '它只告訴你北邊在哪，不告訴你路通到哪。',
      [POTION]: '省著喝。',
    }[id],
  );
}
// 他本來不賣地圖給單人；臨時攤位改成看圖測驗全對就賣。
function exam() {
  const roads = DIRS.map((d) => ({ dir: NAME[d], at: grid.to(area, d) }))
      .filter((q) => q.at >= 0)
      .map((q) => ({ dir: q.dir, to: grid.label(q.at) })),
    list = mapQuiz(roads);
  const ask = (k, lead = '') => {
    if (k === list.length) {
      passed = true;
      return say(`${lead}三題都對。先學會看圖，再談價錢。現在可以談了。`, [
        { label: '買地圖', tag: `${GOODS[MAP].price.toLocaleString()} Col`, go: () => sold(MAP) },
        { label: '再想想', go: () => counter('想好了再說。') },
      ]);
    }
    const q = list[k];
    say(
      `${lead}第 ${k + 1} 題，共 ${list.length} 題。${q.ask}`,
      q.choices.map((c, i) => ({
        label: c,
        go: () => (i === q.right ? ask(k + 1, '對。') : ask(k, `不對。${q.why}再答一次。`)),
      })),
    );
  };
  say('你一個人？地圖只有一張的隊伍，我不賣，單人也一樣。可是放你空手進去，更糟。看圖考三題，全對就破例賣你。', [
    { label: '考', go: () => ask(0) },
    { label: '先不要', go: () => counter('學會看圖再來。') },
  ]);
}
const MIST = new THREE.Color('#7f8e9d'),
  step = new THREE.Vector3(),
  tagAt = new THREE.Vector3();
function simulate(dt) {
  const dir = playing && !moving && !talk ? wish() : null,
    free = fight.control,
    fast = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && fight.canSprint && free === 1,
    want = dir ? (fast ? SPRINT : RUN) * free : 0;
  speedNow += (want - speedNow) * Math.min(1, dt * 10);
  if (want) {
    step.copy(dir);
    const turn = Math.atan2(step.x, step.z) - heading;
    if (fight.turning) heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 12);
    player.addScaledVector(step, speedNow * dt);
    stride += speedNow * dt;
    if (!airborne && stride > (fast ? 3 : 1.9)) {
      stride = 0;
      sound.step();
    }
    const out = forest.resolve(player);
    if (out) leave(out);
  }
  if (playing && !moving) {
    const down = fight.update(dt, {
      sprinting: fast && !!want,
      resolve() {
        const out = forest.resolve(player);
        if (out) leave(out);
      },
    });
    if (down && area === grid.goal)
      return void (run.practice
        ? travel(grid.goal, 0, 21, () => {
            yaw = 0;
            pitch = 0.16;
            fight.me.potions = Math.max(3, fight.me.potions);
            toast('再來一次。藥水補滿了。', 4);
          })
        : travel(grid.entrance, 0, 20, () => toast('你被送回森林入口。跟老傑夫補好藥水，馬上可以再去巨樅。', 5.5)));
    if (down) return void travel(grid.entrance, 0, 20, () => toast('你被送回森林入口。猿人還在原來那一區。', 4.5));
  }
  if (area >= 0) {
    const floor = forest.support(player);
    jumpAsked -= dt;
    if (!airborne && jumpAsked > 0 && playing && !moving && fight.jump()) {
      airborne = true;
      vy = JUMP;
      jumpAsked = 0;
      sound.step();
    } else if (!airborne && player.y - floor > 0.55) {
      airborne = true;
      vy = 0;
    }
    if (airborne) {
      vy -= GRAVITY * dt;
      player.y += vy * dt;
      if (vy <= 0 && player.y <= floor) {
        player.y = floor;
        airborne = false;
        vy = 0;
        sound.step();
      }
    } else player.y += (floor - player.y) * Math.min(1, dt * 14);
  }
  if (playing && !moving && !talk && !run.done) {
    // 跟老傑夫說話時不倒數
    if (noMap()) return dwell.enter(); // 還沒買地圖，先不倒數、不計時
    run.time += dt;
    if (dwell.tick(dt)) warp();
    else if (dwell.warning && !warned) {
      warned = true;
      sound.creak(TELEGRAPH);
      toast('腳下的樹根在動。', 2.6);
    }
  }
}
let last = performance.now(),
  frames = 0,
  fpsAt = last;
function frame(t) {
  tick(Math.min(0.05, (t - last) / 1000), t);
  last = t;
  frames++;
  if (t - fpsAt > 1000) {
    $('fps').textContent = `${Math.round((frames * 1000) / (t - fpsAt))} fps`;
    frames = 0;
    fpsAt = t;
  }
  requestAnimationFrame(frame);
}
function tick(dt, t) {
  simulate(dt);
  const level = playing && dwell.warning && !run.done ? 0.35 + (1 - dwell.left / TELEGRAPH) * 0.5 : 0;
  shake += (level - shake) * Math.min(1, dt * 3);
  hero.group.position.copy(player);
  hero.group.rotation.y = heading;
  hero.update(dt, { speed: speedNow < 0.2 ? 0 : speedNow > 7 ? 1.5 : 0.85, grounded: !airborne });
  if (!playing) yaw += opt.calm ? 0 : dt * 0.04;
  cam.update(player, yaw, pitch, dt);
  cam.apply(camera, hero.group);
  if (camera.position.y < forest.area.height(camera.position.x, camera.position.z) + 0.25)
    camera.position.y = forest.area.height(camera.position.x, camera.position.z) + 0.25;
  if (!opt.calm) {
    camera.position.x += Math.sin(t * 0.041) * shake * 0.035;
    camera.position.y += Math.sin(t * 0.057) * shake * 0.03;
  }
  const fov = 58 + (opt.calm ? 0 : Math.max(0, speedNow - RUN) * 1.8);
  if (Math.abs(fov - camera.fov) > 0.05) {
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 6);
    camera.updateProjectionMatrix();
  }
  if (playing) fight.draw(dt);
  see.update(player, dt, true);
  sky.update(clock.tick(dt), dt);
  sky.applyLighting({ sun, hemi, fog: scene.fog, scene, distance: 95, target: player });
  const rim = Math.max(Math.abs(player.x), Math.abs(player.z));
  scene.fog.density *= 1 + Math.max(0, Math.min(1, (rim - 22) / 8)) * 1.3; // 區與區的交界霧比較濃
  if (playing && fight.boss.mist > 0) {
    scene.fog.density += fight.boss.mist * 0.12;
    scene.fog.color.lerp(MIST, fight.boss.mist * 0.75);
  } // 禮物袋的雪霧
  const night = sky.lighting?.night ?? 0;
  lantern.position.set(player.x, player.y + 3.6, player.z);
  // 太陽一弱就開始補光（黃昏、清晨也算），天色照樣變暗，但看得到路
  const dim = snowing ? night : Math.max(night, 1 - Math.min(1, sun.intensity / 0.6));
  lantern.intensity = snowing ? 0 : dim * 9;
  sun.intensity *= 1.5;
  hemi.intensity *= snowing ? 2.2 : 3.2 + dim * 5;
  scene.environmentIntensity = snowing ? 1.5 : 2.1 + dim * 2.4; // 補上樹冠間的散射光，天空模組每幀會重設燈光
  forest.update(dt, { night, shake: opt.calm ? shake * 0.3 : shake });
  stall.update(dt, player, !!talk);
  const shown = pick.update([
    { id: 'jeff', distance: stall.distance(player), range: 1.9, prompt: '跟老傑夫說話', use: meet },
  ]);
  $('prompt').hidden = !shown;
  if (shown) $('prompt').lastElementChild.textContent = shown.prompt;
  const tag = stall.group.visible && !talk && stall.head(tagAt).distanceTo(player) < 18 ? tagAt.project(camera) : null;
  $('name').hidden = !tag || tag.z > 1;
  if (!$('name').hidden)
    $('name').style.transform =
      `translate(${(((tag.x + 1) / 2) * innerWidth).toFixed(1)}px,${(((1 - tag.y) / 2) * innerHeight).toFixed(1)}px) translate(-50%,-100%)`;
  if (playing && opt.hasCompass) turnCompass();
  if (playing) {
    $('dwell').style.opacity = noMap() ? 0 : 1;
    $('dwell').classList.toggle('warn', dwell.warning && !run.done);
    $('dwell').firstElementChild.hidden = run.done;
    $('dwell').children[1].textContent = run.done ? '抵達' : Math.ceil(dwell.left);
    $('dwell').lastElementChild.style.setProperty('--left', dwell.left / dwell.period);
  }
  renderer.toneMappingExposure = 1 + dim * (snowing ? 1.1 : 1.5); // 夜裡仍要看得見路
  renderer.render(scene, camera);
}
readOptions();
newRun(7);
if (query.has('debug'))
  window.f035 = {
    stall,
    get trade() {
      return trade;
    },
    get talk() {
      return talk;
    },
    dodge,
    see,
    cam,
    forest,
    buildArea,
    get s() {
      return {
        airborne,
        vy,
        clip: hero.getState().activeAction,
        jumpDur: hero.animations.find((c) => c.name === 'Jump')?.duration,
        grid,
        dwell,
        run,
        area,
        player,
        yaw,
        night: sky.lighting?.night,
        info: renderer.info.render,
      };
    },
    look: (y, p) => {
      yaw = y;
      pitch = p;
    },
    goto: (a) => travel(a, 0, 14),
    keys,
    warp,
    crystal,
    step(sec, d = 1 / 60) {
      for (let q = 0; q < sec; q += d) simulate(d);
      tick(d, performance.now());
    },
    fight,
    camera,
    clock,
    sky,
    sun,
    hemi,
    scene,
    renderer,
    HALF,
  };
requestAnimationFrame(frame);
$('start').disabled = false;
$('start').textContent = '走進森林';
