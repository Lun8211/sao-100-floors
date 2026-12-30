import {volumeGLSL} from './afterlight.js';
// 先烘好的間接光。做法學第 61 層 gi.js（MIT，SAO 100 Floors Contributors）：每一格記住看得到多少天空、太陽從雪地和牆面彈來多少；
// 冷暖造型光、牆腳和簷下壓暗、只落在看得到天空處的積雪、月光邊緣也是第 61 層的做法，數值照這一層重調；
// 本層另外烘了路燈和窗光（含牆的遮擋和一次彈射），圖的格式、烘焙程式和著色器為重寫。用法見 sao-shared/render/README.md
import * as THREE from 'three';
const HEAD = volumeGLSL+`
uniform sampler2D tGi; uniform vec4 uGiB,uGi; uniform vec3 uGiSun,uGiLamp,uGiLow; uniform vec2 uGiW; uniform vec4 uGfD,uGfK,uGfM; uniform vec3 uGfW,uGfC,uGfU; float giO=1.,giH=9.;
vec3 giT(vec2 p,float x,float y){ return texture2D(tGi,vec2((x+p.x)/3.,1.-(y+p.y)/3.)).rgb; }
// P、N、R：世界座標的位置、法線、反射方向
void giLight(vec3 P,vec3 N,vec3 R,vec3 sky,vec3 grd,inout vec3 irr,inout vec3 ibl,inout vec3 rad){
  vec2 p=(P.xz+N.xz*uGiB.w-uGiB.xy)*uGiB.z,q=min(p,1.-p); float k=uGi.x*smoothstep(0.,.03,min(q.x,q.y)); if(k<=.001) return; p=clamp(p,vec2(.0012),vec2(.9988));
  vec3 g=giT(p,2.,2.); float gh=g.r*40.-4.,h=P.y+N.y*.4-gh,tp=max(12.,g.g*64.-4.-gh+.7),l=h<4.5?clamp((h-.8)/3.7,0.,1.):1.+clamp((h-4.5)/(tp-4.5),0.,1.),i=min(1.,floor(l)),f=l-i; giH=h; k*=1.-smoothstep(tp+3.,tp+26.,h); if(k<=.001) return;
  vec3 s=mix(giT(p,i,0.),giT(p,i+1.,0.),f); float a=s.x*.51; vec2 dh=(s.yz-.5)/.8; float dy=.5*(1.-(1.-2.*min(a,.5))*(1.-2.*min(a,.5))); vec3 d=vec3(dh.x,dy,dh.y);
  float S=clamp(a+dot(d,N),0.,1.),up=.5+.5*N.y,Sr=clamp((a+dot(d,R))/max(.12,.5+.5*R.y),0.,1.); giO=mix(1.,S,k); S*=mix(1.,clamp(.42+S*1.25,0.,1.2),uGfK.y);
  vec3 b=mix(giT(p,i,1.),giT(p,i+1.,1.),f); b*=b/2.2; vec3 w3=max(vec3(0.),1.-abs(vec3(0.,1.,2.)-l)); float lo=dot(giT(p,0.,2.),w3); lo*=lo/2.6; float la=dot(giT(p,1.,2.),w3); la*=la/.55;
  vec3 bn=(b*uGiW.x+uGiLow*lo*uGiW.y)*uGiSun*(1.-.55*N.y);
  irr=max(vec3(0.),irr+(sky*S+grd*uGi.y*(1.-S)+bn*uGi.z-mix(grd,sky,up))*k)+uGiLamp*la*uGi.w*k*(1.+.2*max(0.,N.y)); ibl*=mix(1.,clamp(S/max(up,.1),0.,1.1),k); rad*=mix(1.,.1+.9*Sr,k); rad+=uGiLamp*la*uGi.w*k*.05;
}
// 這一點上方看得到多少天空：積雪、飄雪用
float giOpen(vec3 P){ vec2 p=(P.xz-uGiB.xy)*uGiB.z,q=min(p,1.-p); float k=uGi.x*smoothstep(0.,.03,min(q.x,q.y)); if(k<=.001) return 1.; vec3 g=giT(p,2.,2.); float gh=g.r*40.-4.,h=P.y-gh,tp=g.g*64.-4.; if(P.y>tp-.35) return 1.; float l=clamp((h-.8)/3.7,0.,1.); float a=mix(giT(p,0.,0.).x,giT(p,1.,0.).x,l)*.51; return mix(1.,smoothstep(.10,.34,a),k); }`;
// 積雪：朝天、看得到天空的面蓋一層薄雪；踩得到的地面不加
const FROST = `
if(uGfM.w>.001){ vec3 fP=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz,fN=normalize((vec4(normal,0.)*viewMatrix).xyz); if(fN.y>.12){ vec2 fq=fP.xz*1.9+fP.y*.7; float n=sin(fq.x*1.3+sin(fq.y*1.7))*sin(fq.y*1.1+sin(fq.x*2.3))*.5+.5; float s=smoothstep(.34,.72,fN.y+(n-.5)*.42)*giOpen(fP)*uGfM.w; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.70,.78,.88)*(.88+.16*n),s); roughnessFactor=mix(roughnessFactor,.88,s); metalnessFactor*=1.-s; } }
`;
const CALL = `
#if defined( RE_IndirectDiffuse ) && ( NUM_HEMI_LIGHTS > 0 )
{ vec3 giN=normalize((vec4(geometryNormal,0.)*viewMatrix).xyz),giP=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz,giR=(vec4(reflect(-geometryViewDir,geometryNormal),0.)*viewMatrix).xyz,giRad=vec3(0.);
  #if defined( RE_IndirectSpecular )
  giRad=radiance;
  #endif
  giLight(giP,giN,giR,hemisphereLights[0].skyColor,hemisphereLights[0].groundColor,irradiance,iblIrradiance,giRad);
  if(echoGain>.0)irradiance+=echoAt(giP+giN*.5)*(.78-.22*giN.y);
  { float kd=.5+.5*dot(giN,uGfD.xyz),ku=smoothstep(.5,.95,giN.y); vec3 kt=mix(mix(uGfC,uGfW,kd*kd*(3.-2.*kd)),uGfU,ku); kt*=mix(1.-uGfK.x,1.,max(smoothstep(-.2,2.7,giH),ku))*(1.-uGfK.w*smoothstep(.15,.85,-giN.y)); kt=mix(vec3(1.),kt,uGfD.w*(1.-.68*smoothstep(110.,480.,length(vViewPosition)))); irradiance*=kt;
  #if defined( RE_IndirectSpecular )
  iblIrradiance*=kt;
  #endif
  }
  #if defined( RE_IndirectSpecular )
  radiance=giRad;
  #endif
}
#endif
#include <lights_fragment_end>
if(uGfM.z>.001){ vec3 mN=normalize((vec4(normal,0.)*viewMatrix).xyz),mV=normalize((vec4(vViewPosition,0.)*viewMatrix).xyz); float mW=.5+.5*dot(mN,uGfD.xyz),mU=smoothstep(-.1,.65,mN.y),mF=pow(1.-clamp(abs(dot(mN,mV)),0.,1.),3.); mW*=mW; reflectedLight.indirectSpecular+=vec3(.42,.68,1.16)*uGfM.z*clamp(giO*1.6,.12,1.)*mix(.55,1.45,smoothstep(.015,.16,dot(diffuseColor.rgb,vec3(.3,.6,.1))))*(mU*.03*mW*mW+mF*(.008+.06*mW)*(.25+.75*mU)); }`;
// 環境光的造型：dir 是天最亮的那一邊；w、c、u 是朝那邊、背著、朝天的面各乘什麼顏色；k 是 [牆腳壓暗, 窄處壓暗, -, 簷下壓暗]；moon 是月光邊緣
const FORM = {
  day: { w: [1.24, 1.11, .95], c: [.84, .96, 1.18], u: [1.0, 1.05, 1.12], k: [.42, .25, 0, .45], moon: 0 },
  low: { w: [1.75, 1.06, .62], c: [.52, .60, .90], u: [.80, .90, 1.08], k: [.46, .35, 0, .5], moon: 0 },
  night: { w: [1.30, 1.45, 1.70], c: [.92, .90, .96], u: [.92, 1.05, 1.22], k: [.30, .15, 0, .35], moon: 1 },
  hall: { w: [1.15, 1.05, .95], c: [.80, .88, 1.02], u: [1.05, 1.08, 1.10], k: [.40, .3, 0, .4], moon: 0 } };
