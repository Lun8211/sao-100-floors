// The new Kirito: heroes.js loads him as the floor's Kirito. His moves, reach and numbers stay those of
// combat-data.js; this file holds the measures of the new figure and may be read without a browser.
import { loadHero } from './hero-shade.js';
import { clearFace, warmSkin } from './yuuki.js';
import { paintExpression } from '../../shared/avatar/expression.js';

const pair = (key,name) => [[key+'R',name+'R'],[key+'L',name+'L']];

export const rig = {
  names:{hips:'Pelvis',spine:'Spine',chest:'Chest',neck:'Neck',head:'Head',collar:'ClavicleR',upper:'ArmR',lower:'ForearmR',hand:'HandR',
    fingers:'FingersR',tips:'TipsR',thumb:'ThumbR',offUpper:'ArmL',offLower:'ForearmL',offHand:'HandL',offFingers:'FingersL',offTips:'TipsL',offThumb:'ThumbL',
    ...Object.fromEntries([...pair('thigh','Thigh'),...pair('calf','Calf'),...pair('foot','Foot'),...pair('toe','Toe')])},
  palm:[.072,.024],curl:{fingers:1.12,tips:.62,thumb:.45},
  open:.30,
  away:{rest:[.16,-.33,.99],back:[.3,-.3,1.12],forward:[-.04,-.36,.93]},
  // On the back, outside the coat, from the right shoulder to the left hip.
  sheath:{bone:'chest',mouth:[-.215,.145,1.400],tip:[-.140,-.120,.60],out:[-1,0,0]}
};

export const leg = {hip:[.082,.885],upper:.387,lower:.403,rest:.113};
export const sole = {height:.096,heel:-.066,ball:.098,toe:.190,bend:32};

// Only the measures of his legs change. Who already took the old ones as a base keeps them.
export function refit(gaits) { gaits.kirito = {...gaits.kirito,leg,sole}; }

// Where his fringe begins, and how bright his skin is against the light of the game. See yuuki.js.
export const chin = 1.450, lift = [1.45,1.22,1.20];

// The coat always hides the seat of his trousers, but lies so close that the seat came through the cloth
// at every stride. The hidden part sits a little deeper; the coat itself stays as it is. In a roll he still lies on the
// body as it was built, which poses.js finds in geometry.userData.built.
export const seat = {from:.70,full:.80,ease:.93,to:.98,behind:.02,deep:.025};
export function tuckSeat(T,{geometry,skeleton}) {
  const {position:p,skinIndex,skinWeight} = geometry.attributes, up = T.MathUtils.smoothstep;
  geometry.userData.built ??= p.clone();
  const cloth = skeleton.bones.map(b => /^(Back|Side|Front)/.test(b.name));
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), z = p.getZ(i);
    if (z > -seat.behind || y < seat.from || y > seat.to) continue;
    let coat = 0, hip = 0;
    for (let k = 0; k < 4; k++) {
      const b = skinIndex.getComponent(i,k), w = skinWeight.getComponent(i,k);
      if (cloth[b]) coat += w; else if (/^(Pelvis|Thigh)/.test(skeleton.bones[b].name)) hip += w;
    }
    if (coat || hip < .5) continue;
    p.setZ(i,z+seat.deep*up(y,seat.from,seat.full)*(1-up(y,seat.ease,seat.to))*up(-z,seat.behind,.07));
  }
  p.needsUpdate = true;
}

export async function loadKirito() {
  const T = await import('three'), {heroFile} = await import('./files.js');
  const small = matchMedia('(pointer: coarse)').matches;
  const model = await loadHero(T,heroFile,'kirito',small), group = new T.Group();
  let face;
  model.traverse(n => { if (n.isSkinnedMesh) { n.frustumCulled = false; n.customDepthMaterial = clearFace(T,chin); face = n; } });
  group.add(model);
  tuckSeat(T,face);
  const {Blink} = face.morphTargetDictionary;
  let blink = 2;
  return {
    group,model,rig:{...rig,knee:new T.Vector3(1,0,0)},face,hasSkin:true,
    finish:() => warmSkin(face.material,lift),
    updatePose({time = 0, expression}) {
      if (time > blink+.16) blink = time+2.4+2.8*Math.random();
      paintExpression(face,{...expression,blink:Math.sin(Math.PI*T.MathUtils.clamp((time-blink)/.16,0,1))});
    }
  };
}
