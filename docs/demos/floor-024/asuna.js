// The new Asuna: heroes.js loads her as the floor's Asuna. Her moves, reach and numbers stay those of
// combat-data.js; this file holds the measures of the new figure and may be read without a browser.
import { loadHero } from './hero-shade.js';
import { clearFace, warmSkin } from './yuuki.js';
import { paintExpression } from '../../shared/avatar/expression.js';

const pair = (key,name) => [[key+'R',name+'R'],[key+'L',name+'L']];

export const rig = {
  names:{hips:'Pelvis',spine:'Spine',chest:'Chest',neck:'Neck',head:'Head',collar:'ClavicleR',upper:'ArmR',lower:'ForearmR',hand:'HandR',
    fingers:'FingersR',tips:'TipsR',thumb:'ThumbR',offUpper:'ArmL',offLower:'ForearmL',offHand:'HandL',offFingers:'FingersL',offTips:'TipsL',offThumb:'ThumbL',
    ...Object.fromEntries([...pair('thigh','Thigh'),...pair('calf','Calf'),...pair('foot','Foot'),...pair('toe','Toe')])},
  palm:[.068,.024],curl:{fingers:1.12,tips:.62,thumb:.45},
  open:.40,
  away:{rest:[.14,-.29,.89],back:[.26,-.27,1.01],forward:[-.02,-.32,.85]},
  // At her left hip, outside the coat, leaning back so that the long scabbard stays above the ground.
  sheath:{bone:'hips',mouth:[.05,-.165,.930],tip:[-.48,-.300,.470],out:[0,-1,0],short:true}
};

// The long hair behind, in three strands, and the two locks before her shoulders. See xi-sway.js for the words.
const quiet = {drag:.7,widest:3,turn:3};
export const hair = {
  ...Object.fromEntries(['ManeC','ManeL','ManeR'].map(name => [name,{count:3,hold:.0034,drag:.24,fall:.0032,widest:20,up:48,turn:8,quiet}])),
  ...Object.fromEntries(['LockL','LockR'].map(name => [name,{count:3,hold:.0048,drag:.26,fall:.0028,widest:14,up:40,turn:8,quiet}]))
};

export const leg = {hip:[.068,.860],upper:.403,lower:.368,rest:.069};
export const sole = {height:.090,heel:-.047,ball:.101,toe:.181,bend:30};

// Only the measures of her legs change.
export function refit(gaits) { gaits.asuna = {...gaits.asuna,leg,sole}; }

// Where her fringe begins, and how bright her skin is against the light of the game. See yuuki.js.
export const chin = 1.399, lift = [2.30,1.72,1.70];
// The shorts under the skirt, 3B2C2E of the figure's sheet.
export const shorts = [.0437,.0252,.0273];

// What the hair keeps out of, as bone, bone and radius: the body, the sword arm and the thighs. Floor 85 uses it too.
export const solids = [['Spine','Chest',.088],['Chest','Neck',.098],['Pelvis','Spine',.112],
  ...['L','R'].flatMap(s => [['Arm'+s,'Forearm'+s,.042],['Forearm'+s,'Hand'+s,.036],['Thigh'+s,'Calf'+s,.070]])];

export async function loadAsuna() {
  const T = await import('three'), {heroFile} = await import('./files.js'), {createSway} = await import('./xi-sway.js');
  const small = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const model = await loadHero(T,heroFile,'asuna',small), group = new T.Group();
  let face;
  model.traverse(n => { if (n.isSkinnedMesh) { n.frustumCulled = false; n.customDepthMaterial = clearFace(T,chin); face = n; } });
  group.add(model);
  const bone = name => model.getObjectByName(name);
  const sway = createSway(model,solids.map(([a,b,radius]) => [bone(a),bone(b),radius]),calm,hair);
  const {Blink} = face.morphTargetDictionary;
  let last = 0, owed = 0, blink = 2;
  return {
    group,model,rig:{...rig,knee:new T.Vector3(1,0,0)},sway,face,hasSkin:true,
    finish:() => warmSkin(face.material,lift,shorts),
    updatePose({time = 0, expression}) {
      owed = Math.min(owed+Math.max(0,time-last)*60,4);
      last = time;
      for (; owed >= 1; owed--) sway.step();
      if (time > blink+.16) blink = time+2.3+2.7*Math.random();
      paintExpression(face,{...expression,blink:Math.sin(Math.PI*T.MathUtils.clamp((time-blink)/.16,0,1))});
    }
  };
}
