// The lock chamber of the floor guardian in the scene: loads chamber.glb within 300 m and lets it go beyond 350 m, sets the
// pieces after chamber-plan.js, draws the water at a height the fight can change, and lights the room by the hour.
// The bells hang in groups whose origin is the pivot of the yoke, the drift logs are meshes of their own, so that the fight
// can swing and push them. The sleeping guardian only shows how big he is.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';
import { basinBed, depth, field, floor, waters, walls, sides, bells, logs, heap, torches, barriers } from './chamber-plan.js';
import { markThin, seeThrough } from './see-through.js';
import { arch, door, inSight, placeOf, through } from './chamber-view.js';
import { later } from './files.js';

const [cx,cy] = field.center, whole = [walls.chamber[0],basinBed,-walls.chamber[3],walls.chamber[2],walls.high+2,-walls.chamber[1]], loadAt = 300, dropAt = 350, bellFar = 14;
const lake = ['Far shore','Ceiling','Pillars'], arched = [arch.x0,arch.y0,arch.z-.1,arch.x1,arch.y1,arch.z];
const warm = new T.Color(1,.6,.28), cool = new T.Color(.55,.66,.8), moon = new T.Color(.26,.36,.60);
// The shafts of light by day and by moonlight: colour and strength.
const beam = {day:new T.Color(0x9db3cc),night:new T.Color(0x6484c4),strong:.55,weak:.24};
// Shafts of light from four high windows: where they leave the wall (u, v) and where they land on the floor.
const shafts = [[[31.4,-16],[9,-19]],[[31.4,8],[8,5]],[[-31.4,0],[-9,-3]],[[-31.4,16],[-10,13]]];

// One light for the whole room: a dim cool fill, four shafts of window light that land on
// the floor, warm pools round the torches, darker corners and roof, and a wet floor that mirrors torches and windows.
// Fill, shafts and windows follow the sky from daylight to dim blue moonlight; the torches burn the same at any hour.
// The bells take the same light on golden bronze with dark patina in the hollows.
const noise = `
  float hash2(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float noise2(vec2 p) {
    vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+1.),f.x),f.y);
  }`;
// A piece of the batch has a matrix of its own.
const placed = `
  #ifdef USE_BATCHING
    vRoom=(modelMatrix*batchingMatrix*vec4(transformed,1.)).xyz;
    mat3 turned=mat3(batchingMatrix);
    vUp=normalize(mat3(modelMatrix)*(turned*(objectNormal/vec3(dot(turned[0],turned[0]),dot(turned[1],turned[1]),dot(turned[2],turned[2])))));
  #else
    vRoom=(modelMatrix*vec4(transformed,1.)).xyz;
    vUp=normalize(mat3(modelMatrix)*objectNormal);
  #endif`;
