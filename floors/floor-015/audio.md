---
floor: 15
audio_pack_id: "audio-floor-015"
composer_or_curator: "@Lun8211"
license: "CC-BY-SA-4.0"
ai_assisted: true
human_curator: "@Lun8211"
---

# 🎵 第 15 層音樂與聲景規格（Floor 15 Audio & Soundscape Spec）

> 本檔案定義第 15 層原創配樂藍圖。嚴禁官方 OST 或未授權商業音檔；歡迎提交原創 MIDI / OGG 連結或改進編曲。
> 整層聲音的核心母題是 **「潮鐘 × 鍛鋼索 × 海水回音」**：配樂隨 [`environment.yaml`](./environment.yaml) 的 `tide_system` 與 `world_flag_hooks` 動態切換，潮水漲落本身就是指揮棒。

---

## 1. 主城主題曲《雙擺鐘與懸索港》（Brinehold — Day）
- **情緒關鍵詞**：開拓邊境的豪邁與秩序、鹹濕海風、規律運轉的機械渡口生活感
- **BPM / 拍號 / 調性**：98 BPM · 3/4 拍（模擬吊籠隨海風微微擺盪的律動）· E 多利亞調式（E Dorian）
- **核心配器**：六弦木吉他與布祖基琴（Bouzouki）撥奏、低音手風琴鋪底、大提琴拉出如潮汐進退的長弓、遠景混入真實港口木輪絞盤喀嗒聲與海鷗遠啼
- **結構與動態聯動**：
  - `0:00–1:42` 無縫循環；
  - 每次主城雙擺潮鐘敲響前 2 秒，配樂自動淡出高頻弦樂，把空間讓給定音於 **E2** 的青銅大鐘與 1.9 秒峽谷回音，鐘聲餘韻自然接回下一小節主旋律；
  - 當 `flag_f015_boss_cleared: true` 後，日落時分變奏版加入柔和木笛長音，呈現海港安定後的日常餘韻。
- **AI / 編曲參考 Prompt**：`Original medieval coastal cliff town theme, acoustic guitar and Irish bouzouki arpeggios, warm low accordion pad, swelling solo cello mimicking ocean tides, subtle wooden winch clicks and distant bronze harbor bell in E Dorian, brisk salty sea breeze atmosphere, seamless loop, 98 BPM, 3/4 time`

---

## 2. 野外雙態主題《白殼鹽灘與急漲鐘聲》（Crustflat — Tide-Driven Dynamic）
- **情緒關鍵詞**：低潮時的空曠清脆探索感 → 急漲倒數的心跳緊迫感
- **BPM / 拍號 / 調性**：
  - **低潮探索層（`low_tide`）**：84 BPM · 4/4 拍 · D 小調；稀疏的獨奏中提琴、金屬碗與結晶鹽粒擬音打擊、低沉空心鋼管共鳴（對齊鋼柱潮穴 `68 Hz` 基頻），營造置身乾涸海底的奇異寂靜。
  - **急漲警戒層（`rising_surge` 前 20 分鐘觸發）**：無縫疊加至 **116 BPM**！加入雙倍速低音弦樂切分、遠處峽灣湧潮白浪轟鳴與規律敲擊的銅製船鐘，催促仍在底谷採礦的玩家立刻撤向避潮石龕。
  - **滿潮斷崖層（`high_tide` 走東岸棧道）**：抽掉底鼓，轉為高音域愛爾蘭哨笛與拉緊鋼索般的弓弦泛音，凸顯數十公尺高空懸橋的孤懸與風聲。
- **AI / 編曲參考 Prompt**：`Dynamic fantasy fjord canyon exploration ambience, sparse solo viola, subtle metallic steel-pillar resonance drone, crisp salt-crust crunch percussion, gradually building urgent low string ostinato and distant surging waves with warning bronze ship bell, no magic chimes, loopable, 84 to 116 BPM, D minor`

---

## 3. 迷宮氛圍《沉潮海閘與鋼柱低鳴》（Sunken Sluice Labyrinth）
- **情緒關鍵詞**：巨型水壓的沉悶壓迫、時間流逝的滴答、鋼骨結構的冰冷回響
- **BPM / 拍號 / 調性**：64 BPM · 5/4 拍（刻意製造不穩定的不對稱拍感）· C 小調
- **核心配器**：無主旋律；以低音大提琴弓背擊弦、生鏽鐵鏈摩擦採樣、滲水滴落石槽的長殘響，以及隨水位逼近逐漸提高音高的金屬共鳴長音（`68 Hz → 132 Hz`）構成——耳朵敏銳的玩家能直接聽出海閘外的水位壓力正在升高。
- **AI / 編曲參考 Prompt**：`Tense dark flooded stone-and-steel sluice labyrinth ambience, 5/4 odd-meter slow pulse, contrabass col legno clicks, dripping cavern water with long reverb, rattling bronze chains, rising low metallic hull groan from water pressure, no melody, no choir, loopable, 64 BPM, C minor`

---

## 4. 守層 Boss 戰《斷潮重螯・克萊斯》（Crassus Encounter）
- **Phase 1（低潮鹽灘，126 BPM · D 小調）**：
  - 沉重軍鼓與金屬鐵砧打擊模擬破鹽甲的厚重撞擊感，搭配俐落弦樂切分；每當克萊斯發動重螯砸灘前搖（1.1 秒），打擊樂短暫留白半拍，突出鹽塊簌簌墜落的聽覺信號。
