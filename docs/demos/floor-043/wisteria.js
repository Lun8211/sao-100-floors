// 紫藤：蓋住整座五邊形主城的花冠、五股主幹、氣根柱、年輪地面、點燈和落花。
// 城有一點八公里寬，但花只長在鏡頭周圍：花串、花圃和落花都是固定數量的薄片，跟著人走，
// 每一片依腳下的座標算出自己該長什麼樣子。所以城再大，要畫的東西也一樣多。遠處由花冠的底面直接畫出來。
import { T } from './kit.js';
import { gate, step } from './layout.js';
import { index, town } from './town-plan.js';
import { routes as walks } from './passers-plan.js';
import { breath } from './breath.js';
import { dusk } from './sky.js';
import { consignBox, fronts, hallBox, lines, plazaHalls, world } from './city2-plan.js';
import { anchors } from './city2-contract.js';
import { dress, workMaterial } from './wisteria-works.js';
import { MAP, bake, cover, lobes, parentOf, puffs } from './wisteria-crown.js';
import { APART, FLOORS, OCULUS, NAVE, RING, STREAM, arches, benches, canopy, feet, keepers, lanterns, pillars, nave, span } from './wisteria-plan.js';

const { sin, cos, abs, min, max, hypot, floor, atan2, sqrt, PI } = Math;
const f = (x) => (Number.isInteger(x) ? x + '.' : String(x));
// 只有量雨的相機看得到的圖層。
const LID = 6;
// 每一圈點燈隔多久、燈放下來要多久。
export const RITE = { gap: 0.85, fall: 6, whole: 43 * 0.85 + 8 };

const common = `
uniform float uClock,uNight,uDusk,uDawn,uWave,uRite,uCleared,uVeil;uniform vec3 uEye,uSun,uMist;uniform vec2 uForge;uniform vec3 uGust;uniform float uWon[5];
const float GATE=${f(gate)},RINGW=${f(RING)};
float wh(vec2 p){float a=fract(p.x*.7548777+p.y*.5698403+.137);return fract(a*(a+7.31)*13.7);}
float wn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(wh(i),wh(i+vec2(1,0)),f.x),mix(wh(i+vec2(0,1)),wh(i+1.),f.x),f.y);}
// 先繞回一百二十七格以內：離城心遠的地方數字太大，單精度會糊成方塊。
float chaos(vec2 p){p=mod(p,127.);p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float cn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(chaos(i),chaos(i+vec2(1,0)),f.x),mix(chaos(i+vec2(0,1)),chaos(i+1.),f.x),f.y);}
float span(vec2 p){float r=length(p),d=0.;for(float i=0.;i<5.;i++){float a=i*${f(step)};d=max(d,p.x*sin(a)-p.y*cos(a));}return r+(d-r)*smoothstep(160.,GATE,r);}
// 望塔花拱。x 是沿街多遠，y 是離街心多遠佔半寬幾成。
vec2 nave(vec2 p){float u=p.x*${f(sin(step))}-p.y*${f(cos(step))};return vec2(u,abs(p.x*${f(cos(step))}+p.y*${f(sin(step))})/(${f(NAVE.near)}+${f(NAVE.spread)}*max(0.,u)));}
// 花冠的底面和範圍，查烘好的圖。x 是高度，y 大於零才有花。
uniform sampler2D uCrown;
vec2 crown(vec2 p){vec2 c=textureLod(uCrown,p/${f(MAP.wide)}+.5,0.).xy;return vec2(c.x+150.,c.y);}
float canopy(vec2 p){return crown(p).x;}
// 漏光的洞，每七十公尺一格，不是每格都有。x 是多亮，yz 是洞心。
vec4 holeAt(vec2 c){float h=chaos(c+.5);vec2 o=(c+.5+.5*(vec2(chaos(c+3.1),chaos(c+7.7))-.5))*70.;return vec4(o,h>.42?5.+9.*chaos(c+9.3):0.,h);}
float hole(vec2 p,float soft){float k=smoothstep(${f(OCULUS)}+soft,${f(OCULUS)}-soft,length(p));vec4 o=holeAt(floor(p/70.));if(o.z>0.)k=max(k,smoothstep(o.z+soft,o.z-soft,length(p-o.xy)));
 // 鍛造工坊的煙囪上面，花讓開一個口子。
 return max(k,smoothstep(8.5+soft,8.5-soft,length(p-uForge)));}
int sectorOf(vec2 p){return int(mod(floor(atan(p.x,-p.y)/${f(step)}+5.5),5.));}
// 花色：紫為主，五條街各帶一點自己的顏色，打通那一境更明顯。
vec3 tintOf(int i){return i==0?vec3(.86,.70,.36):i==1?vec3(.16,.30,.95):i==2?vec3(.52,.80,.56):i==3?vec3(.95,.26,.42):vec3(.94,.56,.34);}
// 整片花冠是一個五臂的漩渦，順著樹幹絞的方向轉：臂上是粉白的亮花，臂與臂之間沉成藍紫。所有的花、落花和花河都從這裡取色。
float arm(vec2 p){float r=max(length(p),1.);return smoothstep(-.55,.95,cos(5.*atan(p.x,-p.y)-5.6*log(r/46.)+2.6*(wn(p/64.+9.)-.5)+1.1*(wn(p/23.)-.5)))*smoothstep(20.,70.,r);}
vec3 hue(vec2 p){int i=sectorOf(p);float r=length(p),k=arm(p),b=wn(p/37.+11.),o=smoothstep(60.,620.,r);
 vec3 deep=mix(vec3(.27,.10,.74),vec3(.10,.12,.66),o),lit=mix(vec3(1.,.60,.86),vec3(.52,.50,1.),o);deep=mix(deep,vec3(.46,.16,.84),smoothstep(.45,.85,b)*.6);
 vec3 c=mix(deep,lit,k*k*.5+k*.5);c=mix(vec3(1.,.80,.90),c,smoothstep(18.,64.,r)*.75+.25);
 return mix(c,tintOf(i),(.12+.24*uWon[i])*smoothstep(.25,.75,wn(p/55.+21.))*smoothstep(40.,160.,r));}
// 花浪：一道光從樹心往外推。m 是離中心多遠。
float wave(float m){float q=(m-uWave)/26.;return exp(-q*q)*smoothstep(1000.,700.,m);}
// 第 n 圈的燈亮了多少。最外圈要等打完這一層。
// 入夜後燈光收到六成，把暗處留給螢火蟲。
float ringLit(float n){return mix(1.,.44,uNight)*smoothstep(0.,${f(RITE.fall)},uRite-n*${f(RITE.gap)})*(n>42.5?uCleared:1.);}
float mistAt(float d){return 1.-exp(-d*d*(uNight>.5?.0000016:.0000011));}
vec3 misty(vec3 c,float d){return mix(c,uMist,mistAt(d)*.92);}
// 花受的光。up 是離花冠多近。
vec3 flowerLight(vec3 c,vec3 at,vec3 see,float down,float m){
 float back=pow(max(dot(normalize(see),uSun),0.),3.);
 vec3 day=(c*(mix(.52,1.08,down)+.62*back)+vec3(.035,.028,.06))*mix(vec3(1.03,.98,1.06),vec3(.70,.54,.66),uDusk)*mix(vec3(1.),vec3(.90,.84,.96),uDawn)+c*vec3(1.,.50,.26)*uDusk*(.16+.85*back)+c*vec3(1.,.72,.40)*uDawn*(.10+.8*back);
 float n=floor(m/RINGW)+1.;
 vec3 night=c*vec3(.15,.18,.38)*.62+c*vec3(1.35,.66,.34)*ringLit(n)*mix(.10,1.05,down*down)*(.75+.35*wn(at.xz/14.));
 float w=wave(m);return mix(day,night,uNight)+(c*.5+.18)*mix(vec3(1.,.86,.94),vec3(.80,.62,1.15),uNight)*w*mix(.55,.42,uNight);}
`;

// 花串的畫法。p 是這一片上的公尺座標，往下為正；col 是花色，age 是從上到下零到一。
const racemeGLSL = `
vec4 raceme(vec2 uv,float wide,float long_,float pitch,float seed,vec3 col,float px){
 float x=uv.x*wide/pitch,i=floor(x),fx=(fract(x)-.5)*pitch,y=uv.y*long_,h=chaos(vec2(i,seed)),e=(i+.5)*pitch/wide*2.-1.,rl=long_*mix(.45,1.,h)*(1.-.68*e*e*min(1.,wide*.25));
 fx+=.10*pitch*sin(y*.7+h*9.+uClock*.9);
 float t=y/rl;if(t>1.)return vec4(0.);
 float rad=pitch*.5*(1.-.92*t*t)*(.80+.20*h);if(abs(fx)>rad)return vec4(0.);
 float s=pitch*.23;vec2 q=vec2(fx/s,y/(s*.82));float row=floor(q.y);q.x+=.5*mod(row,2.)+h;vec2 id=vec2(floor(q.x),row),g=vec2(fract(q.x)-.5,fract(q.y)-.5);
 float near=clamp(1.25-px/s*1.6,0.,1.),d=length(g*vec2(1.,1.1)),k=chaos(id+h*31.);
 if(near>.15&&d>.40+.22*k&&abs(fx)>rad*.42)return vec4(0.);
 // 一朵一朵：上緣亮、花心帶黃、底下壓暗。
 float lit=mix(.94,(.74+.44*smoothstep(.55,.05,d))*(.78+.44*k)*(1.-.28*smoothstep(.1,.5,g.y)),near);
 vec3 c=mix(mix(col,vec3(.92,.82,1.),.34),col*.86,smoothstep(.05,.9,t));
 c=mix(c,vec3(1.,.90,.55),near*.55*smoothstep(.13,.04,length(g-vec2(0.,-.06)))*(1.-t));
 return vec4(c*lit*(1.-.38*pow(abs(fx)/rad,2.)),1.);}
`;

