// The ground you see: near tiles fine enough to walk on, wider tiles out to the rim. Farther off, one
// wide tile stands in for four near ones, with the same points and slopes, so there are fewer to draw.
import * as THREE from 'three';
import { windClock, windGLSL } from '../../floor-001/vegetation/wind.js';
import { CELL, NEAR, grid, shape, clamp, smooth, southPath, northPath, flockTrail, curve, inFloor, randomFrom } from './land.js';
import { TOWN, TOWN_MAP, LAMPS } from './town-plan.js';
import { FLOOR_RADIUS, PLACES, ROADS, GRANDPARENTS_FIELD, DARK_PATCHES } from './map.js';

const SIDE = 80, V = SIDE + 1;
const FINE = [-600, 600, -600, 1000]; // left, right, north edge, south edge of the finest tiles
const four = n => Array.from({ length: n }, () => new THREE.Vector4());
export const landUniforms = { uPits: { value: four(5) }, uPitMore: { value: four(5) }, uPitNear: { value: four(2) }, uPitNearMore: { value: four(2) }, uClaws: { value: new THREE.Vector4() }, uMask: { value: null }, uTown: { value: null }, uCarried: { value: new THREE.Vector4() }, uUse: { value: null }, uHeight: { value: null }, uDrift: { value: 0 }, uLamps: { value: 0 }, windClock };

// How worn each square metre is: footpath, flock trail, shade under stones, and grass length.
const MASK = 1, mw = (NEAR.right - NEAR.left) / MASK + 1, mh = (NEAR.back - NEAR.front) / MASK + 1;
const mask = new Uint8Array(mw * mh * 4);
export const PATH_REACH = 8;
function wear(line, channel) {
  const reach = PATH_REACH;
  for (let n = 1; n < line.length; n++) {
    const [ax, az] = line[n - 1], [bx, bz] = line[n], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    const i0 = Math.max(0, Math.floor(Math.min(ax, bx) - reach - NEAR.left)), i1 = Math.min(mw - 1, Math.ceil(Math.max(ax, bx) + reach - NEAR.left));
    const j0 = Math.max(0, Math.floor(Math.min(az, bz) - reach - NEAR.front)), j1 = Math.min(mh - 1, Math.ceil(Math.max(az, bz) + reach - NEAR.front));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = NEAR.left + i, z = NEAR.front + j, t = clamp(((x - ax) * dx + (z - az) * dz) / l2);
      const v = 255 * (1 - Math.hypot(x - ax - dx * t, z - az - dz * t) / reach), k = (j * mw + i) * 4 + channel;
      if (v > mask[k]) mask[k] = v;
    }
  }
}
// Bare earth along a line of [x, z, thickness], such as a root the soil has washed away from.
export function bareAlong(line) {
  for (let n = 1; n < line.length; n++) {
    const [ax, az, ar] = line[n - 1], [bx, bz, br] = line[n], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, reach = 5;
    for (let j = Math.floor(Math.min(az, bz) - reach - NEAR.front); j <= Math.ceil(Math.max(az, bz) + reach - NEAR.front); j++) for (let i = Math.floor(Math.min(ax, bx) - reach - NEAR.left); i <= Math.ceil(Math.max(ax, bx) + reach - NEAR.left); i++) {
      const x = NEAR.left + i, z = NEAR.front + j, t = clamp(((x - ax) * dx + (z - az) * dz) / l2), thick = ar + (br - ar) * t, d = Math.max(0, Math.hypot(x - ax - dx * t, z - az - dz * t) - 1.1 * thick - .2) * 1.5 + 1.6 * Math.max(0, .55 - thick);
      const v = 255 * (1 - d / PATH_REACH), k = (j * mw + i) * 4 + 1; if (d < 4.2 && v > mask[k]) mask[k] = v;
    }
  }
}
export function shadeUnder(x, z, radius, strength = .8) {
  const reach = Math.ceil(radius * 1.8);
  for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) {
    const a = Math.round(x - NEAR.left) + i, b = Math.round(z - NEAR.front) + j;
    if (a < 0 || b < 0 || a >= mw || b >= mh) continue;
    const d = Math.hypot(NEAR.left + a - x, NEAR.front + b - z), k = (b * mw + a) * 4 + 2;
    mask[k] = Math.max(mask[k], 255 * strength * (1 - smooth(d, radius * .7, radius * 1.8)));
  }
}

