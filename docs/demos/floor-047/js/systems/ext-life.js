/**
 * 第 47 層 — 延伸生活系統（2026-12-31，Jimmy 選 5/8/9/12）
 * 8 每日事件/特價牌/巡邏商隊、9 採集等級/釣魚/烹飪/使魔花丸、
 * 12 親密度支線交付、親密度每日上限（閒聊+3/送花+5/交易不加，Jimmy 定）。
 * 換日 Asia/Taipei 00:00；已完成未領跨日保留，領取算當日完成、隔天才刷新。
 * 存檔 localStorage sao_f47_ext_v1。交易/素材/親密度走 kernel.trade 既有狀態。
 */
import { ITEMS, priceFor } from '../config/trade-config.js';
import { DAILY_COIN_CAP, SALE_OFF, SALE_LIMIT, CHAT_DAILY_MAX, GIFT_DAILY_MAX,
  dayIndexTaipei, t47, bi47, itemName47, matName47, dailyEventFor, saleItemFor,
  rollFish47, RECIPES47, skillLevel, AFFINITY_QUESTS47, KEEPER_ZH47 } from './ext-data.js';

let kernel;
const SAVE_KEY = 'sao_f47_ext_v1';
const state = { lang: 'zh', day: -1, progress: 0, pending: 0, claimedDay: -1,
  caravanDay: -1, earned: 0, saleBought: 0,
  xp: { gather: 0, fishing: 0, cooking: 0 }, fish: {}, dishes: {},
  familiar: { adopted: false, bond: 0, feedDay: -1 },
  questsDone: {}, affDay: { day: -1, chat: {}, gift: {} } };
const lang = () => state.lang;
const T = k => t47(k, lang());
function sanitize() {
  const plain = v => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
  const counts = v => { const o = {}; for (const [k, n] of Object.entries(plain(v)))
    if (Number.isFinite(n) && n > 0) o[k] = Math.floor(n); return o; };
  state.lang = state.lang === 'en' ? 'en' : 'zh';
  for (const k of ['day', 'progress', 'pending', 'claimedDay', 'caravanDay', 'earned', 'saleBought'])
    state[k] = Number.isFinite(state[k]) ? Math.floor(state[k]) : (k.endsWith('Day') || k === 'day' ? -1 : 0);
  state.xp = { gather: 0, fishing: 0, cooking: 0, ...counts(state.xp) };
  state.fish = counts(state.fish); state.dishes = counts(state.dishes);
  state.questsDone = plain(state.questsDone);
  const f = plain(state.familiar);
  state.familiar = { adopted: !!f.adopted, bond: Math.min(100, Math.max(0, f.bond | 0)),
    feedDay: Number.isFinite(f.feedDay) ? Math.floor(f.feedDay) : -1 };
  const a = plain(state.affDay);
  state.affDay = { day: Number.isFinite(a.day) ? Math.floor(a.day) : -1,
    chat: counts(a.chat), gift: counts(a.gift) };
}
function load() {
  try { const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (raw && typeof raw === 'object') for (const k of Object.keys(state)) state[k] = raw[k];
  } catch (e) { /* 損壞用預設 */ }
  sanitize(); rollDay();
}
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) {}
  kernel?.extUI?.refresh?.(); }
