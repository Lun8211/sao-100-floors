// AI-assisted original floor implementation for @Angus20030.
// Combat effects written in TSL so they run on both the WebGPU renderer and the
// WebGL2 compatibility backend (no post-processing pass needed):
//  - a copper and white crescent for heavy attacks, sweeping across its arc and
//    eroding away with noise at the end of the swing;
//  - a ground shockwave ring when the boss lands its phase-five charge (歸零);
//  - a one-frame impact flash, done in the DOM so its strength follows the
//    player's 衝擊閃光強度 setting and can be switched off entirely.
// Palette and timing are this floor's own; nothing is copied from a reference clip.
import * as THREE from 'three/webgpu';
import { atan, clamp, color, float, length, mix, mx_noise_float, positionLocal, smoothstep, uniform, vec3 } from 'three/tsl';
const COPPER = 0xd4793a;
const HOT = 0xfff1d6;
const INNER = .95, OUTER = 2.05, ARC = 2.7;
export function createVfx(scene) {
    // ---------- heavy-attack crescent ----------
    const sweep = uniform(0); // 0 → 1 over the active frames of the swing
    const crescentMaterial = new THREE.MeshBasicNodeMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    });
    {
        const p = positionLocal;
        const radial = clamp(length(p.xy).sub(INNER).div(OUTER - INNER), 0, 1);
        const angle = atan(p.y, p.x); // -ARC/2 … ARC/2 across the arc
        const head = sweep.mul(ARC + 1.4).sub(ARC / 2); // leading edge of the cut
        const leading = float(1).sub(smoothstep(head.sub(.22), head, angle));
        const trailing = smoothstep(head.sub(2.3), head.sub(.5), angle);
        // thin at the inner rim, a sharp bright outer edge
        const body = smoothstep(0, .55, radial).mul(float(1).sub(smoothstep(.86, 1, radial)));
        const grain = mx_noise_float(vec3(p.x.mul(2.6), p.y.mul(2.6), sweep.mul(3)), .5, .5);
        const erode = smoothstep(sweep.mul(1.1).sub(.45), sweep.mul(1.1).sub(.3), grain);
        crescentMaterial.colorNode = mix(color(COPPER), color(HOT), smoothstep(.55, .92, radial)).mul(2.4);
        crescentMaterial.opacityNode = body.mul(leading).mul(trailing).mul(erode).mul(.95);
    }
    const crescent = new THREE.Mesh(new THREE.RingGeometry(INNER, OUTER, 40, 3, -ARC / 2, ARC), crescentMaterial);
    crescent.rotation.x = -Math.PI / 2;
    const crescentRoot = new THREE.Group();
    crescentRoot.add(crescent);
    crescentRoot.visible = false;
    crescent.frustumCulled = false;
    scene.add(crescentRoot);
    // ---------- phase-five shockwave ----------
    const wave = uniform(0); // 0 → 1 over the ring's life
    const waveMaterial = new THREE.MeshBasicNodeMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    });
    {
        const p = positionLocal;
        const r = length(p.xy); // .78 … 1 inside the ring mesh
        const band = smoothstep(.78, .93, r).mul(float(1).sub(smoothstep(.95, 1, r)));
        const cracks = smoothstep(-.15, .25, mx_noise_float(vec3(atan(p.y, p.x).mul(5), wave.mul(4), 0)));
        const fade = float(1).sub(wave).pow(1.6);
        waveMaterial.colorNode = mix(color(COPPER), color(HOT), smoothstep(.9, .99, r)).mul(2);
        waveMaterial.opacityNode = band.mul(cracks.mul(.55).add(.45)).mul(fade);
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(.78, 1, 72, 1), waveMaterial);
    ring.rotation.x = -Math.PI / 2;
    ring.visible = false;
    ring.frustumCulled = false;
    scene.add(ring);
    let waveAge = -1;
    const WAVE_LIFE = .7, WAVE_REACH = 16;
    // ---------- one-frame flash ----------
    const flashNode = document.getElementById('impact-flash');
    let flashFrames = 0;
    return {
        /** Show the heavy crescent at the swordsman; progress 0…1, or null to hide. */
        crescent(x, y, z, heading, progress) {
            crescentRoot.visible = progress !== null;
            if (progress === null)
                return;
            crescentRoot.position.set(x, y + 1.05, z);
            crescentRoot.rotation.set(-.55, -heading, 0, 'YXZ'); // rolled about the cut direction: a falling diagonal
            sweep.value = progress;
        },
        shockwave(x, y, z) {
            ring.position.set(x, y + .06, z);
            waveAge = 0;
        },
        /** strength 0…1, already scaled by the player's setting; 0 does nothing. */
        flash(strength) {
            if (!flashNode || strength <= 0)
                return;
            flashNode.style.opacity = strength.toFixed(3);
            flashFrames = 1;
        },
        tick(dt) {
            if (waveAge >= 0) {
                waveAge += dt;
                const t = Math.min(1, waveAge / WAVE_LIFE);
                ring.visible = t < 1;
                ring.scale.setScalar(.6 + (1 - (1 - t) ** 3) * WAVE_REACH);
                wave.value = t;
                if (t >= 1)
                    waveAge = -1;
            }
        },
        /** Called once per rendered frame: the flash lasts exactly one frame. */
        frame() {
            if (!flashNode)
                return;
            if (flashFrames > 0)
                flashFrames--;
            else if (flashNode.style.opacity !== '0')
                flashNode.style.opacity = '0';
        },
    };
}
