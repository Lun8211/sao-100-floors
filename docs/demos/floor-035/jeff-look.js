// 老傑夫的年紀感：白髮、短鬍子、駝背。只改這一頁載入的那一份模型，不動共用檔。
import * as THREE from 'three';

const smooth = (a, b, x) => {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const LAYERS = 24,
  EYE = { x: 0.036, y: 1.545 };

// 以下座標都是公尺：腳底 0、身高 1.74、面向 +z。
export function ageJeff(jeff) {
  let mesh;
  jeff.group.updateWorldMatrix(true, true);
  jeff.group.traverse((o) => {
    if (o.isSkinnedMesh && !mesh) mesh = o;
  });
  const g = (mesh.geometry = mesh.geometry.clone()),
    P = g.attributes.position,
    N = g.attributes.normal,
    toBody = jeff.group.matrixWorld.clone().invert().multiply(mesh.matrixWorld),
    toMesh = toBody.clone().invert(),
    p = new THREE.Vector3(),
    n = new THREE.Vector3(),
    body = [],
    zone = new Float32Array(P.count),
    eye = new Float32Array(P.count * 2).fill(9);
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i).applyMatrix4(toBody);
    body.push(p.clone());
    // 帽子以下、臉以外的頭部，才可能是頭髮
    const face = smooth(0.02, 0.05, p.z) * (1 - smooth(1.53, 1.56, p.y)) * (1 - smooth(0.07, 0.085, Math.abs(p.x)));
    zone[i] = smooth(1.41, 1.44, p.y) * (1 - smooth(1.6, 1.612, p.y)) * (1 - face);
    // 眼睛縮小：把眼睛附近的面往眼睛中心收，上下收得比左右多，像瞇著眼
    if (p.z > 0.08) {
      const ex = p.x - Math.sign(p.x) * EYE.x,
        ey = p.y - EYE.y,
        k = (1 - smooth(1, 1.55, Math.hypot(ex / 0.024, ey / 0.015))) * (1 - smooth(0.142, 0.15, p.z));
      eye[i * 2] = ex / 0.024;
      eye[i * 2 + 1] = ey / 0.015;
      p.x -= ex * k * 0.36;
      p.y -= ey * k * 0.5;
    }
    // 上背往後鼓
    const back = Math.exp(-(((p.y - 1.3) / 0.12) ** 2) - (p.x / 0.15) ** 2) * (1 - smooth(-0.03, 0.03, p.z));
    p.z -= back * 0.055;
    p.applyMatrix4(toMesh);
    P.setXYZ(i, p.x, p.y, p.z);
  }
  g.setAttribute('hairZone', new THREE.BufferAttribute(zone, 1));
  g.setAttribute('eyeAt', new THREE.BufferAttribute(eye, 2));
  g.computeBoundingSphere();
  const skin = mesh.material;
  skin.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float hairZone;\nattribute vec2 eyeAt;\nvarying float vHair;\nvarying vec2 vEye;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHair = hairZone;\nvEye = eyeAt;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vHair;\nvarying vec2 vEye;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
      {
        vec3 c = diffuseColor.rgb;
        float top = max(c.r, max(c.g, c.b)), sat = (top - min(c.r, min(c.g, c.b))) / max(top, 0.001);
        float brown = smoothstep(0.3, 0.42, sat) * smoothstep(1.05, 1.2, c.g / max(c.b, 0.001));
        float light = pow(dot(c, vec3(0.3, 0.55, 0.15)), 0.75);
        diffuseColor.rgb = mix(c, vec3(0.86, 0.83, 0.79) * min(1.0, 0.1 + light * 1.55), vHair * brown);
        // 眼眶淡成膚色，只留中間的眼睛；眼珠去掉紅色
        float d = length(vEye);
        float ring = smoothstep(0.55, 0.95, d) * (1.0 - smoothstep(1.7, 2.1, d)) * (1.0 - brown * vHair);
        diffuseColor.rgb = mix(diffuseColor.rgb, max(diffuseColor.rgb, vec3(0.66, 0.44, 0.35)), ring * 0.85);
        float iris = 1.0 - smoothstep(0.7, 1.0, d);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))) * vec3(1.05, 1.0, 0.92), iris * 0.8);
      }`,
      );
  };
  skin.customProgramCacheKey = () => 'f035-jeff';
  skin.needsUpdate = true;
  mesh.add(beard());
  return jeff;

  // 鬍子：取下巴、臉頰下緣、上唇的面，一層層往外疊成短毛，跟著同一副骨架動。
  function beard() {
    const index = g.index ? [...g.index.array] : body.map((_, i) => i),
      grow = body.map((q) => {
        // 嘴在 1.48、下巴底在 1.445；領子比臉低也比臉靠後，用高度和前後位置分開
        const x = Math.abs(q.x),
          under = 1.443 + Math.max(0, x - 0.04) * 0.5,
          front = 0.108 - Math.max(0, x - 0.03) * 1.25;
        if (q.y < under || q.z < front || q.y > 1.53 || x > 0.1) return 0;
        const jaw = 1.473 + smooth(0.025, 0.09, x) * 0.045, // 越往兩側，鬍子上緣越高
          chin = 1 - smooth(jaw - 0.008, jaw + 0.004, q.y),
          lip = smooth(1.482, 1.486, q.y) * (1 - smooth(1.494, 1.5, q.y)) * (1 - smooth(0.03, 0.042, x)) * 0.7;
        return Math.max(chin, lip);
      }),
      pos = [],
      nor = [],
      root = [],
      layer = [],
      si = [],
      sw = [],
      SI = g.attributes.skinIndex,
      SW = g.attributes.skinWeight,
      normalMatrix = new THREE.Matrix3().getNormalMatrix(toBody);
    for (let f = 0; f < index.length; f += 3) {
      const tri = [index[f], index[f + 1], index[f + 2]];
      if (tri.every((i) => grow[i] <= 0.02)) continue;
      for (let k = 1; k <= LAYERS; k++)
        for (const i of tri) {
          const t = k / LAYERS,
            q = body[i],
            low = 1 - smooth(1.45, 1.485, q.y),
            long = grow[i] * (0.01 + low * 0.02);
          n.fromBufferAttribute(N, i).applyMatrix3(normalMatrix).normalize();
          p.copy(q).addScaledVector(n, long * t * 0.75);
          p.y -= long * t * t * 1.5;
          p.z += long * t * 0.35;
          p.applyMatrix4(toMesh);
          pos.push(p.x, p.y, p.z);
          nor.push(N.getX(i), N.getY(i), N.getZ(i));
          root.push(q.x, q.y, q.z);
          layer.push(t, grow[i]);
          for (let c = 0; c < 4; c++) {
            si.push(SI.getComponent(i, c));
            sw.push(SW.getComponent(i, c));
          }
        }
    }
    const h = new THREE.BufferGeometry();
    h.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    h.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    h.setAttribute('root', new THREE.Float32BufferAttribute(root, 3));
    h.setAttribute('layer', new THREE.Float32BufferAttribute(layer, 2));
    h.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    h.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    const m = new THREE.MeshStandardMaterial({ color: '#b4b2ae', roughness: 0.95, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute vec3 root;\nattribute vec2 layer;\nvarying vec3 vRoot;\nvarying vec2 vLayer;',
        )
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoot = root;\nvLayer = layer;');
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vRoot;
          varying vec2 vLayer;
          float speck(vec3 q) { return fract(sin(dot(q, vec3(127.1, 311.7, 74.7))) * 43758.5453); }`,
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          vec3 q = vRoot * vec3(520.0, 60.0, 520.0);
          float hair = speck(floor(q)), clump = speck(floor(vRoot * vec3(110.0, 20.0, 110.0)) + 7.0);
          float reach = (0.55 + hair * 0.45) * (0.75 + clump * 0.25) * smoothstep(0.02, 0.5, vLayer.y);
          if (vLayer.x > reach) discard;
          diffuseColor.rgb *= (0.4 + 0.6 * vLayer.x) * (0.72 + hair * 0.4);`,
        );
    };
    m.customProgramCacheKey = () => 'f035-jeff-beard';
    const b = new THREE.SkinnedMesh(h, m);
    b.bind(mesh.skeleton, mesh.bindMatrix);
    b.frustumCulled = false;
    b.name = 'beard';
    return b;
  }
}

// 駝背：上身前傾、頭往前伸再抬起來看人，手臂仍然自然垂下。每幀在 updatePose 之後呼叫。
export function stoop({ bones }) {
  const head = bones.head,
    neck = (head.userData.neck ??= head.position.clone());
  bones.spine.rotation.x += 0.3;
  head.position.set(neck.x, neck.y * 0.9, neck.z + neck.y * 0.13);
  head.rotation.x -= 0.24;
  bones.leftArm.rotation.x -= 0.3;
  bones.rightArm.rotation.x -= 0.3;
}