/* 換日：未完成進度作廢；已完成未領（pending>0）保留，領取日之後隔天才刷新 */
function rollDay(nowMs = Date.now()) {
  const today = dayIndexTaipei(nowMs);
  if (state.day === today) return false;
  if (state.day < 0 || today > state.day) {
    if (state.pending > 0 && state.claimedDay < state.day) {
      /* pending 保留：今天不產生新事件，領了算今天、明天刷新 */
      state.day = today; state.progress = 0; state.earned = 0; state.saleBought = 0;
    } else if (state.claimedDay === today - 0 && state.day === today) { /* 同日不重刷 */ }
    else {
      state.day = today; state.progress = 0; state.earned = 0; state.saleBought = 0;
      /* claimedDay 只前進：未來領取紀錄不可清除，否則倒退再前進可重刷 */
    }
  }
  /* Cardinal 分開記進度：affDay 自有日序、只前進不後退；
     時鐘倒退不得重置親密度額度（否則倒退→前進可刷）。 */
  if (today > state.affDay.day) state.affDay = { day: today, chat: {}, gift: {} };
  if (today < state.day) return false;   // 倒退：主每日不重置、不存檔
  save(); return true;
}
const event = () => dailyEventFor(state.day);
const eventDone = () => state.pending > 0 || state.progress >= event().target;
function addProgress(kind, n = 1, matId = null) {
  rollDay();
  const ev = event();
  if (state.pending > 0 || state.claimedDay >= state.day) return;
  const hit = ev.kind === kind || (ev.kind === 'material' && kind === 'material' && ev.mat === matId);
  if (!hit) return;
  state.progress = Math.min(ev.target, state.progress + n);
  if (state.progress >= ev.target) {
    state.pending = ev.reward;
    kernel.toast(bi47('每日事件完成 · 到「今日」面板領獎', 'Daily event done · claim in Today panel', lang()), 'DAILY', 3000);
    kernel.Snd?.success?.();
  }
  save();
}
function grantCoins(amount, whyZh, whyEn) {
  rollDay();
  const room = Math.max(0, DAILY_COIN_CAP - state.earned);
  const got = Math.min(amount, room);
  if (got > 0) { kernel.player.col += got; state.earned += got; kernel.updateHUD?.(); }
  kernel.toast(bi47(whyZh, whyEn, lang()) + ` · Col +${got}` +
    (got < amount ? bi47('（已達每日上限）', ' (daily cap reached)', lang()) : ''), 'DAILY', 2800);
  if (got > 0) kernel.Snd?.coin?.();
  save(); return got;
}
function claimDaily() {
  rollDay();
  if (state.pending <= 0) return false;
  const amt = state.pending; state.pending = 0; state.claimedDay = state.day; state.progress = 0;
  grantCoins(amt, '每日事件獎勵', 'Daily event reward'); save(); return true;
}
function claimCaravan() {
  rollDay();
  if (state.caravanDay >= state.day) return false;
  state.caravanDay = state.day;
  kernel.trade?.addMaterial?.('gerbera-petal', 2, true);
  grantCoins(240, '巡邏補給（非洲菊花瓣 ×2）', 'Patrol supplies (Gerbera Petals ×2)');
  save(); return true;
}
const salePrice = () => {
  const def = ITEMS[saleItemFor(state.day)];
  const base = priceFor(def, 0, 0).base;
  return { id: def.id, base, final: Math.max(5, Math.round(base * (1 - SALE_OFF) / 5) * 5) };
};
function buySale() {
  rollDay();
  if (state.saleBought >= SALE_LIMIT) return 'limit';
  const { id, final } = salePrice();
  if (kernel.player.col < final) return 'poor';
  kernel.player.col -= final; state.saleBought++;
  const ts = kernel.trade.state;
  if (ITEMS[id].kind === 'flower' && kernel.giveFlower) kernel.giveFlower(ITEMS[id].name);
  else ts.items[id] = (ts.items[id] || 0) + 1;
  kernel.updateHUD?.(); kernel.Snd?.coin?.();
  kernel.toast(bi47(`特價買下「${ITEMS[id].name}」`, `Sale: bought ${itemName47(id, 'en')}`, lang()) +
    ` · Col -${final}`, 'SALE', 2400);
  save(); return 'ok';
}
/* 生活技能 */
function addXp(skill, n) {
  const before = skillLevel(state.xp[skill]);
  state.xp[skill] += n;
  const after = skillLevel(state.xp[skill]);
  if (after > before) kernel.toast(bi47('生活技能升級 · ', 'Life skill up · ', lang()) +
    T(skill) + ' Lv.' + after, 'LIFE', 2600);
  save();
}
let fishTimer = null, fishReadyAt = 0;
function fishCast() {
  if (fishTimer) { /* 收竿 */
    const now = performance.now();
    clearTimeout(fishTimer); fishTimer = null;
    if (now < fishReadyAt - 900) {
      kernel.toast(bi47('太早收竿，魚跑了。', 'Too soon — the fish escaped.', lang()), 2200);
      save(); return 'early';
    }
    const fish = rollFish47();
    state.fish[fish.id] = (state.fish[fish.id] || 0) + 1;
    addXp('fishing', 6); addProgress('fish', 1);
    kernel.Snd?.success?.();
    kernel.toast(bi47('釣起 ', 'Caught ', lang()) + bi47(fish.zh, fish.en, lang()) +
      `（${state.fish[fish.id]}）`, 'FISH', 2600);
    save(); return 'caught';
  }
  fishReadyAt = performance.now() + 1600 + Math.random() * 2200;
  fishTimer = setTimeout(() => { fishTimer = null;
    kernel.toast(bi47('浮標沒動靜，魚跑了。', 'No bite — it got away.', lang()), 2000); save();
  }, 6500);
  kernel.toast(bi47('拋竿…盯著浮標', 'Cast… watch the bobber', lang()), 1800);
  save(); return 'cast';
}
const fishState = () => fishTimer ? (performance.now() >= fishReadyAt - 900 ? 'bite' : 'waiting') : 'idle';
const haveMat = id => (kernel.trade?.state.materials[id] || 0) + (state.fish[id] || 0);
function cook(recipeId) {
  const r = RECIPES47.find(x => x.id === recipeId); if (!r) return false;
  for (const [id, n] of Object.entries(r.needs)) if (haveMat(id) < n) {
    kernel.toast(bi47('材料不足：', 'Missing: ', lang()) + matName47(id, lang()), 2400); return false; }
  for (const [id, n] of Object.entries(r.needs)) {
    let left = n; const fromFish = Math.min(left, state.fish[id] || 0);
    state.fish[id] = (state.fish[id] || 0) - fromFish; left -= fromFish;
    if (left > 0) kernel.trade.state.materials[id] -= left;
  }
  state.dishes[r.id] = (state.dishes[r.id] || 0) + 1;
  addXp('cooking', 8); addProgress('cook', 1);
  kernel.Snd?.success?.();
  kernel.toast(bi47('完成料理 ', 'Cooked ', lang()) + bi47(r.zh, r.en, lang()), 'COOK', 2600);
  save(); return true;
}
function eatDish(recipeId) {
  const r = RECIPES47.find(x => x.id === recipeId);
  if (!r || (state.dishes[r.id] || 0) <= 0) return false;
  const p = kernel.player;
  const gains = (r.heal && p.hp < p.maxhp) || (r.buff && (p.buff || 0) < r.buff);
  if (!gains) { kernel.toast(bi47('現在用不上，先留著。', 'No need right now; save it.', lang()), 2200); return false; }
  state.dishes[r.id]--;
  if (r.heal) p.hp = Math.min(p.maxhp, p.hp + r.heal);
  if (r.buff) p.buff = Math.max(p.buff || 0, r.buff);
  kernel.updateHUD?.(); kernel.Snd?.ui?.();
  kernel.toast(bi47(r.zh, r.en, lang()) + ' · ' + bi47(r.dzh, r.den, lang()), 'DISH', 2800);
  save(); return true;
}
/* 使魔花丸：跟隨＋採集額外機率；餵食每日一次 */
let famMesh = null;
function buildFamiliar() {
  const T3 = kernel.THREE; if (!T3 || !kernel.scene || famMesh) return;
  const g = new T3.Group();
  const mat = (c, r = .6) => new T3.MeshStandardMaterial({ color: c, roughness: r, envMapIntensity: .8 });
  const add = (geo, m, x, y, z, s) => { const q = new T3.Mesh(geo, m);
    q.position.set(x, y, z); if (s) q.scale.set(...s); q.castShadow = true; g.add(q); return q; };
  add(new T3.SphereGeometry(.30, 24, 18), mat(0xfff2e2), 0, .34, 0, [1, .92, 1.05]);       // 身
  add(new T3.SphereGeometry(.235, 24, 18), mat(0xfff8ee), 0, .60, .20);                    // 頭
  add(new T3.SphereGeometry(.12, 16, 12), mat(0xffe3ec), 0, .52, .40, [1, .8, .7]);        // 口鼻
  for (const sgn of [-1, 1]) {
    add(new T3.ConeGeometry(.10, .30, 12), mat(0xffb7cf), sgn * .14, .88, .16);            // 耳
    add(new T3.SphereGeometry(.035, 10, 8), mat(0x2a2030, .3), sgn * .09, .64, .40);       // 眼
    add(new T3.SphereGeometry(.05, 12, 10), mat(0xffc8d8), sgn * .17, .55, .36, [1, .6, .5]); // 頰
  }
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2;                              // 頭頂小花
    add(new T3.SphereGeometry(.055, 12, 10), mat(0xff8fb8), Math.cos(a) * .09, .84, .20 + Math.sin(a) * .09, [1, .45, 1]); }
  add(new T3.SphereGeometry(.05, 12, 10), mat(0xffd23e), 0, .86, .20);                      // 花心
  add(new T3.TorusGeometry(.20, .035, 10, 28), mat(0x7d9a5e), 0, .42, .18).rotation.x = 1.1; // 藤蔓圍巾
  add(new T3.SphereGeometry(.14, 16, 12), mat(0xffd9e6), 0, .42, -.34, [.8, .8, 1.2]);      // 尾
  g.name = 'familiar-hanamaru'; g.visible = state.familiar.adopted;
  kernel.scene.add(g); famMesh = g;
}
function updateFamiliar(t) {
  if (!famMesh || !state.familiar.adopted || !kernel.player) return;
  const p = kernel.player.pos;
  const tx = p.x - Math.sin(kernel.player.yaw || 0) * 1.6 + .7;
  const tz = p.z - Math.cos(kernel.player.yaw || 0) * 1.6;
  famMesh.position.x += (tx - famMesh.position.x) * .06;
  famMesh.position.z += (tz - famMesh.position.z) * .06;
  const gy = kernel.groundH ? kernel.groundH(famMesh.position.x, famMesh.position.z) : p.y;
  famMesh.position.y = gy + Math.abs(Math.sin(t * 5)) * .12;
  famMesh.rotation.y = Math.atan2(p.x - famMesh.position.x, p.z - famMesh.position.z);
}
/* 巡邏商隊＋特價牌場景件（主街往返、廣場木牌） */
let caravan = null;
function buildCaravan() {
  const T3 = kernel.THREE; if (!T3 || !kernel.scene || caravan) return;
  const g = new T3.Group();
  const mat = (c, r = .7) => new T3.MeshStandardMaterial({ color: c, roughness: r, envMapIntensity: .7 });
  const add = (geo, m, x, y, z) => { const q = new T3.Mesh(geo, m);
    q.position.set(x, y, z); q.castShadow = true; g.add(q); return q; };
  add(new T3.BoxGeometry(1.5, .5, 2.3), mat(0x8a6844), 0, .75, 0);                            // 車斗
  add(new T3.BoxGeometry(1.62, .1, 2.42), mat(0x6a4c2c), 0, 1.02, 0);                         // 車緣
  const canopy = add(new T3.CylinderGeometry(.95, .95, 2.2, 20, 1, false, 0, Math.PI),
    mat(0xffb7cf, .55), 0, 1.05, 0);                                                          // 粉色篷
  canopy.rotation.z = Math.PI / 2; canopy.rotation.y = Math.PI / 2;
  for (const [x, z] of [[-.72, -.8], [.72, -.8], [-.72, .8], [.72, .8]]) {
    const w = add(new T3.TorusGeometry(.34, .07, 10, 24), mat(0x5d4030), x, .36, z);
    w.rotation.y = Math.PI / 2; }
  const cols = [0xff8fb8, 0xffd23e, 0x9a7fc9, 0xe86a5e, 0xffffff];
  for (let i = 0; i < 14; i++)                                                              // 花束貨
    add(new T3.SphereGeometry(.16, 14, 10), mat(cols[i % 5], .5),
      -.45 + (i % 3) * .45, 1.18 + (i % 2) * .14, -.85 + Math.floor(i / 3) * .42);
  g.name = 'caravan47'; kernel.scene.add(g); caravan = g;
  const sign = new T3.Group();                                                                // 特價木牌
  const sm = (c) => new T3.MeshStandardMaterial({ color: c, roughness: .75 });
  const board = new T3.Mesh(new T3.BoxGeometry(1.15, .8, .07), sm(0x9a7448));
  board.position.y = 1.05; board.castShadow = true; sign.add(board);
  const face = new T3.Mesh(new T3.BoxGeometry(1.0, .64, .02), sm(0xfff6e0));
  face.position.set(0, 1.05, .045); sign.add(face);
  const tag = new T3.Mesh(new T3.BoxGeometry(.52, .24, .02), sm(0xc44f5e));
  tag.position.set(0, 1.22, .06); tag.rotation.z = -.08; sign.add(tag);
  for (const sgn of [-1, 1]) { const leg = new T3.Mesh(new T3.BoxGeometry(.08, 1.0, .08), sm(0x6a4c2c));
    leg.position.set(sgn * .42, .5, 0); sign.add(leg); }
  sign.position.set(3.2, kernel.groundH ? kernel.groundH(3.2, 18) : 0, 18);
  sign.rotation.y = -.5; sign.name = 'sale-sign47'; kernel.scene.add(sign);
}
function updateCaravan(t) {
  if (!caravan) return;
  const z = 16 + Math.sin(t * .045) * 26;                 // 主街南北巡邏
  caravan.position.set(2.6, kernel.groundH ? kernel.groundH(2.6, z) : 0, z);
  caravan.rotation.y = Math.cos(t * .045) > 0 ? 0 : Math.PI;
}
/* 親密度支線交付（需靠近 NPC） */
function turnInQuest(qid) {
  const q = AFFINITY_QUESTS47.find(x => x.id === qid); if (!q) return 'none';
  if (state.questsDone[q.id]) return 'done';
  if ((kernel.trade?.affinityOf(q.npc) || 0) < q.aff) return 'locked';
  const npc = kernel.npcs?.find(n => n.id === q.npc);
  if (npc && Math.hypot(kernel.player.pos.x - npc.pos.x, kernel.player.pos.z - npc.pos.z) > 6)
    return 'far';
  for (const [id, n] of Object.entries(q.needs))
    if ((kernel.trade.state.materials[id] || 0) < n) return 'missing';
  for (const [id, n] of Object.entries(q.needs)) kernel.trade.state.materials[id] -= n;
  state.questsDone[q.id] = 1;
  kernel.player.col += q.reward; kernel.updateHUD?.(); kernel.Snd?.success?.();
  kernel.toast(bi47('支線完成 · ', 'Quest complete · ', lang()) +
    bi47(q.zh, q.en, lang()) + ` · Col +${q.reward}`, 'QUEST', 3200);
  save(); return 'ok';
}
const ext = {
  state, lang, T, event, eventDone, claimDaily, claimCaravan, buySale, salePrice,
  fishCast, fishState, cook, eatDish, haveMat, turnInQuest, addProgress,
  setLang(l) { state.lang = l === 'en' ? 'en' : 'zh'; save(); },
  adopt() { if (state.familiar.adopted) return false;
    state.familiar.adopted = true; if (famMesh) famMesh.visible = true;
    kernel.Snd?.success?.(); save(); return true; },
  feed() { rollDay(); if (!state.familiar.adopted || state.familiar.feedDay >= state.day) return false;
    state.familiar.feedDay = state.day;
    state.familiar.bond = Math.min(100, state.familiar.bond + 6);
    kernel.player.hp = Math.min(kernel.player.maxhp, kernel.player.hp + 300);
    kernel.updateHUD?.(); save(); return true; },
  snapshot: () => JSON.parse(JSON.stringify(state)),
};
export function register(context) { kernel = context; kernel.ext47 = ext; }
export async function init(context) {
  kernel = context; load();
  /* 掛鉤既有系統：採集/素材/閒聊/送花進度＋親密度每日上限（Jimmy 定） */
  const trade = kernel.trade;
  if (trade && !trade._extWrapped) {
    trade._extWrapped = true;
    const origAdd = trade.addMaterial.bind(trade);
    trade.addMaterial = (id, n = 1, quiet = false) => {
      origAdd(id, n, quiet);
      addXp('gather', 3); addProgress('gather', 1); addProgress('material', n, id);
      if (state.familiar.adopted && Math.random() < .08 + state.familiar.bond * .002) {
        origAdd(id, 1, true);
        kernel.toast(bi47('花丸多找到一份素材！', 'Hanamaru found an extra material!', lang()), 'FAMILIAR', 2200);
      }
    };
    const origChat = trade.onChat.bind(trade);
    trade.onChat = npc => { rollDay();
      const used = state.affDay.chat[npc.id] || 0;
      if (used >= CHAT_DAILY_MAX) {
        kernel.toast(bi47(`${npc.name}：「今天聊得夠多啦，明天再來吧。」`,
          `${npc.name}: “Plenty of chatting today — come back tomorrow.”`, lang()), 'AFFINITY', 2600);
        addProgress('chat', 1); save(); return; }
      state.affDay.chat[npc.id] = used + 1;
      /* perChat=2 → 每日最多 +3：第二次只給 +1 */
      const before = trade.affinityOf(npc.id);
      origChat(npc);
      const gained = trade.affinityOf(npc.id) - before;
      const allow = Math.min(gained, CHAT_DAILY_MAX - used);
      if (gained > allow) trade.state.affinity[npc.id] = before + allow;
      addProgress('chat', 1); save(); };
    const origGift = trade.onGift.bind(trade);
    trade.onGift = npc => { rollDay();
      const used = state.affDay.gift[npc.id] || 0;
      if (used >= GIFT_DAILY_MAX) {
        kernel.toast(bi47(`${npc.name}：「花收得夠多啦，明天再送吧。」`,
          `${npc.name}: “So many flowers today — tomorrow, please.”`, lang()), 'AFFINITY', 2600);
        addProgress('gift', 1); save(); return; }
      const before = trade.affinityOf(npc.id);
      origGift(npc);
      const gained = trade.affinityOf(npc.id) - before;
      const allow = Math.min(gained, GIFT_DAILY_MAX - used);
      if (gained > allow) trade.state.affinity[npc.id] = before + allow;
      state.affDay.gift[npc.id] = used + allow;
      addProgress('gift', 1); save(); };
    /* 交易不加親密度（Jimmy 定）：買/賣的 perTrade 歸零 */
    const origAct = trade.act.bind(trade);
    trade.act = (tab, id, qty, shop, npc) => {
      const before = npc ? trade.affinityOf(npc.id) : 0;
      const msg = origAct(tab, id, qty, shop, npc);
      if (npc && (tab === 'buy' || tab === 'sell') &&
          trade.affinityOf(npc.id) > before && !/不足|沒有|不收|不夠|已經持有/.test(msg))
        trade.state.affinity[npc.id] = before;
      return msg; };
  }
  buildFamiliar(); buildCaravan();
  let lastDayCheck = 0;
  const prevUpdate = kernel.updateWild;
  kernel.updateWild = dt => { if (prevUpdate) prevUpdate(dt);
    const t = performance.now() / 1000;
    updateFamiliar(t); updateCaravan(t);
    if (t - lastDayCheck > 20) { lastDayCheck = t; rollDay(); } };
  kernel._mark?.('ext47');
}
