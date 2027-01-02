import { T, random, unframe } from './kit.js';

// 民居外牆的灰泥。浮雕、色澤都出自同一張小圖，比砌石少取樣一半以上。
// 牆角的隅石、樓層線和簷下的刻花直接在著色時畫出，不加任何構件。
const N = 256;
function coat() {
  const data = new Uint8Array(N * N * 4),
    R = random(4303);
  // 可平鋪的格點雜訊。period 是一邊幾格。
  const layer = (wide, tall) => {
    const grid = Float32Array.from({ length: wide * tall }, () => R()),
      ease = (t) => t * t * (3 - 2 * t);
    return (x, y) => {
      const u = (x / N) * wide,
        v = (y / N) * tall,
        i = Math.floor(u),
        j = Math.floor(v),
        a = ease(u - i),
        b = ease(v - j),
        at = (m, n) => grid[(n % tall) * wide + (m % wide)];
      return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
    };
  };
  const [broad, middle, sweep, cross, grain] = [layer(4, 4), layer(11, 9), layer(9, 38), layer(31, 13), layer(128, 128)];
  for (let y = 0, k = 0; y < N; y++)
    for (let x = 0; x < N; x++, k += 4) {
      const cloud = 0.62 * broad(x, y) + 0.38 * middle(x, y),
        trowel = 0.46 * sweep(x, y) + 0.3 * cross(x, y) + 0.24 * grain(x, y);
      // 凹凸讀紅色，混入一成的大塊起伏。色斑讀綠色。
      data[k] = 255 * (0.9 * trowel + 0.1 * cloud);
      data[k + 1] = data[k + 2] = 255 * cloud;
      data[k + 3] = 255;
    }
  const map = new T.DataTexture(data, N, N);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}
const plasterMap = coat();
// dress 為零時只留素面。敞開店面的牆分成好幾塊，中間的接縫不能長出隅石。
function make(dress) {
  const mat = new T.MeshStandardMaterial({ bumpMap: plasterMap, bumpScale: 0.034, roughness: 0.93, metalness: 0 });
  mat.userData.framed = mat.userData.wide = true;
  mat.customProgramCacheKey = () => 'floor43-stucco';
  mat.onBeforeCompile = (s) => {
    s.uniforms.dress = { value: dress };
    s.vertexShader =
      'attribute vec4 frame;varying vec3 wallAt;varying vec4 wallFace;varying float wallSide;\n' +
      s.vertexShader.replace(
        '#include <uv_vertex>',
        `
   #include <uv_vertex>
   vec3 p=position;
   vec3 n=normal;
   vec3 span=vec3(1.);
   #ifdef USE_INSTANCING
     p=(instanceMatrix*vec4(p,1.)).xyz;
     n=mat3(instanceMatrix)*n;
     span=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
   #endif
   wallAt=(modelMatrix*vec4(p,1.)).xyz;
   #ifdef USE_INSTANCING
     ${unframe}
   #endif
   vBumpMapUv=(abs(n.y)>max(abs(n.x),abs(n.z))?p.xz:abs(n.x)>abs(n.z)?p.zy:p.xy)/3.1;
   // 離牆角、牆腳、簷口各幾公尺。山牆的三角形不是方塊，一律當素面。
   wallSide=step(.5,abs(normal.x));
   bool block=abs(abs(position.y)-.5)<.01&&abs(normal.y)<.5;
   vec2 along=wallSide>.5?vec2(position.z,.5)*span.z:vec2(position.x,.5)*span.x;
   wallFace=block?vec4(along,(position.y+.5)*span.y,(.5-position.y)*span.y):vec4(0.,0.,9.,99.);`,
      );
    s.fragmentShader =
      'uniform float dress;varying vec3 wallAt;varying vec4 wallFace;varying float wallSide;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
   #include <map_fragment>
   {
     vec3 base=diffuseColor.rgb;
     vec2 sheet=vec2(dot(wallAt.xz,vec2(.726,.467)),wallAt.y);
     float cloud=texture2D(bumpMap,sheet*.043).g;
     float wash=texture2D(bumpMap,sheet*vec2(.31,.052)+.37).g;
     // 花邊的底色取牆色裡最濃的那一份。牆越白，加深得越多。
     vec3 tone=base/max(base.r,max(base.g,base.b));
     float pale=min(tone.r,min(tone.g,tone.b));
     vec3 deep=pow(tone,vec3(clamp(1.5/max(1.-pale,.02),1.5,11.)))*.56;
     vec3 col=base*(.9+.17*cloud);
     // 簷下雨痕很淡，牆腳略帶土色。
     col*=1.-.13*smoothstep(.5,.76,wash)*smoothstep(5.,.4,wallFace.w);
     col=mix(col,vec3(.47,.37,.27)*(.75+.5*cloud),.5*(1.-smoothstep(.15,1.15+.7*wash,wallAt.y)));
     vec2 fine=vec2(fwidth(wallFace.x),fwidth(wallFace.z))+1e-4;
     float shown=dress*step(1.9,wallFace.y)*step(3.4,wallFace.z+wallFace.w);
     float still=1.-smoothstep(.09,.3,max(fine.x,fine.y));
     if(shown>.5){
       vec3 dressed=vec3(.81,.73,.59)*(.88+.2*cloud);
       if(wallSide>.5){
         // 隅石一長一短交錯。
         float corner=wallFace.y-abs(wallFace.x);
         float row=wallFace.z/.58;
         float reach=mod(floor(row),2.)<.5?.92:.56;
         float inside=1.-smoothstep(-fine.x,fine.x,corner-reach);
         float seam=min(fract(row),1.-fract(row))*.58;
         float rim=(1.-smoothstep(.012,.03+fine.y,seam))+(1.-smoothstep(.01,.03+fine.x,abs(corner-reach)));
         col=mix(col,dressed*(1.-.3*min(rim,1.)*still),inside);
         // 樓層線。
         float line=abs(wallAt.y-4.72);
         float band=1.-smoothstep(.15-fine.y,.15+fine.y,line);
         col=mix(col,dressed*(1.-.32*still*step(wallAt.y,4.62)),band);
       }
       // 簷下一道刻花：波狀的藤蔓，彎處各托一朵五瓣花。
       float v=wallFace.w-1.02;
       float strip=1.-smoothstep(.4-fine.y,.4+fine.y,abs(v));
       if(strip>0.){
         float cell=1.3,turn=wallFace.x/cell,u=(fract(turn)-.5)*cell;
         float way=mod(floor(turn),2.)<.5?1.:-1.;
         float vine=abs(v+.19*sin(turn*6.2832*.5+1.5708));
         float r=length(vec2(u,v)),petal=.17+.055*cos(5.*atan(v,u)+way);
         float aa=max(fine.x,fine.y);
         float mark=1.-smoothstep(.022-aa*.5,.022+aa,vine);
         mark=max(mark,(1.-smoothstep(petal-aa,petal+aa,r))*smoothstep(.045-aa,.045+aa,r));
         vec3 ground=mix(deep,base,.32);
         vec3 drawn=mix(ground,mix(base,vec3(.86,.8,.68),.6),mix(.3,mark,still));
         float rule=1.-smoothstep(.02,.045+fine.y,abs(abs(v)-.4));
         col=mix(col,drawn,strip);
         col=mix(col,dressed*.9,rule);
       }
     }
     diffuseColor.rgb=col;
   }`,
      );
  };
  return mat;
}
export const stucco = make(1),
  plain = make(0);
