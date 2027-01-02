// Ported from the Floor 041 vegetation set. Floor 001 loads Three from its import map.
import * as T from 'three'
import { treeLibrary, levelAt, shrubs, shrubBase } from './trees.js?v=2'

export function forest(scene, snow) {
  const get = treeLibrary(snow), groups = new Map(), last = new T.Vector3(Infinity,0,0)
  function plant(kind,x,y,z,scale) {
    last.x = Infinity
    const seed = Math.abs(Math.sin(13.37*x+52.71*z)*4123.6)
    const form = Math.floor(seed)%(shrubs[kind] ? 2 : 4), key = kind+form
    if (!groups.has(key)) groups.set(key,{kind,form,trees:[],levels:[]})
    const tree = new T.Object3D()
    if (shrubs[kind]) y -= shrubBase*scale
    tree.position.set(x,y,z)
    tree.rotation.y = seed
    tree.scale.setScalar(scale)
    tree.updateMatrix()
    const tint = new T.Color().setHSL(0.14+0.12*Math.sin(seed),0.68,0.94+0.05*Math.cos(seed))
    groups.get(key).trees.push({center:new T.Vector3(x,y+2.5*scale,z),matrix:tree.matrix,tint,lod:-1})
  }
  function clear(test) {
    for (const group of groups.values()) group.trees = group.trees.filter(({matrix}) => {
      const e = matrix.elements
      return !test(e[12],e[13],e[14],0.9)
    })
  }
  function update(camera) {
    if (camera.position.distanceToSquared(last)<0.25) return
    last.copy(camera.position)
    for (const {trees,levels,kind,form} of groups.values()) {
      let changed = false
      for (const tree of trees) {
        const lod = levelAt(tree.center.distanceTo(last), tree.lod)
        if (tree.lod !== lod) changed = true
        tree.lod = lod
      }
      if (!changed) continue
      for (const mesh of levels) if (mesh) mesh.count = 0
      for (const {matrix,tint,lod} of trees) {
        // Remote plantings can arrive after the first camera update.
        if (levels[lod] && levels[lod].instanceMatrix.count < trees.length) {
          scene.remove(levels[lod])
          levels[lod].dispose()
          levels[lod] = null
        }
        if (!levels[lod]) {
          const {geometry,material} = get(kind,form,lod)
          const mesh = new T.InstancedMesh(geometry,material,trees.length)
          mesh.name = kind + '-' + form + '-LOD' + lod
          mesh.count = 0
          mesh.castShadow = true
          mesh.receiveShadow = true
          scene.add(mesh)
          levels[lod] = mesh
        }
        const mesh = levels[lod]
        mesh.setMatrixAt(mesh.count,matrix)
        mesh.setColorAt(mesh.count++,tint)
      }
      for (const mesh of levels) if (mesh) {
        mesh.visible = mesh.count > 0
        if (!mesh.visible) continue
        mesh.instanceColor.needsUpdate = mesh.instanceMatrix.needsUpdate = true
        mesh.computeBoundingSphere()
      }
    }
  }
  return {material:get.material,plant,clear,update,counts:()=>[0,1,2,3].map(i=>Array.from(groups.values()).reduce((s,g)=>s+(g.levels[i]?.count||0),0))}
}
