// 花海的怪物：載入模型、擺姿勢、頭頂的光標，還有倒下時碎成的多邊形。規則在 duel.js，這裡只負責畫面。
import { createAssets } from '../../shared/assets/assets.js';
import { getSmartGltfLoader } from '../../shared/models/rig-loader.js';
import { drape } from './drape.js';
import { createGroundWarn } from '../../shared/ground-warn/ground-warn.js';
import { T } from './kit.js';
import { LAYER } from './critters.js';
import { createFigure, tilt } from './figure.js';
import { bind, crown, pose } from './puppet-rig.js';
import { kinds } from './duel-plan.js';
import { bindCanggu, poseCanggu } from './canggu-rig.js';
import { bindKael, poseKael } from './kael-rig.js';
import { bindStag, poseStag } from './stag-rig.js';
import { bindFawn, poseFawn } from './fawn-rig.js';
import { bindGengjun, poseGengjun } from './gengjun-rig.js';
import { bindHornet, poseHornet } from './hornet-rig.js';
import { bindVialbug, poseVialbug } from './vialbug-rig.js';
import { bindChick, poseChick } from './chick-rig.js';
import { bindGallows, poseGallows } from './gallows-rig.js';
import { bindSerentis, poseSerentis } from './serentis-rig.js';
import { bindHound, poseHound } from './hound-rig.js';
import { bindLancer, poseLancer } from './lancer-rig.js';
import { bindTargon, poseTargon } from './targon-rig.js';
import { createGrove } from './root-scene.js';
import { createEmbers } from './embers.js';
import { createCinders, flight, hidden } from './cinders.js';
import { createKiln } from './kiln-scene.js';
import { createAlloy, soaring } from './alloy.js';
import { createRail } from './rail-scene.js';
import { createSurf, createWake } from './spray.js';
import { createTideScene } from './tide-scene.js';
import { buoyant, createTideMoves, sunken } from './tide-moves.js';
import { createQuarryScene } from './quarry-scene.js';
import { createSpireScene } from './spire-scene.js';
import { bindBonesword, bindBulwark, bindGargoyle, poseBonesword, poseBulwark, poseGargoyle } from './keep-rig.js';
import { bindAzrael, bindGorgon, bindSeraphina, poseAzrael, poseGorgon, poseSeraphina } from './crown-rig.js';
import { inHall, indoors, state as tower } from './spire-plan.js';
import { center } from './layout.js';
import { bindWren, poseWren } from './band-rig.js';
import { createTremor, lofty } from './tremor.js';
import { aloft, createRaidScene, veiled } from './raid-scene.js';
import { moonlit, pitDay } from './sky.js';
import { outline, wink } from './crater-rock.js';
import { ward } from './dust.js';
import { createStrikes } from './strikes.js';
import { grown } from './strikes-plan.js';

const { sin, cos, min, max, random, hypot, PI } = Math;
// 晃動、碎片這些東西放在走動的圖層，不寫入靜態的陰影和間接光。
export function onStage(o) {
  o.traverse((m) => {
    m.layers.set(LAYER);
    m.frustumCulled = false;
    m.castShadow = false;
    m.userData.live = m.userData.lively = true;
  });
  return o;
}

