// 團長的雙翼：一對由夜色的櫻花瓣疊成的翼（floors/floor-093/boss.md §10「雙翼」）。
// 翼骨是一條彎彎的花枝，沿枝開著五瓣的櫻花；每一根長羽是一串花瓣，越往尾端越鬆，最後幾片散開。
// 換掉正式 Demo 的那一對（一片一片的長刀）。張開、合攏、上抬照舊由姿勢決定，介面相同：feathers、twigs、glow、layout()。
import * as THREE from 'three';
import { sin, cos, PI, min, max, pow, mix, clamp, smooth, lehmer } from '../core/math.mjs';
import { PETAL_EDGE } from '../core/petal-shape.mjs';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// 每側：外層長羽、中層、內層的短花瓣、枝上的花
export const COUNT = { out: 9, mid: 12, inn: 22, bloom: 21 };
const TONE = {
  deep: '#16111e', // 花瓣根部
  night: '#33243f', // 夜色的花瓣
  rose: '#8a4f68', // 剛開始褪色
  pale: '#e3b3c2', // 快要離開翼面的淡粉，和她的頭髮同一個色系
  aurora: '#5fb8a8',
  violet: '#8778b5',
  bark: '#33272c',
  ember: '#1d3d3a', // 翼骨裡透出來的光，很暗
};

/* ---------- 一片櫻花瓣 ---------- */
// 幾何只是一小塊彎起來的方片（八個三角形），花瓣的輪廓由著色器裁：根部窄、頂端圓、中間一個缺口，再近看都沒有折角。
// 寬高都以長度 1 為準，正面朝 +z，兩邊往前翹成淺淺的一瓢，頂端往後捲一點
const GX = [-0.45, 0, 0.45],
  GY = [0, 0.5, 1.03];
const lift = (x, y, cup) => cup * (0.9 * (x / 0.4) ** 2 * smooth(y * 1.6) - 0.28 * sin(min(1, y) * PI)) - 0.1 * cup * pow(y, 3);

// 收集花瓣，最後做成一份幾何
class Petals {
  constructor() {
    Object.assign(this, { P: [], N: [], U: [], A: [], I: [] });
  }
  // m：放在哪裡、朝哪裡、多大；along：在這一根羽的哪裡（0 根、1 尾）；seed：每一片自己的亂數
  add(m, along, seed, cup = 0.24) {
    const { P, N, U, A, I } = this,
      base = P.length / 3,
      p = V(),
      n = V(),
      nm = new THREE.Matrix3().getNormalMatrix(m),
      e = 0.03;
    for (const y of GY)
      for (const x of GX) {
        p.set(x, y, lift(x, y, cup)).applyMatrix4(m);
        n.set(-(lift(x + e, y, cup) - lift(x - e, y, cup)) / (2 * e), -(lift(x, y + e, cup) - lift(x, y - e, cup)) / (2 * e), 1).applyMatrix3(nm).normalize();
        P.push(p.x, p.y, p.z);
        N.push(n.x, n.y, n.z);
        U.push(x, y);
        A.push(along, seed);
      }
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 2; i++) {
        const a = base + j * 3 + i;
        // 兩邊的對角線往中間收，翹起來才對稱
        if (i) I.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
        else I.push(a, a + 1, a + 4, a, a + 4, a + 3);
      }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2));
    g.setAttribute('aPetal', new THREE.Float32BufferAttribute(this.A, 2));
    g.setIndex(this.I);
    return g;
  }
}
const place = (x, y, z, turn, tilt, roll, size) =>
  new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, roll, turn, 'ZYX')), V(size, size, size));

