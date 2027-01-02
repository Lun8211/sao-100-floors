// MIT · ai_assisted: true · human_reviewed: true
// Travel clothes and the ceremonial dress share a face and the same hand rig.
import * as T from 'three';
import {paintExpression} from '../../shared/avatar/expression.js';
import {stitchActor,carryEyes} from './actor-skin.js';
import {portrait} from './rain-head.js';
import {costume} from './rain-costume.js';
import {fitHilt} from './rain-gloves.js';
import {gloves} from './knight-hands.js';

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
  return {refresh,carry,dispose(){
    live.delete(change);
    // The ballroom renderer lives for one visit; the shared atlas would keep it alive.
    if(ball){body.geometry.setIndex(original);for(const m of out)m.material.map?.dispose()}
    for(const m of out){m.removeFromParent();m.geometry.dispose();m.material.dispose()}
  }};
}
