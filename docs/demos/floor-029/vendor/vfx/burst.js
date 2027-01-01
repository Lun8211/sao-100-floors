/*! 取自 00GameDevs VFX Library，commit 43f679ec2d98a37c4ede64426d8ac6e55c3757fb
https://github.com/00vchannel/00GameDevs-VFX-Library
內容：Shattering Frostburst（ice-shatter）、Dust-Raising Shockwave（shockwave）、Weapon Smear（weapon-smear）。
修改：只刪除這三個特效用不到的分支，畫面與原版逐像素相同。使用方式見 js/strike.js。

MIT License

Copyright (c) 2026 00GameDevs (@00vchannel)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
import * as three from "three";
function createBaseEffect(spec, options = {}) {
  const variant = spec.variant, quantityDefault = {
    "0:3": 3,
    "1:1": 4,
    "1:3": 6,
    "3:1": 12,
    "3:3": 9,
    "3:4": 5,
    "2:4": 9,
    "2:5": 3,
    "2:6": 4,
    "2:7": 3,
    "3:7": 10,
    "2:8": 7,
    "3:8": 13,
    "7:0": 7,
    "7:1": 4,
    "1:5": 9,
    "3:9": 14,
    "3:10": 9,
    "1:6": 8
  }[`3:${variant}`] ?? 1, toon = spec.renderStyle === "toon" && !0, cap = Math.min(1024, Math.max(1, spec.maxParticles)), group = new three.Group();
  group.name = spec.id;
  let settings = {
    color: spec.color,
    size: spec.sizeRange?.default ?? 1,
    density: spec.defaultDensity ?? 0.5,
    speed: 1,
    detail: spec.detailRange?.default ?? 1,
    ...spec.quantity ? { quantity: spec.quantity.default } : {},
    ...spec.spread ? { spread: spec.spread.default } : {},
    ...spec.crackBloomSpread ? { crackBloomSpread: spec.crackBloomSpread.default } : {},
    ...spec.crackBloom ? { crackBloom: spec.crackBloom.default } : {},
    ...spec.textureDensity ? { textureDensity: spec.textureDensity.default } : {},
    ...spec.panelCount ? { panelCount: spec.panelCount.default } : {},
    ...options
  }, time = 0, disposed = !1, travelSpeed = 0, endpoints = null, count = 0;
  const direction = new three.Vector3(1, 0, 0), axis = new three.Vector3(1, 0, 0), scratch = new three.Vector3(), geometries = /* @__PURE__ */ new Set(), materials = /* @__PURE__ */ new Set(), allocations = [], animated = [], variation = null, coreParts = [], stagePlanes = [], stageOpaque = [];
  function corePart(object, axes = "xyz", pivot = 0) {
    return coreParts.push({
      object,
      axes,
      pivot,
      scale: object.scale.clone(),
      position: object.position.clone()
    }), object;
  }
  const uniforms = {
    uTime: { value: 0 },
    uColor: { value: new three.Color() },
    uCrackBloomSpread: { value: spec.crackBloomSpread?.default ?? 1 },
    uCrackBloom: { value: spec.crackBloom?.default ?? 0.15 },
    uSpriteChains: { value: 0 },
    uTextureDensity: { value: spec.textureDensity?.default ?? 1 },
    uPanelCount: { value: spec.panelCount?.default ?? 0 },
    uQuantity: { value: quantityDefault },
    uSpread: { value: 1 },
    uStretch: { value: 1 },
    uSize: { value: 1 },
    uDetail: { value: 1 },
    uDensity: { value: 0.5 }
  }, durations = {
    0: [0.35, 0.8],
    1: [variant === 2 ? 1.6 : 0.4, 0.6],
    2: [0.7, 1],
    4: [1.1, 1.4],
    5: [0.5, 1.2]
  }, fallback = spec.burst ? [spec.duration * 0.1, spec.duration * 0.45] : durations[3] ?? [0.3, 0.8], lifecycle = {
    start: Math.max(1e-3, Number(spec.lifecycle?.start) || fallback[0]),
    end: Math.max(1e-3, Number(spec.lifecycle?.end) || fallback[1])
  };
  Number.isFinite(spec.lifecycle?.hitEnd) && spec.lifecycle.hitEnd > 0 && (lifecycle.hitEnd = spec.lifecycle.hitEnd);
  let phase = "starting", endTime = 0, stopTime = -1, endStart = 1, impact = !1;
  const lifeUniforms = {
    uLifeStage: { value: 0 },
    uLifeStart: { value: 0 },
    uLifeEnd: { value: 0 },
    uLifeOrigin: { value: 1 },
    uStopTime: { value: -1 },
    uEndDuration: { value: lifecycle.end },
    uImpact: { value: 0 },
    uImpactAge: { value: 0 },
    uImpactProgress: { value: 0 },
    uEmitterTime: { value: 0 }
  }, clipToGroup = new three.Matrix4(), groupToClip = new three.Matrix4();
  let lastRenderFrame = -1, lastCamera = null;
  const lifeVertex = `
    uniform float uLifeStage,uLifeStart,uLifeEnd,uLifeOrigin;
    uniform mat4 uClipToGroup,uGroupToClip;
    varying vec3 vStagePosition;varying float vStagePart;
    vec3 stageShape(vec3 p,float s,float e,float part){
      float grow=s*s*(3.0-2.0*s),curl=(1.0-grow);
        float radius=length(p.xz),angle=atan(p.z,p.x);
        #if VARIANT == 2
          float crest=sin(radius*5.0-e*5.0+sin(angle*5.0));p.y+=crest*sin(e*3.14159)*.18;p.xz*=1.0+e*.12;
        #endif
      return p;
    }
  `, lifeFragment = `
    uniform float uLifeStage,uLifeStart,uLifeEnd,uLifeOrigin,uImpact;
    varying vec3 vStagePosition;varying float vStagePart;
    float phaseCoverage(vec3 p){
      float s=uLifeStart,e=uLifeEnd;
      float a=atan(p.z,p.x),r=length(p.xz);
      float start=1.0,end=1.0;
        if(e>0.0){
          #if VARIANT == 2
            float breakUp=.5+.5*sin(a*7.0+sin(a*3.0)+p.y*5.0);end=smoothstep(e*.6-.1,e*.6+.12,breakUp);
          #endif
        }
      return start*end;
    }
  `;
  function installLifecycle() {
    if (!(spec.burst && variant !== 2)) {
      for (const material of materials) {
        if (material.userData.ownLifecycle) continue;
        const part = material.vertexShader.includes("attribute float aPhase") ? "aPhase" : material.vertexShader.includes("attribute vec4 seed") ? "seed.x*37.0" : "0.0", vertex = material.vertexShader.replace(/void\s+main\s*\(\s*\)/, "void steadyMain()"), fragment = material.fragmentShader.replace(/void\s+main\s*\(\s*\)/, "void steadyMain()");
        material.uniforms = {
          ...material.uniforms,
          ...lifeUniforms,
          uClipToGroup: { value: clipToGroup },
          uGroupToClip: { value: groupToClip }
        }, material.vertexShader = lifeVertex + vertex + `
        void main(){steadyMain();vStagePosition=vec3(0.0);vStagePart=${part};if(uLifeStage==1.0)return;
          vec4 p=uClipToGroup*gl_Position;p/=p.w;vStagePosition=p.xyz;
          gl_Position=uGroupToClip*vec4(stageShape(p.xyz,uLifeStart,uLifeEnd,vStagePart),1.0);
        }`, material.fragmentShader = lifeFragment + fragment + `
        void main(){steadyMain();if(uLifeStage==1.0)return;
          float coverage=phaseCoverage(vStagePosition);
          if(coverage<.004)discard;gl_FragColor.a*=coverage;
        }`;
      }
      for (const object of group.children) object.onBeforeRender = (renderer, scene, camera) => {
        phase !== "active" && ((lastRenderFrame !== renderer.info.render.frame || lastCamera !== camera) && (groupToClip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(group.matrixWorld), clipToGroup.copy(groupToClip).invert(), lastRenderFrame = renderer.info.render.frame, lastCamera = camera), object.material.uniformsNeedUpdate = !0);
      };
    }
  }
  const noise = `
    float hash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float noise2(vec2 p) {
      vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
    }
    float fbm(vec2 p) { return noise2(p)*0.57+noise2(p*2.07+3.1)*0.29+noise2(p*4.13-1.7)*0.14; }
    float band(float x,float width) { return 1.0-smoothstep(width,width+0.004,abs(x)); }
    #define PI 3.14159265359
  `, projectileToon = `
    float toonStep(float edge,float x){float aa=max(fwidth(x),.008);return smoothstep(edge-aa,edge+aa,x);}
    vec3 toonShade(vec3 tint,float light){
      vec3 c=mix(tint*.28,tint*1.08,toonStep(.40,light));
      return mix(c,mix(tint,vec3(1.0),.53)*1.15,toonStep(.69,light));
    }
  `, flow = `
    vec3 noiseGradient(vec2 p){
      vec2 i=floor(p),f=fract(p),u=f*f*(3.0-2.0*f),du=6.0*f*(1.0-f);
      float a=hash(i),b=hash(i+vec2(1,0)),c=hash(i+vec2(0,1)),d=hash(i+vec2(1,1));
      return vec3(mix(mix(a,b,u.x),mix(c,d,u.x),u.y),du.x*mix(b-a,d-c,u.y),du.y*mix(c-a,d-b,u.x));
    }
    vec3 curlFlow(vec3 p,float t){
      // A=(N(y,z),N(z,x),N(x,y)) 的解析 curl；所有元件取樣同一空間。
      vec3 ax=noiseGradient(p.yz+vec2(7.3-t*0.22,1.7+t*0.11));
      vec3 ay=noiseGradient(p.zx+vec2(13.1+t*0.13,5.4-t*0.19));
      vec3 az=noiseGradient(p.xy+vec2(2.9-t*0.16,17.2+t*0.14));
      return vec3(az.z-ay.y,ax.z-az.y,ay.z-ax.y)*0.65;
    }
  `, flame = `
    vec3 flameErosion(vec2 uv,float t,float seed){
      vec2 p=vec2(uv.x+uv.y*0.65,uv.y);
      float warp=noise2(p*vec2(3.1,2.7)+vec2(seed,t*-0.31));
      p.x+=(warp-0.5)*0.6;
      float broad=noise2(p*vec2(4.0,2.2)+vec2(seed*3.7,-t*0.85));
      float fine=noise2(p*vec2(10.5,5.0)+vec2(seed*7.1,-t*1.35));
      float erosion=broad*0.72+fine*0.28;
      float interior=1.0-abs(uv.x*2.0-1.0);
      float shape=interior-(1.0-erosion)*0.67;
      float aa=max(fwidth(shape)*0.8,0.018);
      float mask=smoothstep(-aa,aa+0.07,shape);
      float heat=clamp(shape*0.9+broad*0.25,0.0,1.0);
      float edge=exp(-abs(shape)*24.0)*smoothstep(0.28,0.58,erosion);
      return vec3(mask,heat,edge);
    }
    vec3 flameColor(vec3 tint,float heat){
      vec3 c=mix(tint*0.065,tint*1.35,smoothstep(0.06,0.48,heat));
      return mix(c,tint*1.6+vec3(1.0,0.85,0.50),smoothstep(0.48,0.84,heat));
    }
  `, smokeLight = `
    vec2 smokeOptics(vec2 q,vec2 densityGradient,float density,vec3 lightDir){
      float dome=sqrt(max(0.015,1.0-dot(q,q)));
      vec3 n=normalize(vec3(q-densityGradient*0.13,dome));
      float wrap=clamp(dot(n,lightDir)*0.7+0.3,0.0,1.0);
      float thickness=dome*(0.3+density*1.1);
      float transmission=exp(-thickness*1.7);
      float rim=pow(1.0-dome,2.0)*wrap*0.20;
      return vec2((0.16+wrap*0.70)*mix(0.55,1.0,transmission)+rim,1.0-exp(-thickness*1.8));
    }
  `, output = `
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  `, surfaceVertex = `
    varying vec2 vUv;
    void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}
  `, styleToon = `
    float styleStep(float edge,float value){float aa=max(fwidth(value),.012);return smoothstep(edge-aa,edge+aa,value);}
    vec3 styleColor(vec3 tint,float light){
      vec3 c=mix(tint*.22,tint*.72,styleStep(.38,light));
      return mix(c,mix(tint,vec3(1.0),.38)*1.04,styleStep(.70,light));
    }
    vec3 styleHeat(vec3 tint,float heat){
      vec3 c=mix(tint*.24,tint*1.05,styleStep(.38,heat));
      return mix(c,mix(tint,vec3(1.0,.88,.51),.62),styleStep(.70,heat));
    }
  `;
  function shader(fragmentShader, vertexShader = surfaceVertex, extra = {}, additive = !0, defines = {}) {
    const material = new three.ShaderMaterial({
      uniforms: {
        ...uniforms,
        ...lifeUniforms,
        ...extra
      },
      defines: {
        KIND: 3,
        VARIANT: variant,
        TOON: toon ? 1 : 0,
        ...defines
      },
      vertexShader: `uniform float uSize;
` + vertexShader,
      fragmentShader: `uniform float uDetail;
` + (toon ? styleToon : "") + fragmentShader,
      transparent: !0,
      depthWrite: !1,
      side: three.DoubleSide,
      blending: additive && !toon ? three.AdditiveBlending : three.NormalBlending
    });
    return materials.add(material), material;
  }
  function mesh(geometry, material, order = 1) {
    geometries.add(geometry);
    const object = new three.Mesh(geometry, material);
    return object.frustumCulled = !1, object.renderOrder = order, group.add(object), object;
  }
  function electricBlend(material) {
    return material.blending = three.CustomBlending, material.blendSrc = three.OneFactor, material.blendDst = three.OneMinusSrcAlphaFactor, material;
  }
  function instanced(base, maximum, weight, material, order = 1) {
    const geometry = new three.InstancedBufferGeometry();
    base.index && geometry.setIndex(base.index.clone());
    for (const key of Object.keys(base.attributes)) geometry.setAttribute(key, base.attributes[key].clone());
    base.dispose();
    const seeds = new Float32Array(maximum * 4);
    let state = (spec.seed ?? ((spec.index ?? 0) + 1) * 9187) + allocations.length * 311;
    for (let i = 0; i < seeds.length; i++)
      state = state * 1664525 + 1013904223 >>> 0, seeds[i] = state / 4294967296;
    return geometry.setAttribute("seed", new three.InstancedBufferAttribute(seeds, 4)), allocations.push({
      geometry,
      weight,
      maximum
    }), mesh(geometry, material, order);
  }
  const particleVertex = `
    attribute vec4 seed;
    uniform float uStopTime,uEndDuration,uQuantity,uSpread;
    uniform float uTime;
    uniform float uStretch;
    varying vec2 vUv;
    varying float vAlpha;
    varying float vSeed;
    varying float vLife;
    varying float vLight;
    ${noise}
    ${flow}
    varying vec3 vKeyLight;
    void main(){
      vKeyLight=normalize(mat3(viewMatrix)*vec3(-0.45,0.8,0.55));
      vUv=uv;vSeed=seed.w;vLight=1.0;
      float t=uTime,a=seed.x*PI*2.0,r=sqrt(seed.z);
      float life=fract(seed.y+t*0.35);
      vec3 p=vec3(0.0);vec2 shape=vec2(1.0);
      float size=0.05+seed.w*0.06;
      vAlpha=0.8;vLife=life;
      #if CLOUD == 1
          float age=clamp(t/2.8,0.0,1.0);
          float rise=1.0-exp(-t*4.0);
          float crown=step(0.35,seed.y);
          float expansion=(0.25+rise*1.2)*(0.25+seed.z*0.75);
          p=vec3(cos(a)*expansion*crown,-1.36+rise*(0.5+seed.y*2.45)+age*0.3,sin(a)*expansion*crown);
          p.xz+=vec2(sin(t*1.5+a),cos(t*1.7+a))*age*0.25;
          size=(0.3+rise*0.85)*(0.6+seed.w*0.7);
          vAlpha=smoothstep(0.02,0.18,t)*pow(1.0-age,1.2)*0.72;
          vLife=age;vLight=max(0.0,1.0-t*0.65)*(1.0-crown*seed.y*0.5);
          #if VARIANT == 2
            float front=(1.0-exp(-t*2.3))*2.55;float scatter=front*(0.35+seed.z*0.7);p=vec3(cos(a)*scatter,-1.35+sin(age*PI)*(0.12+seed.y*0.40),sin(a)*scatter);size*=0.65;shape=vec2(1.7,0.65);vAlpha*=0.42;
          #elif VARIANT == 3
            p.xz*=1.5;p.y=-1.3+age*0.6+seed.y*0.35;size*=0.75;vAlpha*=0.55;
          #endif
      #else
          float age=clamp(t/2.8,0.0,1.0);
          float dt=max(0.0,t-seed.w*0.1);
          float speed=0.4+seed.z*1.6;
          p=vec3(cos(a)*speed*dt,-1.35+(2.5+seed.y*3.3)*dt-2.5*dt*dt,sin(a)*speed*dt);
          p.y=max(-1.36,p.y);vAlpha=pow(1.0-age,1.7)*0.65;size=0.018+seed.w*0.045;shape=vec2(0.6,2.5);
          #if VARIANT == 2
            p.xz*=1.7;p.y=-1.35+(1.2+seed.y*2.2)*dt-2.5*dt*dt;p.y=max(-1.36,p.y);size*=0.8;shape=vec2(1.0);vAlpha*=0.4;
          #elif VARIANT == 3
            size*=0.85;shape=vec2(0.7,1.8);
          #endif
      #endif
      #if CLOUD == 1
        size*=uSize;
      #endif
      vLife=clamp(vLife,0.0,1.0);
      vec4 mv=modelViewMatrix*vec4(p,1.0);
      float scale=length(modelMatrix[1].xyz);
        mv.xy+=position.xy*size*shape*scale;
      gl_Position=projectionMatrix*mv;
    }
  `, particleFragment = `
    uniform vec3 uColor;uniform float uTime;
    varying vec2 vUv;varying float vAlpha;varying float vSeed;varying float vLife;varying float vLight;
    ${noise}${flow}${smokeLight}${flame}
    
    varying vec3 vKeyLight;
    void main(){
      vec2 q=vUv*2.0-1.0;float d=length(q);
        if(d>1.0)discard;
      float alpha=exp(-d*d*5.0)*(1.0-smoothstep(0.65,1.0,d));
      vec3 color=mix(uColor,vec3(1.0),pow(1.0-d,8.0)*0.35);
      #if CLOUD == 1
        vec2 original=q;
        float angle=vSeed*6.28+uTime*0.18;
        mat2 rotation=mat2(cos(angle),-sin(angle),sin(angle),cos(angle));q=rotation*q;
        vec3 coarse=noiseGradient(q*2.8+vec2(vSeed*17.0,-uTime*0.18));
        #if TOON == 1
          vec3 fine=coarse;
        #else
          vec3 fine=noiseGradient(q*5.7+vec2(vSeed*31.0,-uTime*0.31));
        #endif
        float n=coarse.x*0.72+fine.x*0.28;
        vec2 gradient=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*(coarse.yz*2.8*0.72+fine.yz*5.7*0.28);
        float puff=1.0-smoothstep(0.43,1.0,d+(n-0.5)*0.43);
        float body=smoothstep(0.14,0.76,n+(1.0-d)*0.55);
        vec2 optics=smokeOptics(original,gradient,n,vKeyLight);
        float light=optics.x;
        color=uColor*light*1.15;
        alpha=puff*body*optics.y*1.35;
          float hot=vLight*(0.4+body*0.6);
          #if VARIANT == 2
            color=uColor*(0.10+light*0.85);
          #else
            color=uColor*(0.18+light*0.95);
          #endif
        #if TOON == 1
          color=styleColor(uColor,.20+light*.65+n*.18);
          alpha=(1.0-smoothstep(.68,.98,d+(n-.5)*.35))*smoothstep(.18,.42,n+(1.0-d)*.35)*.82;
        #endif
      #elif (KIND == 3 && VARIANT == 3) || (KIND == 4 && VARIANT == 3)
        alpha=1.0-smoothstep(0.7,1.0,abs(q.x)+abs(q.y));
        color*=0.7+step(q.x,0.0)*0.5;
      #endif
      #if TOON == 1 && CLOUD == 0
        color=styleColor(uColor,.28+(1.0-d)*.5+vLight*.1);
      #endif
      gl_FragColor=vec4(color,alpha*vAlpha*uDetail);
      ${output}
    }
  `;
  function buildSchoolSpell() {
    const spell = {
      "3:4": 0,
      "0:4": 1,
      "2:4": 2,
      "3:5": 3,
      "1:4": 4,
      "2:5": 5,
      "2:6": 6,
      "0:5": 7,
      "3:6": 8,
      "2:7": 9,
      "3:7": 10,
      "0:6": 11,
      "2:8": 12
    }[`3:${variant}`];
    if (spell === void 0) throw new Error(`Unsupported effect variant: 3:${variant}`);
    const pieces = [], TAU = Math.PI * 2;
    function add(g, part = 0, phase2 = 0, unit = -1) {
      const n = g.attributes.position.count;
      return g.setAttribute("aPart", new three.Float32BufferAttribute(new Float32Array(n).fill(part), 1)), g.setAttribute("aPhase", new three.Float32BufferAttribute(new Float32Array(n).fill(phase2), 1)), g.setAttribute("aUnit", new three.Float32BufferAttribute(new Float32Array(n).fill(unit), 1)), pieces.push(g), g;
    }
    function surface(fn, us = 32, vs = 8, part = 0, phase2 = 0, unit = -1) {
      const p = [], uv = [], ix = [];
      for (let i = 0; i <= us; i++) for (let j = 0; j <= vs; j++)
        p.push(...fn(i / us, j / vs)), uv.push(i / us, j / vs);
      for (let i = 0; i < us; i++) for (let j = 0; j < vs; j++) {
        const a = i * (vs + 1) + j, b = a + vs + 1;
        ix.push(a, b, a + 1, a + 1, b, b + 1);
      }
      const g = new three.BufferGeometry();
      return g.setAttribute("position", new three.Float32BufferAttribute(p, 3)), g.setAttribute("uv", new three.Float32BufferAttribute(uv, 2)), g.setIndex(ix), g.computeVertexNormals(), add(g, part, phase2, unit);
    }
    function tube(fn, r = 0.035, steps = 24, sides = 5, part = 0, phase2 = 0, unit = -1) {
      return surface((u, v) => {
        const c = new three.Vector3(...fn(u)), t = new three.Vector3(...fn(Math.min(1, u + 1e-3))).sub(new three.Vector3(...fn(Math.max(0, u - 1e-3)))).normalize(), b = new three.Vector3().crossVectors(t, Math.abs(t.y) > 0.9 ? new three.Vector3(1, 0, 0) : new three.Vector3(0, 1, 0)).normalize(), n = new three.Vector3().crossVectors(t, b), radius = typeof r == "function" ? r(u) : r;
        return c.addScaledVector(b, Math.cos(v * TAU) * radius).addScaledVector(n, Math.sin(v * TAU) * radius), c.toArray();
      }, steps, sides, part, phase2, unit);
    }
    function gem(x, y, z, sx, sy, sz, phase2 = 0, part = 0, unit = -1) {
      const g = new three.OctahedronGeometry(1);
      return g.scale(sx, sy, sz), g.rotateZ(phase2), g.translate(x, y, z), add(g, part, phase2, unit);
    }
    if (spell === 0) {
      for (let k = 0; k < 10; k++) surface((u, v) => [
        u,
        v,
        k
      ], k < 3 ? 28 : 16, k < 3 ? 16 : 10, 0, k, k);
      for (let k = 0; k < 12; k++) surface((u, v) => [
        u,
        v,
        k
      ], 1, 1, 2, k, Math.floor(k * 5 / 12));
    } else if (spell === 1) {
      surface((u, v) => {
        const a = u * TAU, b = v * TAU, r = 0.65 + 0.16 * Math.cos(b);
        return [
          r * Math.cos(a),
          r * Math.sin(a),
          0.13 * Math.sin(b)
        ];
      }, 56, 8);
      for (let i = 0; i < 9; i++) {
        const a = i * TAU / 9, r = 0.8;
        gem(Math.cos(a) * r, Math.sin(a) * r, 0.02, 0.12, 0.19 + i % 3 * 0.035, 0.13, a - Math.PI / 2);
      }
    } else if (spell === 2) {
      for (let i = -2; i <= 2; i++)
        tube((u) => [
          u * 2.6 - 1.3,
          0.08,
          i * 0.65
        ], 0.018, 2, 4), tube((u) => [
          i * 0.65,
          0.08,
          u * 2.6 - 1.3
        ], 0.018, 2, 4);
      for (let i = 0; i < 18; i++) {
        const [x, z] = i < 9 ? [(i % 3 - 1) * 0.85, (Math.floor(i / 3) - 1) * 0.85] : [
          [0.425, 0.425],
          [-0.425, 0.425],
          [0.425, -0.425],
          [-0.425, -0.425],
          [0, 0.425],
          [0, -0.425],
          [0.425, 0],
          [-0.425, 0],
          [0.425, 0.85]
        ][i - 9];
        gem(x, 0.45 + i % 3 * 0.22, z, 0.09, 0.15, 0.09, i * 0.6, 1, i), tube((u) => [
          x + Math.cos(u * TAU) * 0.24,
          0.42 + i % 3 * 0.22,
          z + Math.sin(u * TAU) * 0.24
        ], 0.018, 4, 4, 1, i * 0.6, i);
      }
    } else if (spell === 3) {
      for (let id = 34; id >= 0; id--) {
        const steps = id < 3 ? 96 : id < 11 ? 40 : id < 23 ? 48 : 20, p = [], uv = [], ix = [];
        for (let j = 0; j < steps; j++) {
          const base = p.length / 3;
          for (const [u, v] of [
            [0, 0],
            [1, 0],
            [0, 1],
            [1, 1]
          ])
            p.push(j / steps, (j + 1) / steps, id), uv.push(u, v);
          ix.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
        }
        const g = new three.BufferGeometry();
        g.setAttribute("position", new three.Float32BufferAttribute(p, 3)), g.setAttribute("uv", new three.Float32BufferAttribute(uv, 2)), g.setIndex(ix), g.computeVertexNormals(), add(g, id < 3 ? 0 : id < 11 ? 1 : 2, id);
      }
      for (let id = 0; id < 2; id++) surface((u, v) => [
        u - 0.5,
        v - 0.5,
        0
      ], 1, 1, 3, id);
      surface((u, v) => [
        u - 0.5,
        0,
        v - 0.5
      ], 1, 1, 4, 0), surface((u, v) => [
        u - 0.5,
        0,
        v - 0.5
      ], 1, 1, 5, 0);
    } else if (spell === 4) {
      for (const [radius, part] of [[0.042, 0], [0.11, 2]]) surface((u, v) => {
        const a = v * TAU;
        return [
          u * 4.8 - 2.4,
          Math.cos(a) * radius,
          Math.sin(a) * radius
        ];
      }, 32, 10, part);
      for (const end of [-1, 1]) {
        tube((u) => [
          end * 2.4,
          Math.cos(u * TAU) * 0.42,
          Math.sin(u * TAU) * 0.42
        ], 0.012, 48, 4, 1, end);
        for (let k = 0; k < 7; k++) surface((u, v) => {
          const a = k * TAU / 7, rr = 0.08 + u * (end < 0 ? 0.58 : 0.85), w = Math.sin(u * Math.PI) * 0.12 * Math.sin(v * Math.PI), side = Math.cos(v * Math.PI);
          return [
            end * 2.4 + Math.sin(u * Math.PI) * 0.22,
            Math.cos(a) * rr - Math.sin(a) * w * side,
            Math.sin(a) * rr + Math.cos(a) * w * side
          ];
        }, 18, 6, 1, k + end * 0.1);
      }
    } else if (spell === 5) for (let i = 0; i < 6; i++) {
      const a = i * TAU / (i < 3 ? 3 : 6);
      tube((u) => {
        const b = a + u * 2.7, r = 0.4 + Math.sin(u * Math.PI) * 0.8;
        return [
          Math.cos(b) * r,
          0.12 + Math.sin(u * Math.PI) * 1.65,
          Math.sin(b) * r
        ];
      }, (u) => 0.045 + 0.035 * Math.sin(u * Math.PI), 36, 6, 1, i * 2.1, i);
    }
    else if (spell === 6) {
      for (let k = 0; k < 8; k++) {
        const a = k * TAU / (k < 4 ? 4 : 8);
        tube((u) => {
          const r = 0.8 + Math.sin(u * 3.8) * 0.3, b = a + u * 1.7;
          return [
            Math.cos(b) * r,
            u * 1.65,
            Math.sin(b) * r
          ];
        }, (u) => 0.065 * (1 - u * 0.6), 30, 6, 1, k, k);
        for (let j = 0; j < 3; j++) {
          const h = 0.35 + j * 0.43, b = a + h, r = 1.05;
          surface((u, v) => {
            const w = Math.sin(u * Math.PI) * 0.18 * (v * 2 - 1), l = u * 0.55;
            return [
              Math.cos(b) * (r + l) - Math.sin(b) * w,
              h + Math.sin(u * 2.5) * 0.25 + Math.abs(w) * 0.3,
              Math.sin(b) * (r + l) + Math.cos(b) * w
            ];
          }, 10, 4, 2, k, k), gem(Math.cos(b) * 0.94, h, Math.sin(b) * 0.94, 0.08, 0.2, 0.08, k, 2, k);
        }
      }
      for (let k = 0; k < 7; k++) {
        const a = k * TAU / 7;
        surface((u, v) => {
          const r = 0.12 + u * 0.55, w = Math.sin(u * Math.PI) * 0.18 * (v * 2 - 1);
          return [
            Math.cos(a) * r - Math.sin(a) * w,
            0.65 + u * 0.3 + v * (1 - v) * 0.15,
            Math.sin(a) * r + Math.cos(a) * w
          ];
        }, 10, 4, 3, k);
      }
    } else if (spell === 7) for (let k = 0; k < 4; k++) surface((u, v) => {
      const a = (u - 0.5) * 4.9, b = v * TAU, r = 0.72 + Math.cos(b) * Math.sin(u * Math.PI) * 0.18;
      return [
        Math.sin(a) * r,
        Math.cos(a) * r - 0.2,
        Math.sin(b) * 0.16 * Math.sin(u * Math.PI)
      ];
    }, 40, 6, k, k * 0.5);
    else if (spell === 8) {
      surface((u, v) => [
        u,
        v,
        0
      ], 64, 20, 0, 0), surface((u, v) => [
        u,
        0.37 + v * 0.26,
        0
      ], 64, 4, 1, 0);
      for (let k = 0; k < 12; k++) surface((u, v) => [
        u,
        v,
        k
      ], 1, 1, 2, k);
    } else if (spell === 9) {
      for (let k = 0; k < 6; k++) surface((u, v) => [
        u,
        v,
        k
      ], 24, 10, 1, k, k % 3);
      for (let k = 3; k < 6; k++)
        surface((u, v) => [
          u,
          v,
          k
        ], 24, 10, 1, k, k), surface((u, v) => [
          u,
          v,
          k + 6
        ], 24, 10, 1, k + 6, k);
    } else if (spell === 10) {
      for (let k = 0; k < 3; k++) {
        const tilt = k * TAU / 3;
        tube((u) => {
          const a = u * TAU, x = Math.cos(a) * 1.4, y = Math.sin(a) * 0.8;
          return [
            x * Math.cos(tilt),
            y,
            x * Math.sin(tilt)
          ];
        }, 0.022, 64, 4, 0, k);
      }
      const stars = [];
      for (let i = 0; i < 12; i++) {
        const a = i * 2.4, r = 0.75 + i % 3 * 0.25, p = [
          Math.cos(a) * r,
          Math.sin(i * 1.8) * 0.8,
          Math.sin(a) * r
        ];
        stars.push(p), gem(...p, 0.07, 0.13, 0.07, a, 1), i && tube((u) => stars[i - 1].map((v, k) => v + (p[k] - v) * u), 0.012, 2, 3, 1, i);
      }
      for (let i = 0; i < 20; i++) {
        const a = i * 2.4;
        tube((u) => [
          Math.cos(a) * u * 2.1,
          Math.sin(i * 2) * u * 1.7,
          Math.sin(a) * u * 2.1
        ], (u) => 0.055 * Math.sin(u * Math.PI), 12, 4, 2, i * 0.5, i);
      }
    } else if (spell === 11) for (let k = 0; k < 7; k++) surface((u, v) => {
      const a = u * (3.2 + k % 3 * 0.45) + k * 2.39996, b = v * TAU, r = 0.025 + 0.46 * Math.pow(Math.sin(u * Math.PI * 0.85), 1.2), w = Math.sin(u * Math.PI) * (0.026 + k % 3 * 0.013);
      return [
        0.98 - u * (1.6 + k % 3 * 0.35),
        Math.cos(a) * (r + Math.cos(b) * w),
        Math.sin(a) * (r + Math.cos(b) * w) + Math.sin(b) * w
      ];
    }, 24, 6, 0, k);
    else if (spell === 12) for (let i = 0; i < 14; i++) {
      const a = i * 2.4, r = i ? 0.55 + i % 2 * 0.35 : 0, g = new three.SphereGeometry(0.24 + i % 3 * 0.07, 16, 10, 0, TAU, 0, Math.PI * 0.5);
      g.translate(Math.cos(a) * r, 0.04, Math.sin(a) * r), add(g, 1, i * 1.4, i);
    }
    function merged() {
      const attrs = {
        position: [],
        normal: [],
        uv: [],
        aPart: [],
        aPhase: [],
        aUnit: []
      }, indices = [];
      let offset = 0;
      for (const g2 of pieces) {
        for (const key of Object.keys(attrs)) attrs[key].push(...g2.attributes[key].array);
        if (g2.index) for (const i of g2.index.array) indices.push(i + offset);
        else for (let i = 0; i < g2.attributes.position.count; i++) indices.push(i + offset);
        offset += g2.attributes.position.count, g2.dispose();
      }
      pieces.length = 0;
      const g = new three.BufferGeometry();
      for (const [key, data] of Object.entries(attrs)) g.setAttribute(key, new three.Float32BufferAttribute(data, key === "position" || key === "normal" ? 3 : key === "uv" ? 2 : 1));
      return g.setIndex(indices), g;
    }
    const lifeGLSL = spec.burst ? `float life=clamp(uTime/${spec.duration.toFixed(1)},0.0,1.0);float alive=smoothstep(0.0,.025,life)*(1.0-smoothstep(.70,1.0,life));` : "float life=0.0;float alive=1.0;", mainVertex = `uniform float uRetire,uOpening,uStopTime,uQuantity;varying float vPart;attribute float aPart;attribute float aPhase;attribute float aUnit;uniform float uTime;uniform float uStretch;varying vec2 vUv;varying vec3 vN;varying vec3 vP;varying float vFade;varying float vPhase;varying float vSandMass;${noise}
      mat2 rot(float a){return mat2(cos(a),-sin(a),sin(a),cos(a));}
      #if SPELL == 3
        varying vec2 vStroke;varying float vHalfLength;
        float lightningNoise(float h,float cells,float seed){float f=h*cells,i=floor(f);return mix(hash(vec2(i,seed)),hash(vec2(i+1.0,seed)),fract(f))*2.0-1.0;}
        vec3 thunderMain(float h){float f=floor(uTime*18.0);vec2 bend=vec2(lightningNoise(h,7.0,f),lightningNoise(h,6.0,f+17.0))*.42+vec2(lightningNoise(h,83.0,f+31.0),lightningNoise(h,79.0,f+49.0))*.045;return vec3(bend.x*sin(h*PI),4.05-h*5.4,bend.y*sin(h*PI));}
        vec3 thunderGround(float h,float id){float a=id*2.39996,f=floor(uTime*(13.0+mod(id,3.0)))+id*17.0,j=lightningNoise(h,27.0,f)*sin(h*PI),reach=2.15+hash(vec2(id,7.0))*1.2;return vec3(cos(a)*h*reach,-1.30+sin(h*PI)*(.16+hash(vec2(id,11.0))*.8),sin(a)*h*reach)+vec3(-sin(a),.3,cos(a))*j*.14;}
        vec3 thunderPoint(float h,float id){
          if(id<.5)return thunderMain(h);
          float a=id*2.39996,f=floor(uTime*16.0)+id*17.0,j=lightningNoise(h,31.0,f)*sin(h*PI);
          if(id<2.5)return thunderMain(h)+vec3(cos(a),.12,sin(a))*sin(h*PI)*(.22+.25*sin(h*8.0+id))+vec3(j*.10,0,-j*.08);
          if(id<10.5){float root=(18.0+(id-3.0)*7.0)/96.0,reach=1.2+hash(vec2(id,2.0))*1.5;return thunderMain(root)+vec3(cos(a)*h*reach,-h*(.7+reach*.4),sin(a)*h*reach)+vec3(-sin(a),.3,cos(a))*j*.18;}
          if(id<22.5)return thunderGround(h,id);
          return thunderGround(.5,id-12.0)+vec3(cos(a+.8)*h*.8,sin(h*PI)*.25,sin(a+.8)*h*.8)+vec3(-sin(a),.4,cos(a))*j*.11;
        }
        float lightningPulse(float t,float begin,float end){return smoothstep(begin,begin+.025,t)*(1.0-smoothstep(end-.065,end,t));}
      #endif
      void main(){vUv=uv;vPhase=aPhase;vPart=aPart;vSandMass=1.0;vec3 p=position;vec3 n=normal;${lifeGLSL}vFade=alive;
        // Early clipping also covers branches that replace vFade or return early.
        if(aUnit>=uQuantity){vFade=0.0;vP=vec3(0);vN=vec3(0,1,0);gl_Position=vec4(2,2,2,1);return;}
        #if SPELL == 0
          if(aPart>1.5){
            float seed=fract(aPhase*.618034),age=max(0.0,life-seed*.10),grow=smoothstep(.0,.20,age);
            float lane=mod(aPhase,4.0)-1.5,h=.25+floor(aPhase/4.0)*.22;
            if(abs(uQuantity-5.0)>.1)lane=uQuantity<1.5?0.0:(aUnit/(uQuantity-1.0)*2.0-1.0)*1.5;
            float turn=h*(1.5+age*1.0)+age*.12;
            p=vec3(lane*(.18+h*.64)*grow,-1.25+sin(turn)*1.35*grow+h*.3*grow,(1.0-cos(turn))*.95*grow+age*.65);
            p.y+=smoothstep(.55,.98,age)*.48;p.y=-1.3+(p.y+1.3)*uSize;p.xz*=uSize;
            vec4 mv=modelViewMatrix*vec4(p,1.0);float width=(.15+grow*.66)*(1.0-smoothstep(.62,.99,age)*.55);
            mv.xy+=(uv-.5)*width*uSize*vec2(1.15,1.25)*length(modelMatrix[1].xyz);
            vFade=smoothstep(.0,.07,age)*(1.0-smoothstep(.82,1.0,age));vP=p;vN=normalize(mat3(viewMatrix)*vec3(-.45,.8,.55));gl_Position=projectionMatrix*mv;return;
          }
          float seed=fract(aPhase*.618034),lane=aPhase<3.0?aPhase-1.0:(aPhase-3.5)*1.5;
          if(abs(uQuantity-5.0)>.1)lane=uQuantity<1.5?0.0:aUnit/(uQuantity-1.0)*2.0-1.0;
          float age=max(0.0,life-seed*.10),grow=smoothstep(.0,.20,age),h=uv.x;
          float curl=h*(1.5+age*1.0)+age*.12,bulk=(aPhase<3.0?1.0:.66)*grow;
          float height=bulk*(1.30+seed*.25),width=pow(max(0.0,sin(h*PI)),.65)*(.36+seed*.12)*bulk;
          width*=1.0-smoothstep(.55,.96,age)*.7;
          float around=uv.y*PI*2.0,wrinkle=1.0+sin(h*13.0-age*8.0+around*3.0+aPhase)*.12;
          vec3 center=vec3(lane*(.38+h*.78)*grow,-1.26+sin(curl)*height+h*.3*grow,(1.0-cos(curl))*height*.70+age*.65);
          p=center+vec3(cos(around)*width*wrinkle,-sin(around)*sin(curl)*width*.55,sin(around)*cos(curl)*width*.55);
          p.y+=smoothstep(.60,.95,age)*h*.45;vFade=smoothstep(.0,.04,age)*(1.0-smoothstep(.90,1.0,age));
        #elif SPELL == 1
          p.xy=rot(uTime*4.0)*p.xy;n.xy=rot(uTime*4.0)*n.xy;p.yz=rot(.15*sin(uTime*2.0))*p.yz;
        #elif SPELL == 2
          if(aPart>.5){
            if(abs(uQuantity-9.0)>.1){
              vec2 from=vec2(mod(aUnit,3.0)-1.0,floor(aUnit/3.0)-1.0)*.85;
              if(aUnit>8.5){float e=aUnit-9.0;from=e<.5?vec2(.425,.425):e<1.5?vec2(-.425,.425):e<2.5?vec2(.425,-.425):e<3.5?vec2(-.425,-.425):e<4.5?vec2(0,.425):e<5.5?vec2(0,-.425):e<6.5?vec2(.425,0):e<7.5?vec2(-.425,0):vec2(.425,.85);}
              float columns=ceil(sqrt(uQuantity)),rows=ceil(uQuantity/columns),row=floor(aUnit/columns),inRow=min(columns,uQuantity-row*columns);
              vec2 to=vec2(inRow<1.5?0.0:(mod(aUnit,columns)/(inRow-1.0)*2.0-1.0)*.85,rows<1.5?0.0:(row/(rows-1.0)*2.0-1.0)*.85);p.xz+=to-from;
            }
            p.y+=.18*sin(uTime*1.4+aPhase);float turn=uTime*.18;float angle=(floor(turn)+smoothstep(.25,.75,fract(turn)))*PI*.5;p.xz=rot(angle)*p.xz;if(abs(uQuantity-9.0)>.1)n.xz=rot(angle)*n.xz;
          }
        #elif SPELL == 3
          float h=mix(position.x,position.y,uv.x),id=aPhase,head=clamp((uTime-.08)/.16,0.0,1.0),primary=1.0-smoothstep(.64,.86,uTime);
          if(aPart>3.5){
            float sky=1.0-step(4.5,aPart),growth=smoothstep(0.0,.17,uTime);
            p=position*(sky>0.5?6.2:7.0)*(sky>0.5?.35+growth*.65:.6+smoothstep(.22,.55,uTime)*.4);p.y=sky>0.5?4.05+p.z*.42:-1.32;
            p.y=-1.35+(p.y+1.35)*uSize;p.xz*=uSize;
            vFade=sky>0.5?smoothstep(0.0,.06,uTime)*(1.0-smoothstep(.46,.88,uTime)):lightningPulse(uTime,.22,.85);
            vP=p;vN=vec3(0,1,0);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1);return;
          }
          if(aPart>2.5){
            vFade=id<.5?lightningPulse(uTime,.22,.72)+lightningPulse(uTime,1.02,1.22)*.3+lightningPulse(uTime,1.65,1.83)*.18:lightningPulse(uTime,.015,.65);
            p=vec3(0,-1.35+(id<.5?.13:5.4)*uSize,0);vec4 mv=modelViewMatrix*vec4(p,1);
            mv.xy+=position.xy*(id<.5?4.4:4.8)*uSize*length(modelMatrix[1].xyz);vP=p;vN=vec3(0,0,1);gl_Position=projectionMatrix*mv;return;
          }
          float root=(18.0+(id-3.0)*7.0)/96.0,reveal=step(aPart<.5?h:root,head)*step(.081,uTime);
          vFade=primary*reveal*(id<.5?1.0:id<2.5?.7:.48+.3*hash(vec2(id,floor(uTime*17.0))));
          if(aPart>1.5){float delay=hash(vec2(id,3.0));float growth=clamp((uTime-.17-delay*.025)*8.0,0.0,1.0);
            vFade=lightningPulse(uTime,.23+delay*.035,.72+delay*.15);
            vFade+=lightningPulse(uTime,.96+delay*.18,1.16+delay*.18)*.67+lightningPulse(uTime,1.58+delay*.2,1.78+delay*.2)*.45;
            vFade*=step(h,growth)*(1.0-smoothstep(.7,1.0,h));
          }
          vec3 p0=thunderPoint(position.x,id),p1=thunderPoint(position.y,id);p0.y=-1.35+(p0.y+1.35)*uSize;p1.y=-1.35+(p1.y+1.35)*uSize;p0.xz*=uSize;p1.xz*=uSize;
          vec4 m0=modelViewMatrix*vec4(p0,1),m1=modelViewMatrix*vec4(p1,1);vec2 delta=m1.xy-m0.xy;float len=length(delta);vec2 along=len<.0001?vec2(1,0):delta/len;
          float mid=(position.x+position.y)*.5,width=id<.5?.40:id<2.5?.16:id<10.5?.12:id<22.5?.19:.065;width*=aPart<.5?.5+.5*sin(mid*PI):1.0-mid*.82;width*=uSize*length(modelMatrix[1].xyz);
          vec4 mv=mix(m0,m1,uv.x);mv.xy+=(along*(uv.x*2.0-1.0)+vec2(-along.y,along.x)*(uv.y*2.0-1.0))*width;
          vHalfLength=len/max(width,.00001)*.5;vStroke=vec2((uv.x*2.0-1.0)*(vHalfLength+1.0),uv.y*2.0-1.0);vP=mix(p0,p1,uv.x);vN=vec3(0,0,1);gl_Position=projectionMatrix*mv;return;
        #elif SPELL == 4
          if(aPart<.5||aPart>1.5){p.yz*=.92+.08*sin(uTime*3.0+position.x*4.0);p.yz*=uSize;}else{p.yz=rot(uTime*.35)*p.yz*uSize;p.x=sign(p.x)*2.4+(p.x-sign(p.x)*2.4)*uSize/max(uStretch,.001);}vFade*=smoothstep(0.0,.25,uTime);
        #elif SPELL == 5
          float cycle=fract(uTime*.52+aPhase*.15915),tight=smoothstep(.05,.15,cycle)*(1.0-smoothstep(.38,.83,cycle));
          float release=smoothstep(.0,.66,uRetire),h=uv.x,a=aPhase/2.1*2.094395;
          if(abs(uQuantity-3.0)>.1)a=aUnit*PI*2.0/uQuantity;
          float hook=smoothstep(.70,1.0,h),b=a+h*1.1+hook*(2.7-release*2.1);
          float r=(.28+sin(h*PI)*1.04)*(1.0-tight*.63)+release*h*.85;
          float width=(.062+.045*sin(h*PI))*(1.0-smoothstep(.86,1.0,h)*.7),side=uv.y*PI*2.0;
          p=vec3(cos(b)*(r+cos(side)*width),.06+sin(h*PI)*1.55+hook*.25+sin(side)*width*.35,sin(b)*(r+cos(side)*width));
          p.y*=smoothstep(.0,.85,uOpening);p.y-=release*release*h*.45;
          vFade*=1.0-smoothstep(.62,.98,uRetire);
        #endif
        #if SPELL != 4
            p.y=-1.3+(p.y+1.3)*uSize;p.xz*=uSize;
        #endif
        vP=p;vN=normalize(normalMatrix*n);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);
      }`, mainFragment = `uniform float uRetire;varying float vPart;uniform vec3 uColor;uniform float uTime;varying vec2 vUv;varying vec3 vN;varying vec3 vP;varying float vFade;varying float vPhase;varying float vSandMass;${noise}${flow}${smokeLight}${projectileToon}
      #if SPELL == 3
        varying vec2 vStroke;varying float vHalfLength;
      #endif
      void main(){
        #if SPELL == 3
          vec3 cyan=pow(uColor,vec3(.55))*vec3(.65,1.4,1.0);
          if(vPart>3.5){
            vec2 q=vUv*2.0-1.0;float r=length(q),a=atan(q.y,q.x),t=uTime,n=noise2(vec2(cos(a),sin(a))*5.0+t*.8);
            float energy=0.0;
            if(vPart<4.5){
              float warped=r+(n-.5)*.10+(noise2(vec2(cos(a),sin(a))*17.0-t*2.0)-.5)*.025;
              float flicker=.25+.75*smoothstep(.24,.72,noise2(vec2(cos(a),sin(a))*4.0+floor(t*16.0)));
              float rim=(exp(-pow((warped-.68)*80.0,2.0))+exp(-pow((warped-.59)*110.0,2.0))*.65)*flicker;
              float swirl=pow(max(0.0,sin(a*3.0+log(max(.08,r))*13.0-t*11.0)),30.0)*(1.0-smoothstep(.12,.7,r));
              energy=rim*.8+swirl*.4+exp(-pow((warped-.63)*8.0,2.0))*(.08+n*.19)+exp(-r*r*12.0)*.16;
            }else{
              float front=.2+min(t,.75)*.75;
              float ripple=exp(-pow((r-front-(n-.5)*.04)*70.0,2.0));
              energy=exp(-r*r*9.0)*.25+ripple*.16+exp(-pow((r-front)*12.0,2.0))*.08;
            }
            gl_FragColor=vec4(cyan+vec3(pow(energy,3.0)),energy*vFade*(1.0-smoothstep(.82,1.0,r)));${output}gl_FragColor.rgb*=min(1.0,gl_FragColor.a);gl_FragColor.a=min(1.0,gl_FragColor.a)*.6;return;
          }
          if(vPart>2.5){vec2 q=vUv*2.0-1.0;float r=length(q),hot=exp(-r*r*145.0),inner=exp(-r*r*35.0),halo=exp(-r*r*4.5),streak=exp(-q.y*q.y*1400.0-abs(q.x)*4.0);
            gl_FragColor=vec4(mix(uColor,cyan,inner)+vec3(hot*2.0),(hot+inner*.6+halo*.22+streak*.42)*vFade*(1.0-smoothstep(.8,1.0,r)));${output}gl_FragColor.rgb*=min(1.0,gl_FragColor.a);gl_FragColor.a=min(1.0,gl_FragColor.a)*.6;return;}
          float edge=length(vec2(max(0.0,abs(vStroke.x)-vHalfLength),vStroke.y)),core=exp(-edge*edge*180.0),sheath=exp(-edge*edge*40.0),halo=exp(-edge*edge*6.0);
          gl_FragColor=vec4(mix(uColor,cyan,sheath)+vec3(core*1.5),(core+sheath*.65+halo*.18)*(1.0-smoothstep(.8,1.0,edge))*vFade);${output}gl_FragColor.rgb*=min(1.0,gl_FragColor.a);gl_FragColor.a=min(1.0,gl_FragColor.a)*.6;return;
        #endif
        #if SPELL == 0
          if(vPart>1.5){
            float age=max(0.0,uTime/3.0-fract(vPhase*.618034)*.10);vec2 q=vUv*2.0-1.0;
            float spin=age*3.0+vPhase;q=mat2(cos(spin),-sin(spin),sin(spin),cos(spin))*q;
            vec3 n=noiseGradient(q*2.5+vec2(vPhase*7.0,-age*2.0));float d=length(q)+(n.x-.5)*.30;
            vec2 lit=smokeOptics(q,n.yz*2.5,n.x,vN);float burn=smoothstep(.45,.96,age);
            float alpha=(1.0-smoothstep(.76,.98,d))*smoothstep(.05+burn*.65,.20+burn*.65,n.x+(1.0-d)*.5)*vFade;
            float heat=.12+n.x*.39+(1.0-d)*.30+lit.x*.16;
            vec3 c=mix(uColor*.23,uColor*1.08,toonStep(.4,heat));c=mix(c,vec3(1,.91,.53),toonStep(.67,heat));
            if(alpha<.005)discard;gl_FragColor=vec4(c,alpha);${output}return;
          }
        #endif
        vec3 shadingNormal=normalize(vN);
        #if SPELL == 0 || SPELL == 5 || SPELL == 6 || SPELL == 11
          shadingNormal=normalize(cross(dFdx(vP),dFdy(vP)));
        #endif
        float shade=.25+.65*abs(dot(shadingNormal,normalize(vec3(-.4,.8,.5))));float alpha=vFade;float ink=0.0;
        #if SPELL == 0
          float age=max(0.0,uTime/3.0-fract(vPhase*.618034)*.10);
          float n=noise2(vec2(vUv.x*6.0-age*4.0,vUv.y*3.0+vPhase*1.7));
          float curl=noise2(vec2(vUv.x*12.0-age*6.0,vUv.y*5.0+vPhase));
          float burn=smoothstep(.43,.93,age)*(1.0-vUv.x*.4);
          float tear=n*.65+curl*.20+sin(vUv.x*PI)*.25-burn*1.35;
          alpha*=smoothstep(.01,.09,tear)*(1.0-smoothstep(.64,.86,age));
          shade=.13+n*.27+shade*.20+pow(max(0.0,sin(vUv.y*PI*2.0+vUv.x*4.0-age*3.0)),3.0)*.35;
        #elif SPELL == 3
          shade=.52+.35*pow(abs(cos(vUv.y*6.283)),3.0);
        #elif SPELL == 4
          float axial=pow(max(0.0,cos(vP.x*7.0-uTime*8.0)),10.0);shade=vPart<.5?.93:.6+axial*.3;
          alpha*=vPart>1.5?.16+.12*axial:vPart>.5?sin(vUv.x*3.14159)*(.55+.3*axial):.94;
        #elif SPELL == 5 || SPELL == 7
          #if SPELL == 5
            alpha*=1.0-smoothstep(.87,1.0,uRetire);
            float curse=fract(vUv.x*8.0-uTime*.9+vPhase*.17);
            float etch=1.0-smoothstep(.04,.13,abs(curse-.5));
            float stain=noise2(vec2(vUv.x*5.0-uTime*1.1,vUv.y*2.0+vPhase));
            shade=mix(.14,.47,smoothstep(.51,.67,stain));shade=max(shade,etch*.77*pow(abs(sin(vUv.y*PI*2.0)),7.0));
            alpha*=smoothstep(uRetire*.8-.12,uRetire*.8+.08,stain+vUv.x*.18);
            alpha*=smoothstep(.0,.06,vUv.x);
          #endif
        #endif
        #if SPELL != 0 && SPELL != 3 && SPELL != 4 && SPELL != 8 && SPELL != 9 && SPELL != 10 && SPELL != 11 && SPELL != 12
          float edge=abs(dot(normalize(vN),vec3(0,0,1)));ink=1.0-smoothstep(.04,.13+fwidth(edge),edge);
        #endif
        vec3 c=mix(toonShade(uColor,shade),uColor*.09,ink*.8);
        #if SPELL == 0
          c=mix(uColor*.25,uColor*1.08,toonStep(.36,shade));c=mix(c,vec3(1.0,.92,.58),toonStep(.65,shade));
        #endif
        if(alpha<.003)discard;gl_FragColor=vec4(c,alpha);${output}
      }`, body = mesh(merged(), shader(mainFragment, mainVertex, {
      uRetire: lifeUniforms.uLifeEnd,
      uOpening: lifeUniforms.uLifeStart
    }, !1, { SPELL: spell }), 2);
    body.name = "school-body", body.material.depthWrite = spell !== 0 && spell !== 3 && spell !== 4 && spell !== 10 && spell !== 11 && spell !== 12, spell === 12 && (body.material.side = three.FrontSide), spell === 3 && electricBlend(body.material), [
      0,
      3,
      5,
      6,
      8,
      9,
      10,
      12
    ].includes(spell) && (body.material.userData.ownLifecycle = !0);
    const particle = shader(`uniform vec3 uColor;varying vec2 vUv;varying float vFade;varying float vLight;${projectileToon}
      void main(){vec2 q=vUv*2.0-1.0;float a=1.0-smoothstep(.45,1.0,length(q));
        #if SPELL == 1 || SPELL == 2 || SPELL == 10
          a=1.0-smoothstep(.5,.9,abs(q.x)+abs(q.y));
        #elif SPELL == 3
          a=exp(-q.y*q.y*35.0)*(1.0-smoothstep(.4,1.0,abs(q.x)));
        #endif
        vec3 color=toonShade(uColor,vLight);
        #if SPELL == 3
          color=uColor*1.3+vec3(exp(-dot(q,q)*14.0)*1.8);
        #endif
        if(a*vFade<.003)discard;gl_FragColor=vec4(color,a*vFade*uDetail);${output}}`, `attribute vec4 seed;uniform float uTime,uStopTime,uQuantity;
uniform float uStretch;varying vec2 vUv;varying float vFade;varying float vLight;${noise}
      void main(){vUv=uv;${lifeGLSL}float f=fract(seed.x+uTime*(.25+seed.w*.3)),a=seed.y*6.283;vec3 p=vec3(0);float scale=.035+seed.w*.055;vFade=sin(f*PI)*alive*.7;vLight=.45+seed.w*.4;
        #if SPELL == 0
          float t=max(0.0,uTime-seed.x*.6);p=vec3((seed.y-.5)*(1.0+t),-1.25+t*(1.4+seed.z)-t*t*.2,(seed.z-.5)*(.4+t*.5));scale*=.6;vFade*=1.0-smoothstep(.55,1.0,life);
        #elif SPELL == 1 || SPELL == 7 || SPELL == 11
          p=vec3(-.38*uSize-f*2.8,cos(a)*(f*.4+.1),sin(a)*(f*.4+.1));scale*=1.0-f*.5;
        #elif SPELL == 2
          p=vec3((floor(seed.y*5.0)-2.0)*.65,f*1.2,(floor(seed.z*5.0)-2.0)*.65);scale*=.6;
        #elif SPELL == 3
          float t=max(0.0,uTime-.23-seed.x*.1),r=(1.0-exp(-t*4.0))*(.8+seed.z*2.8);p=vec3(cos(a)*r,-1.3+sin(min(t,1.0)*PI)*seed.z*1.35,sin(a)*r);vFade*=smoothstep(.0,.04,t)*(1.0-smoothstep(.35,.95,t))*(1.0-step(.13,seed.w));scale*=uSize*1.4;
        #elif SPELL == 4
          float end=seed.x<.5?-1.0:1.0;p=vec3(end*2.4+end*f*.2/max(uStretch,.001),cos(a)*(.3+f*.7)*uSize,sin(a)*(.3+f*.7)*uSize);vFade*=smoothstep(0.0,.25,uTime);
        #elif SPELL == 5
          p=vec3(cos(a+uTime*.3)*(.3+f),f*1.3,sin(a+uTime*.3)*(.3+f))*uSize;scale*=.42*uSize;vLight=.35;
        #endif
        #if SPELL == 0 || SPELL == 3 || SPELL == 8 || SPELL == 10
          p.y=-1.3+(p.y+1.3)*uSize;p.xz*=uSize;
        #endif
        vec4 mv=modelViewMatrix*vec4(p,1.0);vec2 card=position.xy*scale;
        #if SPELL == 3
          vec2 along=(modelViewMatrix*vec4(cos(a),.5,sin(a),0)).xy;along=length(along)<.0001?vec2(1,0):normalize(along);card=along*card.x*4.0+vec2(-along.y,along.x)*card.y*.8;
        #endif
        mv.xy+=card;gl_Position=projectionMatrix*mv;
      }`, {}, !1, { SPELL: spell });
    if (instanced(new three.PlaneGeometry(1, 1), cap, 1, particle, 3).name = "school-particles", (spell === 12 || spell === 9) && (particle.userData.ownLifecycle = !0), spell === 12) {
      const mist = shader(`uniform vec3 uColor;uniform float uTime;varying vec2 vUv;varying float vFade;${noise}${projectileToon}
        void main(){vec2 q=vUv*2.0-1.0;float cloud=(1.0-smoothstep(.35,1.0,length(q)))*smoothstep(.2,.7,noise2(q*2.0+uTime*.3));gl_FragColor=vec4(toonShade(uColor,.28),cloud*vFade*.65*uDetail);${output}}`, `attribute vec4 seed;uniform float uTime,uStopTime,uLifeStart,uLifeEnd;varying vec2 vUv;varying float vFade;
        void main(){vUv=uv;float f=uStopTime<0.0?fract(seed.x+uTime*.16):min(1.0,fract(seed.x+uStopTime*.16)+uLifeEnd*.65),a=seed.y*6.283+uTime*.25;vec3 p=vec3(cos(a)*(.3+seed.z),.12+f*.35,sin(a)*(.3+seed.z));vec4 mv=modelViewMatrix*vec4(p,1.0);mv.xy+=position.xy*vec2(.65,.28);vFade=sin(f*3.14159)*smoothstep(.0,.5,uLifeStart)*(1.0-smoothstep(.65,1.0,uLifeEnd));gl_Position=projectionMatrix*mv;}`, {}, !1);
      instanced(new three.PlaneGeometry(1, 1), 32, 0.0625, mist, 4).name = "school-mist", mist.userData.ownLifecycle = !0;
    }
  }
  if (variant >= 4) buildSchoolSpell();
  else {
    let flare = function(x, width, role) {
      const material = shader(`
      uniform vec3 uColor;uniform float uTime;uniform float uRole;
      varying vec2 vUv;${noise}
      void main(){
        vec2 p=vUv*2.0-1.0;float r=length(p),a=atan(p.y,p.x);
        float rays=pow(abs(sin(a*(uRole<0.5?6.0:9.0)+uTime*2.0)),20.0);
        float halo=exp(-r*r*7.5)*0.5;
        float core=exp(-r*r*75.0);
        float crown=band(r-(0.38+sin(uTime*9.0)*0.025),0.012)*(0.4+0.6*pow(abs(sin(a*8.0-uTime*3.0)),4.0));
        float alpha=(halo+core*0.8+rays*exp(-r*5.0)*0.7+crown*0.4)*(1.0-smoothstep(0.8,1.0,r));
        vec3 color=uColor*(1.1+core)+vec3(core*0.45);
        gl_FragColor=vec4(color,alpha*(0.88+sin(uTime*17.0)*0.12)*uDetail);${output}
      }`, billboardVertex, { uRole: { value: role } }), object = mesh(new three.PlaneGeometry(width, width), material, 4);
      return object.position.x = x, object;
    };
    instanced(new three.PlaneGeometry(1, 1), cap, 0.86, shader(particleFragment, particleVertex, {}, !0, { CLOUD: 0 }), 3), instanced(new three.PlaneGeometry(1, 1), Math.min(128, Math.ceil(cap * 0.14)), 0.14, shader(particleFragment, particleVertex, {}, !1, { CLOUD: 1 }), 0);
    const billboardVertex = "varying vec2 vUv;void main(){vUv=uv;vec4 mv=modelViewMatrix*vec4(0.0,0.0,0.0,1.0);mv.xy+=position.xy*length(modelMatrix[1].xyz);gl_Position=projectionMatrix*mv;}";
    {
      if (variant === 2) {
        const pos = [], uvs2 = [], idx = [];
        for (let k = 0; k < 7; k++) {
          const base = pos.length / 3;
          for (const [u, v] of [
            [0, 0],
            [1, 0],
            [0, 1],
            [1, 1]
          ])
            pos.push(u - 0.5, v - 0.5, k), uvs2.push(u, v);
          idx.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
        }
        const g = new three.BufferGeometry();
        g.setAttribute("position", new three.Float32BufferAttribute(pos, 3)), g.setAttribute("uv", new three.Float32BufferAttribute(uvs2, 2)), g.setIndex(idx);
        const cloud = mesh(g, shader(`uniform vec3 uColor;uniform float uTime;varying vec2 vUv;varying float vFade,vSeed;varying vec3 vKeyLight;${noise}${flow}${smokeLight}
        void main(){vec2 q=vUv*2.0-1.0;float turn=uTime*(.9+fract(vSeed*.37)) +vSeed*2.4;q=mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*q;
          vec3 n=noiseGradient(q*2.6+vec2(vSeed*17.0,-uTime*.65));float d=length(q)+(n.x-.5)*.30;vec2 optics=smokeOptics(q,n.yz*2.6,n.x,vKeyLight);
          float a=(1.0-smoothstep(.68,.96,d))*smoothstep(.13,.40,n.x)*vFade;
          vec3 c=uColor*(.12+optics.x*.4);
          #if TOON == 1
            c=styleColor(uColor*.52,.16+optics.x*.55+n.x*.18);
          #endif
          gl_FragColor=vec4(c,a*.86);${output}
        }`, `uniform float uTime;varying vec2 vUv;varying float vFade,vSeed;varying vec3 vKeyLight;
        void main(){vUv=uv;float id=position.z;vSeed=id;float seed=fract(id*.618034),t=max(.0,uTime-seed*.14);
          float a=id*2.39996-t*.25,grow=1.0-exp(-t*6.0),roll=t*(1.5+seed*.4);
          float r=.16+grow*(1.05+seed*.45)+t*.28;
          vec3 p=vec3(cos(a)*r,-1.35+(sin(min(roll,3.14159))*.58+.08)*grow,sin(a)*r);p.y=-1.35+(p.y+1.35)*uSize;p.xz*=uSize;
          vec4 mv=modelViewMatrix*vec4(p,1.0);mv.xy+=position.xy*vec2(1.15+seed*.5,.85+seed*.3)*grow*(1.0+t*.25)*uSize*length(modelMatrix[1].xyz);
          vFade=smoothstep(.0,.08,t)*(1.0-smoothstep(.80+seed*.25,1.65+seed*.2,t));vKeyLight=normalize(mat3(viewMatrix)*vec3(-.45,.8,.55));gl_Position=projectionMatrix*mv;
        }`, {}, !1), 1);
        cloud.material.userData.ownLifecycle = !0;
        const fans = shader(`uniform vec3 uColor;uniform float uTime;varying vec2 vUv;varying float vFade;varying float vSeed;${noise}
        void main(){vec2 q=vUv*2.0-1.0;float n=fbm(vec2(q.x*3.0+vSeed*15.0,q.y*4.0-uTime));float width=(0.3+vUv.y*0.5)*(0.55+n*0.6);float a=(1.0-smoothstep(width*0.5,width,abs(q.x)))*sin(vUv.y*PI)*smoothstep(0.22,0.62,n);vec3 c=uColor*(.13+n*.34);
          #if TOON == 1
            c=styleColor(uColor*.7,.20+n*.70);a=(1.0-smoothstep(width*.75,width,abs(q.x)))*sin(vUv.y*PI)*smoothstep(.22,.42,n);
          #endif
          gl_FragColor=vec4(c,a*vFade*.42);${output}}`, `attribute vec4 seed;uniform float uTime;varying vec2 vUv;varying float vFade;varying float vSeed;
        void main(){vUv=uv;vSeed=seed.w;float t=uTime,dt=max(0.0,t-seed.w*0.10),a=seed.x*6.28318;float rise=1.0-exp(-dt*8.0),h=uv.y;
          float r=h*rise*(0.35+seed.z*1.0)+dt*0.2;vec3 p=vec3(cos(a)*r,h*rise*(.7+seed.y*1.0)-h*dt*dt*0.75,sin(a)*r);
          p*=uSize;p.y-=1.34;vec4 mv=modelViewMatrix*vec4(p,1.0);mv.x+=position.x*(0.16+h*0.75)*rise*uSize*length(modelMatrix[1].xyz);
          vFade=smoothstep(0.01,0.10,dt)*(1.0-smoothstep(0.25+seed.y*0.15,1.2,dt));gl_Position=projectionMatrix*mv;}`, {}, !1, { CLOUD: 1 });
        instanced(new three.PlaneGeometry(1, 1, 1, 12), 18, 0.045, fans, 2);
        const chips = shader(`uniform vec3 uColor;varying float vFade;varying vec3 vN;void main(){float l=0.3+max(0.0,dot(normalize(vN),normalize(vec3(-0.5,0.8,0.3))));vec3 c=uColor*l*.25;
          #if TOON == 1
            c=styleColor(uColor*.35,l*.65);
          #endif
          gl_FragColor=vec4(c,vFade*uDetail);${output}}`, `attribute vec4 seed;uniform float uTime;varying float vFade;varying vec3 vN;
        void main(){float t=uTime,a=seed.x*6.28318;vec3 p=position*vec3(1.3,0.4,0.8)*(0.4+seed.w);float spin=a+t*7.0;mat2 rot=mat2(cos(spin),-sin(spin),sin(spin),cos(spin));p.xy=rot*p.xy;vec3 n=normal;n.xy=rot*n.xy;vN=normalMatrix*n;
          p+=vec3(cos(a)*t*(0.8+seed.z),max(0.02,(1.8+seed.y*1.8)*t-3.0*t*t),sin(a)*t*(0.8+seed.z));p*=uSize;p.y-=1.35;vFade=smoothstep(0.0,0.05,t)*(1.0-smoothstep(0.55,1.5,t));gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);}`, {}, !1);
        instanced(new three.TetrahedronGeometry(0.075), 28, 0.055, chips, 3);
      }
      if (variant === 3) {
        const pos = [], centers = [], seeds = [], units = [];
        for (let i = 0; i < 18; i++) {
          const seed = i < 9 ? i / 9 : (i - 9 + 0.5) / 9, a = seed * Math.PI * 2, r = i === 0 ? 0 : 0.25 + i % 3 * 0.12, h = 1.3 + i % 4 * 0.35, c = [
            Math.cos(a) * r,
            0,
            Math.sin(a) * r
          ], points = [
            [
              0,
              -0.12,
              0
            ],
            [
              0.19,
              0.4,
              0
            ],
            [
              0,
              0.4,
              0.19
            ],
            [
              -0.19,
              0.4,
              0
            ],
            [
              0,
              0.4,
              -0.19
            ],
            [
              Math.cos(a) * 0.35,
              h,
              Math.sin(a) * 0.35
            ]
          ];
          for (const tri of [
            [
              0,
              2,
              1
            ],
            [
              0,
              3,
              2
            ],
            [
              0,
              4,
              3
            ],
            [
              0,
              1,
              4
            ],
            [
              5,
              1,
              2
            ],
            [
              5,
              2,
              3
            ],
            [
              5,
              3,
              4
            ],
            [
              5,
              4,
              1
            ]
          ]) for (const k of tri)
            pos.push(...points[k]), centers.push(...c), seeds.push(seed), units.push(i);
        }
        const g = new three.BufferGeometry();
        g.setAttribute("position", new three.Float32BufferAttribute(pos, 3)), g.setAttribute("aCenter", new three.Float32BufferAttribute(centers, 3)), g.setAttribute("aSeed", new three.Float32BufferAttribute(seeds, 1)), g.setAttribute("aUnit", new three.Float32BufferAttribute(units, 1)), g.computeVertexNormals();
        const crystal = shader(`uniform vec3 uColor;uniform float uTime;varying vec3 vN;varying vec3 vCrystal;varying float vFade;${noise}
        void main(){float light=0.3+max(dot(normalize(vN),normalize(vec3(-0.6,0.8,0.3))),0.0);
          float n=noise2(vCrystal.xy*8.0+vCrystal.z*5.0);float crack=1.0-smoothstep(0.03,0.12,abs(sin(vCrystal.y*17.0+vCrystal.x*23.0+n*4.0)));
          #if TOON == 1
            crack=1.0-smoothstep(.04,.13,abs(sin(vCrystal.y*7.0+vCrystal.x*9.0+n)));
          #endif
          float fracture=smoothstep(0.10,0.35,uTime)*crack;float dissolve=smoothstep(0.0,0.14,n-(uTime-0.8)*0.65);
          vec3 c=uColor*(0.3+light*0.6+fracture*0.8)+vec3(pow(light,6.0)*0.3);
#if TOON == 1
            c=styleColor(uColor,.14+light*.55+fracture*.22);
          #endif
          gl_FragColor=vec4(c,vFade*dissolve);${output}}`, `attribute vec3 aCenter;attribute float aSeed,aUnit;uniform float uTime,uQuantity;varying vec3 vN;varying vec3 vCrystal;varying float vFade;
        void main(){vCrystal=position;float t=uTime,growth=smoothstep(0.0,0.16,t),flight=max(0.0,t-0.24);vec3 p=position*growth*uSize;float a=aSeed*6.28318;float spin=flight*(aSeed-0.5)*2.0;mat2 rot=mat2(cos(spin),-sin(spin),sin(spin),cos(spin));p.xy=rot*p.xy;vec3 n=normal;n.xy=rot*n.xy;vN=normalMatrix*n;
          p+=aCenter+vec3(cos(a)*flight*1.5,-1.35+flight*(1.3+aSeed)-flight*flight*2.0,sin(a)*flight*1.5);vFade=(1.0-smoothstep(0.8,1.7,t))*step(aUnit,uQuantity-.5);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);}`, {}, !1);
        mesh(g, crystal, 2).name = "ice-shatter-crystals";
      }
      if (variant === 3) {
        const shards = shader(`uniform vec3 uColor;varying float vFade;varying vec3 vN;void main(){float light=0.35+max(dot(normalize(vN),normalize(vec3(-0.6,0.8,0.4))),0.0);vec3 c=uColor*(.7+light);
        #if TOON == 1
          c=styleColor(uColor,light*.7);
        #endif
        gl_FragColor=vec4(c,vFade*uDetail);${output}}`, `
        attribute vec4 seed;uniform float uTime;varying float vFade;varying vec3 vN;
        void main(){float t=uTime,a=seed.x*6.28318;float dt=max(0.0,t-seed.w*0.1);float speed=0.5+seed.z*1.4;vec3 c=vec3(cos(a)*dt*speed,max(-1.32,-1.32+(2.0+seed.y*3.8)*dt-2.4*dt*dt),sin(a)*dt*speed);vec3 p=position;p.y*=2.2;float spin=a+t*2.0;mat2 rot=mat2(cos(spin),-sin(spin),sin(spin),cos(spin));p.xy=rot*p.xy;p*=0.6+seed.z;vN=normalMatrix*normal;vFade=pow(max(0.0,1.0-t/2.8),1.3);gl_Position=projectionMatrix*modelViewMatrix*vec4(c+p,1.0);}
      `, {}, !1);
        instanced(new three.OctahedronGeometry(0.12), Math.ceil(cap * 0.08), 0.08, shards, 2);
      }
      const positions = [], uvs = [], indices = [];
      for (let ray = 0; ray < 10; ray++) {
        const start = positions.length / 3;
        for (let j = 0; j <= 16; j++) for (let side = 0; side < 2; side++)
          positions.push(side * 2 - 1, j / 16, ray / 10 * 2 * Math.PI), uvs.push(side, j / 16);
        for (let j = 0; j < 16; j++) {
          const i = start + j * 2;
          indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
        }
      }
      const jets = new three.BufferGeometry();
      jets.setAttribute("position", new three.Float32BufferAttribute(positions, 3)), jets.setAttribute("uv", new three.Float32BufferAttribute(uvs, 2)), jets.setIndex(indices);
      const jetMaterial = shader(`
      uniform vec3 uColor;uniform float uTime;varying vec2 vUv;${noise}
      void main(){float t=uTime;float side=1.0-smoothstep(0.1,1.0,abs(vUv.x*2.0-1.0));float n=fbm(vec2(vUv.x*4.0,vUv.y*8.0-t*4.0));float mask=smoothstep(0.2,0.75,n+side*0.3);float life=smoothstep(0.0,0.1,t)*(1.0-smoothstep(0.15,0.75,t));vec3 c=uColor*1.5;
      #if TOON == 1
        c=styleHeat(uColor,.25+n*.6);mask=smoothstep(.32,.46,n+side*.3);
      #endif
      gl_FragColor=vec4(c,side*mask*life*(1.0-vUv.y)*0.6);${output}}
    `, `
      uniform float uTime;varying vec2 vUv;
      void main(){vUv=uv;float t=uTime,h=position.y,a=position.z;float growth=1.0-exp(-t*7.0);float height=2.0+sin(a*7.1)*0.7;float rad=h*growth*(0.55+sin(a*4.0)*0.18);
        vec3 p=vec3(cos(a)*rad,-1.35+h*height*growth,sin(a)*rad);float width=(1.0-h)*0.35*growth;
        p.xz+=vec2(-sin(a),cos(a))*position.x*width;p.y-=max(0.0,t-0.5)*h*0.6;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);}
    `, {}, variant !== 2);
      jets.dispose();
      const wave = shader(`
      uniform vec3 uColor;uniform float uTime;varying vec2 vUv;${noise}
      void main(){vec2 p=vUv*2.0-1.0;float r=length(p),t=uTime;float radius=(1.0-exp(-t*3.5))*0.82;float wave=exp(-pow((r-radius)*45.0,2.0));float dust=exp(-pow((r-radius+0.07)*14.0,2.0))*fbm(p*8.0)*0.45;float fade=pow(max(0.0,1.0-t/2.4),2.0);float alpha=(wave*0.7+dust)*fade;
        #if VARIANT == 2
          float corrugation=noise2(p*14.0);float compress=pow(max(0.0,cos((r-radius)*110.0+corrugation*2.0)),12.0);
          float wake=exp(-pow((r-radius+0.055)*20.0,2.0));alpha=(wave*0.24+compress*wake*0.20)*fade*(1.0-smoothstep(0.4,1.1,t));
        #else
          float a=atan(p.y,p.x);alpha=(wave*0.35+band(r-radius*0.55,0.004)*step(0.1,cos(a*12.0)))*fade;
        #endif
        vec3 c=uColor*(.7+wave);
        #if TOON == 1
          c=styleColor(uColor,.35+wave*.5);
        #endif
        gl_FragColor=vec4(c,alpha);${output}}
    `), disc = mesh(new three.PlaneGeometry(7, 7), wave, 2);
      disc.rotation.x = -Math.PI / 2, disc.position.y = -1.36;
    }
  }
  let impactMesh = null, impactGlow = null, impactWisps = null;
  const fireFlightParts = [];
  function buildImpact() {
    return;
    function patch(rows, cols, id, center, point) {
      const base = positions.length / 3;
      for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
        const p = point(i / cols, j / rows);
        positions.push(...p), centers.push(...center), ids.push(id), impactUvs.push(i / cols, j / rows);
      }
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const a = base + j * (cols + 1) + i, b = a + cols + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    function crystal(center, id, length, width) {
      const ray = new three.Vector3(0.25 + Math.sin(id * 2.4) * 0.45, Math.cos(id * 2.39996), Math.sin(id * 2.39996)).normalize(), q = new three.Quaternion().setFromUnitVectors(axis, ray);
      function turn(p) {
        return new three.Vector3(...p).sub(new three.Vector3(...center)).applyQuaternion(q).add(new three.Vector3(...center)).toArray();
      }
      patch(1, 4, id, center, (u, v) => {
        const a = u * Math.PI * 2;
        return turn([
          center[0] + (v ? length : 0),
          center[1] + (v ? 0 : Math.cos(a) * width),
          center[2] + (v ? 0 : Math.sin(a) * width)
        ]);
      }), patch(1, 4, id, center, (u, v) => {
        const a = u * Math.PI * 2;
        return turn([
          center[0] - (v ? width : 0),
          center[1] + (v ? 0 : Math.cos(a) * width),
          center[2] + (v ? 0 : Math.sin(a) * width)
        ]);
      });
    }
  }
  installLifecycle(), buildImpact();
  function setOptions(next = {}) {
    if (disposed) return;
    if (settings = {
      ...settings,
      ...next
    }, spec.quantity) {
      const q = spec.quantity;
      settings.quantity = Number.isFinite(settings.quantity) ? three.MathUtils.clamp(Math.round(settings.quantity), q.min, q.max) : q.default;
    } else delete settings.quantity;
    if (uniforms.uQuantity.value = settings.quantity ?? quantityDefault, spec.panelCount) {
      const p = spec.panelCount;
      settings.panelCount = Number.isFinite(settings.panelCount) ? three.MathUtils.clamp(Math.round(settings.panelCount), p.min, p.max) : p.default;
    } else delete settings.panelCount;
    if (uniforms.uPanelCount.value = settings.panelCount ?? 0, spec.spread) {
      const spread = spec.spread;
      settings.spread = Number.isFinite(settings.spread) ? three.MathUtils.clamp(settings.spread, spread.min, spread.max) : spread.default;
    } else delete settings.spread;
    if (uniforms.uSpread.value = settings.spread ?? 1, spec.crackBloomSpread) {
      const b = spec.crackBloomSpread;
      settings.crackBloomSpread = Number.isFinite(settings.crackBloomSpread) ? three.MathUtils.clamp(settings.crackBloomSpread, b.min, b.max) : b.default;
    } else delete settings.crackBloomSpread;
    if (uniforms.uCrackBloomSpread.value = settings.crackBloomSpread ?? 1, spec.crackBloom) {
      const b = spec.crackBloom;
      settings.crackBloom = Number.isFinite(settings.crackBloom) ? three.MathUtils.clamp(settings.crackBloom, b.min, b.max) : b.default;
    } else delete settings.crackBloom;
    if (uniforms.uCrackBloom.value = settings.crackBloom ?? 1, spec.textureDensity) {
      const t = spec.textureDensity;
      settings.textureDensity = Number.isFinite(settings.textureDensity) ? three.MathUtils.clamp(settings.textureDensity, t.min, t.max) : t.default;
    } else delete settings.textureDensity;
    uniforms.uTextureDensity.value = settings.textureDensity ?? 1, delete settings.spriteChains, uniforms.uSpriteChains.value = settings.spriteChains ? 1 : 0, settings.size = spec.sizeRange ? three.MathUtils.clamp(Number.isFinite(settings.size) ? settings.size : spec.sizeRange.default, spec.sizeRange.min, spec.sizeRange.max) : three.MathUtils.clamp(Number(settings.size) || 1, 0.25, 2), settings.density = three.MathUtils.clamp(Number(settings.density) || 0.125, 0.125, 1), /^#[0-9a-f]{6}$/i.test(settings.color) || (settings.color = spec.color), uniforms.uColor.value.set(settings.color);
    const desired = Math.max(1, Math.round(cap * settings.density)), fixedBillows = variant === 2 ? 7 : 0;
    let remaining = desired - fixedBillows;
    count = fixedBillows;
    for (let i = allocations.length - 1; i >= 0; i--) {
      const item = allocations[i], n = i === 0 ? remaining : Math.min(item.maximum, Math.round(desired * item.weight)), instances = n;
      item.geometry.instanceCount = instances, remaining -= n, count += instances;
    }
    settings.speed = three.MathUtils.clamp(Number(settings.speed) || 1, 0.25, 2), settings.detail = spec.detailRange ? three.MathUtils.clamp(Number.isFinite(settings.detail) ? settings.detail : spec.detailRange.default, spec.detailRange.min, spec.detailRange.max) : three.MathUtils.clamp(Number(settings.detail) || 0.25, 0.25, 2), uniforms.uSize.value = settings.size, uniforms.uDetail.value = settings.detail, uniforms.uDensity.value = settings.density;
    for (const item of coreParts) {
      item.object.scale.copy(item.scale);
      for (const axis2 of item.axes) item.object.scale[axis2] *= settings.size;
      item.object.position.copy(item.position), item.pivot && (item.object.position.y += item.pivot * (1 - settings.size));
    }
    endpoints && applyEndpoints(), syncLifecycle();
  }
  function applyEndpoints() {
    scratch.subVectors(endpoints.end, endpoints.start);
    const length = scratch.length();
    group.position.copy(endpoints.start).add(endpoints.end).multiplyScalar(0.5), length > 0 && group.quaternion.setFromUnitVectors(axis, scratch.normalize()), group.scale.set(length / 4.8, 1, 1), uniforms.uStretch.value = Math.max(1e-3, length / 4.8), group.visible = length > 0;
  }
  function syncLifecycle() {
    spec.burst ? phase = time + 1e-9 >= spec.duration ? "finished" : time + 1e-9 >= spec.duration - lifecycle.end ? "ending" : time + 1e-9 >= lifecycle.start ? "active" : "starting" : stopTime >= 0 ? phase = endTime + 1e-9 >= (impact ? lifecycle.hitEnd ?? lifecycle.end : lifecycle.end) ? "finished" : "ending" : phase = time + 1e-9 >= lifecycle.start ? "active" : "starting";
    const start = stopTime >= 0 ? endStart : Math.min(1, time / lifecycle.start);
    lifeUniforms.uEmitterTime.value = stopTime >= 0 ? stopTime : time, lifeUniforms.uLifeStart.value = start, lifeUniforms.uLifeEnd.value = spec.burst ? Math.max(0, Math.min(1, (time - (spec.duration - lifecycle.end)) / lifecycle.end)) : stopTime >= 0 ? Math.min(1, endTime / lifecycle.end) : 0, lifeUniforms.uLifeStage.value = phase === "active" ? 1 : phase === "starting" ? 0 : 2, lifeUniforms.uImpactAge.value = endTime, lifeUniforms.uImpactProgress.value = Math.min(1, endTime / (lifecycle.hitEnd ?? lifecycle.end)), lifeUniforms.uLifeOrigin.value = endStart, lifeUniforms.uStopTime.value = stopTime, lifeUniforms.uImpact.value = impact ? 1 : 0;
    for (const m of stageOpaque)
      m.transparent = phase !== "active", m.depthWrite = phase === "active";
    for (const p of stagePlanes) p.geometry.setDrawRange(phase === "active" ? 0 : p.steady, phase === "active" ? p.steady : p.transition);
    group.visible = phase !== "finished" && (!endpoints || endpoints.start.distanceToSquared(endpoints.end) > 0), impactMesh && (impactMesh.visible = impact && phase === "ending", impactGlow.visible = impact && phase === "ending" && endTime / lifecycle.end < 0.28);
  }
  function stop() {
    disposed || phase === "ending" || phase === "finished" || spec.burst || (endStart = Math.min(1, time / lifecycle.start), stopTime = time, endTime = 0, syncLifecycle());
  }
  const hitPoint = new three.Vector3(), hitNormal = new three.Vector3(), worldToHit = new three.Matrix4(), hitPlaneMatrix = new three.Matrix3();
  function projectileContact(out) {
    const size = settings.size;
    if (variant === 2) out.set(0.85 + 0.93 * size, 0, 0);
    else if (variant === 3) {
      const quantity = settings.quantity ?? 3, spread = settings.spread ?? 1, start = Math.min(1, time / lifecycle.start), curl = 1 - start * start * (3 - 2 * start);
      let best = -1 / 0;
      for (let i = 0; i < quantity; i++) {
        const a = i * (quantity === 3 ? 2.094395 : Math.PI * 2 / quantity) - time * 3, cx = 0.85 + Math.sin(a * 2) * 0.09 * size, cy = Math.cos(a) * 0.26 * size * spread, cz = Math.sin(a) * 0.26 * size * spread;
        for (let tip = 0; tip < 6; tip++) {
          const axis2 = Math.floor(tip / 2), sign = tip % 2 ? -1 : 1;
          let x = cx + (axis2 === 0 ? sign * 0.182 * size : 0), y = cy + (axis2 === 1 ? sign * 0.078 * size : 0), z = cz + (axis2 === 2 ? sign * 0.078 * size : 0);
          y *= 1 + curl * 0.8, z *= 1 + curl * 0.8, x += Math.sin(y * 7) * curl * 0.4, x > best && (best = x, out.set(x, y, z));
        }
      }
      return out;
    } else out.set(size, 0, 0);
    if (time < lifecycle.start) {
      const start = time / lifecycle.start, grow = start * start * (3 - 2 * start), curl = 1 - grow;
      if (variant === 2) {
        const assemble = Math.ceil((Math.atan2(out.z, out.y) + Math.PI) * 3) * 0.028;
        out.y *= 1 + curl * (0.8 + assemble), out.z *= 1 + curl * (0.8 + assemble), out.x -= curl * (0.2 + assemble);
      } else variant === 3 && (out.y *= 1 + curl * 0.8, out.z *= 1 + curl * 0.8, out.x += Math.sin(out.y * 7) * curl * 0.4);
    }
    return out;
  }
  function hit(position, normal) {
  }
  function update(dt) {
    if (disposed || !Number.isFinite(dt) || dt < 0 || phase === "finished") return;
    const visual = dt * settings.speed;
    time = time + visual, uniforms.uTime.value = time, stopTime >= 0 && (endTime += visual);
    for (const animate of animated) animate();
    syncLifecycle();
  }
  function reset(replay = {}) {
    if (!disposed) {
      if (variation) {
        if (replay.variationSeed !== void 0 && (!Number.isInteger(replay.variationSeed) || replay.variationSeed < 0 || replay.variationSeed > 4294967295)) throw new RangeError("variationSeed must be an unsigned 32-bit integer");
        variation.seed = replay.variationSeed ?? variation.seed + 2654435769 >>> 0, variation.reset();
      }
      time = 0, endTime = 0, stopTime = -1, impact = !1, endStart = 1, phase = "starting", uniforms.uTime.value = 0, impactMesh && (impactMesh.position.set(0, 0, 0), impactGlow.position.set(0, 0, 0)), syncLifecycle(), update(0);
    }
  }
  function prewarm(renderer, camera) {
    if (disposed || !variation) return;
    const visible = [];
    group.traverse((o) => {
      visible.push([o, o.visible]), o.visible = !0;
    });
    const previousTime = uniforms.uTime.value, target = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel(), autoClear = renderer.autoClear, xr = renderer.xr.enabled, scratchTarget = new three.WebGLRenderTarget(1, 1);
    try {
      uniforms.uTime.value = 0.08, group.updateWorldMatrix(!0, !0), renderer.xr.enabled = !1, renderer.compile(group, camera), renderer.setRenderTarget(scratchTarget), renderer.autoClear = !0, renderer.render(group, camera);
    } finally {
      uniforms.uTime.value = previousTime;
      for (const [object, value] of visible) object.visible = value;
      renderer.setRenderTarget(target, face, mip), renderer.autoClear = autoClear, renderer.xr.enabled = xr, scratchTarget.dispose();
    }
  }
  function dispose() {
    if (!disposed) {
      disposed = !0, phase = "finished", group.visible = !1, group.removeFromParent();
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      geometries.clear(), materials.clear(), group.clear();
    }
  }
  return setOptions(settings), update(0), {
    group,
    update,
    setOptions,
    reset,
    dispose,
    stop,
    hit,
    ...variation ? { prewarm } : {},
    get variationSeed() {
      return variation?.seed;
    },
    get settings() {
      return { ...settings };
    },
    get particleCount() {
      return count;
    },
    get elapsed() {
      return time;
    },
    get phase() {
      return phase;
    },
    get finished() {
      return phase === "finished";
    },
    get lifecycle() {
      return { ...lifecycle };
    },
    setDirection(vector, speed = 4) {
    },
    setEndpoints(start, end) {
    }
  };
}
function createWeaponSmearEffect(THREE, spec, options = {}) {
  const spatial = spec.id === "spatial-smear", group = new THREE.Group();
  group.name = spec.id;
  const capacity = 64, lifetime = 0.18, positions = /* @__PURE__ */ new Float32Array(384), uvs = /* @__PURE__ */ new Float32Array(256), ages = /* @__PURE__ */ new Float32Array(128), indices = [], bases = Array.from({ length: capacity }, () => new THREE.Vector3()), tips = Array.from({ length: capacity }, () => new THREE.Vector3()), times = new Float64Array(capacity);
  for (let i = 0; i < capacity; i++)
    if (uvs.set([
      i / 63,
      0,
      i / 63,
      1
    ], i * 4), i < 63) {
      const a2 = i * 2;
      indices.push(a2, a2 + 1, a2 + 2, a2 + 1, a2 + 3, a2 + 2);
    }
  const inverse = new THREE.Matrix4(), base = new THREE.Vector3(), tip = new THREE.Vector3(), localBase = new THREE.Vector3(), localTip = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(), b = new THREE.Vector3();
  let weapon = null, count = 0, time = 0, stoppedAt = -1, disposed = !1, settings;
  const uniforms = {
    uColor: { value: new THREE.Color() },
    uDetail: { value: 1 },
    uDensity: { value: 0.5 }
  }, vertex = "attribute float aAge;varying vec2 vUv;varying float vAge;void main(){vUv=uv;vAge=aAge;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}", fragment = `uniform vec3 uColor;uniform float uDetail,uDensity;varying vec2 vUv;varying float vAge;
    void main(){float age=clamp(vAge,0.0,1.0),y=vUv.y;float fade=pow(1.0-age,1.35);float alpha;vec3 color=uColor;
    #if SMEAR_LAYER == 0
      float lines=0.0;for(int i=0;i<8;i++){float f=float(i);float center=.12+f*.105;float aa=max(fwidth(y),.002);lines+=(1.0-smoothstep(.005,.005+aa,abs(y-center)))*step(f+.5,uDensity*8.0);}
      // Make the fresh leading face readable across the blade, not just at its tip.
      // Retain the actual weapon endpoints and the existing width control.
      float head=1.0-smoothstep(0.0,.28,age);
      float body=mix(.12+.35*y,.42+.12*y,head);
      alpha=(body+lines*.13*uDetail)*smoothstep(0.0,.08,y)*fade;
    #elif SMEAR_LAYER == 1
      alpha=exp(-pow((1.0-y)*7.5,2.0))*.48*uDetail*fade;
    #else
      float aa=max(fwidth(y),.002);alpha=(1.0-smoothstep(.01,.022+aa,1.0-y))*.95*fade;color=mix(uColor,vec3(.86,1.,1.),.8);
    #endif
    if(alpha<.002)discard;gl_FragColor=vec4(color,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`, spatialVertex = vertex.replace("void main(){", "varying vec4 vScreen;void main(){").replace("gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);", "vScreen=projectionMatrix*modelViewMatrix*vec4(position,1.0);gl_Position=vScreen;"), refraction = `uniform float uDetail;varying vec2 vUv;varying float vAge;varying vec4 vScreen;
    uniform sampler2D transmissionSamplerMap;uniform vec2 transmissionSamplerSize;
    void main(){
      // Zero-thickness sheets must not sample the transmission capture while writing it.
      #ifdef FLIP_SIDED
        // uDetail is clamped to a positive value. Keep the original no-write
        // discard at runtime, but retain an output for ANGLE's validation.
        if(uDetail>=0.0)discard;
        gl_FragColor=vec4(0.0);
      #else
      float age=clamp(vAge,0.0,1.0),y=vUv.y;
      float coverage=pow(1.0-age,1.35)*smoothstep(0.0,.08,y)*(1.0-smoothstep(.96,1.0,y));
      if(coverage<.002||vScreen.w<=0.0)discard;
      vec2 screen=vScreen.xy/vScreen.w*.5+.5;
      // Screen derivatives follow the real ribbon, including arbitrary weapon rotations.
      vec2 dx=dFdx(vUv),dy=dFdy(vUv),pixel=vec2(dFdx(screen.x),dFdy(screen.y));
      float det=dx.x*dy.y-dx.y*dy.x;
      if(abs(det)<1e-10)discard;
      vec2 across=vec2(-dy.x,dx.x)/det*pixel,flow=vec2(dy.y,-dx.y)/det*pixel;
      flow=flow/max(length(flow),1e-6)*min(length(across)*.28,.09);
      float band=sin(y*66.0+sin(age*13.0)*1.25-age*19.0);
      float fine=sin(y*157.0+age*33.0)*.12;
      vec2 delta=(flow*(.35+.65*band+fine)+across*(band*.065+fine*.04))*uDetail*coverage;
      vec2 inset=.5/max(transmissionSamplerSize,vec2(1.0));
      float edge=max(0.0,min(min(screen.x-inset.x,1.0-inset.x-screen.x),min(screen.y-inset.y,1.0-inset.y-screen.y)));
      delta*=smoothstep(0.0,max(.04,length(delta)*1.35),edge);
      gl_FragColor=vec4(texture2D(transmissionSamplerMap,clamp(screen+delta,inset,1.0-inset)).rgb,coverage);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #endif
    }`, spatialGlow = fragment.replace("*.48*uDetail*fade", "*.16*uDetail*fade").replace("if(alpha<.002)discard;", `
    #if SMEAR_LAYER == 1
      float lines=0.0;for(int i=0;i<8;i++){float f=float(i),center=.12+f*.105,aa=max(fwidth(y),.002);lines+=(1.0-smoothstep(.004,.004+aa,abs(y-center)))*step(f+.5,uDensity*8.0);}
      alpha+=lines*.055*uDetail*fade;
    #endif
    if(alpha<.002)discard;`), geometries = [], materials = [];
  for (let layer = 0; layer < 3; layer++) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage)), geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2)), geometry.setAttribute("aAge", new THREE.BufferAttribute(ages, 1).setUsage(THREE.DynamicDrawUsage)), geometry.setIndex(indices), geometry.setDrawRange(0, 0), geometries.push(geometry);
    let material;
    spatial && layer === 0 ? (material = new THREE.MeshPhysicalMaterial({
      transmission: 1,
      roughness: 0,
      metalness: 0,
      side: THREE.DoubleSide,
      transparent: !0,
      depthTest: !0,
      depthWrite: !1
    }), material.forceSinglePass = !0, material.uniforms = uniforms, material.vertexShader = spatialVertex, material.fragmentShader = refraction, material.onBeforeCompile = (program) => {
      Object.assign(program.uniforms, uniforms), program.vertexShader = material.vertexShader, program.fragmentShader = material.fragmentShader, material.userData.transmissionUniforms = program.uniforms;
    }, material.customProgramCacheKey = () => material.vertexShader + `
` + material.fragmentShader) : material = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: spatial ? spatialGlow : fragment,
      uniforms,
      defines: { SMEAR_LAYER: layer },
      side: THREE.DoubleSide,
      transparent: !0,
      depthTest: !0,
      depthWrite: !1,
      blending: layer === 0 ? THREE.NormalBlending : THREE.AdditiveBlending
    }), materials.push(material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = spec.id + "-" + [
      "blade",
      "halo",
      "edge"
    ][layer], mesh.frustumCulled = !1, mesh.renderOrder = layer + 1, group.add(mesh);
  }
  function setOptions(next = {}) {
    if (!disposed) {
      settings = {
        color: spec.color,
        size: 1,
        speed: 1,
        detail: 1,
        density: 0.5,
        ...settings,
        ...next
      }, delete settings.quantity, delete settings.spread, delete settings.panelCount;
      for (const key of [
        "size",
        "speed",
        "detail",
        "density"
      ]) settings[key] = THREE.MathUtils.clamp(Number(settings[key]) || (key === "density" ? 0.125 : 0.25), key === "density" ? 0.125 : 0.25, key === "density" || key === "size" ? 1 : 2);
      /^#[0-9a-f]{6}$/i.test(settings.color) || (settings.color = spec.color), uniforms.uColor.value.set(settings.color), uniforms.uDetail.value = settings.detail, uniforms.uDensity.value = settings.density, rebuild();
    }
  }
  function rebuild() {
    group.updateWorldMatrix(!0, !1), inverse.copy(group.matrixWorld).invert();
    for (let i = 0; i < count; i++)
      b.copy(tips[i]), a.copy(tips[i]).lerp(bases[i], settings.size), a.applyMatrix4(inverse), b.applyMatrix4(inverse), a.toArray(positions, i * 6), b.toArray(positions, i * 6 + 3), ages[i * 2] = ages[i * 2 + 1] = Math.min(1, (time - times[i]) / lifetime);
    for (const g of geometries)
      g.attributes.position.needsUpdate = !0, g.attributes.aAge.needsUpdate = !0, g.setDrawRange(0, Math.max(0, count - 1) * 6);
  }
  function removeFirst() {
    for (let i = 1; i < count; i++)
      bases[i - 1].copy(bases[i]), tips[i - 1].copy(tips[i]), times[i - 1] = times[i];
    count--;
  }
  function update(dt) {
    if (!(disposed || !Number.isFinite(dt) || dt < 0 || api.finished)) {
      for (time += dt * settings.speed; count && time - times[0] > lifetime; ) removeFirst();
      if (weapon && stoppedAt < 0) {
        weapon.updateWorldMatrix(!0, !1), base.copy(localBase).applyMatrix4(weapon.matrixWorld), tip.copy(localTip).applyMatrix4(weapon.matrixWorld);
        const length = base.distanceTo(tip);
        Number.isFinite(length) && length > 1e-6 ? ((dt > 0.25 || count && Math.max(base.distanceTo(bases[count - 1]), tip.distanceTo(tips[count - 1])) > length * 3) && (count = 0), (!count || Math.max(base.distanceToSquared(bases[count - 1]), tip.distanceToSquared(tips[count - 1])) > length * length * 1e-10) && (count === capacity && removeFirst(), bases[count].copy(base), tips[count].copy(tip), times[count] = time, count++)) : count = 0;
      }
      rebuild(), group.visible = !api.finished;
    }
  }
  function reset() {
    disposed || (count = 0, time = 0, stoppedAt = -1, group.visible = !0, rebuild());
  }
  function stop() {
    !disposed && stoppedAt < 0 && (stoppedAt = time);
  }
  function attachWeapon(object, { base: root = [
    0,
    0,
    0
  ], tip: end = [
    0,
    1,
    0
  ] } = {}) {
    if (disposed) return api;
    if (!object?.isObject3D) throw new TypeError("attachWeapon requires a THREE.Object3D");
    const read = (value, target) => {
      if (value?.isVector3) target.copy(value);
      else if (Array.isArray(value) && value.length === 3) target.fromArray(value);
      else throw new TypeError("Blade points must be Vector3 or [x,y,z]");
      if (![
        target.x,
        target.y,
        target.z
      ].every(Number.isFinite)) throw new TypeError("Blade points must be finite");
    };
    if (read(root, a), read(end, b), a.distanceToSquared(b) < 1e-12) throw new RangeError("Blade base and tip must differ");
    return localBase.copy(a), localTip.copy(b), weapon = object, reset(), api;
  }
  function detachWeapon() {
    weapon = null, stop();
  }
  function dispose() {
    if (!disposed) {
      disposed = !0, weapon = null, count = 0, group.visible = !1, group.removeFromParent();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      group.clear();
    }
  }
  const api = {
    group,
    update,
    setOptions,
    reset,
    stop,
    dispose,
    attachWeapon,
    detachWeapon,
    hit() {
    },
    setDirection() {
    },
    setEndpoints() {
    },
    get settings() {
      return { ...settings };
    },
    get elapsed() {
      return time;
    },
    get particleCount() {
      return 0;
    },
    get lifecycle() {
      return {
        start: 1e-3,
        end: lifetime
      };
    },
    get phase() {
      return api.finished ? "finished" : stoppedAt >= 0 ? "ending" : time < 1e-3 ? "starting" : "active";
    },
    get finished() {
      return disposed || stoppedAt >= 0 && time - stoppedAt >= 0.179999999;
    }
  };
  return setOptions(options), api;
}
export {
  createBaseEffect,
  createWeaponSmearEffect
};
