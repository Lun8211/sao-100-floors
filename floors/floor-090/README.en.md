---
floor: 90
name_zh: "第 90 層：蒼穹迴廊"
name_en: "Floor 90: Celestial Corridor"
status: "review"
floor_keeper: "@tommykm"
canon_anchor: false
diameter_km: 1.55
recommended_level: "111-116"
biome: "Stratospheric starlight gallery & exposed gilded-steel pendulum superstructure (90% steel visibility)"
ai_assisted: true
ai_role: "Drafted through a 4-perspective writers' room workflow (architecture, canon audit, red-team review, sensory polish) and curated by floor keeper @tommykm"
---

# Floor 90: Celestial Corridor (`蒼穹迴廊`)

> The instant you step out of the Teleport Gate, thin stratospheric air at 68.2 kPa presses lightly on your lungs while a deep 38 Hz pendulum thrum climbs through your boots every twelve seconds. Walk seventy paces across white marble inlaid with gilded anti-slip steel strips and grip the frost-rimmed southern railing: overhead stretches an unobstructed indigo starfield; below, through prism-refracted breaks in the cloud deck, the distant lights of eighty-nine conquered floors shimmer like an inverted galaxy.

- **Strata Act**: Act IX — *Celestial Trials* (F086–F095)
- **Tier**: 🏛️ **Hero Floor** · 🧵 **Cross-Floor Thread III (*The Unwritten Roster*) Core Milestone**
- **Canon & Attribution Notice**: Canon *Sword Art Online* concludes Aincrad at Floor 75; Floors 76–100 are unwritten in the original novels. All architecture, physics mechanics, quests, characters, balance numbers, and boss encounters in this package are **100% original community-created content** strictly aligned with [`world-charter.md`](../../lore/world-charter.md) (zero magic), [`STRATA_BIBLE.md`](../../lore/STRATA_BIBLE.md), and [`progression-curve.yaml`](../../systems/progression-curve.yaml).
- **繁體中文版**：[`README.md`](./README.md)
- **Engine-Ready Package Files**:
  - Sensory & Microclimate Spec: [`environment.yaml`](./environment.yaml)
  - 1-Meter Spatial & 3D Topology: [`map.yaml`](./map.yaml) · Blueprint: [`assets/preview-map.png`](./assets/preview-map.png)
  - Master Engine Parameters & State Machines: [`design-spec.yaml`](./design-spec.yaml)
  - Floor Boss Frame Data & Tactics: [`boss.md`](./boss.md)
  - Music & 38 Hz Acoustic Spec: [`audio.md`](./audio.md)
  - Economy & Forging Curves: [`economy.md`](./economy.md)
  - Field Ecosystem & Monsters: [`monsters.md`](./monsters.md)
  - Unified PBR 3D Art Prompts: [`art-prompts.md`](./art-prompts.md)

---

## 1. Spatial Architecture & Map Topology

At **1.55 km diameter (775 m radius)**, Floor 90 serves as the **primary structural inertia damper** supporting the tapering upper spire of Aincrad (**90% steel visibility**). Three hundred-meter gilded-steel pendulums swing through the central shaft on a strict **12.0-second mechanical beat** driven purely by structural tilt and barometric airflow—no magic, no arcane barriers.

Because Floor 91 above narrows to 1.50 km diameter (750 m radius), the outermost **750–775 m ring forms a 25-meter-wide open-sky perimeter** where players look directly into stratospheric starlight and faint aurora.

