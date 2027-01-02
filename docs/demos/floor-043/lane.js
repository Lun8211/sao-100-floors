import { T } from './kit.js';
import { chestnut } from './joinery.js';

// 共享倒角石塊，平面保留硬邊，角點過渡到斜面。
export const wornBlock = new T.BoxGeometry(1, 1, 1, 3, 3, 3);
const vertices = wornBlock.attributes.position;
for (let i = 0; i < vertices.count; i++) {
  const v = new T.Vector3().fromBufferAttribute(vertices, i);
  const outer = v.toArray().filter((x) => Math.abs(x) > 0.48).length;
  const edge = [0, 0.0, 0.009, 0.017][outer];
  vertices.setXYZ(
    i,
    ...v
      .toArray()
      .map((x, k) => Math.sign(x) * (0.5 - (Math.abs(x) > 0.48 ? edge : 0.036) * (k === 1 ? 1.7 : 1))),
  );
}
wornBlock.computeVertexNormals();
// 梁柱按構件長軸鋪木紋，鐵件按各自表面附著鏽斑。
export const oakBeam = chestnut.clone();
oakBeam.bumpScale = 0.021;
oakBeam.roughness = 0.76;
oakBeam.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace(
    '#include <uv_vertex>',
    `
   #include <uv_vertex>
   vec3 dims=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
   vec3 pos=position*dims;
   vec2 knots=abs(normal.y)>.6?pos.xz:abs(normal.z)>.6?pos.xy:pos.zy;
   vec2 along=abs(normal.y)>.6?dims.xz:abs(normal.z)>.6?dims.xy:dims.zy;
   if(along.y>along.x) knots=knots.yx;
   vBumpMapUv=vMapUv=knots*vec2(.49,1.163)+instanceMatrix[3].xz;`,
  );
  s.fragmentShader = s.fragmentShader.replace(
    '#include <map_fragment>',
    `
   #include <map_fragment>
   float rings=texture2D(map,vMapUv*vec2(.431,.292)).r;
   float rough=texture2D(map,vMapUv*vec2(.226,.786)+rings*.031).g;
   float waterline=smoothstep(.32,.76,.58*rough+.42*rings);
   diffuseColor.rgb*=.37+waterline*.95;
   diffuseColor.rgb+=vec3(.12,.101,.07)*smoothstep(.56,.81,rings*.41+rough*.59);
 `,
  );
};
