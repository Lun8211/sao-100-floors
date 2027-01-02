// 配重大廳的景：後牆的大潮鐘、咬合的齒輪、三盞渡燈，以及落在石面上的鐘影。純畫面，不擋路。
import * as T from 'three';
import {mat4} from './build.js';
import {brass,chart,gear,helm,needle,lampship} from './grandeur.js';
export function winchroom(H,W){
  const low=W.q.low,u={heat:{value:0},power:{value:0}},mat=brass(u,low),dim=brass(u,low),map=chart(true),clock=W.su.uT,g=new T.Group();H.g.add(g);
  // 齒輪在暗處，壓低一階才不會搶過大潮鐘
  dim.fragmentShader=dim.fragmentShader.replace(/gl_FragColor=vec4\(c,1\.\);/,'gl_FragColor=vec4(c*.42,1.);');
  const pivot=new T.Group();pivot.position.set(0,9.4,-19.7);pivot.scale.setScalar(.62);g.add(pivot);
  const wheel=new T.Mesh(helm(),mat),hand=new T.Mesh(needle(),mat),glass=new T.Mesh(new T.CircleGeometry(7.06,60),new T.ShaderMaterial({uniforms:{map:{value:map},clock},vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 v;uniform sampler2D map;uniform float clock;void main(){vec2 q=v*2.-1.;float r=length(q);vec3 c=texture2D(map,v).rgb;float l=max(c.r,max(c.g,c.b));c=pow(c,vec3(1.25))*(.75+2.2*l*l*l)*(.85+.2*sin(r*8.-clock*.9))*mix(1.7,.6,r);gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`}));glass.position.z=.02;wheel.add(glass);pivot.add(wheel,hand);
  const cogs=[[-8.6,7.2,-17.6,1.75,-1],[8.6,7.2,-17.6,1.75,-1],[-11.4,10.0,-15.6,1.5,1.17],[11.4,10.0,-15.6,1.5,1.17],[-7.4,13.6,-18.0,1.15,1.52],[7.4,13.6,-18.0,1.15,1.52]],cog=new T.InstancedMesh(gear(18,1),dim,cogs.length);cog.frustumCulled=false;g.add(cog);
  const lamp=new T.InstancedMesh(lampship(),mat,3);lamp.frustumCulled=false;g.add(lamp);
  const pool=new T.Mesh(new T.CircleGeometry(20.4,56).rotateX(-Math.PI/2),new T.ShaderMaterial({uniforms:{map:{value:map},turn:{value:0},clock},transparent:true,depthWrite:false,blending:T.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-2,vertexShader:'varying vec2 w;void main(){w=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 w;uniform sampler2D map;uniform float turn,clock;void main(){vec2 q=(w-vec2(0.,-6.5))/vec2(7.4,10.8);float d=length(q),s=sin(turn),c=cos(turn);if(d>1.||length(w)<4.5)discard;vec2 k=mat2(c,s,-s,c)*q;vec3 t=pow(texture2D(map,.5+k*vec2(.5,-.5)).rgb,vec3(1.35));gl_FragColor=vec4(t*(1.-smoothstep(.9,1.,d))*(.34+.05*sin(clock*.8+w.x)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`}));pool.position.y=.04;pool.renderOrder=1;g.add(pool);
  const o=new T.Object3D(),hang=[[-9.5,12.4,5],[9.5,12.4,5],[0,13.6,11]];
  H.scenery=t=>{wheel.rotation.z=-t*.05;hand.rotation.z=t*.13;pool.material.uniforms.turn.value=t*.05;cogs.forEach(([x,y,z,s,v],i)=>{o.position.set(x,y,z);o.rotation.set(0,Math.atan2(-x,-z)*.55,t*.35*v+(i%2)*.17);o.scale.setScalar(s);o.updateMatrix();cog.setMatrixAt(i,o.matrix);});cog.instanceMatrix.needsUpdate=true;
    hang.forEach(([x,y,z],i)=>{const w=.03*Math.sin(t*.8+i*1.9),v=.03*Math.cos(t*.7+i);o.position.set(x+Math.sin(w)*12,y,z+Math.sin(v)*12);o.rotation.set(-v,i,w);o.scale.setScalar(.72);o.updateMatrix();lamp.setMatrixAt(i,o.matrix);});lamp.instanceMatrix.needsUpdate=true;};H.scenery(0);
  Object.assign(H.sun,{i:1.4,hemi:1.25,fd:.0075,expo:1.28});
}
