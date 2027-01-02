// 天坑的五張岩石貼圖：黑岩、白晶、冰、金礦、熔殼。進坑前由顯示卡各畫一次，之後只是讀圖。
// 細節都先畫進圖裡，每個像素不必再算雜訊。四邊接得起來，紅綠是凹凸的斜率，藍和透明度各圖不同。
import { T } from './kit.js';

const SIZE = 1024;
export const TOOLS = `
precision highp float;precision highp int;
uvec2 mixer(uvec2 v){v=v*1664525u+1013904223u;v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>16u;v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>16u;return v;}
// n 是一張圖切成幾格，超過就繞回來。
vec2 h2(vec2 c,vec2 n,float s){c=mod(c,n);return vec2(mixer(uvec2(c+vec2(s*57.,s*131.))))/4294967295.;}
float vn(vec2 p,vec2 n,float s){p*=n;vec2 i=floor(p),f=p-i;f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h2(i,n,s).x,h2(i+vec2(1,0),n,s).x,f.x),mix(h2(i+vec2(0,1),n,s).x,h2(i+vec2(1,1),n,s).x,f.x),f.y);}
float fbm(vec2 p,vec2 n,float s){float a=.5,o=0.;for(int i=0;i<5;i++){o+=a*vn(p,n,s+float(i));n*=2.;a*=.5;}return o/.96875;}
// x 是離最近一點多遠，y 是離格子邊界多遠，zw 是這一格的亂數。
vec4 cells(vec2 p,vec2 n,float s){p*=n;vec2 i=floor(p),f=p-i;vec2 g=vec2(0),r=vec2(0),id=vec2(0);float d=8.;
for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(x,y),k=h2(i+o,n,s),v=o+.1+.8*k-f;float q=dot(v,v);if(q<d){d=q;r=v;id=k;}}
float e=8.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(x,y),v=o+.1+.8*h2(i+o,n,s)-f,q=v-r;if(dot(q,q)>1e-4)e=min(e,dot(.5*(r+v),normalize(q)));}
return vec4(sqrt(d),e,id);}
// 只要離最近一點多遠的時候用，省一半。
vec3 dots(vec2 p,vec2 n,float s){p*=n;vec2 i=floor(p),f=p-i,id=vec2(0);float d=8.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(x,y),k=h2(i+o,n,s),v=o+.1+.8*k-f;float q=dot(v,v);if(q<d){d=q;id=k;}}return vec3(sqrt(d),fract(id*vec2(7.31,5.17)));}
vec2 bend(vec2 p,vec2 n,float s,float k){return p+k*(vec2(fbm(p,n,s),fbm(p,n,s+9.))-.5);}
`;
// out 是 vec3(高低, 藍, 透明度)。
export const RECIPES = {
  // 玄武岩：細砂底、氣孔、收縮裂紋，和星星點點的淺色礦物。透明度是裂紋和孔。
  basalt: `vec2 q=bend(p,vec2(5),3.,.06);float big=fbm(p,vec2(4),1.),fine=fbm(p,vec2(48),2.);
vec4 c=cells(q,vec2(5),7.),t=cells(bend(p,vec2(11),4.,.035),vec2(13),8.);
float keep=smoothstep(.42,.58,vn(p,vec2(7),11.)),keep2=smoothstep(.55,.68,vn(p,vec2(9),12.));
float crack=max(smoothstep(.034,.006,c.y)*keep,.8*smoothstep(.040,.010,t.y)*keep2);
vec3 b=dots(p,vec2(46,38),13.),b2=dots(p,vec2(90),17.);
float pore=smoothstep(.30,.16,b.x/(.35+b.y))*step(.62,b.z)*smoothstep(.40,.62,vn(p,vec2(6),15.));
float fleck=smoothstep(.34,.18,b2.x)*step(.93,b2.y);
float chipv=smoothstep(.0,.35,t.x);
o=vec3(.55*big+.34*fine+.10*chipv-.30*crack-.34*pore,clamp(.20+.42*big+.26*fine+.10*(c.z-.5)+.34*fleck,0.,1.),max(crack,.85*pore));`,
  // 石英：乳白的雲絮、癒合過的裂面，和糖粒一樣的細面。透明度是裂面。
  quartz: `vec2 q=bend(p,vec2(3),2.,.22);float cloud=fbm(q,vec2(3),1.),fine=fbm(p,vec2(64),5.);
float sheet=0.;for(int i=0;i<3;i++){float k=float(i);vec2 d=i==0?vec2(3,5):i==1?vec2(-4,3):vec2(5,1);
float w=dot(p,d)+.55*fbm(p,vec2(3),20.+k),l=abs(fract(w)-.5);
sheet=max(sheet,smoothstep(.035,.0,l)*smoothstep(.50,.66,vn(p,vec2(6),30.+k))+.35*smoothstep(.16,.0,l)*smoothstep(.52,.75,vn(p,vec2(4),30.+k)));}
vec3 s=dots(p,vec2(70),6.);vec4 f=cells(bend(p,vec2(6),8.,.05),vec2(7),9.);
float hair=smoothstep(.022,.004,f.y)*smoothstep(.50,.62,vn(p,vec2(5),14.));
o=vec3(.30*cloud+.16*fine+.12*s.y*smoothstep(.5,.1,s.x)+.10*sheet-.20*hair,clamp(.08+.72*cloud+.20*fine,0.,1.),clamp(max(sheet,hair),0.,1.));`,
  // 冰：表面是融出來的淺窩。透明度是冰裡的裂面，藍是冰裡的東西，亮的是一串串氣泡，暗的是凍在裡面的石頭。
  ice: `vec3 w=dots(bend(p,vec2(6),2.,.05),vec2(9,6),3.);vec4 c=cells(bend(p,vec2(4),5.,.16),vec2(4,3),6.),d=cells(bend(p,vec2(8),7.,.07),vec2(11,8),8.);
float a=smoothstep(.038,.003,c.y)*smoothstep(.36,.58,vn(p,vec2(5),9.))+.30*smoothstep(.30,.0,c.y)*smoothstep(.45,.7,vn(p,vec2(4),10.));
a=max(a,.6*smoothstep(.05,.005,d.y)*smoothstep(.52,.68,vn(p,vec2(7),11.)));
vec3 b=dots(bend(p,vec2(7),19.,.05),vec2(96,54),12.);float lane=smoothstep(.50,.86,vn(bend(p,vec2(4),20.,.07),vec2(26,3),13.)*.8+.2*vn(p,vec2(40,9),21.));
float bead=smoothstep(.42,.10,b.x/(.18+.9*b.y*b.y))*step(b.z,.15+.75*lane)*lane;
vec4 r=cells(bend(p,vec2(13),14.,.05),vec2(13),15.);float stone=smoothstep(.02,.12,r.y-.10-.25*r.z)*step(.955,r.w)*(.75+.25*vn(p,vec2(40),22.));
float haze=fbm(bend(p,vec2(3),16.,.2),vec2(3),17.);
o=vec3(.55*smoothstep(.0,.75,w.x)+.20*fbm(p,vec2(20),18.)-.10*a,clamp(mix(.22+.55*haze+.45*bead,.02,stone),0.,1.),clamp(a,0.,1.));`,
  // 金礦：片狀的黑色圍岩，金子順著裂縫走，時粗時細，會斷。透明度是金脈。
  ore: `vec2 q=bend(p,vec2(4),2.,.12);float host=fbm(p,vec2(6),1.),fine=fbm(p,vec2(50),3.),leaf=abs(fract(dot(q,vec2(2,9))+.3*host)-.5)*2.;
float a=fbm(q,vec2(5),5.)-.5,b=fbm(bend(p,vec2(6),7.,.06),vec2(7),6.)-.5,swell=vn(p,vec2(9),8.),near=smoothstep(.10,.0,abs(a));
float main=smoothstep(1.,.35,abs(a)/(.002+.022*swell*swell))*smoothstep(.22,.38,swell);
float twig=smoothstep(1.,.3,abs(b)/(.003+.012*vn(p,vec2(15),9.)))*near*smoothstep(.40,.55,vn(p,vec2(8),10.));
vec3 g=dots(p,vec2(60),11.);float dust=smoothstep(.34,.16,g.x)*step(.86,g.y)*near;
float v=clamp(max(max(main,twig),dust),0.,1.);
o=vec3(.42*host+.24*fine+.16*leaf+.16*v,clamp(.16+.44*host+.22*fine+.16*leaf,0.,1.),v);`,
  // 熔殼：一塊塊結了皮的板，板和板之間透出亮的縫。透明度是縫有多亮，藍是殼有多厚。
  lava: `vec4 c=cells(bend(p,vec2(6),2.,.08),vec2(6),3.),d=cells(bend(p,vec2(10),4.,.05),vec2(15),5.);
float fine=fbm(p,vec2(28),6.),rope=.5+.5*sin(6.28318*(dot(p,vec2(9,5))+c.z*3.+2.6*fbm(p,vec2(6),7.)));
float glow=exp(-c.y*(9.+16.*c.z))*(.55+.45*vn(p,vec2(9),8.));glow=max(glow,.45*exp(-d.y*34.)*smoothstep(.45,.7,vn(p,vec2(5),9.)));
o=vec3(.7*smoothstep(.0,.16,c.y)+.09*rope*smoothstep(.08,.3,c.y)+.22*fine-.10*smoothstep(.05,.0,d.y),clamp(.2+.5*c.z*smoothstep(0.,.2,c.y)+.3*fine,0.,1.),clamp(glow,0.,1.));`,
};
const STEEP = { basalt: 11, quartz: 6, ice: 7, ore: 10, lava: 9 };

