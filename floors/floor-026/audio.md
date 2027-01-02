---
floor: 26
audio_pack_id: "audio-floor-026"
composer_or_curator: "@justatipfromthedeadsequoiatree"
license: "CC-BY-SA-4.0"
ai_assisted: true
ai_role: "層主定下山頂的風聲、鳥叫、羊叫與時間變慢的感覺，從三段試聽稿選出主旋律，並聽過七首配樂與全部音效後認可；規格、作曲、音效與製作程式由 AI 完成；層主已讀完全部內容的英文版；中文由 @Lun8211 校對（讀完全文）；2027-01-02 補上的小羊與羊媽媽音效說明，中文待真人核對"
human_curator: "@justatipfromthedeadsequoiatree"
human_reviewed: true
---

# 🎵 第 26 層音樂與聲景規格（Audio & Music Spec）

> 現況：七首原創配樂見第 5 節，71 個音效見第 6 節，還缺的聲音列在第 8 節。只用原創或 CC0 音源，不用官方原聲帶。

**原則**：這一層最好聽的就是環境聲，音樂要讓路。聲音停下來，多半是有事要發生。例外有三個：隼飛過的時候，鳥也會安靜下來；夜裡羊和鳥都睡了；空響塔的靜層本來就沒有風。

**主旋律**：夜晚的曲子沒有旋律，除此之外，全層的音樂都從同一段旋律變化而來，叫〈從山頂望出去〉（The View）。開頭從音階的第 2 個音跳到第 6 個音，正好對應第 26 層。先往上跳一個開闊的五度，再慢慢落下來，就像坐在山頂往外看，視線一路落回谷底。

## 1. 主城主題曲（Town Theme）：領頭羊鎮〈從山頂望出去〉

- **情緒**：木屋、熱麵包、不趕時間
- **BPM／拍號／調性**：84 BPM（一拍是附點四分音符）· 6/8 · G 大調
- **主奏**：低音哨笛、尼龍弦吉他，底下墊著柔和的手風琴與框鼓
- **段落**：哨笛先吹主旋律。中段換吉他，把同一段旋律上下顛倒過來，像從樹根往上看，再還給哨笛。接著哨笛和吉他一問一答，像隔著山丘，最後兩支哨笛合奏
- **鼓**：輕輕兩下，再重重一下，就是山羊先試地面、才踩實的步子
- **循環**：1 分 43 秒，無縫循環
- **編曲參考 Prompt**：`Warm village theme, nylon guitar and low whistle, soft accordion, light frame drum, unhurried, cool sunny air, loopable, 84 BPM, 6/8, G major`

## 2. 野外與迷宮氛圍（Field & Labyrinth）

### 山頂的大樹

- 不放旋律，只有風聲、葉聲、鳥叫、羊叫和遠處的鈴聲。
- 坐滿 45 秒後，偶爾會有一個很輕的吉他單音，間隔 40–60 秒，不成曲調。
- 一站起來，單音就停。

### 草丘

| 時段 | 曲名 | 音樂 |
|:---|:---|:---|
| 清晨 | 〈霧還沒散〉 | 豎琴泛音，稀稀疏疏的。主旋律拆成零散的幾個音，像霧裡的輪廓 |
| 午後 | 〈長長的午後〉 | 主城主題的吉他聲部，音符減半，偶爾輕輕帶出主旋律 |
| 日落 | 〈回村的路〉 | 低音哨笛獨奏主旋律，速度放慢一半（42 BPM） |
| 夜晚 | 〈一盞燈〉 | 沒有旋律，只有低音弦樂的長音和草浪聲 |

### 塌陷示警

音樂先讓開，環境聲才聽得清楚。配樂只跟著鳥和羊走，不會提前洩漏答案。隼飛過的時候，旋律一樣會淡出。夜裡或附近沒有羊群的時候，音樂要到第 4 步才停。

