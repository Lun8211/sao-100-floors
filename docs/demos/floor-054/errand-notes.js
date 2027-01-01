// ai_assisted: true · human_reviewed: true · MIT
// Read-only notes for the optional errands drawn on the atlas. Every string is
// a [中文, English] pair so that the notes can be checked without a page.
// Nothing here writes a flag, a save key or a reward. The only inputs are the
// existing journal (has, world) and what the scene in front of the player shows.

// Where a stop is, as the atlas distinguishes it. `at` is in the 370 × 222 map.
export const KINDS=Object.freeze({
  indoor:['室內','Indoors'],front:['店外','Shopfront'],street:['主街','Main street'],
  wild:['野外','Wilds'],shore:['湖岸','Lakeshore']
});
const spot=(node,kind,at,zh,en)=>Object.freeze({node,kind,at:Object.freeze(at),name:Object.freeze([zh,en])});
export const SPOTS=Object.freeze({
  counter:spot('shop','indoor',[38,208],'花冠鋪櫃檯','Florist counter'),
  rack:spot('shop','indoor',[38,208],'櫃檯旁的高架','Tall rack by the counter'),
  workbench:spot('shop','indoor',[22,194],'花冠鋪編花檯','Florist workbench'),
  shuoDoor:spot('town','front',[88,202],'花冠鋪門外','Outside the florist'),
  pair:spot('town','front',[88,202],'花冠鋪門外，朔姨北側','Outside the florist, north of Shuo'),
  stall:spot('town','street',[183,170],'桂花攤','Flower stall'),
  lantern:spot('north','street',[183,147],'北門內的掛燈亭','Lantern stand inside the gate'),
  handover:spot('north','street',[183,147],'北門內側','Inside the north gate'),
  path:spot('north','street',[166,137],'北門西側的守燈小徑','Lantern path west of the gate'),
  bench:spot('field','wild',[182,113],'北門外西側石凳','West bench past the gate'),
  net:spot('field','wild',[182,113],'石凳南邊的護網','Net just south of the bench'),
  pegs:spot('field','wild',[198,113],'東側湖畔花庭的木釘架','Peg rack in the east garden'),
  sill:spot('town','front',[278,202],'旅店門外，月牙床牌下','Outside the inn, under the crescent sign'),
  shutters:spot('inn','indoor',[336,198],'旅店門邊的南窗','South window by the inn door'),
  innDesk:spot('inn','indoor',[336,198],'餘溫旅店櫃檯','Inn counter'),
  pier:spot('lake','shore',[334,130],'星降湖釣台','Starfall Lake pier')
});

const PEOPLE={shuo:['朔姨','Shuo'],hemo:['禾沫','Hemo'],baicen:['柏岑','Baicen']};
const LABELS={coat:['長衣','Coat'],glove:['手套','Glove'],sheet:['床單','Sheet'],moons:['雙月','Moons'],lake:['星降湖','Lake']};
const AT_SHUO=['花冠鋪店裡或門外','the florist, indoors or at her door'];
const stop=(spots,deed,who,place)=>({spots,deed,who,place});

