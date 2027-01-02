// 各處的店：同一樣東西，產地便宜、遠的地方貴；玩家做過的事會讓價錢跟著動，每一筆都說得出理由。
// sell 是店裡賣的素材，buy 是店裡收的，meal 是現做的餐點（一次只有一份在作用，十五分鐘）。
import {MAT} from './data.js';
import {seas} from './routes.js';
export const meals={
 porridge:{zh:'稠麥粥',en:'Thick Rye Porridge',k:'full',fx:'體力上限多 8%'},
 skewer:{zh:'炭烤麥穗串',en:'Charred Rye Skewer',k:'keen',fx:'攻擊多 6%'},
 loaf:{zh:'半斗麵包',en:'Halfhopper Loaf',k:'firm',fx:'受到的傷害少 8%'},
 broth:{zh:'河蚌麥湯',en:'River Clam Broth',k:'wind',fx:'耐力回復快兩成'},
 pie:{zh:'騾夫鹹派',en:'Muleteer’s Pie',k:'firm',fx:'受到的傷害少 8%'},
 tea:{zh:'薄荷糙麥茶',en:'Mint Barley Tea',k:'wind',fx:'耐力回復快兩成'},
 ember:{zh:'夜班烤餅',en:'Night-Shift Flatbread',k:'keen',fx:'攻擊多 6%'},
 pancake:{zh:'秤心煎餅',en:'Pivot Pancake',k:'full',fx:'體力上限多 8%'},
 smoked:{zh:'灰燻鴨',en:'Ash-Smoked Duck',k:'keen',fx:'攻擊多 6%'}
};
export const LAST=900;
export const BASE={pot:400,tooth:150,shell:170,iron:240,awn:70,gum:110,ore:180,bed:80,porridge:120,skewer:90,loaf:100,broth:130,pie:140,tea:80,ember:110,pancake:120,smoked:150};
// 世界的改變怎麼影響價錢。[什麼情況, 倍率, 原因]，照順序找第一個符合的
export const RULES={
 pot:[[f=>f.mortar,.8,'石臼坪的方子傳開了，藥材不再浪費'],[f=>f.end==='seed',.9,'種子趕上了雨，藥草長得比往年早']],
 loaf:[[f=>f.half===true,1.2,'半斗村改用足秤，一斗少做兩個麵包'],[f=>f.end==='bread',.85,'麵粉先到了，窯口不用省著烤'],[f=>f.half===false,.9,'斗口還是寬一指，多出來的照樣不賣你貴']],
 porridge:[[f=>f.stove,.8,'公灶的鍋夠稠，粥不用搶'],[f=>f.cable,1.2,'最後一袋上了纜車，鍋裡的麥要省著放']],
 skewer:[[f=>f.sheaf==='doll',.9,'灶上掛了麥稈娃娃，大家說火比較好']],
 iron:[[f=>f.toll==='wheel',.8,'空輪集有備輪可以借，鐵料沒那麼急'],[f=>f.toll==='back',1.1,'過路錢發回去了，車夫都拿來修車'],[f=>f.straw==='forge',.9,'鍛爐重新點火，冷鐵不用從外地拉']],
 ore:[[f=>f.shaft==='seal',1.3,'深井封了最底層，銅砂只剩上層的'],[f=>f.shaft==='dig',.75,'井又往下挖了一層，銅砂多到斗裝不下']],
 broth:[[f=>f.spring==='flow',.8,'乾溪有水了，蚌不用走到河邊撈'],[f=>f.spring==='marsh',.9,'上游留著蛙塘，水清，蚌也肥']],
 smoked:[[f=>f.spring==='marsh',.85,'濕地留了下來，鴨子今年沒有飛走']],
 pie:[[f=>f.mule,.85,'找到阿灰的名字那天起，馬洛請趕騾子的人少付一點']],
 tea:[[f=>f.lamp8===true,.85,'第八盞燈有人等，茶多煮了一壺']],
 ember:[[f=>f.bellhome===false,.85,'換班敲鈴準時，夜裡的餅不會烤過頭']],
 awn:[[f=>f.weir==='open',.85,'糧堤的舊麥拿出來分了，麥稈多得是']],
 bed:[[f=>f.stove,.9,'昨晚大家都吃飽了才睡，佩兒少洗兩床被子']]
};
export function price(g,id,cut=1,f=g.tales.facts()){const r=(RULES[id]||[]).find(([t])=>t(f)),base=Math.round(BASE[id]*cut/5)*5;return r?{col:Math.round(base*r[1]/5)*5,base,why:r[2]}:{col:base,base,why:''}}
export const offer=(id,cut=1)=>Math.round(BASE[id]*.34*cut/5)*5;
export const goods=Object.keys(RULES);
// 有貨架的店。id 是居民代號；r0–r7 是八區的補給舖，town 是尼洛的帳桌
export const stalls={
 town:{zh:'尼洛的帳桌',en:'Nilo’s Ledger Desk',note:'什麼都記帳，什麼都不賒帳。',pot:1,gear:1,sell:['awn','gum'],buy:['tooth','shell']},
 garnet:{zh:'嘉妮的烤穗攤',en:'Garnet’s Skewer Stand',note:'穗子要烤到會跳，跳一下才翻面。',meal:['skewer','porridge'],sell:['awn'],buy:['awn']},
 iris:{zh:'半斗麵包舖',en:'Halfhopper Bakery',note:'一斗做幾個，外面的木牌寫得很清楚。',meal:['loaf'],sell:[],buy:['awn'],cut:.9},
 wren:{zh:'水尺灣撈貨棚',en:'Gauge Bend Salvage',note:'撈上來的東西晾乾了才賣，濕的算你撿到的。',meal:['broth'],sell:['shell','ore'],buy:['gum']},
 marrow:{zh:'空輪集修輪棚',en:'Idlewheel Repairs',note:'輪子修好先讓騾子試。牠點頭才算錢。',meal:['pie'],sell:['iron','gum'],buy:['tooth','shell'],cut:.95},
 oba:{zh:'石臼坪藥磨',en:'Mortar Flat Apothecary',note:'苦的收錢，更苦的不收錢。',pot:1,meal:['tea'],sell:['gum'],buy:['awn','gum'],cut:.85},
 quill:{zh:'熄燈坡夜攤',en:'Lamp-Out Night Stall',note:'只在夜裡開。看不清楚貨就先摸一摸。',meal:['tea'],sell:['tooth','shell','gum'],buy:['ore'],night:1},
 brannoc:{zh:'銅鈴寮鈴舖',en:'Bell Shed Foundry',note:'鈴不零賣。零件可以。',meal:['ember'],sell:['ore','iron'],buy:['ore','iron'],cut:.9},
 fenn:{zh:'秤心集正中攤',en:'The Dead-Centre Stall',note:'離哪裡都一樣遠，所以每樣都賣一點。',pot:1,meal:['pancake'],sell:['awn','gum','iron'],buy:['tooth','shell','awn'],cut:1.1},
 sill:{zh:'落水口撈麥棚',en:'Tailwater Gleaners',note:'水裡撈起來的麥，曬三天，一樣是麥。',meal:['porridge','broth'],sell:['awn','shell'],buy:['gum'],cut:.95},
 r0:{zh:'金穗外倉補給舖',en:'Amber Stores Supplies',note:'麩餅放三天還是一樣不好吃，很可靠。',pot:1,meal:['loaf'],sell:['awn','tooth'],buy:['shell']},
 r1:{zh:'雙翼風丘帆具舖',en:'Twin Sails Chandlery',note:'帆油不能喝，每個月都有人問。',pot:1,meal:['broth'],sell:['gum','awn'],buy:['iron'],cut:.95},
 r2:{zh:'赤轍驛道車料舖',en:'Redwheel Cart Parts',note:'補釘論支賣，鹽塊舔一口不收錢。',pot:1,meal:['pie'],sell:['iron','shell'],buy:['tooth','gum']},
 r3:{zh:'煙瓦舊窯窯貨舖',en:'Kiln Row Wares',note:'夜裡買東西請敲罐子，不要喊。',pot:1,meal:['loaf','smoked'],sell:['ore','shell'],buy:['awn'],cut:.95},
 r4:{zh:'落石隘口繩結舖',en:'Shale Pass Knots',note:'繩結現打，你說個數。',pot:1,meal:['tea'],sell:['gum','iron'],buy:['ore']},
 r5:{zh:'螢麥林場燈料舖',en:'Firefly Grove Lamp Goods',note:'這裡不點燈。錢自己放，找零自己拿。',pot:1,meal:['ember'],sell:['gum','shell'],buy:['tooth','iron'],cut:.95},
 r6:{zh:'銅斗深井礦工舖',en:'Copper Hollow Mine Shop',note:'手套只賣右手，左手的大家都留著舊的。',pot:1,meal:['ember'],sell:['ore','iron'],buy:['shell','gum'],cut:.85},
 r7:{zh:'歸穗高台種子舖',en:'Harvest Crown Seed Shop',note:'零錢會飛，用秤砣壓著。',pot:1,meal:['porridge'],sell:['awn','gum','tooth'],buy:['ore','iron'],cut:1.05}
};
export function eat(g,id){const m=meals[id],P=g.p;P.buff={k:m.k,id,t:g.playT+LAST};const r=P.hp/P.max;P.max=P.full();P.hp=Math.min(P.max,P.max*r+P.max*.25);g.snd.play('drink');g.ui.toast('吃了'+m.zh+'　十五分鐘內'+m.fx,3.6)}
// 店面：左邊買，右邊賣。店主一句話、價錢、漲跌的原因都在同一張紙上
export function stallPage(ui,h,id){
 const g=ui.G,P=g.p,S=stalls[id],f=g.tales.facts(),cut=S.cut||1,again=()=>{g.ui.cash?.(g);g.save();ui.open('stall')};
 const row=(n,note,q,ok,fn)=>{const b=h('button',{on:()=>{if(P.col<q.col)return;P.col-=q.col;fn();g.snd.play('get');again()}},n,h('small',{},note+'　'+q.col+' 珂爾'+(q.why?'　'+(q.col<q.base?'↓ ':'↑ ')+q.why:'')));b.disabled=!ok||P.col<q.col;return b};
 const sell=[];if(S.pot){const q=price(g,'pot',cut,f);sell.push(row('回復藥水','回復 42% 體力，身上有 '+P.pot+' 瓶',q,P.pot<12,()=>P.pot++))}
 if(S.gear)sell.push(row(P.cloak?'防風斗篷（已經穿上）':'防風斗篷','陣風推你的力道少六成',{col:1200},!P.cloak,()=>P.cloak=true),row(P.rack?'揹架（已經揹上）':'揹架','扛糧袋時走得更快',{col:1000},!P.rack,()=>P.rack=true));
 for(const k of S.meal||[]){const m=meals[k];sell.push(row(m.zh,'十五分鐘內'+m.fx,price(g,k,cut,f),true,()=>eat(g,k)))}
 for(const k of S.sell)sell.push(row(MAT[k],'身上有 '+P.mat[k],price(g,k,cut,f),P.mat[k]<99,()=>P.mat[k]++));
 const buy=S.buy.map(k=>{const c=offer(k,2-cut),b=h('button',{on:()=>{if(P.mat[k]<1)return;P.mat[k]--;P.col+=c;g.snd.play('get');again()}},'賣掉 '+MAT[k],h('small',{},'身上有 '+P.mat[k]+'　換 '+c+' 珂爾'));b.disabled=P.mat[k]<1;return b});
 return [h('p',{},S.note),h('p',{},'你有 '+P.col.toLocaleString()+' 珂爾。'),h('h3',{},'架上有的'),h('div',{cls:'list'},sell),h('h3',{},'店裡收的'),h('div',{cls:'list'},buy),h('div',{cls:'row'},h('button',{cls:'pri',on:()=>ui.close()},'離開'))]
}
export const shopName=id=>stalls[id].zh+(id[0]==='r'&&id.length===2?'':'');
export {seas};
