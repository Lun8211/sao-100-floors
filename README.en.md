![SAO 100 Floors — Open-Source Aincrad 100-Floor Co-Creation Project](./.github/social-preview.jpg)

# ⚔️ SAO 100 Floors — Open-Source Aincrad 100-Floor Co-Creation Project

> **"It has to be a real floating castle of steel."**
> While true FullDive sensory immersion and real-time physical world simulation await future hardware, global fans and AI-assisted creators can build the complete soul, lore, design specs, and sensory blueprints of all 100 floors today.
>
> 🌱 **Powered by [`The Seed`](https://github.com/waterdolphinkiller/the-seed)** — This repository is **Community World-Pack #001** running on the trademark-free open-source virtual world core [`waterdolphinkiller/the-seed`](https://github.com/waterdolphinkiller/the-seed) (Autonomous Kernel, Seed Nexus cross-world avatar protocol & Web3D runtime).

[繁體中文（Primary）](./README.md) | **English** | [🇯🇵 日本語](./README.ja.md) | [💬 Official Discord](https://discord.gg/B5aDevWKFs) | [🏰 Interactive 100-Floor Tower](https://waterdolphinkiller.github.io/sao-100-floors/en/) | [🎮 Floor 001 3D World](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-001/) | [🗺️ Full Game Architecture](./ARCHITECTURE.md) | [Editable Roadmap](./ROADMAP.md) | [100-Floor Index](./floors/INDEX.md) | [🏅 Rewards & Cards](./docs/REWARDS.md) | [⚖️ Lore Edit Policy](./lore/CONFLICT_AND_EDIT_POLICY.md)

<p align="left">
  <a href="https://discord.gg/B5aDevWKFs"><img src="https://img.shields.io/badge/Discord-Join%20Official%20Community-5865F2?style=for-the-badge&logo=discord&logoColor=white" alt="Join Official Discord" /></a>
</p>

---

## 🎮 Not Just Docs — Play Live Right Now! (49 Playable Floors: 48 3D Builds + 1 Pure 2D Prototype & Developer Hub)

This project is a **Data-Driven Game Architecture**: floor files (`environment.yaml`, `map.yaml`, `frame-data.json`, NPC schedules, world flags) are machine-readable level databases powering **49 live browser-playable floors** (**48 WebGL/WebGPU 3D worlds, Boss slices, map viewers & prototypes** + **1 pure 2D interactive mechanic prototype**; Floors 20, 31, and 34 also include 2D dual entries), **6 shared tower-wide developer hubs/labs** (49 entries in `docs/shared/`, 50 registered systems `S01`–`S52` in `systems/integration/`), and a **deterministic text-dive engine**:

| Live 3D Build (48 WebGL/WebGPU Worlds, Slices & Prototypes) | Highlights | Play / Source |
| :--- | :--- | :--- |
| **🏰 Floor 001: Town of Beginnings 3D & Boss Battle** | Flagship showcase: Black Iron Palace rose window, weathered masonry town & seasonal Christmas Market, East Pasture (4 residents, 3 quests), 13 PBR buildings & NPCs, 4× MSAA Contact AO + HDRI, 80k grass blades, town mobile dual-thumb controls & wall-avoiding camera, shared 71-clip rig v2.0.0 & `Switch!` vs. Illfang | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-001/)** · [Boss Fight](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-001/boss.html) · [`docs/demos/floor-001/`](./docs/demos/floor-001/) |
| **🌲 Floor 003: Forest of Wavering Mists 3D Prototype** | Interactive mist-memory forest, bronze & silencing bells, and mist waterfall exploration by `@BearTechnician` | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-003/)** · [`docs/demos/floor-003/`](./docs/demos/floor-003/) |
| **🍄 Floor 005: Karluin Sterile Ring & Labyrinth 3D (v0.6 / v0.7)** | By `@Dawnowo1101`: expanded 467 m overworld, dry limestone safe plaza, north fumigation gate steam, 3-band bioluminescent mycelium & standalone `labyrinth.html` (7×16 spore-mist maze + Mycelia Boss room) | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-005/)** · [Labyrinth & Boss](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-005/labyrinth.html) · [`docs/demos/floor-005/`](./docs/demos/floor-005/) |
| **🏟️ Floor 007: Casino & Monster Arena 3D + Boss** | By `@kttcat`: Santorini elevation, playable casino hall (Blackjack/Dice), Gallery, friendly animals, hydraulic arena floor, 3-camera `draw_calls` acceptance budget & HUD dirty-gating, and Aghyellr Boss fight | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-007/)** · [Gallery](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-007/gallery/) · [`docs/demos/floor-007/`](./docs/demos/floor-007/) |
| **🌬️ Floor 008: Windmill Plateau & Cloudsea Cliff 3D (v0.3)** | By `@tsengpo`: Lantai Town, thousand-sail windmill towers, Cloudsea Cliff & wind controller Sylvia — wind direction, gusts & leeward routes shape exploration | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-008/)** · [`docs/demos/floor-008/`](./docs/demos/floor-008/) |
| **🎋 Floor 010: Bamboo Forest & Samurai Castle 3D/2D** | By `@james941022`: *Stillness & Edge* branching story, Japanese bamboo trail, samurai keep, lock-on parry, minimap, saves, SoundForge SFX, new Kirito rig & live 3D/2D toggle | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-010/)** · [`docs/demos/floor-010/`](./docs/demos/floor-010/) |
| **🌊 Floor 015: Tidal Salt Gorge 3D World & Boss Fight** | By `@Lun8211`: circular-disc expanded 3D world, farm livestock/wheat fields & enterable mine/barrow hill, reworked waterfall & cliff camera, native resolution & dry interiors, 46-bone Kirito & SAO sword skills, 5/5 NPCs, Boss Battle, cross-tab save protection, mobile touch & bilingual EN/ZH | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-015/?lang=en)** · [Boss Fight](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-015/boss.html) · [`docs/demos/floor-015/`](./docs/demos/floor-015/) |
| **🌿 Floor 016: Wetwood Rainforest & Crocodile King 3D + Classic** | Rebuilt by `@isc777` (seed `@roblox01011`): flooded rainforest marsh, Veinwell Town on stilts & Floor Boss Crocodile King Kirik; preserves legacy world (`classic.html`) & Strike Hermit field-elite battle (`boss.html`) | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-016/?lang=en)** · [Classic World](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-016/classic.html) · [Hermit Fight](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-016/boss.html) · [`docs/demos/floor-016/`](./docs/demos/floor-016/) |
| **☀️ Floor 020: Sunlit Plains & Stone Circle 3D + 2D** | By `@SYZBZ`: Three.js 3D world (`3d.html`) & Canvas 2D build with real-time sundial shadow cycle, Meridian Camp / Sandlight Village scenes, heat pressure & Sundial Guardian Switch battle | **[▶️ 3D World](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-020/3d.html)** · [2D Entry](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-020/) · [`docs/demos/floor-020/`](./docs/demos/floor-020/) |
| **⛵ Floor 024: Panareze & Duel Island 3D World** | By `@YiShan8787`: freshwater lake archipelago & floating-bridge harbor story, playable Kirito/Asuna/Yuuki switching, full-floor map/goal markers/load retry, skill book & sword skill VFX, shops/smithy/brewing/minigames, group photo mode, winter fir & Boss fight (safe commission rewards) | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-024/)** · [`docs/demos/floor-024/`](./docs/demos/floor-024/) |
| **🩸 Floor 025: Fortress of the First Tragedy 3D Map (v0.1)** | By `@Complexcattt-1105`: smooth flyover across 8 spatial nodes, 4 weather states with wet reflections, animated NPCs & Boss telegraph preview, tactical HUD & procedural rain/wind | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-025/)** · [`docs/demos/floor-025/`](./docs/demos/floor-025/) |
| **🌳 Floor 026: Hill & Great Tree 3D** | By `@justatipfromthedeadsequoiatree`: 2-hour day cycle, 40 sheep & 6 goats following daily routes, sit-under-the-tree scene, eastern sinkhole warnings & climb-out escape, EN/ZH & reduce-flicker toggle (town interiors & combat not yet open) | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-026/?lang=en)** · [`docs/demos/floor-026/`](./docs/demos/floor-026/) |
| **🐉 Floor 027: Dragon-Sleep Valley & Ronbaru M4 True 3D (v39)** | By `@james941022`: Three.js r170 3D valley & lakeside town models (with 2D fallback), 120s/240s breathing cycle, vibration/heat gauges, 3 branches & Boss battle | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-027/)** · [`docs/demos/floor-027/`](./docs/demos/floor-027/) |
| **🐺 Floor 028: Wolf Plains 3D Scent & Wind Prototype** | By `@clktease`: grass/gravel/stream scent-trail physics, wind-flag weather clock, forest cabins & new NPCs, lightning storms, wolf pack AI, ZH/EN/JA switch & Boss fight (`boss.html`) | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-028/)** · [Boss Fight](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-028/boss.html) · [`docs/demos/floor-028/`](./docs/demos/floor-028/) |
| **🧊 Floor 029: Thin-Ice Lake & Moorwick 3D World (v0.30.0)** | By `@dick12339-arch`: full playable main quest through the Floor Boss, blue/white/grey ice & thaw-tick rules, Full-Lock Hall Boss fight & 35s preview, 29 beacons, 8-arch bridge, logbook/forging, 46-bone Kirito, touch controls & F030 flags | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-029/)** · [`docs/demos/floor-029/`](./docs/demos/floor-029/) |
| **☔ Floor 030: Tricampana Thirty Rain Bells 3D & Boss** | Pioneer draft by `@roblox01011` (reserved for `@Weiqueren`): rain-bell town 3D world, soundscape & Boss Hall | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-030/?lang=en)** · [Boss Hall](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-030/boss.html) · [`docs/demos/floor-030/`](./docs/demos/floor-030/) |
| **🏰 Floor 031: Greystone Village & Twin-Crest Citadel 3D World + 2D Map** | By `@angbp833-dotcom` (seed `@james941022`): walkable 3D world (Greystone Village, slums, lakefront Twin-Crest Citadel, Blackmist Forest & Mithril Valley), 13 interior rooms & 2 playable quests, plus `map.html` 2D interactive map | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-031/)** · [2D Map](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-031/map.html) · [`docs/demos/floor-031/`](./docs/demos/floor-031/) |
| **🌄 Floor 032: Cloud-Fall Vale Morning Market 3D + Mobile Map** | By `@CyberNovaPixelPulse`: Three.js r187 exploration trail, herb-roasted pear crafting, JST synced tower lighting, cross-floor `.sao.json` saves & dedicated `mobile/` full-map entry | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-032/?lang=en)** · [Mobile Map](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-032/mobile/) · [`docs/demos/floor-032/`](./docs/demos/floor-032/) |
| **🏹 Floor 034: Hunting Forest & Outpost Town 3D** | By `@jacky013579`: Three.js Outpost Town (243 zoned buildings, 5 Phase-2 hunting zones, forging, shared sky/SFX & drive/hunt routes), keeping 2D board at `board.html` | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-034/)** · [2D Board](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-034/board.html) · [`docs/demos/floor-034/`](./docs/demos/floor-034/) |
| **🌲 Floor 035: Forest of Wandering 3D Prototype** | By `@cccc4545` (seed `@roblox01011`): 36-zone 1-minute reshuffling forest, Drunk Apes, Old Jeff's map stall & *Nicholas the Renegade* holiday Boss (keyboard/mouse only; no town or save yet) | **[▶️ Play Prototype](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-035/)** · [`docs/demos/floor-035/`](./docs/demos/floor-035/) |
| **🏛️ Floor 038: Corycion Main City 3D Walkthrough + Terrain** | By `@hozircon`: contiguous walk from stone gate, mountain trail, farmlands & plains town into the cave, plus `m3.html` full-floor 3D terrain white-box (WIP; no NPCs, quests or combat) | **[▶️ City Walk](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-038/)** · [Terrain Map](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-038/m3.html) · [`docs/demos/floor-038/`](./docs/demos/floor-038/) |
| **⛓️ Floor 040: Jaileum Prison City 3D Prototype (v1.0.4)** | By `@chiaomao666`: 3D city exploration, 502 m field route, outdoor leveling, free flight, labyrinth HP sync & direct Boss Room entry | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-040/)** · [`docs/demos/floor-040/`](./docs/demos/floor-040/) |
| **🏖️ Floor 041: Eversummer Coast & Whitecat Town 3D** | Cinema-grade Contact AO & baked indirect light by `@michaelthwan`: 9 open districts, animated wind/water/smoke, shared model gallery, south suspension bridge & **Mio solo trial** | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-041/?lang=en)** · [Showcase](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-041/showcase.html) · [`docs/demos/floor-041/`](./docs/demos/floor-041/) |
| **🌸 Floor 043: Starbloom Fields & Lone Tower 3D Map & First Battle** | By `@waterdolphinkiller`: 34-camera tour across five-color flower fields & reworked five elemental vistas, Crown sinkhole & hatching preview, town life & 8 side quests; walk the town, take on Act 1 quests, and fight Spool Puppets and Crimson Shears with sword skills in the lilac meadow (in progress, floor boss not open yet) | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-043/)** · [`docs/demos/floor-043/`](./docs/demos/floor-043/) |
| **💧 Floor 045: Glass Water City 3D (v0.10.4)** | By `@KuoBoss`: 5.6 km full-floor exploration prototype, fly/walk modes, 9 branch roads, carved waterways & cascades, Upper City, UI-free photo mode & performance toggle | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-045/)** · [`docs/demos/floor-045/`](./docs/demos/floor-045/) |
| **🐢 Floor 046: Wordless Hall Reflection Battle 3D Boss Slice** | By `@olivervvvv`: standalone Three.js r187 realistic PBR courtyard, twin observation pavilions along elevated corridors & 3-phase *Wordless Stele · Bixi* Boss fight slice | **[▶️ Fight Boss](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-046/)** · [`docs/demos/floor-046/`](./docs/demos/floor-046/) |
| **🌸 Floor 047: Floria — City of Flowers 3D Prototype** | By `@jimmy77733` (seed `@roblox01011`): enterable town interiors & life mini-games, *Pneuma Flower* escort & original Boss battle | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-047/)** · [`docs/demos/floor-047/`](./docs/demos/floor-047/) |
| **🏮 Floor 049: The Duskway, Third-Person 3D World + Boss Fight** | Floor keeper `@dimon-kee`: LINK START login, 180-minute day cycle, 3.0 km free valley walking to the pass tower, 3 lantern states driving truss spiders, 4 NPCs, *Test Pane* side quest & 4-phase Dawncaller Boss. **Reads gameplay values live from `floors/floor-049/`**, so sealing data directly alters Boss patterns; uses shared Kirito rig, SAO HUD, bilingual UI & touch controls | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-049/)** · [`docs/demos/floor-049/`](./docs/demos/floor-049/) |
| **⚖️ Floor 052: Hanging Granaries 3D World (v0.15.0)** | By `@dick12339-arch`: dual-ending main quest & *Ironjaw* Boss, grain-sack ballast vs. 13s gusts, ledger/rubbings/live map, cableway, 46-bone Kirito, touch controls & cross-floor flags | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-052/)** · [`docs/demos/floor-052/`](./docs/demos/floor-052/) |
| **🐋 Floor 054: Starfin Night in Laurel City 3D Demo** | By `@jerry860416-del`: main quest & *Starfin Waltz* ball (plus `?scene=ball` shortcut), *Ast* lancer Boss, 4 side quests, flower crowns/cooking/group-photo album, EN/ZH & touch controls | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-054/)** · [Ball Shortcut](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-054/?scene=ball) · [`docs/demos/floor-054/`](./docs/demos/floor-054/) |
| **🛡️ Floor 055: Grandzam — Steel City 3D Prototype** | By `@jimmy77733` (seed `@roblox01011`): KoB HQ, enterable buildings, snowy peak White Dragon X'rphan & Labyrinth Boss battle | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-055/)** · [`docs/demos/floor-055/`](./docs/demos/floor-055/) |
| **🪨 Floor 056: Pani Village 3D World** | By `@jimmy77733`: cliff-carved village, enterable buildings, giant tree spiral walkway, lullaby-reactive Geocrawler, 13 NPCs & Labyrinth Boss | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-056/)** · [`docs/demos/floor-056/`](./docs/demos/floor-056/) |
| **🌫️ Floor 058: Glass-Tide Citadel & Mirror Lake 3D** | By `@dominickwan1025`: ebb mirror lake vs. flood dense fog (2.0 m) & slippery stone bridge physics, noon/dusk/night modes, bell-tower valve, PvP ambushes & Boss unlock flow | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-058/)** · [`docs/demos/floor-058/`](./docs/demos/floor-058/) |
| **🌬️ Floor 059: Danac & Wind Plateau 3D World + Boss** | By `@andyy0216`: 14 half-timbered buildings, 8 rotating cold-steel windmills, 55,000 GPU grass blades, 4 rigged PBR NPCs, 3 weather presets & Floor Boss battle (`boss.html`) | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-059/)** · [Boss Fight](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-059/boss.html) · [`docs/demos/floor-059/`](./docs/demos/floor-059/) |
| **🧱 Floor 060: Dreamwright City 3D Building Prototype** | By `@rg147258`: interactive story/town-building modes paired with a custom zero-dependency native WebGL 2 3D street walkthrough | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-060/)** · [`docs/demos/floor-060/`](./docs/demos/floor-060/) |
| **🏯 Floor 061: Selmburg, the Lake Castle 3D Build (WIP)** | By `@yijye`: anime & artbook-referenced 3D layout of Selmburg & Asuna's home with walk/fly navigation and minimap; **Floor Boss fight now playable**, rebuilt Teleport Gate Plaza, log cabin, labyrinth/conifer/8 islets, detailed Yuuki & externalized assets (still actively in progress) | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-061/)** · [`docs/demos/floor-061/`](./docs/demos/floor-061/) |
| **🔔 Floor 068: Dolvarren 3D Prototype (Twin Bells + Combat)** | By `@5000user5000`: stained-glass plaza, subterranean chapel & shaft inscriptions; ring Birth & Rest bells to lower the bridge, plus ash-hound encounters, stele-rubbing side quest, auto lock-on & EN/ZH | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-068/?lang=en)** · [`docs/demos/floor-068/`](./docs/demos/floor-068/) |
| **❄️ Floor 069: Hall of Fallen Arms 3D Walkthrough (v0.2)** | By `@luckystar7810`: walkable 3.2 km glacier floor with Hearthcore & floating core stone, 4 weapon-sealed Everfrost pillars, white-pine maze, ice ravine & Sleeping Lake (exploration only; no combat/quests yet) | **[▶️ Walk Floor](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-069/)** · [`docs/demos/floor-069/`](./docs/demos/floor-069/) |
| **📚 Floor 073: Spire of Echoes 3D Prototype (v0.1)** | By `@Themaximum929`: WebGL 2 Whisper Market & Corridor of Truth scene, procedural soundscape & dual-mode (optional LLM) dialogue riddle engine | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-073/)** · [`docs/demos/floor-073/`](./docs/demos/floor-073/) |
| **🗝️ Floor 074: Kamdet 3D Prototype + Full World (v0.2.0)** | By `@waqas86812`: two 3D entries — `floor-074/` supply street & *The Amber Key* inn prototype (`v0.2.0-alpha.3`), plus `world/` 2,700 m third-person 3D world with Kirito/Asuna/Yuuki switching, 4 quests & sword skills | **[▶️ Full 3D World](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-074/world/?lang=en)** · [Inn Prototype](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-074/?lang=en) · [`docs/demos/floor-074/`](./docs/demos/floor-074/) |
| **⚡ Floor 076: Arcturia 3D World (v3.42)** | First live F76–F99 upper-tier 3D world by `@STYATSD`: 90s arc-stream light bands, floating-island pipe labyrinth, crystal cave, steam columns & animated idle NPC quests, polished hit-window/soft-lock/dodge-cancel combat, flagship/arena modeling (move banners + half-HP visuals) & Boss fight | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-076/)** · [`docs/demos/floor-076/`](./docs/demos/floor-076/) |
| **☁️ Floor 080: Cloudbreak Point 3D Cinema & Survival (v0.14)** | By `@jeffery0103`: photorealistic rendering, CC0 props, Ember Hall interior, cold/wind survival simulation, volumetric clouds, shared mobile Touch HUD & LINK START login | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-080/)** · [`docs/demos/floor-080/`](./docs/demos/floor-080/) |
| **⭐ Floor 084: Astral Steel Citadel 3D Action RPG** | Upper-tier standalone 3D action RPG by `@Angus20030` (Three.js WebGPU/TSL + Rapier3D): mirror/counterweight puzzles, brass bridge wayfinding, live day/night weather & rain audio, keeper avatar model, permadeath option, Switch & 5-phase Floor Boss | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-084/)** · [`docs/demos/floor-084/`](./docs/demos/floor-084/) |
| **💧 Floor 085: Nidrat & Clearflow Grotto 3D Demo (v0.3)** | By `@YiShan8787`: full-floor 3D demo covering Nidrat Town, 5 wild zones, Clearflow Grotto & Three-Headed Vortex Boss intro, switchable Kirito/Asuna/Yuuki, roll/ult cut-in, elites & goal markers, zoomable floor map, auto load retry, -1/3 texture memory & mobile-optimized models | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-085/)** · [`docs/demos/floor-085/`](./docs/demos/floor-085/) |
| **🏛️ Floor 087: Silverscour & Folded-Steel Sanctuary 3D Showcase** | By `@momo4091`: first/third-person walkable showcase from Silvernest Town across the stone bridge & plains to the sanctuary & Garden of Purity; mobile & gamepad support (exploration only, no combat) | **[▶️ Walk Showcase](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-087/?lang=en)** · [`docs/demos/floor-087/`](./docs/demos/floor-087/) |
| **🕰️ Floor 090: Celestial Corridor 1:1 3D World (v5.8)** | Final-ten outpost by `@tommykm`: towering eccentric cold-steel megaclock & 12s pendulum, terraced Lamplight Corridor mountain town, Starspark Tavern, cantilevered marble gallery overlooking 89 floors, roofless sword mound & 224 local SFX/BGM files | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-090/)** · [`docs/demos/floor-090/`](./docs/demos/floor-090/) |
| **🌸 Floor 093: Undawned Sakura Court & Oathkeep City 3D 4-Map Build** | By `@NatsusakaCalice`: Three.js r187 4 interconnected maps (Oathkeep City, Cherry Avenue, Sakura Mountain & Boss fight), playable Chapter 1 (Airi at North Gate, Oath & 3-sword tutorial), sakura-petal Boss wings, Spec v1.0, 2 AI party members, bilingual EN/ZH & desktop + mobile touch | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-093/?lang=en)** · [`docs/demos/floor-093/`](./docs/demos/floor-093/) |
| **🌙 Floor 095: Beneath the Starry Sea and Bright Moon 3D Prototype** | By `@ABSDEATH`: 1.30 km prototype with a shared water ground, a stone Colosseum wall, anime Kirito, flight / third-person / first-person views, and shared login, menu, quest, shop and save. The designed desert, snow mountain, forest, city, monsters and bosses are not placed yet | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-095/)** · [`docs/demos/floor-095/`](./docs/demos/floor-095/) |

