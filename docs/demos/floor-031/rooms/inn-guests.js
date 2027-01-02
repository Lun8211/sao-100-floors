/**
 * The living part of the inn's hall: Bai Xiaoman behind the bar, guests who sit, drink and talk, get up, go out by the door and come in again. ai_assisted: true
 * Who and when: quests/seats.js; how they move: quests/moves.js; the figures are those of the town (villagers.js) with a skeleton of their own.
 */
import * as THREE from 'three';
import { createBuilder } from '../assets/architecture/building-kit.js';
import { makeCanvas, makeTexture } from '../assets/vegetation/forest.js';
import { armsOf, reach, sitPose, strideOf, walkPose } from '../quests/moves.js';
import { createTurns, DOORWAY, GUESTS, HOST, OUT } from '../quests/seats.js';
import { createWalker } from '../quests/walker.js';
import { findPath, smoothPath } from '../walk-path.js';

const PACE = 1.25;               // metres a second
const COATS = ['#4c6b46', '#6b4a2f', '#3f5670', '#7a6a3a', '#5a3d5e'];
const { atan2, cos, hypot, max, min, sin, PI } = Math;
const between = (v, a, b) => min(b, max(a, v)); const smooth = (v, a, b) => { const k = between((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const toward = (now, to, step) => now + between(to - now, -step, step); const angle = (d) => atan2(sin(d), cos(d));

/** Evening over the street, seen while the door is open. */
function street() {
  const canvas = makeCanvas(512); const c = canvas.getContext('2d'); const sky = c.createLinearGradient(0, 0, 0, 330); sky.addColorStop(0, '#a9bccd'); sky.addColorStop(1, '#dfe3e2'); c.fillStyle = sky; c.fillRect(0, 0, 512, 512);
  for (const [x, w, top, wall, roof] of [[-30, 190, 190, '#8d8a86', '#4b596b'], [150, 150, 150, '#a59c8f', '#53565f'], [300, 240, 176, '#8a8580', '#46566a']]) { c.fillStyle = wall; c.fillRect(x, top, w, 200); c.fillStyle = roof; c.beginPath(); c.moveTo(x - 14, top + 6); c.lineTo(x + w / 2, top - 84); c.lineTo(x + w + 14, top + 6); c.fill(); c.fillStyle = '#5c4632'; for (let i = 0; i < 3; i++) c.fillRect(x + (w * (i + 0.4)) / 3, top + 26, w / 9, 40); }
  const ground = c.createLinearGradient(0, 330, 0, 512); ground.addColorStop(0, '#8b8a86'); ground.addColorStop(1, '#6d6a65'); c.fillStyle = ground; c.fillRect(0, 330, 512, 182); return makeTexture(canvas, THREE.SRGBColorSpace);
}

export function startGuests(scene, mug) {
  const room = scene.children.find((child) => child.name.startsWith('room_')); const wood = (name) => room.children.find((mesh) => mesh.name.endsWith(`_${name}`)).material;
  const own = []; const keep = (thing) => { own.push(thing); return thing; }; const root = new THREE.Group(); root.name = 'inn_guests'; scene.add(root);
  const make = (seed, draw) => { const kit = createBuilder(seed); draw(kit); const group = kit.build('inn', wood); group.traverse((o) => { if (o.isMesh) keep(o.geometry); }); return group; };
  // the door of the hall, hinged; it opens to the street
  const leaf = make(31161, (kit) => { const { w, y1 } = DOORWAY; for (let i = 0; i < 5; i++) kit.box('plank', [w / 5 - 0.008, y1 - 0.03, 0.06], [((i + 0.5) * w) / 5, y1 / 2, 0]); for (const y of [0.42, 1.7]) for (const z of [-1, 1]) kit.box('iron', [w - 0.12, 0.07, 0.015], [w / 2, y, z * 0.037]); for (const z of [-1, 1]) kit.box('iron', [0.05, 0.2, 0.06], [w - 0.12, 1.08, z * 0.05]); });
  leaf.position.set(DOORWAY.x - DOORWAY.w / 2, 0, DOORWAY.z + 0.12); leaf.traverse((o) => { o.castShadow = o.receiveShadow = !!o.isMesh; }); root.add(leaf);
  const outside = new THREE.Mesh(keep(new THREE.PlaneGeometry(9, 6)), keep(new THREE.MeshBasicMaterial({ map: keep(street()), fog: false }))); outside.position.set(0, 1.3, DOORWAY.z + 3.6); outside.rotation.y = PI; root.add(outside);
  let open = 0;

  const turns = createTurns(); const people = []; let host = null; let gone = false; let time = 0; let changed = false; let ground = null; let player = null;
  const cup = (body) => { const one = make(31162, (kit) => mug(kit, 0, 0, 0)); one.traverse((o) => { o.castShadow = false; }); root.add(one); body.mug = one; };
  const ready = Promise.all([createWalker('townswoman', { lit: true }), ...GUESTS.map(({ kind, coat }) => createWalker(kind, { coat, lit: true }))]).then((rigs) => {
    if (gone) { rigs.forEach(free); return; }
    rigs.forEach((rig) => root.add(rig.group)); host = { rig: rigs[0], arms: armsOf(rigs[0]), ...HOST, look: 0, busy: 1 };
    GUESTS.forEach((guest, n) => { const rig = rigs[n + 1]; const one = { ...guest, rig, arms: armsOf(rig), x: guest.seat.x, z: guest.seat.z, face: guest.yaw, sit: 1, pace: 0, phase: n, look: 0, sip: 0, nextSip: 3 + n * 2.7, beat: n * 1.9, wait: 0, tasks: [], now: null }; cup(one); people.push(one); });
    changed = true; update(0);
  }).catch((error) => console.warn('Floor 31: the guests of the inn did not load.', error));
  function free(rig) { rig.group.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) if (m) { for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m.dispose(); } }); rig.skeleton.dispose(); }

  // ---------- coming and going ----------

  const paths = (list) => list.slice(1).map((to) => ({ type: 'walk', points: [to] }));
  function road(from, to) { const way = findPath(ground, { ...from, y: 0 }, { ...to, y: 0 }, { reach: 0.2 }); return { type: 'walk', points: way ? smoothPath(way, 40).points.slice(1).concat(to) : [to] }; }
  function start({ id, act }) {
    const one = people.find((p) => p.id === id); const { seat, stand, enter, yaw } = one;
    if (act === 'leave') one.tasks = [{ type: 'sit', to: 0, from: seat, at: stand }, { type: 'step', to: enter, yaw }, road(enter, OUT[0]), ...paths(OUT), { type: 'out' }];
    else {
      const [door, step, corner] = OUT; Object.assign(one, { x: corner.x, z: corner.z, face: -PI / 2, sit: 0 }); if (one.coat) one.rig.coat.value.set(COATS[Math.floor(Math.random() * COATS.length)]);   // somebody else in the same cut of clothes
      one.rig.group.visible = true; one.tasks = [{ type: 'walk', points: [step] }, { type: 'walk', points: [door] }, road(door, enter), { type: 'step', to: stand, yaw }, { type: 'sit', to: 1, from: seat, at: stand }, { type: 'in' }];
    }
    changed = true;
  }
  /** Is the player in the way? */
  const blocked = (one, dx, dz) => { if (!player) return false; const px = player.x - one.x; const pz = player.z - one.z; const d = hypot(px, pz); return d < 0.85 && (px * dx + pz * dz) / max(d * hypot(dx, dz), 1e-4) > 0.35; };
  function act(one, dt) {
    const task = one.tasks[0]; let want = 0; if (!task) { one.pace = toward(one.pace, 0, dt * 5); return; } const next = () => one.tasks.shift();
    const go = (to, pace, face) => {
      const dx = to.x - one.x; const dz = to.z - one.z; const d = hypot(dx, dz); const heading = face ?? atan2(dx, dz); const off = angle(heading - one.face); one.face += between(off, -dt * 4.2, dt * 4.2);
      const stop = blocked(one, dx, dz) && one.wait < 2.5; one.wait = stop ? one.wait + dt : max(0, one.wait - dt * 0.4);
      want = stop ? 0 : pace * (face === undefined ? smooth(cos(off), -0.1, 0.8) : cos(off) > 0.9 ? 1 : 0); one.pace = toward(one.pace, want, dt * 5); const far = min(d, one.pace * dt); if (d > 1e-4) { one.x += (dx / d) * far; one.z += (dz / d) * far; } one.phase += far * strideOf(max(one.pace, 0.3)); return d - far;
    };
    if (task.type === 'walk') { while (task.points.length > 1 && hypot(task.points[0].x - one.x, task.points[0].z - one.z) < 0.3) task.points.shift(); if (go(task.points[0], PACE) < (task.points.length > 1 ? 0.25 : 0.05)) { task.points.shift(); if (!task.points.length) next(); } }
    else if (task.type === 'step') { if (go(task.to, 0.55, task.yaw) < 0.02 && Math.abs(angle(task.yaw - one.face)) < 0.05) next(); }
    else if (task.type === 'sit') { one.pace = 0; one.sit = toward(one.sit, task.to, dt / 1.15); const k = one.sit * one.sit * (3 - 2 * one.sit); one.x = task.at.x + (task.from.x - task.at.x) * k; one.z = task.at.z + (task.from.z - task.at.z) * k; one.face = one.yaw; if (one.sit === task.to) { next(); changed = true; } }
    else { if (task.type === 'out') one.rig.group.visible = false; next(); turns.done(one.id); }
  }

  // ---------- what one sees of it ----------

  const goal = new THREE.Vector3(); const out = new THREE.Vector3();
  /** A point `ahead` of a body and to its `left`, `high` over the floor. */
  const spot = (one, ahead, left, high) => goal.set(one.x + sin(one.face) * ahead + cos(one.face) * left, high, one.z + cos(one.face) * ahead - sin(one.face) * left);
  const elbowOut = (one, s, wide = 0.45) => out.set(cos(one.face) * s * wide, -0.9, -sin(one.face) * s * wide);
  /** Turn the head toward a point in the room. */
  function lookAt(one, to, dt, most = 1.05) { const want = to ? between(angle(atan2(to.x - one.x, to.z - one.z) - one.face), -most, most) : 0; one.look += (want - one.look) * min(1, dt * 4); one.rig.bones.head.rotation.y += one.look * 0.72; one.rig.bones.spine.rotation.y += one.look * 0.2; }
  const nearPlayer = (one, far) => (player && hypot(player.x - one.x, player.z - one.z) < far ? player : null);
  function show(one, dt) {
    const { rig, arms } = one; const seated = one.sit; walkPose(rig, { pace: one.pace, phase: one.phase, time: time + one.beat }); sitPose(rig, seated, { high: one.high, feet: one.feet });
    rig.group.position.set(one.x, 0, one.z); rig.group.rotation.y = one.face; const mate = one.mate && people.find(({ id }) => id === one.mate); const talks = !!mate && mate.sit === 1 && seated === 1;
    const turn = Math.floor((time + 1.3) / 4.6) % 2 === (one.id < one.mate ? 0 : 1); const speaks = talks && turn;   // they take turns
    lookAt(one, seated > 0.9 ? nearPlayer(one, 1.35) ?? (talks ? mate : null) : null, dt); if (talks) rig.bones.head.rotation.x += speaks ? sin(time * 5.1 + one.beat) * 0.045 : smooth(sin(time * 1.7 + one.beat), 0.5, 1) * 0.12;
    // the mug: on the table, at times at the mouth
    one.nextSip -= dt; if (one.nextSip < 0 && seated === 1 && !speaks && !one.lap) { one.sip = 2.6; one.nextSip = 9 + Math.random() * 9; } one.sip = max(0, one.sip - dt); const drinks = seated === 1 ? smooth(one.sip, 0, 0.7) * (1 - smooth(one.sip, 1.9, 2.6)) : 0;
    const s = rig.still.includes('right') ? 1 : -1; const [drinker, other] = s > 0 ? [arms.left, arms.right] : [arms.right, arms.left];   // the free hand has the mug
    const share = smooth(seated, 0.75, 1); const waist = one.high + 0.1; const lip = waist + 0.67;
    if (one.lap) {   // the forearms rest on the thighs; the mug is one of those on the table
      for (const { upper, fore } of [arms.left, arms.right]) { upper.rotation.x -= 0.32 * share; fore.rotation.x -= 0.5 * share; }
      rig.bones.spine.rotation.x += 0.06 * share;
    } else if (share > 0) {
      rig.bones.spine.rotation.x += 0.1 * share * (1 - drinks * 1.4); rig.group.updateMatrixWorld(true);
      spot(one, 0.4 - drinks * 0.17, s * (0.15 - drinks * 0.09), one.top + 0.075 + (lip - one.top - 0.13) * drinks); const { x, y, z } = goal; one.mug.position.set(x + sin(one.face) * 0.03, y - 0.07, z + cos(one.face) * 0.03); one.mug.rotation.set(0, one.face - s * 2.6, 0); if (drinks > 0) { one.mug.rotation.set(0, 0, 0); one.mug.rotateOnWorldAxis(out.set(cos(one.face), 0, -sin(one.face)), -drinks * 0.6); }
      elbowOut(one, s); reach(drinker, goal.set(x, y, z), out, share);
      const wave = speaks ? smooth(sin(time * 2.3 + one.beat), -0.2, 0.7) : 0; spot(one, 0.38 - wave * 0.05, -s * (0.17 + wave * 0.08), one.top + 0.05 + wave * 0.19 + (speaks ? sin(time * 6.3) * 0.02 * wave : 0)); elbowOut(one, -s); if (!rig.still.length) reach(other, goal, out, share);
    }
    one.mug.visible = rig.group.visible && share > 0 && !one.lap;
  }
  function showHost(dt) {
    const { rig, arms } = host; walkPose(rig, { pace: 0, phase: 0, time }); rig.group.position.set(host.x, 0, host.z); rig.group.rotation.y = host.face = host.yaw; const guest = nearPlayer(host, 2.7); lookAt(host, guest, dt); host.busy = toward(host.busy, guest ? 0 : 1, dt * 1.6);
    // she wipes the bar; for a guest both hands come to rest on it
    const k = smooth(host.busy, 0, 1); rig.bones.spine.rotation.x += 0.13 + 0.07 * k; rig.group.updateMatrixWorld(true); const a = time * 2.4;
    spot(host, 0.47 + cos(a) * 0.05 * k, -0.17 + sin(a) * 0.12 * k, 1.11); elbowOut(host, -1, 0.2); reach(arms.right, goal, out); spot(host, 0.46, 0.19, 1.11); elbowOut(host, 1, 0.2); reach(arms.left, goal, out);
  }
  /** Whoever stands between the camera and what it looks at fades out, grain by grain, as in villagers.js; so does whoever is right beside the camera. */
  function veil(one, camera, focus) {
    if (!focus) { one.rig.gone.value = 0; return; } const { x: cx, y: cy, z: cz } = camera.position; const vx = focus.x - cx; const vz = focus.z - cz; const px = one.x - cx; const pz = one.z - cz; const along = (px * vx + pz * vz) / max(vx * vx + vz * vz, 0.01);
    const aside = hypot(px - vx * along, pz - vz * along); const tall = one.sit ? 1.6 : 1.85; const height = cy + (focus.y - cy) * between(along, 0, 1); const over = 1 - smooth(height, tall, tall + 0.35);
    one.rig.gone.value = max((1 - smooth(aside, 0.45, 0.8)) * smooth(along, -0.15, 0) * (1 - smooth(along, 0.72, 0.88)) * over, (1 - smooth(hypot(px, pz), 1.05, 1.55)) * (1 - smooth(cy, tall + 0.6, tall + 1)));
  }
  function update(dt, camera = null, focus = null) {
    if (!host) return; time += dt; if (ground && dt) { const next = turns.tick(dt); if (next) start(next); }
    for (const one of people) { act(one, dt); if (one.rig.group.visible) show(one, dt); else one.mug.visible = false; if (camera) veil(one, camera, focus); if (one.rig.gone.value > 0.6) one.mug.visible = false; } showHost(dt); if (camera) veil({ ...host, sit: 0 }, camera, focus);
    const uses = people.some((one) => one.rig.group.visible && one.tasks.length && Math.abs(one.x - DOORWAY.x) < 0.9 && one.z > DOORWAY.z - 1.35); open = toward(open, uses ? 1 : 0, dt * (uses ? 2.6 : 1.4)); leaf.rotation.y = -smooth(open, 0, 1) * 1.7; outside.visible = open > 0;
  }
  return {
    ready, update, people, turns, start,
    /** Every frame of a player in the hall. Returns true when somebody has sat down or got up: then obstacles() has changed. */
    visit(position, floor) {
      player = position; ground = floor;
      for (const one of people) if (one.tasks.length && one.rig.group.visible && one.sit < 0.5) { const dx = position.x - one.x; const dz = position.z - one.z; const d = hypot(dx, dz); if (d > 1e-3 && d < 0.5) floor.move(position, (dx / d) * (0.5 - d), (dz / d) * (0.5 - d)); }   // the player gives way a little
      const news = changed; changed = false; return news;
    },
    blockers: () => [{ x: HOST.x, y: 0, z: HOST.z, radius: 0.28 }, { x: DOORWAY.x, y: 0, z: DOORWAY.z + 0.35, radius: 0.55 }, ...(people.length ? people.filter((one) => one.sit === 1) : GUESTS.map(({ seat }) => seat)).map(({ x, z }) => ({ x, y: 0, z, radius: 0.28 }))],
    dispose() { gone = true; for (const { rig } of [...people, ...(host ? [host] : [])]) free(rig); for (const thing of own) thing.dispose(); root.removeFromParent(); },
  };
}
