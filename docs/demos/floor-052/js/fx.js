// 粒子、碎石、刀光、衝擊環、預警圈。全部共用幾個緩衝區，手機也跑得動
import * as THREE from 'three';
import { clamp, lerp, TAU } from './util.js';
import { createSwordTrail } from '../../../shared/sword-trail/sword-trail.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C = new THREE.Color();
export class FX {
  constructor(scene, low) {
    this.scene = scene; this.low = low; const N = this.N = low ? 520 : 1000; this.p = Array.from({ length: N }, () => ({ l: 0 })); this.i = 0; this.time = { value: 0 };
    const g = this.pg = new THREE.BufferGeometry(); this.pos = new Float32Array(N * 3); this.colr = new Float32Array(N * 4); this.siz = new Float32Array(N * 2); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('col', new THREE.BufferAttribute(this.colr, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('sz', new THREE.BufferAttribute(this.siz, 2).setUsage(THREE.DynamicDrawUsage)); this.uH = { value: 700 };
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uH: this.uH }, vertexShader: 'attribute vec4 col; attribute vec2 sz; varying vec4 c; varying float k; uniform float uH; void main(){ c=col; k=sz.y; vec4 v=modelViewMatrix*vec4(position,1.); gl_PointSize=clamp(sz.x*uH/max(-v.z,.2),0.,160.); gl_Position=projectionMatrix*v; }', fragmentShader: 'varying vec4 c; varying float k; void main(){ vec2 p=gl_PointCoord-.5; float d=length(p)*2.; float a; vec3 q=c.rgb; float add=0.; if(k<.5){ a=(1.-smoothstep(.0,1.,d))*c.a*.7; } else if(k<1.5){ a=((1.-smoothstep(.0,1.,d))*.5+(1.-smoothstep(.0,.35,d)))*c.a; add=1.; } else { float s=max(abs(p.x)*1.2+abs(p.y)*.55,abs(p.y)); a=(1.-smoothstep(.30,.36,s+p.x*.35))*c.a; add=.6; } gl_FragColor=vec4(q*a,a*(1.-add)); }' });
    this.pts = new THREE.Points(g, m); this.pts.frustumCulled = false; this.pts.renderOrder = 6; scene.add(this.pts);
    // 單次繪製兩腳的接觸陰影。腳踝抬起時陰影會變淡，低畫質同樣保留落腳感。
    const ground = new THREE.PlaneGeometry(1.8, 1.8).rotateX(-Math.PI / 2);
    this.feet = [V(), V()];
    this.contact = new THREE.Mesh(ground, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
      uniforms: { feet: { value: this.feet } },
      vertexShader: `varying vec2 p;
        void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying vec2 p;
        uniform vec3 feet[2];
        void main(){
          float a = .27 * exp(-dot(p, p) * 6.);
          for (int i=0; i<2; i++) {
            vec2 d = p - feet[i].xz;
            a += .52 * exp(-dot(d,d) * 40.) * (1.-smoothstep(.10,.45,feet[i].y));
          }
          gl_FragColor = vec4(.009,.007,.018, a * (1.-smoothstep(.65,.89,length(p))));
        }`
    }));
    this.contact.visible = false;
    scene.add(this.contact);
    // 同伴和身邊的居民用同一種陰影，各自記自己的兩腳
    this.crowdFeet = Array.from({ length: low ? 3 : 6 }, () => {
      const feet = [V(), V()], m = this.contact.material.clone();
      m.uniforms.feet.value = feet;
      const mesh = new THREE.Mesh(ground, m);
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, feet };
    });
    // 碎石與木屑
    const M = this.M = low ? 50 : 110, ig = new THREE.IcosahedronGeometry(.5, 0).scale(1, .42, .68); this.chunks = Array.from({ length: M }, () => ({ l: 0 })); this.ci = 0; this.cm = new THREE.InstancedMesh(ig, new THREE.MeshStandardMaterial({ color: '#8f8477', roughness: .92, metalness: 0, flatShading: true }), M); this.cm.frustumCulled = false; this.cm.castShadow = true; this.o = new THREE.Object3D(); scene.add(this.cm);
    // 衝擊環
    this.rings = Array.from({ length: 8 }, () => { const u = { uT: { value: 1 }, uC: { value: new THREE.Color('#fff') } }; const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: u, vertexShader: 'varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; uniform float uT; uniform vec3 uC; void main(){ float d=length(v),r=1.-pow(1.-uT,2.4); float a=smoothstep(r-.28,r,d)*(1.-smoothstep(r-.01,r+.02,d))*(1.-uT)*(1.-smoothstep(.96,1.,d)); gl_FragColor=vec4(uC*a*1.3,1.); }' })); q.visible = false; q.renderOrder = 5; scene.add(q); return { m: q, u, t: 1, d: 1 }; }); this.ri = 0;
    // 預警：扇形／圓形／長條
    this.tele = Array.from({ length: 10 }, () => { const u = { uK: { value: 0 }, uA: { value: 1 }, uM: { value: 0 }, uC: { value: new THREE.Color('#ff4a38') } }; const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: u, vertexShader: 'varying vec2 v; void main(){ v=vec2(position.x,position.z); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec2 v; uniform float uK,uA,uM; uniform vec3 uC; void main(){ float d,e,f; if(uM<-.5){ d=max(abs(v.x),abs(v.y)); e=smoothstep(.90,.97,max(abs(v.x),0.))*step(abs(v.y),1.); f=step(v.y*.5+.5,uK); } else { d=length(v); float a=abs(atan(v.x,v.y)); if(uM>0.&&a>uM) discard; if(d>1.) discard; e=smoothstep(.93,.985,d); if(uM>0.) e=max(e,smoothstep(uM-.03/max(d,.08),uM,a)); f=step(d,uK); }
      float h=.5+.5*sin((v.x+v.y)*46.); float al=(e*.85+f*(.20+.12*h)+.10)*uA; gl_FragColor=vec4(uC,al);
      #include <colorspace_fragment>
      }` })); q.visible = false; q.renderOrder = 4; scene.add(q); return { m: q, u, on: false }; });
    // 劍光用計畫共用的模組（索引 S33）。顏色名稱就是色碼，用到時才登記
    this.looks = {}; this.swing = createSwordTrail({ THREE, scene, colors: this.looks, level: low ? 'phone' : 'full' }); this.pen = [0, 0];
  }
  add(k, x, y, z, vx, vy, vz, life, size, color, a = 1, grav = 0, drag = 0, grow = 0) { const p = this.p[this.i = (this.i + 1) % this.N]; C.set(color); Object.assign(p, { k, x, y, z, vx, vy, vz, l: life, L: life, s: size, r: C.r, g: C.g, b: C.b, a, grav, drag, grow }); }
  burst(k, p, n, sp, life, size, col, { up = 0, grav = 0, drag = 0, grow = 0, a = 1, dir = null, spread = 1, r = 0 } = {}) { const R = Math.random; for (let i = 0; i < n; i++) { const t = R() * TAU, u = R() * 2 - 1, q = Math.sqrt(1 - u * u), s = sp * (.35 + R() * .8); let x = Math.cos(t) * q * s * spread, y = u * s * spread + up * (.4 + R()), z = Math.sin(t) * q * s * spread; if (dir) { x += dir.x * s; y += dir.y * s; z += dir.z * s; } const rr = r * Math.sqrt(R()); this.add(k, p.x + Math.cos(t) * rr, p.y + (r ? 0 : u * .1), p.z + Math.sin(t) * rr, x, y, z, life * (.6 + R() * .7), size * (.6 + R() * .8), Array.isArray(col) ? col[(R() * col.length) | 0] : col, a, grav, drag, grow); } }
  hit(p, dir, crit) { this.looks.cut ??= { color: '#ffd9a0', inner: .35 }; this.swing.mark(p, [-dir.z, .55, dir.x], crit, 'cut', [-dir.x, .3, -dir.z]); this.burst(1, p, crit ? 26 : 13, 5, .28, crit ? .16 : .11, ['#ffd9a0', '#ffffff', '#ff9a4a'], { dir, drag: 3, grav: -6 }); this.burst(2, p, crit ? 16 : 7, 3.6, .5, .11, ['#ff5a4a', '#ff8a6a'], { dir, drag: 2, grav: -5, a: .95 }); this.add(1, p.x, p.y, p.z, 0, 0, 0, .13, crit ? 2.0 : 1.15, crit ? '#ffe2b0' : '#cfe8ff', .9); }
  // 出手前的提示光：白藍＝可以彈反，紅＝只能閃
  glint(p, red) { const c = red ? '#ff5a3c' : '#cfeaff'; this.add(1, p.x, p.y, p.z, 0, 0, 0, .30, 1.7, c, 1); this.add(1, p.x, p.y, p.z, 0, 0, 0, .16, 3.0, '#ffffff', .9); this.burst(1, p, 8, 3.2, .26, .09, [c, '#ffffff'], { drag: 4 }); }
  clang(p) { this.burst(1, p, 30, 7, .34, .10, ['#ffffff', '#ffe0a0', '#9fd8ff'], { drag: 3, grav: -9 }); this.add(1, p.x, p.y, p.z, 0, 0, 0, .16, 2.4, '#ffffff', 1); }
  dust(p, n = 8, sp = 1.6, size = .5, r = .3) { this.burst(0, p, n, sp, .7, size, ['#c9b48c', '#e6dabd', '#a4937a'], { up: 1.0, drag: 2.2, grow: 1.4, a: .42, r }); }
  flour(p, n = 24, r = 2) { this.burst(0, p, n, 3.4, 1.5, 1.6, ['#e9dcc0', '#d8c49a', '#f4ecd8'], { up: 1.4, drag: 1.7, grow: 1.6, a: .5, r }); this.burst(1, p, 10, 3, .7, .07, ['#ffe2a0', '#ffc36a'], { up: 1.5, grav: -5, r }); }
  shatter(p, h = 1.4, n = 60) { const R = Math.random; for (let i = 0; i < n; i++) { const a = R() * TAU, d = R() * h * .5; this.add(2, p.x + Math.cos(a) * d, p.y + R() * h, p.z + Math.sin(a) * d, Math.cos(a) * (1 + R() * 2.6), 1.2 + R() * 3.4, Math.sin(a) * (1 + R() * 2.6), .8 + R() * .9, .10 + R() * .20, ['#ffd9a0', '#fff3dc', '#9fd0e8', '#ffffff'][(R() * 4) | 0], .95, 1.2, 1.4); } this.add(1, p.x, p.y + h * .5, p.z, 0, 0, 0, .25, h * 2.4, '#ffe0b0', .9); }
  chunk(p, n, sp, size = .35, up = 4) { const R = Math.random; for (let i = 0; i < n; i++) { const c = this.chunks[this.ci = (this.ci + 1) % this.M], a = R() * TAU, s = sp * (.3 + R()); Object.assign(c, { x: p.x + Math.cos(a) * .3, y: (p.y || 0) + .1, z: p.z + Math.sin(a) * .3, vx: Math.cos(a) * s, vy: up * (.4 + R()), vz: Math.sin(a) * s, rx: R() * 6, ry: R() * 6, w: (R() - .5) * 14, l: 1.6 + R() * .9, s: size * (.4 + R() * 1.1), fy: p.fy || 0 }); } }
  ring(p, r, col = '#bfe4ff', d = .5) { const q = this.rings[this.ri = (this.ri + 1) % this.rings.length]; q.m.position.set(p.x, (p.y || 0) + .09, p.z); q.m.scale.setScalar(r); q.u.uC.value.set(col); q.t = 0; q.d = d; q.m.visible = true; }
  telegraph({ x, y = 0, z, a = 0, r = 3, w = 0, ang = 0, d = 1, col = '#ff4a38' }, floorY) { const t = this.tele.find(t => !t.on); if (!t) return { end() { } }; t.on = true; t.t = 0; t.d = d; t.fade = 0; t.m.visible = true; t.m.position.set(x, y + .07, z); t.m.rotation.y = a; if (w) { t.m.scale.set(w, 1, r / 2); t.m.position.x += Math.sin(a) * r / 2; t.m.position.z += Math.cos(a) * r / 2; t.u.uM.value = -1; } else { t.m.scale.setScalar(r); t.u.uM.value = ang; } // 預警物件可重用。只有需要貼坡的技能才配置網格，每次起手取樣一次。
    t.flat??=t.m.geometry;
    if(floorY){
      t.grid??=new THREE.PlaneGeometry(2,2,20,20).rotateX(-Math.PI/2);
      t.m.geometry=t.grid;
      conformWarning(t.m,floorY);
      t.t=-1; // 首幀從零開始，與下一次技能倒數同步
    }else t.m.geometry=t.flat;
    t.u.uK.value=0;t.u.uC.value.set(col); t.u.uA.value = 1; t.end = () => { t.fade = t.fade || .001; }; return t; }
  footprints(player, env, place) { this.plant(this.contact, this.feet, player.h, player.p, env, place); }
  // 由近到遠補上旁人的腳下陰影，超過數量或太遠的不畫
  others(list, eye, env, place) {
    const reach = this.low ? 11 : 20, near = this.nearFeet ??= [];
    near.length = 0;
    for (const h of list) {
      if (!h?.root.visible || !h.model.visible || !h.b.FootL) continue;
      const p = h.root.position, d = Math.hypot(p.x - eye.x, p.z - eye.z);
      if (d < reach) near.push({ h, p, d });
    }
    near.sort((a, b) => a.d - b.d);
    this.crowdFeet.forEach((c, i) => {
      const n = near[i];
      if (n) this.plant(c.mesh, c.feet, n.h, n.p, env, place); else c.mesh.visible = false;
    });
  }
  plant(shadow, feet, h, { x, y, z }, env, place) {
    const floor = env.floorY(x, z, y);
    shadow.visible = h.model.visible && h.root.visible && Math.abs(floor - y) < .22;
    if (!shadow.visible) return;
    // 糧廊鐵軌與石磚比碰撞平面略高。
    const offset = place === 'gallery' ? (Math.abs(x) < 1.2 ? .069 : .041) : .022;
    shadow.position.set(x, floor + offset, z);
    const sx = env.floorY(x + .35, z, y) - env.floorY(x - .35, z, y);
    const sz = env.floorY(x, z + .35, y) - env.floorY(x, z - .35, y);
    shadow.rotation.set(-Math.atan(clamp(sz / .7, -.5, .5)), 0, Math.atan(clamp(sx / .7, -.5, .5)));
    h.b.FootL.getWorldPosition(feet[0]).sub(shadow.position);
    h.b.FootR.getWorldPosition(feet[1]).sub(shadow.position);
  }
  trail(i, base, tip, col) { i &= 1; this.looks[col] ??= { color: col, inner: .35 }; this.swing.sample(base, tip, col, { hand: i }); this.pen[i] = 2; }
  update(dt) {
    let i = 0; for (const p of this.p) { const o = i * 3; if (p.l > 0) { p.l -= dt; const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy = p.vy * d + p.grav * dt; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.s += p.grow * dt; const f = clamp(p.l / p.L), q = i * 4; this.pos[o] = p.x; this.pos[o + 1] = p.y; this.pos[o + 2] = p.z; this.colr[q] = p.r; this.colr[q + 1] = p.g; this.colr[q + 2] = p.b; this.colr[q + 3] = p.a * (p.k === 0 ? f : Math.min(1, f * 1.8)); this.siz[i * 2] = p.s; this.siz[i * 2 + 1] = p.k; } else if (this.siz[i * 2]) { this.siz[i * 2] = 0; this.pos[o + 1] = -999; } i++; } const a = this.pg.attributes; a.position.needsUpdate = a.col.needsUpdate = a.sz.needsUpdate = true;
    i = 0; const O = this.o; for (const c of this.chunks) { if (c.l > 0) { c.l -= dt; c.vy -= 16 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; if (c.y < c.fy + .06) { c.y = c.fy + .06; c.vy *= -.35; c.vx *= .8; c.vz *= .8; c.w *= .7; } c.rx += c.w * dt; c.ry += c.w * .7 * dt; O.position.set(c.x, c.y, c.z); O.rotation.set(c.rx, c.ry, 0); O.scale.setScalar(c.s * .85 * Math.min(1, c.l * 3)); } else { O.position.set(0, -99, 0); O.scale.setScalar(.0001); } O.updateMatrix(); this.cm.setMatrixAt(i++, O.matrix); } this.cm.instanceMatrix.needsUpdate = true;
    for (const r of this.rings) if (r.m.visible) { r.t += dt / r.d; r.u.uT.value = r.t; if (r.t >= 1) r.m.visible = false; }
    for (const t of this.tele) if (t.on) { t.t = t.t<0?0:t.t+dt; t.u.uK.value = Math.min(1, t.t / t.d); if (t.t > t.d + .08) t.fade = t.fade || .001; if (t.fade) { t.fade += dt; t.u.uA.value = 1 - t.fade / .18; if (t.fade > .18) { t.on = false; t.m.visible = false; } } }
    for (const i of [0, 1]) if (this.pen[i] && !--this.pen[i]) this.swing.end(i); this.swing.update(dt, this.cam);
  }
  clear() { this.p.forEach(p => p.l = 0); this.chunks.forEach(c => c.l = 0); this.tele.forEach(t => { t.on = false; t.m.visible = false; }); this.swing.clear(); }
}

export function conformWarning(mesh,floorY){
 const {position:p,scale:s,geometry}=mesh,v=geometry.attributes.position;
 const a=mesh.rotation.y,c=Math.cos(a),b=Math.sin(a);
 for(let j=0;j<v.count;j++){
  const x=v.getX(j)*s.x,z=v.getZ(j)*s.z;
  const y=floorY(p.x+c*x+b*z,p.z-b*x+c*z);
  v.setY(j,(y+.11-p.y)/s.y)
 }
 v.needsUpdate=true;geometry.computeBoundingSphere()
}
