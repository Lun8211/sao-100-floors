---
floor: 26
name_zh: "第 26 層：大樹之丘與領頭羊鎮"
name_en: "Floor 26: The Great Tree and Bellwether"
status: "beta3d"
floor_keeper: "@justatipfromthedeadsequoiatree"
canon_anchor: false
diameter_km: 7.5
recommended_level: "40-43"
biome: "Open rolling grassland, a giant tree on the central hill, flock trails, three working villages, hollow ground under the turf, and a labyrinth crossed by tapping the floor"
ai_assisted: true
ai_role: "The floor keeper proposed the hilltop tree and its view, the flocks, the cottage-and-stone-wall town, the villages, the sensory mood and the characters of the shepherd and the scout, chose the collapsing ground and the day-night cycle, and picked the main tune for the music; AI proposed and wrote the story, boss, numbers, both language editions, the music and the sounds; the keeper has read all of it in English and listened to all the music and sounds; @HentaiP proofread the Chinese of the three characters, the main story and the three side quests (with help from AI, reading all of it); @Lun8211 proofread the Chinese of the boss, items, sounds, environment and map (reading all of it); the Chinese overview still needs a person to check it"
human_curator: "@justatipfromthedeadsequoiatree"
human_reviewed: false
---

# Floor 26: The Great Tree and Bellwether (English Edition)

> You step out of the Teleport Gate into sunlight, but the air is cold, and clean enough to wake you up. A breeze lifts your hair and carries the smell of fresh grass. Small birds cheep overhead, the wind brushes softly past your ears, and down the hill, sheep are calling to each other. On the hill straight ahead, one enormous tree stands alone against the sky.

[繁體中文主頁](./README.md) | [Floor Boss](./boss.md) | [Sensory Environment](./environment.yaml) | [Audio Spec](./audio.md)

This edition follows the Chinese README section by section, and adds a short boss table because `boss.md` is only in Chinese. If the two differ, the Chinese version applies.

**In one line:** people walk where the flocks walk, but the goats that lead them are, bite by bite, killing the tree that holds the ground together.

**Act:** Act III, "Hearth & First Tragedy" (F021–F030). 7.5 km across, recommended level 40–43, about 25% steel visibility. The story follows the Floor 25 disaster (2023-03-31), and the first people up the stairs are the ones who survived it. `lore/STRATA_BIBLE.md` places Floor 26 among the transition floors, so it starts by letting them catch their breath. **No magic:** the ground collapses because the roots under the turf have rotted, and the goats give warning because their hooves feel it first.

**Status:** v0.5, a written spec plus original music and sounds. The theme, the map, the direction of the boss, the main characters, the main story, three side quests, the special items and [`map.yaml`](./map.yaml) are all written, and [seven pieces of music and 71 sounds](./audio.md) are finished. @HentaiP has proofread the Chinese for the three characters, the main story and the three side quests, with help from AI and reading all of it. @Lun8211 has proofread the Chinese for the boss, items, sounds, environment and map, reading all of it. Only the Chinese version of this overview hasn't been checked yet. A first [3D version](https://waterdolphinkiller.github.io/sao-100-floors/demos/floor-026/) is online, where you can walk around the hill, the Great Tree and the town of Bellwether, meet Halden, his dog Burr, and Wren, and bring back the lost lamb. The rest of the floor hasn't been built in 3D yet. Numbers marked **[provisional]** have no upstream source and still need tuning.

**Original work:** the project index lists this floor as free original space. A public search on 2026-12-24 found no named description of Floor 26 in the original story, but the books and the full SAO Wiki tables were not checked. Everything here is original to this project. If a conflict turns up later, the original work takes priority and this floor will be revised.

## 1. Map & Spatial Layout

The floor is rolling grassland that rises toward the middle. The Great Tree stands on the central hilltop. The stairs from Floor 25 are to the north; the main town, the builders' village and the labyrinth lie to the south; the shepherds' village is to the west and the farmers' village to the east. The town and all three villages sit low in the folds of the hills, so you see them all at once only when you reach the top.

