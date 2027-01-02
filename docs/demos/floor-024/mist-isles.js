// The Mist Isles (mist.glb, mist_low.glb): a willow isle with three small isles on wooden bridges and a pier with three bell buoys.
// Where people walk and where the plume grass and the rocks stand comes from shapes.json ("mist-isles", the bridges in spurs); this file
// only draws the models and holds the lake fog and the bell. The model is lowered so that its bridge deck stands at the walking level of the map.
import { later } from './files.js';

const load = 400, release = 450, near = {laptop:100,phone:70}, deck = 2.45, walk = .8;
export const lower = walk-deck;
// The bells of the buoys, in metres from the centre of the isles (+x east, +z south), as the model has them.
// The fourth floats beside the turn of the long bridge from the duel island, on the right of a walker coming in.
export const buoys = [[-13,22],[0,26],[13,22],[-49,13]];
// How much the fog may cover the willow at most: its crown stays a silhouette above the isles.
export const willowFog = .6;
// Extra fog over the lake around the isles; the bridge decks keep a view of a few dozen metres.
export const fogPeak = .011, fogFrom = 80, fogTo = 220;

const smooth = (a,b,v) => { const t = Math.min(1,Math.max(0,(v-a)/(b-a))); return t*t*(3-2*t); };
export const fogAt = distance => fogPeak*(1-smooth(fogFrom,fogTo,distance));

// Metres from the player (scene x, z) to the nearest buoy, and the loudness of its bell (0 beyond 90 m).
export function nearestBuoy(centre, x, z) {
  const [cx,cy] = centre;
  let best = Infinity;
  for (const [bx,bz] of buoys) best = Math.min(best,Math.hypot(x-cx-bx,z+cy-bz));
  return {distance:best,gain:best < 90 ? Math.pow(1-best/90,1.5) : 0};
}

// The plume grass and the rocks of all four isles: {kind:'Plume' or 'Rock_A'..'Rock_C', center, rot, size}.
export const dressing = land => [...land.islands.filter(i => i.id === 'mist-isles'),...land.stops.filter(s => s.surface === 'mist')]
  .flatMap(isle => isle.props ?? []).filter(p => /^(Plume|Rock)/.test(p.kind));

// The plumes are single cards that turn round their stem towards the eye, so they are full from every side. Each corner is moved to
// the middle of its card and keeps the way of the stem and its distance from it. A card is two triangles in a row in the index.
function stems(T, geometry) {
  const {position,normal,uv} = geometry.attributes, stem = new Float32Array(position.count*4), at = position.clone(), index = geometry.index;
  for (let i=0;i<index.count;i+=6) {
    const card = [...new Set(Array.from({length:6},(_,k) => index.getX(i+k)))];
    // Only the plume tile reaches the left quarter of the picture.
    if (card.some(v => uv.getX(v) > .26)) continue;
    const foot = Math.max(...card.map(v => uv.getY(v))), point = v => new T.Vector3().fromBufferAttribute(at,v);
    const middle = low => { const [a,b] = card.filter(v => (uv.getY(v) > foot-.01) === low).map(point); return a.add(b).multiplyScalar(.5); };
    const from = middle(true), to = middle(false), way = to.clone().sub(from).normalize();
    for (const v of card) {
      const centre = uv.getY(v) > foot-.01 ? from : to;
      stem.set([way.x,way.y,way.z,point(v).distanceTo(centre)*(uv.getX(v) > .13 ? 1 : -1)],v*4);
      position.setXYZ(v,centre.x,centre.y,centre.z);
      normal.setXYZ(v,0,1,0);
    }
  }
  geometry.setAttribute('stem',new T.BufferAttribute(stem,4));
}
const turnPlumes = [
  ['#include <common>','#include <common>\nattribute vec4 stem;'],
  ['#include <begin_vertex>',`#include <begin_vertex>
      if(stem.w!=0.) {
        vec3 mEye=(inverse(modelMatrix*batchingMatrix)*vec4(cameraPosition,1.)).xyz;
        transformed+=normalize(cross(mEye-transformed,stem.xyz))*stem.w;
      }`]
];

// Two draws: everything that sways and every stone. They stand on the turf of the model, wherever it slopes to.
function dress(T, kit, turf, list, low, {plantCode,patch,seeThrough,leaves}) {
  const at = new T.Object3D(), ray = new T.Raycaster(), down = new T.Vector3(0,-1,0), end = low ? '_Low' : '';
  const plants = [], rocks = [];
  for (const {kind,center:[x,y],rot = 0,size = 1} of list) {
    ray.set(new T.Vector3(x,20,-y),down);
    const hit = ray.intersectObjects(turf,false)[0];
    if (!hit) throw new Error(`霧隱群島的 ${kind} 不在島上：${x}, ${y}`);
    at.position.copy(hit.point);
    at.rotation.y = rot*Math.PI/180;
    at.scale.setScalar(size);
    at.updateMatrix();
    const place = name => [name,at.matrix.clone()];
    if (kind === 'Plume') plants.push(place(kind+end));
    else {
      rocks.push(place(kind+end));
      if (!low) plants.push(place(kind.replace('Rock','Sprigs')));
    }
  }
  const source = kit.getObjectByName('Plume').material, sway = plantCode('.0',0);
  const leafy = patch(T,Object.assign(source.clone(),{side:T.DoubleSide,alphaTest:.45,roughness:1}),'plume',leaves,{...sway,vertex:[...sway.vertex,...turnPlumes]});
  const stone = Object.assign(source.clone(),{side:T.FrontSide,alphaTest:0,roughness:1});
  return [[plants,leafy,'mist-plumes'],[rocks,stone,'mist-rocks']].map(([placed,material,name]) => {
    const shapes = [...new Set(placed.map(([n]) => n))].map(n => kit.getObjectByName(n).geometry), ids = {};
    const total = part => shapes.reduce((sum,g) => sum+part(g),0);
    const mesh = new T.BatchedMesh(placed.length,total(g => g.attributes.position.count),total(g => g.index.count),seeThrough(material));
    for (const [n,matrix] of placed) mesh.setMatrixAt(mesh.addInstance(ids[n] ??= mesh.addGeometry(kit.getObjectByName(n).geometry)),matrix);
    mesh.name = name;
    mesh.sortObjects = false;
    mesh.receiveShadow = true;
    return mesh;
  });
}

