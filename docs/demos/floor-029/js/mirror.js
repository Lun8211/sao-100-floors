// 冰面倒影：平面反射（第 61 層水面倒影、計畫技術手冊 §2.3 都是這個做法）：640×360 的鏡像，鏡頭沒動就沿用上一張，只畫高塔、山、天空和大建築，小東西不畫
import * as THREE from 'three';
export class Mirror {
  constructor(renderer, scene, { w = 640, h = 360 } = {}) { this.width=w; this.height=h; this.r = renderer; this.scene = scene; this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.cam = new THREE.PerspectiveCamera(); this.U = { tMir: { value: this.rt.texture }, uMirM: { value: new THREE.Matrix4() }, uMirK: { value: 0 } }; this.pl = new THREE.Plane(); this.v = new THREE.Vector4(); this.q = new THREE.Vector4(); this.last = new THREE.Matrix4(); this.age = 9; this.d = new THREE.Vector3(); this.t = new THREE.Vector3(); this.calls = 0; }
  // hide：這一趟不畫的東西；need：看不看得到冰
  update(camera, dt, { need, moving = false, hide = [], every = 0, key = 0, fog = 0, air = null }) {
    this.calls=0;
    if(!need){this.U.uMirK.value=0;return;}
    // 手機旋轉時交換長短邊，維持相同像素預算，清除舊方向的反射。
    const portrait=camera.aspect<1;
    const width=portrait?this.height:this.width,height=portrait?this.width:this.height;
    if(this.rt.width!==width||this.rt.height!==height){
      this.rt.setSize(width,height);this.U.uMirK.value=0;
    }
    this.age+=dt;
    if(this.key===undefined||Math.abs(key-this.key)>.002){this.age=9;this.key=key;}
    const M=camera.matrixWorld.elements,L=this.last.elements;
    let mv=0;
    for(let i=0;i<16;i++)mv=Math.max(mv,Math.abs(M[i]-L[i]));
    // 鏡頭靜止時王仍會移動。沿用各級畫質的更新間隔，切鏡則立即刷新。
    const idle=!moving&&mv<.0008;
    const interval=idle ? .25 : every;
    if(this.U.uMirK.value&&mv<1.8&&this.age+1e-6<interval)return;
    this.age=0;this.last.copy(camera.matrixWorld);
    const c = this.cam, p = this.t.setFromMatrixPosition(camera.matrixWorld), y = 0.0; c.position.set(p.x, 2 * y - p.y, p.z); camera.getWorldDirection(this.d); c.up.set(0, 1, 0).applyQuaternion(camera.quaternion); c.up.y *= -1; c.lookAt(p.x + this.d.x, 2 * y - (p.y + this.d.y), p.z + this.d.z); c.near = camera.near; c.far = camera.far; c.projectionMatrix.copy(camera.projectionMatrix); c.updateMatrixWorld(); 
    this.U.uMirM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // 把近平面換成冰面，水下的東西就不會進來
    this.pl.set(new THREE.Vector3(0, 1, 0), -y).applyMatrix4(c.matrixWorldInverse); const n = this.pl.normal, P = c.projectionMatrix, e = P.elements; this.q.set((Math.sign(n.x) + e[8]) / e[0], (Math.sign(n.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); const cp = this.v.set(n.x, n.y, n.z, this.pl.constant); cp.multiplyScalar(2 / cp.dot(this.q)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1 - .003; e[14] = cp.w; c.projectionMatrixInverse.copy(P).invert();
    const F = this.scene.fog, fd = F?.density, fc = this.fc ||= new THREE.Color(); if (fog && F) { fc.copy(F.color); F.density = fog; if (air) F.color.copy(air); } const vis = hide.map(o => o.visible), r = this.r, tone = r.toneMapping, sh = r.shadowMap.autoUpdate, old = r.getRenderTarget(), info = r.info.autoReset; hide.forEach(o => o.visible = false); r.shadowMap.autoUpdate = false; r.toneMapping = THREE.NoToneMapping; try { r.info.autoReset = false; const c0 = r.info.render.calls; r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, c); this.calls = r.info.render.calls - c0; } finally { r.setRenderTarget(old); r.toneMapping = tone; r.shadowMap.autoUpdate = sh; r.info.autoReset = info; hide.forEach((o, i) => o.visible = vis[i]); if (fog && F) { F.density = fd; F.color.copy(fc); } } this.U.uMirK.value = 1;
  }
}