function roomMaterial(source, uniforms, bell = false) {
  const material = source.clone();
  Object.assign(material,{vertexColors:true});
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vRoom; varying vec3 vUp;')
      .replace('#include <begin_vertex>','#include <begin_vertex>'+placed);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vRoom; varying vec3 vUp;
      uniform vec3 uTorch[${torches.length}];
      uniform vec2 uSpots[${shafts.length}], uMiddle;
      uniform float uWater, uTime, uFlicker, uFloor, uNight;
      uniform vec3 uCool, uWarm;
      ${noise}`)
      .replace('#include <color_fragment>',`
        // Red is baked shade, green a number for each stone, blue moss, as in the sunken town.
        diffuseColor.rgb*=(.84+.32*vColor.g)*mix(1.,vColor.r,.8);
        // Grey stone with a cool cast; oak (gallows, gate, yokes) dark and oiled.
        float oak=step(.5,vMapUv.x)*step(.5,vMapUv.y)*step(vMapUv.y,.625);
        diffuseColor.rgb=mix(mix(vec3(dot(diffuseColor.rgb,vec3(.3,.5,.2))),diffuseColor.rgb,.3)*vec3(.92,.98,1.06),diffuseColor.rgb*.5,oak);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.62,.7,.45),vColor.b*.45);
        vec2 q=vRoom.xz-uMiddle;
        float upright=1.-abs(normalize(vUp).y);
        // Dirt and wet streaks running down the foot of every wall.
        float streak=noise2(vec2((vRoom.x+vRoom.z)*2.2,vRoom.y*.25));
        diffuseColor.rgb*=1.-.5*upright*smoothstep(uFloor+3.5,uFloor,vRoom.y)*(.45+.55*streak);
        float wetLine=smoothstep(uWater+.5,uWater,vRoom.y);
        diffuseColor.rgb*=1.-.35*wetLine;
        ${bell ? `
        // Golden bronze, dark where the casting is hollow or the texture is dark; the oak yoke dark and oiled.
        float bronze=step(.86,vMapUv.x)*step(.36,vMapUv.y)*step(vMapUv.y,.51);
        float hollow=clamp((1.-vColor.r)*1.6+(.5-dot(diffuseColor.rgb,vec3(.33)))*1.2+smoothstep(.55,.85,noise2(vec2(atan(vRoom.x-uMiddle.x,vRoom.z-uMiddle.y)*9.,vRoom.y*5.))),0.,1.);
        vec3 metal=mix(vec3(.62,.43,.19),vec3(.10,.12,.08),hollow*.85);
        diffuseColor.rgb=mix(diffuseColor.rgb*.45,metal,bronze);` : ''}`)
      .replace('#include <opaque_fragment>',`
        vec3 up=normalize(vUp), eye=normalize(cameraPosition-vRoom);
        float pool=0.;
        for (int i=0;i<${shafts.length};i++) { vec2 d=q-uSpots[i]; pool+=exp(-dot(d,d)/5.); }
        // The shafts land on the floor inside: nothing above the windows, so the outside of the roof stays unlit.
        pool*=(1.-smoothstep(uFloor+12.,uFloor+16.,vRoom.y))*mix(1.,.55,uNight);
        vec3 lit=diffuseColor.rgb*uCool*(.17+.12*(.5+.5*up.y)+1.3*pool*max(up.y,0.)+.3*upright*smoothstep(9.,17.,vRoom.y));
        vec3 shine=vec3(0.);
        // Wet floor: puddles in the low spots that mirror the torches and the high windows.
        float floorish=step(.9,up.y)*step(vRoom.y,uFloor+.25);
        float puddle=smoothstep(.5,.68,noise2(q*.33)*.65+noise2(q*1.4)*.35);
        float wet=floorish*(.35+.65*puddle) ${bell ? '+.8' : ''};
        vec3 mirror=reflect(-eye,up);
        for (int i=0;i<${torches.length};i++) {
          vec3 to=uTorch[i]-vRoom; float d=length(to);
          lit+=diffuseColor.rgb*uWarm*uFlicker*max(0.,dot(up,to/d)*.7+.3)*3.4/(1.+d*d*.55);
          shine+=uWarm*uFlicker*pow(max(dot(mirror,to/d),0.),${bell ? '24.' : '90.'})*wet*3./(1.+d*d*.02);
        }
        float glance=pow(1.-max(dot(eye,up),0.),3.);
        // Puddles mirror the shafts' pools and the row of high windows round the walls.
        float panes=smoothstep(.3,.5,mirror.y)*smoothstep(.75,.55,mirror.y)*smoothstep(.2,.9,sin(atan(mirror.x,mirror.z)*22.));
        shine+=mix(vec3(.75,.85,1.),vec3(.16,.24,.42),uNight)*wet*puddle*(1.6*pool+.9*panes*glance);
        shine+=uCool*wet*(.06+.5*glance)*smoothstep(.15,.6,mirror.y)*(.5+pool);
        lit=lit*(1.-.35*floorish*puddle)+shine;
        lit*=1.-.5*smoothstep(16.,38.,length(q));
        lit*=1.-.75*smoothstep(14.,21.,vRoom.y)*step(up.y,-.3);
        float under=smoothstep(uWater,uWater-1.2,vRoom.y);
        lit=mix(lit,lit*vec3(.3,.38,.28),under);
        outgoingLight=lit+totalEmissiveRadiance;
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `chamber-room ${bell}`;
  return seeThrough(material,true);
}

