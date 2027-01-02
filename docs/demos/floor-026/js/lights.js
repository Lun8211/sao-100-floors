// What shines when the sun is low: windows in the town and villages, the scout's lantern on its
// nightly round, and the railing at the rim, which catches the sunset as one thin line.
import * as THREE from 'three';
import { FLOOR_RADIUS, LANTERN_ROUTE } from './map.js';
import { FORMS } from './town-plan.js';
import { WINDOWS } from './windows.js';
import { shape, groundAt, randomFrom, curve, clamp, smooth } from './land.js';

export function createLights(scene, houses) {
  const random = randomFrom(71), at = [], who = [], close = []; // close: a lamp in the town, where you can walk up to it
  for (const h of houses) {
    if (h.form > 2) continue; const { w, d } = FORMS[h.form], town = h.name === 'bellwether', c = Math.cos(h.turn), s = Math.sin(h.turn), y = shape(h.x, h.z);
    const wake = random(); // everyone in a house goes to bed at about the same time
    for (const [x, z] of [[-w * .32, d / 2 + .35], [w * .34, d / 2 + .35], [-w * .32, -d / 2 - .35], [w * .34, -d / 2 - .35], [w / 2 + .35, 0], [-w / 2 - .35, 0]]) {
      if (random() < .42) continue;
      const one = [clamp(wake * .9 + .1 * random()), .8 + .5 * random(), 0, random()]; if (town) continue; // Bellwether's windows are its own; it takes its turn so that the villages stay as they were
      at.push(h.x + (x * c + z * s) * h.size, y + 1.85 * h.size, h.z + (z * c - x * s) * h.size); who.push(...one); close.push(0);
    }
  }
  for (const [x, z] of [[-6, 994], [6, 994], [-14, 1010], [14, 1010]]) { at.push(x, shape(x, z) + 3.2, z); who.push(.02, 1.5, 0, random()); close.push(0); } // lamps on the gate square
  for (const w of WINDOWS) if (w.lamp < 1) { at.push(w.x, w.y, w.z); who.push(w.lamp, w.size, 0, w.luck); close.push(1); }
  const lantern = at.length / 3; at.push(0, -500, 0); who.push(0, 1.7, 1, .5); close.push(0);

  const geometry = new THREE.BufferGeometry(), place = new THREE.Float32BufferAttribute(at, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', place); geometry.setAttribute('close', new THREE.Float32BufferAttribute(close, 1)); geometry.setAttribute('who', new THREE.Float32BufferAttribute(who, 4)); // when they go dark, size, lantern?, luck
  const uniforms = { uLamps: { value: 0 }, uLantern: { value: 0 }, uTime: { value: 0 }, uFar: { value: .0002 }, uPixels: { value: 1000 } };
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `
    attribute float close;attribute vec4 who;uniform float uLamps,uLantern,uTime,uFar,uPixels;varying vec3 vGlow;
    void main(){
      vec4 v=viewMatrix*vec4(position,1.);float far=-v.z,on=mix(smoothstep(who.x-.03,who.x+.03,uLamps),uLantern,who.z);
      // A window a kilometre away is smaller than a dot on the screen, so it is drawn as a small soft dot.
      float size=mix(2.2,3.4,who.z)*who.y*uPixels/far,least=mix(3.2,8.,who.z)*uPixels/1100.;
      gl_PointSize=clamp(size,least,60.);
      float flame=1.+.10*sin(uTime*(2.1+who.w*2.)+who.w*50.)+.06*sin(uTime*5.3+who.w*90.);
      vGlow=mix(vec3(1.,.44,.12),vec3(1.,.60,.23),who.w)*on*flame*mix(4.6,7.5,who.z)*exp(-pow(far*uFar,2.))*mix(.55,1.,clamp(size/least,0.,1.))*mix(1.,smoothstep(85.,170.,far),close); // close by, the window itself shines (house-look.js)
      gl_Position=on<.01?vec4(2.,2.,2.,1.):projectionMatrix*v;
    }`, fragmentShader: `
    varying vec3 vGlow;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;gl_FragColor=vec4(vGlow*(pow(1.-r,2.2)+.9*(1.-smoothstep(.20,.42,r))),1.);}` }));
  points.name = 'Windows and lantern'; points.frustumCulled = false; points.renderOrder = 4; scene.add(points);

  // The rim railing, 3.7 km away: a strip that is never thinner than a dot, so it stays one line.
  const n = 480, rail = new THREE.BufferGeometry(), spot = [], side = [], index = [], R = FLOOR_RADIUS - 15;
  for (let i = 0; i <= n; i++) { const a = i / n * 2 * Math.PI, x = R * Math.sin(a), z = R * Math.cos(a), y = shape(x, z) + 2.2; spot.push(x, y, z, x, y, z); side.push(-1, 1); if (i) index.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i, 2 * i + 1, 2 * i - 1); }
  rail.setAttribute('position', new THREE.Float32BufferAttribute(spot, 3)); rail.setAttribute('side', new THREE.Float32BufferAttribute(side, 1)); rail.setIndex(index);
  const steel = { uGold: { value: 0 }, uSun: { value: new THREE.Vector3() }, uSunColor: { value: new THREE.Color() }, uFog: { value: new THREE.Color() }, uFar: uniforms.uFar, uPixels: uniforms.uPixels };
  const railing = new THREE.Mesh(rail, new THREE.ShaderMaterial({ uniforms: steel, side: THREE.DoubleSide, transparent: true, depthWrite: false, vertexShader: `
    attribute float side;uniform float uPixels;varying vec3 vAt;
    void main(){vAt=position;vec4 v=viewMatrix*vec4(position,1.);v.y+=side*max(.55,.62*-v.z/uPixels);gl_Position=projectionMatrix*v;
      // The ground out there is drawn coarsely and would bury the line, so it is judged as if a little nearer.
      vec4 near=projectionMatrix*vec4(v.xyz*.86,1.);gl_Position.z=near.z/near.w*gl_Position.w;}`, fragmentShader: `
    uniform float uGold,uFar;uniform vec3 uSun,uSunColor,uFog;varying vec3 vAt;
    void main(){
      vec2 out_=normalize(vAt.xz),sun=normalize(uSun.xz+1e-5);float facing=dot(out_,sun);
      // Polished steel: brightest where it throws the low sun back at you, and right under the sun.
      float shine=.45+.55*max(pow(max(0.,-facing),1.5),pow(max(0.,facing),6.));
      vec3 gold=uSunColor*vec3(1.,.80,.55)*shine*uGold;float haze=exp(-pow(distance(vAt,cameraPosition)*uFar,2.));
      gl_FragColor=vec4(mix(uFog,uFog*.45,haze*.6)+gold,mix(.55,1.,min(1.,uGold)));
    }` }));
  railing.name = 'Rim railing'; railing.frustumCulled = false; railing.renderOrder = 2; scene.add(railing);

  // The scout walks the flock's trail the other way round, the same way every night. The round takes all
  // night, at about the 2.7 metres a second that map.yaml gives.
  const route = curve(LANTERN_ROUTE, { step: 12 }), long = [0]; for (let i = 1; i < route.length; i++) long.push(long[i - 1] + Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]));
  const total = long.at(-1), light = new THREE.Vector3();
  return {
    lantern: light, get lit() { return uniforms.uLantern.value; },
    /** scout: whoever carries the lantern (scout.js); without them it goes its round alone. */
    update(time, lit, fog, camera, height, day, player, scout) {
      uniforms.uTime.value = time; uniforms.uLamps.value = lit.lamps; uniforms.uFar.value = fog.density * .7; uniforms.uPixels.value = height * camera.projectionMatrix.elements[5] / 2;
      points.visible = lit.lamps > .01 || day.phase === 'night' || scout?.lit > 0;
      if (scout) { light.set(scout.lamp.x, scout.lamp.y - .17, scout.lamp.z); uniforms.uLantern.value = scout.lit; place.setXYZ(lantern, light.x, light.y, light.z); place.clearUpdateRanges(); place.addUpdateRange(lantern * 3, 3); place.needsUpdate = true; }
      else if (day.phase === 'night') {
        const gone = day.night * total; let i = 1; while (i < long.length - 1 && long[i] < gone) i++;
        const t = clamp((gone - long[i - 1]) / (long[i] - long[i - 1])), x = route[i - 1][0] + (route[i][0] - route[i - 1][0]) * t, z = route[i - 1][1] + (route[i][1] - route[i - 1][1]) * t;
        light.set(x, groundAt(x, z) + 1.6 + .05 * Math.sin(time * 3.4), z); place.setXYZ(lantern, light.x, light.y, light.z); place.clearUpdateRanges(); place.addUpdateRange(lantern * 3, 3); place.needsUpdate = true;
        // The scout isn't built yet, so the light goes out before you could walk up to an empty lantern.
        uniforms.uLantern.value = smooth(day.night, 0, .012) * (1 - smooth(day.night, .985, 1)) * smooth(Math.hypot(player.x - x, player.z - z), 45, 85);
      } else uniforms.uLantern.value = 0;
      steel.uGold.value = lit.gold * 1.5; steel.uSun.value.copy(lit.sunDir); steel.uSunColor.value.copy(lit.keyColor).multiplyScalar(lit.isMoon ? 0 : 1); steel.uFog.value.copy(fog.color);
    },
  };
}
