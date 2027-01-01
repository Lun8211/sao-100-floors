// MIT · ai_assisted: true · human_reviewed: true
import * as T from 'three';
// Keep the colours of the painted costume. Add soft modelling and grazing light
// after skinning, in view space, irrespective of triangle winding on mirrored panels.
function shade(m,part){
  m.toneMapped=false;
  m.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 kN;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #ifndef USE_ENVMAP
        #ifndef USE_SKINNING
          vec3 kn=normalMatrix * normal;
        #else
          mat4 kSkin=skinWeight.x*boneMatX+skinWeight.y*boneMatY+skinWeight.z*boneMatZ+skinWeight.w*boneMatW;
          vec3 kn=normalMatrix * mat3(bindMatrixInverse*kSkin*bindMatrix)*normal;
        #endif
        kN=kn;
      #endif
      #include <begin_vertex>`);
    s.fragmentShader='varying vec3 kN;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 n=normalize(kN+vec3(0.,0.,.000001));
      if(n.z<0.) n=-n;
      float nd=dot(n,vec3(-.43,.61,.63));
      float edge=pow(max(0.,1.-abs(n.z)),2.45);
      outgoingLight*=mix(vec3(.59,.49,.57),vec3(1.075,1.025,1.),smoothstep(-.28,.42,nd));
      outgoingLight+=vec3(.99,.57,.28)*edge*max(0.,.75*n.x+.65*n.y)*.16;
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey=()=>'laurel-1';
}
// One draw per actor. Every painted sheet is packed into a shared atlas and
// plain parts sample its white swatch, so cloth, skin and hair are one batch.
// Morph offsets are zero away from the eyelids and lips. Sections named in
// `apart` (the shield) keep a second mesh, so they can be put away.
// `Wink` is the blink of the right eye alone. `Gaze` is the offset a head
// gives its irises in a `gaze` attribute, for the full travel of the native
// pupil joints.
export const gazeReach=.0068;
// Cubic uniform splines have a second derivative interpolated from
// successive second differences of their guides. Divide by accumulated
// sqrt(curvature error) so a bend gets more rings than a straight taper.
// Keep the texture phase in the original spline coordinate, not ring order.
export function strandStations(path,segments){
  const length=path.length-1,weights=[];
  let total=0;
  for(let i=0;i<length;i++){
    const a=path[Math.max(0,i-1)],b=path[i],c=path[i+1],d=path[Math.min(i+2,length)];
    let energy=0;
    for(let k=0;k<4;k++){
      const left=i?a[k]-2*b[k]+c[k]:0;
      const right=i+1<length?b[k]-2*c[k]+d[k]:0;
      energy+=left*left+right*right;
    }
    weights.push(total+=Math.sqrt(9+Math.sqrt(energy*.5)));
  }
  const times=[0];
  let i=0;
  for(let j=1;j<segments;j++){
    const target=total*j/segments;
    while(weights[i]<target)i++;
    const start=i?weights[i-1]:0;
    times.push((i+(target-start)/(weights[i]-start))/length);
  }
  times.push(1);
  return times;
}

