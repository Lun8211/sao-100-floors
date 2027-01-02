// Draws the sunken old town while the player is near it. Where things stand comes from sunken-plan.js.
import * as T from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';
import { lightBed, setBed } from './lake-bed.js';
import { field, scenery, climbers, barriers, mirrors, bedArea, bedDepth, fromStreet, lanterns, pieces, random, slabs } from './sunken-plan.js';
import { seeThrough } from './see-through.js';
import { distant, shadowIndex } from './fewer.js';
import { onlySeen } from './only-seen.js';
import { later } from './files.js';

const loadAt = 400, dropAt = 450;   // metres
const [cx,cy] = field.center;

const lakeCode = `
uniform float uTime, uWind, uWet, uDay;
uniform sampler2D uAtlas, uRelief;
uniform vec3 uLamps[3];
varying vec3 vAt;
varying vec3 vUp;
float ruinHash(vec2 p) { p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
float ruinNoise(vec2 p) {
  vec2 i=floor(p), f=fract(p); f*=f*(3.-2.*f);
  return mix(mix(ruinHash(i),ruinHash(i+vec2(1,0)),f.x),mix(ruinHash(i+vec2(0,1)),ruinHash(i+1.),f.x),f.y);
}
// Light that the waves gather on the ground, and what the water swallows on the way.
vec3 underwater(vec3 c) {
  float depth=-vAt.y;
  if(depth<=0.) return c;
  vec2 p=vAt.xz*1.9, w=vec2(ruinNoise(p+uTime*.5),ruinNoise(p.yx+7.-uTime*.4));
  float a=abs(ruinNoise(p*1.2+w*1.7+uTime*.3)-.5), b=abs(ruinNoise(p*2.1-w*1.3-uTime*.35+20.)-.5);
  float web=pow(1.-min(1.,a*3.2),4.)+.6*pow(1.-min(1.,b*3.4),4.);
  c*=1.+uDay*max(vUp.y,0.)*smoothstep(0.,.12,depth)*exp(-depth*.9)*(web*vec3(1.5,1.35,1.)-.2);
  // Almost clear above the paving, green only where it is deep or seen across a long way of water.
  float way=depth*(1./max(.14,normalize(cameraPosition-vAt).y)-1.), deep=max(0.,depth-.4);
  return c*mix(vec3(1.),vec3(.88,.88,.82),min(1.,depth*3.))*exp(-way*vec3(.26,.11,.15)-deep*vec3(.95,.40,.50));
}
// Warm light of the three lanterns. Only the nearest also has a real light.
vec3 lantern(vec3 color, vec3 n) {
  float sum=0.;
  for(int i=0;i<3;i++) { vec3 l=uLamps[i]-vAt; float d=length(l); sum+=(.35+.65*max(0.,dot(n,l/d)))*pow(max(0.,1.-d/11.),2.)/(1.+.12*d*d); }
  return color*vec3(1.,.55,.22)*sum*(1.-uDay)*3.8;
}
// The low evening sun fills the air and the lake with warm light, also on the sides turned away from it.
vec3 bounce(vec3 sunColor, vec3 toSun) {
  float low=(1.-smoothstep(.10,.42,dot(toSun,(viewMatrix*vec4(0.,1.,0.,0.)).xyz)))*step(sunColor.b,sunColor.r);
  return mix(vec3(1.62,1.55,1.45),vec3(2.75,2.25,1.75),low);
}
// Slime up to the line of the last high water, then a dark damp edge.
vec3 tideline(vec3 c, inout float rough, float bare) {
  float patchy=ruinNoise(vec2(vAt.x+vAt.z,vAt.y*.6)*2.3)*.6+ruinNoise(vec2(vAt.x-vAt.z,vAt.y)*7.)*.4;
  float slime=smoothstep(.80,.25,vAt.y+(patchy-.5)*.7)*bare, damp=smoothstep(1.15,.15,vAt.y+(patchy-.5)*.5)*bare;
  c*=1.-.38*damp;
  // A pale crust of lime above it, where the water used to stand for long.
  c=mix(c,vec3(.42,.40,.34),.5*bare*smoothstep(.5,.2,abs(vUp.y))*smoothstep(.62,.72,patchy)*smoothstep(.4,.6,vAt.y)*smoothstep(1.2,.75,vAt.y));
  c=mix(c,c*.35+vec3(.14,.128,.028)*(.35+patchy),slime*mix(.25,.82,smoothstep(-.35,.05,vAt.y))*(1.-.5*max(vUp.y,0.)));
  rough=mix(rough,rough*.5,max(slime,damp*.6));
  return c;
}
`;
// Shaded sides get more than the sky alone gives, because the lake throws light back up.
const common = shader => {
  shader.vertexShader = shader.vertexShader.replace('#include <common>','#include <common>\nuniform float uTime, uWind;\nvarying vec3 vAt;\nvarying vec3 vUp;')
    .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nvUp=normalize(mat3(modelMatrix)*objectNormal);');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>','#include <common>\n'+lakeCode);
};

