import * as T from 'three';

const colours = {'herb-white-seam':0xcfe8cf,'herb-ladle-lily':0x6fc28a,'herb-knot-sedge':0x9db564,'herb-grit-fern':0x7a9a5a,'herb-blue-cup':0x6f9cf0,'herb-moon-eye':0xf4f0ff,'herb-sail-knotweed':0xd98a6a};
const near = 140; // metres; farther away the tufts are not drawn at all, so the plaza pays nothing for them

// A small tuft at each gathering spot: one InstancedMesh for all of them. A plant that waits to grow back is left out, one that opens only at night is small by day.
export function createHerbView(scene, {herbs: source, height}) {
  const nodes = source.nodes(), geometry = new T.ConeGeometry(.14,.55,5);
  geometry.translate(0,.275,0);
  const mesh = new T.InstancedMesh(geometry,new T.MeshStandardMaterial({color:0xffffff,roughness:.85}),nodes.length*3);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.name = 'herb-tufts';
  scene.add(mesh);
  const ground = new Map(), dummy = new T.Object3D(), colour = new T.Color();
  let clock = 0;
  function refresh(player) {
    let count = 0;
    nodes.forEach(n => {
      const [x,y] = n.at, d = Math.hypot(player.x-x,-player.z-y);
      let y0 = ground.get(n.id);
      if (y0 === undefined && d < near) { y0 = height(x,-y); if (y0 !== null && y0 !== undefined) ground.set(n.id,y0); }
      const show = y0 !== undefined && y0 !== null && source.state(n.id) !== 'respawning';
      if (!show || d >= near) return;
      const open = source.state(n.id) === 'ready';
      for (let k = 0; k < 3; k++) {
        dummy.position.set(x+(k-1)*.13,(y0 ?? 0)-.02,-y+(k === 1 ? .1 : -.06));
        dummy.rotation.set((k-1)*.25,k*2.1,(1-k)*.2);
        dummy.scale.setScalar(open ? 1 : .45);
        dummy.updateMatrix();
        mesh.setMatrixAt(count,dummy.matrix);
        mesh.setColorAt(count++,colour.set(colours[n.herb]));
      }
    });
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  return {
    mesh,
    update(player) {
      mesh.visible = nodes.some(n => Math.hypot(player.x-n.at[0],-player.z-n.at[1]) < near);
      if (!mesh.visible) return;
      clock++;
      if (clock % 20 === 1) refresh(player);
    }
  };
}
