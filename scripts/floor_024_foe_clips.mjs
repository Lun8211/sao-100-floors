// Reads the clips of a monster's GLB and tells where its joints and its skin are, for the numbers in foe-data.js.
// node scripts/floor_024_foe_clips.mjs                              prints foe-weapons.js
// node scripts/floor_024_foe_clips.mjs file.glb [clip [joint ...]]  prints the facts of a file, or joints in every frame
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const times = (a, b) => {
  const m = new Float64Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) m[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return m;
};
const compose = ([x, y, z], [i, j, k, w], [a, b, c]) => Float64Array.of(
  (1 - 2 * (j * j + k * k)) * a, 2 * (i * j + k * w) * a, 2 * (i * k - j * w) * a, 0,
  2 * (i * j - k * w) * b, (1 - 2 * (i * i + k * k)) * b, 2 * (j * k + i * w) * b, 0,
  2 * (i * k + j * w) * c, 2 * (j * k - i * w) * c, (1 - 2 * (i * i + j * j)) * c, 0, x, y, z, 1);
export const at = (m, [x, y, z]) => [0, 1, 2].map(i => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i]);

export function readClips(name) {
  const data = readFileSync(new URL(`../docs/demos/floor-024/${name}`, import.meta.url));
  const n = data.readUInt32LE(12), info = JSON.parse(data.subarray(20, 20 + n)), bin = data.subarray(28 + n);
  const kinds = {5121:[1,'readUInt8',255],5122:[2,'readInt16LE',32767],5123:[2,'readUInt16LE',65535],5126:[4,'readFloatLE',1]};
  const values = i => {
    const a = info.accessors[i], v = info.bufferViews[a.bufferView], c = {SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type], [bytes, get, full] = kinds[a.componentType];
    return Array.from({length:a.count}, (_, r) => Array.from({length:c}, (_, k) => bin[get]((v.byteOffset ?? 0) + (a.byteOffset ?? 0) + r * (v.byteStride ?? c * bytes) + k * bytes) / (a.normalized ? full : 1)));
  };
  const {nodes} = info, parent = nodes.map(() => -1);
  nodes.forEach((node, i) => node.children?.forEach(c => { parent[c] = i; }));
  const {joints} = info.skins[0], bind = values(info.skins[0].inverseBindMatrices);
  const skins = nodes.filter(o => o.mesh !== undefined && o.skin !== undefined).flatMap(o => info.meshes[o.mesh].primitives).map(p => {
    const [points, who, how] = ['POSITION','JOINTS_0','WEIGHTS_0'].map(k => values(p.attributes[k]));
    return points.map((point, i) => {
      const use = who[i].map((j, k) => [j, how[i][k]]).filter(u => u[1] > 0);
      return {point, use, most:nodes[joints[use.reduce((a, b) => b[1] > a[1] ? b : a)[0]]].name};
    });
  }).flat();
  const clips = Object.fromEntries((info.animations ?? []).map(a => [a.name, a.channels.map(c => ({...c.target, time:values(a.samplers[c.sampler].input).flat(), v:values(a.samplers[c.sampler].output)}))]));
  // Matrices of all nodes of a clip at t seconds.
  function pose(clip, t) {
    const own = nodes.map(o => ({translation:o.translation ?? [0, 0, 0], rotation:o.rotation ?? [0, 0, 0, 1], scale:o.scale ?? [1, 1, 1]}));
    for (const {node, path, time, v} of clips[clip]) {
      const b = Math.max(1, time.findIndex(s => s >= t)), last = t >= time.at(-1), i = last ? time.length - 1 : b, h = Math.max(0, i - 1);
      const k = last || time.length < 2 ? 1 : Math.min(1, Math.max(0, (t - time[h]) / (time[i] - time[h])));
      const flip = path === 'rotation' && v[h].reduce((s, x, j) => s + x * v[i][j], 0) < 0 ? -1 : 1, mixed = v[h].map((x, j) => x * (1 - k) + flip * v[i][j] * k), size = path === 'rotation' ? Math.hypot(...mixed) : 1;
      own[node][path] = mixed.map(x => x / size);
    }
    const done = [];
    const whole = i => done[i] ??= parent[i] < 0 ? compose(...Object.values(own[i])) : times(whole(parent[i]), compose(...Object.values(own[i])));
    return nodes.map((_, i) => whole(i));
  }
  const names = joints.map(j => nodes[j].name), place = new Map(nodes.map((o, i) => [o.name, i]).reverse()), index = name => place.get(name) ?? -1;
  return {
    clips:Object.keys(clips), names, facts:nodes.find(o => o.extras)?.extras, pose,
    length:clip => Math.max(...clips[clip].map(c => c.time.at(-1))),
    joint:(world, name) => at(world[index(name)], [0, 0, 0]),
    matrix:(world, name) => world[index(name)],
    // The skin in this pose, or only what hangs mostly on the joints that `by` accepts.
    skin(world, by = () => true) {
      const full = joints.map((j, i) => times(world[j], bind[i]));
      const wanted = new Map(names.map(n => [n, by(n)])), out = [];
      for (const {point, use, most} of skins) {
        if (!wanted.get(most)) continue;
        let x = 0, y = 0, z = 0;
        for (const [j, w] of use) {
          const m = full[j], [a, b, c] = point;
          x += (m[0] * a + m[4] * b + m[8] * c + m[12]) * w;
          y += (m[1] * a + m[5] * b + m[9] * c + m[13]) * w;
          z += (m[2] * a + m[6] * b + m[10] * c + m[14]) * w;
        }
        out.push([x, y, z]);
      }
      return out;
    }
  };
}

