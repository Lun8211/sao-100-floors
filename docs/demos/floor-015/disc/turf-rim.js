// 崖頂草皮的收邊：外圍地形的格子約 4 公尺，遇到崖邊會提早往下斜，露出一道直切的階梯或一段空隙。
// 這裡依行走高度補上一層 0.9 公尺格子的草皮，外緣不規則、微微垂落，蓋住接縫。只有外觀，不改碰撞。
// ai_assisted: true · human_reviewed: true
import * as THREE from 'three';
const CELL = 0.9, EDGE = 9;
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const soft = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v); return (hash(i, j) * (1 - s) + hash(i + 1, j) * s) * (1 - t) + (hash(i, j + 1) * (1 - s) + hash(i + 1, j + 1) * s) * t; };
/**
 * @param {(x:number,z:number)=>number} walk 行走高度  @param {(x:number,z:number)=>number} plan 設計高度  @param {(x:number,z:number)=>number} drawn 地形網格實際畫出的高度
 * @param {(x:number,y:number,z:number)=>boolean} skip 階梯與棧道旁不鋪  @param {number[][]} bands [x0, x1, z0, z1]
 */
export function buildTurfRim(walk, plan, drawn, skip, bands, material) {
  const pos = [], nor = [], uv = [], idx = [];
  for (const [x0, x1, z0, z1] of bands) {
    const nx = Math.ceil((x1 - x0) / CELL) + 1, nz = Math.ceil((z1 - z0) / CELL) + 1, H = new Float32Array(nx * nz), far = new Uint8Array(nx * nz).fill(EDGE), need = new Uint8Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * CELL, z = z0 + j * CELL, h = walk(x, z); H[j * nx + i] = h + Math.max(0, Math.min(0.3, plan(x, z) - h)); } // 岩頂量測面有淺凹，補回一些
    // 離崖邊幾格：0 代表這一點本身就在陡坡上
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, h = H[k]; let low = h; if (i) low = Math.min(low, H[k - 1]); if (i < nx - 1) low = Math.min(low, H[k + 1]); if (j) low = Math.min(low, H[k - nx]); if (j < nz - 1) low = Math.min(low, H[k + nx]); if (h < 20 || h - low > 0.9) far[k] = 0; }
    for (const s of [1, -1]) for (let q = 0; q < nx * nz; q++) { const k = s > 0 ? q : nx * nz - 1 - q, i = k % nx, j = (k - i) / nx; if (i - s >= 0 && i - s < nx) far[k] = Math.min(far[k], far[k - s] + 1); if (j - s >= 0 && j - s < nz) far[k] = Math.min(far[k], far[k - s * nx] + 1); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, x = x0 + i * CELL, z = z0 + j * CELL; if (!far[k] || !(drawn(x, z) < H[k] - 0.10) || skip(x, H[k], z)) continue;
      for (let b = Math.max(0, j - 2); b <= Math.min(nz - 1, j + 2); b++) for (let a = Math.max(0, i - 2); a <= Math.min(nx - 1, i + 2); a++) need[b * nx + a] = Math.max(need[b * nx + a], Math.abs(a - i) + Math.abs(b - j) < 2 ? 2 : 1);
    }
    const id = new Int32Array(nx * nz).fill(-1), top = (k, x, z) => H[k] + 0.05 + 0.12 * soft(x * 0.7, z * 0.7);
    const vertex = (i, j) => {
      const k = j * nx + i; if (id[k] >= 0) return id[k];
      let x = x0 + i * CELL, z = z0 + j * CELL; const keep = drawn(x, z) >= H[k] - 0.10, lip = far[k] <= 1 + Math.floor(1.5 * soft(x * 0.33 + 7, z * 0.33));
      let y = top(k, x, z); if (keep) y = need[k] > 1 ? Math.max(y, drawn(x, z) + 0.03) : drawn(x, z) - 0.10; else if (lip) y = H[k] - 0.38; x += (hash(i, j) - 0.5) * 0.5; z += (hash(j, i + 9) - 0.5) * 0.5;
      pos.push(x, y, z); uv.push(x / 680 + 0.5, 0.5 - z / 680); return id[k] = pos.length / 3 - 1;
    };
    const ok = (i, j) => { const k = j * nx + i; return far[k] > 0 && need[k] && !skip(x0 + i * CELL, H[k], z0 + j * CELL); };
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) if (ok(i, j) && ok(i + 1, j) && ok(i, j + 1) && ok(i + 1, j + 1)) { const a = vertex(i, j), b = vertex(i + 1, j), c = vertex(i, j + 1), d = vertex(i + 1, j + 1); idx.push(a, c, b, b, c, d); }
  }
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, material); m.name = 'f015_turf_rim'; m.receiveShadow = true; m.renderOrder = 1; return m;
}