const rect = r => new T.Vector4(...r);

// Walls, roofs, boards and stones. Red is baked shade, green the tone of each stone, blue moss, alpha the wash of a house.
function dressPieces(material, uniforms, leaves) {
  const {tile,roof,stone} = material.userData.regions;
  material.vertexColors = true;
  material.side = leaves ? T.DoubleSide : T.FrontSide;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,uniforms,{uTile:{value:rect(tile)},uRoof:{value:rect(roof)},uStone:{value:rect(stone)}});
    common(shader);
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      ${leaves ? `float reach=color.a*(.012+.011*uWind);
      transformed.x+=reach*(sin(uTime*1.3+position.x*1.7+position.z)+.5*sin(uTime*2.9+position.z*3.1));
      transformed.z+=reach*(cos(uTime*1.1+position.z*1.9)+.5*sin(uTime*2.3+position.x*2.7));` : ''}
      vAt=(modelMatrix*vec4(transformed,1.)).xyz;`);
    shader.fragmentShader = shader.fragmentShader.replace('void main() {',`
      uniform vec4 uTile, uRoof, uStone;
      bool within(vec4 r) { vec2 p=(vMapUv-r.xy)/r.zw; return all(greaterThan(p,vec2(0.))) && all(lessThan(p,vec2(1.))); }
      void main() {`).replace('#include <color_fragment>',`
      float tone=vColor.g, rare=fract(tone*7.13), wetRim=0.;
      float grain=dot(diffuseColor.rgb,vec3(.3,.5,.2));
      diffuseColor.rgb*=.80+.40*tone;
      diffuseColor.rgb*=mix(vec3(1.05,1.,.93),vec3(.95,1.,1.04),rare);
      float big=ruinNoise(vec2(vAt.x+vAt.z*.7,vAt.y+vAt.z*.5)*.7);
      diffuseColor.rgb*=.86+.28*big;
      ${leaves ? 'diffuseColor.rgb*=mix(vec3(.82,.86,.7),vec3(1.16,1.08,.8),rare);' : `
      float mossy=1.;
      if(within(uTile) || within(uRoof)) {
        // Three ages of roof: bare and bleached, crusted with lichen, overgrown with moss.
        float age=floor(vColor.a*3.), bleached=float(age<.5), crusted=float(age>.5 && age<1.5);
        mossy=age>1.5 ? 1.9 : age>.5 ? .9 : .45;
        diffuseColor.rgb*=mix(vec3(.66,.69,.74),vec3(1.22,1.15,1.07),tone)*mix(vec3(1.),vec3(1.16,1.14,1.12),bleached);
        diffuseColor.rgb*=rare>.94 ? vec3(1.25,1.02,.82) : rare<.07 ? vec3(.55,.56,.6) : vec3(1.);
        vec2 slope=vAt.xz*1.25;
        float broad=ruinNoise(slope*.75+age*9.)*.6+ruinNoise(slope*2.3)*.4, fine=ruinNoise(slope*9.)*.55+ruinNoise(slope*23.)*.45;
        float crust=smoothstep(.0,.14,broad*.75+fine*.5-mix(.83,.60,crusted)+.04*bleached);
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.36,.33,.18),vec3(.43,.42,.35),ruinNoise(slope*1.7+4.))*(.6+.6*fine),crust*.72);
        float cover=smoothstep(.02,.2,broad*.5+ruinNoise(slope*1.1+20.)*.5+fine*.22-mix(.9,.62,float(age>1.5)));
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.085,.088,.018),vec3(.19,.175,.04),fine),cover*.85);
      } else if(within(uStone)) {
        // Replaced stones are paler, weathered ones brown.
        diffuseColor.rgb*=rare>.92 ? vec3(1.16,1.12,1.04) : rare<.08 ? vec3(.82,.75,.66) : vec3(1.);
        vec2 q=vec2(vAt.x-${cx}.,-vAt.z-${cy}.);
        // Spray keeps the rim of the platform dark.
        vec2 outer=vec2(11.,12.)-abs(q-vec2(0.,-1.)), notch=abs(q-vec2(8.,-1.))-vec2(3.,6.);
        float rim=min(min(outer.x,outer.y),max(notch.x,notch.y));
        wetRim=smoothstep(1.5,.1,rim+1.5*(ruinNoise(q*1.1)-.5)+.5*(ruinNoise(q*5.)-.5))*step(-.3,rim)*smoothstep(.4,.8,vUp.y)*step(1.2,vAt.y)*step(vAt.y,1.6);
        diffuseColor.rgb*=1.-.4*wetRim;
        mossy=vUp.y>.6 && vAt.y>1.2 && vAt.y<1.6 ? .72 : 1.;
      }
      diffuseColor.rgb*=mix(vec3(1.08,1.02,.92),vec3(.86,.92,.96),fract(vColor.a*3.7));
      float growth=smoothstep(.34,.72,vColor.b*mossy*(.55+.9*ruinNoise(vAt.xz*5.+vAt.y*4.))+(.22-grain)*.5);
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.058,.075,.020),vec3(.125,.128,.045),ruinNoise(vAt.xz*11.+vAt.y*9.))*(.6+2.2*grain),growth*.82);`}
      diffuseColor.rgb*=mix(1.,vColor.r,.80);
    `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      diffuseColor.rgb=tideline(diffuseColor.rgb,roughnessFactor,${leaves ? '.25' : '1.'});
      float rain=max(wetRim*.8,uWet*step(0.,vAt.y)*(.45+.55*max(vUp.y,0.)));
      diffuseColor.rgb*=1.-.34*rain*(1.-wetRim);
      roughnessFactor=mix(roughnessFactor,max(.16,roughnessFactor*.36),rain);
    `).replace('#include <lights_fragment_end>','#include <lights_fragment_end>\nreflectedLight.indirectDiffuse*=bounce(directionalLights[0].color,directionalLights[0].direction);')
      .replace('#include <opaque_fragment>','outgoingLight+=lantern(diffuseColor.rgb,vUp);\noutgoingLight=underwater(outgoingLight);\n#include <opaque_fragment>');
  };
  return material;
}

