/**
 * Zero-GC, Zero-Leak Pooled Combat VFX Engine (`VfxPool`).
 * - `sparkPool`: 1 InstancedMesh (capacity 256) with SoA Float32Array state + O(1) swap-remove
 *   (105 draws -> 1 draw, 0 GC, 0 GPU leaks)
 * - `shatterPool`: 1 InstancedMesh (capacity 220, TetrahedronGeometry, per-instance color)
 *   (190 draws + 190 materials -> 1 draw + 1 material, 0 GC, 0 GPU leaks)
 * - `shockwavePool`: 6 reusable ring meshes sharing 1 RingGeometry (0 alloc/dispose per slam)
 */

import * as THREE from 'three';

const SHATTER_PALETTE = [0xffffff, 0x6ce8ff, 0xf2dcac];

/**
 * @typedef {Object} ShockwaveSlot
 * @property {THREE.Mesh} mesh
 * @property {THREE.MeshBasicMaterial} mat
 * @property {boolean} active
 * @property {number} x
 * @property {number} z
 * @property {number} r
 * @property {number} maxR
 * @property {number} speed
 * @property {boolean} hitPlayer
 */

export class VfxPool {
  /**
   * @param {THREE.Scene} scene
   * @param {{ sparkCapacity?: number, shatterCapacity?: number, shockwaveCapacity?: number }} [options]
   */
  constructor(scene, options = {}) {
    this.scene = scene;
    this.sparkCapacity = options.sparkCapacity ?? 256;
    this.shatterCapacity = options.shatterCapacity ?? 220;
    this.shockwaveCapacity = options.shockwaveCapacity ?? 6;
    this._disposed = false;

    // Pre-allocated scratch math objects (0 per-frame allocations)
    this._dummy = new THREE.Object3D();
    this._tmpColor = new THREE.Color();

    this._initSparkPool();
    this._initShatterPool();
    this._initShockwavePool();
  }

  _initSparkPool() {
    const cap = this.sparkCapacity;
    this._sparkGeo = new THREE.BoxGeometry(0.055, 0.055, 0.28);
    this._sparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.sparkPool = new THREE.InstancedMesh(this._sparkGeo, this._sparkMat, cap);
    this.sparkPool.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sparkPool.frustumCulled = false;

    // Pre-allocate instanceColor buffer upfront
    const white = new THREE.Color(0xffffff);
    const idMat = new THREE.Matrix4();
    for (let i = 0; i < cap; i++) {
      this.sparkPool.setMatrixAt(i, idMat);
      this.sparkPool.setColorAt(i, white);
    }
    this.sparkPool.count = 0;
    this.sparkPool.instanceMatrix.needsUpdate = true;
    if (this.sparkPool.instanceColor) {
      this.sparkPool.instanceColor.setUsage(THREE.DynamicDrawUsage);
      this.sparkPool.instanceColor.needsUpdate = true;
    }
    this.scene.add(this.sparkPool);

    // SoA Float32Array state
    this._spCount = 0;
    this._spPx = new Float32Array(cap);
    this._spPy = new Float32Array(cap);
    this._spPz = new Float32Array(cap);
    this._spVx = new Float32Array(cap);
    this._spVy = new Float32Array(cap);
    this._spVz = new Float32Array(cap);
    this._spLife = new Float32Array(cap);
    this._spMaxLife = new Float32Array(cap);
    this._spR = new Float32Array(cap);
    this._spG = new Float32Array(cap);
    this._spB = new Float32Array(cap);
  }

