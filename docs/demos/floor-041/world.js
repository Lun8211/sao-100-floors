import { harbourLine } from './harbour.js'
import { coastalCats } from './cats.js'
import * as T from './three.module.min.js'
import { fleet } from './fleet.js'
import { coastLight } from './lighting.js'
import { buildCoast, causeway } from './scenery.js'
const $ = (s) => document.querySelector(s),
  pi = Math.PI,
  sin = Math.sin,
  cos = Math.cos,
  V = T.Vector3
let seed = 41
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  pick = (a) => a[Math.floor(rnd() * a.length)]
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(63, 1, 0.065, 480)
const englishUI = new URLSearchParams(location.search).get('lang') === 'en'
let r
try {
  r = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
} catch (e) {
  $('#err').textContent = englishUI
    ? 'WebGL 2 is unavailable. Enable hardware acceleration and reload.'
    : '此瀏覽器無法啟動 WebGL 2。請開啟硬體加速，再重新載入。'
  throw e
}
document.body.prepend(r.domElement)
const resize = () => {
  cam.aspect = innerWidth / innerHeight
  cam.fov = cam.aspect < 1 ? 78 : 62
  cam.updateProjectionMatrix()
  r.setPixelRatio(Math.min(1.55, devicePixelRatio, 2000 / innerWidth))
  r.setSize(innerWidth, innerHeight)
}
resize()
window.onresize = resize
scene.fog = new T.FogExp2(0x9bc0e7, 0.0071)
const hemi = new T.HemisphereLight(0xdcecff, 0xffdec6, 1.13),
  sun = new T.DirectionalLight(0xfff2df, 3.09)
scene.add(hemi, sun)
sun.position.set(-29, 41, 28)
r.shadowMap.enabled = true
r.shadowMap.type = T.PCFSoftShadowMap
r.shadowMap.autoUpdate = false
r.shadowMap.needsUpdate = true
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
Object.assign(sun.shadow.camera, { left: -39, right: 39, top: 27, bottom: -27, near: 0.5, far: 122 })
sun.shadow.normalBias = 0.029
sun.shadow.bias = -0.00023
const cream = 0xffefcf,
  white = 0xfff8ec,
  blue = 0x225497,
  iron = 0x243d53,
  gold = 0xd09039,
  stone = 0xd9af82,
  wood = 0x945230,
  roof = 0xc05a32,
  green = 0x52833b
const cube = new T.BoxGeometry(),
  sphere = new T.SphereGeometry(1, 12, 9),
  ico = new T.DodecahedronGeometry(1),
  cylinder = new T.CylinderGeometry(1, 1, 1, 16),
  cone = new T.ConeGeometry(1, 1, 16),
  batches = new Map(),
  m = new T.Object3D()
function obj(g, c, x, y, z, a, b, d, rx = 0, ry = 0, rz = 0) {
  m.position.set(x, y, z)
  m.scale.set(a, b, d)
  m.rotation.set(rx, ry, rz)
  m.updateMatrix()
  if (!batches.has(g)) batches.set(g, [])
  batches.get(g).push([m.matrix.clone(), new T.Color(c)])
}
const box = (...a) => obj(cube, ...a),
  ball = (...a) => obj(sphere, ...a),
  leaf = (...a) => obj(ico, ...a),
  cyl = (x, y, z, rad, h, c) => obj(cylinder, c, x, y, z, rad, h, rad)
function rod(a, b, w, c) {
  let u = new V(...a),
    v = new V(...b),
    q = new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), v.clone().sub(u).normalize()),
    e = new T.Euler().setFromQuaternion(q)
  obj(cylinder, c, ...u.clone().lerp(v, 0.5).toArray(), w, u.distanceTo(v), w, e.x, e.y, e.z)
}
function arch(x, y, z, R, w, c) {
  for (let j = 0; j < 20; j++) {
    let a = ((j + 0.5) * pi) / 20
    box(c, x + R * cos(a), y + R * sin(a), z, w, R * 0.16, w * 1.3, 0, 0, a)
  }
}
function mesh(g, mat, x, y, z) {
  let o = new T.Mesh(g, mat)
  scene.add(o)
  o.position.set(x, y, z)
  return o
}
function texture(n, fn) {
  let c = document.createElement('canvas')
  c.width = c.height = n
  fn(c.getContext('2d'), n)
  let t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.anisotropy = 4
  return t
}
function flat(t, x, y, z, w, h, alpha = false) {
  let o = mesh(new T.PlaneGeometry(w, h), new T.MeshLambertMaterial({ map: t, transparent: alpha }), x, y, z)
  o.rotation.x = -pi / 2
  o.receiveShadow = true
  return o
}
// Sky, cumulus and moving water
// The same noise field is reused for stone, grain, clouds and ripples.
const noiseField = texture(512, (c, n) => {
  c.fillStyle = 'white'
  c.fillRect(0, 0, n, n)
  for (let k = 4; k <= 512; k *= 2) {
    const l = document.createElement('canvas')
    l.width = l.height = k
    const a = l.getContext('2d'),
      d = a.createImageData(k, k)
    for (let j = 0; j < d.data.length; j += 4) {
      d.data[j] = rnd() * 255
      d.data[j + 1] = rnd() * 255
      d.data[j + 2] = rnd() * 255
      d.data[j + 3] = 255
    }
    a.putImageData(d, 0, 0)
    c.globalAlpha = k === 4 ? 1 : 0.3
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) c.drawImage(l, i * n, j * n, n, n)
  }
})
// The banks of cumulus clouds are painted once onto a cylindrical sky strip.
// A second noise layer breaks up the edges as the sea breeze moves the strip.
function summerClouds() {
  const canvas = document.createElement('canvas')
  canvas.width = 4096
  canvas.height = 768
  const c = canvas.getContext('2d')
  let seed = 3781
  const R = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  function puff(x, y, r, lift) {
    const gradient = c.createRadialGradient(x - r * 0.28, y - r * 0.64, r * 0.14, x, y, r)
    gradient.addColorStop(0, lift ? '#fffdf2' : '#d9e7fa')
    gradient.addColorStop(0.42, lift ? '#fff6e8' : '#bbd2f1')
    gradient.addColorStop(0.89, lift ? '#adbedd' : '#7f9fcf')
    gradient.addColorStop(1, lift ? '#f8fcff08' : '#b6d3f510')
    c.fillStyle = gradient
    c.beginPath()
    c.arc(x, y, r, 0, 2 * pi)
    c.fill()
  }
  for (let i = 0; i < 23; i++) {
    const x = ((i + 0.18 * R()) * 4096) / 23,
      h = 53 + 169 * Math.pow(R(), 1.45),
      y = 610 + R() * 65,
      w = 80 + R() * 98
    for (let k = 0; k < 39; k++) {
      const f = (k / 44) ** 0.8,
        px = x + w * (R() - 0.5) * (1.61 - 0.87 * f) + f * 34,
        py = y - h * f
      const r = (0.48 + R() * 0.55) * Math.min(w * 0.65, h * 0.54)
      for (let dx of [0, -4096, 4096]) {
        if (px + dx < -r * 2 || px + dx > 4096 + 2 * r) continue
        puff(px + dx, py, r, f > 0.72)
        for (let j = 0; j < 8; j++) {
          let a = R() * 2 * pi
          puff(
            px + dx + r * cos(a) * 0.7,
            py + r * sin(a) * 0.68,
            r * (0.1 + 0.25 * R()),
            sin(a) < -0.12 || f > 0.6,
          )
        }
      }
    }
    for (let k = 0; k < 49; k++) {
      let r = 4 + R() * 24
      c.fillStyle = '#d4e5ff21'
      c.beginPath()
      c.ellipse(x + w * (R() - 0.5) * 2, y + r * R(), r * 4, r, 0.02, 0, pi * 2)
      c.fill()
    }
  }
  const strip = new T.CanvasTexture(canvas)
  strip.wrapS = T.RepeatWrapping
  return strip
}

