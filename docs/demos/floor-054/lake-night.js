// MIT · ai_assisted: true · human_reviewed: true
// 星降湖只讀 S04 的月相、方位與共用曆法。取景時的晴夜不寫回世界時鐘。
import * as T from 'three';
import {sunState,moonState} from '../../shared/sky/sky-core.js';
import {BREAK} from './moonlight.js';

const {smoothstep}=T.MathUtils;
const study=Date.UTC(2026,2,4,12);
export function lakeSky(ms,weather){
  const sun=sunState(ms),moon=moonState(ms);
  const night=1-smoothstep(sun.el,-8,0);
  const clarity=weather==='rain'?.062:weather==='clear'?1:.33;
  const beam=night*clarity*smoothstep(moon.el,-.5,5);
  return {night,clarity,beam,moon,sun};
}

// The moon is intentionally larger than life. Its terminator faces the
// projected sun. Direction-space sampling keeps the same sky in the mirror.
const skyGLSL=/* glsl */`
  if(uDark>0.){
    vec3 m=uMoon;
    float a=length(d-m);
    vec2 dome=d.xz/(1.15+max(-.1,d.y));
    vec2 haze=vec2(1.2,3.7)*vec2(dome.y,d.y+.034*sin(13.*dome.y))*4.8+vec2(time*.014,0.);
    float wisp=.53*noise(haze)+.27*noise(haze*2.5)+.14*noise(haze*5.1)+.06*noise(haze*10.);
    float mist=smoothstep(.42,.83,wisp+.16*(1.-uClear));
    vec3 vault=mix(vec3(.233,.211,.416),vec3(.026,.076,.221),smoothstep(.015,.247,d.y));
    vault=mix(vault,vec3(.004,.008,.058),smoothstep(.17,.63,d.y));
    float belt=exp(-abs(.29-d.y-.2*d.z)*9.);
    vault+=vec3(.056,.023,.099)*belt*(.33+cloud);
    vec2 field=dome*105.;
    vec2 cell=floor(field);
    float rnd=hash(cell);
    vec2 offset=fract(field)-.15-.7*vec2(hash(cell+1.52),hash(cell+19.7));
    float size=.032+.072*pow(rnd,30.);
    float sparkle=(1.-smoothstep(size*.33,size+.038,length(offset)))*smoothstep(.72,.98,rnd);
    float flare=exp(-length(offset)*7.)*.41*step(.987,rnd);
    vault+=mix(vec3(.49,.74,1.4),vec3(1.32,.94,.62),hash(cell+.3))*
      (sparkle+flare)*uClear*smoothstep(.09,.24,d.y);
    float aura=exp(-3.5*a)+.6*exp(-15.*a);
    vault+=vec3(.046,.19,.43)*aura*uBeam*uLit;
    float r=a/.056;
    if(r<1.04){
      vec3 tangent=(d-m*dot(d,m))/.056;
      vec3 norm=tangent-sqrt(max(0.,1.-dot(tangent,tangent)))*m;
      float terminator=smoothstep(-.04,.04,dot(norm,uSolar));
      vec2 surface=(tangent.xy+tangent.zz*.67)*2.3;
      float maria=.5*noise(surface)+.33*noise(surface*2.7)+.17*noise(surface*7.);
      vec3 pearl=mix(vec3(.66,1.04,1.6),vec3(2.1,2.,1.72),smoothstep(.24,.65,maria));
      vault=mix(vault,mix(vec3(.03,.064,.16),pearl,terminator),uBeam*(1.-smoothstep(.963,1.026,r)));
    }
    vault+=uBeam*uLit*vec3(.42,.59,.86)*exp(-11.*abs(1.-r));
    vec3 silver=vec3(.095,.132,.29)+uLit*uBeam*aura*vec3(.26,.42,.61);
    vault=mix(vault,silver,mist*(.67-.37*uClear));
    vault=mix(vec3(.046,.077,.142)*(.53+cloud),vault,.27+.73*uClear);
    c=mix(c,vault,uDark);
  }
`;
export const moonUniforms=/* glsl */`
uniform vec3 uMoon,uSolar;
uniform float uDark,uClear,uBeam,uLit;
`;
export function lakeNight(group){
  const sky=group.getObjectByName('天光・薄暮').material;
  const uniforms={
    uDark:{value:0},uClear:{value:1},uBeam:{value:0},uLit:{value:0},
    uMoon:{value:new T.Vector3()},uSolar:{value:new T.Vector3()}
  };
  Object.assign(sky.uniforms,uniforms);
  sky.fragmentShader=moonUniforms+sky.fragmentShader.replace('gl_FragColor=',skyGLSL+'\n gl_FragColor=');
  let stamp,state;
  function sync(c,preview){
    const ms=preview?study:c.ms,sky=preview?'clear':c.weather;
    const key=Math.floor(ms/60000)+sky;
    if(stamp===key)return state;
    stamp=key;
    state=lakeSky(ms,sky);
    const {night,clarity,beam,moon,sun}=state;
    uniforms.uDark.value=night;uniforms.uClear.value=clarity;
    uniforms.uBeam.value=beam;uniforms.uLit.value=moon.illumination;
    uniforms.uMoon.value.fromArray(moon.dir);uniforms.uSolar.value.fromArray(sun.dir);
    return state;
  }
  function light(c,preview,sun,hemi,fog){
    const {night,beam,moon,clarity}=sync(c,preview);
    if(night<=0)return;
    const strength=beam*moon.illumination,tint=new T.Color();
    sun.position.lerp(tintDir.fromArray(moon.dir).multiplyScalar(33),strength);
    sun.color.lerp(tint.set(0xcdeaff),night);sun.intensity=(1-night)*sun.intensity+.11*night+strength*2.05;
    hemi.color.lerp(tint.set(0x92baff),night);hemi.intensity+=night*(.71+.24*strength-hemi.intensity);
    fog.color.lerp(tint.set(0x5666a3),night);fog.near+=night*(15-fog.near);
    fog.far+=night*(65+21*clarity-fog.far);
  }
  const tintDir=new T.Vector3();
  return {uniforms,light,sync};
}

