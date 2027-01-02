---
ai_assisted: true
ai_role: "Claude Code 依樓層文件與布局提案建置試玩"
---

# 第 085 層 · 尼德拉特與清流石窟 Demo

全層 3D 試玩：主城尼德拉特、五段野外、清流石窟與守層 Boss 三頭漩渦，加上商販與生活技能。地形與植被由程式產生；建築、魔物、Boss 與 NPC 是 `models/` 內的 glb，由 `scripts/build_floor_085_*.py`（Blender）產生，各附手機用 `_low`；每個腳本開頭寫明做哪些檔案，輸出到 `$FLOOR085_MODEL_DIR`。主角預設桐人，可切換亞絲娜、有紀，沿用第 24 層的 `hero_*.glb` 與 `arms*.glb`（CC BY-SA 4.0）；手機用同一處的 `hero_*_phone.glb`（約 9k 面），桌機的影子用 `hero_*_shade.glb`；武器手機版 `models/arms_phone.glb`、`arms_yuuki_phone.glb` 減為一半面數。故事、台詞、支線、物品與生活技能內容為原創補完，依[樓層文件](../../../floors/floor-085/README.md)與[主線](../../../floors/floor-085/story.md)。

```sh
python -m http.server 3000 --bind localhost --directory docs
```

開啟 `http://localhost:3000/demos/floor-085/`。先播 LINK START 開場，可按 SKIP。

## 操作

| 動作 | 桌機 | 手機 |
| --- | --- | --- |
| 移動、奔跑 | WASD／方向鍵，Shift 奔跑 | 左下搖桿，推到底奔跑 |
| 視角 | 拖曳轉視角，滾輪縮放 | 單指拖曳，雙指縮放 |
| 攻擊 | J 三段連擊 | 攻擊鍵 |
| 劍技 | K、L（桐人：水平迴旋、音速衝擊；亞絲娜：平行刺、流星；有紀：蛇咬、憤怒刺擊） | 兩個劍技鍵 |
| 切換主角 | Tab 依序、Shift+1/2/3 指定、選單「主角」鈕 | 共用介面右上的隊伍頭像 |
| 翻滾、格擋 | Space 翻滾，按住 Q 格擋 | 翻滾鍵、按住格擋鍵 |
| 互動、採集 | E | 互動鍵 |
| 對話 | Enter／E 下一句，Esc 跳過，數字鍵選擇 | 點「下一句」「跳過」與選項 |
| 小遊戲 | 按住 Space 或面板「按住」鍵，點畫面選擇 | 面板按鍵與點畫面 |
| 地圖 | M，或點右上小地圖 | 點右上小地圖 |
| 日誌、背包、圖鑑 | O 或「日誌」按鈕 | 「日誌」按鈕 |
| 關閉面板 | Esc | 面板的關閉鈕 |
| 日夜 | N | — |

- 卡頓時自動降低解析度，仍不夠再減少陰影與細節（共用 dynres，本層數字在 `look.js`）。網址參數：`?dynres=0` 不降解析度，`?quality=laptop|phone|low` 固定畫質，`?fps=1` 顯示幀率。
- 「音樂」按鈕同時開關配樂與音效（記住設定），第一次點擊或按鍵後才開始播放。iPhone 靜音鍵打開時仍有聲音，切到背景會暫停。
- 走近節點約 40 公尺即記為已發現，可從全層地圖傳送。
- 全層地圖：滾輪、雙指或 ＋／－ 縮放，拖動移動；點節點會在清單裡標出來，按清單上的名字才傳送。畫面操作是共用的 `docs/shared/floor-map`（S50），本層的標記在 `floor-map.js`。底圖由 `map-sheet.js` 依 `data.js` 的座標與地勢即時畫出，房屋、橋、石室與樹木由 `map-world.js` 讀取實際擺好的位置，所以改了場景不用另外改地圖；小地圖用同一張底圖。
- 鏡頭碰到建築、魔物或 Boss 會拉近，不會穿進去。
- HP 歸零後 2.6 秒在最後到過的節點重生，Boss 重置，任務進度不變。

## 路線

主線約 2 公里，以轉移門為原點、北為 +y。