- **Bellwether**: the main town, with the Teleport Gate. A few dozen cottages, most of them wooden and some of brick, with low stone walls winding between them, their corners polished by passing sheep. The gate square faces north, straight at the Great Tree. The first settlers built where the flocks chose to sleep. They thought it was luck, but it was the most solid ground in the hills. The town is named after the bellwether, the animal that wears a bell and walks at the head of a flock. Here, that animal is a goat. An inn room costs 380 Col a night [provisional].
- **The Great Tree**: 86 m tall, with a crown 120 m wide and a trunk 14 m across at the base. It takes twenty-eight people holding hands to circle it [provisional]. It is covered in pink blossom, except on the east side. The hilltop is 110 m above Bellwether. On the east slope, most of the roots lie above the ground.
- **Longfold**: the shepherds' village, to the west. The flocks leave at dawn and come home into the setting sun.
- **Eastfallow**: the farmers' village, to the east, ringed by wheat. From the hilltop you can see several round, dark patches in the fields. They look like ponds.
- **Beamwright**: the builders' village, to the south. Every morning it sends people out to fill the holes that opened the day before.
- **The Stairhead**: directly above Floor 25's labyrinth tower. The riveted top of a steel pillar sticks out of the grass beside the stairs down. It is the first piece of the steel castle players see here.
- **The Hollow Tower**: the labyrinth. Some of its flooring is solid and some is hollow, so you tap before you step.

| Place | Coordinates (east, north), km | From the tree | Notes |
|:---|:---:|---:|:---|
| Stair exit (from Floor 25) | `(0.0, 2.2)` | 2.20 km | Lines up with `f025-ironclad-spire` in Floor 25's `items.yaml` (`[0.0, 2.2, 0.4]`) |
| The Great Tree | `(0.0, 0.0)` | — | Center of the floor and origin of the coordinates |
| Bellwether | `(0.0, -1.0)` | 1.00 km | Teleport Gate square |
| Longfold | `(-1.9, -0.4)` | 1.94 km | |
| Eastfallow | `(1.8, -0.5)` | 1.87 km | |
| Beamwright | `(0.5, -2.0)` | 2.06 km | |
| Northern ridge | `(-0.6, 3.4)` | 3.45 km | Bare rock, out of reach of the tree's roots (see the choice in section 3) |
| Labyrinth tower (the Hollow Tower) | `(0.8, -2.8)` | 2.91 km | 0.84 km from this floor's rim, and 0.79 km from the rim of Floor 27's disc (7.4 km across) |

Floor 27's stair exit is set to the same position (see section 8). For routes, landmarks inside the villages, where the hollow ground is, and where each character is at each time of day, see [`map.yaml`](./map.yaml).

```text
                   [Stairhead] (from Floor 25)
                       │ 2.2 km, north slope
                       ▼
[Longfold] ─────── [THE GREAT TREE] ─────── [Eastfallow]
                       │ 1.0 km, south slope
                       ▼
                  [Bellwether] (Teleport Gate)
                       │
                  [Beamwright]
                       │
      [Hollow Tower] ──> [Rooftop meadow, boss room] ──> Floor 27
```

**Two ways up the hill:** groups coming up the stairs take the north slope. They can see the tree the whole way, but not what lies behind it; it's about 18 minutes on foot. People arriving by Teleport Gate take the south slope, about 8 minutes. Both paths meet at the top, and that's the only place the villages come into view.

**Four stages of the Hollow Tower:**

| Stage | What's there |
|:---|:---|
| The door | The first stretch of flooring that is part solid, part hollow. Solid boards sound dull when tapped; hollow ones ring, and the dust on them jumps. Anyone without the crook can throw a stone to test them |
| The dead-root stair | Dead roots climb the steel beams and serve as steps. Some snap underfoot. Wren leaves chalk marks on the steps that hold |
| The still floor | The only level with no wind. All you hear is tapping, so players learn to tell solid from hollow before the boss |
| The rooftop meadow (boss room) | A round field of grass, 54 m across with 20 m of headroom |

**Where the steel castle shows:** the pillar top at the Stairhead, the shadow of the floor above, the riveted plate at the bottom of every collapse, and the railing around the rim. At sunset, that railing glows as one thin line.

| Area | Safe zone |
|:---|:---|
| Bellwether and the center of each village | Yes |
| Under the tree's crown, 60 m radius | Yes. No monsters appear, and the ground never collapses |
| Hills, wheat fields, the Stairhead, the Hollow Tower | No |

