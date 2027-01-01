# SAO 100 Floors — アインクラッド全100層オープンソース共創プロジェクト

> **「本当に空へ浮かぶ、鋼鉄の城でなければならない。」**
> 真のフルダイブ五感没入ハードウェアが誕生するその日までに、世界中のプレイヤーと AI の力でアインクラッド全100層のシナリオ、AI NPC、ボス仕様、魔法なし剣技、空間トポロジー、五感環境パラメータ（`environment.yaml`）、オリジナル音楽を構築する非営利オープンソース企画です（The Seed World-Pack #001）。

- 公式観測塔（日本語版）：https://waterdolphinkiller.github.io/sao-100-floors/ja/
- 繁体字中国語版（Primary）：https://waterdolphinkiller.github.io/sao-100-floors/
- 英語版（English）：https://waterdolphinkiller.github.io/sao-100-floors/en/
- 攻略組コントリビューターランキング（検証可能公開台帳）：https://waterdolphinkiller.github.io/sao-100-floors/leaderboard/
- ACL クリーチャーライブラリ：https://waterdolphinkiller.github.io/sao-100-floors/creature-library/
- 技術アーキテクチャ＆イノベーション詳細：https://waterdolphinkiller.github.io/sao-100-floors/tech-architecture.md
- リアルタイム状態 JSON：https://waterdolphinkiller.github.io/sao-100-floors/world-state.json
- Atom / JSON Feed 更新フィード：https://waterdolphinkiller.github.io/sao-100-floors/feed.xml · https://waterdolphinkiller.github.io/sao-100-floors/feed.json
- GitHub リポジトリ：https://github.com/waterdolphinkiller/sao-100-floors
- 基盤エンジン（The Seed）：https://github.com/waterdolphinkiller/the-seed
- デュアルライセンス：創作コンテンツは **CC BY-SA 4.0**、プログラム・スキーマは **MIT License**。

## 現在の開発状況

<!-- SEO_MD_PROGRESS_START -->
- **構築済み階層フォルダ**：75 / 100 層
- **進捗状況**：68 / 100 層点灯済み（未踏の第76〜99層は残り 12 層募集中）
- **ブラウザ即プレイ可能階層**：49 階層（48の WebGL / WebGPU 3D ワールド＋1つのデータ駆動 2D 原型）
- **全層共用アセット**：共用 3D `.glb` モデル 86 種（クロスフロア Meshopt PBR 48種＋第1層 38種）、71モーション Avatar Lab v2.0.0（`library.html` 完備）、Sky Lab v0.3、近景天候モジュール、共用システムメニュー＆タッチ HUD。
<!-- SEO_MD_PROGRESS_END -->

## 主な技術イノベーション

- **ニューロシンボリック＆仕様直読み実行**：`Cardinal / Link Start` エンジンは決定論的に世界状態を計算し、`response_format: json_schema` の動的 `enum` で LLM の発言 NPC やフラグを制約します。第49層は実行時に `boss.md` と `environment.yaml` を直読みし、攻略状態がボス挙動を変化させます。
- **全層共用天文スカイ v0.3（Sky Lab）**：JST 現実塔時計、回転・鏡像変換済み `BSC5` 星表、NASA 日食 35 件、円錐ドーム高 `dome-heights.json`、光過敏配慮の `reduceFlicker` 保護、`near-weather` 降水連動を搭載。
- **マルチエンジン Web3D 構成**：Three.js WebGPU/TSL + Rapier3D（第84層）、ネイティブ WebGL2（第60層）、Cinema Contact AO（第41層）、Hunyuan3D Meshopt PBR＋L2 14/14 統合（第15層）、SoundForge 手続き型音響合成を同一仕様上で実証。
- **AI ネイティブ統合契約**：`systems/integration/`（S01–S21+）、`validate_integration.py --json`、`world-pack.yaml`、`.sao.json` セーブ形式、バージョン管理 ACL 生物カタログを提供。
- **検証可能な公開貢献台帳**：`leaderboard/`（v1.1 共同作品優先スコアリング）で週次スナップショットを orphan ブランチ `ledger-snapshots` に不変保存し、Schema.org `Dataset` を出力。
- **WebMCP 読み取り専用ツール**：`cardinal-webmcp.js` により W3C WebMCP 対応ブラウザエージェントへ階層検索・仕様取得ツールを公開（UI 変更なし）。

## 8大モジュール

1. シナリオ＆クエスト（`templates/quest-template.md`）
2. キャラクター＆AI NPC ペルソナ（`systems/characters/`）
3. フロアボス＆生態系（`systems/bosses/`, `systems/creatures/`）
4. 魔法なし剣技＆生活スキル（`systems/skills/`）
5. 空間スケール＆上下層迷宮塔アライメント座標（`floors/INDEX.md`）
6. 五感物理環境仕様（`environment.yaml`）
7. オリジナル楽曲＆SoundForge 音響（`audio/`）
8. The Seed 基盤＆共用 3D ラボ（`shared/models/`, `shared/avatar/`, `demos/sky-lab/`, `shared/near-weather/`）

## 4段階の設定改定・衝突裁定ルール

- **Tier 1（クリーン修正）**：誤字・整形・翻訳はメンテナー確認後すぐマージ＆原著者へ通知。
- **Tier 2（互換拡張）**：サブクエ・NPC交流は層主へメンション（7日間無応答保護あり）。
- **Tier 3（根幹改変）**：原著者の拒否権を尊重し、別案は酒場の異聞録 `rumors/` へ並行収録。
- **Tier 4（憲章・計画改定）**：`rfcs/` にて72時間の公開議論・合意決定。