- **Lampwatch Bastion (`守燈廊`)**: Crescent-shaped safe-zone vanguard town on the southern rim (`safe_zone`, radius 185 m), shielded by heliostat heat-focusing domes (+14°C above field ambient). Houses the Teleport Gate Plaza, Vanguard Conclave Hall, Whitesteel Foundry, Ten-Nights Inn (10,800–12,500 Col/night), Cloudsail Terminal Depot, and Astrometric Chartroom.
- **Lantern Rim Overlook (`燈火觀景欄`)**: A 45-meter cantilevered steel-grate gallery jutting south over the cloud abyss (`safe_zone`), fitted with twelve angled optical prisms that reveal the lights of Floors 1–89 below. Its center bronze dedication plaque bears the inscription of Floor 90 keeper **`TOMMYKM`**, flanked on the west wing by the wind-chiming **Nameplate Chime Wall**.
- **Starlight Rim Ring (`外環星海懸廊`)**: Unroofed 25-meter steel walkway spanning the 750–775 m perimeter outside Floor 91's shadow; high crosswinds and unobstructed aurora views.
- **Heliostat Mirror Terrace (`鏡面日晷台地`)**: Western terraced limestone field (Lv.111–113) housing 24 towering 18-meter polished whitesteel heliostats. During noon glare windows, direct reflected beams create physical blinding zones (`Glare Hazard`), forcing shadow-to-shadow positioning.
- **Counterweight Cable Gorge (`配重鋼索深谷`)**: Eastern exposed truss trench dropping to `-12 m` (Lv.112–115), laced with meter-thick counterweight cables. Every 12-second pendulum pass triggers bridge oscillation and downdraft gusts; prime source of Celestial Meteoric Steel ore.
- **Zero-Degree Tuning Vault (`零度調音夾層`)**: Hidden `-18 m` sub-floor maintenance bay beneath Lampwatch Bastion's southwest deck—completely windless, housing six unmapped 38 Hz physical tuning pillars etched with acoustic clues pointing toward the fifth prototype blade on Floor 94.
- **Tri-Pendulum Horologium (`三重鐘擺天文塔`)**: Four-story cylindrical steel labyrinth (Lv.113–116, minimum corridor width `4.8 m` for 48-player `Switch!` flow). Every gate lock and rotating bridge is mechanically coupled to the 12-second pendulum beat.
- **The Celestial Fulcrum (`天球樞機廳`)**: Northern boss arena (`anti_crystal_zone`, diameter `96 m`, ceiling `44 m`). Teleport Crystals are disabled; the entire combat floor is a gimbal-mounted steel disc tethered to overhead twin pendulums.

---

## 2. Core Narrative & Stateful Quests

In Spring 2025—two years and five months into Aincrad—reaching Floor 90 leaves only ten floors before the Ruby Palace. For the first time, the tower splits over **homesickness versus fear of returning**: clearers push relentlessly for liberation while thousands below have built workshops, friendships, and quiet lives they dread losing.

| Quest | Type | Irreversible Stakes & World Flags | File |
| :--- | :---: | :--- | :--- |
| **Silent Eve Before Ten** | Main Campaign | Vanguard split: strip the Overlook's 12 optical prisms into anti-pressure shields (reducing raid casualties at the permanent cost of extinguishing the 89-floor lantern view) OR mobilize craftsmen to emergency-forge Celestial Meteoric Steel replacements (`flag_f090_lantern_rim_preserved` vs `flag_f090_lantern_rim_cannibalized`). | [`quest-f090-ten-floors-left.md`](./quests/quest-f090-ten-floors-left.md) |
| **Nameplates in the Wind** | Cross-Floor Side<br>(Thread III) | Carries forward Floor 80's `flag_f080_unwritten_roster_engraved` if present. Assist keeper `TOMMYKM` in calibrating bronze memorial chimes and witness a retired frontline veteran decide whether to engrave his waiting sister's name (`flag_f090_roster_promise_engraved` vs `flag_f090_roster_promise_blank`). | [`quest-f090-nameplates-in-the-wind.md`](./quests/quest-f090-nameplates-in-the-wind.md) |
| **Cloudsail's Last Hearth** | Life-Skill & Caravan<br>(Thread II) | At 68.2 kPa, water boils at 89.2°C—too cool for standard stews to clear stratospheric fatigue. Press-forge a pressurized ceramic-steel cauldron or escort Cloudsail's final haul across Cable Gorge (`flag_f090_pressure_hearth_lit`), unlocking full fatigue recovery and a 12% town supply discount. | [`quest-f090-caravan-last-hearth.md`](./quests/quest-f090-caravan-last-hearth.md) |
| **38 Hz Etchings of the Tuning Vault** | Hidden Acoustic Puzzle<br>(Thread I Hook) | Descend `-18 m` beneath the bastion to resonate six steel tuning columns and log the nameless master smith's frequency clue pointing up toward Floor 94's fifth prototype blade (`flag_f090_tuning_clue_found`). | [`quest-f090-zero-degree-resonance.md`](./quests/quest-f090-zero-degree-resonance.md) |

