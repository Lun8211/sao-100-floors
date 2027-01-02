// ai_assisted: true · human_reviewed: true · MIT
import {trailLabel} from './terrain.js';
import {L,$} from './hud.js';
import {errandNotes,errandSpots,KINDS} from './errand-notes.js';

// The errand the reader has marked. It is a reading aid for this visit to the
// page: never saved, and it changes no guidance outside the map.
let marked=null;
const digits='①②③④';
// On a desktop window the notes sit beside the map so that the last line and
// the buttons stay in view. The rule leaves with the map node itself.
const layout='<style>@media (min-width:900px) and (min-height:551px){dialog:has(#atlas){width:min(900px,94vw)}'+
  '#atlas{float:left;width:45%;margin:0 18px 6px 0}#atlas+#text{margin-top:0;overflow:hidden}dialog:has(#atlas) #answers{clear:both}}'+
  '@media (min-width:1600px) and (min-height:900px){dialog:has(#atlas){width:1060px}#atlas+#text{font-size:16px}}</style>';
// Square indoors, round on a street or shore, triangle beyond the gate.
function pin({at:[x,y],kind,n,name}){
  const ink='#0b2233';
  const shape=kind==='indoor'?'<rect x="-7" y="-7" width="14" height="14" rx="2"':kind==='wild'?'<path d="M0 -10 9.5 6.5H-9.5Z"':'<circle r="7.5"';
  return '<g class="errand" data-kind="'+kind+'" transform="translate('+x+' '+y+')"><title>'+L(...KINDS[kind])+' · '+L(...name)+'</title>'+
    shape+' fill="#8ae8fa" stroke="'+ink+'" stroke-width="1.5"/><text y="'+(kind==='wild'?4.5:4)+'" text-anchor="middle" font-size="11" font-weight="700" fill="'+ink+'">'+n+'</text></g>';
}

