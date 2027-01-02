import {windows} from './lancet.js';
// 失舟名錄：鉛條玻璃按二十個船席排列。只在建房時描一次，轉階時改透光顏色。
import * as T from 'three';
import {rng,TAU} from './util.js';
import {mat4,hullGeo} from './build.js';
const blue=['#143668','#226494','#248cac','#305b92','#22739b','#10264e','#59b2bf'];
const ice=['#bdefff','#7fdfec','#4eaedf','#a9ebf5'];
const amber=['#ffe49b','#ffc767','#db9858','#ffecc8'];
function panel(){
  const r=rng(2924),canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=1024;
  const c=canvas.getContext('2d'),lead='#0a1828',pick=p=>p[Math.floor(r()*p.length)];
  c.translate(256,0);c.lineJoin='round';
  const ink=(fill,stroke=lead,w=4)=>{
    c.fillStyle=fill;c.fill();c.strokeStyle=stroke;c.lineWidth=w;c.stroke();
  };
  const poly=(p,fill,w=4,s=lead)=>{
    c.beginPath();for(const [x,y] of p)c.lineTo(x,y);c.closePath();ink(fill,s,w);
  };
  const ring=(radius,fill,s=lead,w=5)=>{
    c.beginPath();c.arc(0,0,radius,0,TAU);ink(fill,s,w);
  };
  const arch=()=>{c.beginPath();c.moveTo(-224,1012);c.lineTo(-224,339);c.quadraticCurveTo(-224,157,0,14);c.quadraticCurveTo(224,157,224,339);c.lineTo(224,1012);c.closePath();};
  c.save();arch();c.clip();
  for(let j=0;j<25;j++)for(let i=-5;i<=5;i++){
    const x=64*i+32*(j%2),y=j*46;
    poly([[x-32,y],[x,y-46],[x+32,y],[x,y+46]],pick(blue),3);
  }
  for(const d of [-1,1]){
    c.save();c.scale(d,1);
    for(const x of [54,142,202]){
      c.fillStyle=lead;c.fillRect(x-5,458,10,562);
      c.fillStyle='#c79a60';c.fillRect(x-1,480,2,528);
      for(let j=0;j<6;j++){
        const y=520+j*92;poly([[x-11,y],[x,y-21],[x+11,y],[x,y+21]],pick(amber),3);
      }
    }
    for(let j=0;j<7;j++){
      const y=934-j*38;
      poly([[0,y],[79,y-14],[163,y-4],[225,y-40],[225,y-7],[162,y+16],[86,y+2],[0,y+21]],pick(j%3?blue:ice));
    }
    // 船帆沿桅杆分片
    for(let j=0;j<5;j++){
      const y=510+j*41,x=j*(d>0?22:18);
      poly([[6,y],[x+12,y+17],[x+34,y+55],[6,y+40]],pick(d>0?ice:amber));
    }
    c.restore();
  }
  poly([[-136,730],[-16,748],[119,730],[91,776],[-84,776]],'#152641',6,'#edbe73');
  c.save();c.translate(0,323);
  ring(201,'#122138','#d6ae6a',9);ring(180,'#173659','#709faf');
  for(let i=0;i<24;i++){
    c.rotate(TAU/24);
    poly([[-11,-159],[0,-192],[11,-159],[0,-131]],pick(i%3?ice:amber),3);
    poly([[0,-151],[21,-115],[0,-61],[-21,-115]],pick(blue),3);
  }
  for(let i=0;i<12;i++){
    c.rotate(TAU/12);const y=i%3?-86:-156;
    poly([[-19,-37],[0,y],[19,-37],[0,-20]],pick(i%3?ice:amber),4);
    poly([[0,y],[19,-37],[0,-20]],'#e7fbff',2);
  }
  ring(34,'#193d65','#f4cc83',6);ring(17,'#fff8d2','#ffe8a4',4);c.restore();
  for(let i=0;i<9200;i++){
    c.fillStyle=i%2?'#00133227':'#fffde817';c.fillRect(r()*480-240,r()*1024,r()*7,1+r()*6);
  }
  // 窗心透光、邊緣積塵，保留鉛框暗線。
  const sun=c.createRadialGradient(0,320,8,0,320,568);
  sun.addColorStop(0,'#fffedece');sun.addColorStop(.29,'#58caff63');sun.addColorStop(1,'#0065bb00');
  c.globalCompositeOperation='screen';c.fillStyle=sun;c.fillRect(-225,0,450,1024);
  c.globalCompositeOperation='source-over';
  for(let i=0;i<180;i++){
    const x=(r()-.5)*450,y=510+r()*514;
    c.fillStyle=i%4?'#09182925':'#e6fffd36';c.fillRect(x,y,.6+r()*2,18+r()*99);
  }
  c.restore();arch();c.strokeStyle=lead;c.lineWidth=23;c.stroke();
  c.strokeStyle='#bc9562';c.lineWidth=5;c.stroke();
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}
export function vault(H,k){
  const glass=new T.MeshBasicMaterial({map:panel(),alphaTest:.42,side:T.DoubleSide});
  glass.userData.noGI=true;
  glass.customProgramCacheKey=()=> 'vault-lens-29';
  glass.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 rose=(vMapUv-vec2(.5,.683))*vec2(1.,2.);
      float radius=length(rose);
      float shoulder=1.-smoothstep(.08,.54,radius);
      float facet=max(diffuseColor.b,diffuseColor.r);
      diffuseColor.rgb*=.97+shoulder*(.62+1.94*facet);
      diffuseColor.rgb+=vec3(1.55,1.17,.6)*(1.-smoothstep(.0,.078,radius));
    `);
  };
  const pane=windows(H,glass);
  const stone='#364153',trim='#b28a56',steel='#293545';
  for(let i=0;i<20;i++){
    const a=i*TAU/20,x=Math.sin(a),z=Math.cos(a);
    if(i%2)pane.setMatrixAt(i>>1,mat4(26.43*x,11.2,26.43*z,0,a+Math.PI));
    if(i%2)pane.setColorAt(i>>1,new T.Color(i%4===1?'#aecfee':'#82b3df'));
    k.at(mat4(x*26.65,0,z*26.65,0,a),()=>{
      for(const s of [-1,1]){
        k.box('stone',.57,15,1.05,mat4(3.81*s,7.4,0),stone);
        k.box('iron',.12,13,.16,mat4(3.8*s,7,-.63),trim);
        for(const h of [1.9,3.2,12.95,14.3]){
          k.box('iron',.93,.23,1.38,mat4(3.8*s,h,0),steel);
          k.box('iron',.94,.06,1.4,mat4(3.8*s,h+.14,0),trim);
        }
        let p=[3.8*s,14,-.55];
        for(let j=1;j<=6;j++){
          const t=j/6,q=[s*3.8*(1-t*t),14+5.58*t,-.55];
          k.beam('stone',p,q,.55,.55,stone);
          k.beam('iron',[p[0],p[1]-.11,-.88],[q[0],q[1]-.11,-.88],.085,.085,trim);p=q;
        }
      }
      // 牆腳水閘、柱腳與拱下的分層銅框。沿原有牆體收邊，不占用可行走區。
      k.box('stone',7.6,2.86,.95,mat4(0,1.45,.64),'#263340');
      for(const h of [.25,.53,2.72,2.91]){
        k.box('stone',7.6,.17,1.18,mat4(0,h,.37),'#485364');
        k.box('iron',7.6,.048,.13,mat4(0,h+.075,-.26),trim);
      }
      for(let j=-2;j<=2;j++){
        const x=j*1.43;
        k.box('iron',1.32,2.04,.13,mat4(x,1.61,.04),'#182737');
        k.box('stone',1.1,1.81,.24,mat4(x,1.61,.01),'#414958');
        for(const side of [-1,1]){
          k.beam('iron',[x,.79,-.153],[x+side*.46,1.58,-.153],.058,.06,trim);
          k.beam('iron',[x,2.38,-.153],[x+side*.46,1.58,-.153],.058,.06,trim);
        }
        k.box('iron',.235,.235,.12,mat4(x,1.59,-.17,0,0,.785),trim);
      }
      for(const side of [-1,1]){
        k.box('stone',1.1,1.68,1.53,mat4(side*3.8,.84,0),'#354455');
        k.box('iron',.15,10,.17,mat4(side*3.46,8.31,-.49),steel);
        k.box('iron',.041,10,.14,mat4(side*3.41,8.31,-.55),trim);
        for(const y of [4.2,8.1,12.05]){
          k.box('iron',.41,.41,.19,mat4(side*3.8,y,-.69,0,0,.785),trim);
          k.box('iron',.275,.275,.17,mat4(side*3.8,y,-.74,0,0,.785),steel);
        }
      }
      k.box('stone',7.6,.42,1.64,mat4(0,3.24,0),stone);
      k.box('iron',7.55,.11,.14,mat4(0,3.45,-.8),trim);
      k.box('iron',.68,.68,.42,mat4(0,19.25,-.76,0,0,.785),trim);
      k.beam('iron',[0,19.6,0],[0,29,-17.65],.28,.32,trim);
      if(i%2===0){
        // 長幡、鎏金錨徽。開口兩側的垂索延伸到吊梁。
        const red=i%4===0?'#74292c':'#163458';
        k.box('wood',3.6,12,.12,mat4(0,10.5,-.79),red);
        for(const s of [-1,1]){
          k.box('iron',.09,11.8,.08,mat4(1.6*s,10.5,-.9),trim);
          k.beam('iron',[0,5,-.96],[1.62*s,6.5,-.96],.1,.12,trim);
          k.beam('iron',[0,7.7,-.96],[1.18*s,8.5,-.96],.18,.18,trim);
          k.beam('iron',[1.18*s,8.5,-.96],[1.28*s,9.04,-.96],.17,.17,trim);
          k.beam('iron',[2.77*s,3.55,-.5],[1.93*s,17,-.45],.085,.085,steel);
        }
        k.box('iron',.18,3.33,.15,mat4(0,9.33,-.96),trim);
        k.box('iron',1.56,.13,.14,mat4(0,10.35,-.96),trim);
        k.add('iron',new T.TorusGeometry(.37,.11,5,14),mat4(0,11.24,-.96),trim);
        k.box('iron',4.38,.23,.34,mat4(0,16.45,-.94),trim);
      }
      if(i%5===0&&i!==10){ // 第 10 格是大潮舵的位置
        // 高處待吊的殘舟
        k.add('wood',hullGeo(10,1.8,1.55,16,7,.13,i),mat4(0,17,-6,.21,1.57,.34),'#644534');
        for(const s of [-1,1]){
          k.beam('iron',[3*s,16.2,-6],[2*s,27,-7],.11,.11,steel);
          k.beam('wood',[3*s,16.15,-8],[3*s,16.15,-4],.31,.28,trim);
        }
      }
    });
  }
  H.g.add(pane);
  // 弧形天窗下的霧光，和玻璃共用冷暖變化。
  const tint={value:new T.Color()},power={value:0};
  H.dawn={glass,tint,power};
  const beams=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
    uniforms:{tint,power},transparent:true,side:T.DoubleSide,forceSinglePass:true,
    depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;uniform vec3 tint;uniform float power;
    void main(){float u=v.x-.5;float q=u/(1.15-.64*v.y);
      float streak=.44+.56*pow(.5+.5*cos(q*49.),6.);
      float d=(1.-smoothstep(.02,.52,abs(q)))*smoothstep(0.,.6,v.y)*(1.-smoothstep(.8,1.,v.y));
      gl_FragColor=vec4(tint,d*streak*(.17+power*.15));}`
  }),10);
  for(let i=0;i<10;i++){
    const a=TAU*(i+.5)/10;
    beams.setMatrixAt(i,mat4(17*Math.sin(a),10.3,17*Math.cos(a),0,a,0)
      .multiply(mat4(0,0,0,.96,0,0,8,22,1)));
  }
  beams.renderOrder=2;H.g.add(beams);H.rays=beams;
  setDawn(H,0,0);
}
export function setDawn(H,heat,pulse){
  const {glass,tint,power}=H.dawn;
  glass.color.setRGB(.83+heat*1.76+pulse,1.14-heat*.29+pulse*.36,1.46-heat*.91+pulse*.15);
  tint.value.setRGB(.21+heat*.74,.61-.21*heat,1-.8*heat);
  power.value=pulse;
}
