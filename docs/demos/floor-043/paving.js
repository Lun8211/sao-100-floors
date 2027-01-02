// 全城的地面：一幅馬賽克鑲嵌畫，全部在著色器裡算，沒有貼圖，也不多畫一次。
// 廣場是一朵重瓣花；五條街各鋪一種圖：金是鐘聲、水是水波、木是花藤、火是焰、土是金繕裂石；
// 其餘地方是淺石，嵌著被風吹散的花瓣，越靠近花越密。銅線像葉脈匯向花心，日暮以後有光沿著線流進去。
import { T } from './kit.js';
import { hues } from './breath.js';
import { lines } from './city2-plan.js';

const vec = (c) => `vec3(${[c.r, c.g, c.b].map((v) => v.toFixed(4)).join()})`;
const list = (a) => `vec3[5](${a.map((c) => vec(new T.Color(c))).join()})`;
const num = (v) => v.toFixed(3);
export const pavingGLSL = `
const vec3 pvA[5]=${list(hues.map((o) => o.a))},pvB[5]=${list(hues.map((o) => o.b))},pvC[5]=${list(hues.map((o) => o.c))};
const vec4 pvWay[5]=vec4[5](${lines.map((l) => `vec4(${[l[0][0], l[0][1], l[1][0], l[1][1]].map(num).join()})`).join()});
const vec3 pvIvory=vec3(.72,.64,.50),pvGold=vec3(.95,.58,.20);
float pvh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float pvn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(pvh(i),pvh(i+vec2(1,0)),f.x),mix(pvh(i+vec2(0,1)),pvh(i+1.),f.x),f.y);}
mat2 pvr(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
// 一條寬 w 的線，d 是離線多遠；線比一個像素細的時候變淡，不閃。
float pvl(float d,float w,float px){return (1.-smoothstep(w,w+px*1.2,abs(d)))*clamp(w*2.6/px,0.,1.);}
// 尖頭的花瓣一排壓一排。xy 是花瓣裡的位置（y 由根到尖），z 是離邊多遠，id 是編號。
vec3 pvPetal(vec2 p,out vec2 id){
  float j=floor(p.y*2.);
  for(float k=-1.;k<2.;k++){float r=j+k,t=p.y-r*.5,o=.5*mod(r,2.),c=floor(p.x+o),x=p.x+o-c-.5,h=.5*(1.-pow(max(t,0.),2.3));
    if(abs(x)<h||k>.5){id=vec2(c,r);return vec3(x,max(t,0.),max(h-abs(x),0.));}}
  return vec3(0.);
}
// 一片隨意擺的花瓣：傳回裡面的深淺，負的是外面。
float pvLeaf(vec2 q,float wide){float t=q.y+.5;if(t<0.||t>1.)return -1.;return wide*pow(sin(3.1416*pow(t,.72)),.8)-abs(q.x);}

// 廣場：對數極座標，花瓣越往外越大，一圈四十五瓣。
vec4 pvMandala(vec2 w,float px){
  float r=max(length(w),.5),a=atan(w.x,-w.y)/6.2831853+1.;const float N=45.;vec2 id;
  vec3 t=pvPetal(vec2(a*N,log(r)*N/6.2831853),id);float unit=r*6.2831853/N,s=px/unit;
  float turn=(id.x+.5*(1.-mod(id.y,2.)))/N*5.;int i=int(mod(floor(turn),5.)),o=int(mod(floor(turn)+1.,5.));
  float ring=mod(id.y,4.),near=smoothstep(.72,1.,fract(turn))*.5;
  vec3 A=mix(pvA[i],pvA[o],near),B=mix(pvB[i],pvB[o],near),C=mix(pvC[i],pvC[o],near);
  vec3 c=ring<1.?mix(C,A,t.y):ring<2.?mix(A,B,t.y):ring<3.?mix(pvIvory,B,t.y*.6):mix(A,pvIvory,smoothstep(.1,.9,t.y));
  c=mix(c,pvIvory,.16);c*=.80+.26*t.y;
  // 中脈和兩側的細脈。
  float vein=pvl(t.x,.012,s)+.5*pvl(fract((t.y-abs(t.x)*1.3)*7.)-.5,.06,s*7.)*step(.05,t.z);
  c*=1.-.20*min(vein,1.);
  return vec4(c,pvl(t.z,.030,s));
}
vec4 pvStreet(int i,float x,float r,float px){
  vec3 c;float g=0.;
  if(i==0){
    // 金：鐘聲一圈一圈盪開，圓心是一朵六瓣的鈴花。
    float k=floor(r/15.),y=r-(k+.5)*15.,d=length(vec2(x,y)),a=atan(x,y),n=floor(d/.95),f=d/.95-n;
    c=mod(n,3.)<1.?pvIvory:mod(n,3.)<2.?mix(pvA[0],pvIvory,.52):mix(vec3(.86,.55,.20),pvIvory,.40);
    c*=.82+.24*f;c*=1.-.16*pvl(fract(a/6.2832*(6.+n*6.)+.5*mod(n,2.))-.5,.02,px/.95);
    g=pvl(f*.95,.05,px);float bloom=1.9*(.62+.38*abs(cos(a*3.)))-d;
    if(bloom>0.)c=mix(mix(pvC[0],pvA[0],d/1.9),pvB[0],smoothstep(.5,0.,bloom)*.7);g=max(g*step(bloom,0.),max(pvl(bloom,.05,px),1.-smoothstep(.3,.36,d)));
  }else if(i==1){
    // 水：大片的波，一層一層朝孤塔推過去。
    vec2 p=vec2(x,r)/3.;float j=floor(p.y*2.5);vec2 q=vec2(0.);float e=-1.,rr=0.,cc=0.;
    for(float k=-1.;k<2.;k++){rr=j+k;float o=.5*mod(rr,2.);cc=floor(p.x+o);q=vec2(p.x+o-cc-.5,p.y-rr*.4);e=.62-length(q);if(e>0.&&q.y>-.05)break;}
    float n=floor(max(e,0.)/.125);
    c=n<1.?mix(pvB[0],vec3(1.),.35):mod(n,2.)<1.?mix(pvA[0],pvC[0],.45+.1*n):mix(pvA[0],pvB[0],.55);
    c=mix(c,vec3(.10,.42,.46),.28+.2*pvh(vec2(cc,rr)));c=mix(c,pvIvory,.12);
    g=pvl(max(e,0.)*3.,.05,px)+.55*pvl((fract(max(e,0.)/.125)-.5)*.375-.18,.02,px);
  }else if(i==2){
    // 木：兩股花藤交纏，葉子和紫花左右輪流長。
    c=mix(vec3(.50,.56,.38),pvIvory,.42+.3*pvn(vec2(x,r)*.8));
    float w=2.5*sin(r*.24),v=min(abs(x-w),abs(x+w))*.85;
    for(float s=-1.;s<2.;s+=2.)for(float b=-1.;b<2.;b++){
      float k=floor(r/1.55)+b,y=(k+.5)*1.55,hand=mod(k,2.)<1.?1.:-1.,X=s*2.5*sin(y*.24),slope=atan(s*.6*cos(y*.24));
      vec2 q=pvr(slope+hand*1.0)*(vec2(x,r)-vec2(X,y));q.y-=.95;float l=pvLeaf(q/vec2(1.,1.75),.36);
      if(l>0.){bool flower=mod(k,5.)<2.;vec3 h=flower?mix(pvC[1],pvB[1],q.y/1.75+.5):mix(vec3(.10,.26,.09),vec3(.48,.62,.20),q.y/1.75+.5);
        c=h*(.9+.2*pvh(vec2(k,s)))*(1.-.25*pvl(q.x,.03,px));g=max(pvl(l,.045,px),0.);}
    }
    if(v<.16){c=vec3(.34,.19,.09);}g=max(g,pvl(v-.16,.035,px));
  }else if(i==3){
    // 火：一排一排的火舌朝花心舔過去，根是金的，尖是紅的。
    vec2 id;float lick=.20*sin(r*.75+x*.6)+.12*sin(r*1.7-x);vec3 t=pvPetal(vec2(x/1.55+lick,-r/3.1),id);
    float k=mod(id.y,3.);vec3 lo=k<1.?vec3(1.,.66,.16):k<2.?vec3(1.,.42,.07):vec3(1.,.84,.44),hi=k<1.?vec3(.95,.15,.03):k<2.?vec3(.68,.05,.04):vec3(1.,.38,.06);
    c=mix(lo,hi,smoothstep(.05,.85,t.y));c=mix(c,lo*1.1,smoothstep(.16,.02,abs(t.x))*(1.-t.y)*.6);c=mix(c,pvIvory,.10);
    g=pvl(t.z*1.55,.045,px);
  }else{
    // 土：裂開的石頭用金補起來。
    vec2 p=vec2(x,r)/1.75+.22*vec2(pvn(vec2(x,r)*.7),pvn(vec2(r,x)*.7+9.)),b=floor(p),id=b;float d1=9.;vec2 m=vec2(0.);
    for(int v=-1;v<2;v++)for(int u=-1;u<2;u++){vec2 o=b+vec2(u,v),q=o+.15+.7*vec2(pvh(o+3.),pvh(o+17.))-p;float d=dot(q,q);if(d<d1){d1=d;m=q;id=o;}}
    float e=9.;for(int v=-1;v<2;v++)for(int u=-1;u<2;u++){vec2 o=id+vec2(u,v),q=o+.15+.7*vec2(pvh(o+3.),pvh(o+17.))-p;vec2 f=q-m;if(dot(f,f)>1e-4)e=min(e,dot(.5*(m+q),normalize(f)));}
    float h=pvh(id+5.);c=h<.30?vec3(.70,.20,.08):h<.56?vec3(.84,.43,.15):h<.78?vec3(.86,.35,.28):vec3(.80,.66,.44);
    // 石紋是一圈圈的沉積。
    c*=.84+.18*pvn(p*3.+id)+.10*sin(length(p-id)*22.+h*9.);g=pvl(e*1.75,.055+.05*pvh(id+.7),px);
  }
  // 街邊一道象牙石收邊。
  float rim=smoothstep(3.95,4.0,abs(x));c=mix(c,pvIvory*(.86+.16*step(.5,fract(r*.8))),rim);g*=1.-rim;
  return vec4(c,g);
}
// 其餘地方：淺石上散著花瓣。
vec4 pvScatter(vec2 w,vec3 base,float px){
  vec3 c=base;float g=0.,r=length(w);vec2 b=floor(w/2.6-.5);
  // 花瓣不離開自己那一格太遠，只要看最近的四格。
  for(int v=0;v<2;v++)for(int u=0;u<2;u++){vec2 o=b+vec2(u,v);float h=pvh(o+2.5);
    // 花瓣只散在城牆裡。
    if(r>262.||h>mix(.80,.16,smoothstep(50.,205.,r)))continue;
    vec2 q=pvr(pvh(o+9.)*6.283)*(w-(o+.36+.28*vec2(pvh(o+31.),pvh(o+47.)))*2.6);float big=.95+.9*pvh(o+71.),l=pvLeaf(q/big,.34);if(l<0.)continue;
    float turn=atan(w.x,-w.y)/1.2566371+5.+(pvh(o+13.)-.5)*.9;int i=int(mod(floor(turn),5.));
    c=mix(mix(pvA[i],pvC[i],.25),pvB[i],smoothstep(-.1,1.,q.y/big+.5));c=mix(c,pvIvory,.14)*(1.-.22*pvl(q.x,.02,px));g=pvl(l*big,.04,px);}
  return vec4(c,g);
}
float pvMid(int i,float r){vec4 k=pvWay[i];return i==1?0.:r<k.x?k.y:mix(k.y,k.w,clamp((r-k.x)/(k.z-k.x),0.,1.));}
// 傳回顏色和銅線。mode 是 0 散花、1 街、2 廣場。
vec4 paving(vec2 w,int mode,vec3 base,float px){
  // 近看是一顆一顆的小石，遠看是整幅畫。
  const float S=.13;float fine=clamp(1.5-px*26.,0.,1.);vec2 cell=floor(w/S),f=abs(fract(w/S)-.5);vec2 p=w;
  vec4 k;
  if(mode==2)k=pvMandala(p,px);
  else if(mode==1){float a=mod(floor(atan(p.x,-p.y)/1.2566371+5.5),5.);int i=int(a);a*=1.2566371;float r=p.x*sin(a)-p.y*cos(a);k=pvStreet(i,p.x*cos(a)+p.y*sin(a)-pvMid(i,r),r,px);}
  else k=pvScatter(p,base*(.88+.24*pvn(p*.5))*(.9+.16*pvh(floor(p/.9))),px);
  k.a=clamp(k.a,0.,1.);
  k.rgb=mix(k.rgb,pvGold,k.a);
  k.rgb*=mix(1.,(.86+.28*pvh(cell+.5))*(1.-.38*smoothstep(.39,.47,max(f.x,f.y))),fine);
  return k;
}`;