// A route map, independent of the world scale of the individual scenes.
// Only floor progress and observations are drawn, never a teleport.
export function routeMap(g,journal,ui,objective,walk,focus){
  const {has,world:w}=journal;
  const current=g.zone!=='outside'?g.zone:g.p.z<-21?'field':g.p.z<-11?'north':'town';
  const seen=new Set(['town',current,...g.explored,...(Array.isArray(w.visits)?w.visits:[])]);
  if(journal.briefed||w.firstDance)seen.add('north');
  if(has('sample')||journal.complete)seen.add('field');
  if(w.lift||journal.complete)seen.add('tower');
  if(journal.complete)seen.add('boss');
  const nodes={
    boss:[183,22,L('王街盡頭','Kingsway')],tower:[183,58,L('王冠迴廊','Gallery')],
    field:[183,94,L('雲崖花徑','Cliffside')],north:[183,130,L('北門','Gate')],
    town:[183,202,L('月桂城','City')],shop:[57,202,L('花冠鋪','Florist')],
    inn:[314,202,L('餘溫旅店','Inn')],lake:[314,130,L('星降湖','Lake')],
    ball:[57,130,L('舞廳','Ballroom')]
  };
  if(w.firstDance)seen.add('ball');
  const lines=[['boss','tower'],['tower','field'],['field','north'],['north','town'],['town','shop'],['town','inn'],['town','lake'],['lake','north'],['north','ball']];
  const objectiveNode=({rain:'north',arch:'field',gallery:'tower',lift:'tower',brake:'tower',relay:'tower',bronze:'boss',toGate:'north',toPlaza:'town',street:'town',return:'town'})[objective.id];
  const path=lines.map(([a,b])=>{
    const [x,y]=nodes[a],[u,v]=nodes[b];
    const lit=seen.has(a)&&seen.has(b)&&(a!=='lake'||w.lakeCrossed);
    return '<path d="M'+x+' '+y+' L'+(b==='lake'?'314 171 ':'')+u+' '+v+'" stroke="'+(b==='lake'?'#5acfee':lit?'#ffcf85':'#7793a2')+'" stroke-dasharray="'+(lit?'none':'3 4')+'"/>';
  }).join('');
  const stops=Object.entries(nodes).map(([id,[x,y,label]])=>{
    const now=id===current,lit=seen.has(id),left=['shop','inn','lake','ball'].includes(id);
    // Move the two junction labels and the recruit off the east-west paths.
    const dy=id==='inn'?17:left||id==='town'||id==='north'?-10:4;
    const mark=objectiveNode===id?'<path d="M11 0l6 -6 6 6 -6 6Z" fill="#ffc349" stroke="#fff4bf"/><text x="28" y="-9" fill="#ffde94">'+(id==='north'&&objective.id==='rain'?L('小雨','Rain'):'')+'</text>':'';
    return '<g transform="translate('+x+' '+y+')">'+mark+'<circle r="'+(now?7:4)+'" stroke="'+(now?'white':'#e7ca90')+'" fill="'+(now?'#22cfc3':lit?'#f9ca7e':'#192f45')+'"/><text x="'+(left?0:-13)+'" y="'+dy+'" text-anchor="'+(left?'middle':'end')+'" fill="'+(now?'#91fff3':lit?'#ffd694':'#cee1e7')+'">'+label+'</text></g>';
  }).join('');
  // The sheet on the net is read from the scene in front of the player only.
  const notes=errandNotes(journal,{snagged:g.zone==='outside'?g.site?.site?.linen?.snagged:undefined,lake:seen.has('lake')});
  const choice=notes.errands.find(e=>e.id===marked)||null;
  const pins=errandSpots(choice);
  const heads={active:L('進行中','IN PROGRESS'),fresh:L('還沒開始','NOT STARTED'),revisit:L('可回訪','REVISIT')};
  // The first line stays the main quest. The errands follow in their groups.
  const tasks=[objective.text];
  let group;
  notes.lines.forEach((line,i)=>{
    if(line.group!==group)tasks.push('— '+heads[group=line.group]+' —');
    const on=!!choice&&line.ids.includes(choice.id);
    tasks.push((on?'▶ ':'')+L(...line.label)+L('　',' · ')+L(...line.text));
    if(on&&!notes.lines.slice(i+1).some(next=>next.ids.includes(choice.id)))
      tasks.push('　'+pins.map(p=>digits[p.n-1]+' '+L(...KINDS[p.kind])+' · '+L(...p.name)).join('　'));
  });
  const toggles=notes.errands.map(e=>[(e.id===marked?L('取消標示　','Unmark '):L('標示　','Mark '))+L(...e.label),
    ()=>{marked=marked===e.id?null:e.id;routeMap(g,journal,ui,objective,walk,e.id)}]);
  const choices=[[L('收起地圖　M','Close map  M')],...(walk?[[trailLabel(g,journal),walk]]:[]),...toggles];
  ui.say(L('月桂城與星降湖','Laurel City & Starfall Lake'),tasks.join('\n'),choices,
    L('行跡　／　青色所在區　金點已造訪　◆ 目標','ATLAS   /   CYAN · HERE     GOLD · VISITED   ◆ GOAL')+(choice?L('　① 支線','   ① ERRAND'):''));
  $('#text').insertAdjacentHTML('beforebegin','<div id="atlas">'+layout+'<svg viewBox="0 0 370 222" role="img" aria-label="'+nodes[current][2]+'"><path fill="#17384c" d="M269 4 Q238 27 296 60 T348 149 L370 151 V4Z"/><g stroke-width="2" fill="none">'+path+'</g>'+stops+pins.map(pin).join('')+'<path fill="#d9c39a" d="M34 28l-7 17 7-4 7 4Z"/><text x="29" y="22" fill="#d9c39a">N</text></svg></div>');
  // After a toggle, stay on the same errand so the arrow keys continue from it.
  // In a short window the card scrolls, so let the focused button come into view.
  const at=notes.errands.findIndex(e=>e.id===focus);
  if(at>=0)$('#answers').children[choices.length-toggles.length+at]?.focus();
}