// The lake bed repeats two patches of the shared picture: cobbles on the streets, silt around them.
function bedMaterial(source, uniforms) {
  const material = new T.MeshStandardMaterial({roughness:.8});
  const {cobble,silt} = source.userData.regions;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,uniforms,{uCobble:{value:rect(cobble)},uSilt:{value:rect(silt)},uAtlas:{value:source.map},uRelief:{value:source.normalMap},uHeight:{value:source.roughnessMap}});
    common(shader);
    shader.vertexShader = shader.vertexShader.replace('#include <common>','#include <common>\nattribute float away;\nvarying float vAway;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvAway=away;\nvAt=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform vec4 uCobble, uSilt;
      uniform sampler2D uHeight;
      varying float vAway;
      vec4 repeated(sampler2D picture, vec4 patch_, vec2 p) {
        vec2 inner=clamp(fract(p),.004,.996);
        return textureGrad(picture,patch_.xy+inner*patch_.zw,dFdx(p)*patch_.zw,dFdy(p)*patch_.zw);
      }`)
      .replace('#include <map_fragment>',`
        vec2 lay=vAt.xz;
        float ragged=ruinNoise(lay*1.1)*.6+ruinNoise(lay*3.7)*.4;
        // Silt climbs from the edge of the street and over low places: first the joints, then the low stones, the high ones last.
        float silted=smoothstep(-1.9,.9,vAway+(ruinNoise(lay*.55)-.5)*2.2+(ragged-.5)*.7);
        silted=max(silted,.62*smoothstep(.52,.80,ruinNoise(lay*.36+3.)*.7+ragged*.3));
        float mud=smoothstep(-.05,.09,silted*1.2-.06-repeated(uHeight,uCobble,lay/3.).r);
        vec3 paved=repeated(uAtlas,uCobble,lay/3.).rgb, soft=repeated(uAtlas,uSilt,lay/2.).rgb;
        diffuseColor.rgb=mix(paved,soft,mud)*(.78+.44*ruinNoise(lay*.5));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.062,.060,.024)*(.6+ragged),smoothstep(.55,.9,ruinNoise(lay*.9+11.))*.4);
      `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec3 bump=mix(repeated(uRelief,uCobble,lay/3.).xyz,repeated(uRelief,uSilt,lay/2.).xyz,mud)*2.-1.;
        normal=normalize(mat3(viewMatrix)*normalize(vec3(bump.x,bump.z,-bump.y)+vec3(vUp.x,0.,vUp.z)));
      `).replace('#include <lights_fragment_end>','#include <lights_fragment_end>\nreflectedLight.indirectDiffuse*=bounce(directionalLights[0].color,directionalLights[0].direction)*vec3(1.22,1.1,.95);')
      .replace('#include <opaque_fragment>','outgoingLight+=lantern(diffuseColor.rgb,vUp);\noutgoingLight=underwater(outgoingLight);\n#include <opaque_fragment>');
  };
  return material;
}

