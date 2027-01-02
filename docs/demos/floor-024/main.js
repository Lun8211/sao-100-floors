import * as T from 'three';
import { initialQuality, sampleQuality, trimOf } from './quality.js';
import { createDynres, enabled as dynresOn } from '../../shared/dynres/dynres.js';
import { createOutline } from './outline.js';
import { makeGround } from './ground.js';
import { makeCauseway } from './causeway.js';
import { readFlags, flags } from './flags.js';
import { createChests } from './chest.js';
import { createChestView } from './chest-view.js';
import { createRuler } from './ruler.js';
import { createRulerView } from './ruler-view.js';
import { ruler as rulerData } from './ruler-data.js';
import { createPets } from './pets.js';
import { createPetView } from './pet-view.js';
import { createGrowth } from './growth.js';
import { connectFieldLoot } from './field-loot.js';
import { reserveCount } from './skill-slots.js';
import { createLoot } from './loot.js';
import { createProgress } from './progress.js';
import { createSfx, loadSfx, voice } from './sfx.js';
import { createAmbient } from './ambient.js';
import { createFootsteps, createFoeSound } from './steps.js';
import { play as playCombat } from './combat-sfx.js';
import { talkStory } from './story-talk.js';
import { createBoard } from './board.js';
import { createWallet } from './wallet.js';
import { createItems } from './items.js';
import { createShop } from './shop.js';
import { createStallDesk } from './stall-desk.js';
import { createGear } from './gear.js';
import { createSmithy } from './smithy.js';
import { createHerbs } from './herb.js';
import { createLife, loadMinigames } from './life.js';
import { folkLines } from './folk-lines.js';
import { items as itemTable } from './drops-data.js';
import { mountLife } from './life-panel.js';
import { createHerbalist } from './herbalist-npc.js';
import { cartBlockers, herbalist as herbalistData } from './herb-data.js';
import { createHerbView } from './herb-view.js';
import { shops as gearShops } from './gear-data.js';
import { createSettings, levels as qualityLevels } from './settings.js';
import { createFoeTurn, halfWidth } from './foe-turn.js';
import { byDevice } from '../../shared/status-hud/keys.js';
import { createMenu } from './menu.js';
import { readRecord } from './boss.js';
import { makeCeiling } from './ceiling.js';
import { makeFarShore } from './far-shore.js';
import { placeIsle } from './isle-props.js';
import { placeMist } from './mist-isles.js';
import { makeReed } from './reed.js';
import { footing, moorings, underfoot } from './walk.js';
import { createLand } from './land.js';
import { field as sunkenTown } from './sunken-plan.js';
import { field as reedShore } from './reed-ground.js';
import { createSunken } from './sunken.js';
import { field as lockChamber } from './chamber-plan.js';
import { createChamber } from './chamber.js';
import { createZones } from './zones.js';
import { createWilds } from './wilds.js';
import { createEcology } from './ecology.js';
import { systems } from './systems.js';
import { createActions } from './actions.js';
import { createMapState, mapData } from './map-state.js';
import { createMapView } from './map-view.js';
import { legend, stairsMark, serviceMarks } from './map-marks.js';
import { createTravel } from './travel.js';
import { stops as travelStops, allOpen } from './travel-stops.js';
import { createStatus } from './status.js';
import { edgeOf } from './combat-edge.js';
import { createTravelView } from './travel-view.js';
import { createCity, inside } from './city-map.js';
import { buildCity, shoreField } from './city.js';
import { placeShopHouses } from './shop-houses.js';
import { placeGearShops } from './gear-shops.js';
import { placeWinter } from './winter-scene.js';
import { createSnowCover } from './winter-snow.js';
import { createWinter } from './winter.js';
import { createNearLayer } from './near-layer.js';
import { createSolidGrid } from './solid-grid.js';
import { placeXmas } from './xmas.js';
import { photoMode, setupPhoto } from './photo.js';
import { createFloorPhoto } from './group-photo-floor.js';
import { fir as xmasFir } from './xmas-data.js';
import { createCrab, lead } from './winter-crab.js';
import { crab as crabSpec, coldZones, mast as winterMast, middleOf, snowfall } from './winter-data.js';
import { investigation } from './quest.js';
import { height, pose, ferryAt, sailPose } from './lake.js';
import { createSail } from './sail.js';
import { lampLight, skyLift } from './dawn.js';
import { hint as guideHint, autoOpen, setsOff } from './guide-data.js';
import { createWater } from './water.js';
import { harborSound } from './audio.js';
import { createMusic, loadScores } from './music.js';
import { makeClerk } from './clerk.js';
import { lightBodies, loadNpc, loadProps, lodFile } from './npcs.js';
import { createFolk } from './folk.js';
import { createTownLife } from './town-life.js';
import { folk } from './folk-places.js';
import { update as updateLeaves } from './foliage.js';
import { loadHarbor } from './harbor.js';
import { dressStall } from './harbor-stall.js';
import { mergeFlat } from './flat-merge.js';
import { landmarks } from './landmarks.js';
import { shadowProxy, farShape } from './shadow-proxies.js';
import { distant, lightShadow } from './fewer.js';
import { close, createFarView, fullest, talking as apart, talkingPhone } from './far-view.js';
import { lookAtHero } from './see-through.js';
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';
import { createHeroes } from './heroes.js';
import { meetXi } from './xi-place.js';
import { talkToFolk } from './folk-talk.js';
import { lightTownsfolk, setPeopleLight } from './people-light.js';
import { heroes as fighters } from './combat-data.js';
import { createFight } from './fight.js';
import { createBurstOverlay } from './burst-overlay.js';
import { fitCamera } from './camera-clip.js';
import { viewOf } from './entrance.js';
import { pickTurn } from './burst-cinema.js';
import { feel } from './feel.js';
import { dummyPieces } from './dummies.js';
import { createAincradCinemaPipeline } from '../floor-001/aincrad-lighting.js';
import { withPhotoLook } from './photo-look.js';
import { AincradClock } from '../../shared/sky/sky-core.js';
import { AincradSky, loadStarData } from '../../shared/sky/sky-render.js';
import { limitTextures } from './texture-budget.js';
import { announce, install, must, mustJson, spare, spareBytes, started } from './files.js';
import { createLoadPanel } from './load-panel.js';
import { createPlaceGuard } from './place-guard.js';
import { watchOrientation } from './orient.js';
import { createFpsMeter } from '../../shared/fps-meter/fps-meter.js';

install(getSmartGltfLoader(),limitTextures);

function block(parent, dimensions, position, color) {
  const mesh = new T.Mesh(new T.BoxGeometry(...dimensions),
    new T.MeshStandardMaterial({ color }));
  mesh.position.set(...position);
  parent.add(mesh);
  return mesh;
}

async function place(scene, path, height, x, z, yaw = 0, load = spare) {
  const { scene: model } = await load('./' + path);
  const bounds = new T.Box3().setFromObject(model);
  const size = bounds.getSize(new T.Vector3());
  if (!(size.y > 0)) throw Error('模型尺寸異常 ' + path);
  model.scale.multiplyScalar(height / size.y);
  model.rotation.y = yaw;
  bounds.setFromObject(model);
  const center = bounds.getCenter(new T.Vector3());
  model.position.add(new T.Vector3(x - center.x, .8 - bounds.min.y, z - center.z));
  scene.add(model);
  return model;
}

