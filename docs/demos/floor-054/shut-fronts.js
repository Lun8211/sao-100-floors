// MIT · ai_assisted: true · human_reviewed: true
// 054 · 迎賓街五間鄰店的歇業線索。這五間只有外牆、不能進。
// 門上橫一根淺色木閂掛鎖，樓下兩扇窗闔上窗板只留一道燈縫，條紋棚布收捲在牆梁前的鐵托上。
// 可進的花冠鋪與旅店另有招牌、展開的棚與互動提示，這裡不畫招牌、花環、金菱形、床牌或任何提示。
// 只用 outside.js 傳入的 box、drum、strut 併進街景既有的 wood、iron、linen 批次，
// 不取亂數、不加光源、不加發光面、不加碰撞。u 沿街、d 由牆面朝街心，與 house() 同一組座標。
// 接線：house() 畫棚布前呼叫 shutFront(tools,side,z,line,dye)。回傳 true 表示棚布已收捲，house() 不再畫展開的棚。
const dark=0x473536, ash=0xcfa876, bronze=0xc59152, ink=0x2f3a44, hemp=0xcdb98c, cream=0xf5d8a8;

// 尺寸與 house() 對齊：門柱在 u=±.93、前緣 d=.47；樓下窗心 u=±2.22、y=1.47，玻璃前緣 d=.3975，
// 窗台頂 .6525、窗楣底 2.31；橡木牆梁 y=3.49、前緣 d=.5；原棚布 14 條、每條寬 .43。
export const shut=Object.freeze({
  bar:Object.freeze({y:1.3,half:1.04,d:.5}),
  leaf:Object.freeze({u:2.22,wide:.6,slit:.05,low:.7,high:2.26,d:.44}),
  roll:Object.freeze({y:3.29,d:.66,diam:.28,stripes:14,stripe:.43,cradles:Object.freeze([-2.8,-.95,.95,2.8]),ties:Object.freeze([-1.9,0,1.9])})
});
// 目前五間都收棚。要留一間展開時把它的 [side,z] 放進來，house() 會照舊畫棚布。
export const awningsOut=Object.freeze([]);

export function shutFront({box,drum,strut},side,z,line,dye){
  const pt=(u,y,d=0)=>[side*(line-d),y,z+u];
  const slab=(type,col,u,y,d,w,t,depth)=>box(type,col,...pt(u,y,d),depth,t,w);
  const {bar,leaf,roll}=shut;
  // 木閂架在兩側門柱的鐵扣裡，中央垂一把銅鎖。門閂高於原有的門把，兩者都看得見。
  // 門板本身有三道銅帶，木閂用淺色白蠟木、比銅帶厚一倍，遠看才不會混成第四道門帶。
  slab('wood',ash,0,bar.y,bar.d,2*bar.half,.15,.1);
  for(const s of [-1,1])slab('iron',ink,s*.93,bar.y,bar.d,.17,.24,.13);
  slab('iron',ink,0,bar.y-.1,bar.d+.07,.07,.12,.03);
  slab('iron',bronze,0,bar.y-.23,bar.d+.07,.15,.16,.06);
  // 樓下兩扇窗各闔上兩片窗板，中縫留 5 公分透出屋內的燈色。每片兩道銅鉸帶，一根橫栓扣住兩片。
  for(const w of [-1,1]){
    const mid=(leaf.low+leaf.high)/2, tall=leaf.high-leaf.low;
    for(const k of [-1,1]){
      const u=w*leaf.u+k*(leaf.slit+leaf.wide)/2;
      slab('wood',dye,u,mid,leaf.d,leaf.wide,tall,.05);
      for(const n of [-1,1])slab('iron',bronze,u,mid+n*.5,leaf.d+.035,.5,.06,.03);
    }
    slab('iron',ink,w*leaf.u,mid,leaf.d+.045,.34,.07,.04);
  }
  if(awningsOut.some(([s,v])=>s===side&&v===z))return false;
  // 收捲的棚布保留原來十四條的配色，擱在四支鐵托上，三道麻繩綁住。撐桿收回貼牆。
  for(let i=0;i<roll.stripes;i++)
    drum('linen',i%2?cream:dye,...pt((i-(roll.stripes-1)/2)*roll.stripe,roll.y,roll.d),roll.diam,roll.stripe,'round',Math.PI/2);
  for(const u of roll.ties)drum('linen',hemp,...pt(u,roll.y,roll.d),roll.diam+.03,.07,'round',Math.PI/2);
  for(const u of roll.cradles){
    // 托臂後端埋進 y 3.12–3.38、前緣 d=.29 的深色牆梁，前端上翻擋住布捲。
    slab('iron',ink,u,roll.y-roll.diam/2-.025,.55,.05,.05,.54);
    slab('iron',ink,u,roll.y-.06,roll.d+roll.diam/2+.02,.05,.21,.04);
  }
  for(const k of [-1,1])strut('wood',dark,pt(k*3.01,1.83,.26),pt(k*3.01,3.16,.34),.092);
  return true;
}
