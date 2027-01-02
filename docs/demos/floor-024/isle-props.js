// The duel island after the accepted sheet: a grassy rock bank along the north shore, mossy boulders, flowering bushes, a fallen
// branch and a meadow that turns into a carpet of blossoms under the great tree. Solid things stand where shapes.json puts them,
// the plants follow the rules below. The models are loaded within 400 m of the island and let go beyond 450 m.
import { inside, distanceToLine } from './map-state.js';
import { lightShadow, ownDepth } from './fewer.js';
import { leafPaint } from './shade-lift.js';
import { later } from './files.js';

const fract = v => v-Math.floor(v);
const random = (i,salt) => fract(Math.sin(i*127.1+salt*311.7)*43758.5453);
const load = 400, release = 450, id = 'duel-island';
// Metres within which the loose plants are drawn, and the share of them a phone keeps.
const reach = {laptop:48,phone:20}, sparse = 4, bushReach = 24;
// Meadow clumps: 0 white, 1 pink, 2 yellow, 3 mixed. White leads under the tree, colours drift further out.
const nearTree = [0,0,0,0,3,0,1,3,0,2], drift = [0,1,3,2,0,3,1,0];

const isleOf = land => land.islands.find(i => i.ring);
const solid = kind => /^(Ledge|Boulder|Branch)/.test(kind);
const smooth = (x,y) => .5+.25*Math.sin(x*.41+y*.23)+.25*Math.sin(x*.17-y*.37+1.3);

// Where a plant may stand: on the island, off the sand, the boards, the solid things and the way in from the walkway.
function free(land, isle, x, y, sand) {
  const {ring,outline} = isle, way = [[380,700],[395,701]];
  if (!inside([x,y],outline) || distanceToLine([x,y],[...outline,outline[0]]) < .7 || distanceToLine([x,y],way) < 1.1) return false;
  if (Math.hypot(x-ring.center[0],y-ring.center[1]) < ring.radius+sand || land.clearance(x,y) < .4) return false;
  return !land.decks.some(deck => inside([x,y],deck.polygon));
}

// A carpet close to the great tree and looser drifts further out, in map metres.
export function flowerSpots(land) {
  const isle = isleOf(land), [tx,ty] = isle.spots.tree.center, [cx,cy] = isle.center, found = [];
  for (let gx=-21;gx<=21;gx+=.5) for (let gy=-21;gy<=21;gy+=.5) {
    const n = Math.round((gx+21)*100+(gy+21)*2), x = cx+gx+.4*(random(n,1)-.5), y = cy+gy+.4*(random(n,2)-.5);
    const tree = Math.hypot(x-tx,y-ty), dense = Math.exp(-Math.max(tree-3.5,0)/4.2);
    if (random(n,3) > .36+.62*dense*(.6+.4*smooth(x,y)) || !free(land,isle,x,y,2.8)) continue;
    const kind = tree < 9.5 ? nearTree[Math.floor(10*random(n,4))] : drift[Math.floor(smooth(x*1.7,y*1.7)*8) % 8];
    found.push({x,y,kind,turn:6.28*random(n,5),size:.75+.35*random(n,6)});
  }
  return found;
}

// Grass along the edge of the sand, both in and out, with gaps where the sand shows.
export function tuftSpots(land) {
  const isle = isleOf(land), {center:[cx,cy],radius} = isle.ring, found = [];
  for (let i=0;i<300;i++) {
    const a = i*2.39996, r = radius-.5+3*random(i,7)**1.5, x = cx+r*Math.cos(a), y = cy+r*Math.sin(a);
    if (smooth(x*2.3,y*2.3) < .42 || !free(land,isle,x,y,-.6)) continue;
    found.push({x,y,turn:6.28*random(i,8),size:.7+.4*random(i,9)});
  }
  return found;
}

const stoneCode = [
  ['#include <common>','#include <common>\nuniform float isleWet;'],
  ['#include <roughnessmap_fragment>','float roughnessFactor=mix(clamp(texture2D(normalMap,vNormalMapUv).b,.3,1.),.35,.8*isleWet);'],
  // Blue of the second picture holds the roughness, so the relief is rebuilt from red and green.
  ['#include <normal_fragment_maps>',`
    vec3 mapN=vec3(texture2D(normalMap,vNormalMapUv).xy*2.-1.,0.);
    mapN.z=sqrt(max(0.,1.-dot(mapN.xy,mapN.xy)));
    normal=normalize(tbn*mapN);`],
  ['#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=1.-.3*isleWet;']
];

