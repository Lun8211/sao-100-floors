// Grass and wild flowers that travel with the camera. Every plant has a fixed place in the
// world; only the ones near you and in view are drawn. Wind comes from Floor 1's meadow.
import * as THREE from 'three';
import { blow } from '../../floor-001/vegetation/wind.js';
import { CELL, NEAR, grid, hash, groundAt } from './land.js';
import { TOWN_MAP } from './town-plan.js';
import { landUniforms, toneGLSL, pitGLSL, PATH_REACH } from './ground.js';

const shared = { uWalker: { value: new THREE.Vector3(0, -999, 0) }, uLies: { value: new THREE.Vector4() }, uAmbient: { value: new THREE.Color() } };

function clump(blades, fine, spread, wide, foot) {
  const position = [], normal = [], index = [];
  for (let i = 0; i < blades; i++) {
    const a = i * 2.39996 + .3, h = .62 + .38 * Math.sin(i * 5.7) ** 2, lean = spread * (.4 + .6 * Math.sin(i * 3.1) ** 2);
    const root = foot * Math.sqrt((i + .5) / blades), b = a + 2.6 * Math.sin(i * 9.1), ex = Math.cos(b), ez = Math.sin(b);
    const at = (t, s) => { const o = lean * t * t, w = wide * s; return [Math.cos(a) * root + ex * o - ez * w, h * t * (1 - .15 * t * t), Math.sin(a) * root + ez * o + ex * w]; };
    const k = position.length / 3, points = fine ? [at(0, .8), at(0, -.8), at(.5, .9), at(.5, -.9), at(1, 0)] : [at(0, 1), at(0, -1), at(1, 0)];
    for (const v of points) { position.push(...v); normal.push(.35 * Math.cos(a), 1, .35 * Math.sin(a)); }
    index.push(...(fine ? [0, 1, 2, 2, 1, 3, 2, 3, 4] : [0, 1, 2]).map(n => n + k));
  }
  return { position, normal, index };
}
// Three flowers on thin stems. Each head is one small square; the petals are cut out of it when drawn.
function blossom() {
  const position = [], normal = [], uv = [], index = [], put = (p, n, u) => { position.push(...p); normal.push(...n); uv.push(...u); return position.length / 3 - 1; };
  for (let i = 0; i < 3; i++) {
    const a = i * 2.2 + .4, x = .20 * Math.cos(a), z = .20 * Math.sin(a), h = .70 + .30 * Math.sin(i * 2.6 + 1), X = x * 1.35, Z = z * 1.35, up = [0, 1, 0], none = [9, 9];
    index.push(put([x - .006, 0, z], up, none), put([x + .006, 0, z], up, none), put([X, h, Z], up, none));
    const b = i * 2.9 + 1, lean = [.42 * Math.cos(b), .90, .42 * Math.sin(b)], [p, q, r, s] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(u => put([X, h, Z], lean, u));
    index.push(p, r, q, p, s, r);
  }
  return { position, normal, uv, index };
}

