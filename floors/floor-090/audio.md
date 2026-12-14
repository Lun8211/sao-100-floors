---
floor: 90
audio_pack_id: "audio-floor-090"
composer_or_curator: "@tommykm"
license: "CC-BY-SA-4.0"
ai_assisted: true
ai_role: "協助規劃 38 Hz 物理聲景層、樂理編曲規格與零版權風險 WebAudio 合成設計，經層主 @tommykm 審定"
---

# 🎵 第 90 層音樂與聲景規格（Audio & Acoustic Spec）

> ⚠️ 嚴禁使用官方商業原聲帶（OST）或未授權素材。本層所有音樂均以**原創編曲規格、物理聲學參數及 Phase 2 瀏覽器 WebAudio 即時程序化合成腳本**實作，完全遵循 `CC BY-SA 4.0`（規格）與 `MIT`（合成程式碼）。

---

## 0. 全層統一聲學母題：12 秒 × 38 Hz 鐘擺時基

第 90 層所有環境音與配樂皆圍繞同一個物理基頻設計，讓玩家「不用看介面，只靠耳朵就知道自己站在第 90 層」：

- **機械心跳（38 Hz / D#1 低頻共鳴）**：每 `12.0 秒` 隨三座巨型鐘擺過最低點響起一次低沉釋壓「咚——」，於開放式主城為極克制的胸腔微振，於迷宮與 Boss 房則帶有 `3.2 秒` 巨型鋼穹殘響。
- **高空風鈴預警（`A5 / C#6 / E6` 青銅泛音）**：名牌風鈴牆在陣風來襲前 `1.2 秒` 齊聲變密，形成天然的聽覺預警系統。

---

## 1. 主城主題曲：《八十九層燈火之上（Above Eighty-Nine Lanterns）》

- **情緒關鍵詞**：平流層的孤高澄澈、久戰後的靜默溫柔、近鄉情怯的微微酸楚、遠望萬家燈火的守望感
- **BPM / 拍號 / 調性**：`70 BPM` · `6/8 拍`（搖曳感呼應 12 秒巨擺，每 14 拍對應一次慢速大循環） · `F# 小調 → A 大調` 交替
- **主奏樂器**：
  - 獨奏大提琴（帶松香擦弦質感，代表兩年半累積的沉重與溫度）
  - 玻璃豎琴 / 鋼片琴（點狀高音，象徵外環星海與下方萬家燈火）
  - 弱音木管（雙簧管 / 低音長笛）與極輕鋼絲刷敲擊（模擬風鈴細響）
  - 底部極弱 `38 Hz` 機械低音鋪底
- **狀態旗標動態變奏（Adaptive Audio）**：
  - `flag_f090_lantern_rim_preserved` 成立時：夜間尾段加入溫暖的弦樂四重奏與大調延長和弦。
  - `flag_f090_lantern_rim_cannibalized` 成立時：移除玻璃豎琴星點音軌，僅留大提琴與冷冽高空風噪，讓玩家用耳朵切身感受到「萬家燈火熄滅」的代價。
- **結構與循環點（Loop）**：`0:00–2:24` 無縫循環（第 120 秒回到 4 小節獨奏呼吸間隙）。
- **AI / 編曲參考 Prompt**：
  `Melancholic yet luminous orchestral fantasy outpost theme above the clouds, intimate solo cello with rosin texture, crystalline celesta and glass harp evoking distant city lights below, soft oboe counter-melody, subtle 38Hz deep mechanical pendulum pulse every twelve seconds, crisp thin stratospheric wind ambience, 70 BPM, 6/8 time, F# minor lifting gently to A major, cinematic RPG quality, seamless loop`

---

## 2. 野外與迷宮氛圍（Field & Horologium Labyrinth）

### 2.1 鏡面日晷台地 & 外環星海懸廊（野外動態變奏）
- **定日強光期（Noon）**：高頻弦樂泛音（Sul Ponticello 靠琴橋演奏）＋清脆三角鐵與金屬反射音，營造灼目乾燥的物理張力（`88 BPM`，無低音鼓）。
- **星海極光夜（Night）**：旋律幾乎退場，僅留稀薄平流層粉紅噪風聲、偶然響起的冰晶風鈴與每隔 12 秒一次的遠處鐘擺共鳴。