const sheets=new Map();
function pack(prefix,maps){
  const id=prefix+maps.map(t=>t.uuid);
  if(sheets.has(id))return sheets.get(id);
  // Columns as tall as the largest sheet. The gutter repeats each border.
  const pad=8,cells=[...maps.map(t=>({t,w:t.image.width,h:t.image.height})),{w:16,h:16}]
    .sort((a,b)=>b.h-a.h);
  const H=cells[0].h+2*pad;let x=0,y=0,wide=0;
  for(const c of cells){
    if(y+c.h+2*pad>H){x+=wide;y=wide=0}
    c.x=x+pad;c.y=y+pad;y+=c.h+2*pad;wide=Math.max(wide,c.w+2*pad);
  }
  const canvas=document.createElement('canvas');canvas.width=x+wide;canvas.height=H;
  const g=canvas.getContext('2d',{alpha:false}),at=new Map();
  for(const c of cells){
    if(c.t){
      g.drawImage(c.t.image,c.x-pad,c.y-pad,c.w+2*pad,c.h+2*pad);
      g.drawImage(c.t.image,c.x,c.y);
    }else{g.fillStyle='#fff';g.fillRect(c.x-pad,c.y-pad,c.w+2*pad,c.h+2*pad)}
    // Texture rows count from the bottom of the canvas.
    at.set(c.t||null,[c.x/canvas.width,1-(c.y+c.h)/H,c.w/canvas.width,c.h/H]);
  }
  const map=new T.CanvasTexture(canvas);
  map.name=prefix+'Atlas';map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  // A coarse copy gives each vertex one flat tone for the wet-road mirror.
  const small=document.createElement('canvas');small.width=canvas.width>>3;small.height=H>>3;
  const s=small.getContext('2d',{willReadFrequently:true});
  s.drawImage(canvas,0,0,small.width,small.height);
  const tones=s.getImageData(0,0,small.width,small.height);
  sheets.set(id,{map,at,tones});
  return sheets.get(id);
}
// Street heads share the same bind pose. The mouth and its inner surfaces
// use the same authored smile offsets, below the Head pivot. Separate those
// offsets so the lips can move without making the eyes smile on each syllable.
function streetShapes(g,headY){
  const [blink,smile]=g.morphAttributes.position,p=g.attributes.position;
  const speech=new T.BufferAttribute(new Float32Array(p.count*3),3);
  const hurt=new T.BufferAttribute(new Float32Array(p.count*3),3);
  speech.name='Speech';hurt.name='Hurt';
  for(let i=0;i<p.count;i++){
    if(p.getY(i)<headY){
      speech.copyAt(i,smile,i);
      // Part the lips slightly at the centre and turn the corners down.
      // Scale the existing offset to leave the fixed edge loops untouched.
      const side=T.MathUtils.smoothstep(Math.abs(p.getX(i)),.006,.021);
      hurt.setXYZ(i,-.3*smile.getX(i),(.17-.95*side)*smile.getY(i),.17*smile.getZ(i));
    }else{
      const squint=.72/.92;
      hurt.setXYZ(i,squint*blink.getX(i),squint*blink.getY(i),squint*blink.getZ(i));
    }
  }
  g.morphAttributes.position.push(speech,hurt);
}
export function stitchActor(skeleton,prefix,build,apart=[]){
  const idx=new Map(skeleton.bones.map((b,i)=>[b.name,i]));
  const parts=[],counts={},starts={};let part='';
  build((section,emit)=>{part=section;emit((g,m,link,name)=>parts.push({g,m,link,name,part}))});
  const {map,at,tones}=pack(prefix,[...new Set(parts.map(p=>p.m.map).filter(Boolean))]);
  const batches=new Map(),texel=new T.Color();
  for(const {g,m,link,name,part} of parts){
    const key=apart.includes(part)?part[0].toUpperCase()+part.slice(1):'Skin';
    if(!batches.has(key))batches.set(key,{p:[],c:[],uv:[],i:[],bone:[],w:[],blink:[],smile:[],wink:[],gaze:[],tone:[],morph:false});
    const b=batches.get(key),offset=b.p.length/3;
    const morph=g.morphAttributes.position;
    const {position:p,uv,color,gaze}=g.attributes;
    const custom=g.getAttribute('portraitNormal');
    if(custom){
      if(custom.count!==p.count||custom.itemSize!==3)throw Error('Portrait normals: '+name);
      (b.portrait??=[]).push({offset,custom});
    }
    const [u0,v0,du,dv]=at.get(m.map||null);
    starts[name]??=offset;b.morph||=!!morph||!!gaze;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      b.p.push(x,y,z);
      // Sheets used to clamp at their own border.
      const u=m.map?Math.min(1,Math.max(0,uv.getX(i))):.5,v=m.map?Math.min(1,Math.max(0,uv.getY(i))):.5;
      b.uv.push(u0+u*du,v0+v*dv);
      b.c.push(m.color.r*(color?.getX(i)??1),m.color.g*(color?.getY(i)??1),m.color.b*(color?.getZ(i)??1));
      const k=4*(Math.min(tones.height-1,Math.floor((1-v0-v*dv)*tones.height))*tones.width+Math.min(tones.width-1,Math.floor((u0+u*du)*tones.width)));
      texel.setRGB(tones.data[k]/255,tones.data[k+1]/255,tones.data[k+2]/255,T.SRGBColorSpace);
      b.tone.push(...b.c.slice(-3).map((t,n)=>t*[texel.r,texel.g,texel.b][n]));
      const w=typeof link==='function'?link(x,y,z,i):link;
      const list=typeof w==='string'?[[w,1]]:Object.entries(w);
      let t=0;
      for(let j=0;j<4;j++){
        const [joint,weight]=list[j]||['Hips',0];
        if(!idx.has(joint))throw new Error('Missing bone '+joint+' for '+name);
        t+=weight;b.bone.push(idx.get(joint));b.w.push(weight);
      }
      if(Math.abs(t-1)>.0001)throw Error('Weights '+name+' sum '+t);
      for(let k=0;k<2;k++){
        const a=morph?.[k];(k?b.smile:b.blink).push(a?a.getX(i):0,a?a.getY(i):0,a?a.getZ(i):0);
      }
      const shut=x<0&&morph?.[0];
      b.wink.push(shut?shut.getX(i):0,shut?shut.getY(i):0,shut?shut.getZ(i):0);
      b.gaze.push(gaze?gaze.getX(i):0,gaze?gaze.getY(i):0,gaze?gaze.getZ(i):0);
    }
    const n=g.index?.count??p.count;
    counts[part]=(counts[part]||0)+n/3;
    for(let i=0;i<n;i++)b.i.push(offset+(g.index?g.index.getX(i):i));
    g.dispose();m.dispose();
  }
  const out=[];
  for(const [key,b] of batches){
    const g=new T.BufferGeometry();
    for(const [name,buf,n] of [['position',b.p,3],['color',b.c,3],['tone',b.tone,3],['uv',b.uv,2],['skinWeight',b.w,4]]){
      g.setAttribute(name,new T.Float32BufferAttribute(buf,n));
    }
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(b.bone,4));
    g.setIndex(b.i);g.computeVertexNormals();
    // Preserve artist-shaped normals across batching. A zero vector leaves
    // geometric shading intact. Both inputs are in the same bind space.
    for(const {offset,custom} of b.portrait??[]){
      const n=new T.Vector3();
      for(let i=0;i<custom.count;i++){
        n.fromBufferAttribute(custom,i);
        if(!Number.isFinite(n.lengthSq()))throw Error('Non-finite portrait normal');
        if(n.lengthSq()===0)continue;
        n.normalize();
        g.attributes.normal.setXYZ(offset+i,n.x,n.y,n.z);
      }
    }
    if(b.morph){
      g.morphTargetsRelative=true;
      g.morphAttributes.position=[b.blink,b.smile,b.wink,b.gaze].map((a,i)=>{const v=new T.Float32BufferAttribute(a,3);v.name=['Blink','Smile','Wink','Gaze'][i];return v});
      // Only the street rig has a Wink joint. Formal dancers keep their four shapes.
      if(idx.has('Wink'))streetShapes(g,new T.Vector3().setFromMatrixPosition(skeleton.boneInverses[idx.get('Head')].clone().invert()).y);
    }
    const m=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,map});
    m.name=key;shade(m,key);
    const mesh=new T.SkinnedMesh(g,m);
    mesh.name=prefix+'_'+key;mesh.bind(skeleton,new T.Matrix4());
    mesh.castShadow=true;mesh.frustumCulled=false;out.push(mesh);
  }
  return {out,counts,starts};
}
// Carry the native rig's portrait wink and pupil travel to the stitched face.
export function carryEyes(faces,skeleton){
  const wink=skeleton.getBoneByName('Wink'),pupil=skeleton.getBoneByName('PupilL');
  return({speech=0,wave=0,smile=0,hurt=0}={})=>{
    for(const {morphTargetDictionary:d,morphTargetInfluences:w} of faces){
      w[d.Wink]=wink?T.MathUtils.clamp((1-wink.scale.y)/.93,0,1):0;
      w[d.Gaze]=pupil?pupil.position.x/gazeReach:0;
      // Blend from the current smile to the talking aperture. The mouth
      // can close between syllables even while the smile clock stays at 1.
      if(d.Speech!==undefined)w[d.Speech]=.6*(Math.max(0,speech)-wave*smile)*(1-hurt);
    }
  };
}
