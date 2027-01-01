// life-skills.js — Floor 007 生活技能與情報販子分支。
// 獨立模組：料理／釣魚熟練度、稀有魚圖鑑、NPC 二選一。
// 進度存 localStorage（失敗靜默降級為本次工作階段），零外部依賴。

const FISH_DEX = [
{ id: 'aegean-tuna', name: '愛琴海藍鰭金槍', rank: 'SR', note: '常夏南岸深水區'},
{ id: 'volupta-bream', name: '沃爾普塔黃金鯛', rank: 'SSR', note: '夜賽燈火下較易上鉤'},
{ id: 'moon-jelly', name: '月光水晶水母', rank: 'R', note: '發光體可入菜提鮮'},
];
const STORAGE_KEY = 'f007_life_v1';
const clampSkill = (v) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));

function loadState(storage) {
const base = { cook: 15, fish: 10, caught: []};
try {
const raw = storage?.getItem(STORAGE_KEY);
if (!raw) return base;
const parsed = JSON.parse(raw);
return {
cook: clampSkill(parsed.cook?? base.cook),
fish: clampSkill(parsed.fish?? base.fish),
caught: Array.isArray(parsed.caught)
? parsed.caught.filter((id) => FISH_DEX.some((f) => f.id === id))
: [],
};
} catch {
return base;
}
}

function safeStorage() {
try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } // 封鎖儲存時存取本身會拋 SecurityError
}

