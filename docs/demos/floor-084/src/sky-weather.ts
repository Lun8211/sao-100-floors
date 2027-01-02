// AI-assisted original floor implementation for @Angus20030.
// Real-time day and night, and changing weather (clear, overcast, rain, snow).
//
// Time follows the player's local clock: the sun rises in the east (+x), crosses
// the south and sets in the west behind the royal city; at night a cool moon
// lights the ring, the Milky Way comes out and the city's lamps carry the scene,
// as in the floor keeper's concept art. Weather changes every 30 minutes from a
// seed on the clock, so everyone playing at the same time sees the same sky, and
// winter months snow more often. The menu can pin either one.
//
// Everything is visual. Combat, wind on the bridge and the route are untouched.
// Other modules read the shared uniforms in `atmosphere` (TSL), so materials,
// clouds and stars follow without being rebuilt.
import * as THREE from 'three/webgpu';
import {
  attribute, cameraPosition, color as tslColor, float, mod, normalize, sin, step, time, uniform, vec3,
} from 'three/tsl';

export type TimeMode = 'real' | 'day' | 'dusk' | 'night';
export type WeatherMode = 'auto' | 'clear' | 'cloudy' | 'rain' | 'snow';
type Weather = Exclude<WeatherMode, 'auto'>;

/** Shared, per-frame atmosphere values read by materials and scenery. */
export const atmosphere = {
  night: uniform(0),            // 0 full day … 1 full night
  overcast: uniform(0),         // cloud cover
  wet: uniform(0),              // wet ground (rain)
  snow: uniform(0),             // settled snow on upward faces
  stars: uniform(0),            // star and Milky Way visibility
  lamp: uniform(1),             // city lamp brightness multiplier
  skyTop: uniform(new THREE.Color(0x111b34)),
  skyLow: uniform(new THREE.Color(0x233954)),
  skyHaze: uniform(new THREE.Color(0xc69271)),
  fogColor: uniform(new THREE.Color(0x43536c)),
  fogNear: uniform(110),
  fogFar: uniform(1150),
  cloudLit: uniform(new THREE.Color(1, 1, 1)),
  cloudShade: uniform(new THREE.Color(1, 1, 1)),
};

/** Colour uniforms typed as vec3 nodes, for multiplying TSL colours. */
export const cloudLit = atmosphere.cloudLit as unknown as THREE.Node<'vec3'>;
export const cloudShade = atmosphere.cloudShade as unknown as THREE.Node<'vec3'>;

export const WEATHER_NAMES: Record<Weather, string> = { clear: '晴', cloudy: '陰', rain: '雨', snow: '雪' };