function material(kind) {
  const mat = new THREE.MeshLambertMaterial(kind === 'flower' ? { side: THREE.DoubleSide, alphaTest: .4, alphaToCoverage: true } : { side: THREE.DoubleSide });
  mat.customProgramCacheKey = () => 'f026-' + kind;
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, landUniforms, shared, mat.userData.own);
    shader.vertexShader = /* glsl */ `
      attribute vec4 seat;
      uniform float uSpan; uniform vec4 uBand; uniform vec2 uGrow; uniform vec2 uMiddle; uniform vec3 uWalker; uniform vec4 uLies;
      uniform highp sampler2D uHeight; uniform sampler2D uMask,uTown;
      varying vec2 vHead; varying float vBlade; varying vec3 vRoot; varying vec3 vHue; varying float vShade;
      uniform vec4 uPitNear[2],uPitNearMore[2];
      ${toneGLSL}${pitGLSL}
    ` + shader.vertexShader
      .replace('#include <beginnormal_vertex>', /* glsl */ `
        vec2 cell=floor((uMiddle-seat.xy)/uSpan+.5),root=seat.xy+cell*uSpan;
        float luck=fract(seat.z+turfHash(cell*1.7+3.)),turn=seat.w*6.2832+luck*3.;
        vec2 g=(root-vec2(${NEAR.left.toFixed(1)},${NEAR.front.toFixed(1)}))/${CELL.toFixed(2)};
        ivec2 c=ivec2(clamp(floor(g),vec2(0.),vec2(${grid.columns - 2}.,${grid.rows - 2}.))); vec2 f=g-vec2(c);
        vec2 h00=texelFetch(uHeight,c,0).rg,h10=texelFetch(uHeight,c+ivec2(1,0),0).rg,h01=texelFetch(uHeight,c+ivec2(0,1),0).rg,h11=texelFetch(uHeight,c+ivec2(1,1),0).rg;
        // The same two triangles the ground is made of.
        float y=f.x+f.y<=1.?h00.x+(h10.x-h00.x)*f.x+(h01.x-h00.x)*f.y:h11.x+(h01.x-h11.x)*(1.-f.x)+(h10.x-h11.x)*(1.-f.y);
        vec2 fall=vec2(h10.x-h00.x+h11.x-h01.x,h01.x-h00.x+h11.x-h10.x)/${(2 * CELL).toFixed(1)};
        float dip=mix(h00.y,h11.y,.5);
        vec4 worn=texture2D(uMask,(root-vec2(${NEAR.left.toFixed(1)},${NEAR.front.toFixed(1)})+.5)/vec2(${NEAR.right - NEAR.left + 1}.,${NEAR.back - NEAR.front + 1}.));
        float stray=(turfNoise(root*1.7)-.5)*.9+(turfNoise(root*.6)-.5)*.7;
        float room=worn.r<.01?1.:smoothstep(.55,1.75,(1.-worn.r)*${PATH_REACH.toFixed(1)}+stray);
        room*=1.-.62*(worn.g<.01?0.:1.-smoothstep(1.,4.5,(1.-worn.g)*${PATH_REACH.toFixed(1)}));
        room*=1.-smoothstep(.45,.8,worn.b);
        vec2 inTown=(root-vec2(${TOWN_MAP.left.toFixed(1)},${TOWN_MAP.top.toFixed(1)}))/${TOWN_MAP.size.toFixed(1)};
        if(inTown.x>0.&&inTown.x<1.&&inTown.y>0.&&inTown.y<1.){ // none on the streets or where people tread, and short beside them
          vec4 town=texture2D(uTown,inTown);float off=(128.-town.r*255.)/48.;
          room*=smoothstep(.10,.55,off+stray*.35)*(1.-smoothstep(.25,.7,town.b+stray*.2))*mix(.62,1.,smoothstep(.6,2.5,off));
        }
        for(int i=0;i<2;i++)if(uPitNear[i].w>0.){ // nothing grows on air
          float k=pitOut(root,uPitNear[i],uPitNearMore[i].x);
          vec2 d=root-uPitNear[i].xy;float turn=atan(d.y,d.x)-uPitNearMore[i].y; // and it parts along the crack
          if(k<1.3&&uPitNear[i].w<1.&&abs(atan(sin(turn),cos(turn)))/3.1416<uPitNear[i].w*1.25-.05)room*=smoothstep(.02,.075,abs(k-1.));
          if(uPitNear[i].w>=1.)room*=step(1.015,k);else y-=uPitNearMore[i].w*(1.-smoothstep(.5,1.,k));
        }
        float away=distance(vec3(root.x,y,root.y),cameraPosition);
        float band=smoothstep(uBand.x,uBand.y,away)*(1.-smoothstep(uBand.z,uBand.w,away));
        float stand=turfNoise(root*.083+31.),tuft=turfNoise(root*.41+50.);
        ca_sa=vec2(cos(turn),sin(turn));
        vec3 objectNormal=normal;
        objectNormal.xz=mat2(ca_sa.x,ca_sa.y,-ca_sa.y,ca_sa.x)*objectNormal.xz-fall;`)
      .replace('void main() {', 'vec2 ca_sa;\nvoid main() {')
      .replace('#include <begin_vertex>', kind === 'flower' ? /* glsl */ `
        float drift=turfNoise(root*.11+80.),homeward=1.-smoothstep(90.,360.,length(root));
        // A few everywhere, whole drifts of them around the tree.
        float open=step(1.-mix(.60*smoothstep(.52,.74,drift)+.035,.97*smoothstep(.22,.52,drift)+.16,homeward),luck)*band*step(.5,room);
        vHue=petalHue(root,seat.w);vHead=uv;
        vRoot=vec3(root.x,y,root.y);vBlade=position.y;vShade=1.;
        float size=open*(.20+.24*seat.z)*mix(.42,1.,smoothstep(16.,84.,length(root))); // low by the seat, so they don't hide the town
        vec3 transformed=vec3(mat2(ca_sa.x,ca_sa.y,-ca_sa.y,ca_sa.x)*position.xz*open*(1.+.02*away),0.).xzy;
        transformed.y=position.y*size;` : /* glsl */ `
        // Close-cropped turf, with taller stands the flocks have missed.
        float tall=uGrow.x*(.125+.075*seat.z+.33*smoothstep(.50,.80,stand)*(.35+.65*tuft)+.12*smoothstep(.55,.85,tuft))*room*band;
        tall*=mix(.52,1.,smoothstep(16.,78.,length(root))); // flocks rest here, so it stays short
        vHue=mix(vec3(1.),vec3(1.65,1.28,.95),step(1.-(.05+.12*smoothstep(.6,.85,stand)),luck))*(.86+.28*seat.z);
        vRoot=vec3(root.x,y,root.y);vBlade=position.y;vShade=.5+.5*smoothstep(.05,.45,tall);
        vec3 transformed=vec3(mat2(ca_sa.x,ca_sa.y,-ca_sa.y,ca_sa.x)*position.xz*(uGrow.y*(.72+.9*tall/uGrow.x))*step(.01,tall),0.).xzy;
        transformed.y=position.y*tall;`)
      .replace('#include <project_vertex>', /* glsl */ `
        float reach=position.y*position.y*transformed.y/max(position.y,.01);
        transformed.y+=dot(transformed.xz,fall)-.02;
        transformed.xz+=windWay*(gustAt(root)*.42-.05)*reach+vec2(sin(windClock*3.1+seat.z*40.),cos(windClock*2.6+seat.w*40.))*.05*reach;
        vec2 aside=root-uWalker.xz;float gap=length(aside),press=(1.-smoothstep(.2,.95,gap))*step(abs(uWalker.y-y),1.5);
        transformed.xz+=aside/max(gap,.01)*press*reach*.9;transformed.y*=1.-.5*press;
        if(uLies.w>0.){ // where the dog lies, it is pressed flat
          vec2 d=root-uLies.xy;d=vec2(d.x*cos(uLies.z)-d.y*sin(uLies.z),d.x*sin(uLies.z)+d.y*cos(uLies.z));float flat_=(1.-smoothstep(.55,1.25,length((d-vec2(0.,.06))/vec2(.40,.66))))*uLies.w;
          transformed.xz+=(root-uLies.xy)/max(length(root-uLies.xy),.05)*flat_*reach*.6;transformed.y*=1.-.86*flat_;
        }
        transformed+=vec3(root.x,y,root.y);
        ${kind === 'flower' ? `if(uv.x<2.){vec3 face=normalize(objectNormal),one=normalize(cross(face,vec3(.31,0.,.95))),two=cross(face,one);
          transformed+=(one*uv.x+two*uv.y)*open*(.040+.026*seat.z)*(1.+.045*away);}` : ''}
        #include <project_vertex>`);
    blow(shader);
    shader.fragmentShader = `varying vec2 vHead;varying float vBlade;varying vec3 vRoot;varying vec3 vHue;varying float vShade;uniform vec3 uAmbient;${toneGLSL}
` + shader.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);')
      .replace('#include <color_fragment>', kind === 'flower'
        ? `if(vHead.x>2.)diffuseColor.rgb=vec3(.05,.10,.02);
          else{ // five petals, each with a small notch at its tip
            float r=length(vHead),fold=abs(cos(atan(vHead.y,vHead.x)*2.5)),edge=.50+.46*pow(fold,.55)-.10*smoothstep(.965,1.,fold);
            diffuseColor.a=1.-smoothstep(edge-.03-fwidth(r),edge+.03+fwidth(r),r);
            diffuseColor.rgb=mix(vHue*vec3(.80,.52,.62),mix(vHue,vec3(.92,.84,.86),.30*r),smoothstep(.08,.62,r))*(.74+.26*fold);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.58,.16),1.-smoothstep(.13,.19,r));
          }`
        : 'float far=smoothstep(30.,46.,distance(vRoot,cameraPosition))*blushing(vRoot.xz)*.72;diffuseColor.rgb=cloudShade(vRoot.xz)*mix(turfTone(vRoot.xz,0.),petalHue(vRoot.xz,turfNoise(vRoot.xz*1.9+5.))*.92,far)*mix(vHue,vec3(1.),far)*mix(vec3(.86,.90,.80)*(1.25-.62*vShade),vec3(1.62,1.52,1.20),smoothstep(0.,.95,vBlade));')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse=(reflectedLight.indirectDiffuse+uAmbient*crownSky(vRoot)*BRDF_Lambert(diffuseColor.rgb))*(.62+.55*vBlade);
        #if NUM_DIR_LIGHTS > 0
          float back=pow(max(0.,-dot(geometryViewDir,directLight.direction)),3.),side=1.-abs(dot(normal,directLight.direction));
          reflectedLight.directDiffuse+=directLight.color*BRDF_Lambert(diffuseColor.rgb)*vec3(1.05,1.05,.62)*vBlade*(back*.9+side*side*.8);
        #endif`);
  };
  return mat;
}

