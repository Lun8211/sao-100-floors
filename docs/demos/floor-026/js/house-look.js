// What the houses are made of: logs, boards, bricks, wooden shakes, stone, glass. Nothing is a picture. Each
// face says what it is and where on it you are, in metres, and the pattern is worked out as it is drawn, so it
// stays sharp close up and melts into one colour far away.
import * as THREE from 'three';

export const PLAIN = 0, LOGS = 1, ROUND = 2, END = 3, BOARDS = 4, BRICK = 5, SHAKES = 6, STONE = 7, GLASS = 8, TRIM = 9, BLOCKS = 10, RINGS = 11;
export const LOG = .27; // how thick a log is
/** uLamps: how many lamps are lit (day.js). uMinute: the minute of the day. uWindows: each window's times (windows.js). */
export const uniforms = { uLamps: { value: 0 }, uMinute: { value: 50 }, uWindows: { value: null }, uCarried: { value: new THREE.Vector4() } }; // uCarried: Wren's lantern as the camera sees it, and how bright it is


const patterns = /* glsl */ `
  varying vec2 vAt;varying vec2 vStuff;varying float vLit;uniform vec4 uCarried;vec2 relief;float gloss;vec3 shine;
  float bit(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
  float soft(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(bit(i),bit(i+vec2(1.,0.)),f.x),mix(bit(i+vec2(0.,1.)),bit(i+1.),f.x),f.y);}
  // Wood along x: long streaks, a few dark cracks.
  float grain(vec2 p,float near){float a=soft(vec2(p.x*1.4,p.y*34.)),b=soft(vec2(p.x*3.1+7.,p.y*90.)),c=smoothstep(.74,.86,soft(vec2(p.x*.9+3.,p.y*21.)));return mix(1.,(.74+.36*a+.20*b)*(1.-.45*c),near);}
  vec3 madeOf(vec3 base,vec2 p,float kind,float own){
    vec2 w=fwidth(p);float px=max(w.x,w.y);relief=vec2(0.);gloss=0.;shine=vec3(0.);
    if(kind<.5)return base;
    if(kind<1.5){ // a wall of logs seen from too far off to model each one
      float y=p.y/${LOG.toFixed(3)},row=floor(y),h=(fract(y)-.5)*2.,near=1.-smoothstep(.10,.55,w.y/${LOG.toFixed(3)});
      relief.y=h*1.15*near;return base*(.80+.40*bit(vec2(row,own)))*grain(p+row*3.7,near*.9)*mix(.80,1.06-.62*smoothstep(.55,1.,abs(h)),near);
    }
    if(kind<2.5){float near=1.-smoothstep(.02,.09,px);return base*(.80+.40*bit(vec2(own,3.)))*grain(vec2(p.x+own*9.,p.y),near)*(1.-.10*near*smoothstep(.62,.8,soft(p*vec2(2.3,9.)+own)));}
    if(kind<3.5){ // the cut end of a log
      float r=length(p),near=1.-smoothstep(.012,.05,px),a=atan(p.y,p.x);
      return base*(.86+.24*bit(vec2(own,5.)))*mix(1.,.86+.16*sin(r*170.+3.*soft(p*22.+own)),near)*(1.-.35*smoothstep(.105,.135,r))*(1.-.5*near*step(abs(sin(a+own*6.)),.05)*step(.015,r));
    }
    if(kind<4.5){ // boards standing side by side
      float x=p.x/.19,n=floor(x),f=fract(x)-.5,near=1.-smoothstep(.12,.5,w.x/.19),edge=smoothstep(.40,.49,abs(f));
      relief.x=sign(f)*edge*.55*near;return base*(.80+.40*bit(vec2(n,own+2.)))*grain(vec2(p.y+n*5.3,p.x),near)*(1.-.62*edge*near)*mix(.90,1.,near);
    }
    if(kind<5.5){ // bricks, each row half a brick along
      vec2 s=vec2(.235,.078),q=p/s;float row=floor(q.y);q.x+=mod(row,2.)*.5;vec2 id=floor(q),f=(.5-abs(fract(q)-.5))*s;float up=1.-smoothstep(.16,.62,w.y/s.y),on=1.-smoothstep(.10,.45,w.x/s.x),near=min(up,on),gap=max((1.-smoothstep(.004,.011+w.y*.5,f.y))*up,(1.-smoothstep(.004,.011+w.x*.5,f.x))*near),own2=bit(id+own);
      vec3 brick=base*mix(vec3(1.),mix(vec3(.60,.60,.66),vec3(1.34,1.22,1.08),own2)*(.86+.28*soft(p*60.)),near*.9)*(.90+.20*soft(p*.9+own));
      vec2 side=(fract(q)-.5)*2.;relief=side*step(vec2(.018),vec2(.03)-f)*.5*near;
      return mix(mix(mix(base,vec3(.43,.39,.33),.16),brick,max(near,.0)),vec3(.43,.39,.33)*(.85+.3*soft(p*30.)),gap*.80);
    }
    if(kind<6.5){ // wooden shakes in rows, lapped like scales; moss low down
      float row=floor(p.y/.31),f=fract(p.y/.31),x=p.x/.215+bit(vec2(row,own))*7.,n=floor(x),g=abs(fract(x)-.5),near=1.-smoothstep(.10,.55,max(w.y/.31,w.x/.3)),one=bit(vec2(n,row+own));
      float low=smoothstep(.0,.05+.10*one,f),under=smoothstep(.78,1.,f),gap=smoothstep(.44,.49,g);relief=vec2(sign(fract(x)-.5)*gap*.4,-.30*(1.-low)-.10)*near;
      vec3 wood=base*mix(1.,(.66+.62*one),mix(.25,1.,near))*mix(1.,.82+.32*soft(vec2(p.x*46.,p.y*2.+one*9.)),near)*(1.-(.50*under+.55*gap)*near);
      float moss=smoothstep(.56,.80,soft(p*.75+own*3.)*.6+soft(p*3.1)*.4)*.42;return mix(wood,vec3(.105,.130,.045)*(.7+.6*one),moss);
    }
    if(kind<7.5){ // rough stones laid without mortar
      vec2 q=p/vec2(.40,.215),g=floor(q),to=vec2(0.);float a=9.,b=9.,tone=.5,near=1.-smoothstep(.10,.50,px/.215);
      if(near>0.)for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 o=g+vec2(float(i),float(j)),s=o+.5+.66*(vec2(bit(o+7.+own),bit(o+31.))-.5)-q;float d=dot(s,s);if(d<a){b=a;a=d;to=s;tone=bit(o+53.);}else b=min(b,d);}
      float gap=(1.-smoothstep(.04,.20,sqrt(b)-sqrt(a)))*near;relief=-to*.75*near*(1.-gap);
      vec3 stone=base*mix(1.,.66+.60*tone,near)*(.84+.32*mix(.5,soft(p*24.),near));return mix(stone,base*vec3(.24,.23,.20),gap*.9)*(1.-.10*soft(p*1.3));
    }
    if(kind<8.5){ // a window. After dark a lamp stands somewhere inside, behind a thin curtain drawn a little to the sides
      gloss=1.-vLit;float lamp=length((p-vec2(.22*(bit(vec2(own,2.))-.5),.30))*vec2(1.,.85)),cloth=smoothstep(.20,.46,abs(p.x)),fold=.86+.14*sin(p.x*62.+own);
      shine=vLit*vec3(1.,.47,.13)*(.17+.62*exp(-lamp*lamp*7.))*mix(1.,.55*fold,cloth);return base*(.75+.5*soft(p*3.+own*9.))*(1.-.6*vLit);
    }
    if(kind>10.5){ // rings of cut stone round a middle, like the square's
      float r=length(p)/.62,ring=floor(r),n=floor(6.2832*(ring+.5)*.62/.9),u=(atan(p.y,p.x)/6.2832+.5)*n+bit(vec2(ring,3.))*.9,near=1.-smoothstep(.02,.16,px);vec2 f=(.5-abs(vec2(fract(u),fract(r))-.5))*vec2(.9,.62);
      float gap=1.-smoothstep(.006,.018+px,min(f.x,f.y));return base*mix(1.,.86+.28*bit(vec2(mod(floor(u),n),ring)),near)*(.90+.20*mix(.5,soft(p*19.),near))*(.93+.14*soft(p*1.1))*(1.-.62*gap*near);
    }
    if(kind>9.5){ // big cut blocks with fine joints
      vec2 s=vec2(.94,.47),q=p/s;float row=floor(q.y);q.x+=bit(vec2(row,own))*.9+mod(row,2.)*.5;vec2 id=floor(q),f=(.5-abs(fract(q)-.5))*s;float near=1.-smoothstep(.02,.16,px),gap=1.-smoothstep(.005,.016+px,min(f.x,f.y));
      relief=(fract(q)-.5)*2.*step(vec2(0.),vec2(.035)-f)*.45*near;
      return base*mix(1.,.85+.30*bit(id+own),near)*(.88+.24*mix(.5,soft(p*17.),near))*(.90+.20*soft(p*vec2(.9,.5)+own))*(1.-.60*gap*near);
    }
    float near=1.-smoothstep(.02,.09,px);return base*grain(p+own*5.,near);
  }`;

