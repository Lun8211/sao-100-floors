// One centreline drives the deck, piers and walking surface.
const bridgeAngle = -Math.atan2(23.6, 37)
function deck(t) {
  const f = Math.max(0, Math.min(1, t / 33))
  return 1.6 * f + 0.92 * Math.sin(Math.PI * f)
}
export function causeway(x, z) {
  const a = bridgeAngle,
    c = Math.cos(a),
    s = Math.sin(a)
  const u = (x - 27) * c - (z - 6.4) * s,
    v = (x - 27) * s + (z - 6.4) * c
  const r = Math.hypot(x - 64, z - 30)
  return {
    a,
    u,
    v,
    deck,
    y: r < 9.6 ? 1.6 : deck(u),
    inside: (u >= -0.6 && u <= 37 && Math.abs(v) < 1.52) || (r > 5.33 && r < 8.98),
  }
}

// Cut stone, painted wood and clay. All coordinates in metres.
// Each district shares one atlas, including the glazing mask for evening.
export function buildCoast({
  T,
  scene,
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
  noiseField,
  texture,
}) {
  const pi = Math.PI,
    { sin, cos, abs, hypot } = Math
  let seed = 1571
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const pick = (a) => a[Math.floor(rand() * a.length)],
    signs = [-1, 1]
  const chalk = 0xffefd4,
    honey = 0xd49744,
    navy = 0x183e54,
    teal = 0x19838d,
    oak = 0x955432,
    clay = 0xbe5433
  let surfaceSeed = 5021
  const scar = () => (surfaceSeed = (surfaceSeed * 48271) % 2147483647) / 2147483647
  const atlas = texture(2048, (c) => {
    function rect(x, y, w, h, t) {
      c.fillStyle = t
      c.fillRect(x, y, w, h)
    }
    function path(x, y, w, h, t, b = 0) {
      c.beginPath()
      c.moveTo(x, y + h)
      c.lineTo(x, y + b)
      c.bezierCurveTo(x, y - b * 0.32, x + w, y - b * 0.32, x + w, y + b)
      c.lineTo(x + w, y + h)
      c.closePath()
      c.fillStyle = t
      c.fill()
    }
    function grad(y, h, a, b) {
      let g = c.createLinearGradient(0, y, 0, y + h)
      g.addColorStop(0, a)
      g.addColorStop(1, b)
      return g
    }
    for (let id = 0; id < 16; id++) {
      c.save()
      c.translate((id % 4) * 512, Math.floor(id / 4) * 512)
      c.beginPath()
      c.rect(0, 0, 512, 512)
      c.clip()
      rect(0, 0, 512, 512, '#fff')
      if (id === 0) {
        // stucco
        for (let i = 0; i < 2800; i++) rect(rand() * 512, rand() * 512, rand() * 11, rand() * 17, '#60442107')
        rect(0, 0, 512, 77, grad(0, 77, '#522e1f91', '#ac7b3b00'))
        rect(0, 400, 512, 112, grad(400, 112, '#5b4d4c00', '#63505566'))
        // Mortar shows through the limewash near the base and along corners.
        for (let y = 0; y < 512; y += 19)
          for (let x = -20; x < 512; x += 43) {
            const u = x + (y % 2) * 21
            if (scar() > 0.086 + 0.39 * (y / 512) ** 4 + 0.13 * (Math.abs(x - 256) / 256) ** 5) continue
            c.fillStyle = scar() < 0.6 ? '#ae6b3840' : '#6b5b4b30'
            c.beginPath()
            c.roundRect(u + 1, y + 2, 39 + scar() * 3, 13 + scar() * 4, scar() * 5)
            c.fill()
            rect(u + 4, y + 2, 32, 1, '#fff9dfb0')
          }
        for (let j = 0; j < 50; j++) {
          const x = scar() * 512,
            h = 14 + scar() ** 3 * 214
          rect(x, 0, 1 + scar() * 7, h, grad(0, h, '#60432a32', '#82583200'))
        }
      }
      if (id === 1 || id === 2) {
        rect(0, 0, 512, 512, '#806a65')
        for (let y = 0; y < 512; y += 64)
          for (let x = -64; x < 512; x += 128) {
            let X = x + ((y / 64) % 2) * 64
            rect(
              X + 1,
              y + 2,
              125,
              61,
              grad(y, 63, pick(['#fff6e8', '#e6ceba', '#fffdfa', '#bfaea0', '#dfded9']), '#ccbbb0'),
            )
            rect(X + 2, y + 2, 122, 4, '#fffffa')
            rect(X + 2, y + 7, 5, 52, '#fff7')
            for (let k = 0; k < 9; k++)
              rect(X + rand() * 120, y + rand() * 58, rand() * 18, rand() * 7, '#91715528')
          }
        if (id === 2) rect(0, 240, 512, 272, grad(240, 272, '#36433c00', '#214446dc'))
      }
      if (id === 3) {
        for (let i = 0; i < 8; i++)
          for (let k = 0; k < 16; k++) {
            let x = 32 * k,
              y = 64 * i,
              g = c.createLinearGradient(x, y, x + 32, y)
            for (let [u, t] of [
              [0, '#884f40'],
              [0.12, '#bf8e79'],
              [0.3, '#fff7dc'],
              [0.53, '#fffffe'],
              [0.84, '#daa18d'],
              [1, '#ad8072'],
            ])
              g.addColorStop(u, t)
            rect(x, y, 32, 64, g)
            rect(x, y, 32, 63, pick(['#ffb47351', '#66182157', '#fac18b22', '#90393264', '#ffe15941']))
            rect(x, y, 32, 21, grad(y, 21, '#501a167f', '#6e402100'))
            const lip = 57 + scar() * 4
            rect(x, y + lip, 32, 64 - lip, '#552911a6')
            rect(x, y + lip, 32, 2, '#ffdabe')
            for (let j = 0; j < 5; j++)
              rect(x + scar() * 28, y + lip - scar() * 9, 1 + scar() * 3, scar() * 7, '#64261448')
            rect(x, y + 63, 32, 1, '#592520')
          }
      }
      if (id >= 4 && id < 10) {
        let ar = id % 2,
          door = id >= 8,
          shutter = ['#294d8d', '#156a76', '#708e84', '#336581', '#98432b', '#11526b'][id - 4]
        rect(0, 0, 512, 512, grad(0, 512, '#cab196', '#fff9e7'))
        for (let k = 0; k < 4; k++)
          path(
            12 + 17 * k,
            7 + 17 * k,
            488 - k * 34,
            495 - k * 18,
            ['#98755d', '#fff9e9', '#d3b287', '#fff5d5'][k],
            ar * (242 - 17 * k),
          )
        path(77, 72, 358, 415, door ? shutter : grad(70, 420, '#102b54', '#387c96'), ar * 180)
        c.save()
        c.clip()
        if (door) {
          for (let x = 81; x < 435; x += 35) {
            rect(x, 73, 4, 420, '#18171a74')
            rect(x + 5, 73, 2, 420, '#fff7')
          }
          for (let x of [100, 268])
            for (let y of [253, 375]) {
              rect(x, y, 145, 98, '#132a4090')
              rect(x + 9, y + 8, 128, 83, shutter)
              rect(x, y + 92, 145, 5, '#ffc771')
            }
          rect(79, 76, 355, 149, '#174169')
          rect(79, 222, 355, 12, '#efbc74')
          for (let i = 0; i < 7; i++) {
            c.beginPath()
            c.moveTo(256, 224)
            c.lineTo(256 + 230 * cos((i * pi) / 6), 224 - 156 * sin((i * pi) / 6))
            c.strokeStyle = '#ffd790'
            c.lineWidth = 6
            c.stroke()
          }
          rect(380, 290, 21, 32, '#ffcf76')
        } else {
          for (let x of [82, 347])
            for (let i = 0; i < 6; i++) rect(x + i * 15, 74, 14, 413, grad(79, 380, '#fbefcb56', '#ffce8822'))
          for (let y of [220, 350]) rect(74, y, 366, 10, '#f6d6a5')
          rect(250, 60, 12, 433, '#fef1cc')
          if (ar)
            for (let a of [-1, 1]) {
              c.beginPath()
              c.moveTo(256, 222)
              c.lineTo(256 + 130 * a, 111)
              c.strokeStyle = '#ffebb9'
              c.lineWidth = 9
              c.stroke()
            }
          c.transform(1, 0, -0.7, 1, 210, 0)
          rect(175, 80, 42, 420, '#c4fcff23')
          rect(226, 80, 19, 420, '#d6faff26')
        }
        c.restore()
      }
      if (id === 10) {
        rect(0, 0, 512, 512, '#b09e84')
        for (let y = 22; y < 490; y += 24) rect(39, y, 434, 23, grad(y, 23, '#796553', '#fff9ef'))
        for (let x of [0, 467]) rect(x, 0, 45, 512, grad(0, 512, '#edddce', '#bcaf9a'))
        for (let y of [0, 244, 486]) rect(0, y, 512, 25, '#fff8dd')
        for (let y of [41, 451]) {
          rect(0, y, 210, 14, '#2b2832')
          rect(148, y + 3, 9, 8, '#ffe69c')
        }
      }
      if (id === 11 || id === 15) {
        rect(0, 0, 512, 512, grad(0, 512, id === 11 ? '#fff6e9' : '#f8ffce', id === 11 ? '#bea89c' : '#bbc5a9'))
        for (let i = 0; i < 630; i++) {
          const x = rand() * 512,
            y = rand() * 512,
            d = rand() * 51,
            a = rand() * 0.71 - 0.32
          c.save()
          c.translate(x, y)
          c.rotate(a)
          rect(
            0,
            0,
            d,
            rand() * 20,
            id === 11 ? pick(['#634d3c16', '#ffffff36']) : pick(['#48722725', '#cef46832']),
          )
          c.restore()
        }
        if (id === 11)
          for (let i = 0; i < 14; i++) {
            c.beginPath()
            let x = rand() * 482,
              y = rand() * 460
            c.moveTo(x, y)
            for (let j = 0; j < 8; j++) {
              x += rand() * 34 - 9
              y += rand() * 29 - 4
              c.lineTo(x, y)
            }
            c.lineWidth = 1 + rand() * 4
            c.strokeStyle = '#2f223325'
            c.stroke()
          }
      }

      if (id === 12 || id === 13) {
        rect(0, 0, 512, 512, '#f6e3c6')
        for (let i = 0; i < 145; i++) {
          let y = rand() * 512,
            x = rand() * 510,
            w = rand() * 470
          c.beginPath()
          c.moveTo(x, y)
          c.bezierCurveTo(x + w * 0.3, y - 18, x + w * 0.4, y + 13, x + w, y - 1)
          c.strokeStyle = pick(['#58270f55', '#fff8dcc2', '#7535153e'])
          c.lineWidth = 1.5 + rand() * 7
          c.stroke()
        }
        for (let j = 0; j < (id === 12 ? 2 : 0); j++) {
          let x = rand() * 512,
            y = rand() * 512
          for (let k = 0; k < 5; k++) {
            c.beginPath()
            c.ellipse(x, y, 4 + 2.8 * k, 7 + 8 * k, 0, 0, 2 * pi)
            c.strokeStyle = '#5127184a'
            c.stroke()
          }
        }
        for (let y of [0, 490]) rect(0, y, 512, 22, y ? '#392515bc' : '#fff4da')
      }
      c.restore()
    }
    const data = c.getImageData(0, 0, 2048, 2048)
    for (let i = 0; i < data.data.length; i += 4) {
      const d = (rand() - 0.54) * 23
      for (let j = 0; j < 3; j++) data.data[i + j] += d
    }
    c.putImageData(data, 0, 0)
  })
  const paint = new T.MeshLambertMaterial({ vertexColors: true, map: atlas, side: T.DoubleSide })
  paint.onBeforeCompile = (sh) => {
    sh.uniforms.evening = twilight
    sh.uniforms.weatherMap = { value: noiseField }
    sh.vertexShader =
      'varying vec3 site;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n site=position;')
    sh.fragmentShader =
      'varying vec3 site;uniform sampler2D weatherMap;uniform float evening;\n' +
      sh.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
   // Anchor weathering in metres to break up repeated panels of the atlas.
   vec2 wall=vec2(site.x+.68*site.z,site.y+.34*site.z-.17*site.x);
   vec3 patchNoise=texture2D(weatherMap,wall*.061).rgb-.5;
   vec3 grit=texture2D(weatherMap,wall*.64).rgb-.5;
   float streak=texture2D(weatherMap,wall*vec2(.28,.031)).r-.5;
   float worn=smoothstep(-.12,.19,patchNoise.r+grit.g*.55+streak*.52);
   float baseStain=(1.-smoothstep(-.24,1.6,site.y))*(1.-smoothstep(9.,10.,site.z));
   outgoingLight*=clamp(1.+.83*grit.b+.57*patchNoise.g+.42*streak,.61,1.31);
   outgoingLight*=mix(vec3(1.),vec3(.83,.73,.62),worn*.67);
   outgoingLight*=mix(vec3(1.),vec3(.51,.54,.46),baseStain*worn);
   vec3 tint=diffuseColor.rgb;
   if(vMapUv.y<.75 && vMapUv.y>.493 && tint.b>tint.r*1.8 && tint.g>.012)
    outgoingLight+=evening*vec3(1.,.52,.19)*(.22+vColor.r*.86);
   if(evening>.1&&site.y<3.8&&site.z>9.82&&site.z<27.&&abs(site.x)<7.){
    vec2 v=vec2(abs(site.x),site.z);
    float light=exp(-.57*length(v-vec2(1.86,13.)))+
     exp(-.51*length(v-vec2(1.86,22.)))+exp(-.56*length(v-vec2(6.64,22.)));
    light+=.29*exp(-.51*abs(v.x-1.86))*smoothstep(10.,14.,v.y)*(1.-smoothstep(20.,24.,v.y));
    outgoingLight+=diffuseColor.rgb*vec3(1.26,.71,.26)*light*(1.-smoothstep(1.34,3.7,site.y));
   }
   #include <opaque_fragment>`,
      )
  }
  let pos = [],
    uv = [],
    rgb = [],
    ix = []
  function face(id, tint, a, b, c, d, shade = [1, 1, 1, 1]) {
    const k = pos.length / 3,
      col = new T.Color(tint),
      x = id % 4,
      y = Math.floor(id / 4)
    let i = 0
    for (let p of [a, b, c, d]) {
      pos.push(...p)
      uv.push((x + (i === 1 || i === 2 ? 0.993 : 0.007)) / 4, 1 - (y + (i < 2 ? 0.993 : 0.007)) / 4)
      let l = shade[i++]
      rgb.push(col.r * l, col.g * l, col.b * l)
    }
    ix.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  function flush() {
    if (!ix.length) return
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(ix)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    const group = new T.Mesh(g, paint)
    group.receiveShadow = group.castShadow = true
    scene.add(group)
    pos = []
    rgb = []
    uv = []
    ix = []
  }
  // The facade's positive local Z always points outside.
  function frame(x, y, z, a = 0) {
    const C = cos(a),
      S = sin(a)
    const p = (u, v, w = 0) => [x + C * u + S * w, y + v, z - S * u + C * w]
    const block = (c, u, v, w, b, h, d, roll = 0) => box(c, ...p(u, v, w), b, h, d, 0, a, roll)
    const panel = (id, c, u, v, w, b, h, s) =>
      face(id, c, p(u - b / 2, v, w), p(u + b / 2, v, w), p(u + b / 2, v + h, w), p(u - b / 2, v + h, w), s)
    return { p, block, panel }
  }

  function house(x, y, z, w, d, floors, a = 0, near = false) {
    const wall = pick([0xfff9ea, 0xffefcc, 0xffd5a0, 0xfffefa, 0xffb997, 0xfffaf3, 0xffdfb4, 0xf4f8eb])
    const tint = pick([0x185a90, 0x17686c, 0x226a96, 0x638e7b, 0x22456e, 0x256877])
    const roof = pick([0xe47849, 0xbb4e32, 0xcc5330, 0xe68b50, 0x368592, 0x326d86])
    const step = 2.94 + rand() * 0.43,
      h = step * floors,
      peak = 1.22 + rand() * 0.85
    const { block, p } = frame(x, y, z, a),
      style = pick([4, 5, 6, 7])
    const r = w / 2 + 0.32,
      l = d / 2 + 0.33
    block(0xbd9c7b, 0, -0.32, 0, w + 0.21, 0.66, d + 0.21)
    block(chalk, 0, 0.2, 0, w + 0.13, 0.36, d + 0.13)
    block(chalk, 0, h - 0.19, 0, w + 0.28, 0.21, d + 0.28)
    block(0x644739, 0, h, 0, w + 0.61, 0.19, d + 0.62)
    character(x, y, z, a, w, d, h)
    if (Math.floor(abs(x + z)) % 6 === 1) {
      loggia(x, y, z, a, w, d, h)
    } else {
      // Hipped terracotta roof with field tiles and rounded cap courses.
      const ridge = r - Math.min(r * 0.82, l * (rand() > 0.5 ? 0.78 : 0.34))
      for (let s of signs) {
        const A = p(-s * r, h + 0.1, s * l),
          B = p(s * r, h + 0.1, s * l),
          C = p(s * ridge, h + peak, 0),
          D = p(-s * ridge, h + peak, 0)
        face(3, roof, A, B, C, D)
        face(3, roof, B, p(s * r, h + 0.1, -s * l), C, C)
        rod(B, C, 0.099, roof)
        rod(B, p(s * r, h + 0.1, -s * l), 0.086, roof)
        block(roof, 0, h + 0.1, s * l, 2 * r, 0.19, 0.19)
      }
      rod(p(-ridge, h + peak, 0), p(ridge, h + peak, 0), 0.147, roof)
      if (rand() < 0.76) {
        let u = pick(signs) * w * 0.285
        block(wall, u, h + peak * 0.65, -0.42, 0.67, peak + 1.2, 0.62)
        block(chalk, u, h + peak * 1.15 + 0.61, -0.42, 0.88, 0.17, 0.8)
        for (let k of signs) cyl(...p(u + 0.162 * k, h + peak * 1.15 + 0.86, -0.42), 0.124, 0.38, clay)
      }
    }
    for (let side = 0; side < 4; side++) {
      const b = side % 2 ? d : w,
        q = side % 2 ? w : d,
        angle = a + (side * pi) / 2
      const { panel, block: bar, p: pt } = frame(x + (sin(angle) * q) / 2, y, z + (cos(angle) * q) / 2, angle)
      const bays = Math.max(2, Math.floor(b / 2.26)),
        bw = b / bays
      const balcony = (near || side === 0) && floors > 1 && rand() < 0.72
      panel(0, wall, 0, 0, 0, b, h, [0.75, 0.79, 1, 0.98])
      for (let f = 0; f < floors; f++) {
        const level = f * step
        if (near && f > 0) bar(chalk, 0, level, 0, b, 0.09, 0.19)
        for (let k = 0; k < bays; k++) {
          let u = bw * (k + 0.5) - b / 2,
            door = !f && !side && k === Math.floor(bays / 2)
          let tall = door || (balcony && f === 1),
            v = level + (tall ? 0.1 : 0.74)
          let height = tall ? 2.53 : 1.79,
            width = door ? 1.61 : 1.21
          panel(
            door ? 8 + (style % 2) : style,
            pick([0xfffcef, 0xffefdb, 0xd9e1eb, 0xfff6dc]),
            u,
            v,
            0.022,
            width,
            height,
          )
          if (near || side === 0) {
            bar(chalk, u, v - 0.036, 0.1, width + 0.21, 0.142, 0.35)
            if (!door) {
              for (let s of signs) panel(10, tint, u + s * 0.818, v + 0.08, 0.048, 0.39, height - 0.13)
              if (near) bar(chalk, u, v + height, 0.086, width + 0.16, 0.11, 0.27)
            }
            if (door) {
              bar(tint, u, v + height + 0.08, 0.29, 1.92, 0.155, 0.84)
              bar(chalk, u, 0.06, 0.31, 1.73, 0.135, 0.62)
            }
          }
        }
        if (f === 1 && balcony) {
          bar(chalk, 0, level, 0.41, b - 0.48, 0.23, 0.92)
          for (let j = 0; j <= b * 3; j++)
            bar(navy, -b / 2 + 0.28 + ((b - 0.56) * j) / Math.floor(b * 3), level + 0.57, 0.79, 0.042, 0.92, 0.042)
          for (let dy of [0.22, 1.02]) bar(navy, 0, level + dy, 0.79, b - 0.43, 0.071, 0.089)
          for (let s of signs) {
            bar(navy, s * (b / 2 - 0.28), level + 1.02, 0.42, 0.071, 0.079, 0.82)
            bar(clay, s * (b * 0.28), level + 0.89, 0.88, 1.33, 0.26, 0.34)
            cluster(
              pick(['pink', 'pink', 'lemon']),
              ...pt(s * b * 0.28, level + 1.15, 1.02),
              2.18,
              1.5,
              angle,
              0.06 * s,
            )
          }
        }
      }
      if (near) {
        for (let s of signs)
          for (let f = 0; f < h - 0.6; f += 0.58)
            bar(0xead4af, s * (b * 0.5 - 0.16), f + 0.29, 0.015, f % 1.16 < 0.5 ? 0.33 : 0.49, 0.54, 0.095)
        bar(0x7d7458, b / 2 - 0.36, h * 0.5, 0.16, 0.08, h, 0.092)
        for (let k = 0; k < b; k += 0.55) bar(oak, k - b * 0.5 + 0.28, h - 0.19, 0.18, 0.13, 0.21, 0.42)
      }
    }
  }
  function cypress(x, y, z, h) {
    cyl(x, y + h * 0.22, z, (0.113 * h) / 6, 0.45 * h, 0x634332)
    const col = pick([0x24594a, 0x275643, 0x477643])
    for (let i = 0; i < 6; i++) {
      const r = h * (0.103 - i * 0.012)
      leaf(
        i < 4 ? col : 0x558547,
        x + sin(i) * r * 0.3,
        y + h * (0.31 + 0.117 * i),
        z + cos(i) * r * 0.25,
        r,
        h * (0.241 - 0.012 * i),
        r,
        0,
        i,
        0.04,
      )
    }
  }
  function wall(x, z, width, height, base) {
    box(0xcab496, x, (height + base) / 2, z - 5.56, width, height - base, 11.1)
    box(0xf3dfbe, x, height - 0.1, z - 5.46, width + 0.04, 0.21, 11.21)
    const f = frame(x, base, z)
    let n = Math.ceil(width / 5)
    for (let i = 0; i < n; i++) {
      let u = width * ((i + 0.5) / n - 0.5)
      f.panel(1, 0xdfc5aa, u, 0, 0, width / n, height - base, [0.43, 0.45, 0.84, 0.84])
      f.block(chalk, u - width / (2 * n), 0.5 * (height - base), 0.14, 0.41, height - base, 0.41)
      cluster(i % 3 ? 'lemon' : 'pink', ...f.p(u, height - base, 0.33), 5, 3.3, rand(), 0.13)
    }
  }
  // Eroded chalk bluffs. The same contour function places scree and trees on the ledges.
  function hill(x, y, z, r, h, d) {
    const n = 31,
      steps = 12
    const ring = (j, k) => {
      const a = (j * 2 * pi) / n,
        f = k / steps
      const crag = 0.11 * sin(4 * a + x * 0.67) + 0.052 * sin(9 * a + z * 0.26) + 0.045 * cos(13 * a + 0.64 * k)
      const R = (1 - 0.49 * f * f - 0.09 * Math.pow(f, 6)) * (1 + crag + 0.031 * sin(2 * k + 0.8 * x))
      const dy =
        (0.05 * sin(a * 3 + y + 0.14 * k) + 0.026 * sin(a * 6 + z) + 0.026 * cos(a * 9 + k * 0.83)) *
        Math.min(1, (1 - f) * 5)
      return [x + r * R * cos(a), y + h * (f + dy), z + d * R * sin(a)]
    }
    for (let j = 0; j < n; j++) {
      const top = 8 + Math.round(1.1 * sin(j * 3 + x) + 1.1 * sin(j * 0.52 + z))
      const base = pick([0xd8c1af, 0xc3b5ac, 0xddceba, 0xcabbb0])
      const moss = pick([0x73a35b, 0x99b84d, 0x719855, 0x558e53])
      for (let k = 0; k < steps; k++) {
        let ledge = k >= top
        let fade = 0.67 + 0.28 * sin(k * 0.6 + j * 0.12) + 0.11 * sin(j)
        face(ledge ? 15 : 11, ledge ? moss : base, ring(j + 1, k), ring(j, k), ring(j, k + 1), ring(j + 1, k + 1), [
          fade * 0.85,
          fade,
          1,
          0.88,
        ])
      }
      face(15, moss, ring(j + 1, steps), ring(j, steps), [x, y + h, z], [x, y + h, z])
      const a = (j * 2 * pi) / n
      const [u, v, w] = ring(j, top)
      if (j % 2 === 0) {
        const Y = v - 0.24
        cluster('grove', u, Y + 0.71, w, 5.9, 4.83, pi / 2 - a, 0.16 * sin(j))
        cluster(j % 8 ? 'grove' : 'rose', u, Y + 0.73, w, 4.79, 4.11, pi - a, 0)
        if (j % 4 === 0) cypress(u, Y - 1, w, 4 + rand() * 5)
      }
      if (j % 3 === 1) {
        const [p, q, t] = ring(j, Math.min(11, top + 1))
        crown(p, q - 1.63, t, 1.13 + rand() * 0.53, j % 5 === 1, false)
      }
      if (abs(x) > 37 || z > 65) {
        let [x0, y0, z0] = ring(j, Math.min(11, Math.max(0, Math.floor(((-y - 1) * steps) / h))))
        const size = 1.26 + rand() * 2.16
        rock(x0, -1.27, z0, size, 0.43 + rand() * 1.16, a)
        if (j % 3 === 0) rock(x0 + 2.7 * cos(a), -1.42, z0 + 2.7 * sin(a), size * 0.76, 0.45, a + 0.21)
      }
    }
  }
  function rock(x, y, z, r, ratio, ang) {
    const col = pick([0xc6b4a4, 0xbda796, 0xd6c5b0, 0xcfc6b9, 0xaa9f9c])
    const point = (j, k) => {
      const a = (j * pi) / 4
      const w = r * (1 + 0.19 * cos(a * 3 + ang)) * [0.93, 1, 0.68, 0.43][k]
      return [
        x + w * cos(a + ang) + k * 0.1,
        y + r * ratio * ([-0.63, 0.26, 0.76, 1][k] + 0.15 * sin(2 * a + k * 0.73 + ang)),
        z + 0.78 * w * sin(a + ang),
      ]
    }
    for (let i = 0; i < 8; i++) {
      for (let k = 0; k < 3; k++)
        face(11, col, point(i + 1, k), point(i, k), point(i, k + 1), point(i + 1, k + 1), [
          0.47 + 0.17 * k,
          0.5 + 0.17 * k,
          0.94,
          1,
        ])
      face(14, col, point(i + 1, 3), point(i, 3), [x, y + r * ratio, z], [x, y + r * ratio, z])
    }
  }
  function crown(x, y, z, s, rose, detail) {
    let bark = rose ? 0x834538 : 0x615337
    const top = y + s * (detail ? 2.81 : 2.37)
    const P = (k, r, v) => [x + s * r * cos(k), top + s * v, z + s * r * sin(k)]
    if (detail) {
      rod([x, y, z], P(1, 0.31, -1.48), s * 0.206, bark)
      rod(P(1, 0.31, -1.48), P(2, 0.261, -0.35), s * 0.162, bark)
    } else cyl(x, y + s * 1.12, z, s * 0.133, s * 2.6, bark)
    for (let i = 0; i < (detail ? 9 : 3); i++) {
      const a = i * 2.4 + x
      const k = detail ? 1.3 + rand() * 0.62 : 0.94
      const dy = (detail ? 0.43 : 0.28) + sin(i * 2.4) * 0.47 + (i === 1 ? 0.84 : 0)
      const q = P(a, k, dy)
      if (detail) {
        const elbow = P(a, k * 0.61, dy - 0.9)
        rod(P(1, 0.31, -1.48), elbow, s * 0.105, bark)
        rod(elbow, q, s * 0.067, bark)
        rod(elbow, P(a + 0.56, k * 0.91, dy + 0.23), s * 0.051, bark)
        for (let v = 0; v < 3; v++)
          cluster(
            rose ? 'rose' : 'grove',
            ...P(a + v * 0.37, k * 0.81, dy - 0.26 + v * 0.24),
            s * 3.36,
            s * 2.68,
            a + 0.63 * v,
            0.41 - 0.28 * v,
          )
      }
      cluster(rose ? 'rose' : 'grove', ...q, s * (detail ? 3.79 : 4.64), s * 3.36, a, 0.22 * sin(i))
      cluster(rose ? 'rose' : 'grove', ...q, s * 3.81, s * 3.05, a + 1.56, -0.1)
      cluster(rose ? 'rose' : 'grove', ...P(a, k * 0.76, dy + 0.25), s * 3.46, s * 3.65, a, 0.12, 1.39)
    }
  }

  // Rows are staggered around lanes to keep the gate sightline open.
  for (let [i, z, y] of [
    [0, -16, 0],
    [1, -27, 5.2],
    [2, -38, 10.4],
    [3, -49, 15.2],
  ]) {
    let end = 40 + i * 7
    wall(0, z + 4.17, 2 * end, y, -3)
    let u = -end + 0.6
    while (u < end - 5) {
      const w = 5.25 + rand() * 3.58,
        d = 4.5 + rand() * 1.15
      let x = u + w / 2
      if (abs(x) < 4 && i < 2) {
        u += w + 1
        continue
      }
      house(x, y, z + rand() - 0.5, w, d, pick([2, 2, 3, 3, 4]), (rand() - 0.5) * 0.29, !i)
      if (u + w < end) cypress(u + w + 0.57, y, z + 2, 4 + rand() * 5)
      u += w + 1.24 + rand() * 1.99
    }
    flush()
  }
  for (let s of signs) {
    for (let k = 0; k < 2; k++) house(s * (30 + k * 7.13), 0, -6.36, 6.4, 6, k + 2, -s * 0.19, true)
    for (let k = 0; k < 3; k++) cypress(s * (28 + k * 4), 0, -2.31, 6 + k)
    for (let j = 0; j < 5; j++) {
      let x = s * (48 + 11 * j),
        z = -14 - 3 * j
      hill(x, -5, z, 14, 10 + j * 2, 17)
      house(x, 4 + j * 2, z, 6, 5, 2, -s * 0.72)
      hill(x, -7, z - 36, 21, 24 + rand() * 12, 24)
    }
    flush()
  }
  for (let j = 0; j < 10; j++) hill(-80 + 17 * j, -8, -78 + 12 * sin(j), 23, 25 + rand() * 17, 18)
  flush()
  // Across the bay, wrap the buildings around coves, leaving room for a ferry channel.
  for (let [cx, cz, rad, count] of [
    [-39, 89, 22, 6],
    [9, 92, 17, 5],
    [54, 92, 21, 6],
    [-87, 45, 18, 5],
  ]) {
    hill(cx, -6, cz, rad + 6, 14, rad + 5)
    hill(cx + 3, -6, cz + 13, rad, 21 + rand() * 10, 18)
    for (let k = 0; k < count; k++) {
      let a = pi + ((k + 0.5) / count - 0.5) * 2.44 + (cx === -87 ? -0.97 : 0)
      let x = cx + sin(a) * rad,
        z = cz + cos(a) * rad
      const y = 1.1 + rand() * 1.5
      const { p, block, panel } = frame(x, y, z, a)
      block(0xd7af86, 0, -3.6, -1, 8.95, 7.12, 10)
      panel(2, 0xe2d2b7, 0, -5, 4.01, 8.95, 5)
      block(chalk, 0, -0.08, -0.91, 9.12, 0.24, 10.17)
      house(x, y, z, 6.3 + rand(), 4.9, pick([2, 2, 3]), a)
      if (k % 2 === 0) house(...p(1, 5.55, -8.51), 6.5, 5, 3, a - 0.14)
      cypress(...p(-3.81, -0.2, 2.94), 5 + rand() * 4)
      for (let j = -2; j < 3; j++) {
        cluster(j % 3 ? 'lemon' : 'pink', ...p(j * 2, 0.29, 4.26), 3.28, 2.39, a, 0.12)
        leaf(0x8e827b, ...p(j * 2, -y - 1.1, 4.66), 1.71, 1 + rand(), 1.66, 0, j)
      }
    }
    flush()
  }

  // Variation in shutters, awnings and roof terraces gives each street a different skyline.
  function loggia(x, y, z, a, w, d, h) {
    const { block, p } = frame(x, y, z, a)
    block(chalk, 0, h + 0.18, 0, w + 0.44, 0.19, d + 0.53)
    block(0xe7a873, 0, h + 0.28, 0, w - 0.13, 0.046, d - 0.12)
    for (let k of signs) {
      block(chalk, 0, h + 0.52, k * d * 0.48, w + 0.27, 0.55, 0.21)
      block(0xbd794d, 0, h + 0.81, k * d * 0.48, w + 0.31, 0.061, 0.28)
      block(chalk, k * w * 0.48, h + 0.52, 0, 0.21, 0.55, d + 0.33)
      for (let j of signs) block(oak, k * w * 0.396, h + 1.63, j * d * 0.37, 0.139, 2.82, 0.14)
      block(oak, k * w * 0.395, h + 3.07, 0, 0.18, 0.17, d * 0.83)
    }
    for (let i = 0; i < 9; i++) {
      const u = (i - 4) * d * 0.107
      block(i % 2 ? oak : 0xbb7948, 0, h + 3.17, u, w * 0.9, 0.112, 0.116)
      if (i < 8 && i > 0) {
        const k = i % 2 ? chalk : 0x469ba2
        face(
          14,
          k,
          p(-w * 0.412, h + 3.21, u),
          p(w * 0.412, h + 3.21, u),
          p(w * 0.412, h + 3.21, u + d * 0.107),
          p(-w * 0.412, h + 3.21, u + d * 0.107),
        )
      }
    }
    for (let j of signs) cluster('pink', ...p(-w * 0.372, h + 3.08, j * d * 0.36), 3.31, 2.49, a, 0.04)
    for (let j = 0; j < 3; j++)
      cluster(j % 2 ? 'grove' : 'pink', ...p((j - 1) * w * 0.32, h + 0.87, 0.51 * d), 2.48, 1.95, a, 0)
  }
  function character(x, y, z, a, w, d, h) {
    const { p, block } = frame(x, y, z, a)
    const k = Math.floor(abs(x * 3 + z * 0.2)) % 7
    if (k === 1 || k === 4 || k === 0) {
      const t = k === 0 ? 0x284e96 : k === 4 ? 0xc74034 : 0x287f86
      for (let j = 0; j < 11; j++) {
        let u = (j - 5) * w * 0.071
        let left = u - w * 0.03555,
          right = u + w * 0.03555
        let c = j % 2 ? chalk : t
        face(
          14,
          c,
          p(left, 2.47, d * 0.5 + 1.27),
          p(right, 2.47, d * 0.5 + 1.27),
          p(right, 2.99, d * 0.5),
          p(left, 2.99, d * 0.5),
        )
        block(c, u, 2.37, d * 0.5 + 1.27, w * 0.071, 0.23, 0.04)
      }
      for (let s of signs) rod(p(s * w * 0.38, 2.44, d * 0.5 + 1.24), p(s * w * 0.38, 1.91, d * 0.5), 0.031, navy)
    }
    if (k === 3 || k === 5 || k === 6) {
      let u = k === 3 ? -w * 0.43 : w * 0.43
      const root = p(u, 0.24, d * 0.5 + 0.36)
      rod(root, p(u, h * 0.81, d * 0.5 + 0.24), 0.094, oak)
      for (let i = 0; i < 10; i++) {
        const offset = 0.25 * sin(i * 2.32)
        cluster(
          i % 3 ? 'pink' : 'grove',
          ...p(u + offset, h * (0.22 + 0.075 * i), d * 0.5 + 0.36),
          1.65,
          2.17,
          a + offset,
          0.14 * i,
        )
      }
      for (let i = 0; i < 5; i++)
        cluster('pink', ...p(u - i * u * 0.31, h - 0.51, d * 0.5 + 0.38), 1.91, 1.42, a, 0.15)
    }
    if (k % 3 === 0) {
      for (let s of signs) block(0x865936, s * w * 0.43, h - 0.67, d * 0.5 + 0.56, 0.093, 0.092, 1.33)
      for (let j = 0; j < 8; j++) {
        const u = w * (j - 3.5) * 0.104,
          v = 1 - (u * u) / (w * w * 0.21)
        const t = [chalk, 0xe6a03e, 0x376b94, chalk, 0xd76042, teal][j % 6]
        if (j === 1 || j === 5) continue
        const size = j % 2 ? 0.39 : 0.62
        block(t, u, h - 0.67 - 0.45 * v - size * 0.48, d * 0.5 + 1.12, w * 0.078, size, 0.037)
      }
      swags(p(-w * 0.43, h - 0.67, d * 0.5 + 1.12), p(w * 0.43, h - 0.67, d * 0.5 + 1.12), 0.45, 12, false)
    }
  }

  // The harbour's civic buildings share an oxidised copper roof profile.
  function belvedere(x, y, z, h, R, clock) {
    const n = 8,
      D = pi / n,
      b = 2 * R * Math.tan(D)
    cyl(x, y + h * 0.49, z, R, h * 1.02, 0xffe6b3)
    for (let i = 0; i < n; i++) {
      const a = i * 2 * D,
        { block, p, panel } = frame(x, y, z, a)
      const q = R + 0.015
      for (let j = 0; j < 3; j++) {
        const t = (j * h) / 3
        panel(1, 0xf6ddbc, 0, t, q, b, h / 3, [0.73, 0.73, 0.96, 0.96])
        panel(5, 0xfff7eb, 0, t + h * 0.039, q + 0.023, b * 0.59, h * 0.25)
        block(chalk, 0, t + 0.13, q, b + 0.19, 0.29, 0.42)
      }
      block(chalk, b / 2, h * 0.5, q, 0.31, h, 0.32)
      block(honey, b / 2, h * 0.5, q + 0.16, 0.061, h, 0.068)
      block(navy, 0, h + 0.83, R + 0.32, b + 0.28, 0.079, 0.084)
      for (let j = 0; j < 7; j++) block(navy, (j / 7 - 0.5) * (b + 0.23), h + 0.45, R + 0.32, 0.05, 0.77, 0.053)
      const top = h + (clock ? 5 : 1)
      if (clock) {
        panel(0, 0xffe6b8, 0, h, R, b, 5)
        block(chalk, b / 2, h + 2.5, R, 0.38, 5, 0.4)
        if (i % 2 === 0) {
          const r = b * 0.388
          ball(0xffdc8e, ...p(0, h + 2.86, R), r, r, r * 0.102, 0, a)
          rim(...p(0, h + 2.86, R + 0.11), r, 0.124, navy, 0, a)
          rim(...p(0, h + 2.86, R + 0.163), r * 0.89, 0.04, honey, 0, a)
          for (let k = 0; k < 12; k++)
            block(
              navy,
              0.75 * r * sin((k * pi) / 6),
              h + 2.86 + 0.75 * r * cos((k * pi) / 6),
              R + 0.19,
              0.07,
              0.195,
              0.05,
              (-k * pi) / 6,
            )
          for (let [ang, l] of [
            [0.92, 0.82],
            [-0.7, 0.58],
          ])
            rod(p(0, h + 2.86, R + 0.2), p(l * sin(ang), h + 2.86 + l * cos(ang), R + 0.2), 0.057, navy)
        } else panel(7, chalk, 0, h + 1.34, R + 0.02, b * 0.55, 2.88)
      }
      cyl(...p(b * 0.42, top + 1.26, R * 0.84), 0.158, 2.67, chalk)
      cyl(...p(b * 0.42, top + 2.37, R * 0.84), 0.242, 0.25, honey)
      block(teal, 0, top + 2.63, R, b + 0.44, 0.24, 0.53)
    }
    const top = y + h + (clock ? 5 : 1)
    for (let ht of [y + h, top, top + 2.53]) {
      cyl(x, ht, z, R * 1.18, 0.32, chalk)
      cyl(x, ht - 0.24, z, R * 1.105, 0.166, honey)
      cyl(x, ht - 0.42, z, R * 1.08, 0.19, navy)
    }
    cyl(x, top + 1.24, z, R * 0.59, 2.49, 0x215275)
    const profile = [
      [1.25, 0],
      [1.08, 0.17],
      [0.96, 0.53],
      [0.76, 0.82],
      [0.4, 1.05],
      [0.18, 1.28],
    ]
    const pt = (i, j) => [
      x + R * profile[j][0] * sin((i * pi) / 8),
      top + 2.7 + R * profile[j][1],
      z + R * profile[j][0] * cos((i * pi) / 8),
    ]
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < 16; i++) {
        face(14, i % 2 ? 0x259399 : 0x228895, pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1))
        if (i % 2 === 0) rod(pt(i, j), pt(i, j + 1), 0.057, honey)
      }
    const tip = top + 2.7 + R * 1.28
    cyl(x, tip, z, R * 0.23, 0.32, honey)
    obj(cone, teal, x, tip + 1, z, R * 0.23, 2, R * 0.23)
    cyl(x, tip + 1, z, 0.065, 3.42, honey)
    ball(honey, x, tip + 2.23, z, 0.253, 0.253, 0.253)
    face(14, 0xd64a37, [x, tip + 1.86, z], [x + 2.36, tip + 2.26, z], [x, tip + 2.72, z], [x, tip + 2.72, z])
  }
  belvedere(-12, 13, -55, 17, 4.34, true)
  belvedere(26, 13, -53, 14, 3.4, false)
  belvedere(-33, 8, -42, 15, 2.88, false)
  belvedere(55, 11, 100, 13, 3.31, true)
  belvedere(-40, 9, 92, 11, 2.78, false)
  flush()
  // The ring of the floor rests on paired stone abutments and an open spandrel truss.
  const count = 28,
    radius = 131,
    L = 2 * radius * sin(pi / count)
  for (let i = 0; i < count; i++) {
    const a = (i * 2 * pi) / count,
      angle = a + pi / count,
      r = radius * cos(pi / count)
    const { block, p } = frame(r * sin(angle), 0, r * cos(angle), angle)
    const X = radius * sin(a),
      Z = radius * cos(a)
    for (let [width, y, h, c] of [
      [3.1, 2, 10, navy],
      [2.3, 16, 25, 0x48737f],
      [2.61, 8, 0.74, honey],
      [2.61, 27, 0.61, honey],
      [1.82, 36, 17, navy],
      [2.86, 44.5, 2, teal],
      [2.4, 46, 0.52, honey],
    ]) {
      cyl(X, y, Z, width, h, c)
    }
    obj(cone, teal, X, 48, Z, 2.7, 4, 2.7)
    for (let y of [42.7, 44.4]) block(navy, 0, y, 0, L + 0.11, 0.61, 2.62)
    block(honey, 0, 45, 0, L + 0.13, 0.24, 2.93)
    function arc(j) {
      return p(-L * 0.5 * cos((j * pi) / 18), 24 + 17.95 * sin((j * pi) / 18), 0)
    }
    for (let j = 0; j < 18; j++) {
      rod(arc(j), arc(j + 1), 0.58, 0x2b5567)
      if (j % 2 === 0) {
        const [x, y, z] = arc(j)
        cyl(x, (y + 42.6) * 0.5, z, 0.163, 42.6 - y, navy)
      }
      const x = L * (j / 18 - 0.5),
        t = j % 2
      rod(p(x, 42.7 + 1.7 * t, 0), p(x + L / 18, 44.4 - 1.7 * t, 0), 0.133, teal)
    }
    // Open iron tracery between the masonry piers and the upper walk.
    for (let s of signs) {
      const end = L * 0.5 * s
      const brace = (t) => p(end - s * (1.63 + 0.66 * t * t), 10 + 23.54 * t, -0.87)
      for (let k = 0; k < 8; k++) {
        const q = brace(k / 8),
          q1 = brace((k + 1) / 8)
        rod(q, q1, 0.187, navy)
        if (k % 2 === 0) rod(p(end, q[1] + 1.3, -1.14), q1, 0.127, honey)
      }
      for (let j = 0; j < 7; j++) {
        const angle = ((j + 0.5) * pi) / 14
        const radial = 11.5 * cos(angle)
        const x = s * radial,
          y = 34.6 + 7.19 * sin(angle)
        const rr = 0.59 + cos(angle) * 0.59
        for (let k = 0; k < 9; k++) {
          const arc = (k) => p(x + rr * cos((k * 2 * pi) / 9), y + rr * sin((k * 2 * pi) / 9), -0.64)
          face(
            14,
            0x235371,
            arc(k),
            arc(k + 1),
            p(x + (rr + 0.21) * cos(((k + 1) * 2 * pi) / 9), y + (rr + 0.21) * sin(((k + 1) * 2 * pi) / 9), -0.64),
            p(x + (rr + 0.21) * cos((k * 2 * pi) / 9), y + (rr + 0.21) * sin((k * 2 * pi) / 9), -0.64),
          )
        }
      }
      for (let h of [8.52, 26.61, 42.92]) {
        block(0xae713e, end, h, -1.84, 4.91, 0.22, 0.49)
        block(0xe5bb64, end, h + 0.25, -1.97, 3.51, 0.17, 0.53)
      }
    }
    for (let k = 0; k < 17; k++) {
      let u = L * ((k + 0.5) / 17 - 0.5)
      block(navy, u, 43.41, -1.23, 0.119, 1.61, 0.14)
      block(0xe2ad5c, u, 44.27, -1.23, 0.124, 0.23, 0.219)
    }
    for (let k = 0; k < 10; k++) {
      const u = (k - 4.5) * L * 0.095
      block(0x36677b, u, 45.54, -1.11, 0.126, 1.21, 0.109)
    }
    block(0x3b5c72, 0, 46.14, -1.12, L, 0.19, 0.18)
    if (i % 2 === 0) flush()
  }

  // Slip between the two fleets. Keep a clear lane down the middle.
  const cedar = 0xbb7948,
    rope = 0xd7ac70,
    red = 0xdc4931
  function plank(x, y, z, w, d, i) {
    let hue = pick([0xfcc596, 0xbf8255, 0xd59a69, 0xfac88b, 0xe3b080, 0xcd966e])
    box(0x835338, x, y - 0.095, z, w, 0.184, d - 0.01)
    const a = rand() > 0.5 ? 1 : -1,
      b = a
    face(
      rand() > 0.5 ? 12 : 13,
      hue,
      [x - (a * w) / 2, y, z + (b * d) / 2],
      [x + (a * w) / 2, y, z + (b * d) / 2],
      [x + (a * w) / 2, y, z - (b * d) / 2],
      [x - (a * w) / 2, y, z - (b * d) / 2],
    )
    for (let s of signs) cyl(x + s * (w / 2 - 0.12), y + 0.003, z, 0.019, 0.009, navy)
  }
  function pile(x, z, lamp = false) {
    const h = lamp ? 3.59 : 0.95 + rand() * 0.23
    cyl(x, -0.91, z, 0.166, 3.89, 0x72462d)
    for (let y of [-0.81, 0.27, 0.9]) cyl(x, y, z, 0.18, 0.091, navy)
    cyl(x, 1.038, z, 0.162, 0.029, cedar)
    for (let j = 0; j < 4; j++) rim(x, 0.59 + j * 0.054, z, 0.183, 0.03, rope, pi / 2)
    if (lamp) {
      cyl(x, 2.13, z, 0.073, 2.3, navy)
      for (let y of [1.12, 1.26, 2.84, 3.03, 3.68]) cyl(x, y, z, 0.133, 0.072, honey)
      cyl(x, 3.35, z, 0.206, 0.56, 0xffde91)
      for (let s of signs) for (let t of signs) cyl(x + s * 0.151, 3.35, z + t * 0.151, 0.019, 0.61, navy)
      cyl(x, 3.025, z, 0.27, 0.08, navy)
      obj(cone, navy, x, 3.82, z, 0.376, 0.424, 0.376)
      ball(honey, x, 4.06, z, 0.077, 0.1, 0.077)
    }
  }
  for (let i = 0; i < 40; i++) {
    let a = 1.23 + rand() * 1.53,
      z = 10.15 + i * 0.3
    plank(-1.97 + a / 2, 0.042, z, a - 0.013, 0.295, i)
    plank(a / 2, 0.042, z, 3.94 - a - 0.013, 0.295, i + 1)
  }
  for (let i = 0; i < 16; i++) for (let k of [-1, 0, 1]) plank(k * 4.57, 0.042, 22.15 + i * 0.3, 4.56, 0.3, i)
  for (let s of signs) {
    box(oak, s * 1.69, -0.275, 16, 0.23, 0.26, 12.7)
    for (let i = 0; i <= 4; i++) {
      const x = s * 1.86,
        z = 10 + 3 * i
      pile(x, z, i === 1 || i === 4)
      if (i < 4) {
        swags([x, 0.78, z], [x, 0.78, z + 3], 0.29, 12, false)
        rod([x, -0.99, z], [x, -0.27, z + 3], 0.092, oak)
        rod([x, -0.27, z], [x, -0.99, z + 3], 0.092, oak)
        box(cedar, x, 0.097, z + 1.5, 0.18, 0.2, 2.89)
      }
    }
    for (let z of [22.14, 26.62]) {
      box(0x654023, 0, -0.27, z, 13.7, 0.27, 0.25)
      for (let u of [4.31, 6.63]) pile(s * u, z, u > 6 && z < 23)
      swags([s * 4.31, 0.78, z], [s * 6.63, 0.78, z], 0.21, 10, false)
    }
    pile(s * 1.86, 26.62)
    swags([s * 1.86, 0.78, 26.62], [s * 4.31, 0.78, 26.62], 0.31, 12, false)
    for (let z of [23.52, 25.14]) {
      box(navy, s * 6.58, 0.303, z, 0.104, 0.64, 0.104)
      box(chalk, s * 6.58, 0.59, z, 0.158, 0.07, 0.158)
    }
    for (let z of [13, 22]) {
      const x = s * 1.86
      lifeRing(x, 1.71, z)
    }
  }
  swags([-1.86, 0.78, 26.62], [1.86, 0.78, 26.62], 0.375, 14, false)
  function crate(x, y, z, a, full) {
    const { p, block } = frame(x, y, z, a)
    block(0x5a3823, 0, 0.065, 0, 1.15, 0.13, 0.88)
    for (let s of signs) {
      for (let t of signs) block(oak, 0.516 * s, 0.34, 0.376 * t, 0.093, 0.68, 0.093)
      for (let i = 0; i < 4; i++) {
        block(i % 2 ? cedar : 0xd89754, 0, 0.15 + i * 0.152, s * 0.455, 1.18, 0.128, 0.054)
        block(i % 2 ? cedar : 0xd89754, 0.575 * s, 0.15 + i * 0.152, 0, 0.056, 0.128, 0.89)
        for (let k of signs) ball(navy, ...p(0.5 * k, 0.15 + i * 0.152, s * 0.487), 0.017, 0.017, 0.012)
      }
      block(0xe8c487, 0, 0.368, s * 0.496, 1.215, 0.094, 0.044, 0.445)
    }
    if (full) {
      block(0x815230, 0, 0.51, 0, 1.04, 0.14, 0.75)
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 4; j++) {
          let u = i * 0.185 - 0.367,
            v = j * 0.176 - 0.267,
            h = 0.65 + rand() * 0.08
          ball(pick([0xe98419, 0xffaa18, 0xffbd11]), ...p(u, h, v), 0.103, 0.107, 0.103)
          if (rand() < 0.6) leaf(0x5c8830, ...p(u + 0.041, h + 0.101, v), 0.066, 0.014, 0.044, 0.26, 0.37, 0.34)
        }
    }
  }
  function keg(x, z) {
    const staves = 18
    const R = (t) => 0.322 + 0.089 * sin(t * pi)
    const at = (angle, t, dr = 0) => [x + (R(t) + dr) * sin(angle), 0.053 + t * 1.049, z + (R(t) + dr) * cos(angle)]
    for (let i = 0; i < staves; i++) {
      const a = (2 * pi * i) / staves,
        b = a + (2 * pi) / staves - 0.011
      const hue = pick([0xb77641, 0xca935e, 0x995834, 0xa96838, 0x9c5b30])
      for (let k = 0; k < 6; k++) {
        let t = k / 6
        face(12 + (i % 2), hue, at(a, t), at(b, t), at(b, t + 1 / 6), at(a, t + 1 / 6), [0.68, 0.88, 1, 0.76])
      }
      for (let k of [0.047, 0.261, 0.699, 0.906]) {
        const l = a + (2 * pi) / staves
        face(14, navy, at(a, k, 0.016), at(l, k, 0.016), at(l, k + 0.059, 0.016), at(a, k + 0.059, 0.016))
        if (i % 2 === 0) ball(0xc7965a, ...at(a + 0.14, k + 0.03, 0.016), 0.014, 0.014, 0.014)
      }
    }
    cyl(x, 0.578, z, 0.321, 1.026, oak)
    cyl(x, 1.097, z, 0.309, 0.034, cedar)
    rim(x, 1.117, z, 0.319, 0.022, oak, pi / 2)
    for (let i = 0; i < 4; i++)
      rim(x + 0.028 * sin(i), 1.145 + i * 0.044, z, 0.236 - 0.011 * i, 0.024, rope, pi / 2)
  }
  function lifeRing(x, y, z) {
    // Match the stripes to the torus, so they never project through the life belt.
    const p = (a, b) => [
      x + 0.099 * sin(b),
      y + (0.379 + 0.099 * cos(b)) * cos(a),
      z + (0.379 + 0.099 * cos(b)) * sin(a),
    ]
    const edge = (t) => [x + 0.04 * sin(t * 4), y + 0.504 * cos(t), z + 0.504 * sin(t)]
    for (let i = 0; i < 48; i++) {
      const a = (i * pi) / 24,
        b = ((i + 1) * pi) / 24
      for (let j = 0; j < 10; j++) {
        const c = (j * pi) / 5,
          d = ((j + 1) * pi) / 5
        face(14, (i + 2) % 12 < 4 ? chalk : red, p(a, c), p(b, c), p(b, d), p(a, d))
      }
      rod(edge(a), edge(b), 0.0165, rope)
      if (i % 12 === 0) rod(p(a, 0), edge(a), 0.043, rope)
    }
  }

  crate(-5.61, 0.05, 22.96, -0.15, false)
  crate(-5.59, 0.751, 22.94, 0.04, true)
  crate(-4.12, 0.05, 23.07, 0.12, true)
  crate(5.34, 0.05, 25.83, -0.24, true)
  keg(-6.05, 24.15)
  keg(6.26, 25.79)
  keg(-1.26, 18.7)
  keg(1.25, 15.28)
  for (let [x, z] of [
    [-0.98, 13.22],
    [-5.45, 25.95],
    [5.27, 22.93],
  ]) {
    for (let j = 0; j < 8; j++) rim(x + j * 0.01, 0.076 + j * 0.019, z, 0.439 - j * 0.021, 0.031, rope, pi / 2)
  }
  // String lights follow both sides, leaving the lighthouse and gate unobstructed.
  for (let s of signs) {
    const x = s * 1.86
    swags([x, 3.12, 13], [x, 3.12, 22], 0.49, 24, true)
    for (let j = 0; j < 15; j++) {
      const f = (j + 0.5) / 15,
        z = 13 + 9 * f,
        y = 3.12 - 1.96 * f * (1 - f)
      const tip = [x + s * 0.106, y - 0.44, z + 0.105]
      face(14, [teal, chalk, red, honey, navy][j % 5], [x, y, z - 0.23], [x, y, z + 0.23], tip, tip)
    }
  }
  // Cap the quay below the paving and fit fenders and tide marks.
  for (let i = -10; i < 10; i++) {
    const x = i * 4 + 2
    frame(x, -1.28, 10.013).panel(2, 0xd8bf96, 0, 0, 0, 4, 1.32)
    for (let j = 0; j < 5; j++) box(chalk, x + (j - 2) * 0.8, -0.045, 10.08, 0.786, 0.183, 0.21)
    if (abs(x) > 2) {
      cyl(x, -0.66, 10.22, 0.147, 1.87, oak)
      for (let y of [-0.89, 0.15]) cyl(x, y, 10.22, 0.159, 0.083, navy)
      rim(x, -0.43, 10.39, 0.316, 0.088, navy)
    }
  }
  flush()

  // The orchard wraps the square and follows the two stairs above the shops.
  for (let [x, y, z, s] of [
    [-26, 0, 1.4, 2.56],
    [33.98, 0, 1.1, 1.87],
    [-5.9, 0, -11.6, 1.69],
    [7.6, 0, -12.7, 1.68],
    [-18, 5, -22, 1.57],
    [14, 5, -22.6, 1.7],
    [-35, 0, 5, 1.85],
    [36, 0, 2.36, 1.72],
  ]) {
    crown(x, y, z, s, true, true)
  }
  for (let [j, y, z] of [
    [0, 0, -11],
    [1, 5.2, -22],
    [2, 10.4, -33],
    [3, 15.2, -44],
  ]) {
    let end = 39 + j * 7
    for (let i = -end + 3; i < end; i += 5 + rand() * 5) {
      let r = 0.85 + rand() * 0.8
      if (abs(i) < 6.77 && j === 0) continue
      crown(i, y, z + (rand() - 0.5) * 0.72, r, rand() < 0.37, false)
    }
  }
  for (let s of signs) {
    for (let k = 0; k < 12; k++) {
      let x = (42 + k * 3.7) * s,
        z = -0.74 - k * 0.71
      const size = 2 + rand() * 3.9
      rock(x, -1.6, z, size, 1.09, rand() * pi)
      rock(x + 1.6, -1.81, z + size * 0.68, size * 0.71, 0.82, rand() * pi)
      crown(x, size * 0.8 - 2.1, z, 1.36, k % 4 === 2, false)
      for (let j = 0; j < 4; j++)
        cluster(j ? 'grove' : 'pink', x + 2 * sin(j), size * 0.82 - 1, z + 1.4, 5.2, 4.45, j, 0)
    }
    for (let j = 0; j < 10; j++) {
      let x = s * (40.4 + rand() * 1.6),
        z = -2.6 + 1.19 * j
      rock(x, -1.31, z, 2.84, 1.45 * rand() + 0.44, j)
      cluster(j % 3 ? 'lemon' : 'pink', x, 1.94, z, 3.6, 2.88, pi / 2, 0)
    }
    for (let j = 0; j < 6; j++) {
      rock(s * (39.23 - j * 0.88), -1.56, 10.11 + rand() * 1.37, 2.27, 1.1, pi * 0.71 * j)
    }
    flush()
  }
  // Profile behind the distant arcade. Long, pale ridges keep the sea opening legible.
  for (let layer = 0; layer < 2; layer++) {
    const radius = 164 + layer * 48
    function ridge(j, k) {
      let a = (j * 2 * pi) / 240
      let h =
        13 +
        14 * layer +
        4 * sin(11 * a) +
        3 * cos(a * 19 + layer * 5) +
        1.6 * cos(a * 43) +
        1.02 * sin(a * 53 + layer)
      let r = radius + 6 * cos(a * 7) + k * 0.24 * h
      return [r * sin(a), -2.55 + h * [0, 0.41, 0.82, 1][k], r * cos(a)]
    }
    for (let i = 0; i < 240; i++) {
      for (let k = 0; k < 3; k++)
        face(14, k === 2 ? 0x47777a : 0x46617a, ridge(i, k), ridge(i + 1, k), ridge(i + 1, k + 1), ridge(i, k + 1))
    }
    flush()
  }
  const foamClock = { value: 0 }
  const waterPaint = new T.ShaderMaterial({
    uniforms: { clock: foamClock, dusk: twilight },
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 v; uniform float clock,dusk;
   void main(){
    float f=1.-v.y;
    float u=v.x+.017*sin(f*12.+clock*2.);
    float y=sqrt(f+.03)-clock*.61;
    float wisps=sin(139.*u+3.8*y)*sin(74.*u+4.*y);
    float ribbon=sin(u*68.+y*2.)+.58*sin(u*118.+y*9.)+.35*sin(u*286.-y*2.)+.34*sin(502.*u+4.*y);
    float white=.39+.089*wisps+.13*ribbon+.127*sin(y*18.+ribbon)+.32*pow(f,4.);
    white+=.057*sin(716.*u+142.*y)+.042*cos(318.*u-257.*y);
    vec3 shade=mix(vec3(.068,.29,.48),vec3(1.,1.,1.),clamp(white,.09,.94));
    float side=smoothstep(.0,.125,min(u,1.-u));
    gl_FragColor=vec4(shade*mix(vec3(1.),vec3(.56,.39,.7),dusk),side*(.69+.17*wisps+.12*ribbon));
   }`,
  })
  const mistMap = texture(128, (c) => {
    let g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, '#ffffffdb')
    g.addColorStop(0.48, '#e5faff8c')
    g.addColorStop(1, '#cbf4ff00')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
  const mist = new T.MeshLambertMaterial({
    map: mistMap,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
    side: T.DoubleSide,
    emissive: 0x4a5666,
  })
  const spray = []
  // The eastern streams all share the same shader, timing and draw call.
  const distantSheets = []
  function falls(x, z, a, h, w, source = 0, end = -1.13, lip = true) {
    const { p } = frame(x, source, z, a)
    const geometry = new T.PlaneGeometry(1, 1, x > 88 ? 6 : 12, x > 88 ? 10 : 24),
      v = geometry.attributes.position
    for (let i = 0; i < v.count; i++) {
      let u = v.getX(i),
        f = 0.5 - v.getY(i)
      v.setXYZ(
        i,
        ...p(
          u * w * (1 + 0.18 * f),
          h - (source + h - end) * f * f,
          0.25 + f * h * 0.24 + 0.24 * sin(u * 19) + 0.36 * u * u,
        ),
      )
    }
    const sheet = new T.Mesh(geometry, waterPaint)
    sheet.renderOrder = 2
    if (x > 88) distantSheets.push(geometry)
    else scene.add(sheet)
    if (lip)
      for (let j = 0; j < 9; j++) {
        const q = p(((j - 4) * w) / 9, h - 1.77, -1.3)
        rock(...q, 2.47, 0.85, pi * 0.79 * j)
        if (j % 4 === 0) cluster('grove', q[0], q[1] + 2.2, q[2], 4.22, 3.84, a, 0.43)
      }
    for (let j = 0; j < (lip ? 14 : 4); j++) {
      const [x0, y0, z0] = p((rand() - 0.5) * w, end - source, h * 0.24 + rand())
      spray.push({ x: x0, y: y0, z: z0, s: w * (0.32 + rand() * 0.36), seed: rand() * 19 })
    }
  }
  function inlet(x, z, a, h, r) {
    const { p } = frame(x, 0, z, a)
    hill(...p(0, -6, -r * 0.83), r, h + 5, r)
    for (let s of signs) {
      for (let j = 0; j < 6; j++) {
        const size = 2.56 + rand() * 2.64
        let [u, v, q] = p(s * (r * 0.41 + rand() * 2.5), -1 + (h * j) / 6, 1.36 - j * 0.46)
        rock(u, v, q, size, 1.59, rand() * pi)
        for (let k = 0; k < 3; k++) {
          let loc = p(s * (r * 0.41 + rand() * 1.54), v + size * 0.37 + k * 0.58, 3.76 - j * 0.37)
          cluster(j % 3 === 2 ? 'rose' : 'grove', ...loc, 3.71, 3.31, a + k * 0.55, 0.28 * k)
        }
        if (j % 2 === 0) crown(u, v + size * 1.26, q, 1.52, j === 4, false)
      }
    }
    falls(x, z, a, h, r * 0.77)
    flush()
  }
  inlet(64, 3, -0.68, 14.32, 12.51)
  inlet(-72, 18, 1.02, 19.67, 15.35)
  inlet(87, 64, -1.85, 19.27, 15.33)
  inlet(-64, 80, 2.19, 17.18, 15.33)

  // The seven arches and the keeper's island.
  const road = causeway(27, 6.4),
    axis = frame(27, 0, 6.4, road.a),
    along = axis.p
  const clear = 34.75,
    span = clear / 7,
    pier = 0.68
  function stoneArch(x, base, half, rise, thickness, out, depth, p = along) {
    function edge(j, inner, z) {
      const angle = (pi * j) / 16
      const w = inner ? half : half + thickness
      return p(x - w * cos(angle), base + (inner ? rise : rise + thickness) * sin(angle), z)
    }
    for (let j = 0; j < 16; j++) {
      let a = edge(j, true, out),
        b = edge(j + 1, true, out),
        c = edge(j + 1, false, out),
        d = edge(j, false, out)
      let k = j === 7 || j === 8
      face(14, k ? 0xe5bc83 : pick([chalk, 0xe8cfa5, 0xf2dbb9, 0xfff1ce]), a, b, c, d, [0.67, 0.73, 1, 0.97])
      face(14, 0xa57d53, a, edge(j, true, out - depth), edge(j + 1, true, out - depth), b)
      face(14, 0xccaa80, b, edge(j + 1, true, out - depth), edge(j + 1, false, out - depth), c)
      face(14, chalk, d, c, edge(j + 1, false, out - depth), edge(j, false, out - depth))
    }
  }
  for (let i = 0; i < 7; i++) {
    const start = i * span,
      end = start + span,
      x = start + span / 2
    const y = road.deck(x),
      h = Math.min(road.deck(start), road.deck(end))
    const P = (u, v, k) => along(u, road.deck(u) + v, k)
    // Build the spandrels up to the sloped coping without filling the arch void.
    for (let s of signs) {
      let radius = (span - pier) / 2,
        rise = h + 0.26
      for (let j = 0; j < 16; j++) {
        let a = (pi * j) / 16,
          b = (pi * (j + 1)) / 16
        let u = x - radius * cos(a),
          v = x - radius * cos(b)
        face(
          14,
          0xe6c79e,
          along(u, -0.94 + rise * sin(a), s * 1.79),
          along(v, -0.94 + rise * sin(b), s * 1.79),
          P(v, -0.15, s * 1.79),
          P(u, -0.15, s * 1.79),
          [0.66, 0.69, 1, 1],
        )
      }
      stoneArch(x, -0.94, radius, rise, 0.268, 1.98 * s, 2 * s)
      const k = 1.86 * s
      for (let j = 0; j < 8; j++) {
        const u = start + (j * span) / 8,
          v = u + span / 8
        face(1, 0xffefd7, P(u, -0.3, k), P(v, -0.3, k), P(v, -0.09, k), P(u, -0.09, k))
        axis.block(chalk, (u + v) * 0.5, road.deck((u + v) * 0.5) - 0.104, k, span / 8 + 0.007, 0.172, 0.41)
        axis.block(navy, u, road.deck(u) + 0.45, k, 0.079, 0.92, 0.078)
        if (i > 0 && j === 2) {
          let t = u + 0.22
          cluster(i % 3 ? 'pink' : 'lemon', ...P(t, 0.36, k + 0.17 * s), 2.08, 1.72, road.a, 0.1)
          axis.block(0xae6441, t, road.deck(t) + 0.17, k + 0.198 * s, 1.45, 0.31, 0.36)
        }
      }
      for (let dy of [0.087, 0.71, 0.94])
        rod(P(start, dy, k), P(end, dy, k), dy === 0.94 ? 0.057 : 0.043, dy === 0.94 ? honey : navy)
      swags(P(start, 2.32, k), P(end, 2.32, k), 0.53, 12, true)
    }
    for (let j = 0; j < 4; j++) {
      let u = start + (span * j) / 4,
        v = u + span / 4
      face(1, 0xffebce, P(u, 0, 1.86), P(v, 0, 1.86), P(v, 0, -1.86), P(u, 0, -1.86))
      face(14, 0xc4a687, P(u, -0.16, 1.86), P(v, -0.16, 1.86), P(v, -0.16, -1.86), P(u, -0.16, -1.86))
    }
  }
  for (let j = 0; j <= 7; j++) {
    let x = j * span,
      y = road.deck(x)
    axis.block(0xb69673, x, (y - 2.14) / 2, 0, pier + 0.086, y + 2.14, 3.98)
    for (let s of signs) {
      let z = s * 1.87
      axis.block(chalk, x, (y - 1.5) / 2, z, 0.73, y + 1.55, 0.77)
      for (let yy of [-0.92, y - 0.36, y + 0.067]) axis.block(0xdbb07d, x, yy, z, 0.92, 0.19, 0.91)
      cyl(...along(x, y + 0.58, z), 0.244, 1.07, chalk)
      cyl(...along(x, y + 1.05, z), 0.329, 0.165, honey)
      cyl(...along(x, y + 1.77, z), 0.071, 1.4, navy)
      cyl(...along(x, y + 2.61, z), 0.203, 0.53, 0xffdc8e)
      for (let dy of [2.32, 2.91]) cyl(...along(x, y + dy, z), 0.277, 0.104, navy)
      for (let k = 0; k < 4; k++)
        cyl(...along(x + cos((k * pi) / 2) * 0.2, y + 2.61, z + sin((k * pi) / 2) * 0.2), 0.021, 0.55, navy)
      obj(cone, teal, ...along(x, y + 3.08, z), 0.353, 0.321, 0.353)
      ball(honey, ...along(x, y + 3.29, z), 0.057, 0.106, 0.057)
      rim(...along(x, y - 0.66, z + s * 0.401), 0.217, 0.04, navy, 0, road.a)
    }
  }
  const light = (a, y, r) => [64 + r * sin(a), y, 30 + r * cos(a)]
  function drum(y, h, r, R, id, tint, n = 48) {
    for (let k = 0; k < n; k++) {
      let a = (k * 2 * pi) / n,
        b = a + (2 * pi) / n
      face(id, tint, light(a, y, r), light(b, y, r), light(b, y + h, R), light(a, y + h, R), [0.83, 0.81, 1, 1])
    }
  }
  cyl(64, 0.12, 30, 9.8, 2.92, 0xd3b899)
  cyl(64, 1.544, 30, 9.53, 0.111, 0xf3dfc3)
  drum(-1.65, 3.14, 9.97, 9.79, 2, chalk, 32)
  for (let k = 0; k < 62; k++) {
    let a = (k * pi) / 31
    if (a > 3.8 && a < 4.47) continue
    const v = rand(),
      r = 9.87 + v
    let [u, y, w] = light(a, 0, r)
    leaf(
      pick([0x95755c, 0xe1cdb2, 0xb6a39a, 0x9a8a82]),
      u,
      -0.8,
      w,
      1.1 + v,
      1.26 + 2 * rand(),
      1.91,
      0.1,
      a,
      v * 0.4,
    )
    leaf(0x608544, ...light(a, 1.32, 9.47), 1.16, 0.72, 1.27, 0, a)
    cluster(k % 3 ? 'lemon' : 'pink', ...light(a, 1.98, 9.51), 3.17, 2.65, a, rand() - 0.5)
    if (k % 3 === 0) cluster('pink', ...light(a, 2.18, 9.51), 2.46, 2.43, a + 1.5, 0)
    if (k % 4 === 0) leaf(0xc6aa8d, ...light(a, -1.08, r + 2), 1.72, 0.86, 1.45, 0, a)
  }
  // Limewashed cylindrical tower. Windows follow the taper and the bronze bands.
  const stoneWhite = 0xfff4e2
  const towerRadius = (t) => 4.96 - (t - 1.58) * 0.106
  for (let j = 0; j < 3; j++) {
    const y = 1.57 + j * 7.24
    const r = towerRadius(y),
      r1 = towerRadius(y + 7.24)
    for (let k = 0; k < 32; k++) {
      let a = (k * pi) / 16,
        b = a + pi / 16
      const pc = (angle, h) => light(angle, y + h, towerRadius(y + h))
      const tint = pick([0xfff6e7, 0xfff4e4, 0xfff5e1])
      face(0, tint, pc(a, 0), pc(b, 0), pc(b, 7.24), pc(a, 7.24), [0.87, 0.87, 1, 1])
      if (k % 4 === 0) {
        let f = a + pi / 32
        const door = !j && k === 20
        let h = door ? 0 : 1.64,
          H = door ? 4.04 : 3.61
        let left = f - (door ? 0.26 : 0.219),
          right = f + (door ? 0.26 : 0.219)
        function pane(u, v) {
          return light(u, y + v, towerRadius(y + v) + 0.18)
        }
        face(door ? 9 : 5, stoneWhite, pane(left, h), pane(right, h), pane(right, h + H), pane(left, h + H))
        for (let dy of [h, h + H])
          box(
            0xe4c69d,
            ...light(f, y + dy, towerRadius(y + dy) + 0.13),
            (door ? 0.58 : 0.49) * towerRadius(y),
            0.17,
            0.41,
            0,
            f,
          )
      }
    }
    const crown = y + 7.24
    const shelf = r1 + 0.94
    for (let [dy, rad, h, c] of [
      [-0.64, r1 + 0.22, 0.194, honey],
      [-0.33, r1 + 0.47, 0.28, navy],
      [-0.11, shelf, 0.29, 0xe5b26c],
      [0.05, shelf + 0.03, 0.12, navy],
    ]) {
      cyl(64, crown + dy, 30, rad, h, c)
    }
    for (let k = 0; k < 40; k++) {
      const a = (k * pi) / 20
      cyl(...light(a, crown + 0.61, shelf - 0.082), 0.039, 1.06, navy)
      if (k % 2 === 0) rod(light(a, crown - 1.18, r1 + 0.04), light(a, crown - 0.19, shelf - 0.058), 0.087, navy)
      if (k % 5 === 0) ball(honey, ...light(a, crown + 1.26, shelf - 0.082), 0.101, 0.118, 0.101)
    }
    for (let dy of [0.34, 0.76, 1.14])
      rim(64, crown + dy, 30, shelf - 0.082, 0.054, dy === 1.14 ? honey : navy, pi / 2)
  }
  for (let i = 0; i < 3; i++) cyl(64, 1.73 + i * 0.25, 30, 5.26 - i * 0.092, 0.249, i === 1 ? navy : 0xe8c391)
  cyl(64, 23.84, 30, 2.39, 0.76, navy)
  cyl(64, 25.82, 30, 1.86, 3.24, 0xffcd6b)
  for (let i = 0; i < 16; i++) {
    let a = (i * pi) / 8
    cyl(...light(a, 25.82, 2.14), 0.078, 3.29, navy)
    rod(light(a, 27.58, 2.79), light(a, 29.26, 0.49), 0.08, honey)
  }
  for (let y of [24.29, 25.41, 26.31, 27.39]) rim(64, y, 30, 2.16, 0.079, navy, pi / 2)
  cyl(64, 27.48, 30, 2.92, 0.31, navy)
  drum(27.66, 1.68, 2.82, 0.43, 14, teal, 32)
  cyl(64, 29.4, 30, 0.48, 0.37, honey)
  cyl(64, 30.55, 30, 0.068, 2.16, navy)
  ball(honey, 64, 31.65, 30, 0.117, 0.181, 0.117)
  for (let j = 0; j < 8; j++) {
    let pt = (k, h) => [64 + 0.26 * sin(0.99 * k), 31.52 - h - 0.05 * k, 30 + 0.36 * k]
    face(14, j === 2 ? chalk : 0xd94834, pt(j, 0.98), pt(j + 1, 0.98), pt(j + 1, 0), pt(j, 0))
  }

  flush()

  // Porcelain plaques and glass chimes on the quay. The signs are readable from both sides.
  function enamel(x, y, z, w, h, label, sub, yaw, light = false) {
    const map = texture(512, (c) => {
      c.fillStyle = light ? '#ffecc6' : '#103958'
      c.fillRect(0, 0, 512, 512)
      c.strokeStyle = light ? '#1b5281' : '#f5c479'
      for (let k of [6, 14]) {
        c.lineWidth = k === 6 ? 5 : 1.5
        c.strokeRect(k, k * 1.65, 512 - 2 * k, 512 - k * 3.3)
      }
      c.save()
      c.scale(1, w / h)
      c.translate(256, (256 * h) / w)
      c.fillStyle = light ? '#174f79' : '#ffedc4'
      c.textAlign = 'center'
      c.font = 'bold 54px Georgia'
      c.fillText(label, 0, 5, 439)
      c.fillStyle = light ? '#ad6234' : '#eab969'
      c.font = 'italic 29px Georgia'
      c.fillText(sub, 0, 45, 341)
      for (let s of signs) {
        c.beginPath()
        c.moveTo(s * 129, 34)
        c.lineTo(s * 171, 33)
        c.lineTo(s * 185, 26)
        c.lineTo(s * 198, 33)
        c.lineTo(s * 185, 40)
        c.lineTo(s * 171, 35)
        c.fill()
      }
      c.restore()
    })
    const plane = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshLambertMaterial({ map, emissive: 0x251711 }))
    plane.position.set(x, y, z)
    plane.rotation.y = yaw
    scene.add(plane)
  }
  const indigo = 0x204c77
  function chime(x, y, z, s) {
    cyl(x, y - 0.146 * s, z, 0.009 * s, 0.31 * s, navy)
    cyl(x, y - 0.32 * s, z, 0.057 * s, 0.039 * s, honey)
    ball(0xffde91, x, y - 0.476 * s, z, 0.126 * s, 0.147 * s, 0.126 * s)
    for (let k = 0; k < 6; k++)
      cyl(
        x + 0.119 * s * cos((pi * k) / 3),
        y - 0.48 * s,
        z + 0.119 * s * sin((pi * k) / 3),
        0.008 * s,
        0.23 * s,
        honey,
      )
    rim(x, y - 0.598 * s, z, 0.139 * s, 0.013 * s, teal, pi / 2)
    cyl(x, y - 0.662 * s, z, 0.01 * s, 0.15 * s, rope)
    box(indigo, x, y - 0.9 * s, z + 0.04 * s, 0.155 * s, 0.42 * s, 0.021, 0.19, 0.42, 0)
    for (let i of [-1, 1]) {
      box(honey, x + 0.011 * i * s, y - 0.9 * s, z + 0.057 * s, 0.072 * s, 0.086 * s, 0.012, 0.19, 0.42, 0.77)
      box(chalk, x, y - 1.067 * s, z + 0.09 * s, 0.155 * s, 0.017 * s, 0.016, 0.19, 0.42, 0)
    }
  }
  function curl(x, y, z, side, r, c) {
    const p = (t) => [
      x + side * r * (1 - 0.63 * t) * cos(t * pi * 2.24),
      y + r * (1 - 0.63 * t) * sin(t * pi * 2.24),
      z,
    ]
    for (let i = 0; i < 14; i++) rod(p(i / 14), p((i + 1) / 14), 0.026, c)
    ball(honey, ...p(1), 0.052, 0.052, 0.052)
  }
  // Narrow maritime gantry, clear of the central walkway and the view of the gate.
  for (let s of signs) {
    let x = s * 1.91
    box(oak, x, 2.31, 10.08, 0.21, 4.64, 0.245)
    for (let k of [0.27, 0.94, 2.59, 3.86, 4.38, 4.62]) {
      box(k > 4 ? honey : navy, x, k, 10.08, 0.254, 0.096, 0.301)
      for (let t of signs) ball(honey, x, k, 10.08 + 0.16 * t, 0.034, 0.032, 0.031)
    }
    box(cedar, x, 4.69, 10.08, 0.374, 0.121, 0.39)
    obj(cone, indigo, x, 4.92, 10.08, 0.276, 0.41, 0.276)
    ball(honey, x, 5.16, 10.08, 0.067, 0.081, 0.067)
    for (let z of [9.94, 10.22]) {
      for (let i = 0; i < 10; i++) {
        const arc = (j) => [s * (0.536 + 1.315 * cos((j * pi) / 20)), 2.63 + 1.669 * sin((j * pi) / 20), z]
        rod(arc(i), arc(i + 1), 0.045, navy)
      }
      curl(s * 1.498, 3.983, z, s, 0.301, honey)
    }
    chime(1.49 * s, 3.52, 10.07, 0.74)
    chime(2.483 * s, 4.41, 10.07, 1)
    rod([s * 1.87, 3.64, 10.08], [s * 2.49, 4.39, 10.08], 0.048, navy)
    box(0xbd7945, s * 0.975, 4.169, 10.07, 0.042, 0.476, 0.049)
    for (let z of [9.984, 10.18]) for (let y of [3.64, 4.11]) ball(honey, s * 1.129, y, z, 0.034, 0.034, 0.024)
  }
  box(0x79442c, 0, 4.487, 10.08, 5.43, 0.201, 0.218)
  box(honey, 0, 4.56, 10.08, 5.57, 0.043, 0.234)
  box(navy, 0, 3.921, 10.08, 2.42, 0.665, 0.155)
  enamel(0, 3.92, 10.171, 2.38, 0.632, 'WHITECAT', 'Port  041', 0)
  enamel(0, 3.92, 9.989, 2.38, 0.632, 'EVERSUMMER', 'Quay  01', pi)

  for (let x of [-1.91, 1.91]) {
    const s = Math.sign(x)
    for (let k = 0; k < 14; k++) {
      const z = 10.08 + 0.21 * sin(k * 1.3),
        u = x + 0.14 * s * cos(k * 1.65)
      cluster(k % 4 ? 'pink' : 'lemon', u, 4.77 - 0.11 * k, z, 0.81, 0.65, 0.73 * k, 0.3)
    }
  }
  // Trap stacks, brass swivels and a draped net on the open sides of the landing.
  function lobsterPot(x, y, z, angle) {
    const { p, block } = frame(x, y, z, angle)
    const hoop = (i, k) => p(0.486 * cos((i * pi) / 12), 0.07 + 0.518 * sin((i * pi) / 12), k * 0.137)
    block(oak, 0, 0.047, 0, 1.01, 0.094, 1.154)
    for (let j = -4; j <= 4; j++) {
      for (let i = 0; i < 12; i++) rod(hoop(i, j), hoop(i + 1, j), j % 4 ? 0.012 : 0.026, j % 4 ? rope : cedar)
    }
    for (let j = 0; j <= 12; j++) rod(hoop(j, -4), hoop(j, 4), j % 4 ? 0.014 : 0.024, oak)
    for (let k of signs) {
      rim(...p(0, 0.216, 0.555 * k), 0.139, 0.014, rope, 0, angle)
      for (let i = 1; i < 12; i++) {
        rod(
          hoop(i, 4 * k),
          p(0.137 * cos((i * pi) / 12), 0.214 + 0.136 * sin((i * pi) / 12), 0.559 * k),
          0.009,
          rope,
        )
      }
    }
  }
  lobsterPot(5.58, 0.05, 22.98, 0.23)
  lobsterPot(5.58, 0.684, 22.98, 0.04)
  lobsterPot(-4.81, 0.05, 25.823, -0.39)
  const netFrame = frame(-6.71, 0.071, 24.4, pi / 2)
  for (let s of signs) {
    const z = 24.4 + s * 1.84
    cyl(-6.71, 1.31, z, 0.059, 2.69, oak)
    for (let i = 0; i < 4; i++) cyl(-6.71, 2.38 + i * 0.052, z, 0.076, 0.048, i % 2 ? navy : rope)
  }
  const net = (j, i) => {
    let u = j / 20,
      v = i / 10
    return netFrame.p(
      (u - 0.5) * (3.66 - 0.33 * v),
      2.39 - 1.62 * v - 0.31 * sin(pi * u) + 0.11 * v * sin(9 * u),
      0.047 * sin(u * 8 + v * 3) - 0.08 * v,
    )
  }
  rod(net(0, 0), net(20, 0), 0.036, rope)
  for (let j = 0; j <= 20; j++) {
    if (j % 2 === 0) ball(j % 4 ? chalk : red, ...net(j, 0), 0.068, 0.087, 0.068)
    for (let i = 0; i <= 10; i++) {
      if (i < 10) rod(net(j, i), net(j, i + 1), 0.0085, 0x855e38)
      if (j < 20) rod(net(j, i), net(j + 1, i), i === 0 ? 0.021 : 0.008, rope)
    }
  }
  // Bronze brackets and looped lines on each of the lamp posts.
  for (let x of [-21, -13, -6, 3, 12, 21]) {
    for (let s of signs) curl(x + s * 0.231, 2.69, 9.655, s, 0.19, navy)
    chime(x - 0.393, 2.86, 9.64, 0.63)
    for (let y of [0.81, 1.11, 2.79]) cyl(x, y, 9.64, 0.112, 0.038, honey)
  }
  for (let x of [-1.86, 1.86]) {
    for (let z of [13, 22]) {
      for (let s of signs) cyl(x, 2.98 + 0.15 * s, z, 0.183, 0.046, honey)
      for (let j = 0; j < 12; j++) {
        const a = (j * pi) / 6
        rod(
          [x + 0.26 * sin(a), 3.59, z + 0.26 * cos(a)],
          [x + 0.029 * sin(a), 3.995, z + 0.029 * cos(a)],
          0.012,
          honey,
        )
      }
    }
  }

  // The channel to the inner sea passes beneath the copper footbridge.
  function crossing(x, z, width, y, a) {
    const { p, block } = frame(x, y, z, a)
    for (let s of signs) {
      const u = s * width * 0.397
      block(0xd6ba97, u, -(y + 2) * 0.5, 0, 2.18, y + 2, 5.91)
      for (let v of [-1.9, 1.9]) {
        cyl(...p(u, 3.89, v), 0.37, 8.49, navy)
        for (let t of [-0.47, 0.08, 1.26, 6.71, 8.06]) cyl(...p(u, t, v), 0.586, 0.279, honey)
        obj(cone, teal, ...p(u, 8.85, v), 0.693, 1.42, 0.693)
        ball(honey, ...p(u, 9.62, v), 0.149, 0.235, 0.149)
        for (let k = 0; k < 4; k++) {
          let v0 = k * 0.25,
            v1 = (k + 1) * 0.25
          const anchor = (f) => p((width * 0.48 - 0.083 * width * f) * s, 1.04 + 6.97 * f * f, v)
          rod(anchor(v0), anchor(v1), 0.078, honey)
        }
      }
      for (let t of [0.11, -1.29, 7.41]) block(t > 0 ? navy : chalk, u, t, 0, 2.61, 0.55, 6.68)
      for (let j = 0; j < 3; j++) {
        cluster(j ? 'grove' : 'rose', ...p(u - 1.62 + 1.31 * j, 0.18, -3.17), 3.42, 2.58, a, j * 0.1)
      }
    }
    block(0x985037, 0, -0.046, 0, width, 0.59, 4.21)
    const steps = 40
    for (let s of signs) {
      const k = s * 1.91
      const arc = (j, dy) =>
        p(width * 0.397 * cos((pi * j) / steps), -y - 1 + (y - 0.28) * sin((pi * j) / steps) + dy, k)
      const cable = (j) => p((j / steps - 0.5) * width * 0.794, 2.44 + 5.63 * ((j / steps) * 2 - 1) ** 2, k)
      for (let i = 0; i < steps; i++) {
        let x = (i / steps - 0.5) * width * 0.794,
          h = 2.44 + 5.63 * ((i / steps) * 2 - 1) ** 2
        rod(arc(i, 0), arc(i + 1, 0), 0.54, navy)
        rod(arc(i, -0.7), arc(i + 1, -0.7), 0.118, honey)
        if (i % 2 === 0) rod(arc(i, 0), p(width * 0.397 * cos((pi * i) / steps), -0.13, k), 0.103, 0x994f35)
        rod(cable(i), cable(i + 1), 0.111, 0xe3a45a)
        if (i % 2 === 0) {
          cyl(...p(x, h / 2, k), 0.037, h, navy)
          ball(honey, ...p(x, h, k), 0.157, 0.157, 0.157)
        }
        block(navy, x, 0.74, k, 0.047, 1.12, 0.057)
      }
      for (let v of [-0.38, 0.16, 1.29]) block(v < 0 ? navy : honey, 0, v, k, width, 0.129, 0.136)
      for (let i = 0; i < 13; i++) {
        const u = (i - 6) * width * 0.059
        cyl(...p(u, 1.64, k), 0.102, 0.299, 0xffdc8e)
        obj(cone, navy, ...p(u, 1.875, k), 0.235, 0.238, 0.235)
      }
    }
  }
  // Link two headlands behind the moorings. The large central span is clear of sails.
  crossing(31, 79, 31, 9.43, -0.08)
  crossing(-64, 54, 44, 10.6, -0.97)
  // Moorland stone stairs and landings make the rear elevations continuous.
  function stair(x, z, y, rise, len, w) {
    const n = Math.ceil(rise / 0.192),
      t = len / n
    for (let i = 0; i < n; i++) {
      const u = z - t * (i + 0.5),
        h = (rise * (i + 1)) / n
      box(i % 2 ? 0xf3ce99 : 0xf3d8ae, x, y + h * 0.5 - 0.049, u, w, h + 0.099, t + 0.014)
      if (i % 4 === 0)
        for (let s of signs) {
          let x0 = x + s * w * 0.49
          cyl(x0, y + h + 0.4, u, 0.045, 0.814, navy)
          ball(honey, x0, y + h + 0.81, u, 0.089, 0.097, 0.089)
          if (i + 4 < n) rod([x0, y + h + 0.8, u], [x0, y + h + 0.8 + (4 * rise) / n, u - t * 4], 0.039, navy)
        }
    }
    for (let s of signs) {
      for (let k = 0; k < 6; k++) {
        const u = z - (len * (k + 0.5)) / 6,
          h = y + (rise * (k + 0.5)) / 6
        cluster(k % 3 ? 'grove' : 'pink', x + s * (w / 2 + 0.37), h + 0.49, u, 2.36, 1.98, k, 0)
      }
    }
  }
  stair(-1.36, -13.46, 0, 5.2, 9.56, 2.24)
  stair(1.27, -24.51, 5.2, 5.2, 9.45, 2.21)
  for (let [i, z, h] of [
    [0, -22.83, 5.2],
    [1, -33.83, 10.4],
    [2, -44.83, 15.2],
  ]) {
    for (let x = -37; x < 39; x += 5) {
      if (abs(x) < 4 && i < 2) continue
      const w = 1.68
      stoneArch(x, h - 2.85, w, 1.94, 0.211, 0.01, 0.15, (u, v, d) => [u, v, z + d + 0.21])
      const f = frame(x, 0, z + 0.084)
      f.panel(5, 0xa17f64, 0, h - 4.94, 0, 3.63, 4.21)
      for (let s of signs) f.block(chalk, s * 1.781, h - 3.846, 0.04, 0.265, 2.32, 0.26)
      f.block(chalk, 0, h + 0.22, 0, 4.98, 0.47, 0.38)
      if ((x + 37) % 10 === 0) cluster('pink', x, h - 0.096, z + 0.25, 4.21, 2.61, 0.14, 0)
    }
  }
  for (let k = 0; k < 24; k++) {
    const x = -34.5 + k * 3
    if (abs(x) > 0.92) {
      box(0xe3d5b5, x, 0.003, -10.76, 2.967, 0.025, 1.96)
      box(indigo, x, 0.026, -10.12, 2.947, 0.024, 0.16)
    }
  }
  flush()

  // The spring hamlet's overshot wheel. Its axle is shared with the mill.
  const mill = frame(55.5, 0, 4.66, -0.49)
  const wheelRoot = new T.Group()
  wheelRoot.position.set(...mill.p(0, 2.61, 1.44))
  wheelRoot.rotation.y = -0.49
  scene.add(wheelRoot)
  const wheel = new T.Group()
  wheelRoot.add(wheel)
  const woodMat = new T.MeshLambertMaterial({ color: 0x914421 }),
    bronzework = new T.MeshLambertMaterial({ color: honey })
  const boards = new T.InstancedMesh(new T.BoxGeometry(), woodMat, 62)
  const bolts = new T.InstancedMesh(new T.SphereGeometry(0.078, 7, 5), bronzework, 36)
  const part = new T.Object3D()
  let index = 0
  for (let k = 0; k < 18; k++) {
    let a = (k * pi) / 9
    for (let s of signs) {
      part.position.set(3.56 * cos(a), 3.56 * sin(a), s * 0.69)
      part.scale.set(1, 1, 1)
      part.updateMatrix()
      bolts.setMatrixAt(2 * k + (s + 1) / 2, part.matrix)
      part.position.set(1.79 * cos(a), 1.79 * sin(a), s * 0.55)
      part.scale.set(3.34, 0.184, 0.192)
      part.rotation.z = a
      part.updateMatrix()
      boards.setMatrixAt(index++, part.matrix)
    }
    part.position.set(3.81 * cos(a), 3.81 * sin(a), 0)
    part.scale.set(0.764, 0.13, 1.67)
    part.rotation.z = a - 0.13
    part.updateMatrix()
    boards.setMatrixAt(index++, part.matrix)
  }
  for (let i = 0; i < 8; i++) {
    part.position.set(0, 0, 0)
    part.scale.set(1, 0.96, 1.53)
    part.rotation.z = (i * pi) / 16
    part.updateMatrix()
    boards.setMatrixAt(index++, part.matrix)
  }
  wheel.add(boards, bolts)
  for (let s of signs)
    for (let radius of [1.46, 3.47, 3.79]) {
      const hoop = new T.Mesh(
        new T.TorusGeometry(radius, radius === 3.47 ? 0.156 : 0.084, 6, 48),
        radius === 3.47 ? woodMat : bronzework,
      )
      hoop.position.z = s * 0.562
      wheel.add(hoop)
    }
  const millY = 1.7
  mill.block(0xdfc4a7, -2, -0.01, -3.3, 10.52, 3.42, 7.38)
  mill.panel(2, 0xddc4ae, -2, -1.82, 0.41, 10.52, 3.54)
  house(...mill.p(-2.25, millY, -3.68), 8.34, 5.36, 2, -0.49, true)
  for (let s of signs) {
    rod(mill.p(0, 2.61, 1.43), mill.p(0, 2.61, 1.43 + 1.8 * s), 0.334, navy)
    rod(mill.p(1.37 * s, -1.3, 2.73), mill.p(0, 2.61, 2.73), 0.222, oak)
  }
  for (let u of [-6.95, -5.6, -4.11, 2.68])
    cluster('pink', ...mill.p(u, millY + 0.29, 0.36), 2.44, 2.15, -0.49, 0.23)
  mill.block(0xc3a176, 5.28, 6.87, 1.47, 6.86, 0.49, 1.26)
  for (let dx of [3.04, 6.77]) {
    for (let s of signs) {
      mill.block(oak, dx, 2.8, 1.47 + 0.51 * s, 0.198, 7.88, 0.2)
      for (let v of signs)
        rod(mill.p(dx, 5.48, 1.47 + 0.51 * s), mill.p(dx + 1.14 * v, 6.73, 1.47 + 0.51 * s), 0.087, oak)
    }
    for (let dz of [1.98, 0.96]) cluster('grove', ...mill.p(dx, 6.66, dz), 1.88, 1.52, -0.49, 0.11)
  }
  mill.block(0x6cccc4, 5.28, 7.148, 1.47, 6.86, 0.066, 0.99)
  for (let k of signs) mill.block(0x815535, 5.28, 7.21, 1.47 + 0.582 * k, 6.86, 0.54, 0.11)
  const [mx, my, mz] = mill.p(2.03, 0, 1.38)
  falls(mx, mz, -0.49 - pi / 2, 2.37, 1.16, 4.84, 4.01, false)

  // Glazed wave border around the mosaic and along the waterfront.
  const waveTile = texture(512, (c) => {
    c.fillStyle = '#fcecc9'
    c.fillRect(0, 0, 512, 512)
    for (let y of [6, 35, 471, 496]) {
      c.fillStyle = '#195786'
      c.fillRect(0, y, 512, 12)
      c.fillStyle = '#ca8b43'
      c.fillRect(0, y - 6, 512, 5)
    }
    for (let k = -1; k <= 2; k++) {
      c.save()
      c.translate(256 * k, 232)
      c.scale(1, 1.72)
      c.fillStyle = k % 2 ? '#21768b' : '#1d5286'
      c.beginPath()
      c.moveTo(-128, 57)
      c.bezierCurveTo(-51, 41, -42, -109, 45, -77)
      c.bezierCurveTo(85, -66, 86, -28, 54, -21)
      c.bezierCurveTo(79, -69, -23, -46, 12, 19)
      c.bezierCurveTo(28, 56, 84, 72, 154, 40)
      c.bezierCurveTo(34, 119, -30, 45, -55, 33)
      c.closePath()
      c.fill()
      c.fillStyle = '#cc923e'
      c.beginPath()
      c.arc(42, -1, 10, 0, 2 * pi)
      c.fill()
      c.restore()
    }
    for (let i = 0; i < 512; i += 16) {
      c.fillStyle = '#351f181f'
      c.fillRect(i, 0, 1, 512)
      c.fillRect(0, i, 512, 1)
      c.fillStyle = '#fffffc6e'
      c.fillRect(i + 1, 0, 1, 512)
      c.fillRect(0, i + 1, 512, 1)
    }
  })
  waveTile.repeat.set(40, 1)
  const tileMat = new T.MeshLambertMaterial({ map: waveTile })
  const walk = new T.Mesh(new T.PlaneGeometry(66, 0.711), tileMat)
  walk.rotation.x = -pi / 2
  walk.position.set(-5, 0.024, 8.874)
  walk.receiveShadow = true
  scene.add(walk)
  const trimMap = waveTile.clone()
  trimMap.repeat.set(6, 1)
  for (let x of [-15, 17]) {
    const mat = new T.MeshLambertMaterial({ map: trimMap })
    const o = new T.Mesh(new T.PlaneGeometry(13, 0.37), mat)
    o.rotation.x = -pi / 2
    o.position.set(x, 0.022, x < 0 ? -1.186 : 4.19)
    o.receiveShadow = true
    scene.add(o)
  }
  // Handrails, ceramic thresholds and tiled cornices at the cafe's return walls.
  for (let s of signs) {
    const a = (s * pi) / 2,
      x = -15 + 6.52 * s
    const { p, block, panel } = frame(x, 0, -6.5, a)
    panel(0, 0xffecda, 0, 4.15, 0, 6.98, 3.39)
    for (let i = -1; i <= 1; i++) {
      const u = i * 2.09
      panel(5, chalk, u, 4.91, 0.037, 1.21, 1.84)
      for (let t of signs) panel(10, indigo, u + t * 0.787, 4.92, 0.054, 0.364, 1.78)
      block(chalk, u, 4.86, 0.081, 1.77, 0.149, 0.33)
      block(oak, u, 4.99, 0.244, 1.18, 0.229, 0.31)
      cluster(i === 1 ? 'lemon' : 'pink', ...p(u, 5.27, 0.32), 1.88, 1.06, a, 0.05)
    }
  }
  for (let u of [-19.11, -15, -10.9]) {
    for (let j = 0; j < 8; j++) {
      const x = u + (j - 3.5) * 0.402
      box(0xb37847, x, 7.37, -2.53, 0.092, 0.144, 0.36)
      ball(honey, x, 7.364, -2.327, 0.046, 0.045, 0.044)
    }
    box(oak, u, 7.214, -2.51, 3.38, 0.112, 0.276)
  }
  // Fan lights in the market arcade and chimes beneath its iron canopy.
  for (let x of [9, 25])
    for (let s of signs) {
      const { p, block } = frame(x, 3.54, -3, pi / 2)
      const q = 0.13 * s
      for (let j = 0; j <= 16; j++) {
        const a = (j * pi) / 16
        const pt = (v, l) => p(l * cos(v), l * sin(v), q)
        if (j < 16) for (let l of [1.52, 3.832]) rod(pt(a, l), pt(a + pi / 16, l), 0.038, honey)
        if (j % 2 === 1) {
          rim(...pt(a, 4.133), 0.256, 0.025, honey, 0, pi / 2)
          ball(teal, ...pt(a, 4.133), 0.147, 0.147, 0.147)
        }
      }
    }
  for (let j = 0; j < 4; j++) {
    const x = 11 + 4 * j
    for (let s of signs) {
      const dx = x + s * 1.24
      chime(dx, 2.49, 3.29, 0.56)
    }
    for (let s of signs)
      for (let k = 0; k < 4; k++) {
        const z = 2.04 + 0.322 * k
        rod(
          [x + s * 1.986, 3.54 - (z - 1.54) * 0.407, z],
          [x + s * 1.986, 3.54 - (z - 1.54) * 0.407 - 0.14, z + 0.322],
          0.027,
          chalk,
        )
      }
  }
  // Edging and planters near the benches, leaving the actual walking path free.
  for (let x of [-23, -7, 6, 24]) {
    const u = x + (x < 0 ? 0.96 : -0.96)
    for (let y of [0.13, 0.57]) cyl(u, y, 8.61, 0.308, 0.089, 0x276697)
    cyl(u, 0.32, 8.61, 0.271, 0.47, chalk)
    for (let j = 0; j < 6; j++)
      cluster(j % 3 ? 'pink' : 'grove', u + 0.12 * sin(j), 0.726, 8.61 + 0.12 * cos(j), 0.846, 0.718, j, 0.27)
  }
  flush()

  // The sheltered side of the quay has planted seating alcoves and mooring cleats.
  for (let x of [-29.8, -18.38, -9.08, 8.35, 17.54]) {
    for (let sign of signs) {
      const dx = x + 0.78 * sign
      box(navy, dx, 0.29, 9.74, 0.083, 0.28, 0.27)
      box(navy, dx, 0.2, 9.74, 0.232, 0.071, 0.31)
    }
    box(0x1a4656, x, 0.57, 9.761, 2.17, 0.373, 0.47)
    for (let y of [0.43, 0.728]) {
      box(honey, x, y, 9.761, 2.23, 0.046, 0.498)
    }
    for (let k = 0; k < 7; k++) {
      const dx = x + 0.291 * (k - 3)
      box(oak, dx, 0.57, 9.752, 0.263, 0.23, 0.492)
      for (let s of signs) ball(honey, dx, 0.57, 9.756 + s * 0.25, 0.024, 0.024, 0.024)
      cluster(k % 3 ? 'pink' : 'grove', dx, 0.858, 9.701 + 0.12 * sin(2 * k), 1.064, 0.875, 2.371 * k, 0.081 * k)
      cluster('grove', dx, 0.71, 9.99, 0.85, 0.922, 0, k * 0.62)
      if (k % 2 === 1) cluster('pink', dx, 0.53, 10.11, 0.89, 0.72, 0.26, 0.39)
    }
  }
  // Two mooring dolphins with tied loops in the deeper water.
  for (let [x, z] of [
    [-10.44, 18.18],
    [10.21, 18.04],
  ]) {
    for (let k = 0; k < 3; k++) {
      const u = x + 0.139 * sin(k * 2.094),
        v = z + 0.139 * cos(k * 2.094)
      cyl(u, -0.89, v, 0.133, 2.94, oak)
      cyl(u, 0.539, v, 0.143, 0.172, teal)
      cyl(u, 0.65, v, 0.141, 0.088, chalk)
    }
    for (let k = 0; k < 5; k++) rim(x, 0.046 * k, z, 0.274, 0.031, rope, pi / 2)
  }
  // Foam stays at the base of each cascade, where the sheet meets the sea.
  const foamMap = texture(256, (c) => {
    const g = c.createRadialGradient(128, 128, 4, 128, 128, 126)
    g.addColorStop(0, '#ffffff')
    g.addColorStop(0.58, '#cbffffa6')
    g.addColorStop(1, '#c3fefe00')
    c.fillStyle = g
    c.fillRect(0, 0, 256, 256)
    for (let k = 0; k < 100; k++) {
      let a = k * 2.4,
        r = 65 + 35 * sin(k * 9.237),
        u = 128 + r * cos(a),
        v = 128 + r * sin(a)
      c.fillStyle = k % 3 ? '#e8ffffa8' : '#c8fff98a'
      c.beginPath()
      c.arc(u, v, 1 + 4 * abs(sin(k)), 0, 2 * pi)
      c.fill()
    }
  })
  const whitewater = new T.MeshLambertMaterial({
    map: foamMap,
    transparent: true,
    opacity: 0.812,
    depthWrite: false,
    emissive: 0x25474e,
  })
  for (let [x, z, a, h, w] of [
    [64, 3, -0.68, 14.32, 12.51],
    [-72, 18, 1.02, 19.67, 15.35],
    [87, 64, -1.85, 19.27, 15.33],
    [-64, 80, 2.19, 17.18, 15.33],
  ]) {
    const { p } = frame(x, 0, z, a)
    let o = new T.Mesh(new T.PlaneGeometry(w * 1.67, w * 0.49).rotateX(-pi / 2), whitewater)
    o.position.set(...p(0, -1.066, h * 0.241 + 1))
    o.rotation.y = a
    o.renderOrder = 2
    scene.add(o)
    for (let s of signs)
      for (let j = 0; j < 7; j++) {
        let u = s * (w * 0.52 + j * 0.72),
          v = 4.23 + 0.87 * sin(j)
        let [x0, y0, z0] = p(u, -1.12, v)
        rock(x0, y0, z0, 1.52 + 0.73 * cos(j), 0.78 + rand() * 0.56, j)
        if (j === 0 || j === 2 || j === 4) {
          for (let k = 0; k < 4; k++)
            cluster(
              k === 2 ? 'pink' : 'grove',
              x0 + 0.45 * sin(k),
              1.12 + 0.851 * j + 0.453 * k,
              z0 + 0.39 * cos(k),
              2.83,
              2.64,
              a + 0.69 * k,
              0.14,
            )
        }
      }
  }

  flush()
  // Far side of the eastern cove. The terraces share their contours with
  // the building foundations and the streams spilling from the long ledge.
  const beforeHeadland = seed
  seed = 6207
  const shelfEdge = (level, z) =>
    90 +
    7.7 * level +
    3.66 * sin(0.137 * z + 0.21 * level) +
    1.28 * cos(0.42 * z + 0.31 * level) +
    0.69 * sin(z * 0.95)
  const tiers = [-4.5, 5.8, 14.6, 23.5, 31.9]
  const heightAt = (n, z) => {
    const side = T.MathUtils.smoothstep(z, -22, -1) * (1 - T.MathUtils.smoothstep(z, 45, 66))
    const roll = 1.9 * sin(z * 0.132 + 0.41 * n) + 1.49 * cos(z * 0.214 + 0.13 * n) + 0.053 * n * n * sin(0.61 * z)
    return -4.5 + (tiers[n] + 4.5 + roll * n * 0.39) * side
  }
  for (let n = 0; n < 4; n++) {
    const contour = (z, j) => {
      const low = heightAt(n, z),
        high = heightAt(n + 1, z)
      const f = j / 7
      const wear = (0.43 * sin(z * 3.17 + 0.5 * j) + 0.41 * cos(j * 2.22 - z * 0.94)) * sin(pi * f)
      return [
        shelfEdge(n, z) + f * 2 + wear,
        low + (high - low) * f + sin(pi * f) * 0.62 * cos(0.7 * z + j * 0.68),
        z,
      ]
    }
    for (let i = 0; i < 74; i++) {
      const z = i * 1.19 - 22,
        next = z + 1.19
      const c = pick([0x80695b, 0xb09582, 0x8f847d, 0x997a66, 0xb9a593, 0xa5a49e])
      for (let j = 0; j < 7; j++) {
        const top = j === 6 || (j === 5 && sin(i * 0.71) > 0.426)
        const tint = top ? pick([0x6c9346, 0x476e36, 0x4e7e48]) : c
        face(
          top ? 15 : 11,
          tint,
          contour(z, j),
          contour(next, j),
          contour(next, j + 1),
          contour(z, j + 1),
          [0.59, 0.72, 1, 0.94],
        )
      }
      const rear = (u) => [shelfEdge(n + 1, u) + 0.6, heightAt(n + 1, u), u]
      face(15, 0x7c995a, contour(z, 7), contour(next, 7), rear(next), rear(z))
      if (i % 3 === 1) {
        const [x, y, w] = contour(z, 6)
        cluster('grove', x - 0.25, y + 0.66, w, 4.36, 3.48, -pi * 0.5, 0.13 * cos(i))
      }
      if (i % 2 === 0) {
        const [x, y, w] = contour(z, 1)
        rock(x - 0.035, y - 0.46, w, 1 + rand() * 1.27, 0.93, rand() * pi)
      }
    }
    for (let z = -18 + n * 0.8; z < 61; z += 4.41 + rand() * 1.45) {
      const high = heightAt(n + 1, z)
      if (high < 1.85 || z > 53 || z < -10) continue
      const x = shelfEdge(n, z) + 4.97 + 0.43 * sin(z * 2)
      if ([4, 16, 21.5, 45, 51].some((at) => abs(z - at) < 3.51)) continue
      if (rand() < 0.225) {
        cypress(x, high - 0.42, z, 3.94 + rand() * 4.33)
        cluster('grove', x - 1.38, high + 0.66, z, 5.57, 3.33, -pi / 2, 0.1)
        continue
      }
      const { p, panel } = frame(x, high, z, -pi / 2 + 0.18 * sin(z))
      const width = 3.41 + rand() * 0.91,
        w = width * 0.5,
        d = 1.62,
        stories = 1 + Math.floor(rand() * 2.48)
      const pitch = 1.82 + 0.53 * rand(),
        foundation = 0.22 + 0.94 * rand(),
        h = stories * pitch + foundation
      const wall = pick([0xffefdb, 0xe4d5b7, 0xfdf8e9, 0xe5c4a2, 0xf0b899]),
        roof = pick([0xad5731, 0xca8965, 0x31706f, 0x6a8297])
      for (let k = 0; k < 4; k++) {
        const side = (j, y) => p(j === 0 || j === 3 ? -w : w, y, j < 2 ? d : -d)
        face(
          0,
          wall,
          side(k, -3.5),
          side((k + 1) % 4, -3.5),
          side((k + 1) % 4, h),
          side(k, h),
          [0.81, 0.94, 1, 0.93],
        )
      }
      panel(1, 0xb69673, 0, 0, d + 0.042, width, foundation)
      const shutters = pick([4, 5, 6, 7])
      for (let k = 0; k < stories; k++) {
        const y = foundation + k * pitch
        for (let u of [-1.14, 0, 1.14]) {
          panel(k === 0 && !u ? 9 : shutters, 0xfff8ea, u, y + 0.21, d + 0.056, 0.84, 1.39)
          if ((k + n) % 2 === 1) panel(14, 0xf6dbae, u, y + 0.19, d + 0.116, 0.99, 0.147)
        }
        if (k === 0 && rand() > 0.63) {
          for (let j = 0; j < 5; j++) {
            const u = -w + 0.2 + width * j * 0.2
            const v = u + 0.2 * width
            face(
              14,
              j % 2 ? 0xe5aa39 : 0xfff4d3,
              p(u, y + 1.74, d + 0.08),
              p(v, y + 1.74, d + 0.08),
              p(v, y + 1.27, d + 0.91),
              p(u, y + 1.27, d + 0.91),
            )
          }
        }
      }
      const ridge = 0.44 + rand() * 0.81
      for (let s of signs) {
        face(
          3,
          roof,
          p(-w - 0.17, h, s * (d + 0.22)),
          p(w + 0.17, h, s * (d + 0.22)),
          p(w + 0.17, h + ridge, 0),
          p(-w - 0.17, h + ridge, 0),
        )
        face(0, wall, p(s * w, h, d), p(s * w, h, -d), p(s * w, h + ridge, 0), p(s * w, h + ridge, 0))
      }
      if (rand() < 0.6) panel(14, 0xcdb69a, 1.22, h + 0.15, 0.22, 0.45, ridge + 0.58)
      if (rand() < 0.57) cypress(...p(w + 0.5, -0.27, 1.25), 2.38 + rand() * 4.63)
      cluster(rand() > 0.69 ? 'rose' : 'grove', ...p(-w + 0.32, 0.46, 2.1), 2.96, 2.78, -pi * 0.5, 0.24)
      if (rand() > 0.42) cluster('grove', ...p(0.47, 0.14, 3.04), 3.96, 2.4, -pi * 0.5, 0.3)
    }
    for (let z of [4, 16, 21.5, 45, 51]) {
      const low = heightAt(n, z),
        high = heightAt(n + 1, z)
      const x = shelfEdge(n, z) + 1.78
      falls(
        x,
        z,
        -pi / 2,
        high - low + 0.28,
        z === 16 ? 4.31 : 1.77 + rand() * 1.27,
        low,
        Math.max(-1.15, low),
        false,
      )
    }
    flush()
  }
  // Close the seaward terrace behind its roofline.
  for (let z = -22; z < 65; z += 1.19) {
    const summit = (u, f) => {
      const r = shelfEdge(4, u) + 0.56
      const base = heightAt(4, u)
      const h =
        base +
        (6.1 + 4.73 * sin(0.24 * u) + 2.38 * cos(0.84 * u) + 1.91 * sin(1.45 * u)) *
          sin(pi * f) *
          T.MathUtils.smoothstep(base, 0, 20) -
        (base + 4.5) * f ** 4
      return [r + 12 * f, h, u]
    }
    for (let j = 0; j < 6; j++)
      face(
        j < 2 ? 15 : 11,
        j < 2 ? 0x5a8245 : 0xa09285,
        summit(z, j / 6),
        summit(z + 1.19, j / 6),
        summit(z + 1.19, (j + 1) / 6),
        summit(z, (j + 1) / 6),
      )
  }
  flush()
  for (let k = 0; k < 122; k++) {
    const a = (pi * k) / 61
    if (a > 3.8 && a < 4.47) continue
    const r = 11.7 + rand() * 1.58,
      scale = 0.28 + rand() ** 2 * 0.87
    const [x, y, z] = light(a, -1.12 + rand() * 0.52, r)
    rock(x, y, z, scale, 0.78 + rand() * 0.65, a)
    if (k % 4 === 1) cluster('grove', x, y + scale * 0.77, z, scale * 1.76, scale * 1.63, a, 0.4)
  }
  flush()

  for (let z = -10; z < 56; z += 1.73) {
    const x = shelfEdge(4, z)
    const y = heightAt(4, z)
    if (y < 3) continue
    cluster('grove', x, y + 1.34, z, 6.03 + rand() * 2, 3.77 + rand() * 2, -pi / 2, 0.19)
    if (rand() < 0.32) cypress(x + 0.87, y - 0.61, z, 4.14 + rand() * 3.28)
  }
  seed = beforeHeadland
  const cascadeVertices = [],
    cascadeUV = [],
    cascadeIndices = []
  for (const g of distantSheets) {
    const start = cascadeVertices.length / 3
    cascadeVertices.push(...g.attributes.position.array)
    cascadeUV.push(...g.attributes.uv.array)
    for (const i of g.index.array) cascadeIndices.push(start + i)
  }
  const streamGeometry = new T.BufferGeometry()
  streamGeometry.setAttribute('position', new T.Float32BufferAttribute(cascadeVertices, 3))
  streamGeometry.setAttribute('uv', new T.Float32BufferAttribute(cascadeUV, 2))
  streamGeometry.setIndex(cascadeIndices)
  const streamMesh = new T.Mesh(streamGeometry, waterPaint)
  streamMesh.renderOrder = 2
  scene.add(streamMesh)

  const mistCloud = new T.InstancedMesh(new T.PlaneGeometry(1, 1), mist, spray.length)
  mistCloud.frustumCulled = false
  mistCloud.renderOrder = 4
  mistCloud.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(mistCloud)
  const drop = new T.Object3D()
  return function animateCoast(t, cam) {
    foamClock.value = t
    wheel.rotation.z = -t * 0.31
    drop.quaternion.copy(cam.quaternion)
    for (let i = 0; i < spray.length; i++) {
      const { x, y, z, s, seed } = spray[i]
      const age = (seed + 0.39 * t) % 1
      drop.position.set(x + sin(seed + t) * 0.43, y + 0.12 + age * 2.49, z + 0.21 * sin(seed + 0.31 * t))
      drop.scale.setScalar(s * (0.6 + 0.75 * sin(age * pi)) * (1 - age))
      drop.updateMatrix()
      mistCloud.setMatrixAt(i, drop.matrix)
    }
    mistCloud.instanceMatrix.needsUpdate = true
  }
}