export function createWisteria({ parent, light }) {
  const root = new T.Group();
  root.name = 'wisteria';
  parent.add(root);
  const meshes = [];
  const baked = new T.DataTexture(Uint16Array.from(bake(), T.DataUtils.toHalfFloat), MAP.size, MAP.size, T.RGBAFormat, T.HalfFloatType);
  baked.minFilter = baked.magFilter = T.LinearFilter;
  baked.needsUpdate = true;
  const u = {
    uClock: breath.clock,
    uNight: { value: 0 },
    uDusk: { value: 0 },
    uDawn: { value: 0 },
    uWave: { value: -200 },
    uGust: { value: new T.Vector3() },
    uForge: { value: new T.Vector2(1e5, 1e5) },
    uRite: { value: -99 },
    uCleared: { value: 0 },
    uVeil: { value: 0 },
    uEye: { value: new T.Vector3() },
    uSun: { value: new T.Vector3(0.3, 0.8, 0.4).normalize() },
    uMist: { value: new T.Color(0xd8d0ee) },
    uWon: breath.won,
    uCrown: { value: baked },
  };
  const keep = (m, name) => {
    m.name = 'wisteria-' + name;
    m.frustumCulled = false;
    m.userData.lively = true;
    if (m.isInstancedMesh) m.userData.live = true;
    root.add(m);
    meshes.push(m);
    return m;
  };
  // 一片原型畫很多次。data 是 { 名稱: [每份幾個數, 陣列] }。
  const many = (geo, count, data, material, name) => {
    const g = new T.InstancedBufferGeometry();
    g.index = geo.index;
    for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    for (const k in data) g.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(data[k][1]), data[k][0]));
    g.instanceCount = count;
    return keep(new T.Mesh(g, material), name);
  };
  const shader = (o) => new T.ShaderMaterial({ side: T.DoubleSide, ...o, uniforms: { ...u, ...(o.uniforms ?? {}) }, vertexShader: common + o.vertexShader, fragmentShader: common + o.fragmentShader });
  // 從近到遠排的格子，近的先畫，後面被擋住的就不用再算。
  const lattice = (reach) => {
    const list = [];
    for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) if (hypot(i, j) <= reach + 0.2) list.push([i, j]);
    return list.sort((a, b) => hypot(...a) - hypot(...b));
  };

  // ---- 花冠的底面：從街上抬頭看到的那一面 ----
  {
    const radial = 84,
      around = 168,
      p = [],
      i = [];
    for (let a = 0; a <= radial; a++) for (let b = 0; b <= around; b++) {
      const r = 8 + 1100 * (a / radial) ** 1.2,
        t = (b / around) * 2 * PI;
      p.push(r * sin(t), 0, -r * cos(t));
    }
    for (let a = 0; a < radial; a++) for (let b = 0; b < around; b++) {
      const q = a * (around + 1) + b;
      i.push(q, q + 1, q + around + 2, q, q + around + 2, q + around + 1);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setIndex(i);
    keep(new T.Mesh(g, shader({
      vertexShader: `varying vec3 vAt;void main(){vec3 p=position;p.y=canopy(p.xz)+1.5;vAt=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `varying vec3 vAt;
void main(){vec2 p=vAt.xz;float d=distance(vAt,uEye);if(chaos(gl_FragCoord.xy)<uVeil)discard;
 float rag=5.*(cn(p*.31)-.5)+2.6*(cn(p*.9)-.5),in_=crown(p).y;if(in_+rag*.012<.05||length(p)+rag<${f(OCULUS)}||distance(p,uForge)+rag<8.5)discard;
 vec3 c=hue(p);float m=span(p);vec3 see=vAt-uEye;
 // 一簇簇花垂下來的樣子，越遠越融成一片。兩團花冠相接的地方壓暗，看得出一團一團。
 float px=fwidth(p.x)+fwidth(p.y),near=clamp(1.2-px*.22,0.,1.);float a=cn(p*.55),b=cn(p*1.9+7.),cl=mix(.6,a*.65+b*.35,near);
 c=mix(c,vec3(1.,.90,1.),.30*smoothstep(.5,.9,cl));c*=mix(.62,.30+1.05*cl,near)*mix(.56,1.,smoothstep(.10,.42,in_));
 vec3 o=flowerLight(c,vAt,see,.34+.3*cl,m);
 // 靠邊的花薄，天光透得進來。
 bool away=span(uEye.xz)>GATE;o+=c*vec3(1.,.90,1.)*smoothstep(.22,.05,in_)*(away?0.:mix(.55,.10,uNight))*mix(vec3(1.),vec3(1.,.70,.55),uDusk);
 // 花薄的地方：天光整片透進來，光柱從這裡落下去。
 {float k=hole(p+rag*.8,7.);if(k>0.){float e=cn(p*.8)*.6+cn(p*2.3)*.4;o=mix(o,mix(mix(c*1.1+.55,c*1.1+vec3(.62,.36,.26),uDusk),c*.35+vec3(.10,.13,.34),uNight)*(.72+.5*e),k*k*.9);}}
 // 花露映著燈：入夜一點一點的星，漩渦臂上最密。
 if(uNight+uDusk>.02){vec2 q=p*.42,i=floor(q),f_=fract(q)-.5-.7*(vec2(chaos(i+.2),chaos(i+.6))-.5);float h=chaos(i+3.7),tw=.5+.5*sin(uClock*(.6+1.7*h)+h*90.),sz=max(.035,px*.30);float star=smoothstep(sz,0.,length(f_))*step(.80-.36*arm(p),h)*clamp(.10/sz,.12,1.);o+=mix(vec3(1.,.86,.66),vec3(.82,.84,1.),chaos(i+8.))*star*(.25+.75*tw*tw)*max(uNight*.62,uDusk*.35)*2.1;}
 gl_FragColor=vec4(misty(o,away?d*.66:d),1.);}`,
    })), 'dome');
  }
  // ---- 花團：從城外、高處和花縫裡看得到的樹冠，一團疊著一團 ----
  {
    const o = puffs(),
      g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(o.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(o.n, 3));
    g.setAttribute('high', new T.Float32BufferAttribute(o.q, 3));
    g.setIndex(o.idx);
    u.puffs = keep(new T.Mesh(g, shader({
      vertexShader: `attribute vec3 high;varying vec3 vAt,vN;varying vec3 vHigh;void main(){vAt=position;vN=normal;vHigh=high;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 vAt,vN;varying vec3 vHigh;
// 團面上一串一串疊著垂的花：上寬下尖，上淺下深。col 是繞著團數第幾串。傳回亮度，負的是串和串中間的縫。
float strand(float col,float y,float s){float i=floor(col),x=fract(col)-.5,h=chaos(vec2(i,s)),v=y/9.5+h*5.+s,t=1.-fract(v),g=chaos(vec2(i+.5,floor(v)+s)),r=.56*(1.-.80*t*t)*(.85+.25*g);
 x+=.10*sin(t*5.+h*9.);if(abs(x)>r)return -1.;float e=x/r;vec2 pet=vec2(floor(x*7.+.5*mod(floor(t*15.),2.)),floor(t*15.));return mix(1.18,.60,t)*(1.-.42*e*e)*(.80+.40*chaos(pet+i*3.))*(.86+.28*g);}
void main(){vec2 p=vAt.xz;float d=distance(vAt,uEye);if(chaos(gl_FragCoord.xy)<uVeil)discard;
 float rag=5.*(cn(p*.31)-.5);if(length(p)+rag<${f(OCULUS)}||distance(p,uForge)+rag<9.)discard;
 vec3 N=normalize(vN),see=normalize(vAt-uEye);vec3 c=hue(p);float m=span(p);
 // 花紋從三個方向合起來，哪一面都不會拉長。
 vec3 T3=N*N;
 float px=fwidth(vAt.x)+fwidth(vAt.y)+fwidth(vAt.z),near=clamp(1.3-px*.10,0.,1.),far=clamp(1.3-px*.03,0.,1.);
 vec3 P=vAt+vHigh.y;
 #define TRI(s) (cn(P.zy/(s))*T3.x+cn(P.xz/(s))*T3.y+cn(P.xy/(s))*T3.z)
 float a=TRI(15.),b=TRI(5.3),e=TRI(1.9),q=mix(.5,a,far)*.42+mix(.5,b,near)*.36+mix(.5,e,clamp(1.2-px*.35,0.,1.))*.22;
 if(!gl_FrontFacing){
  // 從花洞裡看到的內側：背著天光，又薄又亮。
  vec3 day=mix(c*1.5+.18,vec3(1.45,1.24,1.36),.35+.45*q)*mix(vec3(1.),vec3(1.,.70,.58),uDusk),night=mix(c,vec3(.55,.62,1.),.5)*vec3(.42,.46,.86)*(.5+.7*q);float lid=max(smoothstep(95.,60.,length(p)),smoothstep(30.,14.,distance(p,uForge)));day*=mix(.42,1.,lid);night*=mix(.4,1.,lid);gl_FragColor=vec4(misty(mix(day,night,uNight)+wave(m)*.2*lid,d*.8),1.);return;}
 N=normalize(N+vec3(cn(P.zy/7.)-.5,cn(P.xz/7.+31.)-.5,cn(P.xy/7.+77.)-.5)*1.5*far+vec3(e-.5,b-.5,.5-e)*1.1*near);
 // 團頂的新花白一點，團縫裡深；偶爾夾幾叢嫩葉。
 c=mix(c,vec3(1.,.88,1.),(.10+.34*q*q)*(.35+.65*vHigh.x));c=mix(c,vec3(.30,.50,.14),smoothstep(.70,.82,cn(p/21.+40.))*(.4+.6*b)*.42*far);
 float sky=.5+.5*N.y,ao=mix(.58,1.,smoothstep(-.6,.6,N.y))*mix(.42,1.38,smoothstep(.22,.74,q))*mix(.80,1.,vHigh.x),s=max(dot(N,uSun),0.),thru=pow(max(dot(see,uSun),0.),3.)*(1.-abs(dot(N,see)));
 // 花串的紋理：近看一串一串，遠了融成一片。頂上朝天的那一面看到的是花串的頭。
 {float w=fwidth(vHigh.z),k=clamp(1.7-w*2.2,0.,1.)*smoothstep(.93,.70,normalize(vN).y);if(k>0.){float A=strand(vHigh.z,vAt.y,vHigh.y),B=strand(vHigh.z+.5,vAt.y+4.6,vHigh.y+3.);ao*=mix(1.,A>0.?A*1.12:B>0.?B*.84:.34,k);}}
 vec3 sun=mix(vec3(1.,.95,.90),vec3(1.,.58,.34),max(uDusk,uDawn*.6));
 vec3 day=c*ao*(mix(vec3(.46,.44,.58),vec3(.44,.30,.42),uDusk)*(.5+sky)+sun*(.95*s+.8*thru));
 float n=floor(m/RINGW)+1.;vec3 night=c*ao*vec3(.13,.15,.34)*(.5+sky)+c*vec3(1.1,.5,.24)*ringLit(n)*.30*smoothstep(.35,-.5,N.y)*(.5+q);
 // 從底下看的那一面、樹心天井的壁：花薄，光透得過來。
 float thin=max(smoothstep(.15,-.5,N.y)*.55,smoothstep(75.,26.,length(p)));day+=c*sun*thin*(.45+.5*q);
 // 邊緣毛毛的，不是一顆光滑的球。
 if(abs(dot(normalize(vN),see))<.34*cn(P.xz*.9+P.y*.7)*near)discard;
 gl_FragColor=vec4(misty(mix(day,night,uNight)+(c*.5+.1)*wave(m)*.35,d*.72),1.);}`,
    })), 'dome-puffs');
    // 團面上的花串。離得很遠時縮掉，只剩團的形狀。
    u.skip = [o.seen, o.idx.length, o.hung, o.tufts.length];
    u.tufts = many(new T.PlaneGeometry(1, 1, 4, 3).translate(0, -0.5, 0), o.tufts.length, { spot: [4, o.tufts.flatMap((v) => v.slice(0, 4))], size: [4, o.tufts.flatMap((v) => v.slice(4))] }, shader({
      vertexShader: `attribute vec4 spot,size;varying vec3 vAt;varying vec2 vUv;varying vec3 vCol;varying vec4 vSize;
void main(){float x=position.x,v=-position.y,d=distance(spot.xyz,uEye);vec2 ax=vec2(cos(spot.w),-sin(spot.w)),nr=vec2(sin(spot.w),cos(spot.w));
 float lean=fract(size.z*.618)-.5;ax=vec2(ax.x*cos(lean)-ax.y*sin(lean),ax.x*sin(lean)+ax.y*cos(lean));
 // 上緣是彎的，貼著圓圓的花團，不是一塊平板。
 vec3 p=vec3(spot.x,spot.y-v*size.y*(.7+.6*fract(size.z*.37))-x*x*size.x*(1.1+.5*lean),spot.z);p.xz+=ax*x*size.x+nr*(1.5+3.2*v-x*x*size.x*.5+.7*v*v*sin(uClock*.8+size.z));
 vAt=p;vUv=vec2(x+.5,v);vCol=hue(spot.xz)*(.66+.62*fract(size.z*.731));vSize=size;gl_Position=d>1500.?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `varying vec3 vAt;varying vec2 vUv;varying vec3 vCol;varying vec4 vSize;${racemeGLSL}
void main(){float d=distance(vAt,uEye);if(chaos(gl_FragCoord.xy+.5)<max(uVeil,smoothstep(1100.,1500.,d)))discard;float edge=vUv.x*2.-1.;if(vUv.y<.16*chaos(vec2(floor(vUv.x*vSize.x/1.35),vSize.z))+.10*edge*edge)discard;float px=(abs(dFdx(vUv.y))+abs(dFdy(vUv.y)))*vSize.y;vec4 k=raceme(vUv,vSize.x,vSize.y,1.35,vSize.z,mix(vCol*.94,vec3(1.,.86,1.),.04+.16*vSize.w),px);if(k.a<.5)discard;
 gl_FragColor=vec4(misty(flowerLight(k.rgb,vAt,vAt-uEye,(.35+.5*vUv.y)*(.65+.45*vSize.w),span(vAt.xz)),d*.72),1.);}`,
    }), 'dome-tufts');
  }

  // ---- 垂花：兩層，近的細、遠的寬，都跟著鏡頭走 ----
  const strip = new T.PlaneGeometry(1, 1, 4, 5).translate(0, -0.5, 0);
  const curtain = ({ cell, reach, wide, long: length, pitch, from = 0, to, layers = 1, low = 14 }, name) => {
    const grid = lattice(reach),
      cells = [],
      turn = [];
    for (const c of grid) for (let k = 0; k < layers; k++) (cells.push(...c), turn.push(k));
    return many(strip, turn.length, { cell: [2, cells], turn: [1, turn] }, shader({
      vertexShader: `attribute vec2 cell;attribute float turn;varying vec3 vAt;varying vec2 vUv;varying vec3 vCol;varying vec4 vSize;
void main(){vec2 c=floor(uEye.xz/${f(cell)})+cell,k=c+turn*37.;vec2 o=(c+.5+.84*(vec2(chaos(k+1.3),chaos(k+5.9))-.5))*${f(cell)};
 float h=chaos(k+2.2),yaw=chaos(k+8.1)*3.14159,W=${f(wide)}*(.75+.5*h),top=canopy(o)+4.,L=min(${f(length)}*(.55+.75*chaos(k+4.4)),top-${f(low)}),m=span(o),d=distance(o,uEye.xz);
 vec2 way=nave(o);if(way.x>120.)L*=mix(.42,1.,smoothstep(.15,1.,way.y));
 bool gone=crown(o).y<.07+W*.0012||length(o)<${f(OCULUS)}+W*.4||hole(o,.5)>.4||L<2.||d<${f(from)}||d>${f(to)};
 vec2 ax=vec2(cos(yaw),sin(yaw)),nr=vec2(-ax.y,ax.x);float x=position.x,v=-position.y;
 float push=wave(m);vec3 p=vec3(o.x,top-v*L,o.y);p.xz+=normalize(o+.01)*push*v*v*L*.22+ax*x*W+nr*(x*x*W*.55+v*v*1.3*sin(uClock*.7+o.x*.04+o.y*.05)+v*.6*sin(uClock*1.3+o.y*.11));
 vAt=p;vUv=vec2(x+.5,v);vCol=hue(o);vSize=vec4(W,L,chaos(k+6.6)*40.,m);gl_Position=gone?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `varying vec3 vAt;varying vec2 vUv;varying vec3 vCol;varying vec4 vSize;${racemeGLSL}
void main(){float d=distance(vAt,uEye);float edge=max(smoothstep(${f(from)}+18.,${f(from)},d)*${from ? '1.' : '0.'},smoothstep(${f(to)}-26.,${f(to)},d));if(chaos(gl_FragCoord.xy+.5)<max(uVeil,edge))discard;
 float px=(abs(dFdx(vUv.y))+abs(dFdy(vUv.y)))*vSize.y;vec4 k=raceme(vUv,vSize.x,vSize.y,${f(pitch)},vSize.z,vCol,px);if(k.a<.5)discard;
 gl_FragColor=vec4(misty(flowerLight(k.rgb,vAt,vAt-uEye,vUv.y,vSize.w),d),1.);}`,
    }), name);
  };
  curtain({ cell: 9.5, reach: 15, wide: 12, long: 22, pitch: 0.95, to: 142, layers: 2 }, 'curtain-near');
  curtain({ cell: 31, reach: 27, wide: 42, long: 30, pitch: 2.4, from: 104, to: 840 }, 'curtain-far');

  // ---- 花瀑：樹心周圍垂下來的巨大花簾，一層比一層長，像倒掛的花燈 ----
  {
    const fall = [];
    for (const [n, r, w, l, shift] of [[9, 38, 26, 96, 0], [12, 62, 34, 82, 0.3], [15, 92, 38, 58, 0.1]]) for (let k = 0; k < n; k++) {
      const a = ((k + shift + 0.12 * sin(k * 5)) / n) * 2 * PI,
        x = r * sin(a),
        z = -r * cos(a);
      fall.push([x, z, a, w * (0.8 + 0.35 * abs(sin(k * 2.3))), l * (0.7 + 0.55 * abs(sin(k * 1.9 + r))), k * 3.1 + r]);
    }
    // 另外四條街的街口各一道，望塔街留給孤塔。
    for (const i of [0, 2, 3, 4]) for (let k = -2; k <= 2; k++) ((o) => fall.push([o.x, o.z, i * step, 24, 62 - 13 * abs(k) + 4 * sin(k * 3 + i), i * 7 + k]))(world(i, 236 + 7 * abs(k), k * 17));
    // 灣口的花簾：街正上方最後那一團的邊，中間短、兩側長，像拉開的帷幕。
    {
      const o = lobes.filter((q) => q.tier === 3).sort((a, b) => abs(a.a - step) - abs(b.a - step))[0];
      for (let k = -13; k <= 13; k++) {
        const e = k * 0.085,
          x = o.x + o.R * 0.86 * sin(step + e),
          z = o.z - o.R * 0.86 * cos(step + e);
        fall.push([x, z, step + e, 15, 11 + 44 * (abs(k) / 13) ** 3 + 4 * sin(k * 2.1), k * 1.37 + 50]);
      }
    }
    many(new T.PlaneGeometry(1, 1, 8, 9).translate(0, -0.5, 0), fall.length, { spot: [3, fall.flatMap((o) => o.slice(0, 3))], size: [3, fall.flatMap((o) => o.slice(3))] }, shader({
      vertexShader: `attribute vec3 spot,size;varying vec3 vAt;varying vec2 vUv;varying vec3 vCol;varying vec4 vSize;
void main(){float x=position.x,v=-position.y,m=span(spot.xy),top=canopy(spot.xy)+6.;vec2 ax=vec2(cos(spot.z),sin(spot.z)),nr=vec2(sin(spot.z),-cos(spot.z));
 vec3 p=vec3(spot.x,top-v*size.y,spot.y);p.xz+=ax*x*size.x*(1.-.32*v)+nr*(x*x*size.x*.6-1.6*v+v*v*(1.5*sin(uClock*.45+size.z)+.8*sin(uClock*.9+x*5.+size.z))+wave(m)*v*v*7.);
 vAt=p;vUv=vec2(x+.5,v);vCol=hue(spot.xy);vSize=vec4(size,m);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `varying vec3 vAt;varying vec2 vUv;varying vec3 vCol;varying vec4 vSize;${racemeGLSL}
void main(){float d=distance(vAt,uEye);if(chaos(gl_FragCoord.xy+.5)<uVeil)discard;float px=(abs(dFdx(vUv.y))+abs(dFdy(vUv.y)))*vSize.y;vec4 k=raceme(vUv,vSize.x,vSize.y,2.6,vSize.z,mix(vCol,vec3(1.,.72,.92),.18+.62*vUv.y),px);if(k.a<.5)discard;
 vec3 c=flowerLight(k.rgb,vAt,vAt-uEye,.45+.55*vUv.y,vSize.w);c+=k.rgb*vUv.y*vUv.y*mix(vec3(.26,.20,.22),vec3(.60,.36,.42)*ringLit(3.),uNight);gl_FragColor=vec4(misty(c,d),1.);}`,
    }), 'cascade');
  }

  // ---- 固定掛著的花：屋簷、花拱 ----
  const hung = [];
  const hang = (x, y, z, yaw, w, l, seed) => hung.push([x, y, z, yaw, w, l, seed]);
  for (const o of arches)
    for (let k = 0; k < 15; k++) {
      const t = ((k + 0.5) / 15) * PI,
        x = -cos(t) * o.half,
        y = o.high * sin(t) ** 0.62,
        free = abs(x) < 4.6 ? 6.4 : 0.8,
        l = min(1.6 + 2.6 * abs(sin(k * 4.7 + o.r)), y - free);
      if (l < 0.5) continue;
      for (const s of [-0.35, 0.35]) hang(o.x + x * cos(step) + s * sin(step), y, o.z + x * sin(step) - s * cos(step), -step + 0.18 * sin(k * 3 + s * 9), 1.7, l, k * 3.1 + o.r);
    }
  // 轉移門是一只立著的梭：兩邊的框由腳往上鼓開，到頂交叉。t 由零到一，超過一是交叉以後翹起來的尾。
  const shuttle = (t) => [1.42 * (1 - t * t * t) + 2.15 * sin(PI * t ** 0.85), 0.5 + 12.6 * t];
  const atGate = (x, y, z) => [x * cos(step) - z * sin(step), y, x * sin(step) + z * cos(step)];
  for (const s of [-1, 1]) for (let k = 0; k < 13; k++) {
    const [x, y] = shuttle(0.60 + k * 0.032);
    hang(...atGate(s * (x + 0.3 + 0.25 * sin(k * 4.1)), y + 0.15, 0.75 * sin(k * 2.7 + s)), -step + k * 1.3, 0.62 + 0.3 * abs(sin(k * 3.1)), 0.7 + 1.5 * abs(sin(k * 5.3 + s)), k * 5 + s);
  }
  const kept = town.filter((q) => !q.ghost);
  const works = dress({ kept, hang });
  if (works.smoke[0]) u.uForge.value.set(works.smoke[0][0], works.smoke[0][2]);
  const fringe = (x, z, angle, hw, hd, y, seed) => {
    // 正面短、兩側長，門口上方讓開。
    const c = cos(angle),
      s = sin(angle),
      put = (px, pv, yaw, w, l, n) => hang(x + px * c + pv * s, y, z - px * s + pv * c, yaw, w, l, seed + n);
    for (let k = 0; k < 6; k++) {
      const px = -hw + ((k + 0.5) * 2 * hw) / 6;
      put(px, hd + 0.62, angle, hw / 2.7, 0.8 + 1.3 * abs(sin(seed + k * 2.3)) * (abs(px) > hw * 0.5 ? 1.7 : 0.8), k);
    }
    for (const e of [-1, 1]) for (let k = 0; k < 4; k++) put(e * (hw + 0.3), -hd + ((k + 0.5) * 2 * hd) / 4, angle + PI / 2, hd / 1.9, 1.3 + 2.2 * abs(sin(seed * 2 + k * 1.7 + e)), 10 + k + e);
  };
  for (const q of kept) if (!q.court && !['H2L28-01', 'A38', 'S2R11'].includes(q.id)) fringe(q.east, q.south, q.angle, q.width / 2, q.depth / 2, q.h + 0.25, q.seed % 97);
  for (const o of plazaHalls) {
    const b = hallBox(o);
    fringe(b.x, b.z, b.angle, o.hw, o.hd, o.h - 2, 31);
  }
  many(strip, hung.length, { spot: [4, hung.flatMap((o) => o.slice(0, 4))], size: [3, hung.flatMap((o) => o.slice(4))] }, shader({
    vertexShader: `attribute vec4 spot;attribute vec3 size;varying vec3 vAt;varying vec2 vUv;varying vec3 vCol;varying vec4 vSize;
void main(){float x=position.x,v=-position.y;vec3 p=vec3(spot.x,spot.y-v*size.y,spot.z);vec2 ax=vec2(cos(spot.w),-sin(spot.w)),nr=vec2(sin(spot.w),cos(spot.w));p.xz+=ax*x*size.x+nr*(v*v*.22*sin(uClock*1.1+spot.x*.3+spot.z*.2));
 // 人走近，花簾往兩邊讓。
 vec2 away=p.xz-uEye.xz;float r=length(away);p.xz+=away/max(r,.1)*.55*v*smoothstep(3.2,.6,r);
 vAt=p;vUv=vec2(x+.5,v);vCol=size.z<0.?vec3(.96,.93,.98):mix(hue(spot.xz),vec3(.95,.86,1.),.14);vSize=vec4(size.xy,abs(size.z),span(spot.xz));gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying vec3 vAt;varying vec2 vUv;varying vec3 vCol;varying vec4 vSize;${racemeGLSL}
void main(){if(vUv.y*vSize.y<.55*chaos(vec2(floor(vUv.x*vSize.x/.42),vSize.z))*min(1.,vSize.y*.5)+.5*pow(abs(vUv.x*2.-1.),3.)*min(1.,vSize.y*.4))discard;float d=distance(vAt,uEye),px=(abs(dFdx(vUv.y))+abs(dFdy(vUv.y)))*vSize.y;vec4 k=raceme(vUv,vSize.x,vSize.y,.42,vSize.z,vCol,px);if(k.a<.5)discard;gl_FragColor=vec4(misty(flowerLight(k.rgb,vAt,vAt-uEye,.55+.45*vUv.y,vSize.w),d),1.);}`,
  }), 'hung');

  // ---- 房子的外形、招牌和長椅 ----
  {
    const m = keep(new T.Mesh(works.craft.geometry(), workMaterial(u, common)), 'works');
    m.frustumCulled = false;
    m.castShadow = m.receiveShadow = true;
  }

  // ---- 樹幹 ----
  // 樹的霧和花冠用同一種，遠遠看過去樹幹和花才是同一棵。
  const bark = new T.MeshStandardMaterial({ color: 0x6b4f3f, roughness: 0.95, fog: false });
  bark.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'varying vec3 vW;varying vec2 vGrain;\n' + s.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
 {vec4 w=vec4(transformed,1.);
 #ifdef USE_INSTANCING
  w=instanceMatrix*w;
 #endif
 vW=(modelMatrix*w).xyz;vGrain=uv;}`);
    s.fragmentShader = common + 'varying vec3 vW;varying vec2 vGrain;\n' + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
 {float g=cn(vec2(vGrain.x*26.+1.5*cn(vGrain*9.),vGrain.y*.55)),q=cn(vec2(vGrain.x*70.,vGrain.y*2.3));float near=smoothstep(60.,8.,distance(vW,uEye)),r=cn(vec2(vGrain.x*58.+2.*cn(vGrain*vec2(14.,3.)),vGrain.y*3.1)),k=cn(vW.xy*2.3+vW.z*1.7)*.6+.4*cn(vW.zy*6.1+vW.x);diffuseColor.rgb*=(.46+.80*g+.30*q)*mix(1.,(.62+.5*k)*(.55+.9*smoothstep(.18,.62,r)),near);
 float moss=smoothstep(9.,0.,vW.y)*smoothstep(.45,.75,cn(vW.xz*.5+vW.y*.3));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.22,.07),moss*.7);}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
 {float n=floor(span(vW.xz)/RINGW)+1.;totalEmissiveRadiance+=diffuseColor.rgb*(vec3(.86,.44,.25)*uNight*ringLit(n)*(.22+.85*exp(-abs(vW.y-8.)*.07))+vec3(.20,.17,.30)*(1.-uNight)*.55);}`);
  };
  {
    const was = bark.onBeforeCompile;
    bark.onBeforeCompile = (s) => {
      was(s);
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb=misty(gl_FragColor.rgb,distance(vW,uEye)*.72);');
    };
  }
  bark.customProgramCacheKey = () => 'wisteria-bark';
  // 沿曲線掃出一根枝。at(t) 給中心和半徑。
  const limb = (b, at, nu, nv) => {
    const base = b.p.length / 3,
      up = new T.Vector3(0, 1, 0),
      side = new T.Vector3(1, 0, 0),
      P = (t) => new T.Vector3(...at(t).slice(0, 3));
    let long = 0,
      last = null,
      keepSide = null;
    for (let i = 0; i <= nu; i++) {
      const t = i / nu,
        o = P(t),
        d = P(min(1, t + 0.01)).sub(P(max(0, t - 0.01))).normalize(),
        a = (keepSide ? keepSide.clone().addScaledVector(d, -keepSide.dot(d)) : new T.Vector3().crossVectors(d, abs(d.y) < 0.95 ? up : side)).normalize(),
        c = new T.Vector3().crossVectors(d, a),
        r = at(t)[3];
      if (last) long += o.distanceTo(last);
      last = o;
      keepSide = a;
      for (let j = 0; j <= nv; j++) {
        const e = (j / nv) * 2 * PI,
          x = a.x * cos(e) + c.x * sin(e),
          y = a.y * cos(e) + c.y * sin(e),
          z = a.z * cos(e) + c.z * sin(e);
        b.p.push(o.x + x * r, o.y + y * r, o.z + z * r);
        b.n.push(x, y, z);
        b.u.push(j / nv, long);
      }
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const q = base + i * (nv + 1) + j;
      b.i.push(q, q + nv + 1, q + 1, q + 1, q + nv + 1, q + nv + 2);
    }
  };
  const wood = (b) => {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(b.u, 2));
    g.setIndex(b.i);
    return g;
  };
  const empty = () => ({ p: [], n: [], u: [], i: [] });
  const bez = (a, b, c, d, t) => a.map((_, k) => a[k] * (1 - t) ** 3 + 3 * b[k] * t * (1 - t) ** 2 + 3 * c[k] * t * t * (1 - t) + d[k] * t ** 3);
  {
    const b = empty(),
      P = (a, r, y) => [r * sin(a), y, -r * cos(a)];
    feet.forEach((o, i) => {
      const a = atan2(o.x, -o.z),
        r = hypot(o.x, o.z),
        A = P(a, r, -2),
        B = P(a + 0.1, r * 0.9, 74),
        C = P(a + 0.6, r * 0.42, 138),
        D = P(a + 1.7, OCULUS + 7, 205);
      const way = (t) => bez(A, B, C, D, t);
      // 三股藤互相絞著往上。
      for (let s = 0; s < 3; s++) {
        const ph = (s * 2 * PI) / 3 + i;
        limb(b, (t) => {
          const p = way(t),
            q = way(min(1, t + 0.01)),
            w = way(max(0, t - 0.01)),
            d = new T.Vector3(q[0] - w[0], q[1] - w[1], q[2] - w[2]).normalize(),
            e = new T.Vector3().crossVectors(d, new T.Vector3(0, 1, 0.01)).normalize(),
            c = new T.Vector3().crossVectors(d, e),
            g = ph + t * 9.5,
            k = 4.9 * (1 - 0.16 * t);
          return [p[0] + (e.x * cos(g) + c.x * sin(g)) * k, p[1] + (e.y * cos(g) + c.y * sin(g)) * k, p[2] + (e.z * cos(g) + c.z * sin(g)) * k, (5.4 * (1 - 0.2 * t) + 5 * max(0, 1 - t * 9) ** 2) * (1 + 0.05 * sin(t * 40 + s))];
        }, 56, 18);
      }
      // 樹根在地面上散開。
      for (let k = 0; k < 7; k++) {
        const e = a + PI * 0 + (k - 3) * 0.9 + 0.2 * sin(k * 5 + i),
          L = 9 + 5 * abs(sin(k * 2.1 + i));
        limb(b, (t) => [o.x + sin(e + 0.35 * t) * (5 + L * t), 2.6 * (1 - t) ** 1.6 - 1.1 * t + 0.25 * sin(t * 9 + k) * (1 - t), o.z - cos(e + 0.35 * t) * (5 + L * t), 2.5 * (1 - t) ** 0.8 + 0.12], 16, 10);
      }
      // 樹心那五團，各接一股主幹。
      const o0 = lobes[i],
        from = way(0.74),
        to = [o0.x, canopy(o0.x, o0.z) - 3, o0.z];
      limb(b, (t) => bez(from, [from[0] * 1.3, from[1] + 22, from[2] * 1.3], [to[0] * 0.8, to[1] - 4, to[2] * 0.8], to, t).concat(6.6 * (1 - 0.3 * t)), 18, 10);
    });
    // 枝幹照真的樹分：一層接一層，越分越細，貼著花冠底面走，不穿出去。
    const thick = [6.2, 5.2, 3.7, 2.6, 1.9, 1.3],
      node = (o) => [o.x, canopy(o.x, o.z) - 3, o.z],
      under = (v, r) => [v[0], min(v[1], canopy(v[0], v[2]) - r * 0.55), v[2]];
    for (const o of lobes) {
      const q = parentOf(o);
      if (q) {
        const A = node(q),
          D = node(o),
          L = hypot(D[0] - A[0], D[2] - A[2]),
          // 先順著上一段的方向走，再彎過去。
          out = [q.x / (hypot(q.x, q.z) || 1), q.z / (hypot(q.x, q.z) || 1)],
          B = [A[0] + out[0] * L * 0.36, A[1] + 3, A[2] + out[1] * L * 0.36],
          C = [D[0] - (D[0] - A[0]) * 0.3, D[1] + 5, D[2] - (D[2] - A[2]) * 0.3],
          r0 = thick[o.tier - 1],
          r1 = thick[o.tier];
        limb(b, (t) => {
          const r = r0 + (r1 - r0) * t,
            v = bez(A, B, C, D, t);
          v[0] += 4 * sin(t * 7 + o.id) * t * (1 - t) * 4;
          v[2] += 4 * cos(t * 6 + o.id * 2) * t * (1 - t) * 4;
          return [...under(v, r), r * min(1, 0.25 + t * 10)];
        }, 20, 8);
      }
      // 枝頭散開的細枝，撐起這一團。
      const n = o.tier ? 6 : 7,
        r0 = thick[o.tier] * 0.62;
      for (let k = 0; k < n; k++) {
        const e = o.a + (k / n) * 2 * PI + 0.4 * sin(k * 3 + o.id),
          R = o.R * (0.66 + 0.2 * abs(sin(k * 2.3 + o.id)));
        limb(b, (t) => {
          const w = e + 0.5 * t * sin(k + o.id),
            r = r0 * (1 - 0.86 * t);
          return [...under([o.x + sin(w) * R * t, 1e4, o.z - cos(w) * R * t], r), r];
        }, 10, 5);
      }
    }
    const m = keep(new T.Mesh(wood(b), bark), 'trunks');
    m.castShadow = false;
    m.receiveShadow = false;
  }
  {
    // 氣根柱的原型高一公尺，依花冠高度拉長。三股絞到頂，細枝從不同高度離開，貼著花冠底面攤平。
    const b = empty();
    for (let s = 0; s < 3; s++) limb(b, (t) => [0.56 * cos(s * 2.094 + t * 8) * (1 - 0.55 * t), 14 * 1.05 * t, 0.56 * sin(s * 2.094 + t * 8) * (1 - 0.55 * t), 0.58 * (1 - 0.74 * t) + 0.9 * max(0, 1 - t * 12) ** 2], 13, 6);
    for (let k = 0; k < 8; k++) {
      const e = k * 2.4 + 0.3 * sin(k * 5),
        y0 = 0.42 + 0.065 * k,
        out = 8 + 6 * abs(sin(k * 2.3 + 1));
      limb(b, (t) => [sin(e + t * 0.8) * (0.2 + out * t), 14 * (y0 + (1.06 - y0) * sin(min(1, t * 1.35) * PI * 0.5) ** 1.15), cos(e + t * 0.8) * (0.2 + out * t), 0.42 * (1 - t) ** 1.1 + 0.05], 9, 5);
    }
    // 先用接近真實的比例做，再壓回一公尺，枝條才不會跟著被拉寬。
    for (let k = 1; k < b.p.length; k += 3) ((b.p[k] /= 14), (b.n[k] *= 14));
    const g = wood(b),
      m = new T.InstancedMesh(g, bark, pillars.length),
      o = new T.Object3D();
    pillars.forEach((q, k) => {
      o.position.set(q.x, -0.5, q.z);
      o.rotation.y = q.turn;
      o.scale.set(q.r, q.h + 2, q.r);
      o.updateMatrix();
      m.setMatrixAt(k, o.matrix);
    });
    keep(m, 'pillars');
    const ab = empty();
    for (const q of arches) limb(ab, (t) => {
      const e = t * PI,
        x = -cos(e) * q.half;
      return [q.x + x * cos(step), q.high * sin(e) ** 0.62, q.z + x * sin(step), 0.2 + 0.05 * sin(t * 40)];
    }, 30, 6);
    keep(new T.Mesh(wood(ab), bark), 'arches');
  }

  // ---- 地面：一張平面，石、花圃、水和年輪都在著色器裡 ----
  // 先把「哪裡是鋪石」存成一張小圖：離街道、房子和任務點多遠。
  const SIZE = 1024,
    WIDE = 1840,
    plan = new Uint8Array(SIZE * SIZE);
  {
    const far = 30,
      unit = WIDE / SIZE,
      field = new Float32Array(SIZE * SIZE).fill(far);
    const draw = (x0, z0, x1, z1, fn) => {
      const a = max(0, floor((x0 - far) / unit + SIZE / 2)),
        b = min(SIZE - 1, floor((x1 + far) / unit + SIZE / 2)),
        c = max(0, floor((z0 - far) / unit + SIZE / 2)),
        d = min(SIZE - 1, floor((z1 + far) / unit + SIZE / 2));
      for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) {
        const v = fn((i + 0.5 - SIZE / 2) * unit, (j + 0.5 - SIZE / 2) * unit);
        if (v < field[j * SIZE + i]) field[j * SIZE + i] = v;
      }
    };
    const path = (A, B, w) => draw(min(A[0], B[0]), min(A[1], B[1]), max(A[0], B[0]), max(A[1], B[1]), (x, z) => {
      const dx = B[0] - A[0],
        dz = B[1] - A[1],
        t = min(1, max(0, ((x - A[0]) * dx + (z - A[1]) * dz) / (dx * dx + dz * dz || 1)));
      return hypot(x - A[0] - dx * t, z - A[1] - dz * t) - w;
    });
    const disc = (x, z, r) => draw(x - r, z - r, x + r, z + r, (X, Z) => hypot(X - x, Z - z) - r);
    const block = (x, z, a, hw, hd, pad) => draw(x - hw - hd, z - hw - hd, x + hw + hd, z + hw + hd, (X, Z) => {
      const dx = X - x,
        dz = Z - z,
        p = abs(dx * cos(a) - dz * sin(a)) - hw - pad,
        q = abs(dx * sin(a) + dz * cos(a)) - hd - pad;
      return hypot(max(p, 0), max(q, 0)) + min(0, max(p, q));
    });
    lines.forEach((l, i) => {
      const pts = [[12, l[0][1] * 0.3], ...l].map(([r, x]) => ((p) => [p.x, p.z])(world(i, r, x)));
      for (let k = 1; k < pts.length; k++) path(pts[k - 1], pts[k], i === 1 ? 6.4 : 6);
    });
    for (const q of kept) block(q.east, q.south, q.angle, q.width / 2, q.depth / 2, 3);
    for (const o of plazaHalls) ((b) => block(b.x, b.z, b.angle, b.hw, b.hd, 5))(hallBox(o));
    block(consignBox.x, consignBox.z, consignBox.angle, consignBox.hw, consignBox.hd, 5);
    for (const p of anchors()) disc(p.x, p.z, 3);
    for (const o of benches) disc(o.x, o.z, 2.1);
    for (const r of walks) for (let k = 1; k < r.points.length; k++) path(r.points[k - 1], r.points[k], 2);
    // 城門內側的石板地。
    for (let i = 0; i < 5; i++) ((p) => block(p.x, p.z, -i * step, i === 1 ? 62 : 24, 42, 0))(world(i, gate - 40, 0));
    // 每一圈的小徑，從年輪的內緣走得通。
    disc(0, 0, 74);
    for (let k = 0; k < field.length; k++) plan[k] = min(255, max(0, Math.round((field[k] / (far * 2) + 0.5) * 255)));
  }
  const map = new T.DataTexture(plan, SIZE, SIZE, T.RedFormat, T.UnsignedByteType);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  const planned = { uPlan: { value: map } };
  const landGLSL = `uniform sampler2D uPlan;
float paved(vec2 p){return (texture2D(uPlan,p/${f(WIDE)}+.5).r-.5)*60.;}
// 草地和石地的交界，負的在草裡。離年輪一公尺多、離街道和房子一公尺多才長草，邊緣參差不齊。
float meadow(vec2 p,float m){float b=(.5-abs(fract(m/RINGW)-.5))*RINGW;return max(1.5-b,1.3-paved(p))+(cn(p*.37)-.5)*1.7+(cn(p*1.6+9.)-.5)*.55;}
// 花河：x 離岸多遠（負的在水裡），y 沿河多遠，z 是橫向的正負一。
float streamAt(float u){float k=smoothstep(120.,190.,u);return -25.-15.*(1.-smoothstep(79.,128.,u))+(3.2*sin(u/33.)+1.6*sin(u/12.7))*k-8.*smoothstep(780.,865.,u);}
float streamWide(float u){return 2.7+.8*sin(u/21.+1.);}
vec3 stream(vec2 p){float u=p.x*${f(sin(step))}-p.y*${f(cos(step))},x=p.x*${f(cos(step))}+p.y*${f(sin(step))};if(u<66.||u>896.||x<-56.||x>-10.)return vec3(99.,0.,0.);
 float c=streamAt(u),w=streamWide(u),s=(streamAt(u+.5)-c)*2.,d=abs(x-c)/sqrt(1.+s*s)-w;d=max(d,u-${f(STREAM.to)});if(u<${f(STREAM.from)})d=99.;
 d=min(d,length(vec2(u-${f(STREAM.from-2)},x-streamAt(${f(STREAM.from)})))-${f(STREAM.pool)});return vec3(d+.5*(cn(p*.8)-.5),u,(x-c)/w);}
// 池水有多深。零以下是岸上。
float pond(vec2 p,float e){return min(wn(p/29.+77.)+.05*cn(p*.6)-.74,(-e-2.2)*.05);}
// 花丛：x 是哪一種（0 羽扇豆、1 野草、3 白花），y 是多密。
vec2 bloomAt(vec2 p){float k=wn(p/21.+31.)+.10*(cn(p*.5)-.5),g=cn(p/4.3+5.)*.62+cn(p/1.4)*.38;return k<.38?vec2(1.,.55+.4*g):vec2(k<.68?0.:3.,smoothstep(.34,.56,g));}
// 羽扇豆的花色：一叢偏紫、一叢偏粉、一叢偏藍，街道那一境的顏色摻在裡面。
vec3 spikeHue(vec2 p,float h){float k=wn(p/9.+13.)+.35*(h-.5);vec3 c=mix(vec3(.22,.20,.86),vec3(.46,.17,.86),smoothstep(.25,.5,k));c=mix(c,vec3(.90,.30,.66),smoothstep(.55,.8,k));return mix(c,tintOf(sectorOf(p)),.10+.28*step(.8,h));}
// 亂石：x 離石縫多遠（公尺），yz 是哪一塊。
vec3 flags(vec2 p,float size){vec2 q=p/size,i=floor(q),f=q-i,g=vec2(0.),r=vec2(0.);float best=9.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(x,y),v=o+.5+.78*(vec2(chaos(i+o+1.3),chaos(i+o+7.9))-.5)-f;float d=dot(v,v);if(d<best){best=d;g=o;r=v;}}
 float e=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=g+vec2(x,y),v=o+.5+.78*(vec2(chaos(i+o+1.3),chaos(i+o+7.9))-.5)-f;if(dot(v-r,v-r)>.0001)e=min(e,dot(.5*(v+r),normalize(v-r)));}
 return vec3(e*size,i+g);}
// 門前的編結：五股石帶互相壓過去。x 是離帶子中線多遠，y 是上下，z 是沿著帶子走了多遠。
vec3 braid(float r,float th,float R,float A,float k){vec3 o=vec3(9.,0.,0.);for(float j=0.;j<2.;j++){float ph=k*th+j*3.14159,c=R+A*cos(ph),sl=A*k*sin(ph)/max(r,1.),d=abs(r-c)/sqrt(1.+sl*sl);float up=cos(ph-1.5708+floor(mod((k*th+j*3.14159)/3.14159,2.))*3.14159);
  float over=step(.5,mod(floor((k*th)/3.14159)+j,2.));float z=d-over*.9*step(d,.62);if(z<o.x-o.y*.9*step(o.x,.62))o=vec3(d,over,th*r+j*3.);}return o;}
`;
  const ground = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
  ground.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, planned, { lampHour: dusk });
    s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n vW=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = common + landGLSL + `varying vec3 vW;float gWet=0.,gGlint=0.,gH=0.;vec2 gTilt=vec2(0.);vec3 gAdd=vec3(0.);
` + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
 {vec2 p=vW.xz;float d=distance(vW,uEye),px=fwidth(p.x)+fwidth(p.y),m=span(p),q=m/RINGW,n=min(floor(q)+1.,43.),fr=fract(q),r=length(p),th=atan(p.x,-p.y);
 float near=clamp(1.25-px*.8,0.,1.),fine=cn(p*3.3),mid=cn(p*.8+9.),grain=cn(p*23.)*.6+cn(p*61.)*.4;
 float e=m<GATE-12.?meadow(p,m):2.,pv=paved(p),deep=pond(p,e);
 // 苔：街心踩得多，乾淨；越靠近草地越厚。
 float worn=smoothstep(3.5,-4.,pv)*smoothstep(1.,4.,e)*.6+.25,mossy=clamp(smoothstep(2.6,-.2,e)+.8*smoothstep(.62,.88,mid*.55+cn(p*.17)*.6)-worn*.5,0.,1.);
 vec3 moss=mix(vec3(.035,.075,.018),vec3(.15,.235,.045),fine*.55+grain*.5);
 // 青石：一塊一塊大小不一，冷灰、暖灰和一點藤紫。
 // 石頭順著年輪鋪，每圈重新起頭，接縫藏在年輪石底下。
 vec2 lay2=n<4.5?p:vec2(th*(n-.5)*RINGW*mix(1.,1.155,smoothstep(300.,GATE,r)),m)*vec2(.66,1.)+n*vec2(7.3,0.);vec3 st=flags(lay2+.22*vec2(cn(p*.7),cn(p*.7+4.)),1.32);float id=chaos(st.yz+.7),id2=chaos(st.yz+5.1);st.x+=near*((cn(p*7.)-.5)*.055+(fine-.5)*.05);
 vec3 rock=mix(mix(vec3(.235,.24,.265),vec3(.36,.335,.30),id),vec3(.30,.265,.35),step(.72,id2)*.75)*(.72+.56*id2);
 rock*=mix(1.,(.62+.76*grain)*(.80+.40*fine)*(1.+.16*sin(dot(p,vec2(sin(id*6.28),cos(id*6.28)))*(9.+14.*id2)+4.*fine)),near);rock=mix(rock,vec3(.34,.37,.27),.45*near*smoothstep(.66,.80,cn(p*5.3+id*40.)));
 float vein=abs(cn(p*1.9+id*30.)-.5);rock*=1.-.30*near*smoothstep(.022,.0,vein)*step(.55,id);
 float gapw=mix(.028,.22,mossy*mossy)+.05*(fine-.5),join=smoothstep(gapw+.05+px*.6,gapw-.01,st.x);
 float cover=max(join*mix(.55,1.,near),smoothstep(.55,.95,mossy+.35*(fine-.5)));
 float green=smoothstep(.30,.62,cn(p*.75+6.)*.7+mossy*.8);vec3 dirt=mix(vec3(.060,.054,.050),vec3(.13,.115,.10),grain);
 vec3 c=mix(rock*mix(1.,smoothstep(-.02,.16,st.x-gapw)*.5+.5,near),mix(dirt,moss,max(green,smoothstep(.55,.95,mossy))),cover);
 gH=near*(smoothstep(gapw-.02,gapw+.09,st.x)*(.030+.022*id2+.030*dot(fract(p*.5)-.5,vec2(sin(id*6.28),cos(id*6.28)))*0.)*(1.-cover*.5)+.006*grain+.010*fine+cover*.012*grain);
 // 每塊石頭歪得不一樣，受光就不一樣。
 gTilt=(vec2(id,id2)-.5)*.34*(1.-cover)*(1.-.5*smoothstep(20.,120.,d));
 // 年輪：一圈窄長的淺石，嵌在亂石中間。
 float b0=abs(fr-.5)*-1.+.5;b0*=RINGW;float seg=th*m/1.9+n*.37,sj=min(fract(seg),1.-fract(seg))*1.9,cw=.26+.05*(chaos(vec2(floor(seg),n))-.5);
 float course=smoothstep(cw+.02+px*.5,cw-.01,b0)*smoothstep(0.,.03,sj-.02*near)*step(9.,r);vec3 pale=vec3(.50,.47,.46)*(.80+.34*chaos(vec2(floor(seg),n+3.)))*mix(1.,.72+.56*grain,near);
 course*=1.-.75*smoothstep(.55,.85,mossy+.5*(mid-.5));c=mix(c,pale,course*clamp(.5/(px+.2),.35,1.));gH+=near*course*.022;gGlint=0.;
 // 門前的編結。
 if(r<23.){vec3 k1=braid(r,th,8.3,1.5,7.5),k2=braid(r,th,15.4,5.3,2.5);vec3 kk=k1.x<k2.x?k1:k2;float w=k1.x<k2.x?.34:.78,bd=kk.x-w;float in1=smoothstep(.02+px*.4,-.02,bd),edge=smoothstep(.10,.02,abs(bd+.10));
  vec3 peb=mix(vec3(.095,.11,.115),vec3(.22,.225,.23),chaos(flags(p,.17).yz));float pe=flags(p,.17).x;peb*=mix(.9,smoothstep(0.,.05,pe)*1.1,near);float lay=smoothstep(22.6,21.9,r)*smoothstep(5.2,5.6,r);
  vec3 kc=mix(peb,vec3(.56,.52,.50)*(.84+.26*chaos(vec2(floor(kk.z/1.3),w)))*mix(1.,.74+.5*grain,near),in1);kc=mix(kc,vec3(.42,.25,.09),edge*in1*.85);kc*=1.-.45*smoothstep(.34,.0,bd)*step(0.,bd);kc=mix(kc,moss,.8*smoothstep(.72,.86,mid*.7+fine*.35)*(1.-in1*.7));
  c=mix(c,kc,lay);gH=mix(gH,near*(in1*.035+(1.-in1)*smoothstep(0.,.05,pe)*.012+grain*.004),lay);gGlint=edge*in1*lay;gTilt*=1.-lay;
  // 外圈收邊的一道石。
  float rim=smoothstep(.34+px*.4,.30,abs(r-22.))*smoothstep(0.,.03,min(fract(th*14.),1.-fract(th*14.))*1.5-.02);c=mix(c,pale,rim);gH+=near*rim*.03;}
 // 草地、花叢和池水。遠處的顏色和真的花對得上，走近只是變清楚。
 vec3 col=hue(p);float bed=smoothstep(.12+px,-.22-px,e);
 if(bed>0.){vec2 w=bloomAt(p);vec3 turf=mix(vec3(.045,.095,.02),vec3(.17,.26,.055),fine*.5+mid*.3+grain*.25);vec3 fl=w.x<.5?spikeHue(p,chaos(floor(p*2.)))*.62:w.x<1.5?vec3(.24,.32,.09):vec3(.70,.66,.76);
  float far=smoothstep(14.,60.,d);vec3 g=mix(turf,fl,w.y*mix(.10,.72,far)*(.75+.5*fine));gH*=1.-bed;
  float wet=smoothstep(.0,.012,deep);float shore=smoothstep(-.035,-.004,deep)*(1.-wet);g=mix(g,mix(vec3(.20,.19,.20),vec3(.34,.32,.31),chaos(flags(p,.55).yz))*(.6+.6*smoothstep(0.,.09,flags(p,.55).x)),shore);
  g=mix(g,mix(vec3(.035,.075,.075),vec3(.012,.035,.055),smoothstep(0.,.10,deep)),wet);gWet=wet*bed;gTilt*=1.-bed;c=mix(c,g,bed);}
 // 花河：水面上一筏一筏的花瓣，順著水往城門漂。年輪經過的地方是踏腳石。
 vec3 sv=stream(p);if(sv.x<1.5){vec3 peb=flags(p,.62),bank=mix(vec3(.17,.165,.175),vec3(.36,.34,.33),chaos(peb.yz))*(.55+.6*smoothstep(0.,.10,peb.x));bank=mix(bank,moss,smoothstep(.45,.75,cn(p*.9+3.)+.25*(sv.x-.5)));float sh=smoothstep(1.35+px,.85,sv.x),wt=smoothstep(.05+px,-.06,sv.x);c=mix(c,bank,sh);gTilt*=1.-sh;gH=mix(gH,near*(smoothstep(0.,.1,peb.x)*.03+grain*.01),sh);bed*=1.-sh;
  float w=streamWide(sv.y),al=sv.y-uClock*.62,ac=sv.z*w,lane=cn(vec2(al*.10,sv.z*2.3+4.))*.62+cn(vec2((sv.y-uClock*.75)*.42,ac*1.3))*.38,raft=smoothstep(.40,.60,lane+.16*sv.z*sv.z);
  vec3 wc=mix(vec3(.05,.13,.13),vec3(.010,.045,.085),smoothstep(0.,-1.1,sv.x));
  vec2 pc=mat2(.84,.54,-.54,.84)*vec2(al,ac+.35*cn(vec2(al*.8,ac)))*7.,pi=floor(pc),pf=fract(pc)-.5-.66*(vec2(chaos(pi+.3),chaos(pi+.7))-.5);float pw=chaos(pi+.9)*6.28+uClock*.2;pf=mat2(cos(pw),sin(pw),-sin(pw),cos(pw))*pf;
  float big=.045+.06*chaos(pi+.2),one=(1.-smoothstep(big,big+.02,pf.x*pf.x*.7+pf.y*pf.y*1.6))*step(chaos(pi),raft*.97+.03),far=raft*.62+.02,fl=mix(far,one,smoothstep(.13,.04,px))*wt;
  vec3 pcol=mix(mix(hue(p),vec3(.96,.38,.72),.55),vec3(1.,.84,.95),mix(.22,.15+.6*chaos(pi+.5),smoothstep(.13,.04,px)))*mix(1.,.72+.5*smoothstep(.13,.0,dot(pf,pf)),near);
  c=mix(c,mix(wc,pcol*.82,fl),wt);gWet=max(gWet*(1.-sh),wt*(1.-fl)*.62);gH*=1.-wt;
  // 踏腳石。
  vec2 k=vec2(b0*sign(fr-.5),mod(ac,1.3)-.65);float stone=smoothstep(.50+px,.46,length(k*vec2(.85,1.)))*wt;c=mix(c,pale*.95,stone);gWet*=1.-stone;}
 if(n>42.5){float gap=step(.5,fract(th*40.)),ln2=(1.-smoothstep(.25,.5+px,abs(m-(GATE-9.))))*mix(gap,1.,uCleared);c=mix(c,vec3(.50,.47,.46),ln2);}
 // 落花：風吹到苔上和石縫邊，一小片一小片，不平均。
 float drift=smoothstep(.50,.82,cn(p*.19+3.)*.6+cn(p*.9)*.5)*(.35+.65*cover);vec2 pc=p*8.5,pi=floor(pc),pf=fract(pc)-.5-.55*(vec2(chaos(pi+.3),chaos(pi+.7))-.5);float pw=chaos(pi+.9)*6.28;pf=mat2(cos(pw),sin(pw),-sin(pw),cos(pw))*pf;pf.y+=pf.x*pf.x*1.4;
 float pnear=smoothstep(.11,.03,px),pet=(1.-smoothstep(.022,.034,pf.x*pf.x*.5+pf.y*pf.y*2.2))*step(1.-.62*drift,chaos(pi));vec3 pcol=mix(col,vec3(.95,.78,.96),.35+.5*chaos(pi+.5));c=mix(c,pcol*.8,mix(drift*.16,pet*.9,pnear)*(1.-gWet*.5)*(1.-bed*.5));
 // 從很高的地方看地圖：只留花帶、年輪、街道和池水，清清楚楚。
 if(uVeil>0.){vec3 mp=mix(vec3(.13,.19,.08),hue(p)*.50+.06,.30+.55*chaos(vec2(n,2.)));mp*=.85+.3*wn(p/24.);mp=mix(mp,vec3(.05,.13,.20),smoothstep(-.01,.02,deep));mp=mix(mp,vec3(.60,.34,.62),smoothstep(px,-px,sv.x));float way=max(1.-smoothstep(-1.,1.+px,pv),.8*(1.-smoothstep(1.1,1.1+px,b0)));mp=mix(mp,vec3(.50,.47,.48),way);c=mix(c,mp,uVeil);gWet*=1.-uVeil;gTilt*=1.-uVeil;gH*=1.-uVeil;}
 // 樹蔭和漏下來的光。光斑的位置和頭上的洞對得起來。
 float H=canopy(p);vec2 up=p+uSun.xz/max(uSun.y,.18)*H;float sunny=hole(up,5.)*(1.-.85*uVeil);float leaf=smoothstep(.56,.74,cn(p*.23+uClock*.03)*.5+.5*cn(p*.61-uClock*.05));
 float lit=mix(.86+.34*leaf,1.7,sunny);diffuseColor.rgb=c*mix(lit,1.,uNight)*mix(vec3(1.),vec3(1.16,.98,.82),uDawn);
 // 假倒影：沿著視線反彈到花冠底面，直接算那裡是花還是天。
 vec3 v=normalize(vW-uEye),R=vec3(v.x,-v.y,v.z);R.xz+=(vec2(cn(p*.9+uClock*.3),cn(p*.9+5.-uClock*.25))-.5)*mix(.16,.05,gWet);float t=H/max(R.y,.05);vec2 hit=p+R.xz*min(t,620.);
 float open=hole(hit,3.)*(1.-.85*uVeil);float fres=.03+.97*pow(1.-max(-v.y,0.),5.);vec3 sky=mix(mix(vec3(.72,.80,1.),vec3(1.,.66,.42),uDusk),vec3(.03,.04,.11),uNight);
 vec3 up2=flowerless(hue(hit),hit);vec3 mir=mix(up2,sky,open);mir=mix(mir,uMist*mix(1.,.6,uNight),smoothstep(300.,620.,t));
 gAdd+=mir*fres*gWet;
 // 每盞燈底下一圈暖光。
 float cnt=max(5.,floor((n-.5)*RINGW*6.28318/${f(APART)})),a=fract(th/6.28318+1.)*cnt,da=(fract(a)-.5)/cnt*6.28318*r,dr=(fr-.5)*RINGW,d2=da*da+dr*dr;
 float pool=(exp(-d2/46.)*.75+exp(-d2/3.5)*.8)*mix(.16,1.,exp(-distance(vW.xz,uEye.xz)/260.));gAdd+=(diffuseColor.rgb*2.4+.03)*vec3(1.,.55,.22)*pool*ringLit(n)*uNight;
 }`.replace('flowerless(hue(hit),hit)', 'mix(hue(hit)*vec3(.62,.58,.70),hue(hit)*mix(vec3(.05,.05,.11),vec3(.85,.40,.22)*ringLit(floor(span(hit)/RINGW)+1.)*.7,.7),uNight)'))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=mix(mix(.92,.42,gGlint),.08,gWet);')
      // 池水的倒影自己算過了，不再疊上通用的環境貼圖，否則會映出一塊方方的補光板。
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectSpecular*=1.-gWet;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 {vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float det=dot(sx,r1);normal=normalize(abs(det)*normal-sign(det)*(dFdx(gH)*r1+dFdy(gH)*r2)*1.7);normal=normalize(normal+(viewMatrix*vec4(gTilt.x,0.,gTilt.y,0.)).xyz);}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=gAdd;');
  };
  ground.customProgramCacheKey = () => 'wisteria-ground';
  {
    const p = [],
      i = [];
    const at = (k, r) => [(r / cos(PI / 5)) * sin((k + 0.5) * step), 0.046, (-r / cos(PI / 5)) * cos((k + 0.5) * step)];
    p.push(0, 0.046, 0);
    for (let k = 0; k < 5; k++) p.push(...at(k, gate + 2));
    for (let k = 0; k < 5; k++) i.push(0, 1 + ((k + 1) % 5), 1 + k);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(Array.from({ length: 6 }, () => [0, 1, 0]).flat(), 3));
    g.setIndex(i);
    ground.side = T.DoubleSide;
    const m = keep(new T.Mesh(g, ground), 'ground');
    m.receiveShadow = true;
    // 轉移門的石階，高度照步行規則。
    const steps = [[5.4, 0.203], [5.09, 0.32], [4.78, 0.437], [4.51, 0.642]];
    const stone = new T.MeshStandardMaterial({ color: 0xa9a4a2, roughness: 0.85 });
    const b = [];
    for (const [r, y] of steps) b.push(new T.CylinderGeometry(r, r + 0.05, y, 64).translate(0, y / 2, 0));
    b.push(new T.BoxGeometry(43, 0.05, 43).translate(0, 0.067, 0));
    b.slice(0, 4).forEach((g2, k) => (keep(new T.Mesh(g2, stone), 'step' + k).receiveShadow = true));
  }

  // ---- 草地上的花：近、中、遠三層薄片，交接處用細點慢慢換，走近不會突然冒出來 ----
  {
    const tuft = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    // 最遠的一層永遠面向人，薄片才不會變成一條線。cell 隔多遠一叢、wide 一片多寬、gap 花莖多密、from/to 由多遠到多遠。
    for (const [name, cell, wide, gap, from, to, twice] of [['near', 0.62, 0.95, 0.115, 0, 27, 2], ['mid', 1.9, 3.1, 0.2, 19, 104, 2], ['far', 6.4, 11, 0.52, 84, 420, 1]]) {
      const grid = lattice(Math.ceil(to / cell)).filter(([a, b]) => hypot(a, b) * cell > from - cell * 2);
      many(tuft, grid.length * twice, { cell: [3, grid.flatMap(([a, b]) => (twice > 1 ? [a, b, 0, a, b, 1] : [a, b, 0]))] }, shader({
        uniforms: planned,
        vertexShader: landGLSL + `attribute vec3 cell;varying vec3 vAt;varying vec2 vUv;varying vec4 vKind;varying vec3 vCol;
