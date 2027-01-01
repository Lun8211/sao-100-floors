import {volumeGLSL} from './afterlight.js';
import {tideDial} from './tide-dial.js';
// 三種碎屑共用一個點緩衝，運動由著色器按王的動作時間計算。
// 低負載只改繪製數量。每批種子都包含雪、碎冰和銅屑。
import * as T from 'three';
import {rng} from './util.js';
export function squall(H){
  const random=rng(29024),n=H.W.q.low?1400:3400;
  const geo=new T.BufferGeometry();
  const a=new Float32Array(n*3);
  for(let j=0;j<a.length;j++)a[j]=random();
  geo.setAttribute('position',new T.BufferAttribute(a,3));
  const u={
    dialLight:{value:1},clock:{value:0},center:{value:new T.Vector3()},impact:{value:new T.Vector4(0,0,4,0)},
    gust:{value:0},heat:{value:0},px:{value:600},endAge:{value:-1}
  };
  const mat=new T.ShaderMaterial({
    depthWrite:false,transparent:true,blending:T.AdditiveBlending,uniforms:u,
    vertexShader:`
    uniform float clock,heat,gust,px,endAge;
    uniform vec3 center;
    uniform vec4 impact;
    varying vec4 tint;
    void main(){
      float a=position.x*6.283185, r=position.y, h=position.z;
      float type=mod(float(gl_VertexID),5.);
      vec3 p;
      float alpha=1.,size=.04;
      vec3 cold=vec3(.33,.8,1.),warm=vec3(1.,.52,.13);
      vec3 rgb=mix(cold,warm,heat);
      if(type<2.){
        float fall=fract(h-clock*(.043+.06*r));
        a+=clock*.052;
        p=vec3(cos(a)*r*26.+sin(13.*fall+a),fall*20.,sin(a)*r*26.);
        alpha=.45*smoothstep(0.,.13,fall)*(1.-smoothstep(.8,1.,fall));
        size=.03+.055*r;rgb=vec3(.7,.88,1.);
      }else if(type<4.){
        float t=(impact.z-h*.15)*(.8+.6*r);
        float rad=(.26+t*1.45)*impact.w*(.3+.7*r);
        float y=t*(5.+h*8.)-12.*t*t;
        p=vec3(impact.x+cos(a)*rad,y,impact.y+sin(a)*rad);
        alpha=step(0.,t)*smoothstep(.0,.23,y)*(1.-smoothstep(.63,1.06,t));
        size=.052+.12*h;
        rgb=mix(cold,vec3(1.),r);
      }else{
        float rising=fract(h+clock*.22);
        float rad=(2.+r*5.)*(1.-rising*.46);
        a+=clock*(1.1+r);
        if(endAge>0.){
          rad+=endAge*endAge*(1.+3.*h);
          rising=fract(h+clock*.065);
        }
        p=center+vec3(cos(a)*rad,9.*rising,sin(a)*rad);
        alpha=gust*sin(rising*3.14159);
        size=.08+.12*h;
      }
      vec4 v=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*v;
      gl_PointSize=clamp(px*size/max(1.,-v.z),1.,22.);
      tint=vec4(rgb,alpha*smoothstep(1.,5.,-v.z));
      if(tint.a<.004)gl_Position=vec4(2.,2.,2.,1.);
    }`,
    fragmentShader:`
    varying vec4 tint;
    void main(){
      vec2 q=abs(gl_PointCoord*2.-1.);
      float l=max(0.,1.-length(q));
      float star=pow(l,3.)+l*max(0.,1.-min(q.x,q.y)*9.);
      gl_FragColor=vec4(tint.rgb,tint.a*star);
    }`
  });
  const fx=new T.Points(geo,mat);fx.frustumCulled=false;fx.renderOrder=5;
  H.g.add(fx);H.flurry=fx;
  return {u,geo,n};
}
// 冰紋採用實際落點。每個分枝從母裂紋接出，亮光由內往外走。
export function fractures(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
  const c=canvas.getContext('2d'),random=rng(29068);
  c.fillStyle='#000';c.fillRect(0,0,1024,1024);c.translate(512,512);
  function trace(x,y,a,len,depth){
    const step=depth===2?24:12;
    for(let j=0;j<len;j+=step){
      a+=(random()-.5)*.51;
      const b=x+step*Math.cos(a),d=y+step*Math.sin(a);
      c.beginPath();c.moveTo(x,y);c.lineTo(b,d);
      c.lineWidth=(.5+depth*1.2)*(1-j/len*.74);c.strokeStyle='#fff';c.stroke();
      if(depth&&random()<.29)trace(x,y,a+(random()>.5?1:-1)*(.48+.47*random()),(len-j)*.31,depth-1);
      x=b;y=d;
    }
  }
  for(let i=0;i<16;i++)trace(0,0,(i+.6*random())*Math.PI/8,330+180*random(),2);
  const map=new T.CanvasTexture(canvas);map.flipY=false;
  return map;
}
export function fractureShader(m,H){
  const before=m.onBeforeCompile,map=fractures(),dial=tideDial(H.dawn.glass.map.image,H.W.q.low);
  m.customProgramCacheKey=()=> 'lodrun-ice-v27';
  m.onBeforeCompile=function(shader,r){
    before.call(this,shader,r);
    if(H.W.q.low){
      // 王房手機版保留冰厚、破洞與反光，略過野外近看才會顯現的三層氣泡和鞋痕。
      const start=shader.fragmentShader.indexOf('if(nearIce>.004)');
      const end=shader.fragmentShader.indexOf('gW=0.;',start);
      if(start>=0&&end>start)shader.fragmentShader=shader.fragmentShader.slice(0,start)+shader.fragmentShader.slice(end);
    }
    Object.assign(shader.uniforms,H.echo.u,H.spill.u,{dialLight:H.squall.u.dialLight,dial:{value:dial},faults:{value:map},impact:H.squall.u.impact,heat:H.squall.u.heat});
    shader.fragmentShader=volumeGLSL+'uniform sampler2D occlusion29;uniform vec4 spark29;uniform vec3 tint29;uniform sampler2D dial,faults;uniform vec4 impact;uniform float heat,dialLight;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float shore=length(vW.xz);
      // 刻紋埋在冰面下方。依視線偏移，裂口、灰冰、積雪及重踏中心遮住紋路。
      vec2 glassUV=.5+(w-px*.072+gN*.63)/56.;
      vec3 mark=texture2D(dial,glassUV).rgb;
      float amber=max(0.,mark.r-mark.b*.56);
      float clearIce=(1.-gW)*(1.-sn)*(1.-kg)*(1.-rim*.85);
      float sweep=.68+.32*sin(shore*1.24-uT*1.25+n1.a);
      float backlight=(.26+.46*sweep)*(.4+.75*n2.a);
      vec3 engraving=mix(vec3(.91,.79,.65),vec3(1.13,.43,.14),heat);
      vec3 castLight=mark*mix(vec3(.35,.77,1.25),vec3(1.3,.49,.18),heat);
      outgoingLight+=clearIce*dialLight*backlight*(castLight*.76+amber*engraving*.84)*(.57+.43*V.y);
      vec2 ray=(vW.xz-impact.xy)/max(impact.w,1.);
      float rd=length(ray), tm=impact.z;
      if(rd<1.05&&tm<3.){
        float edge=tm*1.58-rd;
        vec2 coord=ray*.49+.5;
        float veins=texture2D(faults,coord).r;
        float life=smoothstep(-.1,.0,edge)*(1.-smoothstep(.85,3.,tm))*(1.-smoothstep(.8,1.,rd));
        float crest=1.-smoothstep(.01,.12,abs(edge));
        outgoingLight+=vec3(.29,.88,1.6)*life*(veins*(1.4+crest*3.)+.16*crest);
      }
      outgoingLight+=echoAt(vW)*(.38+.22*clearIce);
      if(spark29.w>.0){
        vec2 toIce=vW.xz-spark29.xz;
        float reach=length(toIce);
        float polar=atan(toIce.y,toIce.x+.0001)*.159154943;
        float wall=texture2D(occlusion29,vec2(polar,.5)).r*63.75;
        float shadow=1.-smoothstep(wall-.15,wall+1.2,reach);
        float falloff29=1./(1.+reach*reach*.078);
        float reflected=pow(max(0.,dot(normalize(vec3(toIce.x,spark29.y,toIce.y)),V)),48.);
        outgoingLight+=spark29.w*tint29*(shadow*(.48*falloff29+reflected*.83*clearIce)+.082*sqrt(falloff29));
      }
      float az=atan(vW.x,vW.z);
      float stain=pow(.5+.5*cos(az*20.+n3.x*.8),4.);
      vec3 hue=mix(vec3(.01,.19,.39),vec3(.42,.115,.024),heat);
      outgoingLight+=hue*stain*smoothstep(10.,28.,shore)*(.32+n2.r*.47)*(1.-gW);
      #include <opaque_fragment>`);
  };
}
