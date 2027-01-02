// 第 16 層《濕木雨林與鱷魚王》主程式。層主：@isc777。ai_assisted: true，human_reviewed: false。
// 共用模組：Link Start（S01）、主角 Avatar（S03）、天空（S04）、共用存檔（S06）、觸控 HUD（S08）、HP 公式（S16），一律引用不複製。
import { createVfx, createPost } from './vfx.js';
import * as THREE from 'three';
import { AincradClock } from '../../shared/sky/sky-core.js';
import { AincradSky, loadSkyData, loadPreset } from '../../shared/sky/sky-render.js';
import { loadKiritoAvatar } from '../../shared/avatar/kirito-rig.js';
import { launchLinkStartLogin } from '../../shared/link-start-login.js';
import { createActionBridge } from '../../shared/aincrad-hud/action-bridge.js';
import { createTouchHud } from '../../shared/aincrad-hud/hud.js';
import { openSave } from '../../shared/aincrad-save/save.js';
import { hpMax } from '../../shared/stats/stats-core.js';
import { buildWorld, height, floorAt, DEEP } from './world.js';
import { createCroc, createGuard, createFrog, createQilike, createTownsfolk } from './creatures.js';
import { setDetail } from './sculpted.js';
import { createSound } from './sound.js';
import { openRun, syncClear } from './progress.js';
import { LANG, tr, ZONES, SPAWN, TOWN, ARENA, NPCS, LINES, QUEST, NEED, MOBS, MOB_DEF, BOSS, isSafe } from './data.js';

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
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, 1, .1, 1400);
const sun = new THREE.DirectionalLight(0xfff0d8, 3), hemi = new THREE.HemisphereLight(0xdcebd8, 0x4f5a38, 1);
const moon = new THREE.AmbientLight(0x8fb4bc, 0); scene.add(moon); // 夜裡仍要看得清倒木與水面
sun.castShadow = true; sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 1, far: 260 });
scene.add(sun, sun.target, hemi); scene.fog = new THREE.FogExp2(0xa9c4ac, .006);
const TIERS = { high: [1.55, 2048, 'high'], medium: [1.25, 2048, 'medium'], low: [.85, 1024, 'mobile'] };
let sky = null; let autoTier = touch ? 'low' : 'medium', slowT = 0; const tier = () => (TIERS[prefs.quality] ? prefs.quality : autoTier);
/** 自動畫質：連續約 5 秒低於 30 幀就降為低畫質（關後製、減草與粒子） */
function watchSpeed(raw) { if (DEV || autoTier === 'low' || TIERS[prefs.quality] || document.hidden || raw > .5) return; slowT = raw > .034 ? slowT + raw : Math.max(0, slowT - raw * 2); if (slowT > 5) { autoTier = 'low'; applyQuality(); } }
function applyQuality() { vfx.setQuality(tier()); world.setQuality(tier()); const [dpr, sh, sq] = TIERS[tier()]; renderer.setPixelRatio(Math.min(devicePixelRatio, dpr)); if (sun.shadow.mapSize.x !== sh) { sun.shadow.mapSize.set(sh, sh); sun.shadow.map?.dispose(); sun.shadow.map = null; } sky?.setQuality(sq); resize(); }
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);

// ── 狀態 ──
const HP = hpMax(32), ATK = .64, sound = createSound(), clock = new AincradClock(), world = buildWorld(scene);
const P = { pos: new THREE.Vector3(SPAWN.x, 0, SPAWN.z), yaw: Math.PI, hp: HP, speed: 0, phase: 0, air: 0, vy: 0, base: TOWN.deck, act: 0, busy: '', combo: 0, comboT: 0, inv: 0, parry: 0, dodge: 0, dir: new THREE.Vector3(), bleed: 0, crystals: 3, dead: false, combat: 0, sprint: false, swim: false, wade: 0, wet: 0 };
const cam = { yaw: Math.PI, pitch: .2, dist: touch ? 7.2 : 6.2, shake: 0 }; cam.yaw = 0;
const input = { f: 0, b: 0, l: 0, r: 0, charge: 0 };
let syncing = false, running = false, paused = true, talking = null, T = 0, zone = null, lock = null, avatar = null, playerId = 'KIRITO', target = null, ended = false;
const mobs = [], npcs = [], fx = [];

const toast = (() => { let h; return s => { const e = $('toast'); e.textContent = s; e.classList.add('on'); clearTimeout(h); h = setTimeout(() => e.classList.remove('on'), 2600); }; })();
function label(cls = '') { const e = document.createElement('div'); e.className = cls; $('labels').append(e); return e; }
const proj = new THREE.Vector3();
function place(e, x, y, z, max = 60) { proj.set(x, y, z); const d = proj.distanceTo(camera.position); proj.project(camera); const on = proj.z < 1 && d < max && Math.abs(proj.x) < 1.1 && Math.abs(proj.y) < 1.1; e.style.display = on ? '' : 'none'; if (on) e.style.transform = `translate(${((proj.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - proj.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`; return on; }
function damageText(x, y, z, text, cls = '') { const e = label('dmg ' + cls); e.textContent = text; fx.push({ t: 0, life: .9, step(k) { place(e, x, y + k * 1.3, z); e.style.opacity = 1 - k * k; }, end: () => e.remove() }); }
const vfx = createVfx(scene, { reduce: () => prefs.reduce }), post = createPost(renderer, { warm: [1.03, 1.02, .97], shade: [.93, 1.02, 1], bloom: .42 });
/** 依落點自動選水花或塵土；n 與 size 沿用舊呼叫的大小感 */
function puff(x, y, z, n = 8, size = .5, color) { const k = clamp(size * (.8 + n * .045), .2, 2.6), f = floorAt(x, z); if (!color && f < -.06 && y < .6) vfx.splash(x, z, k); else vfx.dust(x, Math.max(y, f), z, k, color ?? 0x8f8468); }
/** 劍技弧光 */
function slashArc(heavy) { vfx.arc(P.pos, P.yaw, { heavy, combo: P.combo }); const x = P.pos.x + Math.sin(P.yaw) * 2, z = P.pos.z + Math.cos(P.yaw) * 2; if (P.wade > .08) { if (heavy) for (const a of [-.9, 0, .9]) vfx.splash(P.pos.x + Math.sin(P.yaw + a) * 2.3, P.pos.z + Math.cos(P.yaw + a) * 2.3, .5); else vfx.wake(x, z, .6); } }
/** 命中頓幀：整個戰場一起慢下來，不影響判定順序 */
let stopT = 0; const freeze = s => { stopT = Math.max(stopT, s); };
const from3 = (x, z) => { const d = Math.hypot(x - P.pos.x, z - P.pos.z) || 1; return { x: (x - P.pos.x) / d, y: .15, z: (z - P.pos.z) / d }; };
/** 地面預警圈：從外緣向內填滿，填滿時判定 */
function marker(x, z, r, sec, arc = Math.PI * 2, yaw = 0) { const o = vfx.marker(r, arc), u = o.material.uniforms, put = (x, z) => o.position.set(x, Math.max(floorAt(x, z), 0) + .13, z); put(x, z); o.rotation.y = yaw; const f = { t: 0, life: sec, step(k) { u.uK.value = k; u.uTime.value = T; }, end() { scene.remove(o); o.geometry.dispose(); o.material.dispose(); }, aim(y) { o.rotation.y = y; }, move: put }; fx.push(f); return f; }

