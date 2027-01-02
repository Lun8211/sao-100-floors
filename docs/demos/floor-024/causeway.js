// The roads that climb (shapes.json "rise"). Their heights come from land.grades, so what is drawn is what is walked.
// A gray box (deck, skirt and low parapet) is drawn at once; once causeway-kit.glb has loaded, the modules of the kit take its place:
// stone and timber 8 m pieces with rails on both sides, a mooring platform half way, drawn as instances by distance.
import { ribbon } from './land.js';
import { onlyInView } from './in-view.js';
import { later } from './files.js';

const step = 10, plainStep = 30, parapet = .9, skirt = 1.6, lift = .015, bare = 8; // metres; `plainStep` is for the gray box, seen from over 400 m; `bare` keeps the ends free of parapet

// The polyline again with a point at least every `every` metres, and the metres run from the start at each point.
export function resample(points, every = step) {
  const out = [{at:points[0],run:0}];
  let run = 0;
  for (let i=1;i<points.length;i++) {
    const [ax,ay] = points[i-1], [bx,by] = points[i], length = Math.hypot(bx-ax,by-ay), parts = Math.max(1,Math.ceil(length/every));
    for (let k=1;k<=parts;k++) out.push({at:[ax+(bx-ax)*k/parts,ay+(by-ay)*k/parts],run:run+length*k/parts});
    run += length;
  }
  return out;
}

// The metres of a polyline, and the point and the way it runs at `along` metres.
export function pointAt(points, along) {
  let left = along;
  for (let i=1;i<points.length;i++) {
    const [ax,ay] = points[i-1], [bx,by] = points[i], length = Math.hypot(bx-ax,by-ay);
    if (left <= length || i === points.length-1) { const t = Math.min(1,left/length); return [ax+(bx-ax)*t,ay+(by-ay)*t]; }
    left -= length;
  }
}
export const lengthOf = points => points.slice(1).reduce((sum,[x,y],i) => sum+Math.hypot(x-points[i][0],y-points[i][1]),0);

// The modules of one road, in map metres: each one runs from `from` to `to` (about 8 m), `kind` is 'stone' or 'timber',
// `rails` says whether it carries railings (the ends stay open where the road meets the quay). One module half way has the platform.
export function modules(road, step = 8) {
  const list = road.points, total = lengthOf(list), count = Math.max(1,Math.round(total/step)), size = total/count, mid = Math.floor(count/2);
  return Array.from({length:count},(_,i) => {
    const from = pointAt(list,i*size), to = pointAt(list,(i+1)*size);
    return {road,index:i,from,to,h0:road.heightAt(...from),h1:road.heightAt(...to),chord:Math.hypot(to[0]-from[0],to[1]-from[1]),
      kind:Math.abs(i-mid) <= 4 && count > 12 ? 'timber' : 'stone',rails:i >= 1 && i < count-1,platform:i === mid && count > 12};
  });
}

// What to draw of a piece at `distance` metres: its own model, the Low one, or nothing / the far rail. `near` is 40 m (laptop) or 25 m (phone).
export function detail(piece, distance, near) {
  if (distance <= near) return piece;
  if (piece === 'Rail_8' && distance > 80) return 'Rail_8_Far';
  return piece+'_Low';
}
export const reach = {laptop:40,phone:25};
// From so far one stretched module stands for `run` of them: a railing is under three pixels high there.
export const farOff = {laptop:350,phone:200};
const run = 4;
// The modules that can share one: `run` in a row, all of stone and all with rails.
export function strings(list) {
  const out = [];
  for (let i=1;i+run<list.length;i+=run) {
    const some = list.slice(i,i+run);
    if (some.every(m => m.kind === 'stone' && m.rails && !m.platform)) out.push(some);
  }
  return out;
}
// Pieces of every module: [name, local matrix parts]. Rail_2 bays are used where the platform opens the left rail.
export function pieces(m) {
  const out = [[m.kind === 'timber' ? 'Timber_8' : 'Stone_8',0,0,false]];
  if (!m.rails) return out;
  if (!m.platform) return [...out,['Rail_8',0,0,false]];
  // Four bays on the right; the left keeps its first and its last, the platform stands in the middle.
  for (const x of [0,2,4,6]) out.push(['Rail_2',x+2,0,true]);
  for (const x of [0,6]) out.push(['Rail_2',x,0,false]);
  return out;
}

