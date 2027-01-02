// 第 61 层可以操作的角色：桐人、亚丝娜、有纪。点头像或按 1 2 3 换人
//   · 模型用项目共用的 docs/shared/models/players/hero_kirito.glb / hero_asuna.glb（CC BY-SA 4.0，只引用、不复制）。
//     模型自带骨架（Pelvis / Spine / ArmL / ThighL …）但没有动作 → 走路、站着呼吸都是这里用程序摆骨头。
//   · 步行时镜头从「眼睛」改成跟在角色身后（第三人称）：镜头往后拉 3.4 m、略偏右肩；后面有墙就拉近，不穿墙。
//     进屋（亚丝娜家）、飞行时照旧用第一人称，角色藏起来。
//   · 换角色：右边两个头像按钮，或按 1 / 2；换的时候新角色从原地冒出来。
// ?hero=0 关掉（照旧第一人称）；自动检查（无头浏览器）默认关，要测角色加 ?hero=1。
import { floorFetch } from './files.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { buildFlow } from './heroflow.js'; import { dress, bladeMat, U as LOOK } from './heromat.js'; import { buildRig } from './heropose.js';   // 有纪精细版（2026-12-30）
import { buildHeroShade } from './heroshade.js';   // 地上的真影子（2026-12-25）

const BASE = new URL('../../shared/models/', import.meta.url).href;
const WHO = [
  { id: 'kirito', name: '桐人', en: 'Kirito', file: 'players/hero_kirito.glb', pic: 'previews/hero_kirito.webp', h: 1.72, stride: 1.0 },
  { id: 'asuna', name: '亞絲娜', en: 'Asuna', file: 'players/hero_asuna.glb', pic: 'previews/hero_asuna.webp', h: 1.64, stride: 0.92 },
  // 有纪：ALO 篇（Mother's Rosario）的角色，不在 SAO 时期的时间线里；2026-12-20，当成彩蛋角色
  { id: 'yuuki', name: '有紀', en: 'Yuuki', file: 'players/hero_yuuki.glb', pic: 'previews/hero_yuuki.webp', h: 1.56, stride: 0.88, walk: new URL('./textures/yuuki_walk.glb', import.meta.url).href, photo: new URL('./textures/yuuki_photo.glb', import.meta.url).href, sword: new URL('./textures/yuuki_sword.glb', import.meta.url).href },   // walk＝平常和打王、photo＝拍照才载；载不到就用原来那份
];
const EYE = 1.7, DIST = 3.4, SIDE = 0.45, LOOK_H = 1.5, ZMAX = 16;   // ZMAX＝滚轮最远拉到几米；眼睛高度（跟 map.js 的步行一样）、镜头离角色多远、偏右肩多少、镜头看着角色哪个高度