// 每種身體怎麼綁、怎麼擺。chest 是砍得到的地方離軀幹骨多高，stride 是走一公尺腳步動多少，wide 是身體多寬。
// 兵器型的照招式名稱擺姿勢，其餘照動作名稱和起手的長短。
const doll = { bind: (o, kind) => bind(kind, o), pose, chest: 0.13, stride: (v, kind) => (kind === 'puppet' ? 3.1 : 1.9), wide: 0.62 };
// 每一步都踩得地面一震的首領。
const heavies = new Set(['canggu', 'targon', 'gengjun', 'gorgon']);
const armed = (bind, pose, stride, more) => ({ bind, pose, chest: -0.02, stride: () => stride, wide: 0.62, armed: true, ...more });
const rigs = {
  canggu: armed(bindCanggu, poseCanggu, 1.25),
  kael: armed(bindKael, poseKael, 1.1, { wide: 0.95 }),
  stag: armed(bindStag, poseStag, 1.8),
  fawn: { bind: bindFawn, pose: poseFawn, chest: 0.02, stride: (v) => (v > 4.5 ? 2 : v > 1.6 ? 4.6 : min(8, 7.4 / v)), wide: 0.8 },
  gengjun: armed(bindGengjun, poseGengjun, 0.62, { wide: 0.7, chest: 0.02, sheen: 0.35 }),
  hornet: armed(bindHornet, poseHornet, 1.5, { wide: 0.7, chest: 0.04, sheen: 0.4 }),
  vialbug: { bind: bindVialbug, pose: poseVialbug, chest: 0.05, stride: () => 2.6, wide: 0.8 },
  chick: { bind: bindChick, pose: poseChick, chest: 0.3, stride: () => 4.2, wide: 0.9, flush: 0.35 },
  gallows: armed(bindGallows, poseGallows, 1.7, { wide: 0.95, chest: 0.06 }),
  serentis: armed(bindSerentis, poseSerentis, 1, { wide: 0.95, chest: 0.05, sheen: 0.35 }),
  hound: { bind: bindHound, pose: poseHound, chest: 0.05, stride: (v) => (v > 3 ? 2.1 : v > 0.1 ? min(9, 5.2 / v ** 0.5) : 0), wide: 1.1, flush: 0.35, sheen: 0.4 },
  lancer: armed(bindLancer, poseLancer, 1.15, { wide: 0.75, chest: 0.05, sheen: 0.7 }),
  targon: armed(bindTargon, poseTargon, 0.95, { wide: 0.95, chest: 0.12 }),
  bulwark: armed(bindBulwark, poseBulwark, 1.7, { wide: 0.8, chest: 0.14 }),
  bonesword: armed(bindBonesword, poseBonesword, 2, { chest: 0.14 }),
  gargoyle: armed(bindGargoyle, poseGargoyle, 1.8, { wide: 1.1, chest: 0.16, sheen: 0.6 }),
  cutter: armed(bindWren, poseWren, 2.2, { wide: 0.7, chest: 0.12 }),
  gorgon: armed(bindGorgon, poseGorgon, 1.05, { wide: 1.2, chest: 0.14 }),
  seraphina: armed(bindSeraphina, poseSeraphina, 1.3, { wide: 1, chest: 0.1, sheen: 0.4 }),
  azrael: armed(bindAzrael, poseAzrael, 1.2, { wide: 1.2, chest: 0.1, sheen: 0.6 }),
};
const rigOf = (plan) => rigs[plan.rig ?? (plan.boss ? 'canggu' : '')] ?? doll;
// 碎成多邊形。從身體表面取點，每點一片發亮的三角形，先往外迸開再往上飄散。
export function createShards(scene, count = 420) {
  const tri = new T.BufferGeometry();
  tri.setAttribute('position', new T.Float32BufferAttribute([-0.5, -0.32, 0, 0.55, -0.24, 0, 0.02, 0.6, 0], 3));
  const film = new T.MeshBasicMaterial({ transparent: true, opacity: 0.9, side: T.DoubleSide, forceSinglePass: true, depthWrite: false, toneMapped: false });
  // 礦車衝過自己濺起的火星時，貼到鏡頭前的碎片要縮掉，不然會遮住半個畫面。
  film.onBeforeCompile = (s) => (s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed*=smoothstep(.8,3.2,-(modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).z);'));
  const mesh = onStage(new T.InstancedMesh(tri, film, count)),
    bits = Array.from({ length: count }, () => ({ p: new T.Vector3(), v: new T.Vector3(), spin: new T.Vector3(), q: new T.Euler(), age: 9, life: 1, size: 0 })),
    pen = new T.Object3D(),
    spot = new T.Vector3(),
    hue = new T.Color();
  mesh.name = 'floor43_shards';
  mesh.renderOrder = 4;
  mesh.count = 0;
  mesh.setColorAt(0, hue.set(0xffffff));
  scene.add(mesh);
  let next = 0, active = false;
  const lit = [
    [0.75, 1.9, 2.6],
    [1.5, 2.3, 2.7],
    [0.35, 1.15, 2.4],
  ];
  function put(at, away, push, tints = lit, size = 1) {
    active = true;
    const b = bits[next],
      k = next;
    next = (next + 1) % count;
    b.p.copy(at);
    b.v.copy(away).multiplyScalar(push * (0.5 + random())).add({ x: random() - 0.5, y: 0.5 + random() * 0.9, z: random() - 0.5 });
    b.spin.set(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(13);
    b.q.set(random() * 6, random() * 6, random() * 6);
    b.age = 0;
    b.life = 0.7 + random() * 0.9;
    b.size = (0.05 + 0.13 * random() ** 2) * size;
    mesh.setColorAt(k, hue.setRGB(...tints[k % tints.length]));
    mesh.instanceColor.needsUpdate = true;
  }
  return {
    // meshes 是要碎掉的身體，heart 是中心。
    burst(meshes, heart, many = 150) {
      const list = meshes.filter((m) => m.visible && m.geometry.attributes.position);
      if (!list.length) return;
      for (let i = 0; i < many; i++) {
        const m = list[i % list.length],
          n = m.geometry.attributes.position.count,
          k = (random() * n) | 0;
        if (m.isSkinnedMesh) m.getVertexPosition(k, spot);
        else spot.fromBufferAttribute(m.geometry.attributes.position, k);
        m.localToWorld(spot);
        put(spot, spot.clone().sub(heart).normalize(), 1.7);
      }
    },
    // 傷口、結晶和紅線斷開時的少量碎片。
    chips(at, way, many, tints, push = 2.2) {
      for (let i = 0; i < many; i++) put(at, way.clone().add({ x: random() - 0.5, y: random() * 0.6, z: random() - 0.5 }).normalize(), push, tints, 0.55);
    },
    update(dt) {
      if (!active) return false;
      let n = 0;
      for (let k = 0; k < count; k++) {
        const b = bits[k],
          alive = (b.age += dt) < b.life;
        if (alive) {
          b.v.multiplyScalar(Math.exp(-2.6 * dt));
          b.v.y += 0.75 * dt;
          b.p.addScaledVector(b.v, dt);
          b.q.x += b.spin.x * dt;
          b.q.y += b.spin.y * dt;
          n = k + 1;
        }
        pen.position.copy(b.p);
        pen.rotation.copy(b.q);
        pen.scale.setScalar(alive ? b.size * min(1, 3 * (1 - b.age / b.life)) : 0);
        pen.updateMatrix();
        mesh.setMatrixAt(k, pen.matrix);
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      active = n > 0;
      return active;
    },
    clear() {
      for (const b of bits) b.age = 9;
      mesh.count = 0;
    },
    mesh,
  };
}

// 光標的顏色看等級差：比自己弱的是淺粉色，越強越深，強出很多時近乎黑紅。
export function threat(foe, hero) {
  const d = foe - hero;
  return d <= -8 ? '#ffb9be' : d < -3 ? '#ff7d80' : d <= 3 ? '#ff3a3f' : d < 8 ? '#c20f22' : '#7a0418';
}
const gem = new T.OctahedronGeometry(0.082, 0);
gem.scale(1, 1.75, 1);
function cursor(tint) {
  const m = onStage(new T.Mesh(gem, new T.MeshStandardMaterial({ color: tint, emissive: tint, emissiveIntensity: 0.85, roughness: 0.18, metalness: 0.1, flatShading: true, transparent: true, opacity: 0.94 })));
  m.renderOrder = 3;
  return m;
}
// 地面預警：平常是橘色，擋不住的是紅色。鳴汽谷的地本來就是橘紅色，改用淺藍和暗紅才看得清楚。
// 鳴鉚嶺滿地金黃，也一樣。
const tints = (kind, lord) => (kind === 'gorgon' ? ['#d9d2c9', '#ff2a00'] : kind === 'seraphina' ? ['#d6e4f5', '#ff2a3a'] : kind === 'azrael' ? ['#ffd700', '#c8102e'] : kind === 'gengjun' ? ['#bfe9ff', '#e3123c'] : kind === 'kael' ? ['#bfe9ff', '#5c0014'] : ['#ff7a2c', lord ? '#b82929' : '#ff2a3a']);
// 傷口：被劃開的地方留下一道發紅光的切面，過幾秒才消失。
const slit = new T.BufferGeometry();
{
  const n = 10,
    p = [],
    id = [];
  for (let i = 0; i <= n; i++) {
    const x = i / n - 0.5,
      h = 0.5 * (1 - 4 * x * x) * (i % 2 ? 1 : 0.72);
    p.push(x, h, 0, x, -h, 0);
    if (i < n) id.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
  }
  slit.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  slit.setIndex(id);
}
const gash = () => {
  const m = onStage(new T.Mesh(slit, new T.MeshBasicMaterial({ color: new T.Color(3, 0.16, 0.12), transparent: true, side: T.DoubleSide, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 })));
  m.renderOrder = 2;
  m.visible = false;
  return m;
};

// 飛針留下的紅線網。
function web(r) {
  const p = [],
    n = 9,
    line = (a, b, w) => {
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]],
        l = hypot(dx, dz) || 1,
        [nx, nz] = [(-dz / l) * w, (dx / l) * w];
      p.push(a[0] + nx, 0, a[1] + nz, a[0] - nx, 0, a[1] - nz, b[0] + nx, 0, b[1] + nz, b[0] + nx, 0, b[1] + nz, a[0] - nx, 0, a[1] - nz, b[0] - nx, 0, b[1] - nz);
    },
    at = (k, q) => [sin((k / n) * 2 * PI) * q * r * (0.9 + 0.1 * sin(k * 5)), cos((k / n) * 2 * PI) * q * r * (0.9 + 0.1 * sin(k * 5))];
  for (let k = 0; k < n; k++) {
    line([0, 0], at(k, 1), 0.012);
    for (const q of [0.36, 0.66, 0.94]) line(at(k, q), at(k + 1, q), 0.01);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  const m = onStage(new T.Mesh(g, new T.MeshBasicMaterial({ color: new T.Color(2.2, 0.1, 0.14), transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false, toneMapped: false })));
  m.renderOrder = 2;
  return m;
}

// 預警離地的高度。營地是踩平的空地，太高會蓋到腿。
const LIFT = 0.24,
  spare = new T.Color();
// 塔裡的怪物隔著樓層。不在同一層附近就不載入也不顯示。
const level43 = (q, eye) => !q.deck || (indoors(eye) && Math.abs((q.y ?? 0) - eye.y) < (q.deck === 'hall' ? 40 : 75));
// noise 是主角在水裡弄出來的聲響。
export function createFoes({ scene, sun, ground, admit, calm = false, noise = () => {}, tread = () => {} }) {
  const root = new T.Group();
  root.name = 'floor43_foes';
  scene.add(root);
  const shards = createShards(scene),
    bodies = new Map(),
    props = new Map(),
    moulds = {},
    warns = [],
    // 花海和軸木林各自走近才下載。
    camps = new Map();
  // 招式的範圍沒帶高度時 y 是 0。在塔裡照著查會落到一樓，要照主角站的那一層算。
  const heightAt = (p) => ground.heightAt(p.y ? p : { x: p.x, z: p.z }) ?? 0;
  const grove = createGrove({ scene, ground, admit, shards }),
    embers = createEmbers({ scene, admit, heightAt }),
    kiln = createKiln({ scene, ground, admit, shards, embers }),
    rail = createRail({ scene, ground, admit, shards, embers }),
    surf = createSurf({ scene, admit }),
    mirror = createTideScene({ scene, ground, admit, shards, embers, surf }),
    quarry = createQuarryScene({ scene, ground, admit, shards, embers }),
    keep = createSpireScene({ scene, admit, shards, embers }),
    // 沒有身體的目標：樹瘤、藤牆、分流管、洩壓口。
    scenic = (id) => (grove.has(id) ? grove : kiln.has(id) ? kiln : null);
  const paint = (m) => {
    const c = m.clone();
    c.emissive = new T.Color(0x000000);
    c.emissiveMap = null;
    c.envMapIntensity = 1.1;
    return c;
  };
  // 塔裡的怪物用全塔共用的模型，檔案就在站上，不經本層的下載清單。
  const shared = (path) => fetch(new URL(path, import.meta.url)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(Error(r.status + ' ' + path))));
  const mouldOf = (store, { kind, plan }) =>
    (moulds[kind] ??= (plan.model.startsWith('../') ? shared(plan.model) : store.bytes(plan.model)).then(async (data) => rigOf(plan).bind((await getSmartGltfLoader().parseAsync(data, '')).scene, kind)));
  // 照模子做出一隻。
  function embody(q, mould) {
    const rig = mould.raise(q.plan.tall, q.plan.crowned ? (m) => outline(paint(m)) : paint),
      group = new T.Group(),
      mark = cursor('#ff3a3f');
    group.name = 'floor43_' + q.id;
    group.add(rig.root);
    const body = createFigure(group, { wide: q.plan.tall * rigOf(q.plan).wide, tall: q.plan.tall * 1.25 });
    body.dress();
    const cuts = Array.from({ length: 4 }, gash);
    rig.core = rig.bone.torso ?? rig.bone.body;
    rig.quirk = random() * 6;
    for (const c of cuts) rig.core.add(c);
    mark.position.y = crown(rig) + 0.34;
    if (q.plan.boss) mark.scale.setScalar(2.1);
    group.add(mark);
    group.visible = false;
    root.add(group);
    const b = { rig, mould, group, body, mark, cuts, age: random() * 9, phase: 0, flash: 0, gone: 0, ready: false, shown: false, cut: 0, at: new T.Vector3(), omens: new Map(), how: rigOf(q.plan) };
    bodies.set(q.id, b);
    group.updateMatrixWorld(true);
    admit(group, () => (b.ready = true));
  }
  // 散在野外的怪物共用身體：一群收起來，身體留給下一群同種的用，不必重做。
  const bench = new Map(),
    summons = new Map();
  let crew = '';
  function recruit(list) {
    const wild = list.filter((q) => q.herd),
      key = wild.map((q) => q.id).join();
    if (key !== crew) {
      crew = key;
      for (const [id, b] of bodies) {
        if (!b.kind || wild.some((q) => q.id === id)) continue;
        bodies.delete(id);
        b.warn?.hide();
        for (const o of b.omens.values()) o.warn.hide();
        b.omens.clear();
        for (const c of b.cuts) c.visible = false;
        b.group.visible = false;
        bench.set(b.kind, [...(bench.get(b.kind) ?? []), Object.assign(b, { warn: null, shown: false, gone: 0, flash: 0, glint: 0, lift: 0, sat: null })]);
      }
    }
    for (const q of wild) {
      if (bodies.has(q.id)) continue;
      const old = bench.get(q.kind)?.pop();
      if (old) {
        bodies.set(q.id, old);
        continue;
      }
      const call = summons.get(q.kind);
      if (call?.mould) {
        embody(q, call.mould);
        bodies.get(q.id).kind = q.kind;
      } else if (!call || (call.failed && performance.now() - call.failed > 20000)) {
        const o = { mould: null, failed: 0 };
        summons.set(q.kind, o);
        mouldOf(createAssets({ base: import.meta.url, manifest: './asset-manifest.json' }), q).then(
          (m) => (o.mould = m),
          (e) => {
            // 下載失敗時花海照常走動，只是沒有怪物。過一陣子再試。
            console.warn('[floor-043] foes', e);
            moulds[q.kind] = null;
            o.failed = performance.now();
          },
        );
      }
    }
  }
  async function load(tent, camp) {
    tent.state = 'coming';
    tent.tried = performance.now();
    try {
      const store = createAssets({ base: import.meta.url, manifest: './asset-manifest.json' });
      await Promise.all(
        // 下載失敗的下次要重新來過。
        camp.map((q) => mouldOf(store, q).catch((e) => ((moulds[q.kind] = null), Promise.reject(e)))),
      );
      for (const q of camp) {
        if (bodies.has(q.id)) continue;
        embody(q, await moulds[q.kind]);
      }
      tent.state = 'here';
    } catch (e) {
      // 下載失敗時花海照常走動，只是沒有怪物。走遠再回來會重試。
      console.warn('[floor-043] foes', e);
      tent.state = 'missing';
    }
  }
  // 場地自己的預警，各自倒數。
  let wards = [];
  // 同時最多幾個預警。
  function warner() {
    let w = warns.find((v) => !v.mesh.visible);
    if (!w) {
      w = drape(createGroundWarn({ THREE: T, scene: root, lift: LIFT, calm }));
      onStage(w.mesh);
      warns.push(w);
    }
    return w;
  }
  // 首領太高，劍砍得到的是腰腹。
  const chest = (b) => b.rig.core.getWorldPosition(new T.Vector3()).add({ x: 0, y: b.rig.tall * b.how.chest, z: 0 });
  const heartOf = (id) => (bodies.has(id) ? chest(bodies.get(id)) : new T.Vector3()),
    cinders = createCinders({ embers, shards, heightAt, body: heartOf }),
    alloy = createAlloy({ scene, embers, shards, heightAt, admit, body: heartOf }),
    // 水境的招式。先問它，它不管的才輪到金境和火境。
    swells = createTideMoves({ scene, embers, shards, surf, heightAt, admit, body: heartOf, rigOf: (id) => bodies.get(id)?.rig }),
    // 土境的招式。塔爾貢和槍騎的先問它。
    tremor = createTremor({ scene, embers, shards, heightAt, admit, body: heartOf, rigOf: (id) => bodies.get(id)?.rig }),
    // 圓廳的守層戰，連同攻略組。
    arena = createRaidScene({ scene, sun, embers, shards, heightAt, admit, body: heartOf, rigOf: (id) => bodies.get(id)?.rig }),
    // 每一招落下時的碎石、火星、裂痕和貼著刀刃的劍光。
    strikes = createStrikes({ scene, sun, embers, heightAt, admit, body: heartOf, rigOf: (id) => bodies.get(id)?.rig, calm }),
    air = new T.Color(),
    spot = new T.Vector3();
  // 橫過整個場地的細線貼著地形走，不用平面的預警。
  function wire(area, time) {
    let state = 1;
    const o = embers.line(area, (t) => (state ? 0.18 + 0.75 * min(1, t / time) ** 2 : -1), { lift: 0.2 });
    const end = () => ((state = 0), embers.drop(o));
    return { follow() {}, progress() {}, cancel: end, land: end, hide: end };
  }
  alloy.look((id) => bodies.get(id)?.yaw ?? 0);
  const wake = createWake(surf, noise);
  return {
    root,
    shards,
    grove,
    kiln,
    rail,
    surf,
    mirror,
    quarry,
    keep,
    embers,
    arena,
    strike: strikes.strike,
    cast: (e) => (arena.owns(e) ? arena : tremor.owns(e) ? tremor : swells.owns(e) ? swells : alloy.owns(e) ? alloy : cinders).cast(e),
    sever: (id) => scenic(id).sever(id),
    get ready() {
      return camps.get('meadow')?.state === 'here' && [...bodies.values()].every((b) => b.ready);
    },
    // 不是怪物打的，例如荊棘，就沒有身體。
    heart: (id) => (scenic(id) ? scenic(id).heart(id) : bodies.has(id) ? chest(bodies.get(id)) : null),
    // 頭頂，血條跟著它。
    top(id, out) {
      if (scenic(id)) return scenic(id).top(id, out);
      const b = bodies.get(id);
      return b?.shown ? out.copy(b.group.position).add({ x: 0, y: crown(b.rig) + 0.34, z: 0 }) : null;
    },
    // 挨了一刀。along 是刀走的方向。
    wound(id, along, from, heavy) {
      if (scenic(id)) return scenic(id).struck(id, from);
      const b = bodies.get(id);
      if (!b) return;
      b.flash = 1;
      const c = b.cuts[b.cut++ % b.cuts.length],
        bone = b.rig.core,
        tall = b.rig.tall,
        // 傷口貼在朝向玩家的那一面。
        out = new T.Vector3(from.x - b.group.position.x, 0, from.z - b.group.position.z).normalize(),
        at = chest(b).addScaledVector(out, tall * 0.115);
      at.y += (random() - 0.5) * tall * 0.12;
      const flat = along.clone().addScaledVector(out, -along.dot(out)).normalize(),
        up = new T.Vector3().crossVectors(out, flat),
        turn = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(flat, up, out));
      c.position.copy(bone.worldToLocal(at));
      c.quaternion.copy(bone.getWorldQuaternion(new T.Quaternion()).invert()).multiply(turn);
      c.scale.set(heavy ? 0.36 : 0.24, heavy ? 0.045 : 0.026, 1);
      c.userData.age = 0;
      c.visible = true;
    },
    wind(q, { area, time, crush }) {
      const b = bodies.get(q.id);
      if (!b) return;
      b.warn?.cancel();
      b.warn = warner();
      b.warn.show({ ...area, y: heightAt(area), color: tints(q.kind)[+!!crush] });
      b.time = time;
    },
    // 不屬於任何一隻的預警，例如金脈引雷。
    ward(area, time) {
      const w = warner();
      w.show({ ...area, y: heightAt(area), color: '#ffcf5a' });
      wards.push({ w, time, t: 0 });
    },
    drop(id) {
      const b = bodies.get(id);
      if (!b) return;
      b.warn?.cancel();
      b.warn = null;
      for (const o of b.omens.values()) o.warn.cancel();
      b.omens.clear();
    },
    // 首領一招裡有好幾塊預警，各自倒數。
    omen({ id, key, area, time, crush, thread }) {
      const b = bodies.get(id);
      if (!b) return;
      const warn = thread ? wire(area, time) : warner();
      if (!thread) warn.show({ ...area, y: heightAt(area), color: tints(id, true)[+!!crush] });
      b.omens.set(key, { warn, time, t: 0 });
    },
    shift({ id, key, area }) {
      const o = bodies.get(id)?.omens.get(key);
      o?.warn.follow({ ...area, y: heightAt(area) });
    },
    smash({ id, key }) {
      const o = bodies.get(id)?.omens.get(key);
      o?.warn.land();
      bodies.get(id)?.omens.delete(key);
    },
    land(id) {
      const b = bodies.get(id);
      b?.warn?.land();
      if (b) b.warn = null;
    },
    trap(t) {
      if (t.kind === 'pillar' || t.kind === 'thorns') return grove.trap(t);
      if (arena.takes(t)) return arena.trap(t);
      if (tremor.takes(t)) return tremor.trap(t);
      if (swells.takes(t)) return swells.trap(t);
      if (alloy.takes(t)) return alloy.trap(t);
      if (t.kind === 'blaze' || t.kind === 'well') return cinders.cast({ type: t.kind, trap: t });
      const y = heightAt(t);
      if (t.kind === 'net') {
        const m = web(t.r);
        m.position.set(t.x, y + LIFT * 0.7, t.z);
        root.add(m);
        props.set(t.id, { t, m });
        return;
      }
      // 替身：同一副身體，褪成暗紅色，垂著頭等引線燒完。
      const twin = [...bodies.values()].find((b) => b.rig.kind === 'shears');
      if (!twin) return;
      const rig = twin.mould.raise(kinds.shears.tall, (m) => Object.assign(paint(m), { color: new T.Color(0x8c3038), emissive: new T.Color(0x5a0410) }));
      const m = onStage(new T.Group().add(rig.root)),
        warn = warner();
      m.position.set(t.x, y, t.z);
      m.rotation.y = t.facing;
      pose(rig, { name: 'stagger', t: 0.4, hold: 9, age: 0.4 });
      root.add(m);
      warn.show({ ...t.area, y, color: '#ff2a3a' });
      props.set(t.id, { t, m, rig, warn });
    },
    clear(t) {
      if (grove.holds(t)) return grove.clear(t);
      if (arena.takes(t)) return arena.clear(t);
      if (tremor.takes(t)) return tremor.clear(t);
      if (swells.takes(t)) return swells.clear(t);
      if (alloy.takes(t)) return alloy.clear(t);
      if (t.kind === 'blaze' || t.kind === 'well') return cinders.clear(t);
      const o = props.get(t.id);
      if (!o) return;
      props.delete(t.id);
      if (o.warn) t.t >= t.fuse ? o.warn.land() : o.warn.cancel();
      if (o.rig) shards.burst(o.rig.skins, o.m.position.clone().add({ x: 0, y: 1, z: 0 }), 130);
      o.m.removeFromParent();
    },
    // 每幀呼叫。list 是規則裡的怪物，level 是玩家等級，vents 是峽道的噴氣，clear 是護目鏡看穿蒸汽。傳回畫面有沒有在動。
    // ride 是礦車的狀態，water 是主角在水裡的樣子。
    update(dt, { foes: list, traps, kiln: vents, rail: track, tide, quarry: crags, spire: works, raid }, eye, level, camera, clear = false, ride = undefined, water = null) {
      for (const q of list) {
        if (q.herd || !q.plan.model || hypot(q.x - eye.x, q.z - eye.z) > 170 || !level43(q, eye)) continue;
        if (!camps.has(q.zone)) camps.set(q.zone, { state: 'away', tried: 0 });
        const tent = camps.get(q.zone);
        if (tent.state === 'away' || (tent.state === 'missing' && performance.now() - tent.tried > 20000)) load(tent, list.filter((o) => o.zone === q.zone && o.plan.model));
      }
      recruit(list);
      let astir = shards.update(dt);
      astir = grove.update(dt, eye, list) || astir;
      astir = kiln.update(dt, eye, vents, list) || astir;
      astir = rail.update(dt, eye, { ...ride, asleep: !track.open }) || astir;
      astir = alloy.update(dt) || astir;
      alloy.heat(traps.some((t) => t.kind === 'stake') && list.some((q) => q.kind === 'gengjun' && q.move?.plan.id === 'rain') ? max(0, list.find((q) => q.kind === 'gengjun').t - 61 / 60) / 0.55 : 0);
      cinders.feed(traps.filter((t) => !swells.takes(t) && !arena.takes(t)));
      swells.feed(traps.filter((t) => !arena.takes(t)));
      air.setRGB(1, 1, 1).lerp(spare.setRGB(0.3, 0.36, 0.5), moonlit.value);
      // 天坑裡只有風暴眼漏下來的光，揚起來的塵也暗。
      ward.sun.value.copy(sun.position).sub(sun.target.position).normalize();
      const pit = inHall(eye);
      if (pit) air.multiply(pitDay.dust);
      // 岩縫的光從底下把煙映紅。
      if (pit) ward.belly.value.copy(pitDay.belly);
      else ward.belly.value.setRGB(0, 0, 0);
      const lord = pit && list.find((q) => q.plan.crowned && bodies.get(q.id)?.shown && !['dead', 'bound'].includes(q.state));
      if (lord) (ward.foot.value.set(lord.x, heightAt(lord), lord.z, lord.plan.tall * 1.02), (ward.wide.value = lord.plan.tall * 0.42));
      else ward.foot.value.w = 0;
      astir = embers.update(dt, air, clear ? 0.42 : 1) || astir;
      if (water && dt) wake(dt, water);
      astir = mirror.update(dt, eye, tide.floes, moonlit.value) || astir;
      astir = swells.update(dt, air) || astir;
      astir = tremor.update(dt, air) || astir;
      quarry.bind(crags);
      keep.bind(works);
      // 塔門開了，走近海灣就先把塔裡備妥。
      const inland = hypot(eye.x - center[0], eye.z - center[2]);
      if (tower.open && inland < 420) keep.summon();
      keep.visible(tower.open && inland < 230, eye);
      astir = keep.update(dt, eye) || astir;
      // 半路上就先把營地和圓廳的人請來。
      if (tower.open && indoors(eye) && eye.y > 110) arena.summon();
      astir = arena.update(dt, eye, raid, { camera, goggles: clear }) || astir;
      astir = quarry.update(dt, eye) || astir;
      astir = surf.update(dt, air) || astir;
      astir = strikes.update(dt, air) || astir;
      for (const w of warns) w.update(dt);
      for (const q of list) {
        const b = bodies.get(q.id);
        if (!b?.ready) continue;
        const away = hypot(q.x - eye.x, q.z - eye.z);
        b.age += dt;
        if (q.state === 'dead') {
          // 先整個泛白停住，再碎開。
          b.gone += dt;
          if (b.shown && b.gone > 0.2) {
            shards.burst(b.rig.skins, chest(b), q.plan.boss ? 420 : q.plan.named ? 260 : 150);
            b.shown = false;
          }
        } else {
          b.gone = 0;
          b.shown = away < (q.state === 'bound' ? 190 : 120) && level43(q, eye) && !hidden(q) && !sunken(q) && !(q.plan.wakes === 'gate' && !track.open) && !(q.plan.crowned && (raid.lord() !== q || veiled(q)));
        }
        // 飛行時畫面上的位置和規則裡的不同。
        spot.set(q.x, q.y ?? 0, q.z);
        b.yaw = q.facing;
        // 躍出畫面的首領落地時，塵土照樣要揚起來。
        if (b.shown && !b.gone && away < 60) strikes.act(q);
        const lift = b.gone ? (b.lift ?? 0) : (b.lift = flight(q, b, spot) + soaring(q, spot) + buoyant(q, b, spot) + lofty(q) + aloft(q) + (q.height ?? 0));
        spot.y = q.deck ? q.y : heightAt(spot);
        b.rig.flying = lift > 0.3;
        b.rig.empty = q.kind === 'chick' && !!q.helped;
        // 盾被挑飛以後，手上就只剩劍。
        if (b.rig.shield) b.rig.shield.visible = b.rig.rim.visible = !q.bare;
        b.group.visible = b.shown && (b.group.position.copy(spot).setY(spot.y + lift), !!b.body.patch(camera));
        if (!b.group.visible) continue;
        astir = true;
        b.at.copy(spot);
        // 長得越高，一步跨得越遠。
        const sole = Math.floor(b.phase / PI + 0.5);
        b.phase += (q.gait * dt * b.how.stride(q.gait || 1, q.kind)) / grown(q.kind);
        // 沉重的首領每一步落地，地面都震一下。
        if (heavies.has(q.kind) && q.gait > 0.6 && !lift && !b.gone && !q.move && Math.floor(b.phase / PI + 0.5) !== sole) {
          const s = sole % 2 ? 1 : -1,
            w = 0.13 * b.rig.tall,
            p = { x: spot.x + cos(q.facing) * s * w + sin(q.facing) * w, z: spot.z - sin(q.facing) * s * w + cos(q.facing) * w };
          for (let k = 0; k < (calm ? 2 : 5); k++) {
            const a = random() * 2 * PI;
            embers.puff(p.x + sin(a) * 0.4, spot.y + 0.15, p.z + cos(a) * 0.4, 0.5 + 0.12 * b.rig.tall * random(), 0.7, { vx: sin(a) * 1.8, vz: cos(a) * 1.8, vy: 0.35, grow: 1.5, tone: -1 });
          }
          tread(q, away);
        }
        if (!b.gone) {
          const m = q.move;
          // 卡住齒盾以後坐在原地，到這一場結束。
          const name = q.helped === 'sat' ? 'sat' : q.nap && q.state === 'idle' ? 'nap' : q.kind === 'hound' && q.mended && q.t < q.voice ? 'call' : q.state;
          if (name === 'sat') b.sat ??= b.age;
          else b.sat = null;
          if (b.how.armed) b.how.pose(b.rig, { name: m ? 'attack' : q.state, t: q.t, clip: m?.plan.id, seized: !!m?.seized, pace: q.gait, phase: b.phase, age: b.age, hold: q.hold, vials: q.vials, fury: q.fury });
          else b.how.pose(b.rig, m ? { name: 'attack', t: q.t, wind: m.plan.wind, clip: m.plan.clip, age: b.age } : { name, t: b.sat ? b.age - b.sat : q.t, hold: name === 'call' && q.mended ? q.voice : q.hold, pace: q.gait, phase: b.phase, age: b.age });
          for (const o of b.omens.values()) o.warn.progress((o.t += dt) / o.time);
          if (m && b.warn) {
            b.warn.follow({ x: m.area.x, y: heightAt(m.area), z: m.area.z, facing: m.area.facing });
            b.warn.progress(q.t / m.plan.wind);
          }
        }
        tilt(b.body.slope, heightAt, b.at);
        b.body.plant(b.at, b.yaw, sun, lift);
        b.body.cast(away < 40);
        if (!b.gone && away < 60) strikes.follow(q, dt);
        if (b.how.armed) cinders.vapour(q, chest(b), dt);
        if (q.kind === 'gengjun') alloy.shell(b.at, b.yaw, q.move?.plan.bulwark ? q.t : -1);
        b.flash = max(0, b.flash - dt * 7);
        const pop = q.state === 'pop' ? 1 - q.t / 1.2 : 0,
          white = b.gone ? min(1, b.gone * 7) : pop,
          // 蓄力重擊前身上泛紅。
          hot = q.move?.plan.crush && !b.how.armed && q.t < q.move.plan.wind ? 0.5 * (b.how.flush ?? 1) * min(1, q.t / q.move.plan.wind) : 0;
        // 刀光一閃：再十格就要落下來。
        b.glint = max(0, (b.glint ?? 0) - dt * 5);
        // 一身白瓷的身體本來就亮，閃光要收一些。
        const g = b.glint * (b.how.sheen ?? 1) * (q.plan.crowned ? 0.04 : 1),
          // 天坑裡曝光高、首領一身黑甲，受擊的閃光照原樣會把牠漂成石膏。
          struck = b.flash * (q.plan.crowned ? 0.15 : 1),
          // 判罪鴉羽的爐子過載時一身暗紅，被澆熄以後罩一層霜。
          oven = q.kind === 'gallows' && q.fury > 0 ? 0.16 + 0.05 * sin(b.age * 9) : 0,
          rime = q.numb > 0 ? 0.16 * min(1, q.numb) : 0;
        if (q.plan.crowned) wink.value = b.glint;
        for (const s of b.rig.skins) s.material.emissive.setRGB(1.1 * white + 0.3 * struck + hot + 0.3 * g + oven, 1.9 * white + 0.12 * struck + 0.33 * g + rime * 0.8, 2.4 * white + 0.12 * struck + 0.36 * g + rime);
        b.mark.visible = !b.gone && !((q.plan.wakes || q.plan.crowned) && ['bound', 'rise'].includes(q.state));
        b.mark.position.y = crown(b.rig) + 0.34 + 0.03 * sin(b.age * 2.1);
        b.mark.rotation.y = b.age * 1.5 - b.yaw;
        // 修好的木傀和城裡的人一樣是綠色光標。
        b.mark.material.color.set(q.mended ? '#4fdc78' : q.plan.hunted ? '#ff9a2e' : threat(q.level, level));
        b.mark.material.emissive.copy(b.mark.material.color);
        for (const c of b.cuts)
          if (c.visible) {
            c.userData.age += dt;
            c.material.opacity = min(1, 3 - c.userData.age);
            c.visible = c.userData.age < 3;
          }
      }
      for (const o of wards) (o.w.progress(min(1, (o.t += dt) / o.time)), o.t >= o.time && o.w.land());
      if (wards.length) wards = wards.filter((o) => o.t < o.time);
      for (const { t, m, warn } of props.values()) {
        astir = true;
        if (warn) {
          warn.progress(t.t / t.fuse);
          m.traverse((o) => o.material?.emissive?.setRGB(0.35 + 1.6 * (t.t / t.fuse) ** 3 * (0.6 + 0.4 * sin(t.t * 34)), 0.02, 0.05));
        } else {
          m.scale.setScalar(min(1, t.t * 5));
          m.material.opacity = min(1, t.t * 5, (t.life - t.t) * 2) * (0.62 + 0.2 * sin(t.t * 4));
        }
      }
      return astir;
    },
    glint: (id) => bodies.has(id) && (bodies.get(id).glint = 1),
    reset() {
      grove.reset();
      swells.reset();
      tremor.reset();
      strikes.reset();
      arena.reset();
      quarry.reseat();
      alloy.reset();
      cinders.reset();
      for (const b of bodies.values()) {
        for (const o of b.omens.values()) o.warn.hide();
        b.omens.clear();
        b.warn?.hide();
        b.warn = null;
        for (const c of b.cuts) c.visible = false;
      }
      for (const o of props.values()) o.m.removeFromParent(), o.warn?.hide();
      props.clear();
    },
    hide() {
      root.visible = grove.root.visible = false;
      kiln.hide();
      rail.hide();
      mirror.hide();
      quarry.hide();
      keep.hide();
      arena.hide();
      surf.clear();
      swells.reset();
      tremor.reset();
      strikes.reset();
      alloy.reset();
      cinders.reset();
      shards.clear();
    },
    show() {
      root.visible = true;
    },
    patches: (view) => [...[...bodies.values()].filter((b) => b.group.visible).map((b) => b.body.patch(view)), ...arena.patches(view)],
    dispose() {
      grove.dispose();
      kiln.dispose();
      rail.dispose();
      mirror.dispose();
      quarry.dispose();
      keep.dispose();
      arena.dispose();
      swells.dispose();
      tremor.dispose();
      strikes.dispose();
      surf.dispose();
      alloy.dispose();
      embers.dispose();
      for (const b of bodies.values()) b.body.dispose();
      for (const w of warns) w.dispose();
      root.removeFromParent();
      shards.mesh.removeFromParent();
    },
  };
}
