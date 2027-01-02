/**
 * Floor 31 — GLB Scene Engine, Lighting, Weather, Camera Framing & Teardown
 * Landmark positions and camera framing come from blockout.json (shared with map.html).
 * Uses the pinned three@0.187.0 import map (WebGLRenderer).
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { loadBlockout, landmark, landmarks } from './blockout-loader.js';
import { WEATHER_PRESETS } from './world-data.js';
import { createFloorSky } from './sky.js';
import { createRain } from './rain.js';
import { batchBuildings, clearBakedBox, clearBakedColumns, clearBakedHouses, createBuilder, createTownMaterials, onPlot } from './assets/architecture/building-kit.js';
import { createGreystoneInn } from './assets/architecture/greystone-inn.js';
import { createBlackIronSmithy } from './assets/architecture/black-iron-smithy.js';
import { createTwinScales } from './assets/architecture/twin-scales.js';
import { createTownHouses } from './assets/architecture/town-houses.js';
import { createSlumHouses } from './assets/architecture/slum-houses.js';
import { blow, washingMaterial } from './assets/architecture/washing.js';
import { createTeleportGate } from './assets/architecture/teleport-gate.js';
import { createForest } from './assets/vegetation/forest.js';
import { createForestFloor } from './assets/vegetation/forest-floor.js';
import { createVillagers } from './villagers.js';
import { createSmoke } from './assets/materials/smoke.js';
import { CAMP, createMudGround, FOREST_ROADS, roadGap, YARDS } from './assets/materials/mud-ground.js';
import { drawRoadside, drawTownGate, WING } from './assets/architecture/east-gate.js';
import { arenaDoors, clearBakedArena, createArenaFloor, crestCloth, drawArena, drawCitadelBanners, seatSpectator } from './assets/architecture/town-arena.js';
import { drawMarket, marketPeople, marketQuarters } from './assets/architecture/town-market.js';
import { createInterior, hasInterior } from './rooms/interiors.js';
import { citadelDoors, citadelWorks } from './assets/architecture/citadel.js';
import { createDrawbridge } from './assets/architecture/drawbridge.js';
import { FORECOURT, meadowPines, openGround, outskirtWorks } from './assets/landscape/outskirts.js';
import { RUIN_PEOPLE } from './assets/architecture/slum-ruin.js';
import { BEHIND_WALL, createMist, kilnSmoke, OPEN_GRATE, waysideWorks } from './assets/landscape/waysides.js';
import { createIslandRock, createLand, createWater, islandPines, rimAt } from './assets/landscape/citadel-island.js';
import { createSteelRim, rimRailings } from './assets/architecture/steel-rim.js';
import { drawBridge, riverCourse } from './assets/landscape/forest-river.js';
import { NIGHT_CAMP, nightCamp } from './assets/landscape/night-camp.js';
import { GUARDS } from './quests/castle-gate.js';
import { createMineGround, drawMine, inMine, MINE, minePines } from './assets/landscape/mithril-mine.js';

const MODEL_URL = new URL('./models/greystone_village_twin_crest_citadel.glb', import.meta.url);
const BLOCKOUT_URL = new URL('./blockout.json', import.meta.url);
const ROOM_SKY = { top: 0x162b3d, middle: 0x4b6a7c, bottom: 0x182530 };   // what shiny things indoors reflect
const SHADE_LIFT = { sky: 2.5, reflections: 1.5, most: 5 }; // how much more ambient light there is under the trees and in the mine valley, where no sun gets in; `most` keeps the night a night
const COLOR_TEXTURES = new Set(['map', 'emissiveMap']);

function disposeObjectResources(root) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  const skeletons = new Set();

  root.traverse((object) => {
    if (object.isBatchedMesh) object.dispose(); // its own data textures
    if (object.geometry) geometries.add(object.geometry);
    if (object.skeleton && object.skeleton.dispose) skeletons.add(object.skeleton);
    const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of objectMaterials) {
      if (!material || materials.has(material)) continue;
      materials.add(material);
      for (const value of Object.values(material)) {
        if (value && value.isTexture) textures.add(value);
      }
    }
  });

  for (const skeleton of skeletons) skeleton.dispose();
  for (const texture of textures) texture.dispose();
  for (const material of materials) material.dispose();
  for (const geometry of geometries) geometry.dispose();
}

// `staff`: who works there, as [kind, x, y, z, yaw] in building space.
// Landmark id -> hand-built model and the camera that shows its best side (building space, front = +Z).
const BUILDINGS = {
  'greystone-inn': { create: createGreystoneInn, target: [1, 3.6, 0], direction: [0.62, 0.3, 1], distance: 24, smoke: { at: [-2.55, 11.65, 0.45], soot: 0.2 }, staff: ['townswoman', 0.35, 0, 4.3, 0.35] },
  'black-iron-smithy': { create: createBlackIronSmithy, target: [0, 3.2, 1], direction: [-0.4, 0.1, 1], distance: 19, smoke: { at: [-1.75, 10.2, 0.55], soot: 0.7 }, staff: ['smith', -0.5, 0.1, 2.45, 0.1] },
  'twin-scales': { create: createTwinScales, target: [0, 2.9, 1], direction: [0.4, 0.04, 1], distance: 19, staff: ['merchant', 0.5, 0.12, 2.7, 0.1] },
};

// Where each door leads: room of interiors.js and house-rooms.js, name. Houses without a sign are homes.
const DOOR_NAMES = { 'greystone-inn': 0, 'black-iron-smithy': 0, 'twin-scales': 0, 'black-market': 0, 'garrison-hall': 0, 'boss-sanctum': 0, home: ['民宅', 'House'], 'fighters-room': ['鬥技者備戰室', "Fighters' Room"], shack: ['貧民窟小屋', 'Slum house'], barracks: ['守秩軍營房', 'Barracks'], 'slum-bunk': ['貧民窟通鋪', 'Slum Bunkhouse'], 'castle-view-room': ['要塞景觀上房', 'Castle View Room'], 'iron-store': ['黑市外圍鐵料庫房', 'Iron Storeroom', '鑽進舊排水格柵', 'Climb down the old grate'] };

// Baked house parts end this far beyond the walls (roof edges, awnings, barrels).
const HOUSE_PLOT = { side: 0.95, back: 1, front: 2.2 };
const SHACK_PLOT = { side: 0.6, back: 0.6, front: 0.6 };

// Street lamps stand about 3.5 m from the plaza-side houses, inside some plots. Wall lanterns are within 0.75 m of a wall.
const isStreetLampPart = (name, { z }, { d }) => (name === 'iron' || name === 'emissive') && z > d / 2 + 0.8;

// Swap every generic house for a better one (three hand-built landmarks, town-houses.js and slum-houses.js for the rest),
// and the plaza fountain for the teleport gate.
// Returns the camera views by landmark id, the gate, the building batches and the chimney smoke.
function placeBuildings(townRoot, scene, contract) {
  const views = new Map();
  const landmarkSmoke = [];
  const placed = [];
  const doors = [];            // [position, outward direction, room, variant]
  const material = createTownMaterials({ crestcloth: crestCloth, clothwash: () => { material('cloth'); return washingMaterial(); } });   // `cloth` first: the surfaces draw their random numbers in turn
  const { houses } = contract.data.town;
  const taken = new Map();   // house index -> landmark id
  for (const id of Object.keys(BUILDINGS)) {
    const index = landmark(contract, id)?.house;
    if (houses[index]) taken.set(index, id);
  }
  const { slum } = contract.data;
  clearBakedHouses(townRoot, [
    ...houses.map((house, i) => ({ house, plot: taken.has(i) ? undefined : HOUSE_PLOT })),
    ...slum.houses.map((house) => ({ house, plot: SHACK_PLOT })),
  ], isStreetLampPart);
  for (const [id, { create, target, direction, distance, smoke: mouth }] of Object.entries(BUILDINGS)) {
    const house = houses[landmark(contract, id)?.house];
    if (!house) continue;
    const building = create(material);
    building.position.set(house.x, 0, house.z);
    building.rotation.y = house.yaw;
    scene.add(building);
    placed.push(building);
    building.updateMatrixWorld(true);
    for (const [spot, out] of building.userData.doors) doors.push([spot.clone().applyMatrix4(building.matrixWorld), out.clone().transformDirection(building.matrixWorld), id, 0]);
    if (id === 'black-iron-smithy') doors.push([new THREE.Vector3(0, 0, 3.4).applyMatrix4(building.matrixWorld), new THREE.Vector3(0, 0, 1).transformDirection(building.matrixWorld), id, 0]);   // the open front, past the counter
    if (mouth) landmarkSmoke.push({ position: new THREE.Vector3(...mouth.at).applyEuler(building.rotation).add(building.position), soot: mouth.soot });
    views.set(id, {
      target: new THREE.Vector3(...target).applyEuler(building.rotation).add(building.position),
      direction: new THREE.Vector3(...direction).applyEuler(building.rotation),
      distance,
    });
  }

  const plaza = landmark(contract, 'teleport-plaza');
  let gate = null;
  if (plaza?.world) {
    const [x, y, z] = plaza.world;
    // start above the paving bands (0.07 m), which run on beneath the gate
    const fountain = [{ x, y: y + 0.13, z, radius: (contract.data.town.fountain?.rimRadius ?? 3.5) + 0.1, height: 2.4 }];
    for (const name of ['limestone', 'glass']) clearBakedColumns(townRoot, name, fountain);
    gate = createTeleportGate(material);
    gate.group.position.set(x, y, z);
    scene.add(gate.group);
    placed.push(gate.group);
    views.set('teleport-plaza', {
      target: new THREE.Vector3(...gate.view.target).add(gate.group.position),
      direction: new THREE.Vector3(...gate.view.direction),
      distance: gate.view.distance,
    });
  }
  // Each town gate takes the place of the wall between two corner towers. In the north the ramp to the citadel starts
  // at the wall, so below 2.2 m less is cleared there.
  const { apothem } = contract.data.town.wall;
  const gates = contract.data.town.gates.map(({ id, center: [x, z] }) => ({ id, x, z, yaw: Math.atan2(x, z) }));
  for (const { x, z } of gates) for (const [low, high, out, half] of [[0.15, 2.2, 4, WING - 0.3], [2.2, 14, 6, WING - 0.3], [14, 20, 6, WING - 0.9]]) { // the corner towers widen at the top
    const reach = (from, to) => (from ? [Math.sign(from) * (apothem - 5.1), Math.sign(from) * (apothem + to)] : [-half, half]);
    const [xs, zs] = [reach(x, out), reach(z, out)];
    clearBakedBox(townRoot, new THREE.Box3(new THREE.Vector3(Math.min(...xs), low, Math.min(...zs)), new THREE.Vector3(Math.max(...xs), high, Math.max(...zs))));
  }
  clearBakedArena(townRoot);
  scene.add(createArenaFloor());
  // Cliff, citadel and ramp of the town model, and its round lawn, which had no room for the lake.
  clearBakedBox(townRoot, new THREE.Box3(new THREE.Vector3(-95, -0.6, -205), new THREE.Vector3(95, 70, -86)));
  clearBakedBox(townRoot, new THREE.Box3(new THREE.Vector3(-7.5, -0.5, -86), new THREE.Vector3(7.5, 5, -80.7)), ['stone_dark', 'limestone', 'rock']);
  let grass = null;
  townRoot.traverse((mesh) => { if (mesh.isMesh && mesh.material.name === 'grass') { grass = mesh.material; mesh.visible = false; } });
  const river = riverCourse(contract.data.forest);
  const water = createWater(contract.data.citadel, river, contract.data.forest.river.y);
  scene.add(createLand(grass, contract.data.citadel.lake, river), createIslandRock(contract.data.citadel, river), water.mesh, createSteelRim());
  // The market takes the place of the white terrace; 0.13 m leaves the paving bands under it.
  const { market } = contract.data.town;
  clearBakedBox(townRoot, new THREE.Box3(new THREE.Vector3(-25.5, 0.13, 56.9), new THREE.Vector3(25.5, 7.5, 70.9)), ['limestone', 'iron', 'fabric']);
  const boulder = new THREE.Color(0.46, 0.46, 0.47);
  const works = { models: new Map(), placements: [] };
  const addWork = (name, seed, draw, matrix, centre, nearDistance, tint = {}) => {
    const make = (detail) => { const kit = createBuilder(seed, { detail }); draw(kit); return kit.collect(); };
    if (!works.models.has(name)) works.models.set(name, { near: make(true), far: make(false) });
    works.placements.push({ model: name, matrix, tint, centre, zone: name === 'mithril-valley' ? 'mine' : BEHIND_WALL.test(name) ? 'outside' : 'works', nearDistance });
  };
  const granite = new THREE.Color(0.7, 0.74, 0.8);
  for (const { id, x, z, yaw } of gates) {
    const place = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z);
    addWork('town-gate', 31095, drawTownGate, place, new THREE.Vector3(x, 5, z), 46, { stone: granite, plaster: boulder });
    if (id === 'gate_east') addWork('roadside', 31098, drawRoadside, place, new THREE.Vector3(x, 1, z), 46, { plaster: boulder });
  }
  // The citadel on its island takes the place of the smaller one on a cliff that is baked into the town model.
  const { citadel } = contract.data;
  // darker and browner by the water, paler towards the keep
  const masonry = (name) => ({ stone: new THREE.Color(...(/keep/.test(name) ? [1.06, 1.03, 0.97] : /upper|hall/.test(name) ? [0.97, 0.92, 0.83] : /middle/.test(name) ? [0.86, 0.82, 0.75] : [0.76, 0.73, 0.68])), slate: new THREE.Color(0.78, 0.86, 0.98) });
  for (const [name, draw, centre, nearDistance, matrix = new THREE.Matrix4()] of citadelWorks(contract.data)) {
    addWork(name, 31102, draw, matrix, centre, nearDistance, name === 'citadel-paving' ? { stone: new THREE.Color(0.86, 0.82, 0.74) } : masonry(name));
  }
  // Round the town: roofs for its towers, the forecourt in the south instead of the white one of the model, slum edge, landing, camp.
  clearBakedBox(townRoot, new THREE.Box3(new THREE.Vector3(-16.5, -0.6, FORECOURT.z), new THREE.Vector3(16.5, 0.12, 97)), ['limestone']);
  for (const [name, draw, matrix, centre, nearDistance, tint] of [...outskirtWorks(contract.data), ...waysideWorks(contract.data), ...rimRailings(rimAt)]) addWork(name, 31105, draw, matrix, centre, nearDistance, { stone: { paving: new THREE.Color(0.6, 0.62, 0.66), dark: new THREE.Color(0.47, 0.52, 0.62) }[tint] ?? granite, plaster: { earth: new THREE.Color(0.27, 0.26, 0.235), field: new THREE.Color(0.3, 0.3, 0.285), burnt: new THREE.Color(0.105, 0.09, 0.075) }[tint] ?? boulder });
  addWork('night-camp', 31106, nightCamp, new THREE.Matrix4().makeRotationY(NIGHT_CAMP.yaw).setPosition(NIGHT_CAMP.x, -0.1, NIGHT_CAMP.z), new THREE.Vector3(NIGHT_CAMP.x, 1, NIGHT_CAMP.z), 40, { stone: granite });
  addWork('citadel-banners', 31100, drawCitadelBanners, new THREE.Matrix4().setPosition(0, -17.4, -12.2), new THREE.Vector3(0, 14, -122), 60);
  for (const door of citadelDoors(citadel)) doors.push(door);
  addWork('town-market', 31101, drawMarket, new THREE.Matrix4().setPosition(market.center[0], 0, market.center[1]), new THREE.Vector3(market.center[0], 1, market.center[1]), 44, { stone: granite });
  for (const [name, draw, [x, z]] of marketQuarters()) addWork(name, 31104, draw, new THREE.Matrix4(), new THREE.Vector3(x, 1, z), 30, { stone: granite });
  arenaDoors().forEach(([spot, out], i) => doors.push([spot, out, 'fighters-room', i]));
  addWork('arena', 31099, drawArena, new THREE.Matrix4(), new THREE.Vector3(0, 1, 0), 60, { stone: new THREE.Color(0.92, 0.93, 0.93) });
  addWork('mithril-valley', 31096, drawMine, new THREE.Matrix4(), new THREE.Vector3(MINE.x, 10, MINE.z), 105, { stone: new THREE.Color(0.68, 0.7, 0.74), plaster: boulder });
  scene.add(createMineGround());
  for (const bridge of contract.data.forest.bridges) {
    addWork(bridge.id, 31103, (kit) => drawBridge(kit, bridge), new THREE.Matrix4().makeRotationY(bridge.yaw).setPosition(bridge.x, 0, bridge.z), new THREE.Vector3(bridge.x, 0, bridge.z), 40, { stone: new THREE.Color(0.8, 0.79, 0.76) });
  }
  views.set('east-gate', { target: new THREE.Vector3(apothem + 1, 6.5, 0), direction: new THREE.Vector3(1, 0.1, 0.62), distance: 31 });
  views.set('west-gate', { target: new THREE.Vector3(-apothem - 1, 5.5, 0), direction: new THREE.Vector3(-1, 0.3, 0.42), distance: 31 });
  views.set('north-gate', { target: new THREE.Vector3(0, 6, -apothem), direction: new THREE.Vector3(0.52, 0.4, 1), distance: 38 });
  views.set('central-arena', { target: new THREE.Vector3(0, 0.5, -1), direction: new THREE.Vector3(0.12, 0.66, 1), distance: 45 });
  const door = slum.marketEntrance;
  if (door) doors.push([new THREE.Vector3(door.x, 0, door.z).add(new THREE.Vector3(Math.sin(door.yaw), 0, Math.cos(door.yaw)).multiplyScalar(2.2)), new THREE.Vector3(Math.sin(door.yaw), 0, Math.cos(door.yaw)), 'black-market', 0]);
  if (door) views.set('black-market', { target: new THREE.Vector3(door.x, 2.1, door.z), direction: new THREE.Vector3(Math.sin(door.yaw - 0.06), 0.06, Math.cos(door.yaw - 0.06)), distance: 10.6 });
  const down = new THREE.Vector3(Math.sin(OPEN_GRATE.yaw), 0, Math.cos(OPEN_GRATE.yaw)); doors.push([new THREE.Vector3(OPEN_GRATE.x, 0, OPEN_GRATE.z).addScaledVector(down, 0.9), down, 'iron-store', 0]);
  views.set('slum-alley', { target: new THREE.Vector3(-98, 0, -36), direction: new THREE.Vector3(-0.8, 0.62, 0.75), distance: 92 });
  const garrison = citadel.halls[0];
  views.set('garrison-hall', { target: new THREE.Vector3(garrison.x, garrison.y + 4, garrison.z), direction: new THREE.Vector3(-0.75, 0.62, -0.42), distance: 40 });
  views.set('citadel-drawbridge', { target: new THREE.Vector3(0, 6, -114), direction: new THREE.Vector3(0.62, 0.3, 1), distance: 54 });
  views.set('trap-corridor', { target: new THREE.Vector3(0, 20, -169), direction: new THREE.Vector3(0.22, 0.42, 1), distance: 40 });
  views.set('boss-sanctum', { target: new THREE.Vector3(0, 46, -200), direction: new THREE.Vector3(0.4, 0.3, 1), distance: 112 });
  views.set('mithril-valley', { target: new THREE.Vector3(MINE.x - 4, 14, MINE.z + 2), direction: new THREE.Vector3(-0.8, 0.5, 0.95), distance: 112 });
  const homes = createTownHouses([...houses, ...citadel.houses], taken);
  const shacks = createSlumHouses(slum);
  for (const [spot, out, index] of homes.doors) doors.push([spot, out, 'home', index]);
  for (const [spot, out, index] of shacks.doors) doors.push([spot, out, 'shack', index]);
  // Two of these houses let beds (quests/lodging.js): the one by the way into the black market, and one by the north gate, with the citadel in its upper windows.
  for (const [room, kind, x, z] of [['slum-bunk', 'shack', -89.1, -56.3], ['castle-view-room', 'home', 21.5, -57.7]]) {
    const far = ([spot]) => Math.hypot(spot.x - x, spot.z - z); const door = doors.filter((one) => one[2] === kind).sort((a, b) => far(a) - far(b))[0];
    if (door && far(door) < 6) { door[2] = room; door[3] = 0; } else console.warn(`Floor 31: no door for ${room}.`);
  }
  const buildings = batchBuildings(placed, {
    models: new Map([...homes.models, ...shacks.models, ...works.models]),
    placements: [...homes.placements, ...shacks.placements, ...works.placements],
  }, material);
  scene.add(buildings.group);
  const drawbridge = createDrawbridge(contract.data.cliff.ramp, material('iron'), buildings.moveModel);
  scene.add(drawbridge.mesh);
  // The town model's own smoke is made of solid balls; ours takes over.
  townRoot.traverse((mesh) => { if (mesh.isMesh && /smoke/i.test(mesh.material.name)) mesh.visible = false; });
  const smoke = createSmoke([
    ...kilnSmoke().map((position) => ({ position, soot: 0.35 })),
    ...landmarkSmoke,
    ...homes.smoke.map((position) => ({ position, soot: 0.15 })),
    ...shacks.smoke.map((position) => ({ position, soot: 0.8 })),
  ]);
  scene.add(smoke.mesh);
  // Trodden earth instead of the flat rectangle baked into the town model.
  townRoot.traverse((mesh) => { if (mesh.isMesh && mesh.material.name === 'dirt') mesh.visible = false; });
  scene.add(createMudGround(shacks.plan, river));
  return { views, gate, buildings, drawbridge, smoke, water, river, slumPlan: shacks.plan, material, doors };
}

// Is the slum wholly behind the town wall? True when the line from the camera to the top of every house of the slum
// runs into the town wall. The slum is lower than the wall. Cameras close to the open gates never count.
const SLUM_HEIGHT = 8.4;
function createSlumCover({ town: { wall } }, { spots }) {
  const corners = spots.flatMap(({ x, z }) => [[-5, -5], [-5, 5], [5, 5], [5, -5]].map(([i, j]) => [x + i, z + j])).filter(([x, z]) => Math.max(-x, (-x - z) * Math.SQRT1_2) > wall.apothem + 1.5);
  const { vertices, apothem } = wall;
  const side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  const top = wall.baseY + wall.height - 0.3;
  // Does the wall hide everything at q up to the height of the slum from a camera at p, y metres up?
  const hides = (p, y, q) => vertices.some((a, i) => {
    const b = vertices[(i + 1) % vertices.length];
    const [from, to] = [side(a, b, p), side(a, b, q)];
    if (from * to >= 0 || side(p, q, a) * side(p, q, b) >= 0) return false;
    return y + (top - y) * ((from - to) / from) >= SLUM_HEIGHT;   // height at q of the line that grazes the wall
  });
  // Through the west gate: some line from the camera to its passage stays inside the street before it (3.6 m either side).
  // From the far side of the arena (3 m high) that takes a raised camera, and from outside the other walls it never happens.
  const street = -apothem + 3.1;
  const throughGate = (x, y, z) => x > street && x < apothem - 4 && !(x > 21 && y < 3) && [-2.7, -1.35, 0, 1.35, 2.7].some((t) => {
    const slope = (z - t) / (x - street);
    return [-61, -49, -38].every((at) => at > x || Math.abs(t + slope * (at - street)) < 3.8) && Math.abs(slope) < 0.9;
  });
  return ({ x, y, z }) => {
    if (y > 16) return false;
    if (Math.abs(x) < 12 && Math.abs(Math.abs(z) - apothem) < 12) return false;
    if ((Math.abs(z) < 12 && Math.abs(x + apothem) < 12) || throughGate(x, y, z)) return false;
    return corners.every((corner) => hides([x, z], y, corner));
  };
}

// Things a person walks through or brushes aside.
const HILL = /^(rock|mithril_valley_rock|island_rock)$/;   // ground that is only a skin over nothing
const SOFT = /^(water|cloth|crestcloth|banner|fabric|rope|smoke|mist|pine|leaf|flame|glow|potion|litter)/i;

// Lin Mo waits on the sand at the foot of the south steps and signs people up for the trial.
export const LIN_MO = { x: 2.6, y: -1.4, z: 7.6, yaw: 0.35 };

// Guards just inside the town gates, facing the people who come in.
const GATE_GUARDS = [[-2.9, -72.6, 0.3], [2.9, -72.6, -0.3], [-2.9, 72.6, Math.PI - 0.3], [2.9, 72.6, Math.PI + 0.3],
  [72.6, -2.9, -Math.PI / 2 - 0.3], [72.6, 2.9, -Math.PI / 2 + 0.3], [-72.6, -2.9, Math.PI / 2 + 0.3], [-72.6, 2.9, Math.PI / 2 - 0.3]];

/** Those who stand on the arena floor clear the ring for a duel and watch from behind the white line (radius 7): zone arena_line instead of arena_floor.
 * Not the travellers: they have Zhou Yi's face, and nobody should wonder which of them is the opponent. */