  _initShatterPool() {
    const cap = this.shatterCapacity;
    this._shatterGeo = new THREE.TetrahedronGeometry(0.22, 0);
    this._shatterMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.94
    });
    this.shatterPool = new THREE.InstancedMesh(this._shatterGeo, this._shatterMat, cap);
    this.shatterPool.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shatterPool.frustumCulled = false;

    const white = new THREE.Color(0xffffff);
    const idMat = new THREE.Matrix4();
    for (let i = 0; i < cap; i++) {
      this.shatterPool.setMatrixAt(i, idMat);
      this.shatterPool.setColorAt(i, white);
    }
    this.shatterPool.count = 0;
    this.shatterPool.instanceMatrix.needsUpdate = true;
    if (this.shatterPool.instanceColor) {
      this.shatterPool.instanceColor.setUsage(THREE.DynamicDrawUsage);
      this.shatterPool.instanceColor.needsUpdate = true;
    }
    this.scene.add(this.shatterPool);

    // SoA Float32Array state
    this._shCount = 0;
    this._shPx = new Float32Array(cap);
    this._shPy = new Float32Array(cap);
    this._shPz = new Float32Array(cap);
    this._shVx = new Float32Array(cap);
    this._shVy = new Float32Array(cap);
    this._shVz = new Float32Array(cap);
    this._shRx = new Float32Array(cap);
    this._shRy = new Float32Array(cap);
    this._shLife = new Float32Array(cap);
    this._shMaxLife = new Float32Array(cap);
    this._shR = new Float32Array(cap);
    this._shG = new Float32Array(cap);
    this._shB = new Float32Array(cap);
  }

  _initShockwavePool() {
    this._shockwaveGeo = new THREE.RingGeometry(0.4, 0.95, 48);
    /** @type {ShockwaveSlot[]} */
    this.shockwavePool = [];
    for (let i = 0; i < this.shockwaveCapacity; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe13d52,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(this._shockwaveGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(0, 0.08, 0);
      mesh.visible = false;
      this.scene.add(mesh);
      this.shockwavePool.push({
        mesh,
        mat,
        active: false,
        x: 0,
        z: 0,
        r: 1,
        maxR: 9.5,
        speed: 12.5,
        hitPlayer: false
      });
    }
  }

  /**
   * Spawn a burst of metallic/HDR sparks into the pooled InstancedMesh (0 GC).
   * @param {number} x
   * @param {number} y
   * @param {number} z
   * @param {number} hex
   * @param {number} [count=24]
   * @param {number} [speed=7]
   */
  spawnSparks(x, y, z, hex, count = 24, speed = 7) {
    if (this._disposed) return;
    this._tmpColor.setHex(hex);
    const cr = this._tmpColor.r;
    const cg = this._tmpColor.g;
    const cb = this._tmpColor.b;
    const cap = this.sparkCapacity;

    for (let n = 0; n < count; n++) {
      let idx = this._spCount;
      if (idx >= cap) {
        // Recycle slot with lowest remaining life if saturated
        let minIdx = 0;
        let minLife = this._spLife[0];
        for (let j = 1; j < cap; j++) {
          if (this._spLife[j] < minLife) {
            minLife = this._spLife[j];
            minIdx = j;
          }
        }
        idx = minIdx;
      } else {
        this._spCount++;
      }

      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.4 + Math.random() * 0.9);
      const life = 0.45 + Math.random() * 0.35;

      this._spPx[idx] = x;
      this._spPy[idx] = y;
      this._spPz[idx] = z;
      this._spVx[idx] = Math.cos(a) * sp;
      this._spVy[idx] = 2.0 + Math.random() * 5.2;
      this._spVz[idx] = Math.sin(a) * sp;
      this._spLife[idx] = life;
      this._spMaxLife[idx] = life;
      this._spR[idx] = cr;
      this._spG[idx] = cg;
      this._spB[idx] = cb;
    }
  }

  /**
   * Spawn SAO signature polygon-shatter death shards (190 shards in 1 InstancedMesh draw call).
   * @param {number} x
   * @param {number} z
   * @param {number} [count=190]
   * @param {number} [yOffset=0.4]
   */
  spawnPolygonShatter(x, z, count = 190, yOffset = 0.4) {
    if (this._disposed) return;
    const cap = this.shatterCapacity;

    for (let n = 0; n < count; n++) {
      let idx = this._shCount;
      if (idx >= cap) {
        idx = n % cap;
      } else {
        this._shCount++;
      }

      this._tmpColor.setHex(SHATTER_PALETTE[n % SHATTER_PALETTE.length]);
      const life = 2.3 + Math.random() * 1.4;

      this._shPx[idx] = x + (Math.random() - 0.5) * 1.9;
      this._shPy[idx] = yOffset + Math.random() * 2.6;
      this._shPz[idx] = z + (Math.random() - 0.5) * 1.9;
      this._shVx[idx] = (Math.random() - 0.5) * 4.5;
      this._shVy[idx] = 1.6 + Math.random() * 4.8;
      this._shVz[idx] = (Math.random() - 0.5) * 4.5;
      this._shRx[idx] = Math.random() * Math.PI * 2;
      this._shRy[idx] = Math.random() * Math.PI * 2;
      this._shLife[idx] = life;
      this._shMaxLife[idx] = life;
      this._shR[idx] = this._tmpColor.r;
      this._shG[idx] = this._tmpColor.g;
      this._shB[idx] = this._tmpColor.b;
    }
  }

  /**
   * Activate a pooled ground shockwave ring (0 allocations).
   * @param {number} x
   * @param {number} z
   * @param {number} [hex=0xe13d52]
   * @param {number} [maxR=9.5]
   * @param {number} [speed=12.5]
   */
  spawnShockwave(x, z, hex = 0xe13d52, maxR = 9.5, speed = 12.5) {
    if (this._disposed) return;
    let slot = this.shockwavePool.find((s) => !s.active);
    if (!slot) {
      // Steal most-expanded ring if all 6 are active
      slot = this.shockwavePool.reduce((a, b) => (a.r > b.r ? a : b));
    }
    slot.active = true;
    slot.x = x;
    slot.z = z;
    slot.r = 1.0;
    slot.maxR = maxR;
    slot.speed = speed;
    slot.hitPlayer = false;
    slot.mat.color.setHex(hex);
    slot.mat.opacity = 0.92;
    slot.mesh.position.set(x, 0.08, z);
    slot.mesh.scale.setScalar(1.0);
    slot.mesh.visible = true;
  }

  /**
   * Step all active pooled sparks, polygon shards, and shockwaves.
   *
   * @param {number} dt
   * @param {(slot: ShockwaveSlot) => void} [onShockwaveTick]
   */
  update(dt, onShockwaveTick) {
    if (this._disposed) return;
    const dummy = this._dummy;
    const col = this._tmpColor;

    // 1. Update Sparks (SoA + O(1) swap-remove)
    if (this._spCount > 0) {
      let i = 0;
      while (i < this._spCount) {
        const life = this._spLife[i] - dt;
        if (life <= 0) {
          const last = --this._spCount;
          if (i !== last) {
            this._spPx[i] = this._spPx[last];
            this._spPy[i] = this._spPy[last];
            this._spPz[i] = this._spPz[last];
            this._spVx[i] = this._spVx[last];
            this._spVy[i] = this._spVy[last];
            this._spVz[i] = this._spVz[last];
            this._spLife[i] = this._spLife[last];
            this._spMaxLife[i] = this._spMaxLife[last];
            this._spR[i] = this._spR[last];
            this._spG[i] = this._spG[last];
            this._spB[i] = this._spB[last];
          }
          continue;
        }

        this._spLife[i] = life;
        let vy = this._spVy[i] - 14.0 * dt;
        let vx = this._spVx[i];
        let vz = this._spVz[i];
        const px = this._spPx[i] + vx * dt;
        let py = this._spPy[i] + vy * dt;
        const pz = this._spPz[i] + vz * dt;

        if (py < 0.05) {
          py = 0.05;
          vy *= -0.42;
          vx *= 0.72;
          vz *= 0.72;
        }
        this._spPx[i] = px;
        this._spPy[i] = py;
        this._spPz[i] = pz;
        this._spVx[i] = vx;
        this._spVy[i] = vy;
        this._spVz[i] = vz;

        const frac = Math.min(1, life / Math.max(0.001, this._spMaxLife[i]));
        dummy.position.set(px, py, pz);
        dummy.rotation.set(0, Math.atan2(vx, vz), 0);
        dummy.scale.set(frac, frac, 0.6 + frac * 0.7);
        dummy.updateMatrix();
        this.sparkPool.setMatrixAt(i, dummy.matrix);

        col.setRGB(this._spR[i], this._spG[i], this._spB[i]);
        this.sparkPool.setColorAt(i, col);
        i++;
      }

      this.sparkPool.count = this._spCount;
      this.sparkPool.instanceMatrix.needsUpdate = true;
      if (this.sparkPool.instanceColor) {
        this.sparkPool.instanceColor.needsUpdate = true;
      }
    } else if (this.sparkPool.count !== 0) {
      this.sparkPool.count = 0;
    }

    // 2. Update Polygon Shatter Shards (SoA + O(1) swap-remove)
    if (this._shCount > 0) {
      let i = 0;
      while (i < this._shCount) {
        const life = this._shLife[i] - dt;
        if (life <= 0) {
          const last = --this._shCount;
          if (i !== last) {
            this._shPx[i] = this._shPx[last];
            this._shPy[i] = this._shPy[last];
            this._shPz[i] = this._shPz[last];
            this._shVx[i] = this._shVx[last];
            this._shVy[i] = this._shVy[last];
            this._shVz[i] = this._shVz[last];
            this._shRx[i] = this._shRx[last];
            this._shRy[i] = this._shRy[last];
            this._shLife[i] = this._shLife[last];
            this._shMaxLife[i] = this._shMaxLife[last];
            this._shR[i] = this._shR[last];
            this._shG[i] = this._shG[last];
            this._shB[i] = this._shB[last];
          }
          continue;
        }

        this._shLife[i] = life;
        const px = this._shPx[i] + this._shVx[i] * dt;
        const py = this._shPy[i] + this._shVy[i] * dt;
        const pz = this._shPz[i] + this._shVz[i] * dt;
        const rx = this._shRx[i] + dt * 4.5;
        const ry = this._shRy[i] + dt * 3.2;

        this._shPx[i] = px;
        this._shPy[i] = py;
        this._shPz[i] = pz;
        this._shRx[i] = rx;
        this._shRy[i] = ry;

        const scale = Math.min(1.0, life * 0.85);
        dummy.position.set(px, py, pz);
        dummy.rotation.set(rx, ry, 0);
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        this.shatterPool.setMatrixAt(i, dummy.matrix);

        col.setRGB(this._shR[i], this._shG[i], this._shB[i]);
        this.shatterPool.setColorAt(i, col);
        i++;
      }

      this.shatterPool.count = this._shCount;
      this.shatterPool.instanceMatrix.needsUpdate = true;
      if (this.shatterPool.instanceColor) {
        this.shatterPool.instanceColor.needsUpdate = true;
      }
    } else if (this.shatterPool.count !== 0) {
      this.shatterPool.count = 0;
    }

    // 3. Update Pooled Shockwave Rings
    for (let i = 0; i < this.shockwavePool.length; i++) {
      const sw = this.shockwavePool[i];
      if (!sw.active) continue;
      sw.r += dt * sw.speed;
      sw.mesh.scale.setScalar(sw.r);
      sw.mat.opacity = Math.max(0, 1 - sw.r / sw.maxR);

      if (onShockwaveTick) {
        onShockwaveTick(sw);
      }

      if (sw.r >= sw.maxR) {
        sw.active = false;
        sw.mesh.visible = false;
        sw.mat.opacity = 0;
      }
    }
  }

  /**
   * Instantly reset all active sparks, shards, and shockwaves (on `startFight()` / scene switch).
   */
  clear() {
    this._spCount = 0;
    this.sparkPool.count = 0;
    this._shCount = 0;
    this.shatterPool.count = 0;
    for (let i = 0; i < this.shockwavePool.length; i++) {
      const sw = this.shockwavePool[i];
      sw.active = false;
      sw.mesh.visible = false;
      sw.mat.opacity = 0;
      sw.hitPlayer = false;
    }
  }

  /**
   * Inspect active pooled counts (for tests and telemetry).
   */
  getActiveCounts() {
    let shockwaves = 0;
    for (let i = 0; i < this.shockwavePool.length; i++) {
      if (this.shockwavePool[i].active) shockwaves++;
    }
    return {
      sparks: this._spCount,
      shatter: this._shCount,
      shockwaves
    };
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.clear();

    this.scene.remove(this.sparkPool);
    this._sparkGeo.dispose();
    this._sparkMat.dispose();

    this.scene.remove(this.shatterPool);
    this._shatterGeo.dispose();
    this._shatterMat.dispose();

    for (let i = 0; i < this.shockwavePool.length; i++) {
      const sw = this.shockwavePool[i];
      this.scene.remove(sw.mesh);
      sw.mat.dispose();
    }
    this._shockwaveGeo.dispose();
    this.shockwavePool.length = 0;
  }
}
