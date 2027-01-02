import { T, tau, sin, cos, random } from './kit.js';
import { time } from './sky.js';

// 一張圖集畫齊全城的枝葉與花草。行道樹、花壇、吊籃、窗台花叢共用一份材質，合成少數幾批。
export const cells = {
  leaf: 0,
  ginkgo: 1,
  blossom: 2,
  maple: 3,
  canopy: 4,
  wisteria: 5,
  white: 6,
  rose: 7,
  gold: 8,
  violet: 9,
  ember: 10,
  spike: 11,
  ivy: 12,
  grass: 13,
  lily: 14,
  hedge: 15,
};
const SIDE = 4,
  CELL = 256,
  RIM = 7;

const blade = {
  leaf: new Path2D('M0 0Q-15-15-3-34L0-42Q16-17 0 0'),
  ginkgo: new Path2D('M0 0Q-3-15-20-25Q-21-37-9-39Q-2-40 0-32Q2-40 9-39Q21-37 20-25Q3-15 0 0'),
  maple: new Path2D(
    'M0 0L-4-10-20-8-16-16-26-24-12-23-14-36-5-28 0-46 5-28 14-36 12-23 26-24 16-16 20-8 4-10Z',
  ),
};
function paint(c, rnd) {
  const mid = CELL / 2;
  const at = (x, y, a, s, draw) => {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.scale(s, s);
    draw();
    c.restore();
  };
  // 小枝由中心向外分岔，葉與花只長在枝上。枝間留空，許多片疊起來才蓬鬆透光。
  const twigs = (arms, reach) => {
    const out = [];
    c.strokeStyle = '#6b5a3a';
    c.lineCap = 'round';
    const draw = (x, y, a, long, wide, depth) => {
      const bend = (rnd() - 0.5) * 1.2;
      c.lineWidth = wide;
      c.beginPath();
      c.moveTo(x, y);
      for (let t = 0.1; t <= 1.001; t += 0.1) {
        const q = a + bend * t;
        x += long * 0.1 * cos(q);
        y += long * 0.1 * sin(q);
        c.lineTo(x, y);
        if (t > (depth ? 0.25 : 0.4)) out.push([x, y, q, t]);
      }
      c.stroke();
      return [x, y, a + bend];
    };
    for (let k = 0; k < arms; k++) {
      const a = (k * tau) / arms + (rnd() - 0.5) * 0.7,
        long = reach * (0.42 + 0.14 * rnd());
      const [x, y, q] = draw(mid, mid, a, long, 2.6, 0);
      for (const w of [-1, 0.1, 1]) draw(x, y, q + w * (0.55 + 0.3 * rnd()), (reach - long) * (0.62 + 0.36 * rnd()), 1.5, 1);
    }
    return out;
  };
  const cluster = (path, arms, reach, size, tones) => {
    const spots = twigs(arms, reach);
    // 先鋪暗葉，亮葉只在上層。一片葉簇本身就有厚度。
    for (const layer of [0, 1, 2])
      for (const [x, y, a] of spots) {
        if (rnd() < 0.3 + layer * 0.12) continue;
        const w = rnd() < 0.5 ? -1 : 1;
        at(x + (rnd() - 0.5) * 7, y + (rnd() - 0.5) * 7, a + 1.57 + w * (0.3 + rnd() * 0.9), size * (0.7 + rnd() * 0.5), () => {
          c.fillStyle = tones[Math.min(tones.length - 1, layer + (rnd() < 0.35 ? 1 : 0))];
          c.fill(path);
          c.strokeStyle = '#ffffff30';
          c.lineWidth = 1.2;
          c.beginPath();
          c.moveTo(0, -2);
          c.lineTo(0, -30);
          c.stroke();
        });
      }
  };
  const petals = (n, long, wide, tone, heart) => {
    for (let k = 0; k < n; k++) {
      c.rotate(tau / n);
      c.fillStyle = tone;
      c.beginPath();
      c.ellipse(0, -long * 0.62, wide, long * 0.6, 0, 0, tau);
      c.fill();
      c.strokeStyle = '#7a304022';
      c.lineWidth = 0.8;
      c.stroke();
    }
    c.fillStyle = heart;
    c.beginPath();
    c.arc(0, 0, long * 0.27, 0, tau);
    c.fill();
  };
  // 花叢由下往上：深色葉、亮葉、花。下緣齊平，直接插在土裡。
  const bush = (tones, heart, n = 6) => {
    for (let i = 0; i < 95; i++) {
      const x = mid + (rnd() - 0.5) * 214,
        lift = rnd(),
        y = 247 - lift * 138 * (1 - (Math.abs(x - mid) / 122) ** 2 * 0.6);
      at(x, y, (rnd() - 0.5) * 1.5, 0.75 + rnd() * 0.5, () => {
        c.fillStyle = ['#2f4a22', '#47692b', '#5f8636', '#7ba346'][Math.min(3, Math.floor(lift * 3 + rnd()))];
        c.fill(blade.leaf);
      });
    }
    for (let i = 0; i < 34; i++) {
      const x = mid + (rnd() - 0.5) * 202,
        y = 212 - rnd() * 158 * (1 - (Math.abs(x - mid) / 122) ** 2 * 0.62);
      at(x, y, rnd() * tau, 0.72 + rnd() * 0.42, () => petals(n, 19, 8.4, tones[Math.floor(rnd() * tones.length)], heart));
    }
  };
  return [
    () => cluster(blade.leaf, 6, 118, 0.6, ['#8c9a78', '#b4c19c', '#d9e4c0', '#f7ffe2']),
    () => cluster(blade.ginkgo, 6, 118, 0.52, ['#a8935c', '#d0b878', '#f0dc9c', '#fff6cd']),
    () => {
      const spots = twigs(6, 112);
      for (const [x, y, a] of spots)
        if (rnd() < 0.16)
          at(x, y, a + (rnd() - 0.5) * 2, 0.4, () => {
            c.fillStyle = '#a3a878';
            c.fill(blade.leaf);
          });
      // 花成球開在枝節上。每球由背光的粉色疊到受光的白色。
      const balls = spots.filter((q) => rnd() < 0.42).map(([x, y]) => [x, y, 9 + rnd() * 7]);
      for (const layer of [0, 1, 2])
        for (const [x, y, r] of balls)
          for (let k = 0; k < 5 - layer; k++) {
            const q = rnd() * tau,
              d = r * Math.sqrt(rnd()) * (1 - layer * 0.22);
            at(x + d * cos(q), y + d * sin(q) - layer * 2, rnd() * tau, 0.36 + rnd() * 0.2, () =>
              petals(5, 17, 7.4, ['#cfa5b2', '#ecd0d9', '#ffffff'][layer], layer > 1 ? '#e79aa4' : '#c07f8c'),
            );
          }
    },
    () => cluster(blade.maple, 6, 116, 0.46, ['#9b7f72', '#c9a995', '#ecd0bb', '#fff0de']),
    // 遠景樹冠：碎葉、鬆散的邊緣。
    () => {
      for (let i = 0; i < 520; i++) {
        const t = i / 520,
          a = i * 2.4,
          r = 112 * Math.sqrt(rnd()) * (1 - 0.18 * t),
          v = Math.round(118 + 120 * t + rnd() * 17);
        c.fillStyle = `rgb(${v},${Math.min(255, v + 8)},${v - 14})`;
        c.beginPath();
        c.ellipse(mid + r * cos(a), mid + r * sin(a), 4.5 + rnd() * 5, 3 + rnd() * 3, rnd() * 3, 0, tau);
        c.fill();
      }
    },
    () => {
      for (const [x, long, wide] of [
        [70, 205, 25],
        [132, 232, 29],
        [193, 186, 24],
      ]) {
        c.strokeStyle = '#7a8a52';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x, 8);
        c.lineTo(x, 8 + long * 0.94);
        c.stroke();
        for (let i = 0; i < 88; i++) {
          const t = i / 88,
            w = wide * (1 - t * 0.86) * (0.55 + Math.min(1, t * 6) * 0.45);
          c.fillStyle = ['#a99fd0', '#c6bdea', '#e4defb', '#ffffff'][Math.floor(rnd() * 4)];
          c.beginPath();
          c.ellipse(x + (rnd() - 0.5) * 2 * w, 11 + t * long, 6.6 * (1 - t * 0.5), 5.4 * (1 - t * 0.45), rnd() * 3, 0, tau);
          c.fill();
        }
      }
    },
    () => bush(['#fffdf2', '#fff6dc', '#f3efe6'], '#eab63d', 9),
    () => bush(['#ff9fbd', '#ff7ba4', '#ffd0dd'], '#ffd86d'),
    () => bush(['#ffcf3a', '#ffb31f', '#ffe67d'], '#a35a17', 9),
    () => bush(['#7f96ff', '#a48bf5', '#c9c2ff'], '#ffe98f'),
    () => bush(['#ff5a2e', '#e8332b', '#ff9640'], '#5b2115'),
    () => {
      for (let i = 0; i < 30; i++) {
        const x = 22 + rnd() * 212,
          top = 14 + rnd() * 92;
        c.strokeStyle = ['#4c6c30', '#6c8f3e'][i % 2];
        c.lineWidth = 2.6;
        c.beginPath();
        c.moveTo(mid + (x - mid) * 0.72, 250);
        c.quadraticCurveTo(x, 180, x, top + 70);
        c.stroke();
        const hue = ['#8b6fe0', '#a98cf4', '#7a8cf0', '#cdb8ff'][i % 4];
        for (let k = 0; k < 19; k++) {
          c.fillStyle = hue;
          c.globalAlpha = 1;
          c.beginPath();
          c.ellipse(x + (k % 2 ? 1 : -1) * (1.5 + k * 0.17), top + k * 5.1, 4.1 + k * 0.1, 3.7, 0, 0, tau);
          c.fill();
        }
      }
      for (let i = 0; i < 46; i++)
        at(20 + rnd() * 216, 250 - rnd() * 34, (rnd() - 0.5) * 1.1, 0.9, () => {
          c.fillStyle = ['#3f5f2a', '#5b8036', '#769b45'][i % 3];
          c.fill(blade.leaf);
        });
    },
    () => cluster(blade.maple, 9, 118, 0.5, ['#5c7a3c', '#7b9b4c', '#a3bf62', '#cbdc88']),
    () => {
      for (let i = 0; i < 120; i++) {
        const x = 30 + rnd() * 196,
          h = 90 + rnd() * 138,
          lean = (x - mid) * 0.34 + (rnd() - 0.5) * 48;
        c.fillStyle = ['#5a7a32', '#7ea044', '#a4c05c', '#c9d983'][Math.floor((i / 120) * 3 + rnd())];
        c.beginPath();
        c.moveTo(x - 3.4, 250);
        c.quadraticCurveTo(x + lean * 0.3 - 2, 250 - h * 0.6, x + lean, 250 - h);
        c.quadraticCurveTo(x + lean * 0.3 + 3, 250 - h * 0.5, x + 3.4, 250);
        c.fill();
      }
    },
    () => {
      for (const [x, y, r] of [
        [92, 98, 66],
        [180, 160, 55],
        [84, 194, 42],
        [188, 62, 40],
      ]) {
        const g = c.createRadialGradient(x - r * 0.3, y - r * 0.3, 2, x, y, r);
        g.addColorStop(0, '#9cc46a');
        g.addColorStop(1, '#3f7440');
        c.fillStyle = g;
        c.beginPath();
        const cut = rnd() * tau;
        c.moveTo(x, y);
        c.arc(x, y, r, cut, cut + tau - 0.42);
        c.closePath();
        c.fill();
        c.strokeStyle = '#d2e79c70';
        c.lineWidth = 1.5;
        for (let k = 0; k < 9; k++) {
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x + r * 0.92 * cos(cut + 0.3 + k * 0.63), y + r * 0.92 * sin(cut + 0.3 + k * 0.63));
          c.stroke();
        }
      }
      for (const [x, y] of [
        [112, 88],
        [174, 172],
      ])
        at(x, y, 0.3, 1.5, () => {
          petals(9, 20, 6.2, '#ffd3e4', '#ffc94d');
          petals(7, 13, 4.6, '#fff4f8', '#ffc94d');
        });
    },
    () => {
      c.fillStyle = '#4a6a2c';
      c.fillRect(-RIM, -RIM, CELL + 2 * RIM, CELL + 2 * RIM);
      for (let i = 0; i < 640; i++)
        at(rnd() * CELL, rnd() * CELL, rnd() * tau, 0.34 + rnd() * 0.2, () => {
          c.fillStyle = ['#3c5a24', '#587a33', '#75994a', '#97b75f'][Math.min(3, Math.floor((i / 640) * 4))];
          c.fill(blade.leaf);
        });
    },
  ];
}
function atlas() {
  const c = document.createElement('canvas');
  c.width = c.height = SIDE * CELL;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  paint(ctx, random(43012)).forEach((draw, i) => {
    ctx.save();
    ctx.translate((i % SIDE) * CELL, Math.floor(i / SIDE) * CELL);
    ctx.beginPath();
    ctx.rect(0, 0, CELL, CELL);
    ctx.clip();
    // 樹籬要鋪滿整格，其餘留邊，避免縮小後滲到隔壁。
    if (i !== cells.hedge) {
      ctx.translate(RIM, RIM);
      ctx.scale(1 - (2 * RIM) / CELL, 1 - (2 * RIM) / CELL);
    }
    draw();
    ctx.restore();
  });
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// 法線由樹冠中心向外，整團受光柔和，看不出一片片平板。
export const verdure = new T.MeshLambertMaterial({
  name: 'verdure',
  map: atlas(),
  side: T.DoubleSide,
  alphaTest: 0.42,
  alphaToCoverage: true,
  vertexColors: true,
  // 已經不透明的地方，覆蓋率不改畫布的透明度。俯瞰圖沒有天空墊底，樹冠要自己把透明度補上，不然會透出網頁的深色底。
  blending: T.CustomBlending,
  blendSrc: T.OneFactor,
  blendDst: T.ZeroFactor,
  blendSrcAlpha: T.OneMinusDstAlphaFactor,
  blendDstAlpha: T.OneFactor,
});
verdure.onBeforeCompile = (s) => {
  s.uniforms.time = time;
  s.vertexShader = s.vertexShader
    .replace('void main() {', 'uniform float time;attribute float sway;\nvoid main() {')
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 home=instanceMatrix[3].xyz;
        float breeze=dot(home.xz,vec2(.11,.17));
        transformed.x+=sway*(sin(time*1.15+breeze+position.y*.6)*.06+sin(time*3.7+position.z*4.1+breeze)*.018);
        transformed.z+=sway*(cos(time*.93+breeze+position.y*.5)*.05+sin(time*4.3+position.x*3.7)*.016);
      #endif`,
    );
  s.fragmentShader = s.fragmentShader
    .replace(
      '#include <map_fragment>',
      `// 縮小後葉片會變稀。依縮小倍率補回覆蓋率，並還原邊緣混進的黑色。
      vec2 px=fwidth(vMapUv)*${(SIDE * CELL).toFixed(1)};
      float shrink=max(0.,log2(max(px.x,px.y)));
      // 再往下的層級會混進隔壁格子的顏色，停在第四級。
      vec4 frond=shrink>4.?textureLod(map,vMapUv,4.):texture2D(map,vMapUv);
      // 小到看不出葉片時，樹冠自身的陰影也併進顏色。
      frond.rgb*=(1.-.5*smoothstep(3.6,5.6,shrink))/max(frond.a,.12);
      frond.a=min(1.,frond.a*(1.+.32*shrink));
      diffuseColor*=frond;`,
    )
    .replace(
      '#include <normal_fragment_begin>',
      'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;',
    )
    .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>')
    .replace(
      '#include <opaque_fragment>',
      `#if NUM_DIR_LIGHTS > 0
        // 逆光時陽光透過葉片。
        vec3 L=directionalLights[0].direction,V=normalize(vViewPosition);
        float back=max(0.,dot(-normal,L)),rim=pow(max(0.,dot(-V,L)),3.);
        outgoingLight+=diffuseColor.rgb*directionalLights[0].color*(.05+.17*back+.32*rim)*(.2+.8*getShadowMask());
      #endif
      #include <opaque_fragment>`,
    );
};
verdure.customProgramCacheKey = () => 'floor43-verdure';

