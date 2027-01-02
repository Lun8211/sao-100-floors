# 共用菁英魔物（elite）

同一種魔物偶爾以強化版出現，名字後面加上「[菁英]」。倍率、掉落加成、出現規則與外觀只有這一份，玩家在每一層遇到的是同一套。不需要新模型。`elite.js` 是純邏輯；`elite-look.js` 只改材質的程式碼，也不匯入 three.js。

## 用法

```js
import { ELITE, FIELD, createElites, stronger } from '../../shared/elite/elite.js';

const elites = createElites({
  key: 'f085.elites', store,                        // 存檔的鍵，每層各自一個
  rules: { ...FIELD, safe: { stone: 18 }, never: ['金鱸'] },
  near: (x, z, safe, reach) => gates.some((g) => Math.hypot(g.x - x, g.z - z) < Math.max(safe.stone, reach)),
  vary: (spec) => stronger(spec, { health: ['hp'], harm: ['atk'], scale: ['reach'] }),
});

// 魔物每次出現（含重生）時問一次；ground 是這一區的代號
const spec = elites.roll(ground, { kind, at: [x, z], stroll: 10 }, foe, normal) ?? normal;
// 被擊倒：是菁英的話，這一區開始等
elites.fell(ground, foe);
// 收起這一區
elites.left(ground);
```

- `stronger(spec, 欄位)` 按欄位名稱放大一份數值並改名。攻擊有好幾招、碰撞由多個圓組成的樓層，傳自己的 `vary(spec, place)`。
- `place` 另可給 `patrol`（巡邏點，每一公尺都檢查）與 `novice`（新手任務用的，不會是菁英）。`spec.sense` 是警戒距離。
- `roll` 的結果要用到整個生命：體力、傷害、攻擊範圍、碰撞、地上的預警與模型大小都要跟著 `ELITE.scale`。
- 掉落：`ELITE.drops.sure` 是普通掉落至少幾份，`rare` 乘在稀有掉落的機率上。
- `elites.force = true`：下一隻出現的一定是，測試用。

## 外觀

要在戰鬥距離一眼認出，而且不只靠顏色：身體壓暗、描一圈骨白色的邊、體型大一成、名牌寫出「[菁英]」。

```js
import { createEliteLook } from '../../shared/elite/elite-look.js';
import { createOutline } from '../../shared/outline/outline.js';

const look = createEliteLook();
for (const m of materials) look.add(m, { glow: true });   // 這一隻自己的材質；glow：自發光也變色
look.wear(ELITE.hue, ELITE.shade);                        // look.wear() 變回原色
outlines.add(id, model, ELITE.line);                      // 不是菁英時 outlines.show(id, false)
```

描邊多一次繪製和同樣的三角面數，其餘不增加。

## 預設數值

見 `elite.js` 的 `ELITE` 與 `FIELD`。調整時採用的樓層會一起變，先確認打一隻的時間仍約為一般的兩倍。

## 測試

```
node --test "docs/shared/elite/tests/*.test.mjs"
```
