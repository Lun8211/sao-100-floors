// ai_assisted: true · human_reviewed: true
// Evidence inventory only. Never writes a species record or a release approval.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { inventory } from '../docs/creature-library/inventory.mjs'
import { modelRows } from '../docs/creature-library/catalog/data.mjs'
import { version, reference, modelHash, floors } from '../docs/creature-library/kit/config.mjs'
import { sources as kitFiles } from '../docs/creature-library/trial/packet.mjs'
import { audit, proxies, revision } from '../systems/creatures/registry/evidence.mjs'
import { additions } from '../systems/creatures/registry/provenance.mjs'

export const output = new URL('../docs/creature-library/registry/registry.json', import.meta.url)
const file = path => readFileSync(new URL('../docs/' + path, import.meta.url))
const json = name => JSON.parse(file('creature-library/catalog/' + name + '.json'))
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const slug = id => id.replaceAll('-', '_')

// Named authors are transcribed only where the source identifies them.
const credits = {
  'vinish-sword-master': 'vinish.dev',
  'boss-sakuga-rigged': 'James（@clktease）',
  proc_068_hound: '@5000user5000',
  '035': 'SAO 100 Floors Contributors',
}

// GLB clips alone miss runtime-driven movement. Keep these separate from baked animations.
const drivers = {
  'boss-sakuga-rigged': ['demos/floor-028/wolf-rig.js', 'function update(st)'],
  tidal_shore_crab_baked: ['demos/floor-015/world-ecology.js', 'crabIm.setMatrixAt(i, dummy.matrix)'],
}

// Count each mesh primitive once. Node instances and runtime batching are separate.
function glbStats(bytes) {
  const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)))
  let triangles = 0
  for (const mesh of gltf.meshes) {
    for (const part of mesh.primitives) {
      const count = gltf.accessors[part.indices ?? part.attributes.POSITION].count
      const mode = part.mode ?? 4
      if (mode === 4) triangles += Math.floor(count / 3)
      if (mode === 5 || mode === 6) triangles += Math.max(0, count - 2)
    }
  }
  // Fingerprint ordered joint labels and parent indices, never claim rig compatibility.
  const parent = new Map()
  gltf.nodes?.forEach((node, i) => node.children?.forEach(c => parent.set(c, i)))
  const layout = gltf.skins?.map(({ joints }) => joints.map(index => {
    let up = parent.get(index)
    const seen = new Set()
    while (up !== undefined && !joints.includes(up)) {
      assert.ok(!seen.has(up), 'cyclic node hierarchy')
      seen.add(up)
      up = parent.get(up)
    }
    return [gltf.nodes[index].name ?? null, joints.indexOf(up)]
  }))
  return {
    rig_layout: layout?.length ? digest(JSON.stringify(layout)) : null,
    bytes: bytes.length, triangles, materials: gltf.materials?.length ?? 0,
    image_formats: [...new Set((gltf.images || []).map(i => i.mimeType ?? 'unknown'))],
    required_extensions: gltf.extensionsRequired ?? [],
    joints: new Set(gltf.skins?.flatMap(s => s.joints)).size,
    clips: (gltf.animations || []).map((a, i) => a.name || '#' + (i + 1)),
  }
}

function trial() {
  const catalog = json('entries')
  const entry = catalog.entries.find(r => r.ref === reference)
  assert.equal(entry?.status, 'working')
  const path = 'creature-library/kit/bud-hare.glb'
  assert.equal(digest(file(path)), modelHash)
  const bytes = file(path)
  const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)))
  return {
    id: entry.id, name: entry.name, floors: catalog.floors, format: '試接包', stage: '可跨層試接',
    model: {
      path, source: 'creature-library/kit/README.md', license: 'CC BY-SA 4.0 / MIT',
      joints: gltf.skins[0].joints.length, clips: gltf.animations.map(a => a.name),
    },
  }
}