// ---------- geometry ----------

// Pieces that dissolve before the camera. The fourth number of the normal marks them.
const slim = new Set(['Post','Knot','Rope','Pile','Weed','Sprig']);
// So do the wide eaves over the plank way: who walks below them has the camera close under or over the tiles.
const eaves = (piece, {y,z}) => piece.startsWith('HouseB') && y > 3 && z > 3.3;

// Copies placed pieces into one geometry with small attributes.
function merge(kit, items, ranges) {
  const sources = items.map(({piece}) => kit[piece]);
  const points = sources.reduce((sum,s) => sum+s.position.count,0), corners = sources.reduce((sum,s) => sum+s.index.count,0);
  const position = new Float32Array(points*3), normal = new Int8Array(points*4), uv = new Uint16Array(points*2), color = new Uint8Array(points*4), index = new Uint32Array(corners);
  const spot = new T.Object3D(), tilt = new T.Quaternion(), p = new T.Vector3(), normals = new T.Matrix3(), axis = {z:new T.Vector3(0,0,1),x:new T.Vector3(1,0,0),y:new T.Vector3(0,1,0)};
  let v = 0, k = 0;
  items.forEach(({piece,at:[x,y,h],turn,scale = [1,1,1],lean = 0,tip = 0,tilt:fallen = 0,tone,under,rise = 0},n) => {
    const s = sources[n], sway = piece === 'Weed' ? -1 : piece === 'Sprig' ? 1 : 0;
    spot.position.set(x,h,-y);
    spot.scale.set(scale[0],scale[2],scale[1]);
    spot.quaternion.setFromAxisAngle(axis.y,turn).multiply(tilt.setFromAxisAngle(axis.z,-tip)).multiply(tilt.setFromAxisAngle(axis.x,lean+fallen));
    spot.updateMatrix();
    normals.getNormalMatrix(spot.matrix);
    if (ranges) ranges.push({...items[n].range,from:k,to:k+s.index.count});
    for (let i=0;i<s.index.count;i++) index[k++] = v+s.index.getX(i);
    for (let i=0;i<s.position.count;i++,v++) {
      p.fromBufferAttribute(s.position,i).applyMatrix4(s.matrix);
      const local = p.y, thin = slim.has(piece) || eaves(piece,p);
      p.y += rise*p.x/2;
      p.applyMatrix4(spot.matrix).toArray(position,v*3);
      p.fromBufferAttribute(s.normal,i).applyMatrix3(normals).normalize();
      normal.set([p.x*127,p.y*127,p.z*127,127*thin],v*4);
      uv.set([s.uv.array[i*2],s.uv.array[i*2+1]],v*2);
      const c = i*4, own = s.color.array;
      color.set([own[c],(own[c+1]+(tone ?? 0)*64+(scale[0] !== 1 ? random(n,40)*90 : 0))%256,own[c+2],
        sway ? Math.min(255,255*Math.min(1,Math.abs(local)/(sway < 0 ? 1.5 : .6))*(under ? .8 : 1)) : (tone ?? .5)*255],v*4);
    }
  });
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(position,3));
  const directions = new T.InterleavedBuffer(normal,4);
  geometry.setAttribute('normal',new T.InterleavedBufferAttribute(directions,3,0,true));
  geometry.setAttribute('thin',new T.InterleavedBufferAttribute(directions,1,3,true));
  geometry.setAttribute('uv',new T.BufferAttribute(uv,2,true));
  geometry.setAttribute('color',new T.BufferAttribute(color,4,true));
  geometry.setIndex(new T.BufferAttribute(index,1));
  return geometry;
}

