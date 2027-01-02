import * as T from 'three';

const radius = 1.15;

function rippleMaterial(uniforms) {
  const mat = new T.MeshStandardMaterial({transparent:true,depthWrite:false,roughness:.5,
    polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6});
  mat.userData.ground = true; // Lies flat, so it receives shadows and casts none.
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader = 'attribute float lit;\nvarying vec3 tMark;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntMark=vec3(position.xz,lit);');
    shader.fragmentShader = `
      varying vec3 tMark;
      uniform float tTime, tNight;
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float r=length(tMark.xy), a=atan(tMark.y,tMark.x);
      // Slightly uneven rings, like drops on still water.
      float uneven=r*(1.+.014*sin(2.*a+1.)+.009*sin(5.*a));
      float px=max(fwidth(r),.001);
      float inlay=0.;
      for(int i=0;i<3;i++) {
        float d=abs(uneven-(.48+.3*float(i)));
        inlay=max(inlay,(1.-smoothstep(.011,.011+px,d))*(1.-.2*float(i)));
      }
      float wave=.5+.5*cos(6.2831853*((uneven-.48)/.3-tTime*.28));
      float ripple=pow(wave,3.)*smoothstep(.3,.45,r)*(1.-smoothstep(.8,${radius.toFixed(2)},r));
      float glow=tMark.z*(.3+.7*tNight);
      diffuseColor=vec4(.5,.68,.66,max(inlay*(.35+.35*tMark.z),ripple*glow*.4));
    `).replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      totalEmissiveRadiance+=vec3(.16,.78,.86)*glow*(.3*inlay+.45*ripple);
    `);
  };
  return mat;
}

/** Metres beyond which a mark is flatter than one line of a picture `height` pixels high, seen from 4 m above the ground. */
const markRange = height => Math.sqrt(2*radius*4*height/.93);

// Ripples on the ground around every open stone, and the black cover of a trip.
// Test hook: the loaded glow material.
export const stoneGlow = {of:() => null};

export function createTravelView(scene, points, placed = () => {}) {
  const uniforms = {tTime:{value:0},tNight:{value:0}};
  const ids = points().filter(({place}) => place.open && !place.gate).map(({place}) => place.id);
  const lit = new T.InstancedBufferAttribute(new Float32Array(ids.length),1);
  const marks = new T.InstancedMesh(new T.CircleGeometry(radius,48).rotateX(-Math.PI/2),rippleMaterial(uniforms),ids.length);
  marks.geometry.setAttribute('lit',lit);
  for (const {place:{id,stone:[x,y],level}} of points()) {
    if (ids.includes(id)) marks.setMatrixAt(ids.indexOf(id),new T.Matrix4().makeTranslation(x,level+.006,-y));
  }
  // Only the marks near the camera are drawn: flat on the ground, one farther off is less than a line on the screen.
  const on = ids.map(() => 0), spots = ids.map((_,i) => { const m = new T.Matrix4(); marks.getMatrixAt(i,m); return m; });
  let slots = ids.map((_,i) => i);
  marks.computeBoundingSphere(); // of all of them, before any is left out
  marks.onBeforeRender = (renderer,scene_,camera) => {
    const eye = camera.matrixWorld.elements, reach = markRange(renderer.domElement.clientHeight || 900);
    const now = ids.map((_,i) => i).filter(i => Math.hypot(spots[i].elements[12]-eye[12],spots[i].elements[14]-eye[14]) < reach);
    if (now.join() === slots.join()) return;
    slots = now;
    now.forEach((i,n) => { marks.setMatrixAt(n,spots[i]); lit.array[n] = on[i]; });
    marks.count = now.length;
    marks.instanceMatrix.needsUpdate = lit.needsUpdate = true;
  };
  const dark = {value:0};
  let want = false;
  const cover = new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{dark}, transparent:true, depthTest:false, depthWrite:false,
    vertexShader:'void main() { gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader:'uniform float dark; void main() { gl_FragColor=vec4(0.,0.,0.,dark); }'
  }));
  cover.frustumCulled = false;
  cover.renderOrder = 1000;
  scene.add(marks,cover);
  // The causeway stone is a model of its own; its glow follows whether the stop is recorded.
  let glow = null;
  const causeway = points().find(({place}) => place.id === 'channel-causeway');
  if (causeway) import('../floor-001/glb-rig-loader.js')
    .then(({getSmartGltfLoader}) => getSmartGltfLoader().loadAsync('./causeway-stone.glb'))
    .then(({scene:stone}) => {
      const {place:{stone:[x,y],level}} = causeway;
      stone.name = 'causeway-stone';
      stone.position.set(x,level,-y);
      stone.rotation.y = -Math.PI/2;
      stone.traverse(o => {
        if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
        for (const m of [o.material].flat()) if (m?.name === 'CausewayStone_Glow') glow = m;
      });
      scene.add(stone);
      stone.updateWorldMatrix(true,true);
      placed(stone);
    }).catch(() => {});
  stoneGlow.of = () => glow;
  return (time, night, shade) => {
    uniforms.tTime.value = time;
    uniforms.tNight.value = night;
    if (glow) glow.emissiveIntensity = want ? 1.6 : 0;
    for (const {place,usable} of points()) {
      const i = ids.indexOf(place.id);
      if (i < 0 || on[i] === Number(usable)) continue;
      on[i] = Number(usable);
      if (slots.includes(i)) lit.array[slots.indexOf(i)] = on[i];
      if (place.id === 'channel-causeway') want = usable;
      lit.needsUpdate = true;
    }
    dark.value = shade;
    cover.visible = shade > 0;
  };
}