// 一根羽：長 1，沿 +y。rows 排花瓣，每排左右各一片；wide 最寬處的花瓣多大；loose 尾端散開幾片，far 散到多遠
function plume(rnd, { rows, wide, spread, loose, far = 1, body = 0.78 }) {
  const S = new Petals(),
    r = v => (rnd() - 0.5) * 2 * v;
  for (let i = 0; i < rows; i++) {
    const a = i / (rows - 1),
      y = 0.02 + a * (body - 0.06),
      // 從根部長大，過了一半再慢慢變小
      size = wide * mix(0.66, 1, smooth(a * 2.6)) * mix(1, 0.56, smooth((a - 0.35) / 0.65)),
      open = spread * mix(0.7, 1.05, a);
    for (const s of [-1, 1]) S.add(place(s * 0.006 + r(0.006), y + r(0.012), 0.022 * (1 - a) + s * 0.004 + r(0.003), -s * open + r(0.12), r(0.1) - 0.1, s * 0.34 + r(0.2), size * (1 + r(0.1))), a * 0.72, rnd());
    // 中間壓一片，遮住左右兩片的接縫
    if (i % 2 === 0) S.add(place(r(0.01), y + 0.02, 0.03 * (1 - a) + 0.012, r(0.14), -0.06, r(0.25), size * 0.94), a * 0.72, rnd());
  }
  // 尾端：一片接一片，離得越來越開，像正要飄走
  for (let i = 0; i < loose; i++) {
    const a = (i + 1) / loose;
    S.add(place(r(0.012) + (i % 2 ? 0.03 : -0.026) * (0.5 + a), mix(body, far, pow(a, 1.15)), r(0.03), r(0.5) + (i % 2 ? -0.4 : 0.34), r(0.4), r(0.8), wide * mix(0.58, 0.34, a)), 0.8 + 0.2 * a, rnd());
  }
  return S.build();
}
// 五瓣的花，直徑約 1.8
function bloom(rnd) {
  const S = new Petals();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2,
      m = place(0, 0, 0, -a, 0.36 + (rnd() - 0.5) * 0.16, (rnd() - 0.5) * 0.24, 0.9);
    m.premultiply(new THREE.Matrix4().makeTranslation(sin(a) * 0.03, cos(a) * 0.03, 0));
    S.add(m, 0.5, rnd(), 0.3);
  }
  return S.build();
}

