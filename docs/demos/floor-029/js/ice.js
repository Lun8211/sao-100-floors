// 冰面：厚度場、三種冰色、破洞與回凍。畫面與規則讀同一份資料
import * as THREE from 'three';
import { clamp, lerp, smooth, noise, fbm } from './util.js';
export const ICE = { GREY: .34, BLUE: .62 };
export const MAXH = 8;
export class IceField {
  constructor({ ox, oz, size, res, fn, y = 0 }) {
    this.ox = ox; this.oz = oz; this.size = size; this.res = res; this.y = y; this.melt = 0;
    const n = res * res; this.base = new Float32Array(n); this.mod = new Float32Array(n); this.perm = new Float32Array(n); this.data = new Uint8Array(n * 4);
    for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) { const x = ox + (i + .5) / res * size, z = oz + (j + .5) / res * size, [t, s] = fn(x, z), k = j * res + i; this.base[k] = t; this.data[k * 4 + 1] = clamp(s) * 255; this.data[k * 4 + 3] = 255; }
    this.tex = new THREE.DataTexture(this.data, res, res, THREE.RGBAFormat); this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.bake(0, 0, res - 1, res - 1);
    this.holes = []; this.dirty = null; this.acc = 0; this.u = { uIce: { value: this.tex }, uIceB: { value: new THREE.Vector3(ox, oz, size) }, uMelt: { value: 0 }, uHoles: { value: Array.from({ length: MAXH }, () => new THREE.Vector4(0, 0, 0, 0)) } };
  }
  bake(x0, y0, x1, y1) { const r = this.res; for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const k = j * r + i; this.data[k * 4] = clamp(this.base[k] + this.mod[k] + this.perm[k]) * 255; } this.tex.needsUpdate = true; }
  at(x, z) {
    const r = this.res, u = (x - this.ox) / this.size * r - .5, v = (z - this.oz) / this.size * r - .5; const i = clamp(Math.floor(u), 0, r - 2), j = clamp(Math.floor(v), 0, r - 2), a = clamp(u - i), b = clamp(v - j), k = j * r + i, g = q => this.base[q] + this.mod[q] + this.perm[q];
    return clamp(lerp(lerp(g(k), g(k + 1), a), lerp(g(k + r), g(k + r + 1), a), b)) - this.melt * .13;
  }
  kind(x, z) { const t = this.at(x, z); return this.hole(x, z) ? 'hole' : t < ICE.GREY ? 'grey' : t < ICE.BLUE ? 'white' : 'blue'; }
  _area(x, z, r, f) { const s = this.res / this.size, cx = (x - this.ox) * s - .5, cz = (z - this.oz) * s - .5, R = r * s, m = this.res - 1; const x0 = clamp(Math.floor(cx - R), 0, m), x1 = clamp(Math.ceil(cx + R), 0, m), y0 = clamp(Math.floor(cz - R), 0, m), y1 = clamp(Math.ceil(cz + R), 0, m); for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const d = Math.hypot(i - cx, j - cz) / R; if (d < 1) f(j * this.res + i, 1 - d * d, i, j); } this.bake(x0, y0, x1, y1); const D = this.dirty; this.dirty = D ? [Math.min(D[0], x0), Math.min(D[1], y0), Math.max(D[2], x1), Math.max(D[3], y1)] : [x0, y0, x1, y1]; }
  crack(x, z, r, amt) { this._area(x, z, r, (k, w, i, j) => { const n = .6 + .8 * noise(i * .7, j * .7); this.mod[k] = Math.max(-1, this.mod[k] - amt * Math.min(1, w * 1.7) * n); }); }
  thicken(x, z, r, to = .9) { this._area(x, z, r, (k, w) => { const t = this.base[k] + this.perm[k], g = lerp(t, to, clamp(w * 2.2)); if (g > t) this.perm[k] += g - t; this.mod[k] *= .2; }); }
  punch(x, z, r, life = 26) { if (this.holes.length >= MAXH) this.holes.shift(); const h = { x, z, r, t: 0, life }; this.holes.push(h); return h; }
  hole(x, z, pad = 0) { for (const h of this.holes) if (Math.hypot(x - h.x, z - h.z) < h.r * h.a - .15 + pad) return h; return null; }
  update(dt, refreeze = .02) {
    for (const h of this.holes) { h.t += dt; h.a = Math.min(smooth(0, .25, h.t), 1 - smooth(h.life - 7, h.life, h.t)); } this.holes = this.holes.filter(h => h.t < h.life);
    this.u.uHoles.value.forEach((v, i) => { const h = this.holes[i]; h ? v.set(h.x, h.z, h.r, h.a) : v.set(0, 0, 0, 0); }); this.u.uMelt.value = this.melt;
    this.acc += dt; if (this.acc > .4 && this.dirty) { const D = this.dirty, s = refreeze * this.acc; let live = false; for (let j = D[1]; j <= D[3]; j++) for (let i = D[0]; i <= D[2]; i++) { const k = j * this.res + i, m = this.mod[k]; if (m < 0) { this.mod[k] = Math.min(0, m + s); live = true; } } this.bake(...D); if (!live) this.dirty = null; this.acc = 0; }
  }
}
// 冰面倒影來自 mirror.js（第 61 層水面倒影的做法），冰的配色和氣泡維持這一層原本的
export const glacier = { tMir: { value: null }, uMirM: { value: new THREE.Matrix4() }, uMirK: { value: 0 }, uGlintD: { value: new THREE.Vector3(0, 1, 0) }, uGlintC: { value: new THREE.Vector3() } };
export function iceMaterial(field, noiseTex, { clip = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .2, metalness: 0, envMapIntensity: 1.15 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, glacier, field.u, { uN: { value: noiseTex }, uT: m.userData.t = { value: 0 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      #define DRIFTK ${clip ? '.0' : '1.'}
      vec4 iceHash(vec2 p){ vec4 q=fract(vec4(p.xyx,p.y)*vec4(.1031,.1030,.0973,.1099)); q+=dot(q,q.wzxy+33.33); return fract((q.xxyz+q.yzzw)*q.zywx); }
      varying vec3 vW; uniform sampler2D uIce,uN; uniform vec3 uIceB; uniform float uMelt,uT; uniform sampler2D tMir; uniform mat4 uMirM; uniform float uMirK; uniform vec3 uGlintD,uGlintC; uniform vec4 uHoles[${MAXH}]; float gR,gW,gMir; vec2 gN;`)
      .replace('#include <map_fragment>', `
      vec2 w=vW.xz; vec4 I=texture2D(uIce,(w-uIceB.xy)/uIceB.z); vec4 n1=texture2D(uN,w*.021),n2=texture2D(uN,w*.093+.3),n3=texture2D(uN,w*.6);
      float th=I.r-uMelt*.13+(n2.r-.5)*.07+(n1.a-.5)*.05;
      vec3 V=normalize(cameraPosition-vW); vec2 px=V.xz/max(V.y,.22);
      float c1=1.-texture2D(uN,w*.034).g, c2=1.-texture2D(uN,(w-px*.35)*.071+.4).g, c3=1.-texture2D(uN,(w-px*1.1)*.018+.7).g;
      c1=smoothstep(.80,1.,c1)*smoothstep(.30,.62,n1.a*.6+n2.r*.4); c2=smoothstep(.86,1.,c2)*.6*(1.-smoothstep(.40,.62,n1.r)); c3=smoothstep(.66,1.,c3)*.38;
      float deep=texture2D(uN,(w-px*2.2)*.012).r;
      vec3 blue=mix(vec3(.004,.026,.044),vec3(.020,.105,.150),smoothstep(.25,.75,deep)); blue+=vec3(.40,.58,.66)*(c1*.50+c2*.38+c3*.26); blue+=vec3(.5,.7,.8)*smoothstep(.93,1.,texture2D(uN,(w-px*.6)*.35).b)*.18;
      vec3 white=mix(vec3(.47,.60,.68),vec3(.72,.80,.85),n2.r)+c1*.10;
      vec3 grey=mix(vec3(.020,.030,.038),vec3(.085,.10,.112),n2.a)+vec3(.10,.12,.13)*smoothstep(.62,.8,n3.a);
      float kb=smoothstep(${(ICE.BLUE - .05).toFixed(2)},${(ICE.BLUE + .04).toFixed(2)},th), kg=1.-smoothstep(${(ICE.GREY - .03).toFixed(2)},${(ICE.GREY + .025).toFixed(2)},th);
      vec3 col=mix(white,blue,kb); col=mix(col,grey,kg);
      float rim=1.-smoothstep(.0,.045,abs(th-${(ICE.GREY + .01).toFixed(2)})); col=mix(col,vec3(.86,.93,.97),rim*.6);
      gR=mix(mix(.52,.11,kb),.05,kg); gR=mix(gR,.6,rim*.6);
      float sn=smoothstep(.42,.62,I.g*(1.-kg*.85)+(n1.r-.5)*.55+(n2.a-.5)*.22); col=mix(col,vec3(.80,.86,.93)*(.93+.1*n3.r),sn); gR=mix(gR,.93,sn);
      gN=(vec2(n3.a,texture2D(uN,w*.6+.37).a)-.5)*mix(.10,.35,sn)*(1.-kg*.6);
      // 冰裡的氣泡一柱一柱疊著凍住，越深越暗；表面有零散的短刮痕；風把細雪吹成一條條貼著冰走
      float cdI=distance(vW,cameraPosition),nearIce=(1.-smoothstep(6.,30.,cdI))*(1.-sn)*(1.-kg);
      if(nearIce>.004){ float fwI=max(length(fwidth(w)),.0015),pearl=0.; vec2 id0=vec2(0.);
        for(int l=0;l<3;l++){ float dl=float(l); vec2 pc=(w-px*(.05+.10*dl))*.80,id=floor(pc),lc=fract(pc); vec4 hb=iceHash(id); float crowd=texture2D(uN,id*.031+.17).r; if(hb.w>smoothstep(.36,.60,crowd)) continue; vec2 of=lc-.5-(hb.xy-.5)*.42; float rad=mix(.03,.15,hb.z*hb.z)*(1.-.16*dl); of.x*=1.+.3*(hb.x-.5); float dd=length(of)*(1.+.07*sin(atan(of.y,of.x)*2.+hb.x*9.)),aw=fwI*.8+.004; float disc=1.-smoothstep(rad-aw,rad+aw,dd),edge=1.-smoothstep(0.,.022+aw,abs(dd-rad*.92)); pearl+=(disc*.42+edge*.50*disc)*(1.-.34*dl)*(1.-smoothstep(.02,.07,fwI)); }
        float scuff=0.; for(int l=0;l<2;l++){ vec2 pc=w*(l==0?.55:.83)+float(l)*7.3,id=floor(pc),lc=fract(pc)-.5; vec4 hb=iceHash(id+31.); if(hb.w>.62) continue; float an=hb.x*6.283; vec2 dr=vec2(cos(an),sin(an)); vec2 q=lc-(hb.yz-.5)*.30; float t=dot(q,dr),o=dot(q,vec2(-dr.y,dr.x))+t*t*(hb.y-.5)*1.6; float len=.10+.24*hb.z,aw=fwI*.7; scuff+=(1.-smoothstep(.003,.007+aw,abs(o)))*(1.-smoothstep(len*.35,len,abs(t)))*min(1.,.006/aw+.25)*(.5+.5*n3.r); }
        col+=nearIce*(vec3(.50,.68,.74)*pearl*kb*.55+vec3(.62,.76,.82)*scuff*.34); gR+=nearIce*scuff*.22; }
      { vec2 wd=vec2(.93,.37),ws=vec2(dot(w,wd),dot(w,vec2(-wd.y,wd.x))); float gust=smoothstep(.46,.72,texture2D(uN,ws*vec2(.0045,.011)-vec2(uT*.010,0.)).r); float sk=texture2D(uN,ws*vec2(.030,.19)-vec2(uT*.075,.02*sin(ws.x*.12+uT*.3))).r*.62+texture2D(uN,ws*vec2(.075,.52)-vec2(uT*.17,0.)).a*.38; float dr=smoothstep(.52,.80,sk)*gust*(1.-sn)*(1.-smoothstep(70.,190.,cdI))*DRIFTK; col=mix(col,vec3(.80,.87,.93),dr*.62); gR=mix(gR,.8,dr*.7); }
      gW=0.; for(int i=0;i<${MAXH};i++){ vec4 h=uHoles[i]; if(h.w>.01){ float d=length(w-h.xy)/h.z+(n2.g-.5)*.16+(n3.r-.5)*.12; float r=h.w; float o=1.-smoothstep(r-.05,r,d); float e=(1.-smoothstep(r+.02,r+.42,d))*(1.-o); col=mix(col,vec3(.83,.92,.97),e*.75*step(.38,n2.g+.25*(1.-d))); gR=mix(gR,.5,e); col=mix(col,vec3(.004,.018,.030),o); gR=mix(gR,.03,o); gN=mix(gN,vec2(sin(w.x*3.+uT*2.),cos(w.y*3.4+uT*1.7))*.05,o); gW=max(gW,o);} }
      gMir=clamp(mix(mix(.30,1.,kb),1.,kg)*(1.-sn)*(1.-rim*.5)+gW*.4,0.,1.);
      ${clip ? `if(length(w)>${clip.toFixed(1)}) discard;` : ''}
      diffuseColor.rgb=col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;')
      .replace('#include <normal_fragment_maps>', 'normal=normalize(normal+(viewMatrix*vec4(gN.x,0.,gN.y,0.)).xyz);').replace('#include <opaque_fragment>', `if(uMirK>.5&&gMir>.02){ vec3 vd=normalize(vW-cameraPosition); float cv=max(-vd.y,0.),F=.04+.96*pow(1.-cv,4.); vec4 mq=uMirM*vec4(vW.x,0.,vW.z,1.); vec2 mu=mq.xy/mq.w+(gN*vec2(.05,.10)+(vec2(n3.r,n2.a)-.5)*vec2(.004,.012))*(1.+.8*(1.-gMir))*min(1.,7./distance(vW,cameraPosition)); if(mu.x>0.&&mu.x<1.&&mu.y>0.&&mu.y<1.){ vec3 rc=texture2D(tMir,mu).rgb; float soft=1.-gMir; rc=mix(rc,(texture2D(tMir,mu+vec2(.004,.010)).rgb+texture2D(tMir,mu+vec2(-.004,-.010)).rgb+rc)/3.,soft); outgoingLight=mix(outgoingLight,rc,clamp(F*gMir*1.12,0.,.94)); } }
      ${clip ? '' : `{ /* 月光與夕陽在冰上拉出一條碎光 */ vec3 vd=normalize(vW-cameraPosition); float cg=distance(vW,cameraPosition),t2=texture2D(uN,w*1.7+.1).a; vec3 ng=normalize(vec3((n3.a-.5)*.16+(t2-.5)*.13+gN.x*.2,1.,(n3.r-.5)*.16+(texture2D(uN,w*1.7+.6).a-.5)*.13+gN.y*.2)); float sp=max(0.,dot(reflect(vd,ng),uGlintD)); float path=pow(max(0.,dot(normalize(vd.xz+1e-4),normalize(uGlintD.xz+1e-4))),40.); outgoingLight+=uGlintC*(pow(sp,150.)*2.6+pow(sp,18.)*.10*path+pow(sp,34.)*.16*path*smoothstep(.45,.75,t2))*mix(1.,.35,sn)*smoothstep(1.,8.,cg); }`}
      #include <opaque_fragment>`).replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a=1.;');
  };
  return m;
}
