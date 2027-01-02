// 五梭城。樓房、屋頂和地面按街區合併成幾塊，門窗、花箱和擺設用實例。
// 瓦片、石縫、灰泥和木格都在著色器裡算，不用貼圖，也不多畫一次。
import { T } from './kit.js';
import { H, gate, half, span, step } from './layout.js';
import { AWNING, ARCH, BRASS, JETTY, LINTEL, OFFSET, ROUTE_MARK, WALL, approach, fronts, gateHalf, halfWidth, hallBox, consignBox, isRouted, landmarks, plazaHalls, springs, world } from './city2-plan.js';
import { arcades, index, town, volumes } from './town-plan.js';
import { hollows, rooms, stoop, west } from './rooms-plan.js';
import { routes } from './roof-plan.js';
import { dusk } from './sky.js';
import { breath } from './breath.js';
import { pavingGLSL } from './paving.js';
import { wareOf, waresGLSL } from './city2-wares.js';

const { sin, cos, tan, abs, min, max, hypot, floor, atan2, sqrt, PI } = Math;
const tone = (hex) => new T.Color(hex);
const blend = (a, b, t) => tone(a).lerp(tone(b), t);
// 七成暖白、兩成陶瓦、一成街色。
const PLASTER = 0xf3ead9,
  SOCLE = 0xb9ab9a,
  CLAY = 0x77757a,
  TIMBER = 0x8a6447,
  DUSK = tone(0x6d6072);
// 窗板和棚布的顏色，照各街的花。
const accents = [[0xe0b45c, 0x8fabdc, 0xeaa4b6], [0x74aec6, 0xa294d8, 0x7fbfae], [0xa68bd8, 0x98b878, 0xdfb6e0], [0xe6935a, 0xd4705a, 0xebbf6a], [0xd48474, 0xdf9eac, 0xdfae70]];
export const tints = [0xf0cf82, 0xa9cfe4, 0xb9d69a, 0xefa491, 0xedbb82];

// ---- 合併幾何 ----
class Mass {
  constructor() {
    this.p = [];
    this.n = [];
    this.c = [];
    this.i = [];
    this.f = [];
    // 這一面是什麼：0 灰泥、1 瓦、2 石路、3 牆腳石、4 木或銅、5 背街的牆（窗畫在牆上）。
    this.kind = 0;
  }
  get triangles() {
    return this.i.length / 3;
  }
  // 四個角逆時針，各自的明暗 k（一是原色，越低越偏暖灰紫）。
  quad(a, b, c, d, color, k = [1, 1, 1, 1]) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      // 用對角線算朝向，收成一點的角也算得出來。
      e = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
      v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]],
      n = [e[1] * v[2] - e[2] * v[1], e[2] * v[0] - e[0] * v[2], e[0] * v[1] - e[1] * v[0]],
      l = hypot(...n) || 1,
      at = this.p.length / 3;
    [a, b, c, d].forEach((q, j) => {
      this.p.push(...q);
      this.n.push(n[0] / l, n[1] / l, n[2] / l);
      const t = 1 - k[j];
      this.c.push(color.r + (DUSK.r * color.r - color.r) * t, color.g + (DUSK.g * color.g - color.g) * t, color.b + (DUSK.b * color.b - color.b) * t);
    });
    // 沿這一面量的橫向位置，從中間往兩邊。
    const wide = hypot(u[0], u[2]);
    for (const q of [-1, 1, 1, -1]) this.f.push((q * wide) / 2, wide / 2, this.kind);
    this.i.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  // 倒過來排：疊在上面的先畫，被蓋住的就不必再算一次。
  flip() {
    const i = [];
    for (let k = this.i.length - 6; k >= 0; k -= 6) i.push(...this.i.slice(k, k + 6));
    this.i = i;
    return this;
  }
  mesh(parent, material, name, cast = true) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    g.setAttribute('face', new T.Float32BufferAttribute(this.f, 3));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    const m = new T.Mesh(g, material);
    m.name = name;
    m.castShadow = cast;
    m.receiveShadow = true;
    m.userData.lively = true;
    parent.add(m);
    return m;
  }
}
// 一個局部座標：u 沿門面，v 朝外。
const local = (x, z, angle) => (u, y, v) => [x + u * cos(angle) + v * sin(angle), y, z - u * sin(angle) + v * cos(angle)];
const FULL = [1, 1, 1, 1];
// 直牆的方塊。ao 為真時牆根 1.2 公尺和簷下壓暗。
function prism(m, at, u0, u1, v0, v1, y0, y1, color, { ao = false, top = true, bottom = false, eave = false, side = 0 } = {}) {
  const was = m.kind,
    hex = color.getHex();
  if (hex === SOCLE) m.kind = 3;
  else if (hex === TIMBER) m.kind = 4;
  const cuts = ao && y1 - y0 > 2.6 ? [[y0, 0.55], [y0 + 1.2, 1], ...(eave ? [[y1 - 0.9, 1], [y1, 0.7]] : [[y1, 1]])] : [[y0, 1], [y1, 1]];
  const face = m.kind,
    ends = [side].flat();
  // side：一是 u 大的那一頭、負一是另一頭、二是兩頭和背面，窗直接畫在牆上。
  for (const [[a, b], [c, d], turn] of [[[u0, v1], [u1, v1], 0], [[u1, v0], [u0, v0], 3], [[u1, v1], [u1, v0], 1], [[u0, v0], [u0, v1], -1]]) {
    m.kind = !face && turn && (ends.includes(2) || (turn === 3 ? ends.some(Boolean) : ends.includes(turn))) ? 5 : face;
    for (let k = 1; k < cuts.length; k++) {
      const [y, s] = cuts[k - 1],
        [Y, S] = cuts[k];
      m.quad(at(a, y, b), at(c, y, d), at(c, Y, d), at(a, Y, b), color, [s, s, S, S]);
    }
  }
  m.kind = face;
  if (top) m.quad(at(u0, y1, v1), at(u1, y1, v1), at(u1, y1, v0), at(u0, y1, v0), color);
  if (bottom) m.quad(at(u0, y0, v0), at(u1, y0, v0), at(u1, y0, v1), at(u0, y0, v1), color, [0.5, 0.5, 0.5, 0.5]);
  m.kind = was;
}
// 沿一個方向起伏的屋面。profile 是 [橫向位置, 高度]，由小到大。along 為真時橫向是 u。
function roof(m, at, profile, l0, l1, along, color, wall, base) {
  const q = (t, y, l) => (along ? at(t, y, l) : at(l, y, t));
  for (let k = 1; k < profile.length; k++) {
    const [a, y] = profile[k - 1],
      [b, Y] = profile[k];
    const was = m.kind;
    m.kind = y === Y ? 2 : 1;
    if (along) m.quad(q(a, y, l1), q(b, Y, l1), q(b, Y, l0), q(a, y, l0), color);
    else m.quad(q(a, y, l0), q(b, Y, l0), q(b, Y, l1), q(a, y, l1), color);
    m.kind = was === 5 ? 0 : was;
    // 兩頭的山牆。
    if (along) {
      m.quad(q(a, base, l1), q(b, base, l1), q(b, Y, l1), q(a, y, l1), wall);
      m.quad(q(b, base, l0), q(a, base, l0), q(a, y, l0), q(b, Y, l0), wall);
    } else {
      m.quad(q(b, base, l1), q(a, base, l1), q(a, y, l1), q(b, Y, l1), wall);
      m.quad(q(a, base, l0), q(b, base, l0), q(b, Y, l0), q(a, y, l0), wall);
    }
    m.kind = was;
  }
}
// 微微下垂的人字頂：中段比直線低一點。
const gable = (c, w, y, rise, lip = 0.55) => [[c - w - lip, y - 0.28], [c - w * 0.5, y + rise * 0.42], [c, y + rise], [c + w * 0.5, y + rise * 0.42], [c + w + lip, y - 0.28]];

// ---- 實例 ----
function stamp(parent, geo, material, rows, name, cast = false) {
  // 沒有東西也要有顏色欄位，著色器才編得過。
  if (!rows.length) rows = [[0, -50, 0, 0, 0.001, 0.001, 0.001, 0xffffff]];
  const mesh = new T.InstancedMesh(geo, material, rows.length),
    o = new T.Object3D(),
    c = new T.Color();
  rows.forEach(([x, y, z, a, sx, sy, sz, color, tilt = 0, roll = 0], k) => {
    o.position.set(x, y, z);
    o.rotation.set(tilt, a, roll, 'YXZ');
    o.scale.set(sx, sy, sz);
    o.updateMatrix();
    mesh.setMatrixAt(k, o.matrix);
    mesh.setColorAt(k, c.set(color));
  });
  mesh.computeBoundingSphere();
  mesh.name = name;
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  // 自己已經是一批，不必再進本層的共用池。
  mesh.userData.live = mesh.userData.lively = true;
  mesh.matrixAutoUpdate = false;
  parent.add(mesh);
  return mesh;
}

