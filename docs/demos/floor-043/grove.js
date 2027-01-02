import { shared } from './chance.js';
import { T, pi, tau, sin, cos, random, canvas, post, wood, matte, ball } from './kit.js';
const rng = shared('grove', 43531),
  twig = new T.CylinderGeometry(0.42, 1, 1, 7),
  Y = new T.Vector3(0, 1, 0);
// 老樹的縱向裂皮、瘤節和剝落處都沿枝幹本地軸生長。
const barkMap = canvas(512, (g, n) => {
  const r = random(58133);
  g.fillStyle = '#b09b86';
  g.fillRect(0, 0, n, n);
  for (let i = 0; i < 1650; i++) {
    let x = n * r(),
      y = n * r(),
      w = 0.4 + 4.7 * r() ** 4;
    const path = new Path2D();
    path.moveTo(x, y);
    for (let j = 0; j < 9; j++) {
      x += 1.92 * sin(0.073 * y + i) + 3.6 * (r() - 0.5);
      y += 1.4 + 9 * r();
      path.lineTo(x, y);
    }
    g.lineWidth = w;
    g.strokeStyle = i % 3 ? '#2a1b13a9' : '#fce9c282';
    g.stroke(path);
    g.translate(-1, 0);
    g.lineWidth = w * 0.35;
    g.strokeStyle = '#d7cdaa7f';
    g.stroke(path);
    g.translate(1, 0);
  }
  for (let j = 0; j < 9; j++) {
    const x = r() * n,
      y = r() * n;
    for (let k = 0; k < 5; k++) {
      g.beginPath();
      g.ellipse(x, y, 2 + k * 1.62, 6 + k * 2.43, -0.13, 0, tau);
      g.lineWidth = 1.1;
      g.strokeStyle = k % 2 ? '#372018de' : '#dac6a7db';
      g.stroke();
    }
  }
});
const bark = new T.MeshStandardMaterial({
  map: barkMap,
  bumpMap: barkMap,
  bumpScale: 0.046,
  roughness: 0.92,
});
const bole = new T.CylinderGeometry(0.52, 1, 1, 19, 14);
for (let j = 0; j < bole.attributes.position.count; j++) {
  const p = bole.attributes.position,
    u = bole.attributes.uv.getX(j) * tau,
    t = bole.attributes.uv.getY(j);
  const taper = 1 + Math.pow(1 - t, 5) * (0.36 + 0.27 * cos(7 * u)) + 0.081 * cos(u * 6 + 2 * t);
  p.setXYZ(
    j,
    p.getX(j) * taper + 0.26 * sin(t * tau),
    p.getY(j),
    p.getZ(j) * taper - 0.14 * sin(t * pi),
  );
}
bole.computeVertexNormals();
const spray = new T.PlaneGeometry(1, 1, 4, 4),
  p = spray.attributes.position;