// --- weather schedule ------------------------------------------------------
function hash(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
export function scheduledWeather(date: Date): Weather {
  const slot = Math.floor(date.getTime() / 60000 / 30);
  const month = date.getMonth();
  const winter = month === 11 || month <= 1;
  const summer = month >= 5 && month <= 7;
  // clear, cloudy, rain, snow
  const odds = winter ? [.38, .27, .15, .20] : summer ? [.55, .2, .25, 0] : [.5, .25, .2, .05];
  let u = hash(slot);
  const kinds: Weather[] = ['clear', 'cloudy', 'rain', 'snow'];
  for (let i = 0; i < 4; i++) { if (u < odds[i]) return kinds[i]; u -= odds[i]; }
  return 'clear';
}

// --- colour helpers ---------------------------------------------------------
const c = (hex: number) => new THREE.Color(hex);
const mixColor = (out: THREE.Color, a: THREE.Color, b: THREE.Color, t: number) => out.copy(a).lerp(b, THREE.MathUtils.clamp(t, 0, 1));
const SKY = {
  day: { top: c(0x3f6fae), low: c(0x8db4dc), haze: c(0xd9e3ee), fog: c(0x9fb4c9) },
  dusk: { top: c(0x111b34), low: c(0x233954), haze: c(0xc69271), fog: c(0x43536c) },
  night: { top: c(0x050a18), low: c(0x0d1630), haze: c(0x24304e), fog: c(0x141c30) },
  grey: { top: c(0x5c636d), low: c(0x7c838c), haze: c(0x9aa0a6), fog: c(0x7d848c) },
  greyNight: { top: c(0x0f1218), low: c(0x1a1e26), haze: c(0x262a33), fog: c(0x1c2028) },
};

export interface SkyRig {
  sun: THREE.DirectionalLight;
  hemisphere: THREE.HemisphereLight;
  scene: THREE.Scene;
  renderer: THREE.WebGPURenderer;
}

export function createSkyWeather(rig: SkyRig, economical: boolean) {
  const { sun, hemisphere, scene, renderer } = rig;

  // ---------- moon ----------
  const moonMaterial = new THREE.MeshBasicNodeMaterial({ color: 0xf2eedf, fog: false, transparent: true });
  const moonGlow = new THREE.MeshBasicNodeMaterial({ color: 0x8fa4d8, fog: false, transparent: true, opacity: .18, depthWrite: false, blending: THREE.AdditiveBlending });
  const moon = new THREE.Group();
  moon.add(new THREE.Mesh(new THREE.SphereGeometry(9, 24, 16), moonMaterial), new THREE.Mesh(new THREE.SphereGeometry(22, 24, 16), moonGlow));
  moon.renderOrder = -3;
  scene.add(moon);

  // ---------- precipitation: drops drawn around the camera, animated on the GPU ----------
  function precipitation(count: number, snowy: boolean) {
    const corners = [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]];
    const corner = new Float32Array(count * 12), seed = new Float32Array(count * 24), position = new Float32Array(count * 18);
    let s = 9173 + (snowy ? 1 : 0);
    const rand = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < count; i++) {
      const r = [rand(), rand(), rand(), rand()];
      for (let k = 0; k < 6; k++) {
        corner.set(corners[k], (i * 6 + k) * 2);
        seed.set(r, (i * 6 + k) * 4);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('corner', new THREE.BufferAttribute(corner, 2));
    geometry.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    const amount = uniform(0);
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const sd = attribute('seed', 'vec4'), cr = attribute('corner', 'vec2');
    const size = snowy ? 34 : 30, height = snowy ? 22 : 20;
    const speed = snowy ? 1.4 : 19;
    const fall = time.mul(speed * (snowy ? 1 : .85)).mul(sd.w.mul(.4).add(.8));
    const drift = vec3(snowy ? sin(time.mul(.9).add(sd.w.mul(30))).mul(.7) : fall.mul(.12), 0, snowy ? sin(time.mul(.7).add(sd.x.mul(20))).mul(.5) : 0);
    const base = vec3(sd.x.mul(size), sd.y.mul(height), sd.z.mul(size)).add(drift);
    const wrapped = vec3(
      mod(base.x.sub(cameraPosition.x).add(size / 2), size).sub(size / 2).add(cameraPosition.x),
      mod(base.y.sub(fall).sub(cameraPosition.y).add(height / 2), height).sub(height / 2).add(cameraPosition.y),
      mod(base.z.sub(cameraPosition.z).add(size / 2), size).sub(size / 2).add(cameraPosition.z),
    );
    const toCam = wrapped.sub(cameraPosition);
    const right = normalize(vec3(toCam.z.negate(), 0, toCam.x));
    const visible = step(sd.w, amount);
    const width = snowy ? .055 : .012, length = snowy ? .11 : .62;
    const up = snowy ? vec3(0, 1, 0) : normalize(vec3(.12, 1, 0));
    material.positionNode = wrapped
      .add(right.mul(cr.x.mul(width).mul(visible)))
      .add(up.mul(cr.y.sub(snowy ? .5 : 0).mul(length).mul(visible)));
    material.colorNode = snowy ? tslColor(0xf4f7fb) : tslColor(0xb9c7d6);
    material.opacityNode = float(snowy ? .9 : .42).mul(atmosphere.night.mul(-.35).add(1));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    scene.add(mesh);
    return amount;
  }
  const rainAmount = precipitation(economical ? 2600 : 6000, false);
  const snowAmount = precipitation(economical ? 1600 : 3600, true);

  // ---------- state ----------
  const state = { overcast: 0, rain: 0, snowFall: 0, wet: 0, cover: 0, weather: 'clear' as Weather, hour: 18 };
  let primed = false;
  const light = new THREE.Color(), tmp = new THREE.Color();
  const sunDir = new THREE.Vector3(), moonDir = new THREE.Vector3(.35, .62, -.7).normalize();
  const SUN_LOW = c(0xff9a55), SUN_HIGH = c(0xfff0d8), MOON = c(0x9fb6ea);

  function hourFor(mode: TimeMode, date: Date) {
    if (mode === 'day') return 12.5;
    if (mode === 'dusk') return 17.6;
    if (mode === 'night') return 22;
    return date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
  }

  function update(dt: number, timeMode: TimeMode, weatherMode: WeatherMode, now = new Date()) {
    const hour = hourFor(timeMode, now);
    state.hour = hour;
    const weather = weatherMode === 'auto' ? scheduledWeather(now) : weatherMode;
    state.weather = weather;
    const target = {
      overcast: weather === 'clear' ? 0 : weather === 'cloudy' ? .85 : weather === 'rain' ? 1 : .75,
      rain: weather === 'rain' ? 1 : 0,
      snowFall: weather === 'snow' ? 1 : 0,
      wet: weather === 'rain' ? 1 : 0,
      cover: weather === 'snow' ? .62 : 0,
    };
    // weather eases in over ~20 s; puddles and snow cover build and fade slower
    const ease = (from: number, to: number, seconds: number) => from + (to - from) * Math.min(1, dt / seconds);
    if (!primed) { Object.assign(state, target); primed = true; }
    state.overcast = ease(state.overcast, target.overcast, 20);
    state.rain = ease(state.rain, target.rain, 12);
    state.snowFall = ease(state.snowFall, target.snowFall, 12);
    state.wet = ease(state.wet, target.wet, target.wet > state.wet ? 40 : 120);
    state.cover = ease(state.cover, target.cover, target.cover > state.cover ? 90 : 200);

    // sun path: rise 6:00 in the east, noon in the south, set 18:00 in the west
    const dayT = (hour - 6) / 12;
    const elevation = Math.sin(Math.PI * dayT) * THREE.MathUtils.degToRad(58);
    const azimuth = THREE.MathUtils.degToRad(-30 + dayT * 240);
    sunDir.set(Math.cos(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.sin(azimuth) * Math.cos(elevation));
    const elevDeg = THREE.MathUtils.radToDeg(elevation);
    const daylight = THREE.MathUtils.smoothstep(elevDeg, -6, 6);          // 0 night … 1 day
    const dusk = Math.max(0, 1 - Math.abs(elevDeg - 4) / 16) * daylight + (1 - daylight) * Math.max(0, 1 + elevDeg / 10);
    const night = 1 - daylight;
    const oc = state.overcast;

    // the directional light is the sun by day and the moon by night
    const lightDir = sunDir.clone().lerp(moonDir, night).normalize();
    sun.position.copy(lightDir).multiplyScalar(115);
    mixColor(light, SUN_LOW, SUN_HIGH, THREE.MathUtils.smoothstep(elevDeg, 3, 30));
    mixColor(light, light, MOON, night);
    sun.color.copy(light);
    sun.intensity = THREE.MathUtils.lerp(.42, 3.7, daylight) * (1 - .72 * oc);

    // sky colours: day → dusk → night, greyed by cloud
    const sky = atmosphere;
    const pick = (key: 'top' | 'low' | 'haze' | 'fog', out: THREE.Color) => {
      mixColor(out, SKY.day[key], SKY.dusk[key], Math.min(1, dusk * 1.3));
      mixColor(out, out, SKY.night[key], night);
      mixColor(tmp, SKY.grey[key], SKY.greyNight[key], night);
      mixColor(out, out, tmp, oc * .9);
    };
    pick('top', sky.skyTop.value); pick('low', sky.skyLow.value);
    pick('haze', sky.skyHaze.value); pick('fog', sky.fogColor.value);
    sky.fogNear.value = THREE.MathUtils.lerp(110, 26, Math.max(oc * .5, state.rain * .9, state.snowFall));
    sky.fogFar.value = THREE.MathUtils.lerp(1150, 360, Math.max(oc * .6, state.rain, state.snowFall));

    // fill light and reflections
    mixColor(hemisphere.color, c(0xa8c6ee), c(0x8aa2cf), dusk);
    mixColor(hemisphere.color, hemisphere.color, c(0x283a66), night);
    mixColor(hemisphere.color, hemisphere.color, c(0x9aa0a8), oc * (1 - night * .7));
    mixColor(hemisphere.groundColor, c(0x6e5a44), c(0x1c1712), night);
    hemisphere.intensity = THREE.MathUtils.lerp(.62, .36, dusk) * (1 - night * .62) + oc * .22 * (1 - night * .6);
    scene.environmentIntensity = THREE.MathUtils.lerp(.5, .12, night) * (1 - oc * .3);
    renderer.toneMappingExposure = THREE.MathUtils.lerp(.92, 1.02, night) + oc * .06;

    sky.night.value = night;
    sky.overcast.value = oc;
    sky.wet.value = state.wet;
    sky.snow.value = state.cover;
    sky.stars.value = night * (1 - oc * .95);
    sky.lamp.value = THREE.MathUtils.lerp(.75, 1.9, Math.max(night, oc * .5));
    mixColor(sky.cloudLit.value, c(0xffffff), c(0x5a6a94), night);
    mixColor(sky.cloudLit.value, sky.cloudLit.value, c(0x9a9ea6), oc * .7);
    mixColor(sky.cloudShade.value, c(0xffffff), c(0x3c4560), night);

    // moon in the sky at night
    moon.visible = night > .02;
    moon.position.copy(moonDir).multiplyScalar(400).add(new THREE.Vector3(124, 0, -60));
    moonMaterial.opacity = night * (1 - oc * .85);
    moonGlow.opacity = .18 * night * (1 - oc * .85);

    rainAmount.value = state.rain;
    snowAmount.value = state.snowFall;
  }

  function label() {
    const h = Math.floor(state.hour), m = Math.floor((state.hour - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} · ${WEATHER_NAMES[state.weather]}`;
  }
  return { update, label, state };
}
