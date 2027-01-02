---
ai_assisted: true
ai_role: "The floor keeper directed each step and judged the look, the feel and the sound of a running build; AI wrote the code, the shapes and this text"
human_curator: "@justatipfromthedeadsequoiatree"
human_reviewed: false
---

# Floor 26 in 3D: the hill, the Great Tree and Bellwether (English Edition)

An early version you can walk around in: the hill, the tree, one flock, an old shepherd with his dog, a lost lamb, the town of Bellwether, and one full day. The written floor is in [`floors/floor-026/`](../../../floors/floor-026/README.en.md). Where the two differ, the written floor is the plan and this page is what runs so far.

**To open it:** in the `docs/` folder run `python3 -m http.server 8000`, then go to `http://localhost:8000/demos/floor-026/`. It needs WebGL 2 and an internet connection, because three.js comes from jsDelivr.

## What you can do

- **Start in Bellwether**, in the square with the teleport gate. The tree is a kilometer away up the south path: eight minutes on foot, or about three and a half if you run. You can walk all over the hill. The villages can be seen but not entered yet.
- **Look around the town.** Fifty-eight houses and an inn, most of them log cabins and some of brick, with smoking chimneys and low stone walls between them. You can step up onto the porches, but the doors stay shut. One of the outer walls has started to crack.
- **Meet Wren.** They sit on the bench by the inn door, with a bowl of soup in the morning and their back to the wall all afternoon. You can ask three things, or four while their boots are muddy, and every answer is a joke. When it gets dark they take their lantern and leave town alone. They walk the hills until dawn and come home with muddy boots.
- **Pass the people of the town.** Six of them are out during the day: carrying bread, sweeping, mending a wall, sewing, hoeing cabbages, out for a walk. They look up and nod, and say nothing.
- **Stay for the evening.** The lamps come on, the people go in, and the shutters close one window at a time.
- **Sit under the tree.** After five seconds everything on the screen fades. After twenty you notice the bells and the town. After forty-five a goat comes and lies down beside you, or the lamb does, once you have brought it back. There is no goal, no count and no reward.
- **Spend a day.** Two hours: morning 25 minutes, afternoon 50, sunset 20, night 25. A visit starts in the afternoon.
- **Follow the flock.** Forty sheep and six goats leave Longfold in the morning, graze around the east slope in the afternoon and go home at sunset. The lead goat looks back once before it moves them on. Two goats climb the low branch.
- **Watch the ground.** Five hollow places a day on the east slope. Birds leave 20 seconds before, the goats look up and turn toward solid ground at 12, the flock runs at 6, and the turf cracks at 3. If you fall in, a dead root leads out. You can climb down it too. It never happens near the tree, on a path, where the flock walks, or while you sit.
- **Meet Halden and Burr.** Whichever side you climb, and at any hour, the old shepherd is near the top the first time. He looks at your boots, then at the grass ahead, and speaks to you. If you come running, he speaks before you reach him. After that he only talks to his dog, loud enough for you to hear: when you ask about the tree, or when your boots are wet. He walks behind the flock in the morning, sits on his stone in the afternoon, and goes home at sunset.
- **Look for the lost lamb, if you like.** Nobody asks you to. Halden counts his flock and tells Burr that one is missing. You can hear it calling from the east slope, and for anyone who can't, words on the screen say where the sound comes from. The ground gives way under it, after all four warnings. Climb down, pick it up, and carry it out across your shoulders. Its mother hears it and comes running. From the moment the ground goes, Halden waits by his stone, whatever the hour, until you bring it back. Then you may name it. The name shows when you stand close to the lamb, but never under the tree.
- **Walk toward the east slope with Burr.** While Halden sits, Burr comes along if you set off that way from beside him. At the edge he sniffs the ground, whines, lies down and digs his paws in. You can pull him as often as you like. He does the same every morning when the flock goes that way.