---

## 3. Five-Class Cast & Floor Keeper `TOMMYKM`

Floor 90 implements all five functional NPC classes defined in `CORE_MECHANICS_SPEC.md`, each with four-phase routines, strict knowledge boundaries, and machine-readable `persona` YAML blocks:

1. **`TOMMYKM` (called "KM") — *Sky-Lantern Keeper*** (`is_ai_npc: false`, Keeper Character): Former frontline one-handed swordsman and gear calibrator who stamps **`T·KM`** inside every blade or armor piece he repairs. Maintains the Nameplate Chime Wall and synchronizes Floor 80 memorial copies ([`npc-tommykm-keeper.md`](./npcs/npc-tommykm-keeper.md)).
2. **Helene — *Whitesteel Bellsmith*** (`is_ai_npc: true`, Merchant/Blacksmith): High-altitude pressure-quench smith operating Whitesteel Foundry ([`npc-helene-bellsmith.md`](./npcs/npc-helene-bellsmith.md)).
3. **Chloe — *Stratospheric Cartographer*** (`is_ai_npc: false`, Informant): Argo-tradition broker selling Fog-of-War map scrolls, 12-second beat tables, and glare schedules ([`npc-chloe-chartmaker.md`](./npcs/npc-chloe-chartmaker.md)).
4. **Sebas — *Pivot Gate Warden*** (`is_ai_npc: true`, Town Guard): Enforces safe-zone cursor checks (blocking orange/red players) and prevents breakdowns on the Overlook ([`npc-sebas-warden.md`](./npcs/npc-sebas-warden.md)).
5. **Noah — *Cadence Halberdier*** (`is_ai_npc: false`, AI Raid Partner): Party-ready off-tank who calls 12-second beat intervals, anchors tilt-phase positioning, and triggers `Switch!` windows ([`npc-noah-halberdier.md`](./npcs/npc-noah-halberdier.md)).

---

## 4. Floor Boss & Progression Summary

- **Floor Boss**: ***Astraeus, The Celestial Arbiter (`衡天機鎧・阿斯特拉厄斯`)*** — 10 HP bars, 48-player raid, `anti_crystal_zone`.
  - **Phase 1 (Bars 10–7)**: Dual-halberd strikes synchronized to the 12-second pendulum beat (≥ 1.5 s visual/acoustic telegraphs).
  - **Phase 2 (Bars 6–4)**: **Gimbal Tilt (±8°)** — the arena floor physically tilts, causing heavy-armor players outside the gilded anchor grooves to slide and miss parries.
  - **Phase 3 (Bars 3–1)**: **Decoupled Overdrive** — Astraeus severs its own counterweight chains for blistering unassisted chains, but loses gyroscopic braking, exposing a guaranteed **1.6-second overshoot `Switch!` window** after every heavy finisher.
  - **Last Attack Bonus**: ***Arbiter's Vernier Bracer (`衡天者的準星護腕`)*** (strictly within Act IX tier cap).
- **Exact Level Curve** (`round(250 + (Lv-1)*140 + (Lv-1)^1.52 * 5.8)`): `Lv.111 = 23,001 HP` → `Lv.116 = 24,215 HP`; full tables in [`design-spec.yaml`](./design-spec.yaml).
