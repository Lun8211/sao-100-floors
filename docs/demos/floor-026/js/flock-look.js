// How wool, hair, horn, eyes and brass look. One material draws every animal in the flock: each
// one's bones and coat colours are a row in a small picture that the graphics card reads.
import * as THREE from 'three';
import { BONES } from './flock-shape.js';

export const COATS = BONES.length * 3, WIDE = COATS + 3; // three numbers rows for each bone, then the colours

const readBones = `
  attribute vec4 skinIndex,skinWeight;attribute float stuff;
  uniform highp sampler2D uHerd;
  mat4 boneOf(float which,int row){
    int i=int(which+.5)*3;vec4 a=texelFetch(uHerd,ivec2(i,row),0),b=texelFetch(uHerd,ivec2(i+1,row),0),c=texelFetch(uHerd,ivec2(i+2,row),0);
    return mat4(a.x,b.x,c.x,0.,a.y,b.y,c.y,0.,a.z,b.z,c.z,0.,a.w,b.w,c.w,1.);}`;
const bend = `
  int herdRow=int(getIndirectIndex(gl_DrawID)+.5);
  mat4 bent=boneOf(skinIndex.x,herdRow)*skinWeight.x;
  if(skinWeight.y>0.)bent+=boneOf(skinIndex.y,herdRow)*skinWeight.y;
  if(skinWeight.z>0.)bent+=boneOf(skinIndex.z,herdRow)*skinWeight.z;
  if(skinWeight.w>0.)bent+=boneOf(skinIndex.w,herdRow)*skinWeight.w;`;
const move = '#include <begin_vertex>\ntransformed=(bent*vec4(transformed,1.)).xyz;';

