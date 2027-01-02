// Floor 001 daylight and lens. Ported from the Floor 041 coast light, with one
// setting per mood. aincrad-lighting.js stays as it is because six floors share it.
import * as THREE from 'three';

// Strong key, low fill. The shared sky owns the direction and colour of the sun and
// moon, so key and fill only scale its intensities. air and glow are linear colours of
// the haze away from and toward the sun, haze its extinction per metre.
const moods = {
  afternoon: { key: 1.66, fill: 1.15, env: .52, exposure: 1.22, haze: .0016, air: [.34,.46,.60], glow: [1.12,.95,.72], clouds: .36, shafts: .16, lamps: .22, split: 1, bloom: .07 },
  dawn: { key: 1.9, fill: 1.15, env: .40, exposure: 1.30, haze: .0028, air: [.42,.37,.46], glow: [1.30,.80,.50], clouds: 0, shafts: .32, lamps: .5, split: .6, bloom: .12 },
  dusk: { key: 1.9, fill: 1.2, env: .40, exposure: 1.30, haze: .0025, air: [.26,.19,.33], glow: [1.05,.50,.30], clouds: 0, shafts: .30, lamps: 1, split: .3, bloom: .18 },
  night: { key: 1.9, fill: 1.15, env: .22, exposure: 1.50, haze: .0026, air: [.018,.030,.066], glow: [.05,.075,.14], clouds: 0, shafts: 0, lamps: 1.25, split: 0, bloom: .20 },
  warning: { key: 1.35, fill: .75, env: .14, exposure: 1.08, haze: .0046, air: [.20,.018,.032], glow: [.62,.05,.06], clouds: 0, shafts: .16, lamps: .8, split: 0, bloom: .20 }
};
const lerp = THREE.MathUtils.lerp, smoothstep = THREE.MathUtils.smoothstep;

export const LAMPS = 18;