| 步驟 | 塌陷前 | 音樂 | 環境聲 |
|:---:|---:|:---|:---|
| 1 | 20 秒 | 旋律淡出 | 小鳥飛起來，鳥叫聲停了 |
| 2 | 12 秒 | 伴奏淡出 | 羊鈴和羊叫一起停了，只剩風聲 |
| 3 | 6 秒 | 無 | 蹄聲 |
| 4 | 3 秒 | 無 | 草根斷裂聲 |
| 塌陷 | 0 秒 | 無 | 草皮塌下去，大約 1 秒後，土石砸在底下的鋼板上 |

每一步都有對應的畫面，見 [`README.md`](./README.md) 第 2 節。關掉聲音也能玩。

### 空響塔

- 沒有旋律。背景是木頭受力的吱嘎聲，和鋼樑熱脹冷縮的悶響。
- 敲地聲是主角。實的樓板聲音又短又悶又低，空的樓板會響，尾音約 0.8 秒，板上的灰塵也跟著跳起來。
- 「靜層」連底噪都拿掉，只剩玩家自己的腳步聲和敲地聲。

## 3. 守層 Boss 戰配樂（Boss Battle）：蒼角

| 階段 | 速度與調性 | 編制與作用 |
|:---|:---|:---|
| Phase 1 看牠的腳 | 108 BPM · E 小調 | 框鼓和大提琴。每四小節的最後一小節，第一拍過後就全部安靜，好讓人聽見點地的三聲 |
| Phase 2 跟著牠跑 | 120 BPM · E 小調 | 加入低音鼓，每拍敲一下。繞場的時候，一拍就是蒼角的一步（步幅 2.25 m，合 4.5 m/s），跟著拍子跑就不會落後 |
| Phase 3 風停的時候 | 無固定速度 | 樂器全部退場，只剩一陣一陣的風。風聲一停，就是前搖 |
| 結局 | — | 鐵鈴落地，悶悶一聲。接著是塔外的聲音：`flag_f026_goats_kept` 是一大片鈴聲，`flag_f026_hill_shared` 是稀稀落落幾聲，`flag_f026_goats_moved` 只有風聲 |

- **主旋律的變化**：鎮上的曲子和蒼角的曲子，用的是同一段旋律。換成 E 小調以後，開頭那個開闊的五度，就變成讓人不安的減五度。
- **編曲參考 Prompt（Phase 1–2）**：`Tense pastoral boss battle, frame drum and cello, low taiko joining later, steady hoofbeat pulse, space between hits, no choir, 108 to 120 BPM, E minor`

## 4. 尾聲：日落時的樹下

低音哨笛再慢慢吹一次主旋律，用的是〈回村的路〉，只播一次，不循環。環境聲會跟著選擇變：

| 分支 | 聽見什麼 |
|:---|:---|
| `flag_f026_goats_moved` | 風聲、葉聲和鳥叫，沒有鈴聲 |
| `flag_f026_goats_kept` | 鈴聲照舊，東邊少了一座村的聲音 |
| `flag_f026_hill_shared` | 稀稀落落幾聲鈴響，還有人在修圍欄 |

## 5. 音檔

每首都有 OGG 音檔和 MIDI 樂譜，放在 [`audio/`](./audio/)。