void main(){vec2 c=floor(uEye.xz/${f(cell)})+cell.xy,o=(c+.5+.85*(vec2(chaos(c+1.7),chaos(c+6.1))-.5))*${f(cell)};float m=span(o),h=chaos(c+3.3),e=m<GATE-14.?meadow(o,m):9.;
 float d=distance(o,uEye.xz);vec2 w=bloomAt(o);bool gone=e>-.18||pond(o,e)>-.03||stream(o).x<.9||d>${f(to + 3)}||d<${f(max(0, from - 4))};
 // 花叢之間長矮草，不留光禿禿的平地。
 float low=step(w.y*1.25+.12,h);if(low>.5)w.x=1.;
 float size=mix(1.,.42,low)*(w.x<.5?1.08:w.x<1.5?.62:.70)*(.72+.5*h)*mix(.6,1.,smoothstep(-.2,-1.4,e));float yaw=chaos(c+8.8)*3.1416+cell.z*1.5708;
 ${from > 60 ? 'vec2 see=normalize(uEye.xz-o);yaw=atan(see.x,see.y);' : ''}
 vec2 ax=vec2(cos(yaw),-sin(yaw)),off=(o-uEye.xz)/max(d,.1);float steep=smoothstep(.10,.42,(uEye.y-2.2)/max(d,.1));
 // 從屋頂往下看，花片轉過來朝著人、往後仰，不會露出薄薄的邊。
 vec2 flat_=vec2(-off.y,off.x);ax=normalize(mix(ax*(dot(ax,flat_)<0.?-1.:1.),flat_,steep*.72));vec3 p=vec3(o.x,.02,o.y);p.xz+=off*position.y*size*1.1*steep+ax*position.x*${f(wide)};p.y+=position.y*size;p.xz+=position.y*position.y*.11*vec2(sin(uClock*1.4+o.x*.35),cos(uClock*1.1+o.y*.3));
 vec2 away=p.xz-uEye.xz;float r=length(away);p.xz+=away/max(r,.1)*.35*position.y*smoothstep(1.6,.3,r);
 vAt=p;vUv=vec2((uv.x)*${f(wide)},uv.y);vKind=vec4(w.x,h*97.+cell.z*13.,floor(m/RINGW)+1.,size);vCol=spikeHue(o,h);gl_Position=gone?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.);}`,
        fragmentShader: `varying vec3 vAt;varying vec2 vUv;varying vec4 vKind;varying vec3 vCol;
