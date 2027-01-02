import { glacier } from './ice.js';
// 北朝上。把同一份地表和即時冰況貼上高度網格，避免動用遊戲相機與其裁切範圍。
import * as T from 'three';
import { PATHS } from './world.js';
export const tilt=.71;
export function survey(G,base){
  const W=G.W, scene=new T.Scene(), S=G.q.low?768:1000;
  scene.background=new T.Color('#213f54');
  const sun=new T.DirectionalLight('#fff2d7',2.05);
  sun.position.set(-4,6,2);
  scene.add(sun,new T.HemisphereLight('#e9f7ff','#9f9fb6',1.92));
  const paper=document.createElement('canvas');
  paper.width=paper.height=1440;
  const brush=paper.getContext('2d'), tex=new T.CanvasTexture(paper);
  function repaint(){
    brush.setTransform(2,0,0,2,720,840);
    brush.drawImage(base,-360,-420);
    const shade=(x,z,w,d,r)=>{
      brush.beginPath();brush.ellipse(x,z,w,d,r,0,Math.PI*2);brush.fill();
    };
    // 石鋪廣場與巷道。所有陰影繪在雪地之上，切換冰況圖時不會殘留。
    brush.strokeStyle='#8d8b898c';brush.lineCap='round';
    for(const [a,b,w] of [[-49,118,6],[51,148,5],[-53,136,5]]){
      brush.beginPath();brush.moveTo(0,b);brush.lineTo(a,b);
      brush.lineTo(a,b===148?142:137);brush.lineWidth=w;brush.stroke();
    }
    brush.fillStyle='#81787288';shade(0,140,17,15,0);
    for(let i=0;i<5;i++){
      brush.beginPath();brush.arc(0,140,6+i*1.9,0,Math.PI*2);
      brush.lineWidth=1.52;brush.strokeStyle=i%2?'#bdb69c':'#6f808f';brush.stroke();
    }
    brush.fillStyle='#33496766';
    for(const [x,z] of W.trees)shade(x+2,z-1,5,2.5,-.45);
    for(const [x,z,r,w,d,,levels=4] of W.lots){
      brush.save();brush.translate(x+levels*1.7,z-levels*.8);brush.rotate(-r);
      brush.fillRect(-w*.59,-d*.56,w*1.18,d*1.12);brush.restore();
      shade(x,z,w*.84,d*.72,-r);
    }
    shade(16,-159,47,29,-.5);
    shade(61,98,8,3,-.5);
    for(const a of [-8.75,8.75])shade(a+4,110,8,2.45,-.57);
    tex.needsUpdate=true;
  }
  tex.colorSpace=T.SRGBColorSpace;
  const land=new T.PlaneGeometry(720,720,240,240).rotateX(-Math.PI/2);
  const pos=land.attributes.position;
  for(let i=0;i<pos.count;i++) pos.setY(i,Math.max(0,W.ground(pos.getX(i),pos.getZ(i)-60)));
  land.computeVertexNormals();
  const ground=new T.Mesh(land,new T.MeshLambertMaterial({map:tex,flatShading:true}));
  ground.position.z=-60;
  scene.add(ground);

  // 每種幾何一次送出，屋群、棧橋與林帶共用遊戲內的座標。
  const batches=new Map(), obj=new T.Object3D();
  function put(type,x,y,z,w,h,d,color,yaw=0,roll=0){
    obj.position.set(x,y,z);obj.rotation.set(0,yaw,roll,'YXZ');obj.scale.set(w,h,d);obj.updateMatrix();
    if(!batches.has(type))batches.set(type,[]);
    batches.get(type).push([obj.matrix.clone(),new T.Color(color)]);
  }
  const box=(...args)=>put('box',...args), snow='#e2f1f7';
  for(const path of PATHS)for(let j=1;j<path.length;j++){
    const [a,b]=path[j-1],dx=path[j][0]-a,dz=path[j][1]-b,n=Math.ceil(Math.hypot(dx,dz)/2);
    for(let i=0;i<n;i++){
      const x=a+dx*i/n,z=b+dz*i/n;
      if(Math.hypot(x,z-140)<14)continue;
      const street=Math.abs(x)<54 && z>101;
      box(x,W.ground(x,z)+.15,z,street?6:4,.38,2.4,street?(i%2?'#979391':'#a6a3a1'):'#c5a479',Math.atan2(dx,dz));
      if(street){
        const r=Math.atan2(dx,dz);
        for(const side of [-1,1]){
          const u=x+side*2.9*Math.cos(r),v=z-side*2.9*Math.sin(r);
          box(u,W.ground(u,v)+.28,v,.42,.28,2.07,'#d3c9b2',r);
        }
      }
    }
  }
  const hands=W.clockHands.clone();
  scene.add(hands);
  const reliefMaterial=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  for(const geometry of W.relief){
    const layer=new T.Mesh(geometry,reliefMaterial);
    layer.scale.setScalar(1/64);
    scene.add(layer);
  }
  for(const [x,z] of W.trees){
    const y=W.ground(x,z), h=8+5*Math.abs(Math.sin(x+z));
    put('pine',x,y+h*.46,z,5,h,5,'#245156');
    put('pine',x,y+h*.75,z,3.6,h*.64,3.6,'#689195');
    put('pine',x,y+h*.93,z,2,h*.38,2,snow);
  }
  const mat=new T.MeshLambertMaterial({flatShading:true});
  for(const [key,items] of batches){
    const geo=key==='box'?new T.BoxGeometry():new T.CylinderGeometry(0,.5,1,6);
    const mesh=new T.InstancedMesh(geo,mat,items.length);
    items.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c);});
    scene.add(mesh);
  }
  batches.clear();
  const r=G.r, target=new T.WebGLRenderTarget(S,S,{colorSpace:T.SRGBColorSpace});
  const cam=new T.OrthographicCamera(-1,1,1,-1,1,1800);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=S;
  const ctx=canvas.getContext('2d'), frame=ctx.createImageData(S,S);
  const pixels=new Uint8Array(frame.data.buffer);
  return (view,refresh,scenic)=>{
    if(refresh){
      repaint();
      hands.instanceMatrix.copyArray(W.clockHands.instanceMatrix.array);
      hands.instanceMatrix.needsUpdate=true;
      hands.computeBoundingSphere();
    }
    const {x,z,s,side}=view;
    const live=scenic && G.place==='field' && s<=225;
    const distance=live?Math.max(74,s*.82):900;
    cam.position.set(x,distance*Math.cos(tilt),z+side*distance*Math.sin(tilt));
    cam.lookAt(x,0,z);cam.zoom=2/s;cam.updateProjectionMatrix();
    const prev=r.getRenderTarget();
    // 賞景只在取景停止後畫一次。暫停主鏡頭的反射和陰影更新，避免改寫遊戲畫面。
    const saved=[];
    function set(o,key,v){if(o){saved.push([o,key,o[key]]);o[key]=v;}}
    try{
      if(live){
        for(const o of G.hideInMirror())set(o,'visible',false);
        set(W.veilM,'visible',false);
        set(glacier.uMirK,'value',0);
        set(r.shadowMap,'autoUpdate',false);
        set(r.shadowMap,'needsUpdate',false);
        set(G.scene.fog,'density',.00135);
        set(W.su.uC,'value',cam.position);
        cam.updateMatrixWorld();
        W.updateRange(cam.position);
        W.woods.update(new T.Vector3(x,0,z),true,cam,W.shR+28);
      }
      r.setRenderTarget(target);r.clear();r.render(live?G.scene:scene,cam);
      r.readRenderTargetPixels(target,0,0,S,S,pixels);
    }finally{
      r.setRenderTarget(prev);
      for(const [o,key,v] of saved)o[key]=v;
      if(live){
        W.updateRange(G.camera.position);
        W.woods.update(G.camera.position,true,G.camera,W.shR+28);
      }
    }
    ctx.putImageData(frame,0,0);
    return canvas;
  };
}