export function buildCity2(scene) {
  const root = new T.Group();
  root.name = 'city2';
  scene.add(root);
  const plain = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: T.DoubleSide, shadowSide: T.BackSide }),
    flat = new T.MeshStandardMaterial({ roughness: 0.85 }),
    shiny = new T.MeshStandardMaterial({ color: 0xd9a24e, metalness: 0.85, roughness: 0.25 }),
    pane = new T.MeshStandardMaterial({ roughness: 0.45 }),
    wave = new T.MeshStandardMaterial({ color: 0x6aa6c4, roughness: 0.16, metalness: 0.1 });
  plain.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { lampHour: dusk, clock: breath.clock, won: breath.won });
    s.vertexShader = 'attribute vec3 face;varying vec3 vFace,vAt,vUp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFace=face;vAt=position;vUp=normal;');
    s.fragmentShader = `uniform float lampHour,clock,won[5];varying vec3 vFace,vAt,vUp;
float ch(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float cn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ch(i),ch(i+vec2(1,0)),f.x),mix(ch(i+vec2(0,1)),ch(i+1.),f.x),f.y);}
// 扇貝一樣一排壓一排的花瓣：傳回離邊多遠、這一片的編號。
vec3 scale(vec2 p){float j=floor(p.y*2.);for(float k=0.;k<2.;k++){float r=j+k,o=.5*mod(r,2.),c=floor(p.x+o);vec2 d=vec2(p.x+o-c-.5,p.y-r*.5);float e=.5-length(d);if(e>0.)return vec3(k>.5?min(e,length(vec2(.5-abs(d.x),d.y+.5))-.5):e,c,r);}return vec3(0.,p);}
float glowPane=0.,laid=0.;vec3 glowLine=vec3(0.),soft=vec3(0.);
${pavingGLSL}
${waresGLSL}
` + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
 {int kind=int(vFace.z+.5);float y=vAt.y;vec3 N=normalize(vUp);vec2 side=vec2(vFace.x,y);
 float px=max(fwidth(vAt.x)+fwidth(vAt.z),fwidth(y));
 if(kind==1){
  // 瓦：一片片花瓣，沿著坡往下疊。
  vec2 h=normalize(N.xz+1e-5);float down=dot(vAt.xz,h)/max(.3,N.y),across=dot(vAt.xz,vec2(-h.y,h.x));
  vec3 t=scale(vec2(across,-down)*1.5);float near=clamp(1.3-px*3.2,0.,1.);
  diffuseColor.rgb*=mix(1.,(.66+.44*smoothstep(0.,.16,t.x))*(.84+.32*ch(t.yz+.5)),near)*(.90+.20*cn(vAt.xz*.35));
 }else if(kind==10){
  vec3 t=scale(vAt.xz*.86);float near=clamp(1.35-px*3.,0.,1.);
  diffuseColor.rgb*=mix(1.,(.70+.36*smoothstep(0.,.07,t.x))*(.84+.30*ch(t.yz+.5)),near)*(.88+.24*cn(vAt.xz*.5));
 }else if(kind==2||kind==7||kind==8){
  // 2 是散花的淺石，7 是街，8 是廣場的重瓣花。畫法在 paving.js。
  vec4 k=paving(vAt.xz,kind==7?1:kind==8?2:0,diffuseColor.rgb,px);diffuseColor.rgb=k.rgb;laid=kind==2?.45:.85;
  // 窄街常在影子裡，地磚自己帶一點暖光，顏色才不悶。
  soft=k.rgb*vec3(1.,.80,.60)*(kind==7?1.:kind==8?.5:.25);
  float r=length(vAt.xz);int i=int(mod(floor(atan(vAt.x,-vAt.z)/1.2566371+5.5),5.));
  // 光沿著銅線往花心流，那一境通了更亮。
  float run=pow(.5+.5*sin(r*.13+clock*1.1+.6*sin(r*.05)),6.);
  glowLine=vec3(1.,.56,.18)*k.a*(kind==2?.35:1.)*(.22+run*(.9+.9*won[i]));
 }else if(kind==3){
  float row=floor(y/.3);vec2 q=vec2(side.x/.72+.5*mod(row,2.),y/.3),g=abs(fract(q)-.5);float near=clamp(1.3-px*5.,0.,1.);
  diffuseColor.rgb*=mix(1.,(1.-.34*max(smoothstep(.45,.49,g.x),smoothstep(.38,.48,g.y)))*(.84+.3*ch(floor(q)+.5)),near);
 }else if(kind==0||kind==5){
  if(abs(N.y)<.3){
   // 灰泥：手抹的濃淡，簷下和牆腳有一點雨痕。
   float m=cn(side*vec2(.5,.8)+vAt.xz*.13)*.6+cn(side*vec2(2.6,1.9))*.4;
   diffuseColor.rgb*=.86+.24*m;diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.80,.86,.70),smoothstep(1.5,.2,y)*cn(vAt.xz*.8+y)*.7);
  }
  // 街燈映在牆腳的暖光。
  glowLine=diffuseColor.rgb*vec3(1.,.52,.22)*.20*exp(-max(y,0.)*.16)*step(abs(N.y),.3);
  if(kind==5&&abs(N.y)<.3){
   // 背街的牆。窗照視線往裡推，看得到窗洞的側面，走過去會跟著變；木架有受光的邊和影子。全在這裡算，沒有多一個三角形。
   float n=max(1.,floor(vFace.y*2./3.)),w=vFace.y*2./n;vec2 c=vec2((side.x+vFace.y)/w,(y-.6)/3.05),i=floor(c),f=(fract(c)-.5)*vec2(w,3.05);
   float s=px*.8+.006,wallId=floor(vFace.y*4.+.5)*.37+floor(dot(vAt.xz,N.xz)*.6+.37)*.61,id=ch(i+vec2(wallId)+3.);
   vec3 see=cameraPosition-vAt;vec3 along=vec3(N.z,0.,-N.x);vec2 slant=-vec2(dot(see,along),see.y)/max(dot(see,N),.12);slant=clamp(slant,-1.7,1.7);
   int sea=int(mod(floor(atan(vAt.x,-vAt.z)/1.2566371+5.5),5.));vec3 accent=mix(pvA[sea],vec3(.72,.62,.50),.42)*.82;
   // 木架：亮的上緣、暗的下緣，底下一道影子。
   float bh=f.y+1.5,bv=f.x-w*.5+.07;bv=bv<-w*.5?bv+w:bv;
   float drop=smoothstep(.0,.18,-bh)*0.+smoothstep(-.22,-.07,bh)*step(bh,-.07);diffuseColor.rgb*=1.-.34*drop;
   float beam=max(1.-smoothstep(.07,.07+s,abs(bh)),1.-smoothstep(.06,.06+s,abs(bv)));
   vec3 oak=vec3(.27,.165,.10)*(.8+.4*cn(vec2(side.x*1.5,y*9.)));oak*=1.+.9*smoothstep(.035,.065,bh)*step(abs(bh),.07)+.6*smoothstep(-.03,-.055,bv)*step(abs(bv),.06);
   diffuseColor.rgb=mix(diffuseColor.rgb,oak,beam);
   // 一樓有的是門。
   bool door=i.y<.5&&id>.80;vec2 o=f-vec2(0.,door?-.28:.1);float tall=door?.98:.62,wide=door?.52:.44;
   vec2 q=abs(o);float cap=.2*(1.-q.x*q.x*3.)*step(0.,o.y);
   float frame=(1.-smoothstep(wide+.12,wide+.12+s,q.x))*(1.-smoothstep(tall+.12,tall+.12+s,q.y-cap));
   // 窗扇漆成這條街的顏色，一格一格的百葉。
   float leaf=door?0.:step(wide+.13,q.x)*step(q.x,min(wide+.55,w*.5-.1))*step(q.y,tall+.02);
   if(leaf>0.)diffuseColor.rgb=accent*(.62+.5*smoothstep(.15,.85,fract(y*9.)))*(1.-.35*step(wide+.50,q.x));
   // 影子落在窗框的右下。
   vec2 sq=abs(o-vec2(.07,-.07));diffuseColor.rgb*=1.-.28*(1.-frame)*(1.-leaf)*(1.-smoothstep(0.,.1,max(sq.x-wide-.12,sq.y-cap-tall-.12)));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.75,.62)*(.82+.3*smoothstep(-.02,.1,o.x*.4+o.y*.4)),frame);
   float hole=(1.-smoothstep(wide,wide+s,q.x))*(1.-smoothstep(tall,tall+s,q.y-cap));
   if(hole>0.){
    const float deep=.17;vec2 g=o+slant*deep,G=abs(g);float Cap=.2*(1.-G.x*G.x*3.)*step(0.,g.y);vec3 inside;float lit=0.;
    if(G.x>wide||G.y>tall+Cap){
     // 窗洞的側面：上面最暗，窗台最亮。
     inside=vec3(.66,.57,.46)*(g.y<-tall?1.05:g.y>tall?.36:g.x>0.?.58:.74);
    }else if(door){float pl=abs(fract(g.x*4.8)-.5);inside=accent*.62*(.78+.34*smoothstep(.02,.1,pl));inside=mix(inside,pvGold,step(length(g-vec2(.32,-.12)),.05));}
    else{float bar=max(1.-smoothstep(.028,.028+s,G.x),1.-smoothstep(.028,.028+s,abs(g.y-.2)));
     // 玻璃後面還有一層：窗簾和屋裡的牆。
     vec2 r=o+slant*.5;float fold=smoothstep(.20,.24,abs(r.x)+.05*sin(r.y*6.));vec3 glass=mix(vec3(.10,.15,.19),vec3(.38,.50,.58),smoothstep(-.7,.9,g.y+g.x*.6));
     inside=mix(mix(glass,vec3(.66,.58,.48)*(.8+.2*sin(r.x*60.)),.5*fold),vec3(.84,.76,.64),bar);lit=(1.-bar)*step(id,.52)*(.5+.5*smoothstep(.8,-.5,r.y))*(1.-.35*fold);}
    diffuseColor.rgb=mix(diffuseColor.rgb,inside,hole);glowPane=hole*lit;
   }
   // 窗台和花：三扇有一扇種花。
   if(!door){float sill=step(abs(o.y+tall+.15),.05)*step(q.x,wide+.2);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.90,.82,.68)*(o.y+tall+.15>.015?1.1:.6),sill);
    if(ch(i+vec2(wallId)+8.)<.45&&q.x<wide+.14){float top=.15+.07*sin(o.x*13.)+.05*sin(o.x*29.);float h=o.y+tall+.1;if(h>-.20&&h<top){vec4 k=bouquet(vec2(side.x,y),pvA[sea],.15,1.,.8,vec3(0.));if(h<-.03)k=vec4(vec3(.48,.27,.16)*(.8+.3*step(.06,mod(side.x,.3))),1.);diffuseColor.rgb=mix(diffuseColor.rgb,k.rgb,k.a);glowPane*=1.-k.a;}}}
   // 爬牆的藤，開這條街的花。
   float vine=cn(vec2(side.x*.42+wallId*9.,1.))*1.15+.22*cn(side*1.3)-y*.085-.44;
   if(vine>0.&&frame<.5&&leaf<.5&&ch(vec2(wallId,2.))<.62){vec4 k=bouquet(side,pvA[sea],.27,1.,.24,vec3(0.));float edge=smoothstep(0.,.10,vine);if(k.a>.5&&edge>ch(floor(side/.27)))diffuseColor.rgb=k.rgb*(.70+.30*edge);else diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.20,.08),.72*edge);}
  }
 }}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=glowPane*lampHour*vec3(1.,.55,.20)*2.6+glowLine*lampHour+soft*(.045+.295*lampHour);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,.46,laid);');
  };
  plain.customProgramCacheKey = () => 'city2-plain';
  // 暖色的窗在日暮和夜裡會亮。白天看到的是玻璃：格條、天光和半截窗簾。
  pane.onBeforeCompile = (s) => {
    s.uniforms.lampHour = dusk;
    s.vertexShader = 'attribute float trade;flat varying float vTrade;varying vec3 vSpot;varying vec2 vSlant;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
 vSpot=position;vTrade=trade;{vec3 o=(instanceMatrix*vec4(position,1.)).xyz-cameraPosition;vec3 X=instanceMatrix[0].xyz,Y=instanceMatrix[1].xyz,Z=normalize(instanceMatrix[2].xyz);vSlant=vec2(dot(o,X)/dot(X,X),dot(o,Y)/dot(Y,Y))/max(-dot(o,Z),.15);}`);
    s.fragmentShader = 'uniform float lampHour;flat varying float vTrade;varying vec3 vSpot;varying vec2 vSlant;float lampOn=0.;vec3 lampTint=vec3(1.);\n' + waresGLSL + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
 {vec2 q=vSpot.xy;vec2 w=fwidth(q)*.9+.004;
 float bar=max(1.-smoothstep(.028,.028+w.x,abs(q.x)),max(1.-smoothstep(.018,.018+w.y,abs(q.y-.14)),1.-smoothstep(.018,.018+w.y,abs(q.y+.2))));
 float fold=smoothstep(.16,.20,abs(q.x)+.10*sin(q.y*5.+1.2))*(.82+.18*sin(q.x*70.));
 vec3 glass=mix(vec3(.10,.15,.19),vec3(.44,.57,.64),smoothstep(-.5,.6,q.y+q.x*.5));
 float warm=step(.7,diffuseColor.r);glass=mix(glass,vec3(.78,.70,.60)*fold,fold*.55*warm);
 lampOn=warm*(1.-bar)*(.55+.45*(1.-fold)+.35*smoothstep(.5,-.3,q.y));
 if(vTrade>-.5){
  // 店面的櫥窗：玻璃後面三層架子，擺著這家賣的東西。架子離玻璃半公尺，走過去會錯開。
  bar=max(1.-smoothstep(.016,.016+w.x,abs(abs(q.x)-.17)),1.-smoothstep(.014,.014+w.y,abs(q.y-.30)));
  vec2 g=q+clamp(vSlant,-2.5,2.5)*.34;vec2 b=vec2(g.x*4.+.5*step(1.,mod(floor(g.y*3.+1.5),2.)),g.y*3.+1.5),i=floor(b),f=fract(b)-.5;float h=wh(i+vTrade);
  glass=vec3(.34,.22,.13)*(.55+.45*smoothstep(-.7,.5,g.y))*(1.-.5*smoothstep(.55,.9,abs(g.x)));float shelf=step(f.y,-.40);glass=mix(glass,vec3(.60,.38,.20)*(f.y<-.46?.55:1.),shelf);
  vec4 k=ware(vec2(f.x,f.y-.03)*1.16,int(vTrade+.5),h);if(shelf<.5&&h>.08)glass=mix(glass,k.rgb,k.a);
  glass+=vec3(.20,.25,.28)*smoothstep(.10,.0,abs(q.x-q.y*.35+.22))*(1.-lampHour)*.5;
  lampOn=(1.-bar)*.62;lampTint=glass*2.1;diffuseColor.rgb=mix(glass,vec3(.84,.77,.66),bar);
 }else
 diffuseColor.rgb=mix(mix(glass,vColor,warm*lampHour*.7),vec3(.84,.77,.66),bar);}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_COLOR\n totalEmissiveRadiance+=vColor*lampTint*lampOn*lampHour*1.7;\n#endif');
  };
  pane.customProgramCacheKey = () => 'city2-pane';
  const sectors = [0, 1, 2, 3, 4].map(() => new Mass()),
    brass = new Mass(),
    plaza = new Mass(),
    outer = new Mass(),
    ground = new Mass(),
    water = new Mass();
  const windows = [],
    leaves = [],
    awnings = [],
    beams = [],
    crates = [],
    drums = [],
    lamps = [],
    crowns = [],
    trunks = [],
    cloths = [],
    marks = [],
    trims = [],
    hoods = [],
    sakura = [],
    cards = [];
  // 紫藤的城：藤灰和黛藍的花瓣瓦，配米白灰泥。
  const roofTone = (i, seed) => (blend([0x5a5480, 0x4c5a86, 0x6d5a80][seed % 3], tints[i], 0.1));
  const wallTone = (i, seed) => blend(PLASTER, tints[i], [0.28, 0.46, 0.14][seed % 3]);

  // 一排窗。face 在牆面上，n 扇平均分，避開 skip 的位置。
  const panes = (at, angle, u0, u1, v, y, n, tint, tall = 1.5, fancy = null, wide = 1.05, trade = -1) => {
    for (let k = 0; k < n; k++) {
      const [x, , z] = at(u0 + ((k + 0.5) * (u1 - u0)) / n, 0, v + 0.03);
      // 四成的人家傍晚點燈。
      if (fancy) trims.push([x, y, z, angle, wide, tall, 1, fancy[k % fancy.length]]);
      windows.push([x, y, z, angle, wide, tall, 0.1, tint === 0x5b6f80 && abs(sin(x * 12.9 + z * 7.3 + y * 3.1)) < 0.6 ? 0xffc983 : tint, 0, 0, trade]);
    }
  };
  const door = (p, angle, color, w = 1.15) => leaves.push([p[0], 1.12, p[2], angle, w, 2.24, 0.14, color]);
  const line = (at, u0, u1, v) => prism(brass, at, u0, u1, v, v + 0.09, BRASS - 0.07, BRASS + 0.07, tone(0xffffff), { bottom: true });

  // 朝著環路和廣場的那一頭山牆也開窗、釘木條，不留白牆。
  const inward = (at, w) => (hypot(at(w, 0, 0)[0], at(w, 0, 0)[2]) < hypot(at(-w, 0, 0)[0], at(-w, 0, 0)[2]) ? 1 : -1);
  const gableWindows = (q, at, w, d, top) => {
    const s = inward(at, w),
      m = sectors[q.i];
    for (const y of [BRASS, top - 0.3]) prism(m, at, min(s * w, s * (w + 0.1)), max(s * w, s * (w + 0.1)), -d, d, y - 0.1, y + 0.12, tone(TIMBER), { bottom: true });
    for (let y = 1.8; y < top - 0.9; y += 3.1)
      for (let v = -d + 2; v < d - 1; v += 3.4) {
        const [x, , z] = at(s * (w + 0.06), 0, v);
        trims.push([x, y, z, s > 0 ? q.angle + PI / 2 : q.angle - PI / 2, 1.05, 1.5, 1, accents[q.i][(q.seed >>> 2) % 3]]);
        windows.push([x, y, z, s > 0 ? q.angle + PI / 2 : q.angle - PI / 2, 1.05, 1.5, 0.1, (q.seed + floor(v * 7 + y)) % 3 ? 0xffcf8c : 0x5b6f80]);
      }
  };

  // ---- 臨街店屋 ----
  const skins = new Map(routes.flatMap((r) => r.lots.map((l) => [l.lot, l.skin])));
  for (const q of town) {
    if (q.ghost) continue;
    const m = q.original && q.i === 1 ? outer : sectors[q.i],
      at = local(q.east, q.south, q.angle),
      wall = wallTone(q.i, q.seed),
      tileTone = roofTone(q.i, q.seed >>> 3),
      w = q.width / 2,
      d = q.depth / 2,
      skin = skins.get(q.id),
      // 已經釘了真窗的那一頭不再畫窗。
      side = (q.type ? !q.original && q.row === 1 : q.r > 100 && q.r < 131) ? -inward(at, w) : 2;
    if (q.type === 0) {
      const shop = hollows.get(q.id),
        sides = (skin && !q.passage) || shop ? [[-w, w, q.h]] : skin ? [[-w, 0, q.h], [0, w, q.h]] : [[-w, -w * 0.06, q.h + 0.6], [-w * 0.06, w, q.h - 0.6]];
      const lowest = skin ? min(...(skin.u ?? skin.v).map(([, y]) => y)) : 0;
      sides.forEach(([a, b, h], k) => {
        const tint = k ? wallTone(q.i, q.seed + 1) : wall,
          top = skin ? lowest - 0.3 : h,
          foot = d - (q.recess ?? 0);
        if (shop) {
          // 朝街敞開的店：後牆、兩側和樓上。裡面由 rooms.js 佈置。
          const deep = shop.deep,
            gap = shop.half;
          prism(m, at, -w, w, -d, d - deep, 0, shop.high, tint, { ao: true });
          for (const s of [-1, 1]) prism(m, at, min(s * gap, s * w), max(s * gap, s * w), d - deep, d, 0, shop.high, tint, { ao: true });
          prism(m, at, -w, w, -d, d + JETTY, shop.high, top, tint, { ao: true, bottom: true, eave: true });
        } else {
          const rise = q.recess || q.passage ? LINTEL : BRASS,
            walls = q.passage ? (k ? [[q.passage, b]] : [[a, -q.passage]]) : [[a, b]];
          for (const [e, f] of walls) {
            prism(m, at, e, f, -d, foot, 0, 0.6, tone(SOCLE), { top: false });
            prism(m, at, e + 0.04, f - 0.04, -d + 0.04, foot - 0.04, 0.5, rise, tint, { ao: true, side: q.passage ? [side, k ? -1 : 1] : side });
          }
          prism(m, at, a, b, -d, d + JETTY, rise, top, k ? blend(tint.getHex(), 0xffffff, 0.15) : tint, { ao: true, bottom: true, eave: true, side });
          // 街燈角柱把退進去的早市口撐住，柱腳避開攤位和人。
          if (q.recess && k === 0) for (const u of [-w + 0.25, w - 0.25]) prism(m, at, u - 0.22, u + 0.22, d - 0.44, d, 0, LINTEL, tone(TIMBER), { ao: true });
        }
        // 紫藤城的指揮所和香藥鋪另有穹頂和玻璃花房，見 wisteria-works.js。
        if (skin || (/^S2R(04|11)$/.test(q.id))) return;
        if ((q.seed >>> (k + 2)) % 3) roof(m, at, gable((a + b) / 2, (b - a) / 2, top, 2.5 + ((q.seed >>> k) % 10) / 8, 0.2), -d - 0.3, d + JETTY + 0.45, true, tileTone, tint, top);
        else roof(m, at, gable(0, d, top, 3 + ((q.seed >>> k) % 9) / 8), a - 0.1, b + 0.1, false, tileTone, tint, top);
      });
      if (skin) {
        const base = lowest - 0.3;
        // 可以走的屋頂照路線登記的瓦面來砌，木板道才貼得住。
        if (skin.u) roof(m, at, skin.u, -d - 0.3, d + 0.4, true, tileTone, wall, base);
        else roof(m, at, [...skin.v].reverse().map(([v, y]) => [-v, y]).concat(skin.v.slice(1)), -w, w, false, tileTone, wall, base);
      }
      if (q.passage) for (const [a, b] of [[-w, -q.passage], [q.passage, w]]) line(at, a, b, d - (q.recess ?? 0));
      else if (!shop) line(at, -w, w, d);
      const top = skin ? lowest - 0.3 : q.h - 0.6,
        face = d + JETTY;
      for (let y = shop ? shop.high + 1.5 : 5.1; y < top - 0.9; y += 3.2) {
        panes(at, q.angle, -w + 0.5, w - 0.5, face, y, 6, 0x5b6f80, 1.5, [accents[q.i][(q.seed >>> 2) % 3]]);
        // 每層一道腰線，窗與窗之間立木柱。
        prism(m, at, -w, w, face, face + 0.1, y - 1.62, y - 1.46, tone(TIMBER), { bottom: true });
      }
      for (let k = 0; k <= 6; k += k === 0 || k === 5 ? 1 : 2) {
        const u = -w + 0.5 + (k * (2 * w - 1)) / 6;
        prism(m, at, u - 0.1, u + 0.1, face, face + 0.08, shop ? shop.high : 3.5, top - 0.05, tone(TIMBER), { top: false });
      }
      for (let u = -w + 0.9; u < w; u += 2.95) {
        if ((shop) || (q.passage && abs(u) < q.passage)) continue;
        const [x, , z] = at(u, 0, d + 0.1);
        beams.push([x, (q.recess || q.passage ? LINTEL : BRASS) - 0.14, z, q.angle, 0.2, 0.22, 0.75, TIMBER]);
      }
      if (!shop && !q.recess) {
        const inner = q.passage ? w - 6.2 : w - 8.4;
        const paint = [accents[q.i][(q.seed >>> 4) % 3]];
        panes(at, q.angle, -w + 1.2, -inner, d - 0.05, 1.62, 2, 0xffd79a, 1.5, paint, 1.45, wareOf(q.name));
        panes(at, q.angle, inner, w - 1.2, d - 0.05, 1.62, 2, 0xffd79a, 1.5, paint, 1.45, wareOf(q.name));
        if (!q.passage) door(at(0, 0, d), q.angle, TIMBER, 1.5);
        // 棚布收在黃銅線以下，離街心淨空還有一段。
        if (q.i !== 1 || q.court)
          for (const u of [-5.7, 5.7]) {
            const [x, , z] = at(u, 0, d + 0.62);
            hoods.push([x, AWNING - 0.06, z, q.angle, 5.6, 1, 1.25, accents[q.i][((q.seed >>> 3) + (u > 0 ? 1 : 0)) % 3]]);
          }
      }
      {
        // 招牌橫著掛在門上方，沿街走才看得到；離地三公尺三以上。
        const [x, , z] = at(0, 0, d + JETTY + 0.95);
      }
      if (q.r > 100 && q.r < 131) gableWindows(q, at, w, d, top);
      if (q.recess) for (const [a, b] of q.passage ? [[-w + 1, -q.passage - 0.6], [q.passage + 0.6, w - 1]] : [[-w + 1, w - 1]]) panes(at, q.angle, a, b, d - q.recess, 1.66, q.passage ? 2 : 5, 0xffd79a, 1.5, [accents[q.i][(q.seed >>> 4) % 3]], 1.35, wareOf(q.name));
      continue;
    }
    // 街坊、拱廊和貨棧照地籍的量體。門的位置和敲門、進出的屋門一致。
    const list = volumes(q);
    list.forEach((v, k) => {
      const a = v.x - v.width / 2,
        b = v.x + v.width / 2,
        low = v.base > 0;
      prism(m, at, a, b, -d, v.front, v.base, skin ? min(v.top, min(...(skin.u ?? skin.v).map(([, y]) => y)) - 0.2) : v.top, k ? blend(wall.getHex(), 0xffffff, 0.2) : wall, { ao: true, bottom: low, eave: true, side });
      const lid = k === list.length - 1 || list[k].top >= q.h - 0.1 || [3, 6].includes(q.model);
      if (lid && !skin) roof(m, at, gable((v.front - d) / 2, (v.front + d) / 2, v.top, 2 + (q.seed % 9) / 8, 0.45), a - 0.25, b + 0.25, false, tileTone, wall, v.top);
      // 廢棄貨棧的窗都釘死了。
      if (!(q.id === 'H2L28-01')) for (let y = max(v.base, 3.4) + 1.5; y < v.top - 0.8; y += 3) panes(at, q.angle, a + 0.6, b - 0.6, v.front, y, max(1, floor(v.width / 3.6)), 0x5b6f80);
    });
    if (skin) {
      const low = min(...(skin.u ?? skin.v).map(([, y]) => y)) - 0.2;
      if (skin.u) roof(m, at, [[-w, skin.u[0][1]], ...skin.u.slice(1, -1), [w, skin.u.at(-1)[1]]], -d, d + 0.3, true, tileTone, wall, low);
      else roof(m, at, [...skin.v].reverse().map(([v, y]) => [-v, y]).concat(skin.v.slice(1)), -w - 0.1, w + 0.1, false, tileTone, wall, low);
    }
    if (!q.original && q.row === 1) gableWindows(q, at, w, d, list[0].top);
    if (q.type === 5) for (let k = 0; k <= q.bays; k++) prism(m, at, (k / q.bays - 0.5) * (q.width - 0.58) - 0.28, (k / q.bays - 0.5) * (q.width - 0.58) + 0.28, d - 0.57, d, 0, 4.68, tone(SOCLE), { ao: true });
    const p = stoop(q, 0.04);
    door([p.x, 0, p.z], q.angle, q.type === 3 ? 0x5f7f86 : TIMBER);
  }

  // ---- 街區背後的連片屋頂 ----

  // ---- 廣場 ----
  for (const o of plazaHalls) {
    const b = hallBox(o),
      at = local(b.x, b.z, b.angle),
      // 朝廣場的那一面。
      s = o.id === 'inn' ? 1 : 1,
      c = tone(o.tint);
    prism(plaza, at, -o.hw, o.hw, -o.hd, o.hd, 0, 0.6, tone(SOCLE), { top: false });
    prism(plaza, at, -o.hw + 0.04, o.hw - 0.04, -o.hd + 0.04, o.hd - 0.04, 0.5, BRASS, c, { ao: true, side: 2 });
    prism(plaza, at, -o.hw, o.hw, -o.hd, o.hd + JETTY, BRASS, o.h - 2.2, c, { ao: true, bottom: true, eave: true, side: 2 });
    roof(plaza, at, gable(0, o.hd, o.h - 2.2, 3.6), -o.hw - 0.2, o.hw + 0.2, false, blend(CLAY, 0x7d5f52, 0.5), c, o.h - 2.2);
    line(at, -o.hw, o.hw, o.hd * s);
    panes(at, b.angle, -o.hw + 1, o.hw - 1, o.hd + JETTY, 5, 6, 0x5b6f80);
    panes(at, b.angle, -o.hw + 1, -1.4, o.hd - 0.02, 1.65, 3, 0xffd79a, 1.7);
    panes(at, b.angle, 1.4, o.hw - 1, o.hd - 0.02, 1.65, 3, 0xffd79a, 1.7);
    door(at(0, 0, o.hd), b.angle, TIMBER, 1.6);
  }
  {
    // 寄售拱廊：一排細柱、五道尖拱、挑出的屋頂。櫃檯在前面，後牆掛布。
    const at = local(consignBox.x, consignBox.z, consignBox.angle),
      { hw, hd } = consignBox,
      cream = tone(0xf3e9d6),
      n = 5,
      wide = (2 * hw) / n;
    // 紫藤的城換成藤圈花廊，在 wisteria-market.js。
    for (let k = 0; k < n; k++) {
      const [x, , z] = at(-hw + (k + 0.5) * wide, 0, hd - 0.2);
      lamps.push([x, 2.62, z, 0, 0.13, 0.19, 0.13, 0xffd28a]);
    }
  }
  {
    // 星芒旅店：木構、老虎窗、二樓望塔的拱窗和門前的燈。
    const b = hallBox(plazaHalls[0]),
      at = local(b.x, b.z, b.angle),
      { hw, hd, h } = plazaHalls[0],
      wood = tone(0x7c4f3a),
      f = hd + JETTY;
    for (let k = 0; k <= 8; k++) prism(plaza, at, -hw + (k * 2 * hw) / 8 - 0.13, -hw + (k * 2 * hw) / 8 + 0.13, f, f + 0.1, BRASS, h - 2.2, wood);
    for (const y of [BRASS + 0.25, 6.3, h - 2.5]) prism(plaza, at, -hw, hw, f, f + 0.12, y, y + 0.24, wood, { bottom: true });
    for (const u of [-7, 0, 7]) {
      const w = u ? 1.5 : 2.3,
        y = u ? h - 1.5 : h - 2.4;
      prism(plaza, at, u - w, u + w, hd - 2.6, f - 0.2, y - 0.8, y + 1.8, tone(0xf7e6c6));
      roof(plaza, at, [[u - w - 0.35, y + 1.6], [u, y + 1.8 + w], [u + w + 0.35, y + 1.6]], hd - 4.4, f + 0.25, true, tone(0x8a4a55), tone(0xf7e6c6), y + 1.6);
      for (const d of u ? [0] : [-0.95, 0.95]) {
        const [x, , z] = at(u + d, 0, f - 0.16);
        windows.push([x, y + 0.75, z, b.angle, 1.25, 1.75, 0.1, 0xffd08a]);
      }
    }
    for (const u of [-3.1, 3.1, -9.2, 9.2]) {
      const [x, , z] = at(u, 0, f + 0.35);
      lamps.push([x, 3.5, z, 0, 0.24, 0.36, 0.24, 0xffcf86]);
    }
  }
  // 轉移門和大樹在 wisteria.js。圓筒的畫法，地標共用。
  const drum = (m, x, z, r, y0, y1, color, n = 24, r1 = r, k = FULL) => {
    for (let j = 0; j < n; j++) {
      const a = (j * 2 * PI) / n,
        b = ((j + 1) * 2 * PI) / n,
        q = (t, R, y) => [x + R * sin(t), y, z + R * cos(t)];
      m.quad(q(a, r, y0), q(b, r, y0), q(b, r1, y1), q(a, r1, y1), color, k);
      if (r1 > 0.01) m.quad([x, y1, z], q(a, r1, y1), q((a + b) / 2, r1 / cos(PI / n), y1), q(b, r1, y1), color);
    }
  };

  // ---- 地標 ----
  const mark = (id) => landmarks.find((o) => o.id === id),
    place = (o, m, r, y0, y1, c, n, r1) => drum(m, o.x, o.z, r, y0, y1, tone(c), n, r1, [0.6, 0.6, 1, 1]);
  // 紫藤的城裡地標只有那棵樹。
  // 跨街連廊：底高固定，街心淨空以上。

  // ---- 染坊院子：二樓高度的布架延續街邊的線，底下通往兩側的院子 ----
  for (const s of [-1, 1]) {
    const x = s * (halfWidth(1, 173.6) + 0.2),
      p = world(1, 173.35, x),
      at = local(p.x, p.z, -step);
    for (const y of [LINTEL, 9.3]) prism(sectors[1], at, -0.14, 0.14, -13.6, 13.6, y, y + 0.28, tone(TIMBER), { bottom: true });
    for (let k = 0; k < 9; k++) {
      const [X, , Z] = at(0, 0, -10.8 + k * 2.7);
      cloths.push([X, 7.1, Z, -step + PI / 2, 2.2, 4.3, 0.06, [0xa9cfe4, 0xf4f1e6, 0x7fb0d2][k % 3]]);
    }
  }
  // 望塔街兩側的睡蓮淺渠，和路面齊平。
  const avenue = (x0, x1, r0, r1, y, m, c, k) => {
    const q = (r, x) => {
      const p = world(1, r, x);
      return [p.x, y, p.z];
    };
    m.quad(q(r0, x0), q(r0, x1), q(r1, x1), q(r1, x0), c, k);
  };

  // ---- 內城城牆、城門和湖岸巨拱 ----
  const reach = WALL * tan(half);
  for (let i = 0; i < 5; i++) {
    const at = (() => {
        const a = -i * step;
        // u 往右，v 往城內。
        return (u, y, v) => [u * cos(a) + (v - WALL) * sin(a), y, -u * sin(a) + (v - WALL) * cos(a)];
      })(),
      c = i === 1 ? 0 : OFFSET,
      g = gateHalf(i) + (i === 1 ? ARCH.leg : 0),
      stoneTone = blend(0xd9cdb9, tints[i], 0.16);
    // 紫藤的城沒有內城牆，只有原本那圈五邊形的大城牆。
    // 外城牆留在原位，城門兩側的塔樓照原本的尺寸。
    const far = (u, y, v) => {
      const a = -i * step;
      return [u * cos(a) + (v - gate) * sin(a), y, -u * sin(a) + (v - gate) * cos(a)];
    };
    for (const s of [-1, 1]) {
      prism(outer, far, s > 0 ? 36 : -span, s > 0 ? span : -36, -4.5, 4.5, 0, 14, stoneTone, { ao: true });
      prism(outer, far, s * 30 - 8, s * 30 + 8, -5.5, 13.5, 0, 28, stoneTone, { ao: true });
      roof(outer, far, gable(4, 9.5, 28, 11, 0.6), s * 30 - 8.6, s * 30 + 8.6, false, roofTone(i, 1), stoneTone, 28);
      for (let j = 0; j < 6; j++) prism(outer, far, s * 25 - 1.5, s * 25 + 1.5, 29 + j * 3, 31 + j * 3, 0, 2, tone(0xa77a52));
    }
  }

  // ---- 地面 ----
  // 一圈一圈接起來，不相疊，從高空看才不會閃。
  const band = (r0, r1, y, c, n = 60) => {
    for (let j = 0; j < n; j++) {
      const q = (k, r) => [r * sin((k * 2 * PI) / n), y, r * cos((k * 2 * PI) / n)];
      ground.quad(q(j, r0), q(j, r1), q(j + 1, r1), q(j + 1, r0), tone(c));
    }
  };
  const strip = (m, i, pts, w, y, c) => {
    for (let k = 1; k < pts.length; k++) {
      const [r, x] = pts[k - 1],
        [R, X] = pts[k],
        a = world(i, r, x),
        b = world(i, R, X),
        // 轉角兩段各伸出一點，不露縫。
        d = hypot(b.x - a.x, b.z - a.z),
        e = k === pts.length - 1 ? 0 : w * 0.18,
        n = [(-(b.z - a.z) / d) * w, ((b.x - a.x) / d) * w],
        f = [((b.x - a.x) / d) * e, ((b.z - a.z) / d) * e];
      m.quad([a.x + n[0], y, a.z + n[1]], [b.x + f[0] + n[0], y, b.z + f[1] + n[1]], [b.x + f[0] - n[0], y, b.z + f[1] - n[1]], [a.x - n[0], y, a.z - n[1]], tone(c));
    }
  };
  const penta = (r, y, c) => {
    const at = (k) => [(r / cos(half)) * sin((k + 0.5) * step), y, (-r / cos(half)) * cos((k + 0.5) * step)];
    for (let k = 0; k < 5; k++) ground.quad([0, y, 0], at(k + 1), [(at(k + 1)[0] + at(k)[0]) / 2, y, (at(k + 1)[2] + at(k)[2]) / 2], at(k), tone(c));
  };
  // 紫藤的城，整片地面在 wisteria.js。

  // ---- 擺設：大、中、小三件一組 ----
  for (const s of [-1, 1]) {
    // 望塔街口的蜜餅攤和布料攤。榛婆站在蜜餅攤前面，第一段任務從這裡開始。
    const p = world(1, 122.4, s * 5.9),
      at = local(p.x, p.z, -step),
      spot = (u, v) => at(u, 0, v);
    for (const u of [-0.9, 0.9]) {
      const [x, , z] = spot(u, 0);
      lamps.push([x, 2.25, z, 0, 0.15, 0.2, 0.15, 0xffc860]);
    }
  }
  // 噴泉的水面。石盆和銅莖在 wisteria-market.js。
  for (const o of springs) {
    drum(water, o.x, o.z, 1.5, 0.6, 0.66, tone(0xffffff), 15);
  }
  // 公告板：轉移門旁收發木箱的那一塊。
  // 生命紀念小禮拜堂：石砌門面、尖拱、花窗、梭徽和石階。屋頂那條路照舊。
  {
    const q = index.get(west.id),
      at = local(q.east, q.south, q.angle),
      v = q.depth / 2,
      door = rooms.chapel.door,
      m = sectors[q.i],
      c = tone(0xd9cfbd);
    // 門的位置照地籍換回這棟樓自己的座標。
    const dx = door.x - q.east,
      dz = door.z - q.south,
      A = at(1, 0, 0),
      O = at(0, 0, 0),
      u0 = dx * (A[0] - O[0]) + dz * (A[2] - O[2]);
    for (let k = 0; k < 3; k++) prism(m, at, u0 - 2.1 + k * 0.3, u0 + 2.1 - k * 0.3, v, v + 1.2 - k * 0.32, 0, 0.05 + k * 0.045, tone(SOCLE));
    for (const s of [-1, 1]) {
      prism(m, at, u0 + s * 1.95 - 0.28, u0 + s * 1.95 + 0.28, v, v + 0.34, 0, 5.2, c);
      prism(m, at, u0 + s * 1.95 - 0.36, u0 + s * 1.95 + 0.36, v, v + 0.42, 5.2, 5.5, c);
      const [x, , z] = at(u0 + s * 1.45, 0, v + 0.5);
      lamps.push([x, 2.5, z, 0, 0.15, 0.24, 0.15, 0xffd28a]);
    }
    roof(m, at, [[v, 5.5], [v + 0.3, 5.5], [v + 0.55, 5.45]], u0 - 2.5, u0 + 2.5, false, roofTone(4, 1), c, 5.4);
    // 尖拱和花窗：一圈五片的石花，中間透光。
    for (let k = 0; k < 10; k++) {
      const a = (k * PI) / 5,
        b = ((k + 1) * PI) / 5,
        p = (r, t) => at(u0 + r * (1 + 0.14 * cos(t * 5)) * sin(t), 4.05 + r * (1 + 0.14 * cos(t * 5)) * cos(t), v + 0.14);
      m.kind = 4;
      m.quad(p(0.98, a), p(0.72, a), p(0.72, b), p(0.98, b), c);
      m.kind = 0;
    }
    {
      const [x, , z] = at(u0, 0, v + 0.06);
      windows.push([x, 4.05, z, q.angle, 1.35, 1.35, 0.1, 0xffd08a]);
      const [X, , Z] = at(u0, 0, v + 0.09);
      leaves.push([X, 1.2, Z, q.angle, 1.7, 2.4, 0.14, 0x6a4530]);
      // 梭徽：門楣上一枚橫放的銅梭。
      for (const e of [-1, 1]) brass.quad(at(u0 + e * 0.85, 2.84, v + 0.22), at(u0, 2.64, v + 0.26), at(u0 + e * 0.85, 2.84, v + 0.22), at(u0, 3.04, v + 0.26), tone(0xffffff));
    }
  }
  // 燈：貼著牆，光球高過人、低過黃銅線的那一段。
  for (const f of fronts) {
    if (f.court || index.get(f.id)?.ghost) continue;
    const at = local(world(f.i, f.r, f.x).x, world(f.i, f.r, f.x).z, f.angle),
      [x, , z] = at(9.2, 0, f.depth / 2 + 0.42);
    lamps.push([x, 4.1, z, 0, 0.24, 0.34, 0.24, 0xffd28a]);
  }
  // 接駁道兩旁的路燈和樹，遠遠就看得出路往哪裡去。紫藤的城由掛燈指路。

  // ---- 屋頂路線：只有走得上去的地方披赭黃帆布 ----
  for (const r of routes) {
    for (const l of r.lots)
      for (const o of l.decks) {
        // 帆布鋪在木板道下方，兩側各垂一截。
        const q = o.q,
          u = (o.a + o.b) / 2,
          [pu, pv] = o.axis === 'u' ? [u, o.mid] : [o.mid, u],
          [x, , z] = local(q.east, q.south, q.angle)(pu, 0, pv),
          y = (o.y0 + o.y1) / 2,
          long = hypot(o.b - o.a, o.y1 - o.y0),
          slope = atan2(o.y1 - o.y0, o.b - o.a);
        if (o.axis === 'u') marks.push([x, y - 0.13, z, q.angle, long, 0.05, o.half * 2 + 0.5, ROUTE_MARK, 0, slope]);
        else marks.push([x, y - 0.13, z, q.angle, o.half * 2 + 0.5, 0.05, long, ROUTE_MARK, -slope, 0]);
      }
    for (const o of r.ladders) {
      const at = local(o.q.east, o.q.south, o.q.angle),
        s = Math.sign(o.u),
        // 梯子背後的牆上掛一幅到地的帆布，從街上就看得到。
        [x, , z] = at(s * (o.q.width / 2 + 0.07), 0, o.v);
      marks.push([x, o.high / 2, z, o.q.angle, 0.06, o.high, 1.5, ROUTE_MARK]);
      const [X, , Z] = at(s * (o.q.width / 2 + 0.3), 0, o.v + (o.v > 0 ? -1.5 : 1.5));
      marks.push([X, 0.35, Z, o.q.angle, 0.55, 0.7, 0.8, ROUTE_MARK]);
      // 朝街的牆角再掛一塊。
      const [a, , b] = at(s * (o.q.width / 2 - 0.7), 0, o.q.depth / 2 + JETTY + 0.05);
      marks.push([a, 5.2, b, o.q.angle, 1.1, 3.4, 0.07, ROUTE_MARK]);
    }
  }

  // ---- 窗框、窗楣、窗板和花箱 ----
  // own 是一的地方用各家的顏色，其餘用自己的顏色。
  const fitted = (parts) => {
    const p = [], n = [], c = [], own = [];
    for (const [g, color, mine] of parts) {
      const q = g.index ? g.toNonIndexed() : g;
      q.computeVertexNormals();
      for (let k = 0; k < q.attributes.position.count; k++) {
        for (const [list, a] of [[p, q.attributes.position], [n, q.attributes.normal]]) list.push(a.getX(k), a.getY(k), a.getZ(k));
        const t = tone(color);
        c.push(t.r, t.g, t.b);
        own.push(mine);
      }
    }
    const g = new T.BufferGeometry();
    for (const [k, a, m] of [['position', p, 3], ['normal', n, 3], ['hue', c, 3], ['own', own, 1]]) g.setAttribute(k, new T.Float32BufferAttribute(a, m));
    return g;
  };
  // 貼牆的木條：只留看得見的面。sides 是要哪幾面：l 左、r 右、t 上、b 下，正面一定有。
  const bar = (x, y, z, sx, sy, sz, sides) => {
    const [a, b, c, d, e, f] = [x - sx / 2, x + sx / 2, y - sy / 2, y + sy / 2, z - sz / 2, z + sz / 2],
      p = [],
      quad = (...q) => [0, 1, 2, 0, 2, 3].forEach((k) => p.push(...q[k]));
    quad([a, c, f], [b, c, f], [b, d, f], [a, d, f]);
    if (sides.includes('l')) quad([a, c, e], [a, c, f], [a, d, f], [a, d, e]);
    if (sides.includes('r')) quad([b, c, f], [b, c, e], [b, d, e], [b, d, f]);
    if (sides.includes('t')) quad([a, d, f], [b, d, f], [b, d, e], [a, d, e]);
    if (sides.includes('b')) quad([a, c, e], [b, c, e], [b, c, f], [a, c, f]);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    return g;
  };
  const skin = (fn, nu, nv) => {
    const p = [];
    for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) p.push(...fn((a + i) / nu, (b + j) / nv));
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    return g;
  };
  // 窗楣像一片花瓣的尖。
  const ogee = (t) => 0.1 * (1 - t * t) + 0.2 * (1 - abs(t)) ** 2;
  // 花畫在薄片上，按花的輪廓裁。hue 存的是片上的位置，own 是二的是窗台花，三的是櫻花。
  const sprigs = [[0.3, 0, 0.3], [0.2, 0.05, 0.36]].map(([z, y, h]) => [skin((u, v) => [(u - 0.5) * 1.22, -0.62 + y + v * h, z + 0.07 * sin(u * PI) - 0.06 * v], 2, 1), 0xffffff, 2]);
  const trimGeo = fitted([
    [bar(-0.55, 0, 0.05, 0.1, 1.04, 0.14, 'r'), 0xf7ecd8, 0],
    [bar(0.55, 0, 0.05, 0.1, 1.04, 0.14, 'l'), 0xf7ecd8, 0],
    [skin((u, v) => [(u * 2 - 1) * 0.64, 0.5 + v * (0.05 + ogee(u * 2 - 1)), 0.13], 4, 1), 0xf7ecd8, 0.85],
    [skin((u, v) => [(1 - u * 2) * 0.64, 0.55 + ogee(1 - u * 2), 0.17 * v], 2, 1), 0xd9a24e, 0],
    [bar(0, -0.64, 0.2, 1.16, 0.18, 0.26, 'lrb'), 0x8a6447, 0],
    [bar(-0.85, 0, 0.05, 0.46, 1, 0.07, 'lb'), 0xffffff, 1],
    [bar(0.85, 0, 0.05, 0.46, 1, 0.07, 'rb'), 0xffffff, 1],
    ...sprigs,
  ]);
  // 棚布：往外鼓的弧面，條紋相間，垂邊是一圈花瓣。
  const N = 10;
  const hoodGeo = fitted(Array.from({ length: N }, (_, k) => {
    const x = (u) => -0.5 + (k + u) / N,
      out = (v) => [-0.02 - 0.5 * v ** 1.7, -0.5 + v];
    return [
      [skin((u, v) => [x(u), ...out(v)], 1, 4), 0xfff6e8, k % 2],
      [skin((u, v) => [x(u), -0.52 - v * (0.1 + 0.15 * sin(u * PI)), 0.5], 4, 1), 0xfff6e8, k % 2],
    ];
  }).flat());
  // 一簇櫻花：七片薄片圍著一個粉色的芯，每片上畫著一小叢花。
  const posyGeo = fitted([[new T.OctahedronGeometry(0.74), 0xffffff, 4]].concat(Array.from({ length: 7 }, (_, k) => {
    const y = 1 - (2 * (k + 0.5)) / 7,
      a = k * 2.39996,
      q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(sqrt(1 - y * y) * sin(a), y, sqrt(1 - y * y) * cos(a)));
    return [new T.PlaneGeometry(1.75, 1.75).translate(0, 0, 0.62).applyQuaternion(q), 0xffffff, 3];
  })));
  {
    // 花瓣薄，會透光，法線往上偏，底下看也是亮的。
    const { position: p, normal: n, hue } = posyGeo.attributes;
    for (let k = 0; k < p.count; k++) {
      const d = new T.Vector3(p.getX(k), p.getY(k), p.getZ(k)).normalize().add(new T.Vector3(0, 1.1, 0)).normalize(),
        [x, y] = [[-1, 1], [-1, -1], [1, 1], [-1, -1], [1, -1], [1, 1]][k % 6];
      n.setXYZ(k, d.x, d.y, d.z);
      if (posyGeo.attributes.own.getX(k) < 3.5) hue.setXYZ(k, x, y, floor(k / 6));
    }
    const t = trimGeo.attributes;
    for (let k = 0; k < t.own.count; k++) if (t.own.getX(k) > 1.5) t.hue.setXYZ(k, t.position.getX(k), t.position.getY(k), t.position.getZ(k) > 0.24 ? 1 : 0);
  }
  const petals = new T.MeshStandardMaterial({ roughness: 0.9, emissive: 0xffa9c4, emissiveIntensity: 0.34, side: T.DoubleSide });
  const dressed = new T.MeshStandardMaterial({ roughness: 0.8, side: T.DoubleSide });
  dressed.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute vec3 hue;attribute float own;varying vec4 vCard;\n' + s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n vColor=own>1.5?instanceColor:mix(hue,instanceColor,own);vCard=vec4(hue+vec3(0.,0.,instanceMatrix[3].x),own);\n#endif');
    s.fragmentShader = 'varying vec4 vCard;\n' + waresGLSL + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
 if(vCard.w>1.5){vec2 p=vCard.xy;vec4 k;
  // 每扇窗、每簇花排得都不一樣。
  float mine=floor(vCard.z*3.)*.37;
  if(vCard.w<2.5){k=bouquet(p,vColor,.165,1.,.86,vec3(-.44,mine,1.));if(k.a<.5){if(p.y>-.52)discard;k.rgb=vec3(.12,.24,.09);}}
  else if(vCard.w<3.5){k=bouquet(p,vec3(1.,.42,.62),.30,0.,.97,vec3(0.,.74+.1*sin(mine*9.),2.));if(k.a<.5)discard;k.rgb=mix(k.rgb,vec3(1.,.66,.78),.38);}
  else k.rgb=vec3(.96,.52,.66);
  diffuseColor.rgb=k.rgb;}`);
  };
  dressed.customProgramCacheKey = () => 'city2-dressed';
  petals.onBeforeCompile = dressed.onBeforeCompile;
  petals.customProgramCacheKey = dressed.customProgramCacheKey;

  // ---- 屋頂花園：走得上去的平屋頂，四邊種花，讓開木板道 ----
  for (const r of routes)
    for (const l of r.lots) {
      if (!l.skin.v || l.skin.v[0][1] !== l.skin.v[1][1]) continue;
      const q = l.decks[0].q,
        at = local(q.east, q.south, q.angle),
        w = q.width / 2 - 0.55,
        d = l.skin.v[1][0] - 0.6,
        y = l.skin.v[0][1];
      const busy = (u, v) => l.decks.some((o) => {
        const [a, b] = o.axis === 'u' ? [u, v] : [v, u];
        return abs(b - o.mid) < o.half + 1.3 && a > min(o.a, o.b) - 1.5 && a < max(o.a, o.b) + 1.5;
      });
      const plot = (u, v, long) => {
        if (busy(u, v)) return;
        const [x, , z] = at(u, 0, v);
        crates.push([x, y + 0.28, z, q.angle, long ? 2.2 : 0.8, 0.56, long ? 0.8 : 2.2, 0x9a7050]);
        for (let k = 0; k < 4; k++) {
          const e = -0.8 + k * 0.53,
            [X, , Z] = at(u + (long ? e : 0), 0, v + (long ? 0 : e));
          crowns.push([X, y + 0.72, Z, k, 0.44, 0.4, 0.44, k % 3 === 1 ? 0x86ab5c : accents[q.i][(k + floor(abs(u + v))) % 3]]);
        }
      };
      for (let u = -w + 1.3; u < w - 1; u += 2.6) for (const s of [-1, 1]) plot(u, s * d, true);
      for (let v = -d + 2.4; v < d - 2; v += 2.6) for (const s of [-1, 1]) plot(s * w, v, false);
      for (const [u, v] of [[-w * 0.5, -d * 0.45], [w * 0.5, d * 0.45], [-w * 0.5, d * 0.45], [w * 0.5, -d * 0.45]]) {
        // 大盆的圓樹。
        if (busy(u, v)) continue;
        const [x, , z] = at(u, 0, v);
        drums.push([x, y + 0.45, z, 0, 0.8, 0.9, 0.8, 0xc9855a]);
        trunks.push([x, y + 1.5, z, 0, 0.1, 1.6, 0.1, 0x6a4b3c]);
        for (const [dx, dy, dz, R] of [[0, 0.5, 0, 1.1], [0.7, 0, 0.3, 0.8], [-0.6, 0.1, -0.4, 0.85]]) crowns.push([x + dx, y + 2.6 + dy, z + dz, dx, R, R * 0.85, R, blend(0x8fae6a, accents[q.i][0], 0.4).getHex()]);
      }
    }

  // ---- 招牌和貨盤：一張薄片，形狀和圖都是畫的 ----
  const carved = new T.MeshStandardMaterial({ roughness: 0.75, side: T.DoubleSide });
  carved.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { lampHour: dusk, clock: breath.clock });
    s.vertexShader = 'uniform float clock;attribute float trade;flat varying float vTrade;varying vec2 vSpot;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
 vSpot=position.xy;vTrade=trade;if(trade<31.5){float a=.07*sin(clock*1.2+instanceMatrix[3].x+instanceMatrix[3].z)*(.42-position.y);transformed.z+=a;}`);
    s.fragmentShader = 'uniform float lampHour;flat varying float vTrade;varying vec2 vSpot;vec3 shine=vec3(0.);\n' + waresGLSL + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
 {vec2 q=vSpot;
 if(vTrade>31.5){
  // 斜放的貨盤：木框、格子，兩排貨。
  vec2 b=vec2(q.x*4.,q.y*2.)+.5*vec2(0.,0.),i=floor(b),f=fract(b)-.5;float rim=max(abs(q.x)-.47,abs(q.y)-.44),h=wh(i+vTrade+floor(vColor.xy*9.));
  vec3 c=mix(vec3(.30,.18,.10),vec3(.44,.28,.16),step(.1,fract(q.x*9.)));vec4 k=ware(f*1.06,int(vTrade-31.5),h);
  // 貨底下的影子。
  c*=1.-.5*ware((f+vec2(-.05,.06))*1.06,int(vTrade-31.5),h).a;c=mix(c,k.rgb,k.a);diffuseColor.rgb=rim>0.?vec3(.60,.38,.20):c;shine=diffuseColor.rgb*.16;
 }else{
  vec2 p=q*vec2(1.9,1.55);vec3 iron=vec3(.66,.42,.16),c=iron;float d=1.;
  // 牆在 x 大的那一頭：橫桿、捲花、兩條吊鏈。
  d=min(d,wbox(p-vec2(.15,.66),vec2(.78,.035)));d=min(d,abs(length(p-vec2(.70,.44))-.19)-.028);d=min(d,length(p-vec2(-.66,.66))-.07);
  d=min(d,max(abs(abs(p.x)-.26)-.018,max(p.y-.66,.34-p.y)));
  // 牌面是一片胖花瓣。
  vec2 b=p-vec2(0.,-.14);float board=length(vec2(b.x,b.y*(b.y<0.?.86:1.)))-.50-.05*cos(atan(b.x,b.y)*5.);
  if(board<0.){d=board;vec2 f=b/.80;if(!gl_FrontFacing)f.x=-f.x;c=board>-.055?iron*1.15:vColor*vec3(.42,.36,.38);vec4 k=ware(f,int(vTrade+.5),.62);vec4 e=ware(f*.90,int(vTrade+.5),.62);if(e.a>.5)c=vec3(.98,.84,.52);if(k.a>.5)c=mix(k.rgb,vec3(1.,.88,.60),.25);shine=c*(.20+.5*max(k.a,e.a));}
  if(d>0.)discard;diffuseColor.rgb=c;
 }}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=shine*(.25+lampHour*.9);');
  };
  carved.customProgramCacheKey = () => 'city2-carved';
  // 水渠和噴泉的細浪。
  wave.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { lampHour: dusk, clock: breath.clock });
    s.vertexShader = 'varying vec3 vAt;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAt=position;');
    s.fragmentShader = `uniform float lampHour,clock;varying vec3 vAt;\n${waresGLSL}