const VERT = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const quad = new T.PlaneGeometry(2, 2),
  eye = new T.Camera();
// 每張圖的貼圖。還沒畫好以前是一片中性的灰。
const blank = new T.DataTexture(new Uint8Array([128, 128, 128, 0]), 1, 1, T.RGBAFormat);
blank.needsUpdate = true;
export const strata = Object.fromEntries(Object.keys(RECIPES).map((k) => [k, { value: blank }]));

// 借用畫面的繪圖器畫一輪，畫完把狀態還回去。
export function aside(renderer, target, scene, clear = true) {
  const old = renderer.getRenderTarget(),
    auto = renderer.autoClear;
  renderer.autoClear = clear;
  renderer.setRenderTarget(target);
  renderer.render(scene, eye);
  renderer.setRenderTarget(old);
  renderer.autoClear = auto;
}

let sheets = null;
export function bakeStrata(renderer) {
  if (sheets) return;
  sheets = {};
  return press(renderer, RECIPES, STEEP, strata, sheets);
}
// 照配方各畫一張，畫好就換上。
export function press(renderer, recipes, steep, out, sheets = {}) {
  const n = renderer.capabilities.maxTextureSize < 4096 || matchMedia('(pointer: coarse)').matches ? SIZE / 2 : SIZE,
    raw = new T.WebGLRenderTarget(n, n, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter }),
    scene = new T.Scene(),
    sheet = new T.Mesh(quad),
    plain = (fragmentShader, uniforms = {}) => new T.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false }),
    draw = Object.fromEntries(Object.entries(recipes).map(([k, body]) => [k, plain(`${TOOLS}varying vec2 u;void main(){vec2 p=u;vec3 o;${body}gl_FragColor=vec4(o,1.);}`)])),
    slope = plain('uniform sampler2D raw;uniform float k;void main(){ivec2 s=textureSize(raw,0),c=ivec2(gl_FragCoord.xy);vec3 o=texelFetch(raw,c,0).xyz;float x=texelFetch(raw,ivec2((c.x+1)%s.x,c.y),0).x-texelFetch(raw,ivec2((c.x+s.x-1)%s.x,c.y),0).x,y=texelFetch(raw,ivec2(c.x,(c.y+1)%s.y),0).x-texelFetch(raw,ivec2(c.x,(c.y+s.y-1)%s.y),0).x;gl_FragColor=vec4(vec2(x,y)*k+.5,o.yz);}', { raw: { value: raw.texture }, k: { value: 1 } });
  sheet.frustumCulled = false;
  scene.add(sheet);
  Object.assign(sheets, Object.fromEntries(
    Object.keys(recipes).map((k) => {
      const t = new T.WebGLRenderTarget(n, n, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, anisotropy: 4 });
      t.texture.name = 'f043-strata-' + k;
      return [k, t];
    }),
  ));
  // 一次畫一張，中間讓一讓，載入時不會卡住一整幀。
  const paint = async () => {
    for (const k in recipes) {
      await new Promise((go) => setTimeout(go, 30));
      sheet.material = draw[k];
      aside(renderer, raw, scene);
      slope.uniforms.k.value = (steep[k] * n) / 1024 / 2;
      sheet.material = slope;
      aside(renderer, sheets[k], scene);
      out[k].value = sheets[k].texture;
    }
  };
  // 先在背景編譯好再畫，畫面不會頓一下。
  const all = new T.Group();
  for (const m of [...Object.values(draw), slope]) all.add(new T.Mesh(quad, m));
  const ready = renderer.compileAsync(all, eye).then(paint);
  renderer.domElement.addEventListener('webglcontextrestored', paint);
  return ready;
}
