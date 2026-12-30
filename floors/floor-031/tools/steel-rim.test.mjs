// The steel round the floor. Run: node floors/floor-031/tools/steel-rim.test.mjs   (reads the source; needs neither a browser nor three.js)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const demo = '../../../docs/demos/floor-031/';
const source = read(`${demo}assets/architecture/steel-rim.js`); const engine = read(`${demo}world-engine.js`);
const number = (pattern, text = source) => Number(text.match(pattern)?.[1]);

const rim = number(/RIM = (\d+)/);
assert.equal(rim * 2, number(/^diameter_km:\s*([\d.]+)/m, read('../README.md')) * 1000, 'the far rim is as wide as the floor in README.md');
// The true ceiling is stretched so that its underside shows: 10 to 15 degrees above the horizon at the rim.
assert.ok(number(/CEILING = (\d+)/) >= number(/sky_dome_ceiling_height_m:\s*(\d+)/, read('../environment.yaml')), 'not lower than in environment.yaml');
const rise = (Math.atan(number(/CEILING = (\d+)/) / rim) * 180) / Math.PI; assert.ok(rise > 10 && rise < 15, `${rise} degrees`);
assert.match(source, /- \$\{LOOKOUT\.toFixed\(5\)\}\) \/ TURN \* N;\s+float off = \(fract\(a\) - 0\.5\)/, 'the lookout faces a gap');
// Until December 2026 this read "the sky dome of world-engine.js calls farSteel()". That dome is gone: the floor now has the shared sky of the
// tower, so the steel is a layer of its own in front of it. What must hold is the same: the steel is drawn, lit by the sky and removed again.
const sky = read(`${demo}sky.js`);
for (const used of ['createFarSteel()', 'scene.add(steel.mesh)', 'steel.update(camera, L, haze)', 'steel.mesh.removeFromParent()']) assert.ok(sky.includes(used), used);
assert.ok(engine.includes('createFloorSky('), 'the engine uses sky.js');
console.log('steel rim: 5 checks passed');
