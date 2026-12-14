---
floor: 80
strata_act: 8
doc_type: "art-direction-and-prompts"
art_bible_ref: "ART_DIRECTION_BIBLE.md"
magic_allowed: false
ai_assisted: true
human_curator: "@jeffery0103"
---

# 🎨 第 80 層美術風格、PBR 材質與 AI 概念／3D 提示詞包（Floor 80 Art Direction）

> 嚴格遵循全塔唯一視覺聖經 [`ART_DIRECTION_BIBLE.md`](../../ART_DIRECTION_BIBLE.md)（環境 100% 物理寫實 PBR × 角色 7.2–7.5 頭身日系半寫實電影級 3D）與第 VIII 幕「雲海穿破與鋼鐵覺醒」美學基準（鋼鐵可見度 80%、日間 6800K 平流層冷光、無魔法、無賽博霓虹、無現代熱兵器）。

---

## 1. 📐 空間尺規與 3D 骨架合規核對（1 Unit = 1 Meter）

| 項目 | 全塔聖經下限／標準 | 第 80 層實際規格（對齊 `map.yaml` / `boss.md`） | 狀態 |
| :--- | :--- | :--- | :---: |
| **迷宮走廊與通道寬度** | ≥ 3.6 m | 外殼棧道 15 m、螺旋坡道 6 m、星穹懸橋 6 m、主要通道 8 m | ✅ |
| **Boss Phase 1 外甲板** | 直徑 ≥ 40 m | 破雲外甲板直徑 **96 m**（露天無頂，外傾 5 m 維修鋼網，北側開缺口以 4 m 鋼橋接 `(0, 740)` 樓梯井） | ✅ |
| **Boss Phase 2–3 風道中樞** | 直徑 ≥ 40 m、挑高 ≥ 18 m | 圓筒中樞直徑 **84 m**、淨高 **26 m**（`floor_z: 36`～`top_z: 62`，Phase 3 天窗 Ø56 m） | ✅ |
| **常駐角色（玩家）比例與面數** | 7.2–7.5 頭身、15k–30k tris | 萊因哈特 1.78 m、卡蓮 1.63 m、修 1.74 m（Mixamo 標準骨架＋`socket_weapon_r`／`socket_cape_root`） | ✅ |

---

## 2. 🧱 第 80 層寫實 PBR 材質調色盤（Metallic-Roughness 標準）

> **非金屬 Albedo 與金屬 F0 區分原則**：`ART_DIRECTION_BIBLE.md` 的電影安全區間（`#14161A`～`#EBE7DF`）主要用於約束非金屬（Dielectric）漫反射不死黑、不過曝；而在 Metallic-Roughness 工作流程中，**裸金屬（`Metallic ≥ 0.8`）的 BaseColor 代表金屬實測反射率 F0**（鋼鐵 sRGB 約 `#B0B6BC`～`#C4C8CC`、黃銅約 `#CEAE6E`～`#D8B87A`），暗沉與舊化改由 **Roughness、AO 與污垢遮罩**表現；若表面為**高溫氧化黑皮或厚重塗裝鑄鐵**，則屬非金屬氧化層，應將 `Metallic` 降至 `0.0–0.25` 並維持深色 Albedo。

| 材質名稱 | 表面類型 | 用途區域 | BaseColor (sRGB) | Metallic | Roughness | 表面細節與 ORM 備註 |
| :--- | :---: | :--- | :---: | :---: | :---: | :--- |
| **裸露鉚接星鐵鋼板** | 裸金屬 | 主圓盤底板、第 81 層斜交桁架、外殼棧道 | `#B4BAC2` | 0.88 | 0.45–0.65 | 採實測冷鋼 F0；暗沉感與焊道氧化由高 Roughness、AO 及局部污垢遮罩（局部降 Metallic 至 0.2）呈現 |
| **防滑格柵鋼面** | 裸金屬 | 星穹觀測懸橋、螺旋坡道 | `#BCC2C8` | 0.90 | 0.38–0.52 | 採實測拉絲鋼 F0；菱形防滑沖孔法線、足跡中央較光亮、外側凝結微霜 |
| **氧化黃銅齒輪件** | 裸金屬 | 齒輪風道風閘、阿爾泰爾飛輪、名板與氣壓錶 | `#D1B170` | 0.90 | 0.32–0.52 | 採實測黃銅 F0；齒牙嚙合處磨出暖金高光、齒根深褐機油污垢以遮罩局部降 Metallic 至 0.1 |
| **霜鋼薄冰層** | 非金屬 | 霜鋼蓄水堰三階冰面（μ = 0.12） | `#B9D5E6` | 0.00 | 0.10–0.18 | 純介電質冰面；半透明折射冰紋、底層隱約透出冷灰鋼槽與冰爪刮痕 |
| **厚重石砌基座** | 非金屬 | 赫利奧斯破雲站下半牆體 | `#73777C` | 0.00 | 0.82 | 粗鑿玄武灰石塊、風蝕細裂紋與冰晶鹽漬 |
| **防風重帆布與羊絨** | 非金屬 | 《平流層織紋》披風、修的配重斗篷 | `#343A42` | 0.00 | 0.88 | 密織斜紋布料微法線、下擺鉛條壓痕、縫線磨白 |
| **鑄鐵炭油暖爐爐體** | 氧化黑皮 | 餘燼亭主爐與東側 3 座外殼暖爐 | `#26282C`（爐體） / `#E67E35`（炭火 Emissive） | 0.18（爐體） | 0.72 | 爐體覆蓋高溫氧化黑皮與松木炭灰（低 Metallic）；2600K 橘紅暖光與 6800K 平流層冷光形成冷暖對比 |