<details>
<summary>🧪 Expand 1 Pure 2D Data-Driven Mechanic Prototype (F011 Bridge Load Physics)</summary>

| 2D Prototype | Highlights | Play / Source |
| :--- | :--- | :--- |
| **🌉 Floor 011: Steel Bridge Valley Load-Physics Demo** | Interactive suspension-bridge tilt (`3°/6°/9°` at `60%/80%/100%` load) & single-person maintenance catwalk simulator by `@james941022` | **[▶️ Play Now](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-011/)** · [`docs/demos/floor-011/`](./docs/demos/floor-011/) |

</details>

| Developer Hub & Shared Tower-Wide Labs (6) + Text Engine | Description | Launch / Source |
| :--- | :--- | :--- |
| **🛠️ Build Your Own Floor & Shared 3D Library** | Claim a blank floor (including open F76–F99!), reuse **48 cross-floor full-color / animated PBR models (`88.96 MB`) + 22 Floor 001 base assets (38 `.glb` files incl. `_lite`/`_phone` variants, 86 shared `.glb` total)** & lighting modules | **[⚔️ Claim Floor](https://github.com/waterdolphinkiller/sao-100-floors/issues/new?template=floor-claim.yml)** · **[💬 Discord](https://discord.gg/B5aDevWKFs)** · **[🎨 3D Asset Registry](./assets/README.md)** · **[🧊 PBR Model Web Catalog](https://waterdolphinkiller.github.io/sao-100-floors/shared/models/)** · **[📢 Builder Hub #150](https://github.com/waterdolphinkiller/sao-100-floors/discussions/150)** |
| **🌌 Sky Lab (v0.3) & Near-Weather Demo** | Shared Aincrad Sky `v0.3`: real-time JST tower clock, seasons, eclipses, transformed BSC5 stars, meteor showers & reduce-flicker mode; plus `near-weather` close-range snow, rain & lens-droplet demo | **[▶️ Open Sky Lab](https://waterdolphinkiller.github.io/sao-100-floors/demos/sky-lab/)** · **[❄️ Near-Weather Demo](https://waterdolphinkiller.github.io/sao-100-floors/shared/near-weather/)** · [`docs/shared/sky/`](./docs/shared/sky/README.md) |
| **🗡️ Kirito Multi-Form 3D Avatar Lab (v2.0.0) & Motion Library** | Cross-floor 46-bone avatar & **71-clip animation pack**, 8 shared weapons, forearm Paladin Shield, crystals, ACAL/Hitstop inspector, Standard **65-bone Blender rig template & 6 poses** (`#668`) & searchable motion catalog (`library.html`) | **[▶️ Open Avatar Lab](https://waterdolphinkiller.github.io/sao-100-floors/shared/avatar/)** · **[📖 Motion Library](https://waterdolphinkiller.github.io/sao-100-floors/shared/avatar/library.html)** · [`docs/shared/avatar/`](./docs/shared/avatar/README.md) |
| **🦎 ACL Creature Library & 3D Preview Lab** | Tower-wide monster, animal & Boss design catalog (`v0.2.0`, **81 registered assets**), animation previews, floor starter-pack downloads & 3D preview sandbox (`preview.html`) | **[▶️ Open ACL Catalog](https://waterdolphinkiller.github.io/sao-100-floors/creature-library/)** · **[🧪 3D Preview](https://waterdolphinkiller.github.io/sao-100-floors/creature-library/preview.html)** · [`docs/creature-library/`](./docs/creature-library/README.md) |
| **📱 Shared Menu UI & Touch HUD Lab** | Native system menu (6 buttons + 19 SVG icons), RFC-0004 dual-thumb Touch HUD prototype (`aincrad-hud`) & 3-line `LINK START` login sequence | **[Menu Preview](https://waterdolphinkiller.github.io/sao-100-floors/shared/aincrad-ui/)** · **[Touch HUD Lab](https://waterdolphinkiller.github.io/sao-100-floors/shared/aincrad-hud/)** · **[LINK START Demo](https://waterdolphinkiller.github.io/sao-100-floors/shared/link-start-demo.html)** · [`docs/shared/aincrad-ui/`](./docs/shared/aincrad-ui/README.md) |
| **🏛️ RFC-0011 Aincrad Tower Shell (Experimental Prototype)** | Isolated Phase-1 shell prototype for unified floor mounting, single login, shared menu/input & floor switching (experimental — standalone `demos/floor-XXX/` URLs stay unchanged) | **[▶️ Open Shell Prototype](https://waterdolphinkiller.github.io/sao-100-floors/shared/shell/)** · [`docs/shared/shell/`](./docs/shared/shell/README.md) |
| **⚡ Link Start Text-Dive Engine** | `@HentaiP`'s deterministic Python engine ("engine computes world state, LLM only narrates") loading **75 floor directories** (now evolved into `The Seed` Python SDK) | **[📂 Engine & Play Guide](./prototypes/link-start/README.md)** · [`systems/cardinal/`](./systems/cardinal/README.md) |

---

## 🎬 36-Second Official 3D Showcase Trailer (F026 → 041 → 043 → 061 → 015 → 090)

<p align="center">
  <a href="https://github.com/waterdolphinkiller/sao-100-floors/raw/main/.github/sao-100-floors-trailer.mp4">
    <img src="./.github/sao-100-floors-trailer.webp" alt="SAO 100 Floors 36s Official 3D Showcase Trailer" width="100%" />
  </a>
</p>

<p align="center">
  ▶️ <a href="https://github.com/waterdolphinkiller/sao-100-floors/raw/main/.github/sao-100-floors-trailer.mp4"><b>Watch / Download 720p HD 36s MP4 with Audio (sao-100-floors-trailer.mp4)</b><br/>
  <sub>Music: "Strength of the Titans" — Kevin MacLeod (<a href="https://incompetech.com/">incompetech.com</a>) · CC BY 4.0</sub></a>
</p>

---

## 🏰 Vision

Building just another traditional keyboard-and-mouse MMO misses the dream of the floating steel castle. Instead of rushing into a shallow tech demo, **Phase 0 & Phase 1 focus on everything that is NOT blocked by future FullDive hardware**:

- 📜 **Stories & Quests**: Main story arcs, frontline clearing campaigns, side quests, guild conflicts, and daily life stories.
- 🧑‍🎨 **Characters & AI NPCs**: Frontline players, crafters, merchants, original fan characters, and structured AI NPC persona cards.
- 👹 **Bosses & Ecosystems**: Floor 1–100 Boss mechanics, multi-phase patterns, weaknesses, Last Attack bonuses, and field monster food chains.
- ⚔️ **Skills System**: Magic-free Sword Skills, weapon masteries, and non-combat life skills (smithing, cooking, fishing, intel).
- 🗺️ **Maps & Architecture**: Scale calculations per floor, towns, labyrinths, field biomes, and hidden dungeons.
- 🌦️ **Full-Sensory Environment Specs**: Structured parameters designed for future sensory simulation engines — wind, temperature, humidity, atmospheric pressure, scents, surface textures, lighting, and soundscapes.
- 🎵 **Music & Soundscapes**: Town BGMs, dungeon ambiences, boss battle orchestration briefs, open-license audio/MIDI, and AI music prompts.

---

## 🏛️ 100-Floor Unified Design Bibles (Read Before Building)

Designing 100 unique floors that still feel like **one cohesive floating castle** is harder than coding. Seven authoritative bibles keep global contributors and AI tools aligned:

- [**10 Vertical Strata Master Bible**](./lore/STRATA_BIBLE.md): Divides Floors 1–100 into 10 Acts (climate, architectural language, 10%→100% steel visibility) and a 20:50:30 Hero/Signature/Transition pacing model.
- [**Global Progression & Material Curve**](./systems/progression-curve.yaml): Unified F01–F100 level bands, Boss HP bars, metallurgy ladder, and Col economy baselines.
- [**Cross-Floor Story Threads**](./lore/CROSS_FLOOR_THREADS.md): Shared relay arcs (legendary forged blades, inter-floor merchant caravans, Floors 76–100 clearing chronicles).
- [**Narrative Craft Standard & Upgrade Challenge**](./lore/NARRATIVE_CRAFT_STANDARD.md): Frontier multi-agent narrative engineering SOP + 6-dimension rubric + **`[Upgrade Challenge]` evolution rule** so stronger craft can upgrade weaker drafts into Canon v2.0 while honoring pioneers.
- [**3D Art Direction & Photorealistic PBR Bible**](./ART_DIRECTION_BIBLE.md): Locks unified 1m scale, semi-realistic anime-cinema aesthetic, and AI 3D style lock prompts across all 100 floors.
- [**Web 3D Tech Stack & Visual Effects Manual**](./TECH_STACK_AND_ENGINE_MANUAL.md): Production-proven Three.js rendering recipes (including Floor 041's 4× MSAA Contact AO cinema lighting, procedural vertex-baked steel, Floor 001's shared LINK START login & 46-bone mocap locomotion, and Floor 080's WebGL2 volumetric clouds).
- [**Aincrad Gold Standard — AAA Game Completion Spec**](./AINCRAD_GOLD_STANDARD.md): Five-tier craft ladder separating Spec Complete (`🔵`) from True Playable 3D Gold (`🟢`) via 8 strict game-engineering pillars (real physics & zero clipping, cinema PBR & Contact AO, spatial acoustics, humanoid locomotion blending, swept-hitbox multi-phase Boss combat, 60 FPS & dual human playtest sign-off).

---

## 🔓 Open Governance (Anyone Can Edit the Plan!)

This repository is community-driven. **Even the roadmap is open to Pull Requests:**

- **Want to change the roadmap or architecture?** Open an issue or submit a Pull Request modifying [`ROADMAP.md`](./ROADMAP.md) or adding an RFC under [`rfcs/`](./rfcs/).
- **Want to adopt a floor?** Check [`floors/INDEX.md`](./floors/INDEX.md), pick an open floor, and open a **Floor Claim** issue.
- **Want to contribute in English?** Although Chinese is the primary discussion language, **English PRs, translations, and floor contributions are warmly welcomed!** Start with the [English contributing guide](./CONTRIBUTING.en.md).

---

## 🏅 Contributor Honours & Live Feedback (You Get More Than a Merged Diff!)

Every player who helps build receives Aincrad-flavoured ceremony and visual feedback (full details in [`docs/REWARDS.md`](./docs/REWARDS.md)):

- 🗿 **Your Name Carved on the Monument of Life, Black Iron Palace**: Your first merged PR permanently engraves you into [`MONUMENT_OF_BUILDERS.md`](./MONUMENT_OF_BUILDERS.md).
- 🏰 **Floor Keeper Naming Rights & a Resident NPC**: Build out a floor and you keep permanent credit for it — and **your own original character becomes a resident NPC in that floor's main town**!
- 🏆 **Last Attack Bonus**: Land the final key PR that lights a floor up as `🟢 Complete` and the LA honour for that floor is yours alone.
- 🪪 **Your Own SAO Player Status Card (SVG)**: An auto-generated NerveGear status card you can drop straight into your GitHub profile.
- ⚡ **SAO System Announcement Bot + Live Tower Lighting**: Opening an issue, raising a PR, or getting one merged triggers a NerveGear system broadcast and lights your floor on the [**Interactive 100-Floor Tower**](https://waterdolphinkiller.github.io/sao-100-floors/) in real time!

<p align="center">
  <a href="./docs/REWARDS.md">
    <img src="./docs/cards/waterdolphinkiller.svg" alt="SAO 100 Floors Player Card Example" width="520" />
  </a>
</p>

### 🛡️ Cardinal Council — Core Maintainers & Domain Stewards

> Auto-synced from [`MAINTAINERS.md`](./MAINTAINERS.md), [`rfcs/`](./rfcs/), `floors/` pioneer credits, and the [`tools/ledger/`](./tools/ledger/) contribution ledger. Click to explore the full [`MONUMENT_OF_BUILDERS.md`](./MONUMENT_OF_BUILDERS.md).

<p align="center">
  <a href="./MONUMENT_OF_BUILDERS.md">
    <img src="https://waterdolphinkiller.github.io/sao-100-floors/cards/core-council.svg" alt="SAO 100 Floors Cardinal Council" width="900" />
  </a>
</p>

---

## 📂 Repository Structure (full breakdown in [`ARCHITECTURE.md`](./ARCHITECTURE.md))

```text
sao-100-floors/
├── ARCHITECTURE.md           # 🌐 Full game architecture + "shared vs per-floor" file ownership map
├── README.md / .en.md / .ja.md # Traditional Chinese / English / Japanese front pages
├── ROADMAP.md                # Living document: the dev plan, editable by community PR
├── CONTRIBUTING.md           # How to join, PR conventions, the Floor Keeper system (see also CONTRIBUTING.en.md)
├── AGENTS.md                 # AI-agent coding rules, ACL & shared-system integration policy
├── MAINTAINERS.md            # Authoritative Active Maintainers & Domain Stewards roster
├── AI_COLLABORATION.md       # AI-assisted co-creation and quality-control guidelines
├── PLAY_WITH_AI.md           # 🎮 Link Start! Guide to diving in with a live AI session
├── MONUMENT_OF_BUILDERS.md   # 🗿 Black Iron Palace — Monument of Life for builders
├── compose.yaml              # Local Docker preview setup
├── world-pack.yaml           # The Seed World-Pack #001 manifest
├── prototypes/               # Link Start text-dive engine and experimental prototypes
├── rfcs/                     # Proposals for major architecture and roadmap changes (RFCs)
├── lore/                     # 🌐 World charter, 10-Act master bible, chronicles, cross-floor threads, craft standard, conflict policy
├── systems/                  # 🌐 Game systems shared server-wide
│   ├── progression-curve.yaml#   Unified F01–F100 numbers, Boss HP bars, metallurgy and economy curves
│   ├── cardinal/             #   Cardinal core systems (sensory bus, ecological balance, NerveGear HUD)
│   ├── combat/               #   SAO core combat laws (sword-skill post-motion, Switch, parry, safe zones, orange/red players)
│   ├── skills/               #   Skill library (limited slots, 0–1000 proficiency, sword skills and life skills)
│   ├── items/                #   Equipment durability/upgrade, crystal system, ores and cooking library
│   ├── bosses/               #   Boss design standards and difficulty curve
│   ├── characters/           #   Cross-floor characters and AI NPC persona card conventions
│   └── guilds/               #   Cross-floor guild and faction archive (KoB / DKB / ALS / original guilds)
├── floors/                   # 🏰 One folder per floor, 1–100, each managed independently
│   ├── INDEX.md              #   100-floor progress overview and claim table
│   └── floor-XXX/            #   README / boss / environment.yaml / audio + quests / npcs / rumors
├── audio/                    # 🌐 Shared audio library (sfx/ common effects + bgm/ tower-wide themes)
├── assets/                   # 🌐 Hosting conventions for lightweight visual, map and 3D assets
├── templates/                # 9 ready-to-use standard templates (floor/script/boss/character/skill/equipment/guild/environment/music)
├── scripts/                  # ⚙️ MIT-licensed automation (validation, site build, Monument sync, 4-tier status card minting)
└── docs/                     # 🌐 The 3D cinematic interactive observatory site (GitHub Pages, trilingual ZH/EN/JA)
```

---

## 🚀 Join the Build in 5 Minutes

```bash
# 1. Fork and clone the repository
git clone https://github.com/waterdolphinkiller/sao-100-floors.git
cd sao-100-floors

# 2. Open the 100-floor index and pick a floor or system to build
#    Use floors/floor-001/ as the reference sample and templates/ for the templates

# 3. Optional: preview locally (requires Docker) at http://127.0.0.1:8000/, Ctrl+C to stop
docker compose up
# While developing, use this instead: the browser updates when you save
docker compose up dev

# 4. Run the local format check
python scripts/validate_floors.py

# 5. Open a Pull Request and let builders worldwide review it!
```

---

## ⚖️ Non-Commercial Fan Project Disclaimer

This is an **unofficial, strictly non-commercial, open-source fan worldbuilding project**.

- *Sword Art Online* and all associated official trademarks and copyrights belong to **Reki Kawahara**, **KADOKAWA / ASCII Media Works**, and **SAO Project**.
- Do **NOT** upload ripped official game assets, anime footage, commercial OST tracks, or copyrighted third-party materials.

## 📜 Dual License

- **Creative Content** (lore, scripts, characters, bosses, maps, sensory environment specs, art, music): [**CC BY-SA 4.0**](./LICENSE-CONTENT)
- **Code, Schemas & Tools** (`scripts/`, validators, future engine adapters): [**MIT License**](./LICENSE-CODE)