export function createTownLight(renderer, camera, time) {
  if (!renderer.capabilities.isWebGL2) return null;
  // Eight bits clip the sunlit paving before the highlight curve can reach it.
  const hdr = renderer.extensions.has('EXT_color_buffer_float');
  const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const gl = renderer.getContext();
  const available = hdr ? gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)?.[0] ?? 0
    : renderer.capabilities.maxSamples;
  const surface = new THREE.WebGLRenderTarget(2, 2, { type, samples: Math.min(available, 4) });
  surface.depthTexture = new THREE.DepthTexture(2, 2, THREE.UnsignedIntType);
  const bright = new THREE.WebGLRenderTarget(2, 2, { type, depthBuffer: false });
  const glow = bright.clone();

  const u = {
    picture: { value: surface.texture }, depth: { value: surface.depthTexture },
    bright: { value: bright.texture }, glow: { value: glow.texture },
    texel: { value: new THREE.Vector2() }, stretch: { value: new THREE.Vector2() },
    frustum: { value: new THREE.Vector2(camera.near, camera.far) },
    eyeToWorld: { value: camera.matrixWorld }, sun: { value: new THREE.Vector3(0, 1, 0) },
    sunSpot: { value: new THREE.Vector3() }, air: { value: new THREE.Color() }, airGlow: { value: new THREE.Color() },
    exposure: { value: 1 }, haze: { value: 0 }, clouds: { value: 0 }, shafts: { value: 0 }, bloom: { value: .1 },
    split: { value: 1 }, warning: { value: 0 }, night: { value: 0 }, lampLevel: { value: 0 }, time,
    lamps: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) }
  };
  const eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.PlaneGeometry(2, 2);
  const materials = [];
  function pass(uniforms, fragmentShader) {
    const mat = new THREE.ShaderMaterial({
      uniforms, defines: hdr ? { TOWN_HDR: 1 } : {}, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: 'varying vec2 coord;\n' + fragmentShader
    });
    materials.push(mat);
    const mesh = new THREE.Mesh(quad, mat);
    mesh.frustumCulled = false;
    return new THREE.Scene().add(mesh);
  }

  // Highlights in rgb, open sky near the sun in alpha for the light shafts.
  const extract = pass(u, `
    uniform sampler2D picture, depth;
    uniform vec2 texel, frustum;
    uniform vec3 sunSpot;
    void main(){
      vec3 light=vec3(0.);
      for(int i=0;i<4;i++){
        vec3 c=texture2D(picture,coord+texel*(vec2(i%2,i/2)*2.-1.)).rgb;
        float l=dot(c,vec3(.32,.52,.16));
        #ifdef TOWN_HDR
        light+=min(c,vec3(6.))*smoothstep(1.05,1.9,l);
        #else
        light+=c*smoothstep(.70,.98,l);
        #endif
      }
      float d=texture2D(depth,coord).r;
      float z=frustum.x*frustum.y/(frustum.y+d*(frustum.x-frustum.y));
      vec2 away=(coord-sunSpot.xy)*vec2(texel.y/texel.x,1.);
      gl_FragColor=vec4(light*.25,smoothstep(380.,430.,z)*exp(-dot(away,away)*5.));
    }`);

  const blur = pass(u, `
    uniform sampler2D bright;
    uniform vec2 texel;
    uniform vec3 sunSpot;
    uniform float shafts;
    void main(){
      vec3 light=texture2D(bright,coord).rgb*2.;
      for(int j=0;j<10;j++){
        float a=float(j)*2.39996;
        light+=texture2D(bright,coord+vec2(cos(a),sin(a))*texel*(4.+float(j)*1.65)).rgb;
      }
      float beam=0.;
      if(sunSpot.z*shafts>0.){
        vec2 stride=(sunSpot.xy-coord)*.86/20.;
        vec2 at=coord+stride*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583))));
        for(int j=0;j<20;j++){ beam+=texture2D(bright,at).a*(1.-float(j)*.035); at+=stride; }
      }
      gl_FragColor=vec4(light/12.,beam/20.*sunSpot.z);
    }`);

  const develop = pass(u, `
    uniform sampler2D picture, depth, glow;
    uniform vec2 texel, stretch, frustum;
    uniform mat4 eyeToWorld;
    uniform vec3 sun, air, airGlow;
    uniform float exposure, haze, clouds, shafts, bloom, split, warning, night, lampLevel, time;
    uniform vec4 lamps[${LAMPS}];
    float zAt(vec2 uv){
      float d=textureLod(depth,uv,0.).r;
      return frustum.x*frustum.y/(frustum.y+d*(frustum.x-frustum.y));
    }
    vec3 eyeAt(vec2 uv){return vec3((uv-.5)*stretch,-1.)*zAt(uv);}
    vec3 slope(vec3 p,vec2 delta){
      vec3 a=eyeAt(coord+delta)-p, b=p-eyeAt(coord-delta);
      return abs(a.z)<abs(b.z)?a:b;
    }
    float contact(vec3 p){
      const float reach=190.;
      if(-p.z>reach) return 1.;
      vec3 n=normalize(cross(slope(p,vec2(texel.x,0.)),slope(p,vec2(0.,texel.y))));
      float r=clamp(-p.z*.079,.21,1.96)+smoothstep(35.,190.,-p.z)*3.;
      float occlusion=0.;
      float turn=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583))))*6.283;
      vec2 dir=vec2(cos(turn),sin(turn));
      for(int i=0;i<14;i++){
        float s=(float(i)+1.)/14.;
        vec3 d=eyeAt(coord+dir*(.057+s*s*.943)*r/(-p.z*stretch))-p;
        float dist=max(.00001,length(d));
        occlusion+=max(0.,dot(n,d)/dist-.106)*(1.-smoothstep(0.,r,dist));
        dir=mat2(-.73739,.67549,-.67549,-.73739)*dir;
      }
      return 1.-min(.62,occlusion*.17)*(1.-smoothstep(.47*reach,reach,-p.z));
    }
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){
      vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);
    }
    // Integrate an exponential air layer between the eye and the receiver.
    vec3 atmosphere(vec3 light,vec3 path,float altitude){
      float distanceM=max(length(path),.01), delta=path.y/62.;
      float density=exp(-altitude/62.)*(abs(delta)<.001 ? 1. : (1.-exp(-delta))/delta);
      float downward=smoothstep(.12,.85,-path.y/distanceM);
      float range=max(0.,distanceM-24.)*smoothstep(24.,100.,distanceM);
      float forward=pow(max(0.,dot(path/distanceM,sun)),6.);
      float optical=haze*range*clamp(density,0.,1.35)*mix(1.,.24,downward)*(1.+.65*forward);
      return mix(light,mix(air,airGlow,forward),1.-exp(-optical));
    }
    void main(){
      vec3 c=texture2D(picture,coord).rgb;
      vec4 lens=texture2D(glow,coord);
      vec3 p=eyeAt(coord);
      if(-p.z<430.){
        float ao=contact(p);
        c*=mix(vec3(.92,.95,1.),vec3(1.),ao)*ao;
        vec3 world=(eyeToWorld*vec4(p,1.)).xyz;
        if(clouds>0.){
          vec2 uv=(world.xz-world.y*sun.xz/max(sun.y,.12))/58.+vec2(time*.012,time*.005);
          float cover=smoothstep(.50,.72,noise(uv)*.68+noise(uv*2.3+7.)*.32);
          float lit=smoothstep(.018,.23,dot(c,vec3(.2126,.7152,.0722)));
          c*=1.-cover*clouds*lit*vec3(1.,.94,.83);
        }
        // Light pools under the lanterns. The surface colour is already in c.
        if(lampLevel>0.){
          float reachLamp=0.;
          for(int i=0;i<${LAMPS};i++){
            vec3 d=world-lamps[i].xyz;
            float d2=dot(d,d);
            if(d2<169.) reachLamp+=lamps[i].w/(1.+d2*.16)*(1.-smoothstep(5.,13.,sqrt(d2)));
          }
          c+=(c+.004)*vec3(1.,.56,.22)*reachLamp*lampLevel;
        }
        // The haze stops at the open door of the great hall.
        vec3 path=mat3(eyeToWorld)*p;
        if(world.z<-35. && world.z>-73. && abs(world.x)<16.5 && world.y<20.){
          // Eyes adapt to the dark iron, and the engraved names keep their contrast.
          c+=c*2.2/(1.+14.*dot(c,vec3(.2126,.7152,.0722)));
          path*=clamp((eyeToWorld[3].z+34.)/max(eyeToWorld[3].z-world.z,.01),0.,1.);
        }
        c=atmosphere(c,path,eyeToWorld[3].y);
      }
      c+=airGlow*lens.a*shafts;
      c*=exposure;
      #ifdef TOWN_HDR
      c=max(vec3(0.),c+lens.rgb*bloom)*.80;
      #else
      c=c*.90+lens.rgb*bloom*1.5;
      #endif
      c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
      // Cool the shadows and warm the lights, leaving black and white alone.
      float luma=dot(c,vec3(.2126,.7152,.0722));
      vec3 tint=mix(vec3(-.013,.002,.019),vec3(.024,.006,-.021),smoothstep(.08,.68,luma));
      float mid=4.*luma*(1.-luma);
      c=clamp(c+split*mid*(.5*tint+.075*(c-vec3(luma))),0.,1.);
      c=pow(c,vec3(.45455));
      c=mix(c,c*c*(3.-2.*c),.24);
      c+=mix(vec3(.009,.012,.022),vec3(.030,.004,.008),warning)*(1.-c);
      // Colour vision fades in moonlight. Keep it where a lamp reaches.
      if(night>0.){
        float seen=dot(c,vec3(.2126,.7152,.0722));
        float warm=max(smoothstep(.20,.58,max(c.r,max(c.g,c.b))),smoothstep(.03,.13,c.r-c.b));
        c=mix(c,seen*vec3(.70,1.,1.38),.62*night*(1.-warm));
      }
      vec2 r=coord-.5;
      c*=1.03-mix(.34,.52,warning)*dot(r,r);
      gl_FragColor=vec4(c,1.);
    }`);

  const ratio = { key: 1, fill: 1, env: 1 };
  const size = new THREE.Vector2(), ahead = new THREE.Vector3();
  return {
    lamps: u.lamps.value,
    // Blend by the height of the sun, then toward night. Returns the light ratios.
    setSky({ mood, night, warning, sun, fog, snow, preset }) {
      const low = mood === 'dawn' || mood === 'dusk' ? 1 : 0;
      const from = moods.afternoon, to = moods[low ? mood : 'dusk'];
      const evening = warning ? 0 : low * (preset ? 1 : 1 - smoothstep(sun.y, .10, .24)), dark = warning ? 0 : night;
      const mix = name => warning ? moods.warning[name] : lerp(lerp(from[name], to[name], evening), moods.night[name], dark);
      const tint = (target, name) => {
        const at = i => warning ? moods.warning[name][i] : lerp(lerp(from[name][i], to[name][i], evening), moods.night[name][i], dark);
        target.setRGB(at(0), at(1), at(2));
      };
      for (const name of ['exposure', 'haze', 'clouds', 'shafts', 'bloom', 'split']) u[name].value = mix(name);
      // Snow already fills the frame with light.
      if (snow) u.exposure.value *= lerp(.84, 1, dark);
      u.lampLevel.value = mix('lamps');
      u.warning.value = warning ? 1 : 0;
      u.night.value = dark;
      tint(u.air.value, 'air');
      tint(u.airGlow.value, 'glow');
      if (!warning) u.air.value.lerp(fog, .35 + .35 * Math.max(evening, dark));
      u.sun.value.copy(sun);
      ratio.key = mix('key'); ratio.fill = mix('fill'); ratio.env = mix('env');
      return ratio;
    },
    surface,
    render(scene) {
      renderer.getDrawingBufferSize(size);
      const { x: w, y: h } = size;
      if (surface.width !== w || surface.height !== h) {
        surface.setSize(w, h);
        bright.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
        glow.setSize(bright.width, bright.height);
        u.texel.value.set(1 / w, 1 / h);
      }
      u.stretch.value.set(2 / camera.projectionMatrix.elements[0], 2 / camera.projectionMatrix.elements[5]);
      camera.updateMatrixWorld();
      // Fade the shafts out before the sun leaves the frame.
      const facing = camera.getWorldDirection(ahead).dot(u.sun.value);
      ahead.copy(u.sun.value).multiplyScalar(400).add(camera.position).project(camera);
      const edge = Math.max(Math.abs(ahead.x), Math.abs(ahead.y));
      u.sunSpot.value.set(ahead.x * .5 + .5, ahead.y * .5 + .5,
        facing > 0 ? 1 - THREE.MathUtils.smoothstep(edge, 1, 1.7) : 0);

      const tone = renderer.toneMapping;
      try {
        renderer.toneMapping = THREE.NoToneMapping;
        renderer.setRenderTarget(surface);
        renderer.render(scene, camera);
        renderer.setRenderTarget(bright);
        renderer.render(extract, eye);
        renderer.setRenderTarget(glow);
        renderer.render(blur, eye);
        renderer.setRenderTarget(null);
        renderer.render(develop, eye);
      } finally {
        // The caller falls back to drawing straight to the screen.
        renderer.setRenderTarget(null);
        renderer.toneMapping = tone;
      }
    },
    dispose() {
      for (const target of [surface, bright, glow]) target.dispose();
      for (const mat of materials) mat.dispose();
      quad.dispose();
    }
  };
}