void main(){float d=distance(vAt,uEye),dots=chaos(floor(gl_FragCoord.xy)+.5);if(1.-dots<smoothstep(${f({ 27: 19, 104: 84 }[to] ?? 320)},${f(to)},d)||dots<${from ? `smoothstep(${f(from + (from > 60 ? 20 : 8))},${f(from)},d)` : '0.'})discard;
 const float G=${f(gap)};float X=vUv.x/G,y=vUv.y*vKind.w,crop=vKind.x,i0=floor(X),px=fwidth(vUv.x)+fwidth(vUv.y)*vKind.w;vec3 c=vec3(0.);float a=0.,side=min(vUv.x,${f(wide)}-vUv.x);
 for(float j=-1.;j<=1.;j++){float i=i0+j,g=chaos(vec2(i,vKind.y)),h=chaos(vec2(i+9.,vKind.y*1.7)),top=vKind.w*(.50+.48*h)*smoothstep(0.,.25,side+.1),x=(X-i-.5-.55*(g-.5))*G-(g-.5)*.22*y*y/vKind.w,st=abs(x);if(y>top)continue;float t=y/top;
  // 葉子：從根部往外，窄窄的一片。
  float bl=.10*G*(1.15-t)+px*.25,lf=abs(st-G*.34*t*(1.6-t));if(st<bl||(t<.66&&lf<.075*G*(1.-t*1.3)+px*.15)){c=mix(vec3(.035,.085,.018),vec3(.19,.30,.07),t)*(.8+.4*h);a=1.;}
  if(crop<.5){float s=(y-top*.40)/(top*.60);if(s>0.){float w=G*.46*pow(max(0.,1.-s),.62)*smoothstep(0.,.10,s)+px*.2,row=y/.052+g*7.,cell_=floor(row),zig=(mod(cell_,2.)-.5)*sign(x);float scal=.80+.26*abs(fract(row)-.5)*2.;if(st<w*mix(scal,.95,clamp(px*26.,0.,1.))){vec3 q=mix(vCol,vec3(.96,.70,.92),.20*g);q=mix(q,vec3(.95,.90,1.),.50*smoothstep(.15,.0,abs(s-.08))*(1.-clamp(px*30.,0.,1.)));q=mix(q,vec3(.35,.42,.22),smoothstep(.78,1.,s)*.6);float sh=.58+.5*smoothstep(1.,0.,st/w)+.22*zig*(1.-clamp(px*26.,0.,1.));c=q*sh;a=1.;}}}
  else if(crop>2.5&&h>.30){vec2 v=vec2(x,(y-top+.045)*1.5);float r=length(v),pa=atan(v.y,v.x),pe=min(.062,G*.5)*(.66+.34*abs(cos(pa*2.5+g*6.)))+px*.15;if(r<pe){c=mix(vec3(.88,.84,.97),vCol,.10+.22*g)*(.68+.42*r/pe);if(r<.016)c=vec3(1.,.70,.16);a=1.;}}
  else if(crop<1.5&&crop>.5&&h>.80){vec2 v=vec2(x,y-top+.03);if(vKind.w>.34&&dot(v,v)<.0007+px*px*.2){c=mix(vec3(1.,.90,.62),vCol,.45);a=1.;}}}
 if(a<.5)discard;
 // 清晨的露水：一顆一顆，隨著人走動閃一下。
 if(uDawn>.01){vec2 q=floor(vec2(X*6.,vUv.y*vKind.w*55.));float k=chaos(q+vKind.y);c+=vec3(1.,.90,.74)*1.5*uDawn*step(.975,k)*pow(.5+.5*sin(uClock*1.3+k*900.+d*2.5),6.)*smoothstep(26.,4.,d);}
 float s=.50+.62*vUv.y;vec3 day=c*s*mix(1.08,.92,uDawn)+c*vec3(1.,.5,.2)*uDusk*.3+c*vec3(1.,.74,.40)*uDawn*.34*vUv.y;vec3 night=c*vec3(.07,.08,.16)+c*vec3(1.,.5,.22)*ringLit(vKind.z)*.42*s;
 gl_FragColor=vec4(misty(mix(day,night,uNight),d),1.);}`,
      }), 'beds-' + name);
    }
  }

  // ---- 落花 ----
  {
    const n = 2300,
      seed = [];
    for (let k = 0; k < n; k++) seed.push((k * 0.754877) % 1, (k * 0.56984) % 1, (k * 0.438579) % 1, (k * 0.3819) % 1);
    many(new T.PlaneGeometry(1, 1, 2, 2), n, { seed: [4, seed] }, shader({
      vertexShader: `attribute vec4 seed;varying vec2 vUv;varying vec3 vCol;varying float vD;