1. **尼德拉特**：廣場、整備鋪、旅店與房舍。北街口木桶取巡路圖（第一章）。
2. **霧林道 → 豐饒林道 → 迷樹**：循三道白漆木樁前進，沿路有樹人與狂熱蕈菇。
3. **幻燈湖畔**：看三株花、扁石倒影與坡頂斜花，在圖上改路（第二章）。淺灘有鮮蟹，夜晚燈花發光。
4. **流水迴廊**：查看兩槽石釘，逆真正的水流找到石窟入口（第三章）。分流槽有毒蟹。
5. **水流機關房**：把入口導板轉向旁槽，過石脊後拉下回程拉桿（第四章）。
6. **圓形石廳**：Boss 戰（第五章），擊破後開放北側上行出口。尾聲可回北門看木桶上的新圖。

**支線**（主線推進後由 NPC 給出，記入日誌）
- 「兩隻左腳鞋」（岑舟，第二章後）：查鞋印、找右鞋、送回整備鋪。完成後岑舟換上成對的靴子。
- 「炭筆畫不住的箭頭」（邵衡，第三章後）：替兩處沖淡的標記選高於水痕的石面，巡路圖上多一道常駐流向箭頭。

## 系統

- **戰鬥**（`combat.js`）：HP／SP、三段連擊、兩個劍技、翻滾、格擋與彈開；異常狀態出血、暈眩、緩速、中毒、孢子（計時用共用 `docs/shared/status`，HP 旁有圖示）；樹人掃中緩速、蕈菇噴孢子、毒蟹帶毒、鮮蟹只舉鉗格擋。魔物攻擊前地面有紅色預兆（`ground-mark.js`，共用 `docs/shared/ground-warn`）：蕈菇是圓，樹人與蟹是正面的扇形，三個頭是圓；畫出來的範圍就是會受傷的範圍，貼著地面、在鞋底下。
- **街上的人**（`townsfolk.js`）：尼德拉特的廣場與往霧林道的街上有人走動，桌機最多同時畫 12 人、手機 4 人，入夜變少。只走石板與土路，遇到主角、鎮民與彼此會讓開。
- **天氣**（`weather.js`）：和釣魚用同一個時段天氣，每 15 分鐘一段，頭尾 40 秒漸變。雨天有雨絲、天色壓暗；霧天霧變近；洞裡與圓廳不下雨。手機不畫鏡頭前的近霧。
- **音效**（`sfx.js`）：腳步依腳下分石面、泥沙、草地與水；揮劍、命中（木、甲殼、軟的、濕的）、彈開、格擋、受傷與石泥水腳步用第 24 層的音效檔。雨天有雨聲，流水迴廊附近有水聲（都是即時合成，沒有音檔）。都不需要新的音檔。
- **劍光**（`blade-light.js`）：揮劍的軌跡、突刺的直光與命中處的斬痕，顏色和時機同第 24 層；手機沒有火花。沒在揮劍時不佔繪製次數。
- **翻滾**（`fight.js`、`hero.js`）：數值與姿勢取自共用模組 `docs/shared/roll`，身體由第 24 層 `poses.js` 擺，長 0.5 秒、3.6 公尺、全程無敵，冷卻 0.85 秒。偏後 100 度以上用後滾翻。旁邊有牆時劍貼身直立。長髮只在翻滾時擺動。量測與連續畫面：`python scripts/browser_floor_085_roll.py --shots 目錄`。
- **早按補出**（`combat.js` 的 `EarlyTap`）：攻擊、翻滾、劍技早按 0.3 秒內會記住最後一次，能動就做一次；補出的翻滾往當時推的方向。進入特寫、換人、重生、開啟對話、選單或合照後作廢。檢查：`python scripts/browser_floor_085_taps.py`。
- **大招特寫**（`burst.js`，共用 `docs/shared/burst`）：L 鍵劍技出手前停住戰鬥、鏡頭靠近臉、喊出招式名。特寫 1.2 秒，每場戰鬥每位主角只播一次，期間介面淡出、招式名在畫面下緣；同一場再放直接出招，只有主角旁的招式名小字，不停住戰鬥。沒有敵人纏鬥滿 4 秒算戰鬥結束；不在戰鬥中時只有第一次會播。傷害、SP 與冷卻不變。
- **Boss 三頭漩渦**（依[戰術頁](../../../floors/floor-085/boss.md)）：九條血條，三個頭輪流咬擊，咬完露出破綻可打。頭可各自破壞並計時重生；右頭破壞期間封印角消失、不放「環廳捲浪」。捲浪不能格擋，要退到外圈高階。戰鬥中有旁白、階段台詞與勝利字幕（`boss-lines.js`）。
- **對話**：對話框有立繪，表情依每句語氣切換（`portraits/`）。
- **NPC**：禾青、岑舟、邵衡三位任務 NPC，以及商販、漁夫、孩子三位路人，都是第 85 層專屬模型，有姿勢與表情。路人依章節與早午晚換話；漁夫中午與晚上到廣場，孩子晚上在花圃前玩，商販不動。任務 NPC 也有各章閒聊。
- **[菁英]**（`elites.js`，共用 `docs/shared/elite`，數值與第 24 層相同）：野外魔物每次出現有 8% 是「名字 [菁英]」，一區同時最多一隻，擊倒後十分鐘內不再出現，不站在傳送點旁。體型大一成、身體壓暗並描一圈骨白色的邊、名牌用金色大字；HP 2 倍、攻擊 1.25 倍、經驗 2 倍，打一隻的時間約為一般的兩倍，最常見的掉落必得、稀有掉落機率 2.5 倍；動作與出招時間不變。
- **掉落**（`drops.js`）：四張掉落表（樹人、蕈菇、蟹、Boss），四個稀有度。魔物掉落在地上，走近 1.8 公尺自動拾取；Boss 掉落在首次擊敗時直接放進背包，列在結算畫面。
- **日誌與圖鑑**（`journal.js`、`codex.js`、`codex-life.js`）：任務頁列主線與已接支線；背包頁；圖鑑頁分魔物、地點、物品、魚、藥草、礦石、煉金與商品，第一次擊敗、到訪或取得才解鎖。
- **商販**（`shop.js`、`shop-data.js`）：和廣場商販說完話開店。貨架 10 種（藥水、餌、採集工具、料理材料），收購 33 種，每天收購上限 9,600 Col，玩家本地時間午夜補貨並重置額度。起始 1,620 Col。
- **生活技能**（`life.js`、`life-data.js`）：釣魚 6 處（湖畔 3、迴廊 2、石窟 1，石窟要開石脊後）、採藥 6 處（霧林道、豐饒林道）、採礦 5 處（石窟到機關房）、主城煉金台 1 座。魚 8、藥草 8、礦石 5、煉金配方 5；上鉤的魚依時段（晨午暮夜）與天氣（晴、霧、小雨，每 15 分鐘輪換）不同。收購清單上的每種物品都有取得來源。**需要共用小遊戲 `docs/shared/minigames`，見下方「共用模組」。**
- **配樂與音效**：六首循環曲（Ogg，不支援的瀏覽器改播同名 `.mp3`）依區域交叉淡化，Boss 剩 6 條血換第二段（見 [audio/README.md](audio/README.md)）。音效是 WebAudio 即時合成，包括草、石、水三種腳步，以及劍擊、拾取、介面點擊。