function coat(has,split){
  const id='coat',label=LABELS.coat;
  if(has('shared')||split){
    const open=has('sample');
    return {id,label,group:'revisit',stage:split?'split':'shared',
      stops:split?[stop(['handover']),stop(['pair']),stop(['innDesk'])]:[stop(['handover']),stop(['path'])],
      text:split?['短披肩。回北門內側看兩人並肩同行，平時兩人改站花冠鋪門外。旅店每晚 2,100 Col，守燈小徑不開',
        'Two capes. Watch them walk together inside the north gate. They now stand outside the florist. Rooms are 2,100 Col. The lantern path stays closed']:
        ['輪穿。回北門內側看兩人交班。守燈小徑'+(open?'在北門西側，可通塔口':'要等花冠門打開')+'。旅店仍是 2,400 Col',
         'Shared. Watch the handover inside the north gate. The lantern path '+(open?'west of the gate leads up to the gallery':'opens once the Laurel Arch is open')+'. Rooms stay 2,400 Col']};
  }
  const hemo=stop(['stall'],['早班試袖','fit the cuff (morning)'],'hemo',['桂花攤','the flower stall']);
  const bai=stop(['lantern'],['午後試袖','fit the cuff (afternoon)'],'baicen',['掛燈亭','the lantern stand']);
  if(!has('receipt'))return {id,label,group:'fresh',stage:'offer',
    stops:[stop(['shuoDoor','counter'],['談長衣','ask about the coat'],'shuo',AT_SHUO)],
    text:['在花冠鋪找朔姨，店裡或門外都能談','Find Shuo at the florist, inside or at her door']};
  const short=has('short'),long=has('long');
  if(short&&long)return {id,label,group:'active',stage:'tickets',
    stops:[stop(['shuoDoor','counter'],['交票','return the tickets'],'shuo',AT_SHUO)],
    text:['兩邊袖口都對過了，回花冠鋪找朔姨交票','Both cuffs checked. Return the tickets to Shuo at the florist']};
  if(short)return {id,label,group:'active',stage:'baicen',stops:[bai],
    text:['禾沫試好了。剩掛燈亭的柏岑（午後）','Hemo is done. Baicen at the lantern stand is left (afternoon)']};
  if(long)return {id,label,group:'active',stage:'hemo',stops:[hemo],
    text:['柏岑試好了。剩桂花攤的禾沫（早班）','Baicen is done. Hemo at the flower stall is left (morning)']};
  return {id,label,group:'active',stage:'both',stops:[hemo,bai],
    text:['桂花攤找禾沫（早班）、掛燈亭找柏岑（午後），先去哪邊都行',
      'Hemo at the flower stall (morning) and Baicen at the lantern stand (afternoon), in either order']};
}

function glove(has){
  const id='glove',label=LABELS.glove;
  if(has('pocket'))return {id,label,group:'revisit',stage:'rack',stops:[stop(['rack'])],
    text:['進花冠鋪，看櫃檯旁高架上的兩只布兜','Inside the florist: look at the two pockets on the tall rack by the counter']};
  if(has('lining'))return {id,label,group:'active',stage:'sample',
    stops:[stop(['shuoDoor','counter'],['交口袋樣片','deliver the pocket sample'],'shuo',AT_SHUO)],
    text:['樣片在手，還沒交。拿給朔姨，花冠鋪店裡或門外都行','You hold the sample. It is not delivered yet. Show it to Shuo, inside the florist or at her door']};
  return {id,label,group:'fresh',stage:'pegs',stops:[stop(['pegs'])],
    text:['出北門靠右，野外東側湖畔花庭的木釘架試戴手套','Right past the gate: try the gloves at the peg rack in the lakeside garden, east of the cliff path']};
}

// `snagged` is true or false only while the outdoor scene is the one loaded.
// Anything else means the line is out of sight, so no state is claimed.
function sheet(has,world,split,snagged){
  const id='sheet',label=LABELS.sheet;
  if(has('sheet'))return {id,label,group:'revisit',stage:'listen',stops:[stop(['shutters'])],
    text:['進餘溫旅店，在門邊的南窗按 F，可以再聽一次','Inside the Afterglow Inn: press F at the south window by the door to listen again']};
  if(has('folded'))return {id,label,group:'active',stage:'latch',
    stops:[stop([split?'pair':'stall'],['交還木栓','return the latch'],'hemo',split?['花冠鋪門外','the florist’s door']:['桂花攤','the flower stall'])],
    text:split?['窗框墊好了，木栓還在手上。交還花冠鋪門外的禾沫','The frame is padded and you still hold the latch. Return it to Hemo outside the florist']:
      ['窗框墊好了，木栓還在手上。交還桂花攤的禾沫','The frame is padded and you still hold the latch. Return it to Hemo at the flower stall']};
  if(world.laundry)return {id,label,group:'active',stage:'window',stops:[stop(['sill'])],
    text:['床單在手。送到餘溫旅店店外的南窗下：門口往北幾步、月牙床牌底下，不必進門',
      'You carry the sheet. Deliver it from the street to the inn’s south window: a few steps north of the door, under the crescent sign. No need to go in']};
  if(snagged===true)return {id,label,group:'active',stage:'net',stops:[stop(['net'])],
    text:['床單掛在護網上。從石凳往北門退兩步，靠近護網取回，再回石凳重試',
      'The sheet is on the net. Step two paces back toward the gate, retrieve it by the net, then try again at the bench']};
  if(snagged===false)return {id,label,group:'fresh',stage:'bench',stops:[stop(['bench'])],
    text:['出北門後靠左，西側石凳邊拆下雙摺床單','Left past the gate: unclip the last sheet by the west bench']};
  return {id,label,group:'fresh',stage:'bench-unseen',stops:[stop(['bench'])],
    text:['出北門後靠左，到西側石凳邊找雙摺床單。這裡看不到曬架，現況到場再確認',
      'Left past the gate: look for the last sheet by the west bench. The line is out of sight from here, so check it on arrival']};
}

