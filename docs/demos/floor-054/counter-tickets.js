// MIT · ai_assisted: true · human_reviewed: true
// 054 · 十七號長衣的交班盤。擺在花冠鋪東側工作檯的東南角，斜面朝門口。
// 只讀 has('receipt'|'short'|'long'|'shared'|'split')，不寫旗標、不加碰撞、互動點、光源或材質，不取亂數。
// 接線（venues.js，由整合者）：updates.push(paperStand(group)); 之後
//   updates.push(counterTickets(group,mats,batch,{block,orb}).update);
// 盤身併進室內主批次。隨進度變的擺設每個狀態各一組 mat／metal，一次只顯示一組。
import * as T from 'three';

const {sin,cos}=Math;
const brown=0x604030, oak=0x975633, brass=0xd5964b, gold=0xf5c35b, ivory=0xffe4ad, fir=0x16433f, wine=0x882f3b;
const felt=0x5a2a36, mint=0xcfe6d2, ink=0x2b1d22, wool=0x247169, shade=0x154644, lining=0x772f46,
  pollen=0xf2b53a, oil=0x1d1a20, crease=0x62ab9c, steel=0xc3c9cc, crust=0xd28a49;

// 盤面中心（世界座標）、傾角與盤面尺寸。桌面頂 y=.985，東桌範圍 x 1.91–4.71、z −1.82–−.48。
// z 取 −.73：背板後緣（−.969）要留在東桌角花桶最南那片葉尖（z −.981）以南，−.75 時會被穿進 8 mm。
export const desk=Object.freeze({x:4.34,y:1.135,z:-.73,tilt:.5,width:.68,depth:.5});
// 直立背板：正面貼著斜板後緣，由桌面立到 top。三支掛釘在 peg 的高度，u 為相對盤心的東西位置。
export const back=Object.freeze({face:desk.z-desk.depth/2*cos(desk.tilt),table:.985,top:1.36,peg:1.335});
export const pegs=Object.freeze([-.24,0,.24]);
export const STATES=Object.freeze(['neutral','none','ticket','morning','afternoon','both','shared','split']);

// 唯讀狀態。兩種試袖順序都到 both。缺前置或兩個結局並存的舊檔回 neutral（只剩空盤）。
export function handoverState(has){
  const [r,s,l,a,b]=['receipt','short','long','shared','split'].map(k=>!!has(k));
  if(a&&b||!r&&(s||l||a||b)||(a||b)&&!(s&&l))return 'neutral';
  if(!r)return 'none';
  if(a||b)return a?'shared':'split';
  return s?(l?'both':'morning'):l?'afternoon':'ticket';
}

// 局部座標：u 朝東、v 朝門口、h 垂直於面。轉角為面內的 [x,y,z]。
function frame(tools,x,y,z,tilt){
  const c=cos(tilt), s=sin(tilt);
  const at=(u,h,v)=>[x+u,y+h*c-v*s,z+h*s+v*c];
  const turn=(r=[0,0,0])=>[tilt+r[0],r[1],r[2]];
  return {
    part:name=>tools.part?.(name),
    block:(k,col,u,h,v,w,t,d,r)=>tools.block(k,col,...at(u,h,v),w,t,d,turn(r)),
    orb:(k,col,u,h,v,w,t,d,r)=>tools.orb(k,col,...at(u,h,v),w,t,d,turn(r))
  };
}
// 斜盤面：v 沿斜面往下。背板正面：h 朝上，原點在掛釘高度的盤心。
const onTray=tools=>frame(tools,desk.x,desk.y,desk.z,desk.tilt);
const onBack=tools=>frame(tools,desk.x,back.peg,back.face,0);
const spin=(a,du,dv)=>[du*cos(a)+dv*sin(a),dv*cos(a)-du*sin(a)];

// 不隨進度變的盤身：斜板、絨面、邊條、直立背板與三支掛釘。
export function tray(world){
  const b=onTray(world),w=onBack(world);
  b.part('tray');
  b.block('wood',oak,0,-.015,0,desk.width,.03,desk.depth);
  b.block('mat',felt,0,.003,0,desk.width-.04,.008,desk.depth-.04);
  for(const s of [-1,1])b.block('wood',brown,s*(desk.width/2-.007),.012,0,.014,.05,desk.depth);
  b.block('metal',brass,0,.012,desk.depth/2-.007,desk.width,.05,.014);
  w.block('wood',brown,0,(back.table+back.top)/2-back.peg,-.01,desk.width,back.top-back.table,.02);
  for(const u of pegs)w.block('metal',brass,u,0,.015,.016,.016,.03);
}

