// 一次畫完很多人：同一種樣子（models/raiders.mjs）只畫一次，動作由顯示卡自己從動作表（models/raid-moves.mjs）查。
// 這裡只管「第幾個人站在哪裡、在做哪一段動作的第幾秒」，不知道規則。換動作時兩段漸漸混在一起，不會跳。
import * as THREE from 'three';
import { bakeMoves } from '../../models/raid-moves.mjs';
import { buildRaider, KINDS } from '../../models/raiders.mjs';
import { clamp, min, smooth } from '../../core/math.mjs';

// 動作表算一次就好：再進庭院、換地圖回來都用同一份
let moves = null;
const lookup = () => (moves ??= bakeMoves());

// 頂點：從圖上讀出跟著的兩根骨頭，再把人轉向、放到地上
const HEAD = `attribute vec3 aK, aB; attribute float aV; attribute vec4 iP, iM, iC, iH; uniform sampler2D uMoves; uniform vec2 uGrid; varying vec2 vKind; varying float vHere;
    mat4 boneAt(float b, float row){ float s = 1. / uGrid.x, x = (b * 3. + .5) * s, y = (row + .5) / uGrid.y; vec4 p = texture2D(uMoves, vec2(x, y)), q = texture2D(uMoves, vec2(x + s, y)), r = texture2D(uMoves, vec2(x + 2. * s, y)); return mat4(p.x, q.x, r.x, 0., p.y, q.y, r.y, 0., p.z, q.z, r.z, 0., p.w, q.w, r.w, 1.); }
    mat4 limb(float row){ return boneAt(aB.x, row) * aB.z + boneAt(aB.y, row) * (1. - aB.z); }
    vec3 spin(vec3 v){ float c = cos(iP.w), s = sin(iP.w); return vec3(v.x * c + v.z * s, v.y, v.z * c - v.x * s); }`;

