# 商店共用核心

依 [#411](https://github.com/waterdolphinkiller/sao-100-floors/issues/411)（商店買賣、庫存與補貨）與 [#410](https://github.com/waterdolphinkiller/sao-100-floors/issues/410)（物價與收購）製作的第一版。可選用，不含畫面、台詞與樓層資料。

## 用法

```js
import { createShop } from '../../shared/shop/shop.js';

const shop = createShop({
  id: 'harbor-stall',                       // 樓層內唯一
  shelf: { potion: { price: 100, stock: 3 }, water: { price: 5 } },   // 不寫 stock 為無限供應
  restock: { mode: 'daily' },               // 或 { mode: 'interval', everyMs }；省略則不補貨
  sellRatio: 0.4,                           // 收購倍率，預設 0.5
  basePrice: (id) => index[id]?.base_price_col,   // 建議接 #409 物品索引
  isKey: (id) => index[id]?.key === true,   // 關鍵物品拒收
  buyBackBudget: 500,                       // 每個補貨週期的收購上限，可省略
  now: () => Date.now(), wallet, inventory, persist: (state) => save(state),
});
```

- `wallet`：`col()`、`add(n)`（n 可為負）。`inventory`：`count`、`add`、`remove`，可選 `canAdd(id,n)` 判斷背包空間。
- `quote(id)`：回傳 `buy`、`sell`、`base`、`ratio`、`rounding`、`stock` 與拒絕原因 `buyReason`／`sellReason`，不更動背包。
- `buy(id,n,{txId})`、`sell(id,n,{txId})`：成交回 `{ok:true}`；失敗回 `{ok:false,reason}`，原因有 `not_sold`、`bad_price`、`out_of_stock`、`not_enough_col`、`bag_full`、`not_enough_items`、`key_item`、`no_price`、`budget_exhausted`、`bad_amount`、`remove_failed`、`buyback_above_price`、`subsidy_exhausted`、`save_failed`、`async_persist_unsupported`；與物品有關的失敗會附 `item`。檢查全部通過才一次扣款、給物、扣庫存。
- `txId`：畫面每次按下產生一個編號。同一編號重送只回傳先前結果，連按與讀檔後重送都不會重複成交。
- `persist(state)`：第一版只支援同步保存。成交後呼叫，丟出錯誤、回傳 `false` 或回傳 Promise 時，錢、背包、庫存、收購額與交易編號全部還原。
- 出售時先確認 `inventory.remove` 回傳 `true` 才付款；失敗回 `remove_failed`，狀態不變，可用同一 `txId` 重試。
- 售價、基準價、倍率與結算金額須為有限、非負的安全整數（倍率為有限非負數），否則回 `bad_price`，不改任何狀態。
- 同店同物品的收購價高於售價時預設拒收（`buyback_above_price`），避免買進賣回套利。跨店價差不受限。要刻意補貼，設 `subsidy: { limit }`，每個補貨週期最多補貼收購 `limit` 件。
- `toJSON()`／`load(data)`：存讀庫存、補貨週期、收購額與最近交易編號。版本或店名不符時回報並保留現狀。讀檔不會補滿，進入新週期才補。
- `rounding`：收購價取整方式，`floor`（預設）、`round`、`ceil`。

## 設定範例

藥草商只收藥材：

```js
createShop({ id: 'herbalist', shelf: { antidote: { price: 40 } },
  basePrice: (id) => (index[id]?.type === 'herb' ? index[id].base_price_col : undefined),   // 非藥材回 no_price
  sellRatio: 0.6, buyBackBudget: 200, restock: { mode: 'daily' }, now, wallet, inventory });
```

武器店依品質與剩餘耐久估價（`basePrice` 回傳整數，取整由樓層決定）：

```js
const QUALITY = { common: 1, fine: 1.5, rare: 2 };
createShop({ id: 'smithy', sellRatio: 0.4, now, wallet, inventory,
  basePrice: (id) => {
    const w = bag.weapon(id); if (!w) return undefined;
    return Math.floor(index[w.kind].base_price_col * QUALITY[w.quality] * (w.durability / w.maxDurability));
  } });
```

## 未定事項

- 每日補貨預設以 UTC 日期切換，樓層可用 `restock.dayOf(ms)` 換成塔鐘或本地時間。
- `restock.forward: true`：時鐘往回調時不補貨；`dayOf` 的文字要能依先後排序（如 `2026-01-31`）。預設換成任何不同的一天都補。
- #386 定案前不寫入共用存檔，由樓層自己保存 `toJSON()`。
- 物品基準價來源待 #409 物品索引，暫由樓層的 `basePrice` 提供。
- 預設收購倍率 0.5 取 #410 例子 0.4 與 0.6 的中間值，可討論。

## 測試

```
node --test docs/shared/shop/tests/*.test.mjs
```