export function placeMist(scene, land) {
  const {center:centre} = land.islands.find(i => i.id === 'mist-isles');
  let state = 'away', waiting = null, shown = null, kept = false, rung = -9;
  async function fetchModels() {
    const [T,{getSmartGltfLoader},{plantCode,patch},{seeThrough},{leaves}] = await Promise.all([import('three'),import('../floor-001/glb-rig-loader.js'),
      import('./isle-props.js'),import('./see-through.js'),import('./foliage.js')]);
    const loader = getSmartGltfLoader();
    const [full,low] = await Promise.all(['./mist.glb','./mist_low.glb'].map(url => loader.loadAsync(url)));
    const group = new T.Group();
    group.name = 'mist-isles';
    group.position.set(centre[0],lower,-centre[1]);
    for (const [model,part] of [[full.scene,'full'],[low.scene,'low']]) {
      // The buoys float on the water itself, not on the lowered deck.
      model.traverse(o => { if (/^Buoy/.test(o.name)) o.position.y -= lower; if (o.isMesh) o.receiveShadow = true; });
      model.name = part;
      // A copy of the first buoy rides at the bend of the long bridge.
      const first = model.getObjectByName('Buoy_A');
      if (first) {
        const bend = first.clone();
        bend.name = 'Buoy_Bend';
        bend.position.set(buoys[3][0],first.position.y,buoys[3][1]);
        first.parent.add(bend);
      }
      model.getObjectByName('Willow')?.traverse(o => {
        if (!o.isMesh) return;
        o.material = o.material.clone();
        o.material.onBeforeCompile = shader => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>',
            T.ShaderChunk.fog_fragment.replace('fogColor, fogFactor','fogColor, min(fogFactor, '+willowFog.toFixed(2)+')'));
        };
        o.material.customProgramCacheKey = () => 'willow-fog';
      });
      group.add(model);
    }
    // The single models of the grass and the rocks are only patterns for the batches.
    const kit = new T.Group();
    kit.add(...full.scene.getObjectByName('Mist').children.filter(o => /^(Plume|Rock_|Sprigs_)/.test(o.name)));
    for (const o of kit.children) if (!o.name.startsWith('Rock')) stems(T,o.geometry);
    group.updateMatrixWorld(true);
    const turf = [];
    full.scene.traverse(o => { if (o.isMesh && o.material.name === 'Grass') turf.push(o); });
    const list = dressing(land);
    for (const [model,far] of [[full.scene,false],[low.scene,true]]) for (const mesh of dress(T,kit,turf,list,far,{plantCode,patch,seeThrough,leaves})) {
      // Their places are in the world, the group stands in the middle of the isles.
      mesh.position.copy(group.position).negate();
      model.add(mesh);
    }
    scene.add(group);
    shown = {group,full:full.scene,low:low.scene,models:[full.scene,low.scene,kit]};
    state = 'here';
  }
  function prepare() {
    if (state === 'here') return Promise.resolve();
    if (state !== 'loading') {
      state = 'loading';
      waiting = fetchModels().catch(error => { state = 'failed'; later(() => { if (state === 'failed') state = 'away'; }); throw error; });
    }
    return waiting;
  }
  function leave() {
    scene.remove(shown.group);
    const resources = new Set();
    for (const model of shown.models) model.traverse(o => {
      if (!o.isMesh) return;
      resources.add(o.isBatchedMesh ? o : o.geometry).add(o.material);
      for (const value of Object.values(o.material)) if (value?.isTexture) resources.add(value);
    });
    for (const r of resources) r.dispose();
    shown = null;
    state = 'away';
  }
  function update(player, quality) {
    const away = Math.hypot(player.x-centre[0],player.z+centre[1]);
    if (state === 'away' && away < load) prepare().catch(error => console.error('霧隱群島載入失敗',error));
    if (away < load) kept = false;
    if (state !== 'here') return;
    if (away > release && !kept) { leave(); return; }
    const close = away < near[quality === 'laptop' ? 'laptop' : 'phone']+30;
    shown.full.visible = close;
    shown.low.visible = !close;
  }
  update.loaded = () => state === 'here';
  update.prepare = place => {
    if (place !== 'mist-isles') return null;
    kept = true;
    return prepare();
  };
  // Rings the nearest buoy every few seconds while the player is within earshot. `play(gain)` makes the sound.
  update.bell = (player, time, play) => {
    const {gain} = nearestBuoy(centre,player.x,player.z);
    if (gain <= 0 || time-rung < 7) return;
    rung = time;
    play(gain);
  };
  update.fog = player => fogAt(Math.hypot(player.x-centre[0],player.z+centre[1]));
  return update;
}