## 2. The Core Rule: Follow the Flock

The central hills are a layer of soil spread over a steel frame, and the roots that reach about two kilometers out from the tree hold it in place. When a root dies, the soil drains away through the gaps in the frame, and the turf is left hanging over nothing. From above, you can't tell.

Goats are cliff climbers and test every step before they trust it. When a root snaps under the turf, their feet know first. Sheep have the same kind of hoof but not the habit; they simply follow the goats in the lead. There are eight flocks on the floor, each about forty sheep and six goats, and only the goats wear bells [provisional]. Before the lead goat moves its flock to new ground, it always looks back once.

| Order | Before the collapse | You hear | You see | What to do |
|:---:|---:|:---|:---|:---|
| 1 | 20 s | Birds stop | Small birds fly up from the grass | Stop and look at the flock. A passing falcon silences birds too, so don't trust birds alone |
| 2 | 12 s | Goat bells stop; only wind | Every goat looks up, turns the same way and takes one step | The side they step toward is solid ground. Start moving that way |
| 3 | 6 s | Hooves | The flock starts to run | Run with them |
| 4 | 3 s | Grass roots tearing | A curved crack opens in the turf | Get out of the area the crack encloses |

- The first three warnings need an awake flock within 60 m of the spot that is about to fall. Small birds feed on insects around the flock, and they go quiet the moment the goats hesitate. The fourth warning always happens, day or night.
- Every warning has both a sound and a visible sign, so players who can't hear or can't see well can still read it.
- A collapse is 6–14 m in radius and 5–9 m deep [provisional]. The fall costs 20% of maximum HP and can't kill you. What can is the pit badger at the bottom. You can climb out on the dead roots in about 25 seconds.
- A hole stays open until the next morning, when people from Beamwright fill it.
- The flock's paths are safe, but lost lambs, herbs and people in trouble are never on them.
- The flocks and the sheepdog belong to the villages. Players can't hurt them, and they drop nothing. Only hill foxes can harm them, and only lambs that have strayed. So the goat problem can only be solved by persuading people.

### Day and night

A full day lasts two hours: 50 minutes of it are afternoon, and the night is only 25. On each player's first visit, the view starts in the afternoon.

| Time | Length | From the hilltop | The flocks | Who can warn you early |
|:---|---:|:---|:---|:---|
| Morning | 25 min | Mist in the low ground, first birds | Halden leads them out of Longfold | The goats |
| Afternoon | 50 min | Clear sky, the whole floor in view | Spread around the hill, mostly on the east slope | The goats |
| Sunset | 20 min | Golden slopes; the rim railing glows as one line | Heading west for home, bells growing fainter | The goats |
| Night | 25 min | Village lights, stars, and one lantern moving slowly across the hills | Asleep in Longfold | Burr, or the crook |

At night the flocks and birds are asleep, so the first three warnings don't happen. Players can stay in town or under the tree until morning. Or, once Halden is asleep, they can borrow Burr. He goes with one party at a time, returns at dawn, and stops and whines when there is hollow ground within 30 m. Players who have the crook can also tap the ground to test what lies within 2 m.

