// 第 7 層最小圖鑑：借 floor-041 showcase 機制（hash 路由、按需渲染、手寫軌道相機、
// 量測顯示），自寫實作，署名 @michaelthwan。three 與第 7 層共用 floor-041 那份。
import * as THREE from '../../floor-041/three.module.min.js';
import { catalogue, previewLibrary } from './registry.js';

const $ = (id) => document.getElementById(id);
const canvas = $('view'), listEl = $('list'), statsEl = $('stats'), titleEl = $('title'), msgEl = $('msg');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.localClippingEnabled = true;
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x10151c);
const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 500);
scene.add(new THREE.HemisphereLight(0xdfeaff, 0x33402e, 0.9));
const sun = new THREE.DirectionalLight(0xfff2dd, 2.2);
sun.position.set(18, 30, 12);
sun.castShadow = true;
scene.add(sun);
const stage = new THREE.Mesh(
  new THREE.CylinderGeometry(1, 1, 0.08, 48),
  new THREE.MeshStandardMaterial({ color: 0x2a3442, roughness: 0.9 }),
);
stage.receiveShadow = true;
scene.add(stage);

const getPreview = previewLibrary(THREE);
const state = { id: 'hall', form: 0, yaw: 0.7, pitch: 0.45, zoom: 1, wire: false, clip: false, current: null, animating: false };
const clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 10);

function resize() {
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  renderer.setSize(w, h, false);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.55));
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

function render() {
  const cur = state.current;
  if (!cur) return;
  const span = Math.max(cur.size.x, cur.size.y, cur.size.z, 0.001);
  const dist = (span * 2.4) / state.zoom;
  const targetY = cur.size.y * 0.45;
  camera.position.set(
    Math.sin(state.yaw) * Math.cos(state.pitch) * dist,
    targetY + Math.sin(state.pitch) * dist,
    Math.cos(state.yaw) * Math.cos(state.pitch) * dist,
  );
  camera.lookAt(0, targetY, 0);
  stage.scale.set(span * 0.85, 1, span * 0.85);
  stage.position.y = -0.04;
  sun.shadow.camera.left = sun.shadow.camera.bottom = -span;
  sun.shadow.camera.right = sun.shadow.camera.top = span;
  sun.shadow.camera.updateProjectionMatrix();
  clipPlane.constant = cur.size.y * 0.78;
  renderer.clippingPlanes = state.clip ? [clipPlane] : [];
  renderer.render(scene, camera);
}

function applyWireframe(on) {
  state.current?.model.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if ('wireframe' in m) m.wireframe = on;
  });
}

let raf = 0;
function tick(now) {
  if (!state.animating || !state.current?.update) return;
  try {
    state.current.update(now / 1000);
  } catch (err) {
    console.warn('圖鑑：NPC update 失敗，停用動畫', err);
    state.animating = false;
    msgEl.textContent = '動畫 update 失敗，已停用（參數語意待實測）。';
    return;
  }
  render();
  raf = requestAnimationFrame(tick);
}
function setAnimating(on) {
  state.animating = on && !!state.current?.update;
  cancelAnimationFrame(raf);
  if (state.animating) raf = requestAnimationFrame(tick);
  $('anim').setAttribute('aria-pressed', String(state.animating));
}

// request token 防競態：快速連點／hash 連跳時，只有最後一次 choose 可以
// 上場景、寫訊息與同步清單／hash；先發後到的舊請求直接丟棄，不覆蓋新選擇。
let chooseRequest = 0;
async function choose(id, form = state.form) {
  const request = ++chooseRequest;
  const entry = catalogue.find((e) => e.id === id) ?? catalogue[0];
  state.id = entry.id;
  state.form = Math.min(form, entry.forms.length - 1);
  msgEl.textContent = '載入中…';
  try {
    const preview = await getPreview(entry.id, state.form);
    if (request !== chooseRequest) return;
    if (state.current) scene.remove(state.current.model);
    state.current = preview;
    scene.add(preview.model);
    titleEl.textContent = `${preview.label}（${entry.en}）`;
    statsEl.textContent = [
      `mesh ${preview.meshes}`, `三角形 ${preview.triangles.toLocaleString()}`,
      `shadow caster ${preview.casters}`, `光源 ${preview.lights}`,
      `尺寸 ${preview.size.x.toFixed(1)}×${preview.size.y.toFixed(1)}×${preview.size.z.toFixed(1)} m`,
    ].join('　');
    msgEl.textContent = '';
    applyWireframe(state.wire);
    renderDetail(entry);
    setAnimating(state.animating);
    render();
  } catch (err) {
    if (request !== chooseRequest) return;
    console.warn('圖鑑載入失敗', err);
    msgEl.textContent = `載入失敗：${err.message}（本地快照缺大廳／NPC 檔時屬預期，推送後在 repo 內可開）`;
  }
  if (request !== chooseRequest) return;
  for (const btn of listEl.children) btn.setAttribute('aria-pressed', String(btn.dataset.id === state.id));
  $('form').textContent = `造型：${entry.forms[state.form]}`;
  $('form').disabled = entry.forms.length < 2;
  if (location.hash.slice(1) !== state.id) history.replaceState(null, '', `#${state.id}`);
}