// Narrow, discontinuous reflections on the wave facets. All distances
// except the projected mirror coordinates are measured on the lake.
// The pier's deck, rails and eight piles as one footprint on the water, and
// the faces of the quay and the two stair flanks that stand in the lake.
export const PIER={x:7.34,z:1,w:3.274,d:2.64},QUAY={x:4.09,z:-2.05,d:8.85,stairs:3.75};
// Where moonlight.js lays the rose window on the lake: the oval below the
// south landing and the disc the calf's tail breaks in front of the pier.
export const PANE={trail:[21.65,-13.05,3.58,6.55],disc:[17.65,1.12,3.12,.93]};
// The chipped pane: one sector on the rim nearest the viewer, from the hub
// ring out through the halo. Angles in radians, radii in pane radii.
export const NOTCH={half:[.26,.36],hub:[.3,.42],rim:[1.15,1.6]};
export function paneGap(across,near){
  const r=Math.hypot(across,near),a=Math.abs(Math.atan2(across,near));
  return (1-smoothstep(a,...NOTCH.half))*smoothstep(r,...NOTCH.hub)*(1-smoothstep(r,...NOTCH.rim));
}
// Seconds around the tail's touch in which its ring may bend a reflection.
export const WAKE={rise:[-.33,.11],fall:[1,3.5]};
export const wakeLife=age=>smoothstep(age,...WAKE.rise)*(1-smoothstep(age,...WAKE.fall));
const f=x=>x.toFixed(3);
const gap=(across,near,r)=>`(1.-smoothstep(${NOTCH.half.map(f)},abs(atan(${across},${near}))))*`+
  `smoothstep(${NOTCH.hub.map(f)},${r})*(1.-smoothstep(${NOTCH.rim.map(f)},${r}))`;
