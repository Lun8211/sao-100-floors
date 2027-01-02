// Floor 31 and the shared systems it uses: sky (S04), sword skills (S11), avatar. Run: node floors/floor-031/tools/shared-systems.test.mjs
// Neither a browser nor three.js is needed. How it looks and plays has to be tried in the game.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validatePreset } from '../../../docs/shared/sky/sky-core.js';
import { CLIP_CATALOG, ONE_SHOT_CLIPS } from '../../../docs/shared/avatar/clip-data.mjs';
import { lessons } from '../../../docs/demos/floor-001/palette.js';
import { skyPreset, SKY_TIMES, WEATHER_PRESETS } from '../../../docs/demos/floor-031/world-data.js';
const read = (path) => readFileSync(new URL(`../../../docs/demos/${path}`, import.meta.url), 'utf8');
const page = read('floor-031/index.html'); const skills = read('floor-031/sword-skills.js'); const game = read('floor-031/floor31-game.js');

for (const key of Object.keys(WEATHER_PRESETS)) assert.deepEqual(validatePreset(skyPreset(key)), [], `${key}: preset of the shared sky`);
// Every weather of the document can be chosen, and the light rain falls near the camera and from the shared sky.
const cycle = [...readFileSync(new URL('../environment.yaml', import.meta.url), 'utf8').matchAll(/- state: "(\w+)"/g)].map(([, state]) => state);
assert.deepEqual(Object.keys(WEATHER_PRESETS).sort(), cycle.sort());
assert.ok(WEATHER_PRESETS.light_rain.rain > 0 && WEATHER_PRESETS.light_rain.sky.weather.type === 'rain');
for (const time of ['live', 'noon', 'dusk', 'night']) assert.ok(SKY_TIMES[time], time);
// One entry per shared skill, and every movement exists in the shared avatar and ends by itself.
assert.equal(skills.match(/const SKILLS = \[(.*)\];/)[1].match(/\['/g).length, lessons.length);
const address = (text) => text.match(/palette\.js\?v=\d+/)[0];
const clips = new Set(Object.values(CLIP_CATALOG).flat()); const used = [...new Set(skills.match(/'(Skill|Slash|Parry|Dodge)\w+'/g).map((name) => name.slice(1, -1)))];
assert.equal(used.length, 8);
for (const clip of used) assert.ok(clips.has(clip) && ONE_SHOT_CLIPS.has(clip), clip);
// The sword goes to the back when the movement lets go of it, and the light of floor 1 shares the quick bar of this page.
const sheathe = readFileSync(new URL('../../../docs/shared/avatar/acal-compat.js', import.meta.url), 'utf8').match(/SheatheSword:\s*\{ total: (\d+), fps: \d+, events: \[\{ frame: (\d+), name: 'swapToBack'/);
assert.ok(skills.includes(`ON_BACK = ${sheathe[2]} / ${sheathe[1]};`));
assert.equal(address(read('floor-001/skill-light.js')), address(page)); assert.match(skills, /skill-light\.js\?v=2/); assert.match(read('floor-001/skill-light.js'), /elapsed>=\.86/);
// Same address as practice.js, or the bar and the practice page would be two different ones.
assert.equal(address(page), address(read('floor-001/practice.js')));
// The preview of the view from above is given up when the game starts. 2026-12-30, by the floor keeper: a player sees the hour of the story (morning, night at the inn, morning);
// that is the picture only, as #305 allows: the tower clock itself is never set for it, and the shooting stars all floors share are left out meanwhile.
assert.match(read('floor-031/world-engine.js'), /floorSky\.preview\(null\)/);
assert.match(read('floor-031/sky.js'), /const now = clock\.tick\(dt\); sky\.update\(story \? story\.tick\(dt\) : now, dt\)/); assert.match(read('floor-031/sky.js'), /meteorRateScale = story \? 0 : 1/);
assert.ok(!/Digit[123]/.test(game), 'the keys 1 2 3 belong to the shared quick bar');
console.log('shared systems: 8 checks passed');
