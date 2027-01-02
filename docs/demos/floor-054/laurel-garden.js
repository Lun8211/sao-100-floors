// ai_assisted: true · human_reviewed: false · MIT
// 街樹和花攤共用原有的木紋、葉片及四季樹冠批次。細部不取用場景亂數。
const turn=Math.PI*2;
const {sin,cos}=Math;
export function laurelGarden(face){
  // Along the stem, vary the radius and twist the ridges just a little.
  function trunk(at,phase){
    const rings=[
      [0,-.12,0,.31],[-.058,.24,.026,.21],[-.12,.77,.11,.169],
      [-.04,1.22,.09,.15],[.11,1.54,0,.14],[.18,1.96,.024,.116],[.43,2.43,.12,.082]
    ];
    const point=(j,i)=>{
      const [x,y,z,r]=rings[j],a=turn*i/9+phase+.16*y;
      const width=r*(1+.1*sin(i*turn/3+.8*y));
      return at(x+cos(a)*width,y,z+sin(a)*width);
    };
    for(let i=0;i<9;i++)for(let j=1;j<rings.length;j++){
      const c=[0x72463b,0x865538,0x533639,0x643c35][i%4];
      const uv=(k,l)=>[k/9,rings[l][1]*.48];
      face('wood',c,[point(j-1,i),point(j,i),point(j,i+1),point(j-1,i+1)],
        [uv(i,j-1),uv(i,j),uv(i+1,j),uv(i+1,j-1)],null,[.77,1,.83,.61]);
    }
  }
  // A broken shadow underneath each spray leaves gaps between branches.
  function spray(at,x,y,z,a,c){
    const ring=i=>{
      const q=a+turn*i/5,r=.273+.057*sin(2*q);
      return at(x+cos(q)*r,y+.065*sin(3*q),z+sin(q)*r);
    };
    const top=at(x,y+.175,z),bottom=at(x,y-.19,z);
    for(let i=0;i<5;i++){
      const l=ring(i),r=ring(i+1);
      face('canopy',c,[l,top,r],null,null,[.48,.96,.48]);
      face('canopy',c,[l,r,bottom],null,null,[.48,.48,.22]);
    }
  }
  // Raised midrib, cupped shoulders and a pointed tip.
  function blade(type,color,pt,sun=1){
    const stem=pt(0,0),tip=pt(1,0);
    for(const side of [-1,1]){
      const light=side>0?.9:1.15;
      face(type,color,[stem,pt(.28,side*.88),pt(.62,side*.79),tip],null,null,
        [.45*sun,.76*light*sun,1.12*light*sun,1.36*sun]);
    }
  }
  function floret([x,y,z],a,r,color){
    const lift=sin(a*1.8)*.61;
    for(let i=0;i<5;i++){
      const q=a+i*turn/5;
      const edge=k=>{
        const dx=cos(q+k)*r,dz=sin(q+k)*r;
        return [x+dx,y+r*.45+dz*lift+dx*.24,z+dz];
      };
      face('leaf',color,[[x,y,z],edge(-.56),edge(.56)],null,null,[.58,1.42,1.06]);
    }
    face('leaf',0xffca46,[[x-r*.31,y+r*.27,z],[x,y+r*.48,z-r*.28],[x+r*.31,y+r*.27,z+r*.23]]);
  }
  function tuft(x,y,z,r,phase,bloom){
    for(let i=0;i<11;i++){
      const a=phase+2.4*i,len=r*(.64+.33*cos(i*5.6));
      const h=r*(.55+.34*sin(a*2.2)),w=.22*len;
      const pt=(t,k)=>[x+cos(a)*len*t-sin(a)*w*k,
        y+h*t+r*.3*sin(Math.PI*t)-.24*w*Math.abs(k),z+sin(a)*len*t+cos(a)*w*k];
      blade('leaf',[0x347354,0x7ba443,0x417f59,0xa5ba5b][i%4],pt);
      if(bloom&&i%3===1)floret(pt(.9,0),a,r*.25,bloom);
    }
  }
  function cascade(x,y,z,dir,length,phase){
    const pt=(t,k=0)=>[x+dir*(.029+.1*sin(2.5*t)),y-length*t,z+.07*sin(5*t+phase)+k];
    for(let i=0;i<8;i++){
      const t=i/8;
      face('leaf',0x507239,[pt(t,-.009),pt(t,.009),pt(t+.125,.009),pt(t+.125,-.009)]);
      const [a,b,c]=pt(t);
      const side=i%2?1:-1,reach=.155*(1-t*.45);
      blade('leaf',i%3?0x459269:0x98b946,(u,k)=>[a+dir*(.044*u+.023*sin(u*Math.PI)),
        b-reach*(u*.66+k*.43),c+side*reach*(u-.28*k)]);
      if(i%4===1)floret([a+.045*dir,b,c],phase+i,.047,0xffdaa0);
    }
  }
  function trailingBed(x,y,z,width,stall=false){
    const dir=-Math.sign(x);
    for(let i=0;i<13;i++){
      const p=z+.15*(i-6),a=p*2.41;
      const color=[0xffc64a,0xfff4cf,0xff998c,0xffeacd][Math.floor(i/4)];
      tuft(x+dir*width,y,p,.19+.05*cos(a),a,color);
      if(i%3===0)cascade(x+dir*(width+.045),y,p,dir,(stall?.57:.34)+.11*sin(a),a);
    }
  }
  function verge(x,z){
    for(let i=-2;i<=2;i++)tuft(x+.04*sin(i+z),.022,z+i*.118,
      .076+.09*cos(i*.78),i*3.71+z,i%2?null:0xffdc8e);
  }
  return {trunk,spray,blade,floret,trailingBed,verge};
}
