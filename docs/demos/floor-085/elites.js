// 本層的「名字 [菁英]」：倍率、出現規則與存檔都用共用的 docs/shared/elite，和第 24 層同一套；這裡只有本層的傳送點與欄位名稱。
import { ELITE, FIELD, createElites, stronger } from '../../shared/elite/elite.js';
import { FOE_STATS } from './combat.js';
import { NODES } from './data.js';
import { KEYS } from './save.js';

const RULES = { ...FIELD, safe: { stone: 18 } }; // 離傳送點至少 18 公尺
const STROLL = 10; // 平常散步離出生點多遠（models.js 的 range）

const FIELDS = { health: ['hp'], harm: ['atk'], exp: [], scale: ['reach'] }; // 經驗在擊倒時乘
const made = new Map(Object.entries(FOE_STATS).map(([kind, S]) => [kind, stronger(S, FIELDS)]));
/** 這一隻的數值：一般就是 FOE_STATS，菁英是放大過的一份 */
export const statsOf = ({ kind, elite }) => (elite ? made.get(kind) : FOE_STATS[kind]);

/** want：'none' 不出現；'all' 每一區都有一隻（看畫面與測試用，擊倒後照樣要等） */
export function fieldElites({ store = null, now, random = Math.random, want = null } = {}) {
  const dice = createElites({ key: KEYS.elites, store, now, random: want === 'all' ? () => 0 : random, rules: want === 'none' ? { ...RULES, chance: 0 } : RULES,
    vary: ({ kind }) => made.get(kind), near: (x, y, safe, reach) => NODES.some((n) => Math.hypot(n.x - x, n.y - y) < Math.max(safe.stone, reach)) });
  const at = (f) => ({ kind: f.kind, at: [f.hx, f.hy], stroll: STROLL }), S = Object.fromEntries(Object.entries(FOE_STATS).map(([kind, s]) => [kind, { kind, sense: s.aggro }]));
  return {
    may: (f) => dice.may(at(f), S[f.kind]),
    /** 魔物 f 出現時問一次：這次是不是菁英 */
    roll: (f) => dice.roll(f.zone, at(f), f, S[f.kind]) !== null,
    /** f 被擊倒：是菁英的話這一區開始等 */
    fell: (f) => dice.fell(f.zone, f),
  };
}
