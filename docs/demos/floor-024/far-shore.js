// Hills on the far side of the lake and a few tree islets, two draws.
// The hills are three painted curtains beyond every place and route of map.yaml, which reach 3290 m.
// They sink to a low bank in the north, where the stairs to floor 25 stand. The painting starts and ends there.
import * as T from 'three';
import { onlyInView } from './in-view.js';
import { noiseCode } from './ceiling.js';

// Radius and share of the haze, from the farthest to the nearest.
const ranges = [[3790,.66],[3600,.46],[3410,.24]];
// Map metres (x east, y north) and width. Open water only: clear of every zone and route.
const islets = [[-1950,620,160],[-2450,-380,230],[-1280,-1650,150],[-2100,-1500,200],[260,-2050,190],[1500,-1380,160],
  [2350,-640,230],[2650,260,160],[-1500,1500,180],[-2350,1650,240],[1150,-2500,230],[2500,2050,200]];

const vertexShader = `
attribute vec4 spot;
varying vec3 at;
varying vec4 what;
void main() {
  at=position; what=spot;
  // Islets turn to the viewer around their own axis.
  if(spot.w>0.) {
    vec2 away=normalize(position.xz-cameraPosition.xz);
    at.xz+=vec2(-away.y,away.x)*spot.x*spot.w;
  }
  gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
}`;

const fragmentShader = noiseCode+`
varying vec3 at;
varying vec4 what;
uniform vec3 light, sun, sky, haze, fogColor;
uniform float mist;
float blob(vec2 p,vec2 c,vec2 s) { p=(p-c)/s; return (1.-length(p))*min(s.x,s.y); }
void main() {
  vec3 ray=at-cameraPosition;
  float away=length(ray), pixel=max(fwidth(at.y),.001);
  // Below the lake level the same picture hangs upside down, seen where the water turns clear at the horizon.
  float y=abs(at.y), cover, hazy;
  vec3 color;
  if(what.w<=0.) {
    float u=what.x, far=what.y, seed=what.z;
    float north=1.-smoothstep(.966,.9985,-at.z/length(at.xz));
    float top=6.+mix(64.,178.,far)*north*(.34+.62*noise(vec2(u/760.,seed))+.34*noise(vec2(u/250.,seed+4.)));
    float ridge=top+north*(9.*noise(vec2(u/74.,seed+8.))+6.5*noise(vec2(u/13.,seed+11.)));
    cover=clamp((ridge-y)/pixel+.5,0.,1.);
    // Spurs and hollows: the painted slope turns left and right around a noise field.
    vec2 q=vec2(u/150.+y/95.,y/120.+seed);
    float spur=noise(q), turned=noise(q+vec2(.16,0.))-spur;
    float steep=y/max(top,1.);
    float wood=smoothstep(.42,.60,noise(vec2(u/95.,y/34.+seed+20.))*.65+noise(vec2(u/21.,y/13.+seed))*.35+.22*(.55-steep));
    float cliff=smoothstep(.71,.79,noise(vec2(u/120.,y/55.+seed+40.))+.10*steep)*(1.-.7*wood);
    color=mix(vec3(.30,.47,.13),vec3(.075,.19,.075),wood);
    color=mix(color,vec3(.50,.42,.28)*(.72+.5*noise(vec2(u/8.,y/26.))),cliff);
    color*=.74+.42*spur+.20*noise(vec2(u/11.,y/7.));
    vec2 inward=-normalize(at.xz), side=vec2(-inward.y,inward.x);
    vec3 n=normalize(vec3(inward.x+side.x*turned*9.,.95,inward.y+side.y*turned*9.));
    color*=sky+sun*max(dot(n,light),0.);
    hazy=mix(mix(.06,.74,far),1.,.38*exp(-y/26.));
  } else {
    // One or two round crowns over a low bank of grass.
    float x=what.x*what.w, w=what.w, k=what.z;
    float rough=.030*w*(noise(vec2(x,y)/(.055*w)+k*9.)-.5);
    float crown=max(blob(vec2(x,y),vec2(.06*w*k,.34*w),vec2(.19,.135)*w),
      max(blob(vec2(x,y),vec2(-.13*w,.27*w),vec2(.13,.09)*w),blob(vec2(x,y),vec2(.17*w,.25*w),vec2(.11,.08)*w)))+rough;
    float trunk=min(.018*w+.02*w*smoothstep(.12*w,.0,y)-abs(x-.02*w*k),.3*w-y);
    float bank=.055*w*(1.-pow(abs(x)/(.48*w),2.5))+.5*rough-y;
    float shape=max(max(crown,trunk),bank);
    cover=clamp(shape/pixel+.5,0.,1.);
    color=mix(vec3(.09,.055,.035),mix(vec3(.28,.45,.13),vec3(.10,.25,.075),step(bank,crown)),step(trunk,max(crown,bank)));
    vec2 inward=-normalize(ray.xz);
    vec3 n=normalize(vec3(inward.x-inward.y*x/w*3.,.5+3.*(y/w-.26),inward.y+inward.x*x/w*3.));
    color*=sky+sun*max(dot(n,light),0.);
    hazy=.62*(1.-exp(-away/4200.));
  }
  color=mix(color,haze,hazy);
  if(at.y<0.) { color*=.72; cover*=.75*exp(at.y/90.); }
  color=mix(color,fogColor,min(1.,2.*mist));
  cover*=pow(1.-mist,2.2);
  if(cover<.004) discard;
  color+=(hash(gl_FragCoord.xy)+hash(gl_FragCoord.xy+13.7)-1.)/255.;
  gl_FragColor=vec4(max(color,0.),cover);
}`;

