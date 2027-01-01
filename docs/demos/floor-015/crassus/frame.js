// ai_assisted: true · human_reviewed: true
// How one frame of the hall is put together:
//   stone and flesh -> half-size pass (shade in corners, light hanging in the air) -> water and haze -> splashes and dust -> glow -> film.
// The water is worked out per pixel from the depth of the finished picture, so it lies against every broken stone exactly.
import * as THREE from 'three';

const VERT = 'varying vec2 uv0; void main(){ uv0 = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const SPACE = /* glsl */`
  uniform sampler2D tDepth; uniform mat4 uUnproj, uCam; uniform vec3 uEye;
  vec3 worldAt(vec2 uv, float d){ vec4 v = uUnproj * vec4(vec3(uv, d) * 2. - 1., 1.); return (uCam * vec4(v.xyz / v.w, 1.)).xyz; }
  float h12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`;

export const RIPPLES = 14, FIRES = 6;
const LEVELS = { cinema: { samples: 4, ao: 10, march: 16, ssr: 22, bloom: 4 }, balanced: { samples: 2, ao: 7, march: 11, ssr: 14, bloom: 4 }, fast: { samples: 0, ao: 0, march: 0, ssr: 0, bloom: 3 } };

export function createFrame(renderer, camera, sun, detail, mode = 'balanced') {
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), stage = new THREE.Scene(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; stage.add(quad);
  const mat = (uniforms, frag, more = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: 'varying vec2 uv0;\n' + frag, depthTest: false, depthWrite: false, toneMapped: false, ...more });
  const gl = renderer.getContext(), half = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')), type = half ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const v = (value) => ({ value });
  const see = { tDepth: v(null), uUnproj: v(new THREE.Matrix4()), uCam: v(new THREE.Matrix4()), uEye: v(new THREE.Vector3()) };
  const u = { // what the fight may play with
    time: v(0), water: v(0.03), swell: v(0.3), murk: v(new THREE.Color(0.02, 0.075, 0.075)), foam: v(0), haze: v(new THREE.Color(0.05, 0.075, 0.095)), hazeAt: v(new THREE.Vector4(0.011, 0.05, 0, 0)),
    sunDir: v(new THREE.Vector3(0, 1, 0)), sunCol: v(new THREE.Color(1, 0.86, 0.66)), beam: v(1), sky: v(new THREE.Color(0.55, 0.68, 0.75)),
    fires: v(Array.from({ length: FIRES }, () => new THREE.Vector4(0, -99, 0, 0))), fireCol: v(new THREE.Color(1, 0.42, 0.13)),
    ripples: v(Array.from({ length: RIPPLES }, () => new THREE.Vector4(0, 0, -99, 0))),
    shock: v(0), at: v(new THREE.Vector2(0.5, 0.5)), hurt: v(0), flash: v(0), tone: v(new THREE.Vector3(1, 1, 1)), exposure: v(1.15), fade: v(0), dim: v(0), rays: v(0.6)
  };
  let level = LEVELS[mode], main, second, small, small2, chain = [], ripple = 0, w = 0, h = 0, safeMsaa = true;
  const _size = new THREE.Vector2();

  const air = mat({ ...see, uTime: u.time, tShadow: v(null), uShadow: v(new THREE.Matrix4()), uSunDir: u.sunDir, uSunCol: u.sunCol, uBeam: u.beam, uFires: u.fires, uFireCol: u.fireCol, uProj: v(new THREE.Matrix4()), uView: v(new THREE.Matrix4()), uTexel: v(new THREE.Vector2()), uHazeAt: u.hazeAt }, `
    #include <packing>
    ${SPACE}
    uniform sampler2D tShadow; uniform mat4 uShadow, uProj, uView; uniform vec3 uSunDir, uSunCol, uFireCol; uniform vec4 uFires[${FIRES}], uHazeAt; uniform float uBeam, uTime; uniform vec2 uTexel;
    float n2(vec3 p){ return .5 + .25 * (sin(p.x * .31 + p.z * .17 + uTime * .13) + sin(p.y * .27 - p.x * .19 + uTime * .1) * sin(p.z * .33 + 2.)); }
    void main(){
      float d = texture2D(tDepth, uv0).x; vec3 p = worldAt(uv0, d); vec3 ray = p - uEye; float far = length(ray); ray /= far; float dith = h12(gl_FragCoord.xy); float ao = 1.;
      #if AO > 0
      if (d < 1.) {
        vec3 a = worldAt(uv0 + vec2(uTexel.x, 0.), texture2D(tDepth, uv0 + vec2(uTexel.x, 0.)).x) - p, a2 = p - worldAt(uv0 - vec2(uTexel.x, 0.), texture2D(tDepth, uv0 - vec2(uTexel.x, 0.)).x);
        vec3 b = worldAt(uv0 + vec2(0., uTexel.y), texture2D(tDepth, uv0 + vec2(0., uTexel.y)).x) - p, b2 = p - worldAt(uv0 - vec2(0., uTexel.y), texture2D(tDepth, uv0 - vec2(0., uTexel.y)).x);
        if (dot(a2, a2) < dot(a, a)) a = a2; if (dot(b2, b2) < dot(b, b)) b = b2; vec3 n = normalize(cross(a, b));
        float occ = 0., R = 1.5; vec3 q0 = p + n * (.02 + far * .0015);
        for (int i = 0; i < AO; i++) {
          float k = (float(i) + .5 + dith * .8) / float(AO), an = float(i) * 2.399 + dith * 6.283, z = 1. - k * .85, s = sqrt(1. - z * z); vec3 dir = vec3(cos(an) * s, sin(an) * s, z);
          vec3 t = normalize(abs(n.y) < .9 ? cross(n, vec3(0, 1, 0)) : cross(n, vec3(1, 0, 0))), bt = cross(n, t); vec3 q = q0 + (t * dir.x + bt * dir.y + n * dir.z) * R * k * k * 1.4 + n * .02;
          vec4 c = uProj * uView * vec4(q, 1.); vec2 at = c.xy / c.w * .5 + .5; vec3 hit = worldAt(at, texture2D(tDepth, at).x); float gap = distance(q, uEye) - distance(hit, uEye);
          occ += step(.015, gap) * (1. - smoothstep(R * .3, R * 1.6, distance(hit, p)));
        }
        ao = 1. - occ / float(AO); ao = mix(ao * ao * .55 + ao * .45, 1., smoothstep(60., 90., far));
      }
      #endif
      vec3 glow = vec3(0.); float reach = min(far, 95.);
      #if MARCH > 0
      { float st = reach / float(MARCH), sum = 0., g = .35 + .65 * pow(max(0., dot(ray, uSunDir)), 5.);
        for (int i = 0; i < MARCH; i++) { vec3 q = uEye + ray * st * (float(i) + dith); vec4 s = uShadow * vec4(q, 1.); s.xyz /= max(s.w, 1e-4);
          float lit = s.w > 0. && distance(s.xy, vec2(.5)) < .47 ? step(s.z - .0004, unpackRGBAToDepth(texture2D(tShadow, s.xy))) : 0.;
          sum += lit * n2(q * 1.7) * exp(-max(0., q.y - uHazeAt.z) * .012); }
        glow += uSunCol * uBeam * g * sum * st * .034; }
      #endif
      for (int i = 0; i < ${FIRES}; i++) { vec4 f = uFires[i]; if (f.w <= 0.) continue; vec3 o = uEye - f.xyz; float b = dot(ray, o), c = dot(o, o), s = 1. / sqrt(max(.05, c - b * b)); glow += uFireCol * f.w * s * (atan((reach + b) * s) - atan(b * s)) * .022; }
      gl_FragColor = vec4(glow, ao);
    }`, { defines: { AO: 0, MARCH: 0 } });
  const blur = mat({ ...see, tMap: v(null), uDir: v(new THREE.Vector2()), uNear: v(new THREE.Vector2()) }, `
    uniform sampler2D tMap, tDepth; uniform vec2 uDir, uNear; float lin(vec2 q){ float d = texture2D(tDepth, q).x; return uNear.x * uNear.y / (uNear.y - d * (uNear.y - uNear.x)); }
    void main(){ float z = lin(uv0), w = 0.; vec4 s = vec4(0.); for (int i = -2; i <= 2; i++) { vec2 q = uv0 + uDir * float(i); float k = exp(-float(i * i) * .3) * (exp(-abs(lin(q) - z) * 1.6 / (1. + z * .04)) + .001); s += texture2D(tMap, q) * k; w += k; } gl_FragColor = s / w; }`);
  const ssrPass = mat({ ...see, tColor: v(null), tDetail: v(detail), uTime: u.time, uWater: u.water, uSwell: u.swell, uProj: v(new THREE.Matrix4()), uView: v(new THREE.Matrix4()) }, `
    ${SPACE}
    uniform sampler2D tColor, tDetail; uniform mat4 uProj, uView; uniform float uTime, uWater, uSwell;
    void main(){
      if (uWater <= .05 || uEye.y <= uWater) { gl_FragColor = vec4(0.); return; }
      float d = texture2D(tDepth, uv0).x; vec3 p = worldAt(uv0, d), ray = p - uEye; float far = length(ray); ray /= far;
      float hit = (uWater - uEye.y) / ray.y;
      if (hit <= 0. || hit >= far) { gl_FragColor = vec4(0.); return; }
      vec3 s = uEye + ray * hit; float near = exp(-hit * .05);
      vec2 n = (texture2D(tDetail, s.xz * .043 + vec2(uTime * .012, uTime * .008)).xy + texture2D(tDetail, s.xz * .071 - vec2(uTime * .015, -uTime * .01)).xy - 1.) * .55 * uSwell * mix(.35, 1., near);
      vec3 N = normalize(vec3(n.x, 1., n.y)), R = reflect(ray, N); R.y = abs(R.y);
      #if SSR > 0
      float st = .35, t = st * (.4 + h12(gl_FragCoord.xy));
      for (int i = 0; i < SSR; i++) {
        vec3 q = s + R * t; vec4 cc = uProj * uView * vec4(q, 1.); if (cc.w <= 0.) break;
        vec2 at = cc.xy / cc.w * .5 + .5; if (at.x < 0. || at.x > 1. || at.y < 0. || at.y > 1.) break;
        vec3 w = worldAt(at, texture2D(tDepth, at).x); float gap = distance(q, uEye) - distance(w, uEye);
        if (gap > 0. && gap < st * 2.2 + .6) { vec2 e = smoothstep(vec2(0.), vec2(.09), at) * smoothstep(vec2(1.), vec2(.91), at); gl_FragColor = vec4(min(texture2D(tColor, at).rgb, vec3(6.)), e.x * e.y); return; }
        t += st; st *= 1.27;
      }
      #endif
      gl_FragColor = vec4(0.);
    }`, { defines: { SSR: 0 } });
  const sea = mat({ ...see, tShadow: air.uniforms.tShadow, uShadow: air.uniforms.uShadow, tColor: v(null), tAir: v(null), tSsr: v(null), uHasSsr: v(0), uTime: u.time, uWater: u.water, uSwell: u.swell, uMurk: u.murk, uFoam: u.foam, uHaze: u.haze, uHazeAt: u.hazeAt, uSunDir: u.sunDir, uSunCol: u.sunCol, uSky: u.sky, uRipples: u.ripples, tDetail: v(detail), uProj: v(new THREE.Matrix4()), uView: v(new THREE.Matrix4()), uFires: u.fires, uFireCol: u.fireCol, uBeam: u.beam }, `
    ${SPACE}
    #include <packing>
    uniform float uBeam; uniform sampler2D tShadow;
    uniform mat4 uShadow;
    // Test the actual surface hit, independently of the air pass and its fire glow.
    float beamAt(vec3 point) {
      vec4 q = uShadow * vec4(point, 1.);
      if (q.w <= 0. || uBeam <= 0.) return 0.;
      vec3 light = q.xyz / q.w;
      float cone = 1. - smoothstep(.33, .5, length(light.xy - .5));
      if (cone <= 0. || light.z < 0. || light.z > 1.) return 0.;
      float z = unpackRGBAToDepth(texture2D(tShadow, light.xy));
      return cone * (1. - smoothstep(.00025, .0012, light.z - z));
    }
    uniform sampler2D tColor, tAir, tSsr, tDetail; uniform float uHasSsr; uniform mat4 uProj, uView; uniform float uTime, uWater, uSwell, uFoam; uniform vec3 uMurk, uHaze, uSunDir, uSunCol, uSky, uFireCol; uniform vec4 uHazeAt, uRipples[${RIPPLES}], uFires[${FIRES}];
    vec2 wave(vec2 p, float near, out float crest){
      vec2 n = (texture2D(tDetail, p * .043 + vec2(uTime * .012, uTime * .008)).xy + texture2D(tDetail, p * .071 - vec2(uTime * .015, -uTime * .01)).xy - 1.) * .55; n += (texture2D(tDetail, p * .19 + vec2(-uTime * .03, uTime * .024)).xy - .5) * near * .7; n *= uSwell; crest = 0.;
      for (int i = 0; i < ${RIPPLES}; i++) { vec4 r = uRipples[i]; float t = uTime - r.z; if (t < 0. || t > 3.4) continue; vec2 d = p - r.xy; float l = length(d) + 1e-3, front = t * (4. + r.w * 5.), x = l - front; float a = r.w * exp(-t * 1.25) * exp(-x * x * (1.2 / (1. + r.w))) / (1. + l * .06); n += d / l * cos(x * 4.2) * a * .75; crest += a * smoothstep(-.6, .5, cos(x * 4.2)); }
      return n; }
    vec3 haze(vec3 c, float dist, float y){ float k = 1. - exp(-dist * uHazeAt.x * (1. + 2.2 * exp(-max(0., y - uHazeAt.z) * uHazeAt.y))); return mix(c, uHaze, k * .92); }
    void main(){
      float d = texture2D(tDepth, uv0).x; gl_FragDepth = d; vec3 p = worldAt(uv0, d), ray = p - uEye; float far = length(ray); ray /= far; vec4 airy = texture2D(tAir, uv0);
      vec3 c = texture2D(tColor, uv0).rgb; c = d < 1. ? c * mix(airy.a, 1., clamp(dot(c, vec3(.25)), 0., .6)) : c;
      float hit = (uWater - uEye.y) / ray.y;
      if (uWater > .05 && hit > 0. && hit < far && uEye.y > uWater) {
        vec3 s = uEye + ray * hit; float near = exp(-hit * .05), crest; vec2 n = wave(s.xz, near, crest); n *= mix(.35, 1., near); float deep = far - hit; vec2 bend = n * .055 * clamp(deep, 0., 1.2) / (1. + hit * .05);
        vec2 uv1 = uv0 + bend; float d1 = texture2D(tDepth, uv1).x; vec3 p1 = worldAt(uv1, d1); if (p1.y > uWater) { uv1 = uv0; p1 = p; } deep = distance(p1, s); float drop = max(0., uWater - p1.y);
        vec3 bed = texture2D(tColor, uv1).rgb * texture2D(tAir, uv1).a; vec3 pass = exp(-deep * vec3(.95, .42, .38)); vec3 lit = uMurk * (1. + 4. * texture2D(tAir, uv0).b); vec3 under = bed * pass + lit * (1. - pass);
        vec3 N = normalize(vec3(n.x, 1., n.y)), R = reflect(ray, N); R.y = abs(R.y); float F = .02 + .98 * pow(1. - max(0., dot(-ray, N)), 5.); vec3 mirror = mix(uHaze * 1.4, uSky * .32, smoothstep(.25, .95, R.y));
        if (uHasSsr > .5) { vec4 refl = texture2D(tSsr, uv0); mirror = mix(mirror, refl.rgb, refl.a); }
        vec3 H = normalize(uSunDir - ray); float spec = pow(max(0., dot(N, H)), 420.) * 5.5 * beamAt(s); mirror += uSunCol * spec;
        for (int i = 0; i < ${FIRES}; i++) { vec4 f = uFires[i]; if (f.w <= 0.) continue; vec3 L = normalize(f.xyz - s); mirror += uFireCol * f.w * pow(max(0., dot(R, L)), 90.) * .9; }
        float lace = texture2D(tDetail, s.xz * .23 + n * .2 + uTime * .02).b * .6 + texture2D(tDetail, s.xz * .57 - uTime * .03).b * .4, rim = exp(-drop * 9.) * smoothstep(.02, .07, drop) * uSwell;
        float foam = (1. - smoothstep(.3, .62, lace + .42 - (rim * .5 + crest * .75 + uFoam * (.3 + .35 * texture2D(tDetail, s.xz * .03 + uTime * .006).b)))) * clamp(drop * 9., 0., 1.);
        float thin = smoothstep(0., .035, drop); vec3 water = mix(under, mirror, F * mix(.75, 1., thin)); water = mix(water, (uHaze * 1.3 + vec3(.2, .24, .25) * (.5 + uBeam * .5)) * (.75 + .5 * lace), foam * .85); c = mix(c, water, thin); far = hit; p = s;
      }
      c = haze(c, d < 1. || far < 150. ? far : 20., mix(uEye.y, p.y, .5)); gl_FragColor = vec4(c + airy.rgb, 1.);
    }`, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth });
  const down = mat({ tMap: v(null), uTexel: v(new THREE.Vector2()), uFirst: v(0) }, `uniform sampler2D tMap; uniform vec2 uTexel; uniform float uFirst; vec3 s(float x, float y){ vec3 c = texture2D(tMap, uv0 + uTexel * vec2(x, y)).rgb; return uFirst > .5 ? min(c, vec3(24.)) / (1. + max(c.r, max(c.g, c.b)) * .16) : c; }
    void main(){ vec3 c = s(0., 0.) * .125 + (s(-1., -1.) + s(1., -1.) + s(-1., 1.) + s(1., 1.)) * .125 + (s(-2., 0.) + s(2., 0.) + s(0., -2.) + s(0., 2.)) * .0625 + (s(-2., -2.) + s(2., -2.) + s(-2., 2.) + s(2., 2.)) * .03125; if (uFirst > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.7, 1.9, l); } gl_FragColor = vec4(c, 1.); }`);
  const up = mat({ tMap: v(null), uTexel: v(new THREE.Vector2()) }, `uniform sampler2D tMap; uniform vec2 uTexel; vec3 s(float x, float y){ return texture2D(tMap, uv0 + uTexel * vec2(x, y)).rgb; }
    void main(){ gl_FragColor = vec4((s(0., 0.) * 4. + (s(-1., 0.) + s(1., 0.) + s(0., -1.) + s(0., 1.)) * 2. + s(-1., -1.) + s(1., -1.) + s(-1., 1.) + s(1., 1.)) / 16., 1.); }`, { blending: THREE.AdditiveBlending, transparent: true });
  const film = mat({ tColor: v(null), tGlow: v(null), uTime: u.time, uShock: u.shock, uAt: u.at, uHurt: u.hurt, uFlash: u.flash, uTone: u.tone, uExposure: u.exposure, uFade: u.fade, uDim: u.dim, uTexel: v(new THREE.Vector2()) }, `
    uniform sampler2D tColor, tGlow; uniform float uTime, uShock, uHurt, uFlash, uExposure, uFade, uDim; uniform vec2 uAt, uTexel; uniform vec3 uTone;
    vec3 aces(vec3 x){ x = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * x; x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .4329510) + .238081); return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * x, 0., 1.); }
    float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    vec3 px(vec2 q){ return texture2D(tColor, q).rgb; }
    void main(){
      vec2 to = uv0 - uAt; float edge = length(uv0 - .5); vec3 c;
      #ifdef SOFTEN
      { vec3 m = px(uv0), a = px(uv0 + uTexel * vec2(-.5, -.5)), b = px(uv0 + uTexel * vec2(.5, -.5)), e = px(uv0 + uTexel * vec2(-.5, .5)), f = px(uv0 + uTexel * vec2(.5, .5)); vec3 L = vec3(.3, .6, .1); float la = dot(a, L), lb = dot(b, L), le = dot(e, L), lf = dot(f, L); vec2 g = vec2(-((la + lb) - (le + lf)), (la + le) - (lb + lf)); g = clamp(g / (min(abs(g.x), abs(g.y)) + .1), -4., 4.) * uTexel; c = .5 * (px(uv0 + g * -.17) + px(uv0 + g * .17)); if (length(g) < 1e-4) c = m; }
      #else
      c = px(uv0);
      { vec3 s = (px(uv0 + vec2(uTexel.x, 0.)) + px(uv0 - vec2(uTexel.x, 0.)) + px(uv0 + vec2(0., uTexel.y)) + px(uv0 - vec2(0., uTexel.y))) * .25; c = max(c * .6, c + (c - s) * .28); }
      #endif
      if (uShock > .004) { vec3 s = vec3(0.); for (int i = 0; i < 7; i++) { float k = float(i) / 6. * uShock * .11; s += vec3(px(uv0 - to * k * 1.12).r, px(uv0 - to * k).g, px(uv0 - to * k * .88).b); } c = mix(c, s / 7., smoothstep(.02, .3, length(to))); }
      c += texture2D(tGlow, uv0).rgb * .063; c *= uExposure * uTone * (1. + uFlash * 1.6); c = aces(c);
      float l = dot(c, vec3(.3, .6, .1)); c = mix(vec3(l), c, 1.06); c = mix(c * vec3(.88, 1., 1.14), c * vec3(1.05, 1., .94), smoothstep(.1, .75, l));
      c *= 1. - smoothstep(.42, .95, edge) * .42; c = mix(c, vec3(.32, .01, .015) * (.4 + l), smoothstep(.28, .8, edge) * uHurt); c *= 1. - uDim * smoothstep(.1, .8, edge); c *= 1. - uFade;
      c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); c += (h(gl_FragCoord.xy + fract(uTime) * 61.) - .5) * .016; gl_FragColor = vec4(c, 1.);
    }`);

  function make(width, height) {
    for (const t of [main, second, small, small2, ...chain]) t?.dispose(); w = width; h = height;
    const depth = () => { const t = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); t.minFilter = t.magFilter = THREE.NearestFilter; return t; };
    main = new THREE.WebGLRenderTarget(w, h, { type, samples: safeMsaa ? level.samples : 0, depthTexture: depth() }); second = new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: true });
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1); small = new THREE.WebGLRenderTarget(hw, hh, { type, depthBuffer: false }); small2 = small.clone();
    chain = []; for (let i = 0, a = w >> 1, b = h >> 1; i < level.bloom; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); chain.push(new THREE.WebGLRenderTarget(a, b, { type, depthBuffer: false })); }
    see.tDepth.value = main.depthTexture; for (const m of [air, ssrPass, sea, blur]) m.uniforms.tDepth.value = main.depthTexture;
  }
  const pass = (m, to, clear = true) => { quad.material = m; renderer.setRenderTarget(to); renderer.autoClear = clear; renderer.render(stage, flat); };

  const api = {
    u, get size() { return [w, h]; }, get depth() { return main?.depthTexture; }, get second() { return second; },
    setMode(next) { level = LEVELS[next] || LEVELS.balanced; air.defines.AO = level.ao; air.defines.MARCH = level.march; ssrPass.defines.SSR = level.ssr; if (level.samples) delete film.defines.SOFTEN; else film.defines = { SOFTEN: 1 }; for (const m of [air, ssrPass, film]) m.needsUpdate = true; w = 0; },
    warm(scene, fx) { // the drawing is prepared for the picture it goes into, not for the screen
      if (!main) { const s = renderer.getDrawingBufferSize(_size); make(s.x, s.y); }
      const tone = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(main); renderer.compile(scene, camera); renderer.setRenderTarget(second); renderer.compile(fx, camera); renderer.setRenderTarget(null); renderer.toneMapping = tone;
    },
    ring(x, z, power = 1) { u.ripples.value[ripple++ % RIPPLES].set(x, z, u.time.value, power); },
    render(scene, fx) {
      const size = renderer.getDrawingBufferSize(_size); if (size.x !== w || size.y !== h) make(size.x, size.y);
      const tone = renderer.toneMapping, clear = renderer.autoClear; renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = true;
      renderer.setRenderTarget(main); renderer.render(scene, camera); const calls = renderer.info.render.calls, tris = renderer.info.render.triangles;
      see.uUnproj.value.copy(camera.projectionMatrixInverse); see.uCam.value.copy(camera.matrixWorld); see.uEye.value.setFromMatrixPosition(camera.matrixWorld); for (const m of [air, ssrPass, sea]) { m.uniforms.uProj.value.copy(camera.projectionMatrix); m.uniforms.uView.value.copy(camera.matrixWorldInverse); }
      const map = sun?.shadow?.map; air.uniforms.tShadow.value = map?.texture || null; if (sun) air.uniforms.uShadow.value.copy(sun.shadow.matrix); u.beam.value = map ? api.beam : 0; air.uniforms.uTexel.value.set(1 / w, 1 / h);
      pass(air, small); blur.uniforms.uNear.value.set(camera.near, camera.far); blur.uniforms.tMap.value = small.texture; blur.uniforms.uDir.value.set(2.1 / small.width, 0); pass(blur, small2); blur.uniforms.tMap.value = small2.texture; blur.uniforms.uDir.value.set(0, 2.1 / small.height); pass(blur, small);
      const useSsr = level.ssr > 0 && u.water.value > 0.05;
      if (useSsr) { ssrPass.uniforms.tColor.value = main.texture; pass(ssrPass, small2); }
      sea.uniforms.tColor.value = main.texture; sea.uniforms.tAir.value = small.texture; sea.uniforms.tSsr.value = small2.texture; sea.uniforms.uHasSsr.value = useSsr ? 1 : 0; pass(sea, second);
      renderer.autoClear = false; renderer.setRenderTarget(second); if (fx) renderer.render(fx, camera); renderer.autoClear = true;
      let from = second; chain.forEach((t, i) => { down.uniforms.tMap.value = from.texture; down.uniforms.uTexel.value.set((i ? 1 : 2) / from.width, (i ? 1 : 2) / from.height); down.uniforms.uFirst.value = i ? 0 : 1; pass(down, t); from = t; });
      for (let i = chain.length - 1; i > 0; i--) { up.uniforms.tMap.value = chain[i].texture; up.uniforms.uTexel.value.set(1 / chain[i].width, 1 / chain[i].height); pass(up, chain[i - 1], false); }
      film.uniforms.tColor.value = second.texture; film.uniforms.tGlow.value = chain[0].texture; film.uniforms.uTexel.value.set(1 / w, 1 / h); pass(film, null);
      renderer.toneMapping = tone; renderer.autoClear = clear; api.calls = calls; api.tris = tris;
    },
    beam: 1, calls: 0, tris: 0,
    dispose() { for (const t of [main, second, small, small2, ...chain]) t?.dispose(); for (const m of [air, ssrPass, sea, blur, down, up, film]) m.dispose(); quad.geometry.dispose(); }
  };
  api.setMode(mode);
  /** Some drivers hand back an empty depth picture from a smoothed target. Then smoothing is done at the end instead. */
  (function probe() {
    if (!level.samples) return; const t = new THREE.WebGLRenderTarget(4, 4, { type, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }), out = new THREE.WebGLRenderTarget(4, 4), s = new THREE.Scene(), wall = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshBasicMaterial()), cam = new THREE.PerspectiveCamera(60, 1, 0.5, 5); wall.position.z = -1; s.add(wall);
    renderer.setRenderTarget(t); renderer.render(s, cam); const show = mat({ tDepth: v(t.depthTexture) }, 'uniform sampler2D tDepth; void main(){ gl_FragColor = vec4(vec3(texture2D(tDepth, uv0).x), 1.); }'); pass(show, out); const px = new Uint8Array(4); renderer.readRenderTargetPixels(out, 1, 1, 1, 1, px); renderer.setRenderTarget(null); renderer.autoClear = true;
    safeMsaa = px[0] > 100 && px[0] < 180; api.smooth = safeMsaa; if (!safeMsaa) { film.defines = { SOFTEN: 1 }; film.needsUpdate = true; } for (const o of [t, out, show, wall.geometry, wall.material]) o.dispose();
  })();
  return api;
}