void main(){vec3 box=vec3(84.,34.,84.);vec3 q=seed.xyz*box;q.y-=uClock*(1.1+.9*seed.w);q.xz+=vec2(sin(uClock*.5+seed.w*40.),cos(uClock*.4+seed.x*40.))*1.8+uClock*vec2(.5,.25)+uGust.yz*(.6+.8*seed.w);
 vec3 o=vec3(uEye.x-box.x*.5,0.,uEye.z-box.z*.5);vec3 p=vec3(o.x+mod(q.x-o.x,box.x),mod(q.y,box.y),o.z+mod(q.z-o.z,box.z));float a=uClock*(1.2+seed.y*1.6)+seed.z*40.,b=uClock*.9+seed.x*40.;
 float s=.13+.10*seed.w;vec3 v=vec3(position.xy*vec2(1.,.72),position.x*position.x*.5)*s;v.yz=mat2(cos(a),sin(a),-sin(a),cos(a))*v.yz;v.xz=mat2(cos(b),sin(b),-sin(b),cos(b))*v.xz;
 vUv=uv-.5;vCol=mix(hue(p.xz),vec3(1.,.86,1.),.45);vD=distance(p,uEye);bool gone=span(p.xz)>GATE-8.||vD<1.2||seed.z*fract(seed.x*7.3+seed.w*3.1)>.0&&fract(seed.x*13.7+seed.y*5.3)>.60+.40*uGust.x;gl_Position=gone?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p+v,1.);}`,
      fragmentShader: `varying vec2 vUv;varying vec3 vCol;varying float vD;void main(){if(dot(vUv,vUv)*(1.3+.8*vUv.y)>.21)discard;vec3 day=vCol*1.05,night=vCol*mix(vec3(.10,.11,.22),vec3(.95,.52,.28),.6*smoothstep(0.,30.,uRite));gl_FragColor=vec4(misty(mix(day,night,uNight),vD),1.);}`,
    }), 'petals');
  }

  // ---- 螢火蟲 ----
  // 三群：身邊花叢裡的看得到翅膀和尾跡，遠處花田裡的一波一波接著亮，還有一群繞著樹幹慢慢飛上花冠。
  // 亮法學真的：猛地一亮，慢慢暗掉，隔一下再補半拍。鄰近的會跟著彼此的拍子，整片花田像在呼吸。
  {
    const some = (k, a) => (k * a + 0.137) % 1,
      flashGLSL = `