export function makeFarShore(scene) {
  const position = [], spot = [], index = [];
  function strip(points, low, high) {
    const first = position.length/3;
    for (const [x,z,...rest] of points) for (const y of [low,high]) {
      position.push(x,y,z);
      spot.push(...rest);
    }
    for (let i=0;i<points.length-1;i++) {
      const a = first+2*i;
      index.push(a,a+1,a+3,a,a+3,a+2);
    }
  }
  ranges.forEach(([r,far],k) => strip(Array.from({length:193},(_,i) => {
    const a = i*Math.PI/96-Math.PI/2;
    return [r*Math.cos(a),r*Math.sin(a),r*a,far,k*37.3,0];
  }),-60,250));
  const round = index.length;
  islets.forEach(([x,y,w],i) => strip([-.5,.5].map(side => [x,-y,side,0,i%2 ? 1 : -1,w]),-.25*w,.55*w));
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geometry.setAttribute('spot',new T.Float32BufferAttribute(spot,4));
  geometry.setIndex(index.slice(0,round));
  const color = () => ({value:new T.Color()});
  const uniforms = {light:{value:new T.Vector3()},sun:color(),sky:color(),haze:color(),fogColor:color(),mist:{value:0}};
  const mesh = new T.Mesh(geometry,new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,
    transparent:true,depthWrite:false,side:T.DoubleSide}));
  mesh.name = 'Far shore';
  mesh.frustumCulled = false;
  mesh.renderOrder = -40; // over the pillars' feet, under the lake
  onlyInView(T,mesh,{ring:true});
  // The islets stand in front of every hill, so they are drawn after all of them.
  const islands = new T.Mesh(geometry.clone().setIndex(index.slice(round)),mesh.material);
  islands.name = 'Far islets';
  islands.frustumCulled = false;
  islands.renderOrder = -39.9;
  scene.add(mesh,islands);
  const day = new T.Color(.40,.56,.74), dusk = new T.Color(.40,.20,.16), dark = new T.Color(.62,.64,.70);
  return (lighting,density) => {
    const {sunDir,keyDir,keyColor,keyIntensity,hemiSky,fogColor,night} = lighting;
    uniforms.light.value.copy(keyDir);
    uniforms.sun.value.copy(keyColor).multiplyScalar(keyIntensity*.42);
    uniforms.sky.value.copy(hemiSky).multiplyScalar(.62);
    uniforms.haze.value.copy(dusk).lerp(day,T.MathUtils.smoothstep(sunDir.y,.04,.36)).lerp(dark,night).multiply(fogColor);
    uniforms.fogColor.value.copy(fogColor);
    uniforms.mist.value = T.MathUtils.clamp((density-.0003)/.0337,0,1);
  };
}
