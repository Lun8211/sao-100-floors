// Herbs, herb potions, recipe books, the herbalist and the herb cards of the board: floors/floor-024/items/herbs.md, npcs/herbalist.md and
// quests/herb-quests.md. Places are in map metres. All numbers are provisional. No DOM and no Three.js here.
export const reach = 1.5, seconds = 2; // metres and seconds of one gathering

// `hours` is the window in which the plant can be picked (null: always). `respawn` is in minutes. `price` is the table price of the herb,
// `sell` and `stock` what the herbalist asks for it and keeps. `area` is the ground the spots lie on.
export const herbs = {
  'herb-white-seam':{name:'白縫葉',area:'causeway',label:'蘆葦長堤西緣',respawn:30,rarity:'common',price:5,sell:10,stock:6,hours:null,
    spots:[[-1.7,135],[-1.7,155],[-1.7,175]]},
  'herb-ladle-lily':{name:'杓心蓮',area:'reed',label:'蘆葦淺灘南端',respawn:40,rarity:'common',price:8,sell:16,stock:4,hours:null,
    spots:[[-20.5,1455.4],[-22.8,1453.2],[-20,1461.6]]},
  'herb-knot-sedge':{name:'結繩莎',area:'reed',label:'蘆葦淺灘西側',respawn:60,rarity:'uncommon',price:6,sell:12,stock:3,hours:null,
    spots:[[-37.5,1459.8],[-36,1464.4]]},
  'herb-grit-fern':{name:'砂齒蕨',area:'sunken',label:'沉沒舊城引水渠步道',respawn:80,rarity:'uncommon',price:10,sell:20,stock:2,hours:null,
    spots:[[1017.6,1868],[1018.1,1863.5]]},
  'herb-blue-cup':{name:'藍盞草',area:'sunken',label:'沉沒舊城屋簷下',respawn:90,rarity:'uncommon',price:16,sell:32,stock:2,hours:null,low:true,
    spots:[[1054.5,1870.4],[1057.4,1870.4]]},
  'herb-moon-eye':{name:'月眼芹',area:'mist',label:'霧隱群島高架橋落地處',respawn:120,rarity:'rare',price:32,sell:64,stock:1,hours:[17,5],
    spots:[[1819.5,948.5]]},
  'herb-sail-knotweed':{name:'風帆蓼',area:'mist',label:'霧隱群島屋頂棧道坡腳',respawn:90,rarity:'uncommon',price:14,sell:28,stock:2,hours:null,
    spots:[[1842.5,955.3],[1843,954]]}
};
export const herbIds = Object.keys(herbs);
export const areas = {causeway:'蘆葦長堤',reed:'蘆葦淺灘',sunken:'沉沒舊城',mist:'霧隱群島'};

// The pieces for the bag. Herbs are materials, potions consumables and the books key pieces.
export const items = {
  ...Object.fromEntries(herbIds.map(id => [id,[herbs[id].name,'material']])),
  'potion-antidote':['解毒藥','consumable'],'potion-clot':['止血藥','consumable'],'potion-limber':['舒筋藥','consumable'],'potion-alert':['醒神藥','consumable'],
  'potion-attack':['強攻藥','consumable'],'potion-guard':['固守藥','consumable'],'potion-pace':['輕步藥','consumable'],'potion-warm':['抗寒藥','consumable'],
  'potion-night':['夜光藥','consumable'],
  'recipe-potion':['回復藥水配方書','key'],'recipe-potion-rich':['濃縮回復藥水配方書','key'],'recipe-gear':['鋪料草藥手冊','key']
};
// What drinking does. Cures need the ailment, buffs have a group of their own (30 s), cures 15 s. `pct` is the size of a buff, in whole.
const cure = (name, price, cures, text, extra = {}) => ({name,price,kind:'cure',cures,cooldown:15,group:'cure',text:text+'；同類藥水共用 15 秒冷卻，沒有對應異常時不消耗',...extra});
const buff = (name, price, id, seconds, text, extra = {}) => ({name,price,kind:'buff',buff:id,seconds,cooldown:30,group:'buff',text:text+'；強化藥水共用 30 秒冷卻，同類效果不疊加',...extra});
export const consumables = {
  'potion-antidote':cure('解毒藥',75,['poison'],'解除中毒'),
  'potion-clot':cure('止血藥',65,['bleed'],'解除出血'),
  'potion-limber':cure('舒筋藥',75,['slow'],'解除緩速'),
  'potion-alert':cure('醒神藥',150,['stun'],'解除暈眩，並在 8 秒內不會再暈',{immune:8}),
  'potion-attack':buff('強攻藥',120,'attack',60,'60 秒內物理傷害 +5%',{pct:.05}),
  'potion-guard':buff('固守藥',105,'guard',60,'60 秒內受到的物理傷害 -5%',{pct:.05}),
  'potion-pace':buff('輕步藥',85,'pace',90,'90 秒內移動速度 +8%，緩速仍會生效',{pct:.08}),
  'potion-warm':buff('抗寒藥',100,'warm',300,'300 秒內減輕冬夜的畫面寒氣，只在冬季活動期間有效',{winter:true}),
  'potion-night':buff('夜光藥',160,'night',180,'180 秒內夜間近處看得更清楚，只在夜間有效',{night:true})
};
export const books = {
  'recipe-potion':{name:'回復藥水配方書',price:300,discount:{potion:10},text:'地圖標出白縫葉與杓心蓮的位置；代調回復藥水工錢 -10 Col'},
  'recipe-potion-rich':{name:'濃縮回復藥水配方書',price:600,discount:{potion_strong:10},text:'地圖標出藍盞草與月眼芹的位置；代調濃縮回復藥水工錢 -10 Col'},
  'recipe-gear':{name:'鋪料草藥手冊',price:400,discount:{},text:'地圖標出結繩莎、砂齒蕨與風帆蓼的位置，並指向工坊的草藥配方'}
};
// The herb spots a book puts on the map.
export const marks = {'recipe-potion':['herb-white-seam','herb-ladle-lily'],'recipe-potion-rich':['herb-blue-cup','herb-moon-eye'],'recipe-gear':['herb-knot-sedge','herb-grit-fern','herb-sail-knotweed']};