const X = new T.Vector3(),
  Y = new T.Vector3(),
  Z = new T.Vector3(),
  P = new T.Vector3(),
  tint = new T.Color();
// 收集葉片，合成一個幾何。
export class Fronds {
  position = [];
  normal = [];
  uv = [];
  color = [];
  sway = [];
  index = [];
  get empty() {
    return !this.index.length;
  }
  // at 為中心。face 是葉面朝向，up 決定直立方向。shade 可分上下緣明暗。
  card(cell, at, face, up, w, h, hue, { normal = null, sway = 0, top = 1, low = 1, turn = 0, anchor = 0, puff = 0 } = {}) {
    Z.copy(face).normalize();
    X.crossVectors(up, Z);
    if (X.lengthSq() < 1e-6) X.set(1, 0, 0);
    X.normalize();
    Y.crossVectors(Z, X);
    if (turn) {
      X.applyAxisAngle(Z, turn);
      Y.applyAxisAngle(Z, turn);
    }
    const n = this.position.length / 3,
      col = cell % SIDE,
      row = Math.floor(cell / SIDE),
      e = 0.5 / CELL;
    tint.set(hue);
    for (const [a, b] of [
      [-0.5, 0],
      [0.5, 0],
      [0.5, 1],
      [-0.5, 1],
    ]) {
      P.copy(at)
        .addScaledVector(X, a * w)
        .addScaledVector(Y, (b - 0.5 + anchor) * h);
      this.position.push(P.x, P.y, P.z);
      const m = normal ?? Z;
      // 葉簇本身也是鼓的。四角法線向外張開，光影在一片之內就有變化。
      P.copy(m).addScaledVector(X, a * puff).addScaledVector(Y, (b - 0.5) * puff).normalize();
      this.normal.push(P.x, P.y, P.z);
      this.uv.push((col + (a + 0.5) * (1 - 2 * e) + e) / SIDE, 1 - (row + 1 - b * (1 - 2 * e) - e) / SIDE);
      const k = b ? top : low;
      this.color.push(tint.r * k, tint.g * k, tint.b * k);
      this.sway.push(sway * (anchor > 0 ? b : anchor < 0 ? 1 - b : 1));
    }
    this.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  build() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(this.color, 3));
    g.setAttribute('sway', new T.Float32BufferAttribute(this.sway, 1));
    g.setIndex(this.index);
    return g;
  }
}
const UP = new T.Vector3(0, 1, 0);
// 單位大小的樹冠團，取代遠景的多面體色塊。
function clump(cards, size, seed) {
  const f = new Fronds(),
    r = random(seed),
    n = new T.Vector3();
  for (let i = 0; i < cards; i++) {
    const y = 1 - (2 * (i + 0.5)) / cards,
      a = i * 2.4,
      ring = Math.sqrt(1 - y * y);
    n.set(cos(a) * ring, y, sin(a) * ring);
    const at = n.clone().multiplyScalar(0.62),
      face = n.clone().add(new T.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.8));
    f.card(cells.canopy, at, face, UP, size, size, 0xffffff, {
      normal: n.clone().add(new T.Vector3(0, 0.35, 0)).normalize(),
      turn: r() * tau,
      top: 0.78 + 0.32 * y,
      low: 0.66 + 0.3 * y,
    });
  }
  return f.build();
}
export const crownClump = clump(11, 1.5, 5);
// 雨篷上、窗台前的一把花。三片交叉，從哪邊看都有厚度。
function posy(cell) {
  const f = new Fronds();
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI) / 3;
    f.card(cell, new T.Vector3(0, -1, 0), new T.Vector3(sin(a), 0.25, cos(a)), UP, 2.5, 2, 0xffffff, {
      anchor: 0.5,
      normal: new T.Vector3(sin(a) * 0.4, 1, cos(a) * 0.4).normalize(),
      low: 0.55,
      top: 1.08,
      sway: 0.25,
    });
  }
  return f.build();
}
export const posies = [cells.rose, cells.ivy, cells.white, cells.gold, cells.violet, cells.ember].map(posy);
