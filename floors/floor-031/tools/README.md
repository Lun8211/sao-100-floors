# Floor 31 建置工具 / build tools

`blockout.json` 是 2D 地圖與 3D 場景共用的座標契約。修改流程：
`blockout.json` is the coordinate contract shared by the 2D map and the 3D scene. To change it:

```bash
cd <repo root>
python3 floors/floor-031/tools/export_blockout.py                 # writes the source and the copy the site serves
python3 floors/floor-031/tools/scene2.py /tmp/greystone_raw.glb   # rebuild the model (needs numpy, Pillow)
gltfpack -i /tmp/greystone_raw.glb -cc -kn -km -vp 16 -vt 16 -vn 8 \
  -o docs/demos/floor-031/models/greystone_village_twin_crest_citadel.glb
python3 floors/floor-031/tools/validate_floor_031_blockout.py      # contract, site copy, model
node floors/floor-031/tools/blockout-loader.test.mjs
node floors/floor-031/tools/shared-systems.test.mjs                # sky presets, sword skills and quick bar fit the shared modules
node floors/floor-031/tools/walk-ground.test.mjs                   # where a player on foot can and cannot go
node floors/floor-031/tools/night-visit.test.mjs                  # the night at the inn: who comes, every answer, nobody is stuck
node floors/floor-031/tools/lodging.test.mjs                      # four places to sleep: prices, what they add, where everybody stands
node floors/floor-031/tools/factions.test.mjs                     # the three sides: joining, thinking it over, changing sides
node floors/floor-031/tools/progress.test.mjs                     # the shared save: prize once, same state after a reload, no save at all
node floors/floor-031/tools/castle-gate.test.mjs                  # whom the guards of the citadel let in
node floors/floor-031/tools/goals.test.mjs                        # quest marks, the way to a goal, the last eight, the film of the trophy
node floors/floor-031/tools/inn-guests.test.mjs                   # who sits where in the inn, who gets up and comes in
node floors/floor-031/tools/play.browser.test.mjs                 # plays the start in a real browser: gate, Lin Mo, both bouts, trophy, inn, the night there
python3 floors/floor-031/tools/test_validator.py
```

- `play.browser.test.mjs` 真的打開遊戲玩一段（約半分鐘，第一次較久），不需安裝套件，但要有 Edge 或 Chrome、Node 22 以上和網路。找不到瀏覽器時會寫明「已略過」。按鍵與點擊是真的；路線由步行地圖算出，鏡頭由腳本轉動。不檢查平衡、畫面美醜、手機或效能。  
  It opens the game and plays for about half a minute (longer the first time). Nothing to install; needs Edge or Chrome, Node 22+ and the internet, and says so when it skips. Keys and clicks are real; the way comes from the walking map and a script turns the camera. It does not judge balance, looks, phones or speed.
- 第一次開啟的速度：`world-engine.js` 的 `prepareTown()` 在背景把城鎮的 shader 一次編好才畫。新增戶外 `PointLight` 時要同步改 `TOWN_LAMPS`；晚加入城鎮的東西先 `await viewer.prepare(object)`。  
  First start: `prepareTown()` in `world-engine.js` makes the shaders of the town in the background before it is drawn. After adding an outdoor `PointLight`, change `TOWN_LAMPS`; call `await viewer.prepare(object)` before adding something to the town later on.
- Edit `scene2.py` / `export_blockout.py`, not the JSON: the export overwrites it.
- Keep `-kn -km`. Tools that merge materials (such as `gltf-transform optimize`) rename `smoke`, and weather opacity stops working.
- `gltfpack` comes from https://github.com/zeux/meshoptimizer.

## 檔案配置 / where the files are

`docs/demos/floor-031/` 依第 41 層的方式分類：頁面與遊戲主程式在最上層，可重用模型在 `assets/`。
The notes below name scripts by file name only; look for them here:

| Folder | What is in it |
|---|---|
| top level | pages, `floor31-game.js`, `world-engine.js`, `world-data.js`, `villagers.js`, `walk-ground.js`, `sky.js`, `rain.js`, `pools.js`, `sword-skills.js`, `links.js`, `blockout-loader.js`, their data and map pictures |
| `assets/architecture/` | houses, inn, shops, arena, market, gates, citadel, drawbridge, ruin, with the shared `building-kit.js` and `stonework.js` |
| `assets/landscape/` | citadel island and lake, river, mine valley, outskirts, waysides, farm models |
| `assets/vegetation/` | conifers and forest floor |
| `assets/materials/` | mud, rock, smoke |
| `rooms/` | everything entered through a door: interiors, house rooms, storeroom, drain, trap corridor |
| `quests/` | quest rules and the guards' rounds; no DOM, no three.js |
| `models/` | GLB files |

## 居民模型 / villager models

`docs/demos/floor-031/models/villagers/*.glb` are light versions of the shared NPC models, so a crowd stays inside the triangle budget.
To rebuild them, run `python -m http.server 8000` in the repo root, open
`http://localhost:8000/floors/floor-031/tools/build_villagers.html`, and move the downloaded files into that folder.
Sources: `docs/shared/models/npcs/` and `docs/demos/floor-001/models/npc_blacksmith.glb` (CC BY-SA 4.0; the light versions keep that licence).
Positions: `town.people` in `blockout.json`, written by `scene2.py`.
The shipped town model still contains the old post figures; `villagers.js` hides them. Shadows of people come from a coarser body made on loading (`addShadowBody()`). A rebuilt model will not have them.

