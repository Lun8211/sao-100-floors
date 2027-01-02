// A few people of Bellwether, going about their day. They have no names and say nothing; they look up when you
// come close, and go back to work. Bodies, clothes, movements and tools are from Floor 1's people kit, in its
// lighter version. Somebody may only come out or go in while you can't see it.
import * as THREE from 'three';
import { dress } from '../../floor-001/wilds/people/wardrobe.js';
import { KitBody } from '../../floor-001/wilds/people/kit-body.js';
import { Held } from '../../floor-001/wilds/people/held.js';
import { createPersonMaterial } from '../../floor-001/wilds/people/person-model.js';
import { openPeople } from './people.js';
import { HOUSES, INN, FORMS, DOOR, STREETS, WALLS, SEWING_BENCH, PLOT, TOWN, onHouse } from './town-plan.js';
import { groundAt, clamp, smooth, hash } from './land.js';
import { track, createStepper, turnTo } from './trail.js';

const { sin, cos, atan2, hypot, abs, min } = Math, SEEN = 170, CALM = 60, SHADOW = 26; // metres: how far away they are drawn, move only every third frame, and cast no shadow
const before = (h, u, out) => onHouse(h, u, FORMS[h.form].d / 2 + out), facingOut = h => h.turn;

// ---- Where they work ----
const menders = (() => { // at a wall beside the north street, on the side of the street
  const w = WALLS[0], i = 13, [ax, az] = w[i - 1], [bx, bz] = w[i + 1], l = hypot(bx - ax, bz - az), n = [(bz - az) / l, -(bx - ax) / l], [x, z] = w[i], side = hypot(x + n[0] - TOWN.x - 4, z + n[1] - TOWN.z) < hypot(x - n[0] - TOWN.x - 4, z - n[1] - TOWN.z) ? 1 : -1; return { x: x + n[0] * side * .78, z: z + n[1] * side * .78, facing: atan2(-n[0] * side, -n[1] * side) };
})();
const garden = (() => { const c = cos(PLOT.turn), s = sin(PLOT.turn), u = .62, v = .5; return { x: PLOT.x + u * c + v * s, z: PLOT.z - u * s + v * c, facing: PLOT.turn + 2.45 }; })(); // between two rows, at the unplanted end of the middle one
const bakery = HOUSES[5], porch = HOUSES[9], point = p => ({ x: p[0], z: p[1] });
const toInn = track([before(bakery, DOOR(1), .95), before(bakery, DOOR(1), 3.2), before(bakery, DOOR(1), 6.4), [51.6, 995], [40, 995.2], [27, 997.6], [17, 990.5], [6, 984.5], [-7, 985], [-16, 989.5], before(INN, -1.2, 4.4), before(INN, -1.2, 1.25)]);
const round = track([[-13, 1012], ...STREETS[1].line.filter(([x]) => x < -15 && x > -106), ...STREETS[10].line.slice().reverse().filter(([x, z]) => hypot(x - TOWN.x, z - TOWN.z) > 24), [-11, 1018], [-13, 1012]]); // out by the west street, home by the lane behind it

