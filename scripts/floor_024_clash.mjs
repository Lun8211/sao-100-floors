// Measures how deep the arms of the crab go into its body, its legs, the other arm or the ground, on the skinned mesh of a GLB.
// node scripts/floor_024_clash.mjs [file.glb] [clip ...]
// Every closed piece hangs on one joint. Points, edge middles and face middles of one piece are brought into the rest place of the other
// and tested with the winding number, in both directions; the depth is the distance to the nearest face of the piece they are in.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mid = (...p) => [0, 1, 2].map(i => p.reduce((s, q) => s + q[i], 0) / p.length);
const size = v => Math.sqrt(dot(v, v));
const spin = ([x, y, z, w], v) => { const t = cross([x, y, z], v).map(n => 2 * n), c = cross([x, y, z], t); return [0, 1, 2].map(i => v[i] + w * t[i] + c[i]); };
const grid = q => { const [a, b, c] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(v => spin(q, v)); return [a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]]; };
const times = ([a, b, c, d], [e, f, g, h]) => [d * e + a * h + b * g - c * f, d * f - a * g + b * h + c * e, d * g + a * f - b * e + c * h, d * h - a * e - b * f - c * g];

export function load(path) {
  const data = readFileSync(path), n = data.readUInt32LE(12), info = JSON.parse(data.subarray(20, 20 + n)), bin = data.subarray(28 + n);
  const kinds = {5121:[1,'readUInt8',255],5122:[2,'readInt16LE',32767],5123:[2,'readUInt16LE',65535],5126:[4,'readFloatLE',1]};
  const values = i => {
    const a = info.accessors[i], v = info.bufferViews[a.bufferView], c = {SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type], [bytes, get, full] = kinds[a.componentType];
    return Array.from({length:a.count}, (_, r) => Array.from({length:c}, (_, k) => bin[get](v.byteOffset + r * (v.byteStride ?? c * bytes) + k * bytes) / (a.normalized ? full : 1)));
  };
  const part = info.meshes[0].primitives[0], names = info.skins[0].joints.map(i => info.nodes[i].name), parent = names.map(() => -1);
  info.nodes.forEach((node, i) => node.children?.forEach(c => { parent[c] = i; }));
  const rest = [];
  names.forEach((_, i) => { const t = info.nodes[i].translation; rest.push(parent[i] < 0 ? t : t.map((v, k) => v + rest[parent[i]][k])); });
  return {info, names, parent, rest, pieces:pieces(values(part.attributes.POSITION), values(part.attributes.JOINTS_0), values(part.indices).flat(), names, rest), poses:clip => poses(info, values, names, parent, clip)};
}

function pieces(points, joints, index, names, rest) {
  // Points that only differ in the picture are one point again; what hangs together is one piece.
  const ids = new Map(), to = points.map((p, i) => { const k = p.map(v => v.toFixed(5)).join() + joints[i][0]; if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k); });
  const at = [], joint = [], root = [...ids.values()];
  to.forEach((k, i) => { at[k] = points[i]; joint[k] = joints[i][0]; });
  const find = k => { while (root[k] !== k) k = root[k] = root[root[k]]; return k; };
  const faces = [];
  for (let i = 0; i < index.length; i += 3) { const f = [0, 1, 2].map(k => to[index[i + k]]); if (new Set(f).size === 3) { faces.push(f); root[find(f[0])] = find(f[1]); root[find(f[1])] = find(f[2]); } }
  const groups = new Map();
  for (const f of faces) { const k = find(f[0]); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(f); }
  return [...groups.values()].map(list => {
    const use = [...new Set(list.flat())], tris = list.map(f => f.map(k => at[k])), edges = new Map();
    for (const f of list) for (let i = 0; i < 3; i++) edges.set(f[i] + ',' + f[(i + 1) % 3], [f[i], f[(i + 1) % 3]]);
    // Plates, shell and belly are open at the hidden side: a fan shuts them for the winding number.
    const open = [...edges.values()].filter(([a, b]) => !edges.has(b + ',' + a)), centre = open.length ? mid(...open.map(([a]) => at[a])) : null;
    const j = joint[use[0]], box = [0, 1, 2].map(i => [Math.min(...use.map(k => at[k][i])), Math.max(...use.map(k => at[k][i]))]);
    return {joint:names[j], j, tris, flat:Float64Array.from([...tris, ...open.map(([a, b]) => [at[b], at[a], centre])].flat(2)), box, points:use.map(k => at[k]),
      probes:[...use.map(k => at[k]), ...tris.map(t => mid(...t)), ...tris.flatMap(([a, b, c]) => [mid(a, b), mid(b, c), mid(c, a)])], centre:mid(...use.map(k => at[k])),
      round:Math.max(...use.map(k => size(sub(at[k], mid(...use.map(q => at[q]))))))};
  });
}

