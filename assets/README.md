# 🎨 全服共用視覺、地圖與 3D 資產規範（Visual & 3D Assets）

> 本目錄管理跨樓層共用的**3D 角色／武器 `.glb`、CC0 攝影掃描 PBR 貼圖庫、天空 HDRI、共用引擎模組與資產索引**（單層專屬小圖可放在 `floors/floor-XXX/assets/`）。
>
> 📜 機器可讀完整索引請見：**[`assets/models/manifest.yaml`](./models/manifest.yaml)**

---

## 🚀 現有全服共用公開 3D 資產（第 2～100 層 Demo 可直接引用！）

所有位於 `docs/demos/floor-XXX/` 的樓層實機展示，**不需要重複上傳二進位檔**，直接透過相對路徑 `../floor-001/...` 即可零門檻共用以下已優化完成的公開資源：

### 1. 角色、怪物與冷兵器（8 個原生 360° PBR `.glb`，經 Meshopt + WebP 壓縮共 `10.75 MB`）
- **授權**：`CC BY-SA 4.0`（本計畫非營利原創同人 3D 資產，支援自動綁骨與實時動畫）
- **目錄**：[`docs/demos/floor-001/models/`](../docs/demos/floor-001/models/manifest.json)

| 資產檔名 | 角色／武器 | 壓縮後大小 | 建議身高／長度 | 說明 |
| :--- | :--- | :---: | :---: | :--- |
| `player_swordsman.glb` | 桐人（玩家主角） | 1.41 MB | `1.74 m` | 360° PBR 黑衣劍士，支援 GPU 9 骨骼自動綁骨 |
| `ally_rapier_fencer.glb` | 亞絲娜（細劍攻略夥伴） | 1.85 MB | `1.64 m` | 360° PBR 細劍士，支援 Switch 隊友與 NPC 動作 |
| `boss_illfang.glb` | 狗頭人領主・伊爾方 | 2.79 MB | `4.55 m` | 第 1 層 Boss（含 `emissiveMap` 發光雙眼） |
| `minion_kobold_sentinel.glb` | 廢墟狗頭人哨兵 | 2.34 MB | `2.65 m` | 迷宮雜兵／前線小怪參考模型 |
| `weapon_straight_sword.glb` | 新手單手直劍 | 446 KB | `1.18 m` | 玩家單手直劍（可配劍鞘背掛或手握） |
| `weapon_rapier.glb` | 精鋼細劍 | 476 KB | `1.25 m` | 細劍士主武器 |
| `weapon_bone_axe.glb` | 伊爾方巨型骨斧 | 1.09 MB | `3.85 m` | Boss 一階段重型斧兵器 |
| `weapon_nodachi.glb` | 伊爾方雙手野太刀 | 373 KB | `4.15 m` | Boss 二階段（第 10 層和風樓層亦可參考） |

### 2. 真實攝影掃描 PBR 材質套件（6 套 18 張 1K WebP）＋ 1K 晴空 HDRI
- **來源與授權**：**Poly Haven (`CC0 1.0 Public Domain`)** — 完整出處見 [`docs/demos/floor-001/textures/pbr/CREDITS_CC0.json`](../docs/demos/floor-001/textures/pbr/CREDITS_CC0.json)
- **目錄**：`docs/demos/floor-001/textures/pbr/`（在你的 `docs/demos/floor-XXX/` 用 `../floor-001/textures/pbr/` 引用）
  - `cobble_{diff,nor,rough}.webp`（歐洲石板廣場 `cobblestone_floor_02`）
  - `castle_stone_{diff,nor,rough}.webp`（中世紀城堡磚石 `castle_brick_01`）
  - `plaster_{diff,nor,rough}.webp`（中世紀石灰泥牆 `beige_wall_001`）
  - `roof_{diff,nor,rough}.webp`（紅陶／石板瓦片 `clay_roof_tiles`）
  - `dark_iron_{diff,nor,rough}.webp`（黑鐵宮鍛造鋼板 `metal_plate`）
  - `oak_wood_{diff,nor,rough}.webp`（深色橡木原木 `dark_wood`）
  - `aincrad_sky_1k.hdr`（歐洲晴空 360° 環境光 HDRI `kloofendal_48d_partly_cloudy_puresky`）

