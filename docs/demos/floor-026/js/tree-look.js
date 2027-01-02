// What the Great Tree is made of: bark, bitten wood, moss and leaves. Both pictures are painted
// here when the page opens, so there is nothing to download.
import * as THREE from 'three';
import { randomFrom } from './land.js';
import { toneGLSL, landUniforms } from './ground.js';
import { skyLight } from './grass.js';

// A square of bark that repeats without a seam: r height, g cracks, b colour, a fine grain.
export function paintBark(renderer) {
  const target = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `
    varying vec2 vUv;
    float h(vec2 p,vec2 n){p=mod(p,n);vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float n(vec2 p,vec2 e){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h(i,e),h(i+vec2(1.,0.),e),f.x),mix(h(i+vec2(0.,1.),e),h(i+1.,e),f.x),f.y);}
    float N(vec2 p,vec2 e){return n(p*e,e);}
    float many(vec2 p,vec2 e){return N(p,e)*.5+N(p+.31,e*2.)*.27+N(p+.57,e*4.)*.15+N(p+.83,e*8.)*.08;}
    vec2 plates(vec2 p,vec2 e){ // distance to the nearest edge between plates, and a number for this plate
      p*=e;vec2 i=floor(p),f=fract(p);float a=9.,b=9.,who=0.;
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=i+g;vec2 o=g+vec2(h(c,e),h(c+vec2(71.,37.),e))*.86-f;float d=length(o);if(d<a){b=a;a=d;who=h(c+vec2(13.,5.),e);}else b=min(b,d);}
      return vec2(b-a,who);}
    void main(){
      vec2 p=vUv,q=p+vec2(.040*(many(p,vec2(4.,6.))-.5)+.020*(many(p+.4,vec2(9.,13.))-.5),.06*(many(p+.7,vec2(9.,3.))-.5));
      // Long narrow plates with cracks between them that part and join again.
      vec2 big=plates(q,vec2(19.,3.)),small=plates(q+vec2(.37+.012*(many(p+.9,vec2(16.,20.))-.5),.1),vec2(37.,8.));
      float gap=.05+.30*N(q+.2,vec2(11.,5.)),deep=(1.-smoothstep(0.,gap+.10,big.x))*(.25+.75*smoothstep(.28,.62,many(q+.47,vec2(12.,4.)))),thin=(1.-smoothstep(0.,.26,small.x))*(.35+.5*N(p+.6,vec2(8.,6.)))*(1.-deep);
      float grain=many(q,vec2(110.,16.)),flake=many(q+.2,vec2(30.,8.));
      float high=clamp(.46+.26*smoothstep(.05,.8,big.x)-.40*deep-.24*thin+.12*(big.y-.5)+.30*(grain-.5)+.46*(flake-.5),0.,1.);
      gl_FragColor=vec4(high,max(deep,thin),many(p+.13,vec2(7.,3.))*.6+big.y*.4,grain);
    }` }));
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), before = renderer.getRenderTarget();
  quad.frustumCulled = false; scene.add(quad); renderer.setRenderTarget(target); renderer.render(scene, camera); renderer.setRenderTarget(before);
  quad.geometry.dispose(); quad.material.dispose();
  return target.texture;
}

