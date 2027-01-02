// Soft puffs from the ground under a roll: dust, snow or spray. One mesh, drawn only while a puff lives.
const tones = {stone:'#aaa59b',wood:'#a39378',mud:'#8f7d62',snow:'#f3f7fb',water:'#d9ecf3',grate:'#9aa0a0'};

// T: the three.js of the floor. calm: for reduced motion.
export function createRollDust(T, scene, {calm = false} = {}) {
  const puffs = Array.from({length:14},() => ({p:new T.Vector3(),v:new T.Vector3(),age:9,life:.4,size:.3,color:new T.Color()}));
  const plane = new T.PlaneGeometry(), fade = new T.InstancedBufferAttribute(new Float32Array(puffs.length),1);
  plane.setAttribute('fade',fade);
  const mesh = new T.InstancedMesh(plane,new T.ShaderMaterial({transparent:true,depthWrite:false,
    vertexShader:'attribute float fade; varying vec2 q; varying float k; varying vec3 tone; void main(){ q=uv*2.-1.; k=fade; tone=instanceColor*.85; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }',
    fragmentShader:'varying vec2 q; varying float k; varying vec3 tone; void main(){ float r=length(q); gl_FragColor=vec4(tone,pow(max(0.,1.-r),1.5)*k); }'}),puffs.length);
  mesh.frustumCulled = false;
  mesh.setColorAt(0,puffs[0].color);
  mesh.count = 0;
  scene.add(mesh);
  let next = 0;
  const pen = new T.Object3D();
  return {
    // n puffs at a point on the ground, drifting along [x, z].
    puff([x,y,z], [dx,dz], n, ground = 'stone') {
      for (let i = 0; i < (calm ? Math.ceil(n/3) : n); i++) {
        const m = puffs[next], a = Math.PI*2*(i+Math.random())/n;
        next = (next+1)%puffs.length;
        m.p.set(x+Math.cos(a)*.16,y+.06,z+Math.sin(a)*.16);
        m.v.set(dx*.6+Math.cos(a)*.5,.25+.3*Math.random(),dz*.6+Math.sin(a)*.5);
        Object.assign(m,{age:0,life:(calm ? .2 : .35)+.15*Math.random(),size:.22+.12*Math.random()});
        m.color.set(tones[ground] ?? tones.stone);
      }
    },
    dispose() { mesh.removeFromParent(); plane.dispose(); mesh.material.dispose(); mesh.dispose(); },
    update(dt, camera) {
      mesh.count = 0;
      for (const m of puffs) {
        if ((m.age += dt) >= m.life) continue;
        const k = m.age/m.life, n = mesh.count++;
        m.v.multiplyScalar(1-Math.min(1,dt*5));
        m.p.addScaledVector(m.v,dt);
        pen.position.copy(m.p);
        pen.quaternion.setFromRotationMatrix(camera.matrixWorld);
        pen.scale.setScalar(m.size*(1+1.6*k));
        pen.updateMatrix();
        mesh.setMatrixAt(n,pen.matrix);
        mesh.setColorAt(n,m.color);
        fade.setX(n,.3*(1-k)*Math.min(1,k*8));
      }
      if (mesh.count) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = fade.needsUpdate = true;
    }
  };
}
