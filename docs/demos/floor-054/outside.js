// ai_assisted: true · human_reviewed: true
// 月桂城、星降湖、雲崖花徑與王冠迴廊入口。單位為公尺，向北為 -Z。使用 F001 的 Poly Haven CC0 貼圖。
import * as T from 'three';
import {LAKE_TURN,lanternPavilion} from './lake-landmarks.js';
import {innFront} from './inn-front.js';
import {petalHeight,flowerSlope} from './petal-run.js';
import {gardenVerge} from './garden-verge.js';
import {cliffSigns,vergeRoot} from './cliff-signs.js';
import {meadow,windAt} from './flowers.js';
import {createLinen} from './linen-rail.js';
import {laurelGarden} from './laurel-garden.js';
import {flowerCart,flowerSign} from './flower-cart.js';
import {floristHouse} from './florist-house.js';
import {southGate} from './south-gate.js';
import {southWings} from './south-wings.js';
import {northGateDetails} from './north-gate.js';
import {marketFront,stallDisplay} from './market-fronts.js';
import {shutFront} from './shut-fronts.js';
import {stallTimber} from './stall-frame.js';
import {lakeApproach} from './signpost.js';
import {createWaterMaterial} from '../../shared/water/water-material.js';
import {fillDepth} from '../../shared/water/water-core.js';
import {makeWhale,skin,sail} from './ball-sky.js';

const TAU = 2 * Math.PI;
const stone = 0xb6aca0, cream = 0xffe9be, dark = 0x473536, bronze = 0xc59152;
const oak = 0x986245, iron = 0x3b5058, teal = 0x27737b, red = 0xbb5141;
const vector = (x,y,z) => new T.Vector3(x,y,z);
const up = vector(0,1,0);

// Seamless, multi-scale moss and dry grass between the gardens.
function groundCover() {
  let seed=557;
  function noise() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  const size=256, data=new Uint8Array(4*size*size);
  const values=new Float32Array(size*size);
  for(const n of [4,8,16,32,64,128]) {
    const grid=Float32Array.from({length:n*n},noise);
    const at=(x,y)=>grid[x%n+n*(y%n)]-.5;
    for(let j=0;j<size;j++) for(let i=0;i<size;i++) {
      const x=i*n/size, y=j*n/size, a=Math.floor(x), b=Math.floor(y);
      const f=x-a,g=y-b;
      const top=at(a,b)*(1-f)+at(a+1,b)*f;
      const bottom=at(a,b+1)*(1-f)+at(a+1,b+1)*f;
      values[i+j*size]+=(top*(1-g)+bottom*g)*Math.pow(4/n,.34);
    }
  }
  for(let i=0;i<values.length;i++) {
    const moss=T.MathUtils.clamp(.5+values[i]*.87,0,1);
    const shade=noise()*30-15;
    data[4*i]=180-98*moss+shade;
    data[4*i+1]=163-45*moss+shade;
    data[4*i+2]=82-36*moss+shade;
    data[4*i+3]=255;
  }
  const map=new T.DataTexture(data,size,size);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.anisotropy=4;
  map.colorSpace=T.SRGBColorSpace;
  map.needsUpdate=true;
  return new T.MeshLambertMaterial({map,vertexColors:true});
}

// 布旗沿經線折起，緯線保留稀疏的縫線。鯨尾與北門的徽記共用輪廓。
function whalePennon() {
  const cloth=document.createElement('canvas');
  cloth.width=256;cloth.height=512;
  const c=cloth.getContext('2d');
  const velvet=c.createLinearGradient(0,0,256,0);
  for(const [stop,col] of [[0,'#194469'],[.17,'#14658b'],[.32,'#103450'],[.58,'#236988'],[.78,'#164569'],[1,'#192d4b']])velvet.addColorStop(stop,col);
  c.fillStyle=velvet;
  c.fillRect(0,0,256,512);
  c.fillStyle='#fecc6b';
  c.strokeStyle='#f8cb69';
  c.lineJoin='round';
  for(const [x,y,w] of [[5,4,8],[17,15,2],[23,21,1]]){
    c.lineWidth=w;
    c.beginPath();c.moveTo(x,512-y);c.lineTo(x,12+y);
    c.lineTo(256-x,12+y);c.lineTo(256-x,512-y);
    c.lineTo(128,438-y);c.closePath();c.stroke();
  }
  c.translate(128,219);
  for(const side of [-1,1]){
    c.save();c.scale(side,1);
    c.lineWidth=3.4;
    c.beginPath();c.moveTo(0,-133);c.bezierCurveTo(12,-67,95,-100,95,-4);
    c.bezierCurveTo(95,80,16,72,0,146);c.stroke();
    c.fillStyle='#ffde81';
    c.beginPath();c.moveTo(0,-7);c.quadraticCurveTo(15,-36,79,-32);
    c.bezierCurveTo(56,2,25,-13,0,57);c.fill();
    c.lineWidth=2;
    c.beginPath();c.moveTo(2,75);c.quadraticCurveTo(28,36,68,33);c.stroke();
    for(let j=0;j<7;j++){
      c.beginPath();c.ellipse(9+9*j,60-5.9*j,10,2.9,-1+j*.083,0,Math.PI*2);c.fill();
    }
    for(const [y,r] of [[-53,10],[-136,14],[150,13],[166,5]]){
      c.beginPath();c.moveTo(0,y-r*1.44);c.lineTo(.3*r,y-.31*r);
      c.lineTo(r*1.2,y);c.lineTo(.3*r,y+.31*r);c.lineTo(0,y+r*1.44);c.fill();
    }
    c.restore();
  }
  c.resetTransform();
  c.fillStyle='rgba(0,0,0,.08)';
  for(let i=0;i<512;i+=3)c.fillRect(0,i,256,1);
  const map=new T.CanvasTexture(cloth);
  map.colorSpace=T.SRGBColorSpace; map.anisotropy=4;
  return new T.MeshStandardMaterial({map,side:T.DoubleSide,vertexColors:true,roughness:.83});
}

function surfaceMaterials() {
  const loader = new T.TextureLoader();
  const pbr = (id, scale, strength) => {
    function tile(type) {
      const path = new URL('../floor-001/textures/pbr/' + id + '_' + type + '.webp', import.meta.url);
      const texture = loader.load(path.href);
      texture.wrapS = texture.wrapT = T.RepeatWrapping;
      texture.anisotropy = 4;
      texture.colorSpace = type === 'diff' ? T.SRGBColorSpace : T.NoColorSpace;
      return texture;
    }
    // The photographed tiles carry a strong red cast. Keep the luminance pattern
    // and use the masonry, stain and glaze colours of this street.
    const material = new T.MeshStandardMaterial({
      vertexColors:true, map:tile('diff'), normalMap:tile('nor'), roughnessMap:tile('rough'),
      roughness:id==='cobble'?.81:.95, normalScale:new T.Vector2(strength,strength), side:T.DoubleSide
    });
    material.onBeforeCompile = shader => {
      const pat = 'vec3 pat = texture2D(map, vMapUv).rgb; float lum = dot(pat, vec3(.26,.59,.15));';
      const read = id==='cobble' ? `
        // Larger, rotated stains keep the joints readable without repeating a grid of highlights.
        float stain=texture2D(map,mat2(.27,.19,-.19,.27)*vMapUv+.34).g;
        vec3 worn=mix(vec3(lum),pat,.12);
        diffuseColor.rgb *= clamp(worn*4.25+.075,.105,1.24)*clamp(.79+stain*1.1,.78,1.15);
      ` : 'diffuseColor.rgb *= clamp(lum * '+scale.toFixed(2)+' + .15, .18, 1.35);';
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',pat+read);
    };
    material.customProgramCacheKey = () => 'laurel-' + id;
    return material;
  };
  const standard = options => new T.MeshStandardMaterial({
    side:T.DoubleSide, vertexColors:true, roughness:0.84, ...options
  });
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d'), g = ctx.createRadialGradient(32,32,1,32,32,32);
  g.addColorStop(0,'rgba(40,22,24,.72)');
  g.addColorStop(.42,'rgba(40,22,24,.48)');
  g.addColorStop(1,'rgba(40,22,24,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0,0,64,64);
  const shade = new T.CanvasTexture(c);
  shade.colorSpace = T.SRGBColorSpace;
  // A soft leaf penumbra stays on the pavement when directional shadows are disabled.
  const leafMask=document.createElement('canvas');
  leafMask.width=leafMask.height=256;
  const brush=leafMask.getContext('2d');
  let state=5417;
  const random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
  brush.fillStyle='rgba(20,28,52,.13)';

  for(let i=0;i<1170;i++){
    const a=random()*Math.PI*2, r=Math.pow(random(),.64)*109;
    brush.beginPath();
    brush.ellipse(128+r*Math.cos(a),128+r*Math.sin(a),9+random()*6,3+random()*3,a+random()*3,0,Math.PI*2);
    brush.fill();
  }
  const softened=document.createElement('canvas');
  softened.width=softened.height=256;
  const layer=softened.getContext('2d');
  layer.filter='blur(1.6px)';
  layer.drawImage(leafMask,0,0);
  const dapple=new T.CanvasTexture(softened);
  dapple.colorSpace=T.SRGBColorSpace;
  return {
    banner:whalePennon(),
    canopy:new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}),
    shade:new T.MeshBasicMaterial({map:dapple,transparent:true,opacity:.67,depthWrite:false,side:T.DoubleSide,forceSinglePass:true}),
    stone:pbr('castle_stone',3.4,.93), street:pbr('cobble',4.6,1.12),
    wall:pbr('plaster',2.23,.73), wood:pbr('oak_wood',10,.59), roof:pbr('roof',9,.95),
    moss:groundCover(),
    iron:standard({metalness:.35, roughness:.49}), paint:standard({}), linen:standard({}),
    leaf:new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}),
    glow:new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}),
    ao:new T.MeshBasicMaterial({map:shade,transparent:true,forceSinglePass:true,depthWrite:false,side:T.DoubleSide})
  };
}

