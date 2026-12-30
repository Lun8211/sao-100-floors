// 第 85 層劇情：NPC、互動點、對話框（下一句／跳過）、選擇、任務追蹤與目標標記、水流機關房的導板與石脊。
import * as T from '../floor-041/three.module.min.js';
import { blobShadow, glowTexture } from './kit.js';
import { glb } from './glb.js';
import { AGAIN, patient } from './files.js';
import { NODES, heightAt } from './data.js';
import { groundAt, layTreads } from './ground.js';
import { NPCS, FOLK, SPOTS, STEPS, SLUICE, onRidge, placeOf } from './quest.js';
import { gameHour } from './life.js';
import { createInteractTargets } from '../../shared/interact/target.js';

const AWAY = 30; // 公尺
const TURN = 1.1, PULL = 57 * Math.PI / 180; // 導板轉 63 度、拉桿拉下 57 度
export const gearFile = './models/props/sluice-gear.glb';

const $ = (id) => document.getElementById(id);
const node = (id) => NODES.find((n) => n.id === id);

// 第 85 層專屬 NPC 模型（models/npc，手機用 _low）：Idle／Walk／Talk 動作，Smile／Worry／Blink 形態鍵
const npcFile = (def, lowSpec) => `./models/npc/npc_${def.model}${lowSpec ? '_low' : ''}.glb`;
export const npcFiles = (lowSpec) => [...new Set([...Object.values(NPCS), ...FOLK].map((d) => npcFile(d, lowSpec)))];
async function npcFigure(id, def, lowSpec) {
  const real = async (url) => {
    const gl = await glb.once(url);
    const g = gl.scene, mixer = new T.AnimationMixer(g), acts = {}, morphs = [];
    for (const c of gl.animations) acts[c.name] = mixer.clipAction(c);
    g.traverse((o) => { if (o.userData.visible === false) o.visible = false; if (o.isMesh) { o.castShadow = !lowSpec; if (o.morphTargetDictionary) morphs.push(o); } });
    const f = { g, mixer, acts, morphs, pose: null, face: { Smile: 0, Worry: 0, Blink: 0 }, faceWant: { Smile: 0, Worry: 0 }, blinkT: 2 + Math.random() * 3 };
    setPose(f, 'Idle');
    return f;
  };
  const file = npcFile(def, lowSpec);
  try { return await real(file); } catch (e) {
    // 模型沒有下載到：先站一個簡單的人形，照樣能說話；之後再試，好了就換上
    console.warn(`${file} 下載失敗，先用簡單的人形`, e);
    const g = new T.Group();
    for (const [shape, y, color] of [[new T.CapsuleGeometry(0.26, 0.85, 4, 10), 0.72, '#6f7f6a'], [new T.SphereGeometry(0.15, 12, 9), 1.52, '#d9b08c']]) { const b = new T.Mesh(shape, new T.MeshLambertMaterial({ color })); b.position.y = y; b.castShadow = !lowSpec; g.add(b); }
    return { g, mixer: null, acts: {}, morphs: [], face: {}, faceWant: {}, late: new Promise((go) => setTimeout(go, AGAIN)).then(() => patient(file, real)) };
  }
}
export function setPose(f, name) {
  if (!f.mixer || f.pose === name || !f.acts[name]) return;
  const next = f.acts[name].reset().play();
  if (f.pose && f.acts[f.pose]) f.acts[f.pose].crossFadeTo(next, 0.3, false); else next.setEffectiveWeight(1);
  f.pose = name;
}
export function setFace(f, tone) { f.faceWant = { Smile: tone === 'smile' ? 1 : 0, Worry: tone === 'worry' ? 1 : 0 }; }
function animate(f, dt) {
  f.mixer?.update(dt);
  if (!f.morphs?.length) return;
  f.blinkT -= dt; if (f.blinkT < 0) f.blinkT = 2.5 + Math.random() * 3;
  f.face.Blink = f.blinkT < 0.14 ? 1 : 0;
  for (const k of ['Smile', 'Worry']) f.face[k] += (f.faceWant[k] - f.face[k]) * Math.min(1, dt * 6);
  for (const m of f.morphs) for (const [k, v] of Object.entries(f.face)) { const i = m.morphTargetDictionary[k]; if (i !== undefined) m.morphTargetInfluences[i] = v; }
}
// 對話立繪：說話者名稱 → portraits/<id>_<tone>.webp
export const PORTRAIT_IDS = { 禾青: 'heqing', 岑舟: 'cenzhou', 邵衡: 'shaoheng', 漁夫: 'fisher', 商販: 'vendor', 孩子: 'child', 希爾文: 'sylvern' };
// 立繪尚未到檔的角色：portraitFor 不載入（避免 404）。目前全部到檔
export const PORTRAIT_PENDING = new Set();
export function portraitFor(line, first) {
  const id = PORTRAIT_IDS[line[0]]; if (!id || PORTRAIT_PENDING.has(id)) return null;
  return `./portraits/${id}_${lineTone(line, first) || 'none'}.webp`;
}
// 台詞語氣：資料可在台詞第三欄標 'smile'／'worry'；沒有時開場微笑，含困擾字眼時皺眉
export function lineTone(line, first) {
  if (line[2]) return line[2] === 'none' ? null : line[2];
  if (/不對勁|糊|淡|拐|反了|找不到|沖/.test(line[1])) return 'worry';
  return first ? 'smile' : null;
}