export function createLifeSkills({
onStatus = () => {},
onHeatBuff = () => {},
onChips = () => {},
getChips = () => Infinity,
heatBuffMs = 180000, // provisional 3 分鐘，規格未定時長
fishCooldownMs = 8000, // provisional 拋竿冷卻，規格未定
fishCost = 10, // provisional 每竿魚餌成本 VC，規格未定
now = () => Date.now(),
storage = safeStorage(),
random = Math.random,
onBrokerComplete = () => {},
} = {}) {
const state = loadState(storage);
const save = () => {
try { storage?.setItem(STORAGE_KEY, JSON.stringify(state));} catch { /* 私密模式等情境靜默降級 */}
};

let panel = null;
if (typeof document!== 'undefined') {
panel = document.createElement('aside');
panel.setAttribute('aria-label', '生活技能與情報販子');
panel.style.cssText = [
'display:none', 'position:fixed', 'left:50%', 'top:50%',
'transform:translate(-50%,-50%)', 'z-index:24',
'width:min(350px,calc(100vw - 28px))', 'max-height:calc(100dvh - 40px)',
'overflow:auto', 'background:rgba(11,41,71,.94)', 'color:#fff8e6',
'border:1px solid rgba(255,209,102,.6)', 'border-radius:16px',
'padding:16px', 'backdrop-filter:blur(12px)',
'font-size:13px', 'line-height:1.55',
'box-shadow:0 18px 48px rgba(0,0,0,.42)',
].join(';');
document.body.append(panel);
}

const close = () => { if (panel) panel.style.display = 'none';};
const isOpen = () => Boolean(panel && panel.style.display!== 'none');

function el(tag, text, style) {
const node = document.createElement(tag);
if (text!= null) node.textContent = text;
if (style) node.style.cssText = style;
return node;
}
function button(label, onClick, primary = false) {
const btn = el('button', label, [
'min-height:44px', 'padding:8px 12px', 'border-radius:10px',
'border:1px solid rgba(255,209,102,.65)', 'cursor:pointer',
primary? 'background:linear-gradient(135deg,#d9a441,#ff6a22);color:#1a0d00;font-weight:800'
: 'background:rgba(255,248,230,.12);color:#fff8e6',
].join(';'));
btn.type = 'button';
btn.addEventListener('click', onClick);
return btn;
}
function skillBar(label, value) {
const wrap = el('div', null, 'margin:10px 0');
const head = el('div', null, 'display:flex;justify-content:space-between;gap:12px');
head.append(el('span', label), el('b', `${value} / 100`));
const track = el('div', null, 'height:8px;background:rgba(255,255,255,.18);border-radius:99px;overflow:hidden;margin-top:4px');
const fill = el('div', null, `width:${value}%;height:100%;background:linear-gradient(90deg,#37d67a,#ffd166)`);
track.append(fill);
wrap.append(head, track);
return wrap;
}
function shell(title) {
panel.replaceChildren();
const head = el('div', null, 'display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:8px');
head.append(el('strong', title, 'font-size:15px'), button('關閉', close));
panel.append(head);
panel.style.display = 'block';
}

let heatTimer = null;
function cookMeal() {
state.cook = clampSkill(state.cook + 12);
save();
onHeatBuff(true);
clearTimeout(heatTimer);
heatTimer = setTimeout(() => { onHeatBuff(false); onStatus('🔥 耐熱料理效果結束（3 分鐘 provisional）'); }, heatBuffMs);
onStatus(`🍲 自炊耐熱料理完成（食材成本未登記 price_anchors，provisional），料理熟練度 ${state.cook}。火龍吐息傷害減半 3 分鐘（provisional）`);
if (isOpen()) openPanel();
return state.cook;
}

let lastCastAt = -Infinity;
const FISH_WEIGHTS = { R: 60, SR: 30, SSR: 10 }; // provisional 稀有度權重，規格未定
function castLine() {
const t = now();
if (t - lastCastAt < fishCooldownMs) {
onStatus(`🎣 魚還沒靠岸，${Math.ceil((fishCooldownMs - (t - lastCastAt)) / 1000)} 秒後再拋竿（冷卻 provisional）`);
return false;
}
if (getChips() < fishCost) {
onStatus(`🎣 魚餌要 ${fishCost} VC（provisional），目前 ${getChips()} VC，未扣款`);
return false;
}
lastCastAt = t;
onChips(-fishCost);
state.fish = clampSkill(state.fish + 10);
const roll = random() * 100;
const wantRank = roll < FISH_WEIGHTS.R ? 'R' : roll < FISH_WEIGHTS.R + FISH_WEIGHTS.SR ? 'SR' : 'SSR';
const pick = FISH_DEX.find((fish) => fish.rank === wantRank) ?? FISH_DEX[0];
const isNew =!state.caught.includes(pick.id);
if (isNew) state.caught.push(pick.id);
save();
onStatus(`🎣 釣到${pick.name} [${pick.rank}]${isNew? '，已登錄稀有魚圖鑑': '，圖鑑已有紀錄'}。釣魚熟練度 ${state.fish}`);
if (isOpen()) openPanel();
return pick;
}

function openPanel() {
if (!panel) return;
shell('🍲 生活技能・稀有魚圖鑑');
panel.append(
skillBar('🔥 料理熟練度', state.cook),
skillBar('🎣 釣魚熟練度', state.fish),
);
const actions = el('div', null, 'display:flex;gap:8px;margin:12px 0;flex-wrap:wrap');
const cookBtn = button('烹調耐熱料理', cookMeal, true);
const fishBtn = button('海濱拋竿釣魚', castLine);
cookBtn.style.flex = '1'; fishBtn.style.flex = '1';
actions.append(cookBtn, fishBtn);
panel.append(actions);
const dex = el('div', null, 'border-top:1px solid rgba(255,255,255,.22);padding-top:8px');
for (const fish of FISH_DEX) {
const unlocked = state.caught.includes(fish.id);
dex.append(el('div',
`${unlocked? '🐟': '❓'} ${unlocked? fish.name: '未解鎖'} [${fish.rank}] — ${fish.note}`,
`padding:4px 0;opacity:${unlocked? 1:.48}`));
}
panel.append(dex);
}

const INTEL_PRICE = 50; // provisional，規格只定先報價、附可信度，未定金額
function chooseNpc(option) {
// 灰帽規格：先報價、後內容，每句情報附可信度；不免費、不倒貼籌碼。
if ((option === 'intel' || option === 'caravan') && getChips() < INTEL_PRICE) {
onStatus(`🕵️ 灰帽：「${INTEL_PRICE} VC 都拿不出來？先去賺籌碼。」（目前 ${getChips()} VC，未扣款）`);
return false;
}
if (option === 'intel') {
onChips(-INTEL_PRICE); onBrokerComplete('intel');
onStatus(`🕵️ 灰帽收 ${INTEL_PRICE} VC（provisional）：「冷門聲浪在最後一分鐘暴增，別追。」可信度 70%`);
} else if (option === 'caravan') {
onChips(-INTEL_PRICE); onBrokerComplete('caravan');
onStatus(`🕵️ 灰帽收 ${INTEL_PRICE} VC（provisional）：「香料商隊走順風之路，斷供時耐熱料理漲價。」可信度 60%`);
} else if (option === 'free') {
// 灰帽規格：免費索取拒絕，給一條去問老麥的線索（npc-informant 壓力測試）。
onStatus('🕵️ 灰帽：「免費的我不賣。可信度 100% 的建議——去問海濱的老麥。」');
} else {
return false;
}
close();
return true;
}

function openNpcDialogue() {
if (!panel) return;
shell('🕵️ 賭場情報販子');
panel.append(el('p', '「先報價：每條 50 VC（provisional），附可信度。不免費，也不倒貼。鬥技場注碼，還是香料商隊路線？」', 'margin:8px 0 12px'));
const options = el('div', null, 'display:grid;gap:8px');
options.append(
button('A. 買鬥技場情報（-50 VC，可信度 70%）', () => chooseNpc('intel')),
button('B. 買商隊路線情報（-50 VC，可信度 60%）', () => chooseNpc('caravan'), true),
button('免費問一條', () => chooseNpc('free')),
button('先離開', close),
);
panel.append(options);
}

return { openPanel, openNpcDialogue, close, isOpen, cookMeal, castLine, chooseNpc, state};
}