## 載入

模型與貼圖都經過 `files.js` 下載，用共用的 `docs/shared/assets`：20 秒沒有收到資料就當作失敗。數字、進度條與說明在 `loading.js`，只計算真的完成的檔案。

- **必要的檔案**（建築、岩壁、石窟、魔物、Boss、小道具、地面貼圖、進場的主角）：失敗後自動再試一次；還是不行就說出有幾個檔案沒有下載完，並顯示「再試一次」，只重抓失敗的檔案。存檔不會被動到。
- **可以沒有的檔案**：街坊與希爾文先用簡單的外型，一樣能說話；天空先用漸層色，遠山先不畫；下載不到身形模型時，那種身形的路人先不出現。每 30 秒再試一次，好了就換上。立繪下載不到就不顯示。
- **網路很慢**：下載中會顯示已收到多少 MB；8 秒沒有新資料時說明還在等。
- **程式檔下載不到或啟動出錯**：同一個位置顯示說明，「再試一次」會重新載入網頁。
- 生活技能的小遊戲程式下載不到時，這次進場沒有採集點，重新載入網頁才會再試。

## 存檔

進度存在 localStorage 的 `floor-085:save`，做法是共用的 `docs/shared/aincrad-save/floor-save.js`（和第 24 層同一份），本層的名稱在 `save.js`。

