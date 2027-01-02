// MIT · ai_assisted: true · human_reviewed: true
// Light belongs to the architecture. Floor projections use metres, not the
// screen, so they stay put while the camera or the player passes through.
import * as T from 'three';
import {lakeNight,moonUniforms} from './lake-night.js';

// Distant view from town. Keep the S35 waves and use the same S04 sky
// direction as the pier. No extra reflection camera for the open world.
function eastWater(group){
  const sky=lakeNight(group);
  const mat=group.getObjectByName('星降湖').material;
  const gust=mat.onBeforeCompile;
  mat.onBeforeCompile=function(shader,renderer){
    gust.call(this,shader,renderer);
    Object.assign(shader.uniforms,sky.uniforms);
    shader.fragmentShader=moonUniforms+shader.fragmentShader.replace('float scum =',`
      if(uDark>0.){
        float chop=noiseW(vWorld.xz*vec2(1.75,4.6)+vec2(t*.17,-t*.64));
        float shine=smoothstep(.32,.94,chop+.32*n.z);
        vec2 dir=uMoon.xz/max(.001,length(uMoon.xz));
        vec2 eye=-v.xz/max(.001,length(v.xz));
        float along=dot(eye,dir);
        float band=dot(eye,vec2(dir.y,-dir.x))+n.z*.175;
        vec3 twilight=mix(vec3(.009,.032,.091),vec3(.089,.181,.37),fr);
        twilight+=vec3(.027,.086,.12)*shine;
        twilight+=vec3(.55,.88,1.3)*uBeam*uLit*max(0.,along)*exp(-54.*band*band)
          *(.17+shine*shine*2.8)*exp(-2.*abs(v.y-uMoon.y));
        vec2 lamp=vWorld.xz-vec2(29.,-7.);
        float spill=exp(-.007*lamp.x*lamp.x-.37*pow(abs(lamp.y+.77*n.x),2.));
        twilight+=vec3(1.7,.66,.13)*spill*(.076+shine*shine);
        c=mix(c,twilight,uDark);
      }
      float scum =`);
  };
  mat.customProgramCacheKey=()=>'f054-gust-starlight';
  return sky;
}

// The arched light on the rug is clipped by the vertical and horizontal
// glazing bars. Only floor-height wood and rugs accept the cast.
const lancet=`
  if(stonePos.y<.025){
    vec2 s=stonePos.xz;
    float x=s.x-.26*(s.y+5.9);
    float u=abs(abs(x)-2.66);
    #ifdef SHOP
      u=min(u,.8*abs(x));
    #endif
    float h=(s.y+1.95)*.55;
    float arch=1.-smoothstep(.77,.95,length(vec2(u,max(0.,h-1.24))));
    float opening=arch*smoothstep(-1.4,-1.22,h);
    float mullion=smoothstep(.014,.092,min(u,abs(mod(h+.37,.79)-.395)));
    vec3 gold=vec3(1.,.55,.18);
    outgoingLight+=gold*opening*(.06+.45*mullion)*(.27+.83*diffuseColor.rgb);
  }
`;

