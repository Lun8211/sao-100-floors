// The shade of the Great Tree. The sun's own shadow only covers the ground around you, so the
// tree keeps a second, softer one: a picture of the tree taken from the sun, blurred the way real
// shade is (sharp beside a root, soft under high leaves). It is taken again only when the sun has
// moved, a little at a time so the page never stutters. Everything lit by the sun receives it, with nothing to set on each material.
import * as THREE from 'three';
import { HILLTOP } from './map.js';

const HALF = 77, MIDDLE = 34; // metres: half the width of the picture, and its centre above the hilltop
const SOURCE = 2048, SIZE = 1536;

// How much sky a spot on or near the hilltop can still see. The east side of the crown is bare.
export const crownSkyGLSL = `
  float crownSky(vec3 p){
    float r=length((p.xz-vec2(-7.,0.))*vec2(p.x>-7.?1.12:1.,1.)),low=1.-smoothstep(${(HILLTOP + 18).toFixed(1)},${(HILLTOP + 60).toFixed(1)},p.y);
    return 1.-.60*(1.-smoothstep(18.,104.,r))*low;
  }`;

// Three keeps its lighting code in named pieces. Two of them learn about the tree here, before
// any material is built. The second directional light gives no light: it only carries the picture.
let taught = false;
function teachThree() {
  if (taught) return; taught = true;
  const C = THREE.ShaderChunk, swap = (name, from, to) => {
    if (!C[name].includes(from)) throw new Error('three.js changed: ' + name);
    C[name] = C[name].replace(from, to);
  };
  C.shadowmap_pars_fragment += `
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 1
    #define HAS_TREE_SHADE
    // Share of sunlight left. deep: metres of leaves the light can still find a way through.
    float treeShade(float deep){
      vec3 c=vDirectionalShadowCoord[1].xyz;
      vec4 a=texture2D(directionalShadowMap[1],c.xy);
      float under=c.z-a.y/max(a.x,.001);
      // Leaves move and so does their shade, but the shade of a root beside you stays put.
      a=texture2D(directionalShadowMap[1],c.xy-directionalLights[1].color.xy*smoothstep(6.,30.,under));
      if(a.x<.004)return 1.;
      float behind=c.z-directionalLightShadows[1].shadowBias-a.y/a.x,spread=a.z/a.x;
      if(behind<=0.)return 1.;
      float v=max(spread*spread,.012),through=v/(v+behind*behind);
      if(deep>0.)through=max(through,exp(-behind/deep));
      return 1.-a.x*(1.-through);
    }
  #endif
  ${crownSkyGLSL}`;
  swap('lights_fragment_begin', `		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );`, `		#if UNROLLED_LOOP_INDEX == 0
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );`);
  swap('lights_fragment_begin', `		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_RECT_AREA_LIGHTS`, `		#ifdef HAS_TREE_SHADE
			#ifdef LEAF_DEPTH
			directLight.color *= treeShade( LEAF_DEPTH );
			#else
			directLight.color *= treeShade( 0. );
			#endif
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
		#endif
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_RECT_AREA_LIGHTS`);
  C.lights_fragment_end += `
  #ifndef OWN_SKY
  {
    float open=crownSky(cameraPosition-vViewPosition*mat3(viewMatrix));
    reflectedLight.indirectDiffuse*=open;reflectedLight.indirectSpecular*=open;
  }
  #endif`;
}
teachThree();

