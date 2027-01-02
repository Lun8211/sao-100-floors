// How Halden's coat, face, hair, boots and crook look. It starts from the material of Floor 1's wardrobe
// and paints more on top of it. Patches and wrinkles are drawn where they sit on the coat and the skin
// when he stands with his arms out, so they stay in place however he moves. No pictures are needed.
import * as THREE from 'three';

// Patches, in the order they were sewn on: the later ones lie over the earlier ones.
// at: the middle; way: across and up; size: half width and half height, in metres; hex: the cloth it was cut from.
const L = [-1, 0, 0], R = [1, 0, 0], UP = [0, 1, 0], BACK = [0, 0, -1], AHEAD = [0, 0, 1];
const PATCHES = [
  { at: [-.405, 1.398, -.075], way: [L, UP], size: [.066, .048], hex: '#6b4a35' }, // elbows
  { at: [-.372, 1.408, -.075], way: [L, UP], size: [.030, .030], hex: '#8d8264' },
  { at: [.400, 1.395, -.075], way: [L, UP], size: [.062, .050], hex: '#565c49' },
  { at: [.086, 1.262, .125], way: [[.93, 0, -.36], UP], size: [.046, .054], hex: '#5d6468' }, // chest
  { at: [.118, 1.222, .115], way: [[.93, 0, -.36], UP], size: [.030, .034], hex: '#96764c' },
  { at: [-.108, .845, .170], way: [R, UP], size: [.066, .072], hex: '#7e4e36' }, // hip
  { at: [-.066, .792, .180], way: [R, UP], size: [.044, .046], hex: '#565b44' },
  { at: [-.140, .775, .160], way: [R, UP], size: [.030, .036], hex: '#a48c62' },
  { at: [.132, .690, .150], way: [R, UP], size: [.054, .060], hex: '#5a4636' },
  { at: [.030, 1.305, -.130], way: [L, UP], size: [.082, .070], hex: '#5f543f' }, // back
  { at: [.078, 1.262, -.130], way: [L, UP], size: [.048, .052], hex: '#7c4f38' },
  { at: [.096, 1.306, -.130], way: [L, UP], size: [.026, .024], hex: '#a08a63' },
  { at: [-.096, 1.160, -.120], way: [L, UP], size: [.044, .050], hex: '#5b6367' },
  { at: [.070, .800, -.180], way: [L, UP], size: [.070, .078], hex: '#8a7248' },
  { at: [.024, .742, -.185], way: [L, UP], size: [.050, .052], hex: '#54493b' },
  { at: [-.110, .690, -.170], way: [L, UP], size: [.056, .058], hex: '#5c5f49' },
  { at: [.215, .800, .010], way: [BACK, UP], size: [.056, .070], hex: '#6b4a35' }, // sides
  { at: [-.215, .720, .000], way: [AHEAD, UP], size: [.052, .062], hex: '#8c7a55' },
  { at: [.235, 1.455, .010], way: [R, BACK], size: [.052, .044], hex: '#5a4f3e' }, // on the shoulder, where the crook rests
  { at: [.560, 1.395, .080], way: [R, UP], size: [.036, .040], hex: '#7e4e36' },
];
const n = v => Number(v).toFixed(4), vec = a => `vec3(${a.map(n).join(',')})`, dye = hex => { const c = new THREE.Color(hex); return vec([c.r, c.g, c.b]); };