// ---- Who they are. from, to: the minutes of the day when they are out. name: which body of the kit. ----
const PEOPLE = [
  { id: 'baker', name: 'goodwife', from: 13, to: 83, walks: toInn, speed: 1.18, load: 'basket', rests: [26, 48], aside: .5,
    look: { face: { eyes: '#4c3f33', age: .35 }, build: 1.08, skin: '#c99a78', hair: '#6e4a30', hairStyle: 'bun', top: '#b9a98a', legs: '#4a4238', boots: '#4a382a', hem: { color: '#6f7a63', length: .62 }, apron: { color: '#d8cfba' }, hat: { kind: 'kerchief', color: '#c8b48e' }, size: .97 } },
  { id: 'mender', name: 'mender', from: 16, to: 81, at: menders, pose: 'lay', tool: 'stone',
    look: { face: { eyes: '#4a5a60', age: .45 }, build: 1.12, skin: '#b8835f', hair: '#3a2c22', hairStyle: 'short', beard: { color: '#3f3026', length: .05 }, top: '#7a6a4e', legs: '#4e4a40', boots: '#463425', belt: '#3f2c1e', apron: { color: '#6a4c33', leather: true }, sleeveLength: 'short', size: 1.01 } },
  { id: 'sweeper', name: 'goodwife', from: 12, to: 40, at: { ...point(before(porch, .1, 1.05)), facing: facingOut(porch) + .7 }, pose: 'sweep', tool: 'broom',
    look: { face: { eyes: '#5a4a38', age: .1 }, build: .94, skin: '#dcae8c', hair: '#8a5a34', hairStyle: 'tail', top: '#8d9aa0', legs: '#4a4238', boots: '#4a382a', hem: { color: '#7b5a4a', length: .6 }, apron: { color: '#c9bfa6' }, size: .95 } },
  { id: 'sewing', name: 'goodwife', from: 22, to: 79, at: { x: SEWING_BENCH.x + sin(SEWING_BENCH.turn) * .50, z: SEWING_BENCH.z + cos(SEWING_BENCH.turn) * .50, facing: SEWING_BENCH.turn }, pose: 'sew', tool: 'sewing', seat: SEWING_BENCH,
    look: { face: { eyes: '#5c625c', age: .95 }, build: 1.0, skin: '#cfa384', hair: '#c9c4b8', hairStyle: 'bun', top: '#6d5a66', legs: '#4a4238', boots: '#3d3028', hem: { color: '#5b4f5c', length: .64 }, scarf: '#a8785a', size: .93 } },
  { id: 'gardener', name: 'gardener', from: 27, to: 76, at: garden, pose: 'hoe', tool: 'hoe',
    look: { face: { eyes: '#4a4438', age: .7 }, build: .98, skin: '#a9734e', hair: '#8c8478', hairStyle: 'thin', beard: { color: '#9a9286', length: .03 }, top: '#a3977c', legs: '#5a5344', boots: '#4d3b2b', belt: '#46321f', hat: { kind: 'straw', color: '#c9ab6b' }, sleeveLength: 'short', size: .97 } },
  { id: 'stroller', name: 'stroller', from: 30, to: 86, walks: round, speed: 1.02, rests: [9, 9], aside: -.6,
    look: { face: { eyes: '#3f4a3c', age: .2 }, build: .97, skin: '#8d5f42', hair: '#241b16', hairStyle: 'short', top: '#5f7468', legs: '#544b3e', boots: '#3e2f24', belt: '#3a291c', vest: '#6b553c', size: 1.0 } },
];

/** The kit's stone is a clean pale block. The mender's is from the fields: grey, with its corners knocked off. */
function roughen(mesh) {
  const g = mesh.geometry.clone(), p = g.attributes.position, c = g.attributes.color; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / .17, y = p.getY(i) / .10, z = (p.getZ(i) - .05) / .11, k = (n, a) => (hash(Math.round(x) * 3 + Math.round(y) * 7 + n, Math.round(z) + 5) - .5) * a, r = 1 - .11 * (abs(x) + abs(y) + abs(z) - 1); p.setXYZ(i, x * .16 * r + k(1, .03), y * .095 * r + k(2, .025), .05 + z * .11 * r + k(3, .03)); c.setXYZ(i, c.getX(i) * .52, c.getY(i) * .51, c.getZ(i) * .49); }
  g.computeVertexNormals(); mesh.geometry = g;
}

