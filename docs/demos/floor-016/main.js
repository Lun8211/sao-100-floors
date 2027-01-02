// 第 16 層《濕木雨林與鱷魚王》主程式。層主：@isc777。ai_assisted: true，human_reviewed: false。
// 共用模組：Link Start（S01）、主角 Avatar（S03）、天空（S04）、共用存檔（S06）、觸控 HUD（S08）、HP 公式（S16），一律引用不複製。
import { createVfx, createPost } from './vfx.js';
import * as THREE from 'three';
import { AincradClock } from '../../shared/sky/sky-core.js';
import { AincradSky, loadSkyData, loadPreset } from '../../shared/sky/sky-render.js';
import { launchLinkStartLogin } from '../../shared/link-start-login.js';
import { createActionBridge } from '../../shared/aincrad-hud/action-bridge.js';
import { createTouchHud } from '../../shared/aincrad-hud/hud.js';
import { openSave } from '../../shared/aincrad-save/save.js';
import { hpMax } from '../../shared/stats/stats-core.js';
import { buildWorld, height, floorAt, overhead, DEEP } from './world.js';
import { shadowLayer, shadowBody, mirrorBody, createPools, stats } from './batch.js';
import { setAniso } from './surface.js';
import { lampLit, firstEnv } from './glow.js';
import { createReach } from './reach.js';
import { createStage } from './stage.js';
import { createCroc, createGuard, createFrog, createQilike } from './creatures.js';
import { createTownsfolk, cast } from './townsfolk.js';
import { loadHero, createSheath } from './hero.js';
import { createLife, PEOPLE } from './life.js';
import { createBoats } from './boat.js';
import { createRace } from './regatta.js';
import { createAngling, FISH, weigh, price } from './fishing.js';
import { sketch } from './tackle.js';
import { createStills } from './stills.js';
import { createSupper } from './supper.js';
import { createRation } from './ration.js';
import { createCritters } from './critters.js';
import { createSound } from './sound.js';
import { openRun, syncClear } from './progress.js';
import { createLair } from './lair.js';
import { LAIR } from './lairdata.js';
import { createCards, createJournal } from './journal.js';
import { createQuests } from './quests.js';
import { SIDE } from './sidequests.js';
import { breathe, createFps, createPace, loginKeys, progress, software } from './smooth.js';
import { LANG, tr, ZONES, SPAWN, TOWN, ARENA, NPCS, LINES, QUEST, NEED, MOBS, MOB_DEF, MOVES, BOSS, isSafe, inMaze } from './data.js';

const $ = id => document.getElementById(id), L = (zh, en) => (LANG === 'en' ? en : zh), Q = new URLSearchParams(location.search);
const DEV = Q.get('dev') === '1', clamp = THREE.MathUtils.clamp, KEY = 'sao_floor016_v2', PREF = 'sao_floor016_prefs';
document.documentElement.lang = LANG === 'en' ? 'en' : 'zh-Hant';
const read = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return { ...d }; } };
const write = (k, v) => { if (!DEV) try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 私密瀏覽：只留在記憶體 */ } };
const prefs = read(PREF, { quality: 'auto', volume: .6, reduce: false, hour: document.documentElement.dataset.hour || 'live' });
const run = openRun(KEY, { dev: DEV }), save = run.data;
const persist = () => { const ok = run.save(); drawNote(); return ok; };

// ── 渲染 ──
const touch = matchMedia('(pointer:coarse)').matches; if (touch) document.body.classList.add('touch');
const canvas = $('scene'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; shadowLayer(renderer); renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, 1, .1, 1400);
const sun = new THREE.DirectionalLight(0xfff0d8, 3), hemi = new THREE.HemisphereLight(0xdcebd8, 0x4f5a38, 1);
const moon = new THREE.AmbientLight(0x8fb4bc, 0); scene.add(moon); // 夜裡仍要看得清倒木與水面
sun.castShadow = true; sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 1, far: 260 });
scene.add(sun, sun.target, hemi); scene.fog = new THREE.FogExp2(0xa9c4ac, .006);
const TIERS = { high: [1.55, 2048, 'high', 8, 1], medium: [1.25, 2048, 'medium', 4, .8], low: [.85, 1024, 'mobile', 1, .55] }; // 像素密度、陰影、天空、斜看取樣、精細距離
let sky = null, flatEnv = null; const soft = !DEV && software(renderer);
const pace = createPace({ off: () => DEV || !!TIERS[prefs.quality], start: touch ? 'low' : 'medium', soft, apply: () => applyQuality(), rescale: () => density(), lowered: () => toast(L('畫面跑得慢，已自動改用「流暢」畫質。選單裡可以調回來', 'Running slowly, so quality is now set to Fast. You can change it in the menu'), 6) });
const tier = () => (TIERS[prefs.quality] ? prefs.quality : pace.tier), fps = createFps(() => pace.scale);
function density() { renderer.setPixelRatio(Math.min(devicePixelRatio, TIERS[tier()][0]) * pace.scale); resize(); }
function applyQuality() { vfx.setQuality(tier()); world.setQuality(tier()); const [, sh, sq, an, near] = TIERS[tier()]; setAniso(DEV ? +(Q.get('aniso') || 1) : an); stats.lod = near; if (sun.shadow.mapSize.x !== sh) { sun.shadow.mapSize.set(sh, sh); sun.shadow.map?.dispose(); sun.shadow.map = null; } sky?.setQuality(sq); density(); }
let drawn = -1e9; // 上次畫到螢幕的時間；歸零就會馬上重畫
function resize() { drawn = -1e9; renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);

// ── 狀態 ──
await progress(.12);
const HP = hpMax(32), ATK = .64, sound = createSound(), clock = new AincradClock(), world = buildWorld(scene, renderer);
const P = { pos: new THREE.Vector3(SPAWN.x, 0, SPAWN.z), yaw: Math.PI, hp: HP, speed: 0, phase: 0, air: 0, vy: 0, base: TOWN.deck, act: 0, busy: '', combo: 0, comboT: 0, inv: 0, parry: 0, dodge: 0, counter: 0, lunge: 0, lungeT: 0, trail: 0, trailCol: 0, step: null, bank: 0, fallV: 0, dir: new THREE.Vector3(), bleed: 0, crystals: 3, dead: false, combat: 0, sprint: false, swim: false, wade: 0, wet: 0 };
const cam = { yaw: Math.PI, pitch: .2, dist: touch ? 7.2 : 6.2, k: 1, shake: 0 }; cam.yaw = 0;
const input = { f: 0, b: 0, l: 0, r: 0, charge: 0 };
let syncing = false, running = false, paused = true, talking = null, T = 0, zone = null, lock = null, avatar = null, playerId = 'KIRITO', target = null, ended = false;
let game = null, life = null, boats = null, reach = null, sitting = null, snapCam = false, critters = null, ration = null, sheath = null, lair = null, quests = null; const stage = createStage({ L, touch, reduce: () => prefs.reduce });
const mobs = [], npcs = [], fx = [], pools = createPools(scene), cards = createCards();