/* ---------- 花瓣的材質 ---------- */
// 夜色的花瓣：根部近黑，越往尾端越褪成淡粉（花瓣離開翼面就把光放掉，變回原本的顏色）。
// 光從花瓣根部透出來，往邊緣散掉，越後面的階段越亮。沒有銳利的亮線
function petalMaterial(env, U) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.78, metalness: 0, envMap: env, envMapIntensity: 0.3, side: THREE.DoubleSide, alphaToCoverage: true });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 aPetal; attribute vec3 aHow; uniform float uT; varying vec2 vP; varying vec3 vHow; varying vec2 vPetal;',
      )
      // aHow：左右（±1）、1 是最外側帶紫的三根、2 是枝上的花、這一根的亂數。整根往外彎，尾端自己輕輕晃
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vP = uv; vHow = aHow; vPetal = aPetal;
        if (aHow.y < 1.5) {
          float along = aPetal.x, ph = aPetal.y * 6.283 + aHow.z * 9.;
          transformed.x += aHow.x * .16 * transformed.y * transformed.y;
          transformed += normal * (sin(uT * 1.9 + ph + along * 4.) * .011 * uv.y * uv.y * (.3 + along));
          transformed.xz += vec2(sin(uT * 1.15 + aHow.z * 6. + along * 2.4), cos(uT * .9 + aHow.z * 11. + along * 2.)) * .014 * along * along;
        }`,
      )
      // 她壓低身體、翼收攏時，拖到地上的花瓣貼著地面，不穿過去
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 onFloor = modelMatrix * instanceMatrix * vec4(transformed, 1.); float low = .03 + .03 * aPetal.y;
        if (onFloor.y < low) { onFloor.y = low + (onFloor.y - low) * .04; mvPosition = viewMatrix * onFloor; gl_Position = projectionMatrix * mvPosition; }`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uGlow, uBlush, uGrow; uniform vec3 uDeep, uNight, uRose, uPale, uTeal, uViolet; varying vec2 vP; varying vec3 vHow; varying vec2 vPetal;
        ${PETAL_EDGE}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // 還沒開到的地方：從枝上往外一片一片開出來，枝上的花最後開
        if (mix(vPetal.x, .6 + .4 * fract(vHow.z * 7.), step(1.5, vHow.y)) > uGrow * 1.02) discard;
        float edge = petalEdge(vP), soft = max(fwidth(edge), 1e-4);
        diffuseColor.a = smoothstep(soft * .5, -soft * .5, edge); if (diffuseColor.a < .04) discard;
        float rim = smoothstep(-.62, 0., edge), tipY = smoothstep(.55, 1., vP.y), flower = step(1.5, vHow.y), outer = step(.5, vHow.y) * (1. - flower);
        float pick = fract(sin(vPetal.y * 91.7 + vHow.z * 37.) * 4375.5);
        // 從花瓣根部往外的細脈
        float vein = .5 + .5 * sin(vP.x * 15. / (.3 + vP.y) + pick * 6.);
        vec3 body = mix(uDeep, uNight, smoothstep(0., .7, vP.y)) * (.8 + .45 * pick) * (.93 + .12 * vein);
        // 褪色：沿著整根羽往尾端、在每一片上往邊緣
        float fade = clamp((smoothstep(.1, 1., vPetal.x) * .85 + (rim * .42 + tipY * .3) * (.35 + .65 * pick) + flower * .55) * uBlush, 0., 1.);
        vec3 pink = mix(uRose, uPale, smoothstep(.45, 1., fade)) * (.86 + .28 * pick) * (.95 + .08 * vein);
        diffuseColor.rgb = mix(body, pink, fade);
        diffuseColor.rgb = mix(diffuseColor.rgb, uViolet, outer * smoothstep(.5, 1., vPetal.x) * .4);
        // 花心顏色深一點
        diffuseColor.rgb *= mix(1., mix(.42, 1., smoothstep(.02, .42, vP.y)), flower);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float core = exp(-vP.x * vP.x * 26.) * smoothstep(.75, .05, vP.y);
        vec3 lit = mix(uTeal, uViolet, clamp(outer * smoothstep(.45, 1., vPetal.x) + vPetal.x * .2, 0., 1.));
        // 根部是極光青，到了邊緣換成珍珠般的淡粉：全用青色的話，越亮的時候花瓣越像葉子
        vec3 pearl = mix(lit, uPale * 1.1, .72);
        totalEmissiveRadiance += (lit * core * (.12 + .05 * uGlow) + pearl * rim * (.05 + .07 * uGlow)) * uGlow * (.6 + .8 * pick) * (1. - .6 * flower);
        // 夜裡也看得出是粉的：褪色的地方自己帶一點點亮
        totalEmissiveRadiance += pink * fade * fade * (.1 + .16 * uGlow);`,
      );
  };
  m.customProgramCacheKey = () => 'captain-petal';
  return m;
}

/* ---------- 翼骨：一條彎的花枝 ---------- */
function branch() {
  const nu = 7,
    nv = 2,
    P = [],
    I = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = (i / nu) * PI * 2 + (j / nv) * 1.1,
        r = 1 + 0.16 * cos(a * 3);
      P.push(cos(a) * r, j / nv, sin(a) * r);
      if (j < nv) {
        const q = j * nu + i,
          n = j * nu + ((i + 1) % nu);
        I.push(q, q + nu, n, n, q + nu, n + nu);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
const BONES = 9; // 每側幾節，接起來才彎得圓

// 從胸口算（骨頭 Chest 的座標）：肩、腕、翼尖三個關節在哪裡。open 張開、fold 收在背後
const REACH = {
  open: [[0.38, 0.38, -0.2], [0.84, 0.62, -0.17], [1.2, 0.58, -0.1]],
  fold: [[0.13, 0.13, -0.07], [0.18, 0.0, -0.1], [0.15, -0.14, -0.11]],
};

// cap：團長的人形；low：手機。blush：往尾端褪得多粉（0.5 夜色濃、1.25 櫻色濃；層主 2026-12-28 選 0.85）
export function petalWings(cap, env, { low = false, blush = 0.85 } = {}) {
  const old = cap.wings,
    rnd = lehmer(93093),
    tone = k => ({ value: new THREE.Color(TONE[k]) }),
    U = { uT: { value: 0 }, uGlow: old.glow, uGrow: { value: 1 }, uBlush: { value: blush }, uDeep: tone('deep'), uNight: tone('night'), uRose: tone('rose'), uPale: tone('pale'), uTeal: tone('aurora'), uViolet: tone('violet') },
    mat = petalMaterial(env, U),
    feathers = new THREE.Group(),
    // 每一種羽一次畫完，左右兩側放在同一個裡面
    make = (g, per, name) => {
      const m = new THREE.InstancedMesh(g, mat, per * 2),
        how = new Float32Array(per * 6);
      for (let i = 0; i < per * 2; i++) how.set([i < per ? 1 : -1, 0, rnd()], i * 3);
      g.setAttribute('aHow', new THREE.InstancedBufferAttribute(how, 3));
      m.name = 'wing.' + name;
      m.frustumCulled = false;
      m.userData.per = per;
      feathers.add(m);
      return m;
    },
    out = make(plume(rnd, { rows: low ? 6 : 8, wide: 0.2, spread: 0.46, loose: low ? 4 : 6, far: 1.16, body: 0.8 }), COUNT.out, 'out'),
    mid = make(plume(rnd, { rows: low ? 4 : 5, wide: 0.3, spread: 0.5, loose: 3, far: 1.08 }), COUNT.mid, 'mid'),
    inn = make(plume(rnd, { rows: low ? 2 : 3, wide: 0.54, spread: 0.5, loose: 0 }), COUNT.inn, 'inn'),
    flowers = make(bloom(rnd), COUNT.bloom, 'bloom');
  for (let i = 0; i < COUNT.bloom * 2; i++) flowers.geometry.attributes.aHow.setY(i, 2);
  // 最外側三根的尾端帶淡紫
  for (const s of [0, 1]) for (let i = 0; i < 3; i++) out.geometry.attributes.aHow.setY(s * COUNT.out + i, 1);
  const twigs = new THREE.InstancedMesh(
    branch(),
    new THREE.MeshStandardMaterial({ color: TONE.bark, roughness: 0.9, emissive: TONE.ember, emissiveIntensity: 0.05, envMap: env, envMapIntensity: 0.4 }),
    BONES * 2,
  );
  twigs.frustumCulled = false;
  twigs.name = 'wing.twigs';

  // 每一根羽自己的小差異：角度、前後、長短
  const jit = Array.from({ length: COUNT.out + COUNT.mid + COUNT.inn + COUNT.bloom }, () => [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5, rnd()]),
    K = [V(), V(), V(), V()],
    B = new THREE.Matrix4(),
    [p, q, X, Y, Z, N, dir] = [V(), V(), V(), V(), V(), V(), V()],
    turn = new THREE.Quaternion(),
    eu = new THREE.Euler();
  // 沿著枝走到 a（0 背上、1 翼尖）：Catmull-Rom，關節是圓的
  const along = (a, o) => {
    const x = clamp(a) * 3,
      i = min(2, Math.floor(x)),
      t = x - i,
      [k0, k1, k2, k3] = [K[max(0, i - 1)], K[i], K[i + 1], K[min(3, i + 2)]];
    for (const c of ['x', 'y', 'z'])
      o[c] = 0.5 * (2 * k1[c] + (k2[c] - k0[c]) * t + (2 * k0[c] - 5 * k1[c] + 4 * k2[c] - k3[c]) * t * t + (3 * k1[c] - k0[c] - 3 * k2[c] + k3[c]) * t * t * t);
    return o;
  };
  // 把一份幾何放到 at：+y 朝 y、正面朝 n，粗細 w、長 len
  const put = (mesh, i, at, y, n, w, len = w) => {
    Y.copy(y);
    X.crossVectors(Y, n).normalize();
    Z.crossVectors(X, Y);
    B.makeBasis(X.multiplyScalar(w), Y.multiplyScalar(len), Z.multiplyScalar(w));
    B.setPosition(at);
    mesh.setMatrixAt(i, B);
  };
  const W = {
    feathers, twigs, glow: old.glow, blush: U.uBlush, grown: U.uGrow, count: COUNT,
    // 開了幾成：登場時花瓣從枝上往外開出來
    grow(k) {
      U.uGrow.value = k;
    },
    layout(open, wrap, raise, t) {
      const k = smooth(open);
      U.uT.value = t;
      for (const [si, s] of [[0, 1], [1, -1]]) {
        const flap = sin(t * 1.5 + si * 0.2) * 0.03 * (0.3 + k);
        turn.setFromEuler(eu.set(0, -s * wrap, s * (raise + flap), 'YXZ'));
        K[0].set(s * 0.075, 0.125, -0.115);
        for (let i = 0; i < 3; i++) {
          const a = REACH.fold[i],
            b = REACH.open[i];
          K[i + 1].set(s * mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)).applyQuaternion(turn).add(K[0]);
        }
        for (let i = 0; i < BONES; i++) {
          along(i / BONES, p);
          along((i + 1) / BONES, q);
          dir.subVectors(q, p);
          const len = dir.length();
          put(twigs, si * BONES + i, p, dir.multiplyScalar(1 / max(1e-5, len)), N.set(0, 0, 1), mix(0.03, 0.011, i / (BONES - 1)), len * 1.06);
        }
        // j：第幾根（亂數用）；a：長在枝上哪裡；g：往外的角度（0 水平往外、負的往下）；len 長度；z：前後；back：往後傾多少
        const add = (mesh, i, j, a, g, len, z, back) => {
          const r = jit[j],
            ang = g + r[0] * 0.09 + sin(t * 1.5 - a * 2 + j) * 0.014;
          along(a, p);
          dir.set(s * cos(ang) * cos(back), sin(ang) * cos(back), sin(back)).applyQuaternion(turn);
          N.set(-s * 0.12 * (1 - k), 0, 1).applyQuaternion(turn);
          p.addScaledVector(N, z + r[1] * 0.008);
          put(mesh, si * mesh.userData.per + i, p, dir, N, len * (1 + r[2] * 0.1));
        };
        let j = 0;
        for (let i = 0; i < COUNT.out; i++, j++) {
          const e = i / (COUNT.out - 1);
          add(out, i, j, 1 - e * 0.6, mix(-1.53 - e * 0.08, mix(0.86, -1.12, pow(e, 0.92)), k), mix(mix(0.82, 0.76, e), mix(1.36, 0.88, pow(e, 0.8)), k), -0.014 + i * 0.002, mix(-0.06 - e * 0.02, -0.12, k));
        }
        for (let i = 0; i < COUNT.mid; i++, j++) {
          const e = i / (COUNT.mid - 1);
          add(mid, i, j, 0.95 - e * 0.84, mix(-1.53 - e * 0.1, mix(0.36, -1.38, pow(e, 0.86)), k), mix(mix(0.76, 0.48, e), mix(0.84, 0.46, e), k), 0.016 + i * 0.0012, mix(-0.02, -0.05, k));
        }
        for (let i = 0; i < COUNT.inn; i++, j++) {
          const e = i / (COUNT.inn - 1),
            row = i % 2;
          add(inn, i, j, 0.98 - e * 0.94, mix(-1.5 + e * 0.2, mix(0.1, -1.46, pow(e, 0.82)), k), mix(0.3 + row * 0.1, mix(0.4, 0.27, e) + row * 0.09, k), 0.034 - row * 0.01, 0.02);
        }
        // 枝上的花：前後都有，越靠翼尖越小
        for (let i = 0; i < COUNT.bloom; i++, j++) {
          const r = jit[j],
            // 兩三朵開在一起
            e = (Math.floor(i / 3) + 0.5 + (i % 3) * 0.22) / (COUNT.bloom / 3),
            a = 0.14 + 0.85 * e, // 離頭遠一點，不和光環擠在一起
            up = r[0] * 0.1 + 0.025,
            front = i % 3 === 2 ? -1 : 1;
          along(a, p);
          N.set(s * (0.25 + r[1] * 0.9), 0.35 + r[2] * 0.9, front).normalize().applyQuaternion(turn);
          p.addScaledVector(N, 0.035).addScaledVector(q.set(0, 1, 0).applyQuaternion(turn), up);
          dir.set(cos(r[3] * 6.28), sin(r[3] * 6.28), 0).addScaledVector(N, -dir.dot(N)).normalize();
          put(flowers, si * COUNT.bloom + i, p, dir, N, mix(0.088, 0.058, e) * (0.8 + 0.5 * r[3]) * mix(0.8, 1, k));
        }
      }
      for (const m of [...feathers.children, twigs]) m.instanceMatrix.needsUpdate = true;
    },
  };
  // 換掉舊的：同一個物件，別的地方拿著 cap.wings 的照樣能用
  const chest = old.feathers.parent;
  for (const o of [old.feathers, old.twigs]) {
    o.removeFromParent();
    o.geometry.dispose();
    o.material.map?.dispose();
    o.material.dispose();
  }
  Object.assign(old, W);
  chest.add(feathers, twigs);
  return old;
}
