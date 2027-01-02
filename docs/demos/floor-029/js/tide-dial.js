// 滿閘廳冰下的引航盤。一次繪製十幅彩窗的投影、刻度和羅盤星，與冰面共享一次著色。
import * as T from 'three';
import {TAU} from './util.js';

export function tideDial(pane,low){
  const canvas=document.createElement('canvas'),n=low?1024:2048;
  canvas.width=canvas.height=n;
  const c=canvas.getContext('2d');
  c.scale(n/2048,n/2048);c.translate(1024,1024);
  c.fillStyle='#000';c.fillRect(-1024,-1024,2048,2048);
  const gold='#ffb756',ivory='#ffedbd',aqua='#47d6ff',ink='#07253c';
  function stroke(color,width){c.strokeStyle=color;c.lineWidth=width;c.stroke();}
  function circle(r,color,width=2){
    c.beginPath();c.arc(0,0,r,0,TAU);stroke(color,width);
  }
  function plate(points,color,edge=ink,w=2){
    c.beginPath();for(const p of points)c.lineTo(...p);
    c.closePath();c.fillStyle=color;c.fill();stroke(edge,w);
  }
  function repeat(count,fn,offset=0){
    for(let j=0;j<count;j++){c.save();c.rotate((j+offset)*TAU/count);fn(j);c.restore();}
  }
  // 平面內十個窗間隔 36 度，窗尖朝內。
  repeat(10,i=>{
    c.globalAlpha=i%3===0?.81:.53;
    c.drawImage(pane,-145,368,290,555);
  },.5);
  for(const r of [101,267,312,542,785]){
    circle(r,ink,14);circle(r,gold,5);circle(r-7,aqua,1.8);
    circle(r+8,ivory,1.6);
  }
  repeat(240,i=>{
    const long=i%10===0,medium=i%5===0;
    c.fillStyle=long?ivory:medium?gold:'#4daac8';
    c.fillRect(-1.35,278,long?4:2.7,long?24:medium?17:9);
    c.fillRect(-1.5,551,long?4:2.6,long?31:medium?19:9);
  });
  repeat(20,i=>{
    const r=i%5===0?529:i%2?195:253,w=i%5===0?50:26;
    plate([[0,66],[-w,127],[0,r],[w,127]],ink,gold,3);
    plate([[0,79],[-w+6,128],[0,r-22]],i%5===0?'#c48b42':'#256080',ivory,1);
    plate([[0,79],[w-6,128],[0,r-22]],'#0c3e55',aqua,1.6);
    if(i%5){
      plate([[0,338],[-14,386],[0,426],[14,386]],ink,gold,2);
      plate([[0,359],[-6,386],[0,409],[6,386]],aqua);
    }
    c.translate(0,786);
    plate([[-41,0],[0,-27],[41,0],[0,27]],ink,gold,4);
    circle(10,ivory,4);
  });
  repeat(20,()=>{
    c.beginPath();c.moveTo(-86,531);c.quadraticCurveTo(-83,432,0,391);
    c.quadraticCurveTo(83,432,86,531);stroke('#62a4c9',3);
    c.beginPath();c.moveTo(-55,536);c.lineTo(0,483);c.lineTo(55,536);stroke(gold,2);
  },.5);
  circle(78,ink,12);circle(78,ivory,4);
  repeat(8,()=>plate([[-12,21],[0,72],[12,21],[0,10]],gold,aqua));
  const tex=new T.CanvasTexture(canvas);
  tex.anisotropy=low?2:4;tex.colorSpace=T.SRGBColorSpace;
  return tex;
}
