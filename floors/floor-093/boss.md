---
floor: 93
boss_id: "boss-floor-093"
name_zh: "未至黎明的夜天使"
name_en: "The Dawnless Angel"
hp_bars: 10
archetype: "人形單手劍士 × 植物共生"
recommended_raid_size: 48
weaknesses: ["光環轉暗後的停頓", "階段末露出的主根", "斬擊（翼與分身的細根）"]
last_attack_bonus: "負曉（Dawnbearer）"
anti_teleport_zone: true
ai_assisted: true
ai_role: "依層主指定的稱號、被動、終招與反英雄設定，協助設計外觀、四階段招式與判定；十三劍的名字、換人規則與鎧甲依層主 2026-12-24 的決定整理；被動「反英雄」與四招連擊的名稱、劍數與演出由層主 2026-12-25 指定，規則與數值由 AI 提案，照試玩版整理；雙翼改為櫻花瓣依層主 2026-12-28 的決定；日冕、她的步調、受到的傷害、Switch、變拍、編制與櫻滅依層主 2026-12-28 至 12-31 的決定，由 AI 照試玩版整理；已由層主逐字審校"
human_curator: "@NatsusakaCalice"
---

# 👹 未至黎明的夜天使（The Dawnless Angel）

> 「回去吧。再往上，只會有更多人死。」

![未至黎明的夜天使：舉起左手，把天上的極光織進雙翼](./assets/boss-key-visual.webp)

*第三階段開場，她把天上的極光收進雙翼。*

本檔的概念圖與動作分鏡由 AI（Codex 內建的 ImageGen）生成，層主挑選。它們是本專案原創的氛圍參考，不是官方視覺設定。圖和文字有出入時，以文字為準。

## 1. 人物：接得住她的劍的人

她是守誓騎士團的團長，也是魔櫻的第十三根樁。她為什麼非這麼做不可、為什麼停不下來，見 [`README.md`](./README.md) 第 0 節。

她總是先勸退，再出劍。戰鬥開始時，她只想讓這四十八個人也睡下去。打到最後，她才發現眼前有人接得住她的劍，也就有人能替她落下那一擊。

**她的誓**：README 第 2 節的四條誓約，她都立過，也都守著。她面對敵人從不背過身，只把背留給同伴。她用這個姿勢守著他們，也因此不必看他們的眼睛：她從來沒有問過他們願不願意。

**稱號與本名**：血條、系統提示與所有台詞都只用稱號「未至黎明的夜天使」。本名到終章〈早安〉才揭曉，戰鬥中不得出現。

## 2. 外觀與登場

| 部位 | 形象 | 構成與作用 |
| --- | --- | --- |
| 身形 | 女性，身高約 1.70 m，與玩家相近。藍黑色的鋼甲，肩、肘、膝與下襬嵌著櫻花色的卷草紋，始終是騎士的裝束 | 三條主根從背甲縫隙接入，連往樹幹 |
| 面容 | 不戴頭盔，也不戴面甲。淡櫻色頭髮，髮梢結霜，眼下有長年沒睡的青影 | 前三個階段垂著眼，只看玩家的劍。第四階段第一次正眼看人 |
| 雙翼 | 一對由櫻花瓣疊成的羽翼。翼根是夜色，越往尾端越淡，最後幾片散開，像正要飄走。翼骨像一根花枝，枝上開著櫻花 | 花瓣吸飽了光而發黑，越靠近尾端，放掉的光越多。離開翼面後，才完全變回淡粉色。可格擋、掀風與短距離滑翔，不能持續飛行 |
| 光環 | 立在頭後的一整圈極光。內緣白得刺眼，外緣的光幕像火舌一樣往外飄 | 看不見實體。光來自細如蛛絲的根線，和天上的極光是同一種線。亮度代表樹輸給她的光能。她的身形不大，遠處靠光環與雙翼辨認位置 |
| 日冕 | 光環外面散開的一圈絲光，像日蝕時的太陽，越後面的階段越長。每亮起一根樁，就從光環伸出一道長長的冕流，光環上也多亮一顆光珠 | 最多十二道，亮幾根樁就有幾道。沉睡者醒來就淡掉。她斬斷主根時，十二顆光珠一起滴落，冕流熄滅 |
| 武器 | 白鋼單手劍「未央」（Night Unending）。劍身是一段細長的透明晶體，一路收細到劍尖，像一條被輕輕扭過再凍住的光帶，從裡面透出極光青 | 布蘭特所鍛。全程只用這一把，不持盾 |
| 第二把劍 | 右腰掛著一把黑鋼單手劍「負曉」（Dawnbearer），護手與張開的劍根露在鞘口外，通體漆黑，結著十二年的霜，沒有光 | 與「未央」成對。戰鬥中從不拔出，是留給接得住她的劍的人，也就是 LA 獎勵 |

建模用的尺寸、色碼、拆件與提示詞見第 10 節。

**登場**：玩家走進庭院時，她正替樹根裡的一名沉睡者拂去肩上的霜。她起身轉向玩家，把沉睡者留在身後。夜色的花瓣在背後收攏成翼，光環亮起。樹根間隱約可見更多閉著眼睛的人，每個人都繫著一束光。

## 3. 場地

- 圓形石庭，直徑約 72 m。中央半徑 26 m 是交戰區，外圈是約 10 m 寬的走道，供隊伍重整。
- 全員入場後庭門關閉，戰鬥結束前無法離開。庭門的樣子見 [`map.yaml`](./map.yaml)。
- **結晶與藥水**：本庭院的標籤是 `anti_teleport_zone`。禁用轉移結晶；回復藥水、回復結晶與解毒結晶可以使用。使用時走得慢，也不能出劍，中途被打斷就沒有用掉。
- 十二根黑鋼樁沿外圈排列，每根都明顯比人高，鎖鏈由樁連向主幹。鎖鏈繃緊時會離地，可當掩體，也會擋住去路。樁頂嵌有晶體，用來顯示「反天使」的層數。每根樁都有一條很暗的細根線連到她身上。樁亮起時，光沿著線走過去，她就強了一截。
- 沉睡者位於場地外側的根壁內，玩家與 Boss 的攻擊都不會波及。
- 樹根破土前，石板會先隆起並抖落霜瓣。

| 標籤 | 轉移結晶 | 其他結晶 | 本層使用處 |
| --- | --- | --- | --- |
| `anti_teleport_zone` | 禁用 | 可用 | 眠櫻庭 |
| `anti_crystal_zone` | 禁用 | 禁用 | 無 |