for (let i = 0; i < p.count; i++) p.setZ(i, 0.12 - 0.43 * p.getX(i) ** 2 - 0.57 * p.getY(i) ** 2);
spray.computeVertexNormals();
// 葉形與分枝由樹種決定。單獨的種子確保載入次序不會改變枝葉。
const blades = [
  'M0 0 Q-33 -32 0 -64 Q30 -37 0 0',
  'M0 0 L-4 -18 Q-22 -24 -33 -47 Q-20 -63 -5 -59 L0 -50 L4 -61 Q21 -65 32 -49 Q16 -24 4 -18 Z',
  'M0 0 Q-12 -40 6 -81 Q7 -36 0 0',
  'M0 0 Q-30 -24 0 -58 Q28 -27 0 0',
  'M0 0 L-6 -16 -32 -13 -24 -25 -39 -35 -15 -34 -21 -55 -8 -42 0 -70 8 -42 21 -55 15 -34 39 -35 24 -25 32 -13 6 -16 Z',
  'M0 0 Q-35 -22 -10 -48 L1 -61 Q36 -23 0 0',
  'M0 0 L-10 -25 -4 -21 -10 -43 -4 -39 0 -69 4 -39 10 -43 4 -21 10 -25 Z',
  'M0 0 Q-26 -12 -15 -41 L0 -58 Q32 -37 0 0',
];
function leaves(flower, kind = -1) {
  const rng = random(43531 + kind * 71 + (flower ? 758 : 0)),
    outline = new Path2D(blades[kind] || 'M0 0 Q-27 -23 -5 -53 L1 -65 Q30 -27 0 0');
  const image = canvas(512, (c, n) => {
    c.translate(252, 491);
    c.lineCap = 'round';
    for (let k = -3; k <= 3; k++) {
      const f = k / 3;
      const w = 198 * f,
        h = 406 - 147 * f * f + rng() * 45;
      const coord = (t) => [w * (1.39 * t - 0.39 * t * t) + 9 * sin(7 * t + k), -h * t];
      c.beginPath();
      c.moveTo(0, 0);
      for (let t = 0; t < 1; t += 0.05) c.lineTo(...coord(t));
      c.lineWidth = 4;
      c.strokeStyle = '#66512c';
      c.stroke();
      for (let i = 0; i < 14; i++) {
        const t = 0.14 + i * 0.063,
          side = i % 2 ? 1 : -1;
        c.save();
        c.translate(...coord(t));
        c.rotate(0.58 * f + side * (0.51 + rng() * 0.83));
        const len = (kind === 2 ? 36 : 24) + 41 * rng();
        c.scale(
          (kind === 2 ? 1.58 : kind === 6 ? 1.6 : kind >= 0 ? 1.27 : 1) * (0.6 + rng() * 0.4),
          len / 60,
        );
        let grad = c.createLinearGradient(-14, 0, 12, -15);
        grad.addColorStop(0, '#7b7538');
        grad.addColorStop(0.49, '#bbbc72');
        grad.addColorStop(0.53, '#fcf8c0');
        grad.addColorStop(1, '#c3c788');
        c.fillStyle = grad;
        c.fill(outline);
        c.save();
        c.clip(outline);
        c.strokeStyle = '#ffe5969c';
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(0, -56);
        c.stroke();
        for (let side of [-1, 1])
          for (let k = 0; k < 4; k++) {
            c.beginPath();
            c.moveTo(0, -9 - 10 * k);
            c.quadraticCurveTo(8 * side, -13 - k * 10, side * (14 - 1.2 * k), -21 - k * 10);
            c.strokeStyle = '#fff1a680';
            c.lineWidth = 0.78;
            c.stroke();
          }
        c.restore();
        if (flower && rng() < 0.68) {
          c.translate(0, -28);
          for (let j = 0; j < 4; j++) {
            c.save();
            c.translate(38 * rng() - 19, 40 * rng() - 18);
            let s = 0.51 + rng() * 0.68;
            c.scale(s, s);
            c.fillStyle = ['#fff4f1', '#ffc2d8', '#ffdee7'][j % 3];
            for (let r = 0; r < 5; r++) {
              c.rotate(tau / 5);
              c.beginPath();
              c.ellipse(0, 9, 6, 10, 0, 0, tau);
              c.fill();
            }
            c.fillStyle = '#ea9740';
            c.beginPath();
            c.arc(0, 0, 4, 0, tau);
            c.fill();
            c.restore();
          }
        }
        c.restore();
      }
    }
  });
  const mat = new T.MeshLambertMaterial({
    map: image,
    alphaTest: 0.51,
    side: T.DoubleSide,
    emissive: flower ? 0x35161e : 0x0d1301,
  });
  return thinLeaf(mat, flower);
}
const green = leaves(false),
  pink = leaves(true);
