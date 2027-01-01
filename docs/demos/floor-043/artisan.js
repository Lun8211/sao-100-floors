import { T, pi, tau, sin, cos, random, canvas, Batch, metal, ball, round, mesh, unframe } from './kit.js';
import { shared, positions, resume } from './chance.js';
import { ask } from './crew.js';
import { N, sheet, grainDraws, draws, slab } from './sheets.js';

// 以相同的可平鋪噪聲生成色澤、凹凸和粗糙度。開場時整張圖都在背景畫，主執行緒只負責貼上。
const rng = shared('artisan', 4301),
  noise = rng.seed();
rng.skip(grainDraws);
// 第一幀之前全部填好。進場後才需要的材質當場完成。
let open = [];
const backlog = [];
export async function painted() {
  const list = open ?? [];
  open = null;
  await Promise.all([...list, ...backlog.splice(0)]);
}
// 晚一步才搭的區域從固定的位置取亂數，花色和紋理不受搭建先後影響。逐像素的部分同樣交給背景。
export function apartFrom(spots, make) {
  const before = open,
    now = positions();
  open = [];
  resume(spots);
  try {
    return make();
  } finally {
    backlog.push(...open);
    open = before;
    resume(now);
  }
}
function tex(c, srgb = false) {
  const t = new T.CanvasTexture(c.canvas);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  return t;
}
export function paint(type, scale, rough = 0.78, metalness = 0.02, options = {}) {
  const { nx = 1, ny = 1, draw, motif, stagger = true } = options;
  const layers = [sheet(N), sheet(N)],
    [c, relief] = layers;
  const input = { type, nx, ny, stagger, motif, noise, seed: rng.seed() },
    [cells, specks] = draws(input);
  rng.skip(cells);
  input.grit = rng.seed();
  rng.skip(specks);
  const fill = (out) =>
    [out.alb, out.bump].forEach((data, i) => layers[i].putImageData(new ImageData(data, N, N), 0, 0));
  // 自帶圖案的無法交給背景。
  if (open) open.push((draw ? Promise.resolve().then(() => slab(input, draw)) : ask('sheet', input)).then(fill));
  else fill(slab(input, draw));
  const detail = tex(relief);
  const mat = new T.MeshStandardMaterial({
    map: tex(c, true),
    bumpMap: detail,
    roughnessMap: detail,
    metalness,
    roughness: rough,
    bumpScale: options.depth ?? 0.058,
  });
  if (scale) {
    // 尺寸和分格以參數傳入，做法相同的石材或金屬共用一份著色器，不必逐種編譯。
    const metallic = type === 'bronze' || type === 'verdigris',
      aged = metallic || ['masonry', 'quay', 'hallTravertine'].includes(type),
      paved = type === 'paving' || type === 'marquetry';
    mat.userData.framed = true;
    // 牆和地面擋得住大片畫面，著色又重。先寫深度再上色，被擋住的不必白算。
    mat.userData.wide = ['masonry', 'quay', 'paving', 'marquetry'].includes(type);
    mat.onBeforeCompile = (s) => {
      s.uniforms.tileSpan = { value: scale };
      s.uniforms.courses = { value: new T.Vector2(nx || 1, ny || 1) };
      // 高度與粗糙度的中心點相同，沿用剛取過的紅色通道。大街鋪石另有轉向座標。
      if (type !== 'paving') {
        const { bumpmap_pars_fragment, normal_fragment_maps } = T.ShaderChunk;
        s.fragmentShader = s.fragmentShader
          .replace('#include <bumpmap_pars_fragment>', bumpmap_pars_fragment
            .replace('dHdxy_fwd()', 'dHdxy_fwd(float centerHeight)')
            .replace('texture2D( bumpMap, vBumpMapUv ).x', 'centerHeight'))
          .replace('#include <normal_fragment_maps>', normal_fragment_maps.replace('dHdxy_fwd()', 'dHdxy_fwd(texelRoughness.r)'));
      }
      s.vertexShader = 'uniform float tileSpan;attribute vec4 frame;\n' + s.vertexShader.replace(
        '#include <uv_vertex>',
        `
   #include <uv_vertex>
   vec3 p=position;
   vec3 n=normal;
   #ifdef USE_INSTANCING
     p=(instanceMatrix*vec4(p,1.)).xyz;
     n=mat3(instanceMatrix)*n;
   #endif
   vec3 stand=(modelMatrix*vec4(p,1.)).xyz;
   #ifdef USE_INSTANCING
     ${unframe}
   #endif
   vec2 uvM=abs(n.y)>max(abs(n.x),abs(n.z))?p.xz:abs(n.x)>abs(n.z)?p.zy:p.xy;
   vMapUv=vBumpMapUv=vRoughnessMapUv=uvM/tileSpan+${type === 'marquetry' ? 'vec2(.5,.24)' : 'vec2(0.)'};`,
      );
      if (aged) {
        // 腰線以下的濺水、立面淋痕及氧化斑依世界位置生成，避免每棟重複。
        s.vertexShader =
          'varying vec3 agedPosition;\n' +
          s.vertexShader.replace('vec2 uvM=', 'agedPosition=stand;vec2 uvM=');
        s.fragmentShader =
          'varying vec3 agedPosition;uniform vec2 courses;\n' +
          s.fragmentShader.replace(
            '#include <map_fragment>',
            `
        vec3 laid=diffuseColor.rgb;
        #include <map_fragment>
        {vec3 wallP=agedPosition;
        float alt=wallP.y>282.?wallP.y-284.:wallP.y;
        vec2 wallDrip=vec2(dot(wallP.xz,vec2(.726,.467)),alt);
        float stain=texture2D(bumpMap,wallDrip*vec2(.074,.009)).r;
        float damp=texture2D(bumpMap,wallP.xz*.027+wallDrip*.006).r;
        float salts=texture2D(bumpMap,wallDrip*vec2(.518,.15)).r;
        float leak=smoothstep(.33,.66,stain)*(.38+.62*salts);
        float splash=1.-smoothstep(.21,1.44,alt+.72*(damp-.5));
        vec3 patina=${metallic ? 'vec3(.17,.43,.34)' : 'vec3(.285,.237,.142)'};
        // 塔樓以外的石作保養得勤，水漬、裂紋和青苔都淡一些。
        float grime=wallP.y>282.?1.:.34;
        ${metallic ? '' : 'diffuseColor.rgb=mix(laid*vec3(.74,.7,.63),diffuseColor.rgb,wallP.y>282.?1.:.55);'}
        float mask=grime*clamp(.32*leak+splash*(.25+.44*damp)+.17*smoothstep(.53,.74,salts),0.,.72);
        diffuseColor.rgb*=mix(vec3(1.12,1.075,1.03),patina,mask);
        diffuseColor.rgb+=.055*smoothstep(.53,.69,salts)*splash;
        // 細裂紋與溶蝕沿接縫沉積。依螢幕覆蓋率衰減，避免遠景閃爍。
        vec2 faceUV=vMapUv*courses;
        faceUV.x+=.5*mod(floor(faceUV.y),2.);
        vec2 jointUV=abs(fract(faceUV)-.5);
        float rim=smoothstep(.413,.49,max(jointUV.x,jointUV.y));
        float grain=texture2D(bumpMap,wallDrip*vec2(.9,.67)+damp*.13).r;
        float run=texture2D(bumpMap,wallDrip*vec2(.31,.014)+damp*.019).r;
        float range=1.-smoothstep(22.,93.,distance(wallP,cameraPosition));
        float chip=smoothstep(.32,.69,grain*.51+salts*.37+stain*.27);
        float streak=smoothstep(.42,.65,run)*(.58+.42*chip);
        ${
          metallic
            ? `
        float copper=smoothstep(.35,.78,leak*.48+streak*.52+grain*.16);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.041,.153,.121)*(.46+salts),range*copper*.7);
        diffuseColor.rgb+=vec3(.15,.068,.019)*range*smoothstep(.61,.78,grain);`
            : `
        float rotted=rim*(1.-chip)*.46+streak*.27;
        float algae=smoothstep(.47,.83,chip*.37+stain*.58+run*.18)*splash;
        rotted*=grime;algae*=grime;
        diffuseColor.rgb*=1.-range*rotted;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.064,.083,.019)*(.68+grain),algae*range*.76);
        diffuseColor.rgb+=vec3(.082,.063,.041)*rim*chip*range;`
        }
        }
        `,
          );
      }
      if (paved) {
        s.vertexShader = 'varying float aloft;\n' + s.vertexShader.replace('vec2 uvM=', 'aloft=step(270.,stand.y);vec2 uvM=');
        s.fragmentShader = 'varying float aloft;\n' + s.fragmentShader;
        // 依鋪石實際分格調整顏色與粗糙度，投影不足一像素的接縫退至平均值。
        s.fragmentShader = s.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
        vec3 laid=diffuseColor.rgb;
        #include <map_fragment>
        // 街上的石面常年刷洗，原圖的深色斑只留六成。塔樓裡照舊。
        diffuseColor.rgb=mix(laid*vec3(.7,.66,.6),diffuseColor.rgb,mix(.58,1.,aloft));
        vec2 course=vec2(vMapUv.x,1.-vMapUv.y)*vec2(${nx}.0,${ny}.0);
        vec2 footprint=max(fwidth(course),vec2(.00001));
        course.x+=.5*mod(floor(course.y),2.);
        vec2 tileId=floor(course);
        float seed=fract(52.982*fract(dot(tileId,vec2(.06711056,.00583715))));
        float grey=fract(114.58*fract(dot(tileId,vec2(.014132,.04942))));
        float closeRange=1.-smoothstep(.26,1.15,footprint.y);
        vec2 seamDist=.5-abs(fract(course)-.5);
        vec2 facet=1.-smoothstep(vec2(.004),.034+footprint,seamDist);
        float joint=max(facet.x,facet.y);
        float wear=texture2D(bumpMap,vMapUv*.367+vec2(.73,.252)).r;
        float intensity=${type === 'paving' ? '1.0' : '.38'};
        vec3 tint=mix(vec3(.84,.86,.91),vec3(1.12,1.01,.91),grey);
        diffuseColor.rgb*=mix(vec3(1.),tint*mix(.84+.38*seed,.77+.57*seed,aloft)*(1.-mix(.3,.318,aloft)*joint),closeRange*intensity);
        diffuseColor.rgb*=mix(.84,1.13,wear);
        `,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+closeRange*(.26*joint-.092*grey),.41,1.);
        `,
          );
      }
    };
    mat.customProgramCacheKey = () =>
      'floor43-' + (metallic ? 'metal' : aged ? 'aged' : paved ? type + nx + '-' + ny : 'plain');
  }
  return mat;
}
export const limestone = paint('masonry', 5.2, 0.94, 0.015, { nx: 7, ny: 13, depth: 0.105 });
export const pavement = paint('paving', 7.42, 0.84, 0.03, { nx: 9, ny: 12, depth: 0.144 });
export const intarsia = paint('marquetry', 6.15, 0.73, 0.057, {
  nx: 9,
  ny: 13,
  motif: 'scroll',
  depth: 0.074,
});
export const bronze = paint('bronze', 6.8, 0.48, 0.82, { depth: 0.047 });
export const azur = paint('verdigris', 3.5, 0.53, 0.62, { depth: 0.044 });
export const quay = paint('quay', 19, 0.45, 0.13, { nx: 8, ny: 12, depth: 0.25 });
export const disk = new T.CylinderGeometry(1, 1, 1, 128);
// 圓台層層相疊，頂面先寫深度，下面的銅板和地磚就不用反覆著色。
disk.userData.wide = true;
export const sphere = new T.SphereGeometry(1, 16, 10);
export const hoop = new T.TorusGeometry(1, 0.025, 8, 64);
export const brass = 0xecaf62,
  teal = 0x51afa1,
  ebony = 0x473127;
const pipes = new Map();
export function pipe(parent, path, r, color, mat = metal, segments = 42) {
  const curve = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)));
  // 同色的管件共用一份材質，之後可以併成一次繪製。
  const key = mat.uuid + new T.Color(color).getHex();
  if (!pipes.has(key)) {
    const own = mat.clone();
    own.color.set(color);
    own.onBeforeCompile = mat.onBeforeCompile;
    own.customProgramCacheKey = mat.customProgramCacheKey;
    pipes.set(key, own);
  }
  const material = pipes.get(key);
  const m = mesh(parent, new T.TubeGeometry(curve, segments, r, 9, false), material);
  m.castShadow = true;
  m.userData.weld = true;
  return m;
}
export function shade(parent, x, y, z, w, d, strength = 0.6) {
  const tex = canvas(128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, '#29150b');
    g.addColorStop(0.65, '#281408aa');
    g.addColorStop(1, '#21100800');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const m = mesh(
    parent,
    new T.PlaneGeometry(w, d),
    new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: strength, depthWrite: false }),
    x,
    y,
    z,
  );
  m.rotation.x = -pi / 2;
  return m;
}