// Nothing about the drawing before the first dance, and no answer before the glint.
function moons(has,world){
  const id='moons',label=LABELS.moons;
  if(!world.firstDance)return null;
  if(has('moons'))return {id,label,group:'revisit',stage:'prints',stops:[stop(['workbench']),stop(['counter'])],
    text:['畫上多了一雙小腳印。回花冠鋪編花檯再翻畫，也和櫃檯的朔姨聊聊','Little prints on the drawing. Look at it again on the florist’s workbench and talk to Shuo at the counter']};
  if(has('glint'))return {id,label,group:'active',stage:'glint',stops:[stop(['pier'])],
    text:['回星降湖釣台，按 C 往身後看','Back at the pier, press C to look behind you']};
  if(has('sketch'))return {id,label,group:'active',stage:'sketch',stops:[stop(['pier'])],
    text:['到星降湖釣台提起空鉤，沿著倒影望去','At the Starfall Lake pier, lift the empty hook and look out over the water']};
  return {id,label,group:'fresh',stage:'ticket',stops:[stop(['workbench'])],
    text:['進花冠鋪，細看編花檯上的半張取票','Inside the florist: inspect the claim ticket on the workbench']};
}

// journal: {has, world}. scene: {snagged?: boolean, lake?: boolean}.
// Returns the errands in a fixed order plus the lines the atlas prints.
export function errandNotes(journal,scene={}){
  const {has}=journal,world=journal.world||{},split=has('split');
  const errands=[coat(has,split),glove(has),sheet(has,world,split,scene.snagged),moons(has,world)].filter(Boolean);
  const pending=errands.filter(e=>e.group!=='revisit');
  const lines=[];
  // Two errands waiting on the same person share one line, as they share one visit.
  let joined=null;
  for(const who of ['hemo','shuo']){
    const at=pending.map(e=>[e,e.stops.find(s=>s.who===who)]).filter(([,s])=>s);
    if(at.length<2)continue;
    const [[a,s],[b,u]]=at;
    joined=[a.id,b.id];
    lines.push({group:'active',ids:joined,label:[a.label[0]+'＋'+b.label[0],a.label[1]+' + '+b.label[1]],
      text:[s.place[0]+'找'+PEOPLE[who][0]+'，兩件一起辦：'+s.deed[0]+'、'+u.deed[0]+'，先後隨意',
        PEOPLE[who][1]+' ('+s.place[1]+'), two errands in one visit: '+s.deed[1]+', '+u.deed[1]+', in either order']});
    for(const e of [a,b])for(const rest of e.stops.filter(x=>x.who&&x.who!==who))
      lines.push({group:'active',ids:[e.id],label:e.label,
        text:['也可以先到'+rest.place[0]+'找'+PEOPLE[rest.who][0]+'：'+rest.deed[0],
          'Or go first to '+PEOPLE[rest.who][1]+' ('+rest.place[1]+'): '+rest.deed[1]]});
    break;
  }
  for(const group of ['active','fresh','revisit'])
    for(const e of errands)if(e.group===group&&!joined?.includes(e.id))
      lines.push({group,ids:[e.id],label:e.label,text:e.text});
  if(scene.lake)lines.push({group:'revisit',ids:['lake'],label:LABELS.lake,
    text:['空鉤觀鯨／拋竿釣魚','Whale watch / Cast a line']});
  const order={active:0,fresh:1,revisit:2};
  lines.sort((a,b)=>order[a.group]-order[b.group]);
  return {errands,lines};
}

// The distinct places of one errand, numbered in the order they are listed.
export function errandSpots(errand){
  const seen=[];
  for(const s of errand?.stops||[])for(const id of s.spots)if(!seen.includes(id))seen.push(id);
  return seen.map((id,i)=>({id,n:i+1,...SPOTS[id]}));
}
