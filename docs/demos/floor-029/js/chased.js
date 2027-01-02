// 王的護甲材質。
// 金工：稜線磨亮、琺瑯底鑲金絲鱗紋、銅面有敲打與舊化
const idle=()=>({lit:{value:0},gone:{value:0},beat:{value:0}});
// u 由 regalia.js 推動；own 表示幾何自帶骨頭座標 lc（整副護甲共用一個網格時用）
export function chased(m,u=idle(),own=false){
  m.customProgramCacheKey=()=>'chased29'+own;
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);
    s.vertexShader='attribute vec3 bar;'+(own?'attribute vec3 lc;':'')+'varying vec3 vBar,vL;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvBar=bar;vL='+(own?'lc':'position')+';');
    s.fragmentShader=`varying vec3 vBar,vL;uniform float lit,gone,beat;float hc(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
      float nc(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 e=vec2(0.,1.);return mix(mix(mix(hc(i),hc(i+e.yxx),f.x),mix(hc(i+e.xyx),hc(i+e.yyx),f.x),f.y),mix(mix(hc(i+e.xxy),hc(i+e.yxy),f.x),mix(hc(i+e.xyy),hc(i+e.yyy),f.x),f.y),f.z);}
      float scale(vec2 p){p.x*=1.35;float r=floor(p.y);p.x+=.5*mod(r,2.);vec2 f=vec2(fract(p.x)-.5,fract(p.y));float d=length(f-vec2(0.,.95));return smoothstep(.055,.0,abs(d-.62));}
    `+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float lum=dot(vColor.rgb,vec3(.33)),gold29=smoothstep(.02,.10,vColor.r-vColor.b),dent=nc(vL*22.)*.6+nc(vL*61.)*.4;
      vec3 bw=fwidth(vBar)*1.4;vec3 bb=smoothstep(vec3(0.),bw+.012,vBar);float ridge=1.-min(bb.x,min(bb.y,bb.z));
      float wire=scale(vec2(vL.x*7.+vL.z*4.,vL.y*8.-vL.z*3.))*(1.-gold29);
      diffuseColor.rgb*=.62+.72*dent;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.50,.20),wire*.72);
      diffuseColor.rgb+=mix(vec3(.10,.16,.22),vec3(.42,.27,.10),gold29)*ridge*.55;`)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*(.62+.95*dent)-ridge*.12,.14,1.);')
      .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=clamp(metalnessFactor+.35*(gold29+wire),0.,.95);')
      .replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(gone>0.&&nc(vL*7.)<gone*1.05)discard;')
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      // 第三階段：甲片透出彩玻璃的光，金邊當鉛條
      if(lit>0.){float k=nc(vL*2.6+3.)*1.15-.08,en=(1.-gold29)*(1.-.8*wire);vec3 st=k<.33?mix(vec3(1.,.62,.12),vec3(1.,.16,.12),k*3.):k<.66?mix(vec3(1.,.16,.12),vec3(.70,.08,.62),k*3.-1.):mix(vec3(.70,.08,.62),vec3(.06,.36,1.),k*3.-2.);
        totalEmissiveRadiance+=st*en*lit*(.95+.35*sin(beat*2.3-vL.y*3.-vL.z*2.))*(.55+.9*dent)+vec3(1.5,.8,.25)*(ridge*.22+wire*.18)*lit;}`);
  };return m;
}