const RINGSIDE = 8.7;
const ringside = (people) => people.filter(({ zone, kind }) => zone === 'arena_floor' && kind !== 'traveller').map((p, i, all) => {
  // the north-east and north-west sides: Lin Mo, Zhou Yi and the player come from the south
  const turn = (i < all.length / 2 ? 1 : -1) * (0.5 + 0.34 * (i % Math.ceil(all.length / 2)));
  const x = Math.sin(turn) * RINGSIDE; const z = -Math.cos(turn) * RINGSIDE;
  return { ...p, zone: 'arena_line', x, z, yaw: Math.atan2(-x, -z) };
});

// Everyone in town: the contract's people, minus those on a hand-built plot, plus shopkeepers and gate guards.
function townPeople(contract) {
  const people = contract.data.town.people ?? [];
  const plots = [];
  const extra = GATE_GUARDS.map(([x, z, yaw]) => ({ kind: 'guard', zone: 'gate', x, y: 0, z, yaw }));
  extra.push(...GUARDS.map((at) => ({ kind: 'guard', zone: 'citadel-gate', ...at })));
  extra.push(...marketPeople(contract.data.town.market.center));
  extra.push({ kind: 'traveller', zone: 'linmo', ...LIN_MO }, ...RUIN_PEOPLE, ...ringside(people));
  const point = new THREE.Vector3();
  for (const [id, { staff: [kind, x, y, z, yaw] }] of Object.entries(BUILDINGS)) {
    const house = contract.data.town.houses[landmark(contract, id)?.house];
    if (!house) continue;
    const toWorld = new THREE.Matrix4().makeRotationY(house.yaw).setPosition(house.x, 0, house.z);
    plots.push({ house, toHouse: toWorld.clone().invert() });
    point.set(x, y, z).applyMatrix4(toWorld);
    extra.push({ kind, zone: 'shop', x: point.x, y: point.y, z: point.z, yaw: house.yaw + yaw });
  }
  const free = people.filter((p) => !plots.some(({ house, toHouse }) => {
    point.set(p.x, p.y, p.z).applyMatrix4(toHouse);
    return onPlot(house, point.x, point.z);
  }));
  return { baked: people, shown: [...free.map(seatSpectator), ...extra] };
}

