import {WILD} from './fauna.js';
import {CRITTERS} from './critters.js';
export const gardens=[
 ['金穗蝶圃','蜜金翅蝶在穗尖和小白花間輪流落腳。','夜螢貼著穀穗閃起，風把花粉吹向街邊。','這籃新穗，別把蝶卵也篩走了。','放心，靠花圃那一排我留著。',0xffc02e,0xffefb0],
 ['風丘葦塘','青翅蝶沿水邊飛，遇風就藏到蘆葦背後。','葦叢裡的螢光映著青白色的小花。','帆布先別掛，風把葦絮吹過來了。','我先把背風那一面捲好。',0x5cf1ec,0xccffed],
 ['赤轍石楠坡','赤翅蝶繞著紅石楠飛，車聲近了就散開。','暖色光點沿著輪印上方緩慢起伏。','這根輻條有裂紋，得換掉。','車停在花坡外，沒壓著苗。',0xff6936,0xff9673],
 ['灰窯暖石床','橙蝶在溫熱的磚縫上方曬翅。','窯火暗下來，花心旁的微光才看得清。','第一爐好了，拿布接著。','留兩個給夜班添柴的人。',0xff882a,0xffc45c],
 ['霧隘岩菊臺','紫翅蝶順著石階找背風的岩菊。','冷白螢火從疊石之間慢慢升起。','這圈繩上的結，摸得出來嗎？','摸得到。起霧也能沿它回來。',0xc4a2ff,0xded2ff],
 ['螢林月蕈池','薄荷色的翅膀穿過高低交錯的蕈傘。','螢群繞著月蕈，亮過一輪又躲進葉底。','這盆苗先擱在暗處吧。','我把燈挪開，讓螢群自己找路。',0x4bfada,0x91ffef],
 ['礦井藍晶灘','鈷藍蝶偏愛銅礦邊緣的細小白花。','礦晶不會移動，會眨眼的是井口的螢。','細砂這一盤，要單獨記重。','記好了，等井口的空斗回來。',0x469fff,0xa4deff],
 ['高台留種園','白金蝶掠過種穗，驚起後會繞回花叢。','螢光在風裡聚散，像散落的種子。','紅封和藍封都看清楚了？','藍封留種，放在最上面。',0xffe28b,0xfff4c1]
];
export function gardenMark(i){
 return {kind:'garden',id:'garden-'+i,name:gardens[i][0],x:2.78,z:126}
}
export function observe(w){
 const m=gardenMark(w.i),night=w.g.W.night>.45,key=m.id+(night?'-night':'-day');
 const first=!w.s.marks[key];w.s.marks[key]=1;
 const tracked=w.s.track===m.id;
 if(tracked)w.s.track='';
 if(first||tracked)w.save();
 w.talk(m.name+' · '+(night?'夜':'晝'),[gardens[w.i][night?2:1]+(first?'　已記入行旅簿。':'')])
}
// 高原上的六種野外怪和三種動物：遇過才寫得出來
export function wildNotes(g,h){
 const K=g.kills,b=g.tales.heard.critter|0;
 return [h('h3',{},'高原上的'),...Object.entries(WILD).map(([id,w])=>h('article',{cls:'gardenNote'},h('strong',{},w.zh),K[id]?[h('p',{},'住在'+w.home+'。'+w.habit),h('p',{},'吃：'+w.diet),h('p',{},'怎麼打：'+w.weak+'　已擊倒 '+K[id])]:h('p',{},'還沒交過手。'))),
  ...CRITTERS.map((c,i)=>h('article',{cls:'gardenNote'},h('strong',{},c.zh),b>>i&1?[h('p',{},c.habit),h('p',{},'在哪裡：'+c.home+'　吃：'+c.diet)]:h('p',{},'還沒靠近看過。')))]
}
export function fieldNotes(ui,h,btn,routes){
 const w=ui.G.crossing;
 const count=gardens.reduce((v,_,i)=>v+['-day','-night'].filter(s=>w.s.marks[gardenMark(i).id+s]===1).length,0);
 return [h('div',{cls:'routeRow'},h('strong',{},'生態觀察　'+count+' / 16'),btn('回行旅簿',()=>ui.open('album'))),
 h('p',{cls:'routeTip'},'到市集對面的花圃觀察。找掌櫃切換早市與夜市，記下不同的景象。'),
 ...gardens.map(([name,day,night],i)=>{
  const m=gardenMark(i),here=i===w.i;
  return h('article',{cls:'gardenNote'},h('strong',{},routes[i].n+' · '+name),
   h('p',{},'晝　'+(w.s.marks[m.id+'-day']?day:'尚未觀察')),
   h('p',{},'夜　'+(w.s.marks[m.id+'-night']?night:'尚未觀察')),
   ...(w.s.marks[m.id+'-day']&&w.s.marks[m.id+'-night']?[h('p',{},'觀察完成，去對街聽聽兩位居民的近況。')]:[]),
   btn(here?'追蹤花圃':'前往'+name,()=>here?w.track(m):w.go({...routes[i],track:m.id})))
 }),...wildNotes(ui.G,h)]
}
