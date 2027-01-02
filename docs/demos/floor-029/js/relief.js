// 在靜態合批前擷取外觀。只保留地圖上看得見的面，位置量化到 1/64 m。
// 城鎮、驛站與塔都已經是世界座標，不替換遊戲材質或挪動相機。
import * as T from 'three';

export function recordRelief(W,group,tower=false){
  const chunks=W.relief ||= [];
  const xyz=[], rgb=[];
  const A=new T.Vector3(), B=new T.Vector3(), C=new T.Vector3();
  const key=new T.Vector3(-.65,.85,.42).normalize();
  const palette={glass:'#ffbc54',glow:'#ffe595',snow:'#d8e9ff',ice:'#7ae5fc'};
  for(const mesh of group.children){
    const {position:p,color}=mesh.geometry.attributes, tag=mesh.name;
    const tint=palette[tag] && new T.Color(palette[tag]);
    const min=(tag==='snow'||tag==='hull') ? .045 : tag==='iron' ? .22 : .115;
    for(let i=0;i<p.count;i+=3){
      A.fromBufferAttribute(p,i);
      B.fromBufferAttribute(p,i+1).sub(A);
      C.fromBufferAttribute(p,i+2).sub(A);
      B.cross(C);
      if(B.y<0 && B.z<0 && tag!=='hull')continue;
      const size=B.lengthSq();
      if(size<min*min)continue;
      B.multiplyScalar(1/Math.sqrt(size));
      const light=tag==='glass'||tag==='glow'?1:.5+.55*Math.max(0,B.dot(key))+.13*B.y;
      const c=tint||{r:color.getX(i),g:color.getY(i),b:color.getZ(i)};
      for(let j=i;j<i+3;j++){
        const y=p.getY(j);
        // 345 m 的上段鋼架以縮尺呈現，塔門和基座維持原高。
        xyz.push(Math.round(p.getX(j)*64),Math.round((tower && y>18?18+(y-18)*.21:y)*64),Math.round(p.getZ(j)*64));
        rgb.push(Math.min(255,255*c.r*light),Math.min(255,255*c.g*light),Math.min(255,255*c.b*(light+.04)));
      }
    }
  }
  if(!xyz.length)return;
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Int16BufferAttribute(xyz,3));
  geometry.setAttribute('color',new T.Uint8BufferAttribute(rgb,3,true));
  chunks.push(geometry);
}
