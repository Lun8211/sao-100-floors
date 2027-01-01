// 船首像。頭骨原點在兩角之間，鼻樑朝 +Z。以弧形斷面鉚合五片青銅，空出眼窩及下顎。
import * as T from 'three';
const gold=0xd09a51,polish=0xffdf97,ink=0x102034,blue=0x20465d,ice=0x65dae5;
export function figurehead(k){
  const sides=[-1,1];
  for(const side of sides){
    const p=(x,y,z)=>[x*side,y,z];
    // 每個翼片沿弧線逐漸扭轉，背脊凸起，邊緣向內折。
    function blade(base,middle,end,width){
      let last;
      const colors=[gold,polish,blue,ink,ice,blue,gold];
      for(let i=0;i<=9;i++){
        const t=i/9,s=1-t;
        const [x,y,z]=base.map((v,n)=>v*s*s+2*middle[n]*t*s+end[n]*t*t);
        const w=width*Math.pow(s,.63)*(.75+.62*Math.sin(t*3.14));
        const row=[[-1,0],[-.91,.22],[-.79,.25],[-.18,.53],[0,.64],[.12,.58],[.83,.18],[1,0]]
          .map(([a,b])=>p(x+w*(a*.82+b*.37),y+w*(b*.51-a*.61),z+w*(b-.18*a)));
        if(last)for(let j=0;j<7;j++){
          k.tri(last[j],last[j+1],row[j],colors[j]);
          k.tri(row[j],last[j+1],row[j+1],colors[j]);
        }
        last=row;
      }
    }
    blade([.28,.27,1.2],[.87,1.13,.92],[1.04,1.67,-.52],.266);
    blade([.46,.16,1.12],[1.01,.81,.93],[1.57,1.04,-.35],.19);
    blade([.54,.08,1.04],[1.18,.46,.92],[1.76,.52,.04],.129);
    // 眼眶、頰甲、鐵灰鼻端；邊緣一圈薄金線。
    const cheek=[p(.24,-.22,1.59),p(.55,-.33,1.27),p(.75,-.29,.92),
      p(.76,-.15,.59),p(.64,-.83,.64),p(.41,-1.08,1.52),p(.26,-.76,1.84)];
    const crest=p(.64,-.56,1.33);
    const inset=cheek.map(a=>a.map((x,i)=>x*.877+crest[i]*.123));
    for(let j=0;j<cheek.length;j++){
      const n=(j+1)%cheek.length;
      k.tri(cheek[j],cheek[n],inset[j],gold);
      k.tri(inset[j],cheek[n],inset[n],polish);
      k.tri(inset[j],inset[n],crest,[blue,blue,ink,blue,ink,blue,ink][j]);
    }
    for(let j=0;j<3;j++){
      const z=1.26-j*.16,y=-.43-j*.06;
      k.gem([p(.68,y,z),p(.7,y-.045,z+.078),p(.62,y-.31,z+.029),p(.69,y-.09,z-.05)],p(.74,y-.1,z),gold);
    }
    k.gem([p(.28,.05,1.54),p(.73,.17,1.1),p(.86,.04,.84),p(.66,-.066,1.11),p(.46,-.16,1.33)],p(.64,.067,1.37),gold);
    k.gem([p(.17,-.63,1.92),p(.39,-.72,1.81),p(.4,-.95,1.84),p(.2,-1.04,1.98),p(0,-.91,2.01)],p(.24,-.81,2.06),ink);
    k.gem([p(.1,-.78,2.062),p(.32,-.73,2.028),p(.295,-.87,2.052),p(.16,-.93,2.059)],p(.23,-.83,2.072),0x060911);
  }
}
// 嵌晶單獨發光，眉心與兩側眼線同步開合；使用頭骨矩陣，戰鬥中不新增燈。
export function pilotLight(b){
  const xyz=[],light=[];
  function jewel(a,d,e,f,o){
    const corners=[a,d,e,f];
    for(let i=0;i<4;i++){
      xyz.push(...corners[i],...corners[(i+1)%4],...o);
      light.push(.18,.18,i%2?1.6:1);
    }
  }
  jewel([0,.32,1.69],[.105,.087,1.85],[0,-.204,1.92],[-.105,.087,1.85],[0,.08,1.967]);
  for(const s of [-1,1]){
    jewel([s*.45,-.172,1.36],[s*.679,-.092,1.145],[s*.77,-.082,.91],[s*.644,-.228,1.16],[s*.668,-.159,1.195]);
    jewel([s*.495,-.298,1.376],[s*.599,-.344,1.262],[s*.586,-.49,1.434],[s*.53,-.392,1.447],[s*.615,-.371,1.44]);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('power',new T.Float32BufferAttribute(light,1));
  const tint={value:new T.Color()};
  const mat=new T.ShaderMaterial({uniforms:{tint},side:T.DoubleSide,
    vertexShader:'attribute float power; varying float l; void main(){l=power;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform vec3 tint; varying float l;
    void main(){gl_FragColor=vec4(tint*l+vec3(.72)*smoothstep(.91,1.5,l),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`});
  const mesh=new T.Mesh(geo,mat);
  b.b.Head.add(mesh);
  return mesh;
}