export function createShade(renderer, scene, foot) {
  const shadeScene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-HALF, HALF, HALF, -HALF, 1, 400);
  const light = new THREE.DirectionalLight(0x000000, 1), middle = new THREE.Vector3(0, foot + MIDDLE, 0);
  light.name = 'Shade of the tree'; light.castShadow = true; light.shadow.autoUpdate = false; light.shadow.bias = .32; light.shadow.normalBias = .10;
  scene.add(light, light.target);

  const half = THREE.HalfFloatType;
  const first = new THREE.WebGLRenderTarget(SOURCE, SOURCE, { type: half, format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const soft = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: half, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  light.shadow.map = soft; light.shadow.mapSize.set(SIZE, SIZE);

  const spread = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uFirst: { value: first.texture }, uUp: { value: new THREE.Vector2() } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `
    varying vec2 vUv;uniform sampler2D uFirst;uniform vec2 uUp; // how much one metre up the picture, and one toward the sun, rise in the world
    void main(){
      vec4 sum=vec4(0.);float all=0.;
      for(int i=0;i<72;i++){
        float r=sqrt((float(i)+.5)/72.),a=float(i)*2.39996;vec2 o=vec2(cos(a),sin(a))*r*.62;
        vec2 at=vUv+o/${(2 * HALF).toFixed(1)};vec2 hit=texture2D(uFirst,at).rg;
        // The sun is half a degree wide, so shade softens with the height of what casts it.
        float high=max(0.,${MIDDLE.toFixed(1)}+(at.y-.5)*${(2 * HALF).toFixed(1)}*uUp.x-hit.x*uUp.y),blur=clamp(high/max(uUp.y,.12)*.0056,.07,.62);
        float w=hit.g>.5?1.-smoothstep(blur*.8,blur*1.05,r*.62):1.;
        all+=w;if(hit.g>.5)sum+=w*vec4(1.,hit.x,hit.x*hit.x,0.);
      }
      if(sum.x<=0.){gl_FragColor=vec4(0.);return;}
      float mean=sum.y/sum.x,cover=min(1.,sum.x/all);
      vec2 e=min(vUv,1.-vUv);cover*=smoothstep(0.,.01,min(e.x,e.y));
      gl_FragColor=vec4(cover,cover*mean,cover*sqrt(max(0.,sum.z/sum.x-mean*mean)),1.);
    }` });
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), spread), stage = new THREE.Scene();
  quad.frustumCulled = false; stage.add(quad);
  // The finished picture stays in use while the next one is made beside it, a strip each frame.
  const STRIPS = 6, spare = soft.clone(), next = new THREE.Matrix4(), toward = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), nx = new THREE.Vector3(), ny = new THREE.Vector3(), nz = new THREE.Vector3(), old = new THREE.Color();
  let front = soft, back = spare, strip = -1;
  function begin(direction) { // the tree as the sun sees it
    toward.copy(direction).normalize();
    camera.position.copy(middle).addScaledVector(toward, 200); camera.up.set(0, 1, 0); if (Math.abs(toward.y) > .995) camera.up.set(0, 0, -1);
    camera.lookAt(middle); camera.updateMatrixWorld(); camera.matrixWorld.extractBasis(nx, ny, nz);
    const k = 1 / (2 * HALF);
    next.set( // to picture x, picture y, and metres away from the sun
      nx.x * k, nx.y * k, nx.z * k, .5 - nx.dot(middle) * k, ny.x * k, ny.y * k, ny.z * k, .5 - ny.dot(middle) * k,
      -nz.x, -nz.y, -nz.z, nz.dot(middle), 0, 0, 0, 1);
    spread.uniforms.uUp.value.set(ny.y, nz.y);
    const target = renderer.getRenderTarget(), alpha = renderer.getClearAlpha(); renderer.getClearColor(old);
    renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(first); renderer.clear(); renderer.render(shadeScene, camera);
    renderer.setRenderTarget(target); renderer.setClearColor(old, alpha); strip = 0;
  }
  function soften(count) { // blur a few strips; after the last one the new picture takes over
    const target = renderer.getRenderTarget(), tall = Math.ceil(SIZE / STRIPS);
    for (; count > 0 && strip < STRIPS; count--, strip++) {
      back.scissorTest = true; back.scissor.set(0, strip * tall, SIZE, tall); back.texture.generateMipmaps = strip === STRIPS - 1;
      renderer.setRenderTarget(back); renderer.render(stage, flat);
    }
    renderer.setRenderTarget(target);
    if (strip < STRIPS) return;
    [front, back] = [back, front]; strip = -1; light.shadow.map = front; light.shadow.matrix.copy(next); X.copy(nx); Y.copy(ny); shade.taken++;
  }
  const last = new THREE.Vector3();
  const shade = {
    light, taken: 0, scene: shadeScene, get soft() { return front; },
    // Materials that draw the tree into the picture write this: metres from the middle, away from the sun.
    depth: 'gl_FragColor=vec4(gl_FragCoord.z*399.-199.,1.,0.,1.);',
    update(direction, sway, mist = 0) {
      const turned = last.dot(direction);
      if (turned < .998) { last.copy(direction).normalize(); begin(last); soften(STRIPS); } // a jump, or the first picture: all at once
      else if (strip >= 0) soften(1);
      else if (turned < .9999994) { last.copy(direction).normalize(); begin(last); } // a sixteenth of a degree
      const k = .7 / (2 * HALF); light.color.setRGB(sway.dot(X) * k, sway.dot(Y) * k, mist); // the third number is the mist (mist.js)
    },
    again() { last.set(0, 0, 0); },
    dispose() { first.dispose(); soft.dispose(); spare.dispose(); spread.dispose(); quad.geometry.dispose(); scene.remove(light, light.target); },
  };
  return shade;
}
