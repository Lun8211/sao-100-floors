// ai_assisted: true · human_reviewed: true
/**
 * SAO 100 Floors — Floor 015 shadows of everyone who moves
 * The sun's own shadow map is baked once per 5.5 m of walking and leaves people out. This small second map holds only
 * them, is drawn every frame, and is laid over the picture by the film pipeline (world-post.js): real silhouettes on the
 * ground, on steps and on walls instead of an oval under the feet.
 */
import * as THREE from 'three';

const DEFAULT_SIZE = 1024, HALF = 24;

export class WalkerShadows {
  constructor(renderer, size = DEFAULT_SIZE) {
    this.renderer = renderer; this.size = size; this.frame = 0; this._hash = NaN;
    this.light = new THREE.DirectionalLight(); const s = this.light.shadow, c = s.camera;
    this.light.castShadow = true; s.mapSize.set(size, size); s.bias = 0; s.normalBias = 0; Object.assign(c, { left: -HALF, right: HALF, top: HALF, bottom: -HALF, near: 1, far: 160 }); c.updateProjectionMatrix();
    this.map = { value: null }; this.matrix = { value: s.matrix }; this.on = { value: 0 };
    this.root = { visible: true, layers: new THREE.Layers(), children: [], isMesh: false };
    this.spot = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }); this.stage = new THREE.Scene(); this.eye = new THREE.Camera();
    this.nail = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3)), new THREE.MeshBasicMaterial({ colorWrite: false })); this.nail.frustumCulled = false; this.stage.add(this.nail);
  }
  setSize(size) {
    if (this.size === size) return;
    this.size = size;
    const s = this.light.shadow;
    s.mapSize.set(size, size);
    if (s.map) { s.map.dispose(); s.map = null; }
    this.map.value = null;
    this._hash = NaN;
  }
  /** `sunDir` points to the sun; `roots` are the groups that hold the walkers. `throttle` skips frames between bakes. */
  draw(camera, at, sunDir, strength, roots, throttle = 1) {
    this.on.value = 0; if (strength < 0.02 || sunDir.y < 0.03) return;
    const vis = this.root.children; vis.length = 0;
    let hash = Math.round(at.x * 20) * 1.13 + Math.round(at.y * 20) * 2.17 + Math.round(at.z * 20) * 3.19
      + Math.round(sunDir.x * 100) * 7.1 + Math.round(sunDir.y * 100) * 11.3 + Math.round(sunDir.z * 100) * 13.7;
    for (let i = 0; i < roots.length; i++) {
      const o = roots[i];
      if (!o?.visible) continue;
      vis.push(o);
      const p = o.position;
      hash += (p.x * 5.3 + p.y * 3.7 + p.z * 7.9 + o.rotation.y * 2.3) * (i + 1);
    }
    if (!vis.length) return;
    this.frame++;
    if (this.map.value && (hash === this._hash || (throttle > 1 && (this.frame % throttle) !== 0))) {
      this.on.value = strength;
      return;
    }
    const r = this.renderer, L = this.light, m = r.shadowMap, cast = this.cast ??= []; cast.length = 0;
    for (let i = 0; i < vis.length; i++) vis[i].traverse((n) => { if (n.isMesh && !n.castShadow && !n.material?.transparent) { n.castShadow = true; cast.push(n); } });
    if (cast.length) {
      const snap = 2 * HALF / this.size; L.target.position.set(Math.round(at.x / snap) * snap, at.y, Math.round(at.z / snap) * snap); L.position.copy(L.target.position).addScaledVector(sunDir, 80); L.target.updateMatrixWorld(); L.updateMatrixWorld();
      const need = m.needsUpdate, old = r.getRenderTarget(); L.shadow.needsUpdate = true;
      this.nail.onBeforeRender = () => { this.nail.onBeforeRender = () => {}; m.needsUpdate = true; m.render([L], this.root, camera); m.needsUpdate = need; };
      r.setRenderTarget(this.spot); r.render(this.stage, this.eye); r.setRenderTarget(old); this.map.value = L.shadow.map?.texture ?? null; this.on.value = this.map.value ? strength : 0;
      this._hash = hash;
    }
    for (let i = 0; i < cast.length; i++) cast[i].castShadow = false;
  }
  dispose() { this.light.shadow.dispose(); this.spot.dispose(); this.nail.geometry.dispose(); this.nail.material.dispose(); this.map.value = null; }
}
