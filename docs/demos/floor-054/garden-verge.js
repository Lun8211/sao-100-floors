// MIT · ai_assisted: true · human_reviewed: true
// 花冠門北側。把桂葉嵌回路緣，繞過花庭甲的東側，不增加障礙物。
// The gate and the road share +X east, -Z north, measured in metres.
export const archBeetle={x:-1.2,z:-56};
export const bloomRadius=2.15;
// East flowerbed tiers along its length t (0 at the arch, 1 at the tower).
export const verge=Object.freeze({door:Object.freeze([0,-62]),
  tier:t=>t<.34?0:t<.7?1:2,
  rise:t=>t<.34?.15:t<.7?.34+.16*Math.sin(Math.PI*(t-.34)/.36):.27});

export function gardenVerge({face}){
  const {x,z}=archBeetle;
  // A path of paired brass leaves starts at the arch and curls back onto
  // the road behind the beetle. Keep the whole inlay below the warning.
  const east=x+bloomRadius+.44;
  const curve=t=>east-.89*(2*t-1)**4;
  const at=(t,offset,h)=>[curve(t)+offset,h,z+5.35-t*8.05];
  for(let i=0;i<32;i++){
    const a=i/32,b=(i+1)/32;
    const strip=(start,end,y,color)=>face('iron',color,[
      at(a,start,y),at(a,end,y),at(b,end,y),at(b,start,y)]);
    strip(-.24,.24,.019,0x285457);
    for(const side of [-1,1]){
      strip(side*.215,side*.24,.025,0xe4af63);
      // Folded leaves with a lighter lip on the forward edge.
      const pt=(u,v)=>at((i+u)/32,side*v,.032);
      face('iron',i%4===3?0xffedb4:0xeeb766,
        [pt(.02,.01),pt(.21,.111),pt(.94,.19),pt(.63,.06)],null,null,[.61,.93,1.32,1.06]);
    }
  }
  // The flowerbed bows out at the widest part of the bend. Its low edge
  // leaves the player, companion, gate and shortcut on the original floor.
  // Three tiers: ground cover from the arch, tall blades at the bend, half
  // height towards the tower. Folded blades point at the tower door.
  for(let i=0;i<33;i++){
    const t=i/32,base=2.1+Math.sin(Math.PI*t)**2*.55,u=z+5.16-7.78*t;
    const tier=verge.tier(t),rise=verge.rise(t),grow=rise/.19;
    const root=[base,.015,u];
    for(let j=0;j<[6,3,4][tier];j++){
      const a=2.4*j+i*.62,dx=Math.cos(a),dz=Math.sin(a);
      const pt=(k,h,d)=>[base+.39*dx*k+d*dz,h*grow,u+.32*dz*k-d*dx];
      const tip=pt(1,.15+.08*Math.cos(7*a),0);
      for(const s of [-1,1]){
        face('leaf',s<0?0x377563:0x72a57c,[root,pt(.6,.18,s*.085),tip,pt(.56,.21,0)]);
      }
    }
    const fx=verge.door[0]-base,fz=verge.door[1]-u,far=Math.hypot(fx,fz),ux=fx/far,uz=fz/far;
    for(let j=0;j<[0,3,2][tier];j++){
      // The stem leans out of the bed, then the blade folds forward and down.
      const reach=Math.min(.36+.1*j,u+58.68),k=j-1;
      if(reach<.15)continue;
      const stem=[base+.09*k-.05*ux,.015,u+.11*k],top=rise*(1.02+.13*j);
      const at=(f,y,s)=>[stem[0]+ux*f-uz*s,y,stem[2]+uz*f+ux*s];
      face('leaf',0x3f8068,[at(0,.015,-.016),at(0,.015,.016),at(.12,top,.06),at(.12,top,-.06)]);
      face('leaf',j%2?0xb4d896:0x9ccb8f,[at(.12,top,-.06),at(.12,top,.06),at(.12+reach,top*.55,0)],
        null,null,[.82,.82,1.3]);
    }
    if(i%3===1||tier===1&&i%3)continue;
    const cy=rise*[.8,1.04,1.12][tier]+.03*Math.sin(i*5.37),cx=base+.12*Math.cos(i*2.3);
    for(let j=0;j<5;j++){
      const a=2*Math.PI*j/5+i*.43,dx=Math.cos(a),dz=Math.sin(a);
      const petal=(r,h,d)=>[cx+dx*r+dz*d,cy+h,u+dz*r-dx*d];
      face('leaf',i%3===0?0xffe9ca:0xf6b6c1,
        [petal(.014,0,0),petal(.106,.05,-.06),petal(.16,.087,0),petal(.106,.05,.06)],
        null,null,[.55,1.07,1.32,1]);
      face('leaf',0xf0a131,[petal(0,.052,0),petal(.048,.019,-.036),petal(.048,.019,.036)]);
    }
  }
}
