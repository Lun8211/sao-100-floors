/**
 * 第 47 層 — 交易系統（NPC 本人交易/攤位/素材賣出/親密度殺價/防具）
 * 價格表驅動：config/trade-config.js（晚單位，待 Cardinal 定案）。
 * 存檔 localStorage sao_f47_trade_v1：親密度、素材庫存、道具、防具裝備。
 * 演出：成交 burst＋音效＋Col toast；缺錢搖頭台詞；首次購買專屬台詞。
 */
import { ITEMS, MATERIALS, SHOPS, DROPS, AFFINITY, HAGGLE, priceFor, sellPriceOf,
  haggleRoll, defToMitigation, shopForNpc } from '../config/trade-config.js';
import { createTradeUI } from '../ui/trade-ui.js';

let kernel;
const SAVE_KEY = 'sao_f47_trade_v1';
const state = { affinity: {}, chats: {}, materials: {}, items: {},
  armorOwned: [], equipped: {}, firstBuy: {}, haggleLock: {},
  gatherCharges: 0, dye: null, scarfOn: false };
let ui = null;

/* 存檔/還原共用清理：未知 id、NaN、負數、未持有卻裝備的防具一律剔除，防 UI/價格計算崩潰或白拿防禦 */
function sanitizeState() {
  const plain = v => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
  const counts = (v, table) => { const o = {}; for (const [id, n] of Object.entries(plain(v)))
    if ((!table || table[id]) && Number.isFinite(n) && n > 0) o[id] = Math.floor(n); return o; };
  state.affinity = counts(state.affinity, null); /* NPC id 不寫死名單，新 NPC 親密度不被清掉 */
  for (const id of Object.keys(state.affinity)) state.affinity[id] = Math.min(AFFINITY.max, state.affinity[id]);
  state.chats = counts(state.chats, null); state.haggleLock = counts(state.haggleLock, null);
  state.materials = counts(state.materials, MATERIALS); state.items = counts(state.items, ITEMS);
  state.armorOwned = [...new Set(Array.isArray(state.armorOwned) ? state.armorOwned : [])]
    .filter(id => ITEMS[id]?.kind === 'armor');
  const eq = {}; for (const [slot, id] of Object.entries(plain(state.equipped)))
    if (ITEMS[id]?.kind === 'armor' && ITEMS[id].slot === slot && state.armorOwned.includes(id)) eq[slot] = id;
  state.equipped = eq; state.firstBuy = plain(state.firstBuy);
  state.gatherCharges = Math.min(20, Math.max(0, state.gatherCharges | 0)); /* 種子採集加成上限 20，防連用無限累積 */
  state.dye = typeof state.dye === 'string' ? state.dye : null; state.scarfOn = !!state.scarfOn;
}
function load() {
  try { const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (raw && typeof raw === 'object') for (const k of Object.keys(state)) state[k] = raw[k];
  } catch (e) { /* 存檔損壞用預設，不擋遊戲 */ }
  sanitizeState();
}
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) {}
  try { kernel?.saveExpansion?.(); } catch (e) {} /* 同步 Col 持久化：交易扣/入款不因重整回復（防買了重整白拿、賣了重整虧損） */ }
const affinityOf = id => Math.min(AFFINITY.max, state.affinity[id] || 0);
function addAffinity(id, n, why) {
  if (!id) return;
  const before = affinityOf(id);
  state.affinity[id] = Math.min(AFFINITY.max, before + n);
  if (state.affinity[id] > before && why)
    kernel.toast(`與${why}的親密度 +${n}（${state.affinity[id]}）`, 'AFFINITY', 1800);
  save();
}
const totalDef = () => Object.values(state.equipped)
  .reduce((s, id) => s + (ITEMS[id]?.def || 0), 0);
const mitigation = () => defToMitigation(totalDef());

