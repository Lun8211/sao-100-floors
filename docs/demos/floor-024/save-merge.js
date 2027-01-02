// ai_assisted: true · human_reviewed: false
// 共用存檔寫入途中，本機又改了同一筆資料時的合併：兩邊各自的增減都算。只有數字，不碰存檔。
// base 是雙方共同的起點，ours 是本機現在的內容，theirs 是剛寫進共用存檔的內容。三者都是 kv 裡的字串。
import { expToNext, perLevel, start, top } from './growth-data.js';

const parse = text => { try { return JSON.parse(text ?? 'null'); } catch { return undefined; } };
// 從 1 級算起一共拿過多少經驗。
const total = ({ level, exp }) => {
  let sum = exp;
  for (let l = 1; l < level; l++) sum += expToNext(l);
  return sum;
};
const growthOk = g => g?.version === 1 && [g.level, g.exp, g.str, g.agi].every(n => Number.isInteger(n) && n >= 0) && g.level >= 1 && g.level <= top;

function mergeGrowth(base, ours, theirs) {
  const from = parse(base) ?? { version: 1, level: start, exp: 0, str: 0, agi: 0 }, mine = parse(ours), now = parse(theirs);
  if (![from, mine, now].every(growthOk)) return ours;
  const next = { version: 1, level: now.level, exp: now.exp + total(mine) - total(from), str: now.str, agi: now.agi };
  // 只處理增加。經驗倒退代表別的情形（例如匯入），以本機為準。
  if (next.exp < now.exp) return ours;
  while (next.level < top && next.exp >= expToNext(next.level)) {
    next.exp -= expToNext(next.level);
    next.level++;
    next.str += perLevel.str;
    next.agi += perLevel.agi;
  }
  if (next.level >= top) next.exp = 0;
  return JSON.stringify(next);
}

const rows = text => text === undefined || text === null ? [] : parse(text)?.items;
const held = (list, id) => list.find(row => row.id === id)?.count ?? 0;

function mergeBag(base, ours, theirs) {
  const from = rows(base), mine = rows(ours), now = rows(theirs);
  if (![from, mine, now].every(Array.isArray)) return ours;
  const items = new Map(now.map(row => [row.id, { ...row }]));
  for (const id of new Set([...from, ...mine].map(row => row.id))) {
    const change = held(mine, id) - held(from, id);
    if (!change) continue;
    const count = held(now, id) + change;
    if (count > 0) items.set(id, { ...(items.get(id) ?? mine.find(row => row.id === id)), count });
    else items.delete(id);
  }
  return JSON.stringify({ version: 1, items: [...items.values()] });
}

const merges = { 'floor-024:growth': mergeGrowth, 'floor-024:bag': mergeBag };

// 沒有合併規則的鍵，兩邊都改過時以本機為準。
export function settleText(key, base, ours, theirs) {
  if (ours === base) return theirs;
  if (theirs === base || theirs === ours) return ours;
  return merges[key] ? merges[key](base, ours, theirs) : ours;
}
