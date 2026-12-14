// Local +Z points towards the nose. All dimensions are in metres before scaling.
export function coastalCats({ T, scene, cam, texture, flat, rnd }) {
  const { sin, cos, PI: pi } = Math,
    V = T.Vector3
  const { clamp, lerp, smoothstep, euclideanModulo: mod } = T.MathUtils
  let shadow = texture(128, (c) => {
    let g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, '#482913aa')
    g.addColorStop(1, '#48291300')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
  // A shared feline rig. Coordinates use metres; local +Z is the nose.
  const cats = [],
    coats = [
      0xfffaf4, 0xfffdf5, 0xfaf6ee, 0xfffbf4, 0xe39952, 0xfffefe, 0xf5f4eb, 0x9297a0, 0xfffef7, 0xfffaf4, 0x443f4b,
      0xfffdf6, 0xfafaff, 0xfff9ef, 0xe7a155, 0xfffefa,
    ]
  const paths = [
    [-3.94, 5, 3.15, 5.8],
    [2, 3, 5, 1],
    [-11.34, 2.4, -9.3, 1.9],
    [5, -2, 1, -3],
    [-5.84, 6.83, -15, 7],
    [14, 5.36, 21, 6],
    [16, -3, 10, -3],
    [-20, 4.96, -13, 4.96],
    [-16, -4, -16, -6],
    [11, 7.7, 17, 8],
    [7, 7, 11, 6],
    [-4, -3, -4, 1],
    [-18, 6, -21.76, 7],
    [23, -3, 19, -3],
    [-2, 2, 2, 0.4],
    [-0.14, 16.82, 0.65, 22.13],
  ]
  const catNames = [
    '潮尾',
    '白桃',
    '泡芙',
    '月光',
    '橘皮',
    '茉莉',
    '海鹽',
    '石墨',
    '鮮奶',
    '小麥',
    '墨豆',
    '雲朵',
    '珍珠',
    '紙船',
    '杏桃',
    '雪糕',
  ]
  const catEnglish = [
    'Tide',
    'Peach',
    'Puff',
    'Luna',
    'Zest',
    'Jasmine',
    'Salt',
    'Slate',
    'Milk',
    'Wheat',
    'Bean',
    'Cloud',
    'Pearl',
    'Skiff',
    'Apricot',
    'Snow',
  ]
  const iris = [0xd89935, 0x66b4b5, 0x96b55b, 0x5ea1c3]

  // Paint in the undeformed surface coordinates. Stripes follow the skin even at grazing angles.
  function coatMaterial(paint = '', vertexColors = false, body = false) {
    const material = new T.MeshLambertMaterial({ emissive: 0x120f19, vertexColors })
    material.customProgramCacheKey = () => paint + body
    material.onBeforeCompile = (sh) => {
      sh.vertexShader =
        'varying vec3 furPoint;\n' +
        sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfurPoint=position;')
      if (body)
        sh.vertexShader =
          'attribute vec3 rest;\n' +
          sh.vertexShader.replace('furPoint=position;', 'furPoint=rest-vec3(0.,.239,0.);')
      if (vertexColors && !body && paint) {
        sh.vertexShader =
          'varying vec3 instanceTint;\n' +
          sh.vertexShader.replace('furPoint=position;', 'furPoint=position; instanceTint=instanceColor;')
        sh.fragmentShader = 'varying vec3 instanceTint;\n' + sh.fragmentShader
      }
      sh.fragmentShader =
        'varying vec3 furPoint;\n' +
        sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + paint).replace(
          '#include <opaque_fragment>',
          `
 float velvet=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
 outgoingLight+=vec3(1.,.81,.64)*velvet*.19*diffuseColor.rgb;
 #include <opaque_fragment>`,
        )
    }
    return material
  }
  const pinna = coatMaterial(
    `
 float pink=1.-vColor.g/instanceTint.g;
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.96,.36,.34),min(1.,pink*1.42));
`,
    true,
  )
  const plain = coatMaterial(),
    colored = coatMaterial('', true)
  const stripe = `
 vec3 p=furPoint;
 vec3 ink=diffuseColor.rgb*(diffuseColor.r>diffuseColor.b ? vec3(.52,.34,.36) : vec3(.4,.44,.50));
 float line=0.;
`
  const bodyPaint =
    stripe +
    `
 // Five gently hooked, unequal saddle stripes taper down the flanks.
 for(int i=0;i<5;i++){
 float k=float(i);
 float h=smoothstep(-.027+.029*cos(4.*k),.119,p.y);
 float bend=(1.-h)*(.015*sin(1.62*k)-.01)+.005*sin(42.*p.y+k);
 float w=(.011+.004*cos(2.4*k))*sqrt(h);
 float d=abs(p.z+.164-.067*k-bend);
 line=max(line,(1.-smoothstep(w-.001,w+.0017,d))*smoothstep(.014,.097,h));
 }
 diffuseColor.rgb=mix(diffuseColor.rgb,ink,line*.90);
`
  const bibPaint = `

 float bib=smoothstep(.149,.157,furPoint.z-.52*abs(furPoint.x)-.45*furPoint.y)
   *(1.-smoothstep(.053,.102,furPoint.y));
 float belly=(1.-smoothstep(-.12,-.078,furPoint.y))*(1.-smoothstep(.043,.102,abs(furPoint.z)));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.99,.88,.73),max(bib,belly));
`
  const facePaint =
    stripe +
    `
 float x=abs(p.x);
 float h=smoothstep(.033,.108,p.y-0.19*x);
 float brow=min(x,abs(x-.023-.17*p.y));
 line=(1.-smoothstep(.010*h,.010*h+.002,brow))*smoothstep(.0,.08,h)*smoothstep(-.034,.04,p.z);
 for(int i=0;i<2;i++){
 float k=float(i);
 float d=abs(p.y-.007+.021*k-.19*(.025-p.z)+.003*sin(42.*p.z));
 float thick=.009*smoothstep(-.024,.012,p.z)*(1.-smoothstep(.023,.082-k*.012,p.z));
 line=max(line,(1.-smoothstep(thick,thick+.0016,d))*smoothstep(.0001,.001,thick)*smoothstep(.086,.105,x));
 }
 diffuseColor.rgb=mix(diffuseColor.rgb,ink,.92*line);
`
  const chinPaint = `
 float cheek=1.-smoothstep(-.044,-.040,furPoint.y+.25*abs(furPoint.x)-.018*exp(-900.*furPoint.x*furPoint.x));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.89,.76),cheek*smoothstep(.016,.069,furPoint.z));
`
  const socks = `
 float sock=1.-smoothstep(-.15,-.138,furPoint.y);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.995,.899,.797),sock);
`
  const solid = coatMaterial('', true, true),
    saddle = coatMaterial(bodyPaint + bibPaint + socks, true, true)
  const bibOnly = coatMaterial(bibPaint + socks, true, true)
  // Closed rings with a welded angular seam. The same topology is used by the moving limbs.
  function connect(index, first, rings, n) {
    for (let r = 1; r < rings; r++)
      for (let j = 0; j < n; j++) {
        const a = first + (r - 1) * n + j,
          b = first + (r - 1) * n + ((j + 1) % n)
        index.push(a, b, a + n, b, b + n, a + n)
      }
  }
  function loft(n, count, sample) {
    const g = new T.BufferGeometry(),
      verts = [],
      idx = [],
      colors = []
    for (let k = 0; k < count; k++)
      for (let j = 0; j < n; j++) {
        const [x, y, z, c] = sample(k / (count - 1), (2 * pi * j) / n)
        verts.push(x, y, z)
        if (c) colors.push(c.r, c.g, c.b)
      }
    connect(idx, 0, count, n)
    g.setIndex(idx)
    g.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
    if (colors.length) g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.computeVertexNormals()
    return g
  }
  // The whole body, from the collar through the shoulders to the pads, is one
  // surface. A smooth distance field provides continuous blends at the joints.
  function field(x, y, z) {
    const X = Math.abs(x)
    function ell(a, b, c, w, h, d) {
      const u = (X - a) / w,
        v = (y - b) / h,
        q = (z - c) / d
      return (Math.sqrt(u * u + v * v + q * q) - 1) * Math.min(w, h, d)
    }
    function join(a, b, r) {
      const k = Math.max(0, r - Math.abs(a - b))
      return Math.min(a, b) - (k * k) / (4 * r)
    }
    const back = z < 0,
      s = back ? -1 : 1
    const belly = ell(0, 0.239, -0.016, 0.112, 0.121, 0.234)
    const rump = ell(0, 0.248, -0.147, 0.113, 0.125, 0.131)
    const neck = ell(0, 0.277, 0.148, 0.099, 0.139, 0.11)
    const body = join(join(belly, rump, 0.027), neck, 0.039)
    // Rounded shoulder blades, forward stifles and backward-pointing hocks.
    const thigh = back
      ? ell(0.064, 0.192, -0.123, 0.055, 0.104, 0.071)
      : ell(0.061, 0.192, 0.134, 0.046, 0.103, 0.051)
    const knee = back
      ? ell(0.065, 0.128, -0.138, 0.037, 0.048, 0.055)
      : ell(0.064, 0.145, 0.131, 0.038, 0.06, 0.042)
    const shin = back
      ? ell(0.063, 0.086, -0.174, 0.03, 0.066, 0.033)
      : ell(0.061, 0.085, 0.139, 0.032, 0.083, 0.034)
    const ankle = ell(0.06, 0.049, s * 0.152 - 0.012, 0.03, 0.041, 0.034)
    const leg = join(join(thigh, knee, 0.019), join(shin, ankle, 0.013), 0.012)
    // A continuous instep with shallow furrows between the toes and a flat sole.
    const toe = z - s * 0.152
    const split = Math.abs(X - 0.06) - 0.012
    const furrow = 0.004 * Math.exp((-split * split) / 0.000009) * smoothstep(toe, 0.022, 0.05)
    const foot = Math.max(ell(0.06, 0.024, s * 0.152, 0.039, 0.029, 0.054) + furrow, -y)
    return join(body, join(leg, foot, 0.013), 0.022)
  }

  // Surface nets. Each mixed cell contributes one vertex at the average of its
  // crossing points. Share this neutral mesh across all cats at each resolution.
  function neutral(step) {
    const nx = Math.ceil(0.34 / step),
      ny = Math.ceil(0.52 / step),
      nz = Math.ceil(0.66 / step)
    const fieldAt = new Float32Array(nx * ny * nz),
      ids = new Int32Array(fieldAt.length)
    const axis = [1, nx, nx * ny],
      corners = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1]
    const indices = [],
      points = []
    const ox = (-step * (nx - 1)) / 2,
      oy = -step * 2.5,
      oz = -0.331
    let n = 0
    for (let k = 0; k < nz; k++)
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) fieldAt[n++] = field(i * step + ox, j * step + oy, k * step + oz)
    for (let k = 0; k < nz - 1; k++)
      for (let j = 0; j < ny - 1; j++)
        for (let i = 0; i < nx - 1; i++) {
          const q = i + nx * (j + k * ny)
          let mask = 0
          for (let c = 0; c < 8; c++) if (fieldAt[q + corners[c]] < 0) mask |= 1 << c
          if (mask === 0 || mask === 255) continue
          ids[q] = points.length / 3
          let u = 0,
            v = 0,
            w = 0,
            count = 0
          for (let c = 0; c < 8; c++)
            for (let a = 0; a < 3; a++) {
              const b = c | (1 << a)
              if (c === b || (((mask >> c) ^ (mask >> b)) & 1) === 0) continue
              const f = fieldAt[q + corners[c]],
                g = fieldAt[q + corners[b]]
              const t = f / (f - g)
              u += (c & 1) + (a === 0 ? t : 0)
              v += ((c >> 1) & 1) + (a === 1 ? t : 0)
              w += (c >> 2) + (a === 2 ? t : 0)
              count++
            }
          points.push((i + u / count) * step + ox, (j + v / count) * step + oy, (k + w / count) * step + oz)
          for (let a = 0; a < 3; a++) {
            if (!((mask ^ (mask >> (1 << a))) & 1)) continue
            const s = axis[(a + 1) % 3],
              t = axis[(a + 2) % 3]
            const A = ids[q],
              B = ids[q - s],
              C = ids[q - s - t],
              D = ids[q - t]
            if (mask & 1) indices.push(A, B, C, A, C, D)
            else indices.push(A, D, C, A, C, B)
          }
        }
    const g = new T.BufferGeometry()
    g.setIndex(indices)
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    g.computeVertexNormals()
    return g
  }
  const detailed = neutral(0.005),
    far = neutral(0.013)
  // Bind by side and height. The sole is rigid in stance, the wrist twists above
  // it, then weights fall away through the shoulder into the moving spine.
  function bodyMesh(cat, bind) {
    const g = bind.clone(),
      pos = g.attributes.position,
      rest = bind.attributes.position
    g.setAttribute('rest', rest)
    pos.setUsage(T.DynamicDrawUsage)
    g.attributes.normal.setUsage(T.DynamicDrawUsage)
    const mat = cat.tabby ? saddle : cat.i === 10 ? bibOnly : solid
    const skin = new T.Mesh(g, mat)

    skin.frustumCulled = false
    skin.visible = false
    // These colours are in linear space.
    const colors = new Float32Array(pos.count * 3)
    const shade = new T.Color(cat.coat)
    for (let k = 0; k < pos.count; k++) shade.toArray(colors, k * 3)
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    scene.add(skin)
    return skin
  }
  function deform(cat, mesh) {
    const { body, legs, root } = cat,
      geo = mesh.geometry
    mesh.position.copy(root.position)
    mesh.rotation.copy(root.rotation)
    mesh.scale.copy(root.scale)
    const target = geo.attributes.position,
      bind = geo.attributes.rest
    const dy = body.position.y - 0.239,
      dx = body.position.x
    for (let i = 0; i < bind.count; i++) {
      const x = bind.getX(i),
        y = bind.getY(i),
        z = bind.getZ(i)
      const leg = legs[(x < 0 ? 0 : 2) + (z < 0 ? 0 : 1)],
        p = leg.paw.position
      const ex = x - leg.side * 0.06,
        ez = z - leg.end * 0.152
      const influence = smoothstep(Math.abs(z), 0.023, 0.092) * smoothstep(Math.abs(x), 0.001, 0.029)
      const weight = influence * (1 - smoothstep(y, 0.048, 0.256))
      const twist = influence * (1 - smoothstep(y, 0.046, 0.111))
      const flexion = influence * smoothstep(y, 0.045, 0.118) * (1 - smoothstep(y, 0.12, 0.237))
      const roll = body.rotation.z
      const bob = dy + x * roll - z * body.rotation.x
      target.setXYZ(
        i,
        x +
          (dx - (y - 0.239) * roll) * (1 - weight) +
          weight * (p.x - leg.side * 0.06) +
          twist * (leg.ca * ex + leg.sa * ez),
        y + bob * (1 - weight) + (p.y - 0.025) * weight - twist * leg.curl * ez,
        z +
          weight * (p.z - leg.end * 0.152) +
          twist * (leg.ca * ez - leg.sa * ex) -
          leg.end * flexion * leg.lift * 0.023,
      )
    }
    target.needsUpdate = true
    geo.computeVertexNormals()
  }

  function earShell(side) {
    const cream = new T.Color(0xffffff),
      peach = new T.Color(0xffaaa7),
      deep = new T.Color(0xc65e68)
    return loft(40, 25, (t, a) => {
      const u = sin(t * pi * 0.5),
        rim = Math.sqrt(Math.max(0.0001, 1 - u ** 1.55))
      const w = 0.063 * rim * (1 - 0.42 * u),
        d = 0.034 * rim
      const panel =
        smoothstep(-sin(a), 0.64 + 0.32 * smoothstep(u, 0.53, 0.94), 0.99) *
        smoothstep(u, 0.14, 0.39) *
        (1 - smoothstep(u, 0.81, 0.91))
      const tint = cream.clone().lerp(deep.clone().lerp(peach, u), panel)
      return [side * 0.044 * u + w * cos(a), 0.113 * u, -0.014 * u - d * sin(a) - 0.012 * panel, tint]
    })
  }
  const shells = [earShell(-1), earShell(1)]

  const glass = coatMaterial(`
 vec2 uv=furPoint.xy;
 float r=length(uv);
 vec3 rim=vec3(.034,.021,.04);
 vec3 iris=diffuseColor.rgb*mix(1.33,.18,smoothstep(-.74,.86,uv.y));
 vec3 pupil=mix(vec3(.018,.031,.058),vec3(.008,.011,.027),smoothstep(-.4,.84,uv.y));
 float d=length((uv-vec2(0.,.028))*vec2(1.66,1.39));
 vec3 eye=mix(pupil,iris,smoothstep(.93,1.,d));
 eye=mix(eye,rim,smoothstep(.79,.88,r+.122*uv.y));
 eye+=vec3(.41,.32,.22)*(1.-smoothstep(.0,.095,abs(r-.713)))*smoothstep(.45,.81,-uv.y);
 eye=mix(eye,vec3(1.4),1.-smoothstep(.191,.225,length(uv-vec2(-.27,.35))));
 eye=mix(eye,vec3(.74,1.,1.18),1.-smoothstep(.068,.102,length(uv-vec2(.31,-.35))));
 diffuseColor.rgb=eye;
`)
  const nose = loft(20, 13, (t, a) => {
    const u = (t - 0.5) * pi * 0.999
    return [0.013 * cos(u) * cos(a) * (1 + 0.51 * sin(u)), 0.008 * sin(u), -0.007 * cos(u) * sin(a)]
  })
  // Shape the bridge, whisker pads, cheekbones and chin directly in the facial
  // surface. All markings use the same coordinates, including the little mouth.
  const skull = loft(108, 73, (t, a) => {
    const b = (t - 0.5) * pi * 0.99997,
      v = sin(b),
      r = cos(b)
    const y = 0.115 * v
    const fullness = 1 + 0.092 * Math.exp(-12 * (v + 0.31) ** 2) - 0.038 * Math.exp(-20 * (v - 0.24) ** 2)
    const x = 0.135 * r * cos(a) * fullness
    const front = smoothstep(-sin(a), 0.24, 0.94)
    const bump = (u, h, w, d) => Math.exp(-(((Math.abs(x) - u) / w) ** 2 + ((y - h) / d) ** 2))
    const bridge = 0.012 * bump(0, -0.015, 0.026, 0.048)
    const muzzle = 0.03 * bump(0.021, -0.046, 0.039, 0.03)
    const chin = 0.022 * bump(0.004, -0.076, 0.058, 0.029)
    const sockets = -0.006 * bump(0.057, -0.002, 0.028, 0.026)
    const forehead = 0.006 * bump(0.012, 0.042, 0.082, 0.06)
    const z = -0.118 * r * sin(a) + front * (bridge + muzzle + chin + sockets + forehead)
    return [x, y, z]
  })
  const details = `
 vec2 cheekUV=vec2(abs(furPoint.x),furPoint.y);
 float mask=smoothstep(.032,.085,furPoint.z);
 vec2 uv=cheekUV;
 float blush=exp(-dot((uv-vec2(.081,-.031))/vec2(.023,.012),(uv-vec2(.081,-.031))/vec2(.023,.012)));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.99,.36,.34),blush*mask*.32);
 float lip=abs(uv.y+.054+.004*sin(uv.x*175.));
 float smile=(1.-smoothstep(.00065,.00195,lip))*(1.-smoothstep(.018,.020,uv.x));
 float philtrum=(1.-smoothstep(.0005,.0016,uv.x))*smoothstep(-.056,-.054,uv.y)*(1.-smoothstep(-.047,-.044,uv.y));
 float freckles=0.;
 for(int i=0;i<3;i++){
 float k=float(i);
 vec2 freckle=vec2(.030+.008*k,-.043+.003*cos(k*3.));
 freckles+=1.-smoothstep(.00072,.0015,distance(uv,freckle));
 }
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.062,.064),mask*max(.38*freckles,max(smile,philtrum)));
 float browMark=length((uv-vec2(.061,.037))/vec2(.014,.0048));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.84,.61),mask*(1.-smoothstep(.51,1.,browMark))*.59);
`
  const whiteFace = coatMaterial(details)
  const tideFace = coatMaterial(
    `
 float edge=furPoint.y-.058-.38*(furPoint.x+.063)+.007*sin(71.*furPoint.x);
 float cap=smoothstep(-.003,.003,edge)*(1.-smoothstep(-.083,-.017,furPoint.x));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.21,.26,.34),cap);
` + details,
  )
  const blaze = coatMaterial(facePaint + chinPaint + details),
    chinOnly = coatMaterial(chinPaint + details)
  function eyeShape(side) {
    return loft(48, 25, (t, a) => {
      const b = (t - 0.5) * pi * 0.999,
        r = cos(b)
      const x = r * cos(a),
        u = sin(b)
      return [x, u * (1 - 0.15 * x * x) + side * x * 0.135, -r * sin(a) - 0.36 * x * x]
    })
  }
  const eyeShells = [eyeShape(-1), eyeShape(1)]
  const whiskers = []
  for (const side of [-1, 1])
    for (let k = 0; k < 3; k++) {
      const y = -0.044 - k * 0.005
      const curve = new T.CatmullRomCurve3(
        [
          [0.039, y, 0.133],
          [0.085, y + 0.007 - k * 0.004, 0.121],
          [0.16 - k * 0.008, y + 0.014 - 0.016 * k, 0.088],
        ].map(([x, y, z]) => new V(side * x, y, z)),
      )
      whiskers.push(new T.TubeGeometry(curve, 14, 0.00074, 5, false))
    }
  function face(head, i, c, marked, tabby) {
    const ears = [],
      eyes = []
    add(head, skull, c, 0, 0, 0, 1, 1, 1, tabby ? blaze : marked ? chinOnly : i === 0 ? tideFace : whiteFace)
    for (const s of [-1, 1]) {
      const ear = joint(head, s * 0.068, 0.048, -0.008)
      ears.push({ ear, s })
      add(ear, shells[s < 0 ? 0 : 1], i === 0 && s < 0 ? 0x7e899c : c, 0, 0, 0, 1.06, 1.094, 1.08, pinna)
      const eye = joint(head, s * 0.055, -0.006, 0.1085)
      eye.rotation.y = s * 0.397
      eyes.push(eye)
      add(eye, eyeShells[s < 0 ? 0 : 1], iris[i % 4], 0, 0, 0, 0.0298, 0.0274, 0.0115, glass)
    }
    for (const g of whiskers) add(head, g, 0xf5e7d8, 0, 0, 0, 1, 1, 1, plain, true)
    add(head, nose, 0xb96463, 0, -0.041, 0.147, 0.7, 0.68, 0.56)
    return { eyes, ears }
  }

  // Instance fixed shapes by surface and material. Near-only details disappear past nine metres.
  const batches = new Map()
  function joint(parent, x = 0, y = 0, z = 0) {
    const o = new T.Object3D()
    parent.add(o)
    o.position.set(x, y, z)
    return o
  }
  function add(parent, g, c, x = 0, y = 0, z = 0, w = 1, h = 1, d = 1, mat = plain, near = false) {
    const o = joint(parent, x, y, z)
    o.scale.set(w, h, d)
    const key = g.id + '-' + mat.id
    if (!batches.has(key)) batches.set(key, { g, mat, parts: [] })
    batches.get(key).parts.push({ o, c: new T.Color(c), id: cats.length, near })
    return o
  }

  // A capsule route replaces reversals in place. Distance is unwrapped so a planted
  // foot can straddle the loop seam without losing its contact point.
  function route([a, b, x, z], size, speed) {
    const dx = x - a,
      dz = z - b,
      length = Math.hypot(dx, dz),
      angle = Math.atan2(dx, dz)
    const radius = 0.286 * size,
      straight = length - 2 * radius,
      half = straight + pi * radius
    const cruise = speed * size,
      bend = 0.285 * size,
      ramp = 0.72
    const straightTime = (straight + ramp * (cruise - bend)) / cruise,
      halfTime = straightTime + (pi * radius) / bend
    function distance(t) {
      const cycle = Math.floor(t / halfTime),
        u = t - cycle * halfTime
      const start = cycle * half
      if (u >= straightTime) return start + straight + (u - straightTime) * bend
      const v = Math.min(u, straightTime - u)
      const offset =
        v < ramp ? v * bend + ((cruise - bend) * v * v) / (2 * ramp) : v * cruise - ((cruise - bend) * ramp) / 2
      return start + (u < straightTime * 0.5 ? offset : straight - offset)
    }
    function path(d) {
      const n = Math.floor(d / half),
        u = d - n * half,
        direction = n % 2 === 0 ? 1 : -1
      const turn = Math.max(0, u - straight) / radius
      const along = radius + Math.min(straight, u) + radius * sin(turn)
      const f = direction > 0 ? along : length - along,
        side = -direction * radius * cos(turn)
      return {
        x: a + (f * dx + side * dz) / length,
        z: b + (f * dz - side * dx) / length,
        yaw: angle + n * pi + turn,
      }
    }
    // Ease into curvature over the length of the shoulder girdle.
    function pose(d) {
      const p = path(d),
        before = path(d - 0.104 * size),
        after = path(d + 0.104 * size)
      for (const key of ['x', 'z', 'yaw']) p[key] += (before[key] + after[key] - 2 * p[key]) * 0.25
      return p
    }
    // Take shorter strides through turns, including the first and last contacts.
    const lead = 0.145 * size,
      straightEnd = straight - lead
    const curved = half - straight + 2 * lead,
      rate = 1.55
    const period = half + curved * (rate - 1)
    function remap(d, from, to, factor) {
      const lap = Math.floor((d - lead) / from),
        offset = d - lead - lap * from
      const line = straightEnd - lead
      return lap * to + lead + Math.min(line, offset) + Math.max(0, offset - line) * factor
    }
    const stepsAt = (d) => remap(d, half, period, rate)
    const distanceAt = (d) => remap(d, period, half, 1 / rate)
    return { distance, pose, halfTime, stepsAt, distanceAt }
  }
  function floorY(x, z) {
    if (z > 10) return 0.042
    if (x * x + (z - 0.4) ** 2 < 6.55 ** 2) return 0.016
    if (z > 8.52 || (Math.abs(z - 4.19) < 0.185 && Math.abs(x - 17) < 6.5)) return 0.023
    return 0
  }
  function footprint(cat, leg, d) {
    const { x, z, yaw } = cat.route.pose(cat.route.distanceAt(d))
    const lateral = leg.side * 0.06 * cat.size,
      forward = leg.end * 0.152 * cat.size
    const X = x + cos(yaw) * lateral + sin(yaw) * forward,
      Z = z + cos(yaw) * forward - sin(yaw) * lateral
    return { x: X, z: Z, y: floorY(X, Z), yaw }
  }
  const duty = 0.62
  function step(cat, leg) {
    const { stride, travel, root, size } = cat,
      yaw = root.rotation.y
    const cycle = travel / stride + leg.beat,
      index = Math.floor(cycle),
      phase = cycle - index
    // Hold one world pose through stance. Only interpolate after toe-off.
    const d = (index - leg.beat + duty * 0.5) * stride
    const from = footprint(cat, leg, d)
    const u = clamp((phase - duty) / (1 - duty), 0, 1)
    const to = u > 0 ? footprint(cat, leg, d + stride) : from
    const f = u * u * (3 - 2 * u),
      lift = sin(pi * u) ** 2
    const dx = (lerp(from.x, to.x, f) - root.position.x) / size
    const dz = (lerp(from.z, to.z, f) - root.position.z) / size
    const dy = (lerp(from.y, to.y, f) - root.position.y) / size
    const paw = leg.paw
    paw.position.set(
      cos(yaw) * dx - sin(yaw) * dz,
      dy + 0.025 + lift * (leg.end > 0 ? 0.056 : 0.046),
      cos(yaw) * dz + sin(yaw) * dx,
    )
    paw.rotation.set(0.31 * lift * cos(pi * u), lerp(from.yaw, to.yaw, f) - yaw, 0, 'YXZ')
    leg.ca = cos(paw.rotation.y) - 1
    leg.sa = sin(paw.rotation.y)
    leg.curl = sin(paw.rotation.x)
    leg.lift = lift
    leg.planted = phase <= duty
  }

  // The tail has its own deformable mesh. Store its topology
  // and colour once. Update just the ring centres, radii and normals for visible cats.
  const tailRings = 41,
    sides = 14
  function skinFor(cat) {
    const { coat, bib, tabby, i } = cat
    const idx = [],
      colors = [],
      base = new T.Color(coat),
      sock = new T.Color(bib)
    const band = base.clone().multiply(new T.Color(tabby && i !== 7 ? 0xc89a98 : 0x9a9fab))
    const append = (c) => {
      for (let j = 0; j < sides; j++) colors.push(c.r, c.g, c.b)
    }

    connect(idx, colors.length / 3, tailRings, sides)
    for (let k = 0; k < tailRings; k++) {
      const stripe = tabby
        ? 0.5 + 0.5 * cos(k * 0.88)
        : i === 0 && (Math.abs(k - 25) <= 1 || Math.abs(k - 31) <= 1)
          ? 1
          : 0
      append(
        base
          .clone()
          .lerp(i === 0 ? new T.Color(0x657489) : band, smoothstep(stripe, 0.3, 0.75))
          .lerp(sock, smoothstep(k, 34, 36)),
      )
    }
    const g = new T.BufferGeometry()
    g.setIndex(idx)
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    for (let name of ['position', 'normal'])
      g.setAttribute(name, new T.BufferAttribute(new Float32Array(colors.length), 3).setUsage(T.DynamicDrawUsage))
    const skin = new T.Mesh(g, colored)
    skin.frustumCulled = false
    scene.add(skin)
    return skin
  }
  const circle = Array.from({ length: sides }, (_, i) => [cos((i * 2 * pi) / sides), sin((i * 2 * pi) / sides)])
  function flex(cat, t) {
    const { root, skin, phase, body, travel, stride } = cat
    skin.position.copy(root.position)
    skin.rotation.copy(root.rotation)
    skin.scale.copy(root.scale)
    const geo = skin.geometry,
      attr = geo.attributes.position
    let n = 0

    // Integrate a fixed arc length along the spine extension and round off the tip.
    let x = body.position.x,
      y = body.position.y + 0.047,
      z = -0.211
    const rhythm = (2 * pi * travel) / stride
    for (let k = 0; k < tailRings; k++) {
      const f = Math.min(1, k / 37),
        sway = 0.36 * sin(1.93 * t + phase - 2.5 * f) + 0.065 * sin(rhythm - 2.7 * f)
      const bend = -1.06 + 1.65 * f + 0.94 * f ** 4 + 0.27 * sin(t * 1.65 + phase) * f
      const ax = sin(sway),
        ay = cos(sway) * cos(bend),
        az = cos(sway) * sin(bend)
      const length = k < 38 ? 0.0104 : 0.006
      x += ax * length
      y += ay * length
      z += az * length
      const radius =
        (0.026 - 0.007 * f + (cat.i === 6 ? 0.012 : 0)) * (k > 37 ? Math.sqrt(1 - ((k - 37) / 3) ** 2) : 1)
      for (const [u, h] of circle) {
        attr.setXYZ(
          n++,
          x + radius * u * cos(sway),
          y + radius * (h * sin(bend) - u * ax * cos(bend)),
          z + radius * (-h * cos(bend) - u * ax * sin(bend)),
        )
      }
    }
    attr.needsUpdate = true
    geo.computeVertexNormals()
  }
  const shadeMap = new T.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false })
  const contact = new T.InstancedMesh(
    new T.PlaneGeometry(0.158, 0.201).rotateX(-pi / 2),
    shadeMap,
    coats.length * 4,
  )
  contact.frustumCulled = false
  scene.add(contact)
  for (const [i, coat] of coats.entries()) {
    const tabby = [4, 7, 14].includes(i),
      marked = tabby || i === 10,
      bib = marked ? 0xfff1dc : coat
    const root = new T.Group(),
      body = joint(root, 0, 0.239, 0),
      head = joint(body, 0, 0.108, 0.226)
    const size = i === 0 ? 1 : [0.93, 0.8, 1, 0.92, 1.09][i % 5]
    root.scale.setScalar(size)

    const legs = []
    for (const side of [-1, 1])
      for (const end of [-1, 1]) {
        const paw = joint(root)

        // Lateral-sequence four-beat walk, hind paw first on each side.
        legs.push({ side, end, paw, beat: (side > 0 ? 0.5 : 0) + (end > 0 ? -0.205 : 0) })
      }
    const shade = flat(shadow, 0, 0, 0, 0.49 * size, 0.84 * size, true)
    shade.material.depthWrite = false
    shade.material.opacity = 0.76
    const path = route(paths[i], size, 0.43 + 0.16 * rnd())
    const cat = {
      i,
      root,
      body,
      head,
      coat,
      bib,
      tabby,
      legs,
      size,
      shade,
      phase: 2.343 * i,
      route: path,
      stride: 0.301 * size,
      ...face(head, i, coat, marked, tabby),
    }
    cat.skin = skinFor(cat)
    cat.far = bodyMesh(cat, far)
    cats.push(cat)
  }
  for (const batch of batches.values()) {
    const { g, mat, parts } = batch
    const mesh = new T.InstancedMesh(g, mat, parts.length)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.setColorAt(0, parts[0].c)
    scene.add(mesh)
    batch.mesh = mesh
  }
  let time = 0
  function animateCats(t, focus, orbit) {
    time = t
    for (const cat of cats) {
      const { root, body, head, legs, eyes, ears, shade, phase, size, route, stride, i } = cat
      const d = route.distance(t + route.halfTime * mod(i * 0.618 + 0.37, 2))
      const { x, z, yaw } = route.pose(d)
      cat.travel = route.stepsAt(d)
      const gait = (2 * pi * cat.travel) / stride
      root.position.set(x, floorY(x, z), z)
      root.rotation.y = yaw
      shade.position.set(x, root.position.y + 0.0025, z)
      shade.rotation.z = yaw
      body.position.x = 0.006 * sin(gait - 0.4)
      body.position.y = 0.239 + 0.004 * cos(2 * gait + 0.35) + 0.0018 * sin(t * 3 + phase)
      body.rotation.z = 0.022 * sin(gait + 0.5)
      body.rotation.x = 0.013 * sin(gait * 2)
      for (const leg of legs) step(cat, leg)
      const ahead = route.pose(d + 0.15 * size).yaw - yaw
      const gaze = focus === i ? 0.41 * sin(orbit) : 0.14 * sin(0.97 * t + phase)
      head.rotation.y = 0.65 * ahead + gaze
      head.rotation.x = (focus === i ? -0.115 : 0.037) + 0.049 * sin(1.6 * t + phase) - body.rotation.x
      head.rotation.z = 0.044 * cos(1.86 * t + phase) - body.rotation.z * 0.6
      const blink = Math.max(0, cos(t * (1.27 + 0.03 * (i % 6)) + phase)) ** 220
      for (const eye of eyes) eye.scale.y = 1 - 0.96 * blink
      for (const { ear, s } of ears) {
        const twitch = Math.max(0, sin(t * 1.62 + phase + s)) ** 66
        ear.rotation.z = -s * (0.042 + 0.18 * twitch)
        ear.rotation.y = s * (0.27 + 0.25 * twitch)
        ear.rotation.x = -0.087 + 0.06 * sin(t * 1.9 + phase + s)
      }
    }
  }
  const frustum = new T.Frustum(),
    vp = new T.Matrix4(),
    bounds = new T.Sphere(new V(), 0.73)
  const pad = new T.Object3D()
  function syncHerd() {
    cam.updateMatrixWorld()
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    let pads = 0
    for (const cat of cats) {
      const { root, skin, shade, legs, size } = cat
      bounds.center.copy(root.position)
      bounds.center.y += 0.24
      cat.distant = cam.position.distanceToSquared(bounds.center) > 85
      cat.visible = shade.visible = skin.visible = frustum.intersectsSphere(bounds)
      const close = cat.visible && cam.position.distanceToSquared(bounds.center) < 13
      if (close && !cat.detailed) cat.detailed = bodyMesh(cat, detailed)
      if (cat.detailed) cat.detailed.visible = close
      cat.far.visible = cat.visible && !close
      if (!cat.visible) continue
      deform(cat, close ? cat.detailed : cat.far)
      root.updateMatrixWorld()
      flex(cat, time)
      if (!cat.distant)
        for (const leg of legs) {
          pad.position.setFromMatrixPosition(leg.paw.matrixWorld)
          pad.position.y = floorY(pad.position.x, pad.position.z) + 0.002
          pad.rotation.y = root.rotation.y + leg.paw.rotation.y
          pad.scale.setScalar(size * (1 - 0.62 * leg.lift))
          pad.updateMatrix()
          contact.setMatrixAt(pads++, pad.matrix)
        }
    }
    contact.count = pads
    contact.instanceMatrix.needsUpdate = true
    for (const { mesh, parts } of batches.values()) {
      let n = 0
      for (const { o, c, id, near } of parts) {
        if (!cats[id].visible || (near && cats[id].distant)) continue
        mesh.setMatrixAt(n, o.matrixWorld)
        mesh.setColorAt(n++, c)
      }
      mesh.visible = n > 0
      mesh.count = n
      if (n) mesh.instanceColor.needsUpdate = mesh.instanceMatrix.needsUpdate = true
    }
  }
  return { cats, catEnglish, catNames, animateCats, syncHerd }
}