function waterMaterial(uniforms) {
  const material = new T.MeshStandardMaterial({color:0x1b2214,roughness:.12,metalness:.1,transparent:true,opacity:.86,depthWrite:false});
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vRoom;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvRoom=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vRoom; uniform float uTime, uFlicker; uniform vec3 uTorch[${torches.length}], uCool, uWarm;`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec2 p=vRoom.xz;
        vec3 ripple=vec3(sin(p.x*1.7+uTime*1.1)+sin(p.y*2.3-uTime*.9),0.,cos(p.y*1.9+uTime*.8)+cos(p.x*2.9+uTime*1.3))*.05;
        normal=normalize(mat3(viewMatrix)*normalize(vec3(0.,1.,0.)+ripple));`)
      .replace('#include <opaque_fragment>',`
        vec3 eye=normalize(cameraPosition-vRoom);
        float edge=pow(1.-max(dot(eye,vec3(0.,1.,0.)),0.),4.);
        vec3 lit=diffuseColor.rgb*uCool*.4+vec3(.16,.2,.17)*.5*edge*smoothstep(-.1,.5,reflect(-eye,vec3(0.,1.,0.)+ripple*2.).y);
        for (int i=0;i<${torches.length};i++) {
          vec3 to=normalize(uTorch[i]-vRoom), mirror=reflect(-eye,vec3(0.,1.,0.)+ripple*2.);
          lit+=uWarm*uFlicker*pow(max(dot(mirror,to),0.),60.)*1.2/(1.+.02*dot(uTorch[i]-vRoom,uTorch[i]-vRoom));
        }
        outgoingLight=lit;
        diffuseColor.a=mix(.8,.97,edge);
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'chamber-water';
  return material;
}

// The file keeps positions and normals as small integers. Placed copies need room for real numbers.
function plain(source) {
  const g = new T.BufferGeometry();
  for (const name of ['position','normal']) {
    const a = source.attributes[name], values = new Float32Array(a.count*3);
    for (let i=0;i<a.count;i++) for (let k=0;k<3;k++) values[i*3+k] = a.getComponent(i,k);
    g.setAttribute(name,new T.BufferAttribute(values,3));
  }
  for (const name of ['uv','color']) g.setAttribute(name,source.attributes[name]);
  g.setIndex(source.index);
  return g;
}

// A round soft spot for the torch flames.
function flameSprite() {
  const canvas = Object.assign(document.createElement('canvas'),{width:64,height:64}), g = canvas.getContext('2d');
  const fade = g.createRadialGradient(32,36,2,32,36,30);
  fade.addColorStop(0,'rgba(255,240,200,1)');
  fade.addColorStop(.35,'rgba(255,160,60,.8)');
  fade.addColorStop(1,'rgba(255,90,20,0)');
  g.fillStyle = fade;
  g.fillRect(0,0,64,64);
  return new T.CanvasTexture(canvas);
}

// Window panes: lead and mullions in a dark frame, a pale blue-grey sky that is brightest at the top.
function paneMaterial(uniforms) {
  const material = new T.MeshBasicMaterial({color:0xffffff});
  material.onBeforeCompile = shader => {
    shader.uniforms.uNight = uniforms.uNight;
    shader.vertexShader = shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vPane;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvPane=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vPane; uniform float uNight;')
      .replace('#include <color_fragment>',`#include <color_fragment>
        float across=fract((vPane.x+vPane.z)/.55), up=fract(vPane.y/.9);
        float lead=step(.07,across)*step(across,.93)*step(.06,up)*step(up,.94);
        vec3 sky=mix(vec3(.42,.5,.58),vec3(.92,.96,1.),smoothstep(9.5,19.,vPane.y));
        sky=mix(sky,mix(vec3(.030,.050,.105),vec3(.105,.165,.31),smoothstep(9.5,19.,vPane.y)),uNight);
        diffuseColor.rgb=mix(vec3(.04,.05,.06),sky*1.15,lead);`);
  };
  material.customProgramCacheKey = () => 'chamber-panes';
  return material;
}

// Dust in a shaft of light: bright in the middle, fading to both ends and both sides, with motes.
function dustSprite() {
  const canvas = Object.assign(document.createElement('canvas'),{width:64,height:256}), g = canvas.getContext('2d');
  for (let y=0;y<256;y++) for (let x=0;x<64;x++) {
    const across = Math.sin(Math.PI*x/63), along = Math.sin(Math.PI*y/255)**.7, mote = Math.random() < .01 ? .9 : 0;
    g.fillStyle = `rgba(255,255,255,${Math.min(1,.16*across*along+mote*across)})`;
    g.fillRect(x,y,1,1);
  }
  return new T.CanvasTexture(canvas);
}

// Points along the edges of the floor and the platforms, out over the water: (u, v, turn), one every `every` metres.
function edges(every, out) {
  const list = [];
  for (const {a,ux,uy,length} of sides) for (let s=every/2;s<length;s+=every) {
    const k = Math.sin(a[0]*12.9898+a[1]*78.233+s)*43758.5453 % 1, far = out*(1+.4*k);
    const u = a[0]+ux*s+uy*far, v = a[1]+uy*s-ux*far;
    if (field.height(cx+u,cy+v) === null) list.push([u,v,6.28*k]);
  }
  return list;
}

// Map metres and a turn about the vertical (counter-clockwise on the map) to a matrix in the chamber's own frame.
const spot = new T.Object3D();
function at(u, v, h = 0, turn = 0) {
  spot.position.set(u,h,-v);
  spot.rotation.set(0,turn,0);
  spot.updateMatrix();
  return spot.matrix.clone();
}

// The phone's walls show their windows without stones, grates or the low openings; its bells are coarser.
const low = {Bay:'WallLow',PlainBay:'WallLow',Bell:'BellLow',Rail:'RailLow'};

// Where each copy of a piece stands. Bays follow the walls; the low gates are left out behind the platforms.
export function layout(simple) {
  const [u0,v0,u1,v1] = walls.chamber, list = [];
  const put = (piece, ...where) => list.push({piece:simple ? low[piece] ?? piece : piece,matrix:at(...where)});
  for (const u of [-28.8,-20.8,-12.8,12.8,20.8,28.8]) put('Bay',u,v1,0,0);
  for (const u of [-28.6,-20.6,-12.6,12.6,20.6,28.6]) put(Math.abs(u) < 13 ? 'PlainBay' : 'Bay',u,v0,0,Math.PI);
  for (let v = -32; v <= 32; v += 8) {
    put(Math.abs(v) <= 8 ? 'PlainBay' : 'Bay',u1,v,0,-Math.PI/2);
    put(Math.abs(v) <= 8 ? 'PlainBay' : 'Bay',u0,v,0,Math.PI/2);
  }
  put('Gate',0,v1);
  put('DoorBay',0,v0,0,Math.PI);
  put('Ring',0,0);
  put('PlatformEW',24,0);
  put('PlatformEW',-24,0);
  put('PlatformNS',0,30);
  put('PlatformNS',0,-30);
  put('Stairs12',0,20.8);
  put('Stairs12',0,-20.8,0,Math.PI);
  put('Stairs8',14.8,0,0,-Math.PI/2);
  put('Stairs8',-14.8,0,0,Math.PI/2);
  for (const name of ['Hall','Ceiling','Bed','Span','Heap']) put(name,...(name === 'Heap' ? [...heap.at,0,heap.turn] : [0,0]));
  for (const b of bells) if (b.frame === 'arm') put(b.yoke > 13 ? 'Gallows' : 'GallowsLow',...b.at.map((p,k) => p-2.2*[Math.cos(b.turn),Math.sin(b.turn)][k]),0,b.turn);
  // The rim of the floor where it drops into a basin, and a railing along every edge of the floor and the platforms.
  for (const {a,ux,uy,length,level} of sides) {
    const count = Math.max(1,Math.round(length/(simple ? 4 : 3))), step = length/count, turn = Math.atan2(uy,ux);
    for (let k=0;k<count;k++) {
      const u = a[0]+ux*step*k, v = a[1]+uy*step*k;
      if (Math.abs(level-floor) < .01 && !simple) list.push({piece:'Edge',matrix:at(u+ux*step/2,v+uy*step/2,level,turn)});
      list.push({piece:simple ? 'RailLow' : 'Rail',matrix:at(u,v,level,turn).multiply(new T.Matrix4().makeScale(step/2,1,1))});
    }
  }
  for (const [u,v] of [[-13,14],[13,14],[-13,-14],[13,-14],[-20,25],[20,25],[-26,-14],[26,14],[-21,-31],[21,31]]) put('Pile',u,v);
  for (const {at:[u,v],height,face} of torches) put('Torch',u,v,height,face+Math.PI/2);
  if (!simple) for (const [u,v,turn] of edges(5,.7)) put('Tuft',u,v,waters[0],turn);
  return list;
}

// The triangles `faces` of a piece, as a geometry of their own with only the points they use.
function part(g, faces) {
  const to = new Map(), index = [];
  for (const f of faces) for (let k=0;k<3;k++) { const i = g.index.getX(f*3+k); if (!to.has(i)) to.set(i,to.size); index.push(to.get(i)); }
  const out = new T.BufferGeometry(), from = [...to.keys()];
  for (const [name,a] of Object.entries(g.attributes)) {
    const b = new T.BufferAttribute(new a.array.constructor(from.length*a.itemSize),a.itemSize,a.normalized);
    from.forEach((i,j) => { for (let k=0;k<a.itemSize;k++) b.array[j*a.itemSize+k] = a.array[i*a.itemSize+k]; });
    out.setAttribute(name,b);
  }
  return out.setIndex(index);
}
// A piece in blocks of at most `size` metres, so that of a large one only what is in the picture is drawn.
function blocksOf(g, count, size = 8) {
  const cells = new Map(), p = g.attributes.position;
  for (let f=0;f<count;f++) {
    const key = [0,2].map(axis => Math.floor([0,1,2].reduce((sum,k) => sum+p.getComponent(g.index.getX(f*3+k),axis),0)/3/size)).join();
    if (!cells.has(key)) cells.set(key,[]);
    cells.get(key).push(f);
  }
  return [...cells.values()].map(faces => part(g,faces));
}
// All that stands still in one draw. Before each picture every piece is asked whether the camera can see it (chamber-view.js).
const large = new Set(['Ring','Hall','Ceiling','Bed','PlatformEW','PlatformNS','Gate']), thin = new Set(['Rail','RailLow','Pile','Torch','Tuft']);
// From how many metres on a piece has its plain form: a railing without its curb, and the pieces of chamber_far.glb without worn edges.
// A phone's picture is half as high, so there it is half as far.
const railFrom = 15, plainFrom = 18;
// The bays with windows keep their form: with sharp edges their pilasters show dark dashes across the room.
const keeps = new Set(['Bay','PlainBay']);
function stones(kit, far, list, material, simple) {
  const made = new Map(), items = [];
  // Each piece once: its blocks, and what shows from outside only (the last triangles of its list).
  function geometries(piece, source = kit) {
    const name = piece+(source === far ? ' far' : '');
    if (made.has(name)) return made.get(name);
    const model = source[piece], g = plain(model.geometry).applyMatrix4(model.matrixWorld), all = g.index.count/3, own = model.userData.shell ?? all;
    markThin(g,thin.has(piece));
    const rows = (large.has(piece) ? blocksOf(g,own) : [part(g,[...Array(own).keys()])]).map(geometry => ({geometry}));
    if (own < all) rows.push({geometry:part(g,Array.from({length:all-own},(_,i) => own+i)),shell:true});
    for (const {geometry} of rows) geometry.computeBoundingBox();
    made.set(name,rows);
    return rows;
  }
  for (const {piece,matrix} of list) {
    const low = piece === 'Rail' ? geometries('RailLow') : far[piece] && !keeps.has(piece) ? geometries(piece,far) : null, from = piece === 'Rail' ? railFrom : simple ? plainFrom/2 : plainFrom;
    const whole = new T.Box3();
    for (const {geometry:g} of geometries(piece)) whole.union(g.boundingBox);
    whole.applyMatrix4(matrix);
    // Both forms are in the batch, and the distance to the whole piece says which of them is drawn.
    for (const row of geometries(piece)) items.push({row,matrix,whole:low && whole,from,plain:false});
    for (const row of low ?? []) items.push({row,matrix,whole,from,plain:true});
  }
  const rows = [...made.values()].flat(), sum = of => rows.reduce((n,{geometry}) => n+of(geometry),0);
  const mesh = new T.BatchedMesh(items.length,sum(g => g.attributes.position.count),sum(g => g.index.count),material);
  Object.assign(mesh,{name:'Chamber stone',perObjectFrustumCulled:false,sortObjects:false,frustumCulled:false});
  for (const row of rows) { row.id = mesh.addGeometry(row.geometry); row.box = row.geometry.boundingBox; row.geometry.dispose(); }
  for (const item of items) {
    item.id = mesh.addInstance(item.row.id);
    mesh.setMatrixAt(item.id,item.matrix);
    item.box = item.row.box.clone().applyMatrix4(item.matrix);
    item.edges = [...item.box.min.toArray(),...item.box.max.toArray()];
  }
  const frustum = new T.Frustum(), view = new T.Matrix4(), eye = new T.Vector3(), draw = mesh.onBeforeRender;
  mesh.onBeforeRender = function (renderer, scene, camera, ...rest) {
    frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld));
    eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(view.copy(mesh.matrixWorld).invert());
    const from = eye.toArray(), place = placeOf(from);
    for (const {id,row,whole,from:swap,plain:less,box,edges} of items) {
      const seen = (!whole || less === whole.distanceToPoint(eye) > swap) && frustum.intersectsBox(box) && inSight(from,place,edges,row.shell);
      if (seen !== mesh.getVisibleAt(id)) mesh.setVisibleAt(id,seen);
    }
    draw.call(this,renderer,scene,camera,...rest);
  };
  return mesh;
}

export function createChamber(scene) {
  // The flames in the chamber's own frame; the shaders work in the world's.
  const flamesAt = torches.map(({at:[u,v],height,face}) => new T.Vector3(u+.5*Math.cos(face),height+.25,-(v+.5*Math.sin(face))));
  const uniforms = {uWater:{value:waters[0]},uTime:{value:0},uFlicker:{value:1},uFloor:{value:floor},uNight:{value:0},uCool:{value:cool.clone()},uWarm:{value:warm},
    uTorch:{value:flamesAt.map(p => p.clone().add(new T.Vector3(cx,0,-cy)))},uMiddle:{value:new T.Vector2(cx,-cy)},
    uSpots:{value:shafts.map(([,[u,v]]) => new T.Vector2(u,-v))}};
  // What the camera must not pass through, as in the sunken town.
  const barrier = new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());
  barrier.visible = false;
  const blocks = barriers.map(({at:[x,y],half:[w,d],foot,top}) => new T.BoxGeometry(2*w,top-foot,2*d).translate(x,(top+foot)/2,-y));
  barrier.geometry = mergeGeometries(blocks);
  scene.add(barrier);
  let room = null, loading = null, phone = false, kept = false, outside = null, sun = null, sky = null;
  const fromWindows = new T.Vector3(1,1.1,.3).normalize();
  // Indoors nothing beyond the walls can be seen, so the camera stops at the far end of the hall.
  const indoors = ({x,z}) => [walls.chamber,walls.hall].some(([u0,v0,u1,v1]) => x-cx > u0 && x-cx < u1 && -z-cy > v0 && -z-cy < v1);

  async function load() {
    const simple = phone, [model,distant] = (await Promise.all(['./chamber.glb','./chamber_far.glb'].map(url => getSmartGltfLoader().loadAsync(url)))).map(g => g.scene), kit = {}, far = {};
    model.traverse(o => { if (o.isMesh) { o.updateMatrixWorld(); kit[o.name] = o; } });
    distant.traverse(o => { if (o.isMesh) { o.updateMatrixWorld(); far[o.name] = o; } });
    const material = roomMaterial(kit.Ring.material,uniforms), bronze = roomMaterial(kit.Ring.material,uniforms,true), group = Object.assign(new T.Group(),{name:'Bellback chamber'});
    group.position.set(cx,0,-cy);
    group.userData.chamber = api;
    const stone = stones(kit,far,layout(simple),material,simple);
    group.add(stone);
    // Sky behind the high windows.
    const glow = new T.Mesh(kit.Glow.geometry,paneMaterial(uniforms));
    // It stands .9 m behind the wall. A round arch has a dark sheet behind it that stands for its inside, so there the pane is of the
    // size of the opening. The plain square openings have none: there it is larger, so that nobody sees past its edge at a slant.
    const middle = new T.Box3().setFromBufferAttribute(kit.Glow.geometry.attributes.position).applyMatrix4(kit.Glow.matrixWorld).getCenter(new T.Vector3()), {x,y,z} = middle;
    const pane = new T.Matrix4();
    if (simple) pane.makeTranslation(x,y,z).scale(new T.Vector3(1.6,1.25,1)).multiply(new T.Matrix4().makeTranslation(-x,-y,-z));
    pane.multiply(kit.Glow.matrixWorld);
    const glows = layout(simple).filter(p => /^(Bay|PlainBay|WallLow)$/.test(p.piece)).map(p => p.matrix.clone().multiply(pane));
    const windows = new T.InstancedMesh(glow.geometry,glow.material,glows.length);
    glows.forEach((m,i) => windows.setMatrixAt(i,m));
    group.add(windows);
    // The water over the whole room, its height set by the fight.
    const water = new T.Mesh(new T.PlaneGeometry(64,72).rotateX(-Math.PI/2),waterMaterial(uniforms));
    water.name = 'Chamber water';
    water.renderOrder = 1;
    water.position.y = uniforms.uWater.value;
    group.add(water);
    // Bells: a group at the pivot for each, which the fight may turn about its x axis.
    const swing = bells.map(b => {
      const pivot = new T.Group();
      pivot.name = b.id;
      pivot.position.set(b.at[0],b.yoke,-b.at[1]);
      pivot.rotation.y = b.frame === 'beam' ? 0 : b.turn;
      // The bell is made 2.7 m long from pivot to lip; a longer drop lowers it and fills the gap with chain.
      const extra = b.drop-2.7, cast = (bell,links) => mergeGeometries([
        plain(bell.geometry).applyMatrix4(bell.matrixWorld).translate(0,-extra,0),
        plain(links.geometry).applyMatrix4(links.matrixWorld).scale(1,extra,1).translate(0,-1.2,0)]);
      // Across the room a bell has 16 sides instead of 30, as on the phone, and its chain is a rod.
      const across = cast(far.BellLow,far.Chain), body = new T.Mesh(cast(simple ? kit.BellLow : kit.Bell,kit.Chain),bronze);
      pivot.userData.forms = [body.geometry,across];
      pivot.userData.body = body;
      pivot.add(body);
      group.add(pivot);
      return pivot;
    });
    const drift = logs.map(l => {
      const mesh = new T.Mesh(kit.Log.geometry,material);
      mesh.applyMatrix4(kit.Log.matrixWorld);
      const holder = new T.Group();
      holder.name = l.id;
      holder.position.set(l.at[0],waters[0]-.1,-l.at[1]);
      holder.rotation.y = l.turn;
      holder.add(mesh);
      group.add(holder);
      return holder;
    });
    // Floating sticks rise and fall with the water.
    const sticks = new T.Mesh(mergeGeometries(edges(simple ? 40 : 9,1.4).map(([u,v,turn]) => plain(kit.Debris.geometry).applyMatrix4(kit.Debris.matrixWorld).applyMatrix4(at(u,v,0,turn)))),material);
    sticks.name = 'Chamber debris';
    group.add(sticks);
    // Shafts of light from four high windows, crossed planes with drifting dust.
    const shaft = new T.MeshBasicMaterial({color:beam.day,map:dustSprite(),transparent:true,opacity:beam.strong,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide});
    const beams = [];
    for (const [[u0,v0],[u1,v1]] of shafts) {
      const top = new T.Vector3(u0,16,-v0), foot = new T.Vector3(u1,floor,-v1), along = foot.clone().sub(top), mid = top.clone().add(foot).multiplyScalar(.5);
      for (const turn of [0,Math.PI/2]) beams.push(new T.PlaneGeometry(2.6,along.length()).rotateY(turn)
        .applyMatrix4(new T.Matrix4().lookAt(top,foot,new T.Vector3(0,1,0)).multiply(new T.Matrix4().makeRotationX(Math.PI/2)))
        .translate(mid.x,mid.y,mid.z));
    }
    const rays = new T.Mesh(mergeGeometries(beams),shaft);
    rays.renderOrder = 2;
    group.add(rays);
    const flames = new T.Points(new T.BufferGeometry().setFromPoints(flamesAt),new T.PointsMaterial({color:0xffb25a,size:.7,map:flameSprite(),transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
    group.add(flames);
    for (const o of Object.values(far)) { o.geometry.dispose(); o.material.dispose(); }
    return {group,simple,kit,inner:[water,windows,sticks,rays,...swing,...drift],water,swing,drift,shaft,resources:[material,bronze,water.material,glow.material,flames.material,flames.material.map,shaft,shaft.map],sticks};
  }
  // What is not drawn while the hero is indoors. The road counts only while the arch cannot be seen.
  let hidden = [];
  function shut(inside, road) {
    for (const o of hidden) o.visible = true;
    const names = [...lake,...road ? [] : ['causeway-kit']];
    hidden = [];
    if (inside) scene.traverse(o => { if (o.visible && names.includes(o.name)) hidden.push(o); });
    for (const o of hidden) o.visible = false;
  }
  function drop() {
    shut(false);
    for (const {userData:{forms}} of room.swing) forms.forEach(g => g.dispose());
    scene.remove(room.group);
    room.group.traverse(o => { if (o.isBatchedMesh) o.dispose(); else if (o.isMesh || o.isPoints) o.geometry.dispose(); if (o.isSkinnedMesh) o.skeleton.dispose(); });
    for (const r of room.resources) r.dispose();
    for (const o of Object.values(room.kit)) { o.geometry.dispose(); for (const t of Object.values(o.material)) if (t?.isTexture) t.dispose(); o.material.dispose(); }
    room = null;
  }
  let resting = false; // after a failure the next try of its own accord waits half a minute; a trip tries at once
  function prepare(id = field.id) {
    if (id !== field.id) return null;
    kept = true;
    if (room) return null;
    loading ??= load().then(made => { room = made; scene.add(room.group); }).finally(() => { loading = null; });
    return loading;
  }
  const api = {
    barrier, prepare,
    get loaded() { return Boolean(room); },
    get bells() { return room?.swing ?? []; },
    get logs() { return room?.drift ?? []; },
    get water() { return uniforms.uWater.value; },
    // How deep the hero stands in water, for steps, splashes and pace.
    depth: ({x,z}) => depth(x,-z,uniforms.uWater.value),
    // Height of the water: waters[0] in the first part of the fight, waters[1] in the second.
    set water(h) { uniforms.uWater.value = h; if (room) room.water.position.y = h; },
    // `night` runs from 0 by day to 1 in the dark.
    update(player, level, {time, camera, night = 0}) {
      uniforms.uNight.value = night;
      uniforms.uCool.value.lerpColors(cool,moon,night);
      const inside = room && indoors(player);
      if (camera) {
        outside ??= camera.far;
        const far = inside ? 160 : outside;
        if (camera.far !== far) { camera.far = far; camera.updateProjectionMatrix(); }
      }
      // Indoors the sky's lights become the room's: a cool key from the high east windows and a dim fill. The sky sets
      // them again every frame, so leaving gives them back.
      if (inside) {
        sun ??= scene.children.find(o => o.isDirectionalLight);
        sky ??= scene.children.find(o => o.isHemisphereLight);
        sun.color.copy(uniforms.uCool.value);
        // From behind the hero as the camera sees him, so that a rim of cool light separates his dark coat from the floor.
        if (camera) fromWindows.subVectors(player,camera.position).setY(0).normalize().setY(1.1).normalize();
        sun.intensity = 2.4;
        sun.position.copy(sun.target.position).addScaledVector(fromWindows,280);
        sky.color.setRGB(.36,.42,.5);
        sky.groundColor.setRGB(.2,.14,.09);
        sky.intensity = .8;
      }
      const away = Math.hypot(player.x-cx,player.z+cy);
      phone = level !== 'laptop';
      if (!room && !loading && !resting && away < loadAt) prepare().catch(error => { console.error('閘室載入失敗',error); resting = true; later(() => { resting = false; }); });
      // A trip asks for the place while the player is still far away; it is kept until he has arrived.
      if (away < loadAt) kept = false;
      if (!room) return;
      room.shaft.color.lerpColors(beam.day,beam.night,night);
      room.shaft.opacity = T.MathUtils.lerp(beam.strong,beam.weak,night);
      if (away > dropAt && !kept || room.simple !== phone) return drop();
      if (camera) {
        // What stands in the room for itself is out of sight with it; a bell or a log by its own place.
        const eye = [camera.position.x-cx,camera.position.y,camera.position.z+cy], place = placeOf(eye), about = (x,z,m) => [x-m,basinBed,z-m,x+m,walls.high+2,z+m];
        for (const o of room.inner) o.visible = inSight(eye,place,o.position.x || o.position.z ? about(o.position.x,o.position.z,4.5) : whole);
        for (const {position:p,userData:{forms,body}} of room.swing) body.geometry = forms[Number(Math.hypot(p.x-eye[0],p.y-eye[1],p.z-eye[2]) > bellFar)];
        // Indoors the camera sees 160 m, so what lies round the lake is out of its reach; the road only through the arch.
        shut(inside,place === 'hall' || place === 'room' && through(eye,arched,door));
      }
      uniforms.uTime.value = time;
      uniforms.uFlicker.value = .9+.1*Math.sin(time*13.1)*Math.sin(time*7.3);
      room.water.position.y = uniforms.uWater.value;
      for (const log of room.drift) log.position.y = uniforms.uWater.value-.12+.03*Math.sin(time*.8+log.position.x);
      room.sticks.position.y = uniforms.uWater.value+.02*Math.sin(time*.6);
    }
  };
  return api;
}
