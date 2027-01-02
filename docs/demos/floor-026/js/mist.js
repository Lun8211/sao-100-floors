// Morning mist that lies in the low ground. It is added to three.js's own fog code, so everything
// lit by the sun gets it. How much there is travels in the spare light that carries the tree's shade.
import * as THREE from 'three';

const C = THREE.ShaderChunk;
C.lights_pars_begin += '\n#define HAS_SUNLIGHT\n';
C.fog_pars_fragment += `
  float mistHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
  float mistNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mistHash(i),mistHash(i+vec2(1.,0.)),f.x),mix(mistHash(i+vec2(0.,1.)),mistHash(i+1.),f.x),f.y);}`;
if (!C.fog_fragment.includes('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );')) throw new Error('three.js changed: fog_fragment');
C.fog_fragment = C.fog_fragment.replace('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', `
  #if defined(HAS_SUNLIGHT) && NUM_DIR_LIGHTS > 1
    float mistMuch=directionalLights[1].color.z;
    if(mistMuch>.002){
      // Mist thins out with height. This adds up all of it between your eye and the spot.
      vec3 mistAt=cameraPosition-vViewPosition*mat3(viewMatrix);
      float eye=max(cameraPosition.y-1.,-14.)/8.,low=max(mistAt.y-1.,-14.)/8.,gap=low-eye;
      float along=length(vViewPosition)*(abs(gap)<.02?exp(-eye):(exp(-eye)-exp(-low))/gap);
      float wisps=mistNoise(mistAt.xz*.0042+fogDensity*900.)*.62+mistNoise(mistAt.xz*.013+4.)*.38;
      fogFactor=1.-(1.-fogFactor)*exp(-along*mistMuch*.021*(.12+1.7*wisps*wisps*1.5));
    }
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );`);