function addMaterial(id, n = 1, quiet = false) {
  if (!MATERIALS[id]) return;
  state.materials[id] = (state.materials[id] || 0) + n; save();
  if (!quiet) kernel.toast(`獲得素材「${MATERIALS[id].name}」×${n}（持有 ${state.materials[id]}，可到店家賣出）`, 'ITEM GET', 2400);
}
function dropFor(mon) { // 擊殺掉落入庫（取代舊 toast-only 素材）
  const table = DROPS[mon.dropKind || mon.kind] || [];
  let delay = 650;
  for (const [id, chance, max] of table) if (Math.random() < chance) {
    const n = 1 + ((Math.random() * max) | 0);
    setTimeout(() => addMaterial(id, n), delay); delay += 500;
  }
}
function fx(npc, colDelta) {
  const p = kernel.player;
  kernel.burst(p.pos.x, p.y + 1.6, p.pos.z, 26, 0xffd23e, 2.0, 1.2, -0.8, 1.6);
  if (npc) kernel.burst(npc.pos.x, (npc.y || p.y) + 1.8, npc.pos.z, 18, 0xffb7cf, 1.6, 1.0, -0.6, 1.4);
  kernel.Snd.coin(); kernel.updateHUD();
  if (colDelta) kernel.toast(`Col ${colDelta > 0 ? '+' : ''}${colDelta.toLocaleString()}（持有 ${p.col.toLocaleString()}）`,
    'COL', 2000);
}
const FIRST_LINES = { flora: '芙蘿拉：「第一筆生意！這束花的心意，我記下了。」',
  mitsu: '蜜月：「開張大吉！蜜蜂們都醒了。」', otto: '奧托：「哼，眼光不錯。種子要好好種。」',
  bard: '里拉：「這一杯，我為你多唱一段。」', aoi: '小葵：「染坊的第一位客人！悠真你看！」',
  rei: '玲音：「謝謝你……琉璃回來，我會告訴她是你幫的忙。」',
  baba: '花婆婆：「好孩子，這香氣配你。」', marian: '瑪莉安：「路上小心，累了就回旅館。」' };


/* ---------- 防具/圍巾上身外觀（2026-12-31 補：原本只有數值減傷、身上看不到） ----------
   依 equipped 逐部位建覆蓋件掛到 player.ch 對應骨架；卸下/換裝即重建。
   染料 state.dye 會覆寫防具主色。使魔圍巾掛羽龍頸部。 */