// ── 對話、任務 ──
const goals = [() => npcs[0].pos, () => nearestMob()?.pos, () => npcs[3].pos, () => world.gates.filter(g => !g.open).sort((a, b) => Math.hypot(a.x - P.pos.x, a.z - P.pos.z) - Math.hypot(b.x - P.pos.x, b.z - P.pos.z))[0], () => (Math.hypot(P.pos.x - ARENA.x, P.pos.z - ARENA.z) < ARENA.r ? boss.pos : { x: 0, z: ARENA.z + ARENA.r }), () => npcs[0].pos, () => null];
function nearestMob() { return mobs.filter(m => !m.dead && NEED[m.kind] && save[m.kind] < NEED[m.kind]).sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos))[0]; }
function drawQuest() {
  $('q-title').textContent = L('主線《沉默的雨林》', 'Main: The Silent Rainforest');
  $('q-text').textContent = tr(QUEST[save.step]) + (save.step === 1 ? L(`：沼澤鱷 ${save.croc}/${NEED.croc}、蛙兵 ${save.frog}/${NEED.frog}`, `: crocs ${save.croc}/${NEED.croc}, frogs ${save.frog}/${NEED.frog}`) : save.step === 3 ? ` ${save.gates.length}/3` : '');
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
  if (n.id === 'sia') { if (s < 2) i = 0; else if (s === 2) { i = 1; save.salve = 3; advance(3); } else { i = 2; save.salve = 3; P.crystals = 3; persist(); drawQuest(); } }
  talking = n; stopInput(); $('talk-name').textContent = `${tr(n.name)}・${tr(n.role)}`; $('talk-line').textContent = tr(LINES[n.id][Math.min(i, LINES[n.id].length - 1)]); $('talk-ok').textContent = L('知道了', 'Got it'); $('talk').hidden = false; $('talk-ok').focus({ preventScroll: true }); n.turn = Math.atan2(P.pos.x - n.pos.x, P.pos.z - n.pos.z);
}
$('talk-ok').onclick = () => { talking = null; $('talk').hidden = true; canvas.focus({ preventScroll: true }); };
function interact() {
  if (talking || P.dead || !target) return false;
  if (target.kind === 'npc') talk(target.o);
  else { const b = target.o; b.turn(); sound.play('wheel'); cam.shake = .2; if (!save.gates.includes(b.id)) { save.gates.push(b.id); persist(); } drawQuest(); if (save.gates.length === 3 && save.step === 3) { advance(4); world.door.open = true; toast(L('北方傳來鐵閘升起的聲音，沼水退下去了', 'Iron grinds in the north. The water is falling')); } else toast(L(`${b.name.zh}轉開了，水往外流`, `The ${b.name.en} is open. Water drains away`)); }
  return true;
}
function findTarget() {
  target = null; let best = 3.4;
  for (const n of npcs) { const d = n.pos.distanceTo(P.pos); if (d < best) { best = d; target = { kind: 'npc', o: n, text: L('和 ', 'Talk to ') + tr(n.name) + L(' 交談', '') }; } }
  for (const b of world.gates) { const d = Math.hypot(b.x - P.pos.x, b.z - P.pos.z); if (d < best + .6 && !b.open && save.step === 3) { best = d; target = { kind: 'gate', o: b, text: L('轉開', 'Open the ') + tr(b.name) }; } }
  const on = !!target && !talking; $('prompt').hidden = !on || touch; if (on) $('prompt').textContent = `[E] ${target.text}`;
}

