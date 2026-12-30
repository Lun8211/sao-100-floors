// ai_assisted: true · human_reviewed: false
import * as THREE from 'three';
import { KIT_INDEX } from './kit-layers.js';
import { airUniforms } from './air.js';

// The water ends at 4299 m. Keep every chord outside the playable camera
// boom but inside the water. The former 96-sided haze cylinder cut up to
// 12 m into the coast and showed terrain triangles behind its lower edge.
export function perimeterGeometry() {
  const bays = 320, slices = 6;
  const g = new THREE.CylinderGeometry(4298,4298,900,bays*slices,6,true);
  const pos = g.attributes.position, uv = g.attributes.uv;
  const bevel = [2.3,2.3,0,0,0,2.3];
  const phase = [0,.042,.069,.50,.931,.958];
  for (let i=0; i<pos.count; i++) {
    const j = i%(bays*slices+1), k = j%slices;
    const u = (Math.floor(j/slices)+phase[k])/bays;
    const angle = Math.PI*2*u, r = 4298-bevel[k];
    pos.setX(i,Math.sin(angle)*r);
    pos.setZ(i,Math.cos(angle)*r);
    uv.setX(i,u);
  }
  return g;
}

export function finishPerimeter(mat, kit) {
  mat.needsUpdate = true;
  mat.customProgramCacheKey = () => 'f015-perimeter-1';
  mat.onBeforeCompile = shader => {
    shader.uniforms.uPlate = kit.uKitA;
    shader.uniforms.uRelief = kit.uKitN;
    shader.uniforms.uWaterLevel = kit.uTide;
    shader.uniforms.uAirSun = airUniforms.uAirSun;
    shader.vertexShader = 'varying vec4 vRim;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vRim = vec4((modelMatrix*vec4(position,1.)).xyz, uv.x*320.);
    `);
    shader.fragmentShader = /* glsl */`
      varying vec4 vRim;
      uniform highp sampler2DArray uPlate, uRelief;
      uniform float uWaterLevel;
      uniform vec3 uAirSun;
      float rimHash(vec2 p) {
        vec3 v = fract(p.xyx*vec3(.1031,.11369,.13787));
        v += dot(v,v.yzx+19.19);
        return fract((v.x+v.y)*v.z);
      }
      float rimNoise(vec2 p) {
        vec2 i=floor(p), t=fract(p);
        t=t*t*(3.-2.*t);
        return mix(mix(rimHash(i),rimHash(i+vec2(1,0)),t.x),
                   mix(rimHash(i+vec2(0,1)),rimHash(i+1.),t.x),t.y);
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>', /* glsl */`
      #include <color_fragment>
      float d = distance(cameraPosition,vRim.xyz);
      float h = vRim.y;
      float closeWall = (1.-smoothstep(120.,860.,d))*(1.-smoothstep(235.,455.,h));
      vec2 plate = vec2(vRim.w*10.,(h+2.)/4.);
      vec2 st = plate*vec2(1.8,.85);
      vec2 planeX = dFdx(st), planeY = dFdy(st);
      vec2 fw = max(fwidth(plate),vec2(.0001));
      if (closeWall>0.) {
        float rib = abs(fract(vRim.w+.5)-.5);
        float ledge = abs(fract(plate.y/6.)-.5);
        float band = 1.-smoothstep(.031,.036,ledge);
        float edge = 1.-smoothstep(.002,.006,abs(ledge-.024));
        float side = smoothstep(.041,.043,rib)*(1.-smoothstep(.068,.070,rib));
        float shade = .68+.32*smoothstep(.06,.135,rib);
        plate.x += .5*mod(floor(plate.y),2.);
        vec2 margin = .5-abs(fract(plate)-.5);
        vec2 seams = 1.-smoothstep(vec2(0.),fw+vec2(.007,.014),margin);
        float joints = max(seams.x,seams.y)*(1.-smoothstep(.04,.25,max(fw.x,fw.y)));
        float level = rimHash(floor(plate));
        float scale = rimNoise(plate*vec2(12.,.95));
        float stain = rimNoise(plate*vec2(2.,.18))*.65+scale*.35;
        vec3 layer = vec3(st,${KIT_INDEX.fallen_plate}.0);
        vec3 pigment = textureGrad(uPlate,layer,planeX,planeY).rgb;
        vec2 relief = textureGrad(uRelief,layer,planeX,planeY).rg * 2. - 1.;
        vec3 steel = mix(vec3(.118,.136,.141),vec3(.20,.149,.106),smoothstep(.39,.86,stain));
        steel *= .41 + 3.7*pigment;
        steel *= (.67+.35*level+.15*scale)*(1.-.68*joints);
        steel *= clamp(1.+dot(relief,vec2(.72,.94)),.37,1.6);
        float dry = smoothstep(-.4,3.,h-uWaterLevel+1.9*stain);
        steel *= (.49+.51*dry)*shade;
        vec2 studs = (margin-vec2(.033,.072))*vec2(8.44,4.);
        float pin = (1.-smoothstep(.08,.108,length(studs)))*(1.-smoothstep(.003,.03,max(fw.x,fw.y)));
        steel += pin*(.06-1.45*studs.y);
        steel = max(steel,vec3(.008));
        float sun = dot(normalize(-vRim.xz),uAirSun.xz);
        steel *= .75+.52*max(sun,0.)+side*sign(fract(vRim.w)-.5)*.34;
        steel = mix(steel,steel*.56+vec3(.018,.014,.01),band);
        steel += vec3(.20,.13,.067)*edge;
        vec3 haze = diffuseColor.rgb;
        steel *= .24+1.18*haze;
        diffuseColor.rgb = mix(haze,steel,.974*closeWall);
      }
      // Solid at the tide line even when looking along the coast. Retain
      // the original transparent horizon high above the cliffs.
      diffuseColor.a = mix(1.,diffuseColor.a,smoothstep(270.,510.,h));
    `);
  };
}