### 3. 共用引擎與 SAO 特效模組（`MIT` 授權，直接 `import` 即可用！）
- **`../../shared/link-start-login.js`（⭐ 推薦全樓層沿用！）**：**零依賴即插即用「LINK START 帳號登入過場」**——把第 1 層的純白光學五感校準、半透明 NerveGear 帳號登入玻璃窗（支援自動登入或讓玩家自訂帳號 ID 並跨層記憶）、彩虹光環潛行與自訂樓層名稱揭示抽成獨立模組，不佔 WebGL 上下文，3 行程式碼即可套用到第 2～100 層！👉 [線上試看示範頁](https://waterdolphinkiller.github.io/sao-100-floors/shared/link-start-demo.html)
- `../floor-001/glb-rig-loader.js`：內建 `MeshoptDecoder` 與 **GPU 11 骨骼程序化自動綁骨（含真實膝蓋彎曲與腳步鎖地步態）**，把靜態 A-Pose `.glb` 直接轉成會跑步、揮劍、呼吸的 `THREE.SkinnedMesh`。
- `../floor-001/aincrad-lighting.js`：單通道 WebGL2 4× MSAA **深度接觸陰影（Contact AO）＋四分之一解析度線性 Bloom ＋ 四段晝夜調色**電影後製管線。
- `../../sao-vfx.js`：全站統一的 **SAO 多邊形碎裂點擊特效＋雙層菱形 Color Cursor 游標＋橫向光束系統公告**。

```js
// 在任何 docs/demos/floor-XXX/index.html 中，3 行即可沿用全站統一的 LINK START 帳號登入過場：
import { launchLinkStartLogin } from '../../shared/link-start-login.js';

launchLinkStartLogin({
  floorNumber: 41,
  floorTitle: '永夏海岸與白貓小鎮',
  floorSubtitle: 'FLOOR 041 // EVERSUMMER COAST',
  allowCustomId: true, // false = 自動登入；true = 讓玩家輸入自訂 ID
  onComplete: ({ playerId }) => startMyFloor(playerId)
});
```

---

## 📂 子目錄規劃

- `models/`：全服共用 3D 模型、材質與引擎模組登記總表（[`manifest.yaml`](./models/manifest.yaml)）
- `concept/`：艾恩葛朗特外觀、鋼鐵桁架標準構件、結晶與武器概念設定圖
- `maps/`：全塔垂直剖面圖、跨層交通與商路總圖
- `ui/`：NerveGear 風格開源向量圖示（SVG）、血條與選單元件

---

## ⚠️ 倉庫輕量化硬紅線（極重要！）

為了確保全球玩家 `git clone` 永遠在幾秒內完成、不把倉庫撐爆成幾十 GB：

1. **向量優先**：UI 圖示、地圖拓撲、紋章一律優先提交 **SVG**。
2. **圖片壓縮上限**：直接提交至 Git 的概念圖／PBR 貼圖請轉為 **WebP 或 JPG**，單檔盡量控制在 **500 KB 以內**（1K PBR 法線圖上限 800 KB）。
3. **3D 模型壓縮門檻**：
   - 進 Git 的實機 `.glb` **必須經過 `gltf-transform`（1K WebP 貼圖 ＋ `EXT_meshopt_compression`）壓縮**，單一模型建議 ≤ **3 MB**；
   - 未壓縮的原始高模（20 MB+ `.glb` / `.blend` / `.usd` / 4K PBR）**禁止直接 commit 進 Git 主分支**，請託管於 **GitHub Releases 或 HuggingFace Datasets**（標明 CC BY-SA 4.0）並在 [`assets/models/manifest.yaml`](./models/manifest.yaml) 登記。
4. **版權乾淨**：嚴禁上傳官方動畫截圖、官方遊戲 3D 解包模型或未授權商用貼圖；第三方 CC0 資源（如 Poly Haven）請一併附上 `CREDITS_CC0.json`。
