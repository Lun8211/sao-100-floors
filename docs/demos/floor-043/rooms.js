// 房間裡面的樣子。形狀照 rooms-plan.js，第一次推門才搭。燈光自己算，不改動整座城的光。
import { T, Batch, ball, box, canvas, cone, group, metal, post, ring, round, surface, leaf } from './kit.js';
import { LOFT } from './rooms-plan.js';
import { setPorch } from './porch.js';

const { sin, cos, max, PI } = Math;
const MAX = 6;
const glow = {
  lampAt: { value: Array.from({ length: MAX }, () => new T.Vector4(0, -99, 0, 1)) },
  lampHue: { value: Array.from({ length: MAX }, () => new T.Color(0)) },
  airUp: { value: new T.Color() },
  airDown: { value: new T.Color() },
  paneAt: { value: Array.from({ length: 4 }, () => new T.Vector4(0, -99, 0, 0)) },
  paneHue: { value: new T.Color() },
  // 這一間的地板有多高。
  roomFloor: { value: LOFT },
};
// 燈和窗的光。只看距離和朝向，不算遮擋，另外在牆腳壓暗一些。
function candle(m, gain = 1) {
  const old = m.onBeforeCompile,
    key = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = (s, r) => {
    old?.call(m, s, r);
    Object.assign(s.uniforms, glow, { lampGain: { value: gain } });
    s.vertexShader = 'varying vec3 roomAt,roomFace;\n' + s.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      vec4 rw=vec4(transformed,1.);vec3 rn=objectNormal;
      #ifdef USE_INSTANCING
        rw=instanceMatrix*rw;rn=mat3(instanceMatrix)*(rn/vec3(dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz),dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz)));
      #endif
      roomAt=(modelMatrix*rw).xyz;roomFace=normalize(mat3(modelMatrix)*rn);`);
    s.fragmentShader = `varying vec3 roomAt,roomFace;uniform float lampGain;uniform vec4 lampAt[${MAX}];uniform vec3 lampHue[${MAX}];uniform vec4 paneAt[4];uniform vec3 paneHue,airUp,airDown;uniform float roomFloor;
      vec3 roomLight(){vec3 n=normalize(roomFace)*(gl_FrontFacing?1.:-1.);vec3 sum=mix(airDown,airUp,.5+.5*n.y);
      for(int i=0;i<${MAX};i++){vec3 d=lampAt[i].xyz-roomAt;float l=length(d),k=clamp(1.-l/lampAt[i].w,0.,1.);sum+=lampHue[i]*k*k*(.35+.65*max(0.,dot(n,d/max(l,.01))))/(.6+.16*l*l);}
      for(int i=0;i<4;i++){vec3 d=paneAt[i].xyz-roomAt;float l=length(d);sum+=paneHue*paneAt[i].w*(.3+.7*max(0.,dot(n,d/max(l,.01))))/(1.+.32*l*l);}
      return sum*(.72+.28*smoothstep(0.,.5,roomAt.y-roomFloor));}
    ` + s.fragmentShader.replace('vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;', 'vec3 outgoingLight=diffuseColor.rgb*roomLight()*lampGain+totalSpecular*.12+totalEmissiveRadiance;');
  };
  m.customProgramCacheKey = () => (key?.() ?? '') + 'room';
  return m;
}
let kit = null;
// 紋理只在第一次進屋時畫。
function materials() {
  if (kit) return kit;
  const plain = (o = {}) => candle(new T.MeshStandardMaterial({ roughness: 0.85, ...o }));
  return (kit = {
    wood: candle(surface('wood', 3.2)),
    stone: candle(surface('stone', 5.4, 0.02, 0.9)),
    brick: candle(surface('street', 2.4, 0.02, 0.9)),
    matte: plain(),
    cloth: plain({ side: T.DoubleSide, roughness: 0.95 }),
    metal: candle(new T.MeshStandardMaterial({ metalness: 0.55, roughness: 0.4 }), 1.25),
    flame: new T.MeshBasicMaterial({ toneMapped: false }),
  });
}
const OAK = 0x96683c, DARK = 0x5d3d24, PALE = 0xc8a271, IRON = 0x4a4243, BRASS = 0xd9a457, WARM = 0xffc27a;
const spines = [0x8a3b30, 0x2f5a63, 0x9a7a3a, 0x4a5a38, 0x5c3f5c];
// 每樣傢俱自己的局部座標：正面朝 +z。b 是批次，q 是材質。
const makers = {
  table(b, q) {
    b.b(q.wood, OAK, 0, 0.76, 0, 1.8, 0.08, 1);
    for (const x of [-0.78, 0.78]) for (const z of [-0.38, 0.38]) b.b(q.wood, DARK, x, 0.36, z, 0.1, 0.72, 0.1);
    b.b(q.wood, DARK, 0, 0.2, 0, 1.5, 0.07, 0.07);
  },
  long(b, q) {
    b.b(q.wood, OAK, 0, 0.77, 0, 3.8, 0.09, 1.1);
    for (const x of [-1.6, 1.6]) (b.b(q.wood, DARK, x, 0.37, 0, 0.14, 0.72, 0.8), b.b(q.wood, DARK, x, 0.05, 0, 0.2, 0.1, 1));
    b.b(q.wood, DARK, 0, 0.34, 0, 3.2, 0.1, 0.12);
    for (const x of [-1.2, -0.3, 0.7, 1.4]) (b.add(round, q.matte, 0xe8dcc4, x, 0.83, 0.22 * (x > 0 ? 1 : -1), 0.13, 0.025, 0.13), b.add(round, q.metal, 0x9b7c55, x + 0.24, 0.89, 0.1, 0.05, 0.13, 0.05));
  },
  round(b, q) {
    b.add(round, q.wood, OAK, 0, 0.73, 0, 0.55, 0.06, 0.55);
    b.add(post, q.wood, DARK, 0, 0.36, 0, 0.07, 0.7, 0.07);
    b.add(round, q.wood, DARK, 0, 0.04, 0, 0.3, 0.06, 0.3);
    b.add(round, q.matte, 0x5f86a0, 0.1, 0.84, 0, 0.07, 0.16, 0.07);
    for (let k = 0; k < 5; k++) b.add(leaf, q.matte, [0xc7a2dc, 0xf0c4d0, 0xf5efe0][k % 3], 0.1 + 0.07 * sin(k * 2.4), 1 + 0.05 * (k % 2), 0.07 * cos(k * 2.4), 0.05, 0.05, 0.05);
  },
  bench(b, q) {
    b.b(q.wood, OAK, 0, 0.45, 0, 1.8, 0.06, 0.38);
    for (const x of [-0.7, 0.7]) b.b(q.wood, DARK, x, 0.21, 0, 0.08, 0.42, 0.32);
  },
  chair(b, q) {
    b.b(q.wood, OAK, 0, 0.45, 0, 0.46, 0.05, 0.46);
    for (const x of [-0.19, 0.19]) (b.b(q.wood, DARK, x, 0.22, 0.19, 0.05, 0.44, 0.05), b.b(q.wood, DARK, x, 0.47, -0.2, 0.05, 0.94, 0.05));
    for (const y of [0.66, 0.84]) b.b(q.wood, OAK, 0, y, -0.2, 0.4, 0.08, 0.03);
  },
  shelf(b, q) {
    for (const x of [-0.88, 0.88]) b.b(q.wood, DARK, x, 1.15, 0, 0.06, 2.3, 0.46);
    b.b(q.wood, 0x6d4a2c, 0, 1.15, -0.21, 1.76, 2.3, 0.03);
    for (let r = 0; r < 5; r++) {
      const y = 0.06 + r * 0.55;
      b.b(q.wood, OAK, 0, y, 0, 1.74, 0.05, 0.46);
      if (r > 3) continue;
      for (let k = 0; k < 9; k++) {
        const x = -0.74 + k * 0.185;
        if ((k * 7 + r * 5) % 4 === 0) (b.add(round, q.matte, [0xb8c7c2, 0xd4a964, 0x8f5a44][(k + r) % 3], x, y + 0.14, 0, 0.065, 0.22, 0.065), b.add(round, q.wood, DARK, x, y + 0.26, 0, 0.045, 0.04, 0.045));
        else b.b(q.matte, spines[(k * 3 + r) % 5], x, y + 0.17 + 0.02 * (k % 3), -0.02, 0.1 + 0.03 * (k % 2), 0.28 + 0.04 * (k % 3), 0.28);
      }
    }
  },
  bed(b, q) {
    b.b(q.wood, DARK, 0, 0.24, 0, 1.24, 0.2, 2.1);
    for (const x of [-0.58, 0.58]) for (const z of [-1.02, 1.02]) b.b(q.wood, DARK, x, z < 0 ? 0.55 : 0.36, z, 0.1, z < 0 ? 1.1 : 0.72, 0.1);
    b.b(q.wood, OAK, 0, 0.8, -1.02, 1.1, 0.42, 0.05);
    b.b(q.matte, 0xefe6d6, 0, 0.42, 0, 1.12, 0.18, 2);
    b.b(q.matte, 0x4a6b86, 0, 0.47, 0.32, 1.18, 0.16, 1.34);
    b.b(q.matte, 0xd8c08a, 0, 0.56, -0.32, 1.18, 0.02, 0.16);
    b.add(ball, q.matte, 0xfaf5ea, 0, 0.58, -0.72, 0.4, 0.1, 0.2);
  },
  chest(b, q) {
    b.b(q.wood, 0x7a5232, 0, 0.27, 0, 1.06, 0.46, 0.68);
    b.b(q.wood, 0x8d6239, 0, 0.56, 0, 1.1, 0.16, 0.72);
    for (const x of [-0.42, 0, 0.42]) (b.b(q.metal, IRON, x, 0.35, 0, 0.06, 0.62, 0.74), b.b(q.metal, IRON, x, 0.65, 0, 0.06, 0.03, 0.74));
    b.b(q.metal, BRASS, 0, 0.45, 0.37, 0.14, 0.17, 0.04);
  },
  counter(b, q) {
    b.b(q.wood, 0x7a5232, 0, 0.48, 0, 3.3, 0.96, 0.72);
    b.b(q.wood, PALE, 0, 1.01, 0, 3.5, 0.08, 0.86);
    for (let k = 0; k < 5; k++) b.b(q.wood, 0x9d7244, -1.3 + k * 0.65, 0.5, 0.37, 0.52, 0.66, 0.03);
    b.b(q.matte, 0xe9dfc6, 0.2, 1.08, 0.08, 0.56, 0.05, 0.4);
    b.b(q.matte, 0x7a2f28, 0.2, 1.055, 0.08, 0.6, 0.02, 0.44);
    b.add(round, q.metal, BRASS, -0.9, 1.1, 0.12, 0.08, 0.09, 0.08);
    b.add(round, q.matte, 0x2f4a58, 1.2, 1.17, 0, 0.09, 0.24, 0.09);
  },
  stove(b, q) {
    b.b(q.brick, 0xa85c40, 0, 0.6, -0.05, 1.5, 1.2, 0.8);
    b.b(q.brick, 0x8f4c36, 0, 2.7, -0.15, 0.8, 3.2, 0.5);
    b.b(q.wood, DARK, 0, 1.25, 0, 1.7, 0.1, 0.95);
    b.b(q.matte, 0x17100d, 0, 0.42, 0.34, 0.86, 0.62, 0.06);
    b.flame(0, 0.34, 0.4, 0.24);
    for (const x of [-0.22, 0.2]) b.add(post, q.wood, 0x3b2416, x, 0.17, 0.42, 0.06, 0.6, 0.06, 0, PI / 2, 0.9);
    for (const x of [-0.5, 0.5]) b.add(round, q.metal, BRASS, x, 1.4, 0, 0.09, 0.2, 0.09);
  },
  anvil(b, q) {
    b.add(round, q.wood, DARK, 0, 0.27, 0, 0.32, 0.54, 0.32);
    b.b(q.metal, IRON, 0, 0.6, 0, 0.4, 0.12, 0.28);
    b.b(q.metal, IRON, 0, 0.7, 0, 0.2, 0.14, 0.18);
    b.b(q.metal, 0x6c6667, 0, 0.83, 0, 0.7, 0.14, 0.3);
    b.add(cone, q.metal, 0x6c6667, 0.5, 0.83, 0, 0.09, 0.36, 0.09, 0, 0, -PI / 2);
    b.b(q.wood, OAK, -0.05, 0.94, 0.04, 0.5, 0.035, 0.035, 0.4);
    b.b(q.metal, IRON, -0.27, 0.95, 0.14, 0.12, 0.1, 0.2, 0.4);
  },
  furnace(b, q) {
    b.b(q.brick, 0x9c4f36, 0, 1, 0, 3, 2, 2.2);
    b.b(q.stone, 0x8a7a68, 0, 2.05, 0, 3.2, 0.16, 2.4);
    b.b(q.brick, 0x84422e, 0, 3.6, -0.3, 1.5, 3, 1.4);
    b.b(q.matte, 0x140d0a, 0, 1.05, 1.08, 1.4, 1, 0.1);
    b.add(round, q.matte, 0x140d0a, 0, 1.55, 1.08, 0.7, 0.1, 0.7, 0, PI / 2);
    for (let k = 0; k < 9; k++) b.b(q.stone, 0xb59a7c, 0.86 * sin((k - 4) * 0.36), 1.5 + 0.86 * cos((k - 4) * 0.36), 1.14, 0.28, 0.24, 0.14, 0, 0, -(k - 4) * 0.36);
    b.flame(-0.32, 0.78, 1.18, 0.42);
    b.flame(0.32, 0.74, 1.18, 0.36);
    for (const x of [-1.9, -1.55]) b.add(round, q.metal, 0x9b6b3c, x, 0.8, 0.8, 0.09, 1.6, 0.09);
    b.add(ring, q.metal, BRASS, 1.15, 1.45, 1.13, 0.2, 0.2, 0.6);
    b.b(q.metal, 0xe8dcc4, 1.15, 1.45, 1.13, 0.3, 0.3, 0.03);
  },
  trough(b, q) {
    b.b(q.stone, 0x9b8f80, 0, 0.32, 0, 1.8, 0.64, 0.8);
    b.b(q.matte, 0x23404a, 0, 0.65, 0, 1.56, 0.02, 0.56);
  },
  grinder(b, q) {
    b.add(round, q.stone, 0xa9a196, 0, 0.72, 0, 0.42, 0.13, 0.42, 0, 0, PI / 2);
    for (const x of [-0.2, 0.2]) b.b(q.wood, DARK, x, 0.38, 0, 0.08, 0.76, 0.5);
    b.beam(q.metal, IRON, [0.2, 0.72, 0], [0.48, 0.72, 0], 0.04);
    b.beam(q.metal, IRON, [0.48, 0.72, 0], [0.48, 0.5, 0.1], 0.04);
  },
  crates(b, q) {
    const one = (x, y, z, s, a) => {
      b.b(q.wood, 0xa8794a, x, y + s / 2, z, s, s, s * 0.92, a);
      for (const dy of [0.12, 0.88]) b.b(q.wood, 0x7a5232, x, y + s * dy, z, s * 1.04, s * 0.12, s * 0.97, a);
    };
    one(-0.35, 0, 0, 0.72, 0.06);
    one(0.38, 0, 0.06, 0.64, -0.12);
    one(-0.1, 0.72, 0, 0.56, 0.3);
  },
  barrel(b, q) {
    b.add(round, q.wood, 0x8a5c36, 0, 0.45, 0, 0.32, 0.9, 0.32);
    b.add(round, q.wood, 0x7a4f2d, 0, 0.45, 0, 0.35, 0.5, 0.35);
    for (const y of [0.14, 0.32, 0.58, 0.78]) b.add(round, q.metal, IRON, 0, y, 0, y > 0.2 && y < 0.7 ? 0.36 : 0.335, 0.04, y > 0.2 && y < 0.7 ? 0.36 : 0.335);
  },
  // 五境的縮尺模型：中間是城，五個方向各一塊地，塔在湖中央。
  sand(b, q) {
    b.b(q.wood, DARK, 0, 0.42, 0, 4, 0.84, 2.8);
    b.b(q.wood, OAK, 0, 0.88, 0, 4.2, 0.12, 3);
    b.b(q.matte, 0xb99b6b, 0, 0.95, 0, 3.9, 0.05, 2.7);
    b.add(round, q.stone, 0xd8c8ac, 0, 0.99, 0, 0.42, 0.05, 0.42);
    for (let k = 0; k < 14; k++) b.b(q.matte, [0xa5533a, 0xc77d4a, 0x7e8b8f][k % 3], 0.3 * sin(k * 1.9) * (0.4 + (k % 3) * 0.3), 1.05, 0.3 * cos(k * 1.9) * (0.4 + (k % 3) * 0.3), 0.07, 0.08 + 0.03 * (k % 3), 0.07, k);
    const hue = [0xc9a24a, 0x4d8aa8, 0x5f8a4c, 0xb4553a, 0xb58a5a];
    for (let i = 0; i < 5; i++) {
      const a = i * PI * 0.4,
        x = 1.45 * sin(a),
        z = -0.98 * cos(a);
      b.add(round, q.matte, hue[i], x, 0.985, z, 0.42, 0.05, 0.34);
      if (i === 1) (b.add(round, q.stone, 0xe5dac3, x, 1.32, z, 0.07, 0.66, 0.07), b.add(cone, q.metal, BRASS, x, 1.72, z, 0.09, 0.18, 0.09));
      else for (let k = 0; k < 5; k++) b.add(i === 2 ? leaf : cone, q.matte, hue[i], x + 0.24 * sin(k * 2.5), 1.06, z + 0.2 * cos(k * 2.5), 0.09, 0.13 + 0.05 * (k % 3), 0.09);
      b.beam(q.metal, BRASS, [0.42 * sin(a), 0.985, -0.42 * cos(a)], [x * 0.72, 0.985, z * 0.72], 0.02);
      b.star(i, x * 1.08, 1.02, z * 1.2);
    }
  },
  board(b, q) {
    b.b(q.wood, DARK, 0, 1.55, 0, 3.2, 1.7, 0.08);
    b.b(q.matte, 0xd9c59a, 0, 1.55, 0.045, 3, 1.5, 0.02);
    for (let k = 0; k < 8; k++) {
      const x = -1.1 + (k % 4) * 0.74,
        y = k < 4 ? 1.93 : 1.2;
      b.b(q.matte, 0xf3ead2, x, y, 0.062, 0.58, 0.6, 0.012, 0, 0, 0.03 * ((k % 3) - 1));
      b.b(q.matte, [0x5b4a3a, 0x7a3b30, 0x3b5a63, 0x6a5a34][k % 4], x, y + 0.08, 0.07, 0.36, 0.3, 0.01);
      for (const dy of [-0.13, -0.19, -0.24]) b.b(q.matte, 0x5b4a3a, x, y + dy, 0.07, 0.4, 0.018, 0.01);
      b.add(ball, q.metal, 0xb03a2e, x, y + 0.26, 0.08, 0.025, 0.025, 0.02);
    }
  },
  rack(b, q) {
    b.b(q.wood, DARK, 0, 1.4, -0.12, 4.8, 2, 0.08);
    for (const y of [0.75, 1.95]) b.b(q.wood, OAK, 0, y, 0, 4.7, 0.09, 0.16);
    for (let k = 0; k < 4; k++) (b.b(q.metal, BRASS, -1.8 + k * 1.2, 2.2, 0, 0.5, 0.14, 0.03), b.b(q.matte, 0x3a2719, -1.8 + k * 1.2, 1.35, -0.07, 1, 1.5, 0.02));
  },
  altar(b, q) {
    b.b(q.stone, 0xc9bda8, 0, 0.42, 0, 3.2, 0.84, 0.76);
    b.b(q.stone, 0xe0d6c3, 0, 0.92, 0, 3.5, 0.14, 0.94);
    b.b(q.matte, 0xf0ead9, 0, 0.995, 0, 1, 0.012, 0.98);
    for (let k = 0; k < 11; k++) b.add(leaf, q.matte, [0xcfb3e3, 0xf4efe2, 0xf2c6cf][k % 3], -0.45 + 0.09 * k, 1.05 + 0.03 * (k % 2), 0.3 + 0.05 * sin(k * 3), 0.06, 0.05, 0.06);
  },
  pew(b, q) {
    b.b(q.wood, OAK, 0, 0.45, 0.04, 3, 0.06, 0.42);
    b.b(q.wood, OAK, 0, 0.78, -0.2, 3, 0.4, 0.05, 0, -0.1);
    for (const x of [-1.44, 0, 1.44]) b.b(q.wood, DARK, x, 0.4, -0.02, 0.07, 0.8, 0.5);
  },
  stele(b, q) {
    b.b(q.stone, 0x8f8a86, 0, 1.5, 0, 1.8, 2.8, 0.3);
    b.add(round, q.stone, 0x8f8a86, 0, 2.9, 0, 0.9, 0.3, 0.9, 0, PI / 2);
    b.b(q.stone, 0xb9b0a2, 0, 0.12, 0.05, 2.2, 0.24, 0.6);
  },
  still(b, q) {
    makers.table(b, q);
    b.add(ball, q.metal, 0xc77d45, -0.4, 1.02, 0, 0.24, 0.24, 0.24);
    b.add(cone, q.metal, 0xc77d45, -0.4, 1.34, 0, 0.12, 0.26, 0.12);
    b.beam(q.metal, 0xc77d45, [-0.4, 1.46, 0], [0.18, 1.3, 0], 0.045);
    b.beam(q.metal, 0xc77d45, [0.18, 1.3, 0], [0.3, 0.98, 0], 0.04);
    b.add(round, q.matte, 0x9ac4c2, 0.32, 0.9, 0, 0.09, 0.2, 0.09);
    for (const [x, c] of [[0.55, 0x8a5fb0], [0.68, 0xd0803c], [0.8, 0x5a9a6a]]) b.add(round, q.matte, c, x, 0.89, 0.2, 0.045, 0.17, 0.045);
  },
  mirror(b, q) {
    b.b(q.metal, BRASS, 0, 1.05, 0, 0.8, 1.6, 0.06);
    b.b(q.metal, 0xb9ccd3, 0, 1.05, 0.035, 0.68, 1.48, 0.01);
    for (const x of [-0.34, 0.34]) b.b(q.wood, DARK, x, 0.14, 0, 0.06, 0.28, 0.4);
  },
  cook(b, q) {
    b.b(q.brick, 0xa85c40, 0, 0.44, 0, 1.7, 0.88, 0.8);
    b.b(q.stone, 0xb9aa94, 0, 0.92, 0, 1.76, 0.08, 0.84);
    b.b(q.matte, 0x17100d, -0.35, 0.4, 0.39, 0.6, 0.42, 0.05);
    b.flame(-0.35, 0.34, 0.42, 0.15);
    b.add(round, q.metal, IRON, -0.35, 0.99, 0, 0.24, 0.05, 0.24);
    b.beam(q.metal, IRON, [-0.35, 1, 0.2], [-0.35, 1.02, 0.52], 0.035);
    b.add(round, q.metal, 0xb87945, 0.45, 1.06, -0.05, 0.19, 0.22, 0.19);
  },
  tea(b, q) {
    b.b(q.wood, OAK, 0, 0.42, 0, 1, 0.06, 0.8);
    for (const x of [-0.42, 0.42]) for (const z of [-0.32, 0.32]) b.b(q.wood, DARK, x, 0.2, z, 0.07, 0.4, 0.07);
    b.add(ball, q.matte, 0x7f9a86, 0, 0.55, 0, 0.12, 0.1, 0.12);
    for (const x of [-0.28, 0.28]) b.add(round, q.matte, 0xe9e2d0, x, 0.48, 0.1, 0.05, 0.06, 0.05);
  },
  trophies(b, q) {
    b.b(q.wood, DARK, 0, 0.42, 0, 3.3, 0.84, 0.4);
    b.b(q.wood, PALE, 0, 0.88, 0, 3.4, 0.07, 0.48);
    for (let k = 0; k < 5; k++) b.b(q.metal, BRASS, -1.32 + k * 0.66, 0.7, 0.21, 0.34, 0.1, 0.02);
  },
  nest(b, q) {
    b.add(ring, q.wood, 0xa8794a, 0, 0.12, 0, 0.32, 0.32, 1.6, 0, PI / 2);
    b.add(round, q.matte, 0xd9b8a0, 0, 0.09, 0, 0.29, 0.1, 0.29);
  },
  candles(b, q) {
    b.add(post, q.metal, IRON, 0, 0.62, 0, 0.03, 1.24, 0.03);
    b.add(round, q.metal, IRON, 0, 0.03, 0, 0.2, 0.05, 0.2);
    for (const x of [-0.17, 0, 0.17]) (b.add(round, q.matte, 0xf4ecd8, x, 1.36, 0, 0.03, 0.18, 0.03), b.flame(x, 1.5, 0, 0.035));
    b.b(q.metal, IRON, 0, 1.25, 0, 0.42, 0.03, 0.05);
  },
  stair(b, q) {
    for (let k = 0; k < 12; k++) b.b(q.wood, k % 2 ? OAK : 0x8a5f37, 0, 0.1 + k * 0.2, 1.7 - k * 0.3, 1.4, 0.2 + k * 0.02, 0.34);
    b.beam(q.wood, DARK, [-0.72, 1, 1.8], [-0.72, 3.3, -1.7], 0.08);
    for (let k = 0; k < 6; k++) b.beam(q.wood, DARK, [-0.72, 0.2 + k * 0.4, 1.6 - k * 0.6], [-0.72, 1.12 + k * 0.4, 1.6 - k * 0.6], 0.045);
  },
  rug(b, q, [w, d]) {
    b.b(q.cloth, 0x7a2f33, 0, 0.012, 0, 2 * w, 0.02, 2 * d);
    b.b(q.cloth, 0xcfa863, 0, 0.018, 0, 2 * w - 0.3, 0.02, 2 * d - 0.3);
    b.b(q.cloth, 0x32506a, 0, 0.024, 0, 2 * w - 0.46, 0.02, 2 * d - 0.46);
    for (let k = -2; k <= 2; k++) b.b(q.cloth, 0xcfa863, (k * w) / 3, 0.03, 0, 0.26, 0.02, 0.26, PI / 4);
  },
  line(b, q, [w]) {
    for (const x of [-w / 2 - 0.2, w / 2 + 0.2]) b.b(q.wood, DARK, x, 1.05, 0, 0.07, 2.1, 0.07);
    b.beam(q.matte, 0xb79a6a, [-w / 2 - 0.2, 2, 0], [w / 2 + 0.2, 2, 0], 0.018);
    for (let k = 0; k < 6; k++) {
      const x = -w / 2 + 0.3 + (k * (w - 0.6)) / 5;
      b.b(q.cloth, [0xe9dcb8, 0xdccb9f][k % 2], x, 1.68, 0.02, 0.44, 0.6, 0.008, 0.06 * (k % 3), 0.05);
      for (let j = 0; j < 5; j++) b.b(q.matte, 0x3d3a44, x - 0.02 * (j % 2), 1.85 - j * 0.09, 0.03, 0.32, 0.016, 0.006, 0.06 * (k % 3), 0.05);
      b.b(q.wood, OAK, x, 2, 0.02, 0.03, 0.08, 0.03);
    }
  },
  keys(b, q) {
    b.b(q.wood, DARK, 0, 1.75, 0.03, 2, 0.9, 0.06);
    for (let k = 0; k < 12; k++) {
      const x = -0.8 + (k % 6) * 0.32,
        y = k < 6 ? 2 : 1.6;
      b.b(q.metal, IRON, x, y + 0.08, 0.08, 0.03, 0.03, 0.06);
      if (k !== 4 && k !== 9) (b.add(ring, q.metal, BRASS, x, y, 0.09, 0.05, 0.05, 0.6), b.b(q.metal, BRASS, x, y - 0.12, 0.09, 0.02, 0.15, 0.02));
    }
  },
  herbs(b, q, [w]) {
    b.beam(q.wood, DARK, [-w, 3.3, 0], [w, 3.3, 0], 0.07);
    for (let k = 0; k < 16; k++) {
      const x = -w + 0.25 + (k * (2 * w - 0.5)) / 15;
      b.add(cone, q.matte, 0x7a8a52, x, 3.1, 0, 0.05, 0.3, 0.05);
      b.add(leaf, q.matte, [0xb48ad0, 0xf0e8d2, 0xe59a62, 0xe8a7b8, 0x8fb4dc][k % 5], x, 2.88, 0, 0.12, 0.15, 0.12, k);
    }
  },
  clock(b, q) {
    b.b(q.wood, DARK, 0, 1.75, 0.06, 0.42, 0.8, 0.14);
    b.add(round, q.matte, 0xf3ead2, 0, 1.95, 0.14, 0.15, 0.02, 0.15, 0, PI / 2);
    b.add(ring, q.metal, BRASS, 0, 1.95, 0.14, 0.16, 0.16, 0.5);
    b.b(q.metal, IRON, 0.03, 1.98, 0.16, 0.012, 0.1, 0.01, 0, 0, -0.7);
    b.b(q.metal, BRASS, 0, 1.55, 0.13, 0.02, 0.3, 0.02);
    b.add(round, q.metal, BRASS, 0, 1.42, 0.13, 0.05, 0.02, 0.05, 0, PI / 2);
  },
  photos(b, q) {
    b.b(q.wood, OAK, 0, 1.75, 0.03, 1.5, 0.9, 0.05);
    b.b(q.matte, 0xb98f5e, 0, 1.75, 0.06, 1.4, 0.8, 0.02);
  },
  sill(b, q) {
    b.b(q.wood, PALE, 0, 0.82, 0.1, 3, 0.06, 0.34);
    for (const x of [-1.2, 1.2]) (b.b(q.matte, 0xb5653f, x, 0.93, 0.1, 0.34, 0.16, 0.18), [0, 1, 2].forEach((k) => b.add(leaf, q.matte, [0xe9b2c4, 0x7d9a58, 0xf4ecd8][k], x - 0.1 + k * 0.1, 1.06, 0.1, 0.07, 0.09, 0.07)));
  },
  lamp(b, q) {
    b.b(q.metal, IRON, 0, 1.7, 0.04, 0.06, 0.2, 0.06);
    b.b(q.metal, IRON, 0, 1.78, 0.14, 0.03, 0.03, 0.2);
    b.flame(0, 1.68, 0.24, 0.06);
  },
};
const shells = {
  stone: { wall: ['stone', 0xb9a78e], floor: ['stone', 0x9d9080], beam: 0x6a4a30 },
  plaster: { wall: ['matte', 0xe4d3b0], floor: ['wood', 0x9a6d42], beam: 0x5d3d24 },
  brick: { wall: ['brick', 0xa8674a], floor: ['stone', 0x8b7d6e], beam: 0x4d3424 },
  plank: { wall: ['wood', 0x6d553f], floor: ['wood', 0x5a4633], beam: 0x3d2a1c },
};
// 牆留出窗洞和門，天花板架樑。
function shell(r, b, q) {
  const { wall, floor, beam } = shells[r.style],
    { w, d, h } = r,
    T0 = 0.24,
    paint = q[wall[0]],
    tone = wall[1];
  b.b(q[floor[0]], floor[1], 0, -0.1, 0, w + 0.6, 0.2, d + 0.6);
  b.b(q.wood, 0x7d5a3a, 0, h + 0.1, 0, w + 0.6, 0.2, d + 0.6);
  for (let k = 0, n = Math.round(d / 1.7); k < n; k++) b.b(q.wood, beam, 0, h - 0.11, -d / 2 + ((k + 0.5) * d) / n, w, 0.24, 0.2);
  // side：s 是沿牆，t 是牆的長度，put 把沿牆座標換成房間座標。
  const sides = {
    n: [w, (s, y, l, t, c, m = paint, out = 0) => b.b(m, c, s, y, -d / 2 - T0 / 2 + out, l, t, T0)],
    s: [w, (s, y, l, t, c, m = paint, out = 0) => b.b(m, c, s, y, d / 2 + T0 / 2 - out, l, t, T0)],
    e: [d, (s, y, l, t, c, m = paint, out = 0) => b.b(m, c, w / 2 + T0 / 2 - out, y, s, T0, t, l)],
    w: [d, (s, y, l, t, c, m = paint, out = 0) => b.b(m, c, -w / 2 - T0 / 2 + out, y, s, T0, t, l)],
  };
  if (r.open) delete sides.s;
  for (const [name, [len, put]] of Object.entries(sides)) {
    const holes = r.windows.filter((o) => o.wall === name).sort((m, n) => m.u - n.u);
    let from = -len / 2 - 0.3;
    for (const o of holes) {
      const a = o.u - o.w / 2;
      put((from + a) / 2, h / 2, a - from, h, tone);
      put(o.u, o.y / 2, o.w, o.y, tone);
      put(o.u, (o.y + o.h + h) / 2, o.w, h - o.y - o.h, tone);
      // 窗框和中間的細櫺。
      for (const s of [-1, 1]) put(o.u + (s * o.w) / 2, o.y + o.h / 2, 0.09, o.h + 0.1, beam, q.wood, 0.04);
      for (const y of [o.y, o.y + o.h]) put(o.u, y, o.w + 0.18, 0.09, beam, q.wood, 0.04);
      const n = max(1, Math.round(o.w / 0.9));
      for (let k = 1; k < n; k++) put(o.u - o.w / 2 + (k * o.w) / n, o.y + o.h / 2, 0.045, o.h, beam, q.wood, -0.06);
      from = o.u + o.w / 2;
    }
    put((from + len / 2 + 0.3) / 2, h / 2, len / 2 + 0.3 - from, h, tone);
    // 牆腳和腰線。
    put(0, 0.09, len, 0.18, beam, q.wood, 0.03);
    if (r.style === 'plaster' && !holes.length) put(0, 1, len, 0.07, beam, q.wood, 0.02);
    if (r.style === 'plaster') for (const s of [-1, 1]) put((s * (len - 0.2)) / 2, h / 2, 0.2, h, beam, q.wood, 0.04);
  }
  if (r.open) return;
  const [x] = r.exit;
  b.b(q.wood, 0x7a5232, x, 1.1, d / 2 - 0.02, 1.14, 2.2, 0.08);
  for (const k of [-0.36, 0, 0.36]) b.b(q.wood, 0x8d6239, x + k, 1.1, d / 2 - 0.07, 0.3, 2.1, 0.04);
  for (const s of [-0.64, 0.64]) b.b(q.wood, beam, x + s, 1.15, d / 2 - 0.04, 0.14, 2.3, 0.16);
  b.b(q.wood, beam, x, 2.32, d / 2 - 0.04, 1.42, 0.16, 0.16);
  b.add(ball, q.metal, BRASS, x + 0.4, 1.05, d / 2 - 0.12, 0.05, 0.05, 0.05);
}
const flicker = `varying vec2 at;void main(){at=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
// host：scene、admit(root, appear)、state()。看現在的進度擺出不同的東西。
export function createRooms({ scene, admit, extras = {} }) {
  const built = new Map();
  let shown = null,
    age = 0;
  function build(r) {
    const q = materials(),
      root = group(scene, r.a, r.base.x, r.y, r.base.z),
      b = new Batch(),
      fires = [],
      stars = [],
      lit = new Batch();
    root.name = 'floor43_room_' + r.id;
    root.visible = false;
    shell(r, b, q);
    for (const [kind, u, v, turn, ...more] of r.furniture) {
      const a = (turn * PI) / 2,
        put = (x, z) => [u + x * cos(a) + z * sin(a), v - x * sin(a) + z * cos(a)],
        // 傢俱自己的座標轉成房間的。
        pen = {
          b: (m, c, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) => ((([x, z] = put(x, z))), b.b(m, c, x, y, z, w, h, d, ry + a, rx, rz)),
          add: (g, m, c, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) => ((([x, z] = put(x, z))), b.add(g, m, c, x, y, z, w, h, d, ry + a, rx, rz)),
          beam: (m, c, p, e, w) => b.beam(m, c, [...put(p[0], p[2])].toSpliced(1, 0, p[1]), [...put(e[0], e[2])].toSpliced(1, 0, e[1]), w),
          flame: (x, y, z, s) => fires.push([...put(x, z), y, s]),
          star: (i, x, y, z) => stars.push([i, ...put(x, z), y]),
        };
      makers[kind](pen, q, more);
    }
    // 吊燈：每盞燈一條鏈子和一個銅罩。
    for (const [u, y, v] of r.lamps) {
      if (y < 2) continue;
      b.b(q.metal, IRON, u, (y + r.h) / 2 + 0.1, v, 0.02, r.h - y - 0.1, 0.02);
      b.add(cone, q.metal, BRASS, u, y + 0.17, v, 0.2, 0.16, 0.2);
      lit.add(ball, q.flame, WARM, u, y + 0.02, v, 0.085, 0.11, 0.085);
    }
    b.finish(root, true);
    lit.finish(root, false);
    // 火苗：兩片交叉的面，著色器裡搖。
    const film = new T.ShaderMaterial({
      uniforms: { now: { value: 0 } },
      vertexShader: flicker,
      fragmentShader: `varying vec2 at;uniform float now;void main(){float x=(at.x-.5)*2.,y=at.y;x+=.22*y*sin(now*7.+y*5.)+.1*y*sin(now*17.);float w=.8*sqrt(y+.06)*(1.-y)*1.7;float f=smoothstep(w,w*.35,abs(x));vec3 c=mix(vec3(2.4,1.5,.45),vec3(1.8,.42,.06),smoothstep(.2,.8,y+.3*abs(x)));gl_FragColor=vec4(c*f,f);}`,
      transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, toneMapped: false,
    });
    for (const [x, z, y, s] of fires)
      for (const t of [0, PI / 2]) {
        const m = new T.Mesh(new T.PlaneGeometry(s * 1.5, s * 2.2), film);
        m.position.set(x, y + s * 0.8, z);
        m.rotation.y = t;
        root.add(m);
      }
    const o = { r, root, film, stars, extra: group(root), key: null, ready: false };
    built.set(r.id, o);
    return o;
  }
  // 照進度換的東西另外一批，只有進度變了才重做。
  function dress(o, state) {
    const make = extras[o.r.id];
    const key = make ? JSON.stringify(make.key(state)) : '';
    if (key === o.key) return false;
    o.key = key;
    for (const m of [...o.extra.children]) (m.removeFromParent(), m.isInstancedMesh && m.dispose(), m.userData.dispose?.());
    if (make) {
      const b = new Batch();
      make.build({ b, q: materials(), root: o.extra, r: o.r, stars: o.stars, state, tools: { T, ball, box, round, ring, cone, leaf, post, canvas } });
      b.finish(o.extra, false);
    }
    return true;
  }
  function lamps(r, hour) {
    glow.roomFloor.value = r.y;
    for (let i = 0; i < MAX; i++) {
      const l = r.lamps[i];
      if (!l) glow.lampAt.value[i].set(0, -99, 0, 1);
      else {
        const { x, z } = r.at(l[0], l[2]);
        glow.lampAt.value[i].set(x, r.y + l[1], z, l[3]);
      }
    }
    for (let i = 0; i < 4; i++) {
      const o = r.windows[i];
      if (!o) glow.paneAt.value[i].set(0, -99, 0, 0);
      else {
        const s = { n: [o.u, -r.d / 2], e: [r.w / 2, o.u], w: [-r.w / 2, o.u], s: [o.u, r.d / 2] }[o.wall],
          { x, z } = r.at(...s);
        glow.paneAt.value[i].set(x, r.y + o.y + o.h / 2, z, o.w * o.h);
      }
    }
    glow.airUp.value.setHex([0x8a8478, 0x6a5545, 0x35333f][hour]);
    glow.airDown.value.setHex([0x6b5c4c, 0x55402f, 0x2a2430][hour]);
    glow.paneHue.value.setRGB(...[[0.62, 0.66, 0.68], [0.75, 0.42, 0.2], [0.09, 0.12, 0.2]][hour]);
  }
  const film = new T.Color(WARM);
  return {
    // 準備好著色器才算完成。
    prepare(r, state) {
      const o = built.get(r.id) ?? build(r);
      o.root.position.set(r.base.x, r.y, r.base.z);
      o.root.rotation.y = r.a;
      dress(o, state);
      o.root.updateMatrixWorld(true);
      if (o.ready) return Promise.resolve();
      return (o.wait ??= new Promise((next) => admit(o.root, () => ((o.ready = true), (o.root.visible = shown === o), next()))));
    },
    // 敞開的店開或關時，門面要一起換。
    show(r) {
      if (shown?.r === r) return;
      if (shown?.r.open) setPorch(shown.r.id, false);
      if (r?.open) setPorch(r.id, true);
      if (shown) shown.root.visible = false;
      shown = r ? built.get(r.id) : null;
      if (shown) shown.root.visible = shown.ready;
    },
    ready: (r) => !!built.get(r.id)?.ready,
    // 傳回畫面有沒有在動。
    update(dt, hour, state) {
      if (!shown) return false;
      age += dt;
      shown.film.uniforms.now.value = age;
      dress(shown, state);
      lamps(shown.r, hour);
      shown.r.lamps.forEach((l, i) => glow.lampHue.value[i].copy(film).multiplyScalar(l[4] * [1.5, 2, 2.3][hour] * (l[1] < 2 ? 1 + 0.09 * sin(age * 9 + i) + 0.06 * sin(age * 23) : 1)));
      return true;
    },
  };
}
