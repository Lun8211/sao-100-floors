// How Wren looks: Floor 1's people kit dressed as a scout, with what the kit doesn't have added here. Leather
// armour laced up the front, plates on the shoulders, a short sword in its sheath and a bowl for the soup. Three
// things give Wren away to anyone who looks closely (npc-wren.md): mud on the boots every morning, a lantern in
// broad daylight, and chalk on the fingers.
import * as THREE from 'three';
import { dress } from '../../floor-001/wilds/people/wardrobe.js';
import { Maker } from './house-shape.js';
import { smooth, hash } from './land.js';

const { sin, cos, abs, hypot, max, min, PI } = Math;
export const LOOK = {
  face: { eyes: '#5d7052', age: 0 }, build: .80, skin: '#d2a07c', hair: '#5b4333', hairStyle: 'tousled', top: '#6b4a32', sleeves: '#a89a80', legs: '#4b4a44', boots: '#4a3526', bootHeight: .3,
  belt: '#3d2a1c', bracers: '#5a3f2a', hem: { color: '#5f422c', length: .3 }, gear: ['pouch'],
};
// What a surface is made of. 4 is the kit's own leather.
const LINEN = 3.1, CUIRASS = 4.2, SKIRT = 4.4, PLATE = 4.6, LOWER_PLATE = 4.8, SHEATH = 5, WOOD = -1, STEEL = -2, SKIN = -3, HAIR = -4;
// The kit gives each piece one flat colour, in this order. That is how to find them again.
const PIECES = ['face', 'eyes', 'iris', 'brow', 'skin', 'hair', 'chest', 'sleeves', 'collar', 'trousers', 'boots', 'skirt', 'belt', 'bracers', 'pouch'];
const DYED = { chest: '#6f4a32', skirt: '#5f3e29', bracers: '#5e3b22', belt: '#3c2717' }; // leather: the kit would turn it the grey-brown of village cloth
const MADE_OF = { face: SKIN, skin: SKIN, hair: HAIR, chest: CUIRASS, sleeves: LINEN, skirt: SKIRT };

function sort(geometry) {
  const color = geometry.attributes.color.array, runs = [];
  for (let i = 0; i < color.length; i += 3) { const last = runs.at(-1); if (last && abs(color[i] - last.c[0]) + abs(color[i + 1] - last.c[1]) + abs(color[i + 2] - last.c[2]) < 1e-6) last.to++; else runs.push({ c: [color[i], color[i + 1], color[i + 2]], from: i / 3, to: i / 3 + 1 }); }
  if (runs.length !== PIECES.length) throw new Error(`Floor 1's wardrobe has changed: ${runs.length} pieces`); return Object.fromEntries(runs.map((r, i) => [PIECES[i], r]));
}

/** The sword in its sheath, hanging down from the belt: the mouth of the sheath is at 0, 0, 0. */
function sword(fine) {
  const m = new Maker(), leather = 0x4a3222, steel = 0x9a9c9e, n = fine ? 10 : 6, flat = new THREE.Matrix4().makeScale(.42, 1, 1);
  m.at(flat).pole([0, -.50, 0], [0, 0, 0], .030, n, leather, { kind: SHEATH, ends: 'a', end: leather, up: [0, 0, 1] }).pole([0, -.545, 0], [0, -.46, 0], .033, n, steel, { kind: STEEL, ends: 'ab', end: steel, up: [0, 0, 1] }).pole([0, -.045, 0], [0, .004, 0], .034, n, steel, { kind: STEEL, ends: 'ab', end: 0x3a3a3c, up: [0, 0, 1] });
  m.at(null).box(0, .006, 0, .030, .020, .150, steel, STEEL).pole([0, .026, 0], [0, .125, 0], .0150, n, 0x2e221a, { kind: SHEATH, ends: '', up: [0, 0, 1] }).pole([0, .122, 0], [0, .152, 0], .021, n, steel, { kind: STEEL, end: steel, up: [0, 0, 1] }); return m;
}
/** A wooden bowl of soup. Its foot is at 0, 0, 0. */
function bowl(fine) {
  const m = new Maker(), n = fine ? 14 : 8, ring = (r, y) => Array.from({ length: n }, (_, i) => { const a = i * 2 * PI / n; return [r * sin(a), y, r * cos(a)]; }), wood = 0x9a7248, out = [[.030, 0], [.052, .018], [.066, .045], [.069, .058]].map(([r, y]) => ring(r, y)), inside = [ring(.063, .058), ring(.058, .044)];
  const band = (a, b, hex) => a.forEach((p, i) => { const j = (i + 1) % n; m.face([p, a[j], b[j], b[i]], hex, WOOD); }); for (let i = 1; i < out.length; i++) band(out[i - 1], out[i], wood); band(out.at(-1), inside[0], 0xb38a5a); band(inside[0], inside[1], 0x7d5a38); return m.face(inside[1], 0xc08a4a, 0);
}

