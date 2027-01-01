// 負舟霜犎的身體：四隻腳踩在哪裡就留在哪裡（反向運動學），重心、頭、背上的船用彈簧接著晃
import * as THREE from 'three';
import { clamp, lerp, smooth, wrapA, TAU } from './util.js';
import { pbr } from './fabric.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), v0 = V(), v1 = V(), v2 = V(), J = V(), T = V(), K = V(), D = V(), F = V(), q0 = Q(), q1 = Q(), q2 = Q(), qp = Q(), E = new THREE.Euler(), M = new THREE.Matrix4(), ONE = V(1, 1, 1);
class Spring { constructor(x = 0) { this.x = x; this.v = 0; } to(t, w, z, dt) { const n = Math.ceil(w * dt / .35) || 1, h = dt / n; for (let i = 0; i < n; i++) { this.v += (w * w * (t - this.x) - 2 * z * w * this.v) * h; this.x += this.v * h; } return this.x; } }
export const REST = { y: 0, z: 0, x: 0, pit: 0, rol: 0, yw: 0, cp: 0, ny: 0, np: 0, nr: 0, jaw: 0, rear: 0 };
const CH = Object.keys(REST);
// 走：左後、左前、右後、右前依序；跑：後腳先蹬、前腳接著撲
const LEG = [['HL', 0, 0], ['FL', .25, .50], ['HR', .5, .13], ['FR', .75, .63]];
export class BeastRig {
  constructor(boss, SC) {
    this.o = boss; const b = this.b = boss.b; this.SC = SC; this.s = {}; for (const k of CH) this.s[k] = new Spring(); this.T = { ...REST }; this.w = 8; this.zt = .72; this.wk = {}; this.ph = 0; this.t = 0; this.shk = 0; this.air = 0; this.h = 0; this.sink = 0; this.front = 'plant'; this.hind = 'plant'; this.fw = 0; this.hw = 0; this.pw = Q(); this.yaw0 = boss.yaw; this.v0 = V();
    this.hull = new THREE.Group(); b.Spine.add(this.hull); this.bank=new Spring();this.lunge=new Spring();this.rx = new Spring(); this.rz = new Spring(); this.ry = new Spring(); this.press = [new Spring(), new Spring(),new Spring()]; this.sw = [new Spring(), new Spring(), new Spring()]; this.sway = V(); this.kick = { r: 0, p: 0 };
    boss.root.updateMatrixWorld(true); const inv = M.copy(boss.root.matrixWorld).invert().clone(), at = n => V().setFromMatrixPosition(b[n].matrixWorld).applyMatrix4(inv); this.R = {}; for (const n in b) this.R[n] = b[n].position.clone();
    this.legs = LEG.map(([n, a, g]) => { const A = at(n + '1'), B = at(n + '2'), C = at(n + '3'); return { n, off: [a, g], fr: n[0] === 'F', side: n[1] === 'L' ? 1 : -1, b1: b[n + '1'], b2: b[n + '2'], b3: b[n + '3'], u: A.distanceTo(B), l: B.distanceTo(C), d1: B.clone().sub(A).normalize(), d2: C.clone().sub(B).normalize(), hx: C.x, hz: C.z, ay: C.y, ch: C.clone().sub(at('Chest')), f: V(), y: 0, pit: 0, s: -1, from: V(), to: V(), dur: .3, in: false }; }); this.plant();
  }
  // 把腳直接擺回身體底下
  plant() { const o = this.o, c = Math.cos(o.yaw), s = Math.sin(o.yaw); for (const l of this.legs) { l.f.set(o.p.x + c * l.hx + s * l.hz, 0, o.p.z - s * l.hx + c * l.hz); l.s = -1; l.y = 0; l.pit = 0; } this.yaw0 = o.yaw; this.p0 = o.p.clone(); }
  hit(dx, dz, k) { const o = this.o, s = Math.sin(o.yaw), c = Math.cos(o.yaw), side = dx * c - dz * s, fw = dx * s + dz * c; this.s.rol.v -= side * k * 1.5; this.s.x.v += side * k * 1.1; this.s.pit.v += fw * k * .6; this.s.np.v += k * 1.9; this.s.ny.v += side * k * 2.2; this.rz.v += side * k * 2; }
  slam(k) { this.press[0].v+=k*3.6; this.press[1].v+=k*2.1; this.s.y.v -= 5.5 * k; this.s.np.v += 4 * k; this.rx.v += 2.6 * k; this.sw[1].v -= 7 * k; }
  // 每幀：先算身體，再用腳去配
  update(dt, vx, vz) {
    const o = this.o, b = this.b, R = this.R, S = this.s, SC = this.SC, t = this.t += dt, sp = Math.hypot(vx, vz), cy = Math.cos(o.yaw), sy = Math.sin(o.yaw), fwd = vx * sy + vz * cy, idt = 1 / Math.max(dt, 1e-3); const dy = wrapA(o.yaw - this.yaw0) * idt; this.yaw0 = o.yaw; const ax = clamp((vx - this.v0.x) * idt, -40, 40), az = clamp((vz - this.v0.z) * idt, -40, 40); this.v0.set(vx, 0, vz); const af = ax * sy + az * cy, as = ax * cy - az * sy;
    const run = smooth(6, 12, sp), mv = smooth(.2, 1.1, sp), L = lerp(2.9, 9.4, run), f = sp / L; this.ph = (this.ph + dt * f) % 1; const P = this.ph * TAU, br = Math.sin(t * 1.55), G = this.T;
    for (const k of CH) S[k].to(G[k], this.wk[k] ?? this.w, this.zt, dt);
    // 走路的起伏：每踏一步身體往那一側壓；奔跑時脊椎一伸一縮
    const wa = mv * (1 - run), bob = wa * (.055 * Math.cos(P * 2 + .6) - .03) + run * .26 * Math.sin(P + .4), rolW = wa * .050 * Math.sin(P + .8), pitG = run * .15 * Math.sin(P - .5), flex = run * .20 * Math.sin(P + .7), nod = wa * .085 * Math.sin(P * 2 + 1.5) + run * .16 * Math.sin(P + 2.2);
    const shk = this.shk, tw = t * 25, rear = S.rear.x, sway = (1 - mv) * .02 * Math.sin(t * .8); this.lag = lerp(this.lag || 0, clamp(-dy * .10, -.45, .45), 1 - Math.exp(-9 * dt));
    // 前後蹄落地的衝量分開傳到肩胛和髖部，對側稍晚回正。蹄位由原 IK 鎖在冰面。
    const fore=this.press[0].to(0,15,.48,dt),aft=this.press[1].to(0,13,.53,dt);
    const roll=this.press[2].to(0,12,.61,dt);
    // 重心在彎道內收，急煞時胸口向前壓，卸船後恢復得更快。
    const mass=o.phase===1?1:o.phase===2?.81:.62;
    const bank=this.bank.to(clamp(as*.006+dy*mv*.061,-.21,.21)*mass,11,.76,dt);
    const brace=this.lunge.to(clamp(-af*.0051,-.095,.17)*mass,12/mass,.59,dt);
    const X = (n, x, y, z) => b[n] && b[n].rotation.set(x, y, z, 'YXZ'); b.Hips.position.set(R.Hips.x + (S.x.x + sway) / SC, R.Hips.y + (S.y.x - aft - .66*Math.max(0,brace) + bob + br * .014 - rear * .62 + this.h) / SC, R.Hips.z + (S.z.x - clamp(af, -16, 16) * .010 - rear * .30) / SC);
    X('Hips', S.pit.x + pitG - rear * .74, -S.yw.x * .35 + wa * .04 * Math.sin(P), S.rol.x + bank*.55 - roll*.45 + rolW + shk * .15 * Math.sin(tw - 1.3)); X('Spine', -rear * .20 + flex * .55 + br * .006 - S.pit.x * .15, S.yw.x * .6, shk * .10 * Math.sin(tw - .7)); X('Chest', S.cp.x + brace + (fore-aft)*.29 - rear * .08 + flex * .5 + br * .022, S.yw.x * .75 - wa * .05 * Math.sin(P), shk * .13 * Math.sin(tw) + bank*.45 - roll*.55 - S.rol.x * .3);
    b.Chest.position.y=R.Chest.y+(aft-fore)*.71/SC;
    b.Chest.scale.set(1+.014*br+.21*fore,1-.095*fore+.009*br,1);
    const np = S.np.x - .53*brace - fore*.23 + nod - S.pit.x * .55 + rear * .42, ny = clamp(S.ny.x + this.lag, -1.5, 1.5); X('Neck', np * .55 + br * .012, ny * .48, S.nr.x * .3 + shk * .16 * Math.sin(tw + .6)); X('Head', np * .45 + br * .016, ny * .52, S.nr.x * .7 - bank*.64 - ny * .16 + shk * .22 * Math.sin(tw + 1.1)); X('Jaw', .04 + Math.max(0, S.jaw.x) * .52 + .02 * br, 0, 0); X('Tail', .12 - S.rear.x * .5 + run * .5, Math.sin(t * 2.1) * .28 + this.lag * 1.4, 0);
    // 背上的船很重：慢半拍、晃過頭、再回來
    this.rx.to(clamp(-af * .006 + S.pit.v * .035, -.14, .14), 5.2, .26, dt); this.rz.to(clamp(as * .008 - S.rol.v * .045 + dy * .02, -.17, .17), 4.6, .24, dt); this.hull.rotation.set(this.rx.x, 0, this.rz.x + shk * .12 * Math.sin(tw - 2)); this.hull.position.y = Math.abs(this.rz.x) * .35;
    // 毛被身體甩動
    this.sw[0].to(clamp(-(vx * cy - vz * sy) * .05 - S.rol.v * .16 - dy * .10, -.6, .6), 9, .28, dt); this.sw[1].to(clamp(-S.y.v * .10, -.5, .5), 11, .25, dt); this.sw[2].to(clamp(-fwd*.037-af*.007,-.66,.39),8,.41,dt); this.sway.set(this.sw[0].x + shk * .5 * Math.sin(tw + 1), this.sw[1].x+.47*fore, this.sw[2].x);
    this.feet(dt, vx, vz, sp, f, run); o.root.position.y = 0; b.Hips.parent.updateWorldMatrix(true, false); b.Hips.updateMatrixWorld(true); this.ik(dt);
  }
  feet(dt, vx, vz, sp, f, run) {
    const o = this.o, c = Math.cos(o.yaw), s = Math.sin(o.yaw), duty = lerp(.66, .34, run), g = run > .5 ? 1 : 0, moving = sp > .45, spin = Math.abs(o.spinV || 0); let busy = 0; for (const l of this.legs) if (l.s >= 0) busy++; const k = 1 - Math.exp(-14 * dt); this.fw += ((this.front === 'plant' ? 0 : 1) - this.fw) * k; this.hw += ((this.hind === 'plant' ? 0 : 1) - this.hw) * k;
    for (const l of this.legs) {
      const wd = o.wide || 0, hx = l.hx + l.side * wd, hz = l.hz + (l.fr ? wd * .6 : -wd * .5), H = v0.set(o.p.x + c * hx + s * hz, 0, o.p.z - s * hx + c * hz), off = (l.fr ? this.front : this.hind) !== 'plant' || this.air > .3;
      if (off) { l.s = -1; l.f.copy(H); l.y = 0; l.loose = true; continue; } if (l.loose) { l.loose = false; l.f.copy(H); }
      if (moving && !o.skid) { const lp = (this.ph + l.off[g]) % 1, In = lp < 1 - duty; if (In && !l.in && l.s < 0) { l.s = 0; l.from.copy(l.f); l.dur = (1 - duty) / f; l.gait = true; } l.in = In; if (l.s >= 0 && l.gait) { const left = (1 - l.s) * l.dur; l.to.copy(H).add(v1.set(vx, 0, vz).multiplyScalar(left + duty / f * .46)); } }
      if (l.s < 0) { const e = Math.hypot(H.x - l.f.x, H.z - l.f.z); if (e > 3.4) l.f.copy(H); else if (o.skid) l.f.addScaledVector(v1.set(vx, 0, vz), dt); else if (!moving && e > (busy ? .75 : .30) && busy < (spin > 2 ? 3 : 2)) { l.s = 0; l.gait = false; l.from.copy(l.f); l.dur = spin > 2 ? .13 : .30; busy++; } }
      if (l.s >= 0) { if (!l.gait) l.to.copy(H).add(v1.set(vx, 0, vz).multiplyScalar(.12)); l.s += dt / l.dur; const q = clamp(l.s), e = q * q * (3 - 2 * q); l.f.lerpVectors(l.from, l.to, e); l.y = Math.pow(Math.sin(Math.PI * Math.pow(q, .82)), .9) * (l.gait ? lerp(.44, .85, run) : .34); l.pit = Math.sin(Math.PI * q) * lerp(1.0, -.35, q) * (l.fr ? 1 : .8); if (l.s >= 1) { l.s = -1; l.y = l.pit = 0; const impact=l.gait?.95+run*.91:.42;
          this.press[l.fr?0:1].v+=impact;
          this.press[2].v+=l.side*impact*.53;
          o.step && o.step(l, l.gait ? .4 + run * .6 : .3); } }
    }
  }
  ik() {
    const o = this.o, yaw = o.yaw, c = Math.cos(yaw), s = Math.sin(yaw), qy = this.pw.setFromAxisAngle(v1.set(0, 1, 0), -yaw), t = this.t, loc = w => w.set((w.x - o.p.x) * c - (w.z - o.p.z) * s, w.y, (w.x - o.p.x) * s + (w.z - o.p.z) * c);
    for (const l of this.legs) {
      J.setFromMatrixPosition(l.b1.matrixWorld); loc(J); const w = l.fr ? this.fw : this.hw; T.copy(l.f); T.y = l.y + l.ay; loc(T);
      if (w > .001) { // 離地的腳：前腳收在胸前划動，或扒著冰緣
        const m = l.fr ? this.front : this.hind; if (m === 'claw') { const a = t * 5.2 + (l.side > 0 ? 0 : Math.PI); K.set(l.hx * 1.25, l.ay + .22 + Math.max(0, Math.cos(a)) * .95 - this.sink * .0, l.hz + 1.55 + Math.sin(a) * .75); } else if (m === 'fold') K.set(l.hx * 1.12, .34, l.hz + (l.fr ? .95 : .55)); else if (m === 'paw') { const a = this.paw || 0; l.side < 0 ? K.set(l.hx, l.ay + Math.max(0, Math.sin(a)) * .85, l.hz + .25 + Math.cos(a) * .85) : K.copy(T); } else { D.set(l.ch.x * .95, l.ch.y * .52 + .16 * Math.sin(t * 9 + l.side * 1.4), l.ch.z + (l.fr ? 1.25 : -.9) + .22 * Math.cos(t * 9 + l.side * 1.4)).divideScalar(this.SC).applyMatrix4(this.b[l.fr ? 'Chest' : 'Hips'].matrixWorld); if (!l.fr) D.y = Math.max(D.y, .3); K.copy(loc(D)); } T.lerp(K, w); }
      D.copy(T).sub(J); let d = D.length(); D.divideScalar(d); const hi = l.u + l.l - .012, lo = Math.abs(l.u - l.l) + .05; if (d > hi || d < lo) { d = clamp(d, lo, hi); T.copy(J).addScaledVector(D, d); } const ca = clamp((l.u * l.u + d * d - l.l * l.l) / (2 * l.u * d), -1, 1), sa = Math.sqrt(1 - ca * ca); F.set(l.side * .10, 0, 1).addScaledVector(D, -(D.x * l.side * .10 + D.z)).normalize(); K.copy(J).addScaledVector(D, l.u * ca).addScaledVector(F, l.u * sa);
      q1.setFromUnitVectors(l.d1, v1.copy(K).sub(J).normalize()); q2.setFromUnitVectors(l.d2, v2.copy(T).sub(K).normalize()); l.b1.parent.matrixWorld.decompose(v1, qp, v2); qp.premultiply(qy).invert(); l.b1.quaternion.copy(qp).multiply(q1); l.b2.quaternion.copy(q0.copy(q1).invert()).multiply(q2); q1.setFromEuler(E.set((l.pit + (w > .5 && (l.fr ? this.front : this.hind) !== 'claw' ? .9 : 0)) * .9, 0, 0)); l.b3.quaternion.copy(q0.copy(q2).invert()).multiply(q1); l.b1.updateMatrixWorld(true);
    }
  }
}
// 皮、毛、角、眼：毛束在著色器裡切成一根根的毛絲
// 蛻變的發光：毛染在毛尖，其他部位只走金色裂紋
const form=kind=>kind==='eye'||kind==='rope'?'':`if(uForm>0.){float rg=clamp((vB.z+4.6)/9.6,0.,1.),pass_=uForm*1.2-(1.-rg);
              float on=smoothstep(0.,.12,pass_),lead=exp(-pow(pass_*11.,2.))*smoothstep(0.,.06,uForm)*(1.-smoothstep(.94,1.,uForm));
              vec3 hueA=mix(vec3(.10,.14,.80),vec3(.78,.045,.13),smoothstep(0.,.50,rg)),hue=mix(hueA,vec3(1.,.50,.10),smoothstep(.42,.92,rg));
              float net=abs(texture2D(uN,vB.zy*vec2(.17,.21)+vB.x*.09).a-.5),kin=1.-smoothstep(.006,.034,net);
              float beat=.78+.22*sin(uT*2.6-rg*6.);
  totalEmissiveRadiance+=hue*on*beat*${kind==='fur'?'(.03+.50*pow(clamp(tip,0.,1.),2.6))':'.05'}+vec3(1.5,.86,.30)*kin*on*beat*${kind==='fur'?'.55':'.9'}+vec3(2.2,1.7,1.)*lead;}`;
