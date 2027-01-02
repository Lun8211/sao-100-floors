const spacing = 4; // length of the rail model
// The west isle of the Mist Isles, where the long bridge lands: a pair of lamp posts stands just outside the rails so the
// landing reads through the fog. [map x, y, heading of the bridge in radians]. The 2.6 m walkway stays clear (posts at 1.65 m).
export const bridgeheads = [[1808.4,946.6,Math.atan2(5.5,13)]];
export const headOffset = 1.65;
export const headPosts = () => bridgeheads.flatMap(([x,y,a]) => [1,-1].map(side => [x-Math.sin(a)*headOffset*side,y+Math.cos(a)*headOffset*side]));
// Roads whose rails carry the cloth knots (bridge-knot.glb): the long plank bridge to the Mist Isles.
export const knotted = new Set(['duel-island--mist-isles']);
// Height of the middle of the rail model's top bar above the deck.
export const railTop = 1.08;
// Near props of the bridge and the stall: the full model on a laptop, the _low one on a phone, nothing beyond `propReach`.
export const propReach = {laptop:45,phone:28};
// The fish basket at the left leg of the fish stall: [x, y, z, yaw] in the scene. Mouth towards the quay, rope coil towards the counter.
export const basketAt = [-432.45,.8,-2.25,0];
// Water glints beside the boards of a bridge: every `glintStep` metres along each open side, a little way out.
const glintStep = 2.6;

// Rails, lamp heads and piles for the open sides of a road and its platforms.
export function railings(land, road) {
  const rails = [], lamps = [], piles = [], knots = [];
  const joined = p => land.sides.some(({a}) => Math.hypot(a[0]-p[0],a[1]-p[1]) < .3);
  for (const {deck,a,b,ux,uy,length,back,barrier} of land.sides) {
    if ((deck.road ?? deck) !== road || barrier || length < .4) continue;
    const count = Math.ceil(length/spacing), step = length/count, turn = Math.atan2(uy,ux);
    // Posts stand just outside the boards.
    const post = i => [a[0]+ux*i*step+uy*.05,a[1]+uy*i*step-ux*.05];
    for (let i=0;i<count;i++) {
      rails.push([...post(i),turn,step/spacing]);
      if ((back ? count-i : i)%4 === 0) lamps.push(post(i));
      // A blue cloth knot with a rope loop on the top rail, every sixth bay, the two sides taking turns three bays apart.
      if (knotted.has(road.id) && deck.surface === 'boards' && (i+(back ? 3 : 0))%6 === 1) {
        const [x,y] = post(i);
        knots.push([x+ux*step/2,y+uy*step/2,turn]);
      }
    }
    // The model has a post at its start only. Close an open end with one turned round, a little thinner.
    if (!joined(b)) rails.push([...post(count),turn+Math.PI,step/spacing,.97]);
    if (deck.surface === 'boards') for (let i=0;i<=count;i+=2) piles.push(post(i));
  }
  return {rails,lamps,piles,knots};
}

// Points on the water beside the boards of a road: [x, y, phase], 0.6–2.4 m out from the posts.
export function glintsOf(land, road) {
  const out = [];
  for (const {deck,a,ux,uy,length,barrier} of land.sides) {
    if ((deck.road ?? deck) !== road || barrier || deck.surface !== 'boards') continue;
    for (let s = 1; s < length; s += glintStep) {
      const h = Math.abs(Math.sin(s*12.9898+a[0]*.0078)*43758.5453)%1, out_ = .6+1.8*h;
      out.push([a[0]+ux*s+uy*out_,a[1]+uy*s-ux*out_,h]);
    }
  }
  return out;
}

