---
floor: 3
name_zh: "第 3 層：迷霧森林與巨樹之城茲姆福特"
name_en: "Floor 3: Zumfut & the Forest of Wavering Mists"
status: "review"
floor_keeper: "@BearTechnician"
canon_anchor: true
strata_act: 1
floor_tier: "signature"
signature_hook: "The mist holds a grudge — the fog of the Forest of Wavering Mists flows back after every fight and swallows the path you just walked"
diameter_km: 9.8
recommended_level: "14-20"
biome: "Ancient giant trees across the whole floor, a fog-drowned southern forest, a town carved inside hollowed giant baobabs, elven strongholds"
canon_sources: ["SAO Progressive light novel Vol. 2, *Concerto of Black and White*", "SAO Progressive manga (corresponding volumes)"]
ai_assisted: true
ai_role: "Human floor keeper set the direction (faithful to the original work); AI assisted with source checking, extension writing, numeric alignment, music, and this English translation, reviewed by the keeper"
human_curator: "@BearTechnician"
---

# Floor 3: Zumfut & the Forest of Wavering Mists (English Edition)

> [繁體中文主頁](./README.md) | [🎮 3D quest demo](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-003/) | [Design Spec](./design-spec.yaml) | [Floor Boss](./boss.md) | [Field Boss](./field-boss.md) | [Dessel](./dessel.md) | [Sensory Environment](./environment.yaml) | [Audio](./audio.md) | [Canon Notes & Rumors](./rumors/canon-and-rumors.md)

> The wind on Floor 2 was dry; the air on Floor 3 is wet. Climb the steps by the Teleport Gate and look up — there is no sky. Ancient trees dozens of meters tall cut the sky dome into scattered flecks of light, and moss steams at your feet. To the south, the whole forest lies sunk in milk-white fog, as if something were holding its breath.