let armorOverlays = [];
function clearOverlays() {
  for (const o of armorOverlays) { o.parent?.remove(o);
    o.traverse?.(m => { m.geometry?.dispose?.(); m.material?.dispose?.(); }); }
  armorOverlays = [];
}
function applyArmorVisual() {
  const T = kernel.THREE, ch = kernel.player?.ch;
  if (!T || !ch) return false;
  clearOverlays();
  const mat = (hex, rough = .62, metal = .08) => new T.MeshStandardMaterial(
    { color: hex, roughness: rough, metalness: metal, envMapIntensity: .9 });
  const add = (parent, grp) => { if (!parent) return; grp.name = 'armor47'; parent.add(grp); armorOverlays.push(grp); }; /* 骨架缺件不崩潰 */
  const mesh = (geo, m, x = 0, y = 0, z = 0) => { const q = new T.Mesh(geo, m);
    q.position.set(x, y, z); q.castShadow = true; return q; };
  const colOf = def => state.dye || def.hue;
  for (const id of Object.values(state.equipped)) {
    const def = ITEMS[id]; if (!def) continue;
    const base = new T.Color(colOf(def));
    const dark = base.clone().multiplyScalar(.62), light = base.clone().lerp(new T.Color(0xffffff), .35);
    if (def.slot === 'body') {                       // 背心/藤甲：軀幹覆蓋殼+肩甲+腰帶
      const g = new T.Group();
      const shell = mesh(new T.CylinderGeometry(.178, .162, .46, 28, 1, true), mat(base.getHex(), .58), 0, .16, 0);
      shell.scale.z = .64; shell.material.side = T.DoubleSide; g.add(shell);
      const chest = mesh(new T.SphereGeometry(.17, 24, 16), mat(base.clone().lerp(new T.Color(0xffffff), .14).getHex(), .5), 0, .30, .015);
      chest.scale.set(1.04, .72, .66); g.add(chest);
      for (const sgn of [-1, 1]) { const pad = mesh(new T.SphereGeometry(.075, 18, 12), mat(dark.getHex(), .45, .25), sgn * .185, .40, 0);
        pad.scale.set(1.15, .55, 1.2); g.add(pad); }
      const belt = mesh(new T.TorusGeometry(.163, .022, 10, 32), mat(0x6a4c2c, .8), 0, -.045, 0);
      belt.rotation.x = Math.PI / 2; belt.scale.set(1, .66, 1); g.add(belt);
      g.add(mesh(new T.BoxGeometry(.055, .04, .02), mat(0xffd23e, .3, .8), 0, -.045, .112));
      if (id === 'vest-petal') {                     // 花瓣鱗片三排
        for (let r = 0; r < 3; r++) for (let i = -2; i <= 2; i++) {
          const sc = mesh(new T.SphereGeometry(.042, 14, 10),
            mat(base.clone().lerp(new T.Color(0xffffff), .12 + r * .1).getHex(), .42),
            i * .062, .30 - r * .105, .105 - Math.abs(i) * .012);
          sc.scale.set(1, 1.25, .38); g.add(sc); }
      } else {                                       // 藤編斜紋環
        for (let i = 0; i < 4; i++) { const ring = mesh(new T.TorusGeometry(.172 - i * .004, .013, 8, 32),
            mat(i % 2 ? dark.getHex() : light.getHex(), .85), 0, .32 - i * .11, 0);
          ring.rotation.x = Math.PI / 2; ring.scale.set(1, .66, 1); g.add(ring); }
      }
      add(ch.torso, g);
    } else if (def.slot === 'head') {                // 花冠/花環：頭環+花朵
      const g = new T.Group(); g.position.set(0, .285, .01); g.rotation.x = -.28;
      const ring = mesh(new T.TorusGeometry(.128, .016, 10, 36), mat(0x5d7d46, .85));
      ring.rotation.x = Math.PI / 2; g.add(ring);
      for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2;
        const f = mesh(new T.SphereGeometry(i % 3 ? .026 : .034, 12, 9),
          mat(i % 2 ? 0xffffff : base.getHex(), .5), Math.cos(a) * .128, .018, Math.sin(a) * .128);
        f.scale.y = .62; g.add(f);
        g.add(mesh(new T.SphereGeometry(.011, 8, 6), mat(0xffd23e, .5), Math.cos(a) * .128, .038, Math.sin(a) * .128)); }
      add(ch.head, g);
    } else if (def.slot === 'hands') {               // 園丁手套：雙手覆蓋+袖口
      for (const arm of [ch.armL, ch.armR]) { const g = new T.Group();
        const hand = mesh(new T.SphereGeometry(.052, 16, 12), mat(base.getHex(), .8), 0, -.265, .004);
        hand.scale.set(.92, 1.35, 1.05); g.add(hand);
        const cuff = mesh(new T.CylinderGeometry(.052, .058, .07, 18), mat(0xe8d2ac, .85), 0, -.185, 0);
        g.add(cuff); add(arm?.el, g); }
    } else if (def.slot === 'feet') {                // 花田長靴：小腿筒+鞋頭+花邊口
      for (const leg of [ch.legL, ch.legR]) { const g = new T.Group();
        const shaft = mesh(new T.CylinderGeometry(.068, .052, .36, 20), mat(base.getHex(), .66), 0, -.17, -.004);
        shaft.scale.z = 1.12; g.add(shaft);
        const cuff = mesh(new T.TorusGeometry(.068, .016, 10, 24), mat(0xffb7cf, .6), 0, .012, -.004);
        cuff.rotation.x = Math.PI / 2; cuff.scale.set(1, 1.12, 1); g.add(cuff);
        const strap = mesh(new T.TorusGeometry(.06, .01, 8, 24), mat(0xe8b84d, .35, .7), 0, -.26, -.004);
        strap.rotation.x = Math.PI / 2; strap.scale.set(1, 1.12, 1); g.add(strap);
        add(leg?.kn, g);
        const fg = new T.Group();
        const toe = mesh(new T.SphereGeometry(.058, 16, 12), mat(dark.getHex(), .55), 0, -.058, .052);
        toe.scale.set(.95, .62, 1.9); fg.add(toe); add(leg?.ft, fg); }
    } else if (def.slot === 'charm') {               // 晨露護符：胸前吊墜
      const g = new T.Group();
      const chain = mesh(new T.TorusGeometry(.085, .005, 8, 28, Math.PI), mat(0xe8b84d, .3, .85), 0, .42, .055);
      chain.rotation.z = Math.PI; chain.rotation.x = .35; g.add(chain);
      const drop = mesh(new T.OctahedronGeometry(.034, 0),
        new T.MeshPhysicalMaterial({ color: base.getHex(), roughness: .12, metalness: .1,
          clearcoat: 1, emissive: base.getHex(), emissiveIntensity: .35 }), 0, .325, .115);
      drop.scale.y = 1.45; g.add(drop); add(ch.torso, g);
    }
  }
  if (state.scarfOn && kernel.anim?.dragon?.head) {  // 使魔圍巾上身（羽龍頸）
    const g = new T.Group(); g.position.set(0, -.055, -.03); g.rotation.x = .5;
    const wrap = mesh(new T.TorusGeometry(.085, .03, 12, 28), mat(0x3f7d74, .85));
    wrap.rotation.x = Math.PI / 2; g.add(wrap);
    const tail = mesh(new T.BoxGeometry(.055, .16, .016), mat(0x357068, .85), .07, -.09, .05);
    tail.rotation.z = -.25; g.add(tail);
    g.add(mesh(new T.SphereGeometry(.02, 10, 8), mat(0xf2c94c, .5), .045, -.02, .085));
    add(kernel.anim.dragon.head, g);
  }
  return true;
}