這兩個標籤的定義依上游 [#448](https://github.com/waterdolphinkiller/sao-100-floors/issues/448) 於 2026-12-20 的決議。

## 4. 被動

時間、距離與百分比均為試作值，待實機調整。

### 櫻之路

她每次揮劍，都會在地面留下一道發光的花瓣軌跡。軌跡不造成傷害，她沿著軌跡移動時速度較快。玩家用劍掃過就能打散軌跡。

揮劍的招式才會留下軌跡。翼壓、根潮、花眠之擁、極光斷、斷想與終局不留，分身揮劍也不留。

軌跡會一直留到第四階段，成為終招「花落之日」的路線。留下越多，終招的節奏越快。

### 未至黎明

第一至第三階段，血條打到階段末尾就會鎖住，不再下降。樹還撐著她，她就不會倒。

- **第一、二階段末**：一條主根從地面浮起，連著她的背甲，同時她停下動作 12 秒。這是全隊 Switch 與集中進攻的時機，斬斷主根才能進入下一階段。這兩條主根是後來長進來的，沒有咬進樓層鋼骨，斬斷不會扯裂城區。
- **逾時**：主根沉回地下，她恢復行動，20 秒後再次露出。HP 不會回復。
- **第三階段末**：剩下的是最深的那一條，它咬著樓層鋼骨，玩家斬不斷。接下來發生的事，見第 6 節。

### 反天使

> 她不讓任何人死，所以沒有人贏得了她。

| 項目 | 規則 |
| --- | --- |
| 致命傷不殺人 | 玩家受到致命傷害時，HP 停在 1。夜色的花瓣聚過來把人蓋住，散落時變回淡粉，露出底下的樹根。玩家進入花眠，離開戰鬥 |
| 救得越多越強 | 場上每有一人花眠，就亮起一根黑鋼樁，她的傷害與移動速度各提高 3%。招式前兆的時間不會縮短 |
| 救援 | 隊友在 20 秒內斬斷樹根，就能救回，樁隨之熄滅。逾時則沉入根壁，到戰鬥結束才會醒，樁保持亮起。同一人每多睡一次，樹根就更難斬斷 |
| 殘影 | 樁亮著的時候，她揮劍之後約 0.5 秒，會再跟一道殘影，落在同一個地方。連斬只跟最後一劍，墜櫻、極光斷與斷想沒有。力道約四分之一，不會造成致命傷。可以閃避、格擋或彈反 |
| 十二樁全亮 | 剩下的人一起入睡，戰敗 |
| 消失 | 進入第四階段時失效，換成「反英雄」 |

HP 沒有歸零，所以不是復活。在前三個階段戰敗，也沒有人死亡：葛雷姆會趁夜把整隊人從根壁裡割出來，送回墓園。隊伍損失時間與部分裝備耐久，可以再次挑戰。第四階段的戰敗另計，見第 6 節。

#### 單挑

第二、第三階段各一次，在該階段的血量剩六成時發動。她把旁人隔開，只看眼前這一個人接不接得住。

1. 她把劍插進石板。細根從目標周圍 10 m 的石板升起，圍成一圈，把其他人擋在外面。
2. 離目標最近的一人來不及退開，被樹根包住，進入花眠，亮起一根樁。單挑結束以前，這個人的樹根斬不斷，20 秒的救援時間也還不開始算。
3. 目標讓她停頓三次，或撐過 20 秒，根圈就沉回地下。彈反造成的破綻與光環轉暗都算停頓。
4. 目標先倒下時，根圈也會沉回去，由外面的人救援。

### 反英雄

> 她一個人扛了十二年，所以不讓任何人一個人扛。

第四階段一開始就生效，接替「反天使」。「花落之日」也算在內。

| 項目 | 規則 |
| --- | --- |
| 疊層 | 她盯著同一個對手，每滿 5 秒多一層，最多五層 |
| 每一層 | 傷害與移動速度各多 4%，招式之間的空檔縮短 7%，連擊與「花落之日」的節奏快 2% |
| 疊滿五層 | 傷害與移動速度多兩成，空檔縮短三成半，節奏快一成 |
| 歸零 | 隊友用 Switch 接手，她換了對手，就全部歸零 |
| 不會變 | 前兆仍然至少 0.8 秒，彈反的時段也不變 |
| 看得出來 | 血條下方有五格，多一層就亮一格 |

- **和「不退」的差別**：「不退」看 10 m 內有沒有人能接手，「反英雄」看有沒有真的換人。隊友站在旁邊卻不接手，層數照樣往上疊。兩個被動可以同時生效，見第 5 節。
- **和「她的步調」相乘**：對手接得穩，又一直不換人，空檔會縮得最短，劍也最重。
- 失控的主根不受影響，那不是她的劍。

## 5. 共通機制

### 分身「花影」

細根束成人形，覆上花瓣，重現她的劍招。同時最多 3 具；若第 5 章導回餘熱，最多 4 具。分身承受少量傷害便會散開。分身和她一樣，只從目標的正面出劍。

| 辨識方式 | 本體 | 分身 |
| --- | --- | --- |
| 光環 | 有光環 | 沒有光環 |
| 花瓣 | 由身體向外流 | 由外向身體聚攏 |
| 腳步 | 踩碎霜瓣，有聲音，踩過的花瓣會短暫亮起 | 沒有腳步聲，花瓣也不發亮 |
| 配樂 | 主旋律 | 延後一小節的模仿聲部 |

齊斬時，本體與分身從同一點散開，全都站在目標正面的扇形內，本體的位置每次不同。彈反本體，分身就全部散開；要靠近本體才彈得到。

**殘影**是沒有成形的花影。細根追著她的劍路掃過去，還來不及束成人形，只帶起一道夜色的花瓣。它沒有身體，斬不散。

### 未央的武器被動「不退」

這是武器被動，不屬於第 4 節的 Boss 被動，四個階段都有效。「負曉」的武器被動同名，效果相反，見第 8 節。

- **條件**：獨自面對她的人，也就是 10 m 內沒有能接手 Switch 的隊友。
- **效果**：格擋或彈反未央時，被擊退的距離加倍。對方的劍沿著刃滑到寬闊的劍根就會停住，她再順勢把人推開。
- **不包含**：不提高傷害，不縮短前兆，也不造成僵直。
- **應對**：隊友保持在 10 m 內輪流接手，效果就不會啟動。
- **單挑**：根圈升起時，一律視為獨自面對。
- **第 13 劍**：只由一人站在線上迎戰，一律視為獨自面對。

### 光環亮度

前三個階段中，標有「轉暗」的招式結束後，光環會轉暗約 2.5 秒，雙翼同時下垂。這是 Switch 與集中進攻的時機。

### 她的步調

她只看對手的劍。對手彈開得越穩，她的下一劍來得越快；接得非常穩時，也重得多。只是擋住，她幾乎不會加快。對手被打中，她就放慢。

| 會變 | 不會變 |
| --- | --- |
| 招式之間的空檔、收招的時間、傷害（約 0.9–2.7 倍，接得普通時幾乎不變） | 前兆、彈反的時段、光環轉暗的破綻 |

終招「花落之日」的快慢不受步調影響，傷害會。

**認真起來**：對手接得夠穩，她就認真起來，畫面會提示。從開場算，大約是連續彈開三招。認真過一次就到底，之後被打中也不會變回去。從這時候起：

- 連擊與「花落之日」的間隔會變，見下面的「變拍」。
- 放劍技時被打中，滿血也可能一劍倒下，見下面的「受到的傷害」。
- 有隊友頂著時，玩家的血只恢復平常的七成。

### 受到的傷害

- **上限**：一劍最多打掉八成血，滿血不會被一劍打光。
- **放劍技時**：劍技收完之前被打中，那一下的傷害是 1.65 倍，殘影除外。她認真起來之後，這一下沒有八成的上限。

### Switch

彈開或擋住她、光環轉暗、放完劍技收招時，可以喊 Switch。兩名隊友與前排的盾衛輪流接手。

1. **交棒**：玩家往斜後方退開，隊友從身旁衝過去，落劍。
2. **頂著**：隊友替玩家擋。她面對新的對手，通常先試一招彈得開的：第一階段是拒步，第二、第三階段是舉劍致意，第四階段是直劈。
3. **接棒**：隊友彈開她的那一劍時，有 1.2 秒可以接回來。玩家選一招劍技衝進去，隊友退開。不管用哪一招劍技，她站不穩的時間都一樣：短的一下重，打完還能補一刀；長的總傷害最高。
4. **連攜**：交棒與接棒各算一次。第四次兩個人一起斬，之後隔 14 秒才能再來。沒接到，或隔超過 6 秒，次數就從頭算。

「花落之日」的空檔與主根浮起時，換手不走這一套，隊友直接頂上。喊得到的時間、距離與冷卻見 [`design-spec.yaml`](./design-spec.yaml) 的 `combat.player.switch`。

### 揮劍的重量

前三個階段，主根拖在她身後，每一次揮劍都要先踏穩。劍留在背後，到最後一刻才甩出來；收劍時身體再沉一截，才把劍從地上拖起來。

- 劍落在石板上，石板會裂開，結霜的碎屑跟著彈起。
- 沒有落地的一劍，也會把花瓣推開，過一會兒才飄回來。
- 被彈開時，劍停在兩劍相碰的地方，石板不裂。

### 連擊

斷想、終局、櫻滅、終末這四招叫連擊。一招分成幾串，同一串的劍一口氣落下，每劍只隔約 0.1–0.2 秒。

主根拖著她，劍就快不起來，所以主根斷得越多，她使得出的連擊越長、越快。第二階段只有三劍都慢的斷想；第三階段剩最後一條主根，才使得出終局，但還慢一些、輕一些。主根全斷之後，終局恢復全速，櫻滅與終末也到這時才會出現。

| 招式 | 劍數 | 每串幾劍 | 什麼時候出 |
| --- | --- | --- | --- |
| 斷想 | 三劍 | 1、1、1 | 第二階段的血量剩 45% 時，一定出一次。到了第三階段，是一般招式 |
| 終局 | 五劍 | 4、1 | 第三階段的血量剩 45% 時，一定出一次。第四階段對劍的第一招一定是它，之後是一般招式 |
| 櫻滅 | 八劍 | 3、4、1 | 第四階段的血量剩 42% 時出，只有一次 |
| 終末 | 十六劍 | 5、5、5、1 | 第四階段的血量剩 20% 時出，只有一次 |

- **前兆**：每一串的第一劍，都至少提前 0.8 秒看得到。兩串隔得近時，後面那一串會先畫出來。
- **彈反**：彈開一串的第一劍，同一串後面的劍會跟著彈開。
- **格擋**：擋得住，但每一劍都會扣一點血。沒有擋，整串都會打中。
- **範圍**：對象是四十八人的團。終局、斷想與櫻滅，每一劍都至少掃過六個人的陣形，也就是兩組三人小隊，或一組六人隊。終末的前十五劍只對一個人，最後一擊才掃過大半座庭院。
- **退不開**：她邊打邊往前逼，後退躲不掉。站在範圍裡的隊友也要舉劍，擋住也會被推開。
- **留在空中的劍痕**：每一劍都在空中留下一道光，一道一道疊起來，最後一擊時全部碎掉。
- **換人**：劍太密，連擊途中不能 Switch。打完要 1–2.2 秒才收得回劍；彈開最後一劍，破綻有 2.4–3.6 秒。這兩段時間都可以換人。
- **打完才會倒**：一定會出的那五次，打完以前血量會停住，不會被一口氣打過去。第二階段停在 38%（斷想），第三階段停在 38%（終局），第四階段依序停在 60%（終局）、36%（櫻滅）與 14%（終末）。
- 連擊途中，失控的主根不會再隆起；已經隆起、還沒破土的石板會沉回去。

### 變拍

她認真起來之後，劍與劍的間隔會變。畫面上提示時機的亮圈照樣準，看圈就接得到。

- **連擊**：亮圈與亮圈之間縮短約一成半到四成五，短多少每次不一樣，最密約 0.6 秒。每個亮圈仍然至少提早 0.8 秒看得到。
- **花落之日**：同一組四劍的間隔會換順序，整組一樣長。重劍之前至少留 0.7 秒。

## 6. 階段與招式

前三個階段，她的正面會被雙翼擋掉大半傷害。收招、光環轉暗、彈反之後，或從側面與背後，才打得痛。

| 應對 | 招式 |
| --- | --- |
| 可以彈反 | 拒步、舉劍致意、花影齊斬、無光之影、霜華三疊、回雪、踏雪、靜心的反斬、散華、墜櫻、花落之日、直劈、斷想、終局、櫻滅（人在空中時，最後一刀除外）、終末 |
| 不能彈反，只能格擋或避開 | 落櫻斬、掠翼突刺、根潮、十字霜、極光斷、橫掃、直刺 |
| 其他 | 翼壓：側移，或由盾衛頂住。花眠之擁：只能離開根紋 |

### 第一階段：守誓（血條 10–8）

雙翼收攏如披風。第一條主根最短，把她限制在樹下 18 m 內。她不攻擊倒地的人。

![第一階段「拒步」：雙翼收攏，劍尖在結霜的石板上畫出一道弧線](./assets/boss-phase-1.webp)

*「拒步」的前兆：劍尖畫過地面。*

| 招式 | 前兆 | 類型 | 應對 |
| --- | --- | --- | --- |
| 拒步 | 劍尖畫過地面 1.2 秒，花瓣向兩側分開 | 斬擊 | 退到劍痕外，或格擋後 Switch |
| 翼壓（轉暗） | 雙翼向前合攏 1.0 秒 | 打擊、擊退 | 側移，或由盾衛頂住 |
| 舉劍致意 | 直立舉劍 1.5 秒 | 單體重擊 | 一人正面迎戰並彈反，可換得較長破綻 |
| 霜華三疊 | 三道劍路一次畫在石板上，第一劍 0.95 秒後落下 | 斬擊三連 | 前兩劍格擋或彈反；第三劍停頓較久，彈開它有大破綻 |
| 回雪 | 劍尖貼地 0.9 秒，霜瓣沿著圓圈捲起 | 四周斬擊 | 退出圓圈，格擋或彈反 |
| 踏雪 | 壓低身體 0.9 秒，石板上結出一條霜線 | 突刺 | 橫向閃避，或彈反 |
| 靜心 | 劍立在身前 1.75 秒，不動 | 反擊架式 | 這段時間從正面砍她，會被彈開並反斬，反斬前有 0.85 秒前兆。等她收劍，有 1.5 秒破綻 |

**她會看對手怎麼打**：退得太遠，她用踏雪追上；貼身太久或繞到側面，用回雪；一直舉著劍，用翼壓推開；正面連續猛砍，就立起靜心等著。

**連斬**：整段劍路在第一劍的前兆就全部畫出來，所以每一劍都至少提前 0.8 秒看得到。

### 第二階段：花影（血條 7–5）

第一條主根斷開，她能走遍整座庭院。雙翼完全張開，分身加入戰鬥。

![第二階段「落櫻斬」：雙翼張開，花瓣沿著斬線向兩側讓開](./assets/boss-phase-2.webp)

*「落櫻斬」：花瓣沿著斬線讓開一道縫。*

| 招式 | 前兆 | 類型 | 應對 |
| --- | --- | --- | --- |
| 花影齊斬 | 本體與分身同時舉劍 1.3 秒 | 多方向斬擊 | 由花瓣流向找出本體，其餘方向以格擋撐過 |
| 落櫻斬 | 花瓣沿斬線讓開 1.1 秒 | 斬擊 | 依縫的方向閃避，見下表 |
| 掠翼突刺（轉暗） | 雙翼後掠 1.1 秒，身體壓低 | 突刺 | 橫向閃避 |
| 根潮 | 石板隆起 1.3 秒，霜瓣滑落 | 打擊 | 從未隆起的石板通過，斬斷細根 |
| 散華 | 五道劍路一次畫在石板上，第一劍 0.95 秒後落下 | 斬擊五連 | 前四劍很快，格擋就好；第五劍停頓後才落下，要彈反或橫向閃避 |
| 墜櫻 | 蹬地躍起 1.5 秒，地上的圓跟著目標，落下前 0.5 秒停住 | 落地重擊 | 圓停住的那一刻離開。她落地後拔劍很慢 |
| 十字霜（轉暗） | 石板上畫出兩條交叉的霜線 1.15 秒 | 突刺兩連 | 站到線與線之間 |
| 斷想 | 劍往身後拉到最滿，雙翼張開 1.3 秒 | 大範圍斬擊三連 | 退不出去。三劍各彈反或格擋一次；第三劍比較晚，彈開它有大破綻 |

**落櫻斬的閃法**：往縫下方有空位的那一側閃。

| 縫的方向 | 閃法 |
| --- | --- |
| 橫 | 後退，左右都會被掃到 |
| 直 | 往左或往右 |
| 左上到右下 | 往左 |
| 右上到左下 | 往右 |

直劈與斜斬時，她會往前踏一步，後退會被追上。

- **落櫻斬**：前兆期間往對的方向閃，就算閃過。
- **掠翼突刺**：前兆的最後 0.35 秒方向固定。衝過目標後停在約 4.5 m 外，立刻轉身，不背對敵人。
- **根潮**：八塊扇形石板分內外兩圈，交錯隆起。目標腳下那一塊一定會隆起。
- **斷想**：前兩劍隔 1 秒，掃過她前方 240 度、14 m 內。接著她沉下身體，1.35 秒後轉一整圈揮出第三劍，四周 18 m 都掃得到。雙翼跟著劍一起掃，遠處的人是被翼掀起的風打中，腳下的石板也會被掀起來。

### 第三階段：極夜（血條 4–2）

她舉起左手，天上的極光一條條收回來，織進雙翼。翼越來越亮，天空越來越黑，最後庭院裡只剩她身上的光。翼仍是一對，只變亮，不增加。

| 招式 | 前兆 | 類型 | 應對 |
| --- | --- | --- | --- |
| 無光之影 | 光環、雙翼與劍身的光同時熄滅 1.0 秒，腳步聲換位 | 斬擊 | 聽腳步，或看地面依序亮起的花瓣找出本體。她換位後仍停在目標的正面才出劍 |
| 花眠之擁 | 地面根紋由外向內發亮 1.5 秒 | 束縛 | 離開根紋。被纏住者由隊友在 6 秒內斬斷細根，逾時直接進入花眠 |
| 極光斷（轉暗） | 舉劍過頭，主根與雙翼同時轉亮 1.6 秒 | 大範圍斬擊 | 盾衛列隊輪替格擋 |
| 終局（慢一些） | 劍收在左腰，整個人壓低約 1.2 秒 | 斬擊五連 | 彈開第一劍，前四劍都會彈開；停一下，再彈第五劍 |

散華、墜櫻、十字霜與斷想在第三階段也會出現。

- **無光之影**：她走五步，停在目標前方的左側、右側或正中。現身後再過 0.7 秒才出劍，往她現身的另一側閃。
- **花眠之擁**：根紋半徑約 3 m，連續三圈，間隔 0.7 秒，每一圈都落在目標當下站的位置。格擋與翻滾都沒有用，離開才算躲過。有人被纏住，剩下的圈就取消，她會多等 2 秒。
- **終局**：最後一條主根還扯著她，整套只有全速的 86%，每一劍的力道也只有 75%。其餘和第四階段的終局一樣。
- **開場順序**：先出無光之影，接著一定出一次花眠之擁。

**第三階段末**：血條剩下最後一條時鎖住。樹為了維持戰鬥，開始收回分給沉睡者的熱。根壁裡傳來第一聲咳嗽，接著是第二聲。

她停下了劍。

### 第四階段：歸誓（最後一條血，HP 10%）

她反手斬斷背後的主根。一面舊旗從背甲最下面的裂縫裡滑出來，落在石板上，背面朝上。旗子中間破了一個洞，洞口的邊燻黑了。

織在翼裡的線飛回天上，雙翼散落，夜色的花瓣在半空中變回淡粉，落下來把她整個遮住。光環散成一縷縷極光，跟著升回天上，未央的光也熄了。

花瓣聚成她的輪廓，隨即散開，底下已經沒有人。滿地的花往庭院中央捲過去，聚成同樣的輪廓，再一片片剝落。她站在那裡，抬起眼，第一次看著眼前的每一個人，舉劍行禮。

前三個 Boss 被動同時結束，換成「反英雄」。未央的「不退」還在。**從這一刻起，她的劍會殺人，她自己也會死。**

#### 終招：花落之日

進入第四階段後立刻發動，只用一次。全場的花瓣靜止 2 秒，地上的軌跡依序亮起，鋪成一條路。她踏著這條路，連斬十三劍。

![第四階段「花落之日」：十三劍的動作分鏡，最後一劍她舉劍過頭，花瓣在面前筆直分開](./assets/boss-phase-4.webp)

*「花落之日」的十三劍。前六劍是花眠的六人，後六劍是醒著的六人，最後一劍是她自己。分鏡畫的還是舊的銀甲，鎧甲以第 2 節的文字為準。*

<details>
<summary>展開十三張大圖</summary>

![第 1 劍「初雪」](./assets/boss-phase-4-01.webp)

*第 1 劍：初雪，低劍探步（花眠騎士・劍）*

![第 2 劍「回眸」](./assets/boss-phase-4-02.webp)

*第 2 劍：回眸，轉腰橫斬（花眠騎士・劍）*

![第 3 劍「流螢」](./assets/boss-phase-4-03.webp)

*第 3 劍：流螢，長步送劍（花眠騎士・槍）*

![第 4 劍「疊雪」](./assets/boss-phase-4-04.webp)

*第 4 劍：疊雪，沉肩封線（花眠騎士・盾）*

![第 5 劍「曉星」](./assets/boss-phase-4-05.webp)

*第 5 劍：曉星，踏步上挑（花眠騎士・槍）*

![第 6 劍「空蟬」](./assets/boss-phase-4-06.webp)

*第 6 劍：空蟬，回身斜切（花眠騎士・盾）*

![第 7 劍「燈花」](./assets/boss-phase-4-07.webp)

*第 7 劍：燈花，提燈垂劍（露米娜）*

![第 8 劍「剪春」](./assets/boss-phase-4-08.webp)

*第 8 劍：剪春，伏膝剪枝（薇絲娜）*

![第 9 劍「長念」](./assets/boss-phase-4-09.webp)

*第 9 劍：長念，退步回割（葛雷姆）*

![第 10 劍「浮名」](./assets/boss-phase-4-10.webp)

*第 10 劍：浮名，定腕刻線（史坦）*

![第 11 劍「搖籃曲」](./assets/boss-phase-4-11.webp)

*第 11 劍：搖籃曲，舉肘落鎚（布蘭特）*

![第 12 劍「聽風」](./assets/boss-phase-4-12.webp)

*第 12 劍：聽風，橫劍守門（席格）*

![第 13 劍「雫」](./assets/boss-phase-4-13.webp)

*第 13 劍：雫，舉劍待接（團長自己的劍）*

</details>

| 劍序 | 內容 | 節奏 | 應對 |
| --- | --- | --- | --- |
| 第 1–4 劍 | 花眠騎士的起手式 | 四劍一組，第四劍是重劍。先越來越快，再拖長 | 盾衛第一組格擋。之後她繞著目標換位 1.3 秒，可 Switch |
| 第 5–8 劍 | 前兩劍屬於花眠騎士，後兩劍屬於醒著的騎士 | 兩快一停，重劍突然落下 | 盾衛第二組格擋。之後她繞著目標換位 1.3 秒，可 Switch |
| 第 9–12 劍 | 醒著的騎士的起手式 | 三劍連著來，重劍讓人等最久 | 盾衛第三組格擋，結束後她停頓 2 秒 |
| 第 13 劍 | 她自己的劍，沒有人見過 | 舉劍 1.5 秒，花與極光都收到劍尖，看起來像一滴水 | 由一人正面接下，換得 5 秒破綻 |

- **間隔**：每一劍隔 0.5–1.45 秒，三組的拍子都不同。
- **前兆**：每一劍都至少提前 0.8 秒看得到。間隔更短的快劍，接下來幾劍會一起先畫出來。
- **櫻之路**：地上的軌跡越多，整套越快，最多快一成半。
- **反英雄**：每一組開始時，照當時的層數再快一些，最多快一成。在空檔換人，就回到原本的快慢。
- **重劍**：每組的第四劍。格擋只擋掉約一半，人還會被推開；彈開才站得穩。
- **跟著目標**：她邊走邊出劍，落劍前約 0.2 秒才定住方向。退得再遠，下一劍照樣會到。
- **彈反**：不會讓她停下來，也不改變節奏。好處是不扣血、站得穩。
- **換人**：只在兩組之間的空檔交接。她跑過去找新的對手，接手的人站定了擋下一組，打完再換回來。
- **起手式的來源**：花眠騎士的六招來自櫻並木道的六具空甲，醒著的騎士的六招會在主線中見到。十三劍的對照表見 [`design-spec.yaml`](./design-spec.yaml) 的 `finale_swords`。
- **第 13 劍**：第 12 劍之後，風停了，花瓣直直落下。她舉起劍，庭院的花瓣由遠到近捲上劍身，天上的極光也一束束垂下來，收進花裡，最後全收在劍尖，映著極光，看起來像一滴水，四周暗了下來。極光一向垂向快要倒下的人；這一次，垂向她。劍落下時，那一滴碰到石板，光像水面一樣盪開，走到哪，地上的花就在哪裡掀起來；花瓣筆直分開，從接劍的人兩側過去。她背後的花瓣被風捲成一朵櫻花的形狀，映著極光亮了一下，風一停就散落。
- 第 13 劍若沒有人接，那朵花只開一半就謝，她會收劍，重新舉劍一次。她在等。第二次仍然沒有人接，她就不再等，直接進入之後的對劍：沒有 5 秒破綻，也沒有人能得到「負曉」。
- 有人接下第 13 劍時，她右腰那把從未拔出的劍會在鞘裡輕響一聲。這是「負曉」認人的第一步，見第 8 節。

#### 之後的對劍

第 13 劍落下之後，還站著的人各回復 40% 的血量。她只等這一口氣的時間，對劍的第一招就是全速的終局。

不再有分身、翼與光環，只剩一把單手劍。招式更快、更短，沒有多餘動作。

| 動作 | 前兆 | 類型 | 應對 |
| --- | --- | --- | --- |
| 直劈 | 劍過肩 0.9 秒 | 斬擊 | 側移，或彈反後 Switch |
| 橫掃 | 右腳後撤 0.9 秒 | 斬擊 | 後退，或格擋 |
| 直刺 | 劍尖對準目標 1.0 秒 | 突刺 | 橫向閃避，收劍時有 1.5 秒破綻 |
| 終局 | 劍收在左腰，整個人壓低 1.05 秒 | 斬擊五連 | 彈開第一劍，前四劍都會彈開；停一下，再彈第五劍 |

**終局**：四劍一口氣落下，左右各掃到 9 m 外。停約 0.9 秒，她把劍舉到最高，第五劍才從頭頂劈到底，往前 12 m 的石板跟著裂開，力道最重。

被斬斷的主根失去束縛，開始無差別攻擊，石板隆起 2.0 秒後破土。石板多半在她收招時隆起，留下的時間夠打完一招再離開。她會擋下射向沉睡者的根，也會替自己身後的玩家擋下一次，劍剛被彈開、站不穩時也一樣。這是她第一次把背留給玩家。

#### 櫻滅與終末

對劍打到一半，她把剩下的力氣全押上去。樹不再撐著她，所以這兩招各只出一次。「終末」是她最後一次確認：眼前的人接不接得住她的劍。

| 招式 | 前兆 | 類型 | 應對 |
| --- | --- | --- | --- |
| 櫻滅 | 劍立在面前，地上的花捲上劍身，繞著劍轉 1.15 秒 | 斬擊八連，把人打上半空 | 彈開就不會離地。浮在半空時只能舉劍，最後一刀彈不開 |
| 終末 | 垂劍低頭，抬眼時藍光竄起 1.6 秒 | 斬擊十六連，最後一劍從天上落下 | 每五劍彈一次，最後在她落地時彈開。旁邊的人跑出圓圈，也要舉著劍等震波過去 |

**櫻滅**

1. 一串三劍、一串四劍，一路往上挑，掃過她前方 220 度、9 m 內。落花被劍風捲起來，每一劍都甩出一大片花。
2. 沒有彈開的人，會一劍一劍被挑離地面，最高 2.4 m。浮在半空時不能走、不能閃，也不能出劍，只能舉劍。彈開下一串，就會落回地面。
3. 她把未央收進左腰的鞘，右腳重踏，石板裂開。
4. 踏地後 0.9 秒，她斜衝到那個人面前，在半空中拔刀斬，四周 12 m 都掃得到。被斬中的人會重重摔回地面。對手沒有離地時，她貼著地面衝過來，時機一樣。人在空中時，這一刀彈不開，只能格擋；彈開第二串落回地面，或一直沒有離地，就照樣彈得開。
5. 演出：她蹬地的瞬間，畫面全黑。拔刀時，刀光橫過整個畫面，畫面像玻璃一樣，從刀口一段一段往外裂。裂到邊緣之後，碎片由中心往外一圈一圈掉落，花從後面炸出來。

**終末**

1. 她垂下劍，低著頭，什麼都不做。1 秒後抬眼，寶藍色的光從護手竄到劍尖，腳下的石板炸裂，花與霜被推到庭院邊上。
2. 十五劍，每五劍一串，幾乎不停，一串比一串快。只對著眼前這一個人。
3. 她蹲低，蹬地躍到那個人頭頂約 4.5 m 高的半空，把未央卡進背甲的斷根之間。蹬地的風捲起花與霜塵，遮住極光，庭院暗下來，只看得見她背後一團藍光。
4. 地上出現半徑約 4 m 的圓，跟著目標走，在她落地前 0.75 秒停住。被盯上的人這時已經跑不出去，只能彈開或擋住。
5. 她頭朝下墜落，從背後拔出未央，劈穿石板。從蹬地到落地有 2.45 秒。圓裡是重擊；震波把石板一圈一圈掀起來，往外滾到 20 m，舉著劍就擋得住。
6. 劍卡在石板裡，2.2 秒後才拔得出來。

拔的始終是未央。「負曉」一直留在右腰的鞘裡。

#### 最後一擊

血條見底時，主根循著斷口回來找她。她不再閃避，讓它撞進背甲，在原地跪下來，用全身壓住它。背後那截主根裂開一道口子。

> 「就是現在。」

裂口露出 10 秒，不會移動，所有人都能攻擊，一擊就斷。這一擊不考反應，只考有沒有人敢落劍。

第一個擊中裂口的人取得最後一擊。如果接下第 13 劍的也是同一個人，就會得到「負曉」，見第 8 節。

#### 第四階段的戰敗

10 秒內沒有人落劍，或全隊倒下，都算戰敗。她把主根重新扣回自己身上，裂口合攏，庭院恢復原狀，戰鬥從第一階段重來。

死在第四階段的人不會回來。

## 7. 戰術與翻車點

- **編制**：四十八人，八組。
  - **玩家這一組**：玩家、兩名隊友，另外三人跟著衝鋒。
  - **盾衛三組**：輪替。她的大範圍招式沒有人接住時，由前排那一組頂住；頂住一次就換下一組，換手約 2.6 秒，這時候沒有人頂。
  - **斬擊兩組**：她露出破綻時衝進去，一人一劍就退；「花影齊斬」的前兆先打散一個分身；睡著的人太多時去救人。
  - **突刺一組**：和斬擊組輪流衝鋒；主根浮起時一起砍。
  - **支援一組**：站在外圈，三個人割一個，把睡著的人救醒；沒事時打散軌跡。
- **接住她的劍**：花影齊斬、極光斷、斷想與終局，目標格擋或彈開，身後的人就沒事。翼壓、踏雪、掠翼突刺、十字霜與墜櫻照樣會掃到旁邊的人，靠前排的盾衛頂住。根潮與無光之影，盾衛也擋不住。
- **第四階段**：全隊退到外圈。「花落之日」時，三組盾衛輪流站到玩家兩側。
- **最容易全滅的時刻**：
  - 第二階段首次「花影齊斬」，一次倒下太多人，樁連續亮起。
  - 樁亮著的時候，彈開第一劍就放下武器，被後面的殘影打中。
  - 單挑時，圈外的人急著救被包住的那個人。根圈沉回去以前，那個人身上的樹根斬不斷。
  - 第三階段光環熄滅後的換位。
  - 第四階段仍以為受到致命傷會被救，繼續用命換輸出。
  - 第四階段由同一個人撐到底，「反英雄」疊滿五層，她的下一劍幾乎緊接著來。
  - 「終末」落地時，站在遠處的人以為沒事就放下劍，被震波掃到。
  - 「斷想」或「櫻滅」時，整隊擠在她正面。一劍就掃到六個人。
- **誓約的判定**：見 [`README.md`](./README.md) 第 2 節。玩家沒有立誓時，她仍守著底線：只從正面出劍、不攻擊倒地的人、不追戰敗離開的人。立下「信念不可動搖」時，不可退到外圈重整；「不追退者」則保證她不追擊退到外圈的人。
- **櫻嵐龍的援助**：若玩家先前斬斷牠的寄生枝並放牠離去，牠會在第二階段扯斷一束側根，使「根潮」少發動一次（見 [`monsters.md`](./monsters.md)）。
- **公平原則**：致命攻擊都有動作、花瓣或地面、聲音三種前兆，不要求只靠單一感官判斷。

## 8. 結局與掉落

裂口斷開，熱沿著細根退回根壁。她看向那裡，確認有人睜開了眼睛，才化為光片消散。全層的櫻花落盡，天上的線一條條墜下，晨光照進庭院。通往第 94 層的樓梯在樹根之間露出。之後的事見 [`README.md`](./README.md) 第 3 節〈早安〉。

- **一般掉落**：天穹隕鐵錠、星海共振晶體、斷裂的黑鋼鎖環。數量待平衡。
- **LA 獎勵「負曉」**：單手直劍，與團長的「未央」成對，效果相反。只交給被它認可的人，條件見下。
- **未被認可時的 LA 獎勵「無名誓環」**：飾品，幫助接手的隊友，說明見本節末。

### LA 獎勵：負曉（Dawnbearer）

未央是可以一直睡下去的夜。負曉是醒來以後要扛的重量；「負」是背負，也是辜負。

十二年前，布蘭特把同一塊天穹隕鐵分成兩半。一半反覆鍛打，打成白鋼的「未央」；另一半滲碳，打成黑鋼的「負曉」。團長把第二把劍掛在右腰，從未拔出。她化為光片後，這把劍插在裂口前的石板裡。

#### 認可

同一個人要在守層戰中做到兩件事：

| 順序 | 選擇 | 證明了什麼 |
| --- | --- | --- |
| 1 | 獨自正面接下第 13 劍 | 沒有人能接手的時候，仍然不退 |
| 2 | 在裂口露出時第一個落劍 | 知道失手的後果由自己承擔，仍然落得下去 |

- **做到的人**才拔得起這把劍。兩件事由不同人完成時，Boss 戰照樣勝利，劍留在石板裡，落劍者改得「無名誓環」。
- **第 5 章與第 6 章的選擇不列入條件**。那些選擇沒有對錯，也不影響獎勵。
- **第一次發光**。樹死去後，晨光照進庭院。被認可的人拔出這把劍時，劍身中央的晶體吸進十二年來的第一道晨光，亮起破曉色。
- **認的是人**。之後只有被認可的人握住它，晶體才會亮。轉交他人後，劍仍然能用，但光會熄滅，資質也不生效，只是一把很重的劍。

#### 武器被動「不退」

兩把劍的武器被動都叫「不退」，效果相反。團長不退，所以把獨自站出來的人推開，由自己擋在前面。接下第 13 劍的人也不退，被推得再遠，也沒有離開那條線。

負曉不給予任何新能力。持有者在接下第 13 劍時，已經用過這份資質；劍只是認出這個人，並且不再拖累。

| 項目 | 未央（團長） | 負曉（被認可的玩家） |
| --- | --- | --- |
| 材質 | 星海共振晶體做劍身，鍛金白鋼做護手與劍身裡的骨 | 黑鋼，霧黑，質地沉，不反光，中央嵌一道晶體 |
| 重量 | 1.1 kg，劍身薄 | 1.7 kg，劍身厚 |
| 重心 | 靠近手，揮起來安靜省力 | 偏前，起手慢，落劍沉 |
| 由誰承擔 | 替所有人做決定，讓他們睡著，不必承擔 | 一個人站到最前面承擔，不替任何人做決定 |
| 武器被動「不退」 | 獨自面對她的人，格擋與彈反時被擊退的距離加倍 | 獨自面對敵人時，格擋與彈反被擊退的距離減半，恐懼僵直不生效 |

- **獨自面對**：10 m 內沒有能接手 Switch 的隊友。有人可以接手時，效果不啟動。
- **重量**：這把劍的起手比同級單手直劍慢約 10%。被認可的人在效果啟動時不受這項影響。
- **不包含**：不提高傷害，不回復 HP，不減少受到的傷害，也不抵抗麻痺。
- **物品說明**：遊戲中只顯示一行字：「你本來就扛得住。」
- **規格**：耐久度 800，可強化至 +10，鍛造師銘刻為布蘭特。屬於第 IX 幕的標準金屬階梯，不高出一階。重量、時間與距離均為試作值。

#### 與第 100 層的對照

這份資質，與最後獨自站到希茲克利夫面前、背負全體玩家未來的人所需要的相同。第 93 層是它第一次被看見的地方。

- **只寫到「資質相同」為止**。負曉不是第 100 層的入場條件，也不保證在該戰有加成。第 100 層由社群共創，規則以該層為準。
- **遊戲中不點破**。物品說明、團長與居民都不提希茲克利夫，也不提第 100 層。
- **不是獨特技能**。二刀流看的是反應速度，這份資質看的是敢不敢承擔。成對是來歷上的關係，玩家拿不到「未央」，也不會因此取得二刀流。

### LA 獎勵：無名誓環

落劍的人沒有獨自接下第 13 劍，代表這一戰是眾人輪流撐下來的。劍留在原地，誓環交給落劍的人。

- **外觀**：黑鋼細環，表面霧黑，沒有寶石。內側本該刻名字的地方被磨平。
- **效果**：配戴者以 Switch 讓出位置後 3 秒內，接手的隊友格擋被擊退的距離減少 20%。配戴者自己不受惠。
- **限制**：同一名隊友同時只受一枚誓環影響。不提高傷害，也不回復 HP。時間與比例均為試作值。
- **與負曉的對照**：負曉在沒有人能接手時生效，誓環在有人接手時生效。
- **物品說明**：遊戲中只顯示一行字：「這裡本來該有一個名字。」

## 9. 設計界線

- 「天使」是居民給她的稱呼。她是人類騎士。翼由細根與花瓣構成；光環是極細的根線導出的極光，光來自樹裡儲存的光能。劍身的光來自星海共振晶體：未央的光由樹供給，樹斷了就熄；負曉的光來自花落之後的晨光。不使用魔法，也不發射光束。
- 她沒有化成花瓣：散落的花瓣遮住了她走過去的那段路，前後兩個輪廓都是花影。第 13 劍的花瓣由揮劍的風捲起，光來自花瓣吸進的極光，不是劍氣；她背後那朵花是風捲起的花瓣，映著極光才亮，風停了就散。
- 四招連擊也沒有魔法：傷人的是劍、翼掀起的風，以及落地的震波。「櫻滅」的花是劍風捲起的落花；「終末」的寶藍光，以及四招留在空中的劍痕，都是系統劍技的光效，碰到不會受傷。她躍上半空，靠的是蹬地與系統劍技的助力；翼這時已經散落，她飛不起來。
- 花瓣只用於外觀、翼、軌跡與前兆。劍本身不會化為花瓣，也不使用神聖劍等原著角色的專屬技能。「終末」用一把單手劍，是三串五劍加一次墜擊，動作另行設計，和原著同為十六連擊的二刀流劍技無關。
- 第 98 層 Boss 為白金色的多翼天使，翼數隨戰鬥增加；本 Boss 始終只有一對翼，最後連翼也沒有，只剩一個人與一把劍。
- 遊戲版第 93 層的 Boss 外觀與招式均不沿用。
- 造型的氣質參考《明日方舟：終末地》特別映像「基石」中的帶翼騎士，只取「露出臉、頭後一整圈光、背後一對翼、像流動的光凝成的劍」的方向。髮色、服裝與配色另行設計；翼改為櫻花瓣疊成；光環改為青紫色的極光光幕；劍沿用流動、柔和的輪廓與弧形護手，但護手與刃連成一體的剪影、顏色、劍身裡的鋼骨、柄尾與黑色的另一把都另行設計，不照抄該角色的武器。概念圖的上色與光線也參考同一段影像的質感，「高舉劍刃」這張也參考它舉劍俯視的氣勢，其餘構圖另行設計。生成素材時不使用該影片的畫面，提示詞中也不寫作品名。

## 10. 美術建模規格

給建模者與 AI 生成工具使用。尺寸、面數與色碼均為試作值。左右以她自己的身體為準，另外註明的除外。

### 整體方向

- **第一眼**：庭院很暗，光從她頭後照過來。先看見一整圈極光，再看見淡色的頭髮與臉，最後才看清背後的雙翼是花瓣疊成的。
- **概念圖畫風**：厚塗質感的動漫主視覺。柔和漸層上色，線條很細並融進色塊；畫面大多壓暗，主要靠頭後的光環打亮輪廓。臉、頭髮與劍畫得細，翼尖與背景放鬆成筆觸。不用平塗與粗黑描邊。
- **3D 模型畫風**：日系半寫實。臉與頭髮採動漫比例，盔甲、樹根與劍採寫實 PBR 材質。
- **比例**：身高 1.70 m，約 7.3 頭身，體型修長結實。含肩甲的肩寬約 0.54 m。
- **剪影**：頭後的整圈光、一對長翼、一把由護手一路收細到劍尖的劍。把身體塗成全黑，也要認得出這三樣。

### 配色

- **大面積壓暗**：盔甲、衣物與翼根都接近黑色。雙翼張開時，暗的面積仍然比粉的大。
- **只有一種主光色**：極光青。光環內緣是冷白，往外轉青；紫色只出現在翼尖與光環最外圈。唯一的暖光是「負曉」的破曉色，被認可之後才亮。寶藍只在「終末」出現，是劍技的光效。
- **頭髮是離臉最近的暖色**：淡櫻與極光青互為對比色，臉因此最先被看見。
- **粉色要省著用**：第四階段以前，她身上的粉色只有頭髮、衣物內裡、甲上的紋飾，以及翼的尾端與枝上的花。紋飾比頭髮暗一階，四周留著黑鋼；翼根與翼的中段保持夜色，才不會搶走臉。雙翼散落後，滿場花瓣才整片變成和她的頭髮相近的顏色。
- **比例**（雙翼收攏、從正面看）：藍黑鋼約 46%，午夜靛與夜色約 30%，霜灰約 4%，極光青與冷白約 12%，淡櫻與櫻花色約 8%。

| 用途 | 色碼 |
| --- | --- |
| 頭髮，淡櫻 | `#E3BCC0` |
| 頭髮暗部 | `#A1747F` |
| 膚色，偏冷的白 | `#E8DFDC` |
| 眼睛，灰色帶一點紫 | `#9A94A8` |
| 盔甲主色，藍黑鋼 | `#14161F` |
| 盔甲紋飾，櫻花色的金屬 | `#CB8798` |
| 披裙，午夜靛 | `#181C3A` |
| 正面前襬，霜灰 | `#767189` |
| 衣物內裡，褪色的粉 | `#B8979D` |
| 翼根的花瓣，夜色 | `#33243F` |
| 褪到一半的花瓣，灰粉 | `#8A4F68` |
| 翼尾的花瓣與枝上的花，淡粉 | `#E3B3C2` |
| 光環內緣，冷白（發光） | `#DCEBEA` |
| 光環光幕與花瓣根部，極光青（發光） | `#5FB8A8` |
| 「未央」劍身，比光環更偏冷的極光青（發光） | `#4FB2BE` |
| 翼尖與光環最外圈，淡紫（發光） | `#8778B5` |
| 「終末」的劍技光效，寶藍（發光） | `#1F3FFF` |
| 主根樹皮 | `#2E2622` |
| 放光後的花瓣，淡粉 | `#E3C4CB` |
| 「未央」的白鋼 | `#C9CED2` |
| 「未央」的晶體，熄滅後 | `#B9D3D0` |
| 「負曉」的黑鋼 | `#24262B` |
| 「負曉」的晶體，不發光時 | `#3A3840` |
| 「負曉」的晶體，破曉色（被認可後才發光） | `#F0CDB0` |

### 頭部

- **年齡**：外表三十歲出頭。與樹相連後幾乎沒有變老，和沉睡者一樣，所以仍是十二年前的模樣。
- **臉型**：偏窄的鵝蛋臉，下顎線乾淨。膚色蒼白，鼻尖與耳廓因低溫微微泛紅。
- **眼睛**：眼尾平直，灰色，只帶一點紫，不偏綠，高光很弱。眼下有一道淡青色的陰影。
- **頭髮**：直髮，前長後短。前髮側分，落到眉下；兩側髮束垂到鎖骨；後頸剪短，避開主根。切口不齊，是自己用劍割的。髮梢、眉毛與睫毛結著細霜。
- **根痕**：淺色的細根紋路從後頸爬到左下顎，寬約 1–3 mm，微微凸起，像壓進皮膚的葉脈。沒有傷口，也沒有血。
- **表情**：前三個階段嘴唇閉合，眼瞼略低，視線落在對手的劍上。第四階段眼睛完全睜開，眉頭鬆開。

### 盔甲與衣物

- **原則**：能實際作戰的全身板甲。不露出軀幹與大腿，胸甲是一整片弧面，不依胸型分開塑形，鞋跟是平的。
- **材質**：藍黑色的鋼，半霧面，長年吸附樹煙與霜氣。關節、胸甲中線與右手護手因為反覆使用，磨得發亮。
- **紋飾**：卷草與櫻花，櫻花色的金屬嵌進甲片，在肩、肘、膝與裙甲，甲片邊緣滾兩道細線。不發光，只在被光掃到時看得見。
- **頸甲**：五片向外翻開的萼片，高度到下顎以下，不遮臉。這個形狀暗合她的本名，遊戲中不點破。
- **肩甲**：左右對稱，由寬而尖的花瓣形甲片疊成三層，從肩頭垂到上臂。每片中央是一道硬稜，兩側斜切，尖端往外翹，三層互相錯開。
- **胸甲**：中央有一道直稜，沒有紋章，也沒有紋飾。原本刻著徽記的地方只剩磨平的痕跡。腰部由三道橫向甲片相接，可以彎身。
- **手臂**：上臂是細密的黑色鱗甲，前臂是全覆式臂甲。左手護手較完整，右手護手的掌心露出磨薄的皮革。
- **衣物**：腰下是四片開衩的長布，三片午夜靛、正面一片窄的霜灰，垂到小腿中段，抬腿時露出褪色的粉色內裡。下襬繡著櫻花色的卷草，已經磨損，邊緣結霜。
- **腿與腳**：全覆式腿甲，尖頭鐵靴，鞋底沾著霜瓣。
- **背甲**：脊椎兩側有翼的接口，中線由上到下有三道裂縫，主根由此接入。裂縫邊緣的金屬向外翹起。最下面那道裂縫露出一小截舊布邊，是墊在裡面的旗子。
- **不穿披風**。第一階段的披風輪廓由收攏的雙翼形成。

### 雙翼

- **數量**：始終一對。
- **尺寸**：完全張開時全寬約 4.6 m，連散開的花瓣約 5 m。收攏時貼在背後，翼尖到小腿中段。
- **骨架**：深色細根絞成的翼骨，從背甲接口長出，彎得像一根花枝，沒有折角。每側開著約二十朵五瓣的櫻花。
- **羽片**：每一片是一串順向疊起來的櫻花瓣，越往尾端疊得越鬆，最後幾片散開。花瓣是圓的，頂端有一個小缺口。羽片沒有直邊，也不收成尖。
- **層次**：外層長羽每側 9 片，長 0.9–1.4 m；中層每側 12 片；內層是鱗狀的短花瓣，蓋住翼骨。
- **顏色**：翼根是夜色，往尾端褪成灰粉，最後是淡粉。最外側三片的尾端帶一點淡紫。
- **光**：極光青從花瓣根部透出來，往邊緣散掉，不描成亮線。
- **脫落**：揮動時會掉下花瓣，離開翼面約 0.5 秒後開始褪色，約 2 秒變成淡粉。

### 光環

- **組成**：全部是極光，看不見任何實體。光沿著細如蛛絲的根線流動，線從她的後頸升起，繞成一圈。
- **位置**：直立在頭後約 0.2 m，圓心對齊後腦。
- **內圈**：一道完整的冷白光圈，直徑約 0.45 m，也就是將近兩個頭高，寬約 3 cm，是全身最亮的地方。內側邊緣清楚，圈內是暗的，用來襯出頭髮與臉。
- **外圈**：極光的光幕從內圈向外飄，長短不一，伸出 10–30 cm，末端收尖。顏色由冷白轉成極光青，最外圈淡成紫色，再融進黑暗。
- **質感**：像風裡的薄紗，帶著放射狀的細紋，緩慢流動，約 4 秒一個起伏。輪廓像火舌，但沒有火焰的跳動、火星與煙。
- **照明**：在頭髮、肩甲與翼根形成輪廓光，不射出光束。

### 日冕

- **組成**：和光環一樣全部是極光，看不見任何實體，也沒有尖角，碰到不會受傷。貼著光環往外散，像日蝕時露出來的那一圈光。
- **絲光**：一整圈，長短不一，越往外越淡。第一階段約 25 cm，第二階段約 45 cm，第三階段約 70 cm。邊緣偶爾捲起一小簇光。
- **冕流**：亮幾根樁就有幾道，最多十二道。從正上方開始，左右輪流往下排。根部寬、越往外越細，長約 0.7–1 m。朝下的較短，不碰到地面。
- **光珠**：貼在光環內圈上，最多十二顆，平時看不見。每亮一根樁就亮一顆，和那一道冕流同一個方位，像日蝕邊緣漏出來的光。
- **日暈**：最外面一圈很淡的光環。有冕流的方位上各有一團比較亮的光，遠處也數得出亮了幾根。
- **顏色**：由內往外是冷白、極光青、淡紫。睡過頭、再也不會熄的樁，對應的那一道偏紫。沒有暖色。
- **收起**：「花影齊斬」與「無光之影」期間收起，不洩漏她的位置。
- **概念圖**：現有的圖都沒有畫日冕。下次重畫時，「角色」提示詞要一起補上。

### 主根

- **數量**：三條，對應前三個階段。最下方那一條最粗，直徑約 11 cm，也就是當年她親手接進背甲的最深那條。其餘兩條約 7 cm，是十二年間沿著它長進來的，沒有咬進樓層鋼骨。
- **走向**：從背甲裂縫伸出，沿後腰垂到地面，再沉進石板的縫隙。
- **質感**：乾裂的樹皮，裂縫深處有微弱的青光，隨著她的呼吸明暗。

### 成對的兩把劍

兩把劍都像熔化的東西被往上拉長，再凝固而成：輪廓是長而緩的弧線，護手與劍身是同一個形狀。不用直線切面、星形或長尖刺，不用花、葉或藤蔓，也不照真實的騎士劍製作。

- **未央**：像一段被凍住的極光。晶體在外，白鋼在裡。看起來輕、靜、冷。
- **負曉**：像那段極光熄滅以後的夜色。黑鋼在外，晶體在裡。看起來沉、穩、不動。

![未央與負曉：左邊是發出極光青的晶體劍，右邊是通體漆黑的黑鋼劍](./assets/boss-swords.webp)

*左為「未央」，右為「負曉」。*

#### 輪廓

這是最容易做錯的地方，先對照這五條：

- **護手的最外緣就是刃的起點**。兩條刃線從護手左右兩端開始，以內凹的弧線往中間收，一路變窄到劍尖。護手與劍身之間沒有階梯、缺口或接縫，不做成「一根橫桿加一片劍身」。
- **收細要慢而連續**。越靠近護手越寬，像一滴光被往上拉長。扭轉造成的寬窄變化不超過當處寬度的一成，沒有等寬的一段。
- **像一條光帶被輕輕扭過再凍住**。未央從護手到劍尖約有五個緩彎，負曉三到四個，間距不等，越往劍尖越小。中線每次只偏 5–6 mm，約是劍身寬度的十分之一。左右兩側的邊緣不平行，扭轉處略窄，彎處略寬，劍尖微微偏向一側。不做成等距、等幅的波浪刃。
- **表面是流出來的，不是削出來的**。沒有切面、鑿痕或石塊般的塊面，只有順著流動方向的長紋路。
- **轉角都是圓的**。只有劍尖收成尖，像被水磨過。

#### 尺寸

| 項目 | 未央 | 負曉 |
| --- | --- | --- |
| 全長 | 約 1.3 m：劍身 1.07 m，護手中心 4 cm，握把 14 cm，柄尾 5 cm | 相同 |
| 護手兩端，也就是刃的起點 | 寬 16 cm | 寬 17 cm |
| 離護手 12 cm | 寬 9.5 cm | 寬 10 cm |
| 劍身中段 | 寬 5.5 cm | 寬 6.5 cm |
| 離劍尖 15 cm | 寬 2.3 cm | 寬 3.3 cm |
| 厚度 | 中央約 7 mm，往邊緣薄到透明 | 中央約 8 mm，邊緣仍有份量 |
| 護手兩端的方向 | 往劍尖上揚約 4 cm，直接收進刃線 | 往持劍的手垂下約 3 cm，末端圓鈍 |

#### 各部位

| 部位 | 未央 | 負曉 |
| --- | --- | --- |
| 劍身 | 透明晶體，像清澈的水被扭過之後結成的冰。沿長向分成兩條帶：一條光滑清澈，顏色較深；另一條帶著細霜般的顆粒，顏色較亮。兩條帶在每個扭轉處此消彼長。都是乾淨的大色塊，裡面沒有密集的光流或花紋 | 霧黑的黑鋼，同樣像被扭過的帶子：一側是平滑的深黑，另一側略亮，像夜裡沒有風的水面。也是乾淨的大色塊 |
| 光 | 整片透光。往劍尖的三分之二最亮，靠近護手轉成深而飽和的青。兩條帶之間有一線冷白，每個扭轉處聚成一個柔和的亮點 | 不亮 |
| 刃 | 晶體自己薄成的邊，有 2–4 mm 的細小凹凸，像融冰，左右不對應。一側是清楚的冷白亮線，另一側較柔和 | 黑鋼磨薄的邊，線條平順。一側是一線乾淨的灰，另一側沒入暗處 |
| 護手 | 霧面白鋼，像熔化後被拉開的銀。長長的流紋從握把匯到中央，再往左右兩端散開。中央最厚，約 2.5 cm | 與劍身是同一塊黑鋼，沒有分界。流紋由劍身往下流，蓋過護手，從兩端垂下 |
| 護手與劍身的連接 | 白鋼往上越來越薄，像水漫過冰面，邊界不規則，最後融進光裡。兩端的白鋼順著刃線往上延伸約 10 cm 才消失 | 沒有連接處，從護手到劍尖是一整片 |
| 中央 | 流紋在中央匯成三道白鋼，彎曲而粗細不一，往上流進晶體，到劍身三分之一處融進光裡。這是劍的骨 | 一道煙灰色晶體從護手中央的細線開始，往上變成 1–2 cm 寬，順著扭轉在兩側之間來回，直到劍尖，像一條還沒亮的河。裡面有細霜般的顆粒 |
| 握把 | 橢圓形，中段微微鼓起，包著米白皮革。金屬流紋從皮革上緣直接長出，沒有分隔的金屬環 | 相同，皮革是黑色 |
| 柄尾 | 握把順勢收圓，只比握把寬一點，沒有圓球 | 相同 |
| 印記 | 護手背面中央有布蘭特的鎚形小印，高約 5 mm | 相同 |
| 邊緣的光絲 | 四到六縷極光，像被風撕開的薄霧，邊緣柔和，從刃邊斜斜往上飄，大多在同一側。每縷長 5–15 cm，離劍身不超過 4 cm。和光環是同一種光，碰到不會受傷 | 沒有 |

沒有寶石、文字與雕花。裝飾只來自弧線、材質與光。

- **格擋**：劍根又寬又往內凹，對方的劍順著刃滑下來，會停在護手前。未央用它把人推開，負曉用它護住手。

#### 十二年的痕跡

- **未央用了十二年**：劍身前段的邊緣布滿細小的磨痕，發光時像蒙著一層薄霧。劍根兩側的刃線上各有一處淺淺的凹痕，是擋劍留下的。皮革整體微微泛黃，拇指的位置顏色較深，沒有污漬。
- **負曉放了十二年**：刃與皮革都像剛打好。只有露在鞘口外的護手與劍根結著一層薄霜。

#### 劍鞘

兩個鞘都只收住劍身，鞘口落在離護手約 20 cm 的地方，張開的劍根與護手露在外面。

| 項目 | 未央 | 負曉 |
| --- | --- | --- |
| 位置 | 左腰，戰鬥中是空的，只有「櫻滅」拔刀前收進去一次 | 右腰，劍始終在鞘裡 |
| 形狀 | 灰白色硬鞘，鞘口寬約 9 cm，緩緩收細，鞘尾圓鈍 | 黑色硬鞘，鞘口寬約 10 cm，緩緩收細，鞘尾圓鈍 |
| 細節 | 鞘口微微張開，邊緣磨出底色 | 鞘口貼著劍身，表面沒有刮痕 |

#### 劍身的光

| 時機 | 未央，極光青 | 負曉，破曉色 |
| --- | --- | --- |
| 第一至第三階段 | 整片劍身發光，亮點由護手緩緩移向劍尖，約 4 秒一輪，與光環同步 | 不亮 |
| 轉暗 | 降到約兩成亮度，邊緣的光絲消失 | 不亮 |
| 無光之影 | 完全熄滅 1.0 秒 | 不亮 |
| 第四階段 | 熄滅，劍身變得像一片薄冰，看得見裡面的三道白鋼 | 不亮，接下第 13 劍時也只有輕響 |
| 樹死去後，被認可的人握住 | — | 晶體吸進晨光，光在 1 秒內沿著中央那道晶體，由護手流到劍尖，之後維持微亮 |
| 其他人握住 | — | 不亮 |

- **亮度**：未央的劍身低於光環，是畫面中第二亮的地方。色相比光環再偏冷一點，不偏薄荷綠，也不做成螢光色。光只在晶體裡與貼著劍身的光絲中，不向外射出。光絲與系統劍技的光效由特效處理，不做進模型與材質。「終末」纏在劍上的寶藍光也是特效，未央自己的光在第四階段一直是熄的。
- **質感**：表面光滑濕潤，內部清澈通透，有厚度與折射，一側帶細霜。用大面積的柔和漸層表現，細節只留給亮線、亮點與霜粒。避免做成霓虹燈管、塑膠、岩漿般的光流或切割過的寶石。
- **重心**：負曉收細得比未央慢，前段仍然又寬又厚，所以重心偏前，起手慢，落劍沉。

### 各階段的外觀

| 階段 | 翼 | 光環 | 主根 | 神情 |
| --- | --- | --- | --- | --- |
| 第一階段 | 收攏如披風 | 內圈完整，外圈光幕很短 | 三條 | 垂眼 |
| 第二階段 | 完全張開 | 光幕伸長，開始飄動 | 兩條 | 垂眼 |
| 第三階段 | 張開，極光的線織進羽片，花瓣根部的光達到最亮 | 光幕最長、最亮，可完全熄滅 | 一條 | 垂眼，第三階段末轉頭看向根壁 |
| 第四階段 | 散落，只剩背甲上的斷根 | 散成一縷縷極光，升回天上 | 斬斷，背甲留下切口 | 抬眼正視 |

- **轉暗**：光環的光幕縮回，只剩一圈細細的微光，約兩成亮度。雙翼下垂，花瓣根部與未央的光同步變弱。
- **第四階段**：盔甲與衣物上散落淡粉色的花瓣。少了翼與光環，她只是一個疲倦的騎士，和眼前的玩家差不多高。

### 拆件與技術規格

| 部件 | 說明 |
| --- | --- |
| 本體 | 含盔甲與衣物，不含以下部件 |
| 左翼、右翼 | 各自獨立，另做翼骨 |
| 光環 | 不做實體模型。用內圈與外圈兩層面片加發光材質，可分別調整亮度與長度 |
| 日冕 | 不做實體模型。用一張面片加發光材質，十二道冕流可個別調整亮度與長度。光珠十二顆分開 |
| 主根 | 三條分開，可逐條斷開 |
| 舊旗 | 獨立一件，第四階段才出現。平時露在裂縫外的布邊算在本體裡。來歷與圖樣見 [`npc-flagless-knight.md`](./npcs/npc-flagless-knight.md) |
| 兩把劍、兩個劍鞘 | 各自獨立。未央邊緣的光絲用面片加發光材質，不做實體 |

- **骨架**：本體採 Mixamo 標準人形骨架。「未央」掛 `socket_weapon_r`，左腰劍鞘掛 `socket_hip_sheath`。依據 [`systems/characters/README.md`](../../systems/characters/README.md)。右腰的劍與鞘沒有標準掛點，直接綁在 Hips。
- **面數**：本體在電腦約 115k 三角面，手機約 41k。雙翼、光環、日冕與主根合計 15k 以內。
- **檔案**：每個 `.glb` 不超過 3 MB，貼圖為 1K。
- **顏色**：底色不使用純黑與純白。發光只寫在 emissive 貼圖，便於各階段調整亮度。

### 生成用提示詞

修改外觀時，上面的規格與這裡的提示詞要一起改。

#### 使用方式

- **現有的圖**：`boss-key-visual.webp`、`boss-phase-1.webp`、`boss-phase-2.webp` 是改翼之前產的，畫的還是細長的黑羽。重新產圖之前，雙翼以文字為準。
- **概念圖**：把「畫風」「角色」「構圖」「限制」依序貼成同一則，構圖九選一。換場景時只換構圖，其他三段不動，角色才會一致。
- **3D 素材**：用後面的單件提示詞，一張圖只放一個物件、一個角度。光線要平均，不要輪廓光與陰影，否則會被當成貼圖顏色。末尾再加上 [`ART_DIRECTION_BIBLE.md`](../../ART_DIRECTION_BIBLE.md) §4 的鎖定詞：
  - 本體用「角色與人形 NPC」。她是 1.70 m 的人類騎士，不加 Boss 補充描述，以免被畫成大型怪物。
  - 雙翼與主根用「怪物與守層 Boss」。
  - 劍與劍鞘用「武器／防具／場景」。
  - 光環貼圖不加鎖定詞，那段提示詞要求純黑背景與發光。
- **更新已採用的圖**：
  1. 附上 `assets/boss-key-visual.webp` 當臉、髮與盔甲的參考，`assets/boss-swords.webp` 當兩把劍的參考。
  2. 貼上四段提示詞，開頭加一句 `Use the attached images only for her face, hair, armor and the exact sword design. Create a new pose and composition.`
  3. 對照後面的「生成後檢查」。小錯用「局部修改」修，構圖錯了才重新生成。
  4. 層主選定後，轉成 500 KB 以內的 webp，用原檔名覆蓋，文件不用改連結。
- **修正**：構圖、動作與背景已經滿意時，不要整張重新生成，改用後面的「概念圖：局部修改」。一次只改一件事，並註明其他部分維持不變。例如 `Change only the hair color. Keep everything else exactly the same.`
- **顏色寫法**：只寫色名容易被畫得太鮮豔，所以提示詞同時寫明飽和度、比喻與不要的顏色。

#### 概念圖：畫風

```text
STYLE
High-end anime key visual, painterly digital illustration. Soft blended shading built from layered translucent color, refined visible brush texture, smooth value transitions on skin and metal. Linework is very thin, tinted, and mostly absorbed into the paint. The face, hair and sword are finished in fine detail; wing tips, cloth hems and background dissolve into loose brushwork and haze. Semi-realistic anatomy with a delicate anime face, small nose and mouth, finely painted eyes. Metal, leather and cloth read as real materials.

LIGHT AND COLOR
Low-key image, about 80 percent of the frame is near-black blue-grey. The main light source is the halo of aurora light behind her head: blinding cold white on its inner ring, aurora teal further out, fading to faint violet at the outermost tips. The flowing, aurora-lit blade of her sword is a secondary light, clearly dimmer than the halo. The halo blooms softly through the edges of the hair and traces a thin rim on the shoulders and wings. The face rests in gentle shadow with a faint cool fill and stays clearly readable. Palette limited to blue-black, midnight indigo, frost grey, cold white and aurora teal, with quiet cherry-rose metal filigree. Her pale hair is the lightest area after the halo; the outer ends of the wings repeat the same faded pink. A few fine floating particles and thin streaks of light add depth.
```

#### 概念圖：角色

```text
CHARACTER (original design, keep every detail)
A knight commander. Slender athletic woman who looks about thirty, 170 cm, 7.3 heads tall.
FACE: narrow oval face with a clean jawline, bare, calm and exhausted, eyelids only slightly lowered, outer eye corners level. Pale ash-grey irises with only a hint of violet and almost no highlight; they stay grey even in the teal light, never green, teal or yellow. Faint bluish shadow under the eyes. Cool pale skin.
HAIR: very pale, low-saturation pink close to #E3BCC0, like a petal that has almost faded to white, with dusty mauve shadows. Straight hair, side-parted bangs just below the brows, one long lock on each side reaching the collarbones, the back cropped short with uneven ends. Slight frost on the tips.
MARK: fine raised root lines in nearly the same color as her skin climb from the back of the neck and end at her left jawline, like leaf veins pressed under the skin. Subtle, matte, not on the cheek.
ARMOR: practical full plate in blue-black steel, semi-matte with soft cool highlights. Quiet cherry-rose metal filigree of scrolls and cherry blossoms is inlaid on the pauldrons, elbows, knees and skirt plates, and thin double cherry-rose lines edge the plates; the filigree does not glow, stays darker than her hair and only catches the light where the plates do. One smooth breastplate with a center ridge, no emblem and no filigree. Gorget shaped like five opened flower sepals, ending below the jaw. Each pauldron is built from three overlapping layers of broad, pointed, petal-shaped steel plates that fall from the top of the shoulder over the upper arm, each plate with one hard center ridge, beveled sides and an out-turned tip; the plates are wide and clearly separate, never narrow fish-like scales, never feathers, no saw-toothed edges. Three horizontal plates articulate the waist. The upper arms are fine black scale mail, the forearms full plate. Full gauntlets. Pointed sabatons with completely flat soles, heel and toe at the same height, no raised or block heel. Torso and thighs fully covered.
CLOTH: four split panels from waist to mid-calf, three of midnight indigo and one narrow ash-grey panel in front, hems embroidered with cherry-rose scrolls, frayed and frosted. The faded dusty pink lining shows only as thin slivers.
WINGS: exactly one pair, shaped like the wings of a large bird, growing from the back plate. Fully spread, they measure a little more than two and a half times her height from tip to tip. The wing bones are slim twisted dark roots that bend smoothly like a blossoming branch, with small clusters of five-petaled cherry blossoms along the upper edge. The feathers hang in three clear layers; each one is a soft chain of overlapping cherry blossom petals that loosens toward its end, where the last petals drift apart. Petals are round with one small notch at the top. No feather has a straight edge or a sharp tip. The petals are the color of the night sky near the bones, turn dusty rose halfway down and end in faded pale pink, with a trace of violet on the three outermost feathers. A faint aurora teal glow comes from the base of the petals and fades before it reaches their edges.
HALO: one complete upright ring of pure aurora light behind the head; the inner ring measures just under two head-heights across. It has no solid parts. The inner ring is a clean, unbroken, solid-looking band of blinding cold white light, about one fifteenth as thick as the ring is wide, clearly the strongest light in the image, with a crisp inner edge and darkness inside it. From this ring, translucent aurora curtains stream outward in all directions, uneven in length, tapering to points like slow tongues of light, with fine radial streaks like thin silk in wind. Color shifts from cold white to aurora teal to faint violet, then dissolves into the dark. It flows like northern lights; it does not burn.
ROOTS: bark-covered roots about as thick as her armored forearm, with a faint teal glow deep in the cracks, leave the center of her back plate, hang down behind her and sink into the stone floor. Their exact number is given under COMPOSITION. No other roots are visible.
SWORDS: a matched pair of otherworldly fantasy swords that look molten, pulled upward and frozen rather than cut or forged. In both, guard and blade are one continuous shape: the two outer ends of the wide guard are exactly where the two cutting edges begin. From there the edges sweep inward in long concave curves and narrow slowly and steadily all the way to a fine point, with no step, notch or seam, like a drop of light being drawn upward. The two ends of the guard are clear points and the widest place of the whole sword; right after them the edges already curve inward, with no bulge, shoulder, spade or diamond shape. The narrowing is slow: one hand's width above the guard the blade is still more than half as wide as the guard, so the guard never looks like a separate crossbar. Her right hand holds the first, like a strip of northern lights frozen into a sword. It is long, about four and a half times the height of her head, never short or dagger-like; even when foreshortened it reads as at least two and a half head-heights. The whole blade bends, not just a stripe inside a straight blade. It looks like a ribbon of clear water that was gently twisted while being pulled upward and then froze: about five soft, unevenly spaced bends that get smaller toward the tip, each shifting the blade by only a tenth of its width, with left and right edges that do not run parallel. The blade is clear, wet-looking translucent ice in broad, clean planes of color, divided lengthwise into two bands: one smooth, clear and deeper aurora teal, the other lighter with a fine frosted grain, with a thin cold white line between them. It is brightest along the upper two thirds and sinks into deep saturated teal near the guard; a soft bright spot glows at each twist, and one edge carries a crisp cold white rim. The guard is matte pale silver steel that looks like stretched molten silver: long smooth flow lines gather at the grip, fan out to both ends, and stream up into the crystal, where the steel thins and dissolves into the light. Both ends of the guard rise and turn directly into the edges of the blade. A few soft, feathered wisps of aurora light, like mist torn by wind, slant upward from one edge and stay close to the blade. Oval off-white leather grip that simply rounds off at the end. The second sword rests at her right hip in a wide plain black hard scabbard with a rounded end. Its hilt and the flared root of its blade stay visible above the scabbard: one single piece of matte black steel, never silver or shiny, flowing down from the blade over the guard and ending in two blunt tips that drop toward the grip; black leather, thin frost, no glow. An empty pale grey hard scabbard, wide at the mouth and tapering slowly to a rounded end, hangs at her left hip; its mouth is a plainly visible dark, empty opening with no handle in it. There are only these two swords.
```

#### 概念圖：構圖（九選一）

目前採用的是「極夜收光」「拒步」「落櫻斬」。

**全身立繪**（第一階段）

```text
COMPOSITION
Portrait format 2:3. Full body visible, feet included, front three-quarter view at eye level. She stands still, sword lowered, wings folded behind her like a long cloak reaching mid-calf. Exactly three roots connect her back to the floor. The halo is calm: mostly the inner white ring, with short, faint light curtains. Her gaze rests on the opponent's sword below the frame. Round stone courtyard in polar night with frost on the slabs; behind her the huge dark trunk of a tree held by black steel chains, fading into haze. A few near-black petals drift down.
```

**寬幅行禮**（第三階段）

```text
COMPOSITION
Wide format 21:9. Low camera angle, figure centered from the knees up, wings fully spread and almost filling the width. She holds the sword upright in front of her chest in a knight's salute, blade pointing to the sky, without covering her face. The complete aurora halo sits directly behind her head as the brightest point of the image, its light curtains streaming outward. The sky above is an empty black; thin threads of aurora light are drawn down from it into her wings. Exactly one root is visible behind her. The background is only haze and the faint outline of chained steel piles.
```

**高舉劍刃**（第三階段「極光斷」的前兆，從被擊倒的玩家眼中看她）

```text
COMPOSITION
Format 3:2. Extreme low camera angle from the viewpoint of a player who has been knocked down onto the stone floor, looking steeply up at her. She stands on the same floor two steps away, seen from the knees up, centered, large and dominant in the frame, with clear foreshortening: legs and waist cloth nearer, head and sword farther away.
Her right arm is stretched straight up, on the viewer's left, holding the first sword vertically overhead. The whole blade and its tip stay inside the frame, with generous empty sky above her hand: in this steep view the blade still reads as about two and a half times the height of her head. The blade grows out of the full width of the guard, narrows slowly to the tip through a few soft, uneven bends like a twisted ribbon of ice, and glows in clean planes of aurora teal with a crisp cold white rim. Soft, feathered wisps of aurora light slant upward from one edge. One soft glint sits near the tip. Her left arm hangs relaxed at her side, fingers slightly open.
Her face is seen from below: the underside of her chin and jaw is visible and the face is foreshortened, never level or front-on. Both eyes are equally open, lids only slightly lowered, and look down past her cheeks at the viewer's own sword just below the lens: quiet, tired and certain, without anger or a smile. The raised arm does not cover her face or the halo.
The complete aurora halo sits directly behind her head as the brightest point, its light curtains at full length and streaming outward. Both wings are fully spread and slightly raised; they fill both sides of the image, run out of the frame at the left and right, and close off the sky like a ceiling. Their petals are night-colored near the bones and faded pink at the ends. A few very thin, almost vertical threads of aurora light fall from an empty black sky and are woven between the feathers. Exactly one root is visible behind her. Waist cloth and side locks lift gently in the updraft. A few near-black petals fall toward the camera, the nearest ones large and out of focus. Behind her and her wings there is only empty, dark blue-green haze, slightly lighter around the halo and near the bottom of the frame: no trees, no blossoms, no walls, no roofs, no buildings, no chains. The floor itself is out of frame.
```

**伸劍俯視**（第二、三階段，不對應特定招式）

```text
COMPOSITION
Wide format 16:9. Close, low camera angle from slightly below chest height, at her front right, looking up at her. Her head and upper body fill the right half of the frame, with her head in the upper right. Her right arm is stretched straight out across the image toward the viewer's left, slightly foreshortened, the armored hand left of center. It holds the first sword in one line with the arm, pointing left and slightly upward. The guard and the lower half of the blade are fully visible; the rest of the blade leaves the frame at the left edge, where it is still about half as wide as the guard, so it clearly continues far outside.
Her head is turned toward the sword arm in a three-quarter view. Her eyes, lids only slightly lowered, look down past the blade at someone below the frame: calm, tired and unhurried. Wind carries her side locks and loose strands to the right.
The complete aurora halo sits directly behind her head as the brightest point; some of its light curtains leave the frame at the top. One wing sweeps behind the sword arm along the lower left, the other is a dark shape at the right edge. Both are near-black, softly painted and lit only along the edges.
The background is empty, dark blue-green haze with three or four very thin diagonal threads of aurora light: no trees, no blossoms, no walls, no roofs, no buildings, no chains. A few near-black petals drift past, the nearest two or three large and out of focus at the lower left and bottom edge. No roots, no second sword and no scabbards in frame.
```

**拒步**（第一階段的前兆，現用於 `boss-phase-1.webp`）

```text
COMPOSITION
Wide format 16:9. A slow warning stroke on the ground, seen from a little above waist level in a front three-quarter view with a clear view of the floor. She stands right of center and steps sideways toward the viewer's left, front knee bent, rear leg straight, both boots flat on the stone. She leans from the hips, head and shoulder inclined, eyes following the point of her sword. Her right hand hangs low outside the front knee and holds the first sword; the entire blade runs down and out toward the lower left foreground. The very tip touches the frozen paving and scores one shallow, sweeping arc through the white frost. Near-black petals slide aside along both lips of the arc and leave dark stone between them. Her empty left hand floats back for balance.
Both wings are folded down her back like a cloak reaching mid-calf. Exactly three roots trail behind her and enter the paving at different distances. The halo is calm, with short, faint light curtains. Round stone courtyard at night; behind her the huge dark trunk and the tall chained steel piles fade into deep blue haze.
```

**落櫻斬**（第二階段，現用於 `boss-phase-2.webp`）

```text
COMPOSITION
Wide format 16:9. A fast turning diagonal cut, seen steeply from above in a three-quarter view, looking down past her head at the paving. Her head is in the upper left third, hips near the center, boots in a wide, grounded turning step. Her hips have turned ahead of her shoulders. Her right arm sweeps across the front of her body at the end of one descending slash, the first sword foreshortened toward the lower right foreground with its whole point visible. Her empty left arm opens high behind her as a counterweight, back of the hand toward the viewer. Her eyes follow the cut. Hair and waist cloth whip in the opposite direction.
One wing banks high behind her, the other sweeps low, close to the frosted paving; both are clearly attached to her back. Exactly two roots run from her back plate into the shadow behind her. A dense gust of near-black petals parts cleanly on both sides of the cut and leaves one clear, straight stripe of empty dark air in line with the blade. Only the displaced petals show the movement: no glowing slash, no energy trail. The ground is dark blue-grey stone with a few concentric joints under the frost.
```

**極夜收光**（第三階段開場，現用於 `boss-key-visual.webp`）

```text
COMPOSITION
Portrait format 2:3. The moment she draws the last light out of the night sky. Low camera at knee level from her front left, full body, both boots flat on the stone. She leans back slightly with a twisted upper body, chin turned toward her raised left side, eyelids only slightly lowered. Her empty left arm reaches high and out into the upper right corner, palm upward, five separate, loosely curled fingers against the black sky. Her right arm is lowered on the viewer's left and holds the first sword, pointing down toward the lower left edge, its whole length visible. The raised hand and the lowered blade form one long diagonal with her face clearly visible between them.
Both wings are fully spread and curve skyward on either side. Countless hair-thin threads of aurora light fall from the dark sky and are visibly woven between the feathers, lighting the petals from their base. The threads end in the feathers, never in her hand. The halo is complete and bright. Exactly one root drops from her back to the floor. A few near-black petals drift upward. The background is an almost empty polar night with the palest outline of tall steel piles near the bottom.
```

**歸誓**（第四階段，還沒有圖）

翼、光環與主根都不在了，所以其他三段也要改：

- 「畫風」的 `LIGHT AND COLOR` 換成下面這段。
- 「角色」刪掉 `WINGS`、`HALO`、`ROOTS`，`SWORDS` 中描寫發光與光絲的句子也刪掉。
- 「限制」刪掉寫翼、光環與粉色花瓣的句子。

```text
LIGHT AND COLOR
Low-key and quiet. There is no halo. Soft teal light falls from thin threads of aurora that have risen back into the black sky, high above her. Her face is evenly lit and clearly readable. Hundreds of faded pale pink petals, the same color as her hair, drift down through the dark air and rest on her armor, her shoulders and the frosted stone. Palette limited to blue-black, cold grey, faint teal and faded pink.

COMPOSITION
Format 3:2. Eye level, full body, feet included, seen from the front a few steps away. She stands alone in the center of the round stone courtyard, no taller than the viewer: a tired knight and nothing more. Her eyes are fully open, her brow relaxed, and she looks straight at the viewer. Her right hand holds the first sword upright in front of her chest in a knight's salute, without covering her face; her left arm hangs at her side. The sword gives no light: its blade is like a thin sheet of clear, pale grey-green ice, with three bending strands of pale steel visible inside the lower third. Her back plate carries only short, broken stubs of root, and nothing connects her to the ground. No wings. Far behind her the huge dark trunk and the tall steel piles fade into haze.
```

**半身像**（確認臉與髮色用）

```text
COMPOSITION
Portrait format 4:5. Head and upper chest, camera at eye level, head turned slightly to her right so the left jawline is visible. Eyes lowered. The aurora halo forms a complete circle around her head, its light curtains drifting out of frame; only the base of the wings is visible. No sword and no roots in frame. Plain dark hazy background.
```

#### 概念圖：限制

```text
CONSTRAINTS
One character only, with exactly two legs, two boots and five fingers on each hand; nothing extra shows under the skirt. The hair must read as faded, almost white pink, clearly still pink next to the blue-black steel armor, and brighter than the filigree on it: never vivid or bubblegum pink, and never grey, silver or lavender. The eyes must read as grey, never purple, green or teal. The wings must read as cherry blossom petals: dark as the night near the bones, faded pink only toward the ends, more dark area than pink, no large purple areas, no blade-shaped feathers, no claws or horns on the wing joints. The root lines on the neck do not glow and do not look like cracks. No pink cherry trees, no pink petals in the air except the few leaving the wing ends, no Japanese-style walls or tiled roofs.
No black outlines, no flat cel shading, no photorealistic face, no plastic 3D render look.
No helmet, mask, visor, cape, shield, cloth ribbons, medallion or emblem. The halo is pure light: no metal ring, no wooden ring, no crystals, no gap, no fire, sparks or smoke. The swords look molten and frozen, and guard and blade are one shape: no separate crossbar guard, no step between guard and blade, no chiseled, faceted or cobblestone-like surfaces, no evenly repeated kris or flamberge waves, no blade of constant width, no lava-like streams or busy patterns inside the blade, no mint green or fluorescent color, no star-shaped guard, no long spikes, no hard triangular facets, no curved saber shape, no tube-like or U-shaped guard, no ball or disc pommel, no flowers, petals, leaves or vines on the swords, no neon tube or plastic look. They are not medieval knight swords. No light beams or magic circles. No exposed skin on torso or thighs, no high, raised or block heels. Steel piles, if visible, are tall, plain and upright, well above her height, with chains running inward to the tree: never a low fence, bollards or rubble. No text, logo or watermark. Do not resemble any existing game or anime character.
```

#### 概念圖：局部修改

底圖的構圖、動作與背景已經滿意，只有光環、劍或人物細節不對時使用。附上底圖與參考圖，一次貼一段，用前一步的結果當下一步的底圖。底圖與參考圖只能是用本節提示詞生成的圖。

**只換光環**

除了底圖，再附上光環正確的圖當第二張圖。

```text
Edit the first attached image. Change only the halo behind her head, using the halo in the second attached image as the design reference. Take nothing else from the second image: not its face, pose, camera angle, hair or armor. Completely remove the old ring with all of its branches, crystals and spikes. In the same place and at the same size, paint one complete upright ring of pure aurora light with no solid parts. Its inner ring is a clean, unbroken band of blinding cold white light, about one fifteenth as thick as the ring is wide, with a crisp inner edge and darkness inside it; it is the strongest light in the image. Translucent aurora curtains stream outward from it in all directions, uneven in length, tapering to points like slow tongues of light, shifting from cold white to aurora teal to faint violet before dissolving into the dark. The ring passes behind her head, hair, arm and sword. Its light adds only a thin rim on her hair, shoulders and wings.
Keep everything else exactly the same: camera angle, framing, perspective, pose, face, expression, hair, armor, wings, sword, petals, background, colors and painting style. No metal, wood, crystal, fire, sparks, text or watermark.
```

**只修人物細節**

只附底圖。用來補上左下顎的根痕，並清掉臉上多餘的光斑。

```text
Edit the attached image. Change only these small details on her skin.
Add her mark: a few very fine, slightly raised root lines in almost the same color as her skin, climbing from the back of her neck and ending at her left jawline, which is on the viewer's right. They look like leaf veins pressed under the skin: subtle, matte, thin and irregular. They do not glow, do not look like cracks, scars or tattoos, and do not reach the cheek.
If there is any small white streak or fleck of light on her cheek or under her eyes, remove it and restore smooth, pale skin in soft shadow.
Keep everything else exactly the same: camera angle, framing, pose, face shape, eyes, expression, hair, armor, halo, wings, sword, petals, background, colors and painting style. No text, no watermark.
```

**只修眼睛、靴子或護手**

只附底圖；修護手時再附 `assets/boss-swords.webp` 當第二張圖。三句擇一，一次只修一處。

```text
Edit the first attached image, do not regenerate it. Change only one small detail.
[eyes] Both irises are pale ash-grey with very weak highlights, never green, teal or purple. Keep the shape of the eyes, her gaze and her expression.
[boots] Both boots have completely flat soles, heel and toe at the same height, no raised or block heel.
[guard] Use the crystal sword on the left of the second image as the shape reference. The two ends of the guard are clear points, and the cutting edges start exactly at those points, then sweep inward in long concave curves toward the tip. One hand's width above the guard the blade is still more than half as wide as the guard. No bulge, shoulder, diamond shape or separate crossbar. Keep the sword's length, angle, bends, glow and grip.
Keep everything else exactly the same: camera angle, framing, pose, hands, face, hair, armor, halo, wings, roots, petals, background, colors and painting style. No text, no watermark.
```

**只換劍**

除了底圖，再附上選定的「概念圖：雙劍」當第二張圖。

```text
Edit the first attached image. Change only the swords, using the second attached image as the exact design reference. Keep the full length of the blade: long and slim, about four and a half times the height of her head unless it is cropped by the frame. Replace the sword in her right hand with the light-filled crystal sword on the left of the reference. Keep the position of her hand, the direction and angle of the sword, and its perspective; if the old blade is cropped by the frame, crop the new one at the same edge. Guard and blade are one continuous shape: the outer ends of the guard are where the cutting edges begin, and the edges narrow slowly from there to the tip. It keeps the soft, uneven bends, the two lengthwise bands, the bright rim and the feathered wisps of the reference. Its glow falls softly on her gauntlet but stays clearly dimmer than the halo.
If a sheathed sword is visible at her right hip, replace its hilt and the visible root of its blade with those of the black sword on the right of the reference: one piece of matte black steel, never silver, with thin frost and no glow, and make its scabbard plain black. If an empty scabbard is visible at her left hip, make it plain pale grey.
Keep everything else exactly the same: camera angle, framing, pose, hand, face, expression, hair, armor, halo, wings, petals, background, colors and painting style. No light beams, no text, no watermark.
```

#### 概念圖：生成後檢查

都是實際出過的錯，選圖前逐項看：

- **眼睛**：灰色，只帶一點紫，不偏綠。
- **光環**：直徑將近兩個頭高。內圈寬約直徑的十五分之一，低於二十分之一就要修。
- **雙翼**：一對，看得出是櫻花瓣疊成的，沒有刀刃狀的羽毛。翼根是夜色，尾端才是淡粉，暗的面積比粉的大。
- **劍長**：約四個半頭長。透視縮短時，也不少於兩個半。
- **護手**：兩端是整把劍最寬的地方，也是刃的起點。往上一個手掌寬的地方，劍身仍有護手的一半以上。沒有鼓起、菱形或階梯，也不像另外裝上去的橫桿。
- **劍的數量**：只有兩把。左腰的灰鞘是空的，右腰的黑劍沒有拔出。
- **階段**：第一階段收翼、三條主根；第二階段展翼、兩條；第三階段展翼、一條；第四階段沒有翼、光環與主根。
- **身體**：兩條腿、兩隻靴子、每手五指，靴底是平的。
- **背景**：鋼樁高而直，鎖鏈連向樹幹，不是矮圍欄或碎石堆。

#### 概念圖：雙劍

確認劍的造型用。這段可以單獨使用，不必加上其他段落。

```text
Weapon concept art, portrait format 2:3, high-end anime game key visual, painterly digital illustration with soft blended shading, very thin tinted linework and luminous translucent color. Two matching one-handed fantasy swords stand upright side by side, points up, full length visible, seen straight from the front, against a plain near-black blue-grey background with faint haze. Both are 1.3 m long and share one otherworldly design language: they look molten, pulled upward and then frozen, with long slow curves and surfaces worn smooth by water. The swords are the only subject and are painted with rich, luminous color, like a hand-painted game key visual and not like a product render.

SHARED SILHOUETTE, the most important point: guard and blade are one continuous shape. The two outer ends of the wide guard are exactly where the two cutting edges begin. From there the edges sweep inward in long concave curves and narrow slowly and steadily all the way to a fine point, like a drop of light being drawn upward. There is no step, notch, gap or seam between guard and blade, and no separate crossbar. The blade never has a section of constant width.

SHARED CURVE: each blade looks like a ribbon of clear water that was gently twisted while being pulled upward and then froze. It has soft, unevenly spaced bends that get smaller toward the tip; each bend shifts the blade sideways by only about a tenth of its width. The left and right edges do not run parallel: the blade is slightly narrower where it twists and slightly wider where it bends, and the tip leans a little to one side. Clearly curved, but never an evenly repeated wave.

SHARED SURFACE: metal that has flowed and set. Long, smooth flow lines run along the direction of the pull, like stretched molten silver or cooled wax. No cut planes, no chisel marks, no hammered dents, no cobblestone or rock texture.

LEFT SWORD, "the frozen aurora": crystal outside, steel inside. 16 cm wide at the guard, 9.5 cm wide a little above it, 5.5 cm in the middle, 2.3 cm near the tip, with about five soft bends. The blade is clear, wet-looking translucent ice, painted in broad, clean planes of color with smooth gradients and very little inner detail. Lengthwise it is divided into two bands that trade width at every twist: one smooth, clear and deeper aurora teal, the other lighter with a fine frosted grain like powdered ice. A thin cold white line runs between them. Light fills the whole blade, including the wide root between the two ends of the guard: brightest along the upper two thirds, sinking into deep saturated teal near the guard, with a soft bright spot at each twist. One edge carries a crisp cold white rim, the other fades softly; both are slightly uneven like melting ice. The hue is cool aurora teal leaning toward cyan, never mint green, never fluorescent. The guard is matte pale silver steel: flow lines gather at the grip, swell at the center, fan out to both ends and stream upward. The steel grows thinner as it rises, with an irregular border like water creeping over ice, and dissolves into the light. Both ends of the guard rise and turn directly into the edges of the blade, continuing as a thin silver line for a short way. At the center the flow lines gather into three bending strands of uneven thickness that run up into the crystal and melt away within the lower third. Four to six soft, feathered wisps of aurora light, like mist torn by wind, slant upward from the edges, most of them on the same side, blurred and short, close to the blade; never loose strips, loops or flames. Off-white leather grip with an even, faint yellow tone and no stains.

RIGHT SWORD, "the night after the aurora": steel outside, crystal inside. The same silhouette, broader and heavier, narrowing more slowly: 17 cm wide at the guard, 10 cm a little above it, 6.5 cm in the middle, 3.3 cm near the tip, with three or four slower bends and calm, smooth edges. Guard and blade are one single piece of matte black steel without any border. Its flow lines run down from the blade, pour over the guard and end in two blunt rounded tips that drop slightly toward the grip. It is painted in the same broad, clean planes: one side deep matte black, the other slightly lighter like still water at night, with a clean thin grey rim along one edge and no wear. One vein of dark smoky grey, unlit crystal starts as a fine thread at the center of the guard, grows to 1 to 2 cm wide and follows the twist of the blade from side to side up to the tip, like a river before dawn; it has a fine frosted grain and is only slightly lighter than the steel. Black leather grip, thin frost on the guard and the root of the blade. No glow on this sword.

Both grips are oval, slightly swollen in the middle, and grow out of the guard without a metal collar; they simply round off at the end.

Exactly two swords. No crossbar guard, no chiseled or faceted surfaces, no evenly repeated kris or flamberge waves, no lava-like streams or busy patterns inside the blade, no needle or spike shapes, no star-shaped guard, no curved saber shape, no ball or disc pommel. No flowers, petals, leaves, vines or other plant shapes. Not medieval knight swords, no gems, no engraving, no hands, no scabbards, no flames, no light beams, no neon tube or plastic look, no text, no watermark. Do not copy any existing game or anime weapon.
```

#### 3D 本體

不含翼、光環、主根、劍與劍鞘。正面、側面、背面各生成一張，只換第一句的角度。

```text
Character reference for image-to-3D, front view, near-orthographic with no perspective distortion, full body, A-pose, empty hands, plain light grey background, even diffuse lighting without cast shadows or rim light.
Slender athletic woman who looks about thirty, 170 cm, 7.3 heads tall, semi-realistic anime face, bare face, calm tired expression, pale ash-grey eyes. Straight, very pale low-saturation pink hair close to #E3BCC0, side-parted bangs, one lock on each side reaching the collarbones, back cropped short. Fine raised root lines in nearly the same color as the skin from the back of the neck to her left jawline.
Practical full plate armor in blue-black steel, semi-matte, with quiet inlaid cherry-rose metal filigree of scrolls and cherry blossoms on the pauldrons, elbows, knees and skirt plates and thin double cherry-rose edging, fully covered torso and thighs, one smooth breastplate with a center ridge, no emblem and no filigree, five-sepal gorget below the jaw, each pauldron built from three overlapping layers of broad, pointed, petal-shaped plates falling over the upper arm, each with one hard center ridge, beveled sides and an out-turned tip, no saw-toothed edges, three horizontal waist plates, upper arms in fine black scale mail, full gauntlets, pointed sabatons with completely flat soles and no raised heel. Four split cloth panels from waist to mid-calf, three midnight indigo and one narrow ash-grey panel in front, frayed hems embroidered with cherry-rose scrolls, thin slivers of faded dusty pink lining. The back plate has two wing sockets beside the spine and three cracks stacked along the center line with the metal bent outward; a short, frayed edge of old folded cloth shows in the lowest crack.
No wings, no halo, no roots, no weapon, no scabbard, no cape, no glow.
```

#### 3D 單側羽翼

只生成左翼，右翼用鏡射。

```text
Single left wing for image-to-3D, isolated object, fully spread, flat front view, near-orthographic, plain light grey background, even diffuse lighting without cast shadows. Shaped like the wing of a large bird. Wing bones are slim twisted dark roots that bend smoothly like a branch, no claws, with small clusters of five-petaled cherry blossoms along the upper edge. Nine long outer feathers, twelve shorter middle feathers, small scale-like petals covering the bones. Each feather is a soft chain of overlapping cherry blossom petals that loosens toward its end; petals are round with one small notch, no straight edges, no sharp tips. Petals are dark night purple near the bones, dusty rose halfway down, faded pale pink at the ends, a trace of violet on the three outermost feathers. Clear gaps between the outer feathers.
```

#### 3D 主根

三條共用這張圖：最粗的一條直徑 11 cm，其餘兩條縮成 7 cm。裂縫裡的青光匯入後再用 emissive 貼圖加上。

```text
Single tree root for image-to-3D, isolated object, full length visible, flat side view, near-orthographic, plain light grey background, even diffuse lighting without cast shadows. One long, heavy root that hangs in a slow, gentle curve, round in cross-section, nearly the same thickness along its whole length and slightly thinner toward the lower end. Dry, cracked, very dark brown bark close to #2E2622, with deep cracks running lengthwise and a few short, broken side rootlets lying close to the surface. Both ends are plain and blunt. No thorns, no leaves, no blossoms, no soil, no chain, no metal, no glow.
```

#### 光環貼圖

光環沒有實體，不送進圖片轉 3D 的工具。用這段生成貼圖，再以加亮混合疊在兩層面片上。

```text
Square texture of a halo made of pure aurora light, flat front view, perfectly centered, solid pure black background. A clean, complete inner ring of blinding cold white light, about one fifteenth as thick as the ring is wide, with a crisp inner edge and empty black inside it. Translucent aurora curtains stream outward from the ring in all directions, uneven in length, tapering to points like slow tongues of light, with fine radial streaks like thin silk in wind. Color shifts from cold white to aurora teal to faint violet, then fades completely to black before reaching the image border. No solid ring, no crystals, no fire, no sparks, no smoke, no lens flare, no character, no text.
```

#### 3D 成對的劍

兩把分兩次生成，全長相同。晶體的光與邊緣的光絲不畫進圖裡，匯入後再用 emissive 貼圖與面片加上。

**未央**

```text
Otherworldly fantasy one-handed sword that looks molten, pulled upward and frozen, for image-to-3D, isolated object, flat side view, near-orthographic, plain mid-grey background, even diffuse lighting. Total length 1.3 m. Guard and blade are one continuous shape: the two outer ends of the guard are exactly where the two cutting edges begin, and from there the edges sweep inward in long concave curves and narrow slowly and steadily to a fine point, without any step, notch or seam. Width: 16 cm at the guard, 9.5 cm a little above it, 5.5 cm in the middle, 2.3 cm near the tip; 7 mm thick at the center, thinning toward the edges. The blade looks like a ribbon of clear water that was gently twisted while being pulled upward and then froze: about five soft, unevenly spaced bends that get smaller toward the tip, each shifting the blade by about a tenth of its width, with left and right edges that do not run parallel and a tip that leans slightly to one side. It is semi-translucent pale teal ice, smooth and wet-looking, divided lengthwise into a clear smooth band and a lighter band with a fine frosted grain, filling the full width between the ends of the guard, with slightly uneven edges like melting ice. The guard is matte pale silver steel with long smooth flow lines like stretched molten silver: they gather at the grip, fan out to both ends, and stream up into the crystal, where the steel thins out with an irregular border. Both ends of the guard rise and turn directly into the edges of the blade. Three bending steel strands of uneven thickness run up the center and fade out within the lower third. Oval off-white leather grip without a metal collar, slightly swollen in the middle, simply rounded off at the end. No crossbar guard, no chiseled or faceted surfaces, no hammered dents, no rock texture, no spikes, no star shapes, no evenly repeated kris waves, no ball pommel, not a curved saber, no flowers, leaves or plant shapes, not a medieval knight sword, no gem, no engraving, no glow, no wisps.
```

**負曉**

```text
Otherworldly fantasy one-handed sword that looks molten, pulled upward and frozen, for image-to-3D, isolated object, flat side view, near-orthographic, plain mid-grey background, even diffuse lighting. Total length 1.3 m. Guard and blade are one single piece of matte black steel without any border: the two outer ends of the guard are exactly where the two cutting edges begin, and from there the edges sweep inward in long concave curves and narrow slowly and steadily to a point, without any step, notch or seam. Width: 17 cm at the guard, 10 cm a little above it, 6.5 cm in the middle, 3.3 cm near the tip; 8 mm thick at the center. The blade looks gently twisted while being pulled upward: three or four soft, unevenly spaced bends that get smaller toward the tip, each shifting the blade by about a tenth of its width, with left and right edges that do not run parallel. Broad clean surfaces, calm smooth edges and a clean thin grey edge line, no wear. Long smooth flow lines run down from the blade, pour over the guard and end in two blunt rounded tips that drop slightly toward the grip. One vein of dark smoky grey, unlit crystal starts as a fine thread at the center of the guard, grows to 1 to 2 cm wide and follows the twist of the blade from side to side up to the tip. Oval unused black leather grip without a metal collar, slightly swollen in the middle, simply rounded off at the end. No crossbar guard, no chiseled or faceted surfaces, no hammered dents, no rock texture, no spikes, no star shapes, no evenly repeated kris waves, no ball pommel, not a curved saber, no flowers, leaves or plant shapes, not a medieval knight sword, no gem, no engraving, no glow.
```

#### 3D 劍鞘

兩個分兩次生成，都是空鞘。劍另外匯入，再插進負曉的鞘。

**未央的鞘**

```text
Empty hard sword scabbard for image-to-3D, isolated object, full length visible, flat side view, near-orthographic, plain mid-grey background, even diffuse lighting. About 90 cm long, straight, with a flat oval cross-section: 9 cm wide at the mouth, narrowing slowly and evenly to a blunt, rounded end. Plain, matte pale grey surface. The mouth flares open very slightly, its rim worn down to the base material, with a dark empty opening. No sword, no handle, no belt, no metal fittings, no engraving, no gem, no pattern, no glow.
```

**負曉的鞘**

```text
Empty hard sword scabbard for image-to-3D, isolated object, full length visible, flat side view, near-orthographic, plain mid-grey background, even diffuse lighting. About 90 cm long, straight, with a flat oval cross-section: 10 cm wide at the mouth, narrowing slowly and evenly to a blunt, rounded end. Plain, matte black surface without a single scratch. The mouth is cut straight, with a dark empty opening. No sword, no handle, no belt, no metal fittings, no engraving, no gem, no pattern, no frost, no glow.
```

#### 排除詞

只給有獨立排除詞欄位的工具使用；沒有這個欄位的工具，用前面的「限制」即可。

```text
helmet, mask, visor, vivid pink hair, bubblegum pink, blond hair, purple eyes, blue eyes, green eyes, teal eyes, ponytail, thick black outlines, flat cel shading, photorealistic face, plastic render, solid ring halo, metal halo, wooden halo, crystal halo, broken halo, burning fire, white feathers, purple wings, pink wings, bat wings, wing claws, multiple pairs of wings, glowing cracks on face, extra roots, gold trim, white armor, long blue coat, cloth ribbons, medallion, emblem, text, logo, watermark, medieval knight sword, ball pommel, round disc pommel, needle blade, kris, flamberge, evenly waved blade, lava texture, mint green, star-shaped guard, U-shaped guard, crossbar guard, chiseled guard, faceted guard, cobblestone texture, long spikes, angular facets, saber, floral sword, vines on sword, neon tube, plastic sword, light beams, magic circle, shield, cape, exposed skin, cleavage armor, high heels, block heels, extra legs, extra boots, extra fingers, third sword, short sword, dagger, low fence, rubble, neon colors, pink cherry trees, Japanese tiled roof, chibi, gore
```
