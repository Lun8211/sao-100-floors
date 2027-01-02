// Yuuki, a third hero for trying out: heroes.js takes her in as slot 3. This file holds her numbers and may be read without a browser.
// She fights with her own cuts and skills (moves-yuuki.js), Kirito's guard and her own sword (arms_yuuki.glb).
import { loadHero } from './hero-shade.js';
import { paintExpression } from '../../shared/avatar/expression.js';
import { ready, yuukiMoves, yuukiSkills } from './moves-yuuki.js';
const pair = (key,name) => [[key+'R',name+'R'],[key+'L',name+'L']];

export const rig = {
  names:{hips:'Pelvis',spine:'Spine',chest:'Chest',neck:'Neck',head:'Head',collar:'ClavicleR',upper:'ArmR',lower:'ForearmR',hand:'HandR',
    fingers:'FingersR',tips:'TipsR',thumb:'ThumbR',offUpper:'ArmL',offLower:'ForearmL',offHand:'HandL',offFingers:'FingersL',offTips:'TipsL',offThumb:'ThumbL',
    ...Object.fromEntries([...pair('thigh','Thigh'),...pair('calf','Calf'),...pair('foot','Foot'),...pair('toe','Toe')])},
  palm:[.066,.023],curl:{fingers:1.12,tips:.62,thumb:.45},
  open:.42,
  away:{rest:[.14,-.28,.86],back:[.25,-.26,.98],forward:[-.02,-.31,.82]},
  // At her left hip, outside the skirt.
  sheath:{bone:'hips',mouth:[.05,-.140,.915],tip:[-.56,-.290,.49],out:[0,-1,0]}
};

// The shorts under the skirt, 33244A of the figure's sheet.
export const shorts = [.0331,.0176,.0685];

// The long hair behind, in three strands, and the two locks before her shoulders. See xi-sway.js for the words.
const quiet = {drag:.7,widest:3,turn:3};
export const hair = {
  ...Object.fromEntries(['ManeC','ManeL','ManeR'].map(name => [name,{count:3,hold:.0030,drag:.22,fall:.0030,widest:22,up:52,turn:8,quiet}])),
  ...Object.fromEntries(['LockL','LockR'].map(name => [name,{count:3,hold:.0045,drag:.24,fall:.0026,widest:16,up:44,turn:8,quiet}]))
};

const gait = base => ({...base,
  leg:{hip:[.066,.835],upper:.380,lower:.377,rest:.067},
  sole:{height:.078,heel:-.046,ball:.098,toe:.176,bend:30},
  stand:{feet:{right:[-.015,.070,8],left:[.015,.070,8]},drop:.005,lean:0,arms:[2,12,14]},
  walk:{...base.walk,step:.80,width:.045,toe:3,drop:.044,yaw:11,tilt:3.5,swing:22,bend:13,out:12},
  run:{...base.run,step:1.58,width:.035,toe:1,drop:.070,lean:16},
  combat:{...base.combat,step:.54,drop:.105}
});

// Enters her in the lists that the fight, the weapons and the skill book read.
export function enlist(fighters, gaits) {
  fighters.yuuki = {...fighters.kirito,id:'yuuki',height:1.58,shoulder:[-.004,.106,1.226],waist:.865,upper:.222,lower:.194,draw:fighters.asuna.draw,
    drawnLength:1.035,letter:'Y',ready,moves:yuukiMoves,skills:yuukiSkills,glow:'#b48cff',second:'#e6d6ff',arms:{file:'./arms_yuuki.glb',guard:.115,sheathed:.115}};
  gaits.yuuki = gait(gaits.kirito);
}

// The fringe hangs close before the face and would draw grey streaks on it. What lies in front of the middle of her head casts no
// shadow; the back of the head still does, and houses still shade her face.
export function clearFace(T, chin = 1.285) {
  const material = new T.MeshDepthMaterial();
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 built;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbuilt = position;');
    shader.fragmentShader = 'varying vec3 built;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>','if (built.z > .0 && built.y > '+chin.toFixed(3)+') discard;\n#include <clipping_planes_fragment>');
  };
  return material;
}

// The skin of the sheet is brighter than a white texture in the light of the game. The red channel of the roughness picture marks it.
// shorts: their colour (linear), for a skirt that goes head over heels. Then poses.js raises `cover` and they reach down to the
// stockings, so that no bare leg shows under the skirt from any side.
export function warmSkin(material, lift = [2.70,1.92,1.96], shorts = null) {
  const before = material.onBeforeCompile, cover = {value:0};
  if (shorts) material.userData.cover = cover;
  material.onBeforeCompile = shader => {
    before(shader);
    if (shorts) {
      shader.uniforms.cover = cover;
      shader.vertexShader = 'varying vec3 worn;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nworn = position;');
      shader.fragmentShader = 'varying vec3 worn;\nuniform float cover;\n'+shader.fragmentShader.replace('#include <lights_physical_fragment>',
        `float hidden = cover*texelRoughness.r*step(worn.y,.80)*step(.55,worn.y)*step(abs(worn.x),.16);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(${shorts.map(v => v.toFixed(4))}),hidden);
        texelRoughness.r *= 1.-hidden;\n#include <lights_physical_fragment>`);
    }
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_fragment>',
      `diffuseColor.rgb *= mix(vec3(1.),vec3(${lift.map(v => v.toFixed(2))}),texelRoughness.r);\n#include <lights_physical_fragment>`);
  };
  material.customProgramCacheKey = () => 'floor-024-skin-'+lift+shorts;
}

export async function loadYuuki() {
  const T = await import('three'), {heroFile} = await import('./files.js'), {createSway} = await import('./xi-sway.js'), {looks} = await import('./strike-fx.js');
  looks.yuuki = {color:'#b48cff', inner:.35};
  const small = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const model = await loadHero(T,heroFile,'yuuki',small), group = new T.Group();
  let face;
  model.traverse(n => { if (n.isSkinnedMesh) { n.frustumCulled = false; n.customDepthMaterial = clearFace(T); face = n; } });
  group.add(model);
  const bone = name => model.getObjectByName(name);
  const sway = createSway(model,[[bone('Spine'),bone('Chest'),.085],[bone('Chest'),bone('Neck'),.095],[bone('ArmL'),bone('ForearmL'),.040],[bone('ArmR'),bone('ForearmR'),.040],
    [bone('Pelvis'),bone('Spine'),.105]],calm,hair);
  const {Blink} = face.morphTargetDictionary;
  let last = 0, owed = 0, blink = 2;
  return {
    // Without `knee` the thigh rolls half a turn against the calf.
    group,model,rig:{...rig,knee:new T.Vector3(1,0,0)},sway,face,hasSkin:true,
    // After the evening light, which sets the same hook of the material.
    finish:() => warmSkin(face.material,undefined,shorts),
    // The fight moves her body. Hair and eyelids follow here.
    updatePose({time = 0, expression}) {
      owed = Math.min(owed+Math.max(0,time-last)*60,4);
      last = time;
      for (; owed >= 1; owed--) sway.step();
      if (time > blink+.16) blink = time+2.2+2.6*Math.random();
      paintExpression(face,{...expression,blink:Math.sin(Math.PI*T.MathUtils.clamp((time-blink)/.16,0,1))});
    }
  };
}
