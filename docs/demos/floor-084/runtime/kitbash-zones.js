// AI-assisted original floor implementation for @Angus20030.
import * as THREE from 'three/webgpu';
import { float, uv } from 'three/tsl';
import { CELL, PALETTE, ZONES, seedRandom } from './floor.config.js';
import { CELLS, surfaceAt } from './topology.js';
import { dressCast } from './cast.js';
const box = new THREE.BoxGeometry(1, 1, 1);
const jointGeo = new THREE.IcosahedronGeometry(1, 1);
const beamCylinder = new THREE.CylinderGeometry(.85, 1, 1, 10);
const spinAxis = new THREE.Vector3(0, 1, 0);
const beamAxis = new THREE.Vector3(0, 1, 0);
function individual(parent, geo, material, x, y, z, sx, sy, sz, shadows = true) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.castShadow = shadows;
    m.receiveShadow = shadows;
    parent.add(m);
    return m;
}
function batch(parts, material, castShadow) {
    // These pieces share the same geometry, so one instanced draw is enough even
    // when the compatibility backend has no multi-draw extension.
    const result = new THREE.InstancedMesh(box, material, parts.length);
    const position = new THREE.Object3D();
    const tint = new THREE.Color();
    let id = 0;
    for (const [x, y, z, sx, sy, sz, color, rx, rz = 0] of parts) {
        position.position.set(x, y, z);
        position.scale.set(sx, sy, sz);
        position.rotation.set(0, rx, rz, 'YXZ');
        position.updateMatrix();
        result.setMatrixAt(id, position.matrix);
        result.setColorAt(id++, tint.setHex(color));
    }
    result.castShadow = castShadow;
    result.receiveShadow = true;
    result.computeBoundingSphere();
    return result;
}
export function createWorld(scene, materials) {
    const colors = PALETTE;
    const random = seedRandom(84064);
    const slabs = Array.from(ZONES, () => []);
    const metal = Array.from(ZONES, () => []);
    const details = Array.from(ZONES, () => []);
    const n = (value) => (random() - .5) * value;
    const lights = [];
    const footings = [];
    for (const cell of CELLS) {
        const { x, z, left, right, edge, row, col, zone } = cell;
        const y = (left + right) / 2;
        const slope = Math.atan2(right - left, CELL);
        // each district has its own ground: warm flagstone in the royal city, soot in
        // the forge, cold steel on the bridge, night blue at the observatory, oily iron
        // in the shaft, bronze-red in the crown hall and pale steel on the stairs
        const GROUND = [0x8a7c6c, 0x4a4039, 0x5d6b78, 0x3d4a6e, 0x4b4d50, 0x7a5444, 0x6f7c88];
        const stone = GROUND[zone] ?? 0x48536a;
        slabs[zone].push([x, y - .40, z, CELL * 1.005, .8, CELL, stone, 0, slope]);
        details[zone].push([x, y + .018, z - 3.92, 7.98, .035, .045, 0x9aadb7, 0, slope]);
        details[zone].push([x - 3.95, left + .022, z, .038, .04, 7.92, colors.dark, 0]);
        for (let side = 0; side < 2; side++) {
            if (!edge[side])
                continue;
            const railZ = z + (side ? CELL / 2 : -CELL / 2);
            metal[zone].push([x, y + .96, railZ, 8.03, .14, .18, colors.steel, 0, slope]);
            metal[zone].push([x, y + .49, railZ, 8.03, .08, .12, colors.dark, 0, slope]);
            metal[zone].push([x, y - .72, railZ, 8.08, .70, .45, colors.dark, 0, slope]);
            for (let i = -3; i <= 3; i += 3) {
                const postY = y + i / CELL * (right - left);
                details[zone].push([x + i, postY + .51, railZ, .20, 1.04, .24, colors.bronze, 0]);
            }
            if (col % 2 === 0) {
                metal[zone].push([x, y - 4.2, railZ, .52, 8.0, .74, colors.dark, 0]);
                details[zone].push([x + 2, y - 3.55, railZ, .24, 6.7, .42, colors.steel, 0, -.55]);
            }
        }
        if (row === 16 && col % 3 === 1) {
            lights.push([x, y + 2.8, z - (zone === 2 ? 2.9 : 5.9)]);
            footings.push([x, y, z]);
        }
        for (let side = 2; side < 4; side++) {
            if (!edge[side])
                continue;
            const railX = x + (side === 2 ? -4 : 4);
            metal[zone].push([railX, (side === 2 ? left : right) + 1, z, .17, .14, 8, colors.steel, 0]);
        }
    }
    // Three facades and three roofs, picked from their own seed so the rest of the
    // layout keeps its random sequence. Windows vary in size and only some are lit.
    const facadeRandom = seedRandom(8484);
    // iron grey, rust-brick and slate: warmer than the old three blue-greys
    const WALLS = [0x4a4c55, 0x6a4c3e, 0x3b4a5e];
    function tower(zone, x, z, w, h, y) {
        const arr = metal[zone];
        const fine = details[zone];
        const facade = Math.floor(facadeRandom() * 3);
        const roof = Math.floor(facadeRandom() * 3);
        arr.push([x, y + h * .5, z, w, h, w, WALLS[facade], 0]);
        arr.push([x, y + h + .25, z, w + .70, .54, w + .65, colors.dark, 0]);
        if (roof === 0) {
            arr.push([x, y + h + .72, z, w * .8, .52, w * .8, colors.steel, Math.PI / 4]);
            arr.push([x, y + h + 1.45, z, w * .43, 1.07, w * .43, colors.dark, 0]);
            arr.push([x, y + h + 2.72, z, .22, 2.0, .22, colors.steel, 0]);
        }
        else if (roof === 1) {
            // pitched workshop roof with a ridge vent
            for (const side of [-1, 1])
                arr.push([x + side * w * .22, y + h + .82, z, w * .6, .16, w + .5, colors.bronze, 0, -side * .45]);
            arr.push([x, y + h + 1.18, z, .3, .3, w + .55, colors.dark, 0]);
        }
        else {
            // clock-tower cap: stepped drum with a lamp
            arr.push([x, y + h + .9, z, w * .62, 1.1, w * .62, colors.dark, 0]);
            arr.push([x, y + h + 1.75, z, w * .36, .6, w * .36, colors.bronze, Math.PI / 4]);
            fine.push([x, y + h + .95, z + w * .315, w * .3, w * .3, .06, 0xe8c17a, 0]);
        }
        const tall = facade === 1 ? 1.25 : facade === 2 ? .62 : .9;
        const wide = facade === 1 ? .12 : facade === 2 ? .24 : .17;
        for (const d of [-1, 1]) {
            for (const e of [-1, 1]) {
                arr.push([x + d * w * .48, y + h * .50, z + e * w * .48, .33, h, .33, colors.steel, 0]);
            }
            for (let i = .9; i < h - .5; i += 1.9) {
                for (const e of [-1, 1]) {
                    const lit = () => facadeRandom() < .42 ? 0xf2b968 : 0x1f2834;
                    fine.push([x + d * w * .505, y + i, z + e * w * .19, .07, tall, w * wide, lit(), 0]);
                    fine.push([x + e * w * .19, y + i, z + d * w * .505, w * wide, tall, .07, lit(), 0]);
                }
            }
        }
    }
    for (let i = 0; i < 10; i++) {
        const x = 14 + (i % 5) * 4.4;
        const z = i < 5 ? -18 + n(3) : 18 + n(3);
        tower(0, x, z, 3.1 + random(), 5 + random() * 7, 0);
    }
    const arc = new THREE.CylinderGeometry(.17, .17, 1, 7);
    const arch = new THREE.InstancedMesh(arc, materials.armor, 56);
    const archPart = new THREE.Object3D();
    const archStart = new THREE.Vector3(), archEnd = new THREE.Vector3(), archDirection = new THREE.Vector3();
    for (const x of [25, 37, 60, 121]) {
        const baseY = surfaceAt(x, 0) ?? 0;
        const radius = x > 110 ? 13 : 9;
        const zIndex = ZONES.findIndex(z => x >= z.from * CELL && x < (z.to + 1) * CELL);
        for (const side of [-1, 1]) {
            metal[zIndex].push([x, baseY + 1.02, side * radius, 1.03, 2.10, 1.03, colors.dark, 0]);
            metal[zIndex].push([x, baseY + .13, side * radius, 1.46, .27, 1.35, colors.bronze, 0]);
        }
        for (let i = 0; i < 14; i++) {
            const a = i * Math.PI / 14, b = (i + 1) * Math.PI / 14;
            const id = [25, 37, 60, 121].indexOf(x) * 14 + i;
            archStart.set(x, baseY + 2.1 + Math.sin(a) * radius, Math.cos(a) * radius);
            archEnd.set(x, baseY + 2.1 + Math.sin(b) * radius, Math.cos(b) * radius);
            archDirection.subVectors(archEnd, archStart);
            archPart.position.copy(archStart).addScaledVector(archDirection, .5);
            archPart.quaternion.setFromUnitVectors(beamAxis, archDirection.normalize());
            archPart.scale.set(3.1, archStart.distanceTo(archEnd) + .09, 2.6);
            archPart.updateMatrix();
            arch.setMatrixAt(id, archPart.matrix);
        }
    }
    arch.castShadow = false;
    arch.receiveShadow = true;
    scene.add(arch);
    for (let i = 0; i < 5; i++) {
        const x = 42 + i * 4.6;
        const z = i % 2 ? -12 : 12;
        tower(1, x, z, 3.4, 3.4 + random() * 4, surfaceAt(x, z) ?? 0);
    }
    for (const x of [77, 92, 99]) {
        const y = surfaceAt(x, 0) ?? 0;
        metal[2].push([x, y + 5, -6.5, .50, 10, .55, colors.dark, 0]);
        metal[2].push([x, y + 5, 6.5, .50, 10, .55, colors.dark, 0]);
        // Only the first frame keeps its crossbeam: the later ones would cut across
        // the meridian mirror in the view from the bridge head.
        if (x === 77)
            metal[2].push([x, y + 9.5, 0, .46, .42, 13, colors.steel, 0]);
        for (const z of [-6.5, 6.5]) {
            details[2].push([x, y + .06, z, 1.5, .12, 1.5, colors.bronze, 0]);
            for (const d of [-.5, .5])
                for (const e of [-.5, .5])
                    details[2].push([x + d, y + .16, z + e, .16, .14, .16, colors.dark, 0]);
        }
    }
    for (let i = 0; i < 8; i++) {
        // Turned by 22.5 degrees so no tower stands on the route axis in front of the mirror.
        const a = i * Math.PI / 4 + Math.PI / 8;
        const x = 121 + Math.cos(a) * 13;
        const z = Math.sin(a) * 16;
        tower(3, x, z, 3.2, 7 + random() * 8, surfaceAt(x, z) ?? 9);
    }
    for (let i = 0; i < 8; i++) {
        const x = 139 + i * 4.9;
        const h = 9 + random() * 6;
        const y = surfaceAt(x, 0) ?? 9;
        for (const z of [-15.4, 15.4])
            tower(4, x, z, 3.0, h, y);
        if (i % 2 === 0)
            metal[4].push([x, y + h - 1, 0, .72, .85, 30.5, colors.dark, 0]);
    }
    // A decagonal crown of buttresses frames the arena without blocking in-range movement.
    for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8;
        const x = 207 + Math.cos(a) * 20.5;
        const z = Math.sin(a) * 27;
        tower(5, x, z, 3.4, (i % 2 ? 11 : 16), 14);
        metal[5].push([x, 19.8, z, .43, 9, .44, colors.bronze, 0, Math.sin(a) * .33]);
    }
    const device = (x, z, y, radius, golden = false) => {
        const group = new THREE.Group();
        group.position.set(x, y, z);
        scene.add(group);
        individual(group, new THREE.TorusGeometry(radius, .24, 8, 48), materials.copper, 0, 0, 0, 1, 1, 1);
        individual(group, new THREE.TorusGeometry(radius * .81, .062, 6, 40), golden ? materials.ember : materials.glow, 0, 0, 0, 1, 1, 1, false);
        return group;
    };
    const portal = device(6.6, 0, 3.4, 3.12);
    portal.rotation.y = Math.PI / 2;
    const endPortal = device(241, 0, 18.6, 2.7, true);
    endPortal.rotation.y = Math.PI / 2;
    const telescope = device(125, 0, 19.7, 7.5);
    telescope.rotation.set(1.04, -.33, .15);
    individual(telescope, new THREE.CircleGeometry(6.93, 48), materials.armor, 0, 0, -.1, 1, 1, 1);
    for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        const ray = individual(telescope, box, materials.glow, Math.cos(a) * 3.62, Math.sin(a) * 3.62, .05, 6.76, .025, .035, false);
        ray.rotation.z = a;
    }
    // Pedestal stops under the mirror's lower rim so it does not read as a tower
    // standing in front of the glass when seen from the bridge.
    metal[3].push([125, 11.4, 0, 2.6, 4.2, 2.6, colors.dark, 0]);
    metal[3].push([125, 13.6, 0, 4.4, .5, 4.4, colors.bronze, 0]);
    const crown = device(211, 0, 30, 17);
    crown.rotation.x = Math.PI / 2;
    const tracks = device(208, 0, 14.02, 17.1, true);
    tracks.rotation.x = Math.PI / 2;
    // Dissimilar arena components share a packed batch. Repeated trusses use
    // InstancedMesh above so the WebGL backend does not need multi-draw.
    const splice = new THREE.BatchedMesh(5, 1300, 3900, materials.copper);
    const bracket = splice.addGeometry(box);
    const pin = splice.addGeometry(beamCylinder);
    const mount = new THREE.Object3D();
    for (const [i, geo, x, y, z, w, h, d] of [
        [0, bracket, 207, 14.6, -13, 2.8, 1.2, 2.8],
        [1, bracket, 207, 14.6, 13, 2.8, 1.2, 2.8],
        [2, pin, 206, 16.1, -13, .48, 3.2, .48],
        [3, pin, 206, 16.1, 13, .48, 3.2, .48],
        [4, bracket, 221, 14.9, 0, 2.6, 1.8, 2.1],
    ]) {
        mount.position.set(x, y, z);
        mount.scale.set(w, h, d);
        mount.updateMatrix();
        splice.setMatrixAt(splice.addInstance(geo), mount.matrix);
    }
    scene.add(splice);
    const gears = [];
    for (const [x, y, z, r] of [[52, 8.2, 12, 2.0], [152, 12, -14, 5.2], [167, 13, 14, 4.0]]) {
        const gear = device(x, z, y, r, true);
        const teeth = [];
        for (let i = 0; i < 16; i++) {
            const a = i * Math.PI / 8;
            teeth.push([Math.cos(a) * r, Math.sin(a) * r, 0, .54, .39, .55, colors.bronze, 0, a]);
        }
        gear.add(batch(teeth, materials.armor, false));
        gears.push(gear);
    }
    const flags = [];
    for (const x of [76, 90, 101]) {
        const y = surfaceAt(x, 0) ?? 0;
        const flag = individual(scene, box, materials.cloth, x, y + 3.4, -6.6, 1.8, .62, .05, false);
        flags.push(flag);
    }
    for (const [x, y, z] of lights) {
        const zone = ZONES.findIndex(t => x >= t.from * CELL && x < (t.to + 1) * CELL);
        metal[zone].push([x, y - 1.4, z, .11, 2.8, .12, colors.dark, 0]);
        individual(scene, box, zone === 0 || zone === 1 ? materials.ember : materials.glow, x, y, z, .34, .51, .34, false);
    }
    // Brass direction plates follow the main walking route and share the zone detail batches.
    for (const x of [21, 33, 49, 65, 77, 89, 101, 109, 129, 141, 153, 165, 181, 233]) {
        const col = Math.floor(x / CELL);
        const zone = ZONES.findIndex(({ from, to }) => col >= from && col <= to);
        const floor = surfaceAt(x, 0);
        const ahead = surfaceAt(x + .5, 0);
        const behind = surfaceAt(x - .5, 0);
        if (zone < 0 || floor === null || ahead === null || behind === null)
            continue;
        const grade = ahead - behind;
        for (const offset of [-.42, .42]) {
            for (const side of [-1, 1]) {
                const angle = side * .78;
                const pitch = Math.atan(grade * Math.cos(angle));
                details[zone].push([x + offset, floor + offset * grade + .042, side * .27,
                    .78, .03, .14, colors.gold, angle, pitch]);
            }
        }
    }
    const chunks = ZONES.map((zone, i) => {
        const coarse = batch(slabs[i], materials.stone, false);
        const structures = batch(metal[i], materials.steel, true);
        const fine = batch(details[i], materials.steel, false);
        scene.add(coarse, structures, fine);
        return { min: zone.from * CELL, max: (zone.to + 1) * CELL, coarse, structures, fine };
    });
    const stars = new Float32Array(410 * 3);
    for (let i = 0; i < stars.length; i += 3) {
        const az = random() * Math.PI * 2;
        const y = .13 + random() * .84;
        const radius = Math.sqrt(1 - y * y) * 345;
        stars[i] = 110 + Math.cos(az) * radius;
        stars[i + 1] = 330 * y;
        stars[i + 2] = Math.sin(az) * radius;
    }
    const starGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(stars, 3));
    scene.add(new THREE.Points(starGeometry, new THREE.PointsMaterial({ color: 0xd1e6f8, size: .48, transparent: true, opacity: .75, depthWrite: false, fog: false })));
    const locked = (x, z, w) => {
        const gate = new THREE.Group();
        gate.position.set(x, surfaceAt(x, z) ?? 0, z);
        scene.add(gate);
        const bars = [[0, 3.2, 0, .34, .56, w * 2, colors.bronze, 0]];
        for (let j = -w + .3; j < w; j += .70)
            bars.push([0, 2.6, j, .2, 5.2, .16, colors.steel, 0]);
        gate.add(batch(bars, materials.steel, true));
        return gate;
    };
    const mirrorGate = locked(137, 0, 19.8);
    const shortcutGate = locked(137, -24, 4);
    const bossGate = locked(185, 0, 36);
    const shutter = locked(228, 0, 36);
    const pointLights = [new THREE.PointLight(0xffa549, 110, 18), new THREE.PointLight(0x78ddff, 160, 22)];
    pointLights[0].position.set(49, 4.2, 4);
    pointLights[1].position.set(210, 22, 0);
    scene.add(...pointLights);
    function tick(time, x, wind, mirror) {
        for (const chunk of chunks) {
            const distance = Math.max(chunk.min - x, x - chunk.max, 0);
            chunk.fine.visible = distance < 60;
            chunk.structures.castShadow = distance < 130;
        }
        telescope.rotation.z += mirror ? .002 : .00045;
        for (let i = 0; i < gears.length; i++)
            gears[i].rotation.z = time * (i % 2 === 0 ? .4 : -.27);
        for (let i = 0; i < flags.length; i++)
            flags[i].rotation.y = wind * .85 + Math.sin(time * 9 + i) * .15;
    }
    return { tick, mirrorGate, shortcutGate, bossGate, shutter, endPortal, footings };
}
export function marker(scene, materials, x, z, warm = false) {
    const group = new THREE.Group();
    group.position.set(x, surfaceAt(x, z) ?? 0, z);
    scene.add(group);
    individual(group, beamCylinder, materials.armor, 0, .45, 0, .36, .9, .36);
    individual(group, jointGeo, warm ? materials.ember : materials.glow, 0, 1.18, 0, .24, .36, .24, false);
    return group;
}
const rigsByScene = new WeakMap();
function addRigBatch(scene, root) {
    let registry = rigsByScene.get(scene);
    if (!registry) {
        registry = { roots: [], batches: [] };
        rigsByScene.set(scene, registry);
    }
    registry.roots.push(root);
    const batches = registry.batches;
    root.traverse(object => {
        if (!(object instanceof THREE.Mesh) || !object.visible)
            return;
        const geometry = object.geometry, material = object.material, shadows = object.castShadow;
        let batch = batches.find(entry => entry.mesh.geometry === geometry && entry.mesh.material === material && entry.mesh.castShadow === shadows);
        if (batch && batch.parts.length >= batch.mesh.instanceMatrix.count) {
            // grow: the dressed cast has many small parts per figure
            const old = batch.mesh;
            const mesh = new THREE.InstancedMesh(geometry, material, old.instanceMatrix.count * 2);
            mesh.count = 0;
            mesh.castShadow = old.castShadow;
            mesh.receiveShadow = old.receiveShadow;
            mesh.frustumCulled = false;
            mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            scene.remove(old);
            old.dispose();
            scene.add(mesh);
            batch.mesh = mesh;
        }
        if (!batch) {
            const mesh = new THREE.InstancedMesh(geometry, material, 128);
            mesh.count = 0;
            mesh.castShadow = shadows;
            mesh.receiveShadow = object.receiveShadow;
            mesh.frustumCulled = false;
            mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            scene.add(mesh);
            batch = { mesh, parts: [] };
            batches.push(batch);
        }
        batch.parts.push({ root, part: object });
        object.visible = false;
    });
}
// Stops drawing a rig's kitbash parts, for a rig that a loaded model replaces.
// The parts stay hidden; the rig's groups keep driving the animation.
export function detachRigFromBatches(scene, root) {
    const registry = rigsByScene.get(scene);
    if (!registry)
        return;
    registry.roots = registry.roots.filter(entry => entry !== root);
    for (const batch of registry.batches)
        batch.parts = batch.parts.filter(entry => entry.root !== root);
}
export function updateRigBatches(scene) {
    const registry = rigsByScene.get(scene);
    if (!registry)
        return;
    for (const rig of registry.roots)
        if (rig.visible)
            rig.updateMatrixWorld(true);
    for (const { mesh, parts } of registry.batches) {
        let count = 0;
        for (const { root, part } of parts) {
            if (!root.visible)
                continue;
            mesh.setMatrixAt(count++, part.matrixWorld);
        }
        mesh.count = count;
        mesh.visible = count > 0;
        if (count > 0)
            mesh.instanceMatrix.needsUpdate = true;
    }
}
// Shared character kit. Every rig on this floor is assembled from the same five
// shapes and the same material rules, so the cast reads as one family:
//   friendly  = blue steel plates + cyan lamps
//   townsfolk = work cloth + bronze trim + cyan lamps
//   hostile   = bronze plates + ember lamps
// Humanoids follow ART_DIRECTION_BIBLE.md: 1.72 m adult male, 1.62 m adult female,
// about 7.3 heads tall. Roles differ by silhouette, never by a different kit.
const disc = new THREE.CylinderGeometry(1, 1, 1, 18);
const ring = new THREE.TorusGeometry(1, .09, 6, 28);
const FEMALE = 1.62 / 1.72;
// The scene's steel is pure white for tinted world geometry, which blows out on a
// figure. The hero gets one muted silver-steel, made once per material set.
const heroSteelCache = new WeakMap();
function heroSteel(mat) {
    let steel = heroSteelCache.get(mat);
    if (!steel) {
        steel = new THREE.MeshStandardNodeMaterial({ color: 0x9aa8b8, metalness: .62, roughness: .5 });
        heroSteelCache.set(mat, steel);
    }
    return steel;
}
// Townsfolk each get their own work cloth so they read apart at a distance:
// the forge lead in leather brown, the night astronomer in navy, the cage worker
// in an olive work suit.
const clothCache = new WeakMap();
function workCloth(mat, hex) {
    let byColour = clothCache.get(mat);
    if (!byColour) {
        byColour = new Map();
        clothCache.set(mat, byColour);
    }
    let cloth = byColour.get(hex);
    if (!cloth) {
        cloth = new THREE.MeshStandardNodeMaterial({ color: hex, roughness: .82, metalness: .05 });
        byColour.set(hex, cloth);
    }
    return cloth;
}
const TOWNSFOLK_CLOTH = { smith: 0x6a4630, astronomer: 0x2c3f7c, worker: 0x56663e };
function lookFor(kind, mat) {
    if (kind === 'guard' || kind === 'beast' || kind === 'boss')
        return { plate: mat.copper, trim: mat.armor, lamp: mat.ember, cloth: mat.cloth };
    if (kind === 'smith' || kind === 'astronomer' || kind === 'worker') {
        const cloth = workCloth(mat, TOWNSFOLK_CLOTH[kind]);
        return { plate: cloth, trim: mat.copper, lamp: mat.glow, cloth };
    }
    if (kind === 'hero')
        return { plate: heroSteel(mat), trim: mat.copper, lamp: mat.glow, cloth: mat.cloth };
    return { plate: mat.armor, trim: mat.copper, lamp: mat.glow, cloth: mat.cloth };
}
function humanoid(torso, shoulders, hips, root, look, plated) {
    const { plate, trim, lamp, cloth } = look;
    const shell = plated ? plate : cloth;
    // pelvis, waist and chest
    individual(torso, box, cloth, 0, .90, 0, .34, .20, .24, false).rotation.y = .055;
    individual(torso, box, trim, 0, 1.01, 0, .31, .045, .22, false);
    individual(torso, jointGeo, shell, 0, 1.25, 0, .30, .25, .19);
    individual(torso, box, lamp, 0, 1.27, .175, .07, .085, .03, false);
    // neck and head: 0.24 m tall head, crown at 1.72 m
    individual(torso, beamCylinder, cloth, 0, 1.47, 0, .06, .08, .06, false);
    individual(torso, jointGeo, shell === cloth ? trim : shell, 0, 1.60, 0, .105, .12, .11, false);
    individual(torso, box, lamp, 0, 1.615, .092, .15, .026, .03, false);
    for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1 : 1;
        const shoulder = shoulders[i], leg = hips[i];
        shoulder.position.set(side * .27, 1.40, 0);
        shoulder.rotation.z = side * .10;
        torso.add(shoulder);
        individual(shoulder, jointGeo, plated ? plate : trim, 0, -.02, 0, .12, .10, .12, false);
        individual(shoulder, beamCylinder, cloth, 0, -.20, 0, .065, .27, .065, false);
        individual(shoulder, box, plated ? plate : trim, 0, -.40, 0, .11, .19, .11, false);
        individual(shoulder, jointGeo, cloth, 0, -.53, .01, .06, .06, .06, false);
        leg.position.set(side * .12, .86, 0);
        root.add(leg);
        individual(leg, beamCylinder, plated ? plate : cloth, 0, -.20, 0, .085, .40, .09, false);
        individual(leg, jointGeo, trim, 0, -.42, .025, .075, .08, .08, false);
        individual(leg, box, plated ? plate : cloth, 0, -.61, -.005, .13, .32, .14, false);
        individual(leg, box, trim, 0, -.81, .055, .15, .10, .25, false);
    }
}
// The sword hangs from a grip pivot tilted down and forward, so at rest the blade
// points at the ground ahead instead of jutting out level at waist height (where it
// went through whoever stood beside the swordsman). Swings rotate the arm as before.
function weapon(hand, look, mat, length, width) {
    const grip = new THREE.Group();
    grip.position.set(0, -.53, 0);
    grip.rotation.x = 1.12;
    hand.add(grip);
    const blade = individual(grip, box, mat.armor, 0, 0, .14 + length / 2, .05, width, length, false);
    individual(grip, box, look.lamp, .027, 0, .16 + length / 2, .006, width * .3, length * .93, false);
    individual(grip, box, look.trim, 0, 0, .12, .21, .05, .04, false);
    return blade;
}
export function createRig(scene, mat, kind) {
    const root = new THREE.Group();
    const torso = new THREE.Group();
    root.add(torso);
    const enemy = kind === 'beast' || kind === 'guard' || kind === 'boss';
    const look = lookFor(kind, mat);
    const shoulders = [new THREE.Group(), new THREE.Group()];
    const hips = [new THREE.Group(), new THREE.Group()];
    const hand = shoulders[1], offHand = shoulders[0];
    let blade;
    const cast = kind !== 'player' && kind !== 'hero';
    if (cast) {
        // the concept-sheet cast (cast.ts)
        blade = dressCast(kind, mat, root, torso, shoulders, hips);
        if (kind === 'astronomer')
            root.scale.setScalar(FEMALE);
        if (kind === 'guard')
            root.scale.setScalar(1.08);
    }
    else {
        humanoid(torso, shoulders, hips, root, look, true);
        blade = weapon(hand, look, mat, kind === 'hero' ? 1.15 : 1.05, .10);
    }
    switch (cast ? 'cast' : kind) {
        case 'player':
            // coat tails and a single pauldron
            individual(torso, box, mat.cloth, 0, .98, -.14, .36, .52, .03, false).rotation.x = .12;
            individual(offHand, jointGeo, look.plate, -.02, .03, 0, .15, .09, .14, false);
            break;
        case 'hero': {
            // 星鉚巡劍士: an original Floor 084 swordsman. Bright steel and bronze on
            // purpose, with an asymmetric half-mantle, a swept bronze crest, brow goggles,
            // a trailing scarf and a small counterweight gear on the back.
            for (let k = 0; k < 4; k++) {
                const fin = individual(torso, box, mat.copper, (k - 1.5) * .045, 1.70 - Math.abs(k - 1.5) * .012, -.05 - k % 2 * .01, .035, .05, .20, false);
                fin.rotation.x = -.55;
                fin.rotation.z = (k - 1.5) * .12;
            }
            individual(torso, box, mat.copper, 0, 1.655, 0, .225, .032, .235, false);
            // brow goggles pushed up onto the crest band, lenses tilted skyward
            for (const gx of [-.048, .048]) {
                const lens = individual(torso, disc, mat.armor, gx, 1.695, .095, .034, .03, .034, false);
                lens.rotation.x = Math.PI / 2 - .5;
                const glass = individual(torso, disc, mat.glow, gx, 1.699, .11, .024, .012, .024, false);
                glass.rotation.x = Math.PI / 2 - .5;
            }
            individual(torso, box, mat.copper, 0, 1.15, .155, .26, .04, .02, false);
            individual(torso, beamCylinder, mat.cloth, 0, 1.44, 0, .115, .07, .11, false);
            const tail1 = individual(torso, box, mat.cloth, -.07, 1.24, -.16, .07, .40, .02, false);
            tail1.rotation.x = .38;
            tail1.rotation.z = .12;
            const tail2 = individual(torso, box, mat.cloth, -.13, 1.20, -.15, .06, .32, .02, false);
            tail2.rotation.x = .30;
            tail2.rotation.z = .25;
            const mantle = individual(offHand, box, mat.cloth, -.05, -.16, -.03, .17, .40, .21, false);
            mantle.rotation.z = -.10;
            individual(offHand, box, mat.copper, -.06, .03, 0, .19, .03, .22, false);
            individual(offHand, jointGeo, heroSteel(mat), -.02, .02, 0, .15, .10, .15, false);
            const gear = individual(torso, ring, mat.copper, 0, 1.28, -.17, .12, .12, .5, false);
            individual(torso, disc, mat.armor, 0, 1.28, -.165, .06, .02, .06, false).rotation.x = Math.PI / 2;
            gear.rotation.z = .3;
            const sheath = individual(torso, box, mat.armor, -.19, .82, .02, .04, .07, .62, false);
            sheath.rotation.x = .9;
            sheath.rotation.y = .15;
            individual(torso, box, mat.copper, -.19, 1.02, -.23, .05, .08, .05, false).rotation.x = .9;
            individual(hand, box, mat.copper, 0, -.40, 0, .125, .12, .125, false);
            break;
        }
    }
    if (kind === 'boss')
        root.scale.setScalar(2.2);
    if (kind !== 'boss') {
        // soft contact shadow, so the feet read as planted on grating and stairs
        individual(root, disc, contactShadow(), 0, .012, .02, kind === 'beast' ? .42 : .34, .004, kind === 'beast' ? .62 : .30, false);
    }
    scene.add(root);
    addRigBatch(scene, root);
    return { root, torso, shoulders, hips, blade, enemy, kind };
}
let shadowMaterial = null;
function contactShadow() {
    if (!shadowMaterial) {
        const m = new THREE.MeshBasicNodeMaterial({ color: 0x05080e, transparent: true, depthWrite: false });
        m.opacityNode = float(1).sub(uv().sub(.5).length().mul(2)).clamp(0, 1).mul(.42);
        m.polygonOffset = true;
        m.polygonOffsetFactor = -1;
        shadowMaterial = m;
    }
    return shadowMaterial;
}
const guardBlend = new WeakMap();
export function animateRig(rig, time, pace, action, lean = 0, pose) {
    if (pose && rig.kind !== 'beast') {
        animatePosed(rig, time, pace, action, lean, pose);
        return;
    }
    const strike = Math.sin(action * Math.PI);
    if (rig.kind === 'beast') {
        const gait = Math.sin(time * 11) * pace;
        rig.shoulders[0].rotation.x = gait * .7;
        rig.shoulders[1].rotation.x = -gait * .7;
        rig.hips[0].rotation.x = -gait * .7;
        rig.hips[1].rotation.x = gait * .7;
        rig.torso.rotation.x = -strike * .22;
        rig.torso.position.z = strike * .30;
        rig.torso.position.y = Math.abs(gait) * .03;
        return;
    }
    const gait = Math.sin(time * (rig.enemy ? 9 : 12)) * pace;
    rig.hips[0].rotation.x = gait * .63;
    rig.hips[1].rotation.x = -gait * .63;
    rig.shoulders[0].rotation.x = -gait * .38;
    rig.shoulders[1].rotation.x = gait * .42 - strike * 1.82;
    rig.shoulders[1].rotation.y = strike * 1.32;
    rig.torso.rotation.z = lean + Math.sin(time * 2.6) * .016;
    rig.torso.position.y = Math.abs(gait) * .035;
}
function animatePosed(rig, time, pace, action, lean, pose) {
    const [offArm, swordArm] = rig.shoulders;
    const gait = Math.sin(time * 12) * pace;
    const g = (guardBlend.get(rig) ?? 0) + ((pose.guard ? 1 : 0) - (guardBlend.get(rig) ?? 0)) * .22;
    guardBlend.set(rig, g);
    // heavy: overhead wind-up for the first 30% of the swing, then a downward cut;
    // light: the original symmetric swing
    let raise = 0, cut = Math.sin(action * Math.PI);
    if (pose.heavy && action > 0) {
        raise = action < .3 ? Math.sin(action / .3 * Math.PI / 2) : Math.max(0, 1 - (action - .3) / .15);
        cut = action < .3 ? 0 : Math.sin((action - .3) / .7 * Math.PI);
    }
    // idle: slow weight shift from foot to foot when standing
    const still = Math.max(0, 1 - pace * 4);
    const shift = Math.sin(time * 1.15) * still;
    rig.hips[0].rotation.x = gait * .63 + g * .25;
    rig.hips[1].rotation.x = -gait * .63 - g * .35;
    rig.hips[0].rotation.z = shift * .035;
    rig.hips[1].rotation.z = shift * .035;
    rig.torso.position.x = shift * .02;
    rig.torso.position.y = Math.abs(gait) * .035 - g * .05 + still * Math.sin(time * 2.3) * .004;
    rig.torso.rotation.x = g * .1 - raise * .12 + cut * .08;
    rig.torso.rotation.z = lean + shift * .025 + Math.sin(time * 2.6) * .016;
    // shield arm: swings when walking, comes across the chest when guarding
    offArm.rotation.set(-gait * .38 * (1 - g) - g * Math.PI / 2, 0, -.10 + g * (Math.PI / 2 + .10));
    offArm.position.z = g * .22;
    // sword arm: guard holds the blade up and forward, heavy lifts it overhead
    swordArm.rotation.x = gait * .42 * (1 - g) - g * .85 - raise * 2.5 - cut * 1.82;
    swordArm.rotation.y = cut * 1.32 * (pose.heavy ? .45 : 1);
}
export function pointRig(rig, heading) {
    rig.root.quaternion.setFromAxisAngle(spinAxis, Math.PI / 2 - heading);
}
export function placeBeam(mesh, from, to, direction) {
    direction.subVectors(to, from);
    mesh.position.copy(from).addScaledVector(direction, .5);
    mesh.quaternion.setFromUnitVectors(beamAxis, direction.normalize());
    mesh.scale.y = from.distanceTo(to);
}
