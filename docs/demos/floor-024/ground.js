import { level } from './land.js';
import { isleHelpers, isleSurface } from './isle-ground.js';

export function shoreRadius(a) {
  return 20.82 + .72*Math.cos(4*a-Math.PI) + .22*Math.sin(3*a) + .19*Math.cos(7*a);
}

function islandGeometry(T) {
  const positions = [0,.8,0], indices = [];
  for (const [spread,y] of [[0,.8],[.04,.42],[.1,-.55]]) {
    for (let i=0;i<128;i++) {
      const a = i*Math.PI/64;
      const r = shoreRadius(a) + spread*(22-shoreRadius(a))*10;
      positions.push(r*Math.cos(a),y,r*Math.sin(a));
    }
  }
  for (let i=0;i<128;i++) {
    const a = 1+i, b = 1+(i+1)%128;
    indices.push(0,b,a);
    for (const k of [0,128]) indices.push(a+k,b+k,b+k+128,a+k,b+k+128,a+k+128);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Flat tops and the uprights under their open sides, as one mesh. Every ring is convex.
// `plank` runs along and across the boards.
function deckGeometry(T, tops, sides, depth) {
  const position = [], plank = [];
  function face(points, [ox,oy], [ux,uy]) {
    for (let i=1;i<points.length-1;i++) {
      for (const [x,y,h] of [points[0],points[i],points[i+1]]) {
        position.push(x,h,-y);
        plank.push((x-ox)*ux+(y-oy)*uy,(y-oy)*ux-(x-ox)*uy);
      }
    }
  }
  for (const {ring,from,along} of tops) face(ring.map(([x,y]) => [x,y,level]),from,along);
  for (const {a,b,ux,uy} of sides) face([[...a,level-depth],[...b,level-depth],[...b,level],[...a,level]],a,[ux,uy]);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geo.setAttribute('plank',new T.Float32BufferAttribute(plank,2));
  geo.computeVertexNormals();
  return geo;
}

function topsOf({points,polygon}) {
  const heading = (a,b) => { const l = Math.hypot(b[0]-a[0],b[1]-a[1]); return [(b[0]-a[0])/l,(b[1]-a[1])/l]; };
  if (!points) return [{ring:polygon,from:polygon[0],along:heading(polygon[0],polygon[1])}];
  const last = polygon.length-1;
  return points.slice(1).map((b,i) => ({from:points[i],along:heading(points[i],b),
    ring:[polygon[i],polygon[i+1],polygon[last-i-1],polygon[last-i]]}));
}

const helpers = `
varying vec3 gWorld;
varying vec2 gPlank;
uniform float gRain;
float gHash(vec2 p) {
  // Repeat every 512 cells. Far from the plaza, rounding made neighbouring cells disagree on a shared corner.
  p=mod(p,512.);
  vec3 q = fract(p.xyx * .1031);
  q += dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float gNoise(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(gHash(i),gHash(i+vec2(1,0)),f.x),
             mix(gHash(i+vec2(0,1)),gHash(i+1.),f.x),f.y);
}
float gLine(float d,float width,float pixel) {
  return 1.-smoothstep(width,width+pixel,d);
}
`;

// Also wets the rocks of the duel island.
export const rain = {value:0};

// `isle` is the duel island's entry in mapData and only the kind of the same name needs it.
export function groundMaterial(T,kind,isle) {
  const mat = new T.MeshStandardMaterial();
  const point = ([x,y]) => `vec2(${x.toFixed(2)},${(-y).toFixed(2)})`;
  const boards = kind === 'quay' || kind === 'bridge';
  mat.userData.ground = true;
  mat.customProgramCacheKey = () => 'lake-ground-'+kind;
  mat.onBeforeCompile = shader => {
    shader.uniforms.gRain = rain;
    const plank = kind === 'bridge';
    shader.vertexShader = (plank ? 'attribute vec2 plank;\n' : '')+'varying vec3 gWorld;\nvarying vec2 gPlank;\n'
      +shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\ngWorld=(modelMatrix*vec4(transformed,1.)).xyz;\ngPlank='+(plank ? 'plank;' : 'gWorld.xz;'));
    shader.fragmentShader = helpers+(kind === 'isle' ? isleHelpers : '')+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=gWorld.xz;
      float px=max(.001,max(length(dFdx(p)),length(dFdy(p))));
      float lod=1.-smoothstep(.035,.24,px);
      float n=gNoise(p*1.6), grit=0., lift=0.;
      #if !PHONE_DETAIL
      grit=(gNoise(p*31.)-.5)*(1.-smoothstep(.007,.04,px));
      #endif
      vec2 tile=p/vec2(1.35,.72);
      float accent=0.;
      vec3 base=vec3(.37,.39,.37);
      float r=length(p-vec2(0,-4.5));
      ${kind==='plaza' ? `
        float row=floor(r/.69);
        float count=max(6.,6.*floor(row*.9+1.));
        tile=vec2((atan(p.y+4.5,p.x)/6.2831853+.5)*count,r/.69);
        accent=gLine(min(abs(r-3.46),abs(r-6.92)),.085,px);
        base=mix(vec3(.52,.53,.48),vec3(.09,.24,.23),accent);
      ` : ''}
      ${boards ? `
        tile=gPlank/vec2(.31,3.7);
        tile.y+=floor(tile.x)*.417;
        base=vec3(.32,.165,.078)*(1.+.24*(gNoise(gPlank*vec2(17.,.68))-.5)*lod);
      ` : ''}
      ${kind==='bridge' ? `
        // Every group of 12-20 m (3-5 rail bays) has its own shade of timber, and the boards darken where they meet the water.
        float bay=floor(gPlank.x/4.), group=floor((bay+floor(gHash(vec2(floor(bay/4.),3.))*2.))/4.);
        float shade=.62*mod(group,2.)+.38*gHash(vec2(group,11.));
        base*=.76+.46*shade;
        float rim=1.-smoothstep(.04,.26,1.3-abs(gPlank.y));
        base*=1.-(.35+.25*shade)*rim;
      ` : ''}
      ${kind==='quay' ? `
        // Boards alternate a lighter and a darker run, and a narrow wet band follows the edge over the water.
        base*=mod(floor(tile.x),2.)<1. ? .88 : 1.1;
        vec2 fromQuay=abs(p-vec2(-430.,0.));
        base*=1.-.42*(1.-smoothstep(.05,.45,7.-max(fromQuay.x,fromQuay.y)));
      ` : ''}
      if(${kind==='isle'||kind==='grass' ? 'gWorld.y<.795' : 'abs(normalize(cross(dFdx(gWorld),dFdy(gWorld))).y)<.5'}) {
        tile=vec2((p.x+p.y)/1.28,gWorld.y/.33);
        base*=.62;
      }
      
      ${boards ? '' : 'tile.x+=.5*mod(floor(tile.y),2.);'}
      vec2 edge=.5-abs(fract(tile)-.5);
      
      ${boards ? 'edge.y*=8.;' : ''}
      vec2 footprint=max(fwidth(tile),vec2(.001));
      vec2 width=vec2(.024);
      vec2 coverage=clamp((width+.5*footprint-edge)/footprint,0.,1.);
      coverage=min(coverage,2.*width/footprint);
      float joint=max(coverage.x,coverage.y)*lod;
      float stone=gHash(floor(tile))-.5;
      base*=1.+stone*.29*lod+.13*(n-.5)+.13*grit;
      base=mix(base,base*.28,joint);
      ${kind==='quay' ? `
        // Under the stall the boards and their seams sink into shade.
        vec2 stall=abs(p-vec2(-430.,-3.7));
        float under=1.-smoothstep(0.,.5,max(stall.x-2.6,stall.y-1.6));
        base*=1.-.25*under;
        base=mix(base,base*.12,joint*under);
      ` : ''}
      ${kind==='isle' ? `
        // The last boards of the walkway lie on the bank.
        vec2 bank=p-${point(isle.center)};
        if(bank.x<-18. && abs(bank.y)<2.1 && gWorld.y>.53) discard;
        ${isleSurface(isle)}
      ` : ''}
      ${kind==='grass' ? `
        if(gWorld.y>.795) { base=vec3(.14,.22,.075)*(.77+.39*n+.25*grit); joint=0.; }
      ` : ''}
      float wet=${{quay:'.27+.73*gRain',isle:'.5*gRain'}[kind] ?? 'gRain'};
      float pool=wet*smoothstep(.25,.75,gNoise(p*.72)+.18*joint);
      diffuseColor.rgb*=base*(1.-.32*wet-.14*pool);
      float grazing=pow(1.-clamp(normalize(cameraPosition-gWorld).y,0.,1.),3.);
      diffuseColor.rgb+=vec3(.09,.14,.17)*gRain*smoothstep(.36,.84,pool)*grazing;
      float relief=(.017*n+.002*grit-.009*joint)*(1.-pool)*lod+lift;
    `).replace('#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\nroughnessFactor=mix(.83+.09*n,.38-.28*pool,wet);')
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec3 gx=cross(dFdy(-vViewPosition),normal), gy=cross(normal,dFdx(-vViewPosition));
        float det=dot(dFdx(-vViewPosition),gx);
        normal=normalize(normal-sign(det)*(gx*dFdx(relief)+gy*dFdy(relief))/max(abs(det),.000001));
      `);
  };
  return mat;
}

export function makeGround(T,scene,land) {
  const isle = land.islands.find(i => i.ring);
  function add(geo,kind,x=0,y=0,z=0) {
    const mesh = new T.Mesh(geo,groundMaterial(T,kind,isle));
    mesh.position.set(x,y,z);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }
  add(new T.BoxGeometry(14,1,14),'quay',-430,.3);
  // Roads overlap the quays they start from and platforms overlap their road, so draw each over the last.
  [land.roads,land.stops].forEach((decks,i) => {
    for (const [surface,kind,depth] of [['stone','road',1],['boards','bridge',.28],['grass','grass',1.4]]) {
      const some = decks.filter(d => d.surface === surface);
      if (!some.length) continue;
      const material = add(deckGeometry(T,some.flatMap(topsOf),land.sides.filter(s => some.includes(s.deck)),depth),kind).material;
      material.polygonOffset = true;
      material.polygonOffsetFactor = material.polygonOffsetUnits = -1-i;
    }
  });
  add(islandGeometry(T),'isle',isle.center[0],0,-isle.center[1]).name = 'Isle ground';
  return wetness => { rain.value = Math.max(0,Math.min(1,wetness)); };
}
