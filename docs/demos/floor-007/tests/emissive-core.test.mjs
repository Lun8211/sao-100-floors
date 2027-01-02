// emissive-core.test.mjs — 發光芯分層輕量測試
// 跑法：node docs/demos/floor-007/tests/emissive-core.test.mjs
// 斷言：後綴齊全、core emissive 非 0、body/frame emissive 為 0、
// 日夜只切 core 參數表、合批 mesh/caster 計數、隔離與 rollback 開關解析。
import { readFileSync } from 'node:fs';
import {
  CORE_LAYERS, CORE_INTENSITY_BY_SKY, CORE_LEVELS, CRYSTAL_MATERIAL_PARAMS,
  CRYSTAL_RING, layerNamesFor, crystalInstanceName, parseCoreFlags,
} from '../emissive-core.js';

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${detail ? ' ' + detail : ''}`);
};

// 命名後綴齊全：同前綴 _body/_core/_frame
check('layer suffixes', JSON.stringify(layerNamesFor('crystal_03')) ===
  JSON.stringify(['crystal_03_body', 'crystal_03_core', 'crystal_03_frame']));
check('instance names unique', new Set(
  Array.from({ length: CRYSTAL_RING.count }, (_, i) => CORE_LAYERS.map((l) => crystalInstanceName(i, l))).flat(),
).size === CRYSTAL_RING.count * 3);

// 材質職責：core emissive 非 0，body/frame emissive 為 0（調亮不洗白的前提）
check('core emissive non-zero', CRYSTAL_MATERIAL_PARAMS.core.emissive !== 0);
check('body emissive zero', CRYSTAL_MATERIAL_PARAMS.body.emissive === 0 &&
  CRYSTAL_MATERIAL_PARAMS.body.emissiveIntensity === 0);
check('frame emissive zero', CRYSTAL_MATERIAL_PARAMS.frame.emissive === 0 &&
  CRYSTAL_MATERIAL_PARAMS.frame.emissiveIntensity === 0);

// 日夜參數表：白天關、夜晚亮，與天空時間表的水晶強度一致；夜間上限 1.5，避免霓虹感
check('sky table day off / night on',
  CORE_INTENSITY_BY_SKY.morning === 0 && CORE_INTENSITY_BY_SKY.noon === 0 &&
  CORE_INTENSITY_BY_SKY.golden === 0.7 && CORE_INTENSITY_BY_SKY.night === 1.35);
const indexSrc = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
for (const [key, v] of Object.entries(CORE_INTENSITY_BY_SKY)) {
  const m = indexSrc.match(new RegExp(`${key}:\\s*\\{[^}]*crystal: ([0-9.]+)`));
  check(`sky table matches index ${key}`, m && Number(m[1]) === v, m ? `index=${m[1]}` : 'not found');
}
check('index day/night drives core only', indexSrc.includes('crystalFx.setSkyTime(key)'));

// 亮度掃描三檔遞增
check('core levels ascending', CORE_LEVELS.low < CORE_LEVELS.mid && CORE_LEVELS.mid < CORE_LEVELS.high);

// 開關解析：隔離 / 亮度覆寫 / rollback / 非法值降級
check('flags isolate', parseCoreFlags('?coreLayer=core').isolate === 'core');
check('flags isolate invalid -> null', parseCoreFlags('?coreLayer=nope').isolate === null);
check('flags level', parseCoreFlags('?coreLevel=high').level === CORE_LEVELS.high);
check('flags rollback', parseCoreFlags('?coreLayering=0').layering === false);
check('flags default layering on', parseCoreFlags('').layering === true);

// 合批計數（同口徑：mesh 數＝主 pass draw 數估計，未含 frustum culling）
// 分層前：16 顆逐件 mesh、16 caster；分層後：3 層 InstancedMesh、core 不投陰影。
const before = { meshes: CRYSTAL_RING.count, casters: CRYSTAL_RING.count };
const after = { meshes: CORE_LAYERS.length, casters: CORE_LAYERS.filter((l) => l !== 'core').length };
check('batched meshes 16 -> 3', before.meshes === 16 && after.meshes === 3);
check('shadow caster draws 16 -> 2 (core excluded)', before.casters === 16 && after.casters === 2);
const coreSrc = readFileSync(new URL('../emissive-core.js', import.meta.url), 'utf8');
check('core castShadow off in code', coreSrc.includes("im.castShadow = layer !== 'core'"));
check('scenery wires crystal ring', readFileSync(new URL('../scenery.js', import.meta.url), 'utf8')
  .includes('buildCrystalRing(THREE, casino, coreFlags)'));

console.log(failed ? `\n${failed} FAIL` : '\nALL OK');
process.exit(failed ? 1 : 0);