// 半張衣票。左半寫 1、右半寫 7，拼起來是十七號。薄荷色票身、杉綠邊帶、近外緣一個票孔。
function half(b,u,v,a,seven,worn){
  const out=seven?1:-1, p=(du,h,dv)=>{const [x,z]=spin(a,du,dv);return [u+x,h,v+z]};
  b.part('tickets');
  b.block('mat',mint,u,.012,v,.13,.008,.085,[0,a,0]);
  b.block('mat',fir,...p(out*.058,.0165,0),.012,.002,.085,[0,a,0]);
  if(seven){
    b.block('mat',ink,...p(-.02,.0175,-.022),.04,.003,.011,[0,a,0]);
    b.block('mat',ink,...p(-.016,.0175,.004),.011,.003,.056,[0,a-.42,0]);
  }else b.block('mat',ink,...p(.022,.0175,0),.011,.003,.055,[0,a,0]);
  b.part('tickets:hole');
  b.orb('mat',ink,...p(out*.026,.017,0),worn?.022:.011,.003,.011,[0,a,0]);
}

// 禾沫的早班袖樣：橫放。試過後向外反摺兩道成階，露出裡襯，留兩條平行的桂花染痕。
function morningCuff(b,tested){
  const u=-.165,v=-.105;
  b.part('hemo');
  if(!tested){
    b.block('mat',wool,u,.015,v,.27,.012,.11);
    return;
  }
  b.block('mat',wool,u-.05,.015,v,.17,.012,.11);
  b.block('mat',lining,u+.052,.03,v,.065,.018,.114);
  b.block('mat',shade,u+.069,.047,v,.036,.016,.118);
  b.part('hemo:stains');
  for(const du of [-.101,-.042])b.block('mat',pollen,u+du,.022,v,.02,.003,.108);
}

// 柏岑的午後袖樣：斜放。原本捲成一疊，試過後放下兩摺攤長，肩端一塊油痕、兩道攤平的摺線。
function afternoonSleeve(b,tested){
  const u=.165,v=-.105,a=-.38, p=(du,h,dv)=>{const [x,z]=spin(a,du,dv);return [u+x,h,v+z]};
  b.part('baicen');
  if(!tested){
    b.block('mat',wool,u,.015,v,.15,.012,.1,[0,a,0]);
    b.block('mat',shade,u,.031,v,.105,.02,.1,[0,a,0]);
    b.block('mat',wool,u,.048,v,.06,.016,.1,[0,a,0]);
    return;
  }
  b.block('mat',wool,...p(.012,.015,0),.25,.012,.1,[0,a,0]);
  b.orb('mat',wool,...p(-.108,.015,0),.052,.007,.058,[0,a,0]);
  b.part('baicen:creases');
  for(const du of [.02,.085])b.block('mat',crease,...p(du,.022,0),.015,.003,.1,[0,a,0]);
  b.part('baicen:oil');
  b.orb('mat',oil,...p(-.082,.0225,.004),.034,.003,.027,[0,a,0]);
}

function hook(w,u){
  w.part('hook');
  w.block('metal',brass,u,-.03,.007,.012,.074,.008);
  w.block('metal',brass,u+.017,-.061,.007,.046,.012,.008);
  w.block('metal',brass,u+.034,-.046,.007,.012,.036,.008);
}

