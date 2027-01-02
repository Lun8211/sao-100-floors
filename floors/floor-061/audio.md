---
floor: 61
audio_pack_id: "audio-floor-061"
composer_or_curator: "@roblox01011"
license: "CC-BY-SA-4.0"
ai_assisted: true
ai_role: "人類層主定方向（還原原作湖心城堡城市與昆蟲之湖的反差）；AI 協助編寫原創編曲規格與生成 Prompt；原創內容已就地標註【本計畫原創】，非原作設定"
human_curator: "@roblox01011"
---

# 🎵 第 61 層音樂與聲景規格（Floor 61 Audio Spec）

> 本檔案定義第 61 層原創配樂的風格藍圖。嚴禁官方商業原聲帶（OST）或無授權音檔；僅提交原創編曲規格與可復現的 AI 作曲 Prompt，歡迎以 CC BY-SA 4.0 提交原創 MIDI / OGG 實現。
>
> 整層聲音設計的底層是**反差**：湖心城堡城市的安靜日常，與湖面之外細密不斷的振翅聲。玩家不用看地圖，聽人聲與振翅聲的比例，就知道自己離「家」多遠。
>
> **湖光動機（全層統一）**：三個音——中、高、低，如漣漪擴散後沉回水面。主城、野外、迷宮、Boss 四段配樂共用此動機：主城是它被鍋鏟與人聲包住的樣子，野外是它被振翅聲切碎的樣子，Boss 戰是它被嗡鳴音高追著跑的樣子。
>
> **3D 試玩版目前放的音樂**：先用現成、授權允許的曲子（CC0、CC BY、CC BY-SA）頂著，曲名、作者、授權見 [`docs/demos/floor-061/audio/CREDITS.json`](../../docs/demos/floor-061/audio/CREDITS.json)；等照本檔寫的原創配樂做出來再換。

## 1. 主城主題曲《湖心的晚餐》（Selmburg）

- **情緒關鍵詞**：白牆與湖光的明亮、昂貴而安靜的日常、有人等你回城吃飯的暖意
- **BPM / 拍號 / 調性**：88 BPM · 3/4 拍 · F 大調
- **核心配器**：鋼琴單音撥奏如水面反光、長笛吹湖光動機的主旋律、弦樂四重奏長音鋪底；背景層混入碼頭渡船鈴、共用廚房的鍋鏟聲與壓低的交談聲——賽爾姆堡的人聲永遠不大聲，這是這座城的教養，也是房價的一部分
- **動態變奏**：
- **白天**：完整編制，長笛旋律明亮，渡船鈴在樂句之間穿插
- **傍晚**：加入低音提琴撥弦，鍋鏟聲與交談聲變密——回城吃飯的時間到了，音樂本身在催人回家
- **夜晚**：只剩鋼琴單音與湖水拍岸聲，尖塔夜蛾的撲翅聲偶爾掠過；城牆燈亮起時，弦樂以極弱的長音回應
- **結構與循環點（Loop）**：1:40 無縫循環，時段交界以渡船鈴銜接
- **AI / 編曲參考 Prompt**：`Original medieval fantasy castle-city theme on a vast lake, gentle piano droplets, flute melody built on a three-note ripple motif, warm string quartet pad, distant ferry bell, soft kitchen sounds and hushed conversation, bright white granite and lake light, nostalgic but never saccharine, seamless loop, 88 BPM, 3/4 time, F major`

## 2. 野外氛圍《振翅的湖面》（Insect Lake — Field）