noiseField.colorSpace = T.NoColorSpace
const sky = mesh(
  new T.SphereGeometry(356, 36, 20),
  new T.ShaderMaterial({
    uniforms: { cumulus: { value: summerClouds() }, n: { value: noiseField }, t: { value: 0 } },
    side: T.BackSide,
    depthWrite: false,
    vertexShader:
      'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 v;uniform sampler2D n,cumulus;uniform float t;
 float noise(vec2 p){return dot(texture2D(n,p).rgb,vec3(1.25,.88,.56))-1.344;}
 float cloud(vec2 p){return noise(p)*.28+noise(p*.244)*.8+noise(p*.060)*1.6;}
 void main(){
 vec3 d=normalize(v);float h=max(.0,d.y);
 vec3 color=mix(vec3(.89,.94,1.),vec3(.19,.58,.952),smoothstep(-.08,.36,h));
 color=mix(color,vec3(.084,.29,.684),smoothstep(.3,.98,h));
 vec2 p=d.xz/(.24+h)*.134+vec2(t*.001,0.);
 float c=cloud(p)+.43-h*.71+sin(p.x*17.+p.y*12.)*.22;
 float f=cloud(p+vec2(.007,-.004));
 vec3 cc=mix(vec3(.72,.83,.98),vec3(1.,.992,.945),smoothstep(-.12,.28,c-f*.74));
 color=mix(color,cc,smoothstep(.18,.39,c)*smoothstep(.21,.44,h)*.52);
 vec2 st=vec2(atan(d.x,d.z)*.1591549+.5+t*.00023,h*1.35+.061);
 vec3 detail=texture2D(n,st*vec2(6.,1.)+vec2(.0,t*.0032)).rgb-.5;
 vec2 rolling=textureLod(n,st*vec2(5.,1.2)+vec2(.0,t*.0018),3.7).rg-.5;
 vec2 billow=rolling*.89+.31*(textureLod(n,st*vec2(11.,2.2)+rolling*.068,3.5).rb-.5);
 vec2 cloudUV=st+billow*vec2(.019,.113);
 vec4 cloudBank=textureLod(cumulus,cloudUV,1.75);
 vec4 litEdge=textureLod(cumulus,cloudUV+vec2(-.002,.017),1.8);
 cloudBank.rgb=mix(cloudBank.rgb*vec3(.95,.982,1.),vec3(1.,.99,.945),smoothstep(.08,.71,cloudBank.a-litEdge.a));
 cloudBank.rgb+=vec3(.12,.105,.087)*(billow.x+billow.y);
 float cover=cloudBank.a*smoothstep(.0,.085,h)*(1.-smoothstep(.5,.71,h));
 color=mix(color,cloudBank.rgb+detail.b*.036,cover);
 c=mix(c,cloudBank.g*.75,cover);

 float sun=max(0.,dot(d,normalize(vec3(-.64,.55,.53))));
 color+=vec3(.88,.66,.38)*(pow(sun,37.)*.43+pow(sun,900.));
 gl_FragColor=vec4(color,1.);}`,
  }),
  0,
  0,
  0,
)
sky.renderOrder = -5
// Mirror the visible skyline into a reduced-resolution target and perturb its projection.
// Fine fasteners and fine plant meshes are smaller than one texel in the
// blurred reflection. The main camera retains them, including in free flight.
const reflectedDetails = []
const mirrorRT = new T.WebGLRenderTarget(640, 360, { depthBuffer: true }),
  mirrorCam = cam.clone(),
  vp = new T.Matrix4()
// Low-frequency refracted seabed. The brush marks represent stones and the
// light sand seen between them, in a 164 m square centred on the harbour.
function coralShelf() {
  let seed = 81
  const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  return texture(1536, (c, n) => {
    c.fillStyle = '#679991'
    c.fillRect(0, 0, n, n)
    c.translate(n / 2, 1120)
    c.scale(n / 164, -n / 164)
    for (let j = 0; j < 830; j++) {
      let x = (R() - 0.5) * 164,
        z = R() * 90
      let col = ['#2e726d', '#c0cf98', '#768456', '#93a479'][j % 4]
      for (let k = 0; k < 14; k++) {
        const s = 0.21 + R() * 0.79,
          a = R() * pi * 2,
          d = R() * 3.44
        const u = x + cos(a) * d,
          v = z + sin(a) * d
        const g = c.createRadialGradient(u - 0.24 * s, v + 0.31 * s, 0.03 * s, u, v, s)
        g.addColorStop(0, '#ded996')
        g.addColorStop(0.37, col)
        g.addColorStop(0.76, '#294845')
        g.addColorStop(1, '#30535300')
        c.fillStyle = g
        c.beginPath()
        c.ellipse(u, v, s, s * (0.53 + R() * 0.48), R() * pi, 0, pi * 2)
        c.fill()
      }
    }
  })
}

const seaTime = { value: 0 }
let water = mesh(
  new T.PlaneGeometry(620, 620),
  new T.ShaderMaterial({
    uniforms: {
      shelf: { value: coralShelf() },
      t: seaTime,
      n: { value: noiseField },
      mirror: { value: mirrorRT.texture },
      vp: { value: vp },
    },
    vertexShader:
      'varying vec3 p;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `uniform float t;uniform sampler2D n,mirror,shelf;uniform mat4 vp;varying vec3 p;
 void main(){
 vec2 a=p.xz;float d=length(cameraPosition-p);vec3 V=normalize(cameraPosition-p);
 vec2 uv=a*vec2(.013,.035);
 vec2 q=texture2D(n,uv+vec2(t*.018,t*.011)).rg+texture2D(n,-uv*1.74+vec2(-.012*t,.023*t)).gb-1.;
 float ripple=sin(a.y*8.+q.x*5.+a.x*1.45+t*1.23)+sin(a.y*5.-a.x*1.2+t*.85+q.y*4.);
 vec4 ref=vp*vec4(p,1.);vec2 m=ref.xy/ref.w*.5+.5;
 vec3 mir=texture2D(mirror,clamp(m+vec2(q.x*.024,.054*q.y+.005*ripple),.002,.998)).rgb;
 mir=pow(max(mir,vec3(.001)),vec3(.455));
 vec2 st=(a+vec2(.43,-.27)+q*.69-V.xz*1.02)/164.+vec2(.5,.270833);
 vec3 bed=texture2D(shelf,st).rgb;
 float harbor=max(abs(a.x)-40.,a.y-10.);
 float headland=length(a-vec2(64.,30.))-10.85;
 float edge=min(harbor,headland);
 vec2 av=a-vec2(27.,6.4);
 float along=dot(av,vec2(.843,.538));
 float offset=dot(av,vec2(.538,-.843));
 float shoal=min(edge,abs(offset)+max(-along,max(0.,along-34.)));
 float seaDepth=smoothstep(.4,15.,shoal+sin(a.y*1.43)*.59+q.y*4.+bed.g*1.24);
 float f=seaDepth*smoothstep(7.,40.,a.y+sin(a.x*.47)*3.+q.x*3.);
 vec3 ocean=mix(vec3(.022,.63,.692),vec3(.013,.287,.521),f);
 ocean+=vec3(.073,.182,.203)*(q.x+q.y);
 float clear=(1.-smoothstep(3.,22.,shoal))*min(1.,abs(V.y)*1.42+.19);
 ocean=mix(ocean,vec3(.04,.38,.45)+sqrt(bed.rgb)*vec3(.4,.672,.543),clear*.75);
 vec2 refr=a*.64+q*.39;
 vec3 w=vec3(refr,t*.21);
 mat3 roll=mat3(-2.,-1.,2.,3.,-2.,1.,1.,2.,2.);
 float caustic=1.;
 for(int k=0;k<3;k++){
  w=roll*w*(k==0?.71:1.13);
  caustic=min(caustic,length(.5-fract(w)));
 }
 ocean+=vec3(.37,.59,.47)*pow(max(0.,1.-caustic),5.)*clear;
 // Short capillary waves break up the image of the tall buildings at low angles.
 vec3 detailWave=texture2D(n,a*vec2(.076,.224)+vec2(.025*t,-.014*t)+q*.056).rgb-.5;
 float distFade=1.-smoothstep(14.,63.,d);
 vec2 shift=vec2(.009,.041)*detailWave.rg*(.45+distFade);
 vec3 fineMirror=texture2D(mirror,clamp(m+shift+vec2(.011*q.x,.024*q.y),.002,.998)).rgb;
 mir=mix(mir,pow(max(fineMirror,vec3(.001)),vec3(.455)),.54);
 float fres=pow(1.-abs(V.y),3.);
 vec3 col=mix(ocean,mir*vec3(.88,.962,1.),.156+fres*.63);
 // Project the wooden deck, its T-shaped landing and the bridge onto the shallows.
 float jetty=max(abs(a.x-.62)-1.97,abs(a.y-15.31)-6.5);
 float landing=max(abs(a.x-.64)-6.85,abs(a.y-23.78)-2.44);
 float causeway=max(abs(offset-1.65)-2.,abs(along-17.)-17.);
 float shade=smoothstep(-1.22,.95,min(min(jetty,landing),causeway)+q.x*.58);
 col*=mix(vec3(.46,.62,.71),vec3(1.),shade);
 float piers=max(abs(offset)-2.,abs(mod(along+2.482,4.964)-2.482)-.43);
 edge=min(edge,max(piers,abs(along-17.38)-17.89));
 float breaker=.39+.16*sin(a.x*1.3+t*.86+q.y*3.28)+q.x*.36;
 float seam=1.-smoothstep(.014,.081,abs(edge-breaker));
 col+=vec3(.64,.79,.84)*(seam*.49+smoothstep(.3,.68,q.x+.27)*.47)*(1.-smoothstep(.15,.92,edge));


 float star=smoothstep(1.7,2.0,ripple+q.y*1.23)*smoothstep(.03,.24,q.x+.15);
 col+=star*vec3(1.,.98,.8)*exp(-d*.017)*mix(.17,1.,shade);
 float glitter=smoothstep(.156,.28,detailWave.g+detailWave.b*.49+.025*ripple);
 // The high viaduct casts two narrow moving reflections and a broad
 // penumbra across the sea. Keep the sunlit foreground clear.
 float bridgeShade=1.-smoothstep(1.36,3.3,abs(a.x-45.19+q.x*.65));
 bridgeShade*=smoothstep(12.,17.,a.y)*(1.-smoothstep(76.,85.,a.y));
 col*=mix(vec3(1.),vec3(.74,.86,.93),bridgeShade);
 float cove=length(a-vec2(30.7,42.4));
 float rim=1.-smoothstep(.021,.11,abs(max(abs(a.x-30.7)-2.,abs(a.y-42.4)-1.85)-.33-.094*ripple));
 col*=.67+.33*smoothstep(1.7,3.9,cove);
 col+=vec3(.91,.952,.971)*(rim*.67+glitter*(.16+.55*distFade));
 col=mix(col,vec3(.72,.875,1.),smoothstep(48.,210.,d));
 gl_FragColor=vec4(col,1.);}`,
  }),
  0,
  -1.12,
  0,
)
water.rotation.x = -pi / 2
// Capture a lightly blurred reflection of the lamps and façades on the glazed tiles.
// Keep this pass small. The texture is reused while the camera is stationary.
const prior = new T.Matrix4(),
  clip = new T.Plane(new V(0, 1, 0), 1.12)
const wetRT = new T.WebGLRenderTarget(512, 288, { depthBuffer: true }),
  wetVP = new T.Matrix4(),
  wetPlane = new T.Plane(new V(0, 1, 0), -0.06)
let reflectionStamp = -1000,
  reflectionState = -1
function captureSurface(target, matrix, plane, y) {
  mirrorCam.position.copy(cam.position)
  mirrorCam.position.y = 2 * y - cam.position.y
  let f = cam.getWorldDirection(new V())
  f.y *= -1
  mirrorCam.up.set(0, -1, 0)
  mirrorCam.lookAt(f.add(mirrorCam.position))
  mirrorCam.aspect = cam.aspect
  mirrorCam.projectionMatrix.copy(cam.projectionMatrix)
  mirrorCam.updateMatrixWorld()
  matrix.multiplyMatrices(mirrorCam.projectionMatrix, mirrorCam.matrixWorldInverse)
  // Three only clips built-in materials when rendering the reflection.
  r.setRenderTarget(target)
  r.clippingPlanes = [plane]
  r.render(scene, mirrorCam)
  r.clippingPlanes = []
  r.setRenderTarget(null)
}
function reflect() {
  cam.updateMatrixWorld()
  const time = performance.now(),
    isDusk = twilight.value
  if (
    prior.equals(cam.matrixWorld) &&
    mirrorCam.aspect === cam.aspect &&
    reflectionState === isDusk &&
    time - reflectionStamp < 900
  )
    return
  if (isDusk === reflectionState && time - reflectionStamp < 48) return
  reflectionStamp = time
  reflectionState = isDusk
  prior.copy(cam.matrixWorld)
  let v = cam.getWorldDirection(new V())
  water.visible = false
  for (const part of reflectedDetails) part.visible = false
  if (air || v.z > -0.58 || cam.position.z > 10 || flying) captureSurface(mirrorRT, vp, clip, -1.12)
  if (
    !air &&
    Math.abs(cam.position.x) < 35 &&
    cam.position.z < 11 &&
    cam.position.y < 3 &&
    v.y < 0.6 &&
    !(cam.position.z > 7 && v.z > 0.62)
  ) {
    ground.visible = disk.visible = false
    captureSurface(wetRT, wetVP, wetPlane, 0)
    ground.visible = disk.visible = true
  }
  for (const part of reflectedDetails) part.visible = true
  water.visible = true
}
// Stone paving. Slightly different corners and bevels for each limestone block.
// Use a separate stream for wear so it never moves a building, tree or cat.
let weatherSeed = 7331
const wear = () => (weatherSeed = (weatherSeed * 48271) % 2147483647) / 2147483647
const paving = texture(1536, (c, n) => {
  c.fillStyle = '#87796b'
  c.fillRect(0, 0, n, n)
  for (let j = 0; j < 24; j++)
    for (let i = -1; i < 16; i++) {
      let x = i * 96 + 48 * (j % 2),
        y = j * 64,
        g = c.createLinearGradient(x, y, x + 11, y + 62)
      g.addColorStop(0, '#fff6dc')
      g.addColorStop(0.08, pick(['#e2c9a9', '#fff1da', '#ebddc1', '#dbcbc0', '#dac0ab', '#fff7e2']))
      g.addColorStop(0.94, pick(['#ddc4a4', '#cfae93', '#f7e0c4', '#cbb5a9', '#ecd3b8']))
      g.addColorStop(1, '#ad9381')
      c.fillStyle = g
      c.beginPath()
      const corner = 1 + rnd() * 4
      // Broken arrises catch a thin strip of sun. Vary each slab individually.
      c.moveTo(x + corner + 1, y + 1)
      c.lineTo(x + 93 - wear() * 4, y + 1 + wear())
      c.lineTo(x + 95, y + corner)
      c.lineTo(x + 95 - wear() * 1.7, y + 60)
      c.lineTo(x + 91, y + 63)
      c.lineTo(x + 2 + wear() * 6, y + 63 - wear())
      c.lineTo(x + 1, y + 59)
      c.lineTo(x + 1 + wear(), y + corner)
      c.closePath()
      c.fill()
      c.save()
      c.clip()
      for (let k = 0; k < 16; k++) {
        const px = x + wear() * 96,
          py = y + wear() * 64,
          w = 1 + wear() ** 3 * 27
        c.fillStyle = k % 3 === 0 ? '#91593718' : '#fffaeb22'
        c.beginPath()
        c.ellipse(px, py, w, w * (0.1 + wear() * 0.45), wear() - 0.5, 0, pi * 2)
        c.fill()
      }
      if (wear() < 0.21) {
        let px = x + wear() * 92,
          py = y
        c.beginPath()
        c.moveTo(px, py)
        for (let k = 0; k < 9; k++) c.lineTo((px += wear() * 7 - 3), (py += wear() * 4))
        c.strokeStyle = '#7c594d69'
        c.lineWidth = 0.86
        c.stroke()
      }
      c.restore()
    }
  for (let i = 0; i < 78000; i++) {
    c.fillStyle = i % 2 ? '#957d6126' : '#ffffff54'
    c.fillRect(rnd() * n, rnd() * n, 1 + rnd() * 3, 1.5)
  }
})
paving.repeat.set(10, 4)
const ground = flat(paving, 0, 0, -6, 80, 32)
box(stone, 0, -1.51, -6, 80, 3, 32)
const waves = texture(2048, (c, n) => {
  c.fillStyle = '#fff4d4'
  c.fillRect(0, 0, n, n)
  c.translate(1024, 1024)
  c.scale(2, 2)
  function ring(r, w, color) {
    c.lineWidth = w
    c.beginPath()
    c.arc(0, 0, r, 0, 7)
    c.strokeStyle = color
    c.stroke()
  }
  for (let i = 0; i < 6; i++) {
    c.rotate(pi / 3)
    c.fillStyle = '#154777'
    c.beginPath()
    c.moveTo(0, 0)
    c.bezierCurveTo(192, -43, 184, 196, 416, 84)
    c.bezierCurveTo(348, 184, 210, 232, 132, 100)
    c.quadraticCurveTo(80, 20, 0, 0)
    c.fill()
    for (let k = 0; k < 3; k++) {
      c.beginPath()
      c.arc(262, 96, 57 - k * 15, 0.2, 5.65)
      c.strokeStyle = ['#1e66a1', '#fff4d4', '#438fb1'][k]
      c.lineWidth = 14
      c.stroke()
    }
    c.beginPath()
    c.moveTo(31, 5)
    c.bezierCurveTo(216, -6, 140, 175, 409, 83)
    c.strokeStyle = '#52aab2'
    c.lineWidth = 6
    c.stroke()
  }
  for (let [r, w, col] of [
    [49, 45, '#d3a357'],
    [34, 50, '#133965'],
    [23, 3, '#fff2d0'],
    [424, 6, '#dc9f46'],
    [441, 12, '#2f81a8'],
    [472, 43, '#143d73'],
    [497, 7, '#c79048'],
    [509, 6, '#236697'],
  ])
    ring(r, w, col)
  for (let i = 0; i < 90; i++) {
    c.rotate((2 * pi) / 90)
    c.fillStyle = '#ffefd4'
    c.beginPath()
    c.moveTo(455, 0)
    c.lineTo(472, -13)
    c.lineTo(489, 0)
    c.lineTo(472, 13)
    c.fill()
    c.fillStyle = '#e1a248'
    c.fillRect(468, -4, 8, 8)
  }
  for (let j = 6; j < 515; j += 6) {
    ring(j, 0.77, '#ad9a7dbb')
    for (let a = 0; a < 6.28; a += 6 / j) {
      c.beginPath()
      c.moveTo(j * cos(a), j * sin(a))
      c.lineTo((j + 6) * cos(a), (j + 6) * sin(a))
      c.lineWidth = 0.7
      c.strokeStyle = '#bea987bc'
      c.stroke()
      c.fillStyle = pick(['#fffcdd4a', '#311e1426', '#74463138', '#fffef92c', '#23385c2e'])
      c.save()
      c.rotate(a)
      c.fillRect(j + 0.48, 0.55, 4.95, 4.94)
      c.restore()
    }
  }
})
let disk = mesh(new T.CircleGeometry(6.55, 96), new T.MeshLambertMaterial({ map: waves }), 0, 0.016, 0.4)
disk.rotation.x = -pi / 2
disk.receiveShadow = true
for (let i = -40; i < 40; i++) {
  if ((i < -2 || i >= 2) && (i < 28 || i > 35)) box(cream, i + 0.5, 0.08, 9.8, 0.99, 0.2, 0.4)
  box(blue, i + 0.5, 0.01, 8.9, 0.98, 0.025, 0.19)
  box(blue, i + 0.5, 0.01, 8.5, 0.98, 0.025, 0.06)
}
for (let x = -38; x < 40; x += 4) {
  if (x === 30 || x === 34) continue
  cyl(x, 0.4, 9.74, 0.1, 0.8, iron)
  ball(gold, x, 0.86, 9.74, 0.14, 0.14, 0.14)
  if (x !== -2 && x !== 26 && x < 38)
    for (let i = 0; i < 6; i++)
      rod(
        [x + (i * 2) / 3, 0.67 - 0.24 * sin((i * pi) / 6), 9.74],
        [x + ((i + 1) * 2) / 3, 0.67 - 0.24 * sin(((i + 1) * pi) / 6), 9.74],
        0.022,
        iron,
      )
}
// Town kit
function windowAt(x, y, z, w = 1.1) {
  box(cream, x, y, z, w + 0.26, 1.94, 0.21)
  box(0x164268, x, y, z + 0.12, w, 1.68, 0.12)
  box(cream, x, y, z + 0.2, 0.06, 1.69, 0.06)
  box(cream, x, y + 0.18, z + 0.21, w, 0.07, 0.06)
  for (let s of [-1, 1]) {
    box(blue, x + s * w * 0.8, y, z + 0.13, w * 0.47, 1.76, 0.17)
    for (let j = 0; j < 6; j++) box(0x386ca4, x + s * w * 0.8, y - 0.65 + j * 0.26, z + 0.23, w * 0.41, 0.048, 0.06)
  }
  box(stone, x, y - 0.96, z + 0.18, w + 0.5, 0.16, 0.48)
}
// Reusable cutout bouquets: lit foliage, blossoms and sun-facing tips
const garden = new Map()
function cluster(c, x, y, z, w, h, ry = 0, rz = 0, rx = 0) {
  if (!garden.has(c)) garden.set(c, [])
  if (z < -9.55 && x > -22.85 && x < -7.8 && y - h / 2 < 4.21 && z + w / 2 > -9.72) z = -9.73 - w / 2
  if (z < -9.17 && x > 8.2 && x < 26.1 && y - h / 2 < 4.21 && z + w / 2 > -9.51) z = -9.51 - w / 2
  m.position.set(x, y, z)
  m.rotation.set(rx, ry, rz)
  m.scale.set(w, h, 1)
  m.updateMatrix()
  garden.get(c).push(m.matrix.clone())
}
function bouquet(kind) {
  const palette =
    kind === 'lemon'
      ? ['#2c581c', '#457627', '#74a52d', '#a9c637', '#e1db58']
      : ['#193f27', '#266023', '#479035', '#70ad38', '#a5c947']
  return texture(512, (c, n) => {
    function petal(x, y, w, h, a, color) {
      c.save()
      c.translate(x, y)
      c.rotate(a)
      c.fillStyle = color
      c.beginPath()
      c.moveTo(0, 0)
      c.bezierCurveTo(-w, -h * 0.55, -w * 0.36, -h * 0.68, 0, -h)
      c.bezierCurveTo(w * 0.7, -h * 0.66, w * 0.87, -h * 0.45, 0, 0)
      c.fill()
      c.restore()
    }
    const dots = []
    for (let k = 0; k < 145; k++) {
      let a = rnd() * 6.28,
        l = Math.sqrt(rnd()),
        x = 256 + 174 * l * cos(a),
        y = 268 + 158 * l * sin(a)
      dots.push([x, y, l])
    }
    dots.sort((a, b) => b[1] - a[1])
    for (let [x, y, l] of dots) {
      let j = Math.max(0, Math.min(3, Math.floor(2.6 - y / 149 + rnd() * 2)))
      for (let i = -2; i <= 2; i++)
        petal(
          x,
          y,
          14 + rnd() * 8,
          30 + rnd() * 32,
          i * 0.88 + rnd() * 0.7,
          palette[Math.min(4, j + Math.floor(rnd() * 2))],
        )
      if (kind === 'pink' && rnd() < 0.65) {
        let hue = pick([
          ['#b61055', '#fa297e', '#ff82b8'],
          ['#b80a47', '#ec165b', '#ff6695'],
          ['#a00e61', '#da1d77', '#f762a9'],
        ])
        for (let t = 0; t < 5; t++) {
          let u = x + rnd() * 56 - 28,
            v = y + rnd() * 48 - 32
          for (let k = 0; k < 4; k++) petal(u, v, 13, 15 + rnd() * 11, k * 1.57 + 0.3, hue[k % 3])
          c.fillStyle = '#fff2b1'
          c.fillRect(u - 2, v - 2, 4, 4)
        }
      }
      if (kind === 'lemon' && rnd() < 0.057) {
        let g = c.createRadialGradient(x - 4, y - 6, 1, x, y, 19)
        g.addColorStop(0, '#fff876')
        g.addColorStop(0.6, '#ffcd00')
        g.addColorStop(1, '#d2820b')
        c.fillStyle = g
        c.beginPath()
        c.ellipse(x, y, 13, 18, 0.24, 0, 7)
        c.fill()
      }
    }
  })
}
// Sunlit tips on the outer leaves, cool undersides and small gaps between sprays.
function canopy(kind) {
  const bloom = kind === 'rose'
  const colors = bloom
    ? ['#692742', '#983352', '#c94768', '#ec6684', '#ff9baf', '#ffbcc4', '#ffe2d5']
    : ['#113c3a', '#1e5039', '#276d41', '#4c8a39', '#73a839', '#b6ce4c', '#e7ea85']
  return texture(512, (c, n) => {
    let tufts = []
    for (let i = 0; i < 84; i++) {
      let a = i * 2.4,
        u = Math.sqrt(rnd()),
        r = (0.85 + 0.13 * sin(a * 4)) * u
      let x = 256 + 201 * r * cos(a),
        y = 275 + 172 * r * sin(a)
      tufts.push({ x, y, r })
    }
    tufts.sort((a, b) => b.y - a.y)
    for (let { x, y, r } of tufts) {
      let light = Math.max(0, Math.min(4, Math.floor((1 - y / 490) * 4.4 + 0.76 * rnd())))
      for (let i = 0; i < 42; i++) {
        const a = i * 2.4,
          l = Math.sqrt(rnd()) * 55
        const p = x + cos(a) * l,
          q = y + sin(a) * l
        const k = Math.max(0, Math.min(6, Math.round(light + 1.23 * rnd() - 0.58 + (0.42 - sin(a)) * 0.73)))
        c.fillStyle = colors[k]
        c.beginPath()
        if (bloom) {
          const rad = 4 + 9 * rnd()
          for (let j = 0; j < 5; j++) {
            const t = a + j * 1.257
            c.moveTo(p, q)
            c.quadraticCurveTo(
              p + cos(t - 0.53) * rad * 1.6,
              q + sin(t - 0.53) * rad * 1.6,
              p + cos(t) * rad,
              q + sin(t) * rad,
            )
            c.quadraticCurveTo(p + cos(t + 0.52) * rad * 0.92, q + sin(t + 0.52) * rad * 0.92, p, q)
          }
        } else {
          const rad = 12 + rnd() * 15
          c.moveTo(p, q)
          c.quadraticCurveTo(
            p + rad * cos(a - 0.72),
            q + rad * sin(a - 0.72),
            p + rad * 1.45 * cos(a),
            q + rad * 1.45 * sin(a),
          )
          c.quadraticCurveTo(p + rad * cos(a + 0.52), q + rad * sin(a + 0.52), p, q)
        }
        c.fill()
        if (bloom && i % 3 === 0) {
          c.fillStyle = '#ffdf9c'
          c.fillRect(p - 1.7, q - 1.7, 3.5, 3.5)
        }
      }
    }
  })
}
function foliage() {
  const plume = new T.PlaneGeometry(1, 1, 3, 3)
  const position = plume.attributes.position
  for (let i = 0; i < position.count; i++) {
    let x = position.getX(i),
      y = position.getY(i)
    position.setZ(i, 0.17 - 0.63 * (x * x + y * y))
  }
  plume.computeVertexNormals()
  for (let [kind, matrices] of garden) {
    const ornamental = ['grove', 'rose'].includes(kind)
    const mat = new T.MeshLambertMaterial({
      map: ornamental ? canopy(kind) : bouquet(kind),
      alphaTest: 0.31,
      side: T.DoubleSide,
      emissive: ornamental ? 0x231724 : 0x251814,
    })
    // A curved canopy scatters light evenly when viewed from the reverse side.
    if (ornamental)
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.season = twilight
        sh.uniforms.clock = seaTime
        sh.vertexShader =
          'uniform float clock;\n' +
          sh.vertexShader.replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
    transformed.x+=sin(clock*1.38+instanceMatrix[3].x+position.y*4.)*.009*(.63+position.y);
   `,
          )
        sh.fragmentShader =
          'uniform float season;\n' +
          sh.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
    outgoingLight=mix(outgoingLight,diffuseColor.rgb*mix(vec3(1.15,1.04,1.04),vec3(.54,.32,.52),season),.51);
    #include <opaque_fragment>`,
          )
      }
    let cells = new Map()
    for (const mt of matrices) {
      const e = mt.elements
      const w = Math.min(6, Math.hypot(e[0], e[1], e[2])) * 0.87
      for (let j = 8; j < 11; j++) e[j] *= w
      const key = ornamental ? Math.floor((e[12] + 22) / 46) + Math.floor((e[14] + 22) / 46) * 10 : 0
      if (!cells.has(key)) cells.set(key, [])
      cells.get(key).push(mt)
    }
    for (let arr of cells.values()) {
      let cl = new T.InstancedMesh(plume, mat, arr.length)
      arr.forEach((tr, i) => cl.setMatrixAt(i, tr))
      cl.castShadow = true
      cl.receiveShadow = true
      cl.computeBoundingSphere()
      scene.add(cl)
    }
  }
}

