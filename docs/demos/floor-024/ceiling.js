// Underside of floor 25 and the support pillars at the rim, one mesh and one draw call.
// The shared sky is projected on this underside, so everything is laid over the sky half transparent
// and fades into it. Nothing here writes depth.
import * as T from 'three';
import { onlyInView } from './in-view.js';

// The true 380 m would put the rim 5.6 degrees up and show almost none of the underside. The height is
// stretched instead of pulling the rim in, so walking shifts it exactly as a rim 3850 m away should.
const HEIGHT = 840, RADIUS = 3850;
const BEAM = 34, PILLARS = 24;
const shaft = [[54,-30],[54,14],[43,44],[36,80],[36,745],[43,778],[54,HEIGHT]];

// Turns a profile of [radius, height] around a vertical axis. Walking outwards, then down, faces inwards.
export function turn(out, part, profile, segments, cx = 0, cz = 0) {
  const first = out.position.length/3;
  profile.forEach(([r,y],k) => {
    const [a,b] = [profile[Math.max(0,k-1)],profile[Math.min(profile.length-1,k+1)]];
    const length = Math.hypot(b[0]-a[0],b[1]-a[1]), nr = (b[1]-a[1])/length, ny = (a[0]-b[0])/length;
    for (let i=0;i<=segments;i++) {
      const c = Math.cos(i*2*Math.PI/segments), s = Math.sin(i*2*Math.PI/segments);
      out.position.push(cx+r*c,y,cz+r*s);
      out.normal.push(nr*c,ny,nr*s);
      out.part.push(part);
    }
  });
  const row = segments+1;
  for (let k=0;k<profile.length-1;k++) for (let i=0;i<segments;i++) {
    const a = first+k*row+i;
    out.index.push(a,a+row,a+row+1,a,a+row+1,a+1);
  }
}

const vertexShader = `
attribute float part;
varying vec3 at, facing;
varying float kind;
void main() {
  at=position; facing=normal; kind=part;
  gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
}`;

export const noiseCode = `
float hash(vec2 p) {
  vec3 q=fract(p.xyx*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
`;

const fragmentShader = noiseCode+`
#define HEIGHT ${HEIGHT.toFixed(1)}
#define BEAM ${BEAM.toFixed(1)}
varying vec3 at, facing;
varying float kind;
uniform vec3 tone, glow, light, fogColor, open;
uniform float night, shine, mist, noon;
// Share of the pixel covered by a bar of width w around every whole t. It turns into a flat tone before it can flicker.
float bars(float t,float w,float pixel) {
  float edge=.5-abs(fract(t)-.5);
  float share=min(clamp((.5*w-edge)/pixel+.5,0.,1.),w/pixel);
  return mix(share,w,smoothstep(.35,.9,pixel));
}
void main() {
  vec3 ray=at-cameraPosition;
  float away=length(ray);
  ray/=away;
  float toward=max(dot(ray,light),0.);
  vec3 color=tone;
  float cover;
  // Derivatives stay outside the branches.
  float r=length(at.xz), up=max(fwidth(at.y),.001);
  vec2 sx=dFdx(at.xz), sy=dFdy(at.xz);
  float pr=max(abs(dot(at.xz,sx))+abs(dot(at.xz,sy)),.001)/max(r,1.);
  float pa=max(abs(at.x*sx.y-at.z*sx.x)+abs(at.x*sy.y-at.z*sy.x),.001)/max(r*r,1.);
  float turnAt=atan(at.z,at.x)/6.2831853;
  if(kind<.5) {
    float haze=smoothstep(900.,3700.,away);
    float frame=max(bars(r/480.,.07,pr/480.),bars(turnAt*48.,.05,pa*48./6.2831853));
    cover=mix(.56,.86,haze);
    color*=1.-.11*frame;
    #if !PHONE_DETAIL
    // Streaks of haze run around the tower. Each size fades out before it is finer than a pixel.
    float a=turnAt*6.2831853;
    vec2 q=vec2(r,a*3000.);
    float broad=noise(q/vec2(330.,2100.)), streak=noise(q/vec2(88.,900.)+9.), thread=noise(q/vec2(29.,520.)+31.);
    streak=mix(streak,.5,smoothstep(.35,.9,pr/88.));
    thread=mix(thread,.5,smoothstep(.35,.9,pr/29.));
    float drift=.5*broad+.32*streak+.18*thread-.5;
    color*=1.+.62*drift;
    cover*=1.-.34*drift;
    #endif
    cover*=1.-.36*night;
  } else if(kind<1.5) {
    float low=HEIGHT-BEAM;
    float beam=clamp((at.y-low)/up+.5,0.,1.);
    float seam=bars(turnAt*192.,.06,pa*192./6.2831853);
    // Below the beam, by day, the open air is a deeper blue than the projection.
    cover=mix(.5*noon*smoothstep(0.,420.,at.y),.9-.3*night,beam);
    color=mix(open,color*(.80-.06*seam),beam);
  } else {
    float side=dot(normalize(facing),normalize(light+vec3(0.,.35,0.)));
    float collar=bars(at.y/116.,.05,up/116.);
    color=color*(1.+.22*noon+.22*side-.07*collar)+.4*glow*max(side,0.);
    // The far pillars sink into the haze, and every foot into the mist over the lake.
    cover=.92*exp(-away*away/6.e7)*mix(.6,1.,smoothstep(0.,260.,at.y));
    // Under a low sun they are shapes in the haze. Solid and red they looked like a fault of the picture.
    cover*=mix(mix(.5,1.,noon),1.,night);
  }
  color+=glow*(.10*pow(toward,5.)+.5*pow(toward,90.));
  // The projected sun and moon shine through.
  cover*=1.-shine*(.62*pow(toward,260.)+.3*pow(toward,2500.));
  // Rain and lake fog lie in front of it and close the gap to the horizon.
  float veil=mist>.02 ? exp(-max(ray.y,0.)*1.9/mist)*smoothstep(0.,.2,mist) : 0.;
  cover*=1.-mist;
  if(kind<1.5) {
    float all=1.-(1.-cover)*(1.-veil);
    color=mix(color,fogColor,veil/max(all,.001));
    cover=all;
  } else {
    color=mix(color,fogColor,veil);
    cover*=1.-veil;
  }
  if(cover<.004) discard;
  color+=(hash(gl_FragCoord.xy)+hash(gl_FragCoord.xy+13.7)-1.)/255.;
  gl_FragColor=vec4(max(color,0.),cover);
}`;

