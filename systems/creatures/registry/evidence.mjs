// ai_assisted: true · human_reviewed: false
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { submissions } from './provenance.mjs'

export function audit({ id, author, commit, license, program, sources, credit }) {
  const [pr, login, checkbox = false] = submissions[commit.slice(0, 8)] || []
  const submission = pr ? { pr, contributor: '@' + login, dual_license_checked: checkbox } : null
  const lead = pr ? '#' + pr : commit.slice(0, 7)
  const review = {
    author_basis: author ? credit : null,
    author_gap: author ? null : '主檔與來源未明示素材作者，提交者不能取代署名',
    author_next: author ? '核對改作署名與貢獻範圍' : '回查 ' + lead + ' 的製作紀錄與原始素材署名',
    rights_basis: program ? 'LICENSE §2（原始碼）' : license ? credit : null,
    rights_gap: program ? '程式條款未逐件涵蓋輸出網格、貼圖與外部依賴'
      : license ? '已有條款，未核准本版本跨層再利用' : '缺少逐檔授權證據',
    rights_next: program ? '逐一核對造型與更新程式的外部資產、署名及輸出物'
      : '依來源比對版本、署名、修改及再散布條件',
  }
  if (id === 'boss-sakuga-rigged') {
    review.rights_basis = credit
    review.rights_next = '確認生成時 Tripo 免費方案容許的再散布條件，未確認前不提供下載'
  }
  if (id === 'tidal_shore_crab_baked') review.rights_next = '回查 #301 烘焙前的網格、材質來源及逐檔授權'
  if (id === 'monster_reedshade_wolf') review.production_note = '#456 說明由 Claude Code 以 Blender 腳本製作'
  if (id === 'proc_028_pack') review.production_note = '程式標明 Claude 協作及審校者 @clktease'
  if (id === 'proc_054_beetle') review.production_note = 'demos/floor-054/README.md 的花庭甲與捲瓣甲製作紀錄列出樓層作者、團隊與 AI 分工，單件造型署名待核對'
  if (id === 'proc_068_hound' || id === 'proc_003_spider') review.rights_basis = 'MIT · ' + credit
  if (['boss_illfang', 'minion_kobold_sentinel'].includes(id)) review.rights_basis = 'assets/models/manifest.yaml'
  if (id === '035') review.production_note = '原作 @CyberNovaPixelPulse，團隊自製模型與動作，#473 為搬遷'
  const low = sources.find(s => s.glb?.detail === 'low')
  const lod = low ? {
    main: sources[0].path, low: low.path,
    same_joint_layout: sources[0].glb.rig_layout !== null && sources[0].glb.rig_layout === low.glb.rig_layout,
    retarget_verified: false,
  } : null
  return { submission, review, lod }
}

// A proxy describes a test fixture, not a second model or an approved species.
export function proxies(catalog, assets) {
  const base = 'floors/floor-032/cloudfall/cloudrise/records/'
  const read = name => JSON.parse(readFileSync(new URL('../../../' + base + name + '.json', import.meta.url)))
  const { species, version } = read('species')
  const habitats = [...read('habitat-surface').habitats, ...read('habitat-below').habitats]
  const ids = new Set(species.map(s => s.id))
  assert.equal(ids.size, species.length, 'duplicate proxy')
  assert.equal(new Set(habitats.map(h => h.id)).size, habitats.length, 'duplicate habitat')
  for (const h of habitats) assert.ok(ids.has(h.species), 'unknown proxy habitat ' + h.id)
  const entries = new Map(catalog.entries.map(e => [e.id, e]))
  const rows = species.map(s => {
    if (s.aclRef) {
      const entry = entries.get(s.id)
      assert.equal(entry?.ref, s.aclRef, 'check proxy ID ' + s.id)
      assert.equal(entry.name, s.name, 'check proxy name ' + s.id)
    }
    const related = assets.filter(a => s.aclRef && a.species_ref === s.aclRef)
    return {
      id: s.id, name: s.name, design: s.aclRef ?? null, rig_label: s.rig,
      habitats: habitats.filter(h => h.species === s.id).map(h => h.id),
      related_assets: related.map(a => a.asset_id),
    }
  })
  return { purpose: 'spatial_test_only', base, version, rows }
}

// Snapshot of the proposed replacement files only. No PR files are loaded at runtime.
const revision495 = {
  "monster_goblin": {
    "shared/models/monsters/monster_goblin.glb": "282601ae45ed874716e433583c2ba3ac6a2a085bc252ba65262f600ce44f1b5f",
    "shared/models/monsters/monster_goblin_low.glb": "fd104c2a3793ba33d27c512dcfd405916cdea7faad98b3885f4193d2c7299103"
  },
  "monster_perch": {
    "shared/models/monsters/monster_perch.glb": "b15292eb7b136b12943214fbe4e791cbf67ecd959f34be9daf32b4a888b23a43",
    "shared/models/monsters/monster_perch_low.glb": "c6693ed450690443c23dc3e1c7fab33cbd7709737bd9a6a1ad6c6f4b5090bac7"
  },
  "monster_lockguard": {
    "shared/models/monsters/monster_lockguard.glb": "3566d969682d594b7dbafac2b0f44ce897ea00876bd05ab2bfa3bde2d02d3d6c",
    "shared/models/monsters/monster_lockguard_low.glb": "0f0609ef91949ad5bb8d07a65abc29ef94a97a0e0ea9a6bc2890057804969420"
  }
}

export function revision(id, sources) {
  if (!Object.hasOwn(revision495, id)) return null
  const files = revision495[id]
  const matches = Object.entries(files).every(([path, hash]) =>
    sources.some(s => s.path === path && s.glb?.sha256 === hash))
  return { pr: 495, head: 'db5a74204086a0c1c59276bda0c2e9f67051dbc7', files, matches }
}
