// 走動時才出現的人和小物件。它們放在自己的圖層，停下來時只重畫身邊一小塊。
import { coarser } from './tiers.js';
import { T } from './kit.js';
import { LAYER } from './critters.js';

const { min, max } = Math;
// 影子壓在地上只看得出輪廓，用不著本體那幾萬個三角形。併掉一公分半左右以內的頂點，沿用原來那份頂點。
const thin = new WeakMap();
const plain = (a) => {
  const out = new Float32Array(a.count * 3);
  for (let i = 0; i < a.count; i++) (out[i * 3] = a.getX(i)), (out[i * 3 + 1] = a.getY(i)), (out[i * 3 + 2] = a.getZ(i));
  return out;
};
function outline(geo) {
  const count = geo.index?.count ?? 0,
    { position, normal } = geo.attributes;
  if (count < 24000 || !normal || geo.morphAttributes.position) return geo;
  if (thin.has(geo)) return thin.get(geo);
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  const { center, radius } = geo.boundingSphere,
    list = coarser({ position: plain(position), normal: plain(normal), index: geo.index.array }, radius / 65, radius, center.toArray());
  const less = list.length && list.length < count * 0.72 ? new T.BufferGeometry() : geo;
  if (less !== geo) {
    Object.assign(less.attributes, geo.attributes);
    less.setIndex(new T.BufferAttribute(list instanceof Array ? new Uint32Array(list) : list, 1));
    less.boundingSphere = geo.boundingSphere;
  }
  thin.set(geo, less);
  return less;
}
const viewport = new T.Vector4();

// 影子。城裡的陰影圖不必為了一個人每幀重畫，做法和廣場的小動物相同：把同一個姿勢沿陽光壓到地面。
// 腳下是斜坡時壓到斜面上。原本就在陰影裡的地方不再加深。
function silhouette(shared) {
  const m = new T.ShadowMaterial({ color: 0x17161f, opacity: 0.62, transparent: true, depthWrite: true, depthFunc: T.LessDepth, side: T.DoubleSide, forceSinglePass: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader
      .replace('void main() {', 'uniform vec3 sunlight,foot,slope;\nvoid main() {')
      .replace(
        '#include <project_vertex>',
        `vec4 worldPosition=vec4(transformed,1.);
#ifdef USE_INSTANCING
worldPosition=instanceMatrix*worldPosition;
#endif
worldPosition=modelMatrix*worldPosition;
worldPosition.xyz-=sunlight*max(0.,dot(worldPosition.xyz-foot,slope))/max(.26,dot(sunlight,slope));
worldPosition.xyz-=slope*(dot(worldPosition.xyz-foot,slope)-.0055);
vec4 mvPosition=viewMatrix*worldPosition;
gl_Position=projectionMatrix*mvPosition;`,
      )
      .replace('#include <worldpos_vertex>', '// 取樣點往太陽挪一點，免得地面自己的陰影混進來。\nworldPosition.xyz+=sunlight*.14;');
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'uniform highp mat4 projectionMatrix;\nuniform vec3 foot,slope;\nuniform vec2 frameSize;\nvoid main() {')
      .replace('( 1.0 - getShadowMask() )', 'getShadowMask()')
      .replace(
        /\}\s*$/,
        `  // 每個像素只看位置算深度，身體各部位重疊時只暗一次。
  vec2 at=gl_FragCoord.xy/frameSize*2.-1.;
  vec3 ray=vec3((at.x+projectionMatrix[2][0])/projectionMatrix[0][0],(at.y+projectionMatrix[2][1])/projectionMatrix[1][1],-1.);
  float gone=.9985*dot(foot+slope*.0055-cameraPosition,slope)/dot((vec4(ray,0.)*viewMatrix).xyz,slope);
  gl_FragDepth=.5+.5*(projectionMatrix[3][2]/gone-projectionMatrix[2][2]);
}`,
      );
  };
  m.customProgramCacheKey = () => 'floor43-hero-silhouette';
  return m;
}