// Nothing but a shape, in the form of a piece of the kit.
function plainPiece(position, index, matrix = new T.Matrix4()) {
  const none = size => new T.BufferAttribute(new Uint8Array(position.count*size),size);
  return {position,normal:none(3),uv:none(2),color:none(4),index,matrix};
}

// A heap wrapped in a few flat faces: the hull of the points that stick out furthest, drawn in a little.
function wrapped({position,matrix}) {
  const points = Array.from({length:position.count},(_,i) => new T.Vector3().fromBufferAttribute(position,i)), middle = new T.Vector3();
  for (const p of points) middle.addScaledVector(p,1/points.length);
  const out = new Set(Array.from({length:24},(_,i) => {
    const up = 1-(2*i+1)/24, way = new T.Vector3(Math.sqrt(1-up*up)*Math.cos(i*2.4),up,Math.sqrt(1-up*up)*Math.sin(i*2.4));
    return points.reduce((a,b) => b.dot(way) > a.dot(way) ? b : a);
  }));
  const {attributes} = new ConvexGeometry([...out].map(p => p.clone().lerp(middle,.12)));
  return plainPiece(attributes.position,new T.BufferAttribute(Uint16Array.from({length:attributes.position.count},(_,i) => i),1),matrix);
}

// A closed slab.
function slabPiece({ring,tops,deep}) {
  const corners = ring.map(([x,y],i) => new T.Vector3(x,y,tops[i])), n = ring.length, position = [], index = [];
  if (T.ShapeUtils.isClockWise(corners)) corners.reverse();
  for (const drop of [0,deep]) for (const {x,y,z} of corners) position.push(x,z-drop,-y);
  for (const [a,b,c] of T.ShapeUtils.triangulateShape(corners,[])) index.push(a,b,c,a+n,c+n,b+n);
  for (let i=0;i<n;i++) { const j = (i+1)%n; index.push(i,i+n,j+n,i,j+n,j); }
  return plainPiece(new T.Float32BufferAttribute(position,3),new T.BufferAttribute(new Uint16Array(index),1));
}