- **情緒關鍵詞**：開闊湖面的孤獨、霧中的方向感喪失、振翅聲由遠而近的警覺
- **BPM / 拍號 / 調性**：72 BPM · 4/4 拍 · D 小調（晴天轉 D 多利安色彩）
- **核心配器**：獨奏中提琴拉長音、豎琴稀疏泛音如水面漣漪、湖風與拍岸聲作為持續背景層；湖光動機以遠距離渡船霧號出現，間隔隨玩家與賽爾姆堡的距離拉長而變稀——離家越遠，動機越聽不完整
- **動態變奏**：
- **晴天渡湖**：中提琴旋律完整，振翅聲只在遠處島嶼方向隱約可聞
- **霧天**：旋律被霧「吞掉」：中提琴長音逐漸被振翅聲與霧號取代，方向感全靠聲音——這是渡船停航的聽覺訊號
- **昆蟲索敵**：振翅聲音高陡升時，低音弦樂加入不規則撥奏提示，但不直接轉入戰鬥音樂——牠們還在聞你帶了什麼吃的
- **夜間靜燈島**：抽掉全部旋律配器，只剩湖水、風聲與偶爾的撲翅聲；不點燈的人，音樂也不替他點燈
- **結構與循環點（Loop）**：2:00 無縫循環，動態層以交叉淡化進出
- **AI / 編曲參考 Prompt**：`Sparse lake-crossing ambience in a fantasy world, solo viola long tones, harp harmonics like ripples, wind and waves, distant ferry foghorn playing a three-note motif, faint insect wingbeats growing closer in mist, lonely and alert, no percussion, seamless loop, 72 BPM, 4/4 time, D minor`

## 3. 迷宮氛圍《濕石窟的嗡鳴》（Labyrinth Island）

- **情緒關鍵詞**：潮濕石窟的壓迫、無方向的嗡鳴、每一步漣漪都是情報洩漏
- **BPM / 拍號 / 調性**：56 BPM · 4/4 拍 · G 小調，節拍與水滴落下的節奏對齊
- **核心配器**：低音大提琴震音、地下水道的水聲與排水鋼管的金屬共鳴、牆面滲水的水滴聲作為節奏骨架；湖光動機被拉長為每小節一個音，第三個音只在隊伍抵達乾燥安全區時才完整響起——玩家聽到完整動機，就知道可以喘口氣了
- **動態變奏**：
- **水道推進**：只有低音震音、水滴與被石壁放大的振翅嗡鳴，節奏嚴格不變
- **氣味警戒**：隊伍使用藥水或點亮強光時，嗡鳴音高逐漸上升，低音震音加入心跳式撥奏——紀律的代價用耳朵先聽見
- **安全區**：嗡鳴退遠，湖光動機完整響起一次，加入極弱的鋼琴單音——主城主題的碎片，提醒玩家湖心還有一盞燈
- **結構與循環點（Loop）**：1:12 無縫循環，事件音效為獨立觸發層
- **AI / 編曲參考 Prompt**：`Dark flooded labyrinth ambience, slow dripping water as rhythm, deep cello tremolo, underground waterway and resonant steel pipes, directionless insect hum amplified by wet stone walls, a three-note motif stretched across bars and completed only in safe zones, no melody, seamless loop, 56 BPM, G minor`

## 4. 守層 Boss 戰《漣漪蜻王》（Ripplewing）

- **Phase 1（掠水試探）**：132 BPM · G 小調。弦樂切分如振翅頻率，湖光動機改由銅管短促齊奏；每次俯衝前嗡鳴音高陡升，動機完整響一次作為聽覺前搖——玩家可以背對 Boss，靠耳朵與漣漪判斷俯衝軸線。
- **Phase 2（花落滿湖）**：升至 142 BPM，加入低音滑奏與細碎的撥弦對應落花；花苞的脈動聲成為背景節拍，掠翅蟲群的振翅聲在聲場外圍繞行，補給組使用藥水時蟲群聲會明顯向該方位收攏——氣味紀律的聽覺回饋。
- **Phase 3（彩翼狂舞）**：148 BPM 並轉 A 小調，嗡鳴變得斷續，湖光動機的音序倒置（低、高、中）對應弧線俯衝；最終掠影的懸停期間全曲抽空，只剩彩色翅膀展開的風聲與水滴聲；撞擊停轉的 5 秒，以完整動機的銅管齊奏宣告總輸出窗口開啟。
- **結尾**：Boss 倒下後不接勝利號角，只回到主城主題的鋼琴單音與一聲渡船鈴——船還在等，晚餐還熱著。（3D 試玩版先用全塔共用的 `bgm-boss-cleared`，等本層配樂做好再照這裡換。）
- **AI / 編曲參考 Prompt**：`Epic boss battle against a colossal dragonfly inside a flooded gothic cathedral overgrown by a forest, driving string ostinato like wingbeats, brass stabbing a three-note ripple motif as warning before diving attacks, rising insect hum as audio telegraph, soft low glissandi and light plucked strings for falling petals on the water, sudden silence before the final dive, no choir, no magic sparkle, 132 BPM, G minor`
