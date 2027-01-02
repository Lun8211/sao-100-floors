// MIT · ai_assisted: true · human_reviewed: true
// Mirror only the lit stage and the moving silhouettes. The lower-resolution
// reflection is softened again by the grain of the stone. No second sky pass.
import * as T from 'three';

export function stageLight(renderer,scene,hall,actors,low) {
  const {floor,sun,root,tables}=hall;
  renderer.info.autoReset=false;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  sun.castShadow=true;
  const shadow=sun.shadow;
  shadow.mapSize.setScalar(low?512:1024);
  Object.assign(shadow.camera,{left:-10,right:10,bottom:-9,top:9,near:.12,far:32});
  shadow.camera.updateProjectionMatrix();
  shadow.bias=-.00036;
  shadow.normalBias=.021;
  shadow.intensity=.86;
  const mirror=new T.PerspectiveCamera(),flip=new T.Matrix4().makeScale(1,-1,1);
  mirror.layers.set(1);mirror.matrixAutoUpdate=false;
  const target=new T.WebGLRenderTarget(256,144,{generateMipmaps:false,depthBuffer:true});
  const uniforms={
    uMirror:{value:target.texture},uScreen:{value:new T.Vector2()},
    uReflection:{value:0},uBeat:{value:0},uGold:{value:0},
    uTables:{value:tables.map(t=>new T.Vector3(t.x,t.z,t.radius))}
  };
  const savedClear=new T.Color();
  floor.receiveShadow=true;
  floor.material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.fragmentShader=`
      uniform sampler2D uMirror;
      uniform vec2 uScreen;
      uniform float uBeat, uGold, uReflection;
      uniform vec3 uTables[${tables.length}];
      float tileNoise(vec2 p){
        vec3 v=fract(p.xyx*vec3(.103,.113,.137));
        v+=dot(v,v.yzx+19.19);
        return fract((v.x+v.y)*v.z);
      }
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 stone=(vMapUv-.5)*vec2(20.,-20.);
      vec2 uv=vec2(gl_FragCoord.x/uScreen.x,1.-gl_FragCoord.y/uScreen.y);
      vec2 tile=floor(stone);
      float grain=tileNoise(floor(stone*205.))-.5;
      float tileShade=tileNoise(tile)-.5;
      float veins=sin(6.*stone.x+3.*stone.y+1.4*sin(2.3*stone.y-.7*stone.x)+sin(stone.y*5.));
      float seam=min(abs(fract(stone.x+.5)-.5),abs(fract(stone.y+.5)-.5));
      float bevel=smoothstep(.003,.015,seam);
      float illuminated=1.;
      #if NUM_DIR_LIGHT_SHADOWS > 0
        illuminated=getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,
          directionalLightShadows[0].shadowIntensity,directionalLightShadows[0].shadowBias,
          directionalLightShadows[0].shadowRadius,vDirectionalShadowCoord[0]);
      #endif
      float facing=clamp(normalize(vViewPosition).z,0.,1.);
      float grazing=1.-abs(dot(normalize(vViewPosition),normal));
      // Reflection rays share the real camera's projection, flipped in Y.
      uv+=vec2(.0007,.0039)*(grain+tileShade+.23*veins);
      vec2 spread=vec2(1.4,3.6)/uScreen;
      vec3 reflection=texture2D(uMirror,uv).rgb*.38;
      reflection+=.155*(texture2D(uMirror,uv+spread).rgb+texture2D(uMirror,uv-spread).rgb+
        texture2D(uMirror,uv+vec2(-spread.x,spread.y)).rgb+texture2D(uMirror,uv+vec2(spread.x,-spread.y)).rgb);
      vec3 eyeRay=normalize(vec3(stone.x-cameraPosition.x,cameraPosition.y,stone.y-cameraPosition.z));
      float sunlight=pow(max(0.,dot(eyeRay,normalize(vec3(.154,.15,-1.)))),64.);
      float glint=pow(max(0.,dot(eyeRay,normalize(vec3(.154,.15,-1.)))),500.);
      float opening=1.-smoothstep(2.9,4.5,abs(stone.x+.24*stone.y));
      float lane=1.-smoothstep(.18,1.47,abs(stone.x+.24*stone.y-.8));
      float facets=1.+grain*.15+tileShade*.09+.048*veins;
      vec3 lightPath=vec3(1.,.49,.19)*illuminated*(.054*opening+.032*lane+.18*sunlight+.45*glint);
      float inlay=smoothstep(.27,.62,diffuseColor.r)*smoothstep(.09,.22,diffuseColor.g);
      float polished=(.1+.27*pow(grazing,2.))*uReflection;
      outgoingLight=(outgoingLight*.85+lightPath)*facets;
      outgoingLight=mix(outgoingLight,reflection*1.2,polished*bevel);
      outgoingLight+=vec3(1.,.57,.2)*inlay*(.065+.065*uBeat+.095*uGold);
      // The fan in the arch opens into twelve warm pools on the parquet.
      // Couples still occlude the light through the stage shadow map.
      vec2 petal=vec2((stone.x+.14*stone.y)*.81,stone.y-.41);
      float radius=length(petal);
      float fan=cos(12.*atan(petal.y,petal.x+.001));
      float scallop=1.-smoothstep(.37,.73,abs(radius-2.28-.37*fan));
      float rays=.5+.5*fan;
      float pool=pow(rays,2.)*scallop+.34*exp(-.56*radius*radius);
      outgoingLight+=vec3(.96,.51,.126)*pool*(.21+.34*uGold+.084*uBeat)*illuminated;
      // Zoning in hall coordinates only, so nothing here follows the camera.
      // A lit aisle runs from the entry to the invitation floor; the wings fall back.
      float aisle=(1.-smoothstep(.7,2.4,abs(stone.x)))*smoothstep(-2.5,.5,stone.y);
      float wings=smoothstep(3.2,6.2,abs(stone.x))*smoothstep(-3.,2.,stone.y);
      outgoingLight*=1.+.14*aisle-.45*wings;
      // Dusk off the lake cools the stone along the sill, most of all beside the sunlit opening.
      float dusk=(1.-smoothstep(-7.3,-4.4,stone.y))*(1.-.45*opening);
      outgoingLight=mix(outgoingLight,outgoingLight*vec3(.66,.84,1.3)+vec3(.008,.016,.045),.85*dusk);
      // Candle spill around each banquet table, and the drum's own shade at its foot.
      for(int i=0;i<${tables.length};i++){
        float d=length(stone-uTables[i].xy)-uTables[i].z;
        outgoingLight*=mix(.42,1.,smoothstep(-.05,.5,d));
        outgoingLight+=vec3(1.,.5,.17)*.11*exp(-4.5*(d-.7)*(d-.7))*step(0.,d);
      }
      outgoingLight*=mix(.72,1.,bevel);
      #include <opaque_fragment>
    `);
  };
  // Shadow casters and directly reflected meshes share their original skeletons.
  root.traverse(o=>{
    if(o.isLight || (o.isMesh && !o.material.transparent && o!==floor))o.layers.enable(1);
  });
  actors.traverse(o=>{if(o.isSkinnedMesh)o.layers.enable(1)});
  function resize(){
    const s=renderer.getDrawingBufferSize(uniforms.uScreen.value);
    const width=Math.min(512,Math.round(s.x*.42));
    target.setSize(width,Math.max(1,Math.round(s.y*width/s.x)));
  }
  resize();
  return {resize,render(camera,beat,phase,mode){
    renderer.info.reset();
    const visible=!low && mode!=='table' && mode!=='sky' && camera.rotation.x<.46;
    uniforms.uReflection.value=visible?1:0;
    uniforms.uBeat.value=Math.pow(.5+.5*Math.cos(beat*2*Math.PI/3),3);
    uniforms.uGold.value=phase;
    if(visible){
      camera.updateMatrixWorld();
      mirror.projectionMatrix.copy(camera.projectionMatrix);
      mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      mirror.matrix.copy(flip).multiply(camera.matrixWorld).multiply(flip);
      mirror.matrixWorldNeedsUpdate=true;
      renderer.getClearColor(savedClear);
      renderer.setClearColor(0xffbd85);
      renderer.setRenderTarget(target);
      renderer.render(scene,mirror);
      renderer.setRenderTarget(null);
      renderer.setClearColor(savedClear);
    }
    renderer.shadowMap.needsUpdate=true;
    renderer.render(scene,camera);
  },dispose(){
    shadow.dispose();
    target.dispose();
    renderer.info.autoReset=true;
  }};
}

