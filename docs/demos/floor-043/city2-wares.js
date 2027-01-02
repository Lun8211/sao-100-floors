// 畫在薄片上的東西：貨品、招牌、窗台的花、牆上的藤。全部在著色器裡按輪廓裁出來，幾乎不吃三角形。
// 每家店賣什麼照地籍登記的行業，不另外編。
const kinds = { 鐘錶: 0, 珠寶: 1, 金工: 2, 銅燈: 3, 風燈: 3, 銀器: 4, 纜繩: 5, 漁具: 6, 香藥: 7, 玻璃: 7, 酒窖: 7, 帆布: 8, 染坊: 8, 紙坊: 9, 木輪: 10, 木器: 11, 茶葉: 12, 鍋具: 12, 陶壺: 12, 花坊: 13, 刀具: 14, 麵包: 15, 果鋪: 16, 香料: 17, 石器: 18 };
export const wareOf = (name) => kinds[name] ?? 7;

export const waresGLSL = `
float wh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float wbox(vec2 p,vec2 b){vec2 d=abs(p)-b;return max(d.x,d.y);}
// 一件貨。q 在正負半格以內，底在負半。傳回顏色和有沒有。
vec4 ware(vec2 q,int t,float s){
  float d=1.,l=length(q),hi=.78+.5*(q.y+.5)-.55*abs(q.x+.08);vec3 c=vec3(.8,.55,.25);vec3 dye=s<.25?vec3(.80,.22,.20):s<.5?vec3(.18,.42,.70):s<.75?vec3(.88,.62,.16):vec3(.30,.58,.38);
  if(t==0){d=l-.42;c=l>.34?vec3(.85,.55,.18):vec3(.97,.93,.82);float a=atan(q.x,q.y)+s*6.;c*=1.-.8*step(wbox(q-vec2(.0,.10),vec2(.022,.13)),0.)-.8*step(wbox(q-vec2(.07,.0),vec2(.09,.022)),0.);}
  else if(t==1){vec2 p=q*vec2(1.,1.1);d=max(abs(p.x)*.9+p.y*.9-.33,abs(p.x)*.9-p.y*.62-.28);d=max(d,p.y-.26);c=mix(dye*1.1,vec3(1.),.30+.45*step(.5,fract(p.x*3.+p.y*2.)));}
  else if(t==2){d=abs(length(q+vec2(0.,.08))-.27)-.07;c=vec3(1.,.70,.24);float g=abs(q.x)+abs(q.y-.30)-.15;if(g<d){d=g;c=mix(dye,vec3(1.),.4);}}
  else if(t==3){d=max(length(q*vec2(1.25,1.))-.36,abs(q.y)-.30);c=vec3(1.,.78,.34)*1.15;float f=min(wbox(q-vec2(0.,.33),vec2(.17,.05)),wbox(q+vec2(0.,.33),vec2(.21,.06)));f=min(f,abs(length(q-vec2(0.,.40))-.07)-.02);f=min(f,max(d,abs(abs(q.x)-.13)-.018));if(f<0.){d=f;c=vec3(.58,.34,.12);}}
  else if(t==4||t==18){float w=q.y>0.?.30-.10*(.4-q.y):.05;w=q.y>-.02&&q.y<.42?.17+.18*sqrt(max(q.y+.02,0.)):.04;if(q.y<-.34)w=.20;d=max(abs(q.x)-w,abs(q.y)-.42);c=t==4?vec3(.80,.84,.90):vec3(.62,.60,.56);if(t==18){d=max(length(q-vec2(0.,.12))-.40,q.y-.12);d=min(d,wbox(q+vec2(0.,.34),vec2(.20,.06)));vec2 p=q-vec2(.16,.22);p=mat2(.85,.52,-.52,.85)*p;d=min(d,wbox(p,vec2(.05,.24)));}}
  else if(t==5){float r=length(q*vec2(1.,1.25));d=abs(r-.27)-.14;c=vec3(.80,.62,.36)*(.72+.4*step(.5,fract(r*16.+atan(q.x,q.y)*.5)));}
  else if(t==6){vec2 p=q;d=length(vec2(p.x+.06,p.y*2.1))-.34;d=min(d,max(abs(p.y)-(p.x-.16)*.9,max(p.x-.44,.18-p.x)));c=mix(vec3(.35,.60,.72),vec3(.92,.95,.92),smoothstep(.08,-.12,p.y))*(.86+.2*step(.5,fract(p.x*9.+abs(p.y)*6.)));if(length(p-vec2(-.25,.04))<.03)c=vec3(.05);}
  else if(t==7){float w=q.y>.30?.09:q.y>.12?mix(.26,.07,(q.y-.12)/.18):.26;d=max(abs(q.x)-w,abs(q.y)-.44);c=dye*1.05+.5*smoothstep(.05,.0,abs(q.x+.14))*step(q.y,.1);if(q.y>.32)c=vec3(.55,.34,.18);if(wbox(q+vec2(0.,.14),vec2(.19,.10))<0.)c=vec3(.95,.90,.76);}
  else if(t==8){d=wbox(q,vec2(.20,.44))-.02;c=dye*(.80+.3*sin(q.x*26.));if(abs(q.y-.22)<.03||abs(q.y+.22)<.03)c=vec3(.97,.90,.74);}
  else if(t==9){d=wbox(q,vec2(.34,.26));c=vec3(.95,.89,.74)*(1.-.35*step(.6,fract(q.y*11.))*step(abs(q.x),.24));float e=min(wbox(q-vec2(.0,.28),vec2(.40,.055)),wbox(q+vec2(.0,.28),vec2(.40,.055)));if(e<0.){d=e;c=vec3(.66,.40,.20);}}
  else if(t==10){float a=atan(q.x,q.y);d=min(abs(l-.34)-.07,l-.10);float e=max(abs(fract(a/6.2832*8.)-.5)*l*.785*2.-.05,l-.34);d=min(d,e);c=vec3(.66,.42,.22)*(.85+.3*step(.28,l));}
  else if(t==11){d=min(wbox(q-vec2(0.,-.02),vec2(.34,.05)),min(wbox(vec2(abs(q.x)-.27,q.y+.25),vec2(.045,.20)),wbox(q-vec2(-.28,.22),vec2(.05,.22))));d=min(d,wbox(q-vec2(-.05,.36),vec2(.25,.05))*1.);c=vec3(.72,.46,.24);}
  else if(t==12){d=length(vec2(q.x,(q.y+.06)*1.15))-.29;d=min(d,abs(length(q-vec2(-.30,.0))-.13)-.035);vec2 p=q-vec2(.32,.06);d=min(d,wbox(mat2(.8,.6,-.6,.8)*p,vec2(.05,.16)));d=min(d,length(q-vec2(0.,.27))-.06);c=mix(vec3(.78,.40,.22),dye,.45);}
  else if(t==13){float a=atan(q.x,q.y-.1),r=length(q-vec2(0.,.1));d=r-.20-.13*abs(cos(a*2.5));c=r<.10?vec3(1.,.78,.22):mix(vec3(1.,.55,.70),vec3(.72,.50,.95),s);float e=max(abs(q.x)-.025,abs(q.y+.30)-.20);if(d>0.&&e<0.){d=e;c=vec3(.28,.52,.22);}}
  else if(t==14){vec2 p=mat2(.78,.62,-.62,.78)*q;d=max(abs(p.x)-.085*smoothstep(.48,.12,p.y),abs(p.y-.16)-.32);c=vec3(.84,.88,.93);float e=wbox(p+vec2(0.,.30),vec2(.055,.14));e=min(e,wbox(p+vec2(0.,.15),vec2(.15,.03)));if(e<0.){d=e;c=vec3(.52,.28,.14);}}
  else if(t==15){d=length(vec2(q.x,(q.y+.05)*1.6))-.40;c=mix(vec3(.72,.38,.13),vec3(.98,.76,.42),smoothstep(-.2,.22,q.y));c*=1.+.35*step(abs(fract(q.x*3.6+q.y*.9)-.5),.09);}
  else if(t==16){d=length(vec2(abs(q.x)-.10,q.y+.05))-.26;c=s<.5?vec3(.90,.22,.16):s<.8?vec3(1.,.62,.14):vec3(.55,.74,.22);float e=length((q-vec2(.10,.32))*vec2(1.,2.))-.12;if(e<0.&&d>0.){d=e;c=vec3(.30,.55,.20);}}
  else{d=max(q.y*.9+abs(q.x)*1.1-.22,-.16-q.y);c=dye*1.1*(.85+.3*wh(floor(q*26.)));float e=max(abs(q.x)-.40+.25*(-.16-q.y),max(q.y+.16,-.42-q.y));if(e<0.){d=e;c=vec3(.62,.42,.24);}}
  return vec4(c*clamp(hi,.55,1.25),step(d,0.));
}
// 一叢花：三層五瓣小花疊著，底下是葉子。p 以公尺計，dense 是花有多密。
// edge 是外形：xy 的意思看 w。w 是一時 xy 是高低起伏的上緣，二時是圓；整朵花的花心在外面就整朵不畫，不會切到一半。
bool outside(vec2 c,vec3 edge){return edge.z>1.5?length(c-vec2(edge.x,0.))>edge.y:edge.z>.5&&c.y>edge.x+.06*sin(c.x*11.+edge.y)+.04*sin(c.x*27.+edge.y*2.);}
vec4 bouquet(vec2 p,vec3 tint,float size,float leafy,float dense,vec3 edge){
  vec4 k=vec4(0.);
  if(leafy>.0){vec2 g=p/(size*1.15),i=floor(g),f=fract(g)-.5;float h=wh(i+7.+edge.y);if(outside((i+.5)*size*1.15,edge))h=-1.;f=mat2(cos(h*6.),sin(h*6.),-sin(h*6.),cos(h*6.))*f;if(h>=0.&&length(f*vec2(1.9,1.))<.52)k=vec4(mix(vec3(.13,.28,.10),vec3(.42,.60,.22),f.y+.5)*(.85+.4*h),1.);}
  for(int n=0;n<3;n++){float z=float(n);vec2 g=p/size+vec2(.37,.61)*z,i=floor(g),f=fract(g)-.5;float h=wh(i+z*13.+floor(edge.y*7.));if(h>dense||outside((i+.5-vec2(.37,.61)*z)*size,edge))continue;h/=dense;
    f-=(vec2(wh(i+z+3.),wh(i+z+5.))-.5)*.24;float a=atan(f.x,f.y)+h*9.,l=length(f),e=.37*(.70+.30*sqrt(abs(cos(a*2.5))));
    if(l<e){vec3 c=h<.42?vec3(1.,.95,.95):h<.56?vec3(1.,.80,.36):mix(tint,vec3(1.),.22+.3*fract(h*7.));c*=.90+.10*z+.45*l;c=mix(c,tint*.75,.35*(1.-smoothstep(.0,.05,abs(fract(a*.79577+.5)-.5)))*smoothstep(.34,.1,l));if(l<.085)c=vec3(1.,.74,.22);k=vec4(c,1.);}}
  return k;
}
`;
