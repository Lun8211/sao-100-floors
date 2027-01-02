// 北大街的擺設：扶壁腳邊的雪堆、花燈下的長椅、扶壁上與鋼桁架下的垂旗。
// 都放在玩家走不到的地方（路面外側到牆之間），或高過頭頂，不擋路。位置照細版的 14 棟房子算，不動共用的亂數。
// 旗子只繡五瓣櫻，和門廊上那一朵一樣；不放劍、不放字，免得和席格那面旗弄混。
import * as THREE from 'three';
import { at, canvas, instances, kit } from '../core/build.mjs';
import { abs, cos, floor, hash, lehmer, max, mix, PI, pow, round, sin } from '../core/math.mjs';
import { inSteps } from '../core/steps.mjs';

const WIDE = [9, 13, 9, 10], // 四種房子的寬
  EDGE = 7.3, // 牆面離街心多遠
  FLAG = { w: 0.86, h: 2.7, y: 6.05 };

// 平滑的亂數，給雪堆的起伏
const lump = (x, y) => {
  const [i, j] = [floor(x), floor(y)],
    s = (t => t * t * (3 - 2 * t))(x - i),
    t = (t => t * t * (3 - 2 * t))(y - j);
  return mix(mix(hash(i, j), hash(i + 1, j), s), mix(hash(i, j + 1), hash(i + 1, j + 1), s), t);
};
// 一堆雪。w 沿牆多長、d 往外多深、h 多高。bank：靠牆堆高、往街上斜下去；沒有就是四周都斜
// 頂點顏色借來記事情：r 離邊緣多遠（0 是邊）、g 多高、b 是 2 代表地上的雪、3 是架高的雪（椅面、旗桿上）。真正的顏色在 core/build.mjs 的 prop
function heap(w, d, h, seed, bank = true, raised = false) {
  const nu = max(8, round(w / 0.2)),
    nv = bank ? 6 : 8,
    P = [],
    C = [],
    I = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const a = (i / nu) * 2 - 1,
        b = j / nv,
        v = bank ? b : abs(b * 2 - 1),
        side = pow(max(0, 1 - pow(abs(a), 2.6)), 0.7),
        crest = 0.5 + 0.8 * lump(a * w * 0.8 + seed, 3.7),
        out = 0.72 + 0.5 * lump(a * w * 1.1 + seed * 1.7, 8.2),
        fall = 1 - v * v * (3 - 2 * v),
        e = side * (1 - v * v);
      P.push(
        (a * w) / 2,
        h * side * fall * crest + 0.05 * e * (lump(a * w * 3.1 + seed, b * d * 4) - 0.4),
        bank ? b * d * out : (b - 0.5) * d * out,
      );
      C.push(e, fall * side, raised ? 3 : 2);
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const o = j * (nu + 1) + i;
      I.push(o, o + nu + 1, o + 1, o + 1, o + nu + 1, o + nu + 2);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

// 旗面：深玫瑰色的布，銀線雙框，一朵五瓣櫻，下面三片落瓣；下緣剪成燕尾
const flagCloth = () =>
  canvas(192, 600, (g, w, h) => {
    const own = lehmer(93471),
      r = (a, b) => a + own() * (b - a),
      X = w / 2;
    g.beginPath();
    g.moveTo(2, 0);
    g.lineTo(w - 2, 0);
    g.lineTo(w - 2, h - 4);
    g.lineTo(X, h - 78);
    g.lineTo(2, h - 4);
    g.closePath();
    g.clip();
    const f = g.createLinearGradient(0, 0, 0, h);
    f.addColorStop(0, '#a35a78');
    f.addColorStop(0.55, '#84476a');
    f.addColorStop(1, '#4d2f55');
    g.fillStyle = f;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2200; i++) {
      g.fillStyle = own() < 0.5 ? `rgba(255,215,232,${r(0.01, 0.06)})` : `rgba(20,8,26,${r(0.02, 0.09)})`;
      g.fillRect(r(0, w), r(0, h), r(1, 3), r(4, 34));
    }
    const silver = 'rgba(222,230,244,.92)';
    g.strokeStyle = silver;
    for (const [e, k] of [
      [13, 4],
      [22, 1.6],
    ]) {
      g.lineWidth = k;
      g.beginPath();
      g.moveTo(e, e);
      g.lineTo(w - e, e);
      g.lineTo(w - e, h - 14 - e * 1.5);
      g.lineTo(X, h - 84 - e * 1.5);
      g.lineTo(e, h - 14 - e * 1.5);
      g.closePath();
      g.stroke();
    }
    const petal = (x, y, a, s, fill) => {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.scale(s, s);
      g.beginPath();
      g.moveTo(0, -6);
      g.bezierCurveTo(-34, -26, -26, -60, -7, -63);
      g.lineTo(0, -53);
      g.lineTo(7, -63);
      g.bezierCurveTo(26, -60, 34, -26, 0, -6);
      g.fillStyle = fill;
      g.fill();
      g.lineWidth = 2.6;
      g.stroke();
      g.restore();
    };
    for (let i = 0; i < 5; i++) petal(X, 196, (i / 5) * PI * 2, 1, 'rgba(238,206,226,.92)');
    g.strokeStyle = 'rgba(132,71,106,.9)';
    g.lineWidth = 1.6;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * PI * 2 - PI / 2;
      g.beginPath();
      g.moveTo(X + cos(a) * 8, 196 + sin(a) * 8);
      g.lineTo(X + cos(a) * 30, 196 + sin(a) * 30);
      g.stroke();
    }
    g.strokeStyle = silver;
    petal(X - 22, 366, 2.5, 0.42, 'rgba(238,206,226,.8)');
    petal(X + 24, 414, -2.1, 0.36, 'rgba(238,206,226,.7)');
    petal(X - 8, 470, 1.4, 0.3, 'rgba(238,206,226,.6)');
    // 上緣積著一層薄霜
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(214,226,250,${r(0.05, 0.3)})`;
      const y = pow(own(), 3) * 90;
      g.fillRect(r(0, w), y, r(1, 5), r(2, 12));
    }
  });

// homes：細版的房子 [{ k, x, z, ry, d, tall }]；girders：跨街的鋼桁架 [z, 多高]；lamps：街燈 [x, z]；lights：照得到旗子的燈 [x, 高, z, 冷光多亮, 粉光多亮]
// 回傳長椅的位置，場景用來拿掉旁邊的矮叢
export const streetProps = inSteps(function* ({ mats, put, glow, homes, girders, lamps, lights }) {
  const k = kit(),
    flags = [],
    benches = [],
    WOOD = '#574238',
    STEEL = '#2a303c',
    snow = (g, x, z, ry, y = 0) => k.list.push({ g, m: at(x, y, z, 0, ry) }),
    // 站在街上看牆：u 沿牆、n 離牆多遠
    spot = (h, u, n) => [h.x + sin(h.ry) * (h.d / 2 + n) + cos(h.ry) * u, h.z + cos(h.ry) * (h.d / 2 + n) - sin(h.ry) * u];
  // 旗桿：從扶壁伸出來的一根鐵桿，上面一根斜拉的，桿頭一顆小尖
  const rod = (s, z, y) => {
    const x = s * (EDGE - 0.42);
    k.box(1.12, 0.055, 0.055, x - s * 0.5, y, z, 0, 0, STEEL);
    k.box(0.66, 0.035, 0.035, x - s * 0.24, y + 0.24, z, 0, s * 0.72, STEEL);
    k.spire(0.06, 0.2, x - s * 1.06, y - 0.06, z, 4, STEEL);
    snow(heap(0.95, 0.12, 0.045, z, false, true), x - s * 0.5, z, 0, y + 0.05);
    flags.push(at(x - s * (0.12 + FLAG.w / 2), y - 0.01, z));
  };

  for (const s of [-1, 1]) {
    const row = homes.filter(h => h.x * s > 0).sort((a, b) => a.z - b.z),
      ry = (-s * PI) / 2,
      ends = row.map(h => [h.z - WIDE[h.k] / 2, h.z + WIDE[h.k] / 2]);
    for (let i = 0; i <= row.length; i++) {
      // 兩棟中間；隔太遠的（暖廳門口、街的兩頭）只靠自己這一側
      const lo = ends[i - 1]?.[1],
        hi = ends[i]?.[0],
        both = i > 0 && i < row.length && hi - lo < 3;
      for (const z of both ? [(lo + hi) / 2] : [lo && lo - 0.35, hi && hi + 0.35].filter(Boolean)) {
        const q = hash(z, s * 7.7);
        rod(s, z, FLAG.y);
        snow(heap(both ? 2.8 + q * 1.4 : 2, 0.95, 0.3 + 0.24 * hash(z, 3), z), s * (EDGE - 0.4), z + (q - 0.5) * 0.5, ry);
      }
    }
  }
  for (const h of homes) {
    if (h.k !== 1 && h.k !== 3) continue;
    // 門和窗中間那一段牆：一側放長椅，另一側積雪
    const e = hash(h.z, h.k) < 0.5 ? -1 : 1,
      u = h.k === 1 ? 2.86 : 2.6,
      w = h.k === 1 ? 1.62 : 1.4,
      [x, z] = spot(h, e * u, 0.56);
    benches.push([x, z]);
    const part = (a, b, c, du, y, dn, color) => {
      const [X, Z] = spot(h, e * u + du, 0.56 + dn);
      k.box(a, b, c, X, y, Z, h.ry, 0, color);
    };
    for (const dn of [-0.145, 0, 0.145]) part(w, 0.045, 0.13, 0, 0.42, dn, WOOD);
    for (const t of [-1, 1]) {
      part(0.07, 0.42, 0.4, t * (w / 2 - 0.16), 0, 0, STEEL);
      part(0.16, 0.05, 0.48, t * (w / 2 - 0.16), 0, 0, STEEL);
    }
    part(w - 0.3, 0.05, 0.05, 0, 0.16, 0, STEEL);
    // 椅面積雪，留一頭是乾淨的，像剛有人坐過
    const [sx, sz] = spot(h, e * u - w * 0.16, 0.56);
    snow(heap(w * 0.62, 0.46, 0.13, h.z, false, true), sx, sz, h.ry, 0.455);
    const [gx, gz] = spot(h, -e * u, 0.04);
    snow(heap(2.1, 0.95, 0.24 + 0.16 * hash(h.z, 5), h.z + 2), gx, gz, h.ry);
  }
  for (const [x, z] of lamps) snow(heap(1.5, 1.4, 0.13, z, false), x, z, hash(z) * PI);
  for (const [z, y] of girders)
    for (const x of [-2.75, 2.75]) {
      k.box(FLAG.w + 0.16, 0.05, 0.05, x, y - 0.42, z, 0, 0, STEEL);
      for (const e of [-0.36, 0.36]) k.box(0.03, 0.42, 0.03, x + e, y - 0.4, z, 0, 0, STEEL);
      flags.push(at(x, y - 0.43, z));
    }

  yield;
  put(k.mesh(mats.seeThrough(mats.prop({ glow, snow: true })), 'street-props'));
  yield;
  const cloth = mats.prop({
      map: flagCloth(), side: THREE.DoubleSide, alphaTest: 0.5, roughness: 1, tag: 'flag',
      code: 'vec3 dye = diffuseColor.rgb; diffuseColor.rgb *= .7; totalEmissiveRadiance += dye * (.1 + vec3(.5, .8, 1.15) * vNear.x + vec3(1.08, .56, .86) * vNear.y);',
    }),
    old = cloth.onBeforeCompile;
  // 沒有風：布垂著，自己有摺痕，下緣慢慢晃
  cloth.onBeforeCompile = (q, r) => {
    old.call(cloth, q, r);
    q.vertexShader = q.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uT; attribute vec2 aNear; varying vec2 vNear;')
      .replace(
        '#include <beginnormal_vertex>',
        `float seed = instanceMatrix[3].x * .7 + instanceMatrix[3].z * 1.3, hang = -position.y / ${FLAG.h.toFixed(1)}, fold = position.x * 9.5 + seed + hang * 1.2, sway = sin(uT * .55 + seed - hang * 1.6) * .045;
vNear = aNear * mix(.8, 1.3, hang); vec3 objectNormal = normalize(vec3(-cos(fold) * .5 * hang, -sway * 1.4, 1.));`,
      )
      .replace(
        '#include <begin_vertex>',
        'vec3 transformed = vec3(position.x * (1. - .07 * hang), position.y, sin(fold) * .055 * hang + sway * hang * hang * 2.4);',
      );
    q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vNear;');
  };
  const g = new THREE.PlaneGeometry(FLAG.w, FLAG.h, 6, 9).translate(0, -FLAG.h / 2, 0),
    near = flags.flatMap(({ elements: e }) =>
      lights.reduce(
        ([a, b], [x, y, z, cold, pink]) => {
          const d = 1 / ((e[12] - x) ** 2 + (e[13] - 1.6 - y) ** 2 + (e[14] - z) ** 2 + 1.2);
          return [a + cold * d, b + pink * d];
        },
        [0, 0],
      ),
    );
  g.setAttribute('aNear', new THREE.InstancedBufferAttribute(new Float32Array(near), 2));
  const o = put(instances(g, mats.seeThrough(cloth), flags, 'street-flags'));
  o.frustumCulled = false;
  return { benches };
});