const trade = {
  state, haggleOff: 0, affinityOf, totalDef, mitigation, addMaterial, dropFor, applyArmorVisual,
  /* 種子包：採集額外收穫次數（wild-expansion 採集時呼叫） */
  gatherBonus() { if (state.gatherCharges > 0) { state.gatherCharges--; save(); return 1; } return 0; },
  openShop(shop, npc) { ui.open(shop, npc); },
  shopForNpc,
  /* 閒聊：親密度上升、解除殺價冷卻 */
  onChat(npc) {
    state.chats[npc.id] = (state.chats[npc.id] || 0) + 1;
    if (state.haggleLock[npc.id] > 0) state.haggleLock[npc.id]--;
    addAffinity(npc.id, AFFINITY.perChat, npc.name); save();
  },
  onGift(npc) { addAffinity(npc.id, AFFINITY.perGift, npc.name); },
  tryHaggle(npc) {
    if (!npc) return '攤位不殺價，找店主本人聊聊吧。';
    if (state.haggleLock[npc.id] > 0) return `${npc.name}搖搖頭：「剛才不是談過了嗎？先聊聊別的。」`;
    const r = haggleRoll(affinityOf(npc.id));
    state.haggleLock[npc.id] = HAGGLE.cooldownChats; save();
    if (r.ok) { trade.haggleOff = r.off;
      kernel.Snd.ui();
      return `${npc.name}笑了：「看在交情上，這次便宜 ${(r.off * 100).toFixed(0)}%！」`; }
    return `${npc.name}為難地搖頭：「這已經是實價了……常來聊聊，我再想想。」`;
  },
  act(tab, id, qty, shop, npc) {
    const p = kernel.player;
    qty = Math.max(1, Math.min(99, Math.floor(qty) || 1)); /* 防 0/負數/NaN 數量反向刷 Col */
    if (tab === 'buy') {
      const def = ITEMS[id]; if (!def) return '沒有這個商品。';
      if (shop?.items && !shop.items.includes(id)) return '這間店沒有賣這個。';
      if (def.kind === 'armor' && state.armorOwned.includes(id)) return `已經持有「${def.name}」了，不重複收費。`;
      if (def.equipScarf && (state.items[id] || 0) > 0) return `已經持有「${def.name}」了，不重複收費。`;
      if (def.kind === 'armor' || def.equipScarf) qty = 1; /* 唯一裝備不收多件的錢 */
      const price = priceFor(def, npc ? affinityOf(npc.id) : 0, trade.haggleOff);
      const total = price.final * qty;
      if (p.col < total) { kernel.Snd.ui();
        return npc ? `${npc.name}搖搖頭：「Col 好像不夠呢（還差 ${(total - p.col).toLocaleString()}）。」`
                   : `Col 不足（還差 ${(total - p.col).toLocaleString()}）。`; }
      p.col -= total;
      if (def.kind === 'armor') { if (!state.armorOwned.includes(id)) state.armorOwned.push(id);
        if (!state.equipped[def.slot]) state.equipped[def.slot] = id; }
      else if (def.kind === 'flower') { if (kernel.giveFlower) kernel.giveFlower(def.name);
        else p.hasFlower = def.name; if (qty > 1) state.items[id] = (state.items[id] || 0) + qty - 1; }
      else state.items[id] = (state.items[id] || 0) + qty;
      trade.haggleOff = 0;
      if (npc) addAffinity(npc.id, AFFINITY.perTrade);
      save(); fx(npc, -total);
      let m = `買下了「${def.name}」×${qty}。`;
      if (npc && !state.firstBuy[shop.id]) { state.firstBuy[shop.id] = 1; save();
        m += ' ' + (FIRST_LINES[npc.id] || ''); }
      if (def.kind === 'armor') { applyArmorVisual();
        m += state.equipped[def.slot] === id
          ? ` 已裝備上身（總防禦 ${totalDef()}，減傷 ${(mitigation() * 100).toFixed(1)}%）。`
          : ` 該部位已有防具，到背包點「裝備」可換上身。`; }
      if (def.equipScarf) { state.scarfOn = true; save(); applyArmorVisual(); m += ' 已替使魔圍上。'; }
      return m;
    }
    if (tab === 'sell') {
      if (!MATERIALS[id]) return '沒有這個素材。';
      if (shop && shop.buys.length && !shop.buys.includes(id)) return '這間店不收這個素材。';
      const have = state.materials[id] || 0, n = Math.min(qty, have);
      if (!n) return '沒有這個素材了。';
      const total = sellPriceOf(id) * n;
      state.materials[id] = have - n; p.col += total;
      if (npc) addAffinity(npc.id, AFFINITY.perTrade);
      save(); fx(npc, total);
      return `賣出「${MATERIALS[id].name}」×${n}，獲得 ${total.toLocaleString()} Col。`;
    }
    // bag
    const def = ITEMS[id]; if (!def) return '沒有這個道具。';
    if (def.kind === 'armor') {
      if (!state.armorOwned.includes(id)) return '尚未持有這件防具。';
      if (state.equipped[def.slot] === id) delete state.equipped[def.slot];
      else state.equipped[def.slot] = id;
      save(); kernel.Snd.ui(); applyArmorVisual();
      return `${state.equipped[def.slot] === id ? '裝備上身' : '卸下'}了「${def.name}」。總防禦 ${totalDef()}，減傷 ${(mitigation() * 100).toFixed(1)}%。`;
    }
    if ((state.items[id] || 0) <= 0) return '數量不足。';
    if (def.equipScarf) { state.scarfOn = !state.scarfOn; save(); applyArmorVisual(); kernel.Snd.ui();
      return state.scarfOn ? `替使魔圍上了「${def.name}」。` : `取下了使魔的「${def.name}」。`; }
    if (def.heal && !def.buff && p.hp >= p.maxhp) return 'HP 已全滿，先留著吧（未消耗）。';
    /* 弱 buff/重複染料/採集已滿不白消耗：無任何實際增益就擋下 */
    const gains = (def.heal && p.hp < p.maxhp) || (def.buff && (p.buff||0) < def.buff)
      || (def.stealth && (p.stealthT||0) < def.stealth) || (def.gather && state.gatherCharges < 20)
      || (def.dye && state.dye !== def.dye) || def.openCrate || def.kind === 'flower';
    if (!gains) return '目前效果已不弱於這個道具，先留著吧（未消耗）。';
    state.items[id]--;
    const notes = [];
    if (def.heal) { const got = Math.min(def.heal, p.maxhp - p.hp); p.hp += got; notes.push(`HP 回復 ${got}`); }
    if (def.buff) { p.buff = Math.max(p.buff, def.buff); notes.push(`劍技提升 ${def.buff} 秒`); }
    if (def.stealth) { p.stealthT = Math.max(p.stealthT || 0, def.stealth);
      notes.push(`怪物感知縮短 45%（${def.stealth} 秒）`); }
    if (def.gather) { state.gatherCharges = Math.min(20, state.gatherCharges + def.gather);
      notes.push(`接下來 ${state.gatherCharges} 次採集各額外 +1 素材`); }
    if (def.dye) { state.dye = def.dye; applyArmorVisual(); notes.push('身上防具染成櫻粉色'); }
    if (def.openCrate) { const pool = ['gerbera-petal', 'vine-fiber', 'bee-wax', 'pollen-crystal-raw', 'dew-essence'];
      const got = {}; const n = 3 + ((Math.random() * 3) | 0);
      for (let i = 0; i < n; i++) { const m = pool[(Math.random() * pool.length) | 0];
        got[m] = (got[m] || 0) + 1; state.materials[m] = (state.materials[m] || 0) + 1; }
      notes.push('拆出 ' + Object.entries(got).map(([m, c]) => `${MATERIALS[m].name}×${c}`).join('、')); }
    if (def.kind === 'flower' && kernel.giveFlower) { kernel.giveFlower(def.name); notes.push('拿在手上，可送給 NPC'); }
    save(); fx(null, 0);
    return `使用了「${def.name}」${notes.length ? '：' + notes.join('；') : ''}。`;
  },
  snapshot: () => JSON.parse(JSON.stringify(state)),
  restore(s) { if (!s || typeof s !== 'object') return false;
    for (const k of Object.keys(state)) state[k] = s[k];
    sanitizeState(); trade.haggleOff = 0;
    save(); applyArmorVisual(); return true; },
};

/* 攤位/倉庫場景互動點（nearestInteract 的 cand 注入） */
function tradeInteract(cand) {
  for (const s of SHOPS) if (s.stall)
    cand(s.stall[0], s.stall[1], 2.6, `交易・${s.name}`, () => {
      const npc = s.npc ? kernel.npcs.find(n => n.id === s.npc) : null;
      ui.open(s, npc);
    });
}

export function register(context) {
  kernel = context;
  kernel.trade = trade;
  kernel.tradeInteract = tradeInteract;
}
export async function init(context) {
  kernel = context;
  load();
  ui = createTradeUI(kernel, trade);
  /* 防具減傷：包裝 damagePlayer（Boss/怪物傷害皆經此） */
  const origDamage = kernel.damagePlayer;
  if (origDamage && !origDamage._tradeWrapped) {
    const wrapped = (dmg, from) => {
      if (!(dmg > 0)) return; /* 零/負傷害不包裝成 1 點 */
      const m = mitigation();
      const dealt = m > 0 ? Math.round(dmg * (1 - m)) : dmg;
      if (dealt > 0) origDamage(dealt, from);
    };
    wrapped._tradeWrapped = true;
    kernel.damagePlayer = wrapped;
  }
  kernel._mark?.('trade');
}
