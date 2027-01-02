// MIT · ai_assisted: true · human_reviewed: false
// Two floral weaves on the same set of vertices. Flowers face outward and
// the short streamers sit to the right of the scabbard at the nape.
import {Color} from 'three';

export function weave({band,dress,oval,ribbon,gold,ivory,vertexCount}) {
  const {sin,cos,PI}=Math;
  const palettes={
    dawn:['#ffbd53','#f88538','#fff0bc','#126149','#97b761','#ffc397'],
    dusk:['#99dfff','#9479e7','#e5faff','#174459','#57adac','#172c65']
  };
  // Store dye ranges once. A change touches only the color attribute.
  const sections=[];
  function tint(channel,emit){
    const start=vertexCount();
    emit(palettes.dawn[channel]);
    sections.push([start,vertexCount(),channel]);
  }
  tint(3,color=>dress(band,color,[[1.671,.177,.175],[1.681,.184,.181],[1.697,.174,.171]],36,
    (p,a)=>{p.y+=.014*cos(a*2);}));
  for(let i=0;i<18;i++){
    const a=i*PI/9;
    const center=1.684+.014*cos(a*2);
    const point=(angle,r,y,w,d)=>[r*sin(angle),y,r*cos(angle),w,d];
    const normal=[sin(a),0,cos(a)];
    tint(3+i%2,c=>ribbon(band,c,[point(a-.17,.179,center,.003,.002),
      point(a,.192,center+.01,.022,.005),point(a+.19,.189,center+.041,.0001,.0001)],5,normal));
    if(i%2){
      oval(band,ivory,.195*sin(a),center-.005,.195*cos(a),.009,.009,.009,6,3);
      continue;
    }
    const span=i===0?.051:i===2||i===16?.041:.036;
    for(let j=0;j<6;j++){
      const b=j*PI/3+.34;
      const petal=(k,w,r)=>point(a+k*span*sin(b)/.192,r,center+span*k*cos(b),w,.005);
      tint(j%2===0?0:i%4===0?1:2,c=>ribbon(band,c,[
        petal(0,.005,.197),petal(.55,.017,.204),petal(.86,.013,.201),petal(1,.001,.198)
      ],5,normal));
    }
    oval(band,gold,.213*sin(a),center,.213*cos(a),.013,.013,.013,7,4);
  }
  for(const d of [-1,1]){
    tint(5,c=>ribbon(band,c,[[.07,1.692,-.166,.021],[.091+d*.037,1.627,-.186,.014,.006],
      [.087+d*.046,1.553,-.178,.017,.006],[.102+d*.059,1.467-.035*d,-.165,.003,.003]],6));
  }
  const dawn=palettes.dawn.map(c=>new Color(c));
  const dusk=palettes.dusk.map(c=>new Color(c));
  let current='dawn';
  return (id,colors)=>{
    const active=id==='dusk'||id==='dawn';
    band.scale.setScalar(active?1:.00001);
    if(!active||id===current)return;
    // Multiply by the palette ratio to preserve the petal shading.
    for(const [first,end,index] of sections){
      const [a,b]=id==='dawn'?[dawn[index],dusk[index]]:[dusk[index],dawn[index]];
      const ratio={r:a.r/b.r,g:a.g/b.g,b:a.b/b.b};
      for(let k=first;k<end;k++)colors.setXYZ(k,colors.getX(k)*ratio.r,colors.getY(k)*ratio.g,colors.getZ(k)*ratio.b);
    }
    colors.needsUpdate=true;
    current=id;
  };
}