## 針葉林 / conifers

`docs/demos/floor-031/assets/vegetation/forest.js` makes the trees and their textures in code, so there are no tree files to rebuild.
Positions: `forest.pines` in `blockout.json`. The wood fills the east side up to the edge of the floor, and the trees grow taller the deeper one goes (scale up to 3.35). 'outer' trees stand loosely on the other meadows.
The shipped town model still contains the old cone trees; the page hides them.
`docs/demos/floor-031/assets/vegetation/forest-floor.js` adds the litter, trail, plants, logs and rocks under those trees, also in code.
The trail route is the `TRAIL` list in that file; it is not in `blockout.json`. Trees that would stand on a road, in the river or by a bridge are left out in `plantForest()` (`world-engine.js`).

## 河流與道路 / river and roads

`forest-river.js` 依 `blockout.json` 的 `forest.river` 與 `forest.bridges` 建造河道與三座橋；河水從要塞湖流出，穿過森林，在樓層邊緣落下。
The banks, the water and the boulders are drawn by `citadel-island.js` together with the lake; the river passes under the middle of each bridge, so move both together. The river is our own addition: the map illustration has none.
Roads: `FOREST_ROADS` in `mud-ground.js`, after `floor-031.webp`: from the east gate north over the stone bridge into the mine, and south-east through the wood to the edge.

## 轉移門 / teleport gate

`docs/demos/floor-031/assets/architecture/teleport-gate.js` makes the twin obelisks in code, after `assets/teleport-gate-inn.jpeg` and `assets/floor-overview.jpeg`.
It stands at the `teleport-plaza` marker in `blockout.json`. The shipped town model has a fountain there; the page hides it.
The gate is scenery only: it does not travel to other floors yet.

## 民宅 / town houses

`docs/demos/floor-031/assets/architecture/town-houses.js` 在載入時以程式建造 52 棟普通民宅，取代 GLB 內的簡化房屋（GLB 檔案本身不變）。
Six designs (townhouse, gablefront, workshop, stonehouse, cottage, wing), each in a narrow and a wide mirrored version,
use the same kit, materials and textures as the inn, smithy and store, so they add no texture memory.

- Plots, sizes and directions come from `town.houses` in `blockout.json`; designs and tints are picked with a fixed seed.
- Walls are written as one letter per bay (see the top of the file), so a new facade is one line of text.
- `batchBuildings()` in `building-kit.js` draws every building with one `THREE.BatchedMesh` per material.
  Beyond 42 m a house switches to a lighter version (`createBuilder(seed, { detail: false })`).
- The sides and backs, colours and the choice of design per plot are our own; the picture only shows fronts and roofs.

## 貧民窟 / slum

`docs/demos/floor-031/assets/architecture/slum-houses.js` 依 `assets/slums-back-alleys.jpeg` 與兩張舊巷弄照片建造 87 間棚屋與磚造連棟屋，取代 GLB 內的舊棚屋。
Seven designs (leanto, hut, stack, den, loft, terrace, cottage), each also mirrored, plus walled yards, clutter, paving and washing on lines, walls and roofs.

- `blockout.json` `slum.houses` still gives the number of houses and their widths, and where the old shacks are cleared from the GLB. It no longer gives the drawn positions: `slumPlan()` stands the houses in crooked rows (`ROWS`) that follow the town wall from the west side round to the cliff, with 2.7 m alleys, passages and loose huts at the edge. Use `slumPlan()` for anything that needs the real positions (collision, people).
- Same kit as the town, plus two materials: `brick` (512 px) and `cloth` (256 px).
- The washing is in `washing.js`: garments of two layers on wooden pegs, bed linen folded over the line, cloths over walls and on roofs. It has a material of its own, `clothwash` (dyes 1024 px, weave 512 px), so it stays one draw call; the name must begin with `cloth`, or the washing would block the player (`SOFT` in `world-engine.js`). `blow(dt)` moves it in the breeze; what lies on a roof stays put.
- Houses switch to a light version beyond 26 m; paving is not drawn beyond 45 m.
- The way into the black market is the drain house at `slum.marketEntrance` (`drainHouse()`); `slumPlan()` keeps its yard and the street from the west gate free. The old grating at the foot of the cliff is hidden, and is gone from `scene2.py`.
- The slum is not drawn while the town wall hides it (`createSlumCover()` in `world-engine.js`). Keep it lower than 8.4 m.
- About four houses in ten have a broken roof (`BROKEN`, `DAMAGE`, `holeFor()`): a hole, a caved-in ridge or a missing eave, with bare rafters. One kind per design and side.

## 炊煙 / chimney smoke

`docs/demos/floor-031/assets/materials/smoke.js` 取代 GLB 內的球形煙霧（`smoke` 材質的網格會被隱藏）。
Soft drifting puffs for all chimneys in one draw call; colour and thickness follow the weather preset. The smoking chimneys are chosen in `town-houses.js` and `slum-houses.js`; the inn and the smithy always smoke (`BUILDINGS` in `world-engine.js`).

## 泥地與道路 / mud and roads

`docs/demos/floor-031/assets/materials/mud-ground.js` 取代 GLB 內的矩形泥地（`dirt` 材質的網格會被隱藏）。
One mesh: the ground follows the slum houses and frays into the grass; ruts, damp hollows and puddles are in the shader. Roads outside the wall are the `ROADS` list in that file; they are not in `blockout.json`.

