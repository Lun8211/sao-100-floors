// 兩次孵化共用同一套殼片。只在圓廳展示，不建立角色或戰鬥狀態。
import { T, sin, cos, pi, tau, random, group, mesh } from './kit.js';

const height = 6.35,
  thick = 0.085;
function surface(a, t, d = 0) {
  const h = -cos(t * pi),
    r = (2.24 - 0.38 * h) * sin(t * pi) + d;
  return [sin(a) * r, height * (0.5 + 0.5 * h), cos(a) * r];
}

// 甲片的交界共用輪廓。殼頂偏窄，下半部較重，每片都能獨自脫落。
// 外圈多一圈點折向殼內，裂開和飛散時看得到厚度。
function scales() {
  const geo = new T.BufferGeometry(),
    pos = [],
    uv = [],
    data = [],
    idx = [],
    rand = random(4314);
  const cols = 14,
    rows = 9,
    n = 12;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const id = pos.length / 3,
        seed = rand(),
        center = (tau * (i + 0.5)) / cols;
      const side = n + 3,
        at = (k) => Math.min(n, Math.max(0, k - 1)) / n;
      for (let y = 0; y < side; y++)
        for (let x = 0; x < side; x++) {
          const u = at(x),
            v = at(y),
            lip = !x || !y || x === side - 1 || y === side - 1;
          const t = (j + v + 0.37 * sin(pi * u) * sin(((j + v) * pi) / rows)) / rows;
          const a = (tau * (i + u)) / cols + 0.86 * sin(3.75 * t - 1.6) + 0.08 * sin(t * 12);
          const ridge = Math.pow(Math.max(0, sin(pi * u) * sin(pi * v)), 0.42);
          const d =
            (0.012 + 0.078 * ridge + 0.036 * Math.exp(-Math.abs(u - 0.5) * 32) * sin(pi * v)) *
            sin(t * pi);
          pos.push(...surface(a, t, lip ? -thick * sin(t * pi) : d));
          uv.push(u, v);
          data.push(
            center + 0.86 * sin((3.75 * (j + 0.5)) / rows - 1.6),
            seed,
            (j + 0.5) / rows,
            i < cols / 2 ? 1 : 0,
          );
          if (x && y) {
            const k = id + y * side + x;
            idx.push(k - side - 1, k - side, k, k - side - 1, k, k - 1);
          }
        }
    }
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setAttribute('plate', new T.Float32BufferAttribute(data, 4));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// 裂紋紋理的紅通道是寬度，綠通道紀錄裂紋沿分支到達的時間。
function fractures() {
  const c = document.createElement('canvas');
  // 座標照 1024×768 畫，畫布放大一倍，走近時裂紋的邊才不會一格一格。
  c.width = 2048;
  c.height = 1536;
  const g = c.getContext('2d'),
    rand = random(4382);
  g.scale(2, 2);
  g.lineCap = 'round';
  function path(x, y, dir, len, w, birth, fork) {
    for (let k = 0; k < len; k++) {
      const a = dir + (rand() - 0.5) * 1.48,
        d = 4 + rand() * 15;
      const tx = x + cos(a) * d,
        ty = y + sin(a) * d;
      const age = Math.min(0.99, birth + (k / len) * (1 - birth));
      g.lineWidth = Math.max(0.45, w * (1 - (0.84 * k) / len));
      g.strokeStyle = 'rgb(255,' + Math.floor(age * 255) + ',0)';
      for (let off of [-1024, 0, 1024]) {
        g.beginPath();
        g.moveTo(x + off, y);
        g.lineTo(tx + off, ty);
        g.stroke();
      }
      if (fork && k % 5 === 2)
        path(
          x,
          y,
          dir + (rand() > 0.5 ? 1 : -1) * 1.02,
          5 + Math.floor(10 * rand()),
          w * 0.49,
          age,
          false,
        );
      x = tx;
      y = ty;
    }
  }
  for (let k = 0; k < 9; k++) {
    const x = 110 * k + rand() * 66,
      y = 310 + rand() * 175;
    for (let j = 0; j < 3; j++)
      path(
        x,
        y,
        (tau * j) / 3 + 0.63 * k,
        20 + Math.floor(14 * rand()),
        2.1 + rand() * 3.9,
        rand() * 0.55,
        true,
      );
  }
  const tex = new T.CanvasTexture(c);
  tex.wrapS = T.RepeatWrapping;
  return tex;
}