---

## 3. 🖼️ 核心場景概念圖 Prompt（2D Keyframe / World Model）

### 場景一：《雲上第一眼》星穹觀測懸橋（Starvault Catwalk）
```text
Wide cinematic establishing shot from a 180-meter unroofed riveted steel-grating cantilever bridge jutting out past the southern rim of a massive floating iron castle, endless moonlit silver-white sea of clouds churning far below, unobstructed deep indigo stratospheric night sky filled with crisp stars overhead, gigantic exposed diagonal steel trusses and riveted underbelly of the upper floor visible receding behind the rim, a weathered bronze roster plate mounted at the far railing tip, frost riming the steel handrails, biting high-altitude clarity, cold 6800K starlight contrasting with distant warm amber lantern glow from the fortified outpost behind, no magic glow, no sci-fi neon, stylized photorealistic Japanese RPG 3D game asset, Final Fantasy VII Remake and Sword Art Online Progressive film material quality, physically based realistic weathered metal, carved limestone, worn leather and organic textures, crisp silhouette, clean topology, muted cinematic natural palette, no cartoon cel-shading, no low-poly, no neon cyberpunk glow
```

### 場景二：赫利奧斯破雲站・餘燼亭暖爐補給站（Ember Pavilion）
```text
Atmospheric interior-to-exterior transition shot of a rugged high-altitude frontier outpost sheltered under riveted steel dome ribs and thick grey limestone walls, centerpiece 4-meter cast-iron dual-layer pine-charcoal stove radiating warm 2600K amber firelight, steam rising from copper soup kettles, stacked timber crates and insulated windproof cloaks along the counter, frost crusted around the heavy steel windlock door opening out to freezing stratospheric blue daylight and churning cloud deck outside, no modern electronics, no magic crystals floating, stylized photorealistic Japanese RPG 3D game asset, Final Fantasy VII Remake and Sword Art Online Progressive film material quality, physically based realistic weathered metal, carved limestone, worn leather and organic textures, crisp silhouette, clean topology, muted cinematic natural palette, no cartoon cel-shading, no low-poly, no neon cyberpunk glow
```

### 場景三：東側外殼桁架棧道與點亮的三座暖爐（Outer Truss Walkway）
```text
Dramatic low-angle architectural shot along a curved 15-meter-wide elevated steel girder catwalk clinging to the outer structural ribs of a colossal floating fortress at 1035m radius, three wind-shielded steel refuge cabins spaced along the curving outer hull with warm orange coal-oil braziers glowing like beacons against freezing twilight clouds, wind-blown frost mist streaking from west-northwest across riveted beams, exposed diagonal trusses rising into the upper floor deck overhead, no magic effects, stylized photorealistic Japanese RPG 3D game asset, Final Fantasy VII Remake and Sword Art Online Progressive film material quality, physically based realistic weathered metal, carved limestone, worn leather and organic textures, crisp silhouette, clean topology, muted cinematic natural palette, no cartoon cel-shading, no low-poly, no neon cyberpunk glow
```

---

## 4. 👹 守層 Boss 3D 資產 Prompt（Tripo3D / Meshy / Rodin）

### 蒼穹鋼翼・阿爾泰爾（Altair, the Stratos Truss Warden）
- **規格錨點**：高 11.4 m、肩寬 5.2 m、可折疊星鋼風翼全展 19.6 m；右臂 4.8 m 配重巨劍刃、左臂液壓鎖樑鉤爪；背部裸露黃銅飛輪與嚙合齒輪組；雙眼為機械光學測距透鏡（嚴禁雷射／能量光束／賽博霓虹）。
```text
Full-body 3D game boss model of an 11.4-meter colossal medieval-industrial clockwork steel-plated automaton guardian, matte blue-grey riveted starsteel heavy armor plates bolted with aged brass rivets, massive foldable mechanical steel-blade wings spanning 19.6 meters on its back, exposed interlocking brass gears, pressure valves and a central brass flywheel visible through chest and back vents, right arm wielding a 4.8-meter counterweight steel greatsword, left arm fitted with a heavy hydraulic structural grapple claw, optical glass rangefinder lenses for eyes with faint warm tungsten filament instead of magic glow, no laser weapons, no sci-fi plasma, stylized photorealistic Japanese RPG 3D game asset, Final Fantasy VII Remake and Sword Art Online Progressive film material quality, physically based realistic weathered metal, carved limestone, worn leather and organic textures, crisp silhouette, clean topology, muted cinematic natural palette, no cartoon cel-shading, no low-poly, no neon cyberpunk glow, neutral studio lighting for PBR baking
```

