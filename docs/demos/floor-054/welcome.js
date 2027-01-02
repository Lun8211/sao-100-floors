// ai_assisted: true · human_reviewed: true · MIT
// The clocks in the town journal drive the street, never the other way around.
// Three draws for the entire route: moving garlands, shop lights, and raised silk.
import * as T from 'three';
import {flowerSign} from './flower-cart.js';
import {floristWindows} from './florist-house.js';
import {innGlass,southSash} from './inn-house.js';
import {innSign} from './inn-front.js';
import {LAKE_TURN} from './lake-landmarks.js';
const {PI,sin,cos}=Math, {lerp,smoothstep}=T.MathUtils;
const red=0xc62346,plum=0x741638,amber=0xffaf38,gold=0xffd96d,ivory=0xfff4c8;
const palette={spring:0xff91ad,summer:0xf8e58b,autumn:0xff7428,winter:0xbbebff};

// Full relief on both sides. A split hem lifts off the pole in the same wind
// as the lantern tassels. The gold flukes echo the crest above the north arch.
function silk(group,masts){
  const controls=[],colors=[],color=new T.Color();
  const pt=(u,v,w=0)=>[u,v,w];
  const leaf=(u,v)=>pt(u,v,.021);
  for(const pole of masts){
    function face(c,...points){
      color.set(c);
      for(let i=1;i<points.length-1;i++)for(const p of [points[0],points[i],points[i+1]]){
        const [u,v,w]=p;
        colors.push(color.r,color.g,color.b);
        controls.push({pole,u,v,w});
      }
    }
    const h=u=>.86+.14*Math.abs(u);
    for(let i=0;i<12;i++){
      const a=i/6-1,b=(i+1)/6-1;
      for(let j=0;j<8;j++){
        const A=j/8,B=(j+1)/8;
        face(i===0||i===11||j===7?gold:(i%3===0?plum:red),
          pt(a,A*h(a)),pt(b,A*h(b)),pt(b,B*h(b)),pt(a,B*h(a)));
      }
    }
    for(const s of [-1,1]){
      face(gold,leaf(0,.41),leaf(s*.18,.32),leaf(s*.75,.22),leaf(s*.49,.4));
      face(ivory,leaf(0,.41),leaf(s*.49,.4),leaf(s*.27,.46),leaf(0,.56));
      face(gold,leaf(0,.57),leaf(s*.57,.65),leaf(s*.65,.69),leaf(0,.6));
      face(ivory,leaf(0,.68),leaf(s*.21,.72),leaf(0,.76));
    }
    face(ivory,leaf(0,.10),leaf(.11,.19),leaf(0,.25),leaf(-.11,.19));
  }
  const geo=new T.BufferGeometry();
  const vertices=new T.Float32BufferAttribute(new Float32Array(controls.length*3),3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('position',vertices);
  const cloth=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  cloth.name='雙街・迎鯨帆';cloth.frustumCulled=false;group.add(cloth);
  function unfurl(t,show){
    cloth.visible=show;
    if(!show)return;
    for(let i=0;i<controls.length;i++){
      const {pole,u,v,w}=controls[i],{x,y,z,r,east}=pole;
      const d=(.021*sin(6*u+1.9*v)+.086*v*v*cos(2.6*t+5*v+z*.3)+.031*v*sin(t*3+x))*r+w;
      const l=.43*r*u;
      vertices.setXYZ(i,x+(east?-d:l),y-v*r*1.74*pole.drop,z+(east?l:d));
    }
    vertices.needsUpdate=true;
  }
  return {cloth,unfurl};
}

export function welcomeStreet(group,sight,has=()=>false){
  const masts=[];
  for(const side of [-1,1]){
    const sign=side<0?flowerSign:innSign;
    masts.push({x:sign.x+side*1.85,y:side<0?4.88:4.64,z:sign.z+.07,r:1.06},
      {x:side*4.62,y:4.49,z:-17.47,r:1.4},
      {x:7.15,y:3.37,z:LAKE_TURN.z+side*LAKE_TURN.halfWidth,r:1.02,east:true});
  }
  const {cloth,unfurl}=silk(group,masts);
  const bulbs=new T.InstancedMesh(new T.DodecahedronGeometry(1),
    new T.MeshStandardMaterial({roughness:.68,metalness:.14}),740);
  const panes=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),360);
  panes.name='候鯨・窗燈和吊桿';bulbs.name='兩街・月桂和流蘇';
  bulbs.frustumCulled=panes.frustumCulled=false;group.add(bulbs,panes);
  if(sight)for(const mesh of [cloth,panes,bulbs])sight.patch(mesh.material);
  const item=new T.Object3D(),color=new T.Color();
  for(const m of [panes,bulbs]){
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.setColorAt(0,color);
    m.instanceColor.setUsage(T.DynamicDrawUsage);
  }
  function add(mesh,c,x,y,z,w,h,d,rz=0,ry=0,light=1){
    item.position.set(x,y,z);item.scale.set(w,h,d);item.rotation.set(0,ry,rz);
    item.updateMatrix();mesh.setMatrixAt(mesh.count,item.matrix);
    mesh.setColorAt(mesh.count++,color.set(c).multiplyScalar(light));
  }
  function crown(x,y,z,r,tilt,c,east=false){
    for(let j=0;j<24;j++){
      const a=PI*j/12,v=r*sin(a),b=j%3===0;
      add(bulbs,b?(j%2?ivory:c):j%2?0x48814d:0x77b735,
        x+(east?-v*cos(tilt):r*cos(a)),y+.009*cos(3*a)+v*sin(tilt),z+(east?r*cos(a):v*cos(tilt)),
        .049,b?.047:.021,b?.047:.031,.25*sin(a),-a+1.17,b?1.36:1);
    }
  }
  function lamp(x,y,z,r,lit,petal){
    add(bulbs,lit?gold:petal,x,y,z,r,r*1.32,r,0,0,lit?2.9:.65);
    for(const s of [-1,1])add(bulbs,0xa84a28,x,y+s*1.14*r,z,.67*r,.25*r,.67*r);
    add(bulbs,lit?red:0x733c43,x,y-r*2.02,z,.24*r,.81*r,.24*r);
  }
  const shadow=group.getObjectByName('迎賓街・掠影');
  function begin(t,p,phase,elapsed,season){
    bulbs.count=panes.count=0;
    // Outside the town keep the original travelling shadow. Returning here
    // after the story must not replay the one-off pass across the stalls.
    const welcome=phase==='welcome',home=phase==='home';
    const blossom=palette[season]??palette.spring;
    if(shadow&&p&&p.z>=-21){
      shadow.visible=welcome&&elapsed<6;
      if(shadow.visible){
        const a=elapsed/6;
        shadow.position.set(22*a-11,.049,2-13*a);
        shadow.rotation.y=.55;shadow.scale.setScalar(1.48);
        shadow.material.opacity=.53*smoothstep(a,0,.19)*(1-smoothstep(a,.79,1));
      }
    }
    const visible=!p||p.z>-35;
    bulbs.visible=panes.visible=visible;
    if(!visible){cloth.visible=false;return}
    for(const pole of masts){
      const {x,y,z,r,east}=pole;
      pole.drop=.06+.94*smoothstep(elapsed,1+(5-z)*.081,2.3+(5-z)*.081);
      add(panes,0xaf7135,x,y,z,east?.15:r*1.26,.072,east?r*1.26:.15);
      // Standoff bracket physically connects each hanging rail to the masonry.
      if(east)add(panes,0x783f29,x+.31,y,z,.68,.098,.078);
      else if(z<0)add(panes,0x783f29,x,y,z-.53,.112,.092,1.14);
      else add(panes,0x783f29,x,y,z-.051,.115,.16,.18);
      for(const s of [-1,1]){
        const u=r*.56*s,a=x+(east?0:u),b=z+(east?u:0);
        lamp(a,y-.26,b,.115*r,welcome,blossom);
      }
      if(home){
        const h=y-r*.94;
        add(panes,amber,x,y-r*.41,z,.027,.83*r,.027);
        lamp(x,h,z,r*.263,true,blossom);
        crown(x,h,z,.37*r,1.35,blossom,east);
        // Loose, paired tails on the spent circlet. Higher welcome flags
        // and the player-sized interaction signs keep their own silhouettes.
        for(const s of [-1,1]){
          const u=.08*s*r;
          add(panes,s>0?0x178b88:0x315c81,x+(east?0:u),h-.61*r,z+(east?u:0),
            .113*r,.63*r,.027,s*.19,east?Math.PI/2:0);
        }
      }
    }
    // At the end of the parade two wreaths lie on the real stone rails.
    // During preparations the same leaves are still tied into bundles.
    for(const side of [-1,1]){
      const z=LAKE_TURN.z+side*LAKE_TURN.halfWidth;
      if(home){
        const x=8.57;
        crown(x,.69,z,.231,.18,blossom);
        for(const s of [-1,1])add(panes,red,x+s*.055,.466,z-side*.283,.073,.492,.022,s*.22);
      }else if(!welcome){
        for(let i=-3;i<=3;i++)add(bulbs,i%2?0x589048:blossom,8.18,.68,z+.047*i,.29,.054,.04,0,.09*i);
        add(panes,red,8.17,.745,z,.056,.028,.38);
      }
    }
    unfurl(t,welcome);
    // A lantern is drawn up on the south balcony. The line terminates on the
    // wooden beam, not on the visiting player or an interactive inn trigger.
    const lampY=home?4.19:welcome?4.95:lerp(3.78,4.95,smoothstep(elapsed,.45,3.83));
    add(panes,0x7c4634,7.97,5.83,9.23,2.48,.089,.111);
    add(panes,gold,6.81,(5.83+lampY)*.5,9.23,.022,5.83-lampY,.022);
    lamp(6.81,lampY,9.23,.269,home||welcome||elapsed>3.2,blossom);
    // 花冠鋪平時露出本身的玻璃。點燈與散場共用建模時的窗格尺寸。
    for(const {x,upper,panes:rows} of floristWindows){
      const on=welcome?elapsed>1.1-x/2.22*.22-.37:home&&upper&&x===0;
      if(!on&&!home)continue;
      for(let i=0;i<rows.length;i++)
        add(panes,on?[0xe05f26,amber,ivory][i]:0x222b49,...rows[i].light,0,0,on?1.54:.84+.065*(i-1));
    }
    // The first guest has already lit one of the downstairs windows.
    for(const {pos:[x,y,z],w,h,upper,bay,b} of innGlass){
      const on=welcome?elapsed>1.47+bay*.22:home?upper&&bay===0:
        !upper&&bay===1||upper&&bay===0&&elapsed>3.2;
      const c=on?[0xffb359,0xffca79,0xffdc90][b+1]:home?0x222b49:upper?0x816050:0x8e5741;
      add(panes,c,x-.016,y,z,.008,h+.002,w+.002,0,0,on?1.184:.79+.16*b);
    }
    southSash((...args)=>add(panes,...args),has('folded'),has('sheet'),!home);
    for(const [x,y,z] of [[3.8,2.72,-.64],[-3.83,2.73,-12.27],[3.66,2.94,-15.47]]){
      lamp(x,y,z,.204,welcome||home,blossom);
      if(welcome)crown(x,y-.21,z,.28,.32,blossom);
    }
    // A flurry from the balconies comes to rest at the edges of the street.
    // No repeated launch on a late load, no petals in front of the road signs.
    if(welcome||home)for(let i=0;i<132;i++){
      const a=i*.635,side=i%2?1:-1,z=6-i*.169;
      const k=home?1:smoothstep(elapsed,1.6-.12*z+.65*sin(a),6.8-.12*z+1.7*cos(a));
      if(!home&&k===0)continue;
      const q=sin(k*PI);
      add(bulbs,i%3?blossom:ivory,side*(2.68+.92*sin(i*1.27)+q*cos(a+t*1.3)),.058+(1-k)*(3.06+cos(a)),z+.7*q*sin(t+a),
        .067,.013,.042,q*sin(t*4+a)*1.43,a,1.32);
    }
  }
  function end(){
    for(const mesh of [panes,bulbs]){
      mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;
    }
  }
  return {begin,crown,end,dispose(){
    for(const mesh of [bulbs,panes,cloth]){
      mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();mesh.dispose?.();
    }
  }};
}