function register({ id, name, model, format, stage, floors: ranges }) {
  const kit = format === '試接包'
  const program = Boolean(model.sources)
  const placeholder = stage === '共用替身'
  const behavior = kit || stage === '程式行為'
  const driver = drivers[id]
  const animation = model.clips?.length ? 'embedded' : (driver || stage === '程式動作') ? 'procedural' : null
  const sources = program ? model.sources : [{ path: model.path }]
  if (driver) {
    const [path, anchor] = driver
    const line = file(path).toString().split('\n').findIndex(s => s.includes(anchor)) + 1
    assert.ok(line, 'Missing driver: ' + path)
    sources.push({ path, line, anchor })
  }
  if (model.low) {
    assert.notEqual(model.path, model.low.path, 'Duplicate main/low path: ' + model.path)
    sources.push({ path: model.low.path })
  }
  if (kit) for (const item of kitFiles) sources.push({ path: 'creature-library/kit/' + item })
  const path = sources[0].path
  const [commit, contributor] = additions[path] || []
  assert.match(commit || '', /^[0-9a-f]{40}$/, 'Missing file provenance: ' + path)
  const author = credits[id] || null
  const credit = model.source || path
  if (author) assert.ok(file(credit).toString().includes(author), 'Check credit: ' + credit)
  const origin = path.match(/^demos\/floor-(\d{3})\//)?.[1]
  const hashes = [...new Set(sources.map(s => s.path))].map(p => {
    const bytes = file(p)
    const binary = p.endsWith('.glb')
    const sha256 = digest(binary ? bytes : bytes.toString().replaceAll('\r\n', '\n'))
    if (binary) {
      const src = sources.find(s => s.path === p)
      src.glb = { detail: p === model.low?.path ? 'low' : 'main', sha256, ...glbStats(bytes) }
    }
    return [p, sha256]
  })
  const license = model.license.includes('待') ? null : model.license
  return {
    asset_id: kit ? 'f032_bud_hare' : slug(id),
    catalog_id: id, name, format, stage,
    source_version: 'sha256:' + digest(JSON.stringify(hashes)),
    release_version: kit ? version : null,
    species_ref: kit ? reference : null,
    level: placeholder ? null : behavior ? 'L3' : animation ? 'L2' : 'L1',
    capabilities: {
      model: placeholder ? 'placeholder' : program ? 'procedural' : 'glb',
      joints: model.joints ?? null, animation, clips: model.clips ?? null,
      behavior: behavior ? 'source' : null,
      floor_verified: false, cross_floor_verified: false, rights_verified: false,
    },
    author, credit_source: credit, file_addition: { commit, contributor },
    ...audit({ id, author, commit, license, program, sources, credit }),
    revision: revision(id, sources),
    license,
    license_note: model.license,
    origin_floor: kit ? 32 : origin ? Number(origin) : null,
    applicable_floors: kit || (!program && model.path.startsWith('shared/models/')) || id === 'minion_kobold_sentinel' ? ranges.map(Number) : [],
    trial_floors: kit ? Object.keys(floors).map(Number) : [],
    used_by_floors: [],
    sources,
  }
}

// A single stale catalog can affect several floors. List every moved link
// before checking the full inventory, including all non-location fields.
export function movedAnchors(saved, current) {
  const byId = new Map(saved.map(m => [m.id, m]))
  const moved = []
  for (const { id, sources } of current) {
    const prior = byId.get(id)?.sources
    if (!prior || !sources) continue
    // Reserve all unchanged occurrences before pairing the rest in source order.
    // Only consume the copy: build() still compares both complete inventories.
    const remaining = prior.slice()
    function take({ path, anchor, line }, matchLine) {
      const index = remaining.findIndex(s =>
        s.path === path && s.anchor === anchor && (!matchLine || s.line === line))
      if (index !== -1) return remaining.splice(index, 1)[0]
    }
    const unmatched = sources.filter(source => !take(source, true))
    for (const source of unmatched) {
      const from = take(source, false)
      if (from) moved.push({ id, path: source.path, from: from.line, to: source.line })
    }
  }
  return moved
}

export function build() {
  const models = inventory()
  const saved = json('models')
  const moved = movedAnchors(saved, models)
  const hint = 'Run node docs/creature-library/sync.mjs before rebuilding'
  if (moved.length) throw Error([hint, ...moved.map(({ id, path, from, to }) =>
    id + ' ' + path + ' L' + from + ' → L' + to)].join('\n'))
  assert.deepEqual(models, saved, hint)
  const assets = [...modelRows(models), trial()].map(register)
  assert.equal(new Set(assets.map(a => a.asset_id)).size, assets.length, 'Duplicate asset ID')
  for (const asset of assets) assert.match(asset.asset_id, /^[a-z][a-z0-9_]{0,63}$/)
  return { schema_version: '0.2.0', ai_assisted: true, human_reviewed: false, assets,
    floor032_proxies: proxies(json('entries'), assets) }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2)
  if (args.length > 1 || args.length && args[0] !== '--check')
    throw Error('Usage: node scripts/build_acl_registry.mjs [--check]')
  const registry = build()
  const text = JSON.stringify(registry, null, 2) + '\n'
  if (args.length) {
    if (readFileSync(output, 'utf8').replaceAll('\r\n', '\n') !== text)
      throw Error('Registry changed. Run node scripts/build_acl_registry.mjs and review the diff.')
  } else writeFileSync(output, text)
  console.log('ACL registry:', registry.assets.length, args.length ? 'checked' : 'indexed')
}