export async function start() {
  const loadPanel = createLoadPanel();
  announce(loadPanel);
  const [world,shapes,cityData] = await Promise.all(['data','shapes','city'].map(name => mustJson('./world/'+name+'.json')));
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.shadowMap.enabled = true;
  document.body.append(renderer.domElement);
  const scene = new T.Scene();
  scene.fog = new T.FogExp2(0xabcddd, .008);
  const camera = new T.PerspectiveCamera(48, 1, .1, 9000);
  const baseFov = camera.fov;
  const params = new URLSearchParams(location.search);
  const review = params.get('map') === 'review', photo = photoMode(params);
  const hud = await systems.hud(params.get('hud'))(renderer.domElement);
  const store = await systems.store(), skills = systems.skills({heroes:fighters,store}), bag = systems.bag({store}), growth = createGrowth(store), vitals = systems.vitals({max:growth.hp});
  const settings = createSettings(store), urlQuality = params.get('quality');
  const chosenQuality = () => (photo ? 'laptop' : null) ?? urlQuality ?? qualityLevels[settings.get('quality')] ?? null;
  let override = chosenQuality();
  let level = initialQuality(matchMedia('(pointer:coarse)').matches,override);
  let slow = 0, trim = 0, resumed = performance.now();
  const dynres = createDynres({ on: dynresOn(params.get('dynres')), apply: () => resize() });
  window.__f024dynres = { get scale(){ return dynres.scale; }, get ratio(){ return renderer.getPixelRatio(); }, on: dynres.on };
  // Test hook: ?dynres_test=slow, or window.__f024slow = ms, burns that long each frame.
  if (params.get('dynres_test') === 'slow') window.__f024slow = 25;
  let fpsMeter = createFpsMeter({ getScale: () => dynres.on ? dynres.scale : null });
  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(photo ? 2 : (level === 'laptop' ? Math.min(devicePixelRatio, 1.5) : 1)*dynres.scale);
    renderer.setSize(innerWidth, innerHeight);
  }
  resize();
  addEventListener('resize', resize);
  const unwatchOrientation = watchOrientation();
  const pipeline = withPhotoLook(renderer, createAincradCinemaPipeline(renderer, camera));
  const sun = new T.DirectionalLight();
  const hemi = new T.HemisphereLight(), shade = new T.Color(), aim = new T.Vector3();
  scene.add(sun, sun.target, hemi);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(level === 'laptop' ? 2048 : 1024);
  Object.assign(sun.shadow.camera,{left:-13,right:13,top:13,bottom:-13,near:200,far:360});
  sun.shadow.normalBias = .03;
  // The sky takes the stars as they arrive, so a download that hangs does not hold up the start.
  await Promise.race([loadStarData(),new Promise(go => setTimeout(go,8000))]);
  const sky = new AincradSky({ renderer, scene, camera, preset: { floor: 24 } });
  const clock = new AincradClock();
  const shoot = photo ? setupPhoto({renderer,scene,sun,clock,camera}) : null;
  if (shoot) pipeline?.setLook?.('photo');
  const live = readFlags(store,{review,listed:params.get('flag')}), charted = mapData(world,shapes,live), [yard] = charted.yards, arena = params.has('foes') ? await import('./foe-arena.js') : null;
  if (arena) yard.objects = arena.cleared(yard.objects);
  const city = createCity({...cityData,yard:[...yard.objects,...folk,...cartBlockers(),{center:rulerData.center,radius:.5}]});
  // The sail tree of the year-end event is solid while it stands; the city map does not know it.
  let maststand = false;
  const stoodOn = city.stand;
  const inShop = (x,y) => Object.values(gearShops).some(s => Math.abs(x-s.box.at[0]) < s.box.size[0]/2 && Math.abs(y-s.box.at[1]) < s.box.size[2]/2);
  let xmas = null;
  city.stand = (x,y,from,beyond) => maststand && (Math.hypot(x-winterMast.center[0],y-winterMast.center[1]) < winterMast.solid || xmas?.solid(x,y)) || inShop(x,y) ? null : stoodOn(x,y,from,beyond);
  const land = createLand(charted,city,[sunkenTown,reedShore,lockChamber]), zones = createZones(world,charted.places);
  const isle = land.islands.find(i => i.ring), {table:desk,recorder:seat,bell} = isle.spots;
  const shores = [...city.islands,...land.decks].map(d => d.polygon);
  const {water,updateWater,swell,still} = createWater(T,scene,shoreField(shores,[-170,-185,600,916]),isle.center);
  const updateGround = makeGround(T,scene,land), causeway = makeCauseway(T,scene,land), updateCeiling = makeCeiling(scene), updateShore = makeFarShore(scene), updateIsle = placeIsle(scene,land), updateMist = placeMist(scene,land), sunken = createSunken(scene,sun), reed = makeReed(scene), chamber = createChamber(scene);
  if (review && params.has('ruins')) fpsMeter = (await import('./ruins-compare.js')).compareRuins({sunken,meter:fpsMeter,getScale:() => dynres.on ? dynres.scale : null});
  let groundWetness = 0;
  const player = new T.Group();
  const sound = harborSound(player.position);
  const {chime,ambience} = sound;
  const scores = {};
  loadScores().then(found => Object.assign(scores,found));
  const music = createMusic(() => sound.line,scores);
  scene.add(player);
  player.position.y = .8;
  const [prop, hero, recorder] = await Promise.all([
    loadProps(level), createHeroes(player,store), loadNpc(lodFile('./npc_hoen.glb',level),[seat.center[0],.8,-seat.center[1]],-1.35)
  ]);
  // Night fill so the walker stays readable between the path lamps.
  const glow = new T.PointLight(0xbcd2ff,0,9,1.4);
  glow.position.set(2.2,2.6,.8);
  player.add(glow);
  scene.add(recorder.model);
  const updateFolk = createFolk(scene,() => level,(x,y,z) => inPicture(x,y,z));
  const lookDir = new T.Vector3();
  const farView = createFarView(T);
  farView.add(swell,{size:Infinity,stand:still,swap:70});
  const townLife = arena || photo ? null : createTownLife({scene,data:cityData,guards:[[3.7,3.1]],ground:underfoot({city,land}),free:(x,y) => city.stand(x,y) != null,quality:() => level,look:() => camera.getWorldDirection(lookDir),seen:(x,y,z) => inPicture(x,y,z),shown:() => !groupPhoto?.busy,festive:() => Boolean(winter?.open)});
  const harbor = await loadHarbor(scene,land);
  const lightPath = landmarks(scene,world,land,harbor,level,(object,stand,swap = 350) => farView.add(object,{stand,swap,wall:(...line) => behindHouses(...line)}));
  const townKit = (await must('./town.glb')).scene;
  const town = buildCity(scene,city,townKit,[...land.props,...dummyPieces(yard.objects)]);
  const shopHouses = await placeShopHouses(scene,city);
  const solids = [...town.solids,sunken.barrier,chamber.barrier];
  // The town's shell is far too big to test triangle by triangle for every camera ray, so it sits in a grid; the small proxies go through a Raycaster.
  const grid = createSolidGrid(town.solids);
  const {blocked} = createSolidGrid([town.screen,...shopHouses.screens()]), behindHouses = (from,[x,y,z]) => blocked(from.x,from.y,from.z,x,y,z);
  const inPicture = farView.person(camera,behindHouses);
  // A causeway reaches far from the town; from the streets most of it is behind houses.
  town.walls(blocked,causeway.children.flatMap(road => road.userData.pieces ?? []));
  const loose = new T.Raycaster();
  function rayHit(from, dir, far) {
    let best = grid.cast(from.x,from.y,from.z,dir.x,dir.y,dir.z,far);
    loose.set(from,dir);
    loose.far = far;
    for (const s of solids) if (!grid.covers(s)) best = Math.min(best,loose.intersectObject(s,true)[0]?.distance ?? Infinity);
    return best;
  }
  // Simple proxies keep camera and sight rays cheap. The visible stall is a single model.
  function proxy(size, position) {
    const mesh = block(scene,size,position,0);
    mesh.visible = false;
    solids.push(mesh);
  }
  for (const x of [-432,-428]) {
    for (const z of [-5,-2.6]) proxy([.22,3,.22],[x,2.3,z]);
  }
  proxy([5.2,.16,3.1],[-430,4.05,-3.8]);
  // Testing the gate's own 220,000 triangles every frame cost up to 12 ms.
  for (const x of [-1.8,1.8]) proxy([1.4,5.6,1.8],[x,3.6,-4.5]);
  proxy([.5,1.8,.5],[3.7,1.7,-3.1]);
  // A prop with a coarse stand of its own beyond `swap` metres, and the shadow of a coarse copy.
  // With `far` the stand itself is coarser once more from `far.swap` metres.
  function standing(object, cell, swap, shadow, far = null) {
    const stand = new T.Group(), [near,plain] = [cell,far?.cell].map(size => size && new T.Mesh(distant(T,object.geometry,size),object.material));
    stand.position.copy(object.position); stand.quaternion.copy(object.quaternion); stand.scale.copy(object.scale);
    for (const mesh of [near,plain]) if (mesh) { mesh.userData.flat = true; stand.add(mesh); }
    object.parent.add(stand);
    if (plain) { stand.updateMatrixWorld(true); farView.add(near,{stand:plain,swap:far.swap}); }
    lightShadow(T,object,shadow);
    return [object,{stand,swap}];
  }
  const [stall,stallFar] = standing(prop('Stall',scene,[-430,.8,-3.5]),.2,90,.06,{cell:.5,swap:250});
  farView.add(stall,{...stallFar,wall:behindHouses});
  // Trays and fish of a few centimetres: nothing of them shows across the lake.
  const stallDress = farView.add(dressStall(T,scene),{wall:behindHouses,detail:.5});
  const ledger = farView.add(prop('Ledger',scene,[-430.05,1.81,-2.86],.08));
  farView.add(prop('Inkwell',scene,[-429.62,1.81,-2.92]));
  const [deskX,deskY] = desk.center;
  const table = farView.add(lightShadow(T,prop('Table',scene,[deskX,.8,-deskY],-Math.PI/2),.05));
  const chart = farView.add(prop('Map',scene,[deskX,1.568,-deskY-.1],-Math.PI/2));
  chart.userData.flat = true; // a sheet of paper on the table
  farView.add(prop('Inkwell',scene,[deskX+.16,1.568,-deskY+.46]));
  farView.add(recorder.model,{size:1.8});
  farView.add(...standing(prop('Bell',scene,[bell.center[0],.8,-bell.center[1]],-Math.PI/2+.3),.15,70,.08));
  const boat = (await must(lodFile('./skiff.glb',level))).scene;
  mergeFlat(T,boat);
  const buoy = new T.Group();
  scene.add(buoy);
  // Something small on the harbour, by points `cell` metres apart from `swap` metres on.
  const coarseFrom = (object, cell, swap) => {
    const plain = new T.Mesh(distant(T,object.geometry,cell),object.material);
    plain.position.copy(object.position); plain.quaternion.copy(object.quaternion); plain.scale.copy(object.scale);
    plain.userData.flat = true;
    object.parent.add(plain);
    object.updateWorldMatrix(true,false);
    farView.add(object,{stand:plain,swap});
  };
  coarseFrom(prop('Buoy',buoy,[0,0,0]),.3,130);
  coarseFrom(prop('Pennant',buoy,[0,1.68,0],Math.PI/2),.3,130);
  buoy.position.set(-434,0,7.5); // where the waves lift it, below
  farView.add(buoy,{wall:behindHouses});
  scene.add(boat);
  const ferry = boat.clone();
  scene.add(ferry);
  // The year-end tree is drawn from the plaza and the lanterns of the harbour boat hang on its gunwale.
  const winterScene = await placeWinter(scene,{height:(x,z) => footing({city,land})(x,z),open:() => Boolean(winter?.open)});
  winterScene.hang(boat);
  farView.add(winterScene.body,{wall:behindHouses,room:.2});