export async function createTownsfolk({ scene, camera, solid, day }) {
  const [wardrobe, motion] = await openPeople(false), hands = createPersonMaterial(), you = { x: 0, y: 0, z: 0 }, spot = new THREE.Vector3();
  const list = PEOPLE.map((p, i) => {
    const { look } = p, outfit = dress(wardrobe, p.name, look), skirt = look.hem?.length > .5, body = new KitBody({ outfit, motion, material: wardrobe.material, seed: .13 + i * .17, name: 'Townsfolk ' + p.id, size: look.size ?? 1, stance: skirt ? 'stand_folded' : 'stand_easy', gait: skirt ? { walk: 'walk_skirt', brisk: 'brisk_skirt' } : {} });
    const who = { ...p, body, mesh: body.mesh, held: new Held(body, hands), x: p.at?.x ?? 0, z: p.at?.z ?? 0, facing: p.at?.facing ?? 0, r: .29, pace: 0, missed: 0, out: false, looks: 0, again: 0, back: false, wait: 0, size: look.size ?? 1 }; who.steps = createStepper(who);
    if (p.tool === 'stone') { who.held.show('stone'); roughen(who.held.meshes.stone); }
    if (p.walks) who.lines = [p.walks, p.load ? track(p.walks.points.slice().reverse()) : p.walks]; body.mesh.receiveShadow = true; body.mesh.visible = false; scene.add(body.mesh); return who;
  });
  solid.push(...list); let last = null, frame = 0;
  /** Could you see somebody appear here? */
  function seen(x, z) { const far = hypot(x - camera.position.x, z - camera.position.z); if (far > SEEN) return false; if (far < 7) return true; spot.set(x, groundAt(x, z) + 1, z).project(camera); return spot.z < 1 && abs(spot.x) < 1.15 && abs(spot.y) < 1.3; }
  /** Somewhere along their way, as if they had been walking all day. */
  function begin(w, m) { if (!w.walks) return; const a = hash(Math.floor(m * 7), w.id.length); w.back = a > .5; w.wait = 0; w.steps.reset(w.lines[0].length * (a * 2 % 1)); const p = w.lines[+w.back].at(w.steps.s); Object.assign(w, p); }

  return {
    list,
    update(dt, { player }) {
      const m = day.minute, jumped = last === null || abs(m - last - (m < last - 60 ? -120 : 0)) > .3; last = m; you.x = player.at.x; you.y = player.at.y; you.z = player.at.z;
      frame++; for (const [i, w] of list.entries()) {
        const due = m >= w.from && m < w.to; if (due !== w.out && (jumped || !seen(w.x, w.z))) { w.out = due; if (due) begin(w, m); } else if (jumped && due) begin(w, m);
        const far = hypot(w.x - camera.position.x, w.z - camera.position.z), near = hypot(w.x - you.x, w.z - you.z); w.r = w.out ? .29 : -9; // indoors, nobody is in your way
        const show = w.out && far < SEEN; if (w.mesh.visible !== show) w.mesh.visible = show; if (!w.out) continue;

        // They look up at you once, for a moment, and again only after a while.
        w.again = Math.max(0, w.again - dt); if (near < 5.5 && !w.again && !w.looks) { w.looks = 2.6; w.again = 26; } w.looks = Math.max(0, w.looks - dt);
        let walking = false; if (w.walks) {
          if (w.wait > 0) { w.wait -= dt; w.pace *= Math.exp(-dt * 7); if (w.wait <= 0) { w.back = w.load ? !w.back : false; w.steps.reset(); } }
          else { walking = true; if (w.steps.step(w.lines[+w.back], dt, w.speed, you, w.aside)) w.wait = w.rests[+w.back]; }
        }
        if (!show) continue; const loaded = w.load && (!w.back || w.wait > w.rests[1]) && !(w.wait > 0 && !w.back && w.wait < w.rests[0] - 1.2), pose = w.walks ? loaded ? 'basket' : 'stand' : w.pose, tool = w.walks ? loaded ? w.load : null : w.tool; // the baker goes home with empty hands
        const y = groundAt(w.x, w.z), g = w.body.glance; if (w.looks > 0) { const yaw = turnTo(atan2(you.x - w.x, you.z - w.z) - w.facing); g.yaw = abs(yaw) < 1.7 ? clamp(yaw, -1.1, 1.1) || 1e-4 : 0; g.tilt = g.yaw ? (w.seat ? -.10 : -.02) + .10 * smooth(w.looks, 1.3, 1.0) * smooth(w.looks, .5, .8) : 0; } else { g.yaw = 0; g.tilt = 0; } // and a small nod
        const s = sin(w.facing), c = cos(w.facing), back = w.seat ? .37 : 0; w.mesh.position.set(w.x - s * back, y, w.z - c * back); w.mesh.rotation.y = w.facing; w.mesh.castShadow = far < SHADOW;
        w.missed += dt; if (far > CALM && (frame + i) % 3) continue; const beat = w.missed; w.missed = 0;
        w.held.show(tool); w.body.holds = !!tool; w.body.update(beat, walking ? w.pace : 0, pose, { groundUnder: (X, Z) => (groundAt(w.mesh.position.x + (c * X + s * Z) * w.size, w.mesh.position.z + (-s * X + c * Z) * w.size) - y) / w.size, seat: w.seat ? { up: (groundAt(w.seat.x, w.seat.z) + w.seat.high + .01 - y) / w.size } : null }); w.held.update();
      }
    },
  };
}