## 四座城門與秘銀礦谷 / town gates and mithril mine

`docs/demos/floor-031/assets/architecture/east-gate.js` follows `assets/eastgate.webp`. One gate model stands at all four `town.gates` of `blockout.json` and replaces the baked wall between two corner towers (`clearBakedBox()`). The south, north and east gates open to the forecourt, the citadel ramp and the forest road; the west gate opens into the slum, as on the map illustration (`scene2.py` has no west or east gate). The citadel has its own gate (next section).
`col_town_wall` in the model is a closed ring and is not used: a walking player goes by `walk-ground.bin` (see 步行 / walking).
`docs/demos/floor-031/assets/landscape/mithril-mine.js` follows `assets/mithril-ore-valley.webp`: quarry ground (`mineHeight()`), rail, headframe, cranes, sheds, watch post. It is one mountain, about 70 m high: sheer cliffs towards town and lake, crags behind (`foot()`, `back()`). Forest trees on its site are not drawn; it has its own.
The position and size of the mine are our own choice: the 2D map draws it closer to the citadel. `rock.js` is the rock material, `stonework.js` the shared masonry and furnishings.

## 要塞、湖與樓層邊緣 / citadel, lake and edge of the floor

`docs/demos/floor-031/assets/architecture/citadel.js` 與 `citadel-island.js` 以程式建造湖中山城，取代 GLB 內的舊要塞、懸崖與坡道（GLB 檔案不變，頁面將其隱藏）。
Our own design: a castle in three wards that climb an island. It borrows only the idea of a stepped island abbey, not the plan or towers of a real one.

- Data: `citadel` in `blockout.json` (`lake`, `wards`, `halls`, `houses`, `pool`), written by `export_blockout.py`. Floors: lower ward 4 m, middle 16 m, upper 28 m, sanctum door 31 m, spire about 102 m.
- `citadel.js`: bridge, gate, walls, stairs, keep, gardens, halls and their doors. The bridge has a timber leaf with chains; it does not move yet. The raised grille in the wall of the upper ward is the door of the trap corridor.
- `citadel-island.js`: rock of the island, meadow, broken cliff where the floor ends (about 339 m out, `rimAt()`), water of lake, river and pool, trees on the island. There are no mountains on the horizon: past the edge one sees the shared sky and its sea of clouds (`sky.js`).
- Shadows: `SUN_SPOTS` in `world-engine.js` aims the shadow map at the town, the citadel, the wood or the mine, whichever is near. The villagers are not drawn while the player is at the citadel or in the wood.
- 2D map: `map.html` shows `floor-031-survey.webp`, drawn from the real scene: 1 unit = 1 metre, the arena at (640, 360). The first painted map (`floor-031.webp`, not to scale, no lake, river or fields) is a switch in its corner; `art` and `calibration` in `blockout.json` belong to that one only.
- Player on the map: when the menu opens the map, `index.html` sends `getMapSpot()` of the game to the frame (`floor031:player`); `map.html` draws the arrow. In a room it is a dot at the outdoor door of that room. The page opened by itself shows no player.
- **Redraw the survey after changing roads, buildings or trees**: serve the repo root, open `floors/floor-031/tools/build_survey_map.html`, press the button, then `python3 floors/floor-031/tools/paint_survey_map.py <download folder> docs/demos/floor-031/floor-031-survey.webp` (limit 500 KB). Places without a marker in the contract are the list `WAYSIDES` in `map.html`; `survey-map.test.mjs` compares it with `mud-ground.js`.

## 演武場 / central arena

`docs/demos/floor-031/assets/architecture/town-arena.js` 依 `assets/greystone-village-arena.jpeg` 重建演武場，取代 GLB 內的舊場地（`clearBakedArena()`）。
Sizes are those of `arena` in `blockout.json`, so the trial and the spectators' rows are unchanged. The seats are open to the south (`southOpening`) and the grille of the northern passage is raised; spectators who stood there move along their row (`seatSpectator()`).
Everything on the sand stands beyond 9 m from the centre and has no colliders. The crests on the citadel gate use the same cloth.

## 室內 / rooms

`docs/demos/floor-031/rooms/interiors.js` 依 `assets/blackmarket.webp`、`garissonhall.webp`、`bossroom.webp` 建造黑市、駐軍大廳與雙徽殿堂。
Choose the place, then press 進入 Enter. Each room is a separate scene: built on entry, thrown away on leaving, and the town is not drawn meanwhile.
A walking player enters the same rooms through their doors. `door` in each room is the spot where they arrive.

`house-rooms.js` holds the inn, smithy, store, homes (three layouts, both ways round), slum houses, barracks and the two fighters' rooms under the arena. There are no pictures of these insides; they follow the materials of the fronts. The house number is the `variant` that picks layout, colours and people.

