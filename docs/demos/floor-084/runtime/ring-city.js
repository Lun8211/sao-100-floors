// AI-assisted original floor implementation for @Angus20030.
// The ring city from the floor keeper's concept art (floors/floor-084/images/):
// the walkable route is the south arc of a great ring deck that closes around a
// central cloud abyss, with the meridian mirror island at its centre, the
// counterweight gantry hanging in the abyss, the steel crown fortress on the east
// arc, twin forge chimneys, glass-domed halls, pylons sinking into a sea of
// cloud and a milky way overhead.
//
// Everything here is scenery: no colliders, nothing inside the walkable cells, so
// the route, story spots and combat stay exactly as they were.
import * as THREE from 'three/webgpu';
import { color as tslColor, float, mix, mx_fractal_noise_float, positionLocal, positionWorld, time, uv, vec3 } from 'three/tsl';
import { PALETTE, seedRandom } from './floor.config.js';
import { surfaceAt } from './topology.js';
import { atmosphere, cloudLit, cloudShade } from './sky-weather.js';
const RADIUS = 230;
const HALF_CHORD = 124;
const CENTER = { x: 124, z: -Math.sqrt(RADIUS * RADIUS - HALF_CHORD * HALF_CHORD) };
const WEST = Math.atan2(-CENTER.z, -HALF_CHORD); // where the ring meets the town gate
const EAST = Math.atan2(-CENTER.z, HALF_CHORD); // where it meets the east stairs
const SPAN = Math.PI * 2 - (WEST - EAST); // the ring outside the route
const DECK_WIDTH = 30;
const CLOUD_Y = -58;
const box = new THREE.BoxGeometry(1, 1, 1);
const taper = new THREE.CylinderGeometry(1, .42, 1, 8);
const column = new THREE.CylinderGeometry(1, 1, 1, 12);
const puffGeometry = new THREE.IcosahedronGeometry(1, 1);
const up = new THREE.Vector3(0, 1, 0);
function instanced(parts, geometry, material, coloured = true) {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, parts.length));
    const o = new THREE.Object3D();
    const tint = new THREE.Color();
    parts.forEach(([x, y, z, sx, sy, sz, c, yaw, pitch = 0], i) => {
        o.position.set(x, y, z);
        o.rotation.set(pitch, yaw, 0, 'YXZ');
        o.scale.set(sx, sy, sz);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
        if (coloured)
            mesh.setColorAt(i, tint.setHex(c));
    });
    mesh.count = parts.length;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.computeBoundingSphere();
    return mesh;
}
// A thin box from a to b, for cables, braces and bridge spans.
function spanPart(a, b, thick, c) {
    const d = new THREE.Vector3().subVectors(b, a);
    const length = d.length();
    const yaw = Math.atan2(d.x, d.z);
    const pitch = -Math.asin(d.y / length);
    return [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, thick, thick, length, c, yaw, pitch];
}
export function createRingCity(scene, materials, economical) {
    const random = seedRandom(84084);
    const steel = [], stone = [], lamps = [], windows = [], glassParts = [];
    const pylons = [], cables = [];
    const C = PALETTE;
    // ---------- the ring deck ----------
    const segments = economical ? 64 : 96;
    const deckY = (t) => -.4 + 16 * t;
    for (let i = 0; i < segments; i++) {
        const t = (i + .5) / segments;
        const a = WEST + t * SPAN;
        const cx = CENTER.x + Math.cos(a) * RADIUS, cz = CENTER.z + Math.sin(a) * RADIUS;
        const y = deckY(t);
        const yaw = -a; // local z runs along the ring, local x points out from the centre
        const length = SPAN * RADIUS / segments + .4;
        const radial = (r) => [CENTER.x + Math.cos(a) * r, CENTER.z + Math.sin(a) * r];
        stone.push([cx, y - .5, cz, DECK_WIDTH, 1, length, 0x353d4d, yaw]);
        steel.push([cx, y - 2.6, cz, DECK_WIDTH * .82, 3.2, length, C.dark, yaw]);
        for (const side of [-1, 1]) {
            const [rx, rz] = radial(RADIUS + side * DECK_WIDTH / 2);
            steel.push([rx, y + .95, rz, .22, .16, length, C.steel, yaw]);
            steel.push([rx, y - 1.3, rz, .7, 2.6, length, C.dark, yaw]);
            lamps.push([rx, y + 1.7, rz, .6, .85, .6, 0, yaw]);
            steel.push([rx, y + .75, rz, .14, 1.5, .14, C.bronze, yaw]);
        }
        // houses along both edges, windows on the faces that look over the deck
        for (const side of [-1, 1]) {
            if (side === -1 && i % 2)
                continue;
            const r = RADIUS + side * (DECK_WIDTH / 2 - 4.5);
            const [hx, hz] = radial(r);
            const h = 4.5 + random() * (side > 0 ? 6 : 3.5);
            const w = Math.min(length - 1.5, 8 + random() * 3);
            steel.push([hx, y + h / 2, hz, 6.5, h, w, random() > .5 ? 0x2b3343 : 0x353c4b, yaw]);
            steel.push([hx, y + h + .35, hz, 7.3, .7, w + .6, C.dark, yaw]);
            if (random() > .6)
                glassParts.push([hx, y + h + 1.4, hz, 2.6, 2.2, 2.6, 0, yaw]);
            const [fx, fz] = radial(r - side * 3.3);
            for (let k = -1; k <= 1; k++) {
                const along = k * w * .28;
                for (let floor = 1.6; floor < h - .6; floor += 2.4) {
                    windows.push([fx + Math.sin(yaw) * along, y + floor, fz + Math.cos(yaw) * along, .3, 1.5, 1.3, 0, yaw]);
                }
            }
        }
        // pylons sinking into the clouds, braced back to the keel
        if (i % 3 === 0) {
            for (const side of [-1, 1]) {
                const [px, pz] = radial(RADIUS + side * DECK_WIDTH * .38);
                const depth = y - CLOUD_Y + 6;
                pylons.push([px, y - 4 - depth / 2, pz, 2.4, depth, 2.4, C.dark, 0]);
                lamps.push([px, y - 12, pz, .9, .7, .9, 0, 0]);
                const [kx, kz] = radial(RADIUS);
                cables.push(spanPart(new THREE.Vector3(px, y - 26, pz), new THREE.Vector3(kx, y - 3, kz), .22, C.steel));
            }
        }
    }
    // ---------- under the walkable route: girders, pylons and cables ----------
    for (let x = 12; x <= 236; x += 28) {
        const y = x < 40 ? 0 : x < 72 ? (x - 40) / 8 : x < 104 ? 4 + (x - 72) / 8 : x < 136 ? 8 + (x - 104) / 10.7 : x < 184 ? 11 + (x - 136) / 16 : 14;
        for (const side of [-1, 1]) {
            const z = side * 30;
            const depth = y - CLOUD_Y + 4;
            pylons.push([x, y - 6 - depth / 2, z, 3.2, depth, 3.2, C.dark, 0]);
            lamps.push([x, y - 16, z, 1.1, .8, 1.1, 0, 0]);
            cables.push(spanPart(new THREE.Vector3(x, y - 30, z), new THREE.Vector3(x + 14, y - 3, 0), .28, C.steel));
            cables.push(spanPart(new THREE.Vector3(x, y - 30, z), new THREE.Vector3(x - 14, y - 3, 0), .28, C.steel));
        }
        steel.push([x, y - 7, 0, 3, 6, 58, C.dark, 0]);
    }
    // ---------- meridian mirror island at the ring centre ----------
    const island = { x: CENTER.x, y: 8, z: CENTER.z };
    const islandGroup = new THREE.Group();
    islandGroup.position.set(island.x, island.y, island.z);
    scene.add(islandGroup);
    stone.push([island.x, island.y - 1, island.z, 1, 1, 1, 0x48536a, 0]);
    const platform = new THREE.Mesh(column, materials.stone);
    platform.scale.set(46, 3, 46);
    platform.position.y = -1.5;
    islandGroup.add(platform);
    for (let k = 0; k < 12; k++) {
        const a = k * Math.PI / 6;
        pylons.push([island.x + Math.cos(a) * 34, island.y - 3 - (island.y - CLOUD_Y) / 2, island.z + Math.sin(a) * 34, 3.4, island.y - CLOUD_Y + 2, 3.4, C.dark, 0]);
        lamps.push([island.x + Math.cos(a) * 45, island.y + 1.4, island.z + Math.sin(a) * 45, .5, .7, .5, 0, 0]);
    }
    // domed hall
    const hall = new THREE.Mesh(column, materials.steel);
    hall.scale.set(18, 12, 18);
    hall.position.set(-6, 6, -10);
    islandGroup.add(hall);
    const glass = new THREE.MeshStandardNodeMaterial({ color: 0x8fb3cf, metalness: .3, roughness: .15, transparent: true, opacity: .55 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(16, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), glass);
    dome.position.set(-6, 12, -10);
    islandGroup.add(dome);
    const ribs = new THREE.InstancedMesh(new THREE.TorusGeometry(16.1, .25, 6, 40, Math.PI), materials.copper, 8);
    const rib = new THREE.Object3D();
    for (let k = 0; k < 8; k++) {
        rib.position.set(-6, 12, -10);
        rib.rotation.set(0, k * Math.PI / 8, 0);
        rib.updateMatrix();
        ribs.setMatrixAt(k, rib.matrix);
    }
    islandGroup.add(ribs);
    for (let k = 0; k < 16; k++) {
        const a = k * Math.PI / 8;
        windows.push([island.x - 6 + Math.cos(a) * 18.1, island.y + 6, island.z - 10 + Math.sin(a) * 18.1, 1.4, 3.2, .25, 0, Math.PI / 2 - a]);
    }
    // the giant tilted mirror, turned toward the route
    const yoke = new THREE.Group();
    yoke.position.set(8, 30, 8);
    islandGroup.add(yoke);
    const mirror = new THREE.Group();
    yoke.add(mirror);
    const mirrorRing = new THREE.Mesh(new THREE.TorusGeometry(26, 1.3, 10, 72), materials.copper);
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(23.6, .45, 8, 72), materials.armor);
    const starGlass = new THREE.MeshBasicNodeMaterial({ fog: false });
    // a painted star field so the mirror reads as reflecting the night sky
    const field = mx_fractal_noise_float(positionLocal.mul(.18), 3, 2, .5);
    const sparks = mx_fractal_noise_float(positionLocal.mul(1.7), 1, 2, .5).smoothstep(.55, .8);
    starGlass.colorNode = mix(tslColor(0x0d1838), tslColor(0x4a5fa8), field.mul(.5).add(.5)).add(vec3(sparks.mul(.9)));
    const disc = new THREE.Mesh(new THREE.CircleGeometry(23.4, 64), starGlass);
    disc.position.z = -.2;
    mirror.add(mirrorRing, innerRing, disc);
    // brass graduation ring with 72 ticks (long every 30 degrees) and a meridian arc
    const brass = new THREE.MeshStandardNodeMaterial({ color: 0xd3a24e, metalness: .85, roughness: .32 });
    const scaleRing = new THREE.Mesh(new THREE.TorusGeometry(28.4, .5, 8, 96), brass);
    const ticks = new THREE.InstancedMesh(box, brass, 72);
    const mark = new THREE.Object3D();
    for (let k = 0; k < 72; k++) {
        const a = k * Math.PI / 36, long = k % 6 === 0;
        const r = long ? 30 : 29.4;
        mark.position.set(Math.cos(a) * r, Math.sin(a) * r, .2);
        mark.rotation.set(0, 0, a);
        mark.scale.set(long ? 3.2 : 1.6, long ? .55 : .3, .5);
        mark.updateMatrix();
        ticks.setMatrixAt(k, mark.matrix);
    }
    for (let k = 0; k < 12; k++) {
        const a = k * Math.PI / 6;
        const stud = new THREE.Mesh(new THREE.CylinderGeometry(.9, .9, .7, 12), brass);
        stud.rotation.x = Math.PI / 2;
        stud.position.set(Math.cos(a) * 32.2, Math.sin(a) * 32.2, .2);
        mirror.add(stud);
    }
    mirror.add(scaleRing, ticks);
    // half ring over the mirror, from hub to hub, like an instrument's meridian arc
    const meridian = new THREE.Mesh(new THREE.TorusGeometry(31, .7, 8, 64, Math.PI), brass);
    yoke.add(meridian);
    const meridianTicks = new THREE.InstancedMesh(box, brass, 19);
    for (let k = 0; k <= 18; k++) {
        const a = k * Math.PI / 18;
        mark.position.set(Math.cos(a) * 31.9, Math.sin(a) * 31.9, 0);
        mark.rotation.set(0, 0, a);
        mark.scale.set(k % 3 === 0 ? 2.6 : 1.4, .45, .5);
        mark.updateMatrix();
        meridianTicks.setMatrixAt(k, mark.matrix);
    }
    yoke.add(meridianTicks);
    mirror.rotation.x = -.62;
    yoke.rotation.y = -.25;
    for (const side of [-1, 1]) {
        const arm = new THREE.Mesh(box, materials.steel);
        arm.scale.set(2.2, 30, 2.6);
        arm.position.set(side * 27, -15, 0);
        yoke.add(arm);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 2.4, 20), materials.copper);
        hub.rotation.z = Math.PI / 2;
        hub.position.set(side * 27, 0, 0);
        yoke.add(hub);
    }
    // bridges from the island to the ring and toward the route
    for (const a of [Math.PI / 2, Math.PI, 0]) {
        const from = new THREE.Vector3(island.x + Math.cos(a) * 46, island.y - .3, island.z + Math.sin(a) * 46);
        const reach = a === Math.PI / 2 ? -CENTER.z - 40 : RADIUS - DECK_WIDTH / 2;
        const to = new THREE.Vector3(island.x + Math.cos(a) * reach, a === Math.PI / 2 ? 9 : a === 0 ? 14 : 2, island.z + Math.sin(a) * reach);
        const deck = spanPart(from, to, 1, 0x46526a);
        deck[3] = 9;
        deck[4] = .8;
        stone.push(deck);
        const n = Math.floor(from.distanceTo(to) / 14);
        for (let k = 0; k <= n; k++) {
            const p = from.clone().lerp(to, k / n);
            const side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(4.5);
            lamps.push([p.x + side.x, p.y + 1.5, p.z + side.z, .4, .6, .4, 0, 0]);
            lamps.push([p.x - side.x, p.y + 1.5, p.z - side.z, .4, .6, .4, 0, 0]);
            if (k % 2 === 0)
                pylons.push([p.x, p.y - 4 - (p.y - CLOUD_Y) / 2, p.z, 1.6, p.y - CLOUD_Y, 1.6, C.dark, 0]);
        }
    }
    // ---------- counterweight gantry in the abyss ----------
    const gantry = { x: 182, z: -98 };
    for (const side of [-1, 1]) {
        const gx = gantry.x + side * 16;
        for (const dz of [-3, 3])
            for (const dx of [-3, 3])
                steel.push([gx + dx, 12, gantry.z + dz, 1.2, 74, 1.2, C.dark, 0]);
        for (let h = -20; h < 48; h += 8) {
            cables.push(spanPart(new THREE.Vector3(gx - 3, h, gantry.z - 3), new THREE.Vector3(gx + 3, h + 8, gantry.z - 3), .4, C.steel));
            cables.push(spanPart(new THREE.Vector3(gx - 3, h, gantry.z + 3), new THREE.Vector3(gx + 3, h + 8, gantry.z + 3), .4, C.steel));
            steel.push([gx, h, gantry.z, 7, .5, 7, C.dark, 0]);
        }
        lamps.push([gx, 49.5, gantry.z, 1, 1, 1, 0, 0]);
    }
    steel.push([gantry.x, 48, gantry.z, 40, 3.2, 8, C.dark, 0]);
    steel.push([gantry.x, 46, gantry.z, 34, 1, 7, C.steel, 0]);
    const pulley = new THREE.Mesh(new THREE.TorusGeometry(3.6, .7, 8, 28), materials.copper);
    pulley.position.set(gantry.x, 44.5, gantry.z);
    scene.add(pulley);
    const weight = new THREE.Group();
    weight.position.set(gantry.x, 18, gantry.z);
    scene.add(weight);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 10, 28), materials.copper);
    weight.add(drum);
    for (const h of [-3.6, 0, 3.6]) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(7.05, .35, 6, 36), materials.armor);
        band.rotation.x = Math.PI / 2;
        band.position.y = h;
        weight.add(band);
    }
    const ropes = [];
    for (const dx of [-2.4, 0, 2.4]) {
        const rope = new THREE.Mesh(box, materials.steel);
        rope.position.set(gantry.x + dx, 0, gantry.z);
        rope.scale.set(.18, 1, .18);
        scene.add(rope);
        ropes.push(rope);
    }
    // ---------- steel crown fortress on the east arc ----------
    const crownAngle = EAST - .42;
    const fort = { x: CENTER.x + Math.cos(crownAngle) * RADIUS, z: CENTER.z + Math.sin(crownAngle) * RADIUS, y: 15.6 };
    for (let tier = 0; tier < 4; tier++) {
        const r = 26 - tier * 5.5, h = 8 - tier;
        const base = fort.y + tier * 7.5;
        for (let k = 0; k < 8; k++) {
            const a = k * Math.PI / 4 + Math.PI / 8;
            steel.push([fort.x + Math.cos(a) * r * .85, base + h / 2, fort.z + Math.sin(a) * r * .85, r * .78, h, 3.5, 0x3d475a, Math.PI / 2 - a]);
            if (tier < 3)
                for (const f of [-1, 1])
                    windows.push([fort.x + Math.cos(a) * (r * .85 + 1.8), base + h * .5, fort.z + Math.sin(a) * (r * .85 + 1.8) + f, .8, 2.2, .25, 0, Math.PI / 2 - a]);
        }
        steel.push([fort.x, base + h / 2, fort.z, r * 1.3, h, r * 1.3, 0x343e50, Math.PI / 8]);
    }
    for (let k = 0; k < 10; k++) {
        const a = k * Math.PI / 5;
        const r = 30;
        steel.push([fort.x + Math.cos(a) * r, fort.y + 9, fort.z + Math.sin(a) * r, 4, 20, 6, 0x4a5468, Math.PI / 2 - a, .28]);
    }
    for (let k = 0; k < 9; k++) {
        const a = k * 2.4, r = k === 0 ? 0 : 3 + (k % 3) * 2.6;
        const h = 12 + random() * 16;
        steel.push([fort.x + Math.cos(a) * r, fort.y + 30 + h / 2, fort.z + Math.sin(a) * r, 1.6, h, 1.6, C.steel, 0]);
        lamps.push([fort.x + Math.cos(a) * r, fort.y + 30 + h + .6, fort.z + Math.sin(a) * r, .5, 1, .5, 0, 0]);
    }
    const banner = new THREE.Mesh(box, new THREE.MeshStandardNodeMaterial({ color: 0x7a1f26, roughness: .8 }));
    banner.scale.set(5, 10, .3);
    banner.position.set(fort.x + Math.cos(crownAngle) * -24, fort.y + 9, fort.z + Math.sin(crownAngle) * -24);
    banner.rotation.y = Math.PI / 2 - crownAngle;
    scene.add(banner);
    // ---------- forge chimneys, glass-domed halls in the royal city ----------
    const smokeSources = [];
    for (const [x, z, h] of [[47, 34, 30], [57, 38, 25]]) {
        const y = (x - 40) / 8;
        const stack = new THREE.Mesh(column, materials.copper);
        stack.scale.set(2.4, h, 2.4);
        stack.position.set(x, y + h / 2, z);
        scene.add(stack);
        for (const k of [.3, .7, 1])
            steel.push([x, y + h * k, z, 5.6, .7, 5.6, C.dark, 0]);
        steel.push([x, y + 4, z, 12, 8, 10, 0x3c4a60, 0]);
        for (let w = -1; w <= 1; w++)
            windows.push([x + w * 3, y + 4.5, z - 5.1, 1.2, 2.2, .25, 0, 0]);
        smokeSources.push(new THREE.Vector3(x, y + h + .5, z));
    }
    for (const [x, z] of [[22, -46], [30, 46]]) {
        steel.push([x, 5, z, 22, 10, 14, 0x404e64, 0]);
        steel.push([x, 10.4, z, 23, .8, 15, C.dark, 0]);
        for (let w = -3; w <= 3; w++)
            windows.push([x + w * 2.8, 5, z - Math.sign(z) * 7.1, 1.1, 3.4, .25, 0, 0]);
        const hallDome = new THREE.Mesh(new THREE.SphereGeometry(6.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), glass);
        hallDome.position.set(x, 10.8, z);
        scene.add(hallDome);
        const crestRing = new THREE.Mesh(new THREE.TorusGeometry(6.55, .22, 6, 32), materials.copper);
        crestRing.rotation.x = Math.PI / 2;
        crestRing.position.set(x, 10.9, z);
        scene.add(crestRing);
        glassParts.push([x, 17.8, z, 1.4, 1.4, 1.4, 0, 0]);
    }
    // ---------- cable stays over the three-balance wind bridge ----------
    // Two portal masts just outside the railings (z = ±14); stays fan down to the
    // railing tops so they read from the deck without crossing the walkway.
    for (const mx of [78, 98]) {
        const my = surfaceAt(mx, 0) ?? 4;
        const top = my + 17;
        for (const side of [-1, 1]) {
            const z = side * 14.2;
            steel.push([mx, my - 3 + 10, z, 1.3, 26, 1.3, C.dark, 0]);
            steel.push([mx, top + .4, z, 2.2, .8, 2.2, C.bronze, 0]);
            lamps.push([mx, top + 1.2, z, .6, .8, .6, 0, 0]);
            for (let dx = -18; dx <= 18; dx += 3) {
                if (Math.abs(dx) < 3)
                    continue;
                const ax = mx + dx;
                const ay = surfaceAt(Math.min(103.9, Math.max(68.1, ax)), 0);
                if (ay === null)
                    continue;
                const height = top - 1 - Math.abs(dx) * .35;
                cables.push(spanPart(new THREE.Vector3(mx, height, z), new THREE.Vector3(ax, ay + 1.15, side * 12.2), .12, C.steel));
                // deck-end socket on the railing and a clevis plate at the mast
                steel.push([ax, ay + 1.15, side * 12.25, .42, .34, .42, C.bronze, 0]);
                steel.push([ax, ay + .55, side * 12.25, .2, 1.1, .2, C.dark, 0]);
                steel.push([mx, height, z - side * .75, .5, .5, .3, C.bronze, 0]);
            }
            // collar where the mast passes the deck edge, bolted down
            steel.push([mx, my + .1, z, 2.6, .25, 2.6, C.bronze, 0]);
            for (const d of [-1, 1])
                for (const e of [-1, 1])
                    steel.push([mx + d * 1, my + .3, z + e * 1, .22, .2, .22, C.dark, 0]);
        }
        steel.push([mx, top, 0, 1.2, 1.4, 29.6, C.dark, 0]);
        steel.push([mx, top - 1.6, 0, .5, .5, 28.4, C.bronze, 0]);
        for (const dz of [-6, 0, 6])
            lamps.push([mx, top - 1.4, dz, .5, .7, .5, 0, 0]);
    }
    // ---------- wind-bridge deck dressing ----------
    // Thin plates laid on the sloped deck (scenery, no colliders): a riveted steel
    // grating down the walking lane, darker maintenance bands at the sides, and
    // warm light pools under the railing lanterns.
    const BRIDGE_START = 72.05, BRIDGE_END = 103.95;
    const onDeck = (x, z, lift) => new THREE.Vector3(x, (surfaceAt(x, z) ?? 4) + lift, z);
    const plate = (x0, x1, z, width, lift, thick, c, into) => {
        const part = spanPart(onDeck(x0, z, lift), onDeck(x1, z, lift), 1, c);
        part[3] = width;
        part[4] = thick;
        into.push(part);
    };
    const grating = [];
    for (let x = BRIDGE_START; x < BRIDGE_END - .1; x += 4) {
        const x1 = Math.min(BRIDGE_END, x + 4);
        // kept below the brass direction plates (deck + .042) so they stay visible
        plate(x, x1, 0, 6.2, .01, .02, 0x272d38, grating); // grating bed
        for (const side of [-1, 1]) {
            plate(x, x1, side * 3.25, .3, .05, .08, C.bronze, steel); // lane edge strip
            plate(x, x1, side * 9.6, 4.4, .02, .03, 0x2f3542, grating); // maintenance band
        }
        for (let bx = x + .3; bx < x1; bx += .6) {
            const y = (surfaceAt(bx, 0) ?? 4) + .03;
            grating.push([bx, y, 0, 6, .025, .12, 0x58657a, Math.PI / 2]);
        }
        for (let rx = x + 1; rx < x1; rx += 2) {
            for (const side of [-1, 1]) {
                steel.push([rx, (surfaceAt(rx, side * 3.25) ?? 4) + .12, side * 3.25, .14, .06, .14, 0xc39a5a, 0]);
                steel.push([rx, (surfaceAt(rx, side * 7.4) ?? 4) + .06, side * 7.4, .12, .05, .12, 0x6b7487, 0]);
            }
        }
    }
    scene.add(instanced(grating, box, materials.steel));
    const poolMaterial = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const fromCentre = uv().sub(.5).length().mul(2);
    const falloff = float(1).sub(fromCentre).clamp(0, 1).pow(2.2);
    poolMaterial.colorNode = tslColor(0xff9d45).mul(falloff.mul(.85)).mul(atmosphere.lamp);
    poolMaterial.polygonOffset = true;
    poolMaterial.polygonOffsetFactor = -2;
    const pools = [];
    for (let x = 72; x <= 104; x += 8) {
        for (const side of [-1, 1]) {
            const px = Math.min(BRIDGE_END, Math.max(BRIDGE_START, x));
            const y = (surfaceAt(px, side * 10.6) ?? 4) + .09;
            pools.push([px, y, side * 10.6, 7.5, .01, 5.5, 0, 0]);
            // a warm wash on the railing beside each lantern
            pools.push([px, y + 1.1, side * 11.95, 4.5, 2.2, .02, 0, 0]);
        }
    }
    const poolGeometry = new THREE.BoxGeometry(1, 1, 1);
    // map the plane's uv onto the top face so the falloff reads on the deck
    // a low mist layer under the bridge so the drop to the cloud sea reads from the railing
    const mist = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
    const mistNoise = mx_fractal_noise_float(vec3(positionWorld.x.mul(.05).add(time.mul(.04)), positionWorld.z.mul(.05), time.mul(.03)), 3, 2, .5).mul(.5).add(.5);
    const mistEdge = float(1).sub(uv().sub(.5).length().mul(2)).clamp(0, 1);
    mist.colorNode = mix(cloudShade.mul(tslColor(0x4a5672)), cloudLit.mul(tslColor(0xc8b3a4)), mistNoise);
    mist.opacityNode = mistNoise.smoothstep(.35, .8).mul(mistEdge).mul(.6);
    for (const [y, r] of [[-10, 46], [-22, 70]]) {
        const layer = new THREE.Mesh(new THREE.CircleGeometry(r, 48), mist);
        layer.rotation.x = -Math.PI / 2;
        layer.position.set(88, y, 0);
        layer.renderOrder = 2;
        scene.add(layer);
    }
    // ---------- royal city spawn: plaza inlay, main street, street furniture ----------
    // After the 2026-12-25 playtest ("a flat grey runway"): the gate plaza gets a
    // bronze compass inlay, the street a darker paved lane with bronze kerbs and
    // cross bands, and the building line a row of lamps, benches, crates, notice
    // boards and planters. Furniture stands at |z| >= 13, clear of the route and
    // of the observation record at (32, -9); it is scenery, without colliders.
    const paving = [];
    const flat = (x, z, w, d, lift, c, yaw = 0, into = paving) => {
        into.push([x, (surfaceAt(x, z) ?? 0) + lift, z, w, .02, d, c, yaw]);
    };
    // compass inlay around the transfer gate
    for (let k = 0; k < 24; k++) {
        const a = k * Math.PI / 12;
        flat(8 + Math.cos(a) * 5.2, Math.sin(a) * 5.2, 1.5, .22, .03, C.bronze, -a + Math.PI / 2, steel);
        if (k % 6 === 0)
            flat(8 + Math.cos(a) * 3.2, Math.sin(a) * 3.2, 3.2, .3, .03, C.gold, -a, steel);
    }
    flat(8, 0, 6.6, 6.6, .015, 0x2c3442, Math.PI / 4);
    // main street lane, kerbs and cross bands through the city and the forge
    for (let x = 13; x < 72; x += 4) {
        flat(x + 2, 0, 4.02, 6.4, .012, x < 40 ? 0x2f3644 : 0x33302e);
        for (const side of [-1, 1])
            flat(x + 2, side * 3.3, 4.02, .28, .03, C.bronze, 0, steel);
        if (x % 8 === 5)
            flat(x, 0, .22, 6.4, .02, 0x4f5a6c);
    }
    // forge: soot and scorch patches in front of the furnaces
    for (const [x, z, r] of [[47, 9, 3.4], [53, 11, 2.8], [60, -9, 2.6], [66, 8, 2.2]]) {
        flat(x, z, r * 2, r * 1.6, .016, 0x1d1a19, x * .3);
        flat(x, z, r * 1.1, r * .8, .02, 0x6b3a22, x * .7);
    }
    // observatory: graduation lines fanning out towards the mirror
    for (let k = -6; k <= 6; k++) {
        const a = k * .2;
        for (let r = 6; r < 16; r += 2.5)
            flat(125 - Math.cos(a) * r, Math.sin(a) * r, k % 3 ? .9 : 1.6, .12, .03, C.gold, -a, steel);
    }
    // shaft: hazard bands at the walkway edges
    for (let x = 138; x < 184; x += 2) {
        for (const side of [-1, 1])
            flat(x, side * 19.2, .9, .5, .02, x % 4 ? 0xd9a43a : 0x1e2229, 0, steel);
    }
    scene.add(instanced(paving, box, materials.stone));
    // street furniture along both building lines
    const furniture = [];
    for (let x = 12, k = 0; x < 40; x += 4, k++) {
        for (const side of [-1, 1]) {
            const z = side * (13.4 + (k % 2) * .6);
            const y = surfaceAt(x, z) ?? 0;
            const kind = (k + (side > 0 ? 2 : 0)) % 5;
            if (kind === 0) { // lamp post with a warm lantern and a light pool
                furniture.push([x, y + 1.6, z, .14, 3.2, .14, C.dark, 0]);
                furniture.push([x, y + 3.15, z - side * .35, .12, .12, .8, C.dark, 0]);
                lamps.push([x, y + 2.95, z - side * .7, .36, .48, .36, 0, 0]);
                pools.push([x, y + .06, z - side * 1.8, 6, .01, 4.6, 0, 0]);
            }
            else if (kind === 1) { // bench
                furniture.push([x, y + .45, z, 1.8, .08, .5, C.bronze, 0]);
                furniture.push([x, y + .75, z + side * .22, 1.8, .4, .06, C.bronze, 0]);
                for (const dx of [-.75, .75])
                    furniture.push([x + dx, y + .22, z, .08, .45, .45, C.dark, 0]);
            }
            else if (kind === 2) { // crate stack
                furniture.push([x - .3, y + .4, z, .8, .8, .8, 0x6a4a2e, .2]);
                furniture.push([x + .5, y + .35, z + side * .2, .7, .7, .7, 0x5b3f27, -.3]);
                furniture.push([x, y + 1.05, z, .6, .5, .6, 0x6a4a2e, .5]);
            }
            else if (kind === 3) { // notice board
                for (const dx of [-.7, .7])
                    furniture.push([x + dx, y + 1, z, .1, 2, .1, C.dark, 0]);
                furniture.push([x, y + 1.45, z, 1.6, 1, .08, 0x3f5168, 0]);
                furniture.push([x, y + 1.45, z - side * .05, 1.3, .7, .02, 0xd8c9a8, 0]);
            }
            else { // planter
                furniture.push([x, y + .3, z, 1.4, .6, .9, C.dark, 0]);
                furniture.push([x, y + .75, z, 1.2, .4, .7, 0x3f6b4a, 0]);
            }
        }
    }
    scene.add(instanced(furniture, box, materials.steel));
    // ---------- lanterns on the route's own railings ----------
    for (let x = 12; x < 244; x += 8) {
        const y = x < 40 ? 0 : x < 72 ? (x - 40) / 8 : x < 104 ? 4 + (x - 72) / 8 : x < 136 ? 8 + (x - 104) / 10.7 : x < 184 ? 11 + (x - 136) / 16 : x < 232 ? 14 : 14 + (x - 232) / 8;
        const half = x < 40 ? 28 : x < 72 ? 20 : x < 104 ? 12 : x < 136 ? 28 : x < 184 ? 20 : x < 232 ? 36 : 12;
        for (const side of [-1, 1]) {
            steel.push([x, y + 1.25, side * half, .16, 2.5, .16, C.dark, 0]);
            lamps.push([x, y + 2.8, side * half, .42, .6, .42, 0, 0]);
        }
    }
    // ---------- batches ----------
    scene.add(instanced(pools, poolGeometry, poolMaterial, false));
    const warm = new THREE.MeshBasicNodeMaterial({ color: 0xffbe6b });
    warm.colorNode = tslColor(0xffbe6b).mul(atmosphere.lamp.mul(.6).add(.4));
    const windowGlow = new THREE.MeshBasicNodeMaterial({ color: 0xffb35c });
    windowGlow.colorNode = tslColor(0xffb35c).mul(atmosphere.lamp.mul(.6).add(.4));
    const glassLamp = new THREE.MeshBasicNodeMaterial({ color: 0x9fe4f0 });
    scene.add(instanced(stone, box, materials.stone), instanced(steel, box, materials.steel), instanced(pylons, taper, materials.steel), instanced(cables, box, materials.steel), instanced(lamps, box, warm, false), instanced(windows, box, windowGlow, false), instanced(glassParts, box, glassLamp, false));
    // ---------- cloud sea ----------
    const cloudMaterial = (bright, dark, alpha) => {
        const m = new THREE.MeshBasicNodeMaterial({ transparent: alpha, depthWrite: !alpha });
        const p = vec3(positionWorld.x.mul(.006).add(time.mul(.006)), positionWorld.z.mul(.006), time.mul(.01));
        const n = mx_fractal_noise_float(p, 4, 2, .5).mul(.5).add(.5);
        const lit = n.smoothstep(.3, .78);
        m.colorNode = mix(cloudShade.mul(tslColor(dark)), cloudLit.mul(tslColor(bright)), lit);
        if (alpha)
            m.opacityNode = lit.mul(.75);
        return m;
    };
    const sea = new THREE.Mesh(new THREE.CircleGeometry(1100, 64), cloudMaterial(0xa08a86, 0x18213a, false));
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(CENTER.x, CLOUD_Y, CENTER.z);
    const veil = new THREE.Mesh(new THREE.CircleGeometry(1100, 64), cloudMaterial(0xd2b29a, 0x323c58, true));
    veil.rotation.x = -Math.PI / 2;
    veil.position.set(CENTER.x, CLOUD_Y + 9, CENTER.z);
    scene.add(sea, veil);
    // ---------- milky way ----------
    const starCount = economical ? 2600 : 6000;
    const stars = new Float32Array(starCount * 3);
    const tints = new Float32Array(starCount * 3);
    const band = new THREE.Vector3(.35, .6, -.72).normalize();
    const axisA = new THREE.Vector3().crossVectors(band, up).normalize();
    const axisB = new THREE.Vector3().crossVectors(band, axisA).normalize();
    const tmp = new THREE.Vector3(), tint = new THREE.Color();
    for (let i = 0; i < starCount; i++) {
        const a = random() * Math.PI * 2;
        const spread = (random() + random() + random() - 1.5) * .16;
        tmp.copy(axisA).multiplyScalar(Math.cos(a)).addScaledVector(axisB, Math.sin(a)).addScaledVector(band, spread).normalize();
        if (tmp.y < .05)
            tmp.y = Math.abs(tmp.y) + .05;
        tmp.normalize().multiplyScalar(520);
        stars.set([124 + tmp.x, tmp.y, -60 + tmp.z], i * 3);
        tint.setHSL(.6 + random() * .15, .5, .65 + random() * .3);
        tints.set([tint.r, tint.g, tint.b], i * 3);
    }
    const milky = new THREE.BufferGeometry();
    milky.setAttribute('position', new THREE.BufferAttribute(stars, 3));
    milky.setAttribute('color', new THREE.BufferAttribute(tints, 3));
    const starMaterial = new THREE.PointsMaterial({ vertexColors: true, size: 1, sizeAttenuation: false, transparent: true, opacity: .9, depthWrite: false, fog: false });
    const starPoints = new THREE.Points(milky, starMaterial);
    scene.add(starPoints);
    // a soft glow under the band of stars
    const glowMaterial = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
    const dir = positionLocal.normalize();
    const near = float(1).sub(dir.dot(vec3(band.x, band.y, band.z)).abs().mul(6)).clamp(0, 1);
    const mottled = mx_fractal_noise_float(dir.mul(9), 4, 2, .5).mul(.5).add(.5);
    glowMaterial.colorNode = mix(tslColor(0x2a2f6a), tslColor(0x9aa6e0), mottled).mul(near.mul(mottled).mul(.42)).mul(dir.y.smoothstep(-.02, .2))
        .mul(atmosphere.stars.mul(1.4).add(.08));
    const glow = new THREE.Mesh(new THREE.SphereGeometry(510, 48, 24), glowMaterial);
    glow.position.set(124, 0, -60);
    glow.renderOrder = -4;
    glow.frustumCulled = false;
    scene.add(glow);
    // ---------- smoke ----------
    const smokeMaterial = new THREE.MeshBasicNodeMaterial({ color: 0x8a8790, transparent: true, opacity: .32, depthWrite: false });
    const perStack = economical ? 6 : 10;
    const smoke = new THREE.InstancedMesh(puffGeometry, smokeMaterial, smokeSources.length * perStack);
    smoke.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    smoke.frustumCulled = false;
    scene.add(smoke);
    const puff = new THREE.Object3D();
    function tick(t) {
        // stars fade out by day and under cloud
        starMaterial.opacity = .9 * atmosphere.stars.value + .05;
        starPoints.visible = starMaterial.opacity > .06;
        yoke.rotation.y = -.25 + Math.sin(t * .05) * .06;
        const bob = Math.sin(t * .35) * 3.5;
        weight.position.y = 18 + bob;
        for (const rope of ropes) {
            const top = 44.5, bottom = weight.position.y + 5;
            rope.scale.y = top - bottom;
            rope.position.y = (top + bottom) / 2;
        }
        pulley.rotation.z = bob * .4;
        let k = 0;
        for (const source of smokeSources) {
            for (let i = 0; i < perStack; i++) {
                const life = ((t * .09 + i / perStack) % 1);
                const s = 1.6 + life * 7;
                puff.position.set(source.x + life * 16 + Math.sin(t + i) * .8, source.y + life * 22, source.z - life * 6);
                puff.scale.set(s, s * .8, s);
                puff.updateMatrix();
                smoke.setMatrixAt(k++, puff.matrix);
            }
        }
        smoke.instanceMatrix.needsUpdate = true;
    }
    tick(0);
    return { tick };
}
