// MIT · ai_assisted: true · human_reviewed: false
// The drawing on Shuo's table and the paper held up to the light share
// exactly the same pencil strokes. On return, only the little shoes change.
import * as T from 'three';
import {L,$} from './hud.js';
const {sin,cos,PI}=Math;
function drawing(done){
  const page=document.createElement('canvas');page.width=640;page.height=360;
  const ink=page.getContext('2d');
  let seed=54;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const peach='#be5533', blue='#205274',teal='#30877d',sun='#eba234';
  ink.fillStyle='#fce8b5';ink.fillRect(0,0,640,360);
  ink.lineJoin=ink.lineCap='round';
  function oval(x,y,a,b,c,roll=0){
    ink.fillStyle=c;ink.beginPath();ink.ellipse(x,y,a,b,roll,0,PI*2);ink.fill();
  }
  function pencil(color,width,points){
    ink.strokeStyle=color;ink.lineWidth=width*.67;
    for(let n=0;n<3;n++){
      ink.globalAlpha=.56;ink.beginPath();
      for(let i=0;i<points.length;i+=2)ink.lineTo(points[i]+rand()*4-2,points[i+1]+rand()*4-2);
      ink.stroke();
    }
    ink.globalAlpha=1;
  }
  for(let i=0;i<42;i++){
    const x=28+rand()*464,y=168+rand()*158;
    pencil(i%2?'#71bdaf':'#99cec0',3,[x,y,x+53,y-4,x+120,y-1]);
  }
  function moon(x,y){
    for(let j=0;j<13;j++){
      const a=j*PI*2/13,r=49+rand()*8;
      pencil(sun,4,[x+44*cos(a),y+44*sin(a),x+r*cos(a),y+r*sin(a)]);
    }
    oval(x,y,37,38,'#f9b540');oval(x,y,27,29,'#ffdf5c');
    for(let j=0;j<8;j++)pencil('#fff596',4,[x-18,y-12+j*4,x+18,y-17+j*4]);
    pencil(blue,5,[x-9,y-36,x,y-15,x+9,y-36]);
  }
  moon(124,83);moon(433,237);
  for(const [x,y] of [[37,108],[194,38],[163,152],[251,122],[534,42],[599,108],[549,156],[295,53]]){
    pencil(teal,4,[x-9,y,x+10,y]);pencil(teal,4,[x,y+10,x,y-11]);
  }
  const body=[79,218,93,201,117,185,150,176,204,176,263,193,308,197,338,190,370,175,
    353,198,336,205,363,217,330,218,308,208,274,223,235,239,174,244,122,235,79,218];
  ink.beginPath();for(let i=0;i<body.length;i+=2)ink.lineTo(body[i],body[i+1]);
  ink.fillStyle='#75bbca';ink.fill();pencil(blue,5,body);
  pencil(blue,4,[180,201,230,214,220,229,175,204]);
  pencil(blue,4,[154,176,179,145,192,169]);oval(127,206,5,6,blue);
  pencil(blue,3,[91,216,107,217,118,214]);pencil(blue,3,[209,185,219,186]);
  pencil(peach,5,[318,99,394,67,479,91,512,67,533,119,488,143,428,118,370,144,318,99]);
  pencil(peach,4,[336,104,375,124,414,98,479,121,518,97]);
  for(let i=0;i<4;i++)pencil(teal,5,[52+i*92,280,91+i*92,266,127+i*92,278]);
  for(let i=0;i<8;i++)pencil('#754427',4,[505+i*14,304,507+i*14,321]);
  pencil('#754427',6,[486,300,625,302,624,323,486,324,486,300]);
  if(done){
    for(const [x,y,a] of [[536,260,-.32],[585,243,.27]]){
      ink.save();ink.translate(x,y);ink.rotate(a);
      oval(0,-7,14,19,peach);oval(.5,21,11,7,peach);
      pencil('#f6a345',3,[-8,-9,6,-14]);ink.restore();
    }
  }
  for(let i=0;i<8200;i++){
    ink.fillStyle=i%2?'#55372c1c':'#fffcdf54';ink.fillRect(rand()*640,rand()*360,rand()*5,rand()*2);
  }
  return page;
}
export function showDrawing(done){
  const text=$('#text'),words=document.createElement('span'),row=document.createElement('div');
  const page=drawing(done);
  page.setAttribute('role','img');
  page.setAttribute('aria-label',done?L('小鯨、兩個月亮，木棧橋邊添了一雙小腳印','Two moons, a whale calf and two new footprints by the pier'):
    L('孩子畫的小鯨、兩個月亮和空棧橋','A child’s drawing of two moons, a whale calf and an empty pier'));
  page.style.cssText='width:47%;height:auto;box-shadow:0 2px 6px #0c1528;transform:rotate(-2deg)';
  row.style.cssText='display:flex;align-items:center;gap:4%;padding:5px 0';
  words.textContent=text.textContent;
  row.append(page,words);text.replaceChildren(row);
}
export function paperStand(group){
  const stand=new T.Group();stand.position.set(-3.91,1.017,-.66);stand.rotation.y=.24;
  const paper=new T.CanvasTexture(drawing(false));paper.colorSpace=T.SRGBColorSpace;paper.anisotropy=4;
  const sheet=new T.Mesh(new T.PlaneGeometry(.622,.35),new T.MeshBasicMaterial({map:paper,toneMapped:false}));
  sheet.position.set(0,.167,-.054);sheet.rotation.x=-.36;
  const back=new T.Mesh(new T.BoxGeometry(.625,.355,.012),new T.MeshStandardMaterial({color:0xe2ae65}));
  back.position.set(0,.165,-.191);back.rotation.x=.38;
  stand.add(sheet,back);group.add(stand);
  let state=false;
  return (t,w,has)=>{
    stand.visible=!!w.firstDance;
    if(state!==has('moons')){
      state=has('moons');paper.image=drawing(state);paper.needsUpdate=true;
    }
  };
}