| Zumfut, City of Giant Trees | The Mist Forest and a Marker Bell |
| :---: | :---: |
| ![Zumfut: three hollowed giant baobabs](./assets/01-zumfut-tree-city.jpg) | ![The mist forest: a marker bell and a spider's shadow](./assets/02-wavering-mists-bells.jpg) |
| **The Mist Edge of the Dark Elf Camp** | **Floor Boss: Nerius the Evil Treant** |
| ![Dark elf camp: tents and graves behind a wall of fog](./assets/03-dark-elf-camp-mist-edge.jpg) | ![Nerius: an evil treant wrapped around a steel pillar, poison mist on the floor](./assets/04-nerius-evil-treant.jpg) |

> Concept art is original to this project, generated with FLUX.1 [schnell] (Apache-2.0) from this floor's spec with the [`ART_DIRECTION_BIBLE.md`](../../ART_DIRECTION_BIBLE.md) style lock, and curated by the keeper. It is mood reference only — **not official art from the original work**.

---

## 0. Canon vs. Extension

⭐ marks facts established by the original work (SAO Progressive). Changing them is Tier 3. Everything else is this project's extension (Tier 2 additions welcome).

| Category | ⭐ Established by the original work | This project's extension |
| :--- | :--- | :--- |
| Terrain | Ancient giant trees cover the floor; the south is the fog-bound **Forest of Wavering Mists**; mountains separate the northern labyrinth area from the south, and a field boss guards the pass | Mist cycle and density numbers, forest district names, the steel visual anchor |
| Main town | **Zumfut**, northeast of the Forest of Wavering Mists, built inside three hollowed giant baobabs carved into up to twenty floors; it has an assembly plaza where strategy meetings are held | What each tree is for; the rope lifts inside the trunks |
| Settlement | **Dessel**, the town closest to the labyrinth | Dessel's look, NPCs and shops — see [`dessel.md`](./dessel.md) |
| Elven bases | Dark elf base at the forest's south end, forest elf base at the north end, both instanced; **the dark elf base can only be reached through the mist**; the forest elf camp vanishes after its quest and reappears at a random spot; the Western and Eastern Spirit Trees are teleport points usable only by dark elves and forest elves respectively | Sensory detail inside the bases |
| Campaign | **The Elf War**: players must side with the forest elves or the dark elves and **cannot switch**; the campaign runs to Floor 9. Chapter 1, *The Jade Key*, opens with a duel between a Forest Elven Hallowed Knight and the dark elf knight Kizmel — in the beta the forest elf always won; in the release, player intervention changed the outcome | How the war colors the mood inside Zumfut |
| Guilds | Guilds in Aincrad can only be founded after a specific Floor 3 quest; Lind's Dragon Knights Brigade (DKB) and Kibaou's Aincrad Liberation Squad (ALS) form here; the ALS founding quest goes into the Queen Spider's cave | The long-term social effect of guilds on the town |
| Dungeon | The Queen Spider's Nest: a public dungeon at a random location with Thicket Spiders; its boss Nephila Regina respawns no sooner than every three hours and drops the Queen Spider's Poison Fang | Sensory and ecological design of the nest; the queen's moves and numbers |
| Floor boss | **Nerius the Evil Treant**; the release version gained a wide-area poison attack the beta did not have — see [`boss.md`](./boss.md) | Arena, move set, formation |
| Timeline | Floor 3 opened in mid-December 2022 and was cleared on December 21 | — |

> ⚠️ Most Chinese names are provisional; [`rumors/canon-and-rumors.md`](./rumors/canon-and-rumors.md) tracks which ones have been checked. Corrections from readers who know the original are welcome as Tier 1 edits.

---

## 1. Map & Spatial Layout

### Signature hook: the mist holds a grudge
Per [`STRATA_BIBLE.md`](../../lore/STRATA_BIBLE.md), Floor 3 is a Signature floor that commits to one unforgettable experience:

- ⭐ In the original work, the fog of the Forest of Wavering Mists closes back in after a fight.
- **Extension**: this project makes that the core of the whole floor — **the mist is terrain, not weather**.
  - Normal visibility is about 15–25 m. Fighting stirs the fog apart for a while; about 20 s after combat ends it flows back in and the path you could just see disappears again.
  - Fog swallows sound and scrambles direction, so players navigate by **which side of the bark the moss grows on, the sound of water, and smell**.
  - It is not magic but a system environment effect: density is driven by forest-floor humidity and wind speed, and can be observed, predicted, and used (see the *Bells in the Mist* quest).

### Main town: Zumfut
- ⭐ Three hollowed giant baobabs, up to about twenty floors inside each trunk.
- **Extension — districts**:
  - **East tree, "Gate Tree"**: the root hall holds the Teleport Gate and the assembly plaza where strategy meetings are held.
  - **North tree, "Crafters' Tree"**: smiths, carpenters, and leatherworkers spiral up the inner trunk wall; forge smoke vents through a natural crack at the top.
  - **West tree, "Travelers' Tree"**: inns and taverns; the higher the room, the higher the price — the top rooms look out over a sea of canopy.
  - **Rope bridges** link the three trees at the 8th and 15th floors.
  - **Lift baskets**: rope baskets hauled by NPCs move up and down the hollow trunks; 5 Col per ride, with queues in peak season.
- **Outer rim — the Southern Mist Fall** (world-charter rim experience): the south end of the mist forest is the edge of the floor. The fog spills over a moss-covered steel railing and pours slowly into the sea of clouds below like a waterfall; at the railing you can hear wind humming through the outboard truss.
- **Steel visual anchor** (required by STRATA_BIBLE): the lookout at the top of the east tree is the only place on the floor with a full view of Floor 4's underside — through gaps in the canopy you can see a row of giant rivets set into the bedrock, as if the sky itself had been nailed together.

### Settlements and bases
- ⭐ **Dessel**: the town closest to the labyrinth. Extension: north of the mountains, built in a clearing cut out of the forest — the only place on the floor where you can see the sky dome directly; the clearing group makes its last resupply here. Its look, residents and shops are in [`dessel.md`](./dessel.md) (Chinese).
- ⭐ **Dark elf base** (south end of the forest) and ⭐ **forest elf base** (north end): both instanced; different players see their own versions at the same time.
- ⭐ **The Queen Spider's Nest**: a cave at a random location.

### Labyrinth
- In the north, separated from the southern forest by mountains. Extension: from outside it looks like a petrified giant tree; inside, the corridors are woven from roots that grow thicker the deeper you go, until in the boss room they wrap around a riveted steel pillar that runs through the floor.

```text
                  [Floor 3 Labyrinth (petrified giant tree)] ──> [Boss room]
                              ▲
                          [Dessel]
                              ▲
                 ════ Northern mountains ═══[Pass: field boss]═══
                              ▲
   [Forest elf base (north end)] ─┤
                              │
   [Zumfut (northeast)] ──────┼──(Mist-edge path)── [Queen Spider's Nest (random)]
                              │
                    ░░░ Forest of Wavering Mists ░░░ (fog flows back after combat)
                              │
                    [Dark elf base (south end, reachable only through the mist)]
```

> Relative positions of Zumfut, Dessel, the mountains, and the elven bases follow the original; bridge heights, lifts, the petrified-tree labyrinth, and the steel anchor are this project's extension.

---

## 2. Main Arc & Quests

### Main arc: *Concerto of Black and White* (⭐ canon anchor)
- **The weight of choosing**: Floor 3 is the first time the game hands players an irreversible choice. Once you pick a side in the Elf War you cannot switch, and the choice follows you to Floor 9.
- **Beta memories fail again**: the dark elf knight who was fated to die in the beta survives in the release because players intervene. For beta testers, it is the first proof that NPC fates in this world can be rewritten.
- **The guild era begins**: DKB and ALS form here, and the clearing group changes from ad-hoc parties into two guilds competing for the right to lead.
- **Undercurrent**: a former beta tester in a mail coif who switches between a one-handed sword and an axe (Morte) hovers around both guilds, tries to stop others from finishing the Elf War quest, and even blocks them with a duel (it ends in a draw). Later in the original work it is stated outright that this was an attempt to kill through a duel — outside the safe zones, the front line sees killing intent disguised by system rules for the first time.

### Quest modules (`quests/`, with World Flag state machines)

| Quest | Type | Source | Core choice and its cost |
| :--- | :--- | :--- | :--- |
| [*The Jade Key: Two Knights in the Mist*](./quests/quest-jade-key-two-knights.md) | Main campaign | ⭐ canon anchor + extension | Side with the dark elves or the forest elves; **cannot be changed**, affects Floors 4–9 |
| [*Proof of a Guild*](./quests/quest-guild-charter.md) | Guild conflict | ⭐ canon anchor + extension | Race the Liberation Squad into the Queen Spider's cave, or share nest intel to go in together |
| [*Bells in the Mist*](./quests/quest-mist-bells.md) | Side quest | Original | Bronze bells that carry far but draw spiders, or muffled bells that carry less but stay safe |
| [*The Rope-Puller's Last Haul*](./quests/quest-last-pull.md) | Side quest | Original | Build the old rope-puller a counterweight, or take his shifts to save his job |

> Flag links between quests: `flag_f003_elfwar_side_*` decides whether Kizmel appears in *Proof of a Guild*; *Bells in the Mist* rewrites the forest soundscape; *The Rope-Puller's Last Haul* rewrites Zumfut's lift fare and town soundscape.

---

## 3. Characters

- ⭐ **Kizmel**: a dark elf knight. Her sister Tilnel was killed the month before. Whether she lives diverges between beta and release; she is the core NPC of the whole Elf War. → [Persona card (canon facts only)](./npcs/npc-kizmel.md)
- ⭐ **Lind**: leader of the DKB, who took over after Diavel's death.
- ⭐ **Kibaou**: leader of the ALS.
- ⭐ **Morte**: a former beta tester who joins the DKB yet hovers around both guilds.
- **Owen (original; quest resident, also sells mist-edge survey maps)**: an old cartographer in Zumfut's Crafters' Tree who gives *Bells in the Mist*. → [Persona card](./npcs/npc-owen-cartographer.md)
- **Ram and Tor, the lift rope-pullers (original)**: two brothers in the west tree who have hauled rope all their lives and can tell how much gear a passenger carries from the weight on the rope. → [Ram's persona card](./npcs/npc-ram-ropepuller.md)
- **Matilda, Dessel's quartermaster (original)**: the last resupply stop; she sells only what you need if you're going to win. → [Persona card](./npcs/npc-matilda-dessel.md)
- **Dessel's other residents (original, functional NPCs)**: Hob the night watch, Wren the mender, Isk the lookout and Toma the porter. → [Settlement file](./dessel.md)

---

## 4. Ecosystem & Floor Boss

| Area | Monster | Level band | Ecological role | Source |
| :--- | :--- | :---: | :--- | :--- |
| Mist forest | Thicket Spider | 13–16 | Ambushes from webs in the fog; sensitive to sound | ⭐ canon (levels extended) |
| Mist forest | Forest Elven Falconer | 15–17 | Hostile elven troops of the Elf War | ⭐ canon (levels extended) |
| Woodland | Moss-backed giant slug | 12–14 | Leaves slick slime trails that drop ground friction sharply | Original |
| Canopy | Branch glider | 13–15 | Glides down from the canopy; in fog you only hear its wing membranes | Original |
| Northern mountains | Field boss: The Indolent Treent | — | Guards the pass to the labyrinth, mostly asleep; defeated by the clearing group on Dec 18. See [`field-boss.md`](./field-boss.md) | ⭐ canon (another source records a giant spider — see [`rumors/`](./rumors/canon-and-rumors.md); look, moves and stats are extensions) |
| Mist forest | Coppice Spider | 12–15 | Small spiders around the Queen Spider's Nest | ⭐ canon (levels extended) |
| Queen Spider's Nest | Nephila Regina | — | Dungeon boss, respawns no sooner than every 3 h; also a flag mob of the Elf War's Floor 3 chapter | ⭐ canon (moves and numbers are extensions; see `dungeon_boss` in [`design-spec.yaml`](./design-spec.yaml)) |
| Fallen elf dungeon | Fallen Elven Commander | — | Elf War flag mob; the fight to take back the stolen Jade Key | ⭐ canon |
| Labyrinth | Root golem | 17–19 | Patrols made of roots and rubble | Original |

- **Floor boss**: **Nerius the Evil Treant** — see [`boss.md`](./boss.md).
- **Field boss**: **The Indolent Treent** — see [`field-boss.md`](./field-boss.md).

---

## 5. Sensory Environment & Audio

- Physics and five-sense spec: [`environment.yaml`](./environment.yaml)
- Town / field / labyrinth / boss music: [`audio.md`](./audio.md), with playable MIDI and OGG in [`audio/`](./audio/)

---

## 6. Shops & Economy [original; aligned to Act I prices]

> Per Act I in [`systems/progression-curve.yaml`](../../systems/progression-curve.yaml): inns cost 40–180 Col a night; the metal tier is pig iron / wrought iron / bronze. All prices below are extensions.

| Place | Item / service | Price (Col) | Notes |
| :--- | :--- | :---: | :--- |
| West tree, "Travelers' Tree" | Inn (floors 1–5 / 6–12 / 13–20) | 60 / 100 / 160 | Higher costs more; the top rooms look over the canopy and are the driest in the tree |
| West tree lift | Single ride | 5 | Drops to 2 with `flag_f003_lift_counterweight_built` |
| North tree, "Crafters' Tree" | Weapon upgrade labor (+1 to +3) | 80–240 | Done in front of you; bring your own materials |
| North tree, "Crafters' Tree" | Muffled bell | 120 | Unlocked by branch B of *Bells in the Mist* |
| North tree, "Crafters' Tree" | Tanned hide / setting a poison fang in a weapon | 60 / 120 | The hide is grip padding for the counterweight; bring your own fang |
| Assembly plaza (crystal merchant) | Healing crystal / potion / torch | 420 / 50 / 10 | Antidotes are always sold out: the two guilds buy them by the crate; buys materials at half the market price |
| Head of the mist-edge path (scout) | Today's nest location / greystone fetched for you / torch | 100 / 90 / 10 | The location is free for anyone who hung the marker bells |
| Dessel supply post (Matilda) | Antidote crystal | 260 | Demand spikes two days before the boss; stock covers about 40 players; she doesn't raise prices but limits each player to 3 |
| Dessel supply post | Potion / rope / torch | 50 / 30 / 10 | Only things you need if you're going to win |
| Dessel (campfire, mender, shared cabin) | Hot soup / sharpening / armor patch / bed | 8 / 30 / 50 / 40 | Sleeping by the fire is free; see [`dessel.md`](./dessel.md) |
| Player market | Queen Spider's Poison Fang | ~850 | The queen respawns no sooner than every 3 h (⭐ canon), so supply stays short |
| Dark elf camp | Rest and basic supplies | Free | Only with `flag_f003_dark_camp_access`; saves the trip back to Zumfut (⭐ canon: the elven base spares players the round trip) |

- **Economic tension**: Floor 3 is the first floor with guilds, and resources begin to concentrate in the two big ones. When solo players can't get antidote crystals, Matilda's purchase limit is a design that sides with the weaker player.

---

## 7. Floor Links

### Floor 2 → this floor (inherit)
- **Known (⭐ canon)**: Floor 2's boss fight demoted the beta boss to a mid-boss; the real king appeared only when its health bar turned yellow, and the intel gathered from side quests held the line.
- **Project status**: Floor 2 is currently a v0.1 skeleton (keeper @7766846) with no World Flags; this floor will hook into its flags once they exist.
- **How this floor inherits [original]**:
  - **The information-gap theme continues**: Floor 2 taught the clearing group that beta intel lies; Floor 3's release-only poison mist proves it again (see [`boss.md`](./boss.md) Phase 2 and the "inhale" silence in the *Withered Root Hall* cue).
  - **Entrance**: from the dry, dusty Floor 2 into Floor 3, the first breath is wet — the contrast is written into the opening and [`environment.yaml`](./environment.yaml).

### This floor → Floor 4 (seed)
- **Known**: Floor 4 in the INDEX is "Rovia, the Water City and Canal Labyrinth", ⭐ canon anchor, unclaimed. ⭐ In the original work, the dark elf knight carries the Jade Key to Floor 4 through the Western Spirit Tree.
- **How this floor seeds it [original]** (direction only; no Floor 4 content is pre-written):
  - *Bells in the Mist*: half of Owen's son's map shows "a city on the water" (`flag_f003_owen_son_map_found`).
  - *The Rope-Puller's Last Haul*: the water wheel on the back of Tor's sketch, said to come from a merchant "from above".
  - The Elf War faction flags and Kizmel's survival flag carry straight into Floor 4's campaign chapter (Thread 4).
  - Morte's motive is left open for later floors.

### World Flags (for higher floors)

| Flag | Quest | Suggested use on higher floors |
| :--- | :--- | :--- |
| `flag_f003_elfwar_side_dark` / `flag_f003_elfwar_side_forest` | The Jade Key | Friend/foe for elven NPCs on Floors 4–9 (Thread 4) |
| `flag_f003_kizmel_survived` | The Jade Key | Whether the dark elf knight travels with you on Floors 4–6 (⭐ the floors she appears on in canon) |
| `flag_f003_dark_camp_access` | The Jade Key | This floor only |
| `flag_f003_guild_founded` | Proof of a Guild | Tower-wide: guild storage and member roster |
| `flag_f003_nest_raced_als` / `flag_f003_nest_shared_with_als` | Proof of a Guild | ALS attitude in later strategy meetings |
| `flag_f003_mist_bells_hung` / `flag_f003_mist_bells_muffled` | Bells in the Mist | This floor's soundscape |
| `flag_f003_owen_son_map_found` | Bells in the Mist | Floor 4 "city on the water" hook |
| `flag_f003_lift_counterweight_built` / `flag_f003_lift_shift_taken` | The Rope-Puller's Last Haul | This floor's prices and soundscape; water-wheel hook |

---

## 8. Module Index (v1.1 deepening)

| Module | Contents |
| :--- | :--- |
| [`boss.md`](./boss.md) | Nerius the Evil Treant: 4 HP bars, three phases, release-only poison mist twist |
| [`field-boss.md`](./field-boss.md) | The Indolent Treent: 2 HP bars, naps to heal |
| [`dessel.md`](./dessel.md) | Dessel settlement file: residents, shops and prices, the rhythm of a day |
| [`environment.yaml`](./environment.yaml) | `mist_system`, sub-zones with zone tags, gameplay modifiers, World Flag soundscape hooks |
| [`design-spec.yaml`](./design-spec.yaml) | Engine-loadable spec: coordinate nodes and paths, level/EXP/income curves, quest state machines, NPC schedules and knowledge limits, %HP move tables for the floor, field and nest bosses, music triggers, acceptance tests |
| [`audio.md`](./audio.md) + [`audio/`](./audio/) | Four original cues with playable MIDI / OGG and the compose script |
| [`quests/`](./quests/) | Four quests, all with World Flags and costly branches |
| [`npcs/`](./npcs/) | Four AI NPC persona cards (3 original, 1 canon) |
| [`items/`](./items/) | Four items aligned to the Act I tier |
| [`rumors/canon-and-rumors.md`](./rumors/canon-and-rumors.md) | Canon, original, and conflicting-source ledger |
| [`assets/`](./assets/) | Four concept images |
| [3D quest demo](../../docs/demos/floor-003/) | Three.js r187: four main stages (bells → two knights → mountain pass → Hall of Withered Roots), two side quests (the queen spider's nest, the lift), residents to talk to and shops, free roam after the clear; shared Aincrad lighting pipeline and LINK START login |
| Cross-floor thread | New Thread 4, *The Elf War: Road of the Jade Key* (F003→F009) — see [`CROSS_FLOOR_THREADS.md`](../../lore/CROSS_FLOOR_THREADS.md) |

---

## 9. Browser 3D Quest Demo [original]

Follows the stage structure of the [Floor 20 demo](../../docs/demos/floor-020/) (objective card, stage banners, minimap, objective arrow, multi-bar boss HP, ground telegraphs, pause, result screen with a title), rebuilt as a 3D action game in Three.js. All four of this floor's quests can be played from start to finish.

- **Play online**: <https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-003/> (deployed by GitHub Pages after merge). URL options for testing: `?skip=1` skips the login; `?skip=1&stage=2`, `4` or `3` jumps to Two Knights, the Mountain Pass or the Hall of Withered Roots, in that order (jumps never write tower progress or touch your save); `&fps=1` shows the frame rate (the Settings page of the system menu has a Show FPS switch too); `&dynres=0` turns dynamic resolution off; `&travel=all` opens every waystone.
- **Free roam**: <https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-003/?skip=1&stage=5&travel=all> skips the quests and lets you wander the tree city, the forest and the pass; it writes no progress and leaves your save alone (the Settings page of the menu links to it too). The old walk prototype has been folded into this; `walk.html` only redirects
- **Local preview**: from the repo root run `python -m http.server 8000 --bind 127.0.0.1 --directory docs`, then open <http://127.0.0.1:8000/demos/floor-003/>.
- **Main stages** (values from [`design-spec.yaml`](./design-spec.yaml), [`boss.md`](./boss.md), [`field-boss.md`](./field-boss.md) and [`environment.yaml`](./environment.yaml); distances compressed):
  1. **Bells in the Mist**: get three marker bells from Owen the cartographer, hang them in the forest, then bring back the old backpack from the last hollow tree. With **bronze bells** the objective is always visible, but the ringing lures Thicket Spiders; go back and confront Owen, and 120 Col turns them into **muffled bells** (quiet, but you only hear how far it is within 40 m; beyond that you get a direction). Fighting stirs the mist, which flows back after 20 s; voicing an antidote crystal in the mist alerts spiders.
  2. **Two Knights**: follow the clash of steel to two dueling elf knights. **The side you pick is permanent**; fight alongside your knight to drive off the other (Q to Switch), then follow them through the glowing spirit tree. Sets `flag_f003_elfwar_side_*`. The ally uses a generic design, not a canon character's likeness, and has no lines.
  3. **The Mountain Pass**: the field boss, the Indolent Treent, sleeps in front of the gap. It has 2 HP bars and naps to heal in the second half; a sword skill wakes it. Once it falls, the root wall sinks and you can walk to Dessel, resupply, rest by the fire and open the petrified gate.
  4. **Hall of Withered Roots**: floor boss Nerius the Evil Treant, 4 HP bars, 3 phases: branch sweep (fan), root spikes (ground circles, 5 in phase 3), uproot stomp (exposes the main root for 2 s of bonus damage); from phase 2, rot-leaf poison mist (1.5 s inhale tell, spreading from 5 m to 18 m, lingers 12 s, 3% HP every 2 s) and slowing root nets; phase 3 enrages, with a 2 s stagger after each mist. After the clear you can stay on Floor 3 and finish the side quests.
- **Side quests**:
  - ***Proof of a Guild***: take a charter from the clerk, name your guild, and find today's queen spider nest (one of three spots). Share what you know with the Liberation Squad, wait three hours and go in together, or squeeze through the side crack ahead of them. The queen has 2 HP bars; she bites, sweeps her legs, spits silk, leaps and calls her brood. The nest has sticky webs, egg sacs and a chest.
  - ***The Rope-Puller's Last Haul***: ride the west tree's lift and help Ram pull on the beat. Then gather parts for Tor's counterweight, or take Ram's night shift three times; Ram pulls the last haul himself.
- **Residents, shops and waystones**: twelve residents and passers-by to talk to (two fewer on the Performance tier), with bilingual lines adapted from the persona cards in [`npcs/`](./npcs/); canon characters neither appear nor speak. The crystal merchant, the smith, the scout and Matilda each have their own stock; the smith can upgrade weapons to +3 or set the queen's fang in one. Zumfut, the mist edge, the elves' clearing, the pass and Dessel each have a waystone; once you have walked up to one, you can travel to it.
- **Where the demo simplifies the quest specs**: three marker trees instead of twelve; the lift hangs outside the trunk instead of inside it, and its quest starts on the first ride instead of the third; three night shifts are three rounds of a timing game; the three-hour respawn adds 3 minutes to the game clock; one player can found a guild; the forest elf base, the dark elf camp and the labyrinth interior are not built.
- **Combat**: LV 4, HP 1000 (floor owner's playtest setting); first person by default (V for third person) with the sword in the foreground; three weapons, switched under Equipment in the system menu (I): starter one-handed straight sword (light 105, skill 310 "Vertical Square"), rapier (92 / 335 "Linear Flurry") and one-handed curved sabre (124 / 355 "Reaver Arc"); the sword and rapier reuse Floor 1's GLB models, the sabre is procedural; left click combo, E weapon sword skill, 1 / 2 / 3 skill slots (Horizontal, Slant, Vertical) (post-motion delay), dodge (i-frames, stamina), Switch, 3 heal crystals (restore 38% HP), 3 antidote crystals, potions (F uses them once the crystals run out); on death you revive at the Teleport Gate plaza and can step back through the gate to where you were; the result screen shows time, damage taken, items, faction, bell route, a title and the World Flags written.
- **Lighting ([`look.js`](../../docs/demos/floor-003/look.js), [`post.js`](../../docs/demos/floor-003/post.js))**: every material follows one set of light rules. The dappled canopy light is a mask texture that sways with the wind; trunks, characters, ground, plants and mist sheets all read the same mask, so a patch of light lands in one place, and leaves glow when backlit. Lanterns, windows, torches and glowing mushrooms are baked into a top-down light field and per-vertex warmth, which leaves one shadow-casting key light and a fixed handful of point lights on screen, so changing areas never recompiles shaders. Desktop (Ultra / High) keeps the tower-wide [`aincrad-lighting.js`](../../docs/demos/floor-001/aincrad-lighting.js) cinema pipeline (4×MSAA, contact AO, bloom, anime grade, `warning` when the boss enrages). Phones (Performance) use this floor's lighter post pipeline: an HDR multisampled target, stepped-down bloom, light shafts pulled from the key light's direction, sharpening and the same film curve.
- **Plants and ground ([`flora.js`](../../docs/demos/floor-003/flora.js))**: grass, ferns, shrubs and small flowers are placed around the camera by the vertex shader, so they grow wherever you walk. Plants part around the player and lie down inside an attack warning, so they never hide the red zone. Paths, mud, cliffs and vines use textured materials; drizzle wets the path and fills puddles; distant trees become billboards captured after loading. Textures are referenced by relative path from Floor 74 (procedural, CC BY-SA 4.0) and Floor 46 (Poly Haven, CC0); no files are copied.
- **Art pass ([`art.js`](../../docs/demos/floor-003/art.js))**: the original swordsman is rebuilt at 7.5 heads: a sculpted head (cheekbones, nose bridge, jaw), a procedurally painted face texture (eyes, brows, blush), a scalp shell plus layered locks (crown swirl, side-parted fringe, sideburns, nape), and layered clothing (standing collar, two-layer mantle, sword baldric with buckle, cuffs, boot tops, knee pads, hem lining); scenes rebuilt from this floor's four concept illustrations: organic trunks and buttress roots, leaf-card canopies and hanging moss, a moss shader, height fog with noisy fog banks; Zumfut gets arched windows, wrap-around balconies, rope bridges, lanterns and stone terraces; the marker bells hang from wooden brackets on rope with a verdigris finish; long-limbed Thicket Spiders; Nerius rebuilt as a humanoid of twisted root bundles with an antler crown; the boss hall gets a two-tier arcade and a riveted iron pillar wrapped in roots. three.js add-ons used: ImprovedNoise, BufferGeometryUtils, HDRLoader (shared HDR environment light), GLTFLoader + MeshoptDecoder (shared starter straight-sword model). The player is an original swordsman design, not a canon character's likeness.
- **Against [`TECH_STACK_AND_ENGINE_MANUAL.md`](../../TECH_STACK_AND_ENGINE_MANUAL.md) (r187 strict)**:
  - Engine: three.js 0.187; `THREE.Timer` (replacing the deprecated Clock, dt capped at 0.05); pixel ratio capped at 1.55 (1.25 on phones); 1.62 m eye height; base colors kept within #14161A–#EBE7DF; merged static meshes and InstancedMeshes use `matrixAutoUpdate = false`; a six-step third-person camera sweep pulls the camera in when a trunk or wall blocks it; trunk colliders are measured from each mesh's outer edge at body height, and the giant trees' buttress roots and fallen logs get height-aware colliders along their length, so neither the player nor the camera can end up inside a tree.
  - F003 misty-forest recipe: spherical canopy normals (leaf cards light like a ball of foliage), grass and ferns that ring the camera (pushed by `uWind`), drifting fog banks driven by a noise texture, and a **sword-parted fog**: each swing tears an 8 m local hole in the mist (`combat_disperse_radius_m` in `environment.yaml`) that closes again after 20 s; canopy light shafts fade softly by view angle and distance.
  - Shared system menu: the pause screen uses [`docs/shared/aincrad-ui`](../../docs/shared/aincrad-ui/), with the same tab names, page layouts (character silhouette and meters, equipment list, skill-slot assignment and rebinding, journal, map, controls guide, observatory), hotkeys and menu sounds as Floor 1's town menu.
  - Performance: measured draw calls per frame, shadows included, for Zumfut, the mist forest, the queen's nest, the pass and Dessel, and the Hall of Withered Roots in that order: Ultra 49–91, 36–72, 31–39, 44–72, 27–31 with 180k–600k triangles; Performance 30–71, 25–67, 22–32, 31–59, 22–29 with 70k–270k triangles (manual caps: 120 calls for towns, 150 for battles, 1.2M triangles). Characters, spiders and the bosses are each one SkinnedMesh; scenery is merged per material; trees are culled by fog distance and swap to billboards far away. The phone tier redraws the key light's shadow only after you have moved 5 m and flattens character shadows onto the ground; the pass and the nest are built while you read the opening card, or on first entry if there was no time. Ultra / High / Performance are auto-detected, step down on sustained frame drops, and can be switched in the system menu. The phone tier also has five detail steps: S25 lowers resolution, plant density, multisampling and light shafts in turn and restores them once frames are smooth, and a device that caps the page at 30 fps (low-power mode, for example) does not lose quality for it. Phones also skip the 1.4 MB HDR sky (a tiny built-in copy stands in) and the blur behind interface panels, and the scene behind an open menu is drawn only every fourth frame; each music track downloads when you reach its area.
  - SAO effects: Catmull-Rom sword-skill ribbon, 45–70 ms hitstop with micro shake, parry sparks with gravity and floor bounce, polygon-shatter dissolve shader, red telegraph rim light on the boss, knights and spiders, heal spiral / antidote ring / teleport pillar, poison and knockdown body effects, Switch afterimages and speed lines, low-HP heartbeat vignette with low-pass audio, purple hex safe-zone barrier, footprint and stomp-crack decals, 0.8 s auto-exposure on entering the hall, 2% film grain on Ultra/High.
  - Feel: 120 ms input buffer, hold-to-charge sword skill, right click / C parry, Tab lock-on (camera pulls back for the giant boss), F crystal; aggro table plus an AI ally behavior tree (auto Switch when you are in post-motion delay or in the yellow, throws antidote/heal crystals). A boss’s body pushes you out, so neither you nor the lock-on camera stays inside the model; the ally stands to your side, so its back never fills the first-person view while it tanks.
  - Environment: global wind `uWind` (north wind 0.3–2.2 m/s) drives leaves, cloaks, falling leaves and mist; weather is drawn from `weather_cycle` (drizzle wets the path, heavy mist cuts visibility by 25%).
  - Systems: IndexedDB autosave validated against [`systems/save-schema.json`](../../systems/save-schema.json) v1.0, with `.sao.json` download / copy / import; Explorer mode (respawn at the gate plaza, −10% Col) and Aincrad Ironman (one life, save sealed and name carved on the Monument of Life); `snapshot()` Entity Snapshot; zh/en toggle (system menu, dialogue, quests, loadout card and results included); keyboard and mouse, gamepad with rumble, touch.
  - Entry: eye-height hero shot (hero in the foreground, Zumfut's three great trees in the middle ground, lanterns and birds for micro-motion).
- **Continuity with Floor 1**: before the Hall of Withered Roots, the same light "loadout / rules" card as Floor 1 appears (weapon and Explorer / Ironman choice), and the defeat and victory screens use Floor 1's result cards (rank, clear time, perfect parries, Switch count); the battle HUD reuses Floor 1's boss fight ([`boss.html`](../../docs/demos/floor-001/boss.html)): the SAO stepped HP bar, crystal diamonds, Switch meter, LOCK ON tag, cathedral-style four-bar boss gauge, cinematic banner, sword-skill callout and key strip; the controls are the same (left click combo, right click parry, E sword skill, Space dodge, Q Switch, F heal crystal, Tab lock-on); the skill slots import Floor 1's [`palette.js`](../../docs/demos/floor-001/palette.js), so slot assignments and key bindings carry across floors; quality, volume and motion preferences carry over from Floor 1; the nameplate shows the ID typed at LINK START.
- **Boss fight (per [`boss.md`](./boss.md))**: Nerius is resculpted as a hunched, wide-armed treant whose crown cages the red knot, with joint-target animation in [`nerius.js`](../../docs/demos/floor-003/nerius.js). It wakes only within 15 m; root spikes physically erupt; the poison mist spreads from 5 m to 18 m and lingers 12 s with a visible edge; root nets block the retreat; in phase 3 the bark sheds and the cracks glow red. The hall gains six soft-mud breaches (slower movement), hanging roots, a light shaft and dust.
- **Tree city, fog and ambience**: Zumfut gains tiered roofed galleries, lit windows, banners, market stalls and lamps; the fog glows warmly toward the sun. [`ambience.js`](../../docs/demos/floor-003/ambience.js) synthesizes wind, drips, birdsong, the hall drone, the nest's echoes, the wind in the pass and Dessel's campfire, muffled as the fog thickens.
- **Shared models (trial)**: the spiders and the queen use the tower-wide "armored cave spider" (the queen is scaled up, recolored black and gold and given an abdomen), the dark elf knight uses the "dark elf swordswoman", and residents, guild swordsmen and the forest elf knight are recolored from five shared NPC models; the chest, the quest board and the labyrinth gate also come from the shared library. All ten are reduced to floor-local copies (4k–20k faces, 134–287 KB each). Humanoids are auto-rigged with the shared `rig-loader.js`; the spider's legs are split and rigged at load time. If a character model fails to load, the game falls back to a procedural one. Source, license and changes: [`models/README.md`](../../docs/demos/floor-003/models/README.md) (original authors still unconfirmed).
- **Shared systems in use** (IDs from [`systems/integration/README.md`](../../systems/integration/README.md)): S01 login, S02 system menu, S03 rigs, S05 lighting pipeline, S06 tower progress (writes only this floor's flags, key items and the clear), S14 interaction targets, S15 quest log, S18 timing bar, S19 shops, S25 dynamic resolution, S29 waystones, S38 frame-rate meter, S41 phone support, S43 ground attack warnings, S54 interface looks. S28 town crowds are not connected; this floor places its own residents.
- **Menu look**: uses the two S54 looks. "White bars" is the default, the settings page switches to "Hologram", and this floor remembers the choice. While the menu is open, the health bar, objective, minimap and buttons are hidden; goods you cannot buy say why. If the style files fail to load, the menu keeps its original look.
- **Music**: the four floor tracks switch by stage (the music ducks while the boss inhales); sound effects are synthesized with Web Audio.
- **Finding your way**: the gold arrow on screen and on the minimap always points to the goal with its distance, and the minimap marks north. A cluster of glowing fungi (the forest-floor glow in `environment.yaml`) stands beside the path about every 15 m, so you can see the next one through the mist. A swing rolls the mist outward and opens the view at once, and a blue rim on the minimap counts down how long it stays open. More than about 130 m from the path, thick mist stops you and tells you to turn back.
- **Phone and narrow-window layout**: in portrait the minimap sits on the left, the objective on the right and the menu in the top-right corner. A desktop browser pulled into a portrait or narrow window gets the same layout without touch. Twelve phone sizes and fifteen desktop window sizes were measured with no overlap between buttons or with the tower link. The login screen now says it is role-play and offers a button to start without signing in.
- **Attack warnings**: circles, fans and lines on the ground are drawn by S43 from the same numbers as the damage check, including the allowance for the player's radius. Earlier builds drew fans and lines behind the attacker, opposite to where they hit; that is fixed, and 4,000 sampled points for each of five shapes show no difference between the picture and the check.
- **Test status**: quest flows, saving and loading, death and revival, travel and collision were run in an automated browser, and a simulated player that moves and dodges can beat all three bosses. Every collider was compared before and after the lighting rework (947 on Performance, 1,232 on High): none moved or changed size. **No human has cleared the demo yet and it has not been tried on a real phone**, so difficulty, sound and phone performance are unconfirmed.
- **Controls** (same as Floor 1's boss fight): WASD + mouse drag to look, left click combo (hold and release = sword skill), E sword skill (or talk / interact when no enemy is near), 1 / 2 / 3 skill slots, right click parry, Space dodge, Q Switch, F heal crystal, Tab lock-on; this floor adds T antidote crystal and V camera view; M menu, I equipment, K skills, J journal, Esc close; the touch buttons match Floor 1, and interaction prompts can be tapped.

---

## 10. Six-Dimension Self-Review (NARRATIVE_CRAFT_STANDARD, out of 100) [original]

| Dimension | Score | Basis |
| :--- | :--- | :--- |
| Strata fit | 19/20 | Act I parameters (levels, prices, materials, 4 HP bars, 10% steel visibility) all aligned; rim, steel anchor, and zone tags present |
| Senses & physics | 19/20 | Quantified mist system (visibility, regroup timing, sound attenuation), RT60, friction, scent intensity, gameplay modifiers, verified in a walkable prototype; −1 pending real-engine testing |
| Narrative tension | 17/20 | Irreversible faction choice, race-or-share guild decision, Owen's silence, Ram's dignity — every branch has a cost; deduction: canon characters carry only known facts, leaving the main emotional beats to the original work |
| Interactivity | 14/15 | Four state machines, boss %HP and telegraphs, NPC schedules, EXP/income figures, acceptance tests, browser prototype |
| Cross-floor ecology | 14/15 | Thread 4 F003→F009, F2/F4 links and a flag index; Floor 2 has no flags to hook into yet |
| Zero filler | 9/10 | Mostly tables and specs; prose kept for emotional scenes |
| **Total** | **92/100** | Remaining 8: canon items pending verification (LA, names, field boss), real-engine testing, Floor 2 flag hookup |

---

## 11. Open Items (claim one!)

- [ ] Verify the official Chinese names: Zumfut and Kizmel match a Taiwanese edition; Dessel, Nerius, the Indolent Treent and the two guilds are still unchecked
- [ ] Full flow of Elf War chapters 1–2 on this floor (per the original); the ten chapter titles are listed in [`rumors/`](./rumors/canon-and-rumors.md)
- [ ] Settle the field boss name against the original text (currently the Indolent Treent); its profile is written: [`field-boss.md`](./field-boss.md)
- [x] Dessel's NPC roster and shops: [`dessel.md`](./dessel.md)
- [ ] The guild founding quest flow (per the original): public sources give neither the steps nor the minimum size
- [ ] A human clear of the demo, with feedback on boss difficulty, sound and phone performance

---

## AI Collaboration Disclosure

- **Human floor keeper (@BearTechnician)**: chose the original SAO Progressive Floor 3 as the anchor and the faithful-to-canon direction; reviewed and curated all content and concept art.
- **AI (Claude)**: checked canon facts against public sources (SAO Wiki and others) and flagged conflicts; wrote the extensions where the original is silent (map, quest state machines, NPC persona cards, items, prices, sensory parameters, design spec); composed and rendered the MIDI / OGG music; built the browser prototype; translated this edition.
- **Concept art**: generated with FLUX.1 [schnell] (Apache-2.0) from this floor's spec; regenerated after the keeper compared them with the original text and the art bible.
- **Not yet reviewed**: [`field-boss.md`](./field-boss.md), [`dessel.md`](./dessel.md), the field and nest boss sections of [`design-spec.yaml`](./design-spec.yaml), the canon notes added on 2026-12-25 and the demo's resident dialogue were written by AI and have not been read line by line by the floor keeper (`human_reviewed: false`).
- **Principle**: canon facts are marked ⭐ and not rewritten; anything unverifiable is marked "pending verification" rather than invented. Full notes in [`rumors/canon-and-rumors.md`](./rumors/canon-and-rumors.md).
