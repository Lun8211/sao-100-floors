// ai_assisted: true · human_reviewed: false
// 布萊恩港下層棧橋。局部座標，梯口寬 3.6 m，外側扶手中心在 -3.2。
import { KIT_INDEX as L } from './kit-layers.js';

const edge = -3.2, foot = 13.55, end = 19.5, floor = 19.3;
export const isQuay = m => m.label === 'market' && (m.cls === 'kit-4096' || m.cls === 'far-kit-4096');

export function marketDeck(d) {
  const rail = d.c.find(c => c.a?.[0] === -5 && c.a[1] === 11.6 && c.b[1] === end);
  if (!rail) return d;
  // The upper deck starts 10 cm before the end of the original ramp.
  // Match the walk slope to its actual lip to avoid a double step there.
  for (const tri of d.w) {
    if (tri.some(([x,y,z]) => x === -7 && y === floor && z === 13.7)) {
      for (const p of tri) if (p[1] === 22.5 && p[2] === 9.5) p[2] = 9.6;
    }
  }
  rail.a = [edge, foot];
  rail.b = [edge, end];
  d.c.push({ ...rail, a: [-5, end] });
  const a = [-5, floor, 11.6], b = [-5, floor, end], c = [edge, floor, end], e = [edge, floor, 11.6];
  d.w.push([a,b,c], [a,c,e]);
  // 圖像和碰撞都從同一份擺設讀取。挪開壓在第一階的桶與通道上的鹽堆。
  for (const [name, m] of d.i) {
    if (name === 'crate_stack' && m[12] === -7.4 && m[14] === 16.4) m[12] = -8.1;
    if (name === 'barrel_side' && m[12] === -6.2 && m[14] === 13.6) m[12] = -10.4;
    if (name === 'salt_pile_small' && m[12] === -6.8 && m[14] === 14.8) m[12] = -9.9;
  }
  return d;
}

// 舊繩欄及第一階上自動取樣的細碰撞，不含左右梯梁。
export function oldQuaySolid([x,,z], e) {
  return e[0] > x-7.5 && e[0] < x-4.9 && e[1] > z+13.2 && e[1] < z+13.75 &&
    e.at(-2) > 19.7 && e.at(-1) < 20.3 && e.at(-3) <= 0.12;
}

// 在合批前只剔除舊欄與兩片懸空的砌石皮。保留後方轉角柱及相鄰橫繩。
export function trimQuay(m, [P,,,,K,I]) {
  const unit = m.sc / 65535;
  function inside(i, wall) {
    const j = 4 * (m.v0 + I[i]);
    const x = P[j]*unit + m.off[0], y = P[j+1]*unit + m.off[1], z = P[j+2]*unit + m.off[2];
    return wall ? x >= -7.42 && x <= -2.98 && y >= 18.88 && y <= 22.42 && z >= 9.48 && z <= 13.62 :
      Math.abs(x+5) < 0.09 && y > 19.26 && y < 20.44 && z > 11.5 && z < 19.6;
  }
  let q = m.i0;
  for (let i = q, stop = i + m.ni; i < stop; i += 3) {
    const l = K[4 * (m.v0 + I[i])], wall = l === L.rubble_wall;
    if ((wall || l === L.rope || l === L.timber_dark) && inside(i,wall) && inside(i+1,wall) && inside(i+2,wall)) {
      if (l !== L.timber_dark || P[4*(m.v0+I[i])+2]*unit + m.off[2] < end-0.1) continue;
    }
    I[q++] = I[i]; I[q++] = I[i+1]; I[q++] = I[i+2];
  }
  m.ni = q - m.i0;
}

// 以橫向或縱向的斜梁組出碼頭的樁、斜撐、封邊和欄杆，長軸順木紋。
export function landing(mesh, lod) {
  const wood = L.timber_dark;
  function beam(a, b, w, h = w, layer = wood) {
    const [x,y,z] = b.map((u,i) => u-a[i]), d = Math.hypot(x,y,z);
    const u = x ? [0,0,1] : [1,0,0], v = x ? [y/d,-x/d,0] : [0,z/d,-y/d];
    const ring = p => [[-1,-1],[1,-1],[1,1],[-1,1]].map(([s,t]) =>
      p.map((n,i) => n + (u[i]*w*s+v[i]*h*t)*0.5));
    const r = ring(a), s = ring(b);
    mesh.face(layer, ...r.slice().reverse());
    mesh.face(layer, ...s);
    for (let j=0; j<4; j++) {
      const k = (j+1)%4;
      mesh.face(layer,r[k],s[k],s[j],r[j]);
    }
  }
  const outer = -3, bays = [foot, 15.55, 17.525, end];
  // Match the 38 courses of weathered timber on the lower dock.
  const rows = lod === 0 ? 38 : 1;
  for (let i=0; i<rows; i++) {
    const z = 11.6 + 7.9*(i+.5)/rows;
    beam([-4.99,19.22,z],[outer,19.22,z],7.9/rows-.012,.16,rows>1 ? L.wood_weathered : L.planks_deck);
  }
  beam([-5,19.04,11.6],[-5,19.04,end],.2,.19);
  beam([edge,19,9.5],[edge,19,end],0.32,0.29);
  beam([-7.2,18.77,13.42],[edge,18.77,13.42],0.32,0.26);
  for (const z of [9.65,13.42,16.5,19.34]) {
    beam([edge,lod === 2 ? 16.42 : -1,z],[edge,18.9,z],0.31);
    if (lod < 2) {
      beam([edge,18.48,z],[edge,18.68,z],0.35,0.35,L.iron_forged);
      beam([edge,17.1,z],[edge,17.2,z],0.34,0.34,L.iron_forged);
    }
  }
  for (const [z,b] of [[9.65,13.42],[13.42,16.5],[16.5,19.34]]) {
    beam([edge,lod === 2 ? 16.6 : 15.2,z],[edge,18.72,b],0.19);
    if (!lod) beam([edge-0.18,18.72,z],[edge-0.18,15.2,b],0.15);
  }
  for (const x of [-7.2,edge]) beam([x,18.97,13.52],[x,22.13,9.5],0.29,0.35);
  for (const z of bays.slice(1)) {
    beam([edge,19.27,z],[edge,20.42,z],0.15);
    if (!lod) beam([edge,20.34,z],[edge,20.39,z],0.162,0.162,L.bronze);
  }
  for (const h of [19.8,20.23]) {
    const rope = (a,b) => {
      const mid = a.map((v,i) => (v+b[i])*0.5 - (i===1 ? 0.085 : 0));
      beam(a,mid,0.047,0.047,L.rope);
      beam(mid,b,0.047,0.047,L.rope);
    };
    for (let j=1; j<bays.length; j++) rope([edge,j === 1 ? h+.12 : h,bays[j-1]],[edge,h,bays[j]]);
    rope([-5,h,end],[edge,h,end]);
  }
}