// Two sprays of blossom, one of young leaves and one of bare twigs. r and g: which way each leaf tips. b: light and
// dark, with the darkest part kept for wood.
export function paintLeaves() {
  const size = 1024, cell = size / 2, canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const c = canvas.getContext('2d', { willReadFrequently: true }), random = randomFrom(812);
  const tone = (x, y, z) => `rgb(${Math.round(127 + 127 * x)},${Math.round(127 + 127 * y)},${Math.round(255 * z)})`;
  const twig = (points, wide) => { for (let i = 1; i < points.length; i++) { c.lineWidth = Math.max(1.1, wide * (1 - (i - 1) / points.length)); c.beginPath(); c.moveTo(...points[i - 1]); c.lineTo(...points[i]); c.stroke(); } };
  const bend = (x, y, way, long, curl, n = 7) => { const p = [[x, y]]; for (let i = 0; i < n; i++) { way += curl / n + (random() - .5) * .12; x += Math.cos(way) * long / n; y += Math.sin(way) * long / n; p.push([x, y]); } p.way = way; return p; };
  function leaf(x, y, way, long, shade) {
    const wide = long * (.21 + .07 * random()), tx = (random() - .5) * 1.7, ty = (random() - .5) * 1.7;
    c.save(); c.translate(x, y); c.rotate(way);
    for (const side of [-1, 1]) { // two halves, folded along the middle
      c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(long * .28, side * wide * 1.35, long * .72, side * wide * 1.05, long, 0); c.closePath();
      c.fillStyle = tone(tx - side * .34 * Math.sin(way), ty - side * .34 * Math.cos(way), shade * (side > 0 ? 1 : .86)); c.fill();
    }
    c.restore();
  }
  function flower(x, y, size, shade) {
    const tx = (random() - .5) * 1.5, ty = (random() - .5) * 1.5, turn = random() * 6.283;
    for (let i = 0; i < 5; i++) {
      const a = turn + i * 1.2566, k = shade * (.86 + .14 * random());
      c.fillStyle = tone(tx + .35 * Math.cos(a), ty - .35 * Math.sin(a), k); c.beginPath(); c.ellipse(x + Math.cos(a) * size * .52, y + Math.sin(a) * size * .52, size * .54, size * .40, a, 0, 6.283); c.fill();
    }
    c.fillStyle = tone(tx, ty, .36); c.beginPath(); c.arc(x, y, size * .17, 0, 6.283); c.fill();
  }
  for (let kind = 0; kind < 4; kind++) {
    c.save(); c.translate((kind & 1) * cell, (1 - (kind >> 1)) * cell); c.beginPath(); c.rect(3, 0, cell - 6, cell - 3); c.clip();
    c.strokeStyle = tone(0, 0, .16); c.lineCap = 'round';
    const stem = bend(cell / 2, cell + 4, -Math.PI / 2 + (random() - .5) * .1, cell * (kind === 3 ? .92 : .84), (random() - .5) * .8, 14), sides = [];
    for (let i = 1; i < 14; i++) {
      const t = i / 14, left = i % 2 ? 1 : -1, long = cell * (kind === 3 ? .40 : .46) * Math.sin(Math.PI * (.18 + .74 * t)) * (.8 + .35 * random());
      sides.push(bend(...stem[i], -Math.PI / 2 + left * (1.05 - .40 * t + .2 * (random() - .5)), long, -left * (.35 + .4 * random()), 8));
    }
    if (kind === 3) {
      for (const s of sides) for (let k = 2; k < 8; k++) twig(bend(...s[k], s.way + (k % 2 ? .75 : -.75) + (random() - .5) * .4, 30 + 46 * random(), (random() - .5) * .9, 5), 3.2);
      for (const s of sides) twig(s, 6.5); twig(stem, 12);
    } else {
      twig(stem, 9); for (const s of sides) twig(s, 4.5);
      const spots = [];
      for (const s of [...sides, stem]) for (let k = 3; k < s.length; k++) if (random() < .72) for (let j = 0; j < 6; j++) { // bunches, with gaps between them
        const [x, y] = s[k], a = random() * 6.283, r = 29 * Math.sqrt(random());
        spots.push([x + r * Math.cos(a), y + r * Math.sin(a), s.way + (random() - .5) * 2.5]);
      }
      // Back leaves first and darker, front leaves last and bright.
      spots.sort(() => random() - .5).forEach(([x, y, way], i) => kind < 2 ? flower(x, y, 11 + 5 * random(), .50 + .50 * (i / spots.length)) : leaf(x, y, way, 22 + 12 * random(), .42 + .55 * (i / spots.length) * (.75 + .25 * random())));
    }
    c.restore();
  }
  const { data } = c.getImageData(0, 0, size, size), out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { // flipped, with quiet colour behind the edges
    const i = (y * size + x) * 4, o = ((size - 1 - y) * size + x) * 4, a = data[i + 3], w = a > 90 ? 1 : a / 90;
    out[o] = 127 + (data[i] - 127) * w; out[o + 1] = 127 + (data[i + 1] - 127) * w; out[o + 2] = 165 + (data[i + 2] - 165) * w; out[o + 3] = a;
  }
  const map = new THREE.DataTexture(out, size, size, THREE.RGBAFormat);
  map.minFilter = THREE.LinearMipmapLinearFilter; map.magFilter = THREE.LinearFilter; map.generateMipmaps = true; map.anisotropy = 4; map.needsUpdate = true;
  return map;
}