function bedGeometry(step = 1.5) {
  const {u:[u0,u1],v:[v0,v1]} = bedArea, across = (u1-u0)/step+1, rows = (v1-v0)/step, position = [], away = [], index = [];
  for (let j=0;j<=rows;j++) for (let i=0;i<across;i++) {
    const x = cx+u0+i*step, y = cy+v0+j*step;
    // The outermost points lie far out, so that no view through shallow water ends beside the bed.
    const wide = [i === 0 ? -80 : i === across-1 ? 80 : 0,j === 0 ? -80 : j === rows ? 80 : 0];
    position.push(x+wide[0],-bedDepth(x,y),-y-wide[1]);
    away.push(fromStreet(x,y));
  }
  for (let j=0;j<rows;j++) for (let i=0;i<across-1;i++) {
    const a = j*across+i;
    index.push(a,a+1,a+across+1,a,a+across+1,a+across);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geometry.setAttribute('away',new T.Float32BufferAttribute(away,1));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// Depth and the way to the nearest wall for the water, two texels to the metre.
function bedTexture() {
  const {u:[u0,u1],v:[v0,v1]} = bedArea, w = (u1-u0)*2, h = (v1-v0)*2, data = new Uint16Array(w*h*2), half = T.DataUtils.toHalfFloat;
  for (let j=0;j<h;j++) for (let i=0;i<w;i++) {
    // Rows run along +z, against map y.
    const u = u0+(i+.5)/2, v = v1-(j+.5)/2, n = (j*w+i)*2;
    data[n] = half(bedDepth(cx+u,cy+v));
    data[n+1] = half(Math.max(0,Math.min(8,pieces.clearance(u,v),pieces.fromPlatform(u,v))));
  }
  const texture = new T.DataTexture(data,w,h,T.RGFormat,T.HalfFloatType);
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return {texture,area:[cx+u0,-(cy+v1),u1-u0,v1-v0]};
}

// Upright boxes, ridged roofs, the platform, the stairs and the plank ways keep the camera out.
function barrierMesh() {
  const position = [];
  for (const {at:[x,y],half:[w,d],turn,foot,top,ridge} of barriers) {
    const c = Math.cos(turn), s = Math.sin(turn), at = (a,b,h) => [x+a*c-b*s,h,-(y+a*s+b*c)];
    const low = [[-w,-d],[w,-d],[w,d],[-w,d]].map(p => at(...p,foot)), high = ridge ? [at(-w,0,top),at(w,0,top),at(w,0,top),at(-w,0,top)] : [[-w,-d],[w,-d],[w,d],[-w,d]].map(p => at(...p,top));
    const quad = (a,b,e,f) => position.push(...a,...b,...e,...a,...e,...f);
    for (let i=0;i<4;i++) quad(low[i],low[(i+1)%4],high[(i+1)%4],high[i]);
    quad(...high);
    if (foot > -1) quad(...low);
  }
  for (const {position:p,index} of slabs.map(s => slabPiece({...s,deep:Math.max(s.deep,.45)}))) for (const i of index.array) position.push(p.getX(i),p.getY(i),p.getZ(i));
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
  const mesh = new T.Mesh(geometry,new T.MeshBasicMaterial({side:T.DoubleSide}));
  mesh.visible = false;
  return mesh;
}

// ---------- the place in the scene ----------

// What is large enough to change on its own, what is not drawn from afar, what throws a shadow of its own outline, and how far apart the
// points of the light copies lie, in metres.
const own = new Set(['Tower','Bell','Steps']), gone = new Set(['Knot','Brace','Slabs']), uprights = new Set(['Post','Rope','Pile']);
const coarse = {Plank0:.09,Plank1:.09,Plank2:.09,Bank0:.15,Bank1:.15,Bank2:.15,Rubble0:.35,Rubble1:.35,Post:.12,Rope:.1,Bell:.3};
const coarser = {Pile:.15,Joist:.12};   // on phones only

export function createSunken(scene, sun = null) {
  const uniforms = {uTime:{value:0},uWind:{value:6},uWet:{value:0},uDay:{value:1},uLamps:{value:lanterns.map(([x,y,h]) => new T.Vector3(x,h,-y))}};
  const barrier = barrierMesh();
  scene.add(barrier);
  let town = null, loading = null, phone = false, before = false, kept = false;

  async function load() {
    const simple = phone, old = before, model = (await getSmartGltfLoader().loadAsync(simple ? './sunken_low.glb' : './sunken.glb')).scene, kit = {};
    model.traverse(o => {
      if (!o.isMesh) return;
      o.updateMatrix();
      const {position,normal,uv,color} = o.geometry.attributes;
      kit[o.name] = {position,normal,uv,color,index:o.geometry.index,matrix:o.matrix,material:o.material,ledges:o.userData.ledges};
    });
    const solid = seeThrough(dressPieces(kit.Tower.material,uniforms,false),true), leaves = seeThrough(dressPieces(kit.Weed.material,uniforms,true),true);
    for (const texture of [solid.map,leaves.map]) texture.anisotropy = 8;
    const group = Object.assign(new T.Group(),{name:'Sunken town'}), plan = scenery(simple), {fixed,green,near,same,far} = plan;
    const heaps = ['Rubble0','Rubble1','Bell'];
    slabs.forEach((slab,i) => { kit['Slab'+i] = slabPiece(slab); });
    for (const name of heaps) kit[name+'-hull'] = wrapped(kit[name]);
    const pictures = [solid.map,solid.normalMap,solid.roughnessMap];
    if (old) {
      const {assemble} = await import('./sunken-before.js'), {floor,cast} = assemble({kit,plan,group,simple,solid,leaves,bedMaterial:bedMaterial(solid,uniforms),slabs,center:[cx,cy],merge,wrapped,plainPiece,climbers,bedGeometry}), {texture,area} = bedTexture();
      return {group,cast,texture,area,simple,old,resources:[texture,solid,leaves,floor,...pictures]};
    }
    // Lighter copies for the distance and for the shadow, made of joined points this many metres apart.
    const joined = (name, apart) => {
      const {position,normal,uv,color,index,matrix} = kit[name], geometry = Object.assign(new T.BufferGeometry(),{index});
      Object.entries({position,normal,uv,color}).forEach(([key,a]) => geometry.setAttribute(key,a));
      return {geometry,matrix,apart:apart/matrix.getMaxScaleOnAxis()};
    };
    const plain = (name, apart) => { const {geometry,matrix,apart:own} = joined(name,apart); return plainPiece(geometry.attributes.position,shadowIndex(T,geometry,own),matrix); };
    const lighter = (name, apart) => { const {geometry,matrix,apart:own} = joined(name,apart), {attributes,index} = distant(T,geometry,own); return {...attributes,index,matrix}; };
    kit['Tower-hull'] = plain('Tower-far',.25);
    for (const [name,apart] of Object.entries(simple ? {...coarse,...coarser} : coarse)) if (kit[name]) kit[name+'-light'] = lighter(name,apart);
    for (const name of ['Post','Rope','Pile']) kit[name+'-hull'] = plain(name,.12);
    // Small things in one square of six metres change together; a large one by its own middle.
    const square = ([x,y]) => [6*Math.round(x/6),1,-6*Math.round(y/6)];
    const tiers = (items, far, limit) => items.flatMap(o => {
      const hub = square(o.middle ?? o.at), light = far(o);
      return [{...o,range:{hub,furthest:light === o ? Infinity : limit}},...light && light !== o ? [{...o,...light,range:{hub,nearest:limit}}] : []];
    });
    const place = ({piece}) => kit[piece+'-light'] ? {piece:piece+'-light'} : null;
    // Of the paving, first the sides of the joints go, then the worn rims of the stones; what is walked on stays.
    const paved = o => o.piece.startsWith('Paving'), fades = simple ? [[.3,10],[.9,16]] : [[.3,30],[.9,45]];
    const seen = [...fixed.filter(paved).map(o => ({...o,range:{hub:[0,0,0],fades}})),
      ...tiers(fixed.filter(o => !own.has(o.piece) && !paved(o)),o => gone.has(o.piece) ? null : place(o) ?? o,simple ? 11 : 16),
      ...tiers(fixed.filter(o => own.has(o.piece)),o => place(o) ?? (kit[o.piece+'-far'] ? {piece:o.piece+'-far'} : o),simple ? 14 : 30),
      ...tiers(near,(o) => ({piece:o.piece+'-far'}),34),...(simple ? same : []).map(o => ({...o,range:{hub:square(o.at)}})),
      ...far.map(o => ({...o,range:{hub:square(o.at)}}))];
    const casting = simple ? [] : [{piece:'Tower-hull',at:[cx,cy,0],turn:0},...same,...fixed.filter(o => heaps.includes(o.piece) || uprights.has(o.piece)).map(o => ({...o,piece:o.piece+'-hull'})),
      ...slabs.map((_,i) => ({piece:'Slab'+i,at:[0,0,0],turn:0}))].map(o => ({...o,range:{hub:[0,0,0],shade:true}}));
    // A phone's processor would rather draw some more than choose at every few degrees of a turn.
    const margins = simple ? {step:.4,turn:.25} : {};
    const walls = [], growing = [], one = onlySeen(T,merge(kit,[...seen,...casting],walls),solid,walls,{sun,...margins});
    const cast = on => { if (one.mesh.castShadow !== on) { one.mesh.castShadow = on; one.again(); } };
    const herbs = [...green,...climbers(kit[simple ? 'Tower-far' : 'Tower'].ledges)].map(o => ({...o,range:{hub:square(o.at),furthest:o.piece === 'Sprig' ? simple ? 14 : 26 : simple ? 45 : Infinity}}));
    const two = onlySeen(T,merge(kit,herbs,growing),leaves,growing,{twoSided:true,size:6,...margins});
    for (const {group:part} of [one,two]) { part.userData.shows = () => true; group.add(part); }
    const ground = bedGeometry(simple ? 2.25 : 1.5), {group:bed,mesh:floor} = onlySeen(T,ground,bedMaterial(solid,uniforms),[{from:0,to:ground.index.count,hub:[0,0,0]}],{size:9,...margins});
    bed.userData.shows = ({x,z}) => Math.hypot(x-cx,z+cy) < 160;
    group.add(bed);
    const {texture,area} = bedTexture();
    return {group,cast,texture,area,simple,old,resources:[texture,solid,leaves,floor.material,...pictures]};
  }
  function drop() {
    scene.remove(town.group);
    setBed();
    town.group.traverse(o => o.geometry?.dispose());
    for (const resource of town.resources) resource.dispose();
    town = null;
  }
  let resting = false; // after a failure the next try of its own accord waits half a minute; a trip tries at once
  // For a trip to `id`: settles when the place can be shown.
  function prepare(id = field.id) {
    if (id !== field.id) return null;
    kept = true;
    if (town) return null;
    loading ??= load().then(made => {
      town = made;
      scene.add(town.group);
      setBed(town.texture,town.area,mirrors,lanterns);
    }).finally(() => { loading = null; });
    return loading;
  }
  return {
    barrier, prepare,
    get loaded() { return Boolean(town); },
    /** Whether one stands in the old town, where the camera keeps the hero in view before a wall also without a fight. */
    around:({x,z}) => field.on(x,-z),
    /** For a comparison: the town as it was before it drew only what is seen. */
    get before() { return before; },
    set before(on) { before = on; },
    update(player, level, {time,wind,wet,day}) {
      const away = Math.hypot(player.x-cx,player.z+cy);
      phone = level !== 'laptop';
      if (!town && !loading && !resting && away < loadAt) prepare().catch(error => { console.error('沉沒舊城載入失敗',error); resting = true; later(() => { resting = false; }); });
      // A trip asks for the place while the player is still far away; it is kept until he has arrived.
      if (away < loadAt) kept = false;
      if (!town) return;
      if (away > dropAt && !kept || town.simple !== phone || town.old !== before) return drop();
      uniforms.uTime.value = time;
      uniforms.uWind.value = wind;
      uniforms.uWet.value = wet;
      uniforms.uDay.value = day;
      lightBed(1-day);
      for (const part of town.group.children) part.visible = part.userData.shows(player);
      town.cast(!phone && away < 60);
    }
  };
}