function flowers(x, y, z, s = 1, n = 30) {
  let k = n > 10 ? 4 : 2
  for (let j = 0; j < k; j++)
    cluster(
      'pink',
      x + (rnd() - 0.5) * s * 1.3,
      y + s * (0.18 + rnd() * 0.28),
      z + rnd() * 0.17 * s,
      s * 1.56,
      s * 1.28,
      (j * pi) / k,
      rnd() - 0.5,
    )
}
function pot(x, z) {
  obj(sphere, cream, x, 0.485, z, 0.464, 0.52, 0.464)
  for (let [h, radius] of [
    [0.08, 0.32],
    [0.24, 0.426],
    [0.63, 0.457],
    [0.835, 0.4],
    [0.885, 0.408],
  ])
    cyl(x, h, z, radius, 0.062, blue)
  for (let j = 0; j < 24; j++) {
    let a = (j * pi) / 12
    ball(blue, x + 0.456 * cos(a), 0.43 + sin(6 * a) * 0.065, z + 0.456 * sin(a), 0.043, 0.054, 0.043)
  }
  cyl(x, 0.82, z, 0.365, 0.14, wood)
  flowers(x, 0.9, z, 0.8)
}
function tree(x, y, z, s) {
  cyl(x, y + 1.43 * s, z, 0.137 * s, 2.86 * s, 0x74422a)
  for (let i = 0; i < 7; i++) {
    let a = i * 2.4,
      dx = cos(a) * s,
      dz = sin(a) * s
    rod([x, y + 1.52 * s, z], [x + 0.94 * dx, y + 3.04 * s, z + 0.94 * dz], 0.084 * s, 0x724128)
    let l = 1 + rnd() * 0.45,
      h = 3.15 + rnd() * 0.9
    leaf(0x46732b, x + dx * 0.52, y + h * s, z + dz * 0.52, 0.69 * s, 0.64 * s, 0.66 * s)
    for (let j = 0; j < 3; j++)
      cluster(
        'lemon',
        x + l * dx,
        y + s * (h + rnd() * 0.39 - 0.2),
        z + l * dz,
        2.65 * s,
        2.43 * s,
        a + j * 1.07,
        rnd() - 0.5,
      )
  }
  for (let i = 0; i < 11; i++) {
    let a = i * 2.4
    ball(
      0xffbd0a,
      x + cos(a) * 1.41 * s,
      y + (2.8 + rnd() * 0.72) * s,
      z + sin(a) * 1.4 * s,
      0.092 * s,
      0.117 * s,
      0.092 * s,
    )
  }
}
// Gate
for (let i = 0; i < 4; i++) box(cream, 0, 0.09 + 0.17 * i, -7.75, 8 - i * 0.55, 0.18, 4.5 - 0.66 * i)
for (let s of [-1, 1]) {
  let x = 2.46 * s
  box(stone, x, 2.5, -7.8, 0.82, 4.1, 0.95)
  box(cream, x, 2.5, -7.25, 0.53, 4, 0.17)
  for (let y of [0.84, 1.2, 4.24, 4.57]) box(gold, x, y, -7.8, 1.05, 0.17, 1.16)
  obj(cone, gold, x, 5, -7.8, 0.42, 0.94, 0.42)
  box(blue, s * 3.51, 3.28, -7.6, 0.92, 2.3, 0.13)
  box(gold, s * 3.51, 4.52, -7.6, 1.24, 0.1, 0.2)
  box(gold, s * 3.5, 3.26, -7.51, 0.4, 0.4, 0.09, 0, 0, 0.785)
  cyl(s * 4.45, 1.56, -6.75, 0.087, 3.12, iron)
  cyl(s * 4.45, 3.43, -6.75, 0.24, 0.64, 0xffd57b)
  obj(cone, iron, s * 4.45, 3.94, -6.75, 0.42, 0.47, 0.42)
  pot(s * 4.6, -5.85)
  tree(s * 6.7, 0, -7, 1.4)
}
arch(0, 4.3, -7.8, 2.42, 0.71, cream)
arch(0, 4.3, -7.32, 2.16, 0.13, gold)
arch(0, 4.3, -7.39, 2.65, 0.16, gold)
ball(gold, 0, 7, -7.6, 0.87, 0.87, 0.55)
ball(0x008cdf, 0, 7, -7.13, 0.61, 0.61, 0.27)
let gate = mesh(
  new T.PlaneGeometry(4.42, 5.9),
  new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: water.material.uniforms,
    vertexShader:
      'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 v;uniform float t;void main(){vec2 p=(v-.5)*vec2(2.,2.7);float d=length(vec2(p.x,max(0.,p.y-.35)));if(d>1.)discard;float l=length(p);float a=atan(p.y,p.x);float q=sin(3.*a-7.*l+t+sin(p.y*8.+t)*.45);float h=pow(abs(q),22.)*.5+pow(d,6.)*.69+pow(1.-v.y,5.);gl_FragColor=vec4(vec3(.006,.192,.98)+vec3(.92,.68,.3)*h,1.);}`,
  }),
  0,
  3.62,
  -7.74,
)
// Café
box(white, -15, 5.75, -6.5, 13, 3.7, 7)
box(cream, -15, 2, -9.78, 13, 4, 0.4)
box(roof, -15, 7.88, -6.5, 13.7, 0.43, 7.7)
box(0xe38145, -15, 8.18, -6.5, 12.85, 0.21, 6.6)
box(cream, -15, 4, -3, 13.3, 0.4, 0.6)
for (let j = 0; j < 4; j++) {
  let x = -21.15 + j * 4.1
  box(stone, x, 1.23, -3, 0.53, 2.46, 0.72)
  box(cream, x, 2.29, -3, 0.72, 0.23, 0.86)
  box(cream, x, 0.27, -3, 0.82, 0.54, 0.88)
  flowers(x, 4, -2.6, 1.08)
  for (let i = 0; i < 6; i++) flowers(x + 0.26 * sin(i), 4.3 - i * 0.32, -2.58, 0.48, 8)
  if (j === 3) break
  arch(x + 2.05, 2.24, -3, 2.04, 0.49, stone)
  windowAt(x + 2.05, 5.85, -2.99, 1.35)
  box(wood, x + 2.05, 0.52, -8, 3.7, 1.04, 1)
  box(stone, x + 2.05, 1.1, -8, 3.78, 0.13, 1.15)
  for (let k = 0; k < 5; k++) ball(0xdb8936, x + 0.65 + k * 0.65, 1.29, -8, 0.31, 0.15, 0.21)
  cyl(x + 2, 3.48, -5, 0.026, 1.1, iron)
  ball(0xffcb58, x + 2, 2.9, -5, 0.27, 0.34, 0.27)
}
const sign = texture(512, (c) => {
  c.fillStyle = '#fff1ce'
  c.fillRect(0, 0, 512, 512)
  c.strokeStyle = '#204978'
  c.lineWidth = 15
  c.beginPath()
  c.arc(256, 256, 236, 0, 7)
  c.stroke()
  c.fillStyle = '#204978'
  c.beginPath()
  c.ellipse(250, 270, 113, 55, 0, 0, 7)
  c.fill()
  c.beginPath()
  c.arc(152, 210, 52, 0, 7)
  c.fill()
  c.beginPath()
  c.moveTo(105, 203)
  c.lineTo(98, 133)
  c.lineTo(150, 180)
  c.lineTo(207, 131)
  c.lineTo(200, 216)
  c.fill()
  c.lineWidth = 21
  c.lineCap = 'round'
  for (let x of [164, 206, 306, 334]) {
    c.beginPath()
    c.moveTo(x, 288)
    c.lineTo(x - 15, 366)
    c.stroke()
  }
  c.beginPath()
  c.moveTo(350, 265)
  c.bezierCurveTo(441, 231, 391, 105, 352, 158)
  c.stroke()
})
mesh(new T.CircleGeometry(0.64, 48), new T.MeshBasicMaterial({ map: sign }), -9.55, 3.38, -1.65)
const panel = new T.BufferGeometry()
panel.setAttribute('position', new T.Float32BufferAttribute([0, 0.36, 0, 0, -0.36, 2.03, 1.015, -0.36, 1.758], 3))
panel.computeVertexNormals()
for (let x of [-19, -13]) {
  cyl(x, 1.55, 0.35, 0.053, 3.1, wood)
  for (let i = 0; i < 12; i++) obj(panel, i % 2 ? blue : white, x, 2.88, 0.35, 1, 1, 1, 0, (i * pi) / 6)
  cyl(x, 0.85, 0.35, 0.93, 0.12, cream)
  cyl(x, 0.41, 0.35, 0.12, 0.84, wood)
  for (let s of [-1, 1]) {
    let q = x + s * 1.42
    cyl(q, 0.47, 0.35, 0.42, 0.13, wood)
    box(wood, q + s * 0.37, 0.88, 0.35, 0.09, 0.74, 0.72)
    for (let a of [-0.23, 0.23]) for (let b of [-0.21, 0.21]) cyl(q + a, 0.24, 0.35 + b, 0.043, 0.48, wood)
  }
  cyl(x + 0.33, 0.99, 0.58, 0.14, 0.18, white)
}
for (let x of [-22, -8.3, 25]) {
  pot(x, 2.7)
  tree(x, 0, 4.6, 1.06)
}
// Glazed market
const glass = new T.MeshPhongMaterial({
  color: 0x81cdd9,
  transparent: true,
  opacity: 0.28,
  side: T.DoubleSide,
  depthWrite: false,
  shininess: 70,
})
let vault = mesh(new T.CylinderGeometry(4.5, 4.5, 16, 36, 1, true, 0, pi), glass, 17, 3.54, -3)
vault.rotation.set(0, 0, pi / 2)
for (let x = 9; x <= 25; x += 2) {
  for (let s of [-1, 1]) {
    box(iron, x, 1.8, -3 + s * 4.5, 0.16, 3.6, 0.16)
    cyl(x, 0.27, -3 + s * 4.5, 0.22, 0.54, gold)
  }
  for (let j = 0; j < 18; j++) {
    let a = (j * pi) / 18,
      b = ((j + 1) * pi) / 18
    rod([x, 3.54 + 4.5 * sin(a), -3 + 4.5 * cos(a)], [x, 3.54 + 4.5 * sin(b), -3 + 4.5 * cos(b)], 0.087, iron)
  }
}
for (let i = 0; i <= 12; i++) {
  let a = (pi * i) / 12
  box(iron, 17, 3.54 + 4.51 * sin(a), -3 + 4.51 * cos(a), 16.22, 0.09, 0.09)
}
cyl(17, 8, -3, 1.74, 0.5, iron)
ball(0x648da2, 17, 8.28, -3, 1.68, 1.16, 1.68)
cyl(17, 9.5, -3, 0.09, 1, gold)
for (let j = 0; j < 4; j++) {
  let x = 11 + j * 4
  for (let z of [1.85, -5.9]) {
    box(wood, x, 0.58, z, 3.58, 1.16, 1.32)
    for (let i = 0; i < 4; i++) {
      box(0xc4884a, x, 0.22 + i * 0.27, z + 0.66, 3.58, 0.21, 0.05)
      produce(j, i, x - 1.33 + i * 0.9, z)
    }
  }
  ball(0xffca67, x, 4.29, -3, 0.36, 0.46, 0.36)
  cyl(x, 6.12, -3, 0.04, 3.58, iron)
}
for (let j = 0; j < 4; j++) {
  windowAt(11 + j * 4, 2.4, -8.85, 1.6)
  flowers(11 + j * 4, 1.31, -8.4, 1)
}
for (let j = 0; j < 3; j++) {
  let x = -19.1 + 4.1 * j
  box(0x593429, x, 2.13, -9.41, 3.58, 2.98, 0.18)
  for (let y of [1.54, 2.22, 2.9]) {
    box(wood, x, y, -9.23, 3.62, 0.11, 0.32)
  }
}
for (let i = 0; i < 14; i++) {
  let x = -21.35 + i * 0.97
  box(wood, x, 7.58, -2.75, 0.13, 0.21, 0.95)
}
for (let x of [-22, -17, -11, -8, 8, 24]) {
  flowers(x, 5.78, -2.78, 0.62)
  if (x < 0) pot(x, -2)
}
for (let x of [-24.5, 36]) tree(x, 0, 7.9, 1.3)
for (let i = 0; i < 4; i++) {
  let x = 10.8 + i * 4
  pot(x, 2.94)
}
for (let x of [-21, -13, -6, 3, 12, 21]) {
  cyl(x, 1.68, 9.64, 0.07, 3.36, iron)
  cyl(x, 0.3, 9.64, 0.2, 0.6, iron)
  cyl(x, 3.36, 9.64, 0.19, 0.5, 0xffdc8e)
  obj(cone, iron, x, 3.77, 9.64, 0.31, 0.39, 0.31)
}
// Local architectural details
const ringCache = new Map(),
  cut = new T.PlaneGeometry(1, 1),
  brass = 0xf4b958,
  ink = 0x12344d
