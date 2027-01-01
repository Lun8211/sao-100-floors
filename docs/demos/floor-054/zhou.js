// MIT · ai_assisted: true · human_reviewed: true
// All parts use the F054 bind pose (metres, facing +Z), not the current pose.
import * as T from 'three';
import {paintExpression} from '../../shared/avatar/expression.js';
import {stitchActor,carryEyes} from './actor-skin.js';
import {coat} from './knight-coat.js';
import {limbs} from './knight-limbs.js';
import {portrait} from './knight-head.js';
import {gloves} from './knight-hands.js';
import {shield} from './knight-shield.js';
const live=new Set();
let selected='knight',atlas;
export function selectZhou(key){
  selected=key==='original'?'original':'knight';
  for(const apply of live)apply(selected);
  return selected;
}
export function zhouStyle(){return selected}
export async function prepareZhou(key='knight',url='./zhou/knight.webp'){
  if(!atlas){
    const r=await fetch(url);
    if(!r.ok)throw Error('054 · missing coat atlas');
    const blob=URL.createObjectURL(await r.blob());
    try{atlas=await new T.TextureLoader().loadAsync(blob)}
    finally{URL.revokeObjectURL(blob)}
    atlas.colorSpace=T.SRGBColorSpace;atlas.anisotropy=4;
  }
  return selectZhou(key);
}
export function styleZhou({root,head,eyes,mouth,body,ball=false}){
  if(!atlas)return null;
  const scale=head.scale.x,s=body.skeleton,origIndex=body.geometry.index;
  const replacedBones=new Set([head,eyes,mouth,s.getBoneByName('LeftHand'),s.getBoneByName('RightHand')]);
  const formal=ball?new T.Uint32BufferAttribute(Array.from(origIndex.array).filter((i,k,a)=>{
    const from=k-k%3;
    for(let n=0;n<3;n++)if(replacedBones.has(s.bones[body.geometry.attributes.skinIndex.getX(a[from+n])]))return false;
    return true;
  }),1):null;
  const {out,counts}=stitchActor(s,'Zhou',section=>{
    if(!ball){
      section('coat',add=>coat(add,atlas));
      section('limbs',add=>limbs(add,atlas));
      section('shield',add=>shield(add,atlas));
    }
    section('hands',add=>gloves(add,ball));
    section('head',add=>portrait(add,ball));
  },['shield']);
  root.userData.stitches=counts;
  if(out.length)root.add(...out);
  const expressions=out.filter(m=>m.morphTargetDictionary),eyesFollow=carryEyes(expressions,s);
  const shields=out.filter(m=>m.name==='Zhou_Shield');
  function carry(show){
    for(const m of shields)m.visible=show&&root.userData.zhou==='knight';
  }
  function dress(key){
    const use=key==='knight';
    root.userData.zhou=key;
    head.scale.setScalar(use?1:scale);
    if(ball)body.geometry.setIndex(use?formal:origIndex);
    else body.visible=!use;
    for(const m of out)m.visible=use;
    refresh();
  }
  function refresh(weights){
    if(weights){paintExpression(expressions,weights);eyesFollow(weights);return}
    const smile=T.MathUtils.clamp((mouth.scale.x-1)/.35,0,1);
    const blink=T.MathUtils.clamp((1-eyes.scale.y/(1-.16*smile))/.92,0,1);
    paintExpression(expressions,{smile,blink});eyesFollow();
  }
  live.add(dress);dress(selected);
  function dispose(){
    live.delete(dress);
    // The ballroom renderer lives for one visit; the shared atlas would keep it alive.
    if(ball)for(const m of out)m.material.map?.dispose();
    for(const m of out){m.removeFromParent();m.geometry.dispose();m.material.dispose()}
    if(ball&&body.geometry.index!==origIndex)body.geometry.setIndex(origIndex);
  }
  return {refresh,dispose,carry};
}
