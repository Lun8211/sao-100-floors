// Boat coordinates use local +Z toward the stern, Y=0 at the waterline.
// Shape each hull at its frames. Hardware and planking share a single mesh per vessel.
export function fleet({ T, scene, texture, twilight }) {
  const { sin, cos, PI: pi, hypot, abs } = Math,
    tau = 2 * pi
  const indigo = 0x18447b,
    teal = 0x0f7879,
    coral = 0xca4330,
    ivory = 0xffefcd,
    gold = 0xf0ac41,
    rope = 0xc6965b,
    oak = 0x9e5731,
    cedar = 0xc68347,
    timber = 0x6a3b29,
    iron = 0x25435a
  const A = new T.Vector3(),
    B = new T.Vector3(),
    C = new T.Vector3(),
    D = new T.Vector3()
  const floats = [],
    drift = [],
    sides = [-1, 1]
  let xyz = [],
    rgb = [],
    ix = []
  const finish = new T.MeshPhongMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    shininess: 26,
    specular: 0x473636,
  })
  finish.onBeforeCompile = (sh) => {
    sh.uniforms.evening = twilight
    sh.vertexShader =
      'varying vec3 local;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nlocal=position;')
    sh.fragmentShader =
      'varying vec3 local;uniform float evening;\n' +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
   float veins=sin(272.*local.y+19.*local.z+6.*sin(3.*local.z+58.*local.y));
   float fleck=fract(sin(dot(floor(local.xz*124.+local.y*73.),vec2(22.1,83.5)))*1854.);
   diffuseColor.rgb*=(.96+.09*fleck+veins*.039)*mix(.56,1.,smoothstep(-.07,.65,local.y));
   if(vColor.g>.56 && vColor.b<.17) diffuseColor.rgb+=vec3(1.,.5,.1)*evening;
  `,
      )
  }
  function quad(col, a, b, c, d, shade = [1, 1, 1, 1]) {
    const offset = xyz.length / 3,
      color = new T.Color(col)
    let k = 0
    for (let p of [a, b, c, d]) {
      xyz.push(...p)
      let f = shade[k++]
      rgb.push(color.r * f, color.g * f, color.b * f)
    }
    ix.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3)
  }
  function build() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
    geo.setIndex(ix)
    geo.computeVertexNormals()
    const o = new T.Mesh(geo, finish)
    o.castShadow = true
    o.receiveShadow = true
    scene.add(o)
    xyz = []
    rgb = []
    ix = []
    return o
  }
  function beam(col, a, b, r, s = r, n = 5, caps = false) {
    A.set(...a)
    B.set(...b)
    C.subVectors(B, A).normalize()
    D.set(0, abs(C.y) > 0.95 ? 0 : 1, abs(C.y) > 0.95 ? 1 : 0)
      .cross(C)
      .normalize()
    C.cross(D)
    const pt = (v, k, w) => {
      let u = w * cos(((k + 0.5) * tau) / n),
        t = w * sin(((k + 0.5) * tau) / n)
      return [v[0] + D.x * u + C.x * t, v[1] + D.y * u + C.y * t, v[2] + D.z * u + C.z * t]
    }
    for (let i = 0; i < n; i++) {
      let p = pt(a, i, r),
        q = pt(a, i + 1, r),
        u = pt(b, i + 1, s),
        v = pt(b, i, s)
      quad(col, p, q, u, v)
      if (caps) {
        quad(col, q, p, a, a)
        quad(col, v, u, b, b)
      }
    }
  }
  function plank(col, x, y, z, w, h, d, ang = 0) {
    const p = (i, j, k) => [
      x + i * w * 0.5 * cos(ang) + k * d * 0.5 * sin(ang),
      y + j * h * 0.5,
      z - i * w * 0.5 * sin(ang) + k * d * 0.5 * cos(ang),
    ]
    for (let s of sides) {
      quad(col, p(-s, -1, s), p(s, -1, s), p(s, 1, s), p(-s, 1, s))
      quad(col, p(s, -1, s), p(s, -1, -s), p(s, 1, -s), p(s, 1, s))
      quad(col, p(-1, s, s), p(1, s, s), p(1, s, -s), p(-1, s, -s))
    }
  }
  function skiff(id, paint, underSail) {
    const steps = 22
    const section = (s, f, r, h) => {
      const z = f * 4.98 - 2.54
      const radius = 0.036 + 0.945 * (1 - Math.pow(abs(f - 0.55) / 0.55, 2.02))
      return [s * radius * r, h + 0.244 * Math.pow((f - 0.57) / 0.57, 2), z]
    }
    const profile = [
      [0.05, -0.43, paint],
      [0.61, -0.22, paint],
      [0.83, 0.08, paint],
      [0.86, 0.144, ivory],
      [0.907, 0.26, 0xe8ccb0],
      [0.91, 0.276, ivory],
      [0.948, 0.398, 0xe8ccb0],
      [0.95, 0.414, ivory],
      [0.976, 0.487, paint],
      [1.014, 0.62, ivory],
      [1.015, 0.653, paint],
      [1.02, 0.713, oak],
      [1.021, 0.776, 0xe2a66c],
      [0.923, 0.776, timber],
      [0.915, 0.679, 0xd1955e],
      [0.84, 0.35, oak],
      [0.61, 0.062, timber],
    ]
    for (let s of sides) {
      for (let j = 0; j < steps; j++) {
        const f = j / steps,
          g = (j + 1) / steps
        for (let k = 0; k < profile.length - 1; k++) {
          const [r, y, c] = profile[k],
            [u, v] = profile[k + 1]
          quad(
            c,
            section(s, f, r, y),
            section(s, g, r, y),
            section(s, g, u, v),
            section(s, f, u, v),
            [0.88, 0.86, 1, 1],
          )
        }
        quad(
          oak,
          section(s, f, 0.61, 0.062),
          section(s, g, 0.61, 0.062),
          section(0, g, 0, 0.062),
          section(0, f, 0, 0.062),
        )
        if (j % 2 === 0 && !underSail) {
          beam(timber, section(s, f, 0.58, 0.07), section(s, f, 0.89, 0.68), 0.038)
          beam(gold, section(s, f, 0.974, 0.776), section(s, f, 0.974, 0.792), 0.022, 0.022, 6, true)
        }
      }
      for (let f of [0, 1]) {
        const x = section(s, f, 1, 0.7)[0]
        quad(
          paint,
          section(s, f, 0.53, -0.27),
          section(0, f, 0, -0.27),
          section(0, f, 0, 0.774),
          section(s, f, 1, 0.774),
        )
        if (s > 0)
          plank(cedar, 0, section(s, f, 1, 0.78)[1], section(s, f, 1, 0.78)[2], 2 * abs(x) + 0.06, 0.093, 0.114)
      }
    }
    for (let j = -3; j < 4; j++)
      plank(j % 2 ? 0xae7243 : cedar, j * 0.149, 0.216, -0.02, 0.139, 0.04, 3.7 - abs(j) * 0.41)
    for (let f of [0.17, 0.38, 0.64, 0.86]) {
      const [w, y, z] = section(1, f, 0.947, 0.59)
      plank(oak, 0, y - 0.046, z, 2 * w, 0.089, 0.3)
      plank(0xe2a36b, 0, y, z, 2 * w, 0.023, 0.289)
      for (let s of sides) plank(iron, s * w * 0.86, y + 0.016, z, 0.056, 0.016, 0.057)
    }
    const mast = underSail ? 5.65 : 3.55 + (id % 3) * 0.59
    if (underSail || id % 3 !== 0) {
      beam(timber, [0, 0.15, -0.63], [0, mast, -0.63], 0.09, 0.046, 8, true)
      for (let i = 0; i < 6; i++)
        beam(rope, [0, 0.86 + 0.05 * i, -0.63], [0, 0.905 + 0.05 * i, -0.63], 0.093, 0.093, 8)
      for (let s of sides) beam(timber, [0, mast - 0.14, -0.63], section(s, 0.57, 0.97, 0.786), 0.014)
      beam(oak, [0, mast - 0.26, -0.63], [0, 1.01, -2.56], 0.013)
      beam(gold, [0, mast, -0.63], [0, mast + 0.16, -0.63], 0.076, 0.054, 7, true)
      const pennant = (t) => [sin(t * 6) * 0.113, mast - 0.16 - 0.107 * t, -0.62 + t * 1.27]
      for (let i = 0; i < 7; i++) {
        const p = pennant(i / 7),
          q = pennant((i + 1) / 7)
        quad(
          i === 1 ? ivory : id % 2 ? coral : paint,
          p,
          q,
          [q[0], q[1] - 0.48 * (1 - (i + 1) / 7), q[2]],
          [p[0], p[1] - 0.48 * (1 - i / 7), p[2]],
        )
      }
      if (underSail) {
        for (let s of sides) {
          let length = s > 0 ? 2.8 : 1.77,
            H = s > 0 ? 4.35 : 3.83
          let sail = (u, v) => [
            0.09 + 0.516 * sin(pi * u) * Math.pow(1 - v, 0.63) + u * 0.3 * (1 - v),
            1.11 + v * H + 0.18 * u * (1 - v),
            -0.63 + s * (0.084 + length * u * (1 - v)),
          ]
          for (let i = 0; i < 8; i++)
            for (let j = 0; j < 12; j++) {
              const u = i / 8,
                v = j / 12
              quad(
                j === 1 || j === 10 ? paint : j === 2 ? gold : ivory,
                sail(u, v),
                sail(u + 0.125, v),
                sail(u + 0.125, v + 1 / 12),
                sail(u, v + 1 / 12),
                [0.92, 0.93, 1, 0.97],
              )
            }
          beam(oak, sail(0, 0), sail(1, 0), 0.039)
          beam(rope, sail(1, 0), [0, 0.76, s === 1 ? 2.25 : -2.29], 0.017)
        }
        return build()
      }
      if (id % 2 === 1) {
        beam(oak, [0, 1.08, -0.62], [0.15, 1.23, 1.85], 0.05)
        beam(ivory, [0, 1.15, -0.62], [0.15, 1.3, 1.85], 0.117, 0.081, 9, true)
        for (let k = 1; k < 6; k++)
          beam(
            k % 2 ? rope : paint,
            [0.024 * k, 1.15 + 0.024 * k, -0.62 + k * 0.39],
            [0.024 * k, 1.15 + 0.024 * k, -0.56 + k * 0.39],
            0.127,
            0.127,
            9,
          )
        beam(oak, [0, mast - 0.12, -0.63], [0.15, 1.29, 1.85], 0.012)
      }
    }
    // Oar blades, net floats and a bent willow creel on the aft bench.
    for (let s of sides) {
      const shaft = [0.29 * s, 0.66, -1.36]
      beam(cedar, shaft, [0.63 * s, 0.72, 0.92], 0.041, 0.031, 6, true)
      plank(ivory, s * 0.246, 0.68, -1.542, 0.161, 0.063, 0.537, 0.17 * s)
      plank(paint, s * 0.23, 0.68, -1.762, 0.174, 0.072, 0.103, 0.17 * s)
      for (let f of [0.35, 0.62]) {
        const [x, y, z] = section(s, f, 1.075, 0.774)
        beam(rope, [x - 0.1 * s, y, z], [x + 0.09 * s, y - 0.18, z], 0.015)
        const c = f < 0.5 ? ivory : coral
        beam(c, [x + 0.052 * s, y - 0.06, z], [x + 0.052 * s, y - 0.19, z], 0.04, 0.108, 8)
        beam(c, [x + 0.052 * s, y - 0.19, z], [x + 0.052 * s, y - 0.36, z], 0.108, 0.088, 8, true)
        beam(paint, [x + 0.052 * s, y - 0.19, z], [x + 0.052 * s, y - 0.24, z], 0.11, 0.108, 8)
      }
    }
    const trap = (a, b) => [0.325 * cos(a), 0.73 + 0.341 * sin(a), 1.54 + 0.29 * b]
    for (let k = -2; k <= 2; k++)
      for (let j = 0; j < 10; j++)
        beam(k % 2 ? cedar : rope, trap((j * pi) / 10, k * 0.5), trap(((j + 1) * pi) / 10, k * 0.5), 0.02, 0.02, 4)
    for (let j = 0; j <= 10; j++) beam(timber, trap((j * pi) / 10, 1), trap((j * pi) / 10, -1), 0.015, 0.015, 4)
    beam(oak, [-0.21, 0.26, 0.091], [-0.21, 0.641, 0.091], 0.19, 0.226, 10, true)
    beam(iron, [-0.21, 0.62, 0.091], [-0.21, 0.66, 0.091], 0.235, 0.235, 10, true)
    if (id % 2 === 0) {
      const net = (u, v) => [
        0.71 + 0.44 * u + 0.132 * sin(pi * u),
        0.826 - u * u * 0.762 + 0.08 * cos(v * 5),
        0.1 + 1.23 * v + 0.136 * u * cos(4 * v),
      ]
      for (let k = 0; k <= 11; k++) {
        for (let i = 0; i < 6; i++) beam(rope, net(i / 6, k / 11), net((i + 1) / 6, k / 11), 0.01, 0.01, 3)
        if (k < 11)
          for (let i = 0; i <= 6; i++) beam(rope, net(i / 6, k / 11), net(i / 6, (k + 1) / 11), 0.01, 0.01, 3)
      }
    }
    beam(iron, [0, 0.87, -2.54], [0, 1.08, -2.54], 0.051, 0.052, 7, true)
    return build()
  }

  const waterline = -1.12
  // Soft elliptical occlusion, broken wakes and white scallops around the waterline.
  const wash = texture(512, (c, n) => {
    c.translate(n / 2, n / 2)
    const g = c.createRadialGradient(0, 0, 45, 0, 0, 249)
    g.addColorStop(0, '#092433d9')
    g.addColorStop(0.62, '#103943a4')
    g.addColorStop(1, '#12454a00')
    c.fillStyle = g
    c.fillRect(-256, -256, 512, 512)
    for (let i = 0; i < 140; i++) {
      const a = 2.39 * i,
        r = 136 + sin(143 * i) * 8 + i * 0.38
      c.beginPath()
      c.arc(0, 0, r, a, a + 0.033 + 0.15 * (0.5 + 0.5 * sin(i * 3.39)))
      c.strokeStyle = i % 3 ? '#c0fff796' : '#ffffffdb'
      c.lineWidth = 1 + (i % 4)
      c.stroke()
    }
  })
  const waveMat = new T.MeshBasicMaterial({
    map: wash,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  })
  const wake = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-pi / 2), waveMat, 17)
  wake.frustumCulled = false
  wake.renderOrder = 3
  scene.add(wake)
  const hawser = new T.InstancedMesh(
    new T.CylinderGeometry(1, 1, 1, 6, 1, true),
    new T.MeshLambertMaterial({ color: rope }),
    100,
  )
  hawser.frustumCulled = false
  scene.add(hawser)
  const move = new T.Object3D(),
    up = new T.Vector3(0, 1, 0)
  const docked = [
    [-33, 14.12, 0.4, teal],
    [-25.8, 13.55, -0.32, indigo],
    [-19.44, 16, 0.9, coral],
    [-13.8, 13.83, 0.14, teal],
    [-6.5, 14.1, -0.32, indigo],
    [6.04, 14.5, 0.15, teal],
    [10.8, 13.86, -0.1, coral],
    [15.62, 15.43, 0.67, indigo],
    [21.22, 14.23, 0.31, teal],
    [26.44, 14.18, 0.68, coral],
  ]
  for (let [i, [x, z, yaw, paint]] of docked.entries()) {
    const o = skiff(i, paint, false)
    const anchor = 4 * Math.round((x - 2.49 * sin(yaw) - 2) / 4) + 2
    floats.push({ o, x, z, yaw, anchor })
  }
  for (let [i, [x, z, speed, size, paint]] of [
    [-39, 41, 0.31, 1.55, indigo],
    [-21, 32, -0.38, 1.2, coral],
    [-9, 59, 0.25, 1.69, teal],
    [8, 39, -0.48, 1.11, gold],
    [29, 53, 0.56, 1.7, indigo],
    [45, 44, -0.26, 1.45, coral],
    [57, 63, 0.41, 1.22, teal],
  ].entries()) {
    const o = skiff(i, paint, true)
    o.scale.setScalar(size)
    drift.push({ o, x, z, speed, size })
  }
  function foam(o, id, t) {
    move.position.copy(o.position)
    move.position.y = waterline + 0.017
    move.rotation.set(0, o.rotation.y, 0)
    move.scale.set(3.57 + 0.18 * sin(t + id), 1, 8.21 + 0.12 * sin(t * 1.26 + id)).multiplyScalar(o.scale.x)
    move.updateMatrix()
    wake.setMatrixAt(id, move.matrix)
  }
  return (t) => {
    floats.forEach(({ o, x, z, yaw, anchor }, i) => {
      o.position.set(
        x + 0.081 * sin(t * 0.83 + i),
        waterline + 0.047 * sin(t * 1.57 + i),
        z + 0.107 * cos(t * 0.94 + i),
      )
      o.rotation.set(0.016 * sin(t * 1.49 + i), yaw + 0.044 * sin(t * 0.59 + i), 0.043 * cos(t * 1.08 + i), 'YXZ')
      A.set(anchor, 0.635, 9.74)
      B.set(0, 1.045, -2.54).applyQuaternion(o.quaternion).add(o.position)
      C.copy(A)
      for (let j = 0; j < 10; j++) {
        const f = (j + 1) * 0.1
        D.lerpVectors(A, B, f)
        D.y -= 1.24 * f * (1 - f)
        move.position.lerpVectors(C, D, 0.5)
        move.scale.set(0.022, C.distanceTo(D) + 0.003, 0.022)
        C.subVectors(D, C).normalize()
        move.quaternion.setFromUnitVectors(up, C)
        move.updateMatrix()
        hawser.setMatrixAt(i * 10 + j, move.matrix)
        C.copy(D)
      }
      foam(o, i, t)
    })
    drift.forEach(({ o, x, z, speed }, i) => {
      const f = t * speed * 0.088
      o.position.set(x + 9 * sin(f), waterline + 0.077 * sin(t * 1.29 + i), z + 3 * cos(f))
      o.rotation.set(
        0.015 * sin(t * 1.15 + i),
        Math.atan2(-9 * speed * cos(f), 3 * speed * sin(f)),
        0.046 * cos(t * 0.86 + i),
        'YXZ',
      )
      foam(o, i + 10, t)
    })
    wake.instanceMatrix.needsUpdate = hawser.instanceMatrix.needsUpdate = true
  }
}