function rim(x, y, z, r, w, col, rx = 0, ry = 0) {
  const ratio = Math.max(0.01, Math.round((w / r) * 100) / 100)
  if (!ringCache.has(ratio)) ringCache.set(ratio, new T.TorusGeometry(1, ratio, 5, 24))
  obj(ringCache.get(ratio), col, x, y, z, r, r, r, rx, ry)
}
function swags(a, b, dip, count, beads) {
  let prev = a
  for (let k = 1; k <= count; k++) {
    let f = k / count,
      v = a.map((n, i) => n + (b[i] - n) * f)
    v[1] -= 4 * dip * f * (1 - f)
    rod(prev, v, 0.014, iron)
    prev = v
    if (beads && k % 2 === 1) {
      let [x, y, z] = v
      let dy = 0.13 + 0.13 * rnd()
      cyl(x, y - dy / 2, z, 0.013, dy, wood)
      cyl(x, y - dy, z, 0.055, 0.079, gold)
      ball(0xffe6a2, x, y - dy - 0.1, z, 0.084, 0.11, 0.084)
      if (k % 4 === 1) {
        cyl(x, y - dy - 0.3, z, 0.009, 0.2, gold)
        box(pick([0x277ea3, 0xe67354, 0xffdda2]), x, y - dy - 0.51, z, 0.1, 0.31, 0.014, 0.22, rnd(), 0.09)
      }
    }
  }
}
function plaque(x, y, z, w, h, title, sub, col = '#123f59') {
  let t = texture(512, (c) => {
    c.fillStyle = col
    c.fillRect(0, 0, 512, 512)
    c.strokeStyle = '#e8bd72'
    c.lineWidth = 5
    c.strokeRect(8, 12, 496, 488)
    c.lineWidth = 2
    c.strokeRect(15, 25, 482, 462)
    c.fillStyle = '#fff1cb'
    c.textAlign = 'center'
    c.save()
    c.scale(1, w / h)
    c.font = 'bold ' + Math.min((405 / title.length) * 1.56, (125 * h) / w) + 'px Georgia'
    c.fillText(title, 256, (235 * h) / w, 440)
    c.font = 'italic ' + Math.min((74 * h) / w, (360 / sub.length) * 1.75) + 'px Georgia'
    c.fillText(sub, 256, (395 * h) / w, 403)
    c.restore()
    c.fillStyle = '#edbc70'
    c.fillRect(138, 285, 236, 4)
  })
  box(0x593421, x, y, z - 0.045, w + 0.08, h + 0.09, 0.08)
  mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t }), x, y, z)
}
function wallLamp(x, y, z) {
  box(iron, x, y + 0.38, z, 0.11, 0.095, 0.69)
  cyl(x, y + 0.23, z + 0.32, 0.04, 0.32, iron)
  let u = z + 0.32
  obj(cone, iron, x, y + 0.12, u, 0.205, 0.22, 0.205)
  cyl(x, y - 0.14, u, 0.14, 0.35, 0xffdf8a)
  cyl(x, y - 0.336, u, 0.17, 0.072, iron)
  for (let j = 0; j < 4; j++)
    cyl(x + 0.14 * sin((j * pi) / 2), y - 0.15, u + 0.14 * cos((j * pi) / 2), 0.014, 0.38, iron)
  ball(brass, x, y - 0.413, u, 0.053, 0.07, 0.053)
}
function railing(x, y, z, w) {
  for (let j = 0; j < 2; j++) box(iron, x, y + j * 0.63, z, w, 0.055, 0.066)
  for (let j = 0; j <= 10; j++) {
    let u = x - w * 0.5 + (w * j) / 10
    cyl(u, y + 0.32, z, 0.019, 0.68, iron)
    if (!(j % 2)) ball(gold, u, y + 0.7, z, 0.04, 0.051, 0.04)
  }
  for (let j = 0; j < 5; j++) rim(x - w * 0.4 + j * w * 0.2, y + 0.32, z, w * 0.09, 0.017, iron)
}
// Transfer arch with fluted pilasters, a brass astrolabe and inlaid blue glass
for (let s of [-1, 1]) {
  let x = s * 2.46
  for (let j = 0; j < 7; j++) box(j % 2 ? cream : 0xffe2b2, x, 1.44 + 0.397 * j, -7.125, 0.54, 0.382, 0.085)
  for (let d of [-1, 1]) cyl(x + d * 0.23, 2.74, -7.05, 0.046, 3, 0xc4954d)
  for (let j = 0; j < 5; j++) {
    let y = 1.65 + j * 0.52
    box(blue, x, y, -7.057, 0.214, 0.214, 0.06, 0, 0, 0.785)
    box(brass, x, y, -7.018, 0.105, 0.105, 0.035, 0, 0, 0.785)
  }
  for (let y of [1.06, 4.29, 4.46]) box(cream, x, y, -7.72, 1.13, 0.066, 1.38)
  cyl(s * 3.2, 2.97, -7.4, 0.037, 3.91, gold)
  for (let a of [-1, 1]) {
    box(brass, s * 3.51 + a * 0.383, 3.28, -7.523, 0.028, 2.22, 0.04)
    box(brass, s * 3.51, 3.28 + a * 1.044, -7.51, 0.84, 0.032, 0.04)
  }
  rim(s * 3.51, 3.26, -7.48, 0.32, 0.019, brass)
  for (let j = 0; j < 5; j++) cyl(s * 4.45, 0.2 + j * 0.136, -6.75, 0.25 - 0.026 * j, 0.14, iron)
  for (let j = 0; j < 6; j++)
    cyl(s * 4.45 + 0.238 * sin((j * pi) / 3), 3.43, -6.75 + 0.238 * cos((j * pi) / 3), 0.022, 0.67, iron)
  for (let h of [0.87, 2.9, 3.05, 3.76, 4.16]) cyl(s * 4.45, h, -6.75, h > 3 && h < 4 ? 0.27 : 0.132, 0.077, brass)
  ball(gold, s * 4.45, 4.23, -6.75, 0.083, 0.12, 0.083)
  for (let j = 0; j < 4; j++) flowers(s * (4.7 + 0.61 * j), 0.24, -6.63, 0.63)
  for (let j = 0; j < 9; j++) {
    let xx = s * (5.06 + j * 0.4)
    box(stone, xx, 0.25, -6.48, 0.38, 0.49, 0.69)
    box(cream, xx, 0.54, -6.48, 0.4, 0.1, 0.72)
  }
}
for (let i = 0; i <= 30; i++) {
  let a = (pi * i) / 30
  box(i % 2 ? gold : 0x39759b, 2.43 * cos(a), 4.3 + 2.43 * sin(a), -7.206, 0.25, 0.214, 0.08, 0, 0, a)
  ball(cream, 2.43 * cos(a), 4.3 + 2.43 * sin(a), -7.15, 0.056, 0.056, 0.067)
}
for (let R of [0.64, 0.82, 0.99]) rim(0, 7, -7.02, R, 0.043, brass)
for (let i = 0; i < 16; i++) {
  let a = (i * pi) / 8
  box(brass, 0.89 * cos(a), 7 + 0.89 * sin(a), -7.04, 0.29, 0.09, 0.08, 0, 0, a)
}
box(0x63dbff, 0, 7, -6.865, 0.42, 0.42, 0.09, 0, 0, 0.785)
for (let i = 0; i < 4; i++) box(0xc7893c, 0, 0.135 + i * 0.17, -5.49 - i * 0.33, 7.92 - i * 0.55, 0.025, 0.04)
// A quiet, looping flock over the breakwater. Flapping is local to the wing root.
const gulls = new T.InstancedMesh(
  new T.BufferGeometry().setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [
        0, 0, -0.112, 0.36, 0.136, 0.06, 0, 0, 0.115, 0.36, 0.136, 0.06, 0.33, 0.1, -0.174, 0, 0, -0.112, 0.36,
        0.136, 0.06, 0.684, 0.024, -0.21, 0.33, 0.1, -0.174,
      ],
      3,
    ),
  ),
  new T.MeshBasicMaterial({ color: 0xfff5dd, side: T.DoubleSide }),
  18,
)
gulls.frustumCulled = false
scene.add(gulls)
const petals = new T.InstancedMesh(
  new T.TetrahedronGeometry(0.95),
  new T.MeshLambertMaterial({ side: T.DoubleSide }),
  115,
)
petals.frustumCulled = false
const drift = Array.from({ length: 115 }, (_, i) => {
  petals.setColorAt(i, new T.Color(pick([0xff97b4, 0xe42d7b, 0xffc8b6, 0xff6b8f])))
  return [
    i < 65 ? -21 + rnd() * 13 : 8 + 17 * rnd(),
    i < 65 ? -2.45 : 2.68,
    rnd() * 60,
    0.25 + rnd() * 0.26,
    0.017 + rnd() * 0.036,
  ]
})
scene.add(petals)
function seaBreeze(t) {
  for (let j = 0; j < 9; j++) {
    let a = t * 0.096 + j * 0.127
    m.position.set(
      13 + 35 * sin(a) - j * 0.76,
      6.8 + 1.7 * sin(t * 0.57 + j) + j * 0.38,
      37 + 9 * cos(a) + sin(7 * j) * 3.1,
    )
    for (let s of [-1, 1]) {
      let wing = (0.45 + 0.46 * sin(t * 1.31 + j * 0.74)) * sin(t * 5.04 + j)
      m.scale.set(1, 1, 1)
      m.rotation.set(0, a + (s < 0 ? pi : 0), wing, 'YXZ')
      m.updateMatrix()
      gulls.setMatrixAt(j * 2 + (s + 1) / 2, m.matrix)
    }
  }
  gulls.instanceMatrix.needsUpdate = true
  for (let i = 0; i < drift.length; i++) {
    let [x, z, p, v, w] = drift[i],
      a = t + p,
      y = (a * v) % 4.4
    m.position.set(x + 0.33 * sin(a * 1.82) + 0.57 * y, 4.61 - y, z + 0.47 * cos(a * 1.48) + 0.73 * y)
    m.scale.set(w, w * 0.23, w * 0.68)
    m.rotation.set(a * 1.3, p, a * 0.79)
    m.updateMatrix()
    petals.setMatrixAt(i, m.matrix)
  }
  petals.instanceMatrix.needsUpdate = true
}
const motes = new T.BufferGeometry(),
  spark = []
