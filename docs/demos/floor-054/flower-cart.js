// ai_assisted: true · human_reviewed: false · MIT
// Includes the leaf tips around the rim for visibility checks.
export const flowerSign=Object.freeze({x:-3.73,y:3.56,z:5.17,radius:1.1,depth:.56});

// Cut flowers arrive by handcart. Keep the two wheels clear of the
// visitors' walking lane and leave the green door free for the quest.
export function flowerCart({box,drum,face,strut,solid,groundShadow}){
  const {PI,cos,sin}=Math, tau=2*PI;
  const oak=0x985331,cedar=0x783723,gold=0xf1c578,green=0x146752;
  const x=-5.08,z=6.22;
  const at=(a,b,c)=>[x+a,b,z+c];
  const sides=[-1,1];
  solid(x,z,1.24,2.02,1.28);
  groundShadow(x,z,2.68,3.44);
  // The outer face of the cart is visible looking up the street.
  for(const side of sides){
    const wheel=(a,r)=>at(side*.55,.47+r*sin(a),.12+r*cos(a));
    for(let k=0;k<16;k++){
      const a=k*tau/16,b=(k+1)*tau/16;
      strut('wood',cedar,wheel(a,.418),wheel(b,.418),.09);
      strut('iron',gold,wheel(a,.466),wheel(b,.466),.035);
      if(k%2===0)strut('wood',oak,wheel(0,0),wheel(a,.419),.047);
    }
    box('iron',gold,...wheel(0,0),.18,.16,.15,PI/4);
    for(const s of sides){
      box('wood',cedar,...at(side*.42,.698,s*.854),.09,.54,.092);
      box('iron',gold,...at(side*.42,.977,s*.854),.115,.053,.119);
    }
    strut('wood',oak,at(side*.34,.56,-.51),at(side*.34,.78,-1.17),.069);
    box('wood',cedar,...at(side*.35,.26,-.74),.071,.52,.09);
    for(let k=0;k<3;k++){
      box('wood',k===1?green:oak,...at(side*.418,.624+k*.123,0),.059,.116,1.68);
      box('wood',k===1?green:oak,...at(0,.624+k*.123,side*.883),.846,.116,.074);
    }
  }
  box('wood',cedar,...at(0,.55,0),.86,.14,1.78);
  // Two fan-shaped rows. Each bloom cups its centre and turns towards
  // the street. Build from the shared leaf batch, no cutout planes.
  function bloom(cx,cy,cz,r,col,lean){
    const point=(a,d,h)=>[cx+d*cos(a)*cos(lean)+h*sin(lean),cy-d*cos(a)*sin(lean)+h*cos(lean),cz+d*sin(a)];
    for(let i=0;i<6;i++){
      const a=tau*i/6;
      face('leaf',col,[[cx,cy,cz],point(a-.49,r*.71,.019),point(a,r,.064),point(a+.49,r*.71,.019)],null,null,[.53,1.06,1.45,.84]);
    }
    face('glow',0xffcf65,[0,1,2,3].map(i=>point(i*PI/2,r*.35,.021)));
  }
  for(let row=0;row<2;row++)for(let n=0;n<3;n++){
    const a=.205-.43*row,b=(n-1)*.537,h=.93+.255*row;
    const palette=[[0xffba26,0xfff6b6],[0xd62663,0xff8391],[0xffdfae,0xffeffa],
                   [0xaf70ed,0x7786e6],[0xff622d,0xff9e31],[0xba456d,0xf664ac]][row*3+n];
    drum('paint',row?0x296b68:0xc15837,...at(a,(.6+h)*.5,b),.421,h-.6,'cap',PI);
    drum('iron',gold,...at(a,h,b),.443,.045);
    for(let k=0;k<15;k++){
      const angle=2.4*k,r=.087*Math.sqrt(k);
      const u=a+r*cos(angle),v=b+r*sin(angle),y=h+.21+row*.12+.24*(1-r/.34);
      const root=at(a+.38*r*cos(angle),h-.05,b+.38*r*sin(angle));
      strut('leaf',0x356634,root,at(u,y,v),.012);
      for(const sign of sides){
        const q=angle+sign*.77;
        face('leaf',k%2?0x208755:0x80a934,[root,at(u-.068*sin(q),y-.11,v+.068*cos(q)),
          at(u+.198*cos(q),y-.03,v+.198*sin(q)),at(u+.056*sin(q),y-.156,v-.056*cos(q))]);
      }
      bloom(...at(u,y,v),.092+.021*(k%3),palette[k%2],.68+.31*cos(angle));
    }
  }
}
