// MIT · ai_assisted: true · human_reviewed: true
// 旅客晾在樓上的披肩與窗花、準備出發的行裝。沿用街道的織物風場和靜態合批。
const {PI,sin,cos}=Math,tau=2*PI;
// Each party marks its gear with one sign. The north bench carries the straw hat's sprig, two
// leaves on a brass stud. The south bench carries a round boss pressed with a ring.
// Both face the street (-x). lay tips the leaves back on to the surface behind them.
export function leafMark(face,x,y,z,r,lay=0){
  for(const s of [-1,1])face('linen',0x4a9a80,[[x,y,z],[x+.4*lay,y+.27*r,z+s*.93*r],[x+lay,y+r,z+s*1.35*r],[x+.6*lay,y+.62*r,z+s*.43*r]]);
  for(let i=0;i<4;i++){
    const at=k=>[x,y+.24*r*sin(k*PI/2),z+.24*r*cos(k*PI/2)];
    face('iron',0xc99042,[at(i),at(i+1),[x-.022,y,z]]);
  }
}
export function bossMark(face,x,y,z,r){
  const at=(i,k,d)=>[x-d,y+k*r*sin(i*tau/8),z+k*r*cos(i*tau/8)];
  for(let i=0;i<8;i++){
    face('iron',i%2?0x8a5a2e:0x6f4526,[at(i,1,0),at(i+1,1,0),at(i+1,.64,.013),at(i,.64,.013)]);
    face('iron',i%2?0xf3c66b:0xd9a348,[at(i,.5,.013),at(i+1,.5,.013),[x-.032,y,z]]);
  }
}
export function guestTraces({box,drum,face,strut,solid,groundShadow}){
  const brass=0xc99042, cream=0xffe8b6, hide=0x4b2821;
  // Embroidered wrap, hung by its owner. The north corner is hooked over one finial and the
  // middle over the next. Between them the cloth rests on the hand rail, and the loose south
  // end has slipped lower. Every hanging point is bound with a cord.
  const pegs=[6.226,7], rail=4.6, cord=0xead9a8, knot=0xc9a86a;
  const tent=z=>.3*Math.max(0,...pegs.map(c=>1-Math.abs(z-c)/.17))**1.5;
  const lip=z=>rail-.01+.35*tent(z);
  // The fall swings out toward the street so the long south end passes in front of the oak
  // nosing of the balcony floor (front edge x 6.9755, y 3.804 to 3.84), gusts included.
  const pleat=(u,v)=>{
    const z=6.267+u*1.083;
    return [7.035+(.026+.03*v)*cos(6*PI*u+.42*v)-.17*v*v,
      lip(z)-.844*(.84+.2*u*u)*v+.026*cos(u*8*PI)*v,
      z+.3*(7-z)*Math.exp(-(((z-7)/.22)**2))*(1-v)**2];
  };
  const stops=[0,.102,.718,.757,.822,.864,.941,1];
  for(let j=0;j<20;j++){
    const a=j/20,b=(j+1)/20,za=6.267+a*1.083,zb=6.267+b*1.083;
    face('linen',0x862142,[[7.27,4.31,za],[7.27,4.31,zb],[7.245,lip(zb),zb],[7.245,lip(za),za]]);
    face('linen',0xa8324c,[[7.245,lip(za),za],[7.245,lip(zb),zb],[7.177,rail+tent(zb),zb],[7.177,rail+tent(za),za]]);
    face('linen',0xbc3c52,[[7.177,rail+tent(za),za],[7.177,rail+tent(zb),zb],pleat(b,0),pleat(a,0)]);
    for(let k=0;k<7;k++){
      const v=stops[k],V=stops[k+1];
      const tint=(j===1||j===18||k===2||k===4)?cream:k===6?0x67223d:k===3?0xd48744:0xa8324c;
      face('linen',tint,[pleat(a,v),pleat(b,v),pleat(b,V),pleat(a,V)],null,[v*.057,v*.057,V*.057,V*.057]);
    }
    const end=v=>pleat(v,1);
    face('linen',j%2?0xe3b573:cream,[end(a),end(b),pleat(a+.025,1.097)],null,[.057,.057,.079]);
  }
  for(const z of pegs)drum('linen',cord,7.177,4.735,z,.16,.034);
  box('linen',knot,7.085,4.728,7,.05,.045,.05,0,PI/4);
  face('linen',cord,[[7.045,4.715,6.985],[7.045,4.715,7.005],[7.02,4.47,6.975],[7.02,4.47,6.955]],null,[0,0,.03,.03]);
  face('linen',cord,[[7.045,4.715,6.995],[7.045,4.715,7.015],[7.005,4.385,7.05],[7.005,4.385,7.03]],null,[0,0,.04,.04]);
  // Two turns of cord round the rail hold the south corner. The knot sits on the brass cap.
  for(const z of [7.378,7.404])box('linen',cord,7.172,4.534,z,.16,.135,.022);
  face('linen',cord,[[7.177,rail,7.35],[7.06,rail-.01,7.35],[7.092,rail,7.378],[7.2,rail,7.378]]);
  box('linen',knot,7.086,4.56,7.391,.05,.05,.055,0,PI/4);
  face('linen',cord,[[7.07,4.54,7.383],[7.07,4.54,7.4],[7.06,4.36,7.412],[7.06,4.36,7.395]],null,[0,0,.03,.03]);
  face('linen',cord,[[7.07,4.54,7.388],[7.07,4.54,7.405],[7.058,4.29,7.38],[7.058,4.29,7.365]],null,[0,0,.04,.04]);
  // Cast iron flower baskets. A local, deterministic sequence keeps the street seed intact.
  let seed=724;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  for(const [z,len] of [[4.598,1.182],[8.039,1.034],[9.957,.328]]){
    box('wood',0x8c482e,6.981,4.093,z,.369,.213,len);
    for(const y of [4.016,4.191])box('iron',brass,6.973,y,z,.395,.034,len+.029);
    for(const s of [-1,1])box('iron',0x293135,6.972,4.091,z+s*(len*.5-.073),.429,.276,.053);
    for(let j=0;j<Math.ceil(len*14);j++){
      const v=z+len*(rand()-.5),x=6.95+.279*(rand()-.5),h=4.29+rand()*.204;
      for(let k=0;k<5;k++){
        const a=k*2.4+j,r=.117+rand()*.074,q=x+r*cos(a),w=v+r*sin(a);
        face('leaf',k%2?0x56783d:0x9eb951,[[x,4.164,v],[q+.058*sin(a),h-.086,w-.058*cos(a)],[q+.097*cos(a),h-.067,w+.1*sin(a)],[q-.047*sin(a),h-.113,w+.047*cos(a)]]);
      }
      const c=[0xff6c42,0xed3751,0xffc335,0xffebcb][j%4];
      for(let k=0;k<5;k++){
        const a=tau*k/5+j*.295,point=(b,r)=>[x-.045-r*.76*cos(b),h+r*sin(b),v+r*.78*cos(b)];
        face('leaf',c,[point(a,0),point(a-.64,.059),point(a,.091),point(a+.64,.059)]);
      }
    }
    for(let j=0;j<len*5;j++){
      const b=z+len*(rand()-.5),n=4+Math.floor(rand()*8);
      for(let k=0;k<n;k++){
        const v=b+.029*cos(k*.56),h=4.236-.067*k,x=6.78-.019*sin(k*.54),s=z>9?1:k%2?1:-1;
        face('leaf',k%3?0x456940:0x849f42,[[x,h,v],[x-.062,h+.019,v+s*.089],[x-.092,h-.099,v+s*.134],[x-.043,h-.061,v]]);
      }
    }
  }

  // Two worn riding boots point toward the street. Different toes, creased ankles, hollow cuffs.
  for(const [x,z,slant] of [[6.952,8.87,.073],[6.936,9.162,-.124]]){
    const profile=[[.022,.149,.258,-.103],[.068,.149,.258,-.103],[.082,.145,.244,-.109],
      [.149,.138,.248,-.103],[.208,.129,.147,-.021],[.226,.108,.117,0],[.279,.129,.126,0],
      [.321,.109,.114,0],[.466,.134,.127,.018],[.47,.151,.153,.02],[.551,.157,.148,.026],[.56,.119,.108,.026],[.406,.096,.081,.018]];
    const point=(j,i)=>{
      const [h,a,b,d]=profile[j],u=i*tau/12,dx=d+b*cos(u),dz=a*sin(u);
      return [x+dx*cos(slant)-dz*sin(slant),h,z+dz*cos(slant)+dx*sin(slant)];
    };
    for(let i=0;i<12;i++){
      for(let j=0;j<profile.length-1;j++){
        const c=[0x211f25,0xb6753e,0x603a2a,0x875035,hide,0x83523d,hide,0x6c3b28,brass,0x8d5638,0xb67948,0x281d21][j];
        face('paint',c,[point(j,i),point(j+1,i),point(j+1,i+1),point(j,i+1)]);
      }
      face('paint',0x181521,[point(12,i),point(12,i+1),[x,.34,z]]);
    }
    box('iron',brass,x-.127,.265,z,.038,.076,.109);
    box('paint',hide,x-.153,.267,z,.031,.042,.066);
    bossMark(face,x-.171,.265,z,.045);
    groundShadow(x-.127,z,.887,.51);
  }
  solid(6.831,9.012,.632,.637,.56);
  // A straw hat left on the tied quilt, with a dyed ribbon and two leaves.
  for(const [h,r,H,c] of [[1.538,.693,.041,0xc88742],[1.571,.652,.042,0xe4ad58],[1.62,.433,.113,0xc88644],
      [1.671,.44,.083,0x126674],[1.736,.402,.063,0xd49c53],[1.789,.334,.059,0xe6bb72]]){
    drum('linen',c,7.051,h,4.935,r,H);
  }
  for(const s of [-1,1])face('linen',0x4a9a80,[[6.844,1.715,4.927],[6.854,1.756,4.927+s*.144],[6.849,1.87,4.927+s*.209],[6.822,1.811,4.927+s*.067]]);
  drum('iron',brass,6.82,1.719,4.931,.085,.084);
}