| Keyboard and mouse | Touch | |
|:--|:--|:--|
| W A S D or arrow keys | Drag on the left side | Walk |
| Hold Shift | Drag farther | Run |
| Drag | Drag on the right side | Look around |
| Mouse wheel | | Closer or farther |
| E | The button on the screen | Sit, stand, climb out or down, pick up the lamb, put it down, name it, ask Halden, pull Burr, talk to Wren |
| M | The Sound button | Sound on or off |
| The switch in the Controls list | The same switch | Less flicker |

**Less flicker** is a switch for people who feel unwell when a picture flashes or moves a lot. When it's on, the stars and lamps stay steady, the wind is gentler, the picture never shakes, and the camera doesn't swing round when you sit down or pull Burr. Until you press it, it follows your computer's own setting for less movement. The page remembers your choice.

**What is saved:** that you brought the lamb back, and its name. They go into the save that all floors share, which stays in your own browser. Nothing is sent anywhere.

Address options: `?lang=en` or `zh`, `?time=morning`, `afternoon`, `sunset` or `night`, or any minute of the day from 0 to 119, `?at=tree` to start beside the trunk, `?at=path` to start halfway up the south path, `?quality=smooth` for slower computers, `?quality=fine` for full detail on a phone, `?dynres=0` to keep the sharpness fixed. For testing: `?test=1` skips the start screen and saves nothing unless you add `&save=1`, `?day=6` runs the whole day in six minutes, `?at=halden` starts near Halden, `?at=slope` starts beside his stone facing the east slope, `?at=wren` starts in front of the bench by the inn, `?at=lamb` starts near the lost lamb, `?at=back` starts near Halden with the lamb on your shoulders (both as if you had never brought it back), and `?met=1` is as if you had already met Halden and Wren.

## Not in this version

