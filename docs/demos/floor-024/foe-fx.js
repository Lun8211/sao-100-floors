// What flies around the monsters: drops, bubbles, thrown things and the shards of a fallen one, all in one mesh, and the wake
// of something that lies in wait under water.
import * as T from 'three';

const most = 180, shotSlots = 6, looks = {
  splash:{count:14,color:0xbfe9f2,size:.05,up:3.2,out:1.7,fall:9,life:.7},
  bubble:{count:2,color:0xeffbff,size:.055,up:.5,out:.5,fall:-.2,life:.9},
  clink:{count:5,color:0xc9b48a,size:.03,up:1.8,out:1.2,fall:9,life:.4},
  // The body breaks into light that drifts up.
  burst:{count:46,color:0x7fdcff,size:.11,flat:.12,up:1.5,out:1.1,fall:-.4,life:1.1}
};
const thrown = {nut:{color:0xa9763f,size:1.25},drop:{color:0x7fd6df,size:1}};

// Runs out to a point at its near end, one long and one wide.
const wedge = () => new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([0,0,0,.5,0,.8,-.5,0,.8,0,0,1,-.5,0,.8,.5,0,.8],3));

export function createFoeFx(scene, random = Math.random) {
  const bits = Array.from({length:most},() => ({age:1,life:0,at:new T.Vector3(),speed:new T.Vector3(),size:0,flat:1,fall:0,spin:0,color:0})), pen = new T.Object3D(), color = new T.Color();
  const mesh = new T.InstancedMesh(new T.IcosahedronGeometry(1,1),new T.MeshStandardMaterial({roughness:.35,emissive:0xffffff,emissiveIntensity:.12}),most+shotSlots);
  mesh.frustumCulled = false;
  mesh.visible = false;
  for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i,color);
  // Two arms of foam that close on the line of the leap.
  const arm = wedge(), foam = new T.MeshBasicMaterial({color:0xe4fbff,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide});
  const wake = new T.Group(), arms = [1,-1].map(side => { const m = new T.Mesh(arm,foam); m.userData.side = side; wake.add(m); return m; });
  wake.visible = false;
  scene.add(mesh,wake);
  let next = 0;
  return {
    emit(kind, foe, x, y, z) {
      const look = looks[kind];
      if (!look) return;
      const {count,size,up,out,fall,life,flat = 1} = look, tall = kind === 'burst' ? foe.spec.height : 0, wide = kind === 'bubble' ? .16 : .3;
      for (let i = 0; i < count; i++) {
        const b = bits[next], a = random()*Math.PI*2, r = Math.sqrt(random());
        next = (next+1)%most;
        b.at.set(x+Math.cos(a)*r*wide,y+random()*tall,z+Math.sin(a)*r*wide);
        b.speed.set(Math.cos(a)*r*out,up*(.5+random()*.5),Math.sin(a)*r*out);
        // Bubbles come out of the mouth.
        if (kind === 'bubble') { b.at.x += Math.sin(foe.yaw)*.5; b.at.y += .42; b.at.z += Math.cos(foe.yaw)*.5; }
        Object.assign(b,{age:0,life:life*(.6+random()*.4),size:size*(.5+random()),fall,flat,spin:random()*6,color:look.color});
      }
    },
    // share 0 to 1 of the warning, or null. In the end it reaches `far` metres ahead.
    wake(foe, share, far = 4.1) {
      wake.visible = share !== null;
      if (share === null) return;
      wake.position.set(foe.x,foe.ground+.035,foe.z);
      wake.rotation.y = foe.yaw;
      const open = T.MathUtils.lerp(.75,.1,share);
      for (const m of arms) { m.rotation.y = m.userData.side*open; m.scale.set(.09+.05*share,1,1.1+(far-1.1)*share); }
      foam.opacity = .35+.5*share;
    },
    update(dt, shots, rest) {
      // Only what flies stands in the list, so a few bubbles do not cost as much as the whole of it.
      let shown = 0;
      for (let i = 0; i < most+shotSlots; i++) {
        const b = bits[i-shotSlots], shot = shots[i];
        if (shot?.live) {
          pen.position.set(shot.px+(shot.x-shot.px)*rest,shot.py+(shot.y-shot.py)*rest,shot.pz+(shot.z-shot.pz)*rest);
          pen.rotation.set(shot.age*.2,shot.age*.13,0);
          pen.scale.setScalar(shot.reach*thrown[shot.kind].size*.8);
          color.set(thrown[shot.kind].color);
        } else if (b && b.age < b.life) {
          b.age += dt;
          b.speed.y -= b.fall*dt;
          b.at.addScaledVector(b.speed,dt);
          pen.position.copy(b.at);
          pen.rotation.set(b.spin+b.age*4,b.spin,0);
          pen.scale.setScalar(b.size*Math.max(0,1-b.age/b.life));
          pen.scale.y *= b.flat;
          color.set(b.color);
        } else continue;
        pen.updateMatrix();
        mesh.setMatrixAt(shown,pen.matrix);
        mesh.setColorAt(shown++,color);
      }
      mesh.visible = shown > 0;
      mesh.count = shown;
      if (shown) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    },
    dispose() {
      scene.remove(mesh,wake);
      mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
      arm.dispose();
      foam.dispose();
    }
  };
}