for (let i = 0; i < 140; i++) spark.push((rnd() - 0.5) * 4, rnd() * 4.75, -7.5 + rnd() * 1.28)
motes.setAttribute('position', new T.Float32BufferAttribute(spark, 3))
const dust = new T.Points(
  motes,
  new T.PointsMaterial({
    color: 0xe3ffff,
    size: 0.047,
    transparent: true,
    opacity: 0.85,
    blending: T.AdditiveBlending,
  }),
)
scene.add(dust)
// Upper windows, tiled eaves, balcony rails and dangling vines
for (let j = 0; j < 3; j++) {
  let x = -19.1 + j * 4.1
  box(cream, x, 4.79, -2.7, 2.96, 0.16, 0.85)
  railing(x, 4.95, -2.24, 2.84)
  for (let k = 0; k < 3; k++) {
    let u = x - 0.83 + k * 0.84
    box(0xa45030, u, 5.05, -2.34, 0.7, 0.28, 0.26)
    flowers(u, 5.17, -2.23, 0.5)
  }
  for (let k = 0; k < 18; k++) {
    let a = ((k + 0.5) * pi) / 18
    box(k % 2 ? 0xf7d5a2 : 0xffebc2, x + 2.046 * cos(a), 2.24 + 2.046 * sin(a), -2.645, 0.416, 0.34, 0.12, 0, 0, a)
  }
  arch(x, 2.24, -2.56, 1.84, 0.055, 0xaf7846)
  for (let y of [1.33, 1.48]) box(0xd8a359, x, y, -9, 3.85, 0.043, 0.14)
  box(0x723918, x, 0.6, -7.48, 3.58, 0.93, 0.054)
  for (let k = 0; k < 12; k++) box(0xaf6533, x - 1.65 + k * 0.3, 0.57, -7.435, 0.259, 0.82, 0.06)
  for (let k = 0; k < 2; k++) {
    let u = x - 1.04 + k * 2.08
    cyl(u, 3.31, -4.69, 0.024, 1.22, iron)
    cyl(u, 2.78, -4.69, 0.244, 0.085, iron)
    obj(cone, iron, u, 2.92, -4.69, 0.25, 0.29, 0.25)
    ball(0xffdf8a, u, 2.675, -4.69, 0.116, 0.134, 0.116)
  }
}
for (let j = 0; j < 4; j++) {
  let x = -21.15 + j * 4.1
  wallLamp(x, 2.07, -2.5)
  for (let i = 0; i < 9; i++) box(i % 3 ? 0xf7dab7 : 0xe9ca9c, x, 0.62 + i * 0.175, -2.622, 0.514, 0.162, 0.063)
  for (let k = 0; k < 12; k++) {
    let y = 7.4 - k * 0.278
    cluster(
      k % 3 ? 'pink' : 'lemon',
      x + 0.24 * sin(k * 0.66),
      y,
      -2.64,
      0.8 + rnd() * 0.65,
      1.14,
      0.27 * sin(k),
      k,
    )
  }
}
for (let k = 0; k < 65; k++) {
  let x = -21.7 + k * 0.21
  rod([x, 8.09, -2.65], [x, 8.41, -5.41], 0.111, pick([0xa84321, 0xcb5432, 0xde6e40]))
}
box(cream, -15, 7.39, -2.73, 13.44, 0.155, 0.62)
plaque(-15, 4.37, -2.126, 2.75, 0.62, 'Café des Chats', 'Pâtisserie  ·  041')
box(iron, -9.55, 4.22, -2.29, 0.074, 0.085, 1.62)
for (let s of [-1, 1]) cyl(-9.55 + s * 0.29, 4, -1.67, 0.018, 0.42, iron)
rim(-9.55, 3.38, -1.604, 0.65, 0.042, brass)
plaque(-9.89, 0.82, 0.84, 0.94, 1.19, 'MENU', 'Lemon tart    12', '#194239')
for (let dx of [-0.45, 0.45]) box(wood, -9.89 + dx, 0.72, 0.78, 0.066, 1.41, 0.071)
for (let x of [-19, -13]) {
  for (let j = 0; j < 24; j++) {
    let a = (j * pi) / 12

    if (j % 2 === 0) rod([x, 3.218, 0.35], [x + 2.013 * sin(a), 2.495, 0.35 + 2.013 * cos(a)], 0.017, cream)
  }
  ball(gold, x, 3.31, 0.35, 0.09, 0.125, 0.09)
  for (let s of [-1, 1]) {
    let u = x + s * 1.42
    cyl(u, 0.544, 0.35, 0.394, 0.072, blue)
    for (let a of [-0.28, 0.28]) cyl(u + s * 0.38, 0.932, 0.35 + a, 0.04, 0.92, wood)
    for (let j = 0; j < 6; j++) cyl(u + s * 0.418, 0.944, 0.065 + j * 0.115, 0.018, 0.61, 0xcb8b52)
    for (let a of [-0.3, 0.3]) box(0xcb8855, u, 0.38, 0.35 + a, 0.51, 0.042, 0.066)
  }
  for (let [dx, dz] of [
    [-0.43, 0.23],
    [0.26, -0.46],
    [0.33, 0.23],
  ]) {
    let u = x + dx,
      z = 0.35 + dz
    cyl(u, 0.928, z, 0.197, 0.02, white)
    cyl(u, 0.997, z, 0.099, 0.13, white)
    cyl(u, 1.064, z, 0.089, 0.01, 0x53231a)
    rim(u + 0.102, 1, z, 0.041, 0.013, cream)
  }
  cyl(x - 0.14, 0.931, 0.96, 0.23, 0.018, white)
  cyl(x - 0.14, 0.973, 0.96, 0.175, 0.074, 0xd66f29)
  cyl(x - 0.14, 1.015, 0.96, 0.151, 0.017, 0xffdc54)
  for (let i = 0; i < 8; i++)
    ball(white, x - 0.14 + 0.124 * sin((i * pi) / 4), 1.044, 0.96 + 0.124 * cos((i * pi) / 4), 0.032, 0.04, 0.032)
}
swags([-21, 6.6, -2.18], [-8.7, 6.45, -2.18], 1.77, 32, true)
swags([-8.7, 6.45, -2.18], [-4.45, 4.18, -6.75], 0.56, 12, true)
// Produce awnings, joinery and ironwork
for (let j = 0; j <= 8; j++) {
  let x = 9 + 2 * j
  for (let z of [1.5, -7.5]) {
    for (let y of [0.16, 0.35, 0.68, 2.85, 3.22, 3.48]) cyl(x, y, z, y < 0.4 ? 0.25 : 0.15, 0.095, gold)
    for (let s of [-1, 1]) rod([x, 2.55, z], [x + s * 0.86, 3.48, z], 0.048, iron)
  }
  for (let i = 0; i <= 12; i++) {
    let a = (i * pi) / 12
    ball(brass, x, 3.54 + 4.54 * sin(a), -3 + 4.54 * cos(a), 0.094, 0.094, 0.094)
  }
  if (j % 2 === 0) {
    rod([x, 2.07, 1.5], [x, 2.78, 3.27], 0.047, iron)
    cyl(x, 1.35, 3.26, 0.045, 2.72, iron)
    cyl(x, 0.22, 3.26, 0.126, 0.44, iron)
    wallLamp(x, 2.32, 3.19)
    cluster('pink', x, 3.51, 1.96, 1.29, 1.4, 0, 0)
  }
  if (j < 8) {
    let u = x + 1
    rim(u, 3.98, 1.52, 0.34, 0.033, brass)
    for (let s of [-1, 1]) {
      rod([u + s * 0.23, 3.78, 1.53], [u + s, 4.34, 1.53], 0.024, brass)
      rim(u + s * 0.67, 3.82, 1.56, 0.138, 0.02, iron)
    }
  }
}
for (let x of [9, 25]) {
  for (let i = 1; i < 12; i++)
    rod([x, 3.54, -3], [x, 3.54 + 4.46 * sin((i * pi) / 12), -3 + 4.46 * cos((i * pi) / 12)], 0.038, iron)
  rim(x, 3.54, -3, 1.04, 0.098, brass, 0, pi / 2)
  box(iron, x, 3.54, -3, 0.18, 0.21, 9.5)
}
for (let j = 0; j < 4; j++) {
  let x = 11 + 4 * j
  const names = ['Citron', 'Pomodoro', 'Fiorista', 'Panetteria']
  const prices = ['Orchard   /   04', 'Riviera   /   06', 'Bouquets   /   09', 'Pane   /   05']
  plaque(x, 2.119, 3.31, 1.38, 0.48, names[j], prices[j])
  for (let s of [-1, 1]) cyl(x + 0.58 * s, 2.409, 3.29, 0.012, 0.34, gold)
  for (let z of [1.85, -5.9]) {
    for (let k = 0; k < 5; k++) {
      let u = x - 1.78 + k * 0.889
      box(0x713818, u, 0.84, z + 0.728, 0.084, 1.14, 0.09)
      box(0xbd8049, u, 1.29, z, 0.058, 0.249, 1.42)
      for (let y of [0.42, 0.91, 1.27]) ball(iron, u, y, z + 0.787, 0.022, 0.022, 0.022)
    }
    for (let y of [0.18, 1.17, 1.31]) box(0xe2ab66, x, y, z + 0.704, 3.67, 0.093, 0.082)
    for (let k = 0; k < 4; k++) {
      let u = x - 1.33 + k * 0.89
      box(cream, u, 1.054, z + 0.798, 0.456, 0.225, 0.028)
      if (j === 2) flowers(u, 1.289, z, 0.72)
    }
  }
  swags([x - 2, 4.86, 1.62], [x + 2, 4.86, 1.62], 0.68, 12, true)
  for (let z of [-1.65, -4.5]) {
    let u = x - 0.2
    box(0x77411f, u, 0.52, z, 2.57, 1.04, 0.84)
    box(stone, u, 1.066, z, 2.73, 0.083, 0.94)
  }
}
for (let i = 0; i < 24; i++) {
  let a = (i * pi) / 12
  rod([17 + 1.67 * cos(a), 8.2, -3 + 1.67 * sin(a)], [17 + 1.18 * cos(a), 9.13, -3 + 1.18 * sin(a)], 0.046, gold)
}
rim(17, 8.24, -3, 1.76, 0.086, gold, pi / 2)
for (let i = 0; i < 5; i++) cyl(17, 9.42 + i * 0.105, -3, 0.61 - 0.092 * i, 0.115, iron)
ball(brass, 17, 10.11, -3, 0.19, 0.19, 0.19)
for (let x of [-21, -13, -6, 3, 12, 21]) {
  for (let j = 0; j < 4; j++)
    cyl(x + 0.176 * sin((j * pi) / 2), 3.365, 9.64 + 0.176 * cos((j * pi) / 2), 0.019, 0.544, iron)
  for (let h of [0.28, 0.61, 2.75, 3.08, 3.61, 3.94])
    cyl(x, h, 9.64, h === 3.08 || h === 3.61 ? 0.235 : 0.115, 0.075, brass)
  box(iron, x, 2.89, 9.64, 1.1, 0.06, 0.072)
  box(blue, x + 0.34, 2.24, 9.64, 0.446, 1.19, 0.049)
  box(brass, x + 0.34, 2.31, 9.6, 0.27, 0.27, 0.052, 0, 0, 0.785)
  box(brass, x + 0.34, 1.78, 9.59, 0.44, 0.04, 0.035)
}
for (let x of [-23, -7, 6, 24]) {
  for (let j = 0; j < 4; j++) box(0xb0723e, x, 0.43, 8.09 + j * 0.135, 1.94, 0.075, 0.12)
  for (let j = 0; j < 3; j++) box(wood, x, 0.63 + j * 0.157, 8.017, 1.94, 0.13, 0.07)
  for (let q of [-0.77, 0.77]) {
    box(iron, x + q, 0.51, 8, 0.063, 1.02, 0.069)
    box(iron, x + q, 0.214, 8.57, 0.067, 0.43, 0.064)
    rim(x + q, 0.557, 8.32, 0.25, 0.027, iron, 0, pi / 2)
  }
}
// The bay continues past the playable promenade.
const twig = new T.TetrahedronGeometry(0.95)
function gardenWall(x, z, w, h) {
  box(stone, x, h / 2, z, w, h, 0.73)
  for (let i = 0; i < w; i++) {
    box(cream, x - w * 0.5 + i + 0.5, h, z, 0.993, 0.12, 0.89)
    cluster(i % 4 ? 'lemon' : 'pink', x - w * 0.5 + i + 0.5, h + 0.36, z + 0.27, 1.81, 1.41, 0.45 * sin(i), 0.12)
  }
}
for (let s of [-1, 1]) {
  if (s < 0) gardenWall(s * 32, 4.25, 11, 1.05)
}
for (let j = 0; j < 3; j++) {
  let x = [-22.2, -7.26, 25.61][j]
  for (let i = 0; i < 11; i++) box(cream, x, 0.13 + i * 0.233, -8.2 - i * 0.46, 2.45, 0.26 + i * 0.43, 0.49)
}
// Railings, lanterns and roof ridges along the quay
for (let j = 0; j < 12; j++) {
  let x = -5.6 + j
  let h = 1.12 + 1.5 * (1 - Math.abs(x) / 7)
  for (let k = 0; k < 3; k++) cluster('lemon', x, h + 0.28 * k, -10.9, 2.6, 1.73, 0.28 * k, 0)
}
// Harbour banners, lantern chains and bougainvillea frame each approach.
const flagGeo = new T.BufferGeometry()
flagGeo.setAttribute('position', new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0, -1, 0.21], 3))
flagGeo.computeVertexNormals()
function fiesta(a, b, dip, count) {
  swags(a, b, dip, count, false)
  for (let i = 0; i < count; i++) {
    let f = (i + 0.5) / count,
      [x, y, z] = a.map((v, k) => v + (b[k] - v) * f)
    y -= 4 * dip * f * (1 - f)
    if (i % 3 === 1) {
      cyl(x, y - 0.14, z, 0.019, 0.28, iron)
      cyl(x, y - 0.28, z, 0.092, 0.09, brass)
      ball(0xffde91, x, y - 0.48, z, 0.152, 0.195, 0.152)
      cyl(x, y - 0.66, z, 0.051, 0.07, gold)
    } else
      obj(
        flagGeo,
        [0x287d99, cream, 0xdd643b, 0xe9ae32, 0x23578b, cream][i % 6],
        x,
        y,
        z,
        0.43,
        0.54,
        0.54,
        0,
        -Math.atan2(b[2] - a[2], b[0] - a[0]),
        0.09 * sin(i),
      )
  }
}
fiesta([-8.8, 7.78, -2.51], [9, 8.19, -2.96], 1.17, 32)
fiesta([9, 6.78, 0.08], [24.6, 6.36, 5.4], 1.22, 26)
fiesta([-22, 6.31, 4.4], [-8.3, 6.11, 4.6], 1.37, 24)
for (let x of [-22, -8.3, 24.7]) {
  let z = x > 0 ? 5.4 : 4.6
  cyl(x, 3.2, z, 0.068, 6.4, iron)
  ball(gold, x, 6.42, z, 0.138, 0.18, 0.138)
  for (let k = 0; k < 7; k++) cluster('pink', x + 0.4 * sin(k), k * 0.32 + 4.2, z + 0.4, 1.77, 1.32, k, 0)
}
for (let s of [-1, 1]) {
  let x = s * 6.37
  for (let j = 0; j < 4; j++) {
    let u = x + s * (0.36 - j * 0.41)
    let h = 4.27 + j * 0.48
    rod([x, 1.2, -7.1], [u, h, -6.54], 0.062, wood)
    for (let k = 0; k < 4; k++)
      cluster('pink', u + 0.31 * k - 0.45, h, -6.54 + 0.15 * k, 2.12, 1.88, k * 0.77, rnd())
  }
}
for (let i = 0; i < 18; i++)
  cluster('pink', -21.21 + i * 0.716, 7.51 + sin(i) * 0.09, -2.74, 1.49, 1.13, 0.13, rnd() - 0.5)
for (let j = 0; j < 5; j++) {
  let x = 9 + j * 4
  for (let i = 0; i < 6; i++)
    cluster('pink', x + 0.27 * sin(i), 3.58 - 0.212 * i, 2.15, 0.8, 0.81, 0.36 * cos(i), 0.12)
}
for (let i = 0; i < 7; i++) {
  let x = 10.97 + 2 * i,
    z = 1.55
  for (let k = 0; k < 2; k++) {
    let u = x + k * 1.06
    rod([u, 3.4, z], [u + 0.5, 4.41, z], 0.024, gold)
  }
}
// Shop canopies, cabinet glazing, bread, hand-painted enamel, lantern cases
for (let x of [-19.1, -15, -10.9]) {
  for (let j = 0; j < 2; j++) box(0x48231b, x, 1.272 + j * 0.5, -7.501, 3.45, 0.037, 0.059)

  mesh(
    new T.PlaneGeometry(3.43, 0.49),
    new T.MeshPhongMaterial({ transparent: true, opacity: 0.169, color: 0xc5ecff, depthWrite: false }),
    x,
    1.52,
    -7.51,
  )
}
for (let x of [-19, -13]) {
  for (let s of [-1, 1]) {
    let u = x + s * 1.42
    for (let k = 0; k < 5; k++) box(0xa96a41, u + s * 0.44, 0.72 + 0.113 * k, 0.35, 0.06, 0.074, 0.71)
    for (let side of [-1, 1])
      rod([u + s * 0.365, 1.245, 0.35 + side * 0.35], [u - s * 0.32, 0.65, 0.35 + side * 0.35], 0.027, wood)
  }
  for (let j = 0; j < 12; j++) {
    let a = ((j + 0.5) * pi) / 6
    box(j % 2 ? blue : white, x + 1.961 * sin(a), 2.416, 0.35 + 1.961 * cos(a), 1.052, 0.222, 0.029, 0, a)
    box(0xe3c38a, x + 1.962 * sin(a), 2.321, 0.35 + 1.962 * cos(a), 1.057, 0.032, 0.037, 0, a)
  }
}
for (let i = 0; i < 4; i++) wallLamp(10.8 + i * 4, 3.3, -1)
for (let j = 0; j < 7; j++) {
  let x = 11 + j * 2
  for (let s of [-1, 1]) {
    box(iron, x, 1.8, -3 + s * 4.37, 0.086, 3.61, 0.1)
    cyl(x, 0.35, -3 + s * 4.37, 0.124, 0.66, gold)
  }
}
for (let i = 0; i < 8; i++) {
  let x = 9 + 2 * i
  // horizontal bands accent the market roof
  for (let k = 0; k < 9; k++) {
    let a = ((2 * k + 1) * pi) / 18
    box(0x387184, x + 1, 3.54 + 4.54 * sin(a), -3 + 4.54 * cos(a), 2.05, 0.046, 0.046)
  }
}
// Painted produce cards share one texture and one draw call on both counters.
const cardAtlas = texture(1024, (c) => {
  const cards = [
    ['Limone', '4'],
    ['Arancia', '6'],
    ['Lime', '4'],
    ['Cedro', '7'],
    ['Pomodoro', '6'],
    ['Peperone', '5'],
    ['Oliva', '8'],
    ['Ciliegia', '7'],
    ['Rosa', '9'],
    ['Verbena', '8'],
    ['Viola', '9'],
    ['Menta', '4'],
    ['Brioche', '8'],
    ['Pane', '5'],
    ['Torta', '9'],
    ['Focaccia', '6'],
  ]
  c.textAlign = 'center'
  cards.forEach(([item, price], i) => {
    c.save()
    c.translate(256 * (i % 4), 256 * Math.floor(i / 4))
    c.fillStyle = '#fff1cf'
    c.fillRect(0, 0, 256, 256)
    c.strokeStyle = '#b78041'
    c.lineWidth = 5
    c.strokeRect(9, 12, 238, 232)
    c.scale(1, 1.91)
    c.fillStyle = '#143757'
    c.font = 'italic bold 41px Georgia'
    c.fillText(item, 128, 57, 210)
    c.fillStyle = '#913b23'
    c.font = 'bold 34px Georgia'
    c.fillText('–  ' + price + '  –', 128, 109)
    c.restore()
  })
})
const cards = [],
  cardUV = []
function priceCard(x, y, z, id) {
  const u = (id % 4) * 0.25,
    v = 1 - Math.floor(id / 4) * 0.25
  for (let [i, j] of [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 0],
    [1, 1],
    [0, 1],
  ]) {
    cards.push(x + (i - 0.5) * 0.464, y + (j - 0.5) * 0.238, z)
    cardUV.push(u + 0.002 + i * 0.246, v - 0.248 + j * 0.246)
  }
}
for (let j = 0; j < 4; j++)
  for (let i = 0; i < 4; i++) for (let z of [2.675, -5.075]) priceCard(9.67 + j * 4 + i * 0.89, 1.054, z, j * 4 + i)
const labels = new T.BufferGeometry()
labels.setAttribute('position', new T.Float32BufferAttribute(cards, 3))
labels.setAttribute('uv', new T.Float32BufferAttribute(cardUV, 2))
mesh(labels, new T.MeshBasicMaterial({ map: cardAtlas }), 0, 0, 0)
function produce(j, i, x, z) {
  const colors = [
    [0xfecd17, 0xf4820d, 0x98c232, 0xffba0f],
    [0xf33821, 0xff8038, 0x78912d, 0xc51b38],
  ]
  if (j === 2) return
  if (j === 3) {
    for (let k = 0; k < 7; k++) {
      let u = x + ((k % 3) - 1) * 0.236,
        v = z - 0.34 + Math.floor(k / 3) * 0.34
      ball(k % 2 ? 0xcd752c : 0xe4973b, u, 1.31, v, 0.132, 0.134, 0.237, 0.13, 0, 0.11)
      for (let l of [-1, 0, 1]) ball(0xffdb9c, u, 1.421, v + l * 0.096, 0.077, 0.021, 0.012, 0, 0.5, 0.17)
    }
    return
  }
  for (let k = 0; k < 18; k++) {
    let u = x + ((k % 3) - 1) * 0.232 + 0.033 * (rnd() - 0.5),
      v = z - 0.394 + Math.floor((k % 12) / 3) * 0.248
    const h = k < 12 ? 1.28 : 1.443
    if (k >= 12) v += 0.104
    let size = j && i >= 2 ? 0.094 : 0.124
    ball(colors[j][i], u, h, v, size, i === 0 && !j ? 0.15 : size, size, 0.13, k, 0.23)
    if (k % 3 === 0) leaf(0x548537, u + 0.037, h + size, v, 0.083, 0.017, 0.039, 0, k * 0.3, 0.51)
  }
}
// The rear shutters are recessed into a continuous wall, under the glass ribs.
box(0xffedd0, 17, 1.957, -9.24, 16.43, 3.92, 0.54)
box(cream, 17, 3.98, -9.24, 16.71, 0.219, 0.817)
box(roof, 17, 4.141, -9.21, 16.81, 0.177, 0.911)
for (let x = 9; x <= 25; x += 4) {
  box(stone, x, 1.931, -8.896, 0.272, 3.85, 0.227)
  box(gold, x, 3.754, -8.895, 0.419, 0.114, 0.357)
}
for (let j = 0; j < 4; j++) {
  const x = 11 + j * 4
  for (let s of [-1, 1]) {
    const u = x + 1.79 * s
    for (let z of [-4.952, -1.048]) {
      box(iron, u, 3.791, z, 0.112, 0.757, 0.116)
      for (let y of [0.37, 1.47, 3.29, 3.89]) cyl(u, y, z, 0.124, 0.061, brass)
      rod([u, 3.421, z], [u + 0.519 * s, 4.187, z], 0.029, gold)
    }
  }
  for (let z of [-4.952, -1.048]) {
    box(iron, x, 4.18, z, 4.035, 0.119, 0.139)
    rod([x, 4.19, z], [x, 7.63, z], 0.028, iron)
  }
}
for (let x of [-19.1, -15, -10.9]) {
  box(0xf9d186, x, 1.731, -7.631, 3.392, 0.012, 0.026)
  for (let k = 0; k < 6; k++) {
    const u = x - 1.46 + 0.58 * k
    box(0xf2dfab, u, 1.127, -7.364, 0.312, 0.137, 0.029)
    box(0x9d744b, u, 1.132, -7.344, 0.199, 0.023, 0.009)
  }
}

