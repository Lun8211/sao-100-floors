// 「名字 [菁英]」：同一種魔物偶爾出現的強化版。倍率、掉落加成與出現規則只有這一份，每層的玩家遇到的是同一套。
// 純邏輯，不需要 three.js 或 DOM。換色在 elite-look.js。用法見 README.md。

// 比原本的那一隻強多少。模型、動作、出招時間與特色都不變。
export const ELITE = Object.freeze({
  suffix: ' [菁英]',
  health: 2, harm: 1.25, exp: 2,                 // 體力、攻擊、經驗的倍率
  scale: 1.12,                                   // 模型與量在牠身上的一切：身體、攻擊範圍、地上的預警
  hue: 2.3,                                      // 顏色在色環上轉幾弧度，明暗不變
  shade: .5,                                     // 整個壓暗
  line: Object.freeze({ color: 0xe6d3a3, width: 2.4 }), // 描邊（共用 outline）：骨白色，和壓暗的身體一明一暗，不靠顏色也分得出來
  drops: Object.freeze({ sure: 1, rare: 2.5 }),  // 普通掉落至少幾份；稀有掉落的機率乘上多少
});

// 在野外怎麼出現。長度為公尺，時間為秒。
export const FIELD = Object.freeze({
  chance: .08,      // 每次有魔物出現時的機率
  most: 1,          // 一區同時最多幾隻
  cooldown: 600,    // 擊倒後這一區要等多久；關掉網頁也照算
  spare: 2,         // 不站在看得到剛傳送來的人的地方：警戒距離＋散步範圍，再多留這麼多
  notice: 16,       // 走到這麼近就顯示名牌
  safe: Object.freeze({}),   // 離傳送門、碼頭等地點至少多遠；鍵由樓層自訂，原樣交給 near
  never: Object.freeze([]),  // 不會變成菁英的種類：活動用、本來就稀有、任務指定
});

export const eliteName = (name, { suffix } = ELITE) => name + suffix;

/** 最單純的強化：按欄位名稱放大一份數值，原本的不動。攻擊有好幾招的樓層改傳自己的 vary。
    fields：{ health, harm, exp, scale } 各是要放大的欄位名稱；沒有的欄位略過 */
export function stronger(spec, { health = ['health'], harm = ['harm'], exp = ['exp'], scale = [] } = {}, elite = ELITE) {
  const out = { ...spec, name: eliteName(spec.name, elite) };
  for (const [keys, k, round] of [[health, elite.health, true], [harm, elite.harm, true], [exp, elite.exp, false], [scale, elite.scale, false]])
    for (const key of keys) if (spec[key] !== undefined) out[key] = round ? Math.round(spec[key] * k) : spec[key] * k;
  return out;
}

// 牠自己會站到的每個點：原地，或巡邏路線上每一公尺
function spots({ at, patrol }) {
  if (!(patrol?.length > 1)) return [at];
  const out = [at, patrol.at(-1)];
  for (let i = 1; i < patrol.length; i++) {
    const p = patrol[i - 1], q = patrol[i], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1])));
    for (let k = 0; k < n; k++) out.push([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]);
  }
  return out;
}

/**
 * 決定哪一隻是菁英，並記住每一區擊倒後的等待。
 * key 存檔用的鍵，每層各自一個；store 是 getItem／setItem，省略就只記到離開頁面。
 * near(x, z, safe, reach)：這個點離傳送門之類的地方是不是比 safe（FIELD.safe）或 reach 公尺還近。
 * vary(spec, place)：強化後的數值，同一份 spec 只算一次。random 傳回 [0,1)，now 傳回秒。
 */
export function createElites({ key, store = null, random = Math.random, now = () => Date.now() / 1000, near = () => false, vary = (spec) => stronger(spec), rules = FIELD }) {
  if (!key) throw new TypeError('elite: key is required');
  const grounds = new Map(), made = new Map();
  let waits = {};
  try { waits = JSON.parse(store?.getItem(key) ?? '{}') ?? {}; } catch { /* 存檔壞掉就當作沒有 */ }
  // 時鐘被調回去時，最多也只等一輪
  const stateOf = (id) => {
    if (!grounds.has(id)) grounds.set(id, { out: new Set(), until: Number.isFinite(waits[id]) ? Math.min(waits[id], now() + rules.cooldown) : -Infinity });
    return grounds.get(id);
  };
  function keep() {
    waits = Object.fromEntries([...Object.entries(waits), ...[...grounds].map(([id, { until }]) => [id, until])].filter(([, until]) => until > now()));
    try { store?.setItem(key, JSON.stringify(waits)); } catch { /* 存不下就只記到離開頁面 */ }
  }
  const may = (place, spec = {}) => !rules.never.includes(place.kind) && !place.novice
    && !spots(place).some(([x, z]) => near(x, z, rules.safe, (spec.sense ?? 0) + (place.stroll ?? 0) + rules.spare));
  return {
    /** 測試與看畫面用：下一隻出現的一定是，不管機率、等待與地點 */
    force: false,
    /** place：{ kind, at: [x, z], patrol?, stroll?, novice? }；spec.sense 是警戒距離 */
    may,
    /** ground 這一區的 foe 每次出現時問一次；傳回這次要用的數值，null 表示照原本的 */
    roll(ground, place, foe, spec) {
      const state = stateOf(ground);
      state.out.delete(foe);
      if (state.out.size >= rules.most || rules.never.includes(place.kind)) return null;
      if (this.force) this.force = false;
      else if (now() < state.until || !may(place, spec) || random() >= rules.chance) return null;
      state.out.add(foe);
      if (!made.has(spec)) made.set(spec, vary(spec, place));
      return made.get(spec);
    },
    /** foe 被擊倒。是菁英的話，這一區開始等 */
    fell(ground, foe) { const state = stateOf(ground); if (state.out.delete(foe)) { state.until = now() + rules.cooldown; keep(); } },
    /** 這一區收起來了：在場的不算，擊倒後的等待照算 */
    left(ground) { stateOf(ground).out.clear(); },
  };
}
