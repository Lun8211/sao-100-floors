// 繫舟鎮的雙報時樓、迎風市集與岸冰。共用城鎮的燈暈、積雪和靜態批次。
import * as T from 'three';
import { mat4 } from './build.js';
import { rng, TAU } from './util.js';

export function harbour(W,k,flags){
  const gold='#dca452', oak='#623f2e', slate='#24384b', cream='#fbe7b7', copper='#277779';
  const rand=rng(29021), clocks=[];
  // 四面鐘共用一批指針。遊戲分鐘變更時才更新八個矩陣。
  const hands=new T.InstancedMesh(new T.BoxGeometry(1,1,1).translate(0,.5,0),
    new T.MeshBasicMaterial({color:slate}),8);
  W.clockHands=hands; W.g.add(hands);
  let previous=-1;
  W.windClock=()=>{
    const minute=Math.floor(W.tod*24*60);
    if(previous===minute)return;
    previous=minute;
    clocks.forEach((base,i)=>{
      for(const j of [0,1]){
        const a=-TAU*minute/(j?60:720);
        hands.setMatrixAt(i*2+j,base.clone().multiply(mat4(0,0,2.1+j*.04,0,0,a,j?.085:.15,j?1.06:.72,.06)));
      }
    });
    hands.instanceMatrix.needsUpdate=true;
    hands.computeBoundingSphere();
  };
  const drum=(y,r,t,h,col,bucket='iron')=>k.cyl(bucket,r,t,h,mat4(0,y,0),col,12);
  for(const side of [-1,1]){
    const x=side*8.75,z=113.35,y=W.ground(x,z);
    // 懸挑的鐘樓靠船屋承重，底下可以通行。
    k.at(mat4(x,y,z),()=>{
      drum(3.92,.72,1.94,1.65,oak,'wood');
      drum(4.84,2.06,2.06,.22,gold);
      drum(7.55,1.76,1.76,5.32,side<0?copper:'#a13a2f','boards');
      for(const b of [5,6.9,9.94,10.46])drum(b,1.88,1.88,.19,oak,'wood');
      for(let i=0;i<12;i++){
        k.at(mat4(0,0,0,0,(i+.5)*TAU/12),()=>{
          k.box('wood',.12,5.1,.14,mat4(-.45,7.52,1.72),cream);
          k.box('glass',.57,1.15,.09,mat4(0,5.98,1.73),cream);
          k.box('wood',.08,1.26,.12,mat4(0,5.98,1.8),oak);
          k.box('wood',.68,.09,.12,mat4(0,6.21,1.8),oak);
          k.box('iron',.13,2.2,.12,mat4(-.45,11.53,1.72),gold);
        });
      }
      // 鐘面以幾何製作，兩側從廣場與湖上都能看見。
      for(const face of [0,Math.PI]){
        k.at(mat4(0,8.47,0,0,face),()=>{
          k.cyl('iron',1.43,1.43,.34,mat4(0,0,1.78,Math.PI/2),slate,24);
          k.cyl('glow',1.24,1.24,.08,mat4(0,0,1.98,Math.PI/2),cream,24);
          k.add('iron',new T.TorusGeometry(1.31,.08,5,24),mat4(0,0,2.04),gold);
          for(let i=0;i<12;i++){
            const a=i*TAU/12;
            k.box('iron',.09,i%3?.17:.32,.07,mat4(Math.sin(a)*1.05,Math.cos(a)*1.05,2.06,0,0,-a),slate);
          }
          clocks.push(k.m.clone());
          k.cyl('iron',.15,.15,.14,mat4(0,0,2.14,Math.PI/2),gold);
        });
      }
      drum(10.12,2.34,2.14,.32,copper);
      drum(10.32,2.3,1.75,.19,cream,'snow');
      drum(11.48,1.56,1.56,2.25,slate);
      drum(11.45,1.64,1.64,1.42,cream,'glass');
      drum(12.65,2.44,2.44,.24,gold);
      drum(13.37,2.57,1.23,1.26,copper);
      drum(13.61,2.44,1.21,1.13,cream,'snow');
      drum(15.92,1.28,.14,3.91,copper);
      drum(14.36,1.23,1.17,.14,gold);
      drum(17.85,.33,.33,.32,gold);
      drum(18.67,.085,.035,1.54,gold);
      const flag=new T.PlaneGeometry(1.8,.86,8,3);
      const {position,uv}=flag.attributes;
      for(let j=0;j<position.count;j++){
        const t=uv.getX(j);
        uv.setY(j,t);
        position.setY(j,position.getY(j)*(1-.54*t)-.15*t);
        position.setZ(j,.12*Math.sin(t*6));
      }
      flag.computeVertexNormals();
      k.add('banner',flag,mat4(.9,18.96,0),side<0?'#e74932':copper,true);
      k.lantern(-side*1.63,4.27,.91,1.7);
      k.lampAt(-side*1.63,4.27,.91);
    });
    // 鎮側帆布簷，逐家換色，斜撐固定在牆上。
    for(let i=0;i<4;i++){
      const a=side*(18.9+7.55*i),b=113+Math.abs(a)*.035;
      const cloth=['#215b6b','#9d3326','#c18132','#305570'][(i+(side>0?1:0))%4];
      k.at(mat4(a,W.ground(a,b),b),()=>{
        for(let j=-4;j<=4;j++){
          const c=j%2?cream:cloth;
          k.box('cloth',.68,.07,2.8,mat4(j*.68,3.24,1.12,.27),c);
          k.box('cloth',.68,.35,.08,mat4(j*.68,2.73,2.46),c);
        }
        for(const s of [-1,1]){
          k.beam('wood',[s*2.8,1.55,0],[s*2.8,2.88,2.44],.12,.12,oak);
          k.lantern(s*2.55,2.33,2.22,1.23);
        }
        k.box('wood',6.3,.14,.13,mat4(0,2.9,2.41),oak);
        k.box('wood',5.6,.94,.85,mat4(0,.47,.44),oak);
        k.box('boards',5.9,.14,1.1,mat4(0,1,.44),cream);
        for(let j=-2;j<=2;j++){
          k.box('wood',.99,.27,.77,mat4(j*1.06,1.13,.44),'#99603e');
          for(let u=0;u<5;u++)k.add('cloth',new T.IcosahedronGeometry(.16),
            mat4(j*1.06+(u%3-1)*.3,1.31+rand()*.08,.29+.33*(u%2)),['#db4627','#e9af44','#68a45d'][Math.abs(i+j)%3]);
        }
      });
      W.col.box(a,b+.45,5.75,1,0,1.14);
    }
    // 冰水交界的碎冰帶，讓棧橋兩側留出走道。
    for(let i=0;i<60;i++){
      const a=side*(5+rand()*51), b=94-rand()*12;
      if(!W.onIce(a,b))continue;
      const r=.36+rand()*1.13;
      k.cyl('ice',r,r*.93,.16,mat4(a,.01,b,.06,rand()*6,.055),'#8cd2df',6);
      k.cyl('snow',r*.86,r*.78,.07,mat4(a,.098,b,.06,rand()*6,.055),cream,6);
    }
  }
  W.windClock();
  // 低垂的銅鏈與吊燈，中央淨高保留給跟隨鏡頭。
  const y=W.ground(0,115.4);
  const at=t=>[14*t-7,y+7.46-1.56*Math.sin(Math.PI*t),115.4];
  for(let i=0;i<24;i++){
    k.beam('iron',at(i/24),at((i+1)/24),.048,.048,gold);
    const [x,h,z]=at(i/24);
    if(i%4===0){
      k.beam('iron',[x,h,z],[x,h-.4,z],.05,.05,oak);
      k.lantern(x,h-.73,z,1.6);
    }else flags.push({x,y:h,z,yaw:0,color:[copper,cream,'#cf3b28'][i%3]});
  }
}
