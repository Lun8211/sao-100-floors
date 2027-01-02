import { T } from './kit.js';
import { center, step, apron } from './layout.js';
import { noise } from './sky.js';

// 倒影只取兩個近景的建築，避免再畫整張地圖。
export function mirrorLayer(root) {
  root.traverse((o) => {
    if (o.isMesh) o.layers.enable(2);
  });
}
export function optics(renderer, scene, project, draw) {
  // 把近裁面斜貼在反射面上。使用全域裁切面會讓每種材質多編一份著色器。
  function clipBelow(camera) {
    cut.copy(surface).applyMatrix4(camera.matrixWorldInverse);
    slope.set(cut.normal.x, cut.normal.y, cut.normal.z, cut.constant);
    const e = camera.projectionMatrix.elements;
    corner.set(
      (Math.sign(slope.x) + e[8]) / e[0],
      (Math.sign(slope.y) + e[9]) / e[5],
      -1,
      (1 + e[10]) / e[14],
    );
    slope.multiplyScalar(2 / slope.dot(corner));
    e[2] = slope.x;
    e[6] = slope.y;
    e[10] = slope.z + 1;
    e[14] = slope.w;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  // 廣場只有圓台會反光。只畫圓台佔的那一塊，解析度和取樣位置都不變。
  const rim = new T.Vector3(), previous = new T.Vector3(), edge = new T.Vector3();
  const portal = Array.from({ length: 4 }, () => new T.Plane());
  const uncropped = new T.Matrix4();
  function trimTo(o, radius) {
    let lowSum = Infinity, highSum = -Infinity, lowDiff = Infinity, highDiff = -Infinity;
    let x0 = 1,
      x1 = -1,
      y0 = 1,
      y1 = -1;
    const project = (point) => {
      edge.copy(point).applyMatrix4(mirror.projectionMatrix);
      lowSum = Math.min(lowSum, edge.x + edge.y);
      highSum = Math.max(highSum, edge.x + edge.y);
      lowDiff = Math.min(lowDiff, edge.x - edge.y);
      highDiff = Math.max(highDiff, edge.x - edge.y);
      x0 = Math.min(x0, edge.x);
      x1 = Math.max(x1, edge.x);
      y0 = Math.min(y0, edge.y);
      y1 = Math.max(y1, edge.y);
    };
    // 近裁面穿過圓台時裁掉鏡頭後面的弧，保留交點。外接多邊形包住整個圓台。
    const near = -mirror.near;
    radius /= Math.cos(Math.PI / 32);
    for (let i = 0; i <= 32; i++) {
      const a = (i * Math.PI) / 16;
      rim.set(o.x + Math.cos(a) * radius, o.y, o.z + Math.sin(a) * radius);
      rim.applyMatrix4(mirror.matrixWorldInverse);
      if (i && (previous.z <= near) !== (rim.z <= near)) {
        previous.lerp(rim, (near - previous.z) / (rim.z - previous.z));
        project(previous);
      }
      if (rim.z <= near) project(rim);
      previous.copy(rim);
    }
    if (x0 > x1 || y0 > y1) return false;
    // 水紋會讓取樣偏移約百分之二，邊緣多留一些。
    const { width: w, height: h } = pass;
    const px = (v, n) => T.MathUtils.clamp(((v + 1) / 2) * n, 0, n);
    const left = Math.floor(px(x0 - 0.05, w)),
      right = Math.ceil(px(x1 + 0.05, w)),
      low = Math.floor(px(y0 - 0.05, h)),
      high = Math.ceil(px(y1 + 0.05, h));
    if (right - left < 1 || high - low < 1) return false;
    // 裁掉反射矩形四角。半平面使用裁切前的投影，水紋兩軸各留 0.05。
    const v = uncropped.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse).elements;
    const plane = (i, a, b, c) => {
      const dot = (k) => a*v[k] + b*v[k+1] + c*v[k+3];
      portal[i].setComponents(dot(0), dot(4), dot(8), dot(12)).normalize();
    };
    plane(0, 1, 1, 0.1-lowSum);
    plane(1, -1, -1, 0.1+highSum);
    plane(2, 1, -1, 0.1-lowDiff);
    plane(3, -1, 1, 0.1+highDiff);
    pass.viewport.set(left, low, right - left, high - low);
    pass.scissor.copy(pass.viewport);
    pass.scissorTest = true;
    const e = mirror.projectionMatrix.elements,
      sx = w / (right - left),
      sy = h / (high - low);
    const tx = sx - 1 - (2 * left * sx) / w,
      ty = sy - 1 - (2 * low * sy) / h;
    for (let c = 0; c < 16; c += 4) {
      e[c] = sx * e[c] + tx * e[c + 3];
      e[c + 1] = sy * e[c + 1] + ty * e[c + 3];
    }
    mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
    return true;
  }
  const mirror = new T.PerspectiveCamera(),
    eye = new T.Vector3(),
    forward = new T.Vector3();
  const surface = new T.Plane(new T.Vector3(0, 1, 0), 0),
    cut = new T.Plane(),
    slope = new T.Vector4(),
    corner = new T.Vector4();
  const pass = new T.WebGLRenderTarget(640, 360, { depthBuffer: true });
  const uniforms = {
    reflected: { value: null },
    mode: { value: 0 },
    planeLevel: { value: 0 },
    origin: { value: new T.Vector3() },
    eye: { value: eye },
  };
  return {
    uniforms,
    update(camera, id, size) {
      const gate = id === 'S03' || id === 'S05',
        plaza = id === 'C01';
      uniforms.mode.value = gate ? 2 : plaza ? 1 : 0;
      const height = plaza ? 0.642 : 0.032;
      uniforms.planeLevel.value = height;
      if ((!plaza && !gate) || camera.position.y <= height || camera.position.y > 50) {
        uniforms.mode.value = 0;
        return;
      }
      const o = uniforms.origin.value;
      if (gate) o.set(center[0] - Math.sin(step) * 60, height, center[2] + Math.cos(step) * 60);
      else o.set(0, height, 0);
      if (o.distanceTo(camera.position) > (plaza ? 42 : 190)) {
        uniforms.mode.value = 0;
        return;
      }
      eye.copy(camera.position);
      mirror.copy(camera, false);
      mirror.position.y = 2 * height - eye.y;
      camera.getWorldDirection(forward);
      forward.y *= -1;
      mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      mirror.up.y *= -1;
      mirror.lookAt(forward.add(mirror.position));
      mirror.layers.set(2);
      mirror.updateMatrixWorld();
      pass.setSize(Math.min(size.x, 832), Math.min(size.y, 648));
      pass.viewport.set(0, 0, pass.width, pass.height);
      pass.scissorTest = false;
      if (plaza && !trimTo(o, 4.6)) {
        uniforms.mode.value = 0;
        return;
      }
      surface.constant = -height - 0.008;
      clipBelow(mirror);
      project(mirror, true, plaza ? portal : null);
      const previous = renderer.getRenderTarget(),
        auto = renderer.shadowMap.autoUpdate;
      try {
        renderer.shadowMap.autoUpdate = false;
        renderer.setRenderTarget(pass);
        draw(mirror, true);
        uniforms.reflected.value = pass.texture;
      } finally {
        renderer.setRenderTarget(previous);
        renderer.shadowMap.autoUpdate = auto;
      }
    },
  };
}
export const glaze = `

uniform float mode,planeLevel;
uniform vec3 eye,origin;
uniform sampler2D reflected;
${noise}
vec3 reflectFloor(vec3 rgb,vec2 st,vec3 pt){
 if(mode<.5)return rgb;
 vec3 d=pt-origin;
 bool sea=mode>1.5;
 float mask=sea?length(vec2(dot(d.xz,vec2(.309017,.951057))/${apron.radius.toFixed(2)},dot(d.xz,vec2(.951057,-.309017))/${(apron.depth + 0.67).toFixed(2)})):length(d.xz)/4.52;
 if(mask>1.005||abs(pt.y-planeLevel)>(sea?.071:.014))return rgb;
 vec2 texel=d.xz*(sea?.56:2.8);
 float q=fbm(texel);
 float pore=noise(texel*56.);
 float wet=sea?smoothstep(.17,.54,q+pore*.18):.81;
 // 門檻中央留出可站立的乾燥石板。
 if(sea){
    float across=dot(d.xz,vec2(.309017,.951057));
    float along=dot(d.xz,vec2(-.951057,.309017));
    wet*=smoothstep(.71,1.22,length(vec2(across/10.,(along-4.)/6.9))+.12*(q-.5));
 }
 vec2 warp=vec2(pore-.5,noise(texel*9.)-.5)*.006+vec2(q-.5,noise(texel*1.8)-.5)*.012;
 warp*=sea?.59:.78;
 vec2 src=vec2(1.-st.x,st.y)+warp;
 vec3 m=texture2D(reflected,src).rgb*.5;
 m+=texture2D(reflected,src+vec2(.001,.002)).rgb*.25;
 m+=texture2D(reflected,src-vec2(.001,.002)).rgb*.25;
 float fresnel=pow(1.-clamp(normalize(eye-pt).y,0.,1.),3.);
 return mix(rgb*(sea?mix(1.2,.97,wet):1.),m,wet*clamp(.32+.72*fresnel,.12,.73));
}
`;
