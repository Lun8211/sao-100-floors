// MIT · ai_assisted: true · human_reviewed: true
// Resculpted residents of Laurel City. Each role has a pattern sheet. An actor
// wears one look for its whole life: the sculpt, or the original procedural
// look where there is no sheet, no 2D canvas, or the sheet cannot be loaded or built.
import * as T from 'three';
import {paintExpression} from '../../shared/avatar/expression.js';
import {stitchActor,carryEyes} from './actor-skin.js';

// Each sheet is a file of its own. One that does not load leaves its residents
// in the original look instead of stopping the floor.
const sheets={};
const stock=(file,add)=>import(file).then(add,error=>console.warn('folk: '+file+' did not load; its residents keep the original look',error));
await Promise.all([
  stock('./folk-hemo.js',m=>{sheets.hemo=m.hemo}),
  stock('./folk-baicen.js',m=>{sheets.baicen=m.baicen}),
  stock('./folk-shuo.js',m=>{sheets.shuo=m.shuo}),
  stock('./folk-oak.js',m=>{sheets.oak=m.oak}),
  // The welcome street's visitors, by `guest.look`.
  stock('./folk-street.js',m=>{m.street.forEach((sheet,i)=>{sheets['street'+i]=sheet})}),
  // The innkeeper, the woman at the south window and the shield trainee.
  stock('./folk-support.js',m=>{Object.assign(sheets,m.support)}),
]);
let selected='sculpt';
export function folkStyle(){return selected}
// Applies to actors made afterwards, such as the next time the floor is entered.
export function selectFolk(key){selected=key==='original'?'original':'sculpt'}
// Guests share a few bodies, so their sheet goes by what the caller asked for.
function guestRole(kind,guest){
  if((kind==='hemo'||kind==='baicen')&&Number.isInteger(guest.look))return 'street'+Math.min(7,Math.max(0,guest.look));
  if(kind==='hemo'&&guest.look===undefined)return 'innhost';
  if(kind==='shuo')return 'southwindow';
  if(kind==='zhou'&&guest.trainee)return 'trainee';
  return null;
}
// The sheet a cast member wears, or null for those who keep the original look.
export function folkRole(kind,guest){
  const role=guest?guestRole(kind,guest):kind;
  return selected==='sculpt'&&sheets[role]?role:null;
}
// The batching needs a 2D canvas for its swatch. Without one, stay original.
let can;
export function enabledFolk(){
  return can??=typeof globalThis.document?.createElement?.('canvas')?.getContext?.('2d')?.drawImage==='function';
}
// A role's pattern sheet, for the checks.
export function folkSheet(role){return sheets[role]}
// Joints a sheet hangs things from. Call before the skeleton is made.
export function rigFolk(role,rig){sheets[role].joints?.(rig)}

const turn=new T.Matrix4(),home=new T.Matrix4(),spin=new T.Quaternion(),yaw=new T.Quaternion(),aim=new T.Vector3(),ahead=new T.Vector3(),up=new T.Vector3(0,1,0);
export function styleFolk({root,head,eyes,mouth,body,role}){
  const sheet=sheets[role],skeleton=body.skeleton;
  const parts=[],speech=[];let vertex=0,index=0,out;
  try{
    ({out}=stitchActor(skeleton,'Folk',section=>section('folk',add=>sheet.build((g,m,link,name)=>{
      const count=g.index.count,n=g.attributes.position.count,last=parts.at(-1);
      if(last?.name===name)last.count+=count;else parts.push({name,start:index,count});
      if(g.attributes.speak)speech.push([vertex,g.attributes.speak.array.slice()]);
      vertex+=n;index+=count;
      add(g,m,link,name);
    }))));
  }catch(error){
    // A sheet that cannot be built leaves the actor in its original look.
    console.warn('folk: '+role+' keeps the original look',error);
    return null;
  }
  const skin=out[0];
  // Lips open with their own shape; the batch had copied the smile into it.
  const talk=skin.geometry.morphAttributes.position?.find(a=>a.name==='Speech');
  if(talk)for(const [start,offsets] of speech)talk.array.set(offsets,start*3);
  // A basket or lantern hangs level whatever the arm does, including the coat
  // exchange, which moves the arm after the actor's update. Given two more
  // joints, the hanger also turns to face along them, as a handle sits square
  // on the forearm it hangs from.
  for(const [name,from,to] of sheet.level??[]){
    const joint=skeleton.getBoneByName(name),a=from&&skeleton.getBoneByName(from),b=to&&skeleton.getBoneByName(to);
    joint.updateMatrixWorld=function(force){
      home.copy(root.matrixWorld).invert();
      spin.setFromRotationMatrix(turn.copy(home).multiply(this.parent.matrixWorld)).invert();
      if(a){
        // Heading of the limb in the actor's own space; none while it hangs straight down.
        aim.setFromMatrixPosition(b.matrixWorld).sub(ahead.setFromMatrixPosition(a.matrixWorld)).transformDirection(home);
        const flat=Math.hypot(aim.x,aim.z);
        spin.multiply(yaw.setFromAxisAngle(up,Math.atan2(aim.x,aim.z)*T.MathUtils.smoothstep(flat,.1,.35)));
      }
      this.quaternion.copy(spin);
      T.Bone.prototype.updateMatrixWorld.call(this,force);
    };
  }
  // A hand that carries a bail keeps its bar level: the wrist alone takes up
  // whatever pitch the arm has, also when another scene moves that arm.
  for(const name of sheet.steady??[]){
    const joint=skeleton.getBoneByName(name);
    joint.updateMatrixWorld=function(force){
      const e=turn.copy(home.copy(root.matrixWorld).invert()).multiply(this.parent.matrixWorld).elements;
      this.rotation.set(T.MathUtils.clamp(Math.atan2(e[9],e[5]),-.3,.9),0,0);
      T.Bone.prototype.updateMatrixWorld.call(this,force);
    };
  }
  // The sculpt goes ahead of the hidden original body, so the lake mirror takes
  // it as this actor's own skin and leaves the original out of its budget.
  root.add(skin);
  root.children.splice(root.children.indexOf(body),0,root.children.pop());
  // Off screen it is culled with the same fixed sphere as the body it replaces.
  skin.boundingSphere=body.boundingSphere;
  skin.frustumCulled=body.frustumCulled;
  root.userData.folkParts=parts;
  root.userData.folk='sculpt';
  head.scale.setScalar(1);
  body.visible=false;
  // A sheet may fit what the actor already carries, as Oak's sword.
  sheet.fit?.({root,skeleton,skin,body});
  const faces=[skin].filter(m=>m.morphTargetDictionary),eyesFollow=carryEyes(faces,skeleton);
  function refresh(weights){
    if(weights){paintExpression(faces,weights);eyesFollow(weights);return}
    const smile=T.MathUtils.clamp((mouth.scale.x-1)/.35,0,1);
    const blink=T.MathUtils.clamp((1-eyes.scale.y/(1-.16*smile))/.92,0,1);
    paintExpression(faces,{smile,blink});eyesFollow();
  }
  refresh();
  return {refresh,hands:sheet.hands,dispose(){
    skin.removeFromParent();skin.geometry.dispose();skin.material.dispose();
  }};
}