// Bake colours, texture coordinates and transforms into a single buffer per surface.
// Festival ribbons keep a small vertex list for wind, separate from the architecture.
function bake(group) {
  const mats = surfaceMaterials();
  const buffers = {}, animated = {linen:[],banner:[]};
  const cube = new T.BoxGeometry(), round = new T.CylinderGeometry(.5,.5,1,10);
  const cap = new T.CylinderGeometry(.33,.5,1,10), cone = new T.ConeGeometry(.5,1,12);
  const point = new T.Vector3(), normal = new T.Vector3(), mat4 = new T.Matrix4();
  const norm3 = new T.Matrix3(), scale = new T.Vector3(), rot = new T.Quaternion();
  const euler = new T.Euler(), tint = new T.Color();
  const sizes = {street:3.25,stone:2.8,wall:3,roof:2.8,wood:1.7};
  function batch(type) {
    return buffers[type] ||= {positions:[],colors:[],normals:[],uvs:[],indices:[]};
  }
  function emit(b,p,n,u,v,f) {
    b.positions.push(p.x,p.y,p.z);
    b.normals.push(n.x,n.y,n.z);
    b.uvs.push(u,v);
    b.colors.push(tint.r*f,tint.g*f,tint.b*f);
  }
  function shape(geo,type,color,x,y,z,w,h,d,rotation) {
    const b = batch(type), first = b.positions.length/3, size = sizes[type] || 1;
    const {position, normal:n, uv} = geo.attributes;
    mat4.compose(point.set(x,y,z),rotation,scale.set(w,h,d));
    norm3.getNormalMatrix(mat4);
    tint.set(color);
    for(let i=0;i<position.count;i++) {
      point.fromBufferAttribute(position,i).applyMatrix4(mat4);
      normal.fromBufferAttribute(n,i);
      const sx = Math.abs(normal.x)>.9 ? d : w, sy = Math.abs(normal.y)>.9 ? d : h;
      normal.applyNormalMatrix(norm3);
      const f = .76+.24*T.MathUtils.clamp(point.y/.9,0,1);
      emit(b,point,normal,uv.getX(i)*sx/size,uv.getY(i)*sy/size,f);
    }
    for(const i of geo.index.array) b.indices.push(first+i);
  }
  function box(type,color,x,y,z,w,h,d,rx=0,ry=0,rz=0) {
    shape(cube,type,color,x,y,z,w,h,d,rot.setFromEuler(euler.set(rx,ry,rz,'YXZ')));
  }
  function drum(type,color,x,y,z,diam,h,style='round',rx=0) {
    shape(style==='cone'?cone:style==='cap'?cap:round,type,color,x,y,z,diam,h,diam,
      rot.setFromEuler(euler.set(rx,0,0)));
  }
  function strut(type,color,a,b,w,d=w) {
    const axis = vector(...b).sub(vector(...a)), h=axis.length();
    const [x,y,z] = a.map((f,k)=>(f+b[k])/2);
    shape(cube,type,color,x,y,z,w,h,d,rot.setFromUnitVectors(up,axis.normalize()));
  }
  function face(type,color,points,uv=null,wind=null,shading=null) {
    const b=batch(type), first=b.positions.length/3, vs=points.map(v=>vector(...v));
    normal.crossVectors(point.subVectors(vs[1],vs[0]),vector(0,0,0).subVectors(vs[2],vs[0])).normalize();
    tint.set(color);
    vs.forEach((p,i)=>{
      const coords=uv?.[i] || [i===1||i===2?1:0,i>1?1:0];
      emit(b,p,normal,coords[0],coords[1],shading?.[i]??1);
      if(wind?.[i]) animated[type].push([3*(first+i),p.x,p.y,p.z,wind[i]]);
    });
    b.indices.push(first,first+1,first+2);
    if(vs.length===4) b.indices.push(first+2,first+3,first);
  }
  function finish({joinCloth=false}={}) {
    // In the town, paint and plain cloth share the same opaque shader,
    // shadow flags and reflection path. Keep cloth at the tail so the
    // wind animation never needs to upload the static shop vertices.
    let clothOffset=0;
    if(joinCloth&&buffers.paint&&buffers.linen){
      const {paint,linen}=buffers;
      clothOffset=paint.positions.length;
      for(const key of ['positions','normals','colors','uvs'])paint[key]=paint[key].concat(linen[key]);
      paint.indices=paint.indices.concat(linen.indices.map(i=>i+clothOffset/3));
      animated.paint=animated.linen;
      for(const row of animated.paint)row[0]+=clothOffset;
      delete animated.linen;
      delete buffers.linen;
      mats.linen.dispose();
    }
    for(const [name,b] of Object.entries(buffers)) {
      const geo=new T.BufferGeometry();
      for(const [k,values,size] of [['position',b.positions,3],['normal',b.normals,3],['color',b.colors,3],['uv',b.uvs,2]]) {
        geo.setAttribute(k,new T.Float32BufferAttribute(values,size));
      }
      geo.setIndex(b.indices);
      geo.computeBoundingSphere();
      if(animated[name]) geo.boundingSphere.radius += 1;
      const mesh=new T.Mesh(geo,mats[name]);
      mesh.name='054-outside-'+name;
      mesh.castShadow=!['ao','shade','street','glow','leaf','moss'].includes(name);
      mesh.receiveShadow=name!=='ao' && name!=='glow';
      group.add(mesh);
    }
    for(const primitive of [cube,round,cap,cone]) primitive.dispose();
    const entries=Object.entries(animated).filter(([,rows])=>rows.length).map(([type,rows])=>{
      const pos=group.children.find(m=>m.name==='054-outside-'+type).geometry.attributes.position;
      pos.setUsage(T.DynamicDrawUsage);
      const wind=new Float32Array(rows.length*5);
      for(let i=0;i<rows.length;i++) wind.set(rows[i],5*i);
      return {pos,wind,from:type==='paint'?clothOffset:0};
    });
    return function update(t) {

      for(const {pos,wind,from} of entries){
        for(let j=0;j<wind.length;j+=5) {
          const i=wind[j],x=wind[j+1],y=wind[j+2],z=wind[j+3],k=wind[j+4];
          const a=k*windAt(t,x,z);
          pos.array[i]=x+a*.23;
          pos.array[i+1]=y+Math.abs(a)*.1;
          pos.array[i+2]=z+a;
        }
        if(from){
          pos.clearUpdateRanges();
          pos.addUpdateRange(from,pos.array.length-from);
        }
        pos.needsUpdate=true;
      }
    };
  }
  return {box,drum,strut,face,finish};
}