// Also for the plume grass of the mist isles.
export function plantCode(foot, gain) {
  return {vertex:[
    ['#include <common>','#include <common>\nuniform float leafTime, leafAmplitude;'],
    ['#include <begin_vertex>',`#include <begin_vertex>
      mat4 iPlace=modelMatrix;
      #ifdef USE_BATCHING
        iPlace=modelMatrix*batchingMatrix;
      #endif
      // Stems bend by the square of their height over the foot of their model, leaves tremble on top.
      vec3 iAt=(iPlace*vec4(transformed,1.)).xyz;
      float iHigh=clamp(iAt.y-iPlace[3].y-${foot},0.,1.5);
      vec2 iSway=vec2(.8,.6)*sin(leafTime*.7+dot(iAt.xz,vec2(.31,.17)))*(1.+18.*leafAmplitude)*iHigh*iHigh*.06;
      iSway+=vec2(sin(leafTime*2.1+iAt.x*3.),cos(leafTime*1.8+iAt.z*2.7))*iHigh*(.006+.2*leafAmplitude);
      transformed+=(inverse(iPlace)*vec4(iSway.x,0.,iSway.y,0.)).xyz;`]
  ],fragment:[
    // Upright cards seen nearly edge-on would be thin stripes: they fade out by the angle between the view and the card, flat ones stay.
    ['#include <map_fragment>',`#include <map_fragment>
${leafPaint([.006,.0065,.004],gain)}
      vec3 iCard=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
      float iEdge=smoothstep(.12,.42,abs(dot(iCard,normalize(vViewPosition))));
      diffuseColor.a*=mix(1.,iEdge,1.-smoothstep(.45,.75,abs((vec4(iCard,0.)*viewMatrix).y)));`],
    // The card has no thickness: both sides take the light of the whole clump, which leans towards the sky.
    ['#include <normal_fragment_begin>','vec3 normal=normalize(normalize(vNormal)+1.3*(viewMatrix*vec4(0.,1.,0.,0.)).xyz), nonPerturbedNormal=normal;'],
    ['#include <lights_fragment_begin>',T => T.ShaderChunk.lights_fragment_begin.replaceAll('? getShadow(','? .4+.6*getShadow(')],
    ['#include <lights_fragment_end>',`#include <lights_fragment_end>
      reflectedLight.indirectDiffuse*=1.5;
      reflectedLight.directSpecular*=.1;
      #if NUM_DIR_LIGHTS>0
        // Low sun shines through the leaves.
        float iThrough=pow(max(dot(normalize(vViewPosition),-directionalLights[0].direction),0.),3.);
        reflectedLight.directDiffuse+=diffuseColor.rgb*min(directionalLights[0].color,vec3(1.6))*vec3(.85,1.,.6)*iThrough*.35;
      #endif`]
  ]};
}

export function patch(T, material, key, uniforms, {vertex = [],fragment = []}) {
  material.customProgramCacheKey = () => 'isle-'+key;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,uniforms);
    for (const [from,to] of vertex) shader.vertexShader = shader.vertexShader.replace(from,to);
    for (const [from,to] of fragment) shader.fragmentShader = shader.fragmentShader.replace(from,typeof to === 'function' ? to(T) : to);
  };
  return material;
}

function build(T, mergeGeometries, kit, land, {leaves,wet}) {
  const isle = isleOf(land), model = name => kit.getObjectByName(name), at = new T.Object3D(), group = new T.Group();
  group.name = 'Duel isle';
  const props = isle.props.filter(p => model(p.kind));
  function pose({center:[x,y],rot = 0,level = .8,size = 1,mirror}) {
    at.position.set(x,level,-y);
    at.rotation.y = rot*Math.PI/180;
    at.scale.set(mirror ? -size : size,size,size);
    at.updateMatrix();
    return at.matrix;
  }
  // Bank pieces stand with their face on the origin, the map gives the middle of their body.
  const placed = (name,p) => {
    const g = model(name).geometry.clone();
    if (p.length) g.translate(0,0,.56);
    g.applyMatrix4(pose(p));
    if (p.mirror) {
      const index = g.index.array;
      for (let i=0;i<index.length;i+=3) [index[i],index[i+1]] = [index[i+1],index[i]];
    }
    return g;
  };
  const parts = props.filter(p => solid(p.kind)).map(p => placed(p.kind,p));
  const rock = patch(T,model('Ledge_A').material.clone(),'stone',{isleWet:wet},{fragment:stoneCode});
  const stones = new T.Mesh(mergeGeometries(parts),rock);
  parts.forEach(g => g.dispose());
  lightShadow(T,stones,.5);
  stones.customDepthMaterial = ownDepth(T);
  stones.receiveShadow = true;
  // Loose plants and the grass that belongs to the solid things share one draw, bushes and leaves that cast a shadow another.
  const source = model('Meadow_A').material;
  Object.assign(source,{side:T.DoubleSide,transparent:false,depthWrite:true,alphaTest:.4,roughness:1});
  const leafy = (key,foot,gain) => patch(T,source.clone(),key,leaves,plantCode(foot,gain));
  function batch(list, material) {
    const shapes = [...new Set(list.map(([name]) => name))].map(model);
    const total = part => shapes.reduce((sum,{geometry:g}) => sum+part(g),0);
    const mesh = new T.BatchedMesh(list.length,total(g => g.attributes.position.count),total(g => g.index.count),material), ids = {};
    for (const o of shapes) ids[o.name] = mesh.addGeometry(o.geometry);
    list.forEach(([name,p]) => mesh.setMatrixAt(mesh.addInstance(ids[name]),pose(p)));
    mesh.sortObjects = false;
    mesh.receiveShadow = true;
    return mesh;
  }
  const spot = ({x,y,turn,size}) => ({center:[x,y],rot:turn*57.3,size});
  const loose = [...flowerSpots(land).map(s => ['Meadow_'+'ABCD'[s.kind],spot(s)]),...tuftSpots(land).map(s => ['Tuft',spot(s)])];
  const meadow = batch([...loose,...props.filter(p => model(p.kind+'-turf')).map(p => [p.kind+'-turf',{...p,center:p.length ? shifted(p) : p.center}])],leafy('meadow','.0',1.9));
  const covers = props.filter(p => /^(Bush|Branch)/.test(p.kind));
  const cover = batch(covers.map(p => [p.kind === 'Branch' ? 'Branch-leaves' : p.kind,p]),leafy('cover','.3',.6));
  cover.customDepthMaterial = new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:source.map,alphaTest:.4,side:T.DoubleSide});
  group.add(stones,meadow,cover);
  return {group,stones,meadow,cover,loose:loose.map(([,p]) => p.center),bushes:covers.map(p => p.center),kit};
}