- 內容：經驗值（等級由它算出）、Col、背包、工具耐久、商店庫存、主線與支線、圖鑑、已發現地點、目前主角、音樂與日夜設定。改版前的 `f085.*` 鍵第一次開啟時會搬進來。
- 不存：確切位置、HP、進行中的藥水效果。重新載入後在最後到過的地點滿血開始；最後在圓廳的，退到流水閘門機關房。
- 變動後約半秒寫入，離開頁面時立刻寫入。Boss 戰中不寫入，中途離開等於沒打；設定與主角除外。
- 日誌的「存檔」分頁可以匯出、匯入、重新開始。瀏覽器不能保存、空間不足、存檔毀損、另一個分頁較新，或暫時無法確認有沒有較新的進度時會提示。

## 共用模組

只引用，不修改也不複製共用檔。第 24 層優化過的項目兩層用同一份檔案，`scripts/test_floor_085_shared.mjs` 會檢查本層仍在引用、沒有另寫複本；新增共用項目時在該檔加一列。

| 模組 | 用途 |
| --- | --- |
| `docs/shared/texture-rest/` | 看不到的地方不佔顯示卡 `createPlaceRest`（哪些東西在哪裡看得到列在 `rest.js`）、陰影貼圖只留一份深度 `leanShadow` |
| `docs/shared/assets/assets.js` | 下載模型與貼圖 `createAssets` |
| `docs/shared/life-skills/life-skills.js` | 背包 `createInventory` |
| `docs/shared/quest-log/quest-log.js` | 主線與支線 `defineQuests`、`createQuestLog` |
| `docs/shared/shop/shop.js` | 商販 `createShop` |
| `docs/shared/camera/follow-camera.js` | 鏡頭 `clearDistance` |
| `docs/shared/link-start-login.js` | 開場 |
| `docs/shared/minigames/` | 生活技能小遊戲（以開關控制） |
| `docs/shared/ground-warn/ground-warn.js` | 攻擊預兆 `createGroundWarn` |
| `docs/shared/elite/` | [菁英] 的倍率、出現規則與換色 `createElites`、`createEliteLook` |
| `docs/shared/outline/outline.js` | [菁英] 的描邊 `createOutline` |
| `docs/shared/interact/target.js` | 互動提示選哪一個 `createInteractTargets` |
| `docs/shared/status/status.js` | 異常狀態 `createStatus` |
| `docs/shared/sword-trail/sword-trail.js` | 劍光與斬痕 `createSwordTrail` |
| `docs/shared/town-life/` | 街上走動的人 `createTownCrowd`；人物模型沿用第 24 層的 `crowd_*.glb` |
| `docs/shared/near-weather/near-weather.mjs` | 鏡頭前的雨絲與近霧 `createNearWeather` |

three.js 沿用第 041 層的 r170 模組，GLTFLoader 沿用第 010 層 vendor，都以相對路徑匯入。

**生活技能由 `data.js` 的 `FLOOR.minigames` 開關控制**，目前為 `true`。關閉時不放採集點、也不會對 `/shared/minigames/` 發出任何請求，所以主控台零錯誤。本機測試可在網址加 `?minigames=1` 打開（模組要在才能用）。

## 網址參數

| 參數 | 作用 |
| --- | --- |
| `?nologin` 或 `#map` | 略過開場 |
| `?node=<id 或編號>` | 從指定節點開始，例如 `?node=lake` 或 `?node=5` |
| `?all` | 解鎖全部傳送點 |
| `?night=1` | 夜晚開始 |
| `?elites=all`／`none` | 每一區都有一隻菁英（擊倒後照樣要等）／都不出現 |
| `?weather=clear`／`fog`／`rain` | 固定天氣 |
| `?low` | 強制手機規格（載入 `_low` 模型、精簡場景、關後製） |
| `?post=0`／`?post=1` | 關閉／開啟後製 |
| `?minigames=1` | 打開生活技能（`FLOOR.minigames` 為 `false` 時的本機測試用） |
| H 鍵 | 除錯：交戰中直接破壞 Boss 右頭；未交戰時切換右頭顯示 |

## 存檔

