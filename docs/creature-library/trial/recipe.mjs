// ai_assisted: true · human_reviewed: false
// One source for the readable instructions and the full restart test.
export function recipe(floor) {
  if (!['032', '034'].includes(floor)) throw Error('樓層快照不支援。')
  const trail = floor === '032'
  const start = trail
    ? 'ready = true;'
    : '.then(() => { renderer.shadowMap.needsUpdate = true; return loadNpcGlbs(); })'
  const tick = trail ? 'time += dt;' : 'town.update(dt, player.pos);'
  const entry = trail ? 'app.js' : 'main.js'
  const args = trail ? 'trail032(scene, canTraverse)' : 'gate034(town, FENCE_R)'
  const point = trail ? '{x: p.x, z: -p.y}' : 'player.pos'
  const head = `let aclRabbits = null
let aclEpoch = 0
function removeAclRabbits() {
  ++aclEpoch
  aclRabbits?.dispose()
  aclRabbits = null
}
async function startAclRabbits() {
  removeAclRabbits()
  const epoch = aclEpoch
  const { usePlacement } = await import('./acl035/install.mjs')
  const { ${trail ? 'trail032' : 'gate034'} } = await import('./acl035/terrain.mjs')
  const group = await usePlacement({
    scene, floor: '${floor}', ...${args}
  })
  if (epoch === aclEpoch) aclRabbits = group
  else group.dispose()
}
window.addEventListener('pagehide', e => {
  if (!e.persisted) removeAclRabbits()
})`
  const load = "startAclRabbits().catch(e => console.error('芽角兔未載入', e))"
  const boot = trail ? load : '.then(() => { ' + load + ' })'
  const update = `aclRabbits?.update(Math.min(dt, 0.25), ${point})`
  return { entry, start, tick, head, boot, update }
}