function configureModelMaterials(root) {
  const materials = new Set();
  const mistMaterials = new Set();

  root.traverse((object) => {
    if (!object.isMesh) return;
    object.castShadow = true;
    object.receiveShadow = true;

    const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of objectMaterials) {
      if (!material || materials.has(material)) continue;
      materials.add(material);

      if (material.transparent === true) {
        object.castShadow = false; // chimney smoke must not throw solid shadows
        material.depthWrite = false;
        if (/(smoke|mist)/i.test(material.name || '')) mistMaterials.add(material);
      }

      for (const property of Object.keys(material)) {
        const tex = material[property];
        if (tex && tex.isTexture) {
          tex.colorSpace = COLOR_TEXTURES.has(property) ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          if (tex.magFilter === THREE.NearestFilter || tex.minFilter === THREE.NearestFilter) {
            tex.magFilter = THREE.LinearFilter;
            tex.minFilter = THREE.LinearMipmapLinearFilter;
          }
          tex.needsUpdate = true;
        }
      }
    }
  });

  return mistMaterials;
}

// Sharpness of the picture. TECH_STACK_AND_ENGINE_MANUAL.md §0.5: at most 1.55 on desktop, 1.25 on touch devices. On top of that a limit on
// all pixels, and less when frames stay slow: numbers and timing of floor-001/frame-budget.js, whose own upper limits are higher than ours.
function createPixelBudget(apply) {
  const touch = window.matchMedia('(pointer: coarse)').matches;
  let scale = 1; let slow = 0; let fast = 0; let start = 0; let frames = 0;
  const reset = () => { start = frames = slow = fast = 0; };
  return {
    reset,
    ratio: () => Math.min(window.devicePixelRatio, touch ? 1.25 : 1.55, Math.sqrt((touch ? 950000 : 2600000) / (window.innerWidth * window.innerHeight))) * scale,
    sample(now) {
      if (!start) { start = now; return; }
      frames += 1;
      if (now - start < 1500) return;
      const average = (now - start) / frames; start = now; frames = 0;
      slow = average > 23 ? slow + 1 : 0; fast = average < 17.6 ? fast + 1 : 0;
      const next = slow >= 2 ? Math.max(0.76, scale - 0.12) : fast >= 5 ? Math.min(1, scale + 0.12) : scale;
      if (next === scale) return;
      scale = next; reset(); apply();
    },
  };
}

