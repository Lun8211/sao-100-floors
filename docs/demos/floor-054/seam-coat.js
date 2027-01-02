// MIT · ai_assisted: true · human_reviewed: false
import * as T from 'three';

// Borrow the local actor's tweed/brass shader. All panels share one draw.
// The collar is the origin, the opening faces +Z. Sizes in metres.
export function makeCoat(material){
  const {sin,cos,PI}=Math;
  const positions=[],colors=[],surface=[],indices=[];
  const dye=new T.Color();
  const wool=0x247169,shadow=0x154644,gold=0xe4ac51,cream=0xead6a6,lining=0x772f46;
  // Horizontal elliptical sections, hem first. Keep a continuous pleat
  // through both gold lines so they don't float clear of the velvet.
  function panel(color,rows,n=12,fold=false){
    const start=positions.length/3,metal=color===gold;
    for(let j=0;j<rows.length;j++){
      const [y,w,d,x=0,z=0]=rows[j];
      for(let i=0;i<n;i++){
        const a=i*2*PI/n;
        const crease=fold?cos(a*10+.8*y):0;
        const fullness=1+crease*.089;
        positions.push(x+w*sin(a)*fullness,y+(fold?.018*cos(4*a)*y:0),z+d*cos(a)*fullness);
        dye.set(color).multiplyScalar(1+.12*crease);
        colors.push(dye.r,dye.g,dye.b);
        surface.push(metal?.32:.82,metal?.52:.02,metal?0:1);
        if(j){
          const k=start+(j-1)*n;
          const v=k+i,u=k+(i+1)%n;
          indices.push(v,u,v+n,u,u+n,v+n);
        }
      }
    }
  }
  panel(wool,[[-.976,0,0],[-.976,.244,.109],[-.82,.23,.104],[-.58,.19,.095],
    [-.4,.164,.082],[-.22,.18,.094],[-.096,.198,.093],[-.03,.195,.082],[0,.093,.051]],40,true);
  for(const [y,w,h] of [[-.956,.247,.012],[-.919,.244,.029]]){
    panel(gold,[[y,w,.112],[y+h,w-.002,.111]],40,true);
  }
  // Exposed placket, slightly crooked left pocket and four brass buttons.
  panel(lining,[[-.976,.026,.019,0,.114],[-.608,.024,.019,0,.101],
    [-.4,.023,.017,0,.089],[-.166,.023,.018,0,.104],[-.047,.023,.015,0,.101]]);
  panel(shadow,[[-.601,.018,.018,.107,.084],[-.563,.064,.021,.101,.088],[-.448,.054,.019,.096,.087]]);
  panel(gold,[[-.47,.061,.024,.1,.091],[-.448,.059,.023,.096,.091]]);
  function button(x,y,z,r){
    panel(gold,[[y-r,0,0,x,z],[y-.4*r,r,r*.7,x,z],[y+.4*r,r,.7*r,x,z],[y+r,0,0,x,z]]);
  }
  for(let i=0;i<4;i++)button(0,-.16-i*.106,.125-.005*i,i?.013:.023);
  // Drop sleeves and turned cuffs. The two stubs are sewn either side
  // of one clasp, matching the halves on the florist's counter.
  for(const s of [-1,1]){
    panel(wool,[[-.547,.052,.058,s*.215,.047],[-.286,.063,.065,s*.236,.015],
      [-.145,.068,.078,s*.211,.003],[-.073,.073,.073,s*.185,0],[-.027,.044,.053,s*.151,0]]);
    panel(shadow,[[-.554,.064,.064,s*.215,.044],[-.473,.066,.065,s*.222,.04]]);
    for(const y of [-.551,-.519])panel(gold,[[y,.066,.068,s*.219,.045],[y+.012,.066,.068,s*.22,.044]]);
    panel(cream,[[-.118,.042,.035,s*.035,.101],[-.07,.087,.056,s*.087,.076],
      [-.007,.101,.076,s*.098,.03],[.025,.068,.061,s*.087,.018]]);
    panel(cream,[[-.273,.023,.006,s*.054,.11],[-.192,.026,.007,s*.048,.113]],8);
    button(.05*s,-.208,.121,.008);
  }
  panel(cream,[[-.063,.191,.066,0,-.037],[.035,.142,.063,0,-.024],[.036,0,0,0,0]],24);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('finish054',new T.Float32BufferAttribute(surface,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const coat=new T.Mesh(geo,material);
  coat.name='f054-coat-17';
  coat.receiveShadow=true;
  return coat;
}