export const lakeMirror=/* glsl */`
  // The shared glint follows the key light even behind cloud. Take back the
  // share that overcast or rain hides, so wet weather grows no second disc.
  // Written exactly as water-material.js adds it.
  c-=(1.-uClear)*pow(max(dot(reflect(-uSun, n), v), 0.0), uGlint) * mix(vec3(1.0,0.93,0.78), vec3(0.5,0.7,0.95), uNight);
  vec4 projected=reflectedView*vec4(vWorld.x,-.68,vWorld.z,1.);
  vec2 mirrorUV=.5+.5*projected.xy/max(.001,projected.w);
  float choppy=1.-uClear;
  float nearLake=1.-smoothstep(23.,58.,length(vWorld.xz-cameraPosition.xz));
  vec2 ripple=vWorld.xz*vec2(8.4,1.62)+vec2(-1.7*t,.63*t);
  // Facets finer than a pixel settle to their mean instead of sparkling
  // at random. The low setting also drops the second octave.
  float crisp=1.-smoothstep(1.,2.6,max(length(dFdx(ripple)),length(dFdy(ripple))));
  float chop=noiseW(ripple)+(uCoarse>0.?.2:.4*noiseW(ripple*2.54+t))-.7;
  float wave=chop*crisp;
  vec2 wakePos=vWorld.xz-uTouch.xz;
  float radius=length(wakePos);
  float edge=radius-max(0.,uAge+.19)*1.67;
  float swell=sin(15.*edge)*exp(-2.65*abs(edge))*smoothstep(${WAKE.rise.map(f)},uAge)*(1.-smoothstep(${WAKE.fall.map(f)},uAge));
  // The same ring from the tail also bends every light it crosses: the
  // mirror here, then the lamp trails and the moon path below.
  vec2 warp=n.xz*vec2(.061,.106)+vec2(.004,.023)*(wave*nearLake+1.1*swell)*(1.+choppy);
  vec3 mirror=texture2D(lagoon,clamp(mirrorUV+warp,.004,.996)).rgb;
  vec3 depths=mix(vec3(.017,.149,.244),vec3(.004,.019,.069),k);
  c=mix(c,depths,uDark);
  c=mix(c,mirror*vec3(.78,.92,1.02),.35+.43*fr+.06*uDark);
  // Water in the lee of the pier and against the quay holds less sky.
  vec2 lee=abs(vWorld.xz-vec2(${f(PIER.x)},${f(PIER.z)}))-vec2(${f(PIER.w)},${f(PIER.d)});
  float away=min(length(max(lee,0.)),max(0.,vWorld.x-(abs(vWorld.z-(${f(QUAY.z)}))<${f(QUAY.d)}?${f(QUAY.x)}:${f(QUAY.stairs)})));
  c*=1.-.4*exp(-3.2*away);
  vec2 sight=-v.xz/max(.001,length(v.xz));
  if(uDark>0.){
    // Amber trails under the two lamp towers. Finite light sources are
    // reflected only along the segment between the eye and each pavilion.
    vec2 distances=vec2(length(vWorld.xz-vec2(32.,-12.)),length(vWorld.xz-vec2(37.,15.)));
    vec2 line=vec2(dot(vec2(-sight.y,sight.x),vWorld.xz-vec2(32.,-12.)),
                   dot(vec2(-sight.y,sight.x),vWorld.xz-vec2(37.,15.)));
    vec2 gleam=exp(-abs(line+.76*wave+1.4*swell)*1.83-distances*.121);
    float burn=mix(.226,.09+.93*smoothstep(.04,.52,chop-.22*n.z),crisp);
    c+=vec3(1.27,.49,.117)*dot(gleam,vec2(1.,.8))*burn*uDark;
  }
  if(uBeam>.001){
    vec2 bearing=uMoon.xz/max(.001,length(uMoon.xz));
    float spread=dot(sight,vec2(bearing.y,-bearing.x))+.115*n.z+.043*wave+.07*swell;
    float run=abs(v.y-uMoon.y);
    float cone=exp(-abs(spread)*(18.+19.*v.y))*smoothstep(.52,.99,dot(sight,bearing));
    float facets=smoothstep(.018,.41,chop+.25*g.x+.35*swell);
    float calm=smoothstep(-.42,.62,.25*g.x);
    float sheen=mix(.14+.55*calm+2.6*calm*calm,.14+.55*facets+3.6*pow(facets,5.),crisp);
    float path=cone*sheen*nearLake*exp(-3.45*run);
    c+=uBeam*uLit*vec3(.46,.81,1.2)*path;
  }
  if(uAge>-.5 && uAge<3.7){
    float life=smoothstep(-.49,-.05,uAge)*(1.-smoothstep(1.,3.6,uAge));
    float age=uAge+wakePos.y/uTouch.w;
    float ridge=abs(wakePos.x)-max(.0,age)*1.07+.082*chop;
    float tail=smoothstep(-.09,.08,age)*(1.-smoothstep(.45,2.8,age))*
      (1.-smoothstep(1.,3.25,abs(wakePos.y)));
    float curls=exp(-abs(ridge)*5.7)*(.32+.73*pow(abs(cos(17.*ridge)),8.));
    float rim=exp(-abs(edge)*4.)*smoothstep(.18,.95,swell+.31);
    rim+=.42*exp(-abs(edge+.38+.087*chop)*22.)*smoothstep(.25,.7,uAge);
    float froth=exp(-abs(edge+.07*chop)*3.5)*smoothstep(.07,.37,chop)*(1.-smoothstep(.3,1.5,uAge));
    c+=vec3(.24,.83,1.37)*life*(.81+.57*chop)*(tail*curls+rim*.65+froth);
  }
`;