// ── 玩家動作 ──
const face = (x, z) => { P.yaw = Math.atan2(x - P.pos.x, z - P.pos.z); };
const foes = () => [...mobs.filter(m => !m.dead).map(m => ({ x: m.pos.x, z: m.pos.z, y: m.pos.y + 1.4, r: m.def.r, hit: m.hit, m })), ...(boss.active && !boss.under && !boss.dead ? [{ x: boss.pos.x, z: boss.pos.z, y: 3, r: 3.1, hit: boss.hit, m: boss }] : [])];
function autoAim() { const c = foes().filter(f => !lock || f.m === lock).map(f => ({ f, d: Math.hypot(f.x - P.pos.x, f.z - P.pos.z) - f.r })).sort((a, b) => a.d - b.d)[0]; if (c && c.d < 5.5) face(c.f.x, c.f.z); }
function canAct() { return running && !paused && !talking && !P.dead && P.act <= 0; }
function attack(heavy) {
  if (!canAct()) return false; if (isSafe(P.pos.x, P.pos.z)) { toast(L('圈內不能傷人', 'You are inside the safe zone')); return false; } if (P.swim) { toast(L('水深過頭，揮不開劍。先爬上倒木或泥島', 'Too deep to swing. Climb a log or an islet first')); return false; }
  autoAim(); if (!heavy) P.combo = P.comboT > 0 ? (P.combo + 1) % 3 : 0; const dur = heavy ? .95 : [.42, .42, .55][P.combo]; P.act = dur; P.busy = heavy ? 'skill' : 'slash'; P.comboT = dur + .4; P.combat = 5;
  avatar?.setForm('combat', { animate: false }); avatar?.playAction(heavy ? 'SkillHorizontal' : ['Slash1', 'Slash2', 'Slash3'][P.combo], { duration: dur, fadeIn: .05 });
  sound.play('swing'); const combo = P.combo;
  after(heavy ? .3 : .16, () => { if (P.dead) return; slashArc(heavy); const reach = heavy ? 4 : 3; let any = false; for (const f of foes()) { const dx = f.x - P.pos.x, dz = f.z - P.pos.z, d = Math.hypot(dx, dz), a = Math.abs(((Math.atan2(dx, dz) - P.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI); if (d - f.r > reach || (a > (heavy ? 1.7 : 1.15) && d > f.r)) continue; any = true; const crit = Math.random() < .12, dmg = Math.round((heavy ? 1080 : [380, 400, 520][combo]) * ATK * (.92 + Math.random() * .16) * (crit ? 1.5 : 1)); f.hit(dmg, heavy || crit); } if (any) { sound.play(heavy ? 'heavy' : 'hit'); cam.shake = heavy ? .22 : .08; avatar?.triggerHitstop(heavy ? .11 : .05); freeze(heavy ? .085 : .045); } });
  return true;
}
/** 收招前 0.18 秒內的輸入先記著，一能動就出手 */
let buffered = null;
function press(f, a) { if (f(a)) return true; if (running && !paused && !talking && !P.dead && P.act > 0) buffered = { f, a, t: .18 }; return false; }
function parry() { if (!canAct() || P.swim) return false; P.act = .55; P.busy = 'parry'; P.parry = .34; P.combat = 5; autoAim(); avatar?.setForm('combat', { animate: false }); avatar?.playAction('Parry', { duration: .5, loop: false }); return true; }
function jump() { if (!running || paused || talking || P.dead || P.air > 0 || P.act > 0 || P.dodge > 0 || P.swim) return false; P.vy = 6.4; P.air = .01; return true; }
function dodge() { if (!running || paused || talking || P.dead || P.busy === 'dodge' || (P.act > .2 && P.busy === 'skill')) return false; const m = moveDir(); P.dir.copy(m.lengthSq() ? m : new THREE.Vector3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw))); const back = !m.lengthSq(); if (!back) P.yaw = Math.atan2(P.dir.x, P.dir.z); P.act = .46; P.busy = 'dodge'; P.dodge = .36; P.inv = .32; avatar?.playAction(back ? 'DodgeBackstep' : 'DodgeRoll', { duration: .46, fadeIn: .04 }); puff(P.pos.x, P.pos.y + .1, P.pos.z, 5, .22); return true; }
function crystal() { if (!canAct() || P.crystals < 1 || P.hp >= HP) return false; P.crystals--; P.act = .7; P.busy = 'item'; avatar?.playAction('UseCrystal', { duration: .7 }); after(.45, () => { if (P.dead) return; P.hp = Math.min(HP, P.hp + HP * .5); sound.play('heal'); drawQuest(); }); drawQuest(); return true; }
function antidote() { if (!canAct() || save.salve < 1 || P.bleed <= 0) return false; save.salve--; persist(); P.act = .7; P.busy = 'item'; avatar?.playAction('DrinkPotion', { duration: .7 }); after(.5, () => { P.bleed = 0; sound.play('heal'); }); drawQuest(); return true; }
function toggleLock() { if (lock) { lock = null; return; } const c = foes().map(f => ({ f, d: Math.hypot(f.x - P.pos.x, f.z - P.pos.z) })).sort((a, b) => a.d - b.d)[0]; lock = c && c.d < 34 ? c.f.m : null; }
function after(sec, fn) { fx.push({ t: 0, life: sec, step() {}, end: fn }); }
/** 回傳 'parry' | 'dodge' | 'hit' */
function hurt(dmg, { from, canParry = true, bleed = 0, jumpable = false } = {}) {
  if (P.dead || ended) return 'dodge'; if (P.inv > 0 || (jumpable && P.air > .35)) return 'dodge';
  if (canParry && P.parry > 0) { sound.play('parry'); avatar?.playAction('ParryDeflect', { duration: .35 }); P.act = .1; P.inv = .5; cam.shake = .3; vfx.parry(P.pos.x + Math.sin(P.yaw), P.pos.y + 1.3, P.pos.z + Math.cos(P.yaw)); freeze(.12); damageText(P.pos.x, P.pos.y + 2.2, P.pos.z, L('彈反', 'PARRY'), 'big'); return 'parry'; }
  P.hp -= dmg; P.inv = .55; P.combat = 5; if (bleed) P.bleed = Math.max(P.bleed, bleed); sound.play('hurt'); cam.shake = .35; freeze(.05); vfx.hit(P.pos.x, P.pos.y + 1.2, P.pos.z, { dir: from ? from3(2 * P.pos.x - from.pos.x, 2 * P.pos.z - from.pos.z) : null }); $('hurt').style.opacity = .9; damageText(P.pos.x, P.pos.y + 2, P.pos.z, dmg, 'me'); if (from && P.busy !== 'skill') { P.act = .3; P.busy = 'stagger'; avatar?.playAction('HitStagger', { duration: .4 }); }
  if (P.hp <= 0) die(); return 'hit';
}
function die() { P.hp = 0; P.dead = true; lock = null; stopInput(); avatar?.playAction('LowHpKneel', { loop: true }); showOver(L('你倒下了', 'You have fallen'), L('試玩版會送你回轉移門，任務進度保留，Boss 會重新開始。', 'This demo returns you to the gate. Quest progress is kept; the boss resets.'), L('回到汲脈鎮', 'Return to Veinwell'), respawn); }
function respawn() { P.dead = false; P.air = 0; P.hp = HP; P.bleed = 0; P.swim = false; P.crystals = 3; P.act = 0; P.busy = ''; P.pos.set(SPAWN.x, 0, SPAWN.z); P.yaw = Math.PI; cam.yaw = 0; cam.pitch = .2; avatar?.setForm('relaxed', { animate: false }); avatar?.playAction('Idle', { duration: .1, loop: false }); boss.reset(); drawQuest(); }
function showOver(h, p, b, fn) { $('over-title').textContent = h; $('over-text').textContent = p; $('over-ok').textContent = b; $('over').hidden = false; $('over-ok').onclick = () => { $('over').hidden = true; fn?.(); canvas.focus({ preventScroll: true }); }; setTimeout(() => $('over-ok').focus({ preventScroll: true }), 60); }