都在 `localStorage`，帶版本號，損壞或不合理的值會回到安全的預設。

| 鍵 | 內容 |
| --- | --- |
| `f085.quest` | 主線進度與圖鑑解鎖 |
| `f085.sidequests` | 支線 |
| `f085.bag` | 背包 |
| `f085.col` | Col |
| `f085.shop` | 商販庫存與當日收購額 |
| `f085.discovered` | 已發現節點 |
| `f085.mute` | 靜音 |

清掉以上鍵即可從頭玩。

## 檢查

```sh
node scripts/test_floor_085.mjs          # 資料、幾何、戰鬥、任務、掉落、商販、生活技能、模型大小
python scripts/browser_floor_085.py      # 瀏覽器測試（msedge）；加 --shots DIR 輸出截圖
python scripts/browser_floor_085_clip.py                    # 穿模：主角走得到的每一點對照畫面上的面，三位主角實際走、跑、翻滾撞牆，任務點與採集點都到得了；--area rest 檢查石窟以外
python scripts/browser_floor_085_play.py --part arrive      # 用真的按鍵、滑鼠與觸控玩一遍，共 19 段；--view 可選 laptop、portrait、landscape
python scripts/browser_floor_085_sweep.py --view desktop   # 九區各轉八個方向的整幀上限；另有 portrait、landscape、message（提示訊息）、boss（Boss 戰介面不重疊），--hero 換主角，--part 1/2 分半跑
node --test scripts/test_floor_085_loading.mjs   # 載入畫面的數字、下載失敗後的重試
python scripts/browser_floor_085_load.py    # 擋住必要與可以沒有的檔案、放慢網路、擋住程式檔；--only laptop|phone
node scripts/test_floor_085_phone.mjs    # 走跑步態、聲音啟用與背景暫停
python scripts/browser_floor_085_phone.py --part turn      # 手機轉向；另有 panels（橫式各面板點得到）、walk（實際速度），--browser webkit|chromium
node --test scripts/test_floor_085_map.mjs    # 全層地圖的標記與地物
python scripts/browser_floor_085_map.py       # 全層地圖：四種畫面大小的縮放、拖動、雙指、地名不重疊、關閉鈕與傳送
node --test scripts/test_floor_085_channel.mjs scripts/test_floor_085_scenes.mjs   # 機關房主槽、迴廊踏階、迷宮樹幹：畫出來的跟擋路、腳下的高度比對
python scripts/browser_floor_085_scenes.py --part pictures --size laptop   # 三個場景改動前後對照；另有 walk（實走槽邊、石脊、踏階、樹幹，量迴廊水聲），--size 可選 portrait、landscape
python scripts/bake_floor_085_far.py     # 改過 bld_*_low.glb 後重算遠處建築的可見三角形
python scripts/validate_demos.py
python scripts/validate_floors.py
```

瀏覽器測試涵蓋：對話與跳過、立繪、湖畔選擇重選、擊倒魔物、破右頭封印捲浪、Boss 字幕與擊破結算、圖鑑解鎖、商販買賣、生活技能開關（關閉時無採集點、無 `/shared/minigames/` 請求）、建築碰撞、全層地圖傳送、手機搖桿，以及手機每個景點 ≤ 50,000 三角面。

共用小遊戲還沒合併時，設定 `F085_MINIGAMES=<共用小遊戲目錄>` 再跑瀏覽器測試：測試伺服器把該目錄疊在 `/shared/minigames/` 下，並以 `?minigames=1` 開啟，測四種生活技能。

## 素材來源

- 模型：自製（AI 協作），由 `scripts/build_floor_085_*.py` 產生；居民的人形底模改作自 VRoid 的 CC0 模型。
- 天空與遠景貼圖、角色頭像與大部分物品圖示：AI 影像生成工具產生，再以程式裁切與壓縮。
- 音樂：見 `audio/README.md`。

以上均以 CC BY-SA 4.0 釋出。

## 尚未實作

- Last Attack 獎勵（結算畫面顯示「待定」）；Boss 經驗與 Col 為暫定值。
- 頭部破綻沿用咬擊動作停在命中幀，還沒有專用的低垂動作。
- 料理、鍛造與裝備。
- 名號飛龍「希爾文」尚未放進場景。
- 手機只在瀏覽器模擬測過。
