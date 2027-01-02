// 菁英的顏色：在著色器裡把色相轉一個角度，灰的還是灰的，明暗不變；shade 再整個壓暗。模型與貼圖都用原本的。
// 只改材質的程式碼，不需要匯入 three.js。適用有 map_fragment 的內建材質（MeshStandard、MeshLambert 等）。
const CODE = `uniform vec2 uTurn;
uniform float uShade;
vec3 eliteColor(vec3 own) {
  vec3 axis = vec3(.57735); float light = dot(own,vec3(.2126,.7152,.0722));
  vec3 turned = max(own*uTurn.x+cross(axis,own)*uTurn.y+axis*dot(axis,own)*(1.0-uTurn.x),vec3(0.0));
  return turned*uShade*light/max(.001,dot(turned,vec3(.2126,.7152,.0722)));
}
`;

export function createEliteLook() {
  const turn = { value: { x: 1, y: 0 } }, shade = { value: 1 }, done = new WeakSet();
  return {
    /** 讓這個材質跟著 wear 變色。材質要是這一隻自己的；原本的 onBeforeCompile 會照跑。
        glow：自發光（emissive）也一起變；夜裡靠自發光才看得清楚的魔物要開，否則晚上會露出原本的顏色 */
    add(material, { glow = false } = {}) {
      if (done.has(material)) return;
      done.add(material);
      const before = material.onBeforeCompile, key = material.customProgramCacheKey?.bind(material);
      material.onBeforeCompile = (shader, renderer) => {
        before?.call(material, shader, renderer);
        shader.uniforms.uTurn = turn;
        shader.uniforms.uShade = shade;
        shader.fragmentShader = CODE + shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb = eliteColor(diffuseColor.rgb);');
        if (glow) shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance = eliteColor(totalEmissiveRadiance);');
      };
      material.customProgramCacheKey = () => (key?.() ?? '') + 'elite-look' + (glow ? '-glow' : '');
      material.needsUpdate = true;
    },
    /** hue 弧度，shade 0–1；wear() 變回原本的顏色。不會重新編譯 */
    wear(hue = 0, dark = 1) { turn.value.x = Math.cos(hue); turn.value.y = Math.sin(hue); shade.value = dark; },
  };
}
