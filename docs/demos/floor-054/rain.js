// MIT · ai_assisted: true · human_reviewed: true
// Travel clothes and the ceremonial dress share a face and the same hand rig.
import * as T from 'three';
import {paintExpression} from '../../shared/avatar/expression.js';
import {stitchActor,carryEyes} from './actor-skin.js';
import {portrait} from './rain-head.js';
import {costume} from './rain-costume.js';
import {fitHilt} from './rain-gloves.js';
import {gloves} from './knight-hands.js';

// The gathered hair passes over the sword arm. Correct the unposed positions
// of these curls only. Keep the six shared facial shapes and the glove buffer.
// The ceremonial hair has its own sleeve clearance and never uses this path.
function sweepShape(mesh,starts){
  const p=mesh.geometry.attributes.position;
  const start=starts['Hair / Chest wave 0'],end=starts['Hair / Right temple streak'];
  const loose=starts['Hair / Outer curl'];
  if(!(start<loose && loose<end && end<=p.count))throw Error('Missing Rain shoulder curl range');
  const base=p.array.slice(start*3,end*3),weights=new Float32Array(end-start);
  for(let i=start;i<end;i++){
    const h=1.462-p.getY(i),front=p.getZ(i),side=-p.getX(i);
    const under=T.MathUtils.smoothstep(h,-.012,.106),outer=T.MathUtils.smoothstep(side,.072,.17);
    const gather=T.MathUtils.smoothstep(front,-.042,.105);
    const fall=T.MathUtils.smoothstep(h,.110,.243);
    // Outer locks already follow the lifted upper arm. Only their ends
    // need the full correction. Lifting the roots twice covers her mouth.
    const ease=i<loose?1:1-outer*(1-fall);
    weights[i-start]=under*(.46+.54*outer)*gather*ease;
  }
  let previous=0;
  return pitch=>{
    const lift=T.MathUtils.smoothstep(-pitch,.17,.695);
    if(previous===lift)return;
    previous=lift;
    if(!lift)p.array.set(base,start*3);
    else for(let i=0,k=0;i<weights.length;i++,k+=3){
      const w=weights[i]*lift;
      p.setXYZ(start+i,base[k]+0.102*w,base[k+1]+0.023*w,base[k+2]+0.105*w);
    }
    // A hand can change grip in the same frame on this stitched attribute.
    p.needsUpdate=true;
  };
}

const live=new Set();
let selected='laurel';
export function rainStyle(){return selected}
// A simulation or low capability client may provide a partial canvas.
// Keep the native partner when the embroidery painter cannot run.
let canPaint;
export function enabledRain(){
  if(canPaint!==undefined)return canPaint;
  const brush=typeof Path2D==='function'&&globalThis.document?.createElement?.('canvas')?.getContext?.('2d');
  return canPaint=typeof brush?.createLinearGradient==='function'&&typeof brush?.getImageData==='function';
}
export function selectRain(key){
  selected=key==='original'?'original':'laurel';
  for(const change of live)change(selected);
}
export function styleRain({root,head,eyes,mouth,body,ball=false}){
  const scale=head.scale.x, skeleton=body.skeleton, original=body.geometry.index;
  const {out,counts,starts}=stitchActor(skeleton,'Rain',section=>{
    if(!ball)section('costume',costume);
    section('hands',add=>gloves(add,ball,true));
    section('head',add=>portrait(add,ball));
  });
  // Replace the formal head, ponytail and mitten triangles together. The
  // laurel circlet is separate and still passes from Rain to the guest.
  let gown;
  if(ball){
    const ids=body.geometry.attributes.skinIndex;
    const replaced=new Set(['Head','Eyes','Mouth','Ponytail','RightHand','LeftHand']);
    const a=original.array, keep=[];
    for(let j=0;j<a.length;j+=3){
      const tri=[a[j],a[j+1],a[j+2]];
      if(!tri.some(i=>replaced.has(skeleton.bones[ids.getX(i)].name)))keep.push(...tri);
    }
    gown=new T.Uint32BufferAttribute(keep,1);
  }
  const carry=ball?null:fitHilt(out[0].geometry,starts.RainGloves);
  root.add(...out);
  root.userData.stitches=counts;
  const sweep=ball?null:sweepShape(out[0],starts);
  const expressions=out.filter(m=>m.morphTargetDictionary),eyesFollow=carryEyes(expressions,skeleton);
  function refresh(weights){
    if(weights){paintExpression(expressions,weights);eyesFollow(weights);return}
    const smile=T.MathUtils.clamp((mouth.scale.x-1)/.35,0,1);
    const blink=T.MathUtils.clamp((1-eyes.scale.y/(1-(ball?.22:.16)*smile))/.92,0,1);
    paintExpression(expressions,{smile,blink});eyesFollow();
  }
  function change(key){
    const active=key==='laurel';
    root.userData.rain=key;
    head.scale.setScalar(active?1:scale);
    if(ball)body.geometry.setIndex(active?gown:original);
    else body.visible=!active;
    for(const m of out)m.visible=active;
    refresh();
  }
  live.add(change);
  change(selected);
  return {refresh,carry,sweep,dispose(){
    live.delete(change);
    // The ballroom renderer lives for one visit; the shared atlas would keep it alive.
    if(ball){body.geometry.setIndex(original);for(const m of out)m.material.map?.dispose()}
    for(const m of out){m.removeFromParent();m.geometry.dispose();m.material.dispose()}
  }};
}
