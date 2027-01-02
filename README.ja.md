![SAO 100 Floors — ソードアート・オンライン アインクラッド全100層オープンソース共創プロジェクト](./.github/social-preview.jpg)

# ⚔️ SAO 100 Floors — アインクラッド全100層オープンソース共創プロジェクト

> **「本当に空へ浮かぶ、鋼鉄の城でなければならない。」**
> —— 真のフルダイブ五感没入ハードウェアと物理環境シミュレーターが誕生するその日までに、世界中のプレイヤーと AI の力を結集し、浮遊城《アインクラッド》全 100 層の魂と設計図をすべて創り上げる非営利オープンソース企画です。
>
> 🌱 **Powered by [`The Seed`](https://github.com/waterdolphinkiller/the-seed)** — 本リポジトリは、純粋なオープンソース仮想世界コアエンジン [`waterdolphinkiller/the-seed`](https://github.com/waterdolphinkiller/the-seed)（自律カーネル・クロスワールド移行プロトコル Seed Nexus・Web3D ランタイム）上で稼働する **コミュニティ世界パック #001** です。

[繁體中文](./README.md) | [English](./README.en.md) | **🇯🇵 日本語** | [💬 公式 Discord](https://discord.gg/B5aDevWKFs) | [🏰 100層インタラクティブ観測塔（日本語版）](https://waterdolphinkiller.github.io/sao-100-floors/ja/) | [🎮 第1層《はじまりの街》3D実機デモ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-001/) | [⚔️ イルファング 3Dボス戦](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-001/boss.html) | [🌬️ 第80層 3D実機世界](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-080/)

<p align="left">
  <a href="https://discord.gg/B5aDevWKFs"><img src="https://img.shields.io/badge/Discord-公式コミュニティに参加（日本語チャンネルあり）-5865F2?style=for-the-badge&logo=discord&logoColor=white" alt="Join Official Discord" /></a>
</p>

> 💡 **日本語での参加・Issue 作成・Pull Request 投稿を大歓迎します！**
> ストーリー、ボス設計、NPC、マップ、BGM、3D モデル、コード——どんな得意分野でも OK。日本語単体でも、AI 翻訳併記でもそのまま受け付けています。

---

## 🎮 設定資料だけじゃない！今すぐ遊べる 49 の実機階層（48の3D＋1つの純2D原型）＆開発者ハブ

本企画は **データ駆動型（Data-Driven）ゲーム設計** を採用しており、各層の YAML/JSON データと連動する **49 のブラウザ実機プレイ可能階層**（**48 の 3D WebGL／WebGPU ワールド・ボス戦スライス・マップ閲覧・原型**＋**1 つの純 2D インタラクティブ原型**；第 20・31・34 層は 2D 入口も併設）、**6 つの全層共用開発者ハブ／ラボ**（`docs/shared/` 計 49 項目、`systems/integration/` に 50 システム `S01`–`S52` を登録）、そして **テキスト潜行エンジン** がすでに稼働しています：

| 実機 3D ビルド（48の 3D WebGL／WebGPU ワールド・スライス・原型） | 内容 | 今すぐプレイ / ソース |
| :--- | :--- | :--- |
| **🏰 第1層《はじまりの街》3Dワールド＆ボス戦** | 黒鉄宮ローズウィンドウ、石造街並み刷新＆季節限定クリスマスマーケット、東牧場（住民4名・クエスト3件）、13種のPBR建築・NPC、4× MSAA Contact AO＋HDRI、8万本の翡翠草原、街区モバイル両手操作＆カメラ貫通防止、共用アバター動作庫 v2.0.0（71モーション）＆イルファング戦 | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-001/)** · [ボス戦](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-001/boss.html) · [`docs/demos/floor-001/`](./docs/demos/floor-001/) |
| **🌲 第3層《迷霧の森》3D散策プロトタイプ** | 層主 `@BearTechnician` 制作：記憶する霧、銅鈴と消音鈴、南縁の霧瀑探索 | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-003/)** · [`docs/demos/floor-003/`](./docs/demos/floor-003/) |
| **🍄 第5層《カルルイン無菌圏と菌毯外環》3D原型＋迷宮（v0.6／v0.7）** | 層主 `@Dawnowo1101` 制作：467 m 拡張フィールド、白石無菌圏、北燻蒸門の動的スチーム＆3帯蛍光菌毯に加え、独立迷宮 `labyrinth.html`（7×16 胞子霧迷宮＆菌母ミセリア戦）を収録 | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-005/)** · [迷宮／ボス部屋](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-005/labyrinth.html) · [`docs/demos/floor-005/`](./docs/demos/floor-005/) |
| **🏟️ 第7層《常夏カジノとモンスター闘技場》3D＋ボス戦** | 層主 `@kttcat` 制作：サントリーニ街並み、プレイ可能カジノ（ブラックジャック／ダイス）、図鑑 Gallery、動物、昇降闘技場、3 視点 `draw_calls` 予算と HUD 更新最適化＆ボス戦 | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-007/)** · [図鑑](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-007/gallery/) · [`docs/demos/floor-007/`](./docs/demos/floor-007/) |
| **🌬️ 第8層《風車高台／雲海崖》3D実機ワールド（v0.3）** | 層主 `@tsengpo` 制作：嵐台鎮、千帆風車塔群、雲海崖＆風台管制員シルヴィア。風向・突風・風下エリアが探索ルートを左右 | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-008/)** · [`docs/demos/floor-008/`](./docs/demos/floor-008/) |
| **🎋 第10層《和風竹林と武士之城》3D／2D メインストーリー** | 層主 `@james941022` 制作：《静と鋒》分岐演出、和風竹林＆武士城散策、ロックオン＆パリィ、ミニマップ、セーブ機能、SoundForge 効果音、新キリトモデル＆3D／2D 切替 | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-010/)** · [`docs/demos/floor-010/`](./docs/demos/floor-010/) |
| **🌊 第15層《潮汐塩峡》3D完全ワールド＆ボス戦** | 層主 `@Lun8211` 制作：円盤拡張マップ、農場の家畜・麦畑と進入可能な鉱口／古塚丘、刷新した滝と岩壁カメラ、ネイティブ解像度＆室内雨遮断、46ボーン・キリト＆SAO剣技、5/5 NPC、ボス戦、タブ間セーブ保護、モバイル操作＆中英対応 | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-015/)** · [ボス戦](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-015/boss.html) · [`docs/demos/floor-015/`](./docs/demos/floor-015/) |
| **🌿 第16層《湿木雨林とワニ王》3Dワールド＋旧版** | 層主 `@isc777` 刷新（原案 `@roblox01011`）：深水雨林沼沢、水上主街区・汲脈鎮＆フロアボス「ワニ王キリク」。旧版ワールド `classic.html` と野外エリート戦 `boss.html` も併設 | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-016/)** · [旧版ワールド](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-016/classic.html) · [換殻隠者戦](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-016/boss.html) · [`docs/demos/floor-016/`](./docs/demos/floor-016/) |
| **☀️ 第20層《太陽平原と古石陣》3D実機版＋2D原型** | 層主 `@SYZBZ` 制作：Three.js 3D実機版（`3d.html`）＆ Canvas 2D 原型、リアルタイム日時計影サイクル、子午営／砂光村、日射熱圧＆守晷者スイッチ戦 | **[▶️ 3D 実機版](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-020/3d.html)** · [2D 入口](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-020/) · [`docs/demos/floor-020/`](./docs/demos/floor-020/) |
| **⛵ 第24層《パナレーゼと決闘小島》3D実機ワールド** | 層主 `@YiShan8787` 制作：淡水湖群島と浮橋漁港ストーリー、キリト／アスナ／ユウキ切替、全層マップ／目標ガイド／読込リトライ、スキルブック＆剣技エフェクト、商店／鍛冶／醸造／ミニゲーム、記念撮影、冬の木＆ボス戦（依頼報酬消失対策済） | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-024/)** · [`docs/demos/floor-024/`](./docs/demos/floor-024/) |
| **🩸 第25層《最初の惨劇の層》3D 要塞マップ（v0.1）** | 層主 `@Complexcattt-1105` 制作：8 つの空間ノード飛行ビュー、4 種天候と濡れ反射、アニメ付き NPC ＆ボス予兆プレビュー、戦術 HUD とプロシージャル雨風音 | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-025/)** · [`docs/demos/floor-025/`](./docs/demos/floor-025/) |
| **🌳 第26層《大樹の丘と牧鈴村》3D版（丘と大樹）** | 層主 `@justatipfromthedeadsequoiatree` 制作：2 時間の日夜サイクル、羊 40 頭＆山羊 6 頭の日周移動、木陰での休息演出、東斜面の陥没予兆と脱出、中英切替・点滅軽減対応（街内部・戦闘は未開放） | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-026/)** · [`docs/demos/floor-026/`](./docs/demos/floor-026/) |
| **🐉 第27層《龍眠渓谷とロンバル》M4 真3D版（v39）** | 層主 `@james941022` 制作：Three.js r170 3D 渓谷＆湖畔の街モデル（2D fallback 付）、120/240秒龍眠呼吸フェーズ、振動／熱ゲージ、3分岐＆ボス戦 | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-027/)** · [`docs/demos/floor-027/`](./docs/demos/floor-027/) |
| **🐺 第28層《狼之原》3D 嗅跡・風向プロトタイプ** | 層主 `@clktease` 制作：草地／砂利／渓流による匂い痕跡増減、風向予報、森の小屋と新 NPC、落雷嵐、狼群追跡 AI、日中英切替＆ボス戦（`boss.html`） | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-028/)** · [ボス戦](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-028/boss.html) · [`docs/demos/floor-028/`](./docs/demos/floor-028/) |
| **🧊 第29層《薄氷湖と繋舟鎮》3D実機ワールド（v0.30.0）** | 層主 `@dick12339-arch` 制作：メインからフロアボスまで通しで遊べる 3D 世界。青・白・灰氷の強度と融刻、満閘庁ボス戦＆35 秒鑑賞モード、29 灯の引航灯、八拱橋、依頼・鍛造、46 ボーンキリト＆F030 連携フラグ | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-029/)** · [`docs/demos/floor-029/`](./docs/demos/floor-029/) |
| **☔ 第30層《三十雨鐘トリカンパナ》3D＆ボス戦** | 原案 `@roblox01011`（層主優先予約 `@Weiqueren`）：雨鐘の宿場町3D探索・サウンドスケープ＆ボス戦 | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-030/)** · [ボス庁](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-030/boss.html) · [`docs/demos/floor-030/`](./docs/demos/floor-030/) |
| **🏰 第31層《灰石鎮と双徽要塞》3D実機ワールド＋2Dインタラクティブ地図** | 層主 `@angbp833-dotcom`（原案 `@james941022`）：歩行可能な 3D ワールド（灰石鎮・スラム・湖上の双徽要塞・黒霧深林・ミスリル鉱谷）、13 種の室内シーン＆2 つのプレイ可能クエストに加え、`map.html` 2D 地形図を併設 | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-031/)** · [2D 地形図](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-031/map.html) · [`docs/demos/floor-031/`](./docs/demos/floor-031/) |
| **🌄 第32層《虹瀑群峰と蔵風谷》3D 朝市探索＋モバイル全図** | 層主 `@CyberNovaPixelPulse` 制作：Three.js r187 朝市探索、ハーブ焼き梨クラフト、JST 同期ライティング、階層間 `.sao.json` セーブ互換＆モバイル専用全図入口 `mobile/` | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-032/)** · [モバイル全図](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-032/mobile/) · [`docs/demos/floor-032/`](./docs/demos/floor-032/) |
| **🏹 第34層《競猟之森と獣道哨站》3D 哨站タウン** | 層主 `@jacky013579` 制作：Three.js 3D街区（243棟・第2期5猟区・鍛冶＆共用スカイ／効果音・生態ルート）、2D生態ボード `board.html` 併設 | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-034/)** · [2D ボード](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-034/board.html) · [`docs/demos/floor-034/`](./docs/demos/floor-034/) |
| **🌲 第35層《迷いの森》3D 機構プロトタイプ** | 層主 `@cccc4545`（原案 `@roblox01011`）：1 分ごとに接続が入れ替わる 36 区画の森、酔狂猿人、老ジェフの屋台とクリスマス限定ボス「背教者ニコラス」（PC キーボード・マウス専用・街とセーブは未実装） | **[▶️ 原型を試す](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-035/)** · [`docs/demos/floor-035/`](./docs/demos/floor-035/) |
| **🏛️ 第38層《巨構峡谷／コリキオン主城》3D試走版＋地形図** | 層主 `@hozircon` 制作：石門・下山道・農牧区・平原街区・洞内をシームレスに歩行でき、`m3.html` の全層立体地形白モデルも併設（制作中・NPC／クエスト／戦闘なし） | **[▶️ 主城試走](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-038/)** · [立体地形図](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-038/m3.html) · [`docs/demos/floor-038/`](./docs/demos/floor-038/) |
| **⛓️ 第40層《監獄都市ジェイレウム》3D探索試作（v1.0.4）** | 層主 `@chiaomao666` 制作：3D探索、502m野外ルート、レベリング、自由飛行、迷宮 HP 同期＆ボス部屋直行 | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-040/)** · [`docs/demos/floor-040/`](./docs/demos/floor-040/) |
| **🏖️ 第41層《永夏海岸と白猫の街》3D実機散策** | 層主 `@michaelthwan` 制作：シネマ級コンタクトAO＆全街ベイク間接光、9区画開放、風・水・煙の動的演出、共用モデル図鑑、南岸吊り橋＆**帰港獣・澪ソロ試練** | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-041/)** · [Showcase](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-041/showcase.html) · [`docs/demos/floor-041/`](./docs/demos/floor-041/) |
| **🌸 第43層《星芒花海と孤塔》3Dマップ＆初戦** | 層主 `@waterdolphinkiller` 制作：34 カメラ視点で 5 色花海・刷新された 5 境・塔頂の天坑＆孵化演出を閲覧。街の生活やサブクエスト 8 本に加え、薄紫の花海で線軸木傀と紅綢剪娘にソードスキルで挑める（制作中・フロアボス戦は未開放） | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-043/)** · [`docs/demos/floor-043/`](./docs/demos/floor-043/) |
| **💧 第45層《瑠璃水都と千瀑庭園》3D探索（v0.10.4）** | 層主 `@KuoBoss` 制作：5.6 km 全層探索プロトタイプ、飛行／歩行切替、9本の支路、河床＆滝幕、澄階上城、UI非表示撮影＆パフォーマンス解放 | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-045/)** · [`docs/demos/floor-045/`](./docs/demos/floor-045/) |
| **🐢 第46層《無字殿院・倒影戦》3Dボス戦スライス** | 層主 `@olivervvvv` 制作：Three.js r187 写実 PBR 庭園中庭、臨池双亭（照影亭／待晴亭）の観測ギミック＆3段階ボス「無字碑・贔屓」単独ボス戦スライス | **[▶️ ボス戦へ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-046/)** · [`docs/demos/floor-046/`](./docs/demos/floor-046/) |
| **🌸 第47層《思い出の丘と花の街フロリア》3D原型** | 層主 `@jimmy77733` 制作（原案 `@roblox01011`）：全建築入室＆生活ミニゲーム、《プネウマの花》護衛＆オリジナルボス戦 | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-047/)** · [`docs/demos/floor-047/`](./docs/demos/floor-047/) |
| **🏮 第49層《マイエン丘陵と暗夜交易道》三人称3Dワールド＆ボス戦** | 層主 `@dimon-kee` 制作：LINK START、180分昼夜サイクル、3.0 km 谷底自由歩行、ランタン三態 AI、4 NPC、支線＆4段階ボス戦。**実行時に `floors/floor-049/` の仕様を直接読込**し、データ封印でボス挙動が変化。共用キリト素体・SAO HUD・中英切替・モバイル対応 | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-049/)** · [`docs/demos/floor-049/`](./docs/demos/floor-049/) |
| **⚖️ 第52層《懸穀城と逆秤糧廊》3D実機ワールド（v0.15.0）** | 層主 `@dick12339-arch` 制作：2 エンディングのメインストーリー＆ボス「司秤獣・鉄頷」、米袋の重さで 13 秒突風に抗う天秤ギミック、糧路簿と実景マップ、索道、46 ボーンキリト＆モバイル対応 | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-052/)** · [`docs/demos/floor-052/`](./docs/demos/floor-052/) |
| **🐋 第54層《月桂城の候鯨夜》3D試遊版** | 層主 `@jerry860416-del` 制作：メイン《一歩下がる》＆《候鯨ワルツ》舞踏会（`?scene=ball` 直行可）、ボス「王街槍騎・アスト」、サブクエスト 4 本、花冠作り／料理／アルバム記念撮影、中英・タッチ対応 | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-054/)** · [舞踏会へ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-054/?scene=ball) · [`docs/demos/floor-054/`](./docs/demos/floor-054/) |
| **🛡️ 第55層《グランザム — 鋼鉄の街》3D原型** | 層主 `@jimmy77733` 制作（原案 `@roblox01011`）：血盟騎士団本部、全建築入室、雪山白竜 X'rphan＆迷宮ボス戦 | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-055/)** · [`docs/demos/floor-055/`](./docs/demos/floor-055/) |
| **🪨 第56層《パニ村》3D実機ワールド** | 層主 `@jimmy77733` 制作：岩窟村落と全建築入室、巨樹螺旋桟道、子守唄で眠るジオクローラー、13名のNPC＆迷宮ボス戦 | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-056/)** · [`docs/demos/floor-056/`](./docs/demos/floor-056/) |
| **🌫️ 第58層《瑠璃汐城・霧鎖鏡湖》3D原型** | 層主 `@dominickwan1025` 制作：干潮の鏡湖／満潮濃霧（2.0m）と石橋の横滑り、正午・黄昏・星夜切替、鐘楼排水バルブ、PvP 伏撃＆ボス解放フロー | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-058/)** · [`docs/demos/floor-058/`](./docs/demos/floor-058/) |
| **🌬️ 第59層《ダナクと風の高原》3D実機ワールド＆ボス戦** | 層主 `@andyy0216` 制作：14棟の木骨建築、8基の回転風車、55,000本のGPU草原、4名のボーンNPC、3天候切替＆ボス戦（`boss.html`） | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-059/)** · [ボス戦](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-059/boss.html) · [`docs/demos/floor-059/`](./docs/demos/floor-059/) |
| **🧱 第60層《築夢之城・街を壊す日》3D建築プロトタイプ** | 層主 `@rg147258` 制作：ストーリー＆街づくりモード＋独自 WebGL 2「3D 試走」街区ウォークスルー（Three.js 非依存） | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-060/)** · [`docs/demos/floor-060/`](./docs/demos/floor-060/) |
| **🏯 第61層《湖心城セルムブルグ》3D実機版（制作中）** | 層主 `@yijye` 制作：アニメ・設定資料集を元にセルムブルグ全層とアスナの家を再現。歩行／飛行＆マップに加え、**フロアボス戦を実装**し、転移門広場・大木屋・迷宮島・針葉島・8 小島と高精細ユウキを刷新＆資産外置（引き続き制作中） | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-061/)** · [`docs/demos/floor-061/`](./docs/demos/floor-061/) |
| **🔔 第68層《ドヴァレン》3D 原型（双鐘開橋＋遭遇戦）** | 層主 `@5000user5000` 制作：ステンドグラス広場、地下聖堂＆昇降井碑文、二つの鐘連動の年祭橋に加え、猟犬遭遇戦・拓本クエスト・自動ロックオン（中英対応） | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-068/)** · [`docs/demos/floor-068/`](./docs/demos/floor-068/) |
| **❄️ 第69層《敗兵殿》3D全層試走版（v0.2）** | 層主 `@luckystar7810` 制作：直径 3.2 km の氷原を歩行探索。炉心鎮と炉心石、武器を封じた 4 本の永恆氷柱（刀・槍・剣・斧）、白松林迷宮、氷裂谷と眠り湖（探索のみ・戦闘やクエストは未実装） | **[▶️ 探索する](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-069/)** · [`docs/demos/floor-069/`](./docs/demos/floor-069/) |
| **📚 第73層《回声書塔》3Dプレイアブル原型（v0.1）** | 層主 `@Themaximum929` 制作：WebGL 2 低語書市＆真偽回廊審判庭、プロシージャル音響＆デュアルモード（任意 LLM 接続可）会話推理システム | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-073/)** · [`docs/demos/floor-073/`](./docs/demos/floor-073/) |
| **🗝️ 第74層《カムデット》3D原型＋完全ワールド（v0.2.0）** | 層主 `@waqas86812` 制作の 2 入口：`floor-074/` は補給街と宿屋原型（`v0.2.0-alpha.3`）、`world/` は 2,700 m 三人称 3D 完全ワールド（キリト／アスナ／ユウキ切替・4クエスト・剣技戦闘） | **[▶️ 完全 3D ワールド](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-074/world/)** · [宿屋原型](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-074/) · [`docs/demos/floor-074/`](./docs/demos/floor-074/) |
| **⚡ 第76層《弧光之層 Arcturia》3Dワールド（v3.42）** | 層主 `@STYATSD` 制作（未踏上層初の実機）：90秒弧流光帯、浮島パイプ迷宮、水晶洞、蒸気柱アニメ＆待機モーション NPC 支線、斬撃判定／ソフトロック／回避キャンセル打磨、旗艦・闘技場造形（技名プレート＋半血外観）＆ボス直行ボタン | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-076/)** · [`docs/demos/floor-076/`](./docs/demos/floor-076/) |
| **☁️ 第80層《雲層突破点》3Dシネマ＆生存シミュレーター（v0.14）** | 層主 `@jeffery0103` 制作：写実レンダリング、CC0小道具、余燼亭室内ホール、低体温／強風サバイバル、高空体積雲、モバイル共用タッチ HUD＆LINK START | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-080/)** · [`docs/demos/floor-080/`](./docs/demos/floor-080/) |
| **⭐ 第84層《星穹鋼鉄之城》単体 3D アクション RPG** | 層主 `@Angus20030` 制作（Three.js WebGPU/TSL + Rapier3D）：上層アクション RPG、巨大鏡＆均衡井ギミック、真鍮道標、リアルタイム昼夜天候＆雨音、層主キャラモデル、一命モード、スイッチ＆5段階ボス戦 | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-084/)** · [`docs/demos/floor-084/`](./docs/demos/floor-084/) |
| **💧 第85層《ニドラトと清流石窟》3D全層試遊（v0.3）** | 層主 `@YiShan8787` 制作：主街区ニドラト、5野外区間、清流石窟＆ボス「三頭漩渦」登場演出、キリト／アスナ／ユウキ切替、ローリング／大技カットイン、エリート魔物＆目標ガイド、拡大縮小マップ、読込リトライ、テクスチャVRAM 1/3削減＆軽量モデル対応 | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-085/)** · [`docs/demos/floor-085/`](./docs/demos/floor-085/) |
| **🏛️ 第87層《銀蝕大地と摺鋼聖殿》3Dシーン展示（機構原型）** | 層主 `@momo4091` 制作：銀棲鎮から石橋・銀蝕平原を経て摺鋼聖殿と無垢の庭まで一／三人称で散策。モバイル＆ゲームパッド対応（散策のみ・戦闘なし） | **[▶️ シーン散策](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-087/)** · [`docs/demos/floor-087/`](./docs/demos/floor-087/) |
| **🕰️ 第90層《蒼穹回廊》1:1 3D実機ワールド（v5.8）** | 層主 `@tommykm` 制作（最終10層前哨）：頭上を覆う冷白鋼の巨大時計＆12秒振子、守灯廊の立体山城、星火大酒場、下層89層の灯火を望む白大理石展望回廊、星海の剣塚＆224音源 | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-090/)** · [`docs/demos/floor-090/`](./docs/demos/floor-090/) |
| **🌸 第93層《未暁桜庭と守誓騎士城》3D 4マップ試遊版** | 層主 `@NatsusakaCalice` 制作：Three.js r187 で 4 マップを接続（守誓騎士城・桜並木道・桜花山・眠桜庭ボス戦）、メイン第 1 章（北城門アイリ・誓約・三剣チュートリアル）、桜花弁の双翼ボス、仕様 v1.0、AI 仲間 2 名、中英対応＆PC／モバイル両対応 | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-093/)** · [`docs/demos/floor-093/`](./docs/demos/floor-093/) |
| **🌙 第95層《星海皓月之下》3D原型** | 層主 `@ABSDEATH` 制作：直径 1.30 km の原型。地面は共用の水面、外周は石造りのコロッセオ壁、操作キャラクターはアニメ調のキリト。飛行・三人称・一人称を切り替えられ、共用のログイン、メニュー、クエスト、ショップ、セーブを接続。設計上の砂漠、雪山、森林、都市、モンスター、ボスはまだ配置していない | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-095/)** · [`docs/demos/floor-095/`](./docs/demos/floor-095/) |