export function animalMaterial(herd) {
  const uniforms = { uHerd: { value: herd } }, material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, metalness: 0, side: THREE.DoubleSide });
  material.customProgramCacheKey = () => 'f026-flock';
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `${readBones}
      varying vec3 vRest;varying float vStuff;varying vec4 vCoat,vPoints,vPale;\n` + shader.vertexShader
      .replace('#include <batching_vertex>', `#include <batching_vertex>\n${bend}
        vRest=position;vStuff=stuff;vCoat=texelFetch(uHerd,ivec2(${COATS},herdRow),0);vPoints=texelFetch(uHerd,ivec2(${COATS + 1},herdRow),0);vPale=texelFetch(uHerd,ivec2(${COATS + 2},herdRow),0);`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal=mat3(bent)*objectNormal;')
      .replace('#include <begin_vertex>', move);
    shader.fragmentShader = `
      varying vec3 vRest;varying float vStuff;varying vec4 vCoat,vPoints,vPale;
      float herdHash(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
      vec3 herdHash3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
      float herdNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(mix(herdHash(i),herdHash(i+vec3(1,0,0)),f.x),mix(herdHash(i+vec3(0,1,0)),herdHash(i+vec3(1,1,0)),f.x),f.y),
          mix(mix(herdHash(i+vec3(0,0,1)),herdHash(i+vec3(1,0,1)),f.x),mix(herdHash(i+vec3(0,1,1)),herdHash(i+1.),f.x),f.y),f.z);}
      // Rounded tufts with creases between them.
      float tufts(vec3 p){vec3 i=floor(p),f=fract(p);float all=0.;
        for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 o=vec3(x,y,z),r=o+herdHash3(i+o)*.9-f;all+=exp(-11.*dot(r,r));}
        return clamp(1.+log(all)/11.*1.6,0.,1.);}
      vec3 raised(vec3 at,vec3 n,float h,float face){
        vec3 x=dFdx(at),y=dFdy(at),r1=cross(y,n),r2=cross(n,x);float det=dot(x,r1)*face;
        return normalize(abs(det)*n-sign(det)*(dFdx(h)*r1+dFdy(h)*r2));}
      float herdHigh,herdFine;\n` + shader.fragmentShader
      .replace('#include <color_fragment>', `
        bool dog=vStuff>5.5,hair=vStuff<.5,wool=!hair&&vStuff<1.5,horn=vStuff>1.5&&vStuff<2.5,eyes=vStuff>2.5&&vStuff<3.5,brass=vStuff>3.5&&vStuff<4.5;
        float size=length(fwidth(vRest));herdFine=1.-smoothstep(.004,.014,size);herdHigh=0.;
        if(dog){ // the sheepdog: long hair, black or white, with a ragged line where the two meet
          float face=smoothstep(.385,.43,vRest.z)*smoothstep(.60,.64,vRest.y),meet=vColor.g+(herdNoise(vRest*31.)-.5)*.22+(herdNoise(vRest*120.)-.5)*.16*herdFine,w=max(fwidth(meet),.03),white=smoothstep(.5-w,.5+w,meet);
          vec3 lie=vec3(vRest.x*230.,vRest.y*200.+vRest.z*60.,vRest.z*60.-vRest.y*40.);float strand=herdNoise(lie)*.6+herdNoise(lie*2.3+4.)*.4,tone=mix(.5,strand,herdFine);
          vec3 black=mix(vCoat.rgb*(.45+1.15*tone),vec3(.060,.036,.022),smoothstep(.56,.80,herdNoise(vRest*7.+3.))*.45); // rusty where the sun has been at it
          black=mix(black,vec3(.20,.195,.19),smoothstep(.50,.85,herdNoise(vRest*vec3(700.,700.,420.)))*face*.16*herdFine); // a seven-year-old's face, going grey
          vec3 snow=vPoints.rgb*(.86+.24*tone);snow=mix(snow,snow*vec3(.70,.60,.46),clamp(smoothstep(.17,.02,vRest.y)*.75+smoothstep(.60,.80,herdNoise(vRest*9.))*.22,0.,1.));
          vec3 coat=mix(black,snow,white)*vColor.r;coat=mix(coat,vPale.rgb*(.55+.45*tone),clamp(vColor.b,0.,1.)*.80);
          float lip=(1.-smoothstep(.0008,.0030,abs(vRest.y-mix(.6530,.6435,(vRest.z-.405)/.09))))*smoothstep(.400,.418,vRest.z)*step(vRest.z,.512)*step(.50,vRest.y);coat*=1.-.85*lip;
          float cleft=(1.-smoothstep(.0004,.0017,abs(vRest.x)))*smoothstep(.485,.492,vRest.z)*step(.644,vRest.y)*step(vRest.y,.664);coat*=1.-.75*cleft;
          diffuseColor.rgb=coat;herdHigh=strand*mix(.0011,.0004,face)*herdFine;
        }else if(hair||wool){
          vec3 seed=vec3(vCoat.w*37.,vCoat.w*11.,0.);
          float second=smoothstep(.05,.60,vColor.g),patchy=smoothstep(.50,.56,herdNoise(vRest*vec3(4.2,4.6,3.4)+seed)*.8+herdNoise(vRest*13.+seed)*.2)*vPoints.w;
          vec3 coat=mix(vCoat.rgb,vPoints.rgb,wool?0.:second);
          if(hair)coat=mix(coat,vPale.rgb,max(patchy,smoothstep(.1,.7,vColor.b)*(vPale.w>.5?.8:1.))); // a goat's pale belly is soft; the lamb's brown is brown
          if(vColor.b>1.2)coat=mix(coat,vec3(.68,.40,.33),.72);
          coat*=vColor.r;
          if(wool){
            float big=tufts(vRest*23.+seed),small=mix(.6,tufts(vRest*61.-seed),herdFine);
            float curl=1.-abs(2.*herdNoise(vRest*88.+big*3.)-1.);curl=mix(.5,curl,herdFine*herdFine);
            herdHigh=(big*.0100+small*.0030+curl*.0016)*herdFine;
            coat*=mix(1.,.62+.36*big+.10*small+.16*curl,.35+.65*herdFine);
            coat=mix(coat,coat*vec3(.80,.66,.46),(1.-big)*.55*herdFine); // it is yellower deep down
          }else{
            vec3 lie=vec3(vRest.x*260.,vRest.y*210.+vRest.z*70.,vRest.z*46.-vRest.y*30.);
            float strand=herdNoise(lie)*.6+herdNoise(lie*2.1+4.)*.4;
            if(vRest.z>.53&&vPale.w>-.5){ // nostrils and mouth
              vec2 n=vPale.w>.5?vec2(.890,.640):vec2(.700,.600),m=vPale.w>.5?vec2(.862,.889):vec2(.670,.698);float side=abs(vRest.x);
              float hole=(1.-smoothstep(.0035,.0070,length(vec2((side-.0155-(vRest.y-n.x)*.5)*1.25,(vRest.y-n.x)*.8))))*smoothstep(n.y-.006,n.y,vRest.z);
              float back=(n.y+.015-vRest.z)/.085,lip=(1.-smoothstep(.0008,.0034,abs(vRest.y-mix(m.x,m.y,back))))*(1.-smoothstep(.85,1.05,back));
              float cleft=(1.-smoothstep(.0006,.0024,side))*smoothstep(m.x,m.x+.004,vRest.y)*(1.-smoothstep(n.x-.004,n.x+.002,vRest.y))*step(n.y,vRest.z);
              coat*=1.-max(max(hole*.92,lip*.72),cleft*.6);
            }
            herdHigh=strand*.0011*herdFine;coat*=mix(1.,.72+.56*strand,herdFine);
          }
          diffuseColor.rgb=coat;
        }else diffuseColor.rgb=vColor.rgb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=dog?.62:horn?.48:eyes?.06:brass?.34:hair?.82:.97;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=brass?.92:0.;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nif(wool)reflectedLight.indirectDiffuse*=vec3(1.38,1.29,1.16);else if(hair||dog)reflectedLight.indirectDiffuse*=vec3(1.26,1.20,1.12);') // light that gets in among the hairs and comes back out
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);') // both sides of a lock of hair are lit alike
      .replace('#include <normal_fragment_maps>', `
        if(herdFine>0.&&(hair||wool||dog))normal=raised(-vViewPosition,normal,herdHigh,1.);
        if(hair||wool){ // light catches in the loose ends round the edge
          float edge=1.-saturate(dot(normalize(vNormal),normalize(vViewPosition)));diffuseColor.rgb*=1.+(wool?.42:.22)*edge*edge*edge;}
        if(dog){float edge=1.-saturate(dot(normalize(vNormal),normalize(vViewPosition)));diffuseColor.rgb+=vec3(.030,.034,.042)*edge*edge;} // a black coat shines a little at its edge`);
  };
  const shadow = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  shadow.customProgramCacheKey = () => 'f026-flock-shadow';
  shadow.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `${readBones}\n` + shader.vertexShader.replace('#include <batching_vertex>', `#include <batching_vertex>\n${bend}`).replace('#include <begin_vertex>', move);
  };
  return { material, shadow };
}