export function makeShell(root) {
  const holder = group(root, 0, 0, 0.19, 0);
  const u = {
    dual: { value: 0 },
    beat: { value: 0 },
    split: { value: 0 },
    burst: { value: 0 },
    fissure: { value: fractures() },
  };
  const mat = new T.MeshStandardMaterial({ side: T.DoubleSide, metalness: 0.51, roughness: 0.29 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    const vars =
      'uniform float dual, beat, split, burst; varying vec2 panel; varying vec4 piece; varying vec3 shellP;\n';
    s.vertexShader =
      vars +
      'attribute vec4 plate;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
   #include <begin_vertex>
   shellP=position;panel=uv;piece=plate;
   vec3 dir=vec3(sin(plate.x),0.,cos(plate.x));
   float gap=1.-smoothstep(.0,.13,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
   transformed+=dir*split*.022*(1.-gap);
   float f=smoothstep(.0,.94,burst*(1.26-.22*plate.y));
   vec3 pivot=vec3(0.,3.175-3.175*cos(3.14159*plate.z),0.)+2.2*sin(3.14159*plate.z)*dir;
   float angle=f*(1.1+plate.y*3.4);
   vec3 localPart=transformed-pivot;
   localPart.xy=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*localPart.xy;
   transformed=pivot+localPart*(1.-smoothstep(.61,1.,f));
   transformed+=dir*f*(2.3+3.8*plate.y);
   transformed.y+=f*(2.6+plate.y*2.1)-6.8*f*f;
   transformed.y=max(0.,transformed.y);`,
      );
    s.fragmentShader =
      vars +
      `uniform sampler2D fissure;
 // 浮雕的高低：中脊和鑲邊凸起，羽槽凹下去。隔得遠時羽槽比像素還細，由 keep 收掉。
 float carved(vec2 p,vec2 keep){
  float dx=abs(p.x-.5),edge=min(.5-dx,min(p.y,1.-p.y));
  float phase=p.y-dx*.93,clear=smoothstep(.03,.075,edge);
  float feather=.5+.5*sin(phase*115.+sin(dx*18.)*.7);
  return .010*(1.-smoothstep(.0,.026,dx))*smoothstep(.06,.31,p.y)+.013*(1.-smoothstep(.0,.055,edge))
   +(.0046*feather*keep.x+.0009*sin(phase*460.+dx*30.)*keep.y)*smoothstep(.0,.2,dx)*clear;
 }
` +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
   #include <color_fragment>
   float whiteSide=piece.w*dual;
   float dx=abs(panel.x-.5);
   float edge=min(.5-dx,min(panel.y,1.-panel.y));
   float feather=.5+.5*sin((panel.y-dx*.93)*115.+sin(dx*18.)*.7);
   float flute=pow(feather,6.)*smoothstep(.0,.2,dx);
   float rim=1.-smoothstep(.014,.034,edge);
   float spine=(1.-smoothstep(.004,.016,dx))*smoothstep(.06,.31,panel.y);
   float filigree=(1.-smoothstep(.002,.008,abs(edge-.062)))*.6;
   float trim=max(filigree,max(spine*.8,rim))*smoothstep(.13,.42,piece.z*2.);
   vec3 metalTint=mix(vec3(.31,.115,.036),vec3(.70,.48,.22),whiteSide);
   vec3 base=mix(vec3(.016,.022,.037),vec3(.89,.87,.78),whiteSide);
   diffuseColor.rgb=mix(base*(.69+.28*piece.y+.23*flute),metalTint,trim);
   diffuseColor.rgb*=.46+.54*smoothstep(0.,.09,edge);
   // 羽枝：主紋之間再刻一層細線，走近才看得到，遠了淡掉免得閃爍。
   float barb=(panel.y-dx*.93)*460.+dx*30.;
   float wide=fwidth(barb),near=1.-smoothstep(.5,2.2,wide);
   vec2 keep=vec2(1.-smoothstep(.9,6.5,wide),near);
   float fine=sin(barb)*near*smoothstep(.02,.08,dx)*(1.-trim);
   diffuseColor.rgb*=1.+.16*fine;
   // 殼的裡面沒有花紋，是一層粗糙的暗色。
   if(!gl_FrontFacing)diffuseColor.rgb=mix(vec3(.05,.028,.02),vec3(.46,.42,.36),whiteSide)*(.8+.3*piece.y);
   vec2 loc=vec2(atan(shellP.x,shellP.z)/6.283185+.5,clamp(shellP.y/6.35,0.,1.));
   vec2 mark=texture2D(fissure,loc).rg;
   float progress=mark.g/max(.01,mark.r);
   float scar=mark.r*(1.-smoothstep(split-.08,split+.04,progress));
   vec3 heat=mix(vec3(1.,.163,.022),vec3(.39,.78,1.),whiteSide);
   float line=(1.-smoothstep(0.,.014,edge))*(.17+.43*beat+split*.8);
   totalEmissiveRadiance+=heat*(line+scar*(2.3+beat*3.4)+trim*.035);
   totalEmissiveRadiance+=vec3(.21,.32,.48)*pow(1.-abs(dot(normalize(vViewPosition),normalize(vNormal))),3.)*.44;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
   #include <roughnessmap_fragment>
   roughnessFactor=gl_FrontFacing?mix(roughnessFactor+.12*(1.-feather),.17,trim):.82;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
   #include <normal_fragment_maps>
   if(gl_FrontFacing){
    vec3 sx=dFdx(vViewPosition),sy=dFdy(vViewPosition);
    vec3 r1=cross(sy,normal),r2=cross(normal,sx);
    float det=dot(sx,r1);
    // vViewPosition 與視空間座標反號，兩次相消後 det 的正負不變。
    float level=carved(panel,keep);
    vec3 grad=sign(det)*((carved(panel+dFdx(panel),keep)-level)*r1+(carved(panel+dFdy(panel),keep)-level)*r2);
    normal=normalize(abs(det)*normal+grad);
    // 一個像素裡法線變化太大時把反光攤開，不然會閃。
    roughnessFactor=min(1.,roughnessFactor+.45*min(1.,length(fwidth(normal))));
   }`,
      );
  };
  const shell = mesh(holder, scales(), mat);
  shell.frustumCulled = false;
  const core = mesh(
    holder,
    new T.SphereGeometry(1, 36, 24),
    // 中間最亮，往邊上暗下去，看起來是一團熱，不是一張紙片。
    new T.ShaderMaterial({
      uniforms: { color: { value: new T.Color() } },
      vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}',
      fragmentShader: 'varying vec3 n,v;uniform vec3 color;void main(){float f=pow(abs(dot(normalize(n),normalize(v))),1.6);gl_FragColor=vec4(color*mix(.22,1.7,f)+vec3(.5,.34,.16)*pow(f,5.),1.);}',
    }),
    0,
    height / 2,
    0,
  );
  const contact = mesh(
    root,
    new T.PlaneGeometry(7, 7),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: u,
      vertexShader:
        'varying vec2 p;void main(){p=2.*uv-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 p;uniform float dual,beat,split,burst;
 void main(){float r=length(p);float light=(.12+.31*beat+.58*split)*smoothstep(.08,.65,r);
 vec3 glow=mix(vec3(1.,.14,.02),vec3(.33,.74,1.),dual*smoothstep(-.24,.24,p.x));
 gl_FragColor=vec4(glow*light,(1.-smoothstep(.06,.99,r))*(1.-burst));}`,
    }),
    0,
    0.205,
    0,
  );
  contact.rotation.x = -pi / 2;
  const rng = random(4355),
    motes = [];
  for (let i = 0; i < 260; i++) motes.push(tau * rng(), rng(), rng());
  const sparks = new T.BufferGeometry();
  sparks.setAttribute('position', new T.Float32BufferAttribute(motes, 3));
  const dust = new T.Points(
    sparks,
    new T.ShaderMaterial({
      uniforms: { ...u, age: { value: 0 } },
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `uniform float age,dual,burst;varying vec4 col;
 void main(){
 float f=fract(position.y+age*(.09+.076*position.z));
 float a=position.x+f*2.;
 float r=mix(5.8,1.35,sqrt(f))+burst*position.z*5.;
 vec3 p=vec3(sin(a)*r,.17+f*f*(4.+4.*position.z),cos(a)*r);
 col=vec4(mix(vec3(1.,.44,.13),vec3(.6,.87,1.),dual*step(0.,p.x)),sin(f*3.14159)*(.43+.56*position.z));
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);gl_PointSize=1.+position.z*2.3;}`,
      fragmentShader:
        'varying vec4 col;void main(){gl_FragColor=col*max(0.,1.-length(gl_PointCoord*2.-1.));}',
    }),
  );
  dust.frustumCulled = false;
  root.add(dust);
  return (state) => {
    holder.visible = dust.visible = contact.visible = !!state;
    if (!state) return;
    const { dual, age, beat, split, burst, still } = state;
    u.dual.value = +dual;
    u.beat.value = beat;
    u.split.value = split;
    u.burst.value = burst;
    dust.material.uniforms.age.value = age;
    // 剛合攏時由小長到大。預覽還沒播放時停在第零秒，直接擺完整的一顆。
    const born = still ? 1 : 1 - (1 - Math.min(1, age / 0.45)) ** 3;
    holder.scale.set(1 + 0.018 * beat, 1 + 0.009 * beat, 1 + 0.018 * beat).multiplyScalar(Math.max(0.02, born));
    core.material.uniforms.color.value.set(dual ? 0xfff1ca : 0xff5109).multiplyScalar(1 + beat);
    core.scale.set(1.56, 2.61, 1.56).multiplyScalar(1 - burst);
  };
}
