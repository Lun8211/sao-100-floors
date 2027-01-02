/**
 * 第 55 層 鋼鐵要塞格朗札姆 — 幾何收集器
 * 職責：靜態幾何依材質合併、屋頂稜柱
 * 來源：原單檔 index.html 第 583–626 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：MAT, V3, scene
 * 匯出（kernel 共享）：_e, _m4, _q, box, cone, cyl, flushBuckets, lathe, prismGeo, put, rbox, sph, torus
 */

let kernel;
let buckets;
let bucketSuffix=null; /* fix29: 建築外殼分桶（牆/屋頂透視淡出用） */


function put(mat,geo,x,y,z,o){
  o=o||{};
  if(o.uv){var uv=geo.attributes.uv;if(uv)for(var i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*o.uv[0],uv.getY(i)*o.uv[1]);}
  kernel._e.set(o.rx||0,o.ry||0,o.rz||0);kernel._q.setFromEuler(kernel._e);
  kernel._m4.compose(new kernel.V3(x,y,z),kernel._q,new kernel.V3(o.sx||1,o.sy||1,o.sz||1));
  geo.applyMatrix4(kernel._m4);
  var bk=bucketSuffix?mat+"@"+bucketSuffix:mat;
  (buckets[bk]=buckets[bk]||[]).push(geo);
  return geo;
}

function box(mat,x,y,z,w,h,d,o){
  o=o||{};if(!o.uv&&!o.nouv)o.uv=[Math.max(w,d)/4.2,Math.max(h,Math.min(w,d))/4.2];
  return kernel.put(mat,new kernel.THREE.BoxGeometry(w,h,d),x,y,z,o);
}

function rbox(mat,x,y,z,w,h,d,o){
  o=o||{};if(!o.uv&&!o.nouv)o.uv=[Math.max(w,d)/4.2,Math.max(h,1)/4.2];
  return kernel.put(mat,new kernel.THREE.RoundedBoxGeometry(w,h,d,1,Math.min(.06,Math.min(w,h,d)*.22)),x,y,z,o);
}

function cyl(mat,x,y,z,rt,rb,h,seg,o){
  o=o||{};if(!o.uv&&!o.nouv)o.uv=[Math.PI*2*Math.max(rt,rb)/4.2,h/4.2];
  return kernel.put(mat,new kernel.THREE.CylinderGeometry(rt,rb,h,seg||14),x,y,z,o);
}

function cone(mat,x,y,z,r,h,seg,o){return kernel.put(mat,new kernel.THREE.ConeGeometry(r,h,seg||14),x,y,z,o||{})}

function sph(mat,x,y,z,r,o){o=o||{};return kernel.put(mat,new kernel.THREE.SphereGeometry(r,o.seg||16,Math.max(8,(o.seg||16)*.7|0)),x,y,z,o)}

function torus(mat,x,y,z,r,t,o){return kernel.put(mat,new kernel.THREE.TorusGeometry(r,t,7,20,o&&o.arc),x,y,z,o||{})}

/* pitched roof prism: ridge along x */
function prismGeo(w,h,d){
  var x=w/2,z=d/2;
  var v=[[-x,0,-z],[x,0,-z],[x,0,z],[-x,0,z],[-x,h,0],[x,h,0]];
  var faces=[[0,5,1],[0,4,5],[3,2,5],[3,5,4],[0,3,4],[1,5,2],[0,1,2],[0,2,3]];
  var pos=[],uv=[];
  faces.forEach(function(f){f.forEach(function(i){pos.push(v[i][0],v[i][1],v[i][2]);
    uv.push((v[i][0]+x)/4.2,(v[i][1]+Math.abs(v[i][2]))/4.2);});});
  var g=new kernel.THREE.BufferGeometry();
  g.setAttribute("position",new kernel.THREE.Float32BufferAttribute(pos,3));
  g.setAttribute("uv",new kernel.THREE.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();return g;
}

function lathe(mat,x,y,z,pts,seg,o){
  var p=pts.map(function(a){return new kernel.THREE.Vector2(a[0],a[1])});
  return kernel.put(mat,new kernel.THREE.LatheGeometry(p,seg||16),x,y,z,o||{});
}

function setBucketSuffix(name){bucketSuffix=name||null;}
function flushBuckets(){
  Object.keys(buckets).forEach(function(k){
    var matName=k.split("@")[0], suffix=k.indexOf("@")>=0?k.slice(k.indexOf("@")+1):null;
    var geos=buckets[k].map(function(g){return g.index?g.toNonIndexed():g});
    geos.forEach(function(g){Object.keys(g.attributes).forEach(function(a){
      if(a!=="position"&&a!=="normal"&&a!=="uv")g.deleteAttribute(a);});
      if(!g.attributes.uv)g.setAttribute("uv",new kernel.THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count*2),2));});
    var merged=kernel.THREE.BufferGeometryUtils.mergeGeometries(geos,false);
    var mesh=new kernel.THREE.Mesh(merged,suffix?kernel.MAT[matName].clone():kernel.MAT[matName]);
    if(suffix){mesh.userData.fadeShell=suffix;mesh.userData.fadeMat=matName;(kernel.fadeShellMeshes=kernel.fadeShellMeshes||[]).push(mesh);}
    mesh.castShadow=true;mesh.receiveShadow=true;
    if(matName==="crystal"||matName==="lampGlow"||matName==="glass"||matName==="winLit")mesh.castShadow=false;
    kernel.scene.add(mesh);
  });
  buckets={};
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.put = put;
  kernel.box = box;
  kernel.rbox = rbox;
  kernel.cyl = cyl;
  kernel.cone = cone;
  kernel.sph = sph;
  kernel.torus = torus;
  kernel.prismGeo = prismGeo;
  kernel.lathe = lathe;
  kernel.flushBuckets = flushBuckets;
  kernel.setBucketSuffix = setBucketSuffix;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ============ static geometry collector (merged by material) ============ */
buckets = {};

kernel._m4 = new kernel.THREE.Matrix4();
kernel._q = new kernel.THREE.Quaternion();
kernel._e = new kernel.THREE.Euler();
}