<details>
<summary>🧪 純 2D データ駆動インタラクティブ原型を展開（1階層：第11層荷重吊橋）</summary>

| 2D 原型 | 内容 | プレイ / ソース |
| :--- | :--- | :--- |
| **🌉 第11層《鋼鉄橋谷》荷重吊橋デモ** | `@james941022` 制作：リアルタイム荷重傾斜物理（60%/80%/100%で 3°/6°/9° 傾斜）＆単人点検桟橋シミュレーター | **[▶️ 今すぐプレイ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-011/)** · [`docs/demos/floor-011/`](./docs/demos/floor-011/) |

</details>

| 開発者ハブ＆全層共用ラボ（6つ）＋テキスト潜行エンジン | 内容 | アクセス / ソース |
| :--- | :--- | :--- |
| **🛠️ 自分の階層を創る＆共用 3D 資産** | 空き階層の立候補（F76–F99 も開放中）・**クロスフロア PBR 48 種（`88.96 MB`）＋第 1 層本体 22 種（`_lite`／`_phone` 含む 38 `.glb`、計 86 共用 `.glb`）**・光影モジュール | **[⚔️ 階層に立候補](https://github.com/waterdolphinkiller/sao-100-floors/issues/new?template=floor-claim.yml)** · **[💬 Discord](https://discord.gg/B5aDevWKFs)** · **[🎨 共用3D資産](./assets/README.md)** · **[🧊 PBR Web図鑑](https://waterdolphinkiller.github.io/sao-100-floors/shared/models/)** · **[📢 開発者案内 #150](https://github.com/waterdolphinkiller/sao-100-floors/discussions/150)** |
| **🌌 Sky Lab（v0.3）＆ Near-Weather 近景天候デモ** | 共用スカイ `v0.3`（JST 現実時計・四季・日食月食・BSC5 星表・流星群・点滅軽減）＆カメラ近傍の雪・雨・水滴デモ `near-weather` | **[▶️ Sky Lab を開く](https://waterdolphinkiller.github.io/sao-100-floors/demos/sky-lab/)** · **[❄️ 近景天候デモ](https://waterdolphinkiller.github.io/sao-100-floors/shared/near-weather/)** · [`docs/shared/sky/`](./docs/shared/sky/README.md) |
| **🗡️ Kirito Multi-Form 3D Avatar Lab（v2.0.0）＆モーション図鑑** | 階層共通 46 ボーン素体＆**71 モーションライブラリ**、共用武器 8 種、左腕パラディンシールド、結晶、ACAL／Hitstop 検証、標準 **65 ボーン Blender テンプレート＆6 ポーズ**（`#668`）＆検索図鑑（`library.html`） | **[▶️ Avatar Lab を開く](https://waterdolphinkiller.github.io/sao-100-floors/shared/avatar/)** · **[📖 モーション図鑑](https://waterdolphinkiller.github.io/sao-100-floors/shared/avatar/library.html)** · [`docs/shared/avatar/`](./docs/shared/avatar/README.md) |
| **🦎 ACL クリーチャー素材庫＆3D プレビュー試験場** | 全層モンスター・動物・ボスの設計カタログ（`v0.2.0`・**81 件登録**）、モーションプレビュー、階層導入キット＆3D試験場（`preview.html`） | **[▶️ ACL 素材庫を開く](https://waterdolphinkiller.github.io/sao-100-floors/creature-library/)** · **[🧪 3D 試験場](https://waterdolphinkiller.github.io/sao-100-floors/creature-library/preview.html)** · [`docs/creature-library/`](./docs/creature-library/README.md) |
| **📱 共用メニュー UI＆タッチ HUD 試験場** | ネイティブシステムメニュー（6 ナビ＋19 SVG アイコン）、RFC-0004 モバイルタッチ HUD（`aincrad-hud`）＆ 3 行導入 `LINK START` ログイン演出 | **[メニュー試用](https://waterdolphinkiller.github.io/sao-100-floors/shared/aincrad-ui/)** · **[タッチ HUD 試験場](https://waterdolphinkiller.github.io/sao-100-floors/shared/aincrad-hud/)** · **[LINK START デモ](https://waterdolphinkiller.github.io/sao-100-floors/shared/link-start-demo.html)** · [`docs/shared/aincrad-ui/`](./docs/shared/aincrad-ui/README.md) |
| **🏛️ RFC-0011 アインクラッド統合シェル（実験プロトタイプ）** | 統一マウント・単一ログイン・共通メニュー＆階層切替の隔離プロトタイプ（実験用であり各階層の既存 URL はそのまま利用可能） | **[▶️ シェル試作を開く](https://waterdolphinkiller.github.io/sao-100-floors/shared/shell/)** · [`docs/shared/shell/`](./docs/shared/shell/README.md) |
| **⚡ Link Start テキスト潜行エンジン** | 倉庫内 **75 階層の実装データ**の天候・NPC行動・フラグを決定論的に計算し AI が描写する Python ゲーム原型（`The Seed` Python SDK へ継承） | **[📂 エンジン＆起動ガイド](./prototypes/link-start/README.md)** · [`systems/cardinal/`](./systems/cardinal/README.md) |

---

## 🎬 36秒 実機総合トレーラー（F026 → 041 → 043 → 061 → 015 → 090）

<p align="center">
  <a href="https://github.com/waterdolphinkiller/sao-100-floors/raw/main/.github/sao-100-floors-trailer.mp4">
    <img src="./.github/sao-100-floors-trailer.webp" alt="SAO 100 Floors 36s Official 3D Showcase Trailer" width="100%" />
  </a>
</p>

<p align="center">
  ▶️ <a href="https://github.com/waterdolphinkiller/sao-100-floors/raw/main/.github/sao-100-floors-trailer.mp4"><b>720p 音声付き完全版 36秒 MP4 を視聴／ダウンロード（sao-100-floors-trailer.mp4）</b><br/>
  <sub>Music: "Strength of the Titans" — Kevin MacLeod (<a href="https://incompetech.com/">incompetech.com</a>) · CC BY 4.0</sub></a>
</p>

---

## 🏰 プロジェクトの理念（Why This Exists）

従来のキーボードや一般的な VR の枠内だけで終わる MMO では、茅場晶彦が空を見上げて追い求めた意味が失われてしまいます。**本物の五感と物理環境シミュレーションがあってこそ、浮遊城アインクラッドです。**

完全なフルダイブ脳機インターフェース（BMI）の実現はまだ先ですが、2026 年の今、AI（LLM・3D 生成・音楽生成・構造化データベース）と Web 3D 技術は驚異的な進化を遂げました。だからこそ、**ハードウェア以外の「世界の魂と仕様」は、今すぐ世界中のファンとエンジニアの手で創り上げることができます**：

| モジュール | 今すぐ共創するコンテンツ | ディレクトリ |
| :--- | :--- | :--- |
| 📜 **シナリオ＆世界観** | メイン攻略戦、サブクエスト、ギルド史、日常イベント、クロスフロア伏線 | [`floors/`](./floors/) / [`lore/`](./lore/) |
| 🧑‍🎨 **キャラクター＆AI NPC** | 攻略組、生産職、情報屋、オリジナル常駐 NPC の構造化ペルソナカード | [`systems/characters/`](./systems/characters/) |
| 👹 **フロアボス＆生態系** | 第 1〜100 層ボスの行動パターン、フェーズ移行、弱点、LA（ラストアタック）報酬 | [`systems/bosses/`](./systems/bosses/) |
| ⚔️ **魔法なし剣技システム** | 原作準拠の「魔法が存在しない世界」におけるソードスキル、硬直、パリィ、スイッチ、生活スキル | [`systems/skills/`](./systems/skills/) |
| 🗺️ **空間スケール＆建築** | 階層ごとの実測直径（第1層 10 km → 第100層 1 km）、主街区、迷宮区トポロジー | [`floors/`](./floors/) |
| 🌦️ **五感環境パラメータ** | **未来のフルダイブ向け核心仕様！** 風速・気温・湿度・香り・床材触感・音響（`environment.yaml`） | [`floors/`](./floors/) |
| 🎵 **オリジナル楽曲＆3D資産** | CC0 PBR テクスチャ・HDRI・Meshopt 圧縮 `.glb`・オリジナル MIDI/OGG 楽曲 | [`assets/`](./assets/) / [`audio/`](./audio/) |

**断片的な二次創作小説を集めるのではなく、「人間が読めて、AI が解析でき、将来のゲームエンジンがそのまま読み込めるオープンソース百層ワールド・データベース」を目指しています。**

---

## 🎮 おすすめライブデモ・ピックアップ（全 49 階層の詳細は上表を参照）

1. **🏰 [100層インタラクティブ観測塔（公式サイト）](https://waterdolphinkiller.github.io/sao-100-floors/)**：リアルタイムで点灯する 100 層マップ、昼夜スカイ切替、建造者ステータスカード一覧。
2. **✨ [第1層《はじまりの街》＆翡翠草原 3D 実機ワールド](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-001/)**：原作第 1 話の純白空間《リンク・スタート》五感キャリブレーション、転移門広場、黒鉄宮と《生命の碑》、Poly Haven CC0 フォトグラメトリ PBR＋HDRI、8 万本の風揺れ草原、さらに右上の天色メニューから **「第1話・紅蓮警告（茅場晶彦降臨）」** も再現！
3. **⚔️ [第1層ボス《コボルドロード・イルファング》3D 戦闘デモ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-001/boss.html)**：魔法なし純粋冷兵器アクション、ソードスキル光軌、55ms ヒットストップ＆ジャストパリィ、`Q` キーでの相棒《スイッチ！》、HP 25% 以下の第 2 段階《野太刀》抜刀をブラウザ上で実機体験。
4. **🌬️ [第80層《雲層突破点》3D シネマ＆生存デモ](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-080/)**（コミュニティ制作 `@jeffery0103`）：高空強風と寒害ギミック、体積雲・映画的ライティングと共用 LINK START 演出の実証。

---

## 🔥 日本のクリエイター・エンジニアにとっての最大の魅力

- **🌌 第 76 層〜第 99 層は「未踏の空白領域」**：原作本編は第 75 層で幕を閉じたため、**第 76〜99 層は世界中のファンが想像力で紡げる伝説のフロンティア**です。
- **🧱 100 層の統一感を守る「設計聖書」完備**：
  - [`lore/STRATA_BIBLE.md`](./lore/STRATA_BIBLE.md)（全 10 幕の垂直気候・建築・鋼鉄露出度ガイド）
  - [`systems/CORE_MECHANICS_SPEC.md`](./systems/CORE_MECHANICS_SPEC.md)（HP・EXP 曲線、剣技フレーム、鉱石経済）
  - [`ART_DIRECTION_BIBLE.md`](./ART_DIRECTION_BIBLE.md)（日系セミリアル 3D 美術統一ガイド）
  - [`assets/models/manifest.yaml`](./assets/models/manifest.yaml)（全層で即再利用できる共用 `.glb` 86 ファイル〔クロスフロア PBR 48 種＋第1層本体 22 種・計 38 ファイル〕＋CC0 PBR／HDRI カタログ）
- **⚖️ 透明なオープンガバナンス**：
  - **同時認領上限＆公平リレー 3:1 ルール**（[`CONTRIBUTING.md`](./CONTRIBUTING.md)）：特定の一人が全層を独占せず、新規参加者にも常に魅力的な階層が残る仕組み。
  - **原層主の深化アップデート優先**：自分が担当する層の双語化・楽曲・3D デモ化は枠を消費せず優先マージ。
  - **第 100 層《紅玉宮》は全コミュニティ共創マイルストーン**として開放。

---

## 🏅 貢献者への名誉とリワード（黒鉄宮・生命の碑＆SAO ステータスカード）

PR がマージされると、アインクラッド独自のシステム報酬が自動付与されます（詳細：[`docs/REWARDS.md`](./docs/REWARDS.md)）：

- 🗿 **《黒鉄宮・生命の碑》への永久銘刻**：最初の PR マージで [`MONUMENT_OF_BUILDERS.md`](./MONUMENT_OF_BUILDERS.md) および第 1 層 3D 黒鉄宮内の碑文にあなたの ID が刻まれます。
- 🏰 **フロアキーパー（層主）権＆常駐 NPC 化**：階層を創り上げた層主は、自分のオリジナルキャラをその層の主街区に常駐 NPC として配置可能！
- 🏆 **ラストアタック（LA）ボーナス**：ある階層を `🟢 完成` へ導いた決定打 PR には、全層唯一の LA 称号を授与。
- 🪪 **専用 SAO プレイヤーステータスカード（SVG）**：GitHub プロフィール README にそのまま貼れる NerveGear 風ステータスカードを自動生成！

<p align="center">
  <a href="./docs/REWARDS.md">
    <img src="./docs/cards/waterdolphinkiller.svg" alt="SAO 100 Floors Player Card Example" width="520" />
  </a>
</p>

### 🛡️ カーディナル評議会・コアメンテナー＆領域代表（Cardinal Council）

> [`MAINTAINERS.md`](./MAINTAINERS.md)・[`rfcs/`](./rfcs/)・`floors/` 先駆署名・[`tools/ledger/`](./tools/ledger/) 貢献台帳から自動同期（クリックで [`MONUMENT_OF_BUILDERS.md`](./MONUMENT_OF_BUILDERS.md) へ）。

<p align="center">
  <a href="./MONUMENT_OF_BUILDERS.md">
    <img src="https://waterdolphinkiller.github.io/sao-100-floors/cards/core-council.svg" alt="SAO 100 Floors Cardinal Council" width="900" />
  </a>
</p>

---

## 🚀 5分で参加する方法（日本語 PR・AI 協業 OK！）

1. [`floors/INDEX.md`](./floors/INDEX.md) または [100層インタラクティブ観測塔](https://waterdolphinkiller.github.io/sao-100-floors/) で `⬜ 待認領`（未着手の層）を探すか、既存層へのクエスト／NPC／楽曲／3D 追加を選ぶ。
2. GitHub Issues から **「🏰 認領樓層（Claim a Floor）」** を作成（日本語で書いてまったく問題ありません！）。
3. リポジトリを Fork & Clone し、[`templates/`](./templates/) と [`floors/floor-001/`](./floors/floor-001/) を参考に執筆・制作。
4. 自動バリデーションを実行して Pull Request を送信！

```bash
git clone https://github.com/waterdolphinkiller/sao-100-floors.git
cd sao-100-floors

# ローカルプレビュー（任意、Docker が必要）：http://127.0.0.1:8000/ を開く。Ctrl+C で終了
docker compose up
# 開発時はこちらを使用：保存するとブラウザが自動更新
docker compose up dev

# ローカル形式チェック
python scripts/validate_floors.py
```

---

## ⚖️ 非営利二次創作に関する免責声明（Disclaimer）

本プロジェクトは、**完全非公式・完全非営利のオープンソース二次創作共創企画**です。商業利用・課金・ペイウォール等は一切行いません。

- 『ソードアート・オンライン（Sword Art Online / SAO）』原作および関連商標・公式設定の著作権は、すべて原作者 **川原礫氏**、**株式会社KADOKAWA（アスキー・メディアワークス）**、および **SAO Project** に帰属します。
- 公式ゲームの抽出データ（リッピング資産）、アニメ本編のスクリーンショット・映像、商業サウンドトラック、権利未許諾の有料素材のアップロードを厳禁とします。
- 本リポジトリのすべてのオリジナル設定・スクリプト・3D モデル・楽曲は、ファン同士の創作交流およびオープンソース技術研究のみを目的としています。

---

## 📜 デュアルライセンス（Dual License）

コミュニティの創作物がクローズドな商用サービスに無断利用されるのを防ぎつつ、技術ツールは自由に活用できるよう、デュアルライセンスを採用しています：

- **世界観・シナリオ・キャラ・ボス・環境仕様・アート・音楽**：[**CC BY-SA 4.0**](./LICENSE-CONTENT)（表示 - 継承 4.0 国際）
- **ソースコード・スキーマ・検証スクリプト・3D ローダー**：[**MIT License**](./LICENSE-CODE)

詳細は [`LICENSE`](./LICENSE) をご確認ください。
