---
floor: 15
name_zh: "第 15 層：潮汐鹽峽與懸索渡口"
name_en: "Floor 15: Tidal Salt-Fjord & Cable Crossings"
status: "review"
floor_keeper: "@Lun8211"
canon_anchor: false
strata_act: 2
floor_tier: "signature"
signature_hook: "An inland saltwater fjord with an 18-meter tide cycle every 12 hours — 4-hour low-tide windows expose salt-crust roads and steel ore veins, while high-tide surges seal the canyon floor and leave twin bronze bells and suspended steel cable-cages as the town's lifeline."
diameter_km: 8.6
recommended_level: "26-30"
biome: "Deep inland saltwater fjord, crystalline salt flats, cliffside timber-stone harbor town, high-altitude cable-cage network, and Sunken Sluice Labyrinth"
claim_issue: "#26"
ai_assisted: true
human_reviewed: true
ai_role: "Co-authored by Floor Keeper @Lun8211 and AI collaborator following STRATA_BIBLE Act II and progression-curve.yaml; human-curated and reviewed"
human_curator: "@Lun8211"
---

# Floor 15: Tidal Salt-Fjord & Cable Crossings (English Edition)

> **[繁體中文主頁](./README.md)** · **[Floor Boss (`boss.md`)](./boss.md)** · **[Sensory Physics (`environment.yaml`)](./environment.yaml)** · **[Audio Spec (`audio.md`)](./audio.md)** · **[Play Full 3D World (EN) ↗](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-015/?lang=en)** · **[Play 3D Boss Arena ↗](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-015/boss.html?lang=en)**

> The moment you step off the Teleport Gate plaza, cold sea spray stinging with salt crystals and anti-rust oil hits your face. The stone square is carved directly into a 32-meter basalt cliff overlooking a 650-meter-wide saltwater gorge slicing the entire floor in two. Three wrist-thick forged steel cables span the abyss toward the eastern cliff village, carrying creaking timber-and-iron cable-cages across the wind. From the southern bell tower, a single deep bronze toll echoes across the fjord — warning every player below that only 45 minutes remain before the incoming tidal bore seals the canyon floor.

**Act II (*Skyline Frontiers*) · Signature Floor · Ø 8.6 km · Recommended Lv. 26–30 · Steel Visibility 20% · 100% Magic-Free Physical Design.**

---

## 📂 Complete Floor 015 Package Index