function cloth(env, U) {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true, metalness: 1, roughness: 0.6, envMap: env, envMapIntensity: 0.85, side: THREE.DoubleSide,
  });
  m.onBeforeCompile = q => {
    Object.assign(q.uniforms, U);
    q.vertexShader = q.vertexShader
      .replace('#include <common>', '#include <common>\n' + HEAD)
      // 染色：1 小隊的布、2 頭髮、3 膚色
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>
        vKind = vec2(aK.x, aK.z); vHere = iH.w; vColor.rgb *= aK.y < .5 ? vec3(1.) : aK.y < 1.5 ? iC.rgb : aK.y < 2.5 ? iH.rgb : vec3(.76, .5, .37) * (.86 + .28 * fract(iC.r * 37. + iH.g * 11.));`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        'mat4 body = limb(iM.y); if (iM.z < .999) body = limb(iM.x) * (1. - iM.z) + body * iM.z;\nvec3 objectNormal = spin(mat3(body) * normal);',
      )
      // 不是這個人的那一種頭：縮成一點，等於沒有畫
      .replace(
        '#include <begin_vertex>',
        'vec3 transformed = aV > .5 && abs(aV - iC.w) > .5 ? vec3(0.) : spin((body * vec4(position, 1.)).xyz * iM.w); transformed += iP.xyz;',
      );
    q.fragmentShader = q.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vKind; varying float vHere;')
      // 擋在鏡頭與玩家之間的人：一格一格的網點淡掉
      .replace(
        '#include <map_fragment>',
        '#include <map_fragment>\nif (vHere < .99 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))) > vHere) discard;',
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vKind.y;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vKind.x * .82;')
      // 側緣一道冷光、暗處提亮一點：和其他人同一種處理（armour-kit.mjs 的 uRim、uLift），夜裡才看得出輪廓
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n{ float rim = pow(1. - abs(dot(normal, normalize(vViewPosition))), 3.); totalEmissiveRadiance += vec3(.2, .27, .33) * rim * .5 + diffuseColor.rgb * .06; }',
      );
  };
  m.customProgramCacheKey = () => 'crowd';
  return m;
}

// 腳下的影子：一片一片圓的暗，一次畫完
function shades(n) {
  const g = new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2),
    m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader:
        'varying vec2 v; void main(){ v = position.xz / .75; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec2 v; void main(){ float r = length(v); gl_FragColor = vec4(0., .005, .015, .5 * smoothstep(1., .12, r)); }',
    }),
    q = new THREE.InstancedMesh(g, m, n);
  q.name = 'raid-shade';
  q.renderOrder = -1;
  q.frustumCulled = false;
  q.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return q;
}

// men：[{ kind, dye 布的顏色, hair 髮色, head 哪一種頭, tall 身高倍率 }]
export function createCrowd({ root, env, men }) {
  const M = lookup(),
    U = { uMoves: { value: M.texture }, uGrid: { value: new THREE.Vector2(M.width, M.rows) } },
    material = cloth(env, U),
    col = new THREE.Color(),
    groups = {},
    list = men.map((m, i) => ({
      i,
      kind: m.kind,
      at: 0,
      x: 0, y: 0, z: 0, f: 0, here: 1, tall: m.tall ?? 1,
      // 現在這一段、它的第幾秒、快慢；prev 是上一段停在第幾列，blend 是換了幾成
      clip: 'hold', t: i * 0.37, rate: 1, prev: 0, blend: 1, fade: 0.2, row: 0,
    }));
  for (const kind of KINDS) {
    const own = list.filter(m => m.kind === kind);
    if (!own.length) continue;
    const src = buildRaider(kind),
      g = new THREE.InstancedBufferGeometry();
    for (const n in src.attributes) g.setAttribute(n, src.attributes[n]);
    g.setIndex(src.index);
    g.instanceCount = own.length;
    const inst = (name, dyn) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(own.length * 4), 4);
      if (dyn) a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    };
    const q = { kind, own, iP: inst('iP', true), iM: inst('iM', true), iC: inst('iC'), iH: inst('iH', true) };
    own.forEach((m, k) => {
      m.at = k;
      const o = men[m.i];
      col.set(o.dye);
      q.iC.setXYZW(k, col.r, col.g, col.b, o.head ?? 1);
      col.set(o.hair);
      q.iH.setXYZW(k, col.r, col.g, col.b, 1);
    });
    q.mesh = new THREE.Mesh(g, material);
    q.mesh.name = 'raid-' + kind;
    q.mesh.frustumCulled = false;
    root.add(q.mesh);
    groups[kind] = q;
  }
  const blobs = shades(list.length),
    m4 = new THREE.Matrix4();
  root.add(blobs);
  const rowOf = m => {
    const c = M.at[m.kind][m.clip];
    let k = m.t / c.sec;
    k = c.loop ? k - Math.floor(k) : clamp(k);
    return c.from + k * (c.n - 1);
  };
  return {
    list,
    moves: M.at,
    table: M, // 給不開瀏覽器的檢查工具用
    meshes: Object.values(groups).map(q => q.mesh),
    // 換一段動作。已經在做的就不重來，除非 again。from：從第幾秒開始；back：倒著做（起身就是倒下倒著放）
    play(m, clip, { fade = 0.2, from = null, rate = 1, again = false } = {}) {
      m.rate = rate;
      if (m.clip === clip && !again) return;
      const c = M.at[m.kind][clip];
      m.prev = m.row;
      m.blend = 0;
      m.fade = fade;
      m.clip = clip;
      m.t = from ?? (c.loop ? (m.i * 0.618 * c.sec) % c.sec : rate < 0 ? c.sec : 0);
    },
    // 每個人都擺好之後呼叫一次
    update(dt) {
      for (const m of list) {
        const q = groups[m.kind];
        m.t += dt * m.rate;
        m.blend = min(1, m.blend + dt / m.fade);
        m.row = rowOf(m);
        q.iP.setXYZW(m.at, m.x, m.y, m.z, m.f);
        q.iM.setXYZW(m.at, m.prev, m.row, smooth(m.blend), m.tall);
        q.iH.setW(m.at, m.here);
        // 沉進地裡或淡掉的人，影子也收掉
        const k = m.y < -0.3 ? 0 : m.here * (m.clip === 'sleep' ? 1.15 : 1);
        blobs.setMatrixAt(m.i, m4.makeScale(k, 1, k).setPosition(m.x, 0.014, m.z));
      }
      for (const k in groups) for (const a of ['iP', 'iM', 'iH']) groups[k][a].needsUpdate = true;
      blobs.instanceMatrix.needsUpdate = true;
    },
    // 這個人的胸口在哪裡（光從這裡流向樁）
    chest(m, v) {
      const c = M.at[m.kind],
        low = m.clip === 'sleep' ? 0.62 : m.clip === 'fall' ? 1.2 - 0.6 * min(1, m.t / c.fall.sec) : 1.2;
      return v.set(m.x, m.y + low, m.z);
    },
    show(on) {
      for (const k in groups) groups[k].mesh.visible = on;
      blobs.visible = on;
    },
    dispose() {
      for (const k in groups) {
        groups[k].mesh.removeFromParent();
        groups[k].mesh.geometry.dispose();
      }
      blobs.removeFromParent();
      blobs.geometry.dispose();
      blobs.material.dispose();
      blobs.dispose();
      material.dispose();
      M.texture.dispose(); // 只是把顯示卡上的那一份還回去，下次用到會再送
    },
  };
}
