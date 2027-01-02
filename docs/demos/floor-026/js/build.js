// A small box of building tools: flat-shaded, coloured shapes merged into one mesh.
import * as THREE from 'three';

export class Builder {
  constructor() { this.position = []; this.normal = []; this.color = []; this.base = new THREE.Matrix4(); }
  at(x, y, z, turn = 0) { this.base.makeRotationY(turn).setPosition(x, y, z); return this; }
  face(points, color) {
    const v = points.map(p => new THREE.Vector3(...p).applyMatrix4(this.base)), c = new THREE.Color(color);
    const n = new THREE.Vector3().subVectors(v[1], v[0]).cross(new THREE.Vector3().subVectors(v[2], v[0])).normalize();
    for (let i = 2; i < v.length; i++) for (const p of [v[0], v[i - 1], v[i]]) {
      this.position.push(p.x, p.y, p.z); this.normal.push(n.x, n.y, n.z); this.color.push(c.r, c.g, c.b);
    }
    return this;
  }
  box(x, y, z, w, h, d, color, top = color) { // centre of the base, then size
    const a = x - w / 2, b = x + w / 2, e = z - d / 2, f = z + d / 2, t = y + h;
    this.face([[a, y, f], [b, y, f], [b, t, f], [a, t, f]], color).face([[b, y, e], [a, y, e], [a, t, e], [b, t, e]], color);
    this.face([[b, y, f], [b, y, e], [b, t, e], [b, t, f]], color).face([[a, y, e], [a, y, f], [a, t, f], [a, t, e]], color);
    return this.face([[a, t, f], [b, t, f], [b, t, e], [a, t, e]], top);
  }
  gable(w, y, h, d, over, color, wall) { // ridge along x
    const a = w / 2 + over, e = d / 2 + over, low = y - over * h / (d / 2), t = y + h, k = .28;
    this.face([[-a, low, e], [a, low, e], [a, t, 0], [-a, t, 0]], color).face([[a, low, -e], [-a, low, -e], [-a, t, 0], [a, t, 0]], color);
    this.face([[-a, low - k, e], [a, low - k, e], [a, low, e], [-a, low, e]], color).face([[a, low - k, -e], [-a, low - k, -e], [-a, low, -e], [a, low, -e]], color);
    for (const s of [1, -1]) {
      const x = s * w / 2, p = [[x, y, d / 2], [x, y, -d / 2], [x, t - .1, 0]];
      this.face(s > 0 ? p : [p[1], p[0], p[2]], wall);
    }
    return this;
  }
  prism(x, y, z, r0, r1, h, sides, color, top = color) {
    const ring = (r, v) => Array.from({ length: sides }, (_, i) => { const a = i * 2 * Math.PI / sides; return [x + r * Math.sin(a), v, z + r * Math.cos(a)]; });
    const low = ring(r0, y), high = ring(r1, y + h);
    for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; this.face([low[i], low[j], high[j], high[i]], Array.isArray(color) ? color[i % color.length] : color); }
    return this.face(high, top);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'color']) g.setAttribute(k, new THREE.Float32BufferAttribute(this[k], 3));
    g.computeBoundingSphere();
    return g;
  }
}