/** One material for every house and wall in the town. */
export function houseMaterial() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, shadowSide: THREE.BackSide });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'attribute vec2 spot;attribute vec2 stuff;attribute vec3 swing;varying vec2 vAt;varying vec2 vStuff;varying float vLit;uniform float uLamps,uMinute;uniform highp sampler2D uWindows;\n' + shader.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      vLit=0.;float swung=0.;
      #ifdef USE_BATCHING
        float which=swing.z!=0.?abs(swing.z)-1.:stuff.x>7.5&&stuff.x<8.5?stuff.y:-1.;
        if(which>=0.){ // this window's lamp, and the minutes when its shutters are closed and opened
          vec4 own=texelFetch(uWindows,ivec2(int(which+.5),int(getIndirectIndex(gl_DrawID)+.5)),0);vLit=smoothstep(own.r-.03,own.r+.03,uLamps);
          float shut=own.g>900.?0.:uMinute>60.?smoothstep(own.g-.030,own.g,uMinute):1.-smoothstep(own.b,own.b+.045,uMinute);
          swung=sign(swing.z)*3.14159*shut*shut;
        }
        if(swing.z!=0.)objectNormal=vec3(objectNormal.x*cos(swung)+objectNormal.z*sin(swung),objectNormal.y,objectNormal.z*cos(swung)-objectNormal.x*sin(swung));
      #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vAt=spot;vStuff=stuff;
      if(swing.z!=0.){vec2 arm=transformed.xz-swing.xy;transformed.xz=swing.xy+vec2(arm.x*cos(swung)+arm.y*sin(swung),arm.y*cos(swung)-arm.x*sin(swung));}
      #ifdef USE_BATCHING
        vStuff.y+=floor(fract(batchingMatrix[3].x*.137+batchingMatrix[3].z*.071)*64.); // so no two houses have the same grain
      #endif`);
    shader.fragmentShader = patterns + '\n' + shader.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=madeOf(diffuseColor.rgb,vAt,vStuff.x,vStuff.y);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=shine;if(uCarried.w>0.){float far=distance(-vViewPosition,uCarried.xyz);totalEmissiveRadiance+=uCarried.w*diffuseColor.rgb*vec3(1.6,.80,.28)*exp(-far*1.15);}')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.16,gloss);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if(dot(relief,relief)>1e-6){vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz),across=cross(up,normal);float l=length(across);if(l>.05){across/=l;normal=normalize(normal+across*relief.x+cross(normal,across)*relief.y);}}`);
  };
  material.customProgramCacheKey = () => 'f026-house';
  return material;
}