const glintTime = {value:0};
// A soft dark disc lying on the boards (2 triangles), multiplied into the deck so it darkens the timber in any light.
// Fog fades it back to white (no change).
function blob(T) {
  const geometry = new T.PlaneGeometry(1.5,1.5).rotateX(-Math.PI/2);
  const material = new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.MultiplyBlending,premultipliedAlpha:true,fog:true,
    uniforms:T.UniformsUtils.merge([T.UniformsLib.fog]),
    vertexShader:'#include <fog_pars_vertex>\nvarying vec2 vUv;\nvoid main(){vUv=position.xz/1.5+.5;vec4 mvPosition=modelViewMatrix*instanceMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader:'#include <fog_pars_fragment>\nvarying vec2 vUv;\nvoid main(){float r=length(vUv-.5)*2.;float k=1.-smoothstep(.15,1.,r);\ngl_FragColor=vec4(mix(vec3(1.),vec3(.3,.26,.24),k),1.);}',
    polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4});
  return [geometry,material];
}
// A small sun glint flat on the water that twinkles on and off; the instance's yaw holds its phase.
function glint(T) {
  const geometry = new T.PlaneGeometry(1.3,.3).rotateX(-Math.PI/2);
  const material = new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:true,
    uniforms:{...T.UniformsUtils.merge([T.UniformsLib.fog]),gTime:glintTime},
    vertexShader:'#include <fog_pars_vertex>\nuniform float gTime;\nvarying vec2 vUv;\nvarying float vOn;\nvoid main(){vUv=position.xz/vec2(1.3,.3)+.5;float ph=atan(instanceMatrix[0].z,instanceMatrix[0].x);vOn=pow(max(0.,sin(gTime*1.7+ph*3.)),2.);vec4 mvPosition=modelViewMatrix*instanceMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader:'#include <fog_pars_fragment>\nvarying vec2 vUv;\nvarying float vOn;\nvoid main(){vec2 d=(vUv-.5)*vec2(1.,3.)*2.;float a=(1.-smoothstep(0.,1.,length(d)))*vOn;gl_FragColor=vec4(vec3(1.,.93,.78)*a*2.6,1.);\n#include <fog_fragment>\ngl_FragColor.rgb*=1.-fogDepthFade();\n}'});
  // Additive: fog must fade it to nothing, not to the fog colour.
  material.fragmentShader = material.fragmentShader.replace('\n#include <fog_fragment>\ngl_FragColor.rgb*=1.-fogDepthFade();','\n#ifdef USE_FOG\n#ifdef FOG_EXP2\nfloat ff=1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);\n#else\nfloat ff=smoothstep(fogNear,fogFar,vFogDepth);\n#endif\ngl_FragColor.rgb*=1.-ff;\n#endif');
  return [geometry,material];
}