export function makeCauseway(T, scene, land) {
  const group = new T.Group(); group.name = 'causeway'; const material = new T.MeshStandardMaterial({color:0x8d908a,roughness:.92,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  for (const road of land.grades) {
    const list = resample(road.points,plainStep), ring = ribbon(list.map(p => p.at),road.width), n = list.length, total = list.at(-1).run;
    const right = i => ring[i], left = i => ring[2*n-1-i], high = i => road.heightAt(...list[i].at)+lift;
    const position = [], index = [];
    const vertex = ([x,y],h) => { position.push(x,h,-y); return position.length/3-1; };
    const quad = (a,b,c,d) => index.push(a,b,c,a,c,d);
    for (let i=0;i<n-1;i++) {
      const sides = [right,left];
      // Deck.
      quad(vertex(right(i),high(i)),vertex(right(i+1),high(i+1)),vertex(left(i+1),high(i+1)),vertex(left(i),high(i)));
      for (const side of sides) {
        // Skirt below the deck edge.
        quad(vertex(side(i),high(i)),vertex(side(i+1),high(i+1)),vertex(side(i+1),high(i+1)-skirt),vertex(side(i),high(i)-skirt));
        const free = list[i].run >= bare && list[i+1].run <= total-bare;
        if (free) quad(vertex(side(i),high(i)),vertex(side(i+1),high(i+1)),vertex(side(i+1),high(i+1)+parapet),vertex(side(i),high(i)+parapet));
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    const mesh = new T.Mesh(geometry,material);
    mesh.name = 'causeway:'+road.id;
    mesh.receiveShadow = true;
    mesh.userData.flat = true;
    mesh.userData.gray = true;
    onlyInView(T,mesh);
    group.add(mesh);
  }
  scene.add(group);
  // Called each frame: a road drawn for a route that is still closed stays hidden.
  const roads = new Map(land.grades.map(g => ['causeway:'+g.id,g]));
  let kit = null, away = false;
  group.userData.refresh = () => group.children.forEach(m => { if (m.userData.gray) m.visible = (!kit || away) && Boolean(roads.get(m.name)?.open); });
  group.userData.refresh();
  // The kit is fetched when the player comes within 400 m of a road and stays; it is half a megabyte.
  // From 450 m on the gray box stands in for it again: from the market, across the lake, the kit still cost 5,900 triangles.
  let asked = false, last = null, level = null, signature = '', placedBefore = '';
  const sight = new T.Frustum(), view = new T.Matrix4(), ball = new T.Sphere(new T.Vector3(),9);
  const rails = land.grades.map(g => modules(g));
  const near = (x,y,room = 400) => land.grades.some(g => g.points.some((p,i) => Math.hypot(p[0]-x,p[1]-y) < room || (i > 0 && Math.hypot((p[0]+g.points[i-1][0])/2-x,(p[1]+g.points[i-1][1])/2-y) < room)));
  // With `camera` only the modules in its picture are drawn; without one all of them.
  group.userData.update = (player, quality, camera = null) => {
    const x = player.x, y = -player.z;
    if (!asked && near(x,y)) {
      asked = true;
      buildKit(T,scene,rails).then(made => { kit = made; group.userData.refresh(); }).catch(error => { console.error('堤道模組載入失敗',error); later(() => { asked = false; }); });
    }
    if (!kit) return;
    if (away === near(x,y,away ? 400 : 450)) { away = !away; kit.group.visible = !away; group.userData.refresh(); }
    if (away) return;
    const phone = quality !== 'laptop', now = land.grades.map(g => g.open ? 1 : 0).join('');
    if (camera) { camera.updateMatrixWorld(); sight.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)); }
    const seen = rails.flat().map(m => {
      ball.center.set((m.from[0]+m.to[0])/2,(m.h0+m.h1)/2,-(m.from[1]+m.to[1])/2);
      return !camera || sight.intersectsSphere(ball) ? 1 : 0;
    }), shown = seen.join('');
    if (last && level === phone && signature === now && placedBefore === shown && Math.hypot(x-last[0],y-last[1]) < 2) return;
    if (!last || level !== phone || Math.hypot(x-last[0],y-last[1]) >= 2) last = [x,y];
    level = phone; signature = now; placedBefore = shown;
    kit.place(...last,reach[phone ? 'phone' : 'laptop'],seen,farOff[phone ? 'phone' : 'laptop']);
  };
  group.userData.kitReady = () => Boolean(kit);
  return group;
}

// The instanced meshes: one per mesh of each model of the kit, with room for every placement of it.
async function buildKit(T, scene, perRoad) {
  const {getSmartGltfLoader} = await import('../floor-001/glb-rig-loader.js');
  const model = (await getSmartGltfLoader().loadAsync('./causeway-kit.glb')).scene;
  const parts = new Map();
  model.traverse(o => {
    if (!o.name || o.name === 'Scene') return;
    const meshes = o.isMesh ? [o] : o.children.filter(c => c.isMesh);
    if (meshes.length) parts.set(o.name,meshes);
  });
  const all = perRoad.flat(), order = new Map(all.map((m,i) => [m,i]));
  const matrix = (m,x,flip,stretch) => {
    const place = new T.Matrix4().makeTranslation(m.from[0],m.h0+lift,-m.from[1])
      .multiply(new T.Matrix4().makeRotationY(Math.atan2(m.to[1]-m.from[1],m.to[0]-m.from[0])))
      .multiply(new T.Matrix4().makeRotationZ(Math.atan2(m.h1-m.h0,m.chord)));
    const k = m.chord/8;
    place.multiply(new T.Matrix4().makeTranslation(x*k,0,0));
    if (flip) place.multiply(new T.Matrix4().makeRotationY(Math.PI));
    return place.multiply(new T.Matrix4().makeScale(stretch ? k : 1,1,1));
  };
  const placed = [];
  for (const m of all) {
    for (const [name,x,,flip] of pieces(m)) placed.push({m,name,matrix:matrix(m,x,flip,true),at:m.from});
    if (m.platform) {
      placed.push({m,name:'Platform',matrix:matrix(m,4,false,false),at:m.from});
      for (const dx of [-2.2,2.2]) placed.push({m,name:'Bollard',matrix:matrix(m,4+dx,false,false).multiply(new T.Matrix4().makeTranslation(0,0,-2)),at:m.from});
    }
  }
  const names = new Set(placed.map(p => p.name));
  const wanted = new Set();
  for (const name of names) {
    wanted.add(name); wanted.add(name+'_Low');
    if (name === 'Rail_8') wanted.add('Rail_8_Far');
  }
  const meshes = new Map(), group = new T.Group();
  group.name = 'causeway-kit';
  for (const name of wanted) {
    const source = parts.get(name);
    if (!source) continue;
    const count = placed.filter(p => p.name === name.replace(/_(Low|Far)$/,'')).length;
    const list = source.map(s => {
      const mesh = new T.InstancedMesh(s.geometry,s.material,Math.max(1,count));
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.visible = false;
      mesh.name = 'causeway:'+name;
      mesh.userData.flat = true;
      group.add(mesh);
      return mesh;
    });
    meshes.set(name,list);
  }
  scene.add(group);
  const long = new Map(), strung = perRoad.flatMap(strings).map(some => {
    const m = {...some[0],to:some.at(-1).to,h1:some.at(-1).h1}, first = some[0].from, last = m.to, string = {some,at:[(first[0]+last[0])/2,(first[1]+last[1])/2]};
    m.chord = Math.hypot(last[0]-first[0],last[1]-first[1]);
    string.matrix = matrix(m,0,false,true);
    for (const one of some) long.set(one,string);
    return string;
  });
  const place = (x,y,near,seen = null,far = Infinity) => {
    for (const s of strung) s.on = Math.hypot(s.at[0]-x,s.at[1]-y) > far;
    for (const list of meshes.values()) list.forEach(mesh => { mesh.count = 0; });
    for (const p of placed) {
      if (!p.m.road.open || seen && !seen[order.get(p.m)]) continue;
      const string = long.get(p.m);
      if (string?.on) continue;
      const name = detail(p.name,Math.hypot(p.at[0]-x,p.at[1]-y),near), list = meshes.get(name);
      if (!list) continue;
      list.forEach(mesh => { mesh.setMatrixAt(mesh.count++,p.matrix); });
    }
    for (const s of strung) if (s.on && s.some[0].road.open && (!seen || s.some.some(m => seen[order.get(m)]))) for (const name of ['Stone_8_Low','Rail_8_Far'])
      meshes.get(name)?.forEach(mesh => { mesh.setMatrixAt(mesh.count++,s.matrix); });
    for (const list of meshes.values()) list.forEach(mesh => { mesh.visible = mesh.count > 0; mesh.instanceMatrix.needsUpdate = true; });
  };
  return {group,meshes,place,placed};
}
