# 共用翻滾（roll）

閃避用的翻滾：滾多遠、多快、何時無敵、往哪滾、身體怎麼翻。來源：第 24 層與第 85 層。角色是普通人形骨架就能用，不需要動畫檔。

- `roll.js`：數值與姿勢，不含 three.js 與 DOM。
- `roll-body.js`：把翻滾套到任何人形骨架，骨頭用名稱指定。
- `roll-dust.js`：選用，起步、背著地、起身時的塵土。
- `skin-hull.js`：量身體最低點，讓身體貼著地面。

`example.html` 用共用模型庫的 NPC 示範；`?npc=npc_kob_shield_guard` 換模型，`?wall=1` 牆邊，`?slope=0.2` 斜坡。

## 用法

`T` 是樓層自己的 three.js。

```js
import { createRoll } from '../../shared/roll/roll.js';
import { createRollBody, SKELETONS } from '../../shared/roll/roll-body.js';

const roll = createRoll();
const body = createRollBody(T, { root: hero, bones: SKELETONS.native, sword: { object: sword, length: 0.9 } });

// 按下翻滾：想去的方向、角色面向（弧度，往左為正）。冷卻中回傳 false
roll.start(moveYaw, hero.rotation.y);

// 每幀
const now = roll.step(dt);
if (now) move(Math.sin(now.way) * now.move, Math.cos(now.way) * now.move);
body.release();
mixer.update(dt);
body.apply(now);

// 被打中時
if (roll.safe) return;
```

角色在翻滾途中退場（換人、換層）時，呼叫他的 `body.release()` 與 `roll.stop()`，否則再上場時還停在翻滾的姿勢。

`body.release()` 每幀都要放在 `mixer.update(dt)` 前面；漏掉的話，下一次 `apply()` 會用上一幀的姿勢蓋掉新的動畫。

`root` 站在地面上、面向 +Z，換算縮放後以公尺計。要在角色站直時建立，建立時會量一次模型；只量 `SkinnedMesh`，骨頭上只掛一般 `Mesh` 的角色照樣能滾，但不會做貼地修正。翻滾期間請保持 `root` 的朝向，側滾的轉身由模組處理。

`bones` 必填 `hips spine head upperR lowerR upperL lowerL thighR calfR thighL calfL`，選填 `chest neck handR handL footR footL`，值是骨頭名稱。`SKELETONS.native` 是共用模型庫自帶骨架的角色，`SKELETONS.auto` 是 `rig-loader.js` 自動綁骨的角色。

## 數值

`ROLL`：3.6 公尺、30 步（每秒 60 步）、全程無敵、從起步算 51 步後才能再滾。要改就傳 `createRoll({ ...ROLL, length: 3 })`。`safe` 是無敵的第一步與最後一步。

自己有固定步長迴圈的樓層可以只用 `rollStep(第幾步)`、`rollShare(時間比例)`、`rollWay(角度)`。方向偏後 100 度以上時改用後滾翻。

## 選項

`createRollBody(T, {...})`：

- `sword`：`{ object, length }`，劍身沿 `object` 的 +Y。劍會放平，劍尖不入地。
- `girth`：離骨頭多遠以內算身體，預設 0.17 公尺。更遠的披風、大衣、劍鞘不會把身體撐離地面。
- `loose`：頭髮或布料骨頭名稱的正規表示式，這些不算身體。
- `middle`：翻轉中心的高度，預設依骨架計算。
- `after(pose)`：每幀姿勢完成後呼叫。裙襬、長髮、披風、手指由樓層在這裡處理。

`body.apply(now, { grade, narrow })`：`grade` 是身體朝向每公尺上升多少；`narrow` 0 到 1，牆邊把劍收直。

`createRollDust(T, scene, { calm })`：`puff([x, y, z], [dx, dz], 幾團, 地面)`，地面有 `stone wood mud snow water grate`；每幀 `update(dt, camera)`，離場 `dispose()`。

## 限制

- 綁在髖部的披風、長裙、劍鞘會跟著身體翻，可能插進地面，需由樓層用 `after` 調整。
- 傷害、碰撞、音效與鏡頭由樓層負責。

## 測試

```
node --test "docs/shared/roll/tests/*.test.mjs"
```
