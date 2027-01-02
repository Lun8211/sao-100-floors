/**
 * 第 55 層 鋼鐵要塞格朗札姆 — 轉移門
 * 職責：傳送廣場與跨層傳送演出
 * 來源：原單檔 index.html 第 1138–1140 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：box, lathe, mergeStatic, prismGeo, put, scene, solid, sph, std, torus
 * 匯出（kernel 共享）：portalCore, portalGroup, portalRings
 */

let kernel;


/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ============ teleport gate ============ */
kernel.portalGroup = new kernel.THREE.Group();
kernel.scene.add(kernel.portalGroup);

kernel.portalRings = [];

(function(){
  var x=0,z=4;
  kernel.lathe("stone",x,0,z,[[3.4,0],[3.4,0.28],[2.9,0.34],[2.9,0.62],[2.3,0.68],[2.3,0.9],[0.001,0.9]],28);
  /* 圓台三階支撐高度（與 lathe 剖面一致）：玩家/NPC 站上台階不穿透埋腿 */
  if(kernel.discDeck){kernel.discDeck(x,z,3.4,0.28);kernel.discDeck(x,z,2.9,0.62);
    kernel.discDeck(x,z,2.3,0.9);}
  kernel.torus("brass",x,0.95,z,2.05,0.07,{rx:Math.PI/2});
  for(var i=0;i<6;i++){var a=i/6*6.283+0.26,px=x+Math.cos(a)*2.75,pz=z+Math.sin(a)*2.75;
    kernel.box("steel",px,2.2,pz,0.5,4.4,0.5,{ry:-a});
    kernel.put("darkSteel",kernel.prismGeo(0.8,0.7,0.8),px,4.4,pz,{ry:-a});
    kernel.sph("crystal",px,5.35,pz,0.24);
    kernel.box("lampGlow",px,3.4,pz,0.14,1.5,0.14,{ry:-a,nouv:1});
    kernel.solid(px,pz,0.7,0.7,0,5);}
  /* 中央圓台可站立（支撐見上）；柱體碰撞在上方迴圈逐柱登記，擋住不穿柱 */
  var ringMat=kernel.std({color:0x8fcbe8,emissive:0x2f7fb8,emissiveIntensity:1.5,roughness:.2,metalness:.6});
  var goldMat=kernel.std({color:0xc9a04e,emissive:0x6a4a12,emissiveIntensity:.5,roughness:.25,metalness:1});
  [[2.5,0.09,ringMat,0],[2.15,0.06,goldMat,0.5],[2.85,0.05,ringMat,-0.35]].forEach(function(r,i){
    var m=new kernel.THREE.Mesh(new kernel.THREE.TorusGeometry(r[0],r[1],10,64),r[2]);
    m.position.set(x,3.6,z);m.userData={sp:(i-1)*0.35+0.18,tilt:r[3]};
    kernel.portalGroup.add(m);kernel.portalRings.push(m);
    for(var k=0;k<12;k++){var a=k/12*6.283;
      var rune=new kernel.THREE.Mesh(new kernel.THREE.BoxGeometry(0.09,0.34,0.09),i===1?goldMat:ringMat);
      rune.position.set(Math.cos(a)*r[0],Math.sin(a)*r[0],0);rune.rotation.z=a;m.add(rune);}
    kernel.mergeStatic(m);
  });
  kernel.portalCore=new kernel.THREE.Mesh(new kernel.THREE.CircleGeometry(2.35,40),new kernel.THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:kernel.THREE.DoubleSide,
    uniforms:{uTime:{value:0},uBoost:{value:0}},
    vertexShader:"varying vec2 vP;void main(){vP=position.xy/2.35;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}",
    fragmentShader:[
    "varying vec2 vP;uniform float uTime,uBoost;",
    "void main(){float r=length(vP);float a=atan(vP.y,vP.x);",
    "float sw=sin(a*3.0-r*9.0+uTime*2.2)*0.5+0.5;",
    "float sw2=sin(a*7.0+r*16.0-uTime*3.4)*0.5+0.5;",
    "vec3 deep=vec3(0.05,0.20,0.38),mid=vec3(0.16,0.52,0.80),hot=vec3(0.75,0.92,1.0);",
    "vec3 col=mix(deep,mid,sw*0.75+sw2*0.25);",
    "col=mix(col,hot,pow(sw2,4.0)*0.8+uBoost*0.8);",
    "float alpha=(1.0-smoothstep(0.82,1.0,r))*(0.72+uBoost*0.28);",
    "col+=hot*smoothstep(0.9,1.0,r)*1.4;",
    "gl_FragColor=vec4(col*(1.0+uBoost*1.6),alpha);}"].join("\n")}));
  kernel.portalCore.position.set(x,3.6,z);kernel.portalGroup.add(kernel.portalCore);
  var pl=new kernel.THREE.PointLight(0x5fb4e8,60,26,1.8);pl.position.set(x,3.8,z);kernel.scene.add(pl);
  kernel.portalGroup.userData.light=pl;
})();
}