function poses(info, values, names, parent, clip) {
  const a = info.animations.find(a => a.name === clip), tracks = a.channels.map(c => ({...c.target, v:values(a.samplers[c.sampler].output)}));
  return Array.from({length:Math.max(...tracks.map(t => t.v.length))}, (_, f) => {
    const q = names.map(() => [0, 0, 0, 1]), t = names.map((_, i) => info.nodes[i].translation), out = [];
    for (const c of tracks) (c.path === 'rotation' ? q : t)[c.node] = c.v[f];
    names.forEach((_, i) => {
      const n = Math.hypot(...q[i]), own = q[i].map(v => v / n);
      out.push(parent[i] < 0 ? {q:own, t:t[i]} : {q:times(out[parent[i]].q, own), t:spin(out[parent[i]].q, t[i]).map((v, k) => v + out[parent[i]].t[k])});
    });
    return out;
  });
}

// A piece is closed, so the winding number changes only at its skin: in a cell of its box that no face touches one answer
// holds for every point. Only points in cells with skin are worked out one by one.
const CELLS = 24;
const inside = (p, piece) => {
  const cell = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const [low, high] = piece.box[i];
    if (p[i] <= low || p[i] >= high) return false;
    cell[i] = Math.min(CELLS - 1, Math.floor((p[i] - low) / (high - low) * CELLS));
  }
  const cells = piece.cells ??= new Map(), key = (cell[0] * CELLS + cell[1]) * CELLS + cell[2];
  if (!cells.has(key)) {
    const [low, high] = [0, 1].map(e => cell.map((c, i) => piece.box[i][0] + (piece.box[i][1] - piece.box[i][0]) * (c + e) / CELLS + (e ? 1e-6 : -1e-6)));
    const s = piece.flat;
    let empty = true;
    for (let i = 0; i < s.length && empty; i += 9) empty = [0, 1, 2].some(k => Math.max(s[i + k], s[i + 3 + k], s[i + 6 + k]) < low[k] || Math.min(s[i + k], s[i + 3 + k], s[i + 6 + k]) > high[k]);
    cells.set(key, empty ? winds(low.map((v, i) => (v + high[i]) / 2), piece) : null);
  }
  return cells.get(key) ?? winds(p, piece);
};
const winds = ([x, y, z], piece) => {
  const s = piece.flat;
  let sum = 0;
  for (let i = 0; i < s.length; i += 9) {
    const ax = s[i] - x, ay = s[i + 1] - y, az = s[i + 2] - z, bx = s[i + 3] - x, by = s[i + 4] - y, bz = s[i + 5] - z, cx = s[i + 6] - x, cy = s[i + 7] - y, cz = s[i + 8] - z;
    const a = Math.sqrt(ax * ax + ay * ay + az * az), b = Math.sqrt(bx * bx + by * by + bz * bz), c = Math.sqrt(cx * cx + cy * cy + cz * cz);
    sum += Math.atan2(ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx), a * b * c + (ax * bx + ay * by + az * bz) * c + (bx * cx + by * cy + bz * cz) * a + (cx * ax + cy * ay + cz * az) * b);
  }
  return Math.abs(sum) > Math.PI;
};