export async function loadHarbor(scene, land) {
  const T = await import('three');
  const { must, spare } = await import('./files.js');
  const { seeThrough } = await import('./see-through.js');
  const { brightenShade } = await import('./shade-lift.js');
  const kit = (await must('./harbor.glb')).scene;
  // The file names no material, and the glTF default is bare metal: without a reflection picture it is black wherever the sun does not hit it.
  kit.traverse(o => { if (o.isMesh) o.material.metalness = 0; });
  function put(name,x,y,z,parent=scene,turn=0) {
    const mesh = kit.getObjectByName(name).clone();
    mesh.position.set(x,y,z);
    mesh.rotation.y = turn;
    parent.add(mesh);
    return mesh;
  }
  const thin = {};
  for (const name of ['Rail','Lamp','Beacon']) thin[name] = brightenShade(seeThrough(kit.getObjectByName(name).material.clone()));
  const at = new T.Object3D();
  function matrixOf([x,y,z,s=1,turn=0,thin=1]) {
    at.position.set(x,y,z);
    at.rotation.y = turn;
    at.scale.set(s,thin,thin);
    at.updateMatrix();
    return at.matrix.clone();
  }
  // Rails, lamps and piles of every road share one mesh each and only the ones near the player are filled in, so a long road costs
  // three draws and never the whole floor's triangles. Thin posts: no shadow of their own.
  const windows = {Rail:[],Lamp:[],Beacon:[],HeadLamp:[],Blob:[],Glint:[],Casks:[],FishRack:[],Shore:[]};
  const near = await Promise.all(['bridge-knot','bridge-knot_low','fish-basket','fish-basket_low'].map(name => spare('./'+name+'.glb').then(g => g.scene,error => { console.warn('小道具載入失敗 '+name,error); return new T.Group(); })));
  const parts = model => { const out = []; model.updateMatrixWorld(true); model.traverse(o => { if (o.isMesh) out.push(o); }); return out; };
  const props = [{name:'Knot',models:near.slice(0,2),list:[]},{name:'Basket',models:near.slice(2),list:[]}];
  // Metres to which the pieces are drawn, and from which a rail, a lamp and a pile are plain boxes.
  const reach = {laptop:160,phone:90}, plainFrom = {laptop:26,phone:14}, solid = new Set(['Casks','FishRack','Shore']);
  const stock = (name,points) => windows[name].push(...points.map(p => ({x:p[0],z:p[2],m:matrixOf(p)})));
  for (const road of land.roads.filter(r => r.surface !== 'pier')) {
    const {rails,lamps,piles,knots} = railings(land,road);
    props[0].list.push(...knots.map(([x,y,turn]) => ({x,z:-y,m:matrixOf([x,.8+railTop,-y,1,turn+Math.PI])})));
    stock('Rail',rails.map(([x,y,turn,s,thin])=>[x,.8,-y,s,turn,thin]));
    stock('Lamp',lamps.map(([x,y])=>[x,1.94,-y]));
    stock('Beacon',piles.map(([x,y])=>[x,-3.83,-y]));
    // A short soft shadow at the foot of every post of a timber bridge, and glints on the water beside it.
    if (road.surface === 'boards') {
      stock('Blob',rails.map(([x,y,turn]) => [x-Math.sin(turn)*.55,.835,-(y+Math.cos(turn)*.55)]));
      stock('Glint',glintsOf(land,road).map(([x,y,h]) => [x,.12,-y,1,h*6.283]));
    }
  }
  // Wave highlights on the water round the harbour quay (14 m square at -430, 0), 1-5 m out.
  const quayGlints = [];
  for (let i=0;i<36;i++) {
    const h = Math.abs(Math.sin(i*78.233)*43758.5453)%1, side = i%4, along = -6.5+13*((i*.618)%1), out = 8+4*h;
    const [x,z] = [[along,out],[along,-out],[out,along],[-out,along]][side];
    quayGlints.push([-430+x,.12,z,1,h*6.283]);
  }
  stock('Glint',quayGlints);
  // Paired lamp posts at the bridgehead: a post sunk in the lake and its lamp, which glows by day too.
  stock('Beacon',headPosts().map(([x,y]) => [x,-1.6,-y]));
  stock('HeadLamp',headPosts().map(([x,y]) => [x,3.09,-y]));
  stock('Beacon',[[-424,.8,-5.5],[-424,.8,5.5]]);
  stock('Lamp',[[-424,5.49,-5.5],[-424,5.49,5.5],[-430.9,3.25,-2.75]]);
  const head = thin.Lamp.clone();
  head.emissive.set(0xffc874);
  head.emissiveIntensity = 1.5;
  const extra = {HeadLamp:[kit.getObjectByName('Lamp').geometry,head],Blob:blob(T),Glint:glint(T)};
  const mine = name => land.props.filter(p => p.kind === name).map(p => [p.center[0],p.level ?? .8,-p.center[1],1,p.rot*Math.PI/180]);
  stock('Casks',[[-435,.8,-6.8],[-433.7,.8,-6.8],...mine('Casks')]);
  stock('FishRack',[[-433.85,.8,-6.65],...mine('FishRack')]);
  stock('Shore',mine('Shore'));
  const { lightShadow } = await import('./fewer.js');
  const { plainForm } = await import('./far-posts.js');
  const shown = Object.entries(windows).map(([name,list]) => {
    const [geometry,material] = extra[name] ?? [kit.getObjectByName(name).geometry,thin[name] ?? kit.getObjectByName(name).material];
    const mesh = new T.InstancedMesh(geometry,material,Math.max(1,list.length));
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false;
    if (name === 'Shore') lightShadow(T,mesh,.3);
    // Goods and shore stones cast a shadow, thin posts and lights do not.
    mesh.userData.flat = !solid.has(name);
    mesh.name = 'harbor:'+name;
    scene.add(mesh);
    let plain = null;
    if (thin[name] || name === 'HeadLamp') {
      plain = new T.InstancedMesh(plainForm(T,geometry),material,Math.max(1,list.length));
      Object.assign(plain,{count:0,visible:false,frustumCulled:false,name:mesh.name+' plain'});
      plain.userData.flat = true;
      scene.add(plain);
    }
    return {list,mesh,plain,close:[]};
  });
  props[1].list.push({x:basketAt[0],z:basketAt[2],m:matrixOf([basketAt[0],basketAt[1],basketAt[2],1,basketAt[3]])});
  // One instanced mesh per mesh of each model; a mesh's own transform in its file is kept.
  for (const prop of props) prop.sets = prop.models.map((model,k) => parts(model).map(source => {
    const mesh = new T.InstancedMesh(source.geometry,source.material,Math.max(1,prop.list.length));
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.name = 'harbor:'+prop.name+(k ? 'Low' : '');
    mesh.userData.flat = true;
    mesh.userData.own = source.matrixWorld.clone();
    scene.add(mesh);
    return mesh;
  }));
  let around = null, wide = null;
  function fill(x,z,quality) {
    glintTime.value = performance.now()/1000;
    if (around && wide === quality && Math.hypot(x-around[0],z-around[1]) < 4) return;
    around = [x,z]; wide = quality;
    const r2 = reach[quality === 'laptop' ? 'laptop' : 'phone']**2;
    for (const s of shown) s.close = s.list.filter(p => (p.x-x)**2+(p.z-z)**2 < r2);
    seen = null;
    const laptop = quality === 'laptop', p2 = propReach[laptop ? 'laptop' : 'phone']**2, own = new T.Matrix4();
    for (const {list,sets} of props) sets.forEach((meshes,k) => {
      const use = (k === 0) === laptop;
      for (const mesh of meshes) {
        let n = 0;
        if (use) for (const p of list) if ((p.x-x)**2+(p.z-z)**2 < p2) mesh.setMatrixAt(n++,own.multiplyMatrices(p.m,mesh.userData.own));
        mesh.count = n;
        mesh.visible = n > 0;
        mesh.instanceMatrix.needsUpdate = true;
      }
    });
  }
  // Of the pieces near the player only those in the picture are drawn. They are sorted out again when the camera has moved or turned a
  // little; the room round each piece covers what the camera can turn in between.
  let seen = null;
  const cone = new T.Frustum(), view = new T.Matrix4(), ball = new T.Sphere(), eye = new T.Vector3(), way = new T.Vector3();
  // Wholly behind houses, as seen from the camera: its middle, its top and its ends with some room, for the step until the next look.
  const covered = (p, wall) => [[0,2,0],[0,5,0],[2.8,2,0],[-2.8,2,0],[0,2,2.8],[0,2,-2.8]].every(([a,h,b]) => wall(eye,[p.x+a,h,p.z+b]));
  function cull(camera, wall = null) {
    camera.getWorldPosition(eye);
    camera.getWorldDirection(way);
    if (seen && seen.eye.distanceTo(eye) < .5 && seen.way.dot(way) > .9985 && seen.fov === camera.fov && seen.wide === camera.aspect) return;
    seen = {eye:eye.clone(),way:way.clone(),fov:camera.fov,wide:camera.aspect};
    cone.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const from = plainFrom[wide === 'laptop' ? 'laptop' : 'phone'];
    for (const {close,mesh,plain} of shown) {
      let n = 0, far = 0;
      for (const p of close) {
        const away = Math.hypot(p.x-eye.x,p.z-eye.z);
        ball.center.set(p.x,1,p.z);
        ball.radius = 5+.08*away;
        // A shadow can fall into the picture from beside it.
        if (!cone.intersectsSphere(ball) && !(mesh.castShadow && away < 20)) continue;
        if (wall && away > 25 && covered(p,wall)) continue;
        if (plain && away > from) plain.setMatrixAt(far++,p.m); else mesh.setMatrixAt(n++,p.m);
      }
      for (const [m,count] of [[mesh,n],[plain,far]]) if (m) {
        m.count = count;
        m.visible = count > 0;
        m.instanceMatrix.needsUpdate = true;
      }
    }
  }
  put('Hangers',-429.12,3,-3.32);
  for (const {a,b,ux,uy} of land.sides.filter(s => s.barrier)) put('Gate',(a[0]+b[0])/2,.8,-(a[1]+b[1])/2,scene,Math.atan2(uy,ux)-Math.PI/2);
  for (const {text,center:[x,y],height,rot,size:[width,tall]} of land.signs) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = Math.round(512*tall/width);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#e1c896';
    ctx.fillRect(0,0,512,canvas.height);
    ctx.fillStyle = '#2b2018';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    text.forEach((line,i)=>{
      ctx.font = `bold ${Math.min(72,460/line.length)}px sans-serif`;
      ctx.fillText(line,256,canvas.height*(i+.5)/text.length);
    });
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const board = new T.Mesh(new T.PlaneGeometry(width,tall),new T.MeshStandardMaterial({map,roughness:.9}));
    board.position.set(x,height,-y);
    board.rotation.y = rot*Math.PI/180;
    scene.add(board);
  }
  const glass = thin.Lamp;
  glass.emissive.set(0xffbc61);
  return {
    frame: board=>put('Frame',0,-2.95,0,board),
    canopy: ferry=>put('Awning',0,0,0,ferry),
    place:fill,
    cull,
    update(eve) {
      glass.emissiveIntensity = eve ? 2.8 : .08;
    }
  };
}