float wn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(wh(i),wh(i+vec2(1,0)),f.x),mix(wh(i+vec2(0,1)),wh(i+1.),f.x),f.y);}
` + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
 {vec2 p=vAt.xz;float r=p.x*.95105652-p.y*.30901699,x=p.x*.30901699+p.y*.95105652,rip=wn(p*.55+clock*.25)+.5*wn(p*1.7-clock*.4);
 diffuseColor.rgb*=.62+.42*rip;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.34,.40),.35*smoothstep(8.,60.,abs(x)));
 }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n {vec2 p=vAt.xz;float e=.12,a=wn(p*1.3+clock*.3),b=wn((p+vec2(e,0.))*1.3+clock*.3),c=wn((p+vec2(0.,e))*1.3+clock*.3);normal=normalize(normal+(viewMatrix*vec4((a-b)*.55,0.,(a-c)*.55,0.)).xyz);}');
  };
  wave.customProgramCacheKey = () => 'city2-wave';
  const traded = (mesh, rows) => {
    mesh.geometry.setAttribute('trade', new T.InstancedBufferAttribute(new Float32Array(rows.map((o) => o[10] ?? -1)), 1));
    return mesh;
  };

  // ---- 送出 ----
  const meshes = [
    ...sectors.map((m, i) => m.mesh(root, plain, 'city2-sector' + i)),
    plaza.mesh(root, plain, 'city2-plaza'),
    outer.mesh(root, plain, 'city2-outer'),
    ground.flip().mesh(root, plain, 'city2-ground', false),
    brass.mesh(root, shiny, 'city2-brass', false),
    water.mesh(root, wave, 'city2-water', false),
  ];
  const cube = new T.BoxGeometry(),
    barrel = new T.CylinderGeometry(1, 0.88, 1, 7),
    blob = new T.IcosahedronGeometry(1, 1),
    glow = new T.MeshBasicMaterial();
  meshes.push(
    traded(stamp(root, new T.PlaneGeometry(1, 1).translate(0, 0, 0.5), pane, windows, 'city2-windows'), windows),
    traded(stamp(root, new T.PlaneGeometry(1, 1, 1, 2), carved, cards, 'city2-cards'), cards),
    stamp(root, trimGeo, dressed, trims, 'city2-trims'),
    stamp(root, hoodGeo, dressed, hoods, 'city2-hoods', true),
    stamp(root, posyGeo, petals, sakura, 'city2-sakura', true),
    stamp(root, cube, flat, [...leaves, ...crates, ...beams], 'city2-timber', true),
    stamp(root, cube, flat, [...awnings, ...cloths, ...marks], 'city2-cloth', true),
    stamp(root, barrel, flat, [...drums, ...trunks], 'city2-rounds', true),
    stamp(root, blob, flat, crowns, 'city2-crowns', true),
    stamp(root, new T.SphereGeometry(1, 7, 4), glow, lamps, 'city2-lamps'),
  );
  for (const m of meshes) m.updateMatrixWorld(true);
  return { root, meshes, mirrored: meshes.filter((m) => /sector|plaza/.test(m.name)) };
}

// 城裡有多少要畫。只算視野裡的，陰影另計。
export function census({ meshes }, camera) {
  const frustum = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  let calls = 0,
    triangles = 0,
    whole = 0;
  for (const m of meshes) {
    const n = (m.geometry.index ?? m.geometry.attributes.position).count / 3 * (m.isInstancedMesh ? m.count : 1);
    whole += n;
    if (!m.visible || !frustum.intersectsObject(m)) continue;
    calls++;
    triangles += n;
  }
  return { calls, triangles, whole, draws: meshes.length };
}