export function makeCeiling(scene) {
  const out = {position:[],normal:[],part:[],index:[]};
  turn(out,0,[[0,HEIGHT],[RADIUS,HEIGHT]],96);
  turn(out,1,[[RADIUS,HEIGHT],[RADIUS,-30]],96);
  // The pillars stand in six groups of their own, so that those behind the camera are not drawn.
  const groups = [out,...Array.from({length:6},() => ({position:[],normal:[],part:[],index:[]}))];
  for (let i=0;i<PILLARS;i++) {
    const a = (i+.5)*2*Math.PI/PILLARS;
    turn(groups[1+Math.floor(i*6/PILLARS)],2,shaft,8,(RADIUS-60)*Math.cos(a),(RADIUS-60)*Math.sin(a));
  }
  const uniforms = {tone:{value:new T.Color()},glow:{value:new T.Color()},light:{value:new T.Vector3()},
    fogColor:{value:new T.Color()},open:{value:new T.Color()},noon:{value:0},night:{value:0},shine:{value:0},mist:{value:0}};
  const material = new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,transparent:true,depthWrite:false});
  // main.js sets PHONE_DETAIL on every material with this mark.
  material.userData.ground = true;
  groups.forEach(({position,normal,part,index},i) => {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
    geometry.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
    geometry.setAttribute('part',new T.Float32BufferAttribute(part,1));
    geometry.setIndex(index);
    const mesh = new T.Mesh(geometry,material);
    mesh.name = i ? 'Pillars' : 'Ceiling';
    onlyInView(T,mesh,i ? {parts:PILLARS/6} : {ring:true}); // a group is four pillars, one after another
    mesh.renderOrder = i ? -49.9 : -50; // after the sky and its stars, before the lake
    scene.add(mesh);
  });
  const day = new T.Color(.43,.515,.60), dusk = new T.Color(.165,.105,.09), dark = new T.Color(.42,.42,.46), mix = new T.Color();
  // `lighting` is AincradSky.lighting: the underside is a fixed share of the sky's own horizon colour.
  return (lighting,density) => {
    const {sunDir,keyDir,keyColor,keyIntensity,fogColor} = lighting;
    const noon = uniforms.noon.value = T.MathUtils.smoothstep(sunDir.y,.04,.36);
    mix.copy(dusk).lerp(day,noon).lerp(dark,lighting.night);
    uniforms.open.value.setRGB(.17,.46,.95).multiplyScalar(fogColor.b);
    uniforms.tone.value.copy(fogColor).multiply(mix);
    uniforms.glow.value.copy(keyColor).multiplyScalar(keyIntensity*.12);
    uniforms.fogColor.value.copy(fogColor);
    uniforms.light.value.copy(keyDir);
    uniforms.night.value = lighting.night;
    uniforms.shine.value = Math.min(1,keyIntensity*4);
    uniforms.mist.value = T.MathUtils.clamp((density-.0003)/.0337,0,1);
  };
}