// What the far land is used for, painted once: red = crops, green = roads and yards, blue = dark ground.
function paintUse() {
  const size = 2048, canvas = document.createElement('canvas'), k = size / 7600;
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d', { willReadFrequently: true }), at = (x, z) => [(x + 3800) * k, (z + 3800) * k];
  c.fillStyle = '#000'; c.fillRect(0, 0, size, size);
  c.globalCompositeOperation = 'lighter';
  const random = randomFrom(26), [fx, fn] = GRANDPARENTS_FIELD.at, [ex, en] = PLACES.eastfallow.at, turn = -.16;
  // Fields lie in a patchwork around Eastfallow, lined up with the oldest one.
  for (let i = -5; i < 9; i++) for (let j = -5; j < 6; j++) {
    const u = i * 118, v = j * 88, x = fx + u * Math.cos(turn) - v * Math.sin(turn), z = -fn + u * Math.sin(turn) + v * Math.cos(turn);
    const d = Math.hypot(x - ex, z + en), crop = random();
    if (d < 150 || d > 330 + 210 * random() || (crop < .16 && (i || j))) continue;
    c.save(); c.translate(...at(x, z)); c.rotate(turn);
    c.fillStyle = `rgb(${Math.round(105 + 150 * random())},0,0)`;
    c.fillRect(-55 * k, -40 * k, 110 * k, 80 * k); c.restore();
  }
  c.strokeStyle = 'rgb(0,150,0)'; c.lineWidth = 6.5 * k; c.lineCap = c.lineJoin = 'round';
  for (const line of [southPath, northPath, ...ROADS.map(r => curve(r, { step: 20 }))]) {
    c.beginPath(); line.forEach(([x, z]) => c.lineTo(...at(x, z))); c.stroke();
  }
  c.strokeStyle = 'rgb(0,52,0)'; c.lineWidth = 9 * k;
  c.beginPath(); flockTrail.forEach(([x, z]) => c.lineTo(...at(x, z))); c.stroke();
  for (const name of ['bellwether', 'longfold', 'eastfallow', 'beamwright', 'hollowTower']) {
    const { at: [e, n], radius } = PLACES[name], [x, y] = at(e, -n), r = radius * k * (name === 'hollowTower' ? 2.4 : 1.05);
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgb(0,150,0)'); g.addColorStop(.55, 'rgb(0,72,0)'); g.addColorStop(1, 'rgb(0,0,0)');
    c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  for (const [e, n, r] of DARK_PATCHES) {
    const [x, y] = at(e, -n), R = r * k * 1.5, g = c.createRadialGradient(x, y, 0, x, y, R);
    g.addColorStop(0, 'rgb(0,0,235)'); g.addColorStop(.62, 'rgb(0,0,215)'); g.addColorStop(1, 'rgb(0,0,0)');
    c.fillStyle = g; c.fillRect(x - R, y - R, 2 * R, 2 * R);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.flipY = false; map.anisotropy = 8;
  return map;
}

// Places where the turf gives way (hollows.js): x, z, size, and how far along it is (0 sound, below 1 cracking, 1 fallen).
export const pitGLSL = `
  float pitEdge(float a,float s){return 1.+.075*sin(2.*a+s)+.06*sin(3.*a+2.3*s)+.035*sin(5.*a+4.1*s)+.02*sin(9.*a+7.*s);}
  // How far out from the middle, 1 at the edge. Large when nowhere near.
  float pitOut(vec2 p,vec4 pit,float seed){vec2 d=p-pit.xy;float q=dot(d,d);if(pit.w<=0.||q>pit.z*pit.z*2.)return 9.;return sqrt(q)/(pit.z*pitEdge(atan(d.y,d.x),seed));}`;

// Shared by the ground and the grass, so a blade has the colour of the soil it stands on.
export const toneGLSL = /* glsl */ `
  float turfHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
  float turfNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(turfHash(i),turfHash(i+vec2(1.,0.)),f.x),mix(turfHash(i+vec2(0.,1.)),turfHash(i+vec2(1.)),f.x),f.y);}
  uniform float uDrift;
  // Shadows of clouds, crossing from the shepherds' side in the west to the wheat in the east.
  float cloudShade(vec2 p){
    vec2 q=(p-vec2(uDrift*7.5,uDrift*1.6)+vec2(900.,300.))*.00125;
    float c=turfNoise(q)*.55+turfNoise(q*2.3+5.)*.29+turfNoise(q*5.1+9.)*.16;
    return 1.-.38*smoothstep(.54,.68,c);
  }
  // Flowers around the tree: pale and deep pink, a little lilac and white, each colour in its own places.
  vec3 petalHue(vec2 p,float own){
    float k=turfNoise(p*.05+9.)*2.6+own*2.2;
    return k<1.5?vec3(.88,.42,.56):k<2.4?vec3(.90,.62,.71):k<3.2?vec3(.80,.24,.42):k<4.1?vec3(.64,.42,.72):vec3(.90,.86,.84);
  }
  // Where those flowers show from far off. In spots, not a wash: pink laid thinly over green turns brown.
  float blushing(vec2 p){
    float home=1.-smoothstep(90.,360.,length(p)),drift=turfNoise(p*.11+80.),much=mix(.50*smoothstep(.52,.74,drift),.08+.74*smoothstep(.22,.52,drift),home);
    return smoothstep(1.-much-.09,1.-much+.09,turfNoise(p*.95+7.)*.5+turfNoise(p*2.6)*.5)*(1.-smoothstep(430.,650.,length(p)));
  }
  vec3 turfTone(vec2 p,float dip){
    float a=turfNoise(p*.0043+3.),b=turfNoise(p*.019),c=turfNoise(p*.071+b*2.);
    vec3 g=mix(vec3(.098,.178,.030),vec3(.152,.232,.040),c);
    g=mix(g,vec3(.248,.262,.072),smoothstep(.42,.80,a*.55+b*.45)*.55);
    g=mix(g,vec3(.062,.142,.030),clamp(dip,0.,1.)*.60);
    return mix(g,vec3(.262,.246,.092),clamp(-dip,0.,1.)*.45);
  }`;

function groundMaterial() {
  const material = new THREE.MeshStandardMaterial({ roughness: .96, metalness: 0 });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, landUniforms);
    shader.vertexShader = `attribute float dip;varying float vDip;varying vec3 vLand;varying vec3 vUp;uniform vec4 uPits[5],uPitMore[5];${pitGLSL}\n` + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDip=dip;vLand=position;vUp=normal;for(int i=0;i<5;i++)if(uPitMore[i].w>0.&&uPits[i].w<1.)transformed.y-=uPitMore[i].w*(1.-smoothstep(.5,1.,pitOut(position.xz,uPits[i],uPitMore[i].x)));');
    shader.fragmentShader = `
      uniform sampler2D uMask,uUse,uTown;uniform float uLamps;
      varying float vDip;varying vec3 vLand;varying vec3 vUp;
      uniform vec4 uPits[5],uPitMore[5],uClaws,uCarried;
      ${windGLSL}${toneGLSL}${pitGLSL}
      // One small petal lying in most squares of a grid, each turned its own way.
      float petalsLying(vec2 q){
        vec2 c=floor(q),d=q-c-.5-(vec2(turfHash(c+3.),turfHash(c+17.3))-.5)*.5;float a=turfHash(c+41.)*6.2832,m=cos(a),n=sin(a);
        d=vec2(m*d.x+n*d.y,m*d.y-n*d.x);
        return (1.-smoothstep(.17,.23,length(d*vec2(1.,1.65))))*step(.42,turfHash(c+71.));
      }
      float landBump,paving,spill;vec2 settTilt;
    ` + shader.fragmentShader
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if(dot(vLand.xz,vLand.xz)>${(FLOOR_RADIUS ** 2).toFixed(1)})discard;
        float torn=0.,crumbs=0.;
        for(int i=0;i<5;i++){
          float k=pitOut(vLand.xz,uPits[i],uPitMore[i].x),w=uPits[i].w;if(k>1.5)continue;if(w>=1.&&k<1.)discard;
          vec2 d=vLand.xz-uPits[i].xy;float turn=atan(d.y,d.x)-uPitMore[i].y,along=abs(atan(sin(turn),cos(turn)))/3.1416,jag=(turfNoise(vLand.xz*1.7)-.5)*.13+(turfNoise(vLand.xz*6.3)-.5)*.045;
          // The crack starts at one place and runs both ways round. Finer ones follow inside it.
          if(w<1.){
            float grown=1.-smoothstep(w*1.25-.10,w*1.25,along),wide=.07+.24*w*w,off=abs(k-1.+jag)*uPits[i].z;
            torn=max(torn,grown*(1.-smoothstep(wide*.55,wide,off)));
            off=abs(k-.66+jag*2.)*uPits[i].z;torn=max(torn,(1.-smoothstep(w*1.1-.55,w*1.1-.45,along))*(1.-smoothstep(.02+.05*w,.05+.07*w,off)));
            float spoke=abs(sin(turn*3.5+jag*9.))*k*uPits[i].z*.3;torn=max(torn,step(.45,w)*step(k,1.)*step(.3,k)*(1.-smoothstep(.02,.05+.05*w,spoke))*smoothstep(.45,.9,w));
          }else crumbs=max(crumbs,1.-smoothstep(1.,1.+.55/uPits[i].z*(1.+4.*abs(jag)*6.),k));
        }`)
      .replace('#include <color_fragment>', `
        vec2 p=vLand.xz;
        float away=distance(vLand,cameraPosition),near=1.-smoothstep(25.,120.,away),middle=1.-smoothstep(150.,700.,away);
        float fine=mix(.5,turfNoise(p*.9),middle),grain=mix(.5,turfNoise(p*5.3)*.35+turfNoise(p*17.)*.35+turfNoise(vec2(p.x*38.+p.y*9.,p.y*46.-p.x*7.))*.30,near);
        vec3 land=turfTone(p,vDip)*(.80+.40*fine)*(.52+.96*grain);
        land=mix(land,petalHue(p,turfNoise(p*1.9+5.))*1.05,smoothstep(30.,46.,away)*blushing(p)*.72);
        // Fallen petals, thickest under the crown and on the side the wind blows toward.
        float litter=1.-smoothstep(24.,86.,length(p-vec2(8.,4.))),close=1.-smoothstep(6.,18.,away);
        float lying=mix(.17,max(petalsLying(p*9.),petalsLying(p*7.3+31.)),close);
        land=mix(land,mix(vec3(.80,.47,.57),vec3(.88,.68,.74),turfNoise(p*13.)),litter*lying*.92);
        // Gusts run over the slopes as paler bands.
        land*=1.+.17*(gustAt(p*.55)-.55)*(1.-smoothstep(500.,1700.,away));
        vec4 use=texture2D(uUse,p/7600.+.5);
        float rows=mix(.5,turfNoise(vec2(p.x*.16+p.y*.98,p.y*.03)*.5),middle);
        land=mix(land,mix(vec3(.205,.185,.052),vec3(.42,.285,.085),use.r)*(.86+.28*rows),smoothstep(.12,.34,use.r));
        vec3 soil=mix(vec3(.150,.104,.060),vec3(.250,.190,.120),fine*.55+grain*.45);
        vec2 q=(p-vec2(${NEAR.left.toFixed(1)},${NEAR.front.toFixed(1)}))/vec2(${(NEAR.right - NEAR.left).toFixed(1)},${(NEAR.back - NEAR.front).toFixed(1)});
        float inside=step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.);
        vec4 worn=texture2D(uMask,(q*vec2(${mw - 1}.,${mh - 1}.)+.5)/vec2(${mw}.,${mh}.))*inside;
        land=mix(land,soil*1.05,clamp(use.g*1.25,0.,.92)*(1.-inside*step(.02,max(worn.r,worn.g))*smoothstep(${(TOWN.wall - 4).toFixed(1)},${(TOWN.wall + 16).toFixed(1)},distance(p,vec2(${TOWN.x.toFixed(1)},${TOWN.z.toFixed(1)})))));
        float edge=(1.-worn.r)*${PATH_REACH.toFixed(1)}+(turfNoise(p*1.7)-.5)*.9+(turfNoise(p*.6)-.5)*.7;
        float path=(1.-smoothstep(.45,1.15,edge))*step(.01,worn.r);
        float lane=(1.-worn.g)*${PATH_REACH.toFixed(1)}+(turfNoise(p*.8)-.5)*2.4;
        float trail=(1.-smoothstep(1.2,3.9,lane))*step(.01,worn.g);
        land=mix(land,soil*vec3(.72,.80,.66),trail*(.34+.5*smoothstep(.42,.75,turfNoise(p*1.3)*.6+grain*.4)));
        float stones=smoothstep(.70,.78,turfNoise(p*17.+7.)*.8+turfNoise(p*41.)*.2)*(1.-smoothstep(6.,28.,away));
        land=mix(land,mix(soil*1.25*(.80+.40*turfNoise(p*2.1)),vec3(.30,.27,.23)*(.7+.5*turfNoise(p*23.)),stones*.7),path*.92);
        landBump=path*stones;
        // Bellwether's streets and its square, and the shade at the foot of its houses and walls.
        paving=0.;spill=0.;settTilt=vec2(0.);
        vec2 t=(p-vec2(${TOWN_MAP.left.toFixed(1)},${TOWN_MAP.top.toFixed(1)}))/${TOWN_MAP.size.toFixed(1)};
        if(t.x>0.&&t.x<1.&&t.y>0.&&t.y<1.){
          vec4 town=texture2D(uTown,t);float in_=(town.r*255.-128.)/48.,ringed=step(distance(p,vec2(${TOWN.x.toFixed(1)},${TOWN.z.toFixed(1)})),${TOWN.square.toFixed(1)});spill=town.a*(1.-town.g*.6);
          paving=smoothstep(-.10,.12,in_+(turfNoise(p*2.1)-.5)*.42*(1.-ringed));
          land=mix(land,soil*(.92+.2*fine),smoothstep(.15,.8,town.b+(turfNoise(p*1.4)-.5)*.5)*.85);
          if(paving>0.){
            float sharp=1.-smoothstep(14.,46.,away),tone=.5,joint=0.;
            if(sharp>0.){
              if(ringed>.5){ // the square: rings of cut stone round the gate
                vec2 c=p-vec2(${TOWN.x.toFixed(1)},${TOWN.z.toFixed(1)});float r=length(c)/.46,ring=floor(r),n=floor(6.2832*(ring+.5)*.46/.66),u=(atan(c.y,c.x)/6.2832+.5)*n+turfHash(vec2(ring,3.))*.9;
                vec2 l=vec2(fract(u)-.5,fract(r)-.5),e=(.5-abs(l))*vec2(.66,.46);tone=turfHash(vec2(mod(floor(u),n),ring));
                joint=1.-smoothstep(.012,.040,min(e.x,e.y));vec2 d=c/max(length(c),.01);settTilt=(d*l.y+vec2(-d.y,d.x)*l.x)*smoothstep(.10,.02,min(e.x,e.y));
              }else{ // the streets: rounded field stones, each its own size
                vec2 q=p*2.75,g=floor(q),toward=vec2(0.);float a=9.,b=9.;
                for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 o=g+vec2(float(i),float(j)),s=o+.5+.72*(vec2(turfHash(o+7.),turfHash(o+31.))-.5)-q;float d=dot(s,s);if(d<a){b=a;a=d;toward=s;tone=turfHash(o+53.);}else b=min(b,d);}
                a=sqrt(a);b=sqrt(b);joint=1.-smoothstep(.04,.17,b-a);settTilt=-toward*.75*smoothstep(.02,.3,b-a);
              }
            }
            vec3 stone=mix(vec3(.235,.222,.200),vec3(.375,.355,.320),mix(.5,tone,sharp*.85))*(.92+.16*turfNoise(p*.23))*(.9+.2*mix(.5,grain,sharp));
            stone=mix(stone*mix(.95,1.,sharp),mix(soil*.62,vec3(.075,.095,.035),turfNoise(p*.9)),joint*sharp*.88);
            land=mix(land,stone*mix(1.,1.30,ringed),paving);settTilt*=sharp*paving;
          }
          land*=1.-.50*town.g*(1.-.3*uLamps);
        }
        land*=1.-.62*worn.b;
        land=mix(mix(land,soil*.62,crumbs*.85),vec3(.016,.011,.007),torn);
        if(uClaws.w>0.){ // where Burr dug his claws in: two scuffed spots, four furrows in each. x, z, the way he faced, how much
          vec2 d=p-uClaws.xy;d=vec2(d.x*cos(uClaws.z)-d.y*sin(uClaws.z),d.x*sin(uClaws.z)+d.y*cos(uClaws.z));d.x=abs(d.x)-.070;
          float bare=1.-smoothstep(.55,1.05,length((d-vec2(0.,.45))/vec2(.062,.125))+(turfNoise(p*38.)-.5)*.75),toe=d.x/.0165,ends=.50+.05*turfHash(vec2(floor(toe),7.));
          float furrow=(1.-smoothstep(.17,.36,abs(fract(toe)-.5)))*step(abs(toe),2.)*smoothstep(.37,.40,d.y)*(1.-smoothstep(ends-.04,ends,d.y));
          land=mix(land,soil*.85*(.6+.8*turfNoise(p*90.)),bare*.9*uClaws.w);land=mix(land,soil*.18,furrow*.9*uClaws.w);
        }
        float rock=max(1.-smoothstep(.62,.80,vUp.y+.10*(fine-.5)),smoothstep(3080.,3260.,-p.y)*(1.-smoothstep(380.,620.,abs(p.x+600.))));
        land=mix(land,vec3(.255,.245,.235)*(.7+.6*fine),rock);
        land=mix(land,vec3(.030,.034,.020),use.b*.92);
        // Broad changes of pasture, seen best from the hilltop.
        float field=turfNoise(p*.0021+11.)*.6+turfNoise(p*.0057+2.)*.4;
        land*=mix(1.,.72+.56*field,smoothstep(250.,900.,away));
        diffuseColor.rgb=land*cloudShade(p);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // Lit windows warm the ground of the town and the villages.
        ${['bellwether', 'longfold', 'eastfallow', 'beamwright'].map(n => { const { at: [e, north], radius } = PLACES[n]; return `totalEmissiveRadiance+=uLamps*vec3(.30,.155,.055)*exp(-dot(vLand.xz-vec2(${e.toFixed(1)},${(-north).toFixed(1)}),vLand.xz-vec2(${e.toFixed(1)},${(-north).toFixed(1)}))/${(radius * radius * .5).toFixed(1)})*(.25+diffuseColor.g*3.)${n === 'bellwether' ? '*mix(.16,1.,smoothstep(70.,420.,distance(vLand,cameraPosition)))' : ''};`; }).join('')}
        // Close to, the lamps on the square each light their own bit of it, and lit windows the ground below them.
        if(uCarried.w>0.)totalEmissiveRadiance+=uCarried.w*vec3(1.5,.80,.28)*diffuseColor.rgb*exp(-distance(vLand,uCarried.xyz)*.55); // Wren's lantern
        totalEmissiveRadiance+=spill*smoothstep(.28,.9,uLamps)*vec3(1.25,.62,.20)*diffuseColor.rgb;
        ${LAMPS.map(p => `totalEmissiveRadiance+=uLamps*vec3(1.5,.80,.30)*diffuseColor.rgb*exp(-distance(vLand.xz,vec2(${p.x.toFixed(1)},${p.z.toFixed(1)}))*.42);`).join('')}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec2 e=vec2(.10,0.);
          #define BUMP(a) (turfNoise((a)*2.3)*.10+turfNoise((a)*7.)*.035)
          float h=BUMP(p);
          vec3 tilt=vec3(h-BUMP(p+e.xy),0.,h-BUMP(p+e.yx))/e.x;
          normal=normalize(normal+(viewMatrix*vec4(tilt*(near*.55*(1.-.75*paving))+vec3(settTilt.x,0.,settTilt.y),0.)).xyz);
        }`);
  };
  return material;
}

// One tile: a square grid with a skirt, and coarser index lists for when it is far away.
const STRIDES = [1, 2, 4, 8];
const indexes = STRIDES.map(s => {
  const list = [], n = SIDE / s, id = (i, j) => j * s * V + i * s;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = id(i, j), b = id(i + 1, j), c = id(i, j + 1), d = id(i + 1, j + 1);
    list.push(a, c, b, b, c, d);
  }
  const skirt = V * V; // four rows of lowered edge points: north, south, west, east
  for (let i = 0; i < n; i++) {
    const p = i * s, q = p + s;
    list.push(p, q, skirt + p, q, skirt + q, skirt + p);
    list.push(SIDE * V + p, skirt + V + p, SIDE * V + q, SIDE * V + q, skirt + V + p, skirt + V + q);
    list.push(p * V, skirt + 2 * V + p, q * V, q * V, skirt + 2 * V + p, skirt + 2 * V + q);
    list.push(p * V + SIDE, q * V + SIDE, skirt + 3 * V + p, q * V + SIDE, skirt + 3 * V + q, skirt + 3 * V + p);
  }
  return new THREE.BufferAttribute(new Uint16Array(list), 1);
});
const DIP = 20; // metres to each side when judging whether a spot is a hollow or a crest
const inGrid = (x, z) => x >= NEAR.left && x <= NEAR.right && z >= NEAR.front && z <= NEAR.back, high = (x, z) => inGrid(x, z) ? grid.height[((z - NEAR.front) / CELL) * grid.columns + (x - NEAR.left) / CELL] : shape(x, z);
/** standsIn: it takes the place of finer tiles, so its slopes are measured as finely as theirs. */
function tile(left, top, size, standsIn = false) {
  const step = size / SIDE, edge = DIP / step, W = V + 2 * edge, h = new Float32Array(W * W);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = left + (i - edge) * step, z = top + (j - edge) * step;
    h[j * W + i] = Number.isInteger(step / CELL) ? high(x, z) : shape(x, z);
  }
  const count = V * V + 4 * V, position = new Float32Array(count * 3), normal = new Float32Array(count * 3), dip = new Float32Array(count);
  const drop = step * 1.6 + 1, put = (k, i, j, lower) => {
    const c = (j + edge) * W + i + edge, x = left + i * step, z = top + j * step, a = standsIn ? CELL : step, nx = standsIn ? high(x - a, z) - high(x + a, z) : h[c - 1] - h[c + 1], nz = standsIn ? high(x, z - a) - high(x, z + a) : h[c - W] - h[c + W], l = Math.hypot(nx, 2 * a, nz);
    position.set([left + i * step, h[c] - lower, top + j * step], k * 3);
    normal.set([nx / l, 2 * a / l, nz / l], k * 3);
    dip[k] = clamp((h[c - edge] + h[c + edge] + h[c - edge * W] + h[c + edge * W] - 4 * h[c]) / 5, -1, 1);
  };
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) put(j * V + i, i, j, 0);
  for (let i = 0; i < V; i++) {
    put(V * V + i, i, 0, drop); put(V * V + V + i, i, SIDE, drop);
    put(V * V + 2 * V + i, 0, i, drop); put(V * V + 3 * V + i, SIDE, i, drop);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute('dip', new THREE.BufferAttribute(dip, 1));
  geometry.setIndex(indexes[0]);
  geometry.computeBoundingSphere(); geometry.computeBoundingBox();
  return geometry;
}

export function createGround(scene) {
  wear(southPath, 0); wear(northPath, 0); wear(flockTrail, 1);
  const tiles = [], wide = [], material = groundMaterial();
  const lay = (geometry, size, shaded = size === 200) => { const mesh = new THREE.Mesh(geometry, material); mesh.receiveShadow = shaded; mesh.matrixAutoUpdate = false; mesh.name = 'Ground ' + size; scene.add(mesh); const t = { mesh, box: geometry.boundingBox, step: size / SIDE, level: 0 }; tiles.push(t); return t; };
  (function split(left, top, size) {
    const away = Math.max(FINE[0] - left - size, left - FINE[1], FINE[2] - top - size, top - FINE[3], 0 - 1e9);
    const wanted = away < 0 ? 200 : away < 1000 ? 800 : 1600;
    if (size > wanted) {
      const s = size / 2, parts = [[0, 0], [s, 0], [0, s], [s, s]].map(([a, b]) => split(left + a, top + b, s));
      if (s === 200) { const whole = lay(tile(left, top, size, true), size, true); whole.standsIn = true; whole.mesh.visible = false; wide.push({ whole, parts, near: true, from: 1 }); } // the shade of the tree is seen from far off, so it falls on these too
      return;
    }
    const cx = clamp(0, left, left + size), cz = clamp(0, top, top + size);
    if (!inFloor(cx, cz)) return;
    return lay(tile(left, top, size), size);
  })(-6400, -6400, 12800);
  return {
    tiles, wide, material,
    /** town: the map of the streets, from town.js. */
    finish(town) { // after stones have added their shade
      const m = new THREE.DataTexture(mask, mw, mh, THREE.RGBAFormat);
      m.magFilter = THREE.LinearFilter; m.minFilter = THREE.LinearMipmapLinearFilter; m.generateMipmaps = true; m.anisotropy = 8; m.needsUpdate = true;
      const data = new Float32Array(grid.columns * grid.rows * 2);
      for (let i = 0; i < grid.height.length; i++) { data[i * 2] = grid.height[i]; data[i * 2 + 1] = grid.hollow[i]; }
      const h = new THREE.DataTexture(data, grid.columns, grid.rows, THREE.RGFormat, THREE.FloatType);
      h.needsUpdate = true;
      landUniforms.uMask.value = m; landUniforms.uTown.value = town; landUniforms.uHeight.value = h; landUniforms.uUse.value = paintUse();
    },
    update(camera, lit) {
      landUniforms.uLamps.value = lit.lamps;
      const levelAt = (t, step) => { const wanted = t.box.distanceToPoint(camera.position) / (step * 38); return wanted < 1 ? 0 : wanted < 2.2 ? 1 : wanted < 5 ? 2 : 3; };
      for (const w of wide) { const near = levelAt(w.whole, CELL) < w.from; if (near !== w.near) { w.near = near; w.whole.mesh.visible = !near; for (const t of w.parts) t.mesh.visible = near; } } // beyond 95 m the four near ones would skip every other point anyway
      for (const t of tiles) {
        if (!t.mesh.visible) continue; const level = t.standsIn ? levelAt(t, CELL) - 1 : levelAt(t, t.step);
        if (level !== t.level) { t.level = level; t.mesh.geometry.setIndex(indexes[level]); }
      }
    },
  };
}