export function woodMaterial(bark, uniforms, depth) {
  const material = new THREE.MeshStandardMaterial({ roughness: .94, metalness: 0 });
  material.defines.OWN_SKY = '';
  const vertex = `attribute vec4 grain;attribute vec3 side;attribute vec4 about;uniform vec3 uSway;
    varying vec4 vGrain;varying vec3 vSide;varying vec4 vAbout;varying vec3 vSpot;`;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms, landUniforms, { uBark: { value: bark } });
    shader.vertexShader = vertex + '\n' + shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position+uSway*about.y;vGrain=grain;vSide=side;vAbout=about;vSpot=position;');
    shader.fragmentShader = `uniform sampler2D uBark;varying vec4 vGrain;varying vec3 vSide;varying vec4 vAbout;varying vec3 vSpot;
      ${toneGLSL}
      vec4 barkFacing;float woodHigh,woodSky;
      vec3 bumpy(vec3 at,vec3 n,vec2 d,float face){
        vec3 x=dFdx(at),y=dFdy(at),r1=cross(y,n),r2=cross(n,x);float det=dot(x,r1)*face;
        return normalize(abs(det)*n-sign(det)*(d.x*r1+d.y*r2));}
    ` + shader.fragmentShader
      .replace('#include <color_fragment>', `
        vec2 lean=abs(vSide.xy);lean=pow(lean,vec2(4.));lean/=max(lean.x+lean.y,1e-4);
        // The grain wanders a little, as it does on very old trees.
        float drift=.06*sin(vGrain.z*2.3+vGrain.x*1.7);
        vec2 ua=vec2(vGrain.y+drift+.37,vGrain.z),ub=vec2(vGrain.x+drift,vGrain.z);
        vec4 b=texture2D(uBark,ua)*lean.x+texture2D(uBark,ub)*lean.y;
        vec2 ax=dFdx(ua),ay=dFdy(ua),bx=dFdx(ub),by=dFdy(ub);
        float hx=texture2D(uBark,ua+ax).r*lean.x+texture2D(uBark,ub+bx).r*lean.y-b.r,hy=texture2D(uBark,ua+ay).r*lean.x+texture2D(uBark,ub+by).r*lean.y-b.r;
        // Where limbs meet, their grain disagrees. There the bark is laid on from outside instead.
        vec3 px=dFdx(vSpot),py=dFdy(vSpot);float scale=.25/clamp(sqrt(vGrain.w/2.6),.16,1.);
        float pulled=sqrt(max(dot(ax,ax)*lean.x+dot(bx,bx)*lean.y,dot(ay,ay)*lean.x+dot(by,by)*lean.y)/max(max(dot(px,px),dot(py,py)),1e-9))/scale;
        float joint=max(0.,vAbout.x),meet=max(smoothstep(.22,.60,joint),smoothstep(1.5,2.6,pulled)*step(-.5,vAbout.x));vec3 plane=pow(abs(vUpward),vec3(4.));plane/=plane.x+plane.y+plane.z;
        vec4 laid=texture2D(uBark,vSpot.zy*.25)*plane.x+texture2D(uBark,vSpot.xz*.25)*plane.y+texture2D(uBark,vSpot.xy*.25)*plane.z;
        b=mix(b,laid,meet);hx*=1.-meet;hy*=1.-meet;
        float thick=clamp(vGrain.w/1.6,.05,1.),patch_=turfNoise(vSpot.xy*vec2(.55,.21)+vSpot.zz*vec2(.47,.13)),speck=turfNoise(vSpot.xz*3.1+vSpot.yy*vec2(2.3,1.9));
        float life=vSide.z,ridge=smoothstep(.10,.66,b.r);
        vec3 living=mix(vec3(.058,.041,.027),mix(vec3(.138,.103,.070),vec3(.205,.166,.120),b.b),ridge),dead=mix(vec3(.098,.088,.076),mix(vec3(.225,.208,.182),vec3(.315,.300,.270),b.b),ridge);
        vec3 wood=mix(dead,living,smoothstep(.15,.85,life+.35*(patch_-.5)))*(.78+.44*patch_);
        // Pale lichen on the sunny side of old bark.
        wood=mix(wood,vec3(.33,.34,.25),smoothstep(.70,.82,speck*.6+patch_*.45)*ridge*.42*step(.3,thick));
        // Moss where rain sits: on top, in the folds, and on the side away from the sun.
        vec3 facing=normalize(vUpward);
        float wet=.55*facing.y-.34*facing.z-.28*facing.x+.55*joint+.34*(1.-smoothstep(0.,7.,vSpot.y))+.9*(patch_-.5)+.35*(speck-.5);
        float moss=smoothstep(.46,.94,wet+.42*(.5-ridge)+.34*(b.a-.5))*smoothstep(.25,.8,life)*smoothstep(.08,.4,thick);
        wood=mix(wood,mix(vec3(.036,.052,.014),vec3(.098,.122,.034),speck*.55+b.a*.55)*(.62+.45*ridge),moss*.80);
        // Where goats have bitten the bark away: pale wood, tooth marks running up and down, a ragged edge.
        vec2 lay=vec2(vGrain.x+vGrain.y,vGrain.z);float torn=turfNoise(lay*vec2(17.,3.5)+3.)*.45+turfNoise(lay*vec2(44.,9.))*.25+turfNoise(vSpot.zy*1.1+vSpot.xx*.9)*.30,bite=vAbout.w*.86+(torn-.5)*1.5+(.5-b.r)*.55;
        float bare=smoothstep(.50,.58,bite)*step(.02,vAbout.w),rim=smoothstep(.34,.50,bite)*(1.-bare)*step(.02,vAbout.w);
        float teeth=turfNoise(lay*vec2(70.,7.))*.6+turfNoise(lay*vec2(150.,18.))*.4,dry=smoothstep(.35,.75,turfNoise(vSpot.zy*.9+vSpot.xx+4.));
        vec3 raw=mix(vec3(.395,.285,.170),vec3(.330,.295,.240),dry)*(.50+.72*teeth);
        wood=mix(wood*(1.-.45*rim),raw,bare);
        woodHigh=mix(1.,.16,bare);
        wood*=1.-.45*joint*(1.-moss);
        diffuseColor.rgb=wood;
        woodSky=vAbout.z*(1.-.50*joint)*mix(.55+.45*ridge,1.,max(moss*.5,bare));
        vec2 bumpBy=vec2(hx,hy)*woodHigh*mix(.025,.15,thick)*(1.-.55*moss);`)
      .replace('#include <normal_fragment_maps>', 'normal=bumpy(-vViewPosition,normal,bumpBy,faceDirection);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse*=woodSky;reflectedLight.indirectSpecular*=woodSky*woodSky;reflectedLight.directSpecular*=.6;
        // Sunlit grass throws a little warm light up under the limbs.
        reflectedLight.indirectDiffuse+=directionalLights[0].color*BRDF_Lambert(diffuseColor.rgb)*vec3(.140,.138,.070)*(.60-.40*facing.y)*vAbout.z;`);
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec3 vUpward;\nvoid main() {\nvUpward=normal;');
    shader.fragmentShader = 'varying vec3 vUpward;\n' + shader.fragmentShader;
  };
  const plain = new THREE.ShaderMaterial({ vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `void main(){${depth}}`, side: THREE.DoubleSide });
  return { material, plain };
}

export function leafMaterial(map, uniforms, depth) {
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: .42, alphaToCoverage: true });
  material.defines = { OWN_SKY: '', LEAF_DEPTH: '(vLook.x<1.5?9.5:6.5)' };
  const place = `attribute vec4 seat;attribute vec4 turn;attribute vec4 look;attribute vec4 away;
    vec3 spun(vec3 v){return v+2.*cross(turn.xyz,cross(turn.xyz,v)+turn.w*v);}
    vec2 leafUv(){return (vec2(mod(look.x,2.),floor(look.x*.5))+mix(vec2(.006),vec2(.994),uv))*.5;}`;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms, { uLeaves: { value: map }, uAmbient: skyLight });
    shader.vertexShader = place + `uniform vec3 uSway;uniform vec2 uFlutter;
      varying vec2 vLeaf;varying vec4 vLook;varying vec4 vAway;varying vec3 vAcross;varying vec3 vAlong;
    ` + shader.vertexShader
      .replace('#include <beginnormal_vertex>', `
        vec3 objectNormal=spun(normalize(vec3(1.28*position.x,.16,1.)));
        vLeaf=leafUv();vLook=look;vAway=vec4(normalMatrix*away.xyz,away.w);
        vAcross=normalMatrix*spun(vec3(1.,0.,0.));vAlong=normalMatrix*spun(vec3(0.,1.,0.));`)
      .replace('#include <begin_vertex>', `
        float beat=uFlutter.y*(4.1+2.*look.y)+look.y*40.+position.x*3.;
        vec3 bent=position;bent.z+=uFlutter.x*position.y*(.055*sin(beat)+.030*sin(beat*1.7+1.));bent.x+=uFlutter.x*position.y*.022*sin(beat*.8+2.);
        vec3 transformed=seat.xyz+spun(bent*seat.w)+uSway*(look.w+.06*position.y*step(.02,look.w));`);
    shader.fragmentShader = `uniform sampler2D uLeaves;uniform vec3 uAmbient;
      varying vec2 vLeaf;varying vec4 vLook;varying vec4 vAway;varying vec3 vAcross;varying vec3 vAlong;vec4 leafPaint;float woody;
    ` + shader.fragmentShader
      .replace('#include <map_fragment>', `
        leafPaint=texture2D(uLeaves,vLeaf,-.7);
        // Far away, small gaps blur shut and leaves would vanish. This keeps the crown as full as it is up close.
        vec2 size=vLeaf*1024.;float level=max(0.,.5*log2(max(dot(dFdx(size),dFdx(size)),dot(dFdy(size),dFdy(size)))));
        diffuseColor.a=leafPaint.a*(1.+level*(vLook.x>2.5?.24:.17));
        woody=max(step(2.5,vLook.x),1.-smoothstep(.22,.32,leafPaint.b));
        float life=vAway.w,bright=leafPaint.b;
        vec3 green=mix(vec3(.105,.170,.040),vec3(.215,.285,.075),clamp(.08+.75*vLook.y+.30*vLook.z,0.,1.));
        green=mix(green,vec3(.215,.180,.040),(1.-smoothstep(.25,.95,life))*(.45+.55*vLook.y));
        float petal=step(vLook.x,1.5);
        vec3 pink=mix(vec3(.640,.200,.315),vec3(.830,.455,.575),clamp(.10+.70*vLook.y+.35*vLook.z,0.,1.));
        pink=mix(pink,vec3(.86,.70,.74),smoothstep(.80,1.,bright)*.45);
        pink=mix(pink,vec3(.42,.27,.20),(1.-smoothstep(.20,.85,life))*(.35+.45*vLook.y));
        green=mix(green,pink,petal);
        diffuseColor.rgb=mix(green*(.55+.72*bright)*mix(1.,.92,petal),mix(vec3(.235,.215,.185),vec3(.10,.078,.055),life)*(.7+.5*vLook.y),woody);`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        vec2 tip=leafPaint.rg*2.-1.;vec3 whole=normalize(vAway.xyz),one=normalize(normal*.8+normalize(vAcross)*tip.x+normalize(vAlong)*tip.y);
        normal=normalize(whole+one*mix(.75,.14,smoothstep(1.,4.,level)));`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float open=vLook.z,upward=(normal*mat3(viewMatrix)).y;
        // Petals are thin, so in the shade they stay pale instead of going dark.
        vec3 shaded=mix(diffuseColor.rgb,vec3(.88,.62,.69)*(.62+.42*bright),.62*petal*(1.-woody));
        reflectedLight.indirectDiffuse=(reflectedLight.indirectDiffuse+uAmbient*(.62+.38*upward)*BRDF_Lambert(shaded))*mix(.60+.66*open,.74+.66*open,petal);
        #if NUM_DIR_LIGHTS > 0
          // Leaves glow when the sun is behind them.
          vec3 glow=diffuseColor.rgb*mix(vec3(1.55,1.45,.45),vec3(1.10,.80,.90),petal)*(1.-woody);
          float back=pow(max(0.,-dot(geometryViewDir,directLight.direction)),2.5),across=abs(dot(one,directLight.direction));
          reflectedLight.directDiffuse+=directLight.color*BRDF_Lambert(glow)*across*(.36+1.55*back);
          // Light that has already passed from leaf to leaf, and up from the grass.
          reflectedLight.indirectDiffuse+=directionalLights[0].color*BRDF_Lambert(shaded)*mix(vec3(.95,1.05,.45),vec3(1.,.80,.84),petal)*(.055+.10*open+.045*petal)*(1.-.3*upward);
        #endif`);
  };
  const plain = new THREE.ShaderMaterial({ uniforms: { uLeaves: { value: map } }, side: THREE.DoubleSide, vertexShader: place + 'varying vec2 vLeaf;void main(){vLeaf=leafUv();gl_Position=projectionMatrix*modelViewMatrix*vec4(seat.xyz+spun(position*seat.w),1.);}', fragmentShader: `uniform sampler2D uLeaves;varying vec2 vLeaf;void main(){if(texture2D(uLeaves,vLeaf).a<.38)discard;${depth}}` });
  return { material, plain };
}