// A row of stained rosettes. Keep the centre lane and the boss telegraphs
// free of saturated colours, circular outlines and red highlights.
const petals=`
  vec2 s=stonePos.xz;
  #ifdef DAIS
    vec2 q=vec2((abs(s.x)-14.5)/5.1,0.);
    q.y=(mod(s.y+4.-1.6*q.x,8.)-4.)/2.85;
  #else
    vec2 q=vec2((s.x+2.2)/4.22,0.);
    q.y=(mod(s.y+4.-1.5*q.x,8.)-4.)/2.57;
  #endif
  float r=length(q);
  if(r<1.25){
    float a=atan(q.y,q.x+.0001);
    float petal=cos(12.*a);
    float lead=smoothstep(-.92,-.53,petal)*smoothstep(.018,.061,abs(r-.77));
    float pane=smoothstep(.10,.27,r)*(1.-smoothstep(.85,1.,r))*lead;
    float bud=1.-smoothstep(.156,.21,r);
    float inner=smoothstep(.18,.33,r)*(1.-smoothstep(.49,.74,r));
    vec3 sky=mix(vec3(.16,.38,1.),vec3(.16,1.,.98),inner);
    sky=mix(sky,vec3(1.,.66,.23),smoothstep(.03,.89,cos(a*6.)));
    vec3 paneLight=sky*(pane+.14*exp(-r*r))+vec3(1.,.83,.43)*bud;
    outgoingLight+=paneLight*(.23+diffuseColor.rgb)*.84;
  }
`;
function project(mat,zone){
  const shop=zone==='shop',room=shop||zone==='inn';
  mat.customProgramCacheKey=()=>'f054-glazing-'+zone;
  mat.onBeforeCompile=shader=>{
    const link='varying vec3 stonePos;\n';
    shader.vertexShader=link+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      stonePos=(modelMatrix*vec4(position,1.)).xyz;`);
    shader.fragmentShader=link+shader.fragmentShader.replace('#include <opaque_fragment>',
      (shop?'\n#define SHOP\n':zone==='boss'?'\n#define DAIS\n':'\n')+
      (room?lancet:petals)+'\n#include <opaque_fragment>');
  };
}

// Soft shafts end at the corresponding patches on the floor. One batch per
// room regardless of window count. Light never writes to depth or the shadow map.
function shafts(group,zone){
  const pos=[],data=[],room=zone==='shop'||zone==='inn',boss=zone==='boss';
  function beam(x,y,z,dx,dz,width,alpha){
    for(const [s,k] of [[-1,0],[1,0],[1,1],[-1,0],[1,1],[-1,1]]){
      const offset=s*width*(1.46-.46*k);
      pos.push(x+dx*(1-k)+(room?offset:0),.06+(y-.06)*k,z+dz*(1-k)+(room?0:offset));
      data.push(s,k,alpha);
    }
  }
  if(room){
    for(const x of (zone==='inn'?[-2.66,2.66]:[-2.66,0,2.66])){
      beam(x,3.87,-5.79,1.44,5.55,.92,.108);
      beam(x-.21,3.92,-5.79,1.49,5.73,.19,.083);
    }
  }else{
    for(const sign of boss?[-1,1]:[-1]){
      for(let z=boss?-16:-32;z<=16;z+=8){
        const x=sign*(boss?19.42:6.45),dx=sign*(boss?-5:-4.4);
        beam(x,10.3,z,dx,1.35,2.66,.078);
        beam(x,10.6,z-.87,dx,1.54,.48,.093);
        beam(x,10.8,z+.3,dx,1.36,.24,.058);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geometry.setAttribute('veil',new T.Float32BufferAttribute(data,3));
  const material=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
    forceSinglePass:true,blending:T.AdditiveBlending,
    uniforms:{tint:{value:room?new T.Vector3(1,.68,.28):new T.Vector3(.46,.78,1)}},
    vertexShader:`attribute vec3 veil; varying vec3 coord;
      void main(){coord=veil;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 coord;uniform vec3 tint;
      void main(){
        float a=1.-smoothstep(.0,1.,abs(coord.x));
        gl_FragColor=vec4(tint,a*coord.z*smoothstep(0.,.22,coord.y)*(1.-smoothstep(.82,1.,coord.y)));
      }`});
  const rays=new T.Mesh(geometry,material);
  rays.name='月桂城・穿窗光';group.add(rays);
}

// A single point batch, deterministic per room. Slow breathing instead
// of flashes. Keep particles at the edges of combat and below the horizon.
function pollen(group,zone,clock){
  const field=zone==='outside',boss=zone==='boss',room=zone==='shop'||zone==='inn';
  const seed=i=>T.MathUtils.euclideanModulo(Math.sin(317*i+71)*1543.317,1);
  const points=[],count=field?432:room?86:204;
  for(let i=1;i<=count;i++){
    const u=seed(i*3),v=seed(i*3+1),w=seed(i*3+2),side=i%2?1:-1;
    if(field)points.push(side*(2.8+u*7),.36+v*v*2.64,-23-w*38);
    else if(room)points.push(u*8-3.4,.54+v*3.52,-5.6+5.74*w);
    else points.push(boss?side*(11+6*u):-5+u*6,.68+v*9,boss?36*w-18:53*w-35);
  }
  const geom=new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(points,3));
  const mat=new T.ShaderMaterial({transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    uniforms:{now:clock,scale:{value:field?34:room?12:26},tint:{value:room||field?new T.Vector3(1,.79,.36):new T.Vector3(.56,.84,1)}},
    vertexShader:`uniform float now,scale;varying float alpha;
      void main(){
        vec3 p=position;
        float a=p.x*11.37+p.z*23.8;
        p.x+=.28*sin(a+.71*now);
        p.y+=.22*cos(a*.72+now*.65);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(scale*(.6+.32*sin(a))/max(1.,-mv.z),1.,9.);
        alpha=(.3+.69*pow(.5+.5*sin(a+now*1.77),3.))*smoothstep(1.,3.,-mv.z)*(1.-smoothstep(17.,36.,-mv.z));
      }`,
    fragmentShader:`uniform vec3 tint;varying float alpha;
      void main(){
        float r=length(gl_PointCoord-.5);
        gl_FragColor=vec4(tint,alpha*(1.-smoothstep(.01,.49,r)));
      }`});
  const dust=new T.Points(geom,mat);dust.name='月桂城・桂花粉';group.add(dust);
  return dust;
}

// 同機位量測與「只動霧／只動高光／兩者都動」的比較見 town 包交件資料夾。
const CINEMA_REACH=1.55;

export function starlight(sites){
  const sky=eastWater(sites.outside.group);
  const clock={value:0},field=pollen(sites.outside.group,'outside',clock);
  for(const zone of ['tower','boss','shop','inn']){
    const {group}=sites[zone];
    if(zone==='shop'||zone==='inn'){
      const seen=new Set();
      group.traverse(o=>{
        if((o.name==='054-venue-tile'||o.name==='054-venue-wood')&&!seen.has(o.material)){
          project(o.material,zone);seen.add(o.material);
        }
      });
    }else project(group.getObjectByName('王冠・石地').material,zone);
    shafts(group,zone);pollen(group,zone,clock);
  }
  return {
    light(g,c,sun,hemi,fog,street,cinemaDay){
      if(g.zone==='outside'){
        if(street.manual)sky.sync({ms:Date.UTC(2026,2,4,3),weather:'clear'},false);
        else if(street.active)sky.sync(c,false);
        else{
          sky.light(c,false,sun,hemi,fog);
          // 電影畫質白天：霧在線性緩衝裡混色，再被共用調色提亮，同樣距離比標準畫質濃、偏白。
          // 只把霧的終點推遠（晴 110→170.5，陰雨 90→139.5），霧色、曝光、燈光都不動。相機遠裁面 175。
          if(cinemaDay)fog.far*=CINEMA_REACH;
        }
      }else if(g.zone==='lake'){
        // 星降湖白天沿用同一組霧（game.js 的戶外預設），對岸在電影畫質一樣被洗白。
        if(cinemaDay)fog.far*=CINEMA_REACH;
      }else if(g.zone==='tower'||g.zone==='boss'){
        sun.color.set(0xffd49f);sun.position.set(-17,21,6);sun.intensity=2.32;
        hemi.color.set(0x97bcff);hemi.intensity=1.21;
        fog.color.set(0x525797);fog.near=10;fog.far=65;
      }else if(g.site.host){
        sun.color.set(0xffd090);sun.position.set(-4,13,-15);sun.intensity=1.19;
        hemi.color.set(0xb4c6ff);hemi.intensity=.98;
      }
    },
    update(g,t,still){
      clock.value=still?0:t;
      field.visible=g.zone==='outside'&&g.p.z<-15&&g.climate.weather!=='rain';
    }
  };
}