const mix3 = (t, a, b, c, l, n) => t.set(...[0, 1, 2].map(i => (a[i] + (b[i] - a[i]) * l) * (1 - n) + c[i] * n));
export class GI {
  constructor() { const blank = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); blank.needsUpdate = true; this.maps = {}; this.done = new WeakSet(); this.n = 0; this.U = { tGi: { value: blank }, uGiB: { value: new THREE.Vector4(0, 0, 1, .9) }, uGi: { value: new THREE.Vector4(0, .42, 1, 1) }, uGiSun: { value: new THREE.Color(0, 0, 0) }, uGiLow: { value: new THREE.Color(1, .80, .60) }, uGiLamp: { value: new THREE.Color(1, .50, .18) }, uGiW: { value: new THREE.Vector2(1, 0) }, uGfD: { value: new THREE.Vector4(0, 1, 0, 1) }, uGfK: { value: new THREE.Vector4() }, uGfM: { value: new THREE.Vector4() }, uGfW: { value: new THREE.Vector3(1, 1, 1) }, uGfC: { value: new THREE.Vector3(1, 1, 1) }, uGfU: { value: new THREE.Vector3(1, 1, 1) } }; }
  add(name, tex, { x0, z0, span, push = .9 }) { tex.colorSpace = THREE.NoColorSpace; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.generateMipmaps = false; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true; this.maps[name] = { tex, b: [x0, z0, 1 / span, push] }; }
  use(name) { const m = this.maps[name]; this.cur = m ? name : null; if (!m) { this.U.uGi.value.x = 0; return; } this.U.tGi.value = m.tex; this.U.uGiB.value.fromArray(m.b); this.U.uGi.value.x = 1; }
  // day、low：白天和黃昏那兩張各幾成；ground：沒有直接晒到時地面色留幾成；bounce、lamp：彈光和燈的倍率
  set({ sun, day = 1, low = 0, ground = .42, bounce = 1, lamp = 1 }) { const u = this.U; if (sun) u.uGiSun.value.copy(sun.color).multiplyScalar(sun.intensity); u.uGiW.value.set(day, low); u.uGi.value.y = ground; u.uGi.value.z = bounce; u.uGi.value.w = lamp; }
  // 造型光：dir 是太陽或月亮的方向，low、night 是黃昏和夜裡各幾成；hall 給室內
  form({ dir, low = 0, night = 0, hall = false, frost = 1 }) { const u = this.U, D = FORM.day, L = FORM.low, N = FORM.night, H = FORM.hall; const v = u.uGfD.value; v.set(dir.x, Math.max(.22, dir.y * .5), dir.z, 0); v.multiplyScalar(1 / Math.hypot(v.x, v.y, v.z)); v.w = 1; if (hall) { u.uGfW.value.fromArray(H.w); u.uGfC.value.fromArray(H.c); u.uGfU.value.fromArray(H.u); u.uGfK.value.fromArray(H.k); u.uGfM.value.set(0, 0, 0, 0); return; } mix3(u.uGfW.value, D.w, L.w, N.w, low, night); mix3(u.uGfC.value, D.c, L.c, N.c, low, night); mix3(u.uGfU.value, D.u, L.u, N.u, low, night); u.uGfK.value.fromArray([0, 1, 2, 3].map(i => (D.k[i] + (L.k[i] - D.k[i]) * low) * (1 - night) + N.k[i] * night)); u.uGfM.value.set(0, 0, night, frost); }
  // 把間接光接到一棵物件底下的標準材質；同一個材質只接一次，要在第一次編譯前叫
  attach(root, frost = null) { const U = this.U; root.traverse(o => { if (!o.isMesh || o.userData.noGI) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (!m || !m.isMeshStandardMaterial || this.done.has(m) || m.userData.noGI) continue; this.done.add(m); this.n++; const f = m.onBeforeCompile, k = m.customProgramCacheKey.call(m), fr = !!frost && frost.test(m.name || o.name) && !m.transparent && !m.alphaTest; m.onBeforeCompile = function (s, r) { f.call(this, s, r); if (!s.fragmentShader.includes('#include <lights_fragment_end>')) return; Object.assign(s.uniforms, U); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD).replace('#include <lights_fragment_end>', CALL).replace('diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.84,.91)', 'gSn*=.12+.88*giOpen(vWp); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.84,.91)'); if (fr && !s.fragmentShader.includes('float gSn')) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', FROST + '#include <emissivemap_fragment>'); }; m.customProgramCacheKey = () => k + '|gi' + (fr ? 'f' : ''); m.needsUpdate = true; } }); return this; }
}
