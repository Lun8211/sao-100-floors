// AI-assisted original floor implementation for @Angus20030.
// The Steel Crown Hall (鋼冠殿), dressed to its spec in floors/floor-084/map.yaml
// and boss.md:
//  - four load pillars on the diagonals (45°/135°/225°/315°) rising into a
//    cluster of spires, banded with cold light;
//  - the cold gear ring (冷色齒環), the floor's end landmark: a great toothed ring
//    hanging over the arena on chains, turning against a smaller inner ring;
//  - a compass inlay on the floor (the Emperor's chest compass, "歸零"), with the
//    fixed 14 m inner ring, and gear-tooth rally floors on the north and south;
//  - two maintenance platforms gliding along the outer ring;
//  - red star banners over the main (west) gate and on the pillars.
// Scenery only: no colliders, the floor inlay is flush and sits under the boss
// warning decals, and nothing stands inside the boss's movement range
// (x 186–225, |z| < 22) that was not there before.
import * as THREE from 'three/webgpu';
import { float, positionLocal, sin, time, uv, vec3 } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE } from './floor.config.js';
import { surfaceAt } from './topology.js';
const CX = 211, CZ = 0;
const FLOOR = () => surfaceAt(CX, CZ) ?? 14;
const box = new THREE.BoxGeometry(1, 1, 1);
function instanced(parts, geometry, material, shadows = false) {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, parts.length));
    const o = new THREE.Object3D();
    const tint = new THREE.Color();
    parts.forEach(([x, y, z, sx, sy, sz, c, yaw, pitch = 0], i) => {
        o.position.set(x, y, z);
        o.rotation.set(pitch, yaw, 0, 'YXZ');
        o.scale.set(sx, sy, sz);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
        mesh.setColorAt(i, tint.setHex(c));
    });
    mesh.count = parts.length;
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    mesh.computeBoundingSphere();
    return mesh;
}
function starBannerTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 320;
    const g = canvas.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 320);
    grad.addColorStop(0, '#7d1d1f');
    grad.addColorStop(1, '#5a1216');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 320);
    g.fillStyle = '#d9a54f';
    g.fillRect(0, 0, 128, 10);
    g.fillRect(0, 300, 128, 6);
    g.fillRect(8, 0, 4, 310);
    g.fillRect(116, 0, 4, 310);
    // an eight-point star over a ring: the citadel's star mark
    g.translate(64, 120);
    g.strokeStyle = '#e8be72';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(0, 0, 38, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    for (let i = 0; i < 16; i++) {
        const r = i % 2 ? 14 : 46, a = i * Math.PI / 8 - Math.PI / 2;
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
    g.setTransform(1, 0, 0, 1, 0, 0);
    // swallowtail cut at the bottom
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.moveTo(30, 320);
    g.lineTo(64, 268);
    g.lineTo(98, 320);
    g.fill();
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
}
export function createCrownHall(scene, materials) {
    const y0 = FLOOR();
    const C = PALETTE;
    const spin = [];
    // ---------- floor: compass inlay, 14 m inner ring, rally tooth floors ----------
    const inlay = [];
    const glowLines = [];
    const flat = (x, z, w, d, c, yaw, into = inlay, lift = .022) => into.push([x, y0 + lift, z, w, .02, d, c, yaw]);
    for (const [r, n, c] of [[6, 36, C.bronze], [14, 72, C.gold], [21, 96, C.bronze]]) {
        for (let k = 0; k < n; k++) {
            const a = (k + .5) / n * Math.PI * 2;
            const seg = 2 * Math.PI * r / n + .04;
            flat(CX + Math.cos(a) * r, CZ + Math.sin(a) * r, .22, seg, c, -a);
        }
    }
    // twelve compass spokes and hour ticks; the north spoke glows
    for (let k = 0; k < 12; k++) {
        const a = k / 12 * Math.PI * 2;
        const mid = 10;
        const yaw = -a + Math.PI / 2;
        flat(CX + Math.cos(a) * mid, CZ + Math.sin(a) * mid, k % 3 ? .12 : .26, 8, k % 3 ? C.bronze : C.gold, yaw);
        flat(CX + Math.cos(a) * 17.5, CZ + Math.sin(a) * 17.5, k % 3 ? .9 : 1.6, .3, C.gold, -a);
    }
    flat(CX, CZ - 10, .14, 8, 0, 0, glowLines, .03);
    // a compass rose at the centre
    for (let k = 0; k < 8; k++) {
        const a = k / 8 * Math.PI * 2;
        const len = k % 2 ? 2.2 : 3.8;
        flat(CX + Math.cos(a) * len / 2, CZ + Math.sin(a) * len / 2, len, k % 2 ? .3 : .5, k % 2 ? C.bronze : C.gold, -a);
    }
    // gear-tooth rally floors, north and south (boss.md: 方向可辨的齒紋)
    for (const side of [-1, 1]) {
        for (let k = -4; k <= 4; k++) {
            const x = CX + k * 1.25, z = side * 23.6;
            flat(x, z, .7, 1.6, k % 2 ? 0x5c6b7d : 0x8199ad, 0, inlay, .024);
            flat(x, z + side * .95, .7, .22, 0, 0, glowLines, .03);
        }
        flat(CX, side * 22.6, 11.6, .14, C.gold, 0);
    }
    scene.add(instanced(inlay, box, materials.steel));
    scene.add(instanced(glowLines, box, materials.glow));
    // ---------- four load pillars and the spire cluster ----------
    const pillar = [], bands = [], spires = [];
    const pillarSpots = [];
    for (const deg of [45, 135, 225, 315]) {
        const a = deg * Math.PI / 180;
        const x = 207 + Math.cos(a) * 20.5, z = Math.sin(a) * 27; // on the buttress ellipse
        pillarSpots.push([x, z]);
        pillar.push([x, y0 + 15, z, 3.6, 30, 3.6, 0x3a465a, Math.PI / 4]);
        for (const h of [6, 14, 22, 29.5]) {
            pillar.push([x, y0 + h, z, 4.3, .7, 4.3, C.bronze, Math.PI / 4]);
            bands.push([x, y0 + h + .6, z, 3.75, .18, 3.75, 0, Math.PI / 4]);
        }
        spires.push([x, y0 + 38, z, 2.6, 16, 2.6, 0x2c3648, 0]);
        // three lesser spires around each pillar top
        for (let k = 0; k < 3; k++) {
            const b = a + (k - 1) * .9;
            spires.push([x + Math.cos(b) * 2.4, y0 + 34, z + Math.sin(b) * 2.4, 1.1, 9, 1.1, 0x34405a, 0]);
        }
    }
    scene.add(instanced(pillar, box, materials.steel, true));
    scene.add(instanced(bands, box, materials.glow));
    const cone = new THREE.ConeGeometry(.5, 1, 8);
    scene.add(instanced(spires, cone, materials.armor, true));
    // copper finials with cold lamps
    const finials = pillarSpots.map(([x, z]) => [x, y0 + 46.6, z, .5, .5, .5, 0, 0]);
    scene.add(instanced(finials, new THREE.SphereGeometry(1, 10, 8), materials.glow));
    // ---------- the cold gear ring ----------
    const toothed = (radius, teeth, tube) => {
        const parts = [new THREE.TorusGeometry(radius, tube, 8, 96).toNonIndexed()];
        for (let k = 0; k < teeth; k++) {
            const a = k / teeth * Math.PI * 2;
            const t = new THREE.BoxGeometry(tube * 2.2, tube * 2.6, tube * 1.6).toNonIndexed();
            t.rotateZ(a);
            t.translate(Math.cos(a) * (radius + tube * 1.6), Math.sin(a) * (radius + tube * 1.6), 0);
            parts.push(t);
        }
        return mergeGeometries(parts);
    };
    const ringY = y0 + 20;
    const outer = new THREE.Group();
    outer.position.set(CX, ringY, CZ);
    outer.rotation.x = Math.PI / 2;
    const outerGear = new THREE.Mesh(toothed(23, 72, .55), materials.armor);
    const outerGlow = new THREE.Mesh(new THREE.TorusGeometry(21.6, .12, 6, 96), materials.glow);
    outer.add(outerGear, outerGlow);
    for (let k = 0; k < 8; k++) {
        const spoke = new THREE.Mesh(box, materials.steel);
        spoke.scale.set(.35, 7.6, .35);
        const a = k / 8 * Math.PI * 2;
        spoke.position.set(Math.cos(a) * 19, Math.sin(a) * 19, 0);
        spoke.rotation.z = a - Math.PI / 2;
        outer.add(spoke);
    }
    scene.add(outer);
    spin.push({ object: outer, speed: .045 });
    const inner = new THREE.Group();
    inner.position.set(CX, ringY + 1.4, CZ);
    inner.rotation.x = Math.PI / 2;
    inner.add(new THREE.Mesh(toothed(13, 40, .42), materials.copper));
    const innerGlow = new THREE.Mesh(new THREE.TorusGeometry(12, .09, 6, 72), materials.glow);
    inner.add(innerGlow);
    for (let k = 0; k < 6; k++) {
        const spoke = new THREE.Mesh(box, materials.steel);
        spoke.scale.set(.3, 12.4, .3);
        spoke.rotation.z = k / 6 * Math.PI;
        inner.add(spoke);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 1.4, 16), materials.copper);
    hub.rotation.x = Math.PI / 2;
    inner.add(hub);
    scene.add(inner);
    spin.push({ object: inner, speed: -.08 });
    // chains from the ring to the four pillar tops
    const chains = [];
    const top = new THREE.Vector3(), anchor = new THREE.Vector3(), d = new THREE.Vector3();
    for (const [x, z] of pillarSpots) {
        const a = Math.atan2(z - CZ, x - CX);
        anchor.set(CX + Math.cos(a) * 23, ringY, CZ + Math.sin(a) * 23);
        top.set(x, y0 + 30.5, z);
        for (const off of [-.5, .5]) {
            d.subVectors(top, anchor);
            const length = d.length();
            chains.push([(top.x + anchor.x) / 2 + off * Math.sin(a), (top.y + anchor.y) / 2, (top.z + anchor.z) / 2 - off * Math.cos(a),
                .14, .14, length, 0x55606e, Math.atan2(d.x, d.z), -Math.asin(d.y / length)]);
        }
    }
    scene.add(instanced(chains, box, materials.steel));
    // ---------- two maintenance platforms on the outer ring ----------
    const platforms = [-1, 1].map(side => {
        const g = new THREE.Group();
        const slab = new THREE.Mesh(box, materials.steel);
        slab.scale.set(6, .3, 3.2);
        slab.position.y = .15;
        g.add(slab);
        for (const [px, pz] of [[-2.8, -1.4], [2.8, -1.4], [-2.8, 1.4], [2.8, 1.4]]) {
            const post = new THREE.Mesh(box, materials.copper);
            post.scale.set(.12, 1.1, .12);
            post.position.set(px, .85, pz);
            g.add(post);
        }
        const rail = new THREE.Mesh(box, materials.copper);
        rail.scale.set(5.7, .1, .1);
        rail.position.set(0, 1.35, side * 1.4);
        g.add(rail);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(.22, 8, 6), materials.ember);
        lamp.position.set(2.8, 1.55, side * 1.4);
        g.add(lamp);
        scene.add(g);
        return { g, side };
    });
    // ---------- red star banners ----------
    const bannerMap = starBannerTexture();
    const bannerGeometry = new THREE.PlaneGeometry(1, 1, 1, 12);
    bannerGeometry.translate(0, -.5, 0); // hang from the top edge
    const banners = [
        // x, z, top height, width, length, yaw : the main (west) gate, facing the approach
        [185.4, -6.2, 9.2, 2.6, 6.6, -Math.PI / 2], [185.4, 6.2, 9.2, 2.6, 6.6, -Math.PI / 2],
        // the four load pillars, facing the arena centre
        ...pillarSpots.map(([x, z]) => {
            const a = Math.atan2(CZ - z, CX - x);
            return [x + Math.cos(a) * 2.3, z + Math.sin(a) * 2.3, 21, 2.2, 6.5, Math.PI / 2 - a];
        }),
    ];
    banners.forEach(([x, z, h, w, length, yaw], i) => {
        const material = new THREE.MeshStandardNodeMaterial({ map: bannerMap, side: THREE.DoubleSide, roughness: .85, transparent: true, alphaTest: .5 });
        const hang = float(1).sub(uv().y); // 0 at the pole, 1 at the tail
        material.positionNode = positionLocal.add(vec3(0, 0, sin(time.mul(2.4).add(positionLocal.y.mul(2.2)).add(i * 1.7)).mul(hang).mul(.12)));
        const mesh = new THREE.Mesh(bannerGeometry, material);
        mesh.position.set(x, y0 + h, z);
        mesh.rotation.y = yaw;
        mesh.scale.set(w, length, 1);
        mesh.castShadow = true;
        scene.add(mesh);
        // the crossbar it hangs from
        const bar = new THREE.Mesh(box, materials.copper);
        bar.position.set(x, y0 + h + .1, z);
        bar.rotation.y = yaw;
        bar.scale.set(w + .5, .16, .16);
        scene.add(bar);
    });
    return {
        tick(t) {
            for (const s of spin)
                s.object.rotation.z = t * s.speed;
            for (const { g, side } of platforms) {
                // glide back and forth along the north and south arcs, outside the boss range
                const a = side * Math.PI / 2 + Math.sin(t * .12 + (side > 0 ? 0 : 2)) * .55;
                const x = CX + Math.cos(a) * 26, z = CZ + Math.sin(a) * 33;
                g.position.set(x, (surfaceAt(x, z) ?? y0) + .02, z);
                g.rotation.y = -a + Math.PI / 2;
            }
        },
    };
}