/** Returns the kit's outfit with two more bones, 'Sword' and 'Bowl'. */
export function dressWren(wardrobe, fine) {
  const outfit = dress(wardrobe, 'wren', LOOK), old = outfit.geometry, piece = sort(old), like = old.attributes, P = like.position.array, N = like.normal.array, F = like.fabric.array, I = old.index.array, inside = (r, i) => i >= r.from && i < r.to;
  for (const [name, stuff] of Object.entries(MADE_OF)) F.fill(stuff, piece[name].from, piece[name].to);
  const C = like.color.array, UV = like.uv.array, dyed = new THREE.Color(); for (const [name, hex] of Object.entries(DYED)) { dyed.set(hex); for (let i = piece[name].from; i < piece[name].to; i++) dyed.toArray(C, i * 3); }
  const [sx, sy, sw, sh] = wardrobe.cells.shoes; for (let i = piece.boots.from; i < piece.boots.to; i++) if (UV[i * 2] >= sx && UV[i * 2] <= sx + sw && UV[i * 2 + 1] >= sy && UV[i * 2 + 1] <= sy + sh) for (let k = 0; k < 3; k++) C[i * 3 + k] *= .60; // the kit's shoes are drawn on white, its boot legs on grey
  // Armour stands a little off the body.
  for (let i = piece.chest.from; i < piece.chest.to; i++) { const much = .007 * smooth(P[i * 3 + 1], .98, 1.06); for (let k = 0; k < 3; k++) P[i * 3 + k] += N[i * 3 + k] * much; } for (let i = piece.belt.from; i < piece.belt.to; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] += N[i * 3 + k] * .008;
  for (let i = piece.brow.from; i < piece.brow.to; i++) P[i * 3 + 1] += (.040 - abs(P[i * 3])) * .13; // the kit's brows slope down to the middle, which looks cross
  // Skin and trousers nobody can see.
  const hidden = i => inside(piece.skin, i) ? abs(P[i * 3]) < .50 && (P[i * 3 + 1] < 1.42 || abs(P[i * 3]) > .12) : inside(piece.trousers, i) && P[i * 3 + 1] > .92, index = []; for (let t = 0; t < I.length; t += 3) if (!(hidden(I[t]) && hidden(I[t + 1]) && hidden(I[t + 2]))) index.push(I[t], I[t + 1], I[t + 2]);

  const count = P.length / 3, [cx, cy, cw, ch] = wardrobe.cells.plain, plain = [cx + cw / 2, cy + ch / 2], more = { position: [], normal: [], uv: [], color: [], fabric: [], skinIndex: [], skinWeight: [] }, tint = new THREE.Color();
  // Two plates over each shoulder: the armour and sleeve underneath, once more, a little farther out.
  for (const [from, to, low, out, hex, stuff] of [[.112, .212, 1.35, .0165, '#6b4329', PLATE], [.170, .270, 1.33, .0115, '#7a4f31', LOWER_PLATE]]) { // their edges are cut in the material below
    const seen = new Map(); tint.set(hex);
    const add = i => { if (seen.has(i)) return seen.get(i); const at = count + more.fabric.length, x = abs(P[i * 3]), edge = min(1, (x - from) / .012 + .55, (to - x) / .012 + .55), k = out * max(.55, edge); more.position.push(...[0, 1, 2].map(j => P[i * 3 + j] + N[i * 3 + j] * k)); more.normal.push(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); more.uv.push(...plain); more.color.push(tint.r, tint.g, tint.b); more.fabric.push(stuff); for (let j = 0; j < 4; j++) { more.skinIndex.push(like.skinIndex.array[i * 4 + j]); more.skinWeight.push(like.skinWeight.array[i * 4 + j]); } seen.set(i, at); return at; };
    for (let t = 0; t < I.length; t += 3) { const abc = [I[t], I[t + 1], I[t + 2]]; if (abc.every(i => inside(piece.chest, i) || inside(piece.sleeves, i)) && abc.some(i => abs(P[i * 3]) > from && abs(P[i * 3]) < to && P[i * 3 + 1] > low)) index.push(...abc.map(add)); }
  }
  // Sword and bowl, each on a bone of its own.
  const bones = outfit.bones.length; [sword(fine), bowl(fine)].forEach((m, b) => {
    const first = count + more.fabric.length, n = m.stuff.length / 2; more.position.push(...m.position); more.normal.push(...m.normal); more.color.push(...m.color); for (let i = 0; i < n; i++) { more.uv.push(...plain); more.fabric.push(m.stuff[i * 2] === 3 ? STEEL : m.stuff[i * 2]); more.skinIndex.push(bones + b, 0, 0, 0); more.skinWeight.push(1, 0, 0, 0); } for (const i of m.index) index.push(first + i);
  });
  const g = new THREE.BufferGeometry(), join = (name, size, Type = Float32Array) => { const a = like[name].array, out = new Type(a.length + more[name].length); out.set(a); out.set(more[name], a.length); g.setAttribute(name, new THREE.BufferAttribute(out, size)); };
  join('position', 3); join('normal', 3); join('uv', 2); join('color', 3); join('fabric', 1); join('skinIndex', 4, Uint16Array); join('skinWeight', 4); g.setIndex(index); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.4); old.dispose();
  const upright = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().set(-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1)).invert(), extra = ['Sword', 'Bowl'];
  return { ...outfit, geometry: g, bones: [...outfit.bones, ...extra.map(n => ({ n, p: -1 }))], rest: [...outfit.rest, ...extra.map(() => new THREE.Vector3())], turn: [...outfit.turn, ...extra.map(() => upright)], index: new Map([...outfit.index, ...extra.map((n, k) => [n, bones + k])]) };
}