- **Phase 2（海閘震裂・湧潮齊膝，134 BPM · D 小調轉厚重低頻銅管）**：
  - 轉場 6 秒湧潮灌入時以低音長號齊鳴與巨大水浪轟鳴貫穿；進入水中作戰後，混音刻意加入低通濾波的悶沉水壓律動，並在「雙螯拍水浪牆」倒吸水前 1.4 秒拉出急速上揚的弦樂倒吸音。
- **Phase 3（滿潮孤柱與斷橋決戰，146 BPM · E 小調）**：
  - 全面解放高速弦樂連奏、戰鼓與鐵索崩緊般的尖銳高音小提琴泛音，推高孤柱上步步驚心的死鬥張力；
  - **關鍵聽覺設計**：發動「斷柱撞擊」的 1.6 秒前搖期間，主旋律刻意壓低，清晰放大**石柱開裂低鳴與鹽粉墜落聲**；當 Boss 卡柱進入 3.2 秒硬直窗口時，銅管與主城《雙擺鐘與懸索港》的英雄變奏動機昂揚湧現，引導全團 `Switch` 總攻！
- **勝利結算**：所有戰鬥樂器隨 `sys-polygon-shatter` 多邊形碎裂聲驟停，只餘北壁海閘外平靜退去的潮聲、一聲清越的青銅單鐘與獨奏大提琴溫暖長音。
- **AI / 編曲參考 Prompt**：`Intense physical boss battle inside a flooded coastal stone-and-steel sluice chamber, driving low strings, anvil metal percussion, heavy war drums, roaring tidal surge transitions, dramatic brass swells without cheesy choir or magic sparkles, sudden quiet tension cue before pillar-smash attacks, 126 to 146 BPM, D minor to E minor`

---

## 5. 全服通用 SFX 對接與狀態旗標聲景變化

對接 [`audio/sfx/README.md`](../../audio/sfx/README.md) 與 Web Audio API 空間聲學管線：
- **核心戰鬥與生活音效**：`combat-parry-clang`（彈反左鋸螯）、`combat-switch-dash`（孤柱間滑步接力）、`item-crystal-shatter`（急漲緊急捏碎轉移結晶）、`craft-quench-steam`（克勞斯鹽浴槽淬火白煙嘶鳴）、`sys-polygon-shatter`（Boss 擊破多邊形碎裂）。
- **旗標動態聲景**：
  - `flag_f015_cableway_reinforced: true`：渡口主索去除舊鋼絲尖銳顫音，轉為低沉穩定的滑輪滾動節奏。
  - `flag_f015_resonance_pipes_calibrated: true`：低潮期進入鋼柱潮穴時，海浪拍打三根青銅水位管產生清晰的五度和弦共鳴（`68 Hz / 102 Hz`）。

---

## 6. 原創實作檔案（MIDI ＋ OGG 試聽，CC BY-SA 4.0）

依上述規格完成之四段原創編曲與合成實作，全層貫穿統一的 **「潮鐘動機（Tidal-Bell Motif）」**：主城與 Boss 終局為 `E4 → B4 → A4 → F#4`（E 多利亞），野外與 Boss 前期為 `D4 → A4 → G4 → F4`（D 小調），迷宮為拉長變奏的 `C3 → G3 → F3 → Eb3`（C 小調 5/4 拍）：

| 曲目 | MIDI 樂譜 | OGG 試聽 | 規格與關鍵設計 |
| :--- | :--- | :--- | :--- |
| **《雙擺鐘與懸索港》主城主題** | [`audio/01-brinehold-town.mid`](./audio/01-brinehold-town.mid) | [`audio/01-brinehold-town.ogg`](./audio/01-brinehold-town.ogg) | 98 BPM · 3/4 拍 · E 多利亞 · 24 小節；第 20 小節弦樂讓位給 E2 青銅大鐘與 1.9 秒峽谷回音 |
| **《白殼鹽灘與急漲鐘聲》野外雙態** | [`audio/02-crustflat-tide-field.mid`](./audio/02-crustflat-tide-field.mid) | [`audio/02-crustflat-tide-field.ogg`](./audio/02-crustflat-tide-field.ogg) | 84→116 BPM · 4/4 拍 · D 小調；低潮獨奏中提琴＋68 Hz 鋼柱低鳴 → 船鐘雙響切入急漲緊迫弦樂與 132 Hz 共鳴 |
| **《沉潮海閘與鋼柱低鳴》迷宮氛圍** | [`audio/03-sunken-sluice-labyrinth.mid`](./audio/03-sunken-sluice-labyrinth.mid) | [`audio/03-sunken-sluice-labyrinth.ogg`](./audio/03-sunken-sluice-labyrinth.ogg) | 64 BPM · 5/4 拍 · C 小調 · 12 小節；弓背擊弦＋鏽鏈擬音＋水滴＋68→132 Hz 持續水壓攀升 |
| **《斷潮重螯・克萊斯》Boss 戰組曲** | [`audio/04-crassus-tide-breaker.mid`](./audio/04-crassus-tide-breaker.mid) | [`audio/04-crassus-tide-breaker.ogg`](./audio/04-crassus-tide-breaker.ogg) | 126→134→146 BPM 三階段（D 小調→E 小調）；含湧潮轉場、1.6 秒裂柱靜默前搖、英雄動機銅管與多邊形碎裂勝利尾奏 |

> 說明：所有 MIDI 與 OGG 均為 100% 原創物理建模合成與編曲實作（CC BY-SA 4.0，單檔均小於 2 MB 倉庫體積紅線），無使用任何官方 OST 或第三方商用素材。