const TOOLS = /* glsl */ `
  float haHash(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
  float haNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(mix(haHash(i),haHash(i+vec3(1,0,0)),f.x),mix(haHash(i+vec3(0,1,0)),haHash(i+vec3(1,1,0)),f.x),f.y),
      mix(mix(haHash(i+vec3(0,0,1)),haHash(i+vec3(1,0,1)),f.x),mix(haHash(i+vec3(0,1,1)),haHash(i+1.),f.x),f.y),f.z);}
  vec3 haCloth;float haHigh,haNear;
  // One patch: cloth cut by hand, sewn on with whip stitches that cross its edge.
  void haPatch(vec3 at,vec3 u,vec3 v,vec2 size,vec3 cloth,float k){
    vec3 d=restAt-at,out3=cross(u,v);if(abs(dot(d,out3))>.085||dot(restNormal,out3)<.12)return;
    vec2 p=vec2(dot(d,u),dot(d,v));float turn=.22*sin(k*2.7);p=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*p;
    p+=.0035*vec2(sin(p.y*63.+k*9.),sin(p.x*58.+k*5.));vec2 q=abs(p)-size+.010;
    float edge=length(max(q,0.))+min(max(q.x,q.y),0.)-.010,wide=max(fwidth(edge),.0003),on=1.-smoothstep(-wide,wide,edge);
    haCloth*=1.-.42*(1.-smoothstep(0.,.007,edge))*(1.-on); // the shadow beside it
    if(on>0.){
      vec2 w=p*mix(620.,860.,fract(k*.37));float weave=mix(.5,.5+.25*(sin(w.x)*step(.5,fract((floor(w.y/3.14159))*.5))+sin(w.y)*step(.5,fract((floor(w.x/3.14159)+1.)*.5))),haNear);
      vec3 made=cloth*(.74+.30*haNoise(restAt*26.+k)+.30*weave)*(1.+.12*haNoise(restAt*150.+k)*haNear);
      made*=1.+.16*smoothstep(-.010,-.002,edge); // the turned edge is worn pale
      haCloth=mix(haCloth,made,on);haHigh+=on*(.0011*smoothstep(0.,-.004,edge)+.0003*weave);
    }
    float along=(q.x>q.y?p.y:p.x)/.0115+k*.3,skew=along+edge*38.,row=abs(fract(skew)-.5)*.0115;
    float stitch=(1.-smoothstep(.0008,.0017,row))*smoothstep(-.0085,-.0070,edge)*(1.-smoothstep(.0030,.0045,edge))*step(.12,haHash(vec3(floor(skew),k,3.)))*(1.-smoothstep(.0007,.0022,wide));
    haCloth=mix(haCloth,mix(vec3(.50,.42,.30),vec3(.10,.085,.07),step(.5,fract(k*.618))),stitch*.85);haHigh+=.0007*stitch;
  }
  // A line in the skin from a to b, bowed by "bow". Deep in the middle, fading at both ends.
  float haLine(vec2 p,vec2 a,vec2 b,float bow,float wide){
    vec2 d=b-a;float t=clamp(dot(p-a,d)/dot(d,d),0.,1.);vec2 m=a+d*t+vec2(-d.y,d.x)*bow*4.*t*(1.-t);
    return (1.-smoothstep(0.,wide,length(p-m)))*smoothstep(0.,.18,t)*(1.-smoothstep(.72,1.,t));}`;