/** smile: 1 narrows the eyes and lifts the corners of the mouth. fill: daylight thrown up from the bright square into the shade of the porch. mud: 1 fresh from the hills, 0 clean. gone: how far Wren has slipped out of sight. lamp: the lantern, seen from the camera, and how bright. */
export function wrenMaterial(base) {
  const material = base.clone(), own = { uMud: { value: .3 }, uGone: { value: 0 }, uFill: { value: 0 }, uSmile: { value: 0 }, uLamp: { value: new THREE.Vector4(0, 0, 0, 0) } }; material.name = 'Wren'; material.customProgramCacheKey = () => 'f026-wren'; material.userData.own = own;
  material.onBeforeCompile = shader => {
    base.onBeforeCompile(shader); Object.assign(shader.uniforms, own);
    // The kit's face has no expressions, so the part round each eye is squeezed a little, lashes and all.
    shader.vertexShader = 'uniform float uSmile;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      if(position.y>1.5&&position.z>.05){
        vec2 e=(vec2(abs(position.x),position.y)-vec2(.040,1.603))/vec2(.034,.027);float w=exp(-dot(e,e)*.75);transformed.y+=(1.598-position.y)*.56*w*uSmile+.0022*w*uSmile;
        vec2 m=(vec2(abs(position.x),position.y)-vec2(.021,1.541))/vec2(.016,.012);transformed.y+=exp(-dot(m,m))*(.0020+.0045*uSmile); // at rest, too, they are never quite serious
      }`);
    const add = (mark, before, after = '') => { if (!shader.fragmentShader.includes(mark)) return console.warn('Wren: the people material has changed near ' + mark); shader.fragmentShader = shader.fragmentShader.replace(mark, before + mark + after); };
    add('#include <common>', '', `
      uniform float uMud,uGone,uFill;uniform vec4 uLamp;float wrHigh,wrNear;
      float wrHash(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
      float wrNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(mix(wrHash(i),wrHash(i+vec3(1,0,0)),f.x),mix(wrHash(i+vec3(0,1,0)),wrHash(i+vec3(1,1,0)),f.x),f.y),
          mix(mix(wrHash(i+vec3(0,0,1)),wrHash(i+vec3(1,0,1)),f.x),mix(wrHash(i+vec3(0,1,1)),wrHash(i+1.),f.x),f.y),f.z);}
      vec3 wrHide(vec3 c,float k){float a=wrNoise(restAt*9.+k),b=wrNoise(restAt*vec3(70.,46.,70.)+k),cr=1.-abs(2.*wrNoise(restAt*vec3(24.,34.,24.)+k)-1.);wrHigh=.0005*b*wrNear-.0009*smoothstep(.86,.99,cr)*wrNear;
        c*=.70+.34*a+.22*(b-.5)*wrNear;c*=1.-.30*smoothstep(.88,.99,cr)*wrNear;return mix(c,c*vec3(1.35,1.24,1.10),smoothstep(.62,.86,a)*.6);}
      float wrLine(float d,float w){return 1.-smoothstep(w,w+max(fwidth(d),.0008),abs(d));}`);
    add('#include <roughnessmap_fragment>', `
      { vec3 c=diffuseColor.rgb;wrHigh=0.;wrNear=1.-smoothstep(.0007,.0030,length(fwidth(restAt)));vec3 r=restAt;
        if(uGone>0.&&wrHash(vec3(floor(gl_FragCoord.xy),1.))<uGone)discard;
        if(vFabric>4.5&&vFabric<4.9){ // the plates end in a clean curve
          float x=abs(r.x),lower=step(4.7,vFabric),y=r.y-mix(1.372,1.352,lower)-.030*cos((r.z+.01)*22.);if(x<mix(.120,.176,lower)||x>mix(.205,.262,lower)-.010*sin(abs(r.z)*30.)||y<0.)discard;
        }
        if(vFabric>4.1){
          c=wrHide(c,vFabric*3.);
          if(vFabric<4.3){ // the chest: laced up the front, a seam down each side of it, and one round the ribs
            float front=step(.02,restNormal.z)*step(1.045,r.y)*(1.-step(1.405,r.y)),x=abs(r.x),row=fract((r.y-1.04)/.040),slit=wrLine(x,.0045)*front;
            float cross_=wrLine(abs(row-.5)*.040-(x*.62),.0016)*step(x,.0235)*front,hole=(1.-smoothstep(.0030,.0046,length(vec2(x-.0245,(row-.5)*.040))))*front;
            c*=1.-.80*slit;c=mix(c,vec3(.36,.29,.20)*(.8+.4*wrNoise(r*220.)),cross_*wrNear);c*=1.-.75*hole*wrNear;wrHigh+=.0016*cross_-.0014*slit;
            float s1=x-.088-.022*smoothstep(1.2,1.38,r.y),s2=r.y-1.205+.012*cos(r.x*14.),seam=max(wrLine(s1,.0012),wrLine(s2,.0012)*step(.03,x));
            float sew=max(wrLine(abs(s1)-.0065,.0008)*step(.4,fract(r.y*110.)),wrLine(abs(s2)-.0065,.0008)*step(.4,fract(r.x*110.))*step(.03,x));c*=1.-.62*seam*wrNear;c=mix(c,vec3(.42,.34,.23),sew*.75*wrNear);wrHigh-=.0014*seam;
          }else if(vFabric<4.5){ // the skirt of the armour: broad strips that lie over one another
            float a=atan(r.x,r.z)/6.2832*11.,f=fract(a),edge=min(f,1.-f)*.095;c*=.84+.30*wrHash(vec3(floor(a),2.,3.));c*=1.-.80*(1.-smoothstep(.0014,.0050,edge));
            c=mix(c,vec3(.42,.34,.23),wrLine(edge-.0095,.0008)*step(.4,fract(r.y*110.))*.7*wrNear);wrHigh+=.0020*smoothstep(0.,.010,edge);c*=mix(.72,1.,smoothstep(.77,.83,r.y));
          }else if(vFabric<4.9){ // plates: a turned edge with a row of stitches, worn pale on top
            float x=abs(r.x),rim=mix(.205,.262,step(4.7,vFabric))-.010*sin(abs(r.z)*30.)-x;c*=1.-.45*wrLine(rim-.008,.0010)*wrNear;c=mix(c,vec3(.44,.35,.24),wrLine(rim-.012,.0009)*step(.4,fract(r.z*120.))*.8*wrNear);c*=1.+.28*smoothstep(.55,1.,restNormal.y)*wrNoise(r*40.);wrHigh+=.0016*smoothstep(0.,.008,rim);
          }
        }else if(vFabric>3.6){c=wrHide(c,1.);
          float m=wrNoise(r*vec3(30.,22.,30.))*.6+wrNoise(r*95.)*.4,high=mix(.10,.40,uMud),mud=(1.-smoothstep(high*.35,high,r.y+.05*(m-.5)))*step(r.y,.46)*step(abs(r.x),.3);
          c=mix(c,mix(vec3(.23,.185,.125),vec3(.085,.060,.036),smoothstep(.45,.95,uMud))*(.65+.7*m),mud*smoothstep(.25-.3*uMud,.70-.3*uMud,m+.10)*mix(.16,1.,uMud));
        }else if(vFabric>3.05&&vFabric<3.2){float w=.5+.25*(sin(r.x*1500.)+sin(r.y*1500.+r.z*1500.));c*=.80+.24*wrNoise(r*14.)+.16*(w-.5)*wrNear;c*=1.-.22*smoothstep(.55,.9,wrNoise(r*vec3(30.,9.,30.)));}
        else if(vFabric<-3.5){float across=vMapUv.x*1500.,down=vMapUv.y*26.,s=wrNoise(vec3(across*.42,down,2.))*.6+wrNoise(vec3(across,down*1.6,7.))*.4;c*=mix(1.,.52+1.0*s,.3+.7*wrNear);c=mix(c,c*vec3(1.30,1.16,.95),smoothstep(.55,.85,wrNoise(vec3(across*.08,down*.4,5.)))*.7);wrHigh=.0010*s*wrNear;}
        else if(vFabric<-2.5){ // skin; and chalk on the fingers that hold it, from the marks beside the cracks
          c*=.92+.12*wrNoise(r*40.);float dust=smoothstep(.655,.735,abs(r.x))*(r.x<0.?1.:.35)*smoothstep(.22,.62,wrNoise(r*vec3(60.,90.,90.))+.18);c=mix(c,vec3(.80,.78,.73),dust*.72);
          if(r.y>1.5&&r.z>0.){vec2 f=vec2(abs(r.x),r.y),a=(f-vec2(.052,1.575))/vec2(.028,.016);c=mix(c,c*vec3(1.10,.76,.68),.42*exp(-dot(a,a)));}
        }else if(vFabric<-1.5)c*=.55+.5*wrNoise(r*vec3(180.,30.,180.));
        else if(vFabric<-.5)c*=.75+.45*wrNoise(vec3(r.x*160.,r.y*40.,r.z*160.));
        diffuseColor.rgb=c;
      }\n`);
    add('#include <metalnessmap_fragment>', 'roughnessFactor=vFabric>3.6?.62:vFabric>3.05&&vFabric<3.2?.95:vFabric<-3.5?.62:vFabric<-2.5?.62:vFabric<-1.5?.36:roughnessFactor;\n');
    add('#include <normal_fragment_maps>', '', `
      if(wrNear>0.){vec3 x=dFdx(-vViewPosition),y=dFdy(-vViewPosition),r1=cross(y,normal),r2=cross(normal,x);float det=dot(x,r1)*faceDirection;normal=normalize(abs(det)*normal-sign(det)*(dFdx(wrHigh)*r1+dFdy(wrHigh)*r2)*wrNear);}`);
    add('#include <emissivemap_fragment>', '', `
      totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.96,.88)*uFill*(.72+.28*dot(normal,normalize(vViewPosition)));
      if(uLamp.w>0.){vec3 to=uLamp.xyz+vViewPosition;float d=length(to);totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.55,.20)*uLamp.w*(.25+.75*max(0.,dot(normal,to/d)))/(.25+d*d*2.2);}`);
  };
  return material;
}

/** The lantern: 24 cm of black iron round four panes. It hangs from its ring, which is at 0, 0, 0. */
export function createLantern() {
  const m = new Maker(), iron = 0x26241f, r = .052, low = -.235, high = -.105; m.box(0, low - .014, 0, .125, .016, .125, iron).box(0, high, 0, .125, .012, .125, iron).box(0, high + .012, 0, .085, .022, .085, iron).box(0, high + .034, 0, .040, .014, .040, iron);
  for (const x of [-r, r]) for (const z of [-r, r]) m.box(x, low, z, .010, high - low, .010, iron); m.box(0, low, 0, .030, .034, .030, 0xd8cba8, 1); m.box(0, low + .001, 0, .094, high - low - .002, .094, 0x5a5346, 2, { skip: 'tu' });
  const bow = Array.from({ length: 9 }, (_, i) => { const a = PI * i / 8; return [.046 * cos(a), high + .030 + .072 * sin(a), 0]; }); for (let i = 1; i < 9; i++) m.pole(bow[i - 1], bow[i], .0032, 4, iron, { ends: '', kind: 0 });
  const uLit = { value: 0 }, material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55 }); material.customProgramCacheKey = () => 'f026-lantern';
  material.onBeforeCompile = shader => { shader.uniforms.uLit = uLit; shader.vertexShader = 'attribute vec2 stuff;varying float vPart;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart=stuff.x;'); shader.fragmentShader = 'varying float vPart;uniform float uLit;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif(vPart>.5)totalEmissiveRadiance+=uLit*(vPart<1.5?vec3(3.,1.7,.6):vec3(1.15,.55,.16));'); };
  const mesh = new THREE.Mesh(m.geometry(), material); mesh.name = 'Lantern'; mesh.castShadow = false; mesh.userData.uLit = uLit; return mesh;
}
