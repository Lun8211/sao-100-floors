// A walking crowd drawn as one InstancedMesh per body. The walk cycle of each body is baked into a float texture (one row per
// frame, one texel per vertex), so every instance walks with its own phase in a single draw. Clothes and hair are recoloured per
// instance in the shader; skin and very dark leather keep their painted colour.
import * as THREE from 'three';
import { createCrowd, crowdShare } from './walk.js';
import { DEFAULT_HAIR, DEFAULT_OUTFITS, crowdLook, hexToLinear, kindsFor } from './looks.js';

// The skinned body of a model: the mesh named `Body`, else the one with the most vertices. Held items are merged into it.
export async function joinBody(model) {
  const meshes = [];
  model.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
  if (!meshes.length) throw Error('模型沒有蒙皮網格');
  const body = meshes.find(m => m.name === 'Body') ?? meshes.reduce((a,b) => b.geometry.attributes.position.count > a.geometry.attributes.position.count ? b : a);
  if (meshes.length > 1) {
    const { mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js');
    body.geometry = mergeGeometries([body,...meshes.filter(m => m !== body)].map(m => m.geometry));
    if (!body.geometry) throw Error('手持物無法併入人物');
    for (const m of meshes) if (m !== body) m.removeFromParent();
  }
  return body;
}

// Vertex positions of `body` over `frames` steps of `clip`, as a DataTexture, plus a 0/1 `head` mark per vertex: above `neck`
// (share of the height) what is not skin is hair, below it what is not skin is cloth.
export function bakeWalk(model, body, clip, {frames = 12,neck = .845} = {}) {
  const count = body.geometry.attributes.position.count, data = new Float32Array(count*frames*4), v = new THREE.Vector3();
  const mixer = new THREE.AnimationMixer(model);
  mixer.clipAction(clip).play();
  for (let f=0;f<frames;f++) {
    mixer.setTime(clip.duration*f/frames);
    model.updateMatrixWorld(true);
    body.skeleton.update();
    for (let i=0;i<count;i++) {
      body.getVertexPosition(i,v).applyMatrix4(body.matrixWorld);
      data.set([v.x,v.y,v.z,1],(f*count+i)*4);
    }
  }
  let low = Infinity, high = -Infinity;
  for (let i=0;i<count;i++) { low = Math.min(low,data[i*4+1]); high = Math.max(high,data[i*4+1]); }
  const line = low+(high-low)*neck, head = new Float32Array(count);
  for (let i=0;i<count;i++) head[i] = data[i*4+1] > line ? 1 : 0;
  const vat = new THREE.DataTexture(data,count,frames,THREE.RGBAFormat,THREE.FloatType);
  vat.minFilter = vat.magFilter = THREE.NearestFilter;
  vat.needsUpdate = true;
  return {vat,head,count,frames};
}

// Shader patch for a baked body. `extra(shader)` lets a floor add its own lighting first.
export function walkShader(vat, frames, extra = null) {
  return shader => {
    extra?.(shader);
    shader.uniforms.vat = {value:vat};
    shader.vertexShader = 'uniform sampler2D vat;\nattribute float cycle, head;\nattribute vec3 clothLight, clothDark, hairTint;\nvarying vec3 vLight, vDark, vHair;\nvarying float vHead;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      vLight = clothLight; vDark = clothDark; vHair = hairTint; vHead = head;
      float at = fract(cycle)*${frames}.;
      int f0 = int(floor(at)) % ${frames}, f1 = (f0+1) % ${frames};
      vec3 transformed = mix(texelFetch(vat,ivec2(gl_VertexID,f0),0).xyz,texelFetch(vat,ivec2(gl_VertexID,f1),0).xyz,fract(at));`);
    shader.fragmentShader = 'varying vec3 vLight, vDark, vHair;\nvarying float vHead;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      {
        vec3 c = diffuseColor.rgb;
        float l = dot(c,vec3(.299,.587,.114));
        // Skin is light and warm: much more red than blue. Linen is light too, but nearly grey.
        float skin = smoothstep(.36,.46,(c.r-c.b)/max(c.r,.001))*smoothstep(.12,.2,l)*step(c.b,c.g);
        float keep = max(skin,1.-smoothstep(.02,.05,l));
        vec3 cloth = mix(vDark*clamp(l/.09,.5,1.6),vLight*clamp(l/.5,.6,1.2),smoothstep(.16,.32,l));
        vec3 hair = vHair*clamp(l/.1,.5,2.)*(1.-smoothstep(.4,.55,l))+c*smoothstep(.4,.55,l);
        diffuseColor.rgb = mix(mix(cloth,hair,vHead),c,keep);
      }`);
  };
}