// Warm mist over the sill, with separate shafts sharing the window's angle.
export function floatingLight(root,random){
  const positions=[],alphas=[];
  function shaft(x,z,top,w,drop,alpha){
    for(let j=0;j<15;j++){
      const q=j/15,r=(j+1)/15;
      for(const [v,side] of [[q,-1],[r,-1],[r,1],[q,-1],[r,1],[q,1]]){
        positions.push(x+side*w*(1.4-.62*v)-drop*(1-v)*.34,top-drop+drop*v,z+(1-v)*drop*1.07);
        alphas.push(side,alpha*Math.sin(Math.PI*v)**.8);
      }
    }
  }
  for(const x of [-4.1,-3.6,-2.2,1.15,2.5,3.1,3.75,4.35]){
    shaft(x,-7.53,4.8,.19+random()*.46,4.65,.064+random()*.04);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('soft',new T.Float32BufferAttribute(alphas,2));
  const material=new T.ShaderMaterial({transparent:true,blending:T.AdditiveBlending,
    side:T.DoubleSide,depthWrite:false,forceSinglePass:true,
    vertexShader:`attribute vec2 soft; varying vec2 ray;
      void main(){ray=soft;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 ray;
      void main(){float strength=ray.y*(1.-smoothstep(.0,1.,abs(ray.x)));
      gl_FragColor=vec4(1.,.65,.28,strength);}`});
  root.add(new T.Mesh(geometry,material));
  // Thin curved laurel petals tumble on following air currents.
  const wing=new T.BufferGeometry();
  wing.setAttribute('position',new T.Float32BufferAttribute([
    0,0,-1, -.52,.24,-.22, .56,.24,-.22, -.42,.32,.61, .42,.32,.61, 0,.44,1, 0,-.13,.04
  ],3));
  wing.setIndex([0,1,6,1,3,6,3,5,6,5,4,6,4,2,6,2,0,6]);wing.computeVertexNormals();
  const count=128;
  const petals=new T.InstancedMesh(wing,new T.MeshPhongMaterial({
    color:0xffeed0,specular:0xffecab,emissive:0x381a08,side:T.DoubleSide,shininess:48}),count);
  petals.frustumCulled=false;
  const m=new T.Object3D(),seeds=[];
  const calm=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const ramp=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)};
  for(let i=0;i<count;i++){
    // Seven gusts with a few strays. A gust shares one orbit speed and stays together,
    // so the air is thick in places and thin in others.
    const gust=i%7;
    seeds.push([gust*.898+(random()-.5)*(i%5?.7:2.4),random()*6.28,random()*5.4+1.3,.022+random()*.038,random()*7.2,.105+.006*gust]);
    petals.setColorAt(i,new T.Color([0xffaa86,0xffdc83,0xff7395,0xfff7c6][i%4]));
  }
  root.add(petals);
  return (time,beat,phase)=>{
    const wave=Math.sin(phase*Math.PI);
    if(calm?.matches)time*=.3;
    for(let i=0;i<count;i++){
      const [a,b,r,s,y,speed]=seeds[i];
      const alt=7.2-((time*(.205+s*2.1)+y)%7.2);
      const angle=a+time*speed+Math.cos(time*.65+b)*.15+.32*phase;
      const rad=r+.29*Math.cos(b+time*1.24);
      const px=rad*Math.cos(angle),pz=rad*Math.sin(angle)-.85;
      // Still air at fixed places in the hall, not around the camera: the rail where
      // the pod is watched, and the entry side where the invitation and banquet views stand.
      const rail=ramp(.8,1.25,Math.hypot(px/2.4,(pz+6.6)/1.9));
      const entry=Math.max(1-ramp(2.2,3,Math.hypot(px,pz)),ramp(.7,1,Math.abs(Math.atan2(px,pz))));
      m.position.set(px,alt+wave*.47,pz);
      m.rotation.set(1.9*time+a,2*angle+.83*time,b+Math.sin(a+time*1.35));
      m.scale.setScalar(s*Math.min(1,alt*2,(7.2-alt)*2)*(1+wave*.4)*rail*entry);
      m.updateMatrix();petals.setMatrixAt(i,m.matrix);
    }
    petals.instanceMatrix.needsUpdate=true;
  };
}