// Foreground seams, mooring rings and ropes
for (let x = -36; x < 36; x += 4) {
  if (x !== 28 && x !== 32) rim(x + 2, 0.53, 9.619, 0.097, 0.021, brass)
  for (let z of [9.35, 9.52]) box(0x806043, x + 2, 0.028, z, 3.987, 0.015, 0.034)
  for (let j = 0; j < 7; j++) box(0xfff0c8, x + j * 0.56, 0.005, 9.24, 0.546, 0.025, 0.16)
}
for (let j = 0; j < 8; j++) {
  let x = -42 + j * 13,
    z = 22 + sin(j * 2.8) * 3
  cyl(x, -0.68, z, 0.211, 0.78, 0xd63f2a)
  cyl(x, -0.612, z, 0.217, 0.14, white)
  ball(0xdd4626, x, -0.29, z, 0.208, 0.189, 0.208)
  rim(x, -1.064, z, 0.47, 0.028, white, pi / 2)
}
for (let x of [-31]) {
  gardenWall(x, 8, 10, 1)
  for (let j = 0; j < 6; j++) cluster('pink', x + 1.6 * j - 4, 1.3, 8, 1.92, 1.46, 0.3, 0.12)
}
// Shop fittings, enamel ware, hand-painted bottles and the café's working counter.
const mahogany = 0x60331e,
  biscuit = 0xcf8641,
  mint = 0x218f85,
  berry = 0xa52745
function bottle(x, y, z, col, s = 1) {
  const c = s * 0.089
  cyl(x, y + 0.143 * s, z, c, 0.286 * s, col)
  ball(col, x, y + 0.27 * s, z, c, 0.073 * s, c)
  cyl(x, y + 0.337 * s, z, c * 0.44, 0.129 * s, col)
  cyl(x, y + 0.404 * s, z, c * 0.51, 0.035 * s, brass)
  cyl(x, y + 0.151 * s, z, c * 1.02, 0.114 * s, 0xffe5b2)
  cyl(x, y + 0.19 * s, z, c * 1.03, 0.01 * s, 0xb07625)
  cyl(x, y + 0.103 * s, z, c * 1.03, 0.01 * s, 0xb07625)
  ball(berry, x, y + 0.153 * s, z + (z > -2 ? -c : c), 0.022 * s, 0.03 * s, 0.006)
}
function pastry(x, y, z, k) {
  const jam = [berry, 0xfbb322, 0x8a4225, 0xdc4e70][k % 4]
  cyl(x, y + 0.009, z, 0.207, 0.019, white)
  cyl(x, y + 0.064, z, 0.155, 0.09, k % 2 ? biscuit : mahogany)
  cyl(x, y + 0.09, z, 0.157, 0.024, cream)
  cyl(x, y + 0.117, z, 0.151, 0.042, jam)
  for (let i = 0; i < 6; i++)
    ball(cream, x + 0.119 * cos((i * pi) / 3), y + 0.146, z + 0.119 * sin((i * pi) / 3), 0.038, 0.035, 0.038)
  ball(berry, x, y + 0.162, z, 0.047, 0.049, 0.047)
}
function mug(x, y, z, col) {
  cyl(x, y + 0.012, z, 0.127, 0.024, white)
  cyl(x, y + 0.084, z, 0.078, 0.131, col)
  cyl(x, y + 0.15, z, 0.08, 0.014, gold)
  cyl(x, y + 0.158, z, 0.073, 0.009, mahogany)
  rim(x + 0.094, y + 0.096, z, 0.049, 0.011, col)
}
function chalk(x, y, z, title, rows) {
  let t = texture(768, (c, n) => {
    c.fillStyle = '#1b393b'
    c.fillRect(0, 0, n, n)
    c.strokeStyle = '#dfbd78'
    c.lineWidth = 3
    c.strokeRect(14, 14, 740, 740)
    c.strokeRect(24, 24, 720, 720)
    c.fillStyle = '#f6c36b'
    c.textAlign = 'center'
    c.font = 'italic bold 84px Georgia'
    c.fillText(title, 384, 141, 660)
    c.font = '28px Georgia'
    c.fillText('~   C A F É    D E S    C H A T S   ~', 384, 206)
    c.fillRect(94, 236, 580, 3)
    rows.forEach(([a, b], j) => {
      c.font = 'italic 52px Georgia'
      c.textAlign = 'left'
      c.fillStyle = '#fff2ce'
      c.fillText(a, 76, 334 + j * 99, 496)
      c.fillStyle = '#efc777'
      c.textAlign = 'right'
      c.fillText(b, 687, 334 + j * 99)
    })
    c.font = '31px Georgia'
    c.textAlign = 'center'
    c.fillText('✧     P O R T    0 4 1     ✧', 384, 710)
  })
  box(mahogany, x, y, z - 0.036, 2.04, 1.8, 0.071)
  mesh(new T.PlaneGeometry(1.94, 1.7), new T.MeshBasicMaterial({ map: t }), x, y, z)
}
chalk(-15, 2.63, -8.81, 'Maison 041', [
  ['Espresso', '6'],
  ['Café au lait', '9'],
  ['Tarte au citron', '12'],
  ['Brioche', '8'],
])
for (let x of [-19.1, -15, -10.9]) {
  for (let i = 0; i < 12; i++) box(0x834027, x - 1.65 + i * 0.3, 3.849, -6.23, 0.284, 0.052, 6.69)
  for (let s of [-1, 1]) {
    box(mahogany, x + 1.83 * s, 2.1, -9.18, 0.15, 3.56, 0.25)
    box(brass, x + 1.83 * s, 3.4, -9.035, 0.093, 0.112, 0.063)
    wallLamp(x + 1.82 * s, 2.89, -8.91)
  }
  for (let i = 0; i < 3; i++) box(0x5c321b, x, 3.748, -3.46 - i * 2.39, 4.1, 0.2, 0.214)
  for (let j = 0; j < 3; j++) {
    box(0xe1b778, x, 0.235 + j * 0.295, -7.39, 3.49, 0.02, 0.022)
    for (let k = 0; k < 10; k++) {
      let a = x - 1.51 + k * 0.331
      if (x === -15 && k > 1 && k < 8) continue
      let y = 1.605 + j * 0.68
      if ((k + j) % 4 === 0) {
        for (let q = 0; q < 4; q++) cyl(a, y + 0.033 + q * 0.046, -9.114, 0.136, 0.036, q % 2 ? white : blue)
      } else bottle(a, y, -9.113, pick([0x315d55, 0x7c3115, 0x28677b, 0xcc7626]), 0.77 + rnd() * 0.48)
    }
  }
  for (let i = 0; i < 6; i++) {
    let a = x - 1.46 + 0.58 * i
    pastry(a, 1.18, -7.788, i + (x === -15 ? 1 : 0))
    if (i % 2 === 1) mug(a, 1.81, -7.73, blue)
  }
  box(mahogany, x, 1.772, -7.95, 3.56, 0.059, 0.98)
  box(gold, x, 1.78, -7.445, 3.61, 0.036, 0.047)
  for (let i = 0; i < 4; i++) cyl(x - 1.71 + 1.14 * i, 1.475, -7.49, 0.025, 0.595, brass)
}
for (let x of [-21.29, -17.06, -12.95, -8.71]) {
  box(mahogany, x, 3.704, -6.36, 0.225, 0.286, 6.5)
  box(wood, x, 1.864, -9.35, 0.295, 3.74, 0.29)
}
for (let s of [-1, 1]) {
  let x = -15 + 6.45 * s
  box(cream, x, 1.946, -7.9, 0.145, 3.9, 3.7)
  box(mahogany, x - s * 0.09, 0.525, -7.9, 0.101, 1.05, 3.76)
  box(brass, x - s * 0.17, 1.07, -7.9, 0.1, 0.053, 3.76)
}
for (let z of [-6.82, -3.63]) box(blue, -15, 0.012, z, 12.54, 0.022, 0.06)
for (let i = 0; i < 8; i++) {
  let x = -20.6 + i * 1.58
  box(0xf1cf8c, x, 0.015, -6.41, 0.39, 0.017, 0.39, 0, 0.785)
  box(blue, x, 0.025, -6.41, 0.26, 0.015, 0.26, 0, 0.785)
}
// Covered hall: spice jars, citrus, a florist, and a baker. The centre line stays open.
for (let j = 0; j < 4; j++) {
  let x = 11 + 4 * j
  for (let side of [1, -1]) {
    let z = -3.075 + 1.425 * side
    box(0x613111, x, 0.568, z, 2.567, 1.024, 0.83)
    for (let k = 0; k < 11; k++)
      box(k % 3 ? wood : 0xab6031, x - 1.18 + k * 0.236, 0.562, z - side * 0.427, 0.224, 0.887, 0.042)
    for (let y of [0.13, 0.94]) box(brass, x, y, z - side * 0.452, 2.63, 0.048, 0.048)
    for (let k = 0; k < 3; k++) {
      let a = x - 0.86 + 0.86 * k
      if (side === 1) {
        for (let m = 0; m < 6; m++)
          bottle(
            a - 0.246 + (m % 3) * 0.246,
            1.111,
            z + 0.15 - Math.floor(m / 3) * 0.31,
            [0x9d5221, 0x29756b, 0x314068, 0xc24121][(j + k) % 4],
            0.8 + rnd() * 0.53,
          )
      } else if (j === 2) {
        cyl(a, 1.281, z, 0.218, 0.385, 0x327b84)
        cyl(a, 1.464, z, 0.232, 0.048, gold)
        flowers(a, 1.527, z, 0.528)
      } else if (j === 3) {
        pastry(a, 1.114, z - 0.13, k)
        mug(a, 1.114, z + 0.214, k === 1 ? mint : blue)
      } else {
        box(0xcb884a, a, 1.171, z, 0.803, 0.134, 0.703)
        for (let h = 0; h < 12; h++)
          ball(
            [0xffbc10, 0xa3bd20, 0xe3482a][(j + k) % 3],
            a - 0.269 + (h % 4) * 0.18,
            1.307,
            z - 0.192 + Math.floor(h / 4) * 0.19,
            0.092,
            0.096,
            0.092,
          )
      }
    }
  }
  for (let z of [-7.97, -0.123]) {
    for (let k = 0; k < 4; k++) {
      let a = x - 1.267 + 0.847 * k
      box(0xe1a859, a, 0.7, z, 0.756, 0.66, 0.502)
      for (let h of [0.5, 0.72, 0.96]) box(0x78432a, a, h, z, 0.78, 0.044, 0.538)
    }
  }
  for (let y of [3.984, 4.566]) cyl(x, y, -3, 0.296, 0.088, iron)
  for (let k = 0; k < 6; k++)
    cyl(x + 0.326 * cos((k * pi) / 3), 4.27, -3 + 0.326 * sin((k * pi) / 3), 0.021, 0.622, iron)
  for (let side of [-1, 1]) {
    let u = x + side * 1.79
    cyl(u, 1.726, -3 + side * 1.952, 0.07, 3.517, iron)
    cyl(u, 0.22, -3 + side * 1.952, 0.14, 0.441, brass)
  }
  swags([x - 2, 4.68, -5.58], [x + 2, 4.68, -5.58], 1.24, 10, true)
  swags([x - 2, 4.68, -0.49], [x + 2, 4.68, -0.49], 1.24, 10, true)
}
for (let side of [-1, 1]) {
  box(blue, 16.9, 0.016, -3 + side * 0.723, 16.4, 0.025, 0.096)
  box(gold, 16.9, 0.018, -3 + side * 0.607, 16.4, 0.025, 0.045)
}
for (let x = 9; x <= 25; x += 2) {
  box(blue, x, 0.013, -3, 0.454, 0.026, 0.454, 0, pi / 4)
  box(cream, x, 0.031, -3, 0.282, 0.016, 0.282, 0, pi / 4)
  box(brass, x, 0.044, -3, 0.144, 0.015, 0.144, 0, pi / 4)
}
// Opposite end of the market. Blue shutters and a port clock below the glass fan.
const dial = texture(512, (c) => {
  c.fillStyle = '#ffe7b5'
  c.fillRect(0, 0, 512, 512)
  c.translate(256, 256)
  for (let i = 0; i < 60; i++) {
    c.rotate(pi / 30)
    c.fillStyle = '#3b423f'
    c.fillRect(-2, -232, 4, i % 5 === 4 ? 24 : 10)
  }
  c.font = 'bold 52px Georgia'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (let j = 1; j <= 12; j++) c.fillText(j + '', 183 * sin((j * pi) / 6), -183 * cos((j * pi) / 6))
  c.lineCap = 'round'
  c.strokeStyle = '#263e49'
  c.lineWidth = 15
  for (let [x, y] of [
    [-90, -60],
    [127, -89],
  ]) {
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(x, y)
    c.stroke()
  }
  c.fillStyle = '#aa6127'
  c.beginPath()
  c.arc(0, 0, 16, 0, 7)
  c.fill()
})
for (let side of [-1, 1]) {
  let x = side > 0 ? 25 : 9
  for (let k of [-1, 1]) {
    let face = mesh(
      new T.CircleGeometry(0.902, 48),
      new T.MeshBasicMaterial({ map: dial }),
      x + 0.117 * k,
      3.54,
      -3,
    )
    face.rotation.y = (k * pi) / 2
    rim(x + 0.119 * k, 3.54, -3, 0.948, 0.058, iron, 0, pi / 2)
  }
}
// Slatted waterfront benches with curled ends and cast brass fixings.
for (let x of [-23, -7, 6, 24]) {
  for (let s of [-1, 1]) {
    let u = x + s * 0.77
    for (let y of [0.635, 0.79, 0.95]) ball(gold, u, y, 8.068, 0.026, 0.026, 0.026)
    box(iron, u, 0.798, 8.31, 0.079, 0.058, 0.643)
  }
}
// Hand-painted motifs repeat at the base of the portal.
for (let s of [-1, 1]) {
  let x = s * 3.49
  for (let i = 0; i < 3; i++) {
    let y = 2.61 + i * 0.63
    box(0xd89e44, x, y, -7.472, 0.108, 0.108, 0.041, 0, 0, pi / 4)
  }
  for (let x of [s * 6.71, s * 7.49]) {
    box(0x947546, x, 0.326, -6.035, 0.509, 0.27, 0.069)
    box(blue, x, 0.326, -5.995, 0.455, 0.22, 0.043)
    box(cream, x, 0.326, -5.965, 0.137, 0.137, 0.023, 0, 0, pi / 4)
  }
}
for (let x of [-21.1, -17.1, -13, -8.84]) {
  for (let h of [0.51, 1.65, 2.24]) box(0xba854b, x, h, -2.551, 0.595, 0.06, 0.084)
}
for (let x of [-19, -13]) {
  for (let s of [-1, 1]) {
    let u = x + s * 1.42
    for (let k = 0; k < 4; k++)
      box(k % 2 ? 0x3387a3 : cream, u + 0.085 * k - 0.131, 0.586, 0.35, 0.065, 0.027, 0.55)
    for (let dx of [-1, 1]) cyl(u + dx * 0.298, 0.479, 0.35, 0.021, 0.119, brass)
  }
  for (let a = 0; a < 12; a++) {
    let angle = (a * pi) / 6
    rod([x, 2.369, 0.35], [x + 1.624 * sin(angle), 2.616, 0.35 + 1.624 * cos(angle)], 0.012, wood)
  }
}
// Contact shading painted in a single map at the paving and mosaic scale.
const ao = texture(2048, (ctx, n) => {
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, n, n)
  function spot(x, z, w, h, strength) {
    ctx.save()
    ctx.translate(((x + 40) / 80) * n, ((z + 22) / 32) * n)
    ctx.scale((w * n) / 80, (h * n) / 32)
    const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    gr.addColorStop(0, 'rgba(59,37,38,' + strength + ')')
    gr.addColorStop(0.49, 'rgba(72,53,64,' + strength * 0.37 + ')')
    gr.addColorStop(1, 'rgba(84,52,38,0)')
    ctx.fillStyle = gr
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }
  for (let [g, arr] of batches)
    for (let [matrix] of arr) {
      let e = matrix.elements,
        h = Math.abs(e[5]),
        x = e[12],
        y = e[13],
        z = e[14]
      if ((g !== cube && g !== cylinder) || Math.abs(x) > 33 || z < -14 || y < 0.04 || y > 0.54 * h + 0.32) continue
      let a = Math.abs(e[0]),
        b = Math.abs(e[10])
      if (a > 17 || b > 11) continue
      spot(x, z, a * 0.88 + 0.48, b * 0.85 + 0.48, 0.54)
      spot(x, z, a * 0.66 + 0.12, b * 0.59 + 0.12, 0.64)
    }
  spot(-15, -5, 12, 6, 0.66)
  spot(17, -2, 13, 7, 0.54)
  for (let x of [-19, -13]) spot(x, 0.35, 2.4, 2.4, 0.43)
  for (let x of [-4.45, 4.45, -6.7, 6.7]) spot(x, -6.7, 1.33, 1.41, 0.62)
})
ao.colorSpace = T.NoColorSpace
for (let surface of [ground, disk]) {
  surface.material.onBeforeCompile = (sh) => {
    sh.uniforms.shadeMap = { value: ao }
    sh.vertexShader =
      'varying vec3 site;\n' +
      sh.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\n site=(modelMatrix*vec4(position,1.)).xyz;',
      )
    sh.fragmentShader =
      'uniform sampler2D shadeMap;varying vec3 site;\n' +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
 diffuseColor.rgb*=texture2D(shadeMap,vec2(.5+site.x/80.,1.-(site.z+22.)/32.)).rgb;
 `,
      )
  }
}
// Fallen flower petals
for (let i = 0; i < 420; i++) {
  let x = rnd() > 0.4 ? -21.6 + rnd() * 13 : 9 + 16 * rnd(),
    z = x > 0 ? 3.6 + rnd() * 1.34 : -2.16 + rnd() * 3
  obj(twig, pick([0xfe7ca2, 0xc51552, 0xde4788]), x, 0.024, z, 0.047, 0.007, 0.028, 0, rnd() * pi)
}
const twilight = { value: 0 }
const coast = buildCoast({
  T,
  scene,
  noiseField,
  box,
  cyl,
  rod,
  ball,
  leaf,
  cluster,
  swags,
  rim,
  obj,
  cone,
  twilight,
  texture,
})
const animateHarbour = harbourLine({ T, scene, box, cyl, ball, rod, cluster, twilight, noiseField })
foliage()
const sail = fleet({ T, scene, texture, twilight })
// Grain and salt pitting, mapped in world space to preserve scale on instances
const material = new T.MeshLambertMaterial({ side: T.DoubleSide })
material.onBeforeCompile = (sh) => {
  sh.uniforms.coastNoise = { value: noiseField }
  sh.uniforms.dusk = twilight
  sh.vertexShader =
    'varying vec3 site;\n' +
    sh.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\n site=(instanceMatrix*vec4(position,1.)).xyz;',
    )
  sh.fragmentShader =
    'uniform float dusk;uniform sampler2D coastNoise;varying vec3 site;\n' +
    sh.fragmentShader
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
 vec3 p=site;
 vec2 uvS=vec2(p.x+.47*p.z,p.y+.37*p.z+.2*p.x);
 float grain=texture2D(coastNoise,uvS*.69).g-.5;
 vec3 fleck=texture2D(coastNoise,uvS*.085).rgb-.5;
 float patina=grain*.69+fleck.g*.48+fleck.r*.24;
 // Vary plaster, timber and painted iron by exposure and by individual piece.
 float fade=smoothstep(.015,.19,fleck.b+grain*.46);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.87,.76,.58),.082*fade);
 float stain=(1.-smoothstep(.02,1.21,p.y))*smoothstep(-.16,.16,fleck.r+grain*.42);
 diffuseColor.rgb*=mix(vec3(1.),vec3(.55,.63,.61),stain*.65);
 if(diffuseColor.r>diffuseColor.g*1.65 && diffuseColor.g>diffuseColor.b*1.4){
   patina+=.57*(texture2D(coastNoise,uvS*vec2(.03,1.15)).b-.5);
 }
 diffuseColor.rgb*=1.+patina;
 diffuseColor.rgb*=.68+.32*smoothstep(-.1,.86,p.y);
 float shade=smoothstep(2.8,5.9,-p.z);
 if(p.x< -8.5&&p.x> -21.5&&p.y<4.)diffuseColor.rgb*=mix(vec3(1.),vec3(.7,.55,.45),shade);
 `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
 vec3 base=vColor.rgb;
 if(base.r>.97 && base.g>.60 && base.b>.13 && base.b<.46 && site.y>1.93)
   outgoingLight+=vec3(.24,.18,.076)+dusk*vec3(1.,.66,.19);
 if(distance(base,vec3(.008,.055,.1384))<.007 && (site.z< -2.6 || site.z>60.))
   outgoingLight+=dusk*vec3(1.,.475,.17)*(.45+.36*sin(floor(site.x*.5)*4.8)+.26*smoothstep(.0,1.,fract(site.y*.47)));
 float arcade=exp(-.84*abs(p.z+3.)-.15*pow(abs(p.y-2.),2.))*step(p.x,-8.)*step(-22.,p.x);
 float bazaar=exp(-.87*abs(p.z-2.)-.58*abs(p.y-2.))*step(8.,p.x)*step(p.x,26.);
 float portal=exp(-.37*length(p-vec3(0.,2.,-7.)));
 outgoingLight+=diffuseColor.rgb*(vec3(1.,.39,.091)*(.85*arcade+.98*bazaar)*dusk+vec3(.07,.42,1.)*portal*(.32+dusk));
 float boardwalk=exp(-.52*abs(abs(site.x)-1.7)-.25*abs(site.y-.86))*smoothstep(8.8,11.,site.z)*(1.-smoothstep(22.,28.,site.z));
 float displays=exp(-.49*abs(p.z+7.53)-.58*abs(p.y-1.7))*step(p.x,-8.)*step(-22.,p.x);
 outgoingLight+=diffuseColor.rgb*vec3(1.,.478,.192)*((.52+.62*dusk)*displays+.74*dusk*boardwalk);

 #include <opaque_fragment>`,
      )
}
// Shared static geometry. Bucket only the dense surfaces by district.
// Small ornamentation uses cheaper profiles; each region can be culled independently.
const pebble = new T.IcosahedronGeometry(1, 0),
  bead = new T.SphereGeometry(1, 7, 5),
  smallCap = new T.CylinderGeometry(1, 1, 1, 9)
