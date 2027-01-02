// 天邊的積雲與太陽：一圈雕出來的積雲、低角度的陽光、雲縫裡的光。疊在共用天空的前面、遠山的後面。
// 雲的形狀在開機時用球體一層一層堆出來，烘成一張法線圖；之後每個天空像素只查兩次貼圖，光照跟著太陽即時算。
import * as T from 'three';
const TAU=Math.PI*2,sm=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x);};
function rng(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
// 紋理：u 是方位一圈，v 是仰角。RG 法線、B 厚度、A 遮蔽
export function sculpt(W,H,seed=61){
  const r=rng(seed),Z=new Float32Array(W*H).fill(-1e3),D=new Float32Array(W*H),K=W/2048,hash=new Float32Array(65536);for(let i=0;i<65536;i++)hash[i]=r();
  const vn=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),w=g*g*(3-2*g),q=(a,b)=>hash[((b&255)<<8)|(a&255)];return (q(i,j)*(1-u)+q(i+1,j)*u)*(1-w)+(q(i,j+1)*(1-u)+q(i+1,j+1)*u)*w;};
  // 一顆雲球：邊緣用雜訊咬出絨毛，底部壓平
  const puff=(cx,cy,cz,R,base)=>{const x0=Math.floor(cx-R*1.15),x1=Math.ceil(cx+R*1.15),y0=Math.max(0,Math.floor(cy-R*1.15)),y1=Math.min(H-1,Math.ceil(cy+R*1.15));
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const dx=x-cx,dy=y-cy,n=vn(x*.10/K+9,y*.10/K+cz)*.6+vn(x*.27/K,y*.27/K+cz*3)*.4,q=(dx*dx+dy*dy)/(R*R)*(1.16-.42*n);if(q>=1)continue;const i=y*W+((x%W)+W)%W,under=sm(base-3*K,base+7*K,y+(n-.5)*9*K);if(under<=0)continue;const z=cz+R*Math.sqrt(1-q)+R*.16*(n-.5),d=Math.min(1,(1-q)*2.1)*under;if(z>Z[i])Z[i]=z;D[i]=1-(1-D[i])*(1-d*.93);}};
  // 一朵積雲：底座一排大球，每顆球面再長小球，長三代
  const cloud=(cx,base,w,h)=>{const grow=(x,y,z,R,g)=>{puff(x,y,z,R,base);if(!g)return;const n=g===2?6:5;for(let i=0;i<n;i++){const a=-.25+r()*3.64,k=R*(.42+.22*r());grow(x+Math.cos(a)*R*.86,y+Math.abs(Math.sin(a))*R*.80,z+(r()-.35)*R*.8,k,g-1);}};
    const m=Math.max(3,Math.round(w/(h*.62)));const pk=(r()-.5)*1.1;for(let i=0;i<m;i++){const t=(i+.5)/m*2-1,e=Math.exp(-(t-pk)*(t-pk)*3.2),R=h*(.16+.30*e)*(.7+.6*r());grow(cx+t*w*.5+(r()-.5)*h*.2,base+R*.42,(r()-.5)*h*.5,R,2);if(e>.55)grow(cx+t*w*.5+(r()-.5)*h*.3,base+R*(1.5+.7*r()),(r()-.5)*h*.3,R*.86,2);}};
  // 遠排小而密，近排大而疏；留出空隙才看得到天
  for(let i=0;i<17;i++)cloud((i+.2+r()*.6)*W/17,H*(.075+.03*r()),K*(70+r()*90),K*(24+r()*26));
  const big=[.055,.20,.335,.50,.63,.79,.915];for(const p of big)cloud((p+(r()-.5)*.035)*W,H*(.17+.13*r()),K*(150+r()*190),K*(84+r()*70));
  const out=new Uint8Array(W*H*4),at=(x,y)=>{const i=Math.min(H-1,Math.max(0,y))*W+((x%W)+W)%W;return Z[i]>-900?Z[i]:null;};
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x,o=i*4;if(D[i]<=0)continue;const z=Z[i];let gx=0,gy=0;for(const [s,k] of [[2,.42],[6,.58]]){const a=at(x-s,y)??z-s*1.5,b=at(x+s,y)??z-s*1.5,c=at(x,y-s)??z-s*1.5,d=at(x,y+s)??z-s*1.5;gx+=k*(a-b)/(2*s);gy+=k*(c-d)/(2*s);}
    const l=1/Math.hypot(gx,gy,.95);out[o]=127.5+127.5*gx*l;out[o+1]=127.5+127.5*gy*l;out[o+2]=255*Math.min(1,D[i]);out[o+3]=255*sm(.10,.62,D[i]);}
  return out;
}
export function firmament(scene,{low=false,seed=61,radius=700,order=-6,top=.60,dusk=[1.65,.62,.20],shy=1}={}){
  const W=low?1024:2048,H=W/4,map=new T.DataTexture(sculpt(W,H,seed),W,H,T.RGBAFormat);map.wrapS=T.RepeatWrapping;map.magFilter=map.minFilter=T.LinearFilter;map.generateMipmaps=!low;if(!low)map.minFilter=T.LinearMipmapLinearFilter;map.needsUpdate=true;
  const V=(...a)=>new T.Vector3(...a),u={map:{value:map},sun:{value:V(0,1,0)},key:{value:V(1,1,1)},amb:{value:V(.5,.6,.8)},air:{value:V(.5,.6,.7)},low:{value:0},night:{value:0},veil:{value:0},drift:{value:0},dusk:{value:V(...dusk)},shy:{value:shy},moon:{value:0},luna:{value:V(0,.4,-1)}};
  const m=new T.Mesh(new T.SphereGeometry(radius,48,24,0,TAU,0,Math.PI*.56),new T.ShaderMaterial({uniforms:u,side:T.BackSide,transparent:true,depthWrite:false,fog:false,
    vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform sampler2D map;uniform vec3 sun,key,amb,air,dusk;uniform float low,night,veil,drift,shy,moon;uniform vec3 luna;varying vec3 d;
    void main(){vec3 r=normalize(d);float az=atan(r.x,r.z),el=asin(clamp(r.y,-1.,1.));float mu=dot(r,sun),toward=max(mu,0.),day=1.-night;
      // 太陽附近的暖光：低角度時整片天邊染上去
      float band=exp(-max(el,0.)*3.4),halo=pow(toward,5.);vec3 c=dusk*low*day*(band*(.40+.75*halo)+.5*pow(toward,24.)*band)+key*day*.10*pow(toward,60.);float a=low*day*min(1.,band*(.50+.45*halo));c+=vec3(.46,.13,.16)*low*day*.22*exp(-pow((el-.42)*3.2,2.));a=max(a,low*day*.20*exp(-pow((el-.42)*3.2,2.)));
      // 日輪：亮到會被光暈那一趟抓到
      if(moon<.5){float disc=smoothstep(.99905,.99955,mu);c+=dusk*low*day*1.6*pow(toward,160.);a=max(a,low*day*.8*pow(toward,160.));c+=mix(vec3(7.,6.2,5.2),dusk*7.,low)*disc*day;a=max(a,disc);}
      // 月亮：月面的暗斑、外圈的暈和更遠的一層冷光
      float mm=dot(r,luna),near_=max(mm,0.);if(moon>.5){vec3 mx=normalize(cross(vec3(0.,1.,0.),luna)),my=cross(luna,mx);vec2 q=vec2(dot(r,mx),dot(r,my))/.031;float R2=dot(q,q);
        float disc=smoothstep(1.,.90,R2)*step(0.,mm);vec4 sp=texture2D(map,q*.045+vec2(.33,.42));float mare=smoothstep(.2,.9,sin(q.x*2.6+1.3*sin(q.y*2.1))*sin(q.y*2.9+q.x)*.5+.5);vec3 face=vec3(3.4,3.5,3.7)*(.62+.38*mare)*(.72+.28*sqrt(max(0.,1.-R2)));
        float hz=.55*pow(near_,900.)+.26*pow(near_,90.)+.10*pow(near_,12.);c+=vec3(.42,.56,.86)*hz*night;a=max(a,min(1.,hz*1.1)*night);c=mix(c,face,disc*night);a=max(a,disc*night);}
      vec2 uv=vec2(az/6.2831853+.5+drift,(el+.035)/${top.toFixed(3)});vec4 t=vec4(0.);if(uv.y>0.&&uv.y<1.)t=texture2D(map,uv);
      float cover=t.a*smoothstep(-.005,.05,el)*(1.-veil);
      if(cover>.002){vec3 n=vec3(t.rg*2.-1.,0.);n.z=sqrt(max(.02,1.-dot(n.xy,n.xy)));n=normalize(n);
        vec3 X=normalize(vec3(r.z,0.,-r.x)),Y=normalize(cross(r,X));if(Y.y<0.)Y=-Y;vec3 L=vec3(dot(sun,X),max(.16,dot(sun,Y)),-mu);L=normalize(L);
        float lit=clamp(dot(n,L)*.62+.38,0.,1.);lit=mix(lit,lit*lit,.55);float up=.5+.5*n.y,thin=1.-smoothstep(.25,.95,t.b);
        vec3 k=mix(key,dusk*1.15,low*.75);vec3 q=amb*(.62+.66*up)*mix(1.,.95,low)+dusk*low*day*.10+k*lit*.92;
        // 背光的雲：邊緣透光、中間沉下去
        float back=pow(toward,3.);q=mix(q,q*.74,back*(1.-thin)*.6);q+=k*thin*(.30+1.25*pow(toward,7.));if(moon>.5)q+=vec3(.55,.70,1.)*night*(thin*(.015+1.4*pow(near_,8.))+.10*pow(near_,6.)*lit);
        q=mix(q,air*1.05+dusk*low*day*.30*halo,(1.-smoothstep(.02,.24,el))*.62);
        c=mix(c,q,cover);a=max(a,cover*shy);}
      gl_FragColor=vec4(c/max(a,.001)*step(.001,a),a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`}));
  m.renderOrder=order;m.frustumCulled=false;m.name='firmament';scene.add(m);
  return {mesh:m,u,
    // 每格更新一次：sun 朝向太陽或月亮的方向，key、amb、air 是線性顏色
    set({cam,sun,key,amb,air,low=0,night=0,veil=0,moon=false,dt=0}){m.position.copy(cam.position);m.position.y*=.5;u.sun.value.copy(sun).normalize();u.key.value.set(key.r,key.g,key.b);u.amb.value.set(amb.r,amb.g,amb.b);u.air.value.set(air.r,air.g,air.b);u.low.value=low;u.night.value=night;u.veil.value=veil;u.moon.value=+moon;if(moon){const h=Math.hypot(sun.x,sun.z)||1;u.luna.value.set(sun.x/h,.40,sun.z/h).normalize();}u.drift.value=(u.drift.value+dt*.00022)%1;},
    dispose(){m.removeFromParent();m.geometry.dispose();m.material.dispose();map.dispose();}};
}
