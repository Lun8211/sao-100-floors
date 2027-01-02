// AI-assisted original floor implementation for @Angus20030.
// Things that move, so the steel city reads as inhabited rather than a set:
//  - brass airships circling the ring city, propellers turning, gondolas lit;
//  - a cable-car line from the town to the meridian mirror island;
//  - pennants on poles and bunting strung across the main street, all waving in
//    one merged mesh (one draw) with a vertex-shader wind;
//  - great gear wheels turning in the forge and the counterweight shaft;
//  - steam from the shaft grates and the forge, embers above the anvils;
//  - a flock of mechanical gulls over the town;
//  - townsfolk in work clothes walking the street edges.
// All of it is scenery: no colliders, nothing in the centre lane, and the route,
// story spots and combat are untouched.
import * as THREE from 'three/webgpu';
import { attribute, normalView, positionLocal, sin, time } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seedRandom } from './floor.config.js';
import { surfaceAt } from './topology.js';
import { animateRig, createRig, pointRig } from './kitbash-zones.js';
const RING_CENTER = { x: 124, z: -Math.sqrt(230 * 230 - 124 * 124) };
const deck = (x, z) => surfaceAt(x, z) ?? surfaceAt(x, 0) ?? 0;
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const v = new THREE.Vector3();
const s = new THREE.Vector3();
const e = new THREE.Euler();
export function createCityLife(scene, materials, economical) {
    const random = seedRandom(84841);
    const ticks = [];
    // ---------- waving cloth: pennants and bunting in one mesh ----------
    {
        const position = [], colour = [], phase = [], amp = [], dir = [];
        const tint = new THREE.Color();
        const cloth = [0xb8652e, 0x26375f, 0xe9dcc0, 0x8a2f2a];
        const poles = [];
        // a pennant: a long tapering flag from the pole top, streaming along +x local
        function pennant(x, y, z, yaw, length, c) {
            const cx = Math.cos(yaw), cz = -Math.sin(yaw); // streaming direction
            const nx = Math.sin(yaw), nz = Math.cos(yaw); // flag normal
            const p0 = random() * 6.28;
            const strip = 8;
            for (let i = 0; i < strip; i++) {
                const a = i / strip, b = (i + 1) / strip;
                const ha = .55 * (1 - a * .75), hb = .55 * (1 - b * .75);
                const quad = [[a, ha], [a, -ha], [b, -hb], [a, ha], [b, -hb], [b, hb]];
                for (const [u, h] of quad) {
                    position.push(x + cx * u * length, y + h, z + cz * u * length);
                    tint.setHex(c);
                    colour.push(tint.r, tint.g, tint.b);
                    phase.push(p0 + u * 4.2);
                    amp.push(u * .42 * length / 2.4);
                    dir.push(nx, 0, nz);
                }
            }
        }
        // a little hanging triangle of bunting
        function flag(x, y, z, yaw, c) {
            const ax = Math.cos(yaw) * .32, az = -Math.sin(yaw) * .32;
            const nx = Math.sin(yaw), nz = Math.cos(yaw);
            const p0 = random() * 6.28;
            const tri = [[-1, 0, 0, 0], [1, 0, 0, 0], [0, -.62, 1, .22]];
            for (const [k, dy, w] of tri) {
                position.push(x + ax * k, y + dy, z + az * k);
                tint.setHex(c);
                colour.push(tint.r, tint.g, tint.b);
                phase.push(p0);
                amp.push(w * .22);
                dir.push(nx, 0, nz);
            }
        }
        // pennant poles: royal city street, forge yard, observatory and the arena ring
        const polesAt = [];
        for (const x of [14, 22, 30, 38])
            for (const z of [-12.3, 12.3])
                polesAt.push([x, z, 7.5]);
        for (const x of [46, 58])
            for (const z of [-17, 17])
                polesAt.push([x, z, 8]);
        for (const x of [108, 132])
            for (const z of [-22, 22])
                polesAt.push([x, z, 9]);
        for (let k = 0; k < 10; k++) {
            const a = k / 10 * Math.PI * 2;
            polesAt.push([211 + Math.cos(a) * 30, Math.sin(a) * 30, 10]);
        }
        polesAt.forEach(([x, z, h], i) => {
            const y = deck(x, z);
            poles.push([x, y, z, h]);
            // the wind blows from the north-west across the route
            pennant(x, y + h - .7, z, -.35 + Math.sin(i) * .2, 2.4, cloth[i % cloth.length]);
        });
        // bunting across the main street and the forge yard
        for (const x of [18, 26, 34, 50]) {
            const half = x < 40 ? 12.3 : 17;
            const y0 = deck(x, 0) + 6.4;
            for (let k = 0; k <= 22; k++) {
                const t = k / 22;
                const z = -half + t * half * 2;
                const sag = Math.sin(t * Math.PI) * 1.4;
                flag(x, y0 - sag, z, Math.PI / 2, cloth[(k + x) % cloth.length]);
            }
            poles.push([x, deck(x, -half), -half, 6.8], [x, deck(x, half), half, 6.8]);
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
        geometry.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
        geometry.setAttribute('wavePhase', new THREE.Float32BufferAttribute(phase, 1));
        geometry.setAttribute('waveAmp', new THREE.Float32BufferAttribute(amp, 1));
        geometry.setAttribute('waveDir', new THREE.Float32BufferAttribute(dir, 3));
        geometry.computeVertexNormals();
        const material = new THREE.MeshStandardNodeMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .82, metalness: 0 });
        const gust = sin(time.mul(.9)).mul(.35).add(1);
        material.positionNode = positionLocal.add(attribute('waveDir', 'vec3')
            .mul(sin(time.mul(4.6).add(attribute('wavePhase', 'float'))).mul(attribute('waveAmp', 'float')).mul(gust)));
        const mesh = new THREE.Mesh(geometry, material);
        mesh.frustumCulled = false;
        scene.add(mesh);
        // poles and their brass caps
        const poleMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(.07, .09, 1, 6), materials.steel, poles.length);
        const capMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.16, 8, 6), materials.copper, poles.length);
        poles.forEach(([x, y, z, h], i) => {
            poleMesh.setMatrixAt(i, m4.compose(v.set(x, y + h / 2, z), q.identity(), s.set(1, h, 1)));
            capMesh.setMatrixAt(i, m4.compose(v.set(x, y + h + .1, z), q.identity(), s.set(1, 1, 1)));
        });
        scene.add(poleMesh, capMesh);
    }
    // ---------- gear wheels ----------
    {
        const parts = [];
        const rim = new THREE.TorusGeometry(1, .09, 6, 40);
        parts.push(rim);
        for (let k = 0; k < 24; k++) {
            const tooth = new THREE.BoxGeometry(.16, .2, .14);
            const a = k / 24 * Math.PI * 2;
            tooth.rotateZ(a);
            tooth.translate(Math.cos(a) * 1.12, Math.sin(a) * 1.12, 0);
            parts.push(tooth);
        }
        for (let k = 0; k < 6; k++) {
            const spoke = new THREE.BoxGeometry(1.9, .08, .08);
            spoke.rotateZ(k / 6 * Math.PI);
            parts.push(spoke);
        }
        parts.push(new THREE.CylinderGeometry(.18, .18, .3, 12).rotateX(Math.PI / 2));
        const gear = mergeGeometries(parts.map(g => g.toNonIndexed()));
        const placements = [
            // x, z, height of centre above deck, radius, yaw, speed
            [60, -23, 5, 4.2, 0, .25], [66.5, -23, 9, 2.2, 0, -.48],
            [146, -23.5, 6, 6, 0, .14], [158, -23.5, 12.5, 3, 0, -.28], [172, 23.5, 7, 5, 0, -.18],
            [182, 23.5, 3.6, 2.4, 0, .37],
        ];
        const wheels = placements.map(([x, z, h, r, yaw, speed]) => {
            const mesh = new THREE.Mesh(gear, (r > 4 ? materials.copper : materials.steel));
            mesh.position.set(x, deck(x, z) + h, z);
            mesh.rotation.set(0, yaw, 0);
            mesh.scale.setScalar(r);
            scene.add(mesh);
            return { mesh, speed };
        });
        ticks.push(t => { for (const w of wheels)
            w.mesh.rotation.z = t * w.speed; });
    }
    // ---------- airships ----------
    {
        const ships = economical ? 3 : 5;
        const hull = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 12), materials.copper, ships);
        const band = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 20, 1, true), materials.steel, ships * 3);
        const gondola = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), materials.armor, ships * 4);
        const lights = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), materials.ember, ships);
        const blades = new THREE.InstancedMesh(new THREE.BoxGeometry(.25, 3.2, .08), materials.steel, ships * 2);
        for (const mesh of [hull, band, gondola, lights, blades]) {
            mesh.frustumCulled = false;
            scene.add(mesh);
        }
        const routes = Array.from({ length: ships }, (_, i) => ({
            radius: 150 + i * 22 + random() * 10, height: 20 + random() * 16, speed: (.012 + random() * .01) * (i % 2 ? -1 : 1),
            phase: random() * Math.PI * 2, size: 1 + random() * .5,
        }));
        const ship = new THREE.Matrix4();
        const local = new THREE.Matrix4();
        const out = new THREE.Matrix4();
        const place = (mesh, i, x, y, z, sx, sy, sz, rx = 0, rz = 0) => {
            local.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, 0, rz)), s.set(sx, sy, sz));
            mesh.setMatrixAt(i, out.multiplyMatrices(ship, local));
        };
        ticks.push(t => {
            routes.forEach((r, i) => {
                const a = r.phase + t * r.speed;
                const x = RING_CENTER.x + Math.cos(a) * r.radius, z = RING_CENTER.z + Math.sin(a) * r.radius;
                const heading = Math.atan2(Math.cos(a) * Math.sign(r.speed), -Math.sin(a) * Math.sign(r.speed));
                ship.compose(v.set(x, r.height + Math.sin(t * .4 + i) * 1.5, z), q.setFromEuler(e.set(0, heading, Math.sin(t * .3 + i) * .04)), s.setScalar(r.size * 2.2));
                place(hull, i, 0, 0, 0, 2.2, 2.2, 6.5);
                for (let k = 0; k < 3; k++)
                    place(band, i * 3 + k, 0, 0, (k - 1) * 2.4, 2.25 - Math.abs(k - 1) * .45, .25, 2.25 - Math.abs(k - 1) * .45, Math.PI / 2);
                place(gondola, i * 4, 0, -2.6, .4, 1.3, .8, 3.2);
                place(gondola, i * 4 + 1, 0, 1.9, -5.6, .12, 1.6, 1.4); // tail fin
                place(gondola, i * 4 + 2, 0, -1.9, -5.6, .12, 1.4, 1.2);
                place(gondola, i * 4 + 3, 0, 0, -5.7, 3.4, .12, 1.3);
                place(lights, i, 0, -2.6, .4, 1.36, .22, 2.9);
                for (let k = 0; k < 2; k++)
                    place(blades, i * 2 + k, 0, -2.6, -1.7, 1, 1, 1, 0, t * 9 + k * Math.PI / 2);
            });
            for (const mesh of [hull, band, gondola, lights, blades])
                mesh.instanceMatrix.needsUpdate = true;
        });
    }
    // ---------- cable cars to the mirror island ----------
    {
        const from = new THREE.Vector3(30, 26, -44), to = new THREE.Vector3(RING_CENTER.x - 6, 30, RING_CENTER.z + 40);
        const side = new THREE.Vector3(2.2, 0, 0);
        const cableGeo = new THREE.CylinderGeometry(.05, .05, 1, 4);
        for (const offset of [-1, 1]) {
            const a = from.clone().addScaledVector(side, offset), b = to.clone().addScaledVector(side, offset);
            const cable = new THREE.Mesh(cableGeo, materials.steel);
            cable.position.copy(a).add(b).multiplyScalar(.5);
            cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.subVectors(b, a).normalize());
            cable.scale.y = a.distanceTo(b);
            scene.add(cable);
        }
        for (const end of [from, to]) {
            const tower = new THREE.Mesh(new THREE.BoxGeometry(6, 3, 3), materials.steel);
            tower.position.copy(end).add(v.set(0, 1.8, 0));
            scene.add(tower);
        }
        const cars = 6;
        const body = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 1.3, 2.2), materials.copper, cars);
        const glow = new THREE.InstancedMesh(new THREE.BoxGeometry(1.66, .4, 1.8), materials.ember, cars);
        for (const mesh of [body, glow]) {
            mesh.frustumCulled = false;
            scene.add(mesh);
        }
        const dir = v.clone().subVectors(to, from);
        const yaw = Math.atan2(dir.x, dir.z);
        ticks.push(t => {
            for (let i = 0; i < cars; i++) {
                const lane = i % 2 ? 1 : -1;
                let u = (t * .018 + i / cars) % 1;
                if (lane > 0)
                    u = 1 - u;
                const p = from.clone().lerp(to, u).addScaledVector(side, lane);
                p.y -= 1.4 + Math.sin(u * Math.PI) * 2.2; // hanging under a sagging cable
                q.setFromEuler(e.set(0, yaw, Math.sin(t * 1.3 + i) * .03));
                body.setMatrixAt(i, m4.compose(p, q, s.set(1, 1, 1)));
                glow.setMatrixAt(i, m4.compose(p.add(v.set(0, .05, 0)), q, s.set(1, 1, 1)));
            }
            body.instanceMatrix.needsUpdate = glow.instanceMatrix.needsUpdate = true;
        });
    }
    // ---------- steam and embers ----------
    {
        const vents = [];
        for (let x = 140; x <= 180; x += 10)
            vents.push([x, x % 20 ? 16.5 : -16.5, deck(x, 0)]);
        vents.push([48, -14, deck(48, -14)], [61, 15, deck(61, 15)]);
        const perVent = economical ? 5 : 8;
        const count = vents.length * perVent;
        const steamMaterial = new THREE.MeshBasicNodeMaterial({ color: 0xdfe5ea, transparent: true, depthWrite: false });
        steamMaterial.opacityNode = normalView.z.abs().pow(1.2).mul(.38);
        const steam = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), steamMaterial, count);
        steam.frustumCulled = false;
        scene.add(steam);
        const embers = new THREE.InstancedMesh(new THREE.BoxGeometry(.05, .05, .05), new THREE.MeshBasicNodeMaterial({ color: 0xffb466, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), 70);
        embers.frustumCulled = false;
        scene.add(embers);
        const seeds = Array.from({ length: 70 }, () => [random(), random(), random()]);
        ticks.push((t, _dt, px) => {
            const near = (x) => Math.abs(x - px) < 70;
            let i = 0;
            for (const [x, z, y] of vents) {
                for (let k = 0; k < perVent; k++, i++) {
                    const life = (t * .22 + k / perVent + x * .013) % 1;
                    const scale = near(x) ? .4 + life * 2.1 : 0;
                    v.set(x + Math.sin(life * 5 + k) * .5 + life * 2.4, y + .3 + life * 7, z + Math.cos(life * 4 + k) * .4);
                    steam.setMatrixAt(i, m4.compose(v, q.identity(), s.setScalar(scale * (1 - life * .35))));
                }
            }
            steam.instanceMatrix.needsUpdate = true;
            seeds.forEach(([a, b, c], k) => {
                const life = (t * (.3 + a * .25) + b) % 1;
                const x = 50 + a * 8 + Math.sin(t * 2 + k) * .4, z = 8.5 + c * 3;
                v.set(x, deck(x, z) + .8 + life * 4.5, z + Math.cos(t * 1.7 + k) * .3);
                embers.setMatrixAt(k, m4.compose(v, q.identity(), s.setScalar(near(x) ? (1 - life) * 1.4 : 0)));
            });
            embers.instanceMatrix.needsUpdate = true;
        });
    }
    // ---------- mechanical gulls ----------
    {
        const birds = economical ? 10 : 18;
        const wings = new THREE.InstancedMesh(new THREE.BoxGeometry(.9, .04, .32), materials.armor, birds * 2);
        const bodies = new THREE.InstancedMesh(new THREE.BoxGeometry(.18, .16, .62), materials.copper, birds);
        for (const mesh of [wings, bodies]) {
            mesh.frustumCulled = false;
            scene.add(mesh);
        }
        const flock = Array.from({ length: birds }, () => ({ r: 16 + random() * 20, h: 20 + random() * 12, sp: .18 + random() * .12, ph: random() * 6.28, cx: 40 + random() * 60, cz: -30 - random() * 25 }));
        const bird = new THREE.Matrix4(), local = new THREE.Matrix4();
        ticks.push(t => {
            flock.forEach((b, i) => {
                const a = b.ph + t * b.sp;
                bird.compose(v.set(b.cx + Math.cos(a) * b.r, b.h + Math.sin(t * .7 + i) * 2, b.cz + Math.sin(a) * b.r), q.setFromEuler(e.set(0, -a, .3)), s.setScalar(1));
                bodies.setMatrixAt(i, bird);
                const flap = Math.sin(t * 9 + i * 1.3) * .6;
                for (const side of [-1, 1]) {
                    local.compose(v.set(side * .45, 0, 0), q.setFromEuler(e.set(0, 0, side * flap)), s.setScalar(1));
                    wings.setMatrixAt(i * 2 + (side > 0 ? 1 : 0), m4.multiplyMatrices(bird, local));
                }
            });
            wings.instanceMatrix.needsUpdate = bodies.instanceMatrix.needsUpdate = true;
        });
    }
    // ---------- townsfolk walking the street edges ----------
    {
        const lanes = [
            [14, 38, 9.4], [16, 37, -9.8], [13, 30, 6.2], [24, 39, -6.4], [44, 67, -13], [47, 66, 14.5],
        ];
        const walkers = lanes.map(([a, b, z], i) => {
            const rig = createRig(scene, materials, 'worker');
            return { rig, a, b, z, speed: 1.1 + (i % 3) * .2, offset: i * 3.7, pause: 1.6 + (i % 2) };
        });
        ticks.push((t, _dt, px) => {
            for (const w of walkers) {
                const length = w.b - w.a;
                const lap = length / w.speed;
                const cycle = 2 * (lap + w.pause);
                const u = (t + w.offset) % cycle;
                let x, heading, pace = 1;
                if (u < lap) {
                    x = w.a + u * w.speed;
                    heading = 0;
                }
                else if (u < lap + w.pause) {
                    x = w.b;
                    heading = Math.PI / 2;
                    pace = 0;
                }
                else if (u < 2 * lap + w.pause) {
                    x = w.b - (u - lap - w.pause) * w.speed;
                    heading = Math.PI;
                }
                else {
                    x = w.a;
                    heading = -Math.PI / 2;
                    pace = 0;
                }
                w.rig.root.visible = Math.abs(x - px) < 55;
                if (!w.rig.root.visible)
                    continue;
                w.rig.root.position.set(x, deck(x, w.z), w.z);
                pointRig(w.rig, heading);
                animateRig(w.rig, t + w.offset, pace * .45, 0);
            }
        });
    }
    return {
        tick(t, dt, playerX) { for (const f of ticks)
            f(t, dt, playerX); },
    };
}