float beat(float x){x=fract(x);return smoothstep(0.,.03,x)*exp(-max(0.,x-.03)*7.5);}
float flash(float ph){return beat(ph)+.5*beat(ph-.16);}
// 花田的拍子：沿著一個方向傳過去，再加一點個別的快慢。
float tempo(vec2 p,float own,float T){return T/4.6+own*1.0-dot(p,vec2(.0105,.0068))+.30*cn(p/33.);}
vec3 tintFly(float h){return mix(vec3(.66,1.,.24),vec3(1.,.90,.34),h);}`,
      glowGLSL = `
// 一點亮芯、一圈柔光、最外面淡淡的暈。
vec3 glowFly(float r,vec3 tint,float core){float rim=1.-smoothstep(.55,1.,r);return (vec3(1.,1.,.80)*smoothstep(core,core*.35,r)*2.6+tint*(exp(-r*r*30.)*.95+exp(-r*5.2)*.17)*rim);}`;
    // 身邊的。每隻五片：自己、三段尾跡、照在地上的光。
    const n = 900,
      seed = [],
      part = [];
    for (let k = 0; k < n; k++) for (let g = 0; g < 5; g++) (seed.push(some(k, 0.754877), some(k, 0.56984), some(k, 0.438579), some(k, 0.3819)), part.push(g));
    const near = many(new T.PlaneGeometry(2, 2), part.length, { seed: [4, seed], part: [1, part] }, shader({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: planned,
      vertexShader: landGLSL + flashGLSL + `attribute vec4 seed;attribute float part;varying vec2 vP;varying float vK,vH,vNear,vPart;