function layer(scene, { name, kind = 'grass', shape, reach, step, band, grow = 1, wide = 1 }) {
  const span = reach * 1.42, n = Math.round(span / step), seats = new Float32Array(n * n * 4), s = span / n, patches = [], P = 8;
  // Plants are kept in square patches, so a patch behind you can be left out whole.
  for (let b = 0, k = 0; b < n; b += P) for (let a = 0; a < n; a += P) {
    const start = k, w = Math.min(P, n - a), h = Math.min(P, n - b);
    for (let j = b; j < b + h; j++) for (let i = a; i < a + w; i++, k += 4) {
      const r = m => hash(i * 7 + m, j * 13 + reach);
      seats.set([(i + r(1)) * s, (j + r(2)) * s, r(3), r(4)], k);
    }
    patches.push({ x: (a + w / 2) * s, z: (b + h / 2) * s, r: Math.hypot(w, h) * s / 2, half: Math.max(w, h) * s / 2, start, end: k });
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(shape.position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(shape.normal, 3));
  if (shape.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(shape.uv, 2));
  g.setIndex(shape.index);
  const shown = new THREE.InstancedBufferAttribute(new Float32Array(seats), 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('seat', shown);
  g.instanceCount = n * n;
  const mat = material(kind);
  mat.userData.own = { uSpan: { value: span }, uBand: { value: new THREE.Vector4(...band) }, uGrow: { value: new THREE.Vector2(grow, wide) } };
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = name; mesh.frustumCulled = false; mesh.receiveShadow = band[0] < 10; mesh.matrixAutoUpdate = false;
  scene.add(mesh);
  const middle = mat.userData.own.uMiddle = { value: new THREE.Vector2() }, ball = new THREE.Sphere(); let before = '';
  // Copy the patches the camera can see to the front of the list, and draw only those.
  function show(camera, view) {
    const { x: mx, y: mz } = middle.value, eye = camera.position, list = [];
    for (let i = 0; i < patches.length; i++) {
      const p = patches[i], x = p.x + Math.floor((mx - p.x) / span + .5) * span, z = p.z + Math.floor((mz - p.z) / span + .5) * span;
      // A patch on the edge of the square has some of its plants on the far side.
      const alsoX = Math.abs(x - mx) > span / 2 - p.half ? [0, x > mx ? -span : span] : [0], alsoZ = Math.abs(z - mz) > span / 2 - p.half ? [0, z > mz ? -span : span] : [0];
      test: for (const a of alsoX) for (const b of alsoZ) {
        if (Math.hypot(x + a - eye.x, z + b - eye.z) > band[3] + p.r) continue;
        ball.center.set(x + a, groundAt(x + a, z + b) + .3, z + b); ball.radius = p.r * 1.08 + .7;
        if (view.intersectsSphere(ball)) { list.push(i); break test; }
      }
    }
    const now = list.join(); if (now === before) return; before = now;
    let k = 0; for (const i of list) { const p = patches[i]; shown.array.set(seats.subarray(p.start, p.end), k); k += p.end - p.start; }
    g.instanceCount = k / 4; mesh.visible = k > 0;
    shown.clearUpdateRanges(); shown.addUpdateRange(0, k); shown.needsUpdate = true;
  }
  return { mesh, reach, middle, show };
}

export const skyLight = shared.uAmbient;
export function createGrass(scene, quality = 1) {
  const q = Math.sqrt(quality), layers = [
    layer(scene, { name: 'Grass near', shape: clump(8, true, .46, .0135, .22), reach: 14, step: .215 / q, band: [-2, -1, 8.5, 14] }),
    layer(scene, { name: 'Grass middle', shape: clump(7, false, .46, .022, .34), reach: 50, step: .47 / q, band: [7.5, 13, 34, 50], grow: 1.02, wide: 1.25 }),
    layer(scene, { name: 'Grass far', shape: clump(5, false, .50, .062, .80), reach: 150, step: 1.25 / q, band: [32, 48, 95, 150], grow: 1.12, wide: 1.6 }),
    layer(scene, { name: 'Flowers', kind: 'flower', shape: blossom(), reach: 46, step: .52 / q, band: [-2, -1, 34, 46] }),
  ];
  const ahead = new THREE.Vector3(), view = new THREE.Frustum(), both = new THREE.Matrix4();
  return {
    layers,
    /** dog: where Burr is; he flattens the grass when he lies down. */
    update(camera, player, light, dog) {
      shared.uWalker.value.copy(player); if (dog) shared.uLies.value.set(dog.x, dog.z, dog.facing, dog.lying);
      // Three gives plain leaf materials no light from the sky picture, so it is added here.
      shared.uAmbient.value.copy(light.hemiSky).multiplyScalar(light.hemiIntensity * .85);
      camera.getWorldDirection(ahead); ahead.y = 0; ahead.normalize();
      // Most plants stand in front of the camera, where you can see them.
      view.setFromProjectionMatrix(both.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const { middle, reach, show } of layers) { middle.value.set(camera.position.x + ahead.x * reach * .6, camera.position.z + ahead.z * reach * .6); show(camera, view); }
    },
  };
}
