// 鐵頷的兩種表面：錘打鑲金的護甲，以及第三階段從頭燒到尾的麥金裂紋。都接在原本的材質後面，不換貼圖。
const noise=`float gh(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
  float gn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 e=vec2(0.,1.);return mix(mix(mix(gh(i),gh(i+e.yxx),f.x),mix(gh(i+e.xyx),gh(i+e.yyx),f.x),f.y),mix(mix(gh(i+e.xxy),gh(i+e.yxy),f.x),mix(gh(i+e.xyy),gh(i+e.yyy),f.x),f.y),f.z);}`;
// 護甲：槌痕、磨亮的稜線、藍鋼面上的麥穗金線
const idle=()=>({lit:{value:0},gone:{value:0},beat:{value:0}});
// u 由 regalia.js 推動；own 表示幾何自帶骨頭座標 lc（整副護甲共用一個網格時用）
export function chased(m,u=idle(),own=false){
  m.customProgramCacheKey=()=>'chased52'+own;
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);
    s.vertexShader='attribute vec3 bar;'+(own?'attribute vec3 lc;':'')+'varying vec3 vBar,vL;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvBar=bar;vL='+(own?'lc':'position')+';');
    s.fragmentShader='varying vec3 vBar,vL;uniform float lit,gone,beat;'+noise+`
      float ear(vec2 p){float r=floor(p.y);vec2 f=vec2(fract(p.x)-.5,fract(p.y));float a=abs(f.x);return max(smoothstep(.05,0.,abs(f.y-.15-a*1.5)),smoothstep(.035,0.,a)*step(.1,f.y));}
`+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float gold52=smoothstep(.02,.10,vColor.r-vColor.b),dent=gn(vL*21.)*.6+gn(vL*58.)*.4;
      vec3 bw=fwidth(vBar)*1.4;vec3 bb=smoothstep(vec3(0.),bw+.012,vBar);float ridge=1.-min(bb.x,min(bb.y,bb.z));
      float wire=ear(vec2(vL.x*5.+vL.z*3.,vL.y*7.-vL.z*2.))*(1.-gold52);
      diffuseColor.rgb*=.55+.70*dent;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.50,.17),wire*.70);
      diffuseColor.rgb+=mix(vec3(.12,.14,.18),vec3(.42,.27,.10),gold52)*ridge*.5;`)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*(.66+.95*dent)-ridge*.12,.16,1.);')
      .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=clamp(metalnessFactor+.32*(gold52+wire),0.,.95);')
      .replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(gone>0.&&gn(vL*7.)<gone*1.05)discard;')
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      // 第三階段：甲片透出彩玻璃的光，金邊當鉛條
      if(lit>0.){float k=clamp((gn(vL*2.6+3.)-.28)*2.2,0.,1.),en=(1.-gold52)*(1.-.8*wire);vec3 st=k<.5?mix(vec3(1.,.72,.16),vec3(1.,.26,.04),k*2.):mix(vec3(1.,.26,.04),vec3(.72,.03,.10),k*2.-1.);
        totalEmissiveRadiance+=st*en*lit*(.95+.35*sin(beat*2.3-vL.y*3.-vL.z*2.))*(.55+.9*dent)+vec3(1.5,.8,.25)*(ridge*.10+wire*.08)*lit;}`);
  };return m;
}
// 皮毛的蛻變：form 從 0 到 1，由頭往尾亮過去
export const formU=()=>({form:{value:0},formT:{value:0}});
export function glaze(m,u,z0,z1){
  if(!m.isMeshStandardMaterial||m.name==='eye')return m;
  const before=m.onBeforeCompile,key=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>key+'glaze';
  m.onBeforeCompile=(s,r)=>{before.call(m,s,r);Object.assign(s.uniforms,u,{span:{value:[z0,z1]}});
    s.vertexShader='varying vec3 vRest;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRest=position;');
    s.fragmentShader='varying vec3 vRest;uniform float form,formT;uniform float span[2];'+noise+'\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      if(form>0.){float rg=clamp((vRest.z-span[0])/(span[1]-span[0]),0.,1.),go=form*1.2-(1.-rg);
        float on=smoothstep(0.,.12,go),lead=exp(-pow(go*11.,2.))*smoothstep(0.,.06,form)*(1.-smoothstep(.94,1.,form));
        vec3 hue=mix(mix(vec3(.55,.04,.20),vec3(.95,.12,.04),smoothstep(0.,.5,rg)),vec3(1.,.62,.14),smoothstep(.45,.95,rg));
        float net=abs(gn(vRest*5.6)*.62+gn(vRest*13.+3.)*.38-.5),kin=1.-smoothstep(.004,.030,net),beat=.78+.22*sin(formT*2.6-rg*6.);
        totalEmissiveRadiance+=hue*on*beat*(.05+.35*dot(diffuseColor.rgb,vec3(.5)))+vec3(1.6,.92,.26)*kin*on*beat*.85+vec3(2.2,1.5,.7)*lead;}`);
  };m.needsUpdate=true;return m;
}