const foliage = [];
const palette = [0x66832b, 0xa7c945, 0xb4db55, 0xffea61, 0x6f9928];
function limb(b, from, to, r) {
  const v = new T.Vector3().subVectors(to, from),
    rot = new T.Euler().setFromQuaternion(
      new T.Quaternion().setFromUnitVectors(Y, v.clone().normalize()),
      'YXZ',
    );
  b.add(
    r > 0.21 ? bole : twig,
    r > 0.036 ? bark : wood,
    r > 0.036 ? 0xad805b : 0x64412e,
    ...from.clone().lerp(to, 0.5).toArray(),
    r,
    v.length(),
    r,
    rot.y,
    rot.x,
    rot.z,
  );
}
export function crown(b, x, z, h, flower = false, tree = null) {
  const key = tree?.seed ?? Math.abs(Math.round(x * 193.43 + z * 747.2 + h * 401.4));
  const rand = random(key);
  const kind = tree?.kind ?? (flower ? 3 : [0, 0, 1, 0, 5, 0][key % 6]);
  const blade = tree ? (foliage[kind] ??= leaves(flower, kind)) : green;
  const scale = tree ? tree.width / (0.76 * h) : 0.84 + rand() * 0.34;
  const lean = tree?.lean ?? (rand() - 0.5) * 0.129;
  const branches = tree?.boughs ?? 9 + (key % 4);
  const trunkWidth = 0.026 + (tree ? tree.age / 5900 : rand() * 0.012);
  const form = key % 4;
  const tint = [0x97be76, 0xfed85c, 0x90b85f, 0xffc6d1, 0xfc6330, 0xe6e6ba, 0x46885c, 0xa7c856][kind];
  const trunk = new T.Vector3(x, 0.04, z),
    fork = trunk
      .clone()
      .add(new T.Vector3(lean * h, (form === 3 ? 0.29 : 0.36) * h, 0.07 * h * (rand() - 0.5)));
  limb(b, trunk, fork, h * trunkWidth);
  const leader = fork
    .clone()
    .add(new T.Vector3(lean * h * 0.52, h * (kind === 6 ? 0.49 : 0.321), sin(key) * 0.044 * h));
  if (tree) {
    limb(b, fork, leader, h * trunkWidth * 0.61);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.399 + key * 0.13,
        r = h * (0.071 + 0.053 * rand());
      const base = trunk.clone().lerp(fork, 0.18 + rand() * 0.22);
      const joint = new T.Vector3(x + cos(a) * r * 0.52, 0.16, z + sin(a) * r * 0.52);
      limb(b, base, joint, h * trunkWidth * 0.52);
      limb(
        b,
        joint,
        new T.Vector3(x + cos(a + 0.17) * r, 0.064, z + sin(a + 0.17) * r),
        h * trunkWidth * 0.27,
      );
    }
  } else
    for (let i = 0; i < 7; i++) {
      const a = i * 2.396 + x;
      limb(
        b,
        new T.Vector3(x, 0.075 * h, z),
        new T.Vector3(x + cos(a) * h * 0.082, 0.031, z + sin(a) * h * 0.082),
        h * 0.015,
      );
    }
  for (let k = 0; k < branches; k++) {
    const a = k * 2.399 + rand() * 0.68 + (key % 29),
      f = k / branches,
      reach = scale * (0.159 + rand() * 0.194) * (1 - 0.57 * f) * (form === 1 ? 1 + 0.26 * cos(a) : 1);
    const shoulder = fork
      .clone()
      .add(new T.Vector3(h * 0.33 * reach * cos(a), h * (0.103 + 0.29 * f), h * 0.33 * reach * sin(a)));
    const tip = shoulder
      .clone()
      .add(
        new T.Vector3(
          h * reach * 0.75 * cos(a),
          h *
            (0.104 +
              0.089 * rand() +
              0.113 * f +
              (form === 2 ? 0.097 * cos(2 * a) : kind === 6 ? 0.14 * f : 0)),
          h * reach * 0.75 * sin(a),
        ),
      );
    const origin = tree ? fork.clone().lerp(leader, f * 0.77) : fork;
    if (tree) {
      const knee = origin.clone().lerp(shoulder, 0.46);
      knee.x += h * 0.035 * cos(a + 0.83);
      knee.z += h * 0.035 * sin(a + 0.83);
      limb(b, origin, knee, h * (0.018 - 0.006 * f));
      limb(b, knee, shoulder, h * (0.014 - 0.005 * f));
    } else limb(b, fork, shoulder, h * 0.018);
    limb(b, shoulder, tip, h * 0.013);
    for (let m = -2; m <= 2; m++) {
      const phi = a + m * 0.88 + rand() * 0.44;
      const u = tip.clone().lerp(shoulder, rand() * 0.66);
      const v = u
        .clone()
        .add(new T.Vector3(cos(phi) * h * 0.117, (rand() * 0.18 - 0.025) * h, sin(phi) * h * 0.117));
      limb(b, u, v, h * 0.0055);
      // 末梢在舊枝外再分岔，部分保留空枝。
      if (rand() < 0.105) continue;
      const bud = v
        .clone()
        .add(
          new T.Vector3(
            0.072 * h * cos(phi + 0.46),
            (0.078 * rand() - 0.031) * h,
            0.072 * h * sin(phi + 0.46),
          ),
        );
      limb(b, v, bud, h * 0.0028);
      if (m % 2 === 0) {
        const pend = bud.clone().add(new T.Vector3(-0.018 * h, -0.048 * h, 0.022 * h));
        limb(b, bud, pend, h * 0.0018);
        b.add(
          spray,
          flower ? pink : blade,
          flower ? 0xffc6d1 : 0xd2dc55,
          pend.x,
          pend.y,
          pend.z,
          h * 0.12,
          h * 0.14,
          h * 0.076,
          phi,
          0.5,
          pi + 0.5 * rand(),
        );
      }
      if (tree && m % 2 === 0) {
        for (let j = 0; j < 4; j++) {
          const middle = shoulder.clone().lerp(tip, 0.26 + j * 0.191);
          const out = middle
            .clone()
            .add(new T.Vector3(0.082 * h * cos(phi + j), 0.052 * h, 0.082 * h * sin(phi + j)));
          limb(b, middle, out, h * 0.0046);
          b.add(
            spray,
            blade,
            tint,
            out.x,
            out.y,
            out.z,
            h * 0.238,
            h * 0.216,
            h * 0.2,
            phi + j,
            0.13 + rand(),
            rand() * 1.65 - 0.8,
          );
        }
      }
      if (kind === 2) {
        const end = bud
          .clone()
          .add(
            new T.Vector3(
              0.19 + sin(phi) * 0.27,
              -Math.min(bud.y - 0.76, h * (0.17 + 0.26 * rand())),
              0.13,
            ),
          );
        limb(b, bud, end, h * 0.0016);
        for (let u = 0; u < 8; u++) {
          const p = bud.clone().lerp(end, u / 8);
          b.add(
            spray,
            blade,
            new T.Color(tint).multiplyScalar(0.76 + 0.42 * rand()),
            p.x + 0.086 * sin(u),
            p.y,
            p.z,
            1.17,
            h * 0.194,
            0.78,
            phi + u * 0.21,
            0.13,
            3.1 + 0.27 * sin(u + phi),
          );
        }
      }
      if ((kind === 7 || kind === 5) && m % 2) {
        for (let j = 0; j < 3; j++) {
          const fruit = bud
            .clone()
            .add(new T.Vector3(0.15 * cos(j * 2), -0.12 - rand() * 0.24, 0.15 * sin(j * 2)));
          limb(b, bud, fruit, 0.012);
          b.add(
            ball,
            matte,
            kind === 7 ? 0xfca32c : 0xe1d77a,
            fruit.x,
            fruit.y - 0.035,
            fruit.z,
            0.046,
            kind === 7 ? 0.044 : 0.06,
            0.046,
          );
        }
      }
      for (let j = 0; j < (tree ? 5 : z > 0 ? 3 : 6); j++) {
        const angle = phi + j * 2.39,
          light = rand(),
          r = (tree ? 0.102 : 0.065) * h + 0.108 * rand() * h,
          span = h * rand() * 0.09;
        const blossom = flower && (j + m + 2 * k) % 9 !== 0;
        b.add(
          spray,
          blossom ? pink : blade,
          blossom
            ? [0xff9cc2, 0xffabc8, 0xffe1ea][j % 3]
            : new T.Color(tint).lerp(
                new T.Color(palette[Math.min(4, Math.floor(4 * light + f))]),
                kind === 4 ? 0.093 : 0.32,
              ),
          v.x + span * cos(angle),
          v.y + h * (0.119 * light - 0.039),
          v.z + span * sin(angle),
          r,
          r,
          0.74 * r,
          angle,
          rand() * 2.4 - 0.96,
          rand() * 2.55 - 1.21,
        );
      }
    }
  }
}
const flower = new T.SphereGeometry(1, 5, 3);

// 葉片的背面散射取決於實際太陽方向、葉脈厚度及陰影貼圖。
export function thinLeaf(mat, petals = false) {
  mat.customProgramCacheKey = () => (petals ? 'blossom-6' : 'leaf-6');
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <shadowmap_pars_fragment>',
        `
 #include <shadowmap_pars_fragment>
 #include <shadowmask_pars_fragment>`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
 #if NUM_DIR_LIGHTS > 0
 vec3 L=directionalLights[0].direction;
 vec3 V=normalize(vViewPosition);
 float back=max(0.,dot(-normal,L));
 float rim=pow(max(0.,dot(-V,L)),3.);
 float thin=smoothstep(.12,.84,texture2D(map,vMapUv).g);
 float scattered=(.065+.39*back+.31*rim)*(.58+.6*thin);
 outgoingLight+=diffuseColor.rgb*directionalLights[0].color*scattered*
   ${petals ? 'vec3(.97,.65,.71)' : 'vec3(.97,1.04,.37)'}*(.18+.82*getShadowMask());
 #endif
 #include <opaque_fragment>`,
      );
  };
  return mat;
}
export { spray, green, barkMap };