const nearLayer = createNearLayer({scene,camera});
  xmas = placeXmas(scene,{data:city,ground:{surface:city.surface,stand:stoodOn},height:(x,z) => footing({city,land})(x,z),open:() => Boolean(winter?.open),hung:() => winter?.hung ?? '',lantern:winterScene.lantern,wall:behindHouses,placed:body => farView.add(body,{wall:behindHouses,room:.2})});
  const snowCover = createSnowCover(scene);
  // Builds the shaders of what the scene holds, for the cinema pipeline's target (colour space and tone mapping differ from the screen's).
  // Things that stream in later (people, far houses, the fir) are picked up by `watchPrograms` as soon as they appear, so that the first
  // picture which shows them does not stall on a shader build.
  const compiled = new WeakSet(), shaderTarget = new T.WebGLRenderTarget(2,2);
  let shaderTick = 0;
  function buildPrograms(root) {
    const tone = renderer.toneMapping;
    try {
      renderer.toneMapping = T.NoToneMapping;
      renderer.setRenderTarget(shaderTarget);
      return renderer.compileAsync(root,camera,scene).catch(error => console.warn('著色器預熱失敗',error));
    } catch (error) {
      console.warn('著色器預熱失敗',error);
      return null;
    } finally {
      renderer.setRenderTarget(null);
      renderer.toneMapping = tone;
    }
  }
  function watchPrograms(root = scene) {
    const fresh = [];
    root.traverse(o => {
      if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.material) return;
      const list = [o.material].flat();
      if (list.every(m => compiled.has(m))) return;
      list.forEach(m => compiled.add(m));
      fresh.push(o);
    });
    if (!fresh.length) return null;
    return Promise.resolve(buildPrograms({traverse:run => fresh.forEach(run),traverseVisible:() => {}})).then(() => firstUse(fresh));
  }
  // A built program still costs its first draw (on Windows the browser finishes it then, tens of ms each), so the fresh things are
  // drawn once, unculled and alone, into the small target: on a layer of their own, with the lights that light the scene now.
  const ownLayer = 31;
  function firstUse(list) {
    const attached = list.filter(o => { let p = o; while (p.parent) p = p.parent; return p === scene; });
    if (!attached.length) return;
    const lights = [], undo = [], set = (o, key, value) => { if (o[key] !== value) { undo.push([o,key,o[key]]); o[key] = value; } };
    scene.traverseVisible(o => { if (o.isLight) lights.push(o); });
    const tagged = [...lights];
    for (const o of attached) {
      for (let p = o; p; p = p.parent) set(p,'visible',true);
      set(o,'frustumCulled',false);
      tagged.push(o);
    }
    for (const o of tagged) o.layers.enable(ownLayer);
    const mask = camera.layers.mask, tone = renderer.toneMapping, shadows = renderer.shadowMap.autoUpdate;
    try {
      camera.layers.set(ownLayer);
      renderer.toneMapping = T.NoToneMapping;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(shaderTarget);
      renderer.render(scene,camera);
    } catch (error) {
      console.warn('著色器預熱失敗',error);
    } finally {
      renderer.setRenderTarget(null);
      renderer.shadowMap.autoUpdate = shadows;
      renderer.toneMapping = tone;
      camera.layers.mask = mask;
      for (const o of tagged) o.layers.disable(ownLayer);
      for (const [o,key,value] of undo.reverse()) o[key] = value;
    }
  }
  async function warmPrograms() { await watchPrograms(); }
  // The camera sees the tree as solid only while the event is on.
  // The modeled workshops with their keepers; an unseen box of the same body keeps the player and the camera out.
  const gearHouses = await placeGearShops(scene,gearShops,{height:(x,z) => footing({city,land})(x,z),seen:inPicture});
  for (const s of Object.values(gearShops)) { const box = block(scene,s.box.size,[s.box.at[0],(s.box.size[1]/2)+(footing({city,land})(s.box.at[0],-s.box.at[1]) ?? .8),-s.box.at[1]],0); box.visible = false; solids.push(box); }
  const mastBlock = block(scene,[2.3,7.3,2.3],[winterMast.center[0],.8+3.65,-winterMast.center[1]],0);
  mastBlock.visible = false;
  const firBlock = block(scene,[2.6,8,2.6],[xmasFir.center[0],.8+4,-xmasFir.center[1]],0);
  firBlock.visible = false;
  harbor.canopy(ferry);
  moorings.forEach((x,i)=>farView.add(prop('Bollard',scene,[x,.8,6.55],i*1.7)));
  const results = await Promise.allSettled([
    place(scene, lodFile('gate.glb',level), 6, 0, -4.5, 0, must),
    place(scene, lodFile('npc_gate_guard.glb',level), 1.78, 3.7, -3.1),
    place(scene, 'prop_guild_quest_board_low.glb', 2.8, -16.5, 18.5, 2.52),
    place(scene, 'npc_gate_guard_far.glb', 1.78, 3.7, -3.1),
    ...level === 'laptop' ? [place(scene, 'npc_gate_guard_low.glb', 1.78, 3.7, -3.1)] : []
  ]);
  for (const guard of [results[1].value,results[3].value]) if (guard) lightTownsfolk(guard);
  // The body between lies on the same pictures as the full one, so it wears the same material.
  if (results[4]?.value) results[1].value?.traverse(o => { if (o.isMesh) results[4].value.traverse(l => { if (l.isMesh) l.material = o.material; }); });
  // Gate and board from 16 m on: no picture, the colours of the full model at the corners.
  const afar = await Promise.all(['gate','prop_guild_quest_board'].map(async (name,i) => {
    const model = results[[0,2][i]].value;
    if (!model) return null;
    const far = await spare(`./${name}_far.glb`).then(g => g.scene,error => { console.error(error); return null; });
    if (!far) return null;
    far.position.copy(model.position); far.quaternion.copy(model.quaternion); far.scale.copy(model.scale);
    far.traverse(o => { o.userData.flat = true; o.receiveShadow = true; });
    return far;
  }));
  const questBoard = results[2].value && new T.Group();
  if (questBoard) {
    questBoard.add(results[2].value);
    if (afar[1]) questBoard.add(afar[1]);
    farView.add(results[2].value,{stand:afar[1],swap:16});
    scene.add(questBoard);
  }
  const failures = results.filter(r => r.status === 'rejected');
  for (const failure of failures) console.error(failure.reason);
  const eye = new T.Vector3(), direction = new T.Vector3();
  const folks = talkToFolk({player:player.position,clock,teach:(id,now) => id === 'fisher' && life.on && (now ? life.teach('fishing_fisher') : true),talked:id => { hero.face.smile(); dayBoard?.talked(id); },flagsOn:() => readFlags(store,{review,listed:params.get('flag')})},meetXi({scene,player:player.position,land,clock},investigation(player.position,world,isle,clock,id => {
    if (id === 'map') return true;
    eye.copy(player.position);
    eye.y += 1.55;
    if (id === 'logbook') direction.set(-430,1.85,-2.5);
    else direction.set(-434,1.5,7.5);
    direction.sub(eye);
    const away = direction.length();
    return rayHit(eye,direction.normalize(),away) === Infinity;
  },chime,store)));
  let dayBoard = null, winter = null, warmLeft = 0;
  const sail = createSail();
  let lastTrip = null;
  const quest = talkStory({get board() { return dayBoard; },get shop() { return shop; },get winter() { return winter; },get smithy() { return smithy; },get herbs() { return herbs; },get extras() { return [chests,rulers,pets,life]; },player:player.position,store,listed:params.get('flag'),skipAll:() => settings.get('skipStory'),ride:id => {
      const why = travel.canBoard(id) || sail.start({to:id,back:id === 'dawn-harbor',reasons:lastTrip?.reasons ?? []});
      if (why) progress.say(why); else { sfx.play('ferry-whistle'); boardFrom.copy(player.position); face = true; }
      return why;
    },flagged:name => live.add(name),
    duel:mode => (started => { if (started) sfx.play('duel-countdown'); return started; })(wilds?.duel({ring:{x:isle.ring.center[0],z:-isle.ring.center[1],r:isle.ring.radius-.6},stand:(x,z) => footing({city,land})(x,z) ?? 0,mode,share:() => vitals.now/vitals.max}) ?? false),
    idle:() => !book.open && !mapOpen && !travel.moving && !sail.active && !foes.engaged && !fight.trouble,stone:() => Boolean(travel.near()),beaten:() => readRecord(store).beaten},folks);
  const map = createMapState(charted,() => store,review);
  const miniCanvas = document.createElement('canvas'), fullCanvas = document.createElement('canvas');
  let fight, groupPhoto = null;
  const travel = createTravel({stops:travelStops,store,key:'floor-024:stops',all:allOpen(location.search),map,prepare:id => Promise.all([sunken.prepare(id) ?? reed.prepare(id) ?? chamber.prepare(id) ?? updateIsle.prepare(id) ?? updateMist.prepare(id),wilds?.prepare(id)]),move:arrive,at:() => [player.position.x,-player.position.z],busy:() => fight?.trouble ?? ''});
  const updateTravel = createTravelView(scene,travel.points,stone => farView.add(stone,{wall:behindHouses}));
  // Which quest givers have something to offer now; filled in once the board and the pets exist.
  let questOffers = () => false;
  const charts = createMapView(map,miniCanvas,fullCanvas,city,travel.points,() => [...serviceMarks(id => questOffers(id),life.marks()),...stairsMark(name => readFlags(store,{review,listed:params.get('flag')}).has(name))]);
  hud.setMinimap(miniCanvas);
  hud.setMap(fullCanvas);
  const sfxSpecs = await loadSfx(undefined,async url => new Response(await spareBytes(url))), sfx = createSfx(() => sound.line,sfxSpecs);
  const wallet = createWallet(store), field = connectFieldLoot(store,growth,vitals,bag);
  const loot = createLoot(scene,bag,{claim:field?.collect});
  if (field) loot.restore(field.ground());
  const progress = createProgress({growth,vitals,bag,loot,sfx,wallet,field,cheer:() => hero.face.smile()});
  const gear = createGear({store,bag,wallet,sfx,level:() => growth.level,fighting:() => Boolean(foes.engaged || fight?.trouble),claimed:() => (dayBoard?.claimed?.length ?? 0) > 0});
  const smithy = createSmithy({gear,bag,wallet,sfx,teach:who => (life.on ? (who ? life.teach(who) : true) : false),chat:() => (life.on ? life.chat('mining_smithy',clock.time.hours) : null)});
  const herbs = createHerbs({store,bag,wallet,sfx,hours:() => clock.time.hours,winter:() => Boolean(winter?.open),low:() => true,busy:() => paused(),hurt:() => vitals.now,say:text => progress.say(text),picked:(item,info) => dayBoard?.picked(item,info),
    games:() => life.on,play:(...a) => life.play(...a),teach:who => life.teach(who),chat:(who,h) => life.chat(who,h),brewed:(item,info) => dayBoard?.brewed(item,info)});
  // The shared minigames load only when minigame-flag.js is on; until then life.on is false and nothing of it shows.
  const bossDown = () => readFlags(store,{review,listed:params.get('flag')}).has(flags.bellbackDefeated);
  const life = createLife({mg:null,store,bag,wallet,sfx,sfxLevel:() => sound.on ? settings.get('sfx') ?? .8 : 0,hours:() => clock.time.hours,weather:() => lastTrip?.weather ?? 'clear',winter:() => Boolean(winter?.open),bossDown,
    busy:() => paused(),hurt:() => vitals.now,say:text => progress.say(text),names:id => itemTable[id]?.[0] ?? id,caught:(item,info) => dayBoard?.caught(item,info),
    mount:(game,o) => mountLife(game,o,mg)});
  let mg = null;
  loadMinigames().then(m => { mg = m; if (m) { life.attach(m); folkLines.fisher.lines.push(...life.chatLines('fishing_fisher')); } dayBoard?.rearm(); });
  const herbalist = createHerbalist(scene,{height:(x,z) => footing({city,land})(x,z),quality:() => level}), herbView = createHerbView(scene,{herbs,height:(x,z) => footing({city,land})(x,z)});
  farView.add(herbalist.stand,{wall:behindHouses});
  farView.add(scene.getObjectByName('Isle ground'),{wall:behindHouses});
  // The awning of the stall keeps the third-person camera out of it, like the shop boxes do.
  { const {at:[cx,cy],size:[w,d]} = herbalistData.cart, box = block(scene,[w+.1,2.3,d+.1],[cx,(footing({city,land})(cx,-cy) ?? .8)+1.15,-cy],0); box.visible = false; solids.push(box); }
  const chests = createChests({store,bag,wallet,sfx,busy:() => paused(),say:text => progress.say(text)}), chestView = createChestView(scene,{chests,height:(x,z) => footing({city,land})(x,z)});
  const rulers = createRuler({store,bag,wallet,sfx,busy:() => paused(),say:text => progress.say(text),open:() => readFlags(store,{review,listed:params.get('flag')}).has(flags.channelOpen)}), rulerView = createRulerView(scene,{height:(x,z) => footing({city,land})(x,z)});
  const pets = createPets({store,bag,wallet,sfx,busy:() => paused(),say:text => progress.say(text),hours:() => clock.time.hours,rainy:() => lastTrip?.weather === 'light_rain'}), petView = createPetView(scene,{pets,height:(x,z) => footing({city,land})(x,z)});
  let gearClock = 0;
  const gearTick = dt => { gearClock += dt; if (gearClock > 5) { gearClock = 0; gear.flush(); } };
  document.addEventListener('visibilitychange',() => { if (document.hidden) gear.flush(); });
  const items = createItems({games:() => life.on,bag,vitals,sfx,cure:ids => status.clear(ids),ailing:ids => status.ailing(ids),buff:(id,pct,seconds) => status.boost(id,pct,seconds),power:id => herbs.power(id),spent:id => herbs.spent(id),winter:() => Boolean(winter?.open),night:() => clock.time.hours >= 17.5 || clock.time.hours < 5.5,warm:seconds => { warmLeft = seconds; },slots:() => settings.get('quick'),say:text => progress.say(text),warp:() => travel.warp()});
  const status = createStatus({vitals,immune:() => items.calm > 0});
  // A strength or guard draught changes what the sword deals and what a blow takes; the gear keeps the rest.
  const potions = new Proxy(gear,{get(target,key) {
    if (key === 'attack') return who => target.attack(who)*(1+status.power('attack'));
    if (key === 'guard') return who => { const g = target.guard(who), p = status.power('guard'); return p ? g*(1-p) : g; };
    const value = target[key];
    return typeof value === 'function' ? value.bind(target) : value;
  }});
  const stallDesk = createStallDesk({store,bag,wallet,sfx,free:gear.free});
  const shop = createShop({desk:stallDesk,free:gear.free,store,bag,wallet,vitals,sfx,hours:() => clock.time.hours,rest() { vitals.restore(); items.clear(); status.clear(); }});
  async function reloadAfterSave() {
    if (store.flush && !await store.flush()) { progress.say('存檔未寫入，請再試一次'); return; }
    setTimeout(() => location.reload(), 400);
  }
  const menu = createMenu({gear,save:store.exportText ? store : null,reload:reloadAfterSave,bag,items,settings,sfx,story:quest.story,get board() { return dayBoard; },objective:() => quest.view().objective ?? '',go:to => to === 'map' ? toggleMap() : book.toggle(active())});
  const ambient = createAmbient({line:() => sound.line,specs:sfxSpecs,voice,noise:() => sfx.noise()}), steps = createFootsteps({play:(id,options) => sfx.play(id,options)}), foeSound = createFoeSound({play:id => sfx.play(id),fell:() => sound.line && playCombat(sound.line,'kill')});
  const festival = () => Boolean(winter?.open);
  dayBoard = createBoard({store,bag,sfx,festival,bossDown,games:() => life.on,grant:reward => progress.reward(reward),owed:reward => progress.owed(reward),ends:id => { const p = charted.routes.find(r => r.id === id)?.points; return p && [p[0],p[p.length-1]]; },places:id => charted.routes.some(r => r.id.split('--').includes(id))});
  questOffers = id => id === 'board' ? dayBoard.cards.some(c => c.state === 'open') : id.startsWith('pet:') ? pets.state(id.slice(4)) === 'idle' : false;
  const crabLead = createCrab();
  winter = createWinter({store,bag,wallet,sfx,mode:photo ? 'preview' : params.get('winter') ?? '',crab:crabLead,point:() => [player.position.x,-player.position.z],mid:id => middleOf(charted.routes.find(r => r.id === id)?.points)});
  const wilds = arena ? null : createWilds({scene,ground:{land},chamber,store,life:field?.life,ecology:createEcology({store}),hours:() => clock.time.hours,line:() => sound.line,seasonal:pack => {
    if (pack.id !== 'reed-shore' || !winter.open || crabLead.gone) return null;
    // The frost crab takes the place of the last sea crab, so the shallows keep their six.
    const list = [...pack.places], last = list.map(p => p.kind).lastIndexOf('crab');
    // Where the hour has sent the crabs away it comes on top, and the shallows still keep their six at most.
    list.splice(last < 0 ? list.length : last,last < 0 ? 0 : 1,{kind:'frostcrab',yaw:Math.PI/4,level:.2,at:[crabSpec.home[0],-crabSpec.home[1]],inside:() => true,passive:true,stroll:0});
    return list.slice(0,6);
  },won:reward => { music.play('victory',1); progress.bossDown(reward); return quest.won(); },down:foe => { if (foe.kind === 'frostcrab') { if (winter.defeated()) progress.say('拾起一片霜紋帆角'); return; } dayBoard.killed(foe.kind); return progress.killed(foe); },duelled:result => { if (result === 'win' || result === 'lose') sfx.play('duel-'+result); vitals.restore(); status.clear(); quest.duelled(result); }});
  const foes = wilds ?? await arena.createArena({scene,names:params.get('foes'),yard,ground:{city,land}});
  fight = await createFight({quality:() => level,learn:{cast:info => skills.mastery?.cast(info),parried:who => skills.mastery?.parried(who)},player,hero,scene,pieces:town.pieces,field:yard,ground:{city,land},foes,vitals,status,struck:() => hero.face.hurt(),fallen:(...args) => { music.play('defeat'); return travel.recall(...args); },line:() => sound.line,rolled:(gain,pitch) => steps.touch(gain,pitch),underfoot:() => steps.material,kit:potions,edge:edgeOf(growth),wear:text => progress.say(text),skillsOf:skills.rules,debug:params.get('fight') === 'debug'});
  const inYard = () => Math.abs(player.position.x-yard.x) < yard.width/2+4 && Math.abs(-player.position.z-yard.y) < yard.depth/2+4;
  skills.mastery?.bind({flags:name => live.has(name),inYard,tell:text => progress.say(text),lend:(who,id) => skills.rules(who).lend(id ? fighters[who].skills.find(s => s.id === id) : null)});
  const burstOverlay = createBurstOverlay(document,on => fight.press(on));
  const book = skills.book(fight.since,() => reserveCount(growth.level));
  const active = () => hero.party().find(h => h.active).id;
  let shownSkill = '';
  // The hero beside the page always plays the skill that is chosen there.
  function rehearse() {
    const demo = book.demo(active()), key = demo ? active()+demo.skill.id+demo.turn : '';
    if (key === shownSkill) return;
    shownSkill = key;
    fight.rehearse(demo?.skill,demo?.asked);
  }
  let coldLevel = 0, mapOpen = false, mapNote = '', framed = '', mapDue = 0, placeLabel = '', crossing = '', ready = false, chosen = null;
  // The way back leads to the plaza; the town is always there.
  const mistDecks = [land.islands.find(i => i.id === 'mist-isles').outline,...land.decks.filter(d => d.surface === 'mist').map(d => d.polygon)];
  const guard = createPlaceGuard({panel:loadPanel,home:() => travel.home(),places:[[sunkenTown,sunken,() => sunken.loaded],[reedShore,reed,() => reed.loaded],[lockChamber,chamber,() => chamber.loaded],
    [{id:'mist-isles',on:(x,y) => mistDecks.some(ring => inside([x,y],ring))},updateMist,updateMist.loaded]]
    .map(([{id,on},owner,loaded]) => ({id,on,loaded,name:charted.places.find(p => p.id === id)?.name ?? travel.place(id)?.name ?? '',load:() => owner.prepare(id)}))});
  const menuReady = () => menu.opened || !(guard.open || quest.paused() || mapOpen || book.open || travel.moving || sail.active);
  const paused = () => guard.open || menu.opened || book.open || mapOpen || quest.paused() || travel.moving || sail.active || Boolean(groupPhoto?.busy);
  const onMap = () => [player.position.x,-player.position.z];
  // Where the player is sent now: the place chosen on the map, else the step of the quest. {at, name, place} or null.
  function goalNow() {
    const goal = quest.goal();
    const at = map.nav ? map.nav.arrive : goal?.far ? [goal.x,-goal.z] : zones.pointer(onMap(),goal && [goal.x,-goal.z],zone?.id);
    return at && {at,name:map.nav ? map.level(map.nav.id) === 'seen' ? '未知地點' : map.nav.name : goal.name ?? '目標',place:map.nav?.id ?? zones.at(at).id};
  }
  // The goal in the picture: a mark over it, or at the edge on the side to turn to. The goal is looked up four times a second.
  const goalAt = new T.Vector3(), heroAt = new T.Vector3();
  let sought = null, soughtAge = 1;
  function markGoal(dt) {
    soughtAge += dt;
    if (soughtAge > .25) {
      soughtAge = 0;
      sought = goalNow();
      if (sought) sought.y = (footing({city,land})(sought.at[0],-sought.at[1]) ?? .8)+2.3;
    }
    const p = player.position, half = innerHeight/2, quiet = !ready || paused() || Boolean(shoot || arena || fight.fold || fight.engaged || foes.engaged || fight.focus);
    if (!sought || quiet) { hud.mark?.(null,dt,{quiet:true}); return; }
    goalAt.set(sought.at[0],sought.y,-sought.at[1]).applyMatrix4(camera.matrixWorldInverse);
    const behind = goalAt.z > -camera.near;
    goalAt.applyMatrix4(camera.projectionMatrix);
    // The hero from the ground to the tips of his hair.
    const foot = heroAt.set(p.x,p.y,p.z).project(camera), low = (1-foot.y)*half, mid = (foot.x+1)/2*innerWidth, high = (1-heroAt.set(p.x,p.y+1.95,p.z).project(camera).y)*half, wide = (low-high)*.42;
    hud.mark?.({x:goalAt.x,y:goalAt.y,behind,distance:Math.hypot(sought.at[0]-p.x,sought.at[1]+p.z),name:sought.name},dt,{keep:[{x:mid-wide/2,y:high,w:wide,h:low-high}]});
  }
  function drawMap(full) {
    const heading = Math.atan2(-Math.cos(player.rotation.y),-Math.sin(player.rotation.y)), goal = goalNow();
    if (full) charts.full(onMap(),heading,goal,chosen);
    else charts.mini(onMap(),heading,goal?.at);
  }
  function showMap(to) { charts.show(to,onMap(),goalNow()?.at); drawMap(true); }
  // The small panel of a 320 px wide phone has no room for a tutorial line above the stick.
  const roomy = () => innerWidth >= 360;
  let talking = false;
  function present() {
    const view = quest.view(), {notice,points,blocked} = travel.view();
    if (Boolean(view.dialog) && !talking) sfx.play('dialogue-start');
    talking = Boolean(view.dialog);
    hud.render({...view,prompt:sail.phase === 'sailing' ? {target:'sail',label:'加快航行'} : view.prompt ?? (fight.fold ? null : progress.prompt(player.position) ?? travel.near()),fold:fight.fold,party:hero.party(),message:[hero.message,map.warning,quest.story.warning,herbs.message,herbs.warning,chests.warning,rulers.warning,rulers.message,pets.warning,pets.message,growth.warning,bag.warning,wallet.warning,shop.warning,stallDesk.warning,notice,wilds?.notice,fight.notice,roomy() && !fight.fold && quest.hint(),...progress.lines.filter(line => line !== guideHint || !fight.fold)].filter(Boolean).join('\n'),growth:progress.view(),effects:status.view(),wallet:wallet.col,quick:items.bar(),menu:menu.view(),
      place:placeLabel,crossing,cold:coldLevel,combat:book.open ? null : fight.view(camera),hp:arena || foes.engaged || vitals.now < vitals.max ? {now:vitals.now,max:vitals.max} : null,book:book.view(active()),sound:sound.on,mapOpen,mapNote,ready,status:'',
      mapGoal:mapOpen ? goalNow() : null,mapLegend:legend,travel:{points,chosen,blocked}});
  }
  function toggleMap() {
    if (guard.open || quest.paused() || travel.moving || sail.active || book.open || menu.opened) return false;
    mapOpen = !mapOpen;
    chosen = null;
    mapNote = review ? '審查模式：點地點可直接跳過去' : '點地點可設為導航目標　虛線為尚未開放';
    if (mapOpen) showMap(framed = 'open');
  }
  // The only place that moves the player without walking.
  function arrive({arrive:[x,y],level:ground = .8,yaw = actions.yaw}) {
    player.position.set(x,ground,-y);
    actions.face(yaw);
    player.rotation.y = yaw;
    carried = 0;
    fight.halt();
    follow(0);
  }
  if (shoot) { Object.assign(shoot.api,{stand:(x,y,yaw) => arrive({arrive:[x,y],level:footing({city,land})(x,-y) ?? .8,yaw}),select:slot => hero.select(slot),party:() => hero.party(),player}); Object.defineProperty(shoot.api,'ready',{get:() => ready}); }
  const actions = createActions({
    'world.interact':() => sail.active ? sail.hurry() : quest.target() ? quest.inspect() : fight.fold ? false : progress.prompt(player.position) ? progress.take(player.position) : travel.near() ? toggleMap() : false,
    ...fight.handlers,
    'party.select':e => hero.select(e.slot),
    'sound.toggle'() { sound.toggle(); music.mute(!sound.on); },
    'save.reset':quest.resetDamaged,
    'ui.map':toggleMap,
    'ui.inventory':() => menuReady() && menu.bag(),
    'ui.menu':e => groupPhoto?.busy ? groupPhoto.close() : e.close ? menu.close() : menuReady() && menu.toggle(),
    'photo.open':() => groupPhoto?.busy ? groupPhoto.phase === 'preview' && groupPhoto.close() : groupPhoto?.open(),
    'menu.page':e => menu.show(e.page),
    'menu.tab':e => menu.tab(e.tab),
    'menu.sort':e => menu.sort(e.sort),
    'menu.filter':e => menu.filter(e.text),
    'menu.select':e => menu.select(e.item),
    'menu.use':e => menu.use(e.item),
    'menu.drop':e => menu.drop(e.item,e.all),
    'menu.slot':e => menu.assign(e.slot,e.item),
    'menu.guide':e => menu.guide(e.step),
    'menu.gear':e => menu.equip(e),
    'menu.setting':e => menu.setting(e.key,e.dir),
    'menu.export':() => menu.export(),
    'menu.import':e => menu.import(e.text),
    'menu.reset':e => menu.reset(e.cancel),
    'item.use':e => items.use(e.slot ? items.slotItem(e.slot) : e.item).ok,
    'ui.character'() {
      if (guard.open || quest.paused() || travel.moving || sail.active || mapOpen || menu.opened) return false;
      book.toggle(active());
    },
    'book.hero':e => book.open && hero.select(e.slot),
    'book.slot':e => book.open && book.slot(active(),e.slot),
    'book.pick':e => book.open && book.pick(active(),e.skill),
    'book.equip':() => book.open && book.equip(active()),
    'book.keep':() => book.open && book.keep(active()),
    'book.study':() => book.open && book.study(active()),
    'book.play':() => book.open && book.again(),
    'story.next':() => quest.advance(),
    'story.skip'() { sfx.play('dialogue-skip'); return quest.skip(); },
    'story.choose':e => quest.choose(e.to),
    'story.dial':e => quest.dial(e.angle),
    'travel.to'(e) {
      if (quest.paused()) return false;
      const refusal = travel.request(e.place);
      if (refusal) { mapNote = refusal; return false; }
      mapOpen = false;
    },
    'ui.back'() {
      if (sail.active) return sail.hurry();
      if (menu.opened) return menu.toggle();
      if (book.close()) return;
      if (!mapOpen) return quest.close();
      mapOpen = false;
    },
    'map.pan'(e) { if (!mapOpen) return false; framed = ''; charts.pan(e.dx,e.dy); drawMap(true); },
    'map.zoom'(e) { if (!mapOpen) return false; framed = ''; charts.zoom(e.factor,e.x,e.y); drawMap(true); },
    'map.show'(e) { if (!mapOpen) return false; showMap(framed = e.to); },
    // The picture got its box, or the phone was turned: the same view again, for the new shape.
    'map.size'() { if (!mapOpen) return false; if (framed) showMap(framed); else drawMap(true); },
    'map.pick'(e) {
      const id = mapOpen && charts.pick(e.x,e.y);
      if (!id) return false;
      const place = map.places.find(p => p.id === id);
      if (review) {
        arrive(place);
        mapNote = '已移到'+place.name+(place.open ? '' : '，這裡尚未製作');
      } else {
        mapNote = map.navigate(id);
        chosen = travel.usable(id) ? id : null;
      }
      drawMap(true);
    }
  },paused,(event,result) => {
    if (result === 'unsupported' && event.id !== 'audio.unlock') return;
    if (event.id !== 'sound.toggle') sound.enable();
    music.start();
    if (result === 'accepted' && !event.id.startsWith('move.') && event.id !== 'camera.look') present();
  },1.31,() => settings.get('sensitivity')); // Arrivals face the canal and the fish market.
  player.rotation.y = actions.yaw;
  // The tutorial offers itself before the first input. Whoever walks or strikes instead plays on, and the page closes.
  let offered = false, played = false;
  hud.connect({reset:actions.reset,dispatch(event) {
    if (offered && event.id !== 'camera.look') {
      if (setsOff(event) && menu.opened) menu.close();
      offered = event.id === 'audio.unlock';
    }
    const result = actions.dispatch(event);
    played ||= setsOff(event) && result === 'accepted';
    return result;
  }});
  // The group photo (S37): P or the camera button, never in a fight. The fir is put behind the party when it stands.
  // A spot is free when it has ground at about the same height and nothing solid stands between it and the hero, at the knee or the chest.
  const sight = new T.Raycaster(), from = new T.Vector3(), way = new T.Vector3();
  groupPhoto = photo ? null : createFloorPhoto({renderer,scene,camera,render:() => pipeline.render(scene,camera),player,hero,fight,
    ground:(x,z) => footing({city,land})(x,z) ?? player.position.y,
    free(x,z) {
      const y = footing({city,land})(x,z), p = player.position;
      if (y == null || Math.abs(y-p.y) > .6) return false;
      return [.4,1.2].every(h => {
        from.set(p.x,p.y+h,p.z); way.set(x-p.x,y-p.y,z-p.z);
        const far = way.length()+.35;
        sight.set(from,way.normalize()); sight.far = far;
        return !sight.intersectObjects(solids,false).length;
      });
    },
    level:() => trimOf(trim).near ? 'phone' : level,
    notify:text => progress.say(text),
    landmarks:() => winter.open ? [{name:'聖誕樹',at:[xmasFir.center[0],-xmasFir.center[1]]}] : [],
    lights:() => [sun],
    // The still-picture look of ?photo=xmas while the party stands: its bloom and colour, and softer shadow edges.
    look(on) {
      pipeline?.setLook?.(on ? 'photo' : null);
      sun.shadow.radius = on ? 4 : 1;
    },
    canShoot() {
      if (paused() && !groupPhoto?.busy) return '請先關閉目前的視窗';
      if (fight.engaged || fight.trouble) return '戰鬥中無法合照';
      if (fight.since() < 300) return '剛交手過，請稍候再合照';
      const p = player.position, all = foes.foes?.all ?? [];
      if (all.some(f => f.phase !== undefined && f.alive && Math.hypot(f.x-p.x,f.z-p.z) < 60)) return '頭目區無法合照';
      let near = false;
      scene.traverse(o => { if (!near && o.name === 'Monster' && o.visible && Math.hypot(o.position.x-p.x,o.position.z-p.z) < 15) near = true; });
      return near ? '附近有敵人，無法合照' : true;
    },
    hideForShot() {
      const hidden = [];
      const hide = o => { if (o?.visible) { o.visible = false; hidden.push(o); } };
      scene.traverse(o => { if (o.name === 'Monster') hide(o); });
      townLife?.meshes?.forEach?.(hide);
      hide(sky.rain);
      // A phone keeps the frame within what it drew before: the shop keepers and the quest board step out of the picture.
      if (trimOf(trim).near || level !== 'laptop') {
        const ours = o => { for (let n = o; n; n = n.parent) if (n === player || n.name?.startsWith('GroupPhoto')) return true; return false; };
        scene.traverse(o => { if (o.name?.endsWith('_rig') && !ours(o)) hide(o); });
        hide(questBoard);
      }
      return () => hidden.forEach(o => { o.visible = true; });
    }});
  if (groupPhoto) hud.setPhoto?.(groupPhoto.button({className:'round gp-desk',title:'合照（P）'}),groupPhoto.button({className:'gp-phone',title:'合照'}));
  const flag = new T.Group();
  flag.position.set(-432,5.3,-2.6);
  flag.rotation.y = -Math.PI/4;
  // Gray box for the sluice control desk, where the main line opens the side canal.
  block(scene,[1.6,1.1,.9],[1.4,3.55,-2378.6],0x3b5a6b);
  block(scene,[.08,2,.08],[-432,4.6,-2.6],0x663f2d);
  block(flag,[1.25,.42,.04],[.625,0,0],0xf09836);
  scene.add(flag);
  const notice = block(scene,[1.88,.71,.03],[-429.12,2.45,-3.32],0x254133);
  const clerkPosition = new T.Vector3(-430,.8,-3);
  const turnBoard = await makeClerk(scene,notice,prop,level);
  farView.add(turnBoard.model,{size:1.8});
  farView.add(notice,{wall:behindHouses});
  for (const part of notice.children.filter(o => o.isMesh && (o.geometry.index?.count ?? 0) > 300)) coarseFrom(part,.2,130);
  farView.add(turnBoard.rope,{wall:behindHouses});
  const board = new T.Group();
  board.position.set(-10,3.75,-8);
  board.rotation.y = -.67;
  scene.add(board);
  const plaza = block(board,[.1,1.25,3.4],[0,0,0],0x254133);
  harbor.frame(board);
  solids.push(plaza);
  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 512;
  boardCanvas.height = 192;
  const ctx = boardCanvas.getContext('2d');
  const sign = new T.CanvasTexture(boardCanvas);
  sign.colorSpace = T.SRGBColorSpace;
  notice.material.map = sign;
  notice.material.color.set(0xffffff);
  notice.material.emissiveMap = sign;
  notice.material.emissive.setScalar(.65);
  const plazaCanvas = boardCanvas.cloneNode();
  const plazaSign = new T.CanvasTexture(plazaCanvas);
  plazaSign.colorSpace = T.SRGBColorSpace;
  plaza.material.map = plazaSign;
  plaza.material.color.set(0xffffff);
  plaza.material.emissiveMap = plazaSign;
  plaza.material.emissive.setScalar(.65);
  let lastSlot, completed, flip = 0;
  function updateHarbor(trip,dt,t) {
    if (lastSlot !== trip.slot || completed !== quest.done()) {
      if (lastSlot !== trip.slot) {
        const type = {light_rain:'rain',lake_fog:'fog',clear:'clear'}[trip.weather];
        sky.setPreset({floor:24,weather:{type,intensity:type==='rain' ? .38 : Number(type==='fog')}});
      }
      completed = quest.done();
      lastSlot = trip.slot;
      ctx.fillStyle = '#112f36';
      ctx.fillRect(0,0,512,192);
      ctx.fillStyle = '#f8dc91';
      ctx.font = 'bold 40px sans-serif';
      ctx.fillText('決鬥小島　' + trip.time,22,51);
      ctx.fillStyle = 'white';
      ctx.fillText(trip.reasons.length ? trip.reasons.join('、')+'停航' : '正常發船',22,111);
      ctx.font = '30px sans-serif';
      ctx.fillText('昨日第二班　未到港',22,164);
      sign.needsUpdate = true;
      const front = plazaCanvas.getContext('2d');
      front.drawImage(boardCanvas,0,0);
      front.fillStyle = '#112f36';
      front.fillRect(0,117,512,75);
      front.fillStyle = '#ffda92';
      front.font = '32px sans-serif';
      const boardText = !completed ? '請先至西岸漁港查詢'
        : quest.done2() ? '舊水閘 → 蘆葦淺灘方向' : '決鬥小島 · 出北橋門';
      front.fillText(boardText,22,165);
      plazaSign.needsUpdate = true;
    }
    if (player.position.x < -423) {
      if (flip === 0 && dt > 0) chime(false);
      flip = Math.min(1,flip+dt);
    }
    const near = player.position.x < -415;
    if (level === 'laptop' || player.position.distanceToSquared(clerkPosition)<900) turnBoard(flip,dt,near,quest.target() === 'logbook' && paused());
    const onIsle = Math.hypot(player.position.x-isle.center[0],player.position.z+isle.center[1]) < 60;
    if (onIsle) recorder.update(dt,paused());
    flag.rotation.z = -.4 + .035*trip.wind + .06*Math.sin(5*t);
    groundWetness += ((trip.weather === 'light_rain' ? 1 : 0)-groundWetness)*(1-Math.exp(-dt*.65));
    updateGround(groundWetness);
    if (trip.weather === 'lake_fog') scene.fog.density = .034;
    else if (trip.weather === 'light_rain') scene.fog.density = .014;
    else scene.fog.density = .00029;
    scene.fog.density += updateMist.fog({x:player.position.x,z:player.position.z});
  }
  const target = new T.Vector3();
  const offset = new T.Vector3();
  let zone, onRoad = false;
  const castSolids = rayHit;
  // With a wall close behind the camera the hero would drop out of the bottom of the picture, and a roll brings him lower still.
  // In a fight the camera therefore looks down as he nears the wall, so little is left to turn in the roll itself: to 50 degrees
  // at most, or the enemy would be lost, and at an even pace. The view gains in width what is then still missing.
  const deg = Math.PI/180, lowest = 50*deg, widest = 44*deg, pace = 110*deg;
  let look = null, wide = 0;
  const ahead = new T.Vector3();
  function watchHero(dt, up) {
    const p = player.position, {yaw} = actions, {rolling} = fight, half = baseFov*deg/2;
    const still = Math.min(-Math.asin(T.MathUtils.clamp(camera.getWorldDirection(ahead).y,-1,1)),Math.max(lowest,up));
    const back = (camera.position.x-p.x)*Math.cos(yaw)-(camera.position.z-p.z)*Math.sin(yaw), high = camera.position.y-p.y;
    // Head and upper body as they are in a roll, nearer to the wall than he stands. The feet too while there is room for them.
    const body = Math.atan2(high-.4,back-.45)+2*deg, feet = rolling && back > 1.5 ? Math.atan2(high,back-.8)+2*deg : 0;
    const edge = rolling || fight.engaged || sunken.around(p) ? Math.max(body,feet) : 0;
    // The upper edge stays within 12 degrees of level, where an enemy a sword's length away still shows.
    const span = T.MathUtils.clamp((edge-12*deg)/2,half,widest);
    const aim = Math.max(still,Math.min(edge-span,lowest)), more = T.MathUtils.clamp(edge-aim,span,widest)-half;
    if (look === null && aim === still && !wide && !more) return;
    look ??= still;
    look += T.MathUtils.clamp(aim-look,-pace*dt,pace*dt);
    wide += T.MathUtils.clamp(more-wide,-pace/2*dt,pace*dt);
    if (aim === still && Math.abs(look-still) < 1e-4 && !wide) { look = null; return; }
    // Close above him the way to the target says little about where the camera looks, so its own direction takes over there.
    ahead.set(target.x-camera.position.x,0,target.z-camera.position.z);
    const own = 2*Math.max(0,.8-ahead.length());
    ahead.x -= own*Math.cos(yaw);
    ahead.z += own*Math.sin(yaw);
    ahead.normalize().multiplyScalar(Math.cos(look)).setY(-Math.sin(look));
    camera.lookAt(ahead.add(camera.position));
  }
  const foeTurn = createFoeTurn();
  function follow(dt) {
    const p = player.position;
    if (dt) {
      fight.step(actions);
      const on = settings.get('foeTurn') && !fight.cinema && fight.fold !== null && !wilds?.duelling;
      actions.turn(foeTurn.step(dt,{yaw:actions.yaw,eye:camera.position,hero:p,foes:foes.foes?.all,half:halfWidth(camera.fov,camera.aspect),on,holding:actions.holding,walking:Boolean(actions.forward || actions.right)}));
    }
    const {yaw} = actions;
    // Just under three metres above the ground, looking down 6 degrees, so buildings fill the view.
    target.set(p.x,p.y+2.15,p.z);
    lookAtHero(p);
    const far = 5.8-1.3*fight.focus;
    // Dragging up and down swings the camera over or under the hero (actions.tilt); 0.105 rad is the old 6-degree view.
    const up = .105+actions.tilt;
    offset.set(far*Math.cos(up)*Math.cos(yaw),.61+far*Math.sin(up)-far*Math.sin(.105),-far*Math.cos(up)*Math.sin(yaw));
    fitCamera(target,offset,castSolids,foes.foes?.all,camera.position);
    camera.lookAt(target);
    // In a fight every hand's breadth counts, so with its back to a wall the camera stands closer to it.
    const near = Math.hypot(camera.position.x-p.x,camera.position.z-p.z);
    if (near < 1.2 && (fight.rolling || fight.engaged || sunken.around(p))) {
      ahead.set(Math.cos(yaw),0,-Math.sin(yaw));
      camera.position.addScaledVector(ahead,Math.max(0,Math.min(.2,rayHit(camera.position,ahead,.5)-.13))*Math.min(1,(1.2-near)*2));
    }
    watchHero(dt,up);
    camera.position.add(fight.kick);
    // The shake of a blow, still during the close-up of a burst and with the book open; the FOV punch of a strong blow.
    const held = fight.cinema?.phase === 'cut' || book.open, shook = feel.shake.step(dt,held), fov = baseFov+(held ? 0 : wide*2/deg-feel.punch.step(dt));
    if (!held && feel.shake.trauma > 0) { camera.position.x += shook.x; camera.position.y += shook.y; camera.position.z += shook.z; camera.rotateZ(shook.roll); }
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    const cut = fight.cinema?.phase === 'cut' ? fight.cinema : null;
    if (!cut) side = null;
    if (cut && !book.open) cut.foe ? showChief(cut) : closeUp(cut.share);
    if (book.open) besideBook();
    const point = [p.x,-p.z];
    zone = zones.at(point,zone?.id);
    const road = zone.id ? null : land.road(...point);
    onRoad = Boolean(road);
    placeLabel = (road ? [road.name,road.stop ?? (road.to && '距'+road.to+' '+Math.round(road.left)+' m')]
      : [zone.name || '帕納雷澤',city.islands.find(i => inside(point,i.polygon))?.name]).filter(Boolean).join(' · ');
  }
  // The cut-in of a burst: the camera stands before the hero, a little to one side where no wall and no foe hides the face, and creeps closer.
  let side = null;
  function closeUp(share) {
    const p = player.position, all = foes.foes?.all ?? [];
    target.set(p.x,p.y+1.5,p.z);
    side ??= pickTurn(turn => {
      const a = player.rotation.y+turn, x = -Math.cos(a), z = Math.sin(a);
      return rayHit(target,direction.set(x,0,z),2.05) >= 1.9 && !all.some(f => !f.gone && [.7,1.2,1.9].some(d => Math.hypot(f.x-p.x-x*d,f.z-p.z-z*d) < (f.radius ?? .5)+.5));
    });
    const a = player.rotation.y+side, far = 1.75-.35*Math.min(1,share);
    offset.set(-far*Math.cos(a),.05,far*Math.sin(a));
    camera.position.copy(target).add(offset.setLength(Math.max(.6,Math.min(far,rayHit(target,direction.copy(offset).normalize(),far+.3)-.15))));
    camera.lookAt(target);
  }
  // The close-up of a chief as he wakes. Behind it the hero already faces him, with the usual camera at his back.
  function showChief({foe,share,brief}) {
    const p = player.position, {eye,look} = viewOf(foe.kind,share,foe,{aspect:camera.aspect,brief});
    actions.face(player.rotation.y = Math.atan2(foe.z-p.z,p.x-foe.x));
    target.copy(look);
    offset.copy(eye).sub(target);
    const far = offset.length();
    camera.position.copy(target).add(offset.setLength(Math.max(1.2,Math.min(far,rayHit(target,direction.copy(offset).normalize(),far+.3)-.3))));
    camera.lookAt(target);
  }
  // In that close-up only the room (without what is `bare`) and the chief are drawn, with the shadows as they were a moment ago. Lights stay, or every
  // material would be made anew. Returns the way back.
  function closedSet({room,bare = []}) {
    const away = [], kept = renderer.shadowMap.autoUpdate, lit = o => o.isLight || o.children.some(lit), hide = o => { if (o.visible && !o.isLight) if (lit(o)) o.children.forEach(hide); else away.push(o); };
    for (const o of scene.children) if (!room.includes(o.name)) hide(o);
    for (const name of bare) { const o = scene.getObjectByName(name); if (o?.visible) away.push(o); }
    for (const o of away) o.visible = false;
    renderer.shadowMap.autoUpdate = false;
    return () => { for (const o of away) o.visible = true; renderer.shadowMap.autoUpdate = kept; };
  }
  // The hero stands in the part of the picture the page leaves free, seen from the side that has the most room.
  function besideBook() {
    const {x,y,share} = hud.stage(), p = player.position, far = 3/(share*Math.tan(camera.fov*Math.PI/360))/2;
    target.set(p.x,p.y+1.05,p.z);
    const room = [2.2,-2.2,1.5,-1.5,.9,-.9,.2].map(turn => {
      const a = player.rotation.y+turn;
      offset.set(far*Math.cos(a),.35,-far*Math.sin(a));
      return {at:offset.clone(),far:Math.min(far,rayHit(target,direction.copy(offset).normalize(),far+.3)-.3)};
    }).reduce((a,b) => b.far > a.far+.2 ? b : a);
    camera.position.copy(target).add(room.at.setLength(room.far));
    camera.lookAt(target);
    // Aims past the hero, which moves him to the free part.
    const high = far*Math.tan(camera.fov*Math.PI/360);
    camera.translateX(-x*high*camera.aspect);
    camera.translateY(-y*high);
  }
  scene.traverse(object => {
    if (!object.isMesh || object.material === water || object.material.isShaderMaterial) return;
    object.receiveShadow = true;
    // A road lies on the ground and casts nothing; its pass through the shared depth material would also draw a stale map from the island.
    object.castShadow = !object.material.userData?.ground && !object.userData.flat;
  });
  ['gate','guard'].forEach((name,i) => {
    const model = results[i].value;
    if (!model) return;
    model.traverse(o => { o.castShadow = false; });
    scene.add(shadowProxy(name));
    let stand = farShape(name), swap = 260;
    if (name === 'gate' && afar[0]) {
      const middle = new T.Group(), light = new T.Group(), plain = afar[0].clone(true);
      // From 75 m its carving is under two pixels.
      plain.updateMatrixWorld(true);
      plain.traverse(o => { if (o.isMesh) o.geometry = distant(T,o.geometry,(level === 'laptop' ? .2 : .35)/o.matrixWorld.getMaxScaleOnAxis()); });
      light.add(afar[0],plain);
      middle.add(light,stand);
      farView.add(afar[0],{stand:plain,swap:75});
      farView.add(light,{stand,swap});
      stand = middle;
      swap = level === 'laptop' ? 18.5 : 16; // as many points a metre on both screens
    }
    if (name === 'guard') {
      // Three bodies: the full one near, the one for afar beyond talking distance, and the plain shape across the plaza.
      const twin = results[3].value, afar = new T.Group();
      afar.add(stand);
      swap = 80;
      if (twin) {
        twin.traverse(o => { o.castShadow = false; });
        afar.add(twin);
        if (level !== 'laptop') {
          // On a phone from 18 m on, 40 lines high, by points 6 cm apart: from the mast he stands behind the crowd of the plaza.
          const plain = twin.clone(true), pair = new T.Group();
          plain.updateMatrixWorld(true);
          plain.traverse(o => { if (o.isMesh) o.geometry = distant(T,o.geometry,.06/o.matrixWorld.getMaxScaleOnAxis()); });
          pair.add(twin,plain);
          afar.add(pair);
          farView.add(twin,{stand:plain,swap:18});
          farView.add(pair,{stand,swap});
        } else farView.add(twin,{stand,swap});
        swap = level === 'laptop' ? apart : talkingPhone+7; // from the camera again
      }
      stand = afar;
      const between = results[4]?.value;
      if (between) {
        // Measured from the camera, which follows almost 6 m behind the player.
        between.traverse(o => { o.castShadow = false; });
        const middle = new T.Group();
        middle.add(afar,between);
        farView.add(between,{stand:afar,swap});
        stand = middle;
        swap = close+5;
      }
    }
    scene.add(stand);
    farView.add(model,{stand,swap,wall:behindHouses});
  });
  const quayLight = new T.PointLight(0xffc386,0,20,1.5);
  quayLight.position.set(-432,4.4,6);
  scene.add(quayLight);
  function applyQuality() {
    resize();
    const cut = trimOf(trim);
    sun.shadow.mapSize.setScalar((level === 'laptop' ? 2048 : level === 'phone' ? 1024 : 512)*cut.shadow);
    sun.castShadow = cut.cast;
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
    scene.traverse(o => {
      if (!o.isMesh) return;
      if (level !== 'laptop' && !o.isSkinnedMesh) o.castShadow = false;
      if (o.material === water || o.material.userData?.ground) {
        o.material.defines = {...o.material.defines,PHONE_DETAIL:Number(level !== 'laptop')};
        o.material.needsUpdate = true;
      }
    });
  }
  applyQuality();
  const mix = () => { sound.level('music',settings.get('music')); sound.level('sfx',settings.get('sfx')); };
  mix();
  // Lowering applies at once; shadows that were switched off stay off until the page loads again.
  // 畫面震動 and 手機震動; reduced motion keeps the picture still.
  const stillMotion = matchMedia('(prefers-reduced-motion:reduce)');
  const feelSet = () => { feel.shake.enabled = settings.get('shake') && !stillMotion.matches; feel.punch.enabled = feel.shake.enabled; feel.buzz.enabled = settings.get('buzz'); };
  feelSet();
  stillMotion.addEventListener?.('change',feelSet);
  settings.subscribe(key => {
    if (key === 'shake' || key === 'buzz') feelSet();
    if (key === 'music' || key === 'sfx') mix();
    if (key !== 'quality') return;
    override = chosenQuality();
    if (override && override !== level) { level = override; trim = 0; applyQuality(); }
  });
  const outline = createOutline({logbook:[ledger],buoy:[buoy],map:[table,chart,recorder.model]});
  const timer = new T.Timer();
  timer.connect(document);
  const step = 1/60;
  let carried = 0, toldGuide = false, shownBook = false;
  const boardFrom = new T.Vector3(), deckAt = new T.Vector3();
  let face = false;
  // The crossing: the player steps from the dock to the deck, stands on it while it sails, and is put ashore at the far dock.
  function ride() {
    if (!sail.active) return;
    const own = sailPose(sail.u,sail.back,world), lean = pose(own.x,own.z,elapsed,wind,own.yaw);
    deckAt.set(own.x,lean.y+.4,own.z);
    if (sail.phase === 'boarding') player.position.lerpVectors(boardFrom,deckAt,sail.boarding);
    else player.position.copy(deckAt);
    player.rotation.y = own.yaw+Math.PI;
    if (face) { face = false; actions.face(player.rotation.y); }
    const id = sail.arrived();
    if (!id) return;
    sail.end();
    sfx.play('ferry-whistle');
    if (travel.board(id)) arrive(travel.place(id));
  }
  let animation;
  // Rays meet the gate and the walls only where their matrices put them, and nothing has been drawn yet: without this the camera
  // starts inside a pillar of the gate, and a panel opened at once keeps it there.
  scene.updateMatrixWorld(true);
  follow(0);
  let elapsed = 0;
  let wind;
  function frame(now) {
    animation = requestAnimationFrame(frame);
    timer.update(now);
    fpsMeter?.tick(now);
    if (document.hidden) return;
    if (window.__f024slow) { const until = performance.now()+window.__f024slow; while (performance.now() < until); }
    const dt = Math.min(.05,Math.max(0,timer.getDelta()));
    const sample = sampleQuality(level,slow,timer.getDelta()*1000,now-resumed>3000 && !override,trim);
    slow = sample.slow;
    dynres.sample(now,timer.getDelta()*1000);
    if (level !== sample.level || trim !== sample.trim) { level = sample.level; trim = sample.trim; applyQuality(); }
    elapsed += dt;
    sky.update(clock.tick(dt), dt);
    sun.target.position.copy(player.position);
    sky.applyLighting({ sun, hemi, fog: scene.fog });
    // Pale paving and plaster throw daylight back into the shaded side of the streets.
    hemi.intensity *= 1.7;
    hemi.intensity *= skyLift(clock.time.hours,sky.lighting.sunDir.y);
    if (status.held('night')) hemi.intensity *= 1+.6*sky.lighting.night;
    const grey = hemi.color.r*.3+hemi.color.g*.5+hemi.color.b*.2;
    hemi.color.lerp(shade.setRGB(grey*1.05,grey,grey*.93),.4);
    hemi.groundColor.multiplyScalar(2.4);
    // A low sun turns golden and lights the trunk and the meadow from the side.
    const low = aim.subVectors(sun.position,sun.target.position).normalize().y;
    const gold = sun.color.r > sun.color.b ? 1-T.MathUtils.smoothstep(low,.10,.42) : 0;
    sun.color.lerp(shade.setRGB(1,.63,.25),.55*gold);
    sun.intensity *= 1+1.1*gold;
    hemi.groundColor.lerp(shade.setRGB(.42,.27,.12),.45*gold);
    // The scene steps back behind the strongest skill.
    sun.intensity *= 1-.45*fight.focus;
    hemi.intensity *= 1-.45*fight.focus;
    const x = -430 + .65 * Math.sin(elapsed * .23);
    hud.tick(dt);
    // Shown with the first picture, never on top of a player who has already set off: he gets the line instead.
    if (!toldGuide && !paused() && !fight.chief) {
      const open = !played && menuReady() && autoOpen({guided:settings.get('guided'),review,automated:navigator.webdriver === true,forced:params.has('tutorial')});
      if (open) offered = menu.open('guide') !== false;
      else if (elapsed > 5 && !settings.get('guided') && !review) progress.say(guideHint);
      toldGuide = open || elapsed > 5;
    }
    travel.step(dt);
    sail.step(dt);
    ride(dt);
    guard.update(dt,player.position.x,-player.position.z,!travel.moving && !sail.active);
    if (!paused() && !fight.entering) status.step(dt);
    carried = paused() ? 0 : carried+dt;
    while (carried >= step) {
      follow(step);
      carried -= step;
    }
    // The sword is drawn where the last rules step left it, so the pose comes after the steps.
    rehearse();
    if (paused()) fight.settle(dt);
    // Once more as the book closes: with another page open the camera would stay where it showed the skill, at the height of the passers-by.
    if (book.open || shownBook || sail.active) follow(0);
    shownBook = book.open;
    hero.updatePose({speed:0,time:elapsed,walkPhase:0,turnBank:0});
    skills.mastery?.check();
    if (!groupPhoto?.busy) fight.update(paused() && !book.open ? 0 : dt,carried/step,camera);
    const trip = quest.update(dt);
    lastTrip = trip;
    outline.update(quest.target(),dt,paused());
    wind = T.MathUtils.damp(wind ?? trip.wind,trip.wind,1.2,dt);
    updateLeaves(elapsed,wind);
    ambience(wind);
    const here = {zone:zone?.id ?? null,hours:clock.time.hours,weather:trip.weather}, group = foes.foes?.all ?? [], guardian = group.find(foe => foe.phase !== undefined);
    winter.update();
    const cold = winter.open && coldZones.includes(here.zone);
    warmLeft = Math.max(0,warmLeft-dt);
    coldLevel = cold ? (warmLeft > 0 || status.held('warm') ? .22 : here.hours >= 18 || here.hours < 5 ? 1 : .55) : 0;
    const frost = group.find(foe => foe.kind === 'frostcrab');
    if (frost && !paused()) lead(crabLead,frost,[player.position.x,-player.position.z],dt);
    // On the cold night the light rain of the harbour falls as fine snow, and the upward surfaces take a thin cover.
    const {freezing, fine:fineSnow} = photo ? {freezing:true,fine:true} : snowfall(cold,here.hours,trip.weather);
    if (fineSnow) sky.rain.visible = false;
    snowCover.update(freezing ? 1 : 0,dt);
    winterScene.update({fine:fineSnow,keep:winter.keeping,player:player.position,camera,hours:here.hours,zone:here.zone,level:trimOf(trim).near ? 'phone' : level,scale:trimOf(trim).snow,quality:settings.get('quality') === 'low' ? 'low' : level,dt,time:elapsed});
    const snowing = winterScene.snow > 0, raining = trip.weather === 'light_rain' && !snowing;
    nearLayer.update({type:snowing ? 'snow' : raining ? 'rain' : 'clear',intensity:snowing ? winterScene.snow : raining ? .5 : 0,hours:here.hours,level:settings.get('quality') === 'low' ? 'low' : trimOf(trim).near ? 'phone' : level,dt});
    xmas.update({player:player.position,camera,hours:here.hours,level:trimOf(trim).near ? 'phone' : level,dt,time:elapsed});
    xmas.chime(player.position,elapsed,(gain,pitch) => sfx.play('winter-chime',{pitch,gain:.5*gain}));
    if ((winter.open && !winterScene.missing) !== maststand) {
      maststand = !maststand;
      const at = solids.indexOf(mastBlock);
      if (maststand && at < 0) solids.push(mastBlock,firBlock);
      if (!maststand && at >= 0) solids.splice(at,1);
      const fat = solids.indexOf(firBlock);
      if (!maststand && fat >= 0) solids.splice(fat,1);
    }
    music.update({...here,fighting:fight.engaged,inTown:city.surface(player.position.x,-player.position.z) !== null,boss:guardian && fight.engaged && guardian.state !== 'dead' ? guardian.state === 'shift' ? 2 : guardian.phase : 0,guardian:Math.hypot(player.position.x-lockChamber.center[0],player.position.z+lockChamber.center[1]),duel:Boolean(wilds?.duelling),winter:cold,photo:Boolean(groupPhoto?.busy)},dt);
    ambient.update(here);
    foeSound.update(group);
    steps.update({x:player.position.x,z:player.position.z,height:player.position.y,zone:here.zone,road:onRoad,walking:!paused() && !travel.moving && !fight.trouble && !fight.rolling,snow:cold},dt);
    // The shared board has 95,000 triangles, so it only shows where it can be read.
    if (questBoard && !groupPhoto?.busy) questBoard.visible = Math.hypot(player.position.x+16.5,player.position.z-18.5) < 45;
    const motion = pose(x,8.6,elapsed,wind);
    boat.position.set(x,motion.y,8.6);
    boat.rotation.set(motion.roll,0,motion.pitch);
    buoy.position.set(-434,height(-434,7.5,elapsed,wind),7.5);
    const route = ferryAt(clock.ms,trip,world);
    const tilt = pose(route.x,route.z,elapsed,wind,route.yaw);
    ferry.position.set(route.x,tilt.y,route.z);
    ferry.rotation.set(tilt.roll,route.yaw,tilt.pitch,'YXZ');
    if (sail.active) {
      const own = sailPose(sail.u,sail.back,world), lean = pose(own.x,own.z,elapsed,wind,own.yaw);
      ferry.position.set(own.x,lean.y,own.z);
      ferry.rotation.set(lean.roll,own.yaw,lean.pitch,'YXZ');
    }
    // The boats are six or seven pieces each; past this far they are fog and are not drawn.
    boat.visible = Math.hypot(boat.position.x-player.position.x,boat.position.z-player.position.z) < 280;
    ferry.visible = Math.hypot(ferry.position.x-player.position.x,ferry.position.z-player.position.z) < 280;
    crossing = sail.active ? (sail.phase === 'sailing' ? '渡船航行中・約 '+sail.left+' 秒　'+byDevice('按 Esc 加快','輕點加快') : sail.phase === 'boarding' ? '登船中' : '靠岸') : player.position.x < -423 ? '渡船 · '+route.status+' ｜ 船班牌可登船' : '';
    updateWater(elapsed,wind,sun,clock.time.hours);
    updateHarbor(trip,dt,elapsed);
    updateCeiling(sky.lighting,scene.fog.density);
    updateShore(sky.lighting,scene.fog.density);
    causeway.userData.refresh();
    harbor.place(player.position.x,player.position.z,level);
    if (ready && shaderTick++ % 20 === 0) watchPrograms();
    loot.update(dt);
    progress.update(dt);
    items.update(dt);
    herbs.update(dt,player.position,paused());
    life.update();
    herbalist.update(player.position,clock.time.hours,dt,camera.position);
    herbView.update(player.position);
    chestView.update(player.position);
    rulerView.update(player.position,dt);
    pets.update(dt,player.position,paused());
    petView.update(player.position,dt);
    shop.update();
    stallDesk.update(dt);
  gearTick(dt);
    updateIsle(player.position,level);
    updateMist(player.position,level);
    updateMist.bell(player.position,elapsed,gain => sfx.play('amb-distant-bell',{pitch:1.6,gain:.6*gain}));
    wilds?.update(player.position,level !== 'laptop');
    sunken.update(player.position,level,{time:elapsed,wind,wet:groundWetness,day:1-sky.lighting.night});
    chamber.update(player.position,level,{time:elapsed,camera,night:sky.lighting.night});
    glow.intensity = Math.max(clock.time.hours >= 18 ? 7 : 7*lampLight(clock.time.hours,sky.lighting.sunDir.y),9*fight.focus);
    lightPath(clock.time.hours, trip.weather === 'lake_fog');
    const {hours} = clock.time;
    updateFolk(player.position,hours,dt);
    townLife?.update(player.position,hours,dt);
    const evening = lampLight(hours,sky.lighting.sunDir.y);
    setPeopleLight(evening);
    stallDress.userData.light(evening);
    updateTravel(elapsed,evening,travel.view().dark);
    const lampNear = town.update(player.position,level,evening,groundWetness,quayLight);
    shopHouses.update(player.position,level);
  gearHouses.update(player.position,level,dt,id => smithy.at === id,camera.position);
    if (!lampNear) quayLight.position.set(-432,4.4,6);
    quayLight.intensity = evening*(lampNear ? 26 : 12);
    reed.update(player.position,camera.position,{level,time:elapsed,hours,evening,wind,wet:groundWetness,fog:scene.fog.color,sun,lamp:quayLight});
    map.update([player.position.x,-player.position.z],dt);
    dayBoard.visit(player.position.x,-player.position.z);
    dayBoard.update(dt);
    if (elapsed >= mapDue) { mapDue = elapsed+1/15; drawMap(false); }
    fight.light(paused() && !book.open ? 0 : dt,camera);
    burstOverlay.render(paused() ? null : fight.cinema);
    present();
    shoot?.aim();
    groupPhoto?.update(dt);
    lightBodies.update(player.position,{phone:level !== 'laptop',hold:talking,most:townLife?.guarded ? 0 : fullest});
    farView.update(camera,renderer.domElement.height);
    harbor.cull(camera,behindHouses);
    causeway.userData.update(player.position,level,photo || groupPhoto?.busy ? null : camera);
    town.hide(camera);
    markGoal(dt);
    const back = fight.entering && foes.entrance ? closedSet(foes.entrance) : null;
    pipeline.render(scene, camera);
    back?.();
  }
  function resetTime() {
    carried = 0;
    slow = 0;
    resumed = performance.now();
    dynres.reset(resumed);
    timer.reset();
  }
  document.addEventListener('visibilitychange',resetTime);
  document.addEventListener('resume',resetTime);
  addEventListener('pagehide', event => {
    gear.flush();
    if (event.persisted) return;
    cancelAnimationFrame(animation);
    removeEventListener('resize',resize);
    unwatchOrientation();
    outline.dispose();
    scene.remove(quayLight);
    sun.shadow.dispose();
    hero.dispose();
    foes.dispose();
    music.dispose();
    timer.dispose();
    pipeline.dispose();
    sky.dispose();
    const resources = new Set();
    scene.traverse(object => {
      if (object.isInstancedMesh) resources.add(object);
      if (object.geometry) resources.add(object.geometry);
      if (!object.material) return;
      for (const material of [object.material].flat()) {
        resources.add(material);
        for (const value of Object.values(material)) if (value?.isTexture) resources.add(value);
      }
    });
    resources.forEach(resource => resource.dispose());
    renderer.dispose();
  });
  snowCover.prepare();
  await warmPrograms();
  ready = true;
  started();
  // Something added straight to the scene later (a shop keeper streamed in as the quay comes near) starts its build at once,
  // not up to twenty pictures later, so the picture that first shows it does not build it.
  scene.addEventListener('childadded',({child}) => { watchPrograms(child); });
  if (failures.length || winterScene.missing) progress.say('有些佈置沒有下載完，重新整理頁面可以再試一次');
  fight.warm(camera);
  frame(performance.now());
  fight.clear();
  // After the first picture, which measures the models where they were loaded.
  if (arena) arrive(yard);
  // For tests: start above the south stairs of the guardian's chamber.
  else if (params.has('boss')) arrive({arrive:[0,2963],level:6.8,yaw:-Math.PI/2});
  else {
    const back = quest.story.takeResume();
    if (back) arrive({arrive:back.arrive,level:back.level,yaw:back.yaw});
  }
}