// root 底下的網格都歸這個人。wide、tall 是身體大約的半寬和高度。
export function createFigure(root, { wide = 0.8, tall = 2 } = {}) {
  const shared = {
      sunlight: { value: new T.Vector3(0, 1, 0) },
      foot: { value: new T.Vector3() },
      slope: { value: new T.Vector3(0, 1, 0) },
      frameSize: { value: new T.Vector2(1, 1) },
    },
    dark = silhouette(shared),
    probe = new T.Vector3(),
    shades = [];
  return {
    root,
    slope: shared.slope.value,
    // 把還沒整理過的網格移到走動的圖層，各配一片影子。
    dress(parent = root) {
      const fresh = [];
      parent.traverse((o) => o.isMesh && !o.userData.live && fresh.push(o));
      for (const o of fresh) {
        let shade;
        if (o.isSkinnedMesh) {
          shade = new T.SkinnedMesh(outline(o.geometry), dark);
          shade.bind(o.skeleton, o.bindMatrix);
        } else if (o.isInstancedMesh) {
          shade = new T.InstancedMesh(o.geometry, dark, o.count);
          shade.instanceMatrix = o.instanceMatrix;
        } else shade = new T.Mesh(outline(o.geometry), dark);
        shade.position.copy(o.position);
        shade.quaternion.copy(o.quaternion);
        shade.scale.copy(o.scale);
        shade.renderOrder = -1;
        o.parent.add(shade);
        shades.push(shade);
        for (const m of [o, shade]) {
          m.layers.set(LAYER);
          m.castShadow = false;
          m.receiveShadow = true;
          m.frustumCulled = false;
          // 畫到縮小的畫面時，像素數跟著目前的畫布。
          if (m === shade) m.onBeforeRender = (renderer) => renderer.getCurrentViewport(viewport) && shared.frameSize.value.set(viewport.z, viewport.w);
          // 不寫入靜態的陰影和間接光。
          m.userData.live = m.userData.lively = true;
        }
      }
    },
    // 離得遠時影子小得看不清，不必把整個模型再畫一遍。
    cast(on) {
      for (const m of shades) m.visible = on;
    },
    // lift 是飛在離地多高，影子仍落在地上。
    plant({ x, y, z }, yaw, sun, lift = 0) {
      root.position.set(x, y + lift, z);
      root.rotation.y = yaw;
      shared.foot.value.set(x, y, z);
      shared.sunlight.value.copy(sun.position).sub(sun.target.position).normalize();
    },
    // 人和影子在畫面上佔的範圍，單位為畫面比例。停下來時只重畫這一塊。整個在鏡頭後面時傳回 null。
    // 範圍上附著 root 和身形，走動時抗鋸齒靠它把上一幀的人對齊到現在的位置。
    patch(view) {
      const s = shared.sunlight.value,
        { x, y, z } = root.position,
        reach = tall / max(0.26, s.y),
        box = [1, 1, 0, 0];
      let behind = 0;
      for (let i = 0; i < 12; i++) {
        const far = i > 7;
        probe
          .set(x + (i & 1 ? wide : -wide) - (far ? s.x * reach : 0), y + (!far && i & 4 ? tall : -0.2), z + (i & 2 ? wide : -wide) - (far ? s.z * reach : 0))
          .applyMatrix4(view.matrixWorldInverse);
        if (probe.z > -0.2) {
          behind++;
          continue;
        }
        probe.applyMatrix4(view.projectionMatrix);
        box[0] = min(box[0], probe.x / 2 + 0.5);
        box[1] = min(box[1], probe.y / 2 + 0.5);
        box[2] = max(box[2], probe.x / 2 + 0.5);
        box[3] = max(box[3], probe.y / 2 + 0.5);
      }
      if (behind === 12) return null;
      const shape = { root, wide, tall };
      if (behind) return Object.assign([0, 0, 1, 1], shape);
      const [a, b, c, d] = box.map((v) => min(1, max(0, v)));
      return a < c && b < d ? Object.assign([a, b, c, d], shape) : null;
    },
    dispose() {
      root.removeFromParent();
      dark.dispose();
    },
  };
}
// 腳下的坡度，影子沿著它鋪。
export function tilt(slope, heightAt, { x, y, z }) {
  const e = 0.5,
    h = (dx, dz) => heightAt({ x: x + dx, z: z + dz }) ?? y;
  return slope.set(h(-e, 0) - h(e, 0), 2 * e, h(0, -e) - h(0, e)).normalize();
}