// What each monster hits with: the joint it starts from, and its far end as a joint with a place on it or the point of the
// skin of some joints that is farthest from the start while the clip stands at `t` seconds. A list has one for each of its arms.
const claws = ['R','L'].map(side => ({from:'hand'+side,skin:new RegExp(`^(hand|finger)${side}$`),clip:'pinch',t:.8}));
const weapons = {
  crab:claws,
  frostcrab:claws,
  wolf:{from:'head',skin:/^(head|jaw)$/,clip:'bite',t:.667},
  slime:null,
  goblin:{from:'handR',to:'weapon',on:[.5,-.15,.17]},
  guard:{from:'pistonA',skin:/^hammer$/,clip:'punch',t:1.15},
  // Of a leaping fish the whole length, from the tail on.
  perch:{from:'spine6',skin:/^(head|jaw)$/,clip:'leap',t:.8},
  heron:{from:'head',skin:/^head$/,clip:'dive',t:1.3},
  // `middle`: the farthest point lies to one side, but the shell is as wide on the other.
  snail:{from:'body',skin:/^(body|shell)$/,clip:'ram',t:1.33,middle:true},
  moth:null,
  goldperch:{from:'tail',skin:/^(head|jaw)$/,clip:'leap',t:1.4}
};
const others = {'guard slam':{from:'shield',skin:/^shield$/,clip:'slam',t:1.1},'goldperch bite':{from:'body',skin:/^(head|jaw)$/,clip:'leap',t:1.4}};
const read = {};
// The weapon of an attack in every step from the one before it can hit, as [x, y, z] of both ends. The way the whole
// creature goes is left out, because the rules move it.
export function weaponPath(kind, file, attack) {
  const weapon = others[kind+' '+attack.id] ?? weapons[kind];
  if (!weapon || !attack.strike) return null;
  const ways = [weapon].flat().map(one => onePath(one, file, attack));
  return ways[0].map((_, n) => ways.flatMap(rows => rows[n]));
}
function onePath(weapon, file, attack) {
  const foe = read[file] ??= readClips(file), span = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  let nth = -1;
  if (weapon.skin) {
    const world = foe.pose(weapon.clip, weapon.t), start = foe.joint(world, weapon.from), all = foe.skin(world, n => weapon.skin.test(n));
    nth = all.reduce((best, p, i) => span(p, start) > span(all[best], start) ? i : best, 0);
  }
  const rows = [];
  for (let step = attack.strike[0] - 1; step <= attack.strike[1]; step++) {
    const [begun, clip] = attack.clips.findLast(([at]) => at <= step), world = foe.pose(clip, (step - begun) / 60);
    const [x, , z] = foe.joint(world, 'root'), end = nth < 0 ? at(foe.matrix(world, weapon.to), weapon.on) : foe.skin(world, n => weapon.skin.test(n))[nth];
    if (weapon.middle) end[0] = x;
    rows.push([foe.joint(world, weapon.from), end].flatMap(p => [p[0] - x, p[1], p[2] - z]).map(v => Number(v.toFixed(2)) + 0));
  }
  return rows;
}

export async function weaponFile() {
  const {foes} = await import('../docs/demos/floor-024/foe-data.js');
  const made = new Map(), same = [];
  const kinds = Object.entries(foes).map(([kind, spec]) => {
    const ways = spec.attacks.map(attack => [attack.id, weaponPath(kind, spec.file, attack)]).filter(way => way[1]), text = JSON.stringify(ways);
    if (ways.length && made.has(text)) { same.push(`// The same body, so the same ways.\nweapons.${kind} = weapons.${made.get(text)};\n`); return ''; }
    made.set(text, kind);
    return ways.length ? `  ${kind}:{\n${ways.map(([id, rows]) => `    ${id}:[\n${rows.map(r => '      ' + r.join(',')).join(',\n')}\n    ]`).join(',\n')}\n  }` : '';
  }).filter(Boolean);
  return `// Made by scripts/floor_024_foe_clips.mjs from the clips. One row a step, from the step before the weapon can hit: its near end
// and its far end as x, y, z from the spot the monster stands on. With two arms those of the second follow in the same row.
export const weapons = {\n${kinds.join(',\n')}\n};\n${same.join('')}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [file, clip, ...joints] = process.argv.slice(2), foe = file && readClips(file);
  if (!file) process.stdout.write(await weaponFile());
  else if (!clip) console.log(foe.clips.join(' '), '\n' + foe.names.join(' '), JSON.stringify(foe.facts));
  else for (let f = 0; f <= Math.round(foe.length(clip) * 30); f++) {
    const world = foe.pose(clip, f / 30);
    console.log((f / 30).toFixed(3), ...(joints.length ? joints : ['root']).map(j => j + ' ' + foe.joint(world, j).map(v => v.toFixed(2)).join(',')).flat());
  }
}