// Runs after moonlight.js has added the window's gold to the natural water. The
// real moon stays a whole cold disc. Both gold witnesses take the leaded
// rosette and lose the chipped pane on the rim nearest the viewer, as a
// mirrored window would. Cloud and rain dim the glass and leave it only on
// the crests, never as a second full moon.
export const lakePane=/* glsl */`
  vec3 gilt=c-natural;
  float under=0.;
  if(uTrail>0. && cameraPosition.z>7.){
    vec2 q=vWorld.xz-vec2(${PANE.trail.slice(0,2).map(f)});
    q=vec2(q.x+.65*q.y,q.y)/vec2(${PANE.trail.slice(2).map(f)});
    // moonlight.js lights nothing beyond this radius.
    if(dot(q,q)<4.){
      float r=length(q);
      float lost=${gap('q.x','q.y','r')};
      gilt*=(1.-.95*lost)*vec3(2.3,1.55,.8);
      under=(.5+.15*lost)*(1.-smoothstep(.9,1.05,r))*smoothstep(7.,14.,cameraPosition.z);
    }
  }
  if(uPass>=0.){
    vec2 w=(vWorld.xz-vec2(${PANE.disc.slice(0,2).map(f)}))/vec2(${PANE.disc.slice(2).map(f)});
    if(max(abs(w.x),abs(w.y))<3.6){
      // The same shear as the disc itself, so the leading stays in register.
      float roll=noiseW(vWorld.xz*vec2(9.,.9)-t*.71);
      w.y+=(roll-.5)*.28+n.x*.19;
      w.x+=n.z*.38;
      float r=length(w),age=uPass-${f(BREAK)};
      float whole=1.-smoothstep(-.17,.25,age+w.y*.25);
      float inside=(1.-smoothstep(.97,1.04,r))*whole;
      vec3 lead=texture2D(uRosette,.5+.5*vec2(w.y,-w.x)).rgb;
      float lost=${gap('w.y','-w.x','r')};
      gilt*=mix(vec3(1.),.62*(lead*lead*1.5+.02),.95*inside)*(1.-.95*lost);
      under=(.4+.3*lost)*inside*smoothstep(.04,.62,uPass)*(1.-smoothstep(3.2,4.8,age));
    }
  }
  gilt*=mix(.5,1.,uClear)*(1.-.7*choppy*(1.-smoothstep(-.12,.3,chop)));
  c=natural*(1.-under)+gilt;
`;