| Module | Files | Description |
| :--- | :--- | :--- |
| **Core Quartet** | [`README.md`](./README.md) · [`README.en.md`](./README.en.md) · [`boss.md`](./boss.md) · [`environment.yaml`](./environment.yaml) · [`audio.md`](./audio.md) | Spatial topology, 5-bar tidal sluice Boss, full-sensory & 3D physical parameters, dynamic adaptive soundtrack |
| **State-Machine Quests (5)** | [`Main: Before the Bell Tolls`](./quests/quest-f015-before-the-bell.md) · [`Side: First Cage Across the Salt Fjord`](./quests/quest-f015-salt-convoy.md) · [`Side: The Tide Listener`](./quests/quest-f015-bell-listener.md) · [`Hidden: Forgemaster's Quench Seal`](./quests/quest-f015-quench-seal.md) · [`Community Side (@bruceko): Fix the Ladders Before the Bell Rings`](./quests/quest-tide-niche-keeper.md) | 5 branching interactive scripts linked via `world_flags` with irreversible trade-offs (including Tier 2 community co-creation) |
| **Outer Disc Gazetteer & Side Quests (17)** | [`Outer Disc Gazetteer: 53 places (Chinese)`](./outer-disc.md), which also indexes the quests | What the 3D demo builds across the 8.6 km disc: settlement coordinates, resident representatives, signature buildings and 17 outer side quests. AI-drafted and reviewed by the floor keeper (`human_reviewed: true`) |
| **AI NPC Persona Cards (7)** | [`Heinz the Tide-Listener`](./npcs/npc-heinz-tide-listener.md) · [`Marta the Cable-Master`](./npcs/npc-marta-cable-master.md) · [`Tobias the Salt Factor`](./npcs/npc-tobias-salt-factor.md) · [`Klaus the Brine-Smith`](./npcs/npc-klaus-brine-smith.md) · [`Lotti the Niche-Keeper (@bruceko)`](./npcs/npc-lotti-niche-keeper.md) · [`Ivo the Rope-Runner`](./npcs/npc-ivo-rope-runner.md) · [`Nerys the Bell-Keeper`](./npcs/npc-nerys-bell-keeper.md) | 2 trapped players × 5 native system NPCs (Ivo and Nerys are AI-drafted and reviewed by the floor keeper); the first 5 pass Link Start engine loading, knowledge boundaries & full daily routines |
| **Signature Items (6)** | [`Tide-Cleaver Falchion (LA)`](./items/item-f015-tide-cleaver-falchion.md) · [`Hemp-Cleat Salt Boots`](./items/item-f015-hemp-cleat-boots.md) · [`Brine-Mist Slicker Coat`](./items/item-f015-brine-mist-coat.md) · [`Salt-Bath Anti-Rust Oil`](./items/item-f015-salt-bath-oil.md) · [`Smoked Fjord-Salt Fillet`](./items/item-f015-smoked-fjord-fillet.md) · [`Calibrated Tide-Gauge Pocket Dial`](./items/item-f015-tide-gauge-dial.md) | Aligned with Act II high-carbon weathered steel progression & economy; pure physical environmental specialization |
| **Engine Deepening Pack (v1.1)** | [`design-spec.yaml`](./design-spec.yaml) · [`skills/frame-data.json`](./skills/frame-data.json) | 1:1 meter coordinates + `demo_scale` map, Lv.26–30 HP/EXP table, Boss %HP matrix, 60fps frame data & mutually-exclusive trade-off Mods (aligned with Issue #36) |
| **Canon, Rumors & Blueprints** | [`Canon Tiering & Verification`](./rumors/canon-and-rumors.md) · [`Tidemark Inn Tavern Rumors`](./rumors/tavern-rumors-tidemark-inn.md) · [`Floor Map`](./assets/floor-015-map.svg) · [`Tide Cross-Section`](./assets/floor-015-tide-cross-section.svg) · [`Boss Arena Plan`](./assets/floor-015-boss-arena.svg) | 3-tier canon verification + 3 tavern rumors + 3 original architectural blueprint SVGs |
| **Original Soundtrack (4 MIDI+OGG)** | [`Brinehold Town`](./audio/01-brinehold-town.ogg) · [`Crustflat Dual-State`](./audio/02-crustflat-tide-field.ogg) · [`Sunken Sluice Labyrinth`](./audio/03-sunken-sluice-labyrinth.ogg) · [`Crassus 3-Phase Boss`](./audio/04-crassus-tide-breaker.ogg) (see [`audio.md`](./audio.md)) | Original CC BY-SA 4.0 MIDI scores & stereo OGG tracks unified by the E2 bronze tide-bell motif |
| **Playable 3D Demos (Three.js PBR)** | [`Full 3D Explorable World`](../../docs/demos/floor-015/index.html) ([Play EN ↗](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-015/?lang=en)) · [`Crassus 3D Boss Arena`](../../docs/demos/floor-015/boss.html) ([Play EN ↗](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-015/boss.html?lang=en)) | Shared platform stack (`link-start-login.js`, 4× MSAA `aincrad-lighting.js`, 11-bone `.glb` gait, `sao-vfx.js`); 12 zones, 18m dynamic tide, rideable 650m cableway, 5 NPCs, 5 quests, 5 monster species, mobile touch joystick & 3-tier FPS/quality modes |

---

## 📖 Canon Tiering

Floor 15 is marked ✨ Open Original in [`floors/INDEX.md`](../INDEX.md). Nothing original here is presented as canon (see [`rumors/canon-and-rumors.md`](./rumors/canon-and-rumors.md) for sources):

- **Canon**: Main novels, anime, and *Progressive* (vol. 10 still on Floor 8) do not depict Floor 15; SAO Wiki's Aincrad locations jump from Floor 11 Taft to Floor 19 Ralberg (Vol. 15 *Alicization Invading* is unrelated). Only whole-tower rules apply: shrinking floating steel castle, Spring 2023 DKB × ALS frontline era (prior to KoB), magic-free & bow-free combat, Sword Skill recovery delay, `Switch`, and crystals.
- **Official Spin-Off Games**: *Sword Art Online: Integral Factor* skipped Floor 15 in both main story and Chapter 2; online plant-themed Floor 15 ("Murum") wikis are non-official fanon and not adopted.
- **Project Original**: Brinehold, Saltledge, Anchorpost, 18 m tidal canyon, 650 m cableway, all 5 NPCs (incl. `@bruceko`'s Lotti), 5 quests, 5 monster species, Crassus, 6 signature items, 4 MIDI+OGG tracks, prices, and 60fps skill frame data — all aligned with Act II (`STRATA_BIBLE.md` & `progression-curve.yaml`).

---

## 1. Spatial Layout & 18-Meter Tidal Mechanics

![Floor 15 8.6 km Dual-State Tidal Salt-Fjord Map](./assets/floor-015-map.svg)

### Signature Hook: Racing the Tide
Every zone, trade route, and raid tactic on Floor 15 revolves around a strict **12-hour physical tide cycle (`0.0 m` ↔ `+18.0 m`)** — 4h Low Tide window, 1h Rising Surge, 6h High Tide sea, and 1h Ebbing Drain:

- **Twin-Pendulum Bronze Tide Bell**: Brinehold's southern tower strikes **45 min** (single slow toll), **20 min** (double warning toll), and **5 min** (rapid alarm) before the incoming surge. Downwind the E2 bronze toll carries 3.5 km; upwind it drops to ~1.8 km.
- **Dual-State Terrain**: Low tide exposes crystalline salt crust (`μ = 0.68`, crunches audibly underfoot to reveal wet black salt mud `μ = 0.34`), an ancient moss-slick causeway (`μ = 0.24`), and Act II **Weathered Steel** ore veins. During Rising Surge, water climbs at ~`0.3 m/min` behind a `1.2 m` tidal bore wall, submerging the valley floor within 25 minutes.
- **20% Steel Visibility Anchor**: In the deepest recess of **Rivet-Pillar Hollow**, tides below `0.5 m` bare six 8-meter-diameter riveted anti-rust steel truss columns linking Floor 14's ceiling to Floor 15's bedrock. Waves striking the hollow steel columns resonate from **`68 Hz` (low tide) up to `132 Hz` (rising flood)**, serving as the floor's most reliable natural acoustic tide gauge.

![Floor 15 18-Meter Vertical Tide Cross-Section](./assets/floor-015-tide-cross-section.svg)

### Settlements & Safe Zones
- **Main Town — Brinehold (`+32 m`, West Cliff Plateau, Ø ~1.3 km)**: Basalt foundations topped with pine-tar timber framing, anti-rust oil lanterns, and wind-crusted salt eaves.
  - *Teleport Gate Plaza (West)*: Semi-enclosed basalt wind-shielding arcade; Tidemark Inn baseline rate **`260 Col`/night** (aligned with Act II economy).
  - *Twin-Pendulum Tide Bell Tower (South)*: Landmark where cartographers and tide-listeners trade calibrated daily tide charts and shelter-niche coordinates.
  - *Main Triple Suspension Cableway (East)*: Three forged steel cables carrying 6 counterweight waterwheel-driven timber-iron cages across the 650 m chasm (`15 Col` one-way, 3 min ride; halted when crosswinds exceed `14 m/s`, or `16 m/s` once reinforced).
  - *Brine-Smithy Row (North)*: High-carbon & weathered steel smithies selling anti-rust oil (uncoated steel suffers **+20% durability corrosion** in salt-spray combat), hemp-cleat boots, and sky-crystal sand.
  - *Wards on both banks*: the city wall closes a circle across the fjord and takes in the Windmill Saltern, Saltledge, the vanguard camp, Reefcove Village and the old sluice ruins; two grand inns, a covered market hall, courtyard blocks and terraces.
  - *Order of the Tidelamp Headquarters (south-east bank)*: a player guild original to this floor, unrelated to any canon guild, and the only guild seat here. Its great door is closed in the demo; the hall behind it is kept hollow for a later interior.
- **East Salt-Harvest Village — Saltledge (`+28 m`, 1.8 km East)**: Terraced cliffside village producing smoked fjord-salt fillets and brine-mist leather coats; regional relay warehouse of the cross-floor **Cloud-Sail Caravan** linking Floor 008 and Floor 022.
- **North Vanguard Outpost — Anchorpost (`+22 m`, 1.4 km from Labyrinth)**: Rock-shelter staging camp standing 4 m above high tide, where DKB and ALS frontline squads regroup between tide windows.

### Field Zones, Labyrinth & Hidden Vault
- **White Crustflat (0 m Central Valley, 4.2 km N–S)**: Open only during the 4-hour low tide. Features crisp salt crust (`μ = 0.68`), slick mud (`μ = 0.34`), and moss-coated stone causeways (`μ = 0.24`) where sword-skill lunges easily overshoot. Cliff walls host iron-ladder **`+20 m` Shelter Niches** every 400 m for emergency refuge.
- **Rivet-Pillar Hollow (Valley Core)**: Sea-carved cavern exposing the six 8 m steel truss columns and rich **Weathered Steel** ore deposits at lowest tide.
- **East Cliffline Walk (`+25 m`, 3.1 km East)**: High-tide bypass of pine-tar catwalks and four narrow swaying suspension bridges where crosswinds hinder heavy armor and two-handed greatswords.
- **Brine-Mist Fen (`+4 m`, 2.3 km Southwest)**: Perpetual salty white mist (`18–30 m` visibility) yielding *Fen Leather* and *High-Altitude Crystal Sand*.
- **Labyrinth — Sunken Sluice Labyrinth (3.4 km North)**: Basalt-and-steel dam tower whose lower gate opens only during low tide (and floods **9 min 15 s earlier** than town charts due to Venturi canyon funneling!). Corridors (`4.0–5.5 m` wide) accommodate multi-squad `Switch` rotations; squads must balance three mid-level bronze counterweight winches to hydraulically lift the upper Boss chamber gate.
- **Cross-floor alignment** (per [#475](https://github.com/waterdolphinkiller/sao-100-floors/issues/475); `(east, north)` in km from the floor centre, the mid-fjord point of the main cableway):
  - **Labyrinth tower**: `(0, 3.4)`, tower radius `0.36 km`. Leads up to Floor 16, whose stair exit should land inside it.
  - **Stair exit** (arriving from Floor 14): `(0.33, -1.08)`, at the Rivet Post on the east bank (`+79 m`, above high tide), where the stairs follow the steel columns of Rivet-Pillar Hollow up from Floor 14. Floor 14's labyrinth tower should cover this point.
- **Hidden Zone — Submerged Quench-Vault**: Underwater fissure on the west wall of Rivet-Pillar Hollow exposed for only **40 minutes** around lowest tide (`< 1.2 m`). Houses an unrusted salt-bath forge relic and a half-cracked inscription stele connecting to Floor 14's *Unnamed Forgemaster* thread and pointing forward to Floor 33.

### Shops, Services & Act II Economy Table (Project Original)

| Facility | Location | Services / Goods | Base Price (Col) | World-Flag Modifiers |
| :--- | :--- | :--- | ---: | :--- |
| **Tidemark Inn** | West Brinehold | Standard / Hot Ginger-Salt Broth Room | 260 / 320 | Aligned with Act II `180–380 Col` band |
| **Tide Bell Tower Chart Stall** | South Brinehold | Calibrated Daily Tide Chart (Heinz) | 30 | `-10%` (`27 Col`) if North Niche prioritized |
| **Main Triple Cableway** | East Brinehold ↔ Saltledge | 650 m One-Way Cable-Cage Fare (Marta) | 15 | Lifetime free once main cables reinforced |
| **Klaus's Brine-Smithy** | North Brinehold | Repair / Anti-Rust Oil / 24h Salt-Bath Tempering | 80 / 320 / 150 | Oil `-15%` via Canyon Convoy; free sharpen for LA Falchion |
| **Cloud-Sail Caravan Depot** | East Saltledge | Smoked Fillet / Cleat Boots / Mist Coat / Crab Bait | 180 / 1,450 / 4,800 / 300 | Food/oil `-15%` via Canyon Convoy; Coat `1,900 Col` w/ 3 Fen Leather |
| **Anchorpost Vanguard Supply** | North Anchorpost (`+22 m`) | Mid Healing / Antidote / Teleport Crystals | Market rate | Frontline supply; no hardcoded canon prices |

---

## 2. Core Story Arc, Quests & World Flags

All 5 quests are structured as interactive state machines whose `world_flags` concretely alter raid windows, shop prices, cableway operations, and shelter safety:

1. **⚔️ Main Arc — [`Before the Bell Tolls`](./quests/quest-f015-before-the-bell.md)** *(Spring 2023 · DKB × ALS joint raid era, prior to Knights of the Blood)*: Resolve the route standoff between guilds, measure the 18-minute release tide offset + 9m15s Venturi early flood, balance the mid-tower sluice winches, and defeat the Floor Boss.
2. **⚖️ Cross-Floor Side Quest — [`First Cage Across the Salt Fjord`](./quests/quest-f015-salt-convoy.md)** *(Cloud-Sail Caravan F008 ↔ F015 ↔ F022)*: Choose irreversibly between **Branch A** (escort Tobias's urgent salt convoy across low-tide flats — `-15%` permanent oil/food prices, `+25%` valley patrol density) or **Branch B** (forfeit fish margin to help Marta re-strand the main steel cables — `+25%` cableway speed, night runs, `16 m/s` wind tolerance & lifetime free pass).
3. **🔔 Character Quest — [`The Tide Listener`](./quests/quest-f015-bell-listener.md)**: Help blind ex-marine engineer Heinz drive three bronze resonance pipes across the fjord to lock down the 9m15s labyrinth flood offset, earning the [`Calibrated Tide-Gauge Pocket Dial`](./items/item-f015-tide-gauge-dial.md).
4. **🔨 Hidden Quest — [`Forgemaster's Quench Seal`](./quests/quest-f015-quench-seal.md)** *(Unnamed Forgemaster Thread F014 → F033)*: Enter the Submerged Quench-Vault during the 40-minute lowest tide window; either slay the guardian lobster (Branch A: gain ore, but vibrations crack the lower inscription) or smash dry salt crust at the entrance as an acoustic decoy for a zero-damage rubbing (Branch B: preserves the intact Floor 33 clue and unlocks Klaus's 24-hour salt-bath anti-rust tempering).
5. **🪜 Community Co-Creation Side Quest (Tier 2 · `@bruceko`) — [`Fix the Ladders Before the Bell Rings`](./quests/quest-tide-niche-keeper.md)** *(Foreshadows F022 Return Registry)*: Inspect North, Central, and South `+20 m` Shelter Niches with Lotti, choosing between force-clearing vs. bait-relocating Central Niche crabs and prioritizing either North Niche (frontline raid retreat) or South Niche (salt-harvester lifeline).
6. **🍻 Tavern Rumors — [`Tidemark Inn Rumors`](./rumors/tavern-rumors-tidemark-inn.md)**: Three parallel rumors covering the 60-second deep Aincrad gear heartbeat, the unnamed smith, and the sunken fifth salt pillar.

---

## 3. Resident NPCs (7 Link Start Persona Cards)

- **[`Heinz the Tide-Listener`](./npcs/npc-heinz-tide-listener.md)** — Trapped life-skill player (`@Lun8211` avatar). Retired marine engineer who reads the `68 Hz → 132 Hz` hollow steel-pillar resonance by ear at the bell tower steps and Tidemark Inn.
- **[`Marta the Cable-Master`](./npcs/npc-marta-cable-master.md)** — Native system engineer guarding the West Cableway station with three non-negotiable safety rules: no overload, halt in high crosswinds, inspect frayed strands immediately.
- **[`Tobias the Salt Factor`](./npcs/npc-tobias-salt-factor.md)** — Trapped player & Cloud-Sail Caravan merchant at Saltledge managing cross-floor flour/salt trade and the livelihoods of east-cliff salt workers.
- **[`Klaus the Brine-Smith`](./npcs/npc-klaus-brine-smith.md)** — Native system blacksmith on Brine-Smithy Row specializing in weathered steel and the lost dual-tank salt-bath anti-rust tempering craft.
- **[`Lotti the Niche-Keeper`](./npcs/npc-lotti-niche-keeper.md)** — Native system inspector (*Tier 2 community contribution by `@bruceko`*). Maintains every `+20 m` shelter niche via numbered brass tags from her southern cliffside hut; known alongside Marta as "the canyon's two ways back."
- **[`Ivo the Rope-Runner`](./npcs/npc-ivo-rope-runner.md)** — Native cable courier and cliff rescuer at the West Station. He crosses on the side ropes with his Ebbhook, carries Marta's urgent parcels, and brings back people the bell left behind.
- **[`Nerys the Bell-Keeper`](./npcs/npc-nerys-bell-keeper.md)** — Native night keeper of the tide bell. She checks the steel pillars against her 68 Hz tuning-fork halberd, Sixty-Eight, and keeps one rule: ring early, never late.

---

## 4. Monster Ecology Food Web & Floor Boss

All monsters rely purely on physical carapace, friction, wind, and hydraulic mechanics (zero elemental magic) and form an interconnected **tidal food web & acoustic alert chain**: crunching salt crust underfoot alerts both patrolling **Brine-Crust Hermits** and cliff-perched **Cable-Ospreys**, while waking deep-pool **Tide-Hollow Lobsters**; **Reef-Mist Monitors** hunt stray hermits along the low-tide margin using `0.22`-friction brine slime; 10 minutes before Rising Surge, valley crustaceans retreat en masse into fissures — an early biological warning ahead of the town bell.

| Zone | Monster | Level | Physical Ecology & Combat Trait | Key Drops |
| :--- | :--- | :---: | :--- | :--- |
| White Crustflat | **Brine-Crust Hermit** | 26 | Camouflages as salt crystal blocks; resists slashes, vulnerable to blunt armor-break & joint thrusts | Crystal Salt Shell, Fresh Crab Meat |
| Brine-Mist Fen | **Reef-Mist Monitor** | 27 | Secretes brine slime dropping ground friction to `0.22`; tail-whip mud causes physical blind | Fen Leather, Salt-Fen Bile Oil |
| East Cliffline Walk | **Cable-Osprey** | 28 | Rides crosswinds to dive-snag cloaks & pauldrons on narrow catwalks | Osprey Plume, High-Tensile Tendon |
| Rivet-Pillar Hollow | **Tide-Hollow Lobster** | 29 | Tail-snaps linear high-pressure water jets; ore-infused carapace | Weathered Steel Ore, Heavy Pincer |
| Hidden Quench-Vault | **Quench-Vault Lobster · Red-Salt Warden** | 29 (Named Field Elite) | Oversized red-oxide guardian before the ancient salt-bath forge; slaying drops extra ore but cracks the lower stele, whereas smashing dry salt crust lures it away cleanly | Weathered Steel Ore ×3, Red-Salt Pincer |
| Sunken Sluice Labyrinth | **Sluice Armored Guard** | 30 (Elite) | Blocks frontal slashes with twin shield claws; requires flanking `Switch` or west pressure-valve flush | Weathered Steel Ingot, Bronze Gear Core |

- **Floor Boss — Crassus the Tide-Breaker** ([`boss.md`](./boss.md) · [Boss Arena Plan](./assets/floor-015-boss-arena.svg)): 5-HP-bar crustacean colossus inside the Ø 48 m Sunken Sluice Chamber (recommended raid: 30) across three rising water phases (`0.2 m` Low-Tide Salt Crust → `0.9 m` Knee-Deep Surge → `4.2 m` High-Tide Suspended `+5.5 m` Platforms). Features the release-version **Beta-vs-Release Twist (*Pillar-Smash*)**: Crassus shatters intact salt pillars in Phase 3, trapping its crusher claw in rubble for a **3.2-second `×1.95` Break window**. Last Attack Bonus: [`Tide-Cleaver Falchion`](./items/item-f015-tide-cleaver-falchion.md). In the playable 3D Boss demo, Crassus expands to 17 moves—adding 5 demo-specific attacks (*Second Slam*, *Salt Fling*, *Chain Return*, *Backhand Sweep*, and *Diving Ambush*) and lower-HP combo strings whose difficulty has not yet been human-playtested (documented in [`boss.md`](./boss.md)).

---

## 5. Floor System Rules & Deepening Spec (v1.1 Engine Pack)

- **Floor Rules**: Zero magic / zero bows; Sword Skills balanced strictly via `post_motion_delay_ms` & `Switch` (no cooldown bars; all Boss heavy telegraphs `≥ 0.9 s`); unprotected iron gear incurs **`1.20×`** salt-spray durability wear; Teleport Crystals remain usable in field & Boss chamber (Act II standard, no premature anti-crystal lock), though spoken voice triggers reveal position in mist; LA reward carries pure physical traits without unique magic skills.
- **Engine-Loadable Specs**: [`design-spec.yaml`](./design-spec.yaml) (1:1 meter coordinates + `demo_scale` 3D web map, Boss %HP damage matrix, target WebGPU+TSL+Rapier3D & live Three.js 4×MSAA Contact AO browser build) + [`skills/frame-data.json`](./skills/frame-data.json) (60fps frame data for `skill-f015-tide-cleaver` & `skill-f015-crust-shatter`, aligned with Issue #36 `@kttcat` tags, `part_multiplier`, and mutually-exclusive trade-off Mods, marked `provisional: true`).
- **EXP / HP Curve (Repo Formula)**: `Lv.26` HP `4,523` / EXP `49,760`; `Lv.28` HP `4,899` / EXP `57,072`; `Lv.30` HP `5,279` / EXP `64,842` (pure STR/AGI, no MP).
- **NPCs**: All 5 resident NPC cards (incl. `@bruceko`'s Lotti) include `package_stack` priority routines, 3-tier knowledge boundaries (`knows_well` / `heard_of` cap `0.7` / `unaware`), rumor-propagation decay, and bidirectional links with Floor 016's 4 paired NPCs (Sia, Talia, Oren, Baru).
- **Six-Dimension Self-Score (`96 / 100` — Ready for `v1.0 Complete` Maintainer Review)**: Ten Acts `19/20`, Senses & Physics `20/20`, Narrative Tension `18/20`, Interaction & Playability `15/15`, Cross-Floor Continuity `15/15`, Zero Filler `9/10`.

---

## 6. Cross-Floor Continuity (Act II Living Network)

- **Upward Link to Floor 016 — [`Salt Veins, Wetwood, and The Strike Hermit`](../floor-016/README.en.md) (`@roblox01011`)**: Floor 15's overabundance of 18 m saltwater feeds directly into Floor 16's freshwater-scarce distillation economy. Fjord salt, anti-rust oil, and salt-bath tempering shipped by Tobias and Klaus supply Veinwell Town's distilleries (Oren & Baru); Heinz's acoustic pillar-reading method pairs with Sia Rootreader; Marta's public cableway safety rules parallel Talia Veinwell's water-ration board. Floor 16 actively reads `flag_f015_cableway_reinforced` and `flag_f015_salt_convoy_canyon_route`.
- **Cross-Floor Threads**: Anchors **Thread 1** (*Unnamed Forgemaster's Five Prototype Blades*: F014 → F015 Submerged Quench-Vault → F033), **Thread 2** (*Cloud-Sail Caravan*: F008 ↔ F015 ↔ F016 ↔ F022), and **Lotti's Return Registry** foreshadowing Floor 022 without prescribing unclaimed floors' themes.

---

## 7. Sensory Physics, Audio & Community Co-Creation

- Full machine-readable physical & sensory spec: [`environment.yaml`](./environment.yaml)
- Original dynamic soundtrack & Web Audio synthesis brief: [`audio.md`](./audio.md)
- Canon verification & rumor log: [`rumors/canon-and-rumors.md`](./rumors/canon-and-rumors.md)
- Tier 2 compatible expansions are always welcome under [`lore/CONFLICT_AND_EDIT_POLICY.md`](../../lore/CONFLICT_AND_EDIT_POLICY.md) (please tag `@Lun8211`).