// 天光與飄葉各一次繪製。光暈與葉片共用頂點緩衝，燈心留在燈具幾何上，
// 飄葉靠風速和自身的重力分別移動，接近鏡頭時隱去。
function atmosphere(group,lights,rand,sun) {
  const time={value:0}, dusk={value:0}, screen={value:560};
  const motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const geo=new T.BufferGeometry(), positions=[], radii=[];
  for(let i=0;i<391;i++){
    const z=14-rand()*77;
    lights.push([(rand()-.5)*(z<-20?23:11),rand()*6,z,-.04-rand()*.13]);
  }

  // 花屑沿東崖吹到水面。位置由同一陣風和落差決定，近景不增加逐葉物件。
  for(let i=0;i<610;i++)lights.push([13.9+rand()*13,rand()*8.9-2.84,-20-rand()*45,-.17-rand()*.11]);
  for(const [x,y,z,r] of lights) {
    positions.push(x,y,z);radii.push(r);
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('radius',new T.Float32BufferAttribute(radii,1));
  const sparks=new T.Points(geo,new T.ShaderMaterial({
    uniforms:{time,dusk,screen}, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`
      uniform float time,screen,dusk;
      varying float fade,angle,leaf;
      attribute float radius;
      void main(){
        vec3 p=position;
        float phase=p.x*5.23+p.z;
        angle=1.82*time+phase;
        leaf=step(radius,0.);
        if(leaf>.5){
          float east=step(13.,p.x);
          float floorY=-2.84*east;
          p.y=floorY+mod(p.y-floorY-time*(.45-radius),6.-floorY);
          p.x+=east*(6.-p.y)*1.66;
          p.x+=1.2*sin(.53*time+phase)+.23*sin(angle);
          p.z+=.63*cos(.81*time+phase)+.24*(6.-p.y);
        }
        vec4 eye=modelViewMatrix*vec4(p,1.);
        float d=-eye.z;
        fade=smoothstep(.77,2.15,d)*(1.-smoothstep(18.,41.,d));
        float above=p.y+2.84*step(13.,position.x);
        fade*=mix(.11+.54*dusk,.97*smoothstep(0.,.55,above)*smoothstep(0.,.7,6.-p.y),leaf);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(abs(radius)*screen/max(1.,d),1.,174.);
        if(leaf<.5)gl_Position.z-=.001*gl_Position.w;
      }`,
    fragmentShader:`
      varying float fade,angle,leaf;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float a;
        if(leaf>.5){
          p=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p;
          float side=.28+.65*abs(sin(angle*.7));
          a=(1.-smoothstep(.23,.46,abs(p.x)+abs(p.y*1.64/side)))*(.31+.68*side);
        }else{
          float d=length(p);
          a=pow(max(0.,1.-2.*d),3.);
        }
        gl_FragColor=vec4(vec3(1.,.53,.12),a*fade);
      }`
  }));
  const size=new T.Vector2();
  sparks.onBeforeRender=(renderer,scene,camera)=>{
    screen.value=renderer.getDrawingBufferSize(size).y*camera.projectionMatrix.elements[5]*.5;
  };
  sparks.name='迎賓街・琥珀燈與月桂雨';
  const noiseGLSL=`
      float hash(vec2 p){
        vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p), u=fract(p);u=u*u*(3.-2.*u);
        return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
      }
  `;
  const sky=new T.Mesh(new T.SphereGeometry(112,32,16),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{clouds:{value:1},night:{value:0},dusk,time,sunDir:{value:sun}},
    vertexShader:`
      varying vec3 dir;
      void main(){
        dir=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
      }`,
    fragmentShader:`
      varying vec3 dir;
      uniform float time,dusk,clouds,night;
      uniform vec3 sunDir;
      ${noiseGLSL}
      void main(){
        vec3 d=normalize(dir);
        float h=smoothstep(-.018,.45,d.y);
        vec3 c=mix(mix(vec3(1.18,.812,.57),vec3(.065,.423,.96),h),
                   mix(vec3(1.45,.41,.11),vec3(.12,.064,.29),h),dusk);
        vec2 p=2.7*d.xz/(max(.035,d.y)+.12)+vec2(time*.008,0.);
        float cloud=.54*noise(p)+.27*noise(p*2.6)+.13*noise(p*5.)+.06*noise(p*11.);
        float lit=smoothstep(.16,.84,d.x);
        vec3 light=mix(vec3(1.08,1.02,.91),vec3(1.3,.38,.24),dusk);
        c=mix(c,light,smoothstep(.50,.72,cloud)*(.65+.22*lit));
        c+=vec3(.78,.37,.14)*pow(max(0.,dot(d,sunDir)),34.);
        c=mix(vec3(.32,.43,.54)*(.64+cloud),c,clamp(2.*clouds-1.,0.,1.));
        c=mix(c,mix(vec3(.19,.23,.37),vec3(.016,.032,.10),h),night);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  // 取 game.js 依共用 sky-core 算出的光源，避免天光和倒映方向脫節。
  let key;
  sky.onBeforeRender=(_,scene)=>{
    key ||= scene.children.find(node=>node.isDirectionalLight);
    if(key)sun.subVectors(key.position,key.target.position).normalize();
  };
  sky.name='天光・薄暮';
  sky.frustumCulled=false;
  sky.renderOrder=7;

  // 西谷雲層沿岩壁流動，東側展開星降湖。霧帶在谷底，不遮路標與角色。
  const bank=new T.Mesh(new T.PlaneGeometry(103,148,42,66).rotateX(-Math.PI/2),new T.ShaderMaterial({
    uniforms:{time,dusk},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float time;
      varying vec3 p;
      ${noiseGLSL}
      void main(){
        p=position;
        vec2 uvw=p.xz*.071+vec2(time*.028,0.);
        p.y+=4.5*noise(uvw)+1.59*noise(uvw*2.45);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform float time,dusk;
      varying vec3 p;
      ${noiseGLSL}
      void main(){
        vec2 uvw=p.xz*.071+vec2(time*.028,0.);
        float n=.55*noise(uvw)+.23*noise(uvw*2.45)+.14*noise(uvw*6.)+.08*noise(uvw*18.);
        vec3 base=mix(vec3(.24,.48,.79),vec3(.36,.17,.37),dusk);
        vec3 lit=mix(vec3(1.34,1.38,1.51),vec3(1.5,.61,.31),dusk);
        vec3 c=mix(base,lit,smoothstep(.22,.72,n));
        gl_FragColor=vec4(c,.79+.21*n);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  bank.position.set(-54.5,-12.1,-35);
  bank.name='雲崖花徑・上升風帶';
  group.add(sky,sparks,bank);
  return (t,phase)=>{
    time.value=motion?.matches||document.body?.classList.contains('still')?t*.24:t;
    dusk.value=phase==='evening'?1:phase==='afternoon'?.65:.12;
  };
}

// The broad fins pass over the paving a little before the whales cross the arch.
// A soft projected silhouette remains legible even on the low setting with shadow maps off.
function whaleShadow(group){
  const canvas=document.createElement('canvas');
  canvas.width=512; canvas.height=384;
  const pen=canvas.getContext('2d');
  pen.translate(256,192);
  pen.filter='blur(5px)';
  pen.fillStyle='#122239';
  for(const side of [-1,1]){
    pen.save();pen.scale(1,side);
    pen.beginPath();
    pen.moveTo(231,-2);
    pen.bezierCurveTo(227,44,153,65,81,51);
    pen.bezierCurveTo(41,82,35,159,-88,171);
    pen.bezierCurveTo(-63,135,-31,87,2,38);
    pen.quadraticCurveTo(-122,13,-155,14);
    pen.bezierCurveTo(-171,27,-178,35,-236,46);
    pen.quadraticCurveTo(-222,16,-198,-2);
    pen.closePath();pen.fill();
    pen.restore();
  }
  const mask=new T.CanvasTexture(canvas);
  mask.colorSpace=T.SRGBColorSpace;
  const shadow=new T.Mesh(new T.PlaneGeometry(11.8,8.85).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:mask,transparent:true,depthWrite:false,opacity:.38}));
  group.add(shadow);
  shadow.name='迎賓街・掠影';
  return (a,p,led)=>{
    const field=p?.z<-21;
    const x=Math.sin(a+.246)*21;
    shadow.visible=Math.abs(x)<(field?17:13);
    if(!shadow.visible)return;
    shadow.material.opacity=.4*(1-T.MathUtils.smoothstep(Math.abs(x),field?7:4,field?14:10));
    shadow.position.set(x,.042,field?-31.4:-4.72);
    shadow.rotation.y=Math.cos(a+.246)>0?0:Math.PI;
    shadow.scale.setScalar(led?.68:1);
  };
}

export function createOutside(group,journal) {
  const {box,drum,strut,face,finish}=bake(group), colliders=[];
  let seed=5401;
  function rand() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  const pick=arr=>arr[Math.floor(rand()*arr.length)];
  const shaded=(color,brightness)=>new T.Color(color).multiplyScalar(brightness);
  const solid=(x,z,w,d,h)=>colliders.push({x,z,w,d,h});
  function patch(type,color,x,z,w,d,height=.005,tile=2.5) {
    face(type,color,[[x-w/2,height,z+d/2],[x+w/2,height,z+d/2],[x+w/2,height,z-d/2],[x-w/2,height,z-d/2]],
      [[0,0],[w/tile,0],[w/tile,d/tile],[0,d/tile]]);
  }
  function groundShadow(x,z,w,d) {
    face('ao',0xffffff,[[x-w/2,.032,z+d/2],[x+w/2,.032,z+d/2],[x+w/2,.032,z-d/2],[x-w/2,.032,z-d/2]]);
  }

  const {halfWidth:stairW,z:landing}=LAKE_TURN;
  patch('street',0xb1a598,-2.82,-1,22.36,40,0,3.85);
  patch('street',0xb1a598,11.18,6+stairW*.5,5.64,26-stairW,0,3.85);
  patch('street',0xb1a598,11.18,-14-stairW*.5,5.64,14-stairW,0,3.85);
  for(const s of [-1,1]){
    patch('street',0x998e82,s*6.17,-1,4.38,39,.004,3.14);
    groundShadow(s*7.52,1,7.1,35);
  }
  // The opened approach to the shop widens the centre of the walk by one ring.
  for (const [z,r] of [[4,3.22],[-14.42,2.4]]) {
    const at=(angle,d)=>[Math.cos(angle)*d,.009,z+Math.sin(angle)*d];
    for(let j=0;j<48;j++){
      const a=j*TAU/48,b=(j+.977)*TAU/48;
      for(const [w,d,c] of [[0,.17,j%3?0x626971:0x39616b],[.19,.224,0xc89952],[.24,.47,j%2?0xc9ac89:0xad957d]]){
        face('stone',c,[at(a,r-w),at(a,r-d),at(b,r-d),at(b,r-w)],[[0,0],[.14,0],[.14,.21],[0,.21]]);
      }
    }
  }
  // Knotted border and a repeated eight-point star on the paving.
  function roundel(z,r) {
    const point=(angle,d)=>[r*d*Math.cos(angle),.007,z+r*d*Math.sin(angle)];
    for(let i=0;i<64;i++) {
      const a=i*TAU/64,b=(i+1)*TAU/64;
      for(const [u,v,c] of [[.96,1,0x997758],[.89,.94,i%2?0xe4c18e:0x669193],[.846,.87,0x997758]]) {
        face('stone',c,[point(a,u),point(b,u),point(b,v),point(a,v)]);
      }
    }
    for(let i=0;i<8;i++) {
      const a=i*TAU/8;
      face('stone',i%2?0xaf7759:0x64898b,[point(a,.08),point(a-.33,.37),point(a,.79),point(a+.33,.37)]);
      face('stone',0xc3a978,[point(a+.393,.53),point(a+.26,.63),point(a+.393,.78),point(a+.526,.63)]);
    }
  }
  roundel(4,2.44);
  roundel(-14.42,1.38);
  for(const s of [-1,1]) {
    for(let row=0;row<33;row++) {
      const z=13.4-row*1.04;
      box('stone',shaded(cream,.58+rand()*.27),s*3.64,.006,z,.35,.032,1.01);
      box('iron',iron,s*3.88,.006,z,.12,.012,1.04);
      if(row%3===1) for(let k=0;k<6;k++) box('iron',dark,s*3.88,.015,z-.25+k*.1,.14,.012,.045);
    }
    // Narrow strips of coloured tile inlay along the road.
    for(let row=0;row<66;row++) box('paint',row%2?0xa4805c:0x738582,s*3.39,.012,13.65-row*.52,.087,.018,.503);
  }
  const garden=laurelGarden(face);
  const lights=[];
  function lamp(x,y,z) {
    lights.push([x,y,z,1.28]);
    drum('iron',iron,x,y+.31,z,.19,.2,'cap');
    drum('iron',bronze,x,y+.22,z,.39,.085,'cap');
    drum('glow',shaded(0xffbd57,2),x,y,z,.265,.38);
    drum('iron',dark,x,y-.22,z,.32,.095);
    for(const s of [-1,1]) box('iron',iron,x+s*.115,y,z+.065,.032,.4,.032);
  }
  function flowers(x,y,z,amount,spread,close=false) {
    for(let k=0;k<amount;k++) {
      const a=x+(rand()-.5)*spread,b=z+(rand()-.5)*spread,h=.22+rand()*.18;
      const col=pick([0xe85541,0xe88c5d,0xfde0b3,0xf0aa32]);
      face('leaf',0x537243,[[a-.02,y,b],[a+.012,y,b],[a+.025,y+h,b+.05]]);
      if(close)garden.floret([a+.025,y+h,b+.05],k*2.4+z,.08+.014*Math.sin(k),col);
      else for(let j=0;j<5;j++) {
        const angle=j*TAU/5;
        const rx=Math.cos(angle)*.09,rz=Math.sin(angle)*.09;
        face('leaf',col,[[a,y+h,b],[a+rx-rz*.66,y+h+.052,b+rz+rx*.66],[a+rx+rz*.66,y+h+.04,b+rz-rx*.66]]);
      }
      for(const s of [-1,1]) face('leaf',pick([0x46816a,0x506a35,0x6c943f]),[[a-.05,y,b],[a+.05,y,b+.08],[a+s*.18,y+.19,b+.1]]);
    }
  }
  function planter(x,z) {
    drum('paint',0xa15337,x,.185,z,.66,.37,'cap',Math.PI);
    drum('paint',0xd99359,x,.38,z,.71,.095);
    drum('paint',dark,x,.43,z,.62,.02);
    flowers(x,.42,z,12,.48);
    solid(x,z,.62,.62,.69);
    groundShadow(x,z,1.36,1.36);
  }


  const gilt=0xefbb66, fire=shaded(0xffad42,2.4), pearl=shaded(0xbfeaff,1.84);
  // 迎賓街的兩翼宮廊。半圓扇窗下的琥珀玻璃逐片嵌進石框。
  function gallery(side,z,h) {
    const at=(u,y,d)=>[side*(7.9-d),y,z+u];
    const r=2.1, top=h-3.2, low=1.1;
    box('wall',0xefd6b3,...at(0,h/2,-3.22),6.44,h,6.91);
    solid(11.12*side,z,6.44,6.91,h);
    box('roof',teal,...at(0,h+.65,-3.22),7.03,1.69,7.12);
    if(h>10) buttress(side*11.1,z,h+3.22,3.12,teal);
    for(const y of [.46,h-.25,h+.19])box('stone',cream,...at(0,y,0),.84,.36,6.99);
    for(const u of [-2.92,2.92]){
      const x=7.41*side;
      drum('stone',cream,x,h/2,z+u,.72,h);
      solid(x,z+u,.83,.91,h);
      for(const y of [.43,1.05,top,h-.71]) drum('iron',bronze,x,y,z+u,.86,.19);
      lamp(x-.49*side,2.43,z+u);
    }
    for(let i=-3;i<4;i++){
      const u=i*.6;
      box('glow',shaded(i%2?0xdf9843:0xe77538,1.03),...at(u,(top+low)/2,.05),.08,top-low,.6);
      box('iron',bronze,...at(u+.3,(top+low)/2,.13),.09,top-low,.06);
      for(const y of [low+.57,top-.57]){
        box('iron',bronze,...at(u,y,.13),.12,.38,.38,.785);
        box('glow',pearl,...at(u,y,.2),.035,.23,.23,.785);
      }
    }
    for(let i=0;i<24;i++){
      const pt=(j,d,layer=.15)=>at(Math.cos(j*Math.PI/24)*d,top+Math.sin(j*Math.PI/24)*d,layer);
      face('glow',i%3?fire:0xff8c3a,[at(0,top,.1),pt(i,r,.1),pt(i+1,r,.1)]);
      for(const [d,w,col] of [[r+.19,.44,cream],[r,.096,bronze],[r*.63,.063,bronze]]) {
        strut('stone',col,pt(i,d),pt(i+1,d),w);
      }
      if(i%3===0)strut('iron',bronze,pt(i,.04),pt(i,r),.077);
    }
    for(const d of [-1,1])box('stone',cream,...at(d*(r+.19),(top+low)/2,.15),.44,top-low,.44);
    for(const y of [low,top])box('iron',bronze,...at(0,y,.18),.21,.11,4.91);
    box('stone',cream,...at(0,.64,.38),1.35,.89,4.87);
    solid(side*7.52,z,1.35,4.87,1.15);
    for(let i=-4;i<=4;i++)flowers(...at(i*.49,1.05,.69),17,.46);
    groundShadow(7.4*side,z,4.88,8.4);
    lights.push([...at(0,top,.51),2.4]);
  }
  // 花冠掛在相向的兩條街上，邀舞的小黃花與手邊花台同色。
  function wreath(x,y,z,r){
    const pt=(a,d)=>[x+r*d*Math.cos(a),y+r*d*Math.sin(a),z];
    for(let i=0;i<32;i++){
      const a=i*TAU/32;
      strut('wood',0x477455,pt(a,1),pt(a+TAU/32,1),.095*r);
      for(const k of [-1,1]){
        const tip=pt(a+.27,1+k*.23);
        face('leaf',k===1?0xffca55:0x7ba958,[pt(a,1),pt(a+.13,1+k*.19),tip,pt(a+.13,1+k*.052)]);
      }
      if(i%3===0){
        const [u,v]=pt(a,1);
        for(let j=0;j<6;j++){
          const p=j*TAU/6, d=r*.147;
          box('paint',i%2?0xffefe0:0xf9805c,u+d*.58*Math.cos(p),v+d*.58*Math.sin(p),z+.075,d,d*.6,.087,0,0,p);
        }
        box('glow',fire,u,v,z+.13,.094,.094,.06,0,0,.79);
      }
    }
  }
  // 屋身退在門檻後方。兩翼都以沿街距離 u、離牆深度 d 定位，
  // 避免換邊時把二樓的支架、招牌或遮雨棚推進室內。
  function house(side,z,line,h,stucco,dye){
    const pt=(u,y,d=0)=>[side*(line-d),y,z+u];
    const slab=(type,col,u,y,d,w,t,depth)=>box(type,col,...pt(u,y,d),depth,t,w);
    const beam=(a,b,w,col=dark)=>strut('wood',col,pt(...a),pt(...b),w);
    const g=h+2.94;
    slab('wall',stucco,0,h*.5,-2.94,7.22,h,5.88);
    solid(side*(line+2.94),z,5.88,7.22,h);
    // Ground-floor shutters and bar project in front of the masonry. Keep
    // their low box out of the camera list and leave the stall aisle open.
    solid(side*(line-.25),z,.5,5.69,1.79);
    slab('stone',stone,0,.36,.07,7.24,.72,.26);
    slab('wood',dark,0,3.25,.13,7.28,.26,.32);
    slab('wall',stucco,0,(h+3.36)*.5,.14,7.2,h-3.36,.34);
    slab('wood',dark,0,h-.04,.28,7.31,.2,.27);
    slab('wood',oak,0,3.49,.32,7.37,.18,.36);
    // Slate gable with ridge cap, open timber ends, plaster infill and projecting eaves.
    const roofCol=dye===0x8e2d47?0x493c54:0x254c5a;
    face('wall',stucco,[pt(-3.6,h,.29),pt(3.6,h,.29),pt(0,g,.29)],[[0,0],[2.5,0],[1.25,1]]);
    slab('iron',bronze,0,g+.07,-2.79,.21,.26,7.65);
    for(const s of [-1,1]){
      const near=s*3.88;
      box('roof',roofCol,...pt(near/2,(h+g-.26)*.5,-2.77),7.61,.21,5.03,s*.69);
      beam([0,g,.95],[near,h-.26,.95],.24);
      beam([0,g+.15,1],[near,h-.11,1],.076,bronze);
      beam([0,h,.38],[1.96*s,g-1.64,.38],.14);
      slab('wood',dark,near,h-.29,-2.77,.14,.27,7.59);
      slab('stone',cream,s*3.44,.52,.16,.39,1.08,.43);
      for(const u of [1.03,3.44]){
        const k=u*s;
        slab('wood',dark,k,1.74,.14,.23,3.5,.22);
        slab('wood',dark,k,4.87,.37,.21,h-3.4,.17);
        beam([k,2.64,.14],[k,3.43,.84],.152);
        beam([k,h-1.06,.43],[k-Math.sign(k)*.71,h,.43],.129);
      }
      for(let n=0;n<5;n++){
        const u=1.33+n*.451;
        slab('stone',n%2?0xa69382:0xc0ad92,s*u,.34,.23,.42,.5,.16);
      }
    }
    slab('wood',dark,0,h+1.41,.35,.2,2.91,.2);
    slab('stone',stone,-2.6,h+1.32,-3.84,.71,2.8,.87);
    slab('stone',cream,-2.6,h+2.62,-3.84,.91,.19,1.04);
    // Recessed arched door, fanlight, bronze latch and a brass tread flush with the paving.
    slab('wood',0x342627,0,1.07,.21,1.97,2.14,.22);
    slab('stone',0xe0bc87,0,.028,.48,2.09,.056,1.12);
    const door=[0x815039,0x693f32];
    for(let j=-4;j<=4;j++)slab('wood',door[Math.abs(j%2)],j*.183,1.05,.32,.177,2.04,.13);
    for(const y of [.37,1.67,1.99])slab('iron',bronze,0,y,.415,1.67,.073,.048);
    slab('iron',gilt,-.56,1.06,.46,.12,.21,.13);
    const arch=(a,r,d)=>pt(Math.cos(a*Math.PI/12)*r,2.04+Math.sin(a*Math.PI/12)*r,d);
    for(let j=0;j<12;j++){
      // 鄰店歇業：門上扇窗只留屋內夜燈的暗琥珀色，和可進的花冠鋪、旅店的亮窗分開。
      face('glow',j%2?0x6e4330:0x93603a,[pt(0,2.04,.31),arch(j,.83,.31),arch(j+1,.83,.31)]);
      strut('stone',j%2?cream:stone,arch(j,.94,.32),arch(j+1,.94,.32),.225,.29);
      if(j%2===0)strut('iron',dark,pt(0,2.04,.37),arch(j,.87,.37),.048);
    }
    for(const s of [-1,1]) {
      slab('stone',cream,s*.93,1,.33,.21,2.08,.28);
      lamp(...pt(s*1.2,2.12,.56));
    }
    for(const row of [0,1]){
      for(const i of (row?[-1,0,1]:[-1,1])){
        const y=row?4.7:1.47,u=i*2.22,d=row?.57:.32;
        slab('wood',dark,u,y,d-.06,1.49,1.86,.19);
        slab('stone',cream,u,y-.88,d+.05,1.8,.125,.51);
        slab('wood',dark,u,y+.91,d+.07,1.69,.141,.29);
        for(let a=-1;a<=1;a++){
          for(let b=-1;b<=1;b++){
            const glass=row?pick([0x3c5560,0x516768,0x7f795c,0x384449]):pick([0xe9954e,0xeaa858,0xffcd8d]);
            slab('glow',glass,u+a*.408,y+b*.5,d+.05,.368,.456,.055);
          }
        }
        if(row){
          for(const k of [-1,1]){
            slab('wood',dye,u+k*.886,y,d+.08,.29,1.54,.12);
            for(const n of [-1,1])slab('iron',bronze,u+k*.886,y+n*.48,d+.15,.34,.067,.05);
          }
          slab('wood',oak,u,y-.83,d+.3,1.41,.28,.37);
          for(const m of [-1,0,1])flowers(...pt(u+.42*m,y-.72,d+.29),9,.39);
        }
      }
    }
    // 鄰店不能進：門閂、窗板與收捲的棚布見 shut-fronts.js。棚布收起時不畫展開的棚與撐桿。
    const furled=shutFront({box,drum,strut},side,z,line,dye);
    // Stitched canopy with a scallop on each stripe. The centre of the fabric sags between fastenings.
    const span=1.47;
    const cloth=(i,t,f=0)=>pt((i-7)*.43,3.56-t*.86-Math.sin(t*Math.PI)*.192-f,.41+t*span);
    for(let i=0;!furled&&i<14;i++){
      const col=i%2?0xf5d8a8:dye;
      for(let n=0;n<4;n++){
        const a=n/4,b=a+.25;
        face('linen',col,[cloth(i,a),cloth(i+1,a),cloth(i+1,b),cloth(i,b)],null,null,[1,1,.91,.91]);
      }
      face('linen',col,[cloth(i,1),cloth(i+1,1),cloth(i+1,1,.186),cloth(i,1,.186)],null,[0,0,.059,.059]);
      face('linen',col,[cloth(i,1,.186),cloth(i+1,1,.186),cloth(i+.5,1,.288)],null,[.059,.059,.14]);
    }
    if(!furled){
      for(const k of [-1,1])beam([k*3.01,1.83,.26],[k*3.01,2.71,span+.42],.092);
      slab('iron',bronze,0,2.69,span+.415,6.22,.078,.091);
    }
    groundShadow(side*(line-.69),z,4.82,8.51);
    marketFront({box,drum,strut,face},side,z);
  }
  const wine=0x8e2d47,marine=0x105d70;
  house(-1,11.24,7.92,6.43,0xe7b07f,marine);
  floristHouse({box,drum,strut,face,solid,groundShadow,lights},flowerSign);
  // Keep the original street seed for everything beyond the shop. Its old five
  // windows drew 9 panes each and its 3 boxes and 6 pots drew 6 samples per flower.
  for(let i=0;i<5*9+6*(3*3*9+6*22);i++)rand();
  house(-1,-3.24,7.92,7.22,0xdfa07d,marine);
  house(-1,-10.48,7.96,6.36,0xf3dcaf,wine);
  gallery(-1,-17.56,9.22);
  const east=9.1;
  house(1,14.24,7.95,6.22,0xe5c797,wine);
  innFront({box,drum,face,strut,solid,groundShadow,lights});
  // Preserve the following gardens and whales. The former inn drew five
  // nine-pane windows plus nine bunches of nine flowers, six draws per flower.
  for(let i=0;i<5*9+9*9*6;i++)rand();
  house(1,-.24,east,6.45,0xe7b98e,wine);
  gallery(1,-14.65,9.4);
  // East stair. Its first riser lies beyond the interaction radius at (7,-7).
  // Keep the centre free of planters, the low rails stop the player at the edge.
  for(let i=0;i<12;i++){
    box('stone',i%2?0xc6b5a2:0xd9c6b0,8.61+i*.46,-.11-i*.181,landing,.46,.25,2*stairW);
    box('iron',bronze,8.43+i*.46,.02-i*.181,landing,.063,.047,2*stairW);
  }
  for(const s of [-1,1]){
    const z=landing+s*stairW;
    box('stone',stone,10.65,.279,z,5.8,.56,.47);
    box('stone',cream,10.65,.573,z,5.92,.104,.53);
    solid(10.65,z,5.8,.49,.64);
    for(const x of [10.81,13.34]){
      drum('stone',cream,x,.52,z,.65,1.1);
      drum('iron',bronze,x,1.08,z,.76,.13);
      jewel(x,1.41,z,.255,true);
    }
    for(let i=0;i<3;i++)box('iron',gilt,5.9+i*.52,.028,landing+.19*s,.36,.039,.053,0,.39*s);
  }
  solid(8.69,landing,.31,2*stairW,.42);
  lakeApproach({box,drum,face,strut,solid});
  // Keep the distant lantern within the open part of the arch. The same
  // eight-post pavilion also appears in the full-resolution lakeside scene.
  lanternPavilion({drum,strut,face,lights,lamp:(x,y,z,r)=>jewel(x,y,z,r)},29,landing,.746,-2.32);
  // Recessed lights on the exposed end walls that flank the stair.
  for(const [v,dir] of [[-11.195,1],[-3.85,-1]]){
    for(const y of [.62,3.42,5.9]){
      box('stone',cream,11.94,y,v,5.66,.2,.28);
      box('iron',bronze,11.94,y+.15,v,5.7,.065,.33);
    }
    for(const u of [10.27,12.03,13.79]){
      for(const y of [2.06,4.68]){
        box('wood',dark,u,y,v+dir*.052,1.38,1.98,.13);
        box('glow',0xffd68b,u,y,v+dir*.132,1.13,1.74,.028);
        box('wood',dark,u,y,v+dir*.17,.089,1.8,.061);
        box('wood',dark,u,y+.31,v+dir*.17,1.21,.078,.062);
        box('stone',cream,u,y-.99,v+dir*.19,1.49,.13,.31);
      }
    }
  }
  // 花冠鋪另外留出雙扇門前的走道。兩座小攤分別是桂花攤與掛燈亭。
  for(const [side,z] of [[-1,-.67],[1,-3.03],[-1,-15]]){
    const x=side*(side===1?6.1:5.99), high=z<-10;
    box('stone',stone,x,.46,z,1.1,.92,2.71);
    box('wood',dark,x,.94,z,1.28,.19,2.87);
    // The camera approaches the east stall from behind on the way down
    // to the lake. Count its posts and roof, keeping the walking footprint.
    solid(x,z,1.31,2.87,side===1?4.07:1.04);
    groundShadow(x,z,2.61,4.94);
    for(const d of [-1,1]){
      const v=z+d*1.28;
      drum('iron',bronze,x,2.08,v,.135,2.24);
      box('stone',cream,x,3.12,v,.39,.19,.39);
      if(high)lamp(x-side*.41,2.64,v);
    }
    box('wood',dark,x,3.27,z,1.75,.21,3.14);
    for(const d of [-1,1]){
      box('roof',teal,x+d*.48,3.68,z,1.28,.19,3.18,0,0,-d*.64);
      box('iron',gilt,x+d,3.33,z,.13,.15,3.24);
    }
    for(let j=-2;j<=2;j++){
      const v=z+j*.46;
      if(high){
        const y=2.12+(j%2)*.32;
        strut('iron',bronze,[x,3.21,v],[x,y,v],.033);
        jewel(x,y,v,.32,j===1);
      }else{
        drum('paint',0x9f5832,x,1.17,v,.42,.29,'cap',Math.PI);
        flowers(x,1.29,v,17,.34,true);
      }
    }
    if(!high)garden.trailingBed(x,1.037,z,.6,true);
    stallDisplay({box,drum,strut,face},side,z);
    // 棚架木構（橫擔、縱梁、格柵、山牆）見 stall-frame.js。
    stallTimber({box},x,z);
    if(z===-.67){
      wreath(x,2.27,z+.93,.6);
      strut('iron',gilt,[x,2.87,z+.93],[x,3.17,z+.93],.033);
    }
  }
  flowerCart({box,drum,face,strut,solid,groundShadow});
  planter(6.24,10.41);
  planter(-4.88,-10.37);
  const treePots=[[-5.21,8.94],[4.82,1.77],[-4.82,-4.78],[4.88,-12.84]];
  for(const [x,z] of treePots) {
    garden.trailingBed(x,.532,z,.365);
    for(const offset of [-.85,.55])garden.verge(Math.sign(x)*3.99,z+offset);
    box('stone',stone,x,.205,z,.75,.41,2.16);
    box('stone',cream,x,.44,z,.82,.106,2.2);
    box('paint',dark,x,.496,z,.688,.063,2.04);
    for(let j=-2;j<=2;j++) flowers(x,.52,z+j*.39,9,.54,true);
    groundShadow(x,z,1.67,3.63);
    solid(x,z,.82,2.2,.67);
  }
  // Brass lantern standards with a softly tapered timber arm.
  function streetLight(x,z,h) {
    const d=Math.sign(x);
    box('iron',iron,x,h*.5,z,.16,h,.16);
    drum('stone',stone,x,.29,z,.47,.58,'cap');
    for(const f of [.59,h-.26,h]) drum('iron',bronze,x,f,z,.23,.12);
    box('wood',dark,x-d*.39,h-.22,z,1.37,.137,.138);
    strut('iron',iron,[x,h-1.05,z],[x-d*.69,h-.29,z],.104);
    drum('iron',bronze,x,h+.19,z,.18,.28,'cone');
    lamp(x-d*.91,h-.71,z);
    groundShadow(x,z,1.37,1.37);
    solid(x,z,.44,.44,h);
  }
  streetLight(4.71,-.64,3.43);
  streetLight(-4.74,-12.27,3.44);
  streetLight(4.57,-15.47,3.65);

  function pennon(x,z,r){
    const s=Math.sign(x),top=4.51*r,w=1.35*r,h=2.48*r;
    const pole=x+s*w*.61;
    drum('iron',iron,pole,top*.5,z,.115,top);
    for(const y of [.63,top-.64,top+.04])drum('iron',bronze,pole,y,z,.174,.118);
    drum('stone',stone,pole,.29,z,.43,.59,'cap');
    drum('iron',gilt,pole,top+.22,z,.17,.41,'cone');
    solid(pole,z,.39,.39,top);
    groundShadow(pole,z,1.07,1.21);
    box('iron',bronze,x,top,z,w+.57,.069,.069);
    strut('iron',iron,[pole,top-.67,z],[x+s*.23,top,z],.054);
    for(let i=0;i<5;i++)box('iron',bronze,x+(i-2)*w*.212,top-.035,z,.048,.165,.092);
    const at=(i,j)=>{
      const u=i/12,v=j/8,f=1-Math.abs(2*u-1);
      return [x+(u-.5)*w,top-.07-h*v*(1-f*.144),z+.05+(.063+.1*v)*Math.sin(12.9*u+v*.8)+.15*v*v];
    };
    const uv=(i,j)=>[i/12,1-j/8*(1-(1-Math.abs(i/6-1))*.144)];
    for(let i=0;i<12;i++)for(let j=0;j<8;j++){
      const p=.31*j/8,q=.31*(j+1)/8;
      face('banner',0xffffff,[at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1)],
        [uv(i,j),uv(i+1,j),uv(i+1,j+1),uv(i,j+1)], [p,p,q,q]);
    }
  }
  for(const s of [-1,1]){
    if(s<0)pennon(-3.98,-1.56,.84);
    pennon(s*3.97,-11.28,.9);
  }

  // Ribbed gate. Separate voussoirs keep open sky visible around the distant tower.
  function arch(z,r,base,thick,depth,type,color,count=21) {
    for(let i=0;i<count;i++) {
      const angle=(i+.5)*Math.PI/count;
      const m=r+thick*.5;
      const c=i===Math.floor(count/2)?shaded(color,1.22):shaded(color,.86+rand()*.19);
      box(type,c,Math.cos(angle)*m,base+Math.sin(angle)*m,z,2*m*Math.tan(Math.PI/(count*2)),thick,
        depth,0,0,angle+Math.PI/2);
    }
  }
  function buttress(x,z,h,r,col) {
    drum('stone',stone,x,h/2,z,r*2,h);
    for(const f of [.36,h*.3,h*.71,h-.28]) {
      drum('iron',iron,x,f,z,r*2+.265,.24);
      drum('iron',bronze,x,f+.15,z,r*2+.305,.055);
    }
    drum('stone',cream,x,h,z,r*2+.4,.35);
    drum('roof',col,x,h+r*1.36,z,r*2+.61,r*2.61,'cone');
    drum('iron',bronze,x,h+r*2.76,z,.16,1.16);
    drum('iron',bronze,x,h+r*2.86,z,.285,.29);
    for(let i=-1;i<2;i++) {
      const a=i*.785;
      const p=x+r*Math.sin(a), v=z+r*Math.cos(a);
      box('iron',dark,p,h*.82,v,.34,h*.14,.15,0,a);
    }
  }
  const gate=-19.8;
  for(const s of [-1,1]) {
    box('stone',stone,9.28*s,3.19,gate,9.68,6.38,2.21);
    solid(9.28*s,gate,9.68,2.21,6.38);
    buttress(7.08*s,gate,10.75,2.2,0x307782);
    solid(7.08*s,gate,4.42,4.4,10.75);
    box('stone',cream,9.22*s,6.4,gate,9.8,.26,2.44);
    for(let j=0;j<7;j++) box('stone',stone,(4.8+j*1.41)*s,6.83,gate,.74,.65,2.05);
    box('iron',iron,4.92*s,1.47,gate+1.1,.81,2.94,.49);
    box('stone',cream,4.92*s,2.87,gate,.99,.38,3.05);
    const post=6.97*s;
    wreath(post,7,gate+2.36,1.08);
    jewel(post,7,gate+2.36,.28,true);
    lamp(4.84*s,3.02,gate+1.52);
    groundShadow(6.36*s,gate,6.1,8);
  }
  arch(gate,4.44,2.85,.88,2.27,'stone',stone);
  arch(gate+.99,4.46,2.85,.29,.72,'iron',iron);
  arch(gate+1.29,4.72,2.85,.102,.26,'iron',bronze);
  arch(gate-1.05,4.47,2.85,.27,.38,'iron',iron);
  drum('iron',bronze,0,7.85,gate+1.47,1.4,.31,'round',Math.PI/2);
  drum('paint',teal,0,7.85,gate+1.67,1.23,.17,'round',Math.PI/2);
  box('iron',cream,0,7.85,gate+1.78,.59,.59,.094,0,0,Math.PI/4);
  box('iron',bronze,0,7.85,gate+1.86,.3,.3,.094,0,0,Math.PI/4);
  // The gate and its amber wings reuse the same street batches.
  northGateDetails({box,drum,strut,face,gate});
  southWings({box,strut,face,groundShadow});
  southGate({box,drum,strut,face,groundShadow,lights,rand});
  patch('street',0xd9ccb1,0,21,28,4,0);

  function rockySpur(x,z,h,r,flat){
    const n=11, tilt=rand()*4-2;
    const rings=Array.from({length:n},(_,i)=>{
      const a=i*TAU/n, d=r*(.66+rand()*.49);
      const pt=(scale,y,bend=0)=>[x+scale*d*Math.cos(a)+tilt*bend,y,z+scale*d*Math.sin(a)];
      return [pt(1.78,-20,1),pt(1.03,h-5-rand()*5,.44),pt(.78,h-1.11-rand()*2),
        pt(.69,flat?h:h-rand()*2.95)];
    });
    for(let j=0;j<n;j++){
      const a=rings[j], b=rings[(j+1)%n];
      const tint=pick([0x577283,0x59767e,0x627b89,0x717d82]);
      for(let layer=0;layer<3;layer++){
        const upper=layer+1;
        face('paint',tint,[a[layer],a[upper],b[upper]],null,null,[.39,.89,.94]);
        face('paint',tint,[a[layer],b[upper],b[layer]],null,null,[.39,.94,.49]);
      }
      face('leaf',pick([0x71854a,0x72854e,0x86ab6d]),[a[3],[x,h,z],b[3]]);
    }
  }
  // 山脊兩側自然斷崖，湖面在下方。中央碎石古道留出換手與試煉空間。
  patch('moss',0xffffff,0,-43.5,26,45,-.021,5.9);
  patch('street',0xf1debf,0,-41,4.19,40,0);
  patch('stone',stone,0,-62.5,26,3,0);
  for(const side of [-1,1]){
    for(let j=0;j<40;j++){
      box('stone',stone,side*2.18,.019,-21.5-j,.25,.077,.98);
      box('stone',cream,side*12.37,.18,-21.5-j,.68,.43,.99);
    }
    solid(side*12.37,-41,.68,40,.43);
    for(let i=0;i<=10;i++) {
      const z=-21-i*4;
      drum('stone',cream,side*12.37,.44,z,.9,.98,'cap');
      jewel(side*12.37,1.08,z,.21);
    }
    for(let j=0;j<35;j++){
      const x=side*(12.98+rand()*1.13), z=-20-j*1.39;
      drum('stone',0x778189,x,-8.83,z,2.89+rand()*2,16.86+rand()*.69,'cap');
    }

    // 谷壁向上分岔成窄脊，岩棚上鋪苔；東半留出湖心，西側岩峰穿雲。
    for(let i=0;i<6;i++){
      if(side>0 && (i===2||i===3))continue;
      // Frame the red lantern from the stair instead of hiding it behind the headland.
      const x=side*(39+rand()*11),z=side>0&&i===0?6:-10-i*13.3;
      const h=(i===2?2:rand()*13)+2;
      for(let j=0;j<5;j++){
        const u=x+rand()*6-3,v=z+rand()*7-3.5,y=j===0?h:h-rand()*14;
        rockySpur(u,v,y,3+rand()*3,j===0);
      }
      rockySpur(x,z,h+.09,6.75,true);
      if(i%2)buttress(x,z,h+7.3,2.37,teal);
      for(let k=0;k<12;k++){
        const a=k*TAU/12,d=2.39+.74*rand(), u=x+d*Math.cos(a),v=z+d*Math.sin(a);
        const y=.85+rand()*1.79;
        drum('leaf',k%5?0x306666:0xe88118,u,h+y*.36,v,d*.46,y,'cone');
      }
    }
    for(const origin of (side>0?[-28,-47,-58]:[-34,-51])){
      const x=side*9.42;
      for(let j=-1;j<=1;j++){
        const z=origin+j*1.63,h=j===0?1.07:1.62+rand()*4.32;
        drum('stone',cream,x,h/2,z,.96,h);
        drum('stone',stone,x,.29,z,1.26,.62);
        drum('stone',cream,x,h-.13,z,1.13,.23);
        solid(x,z,1.22,1.22,h);
        groundShadow(x,z,2.8,3.46);
        for(const k of [-1,1]) flowers(x+k*.87,0,z,21,1.04);
        if(j===0)continue;
        let p=[x,h,z];
        for(let a=1;a<=4;a++){
          const q=[x,h+1.54*Math.sin(a*.26),origin+j*1.63*Math.cos(a*.26)];
          strut('stone',cream,p,q,.66);
          p=q;
        }
        strut('iron',bronze,[x,h,z],[x-side*1.54,h,z],.085);
        // 標示風向的金邊燕尾帶，從殘柱向谷側飄。
        for(const k of [0,1,2]){
          const lean=side<0&&origin===-34?-.38:.48;
          const pt=(u,v)=>[x-side*(.43+k*.33+v*lean+u),h-v*Math.min(2,h-.3),z+.25*Math.sin(v*5)];
          for(let n=0;n<8;n++){
            const a=n/8,b=(n+1)/8;
            face('linen',k===1?teal:gilt,[pt(0,a),pt(.31,a),pt(.31,b),pt(0,b)],null,[a,a,b,b]);
          }
        }
      }
    }
  }
  for(let k=0;k<1640;k++) {
    let x=(rand()-.5)*24.4, z=-21-rand()*39.9;
    if(Math.abs(x)<2.29 || (x>1.87&&Math.abs(z+33.5)<(x>8.23?2.65:1.27))) continue;
    if(x>0 && x<8 && Math.abs(z+38)<1.5) continue;
    if(x<0 && (Math.abs(z+26)<1.2 || Math.abs(z+55)<1.2)) continue;
    // Keep the original inclusion tests and random stream for every clump.
    [x,z]=vergeRoot(x,z);
    if(k%9===0) flowers(x,-.031,z,3,.51);
    if(k%5===0) groundShadow(x,z,1.01,.92);
    for(let j=0;j<7;j++) {
      const a=x+(rand()-.5)*.47,b=z+(rand()-.5)*.46,h=.12+rand()*.25;
      const dx=rand()*.29-.09,dz=rand()*.34-.19;
      const col=pick([0x92ad50,0x728f40,0xb4c25d,0xbcc969]);
      const m=[a+dx*.27,b+dz*.27];
      const left=[m[0]-.017,h*.72-.02,m[1]-.011],right=[m[0]+.017,h*.72-.02,m[1]+.011];
      face('leaf',col,[[a-.028,-.035,b],[a+.028,-.035,b+.026],right,left],null,null,[.31,.31,1.11,1.11]);
      face('leaf',col,[left,right,[a+dx,h,b+dz]],null,null,[1.11,1.11,1.52]);
    }
  }

  // The first broken column sits just off the passable centreline.
  // The beetle can hit its north face after the player steps to either side.
  {
    const x=-1.2,z=-24.4;
    solid(x,z,1.1,1.1,1.75);
    groundShadow(x,z,3.01,2.54);
    box('stone',stone,x,.18,z,1.11,.36,1.11);
    drum('stone',cream,x,.47,z,1.15,.25,'cap');
    drum('stone',0xbeb097,x,1.03,z,.891,1.02);
    for(let j=0;j<10;j++){
      const a=TAU*j/10;
      const u=x+.425*Math.cos(a),v=z+.425*Math.sin(a),h=.96+.3*rand();
      drum('stone',j%3?cream:stone,u,.59+h/2,v,.117,h);
      face('stone',0x9a8068,[[u,.59+h,v],[x,1.48,z],[x+.425*Math.cos(a+.628),1.65,z+.425*Math.sin(a+.628)]]);
    }
    for(const y of [.58,1.29])drum('iron',bronze,x,y,z,1.031,.094);
    for(let k=-1;k<=1;k++)box('iron',gilt,x-k*.084,.961,z-.483,.22,.12,.11,0,0,k*.52);
    for(const i of [-1,1])strut('iron',iron,[x,.96,z-.53],[x+i*.17,1.11,z-.51],.064);
  }

  // Low, flush overlook. The handrail continues along the rim so no extra collision wall
  // cuts across the approach from the northern meadow.
  for(let j=0;j<14;j++){
    const z=-35.61+j*.321;
    box('wood',j%2?0x987159:0xac795a,10.44,-.031,z,3.42,.125,.302);
    for(const x of [8.91,11.89])box('iron',bronze,x,.041,z,.068,.021,.068);
  }
  for(const z of [-35.81,-31.19]){
    for(const x of [8.81,12]){
      drum('stone',cream,x,.46,z,.51,.92);
      drum('iron',bronze,x,.953,z,.6,.097);
      jewel(x,1.21,z,.176,true);
    }
    for(const y of [.49,.87])box('wood',oak,10.42,y,z,3.21,.133,.142);
    solid(10.42,z,3.56,.52,1.07);
  }
  for(let j=0;j<17;j++){
    const x=2.72+j*.34;
    box('stone',j%2?0xe1bc8e:0xc4a584,x,-.057,-33.5,.326,.14,1.92);
    if(j%4===0)for(const k of [-1,1])box('iron',bronze,x,.025,-33.5+k*.09,.21,.01,.037,0,k*.58);
  }
  // 月桂與星芒的紋章沿塔身重複，從野外便能認出迷宮。
  // The spire rises from the western bastion. A low central gallery carries
  // the clock, with open sky between the belfries above the main doors.
  const towerZ=-78,towerX=-22;
  drum('stone',stone,towerX,20,towerZ,20.35,43);
  for(let j=0;j<5;j++) {
    const y=8.23*j+7.79;
    drum('iron',iron,towerX,y,towerZ,21.06,.76);
    drum('iron',bronze,towerX,y+.38,towerZ,21.18,.12);
    for(let i=-2;i<=2;i++) {
      const a=i*TAU/10, x=Math.sin(a), z=Math.cos(a);
      box('iron',iron,towerX+x*10,y-4,towerZ+z*10,.84,7.77,1.13,0,a);
      const r=a+Math.PI/10;
      for(const s of [-1,1]) {
        const v=r+s*.095;
        box('iron',dark,towerX+Math.sin(v)*9.81,y-3.97,towerZ+Math.cos(v)*9.81,1.28,4.96,.42,0,r);
        box('glow',0xffd588,towerX+Math.sin(v)*10.03,y-3.98,towerZ+Math.cos(v)*10.03,.31,4.72,.04,0,r);
      }
    }
  }
  drum('roof',teal,towerX,46.19,towerZ,21.98,10.28,'cap');
  drum('iron',bronze,towerX,51.39,towerZ,15.59,.62);
  drum('stone',stone,towerX,56,towerZ,13.7,9.18);
  drum('roof',teal,towerX,69,towerZ,15.32,19,'cone');
  for(const s of [-1,1]) {
    buttress(s*13.75,-71,15.2,3.13,teal);
    buttress(s*17.45,-68.3,10.2,2.29,red);
    box('stone',stone,s*9.64,5.03,-65.4,13.8,10.36,2.71);
    for(const y of [.48,4.56,10.28]) box('iron',iron,s*9.51,y,-65.4,13.56,.59,3.18);
    for(let j=0;j<3;j++) {
      const a=s*(3.56+j*3.98);
      box('iron',iron,a,5.28,-64.24,.75,10.56,1.67);
      box('iron',bronze,a,5.29,-63.36,.23,10.63,.14);
      for(let k=0;k<6;k++) box('iron',dark,a,.95+k*1.76,-63.27,.16,.16,.09);
      box('stone',stone,a,.54,-64.37,1.63,1.08,2.27);
    }
    wreath(s*5.45,7.86,-63.22,1.5);
    jewel(s*5.45,7.86,-63.22,.45,true);
    lamp(s*3.63,3,-63.11);
    for(const k of [.42,2.87,4.3]) box('iron',iron,s*1.53,k,-63.92,2.99,.21,.23);
  }
  box('iron',iron,0,5.12,-65.49,5.91,10.46,2.52);
  for(let i=-8;i<9;i++) {
    const x=i*.32,h=4.47+Math.sqrt(2.74*2.74-x*x);
    box('wood',oak,x,h/2,-64.1,.306,h,.27);
    for(const y of [.42,2.87,4.3]) box('iron',bronze,x,y,-63.789,.074,.074,.043);
  }
  box('iron',iron,0,3.58,-63.95,.16,7.16,.18);
  arch(-64.17,2.73,4.47,.81,1.67,'iron',iron);
  arch(-63.37,2.79,4.47,.18,.32,'iron',bronze);
  const axle=(y,z,diam,depth,col)=>drum('iron',col,0,y,z,diam,depth,'round',Math.PI/2);
  function rose(y,z,r) {
    axle(y,z,r*1.89,.55,bronze);
    axle(y,z+.19,r*1.73,.32,0x1f4159);
    for(let k=0;k<16;k++) {
      const a=k*TAU/16;
      const at=(w,d,depth=.38)=>[Math.sin(a+w)*r*d,y+Math.cos(a+w)*r*d,z+depth];
      const tip=k%4===0?1.41:k%2===0?1.14:.79;
      face('iron',0xffd997,[at(0,.16),at(.18,.51),at(0,tip),at(0,.5,.5)]);
      face('iron',0xba7740,[at(0,.16),at(-.18,.51),at(0,tip),at(0,.5,.5)]);
      face('glow',k%2?0x72d3e9:0xffbe51,[at(.196,.46),at(.12,.69),at(.196,.82),at(.27,.69)]);
    }
    axle(y,z+.38,r*.65,.24,bronze);
    axle(y,z+.46,r*.38,.18,teal);
    box('glow',0xffde8e,0,y,z+.61,r*.18,r*.18,.15,0,0,Math.PI/4);
  }

  // A shallow roof ties both wings together. The rose sits on its own
  // stepped pediment rather than floating in front of the offset spire.
  box('stone',stone,0,5.29,-70.24,29.5,10.61,9.7);
  for(const side of [-1,1]){
    box('roof',teal,0,11.18,-70.24+side*2.98,29.98,.39,6.48,side*.255);
    box('iron',bronze,0,10.45,-70.24+side*6.05,30.12,.22,.21);
  }
  box('iron',bronze,0,12,-70.24,30.22,.2,.36);
  drum('stone',cream,0,10,-65.52,6.04,2.72,'round',TAU/4);
  rose(10.32,-63.96,2.39);
  rose(2.89,-63.55,.72);
  groundShadow(0,-63.64,21.55,5.67);

  // Jagged granite ridges with broken snow lines beyond the ridge.
  function ridge(x,z,height,radius) {
    const peak=[x+radius*(rand()-.5),height,z+radius*(rand()-.5)];
    const count=13;
    const corners=Array.from({length:count},(_,i)=>{
      const a=i*TAU/count,r=radius*(.73+rand()*.55);
      const base=[x+Math.cos(a)*r,-21,z+Math.sin(a)*r];
      function spur(t,spread) {
        const reach=spread*r;
        return [peak[0]+(x-peak[0])*t+Math.cos(a)*reach,height+(-21-height)*t,
          peak[2]+(z-peak[2])*t+Math.sin(a)*reach];
      }
      return [base,spur(.42+rand()*.19,.47+rand()*.28),spur(.14+rand()*.21,.14+rand()*.18),
        spur(.05+rand()*.06,.04+rand()*.13)];
    });
    for(let j=0;j<count;j++) {
      const [a,b,e,g]=corners[j], [c,d,f,h]=corners[(j+1)%count];
      const stone=pick([0x4b656f,0x556670,0x517070]);
      const snow=height>16?0xdef0ed:0x759399;
      face('paint',stone,[a,c,d,b],null,null,[.34,.32,.89,.86]);
      face('paint',stone,[b,d,e],null,null,[.86,.89,1.1]);
      face('paint',stone,[d,e,f],null,null,[.89,1.1,1.2]);
      face('paint',snow,[e,f,g],null,null,[.77,.7,1]);
      face('paint',rand()<.18?stone:snow,[f,g,h]);
      face('paint',snow,[g,h,peak]);
    }
  }
  for(const s of [-1,1]) {
    for(let j=0;j<14;j++) ridge(s*(65+rand()*16),24-j*9.5,11+rand()*26,17+rand()*5);
    for(let j=0;j<9;j++) ridge(s*(64+rand()*11),7-j*10,-1+rand()*13,12+rand()*5);
    for(let j=0;j<5;j++) ridge(s*(6+j*10),-96+rand()*6,6+j*4+rand()*6,17);

    // 外圈鋼肋位於頭頂，山脊與湖面之間保留完整的天空。
    for(const z of [-25,-66]){
      for(const y of [37,38.7]) box('iron',iron,s*39,y,z,78,.4,.67);
      for(let j=0;j<26;j++){
        const a=s*j*3;
        strut('iron',iron,[a,j%2?37:38.7,z],[a+3*s,j%2?38.7:37,z],.24);
      }
    }
  }
  // 月桂枝從花台或原有的護欄長出。先完成碰撞配置，節慶細節用獨立的亂數序列。
  seed=5414;
  function laurel(x,y,z,s) {
    const d=-Math.sign(x);
    const at=(a,b,c)=>[x+a*d*s,y+b*s,z+c*s];
    const fork=at(.11,1.54,0), joint=at(.43,2.43,.12);
    const near=z>-20;
    if(near)garden.trunk(at,z);
    else{
      strut('wood',dark,at(0,-.16,0),fork,.31*s,.27*s);
      strut('wood',0x683938,at(.09,1.44,0),joint,.24*s);
    }
    for(let k=0;k<14;k++){
      const a=2.4*k, r=k<9?1.04+rand()*.39:.46+rand()*.47;
      const u=(near&&z>8?-.17:.31)+Math.cos(a)*r, v=Math.sin(a)*r;
      const b=3.33+k*.127+rand()*.32;
      const elbow=at(u*.79,b-.78,v*.68), tip=at(u,b,v);
      strut('wood',0x674539,k<3?fork:joint,elbow,.118*s);
      strut('wood',0x83523a,elbow,tip,.071*s);
      // Each shoot carries its own fan of amber leaves. Keep actual holes for backlight.
      const hue=pick([0xd27324,0xd99335,0xc47524,0xcd522d,0xc49a2c,0xc18b31]);
      for(let j=0;j<9;j++){
        const a=j*2.4+.12*k, r=.21+rand()*.57;
        const cx=u+Math.cos(a)*r,cy=b+rand()*.64-r*.41,cz=v+Math.sin(a)*r;
        if(near){
          // Two tapered crossing faces instead of a square beam for each fine twig.
          const end=at(cx,cy,cz);
          for(const [dx,dz] of [[.022,0],[0,.022]])
            face('wood',0x8c5d43,[at(u-dx,b,v-dz),at(u+dx,b,v+dz),end]);
          garden.spray(at,cx,cy,cz,a,hue);
          if(j%3===0)for(let i=0;i<5;i++){
            const q=a+2.4*i;
            garden.floret(at(cx+.32*Math.cos(a)+.093*Math.cos(q),cy+.024*i,cz+.32*Math.sin(a)+.093*Math.sin(q)),
              q,s*(.048+i*.005),i%2?0xffc04d:0xffefc2);
          }
        }
        for(let n=0;n<(near?23:15);n++){
          const q=a+rand()*5.63-.6,g=rand()*.31;
          const ox=cx+Math.cos(q)*g,oy=cy+rand()*.34-.2,oz=cz+Math.sin(q)*g;
          const l=(.18+rand()*.19)*(near?1:1.22),w=l*(.21+rand()*.24);
          const dip=l*(rand()*1.47-.9),twist=(rand()-.5)*w*1.9;
          const width=near?w*.73:w;
          const leaf=(t,k)=>at(ox+Math.cos(q)*l*t-Math.sin(q)*k*width,
            oy+dip*t+twist*k+(near?.079-.024*Math.abs(k):.05)*Math.sin(Math.PI*t),
            oz+Math.sin(q)*l*t+Math.cos(q)*k*width);
          const sun=1+(oy-b)*.51;
          const color=rand()<.52?hue:pick([0xffc33b,0xf68e20,0xf5b530,0xee8938,0xffd872]);
          if(near&&n%5===0)garden.blade('canopy',color,leaf,sun);
          else face(near?'canopy':'leaf',color,[leaf(0,0),leaf(.44,1),leaf(1,0),leaf(.47,-1)],
            null,null,[.61*sun,1.16*sun,1.47*sun,.84*sun]);
        }
      }
      if(k===0 || k===3 || k===5){
        const [xx,yy,zz]=tip, drop=.82+rand()*.71;
        strut('iron',bronze,tip,[xx,yy-drop,zz],.013);
        jewel(xx,yy-drop,zz,.18+.06*rand(),k===5);
      }
    }
    groundShadow(x+.29*d,z,4.3*s,3.74*s);
    if(near)patch('shade',0xffffff,x-1.22,z+.66,7.72*s,6.44*s,.037,7.72*s);
  }
  function jewel(x,y,z,r,cool=false){
    for(let j=0;j<6;j++){
      const at=k=>[x+r*Math.cos(k*TAU/6)*.63,y,z+r*Math.sin(k*TAU/6)*.63];
      for(const s of [-1,1]) face('glow',cool?pearl:fire,[at(j),at(j+1),[x,y+s*r*1.28,z]],null,null,[1,1,.38]);
    }
    for(const i of [-1,1]) drum('iron',gilt,x,y+i*r*.98,z,r*.63,.065,'cap');
    lights.push([x,y,z,5.87*r]);
  }
  treePots.forEach(([x,z],j)=>laurel(x,.53,z,j===0?.87:.92+.07*(j%2)));
  for(const [x,z,s] of [[-12.72,-31.72,1.47],[12.72,-31.75,1.74],[-12.72,-51.32,2.26],[12.72,-51.32,1.54],
    [12.72,-61.34,2.27],[-12.72,-61.7,1.61]]) laurel(x,-.05,z,s);
  // 串燈分掛左右，保留中央眺望塔門和鯨影的空隙。
  function strand(x,z,x2,z2,y,dip,n){
    const at=f=>[x+(x2-x)*f,y-4*f*(1-f)*dip,z+(z2-z)*f];
    for(let j=0;j<n;j++){
      const a=at(j/n),b=at((j+1)/n);
      strut('iron',bronze,a,b,.024);
      if(j%4===2) {
        const [u,v,w]=a;
        strut('iron',gilt,a,[u,v-.27,w],.012);
        jewel(u,v-.39,w,.155,j%12===6);
      } else if(j%2) {
        box('glow',fire,...a,.077,.077,.077,0,0,.79);
      }
    }
  }
  for(const s of [-1,1]){
    for(const [z,k] of [[9,1.7],[1.7,-5],[-5,-12.7],[-12.7,-18.9]]){
      if(s<0&&z===9)continue;
      if(s>0&&z===-5)continue;
      strand(s*4.7,z,s*4.7,k,4.55,.91,16);
    }
    strand(s*4.38,-18.37,s*7.45,-17.26,5.3,.82,12);
  }
  // The bunting follows the pavements, keeping the arch clear for the first whale pass.
  for(const s of [-1,1])for(const z of [8.61,-3.74,-10.76]){
    if(s<0&&z>0||s>0&&z===-3.74)continue;
    const knot=i=>{
      const f=i/14;
      return [s*(7.29-3.42*f),5.86-f*1.28-.86*Math.sin(Math.PI*f),z-f*4.18];
    };
    for(let i=0;i<14;i++){
      const a=knot(i),b=knot(i+1),c=knot(i+.5);
      c[1]-=.37+i%3*.057;
      strut('iron',bronze,a,b,.021);
      face('linen',[wine,0xf4ca69,marine,0xf5e3cd][i%4],[a,b,c],null,[0,0,.22]);
    }
  }

  // 北門的星帆鯨尾徽記。面向玩家來向，掛於門柱和角樓之間。
  const crest=(x,y,z,r)=>{
    drum('iron',gilt,x,y,z,2*r,.18,'round',Math.PI/2);
    drum('paint',0x124765,x,y,z+.13,1.86*r,.12,'round',Math.PI/2);
    for(const s of [-1,1]){
      const pt=(a,b,depth=.21)=>[x+a*r*s,y+b*r,z+depth];
      face('glow',0xfbe098,[pt(0,.06),pt(.29,.35),pt(.74,.38),pt(.36,.12,.35)]);
      face('glow',0xffad4f,[pt(0,.06),pt(.36,.12,.35),pt(.74,.38),pt(.43,-.045)]);
      face('glow',0xffcc66,[pt(0,.07),pt(.43,-.045),pt(.16,-.19,.31),pt(0,-.41)]);
      for(let k=0;k<9;k++){
        const a=k*.154;
        box('iron',gilt,...pt(.79*Math.sin(a),-.79*Math.cos(a)),r*.112,r*.049,.061,0,0,a*s);
      }
    }
    box('glow',pearl,x,y+.51*r,z+.23,.172*r,.172*r,.081,0,0,.785);
  };
  crest(4.64,4.35,-17.71,.85);
  for(const s of [-1,1]) {
    // 星形尖窗，將重複的平牆切出側廊深度。
    for(const x of [9.52,13.44]){
      box('iron',0x213a50,x*s,4.55,-63.86,2.81,8.8,.54);
      for(let j=-1;j<=1;j++){
        const u=x*s+j*.66, h=4.91-Math.abs(j)*.93;
        box('glow',j?0x27667f:0x3c9fa6,u,1.56+h*.5,-63.53,.56,h,.12);
        for(let i=-1;i<=1;i++)box('iron',gilt,u,4.13+i*1.17,-63.44,.38,.38,.12,0,0,.785);
        for(const k of [-1,1]) strut('iron',bronze,[u+k*.31,1.56+h,-63.53],[u,2.13+h,-63.53],.081);
      }
      box('stone',cream,x*s,1.43,-63.49,2.53,.21,.58);
      crest(x*s,7.53,-63.16,.76);
    }
    for(const [x,y] of [[7,10.41],[11.37,10.41],[15.21,10.41]]) {
      drum('stone',cream,s*x,y+1.34,-64,1.77,2.84);
      drum('roof',teal,s*x,y+4.49,-64,2.47,3.91,'cone');
      drum('iron',gilt,s*x,y+6.66,-64,.16,1.1);
      box('glow',fire,s*x,y+1.25,-63.06,.31,1.31,.03);
    }
    for(let k=0;k<26;k++){
      const x=s*(2.94+rand()*1.85), z=-23.8-rand()*36;
      if((s===1&&(Math.abs(z+38)<2||Math.abs(z+33.5)<1.72))||(s===-1&&(Math.abs(z+55)<1.8||Math.abs(z+26)<1.8)))continue;
      for(let j=0;j<17;j++){
        const [u,v]=vergeRoot(x+rand()*1.12-.56,z+rand()*1.34-.67), h=.145+rand()*.255;
        const c=pick([0x776dff,0xe2c2ff,0xd45e97,0xfaf0cb,0x86b3fe]);
        face('leaf',0x51864f,[[u-.026,0,v],[u+.026,0,v],[u+.06,h,v]]);
        for(let m=0;m<5;m++){
          const a=m*TAU/5,w=Math.cos(a)*.089,d=Math.sin(a)*.089;
          face('leaf',c,[[u+.06,h,v],[u+.06+w-d*.72,h+.09,v+d+w*.72],[u+.06+w+d*.72,h+.09,v+d-w*.72]],null,null,[.7,1.36,1.4]);
        }
      }
    }
  }
  // 山脊古道的嵌邊與落葉。
  for(let j=0;j<39;j++)for(const s of [-1,1]){
    const z=-21.48-j*1.02;
    box('iron',gilt,s*1.88,.013,z,.031,.007,.97);
    for(const d of [-1,1])box('iron',bronze,s*1.77,.013,z+d*.072,.052,.007,.22,0,d*s*.72);
  }
  for(let j=0;j<950;j++){
    const meadow=j>530;
    const x=(rand()<.5?-1:1)*(meadow?2.11:3.42)*(1-rand()**3);
    const z=meadow?-21-rand()*40:13-rand()*32;
    const a=rand()*TAU, d=.05+rand()*.085, u=d*Math.cos(a),v=d*Math.sin(a),y=meadow?.024:.012;
    face('leaf',pick([0xe7a43d,0xcd672b,0xf9c55b,0xc6873e]),
      [[x-u,y,z-v],[x-v*.48,y+.017,z+u*.48],[x+u,y,z+v],[x+v*.48,y+.01,z-u*.48]]);
  }
  for(const s of [-1,1]){
    // 塔門旁的月桂飾條。低處的葉紋呼應街角花樹，且不佔走道。
    for(const z of [-63.27,-18.37]) {
      const x=s*(z<-30?3.61:4.92);
      for(let k=0;k<7;k++){
        const d=k%2===1?1:-1, y=.53+k*.28;
        const pt=(a,b,f)=>[x+d*a,y+b,z+f];
        face('iron',gilt,[pt(0,0,.13),pt(.03,.25,.19),pt(.25,.38,.16),pt(.18,.09,.19)]);
      }
      box('iron',bronze,x,1.57,z+.13,.041,2.36,.039);
      for(const y of [.29,.42,2.67]) box('iron',bronze,x,y,z+.05,.69,.066,.18);
    }
    // 塔門雙扉的鉚接斜撐、金線與敲環。
    for(let i=0;i<2;i++){
      const center=1.36*s,y=1.61+i*2.01;
      const h=i===0?1.02:.51;
      for(const d of [-1,1]){
        const tip=[center,y+d*h,-63.901];
        for(const k of [-1,1]) strut('iron',bronze,tip,[center+k*1.12,y,-63.901],.041);
      }
      box('iron',dark,center,y,-63.86,.39,.39,.17,0,0,Math.PI/4);
      box('iron',gilt,center,y,-63.75,.28,.28,.081,0,0,Math.PI/4);
    }
    for(let k=0;k<16;k++) {
      const at=j=>[1.22*s+.157*Math.cos(j*TAU/16),1.45+.17*Math.sin(j*TAU/16),-63.64];
      strut('iron',bronze,at(k),at(k+1),.045);
    }
    box('iron',gilt,1.22*s,1.62,-63.69,.076,.076,.29);
  }
  // 雲崖古牆外緣的垂葉與遠岸冷杉，打斷單一的水平輪廓。
  for(let j=0;j<23;j++){
    const z=-9-j*3.1,x=49+rand()*6,h=rand()*1.55-2.46;
    rockySpur(x,z,h,6.56,true);
    for(let i=0;i<5;i++){
      const u=x+rand()*4-2, v=z+rand()*3-1.5, size=.52+rand()*.88;
      for(let k=0;k<3;k++){
        const y=h+(.61+k*1.21)*size;
        const tint=k===2?0x2d7363:0x205657;
        for(let m=0;m<5;m++){
          const at=a=>[u+Math.cos(a)*(1.17-k*.17)*size,y-size*.53,v+Math.sin(a)*(1.17-k*.17)*size];
          face('leaf',tint,[at(m*TAU/5),[u,y+2.16*size,v],at((m+1)*TAU/5)],null,null,[.35,1.32,.45]);
        }
      }
    }
  }
  for(let j=0;j<85;j++){
    const d=j%2?1:-1,z=-21-rand()*40,x=d*(12.79+rand()*.31);
    const span=rand()*1.36;
    for(let k=0;k<11;k++){
      const y=.36-k*.12*span;
      const u=x+.18*d*Math.sin(k*.7+j);
      const pt=(a,b,c)=>[u+a*d,y+b,z+c];
      face('leaf',k%4?0x75943a:0xffc12b,[pt(-.19,.025,-.24),pt(.17,.13,.07),pt(.24,-.16,.32),pt(-.12,.012,.02)]);
    }
  }
  // 支線留在花冠門南側，兩邊都能從主路走到。花窗內有高低兩排陶片。
  box('stone',cream,8.33,.49,-38,.87,.98,3.8);
  solid(8.33,-38,.87,3.8,.98);
  for(const sign of [-1,1]){
    const z=-38+sign*1.69;
    drum('stone',stone,8.33,1.43,z,.58,2.86);
    drum('stone',cream,8.33,2.87,z,.83,.32);
    jewel(8.33,3.33,z,.39);
    solid(8.33,z,.75,.75,3.38);
    flowers(7.76,.06,z,27,.87);
  }
  groundShadow(8.33,-38,2.07,5.18);
  const linen=createLinen(group,{box,strut,drum,face,groundShadow,solid},journal);
  flowerSlope({face,box,drum,solid});
  cliffSigns({face});
  gardenVerge({face});
  const wind=finish({joinCloth:true}),blossoms=meadow(group);
  const lake=new T.PlaneGeometry(91,129,91,4).rotateX(-Math.PI/2);
  lake.setAttribute('depth',new T.BufferAttribute(fillDepth(lake.attributes.position.array,0,x=>12.91-(x+45.5)),1));
  const water=createWaterMaterial(T,{preset:'harbor',deep:[.007,.077,.149],waveHeight:.048,
    waveScale:.057,ripple:.106,fresnel:.71,glint:239});
  // 在共用水面的法線取樣前加入局部風紋，避免規則波列從遠處看成方格。
  water.material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('vec2 p = vWorld.xz / uWaveScale;',`
      vec2 p = vWorld.xz / uWaveScale;
      vec2 gust = p*.115+vec2(.16,-.11)*uTime;
      p += 13.4*vec2(noiseW(gust),noiseW(gust.yx+2.7));
    `);
  };
  water.material.customProgramCacheKey=()=>'f054-lake-gust';
  const surface=new T.Mesh(lake,water.material);
  surface.name='星降湖';
  surface.position.set(45.5,-2.84,-41);group.add(surface);
  const sun=vector(1,.22,-.43);
  const breeze=atmosphere(group,lights,rand,sun);

  const eclipse=whaleShadow(group);
  const maps=typeof Path2D==='function'?[skin(rand),sail(rand)]:null;
  const adult=maps&&makeWhale(group,...maps,false,false,rand);
  const calf=maps&&makeWhale(group,...maps,true,false,rand);
  const day={sun,sky:new T.Color(.13,.37,.58)};
  const evening={sun,sky:new T.Color(.79,.32,.27)};
  function update(t,dt=0,p,phase,led=false,rush,path){
    blossoms(t,rush,p?.z??10,path);
    wind(t);linen.update(t);
    breeze(t,phase);
    water.update(dt,phase==='evening'?evening:day);

    // 交棒發生在舞會尾聲。重訪時保留首舞後的領隊。
    const a=t*.115-.29, u=Math.sin(a),v=Math.cos(a);
    eclipse(a,p,led);
    const pass=Number(led), turn=-Math.atan2(u,2*v);
    const lead=(pass-.5)*5.74;
    // Keep the pair in the clear patch of sky above the arch when seen
    // from town. The original close pass remains at the overlook.
    adult?.(t*1.45,21*u-lead*v,17.34+1.62*u*u,-41-5*v-3*pass,
      1.13,.42*u*v,turn-.21*pass,.16+.63*pass);
    calf?.(t*1.65+.74,21*u+lead*v,15.21+1.64*u*u,-38-6*v+2*pass,
      .72,.38*u*v,turn+.12,.32*(1-pass));
  }
  // A seven-second view from just beyond the east rail. Follow the pair across
  // the lake, leaving space for both flukes even in a portrait viewport.
  function overlook(camera,t,remaining,led){
    const progress=T.MathUtils.clamp(1-remaining/7,0,1);
    const narrow=T.MathUtils.clamp((1.28-camera.aspect)/.86,0,1);
    const reach=16.35+12*narrow, mid=-34.34;
    const crossing=(progress-.5)*(7.7-3.8*narrow);
    const lead=(led?-1:1)*(2.78-1.78*narrow);
    const turn=-Math.PI*.51+.12*Math.sin(progress*Math.PI);
    camera.position.set(12.66,1.94,mid);
    camera.lookAt(12.66+reach,3.6,mid+crossing*(.55+.26*narrow));
    adult?.(t*1.45,12.66+reach+.8,5.37+.49*Math.sin(3.2*progress),
      mid+crossing+lead,1.13,-.085+.11*progress,turn,led?.48:.16);
    calf?.(t*1.65+.74,12.66+reach-1.18,1.35+.36*Math.cos(progress*4.93),
      mid+crossing-lead,.72,.13*Math.cos(progress*4.6),turn-.094,led?.06:.29);
  }
  return {update,colliders,overlook,linen,height:petalHeight};
}

export { bake, atmosphere };