const toast = (() => { let h; return (s, sec = 2.6) => { const e = $('toast'); e.textContent = s; e.classList.add('on'); clearTimeout(h); h = setTimeout(() => e.classList.remove('on'), sec * 1e3); }; })();
function label(cls = '') { const e = document.createElement('div'); e.className = cls; $('labels').append(e); return e; }
const proj = new THREE.Vector3();
function place(e, x, y, z, max = 60) { proj.set(x, y, z); const d = proj.distanceTo(camera.position); proj.project(camera); const X = (proj.x + 1) / 2 * innerWidth, Y = (1 - proj.y) / 2 * innerHeight, on = proj.z < 1 && d < max && Math.abs(proj.x) < 1.1 && Math.abs(proj.y) < 1.1 && !(X < (touch ? 250 : 320) && Y < (touch ? 158 : 190)); /* 左上角是血條與任務，名牌不壓上去 */ const show = on ? '' : 'none', at = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px) translate(-50%,-100%)`; if (e.style.display !== show) e.style.display = show; if (on && e._at !== at) e.style.transform = e._at = at; return on; }
function damageText(x, y, z, text, cls = '') { const e = label('dmg ' + cls); e.textContent = text; fx.push({ t: 0, life: .9, step(k) { place(e, x, y + k * 1.3, z); e.style.opacity = 1 - k * k; }, end: () => e.remove() }); }
const vfx = createVfx(scene, { reduce: () => prefs.reduce }), post = createPost(renderer, { warm: [1.03, 1.02, .97], shade: [.93, 1.02, 1], bloom: .42, water: true });
/** 依落點自動選水花或塵土；n 與 size 沿用舊呼叫的大小感 */
function puff(x, y, z, n = 8, size = .5, color) { const k = clamp(size * (.8 + n * .045), .2, 2.6), f = floorAt(x, z); if (!color && f < -.06 && y < .6) vfx.splash(x, z, k); else vfx.dust(x, Math.max(y, f), z, k, color ?? 0x8f8468); }
/** 劍技弧光 */
function slashArc(A, combo) { const heavy = !!A.skill; if (A.line) vfx.pierce(P.pos, P.yaw, 0xcfe8f2); else vfx.arc(P.pos, P.yaw, { heavy, combo, steep: A.clip === 'SkillVertical', color: A.gold ? 0xffc65a : null }); const x = P.pos.x + Math.sin(P.yaw) * 2, z = P.pos.z + Math.cos(P.yaw) * 2; if (P.wade > .08) { if (heavy) for (const a of [-.9, 0, .9]) vfx.splash(P.pos.x + Math.sin(P.yaw + a) * 2.3, P.pos.z + Math.cos(P.yaw + a) * 2.3, .5); else vfx.wake(x, z, .6); } }
/** 命中頓幀：整個戰場一起慢下來，不影響判定順序 */
let stopT = 0; const freeze = s => { stopT = Math.max(stopT, s); };
const from3 = (x, z) => { const d = Math.hypot(x - P.pos.x, z - P.pos.z) || 1; return { x: (x - P.pos.x) / d, y: .15, z: (z - P.pos.z) / d }; };
/** 地面預警圈：從外緣向內填滿，填滿時判定 */
function marker(x, z, r, sec, arc = Math.PI * 2, yaw = 0) { const o = vfx.marker(r, arc), u = o.material.uniforms, p = o.geometry.attributes.position, was = [1e9, 0, 0]; let ry = yaw; const drape = (x, z) => { if (Math.hypot(x - was[0], z - was[1]) < .04 && Math.abs(ry - was[2]) < .01) return; was[0] = x; was[1] = z; was[2] = ry; o.position.set(x, 0, z); o.rotation.y = ry; const s = Math.sin(ry), c = Math.cos(ry); for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getZ(i); p.setY(i, Math.max(floorAt(x + a * c + b * s, z - a * s + b * c), 0) + .13); } p.needsUpdate = true; }; drape(x, z); // 逐點貼著地形，坡地上也看得到完整範圍
  const f = { t: 0, life: sec, step(k) { u.uK.value = k; u.uTime.value = T; }, end() { scene.remove(o); o.geometry.dispose(); o.material.dispose(); }, aim(y) { ry = y; drape(o.position.x, o.position.z); }, move: drape }; fx.push(f); return f; }

// ── 對話、任務 ──
const goals = [() => npcs[0].pos, () => nearestMob()?.pos, () => npcs[3].pos, () => world.gates.filter(g => !g.open).sort((a, b) => Math.hypot(a.x - P.pos.x, a.z - P.pos.z) - Math.hypot(b.x - P.pos.x, b.z - P.pos.z))[0], () => (Math.hypot(P.pos.x - ARENA.x, P.pos.z - ARENA.z) < ARENA.r ? boss.pos : lair.goal()), () => npcs[0].pos, () => null];
function nearestMob() { return mobs.filter(m => !m.dead && NEED[m.kind] && save[m.kind] < NEED[m.kind]).sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos))[0]; }
function drawQuest() {
  $('q-title').textContent = L('主線《沉默的雨林》', 'Main: The Silent Rainforest');
  $('q-text').textContent = save.step === 4 && lair ? lair.quest() : tr(QUEST[save.step]) + (save.step === 1 ? L(`：沼澤鱷 ${save.croc}/${NEED.croc}、蛙兵 ${save.frog}/${NEED.frog}`, `: crocs ${save.croc}/${NEED.croc}, frogs ${save.frog}/${NEED.frog}`) : save.step === 3 ? ` ${save.gates.length}/3` : '');
  $('i-crystal').textContent = L('回復結晶 ', 'Crystal ') + P.crystals + (touch ? '' : ' [F]'); $('i-antidote').textContent = L('止血膏 ', 'Salve ') + save.salve + (touch ? '' : ' [G]');
}
/** 存檔有狀況時，任務下方一直留著一行說明；沒事就收起來 */
function drawNote() {
  const s = run.blocked ? L('讀不到本層的舊進度，這次遊玩不會儲存', 'Your saved progress could not be read. This session is not being saved') : run.failed ? L('這個瀏覽器存不了本層進度，關掉分頁就會消失', 'This browser cannot save floor progress. It will be lost when you close the tab') : save.pendingClear && !syncing ? L('通關還沒寫進共用存檔，重新進入本層會再試一次', 'Your clear is not in the shared save yet. Reopen this floor to retry') : '';
  $('save-note').textContent = s; $('save-note').hidden = !s;
}
/** 要玩家決定才能繼續的存檔問題。按 Esc 等於選最後一個（不動存檔） */
function ask(title, text, options) {
  return new Promise(done => {
    paused = true; stopInput(); const d = $('ask'); let pick = options.length - 1;
    $('ask-title').textContent = title; $('ask-text').textContent = text;
    $('ask-row').replaceChildren(...options.map((t, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = () => { pick = i; d.close(); }; return b; }));
    d.addEventListener('close', () => { paused = false; canvas.focus({ preventScroll: true }); done(pick); }, { once: true }); d.showModal();
  });
}
function advance(n) { save.step = n; persist(); drawQuest(); toast(L('任務更新：', 'Quest: ') + tr(QUEST[n])); sound.play('ui'); }
function talk(n) {
  let i = 0; const s = save.step;
  if (n.id === 'talia') { i = [0, 1, 2, 3, 4, 5, 5][s]; if (s === 0) advance(1); else if (s === 5) { advance(6); sound.play('win'); } }
  if (n.id === 'sia') { if (s < 2) i = 0; else if (s === 2) { i = 1; save.salve = 3; advance(3); } else { i = s === 4 ? 3 : s > 4 ? 4 : 2; save.salve = Math.max(3, quests?.perk('salve') || 0); P.crystals = Math.max(3, P.crystals); persist(); drawQuest(); } }
  n.turn = Math.atan2(P.pos.x - n.pos.x, P.pos.z - n.pos.z); say(n, `${tr(n.name)}・${tr(n.role)}`, tr(LINES[n.id][Math.min(i, LINES[n.id].length - 1)]), [...(quests?.offers(n.id) || []), ...extra(n, s)]);
}
/** 主線以外可以多聊的事 */
function extra(n, s) {
  if (n.id === 'baru') return [[L('幫你守一輪爐', 'Let me mind the stills'), () => play(createStills)]];
  if (n.id === 'talia' && s !== 0 && s !== 5) return [[L('今天水位多少？', 'How is the water today?'), () => say(n, `${tr(n.name)}・${tr(n.role)}`, level())]];
  return [];
}
/** 塔莉亞報水位：依時辰、水閘與攻略進度變化 */
function level() { const h = clock.time.hours, dew = h > 4 && h < 10, n = (2.6 + Math.sin(h / 24 * Math.PI * 2 - 1) * .3 - save.gates.length * .25 + (save.cleared ? -.2 : 0)).toFixed(1); return save.cleared ? L(`塔腳刻度 ${n} 公尺，還在退。今天的鑼可以多敲一聲，留給旅人。`, `${n} metres at the tower, and still falling. The gong can afford one more stroke today, for travellers.`) : dew ? L(`塔腳刻度 ${n} 公尺。昨晚的露水收了十一桶，夠住戶喝到傍晚。`, `${n} metres at the tower. We wrung eleven barrels of dew last night. Enough for the homes until dusk.`) : L(`塔腳刻度 ${n} 公尺。都是喝不得的水，再漲也沒用。`, `${n} metres at the tower. None of it fit to drink, however high it climbs.`); }
/** 對話框；choices 為 [[按鈕文字, 函式]]，放在「知道了」前面 */
function say(who, name, line, choices = [], ok = L('知道了', 'Got it')) {
  talking = who; stopInput(); $('talk-name').textContent = name; $('talk-line').textContent = line; $('talk-row').querySelectorAll('.pick').forEach(b => b.remove());
  for (const [text, fn] of choices) { const b = document.createElement('button'); b.type = 'button'; b.className = 'pick'; b.textContent = text; b.onclick = () => { hush(); fn(); }; $('talk-ok').before(b); }
  $('talk-ok').className = choices.length ? 'alt' : ''; $('talk-ok').textContent = ok; $('talk').hidden = false; document.body.classList.add('talking'); ($('talk-row').querySelector('.pick') || $('talk-ok')).focus({ preventScroll: true });
}
function hush() { document.body.classList.remove('talking'); talking = null; $('talk').hidden = true; canvas.focus({ preventScroll: true }); }
$('talk-ok').onclick = hush;

// ── 日常活動 ──
/** 紀錄板：鎮民的成績接上玩家的一起排。競舟比秒數，秤魚比公斤 */
const HOUSE = { race: [['東戈', 'Dongo', 82.4], ['佩塔', 'Petta', 83.9], ['盧卡', 'Luka', 85.1], ['凱伊', 'Kai', 93.6]], catch: [['哈坎', 'Hakan', 9.4], ['盧卡', 'Luka', 6.1], ['烏瑪', 'Uma', 3.8], ['凱伊', 'Kai', 1.2]] };
function boards() {
  const mix = (id, up) => { const me = save.best?.[id]; return [...HOUSE[id].map(([z, e, v]) => [L(z, e), v]), ...(me ? [[playerId, me, true]] : [])].sort((a, b) => (up ? a[1] - b[1] : b[1] - a[1])).slice(0, 5); };
  world.signs.table('race', L('穿根競舟', 'Root-Arch Regatta'), mix('race', true).map(([n, v, me]) => [n, `${Math.floor(v / 60)}:${(v % 60).toFixed(1).padStart(4, '0')}`, me]), L('報名找盧卡，或到渡船小棧', 'Ask Luka, or sign up at the landing'));
  world.signs.table('catch', L('最重的一尾', 'Heaviest Catch'), mix('catch').map(([n, v, me]) => [n, L(`${v.toFixed(1)} 公斤`, `${v.toFixed(1)} kg`), me]), L('秤魚找哈坎', 'Weigh in with Hakan'));
}
/** 記錄成績並付獎金：同一項一天只付一次，之後表現更好就補差額 */
function record(id, v, col, low = false) {
  const best = save.best ||= {}, paid = save.paid ||= {}, better = v > 0 && (best[id] === undefined || (low ? v < best[id] : v > best[id])), day = clock.time.aincradDay, was = paid[id]?.[0] === day ? paid[id][1] : 0, pay = Math.max(0, col - was); if (better) best[id] = v; if (pay) { paid[id] = [day, col]; purse(pay); } persist();
  return { best: better, top: best[id] || 0, prize: pay ? L(`獎金 ${pay} 珂爾`, `Prize: ${pay} Col`) : L('今天的獎金領過了，成績照記', 'Prize already paid today. The score still counts') };
}
async function purse(col) { if (DEV) return; try { const store = openSave({ floor: 16 }), st = await store.load(); if (st.status === 'ok' || st.status === 'empty') await store.patch(w => { w.enterFloor(); w.addCol(col); }); store.close(); } catch (e) { console.warn('[floor-016] 獎金未寫入共用存檔', e); } }
/** 支線的報酬與世界旗標寫進共用存檔。有 id 的報酬會在同一次寫入裡記下「發過了」，所以載入時可以放心補發，不會多給 */
async function pay(list) {
  if (DEV) return; try {
    const store = openSave({ floor: 16 }), st = await store.load(), had = st.doc?.floor016_world?.paid || [], due = [list].flat().filter(r => !r.id || !had.includes(r.id));
    if (due.length && (st.status === 'ok' || st.status === 'empty')) {
      const r = await store.patch(w => {
        const own = w.world() || {}, paid = [...own.paid || []], n = paid.length; w.enterFloor();
        for (const { id, col = 0, items = [], flags = [] } of due) { if (id && paid.includes(id)) continue; if (id) paid.push(id); if (col) w.addCol(col); for (const q of items) w.addItem(q.id, q.n, { category: q.category, name_zh: q.zh, name_en: q.en }); for (const f of flags) w.setFlag(f, true); }
        if (paid.length > n) w.setWorld({ ...own, paid });
      }); if (!r.ok) throw new Error(r.reason || r.status);
    } store.close();
  } catch (e) { console.warn('[floor-016] 支線報酬未寫入共用存檔，下次載入會再補', e); }
}
/** 開始一場活動；結束一律走 quit() */
function play(make, ...a) {
  if (game || P.dead || boss.active || P.air > 0) return false; standUp(); stopInput(); lock = null; target = null; P.act = P.combat = 0; P.step = null; P.busy = ''; avatar.setForm?.('relaxed', { animate: false }); avatar.setEmote?.(null); const ev = make(HOOK, ...a);
  stage.cut(() => { game = ev; $('toast').classList.remove('on'); ev.begin(); snapCam = true; }).then(() => { if (game === ev) ev.ready?.(); }); return true;
}
function quit() { const ev = game; if (!ev || ev.closing) return; ev.closing = true; stage.cut(() => { ev.end(); stage.close(); game = null; reach.free(); P.tilt = P.heel = P.sink = 0; if (!P.boat) P.pos.y = P.base = floorAt(P.pos.x, P.pos.z, P.pos.y); cam.yaw = P.yaw + Math.PI; cam.pitch = .2; snapCam = true; canvas.focus({ preventScroll: true }); }); }
/** 把主角搬到別處：放下船、站起來、鏡頭直接跟上 */
function warp(x, z, yaw) { boats?.drop(); standUp(); stopInput(); lock = target = null; P.air = P.vy = P.act = P.speed = 0; P.busy = ''; P.step = null; P.swim = false; P.pos.set(x, 0, z); P.pos.y = P.base = Math.max(floorAt(x, z), -1.28); P.yaw = yaw; cam.yaw = yaw + Math.PI; cam.pitch = .2; cam.k = 1; snapCam = true; }
/** 撿到東西：錢進共用存檔，結晶最多帶五顆。回傳一句說明 */
function loot(col, n = 0) { purse(col); const k = Math.min(5, P.crystals + n) - P.crystals; P.crystals += Math.max(0, k); drawQuest(); return L(`獲得 ${col} 珂爾${k > 0 ? `、回復結晶 ${k} 顆` : ''}`, `You gain ${col} Col${k > 0 ? ` and ${k} crystal${k > 1 ? 's' : ''}` : ''}`); }
/** 營地補給；支線的結果會讓補給多一點 */
function refill() { P.crystals = Math.max(P.crystals, quests?.perk('barrel') === 'front' ? 4 : 3); save.salve = Math.max(save.salve, 3, quests?.perk('salve') || 0); P.hp = HP; P.bleed = 0; if (quests?.perk('shell') === 'b') P.fed = Math.max(P.fed || 0, 150); persist(); drawQuest(); }
const HOOK = { tr, warp, loot, refill, stop: () => stopInput(), say, hush, card: (...a) => cards.push(...a), drawQuest: () => drawQuest(), spawnMob: s => spawnMob(s), removeMob: m => removeMob(m), L, stage, world, scene, P, sound, vfx, after, quit, record, purse, floorAt, save, persist, clock, toast, get life() { return life; }, get reach() { return reach; }, get avatar() { return avatar; }, cam: camera, touch, snap() { snapCam = true; }, shake(k) { cam.shake = Math.max(cam.shake, k); }, playerId: () => playerId, get mobs() { return mobs; }, get npcs() { return npcs; }, get boats() { return boats; }, get mood() { return moodName(); }, boards: () => boards(),
  // ── 支線用 ──
  dev: DEV, pay, label, place, get critters() { return critters; }, busy: () => !!game || (boss.active && !boss.dead), hold() { paused = true; stopInput(); }, unhold() { paused = false; canvas.focus({ preventScroll: true }); }, emit: (n, d) => quests?.emit(n, d), perk: k => quests?.perk(k), story: () => [$('q-title').textContent, $('q-text').textContent], reveal: (x, z, r) => LAIR.maze.reveal(x, z, r),
  /** 迷根林地圖上的支線標記 */
  marks: draw => quests?.marks((x, z, k) => { if (k === 'now' || k === 'new' || k === 'back') draw(x, z, PIN[k]); }),
  /** 讓某個人（或某塊告示）開口說話，附選項 */
  speak(id, text, choices, ok) { const n = npcs.find(q => q.id === id), q = n ? null : life.folk[id]; if (n) { if (!n.held) n.turn = Math.atan2(P.pos.x - n.pos.x, P.pos.z - n.pos.z); say(n, `${tr(n.name)}・${tr(n.role)}`, text, choices, ok); } else if (q) { q.tell = 9; say({ pos: q.pos, q }, `${tr(PEOPLE[id].name)}・${tr(PEOPLE[id].role)}`, text, choices, ok); } else { const p = quests.post(id); say({ pos: new THREE.Vector3(p.x, P.pos.y, p.z) }, tr(SIDE.places[id]), text, choices, ok); } },
  /** 這個人現在在哪裡；h 為頭上標記的高度 */
  whereIs(id) { const n = npcs.find(q => q.id === id); if (n) return n.held ? null : { x: n.pos.x, y: n.pos.y, z: n.pos.z, h: n.short ? 2.35 : 2.62 }; const q = life?.folk[id]; return q && !q.held ? { x: q.pos.x, y: q.pos.y, z: q.pos.z, h: (q.base === 'sit' ? 1.5 : 2.15) * q.group.scale.y } : null; },
  /** 在另一個區域的目標，改指向通往那裡的門 */
  via(z) { const a = inMaze(0, z), b = inMaze(0, P.pos.z); return a === b ? null : b ? { x: LAIR.camp.x, z: LAIR.camp.mouth } : { x: LAIR.gate.x, z: LAIR.gate.south }; },
  /** 借一個人跟著主角走；free() 後回到原來的位置 */
  borrow(id) {
    const n = npcs.find(q => q.id === id); if (!n) { const q = life.hold(id), s = q.stops[0].p; return { pos: q.pos, g: q.group, p: q, home: { x: s.x, y: s.y, z: s.z, h: 2.15 }, turn(a) { q.yaw = a; }, free: () => life.free(id) }; }
    const home = n.pos.clone(), p = n.person, was = { base: p.base, arms: p.arms, o: p.o, speed: p.speed }; n.held = true; n.solid.off = true; return { pos: n.pos, g: n.g, p, home: { x: home.x, y: home.y, z: home.z, h: 2.62 }, free() { n.held = false; n.solid.off = false; n.pos.copy(home); n.g.position.copy(home); n.g.rotation.y = n.face; Object.assign(p, was); } };
  },
  /** 把野怪嚇退：往 (x, z) 方向退開，幾秒內不追人 */
  scare(m, x, z) { stagger(m, .5); m.aggro = false; m.shy = 6; m.yaw = Math.atan2(x, z); vfx.splash(m.pos.x, m.pos.z, .6); },
  /** 世界座標換成畫面像素；背後的點回傳 null */
  project(p, dy = 0) { proj.copy(p).y += dy; proj.project(camera); return proj.z < 1 ? [(proj.x + 1) / 2 * innerWidth, (1 - proj.y) / 2 * innerHeight] : null; } };
const PIN = { new: '#ffd24a', back: '#7fd6ea', now: '#7fd6ea' };
/** 頭上的短句 */
let bubble = null; function chat(id) { const r = life.say(id); bubble?.e.remove(); const e = label('say'); e.innerHTML = '<b></b><span></span>'; e.firstChild.textContent = r.name; e.lastChild.textContent = r.text; bubble = { e, q: r.q }; sound.play('ui'); }
/** 和鎮民說話：有活動可做的人會開口邀你，其他人閒聊一句 */
function greet(t) {
  const q = t.q, more = quests?.offers(t.id) || [], A = { luka: invite, hakan: angler, uma: cook }[t.id]; if (!A && !more.length) { chat(t.id); return; } const r = life.say(t.id), name = `${r.name}・${tr(PEOPLE[t.id].role)}`; if (A) A({ pos: q.pos, q }, name, r.text, more); else say({ pos: q.pos, q }, name, r.text, more, L('下次吧', 'Not now'));
}
const invite = (who, name, line, more = []) => say(who, name, line, [...more, [L('參加穿根競舟', 'Enter the regatta'), () => play(createRace)], [L('借一艘船', 'Borrow a boat'), borrow], ...lair.ferry()], L('下次吧', 'Not now'));
/** 哈坎：秤魚收魚、借竿、翻魚譜 */
const angler = (who, name, line, more = []) => { const n = (save.creel || []).length; say(who, name, n ? L(`簍子裡 ${n} 尾，拿來秤秤。`, `${n} in the creel. Put them on the scale.`) : line, [...more, ...(n ? [[L('秤魚賣魚', 'Weigh and sell'), () => sell(who, name)]] : []), [L('在這裡釣魚', 'Fish here'), () => angle(world.spots.cast[0])], [L('看魚譜', 'Fish log'), openLog]], L('下次吧', 'Not now')); };
const angle = spot => play(createAngling, { spot });
/** 烏瑪：三尾魚換一碗湯。生命補滿，三分鐘內脫離戰鬥後回血快一倍 */
const cook = (who, name, line, more = []) => { const n = (save.creel || []).length; say(who, name, n >= 3 ? L('魚拿來，我幫你下鍋。三尾一碗。', 'Hand me the fish. Three to a bowl.') : `${line}${n ? L(`（還差 ${3 - n} 尾魚）`, ` (${3 - n} more fish needed)`) : ''}`, n >= 3 ? [...more, [L('煮一鍋鮮（三尾魚）', 'Cook a stew (three fish)'), supper]] : more, n >= 3 || more.length ? L('下次吧', 'Not now') : undefined); };
function supper() {
  const list = [...(save.creel || [])].sort((a, b) => price(a.id, a.cm) - price(b.id, b.cm)), pot = list.slice(0, 3); play(createSupper, { names: pot.map(r => tr(FISH[r.id])), done() { save.creel = list.slice(3); persist(); P.hp = HP; P.bleed = 0; const long = quests?.perk('stew'); P.fed = long ? 300 : 180; quests?.emit('supper', {}); toast(L(`一碗熱湯下肚：生命全滿，${long ? '五' : '三'}分鐘內脫離戰鬥後回血快一倍`, `A hot bowl of stew: health restored, and you recover twice as fast out of combat for ${long ? 'five' : 'three'} minutes`), 4); } });
}
/** 賣掉魚簍裡的魚；最重的一尾掛上紀錄板，當天第一次有加碼 */
function sell(who, name) {
  const list = (save.creel || []).map(r => ({ ...r, kg: weigh(r.id, r.cm), col: price(r.id, r.cm) })), top = list.reduce((a, b) => (b.kg > a.kg ? b : a)), sum = Math.round(list.reduce((a, b) => a + b.col, 0) * (quests?.perk('barrel') === 'caravan' ? 1.1 : 1)), place = 1 + HOUSE.catch.filter(r => r[2] > top.kg).length, info = record('catch', +top.kg.toFixed(2), [60, 40, 25, 10][place - 1] || 10); save.creel = []; persist(); purse(sum); boards(); sound.play('good');
  say(who, name, L(`最重的是${FISH[top.id].zh}，${top.kg.toFixed(2)} 公斤。${list.length} 尾算你 ${sum} 珂爾。`, `Heaviest is the ${FISH[top.id].en}, ${top.kg.toFixed(2)} kg. ${list.length} fish, ${sum} Col.`) + (info.best ? L('今天的板子上有你的名字了。', ' Your name goes on the board.') : '') + ' ' + info.prize);
}
/** 魚譜：釣過的上色，沒釣過的只有剪影和線索 */
function openLog() {
  const m = $('log'), log = save.fish || {}, ids = Object.keys(FISH).filter(id => !FISH[id].junk), n = ids.filter(id => log[id]).length; paused = true; stopInput();
  m.innerHTML = `<h2>${L('魚譜', 'Fish Log')}　<small>${n}／${ids.length}</small></h2><ul>${ids.map(id => { const q = FISH[id], r = log[id]; return `<li class="${r ? 'on' : ''}"><img alt="" src="${sketch(id, !!r)}"><b>${r ? tr(q) : '？？？'}</b><span>${tr(q.at)}</span><i>${r ? L(`最大 ${r.best.toFixed(1)} 公分，共 ${r.n} 尾`, `Best ${r.best.toFixed(1)} cm, ${r.n} caught`) : L('還沒釣到', 'Not caught yet')}</i></li>`; }).join('')}</ul><div class="row"><button type="button">${L('合上', 'Close')}</button></div>`;
  m.querySelector('button').onclick = () => m.close(); m.showModal();
}
$('log').addEventListener('close', () => { paused = false; canvas.focus({ preventScroll: true }); });
function borrow() { const b = boats.list.slice(0, 3).find(q => !q.gone); if (b) boats.board(b); }
/** 坐下：長椅、樹墩與火塘邊的草蓆，一走動就站起來 */
function sit(s) { sitting = s; stopInput(); P.pos.set(s.p.x, s.p.y, s.p.z); P.base = s.p.y; P.yaw = s.yaw; P.speed = 0; avatar.setEmote(s.h < .3 ? 'SitGround' : 'SitBench', { fadeIn: .25 }); toast(L('坐下歇一會兒，走動就會起身', 'You take a seat. Move to stand up')); return true; }
function standUp() { if (!sitting) return; const s = sitting; sitting = null; avatar.setEmote(null, { fadeIn: .2 }); P.pos.x += Math.sin(s.yaw) * .3; P.pos.z += Math.cos(s.yaw) * .3; }
/** 能拋竿的地方：西棧橋四處、濕木哨站的木台 */
const casts = () => [...world.spots.cast, world.spots.watch.pier];
function interact() {
  if (talking || P.dead || !target) return false; if (target.run) { target.run(); return true; }
  if (target.kind === 'npc') talk(target.o); else if (target.kind === 'folk') greet(target); else if (target.kind === 'seat') return sit(target.o); else if (target.kind === 'boat') boats.board(target.o); else if (target.kind === 'land') boats.leave(); else if (target.kind === 'fish') play(createAngling); else if (target.kind === 'cast') angle(target.o); else if (target.kind === 'ration') return ration.draw();
  else { const b = target.o; b.turn(); sound.play('wheel'); cam.shake = .2; if (!save.gates.includes(b.id)) { save.gates.push(b.id); persist(); } drawQuest(); if (save.gates.length === 3 && save.step === 3) { advance(4); world.door.open = true; toast(L('北方傳來鐵閘升起的聲音，沼水退下去了', 'Iron grinds in the north. The water is falling')); } else toast(L(`${b.name.zh}轉開了，水往外流`, `The ${b.name.en} is open. Water drains away`)); }
  return true;
}
/** 附近沒有東西時也要有反應，不然會以為按鍵壞了 */
function reachOut() {
  if (target || talking || P.dead || game) return interact(); const n = P.boat ? null : npcs.filter(n => !n.held).map(n => [n.pos.distanceTo(P.pos), n]).sort((a, b) => a[0] - b[0])[0];
  toast(n?.[0] < 10 ? L(`再靠近${tr(n[1].name)}一點`, `Step closer to ${tr(n[1].name)}`) : L('這裡沒有可以互動的東西，靠近人或物品會出現 [E]', 'Nothing to use here. [E] appears when you are close to someone or something')); return false;
}
function findTarget() {
  target = null; let best = 3.4;
  if (P.boat) { const q = game ? null : boats.prompt(); target = game ? null : quests?.target() || null; if (q && !target) target = { kind: q.id, o: q, text: q.text }; const on = !!target && !talking; $('prompt').hidden = !on || touch; if (on) $('prompt').textContent = `[E] ${target.text}`; return; }
  if (!P.dead && !sitting) target = lair?.target() || quests?.target() || null; if (target) best = 0;
  for (const n of npcs) { if (n.held) continue; const d = n.pos.distanceTo(P.pos); if (d < best) { best = d; target = { kind: 'npc', o: n, text: L('和 ', 'Talk to ') + tr(n.name) + L(' 交談', '') }; } }
  for (const b of world.gates) { const d = Math.hypot(b.x - P.pos.x, b.z - P.pos.z); if (d < best + .6 && !b.open && save.step === 3) { best = d; target = { kind: 'gate', o: b, text: L('轉開', 'Open the ') + tr(b.name) }; } }
  if (!target && !sitting && !P.dead && !P.load) target = ration?.target() || null;
  if (!target && boats && !sitting && !P.dead && !P.load) { const b = boats.reachable(); if (b) target = { kind: 'boat', o: b, text: L('上船', 'Take the boat') }; }
  if (!target && life && !sitting && !P.dead && !P.load) for (const q of casts()) if (Math.hypot(q.x - P.pos.x, q.z - P.pos.z) < 1.25 && P.speed < 4) target = { kind: 'cast', o: q, text: L('拋竿釣魚', 'Cast a line') };
  if ((!target || target.kind === 'cast') && life && !sitting) {
    const n = life.near(2.4); if (n) target = { ...n, o: n, text: L('和', 'Talk to ') + tr(PEOPLE[n.id].name) + L('說話', '') };
    if (!target && P.speed < 3 && !P.load) { let d0 = 1; for (const q of world.spots.rest) { const d = Math.hypot(q.p.x - P.pos.x, q.p.z - P.pos.z); if (d < d0 && Math.abs(q.p.y - P.pos.y) < .5 && !Object.values(life.folk).some(f => f.group.visible && Math.hypot(f.pos.x - q.p.x, f.pos.z - q.p.z) < .6)) { d0 = d; target = { kind: 'seat', o: q, text: L('坐下', 'Sit') }; } } }
  }
  if (game) target = null; const on = !!target && !talking; $('prompt').hidden = !on || touch; if (on) $('prompt').textContent = `[E] ${target.text}`;
}

// ── 玩家動作 ──
const face = (x, z) => { P.yaw = Math.atan2(x - P.pos.x, z - P.pos.z); };
const foes = () => [...mobs.filter(m => !m.dead).map(m => ({ x: m.pos.x, z: m.pos.z, y: m.pos.y + 1.4, r: m.def.r, hit: m.hit, m })), ...(boss.active && !boss.under && !boss.dead ? [{ x: boss.pos.x, z: boss.pos.z, y: 3, r: 3.1, hit: boss.hit, m: boss }] : []), ...(lair?.foes() || [])];
function autoAim() { const c = foes().filter(f => !f.prop && (!lock || f.m === lock)).map(f => ({ f, d: Math.hypot(f.x - P.pos.x, f.z - P.pos.z) - f.r })).sort((a, b) => a.d - b.d)[0]; if (c && c.d < 5.5) face(c.f.x, c.f.z); }
function canAct() { return !P.boat && running && !paused && !talking && !P.dead && P.act <= 0; }
/** 劍招：四段連斬、疾跑突刺、躍起下劈、彈反後的居合反擊與重劍技。at＝揮出後多久判定，step＝踏進速度 */
const ART = {
  s0: { clip: 'Slash1', dur: .42, at: .16, dmg: 380, reach: 3, arc: 1.15, step: 2.4 }, s1: { clip: 'Slash2', dur: .42, at: .16, dmg: 400, reach: 3, arc: 1.15, step: 2.4 }, s2: { clip: 'SkillSlant', dur: .47, at: .19, dmg: 430, reach: 3.1, arc: 1.2, step: 2.8 }, s3: { clip: 'Slash3', dur: .58, at: .22, dmg: 560, reach: 3.2, arc: 1.3, step: 3.4, big: true },
  dash: { clip: 'SkillThrust', dur: .6, at: .2, dmg: 620, reach: 3.7, arc: .6, step: 10, big: true, line: true }, drop: { clip: 'SkillVertical', dur: .62, at: .2, dmg: 680, reach: 3.1, arc: 1, step: 3, big: true }, counter: { clip: 'IaidoSlash', dur: .56, at: .17, dmg: 860, reach: 3.7, arc: 1.5, step: 7, big: true, gold: true },
  heavy: { clip: 'SkillHorizontal', dur: .95, at: .3, dmg: 1080, reach: 4, arc: 1.7, step: 2, big: true, skill: true },
};
function attack(heavy) {
  if (P.boat) return boats.slap();
  if (!canAct()) return false; if (isSafe(P.pos.x, P.pos.z)) { toast(L('圈內不能傷人', 'You are inside the safe zone')); return false; } if (P.swim) { toast(L('水深過頭，揮不開劍。先爬上倒木或泥島', 'Too deep to swing. Climb a log or an islet first')); return false; }
  const kind = heavy ? 'heavy' : P.counter > 0 ? 'counter' : P.air > .25 ? 'drop' : P.sprint && P.speed > 6 ? 'dash' : 's', plain = kind === 's';
  autoAim(); if (plain) P.combo = P.comboT > 0 ? (P.combo + 1) % 4 : 0; else P.combo = 3; const A = ART[plain ? 's' + P.combo : kind], dur = A.dur; P.act = dur; P.busy = A.skill ? 'skill' : 'slash'; P.comboT = plain ? dur + .4 : 0; P.combat = 5; P.counter = 0; P.step = null; P.lunge = A.step; P.lungeT = A.at + .04; if (kind === 'drop') P.vy = Math.max(P.vy, 1.5);
  avatar?.setForm('combat', { animate: false }); avatar?.playAction(A.clip, { duration: dur, fadeIn: .05 }); P.trail = A.at + .16; P.trailCol = A.skill ? 0x49b4ff : A.gold ? 0xffd27a : 0xcfe8f2; if (A.skill) after(.05, () => vfx.charge(() => P.pos, P.yaw, 0x6cc6ff));
  sound.play('swing');
  after(A.at, () => { if (P.dead) return; if (kind === 'drop' && P.air > 0) { P.vy = -13; } slashArc(A, plain ? P.combo : 3); let any = false; for (const f of foes()) { const dx = f.x - P.pos.x, dz = f.z - P.pos.z, d = Math.hypot(dx, dz), a = Math.abs(((Math.atan2(dx, dz) - P.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI); if (d - f.r > A.reach || (a > A.arc && d > f.r)) continue; any = true; const crit = Math.random() < .12, dmg = Math.round(A.dmg * ATK * (quests?.perk('shell') === 'a' ? 1.05 : 1) * (.92 + Math.random() * .16) * (crit ? 1.5 : 1)); f.hit(dmg, A.skill || crit || kind === 'counter', A.skill); } if (any) { sound.play(A.big ? 'heavy' : 'hit'); cam.shake = Math.max(cam.shake, A.skill ? .22 : A.big ? .15 : .08); avatar?.triggerHitstop(A.big ? .1 : .05); freeze(A.skill ? .085 : A.big ? .065 : .045); } });
  return true;
}
/** 收招前 0.18 秒內的輸入先記著，一能動就出手 */
let buffered = null;
function press(f, a) { if (f(a)) return true; if (running && !paused && !talking && !P.dead && P.act > 0) buffered = { f, a, t: .18 }; return false; }
function parry() { if (!canAct() || P.swim) return false; P.act = .55; P.busy = 'parry'; P.parry = .34; P.combat = 5; autoAim(); avatar?.setForm('combat', { animate: false }); avatar?.playAction('Parry', { duration: .5, loop: false }); return true; }
function jump() { if (P.boat || !running || paused || talking || P.dead || P.air > 0 || P.act > 0 || P.dodge > 0 || P.swim) return false; P.vy = 6.4; P.air = .01; P.step = null; if (P.wade > .08) vfx.splash(P.pos.x, P.pos.z, .55); else vfx.dust(P.pos.x, P.pos.y, P.pos.z, .3, 0x8f8468); return true; }
function dodge() { if (P.boat || !running || paused || talking || P.dead || P.busy === 'dodge' || (P.act > .2 && P.busy === 'skill')) return false; const m = moveDir(); P.dir.copy(m.lengthSq() ? m : new THREE.Vector3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw))); const back = !m.lengthSq(), rel = ((Math.atan2(P.dir.x, P.dir.z) - P.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI, clip = back || (lock && Math.abs(rel) > 2.3) ? 'DodgeBackstep' : lock && Math.abs(rel) > .8 ? (rel > 0 ? 'DodgeLeft' : 'DodgeRight') : 'DodgeRoll'; if (clip === 'DodgeRoll') P.yaw = Math.atan2(P.dir.x, P.dir.z); P.step = null; P.act = .46; P.busy = 'dodge'; P.dodge = .36; P.inv = .32; avatar?.playAction(clip, { duration: .46, fadeIn: .04 }); puff(P.pos.x, P.pos.y + .1, P.pos.z, 5, .22); return true; }
function crystal() { if (!canAct() || P.crystals < 1 || P.hp >= HP) return false; P.crystals--; P.act = .7; P.busy = 'item'; avatar?.playAction('UseCrystal', { duration: .7 }); after(.45, () => { if (P.dead) return; P.hp = Math.min(HP, P.hp + HP * .5); sound.play('heal'); drawQuest(); }); drawQuest(); return true; }
function antidote() { if (!canAct() || save.salve < 1 || P.bleed <= 0) return false; save.salve--; persist(); P.act = .7; P.busy = 'item'; avatar?.playAction('DrinkPotion', { duration: .7 }); after(.5, () => { P.bleed = 0; sound.play('heal'); }); drawQuest(); return true; }
function toggleLock() { if (lock) { lock = null; return; } const c = foes().filter(f => !f.prop && f.m.see !== false).map(f => ({ f, d: Math.hypot(f.x - P.pos.x, f.z - P.pos.z) })).sort((a, b) => a.d - b.d)[0]; lock = c && c.d < 34 ? c.f.m : null; }
function after(sec, fn) { fx.push({ t: 0, life: sec, step() {}, end: fn }); }
/** 回傳 'parry' | 'dodge' | 'hit' */
function hurt(dmg, { from, canParry = true, bleed = 0, jumpable = false, daze = 0 } = {}) {
  if (P.dead || ended) return 'dodge'; if (P.boat) return boats.struck(from); if (P.inv > 0 || (jumpable && P.air > .35)) return 'dodge';
  if (canParry && P.parry > 0) { sound.play('parry'); avatar?.playAction('ParryDeflect', { duration: .35 }); P.act = .1; P.inv = .5; P.counter = 1.1; cam.shake = .3; vfx.parry(P.pos.x + Math.sin(P.yaw), P.pos.y + 1.3, P.pos.z + Math.cos(P.yaw)); freeze(.12); damageText(P.pos.x, P.pos.y + 2.2, P.pos.z, L('彈反', 'PARRY'), 'big'); return 'parry'; }
  if (from === boss && quests?.perk('shell') === 'c' && !save.side.perk.cracked) { save.side.perk.cracked = true; persist(); P.inv = 1.4; cam.shake = .35; sound.play('parry'); sound.play('jar'); vfx.chips(P.pos.x + Math.sin(P.yaw) * .6, P.pos.y + 1.2, P.pos.z + Math.cos(P.yaw) * .6, 26, 0xe6d8bc, 1.3); freeze(.09); toast(L('空殼盾面替你擋下這一擊，裂成兩半', 'The shell plate takes the blow for you and splits in two')); return 'dodge'; }
  P.hp -= dmg; P.inv = .55; P.combat = 5; if (bleed) P.bleed = Math.max(P.bleed, bleed); sound.play('hurt'); cam.shake = .35; freeze(.05); vfx.hit(P.pos.x, P.pos.y + 1.2, P.pos.z, { dir: from ? from3(2 * P.pos.x - from.pos.x, 2 * P.pos.z - from.pos.z) : null }); $('hurt').style.opacity = .9; damageText(P.pos.x, P.pos.y + 2, P.pos.z, dmg, 'me'); if (from && P.busy !== 'skill') { P.act = daze || .3; P.busy = 'stagger'; P.step = null; avatar?.playAction(daze ? 'KnockdownGetup' : 'HitStagger', { duration: daze || .4 }); }
  if (P.hp <= 0) die(); return 'hit';
}
function die() { P.hp = 0; P.dead = true; lock = null; stopInput(); avatar?.playAction('LowHpKneel', { loop: true }); const q = lair?.refuge; showOver(L('你倒下了', 'You have fallen'), q?.text || L('試玩版會送你回轉移門，任務進度保留，Boss 會重新開始。', 'This demo returns you to the gate. Quest progress is kept; the boss resets.'), q?.ok || L('回到汲脈鎮', 'Return to Veinwell'), () => respawn(q?.at)); }
function respawn(at) { P.dead = false; P.hp = HP; P.bleed = 0; P.crystals = 3; warp(...(at || [SPAWN.x, SPAWN.z, Math.PI])); lair?.regroup(); quests?.regroup(); avatar?.setForm('relaxed', { animate: false }); avatar?.playAction('Idle', { duration: .1, loop: false }); boss.reset(); drawQuest(); }
function showOver(h, p, b, fn) { $('over-title').textContent = h; $('over-text').textContent = p; $('over-ok').textContent = b; $('over').hidden = false; $('over-ok').onclick = () => { $('over').hidden = true; fn?.(); canvas.focus({ preventScroll: true }); }; setTimeout(() => $('over-ok').focus({ preventScroll: true }), 60); }

// ── 野怪 ──
const MAKE = { croc: createCroc, frog: createFrog, guard: createGuard };
/** 把落點推出大樹與石頭外 */
function clearOf(x, z, r) { const p = { x, y: Math.max(height(x, z), -1), z }; for (let n = 0; n < 5 && world.collide(p, r); n++); return [p.x, p.z]; }
function spawnMob(s) {
  [s.x, s.z] = clearOf(s.x, s.z, 1.1);
  const base = MOB_DEF[s.kind], def = s.captain ? { ...base, ...base.captain, lv: base.lv + 1 } : s.def ? { ...base, ...s.def } : base, c = MAKE[s.kind](s.look), e = label(s.captain || s.elite ? 'cap' : ''); e.innerHTML = '<span></span><div class="hpb"><i></i></div>'; e.firstChild.textContent = `${s.tag || tr(def.name)} Lv.${def.lv}`; if (def.size) c.group.scale.multiplyScalar(def.size); scene.add(c.group);
  const m = { kind: s.kind, def, c, e, home: s, pos: new THREE.Vector3(s.x, 0, s.z), yaw: Math.random() * 6, hp: def.hp, state: 'idle', t: Math.random() * 3, clock: Math.random() * 9, tell: 0, strike: 0, dead: false, fall: 0, speed: 0, aggro: false, scale: c.group.scale.x, summoned: !!s.summoned, y: 0,
    move: null, k: 0, flinch: 0, block: 0, side: 1, look: 0, last: '', mark: null, orbit: Math.random() < .5 ? -1 : 1, from: new THREE.Vector3(), aim: new THREE.Vector3(), air: 0, vert: 0, tail: 0, roll: 0,
    hit(d, big, skill) { if (m.dead) return; const q = from3(m.pos.x, m.pos.z), front = Math.abs(((Math.atan2(-q.x, -q.z) - m.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 1.1;
      if (m.block > .5 && front) { if (skill) { m.block = 0; stagger(m, 1.5); damageText(m.pos.x, m.pos.y + 2.6, m.pos.z, L('破防', 'BREAK'), 'big'); vfx.chips(m.pos.x - q.x, m.pos.y + 1.4, m.pos.z - q.z, 18, 0x7a5a38, 1.2); } else { d = Math.round(d * .6); sound.play('parry'); vfx.guard(m.pos.x - q.x * 1.1, m.pos.y + 1.5, m.pos.z - q.z * 1.1); } }
      m.hp -= d; m.aggro = true; m.flinch = 1; damageText(m.pos.x, m.pos.y + 1.8, m.pos.z, d, big ? 'big' : ''); vfx.hit(m.pos.x - q.x * m.def.r * .6, m.pos.y + .9, m.pos.z - q.z * m.def.r * .6, { heavy: big, dir: q }); if (m.state !== 'strike') { m.pos.x += q.x * (big ? .5 : .16); m.pos.z += q.z * (big ? .5 : .16); }
      if (big && m.state === 'tell') stagger(m, .9); if (m.hp <= 0) kill(m); } };
  c.pose(m.clock, { dt: .016 }); pools.adopt(c.group); mobs.push(m); return m;
}
const unmark = m => { if (m.mark) m.mark.t = m.mark.life; m.mark = null; };
function stagger(m, sec) { unmark(m); m.state = 'rest'; m.t = sec; m.flinch = 1; m.queue = null; }
function kill(m) { unmark(m); m.dead = true; m.t = 0; if (lock === m) lock = null; lair?.killed(m); quests?.killed(m); if (save.step === 1 && NEED[m.kind]) { save[m.kind] = Math.min(NEED[m.kind], save[m.kind] + 1); persist(); drawQuest(); if (save.croc >= NEED.croc && save.frog >= NEED.frog) advance(2); } }
function removeMob(m) { unmark(m); m.off?.(); if (lock === m) lock = null; pools.release(m.c.group); m.c.dispose(); scene.remove(m.c.group); m.e.remove(); mobs.splice(mobs.indexOf(m), 1); }
/** 依距離與方位選招；同一招不連用 */
function pickMove(m, d, off) { const pool = m.def.moves.filter(n => { const q = MOVES[n]; return d >= q.min && d <= q.max && (q.back ? off > 1.35 : off < 1.2); }); if (!pool.length) return null; const fresh = pool.filter(n => n !== m.last); return (fresh.length ? fresh : pool)[Math.random() * (fresh.length || pool.length) | 0]; }
function startMove(m, name) { const M = MOVES[name]; m.move = m.last = name; m.state = 'tell'; m.t = M.tell; m.k = 0; m.side = Math.random() < .5 ? -1 : 1; m.mark = marker(m.pos.x, m.pos.z, M.r, M.tell, M.leap ? Math.PI * 2 : M.arc, m.yaw + (M.back ? Math.PI : 0)); aimMove(m); }
/** 預警期間讓標示跟著瞄準；跳躍技標在落點 */
function aimMove(m) { const M = MOVES[m.move]; if (M.leap) { const dx = P.pos.x - m.pos.x, dz = P.pos.z - m.pos.z, d = Math.hypot(dx, dz) || 1, k = Math.min(1, M.max / d); m.aim.set(m.pos.x + dx * k, 0, m.pos.z + dz * k); m.mark?.move(m.aim.x, m.aim.z); } else { m.aim.copy(m.pos); m.mark?.move(m.pos.x, m.pos.z); m.mark?.aim(m.yaw + (M.back ? Math.PI : 0)); } }
/** 判定＝地面標示的形狀，加上玩家半徑 */
function impact(m, M, h) {
  const dx = P.pos.x - m.aim.x, dz = P.pos.z - m.aim.z, d = Math.hypot(dx, dz), a = Math.abs(((Math.atan2(dx, dz) - m.yaw - (M.back ? Math.PI : 0) + Math.PI * 5) % (Math.PI * 2)) - Math.PI), x = M.leap ? m.aim.x : m.pos.x + Math.sin(m.yaw) * 1.8, z = M.leap ? m.aim.z : m.pos.z + Math.cos(m.yaw) * 1.8, wet = height(x, z) < -.1, y = Math.max(0, h);
  if (M.leap) { if (wet) vfx.splash(x, z, 1.7); else { vfx.dust(x, y, z, 1.1, 0x7d6a50); vfx.chips(x, y + .1, z, 14, 0x6a563e, 1); } vfx.slam(x, y, z, M.r); sound.play('heavy'); if (Math.hypot(P.pos.x - x, P.pos.z - z) < 9) cam.shake = Math.max(cam.shake, .2); }
  if (m.move === 'chop') { if (wet) vfx.splash(x, z, 1.1); else vfx.chips(x + Math.sin(m.yaw), y + .1, z + Math.cos(m.yaw), 18, 0x6a563e, 1.1); } if (m.move === 'sweep' || m.move === 'chop') vfx.arc({ x: m.pos.x, y: m.pos.y + .15, z: m.pos.z }, m.yaw, { heavy: m.move === 'sweep', combo: 1, steep: m.move === 'chop', color: 0xf0d9b8 });
  if (m.move === 'thrust') vfx.pierce({ x: m.pos.x, y: m.pos.y, z: m.pos.z }, m.yaw, 0xe8e2c0); if (m.move === 'tail' || m.move === 'roll') for (let i = 0; i < 5; i++) { const q = m.yaw + (m.move === 'tail' ? Math.PI : 0) + (i / 4 - .5) * (M.arc * .8), ex = m.pos.x + Math.sin(q) * 2.8, ez = m.pos.z + Math.cos(q) * 2.8; if (height(ex, ez) < -.1) vfx.splash(ex, ez, .6 + Math.random() * .4); else vfx.dust(ex, y, ez, .5, 0x7d6a50); }
  if (d > M.r + .35 || (!M.leap && M.arc < 6.2 && a > M.arc / 2 + .12 && d > m.def.r + .3)) return;
  const r = hurt(M.dmg, { from: m, bleed: M.bleed || 0, canParry: M.parry !== false, jumpable: !!M.jump, daze: M.daze || 0 }); if (r === 'parry') { stagger(m, 2); m.hit(300, true); return; }
  if (r === 'hit') { if (M.next && Math.random() < .5) m.queue = M.next; if (M.pull) { const q = Math.min(M.pull, Math.max(0, d - 2)); after(.02, () => { P.pos.x -= dx / (d || 1) * q; P.pos.z -= dz / (d || 1) * q; }); } }
}
function updateMob(m, dt) {
  m.clock += dt; m.t -= dt; const { def } = m, dx = P.pos.x - m.pos.x, dz = P.pos.z - m.pos.z, d = Math.hypot(dx, dz), deep = inMaze(0, m.pos.z), far = d > (deep ? 48 : 70), croc = m.kind === 'croc'; if (deep && !m.dead) lair.watch(m, d, dt); const blind = deep && !m.see;
  m.c.group.visible = !far; if (far && !m.dead) { m.e.style.display = 'none'; return; }
  if (m.dead) { m.fall = Math.min(1, m.fall + dt * 2.2); m.c.pose(m.clock, { dead: m.fall, dt }); m.e.style.display = 'none'; if (m.t < -1.6) m.c.group.scale.multiplyScalar(Math.max(0, 1 - dt * 4)); if (m.t < -2.8) { if (m.summoned) { removeMob(m); return; } m.c.group.visible = false; if (!m.home.captain && !m.home.elite && m.t < (deep ? -150 : -40) && d > 28 && !(deep && lair.sees(m))) { m.dead = false; m.fall = 0; m.hp = def.hp; m.aggro = false; m.state = 'idle'; m.move = m.queue = null; m.tell = m.strike = m.air = m.roll = m.tail = m.k = 0; m.c.group.scale.setScalar(m.scale); m.pos.set(m.home.x, 0, m.home.z); } } return; }
  const safe = P.dead || game || isSafe(P.pos.x, P.pos.z) || (!m.summoned && (Math.hypot(m.pos.x - m.home.x, m.pos.z - m.home.z) > (m.home.leash || 36) || boss.active)); if (safe) { m.aggro = false; if (m.state === 'tell') stagger(m, .3); } else if (m.shy > 0) { m.shy -= dt; m.aggro = false; } else if ((d < (P.boat ? boats.noise : croc ? (P.swim ? 21 : 12) : 14) && !blind) || m.summoned) m.aggro = true;
  const h = height(m.pos.x, m.pos.z), swim = h < -.7, sp = swim ? def.swim : def.speed, turn = (a, k) => { m.yaw += (((a - m.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * k); }; let go = 0;
  const off = Math.abs(((Math.atan2(dx, dz) - m.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI), M = m.move && MOVES[m.move]; let slide = 0; m.look += (((m.aggro ? clamp((((Math.atan2(dx, dz) - m.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI), -1, 1) : 0)) - m.look) * Math.min(1, dt * 6); m.flinch *= Math.exp(-dt * 7); m.tail = Math.max(0, m.tail - dt * 1.5); m.block += ((m.state === 'idle' && m.kind === 'guard' && m.aggro && d < 6 ? 1 : 0) - m.block) * Math.min(1, dt * 8);
  if (m.state === 'idle') { if (m.aggro) { const a = m.t <= 0 && !blind && !(deep && lair.crowded(m)) ? pickMove(m, d, off) : null; if (a) startMove(m, a, d); else { turn(Math.atan2(dx, dz), 5); if (d > def.near) go = sp; else slide = m.orbit * sp * .3; } } else if (m.shy > 0 && d < 18) { turn(Math.atan2(-dx, -dz), 6); go = sp * .85; } else { const hx = m.home.x + Math.sin(m.clock * .19) * 6 - m.pos.x, hz = m.home.z + Math.cos(m.clock * .15) * 6 - m.pos.z; if (Math.hypot(hx, hz) > 1) { turn(Math.atan2(hx, hz), 1.6); go = sp * .3; } } }
  else if (m.state === 'tell') { m.tell = 1 - Math.max(0, m.t) / M.tell; if (m.tell < .7) { if (!M.back) turn(Math.atan2(dx, dz), 4.5); aimMove(m, d); } // 七成後鎖定方向，看懂了就躲得開
    if (m.t <= 0) { m.state = 'strike'; m.t = M.dur; m.did = false; m.mark = null; m.from.copy(m.pos); sound.play(croc ? 'snap' : 'swing'); if (swim || h < -.1) vfx.splash(m.pos.x + Math.sin(m.yaw) * 1.2, m.pos.z + Math.cos(m.yaw) * 1.2, M.leap ? 1.3 : .95); else if (M.leap) vfx.dust(m.pos.x, Math.max(0, h), m.pos.z, .7, 0x7d6a50); } }
  else if (m.state === 'strike') { const el = M.dur - Math.max(0, m.t), k = m.k = el / M.dur; m.tell *= .7; m.strike = k < .3 ? 1 - (1 - k / .3) ** 3 : 1 - ((k - .3) / .7) ** 2.2; if (m.move === 'tail') m.tail = Math.min(1, k * 1.7); if (m.move === 'roll') m.roll = 1 - (1 - k) ** 1.6;
    if (M.leap) { const f = Math.min(1, el / M.at); m.air = 4 * f * (1 - f); m.vert = 1 - 2 * f; m.pos.x = m.from.x + (m.aim.x - m.from.x) * f; m.pos.z = m.from.z + (m.aim.z - m.from.z) * f; } else if (el < .34) go = M.dash || 0;
    if (!m.did && el >= M.at) { m.did = true; m.air = m.vert = 0; impact(m, M, h); } if (m.t <= 0 && m.state === 'strike') { m.state = 'rest'; m.t = m.queue ? .18 : .95 + Math.random() * .8; } }
  else { m.tell *= .85; m.strike *= .84; m.air = 0; m.roll = 0; if (m.t < .6 && !m.queue && m.aggro) { turn(Math.atan2(dx, dz), 3.5); if (d < def.near + 1) slide = m.orbit * sp * .4; } if (m.t <= 0) { m.k = 0; if (m.queue && m.aggro) { const q = m.queue; m.queue = null; startMove(m, q, d); } else { m.queue = null; m.state = 'idle'; m.t = .25; if (Math.random() < .4) m.orbit *= -1; } } }
  const ox = m.pos.x, oz = m.pos.z; m.pos.x += Math.sin(m.yaw) * go * dt; m.pos.z += Math.cos(m.yaw) * go * dt; if (slide) { m.pos.x += Math.cos(m.yaw) * slide * dt; m.pos.z -= Math.sin(m.yaw) * slide * dt; } world.collide(m.pos, def.r * .7); if (isSafe(m.pos.x, m.pos.z)) { m.pos.x = ox; m.pos.z = oz; } if (d < def.r + .45 && !P.dead) { m.pos.x -= dx / (d || 1) * dt * 3; m.pos.z -= dz / (d || 1) * dt * 3; }
  // 鱷魚沒發現人時只露出眼睛；發動攻擊才整隻浮上來
  const float = croc ? (m.aggro ? -.62 + m.tell * .35 + m.strike * .5 : -.98) : -.95; m.y += (Math.max(h, float) - m.y) * Math.min(1, dt * 6); m.pos.y = m.y + m.air * (M?.leap || 0); m.speed += (Math.max(go / sp, Math.abs(slide) / sp) - m.speed) * Math.min(1, dt * 6);
  m.c.group.position.copy(m.pos); m.c.group.rotation.y = m.yaw; m.c.pose(m.clock, croc ? { move: m.move, side: m.side, tell: m.move === 'tail' ? 0 : m.tell, coil: m.move === 'tail' ? m.tell : 0, tail: m.tail, bite: m.state === 'strike' && m.move === 'bite' ? Math.max(.01, m.k) : 0, roar: m.move === 'lunge' ? m.air * .5 : 0, pitch: m.vert * m.air * .9, roll: m.roll, flinch: m.flinch, look: m.look, speed: Math.min(1.3, m.speed), swim: swim ? 1 : 0, dt } : { move: m.move || undefined, tell: m.tell, strike: m.strike, k: m.k, air: m.air, vert: m.vert, block: m.block, flinch: m.flinch, look: m.look, speed: Math.min(1.3, m.speed), dt }); m.e.lastChild.firstChild.style.width = m.hp / def.hp * 100 + '%'; if ((croc && swim && !m.aggro) || blind) m.e.style.display = 'none'; else place(m.e, m.pos.x, m.pos.y + m.c.height + .4, m.pos.z, 28);
}

// ── 守層 Boss：鱷魚王琦利克 ──
const boss = (() => {
  const c = createQilike(); scene.add(c.group); c.pose(.016, { dt: .016 }); pools.adopt(c.group, { near: 34 }); const s = c.state, home = new THREE.Vector3(ARENA.x, 0, ARENA.z - 10);
  const b = { c, pos: home.clone(), yaw: 0, hp: BOSS.hp, active: false, dead: false, under: false, sink: 0, mode: 'sleep', t: 0, dur: 1, phase: 1, fall: 0, last: '', aim: new THREE.Vector3(), mark: null, combo: 0, spd: 0, queue: null, look: 0, roar: 0, flinch: 0, pitch: 0, foot: 0 };
  const setMode = (m, t = 0) => { b.mode = m; b.t = b.dur = t; };
  b.hit = (d, big) => { if (b.dead || !b.active) return; d = Math.round(d * (b.mode === 'stun' ? 1.8 : 1)); b.hp = Math.max(0, b.hp - d); b.flinch = Math.max(b.flinch, b.mode === 'tell' || b.mode === 'strike' ? .12 : big ? .6 : .25); const a = Math.atan2(P.pos.x - b.pos.x, P.pos.z - b.pos.z); damageText(b.pos.x + Math.sin(a) * 2.2, 2.6, b.pos.z + Math.cos(a) * 2.2, d, big || b.mode === 'stun' ? 'big' : ''); vfx.hit(b.pos.x + Math.sin(a) * 2, 1.4, b.pos.z + Math.cos(a) * 2, { heavy: big, dir: { x: -Math.sin(a), y: .15, z: -Math.cos(a) } }); bars(); const f = b.hp / BOSS.hp, p = f <= .25 ? 3 : f <= .6 ? 2 : 1; if (p > b.phase) { b.phase = p; bars(); b.queue = 'roar'; toast(p === 2 ? L('琦利克沉入水中，侍衛從兩側圍了上來', 'Qilike slips under. His guards close in') : L('雨聲蓋過一切，連水面都安靜了', 'Rain swallows everything. Even the water is still')); } if (b.hp <= 0) win(); };
  function bars() { const per = BOSS.hp / BOSS.bars; [...$('boss-bars').children].forEach((e, i) => { e.firstChild.style.width = clamp((b.hp - per * i) / per, 0, 1) * 100 + '%'; }); $('boss-phase').textContent = L(`第 ${b.phase} 階段`, `Phase ${b.phase}`); }
  $('boss-name').textContent = tr(BOSS.name); $('boss-bars').innerHTML = '<div><i></i></div>'.repeat(BOSS.bars);
  const clearMark = () => { if (b.mark) b.mark.t = b.mark.life; b.mark = null; }, clearGuards = () => mobs.filter(m => m.summoned).forEach(removeMob);
  b.reset = () => { clearMark(); clearGuards(); Object.assign(b, { hp: BOSS.hp, active: false, dead: false, under: false, sink: 0, phase: 1, fall: 0, queue: null, yaw: 0, combo: 0, last: '' }); setMode('sleep'); b.pos.copy(home); Object.assign(s, { mode: '', coil: 0, bite: 0, tail: 0, stun: 0, roll: 0 }); $('boss').hidden = true; bars(); };
  function win() { freeze(.16); b.dead = true; ended = true; lock = null; clearMark(); mobs.filter(m => m.summoned && !m.dead).forEach(kill); Object.assign(s, { mode: '', coil: 0, bite: 0, tail: 0, stun: 0 }); sound.play('roar'); after(1, () => sound.play('win')); cam.shake = .6; save.cleared = true; if (save.step === 4) save.step = 5; if (!DEV) save.pendingClear = { save: null }; syncing = !DEV; persist(); drawQuest(); recordClear(true);
    after(3.6, () => { $('boss').hidden = true; showOver('Congratulations!!', L(`鱷魚王琦利克倒下，雨停了，鳥叫從林子深處傳回來。Last Attack 獎勵：${BOSS.la.zh}。回汲脈鎮向塔莉亞回報吧。`, `The Crocodile King has fallen. The rain stops and birds call again. Last Attack bonus: ${BOSS.la.en}. Report back to Talia.`), L('繼續', 'Continue'), () => { ended = false; b.active = false; }); }); }
  const local = (r, a = 0) => [b.pos.x + Math.sin(b.yaw + a) * r, b.pos.z + Math.cos(b.yaw + a) * r], angle = () => Math.abs(((Math.atan2(P.pos.x - b.pos.x, P.pos.z - b.pos.z) - b.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI), dist = () => Math.hypot(P.pos.x - b.pos.x, P.pos.z - b.pos.z);
  function summon() { for (const k of [-1, 1]) { const m = spawnMob({ kind: 'guard', x: ARENA.x + k * 22, z: ARENA.z + 4, summoned: true }); m.aggro = true; puff(m.pos.x, .1, m.pos.z, 14, .8); } }
  function choose(d) { const back = angle() > 1.5, pool = back ? ['tail', 'tail', 'tail', 'bite'] : ['bite', 'bite', 'tail']; if (d > 10) pool.push('charge', 'charge', 'charge'); if (b.phase >= 2) pool.push('dive', 'charge'); if (b.phase === 3) pool.push('bite', 'dive'); let a; do a = pool[Math.floor(Math.random() * pool.length)]; while (a === b.last && Math.random() < .7); return a; }
  /** 前搖沿用初稿規格：撕咬 1.2 秒、甩尾 1.0 秒；第三階段縮短 */
  function begin(a) {
    const k = b.phase === 3 ? .8 : 1; b.last = s.mode = a; s.coil = 0; s.side = Math.random() < .5 ? -1 : 1;
    if (a === 'bite') { const sec = (b.combo > 0 ? 1 : 1.2) * k; b.mark = marker(b.pos.x, b.pos.z, 8.4, sec, 1.25, b.yaw); setMode('tell', sec); }
    if (a === 'tail') { b.mark = marker(b.pos.x, b.pos.z, 10.5, 1 * k, 4.4, b.yaw + Math.PI); setMode('tell', 1 * k); }
    if (a === 'charge') { b.mark = marker(...local(8), 2.6, 1.05 * k); setMode('tell', 1.05 * k); sound.play('roar'); }
    if (a === 'dive') { setMode('dive', 1); sound.play('splash'); vfx.splash(b.pos.x, b.pos.z, 2.2); for (let i = 0; i < 5; i++) after(i * .12, () => vfx.splash(...local(4 - i * 2.2), 1.2)); }
  }
  function strike() {
    const a = s.mode; b.mark = null;
    if (a === 'bite') { setMode('strike', .36); sound.play('snap'); cam.shake = .3; after(.1, () => { if (b.dead || !b.active) return; { const [x, z] = local(6); vfx.splash(x, z, 1.5); vfx.shock(x, 1.2, z, 4, 1); for (const q of [-.35, .35]) vfx.splash(...local(5.2, q), .8); } if (dist() < 8.6 && angle() < .72) { const r = hurt(1580, { from: b, bleed: 10 }); if (r === 'parry') { setMode('stun', 4); s.bite = 0; b.combo = 0; toast(L('下顎被架住了，全力輸出', 'His jaw is locked open. Go all in')); } } }); }
    if (a === 'tail') { setMode('strike', .5); sound.play('heavy'); after(.16, () => { if (b.dead || !b.active) return; for (let i = 0; i < 9; i++) after(i * .022, () => vfx.splash(...local(7 + Math.random() * 2.4, Math.PI + s.side * (i / 8 - .5) * 3.4), .75 + Math.random() * .6, .03, 1.25)); vfx.slam(...(([x, z]) => [x, 0, z])(local(5, Math.PI)), 7); cam.shake = .35; if (dist() < 10.7 && angle() > .92) hurt(980, { from: b, canParry: false, jumpable: true }); }); }
    if (a === 'charge') { setMode('charge', 1.5); b.did = false; }
  }
  b.update = (dt, t) => {
    const dx = P.pos.x - b.pos.x, dz = P.pos.z - b.pos.z, d = Math.hypot(dx, dz), near = Math.hypot(P.pos.x - ARENA.x, P.pos.z - ARENA.z); c.group.visible = near < 110 && (!save.cleared || b.active || b.dead);
    if (!c.group.visible) { if (b.active && !b.dead) b.reset(); return; } const want = Math.atan2(dx, dz), turn = k => { const o = ((want - b.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; b.yaw += clamp(o, -k * dt, k * dt); return Math.abs(o); }; let go = 0;
    if (!b.active && !b.dead && b.mode === 'sleep') { b.sink = .62; if (near < 26 && save.step >= 4 && !save.cleared && !P.dead) { b.active = true; lock = b; $('boss').hidden = false; bars(); setMode('rise', 2.2); s.mode = 'bite'; sound.play('roar'); cam.shake = .7; for (let i = 0; i < 4; i++) after(i * .25, () => puff(b.pos.x + (Math.random() - .5) * 6, .1, b.pos.z + (Math.random() - .5) * 6, 12, .9)); } }
    b.t -= dt; const k = 1 - Math.max(0, b.t) / (b.dur || 1);
    if (b.dead) b.fall = Math.min(1, b.fall + dt * .7);
    else if (b.active) switch (b.mode) {
      case 'rise': b.sink = .62 * Math.max(0, 1 - k * 1.6); s.coil = Math.sin(k * Math.PI); turn(1.2); if (b.t <= 0) { s.mode = ''; s.coil = 0; setMode('walk', .4); } break;
      case 'walk': { s.coil *= .85; const off = turn(b.phase === 3 ? 2 : 1.5); if (b.queue === 'roar') { b.queue = null; if (b.phase === 2) summon(); sound.play('roar'); cam.shake = .5; begin('dive'); break; } if (d > 6.4 && off < 1.1) go = b.phase === 3 ? 6 : 4.4; if (b.t <= 0 && (d < 8 || b.t < -1.8)) begin(choose(d)); break; }
      case 'tell': s.coil = Math.min(1, k * 1.4); if (s.mode === 'bite' && k < .55) { turn(1.9); b.mark?.aim(b.yaw); } if (s.mode === 'charge' && k < .75) { turn(2.6); b.mark?.move(...local(8)); } if (b.t <= 0) strike(); break;
      case 'strike': s.coil *= .7; if (s.mode === 'bite') { s.bite = Math.max(.01, k); go = k < .5 ? 9 : 0; } if (s.mode === 'tail') s.tail = Math.max(.01, Math.min(1, k * 1.5)); if (b.t <= 0) { const chain = s.mode === 'bite' && b.phase === 3 && b.combo < 2; s.bite = 0; if (chain) { b.combo++; begin('bite'); } else { b.combo = 0; setMode('rest', b.phase === 3 ? .95 : 1.3); } } break;
      case 'charge': { s.coil = .5; go = 17; if (Math.random() < dt * 16) for (const q of [-.42, .42]) { const [x, z] = local(4.6, q); vfx.splash(x, z, 1.1, .03, 1.1); } if (Math.random() < dt * 10) vfx.wake(...local(5, Math.PI), 1.8); if (!b.did && d < 3.8) { b.did = true; hurt(1300, { from: b, canParry: false }); } const e = Math.hypot(b.pos.x - ARENA.x, b.pos.z - ARENA.z); if (e > ARENA.r - 7.4 && Math.sin(b.yaw) * (b.pos.x - ARENA.x) + Math.cos(b.yaw) * (b.pos.z - ARENA.z) > 0) { setMode('stun', 3); s.coil = 0; sound.play('heavy'); cam.shake = .7; const [x, z] = local(5); vfx.dust(x, 1, z, 1.6, 0x7d6a50); vfx.chips(x, 2, z, 40, 0x5a4530, 1.6); vfx.slam(x, 0, z, 6); freeze(.1); toast(L('他撞上巨根，暈過去了', 'He hits the roots and reels')); } else if (b.t <= 0) { s.coil = 0; setMode('rest', 1.2); } break; }
      case 'stun': s.coil = s.tail = 0; s.stun = Math.min(1, s.stun + dt * 5); if (b.t <= 0) setMode('rest', .4); break;
      case 'rest': s.stun *= .85; s.tail = s.tail > 0 ? Math.max(0, s.tail - dt * 1.4) : 0; s.coil *= .8; if (b.t <= 0) { Object.assign(s, { mode: '', stun: 0, tail: 0, coil: 0 }); setMode('walk', b.phase === 3 ? .15 : .5); } break;
      case 'dive': b.sink = k; b.under = k > .45; if (b.t <= 0) setMode('hunt', 2.6); break; // 潛入水下，只留一道尾波
      case 'hunt': b.sink = 1; turn(6); if (d > .6) { b.pos.x += dx / d * 7.2 * dt; b.pos.z += dz / d * 7.2 * dt; } if (Math.random() < dt * 14) vfx.wake(b.pos.x, b.pos.z, 1.5); if (Math.random() < dt * 5) vfx.splash(b.pos.x, b.pos.z, .7); if (b.t <= 0) { b.mark = marker(b.pos.x, b.pos.z, 5, .95); setMode('burst', .95); } break;
      case 'burst': if (Math.random() < dt * 24) vfx.wake(b.pos.x + (Math.random() - .5) * 6, b.pos.z + (Math.random() - .5) * 6, .5 + k * .7); if (b.t <= 0) { b.mark = null; b.under = false; if (inCircle(b.pos.x, b.pos.z, 5)) hurt(1450, { from: b, canParry: false, bleed: 6 }); vfx.splash(b.pos.x, b.pos.z, 3.4, .03, 1.35); for (let i = 0; i < 7; i++) vfx.splash(b.pos.x + Math.sin(i * .9) * 3.4, b.pos.z + Math.cos(i * .9) * 3.4, 1.2 + Math.random() * .7, .03, 1.2); vfx.slam(b.pos.x, 0, b.pos.z, 8); freeze(.05); sound.play('splash'); sound.play('snap'); cam.shake = .8; setMode('emerge', .5); } break;
      case 'emerge': b.sink = Math.max(0, 1 - k * 1.4); s.mode = 'bite'; s.coil = 1 - k; if (b.t <= 0) { b.sink = 0; s.mode = ''; setMode('rest', 1.4); } break;
    }
    b.pos.x += Math.sin(b.yaw) * go * dt; b.pos.z += Math.cos(b.yaw) * go * dt; const ax = b.pos.x - ARENA.x, az = b.pos.z - ARENA.z, ad = Math.hypot(ax, az), lim = ARENA.r - 7; if (ad > lim) { b.pos.x = ARENA.x + ax / ad * lim; b.pos.z = ARENA.z + az / ad * lim; }
    b.spd += (go / 5 - b.spd) * Math.min(1, dt * 6); b.flinch *= Math.exp(-dt * 8); b.look += ((b.active && !b.dead && b.mode !== 'stun' ? clamp(((want - b.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI, -.9, .9) : 0) - b.look) * Math.min(1, dt * 4);
    { const loud = !b.dead && b.active && (b.mode === 'rise' && k > .3 && k < .9 || (b.mode === 'tell' && s.mode === 'charge') || (b.mode === 'dive' && k < .3)); b.roar += ((loud ? 1 : 0) - b.roar) * Math.min(1, dt * 7); const up = b.mode === 'emerge' ? Math.max(0, 1 - k * 1.5) : b.mode === 'dive' ? -Math.sin(Math.min(1, k * 1.3) * Math.PI) * .7 : 0; b.pitch += (up - b.pitch) * Math.min(1, dt * 10); }
    if (b.active && !b.dead && !b.under && b.spd > .3) { b.foot += b.spd * dt * 3.4 / Math.PI * 2; if (b.foot >= 1) { b.foot = 0; b.fs = -(b.fs || 1); const [x, z] = local(1.6 * b.fs, .7); vfx.wake(x, z, .9); if (d < 14) cam.shake = Math.max(cam.shake, .06); } } // 腳步激起水花
    c.group.position.set(b.pos.x, height(b.pos.x, b.pos.z) - b.sink * 4.4, b.pos.z); c.group.rotation.y = b.yaw; c.pose(t, { dt, dead: b.fall, speed: Math.min(1.8, b.spd), look: b.look, roar: b.roar, flinch: b.flinch, pitch: b.pitch, coil: s.coil, tail: s.tail, bite: s.bite, stun: s.stun, side: s.side });
    if (!b.dead && b.active && !b.under && b.sink < .3) { const m = 1.9; for (const o of [0, 2.3, -2.6]) { const [cx, cz] = local(o), ex = P.pos.x - cx, ez = P.pos.z - cz, e = Math.hypot(ex, ez); if (e < m && e > .01) { P.pos.x = cx + ex / e * m; P.pos.z = cz + ez / e * m; } } }
    if (b.active && !b.dead && !P.dead && near > ARENA.r + 6) { b.reset(); toast(L('你離開王沼，琦利克沉回水裡', 'You left the throne. Qilike sinks back into the water')); }
  };
  const inCircle = (x, z, r) => Math.hypot(P.pos.x - x, P.pos.z - z) < r + .35;
  b.bars = bars; bars(); return b;
})();

// 正常擊破才寫入共用存檔；?dev=1 只留在本層。沒寫成就留著 save.pendingClear，下次進入本層再補。
async function recordClear(fresh) {
  if (DEV || !save.pendingClear) return; syncing = true; let store;
  try {
    store = openSave({ floor: 16 });
    const r = await syncClear(store, run, BOSS.la, { fresh, confirm: () => ask(L('把通關記到這份存檔？', 'Add your clear to this save?'), L('你在本層擊敗過琦利克，但當時沒能寫進共用存檔。現在的共用存檔可能不是當時那一份。', 'You defeated Qilike here, but it never reached the shared save. The current shared save may not be the one you were using.'), [L('記上通關', 'Add the clear'), L('先不要', 'Not now')]).then(i => i === 0) });
    if (r !== 'done') console.warn('[floor-016] 共用存檔未寫入', r); else if (!fresh) toast(L('上次的通關已補寫進共用存檔', 'Your earlier clear is now in the shared save'));
  } catch (e) { console.warn('[floor-016] 共用存檔未寫入', e); } finally { store?.close(); syncing = false; drawNote(); }
}
/** 本層進度讀不出來：先不覆寫，讓玩家決定。重新開始要到選單按「重來本層」兩次 */
async function askUnreadable() {
  if (!run.blocked) return; drawNote();
  if (await ask(L('讀不到本層的舊進度', 'Saved progress could not be read'), L('舊進度沒有被刪除，也不會被蓋掉。可以重試，或先玩但不儲存。想放棄舊進度，請在選單選「重來本層」。', 'It has not been deleted and will not be overwritten. Retry, or play without saving. To give it up, choose Restart floor in the menu.'), [L('重試', 'Retry'), L('先玩，不儲存', 'Play without saving')]) === 0) location.reload();
}

// ── 輸入 ──
function moveDir() { const x = input.r - input.l, z = input.b - input.f, v = new THREE.Vector3(); if (!x && !z) return v; const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw); return v.set(x * c + z * s, 0, -x * s + z * c).normalize(); }
function stopInput() { input.f = input.b = input.l = input.r = 0; input.charge = 0; P.sprint = false; }
const typing = e => e.isComposing || e.target.closest?.('input,select,textarea,[contenteditable]');
const DIR = { KeyW: 'f', KeyS: 'b', KeyA: 'l', KeyD: 'r' };
addEventListener('keydown', e => {
  if (!running || $('ask').open || typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Escape') { if ($('menu').open || journal.open) return; e.preventDefault(); openMenu(); return; }
  if (paused || talking) return; if ((e.code === 'KeyJ' || e.code === 'KeyM') && !game && !P.dead) { e.preventDefault(); journal.show(e.code === 'KeyM' ? 'intel' : undefined); return; } if (e.target.closest?.('button') && ['Space', 'Enter', 'Tab'].includes(e.code)) return;
  if (DIR[e.code]) { input[DIR[e.code]] = 1; e.preventDefault(); return; }
  if (e.code === 'ShiftLeft') { P.sprint = true; return; } if (e.repeat) return;
  const f = { Space: dodge, KeyE: reachOut, KeyF: crystal, KeyG: antidote, KeyC: jump, Tab: toggleLock }[e.code]; if (f) { e.preventDefault(); press(f); }
});
addEventListener('keyup', e => { if (DIR[e.code]) input[DIR[e.code]] = 0; if (e.code === 'ShiftLeft') P.sprint = false; });
addEventListener('blur', stopInput); document.addEventListener('visibilitychange', () => document.hidden && stopInput());
let drag = null; const look = (dx, dy) => { cam.yaw -= dx * .0052; cam.pitch = clamp(cam.pitch + dy * .0036, -.25, 1.1); };
canvas.addEventListener('contextmenu', e => e.preventDefault());
if (!touch) {
  canvas.addEventListener('pointerdown', e => { canvas.focus({ preventScroll: true }); if (e.button === 2) { press(parry); return; } if (e.button) return; drag = { x: e.clientX, y: e.clientY, moved: 0, t: performance.now() }; input.charge = 1; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!drag || paused) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved += Math.hypot(dx, dy); drag.x = e.clientX; drag.y = e.clientY; if (drag.moved > 7) { input.charge = 0; look(dx, dy); } });
  canvas.addEventListener('pointerup', e => { if (!drag || e.button) return; const d = drag; drag = null; input.charge = 0; if (d.moved <= 7) press(attack, performance.now() - d.t > 380); }); canvas.addEventListener('pointercancel', () => { drag = null; input.charge = 0; });
  canvas.addEventListener('wheel', e => { cam.dist = clamp(cam.dist + e.deltaY * .006, 3.2, 13); e.preventDefault(); }, { passive: false });
}
let hud = null;
function mountTouch() {
  if (!touch) return; const mv = { 'move.forward': 'f', 'move.back': 'b', 'move.left': 'l', 'move.right': 'r' }, ok = v => (v ? 'accepted' : 'rejected');
  const bridge = createActionBridge({ dispatch(e) {
    if (e.id === 'ui.back') { openMenu(); return 'accepted'; } if (mv[e.id]) { if (e.phase === 'start' && (paused || talking)) return 'rejected'; input[mv[e.id]] = e.phase === 'start' ? 1 : 0; return 'accepted'; }
    if (paused || talking) return 'rejected'; if (e.id === 'camera.look') { look(e.dx * 1.3, e.dy * 1.3); return 'accepted'; } if (e.id === 'world.interact') return ok(interact());
    if (e.id === 'move.jump') return e.phase === 'start' ? ok(jump()) : 'accepted'; if (e.id === 'move.sprint') { if (e.phase === 'tap') return ok(dodge()); P.sprint = e.phase === 'hold'; return 'accepted'; } if (e.id === 'combat.attack') return ok(attack(false)); if (e.id === 'combat.skill') return ok(attack(true)); if (e.id === 'combat.burst') return ok(parry());
    if (e.id === 'item.crystal') return ok(crystal()); if (e.id === 'item.antidote') return ok(antidote()); return 'unsupported'; }, reset: stopInput });
  hud = createTouchHud({ bridge }); hud.setSkills([{ id: 'horizontal', label: ['劍技', 'Skill'] }, { id: 'parry', label: ['彈反', 'Parry'] }]); hud.setWheel([{ dir: 'up', id: 'item.crystal', label: ['結晶', 'Crystal'] }, { dir: 'right', id: 'item.antidote', label: ['止血', 'Salve'] }]);
}

// ── 日誌 ──
const journal = createJournal({ L, onOpen() { paused = true; stopInput(); }, onClose() { paused = false; canvas.focus({ preventScroll: true }); }, pages: [{ id: 'quests', name: L('任務', 'Quests'), draw: (root, again) => quests.panel(root, again) }, { id: 'intel', name: L('情報', 'Intel'), draw: root => lair.panel(root) }] });
{ const b = document.createElement('button'); b.id = 'journal-btn'; b.type = 'button'; b.textContent = L('日誌', 'Journal') + (touch ? '' : ' [J]'); b.onclick = () => { if (running && !paused && !talking && !game && !P.dead) journal.show(); }; $('quest').append(b); }

// ── 選單 ──
$('menu-btn').textContent = L('選單', 'Menu'); $('menu-btn').onclick = () => openMenu();
function applyHour() { if (prefs.hour === 'live') clock.sync(); else clock.setHours(+prefs.hour); }
function openMenu() {
  if ($('menu').open) return; paused = true; stopInput(); const m = $('menu'), opt = (v, l, c) => `<option value="${v}" ${String(c) === v ? 'selected' : ''}>${l}</option>`;
  m.innerHTML = `<h2>${L('選單', 'Menu')}</h2>