// 某個狀態下隨進度變的全部擺設。neutral 什麼都不畫。
export function layout(tools,state){
  if(!STATES.includes(state))throw Error('Unknown handover state '+state);
  if(state==='neutral')return;
  const b=onTray(tools),w=onBack(tools);
  const tried=state==='both'||state==='shared'||state==='split';
  hook(w,pegs[state==='split'?1:2]);
  if(state==='split'){
    // 原來那支釘底下留一塊沒曬到的淺色木頭。
    w.part('rail-mark');
    w.block('mat',0x8f6a4c,pegs[2]+.017,-.035,.002,.058,.08,.004);
  }
  if(state==='none'){
    // 兩人各帶半張來，還沒拼上。
    half(b,-.235,.105,.3,false,false);
    half(b,-.06,.14,-.25,true,false);
    return;
  }
  // 接票後票在玩家手上。朔姨擺出兩班各一塊袖樣。
  morningCuff(b,tried||state==='morning');
  afternoonSleeve(b,tried||state==='afternoon');
  if(!tried)return;
  if(state==='split'){
    // 票各歸各的，底下兩段收好邊的披肩下襬。空掛鉤挪到中間那支釘。
    half(b,-.19,.07,0,false,true);
    half(b,.17,.07,0,true,true);
    for(const [u,hue] of [[-.19,fir],[.17,wine]]){
      b.part('hems');
      b.block('mat',hue,u,.02,.185,.25,.022,.046);
      b.orb('mat',hue,u+.125,.026,.185,.022,.02,.027);
      b.block('mat',gold,u,.033,.2,.25,.004,.008);
      for(let i=-3;i<=3;i++)b.block('mat',ivory,u+i*.034,.033,.176,.006,.004,.022);
    }
    return;
  }
  // 票回到盤上，兩個票孔都磨成長圓。
  half(b,-.256,.12,0,false,true);
  half(b,-.124,.12,0,true,true);
  if(state==='shared'){
    b.part('tickets:stitches');
    for(const dv of [-.027,0,.027])for(const s of [-1,1])b.block('mat',gold,-.19,.019,.12+dv,.034,.003,.006,[0,s*.7,0]);
    // 一塊餅掰成兩半，各留在碟子一邊。
    b.part('biscuit');
    b.orb('mat',ivory,.19,.012,.12,.085,.007,.07);
    for(const s of [-1,1])b.orb('mat',crust,.19+s*.034,.026,.12+s*.006,.024,.011,.038,[0,s*.22,0]);
    for(const [du,dv] of [[0,-.03],[.004,.006],[-.005,.034],[.07,.045]])b.orb('mat',crust,.19+du,.02,.12+dv,.006,.004,.006);
    return;
  }
  // 還沒決定：剪刀張著朝向衣票，剪下的鈕扣暫放在小碟裡。
  b.part('shears');
  for(const s of [-1,1]){
    const p=(du,dv=0)=>{const [x,z]=spin(s*.26,du,dv);return [.2+x,.12+z]};
    const [bu,bv]=p(-.05),[hu,hv]=p(.07);
    b.block('metal',steel,bu,.016+s*.003,bv,.13,.005,.017,[0,s*.26,0]);
    b.orb('mat',wine,hu,.017,hv,.03,.006,.02,[0,s*.26,0]);
  }
  b.orb('metal',brass,.2,.024,.12,.009,.005,.009);
  b.part('button');
  b.orb('mat',ivory,0,.011,.16,.04,.006,.04);
  b.orb('metal',gold,.004,.021,.158,.017,.007,.017);
  b.block('mat',wine,.02,.018,.176,.03,.003,.005,[0,.5,0]);
}

// 掛載。world 給了就把盤身併進主批次（之後由 venues.js 自己的 finish() 收尾），沒給就自備一組。
// 回傳 update(t,world,has) 可直接放進 venues.js 的 updates。dispose() 拔掉本模組加的節點與幾何，不動共用材質。
export function counterTickets(group,mats,batch,world){
  const root=new T.Group();root.name='十七號交班盤';group.add(root);
  if(!world){
    const own=batch(root,mats);tray(own);own.finish();
  }else tray(world);
  const sets={};
  for(const key of STATES){
    if(key==='neutral')continue;
    const set=new T.Group(),b=batch(set,mats);
    set.name='交班盤・'+key;set.visible=false;
    layout(b,key);b.finish();
    root.add(set);sets[key]=set;
  }
  let state='neutral';
  return {
    root,
    get state(){return state},
    update(t,_world,has){
      const next=handoverState(has);
      if(next===state)return;
      if(sets[state])sets[state].visible=false;
      if(sets[next])sets[next].visible=true;
      state=next;
    },
    dispose(){
      root.traverse(o=>o.geometry?.dispose());
      root.removeFromParent();
    }
  };
}
