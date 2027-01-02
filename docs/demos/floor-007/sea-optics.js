// sea-optics.js — 海岸水面（floor-007）：① 海底折射 ② 焦散 ③ 菲涅爾倒影 ④ 橋墩與岸壁泡沫 ⑤ 日光碎閃。
// 倒影分兩檔：桌機用平面鏡像（海面 640x360、鹽田 512x288，鏡頭不動就沿用上一張）；手機與省電檔反射天空色，不多畫一遍場景。
import { HARBOUR_PIER, BRIDGE } from './map-sites.js';

/** 泡沫圍繞的水中構造：中心與半寬（公尺）。 */
export const SEA_PIERS = Object.freeze([
  [HARBOUR_PIER.x, (HARBOUR_PIER.z0 + HARBOUR_PIER.z1) / 2, HARBOUR_PIER.half, (HARBOUR_PIER.z1 - HARBOUR_PIER.z0) / 2],
  [BRIDGE.x, (BRIDGE.z0 + BRIDGE.z1) / 2, BRIDGE.half, (BRIDGE.z1 - BRIDGE.z0) / 2],
]);
export const boxDistance = (x, z, [cx, cz, hx, hz]) => { const a = Math.abs(x - cx) - hx, b = Math.abs(z - cz) - hz; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0); };