<label>${L('畫質', 'Quality')}<select data-k="quality">${opt('auto', L(`自動（目前：${{ medium: '均衡', low: '流暢' }[pace.tier]}）`, `Auto (now ${{ medium: 'Balanced', low: 'Fast' }[pace.tier]})`), prefs.quality)}${opt('high', L('精細', 'High'), prefs.quality)}${opt('medium', L('均衡', 'Balanced'), prefs.quality)}${opt('low', L('流暢', 'Fast'), prefs.quality)}</select></label>
<label>${L('音量', 'Volume')}<input data-k="volume" type="range" min="0" max="1" step=".05" value="${prefs.volume}"></label>
<label>${L('塔鐘', 'Tower clock')}<select data-k="hour">${opt('live', L('與現實同步', 'Real time (JST)'), prefs.hour)}${opt('9.5', L('上午', 'Morning'), prefs.hour)}${opt('12.5', L('正午', 'Noon'), prefs.hour)}${opt('16', L('傍晚', 'Dusk'), prefs.hour)}${opt('21', L('夜晚', 'Night'), prefs.hour)}</select></label>
<label>${L('減少閃爍與鏡頭震動', 'Reduce flicker and camera shake')}<input data-k="reduce" type="checkbox" ${prefs.reduce ? 'checked' : ''}></label>
<label>${L('顯示幀率', 'Show frame rate')}<input data-k="fps" type="checkbox" ${fps.on ? 'checked' : ''}></label>
<dl>${(touch ? [[L('左側拖曳', 'Left side'), L('移動', 'Move')], [L('右側拖曳', 'Right side'), L('視角', 'Look')], [L('輪盤', 'Wheel'), L('上：回復結晶，右：止血膏', 'Up: crystal, right: salve')]] : [['WASD／Shift', L('移動／疾跑', 'Move / sprint')], [L('滑鼠拖曳／滾輪', 'Drag / wheel'), L('視角／遠近', 'Look / zoom')], [L('左鍵', 'Left click'), L('斬擊，按住 0.4 秒放開是劍技', 'Slash. Hold 0.4 s and release for a sword skill')], [L('右鍵', 'Right click'), L('彈反', 'Parry')], ['Space／C', L('閃避／跳躍', 'Dodge / jump')], ['Tab', L('鎖定', 'Lock on')], ['E／F／G', L('互動／回復結晶／止血膏', 'Interact / crystal / salve')], ['J／M', L('任務日誌／情報與地圖', 'Quest journal / intel and map')]]).map(r => `<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('')}</dl>
<h3>${L('鎮上能玩的', 'Around town')}</h3><dl>${[[L('划獨木舟', 'Paddle a canoe'), L('東碼頭或濕木哨站的木台，走到船邊按 E', 'East landing or the Wetwood Watch jetty. Press E beside a boat')], [L('穿根競舟', 'Root-Arch Regatta'), L('東碼頭，找盧卡報名', 'East landing, ask Luka')], [L('釣魚', 'Fishing'), L('西棧橋、哨站木台，或把船停在開闊的水面', 'West pier, the Watch jetty, or a boat resting on open water')], [L('秤魚', 'Weigh-in'), L('把魚拿給西棧橋的哈坎', 'Take your catch to Hakan on the west pier')], [L('一鍋鮮', 'One-Pot Stew'), L('三尾魚拿給攤子的烏瑪', 'Bring three fish to Uma at the stall')], [L('守爐', 'Mind the stills'), L('東側蒸餾棚，找巴魯', 'East distillery, ask Baru')], [L('領水', 'Water ration'), L('廣場的銅鑼敲過三聲，到汲水塔的水池邊', 'At the tower basin, once the plaza gong has sounded three times')]].map(r => `<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('')}</dl>
<div class="row"><button data-a="log" type="button">${L('魚譜', 'Fish log')}</button><button data-a="close" type="button">${L('繼續遊玩', 'Resume')}</button><button data-a="gate" type="button">${L('回轉移門', 'Return to gate')}</button><button data-a="reset" type="button">${L('重來本層', 'Restart floor')}</button><a href="./boss.html${LANG === 'en' ? '?lang=en' : ''}">${L('換殼隱者（初稿）', 'Strike Hermit (first draft)')}</a><a href="../../">${L('觀測塔首頁', 'Tower home')}</a></div>`;
  m.showModal();
}
$('menu').addEventListener('input', e => { const k = e.target.dataset.k; if (!k) return; drawn = -1e9; prefs[k] = e.target.type === 'checkbox' ? e.target.checked : k === 'volume' ? +e.target.value : e.target.value; write(PREF, prefs); if (k === 'quality') applyQuality(); if (k === 'fps') fps.set(prefs.fps); if (k === 'volume') sound.setVolume(prefs.volume); if (k === 'hour') { applyHour(); life?.arrange(true); } if (k === 'reduce') sky?.setReduceFlicker(prefs.reduce ? true : 'auto'); });
$('menu').addEventListener('click', e => { const a = e.target.dataset.a; if (!a) return; if (a === 'log') { $('menu').close(); openLog(); return; } if (a === 'gate') { respawn(); lair.follow(); } if (a === 'reset') { if (e.target.dataset.sure !== '1') { e.target.dataset.sure = '1'; e.target.textContent = L('再按一次，清除本層任務', 'Press again to clear this floor'); return; } Object.assign(save, { step: 0, croc: 0, frog: 0, gates: [], salve: 0, cleared: false, hunt: null, side: null }); lair.sync(); quests.clear(false); run.restart(); persist(); cards.clear(); world.gates.forEach(b => b.reset()); world.door.open = false; respawn(); } $('menu').close(); });
$('menu').addEventListener('close', () => { paused = false; canvas.focus({ preventScroll: true }); });

// ── 小地圖 ──
const mapBase = (() => { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), d = g.createImageData(512, 512), k = 560 / 512; for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) { const X = x * k - 280, Z = y * k - 280, f = floorAt(X, Z), h = height(X, Z), i = (y * 512 + x) * 4, q = f > h + .15 ? [196, 164, 112] : h > .05 ? [122, 148, 82] : h > -1.2 ? [92, 128, 104] : [44, 84, 84]; d.data[i] = q[0]; d.data[i + 1] = q[1]; d.data[i + 2] = q[2]; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); g.strokeStyle = '#e8dcb0'; g.lineWidth = 3; g.beginPath(); g.arc((ARENA.x + 280) / k, (ARENA.z + 280) / k, ARENA.r / k, 0, 7); g.stroke(); return c; })();
let mapT = 0; const SPOTS = [[42, 97, L('舟', 'R')], [-45, 97, L('魚', 'F')], [80, 14, L('魚', 'F')], [22, 105, L('爐', 'S')], [-7.9, 89, L('鍋', 'P')], [0, 92, L('水', 'W')]]; // 小地圖上標出能玩活動的地方
function drawMap(dt) { if ((mapT -= dt) > 0) return; mapT = .1; const c = $('map'), g = c.getContext('2d'), W = c.width; if (lair.inside) { lair.plot(g, W, 3, T); return; } const k = 512 / 560, z = 2.3; g.save(); g.clearRect(0, 0, W, W); g.fillStyle = '#2c5454'; g.fillRect(0, 0, W, W); g.translate(W / 2, W / 2); g.scale(z, z); g.drawImage(mapBase, -(P.pos.x + 280) * k, -(P.pos.z + 280) * k); const dot = (x, y, col, r, clampR) => { let dx = (x - P.pos.x) * k, dy = (y - P.pos.z) * k; const d = Math.hypot(dx, dy), m = W / 2 / z - 5; if (d > m) { if (!clampR) return; dx *= m / d; dy *= m / d; } g.fillStyle = col; g.beginPath(); g.arc(dx, dy, r, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = .8; g.stroke(); };
  const wide = quests?.perk('map'); for (const m of mobs) if (!m.dead) dot(m.pos.x, m.pos.z, '#c0301c', 2, wide && m.pos.distanceTo(P.pos) < 95); for (const n of npcs) dot(n.pos.x, n.pos.z, '#2f7a55', 2.2); for (const [x, y, t] of SPOTS) { const dx = (x - P.pos.x) * k, dy = (y - P.pos.z) * k; if (Math.hypot(dx, dy) > W / 2 / z - 5) continue; g.save(); g.translate(dx, dy); g.rotate(P.yaw - Math.PI); g.fillStyle = '#1f3d4c'; g.beginPath(); g.arc(0, 0, 4.8, 0, 7); g.fill(); g.strokeStyle = '#f0e2b4'; g.lineWidth = .7; g.stroke(); g.fillStyle = '#f3ebda'; g.font = '700 6px "Noto Sans TC",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, .3); g.restore(); } quests?.marks((x, z, k) => dot(x, z, k === 'also' ? '#cfd8cc' : PIN[k], k === 'now' ? 3.2 : k === 'also' ? 1.8 : 2.8, k === 'now')); const q = goals[save.step]?.(); if (q) dot(q.x, q.z, '#ffce3a', 3.6, true); g.rotate(-P.yaw + Math.PI); g.fillStyle = '#1d5f9c'; g.beginPath(); g.moveTo(0, -5.5); g.lineTo(3.8, 4.5); g.lineTo(-3.8, 4.5); g.fill(); g.restore(); }

// ── 主迴圈 ──
const v = new THREE.Vector3(), look3 = new THREE.Vector3(); let bannerT = 0, night = 0;
function updatePlayer(dt) {
  if (sitting && !game) { if (moveDir().lengthSq() > 0 || P.dead) standUp(); else { P.speed = 0; pose(dt); return; } }
  if (game) { for (const k of ['act', 'inv', 'combat']) P[k] = 0; P.hp = Math.min(HP, P.hp + HP * dt * .12); P.speed = 0; pose(dt); return; }
  if (P.boat) { for (const k of ['act', 'inv', 'combat']) P[k] = Math.max(0, P[k] - dt); boats.ride(dt, { f: input.f, b: input.b, l: input.l, r: input.r, sprint: P.sprint }, reach); if (P.boat) pose(dt); return; }
  for (const k of ['act', 'inv', 'parry', 'comboT', 'combat', 'dodge', 'counter', 'lungeT', 'trail']) P[k] = Math.max(0, P[k] - dt); if (P.act <= 0) P.busy = ''; if (buffered && (buffered.t -= dt) < 0) buffered = null; if (buffered && P.act <= 0) { const q = buffered; buffered = null; q.f(q.a); }
  const f0 = floorAt(P.pos.x, P.pos.z, P.base); P.swim = f0 < DEEP && P.air <= 0; P.wade = clamp(-f0 / 1.2, 0, 1);
  const m = P.dead || talking ? v.set(0, 0, 0) : moveDir(), moving = m.lengthSq() > 0, aim = lock && !lock.under && !P.sprint && !P.swim && !P.dead && P.air <= 0 ? Math.atan2(lock.pos.x - P.pos.x, lock.pos.z - P.pos.z) : null, rel = aim === null || !moving ? 0 : ((Math.atan2(m.x, m.z) - aim + Math.PI * 3) % (Math.PI * 2)) - Math.PI, side = aim !== null && moving && Math.abs(rel) > .7, slow = P.swim ? .52 : 1 - P.wade * .42, sp = (P.dodge > 0 ? 11 : P.act > 0 ? (P.busy === 'slash' ? 1.6 : 0) : moving ? (P.load ? 4.6 : P.sprint ? 9.4 : side ? 4.7 : 5.2) : 0) * slow;
  if (P.dodge > 0) P.pos.addScaledVector(P.dir, sp * dt); else if (moving && sp) { const a = Math.atan2(m.x, m.z); if (P.act <= 0) P.yaw += ((((side ? aim : a) - P.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 13); P.pos.addScaledVector(m, sp * dt); }
  if (P.lungeT > 0 && P.busy !== 'dodge' && !P.dead) { const c = foes().reduce((n, f) => Math.min(n, Math.hypot(f.x - P.pos.x, f.z - P.pos.z) - f.r), 9); if (c > 1) { P.pos.x += Math.sin(P.yaw) * P.lunge * slow * dt; P.pos.z += Math.cos(P.yaw) * P.lunge * slow * dt; } } // 踏進
  world.collide(P.pos, .42); const f1 = Math.max(floorAt(P.pos.x, P.pos.z, P.base), -1.28 + Math.sin(T * 2) * .05); if (f1 > P.base + .9 && P.air <= 0 && !P.dead) { P.act = .5; P.busy = 'climb'; P.step = null; avatar?.playAction('ClimbUp', { duration: .62, fadeIn: .06, loop: false }); vfx.splash(P.pos.x, P.pos.z, .5); } // 從水裡撐上甲板或倒木
   if (f1 < P.base - 1.1 && f1 < 0 && P.air <= 0) { sound.play('splash'); puff(P.pos.x, 0, P.pos.z, 12, .4); } P.base += (f1 - P.base) * Math.min(1, dt * (f1 > P.base ? 13 : 16)); P.pos.y = P.base;
  if (P.wade > .1 && moving && (P.wet -= dt) < 0) { P.wet = P.swim ? .4 : P.sprint ? .2 : .3; vfx.wake(P.pos.x, P.pos.z, .35 + P.wade * .35 + (P.sprint ? .15 : 0)); }
  if (P.air > 0) { P.vy -= 17 * dt; P.air = Math.max(0, P.air + P.vy * dt); P.pos.y += P.air; if (P.air <= 0) land(-P.vy); }
  const v0 = P.speed, y0 = P.yaw0 ?? P.yaw; P.speed += ((P.dodge > 0 || P.act > 0 ? 0 : sp) - P.speed) * Math.min(1, dt * 11); P.phase += P.speed * dt * 1.55; P.yaw0 = P.yaw; const spin = clamp((((P.yaw - y0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI) / Math.max(dt, .001), -7, 7); P.bank += (-spin * .028 * Math.min(1, P.speed / 5) - P.bank) * Math.min(1, dt * 7);
  if (P.bleed > 0) { P.bleed -= dt; P.hp -= dt * HP * .012; if (P.hp <= 0 && !P.dead) die(); } else if (P.combat <= 0 && !P.dead) P.hp = Math.min(HP, P.hp + HP * dt * (P.fed > 0 ? 2 : 1) * (isSafe(P.pos.x, P.pos.z) ? .12 : .025)); if (P.fed > 0 && (P.fed -= dt) <= 0) toast(L('一鍋鮮的暖意散了', 'The warmth of the stew has faded'));
  if (avatar) { avatar.group.position.copy(P.pos); avatar.group.rotation.y = P.yaw; sheath?.update(dt, P.combat <= 0 && P.act <= 0 && avatar.getState().form === 'combat' && !P.dead); if (P.swim && P.act <= 0 && !P.dead) { if ((P.stroke = (P.stroke || 0) - dt) <= 0) { P.stroke = .9; avatar.playAction('Wade', { duration: .9, fadeIn: .15 }); } }
    if (P.act <= 0 && !P.dead && !P.swim && P.air <= 0) { const want = side && sp > 1 ? (Math.abs(rel) > 2.25 ? 'WalkBackward' : rel > 0 ? 'StrafeLeft' : 'StrafeRight') : !moving && v0 > 7.2 && P.step !== 'StopBrake' ? 'StopBrake' : null; // 鎖定時側移面向敵人；疾跑放開會煞步
      if (want && want !== P.step) { P.step = want; avatar.playAction(want, want === 'StopBrake' ? { duration: .5, loop: false, fadeIn: .08, onComplete() { P.step = null; } } : { loop: true, fadeIn: .14, timeScale: 1.3 * Math.max(.6, slow) }); } else if (!want && P.step && (P.step !== 'StopBrake' || moving)) { P.step = null; avatar.setEmote(null, { fadeIn: .16 }); } }
    // 共用骨架的速度是正規化值：.35 走、.72 跑、1.15 疾跑
    const gait = P.speed > 6.6 ? .96 + (P.speed - 6.6) * .068 : P.speed / 5.2 * .72; avatar.group.rotation.z = P.bank; reach.before(); avatar.update(dt, { speed: gait, walkPhase: P.phase, grounded: P.air <= 0, wade: P.wade > .42 && !P.swim, time: T }); reach.after(dt);
    if (P.trail > 0 && P.busy === 'slash' || P.busy === 'skill') { const g = avatar.getBladeWorldSegment?.('right', bladeA, bladeB); if (g) vfx.blade(g.base, g.tip, P.trailCol, P.busy === 'skill' ? 1.5 : 1); } }
}
/** 站定或坐著時的主角：位置由活動決定，手由 reach 接管 */
const backs = []; // 背上的劍：坐進船裡就先收到船底，才不會穿過船身
function pose(dt) { for (const s of backs) s.visible = !(P.boat || game?.stow); avatar.group.position.copy(P.pos).y += sitting ? (sitting.h < .3 ? sitting.h : sitting.h - .46) : P.sink || 0; avatar.group.rotation.set(P.tilt || 0, P.yaw, P.heel || 0, 'YXZ'); reach.before(); avatar.update(dt, { speed: game?.pace || 0, walkPhase: P.phase, grounded: true, time: T }); reach.after(dt); }
const bladeA = new THREE.Vector3(), bladeB = new THREE.Vector3();
/** 落地：下劈會震開水面或塵土，一般落地只有腳邊一圈 */
function land(v) { const hard = v > 9; if (P.wade > .08) vfx.splash(P.pos.x, P.pos.z, hard ? 1.3 : .6); else vfx.dust(P.pos.x, P.pos.y, P.pos.z, hard ? .8 : .34, 0x8f8468); if (hard) { const x = P.pos.x + Math.sin(P.yaw) * 1.4, z = P.pos.z + Math.cos(P.yaw) * 1.4; vfx.slam(x, Math.max(0, P.pos.y), z, 2.6); vfx.chips(x, Math.max(0, P.pos.y) + .1, z, 14, 0x6a563e, .9); cam.shake = Math.max(cam.shake, .2); sound.play('heavy'); } }
const RAD = 180 / Math.PI;
function updateCamera(dt) {
  const fov = game ? Math.min(86, 2 * RAD * Math.atan(Math.tan(game.view.fov / 2 / RAD) / Math.min(1, camera.aspect / 1.35))) : 58; // 直式手機把視角放寬，主體才不會出框
  if (Math.abs(camera.fov - fov) > .01) { camera.fov += (fov - camera.fov) * (snapCam ? 1 : 1 - Math.exp(-dt * 5)); camera.updateProjectionMatrix(); }
  if (game) { const k = snapCam ? 1 : 1 - Math.exp(-dt * (game.view.ease || 5.5)); snapCam = false; camera.position.lerp(game.view.p, k); look3.lerp(game.view.l, k); cam.shake = 0; camera.lookAt(look3); return; }
  if (lock && (lock.dead || (lock === boss && !boss.active))) lock = null;
  if (lock && !lock.under && !drag) { const a = Math.atan2(P.pos.x - lock.pos.x, P.pos.z - lock.pos.z); cam.yaw += (((a - cam.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 3.2); }
  if (P.boat && !drag) cam.yaw += (((P.yaw + Math.PI - cam.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * .45 * Math.min(3, Math.abs(P.boat.u))); // 划船時鏡頭慢慢跟到船尾
  const big = lock === boss ? 2.6 : P.boat ? 1.8 : 0, d = cam.dist + big, tx = P.pos.x, ty = P.pos.y + 1.55 + big * .35, tz = P.pos.z; let k = 1;
  // 從主角往鏡頭看，遇到牆或屋頂就停在它前面；拉近要快，退回去慢一點，經過柱子邊才不會忽遠忽近
  k = Math.max(.16, world.sight(tx, ty, tz, tx + Math.sin(cam.yaw) * Math.cos(cam.pitch) * d, ty + Math.sin(cam.pitch) * d, tz + Math.cos(cam.yaw) * Math.cos(cam.pitch) * d)); cam.k = snapCam || k < cam.k ? k : cam.k + (k - cam.k) * (1 - Math.exp(-dt * 3.4)); k = cam.k;
  v.set(tx + Math.sin(cam.yaw) * Math.cos(cam.pitch) * d * k, ty + Math.sin(cam.pitch) * d * k, tz + Math.cos(cam.yaw) * Math.cos(cam.pitch) * d * k); v.y = Math.max(v.y, floorAt(v.x, v.z, P.pos.y + .3) + .45, .4);
  camera.position.lerp(v, snapCam ? 1 : 1 - Math.exp(-dt * 14)); look3.lerp(v.set(tx, ty, tz), snapCam ? 1 : 1 - Math.exp(-dt * 18)); snapCam = false; cam.shake = Math.max(0, cam.shake - dt * 1.6); const s = prefs.reduce ? 0 : cam.shake * .16; camera.lookAt(look3.x + (Math.random() - .5) * s, look3.y + (Math.random() - .5) * s, look3.z);
}
/** 目前天氣，釣魚用：下雨、晨霧、陰天、放晴 */
const moodName = () => { const g = world.gloom.v, h = clock.time.hours; return g > .5 ? 'rain' : h > 4 && h < 8 ? 'mist' : g > .25 ? 'overcast' : 'clear'; };
// 陰晴輪替；危險度＝越往北、鱷魚越近就越高，鳥叫隨之停止（層主構想）
let danger = 0, warned = false;
function updateMood(dt) {
  const cyc = Math.sin(T * .052) * .6 + Math.sin(T * .021 + 1) * .4; world.gloom.target = boss.active && !boss.dead ? [.35, .6, 1][boss.phase - 1] : save.cleared ? .05 : clamp(cyc * 1.5 + .1 + clamp((-40 - P.pos.z) / 200, 0, .4), 0, 1);
  let near = 0; if (!isSafe(P.pos.x, P.pos.z)) for (const m of mobs) if (!m.dead) near = Math.max(near, 1 - (m.pos.distanceTo(P.pos) - 6) / 22);
  const want = boss.active && !boss.dead ? 1 : isSafe(P.pos.x, P.pos.z) || save.cleared ? clamp(near * .5, 0, 1) : inMaze(0, P.pos.z) ? clamp(Math.max(near, .52), 0, 1) : clamp(Math.max(near, (30 - P.pos.z) / 190), 0, 1); danger += (want - danger) * Math.min(1, dt * 1.4);
  if (danger > .74 && !warned && !boss.active && !game) { warned = true; toast(L('鳥叫停了', 'The birds have gone quiet')); } if (danger < .4) warned = false;
}
function step(dt) {
  T += dt; updateMood(dt); game?.update(dt); boats.update(dt, T); updatePlayer(dt); lair.update(dt, T); quests.update(dt, T); if (talking?.q) talking.q.tell = Math.max(talking.q.tell, 5); cards.update(dt); life.update(T, dt, camera.position); critters?.update(dt, T, night); ration?.update(dt, !game && !boss.active && !P.dead); for (const m of mobs) updateMob(m, dt); boss.update(dt, T);
  for (const n of npcs) { if (n.held) { n.person.update(T, dt); continue; } const f = talking === n ? n.turn : n.face; n.g.rotation.y += (((f - n.g.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 5); n.pose(T, talking === n ? 1 : 0); }
  for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.t += dt; const k = Math.min(1, f.t / f.life); f.step(k); if (k >= 1) { fx.splice(fx.indexOf(f), 1); f.end?.(); } }
  updateCamera(dt); findTarget();
}
/** 常駐氣氛：水面低霧、雨點漣漪、潛伏鱷魚的水紋、Boss 身上滴落的水 */
let mistT = 0, rainT = 0;
function ambience(dt) {
  const low = tier() === 'low', g = world.gloom.v, C = camera.position, at = r => { const a = cam.yaw + Math.PI + (Math.random() - .5) * 1.9, d = 5 + Math.random() * r; return [C.x + Math.sin(a) * d, C.z + Math.cos(a) * d]; };
  if ((mistT -= dt) < 0) { mistT = low ? 1.1 : .42; const [x, z] = at(34), f = floorAt(x, z); if (f < 0) vfx.drift(x, .5 + Math.random() * .7, z, 6 + Math.random() * 6, 0xd3e0d6, { alpha: .1 + g * .13, life: 6, wind: [.5, .2], ground: 0 }); }
  if (g > .5 && (rainT -= dt) < 0) { rainT = (low ? .12 : .035) / clamp((g - .45) * 2, .2, 1); const [x, z] = at(13), f = floorAt(x, z); if (f < 0) { vfx.ripple(x, z, .22, .5); vfx.add(vfx.K.crown, x, .02, z, { life: .22, size: .26, aux: 1, color: 0xe4efe8, alpha: .8, in: .01, hold: .8 }); } else vfx.add(vfx.K.crown, x, f + .02, z, { life: .18, size: .2, aux: .8, color: 0xe4efe8, alpha: .7, in: .01, hold: .8 }); }
  for (const m of mobs) if (!m.dead && m.pos.y < .1 && m.pos.distanceToSquared(P.pos) < 900 && Math.random() < dt * 1.6 && floorAt(m.pos.x, m.pos.z) < -.1) vfx.ripple(m.pos.x, m.pos.z, 1.4, .4);
  if (boss.active && !boss.dead && !boss.under && Math.random() < dt * 26) { const a = Math.random() * 6.28, r = Math.random() * 1.6, o = (Math.random() - .5) * 8; vfx.add(vfx.K.drop, boss.pos.x + Math.sin(boss.yaw) * o + Math.cos(a) * r, 1.4 + Math.random() * 1.6, boss.pos.z + Math.cos(boss.yaw) * o + Math.sin(a) * r, { g: 11, life: 1.4, size: .05, aux: .2, color: 0xd9e8df, ground: 0, hold: .95, land: q => vfx.ripple(q.x, q.z, .35, .4) }); }
}
let hpShown = -1, bleedShown = -1; // 數字變了才改畫面上的文字
function hudFrame(dt) {
  if (bubble) { const q = bubble.q; if (q.tell <= 0 || game) { bubble.e.remove(); bubble = null; } else place(bubble.e, q.pos.x, q.pos.y + (q.base === 'sit' ? 1.15 + (q.o.seat || 0) : 1.95) * q.group.scale.y, q.pos.z, 14); }
  stage.frame(dt); if (game) { sound.setMood(game.mood || 'town'); return; }
  for (const n of npcs) place(n.e, n.pos.x, n.pos.y + (n.short ? 1.95 : 2.25), n.pos.z, 26);
  const hp = Math.ceil(P.hp); if (hp !== hpShown) { hpShown = hp; $('hp').style.width = P.hp / HP * 100 + '%'; $('hp').style.background = P.hp / HP < .25 ? '#c8321e' : P.hp / HP < .5 ? '#d9a21e' : ''; $('hpn').textContent = `${hp} / ${HP}`; } const bleed = Math.max(0, Math.ceil(P.bleed)); if (bleed !== bleedShown) { bleedShown = bleed; $('poison').hidden = !bleed; $('poison').textContent = L(`流血 ${bleed}`, `Bleeding ${bleed}`); }
  const h = $('hurt'); h.style.opacity = Math.max(0, (+h.style.opacity || 0) - dt * 2.2);
  { const h = $('helm'); h.hidden = !P.boat; if (P.boat) { h.children[1].firstChild.style.width = boats.stamina * 100 + '%'; h.children[2].textContent = '◆'.repeat(Math.max(0, Math.round(boats.firm))) + '◇'.repeat(3 - Math.max(0, Math.round(boats.firm))); } }
  const z = ZONES.find(q => q.test(P.pos.x, P.pos.z)); if (z !== zone) { zone = z; $('zone').children[0].textContent = tr(z.name); $('zone').children[1].textContent = tr(z.sub); $('zone').classList.add('on'); bannerT = 2.6; } if (bannerT > 0 && (bannerT -= dt) <= 0) $('zone').classList.remove('on');
  sound.setMood(boss.active && !boss.dead ? 'boss' : isSafe(P.pos.x, P.pos.z) ? 'town' : zone.id === 'deep' || zone.id === 'arena' || zone.id === 'maze' ? 'deep' : 'marsh');
  if (hud) { hud.setHp(Math.ceil(P.hp), HP); v.copy(P.pos).y += 1.4; v.project(camera); hud.setAnchor((v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight); const id = target && !talking ? target.o.id || target.kind : null; if (id !== hud._f016) { if (hud._f016) hud.unregisterInteract?.(hud._f016); if (id) hud.registerInteract({ id, label: [target.text, target.text], icon: target.kind === 'npc' ? 'read' : 'hand' }); hud._f016 = id; } }
  drawMap(dt);
}
const FOG = new THREE.Color(0x9fb79c); let last = 0;
let veil = false; // 登入畫面整個蓋住時不畫，過場才會順
function frame(now) {
  requestAnimationFrame(frame); const raw = Math.max(0, (now - last) / 1000 || 0), dt = Math.min(.05, raw); last = now; /* 第一格的時間戳可能早於開場記下的時間 */ if (veil) return; fps.tick(now); if (running && !paused) pace.watch(now, raw);
  if (running && !paused) { if (stopT > 0) { stopT -= dt; step(dt * .06); } else step(dt); vfx.update(stopT > 0 ? dt * .35 : dt, camera.position); ambience(dt); } else if (!running) { T += dt; updateCamera(dt); avatar?.update(dt, { speed: 0 }); boats?.update(dt, T); npcs.forEach(n => n.pose(T, 0)); life?.update(T, dt, camera.position); }
  if (sky) { sky.update(clock.tick(dt), dt); sky.applyLighting({ sun, hemi, fog: scene.fog, scene, distance: 120, target: P.pos }); night = clamp((1.1 - sun.intensity) / 1.1, 0, 1); scene.environmentIntensity = 1.5 + night * .8; hemi.intensity *= 1.75; const low = 1 - THREE.MathUtils.smoothstep((sun.position.y - P.pos.y) / 120, .12, .55), dim = Math.max(night, low * .8); moon.intensity = dim * 4.2; hemi.intensity += dim * .8; hemi.intensity += night * 1.25; scene.environmentIntensity += night * .7; const g = world.gloom.v; sun.intensity *= 1.15 - g * .85; hemi.intensity *= 1 - g * .3; if (flatEnv && scene.environment === flatEnv) scene.environmentIntensity = 1.35 * (1 - night) ** 1.5 + .2; scene.environmentIntensity *= 1 - g * .35; }
  sun.target.position.copy(P.pos); sun.target.updateMatrixWorld();
  if (scene.fog?.density !== undefined) scene.fog.density = world.region ? .019 + world.gloom.v * .005 : Math.max(scene.fog.density, .0052) + world.gloom.v * .007; scene.fog.color?.lerp(FOG, .45 * (1 - night)); if (world.region) { scene.fog.color.multiplyScalar(.8); sun.intensity *= .9; hemi.intensity *= .84; }
  world.update(paused ? 0 : dt, T, camera.position, night, P.pos, { sun, hemi, fog: scene.fog }); sound.update(T, dt, { danger, gloom: world.gloom.v, night }); if (running) hudFrame(dt);
  if (paused && now - drawn < 500 && document.querySelector('dialog[open]')) return; drawn = now; // 選單開著時畫面是停的，一秒重畫兩次就夠
  vfx.light(sun, hemi, moon.intensity, scene.fog); if (tier() === 'low') renderer.render(scene, camera); else { world.water.mirror(camera); post.render(scene, camera, vfx.waves); world.water.grab(post.depth, camera); }
}

// ── 啟動 ──
/** 武器貼圖縮成一半：第三人稱畫面裡劍只有一百多像素高，省下約 24 MB 顯示記憶體 */
function slim(root, n = 512) {
  const seen = new Set(); root.traverse(o => { if (!o.isMesh || o.isSkinnedMesh) return; for (const m of [o.material].flat()) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) {
    const t = m[k], i = t?.image; if (!t || seen.has(t) || !(i?.width > n)) continue; seen.add(t); const c = document.createElement('canvas'); c.width = c.height = n; c.getContext('2d').drawImage(i, 0, 0, n, n); t.dispose(); t.image = c; t.needsUpdate = true; } });
}
async function boot() {
  $('load-text').textContent = L('水面下有東西，走倒木', 'Something moves below. Keep to the logs'); if (LANG === 'en') $('loading').querySelector('h1').textContent = 'The Drowned Wetwood'; $('helm').firstElementChild.textContent = L('獨木舟', 'Canoe');
  scene.add(cast.mesh); for (const d of NPCS) { const n = createTownsfolk(d), pos = new THREE.Vector3(d.x, floorAt(d.x, d.z), d.z), e = label(); e.textContent = `${tr(d.name)}・${tr(d.role)}`; n.group.position.copy(pos); n.group.rotation.y = d.face; scene.add(n.group); n.pose(T, 0); npcs.push({ ...d, g: n.group, person: n.person, habit: n.person.o.habit, pose: n.pose, pos, e, solid: { x: d.x, z: d.z, r: .45 } }); world.solids.push(npcs.at(-1).solid); }
  await progress(.5); applyHour(); life = createLife({ scene, world, pools, floorAt, player: P, clock }); boards();
  MOBS.forEach(spawnMob); for (const id of save.gates) world.gates.find(b => b.id === id)?.turn(); world.gates.forEach(b => { b.spin = 0; }); world.door.open = save.step >= 4;
  applyQuality(); applyHour(); sound.setVolume(prefs.volume); drawQuest();
  fps.set((fps.asked && !touch) || !!prefs.fps); /* 觸控介面遇到 ?fps=1 會自己顯示 */ await progress(.56); const data = loadSkyData(); sky = new AincradSky({ renderer, scene, camera, preset: await loadPreset(new URL('./sky.json', import.meta.url).href), quality: TIERS[tier()][2], reduceFlicker: prefs.reduce ? true : 'auto' }); data.catch?.(() => {}); sky.update(clock.tick(0), 0); flatEnv = firstEnv(renderer, scene, sky);
  await progress(.62); try { avatar = await loadHero(new URL('./assets/hero.glb', import.meta.url).href); } catch (e) { console.warn('[floor-016] 主角載入失敗，改用替身', e); }
  if (!avatar) { const f = createTownsfolk({ id: 'oren' }); avatar = { group: f.group, update: (dt, o) => f.pose(T + (o.walkPhase || 0), 0), playAction() {}, setForm() {}, triggerHitstop() {}, getState: () => ({ form: '' }) }; }
  await progress(.68); slim(avatar.group); for (const k of 'RL') { const s = avatar.group.getObjectByName('KiritoBackSocket' + k); if (s) backs.push(s); }
  avatar.group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; for (const m of [o.material].flat()) lampLit(m, true); } }); shadowBody(avatar.group); world.water.swap(...mirrorBody(avatar.group)); scene.add(avatar.group); reach = createReach(avatar, scene); sheath = createSheath(avatar, reach); boats = createBoats(HOOK); critters = createCritters({ scene, world, player: P, sound, vfx, mobs, danger: () => danger, busy: () => !!game }); ration = createRation(HOOK, { heal() { P.hp = HP; }, startle: critters.startle }); lair = createLair(HOOK, LAIR); quests = createQuests(HOOK, SIDE); drawQuest();
  P.base = P.pos.y = floorAt(P.pos.x, P.pos.z); avatar.group.position.copy(P.pos); avatar.group.rotation.y = P.yaw; camera.position.set(P.pos.x, P.pos.y + 3, P.pos.z + 7); look3.copy(P.pos).y += 1.5; last = performance.now(); requestAnimationFrame(frame);
  if (!(DEV && Q.get('skip') === '1')) { await progress(.75); while (drawn < 0) await breathe(); await progress(1); /* 先畫好第一格再進登入，跳過時立刻看得到場景 */ const login = launchLinkStartLogin({ floorNumber: 16, floorTitle: L('濕木雨林與鱷魚王', 'The Drowned Wetwood'), allowCustomId: true, muted: true }); $('loading').style.opacity = 0; setTimeout(() => { $('loading').remove(); veil = !running; }, 800); const done = loginKeys(touch ? '' : L('跳過 [Esc] ▸', 'SKIP [Esc] ▸')); playerId = (await login).playerId || playerId; veil = false; done(); } else $('loading').remove();
  $('pid').textContent = playerId; boards(); $('plv').textContent = 'Lv.32'; $('hud').hidden = false; mountTouch(); running = true; paused = false; canvas.focus({ preventScroll: true }); sound.start(); addEventListener('pointerdown', () => sound.start(), { once: true }); askUnreadable().then(() => recordClear(false)); if (soft && !touch) toast(L('瀏覽器沒有用到顯示卡，畫面會慢。到瀏覽器設定開啟「硬體加速」會順很多', 'Your browser is not using the graphics card, so this will be slow. Turning on hardware acceleration in browser settings helps a lot'), 8);
  window.__demo = { renderer, scene, camera, setView(p, t) { if (p) camera.position.fromArray(p); if (t) camera.lookAt(...t); } };
  if (DEV) window.__f016 = { get lair() { return lair; }, get quests() { return quests; }, cards, journal, warp, foes, stage, pools, stats, THREE, floorAt, overhead, height, get night() { return night; }, get reach() { return reach; }, get life() { return life; }, get boats() { return boats; }, get critters() { return critters; }, get ration() { return ration; }, input, get game() { return game; }, start: (n, ...a) => play({ race: createRace, fish: createAngling, still: createStills, supper: createSupper }[n], ...a), openLog, sell, play, quit, talk, chat, sit, greet, HOOK, HP, avatar, vfx, post, freeze, ambience, camera, P, cam, save, mobs, boss, world, prefs, clock, renderer, scene, sun, npcs, step, attack, parry, dodge, jump, interact, advance, drawQuest, get lock() { return lock; }, set lock(x) { lock = x; }, get target() { return target; }, set paused(x) { paused = x; }, get danger() { return danger; }, spawnMob, kill };
}
boot().catch(e => { console.error(e); $('load-text').textContent = L('載入失敗，請重新整理再試一次：', 'Loading failed. Please reload: ') + e.message; });