const COLOUR = /* glsl */ `
  haCloth=diffuseColor.rgb;haHigh=0.;haNear=1.-smoothstep(.0006,.0022,length(fwidth(restAt)));
  if(vFabric>3.1&&vFabric<3.4){ // the wool coat
    float lump=haNoise(restAt*7.),nap=haNoise(restAt*46.),fluff=haNoise(restAt*vec3(230.,170.,230.));
    haCloth*=.76+.26*lump+.16*nap+.22*(fluff-.5)*haNear;haHigh=.0009*fluff*haNear;
    haCloth=mix(haCloth,haCloth*vec3(1.20,1.13,1.02),smoothstep(.50,.80,lump)*.7); // bleached by the sun
    float skirt=step(restAt.y,1.04)*step(abs(restAt.x),.3);
    haCloth*=mix(1.,.55+.45*smoothstep(.585,.70,restAt.y+.035*(nap-.5)),skirt); // the hem trails in wet grass
    ${PATCHES.map(({ at, way, size, hex }, i) => `haPatch(${vec(at)},${vec(way[0])},${vec(way[1])},vec2(${n(size[0])},${n(size[1])}),${dye(hex)},${n(i + 1)});`).join('\n    ')}
    if(restNormal.z>.1&&restAt.z>.03&&restAt.y<1.44&&abs(restAt.x)<.1){ // the front: left side over right, a row of stitches along its edge
      float x=restAt.x+.014+.0025*sin(restAt.y*17.),w=max(fwidth(x),.0004);
      haCloth*=1.-.72*(1.-smoothstep(.0006,.0022+w,abs(x)));haCloth*=1.-.30*smoothstep(-.014,0.,x)*step(x,0.);haHigh+=.0016*smoothstep(-.001,.001,x);
      float row=(1.-smoothstep(.0006,.0014,abs(x-.011)))*step(.42,fract(restAt.y*105.))*(1.-smoothstep(.0007,.0020,w));haCloth=mix(haCloth,vec3(.12,.10,.08),row*.7);
    }
  }else if(vFabric>3.6&&restAt.y<.46){ // boots: mud that never quite comes off
    float m=haNoise(restAt*vec3(30.,22.,30.))*.6+haNoise(restAt*95.)*.4,mud=smoothstep(.30,.04,restAt.y)*.75+.20;
    haCloth*=.80+.40*haNoise(restAt*70.);haCloth=mix(haCloth,vec3(.098,.070,.044)*(.7+.6*m),smoothstep(1.-mud,1.12-mud*.8,m+.14));
  }else if(vFabric<-4.5){ // stacked leather under the boots
    float line=smoothstep(.20,.04,abs(fract(restAt.y/.0092)-.5));haCloth*=(.70+.42*haNoise(restAt*vec3(80.,420.,80.)))*(1.-.42*line);haHigh=-.0006*line;
    haCloth=mix(haCloth,vec3(.125,.094,.062),.40*smoothstep(.45,.7,haNoise(restAt*38.)));
  }else if(vFabric<-3.5){ // hair and beard: strands, darker underneath
    float across=vMapUv.x*1500.,down=vMapUv.y*26.,strand=haNoise(vec3(across*.42,down,2.))*.6+haNoise(vec3(across,down*1.6,7.))*.4;
    haCloth*=mix(1.,.46+1.10*strand,.35+.65*haNear);haCloth*=mix(vec3(1.),vec3(.74,.70,.66),smoothstep(.58,.32,haNoise(vec3(across*.10,down*.5,9.))));haHigh=.0012*strand*haNear;
  }else if(vFabric<-2.5){ // skin like old leather
    vec2 f=vec2(abs(restAt.x),restAt.y);
    float blot=haNoise(restAt*34.),pore=haNoise(restAt*250.),dry=haNoise(restAt*vec3(90.,210.,90.));haCloth*=.86+.20*blot+.14*(pore-.5)*haNear;haCloth*=1.-.16*smoothstep(.60,.78,dry)*haNear;haHigh=.0005*pore*haNear;
    if(restAt.y>1.46&&restAt.z>.0){
      vec2 a=(f-vec2(.060,1.574))/vec2(.026,.017),b=(f-vec2(0.,1.571))/vec2(.013,.013);
      float burnt=.60*exp(-dot(a,a))+.75*exp(-dot(b,b))*smoothstep(.095,.115,restAt.z)+.22*smoothstep(1.675,1.72,restAt.y);
      haCloth=mix(haCloth,haCloth*vec3(1.10,.72,.62),burnt); // wind and sun
      float s=0.;
      s+=.7*haLine(f,vec2(.066,1.576),vec2(.072,1.540),-.12,.0015)+.6*haLine(f,vec2(.077,1.572),vec2(.080,1.545),-.10,.0013)+.5*haLine(f,vec2(.055,1.572),vec2(.062,1.545),-.10,.0012); // folds down the cheeks
      s+=.5*haLine(f,vec2(-.004,1.700),vec2(.052,1.697),.05,.0014)+.4*haLine(f,vec2(.084,1.640),vec2(.090,1.668),.10,.0012); // brow and temple
      haCloth*=1.-.50*min(s,1.);haHigh-=.0011*min(s,1.);
    }else{float k=haNoise(restAt*vec3(150.,150.,60.));haCloth*=.84+.26*k;haHigh=.0004*k*haNear;} // hands and neck
  }else if(vFabric<-1.5)haCloth*=.7+.5*haNoise(restAt*90.); // iron
  else if(vFabric<-.5){ // hazel: bark flecks, and the bare polished place
    float grain=haNoise(vec3(restAt.x*300.,restAt.y*14.,restAt.z*300.)),worn=smoothstep(.16,.34,haCloth.r);
    haCloth*=mix(.62+.62*grain,.86+.26*grain,worn);haCloth*=1.-.34*(1.-worn)*step(.86,haNoise(vec3(restAt.x*70.,restAt.y*46.,restAt.z*70.)));haHigh=.0007*grain*(1.-worn);
  }
  diffuseColor.rgb=haCloth;
`;
const ROUGH = 'roughnessFactor=vFabric>3.6?.80:vFabric>3.1?.96:vFabric<-4.5?.92:vFabric<-3.5?.66:vFabric<-2.5?.60:vFabric<-1.5?.50:vFabric<-.5?mix(.80,.34,smoothstep(.16,.34,diffuseColor.r)):roughnessFactor;\n';
const BUMP = /* glsl */ `
  if(haNear>0.){vec3 x=dFdx(-vViewPosition),y=dFdy(-vViewPosition),r1=cross(y,normal),r2=cross(normal,x);float det=dot(x,r1)*faceDirection;
    normal=normalize(abs(det)*normal-sign(det)*(dFdx(haHigh)*r1+dFdy(haHigh)*r2)*haNear);}
`;

/** base: the wardrobe's own material. */
export function haldenMaterial(base) {
  const material = base.clone(); material.name = 'Halden'; material.customProgramCacheKey = () => 'f026-halden';
  material.onBeforeCompile = shader => {
    base.onBeforeCompile(shader);
    const add = (mark, before, after = '') => { if (!shader.fragmentShader.includes(mark)) return console.warn('Halden: the people material has changed near ' + mark); shader.fragmentShader = shader.fragmentShader.replace(mark, before + mark + after); };
    add('#include <common>', '', '\n' + TOOLS); add('#include <roughnessmap_fragment>', COLOUR); add('#include <metalnessmap_fragment>', ROUGH); add('#include <normal_fragment_maps>', '', BUMP);
  };
  return material;
}