const dowel = new T.CylinderGeometry(1, 1, 1, 5, 1, true)
const twigCap = new T.CylinderGeometry(1, 1, 1, 6)
const districtKey = (value, width) => Math.floor(value / width + 0.5)

// Remove hidden caps on fine joinery. Coarse profiles for small distant rings
// leave the near rails, bells and wheels fully rounded.
const slimDowel = new T.CylinderGeometry(1, 1, 1, 6, 1, true)
const lowRings = new Map()
const cells = new Map()
for (let [g, arr] of batches) {
  for (let item of arr) {
    const e = item[0].elements,
      sz = Math.hypot(e[0], e[1], e[2]),
      h = Math.hypot(e[4], e[5], e[6])
    let geom = g
    const x = e[12],
      z = e[14],
      far = Math.abs(x) > 38 || z > 35 || z < -26
    if (g.type === 'TorusGeometry' && (sz < 0.156 || (far && sz < 1.6))) {
      const gauge = Math.max(0.025, Math.round(g.parameters.tube * 32) / 32)
      if (!lowRings.has(gauge)) lowRings.set(gauge, new T.TorusGeometry(1, gauge, 4, 12))
      geom = lowRings.get(gauge)
    }
    if (g === sphere && sz < 0.235) geom = sz < 0.069 ? pebble : bead
    if (g === cylinder) {
      if (sz < 0.046 && h > 0.073) geom = dowel
      else if (sz < 0.145 && h > sz * 5) geom = slimDowel
      else if (sz < 0.076) geom = twigCap
      else if (sz < 0.173) geom = smallCap
      else if (far && sz < 1.1) geom = smallCap
    }
    if (g === ico && (sz < 0.186 || (far && sz < 0.86))) geom = pebble
    const width =
      geom === cube || geom === dowel || geom === smallCap || geom === pebble || geom === cylinder ? 32 : 56
    const section = arr.length < 320 ? 0 : districtKey(x, width) + districtKey(z, width) * 32
    const id = geom.id + ':' + section
    if (!cells.has(id)) cells.set(id, [geom, []])
    cells.get(id)[1].push(item)
  }
}
for (let [geo, arr] of cells.values()) {
  let o = new T.InstancedMesh(geo, material, arr.length)
  arr.forEach(([mt, c], i) => {
    o.setMatrixAt(i, mt)
    o.setColorAt(i, c)
  })
  o.computeBoundingSphere()
  o.matrixAutoUpdate = false
  if (
    geo === pebble ||
    geo === bead ||
    geo === twigCap ||
    geo === dowel ||
    geo === slimDowel ||
    geo.type === 'TorusGeometry'
  )
    reflectedDetails.push(o)
  o.castShadow = geo !== pebble
  o.receiveShadow = true
  scene.add(o)
}
// Switch between the bright coast and the summer lantern festival.
const lights = []
const halo = texture(128, (c, n) => {
  const f = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  f.addColorStop(0, '#ffeedfff')
  f.addColorStop(0.12, '#ffcb86ae')
  f.addColorStop(0.4, '#ff8e4830')
  f.addColorStop(1, '#ff643000')
  c.fillStyle = f
  c.fillRect(0, 0, n, n)
})
function glow(x, y, z, w) {
  lights.push([x, y, z, w])
}
// GPU-facing quads draw the lanterns in a single pass.
for (let [geo, arr] of batches)
  for (let [mt, col] of arr) {
    const e = mt.elements
    if ([0xffdf8a, 0xffde91, 0xffe6a2, 0xffd57b, 0xffca67, 0xffcd6b, 0xffdc8e].includes(col.getHex())) {
      glow(e[12], e[13], e[14], Math.max(0.91, Math.abs(e[0]) * 9))
    }
  }
const halos = new T.InstancedMesh(
  cut,
  new T.ShaderMaterial({
    uniforms: { halo: { value: halo }, dusk: twilight },
    vertexShader: `varying vec2 v;void main(){
 v=uv;vec4 p=viewMatrix*vec4(instanceMatrix[3].xyz,1.);
 float s=instanceMatrix[0][0];p.z+=min(.32,s*.12);p.xy+=position.xy*s;
 gl_Position=projectionMatrix*p;}`,
    fragmentShader: `uniform sampler2D halo;uniform float dusk;varying vec2 v;void main(){gl_FragColor=texture2D(halo,v)*vec4(1.,.79,.6,.31+dusk*.56);}`,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  }),
  lights.length,
)
lights.forEach(([x, y, z, size], i) =>
  halos.setMatrixAt(i, new T.Matrix4().makeScale(size, size, size).setPosition(x, y, z)),
)
halos.frustumCulled = false
halos.renderOrder = 6
scene.add(halos)
const lightPools = texture(2048, (c, n) => {
  c.fillStyle = 'black'
  c.fillRect(0, 0, n, n)
  c.globalCompositeOperation = 'lighter'
  function pool(x, z, w, h, f) {
    c.save()
    c.translate(((x + 40) / 80) * n, ((z + 22) / 32) * n)
    c.scale((w * n) / 80, (h * n) / 32)
    let g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, 'rgba(255,220,166,' + f + ')')
    g.addColorStop(0.31, 'rgba(255,170,87,' + f * 0.58 + ')')
    g.addColorStop(1, 'rgba(222,81,50,0)')
    c.fillStyle = g
    c.fillRect(-1, -1, 2, 2)
    c.restore()
  }
  for (let [x, y, z, w] of lights) {
    if (w > 1) pool(x, z, 2.7, 3.15, 0.68)
  }
  for (let x of [-19, -15, -11]) pool(x, -4.7, 4, 4.7, 0.69)
  for (let x of [11, 15, 19, 23]) pool(x, 2.8, 3.2, 4, 0.61)
})
lightPools.colorSpace = T.NoColorSpace
for (let surface of [ground, disk]) {
  const base = surface.material.onBeforeCompile
  surface.material.onBeforeCompile = (sh) => {
    base(sh)
    sh.uniforms.wetVP = { value: wetVP }
    sh.uniforms.poolTex = { value: wetRT.texture }
    sh.uniforms.noiseW = { value: noiseField }
    sh.uniforms.dusk = twilight
    sh.uniforms.lit = { value: lightPools }
    sh.fragmentShader =
      'uniform sampler2D lit,poolTex,noiseW;uniform mat4 wetVP;uniform float dusk;\n' +
      sh.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
 // Damp seams and chalky inclusions follow the stone in world space.
 vec3 chalk=texture2D(noiseW,site.xz*.137).rgb-.5;
 float chips=texture2D(noiseW,site.xz*1.07).r-.5;
 outgoingLight*=clamp(1.+chalk.r*.56+chalk.b*.37+chips*.46,.61,1.37);
 outgoingLight+=vec3(.15,.11,.064)*smoothstep(.12,.28,chips)*(1.-dusk);
 vec3 coastIrradiance=texture2D(lit,vec2(.5+site.x/80.,1.-(site.z+22.)/32.)).rgb;
 outgoingLight+=dusk*(coastIrradiance*vec3(1.,.64,.275)*diffuseColor.rgb*.75+
 exp(-abs(site.x)*.55-abs(site.z+5.)*.34)*vec3(.03,.49,1.));
// Smaller-scale highlights make the stone, wood and brass read differently.
vec4 proj=wetVP*vec4(site,1.);
vec2 coord=proj.xy/max(.01,proj.w)*.5+.5;
float grain=texture2D(noiseW,site.xz*.169).r-.5;
vec2 disturb=(texture2D(noiseW,site.xz*vec2(.38,.11)).gb-.5);
float facing=1.-abs(normalize(cameraPosition-site).y);
vec2 delta=vec2(.009,.045)*disturb;
vec2 q=coord+delta;
vec3 image=texture2D(poolTex,q).rgb*.32;
for(int i=1;i<=3;i++){
 vec2 stepUV=vec2(.0011,.0043)*float(i);
 image+=(texture2D(poolTex,q+stepUV).rgb+texture2D(poolTex,q-stepUV).rgb)*.113;
}
float damp=smoothstep(-.12,.076,grain+disturb.y*.54);
float edges=smoothstep(.0,.077,min(min(q.x,1.-q.x),min(q.y,1.-q.y)));
float wet=(1.-smoothstep(10.,11.,cameraPosition.z))*edges*(.032+.19*dusk)*(.28+.72*damp)*smoothstep(.08,.82,facing);
outgoingLight=mix(outgoingLight,image,wet);
outgoingLight+=image*image*wet*1.19;
 #include <opaque_fragment>`,
      )
  }
}
const skyDay = sky.material,
  seaDay = water.material
for (let mat of [skyDay, seaDay]) {
  mat.uniforms.dusk = twilight
  mat.fragmentShader = 'uniform float dusk;\n' + mat.fragmentShader
}
skyDay.fragmentShader = skyDay.fragmentShader.replace(
  'gl_FragColor=vec4(color,1.);',
  `
vec3 night=mix(vec3(1.,.53,.34),vec3(.425,.327,.59),smoothstep(-.045,.214,h));
night=mix(night,vec3(.043,.082,.26),smoothstep(.12,.49,h));
night+=cover*vec3(.25,.128,.12)*(.76+detail.r)+smoothstep(.1,.3,c)*mix(vec3(.4,.24,.21),vec3(.07,.053,.139),smoothstep(.08,.35,h));
vec2 cell=floor(d.xz/(.11+h)*215.);float star=fract(sin(dot(cell,vec2(11.15,54.17)))*47315.);
night+=step(.9977,star)*smoothstep(.14,.65,h)*.6;
gl_FragColor=vec4(pow(max(vec3(0.),mix(color,night,dusk)),vec3(2.2)),1.);`,
)
seaDay.fragmentShader = seaDay.fragmentShader.replace(
  'gl_FragColor=vec4(col,1.);',
  `
vec3 night=mix(ocean*vec3(.15,.25,.42),mir*vec3(.76,.67,.86),.52);
night+=vec3(1.,.54,.22)*smoothstep(.65,1.23,ripple+q.y)*exp(-abs(a.x-13.-(a.y-10.)*1.72+q.x*6.)*.55)*.85;
gl_FragColor=vec4(pow(max(vec3(0.),mix(col,night,dusk)),vec3(2.2)),1.);`,
)
function changeLight() {
  let on = twilight.value === 0
  twilight.value = on ? 1 : 0
  hemi.color.set(on ? 0x9cb6ff : 0xdcecff)
  hemi.groundColor.set(on ? 0xe3a293 : 0xffdec6)
  hemi.intensity = on ? 0.88 : 1.13
  sun.position.set(...(on ? [-43, 12, 21] : [-29, 41, 28]))
  sun.color.set(on ? 0xff8664 : 0xfff2df)
  sun.intensity = on ? 0.99 : 3.09
  scene.fog.color.set(on ? 0x855d89 : 0x9bc0e7)
  r.shadowMap.needsUpdate = true
  prior.makeScale(0, 0, 0)
  $('#light').classList.toggle('on', on)
  $('#light').textContent = document.documentElement.lang === 'en' ? (on ? 'Day' : 'Dusk') : on ? '白晝' : '黃昏'
}
$('#light').onclick = changeLight
const { cats, catNames, catEnglish, animateCats, syncHerd } = coastalCats({ T, scene, cam, texture, flat, rnd })

// First person walkthrough and map view
const views = [
  [-0.3, 9, 0.004, 0.17],
  [-16.92, 8.45, -0.17, 0.148],
  [7.91, 8.85, -1.006, 0.106],
  [13.68, 8.62, -2.18, 0.089],
  [0.12, 25.84, 0, 0.231],
  [48.2, 19.92, 1.215, 0.151],
]
let yaw = 0,
  pitch = 0,
  pos = new V(),
  air = false,
  hidden = false,
  keys = {},
  joy = [0, 0],
  drag = null,
  stick = null,
  active = 0
const tabs = [...document.querySelectorAll('#places button')]
let closeCat = -1,
  orbit = 0.78,
  elev = 0.154
const catButton = document.createElement('button'),
  catLabel = document.createElement('button')
catButton.id = 'catButton'
catButton.title = 'C'
catLabel.id = 'catLabel'
$('#air').after(catButton)
document.body.append(catLabel)
catLabel.style.cssText =
  'position:absolute;left:50%;top:15%;transform:translateX(-50%);background:#15334ccd;border:1px solid #ffffff60;padding:9px 20px'
