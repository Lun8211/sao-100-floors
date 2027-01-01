// MIT · ai_assisted: true · human_reviewed: true
// The hall owns the visible document while the expedition is paused. The
// caller keeps the original save session, including its in-memory adapter.
import {start as ballroom} from './ball.js';

export async function visitHall({lang,muted,low,replay,encore,onKeep,crown,cuffs}){
  const main=document.getElementById('expedition-skin'), ball=document.getElementById('ball-skin');
  const oldClass=document.body.className,oldTitle=document.title;
  const parked=document.createDocumentFragment();
  for(const el of document.body.children)if(el.tagName==='DIALOG'&&el.open)el.close();
  // HTML inserted by the hall also owns top-level whitespace and comments.
  // Park these nodes too, leaving the running module scripts in place.
  const page=[...document.body.childNodes].filter(node=>node.nodeName!=='SCRIPT');
  parked.append(...page);
  const canvas=document.createElement('canvas'), loading=document.createElement('div');
  canvas.id='world';canvas.tabIndex=0;
  loading.id='loading';loading.textContent=lang==='en'?'054   /   THE STARFIN BALL':'054　／　候鯨舞會';
  document.body.append(canvas,loading);
  main.media='not all';ball.media='all';
  let hall;
  try{
    let leave;
    const result=new Promise(resolve=>{leave=resolve});
    hall=await ballroom({lang,muted,low,leave,replay,encore,onKeep,crown,cuffs});
    return await result;
  }finally{
    hall?.dispose();
    for(const node of [...document.body.childNodes])if(node.nodeName!=='SCRIPT')node.remove();
    main.media='all';ball.media='not all';
    document.body.className=oldClass;document.title=oldTitle;
    document.body.append(parked);
  }
}
