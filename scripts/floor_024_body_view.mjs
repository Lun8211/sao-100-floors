// What a skinned body shows in a step of a clip: poses it as three.js does, draws it into a small depth buffer without a browser, and keeps
// for every pixel its triangle and its place in the picture. Used by test_floor_024_light_folk.mjs.
import { readFileSync } from 'node:fs';
const kinds = {5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}, wide = {SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
export function open(file) {
  const bytes = readFileSync(file), size = bytes.readUInt32LE(12), g = JSON.parse(bytes.subarray(20,20+size)), bin = bytes.subarray(28+size);
  const read = i => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], K = kinds[a.componentType], at = bin.byteOffset+(v.byteOffset ?? 0)+(a.byteOffset ?? 0), n = a.count*wide[a.type]; const out = new K(bin.buffer.slice(at,at+n*K.BYTES_PER_ELEMENT)); return a.normalized ? Float32Array.from(out,x => x/(2**(8*K.BYTES_PER_ELEMENT)-1)) : out; };
  return {g,read};
}
const mul = (a,b) => { const o = new Float64Array(16); for (let c=0;c<4;c++) for (let r=0;r<4;r++) for (let k=0;k<4;k++) o[c*4+r] += a[k*4+r]*b[c*4+k]; return o; };
function trs(t,[x,y,z,w],s) { return [ (1-2*(y*y+z*z))*s[0],2*(x*y+z*w)*s[0],2*(x*z-y*w)*s[0],0, 2*(x*y-z*w)*s[1],(1-2*(x*x+z*z))*s[1],2*(y*z+x*w)*s[1],0, 2*(x*z+y*w)*s[2],2*(y*z-x*w)*s[2],(1-2*(x*x+y*y))*s[2],0, t[0],t[1],t[2],1 ]; }
export function figure(file) {
  const {g,read} = open(file), parent = new Map(); g.nodes.forEach((n,i) => n.children?.forEach(c => parent.set(c,i)));
  const node = g.nodes.find(n => n.mesh !== undefined), [prim] = g.meshes[node.mesh].primitives, at = prim.attributes;
  const p = read(at.POSITION), uv = read(at.TEXCOORD_0), f = read(prim.indices), j = at.JOINTS_0 !== undefined && read(at.JOINTS_0), w = j && read(at.WEIGHTS_0), skin = j && g.skins[0], inv = j && read(skin.inverseBindMatrices);
  const targets = (g.meshes[node.mesh].extras?.targetNames ?? []).map((n,i) => [n,prim.targets?.[i]?.POSITION]).filter(t => t[1] !== undefined).map(([n,i]) => [n,read(i)]);
  function pose(clip,share) {
    const now = g.nodes.map(n => ({t:n.translation ?? [0,0,0],r:n.rotation ?? [0,0,0,1],s:n.scale ?? [1,1,1]})), a = g.animations?.find(x => x.name === clip); let morph = [];
    if (a) { const end = Math.max(...a.samplers.map(s => g.accessors[s.input].max[0])), time = end*share;
      for (const c of a.channels) { const s = a.samplers[c.sampler], T = read(s.input), V = read(s.output); let k = 0; while (k < T.length-2 && T[k+1] < time) k++; const n = V.length/T.length, u = T.length > 1 ? Math.min(1,Math.max(0,(time-T[k])/(T[k+1]-T[k]))) : 0, A = V.subarray(k*n,k*n+n), B = T.length > 1 ? V.subarray((k+1)*n,(k+1)*n+n) : A;
        const sign = c.target.path === 'rotation' && A.reduce((q,x,i) => q+x*B[i],0) < 0 ? -1 : 1; let v = Array.from(A,(x,i) => x*(1-u)+sign*B[i]*u); if (c.target.path === 'rotation') { const l = Math.hypot(...v); v = v.map(x => x/l); }
        if (c.target.path === 'weights') morph = v; else now[c.target.node][{translation:'t',rotation:'r',scale:'s'}[c.target.path]] = v; } }
    const memo = new Map(), world = i => { if (!memo.has(i)) { const n = now[i], m = g.nodes[i].matrix ?? trs(n.t,n.r,n.s); memo.set(i,parent.has(i) ? mul(world(parent.get(i)),m) : m); } return memo.get(i); };
    const b = j ? skin.joints.map((n,k) => mul(world(n),inv.subarray(k*16,k*16+16))) : null, own = j ? null : world(g.nodes.indexOf(node)), out = new Float32Array(p.length);
    for (let i=0;i<p.length/3;i++) { let [x,y,z] = p.subarray(i*3,i*3+3); morph.forEach((m,k) => { if (m && targets[k]) { x += m*targets[k][1][i*3]; y += m*targets[k][1][i*3+1]; z += m*targets[k][1][i*3+2]; } });
      for (let k=0;k<(j ? 4 : 1);k++) { const q = j ? w[i*4+k] : 1; if (!q) continue; const m = j ? b[j[i*4+k]] : own; for (let r=0;r<3;r++) out[i*3+r] += q*(m[r]*x+m[4+r]*y+m[8+r]*z+m[12+r]); } }
    return out;
  }
  return {f,uv,pose,both:g.materials[0].doubleSided,clips:g.animations?.map(a => a.name) ?? []};
}
export function look(fig,pts,yaw,box,high = 160) {
  const wd = high, depth = new Float32Array(wd*high).fill(-1e9), id = new Int32Array(wd*high).fill(-1), st = new Float32Array(wd*high*2), c = Math.cos(yaw), s = Math.sin(yaw), k = high/box.h*.96, X = [],Y = [],Z = [];
  for (let i=0;i<pts.length/3;i++) { const x = pts[i*3]-box.x, z = pts[i*3+2]-box.z; X[i] = (x*c-z*s)*k+wd/2; Z[i] = x*s+z*c; Y[i] = high*.98-(pts[i*3+1]-box.y)*k; }
  for (let t=0;t<fig.f.length;t+=3) { const [a,b,d] = fig.f.subarray(t,t+3), area = (X[b]-X[a])*(Y[d]-Y[a])-(X[d]-X[a])*(Y[b]-Y[a]); if (area === 0 || (!fig.both && area > 0)) continue;
    const x0 = Math.max(0,Math.ceil(Math.min(X[a],X[b],X[d])-.5)), x1 = Math.min(wd-1,Math.floor(Math.max(X[a],X[b],X[d])-.5)), y0 = Math.max(0,Math.ceil(Math.min(Y[a],Y[b],Y[d])-.5)), y1 = Math.min(high-1,Math.floor(Math.max(Y[a],Y[b],Y[d])-.5));
    for (let y=y0;y<=y1;y++) for (let x=x0;x<=x1;x++) { const u = ((X[d]-X[b])*(y+.5-Y[b])-(Y[d]-Y[b])*(x+.5-X[b]))/area, v = ((X[a]-X[d])*(y+.5-Y[d])-(Y[a]-Y[d])*(x+.5-X[d]))/area, q = 1-u-v; if (u<0||v<0||q<0) continue; const z = u*Z[a]+v*Z[b]+q*Z[d], i = y*wd+x; if (z <= depth[i]) continue; depth[i] = z; id[i] = t/3; for (let e=0;e<2;e++) st[i*2+e] = u*fig.uv[a*2+e]+v*fig.uv[b*2+e]+q*fig.uv[d*2+e]; } }
  return {id,st,wd,high,depth};
}
export function bounds(pts) { const lo = [1e9,1e9,1e9], hi = [-1e9,-1e9,-1e9]; pts.forEach((v,i) => { lo[i%3] = Math.min(lo[i%3],v); hi[i%3] = Math.max(hi[i%3],v); }); return {x:(lo[0]+hi[0])/2,z:(lo[2]+hi[2])/2,y:lo[1],h:hi[1]-lo[1]}; }