// ── 野怪 ──
const MAKE = { croc: createCroc, frog: createFrog, guard: createGuard };
function spawnMob(s) {
  const def = MOB_DEF[s.kind], c = MAKE[s.kind](), e = label(); e.innerHTML = '<span></span><div class="hpb"><i></i></div>'; e.firstChild.textContent = `${tr(def.name)} Lv.${def.lv}`; scene.add(c.group);
  const m = { kind: s.kind, def, c, e, home: s, pos: new THREE.Vector3(s.x, 0, s.z), yaw: Math.random() * 6, hp: def.hp, state: 'idle', t: Math.random() * 3, clock: Math.random() * 9, tell: 0, strike: 0, dead: false, fall: 0, speed: 0, aggro: false, scale: c.group.scale.x, summoned: !!s.summoned, y: 0,
    hit(d, big) { if (m.dead) return; m.hp -= d; m.aggro = true; damageText(m.pos.x, m.pos.y + 1.8, m.pos.z, d, big ? 'big' : ''); { const q = from3(m.pos.x, m.pos.z); vfx.hit(m.pos.x - q.x * m.def.r * .6, m.pos.y + .9, m.pos.z - q.z * m.def.r * .6, { heavy: big, dir: q }); } if (big && m.state === 'tell') { m.state = 'rest'; m.t = .9; } if (m.hp <= 0) kill(m); } };
  mobs.push(m); return m;
}
function kill(m) { m.dead = true; m.t = 0; if (lock === m) lock = null; if (save.step === 1 && NEED[m.kind]) { save[m.kind] = Math.min(NEED[m.kind], save[m.kind] + 1); persist(); drawQuest(); if (save.croc >= NEED.croc && save.frog >= NEED.frog) advance(2); } }
function removeMob(m) { m.c.dispose(); scene.remove(m.c.group); m.e.remove(); mobs.splice(mobs.indexOf(m), 1); }
function updateMob(m, dt) {
  m.clock += dt; m.t -= dt; const { def } = m, dx = P.pos.x - m.pos.x, dz = P.pos.z - m.pos.z, d = Math.hypot(dx, dz), far = d > 70, croc = m.kind === 'croc';
  setDetail(m.c, d > (tier() === 'low' ? 8 : 18) + (m.c.far ? -1.5 : 0));   m.c.group.visible = !far; if (far && !m.dead) { m.e.style.display = 'none'; return; }
  if (m.dead) { m.fall = Math.min(1, m.fall + dt * 2.2); m.c.pose(m.clock, { dead: m.fall, dt }); m.e.style.display = 'none'; if (m.t < -1.6) m.c.group.scale.multiplyScalar(Math.max(0, 1 - dt * 4)); if (m.t < -2.8) { if (m.summoned) { removeMob(m); return; } m.c.group.visible = false; if (m.t < -40 && d > 28) { m.dead = false; m.fall = 0; m.hp = def.hp; m.aggro = false; m.state = 'idle'; m.c.group.scale.setScalar(m.scale); m.pos.set(m.home.x, 0, m.home.z); } } return; }
  const safe = P.dead || isSafe(P.pos.x, P.pos.z) || (!m.summoned && (Math.hypot(m.pos.x - m.home.x, m.pos.z - m.home.z) > 36 || boss.active)); if (safe) m.aggro = false; else if (d < (croc ? (P.swim ? 21 : 12) : 14) || m.summoned) m.aggro = true;
  const h = height(m.pos.x, m.pos.z), swim = h < -.7, sp = swim ? def.swim : def.speed, turn = (a, k) => { m.yaw += (((a - m.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * k); }; let go = 0;
  if (m.state === 'idle') { if (m.aggro) { turn(Math.atan2(dx, dz), 5); if (d > def.range * .85) go = sp; else if (m.t <= 0) { m.state = 'tell'; m.t = def.tell; } } else { const hx = m.home.x + Math.sin(m.clock * .19) * 6 - m.pos.x, hz = m.home.z + Math.cos(m.clock * .15) * 6 - m.pos.z; if (Math.hypot(hx, hz) > 1) { turn(Math.atan2(hx, hz), 1.6); go = sp * .3; } } }
  else if (m.state === 'tell') { m.tell = 1 - Math.max(0, m.t) / def.tell; if (m.tell < .75) turn(Math.atan2(dx, dz), 4.5); if (m.t <= 0) { m.state = 'strike'; m.t = .34; m.did = false; sound.play(croc ? 'snap' : 'swing'); if (swim) vfx.splash(m.pos.x + Math.sin(m.yaw) * 1.2, m.pos.z + Math.cos(m.yaw) * 1.2, .95); } }
  else if (m.state === 'strike') { m.tell = 0; m.strike = Math.sin((1 - Math.max(0, m.t) / .34) * Math.PI); go = def.dash; if (!m.did && d < def.hitR && m.t < .26) { m.did = true; const r = hurt(def.dmg, { from: m, bleed: def.bleed || 0 }); if (r === 'parry') { m.state = 'rest'; m.t = 2; m.hit(300, true); } } if (m.t <= 0 && m.state === 'strike') { m.state = 'rest'; m.t = 1.1 + Math.random() * .8; } }
  else { m.tell *= .85; m.strike *= .8; if (m.t <= 0) { m.state = 'idle'; m.t = .3; } }
  const ox = m.pos.x, oz = m.pos.z; m.pos.x += Math.sin(m.yaw) * go * dt; m.pos.z += Math.cos(m.yaw) * go * dt; world.collide(m.pos, def.r * .7); if (isSafe(m.pos.x, m.pos.z)) { m.pos.x = ox; m.pos.z = oz; } if (d < def.r + .45 && !P.dead) { m.pos.x -= dx / (d || 1) * dt * 3; m.pos.z -= dz / (d || 1) * dt * 3; }
  // 鱷魚沒發現人時只露出眼睛；發動攻擊才整隻浮上來
  const float = croc ? (m.aggro ? -.62 + m.tell * .35 + m.strike * .5 : -.98) : -.95; m.y += (Math.max(h, float) - m.y) * Math.min(1, dt * 6); m.pos.y = m.y; m.speed += (go / sp - m.speed) * Math.min(1, dt * 6);
  m.c.group.position.copy(m.pos); m.c.group.rotation.y = m.yaw; m.c.pose(m.clock, { tell: m.tell, strike: m.strike, speed: Math.min(1.3, m.speed), swim: swim ? 1 : 0, dt }); m.e.lastChild.firstChild.style.width = m.hp / def.hp * 100 + '%'; if (croc && swim && !m.aggro) m.e.style.display = 'none'; else place(m.e, m.pos.x, m.pos.y + m.c.height + .4, m.pos.z, 28);
}

// ── 守層 Boss：鱷魚王琦利克 ──
const boss = (() => {
  const c = createQilike(); scene.add(c.group); const s = c.state, home = new THREE.Vector3(ARENA.x, 0, ARENA.z - 10);
  const b = { c, pos: home.clone(), yaw: 0, hp: BOSS.hp, active: false, dead: false, under: false, sink: 0, mode: 'sleep', t: 0, dur: 1, phase: 1, fall: 0, last: '', aim: new THREE.Vector3(), mark: null, combo: 0, spd: 0, queue: null };
  const setMode = (m, t = 0) => { b.mode = m; b.t = b.dur = t; };
  b.hit = (d, big) => { if (b.dead || !b.active) return; d = Math.round(d * (b.mode === 'stun' ? 1.8 : 1)); b.hp = Math.max(0, b.hp - d); const a = Math.atan2(P.pos.x - b.pos.x, P.pos.z - b.pos.z); damageText(b.pos.x + Math.sin(a) * 2.2, 2.6, b.pos.z + Math.cos(a) * 2.2, d, big || b.mode === 'stun' ? 'big' : ''); vfx.hit(b.pos.x + Math.sin(a) * 2, 1.4, b.pos.z + Math.cos(a) * 2, { heavy: big, dir: { x: -Math.sin(a), y: .15, z: -Math.cos(a) } }); bars(); const f = b.hp / BOSS.hp, p = f <= .25 ? 3 : f <= .6 ? 2 : 1; if (p > b.phase) { b.phase = p; bars(); b.queue = 'roar'; toast(p === 2 ? L('琦利克沉入水中，侍衛從兩側圍了上來', 'Qilike slips under. His guards close in') : L('雨聲蓋過一切，連水面都安靜了', 'Rain swallows everything. Even the water is still')); } if (b.hp <= 0) win(); };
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
    b.spd += (go / 5 - b.spd) * Math.min(1, dt * 6); c.group.position.set(b.pos.x, height(b.pos.x, b.pos.z) - b.sink * 4.4, b.pos.z); c.group.rotation.y = b.yaw; c.pose(t, { dt, dead: b.fall, speed: Math.min(1.8, b.spd), coil: s.coil, tail: s.tail, bite: s.bite, stun: s.stun, side: s.side });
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
  if (e.code === 'Escape') { if ($('menu').open) return; e.preventDefault(); openMenu(); return; }
  if (paused || talking) return; if (e.target.closest?.('button') && ['Space', 'Enter', 'Tab'].includes(e.code)) return;
  if (DIR[e.code]) { input[DIR[e.code]] = 1; e.preventDefault(); return; }
  if (e.code === 'ShiftLeft') { P.sprint = true; return; } if (e.repeat) return;
  const f = { Space: dodge, KeyE: interact, KeyF: crystal, KeyG: antidote, KeyC: jump, Tab: toggleLock }[e.code]; if (f) { e.preventDefault(); press(f); }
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

// ── 選單 ──
$('menu-btn').textContent = L('選單', 'Menu'); $('menu-btn').onclick = () => openMenu();
function applyHour() { if (prefs.hour === 'live') clock.sync(); else clock.setHours(+prefs.hour); }
function openMenu() {
  if ($('menu').open) return; paused = true; stopInput(); const m = $('menu'), opt = (v, l, c) => `<option value="${v}" ${String(c) === v ? 'selected' : ''}>${l}</option>`;
  m.innerHTML = `<h2>${L('選單', 'Menu')}</h2>
<label>${L('畫質', 'Quality')}<select data-k="quality">${opt('auto', L('自動', 'Auto'), prefs.quality)}${opt('high', L('精細', 'High'), prefs.quality)}${opt('medium', L('均衡', 'Balanced'), prefs.quality)}${opt('low', L('流暢', 'Fast'), prefs.quality)}</select></label>
<label>${L('音量', 'Volume')}<input data-k="volume" type="range" min="0" max="1" step=".05" value="${prefs.volume}"></label>
<label>${L('塔鐘', 'Tower clock')}<select data-k="hour">${opt('live', L('與現實同步', 'Real time (JST)'), prefs.hour)}${opt('9.5', L('上午', 'Morning'), prefs.hour)}${opt('12.5', L('正午', 'Noon'), prefs.hour)}${opt('16', L('傍晚', 'Dusk'), prefs.hour)}${opt('21', L('夜晚', 'Night'), prefs.hour)}</select></label>
<label>${L('減少閃爍與鏡頭震動', 'Reduce flicker and camera shake')}<input data-k="reduce" type="checkbox" ${prefs.reduce ? 'checked' : ''}></label>
<dl>${(touch ? [[L('左側拖曳', 'Left side'), L('移動', 'Move')], [L('右側拖曳', 'Right side'), L('視角', 'Look')], [L('輪盤', 'Wheel'), L('上：回復結晶，右：止血膏', 'Up: crystal, right: salve')]] : [['WASD／Shift', L('移動／疾跑', 'Move / sprint')], [L('滑鼠拖曳／滾輪', 'Drag / wheel'), L('視角／遠近', 'Look / zoom')], [L('左鍵', 'Left click'), L('斬擊，按住 0.4 秒放開是劍技', 'Slash. Hold 0.4 s and release for a sword skill')], [L('右鍵', 'Right click'), L('彈反', 'Parry')], ['Space／C', L('閃避／跳躍', 'Dodge / jump')], ['Tab', L('鎖定', 'Lock on')], ['E／F／G', L('互動／回復結晶／止血膏', 'Interact / crystal / salve')]]).map(r => `<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('')}</dl>
<div class="row"><button data-a="close" type="button">${L('繼續遊玩', 'Resume')}</button><button data-a="gate" type="button">${L('回轉移門', 'Return to gate')}</button><button data-a="reset" type="button">${L('重來本層', 'Restart floor')}</button><a href="./boss.html${LANG === 'en' ? '?lang=en' : ''}">${L('換殼隱者（初稿）', 'Strike Hermit (first draft)')}</a><a href="../../">${L('觀測塔首頁', 'Tower home')}</a></div>`;
  m.showModal();
}
$('menu').addEventListener('input', e => { const k = e.target.dataset.k; if (!k) return; prefs[k] = k === 'reduce' ? e.target.checked : k === 'volume' ? +e.target.value : e.target.value; write(PREF, prefs); if (k === 'quality') applyQuality(); if (k === 'volume') sound.setVolume(prefs.volume); if (k === 'hour') applyHour(); if (k === 'reduce') sky?.setReduceFlicker(prefs.reduce ? true : 'auto'); });
$('menu').addEventListener('click', e => { const a = e.target.dataset.a; if (!a) return; if (a === 'gate') respawn(); if (a === 'reset') { if (e.target.dataset.sure !== '1') { e.target.dataset.sure = '1'; e.target.textContent = L('再按一次，清除本層任務', 'Press again to clear this floor'); return; } Object.assign(save, { step: 0, croc: 0, frog: 0, gates: [], salve: 0, cleared: false }); run.restart(); persist(); world.gates.forEach(b => b.reset()); world.door.open = false; respawn(); } $('menu').close(); });
$('menu').addEventListener('close', () => { paused = false; canvas.focus({ preventScroll: true }); });

// ── 小地圖 ──
const mapBase = (() => { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), d = g.createImageData(512, 512), k = 560 / 512; for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) { const X = x * k - 280, Z = y * k - 280, f = floorAt(X, Z), h = height(X, Z), i = (y * 512 + x) * 4, q = f > h + .15 ? [196, 164, 112] : h > .05 ? [122, 148, 82] : h > -1.2 ? [92, 128, 104] : [44, 84, 84]; d.data[i] = q[0]; d.data[i + 1] = q[1]; d.data[i + 2] = q[2]; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); g.strokeStyle = '#e8dcb0'; g.lineWidth = 3; g.beginPath(); g.arc((ARENA.x + 280) / k, (ARENA.z + 280) / k, ARENA.r / k, 0, 7); g.stroke(); return c; })();
let mapT = 0;
function drawMap(dt) { if ((mapT -= dt) > 0) return; mapT = .1; const c = $('map'), g = c.getContext('2d'), W = c.width, k = 512 / 560, z = 2.3; g.save(); g.clearRect(0, 0, W, W); g.fillStyle = '#2c5454'; g.fillRect(0, 0, W, W); g.translate(W / 2, W / 2); g.scale(z, z); g.drawImage(mapBase, -(P.pos.x + 280) * k, -(P.pos.z + 280) * k); const dot = (x, y, col, r, clampR) => { let dx = (x - P.pos.x) * k, dy = (y - P.pos.z) * k; const d = Math.hypot(dx, dy), m = W / 2 / z - 5; if (d > m) { if (!clampR) return; dx *= m / d; dy *= m / d; } g.fillStyle = col; g.beginPath(); g.arc(dx, dy, r, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = .8; g.stroke(); };
  for (const m of mobs) if (!m.dead) dot(m.pos.x, m.pos.z, '#c0301c', 2); for (const n of npcs) dot(n.pos.x, n.pos.z, '#2f7a55', 2.2); const q = goals[save.step]?.(); if (q) dot(q.x, q.z, '#ffce3a', 3.6, true); g.rotate(-P.yaw + Math.PI); g.fillStyle = '#1d5f9c'; g.beginPath(); g.moveTo(0, -5.5); g.lineTo(3.8, 4.5); g.lineTo(-3.8, 4.5); g.fill(); g.restore(); }

// ── 主迴圈 ──
const v = new THREE.Vector3(), look3 = new THREE.Vector3(); let bannerT = 0, night = 0;
function updatePlayer(dt) {
  for (const k of ['act', 'inv', 'parry', 'comboT', 'combat', 'dodge']) P[k] = Math.max(0, P[k] - dt); if (P.act <= 0) P.busy = ''; if (buffered && (buffered.t -= dt) < 0) buffered = null; if (buffered && P.act <= 0) { const q = buffered; buffered = null; q.f(q.a); }
  const f0 = floorAt(P.pos.x, P.pos.z); P.swim = f0 < DEEP && P.air <= 0; P.wade = clamp(-f0 / 1.2, 0, 1);
  const m = P.dead || talking ? v.set(0, 0, 0) : moveDir(), moving = m.lengthSq() > 0, slow = P.swim ? .52 : 1 - P.wade * .42, sp = (P.dodge > 0 ? 11 : P.act > 0 ? (P.busy === 'slash' ? 1.6 : 0) : moving ? (P.sprint ? 9.4 : 5.2) : 0) * slow;
  if (P.dodge > 0) P.pos.addScaledVector(P.dir, sp * dt); else if (moving && sp) { const a = Math.atan2(m.x, m.z); if (P.act <= 0) P.yaw += (((a - P.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 13); P.pos.addScaledVector(m, sp * dt); }
  world.collide(P.pos, .42); const f1 = Math.max(floorAt(P.pos.x, P.pos.z), -1.28 + Math.sin(T * 2) * .05); if (f1 < P.base - 1.1 && f1 < 0 && P.air <= 0) { sound.play('splash'); puff(P.pos.x, 0, P.pos.z, 12, .4); } P.base += (f1 - P.base) * Math.min(1, dt * (f1 > P.base ? 13 : 16)); P.pos.y = P.base;
  if (P.wade > .1 && moving && (P.wet -= dt) < 0) { P.wet = P.swim ? .4 : P.sprint ? .2 : .3; vfx.wake(P.pos.x, P.pos.z, .35 + P.wade * .35 + (P.sprint ? .15 : 0)); }
  if (P.air > 0) { P.vy -= 17 * dt; P.air = Math.max(0, P.air + P.vy * dt); P.pos.y += P.air; }
  P.speed += ((P.dodge > 0 || P.act > 0 ? 0 : sp) - P.speed) * Math.min(1, dt * 11); P.phase += P.speed * dt * 1.55;
  if (P.bleed > 0) { P.bleed -= dt; P.hp -= dt * HP * .012; if (P.hp <= 0 && !P.dead) die(); } else if (P.combat <= 0 && !P.dead) P.hp = Math.min(HP, P.hp + HP * dt * (isSafe(P.pos.x, P.pos.z) ? .12 : .025));
  if (avatar) { avatar.group.position.copy(P.pos); avatar.group.rotation.y = P.yaw; if (P.combat <= 0 && P.act <= 0 && avatar.getState().form === 'combat' && !P.dead) avatar.setForm('relaxed'); if (P.swim && P.act <= 0 && !P.dead) { if ((P.stroke = (P.stroke || 0) - dt) <= 0) { P.stroke = .9; avatar.playAction('Wade', { duration: .9, fadeIn: .15 }); } } avatar.update(dt, { speed: P.speed, walkPhase: P.phase, grounded: P.air <= 0, time: T }); }
}
function updateCamera(dt) {
  if (lock && (lock.dead || (lock === boss && !boss.active))) lock = null;
  if (lock && !lock.under && !drag) { const a = Math.atan2(P.pos.x - lock.pos.x, P.pos.z - lock.pos.z); cam.yaw += (((a - cam.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 3.2); }
  const big = lock === boss ? 2.6 : 0, d = cam.dist + big, tx = P.pos.x, ty = P.pos.y + 1.55 + big * .35, tz = P.pos.z; let k = 1;
  for (; k > .25; k -= .12) { const x = tx + Math.sin(cam.yaw) * Math.cos(cam.pitch) * d * k, z = tz + Math.cos(cam.yaw) * Math.cos(cam.pitch) * d * k, y = ty + Math.sin(cam.pitch) * d * k; if (!world.solids.some(s => (s.r ? s.r > 1.35 && Math.hypot(x - s.x, z - s.z) < s.r + .3 : Math.abs(x - s.x) < s.hx + .25 && Math.abs(z - s.z) < s.hz + .25) && y < 9)) break; }
  v.set(tx + Math.sin(cam.yaw) * Math.cos(cam.pitch) * d * k, ty + Math.sin(cam.pitch) * d * k, tz + Math.cos(cam.yaw) * Math.cos(cam.pitch) * d * k); v.y = Math.max(v.y, floorAt(v.x, v.z) + .45, .4);
  camera.position.lerp(v, 1 - Math.exp(-dt * 14)); look3.lerp(v.set(tx, ty, tz), 1 - Math.exp(-dt * 18)); cam.shake = Math.max(0, cam.shake - dt * 1.6); const s = prefs.reduce ? 0 : cam.shake * .16; camera.lookAt(look3.x + (Math.random() - .5) * s, look3.y + (Math.random() - .5) * s, look3.z);
}
// 陰晴輪替；危險度＝越往北、鱷魚越近就越高，鳥叫隨之停止（層主構想）
let danger = 0, warned = false;
function updateMood(dt) {
  const cyc = Math.sin(T * .052) * .6 + Math.sin(T * .021 + 1) * .4; world.gloom.target = boss.active && !boss.dead ? [.35, .6, 1][boss.phase - 1] : save.cleared ? .05 : clamp(cyc * 1.5 + .1 + clamp((-40 - P.pos.z) / 200, 0, .4), 0, 1);
  let near = 0; if (!isSafe(P.pos.x, P.pos.z)) for (const m of mobs) if (!m.dead) near = Math.max(near, 1 - (m.pos.distanceTo(P.pos) - 6) / 22);
  const want = boss.active && !boss.dead ? 1 : isSafe(P.pos.x, P.pos.z) || save.cleared ? clamp(near * .5, 0, 1) : clamp(Math.max(near, (30 - P.pos.z) / 190), 0, 1); danger += (want - danger) * Math.min(1, dt * 1.4);
  if (danger > .74 && !warned && !boss.active) { warned = true; toast(L('鳥叫停了', 'The birds have gone quiet')); } if (danger < .4) warned = false;
}
function step(dt) {
  T += dt; updateMood(dt); updatePlayer(dt); for (const m of mobs) updateMob(m, dt); boss.update(dt, T);
  for (const n of npcs) { const f = talking === n ? n.turn : n.face; n.g.rotation.y += (((f - n.g.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 5); n.pose(T, talking === n ? 1 : 0); }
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
function hudFrame(dt) {
  for (const n of npcs) place(n.e, n.pos.x, n.pos.y + (n.short ? 1.95 : 2.25), n.pos.z, 26);
  $('hp').style.width = P.hp / HP * 100 + '%'; $('hp').style.background = P.hp / HP < .25 ? '#c8321e' : P.hp / HP < .5 ? '#d9a21e' : ''; $('hpn').textContent = `${Math.ceil(P.hp)} / ${HP}`; $('poison').hidden = P.bleed <= 0; $('poison').textContent = L(`流血 ${Math.ceil(P.bleed)}`, `Bleeding ${Math.ceil(P.bleed)}`);
  const h = $('hurt'); h.style.opacity = Math.max(0, (+h.style.opacity || 0) - dt * 2.2);
  const z = ZONES.find(q => q.test(P.pos.x, P.pos.z)); if (z !== zone) { zone = z; $('zone').children[0].textContent = tr(z.name); $('zone').children[1].textContent = tr(z.sub); $('zone').classList.add('on'); bannerT = 2.6; } if (bannerT > 0 && (bannerT -= dt) <= 0) $('zone').classList.remove('on');
  sound.setMood(boss.active && !boss.dead ? 'boss' : isSafe(P.pos.x, P.pos.z) ? 'town' : zone.id === 'deep' || zone.id === 'arena' ? 'deep' : 'marsh');
  if (hud) { hud.setHp(Math.ceil(P.hp), HP); v.copy(P.pos).y += 1.4; v.project(camera); hud.setAnchor((v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight); const id = target && !talking ? target.o.id : null; if (id !== hud._f016) { if (hud._f016) hud.unregisterInteract?.(hud._f016); if (id) hud.registerInteract({ id, label: [target.text, target.text], icon: target.kind === 'npc' ? 'read' : 'hand' }); hud._f016 = id; } }
  drawMap(dt);
}
const FOG = new THREE.Color(0x9fb79c); let last = 0;
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000 || 0, dt = Math.min(.05, raw); last = now; if (running && !paused) watchSpeed(raw);
  if (running && !paused) { if (stopT > 0) { stopT -= dt; step(dt * .06); } else step(dt); vfx.update(stopT > 0 ? dt * .35 : dt, camera.position); ambience(dt); } else if (!running) { T += dt; updateCamera(dt); avatar?.update(dt, { speed: 0 }); npcs.forEach(n => n.pose(T, 0)); }
  if (sky) { sky.update(clock.tick(dt), dt); sky.applyLighting({ sun, hemi, fog: scene.fog, scene, distance: 120, target: P.pos }); night = clamp((1.1 - sun.intensity) / 1.1, 0, 1); scene.environmentIntensity = 1.5 + night * .8; hemi.intensity *= 1.75; const low = 1 - THREE.MathUtils.smoothstep((sun.position.y - P.pos.y) / 120, .12, .55), dim = Math.max(night, low * .8); moon.intensity = dim * 4.2; hemi.intensity += dim * .8; hemi.intensity += night * 1.25; scene.environmentIntensity += night * .7; const g = world.gloom.v; sun.intensity *= 1.15 - g * .85; hemi.intensity *= 1 - g * .3; scene.environmentIntensity *= 1 - g * .35; }
  sun.target.position.copy(P.pos); sun.target.updateMatrixWorld();
  if (scene.fog?.density !== undefined) scene.fog.density = Math.max(scene.fog.density, .0052) + world.gloom.v * .007; scene.fog.color?.lerp(FOG, .45 * (1 - night));
  world.update(paused ? 0 : dt, T, camera.position, night, P.pos); sound.update(T, dt, { danger, gloom: world.gloom.v, night }); if (running) hudFrame(dt);
  vfx.light(sun, hemi, moon.intensity, scene.fog); if (tier() === 'low') renderer.render(scene, camera); else post.render(scene, camera, vfx.waves);
}

// ── 啟動 ──
async function boot() {
  $('load-text').textContent = L('水面下有東西，走倒木', 'Something moves below. Keep to the logs'); if (LANG === 'en') $('loading').querySelector('h1').textContent = 'The Drowned Wetwood';
  for (const d of NPCS) { const n = createTownsfolk(d), pos = new THREE.Vector3(d.x, floorAt(d.x, d.z), d.z), e = label(); e.textContent = `${tr(d.name)}・${tr(d.role)}`; n.group.position.copy(pos); n.group.rotation.y = d.face; scene.add(n.group); npcs.push({ ...d, g: n.group, pose: n.pose, pos, e }); world.solids.push({ x: d.x, z: d.z, r: .45 }); }
  MOBS.forEach(spawnMob); for (const id of save.gates) world.gates.find(b => b.id === id)?.turn(); world.gates.forEach(b => { b.spin = 0; }); world.door.open = save.step >= 4;
  applyQuality(); applyHour(); sound.setVolume(prefs.volume); drawQuest();
  const data = loadSkyData(); sky = new AincradSky({ renderer, scene, camera, preset: await loadPreset(new URL('./sky.json', import.meta.url).href), quality: TIERS[tier()][2], reduceFlicker: prefs.reduce ? true : 'auto' }); data.catch?.(() => {});
  try { avatar = await loadKiritoAvatar({ form: 'relaxed', weaponPreset: 'elucidator' }); } catch (e) { console.warn('[floor-016] 共用主角載入失敗，改用替身', e); }
  if (!avatar) { const f = createTownsfolk({ coat: 0x1d2430, hat: 0x8a7a4a, scarf: 0x2f4a5c }); avatar = { group: f.group, update: (dt, o) => f.pose(T + (o.walkPhase || 0), 0), playAction() {}, setForm() {}, triggerHitstop() {}, getState: () => ({ form: '' }) }; }
  avatar.group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } }); scene.add(avatar.group);
  P.base = P.pos.y = floorAt(P.pos.x, P.pos.z); avatar.group.position.copy(P.pos); avatar.group.rotation.y = P.yaw; camera.position.set(P.pos.x, P.pos.y + 3, P.pos.z + 7); look3.copy(P.pos).y += 1.5; last = performance.now(); requestAnimationFrame(frame);
  if (!(DEV && Q.get('skip') === '1')) { const login = launchLinkStartLogin({ floorNumber: 16, floorTitle: L('濕木雨林與鱷魚王', 'The Drowned Wetwood'), allowCustomId: true, muted: true }); $('loading').style.opacity = 0; setTimeout(() => $('loading').remove(), 800); playerId = (await login).playerId || playerId; } else $('loading').remove();
  $('pid').textContent = playerId; $('plv').textContent = 'Lv.32'; $('hud').hidden = false; mountTouch(); running = true; paused = false; canvas.focus({ preventScroll: true }); sound.start(); addEventListener('pointerdown', () => sound.start(), { once: true }); askUnreadable().then(() => recordClear(false));
  if (DEV) window.__f016 = { HP,  vfx, post, freeze, ambience, camera, P, cam, save, mobs, boss, world, prefs, clock, renderer, scene, sun, npcs, step, attack, parry, dodge, jump, interact, advance, drawQuest, get lock() { return lock; }, set lock(x) { lock = x; }, get target() { return target; }, set paused(x) { paused = x; }, get danger() { return danger; }, spawnMob, kill };
}
boot().catch(e => { console.error(e); $('load-text').textContent = L('載入失敗，請重新整理再試一次：', 'Loading failed. Please reload: ') + e.message; });