### 2.2 三重鐘擺天文塔（迷宮壓迫感）
- **核心設計**：**節拍即機關**。編曲鎖定 **`100 BPM`（每 20 拍 = 精確 12.0 秒！）**，利用重低音鍛鐵打擊、大型齒輪棘輪聲與低音銅管切分，讓玩家能直接在節拍中數出安全通過擺錘軌道的時間窗。
- **AI / 編曲參考 Prompt**：
  `Tense mechanical cathedral labyrinth ambience, strict clockwork rhythm locked to 100 BPM, heavy iron gear ratchets, echoing steel chain creaks, low contrabass ostinato, cavernous 3.2-second metallic reverb, cold air pressure hiss, no magic synths, realistic acoustic and industrial percussion, loopable`

---

## 3. 守層 Boss 戰配樂：《衡天審判（Fulcrum of the Ninety）》

- **Phase 1（10–7 條血：機械威儀與節拍壓制）**：
  - `120 BPM` · `4/4 拍` · `D# 小調`（精準對應 `38 Hz = D#1` 鐘擺基頻！每 6 小節 = 12.0 秒鐘擺大重音）
  - 配器：銳利雙小提琴快速切分、重型定音鼓、真鋼板敲擊（Anvil Percussion）與低沉長號宣示。
- **Phase 2（6–4 條血：天球傾軸 ±8°）**：
  - 節拍切換為不安定的 **`7/8 拍`**（聽覺上同步製造「重心滑移」的失衡壓迫），加入大編制弦樂滑音與沉重鋼索拉緊金屬刮擦採樣。
- **Phase 3（3–1 條血：解耦過載與最終 Switch）**：
  - 提速至 **`148 BPM` · `4/4 拍`**，重回剛猛對稱節拍並導入無詞混聲壯闊合唱與高亢獨奏小提琴——在每次 Boss 過衝硬直（`1.60 秒`）瞬間，打擊樂短暫抽空半拍，把全部聲場讓給劍技光軌與隊友高喊 `Switch!` 的熱血爆發。
- **AI / 編曲參考 Prompt**：
  `Epic JRPG boss battle orchestral score inside a giant steel clockwork spire, 120 BPM shifting to 148 BPM in final phase, D# minor anchored to heavy anvil strikes and timpani, razor-sharp string ostinato, majestic brass fanfare and dramatic wordless choir, acoustic metallic clangs, heroic yet lethal atmosphere, Final Fantasy XVI and Sword Art Online orchestral intensity, no electronic dubstep`

---

## 4. Phase 2 瀏覽器 WebAudio 程序化聲景規格（零版權風險實機音訊）

供後續 `docs/demos/floor-090/` 實機網頁端無外部音檔即時運算：
1. **鐘擺主脈衝（Pendulum Resonator）**：每 `12.0s` 觸發雙振盪器（`38 Hz` 正弦波 + `76 Hz` 泛音，Attack `0.08s` / Exponential Decay `3.6s`）經低通濾波模擬巨型鋼構傳導。
2. **平流層風床（Stratospheric Wind）**：白噪聲經兩個緩慢 LFO 調變的帶通濾波器（`320 Hz` 桁架呼嘯 + `1180 Hz` 細縫哨音），風速隨玩家座標（主城穹頂內衰減 `-14 dB`、外環全開）動態平滑淡入淡出。
3. **名牌風鈴合成（Bronze Chime Bank）**：以 `A5 (880 Hz)`、`B5 (987.77 Hz)`、`C#6 (1108.73 Hz)`、`E6 (1318.51 Hz)`、`F#6 (1479.98 Hz)` 五聲青銅泛音隨機觸發（採非整數泛音比 `1 : 2.76` 還原真實金屬片敲擊），陣風前 `1.2s` 觸發密度提升 4 倍。