| 曲名 | 用在哪裡 | 長度 | 響度 | 檔案 |
|:---|:---|---:|---:|:---|
| 〈從山頂望出去〉（The View） | 領頭羊鎮 | 1:43 | −18 LUFS | [OGG](./audio/01-the-view-town.ogg)・[MIDI](./audio/01-the-view-town.mid) |
| 〈霧還沒散〉（Before the Mist Lifts） | 草丘，清晨 | 1:05 | −20 LUFS | [OGG](./audio/02-before-the-mist-lifts-morning.ogg)・[MIDI](./audio/02-before-the-mist-lifts-morning.mid) |
| 〈長長的午後〉（Long Afternoon） | 草丘，午後 | 1:09 | −20 LUFS | [OGG](./audio/03-long-afternoon.ogg)・[MIDI](./audio/03-long-afternoon.mid) |
| 〈回村的路〉（The Way Home） | 草丘，日落；尾聲 | 0:51 | −19 LUFS | [OGG](./audio/04-the-way-home-sunset.ogg)・[MIDI](./audio/04-the-way-home-sunset.mid) |
| 〈一盞燈〉（One Lantern） | 草丘，夜晚 | 1:04 | −21 LUFS | [OGG](./audio/05-one-lantern-night.ogg)・[MIDI](./audio/05-one-lantern-night.mid) |
| 〈看牠的腳〉（Watch His Feet） | 蒼角 Phase 1 | 0:53 | −17 LUFS | [OGG](./audio/06-watch-his-feet-boss-1.ogg)・[MIDI](./audio/06-watch-his-feet-boss-1.mid) |
| 〈跟著牠跑〉（Run With Him） | 蒼角 Phase 2 | 1:04 | −16 LUFS | [OGG](./audio/07-run-with-him-boss-2.ogg)・[MIDI](./audio/07-run-with-him-boss-2.mid) |

## 6. 音效

全部放在 [`audio/sounds/`](./audio/sounds/)，副檔名都是 `.ogg`。

| 聲音 | 檔名 | 說明 |
|:---|:---|:---|
| 風 | `hill-wind` | 循環 64 秒，立體聲。戶外都用得到，夜裡就只剩它 |
| 葉聲 | `tree-leaves` | 循環 64 秒，立體聲。只在樹冠底下放。整棵樹的葉子一起動，再一起靜下來 |
| 鳥 | `birds` | 循環 64 秒。羊群旁邊的小鳥、樹上的鳥，還有高處的一隻雲雀 |
| 羊 | `sheep` | 循環 64 秒。坡下的羊你一聲我一聲地應著 |
| 小羊 | `lamb-bleat-1` 到 `lamb-bleat-3`、`lamb-lost-1`、`lamb-lost-2` | 前三個是平常的叫聲。後兩個是走丟時的叫聲，隔著大半座山丘都聽得見，到了樹冠底下就聽不到 |
| 羊媽媽 | `ewe-call-1`、`ewe-call-2` | 聽見小羊叫，就回一聲。小羊還沒回到身邊，隔一會兒會再叫 |
| 羊鈴 | `goat-bells-grazing`、`goat-bells-walking`、`goat-bells-few` | 循環 64、32、64 秒。依序是吃草、清晨出門與日落回村，以及三座村各讓一步以後，稀稀落落的幾聲 |
| 劈柴 | `wood-chopping` | 循環 48 秒。從 1 公里外的鎮上傳來 |
| 關窗 | `shutter-1`、`shutter-2` | 領頭羊鎮的木窗板關起來，再扣上窗栓 |
| 修圍欄 | `fence-mending` | 循環 48 秒。三座村各讓一步以後，有人在東坡敲木樁，越敲聲音越高 |
| 吉他單音 | `guitar-note-1` 到 `guitar-note-5` | 立體聲。坐滿 45 秒後，每隔 40–60 秒放一個 |
| 刺果 | `burr-whine-1` 到 `burr-whine-3` | 前面的地是空的，刺果就停下來低聲嗚嗚叫。第 2 個會先聞兩下地面 |
| 提燈 | `lantern-clink-1` 到 `lantern-clink-3` | 芮恩提燈的把手碰到燈身。每走兩步放一個，看不清的玩家可以循著聲音跟上去 |
| 朽根天牛 | `root-beetle-1` 到 `root-beetle-3` | 連續的喀喀聲。聽到的越多，腳下的地越不能信 |
| 塌陷 | `birds-fly-up`、`flock-running`、`roots-tearing`、`ground-falls` | 依序是示警的第 1、3、4 步，以及塌落 |
| 敲地 | `tap-board-solid`、`tap-board-hollow`、`tap-turf-solid`、`tap-turf-hollow` | 每種各有 `-1` 到 `-3`。前兩種是塔裡的樓板，後兩種是丘陵的草皮。實的又短又悶，空的會響 |
| 空響塔 | `tower-creak-1` 到 `tower-creak-3`、`tower-steel-1`、`tower-steel-2` | 木頭的吱嘎聲，和鋼樑的悶響 |
| 蒼角的前搖 | `boss-hoof-tap`、`boss-snort-short`、`boss-horn-scrape`、`boss-snort-long` | 依序是點地衝撞、後蹄蹬踢、橫角甩擊、躍坑重踏。`boss-hoof-tap` 有 `-1` 到 `-3`，照順序放，間隔 0.4 秒；其他各有 `-1` 和 `-2`，輪流用 |
| 蒼角繞場 | `roof-hum`、`roof-hum-harsh`、`boss-hoof-step-1` 到 `boss-hoof-step-3` | 鋼座的嗡鳴，循環 16 秒。站上去的人超過 12 個，就換成刺耳的那一個。蹄聲每拍放一個，Phase 3 不放，因為那時牠的腳步沒有聲音 |
| 蒼角的風與鐵鈴 | `boss-gust-1` 到 `boss-gust-3`、`iron-bell-falls` | 三陣風各長 7、9、11 秒，說停就停，風一停就是前搖。最後一個是鐵鈴落地 |