// The potions the herbalist sells, with the price and the stock a day (restock at 06:00).
export const potions = {'potion':[90,3],'potion-rich':[160,1],'potion-antidote':[75,2],'potion-clot':[65,2],'potion-limber':[75,2],'potion-alert':[150,1],
  'potion-attack':[120,2],'potion-guard':[105,2],'potion-pace':[85,2],'potion-warm':[100,2],'potion-night':[160,1]};
// Which brewed recipe gives which piece.
export const product = {potion:'potion',potion_strong:'potion-rich',antidote:'potion-antidote',styptic:'potion-clot',limber:'potion-limber',alert:'potion-alert',
  strength:'potion-attack',guard:'potion-guard',swift:'potion-pace',warm:'potion-warm',glow:'potion-night'};

// 葛芸 and her cart. The cart stands in the clearing of slot-north (a 12 × 10 m lot), south of the houses and east of the lamps by the gate.
// Circles the walker cannot enter: the cart (herb_cart.glb) is a block 2.3 × 1.2 m, two circles cover it.
export const cartBlockers = () => { const [x,y] = herbalist.cart.at, [w,d] = herbalist.cart.size, r = d/2+.05; return [-1,1].map(s => ({center:[x+s*(w/2-r),y],radius:r})); };
export const herbalist = {
  name:'葛芸',center:[-30,100.2],reach:1.9,label:'和葛芸交談',cart:{at:[-30,102.2],size:[2.3,1.2],yaw:0,file:'./herb_cart.glb',shift:-.24},keeper:{at:[-30,103.6],yaw:Math.PI,file:'./folk_herbalist.glb'},
  // Hours: sells and brews 06–22, buys 06–17 (morning at the table price, noon at 45% of the base).
  hours:[6,22],buying:[6,17],morning:[6,10],restock:6,budget:200,noon:.45,
  lines:{morning:'「葉面還帶著露，這時候收的草最好。」',noon:'「日頭上來，草就乏了，收的價錢自然低一些。」',night:'「這個時候只賣不收，藥草熬夜也會累。」',
    mist:'「霧隱群島的月眼芹，只在夜裡開花，找背風的石頭旁。」',
    way:'「白縫葉在長堤西緣，杓心蓮在淺灘南端的石階旁；結繩莎要走到西側，小心狼；砂齒蕨和藍盞草在沉沒舊城。」'}
};
export const buyPrice = (id, hours) => herbs[id] && hours >= herbalist.buying[0] && hours < herbalist.buying[1]
  ? (hours < herbalist.morning[1] ? herbs[id].price : Math.floor(herbs[id].price*2*herbalist.noon)) : 0;

// The five commissions. They sit in the board's `collect` kind and ask for a plant picked by the player after the card was taken.
// `at` limits where, `night` and `low` when the plant was picked.
export const cards = {
  'herb-white-seam':{giver:'tangli',title:'一葉兩道白',ask:'摸摸葉尖，缺一小角的才是我要的那種。',goal:'在蘆葦長堤西緣採白縫葉，交到任務板',herb:'herb-white-seam',count:[1,2],
    done:'把兩片葉子合起來，像不像縫好的袋口？',reward:{col:140,item:'wood',n:1}},
  'herb-ladle-lily':{giver:'flower',title:'橙花借個杓',ask:'我的小杓掉進水裡了，想借蓮葉給花苗澆水。',goal:'在蘆葦淺灘南端的石階旁採杓心蓮，交到任務板',herb:'herb-ladle-lily',count:[1,2],
    done:'剛好一葉水，泥也沒沖散。',reward:{col:170,item:'silver',n:1}},
  'herb-knot-sedge':{giver:'mender',title:'狼繞過的草叢',ask:'等狼群繞到另一頭再下手，我要的是草，別跟牠們硬碰。',goal:'在蘆葦淺灘西側指定點採結繩莎，無須擊敗狼',herb:'herb-knot-sedge',count:[1,1],
    done:'這節裡的黏汁夠我補好網邊了。',reward:{col:230,item:'iron',n:1}},
  'herb-blue-cup':{giver:'tangli',title:'退到白線下',ask:'屋簷下有排小藍盞，水退了才看得見花口。',goal:'在沉沒舊城退水時採藍盞草，水位回升後仍可交',herb:'herb-blue-cup',count:[1,1],low:true,
    done:'看，花稜上還卡著一粒屋瓦屑。',reward:{col:260,item:'silver',n:1}},
  'herb-moon-eye':{giver:'tangli',title:'夜裡睜開的眼',ask:'只摘一株，讓明晚經過的人也認得那圈白花。',goal:'在霧隱群島夜間花開時採月眼芹，購買的草不算',herb:'herb-moon-eye',count:[1,1],night:true,
    done:'把燈挪開，花上的亮圈就跟著移了。',reward:{col:280,item:'wood',n:1}}
};
export const giverOf = {tangli:{name:'藥師棠梨',center:[-100.6,40.6],reach:2.6,area:'帕納雷澤市集'}};