The inside of the houses and the inn, the villages, Edda and the other characters, the rest of the main story, the side quests, health, monsters (including the foxes and the pit badger from the lamb's part of the story), borrowing Burr at night, getting Halden's crook, Wren's occasional afternoon alone under the tree, saving anything but the lamb and its name, and smells. Lines of Halden's and Wren's from the other parts of the story are left out too. Bringing the lamb back sets `flag_f026_lamb_returned` and `flag_f026_lamb_name`, but not `flag_f026_trust_longfold` yet.

## Files

| In `js/` | What it does |
|:--|:--|
| `boot.js`, `main.js`, `text.js`, `map.js` | Shows a message when something can't be loaded; starts everything; every word on the page; places from `map.yaml` |
| `land.js`, `ground.js`, `grass.js`, `stones.js`, `far.js` | The hill, what grows and lies on it, and everything seen from it |
| `tree.js`, `tree-shape.js`, `tree-mesh.js`, `tree-look.js`, `petals.js`, `shade.js` | The Great Tree, its falling petals and its shade |
| `day.js`, `mist.js`, `lights.js`, `post.js` | The two-hour day, morning mist, windows and the scout's lantern, the final picture |
| `flock.js`, `flock-shape.js`, `flock-look.js`, `flock-life.js`, `flock-route.js`, `flock-day.js`, `birds.js` | The animals: bodies, fleece, habits, the day's route, who does what |
| `hollows.js`, `pit.js`, `escape.js` | Where and when the ground falls, what a hole looks like, the way out |
| `shepherd.js`, `shepherd-day.js`, `halden.js`, `halden-shape.js`, `halden-look.js` | Halden: what he does and when, how he moves, his coat, his boots and his crook |
| `dog.js`, `dog-shape.js`, `stubborn.js` | Burr: how he moves, his shape, and why he stops at the east slope |
| `speech.js`, `talk.js`, `pull.js`, `hold.js` | The words on the screen, asking Halden, pulling Burr, and your hands while you pull him or carry the lamb |
| `lamb.js`, `quest.js`, `carry.js`, `welcome.js`, `naming.js`, `keep.js` | The lost lamb: how it moves and spends its day, the steps of its story, carrying it, what Halden does when you bring it back, its name, and what is saved |
| `town-plan.js`, `town.js`, `town-solid.js` | The town: where everything stands; its walls, gate, lamps and street paving; what stops you and the camera |
| `houses.js`, `house-shape.js`, `house-look.js`, `windows.js`, `garden.js` | The houses, simpler from far off; logs, brick and shingles; when each window lights up and closes; the trees beside the houses |
| `wren.js`, `wren-look.js`, `scout.js`, `chat.js` | Wren: how they move, their clothes and lantern, their day, and the questions you can ask |
| `townsfolk.js`, `people.js`, `trail.js` | The six people of the town, loading the people kit once for everybody, and walking along a line without bumping into you |
| `player.js`, `touch.js`, `rest.js`, `calm.js` | You, walking by touch, sitting, the Less flicker switch |
| `sound.js`, `gusts.js` | What you hear, following `floors/floor-026/audio.md` |

`build.js` holds small helpers for putting shapes together. `sky.json` is this floor's sky preset.

## Shared parts and credits

Used from where they are, not copied:

- `docs/shared/`: the sky, the character, the follow camera, music and sound players, the start screen, changing sharpness, phone handling, and the save that all floors share.
- Floor 1: the wind, forest and tree code (first made for Floor 41), also used for the trees in the town, and the four-legged animal code in `wilds/beasts/` (walking, shaping and coats) by Cardinal System. The walking data there comes from Quaternius, *Ultimate Animated Animals* (CC0).
- Floor 1's people in `wilds/people/`, also by Cardinal System, for the bodies, faces, clothes and walks of Halden, Wren and the six townspeople, and for what the townspeople hold. The bodies come from pixiv's VRoid Studio samples (CC0) and the movements from Quaternius, *Universal Animation Library* (CC0). The rest is CC BY-SA 4.0, with MIT code. Halden's patches, thick soles, stoop and crook, and Wren's lantern, soup bowl and muddy boots, were added here.
- three.js r170 (MIT).
- Music and sounds: this floor's own, in `floors/floor-026/audio/`. On the website they are read from the project's main branch.

No models or pictures were added. The tree, the town, the animals, the birds and the holes are all made by the code when the page opens. Before the sheep and goats were made, the project's lists were searched for animals to reuse: Floor 56's goat is not cleared for other floors, Floor 15's sheep and goats were still figures at the time, and Floor 32's sheep is a stand-in for tests. The same was done for Burr, and no sheepdog in the creature library was ready to use. None of these animals has been added to that library yet.

Code is MIT, content is CC BY-SA 4.0, like the rest of the project.

## Limits and checks

- This floor's own limits: under 120 draw calls and 1.2 million triangles in any view. The most measured in any view was 109 calls and 1.19 million triangles, over about 35,000 views from the hill, the south path and the town. With the town added, a few views next to the tree went over at first (1.24 million). Boulders more than 150 m away are now drawn more simply, and so is the Great Tree from more than 430 m away. While the lamb was being added, a few views beside the tree turned out to be over again (1.23 million). Near the trunk, fewer animals are now drawn in full detail, and Halden's shadow is left out when he is more than 26 m away.
- Checked in one desktop browser: walking, sitting from every open side of the trunk, a full day, the flock's whole route, 100 days of hollow places, falling in and climbing out, Halden's and Burr's whole day, meeting them from every side of the hill, what Halden says, pulling Burr from every side, walking from the town to the tree, every door and street in town, the camera around the houses, Wren's whole day and all their answers, a day in the life of the six townspeople, the lamb's whole story, bringing it back at thirteen times of the day and night, sitting with it, saving and coming back, a browser that refuses to save, both languages, less flicker, messages for failed loading, sound on and off, and phone-sized windows.
- Checked in Safari on a simulated iPhone: the start screen, walking, talking with Wren, sitting under the tree, and bringing the lamb back and naming it with the phone's own keyboard, both upright and sideways; running, looking around, meeting Halden, climbing out of a hole with the lamb, and both languages, upright.
- **Not checked:** a real phone, other browsers, a real screen reader, how smoothly it runs on slower computers, and the Chinese wording by a reader of Chinese.