const hint = $('#hint')
const standardHint = () =>
  englishUI
    ? 'WASD Move · Drag to look · Shift Run<br>1–6 Views · F Fly · V Views · M Aerial · L Dusk · H Hide UI'
    : 'WASD 移動　拖曳環視　Shift 快走<br>1–6 切換地點　F 飛行　V 取景　M 鳥瞰　L 黃昏　H 淨景'
catButton.textContent = englishUI ? 'Cats' : '看貓'
catLabel.hidden = true
function inspectCat(index = 0) {
  mode(false)
  closeCat = (index + cats.length) % cats.length
  cats[closeCat].orbitBase = undefined
  orbit = 0.78
  elev = 0.154
  $('#walk').classList.remove('on')
  catButton.classList.add('on')
  $('#stick').style.visibility = 'hidden'
  catLabel.textContent = englishUI ? catEnglish[closeCat] + '   ·   Next ›' : catNames[closeCat] + '　·　下一隻 ›'
  catLabel.hidden = hidden
  hint.innerHTML = englishUI
    ? 'Drag to orbit · ← → Switch cats<br>C Walk · L Dusk · H Hide UI'
    : '拖曳環視　← → 切換貓咪<br>C 步行　L 黃昏　H 淨景'
}
function catCamera(dt) {
  let cat = cats[closeCat],
    p = cat.root.position
  let base = cat.root.rotation.y
  // Exponential follow keeps the turn rate independent of the display frame rate.
  if (cat.orbitBase === undefined) {
    cat.orbitBase = base
    cat.clearance = undefined
  }
  let diff = base - cat.orbitBase
  cat.orbitBase += Math.atan2(sin(diff), cos(diff)) * (1 - Math.exp(-dt * 3.6))
  let gaze = cat.orbitBase + orbit
  let R = 0.998 * cat.size * (cam.aspect < 1 ? 1.35 : 1)
  let dx = R * sin(gaze),
    dz = R * cos(gaze)
  let limit = 1
  for (let i = 1; i <= 15; i++)
    if (!free(p.x + (dx * i) / 15, p.z + (dz * i) / 15)) {
      limit = Math.max(0.39, (i - 1) / 15)
      break
    }
  cat.clearance =
    cat.clearance === undefined
      ? limit
      : Math.min(limit, cat.clearance + (limit - cat.clearance) * (1 - Math.exp(-dt * 5)))
  const d = cat.clearance
  cam.position.set(p.x + dx * d, p.y + 0.285 * cat.size + R * elev + (1 - d) * 0.72, p.z + dz * d)
  cam.lookAt(p.x, p.y + 0.249 * cat.size, p.z)
}
catLabel.onclick = () => inspectCat(closeCat + 1)
catButton.onclick = () => (closeCat < 0 ? inspectCat() : mode(false))
function select(i) {
  active = i
  tabs.forEach((b, k) => b.classList.toggle('on', i === k))
}
const WALK_SPEED = 10.2,
  RUN_SPEED = 18
let flying = false,
  walkYaw = 0,
  walkPitch = 0,
  lift = 0
const flyButton = $('#fly'),
  vertical = $('#vertical')
// Survey views set the starting pose of the existing free camera.
// Walk mode always restores the last safe position on the paving or bridge.
const surveys = [
  [3.26, 2.34, 12, -1.36, 0.176, '檸檬港灣', 'Lemon quay'],
  [-11.5, 7.42, 37, -0.284, -0.017, '港灣全景', 'Harbour'],
  [7.6, 3.74, 12.49, -2.166, -0.047, '三環燈塔', 'Lighthouse'],
  [47, 7.81, 22.16, -0.51, -0.049, '霧泉水輪', 'Watermill'],
  [8, 13.51, 3.27, -0.17, 0.092, '屋頂花園', 'Roof gardens'],
  [-7.53, 2.95, 2.18, 1.001, 0.084, '三拱咖啡屋', 'Café terrace'],
  [0.08, 1.68, 3.92, pi, 0.086, '望海棧橋', 'Fishing pier'],
  [33, 29, 47, 0.68, -0.39, '海岸鳥瞰', 'Bay aerial'],
]
let survey = -1
const surveyButton = document.createElement('button')
surveyButton.id = 'survey'
surveyButton.title = 'V'
surveyButton.textContent = englishUI ? 'Scenic view' : '取景'
surveyButton.hidden = true
vertical.before(surveyButton)
const flightHints = () =>
  englishUI
    ? 'WASD Fly · Drag to look · Shift Boost<br>E Rise · Q Descend · V Scenic view · F Walk'
    : 'WASD 飛行　拖曳環視　Shift 加速<br>E 上升　Q 下降　V 取景　F 返回步行'
function nextSurvey() {
  if (!flying) flyMode()
  survey = (survey + 1) % surveys.length
  const [x, y, z, a, p, name, label] = surveys[survey]
  cam.position.set(x, y, z)
  yaw = survey === 0 && cam.aspect < 1 ? -1.69 : a
  pitch = p
  surveyButton.textContent = (englishUI ? label : name) + '  ›'
  prior.makeScale(0, 0, 0)
}
surveyButton.onclick = nextSurvey

function flyMode() {
  if (flying) {
    mode(false)
    return
  }
  const view = cam.getWorldDirection(new V())
  mode(false)
  walkYaw = yaw
  walkPitch = pitch
  yaw = Math.atan2(-view.x, -view.z)
  pitch = Math.asin(T.MathUtils.clamp(view.y, -1, 1))
  flying = true
  $('#walk').classList.remove('on')
  flyButton.classList.add('on')
  vertical.hidden = hidden
  surveyButton.hidden = hidden
  hint.innerHTML = flightHints()
}
flyButton.onclick = flyMode
for (const b of vertical.children) {
  b.onpointerdown = (e) => {
    b.setPointerCapture(e.pointerId)
    lift = Number(b.value)
  }
  b.onlostpointercapture = b.onpointerup = b.onpointercancel = () => (lift = 0)
}
function mode(a) {
  if (flying) {
    yaw = walkYaw
    pitch = walkPitch
  }
  flying = false
  lift = 0
  vertical.hidden = true
  surveyButton.hidden = true
  flyButton.classList.remove('on')
  hint.innerHTML = a ? (englishUI ? 'M Walk · L Dusk · H Hide UI' : 'M 步行　L 黃昏　H 淨景') : standardHint()
  closeCat = -1
  catLabel.hidden = true
  catButton.classList.remove('on')
  air = a
  $('#air').classList.toggle('on', air)
  $('#walk').classList.toggle('on', !air)
  $('#stick').style.visibility = a ? 'hidden' : ''
  joy = [0, 0]
  if (air) {
    cam.position.set(3, cam.aspect < 1 ? 54 : 38, cam.aspect < 1 ? 60 : 43)
    cam.lookAt(0, 0, 5)
  }
}
function warp(i) {
  mode(false)
  prior.makeScale(0, 0, 0)
  let [x, z, y, p] = views[i]
  pos.set(x, 1.62, z)
  yaw = y
  pitch = p
  select(i)
}
tabs.forEach((b, i) => (b.onclick = () => warp(i)))
$('#air').onclick = () => mode(true)
$('#walk').onclick = () => mode(false)
function toggle() {
  hidden = !hidden
  vertical.hidden = hidden || !flying
  surveyButton.hidden = hidden || !flying
  catLabel.hidden = hidden || closeCat < 0
  for (let s of ['header', 'footer', '#stick']) $(s).hidden = hidden
  document.querySelectorAll('header,footer,#stick').forEach((e) => (e.style.display = hidden ? 'none' : ''))
}
$('#hide').onclick = toggle
onkeydown = (e) => {
  keys[e.code] = true
  if (e.repeat) return
  if (/^Digit[1-6]$/.test(e.code)) warp(Number(e.code.slice(-1)) - 1)
  if (
    !['ArrowLeft', 'ArrowRight'].includes(e.code) &&
    ['KeyW', 'KeyS', 'KeyA', 'KeyD'].includes(e.code) &&
    (air || closeCat >= 0)
  )
    mode(false)
  if (e.code === 'KeyL') changeLight()
  if (e.code === 'KeyM') mode(!air)
  if (e.code === 'KeyH' || (hidden && e.code === 'Escape')) toggle()
  if (e.code === 'KeyF') flyMode()
  if (e.code === 'KeyV') nextSurvey()
  if (flying && e.code === 'Escape') mode(false)
  if (e.code === 'KeyR') warp(0)
  if (e.code === 'KeyC') closeCat < 0 ? inspectCat() : mode(false)
  if (closeCat >= 0 && (e.code === 'ArrowRight' || e.code === 'ArrowLeft'))
    inspectCat(closeCat + (e.code === 'ArrowRight' ? 1 : -1))
  if (closeCat >= 0 && e.code === 'Escape') mode(false)
}
onkeyup = (e) => (keys[e.code] = false)
window.onblur = () => {
  keys = {}
  drag = null
  joy = [0, 0]
  lift = 0
}
const canvas = r.domElement
canvas.onpointerdown = (e) => {
  if (hidden && !flying) {
    toggle()
    return
  }
  if (air) return
  canvas.setPointerCapture(e.pointerId)
  drag = [e.clientX, e.clientY, e.pointerId]
  if (hidden) drag.tap = true
}
canvas.onpointermove = (e) => {
  if (drag && e.pointerId === drag[2] && !air) {
    if (closeCat >= 0) {
      orbit -= (e.clientX - drag[0]) * 0.007
      elev = T.MathUtils.clamp(elev + (e.clientY - drag[1]) * 0.004, -0.105, 1.44)
    } else {
      yaw -= (e.clientX - drag[0]) * 0.005
      pitch = T.MathUtils.clamp(
        pitch - (e.clientY - drag[1]) * 0.004,
        flying ? -1.563 : -1.32,
        flying ? 1.563 : 1.2,
      )
    }
    drag = [e.clientX, e.clientY, e.pointerId]
  }
}
canvas.onpointerup = () => {
  if (drag?.tap) toggle()
  drag = null
}
canvas.onpointercancel = () => (drag = null)
let pad = $('#stick')
pad.onpointerdown = (e) => {
  pad.setPointerCapture(e.pointerId)
  stick = e.pointerId
  pad.onpointermove(e)
}
pad.onpointermove = (e) => {
  if (e.pointerId !== stick) return
  let b = pad.getBoundingClientRect(),
    x = e.clientX - b.left - 51,
    y = e.clientY - b.top - 51,
    k = Math.max(32, Math.hypot(x, y))
  joy = [x / k, -y / k]
  $('#dot').style.transform = 'translate(' + joy[0] * 32 + 'px,' + -joy[1] * 32 + 'px)'
}
pad.onpointerup = pad.onpointercancel = () => {
  joy = [0, 0]
  stick = null
  $('#dot').style.transform = ''
}
const blocks = [
  [4.01, 4.85, 9, 9.95],
  [-4.63, -3.67, 8.99, 9.98],
  [19.74, 20.5, 9.03, 10],
  [-22, -8, -11, -7.01],
  [-4.5, 4.5, -10, -5.3],
  [8.65, 25.35, 0.76, 2.91],
  [8.65, 25.35, -9.7, -4.84],
  [-21, -17, -0.91, 1.65],
  [-15, -11, -0.91, 1.65],
]
for (let x of [-21.15, -17.05, -12.95, -8.85]) blocks.push([x - 0.72, x + 0.72, -3.72, -2.28])
for (let x of [-22, -8.3, 25]) blocks.push([x - 0.68, x + 0.68, 1.97, 5.22])
for (let x of [10.8, 14.8, 18.8, 22.8]) blocks.push([x - 0.64, x + 0.64, 2.2, 3.62])
for (let x of [-23, -7, 6, 24]) blocks.push([x - 1.25, x + 1.25, 7.63, 8.93])
for (let x of [11, 15, 19, 23]) for (let z of [-1.65, -4.5]) blocks.push([x - 1.65, x + 1.65, z - 0.78, z + 0.78])
for (let x of [9, 13, 17, 21, 25]) blocks.push([x - 0.29, x + 0.29, 2.85, 3.57])
blocks.push([-10.61, -9.18, 0.35, 1.22])
for (let x of [-6.7, 6.7]) blocks.push([x - 0.72, x + 0.72, -7.72, -6.28])
for (let x of [-21.3, -8.65]) blocks.push([x - 0.4, x + 0.4, -8.98, -5.93])
for (let j = 0; j < 4; j++) {
  const u = 11 + 4 * j
  for (let d of [-1, 1])
    blocks.push([u + d * 1.79 - 0.29, u + d * 1.79 + 0.29, -3 + d * 1.952 - 0.29, -3 + d * 1.952 + 0.29])
}
for (let x of [-22.2, -7.26, 25.61]) blocks.push([x - 1.45, x + 1.45, -12, -7.68])
for (let x of [-22, -17, -11, -8, 8, 24]) blocks.push([x - 0.61, x + 0.61, -2.59, -1.41])
for (let x of [-21, -13, -6, 3, 12, 21]) blocks.push([x - 0.31, x + 0.31, 9.19, 10])
blocks.push(
  [4.65, 6.78, 21.94, 23.99],
  [-5.88, -3.82, 24.886, 26.8],
  [-1.94, -0.64, 18.04, 19.36],
  [0.63, 1.94, 14.65, 15.94],
  [-6.79, -3.17, 21.98, 23.86],
  [-6.79, -5.4, 23.8, 24.8],
  [4.42, 6.85, 24.84, 26.8],
)
function free(x, z) {
  const quay = x > -23.6 && x < 27.24 && z < 9.32 && z > -8.8
  const deck = (Math.abs(x) < 1.52 && z >= 9.3 && z < 26.24) || (Math.abs(x) < 6.26 && z > 22.49 && z < 26.24)
  return (quay || deck || causeway(x, z).inside) && !blocks.some(([a, b, c, d]) => x > a && x < b && z > c && z < d)
}
let last = performance.now()
function tick(now) {
  let t = now * 0.001,
    dt = Math.min(0.09, (now - last) * 0.001)
  last = now
  if (!air && closeCat < 0) {
    let dx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + joy[0],
      dz = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + joy[1]
    const fast = keys.ShiftLeft || keys.ShiftRight
    cam.rotation.set(pitch, yaw, 0, 'YXZ')
    if (flying) {
      const up = (keys.KeyE || keys.Space ? 1 : 0) - (keys.KeyQ ? 1 : 0) + lift
      const delta = new V(dx, 0, -dz).applyQuaternion(cam.quaternion)
      delta.y += up
      const distance = (fast ? 36 : WALK_SPEED) * dt
      cam.position.addScaledVector(delta, distance / Math.max(1, delta.length()))
    } else {
      const distance = ((fast ? RUN_SPEED : WALK_SPEED) * dt) / Math.max(1, Math.hypot(dx, dz))
      // Keep thin railings solid even when running at low frame rates.
      const steps = Math.max(1, Math.ceil(distance / 0.16))
      const vx = (distance * (dx * cos(yaw) - dz * sin(yaw))) / steps
      const vz = (-distance * (dx * sin(yaw) + dz * cos(yaw))) / steps
      for (let step = 0; step < steps; step++) {
        if (free(pos.x + vx, pos.z)) pos.x += vx
        if (free(pos.x, pos.z + vz)) pos.z += vz
      }
      cam.position.copy(pos)
      if (pos.x > 26.4) cam.position.y += causeway(pos.x, pos.z).y
      const zone = pos.x > 27.2 ? 5 : pos.z > 9.32 ? 4 : cos(yaw) < -0.36 ? 3 : pos.x < -7 ? 1 : pos.x > 7 ? 2 : 0
      if (active !== zone) select(zone)
    }
  }
  animateCats(t, closeCat, orbit)
  if (closeCat >= 0) catCamera(dt)
  syncHerd()
  sky.position.copy(cam.position)
  water.material.uniforms.t.value = t
  sail(t)
  animateHarbour(t)
  seaBreeze(t)
  coast(t, cam)
  sky.material.uniforms.t.value = t
  dust.position.y = 0.53 + 0.23 * sin(t * 1.4)
  reflect()
  illustrate(scene)
  requestAnimationFrame(tick)
}
const illustrate = coastLight(T, r, cam, twilight)
warp(0)
tick(last)
$('#err').remove()
const back = document.querySelector('header a')
if (back) back.href = (englishUI ? '../../en/' : '../../') + '?floor=41#atlas'
if (englishUI) {
  document.documentElement.lang = 'en'
  if (back) back.setAttribute('aria-label', 'Return to the atlas')
  if (back) back.firstElementChild.textContent = '‹ 041  /  Atlas'
  ;['Walk', 'Fly', 'Aerial', 'Cats', 'Dusk', 'Hide UI'].forEach(
    (label, i) => (document.querySelectorAll('header button')[i].textContent = label),
  )
  ;['Square', 'Café', 'Market', 'Sea', 'Pier', 'Bridge'].forEach(
    (label, i) => (tabs[i].lastChild.textContent = label),
  )
  $('#hint').innerHTML = standardHint()
}