// A crowd model ready to be instanced: geometry without skin, a material that walks from the baked texture. `afar(geometry)` (optional)
// gives the index of a coarse copy over the same vertices, which the same texture moves; it comes back as `coarse`.
export async function bakeCrowdModel(gltf, {clip = 'Walk',frames = 12,neck = .845,shader = null,afar = null} = {}) {
  const {scene:model,animations} = gltf, walk = animations.find(a => a.name === clip);
  if (!walk) throw Error('缺少動作 '+clip);
  const body = await joinBody(model), {vat,head} = bakeWalk(model,body,walk,{frames,neck});
  const geometry = body.geometry.clone(), coarse = afar?.(body.geometry) ?? null;
  geometry.deleteAttribute('skinIndex'); geometry.deleteAttribute('skinWeight');
  geometry.morphAttributes = {};
  geometry.setAttribute('head',new THREE.BufferAttribute(head,1));
  const material = body.material.clone();
  material.onBeforeCompile = walkShader(vat,frames,shader);
  material.customProgramCacheKey = () => 'shared-crowd-walk';
  return {geometry,material,coarse};
}

// The crowd. `models` is {laptop:[{name,url,neck?}], phone:[...]} (phone a subset); `routes` are built with routeFrom and fit;
// A model may name a lighter twin, `low` (same clip): members farther than `detail` metres (a number, or a function of the level) wear it. `fine`: how many at most wear the full body, the nearest first (a number, or a function of the level); it holds only for models with a twin. `afar` ({from, most, index: geometry => index}): from `from` metres on, and all but the nearest `most` (each a number, or a function of the level), members wear a coarse copy over the same vertices, no file of its own. `seen(x, y, z)` (optional, scene metres)
// says whether a person standing there can be in the picture; who cannot is not drawn.
// A file that fails is asked for again after `again` milliseconds, not before; until then the people of that body stay away and leave
// their places to the others. A missing `low` only means that the full body is worn at every distance.
// `load(url)` returns a glTF ({scene, animations}); `ground(x,z,last)` is the height to stand on (null keeps the last one).
export function createTownCrowd({
  scene, routes, models, load, ground = () => 0, shown = () => true, look = () => null, quality = () => 'laptop',
  caps = {laptop:30,phone:10}, pool = 110, reach = {laptop:50,phone:32}, outfits = DEFAULT_OUTFITS, hair = DEFAULT_HAIR,
  share = crowdShare, rng = Math.random, frames = 12, clip = 'Walk', shader = null, detail = 15, fine = Infinity, afar = null, seen = () => true, onError = e => console.warn(e), walk = {},
  again = 30000, now = () => performance.now()
}) {
  const kinds = kindsFor([models.laptop.length,models.phone.length]);
  // `walk` passes options on to createCrowd (pairs, meander, vary, room). A body marked `kid` (or named child/kid) runs loops.
  const crowd = createCrowd(routes,pool,{kinds,share,rng,...walk});
  const young = e => e.kid ?? /child|kid/.test(e.name), me = {x:0,y:0};
  crowd.members.forEach((m,i) => { m.index = i; });
  const cloth = outfits.map(([a,b]) => [hexToLinear(a),hexToLinear(b)]), hairs = hair.map(hexToLinear);
  const meshes = new Map(), asked = new Set(), lost = new Map(), spot = new THREE.Object3D();
  let drawn = [];

  const twin = name => name+'~low', coarse = name => name+'~afar';
  function add(name, geometry, material) {
    const mesh = new THREE.InstancedMesh(geometry,material,caps.laptop);
    mesh.frustumCulled = false; mesh.castShadow = false; mesh.count = 0; mesh.visible = false;
    geometry.setAttribute('cycle',new THREE.InstancedBufferAttribute(new Float32Array(caps.laptop),1));
    for (const key of ['clothLight','clothDark','hairTint']) geometry.setAttribute(key,new THREE.InstancedBufferAttribute(new Float32Array(caps.laptop*3),3));
    scene.add(mesh);
    meshes.set(name,mesh);
  }
  const waits = name => asked.has(name) || now() < (lost.get(name) ?? -Infinity);
  async function make(entry, name = entry.name, url = entry.url) {
    asked.add(name);
    try {
      // The coarse copy is made of the lightest body there is.
      const kit = await bakeCrowdModel(await load(url),{clip,frames,neck:entry.neck ?? .845,shader,afar:entry.low && url !== entry.low ? null : afar?.index});
      add(name,kit.geometry,kit.material);
      lost.delete(name);
      if (kit.coarse) {
        const geometry = new THREE.BufferGeometry();
        for (const key of Object.keys(kit.geometry.attributes)) if (!kit.geometry.attributes[key].isInstancedBufferAttribute) geometry.setAttribute(key,kit.geometry.attributes[key]);
        geometry.setIndex(kit.coarse);
        add(coarse(entry.name),geometry,kit.material);
      }
    } catch (e) {
      asked.delete(name);
      lost.set(name,now()+again);
      onError(e);
    }
  }

  // `others` (optional) are more people in map metres ({x, y}) for the crowd to keep clear of, e.g. the floor's named walkers.
  function update(player, hours, dt, level = quality(), others = null) {
    const phone = level !== 'laptop', list = phone ? models.phone : models.laptop, names = list.map(e => e.name);
    const far = phone ? reach.phone : reach.laptop, cap = phone ? caps.phone : caps.laptop;
    for (const m of crowd.members) m.kid = young(list[m.kind % list.length]);
    me.x = player.x; me.y = -player.z;
    crowd.update(dt,hours,me,others);
    // Whatever this device's list does not wear, a body or only its light twin, is put away.
    const worn = new Set(list.flatMap(e => e.low ? [e.name,twin(e.name),coarse(e.name)] : [e.name,coarse(e.name)]));
    for (const [key,m] of meshes) if (!worn.has(key)) { m.count = 0; m.visible = false; }
    const from = typeof detail === 'function' ? detail(level) : detail;
    const bins = names.map(() => []), near = [];
    drawn = [];
    let moved = 0;
    const dir = look(), flat = dir ? Math.hypot(dir.x,dir.z) : 0, heading = flat > .01 ? {x:dir.x/flat,y:-dir.z/flat} : null;
    for (const m of crowd.members) {
      m.cycle = (m.cycle ?? m.phase)+dt*Math.max(m.pace ?? m.speed,m.speed*.3)/1.2;
      if (m.fade < .03) continue;
      let d = Math.hypot(m.x-player.x,m.y+player.z);
      const dx = m.x-player.x, dy = m.y+player.z, behind = heading && d > 12 && (dx*heading.x+dy*heading.y)/d < -.3;
      if ((d > far+6 || behind) && moved < 2 && crowd.recycle(m,player.x,-player.z,far*.2,far-8,heading)) { moved++; d = Math.hypot(m.x-player.x,m.y+player.z); }
      if (d < far && !lost.has(names[m.kind % names.length])) near.push([d,m]);
    }
    // The nearest are drawn, whatever their body, so a thin street on the phone still shows all it may.
    for (const [d,m] of near.sort((x,y) => x[0]-y[0]).slice(0,cap)) bins[m.kind % names.length].push([d,m]);
    // Two metres of slack, so nobody changes body back and forth on the line; and one metre when they are too many for the full body.
    for (const [d,m] of near.slice(0,cap)) m.away = d > from-(m.away ? 2 : 0);
    const limit = v => typeof v === 'function' ? v(level) : v ?? Infinity, plain = limit(afar?.from), most = limit(afar?.most);
    near.slice(0,cap).map(([d,m]) => [d+(m.plain ? 1 : 0),d,m]).sort((x,y) => x[0]-y[0]).forEach(([,d,m],i) => { m.plain = i >= most || d > plain-(m.plain ? 2 : 0); });
    const full = typeof fine === 'function' ? fine(level) : fine, rank = ([d,m]) => d+(m.light ? 1 : 0);
    const best = near.slice(0,cap).filter(([,m]) => !m.away && list[m.kind % names.length].low).sort((x,y) => rank(x)-rank(y));
    best.forEach(([,m],i) => { m.light = i >= full; });
    list.forEach((entry,k) => {
      const mesh = meshes.get(entry.name);
      if (!mesh) { if (!waits(entry.name)) make(entry); return; }
      const low = entry.low && meshes.get(twin(entry.name));
      if (entry.low && !low && !waits(twin(entry.name))) make(entry,twin(entry.name),entry.low);
      const close = [], away = [], last = [], shape = meshes.get(coarse(entry.name));
      for (const one of bins[k]) {
        const [d,m] = one, y = ground(m.x,-m.y,m.h) ?? m.h ?? 0;
        m.h = y;
        const l = crowdLook(m.index,names,{kinds,outfits:cloth.length,hairs:hairs.length});
        drawn.push(`${entry.name}|${l.outfit}|${l.hair}`);
        if (seen(m.x,y,-m.y)) (shape && m.plain ? last : low && (m.away || m.light) ? away : close).push([d,m,l]);
      }
      fill(mesh,close,far);
      if (low) fill(low,away,far);
      if (shape) fill(shape,last,far);
    });
  }

  function fill(mesh, people, far) {
    const {cycle,clothLight,clothDark,hairTint} = mesh.geometry.attributes;
    people.forEach(([d,m,l],i) => {
      const edge = Math.min(1,(far-d)/6);
      spot.position.set(m.x,m.h,-m.y);
      spot.rotation.set(0,m.yaw,0);
      spot.scale.set(1,.94+m.tint%.1*1.2,1).multiplyScalar(Math.max(.001,m.fade*edge));
      spot.updateMatrix();
      mesh.setMatrixAt(i,spot.matrix);
      cycle.setX(i,m.cycle);
      clothLight.setXYZ(i,...cloth[l.outfit][0]); clothDark.setXYZ(i,...cloth[l.outfit][1]); hairTint.setXYZ(i,...hairs[l.hair]);
    });
    mesh.count = people.length; mesh.visible = people.length > 0 && shown();
    mesh.instanceMatrix.needsUpdate = cycle.needsUpdate = clothLight.needsUpdate = clothDark.needsUpdate = hairTint.needsUpdate = true;
  }

  function dispose() {
    for (const mesh of meshes.values()) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    meshes.clear();
  }

  // `around` counts everyone picked to show near the player, `looks` their different looks; the meshes hold only those `seen` lets through.
  return {crowd,meshes,kinds,update,dispose,around:() => drawn.length,looks:() => new Set(drawn).size};
}