// The turf of a bank piece is a model of its own, so it takes the place of the face, not of the body.
function shifted({center:[x,y],rot}) {
  const a = rot*Math.PI/180;
  return [x+.56*Math.sin(a),y-.56*Math.cos(a)];
}

export function placeIsle(scene, land) {
  const [cx,cy] = isleOf(land).center;
  let state = 'away', shown = null, waiting = null, from = null, level = null, kept = false, light = false;
  async function fetchKit() {
    const T = await import('three');
    const [{mergeGeometries},{getSmartGltfLoader},{leaves},{rain}] = await Promise.all([import('three/addons/utils/BufferGeometryUtils.js'),
      import('../floor-001/glb-rig-loader.js'),import('./foliage.js'),import('./ground.js')]);
    const kit = (await getSmartGltfLoader().loadAsync(light ? './isle_low.glb' : './isle.glb')).scene;
    shown = build(T,mergeGeometries,kit,land,{leaves,wet:rain});
    scene.add(shown.group);
    state = 'here';
  }
  function prepare() {
    if (state === 'here') return Promise.resolve();
    if (state !== 'loading') {
      state = 'loading';
      waiting = fetchKit().catch(error => { state = 'failed'; later(() => { if (state === 'failed') state = 'away'; }); throw error; });
    }
    return waiting;
  }
  function leave() {
    scene.remove(shown.group);
    const resources = new Set([shown.stones.geometry,shown.stones.material,shown.stones.customDepthMaterial,shown.meadow,shown.meadow.material,shown.cover,shown.cover.material,shown.cover.customDepthMaterial]);
    shown.kit.traverse(o => {
      if (!o.isMesh) return;
      resources.add(o.geometry).add(o.material);
      for (const value of Object.values(o.material)) if (value?.isTexture) resources.add(value);
    });
    for (const r of resources) r.dispose();
    shown = null;
    from = level = null;
    state = 'away';
  }
  function update(player, quality) {
    const away = Math.hypot(player.x-cx,player.z+cy);
    light = quality !== 'laptop';
    if (state === 'away' && away < load) prepare().catch(error => console.error('決鬥小島載入失敗',error));
    // A trip asks for the island while the player is still far away; it is kept until they have arrived.
    if (away < load) kept = false;
    if (state !== 'here') return;
    if (away > release && !kept) { leave(); return; }
    const phone = quality !== 'laptop';
    shown.stones.castShadow = shown.cover.castShadow = !phone && away < 80;
    // Plants are sorted out again only after a walk of a few metres.
    if (from && level === phone && Math.hypot(player.x-from.x,player.z-from.z) < 3) return;
    from = {x:player.x,z:player.z};
    level = phone;
    const far = reach[phone ? 'phone' : 'laptop'];
    shown.loose.forEach(([x,y],i) => shown.meadow.setVisibleAt(i,(!phone || i%sparse === 0) && Math.hypot(x-player.x,y+player.z) < far));
    shown.bushes.forEach(([x,y],i) => shown.cover.setVisibleAt(i,!phone || Math.hypot(x-player.x,y+player.z) < bushReach));
  }
  update.prepare = place => {
    if (place !== id) return null;
    kept = true;
    return prepare();
  };
  return update;
}
