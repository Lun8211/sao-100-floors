// 選用：地面高低不平時，讓預警貼著地面起伏。three.js 與 createGroundWarn 的結果由樓層傳入，高度由樓層的函式決定。
// 水平方向的形狀與判定不變，只多了高度。用法見 README.md。
const EDGE = .1; // 相鄰兩點的高度突然差超過這麼多公尺，就是台階的邊
const MOVES = ['x', 'z', 'facing', 'radius', 'halfAngle', 'length', 'width'];

// height(x, z)：場景座標的地面高度。lift 是離地多高。cells 是每邊切幾格，cells² × 2 個三角形，仍是一次繪製。
// 傳回的物件用法和 warn 相同；show 與 follow 不必給 y。
export function drapeGroundWarn({ THREE, warn, height, lift = .05, cells = 16 }) {
  const { mesh } = warn, side = cells + 1, geometry = new THREE.PlaneGeometry(2.04, 2.04, cells, cells).rotateX(-Math.PI / 2);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.2); // 高度寫在頂點裡，外接球放寬
  mesh.geometry.dispose();
  mesh.geometry = geometry;
  const p = geometry.attributes.position, flat = p.array.slice(), v = new THREE.Vector3(), high = new Float32Array(p.count), move = new Float32Array(p.count);
  const at = (x, z) => { v.set(x, 0, z).applyMatrix4(mesh.matrix); return height(v.x, v.z); };
  // 台階的邊落在 i、j 兩點之間：把較近的那個頂點移到邊上（高的那一側），預警才會沿著邊緣摺下去，不會切成鋸齒
  function snap(i, j) {
    if (Math.abs(high[i] - high[j]) < EDGE) return;
    let a = 0, b = 1, ha = high[i], hb = high[j];
    const ax = flat[i * 3], az = flat[i * 3 + 2], dx = flat[j * 3] - ax, dz = flat[j * 3 + 2] - az;
    for (let n = 0; n < 7; n++) {
      const m = (a + b) / 2, h = at(ax + dx * m, az + dz * m);
      if (Math.abs(h - ha) > Math.abs(hb - h)) { b = m; hb = h; } else { a = m; ha = h; }
      if (Math.abs(ha - hb) < EDGE) return; // 只是斜坡
    }
    const t = ha > hb ? a : b, k = t < .5 ? i : j, far = Math.min(t, 1 - t);
    if (far >= move[k]) return;
    move[k] = far;
    p.setXYZ(k, ax + dx * t, Math.max(ha, hb), az + dz * t);
  }
  function drape() {
    mesh.updateMatrix();
    move.fill(1);
    for (let i = 0; i < p.count; i++) p.setXYZ(i, flat[i * 3], high[i] = at(flat[i * 3], flat[i * 3 + 2]), flat[i * 3 + 2]);
    for (let i = 0; i < p.count; i++) { if ((i + 1) % side) snap(i, i + 1); if (i + side < p.count) snap(i, i + side); }
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + lift - mesh.position.y);
    p.needsUpdate = true;
  }
  return {
    ...warn, mesh,
    get area() { return warn.area; },
    get active() { return warn.active; },
    show(area) { warn.show({ ...area, y: height(area.x, area.z) }); if (warn.area) drape(); },
    follow(next) {
      const { area } = warn;
      if (!warn.active || !MOVES.some((k) => next[k] !== undefined && next[k] !== area[k])) return; // 沒動就不重算
      warn.follow({ ...next, y: height(next.x ?? area.x, next.z ?? area.z) });
      drape();
    },
    dispose() { warn.dispose(); geometry.dispose(); },
  };
}