export function beastSkin(model, tex, noise, low=false) {
  const U = { uForm:{value:0}, uVein:{value:0}, uN: { value: noise }, uSw: { value: V() }, uT: { value: 0 }, uFl: { value: 0 }, uHot: { value: 0 }, uDis: { value: 0 }, uRim: { value: new THREE.Color('#9cc8ff') }, uRk: { value: .5 } }; const wood = pbr(tex.wood_d, tex.wood_n, { mean: [.116, .025, .010], sat: .12, k: 1.6, side: THREE.DoubleSide, color: new THREE.Color(.92, .94, .98) }), iron = pbr(tex.iron_d, tex.iron_n, { mean: [.050, .034, .013], sat: .3, metalness: .7, color: new THREE.Color(1.2, 1.15, 1.1), side: THREE.DoubleSide });
  const near = '{ float nd=smoothstep(1.4,3.6,length(vViewPosition)); if(nd<1.&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>nd) discard; }\n'; const dis = near + `{ float dn=texture2D(uN,vB.xz*.16+vB.y*.11).a*.55+texture2D(uN,vB.xy*.5).r*.25+clamp(vB.y/5.5,0.,1.)*.35; float dk=uDis*1.35-.08; if(dn<dk) discard; totalEmissiveRadiance+=vec3(.35,.85,1.6)*4.*(1.-smoothstep(0.,.09,dn-dk))*step(.001,uDis); }`;
  for (const m of [wood, iron]) { const f = m.onBeforeCompile, k = m.customProgramCacheKey(); m.customProgramCacheKey = () => k + 'near'; m.onBeforeCompile = s => { f(s); s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + near); }; }
  model.traverse(o => {
    if (!o.isMesh) return; const kind = o.name.startsWith('BossFur') ? 'fur' : o.name.startsWith('BossBody') ? 'hide' : o.name.startsWith('BossHorn') ? 'horn' : o.name.startsWith('BossEye') ? 'eye' : o.name.startsWith('BossRope') ? 'rope' : o.name === 'KeelIce' ? 'ice' : o.name === 'Anchor' ? 'iron' : 'wood';
    if (kind === 'wood') { o.material = wood; return; } if (kind === 'iron') { o.material = iron; return; } if (kind === 'ice') { o.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .07, envMapIntensity: 1.7, emissive: '#16405a', emissiveIntensity: .5 }); return; }
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: { fur: .78, hide: .82, horn: .42, eye: .12, rope: .9 }[kind], side: kind === 'fur' ? THREE.DoubleSide : THREE.FrontSide }); if (kind === 'eye') m.emissive.set('#ffffff'); m.defines = { USE_UV: '' }; const Dq = { value: o.isSkinnedMesh ? o.skeleton.boneInverses[Math.max(0, o.skeleton.bones.findIndex(b => b.name === 'Root'))] : new THREE.Matrix4() }; m.customProgramCacheKey = () => 'beast' + kind+(low?'lite':'');
    m.onBeforeCompile = s => { Object.assign(s.uniforms, U, { uDq: Dq }); s.vertexShader = 'varying vec3 vB,vBn; uniform mat4 uDq; uniform vec3 uSw; uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nvB=(uDq*vec4(position,1.)).xyz; vBn=normalize(normal);\n${kind === 'fur' ? `float vv=uv.y*uv.y, iq=1./length(uDq[0].xyz);
      float wave=dot(vB,vec3(1.7,.85,1.41))-uT*3.1;
      float ripple=sin(wave)+.45*sin(2.2*wave+vB.x*3.);
      float lift=clamp(length(uSw),0.,1.);
      vec3 comb=vec3(.09*ripple,.035*sin(wave+.6),-.17+.068*cos(wave*.78));
      vec3 drag=uSw*(.52+.15*sin(vB.z*1.43+vB.y));
      transformed+=(drag+comb*(.52+lift)+vec3(0.,-.12,0.))*vv*iq;` : ''}`);
      const head = `varying vec3 vB,vBn; uniform sampler2D uN; uniform float uT,uFl,uHot,uDis,uRk,uVein,uForm; uniform vec3 uRim; float hs(float n){ return fract(sin(n*91.17)*4375.85); } float pelt(vec3 p){ vec3 w=abs(normalize(vBn)); w/=w.x+w.y+w.z; return texture2D(uN,vec2(p.z*1.35,p.y*.20)).a*w.x+texture2D(uN,vec2(p.x*1.35,p.z*.20)).a*w.y+texture2D(uN,vec2(p.x*1.35,p.y*.20)).a*w.z; }\n`;
      const col = { hide: 'diffuseColor.rgb*=vColor.rgb; float pe=pelt(vB); float face=smoothstep(4.25,4.7,vB.z); float wr=texture2D(uN,vB.xy*.55+vB.z*.3).a; diffuseColor.rgb*=mix(.45+1.15*pe,.95+.75*wr,face);',
        fur: `// 分離底絨與細毛，遠處依像素寬度合併細絲，避免鏡頭移動時明暗跳動。
          float tip=vUv.y, root=vColor.a;
          float x=vUv.x*10.+root*19.+.34*sin(tip*4.7+root*14.)+.18*tip*sin(uT*3.+root*31.);
          float px=fwidth(x), fine=1.-smoothstep(.16,.66,px);
          float h=hs(floor(x)+floor(root*79.));
          float lengthK=mix(.92,.35+.67*h,fine);
          float edgeX=abs(vUv.x-.5)*2.;
          float taper=smoothstep(.22,1.,tip);
          if(tip>lengthK+.06 || edgeX>1.04-.68*taper || abs(fract(x)-.5)>.51-fine*.34*taper)discard;
          float bend=(fract(x)-.5)*fine;
          float strand=1.-smoothstep(.2,.48,abs(bend));
          float lightness=mix(.74,.43+.54*h+.31*strand,fine);
          float frost=smoothstep(.39,1.,tip)*(.69+.31*mix(.5,h,fine));
          float mantle=smoothstep(.12,1.,vB.y*.28+vB.z*.043);
          float veil=.75+.25*sin(vB.z*2.9+vB.y+vB.x*.55);
          lightness*=.65+.4*mantle;
          lightness*=.83+.17*veil;
          diffuseColor.rgb=mix(vec3(.032,.049,.082),vColor.rgb*vec3(.57,.68,.79),.65);
          diffuseColor.rgb*=lightness*(.57+.63*smoothstep(.0,.78,tip));
          diffuseColor.rgb+=vec3(.062,.111,.17)*frost*mantle;
          diffuseColor.rgb*=mix(vec3(1.),vec3(1.34,.81,.56),uHot*.78);`,
        horn: 'diffuseColor.rgb*=vColor.rgb; float hr=texture2D(uN,vB.xy*vec2(.9,.35)+vB.z*.5).a; float ck=texture2D(uN,vB.zy*.9+vB.x*.4).r; diffuseColor.rgb*=.62+.75*hr; diffuseColor.rgb*=mix(.55,1.,smoothstep(.34,.46,ck));', eye: 'diffuseColor.rgb*=vColor.rgb;', rope: 'diffuseColor.rgb*=vColor.rgb*(.7+.6*texture2D(uN,vUv*vec2(1.,.35)).a);' }[kind];
      const nrm = { hide: `{ vec3 e=vec3(.045,0.,0.); float a=pelt(vB); vec3 tl=vec3(a-pelt(vB+e.xyy),(a-pelt(vB+e.yxy))*.4,a-pelt(vB+e.yyx))*3.2*(1.-face*.6); float b0=texture2D(uN,vB.xy*.55+vB.z*.3).a,b1=texture2D(uN,vB.xy*.55+vB.z*.3+.02).a; normal=normalize(normal+mat3(viewMatrix)*tl*.5+vec3(b0-b1)*face*1.6); }`, fur: 'normal=normalize(normal+normalize(cross(normal,normalize(vViewPosition))+vec3(1e-4))*bend*.51);', horn: 'normal=normalize(normal+vec3(hr-.5,ck-.5,0.)*.7);', eye: '', rope: '' }[kind];
      // 手機層毛使用單向天光、冰面反光與輪廓光，避免每根毛重複跑金屬與多光源計算。
      if(low&&kind==='fur'){
        s.fragmentShader=head+`
          #include <common>
          #include <color_pars_fragment>
          #include <uv_pars_fragment>
          varying vec3 vViewPosition;
          varying vec3 vNormal;
          void main(){
            vec4 diffuseColor=vec4(1.);
            ${col}
            vec3 normal=normalize(vNormal);
            float edge=1.-abs(dot(normal,normalize(vViewPosition)));
            vec3 worldN=normal*mat3(viewMatrix);
            float under=smoothstep(.3,4.4,vB.y);
            float sun=.45+.62*max(0.,dot(worldN,vec3(.32,.87,.37)))+.31*under;
            vec3 light=mix(vec3(.46,.6,.86),vec3(1.18,1.33,1.58),sun);
            vec3 base=diffuseColor.rgb*light*(.54+.65*under);
            vec3 totalEmissiveRadiance=uRim*edge*edge*(.054+.033*uRk)*under;
            totalEmissiveRadiance+=vec3(1.,.4,.16)*(uFl+.035*uHot);
            if(uVein>.0){
              float seam=abs(fract(vB.y*1.5+vB.z*.46+texture2D(uN,vB.xy*.36).a*2.)-.5);
              totalEmissiveRadiance+=uRim*uVein*(1.-smoothstep(.004,.04,seam))*under;
            }
            if(uForm>0.){ // 蛻變：由頭往尾，毛尖染上彩玻璃的顏色，底下透出金色裂紋
              float rg=clamp((vB.z+4.6)/9.6,0.,1.),pass_=uForm*1.2-(1.-rg);
              float on=smoothstep(0.,.12,pass_),lead=exp(-pow(pass_*11.,2.))*smoothstep(0.,.06,uForm)*(1.-smoothstep(.94,1.,uForm));
              vec3 hueA=mix(vec3(.10,.14,.80),vec3(.78,.045,.13),smoothstep(0.,.50,rg)),hue=mix(hueA,vec3(1.,.50,.10),smoothstep(.42,.92,rg));
              float net=abs(texture2D(uN,vB.zy*vec2(.17,.21)+vB.x*.09).a-.5),kin=1.-smoothstep(.006,.034,net);
              float beat=.78+.22*sin(uT*2.6-rg*6.);
              totalEmissiveRadiance+=hue*on*beat*(.03+.50*pow(clamp(tip,0.,1.),2.6))+vec3(1.5,.86,.30)*kin*on*beat*.55+vec3(2.2,1.7,1.)*lead;
            }
            ${dis}
            gl_FragColor=vec4(base+totalEmissiveRadiance,1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`;
        return;
      }
      s.fragmentShader = head + s.fragmentShader.replace('#include <color_fragment>', col).replace('#include <normal_fragment_maps>', nrm).replace('#include <emissivemap_fragment>', `${kind === 'eye' ? 'totalEmissiveRadiance=mix(vec3(.26,3.2,5.5),vec3(5.,1.2,.12),uHot)*(1.+uVein);' : 'float band=abs(fract(vB.y*1.7+vB.z*.42+texture2D(uN,vB.xy*.36).a*2.)-.5); totalEmissiveRadiance+=uRim*uVein*(1.-smoothstep(.006,.042,band))*smoothstep(1.6,3.5,vB.y);float fr=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.); totalEmissiveRadiance+=uRim*fr*uRk*diffuseColor.rgb*clamp(.35+vBn.y*.8+.3,0.,1.); totalEmissiveRadiance+=vec3(1.,.42,.26)*(uFl*.22+uHot*(.012+.012*sin(uT*5.)));'}\n${form(kind)}\n${dis}`);
      s.fragmentShader = s.fragmentShader.replace(/#include <emissivemap_fragment>/g, '');
    }; o.material = m;
  }); wood.userData.keep = 1; return U;
}
