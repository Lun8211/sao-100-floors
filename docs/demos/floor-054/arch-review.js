// MIT · ai_assisted: true · human_reviewed: true
// Experiment, off unless ?archreview=1. Remove together with arch-review.css, the two
// lines in game.js and the five g.archReview calls in story.js. One blocked attempt at the
// Laurel Arch is kept as plain numbers, in memory only. Looking at it never writes a
// save, moves an actor, rolls a number or advances the story.
import {L,$} from './hud.js';
import {PASS_TIME} from './rescue.js';
// Same number as laneBlocked() in rescue.js. check-054-archreview.mjs keeps them in step.
export const LANE=1.15;
const ARCH=-47;   // add('arch',0,-47,…) in story.js
const copy=(p,t)=>({x:p.x,z:p.z,t});

// The record. No DOM. story.js passes live vectors, so every value is copied.
// Times are story.js's own t, which only advances with simulated dt.
export function createArchRecord(){
  let pending=null,last=null;
  return {
    begin(origin,who){last=null;pending={who,origin:copy(origin,0)}},
    yielded(p,t){if(pending)pending.aside=copy(p,t)},
    blocked(p,partner,t){
      if(pending?.aside)last=Object.freeze({...pending,back:copy(p,t),partner:copy(partner,t)});
      pending=null;
    },
    clear(){pending=last=null},
    get last(){return last}
  };
}

const num=n=>n.toFixed(1);
// Static top view, north up. Shapes and numbers carry the meaning; colour only decorates.
function diagram(r){
  const who=r.who==='oak'?L('樫','Oak'):L('小雨','Rain');
  const side=r.aside.x<0?L('左','left'):L('右','right');
  // Lane blocking is checked before passage in story.js, including a step that
  // crosses PASS_TIME. Rounding the failed return up to the safe time misleads.
  const when=Math.min(r.back.t,PASS_TIME);
  const atLimit=Number(when.toFixed(2))>=PASS_TIME;
  const pts=[r.origin,r.aside,r.back,r.partner];
  const half=Math.max(2.2,...pts.map(p=>Math.abs(p.x)+.5));
  const top=ARCH-.35,bottom=Math.max(...pts.map(p=>p.z))+.6;
  const s=Math.min(72/half,94/(bottom-top));
  const X=x=>78+x*s,Y=z=>16+(z-top)*s;
  const at=p=>num(X(p.x))+','+num(Y(p.z));
  const spot=(x,y,n,square)=>(square?
    `<rect x="${num(x-6)}" y="${num(y-6)}" width="12" height="12" class="mark"/>`:
    `<circle cx="${num(x)}" cy="${num(y)}" r="6" class="mark"/>`)+
    `<text x="${num(x)}" y="${num(y+3.4)}" text-anchor="middle" class="digit">${n}</text>`;
  const tri=(x,y)=>`<path d="M${num(x)} ${num(y-7)}l6 12h-12Z" class="solid"/>`;
  // The partner crosses the exact starting point. Never draw an opaque badge
  // over that triangle. Preserve every x (side of the lane) and the real path.
  const placed=[];
  function mark(p,n){
    const x=X(p.x),y=Y(p.z);
    const options=[y,18,109,...placed.flatMap(q=>[q.y-15,q.y+15])];
    const h=options.filter(v=>v>=18&&v<=109&&placed.every(q=>Math.abs(q.x-x)>=14||Math.abs(q.y-v)>=14))
      .sort((a,b)=>Math.abs(a-y)-Math.abs(b-y))[0]??y;
    placed.push({x,y:h});
    const leader=h===y?'':`<path d="M${at(p)}V${num(h)}" class="leader"/>`;
    return leader+(n?spot(x,h,n,n===3):tri(x,h));
  }
  const partner=mark(r.partner),back=mark(r.back,3),start=mark(r.origin,1),aside=mark(r.aside,2);
  const x0=24,x1=196,tx=x0+(x1-x0)*when/PASS_TIME;
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.id='archBoard';svg.setAttribute('viewBox','0 0 260 196');svg.setAttribute('role','img');
  svg.setAttribute('aria-label',atLimit?L(
    `俯視圖。你向${side}讓開。你回身時，${who}尚未通過。請等 ${PASS_TIME} 秒後的向內箭頭。`,
    `Top view. You stepped ${side} and came back just before ${who} passed. Wait for the inward arrows after ${PASS_TIME} s.`):L(
    `俯視圖。你向${side}讓開，${when.toFixed(2)} 秒後回到劍路，${who}要到 ${PASS_TIME} 秒才通過。`,
    `Top view. You stepped ${side}, came back after ${when.toFixed(2)} s. ${who} needed ${PASS_TIME} s to pass.`));
  svg.innerHTML=
    `<rect x="${num(X(-LANE))}" y="${num(Y(ARCH))}" width="${num(2*LANE*s)}" height="${num(110-Y(ARCH))}" class="lane"/>`+
    [-1,1].map(k=>`<path d="M${num(X(k*LANE))} ${num(Y(ARCH))}V110" class="dash"/>`).join('')+
    `<path d="M${num(X(-LANE-.5))} ${num(Y(ARCH))}H${num(X(LANE+.5))}" class="gate"/>`+
    `<text x="78" y="10" text-anchor="middle">${L('花冠門 · 北','Laurel Arch · N')}</text>`+
    `<text x="6" y="124">← ${L('左','Left')}</text><text x="150" y="124" text-anchor="end">${L('右','Right')} →</text>`+
    `<path d="M${at(r.partner)}V${num(Y(ARCH))}" class="dots"/>`+
    `<path d="M${at(r.origin)}L${at(r.aside)}L${at(r.back)}" class="walk"/>`+
    partner+start+aside+back+
    spot(168,28,1)+`<text x="180" y="31.5">${L('起步','Start')}</text>`+
    spot(168,46,2)+`<text x="180" y="49.5">${L('讓開 · '+side,'Aside · '+side)}</text>`+
    spot(168,64,3,true)+`<text x="180" y="67.5">${L('回身 · 太早','Back · too early')}</text>`+
    tri(168,82)+`<text x="180" y="85.5">${who}</text>`+
    `<path d="M168 93v14" class="dash"/><text x="180" y="103.5">${L('劍路','Sword lane')}</text>`+
    `<path d="M${x0} 160H${x1}" class="dash"/><path d="M${x1} 157H250M${x1} 163H250" class="walk"/>`+
    `<path d="M${x0} 154v12M${x1} 148v24" class="gate"/>`+
    spot(tx,160,3,true)+
    `<text x="${num(Math.min(212,Math.max(48,tx)))}" y="145" text-anchor="middle">${atLimit?L('通過前','Just before'):L('你回身 ','You ')+when.toFixed(2)+L(' 秒',' s')}</text>`+
    `<text x="${x0}" y="180" text-anchor="middle">0</text><text x="${x1}" y="180" text-anchor="middle">${PASS_TIME+L(' 秒後',' s +')}</text>`+
    `<text x="${x0}" y="192">${who+L(' 通過中',' passing')}</text>`+
    `<text x="250" y="192" text-anchor="end">${L('可以回身','Safe to return')} ▶</text>`;
  return svg;
}