// 搜尋／地區篩選與詳情：只用 textContent 組字串，不用 innerHTML 拼資料。
const searchEl = $('search'), regionEl = $('region'), detailEl = $('detail');
const entryByButton = new Map();
function applyFilter() {
  const q = (searchEl?.value ?? '').trim().toLowerCase();
  const region = regionEl?.value ?? '';
  let visible = 0;
  for (const [btn, entry] of entryByButton) {
    const hay = [entry.slug, entry.name, entry.en, entry.region].filter(Boolean).join(' ').toLowerCase();
    btn.hidden = !((!q || hay.includes(q)) && (!region || entry.region === region));
    if (!btn.hidden) visible++;
  }
  if (msgEl) msgEl.textContent = visible ? '' : '無符合條目';
}
function renderDetail(entry) {
  if (!detailEl) return;
  const lines = [
    `名稱：${entry.name}`, `slug：${entry.slug ?? '—'}`, `地區：${entry.region ?? '—'}`,
    `陣營：${entry.faction ?? '—'}`, `連結：${(entry.links ?? []).join('、') || '—'}`,
  ];
  if (entry.poi) {
    lines.push(`主持：${entry.poi.controller}`, `常駐：${(entry.poi.residents ?? []).join('、') || '—'}`,
      `習慣破綻：${entry.poi.habitTell}`, `下一步線索：${entry.poi.nextMoveClue}`);
  }
  detailEl.replaceChildren(...lines.map((t) => { const d = document.createElement('div'); d.textContent = t; return d; }));
}
searchEl?.addEventListener('input', applyFilter);
regionEl?.addEventListener('change', applyFilter);

for (const entry of catalogue) {
  const btn = document.createElement('button');
  btn.textContent = entry.name;
  btn.dataset.id = entry.id;
  btn.setAttribute('aria-pressed', 'false');
  btn.addEventListener('click', () => choose(entry.id, 0));
  entryByButton.set(btn, entry);
  listEl.append(btn);
}
applyFilter();
$('form').addEventListener('click', () => choose(state.id, state.form === 0 ? 1 : 0));
$('wire').addEventListener('click', (e) => { state.wire = !state.wire; e.currentTarget.setAttribute('aria-pressed', String(state.wire)); applyWireframe(state.wire); render(); });
$('clip').addEventListener('click', (e) => { state.clip = !state.clip; e.currentTarget.setAttribute('aria-pressed', String(state.clip)); render(); });
$('anim').addEventListener('click', () => setAnimating(!state.animating));
$('reset').addEventListener('click', () => { state.yaw = 0.7; state.pitch = 0.45; state.zoom = 1; render(); });

let drag = null;
canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  state.yaw -= (e.clientX - drag.x) * 0.008;
  state.pitch = THREE.MathUtils.clamp(state.pitch + (e.clientY - drag.y) * 0.006, 0.04, 1.47);
  drag = { x: e.clientX, y: e.clientY };
  render();
});
canvas.addEventListener('pointerup', () => { drag = null; });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); state.zoom = THREE.MathUtils.clamp(state.zoom * (e.deltaY < 0 ? 1.12 : 0.89), 0.25, 6); render(); }, { passive: false });
addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') state.yaw += 0.12;
  else if (e.key === 'ArrowRight') state.yaw -= 0.12;
  else if (e.key === 'ArrowUp') state.pitch = Math.min(1.47, state.pitch + 0.08);
  else if (e.key === 'ArrowDown') state.pitch = Math.max(0.04, state.pitch - 0.08);
  else if (e.key === '+' || e.key === '=') state.zoom = Math.min(6, state.zoom * 1.12);
  else if (e.key === '-') state.zoom = Math.max(0.25, state.zoom * 0.89);
  else return;
  render();
});
addEventListener('resize', () => { resize(); render(); });
addEventListener('hashchange', () => choose(location.hash.slice(1) || 'hall', 0));

resize();
choose(location.hash.slice(1) || 'hall', 0);