- `trap-corridor.js` 機關走廊：九個拱頂隔間，機關少而大，一次只面對一種：
  1. 第 4 間：兩把擺斧，中間可以站人。Two axes; one can stand between them.
  2. 第 6 間：裂石板與懸石。踩下去 0.85 秒後，左上方的巨石落下、滾過走廊，撞碎右牆被砌死的壁龕，自己也碎開；一次造訪只會發生一次。A cracked slab lets a hanging stone go. It rolls across and breaks itself and a walled-up niche, once in a visit. Walking on is enough; stopping is not. The pieces do not stop a player.
  3. 第 6、7 間之間：一座鍘刀，落下後擋路，絞起來才能過。A falling blade that bars the way until it is wound up again.
  4. 第 7 間的埋伏：右牆也有一個壁龕被砌死（剛才那面牆已經說明後面是空的），前面地上有刮痕。走過它，假牆落下，夜鴉的刺客用短槍刺一次。A bay that looks safe, with another walled-up niche. The false wall drops once somebody has passed, the aim is fixed 0.85 s before the thrust, and a step aside, a dodge or a parry beats it. After a miss the assassin stands open for 1.7 s: a parry or a cut fells them for good. Whoever is hit starts again in the same bay, and from then on the assassin waits in plain sight. Not a guard, because on route 1 the guards are allies; on route 2 it should be one of Lu Hengshan's (the routes are not on the page yet).
  5. 第 7、8 間之間：最後一座鍘刀，之後一路平安到殿堂大門。A last blade, then a quiet walk to the doors.
  Crossbows and poison smoke were built here and taken out again in December 2026, because the user found the kinds of traps too many; the floor's README, the paper of Shen Shuang and `map.html` were changed to match. The arrow slits are still in the walls. The crossbows in the pillars of the sanctum belong to the boss fight and stay in the story.
  What we took from Sen's Fortress (Dark Souls) and the catacombs of Elden Ring are ideas, not shapes: big machines one can read from afar, one new thing at a time, cause and effect one can see. The black and white halves of the twin crest on the axes are our own.
  Bays 1, 3, 5, 7 and 9 are safe from the machines. Whoever is hit goes back to the last safe bay; there is no damage, because the page has no hit points. A dodge gets past everything except a blade that is already down, an open menu protects, and the lever in the last bay hoists the axes and stops the rest. In the map view, where nobody walks, stone and assassin show themselves every nine seconds.
  The red marks on the floor (Shen Shuang's intelligence) show only on the side of Order, and always in the map view. The lane of the spear is the exception: everybody sees it while the assassin aims, and the side of Order sees it before. Each outlines the place that gets hit and fills up until its trap goes off; under an axe a patch follows the blade. All of them are one draw call. The idea of a filling outline comes from the spell indicators of 00gamedevs.com; the code is our own. `trap-corridor.test.mjs` proves that there is always a way through, walking or running, without touching the slab.
- `drain-tunnel.js` 舊排水道：由黑市盡頭的拱門通往雙徽殿堂，依 `quest-blackmarket-smuggle-tunnel.md` 建造：磚砌水道、廢棄蓄水池與暗牢、泄洪鐵閘控制室、要塞石階。There is no picture of it; the look is our own.
  `drain-quest.js` holds the quest (stages, flags and karma of the document; no DOM, no three.js): messenger at the far end of the market, wheel at the sluice, then either the gears (`flag_f031_bm_tunnel_breached`, karma -25) or the cell (`flag_f031_bm_hostage_hint_leaked`, karma +10). Both endings leave the sluice open. From the citadel side a chain raises it for one visit, so nobody is shut in. Test: `drain-quest.test.mjs`.
  Left out: the three ways past the guards in act 1 (no fights yet), the boy as a figure, Col, EXP and standing.
- `iron-store.js` 黑市外圍鐵料庫房：依 `quest-f031-sq-ironworks.md` 第二幕建造。One climbs in through the open grate at the west edge of the slum (`OPEN_GRATE` in `waysides.js`); its strong door is the one in the alcove of the black market (`strongDoor()` draws both sides). There is no picture of it.
  Rules in `links.js`: the grate needs `flag_f031_sq_rival_mentored` (`STORE_GRATE`), the door from the market is open, and the door into the market keeps the market's own lock. With `DOOR_LOCKS = false` all of them are open. That flag belongs to `quest-trial-rival.md`, which is not on the page yet: with the locks on Zhou Yi does not open up and the grate stays shut.
  `variant` 1 is the room after the fire. `start()` draws guards, the light they see by, Zhou Yi, flames and soot.
- `iron-quest.js` 《灰燼下的鐵器鋪》的狀態機：stages, flags, karma and all words (no DOM, no three.js). Zhou Yi by the weapon rack in the arena → the ring in the ruin → one of three clues → the ledger in the storeroom → Lu Hengshan in the garrison hall (`flag_f031_sq_ironworks_reported`, karma +10) or the oil casks (`flag_f031_sq_ironworks_avenged`, karma -5).
  The clue decides the watch: neighbour = 1 guard, but the shelves must be searched first; lock = 2 guards; digging = 3 guards.
  `store-guards.js` holds rounds, sight and cover; `store-guards.test.mjs` proves for every watch that there is always a way to the ledger and back unseen, and that the endings exclude each other. Whoever is seen for `PATIENCE` seconds is put outside the grate; ledger and clues stay.
  Left out: S5 (the main story is not on the page), Col, EXP, standing and items (no purse), the three days in hiding (Zhou Yi is simply gone), fights. Nothing is saved: leaving the game starts the quest over. Guards slide along with a slight bob; the models have no walk.
- `steel-rim.js` 鋼鐵邊緣: `createFarSteel()` paints the underside of the next floor and ten vast pillars at 3.5 km, the true rim of a floor 7 km wide, on a box round the camera (one draw call). The sky and the clouds behind them are the shared ones; the lid is almost clear overhead, so the clouds on it show. Shape and light follow how the novels and the anime describe a floor (rim open to the sky but for the pillars, one smooth lid above); no picture was copied. The height is stretched from the true 400 m to 900 m, as at 400 m the underside would hardly show. The truss in the cliff is one mesh (`createSteelRim`), not walked on. `steelRail` is the railing of the lookout; `rimRailings` sets seven broken pieces along the edge of the wood. The number of pillars is an AI proposal. Worst measured frames with the shadows drawn again, highest quality: 114 draw calls and 1,186,408 triangles from above, 118 and 1,152,669 while playing with a sword skill running. Little is left of the limits (120 / 1.2 M).
- `slum-ruin.js` 廢料場：the burnt stall (`RUIN`) and where the people of the quest stand outdoors. `viewer.showPeople(zone, there)` sends Zhou Yi from the arena to the ruin. The survey picture does not show the ruin yet.
- `outskirts.js` 城鎮外圍：roofs, beacons, buttresses and roofed walks on the baked town wall; the grey forecourt of the south gate instead of the white one of the model; crest banners and fires along the avenues; palisade, watch-post and goods at the edge of the slum; the landing on the lake; the woodcutters' camp; groves of pines in the meadows (`meadowPines()`), none within 45 m of the wall. The camp and its two roads (`ROADS`, `FOREST_ROADS` in `mud-ground.js`) are not on the picture of the map.
  People further than 170 m from the camera are not drawn, those behind it only cast their shadow (`villagers.js`), the mine rock casts none while the town is lit (`world-engine.js`), and the roots and logs of the wood are cut into blocks so that those behind the camera are skipped (`forest-floor.js`). Together that pays for all of the above.
- `farm-models.js` 田野模型: field stones, dry stone walls (`dryWall`: two faces in courses, cope stones on edge), hay ricks round a pole, hedges, covered wagons, sacks, charcoal clamps, shaped after photographs of real ones; used by `waysides.js`. Hay, leaves and sprays do not stop a player, so `rick` and `hedge` hide a solid `timber` core. Materials for them in `building-kit.js`: `ropestraw`, `leaf`, `leafspray`.
- `waysides.js` 路旁工作地: caravan yard, walled fields and hedges, charcoal kilns, gardens and drain grates of the slum, quarry yard, rockfall fences, clearings, jetty, boathouse, quay walls, outfall, the lookout where the south-east forest road ends (`lookout()`: terrace, shrine, broken watchtower), and the mist below the edge of the floor (`createMist()`). Where they lie is in `mud-ground.js` (`YARDS`, `GLADES`, `FIELDS`, `HEDGES`).
  `BEHIND_WALL` names the works that are not drawn while the camera is in the town and lower than its wall; `aimSun()` in `world-engine.js` decides that, together with the carpet of the wood. The rocks of the island and the mine cast no shadow while the sun is aimed at the town, and people cast none while nobody is within 55 m of the camera (`SHADOW_DISTANCE` in `villagers.js`).
- `drawbridge.js` 正門吊橋：the leaf turns on its hinge at the gate; the winch behind the gatehouse and the bell on the last pier of the bridge both work it. `drawbridge-lift.js` holds the movement and the rules (no DOM, no three.js), tested in `walk-ground.test.mjs`.
  Leaf and winch wheel are parts of the batched buildings and move by `buildings.moveModel()`; the chains are one instanced mesh. `ground.setGap()` closes the road from the moment the leaf starts to rise until it is down again. It starts lowered, is not saved, and stands still while the player is in a room. On the map view the place has a button for it.
  With the locks on, the guards do not lower it for karma -50 and below (README of the floor); the winch and the old drain still work.
- `ways` in a room are doors to other rooms: corridor and sanctum, market and drain, market and iron storeroom, drain and sanctum. A `closed` room has no way outdoors. `steps` are places where a quest has something to do.
- Shaders of a room are prepared while the screen is dark (`roomReady()`); drawing starts after that.
- The sanctum reads its four pillars and camera limits from `combat` in `blockout.json` (48 m across, 18 m clear). It is a room to look at: the boss fight is not built.
- Entry conditions come from `links` (next section).

## 地點連結 / links between places

`blockout.json` 的 `links` 列出 18 條相連路線，來源為 `export_blockout.py`；`docs/demos/floor-031/links.js` 負責讀取，頁面、測試與步行玩家共用。
Each link joins two map markers and works both ways. `kind`: `walk`, `door` (a fade, and a room if one exists) or `tunnel`. `via` names the town gate, `at` the place of the door.

- `lock` holds only from `from` to `to`, so nobody is shut in. Black market: karma of -20 or lower, or `flag_f031_trial_dirty_win`.
- The locks are switched off for now: `DOOR_LOCKS = false` in `index.html` opens every door to the player. With `true`, doors go by the outcome of the last trial after the first LINK START. Nothing is saved: a reload starts over.
  **TODO / 待辦：開始編寫主線任務時，把 `DOOR_LOCKS` 改回 `true`。** When work on the main story quests starts, set it back to `true`, then test the black market both ways: closed with good karma, open at -20 or lower or with `flag_f031_trial_dirty_win`. Anyone inside can always leave.
- `built: false` = no model yet; no link uses it now. `room` names the room of a tunnel: on the map view its button shows that room first, then the other end.
- With the locks off anyone can turn the wheel of the sluice. With the locks on the wheel needs the quest, and the messenger only speaks to those the market would let in.
- On the map view the buttons move the camera; after LINK START the player walks the same routes.
- `validate_floor_031_blockout.py` rejects unknown places, places that no link reaches, and flags that the floor's documents do not mention.

## 共用系統 / shared systems

- 天空 (S04, `docs/shared/sky`): `sky.js` uses the clock, sun, moon, stars and clouds of the whole tower. The floor only adds its three weathers (`WEATHER_PRESETS` in `world-data.js`: tint, own clouds, fog) and the steel. A player sees the hour of the story (`setStoryTime()` in `world-engine.js`, `setStory()` in `sky.js`): morning on arrival, night from the moment they wait in the guest room, the next morning after it. Only the picture changes (#305): the tower clock (JST) goes on, and the shooting stars shared by all floors are left out. The shared sky has no way of its own for this yet; use it here when it comes. The buttons Live / Day / Dusk / Night are for the view from above only and end with LINK START. By night a little extra light stays so that one finds the way.
- 小雨 (S04, `docs/shared/near-weather/`): `rain.js` 接共用近景雨絲與共用天空的雨。本層另加濕潤地面，以及玩家步行時依 `walk-ground.bin` 停在屋頂、落地濺水的雨滴。室內不下雨，材質也是乾的。
  The shared drops fade while the camera is under a roof; our own drops (`createShower`) ask `lands(x, z)` where they end, so one can stand in a gateway and see it rain outside. No sound yet.
  積水 `pools.js`：下雨約 10 秒後石縫先積水，約 30 秒後出現水窪，80 秒滿；雨停後 150 秒乾。`waterBeds()`（`walk-ground.js`）由 `walk-ground.bin` 算出哪裡能積水：露天、平坦、低處與牆腳較多；屋簷下、坡和樓梯沒有。水面映天色，遇牆轉暗（沿高度格走幾步，不是真的鏡面，照不出人物）。It is drawn inside the ground materials, no extra draw calls. New ground materials have to be named in `GROUND`.
- 技能 (S11, `docs/demos/floor-001/palette.js`, `practice.js`): quick bar, keys and practice page are those of floor 1 and are kept for all floors in the browser. `index.html` must import `palette.js` with the same `?v=` as `practice.js`, or there are two bars (tested).
- 動作與劍光 (`docs/shared/avatar`, `docs/shared/sword-trail`): `sword-skills.js` plays the shared movements on the body of floor 1 (`player-run.glb`, the one they were made for). A sword skill has the light of floor 1 (`floor-001/skill-light.js`), a plain cut the trail along the blade. The sword is on the back until it is needed. Damage exists only in the trial of swords (`quests/duel.js`); there a sword skill hits twice as hard as a cut (`SKILL_TIMES`), and one can neither walk nor parry until it is over.
- 狀態 (S36, `docs/shared/status-hud`; HP from `docs/shared/stats`): place, level, HP, objective, skill name. Only the trial of swords costs HP.
- 選單、登入、觸控 (S02, S01, `docs/shared/aincrad-hud`): quality and "reduce motion" act on the sky. The switch 顯示小地圖 hides the small map; the one for sound does nothing yet.

## 步行 / walking

`LINK START` 後玩家站在轉移門前，可步行穿過四座城門、貧民窟、森林、礦谷與要塞，並進入所有走得到的門。場上沒有怪物；唯一的戰鬥是演武場的試劍會。
Keys: WASD or arrows walk, Shift runs, drag turns the camera, F enters, leaves or talks, G kicks up sand in the trial, Space dodges, a click cuts, the right button parries, 1/2/3 are the sword skills (keys can be changed on the skill page), M menu. Touch screens get `docs/shared/aincrad-hud`.

- `floor31-game.js` is the player, `walk-ground.js` the collision: a grid of 25 cm cells with the height of the floor and of what stands on it, measured from the drawn models. Cloth, leaves and loose litter do not count; tree trunks do.
- **Rebuild `walk-ground.bin` after every change to an outdoor model**: serve the repo root (`python -m http.server 8000`), open `http://localhost:8000/floors/floor-031/tools/build_walk_ground.html`, press the button, move the file to `docs/demos/floor-031/`, run `walk-ground.test.mjs` (limit 600 KB). `allowed()` in the page lists where people may go: town, island and wood up to the edge of the floor. The page also lists doors nobody can reach. Rooms need no file; they are measured on entry.
- A dry wall with stretches of hedge and boundary stones (`BOUNDARY` in `mud-ground.js`) stands along every line where `allowed()` ends the walkable ground. Change one, change the other; `walk-ground.test.mjs` looks for bare edges.
- Under the trees and in the mine valley there is more ambient light than in town (`SHADE_LIFT`, `lightShade()` in `world-engine.js`).
- Too big? The browser packs lightly. Pack the same data harder, nothing is lost: `python3 -c "import gzip;p='docs/demos/floor-031/walk-ground.bin';d=gzip.decompress(open(p,'rb').read());open(p,'wb').write(gzip.compress(d,9,mtime=0))"`
- 9 of 193 doors stay out of reach: back doors of slum houses that open into closed yards. The yards within `YARD_WALK` of the middle of the slum (`slum-houses.js`) are open on the side of the town, from the passage south of the `slum-alley` landmark; those of `OPEN_YARDS` are open on both sides. A person needs about 0.8 m between two walls: whatever is narrower but looks like a way through should be widened or boarded up (`BOARDED`). Every door of the citadel can be reached.
- The story opens with a film of 24.5 s in the real scene (`SHOTS` in `quests/arrival.js`; no video file), every time the page is opened and the floor entered (nothing else of the story is kept either), again from the journal; it is always in the morning, and the sky goes to the hour of the story in the dark at its end; it can be skipped.
  Then Lin Mo, waiting at the edge of the teleport plaza, comes up to a player within 11 m, talks, and on a yes leads the way to the arena, waiting for those who fall behind. Whoever finds the arena alone meets him there. Test: `arrival.test.mjs`.
  On the way he stops once (`SHOW`) and the camera shows him and the inn, then its door (`INN_SHOTS` in `quests/arrival.js`; F, Space, Enter, Esc or the button skips it). For whoever ran more than 9 m ahead it is only a line. He looks at the inn and does not point: his arm is one piece with the cape. `fill` in `walker.js` lights his face for it.
- The hall of the inn is alive (`rooms/inn-guests.js`): Bai Xiaoman wipes the bar, six guests sit, drink and talk, and one at a time gets up, goes out by the door or comes in. Places and order: `quests/seats.js` (test: `inn-guests.test.mjs`); walking, sitting and reaching hands: `quests/moves.js`.
  The tables stand where `TABLES` in `seats.js` says; `drawInn()` in `house-rooms.js` builds the benches at the same distance (`BENCH`). People between the camera and the player, or right beside the camera, fade out; `interior.update()` needs the point the camera looks at for it.
  The shared skeleton ties hanging hands to the legs. `quests/arms.js` binds the arms of `townswoman` and `merchant` along their real bones; `traveller` and `smith` keep their arms down (`STILL`), as their models are not whole under cape and apron: they hold no mug.
  While somebody plays he is no longer one of the crowd (zone `linmo`) but has a skeleton of his own (`quests/walker.js`), in blue. The horn is made in code (`quests/horn.js`). Lines in `GUIDE_LINES` are drafts, in Chinese only.
- The trial 試劍會 has two bouts: the semi-final against Shi Lei (`OPPONENTS.shi` in `quests/duel.js`: slow, only the lunge and late the double cut, no sand) and the final against Zhou Yi. The list of the last eight stands on the screen (`#list`) before each bout and on a board in the arena (`quests/list-board.js`); both read `quests/tournament.js`. A lost bout is fought again. Only the final counts for karma, prize and visitors.
  After the final comes the film of the trophy, about 20 s, played in the game itself (F, Esc, Enter, Space or the button skips it): shots, places and words in `quests/award.js`, the people and hands in `quests/award-stage.js`, the cup in `quests/trophy.js`, cheers or boos in `quests/crowd-sound.js` (made in code). If its figures do not load, the winner gets the prize without it. The cup then stands in the guest room. Test: `goals.test.mjs`.
- Quest marks and the way 任務標記與指路: "!" over somebody who offers a quest, "?" over somebody the quest leads to, both on the map too; only quests that can be played have one (`quests/goals.js`, the look in `quests/marks-view.js`). While its owner walks, the mark is a small gilt stone that neither floats nor turns; its place is read anew in every frame. The game step runs just before the picture is drawn (`setBeforeFrame` in `world-engine.js`), so camera, marks and picture belong to the same moment. In a duel the camera goes along at once with a player who circles the opponent (`followCircle`); steps of the opponent it follows softly. The small map `#mini` (`mini-map.js`: the survey of `map.html`, up = where the camera looks; the shared setting 顯示小地圖 switches it) has the followed goal on it, at the rim if it is further away; the journal says which quest that is. T (or a tap on the distance below the map) draws the way on it, and on the big map, until one arrives or presses T again (`walk-path.js` searches the walking map, a little in every frame). The mark `#way` in the picture stands there for six seconds after T or a new goal, within 20 m of the goal, in rooms, and always when the small map is off. A tip says what is new, and offers T once to whoever has walked 40 s without getting nearer (`quests/way-help.js`). There is no line on the ground any more.
- The final is a duel with Zhou Yi: talk to Lin Mo in the arena, then speak to him again to see the list and begin. Rules in `quests/duel.js` (no DOM, no three.js; test `duel.test.mjs`), what one sees in `quests/duel-stage.js` and `quests/duel-fx.js`: the ground his next blow will hit (drawn with the numbers of the rules, `inArea`), a glint before it, the light of his blade, a flash and a short stop where a blow lands. The ideas come from effects of 00gamedevs.com (Red Rectangle Spell Indicator, Crimson Slash Hit, Prismatic Crystal Block, Dust-Raising Shockwave); the code is our own. He has three attacks (`ATTACKS` in `duel.js`): the lunge (orange lane: parry it or step aside), the double cut (orange fan: parry twice) and the sweep (crimson, hatched: it goes through a parry, so step back or dodge). Lin Mo calls the last two out the first time. The idea of a different answer to each attack comes from floors 24 and 93. The balance is only tried with simple simulated players (`duel.test.mjs`), not with people.
  A duel opens from the side with both in the picture and swings round behind the player during the countdown (`OPENING` in `floor31-game.js`; not on upright screens, nor for those who want little motion). Lin Mo stands west of the ring meanwhile (`REFEREE`): his usual place is where the camera begins. Whoever stands between the camera and the player is left out of the picture (`BLOCKING` in `villagers.js`, `blocksView()` in `floor31-game.js`).
  Training swords, 300 s; 30 % HP or a foot over the white line (radius 7 m) loses. Honorable = on HP, tactical = over the line, dirty = sand was thrown; a loss changes nothing and can be tried again.
  During the duel "forward" is toward the opponent and the camera stands low, near and to the side, and looks at a point between the two (`DUEL_CAMERA` in `floor31-game.js`; `CAMERA` is the one of a walk). Whoever turns the camera keeps it for 1.5 s; the people of zone `arena_floor` make way (`arena_line` in `world-engine.js`). Zhou Yi's iron quest opens after the trial. The winner gets 3,000 Col (`PRIZE`); with 6,000 EXP (`REWARD` in `quests/progress.js`; no levels are worked out). The spoken lines (`DUEL_LINES`) are drafts for the floor keeper, in Chinese only until the floor is finished.
- The night after the trial 晚上的訪客: Lin Mo names four places to sleep (`quests/lodging.js`: inn 600 Col, room with a view of the citadel 1,100, bunk in the slum 100, camp outside the south gate 0); one may also go to any of them unasked. One pays on lying down; without the money one is told of the cheaper ones. The inn goes over bar, stairs and door 3, the others have a bed to press F at. Then it gets dark and the sides that took notice come: by door or window at the inn, by the door in the room with a view, on foot in the slum and at the camp. Talks in `quests/night-visit.js`, words of Lu Hengshan and Bai Xiaoman in `quests/visit-lines.js` (by the floor keeper), rules of the sides in `quests/factions.js`; none of them has DOM or three.js. Tests: `night-visit.test.mjs`, `lodging.test.mjs`, `factions.test.mjs`. The answers stand in `#choice` of `index.html` (keys 1 to 5, a click or a finger).
  `state.faction` is only the side that likes how the player has won; `state.joined` is the one they have joined (`'Order'`, `'Neutral'`, `'Black Market'`, null), `state.considering` those they think about. An answer has points, the place adds its opinion, and from 2 points on (`ENOUGH`) the terms are the better ones. The notices beside the stairs (free) and the news of Bai Xiaoman (300 Col) open better answers. They come on that night only; later one goes to them: Lu Hengshan by way of the guards, Bai Xiaoman at the bar, the messenger in the black market. Changing sides asks first and costs one step of standing and the terms, for good; karma stays as it is. `closed` in `createNight` is there for the second act, which is not built. `offers` lists who still waits for an answer; each has its own mark, and the journal chooses which one the arrow follows. Whom the inn turns away (karma -50) is taken in by the messenger of the black market.
  Two guards stand at the gate of the citadel (`quests/castle-gate.js`, test `castle-gate.test.mjs`): members of the Order walk in, those with karma 20 or an invitation are led to Lu Hengshan and back, others stay outside.
  Upstairs is `rooms/inn-landing.js`: five doors, all answer, only the booked one opens. Stairs need no key (`autos` of a room in `rooms/interiors.js`), with a short fade between the floors.
  The notice board: words in `quests/notices.js`, board and printed papers in `rooms/notice-board.js`, the reading panel `#board` in `index.html`. F opens it, the arrow keys, WASD, a click or a finger turn to another paper, F or Esc closes it; a yellow dot marks a paper not read yet. `waits: true` = that quest is not built, and the paper says so.
  Not built: the discounts and badges of the better terms (words only), quests of the Order and the merchants after joining. Lu Hengshan, Bai Xiaoman and the scout wear the bodies of the crowd (guard, townswoman, ranger). The lines are drafts, in Chinese only.
- Saving 存檔: `quests/progress.js` keeps the floor in the shared save (`docs/shared/aincrad-save`): `floor031_world` = karma, Lin Mo met, the trial, the night (place, sides, who has been), both side quests, notices read; the flags of the trial, the sides and the quests; Col and EXP. It writes whenever something changes, and only what has changed. The prize goes through `claimReward`, a bed or the news is paid in the same write as what it is for. If the save cannot be read or written the floor can still be played and says so (`#save-note`); a damaged save is left as it is, and there is no button here to repair or restart it. `?dev=1` begins afresh and keeps nothing: use it to try the three ways of winning. Test: `progress.test.mjs`.
- Sharpness: `createPixelBudget()` in `world-engine.js` limits the pixels per frame and lowers the resolution while frames stay slow.
- Not built yet: the heavy gate behind it (重閘), whose grille stays up.

## 入城市集 / arrivals market

`docs/demos/floor-031/assets/architecture/town-market.js` 取代 GLB 內轉移門與南門之間的白色石台：二十六個攤位、水井、公告板、餐桌與推車。
Our own design; there is no picture of it. Position: `town.market` in `blockout.json`. The 10 m avenue to the south gate stays free. Its people are in the same file (`marketPeople()`).
The first row of four stalls stands before the south gate (`STALLS`); the lanes on both sides of the teleport gate are the list `QUARTERS` in world metres. `GOODS` has nine kinds of wares. After a change rebuild `walk-ground.bin`, as stalls are solid.

ai_assisted: true · human_reviewed: false
