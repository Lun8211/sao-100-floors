// The last step of each picture: a soft glow around bright things, then film-like colour.
import * as THREE from 'three';

const vertex = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
export function createPost(renderer) {
  const samples = Math.min(renderer.capabilities.maxSamples, 4), options = { type: THREE.HalfFloatType, depthBuffer: false };
  const picture = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples });
  const glow = [new THREE.WebGLRenderTarget(2, 2, options), new THREE.WebGLRenderTarget(2, 2, options)];
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), stage = new THREE.Scene();
  quad.frustumCulled = false; stage.add(quad);
  const pass = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader, depthTest: false, depthWrite: false });
  const bright = pass({ uMap: { value: picture.texture }, uTexel: { value: new THREE.Vector2() } }, `
    varying vec2 vUv;uniform sampler2D uMap;uniform vec2 uTexel;
    void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,mod(float(i),2.)*2.-1.)*uTexel;c+=min(texture2D(uMap,vUv+o).rgb,vec3(12.));}
      c*=.25;float l=dot(c,vec3(.3,.6,.1));gl_FragColor=vec4(c*smoothstep(.9,2.6,l),1.);}`);
  const blur = pass({ uMap: { value: null }, uStep: { value: new THREE.Vector2() } }, `
    varying vec2 vUv;uniform sampler2D uMap;uniform vec2 uStep;
    void main(){vec3 c=texture2D(uMap,vUv).rgb*.2;for(int i=1;i<=6;i++){float w=.135*exp(-float(i*i)/14.)*1.35;vec2 o=uStep*float(i);c+=(texture2D(uMap,vUv+o).rgb+texture2D(uMap,vUv-o).rgb)*w;}gl_FragColor=vec4(c,1.);}`);
  const finish = pass({ uMap: { value: picture.texture }, uGlow: { value: glow[0].texture }, uExposure: { value: 1.95 }, uDark: { value: 0 } }, `
    varying vec2 vUv;uniform sampler2D uMap,uGlow;uniform float uExposure,uDark;
    vec3 film(vec3 x){ // ACES fit, S. Hill
      x=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*x;
      x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);
      return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*x,0.,1.);}
    void main(){
      vec3 c=texture2D(uMap,vUv).rgb+texture2D(uGlow,vUv).rgb*.22;
      c=film(c*uExposure);
      c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));
      float l=dot(c,vec3(.3,.59,.11));
      c=mix(vec3(l),c,mix(1.10,.84,uDark))*mix(vec3(1.030,1.004,.962),vec3(.955,.995,1.050),uDark);
      c+=vec3(.010,.013,.022)*(1.-c);
      vec2 v=vUv-.5;c*=1.02-.20*dot(v,v);
      float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
      gl_FragColor=vec4(c+(n-.5)/255.,1.);}`);
  const size = new THREE.Vector2();
  const draw = (material, target) => { quad.material = material; renderer.setRenderTarget(target); renderer.render(stage, flat); };
  return {
    target: picture, finish,
    render(scene, camera, { exposure = 1.95, dark = 0 } = {}) {
      finish.uniforms.uExposure.value = exposure; finish.uniforms.uDark.value = dark;
      renderer.getDrawingBufferSize(size);
      if (picture.width !== size.x || picture.height !== size.y) {
        picture.setSize(size.x, size.y);
        for (const g of glow) g.setSize(Math.max(2, size.x >> 2), Math.max(2, size.y >> 2));
        bright.uniforms.uTexel.value.set(1 / size.x, 1 / size.y);
      }
      renderer.info.reset();
      renderer.setRenderTarget(picture); renderer.render(scene, camera);
      draw(bright, glow[0]);
      for (let i = 0; i < 2; i++) {
        blur.uniforms.uMap.value = glow[i].texture;
        blur.uniforms.uStep.value.set(i ? 0 : 1.6 / glow[0].width, i ? 1.6 / glow[0].height : 0);
        draw(blur, glow[1 - i]);
      }
      draw(finish, null);
    },
    dispose() { picture.dispose(); glow.forEach(g => g.dispose()); [bright, blur, finish].forEach(m => m.dispose()); quad.geometry.dispose(); },
  };
}
