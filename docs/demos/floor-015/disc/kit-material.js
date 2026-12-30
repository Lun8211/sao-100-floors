// 圓盤新增內容的共用材質：一張 texture array 涵蓋木、石、布、金屬，靜態建築與道具可整批繪製。
// 頂點屬性：aTint（色調／2、AO）、aKit（層、鹽霜、燈光烘焙、自發光）。uv 為 u16 正規化，範圍 ±32 tile。
// ai_assisted: true · human_reviewed: false
import * as THREE from 'three';
import { rockSurface } from './rock-surface.js';
import { KIT_LAYERS, KIT_INDEX, KIT_CLASS } from './kit-layers.js';
import { applyAir } from './air.js';
import { SHELTER_GLSL, shelterUniforms } from './shelter.js';
export const KIT_UV_RANGE = 64;
export function createKitUniforms() {
  return {
    uKitA: { value: null }, uKitN: { value: null }, uTide: { value: 0.25 }, uLampPower: { value: 0.35 }, uLampColor: { value: new THREE.Color(1.0, 0.56, 0.24) }, uGlow: { value: 1.0 }, uWindowGlow: { value: 0.25 }, uWet: { value: 0 }, uTime: { value: 0 }, uLampP: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, uCaveP: { value: new THREE.Vector4(0, -1e4, 0, 1) },
    uKitP: { value: KIT_LAYERS.map((l, i) => new THREE.Vector4(l[2], l[3], l[4], KIT_CLASS[i])) },
  };
}
const VERT_PARS = /* glsl */`
attribute vec4 aTint; attribute vec4 aKit;
flat varying vec3 vKDye; varying vec2 vKUv; varying vec4 vKTint; varying vec3 vKMix; flat varying float vKLayer; varying vec3 vKPos; varying vec3 vKNrm;
`;
const VERT_MAIN = /* glsl */`
vKDye = vec3(0.);
#ifdef USE_BATCHING_COLOR
  vKDye = mod(floor(vColor.b / vec3(65536.,256.,1.)),256.) / 255.;
#endif
vKUv = uv * ${KIT_UV_RANGE.toFixed(1)} - ${(KIT_UV_RANGE / 2).toFixed(1)}; vKTint = vec4(aTint.rgb * 2.0, aTint.a); vKMix = aKit.yzw / 255.0; vKLayer = aKit.x;
{ vec4 kp = vec4(transformed, 1.0); vec3 kn = objectNormal;
#ifdef USE_BATCHING
  kp = batchingMatrix * kp; kn = mat3(batchingMatrix) * kn;
#endif
#ifdef USE_INSTANCING
  kp = instanceMatrix * kp; kn = mat3(instanceMatrix) * kn;
#endif
  kp = modelMatrix * kp; vKPos = kp.xyz; vKNrm = mat3(modelMatrix) * kn; }
`;
const FRAG_PARS = /* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray uKitA; uniform sampler2DArray uKitN; uniform vec4 uKitP[${KIT_LAYERS.length}]; uniform vec3 uLampColor; uniform float uTide, uLampPower, uGlow, uWindowGlow, uWet, uTime; uniform vec4 uLampP[6], uCaveP;
flat varying vec3 vKDye; varying vec2 vKUv; varying vec4 vKTint; varying vec3 vKMix; flat varying float vKLayer; varying vec3 vKPos; varying vec3 vKNrm;
${rockSurface}
float kHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float kNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(kHash(i), kHash(i + vec2(1, 0)), f.x), mix(kHash(i + vec2(0, 1)), kHash(i + vec2(1, 1)), f.x), f.y); }
vec3 kPerturb(vec3 eye, vec3 n, vec2 st, vec3 t) {
  vec3 q0 = dFdx(eye), q1 = dFdy(eye); vec2 s0 = dFdx(st), s1 = dFdy(st); vec3 a = cross(q1, n), b = cross(n, q0); vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float d = max(dot(T, T), dot(B, B)); float k = d == 0.0 ? 0.0 : inversesqrt(d);
  return normalize(T * (t.x * k) + B * (t.y * k) + n * t.z);
}
${SHELTER_GLSL}float kRain = 0.0, kCover = 0.0;
vec4 kAlb; vec3 kTn; float kPool = 0.0, kNap = 0.0, kSalt, kWet, kThin = 0.0, kOxide = 0.0; vec3 kGlowC = vec3(0.0), kCliffN = vec3(0.0); float kCliff = 0.0; vec3 kFace = vec3(0.0), kWall = vec3(0.0); vec2 kInst = vec2(1.0, 0.0); // 逐實例：環境遮蔽、燈光
`;
const FRAG_MAP = /* glsl */`
{
  kCover = roofed(vKPos);
  kRain = uWet * (1. - kCover); // 屋頂下的石板與木板不被雨打濕
  float kl = floor(vKLayer + 0.5); kAlb = texture(uKitA, vec3(vKUv, kl)); vec2 nxy = texture(uKitN, vec3(vKUv, kl)).rg * 2.0 - 1.0; kTn = vec3(nxy.x, -nxy.y, sqrt(max(0.04, 1.0 - dot(nxy, nxy))));
  vec4 kp = uKitP[int(kl)]; float kr = mix(kp.x, kp.y, kAlb.a); vec3 c = kAlb.rgb * vKTint.rgb;
  float kd = distance(cameraPosition, vKPos), kcl = kp.w; vec3 kN = normalize(vKNrm); vec2 kws = abs(kN.y) > 0.6 ? vKPos.xz : vec2(vKPos.x + vKPos.z, vKPos.y); vec2 kdx = dFdx(vKUv), kdy = dFdy(vKUv);
  float patina = 0.0;
  // 風化：大尺度明暗、縫隙積垢、石牆雨痕與苔；近看時疊一層細部法線
  if (kcl > 0.5 && kcl < 2.5) {
    patina = kNoise(kws * 0.11 + 3.7) * 0.6 + kNoise(kws * 0.47 + 11.0) * 0.4 - 0.5; float big = patina; c *= 1.0 + big * (kcl < 1.5 ? 0.62 : 0.42); kr = clamp(kr - big * 0.16, 0.05, 1.0); c *= mix(vec3(0.60, 0.57, 0.53), vec3(1.0), smoothstep(0.10, 0.75, vKTint.a));
    if (kcl < 1.5) {
      float side = 1.0 - smoothstep(0.25, 0.65, abs(kN.y)), run = kNoise(vec2((vKPos.x + vKPos.z) * 1.7, vKPos.y * 0.085)) * 0.6 + kNoise(vec2((vKPos.x + vKPos.z) * 4.9, vKPos.y * 0.21)) * 0.4; float rivulet = side * smoothstep(.48,.76,run + .13*patina);
      c *= 1. - rivulet*(.27+.21*kRain);
      kr = mix(kr,.33,rivulet*kRain*.82);
      float mn = kNoise(kws * 1.15 + 7.0) * 0.5 + kNoise(kws * 4.7) * 0.3 + kNoise(kws * 17.0) * 0.2, ms = smoothstep(0.50, 0.74, mn + (1.0 - vKTint.a) * 0.22 + (kN.y - 0.55) * 0.12) * smoothstep(0.15, 0.85, kN.y) * smoothstep(17.8, 20.0, vKPos.y); c = mix(c, vec3(0.062, 0.070, 0.030) * (0.55 + 0.9 * mn), ms * 0.62); kr = mix(kr, 0.95, ms * 0.7); c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 0.86);
    }
  }
  // 全體色調：石材偏暖、暗部更沉，鉛條窗降低天空藍
  if (kcl == 1.0) {
    c *= vec3(0.73, 0.77, 0.82);
    // 雨水在鋪面的凹處聚集，凸起處保留乾燥的粗糙度。
    // Height in paving layers runs in the opposite direction to roughness.
    bool pavement = kl == ${KIT_INDEX.flagstone}.0 || kl == ${KIT_INDEX.paving_blocks}.0 || kl == ${KIT_INDEX.cobble_rough}.0;
    float height = pavement ? kAlb.a : 1.-kAlb.a;
    float catchment = (.5-height)*.49 + (1.-vKTint.a)*.26 - patina;
    float flatness = smoothstep(.76,.99,kN.y);
    float damp = smoothstep(-.27,.22,catchment)*flatness*(.19+.81*kRain);
    kPool = smoothstep(.13,.21,catchment+.13*kRain) * flatness * kRain * (1.-smoothstep(32.,83.,kd));
    c *= mix(vec3(1.),vec3(.53,.59,.64),damp);
    kr = mix(kr,.33,damp);
    kTn.xy *= 1.14;
  } else if (kcl == 2.0 || kl == ${KIT_INDEX.wood_light.toFixed(1)}) {
    // 舊木油色沉入紋理，風乾表面泛灰。
    float grain = smoothstep(0.29, 0.78, kAlb.a);
    c *= mix(vec3(0.63, 0.49, 0.42), vec3(0.88, 0.86, 0.85), grain);
    kr = mix(kr, 0.42 + 0.4 * grain, 0.44);
    if (kl == ${KIT_INDEX.planks_deck}.0 || kl == ${KIT_INDEX.wood_weathered}.0 || kl == ${KIT_INDEX.timber_dark}.0) {
      float stain = smoothstep(.22,.69,grain - patina + .18*(1.-vKTint.a));
      c *= mix(vec3(1.11,1.05,.97),vec3(.69,.59,.51),stain);
      kTn.xy *= 1.+.32*stain;
      kr = mix(kr,.27,stain*smoothstep(.2,.95,kN.y)*kRain);
    }
  } else if (kcl == 3.0) {
    // 鏽蝕區失去金屬反射，拋光面仍能接到天光。
    float pits = kNoise(vKUv * 6.0) * 0.33 + kAlb.a * 0.67;
    kOxide = smoothstep(0.54, 0.83, pits + (1.0 - vKTint.a) * 0.21);
    bool copper = kl == ${KIT_INDEX.bronze.toFixed(1)} || kl == ${KIT_INDEX.copper_kettle.toFixed(1)};
    c = mix(c * 1.24, copper ? vec3(0.048,0.129,0.119) : vec3(0.122,0.047,0.021), kOxide * 0.74);
    kr = mix(clamp(kr * 0.79, 0.24, 0.55), 0.86, kOxide);
  } else if (kl == ${KIT_INDEX.canvas.toFixed(1)} || kl == ${KIT_INDEX.burlap.toFixed(1)}) {
    vec2 thread = 6.283185 * vKUv * 123.0;
    vec2 fade = 1.0 - smoothstep(vec2(0.10), vec2(0.48), (abs(kdx) + abs(kdy)) * 123.0);
    kTn.xy += sin(thread) * fade * 0.20;
    c *= (0.70 + 0.32 * kNoise(vKUv * 2.2)) * mix(0.65, 1.0, vKTint.a);
    kNap = .6+.4*vKTint.a;
    kr = 0.89;
  }
  if (vKLayer > 35.5 && vKLayer < 38.5) { float gl = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(vec3(gl), c, 0.62) * vec3(0.86, 0.80, 0.70); } // 岩頂草皮壓到和地形草地同一個色調
  if (kl == ${KIT_INDEX.window_leaded.toFixed(1)}) { c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 0.35) * vec3(0.62, 0.60, 0.54); kr = max(kr, 0.30); }
  if (kd < 9.0 && kcl > 0.5) { vec2 dn = textureGrad(uKitN, vec3(vKUv * 5.3, kl), kdx * 5.3, kdy * 5.3).rg * 2.0 - 1.0; kTn.xy += vec2(dn.x, -dn.y) * 0.42 * (1.0 - kd / 9.0); }
  if (kl == ${KIT_INDEX.crystal.toFixed(1)}) {
    // 水晶：沿視線折射偏移取第二層當作內部紋理，邊緣與內部裂面透光
    vec3 kv = normalize(cameraPosition - vKPos); float nv = clamp(dot(kv, kN), 0.0, 1.0); vec2 off = (kv.xz * vec2(1.0, 0.4) + vec2(0.0, kv.y)) * 0.16; vec3 in1 = textureGrad(uKitA, vec3(vKUv * 0.62 - off, kl), kdx, kdy).rgb, in2 = textureGrad(uKitA, vec3(vKUv * 0.31 - off * 2.2 + 0.37, kl), kdx, kdy).rgb; float depthK = dot(in1 * in2, vec3(0.5)); vec3 tn = vKTint.rgb;
    c = mix(kAlb.rgb, in1, 0.5 * nv) * tn * mix(0.42, 0.80, depthK); kr = mix(0.07, 0.42, kAlb.a); kThin = 0.6; kGlowC = tn * (0.10 + pow(depthK, 2.4) * 1.5 + pow(1.0 - nv, 2.5) * 0.55) * (0.85 + 0.15 * sin(uTime * 0.7 + vKPos.x * 0.21 + vKPos.z * 0.17));
  }
  if (kl == ${KIT_INDEX.fallen_plate.toFixed(1)}) { float on = smoothstep(0.52, 0.66, kNoise(kws * 0.13 + 5.0) * 0.7 + kNoise(kws * 0.031) * 0.3); kGlowC = vec3(0.20, 0.68, 1.0) * (1.0 - smoothstep(0.05, 0.16, kAlb.a)) * on * (0.75 + 0.25 * sin(uTime * 1.3 + vKPos.y * 0.8)); }
  if (kl == ${KIT_INDEX.crest_cloth.toFixed(1)}) c = mix(kAlb.rgb * 0.9, c, smoothstep(0.38, 0.62, kAlb.a));
  // 鹽晶：白色與琥珀色晶塊交錯，表面較亮
  if (kl == ${KIT_INDEX.salt_rock.toFixed(1)}) { vec3 w = vKPos; float a = kNoise(w.xz * 0.31 + w.y * 0.23) * 0.6 + kNoise(vec2(w.x + w.y, w.z - w.y) * 0.83) * 0.4; c = mix(c * vec3(1.06, 1.05, 1.03), c * vec3(1.12, 0.80, 0.55), smoothstep(0.55, 0.8, a) * 0.6); kr = mix(0.16, 0.6, kAlb.a); kThin = 1.0; }
  // 峽壁與窟頂共用世界空間的沉積層，跨過模型的 UV 接縫。
  if (kl == ${KIT_INDEX.cliff_pale.toFixed(1)} || kl == ${KIT_INDEX.cliff_dark.toFixed(1)} || kl == ${KIT_INDEX.salt_rock.toFixed(1)} || kl == ${KIT_INDEX.grass_turf.toFixed(1)}) {
    bool halite = kl == ${KIT_INDEX.salt_rock.toFixed(1)};
    vec3 p = bendJoints(vKPos) / 9.0;
    // Smoothed normals on a thin rim can point up while the face is sheer:
    // project along the real face, otherwise the pattern smears down the wall.
    vec3 face = cross(dFdx(vKPos), dFdy(vKPos)); face = dot(face,face) > 0. ? normalize(face) : kN; if (dot(face,kN) < 0.) face = -face;
    face = normalize(mix(kN, face, .8)); kFace = face;
    vec3 weights = face * face; weights *= weights; weights /= dot(weights, vec3(1.0)); kWall = weights;
    float rock = ${KIT_INDEX.cliff_pale.toFixed(1)}; // 與四周地形同一種岩石
    vec3 relief = texture(uKitA, vec3(p.zy, rock)).rgb * weights.x
                + texture(uKitA, vec3(p.xz, rock)).rgb * weights.y
                + texture(uKitA, vec3(p.xy, rock)).rgb * weights.z;
    float stratum = kNoise(vec2(dot(p.xz, vec2(0.36,0.21)), p.y * 2.7 + 1.8 * relief.r));
    float band = smoothstep(0.57, 0.82, stratum);
    vec3 mineral = mix(vec3(0.54,0.62,0.68), vec3(1.10,1.03,0.90), band);
    if (halite) {
      c = mix(c, vec3(dot(c, vec3(0.30,0.59,0.11))), 0.54);
      c *= (0.42 + 1.45 * relief) * mineral;
      // Calcite veins cut through the large sediment bands. Use existing
      // triplanar detail to break their glints and let them fade at range.
      float nearSalt=1.-smoothstep(12.,64.,kd);
      float facet=abs(fract(stratum*4.+relief.g*1.23+.31*relief.b)-.5);
      float vein=(1.-smoothstep(.018,.095,facet))*nearSalt;
      float patina=smoothstep(.38,.81,relief.r+.22*(1.-kN.y));
      c*=mix(vec3(.84,.96,1.06),vec3(1.13,1.02,.91),patina);
      c+=vec3(.135,.149,.146)*vein*(.4+.6*band);
      kr = mix(mix(.73,.29,band),.21,vein);
      weatherRock(vKPos,kN,kd,kRain,c,kr);
    } else {
      // The unwrap is stretched on undercut and hand-cut faces. Take colour and
      // relief from the world instead, at the scale of the surrounding cliffs.
      vec3 q = vKPos / 43.0;
      vec3 broad = texture(uKitA, vec3(q.zy, rock)).rgb * weights.x
                 + texture(uKitA, vec3(q.xz, rock)).rgb * weights.y
                 + texture(uKitA, vec3(q.xy, rock)).rgb * weights.z;
      c = mix(relief, relief * broad / 0.28, 0.5) * vKTint.rgb * mineral * (kl == ${KIT_INDEX.cliff_dark.toFixed(1)} ? .82 : 1.);
      vec2 nx = texture(uKitN, vec3(p.zy, rock)).rg * 2.0 - 1.0, ny = texture(uKitN, vec3(p.xz, rock)).rg * 2.0 - 1.0, nz = texture(uKitN, vec3(p.xy, rock)).rg * 2.0 - 1.0;
      vec3 bump = vec3(0.0, -nx.y, nx.x) * weights.x + vec3(ny.x, 0.0, -ny.y) * weights.y + vec3(nz.x, -nz.y, 0.0) * weights.z;
      kCliffN = bump - kN * dot(kN, bump); kCliff = 1.0;
      kr = 0.91;
      weatherRock(vKPos, kN, kd, kRain, c, kr);
      // 岩頂的草只長在站得住土的平緩處。逐像素依坡度過渡，草與岩石才不會沿著三角形邊緣切成鋸齒；草色和外圍草地用同一套算式。
      bool sod = kl == ${KIT_INDEX.grass_turf.toFixed(1)};
      float open = sod ? 1.0 : smoothstep(58.0, 66.0, vKPos.y) * (1.0 - kCover) * smoothstep(0.30, 0.60, vKTint.a);
      if (open > 0.0) {
        vec2 w = vKPos.xz; float g0 = kNoise(w / 210.0), g1 = kNoise(w / 61.0), g2 = kNoise(w / 17.0), g4 = kNoise(w * 1.1), rag = (kNoise(w / 4.3) - 0.5) * 0.16 + (g4 - 0.5) * 0.14 + (relief.g - 0.3) * 0.3;
        float turf = open * smoothstep(0.62, 0.80, kN.y + rag);
        if (turf > 0.0) {
          vec3 blade = texture(uKitA, vec3(w / 2.9, ${KIT_INDEX.grass_turf.toFixed(1)})).rgb, far = texture(uKitA, vec3(w * 0.061, ${KIT_INDEX.grass_turf.toFixed(1)})).rgb;
          float lum = dot(mix(blade, far, 0.4), vec3(0.3, 0.59, 0.11));
          vec3 tone = mix(vec3(0.221, 0.223, 0.098), vec3(0.254, 0.217, 0.079), smoothstep(0.55, 0.40, g1 * 0.6 + g2 * 0.4))
            * mix(vec3(0.60, 0.60, 0.44), vec3(0.74, 0.62, 0.46), smoothstep(0.30, 0.66, g0 * 0.35 + g1 * 0.40 + g2 * 0.25)) * (0.74 + 0.40 * g2);
          c = mix(c, tone * (0.45 + 0.55 * clamp(lum / 0.11, 0.2, 2.2)) * (0.72 + 0.56 * g4) * vec3(0.50, 0.60, 0.50), turf); kr = mix(kr, 0.95, turf); kCliffN *= 1.0 - 0.7 * turf;
        }
      }
    }
  }
  // Stagger courses on slate and shakes. Use the original roof UVs so a
  // return, dormer or rotated windmill gets its own slope and grain.
  if (kl == ${KIT_INDEX.roof_slate}.0 || kl == ${KIT_INDEX.roof_shingle}.0) {
    vec2 tile = vKUv*vec2(11.,9.);
    tile.x += .5*mod(floor(tile.y),2.);
    vec2 f = fract(tile);
    float clear = 1.-smoothstep(.11,.40,length((abs(kdx)+abs(kdy))*10.));
    float edge = min(min(f.x,1.-f.x),f.y);
    float split = 1.-smoothstep(.012,.071,edge);
    float shade = kHash(floor(tile));
    c *= mix(1.,(.73+.52*shade)*(1.-.57*split),clear);
    kTn.y += clear*(.29*split-.08);
    kr = mix(kr,.37+.34*shade,clear*.65);
  }
  if (kl == ${KIT_INDEX.window_leaded}.0 || kl == ${KIT_INDEX.stained_glass}.0) {
    vec2 pane = fract(vKUv*6.);
    float glass = smoothstep(.012,.06,min(min(pane.x,1.-pane.x),min(pane.y,1.-pane.y)));
    vec3 eye = normalize(cameraPosition-vKPos);
    float sky = smoothstep(-.15,.8,reflect(-eye,kN).y);
    c = mix(c,c*vec3(.58,.74,.83)+vec3(.09,.14,.19)*sky,glass*.72);
    kr = mix(.63,.19,glass);
  }
  // Regional cloth, cut stone and glazing share a dye, not a global tint.
  if (vKDye.r > 0.) {
    vec3 pigment = vKDye / max(max(vKDye.r,vKDye.g),vKDye.b);
    if (kl == ${KIT_INDEX.canvas}.0 || kl == ${KIT_INDEX.crest_cloth}.0) {
      bool heraldry = kl == ${KIT_INDEX.crest_cloth}.0;
      float light = dot(c,vec3(.30,.59,.11));
      vec3 warp = vec3(.13)+1.75*pigment;
      float ink = heraldry ? smoothstep(.38,.62,kAlb.a) : .44;
      // Standards already have a raised brass emblem. Keep the field clear.
      bool standard = vKMix.x>0. && vKMix.x<.004;
      if (standard) { ink=.86; warp=vec3(.034)+pigment*1.32; }
      float plain = smoothstep(.49,.95,light);
      c = mix(c,warp*max(light,.048),ink*(.84-.38*plain));
      // Filter the gold lozenges and paired selvage bands before subpixel scale.
      vec2 repeatUV = vKUv * vec2(6.,2.);
      vec2 cell = abs(fract(repeatUV)-.5);
      float width = length((abs(kdx)+abs(kdy))*vec2(6.,2.));
      float visible = standard ? 0. : 1.-smoothstep(.055,.29,width);
      float motif = abs(cell.x + 3.*cell.y - .38);
      float seam = abs(cell.y-.21);
      float gold = 1.-smoothstep(.012,.045+width,min(motif,3.*seam));
      float stripe = 1.-smoothstep(.205,.225+width,cell.y);
      c *= 1.-.16*visible*stripe;
      c = mix(c,vec3(.62,.39,.117)*(.62+.38*vKTint.a),gold*visible*ink);
      kr = mix(kr,.44,gold*visible*ink);
      kNap = max(kNap,.65);
    } else if (kl == ${KIT_INDEX.roof_slate}.0 || kl == ${KIT_INDEX.roof_shingle}.0 ||
               kl == ${KIT_INDEX.boat_paint}.0 || kl == ${KIT_INDEX.carved_frieze}.0) {
      c *= .78+.4*pigment;
    } else if (kl == ${KIT_INDEX.window_leaded}.0 || kl == ${KIT_INDEX.stained_glass}.0) {
      vec2 lead = abs(fract(vKUv*3.)-.5);
      float enamel = 1.-smoothstep(.29,.34,lead.x+lead.y);
      c = mix(c, c*(.4+1.15*pigment)+vKDye*.06,enamel);
    } else if (kl == ${KIT_INDEX.ashlar}.0 || kl == ${KIT_INDEX.dressed_stone}.0 ||
               kl == ${KIT_INDEX.plaster_aged}.0 || kl == ${KIT_INDEX.rubble_wall}.0) {
      c *= .93+.125*pigment;
    }
  }
  // Cold-rolled panels and salt-weathered iron: preserve directional grain
  // and a readable blue-grey return in the shadow of the industrial towers.
  if (kl == ${KIT_INDEX.iron_plate}.0 || kl == ${KIT_INDEX.fallen_plate}.0) {
    float run = .46*kNoise(kws*vec2(2.4,.36)+patina*.38)+.54*kAlb.a;
    float rust = smoothstep(.49,.83,run+.32*kOxide);
    vec3 iron = max(c*vec3(.86,1.12,1.3),vec3(.052,.061,.068)*(.6+.7*kAlb.a));
    c = mix(iron,vec3(.145,.068,.037)*(.57+.75*kAlb.a),rust*.64);
    kr = mix(.36+.25*kAlb.a,.88,rust);
    kOxide = max(kOxide,rust);
  }
  // Differentiate mortar, cut faces and damp stone plinths on the vertical plane.
  if (kl == ${KIT_INDEX.ashlar}.0 || kl == ${KIT_INDEX.dressed_stone}.0 ||
      kl == ${KIT_INDEX.rubble_wall}.0 || kl == ${KIT_INDEX.ashlar_dark}.0) {
    float edge = smoothstep(.16,.59,dot(kTn.xy,kTn.xy));
    float seep = (1.-abs(kN.y))*smoothstep(.44,.82,kAlb.a-patina*.44);
    c *= mix(vec3(1.07,1.025,.965),vec3(.62,.71,.76),seep*.67+edge*.32);
    kr = mix(kr,.48,seep*kRain);
    kTn.xy *= 1.+.24*edge;
  }
  float up = smoothstep(-0.2, 0.75, kN.y); kSalt = 0.0;
  if (kCliff > 0.5) {
    // Dried spray: thin on the rock, following the joints, heavier on ledges.
    if (vKMix.x > .004) {
      vec2 a = vKPos.zy, b = vKPos.xy, d = vKPos.xz;
      float sn = (kNoise(a*vec2(.55,.16))*kWall.x + kNoise(b*vec2(.55,.16))*kWall.z + kNoise(d*.5)*kWall.y)*.55
               + (kNoise(a*vec2(2.1,.7))*kWall.x + kNoise(b*vec2(2.1,.7))*kWall.z + kNoise(d*1.9)*kWall.y)*.45;
      kSalt = smoothstep(1.02-vKMix.x*.72, 1.34-vKMix.x*.72, sn*.74 + smoothstep(-.1,.8,kFace.y)*.26 + (dot(c,vec3(.3,.59,.11))-.12)*.5) * .7;
      c = mix(c, mix(c*1.7, vec3(.50,.49,.46), .55), kSalt);
    }
  } else if (vKMix.x > 0.004) { vec2 sp = abs(vKNrm.y) > 0.6 ? vKPos.xz : vec2(vKPos.x + vKPos.z, vKPos.y); float sn = kNoise(sp * 2.3) * 0.55 + kNoise(sp * 7.1) * 0.3 + kNoise(sp * 19.0) * 0.15; kSalt = smoothstep(1.0 - vKMix.x * 1.15, 1.12 - vKMix.x * 0.95, sn * 0.72 + up * 0.28); vec4 s = texture(uKitA, vec3(sp * 0.42, ${KIT_INDEX.salt_granular.toFixed(1)})); c = mix(c, s.rgb * 0.94, kSalt * 0.92); kr = mix(kr, 0.78, kSalt); kTn = mix(kTn, vec3(0.0, 0.0, 1.0), kSalt * 0.6); }
  // 潮間帶：目前水位以下及飛濺帶變深變亮，18 m 高潮線以下有藻痕
  float wl = uTide + 0.35 + (kNoise(vKPos.xz * 0.9 + vKPos.y) - 0.5) * 0.5; kWet = 1.0 - smoothstep(wl - 0.15, wl + 0.75, vKPos.y); float zone = 1.0 - smoothstep(17.4, 18.9, vKPos.y + (kNoise(vKPos.xz * 1.7) - 0.5) * 0.9); c = mix(c, c * vec3(0.50, 0.55, 0.42), zone * 0.72); kWet = max(kWet, kRain * up * 0.8); c *= mix(1.0, 0.62, kWet); kr = mix(kr, 0.26, kWet * 0.75);
  // Wet patches flatten relief and sharpen reflected light together.
  kPool *= 1.-kSalt;
  kr = mix(kr,.105,kPool);
  kTn = mix(kTn,vec3(0.,0.,1.),kPool*.97);
  diffuseColor.rgb = c; kAlb.a = clamp(kr, 0.06, 1.0);
}
`;
export function createKitMaterial(uniforms, { name = 'disc-kit', side = THREE.FrontSide } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, side }); m.name = name;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, shelterUniforms); applyAir(s, 'vKPos');
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT_PARS}`).replace('#include <project_vertex>', `${VERT_MAIN}\n#include <project_vertex>`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_PARS}`).replace('#include <map_fragment>', FRAG_MAP)
      .replace('#include <color_fragment>', `#if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )\n kInst = vColor.rg;\n#endif`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = kAlb.a;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = uKitP[int(floor(vKLayer + 0.5))].z * (1.0 - kSalt) * (1.0 - kOxide);')
      .replace('#include <normal_fragment_maps>', 'if (kCliff > 0.5) normal = normalize(normal + (viewMatrix * vec4(kCliffN, 0.0)).xyz * 0.9 * (1.0 - 0.6 * kSalt)); else normal = kPerturb(-vViewPosition, normal, vKUv, kTn);')
      .replace('#include <emissivemap_fragment>', /* glsl */`
        vec3 toEye = normalize(vViewPosition);
        float nv = max(0.,dot(normal,toEye));
        float mantle = min(1.,vKMix.y + kInst.y*.4);
        if (mantle > 0.) {
          float core = smoothstep(.12,.96,nv);
          vec3 glass = mix(vec3(.84,.38,.12), vec3(1.,.89,.65),core);
          totalEmissiveRadiance += diffuseColor.rgb * glass * uLampColor * mantle
            * (2.1 + 1.46*core + kThin*1.8) * uLampPower;
        }
        if (kNap > 0.) {
          float rim = 1.-nv;
          float through = 0.;
          #if NUM_DIR_LIGHTS > 0
            through = max(0.,-dot(normal,directionalLights[0].direction));
          #endif
          totalEmissiveRadiance += diffuseColor.rgb*kNap*(vec3(.24,.25,.28)*rim*rim + vec3(.48,.31,.15)*through);
        }
        // The three packed lanterns use plain glass with the glow channel
        // at 242/255. Their six facets each span 89 mm in texture space.
        if (vKLayer == ${KIT_INDEX.plain}.0 && abs(vKMix.z - 242./255.) < .001) {
          vec2 lattice = vKUv / vec2(.089,.0825);
          vec2 a = abs(fract(lattice)-.5);
          float lead = 1.-smoothstep(.012,.044,abs(a.x+a.y-.5));
          float nearPane = 1.-smoothstep(3.,9.,distance(cameraPosition,vKPos));
          float frost = kNoise(vKUv*72.);
          float core = smoothstep(.24,.98,nv);
          vec3 pane = mix(vec3(.62,.195,.035),vec3(1.,.68,.29),core);
          pane *= (1.+nearPane*(frost-.5)*.39)*(1.-.68*lead*nearPane);
          diffuseColor.rgb *= pane*.42;
          float wick = .96+.04*sin(7.7*uTime+dot(floor(vKPos),vec3(.2,.5,.4)));
          totalEmissiveRadiance += pane*uGlow*1.85*wick;
        } else totalEmissiveRadiance += (floor(vKLayer + 0.5) == ${KIT_INDEX.window_leaded.toFixed(1)} ? kAlb.rgb * vec3(1.0, 0.62, 0.26) * uWindowGlow * 3.0 * step(kAlb.a, 0.45) : floor(vKLayer + 0.5) == ${KIT_INDEX.stained_glass.toFixed(1)} ? kAlb.rgb * vec3(1.0, 0.86, 0.66) * (0.10 + uWindowGlow * 2.6) * step(kAlb.a, 0.45) : kThin == 0.6 ? kGlowC * uGlow * 1.15 : diffuseColor.rgb * uGlow * 6.0) * vKMix.z;
        if (kThin != 0.6) totalEmissiveRadiance += kGlowC * uGlow * 1.8;
        {
          vec3 ln = normal * mat3(viewMatrix);
          vec3 ray = reflect(-toEye,normal) * mat3(viewMatrix);
          float ls = 0., glint = 0.;
          for (int i = 0; i < 6; i++) {
            if (uLampP[i].w <= 0.) continue;
            vec3 ld = uLampP[i].xyz - vKPos;
            float r2 = dot(ld,ld);
            if (r2 >= 225.) continue;
            float f = 1.-r2/225.;
            float energy = uLampP[i].w*f*f/(1.+r2*.24);
            ld *= inversesqrt(r2+.01);
            float facing = max(0.,dot(ln,ld));
            ls += energy*(.17+.83*facing);
            float lobe = max(0.,dot(ray,ld));
            lobe *= lobe; lobe *= lobe; lobe *= lobe;
            glint += energy*facing*mix(lobe,lobe*lobe*lobe,1.-roughnessFactor);
          }
          float polish = 1.-roughnessFactor;
          totalEmissiveRadiance += uLampColor*uLampPower*(diffuseColor.rgb*ls*2.15
            + glint*polish*polish*mix(.53,2.6,kPool));
          // Water bounce on the first metres above the tide. The reflected
          // light reaches the underside of piers and breaks across rough stone.
          float waterBand = 1.-smoothstep(.3,4.5,abs(vKPos.y-uTide));
          if (waterBand>0. && ln.y<.6) {
            vec2 tideUv=vKPos.xz*.8+vKPos.y*vec2(.38,-.41);
            float wave=kNoise(tideUv+uTime*vec2(.073,.043));
            float caustic=1.-smoothstep(.018,.17,abs(wave-.53));
            vec3 bounce=vec3(.044,.117,.142)*(.36+caustic);
            totalEmissiveRadiance+=diffuseColor.rgb*bounce*waterBand*(.6-ln.y)*vKTint.a;
          }
          float cw = 1.0 - smoothstep(0.62, 1.0, distance(vKPos, uCaveP.xyz) / uCaveP.w);
          if (cw > 0.0) {
            float skylight = smoothstep(-0.3, 0.9, ln.y);
            vec3 fill = mix(vec3(0.29,0.24,0.22), vec3(0.56,0.61,0.68), skylight);
            totalEmissiveRadiance += diffuseColor.rgb * fill * cw * mix(0.38,1.0,vKTint.a * kInst.x);
          } }`)
      .replace('#include <aomap_fragment>', /* glsl */`{ float ao = vKTint.a * mix(1.0, 0.55, kThin * (1.0 - vKTint.a)) * kInst.x;
        // The bake saw these walls buried in the old terrain. Open-air rock keeps the same floor as the land.
        if (kCliff > .5) ao = mix(ao, .43 + .57*ao, 1. - kCover);
        // 頂點、實例與螢幕空間都提供接觸陰影，保留漫反射，避免重複遮蔽壓成純黑。
        reflectedLight.indirectDiffuse *= mix(0.27, 1.0, ao); reflectedLight.directDiffuse *= mix(1.0, ao, 0.35);
        // Warm the sun-facing facets, preserve cooler light in cast shadow.
        // Mask the soft grazing response with the same crevice AO as the base.
        // Keep oxidised metal in shade readable even under a dark sky map.
        if (metalnessFactor>.45) {
          vec3 env = vec3(.052,.069,.093)*(.48+.52*nv);
          reflectedLight.indirectSpecular += env*metalnessFactor*ao*sqrt(diffuseColor.rgb);
        }
        // Follow the rotated shelter, fading sunlight through the entrance.
        // Leave the lamp emission and local reflections intact.
        if (kCover>0.) {
          vec2 delta = vKPos.xz - uRoofAt.xz;
          float depth = uRoofBox.w - dot(delta,uRoofDir.yx);
          float room = kCover * smoothstep(.15,7.5,depth);
          float occlusion = room * (uRoofAt.w>10. ? .23 : .48);
          reflectedLight.directDiffuse *= 1.-occlusion;
          reflectedLight.directSpecular *= 1.-occlusion;
          reflectedLight.indirectDiffuse += diffuseColor.rgb * ao * room * vec3(.039,.051,.073);
        }
        float facingSky = clamp((geometryNormal * mat3(viewMatrix)).y*.5+.5,0.,1.);
        float wrap = 1.-saturate(dot(geometryNormal,geometryViewDir));
        float rim = wrap*wrap*wrap * smoothstep(.2,.94,ao);
        reflectedLight.directDiffuse *= vec3(1.085,1.012,.922);
        reflectedLight.indirectDiffuse *= mix(vec3(1.,.95,.89),vec3(.81,.95,1.11),facingSky);
        reflectedLight.indirectSpecular += rim*(.025+.115*kPool+.031*kWet)
          * mix(vec3(.31,.28,.24),vec3(.63,.81,1.),facingSky);
        #if defined( USE_ENVMAP ) && defined( STANDARD )
          reflectedLight.indirectSpecular *= computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), ao, material.roughness);
        #endif
      }`);
  };
  m.customProgramCacheKey = () => 'f015-disc-kit-25'; return m;
}
/** 將 kit GLB 的一個 mesh 轉成執行期幾何：位置還原成 float32，其餘維持壓縮格式。 */
export function toKitGeometry(mesh) {
  const g = mesh.geometry, src = g.attributes, out = new THREE.BufferGeometry(); mesh.updateWorldMatrix(true, false); const n = src.position.count, p = new Float32Array(n * 3), v = new THREE.Vector3(), M = mesh.matrixWorld;
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(src.position, i).applyMatrix4(M); p[i * 3] = v.x; p[i * 3 + 1] = v.y; p[i * 3 + 2] = v.z; }
  out.setAttribute('position', new THREE.BufferAttribute(p, 3)); const nr = new Int8Array(n * 4); for (let i = 0; i < n; i++) { v.fromBufferAttribute(src.normal, i).normalize(); nr[i * 4] = Math.round(v.x * 127); nr[i * 4 + 1] = Math.round(v.y * 127); nr[i * 4 + 2] = Math.round(v.z * 127); }
  out.setAttribute('normal', new THREE.BufferAttribute(nr, 4, true));
  const u = new Uint16Array(n * 2); for (let i = 0; i < n; i++) { u[i * 2] = Math.round(src.uv.getX(i) * 65535); u[i * 2 + 1] = Math.round(src.uv.getY(i) * 65535); } out.setAttribute('uv', new THREE.BufferAttribute(u, 2, true));
  const C = src.color, K = src._kit, c = new Uint8Array(n * 4), k = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { c[i * 4] = Math.round(C.getX(i) * 255); c[i * 4 + 1] = Math.round(C.getY(i) * 255); c[i * 4 + 2] = Math.round(C.getZ(i) * 255); c[i * 4 + 3] = Math.round(C.getW(i) * 255); k[i * 4] = K.getX(i); k[i * 4 + 1] = K.getY(i); k[i * 4 + 2] = K.getZ(i); k[i * 4 + 3] = K.getW(i); }
  out.setAttribute('aTint', new THREE.BufferAttribute(c, 4, true)); out.setAttribute('aKit', new THREE.BufferAttribute(k, 4, false));
  out.setIndex(g.index ? new THREE.BufferAttribute(new Uint32Array(g.index.array), 1) : null); out.computeBoundingBox(); out.computeBoundingSphere(); return out;
}