export function createSeaOptics(THREE, noise) {
  const f = (v) => Number(v).toFixed(2), uniforms = { uOpNoise: { value: noise }, uOpTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(0xffffff) }, uSkyLow: { value: new THREE.Color(0xc4d6da) }, uSkyHigh: { value: new THREE.Color(0x7fb0cc) } };
  const HEAD = 'uniform sampler2D uOpNoise, uMirror; uniform mat4 uMirrorMat; uniform float uOpTime, uMirrorOn; uniform vec3 uSunDir, uSunCol, uSkyLow, uSkyHigh;';
  const W = 'vec3 opW = cameraPosition - vViewPosition * mat3(viewMatrix);';
  // 倒影與閃光共用：兩層反向漂移的雜訊當細波法線
  const shine = (ripple, glitter) => `{ ${W} vec3 V = normalize(cameraPosition - opW); float dist = length(cameraPosition - opW);
      vec2 n1 = texture2D(uOpNoise, opW.xz * .021 + uOpTime * vec2(.006, .004)).rg - .5, n2 = texture2D(uOpNoise, opW.zx * .057 - uOpTime * vec2(.009, .007)).rg - .5;
      float calm = 1.0 / (1.0 + dist * .04); vec3 N = normalize(vec3((n1.x + n2.x) * ${ripple} * calm, 1.0, (n1.y + n2.y) * ${ripple} * calm)); // 越遠波面越平，倒影不碎成色塊
      float fres = .03 + .97 * pow(1.0 - max(dot(N, V), 0.0), 5.0); vec3 R = reflect(-V, N);
      vec3 refl = mix(uSkyLow, uSkyHigh, smoothstep(0.0, .55, R.y));
      #ifdef USE_SEA_MIRROR
      if (uMirrorOn > 0.0) { vec4 mp = uMirrorMat * vec4(opW, 1.0); refl = mix(refl, texture2D(uMirror, mp.xy / mp.w + N.xz * .05).rgb, uMirrorOn); }
      #endif
      outgoingLight = mix(outgoingLight, refl, clamp(fres, 0.0, .72));
      vec3 H = normalize(V + uSunDir); vec3 gn = normalize(vec3((n1.x + n2.y) * .5, 1.0, (n1.y + n2.x) * .5));
      float spark = step(.80, texture2D(uOpNoise, opW.xz * .31 + uOpTime * .013).b) * .8 + .2;
      outgoingLight += uSunCol * pow(max(dot(gn, H), 0.0), 260.0) * spark * ${glitter} * smoothstep(3.0, 30.0, dist); }
      #include <opaque_fragment>`;
  const mirrors = [];
  function attach(m, { mirror = null, ripple = '.30', glitter = '1.6', bed = null, tag }) {
    const prev = m.onBeforeCompile, own = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey : null, base = own ? null : prev.toString(), mu = mirror?.uniforms ?? { uMirror: { value: null }, uMirrorMat: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 } };
    m.userData.noPatina = true; if (mirror) m.defines = { ...m.defines, USE_SEA_MIRROR: 1 };
    m.onBeforeCompile = function (s, r) { prev.call(this, s, r); Object.assign(s.uniforms, uniforms, mu);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <opaque_fragment>', shine(ripple, glitter));
      if (bed) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', `${bed}\n#include <roughnessmap_fragment>`); };
    m.customProgramCacheKey = () => (own ? own.call(m) : base) + '|f007-optics-' + tag; m.needsUpdate = true;
  }
  // 海底：視線折射後取白沙與礁石；焦散用 3x3 矩陣逐層旋轉同一組波
  const bed = `{ ${W} vec3 V = normalize(cameraPosition - opW); float clear = exp(-depthM * .62);
      vec2 b = opW.xz - V.xz / max(V.y, .25) * depthM * .75; float rock = smoothstep(.52, .70, texture2D(uOpNoise, b * .011).r * .65 + texture2D(uOpNoise, b * .037).g * .35);
      diffuseColor.rgb *= mix(1.0, .66, rock * clear * smoothstep(.12, .8, depthM));
      mat3 cm = mat3(-2.0, -1.0, 2.0, 3.0, -2.0, 1.0, 1.0, 2.0, 2.0); vec3 cp = vec3(b * .16, uOpTime * .12); float ca = 1.0;
      for (int i = 0; i < 3; i++) { cp = cm * cp * .42; ca = min(ca, length(.5 - fract(cp))); }
      diffuseColor.rgb += pow(ca, 5.0) * 9.0 * clear * smoothstep(.05, .5, depthM) * vec3(.34, .42, .38);
      float pier = 1e3; vec2 pq;
      ${SEA_PIERS.map(([x, z, a, c]) => `pq = abs(opW.xz - vec2(${f(x)}, ${f(z)})) - vec2(${f(a)}, ${f(c)}); pier = min(pier, length(max(pq, 0.0)) + min(max(pq.x, pq.y), 0.0));`).join('\n      ')}
      float edge = texture2D(uOpNoise, opW.xz * .06 + uOpTime * .01).r;
      diffuseColor.rgb *= 1.0 - .34 * (1.0 - smoothstep(0.0, 1.5, pier));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.93, .95, .94), smoothstep(.45 + .25 * edge, .0, abs(pier - .42 - .22 * sin(uOpTime * .9 + opW.z * .4))) * smoothstep(.35, .7, edge) * .8); }`;

  /** 平面鏡像：鏡頭翻到水面下，斜切近平面擋掉水下物件；圖層 3 只留大塊，小物不進倒影。 */
  function createMirror(y, w, h) {
    const target = new THREE.WebGLRenderTarget(w, h), cam = new THREE.PerspectiveCamera(), last = new THREE.Matrix4().makeScale(0, 0, 0), p = new THREE.Plane(), q = new THREE.Vector4(), c = new THREE.Vector4(), look = new THREE.Vector3(); cam.layers.set(3); cam.matrixAutoUpdate = true;
    const mir = { y, target, cam, draws: 0, uniforms: { uMirror: { value: target.texture }, uMirrorMat: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 } },
      render(renderer, scene, camera, hide) {
        if (last.equals(camera.matrixWorld)) return false; last.copy(camera.matrixWorld);
        const e = camera.matrixWorld.elements; cam.position.set(e[12], 2 * y - e[13], e[14]); look.set(e[12] - e[8], 2 * y - (e[13] - e[9]), e[14] - e[10]); cam.up.set(e[4], -e[5], e[6]); cam.lookAt(look);
        cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.projectionMatrix.copy(camera.projectionMatrix);
        mir.uniforms.uMirrorMat.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
        p.normal.set(0, 1, 0); p.constant = -(y + .03); p.applyMatrix4(cam.matrixWorldInverse); c.set(p.normal.x, p.normal.y, p.normal.z, p.constant); const m = cam.projectionMatrix.elements;
        q.set((Math.sign(c.x) + m[8]) / m[0], (Math.sign(c.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]); c.multiplyScalar(2 / c.dot(q)); m[2] = c.x; m[6] = c.y; m[10] = c.z + 1; m[14] = c.w; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
        const shadow = renderer.shadowMap.needsUpdate, before = renderer.getRenderTarget(), vis = hide.map((o) => o.visible); hide.forEach((o) => { o.visible = false; });
        renderer.shadowMap.needsUpdate = false; const n = renderer.info.render.calls; renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(before); mir.draws = renderer.info.render.calls - n;
        renderer.shadowMap.needsUpdate = shadow; hide.forEach((o, i) => { o.visible = vis[i]; }); mir.uniforms.uMirrorOn.value = 1; return true;
      } };
    mirrors.push(mir); return mir;
  }
  /** 進倒影的物件：燈、天空、包圍球半徑 6 公尺以上的網格。 */
  function tagLayers(scene, skip = []) {
    scene.traverse((o) => {
      if (o.isLight) { o.layers.enable(3); return; }
      if (!o.isMesh || o.isSkinnedMesh || skip.includes(o)) return;
      const owner = o.isInstancedMesh ? o : o.geometry; if (!owner.boundingSphere) owner.computeBoundingSphere();
      if (owner.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() > 6) o.layers.enable(3);
    });
  }
  return { uniforms, attach, bed, createMirror, tagLayers, mirrors,
    setSky(dir, sun, strength, fog, high) { uniforms.uSunDir.value.set(...dir).normalize(); uniforms.uSunCol.value.set(sun).multiplyScalar(strength); uniforms.uSkyLow.value.copy(fog); uniforms.uSkyHigh.value.set(high); } };
}