export class Story {
  constructor({ scene, quest, hud, collider, state, lowSpec, onTravel, fight, gear }) {
    Object.assign(this, { scene, quest, hud, collider, state, lowSpec, onTravel, fight, gear });
    this.npcs = {}; this.targets = createInteractTargets(); this.open = false; this.lines = []; this.choice = null; this.near = null;
    this.box = $('dialog'); this.who = $('dwho'); this.text = $('dtext'); this.choices = $('dchoices');
    $('dnext').onclick = () => this.next();
    $('dskip').onclick = () => this.skip();
    $('prompt').onclick = () => this.interact();
    this.tracker = $('tracker');
    // 目標標記
    this.marker = new T.Mesh(new T.OctahedronGeometry(0.6), new T.MeshBasicMaterial({ color: '#ffd24a', fog: false }));
    this.marker.scale.set(1, 1.6, 1); scene.add(this.marker);
    this.buildSluice();
    this.paintTracker();
  }
  async loadNpcs() {
    await Promise.all(Object.entries(NPCS).map(async ([id, def]) => {
      const f = await npcFigure(id, def, this.lowSpec);
      f.g.position.set(def.x, groundAt(def.x, def.y), -def.y); f.g.name = `npc_${id}`;
      this.scene.add(f.g); this.npcs[id] = { ...f, def }; this.replace(this.npcs[id]);
      this.collider.addCircle(def.x, def.y, 0.45, 'npc');
    }));
    this.syncShoes();
    this.folk = [];
    await Promise.all(FOLK.map(async (def) => {
      const f = await npcFigure(def.id, def, this.lowSpec);
      f.g.name = `folk_${def.id}`; f.def = def; f.a = 0; f.cols = new Map();
      if (def.path) setPose(f, 'Walk');
      this.settle(f, placeOf(def, this.hour()));
      this.scene.add(f.g); this.folk.push(f); this.replace(f);
    }));
  }
  /** 晚到的模型換掉簡單的人形，位置與方向不變 */
  replace(n) {
    n.late?.then(({ g, mixer, acts, morphs, face, faceWant, blinkT }) => {
      n.g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); n.g.clear(); n.g.add(g);
      Object.assign(n, { mixer, acts, morphs, face, faceWant, blinkT, pose: null, late: null }); setPose(n, n.def.path ? 'Walk' : 'Idle');
      this.syncShoes(); this.onArrive?.(n);
    });
  }
  hour() { return gameHour(this.state.night); }
  // 街坊依早午晚換地方（quest.js 的 places）
  settle(f, to) {
    f.at = to; f.g.position.set(to.x, groundAt(to.x, to.y), -to.y); Object.assign(SPOTS[f.def.id], { x: to.x, y: to.y });
    if (f.def.path) return;
    if (f.def.places && Math.hypot(to.x, to.y) < 26) f.g.rotation.y = Math.atan2(-to.x, to.y) + Math.PI; else f.g.rotation.y = 0; // 在廣場上時面向轉移門
    const key = `${to.x},${to.y}`; for (const c of f.cols.values()) c.off = true;
    if (!f.cols.has(key)) f.cols.set(key, this.collider.addCircle(to.x, to.y, 0.45, 'npc')); f.cols.get(key).off = false;
  }
  // 主角離新舊兩處都有 AWAY 公尺才換，不會在眼前消失或冒出來
  roam(x, y) {
    for (const f of this.folk) {
      const to = placeOf(f.def, this.hour()); if (to.x === f.at.x && to.y === f.at.y) continue;
      if (this.speaker !== f && Math.hypot(x - f.at.x, y - f.at.y) > AWAY && Math.hypot(x - to.x, y - to.y) > AWAY) this.settle(f, to);
    }
  }
  // 「兩隻左腳鞋」完成後（含讀檔）岑舟換回成對的靴子
  syncShoes() {
    const n = this.npcs.cenzhou; if (!n) return;
    const done = this.quest.shoesPaired;
    n.g.traverse((o) => { if (o.name === 'Shoe_R_Light') o.visible = !done; if (o.name === 'Boot_R') o.visible = done; });
  }
  buildSluice() {
    const { c, u, p, halfLen, halfW } = SLUICE, h = heightAt(c.x, c.y);
    const rot = Math.atan2(p.y, p.x);
    const g = new T.Group(); g.position.set(c.x, h, -c.y); g.rotation.y = rot; this.scene.add(g);
    const water = new T.Mesh(new T.BoxGeometry(halfLen * 2, 0.2, halfW * 2), new T.MeshLambertMaterial({ color: '#3fa6c8', transparent: true, opacity: 0.85 }));
    const bed = new T.Mesh(new T.BoxGeometry(halfLen * 2, 0.2, halfW * 2 + 1), new T.MeshLambertMaterial({ color: '#4c5a5e' }));
    bed.position.y = -0.9;
    const ridge = new T.Mesh(new T.BoxGeometry(2.2, 0.5, halfW * 2 + 0.8), new T.MeshLambertMaterial({ color: '#e4e8e6', emissive: '#2c3a40' }));
    const side = new T.Mesh(new T.BoxGeometry(halfLen * 2, 0.15, 1.4), new T.MeshLambertMaterial({ color: '#3fa6c8', transparent: true, opacity: 0.4 }));
    side.position.set(0, 0.2, -halfW - 1.6);
    g.add(bed, water, ridge, side);
    // 導板與拉桿（models/props/sluice-gear.glb）：板繞中軸轉，桿繞橫軸往走過石脊來的人這邊拉下
    const put = (name, s) => { const o = this.gear.getObjectByName(name); o.position.set(s.x, groundAt(s.x, s.y), -s.y); this.scene.add(o); return o; };
    const base = put('guide_plate', SPOTS.plate), lever = put('return_lever', SPOTS.lever), plate = base.getObjectByName('guide_plate_turn'), arm = lever.getObjectByName('return_lever_arm');
    lever.rotation.y = Math.PI / 2;
    for (const [o, r] of [[base, 3], [lever, 2]]) { const b = blobShadow(r); b.position.y = 0.02; o.add(b); }
    // 目標卡 sluice R6：導板、拉桿、石脊三處焦點光暈（導板與拉桿的縮小調淡，不蓋住木板與銅件的紋路）
    { const gt = glowTexture(), mk = (x, y, hy, sc, col, op) => { const sp = new T.Sprite(new T.SpriteMaterial({ map: gt, color: col, transparent: true, opacity: op, depthWrite: false, blending: T.AdditiveBlending })); sp.position.set(x, heightAt(x, y) + hy, -y); sp.scale.setScalar(sc); this.scene.add(sp); };
      mk(SPOTS.plate.x, SPOTS.plate.y, 1, 3.6, '#ffb860', 0.2); mk(SPOTS.lever.x, SPOTS.lever.y, 1.4, 3.2, '#ffc870', 0.25); mk(c.x, c.y, 0.8, 5.5, '#9fe0ff', 0.28); } // R10：縮小石脊光暈，避免蓋住岩台上的希爾文
    this.sl = { water, ridge, plate, arm };
    // 弧形石條與擋石矮，踩得上去；中央石座與手輪（伸出板面 0.3 公尺）、拉桿的石基擋路；桿拉下來以後佔到的地方也擋
    base.updateMatrixWorld(true); layTreads(base.geometry, base.matrixWorld, 0.45, groundAt);
    this.collider.addCircle(SPOTS.plate.x, SPOTS.plate.y, 0.46, 'plate');
    this.platePose = [0, TURN].map((a) => this.collider.addBox(SPOTS.plate.x, SPOTS.plate.y, 1.3, 0.15, a, 'plate'));
    this.collider.addBox(SPOTS.lever.x, SPOTS.lever.y, 0.46, 0.42, 0, 'lever');
    this.armDown = this.collider.addBox(SPOTS.lever.x + 0.7, SPOTS.lever.y, 0.3, 0.37, 0, 'lever');
    // 碰撞：未退水時整條主槽擋路；退水後只留石脊
    const C = this.collider;
    this.blockFull = C.addBox(c.x, c.y, halfLen, halfW, rot, 'channel');
    const off = (halfLen + 1.4) / 2;
    this.blockSides = [-1, 1].map((s) => C.addBox(c.x + p.x * s * (off + 0.2), c.y + p.y * s * (off + 0.2), (halfLen - 1.4) / 2, halfW, rot, 'channel'));
    this.syncSluice(true);
  }
  syncSluice(instant = false) {
    const open = this.quest.ridgeOpen, fixed = this.quest.flag('flag_f085_ridge_open');
    this.blockFull.off = open; for (const b of this.blockSides) b.off = !open;
    this.sl.waterY = open ? -0.7 : 0.15; this.sl.ridgeY = open ? 0.1 : -0.6;
    { const turned = !!(this.quest.s.sluice.plate || fixed); this.sl.plate.rotation.y = turned ? TURN : 0; this.platePose[0].off = turned; this.platePose[1].off = !turned; }
    this.sl.arm.rotation.x = fixed ? PULL : 0; this.armDown.off = !fixed;
    this.onShift?.(); // 導板、拉桿或水槽換了位置，人站在上面就讓開
    if (instant) { this.sl.water.position.y = this.sl.waterY; this.sl.ridge.position.y = this.sl.ridgeY; }
  }
  // ── 對話 ──
  say(lines, choice = null) {
    this.lines = lines.slice(); this.pendingChoice = choice; this.open = true; this.spokeAny = false;
    this.box.classList.add('on'); this.choices.innerHTML = '';
    this.next();
  }
  next() {
    if (!this.open) return;
    if (this.lines.length) {
      const line = this.lines.shift(), [who, txt] = line;
      const pic = portraitFor(line, !this.spokeAny); this.spokeAny = true; const pe = $('dportrait');
      pe.classList.toggle('on', !!pic); if (pic) { pe.onerror = () => pe.classList.remove('on'); pe.src = pic; }
      if (this.speaker && who === this.speaker.def.name) { const tone = lineTone(line, !this.spoke); if (tone || this.spoke) setFace(this.speaker, tone); this.spoke = true; }
      this.who.textContent = who; this.text.textContent = txt;
      $('dnext').style.display = ''; $('dskip').style.display = '';
      return;
    }
    if (this.pendingChoice) return this.showChoice(this.pendingChoice);
    this.close();
  }
  // 跳過：只略過台詞，顯示一行目標；選擇與調查不代做
  skip() {
    if (!this.open) return;
    this.lines = [];
    if (this.pendingChoice) return this.showChoice(this.pendingChoice);
    this.close();
    const s = this.quest.step; if (s.id !== 'done') this.hud.flash(`目標：${s.goal}${s.where ? `（${s.where}）` : ''}`);
  }
  showChoice(ch) {
    this.pendingChoice = null; this.choice = ch;
    this.who.textContent = '選擇'; this.text.textContent = ch.id === 'lights' ? '在巡路圖上，第四盞燈該怎麼走？' : ch.id === 'follow' ? '要沿哪一條槽逆流而上？' : ch.id === 'inn' ? '要在旅店住一晚嗎？' : ch.id === 'sylvern' ? '要怎麼回應牠？' : ch.id === 'plate' ? '導板要轉向哪條槽？' : '方向印要壓在哪裡？';
    $('dnext').style.display = 'none'; $('dskip').style.display = 'none';
    this.choices.innerHTML = '';
    ch.options.forEach((o, i) => {
      const b = document.createElement('button'); b.textContent = `${i + 1}. ${o}`; b.dataset.choice = i;
      b.onclick = () => this.pick(i); this.choices.appendChild(b);
    });
  }
  pick(i) {
    const ch = this.choice; this.choice = null; this.choices.innerHTML = '';
    const r = this.quest.choose(ch.id, i);
    this.onEffects?.(r);
    this.sfx?.play(r.pickup ? 'pickup' : 'click'); this.syncShoes();
    this.syncSluice();
    this.paintTracker();
    if (r.sylvern) this.onSylvern?.(r.sylvern);
    this.say(r.lines, r.retry ? ch : null);
  }
  close() { this.open = false; this.box.classList.remove('on'); this.paintTracker(); const a = this.afterClose; this.afterClose = null; a?.(); }
  interact() {
    if (this.open) return this.next();
    const id = this.near; if (!id) return false;
    const r = this.quest.interact(id);
    this.onEffects?.(r);
    this.afterClose = id === 'vendor' ? () => this.onShop?.() : r.lines.some((l) => l[1].startsWith('接取支線')) ? () => this.hud.flash('支線的地點標在地圖上，是藍色菱形') : null;
    const sp = this.npcs[id] || this.folk.find((f) => f.def.id === id);
    this.spoke = false;
    if (sp) { this.speaker = sp; setPose(sp, 'Talk'); setFace(sp, lineTone(r.lines[0] || ['', ''], true)); }
    this.sfx?.play(r.pickup ? 'pickup' : 'click'); this.syncShoes();
    this.syncSluice(); this.paintTracker();
    if (r.sylvern) this.onSylvern?.(r.sylvern);
    this.say(r.lines, r.choice);
    if (r.travel) setTimeout(() => this.onTravel(r.travel), 50);
    return true;
  }
  paintTracker() {
    const s = this.quest.step;
    this.tracker.innerHTML = `<b>第${'一二三四五'[s.ch - 1]}章　第四盞燈往哪走</b><span>${s.goal}</span><small>${s.where}</small>`;
  }
  // 目標位置（標記用）
  target() {
    const s = this.quest.step, q = this.quest.s;
    let id = s.spot;
    if (s.id === 'lights') id = !q.seen.cenzhou ? 'cenzhou' : ['flowers', 'stone', 'slope'].find((k) => !q.lights[k]) || 'cenzhou';
    if (s.id === 'flow') id = !q.seen.shaoheng ? 'shaoheng' : !q.studs.L ? 'studL' : !q.studs.R ? 'studR' : 'inlet';
    if (s.id === 'ridge') id = !q.sluice.spied ? 'spyLever' : !q.sluice.plate ? 'plate' : 'lever';
    if (s.id === 'done') id = this.quest.flag('flag_f085_trihead_defeated') ? 'exit' : null;
    if (id) return SPOTS[id];
    if (s.node) return node(s.node);
    return null;
  }
  update(dt, t) {
    const { x, y } = this.state;
    for (const n of Object.values(this.npcs)) {
      const d = Math.hypot(x - n.def.x, y - n.def.y);
      n.g.visible = d < (this.lowSpec ? 50 : 140);
      if (!n.g.visible) continue;
      animate(n, dt);
      if (d < 8) n.g.rotation.y = Math.atan2(x - n.def.x, -(y - n.def.y)) + Math.PI;
    }
    this.roam(x, y);
    for (const f of this.folk) {
      const p = f.def.path && { ...f.def.path, r: f.at.r }, fx = p ? f.at.x + Math.cos(f.a) * p.r : f.at.x, fy = p ? f.at.y + Math.sin(f.a) * p.r : f.at.y;
      f.g.visible = Math.hypot(x - fx, y - fy) < (this.lowSpec ? 50 : 140);
      if (!f.g.visible) continue;
      if (p && !(this.open && this.speaker === f) && this.near !== f.def.id) { // 走到旁邊就停下來等人說話
        setPose(f, 'Walk'); f.a += (p.speed / p.r) * dt * 3; f.g.position.set(fx, groundAt(fx, fy), -fy); f.g.rotation.y = Math.atan2(-Math.sin(f.a), -Math.cos(f.a)); }
      else if (p && !this.open) { setPose(f, 'Idle'); f.g.rotation.y = Math.atan2(x - fx, -(y - fy)) + Math.PI; }
      if (p) { SPOTS[f.def.id].x = fx; SPOTS[f.def.id].y = fy; }
      if (this.speaker === f) f.g.rotation.y = Math.atan2(x - fx, -(y - fy)) + Math.PI;
      animate(f, dt);
    }
    if (this.speaker && !this.open) { setPose(this.speaker, this.speaker.def.path ? 'Walk' : 'Idle'); setFace(this.speaker, null); this.speaker = null; }
    // 最近的可用互動點
    // （共用 interact：另一個要近半公尺以上才換，站在兩個之間時提示不會來回跳）
    const best = this.targets.update(this.quest.available().map((id) => { const s = SPOTS[id]; return { id, distance: Math.hypot(x - s.x, y - s.y), range: s.r, prompt: s.label }; }))?.id ?? null;
    if (best !== this.near) {
      this.near = best;
      const p = $('prompt');
      p.classList.toggle('on', !!best);
      if (best) p.textContent = `E　${SPOTS[best].label}`;
    }
    const tg = this.target();
    this.marker.visible = !!tg;
    if (tg) { this.marker.position.set(tg.x, groundAt(tg.x, tg.y) + 4 + Math.sin(t * 2) * 0.3, -tg.y); this.marker.rotation.y = t; }
    // 抵達節點
    const { node: nd, dist } = nearest(x, y);
    if (dist < 40 && this.quest.reachNode(nd.id)) { this.paintTracker(); this.hud.flash('抵達幻燈湖畔：找湖畔西岸的岑舟'); }
    // 固定前離開機關房（往入口方向）→ 導板復位
    const du = (x - SLUICE.c.x) * SLUICE.u.x + (y - SLUICE.c.y) * SLUICE.u.y;
    if (du < -32 && this.quest.leaveSluice(x, y)) { this.syncSluice(); this.paintTracker(); this.hud.flash('離開刻紋石室，導板復位。可從入口重做'); }
    // 水位與石脊緩動
    const sl = this.sl;
    sl.water.position.y += (sl.waterY - sl.water.position.y) * Math.min(1, dt * 1.5);
    sl.ridge.position.y += (sl.ridgeY - sl.ridge.position.y) * Math.min(1, dt * 1.5);
  }
}

function nearest(x, y) {
  let best = NODES[0], bd = Infinity;
  for (const n of NODES) { const d = Math.hypot(x - n.x, y - n.y); if (d < bd) { bd = d; best = n; } }
  return { node: best, dist: bd };
}
export { onRidge, STEPS };