function away(p, [a, b, c]) {
  const ab = sub(b, a), ac = sub(c, a), n = cross(ab, ac), nn = dot(n, n), ap = sub(p, a);
  const v = dot(cross(ap, ac), n) / nn, w = dot(cross(ab, ap), n) / nn;
  if (v >= 0 && w >= 0 && v + w <= 1) return Math.abs(dot(ap, n)) / Math.sqrt(nn);
  const edge = (s, e) => { const d = sub(e, s), q = sub(p, s), k = Math.min(1, Math.max(0, dot(q, d) / dot(d, d))); return size(sub(q, d.map(x => x * k))); };
  return Math.min(edge(a, b), edge(b, c), edge(c, a));
}

const JOINT = .13; // around a shoulder or a finger hinge the pieces overlap on purpose
export function clashes(crab, clip) {
  const {names, rest} = crab, frames = crab.poses(clip), world = (pose, j, p) => { const m = pose[j].m ??= grid(pose[j].q), [x, y, z] = sub(p, rest[j]), t = pose[j].t; return [m[0] * x + m[1] * y + m[2] * z + t[0], m[3] * x + m[4] * y + m[5] * z + t[1], m[6] * x + m[7] * y + m[8] * z + t[2]]; };
  const local = (pose, j, p) => { const m = pose[j].m ??= grid(pose[j].q), [x, y, z] = sub(p, pose[j].t), t = rest[j]; return [m[0] * x + m[3] * y + m[6] * z + t[0], m[1] * x + m[4] * y + m[7] * z + t[1], m[2] * x + m[5] * y + m[8] * z + t[2]]; };
  const limb = p => p.joint.match(/^(arm[AB]|hand|finger)([LR])$/), arms = crab.pieces.filter(limb), pairs = [];
  for (const a of arms) for (const b of crab.pieces) {
    const [, kind, s] = limb(a), other = limb(b);
    if (other && other[2] === s ? kind !== 'finger' || other[1] !== 'hand' : other && s === 'R') continue;
    const hinge = other && other[2] === s ? 'finger' + s : kind === 'armA' && b.joint === 'body' ? 'armA' + s : null;
    pairs.push({a, b, hinge:hinge && names.indexOf(hinge), what:other ? (other[2] === s ? 'own hand' : 'other arm') : b.joint.startsWith('leg') ? 'leg' : b.joint === 'body' ? 'body' : 'face'});
  }
  const worst = {ground:{depth:-.05}};
  frames.forEach((pose, frame) => {
    const centres = new Map(crab.pieces.map(p => [p, world(pose, p.j, p.centre)]));
    for (const p of crab.pieces) if (centres.get(p)[1] - p.round < .05) for (const q of p.points) { const y = world(pose, p.j, q)[1]; if (-y > worst.ground.depth) worst.ground = {depth:-y, frame, joint:p.joint}; }
    for (const {a, b, hinge, what} of pairs) {
      if (size(sub(centres.get(a), centres.get(b))) > a.round + b.round) continue;
      for (const [from, into] of [[a, b], [b, a]]) { const near = local(pose, from.j, centres.get(into)); for (const p of from.probes) {
        if (size(sub(p, near)) > into.round) continue;
        const spot = world(pose, from.j, p);
        if (hinge !== null && size(sub(spot, pose[hinge].t)) < JOINT) continue;
        const q = local(pose, into.j, spot);
        if (!inside(q, into)) continue;
        const depth = Math.min(...into.tris.map(t => away(q, t)));
        const key = what; (worst[key] ??= {depth:0, frames:new Set()}).frames.add(frame);
        if (depth > worst[key].depth) Object.assign(worst[key], {depth, frame, joint:a.joint, with:b.joint, at:spot.map(v => +v.toFixed(2))});
      } }
    }
  });
  return worst;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [file, ...clips] = process.argv.slice(2), crab = load(file ?? fileURLToPath(new URL('../docs/shared/models/monsters/monster_crab.glb', import.meta.url)));
  for (const clip of clips.length ? clips : crab.info.animations.map(a => a.name)) for (const [what, w] of Object.entries(clashes(crab, clip)))
    console.log(clip.padEnd(7), what.padEnd(10), `${(w.depth * 1000).toFixed(1)} mm`.padStart(9), ` frame ${w.frame} ${w.joint}${w.with ? ` in ${w.with} at ${w.at}  frames ${[...w.frames].sort((a, b) => a - b).join(' ')}` : ''}`);
}
