// The swords and scabbards. Origin of a sword is the centre of its grip, the blade runs along +Y.
import * as T from 'three';
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';
import { outlineOnly } from './hero-shade.js';
import { later, must } from './files.js';

export const guardAt = .072; // where the blade leaves the hilt, and the mouth of a scabbard

// Vertex alpha holds metalness. The scene has no environment map, so metal mirrors the light of sky and ground.
function steel(source, tint, guard = guardAt) {
  const material = source.clone();
  const uniforms = {glowColor:{value:new T.Color(tint)},glow:{value:0},shown:{value:9}};
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader = 'varying float along;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nalong = position.y;');
    shader.fragmentShader = 'varying float along;\nuniform vec3 glowColor;\nuniform float glow, shown;\n'+shader.fragmentShader
      .replace('#include <color_fragment>','if (along > shown) discard;\n#include <color_fragment>\ndiffuseColor.a = 1.;')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor = vColor.a;\nroughnessFactor = mix(.72,.3,vColor.a);')
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        #if NUM_HEMI_LIGHTS > 0
          vec3 mirrored = getHemisphereLightIrradiance(hemisphereLights[0],reflect(-normalize(vViewPosition),normal));
          float rim = pow(1.-saturate(dot(normal,normalize(vViewPosition))),4.);
          reflectedLight.indirectSpecular += vColor.a*mirrored*mix(diffuseColor.rgb,vec3(1.),rim)*.42;
        #endif
        totalEmissiveRadiance += glowColor*glow*smoothstep(${guard},${guard+.12},along);`);
  };
  material.customProgramCacheKey = () => 'floor-024-steel-'+guard;
  return {material,uniforms};
}

// The forged blades of the smithy (weapon_<code>.glb): the sword and scabbard geometry replaces the hero's own while the piece is worn.
const forged = new Map();
function forge(code) {
  if (!forged.has(code)) {
    forged.set(code,getSmartGltfLoader().loadAsync(`./weapon_${code}.glb`).then(({scene}) => {
      const pick = name => scene.getObjectByName(name+'_'+code.toUpperCase())?.geometry;
      return {sword:pick('Sword'),scabbard:pick('Scabbard')};
    }).catch(() => { later(() => forged.delete(code)); return null; }));
  }
  return forged.get(code);
}

export async function loadWeapons(heroes) {
  const kits = {}, files = new Set(Object.values(heroes).map(h => h.arms?.file ?? './arms.glb'));
  await Promise.all([...files].map(async file => { kits[file] = (await must(file)).scene; }));
  return Object.fromEntries(Object.entries(heroes).map(([id,{letter,glow,second,arms = {}}]) => {
    const kit = kits[arms.file ?? './arms.glb'];
    const {material,uniforms} = steel(kit.getObjectByName('Sword_'+letter).material,glow,arms.guard);
    const part = (name, skin = material, of = letter) => {
      const mesh = new T.Mesh(kit.getObjectByName(name+of).geometry,skin);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.outline = outlineOnly(mesh);
      mesh.userData.outline();
      return mesh;
    };
    let twin, reveal = () => {};
    if (second) {
      const own = steel(kit.getObjectByName('Sword_'+letter).material,second);
      twin = part('Sword_',own.material,kit.getObjectByName('Sword_'+letter+'2') ? letter+'2' : letter);
      // It grows out of the hilt in light, from 0 to 1, and goes the same way.
      reveal = (k, light, color) => {
        twin.visible = k > 0;
        own.uniforms.shown.value = k < 1 ? k*1.25-.18 : 9;
        own.uniforms.glow.value = Math.max(light,3*(1-k));
        own.uniforms.glowColor.value.set(color ?? second);
      };
      reveal(0,0);
    }
    const sword = part('Sword_'), scabbard = part('Scabbard_'), plain = {sword:sword.geometry,scabbard:scabbard.geometry};
    let shown = null;
    return [id,{twin,reveal,sheathed:arms.sheathed ?? guardAt,sword,scabbard,
      // Shows the forged piece with this code, or the hero's own blade for null.
      async wield(code) {
        if (code === shown) return;
        shown = code;
        const made = code ? await forge(code) : plain;
        if (shown !== code || !made?.sword) return;
        sword.geometry = made.sword;
        scabbard.geometry = made.scabbard ?? plain.scabbard;
        for (const piece of [sword,scabbard]) piece.userData.outline();
      },
      held: () => shown,
      glow(v, color) { uniforms.glow.value = v; uniforms.glowColor.value.set(color ?? glow); },
      // A scabbard shorter than its blade shows the hilt only.
      hide(on) { uniforms.shown.value = on ? guardAt : 9; }
    }];
  }));
}