**Why this floor sets its own time (shared sky rule):** the heart of this floor is sitting under the tree while the light goes through a whole day. If it followed real time, people who can only play in the evening would never see the afternoon or the sunset, so this floor plans a permanent two-hour cycle. An override like this normally changes only what the player sees, while quests follow the JST tower clock ([decision in #305](https://github.com/waterdolphinkiller/sao-100-floors/issues/305#issuecomment-7880816217)). This floor has an approved exception: the flocks' routine, the night-time warnings, the holes being filled each morning and the quests tied to a time of day follow its own cycle (see section 9). Everything else, including saves and cross-floor sync, still follows the tower clock. The shared sky can't override the outer sky yet, so in the 3D version only this floor's own sky follows the two-hour cycle. The sky beyond the rim still follows the tower clock.

### Under the tree

> The path climbs for so long that you stop looking up. Then the ground levels out, and the whole world opens below you.
>
> Bellwether is a handful of rooftops and a few threads of smoke. Three villages sit hidden in the folds of the hills, and the flocks drift between them like the shadows of clouds. A little farther out, the land simply ends, and there is only white cloud and sky.
>
> You sit down against the trunk. The sun is warm, the wind is cold, and the leaves overhead all move together, slowly, and then go still. Somewhere a bird calls. A bell rings below. You only meant to stay a minute. How long you stayed, you don't know, and it doesn't matter.

There are no monsters here, no quest prompts and no timers, and nobody talks about death. Five seconds after you sit down, the interface fades away. The longer you sit, the more you notice. When you stand up, the interface returns. Apart from the seed at the end of the main story, there is no reward here, and nothing is counted.

| Sitting for | What you notice |
|---:|:---|
| 0 s | The wind, and the leaves of the whole tree |
| 20 s | Goat bells far off, and someone chopping wood in town |
| 45 s | A goat wanders over and lies down beside you. Once you've brought back the lost lamb, it's the lamb that comes |
| 90 s | Birds return to the branches overhead, and cloud shadows drift from the shepherds' village in the west to the wheat fields in the east |

This is a daytime visit while the flocks are still here. At night there is only the wind, the stars and that one slow lantern. Once the flocks have moved away, there are no bells, and no goat comes over.

**First sight, and later:** the clues are in plain view from the start. They just look charming.

| At first | Later you understand |
|:---|:---|
| Goats stand in the branches, and everyone wants a picture with them | They are eating the bark |
| Birds nest only on the west side | The branches on the east side are dead |
| The hilltop is pink with flowers and fallen petals | Only the living side of the tree still blooms |
| Burr refuses to walk on the east slope, however hard you pull | The ground there is the most hollow |
| The dark patches in Eastfallow's fields look like ponds | They are holes that were filled and sank again |
| The lead goat looks back once before it sets off | So does the Old Ram at the top of the tower. It means "keep up" |

## 3. Main Arc & Quests

**Main story: ["Walk Where They Walk"](./quests/quest-f026-walk-where-they-walk.md)** (quest files are in Chinese)

1. **Sit for a while:** climb the hill, see the whole floor from under the tree for the first time, then go on to Bellwether. There is no combat in this part.
2. **One missing:** one of Halden's lambs has wandered off the flock's path. Players meet their first collapse, and at the bottom they find riveted steel plate and snapped, dead roots. When they bring the lamb back, they get to name it.
3. **Three villages:** Eastfallow's fields are sinking. Beamwright fills holes every day, always finds dead roots in them, and has always assumed the holes broke the roots. Longfold says the goats are unusually fond of the east slope this year. Put together, the truth is this: the tree's living roots hold the soil of the hills in place, the goats strip its bark and exposed roots, and wherever the roots die, the ground goes hollow.
4. **The meeting under the tree:** Eastfallow is sure the flocks have trampled its fields into the ground, and wants them gone. Longfold refuses, and Beamwright only cares about evidence. The three villages meet under the tree to decide what happens to the flocks. Eastfallow is blaming the right animals for the wrong reason, and the player is holding the proof.
5. **The Hollow Tower:** Halden gives the player his crook. At the tower door Wren, who refused to guide anyone again, says, "Follow me." At the top waits the Old Ram.
6. **Back to the tree:** at sunset, you sit where you first sat and see what you changed. A seed falls into your hand.

### The meeting under the tree: do you say it?

The player has two pieces of evidence. The holes opened only yesterday, but the roots in them died long before. The roots went first, then the ground, so the fields weren't trampled down. The stripped bark on the east slope proves that the goats killed the roots. Halden has known about the bark for a long time and told nobody. Now one more person knows.

| | You say it | You keep quiet too | You wait for Halden to say it |
|:---|:---|:---|:---|
| **How** | Lay the dead roots in front of everyone, then walk them round to the east slope to see the stripped bark | Show only the dead roots, which clears the flocks. When someone asks what killed the roots, you don't mention the bark. Afterwards, Halden gives you a small nod | Earn the trust of all three villages, show Halden the dead roots at the bottom of a hole, then walk him to the tree |
| **Result** | The flocks move to the northern ridge, about 4 km from Longfold and too far to come home the same day | The flocks stay | The exposed roots are fenced, and each village gives something up |
| **Cost** | The people of Longfold leave with their flocks, and the village stands empty. Halden leaves Burr behind for travelers, but one dog can walk with only one party. The goats' warning is gone | The tree keeps dying. Eastfallow is abandoned, and Edda moves to the inn in town to bake bread | Longfold halves its flocks, Eastfallow gives up its western fields, and Beamwright takes apart its nearly finished hall for fence timber |
| **In the hills** | Collapses become rarer each day, but only Burr, the crook and the cracks can warn you | The goats still warn you, but the collapses slowly spread east, and toward the town | Collapses take a long time to ease off, and with half the goats gone, their warnings cover less ground. The fence is on the east slope, the most hollow ground on the floor, and players have to keep going there to mend it, so for now this is the most dangerous of the three |
| **Prices [provisional]** | Wool and cheese +20% | Flour and bread +15% | Timber +15% |
| **Under the tree at sunset** | The same view, with new leaves on the east side and no bells. After dark, the village in the west has no lights | The bells still ring, but the east branches are bare. After dark, the village in the east has no lights | Smaller fields, a ring of fence, new leaves, and only a few bells. After dark, all three villages are lit |
| **The seed** | Has put out a green shoot | Has a cracked shell, but is alive | Is two seeds joined together |

All three paths work, and none is the right answer. The choice doesn't change how strong the boss is. It changes the wilds, the prices, the sounds and the ending.

### Flags

| Step | What happens | Flag |
|:---:|:---|:---|
| 1 | Sit under the tree for the first time | `flag_f026_sat_under_tree` |
| 2 | Bring back the lost lamb | `flag_f026_lamb_returned` |
| 3 | Find a dead root in a hole | `flag_f026_dead_root_found` |
| 4 | See the stripped bark on the east slope | `flag_f026_stripped_bark_seen` |
| 5 | The meeting under the tree; only one can be set | `flag_f026_goats_moved` / `flag_f026_goats_kept` / `flag_f026_hill_shared` |
| 6 | Accept Halden's crook | `flag_f026_crook_received` |
| 7 | Defeat the Old Ram | `flag_f026_old_ram_defeated` |
| 8 | Receive the seed at sunset | `flag_f026_seed_received` |

Waiting for Halden to say it first requires the trust of all three villages: `flag_f026_trust_longfold`, `flag_f026_trust_eastfallow` and `flag_f026_trust_beamwright`. In that order, they come from bringing back the lamb, "The Sinking Field" and "The Holes Every Morning".

The side quests' flags, the lamb's name (`flag_f026_lamb_name`), and showing Halden a dead root before the meeting (`flag_f026_halden_shown_root`) are in the quest files.

### Side quests

- **["The Sinking Field"](./quests/quest-f026-the-sinking-field.md)** (Eastfallow, Edda): this field won't last the night. Do you bring in the wheat before it's fully ripe, or carry out the seed chest her grandfather left? There is only time for one.
- **["The Holes Every Morning"](./quests/quest-f026-the-holes-every-morning.md)** (Beamwright, Bram the foreman): spend a morning with the crew that fills the holes. You can finish it without fighting, by hauling timber, laying turf and learning to tell dead roots from living ones.
- **["The Lantern at Night"](./quests/quest-f026-the-lantern-at-night.md)** (Wren): from the hilltop you can see a lantern that takes the same route every night. Follow it and you find Wren, alone, checking the flock's paths. You can keep their secret or tell the town. If you tell, there's no lantern on the hills for three nights. After the meeting, players who found the original patrol record on Floor 25 (`flag_f025_tampered_log_found`) can tell Wren that the report was false, which sets `flag_f026_wren_truth_told`; the record itself stays at Ashwedge Outpost. Halden then says to Wren: "You told it straight. You were the one they lied to. I saw it, and kept quiet." Players who never found the record, or found it and said nothing, hear this instead: "You passed on what you'd heard. I saw it, and kept quiet."
- **Days without fighting:** shear sheep, make cheese, bake bread, mend stone walls. Cracks appear in the walls outside town as the main story goes on, a little closer to the houses each time. Mended walls crack more slowly.

## 4. Characters

- **Halden and Burr** (system NPCs): an old shepherd who says little, and says more to his dog than to people. He walks his flock around the hill every day, so you meet him whichever path you take. The first time, he looks at your boots, then at the grass ahead, and says only, "Walk where they walk." Burr is his sheepdog, named after the little burrs that cling to wool.
- **Wren** (a trapped player): a scout from the group that fought on Floor 25. They sit outside the inn all day telling jokes, but refuse to give anyone directions. "Welcome to Floor 26! The grass is soft, the soup's still hot, and nobody died today. ...Oh, I left out a word. 'Almost.'" When Wren's jokes stop, something is about to happen. Only under the tree is their silence a sign of rest.
- **Edda** (system NPC): a farmer in Eastfallow. Her grandparents cleared the field that began sinking this year. She and Halden have been friends for twenty years, and the hay his flock eats in winter comes from her family. This year, they are not speaking. When you first meet, she stops you: "Don't step there. That pond was a field yesterday."
- **Bram** (system NPC): the foreman of the hole-filling crew in Beamwright. He's a big, loud, cheerful man who remembers every hole they've ever filled. All his evidence is right, but he has it in the wrong order: he thinks the holes broke the roots.

| | Wants | Knows | Doesn't know |
|:---|:---|:---|:---|
| **Halden** | To keep his flock and grow old on this hill | The goats are killing the Great Tree | The tree's roots hold the land together. He thinks only the tree is at risk |
| **Wren** | Never to lead anyone again | They passed on Floor 25's report that the boss was slow and clumsy | The report had been altered before it reached them |
| **Edda** | For nobody else to lose their home to the sinking ground | Which field will sink next, and how fast | The fields sink because the roots are dying, not because the flocks trample them |

Halden knew, and didn't say. Wren spoke, but the words had been changed by someone else. Once the truth is out, both feel they harmed other people, which is why they understand each other.

Full character cards (in Chinese): [Halden and Burr](./npcs/npc-halden.md) | [Wren](./npcs/npc-wren.md) | [Edda](./npcs/npc-edda.md)

## 5. Ecosystem & Floor Boss

| Creature | Level | Where | Behavior and how to play it |
|:---|:---:|:---|:---|
| Rotroot longhorn beetle | 40 | Hollow ground, and the tower's dead-root stair | Its grubs eat dead roots, and the adults make a steady clicking. The more beetles, the less you should trust the ground |
| Hollow-turf mole | 40–41 | Under hollow ground | Tunnels after the grubs, joining small holes into large ones |
| Hill fox | 41 | Beside the flock's paths | Hunts stray lambs in groups of three, and walks in the flock's footprints too |
| Grass-shadow falcon | 42 | Above the fields and hills | Small birds fall silent when its shadow passes. If the goats don't look up, it's a false alarm |
| Pit badger (elite) | 43 | The bottom of holes; the hills at night | Moves into fresh holes and treats anyone who falls in as a rival for its den |

- **Food chain:** dead roots → longhorn beetle → mole → badger; lambs → hill fox; small birds → falcon. The more of the tree that dies, the better the first chain does.
- Sheep, goats and Burr are not monsters. There are no wolves here; those belong to Floor 28.
- **Models:** The sheep, the goats, the lamb and Burr in the 3D version are made by its own code and aren't in the ACL creature library yet. The creatures in the table above and the boss have no models. Check the library before making any. The closest entry today is Floor 56's highland goat (`proc_056_goat`), whose rights and cross-floor use still need checking.

**Floor boss: the Old Ram** (守塔公羊・蒼角). An old ram, 3.6 m tall at the shoulder. The iron bell around its neck has lost its clapper. It guards the tower and belongs to no flock. Five HP bars, recommended for 36 players at level 40–43.

Sheep normally can't sense hollow ground. With no goats to follow, this one taught itself to test every step, so its feet show you where it's safe to stand. The arena is a round meadow with a solid steel center and twelve outer sections of turf. Three are hollow at the start, and at most nine can fall. Under the turf runs a ring of steel beam that never falls. If you step on a hollow section, it drops 3 seconds later. Falling costs 15% of maximum HP, and the fall can't kill you.

| HP | What it's about | Main attack | The opening |
|:---|:---|:---|:---|
| Bars 5–4 | **Watch its feet.** Between attacks it walks the outer ring. Over a hollow section it sets its hooves in one narrow line, on the hidden steel beam | It taps the ground three times, then charges in a straight line (1.2 s warning, 26% HP) | Keep a hollow section between you and it, then let it charge. It's moving too fast to keep to the beam, so it brakes hard at the edge and can't move for 3 seconds. The section then falls, so you get only three of these |
| Bars 3–2 | **Run with it.** It looks back at you, walks a few steps, then runs one lap of the steel ring in about 25 seconds, at a player's normal running speed. This happens three times | Its hoofbeats loosen the soil and shake the steel ring. Only the 27 m of trail right behind it, where the grass is trampled flat, will hold you. Leave it for more than 3 seconds and you fall. Standing on the steel center costs 3% HP every 2 seconds, or 6% once more than 12 people are on it [provisional] | It stops for breath for 4 seconds, right beside the people who kept up |
| Bar 1 | **It moves only when the wind stops.** When the wind comes back, it stops, even in mid-charge | A silent charge at whoever is still attacking (1.4 s warning: the wind stops and every blade of grass goes still; 38% HP) | Attack while the wind blows. Each gust lasts at least 6 seconds. When it stops, so do you |

All floor long, the lead goats have looked back before setting off. Players who noticed will know what the Old Ram means. It has no flock, but it still looks back.

It doesn't shatter at once. It walks to the middle of the field, lies down with its head on its forelegs, and only then breaks into glowing shards. Its bell drops with a dull knock. Then, for the first time since the raid went in, you can hear the outside. If the flocks stayed, Halden is waiting at the foot of the tower with all of them, and the air is full of bells. If each village gave something up, there are only a few. If the flocks moved away, there is only wind. Full mechanics are in [`boss.md`](./boss.md) (Chinese).

## 6. Sensory Environment & Audio

| Sense | When all is well | Before a collapse |
|:---|:---|:---|
| Hearing | Birds, sheep, goat bells, light wind | They stop one by one, until only wind is left |
| Smell | Fresh grass | Damp soil and rotting roots |
| Touch | Cool wind, warm sun, springy grass | Once the crack opens, the ground feels soft and hollow |
| Sight | Animals spread out, grazing | The goats all look up, then run |

The most comforting sounds on this floor are also its safety signal.

- 12°C by day and 4°C at night, with a light wind of 1.5–4.5 m/s. **There are no storms.** Full parameters are in [`environment.yaml`](./environment.yaml).
- The hilltop has almost no music. The town, the four times of day on the grassland and the boss fight all have original music. The wind, birds, sheep, goat bells and other ambient sounds are separate files, so each one can stop on its own. The files and specs are in [`audio.md`](./audio.md).

## 7. Special Items

| Item | Type | How you get it | What it does |
|:---|:---|:---|:---|
| **[Seed of the Great Tree](./items/item-f026-seed-of-the-great-tree.md)** | Story keepsake (`key_item: true`) | At the end, sitting under the tree at sunset | Has no stats. It can't be sold, dropped or destroyed. Its shape remembers the player's choice (see section 3). Later it can be planted on other floors |
| **[Halden's Crook](./items/item-f026-haldens-crook.md)** | Story tool | After the meeting, on all three paths | Tap for 1.5 seconds to test the ground within 2 m: solid ground sounds dull; hollow ground rings and makes loose grass jump. It is not a weapon or a magic staff, and can't go in a weapon slot. It can't be sold, dropped or broken |
| **[Ramhead Hammer](./items/item-f026-ramhead-hammer.md)** | One-handed blunt weapon, Last Attack bonus | The final hit on the Old Ram | The first blow after a running start hits harder: +12% after 3 m [provisional]. Weighs 2.6 kg |

## 8. Links to Other Floors, and Overlaps Avoided

| Floor | Link | Status |
|:---:|:---|:---|
| 25 | The stair exit lines up with the Ironclad Spire, and the pillar's top shows through the grass. Wren's past comes from the altered report in "The Miscalculation of Floor 25", **without saying who altered it**. Floor 25 also points the rise of the Knights of the Blood at Floors 26–27; this floor leaves that to Floor 27's liaison | Wren's link agreed by Floor 25's keeper, @Complexcattt-1105 ([#860](https://github.com/waterdolphinkiller/sao-100-floors/issues/860)) |
| 27 | Warm mist smelling of sulfur and pine needles drifts down the Hollow Tower's last stairs, leading into Floor 27's opening | Tower position agreed by Floor 27's keeper, @james941022 ([#860](https://github.com/waterdolphinkiller/sao-100-floors/issues/860)) |
| 47, 60, 81, 100 | The seed can be planted on these floors. It grows into a small tree with a place to sit, and after a minute there you hear Floor 26's wind and birds | An idea. After this floor is merged, it goes to `lore/CROSS_FLOOR_THREADS.md` in a separate PR, and each keeper is asked. Floor 100 needs an RFC |

| Already on another floor | How this floor stays different |
|:---|:---|
| Floor 2: the old herdsman Baru and his cattle | Halden's story is about what he didn't say |
| Floor 10's boss: the bamboo goes quiet before his big attacks | On its last bar, the Old Ram moves only when the wind stops. While the wind blows, it's your turn to attack |
| Floor 16: root paths dug hollow, falls that don't kill, climbing back up the roots | There a burrowing beast does the digging. Here a tree is dying, and three villages pay for it |
| Floor 18: tapping stakes to hear hollow ground, and lost sheep with bells | Tapping is only a backup here, for night and the tower. By day you watch the flock |
| Floor 20: a 120-minute day | There the cycle opens doors. Here it decides who is awake to warn you |
| Floor 20 reads shadows, Floor 27 measures heat and vibration, Floor 28 follows scent and wind | This floor reads animals |
| Floor 21: iron rods and bells that stop dead when the sandworm is right below | There you listen to rods. Here you watch living animals, and then they run with you |
| Floor 28: storms | There are no storms here |
| Floor 30: rain bells that carry messages, with one left unstruck for a missing team | Nobody rings the goat bells. They stop because the goats do |
| Floor 32: a sheep village and wool | Here the flocks are guides |
| Floor 56: a gatekeeper with a sheepdog, a giant tree wrapped around a steel pillar, and insects that go quiet near its field boss | Burr only guides people in the wild. The Great Tree isn't wrapped around a pillar and isn't a road to the labyrinth. Here, silent birds can be a false alarm |
| Floor 59: the nap under a big tree on the plateau (from the original story) | There it's a rest from the front line. Here you watch the whole floor go through a day, under a tree that is dying |
| Floor 93: roots that tear the floor's steel apart | The reverse: these roots hold the land, and it falls when they die |

## 9. Open Questions and Declarations

- **AI proposals, Chinese not fully checked yet:** the village names, Edda, Bram, the creatures, the boss mechanics, the quest details, the cost of each choice and all the numbers are AI proposals. The keeper has read all of it in English. @HentaiP has proofread the Chinese for the three characters, the main story and the three side quests, and @Lun8211 has proofread it for the boss, items, sounds, environment and map. Only the Chinese version of this overview still needs a person to check it, and its `human_reviewed` stays `false` until then.
- **Added in v0.2:** `npcs/` (Halden, Wren, Edda), `quests/` (the main story and three side quests), `items/` (the seed, the crook and the hammer) and `map.yaml`.
- **Added in v0.3:** seven pieces of original music, listed in [`audio.md`](./audio.md).
- **Added in v0.4:** 37 ambient sounds, listed in [`audio.md`](./audio.md).
- **Added in v0.5:** 27 more sounds, listed in [`audio.md`](./audio.md): Burr, Wren's lantern, the longhorn beetles, the Old Ram, shutters closing in town, and the ending where each village gives something up. **Still needed for Spec v1.0:** someone to check the rest of the Chinese.
- **Day-night cycle (approved):** the [decision in #305](https://github.com/waterdolphinkiller/sao-100-floors/issues/305#issuecomment-7880816217) says an override changes only the picture, while quests follow the tower clock. On 2026-12-25 a maintainer [approved an exception](https://github.com/waterdolphinkiller/sao-100-floors/pull/905#issuecomment-8066900597) that lets this floor's flocks and quests follow the two-hour cycle. Three things rely on it: the flocks' routine and the night-time warnings, the holes being filled each morning, and the quests tied to a time of day (the sunset ending, "The Sinking Field" and "The Lantern at Night"). Everything else, including saves and cross-floor sync, still follows the tower clock.
- **Multiplayer:** how to sync the two-hour cycle, and whether each player sees their own outcome of the choice or the whole floor shares one, are both undecided.
- Released under CC BY-SA 4.0. No official game assets, anime screenshots or commercial music are used.
