// AI-assisted original floor implementation for @Angus20030.
import * as THREE from 'three/webgpu';
import { bumpMap, color as tslColor, diffuseColor, float, fog, materialColor, mix, mrt, normalView, normalWorld, normalWorldGeometry, output, pass, positionLocal, positionWorld, rangeFogFactor, screenUV, smoothstep, texture, vec3, vec4, velocity, } from 'three/tsl';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { ssr } from 'three/addons/tsl/display/SSRNode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { PALETTE, seedRandom } from './floor.config.js';
import { atmosphere } from './sky-weather.js';
export function createMaterials() {
    const random = seedRandom(8407);
    const data = new Uint8Array(128 * 128);
    for (let j = 0; j < 128; j++) {
        for (let i = 0; i < 128; i++) {
            data[j * 128 + i] = 110 + 23 * Math.sin(i * Math.PI / 8) +
                18 * Math.sin((i + j) * Math.PI / 4) + random() * 46;
        }
    }
    const noise = new THREE.DataTexture(data, 128, 128, THREE.RedFormat);
    noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
    noise.minFilter = THREE.LinearMipmapLinearFilter;
    noise.magFilter = THREE.LinearFilter;
    noise.generateMipmaps = true;
    noise.colorSpace = THREE.NoColorSpace;
    noise.needsUpdate = true;
    const p = positionWorld.mul(.39);
    const weights = normalWorldGeometry.abs().pow(4);
    const height = texture(noise, p.yz).r.mul(weights.x)
        .add(texture(noise, p.xz).r.mul(weights.y))
        .add(texture(noise, p.xy).r.mul(weights.z))
        .div(weights.x.add(weights.y).add(weights.z).max(.001));
    // Real surface detail from two CC0 Poly Haven sets (textures/CREDITS_CC0.json):
    // riveted metal plate on steel, armour and bronze, cobbles on the stone decks.
    // They are projected in world space (triplanar), so the stretched kitbash boxes
    // keep a constant texel size. Only their brightness is used, normalised to the
    // set's average, so the palette and instance colours stay as they were.
    const loader = new THREE.TextureLoader();
    const load = (name) => {
        const map = loader.load(new URL(`../textures/${name}.webp`, import.meta.url).href);
        map.wrapS = map.wrapT = THREE.RepeatWrapping;
        map.colorSpace = THREE.NoColorSpace;
        map.anisotropy = 4;
        return map;
    };
    const triplanar = (map, scale) => {
        const q = positionWorld.mul(scale);
        return texture(map, q.zy).mul(weights.x)
            .add(texture(map, q.xz).mul(weights.y))
            .add(texture(map, q.xy).mul(weights.z))
            .div(weights.x.add(weights.y).add(weights.z).max(.001));
    };
    const plate = { diff: load('dark_iron_diff'), rough: load('dark_iron_rough'), mean: .2, scale: .42 };
    const cobble = { diff: load('cobble_diff'), rough: load('cobble_rough'), mean: .415, scale: .55 };
    // Weather on every surface (sky-weather.ts): rain darkens and polishes the
    // upward faces, snow settles on them in noisy drifts.
    const upward = normalWorld.y.smoothstep(.35, .85);
    const drift = atmosphere.snow.mul(normalWorld.y.smoothstep(.55, .9)).mul(height.smoothstep(.25, .6)).clamp(0, 1);
    const puddle = atmosphere.wet.mul(upward);
    // Applied after three multiplies in the per-instance colour, so snow stays white
    // on the tinted kitbash batches instead of taking the slab colour.
    class WeatherMaterial extends THREE.MeshStandardNodeMaterial {
        setupDiffuseColor(builder) {
            super.setupDiffuseColor(builder);
            diffuseColor.rgb.assign(mix(diffuseColor.rgb.mul(float(1).sub(puddle.mul(.28))), tslColor(0xe9eef4), drift));
        }
    }
    function weathered(mat, metalness) {
        const rough = mat.roughnessNode;
        mat.roughnessNode = mix(rough.mul(float(1).sub(puddle.mul(.62))), float(.88), drift);
        mat.metalnessNode = mix(float(metalness), float(0), drift);
        return mat;
    }
    function surface(color, metalness, dry, detail, strength = .55) {
        const mat = new WeatherMaterial({ color, metalness, roughness: dry });
        if (!detail) {
            mat.colorNode = materialColor.mul(mix(.78, 1.16, height));
            mat.roughnessNode = mix(dry, dry * .54, height.smoothstep(.45, .8));
            mat.normalNode = bumpMap(height, float(.038));
            return weathered(mat, metalness);
        }
        const tex = triplanar(detail.diff, detail.scale);
        const lum = tex.r.mul(.3).add(tex.g.mul(.59)).add(tex.b.mul(.11));
        const shade = mix(float(1), lum.div(detail.mean).clamp(.35, 1.7), strength);
        mat.colorNode = materialColor.mul(mix(.86, 1.1, height)).mul(shade);
        const rough = triplanar(detail.rough, detail.scale).r;
        mat.roughnessNode = mix(float(dry), rough.mul(dry / .6).clamp(.12, 1), .7);
        mat.normalNode = bumpMap(lum.mul(.6).add(height.mul(.4)), float(.05));
        return weathered(mat, metalness);
    }
    const steel = surface(0xffffff, .58, .64, plate, .5);
    // flagstone is not metal: no sky reflection washing the decks out to one blue
    const stone = surface(0xffffff, .03, .9, cobble, .6);
    const armor = surface(0x5d7188, .67, .46, plate, .35);
    const copper = surface(PALETTE.bronze, .65, .61, plate, .3);
    const cloth = surface(0x30425c, .05, .83);
    const glow = new THREE.MeshStandardNodeMaterial({
        color: PALETTE.cyan, emissive: PALETTE.cyan, emissiveIntensity: 1.8, roughness: .34,
    });
    glow.emissiveNode = tslColor(PALETTE.cyan).mul(atmosphere.lamp.mul(1.8));
    const ember = new THREE.MeshStandardNodeMaterial({
        color: PALETTE.gold, emissive: 0xf7a049, emissiveIntensity: 2.1, roughness: .44,
    });
    ember.emissiveNode = tslColor(0xf7a049).mul(atmosphere.lamp.mul(2.1));
    // Character costumes (cast.ts), after the floor keeper's concept sheet: rusted
    // iron, brass, red cloth, leather and work cloth. Made on first use and shared,
    // so every figure wearing the same stuff is drawn in one batch.
    const costumes = new Map();
    function costume(color, metalness, roughness, riveted = 0) {
        const key = `${color}/${metalness}/${roughness}/${riveted}`;
        let made = costumes.get(key);
        if (!made) {
            made = surface(color, metalness, roughness, riveted ? plate : undefined, riveted);
            costumes.set(key, made);
        }
        return made;
    }
    const lamps = new Map();
    function lamp(color, strength) {
        let made = lamps.get(color);
        if (!made) {
            const m = new THREE.MeshStandardNodeMaterial({ color, emissive: color, roughness: .4 });
            m.emissiveNode = tslColor(color).mul(atmosphere.lamp.mul(strength));
            lamps.set(color, made = m);
        }
        return made;
    }
    return { steel, stone, armor, copper, cloth, glow, ember, noise, costume, lamp };
}
export async function createEnvironment(canvas, camera, economical) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(PALETTE.sky);
    // The haze starts later and ends past the far arc of the ring, which stays
    // readable as a silhouette across the central abyss.
    scene.fogNode = fog(atmosphere.fogColor, rangeFogFactor(atmosphere.fogNear, atmosphere.fogFar));
    const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, forceWebGL: economical });
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.toneMappingExposure = .94;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    await renderer.init();
    // Golden hour (concept-02: the sun setting in the west): a low warm sun with
    // long shadows, a cooler, weaker sky fill, so lit faces glow and shade stays blue.
    const sun = new THREE.DirectionalLight(0xffb06a, 3.7);
    const elevation = THREE.MathUtils.degToRad(14);
    const azimuth = THREE.MathUtils.degToRad(125);
    const direction = new THREE.Vector3(Math.cos(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.sin(azimuth) * Math.cos(elevation));
    sun.position.copy(direction).multiplyScalar(115);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(economical ? 512 : 1024);
    sun.shadow.normalBias = .025;
    sun.shadow.bias = -.0003;
    const csm = new CSMShadowNode(sun, { cascades: 3, maxFar: 180, mode: 'practical' });
    sun.shadow.shadowNode = csm;
    const hemisphere = new THREE.HemisphereLight(0x8aa2cf, 0x6e4a30, .36);
    scene.add(sun, sun.target, hemisphere);
    const sky = new SkyMesh();
    sky.scale.setScalar(470);
    sky.sunPosition.value.copy(direction);
    sky.turbidity.value = 6.8;
    sky.rayleigh.value = 1.65;
    sky.mieCoefficient.value = .012;
    sky.mieDirectionalG.value = .78;
    const lightProbe = new THREE.Scene();
    lightProbe.add(sky);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const hdr = pmrem.fromScene(lightProbe, .045, .1, 580, { size: 128 });
    scene.environment = hdr.texture;
    scene.environmentIntensity = .42;
    const twilight = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
    const directionNode = positionLocal.normalize();
    const high = directionNode.y.smoothstep(-.03, .72);
    const haze = directionNode.y.abs().negate().add(1).pow(12).mul(.50);
    twilight.colorNode = mix(mix(atmosphere.skyLow, atmosphere.skyTop, high), atmosphere.skyHaze, haze);
    const skyShell = new THREE.Mesh(new THREE.SphereGeometry(430, 32, 16), twilight);
    skyShell.position.x = 107;
    skyShell.frustumCulled = false;
    skyShell.renderOrder = -5;
    scene.add(skyShell);
    const post = new THREE.RenderPipeline(renderer);
    const scenePass = pass(scene, camera);
    let disposeEffects = () => { };
    // Grade (linear, before tone mapping): a touch more saturation, cool shadows and
    // amber highlights, and a soft vignette. Same node on both backends.
    const grade = (input) => {
        const c = input.rgb;
        const lum = c.dot(vec3(.2126, .7152, .0722));
        const rich = mix(vec3(lum), c, 1.16);
        const shade = float(1).sub(smoothstep(.02, .32, lum)).mul(.55);
        const light = smoothstep(.22, 1.3, lum).mul(.5);
        const toned = rich.mul(mix(vec3(1), vec3(.9, .98, 1.1), shade)).mul(mix(vec3(1), vec3(1.1, 1.0, .86), light));
        const vignette = float(1).sub(smoothstep(.42, .9, screenUV.sub(.5).length().mul(1.25)).mul(.28));
        return vec4(toned.mul(vignette), input.a);
    };
    if (economical) {
        post.outputNode = grade(scenePass);
    }
    else {
        scenePass.setMRT(mrt({ output, normal: normalView, velocity }));
        const color = scenePass.getTextureNode();
        const depth = scenePass.getTextureNode('depth');
        const normals = scenePass.getTextureNode('normal');
        const ambientOcclusion = ao(depth, normals, camera);
        ambientOcclusion.resolutionScale = .5;
        // The RGB attachment is sampled as a texture inside SSRNode.
        const reflection = ssr(color, depth, normals, {
            camera, reflectNonMetals: true, metalnessNode: float(.53), roughnessNode: float(.58),
        });
        reflection.resolutionScale = .5;
        const integrated = vec4(color.rgb.mul(mix(.68, 1, ambientOcclusion.getTextureNode().r))
            .add(reflection.getTextureNode().rgb.mul(.11)), color.a);
        const antiAlias = traa(integrated, depth, scenePass.getTextureNode('velocity'), camera);
        post.outputNode = grade(antiAlias);
        disposeEffects = () => { ambientOcclusion.dispose(); reflection.dispose(); antiAlias.dispose(); };
    }
    let ratio = Math.min(economical ? .75 : 1, devicePixelRatio);
    let measure = 0;
    let frames = 0;
    function resize() {
        renderer.setPixelRatio(ratio);
        renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
        camera.aspect = Math.max(1, canvas.clientWidth) / Math.max(1, canvas.clientHeight);
        camera.updateProjectionMatrix();
    }
    resize();
    function render(frameMs) {
        if (!economical && frameMs > 0 && frameMs < 2000) {
            measure += Math.min(frameMs, 110);
            frames++;
            if (frames >= 24) {
                const average = measure / frames;
                const step = average > 36 ? -.15 : average > 21 ? -.075 : average < 12 ? .035 : 0;
                const next = THREE.MathUtils.clamp(ratio + step, .52, Math.min(devicePixelRatio, 1.35));
                if (Math.abs(next - ratio) > .01) {
                    ratio = next;
                    resize();
                }
                measure = 0;
                frames = 0;
            }
        }
        post.render();
    }
    return {
        scene, renderer, resize, render, sun, hemisphere,
        dispose() {
            disposeEffects();
            scenePass.dispose();
            post.dispose();
            csm.dispose();
            hdr.dispose();
            pmrem.dispose();
            sky.geometry.dispose();
            sky.material.dispose();
            renderer.dispose();
        },
    };
}