void main(){const float B=66.;vec2 o=uEye.xz-B*.5,home=o+mod(seed.xz*B-o,B);float T=uClock-(part>3.5?0.:part*.085),e=meadow(home,span(home)),wet=stream(home).x;
 // 花叢和水邊才有，石板路上偶爾飄過一隻。
 bool gone=span(home)>GATE-12.||(e>-.25&&!(wet<2.5&&wet>-4.)&&seed.w>.10);
 float a=seed.w*40.,b=seed.y*40.,rest=step(.72,fract(seed.y*7.7));
 vec2 wander=vec2(sin(T*.37+a)+.55*sin(T*.83+b),cos(T*.31+b)+.55*cos(T*.91+a))*mix(1.9,.10,rest);
 vec3 p=vec3(home.x+wander.x,mix(1.60+1.9*seed.y*seed.y+.34*sin(T*.77+a)+.16*sin(T*1.9+b),1.45+.35*seed.w,rest),home.y+wander.y);
 vec3 v=p-uEye;float d=length(v),k=flash(tempo(home,seed.w,T));
 vK=(.24+1.15*k)*smoothstep(33.,24.,length(home-uEye.xz))*smoothstep(.5,1.6,d);vH=fract(seed.w*5.3);vP=position.xy;vNear=smoothstep(7.,2.5,d);vPart=part;
 if(part>3.5){p.y=.07;p.xz+=position.xy*1.7;vK=k*smoothstep(30.,20.,d);}
 else{float s=max(.36,d*.0052)*(1.-.17*part);vK*=part<.5?1.:.42-.11*part;vec3 side=normalize(vec3(-v.z,0.,v.x)),up=normalize(cross(side,v));if(up.y<0.)up=-up;p+=(side*position.x+up*position.y)*s;}
 gl_Position=gone||vK<.003?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: flashGLSL + glowGLSL + `varying vec2 vP;varying float vK,vH,vNear,vPart;
void main(){float r=length(vP);if(r>1.)discard;vec3 tint=tintFly(vH),c;
 if(vPart>3.5)c=tint*pow(1.-r,2.4)*.20;
 else{c=glowFly(r,tint,.085);
  // 走近了看得到兩片薄翅，快得只剩影子。
  if(vPart<.5&&vNear>0.){vec2 w=vec2(abs(vP.x)-.085,vP.y-.075);w=mat2(.82,.57,-.57,.82)*w;float q=dot(w*vec2(11.,27.),w*vec2(11.,27.));c+=vec3(.75,1.,.80)*smoothstep(1.,.55,q)*(.16+.10*sin(uClock*71.+vH*50.))*vNear;}}
 gl_FragColor=vec4(c*vK*max(uNight,uDusk*.45)*(1.-uVeil),1.);}`,
    }), 'fireflies');
    // 遠處的花田。
    const N = 2400,
      wide = [];
    for (let k = 0; k < N; k++) wide.push(some(k, 0.754877), some(k, 0.56984), some(k, 0.3819), some(k, 0.618034));
    const far = many(new T.PlaneGeometry(2, 2), N, { seed: [4, wide] }, shader({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: planned,
      vertexShader: landGLSL + flashGLSL + `attribute vec4 seed;varying vec2 vP;varying float vK,vH;
void main(){const float B=440.;vec2 o=uEye.xz-B*.5,home=o+mod(seed.xy*B-o,B);float e=meadow(home,span(home)),wet=stream(home).x;bool gone=span(home)>GATE-12.||(e>-.25&&!(wet<3.&&wet>-4.));
 vec3 p=vec3(home.x+2.*sin(uClock*.3+seed.w*40.),1.5+2.2*seed.z+.4*sin(uClock*.7+seed.z*50.),home.y+2.*cos(uClock*.27+seed.z*40.)),v=p-uEye;float d=length(v.xz);
 vK=(.06+2.2*flash(tempo(home,seed.w*1.2,uClock)))*smoothstep(22.,36.,d)*smoothstep(216.,150.,d);vH=fract(seed.w*5.3);vP=position.xy;
 vec2 n=normalize(vec2(-v.z,v.x));float s=max(.46,d*.0098);p.xz+=n*position.x*s;p.y+=position.y*s;gl_Position=gone||vK<.004?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: flashGLSL + glowGLSL + `varying vec2 vP;varying float vK,vH;void main(){float r=length(vP);if(r>1.)discard;gl_FragColor=vec4(glowFly(r,tintFly(vH),.25)*vK*max(uNight,uDusk*.35)*(1.-uVeil),1.);}`,
    }), 'fireflies-far');
    // 繞著五股主幹往上飛，到了樹頂散進花裡。
    const way = feet.flatMap((o) => {
        const a = atan2(o.x, -o.z),
          r = hypot(o.x, o.z);
        return [[a, r, 1], [a + 0.1, r * 0.9, 74], [a + 0.6, r * 0.42, 138], [a + 1.7, OCULUS + 7, 205]].map(([e, R, y]) => `vec3(${f(R * sin(e))},${f(y)},${f(-R * cos(e))})`);
      }),
      M = 900,
      rise = [];
    for (let k = 0; k < M; k++) rise.push(some(k, 0.754877), some(k, 0.56984), some(k, 0.438579), k % 5);
    const up = many(new T.PlaneGeometry(2, 2), M, { seed: [4, rise] }, shader({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: flashGLSL + `attribute vec4 seed;varying vec2 vP;varying float vK,vH;
const vec3 K[20]=vec3[20](${way.join(',')});
void main(){float t=fract(seed.x+uClock*.0052*(.75+.5*seed.y)),q=1.-t;int i=int(seed.w+.5)*4;vec3 c=K[i]*q*q*q+3.*K[i+1]*t*q*q+3.*K[i+2]*t*t*q+K[i+3]*t*t*t;
 float a=seed.y*6.283+t*15.+uClock*.06,R=mix(13.,10.5,t)+7.*seed.z*seed.z+8.*pow(1.-t,8.)+46.*smoothstep(.82,1.,t)*(.3+seed.z);
 vec3 p=c+vec3(cos(a)*R,1.4*sin(uClock*.6+seed.z*40.),sin(a)*R),v=p-uEye;float d=length(v);
 vK=(.42+2.2*flash(uClock/4.6-t*2.6+seed.z*.45))*smoothstep(0.,.03,t)*smoothstep(1.,.93,t)*smoothstep(950.,520.,d)*smoothstep(1.,4.,d);vH=seed.z;vP=position.xy;
 vec3 side=normalize(vec3(-v.z,0.,v.x)),top=normalize(cross(side,v));if(top.y<0.)top=-top;p+=(side*position.x+top*position.y)*max(.75,d*.0105);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: flashGLSL + glowGLSL + `varying vec2 vP;varying float vK,vH;void main(){float r=length(vP);if(r>1.)discard;gl_FragColor=vec4(glowFly(r,tintFly(.35+.65*vH),.27)*vK*max(0.,uNight-uDusk*.5)*(1.-uVeil),1.);}`,
    }), 'fireflies-up');
    u.fireflies = [near, far, up];
    for (const m of u.fireflies) m.renderOrder = 9;
  }

  // ---- 光柱：從花冠的洞一直落到地面 ----
  {
    const grid = lattice(4),
      tube = new T.CylinderGeometry(1, 1, 1, 18, 1, true).translate(0, 0.5, 0);
    const m = many(tube, grid.length + 1, { cell: [3, [0, 0, 1, ...grid.flatMap(([a, b]) => [a, b, 0])]] }, shader({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `attribute vec3 cell;varying vec3 vAt,vN;varying float vY,vK;
void main(){vec2 c=floor(uEye.xz/70.)+cell.xy;vec4 o=holeAt(c);if(cell.z>.5)o=vec4(0.,0.,${f(OCULUS - 2)},1.);float H=canopy(o.xy)+4.;vec2 lean=-uSun.xz/max(uSun.y,.30)*H;
 vec3 p=vec3(o.x,position.y*H,o.y);p.xz+=position.xz*o.z*.9+lean*(1.-position.y);vAt=p;vN=vec3(position.x,0.,position.z);vY=position.y;vK=cell.z>.5?1.5:1.;
 bool gone=o.z<=0.||crown(o.xy).y<.12||(cell.z<.5&&length(o.xy)<60.);gl_Position=gone?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `varying vec3 vAt,vN;varying float vY,vK;
void main(){float d=distance(vAt,uEye);vec3 v=normalize(vAt-uEye);float e=abs(dot(normalize(vN),normalize(vec3(v.x,0.,v.z))));float k=pow(e,1.8)*(.35+.65*vY)*smoothstep(0.,.08,vY+.02)*(.72+.28*sin(atan(vN.x,vN.z)*5.+uClock*.15));
 vec3 c=mix(mix(vec3(1.,.93,.80),vec3(1.,.58,.28),uDusk),vec3(1.,.80,.50),uDawn);gl_FragColor=vec4(c*k*vK*.085*(1.+1.5*uDawn)*(1.-uNight)*(1.-uVeil)*exp(-d*.0022)*smoothstep(1.5,9.,d),1.);}`,
    }), 'shafts');
    m.renderOrder = 6;
  }

  // ---- 點燈：燈和繩。白天收在花裡，入夜從中心往外一圈一圈放下來 ----
  {
    const body = new T.PlaneGeometry(2, 2),
      cord = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    const spot = lanterns.flatMap((o) => [o.x, o.z, o.n, (o.k * 0.618 + o.n * 0.37) % 1]),
      reach = lanterns.flatMap((o) => {
        // 掛在房子上頭的燈停得高一點。
        const near = kept.some((q) => hypot(q.east - o.x, q.south - o.z) < max(q.width, q.depth) * 0.78);
        return [near ? 19 : o.y, o.top];
      });
    const drop = `attribute vec4 spot;attribute vec2 reach;
vec4 lamp(){float t=clamp((uRite-spot.z*${f(RITE.gap)}-spot.w*2.)/${f(RITE.fall)},0.,1.);if(spot.z>42.5)t*=uCleared;float e=1.-pow(1.-t,3.);float sway=sin(uClock*.8+spot.x*.1+spot.w*9.)*.35;return vec4(spot.x+sway*e,mix(reach.y+2.,reach.x+.25*sin(uClock*.6+spot.w*30.),e),spot.y+sway*.6*e,t);}
`;
const lit = many(body, lanterns.length, { spot: [4, spot], reach: [2, reach] }, shader({
      transparent: true,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      vertexShader: drop + `varying vec2 vP;varying float vT,vD,vS;
void main(){vec4 l=lamp();vec3 v=l.xyz-uEye;float d=length(v);float s=max(.40,d*.0013)*smoothstep(0.,.06,l.w);
 // 遠處只留下一部分，才是一盞一盞，不會糊成一條白線。
 float keep=mix(1.,.16,smoothstep(110.,480.,d));s*=smoothstep(keep+.08,keep,fract(spot.w*7.31+.13));vec2 n=normalize(vec2(-v.z,v.x)+1e-5);vP=position.xy*2.6;vT=l.w;vD=d;vS=spot.w;
 vec3 p=l.xyz;p.xz+=n*position.x*2.6*s;p.y+=position.y*2.6*s;gl_Position=l.w<=0.||d<.8?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.);}`,
      // 畫一盞紙燈：竹骨、上下木圈、裡面的火苗和周圍的光暈。
      fragmentShader: `varying vec2 vP;varying float vT,vD,vS;
void main(){vec2 p=vP;float near=smoothstep(70.,14.,vD),on=mix(.75,1.,max(uNight,uDusk*.5))*(.55+.45*vT);float w=.78*sqrt(max(0.,1.-p.y*p.y*.86))*(.86+.14*cos(p.y*1.2));float body=(1.-smoothstep(w-.05,w+.03,abs(p.x)))*step(abs(p.y),1.);
 float rim=step(.90,abs(p.y))*step(abs(p.x),.40)*step(abs(p.y),1.10);float tas=step(abs(p.x),.07)*step(p.y,-1.)*step(-1.75,p.y);
 float core=exp(-dot(p-vec2(0.,-.18),p-vec2(0.,-.18))*1.5);vec3 c=mix(vec3(.95,.34,.08),vec3(1.,.82,.50),core);float round=sqrt(max(0.,1.-pow(p.x/max(w,.01),2.)));c*=mix(1.,(.70+.30*round)*(.84+.16*cos(p.y*19.)),near);
 c*=mix(.85,mix(1.15,2.3,near),max(uNight,max(uDusk,uDawn)*.6))*mix(1.,.64,uNight)*on;c=mix(c,vec3(.10,.05,.03),rim*near);float a=max(body,rim);c=mix(c,vec3(.55,.10,.08),tas*near*(1.-a));a=max(a,tas*near);
 float halo=exp(-dot(p,p)*.85)*.42*max(uNight*.55,uDusk*.5)*on*smoothstep(2.6,1.9,length(p));gl_FragColor=vec4(c*a+vec3(1.,.50,.18)*halo*(1.-a),a);}`,
    }), 'lanterns');
    lit.renderOrder = 5;
    const rope = many(cord, lanterns.length, { spot: [4, spot], reach: [2, reach] }, shader({
      vertexShader: drop + `varying float vD,vY;void main(){vec4 l=lamp();vec3 a=l.xyz+vec3(0.,.45,0.),b=vec3(spot.x,reach.y+2.,spot.y),p=mix(a,b,position.y);vec3 v=normalize(p-uEye);vec2 n=normalize(vec2(-v.z,v.x)+1e-5);vD=distance(p,uEye);vY=p.y-l.y;p.xz+=n*position.x*max(.045,vD*.0011);gl_Position=l.w<=0.||vD>260.?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `varying float vD,vY;void main(){if(chaos(gl_FragCoord.xy)<smoothstep(130.,230.,vD))discard;gl_FragColor=vec4(mix(vec3(.34,.25,.17),vec3(.34,.20,.11)+vec3(.95,.46,.16)*exp(-vY*.10),uNight),1.);}`,
    }), 'ropes');
    // 守夜人：斗篷、兜帽、一手提燈，兩手拉著主繩。主繩一直通到花裡。日暮前後才出來。
    const b = { p: [], n: [], c: [], i: [] },
      add = (geo, color, glow = 0, up = 0) => {
        const g = geo.index ? geo.toNonIndexed() : geo,
          k = new T.Color(color);
        g.computeVertexNormals();
        b.p.push(...g.attributes.position.array);
        b.n.push(...g.attributes.normal.array);
        for (let q = 0; q < g.attributes.position.count; q++) (b.c.push(k.r, k.g, k.b), b.i.push(glow, up));
      },
      rod = (from, to, r, r2 = r) => {
        const A = new T.Vector3(...from),
          d = new T.Vector3(...to).sub(A),
          g = new T.CylinderGeometry(r2, r, d.length(), 7);
        g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize()));
        return g.translate(A.x + d.x / 2, A.y + d.y / 2, A.z + d.z / 2);
      };
    add(new T.LatheGeometry([[0.36, 0.06], [0.33, 0.4], [0.27, 0.85], [0.25, 1.15], [0.27, 1.36], [0.12, 1.5]].map((q) => new T.Vector2(...q)), 12).scale(1, 1, 0.82), 0x2b2a52);
    add(new T.LatheGeometry([[0.3, 1.2], [0.33, 1.3], [0.24, 1.44], [0.1, 1.52]].map((q) => new T.Vector2(...q)), 12).scale(1.05, 1, 0.9), 0x4a3f80);
    add(new T.SphereGeometry(0.17, 12, 9).scale(0.95, 1.12, 1).translate(0, 1.63, -0.02), 0x3b3470);
    add(new T.SphereGeometry(0.125, 10, 8).scale(0.9, 1.1, 0.8).translate(0, 1.61, 0.075), 0xe2b48f);
    for (const s of [-1, 1]) {
      add(rod([s * 0.1, 0, 0.02], [s * 0.1, 0.3, 0], 0.075), 0x3a2a22);
      add(rod([s * 0.26, 1.34, 0.02], [s * 0.24, 1.2, 0.3], 0.075, 0.06), 0x3b3470);
      add(rod([s * 0.24, 1.2, 0.3], [0.02, s > 0 ? 1.62 : 1.32, 0.42], 0.055, 0.04), 0x3b3470);
      add(new T.SphereGeometry(0.05, 6, 5).translate(0.02, s > 0 ? 1.63 : 1.33, 0.42), 0xe2b48f);
    }
    // 腳邊一捆繩，腰上一盞小燈。
    add(new T.TorusGeometry(0.26, 0.055, 5, 14).rotateX(PI / 2).translate(0.1, 0.07, 0.62), 0xb58a52);
    add(new T.TorusGeometry(0.22, 0.05, 5, 14).rotateX(PI / 2).translate(0.1, 0.16, 0.62), 0xb58a52);
    add(new T.SphereGeometry(0.11, 8, 6).scale(1, 1.25, 1).translate(-0.4, 0.82, 0.1), 0xffc060, 1);
    add(rod([-0.4, 0.95, 0.1], [-0.27, 1.16, 0.06], 0.012), 0x3a2a22);
    // 主繩：up 是一的那一頭拉到花裡。
    add(rod([0.02, 0.1, 0.5], [0.02, 1.62, 0.42], 0.022), 0xc79a5c);
    {
      const g = new T.CylinderGeometry(0.03, 0.03, 1, 5, 1, true).translate(0.02, 0.5, 0.42).toNonIndexed(),
        k = new T.Color(0xc79a5c);
      g.computeVertexNormals();
      const y = g.attributes.position;
      for (let q = 0; q < y.count; q++) (b.p.push(y.getX(q), 1.62, y.getZ(q)), b.n.push(g.attributes.normal.getX(q), 0, g.attributes.normal.getZ(q)), b.c.push(k.r, k.g, k.b), b.i.push(0, y.getY(q)));
    }
    const folk = new T.BufferGeometry();
    folk.setAttribute('position', new T.Float32BufferAttribute(b.p, 3));
    folk.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3));
    folk.setAttribute('tint', new T.Float32BufferAttribute(b.c, 3));
    folk.setAttribute('kind', new T.Float32BufferAttribute(b.i, 2));
    const crew = many(folk, keepers.length, { spot: [4, keepers.flatMap((o) => [o.x, o.z, o.yaw, o.n])], top: [1, keepers.map((o) => canopy(o.x, o.z))] }, shader({
      vertexShader: `attribute vec3 tint;attribute vec2 kind;attribute float top;attribute vec4 spot;varying vec3 vN,vC,vAt;varying vec2 vK;
void main(){vec3 p=position;float work=step(0.,uRite-spot.w*${f(RITE.gap)}+3.)*step(uRite-spot.w*${f(RITE.gap)},${f(RITE.fall)}+3.);
 // 放燈的時候一下一下往後拉。
 float pull=work*sin(uClock*3.2+spot.x)*.05;p.z-=pull*smoothstep(.6,1.6,p.y)*step(kind.y,.5)*2.;p.y+=kind.y*(top-1.)+.006*sin(uClock*1.4+spot.x)*smoothstep(.5,1.5,p.y)*(1.-kind.y);
 float c=cos(spot.z),s=sin(spot.z);vec3 w=vec3(p.x*c+p.z*s+spot.x,p.y+.03,-p.x*s+p.z*c+spot.y);vN=vec3(normal.x*c+normal.z*s,normal.y,-normal.x*s+normal.z*c);vC=tint;vAt=w;vK=kind;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader: `varying vec3 vN,vC,vAt;varying vec2 vK;
void main(){float out_=max(max(uDusk,uNight),uDawn),d=distance(vAt,uEye);if(chaos(gl_FragCoord.xy+.5)>out_*1.02||d>320.)discard;vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.);float up=.5+.5*n.y,rim=pow(1.-abs(dot(n,normalize(uEye-vAt))),3.);
 vec3 dusk=vC*(.42+.5*up+.6*max(dot(n,uSun),0.)*vec3(1.,.7,.5)),night=vC*(vec3(.16,.16,.30)*(.5+up)+vec3(1.25,.62,.28)*(.25+.75*up)*ringLit(floor(span(vAt.xz)/RINGW)+1.)*.9)+vec3(.20,.16,.40)*rim*.5;
 vec3 c=mix(dusk,night,uNight);c=mix(c,vec3(2.2,1.15,.45),step(.5,vK.x));gl_FragColor=vec4(misty(c,d),1.);}`,
    }), 'keepers');
    crew.visible = false;
    u.crew = crew;
    lit.visible = rope.visible = false;
    u.lamps = [lit, rope];
  }

  // ---- 花下聽雨：只給量雨的那台相機看的頂棚。天井會下雨，別處只從縫隙滴水 ----
  {
    const size = 7,
      n = floor(1100 / size),
      p = [],
      i = [],
      some = (a, b) => abs(sin(a * 127.1 + b * 311.7) * 43758.5453) % 1;
    for (let a = -n; a < n; a++) for (let b = -n; b < n; b++) {
      const x = (a + 0.5) * size,
        z = (b + 0.5) * size;
      if (cover(x, z) < 0.05 || hypot(x, z) < OCULUS) continue;
      const q = p.length / 3,
        l = x - size / 2 + 0.5 * some(a, b),
        r = x + size / 2 - 0.5 * some(b, a),
        t = z - size / 2 + 0.5 * some(a + 9, b),
        d = z + size / 2 - 0.5 * some(a, b + 9);
      p.push(l, 46, t, r, 46, t, r, 46, d, l, 46, d);
      i.push(q, q + 2, q + 1, q, q + 3, q + 2);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setIndex(i);
    const lid = new T.Mesh(g, new T.MeshBasicMaterial({ colorWrite: false }));
    lid.name = 'wisteria-lid';
    lid.layers.set(LID);
    root.add(lid);
  }

  // ---- 花河上的紙花燈：白天是一朵紙花，入夜點著，一盞一盞往水門漂 ----
  {
    const n = 96,
      petals = [];
    for (const [count, r, h, lean] of [[8, 0.34, 0.17, 0.30], [6, 0.24, 0.26, 0.12]]) for (let k = 0; k < count; k++) {
      const g = new T.PlaneGeometry(0.2, h, 2, 3).translate(0, h / 2, 0),
        P = g.attributes.position;
      for (let j = 0; j < P.count; j++) {
        const t = max(0, P.getY(j) / h);
        P.setXYZ(j, P.getX(j) * (1.25 - 0.95 * t * t), P.getY(j), r * 0.45 + lean * t ** 1.4 + 0.25 * P.getX(j) ** 2);
      }
      petals.push(g.rotateY((k / count) * 2 * PI + count));
    }
    const p = [],
      i = [];
    for (const g of petals) {
      const at = p.length / 3;
      p.push(...g.attributes.position.array);
      for (let j = 0; j < g.index.count; j++) i.push(at + g.index.getX(j));
    }
    const flame = new T.SphereGeometry(0.075, 7, 5).scale(1, 1.5, 1).translate(0, 0.13, 0),
      at = p.length / 3;
    p.push(...flame.attributes.position.array);
    for (let j = 0; j < flame.index.count; j++) i.push(at + flame.index.getX(j));
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('fire', new T.Float32BufferAttribute(Array.from({ length: p.length / 3 }, (_, j) => +(j >= at)), 1));
    g.setIndex(i);
    many(g, n, { seed: [2, Array.from({ length: n }, (_, k) => [k / n + 0.006 * sin(k * 7), sin(k * 12.9) * 0.62]).flat()] }, shader({
      uniforms: planned,
      vertexShader: landGLSL + `attribute vec2 seed;attribute float fire;varying vec3 vP,vAt;varying float vF,vS;
void main(){float L=${f(STREAM.to - STREAM.from)},g=fract(seed.x+uClock*.62/L),u=${f(STREAM.from)}+g*L,x=streamAt(u)+seed.y*streamWide(u)+.25*sin(uClock*.3+seed.x*80.);vec3 o=vec3(u*${f(sin(step))}+x*${f(cos(step))},.055+.012*sin(uClock*1.7+seed.x*50.),-u*${f(cos(step))}+x*${f(sin(step))});
 float a=uClock*.15+seed.x*40.,s=1.25*smoothstep(0.,.006,g)*smoothstep(1.,.994,g);vec3 q=position*s;q.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*q.xz;vP=position;vF=fire;vS=seed.x;vAt=o+q;gl_Position=distance(o,uEye)>420.?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(vAt,1.);}`,
      fragmentShader: `varying vec3 vP,vAt;varying float vF,vS;
void main(){vec3 c=mix(vec3(.98,.62,.80),vec3(1.,.93,.96),smoothstep(.02,.24,vP.y));c=mix(c,vec3(.80,.74,1.),step(.5,fract(vS*37.)));float on=max(uNight,max(uDusk*.75,uDawn*.3)),fl=.9+.1*sin(uClock*7.+vS*99.);vec3 day=c*(.72+1.1*vP.y),night=c*vec3(.14,.13,.24)+c*vec3(1.7,.78,.30)*fl*(1.15-3.*vP.y);
 if(vF>.5){day=vec3(1.,.90,.68);night=vec3(3.,1.9,.8)*fl;}gl_FragColor=vec4(misty(mix(day,night,on),distance(vAt,uEye)),1.);}`,
    }), 'boats');
  }

  // ---- 水氣、爐煙和火星 ----
  {
    const rows = [];
    for (const [x, y, z, rise, size] of works.steams) for (let k = 0; k < 7; k++) rows.push([x, y, z, size, k / 7, rise * 2.6, 0]);
    for (const [x, y, z] of works.smoke) {
      for (let k = 0; k < 16; k++) rows.push([x, y, z, 1.7, k / 16, 64, 1]);
      for (let k = 0; k < 46; k++) rows.push([x, y, z, 0.07, (k * 0.618) % 1, 15 + 12 * ((k * 0.37) % 1), 2]);
    }
    const m = many(new T.PlaneGeometry(2, 2), rows.length, { from: [4, rows.flatMap((o) => o.slice(0, 4))], how: [3, rows.flatMap((o) => o.slice(4))] }, shader({
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute vec4 from;attribute vec3 how;varying vec2 vP;varying vec3 vK;
void main(){float spark=step(1.5,how.z),smoke=step(.5,how.z)*(1.-spark),g=fract(how.x+uClock*mix(mix(.22,.045,smoke),.28+.2*fract(how.x*7.),spark));vec3 p=from.xyz+vec3(0.,g*how.y,0.);p.xz+=vec2(sin(g*5.+how.x*30.),cos(g*4.+how.x*21.))*mix(from.w*.6*g,g*3.4,step(.5,how.z))+vec2(.9,.35)*g*g*mix(.4,7.,smoke);
 float s=from.w*mix(mix(.35+1.1*g,.7+2.6*g,smoke),1.,spark);vec3 v=p-uEye;vec3 r=normalize(vec3(-v.z,0.,v.x)),u=normalize(cross(r,v));if(u.y<0.)u=-u;p+=(r*position.x+u*position.y)*s;vP=position.xy;vK=vec3(g,how.z,how.x);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `varying vec2 vP;varying vec3 vK;
void main(){float r=length(vP),g=vK.x;if(r>1.)discard;if(vK.y>1.5){gl_FragColor=vec4(vec3(2.6,1.05,.28)*(1.-g),(1.-r)*(1.-g));return;}
 float a=(1.-r*r)*smoothstep(0.,.14,g)*(1.-g)*(.55+.9*cn(vP*1.7+vK.z*40.+g*3.));vec3 c=vK.y>.5?mix(vec3(.50,.45,.52),vec3(.11,.10,.15),uNight)+vec3(1.,.42,.12)*(1.-smoothstep(0.,.10,g))*.9:mix(vec3(.96,.94,.98),vec3(.46,.38,.38),uNight);gl_FragColor=vec4(c,a*mix(.34,.42,step(.5,vK.y))*(1.-uVeil));}`,
    }), 'vapour');
    m.renderOrder = 8;
  }

  // ---- 晨霧：貼著草地的一層，只有清晨才畫 ----
  {
    const grid = lattice(8).filter(([a, b]) => hypot(a, b) > 0.8);
    const m = many(new T.PlaneGeometry(2, 1).translate(0, 0.5, 0), grid.length, { cell: [2, grid.flat()] }, shader({
      uniforms: planned,
      transparent: true,
      depthWrite: false,
      vertexShader: landGLSL + `attribute vec2 cell;varying vec2 vP;varying float vA;
void main(){vec2 c=floor(uEye.xz/24.)+cell,o=(c+.5+.8*(vec2(chaos(c+2.7),chaos(c+4.1))-.5))*24.+vec2(sin(uClock*.05+c.y),cos(uClock*.04+c.x))*5.;vec3 v=vec3(o.x,0.,o.y)-uEye;float d=length(v.xz),h=2.8+2.8*chaos(c+9.2);vec2 n=normalize(vec2(-v.z,v.x));vec3 p=vec3(o.x,-.3,o.y);p.xz+=n*position.x*(15.+9.*chaos(c));p.y+=position.y*h;
 float open=smoothstep(-3.,5.,paved(o));vP=vec2(position.x,position.y);vA=(.30+.70*open)*smoothstep(10.,26.,d)*smoothstep(200.,140.,d)*step(span(o),GATE-16.)*(.5+.7*chaos(c+5.5));gl_Position=uDawn<.01||vA<=0.?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `varying vec2 vP;varying float vA;
void main(){float a=(1.-vP.x*vP.x)*smoothstep(0.,.14,vP.y)*pow(1.-vP.y,1.5)*(.55+.9*cn(vP*vec2(2.2,1.5)+uClock*.04));gl_FragColor=vec4(mix(uMist,vec3(1.,.90,.80),.55),a*vA*.80*uDawn*(1.-uVeil));}`,
    }), 'morning');
    m.renderOrder = 4;
    u.morning = m;
  }

  // ---- 梭門：一只立著的梭，古藤繞著它長。上空的絲線從樹心垂下來收進門頂，整棵樹就是一架織機 ----
  {
    const ivory = new T.MeshStandardMaterial({ color: 0xf7f1ea, roughness: 0.55, emissive: 0x2c272e }),
      bronze = new T.MeshStandardMaterial({ color: 0x9c6b34, metalness: 0.82, roughness: 0.36 }),
      parts = { ivory: empty(), bronze: empty(), vine: empty() };
    for (const s of [-1, 1]) {
      // 前後兩道石框，中間用銅條連著，像梭子挖空的船身。
      for (const z of [-0.36, 0.36]) {
        limb(parts.ivory, (t) => ((t *= 1.07), [s * shuttle(t)[0], shuttle(t)[1], z * (1 - 0.55 * t * t), 0.25 * (1 - 0.55 * t) + 0.16 * max(0, 1 - t * 9)]), 34, 8);
        limb(parts.bronze, (t) => ((t = 0.03 + t * 0.97), [s * (shuttle(t)[0] - 0.24 * (1 - 0.5 * t)), shuttle(t)[1], z * (1 - 0.55 * t * t), 0.055]), 30, 6);
      }
      for (let k = 1; k < 13; k++) {
        const [x, y] = shuttle(k / 13.5),
          w = 0.36 * (1 - 0.55 * (k / 13.5) ** 2);
        limb(parts.bronze, (t) => [s * (x + 0.10 * sin(PI * t)), y, w * (2 * t - 1), 0.045], 4, 5);
      }
      // 兩股古藤從台腳爬起來，繞著框往上，到頂才鬆開往外捲。
      for (const q of [0, 1]) if (q === 0 || s > 0) limb(parts.vine, (t) => {
        const k = min(1.1, t * 1.16),
          [x, y] = shuttle(k),
          e = t * (q ? -11 : 13) + q * PI + s,
          w = 0.44 * (1 - 0.35 * t) + 1.5 * max(0, t - 0.93) * 6 * q,
          root = max(0, 1 - t * 7) ** 2;
        return [s * (x + w * cos(e) + root * 1.5), y * (1 - root * 0.9) + 0.25 * root + 2.2 * max(0, t - 0.95) * 8 * 0.3, w * 1.1 * sin(e) + root * (q ? 1.1 : -1.1), 0.125 * (1 - 0.6 * t) + 0.02];
      }, 74, 6);
    }
    // 門頂的收線環。
    const TOP = 14.3,
      RIM = 1.7;
    for (const [r, y, w] of [[RIM, TOP, 0.075], [RIM * 0.72, TOP + 0.34, 0.045], [0.5, TOP - 0.55, 0.06]]) limb(parts.bronze, (t) => [r * cos(t * 2 * PI), y, r * sin(t * 2 * PI), w], 40, 6);
    for (let k = 0; k < 10; k++) limb(parts.bronze, (t) => [cos(k * PI / 5) * (0.5 + (RIM - 0.5) * t), TOP - 0.55 + 0.55 * t * t, sin(k * PI / 5) * (0.5 + (RIM - 0.5) * t), 0.035], 5, 5);
    // 石階的銅邊。
    for (const [r, y] of [[5.4, 0.203], [5.09, 0.32], [4.78, 0.437], [4.51, 0.642]]) limb(parts.bronze, (t) => [r * cos(t * 2 * PI), y - 0.012, r * sin(t * 2 * PI), 0.028], 72, 5);
    // 台面上嵌五只銅梭，尖端各指一條街。
    for (let k = 0; k < 5; k++) for (const e of [-1, 1]) limb(parts.bronze, (t) => {
      const r = 1 + 3.1 * t,
        o = e * 0.62 * sin(PI * t),
        a = (k + 1) * step;
      return [r * sin(a) + o * cos(a), 0.643, -r * cos(a) + o * sin(a), 0.032];
    }, 16, 5);
    for (const r of [0.86, 4.24]) limb(parts.bronze, (t) => [r * cos(t * 2 * PI), 0.643, r * sin(t * 2 * PI), 0.032], 48, 5);
    const g = new T.Group();
    for (const [k, m] of [['ivory', ivory], ['bronze', bronze], ['vine', bark]]) {
      const o = new T.Mesh(wood(parts[k]), m);
      o.castShadow = o.receiveShadow = true;
      o.userData.lively = true;
      g.add(o);
      meshes.push(o);
    }
    g.rotation.y = -step;
    g.name = 'wisteria-gate';
    root.add(g);

    // 沒織完的布：打通幾境就織到哪裡，每一境一段顏色，下面是還沒織進去的經線。
    const turn = `const float GC=${f(cos(step))},GS=${f(sin(step))};vec3 gateAt(vec3 v){return vec3(v.x*GC-v.z*GS,v.y,v.x*GS+v.z*GC);}
float woven(){return 10.1-.98*(uWon[0]+uWon[1]+uWon[2]+uWon[3]+uWon[4])-.9*uCleared;}
float halfWide(float y){float t=clamp((y-.5)/12.6,0.,1.);return max(.02,1.42*(1.-t*t*t)+2.15*sin(3.14159*pow(t,.85))-.42);}
`;
    keep(new T.Mesh(new T.PlaneGeometry(2, 1, 40, 60).translate(0, -0.5, 0), shader({
      vertexShader: turn + `varying vec3 vAt;varying vec2 vQ;
void main(){float y=12.75+position.y*9.6,w=halfWide(y),free=smoothstep(12.,4.,y);float x=position.x*w;vec3 v=vec3(x,y,(.16*sin(x*1.7+uClock*.8+y*.5)+.10*sin(uClock*1.3-y*.9))*free);vQ=vec2(x,y);vAt=gateAt(v);gl_Position=projectionMatrix*viewMatrix*vec4(vAt,1.);}`,
      fragmentShader: turn + `varying vec3 vAt;varying vec2 vQ;
void main(){float x=vQ.x,y=vQ.y,B=woven()+.10*sin(x*9.)+.07*chaos(vec2(floor(x*16.),2.)),d=distance(vAt,uEye),px=fwidth(x)+fwidth(y);vec3 c;
 if(y<B){float i=floor(x*7.),q=abs(fract(x*7.)-.5)/7.;if(y<3.35+.9*chaos(vec2(i,4.))||q>.008+px*.35)discard;c=vec3(.50,.45,.60)*(.8+.6*pow(.5+.5*sin(y*2.-uClock*1.6+i*1.7),12.));}
 else{float band=(10.1-y)/.98,k=clamp(floor(band),0.,4.);vec3 dye=mix(vec3(.15,.11,.42),tintOf(int(k)),band<0.?0.:.78);vec2 m=vec2(x/.62,y/.49);vec2 di=abs(fract(m+.5*mod(floor(m.y),2.)*vec2(1.,0.))-.5);float gold=1.-smoothstep(.02,.05+px,abs(di.x+di.y-.42));
  // 花紋：菱格裡一串紫藤，段與段之間一道金邊。
  vec2 fl=(fract(m+vec2(.5*mod(floor(m.y),2.),0.))-.5);float dots=smoothstep(.10,.06,length(fl*vec2(1.3,.9)+vec2(.0,.02)))+smoothstep(.07,.04,length(fl*vec2(1.3,.9)+vec2(0.,.15)))+smoothstep(.05,.03,length(fl*vec2(1.3,.9)+vec2(0.,.25)));
  float hem=(1.-smoothstep(.03,.05,abs(fract(band+.5)-.5)))*step(-.1,band)+(1.-smoothstep(.05,.09,y-B));float thr=.84+.16*sin(x*210.)*sin(y*210.)*smoothstep(.02,.004,px);
  c=dye*thr;c=mix(c,vec3(.74,.62,.90),.75*min(1.,dots));c=mix(c,vec3(.72,.46,.15),clamp(max(.7*gold,hem),0.,1.));}
 vec3 see=normalize(vAt-uEye);float through=pow(max(dot(see,uSun),0.),2.);vec3 day=c*(.62+.35*through)+c*vec3(1.,.5,.2)*uDusk*.2,night=c*(vec3(.13,.13,.26)+vec3(1.15,.62,.32)*ringLit(1.)*.75);if(y<B)night*=.45;gl_FragColor=vec4(misty(mix(day,night,uNight),d),1.);}`,
    })), 'cloth');

    // 絲線：從樹心的天井邊斜斜收到門頂。全是直線，合起來自然成一個細腰的弧面。
    const N = 120,
      strand = `vec3 low(float k){float a=k*6.28318;return gateAt(vec3(cos(a)*${f(RIM)},${f(TOP)},sin(a)*${f(RIM)}));}
vec3 high(float k){float a=k*6.28318+2.5;vec2 q=vec2(cos(a),sin(a))*${f(OCULUS - 1.5)};return vec3(q.x,canopy(q)+2.,q.y);}
`;
    const silk = many(new T.PlaneGeometry(1, 1, 1, 24).translate(0, 0.5, 0), N, { k: [1, Array.from({ length: N }, (_, i) => i / N)] }, shader({
      transparent: true,
      depthWrite: false,
      vertexShader: turn + strand + `attribute float k;varying vec3 vAt;varying vec3 vK;
void main(){vec3 a=low(k),b=high(k);float t=position.y;vec3 p=mix(a,b,t);p.xz+=sin(t*3.14159)*.35*vec2(sin(uClock*.5+k*25.),cos(uClock*.43+k*31.));vec3 v=p-uEye;float d=length(v);vec2 n=normalize(vec2(-v.z,v.x)+1e-5);float w=max(.014,d*.00075);p.xz+=n*position.x*w;vAt=p;vK=vec3(k,t,min(1.,.014/w*1.5));gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `varying vec3 vAt;varying vec3 vK;
void main(){float i=floor(vK.x*120.+.5),five=step(mod(i,8.),.5);int s=int(mod(floor(i/8.),5.));float run=pow(.5+.5*sin(vK.y*34.-uClock*1.1+i*2.4),26.);vec3 c=mix(vec3(.95,.90,1.),tintOf(s)*1.5,five*(.35+.65*uWon[s]));float a=(.30+.30*five+.65*run)*vK.z*smoothstep(1.,.86,vK.y);
 vec3 day=c*(1.+run),night=c*(vec3(.30,.30,.55)+vec3(1.5,.85,.45)*ringLit(1.)*(exp(-vK.y*3.)+run));gl_FragColor=vec4(mix(day,night,uNight),a*(1.-uVeil));}`,
    }), 'silk');
    silk.renderOrder = 7;

    // 五只銅梭順著絲線慢慢上下，一只帶一境的線。第五只停在門頂不動，通關才走。
    const body = new T.LatheGeometry([[0, -1], [0.05, -0.92], [0.17, -0.5], [0.22, 0], [0.17, 0.5], [0.05, 0.92], [0, 1]].map((q) => new T.Vector2(...q)), 10);
    many(body, 5, { k: [1, [0, 1, 2, 3, 4]] }, shader({
      vertexShader: turn + strand + `attribute float k;varying vec3 vN,vP,vAt;varying float vK;
void main(){float w=(k*24.+.0)/120.,go=k>3.5?uCleared:1.,t=.05+go*(.44-.44*cos(uClock*.055+k*1.257));vec3 a=low(w),b=high(w),q=mix(a,b,t);q.xz+=sin(t*3.14159)*.35*vec2(sin(uClock*.5+w*25.),cos(uClock*.43+w*31.));vec3 y=normalize(b-a),x=normalize(cross(y,vec3(.3,0.,1.))),z=cross(x,y);vec3 s=position*vec3(1.35,1.15,1.35);
 vAt=q+x*s.x+y*s.y+z*s.z;vN=x*normal.x+y*normal.y*.4+z*normal.z;vP=position;vK=k;gl_Position=projectionMatrix*viewMatrix*vec4(vAt,1.);}`,
      fragmentShader: `varying vec3 vN,vP,vAt;varying float vK;
void main(){vec3 n=normalize(vN),v=normalize(uEye-vAt);float up=.5+.5*n.y,sp=pow(max(dot(n,normalize(uSun+v)),0.),30.);vec3 b=vec3(.62,.40,.17);float eye=smoothstep(.55,.5,abs(vP.y))*smoothstep(.45,.6,abs(sin(atan(vP.x,vP.z)*1.5)));vec3 line=tintOf(int(vK+.5));
 vec3 day=b*(.45+.75*up)+vec3(1.,.85,.6)*sp,night=b*(vec3(.14,.14,.26)+vec3(1.,.55,.28)*ringLit(1.)*.6);day=mix(day,line*1.1,eye);night=mix(night,line*1.6+vec3(.5,.25,.08),eye);gl_FragColor=vec4(misty(mix(day,night,uNight),distance(vAt,uEye)),1.);}`,
    }), 'shuttles');
  }

  // ---- 每幀 ----
  let hourWas = null,
    told = 0,
    known = false;
  const now = [1, 1, 1, 1, 1],
    still = { now, restless: false, begin() {}, skip() {}, rest() {}, update() {}, gust: 0 };
  const mists = [0xd6d0ee, 0xd9a08c, 0x12132a, 0xf0d6cf].map((c) => new T.Color(c));
  return {
    root,
    meshes,
    bloom: still,
    shade: 1,
    reflect() {},
    // hour：0 白天、1 日暮、2 夜。marks 是打通的境，cleared 是這一層打完了沒有，ring(k) 敲第 k 個音。
    update(dt, { camera, hour = 0, marks = [], order = [], cleared = false, ring, dawn = false }) {
      u.uClock.value += dt;
      u.uEye.value.copy(camera.position);
      u.uSun.value.copy(light.sun.position).sub(light.sun.target.position).normalize();
      if (u.uSun.value.y < 0.24) u.uSun.value.setY(0.24).normalize();
      if (hour === 1) u.uSun.value.set(sin(step) * 0.93, 0.3, -cos(step) * 0.93).normalize();
      // 清晨的太陽在東南邊，貼著地平線照進花底下。
      if (dawn) u.uSun.value.set(0.86, 0.3, 0.42).normalize();
      order.forEach((id, k) => {
        const to = +marks.includes(id);
        u.uWon.value[k] = known ? u.uWon.value[k] + (to - u.uWon.value[k]) * (1 - Math.exp(-dt * 0.45)) : to;
      });
      const ease = known ? 1 - Math.exp(-dt * 1.4) : 1;
      u.uNight.value += (+(hour === 2) - u.uNight.value) * ease;
      u.uDusk.value += (+(hour === 1) - u.uDusk.value) * ease;
      // 花浪每二十四秒從樹心出發，一秒走五十公尺。掃過頭頂以後落一陣花。
      const beat = (u.uClock.value % 24) * 50 - 60,
        here = hypot(camera.position.x, camera.position.z),
        since = (beat - here) / 50;
      u.uWave.value = beat;
      const gust = since > 0 && here < 900 ? min(1, since * 1.4) * Math.exp(-max(0, since - 1) * 0.28) : 0;
      u.uGust.value.x = gust;
      u.uGust.value.y += (here > 1 ? camera.position.x / here : 0) * gust * 4.5 * dt;
      u.uGust.value.z += (here > 1 ? camera.position.z / here : 1) * gust * 4.5 * dt;
      {
        const { x, y, z } = camera.position,
          under = span(x, z) < gate - 40 && y < canopy(x, z);
        u.puffs.geometry.setDrawRange(0, u.skip[+!under]);
        u.tufts.geometry.instanceCount = u.skip[2 + !under];
      }
      for (const m of u.fireflies) m.visible = u.uNight.value + u.uDusk.value > 0.01;
      u.uDawn.value += (+dawn - u.uDawn.value) * ease;
      u.morning.visible = u.uDawn.value > 0.01;
      u.uMist.value.lerp(mists[dawn ? 3 : hour] ?? mists[0], ease);
      u.uCleared.value += (+cleared - u.uCleared.value) * (known ? 1 - Math.exp(-dt * 0.5) : 1);
      known = true;
      // 剛進來就是夜裡，燈已經放好了；在城裡等到天黑，才看得到一圈圈放下來。
      const goal = hour === 2 ? RITE.whole : hour === 1 ? 9 * RITE.gap + RITE.fall : dawn ? 4 * RITE.gap + RITE.fall : -3;
      if (hourWas === null) u.uRite.value = goal;
      else if (u.uRite.value < goal) u.uRite.value = min(goal, u.uRite.value + dt);
      else u.uRite.value = max(goal, u.uRite.value - dt * 7);
      // 每放下一圈敲一聲。五個音只響四個，第五個空著，打完這一層才補上。
      const lit = max(0, min(FLOORS, floor((u.uRite.value - 0.4) / RITE.gap)));
      if (hourWas !== null && lit > told && hour) {
        const k = (lit - 1) % 5;
        if (k < 4 || cleared) ring?.(k);
      }
      told = lit;
      hourWas = hour;
      u.crew.visible = u.uNight.value + u.uDusk.value + u.uDawn.value > 0.01;
      for (const m of u.lamps) m.visible = u.uRite.value > RITE.gap;
      still.restless = u.uRite.value > 0 && u.uRite.value < goal;
      // 從很高的地方看地圖時，花冠淡掉，底下的街道才看得到。
      const to = camera.position.y > 900 ? 1 : 0;
      u.uVeil.value += (to - u.uVeil.value) * (1 - Math.exp(-dt * 4));
      if (abs(to - u.uVeil.value) < 0.02) u.uVeil.value = to;
      for (const m of meshes) if (/dome|curtain|trunks|pillars|cascade|petals|shafts|vapour|morning|lanterns|ropes/.test(m.name) && !/lanterns|ropes/.test(m.name)) m.visible = u.uVeil.value < 1;
    },
    uniforms: u,
  };
}