const TOWN_LAMPS = 4;       // point lights outdoors, see warmLight in building-kit.js and teleport-gate.js; a wrong number only makes the first start slower

export function startFloor31Viewer(canvas, ui = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const budget = createPixelBudget(() => renderer.setPixelRatio(budget.ratio()));
  document.addEventListener('visibilitychange', budget.reset);
  renderer.setPixelRatio(budget.ratio());
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // soft by default since r186
  renderer.shadowMap.autoUpdate = false; // the town is static: redraw only when the light or the scene changes

  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2(0x456070, 0.0024);   // both are set by the sky
  scene.fog = fog;

  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1200);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.maxPolarAngle = Math.PI * 0.495; // stay above the ground

  // Rooms have the same soft reflections at any hour: they are lit by their own lamps.
  function createRoomLight() {
    const pmrem = new THREE.PMREMGenerator(renderer); const from = new THREE.Scene(); const g = new THREE.SphereGeometry(10, 24, 16);
    const colour = (hex) => ({ value: new THREE.Color(hex) });
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { top: colour(ROOM_SKY.top), middle: colour(ROOM_SKY.middle), bottom: colour(ROOM_SKY.bottom) },
      vertexShader: 'varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 middle; uniform vec3 bottom; varying vec3 at; void main() { float h = normalize(at).y; gl_FragColor = vec4(mix(middle, h > 0.0 ? top : bottom, pow(abs(h), h > 0.0 ? 0.72 : 0.65)), 1.0); }' });
    from.add(new THREE.Mesh(g, m)); const target = pmrem.fromScene(from, 0, 1, 20); g.dispose(); m.dispose(); pmrem.dispose(); return target;
  }
  const roomLight = createRoomLight();

  const hemi = new THREE.HemisphereLight(0x9ac6e2, 0x3b433c, 0.92);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xf4e6d2, 2.05);
  sun.castShadow = true;
  sun.shadow.mapSize.set(3072, 3072);
  sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target);

  const rim = new THREE.DirectionalLight(0x7ca6c8, 0.45);
  rim.position.set(-130, 50, -110);
  scene.add(rim);

  // The shaders depend on the number of lamps. The sky makes its own while the town still loads, so unlit ones stand here for those of the town.
  const lampsToCome = Array.from({ length: TOWN_LAMPS }, () => new THREE.PointLight(0x000000, 0));
  scene.add(...lampsToCome);

  const timer = new THREE.Timer();
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const placeTarget = new THREE.Vector3();
  const modelBounds = new THREE.Box3();
  let modelRoot = null;
  let blockout = null;
  let buildingViews = new Map();
  let gate = null;
  let buildings = null;
  let villagers = null;
  const away = new Set(['zhou-ruin', 'arena_line']);   // zones whose people are not there now
  let forest = null;
  let forestFloor = null;
  let townMaterial = null;
  let interior = null;        // the room we are in, or null outdoors
  let story = null;           // see setStoryTime
  let walking = false;        // a player walks about and owns the camera
  let doors = [];
  let trees = [];
  let smoke = null;
  let water = null;
  let drawbridge = null;
  let shadowDue = 0;          // the shadows follow the moving drawbridge a few times a second
  let slumCovered = null;     // set once the contract is loaded
  let slumShown = true;
  let place = null; // null = overview, otherwise a landmark id
  let userMoved = false;
  let mistMaterials = new Set();
  let activeWeather = 'canopy_gloom';
  const floorSky = createFloorSky({ renderer, scene, camera, weather: activeWeather });
  const rain = createRain({ scene, camera, renderer, sky: floorSky.sky, dryRoots: () => [villagers?.group, smoke?.mesh, forest?.group] });
  let smokeDue = 0;
  let rafId = 0;
  let disposed = false;
  let resolveReady;
  let rejectReady;
  const ready = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
  ready.catch(() => {}); // load errors are reported through ui.onLoadError

  // The shadow map covers the part of the floor the camera is in, or all of it from high up. It is redrawn when that changes.
  const SUN_SPOTS = {
    town: { at: [0, 5, -28], half: 180, near: 90, far: 640 }, citadel: { at: [0, 26, -186], half: 135, near: 165, far: 640 },
    forest: { at: [215, 5, -5], half: 150, near: 130, far: 640 }, mine: { at: [180, 20, -140], half: 118, near: 130, far: 640 }, all: { at: [15, 10, -85], half: 262, near: 10, far: 900 },
  };
  let sunSpot = null;
  let mineRock = null;
  let islandRock = null;
  let litter = null;        // the carpet of needles in the wood
  let mist = null;
  let walledIn = null;      // is the camera in the town and below the top of its wall?
  // The eye gets used to the shade: more ambient light in the wood and the valley, fading in along the road from the east gate.
  function lightShade() {
    const { x, y } = camera.position; const deep = THREE.MathUtils.smoothstep(x, 104, 142) * (1 - THREE.MathUtils.smoothstep(y, 25, 70));
    hemi.intensity = Math.max(hemi.intensity, Math.min(SHADE_LIFT.most, hemi.intensity * (1 + SHADE_LIFT.sky * deep)));   // the sky sets both anew in every frame
    scene.environmentIntensity = floorSky.sky.envIntensity * (1 + SHADE_LIFT.reflections * deep);
  }
  function aimSun() {
    const { x, y, z } = camera.position;
    if (mist) mist.visible = y > 60 || Math.hypot(x, z) > 230;
    const within = Boolean(buildings) && y < 8 && Math.abs(x) < 62 && Math.max(Math.abs(z), (Math.abs(x) + Math.abs(z)) * Math.SQRT1_2) < 77.5;
    if (litter) litter.visible = !(within && x < 30 && Math.abs(z) > 30);      // else it shows through the east gate
    if (buildings && within !== walledIn) { walledIn = within; buildings.setZoneVisible('outside', !within); renderer.shadowMap.needsUpdate = true; }
    const slack = (name) => (sunSpot === name ? 7 : 0);
    const spot = y > 74 - slack('all') ? 'all' : z < -101 + slack('citadel') && Math.abs(x) < 104 ? 'citadel' : x > 112 - slack('mine') && z < -86 + slack('mine') ? 'mine' : x > 128 - slack('forest') ? 'forest' : 'town';
    if (villagers) villagers.group.visible = spot === 'town' || spot === 'all' || Math.hypot(camera.position.x, camera.position.z - GUARDS[0].z) < 45;   // too far away to be seen from the citadel and the wood, but for the guards at its gate
    if (spot === sunSpot) return;
    sunSpot = spot;
    const { at, half, near, far } = SUN_SPOTS[spot]; const lens = sun.shadow.camera;
    for (const rock of [mineRock, islandRock]) if (rock) rock.castShadow = spot !== 'town';   // nothing of their shadows shows in the town
    sun.target.position.fromArray(at);
    sun.position.copy(floorSky.light.way).setLength(far / 2).add(sun.target.position);
    lens.left = lens.bottom = -half; lens.right = lens.top = half; lens.near = Math.min(near, floorSky.light.way.y < 0.5 ? 10 : near); lens.far = far; lens.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
  }

  function applyCamera(target, distance, direction) {
    controls.target.copy(target);
    camera.position.copy(target).addScaledVector(direction.normalize(), distance);
    camera.near = 0.5;
    camera.far = 1600;
    camera.updateProjectionMatrix();
    controls.minDistance = 4;
    controls.maxDistance = 900;
    controls.update();
    userMoved = false;
  }

  // Rooms: a scene of its own instead of the town. Nothing outdoors is drawn or updated meanwhile.
  let warming = null;         // the room just opened, until its shaders are ready
  function openRoom(id, variant = 0) {
    if (!modelRoot || !hasInterior(id)) return null;
    leaveInterior();
    interior = createInterior(id, townMaterial, blockout.data.combat, variant); if (story === 'night') interior.setNight(1);
    interior.scene.environment = roomLight.texture;
    renderer.shadowMap.needsUpdate = true;
    warming = interior; rain.leaveOutdoors();
    ui.onInterior?.(id);
    return interior;
  }
  /** Make the shaders of the room just opened while the screen is still dark. Call it when everybody is in; drawing starts after it. */
  async function roomReady() {
    const room = warming;
    if (!room) return;
    try { await renderer.compileAsync(room.scene, camera); } catch (error) { console.warn('Floor 31 room shaders were not prepared.', error); }
    if (warming === room) warming = null;
    budget.reset();
  }
  function enterInterior(id) {
    if (!controls.enabled || walking || !openRoom(id)) return false;
    applyCamera(placeTarget.fromArray(interior.view.target), 1, new THREE.Vector3(0, 0, 1));
    camera.position.fromArray(interior.view.position);
    camera.near = 0.08;
    camera.updateProjectionMatrix();
    controls.minDistance = 0.6;
    controls.maxDistance = 45;
    controls.update();
    place = id;
    roomReady();
    return true;
  }
  function leaveInterior() {
    if (!interior) return false;
    interior.dispose();
    interior = null; warming = null; budget.reset();
    renderer.shadowMap.needsUpdate = true;
    ui.onInterior?.(null);
    return true;
  }

  /**
   * Make the shaders of `object` in the background, exactly as the town will use them, before it is drawn for the first time. Drawing it
   * at once makes them one after the other, and the page stands still meanwhile.
   */
  function prepare(object) {
    const own = scene.environment;
    if (!own && floorSky.sky.quality.envSize) scene.environment = roomLight.texture;   // stands for the reflections of the sky, which come later: same size, same shaders
    try { return renderer.compileAsync(object, camera, scene).catch(() => {}); } finally { scene.environment = own; }
  }
  // The town is drawn once its shaders and the sky with its reflections are there; without the reflections every surface would be made twice.
  let preparing = false;
  async function prepareTown() {
    preparing = true;
    try {
      floorSky.sky.setEnvironment(true);
      const parts = scene.children.filter((part) => part !== floorSky.sky.group && !part.isLight);   // the sky makes its own
      await Promise.all([floorSky.sky.precompile(), ...parts.map(prepare)]);
      for (const end = performance.now() + 4000; !disposed && !scene.environment && floorSky.sky.quality.envSize && performance.now() < end;) await new Promise((done) => setTimeout(done, 16));
    } catch (error) { console.warn('Floor 31 shaders were not prepared; they are made when first drawn.', error); }
    preparing = false;
    budget.reset(); floorSky.watchSpeed();
  }

  // Overview frames the town and citadel, not the 460 m grass apron around them.
  function frameModel() {
    if (!modelRoot || !blockout || !controls.enabled) return false; // the walking player owns the camera
    leaveInterior();
    const { target, radius, direction } = blockout.data.view3d.overview;
    const verticalFov = THREE.MathUtils.degToRad(camera.fov);
    const horizontalFov = 2 * Math.atan(Math.tan(verticalFov * 0.5) * camera.aspect);
    // Portrait screens: fill the width with 70% of the scene instead of shrinking everything.
    const distance = Math.min(radius / Math.sin(Math.min(verticalFov, horizontalFov) * 0.5), camera.aspect < 1 ? 520 : Infinity);
    place = null;
    applyCamera(placeTarget.fromArray(target), distance, new THREE.Vector3().fromArray(direction));
    return true;
  }

  // Fly to a landmark from blockout.json. The camera looks north from the south-east, above the roofs.
  function focusLandmark(id) {
    const mark = modelRoot && blockout && controls.enabled ? landmark(blockout, id) : null;
    if (!mark || !mark.world) return false;
    leaveInterior();
    place = id;
    const view = buildingViews.get(id);
    if (view) {
      applyCamera(view.target, view.distance, view.direction.clone());
      return true;
    }
    applyCamera(placeTarget.fromArray(mark.world), mark.viewDistance, new THREE.Vector3(0.35, 0.72, 1));
    return true;
  }

  function setWeather(key) {
    const weather = WEATHER_PRESETS[key];
    if (!weather) return false;

    activeWeather = key;
    floorSky.setWeather(key);
    rain.set(weather.rain ?? 0);
    for (const material of mistMaterials) material.opacity = weather.mistOpacity;
    smokeDue = 0;
    return true;
  }
  // Sun, shadows and smoke after the shared sky has moved on. Weather fog is tuned for fogReferenceDistance; it is thinner when zoomed
  // further out, so that the town never vanishes.
  function updateSky(dt) {
    const reach = blockout ? blockout.data.view3d.fogReferenceDistance / Math.max(controls.getDistance(), 1) : 1;
    if (floorSky.update(dt, { hemi, fog }, Math.min(1, reach))) sunSpot = null;
    const { light } = floorSky;
    sun.color.copy(light.color); sun.intensity = light.intensity;
    rim.intensity = 0.45 * (1 - 0.7 * light.night);
    if (smoke && (smokeDue -= dt) <= 0) {
      smokeDue = 1;
      smoke.setWeather({ hemiSky: hemi.color, hemiIntensity: hemi.intensity + 0.3 * (1 - light.night), sunColor: light.color, sunIntensity: light.intensity, sunPos: light.way.toArray(), mistOpacity: WEATHER_PRESETS[activeWeather].mistOpacity });
    }
  }

  // Swap the cone trees baked into the town model for real conifers.
  function plantForest(townRoot, contract, river) {
    const pines = contract.data.forest?.pines ?? [];
    if (!pines.length) return;
    // None stand in the mine, on the forecourt of the east gate, in the river and on the roads; the mountain of the mine has its own.
    const offRoad = (x, z, scale) => FOREST_ROADS.every(({ points, half }) => points.every(([a, b]) => Math.hypot(a - x, b - z) > half + 0.6 + scale * 1.5)) && river.gap(x, z) > 1.4 + scale * 0.6 && bridges.every((b) => Math.hypot(b.x - x, b.z - z) > b.length / 2 + 4 + scale * 2);
    const { bridges } = contract.data.forest;
    const standing = pines.filter(([, x, , z, scale]) => !inMine(x, z, 4.5) && offRoad(x, z, scale) && roadGap(x, z) > 2.6 + scale && openGround(x, z, scale) && !(x > 80 && x < 109 && Math.abs(z - 4) < 15));
    const planted = [...standing, ...meadowPines(standing, contract.data, river), ...minePines(), ...islandPines(contract.data.citadel)];
    forest = createForest(renderer, planted);
    trees = planted.map(([, x, y, z, scale]) => ({ x, y, z, scale }));
    forestFloor = createForestFloor(renderer, planted.filter(([kind]) => kind === 'forest').map(([, x, y, z, scale]) => ({ x, y, z, scale })), { river, roads: [...FOREST_ROADS, ...[CAMP, YARDS.quarry].map(({ x, z, r }) => ({ half: r * 0.75, points: [[x, z], [x + 0.5, z]] }))], bridges });
    townRoot.traverse((mesh) => { if (mesh.isMesh && mesh.material.name === 'pine') mesh.visible = false; });
    clearBakedColumns(townRoot, 'wood', pines.map(([, x, y, z, s]) => ({ x, y, z, radius: 0.32 * s, height: 2.1 * s })));
    scene.add(forest.group, forestFloor.group);
  }

  // The town works without its people, so a failed download only leaves a warning.
  function addVillagers(townRoot, contract) {
    const { baked, shown } = townPeople(contract);
    return createVillagers(shown).then(async (crowd) => {
      if (disposed) {
        disposeObjectResources(crowd.group);
        crowd.dispose();
        return;
      }
      await prepare(crowd.group);
      if (disposed) return;
      villagers = crowd; for (const zone of away) crowd.setZoneVisible(zone, false);
      clearBakedColumns(townRoot, 'fabric', baked.map(({ x, y, z }) => ({ x, y, z, radius: 0.24, height: 1.76 })));
      crowd.group.visible = sunSpot === 'town' || sunSpot === 'all';
      scene.add(crowd.group);
      renderer.shadowMap.needsUpdate = true;
    }).catch((error) => console.warn('Floor 31 villagers did not load.', error));
  }

  function reportLoadError(error) {
    const message = `Unable to load Floor 31 (${MODEL_URL.pathname}): ${error && error.message ? error.message : String(error)}`;
    console.error(message, error);
    if (ui.onLoadError) ui.onLoadError(message);
    rejectReady(new Error(message));
  }

  Promise.all([loader.loadAsync(MODEL_URL.href), loadBlockout(BLOCKOUT_URL)]).then(
    ([gltf, contract]) => {
      const root = gltf.scene;
      if (disposed) {
        disposeObjectResources(root);
        return;
      }

      root.updateMatrixWorld(true);
      modelBounds.setFromObject(root);
      if (modelBounds.isEmpty()) {
        disposeObjectResources(root);
        reportLoadError(new Error('The loaded GLB contains no renderable bounds.'));
        return;
      }

      modelRoot = root;
      blockout = contract;
      mistMaterials = configureModelMaterials(root);
      scene.add(root);
      let plan; let river;
      ({ views: buildingViews, gate, buildings, drawbridge, smoke, water, river, slumPlan: plan, material: townMaterial, doors } = placeBuildings(root, scene, contract));
      mineRock = scene.getObjectByName('mithril_valley_rock');
      slumCovered = createSlumCover(contract.data, plan);
      plantForest(root, contract, river);
      islandRock = scene.getObjectByName('island_rock');
      litter = scene.getObjectByName('forest_litter');
      mist = createMist(fog.color); scene.add(mist);
      scene.remove(...lampsToCome);
      addVillagers(root, contract);
      root.traverse((part) => { if (part.isMesh && part.geometry.index?.count === 0) part.visible = false; });   // built anew by placeBuildings; an empty mesh still costs draw calls
      if (!(ui.initialFocus && focusLandmark(ui.initialFocus))) frameModel();
      rain.prepare(scene);
      setWeather(activeWeather);
      if (ui.onReady) ui.onReady({ landmarks: landmarks(contract), links: contract.data.links, place });
      prepareTown().then(() => resolveReady({ contract: contract.data }));
    },
    (error) => {
      if (!disposed) reportLoadError(error);
    }
  );

  setWeather(activeWeather);

  function onResize() {
    if (disposed) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    budget.reset();
    renderer.setPixelRatio(budget.ratio());
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (modelRoot && !userMoved && !place && !interior) frameModel(); // keep the player's own view on rotate/resize
  }
  controls.addEventListener('start', () => { userMoved = true; });
  window.addEventListener('resize', onResize);

  // Not drawn while the town wall hides it: from most places in town and in the forest.
  function showSlum() {
    const show = !slumCovered?.(camera.position);
    if (!buildings || show === slumShown) return;
    slumShown = show;
    buildings.setZoneVisible('slum', show);
    if (show) renderer.shadowMap.needsUpdate = true;   // its shadows may be missing from the last redraw
  }

  let beforeFrame = null;
  function animate(timestamp) {
    if (disposed) return;
    rafId = requestAnimationFrame(animate);
    timer.update(timestamp);
    const dt = Math.min(timer.getDelta(), 0.05);
    beforeFrame?.(timestamp);   // the player and the camera move first, so that the picture shows this moment and not the last one
    if (!document.hidden && modelRoot && !preparing) budget.sample(timestamp);   // the pauses of loading say nothing about the speed of the computer
    if (controls.enabled) controls.update(dt);
    if (interior) {
      if (warming) return;
      if (!walking) {
        interior.clamp(controls.target);
        interior.clamp(camera.position);
        camera.lookAt(controls.target);
      }
      interior.update(camera, dt, walking ? controls.target : null);
      renderer.render(interior.scene, camera);
      reportStats();
      return;
    }
    updateSky(dt);
    if (preparing) return;   // the sky drawn last stays on the screen
    rain.update(dt);
    gate?.update(dt);
    smoke?.update(camera, dt);
    water?.update(dt);
    aimSun();
    lightShade();
    if (drawbridge?.update(dt, camera) && ((shadowDue -= dt) <= 0 || drawbridge.lift.passable || drawbridge.lift.state === 'up')) { shadowDue = 0.12; renderer.shadowMap.needsUpdate = true; }
    showSlum();
    buildings?.update(camera);
    blow(dt);
    if (villagers?.update(camera, dt, walking ? controls.target : null)) renderer.shadowMap.needsUpdate = true;
    forest?.update(camera, dt);
    forestFloor?.update(camera, dt);
    renderer.render(scene, camera);
    reportStats();
  }
  function reportStats() {
    ui.onStats?.({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles });
  }
  rafId = requestAnimationFrame(animate);

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', budget.reset);
    window.removeEventListener('pagehide', dispose);
    timer.dispose();
    controls.dispose();
    interior?.dispose();
    interior = null;
    rain.dispose();
    floorSky.dispose();
    disposeObjectResources(scene);
    drawbridge?.mesh.dispose();
    villagers?.dispose();
    forest?.dispose();
    forestFloor?.dispose();
    sun.shadow.dispose();
    roomLight.dispose();
    renderer.renderLists.dispose();
    renderer.dispose();
  }

  window.addEventListener('pagehide', dispose);
  return {
    ready, prepare,
    frameModel,
    focusLandmark,
    hasInterior,
    enterInterior,
    leaveInterior() { const id = place; return leaveInterior() && focusLandmark(id); },
    getInterior: () => interior,
    setWeather,
    /** For the rain: where drops end around a player (createGround() of walk-ground.js), and whether the camera is under a roof. */
    setRainGround(ground) { rain.setGround(ground); },
    setCovered(on) { rain.setCovered(on); },
    getRain: () => rain.state(),
    /** For tests and pictures: how full the puddles are, 0 to 1. */
    setPools(to) { rain.setPools(to); },
    /** Another time of day for the view from above: a key of SKY_TIMES. */
    setTime(time) { floorSky.preview(walking || time === 'live' ? null : time); },
    /** The hour of the story for the sky over the floor: 'morning', 'night' or null = the tower clock, which itself never changes. */
    setStoryTime(part) { if (part !== story) { story = part; floorSky.setStory(part); interior?.setNight(part === 'night' ? 1 : 0); } },
    getStoryTime: () => story,
    getClock: () => floorSky.clock,
    getSky: () => floorSky.sky,
    setQuality(choice) { floorSky.setQuality(choice); },
    dispose,
    getScene: () => scene,
    getCamera: () => camera,
    /** `step(timestamp)` runs in every frame before it is drawn; null = none. */
    setBeforeFrame(step) { beforeFrame = step; },
    getControls: () => controls,
    getRenderer: () => renderer,
    /** A player on foot takes over the camera (true) or hands it back (false). The town stays as it is, and so do its shadows. */
    setWalking(on) {
      walking = on;
      controls.enabled = !on;
      if (on) { floorSky.preview(null); floorSky.watchSpeed(); }
      if (!on) { this.setStoryTime(null); leaveInterior(); rain.setGround(null); }
      camera.near = on ? 0.12 : 0.5;
      camera.updateProjectionMatrix();
    },
    openRoom,
    closeRoom: leaveInterior,
    roomReady,
    /** Every door that can be used, as { x, y, z, out: [x, z], room, variant, name_zh, name_en }. */
    getDoors: () => doors.map(([spot, out, room, variant]) => {
      const mark = landmark(blockout, room); const [name_zh, name_en, enter_zh, enter_en] = DOOR_NAMES[room] || [mark.name_zh, mark.name_en];
      return { x: spot.x, y: spot.y, z: spot.z, out: [out.x, out.z], room, variant, name_zh, name_en, enter_zh, enter_en };
    }),
    /** The drawbridge of the citadel: { lift, spots, zone, send(up), onChange }. */
    getDrawbridge: () => drawbridge,
    /** Where people stand; resolves once they are loaded. */
    getPeople: () => (villagers ? villagers.people : townPeople(blockout).shown).filter(({ zone }) => !away.has(zone)),
    /** Send the people of a zone away or bring them back. */
    showPeople(zone, there) { if (there) away.delete(zone); else away.add(zone); villagers?.setZoneVisible(zone, there); },
    /** How much the people of the arena cheer, 0 to 1. */
    cheer(v) { if (villagers) villagers.cheer = v; },
    /** Triangles of everything solid outdoors, for tools/build_walk_ground.html: each(add) as in walk-ground.js. */
    eachSolidTriangle(add) {
      const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      const visit = (name, position, index, start, count, matrix) => {
        if (SOFT.test(name)) return;
        const hill = HILL.test(name);
        for (let i = start; i < start + count; i += 3) {
          for (let k = 0; k < 3; k++) { const v = (index ? index[i + k] : i + k) * 3; p[k].set(position[v], position[v + 1], position[v + 2]).applyMatrix4(matrix); }
          add(p[0].x, p[0].y, p[0].z, p[1].x, p[1].y, p[1].z, p[2].x, p[2].y, p[2].z, hill);
        }
      };
      scene.updateMatrixWorld(true);
      buildings.eachSolid(visit);
      const skip = new Set([buildings.group, forest?.group, villagers?.group, smoke?.mesh, floorSky.sky.group]);
      const walk = (object) => {
        if (skip.has(object) || (!object.visible && object.name !== 'forest_roots_logs_rocks')) return;
        const { geometry, material } = object;
        if (object.isMesh && !object.isInstancedMesh && !material.transparent && !material.isShaderMaterial) {
          const { attributes: { position }, index } = geometry; const plain = new Float32Array(position.count * 3); const v = new THREE.Vector3();
          for (let i = 0; i < position.count; i++) v.fromBufferAttribute(position, i).toArray(plain, i * 3);   // the town model is quantised
          visit(material.name || object.name, plain, index?.array ?? null, 0, index ? index.count : position.count, object.matrixWorld);
        }
        object.children.forEach(walk);
      };
      walk(scene);
      for (const { x, y, z, scale } of trees) { // trunks only; people push through the boughs
        const r = 0.3 * scale; const h = 4 * scale; const m = new THREE.Matrix4();
        const g = new THREE.BoxGeometry(r * 1.6, h, r * 1.6); visit('trunk', g.attributes.position.array, g.index.array, 0, g.index.count, m.makeTranslation(x, y + h / 2, z)); g.dispose();
      }
    },
  };
}