---

## 5. 🧑‍🎨 常駐角色（玩家）3D 資產 Prompt（Mixamo 標準骨架 A-Pose）

### 暖爐站長・萊因哈特（Reinhart，1.78 m）
```text
34-year-old broad-shouldered veteran male adventurer and outpost hearth-warden, 1.78m tall, short dark brown hair with early silver streaks at the temples, subtle wind-chapped cheeks, wearing a heavy dark-grey shearling-lined windproof leather greatcoat with brass buckles, a polished brass mechanical barometer strapped to his left belt and thick heat-resistant leather gloves tucked on his right belt, sturdy steel-toed snow boots, grounded practical expression, stylized semi-realistic anime 3D character model, 7.3 heads tall elegant proportions, Sword Art Online Progressive theatrical film aesthetic meets Final Fantasy VII Remake PBR realism, clean refined Japanese anime facial features with soft subsurface skin shading, realistic woven fabric leather and brushed steel armor textures, T-pose or A-pose ready for Mixamo humanoid rigging, no chibi, no photorealistic western uncanny face
```

### 壓力鍛造師・卡蓮（Karen，1.63 m）
```text
26-year-old agile female master blacksmith, 1.63m tall, short dark black hair pinned back with a simple brass clip, double-layered thermal windproof goggles resting on her forehead, wearing a warm high-collar charcoal knit sweater under a weathered sleeveless dark-brown leather blacksmith apron, soot-smudged cowhide bracers with an engraved pressure-gauge ruler on the left armguard, forged iron belt pouch holding calipers and small hammers, stylized semi-realistic anime 3D character model, 7.3 heads tall elegant proportions, Sword Art Online Progressive theatrical film aesthetic meets Final Fantasy VII Remake PBR realism, clean refined Japanese anime facial features with soft subsurface skin shading, realistic woven fabric leather and brushed steel armor textures, T-pose or A-pose ready for Mixamo humanoid rigging, no chibi, no photorealistic western uncanny face
```

### 測風繪師・修（Shu，1.74 m）
```text
22-year-old slender male high-altitude cartographer, 1.74m tall, windswept light-brown medium hair, thick layered wool scarf wrapped twice around his neck, wearing a heavy slate-grey windproof canvas hooded cloak weighted along the lower hem with stitched lead strips to resist strong winds, mechanical brass stopwatch strapped to left wrist, waterproof charcoal pencil case on belt, sealed brass map cylinder slung diagonally across his back, calm observant expression, stylized semi-realistic anime 3D character model, 7.3 heads tall elegant proportions, Sword Art Online Progressive theatrical film aesthetic meets Final Fantasy VII Remake PBR realism, clean refined Japanese anime facial features with soft subsurface skin shading, realistic woven fabric leather and brushed steel armor textures, T-pose or A-pose ready for Mixamo humanoid rigging, no chibi, no photorealistic western uncanny face
```

---

## 6. ⚔️ 代表裝備 3D 資產 Prompt

### LA 單手長劍《星穹裂風》（Starsteel Galecleaver，96 cm）
```text
Single-handed straight longsword game weapon, 96cm slender forged blue-grey titanium-starsteel blade with twin aerodynamic fullers and an inlaid brushed-brass counterweight strip running down the central spine, minimalist riveted steel crossguard, rough frost-proof wrapped leather grip with heavy brass pommel, authentic forged steel grain and faint edge wear, zero magic runes, zero glowing energy blades, stylized photorealistic Japanese RPG 3D game asset, Final Fantasy VII Remake and Sword Art Online Progressive film material quality, physically based realistic weathered metal, carved limestone, worn leather and organic textures, crisp silhouette, clean topology, muted cinematic natural palette, no cartoon cel-shading, no low-poly, no neon cyberpunk glow, neutral studio lighting for PBR baking
```

### 稀有防風披風《平流層織紋》（Stratosphere-Weave Windcloak）
```text
High-altitude tactical medieval-fantasy windproof cloak displayed on an invisible mannequin, dark iron-grey double-layered heavy woven canvas exterior, thin contoured blue-grey starsteel anti-slash shoulder guards secured with brass rivets, high standing storm collar lined with soft pale cashmere, subtle stitched lead-weight pockets along the bottom hem for crosswind stability, fine crystalline mineral weave sheen on inner lining without glowing magic, stylized photorealistic Japanese RPG 3D game asset, Final Fantasy VII Remake and Sword Art Online Progressive film material quality, physically based realistic weathered metal, carved limestone, worn leather and organic textures, crisp silhouette, clean topology, muted cinematic natural palette, no cartoon cel-shading, no low-poly, no neon cyberpunk glow, neutral studio lighting for PBR baking
```
