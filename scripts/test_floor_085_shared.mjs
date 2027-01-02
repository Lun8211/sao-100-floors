// 第 24 層與第 85 層共用的項目只能有一份來源。第 85 層停止引用、或自己另寫同名檔案／同名匯出時，這個測試會失敗。
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { basename, posix } from 'node:path';
import test from 'node:test';

const DOCS = new URL('../docs/', import.meta.url), HERE = 'demos/floor-085/';
// 新增共用項目時加一列：路徑（相對 docs/）→ 第 85 層必須引用的名稱
const SHARED = {
  'shared/phone/orient.js': ['watchOrientation'],
  'shared/phone/zoom.js': ['stopZoom'],
  'shared/phone/sound.js': ['unlockOnTap', 'playWhenSilent', 'pauseInBackground'],
  'shared/dynres/dynres.js': ['createDynres'],
  'shared/dynres/quality.js': ['initialQuality', 'sampleQuality'],
  'shared/fps-meter/fps-meter.js': ['createFpsMeter'],
  'shared/camera/see-through.js': ['createSeeThrough'],
  'shared/camera/follow-camera.js': ['clearDistance'],
  'shared/feel/feel.js': [],
  'shared/assets/assets.js': ['createAssets'],
  'shared/models/texture-budget.js': ['limitTextures', 'shareTextures', 'shareSources'],
  'shared/texture-rest/texture-rest.js': ['createPlaceRest'],
  'shared/texture-rest/lean-shadow.js': ['leanShadow'],
  'shared/outline/target.js': ['createTargetOutline'],
  'shared/anime/people-light.js': ['lightPeople', 'lightBeast', 'setPeopleLight'],
  'shared/avatar/expression.js': [],
  'shared/group-photo/group-photo.js': ['createGroupPhoto'],
  'shared/status-hud/status-hud.js': ['createStatusHud'],
  'shared/status-hud/frame.js': ['createHudFrame'],
  'shared/status-hud/menu-frame.js': ['createMenuFrame'],
  'shared/aincrad-save/floor-save.js': ['createFloorSave', 'bufferSave'],
  'shared/water/water-material.js': [],
  'shared/life-skills/life-skills.js': ['createInventory'],
  'shared/quest-log/quest-log.js': ['createQuestLog'],
  'shared/shop/shop.js': ['createShop'],
  'shared/interact/target.js': ['createInteractTargets'],
  'shared/status/status.js': ['createStatus'],
  'shared/ground-warn/ground-warn.js': ['createGroundWarn'],
  'shared/ground-warn/ground-drape.js': ['drapeGroundWarn'],
  'shared/elite/elite.js': ['ELITE', 'FIELD', 'createElites', 'stronger'],
  'shared/elite/elite-look.js': ['createEliteLook'],
  'shared/outline/outline.js': ['createOutline'],
  'shared/sword-trail/sword-trail.js': ['createSwordTrail'],
  'shared/town-life/index.js': ['createTownCrowd', 'fit', 'routeFrom'],
  'shared/near-weather/near-weather.mjs': ['createNearWeather'],
  'shared/burst/burst-cinema.js': ['createCinema'],
  'shared/burst/burst-overlay.js': ['createBurstOverlay'],
  'demos/floor-024/hero-shade.js': ['loadHero', 'outlineOnly'],
  'demos/floor-024/sfx.js': ['voice'],
  'demos/floor-024/strike-sound.js': ['createStrikeSound'],
  'demos/floor-024/combat-sfx.js': ['bankOf'],
  'demos/floor-024/mover.js': ['stickRuns', 'walkShare'],
  'demos/floor-024/group-poses.js': ['groupPoses', 'poseFor'],
  'demos/floor-024/gait.js': ['gaits', 'createGait'],
  'demos/floor-024/poses.js': ['createPoser'],
  'demos/floor-024/moves.js': ['begin', 'lengthOf', 'poseAt'],
};

const read = (path) => readFileSync(new URL(path, DOCS), 'utf8');
const names = (list) => list.split(',').map((s) => s.trim()).filter(Boolean);
/** 檔案引用的 [路徑, 原名稱們] */
function imports(src) {
  const out = [];
  for (const [, what, from] of src.matchAll(/^\s*(?:import|export)\s+([^;'"]*?)\s*from\s*['"](\.[^'"]+)['"]/gm)) {
    const braces = what.match(/\{([^}]*)\}/);
    out.push([posix.join(HERE, from), braces ? names(braces[1]).map((n) => n.split(/\s+as\s+/)[0]) : []]);
  }
  return out;
}
/** 檔案自己定義並匯出的名稱；`export … from` 是轉送，不算 */
function exportsOf(src) {
  const out = [...src.matchAll(/^export\s+(?:default\s+)?(?:async\s+)?(?:function\*?|class|const|let|var)\s+([\w$]+)/gm)].map((m) => m[1]);
  for (const [, list] of src.matchAll(/^export\s*\{([^}]*)\}(?!\s*from)/gm)) out.push(...names(list).map((n) => n.split(/\s+as\s+/).pop()));
  return out;
}
/** files：{檔名: 內容}；回傳問題清單 */
function problems(files) {
  const out = [], used = new Map(), own = Object.entries(files).map(([file, src]) => [file, imports(src), new Set(exportsOf(src))]);
  for (const [, list] of own) for (const [path, what] of list) used.set(path, [...(used.get(path) || []), ...what]);
  for (const [path, need] of Object.entries(SHARED)) {
    if (!used.has(path)) out.push(`沒有引用 ${path}`);
    else for (const n of need) if (!used.get(path).includes(n)) out.push(`沒有引用 ${path} 的 ${n}`);
    const theirs = exportsOf(read(path));
    for (const [file, list, mine] of own) {
      // 同名檔案只有在它本身引用共用檔（只放本層數值）時才可以
      if (file === basename(path) && !list.some(([p]) => p === path)) out.push(`${file} 與 ${path} 同名，卻沒有引用它`);
      for (const n of theirs) if (mine.has(n)) out.push(`${file} 自己匯出 ${n}，應改用 ${path}`);
    }
  }
  return out;
}
const floor = () => Object.fromEntries(readdirSync(new URL(HERE, DOCS)).filter((f) => f.endsWith('.js')).map((f) => [f, read(HERE + f)]));

test('第 85 層引用每個共用項目，沒有自己的複本', () => {
  assert.deepEqual(problems(floor()), []);
});

test('停止引用、同名檔案、同名匯出都會被抓到', () => {
  const files = floor();
  const cut = Object.fromEntries(Object.entries(files).map(([f, s]) => [f, s.replaceAll('../../shared/dynres/dynres.js', './mine.js')]));
  assert.deepEqual(problems(cut), ['沒有引用 shared/dynres/dynres.js']);
  assert.deepEqual(problems({ ...files, 'group-poses.js': 'export const other = 1;' }), ['group-poses.js 與 demos/floor-024/group-poses.js 同名，卻沒有引用它']);
  assert.deepEqual(problems({ ...files, 'mine.js': 'export function createTargetOutline() {}' }), ['mine.js 自己匯出 createTargetOutline，應改用 shared/outline/target.js']);
});
test('桐人褲子內縮只有第 24 層一份，本層載入後呼叫', () => {
  const read = (f) => readFileSync(new URL(`../docs/demos/${f}`, import.meta.url), 'utf8');
  assert.match(read('floor-024/kirito.js'), /export function tuckSeat\(/);
  assert.match(read('floor-085/hero.js'), /entry\.mod\.tuckSeat\?\.\(T, face\)/);
});