export function buildHero({ scene, camera, params, lang = 'zh', night = null, moon = [-0.78, 0.6, -0.2], renderer = null, sun = null, shadeK = () => 0.5, half = false }) {
  const q = params.get('hero');
  const enabled = q === '1' || (q !== '0' && !navigator.webdriver);
  const api = { enabled, ready: Promise.resolve(), place() { return false; }, tick() {}, switchTo() {}, zoom() {}, probe: () => ({ enabled: false }), get shown() { return false; } };
  if (!enabled) return api;

  const root = new THREE.Group(); root.name = 'hero'; root.visible = false; scene.add(root);
  // 脚下的小圆影（太阳的阴影图只在需要时重画，会动的人投不出真影子）
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x0b1020, transparent: true, opacity: 0.32, depthWrite: false }));
  blob.position.y = 0.03; blob.layers.set(1); blob.renderOrder = 2; root.add(blob);
  const SHADE = renderer && sun && params.get('hs') !== '0' ? buildHeroShade({ renderer, scene, root, sun, shadeK, half }) : null; if (SHADE) blob.visible = false;   // ?hs=0＝照旧只有圆影（对照用）
  const heroes = [];
  // 镜头离角色太近（背贴着墙）时角色淡掉：uHF＝画几成（点阵），0＝不画
  // 夜里的灯照得到人（night＝map.js 的 addNightGround，跟路人、房子同一套）：黑衣服先提亮一点再照；再加一圈淡淡的月光边
  const MOON = { value: new THREE.Vector3(...moon).normalize() }, ALB = '(diffuseColor.rgb * clamp(0.026 / max(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)), 0.004), 1.0, 2.2))';
  const lit = (sh) => {
    if (!night) return; sh.uniforms.uHMoon = MOON;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + String.fromCharCode(10) + 'varying vec3 vHW;').replace('#include <project_vertex>', '#include <project_vertex>' + String.fromCharCode(10) + 'vHW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>' + String.fromCharCode(10) + 'varying vec3 vHW; uniform vec3 uHMoon;');
    night(sh, 'vHW', '1.0', ALB, 0.35);
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', ['if (uNGOn > 0.001) { vec3 hN = inverseTransformDirection(normal, viewMatrix), hV = normalize(vViewPosition); float hF = pow(1.0 - saturate(dot(normal, hV)), 3.0), hM = smoothstep(-0.35, 0.75, dot(hN, uHMoon));',
      '  outgoingLight += uNGOn * (vec3(0.17, 0.26, 0.52) * hF * (0.25 + 0.75 * hM) * 0.42 + ' + ALB + ' * vec3(0.20, 0.27, 0.46) * 0.4 * (0.35 + 0.65 * (0.5 + 0.5 * hN.y))); }', '#include <opaque_fragment>'].join(String.fromCharCode(10)));
  };
  const HFS = WHO.map(() => ({ value: 1 })), fadeAll = (v) => { for (const u of HFS) u.value = v; }, fadeMat = (m, HF = HFS[0]) => {   // HFS＝三个人各自画几成
    m.customProgramCacheKey = () => 'hero-3' + (night ? 'n' : ''); m.onBeforeCompile = (sh) => { lit(sh); sh.uniforms.uHF = HF; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>' + String.fromCharCode(10) + 'uniform float uHF;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>' + String.fromCharCode(10) + 'if (uHF < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= uHF) discard;'); }; };
  let sideK = 1;   // 镜头偏右肩几成（右肩那点碰到墙就往身体中间收）
  let cur = 0, heading = 0, phase = 0, footN = 0, amp = 0, lastYaw = null, lastX = null, lastZ = null, popT = 1, shown = false, idleT = 0, camD = DIST, want = DIST, fpK = 0;   // want＝滚轮调到几米（0＝用人物的眼睛看）

  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion();
  // 摆一根骨头：R＝「在角色自己的前后左右上下」里要转的量（角色朝 +Z、左手在 +X）。换算回骨头自己的座标再乘上去
  const pose = (b, R) => { if (b) b.bone.quaternion.copy(b.rest).multiply(qc.copy(b.wInv).multiply(R).multiply(b.w)); };
  const rx = (a) => qa.setFromAxisAngle(X, a), ry = (a) => qa.setFromAxisAngle(Y, a), rz = (a) => qa.setFromAxisAngle(Z, a);

  function setup(gltf, who, fine = 0) {   // fine：0＝原来的模型、1＝平常／打王的精细版、2＝拍照的精细版
    const model = gltf.scene;
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3());
    const s = who.h / Math.max(0.01, size.y);
    model.scale.setScalar(s); model.position.set(-(box.min.x + box.max.x) / 2 * s, -box.min.y * s, -(box.min.z + box.max.z) / 2 * s);
    const holder = new THREE.Group(); holder.add(model); holder.visible = false; root.add(holder);
    model.traverse((n) => {
      if (!n.isMesh) return;
      n.frustumCulled = false; n.layers.set(1);   // 第 1 层：湖面倒影里不画
      if (fine) { dress(n, fine === 1); const m = n.material, own = m.onBeforeCompile, key = m.name; fadeMat(m, HFS[WHO.indexOf(who)]); const add = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { own(sh, r); add(sh, r); }; m.customProgramCacheKey = () => key + (night ? 'n' : ''); m.envMapIntensity = 1; return; }
      const ms = Array.isArray(n.material) ? n.material : [n.material];
      for (const m of ms) { if (m.map) m.map.colorSpace = THREE.SRGBColorSpace; m.envMapIntensity = 1.0; m.roughness = Math.max(0.6, m.roughness ?? 0.8); m.metalness = Math.min(0.1, m.metalness ?? 0); fadeMat(m, HFS[WHO.indexOf(who)]); }
    });
    holder.updateMatrixWorld(true);
    // 每根骨头记下：站直时自己的朝向 rest、站直时在角色座标里的朝向 w
    const B = {}, hq = holder.getWorldQuaternion(new THREE.Quaternion()).invert(), hInv = holder.matrixWorld.clone().invert();
    model.traverse((n) => {
      if (!n.isBone) return;
      const w = n.getWorldQuaternion(new THREE.Quaternion()).premultiply(hq);
      B[n.name] = { bone: n, rest: n.quaternion.clone(), w, wInv: w.clone().invert(), p: n.getWorldPosition(new THREE.Vector3()), m0: hInv.clone().multiply(n.matrixWorld) };   // m0＝站直时这根骨头在角色座标里的位置和朝向（挂剑用）
    });
    // 手臂：量一下现在离「水平」垂下多少（T 字站姿是 0、A 字站姿约 45 度），算出还要往下放多少才贴近身体
    const drop = (arm, hand) => {
      if (!B[arm] || !B[hand]) return { side: 1, ang: 1.2 };
      const d = B[hand].p.clone().sub(B[arm].p);
      return { side: Math.sign(d.x) || 1, ang: 1.33 - Math.atan2(-d.y, Math.abs(d.x)) };
    };
    const H = { who, holder, B, fine, armL: drop('ArmL', 'HandL'), armR: drop('ArmR', 'HandR'), pelvisY: B.Pelvis ? B.Pelvis.bone.position.y : 0 };
    if (fine) { H.flow = buildFlow(H); H.fold = LOOK.uFold; H.rx = buildRig(H); } return H;
  }

  // 每一帧摆姿势：a＝走路的幅度 0~1（跑步更大），ph＝迈步的相位，t＝时间（站着时呼吸用）
  function animate(H, a, ph, t, run) {
    const B = H.B, sw = Math.sin(ph), cw = Math.cos(ph), k = run ? 1.25 : 1;
    const br = Math.sin(t * 1.6) * (1 - a);   // 呼吸
    const leg = 0.62 * a * k, knee = 0.95 * a * k, arm = (run ? 0.95 : 0.5) * a;
    pose(B.ThighL, rx(-sw * leg)); pose(B.ThighR, rx(sw * leg));
    pose(B.CalfL, rx(knee * Math.max(0, -cw) + 0.04 * a)); pose(B.CalfR, rx(knee * Math.max(0, cw) + 0.04 * a));
    pose(B.FootL, rx(-0.25 * a * Math.max(0, sw))); pose(B.FootR, rx(-0.25 * a * Math.max(0, -sw)));
    // 手臂：先放下来贴近身体，再前后摆（跟同一边的腿相反）；跑步时手肘弯得多
    const el = (run ? 1.1 : 0.22) * a + 0.12;
    qb.copy(rz(-H.armL.side * (H.armL.ang + 0.02 * br))); pose(B.ArmL, qa.setFromAxisAngle(X, sw * arm).multiply(qb));
    qb.copy(rz(-H.armR.side * (H.armR.ang + 0.02 * br))); pose(B.ArmR, qa.setFromAxisAngle(X, -sw * arm).multiply(qb));
    pose(B.ForearmL, ry(-H.armL.side * (el + 0.25 * a * Math.max(0, sw)))); pose(B.ForearmR, ry(-H.armR.side * (el + 0.25 * a * Math.max(0, -sw))));
    // 身体：走路时腰跟肩反着扭一点、往前倾一点；站着时胸口随呼吸起伏
    pose(B.Pelvis, ry(sw * 0.07 * a)); pose(B.Spine, qa.setFromAxisAngle(Y, -sw * 0.1 * a).multiply(qb.setFromAxisAngle(X, (run ? 0.16 : 0.05) * a)));
    pose(B.Chest, rx(0.012 * br)); pose(B.Head, qa.setFromAxisAngle(X, -(run ? 0.1 : 0.03) * a + 0.01 * br).multiply(qb.setFromAxisAngle(Y, sw * 0.03 * a)));
    if (B.Pelvis) B.Pelvis.bone.position.y = H.pelvisY + (Math.abs(cw) * 0.035 * a - 0.02 * a) / (H.holder.children[0].scale.y || 1);   // 走路时身体上下颠
    // 大衣下摆、头发：腿往前迈时前摆跟着掀一点，后摆和头发往后飘
    for (const sfx of ['L', 'R']) {
      const s = sfx === 'L' ? -sw : sw;
      pose(B['Front1' + sfx], rx(Math.min(0, s) * leg * 0.75)); pose(B['Back1' + sfx], rx(Math.max(0, s) * leg * 0.4 + 0.1 * a * k));
      pose(B['Back2' + sfx], rx(0.12 * a * k)); pose(B['Side1' + sfx], rx(0.05 * a));
    }
    for (const n of ['ManeC1', 'ManeL1', 'ManeR1']) pose(B[n], rx(0.1 * a * k + 0.015 * br));
    for (const n of ['ManeC2', 'ManeL2', 'ManeR2', 'LockL2', 'LockR2']) pose(B[n], rx(0.12 * a * k + 0.02 * Math.sin(t * 2.1 + 1)));
  }

  // ---------- 头像按钮（左上角，样子在 index.html 的样式里；点一下或按数字键换人）----------
  const bar = document.createElement('div'); bar.id = 'heroBar';
  WHO.forEach((w, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', lang === 'en' ? w.en : w.name);
    b.innerHTML = `<span class="pic" style="background-image:url('${BASE + w.pic}')"></span><span class="tag">${lang === 'en' ? w.en : w.name}<b>${i + 1}</b></span>`;
    b.addEventListener('click', (e) => { e.stopPropagation(); switchTo(i); });
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    bar.appendChild(b);
  });
  document.body.appendChild(bar);
  const paint = () => [...bar.children].forEach((b, i) => b.classList.toggle('on', i === cur));

  // 队伍（打守層王）：开着的时候三个人都站在场上，各站各的地方；换人＝换成操作另一个，谁都不会不见
  let party = false; const spots = WHO.map(() => { const m = blob.clone(); m.visible = false; root.add(m); return m; }); root.userData.flat = spots;   /* 贴在地上的：倒影里不用画 */
  function switchTo(i, quiet) { if (quiet) allPlain();   // quiet＝背后准备的时候轮流换一遍，不要有「换人」的弹一下
    if (i === cur || !heroes[i]) return;
    cur = i; paint(); if (party) return; popT = quiet ? 1 : 0;
    heroes.forEach((H, k) => { if (H) H.holder.visible = k === cur; });
  }
  // 1 / 2 / 3 换角色（抢在 map.js 的「数字键去地点」前面：步行中这几个键归换角色，剩下的数字照旧去地点）
  addEventListener('keydown', (e) => {
    if (!document.body.classList.contains('walking') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest && e.target.closest('input, select, textarea, dialog')) return;
    if (/^[1-9]$/.test(e.key) && Number(e.key) <= WHO.length) { switchTo(Number(e.key) - 1); e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);

  // ---------- 配剑（收在鞘里）----------
  // 武器用共用的 weapons/arms.glb：剑的握把在原点、剑身朝 +Y；剑鞘的鞘口在原点、鞘身朝 -Y；单位就是米。
  // 把「鞘 + 倒插进去的剑」拼成一组，再挂到骨头上：where＝这一组在角色座标里（角色朝 +Z、左手在 +X）要摆的位置和角度
  const ARMS = {
    kirito: { sword: 'Sword_K', sheath: 'Scabbard_K', bone: 'Chest', at: (h) => [-0.13, 0.835 * h, -0.135], rot: [0, 0, 0.44] },      // 斜背在背上：剑柄在右肩上面，鞘尖指向左腰
    asuna: { sword: 'Sword_A', sheath: 'Scabbard_A', bone: 'Pelvis', at: (h) => [0.17, 0.575 * h, 0.04], rot: [1.05, 0, 0.08] },      // 挂在左腰：剑柄朝前、略往上，鞘尖朝后下（太竖的话鞘尖会拖到地上）
    yuuki: { file: 'weapons/arms_yuuki.glb', guard: 0.115, sword: 'Sword_Y', sheath: 'Scabbard_Y', bone: 'Pelvis', at: (h) => [0.165, 0.6 * h, 0.03], rot: [1.2, 0, 0.08] },   // 挂在左腰，跟亚丝娜一样
  };
  function attachArms(H, arms) {
    const A0 = ARMS[H.who.id], A = A0 && H.fine && arms.userData.fine ? { ...A0, at: () => [0.133, 0.86, 0.048], rot: [0.905, 1.5708, 0.075] } : A0, b = A && H.B[A.bone];   // 精细版：剑鞘贴着左腰、用皮扣挂在皮带上（2026-12-30）
    const sw = arms.getObjectByName(A.sword), sh = arms.getObjectByName(A.sheath);
    if (!b || !sw || !sh) return;
    const set = new THREE.Group(); set.name = 'arms-' + H.who.id;
    const sheath = sh.clone(), sword = sw.clone();
    sword.rotation.z = Math.PI; sword.position.y = A.guard || 0.072;   // 剑倒过来插进鞘里：护手（离握把 0.072 m）卡在鞘口
    set.add(sheath, sword);
    set.traverse((n) => { if (n.isMesh) { const st = arms.userData.fine ? bladeMat() : null, own = st && st.onBeforeCompile; n.material = st || n.material.clone(); /* 桐人和亞絲娜的剑本来共用一份材质；分开才能各自淡 */ fadeMat(n.material, HFS[WHO.findIndex((w) => w.id === H.who.id)]); if (own) { const add = n.material.onBeforeCompile; n.material.onBeforeCompile = (sh, r) => { own(sh, r); add(sh, r); }; n.material.customProgramCacheKey = () => 'yuuki_steel' + (night ? 'n' : ''); } n.layers.set(1); n.frustumCulled = false; if (n.material.map) n.material.map.colorSpace = THREE.SRGBColorSpace; } });
    // 这一组想摆在角色座标的 D；骨头站直时在角色座标是 m0 → 挂在骨头底下要用 m0 的逆 × D（骨头动了剑就跟着动）
    const D = new THREE.Matrix4().compose(new THREE.Vector3(...A.at(H.who.h)), new THREE.Quaternion().setFromEuler(new THREE.Euler(...A.rot, 'ZXY')), new THREE.Vector3(1, 1, 1));
    b.m0.clone().invert().multiply(D).decompose(set.position, set.quaternion, set.scale);
    b.bone.add(set); H.arms = set; H.back = sword; if (A !== A0) { H.armsD = D; const st = arms.getObjectByName('Strap_Y'); if (st) { const m = st.isMesh ? st : st.children[0], c = m.clone(); c.geometry = m.geometry.clone(); c.material = bladeMat(); { const own = c.material.onBeforeCompile; fadeMat(c.material, HFS[WHO.findIndex((w) => w.id === H.who.id)]); const add = c.material.onBeforeCompile; c.material.onBeforeCompile = (sh, r) => { own(sh, r); add(sh, r); }; c.material.customProgramCacheKey = () => 'yuuki_steel' + (night ? 'n' : ''); } st.updateMatrix(); c.geometry.applyMatrix4(m === st ? st.matrix : m.matrix); c.position.set(0, 0, 0); c.quaternion.identity(); c.scale.setScalar(1); c.layers.set(1); c.frustumCulled = false; c.name = 'arms-strap'; set.add(c); H.strap = c; } }
  }
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const fineOn = params.get('oldyuuki') !== '1', glb = (u) => floorFetch(u).then((r) => { if (!r.ok) throw new Error(r.status + ' ' + u); return r.arrayBuffer(); }).then((b) => loader.parseAsync(b, '')), orElse = (a, b, k) => (a && fineOn ? glb(a).then((g) => { g.fine = k; g.scene.userData.fine = k; return g; }).catch((e) => { console.warn('精细版载不到，用原来的：' + a, e && e.message); return loader.loadAsync(b); }) : loader.loadAsync(b));   // ?oldyuuki=1＝照旧的有纪（对照用）
  const armsOf = {};
  api.ready = Promise.all(WHO.map((w, i) => orElse(w.walk, BASE + w.file, 1).then((g) => { heroes[i] = setup(g, w, g.fine || 0); }, (err) => { console.warn('角色载不到：' + w.file, err && err.message); })))
    .then(() => { if (!heroes[cur]) cur = heroes.findIndex(Boolean); if (cur >= 0) heroes[cur].holder.visible = true; paint(); })
    .then(() => Promise.all(['weapons/arms.glb', ...new Set(Object.values(ARMS).map((a) => a.file).filter(Boolean))].map((f) => orElse(f === 'weapons/arms_yuuki.glb' ? WHO[2].sword : null, BASE + f, 1).then((g) => { armsOf[f] = g.scene;
      for (const H of heroes) if (H && !H.arms && (ARMS[H.who.id].file || 'weapons/arms.glb') === f) attachArms(H, g.scene);
    }, (err) => { console.warn('武器载不到：' + f, err && err.message); }))));

  const fwd = new THREE.Vector3(), tgt = new THREE.Vector3(); let gAt = null;   // gAt＝那里的地多高（place 每次给）
  // 步行每走一步之后调：摆角色、把镜头拉到身后。回 true＝镜头已经摆好（第三人称）；回 false＝这次用第一人称（进屋、飞行、还没载好）
  // 滚轮（2026-12-25）：dy > 0 拉远。拉到 1.3 米以内直接变成用眼睛看（中间那段只看得到半透明的后脑勺）
  api.zoom = (dy) => { if (want < 1) { if (dy > 0) want = 1.5; return; } want = Math.min(ZMAX, want * Math.exp(dy * 0.0017)); if (want < 1.3) want = dy < 0 ? 0 : 1.5; };
  api.place = ({ x, y, z, yaw, pitch, third, run, dt, clearOf, groundAt, clearCam = clearOf, block = null }) => {
    let H = heroes[cur];
    shown = !!(H && third); root.visible = shown; bar.style.display = shown ? 'flex' : 'none';
    if (!shown) { lastX = null; if (SHADE) SHADE.hide(); return false; }
    // 走了多远 → 迈步的相位；朝走的方向转身
    const dX = lastX === null ? 0 : x - lastX, dZ = lastX === null ? 0 : z - lastZ, moved = Math.hypot(dX, dZ);
    if (lastX !== null && moved > 4) { lastX = x; lastZ = z; heading = yaw + Math.PI; }   // 快速移动：不算走路，直接背对镜头站好（以前还朝着原来的方向，看起来侧着站）
    else if (moved > 1e-4 && dt > 0) {
      const want = Math.atan2(x - lastX, z - lastZ);
      let d = want - heading; d = Math.atan2(Math.sin(d), Math.cos(d));
      heading += d * Math.min(1, dt * 12);
      phase += moved / (0.62 * H.who.stride) * (run ? 0.62 : 1);
      const k = Math.floor(phase / Math.PI + 0.5); if (k !== footN) { footN = k; if (amp > 0.35) window.dispatchEvent(new CustomEvent('f61step', { detail: { foot: k & 1, run: run && moved / dt > 9 } })); }   // 脚踩到地（腿摆到最前面、最后面那一刻）：脚步声（sound.js）要对拍
    }
    const speed = dt > 0 ? moved / dt : 0;
    amp += ((speed > 0.3 ? 1 : 0) - amp) * Math.min(1, (dt || 0.016) * 9);
    if (lastX === null) heading = yaw + Math.PI;   // 刚出现：背对镜头
    lastX = x; lastZ = z; idleT += dt || 0;
    popT = Math.min(1, popT + (dt || 0.016) * 5);
    const e = 1 - Math.pow(1 - popT, 3);
    near(x, z, dt || 0.016); H = heroes[cur]; root.position.set(x, y, z); H.holder.rotation.y = heading; H.holder.scale.setScalar(0.86 + 0.14 * e);
    animate(H, amp, phase, idleT, run && speed > 9); if (H.flow) { const c = 0.2 + 0.4 * (run ? amp : 0); H.rx.fingers('L', c, 0.2); H.rx.fingers('R', c, 0.2); H.flow.step(dt || 0.016); }
    // 镜头：看着角色胸口上面一点，从身后偏右肩的地方看过去；一路往后试，碰到墙或钻进地面就停在前面
    fwd.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    // 右肩那一点碰到墙（离墙不到 30 厘米）：往身体中间收，最多收到正中间（人自己站的地方一定不碰墙）。以前不管，镜头会站在墙的背面，旁边那面墙整片看穿（2026-12-23 检查）
    //   右肩那里的地比胸口还高（贴着挡土墙站）也算碰到，不然镜头会从草地底下往外看（2026-12-28 检查抓到）
    const okAt = (px, pz) => clearOf(px, pz) && groundAt(px, pz) + 0.25 < y + LOOK_H, sideAt = (yw, ox, oz) => { for (let k = 1; k > 0.01; k -= 0.2) if (okAt(x + ox + Math.cos(yw) * SIDE * k, z + oz - Math.sin(yw) * SIDE * k)) return k; return 0; };
    const D_ = Math.max(0.001, Math.min(0.1, dt || 0.016));   // 一帧多久：夹在 1～100 毫秒（时钟往回跳时不夹的话会算出空的座标，整个画面变黑）
    { const w = sideAt(yaw, 0, 0), q = D_; sideK += w < sideK ? -Math.min(sideK - w, q * 9) : (w - sideK) * (1 - Math.exp(-q * 5)); if (!okAt(x + Math.cos(yaw) * SIDE * sideK, z - Math.sin(yaw) * SIDE * sideK)) sideK = w; }
    fpK += ((want < 1 ? 1 : 0) - fpK) * (1 - Math.exp(-D_ * 10)); const SD = SIDE * (1 - fpK), sx = Math.cos(yaw) * SD * sideK, sz = -Math.sin(yaw) * SD * sideK;   // 用眼睛看：从右肩收到正中间、抬到眼睛的高度
    tgt.set(x + sx, y + LOOK_H + 0.14 * fpK, z + sz);
    // block＝有屋顶的地方（針葉島大木屋）：屋顶、天花板、楼板也挡镜头（以前只管墙，镜头抬高就从屋顶钻出去，2026-12-30）。先留 20 厘米；人贴着墙站、起点就不到 20 厘米时不留；起点自己在墙里就不管
    const roomy = block ? (!block(tgt.x, tgt.y, tgt.z, 0.2) ? 0.2 : !block(tgt.x, tgt.y, tgt.z, 0) ? 0 : -1) : -1;
    // 从胸口往镜头那边最远能退几米（yw 朝哪看、(ox, oz) 人挪了多少、gnd 要不要管地面）
    const reach = (yw, ox, oz, gnd) => {
      const cp = Math.cos(pitch), fx = -Math.sin(yw) * cp, fy = Math.sin(pitch), fz = -Math.cos(yw) * cp, kS = ox || oz || yw !== yaw ? Math.min(sideK, sideAt(yw, ox, oz)) : sideK, bx = x + ox + Math.cos(yw) * SD * kS, bz = z + oz - Math.sin(yw) * SD * kS;
      const hitAt = (d) => { const px = bx - fx * d, pz = bz - fz * d; return !(d > DIST ? clearCam : clearOf)(px, pz) || (gnd && tgt.y - fy * d < groundAt(px, pz) + 0.25) || (roomy >= 0 && block(px, tgt.y - fy * d, pz, roomy)); };
      let ok = hitAt(0.1) ? 0 : 0.1, hit = 0; for (let d = 0.2; d <= want + 1e-3; d += d < 4 ? 0.2 : 0.3) { if (hitAt(d)) { hit = d; break; } ok = d; }
      if (hit) for (let k = 0; k < 5; k++) { const m = (ok + hit) / 2; if (hitAt(m)) hit = m; else ok = m; } else ok = Math.max(0.1, want);
      if (ok > DIST) for (let k = 0; k < 14 && ok > DIST && !clearOf(bx - fx * ok, bz - fz * ok); k++) ok -= 0.3;   // 拉远时中间隔着一棵树没关系，但是镜头自己不能停在树里面
      // 再对半找 5 次，准到 1 厘米以内（2026-12-23：以前一格 0.2 米，贴着斜墙走镜头一跳一跳）
      return ok;
    };
    let ok = reach(yaw, 0, 0, true);
    // 照现在转头、走路的快慢，0.05 / 0.1 秒以后会不会碰到墙：会的话现在就开始拉近（2026-12-23 检查：转很快时来不及拉，镜头会钻进房子里几帧）
    const wy = lastYaw === null || !dt ? 0 : Math.max(-12, Math.min(12, Math.atan2(Math.sin(yaw - lastYaw), Math.cos(yaw - lastYaw)) / dt)); lastYaw = yaw;
    if (dt > 0 && (Math.abs(wy) > 0.3 || speed > 0.3) && moved < 5) for (const q of [0.05, 0.1]) ok = Math.min(ok, reach(yaw + wy * q, (dX / dt) * q, (dZ / dt) * q, false));
    if (!(camD >= 0)) camD = want; camD += ok < camD ? -Math.min((camD - ok) * (1 - Math.exp(-D_ * 20)), 28 * D_) : (ok - camD) * (1 - Math.exp(-D_ * 5));   // 被挡住约 0.15 秒拉近、一秒最多 28 米（以前一帧拉到底，整个画面跳一下），放开了慢慢拉远
    if (roomy >= 0) {   // 慢慢拉近的那几格也不准钻出去：硬挡（屋里是空心的盒子，挡的位置是连着变的，不会跳）
      const at = (d) => block(tgt.x - fwd.x * d, tgt.y - fwd.y * d, tgt.z - fwd.z * d, 0); let a = 0, h = 0; for (let d = 0.1; d < camD + 0.1; d += 0.1) { const e = Math.min(d, camD); if (at(e)) { h = e; break; } a = e; } if (h) { for (let k = 0; k < 6; k++) { const m = (a + h) / 2; if (at(m)) h = m; else a = m; } camD = a; }
    }
    camera.position.set(tgt.x - fwd.x * camD, tgt.y - fwd.y * camD, tgt.z - fwd.z * camD);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    { const q = Math.min(1, Math.max(0, (camD - 0.45) / 0.6)); fadeAll(q * q * (3 - 2 * q)); }   // 1 米以内慢慢淡、45 厘米以内不画（不然整个画面都是后脑勺）
    if (SHADE) { root.updateMatrixWorld(); const F = H.B; SHADE.update({ x, y, z, heading, foot: [F.FootL && F.FootL.bone, F.FootR && F.FootR.bone], groundAt, dt: dt || 0.016, moving: amp > 0.02 || popT < 1 }); }
    return true;
  };
  // 每帧调：不在步行了就把角色和头像收起来
  api.tick = (walking) => { if (SHADE && !walking) SHADE.hide(); if (!walking && shown) { shown = false; root.visible = false; bar.style.display = 'none'; lastX = null; } };
  api.switchTo = switchTo; api.root = root;   // 木屋拍窗玻璃的倒影时要先藏起来（conshell.js）
  // 拍照模式（photo.js）借人：站在哪、朝哪、姿势、淡不淡都由它决定（这时候走路暂停，place 不会被叫到）
  const shade = (at, h, dt, moving) => { const B = heroes[cur].B; root.updateMatrixWorld(true); const off = party ? heroes.filter((H, k) => H && k !== cur && H.holder.visible) : []; for (const H of off) H.holder.visible = false; SHADE.update({ x: at.x, y: at.y, z: at.z, heading: h, foot: [B.FootL && B.FootL.bone, B.FootR && B.FootR.bone], groundAt: gAt, dt, moving }); for (const H of off) H.holder.visible = true; };
  const RIG = {
    get H() { return heroes[cur]; }, animate, get at() { return root.position; }, get heading() { return heading; }, get camD() { return camD; },
    pose(at, h, show) { const H = heroes[cur]; root.visible = show || party; if (party) { H.holder.visible = show; H.holder.position.set(0, 0, 0); spots[cur].visible = false; } root.position.copy(at); H.holder.rotation.y = h; popT = Math.min(1, popT + 0.08); H.holder.scale.setScalar(1 - 0.14 * Math.pow(1 - popT, 3)); H.holder.updateMatrixWorld(true); },
    team(v) { party = !!v; fadeAll(1); heroes.forEach((H, k) => { if (!H) return; H.holder.visible = k === cur; H.holder.position.set(0, 0, 0); H.holder.scale.setScalar(1); spots[k].visible = false; }); popT = 1; },   // 开关队伍
    // 另外两个人站在哪、朝哪、露不露脸、画几成（先叫 pose 再叫这个：位置是跟「操作的那个」比的）
    mate(i, at, h, show, k = 1) { const H = heroes[i]; if (!H || i === cur) return; H.holder.visible = show && k > 0.02; spots[i].visible = H.holder.visible; if (!H.holder.visible) return; H.holder.position.copy(at).sub(root.position); spots[i].position.copy(H.holder.position); spots[i].position.y += 0.03; H.holder.rotation.y = h; H.holder.scale.setScalar(1); HFS[i].value = k; H.holder.updateMatrixWorld(true); },
    fade(v) { HFS[cur].value = v; }, shade(at, h, dt, moving) { if (!SHADE) return; if (at && gAt) shade(at, h, dt, moving); else SHADE.hide(); },
    free() { const H = heroes[cur]; root.visible = shown; H.holder.rotation.y = heading; H.holder.scale.setScalar(1); popT = 1; animate(H, 0, phase, idleT, false); if (SHADE && gAt) shade(root.position, heading, 0.016, true); },
  };
  // 最细的那份：拍照、镜头拉近才换上（第一次要用才载，约 2 MB；没载好以前照旧用平常那份）
  const plain = [], best = []; let wantBest = false;
  const swap = (i, H, keep) => { const o = heroes[i]; if (!H || !o || o === H) return; for (const k of ['position', 'rotation', 'scale']) H.holder[k].copy(o.holder[k]); /* 转向要抄角度：抄 quaternion 的话，转超过 90 度会换成另一种写法，之后改 rotation.y 就朝反方向 */ H.holder.visible = o.holder.visible; o.holder.visible = false; heroes[i] = H; if (H.flow) { if (keep && o.flow) H.flow.take(o.flow); else H.flow.reset(); } };
  // 换之前先在背后编好上色程式：要照「先画到一张中间图」的规格编（照直接画到屏幕编的不能用，换上去会卡两秒多），一格只编一块；拍照要用就不等了
  const pin = (m) => { const q = renderer.properties.get(m).currentProgram, D = renderer.debug, k = D.checkShaderErrors; if (!q) return; D.checkShaderErrors = false; try { q.getUniforms(); } finally { D.checkShaderErrors = k; } };   // 编好的先「收下」：第一次用才收的话，读编译报告一支要等几十毫秒，好几支挤在同一格
  // 每一块先真的画「一个」三角形：显卡第一次画到才会收点、收贴图、做最后的准备，全部挤在换上去那一格会卡 0.3 秒。人放在同一个位置、只画一个三角形，看不出来
  const touch = async (H) => {
    const o = heroes[cur]; if (!shown || !o || o === H || party || root.parent !== scene) return; const A = [], P = H.holder; P.traverse((m) => { if (m.isMesh) A.push([m, m.visible, m.geometry.drawRange.count]); });
    for (const k of ['position', 'rotation', 'scale']) P[k].copy(o.holder[k]); animate(H, 0, 0, 0, false); if (H.flow) { H.flow.reset(); H.flow.step(0.016); } for (const [m] of A) m.visible = false; const all = []; for (const [m] of A) all.push(m);
    try { for (const m of all) { if (heroes[cur] === H || party || wantBest) break; m.visible = true; m.geometry.setDrawRange(0, 3); P.visible = true; await frame1(); await frame1(); m.visible = false; } } finally { for (const [m, v, c] of A) { m.visible = v; m.geometry.setDrawRange(0, c); } P.visible = heroes[cur] === H; }
  };
  const frame1 = () => new Promise((ok) => requestAnimationFrame(ok)), warm = async (H) => {
    if (!renderer || !renderer.compileAsync) return; const rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType }), L = [], seen = new Set(); H.holder.traverse((m) => { if (m.isMesh && !seen.has(m.material)) { seen.add(m.material); L.push(m); } });
    try { for (const m of L) { if (wantBest) break; await frame1(); const o = renderer.getRenderTarget(), kids = m.children; let p; m.children = []; try { renderer.setRenderTarget(rt); p = renderer.compileAsync(m, camera, scene); } finally { m.children = kids; renderer.setRenderTarget(o); } await p; await frame1(); pin(m.material); } if (SHADE && SHADE.warm) await SHADE.warm(H.holder, frame1, pin); if (H.fine === 2) await touch(H); } catch (e) { console.warn('先编上色程式没编成', e && e.message); } rt.dispose();
  };
  const loadBest = (i) => {
    const w = WHO[i]; if (best[i] !== undefined) return; best[i] = null;
    glb(w.photo).then(async (g) => { const H = setup(g, w, 2); H.holder.visible = false; const a = armsOf[ARMS[w.id].file]; if (a) attachArms(H, a); plain[i] = heroes[i]; if (!wantBest) await warm(H); best[i] = H; if (wantBest && !party) swap(i, H); }, (e) => { best[i] = undefined; NEAR.wait = 30; console.warn('最细的那份载不到，用平常那份', e && e.message); });
  };
  api.photo = (on) => {
    wantBest = on; NEAR.t = 0; if (party) return; WHO.forEach((w, i) => { if (!w.photo || !heroes[i] || !heroes[i].fine) return; if (!on) { if (plain[i]) swap(i, plain[i]); } else if (best[i]) swap(i, best[i]); else loadBest(i); });
  };
  // 走路时镜头拉近（2.3 米内）换最细、退到 2.7 米外换回（2026-12-30 层主）。最细那份一格多画约 12 万个三角形，所以：
  //   本来就很重的地方（转移门广场、码头）不换；画的太多（快到 120 万）不换、换了才超过就马上换回、那附近不再换；打王、手机不换。?near=0＝关掉
  const NEAR = { on: params.get('near') !== '0' && !matchMedia('(pointer: coarse)').matches, t: 0, wait: 0, peak: 0, tri: 0, ban: [[-2130, -720, 190]] };
  if (renderer) { const r0 = renderer.info.reset; renderer.info.reset = function () { NEAR.tri = Math.max(NEAR.tri, renderer.info.render.triangles / 1e4); return r0.call(this); }; }   // 每格归零以前记下上一格一共画了几万个
  const allPlain = () => { NEAR.t = 0; if (!wantBest) plain.forEach((H, i) => { if (H && heroes[i] === best[i]) swap(i, H, true); }); };
  let live = 0;
  const near = (x, z, dt) => {
    if (live >= 0 && (live += dt) > 1) { live = -1; (async () => { for (const q of heroes) if (q && q.fine === 1 && q !== heroes[cur]) await warm(q); })(); }   // 走路开始一秒后，把还没露脸的精细版先备好：第一次按 3 换成有纪才不会卡一秒
    const H = heroes[cur]; if (wantBest || !H || !H.fine || !H.who.photo) return; const tri = NEAR.tri > 250 ? 0 : NEAR.tri /* 背后烤图、开场准备的那几格不算 */, out = root.parent !== scene || party || !NEAR.on, no = NEAR.ban.some((b) => Math.hypot(x - b[0], z - b[1]) < b[2]);
    NEAR.tri = 0; NEAR.peak = Math.max(tri, NEAR.peak * Math.exp(-dt / 20)); NEAR.wait = Math.max(0, NEAR.wait - dt);
    if (H.fine === 2) { const over = tri > 119; if (over) NEAR.ban.push([x, z, 60]); if (out || no || over || camD > 2.7) { swap(cur, plain[cur], true); NEAR.t = 0; NEAR.peak -= 12; } return; }
    if (out || no || NEAR.wait || NEAR.peak > 106 || camD > 2.3 || camD < 0.6) { NEAR.t = 0; return; }
    if ((NEAR.t += dt) < 0.25) return; if (best[cur]) swap(cur, best[cur], true); else loadBest(cur);
  };
  api.rig = () => (shown && heroes[cur] ? RIG : null);
  api.probe = () => ({ enabled: true, loaded: heroes.filter(Boolean).length, armed: heroes.filter((H) => H && H.arms).length, cur: WHO[cur] && WHO[cur].id, shown, heading, amp: +amp.toFixed(2), camD: +camD.toFixed(2), want: +want.toFixed(2), fine: heroes[cur] ? heroes[cur].fine : 0, near: { ...NEAR, ban: NEAR.ban.length }, shade: SHADE && SHADE.probe(), bones: heroes[cur] ? Object.keys(heroes[cur].B).length : 0 });
  Object.defineProperty(api, 'shown', { get: () => shown });
  Object.defineProperty(api, 'seen', { get: () => shown && root.visible });   // 真的有画出来（拍照模式可以把角色关掉）：地上的火光影子照这个
  Object.defineProperty(api, 'at', { get: () => (shown ? root.position : null) });   // 角色现在站在哪（脚底）；没显示＝null
  return api;
}