// Which piece of the model (what hangs together) a place in the picture belongs to; -1 for none.
export function chart(fig,pts,n = 512) {
  const seat = new Map(), to = []; for (let i=0;i<pts.length/3;i++) { const k = [0,1,2].map(a => Math.round(pts[i*3+a]*2e4)).join(); if (!seat.has(k)) seat.set(k,i); to[i] = seat.get(k); }
  const up = i => { while (to[i] !== i) i = to[i] = to[to[i]]; return i; };
  for (let t=0;t<fig.f.length;t+=3) { const a = up(fig.f[t]); for (const k of [1,2]) { const b = up(fig.f[t+k]); if (a !== b) to[b] = up(a); } }
  const map = new Int32Array(n*n).fill(-1);
  for (let t=0;t<fig.f.length;t+=3) { const q = [0,1,2].map(k => fig.f[t+k]), X = q.map(i => fig.uv[i*2]*n), Y = q.map(i => fig.uv[i*2+1]*n), area = (X[1]-X[0])*(Y[2]-Y[0])-(X[2]-X[0])*(Y[1]-Y[0]), id = up(q[0]); if (!area) continue;
    for (let y=Math.max(0,Math.floor(Math.min(...Y))-1);y<=Math.min(n-1,Math.max(...Y)+1);y++) for (let x=Math.max(0,Math.floor(Math.min(...X))-1);x<=Math.min(n-1,Math.max(...X)+1);x++) { const u = ((X[2]-X[1])*(y+.5-Y[1])-(Y[2]-Y[1])*(x+.5-X[1]))/area, v = ((X[0]-X[2])*(y+.5-Y[2])-(Y[0]-Y[2])*(x+.5-X[2]))/area, w = 1-u-v, m = Math.min(u,v,w); if (m >= 0 || (m > -.3 && map[y*n+x] < 0)) map[y*n+x] = id; } }
  return (s,t) => map[Math.min(n-1,Math.max(0,Math.floor(t*n)))*n+Math.min(n-1,Math.max(0,Math.floor(s*n)))];
}

// Per step of the walk, the share of pixels (%) well inside one piece of `full` where `light` shows another piece or a hole.
export function mismatch(full,light,{clip = 'Walk',steps = 8,views = [0,.8,-.8,Math.PI],margin = 3} = {}) {
  const rest = full.pose('Idle',0), box = bounds(rest), piece = chart(full,rest), out = [];
  for (let k=0;k<steps;k++) {
    const a = full.pose(clip,k/steps), b = light.pose(clip,k/steps);
    let bad = 0, all = 0;
    for (const yaw of views) {
      const p = look(full,a,yaw,box), q = look(light,b,yaw,box), own = p.id.map((d,i) => d < 0 ? -1 : piece(p.st[i*2],p.st[i*2+1]));
      for (let y=margin;y<p.high-margin;y++) for (let x=margin;x<p.wd-margin;x++) {
        const i = y*p.wd+x;
        if (own[i] < 0) continue;
        all++;
        let inner = true;
        for (let dy=-margin;dy<=margin && inner;dy++) for (let dx=-margin;dx<=margin;dx++) if (own[i+dy*p.wd+dx] !== own[i]) { inner = false; break; }
        if (!inner) continue;
        const now = q.id[i] < 0 ? -2 : piece(q.st[i*2],q.st[i*2+1]);
        if (now !== -1 && now !== own[i]) bad++;
      }
    }
    out.push(bad/all*100);
  }
  return out;
}
