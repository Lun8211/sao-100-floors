// Petals drifting down from the living side of the crown. One draw call; their paths are worked out
// on the graphics chip from the same clock as the wind.
import * as THREE from 'three';
import { hash } from './land.js';

export function createPetals(wind, count = 2400) {
  const seat = new Float32Array(count * 4), geometry = new THREE.InstancedBufferGeometry();
  for (let i = 0; i < count; i++) seat.set([hash(i, 1), hash(i, 2), hash(i, 3), hash(i, 4)], i * 4);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, -.05, -.34, 0, .5, 0, 0, -.05, .34, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]); geometry.setAttribute('seat', new THREE.InstancedBufferAttribute(seat, 4)); geometry.instanceCount = count;
  const material = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uFlutter: wind.uFlutter, uLight: { value: new THREE.Color() } }, vertexShader: `
    attribute vec4 seat;uniform vec2 uFlutter;varying vec3 vPink;
    void main(){
      float t=fract(seat.w+uFlutter.y*(.016+.010*seat.x)),a=seat.x*6.2832,r=sqrt(seat.y)*52.,high=20.+28.*seat.z;
      // Down in a slow spiral, leaning with the wind, a little below the hilltop where the slope falls away.
      vec3 c=vec3(r*cos(a)-8.,high*(1.-t)-5.*smoothstep(30.,80.,r)*t,r*sin(a));
      c.xz+=vec2(.86,.51)*t*(14.+16.*seat.z)+1.4*vec2(sin(t*21.+a),cos(t*17.+a*2.));
      float s=t*60.+a*3.,q=t*43.+a*5.;vec3 one=normalize(vec3(cos(s),.5*sin(q),sin(s))),two=normalize(cross(one,vec3(sin(q),1.,cos(s))));
      vPink=mix(vec3(.84,.46,.58),vec3(.90,.68,.75),seat.z)*(.55+.45*abs(two.y));
      // Real petals are too small to see from the path, so they are drawn a little larger far away.
      float far=length((modelViewMatrix*vec4(c,1.)).xyz),size=mix(.085,.34,smoothstep(3.,80.,far))*smoothstep(0.,.05,t);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(c+(one*position.x+two*position.y)*size,1.);
    }`, fragmentShader: 'uniform vec3 uLight;varying vec3 vPink;void main(){gl_FragColor=vec4(uLight*vPink,1.);}' });
  const mesh = new THREE.Mesh(geometry, material); mesh.name = 'Falling petals'; mesh.frustumCulled = false;
  return {
    mesh,
    update(light) {
      const u = material.uniforms.uLight.value, sky = light.hemiSky, k = Math.min(light.land, 1.7) * (1.95 / light.exposure) ** 1.6; // dimmer after sunset, so they aren't taken for stars or snow
      u.copy(light.keyColor).multiplyScalar(light.keyIntensity * .24);
      u.r += sky.r * k; u.g += sky.g * k; u.b += sky.b * k;
    },
  };
}
