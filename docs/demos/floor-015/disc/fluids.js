// 場景水體：滷水池（半透明、鹽殼斑、漣漪）與落水（捲動條紋）。噴泉、水槽、階梯鹽田與崖頂瀑布共用。
// ai_assisted: true · human_reviewed: true
import * as THREE from 'three';
import { applyAir } from './air.js';
import { FALL_GLSL } from './cataract.js';
import { atlasSize, span, traceOutlets } from './brine.js';
import { waveTexture } from './water.js';
let shared = null; const wv = () => (shared ??= waveTexture(256, 11));
const VTX = (s, extra = '') => s.replace('#include <common>', '#include <common>\nattribute vec4 aTint; varying vec3 vP; varying vec3 vCol; varying vec2 vU;').replace('#include <project_vertex>', /* glsl */`{ vec4 kp = vec4(transformed, 1.0);
#ifdef USE_BATCHING
  kp = batchingMatrix * kp;
#endif
#ifdef USE_INSTANCING
  kp = instanceMatrix * kp;
#endif
  vP = (modelMatrix * kp).xyz; } vCol = aTint.rgb * 2.0; vU = uv * 64.0 - 32.0; ${extra}
#include <project_vertex>`);
/** 滷水池面。頂點色＝水色；uSaltK 控制浮鹽殼 */
export function createPoolMaterial(kitU, { salt = 1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.07, metalness: 0, transparent: true, depthWrite: false }); m.name = 'disc-pool';
  let field, basis;
  if (salt) {
    field=new THREE.DataTexture(new Uint8Array(atlasSize**2*4),atlasSize,atlasSize);
    field.minFilter=field.magFilter=THREE.LinearFilter;
    field.needsUpdate=true;
    basis=new THREE.Vector4(0,0,1,0);
    m.userData.chart=(outlets,[x,,z,yaw])=>{
      traceOutlets(field.image.data,outlets);
      basis.set(x,z,Math.cos(yaw),Math.sin(yaw));
      field.needsUpdate=true;
    };
    m.addEventListener('dispose',()=>field.dispose());
  }
  m.onBeforeCompile = (s) => {
    if (salt) Object.assign(s.uniforms,{uOutlet:{value:field},uBasin:{value:basis}});
    Object.assign(s.uniforms, { uWv: { value: wv() }, uTime: kitU.uTime, uSaltK: { value: salt } }); applyAir(s, 'vP'); s.vertexShader = VTX(s.vertexShader);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uWv; uniform float uTime, uSaltK; varying vec3 vP; varying vec3 vCol; varying vec2 vU; vec3 pN; float pS; uniform sampler2D uOutlet; uniform vec4 uBasin;')
      .replace('#include <color_fragment>', '').replace('#include <map_fragment>', /* glsl */`{ vec2 w = vP.xz; vec4 a = texture2D(uWv, w * 0.13 + uTime * vec2(0.012, 0.009)), b = texture2D(uWv, w * 0.37 - uTime * vec2(0.021, 0.013)); vec2 q = (a.rg + b.rg - 1.0) * 0.16; pN = normalize(vec3(q.x, 1.0, q.y));
        float n = texture2D(uWv, w * 0.021 + 0.3).b * 0.55 + texture2D(uWv, w * 0.083 + 0.7).b * 0.3 + texture2D(uWv, w * 0.31).b * 0.15; pS = smoothstep(0.55, 0.66, n) * uSaltK; float rim = smoothstep(0.42, 0.56, n) * uSaltK; vec3 deep = vCol * vec3(0.24, 0.38, 0.36), shal = vCol * vec3(0.62, 0.68, 0.64);
        // 沉積帶邊緣先結出薄鹽，再過渡到乾白鹽殼。噴泉仍用清水。
        float crust = smoothstep(0.49, 0.53, n) * (1.0 - smoothstep(0.53, 0.55, n)) * uSaltK;
        vec3 brine = mix(deep, shal, rim) * mix(vec3(1.0), vec3(0.14, 0.58, 0.69), uSaltK);
        // The thermal basins vary by elevation. Ripple highlights stop at the salt crust.
        float bed = .5+.5*sin(vP.y*1.17);
        vec3 dye = mix(vec3(.56,.77,1.12),vec3(.69,1.09,.91),bed);
        float glint = smoothstep(.55,.79,a.b*.52+b.b*.48);
        brine *= mix(vec3(1.),dye*(.81+.29*glint),uSaltK);
        float wash=0.;
        ${salt ? /* glsl */`
        vec2 offset=w-uBasin.xy;
        vec2 coord=vec2(dot(offset,vec2(uBasin.z,-uBasin.w)),dot(offset,uBasin.wz))/${span}.0+.5;
        vec4 local=texture2D(uOutlet,coord);
        float distanceToLip=local.g*(255./32.);
        float swell=local.r*(1.-smoothstep(.65,2.4,abs(local.b*63.75-vP.y)));
        float pulse=sin(distanceToLip*7.5-uTime*5.2+a.b*1.6);
        float decay=1.-smoothstep(25.,95.,distance(vP,cameraPosition));
        wash=smoothstep(.38,.92,swell+.14*(a.b+b.b-1.))*swell;
        pS*=1.-smoothstep(.03,.55,swell);
        pN=normalize(pN+vec3(a.g-.5,0.,b.r-.5)*swell*(.47+.24*pulse));
        float caustic=1.-smoothstep(.018,.15,abs(a.b-b.b+.13*(a.g-.5)));
        brine*=vec3(1.04,.94,.907)*(.96+decay*.19*caustic+.10*swell*pulse);
        brine=mix(brine,vec3(.63,.86,.82),wash*(.65+.25*local.a));
        crust*=1.-swell;
        ` : ''}
        diffuseColor.rgb = mix(brine, vec3(0.78, 0.77, 0.74), max(pS * 0.90, crust * 0.52));
        diffuseColor.a = mix(mix(0.66, 0.60, rim) + 0.25 * uSaltK, 0.90, pS); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.07, 0.6, pS);').replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(mix(pN, vec3(0.0, 1.0, 0.0), pS), 0.0)).xyz);');
  }; m.customProgramCacheKey = () => `f015-disc-pool-3-${salt}`; return m;
}
/** 落水：uv.y 為沿流向的公尺數 */
export function createFallMaterial(kitU) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide }); m.name = 'disc-fall';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uWv: { value: wv() }, uTime: kitU.uTime }); applyAir(s, 'vP');
    s.vertexShader = 'attribute vec4 aKit; varying vec4 vCourse;\n'+VTX(s.vertexShader,'vCourse=aKit;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uWv; uniform float uTime; varying vec3 vP; varying vec3 vCol; varying vec2 vU; varying vec4 vCourse; vec2 sprayN; ' + FALL_GLSL).replace('#include <color_fragment>', '')
      .replace('#include <map_fragment>', /* glsl */`{
        // The unwrap runs downstream. Integrate travel time along each drop,
        // with slower, constant travel on the shallow timber flumes.
        float run=max(.25,vCourse.y*.25);
        float t=vCourse.x/255.;
        float width=max(.12,vCourse.z/40.);
        float chute=step(1.5,vCourse.w);
        float timeOfFlight=(sqrt(2.25+19.62*t*run)-1.5)/9.81;
        float travel=mix(timeOfFlight,vU.y*.56,chute)-uTime;
        float side=abs(vU.x)/width;
        float edge=smoothstep(.68,1.02,side);
        float impact=smoothstep(.73,1.,t)*(1.-chute);
        vec2 uv=vec2(vU.x,travel);
        vec4 stream=texture2D(uWv,uv*vec2(.42,.33));
        vec4 beads=texture2D(uWv,uv*vec2(1.13,.76)+.061*stream.rg);
        float strand=sin(uv.x*28.+2.8*stream.b+beads.g*1.4+travel*.9);
        float ribbon=smoothstep(.27,.78,.60*stream.b+.34*beads.b+.11*strand);
        float lace=smoothstep(.38,.83,beads.b+.24*stream.r);
        float air=clamp(.16+.36*ribbon+.26*edge+.34*impact-.22*chute,0.,1.);
        vec3 clear=mix(vec3(.073,.28,.32),vec3(.21,.52,.49),stream.g);
        vec3 foam=mix(vec3(.54,.73,.74),vec3(.94,.98,.96),lace);
        diffuseColor.rgb=mix(clear,foam,air)*mix(vec3(1.),vCol,.18);
        diffuseColor.rgb*=vec3(.79,.89,.97)*(.88+.12*ribbon);
        diffuseColor.a=clamp(.29+.4*air+.18*lace+.16*impact-.32*edge*(1.-lace)+.08*strand,.2,.98);
        // 騰空的水柱與河流瀑布共用同一套水團；木槽裡的緩流維持原樣
        if (chute < .5) {
          vec3 c=cataract(uWv,vU.x*1.5+width*3.7,t*run,travel*1.15);
          float dens=c.x+c.y*.42+.14*(1.-t), body=1.-side;
          float white=smoothstep(.31,1.08,c.x*.95+c.y*.42+t*.16);
          // Break up the dense curtain using the flow samples already in registers.
          float gaps = (1.-impact) * (1.-ribbon) * (1.-.6*lace);
          white *= 1.-.46*gaps;
          vec3 water=mix(vec3(.11,.20,.21),vec3(.50,.56,.57),white);
          diffuseColor.rgb=mix(vec3(.10,.22,.22),water,smoothstep(0.,.18,t+(c.x-.5)*.12));
          diffuseColor.a=smoothstep(.0,.5,body+(c.x-.5)*.95)*mix(.21,.92,smoothstep(.36,.65,dens))*(1.-.29*gaps);
          stream=vec4(.5+(c.x-.5)*.5,.5,0.,0.); beads=stream;
        }
        sprayN=(stream.rg+beads.gr-1.)*(.15+impact*.34);
      }`)
      .replace('#include <normal_fragment_maps>', `
        vec3 upFlow=mat3(viewMatrix)*vec3(0.,1.,0.);
        vec3 across=cross(normal,upFlow);
        normal=normalize(normal+across*sprayN.x+upFlow*(.18+sprayN.y));`);
  }; m.customProgramCacheKey = () => 'f015-disc-fall-8'; return m;
}

// One near-only point batch for every receiving pan. Ballistic arcs and
// phase offsets are deterministic and require no per-frame buffer writes.
export function outletSpray(contacts,time) {
  if (!contacts.length) return null;
  const positions=[], kinetics=[];
  let seed=3853;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(const {centre:[x,y,z],width} of contacts) {
    for(let n=0;n<48;n++) {
      const theta=random()*2*Math.PI, speed=.46+random()*1.62;
      const spread=Math.sqrt(random())*Math.min(.66,width*.6);
      const c=Math.cos(theta),s=Math.sin(theta);
      positions.push(x+c*spread,y+.018,z+s*spread);
      kinetics.push(c*speed,1.25+random()*1.85,s*speed,random());
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('drift',new THREE.Float32BufferAttribute(kinetics,4));
  g.computeBoundingSphere();
  g.boundingSphere.radius+=2;
  const m=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{clock:time,screen:{value:720}},
    vertexShader: /* glsl */`
      attribute vec4 drift;
      uniform float clock,screen;
      varying float opacity;
      void main() {
        float life=2.*drift.y/9.81;
        float age=fract(clock/life+drift.w);
        float t=life*age;
        vec3 pos=position+drift.xyz*t;
        pos.y-=4.905*t*t;
        vec4 p=modelViewMatrix*vec4(pos,1.);
        gl_Position=projectionMatrix*p;
        float distanceToEye=length(p.xyz);
        opacity=(1.-smoothstep(12.,44.,distanceToEye))*sin(age*3.14159);
        gl_PointSize=clamp(screen*projectionMatrix[1][1]*(.007+.014*drift.w)/max(1.,-p.z),1.,8.);
      }`,
    fragmentShader: /* glsl */`
      varying float opacity;
      void main() {
        vec2 q=gl_PointCoord-.5;
        float mask=1.-smoothstep(.01,.25,dot(q,q));
        gl_FragColor=vec4(.78,.95,1.,.73*mask*opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const points=new THREE.Points(g,m);
  points.name='disc-saltworks-spray';
  points.renderOrder=4;
  return points;
}