- **分開放**：每種聲音各自一個檔案，才能一樣一樣停。示警第 1 步停 `birds`，第 2 步把 `goat-bells-grazing` 和 `sheep` 一起停掉。
- **放在場景裡**：風、葉聲和吉他單音是立體聲，其他都是單聲道，可以用 `PannerNode` 定位。
- **和配樂的關係**：羊鈴的音高取自 G 大調，跟配樂合得起來。鋼座的嗡鳴定在 E，跟 Boss 戰的配樂同一個調。蹄聲照 120 BPM 放，每一步都落在鼓點上。
- **踏地**：前搖用 `roots-tearing` 的最後 1 秒。
- **樹下的音量**：試聽時用的是風 −7 dB、葉聲 −1 dB、鳥 −11 dB、羊 −9 dB、羊鈴 −10 dB、劈柴 0 dB，可以從這裡開始調。

## 7. 製作方式與接入

- **製作**：配樂是用 [`audio/compose_floor026.py`](./audio/compose_floor026.py) 算出來的，音效是用 [`audio/sounds_floor026.py`](./audio/sounds_floor026.py) 算出來的，沒有取樣，也沒有現成素材。執行這兩支程式，就能重做全部 MIDI 與 WAV（需要 numpy）。音樂與音效採 CC BY-SA 4.0，程式採 MIT。
- **格式**：Ogg Opus，48 kHz。七首配樂共 4.4 MB，71 個音效共 4.6 MB。
- **循環**：整個檔案就是一圈，從頭播到尾，再接回開頭。尾音已經疊回開頭，接點是連續的。
- **接上共用播放器**：共用的 [`BgmCrossfader`](../../docs/shared/audio/README.md) 在 Chromium 裡能載入全部七個檔案。實測 `<audio>` 每循環一次會停大約 0.04 秒，如果 Boss 的拍子不能斷，就改用 `AudioBufferSourceNode`，把 `loop` 設成 `true`。

## 8. 待補

- **腳步聲**：3D 版已經有草地、山丘小路、鎮上石路和木門廊的腳步聲，用的是專案共用的音效。空洞帶、大樹的露根和坑底的鋼板，踩起來都不一樣（見 [`environment.yaml`](./environment.yaml)），還要另外做。
- **切換**：3D 版已經會依時段切換曲目，地面塌下去以前，也會照第 2 節的步驟，讓環境聲一樣一樣停。依 Boss 階段切換曲目，要等 Boss 做成 3D 再接。
