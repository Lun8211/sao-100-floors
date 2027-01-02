const timeUniform = {value:0};
const amplitude = {value:0};
// Shared with the plants of the duel island.
export const leaves = {leafTime:timeUniform,leafAmplitude:amplitude};

export function displacement(time, wind, phase) {
  return Math.min(16,Math.max(0,wind))*.013*Math.sin(time*1.7+phase);
}

export function update(time, wind) {
  timeUniform.value = time*1.7;
  amplitude.value = displacement(0,wind,Math.PI/2);
}

function sway(shader) {
  shader.uniforms.leafTime = timeUniform;
  shader.uniforms.leafAmplitude = amplitude;
  shader.vertexShader = 'uniform float leafTime, leafAmplitude;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>', `#include <begin_vertex>
    float phase = dot(position,vec3(.72,.41,.53));
    transformed.x += leafAmplitude*sin(leafTime+phase)*(.55+.45*uv.y);`);
}

// `afar(object, stand, swap)` is told of every part and of its light form for a long way off, and of the still lighter one for across the lake.
export async function loadTree(scene,x,z,file='tree.glb',afar) {
  let closed = false, depth;
  function hide(event) {
    if (event.persisted) return;
    closed = true;
    depth?.dispose();
    removeEventListener('pagehide',hide);
  }
  addEventListener('pagehide',hide);
  try {
    const T = await import('three');
    const {brightenShade,lift} = await import('./shade-lift.js');
    const {distant,lightShadow,sparse} = await import('./fewer.js');
    const {GLTFLoader} = await import('three/addons/loaders/GLTFLoader.js');
    const {scene:tree} = await new GLTFLoader().parseAsync(await (await import('./files.js')).spareBytes(new URL(`./${file}`,import.meta.url).href),'');
    await (await import('./texture-budget.js')).shrink(tree);
    const stands = [];
    tree.traverse(mesh => {
      if (!mesh.isMesh) return;
      const mat = mesh.material;
      if (closed) {
        mesh.geometry.dispose();
        mat.map?.dispose();
        mat.dispose();
        return;
      }
      mesh.castShadow = mesh.receiveShadow = true;
      const far = new T.Mesh(mat.name === 'Leaf sprays' ? sparse(T,mesh.geometry,4) : distant(T,mesh.geometry,.4),mat);
      far.receiveShadow = true;
      far.userData.flat = true; // main.js lets everything else cast: just after a journey the far form would stand in the sun's map for a frame
      const across = new T.Mesh(mat.name === 'Leaf sprays' ? sparse(T,mesh.geometry,14) : distant(T,mesh.geometry,1.2),mat);
      across.receiveShadow = true;
      across.userData.flat = true;
      stands.push([mesh,far,across]);
      if (mat.name !== 'Leaf sprays') { brightenShade(mat,lift.bark); lightShadow(T,mesh,.3); return; }
      mat.transparent = false;
      // The loader turns this off for blended materials, and the lake would then be drawn over the leaves.
      mat.depthWrite = true;
      mat.alphaTest = .45;
      mat.side = T.DoubleSide;
      depth = new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:mat.map,alphaTest:.45,side:T.DoubleSide});
      mat.onBeforeCompile = depth.onBeforeCompile = sway;
      mesh.customDepthMaterial = depth;
    });
    if (!closed) {
      tree.position.set(x,.8,z);
      scene.add(tree);
      for (const [mesh,far,across] of stands) {
        const stand = new T.Group();
        stand.position.copy(mesh.position); stand.quaternion.copy(mesh.quaternion); stand.scale.copy(mesh.scale);
        stand.add(far,across);
        mesh.parent.add(stand);
        tree.updateWorldMatrix(true,true);
        afar?.(mesh,stand);
        // From here on the whole tree is under twenty lines high on a phone and under forty on a laptop.
        afar?.(far,across,650);
      }
    }
  } catch (error) {
    console.error(`樹木模型載入失敗 ${file}`,error);
    (await import('./files.js')).later(() => { if (!closed) loadTree(scene,x,z,file,afar); });
  }
}