export function createArchReview(params,ui,canvas,blocked){
  if(params.get('archreview')!=='1')return null;
  const record=createArchRecord();
  const css=document.createElement('link');
  css.rel='stylesheet';css.href=new URL('arch-review.css',import.meta.url).href;
  document.head.append(css);
  const entry=document.createElement('button');
  entry.id='archReview';entry.hidden=true;entry.setAttribute('aria-keyshortcuts','X');
  entry.append(document.createElement('kbd'),document.createElement('span'));
  entry.firstChild.textContent='X';
  $('#controls').prepend(entry);
  // Never focus the entry or open the view by itself. The original toast and F stay as they are.
  function sync(){
    entry.hidden=!record.last;
    entry.lastChild.textContent=L('回看剛才那一步','Review that attempt');
  }
  function open(){
    const r=record.last;
    if(!r||blocked())return;
    ui.say(L('剛才那一步','That attempt'),
      L('你回身時，同伴還沒通過。等青箭頭朝內再回身。','You stepped back in before your partner had passed. Wait until the cyan arrows point inward.'),
      [[L('收起　X','Close   X')]],L('花冠門　／　回看','LAUREL ARCH   /   REVIEW'));
    // Inside #text, like sketch.js. The next ui.say() replaces it.
    const words=document.createElement('p');words.textContent=$('#text').textContent;
    $('#text').replaceChildren(diagram(r),words);
  }
  const dialog=$('#dialog');
  // close is queued. A rapid reopen must keep the new board intact.
  dialog.addEventListener('close',()=>{
    if(!dialog.open&&$('#archBoard'))$('#text').replaceChildren();
  });
  const plain=e=>!(e.repeat||e.defaultPrevented||e.isComposing||e.keyCode===229||e.ctrlKey||e.altKey||e.metaKey);
  canvas.addEventListener('keydown',e=>{
    if(e.code!=='KeyX'||!record.last||!plain(e)||document.activeElement!==canvas||blocked())return;
    e.preventDefault();open();
  });
  dialog.addEventListener('keydown',e=>{
    if(e.code!=='KeyX'||!plain(e)||!$('#archBoard'))return;
    e.preventDefault();ui.close();
  });
  entry.onclick=()=>{canvas.focus({preventScroll:true});open()};
  new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  const after=fn=>(...a)=>{fn(...a);sync()};
  return {begin:after(record.begin),yielded:record.yielded,blocked:after(record.blocked),clear:after(record.clear),
    get last(){return record.last}};
}
