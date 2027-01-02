import * as THREE from 'three';
import { masonry, roundHead, tinted } from './architecture.js';
import { ashlar, cutStone, stoneCutter, limewash, shingle, turned, spireShape } from './fabric.js?v=2';

// Frontages are measured along the street. Opposite lots deliberately have
// different rooflines, setbacks, door positions and shop colours.
const plots = [
  { name:'Bell House', x:-22.7, z:-17.3, w:9.5, floors:3, roof:'gable', paint:0xb9d3d0, trim:0x2f6468, tiles:0x3a5a62, turret:-1, door:1 },
  { name:'Golden Sheaf', x:-22, z:-6.6, w:9.2, floors:2, roof:'pair', paint:0xf3cf87, trim:0xa5512b, tiles:0xb4502f, ivy:1, door:-1, awning:'red' },
  { name:'Blue Hart', x:-22.5, z:4.6, w:10, floors:3, roof:'dormers', paint:0xfff2d7, trim:0x385572, door:0, model:'env_tudor_tavern_blue.glb' },
  { name:'Rose Court', x:-22.1, z:15.9, w:9.4, floors:2, roof:'gable', paint:0xefb9a2, trim:0x7f3a46, tiles:0x8f3a38, turret:1, door:0, balcony:true },
  { name:'The Draper', x:22.3, z:-12.5, w:9, floors:2, roof:'gable', paint:0xffedcc, trim:0x704448, door:-1, model:'env_tudor_shop_red.glb' },
  { name:'Starling Inn', x:22.8, z:-2, w:10.4, floors:3, roof:'dormers', paint:0xf4e2c4, trim:0x2b5268, tiles:0x3c5266, turret:1, door:0, balcony:true },
  { name:'Copper Finch', x:22, z:8.4, w:8.6, floors:2, roof:'gable', paint:0xc6d6ad, trim:0x2f6351, tiles:0xa9552f, door:1, awning:'blue' },
  { name:'Weavers Hall', x:22.6, z:18.1, w:8.7, floors:3, roof:'pair', paint:0xf6e7cf, trim:0x8a4330, tiles:0x4d6b52, ivy:1, turret:1, door:-1 }
];

// Shared leaded glass. Derive pane coordinates from the baked house, so
// adjacent rooms can glow independently with the existing time-of-day control.
function makeCasementGlass(glass) {
  glass.color.setHex(0x6a93ad);
  glass.clearcoat = .3;
  glass.roughness = .32;
  glass.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 housePosition;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nhousePosition = (modelMatrix * vec4(position, 1.)).xyz;');
    shader.fragmentShader = 'varying vec3 housePosition;\n' + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>', `
        vec2 pane = vec2(housePosition.x + housePosition.z, housePosition.y);
        vec2 room = floor(vec2(housePosition.z * .06, (housePosition.y - .64) / 2.88));
        float seed = fract(sin(dot(room, vec2(32.21, 11.5))) * 863.12);
        float lit = mix(.045, .95, smoothstep(.26, .85, seed));
        float drape = .83 + .12 * cos(pane.x * 23.) + .05 * sin(pane.x * 43.);
        vec2 grid = vec2(pane.x * 5. + pane.y * 3.25, pane.x * 5. - pane.y * 3.25);
        vec2 lead = abs(fract(grid) - .5) / max(fwidth(grid), vec2(.001));
        float light = mix(.36, 1., smoothstep(.0, .68, min(lead.x, lead.y)));
        light = mix(light, 1., smoothstep(.15, .58, fwidth(grid.x)));
        totalEmissiveRadiance *= lit * drape * light;
        diffuseColor.rgb *= light * drape;
        roughnessFactor = mix(.8, roughnessFactor, light);
      `);
  };
  return glass;
}

// Ivy: a fan of stems, thick at the root and ragged at the top.
const ivyTones = [0x3f6a2a, 0x5b8733, 0x2f5426].map(color => new THREE.MeshStandardMaterial({color, roughness:.8, side:THREE.DoubleSide}));
function ivy(add, x, z, yaw, width, height, seed) {
  const rnd = k => { const v=Math.sin(seed*91.7+k*12.9898)*43758.5453; return v-Math.floor(v); };
  const count = Math.round(width*height*46);
  for(let k=0;k<count;k++) {
    const stem=Math.floor(rnd(k)*7), reach=height*(.45+.55*rnd(stem+500)), t=Math.pow(rnd(k+1e3),1.35);
    const lean=(stem/6-.5)*width, spread=(.42-.24*t)*width*.55;
    const u=lean*(.45+.55*t)+.22*Math.sin(t*9+stem*2)+(rnd(k+2e3)-.5)*spread, y=t*reach, size=.15+.13*rnd(k+3e3);
    const leaf=new THREE.CircleGeometry(size,5);
    leaf.rotateZ(rnd(k+4e3)*6.3).rotateX(-.55+.5*rnd(k+5e3)).rotateY((rnd(k+6e3)-.5)*1.1).translate(u,y+.1,.05+.16*rnd(k+7e3));
    add(ivyTones[Math.floor(rnd(k+8e3)*3)],leaf.rotateY(yaw),x,0,z);
  }
}

function shopName(name, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#' + paint.toString(16).padStart(6,'0');
  ctx.fillRect(0,0,512,112);
  ctx.fillStyle = 'rgba(20,14,12,.34)';
  for(let i=0;i<112;i+=4) ctx.fillRect(0,i,512,1);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#e3bd79';
  ctx.strokeRect(9,9,494,94);
  ctx.strokeRect(15,15,482,82);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 48px Georgia, serif';
  ctx.fillStyle = '#ffe7b3';
  ctx.fillText(name.toUpperCase(),256,59,422);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return new THREE.MeshStandardMaterial({map:tex, roughness:.78});
}

function buildHouse(m, plot, glass) {
  const { w, floors, door, roof, balcony, awning, turret } = plot;
  const { add, box, beam, solid, finish } = masonry();
  const stone = ashlar(0xbfa27c, .82, .42), iron = m.wroughtIronMat, gold = m.brassMat;
  const surround = ashlar(0xe3cda6, 1.4, .7);
  const plaster = limewash(plot.paint);
  const wood = tinted(m.oakWoodMat, 0xa89a80);
  const shutter = limewash(plot.trim);
  const tile = shingle(plot.tiles ?? 0xa4502f);
  const leaves = new THREE.MeshStandardMaterial({ color: 0x45632a, roughness: .86 });
  const flowers = new THREE.MeshStandardMaterial({ color: balcony ? 0xd24d58 : 0xf1ad53, roughness: .7 });
  function windowBox(x,y,z) {
    box(wood,x,y,z,1.52,.21,.34);
    for (const dx of [-.57,.57]) box(iron,x+dx,y,z,.065,.23,.38);
    for (let k=0;k<24;k++) {
      const px = x + (k-11.5)*.058;
      const h = y + .15 + Math.sin(k*2.37+x)*.058 + Math.cos(k*.74+z)*.052;
      const leaf = new THREE.IcosahedronGeometry(.11);
      leaf.scale(.85,1.45,1);
      add(leaves,leaf,px,h,z+.13,k*2.71);
      if (k%3) add(flowers,new THREE.IcosahedronGeometry(.051),px,h+.08,z+.21);
    }
  }
  const ground=3.7, level=2.88, top=ground+floors*level;
  const bay=w/3, front=4.35;
  // Each storey leans out over the one below it.
  const jetty = j => front + .34*j, crownFront = jetty(floors-1);
  box(stone,0,ground/2,0,w,ground,8);
  box(stone,0,.27,0,w+.32,.54,8.32);
  for (let j=0;j<floors;j++) {
    const f=jetty(j), y=ground+j*level;
    box(plaster,0,y+level/2,(f-front)/2,w+.38,level,front+f);
    box(wood,0,y,(f-front)/2,w+.6,.28,front+f+.26);
    for(let i=-6;i<=6;i++) box(wood,i*w/12.6,y-.24,f-.12,.17,.24,.62);
  }
  box(wood,0,top,(crownFront-front)/2,w+.6,.28,front+crownFront+.26);
  for(let i=0;i<=3;i++) {
    const x=(i-1.5)*bay;
    box(wood,x,(ground+top)/2,-front,.21,top-ground,.26);
    for(let j=0;j<floors;j++) box(wood,x,ground+(j+.5)*level,jetty(j),.24,level,.26);
    for(let j=0;j<7;j++) box(stone,x,.27+j*.49,4,.43+(j%2)*.15,.47,.34);
  }
  for (const s of [-1,1]) {
    for (const z of [-4.26,-1.42,1.42,4.26]) box(wood,s*(w/2+.2),(ground+top)/2,z,.16,top-ground,.2);
    for(let j=0;j<floors;j++) {
      for (const z of [-2.84,0,2.84]) {
        const y=ground+1.46+j*level;
        box(wood,s*(w/2+.22),y,z,.16,1.67,1.27);
        box(glass,s*(w/2+.31),y,z,.04,1.44,1.06);
        box(wood,s*(w/2+.35),y,z,.08,1.46,.07);
        box(wood,s*(w/2+.35),y+.23,z,.08,.07,1.14);
      }
    }
  }

  function casement(x,y,z,width,height,open) {
    box(wood,x,y,z,width+.24,height+.22,.21);
    box(glass,x,y,z+.115,width,height,.045);
    for(const dx of [-.25,0,.25]) box(wood,x+width*dx,y,z+.165,dx===0 ? .085 : .036,height,.07);
    for(const dy of [-.21,.2]) box(wood,x,y+height*dy,z+.16,width,.052,.08);
    box(stone,x,y-height/2-.11,z+.08,width+.4,.15,.42);
    box(wood,x,y+height/2+.13,z+.05,width+.36,.12,.34);
    if(open) for(const s of [-1,1]) {
      const sx=x+s*(width/2+.33);
      box(shutter,sx,y,z,.4,height+.08,.14);
      for(const dy of [-.4,.4]) box(iron,sx,y+dy*height,z+.08,.39,.06,.045);
    }
  }

  for(let i=-1;i<=1;i++) {
    const x=bay*i;
    // Carved arches: individual voussoirs, glazed fanlights and oak doors.
    const entry=i===door, radius=entry ? .75 : .95;
    solid(wood,roundHead(radius+.11,1.89),x,.21,4.1,.22);
    solid(entry?shutter:glass,roundHead(radius,1.89),x,.21,4.22,.06);
    for(let j=0;j<13;j++) {
      const a=(j+.5)*Math.PI/13;
      box(surround,x+(radius+.18)*Math.cos(a),2.1+(radius+.18)*Math.sin(a),4.17,
        j===6 ? .4 : .28,(radius+.18)*.224,.35,a);
    }
    for(const s of [-1,1]) box(surround,x+s*(radius+.18),1.15,4.14,.28,1.92,.33);
    box(wood,x,2.1,4.28,radius*2,.1,.14);
    if(entry) {
      box(stone,x,.13,4.41,2.26,.24,.92);
      for(let j=-3;j<=3;j++) box(wood,x+j*.2,1.17,4.26,.016,1.8,.02);
      for(const y of [.55,1.84]) box(iron,x,y,4.29,1.44,.075,.05);
      add(gold,new THREE.TorusGeometry(.09,.023,6,16),x+.45,1.16,4.33);
      for(const s of [-1,1]) {
        const lx=x+s*1.19;
        box(iron,lx,2.61,4.35,.065,.065,.64);
        add(iron,new THREE.ConeGeometry(.24,.24,6),lx,2.5,4.62);
        add(m.warmLanternMat,new THREE.CylinderGeometry(.15,.11,.38,6),lx,2.19,4.62);
        box(iron,lx,1.98,4.62,.28,.06,.28);
      }
    } else {
      box(surround,x,.53,4.23,2.18,.58,.34);
      if(!balcony) windowBox(x,.76,4.53);
      for(let j=-2;j<=2;j++) {
        const height=1.3+Math.sqrt(radius*radius-(.33*j)**2);
        box(wood,x+.33*j,.8+height/2,4.27,.055,height,.08);
      }
      box(wood,x,1.43,4.28,1.95,.05,.07);
    }
    for(let j=0;j<floors;j++) {
      const y=ground+j*level;
      const f=jetty(j);
      casement(x,y+1.49,f+.03,i===0?1.56:1.2,1.53,j===0 || roof==='pair');
      if (i!==0 && j===(balcony ? 1 : 0)) windowBox(x,y+.45,f+.31);
      for(const s of [-1,1]) {
        const edge=x+s*(bay/2-.06);
        beam(wood,edge,y+.95,edge-s*.75,y+.1,f+.025,.145,.15);
        beam(wood,edge,y+level-.9,edge-s*.78,y+level-.08,f+.025,.145,.15);
      }
    }
  }
  for(let i=-5;i<=5;i++) box(wood,i*w/10,3.45,4.26,.17,.29,.78);
  const sx = door*bay;
  const sign = shopName(plot.name,plot.trim);
  box(wood,sx,3.17,4.55,2.57,.57,.11);
  add(sign,new THREE.PlaneGeometry(2.48,.51),sx,3.17,4.61);
  for(const dx of [-1.02,1.02]) box(iron,sx+dx,3.51,4.54,.045,.22,.06);

  if (balcony) {
    const width=w*.76;
    box(wood,0,4.04,4.95,width,.19,1.31);
    for(const y of [4.26,5.01]) box(wood,0,y,5.56,width,.11,.14);
    for(let i=-12;i<=12;i++) box(iron,i*width/24,4.61,5.56,.049,.85,.055);
    for(const s of [-1,1]) {
      box(wood,s*width/2,5.01,4.97,.12,.11,1.3);
      box(wood,s*width/2,4.61,5.56,.15,1.11,.15);
      add(gold,new THREE.SphereGeometry(.12,8,6),s*width/2,5.22,5.56);
      windowBox(s*width*.28,4.89,5.72);
      box(wood,s*width*.38,3.6,4.82,.21,.21,1.61,0,0,-.51);
    }
  }
  if (awning) {
    const cloth=awning==='blue'?m.awningAzureMat:m.awningCrimsonMat;
    const x=-door*bay*.5, width=bay*1.86;
    const sheet=new THREE.PlaneGeometry(width,2,32,8);
    const p=sheet.attributes.position;
    for(let i=0;i<p.count;i++) {
      const t=(1-p.getY(i))/2;
      p.setXYZ(i,p.getX(i),-.68*t-.1*Math.sin(t*Math.PI),1.91*t);
    }
    sheet.computeVertexNormals();
    cloth.side=THREE.DoubleSide;
    add(cloth,sheet,x,3.25,4.08);
    add(cloth,new THREE.PlaneGeometry(width,.24),x,2.45,5.99);
    box(wood,x,2.56,5.95,width+.14,.08,.08);
    for(const s of [-1,1]) box(iron,x+s*width*.47,2.25,5,.06,.06,2,0,0,-.3);
  }

  // Ridge direction, pitch and number of gables change independently.
  function gable(x,y,z,half,rise,depth,turn=0) {
    const shape=new THREE.Shape();
    shape.moveTo(-half,0); shape.lineTo(half,0); shape.lineTo(0,rise); shape.closePath();
    solid(plaster,shape,x,y,z,depth,turn);
    for(const side of [-1,1]) {
      // A steep upper slope and a sprocketed foot that kicks out over the eaves.
      const knee=.24, foot=[half+.62,-.26], bend=[half*(1-knee)+.1,rise*knee+.16], peak=[-.06,rise+.2];
      for(const [a,b] of [[foot,bend],[bend,peak]]) {
        const dx=(a[0]+b[0])/2*side, long=Math.hypot(a[0]-b[0],a[1]-b[1])+.06, tilt=-side*Math.atan2(b[1]-a[1],a[0]-b[0]);
        box(tile,x+dx*Math.cos(turn),y+(a[1]+b[1])/2,z-dx*Math.sin(turn),long,.2,depth+1.1,tilt,turn);
        if(!turn) box(wood,x+dx,y+(a[1]+b[1])/2-.1,z+depth/2+.52,long,.34,.16,tilt);
      }
      if (!turn) {
        beam(wood,x+side*half*.82,y+.08,x,y+rise*.69,z+depth/2+.05,.17,.17);
      }
    }
    box(wood,x,y+rise+.19,z,.22,.23,depth+1,0,turn);
    if(!turn) {
      const face=z+depth/2;
      box(wood,x,y+rise*.48,face,.17,rise,.18);
      box(wood,x,y+rise*.47,face,half*1.1,.15,.19);
      if (rise > 1.5) casement(x,y+rise*.25,face+.13,Math.min(1.15,half*.55),rise*.29,false);
    }
  }
  if (roof==='dormers') {
    gable(0,top,(crownFront-front)/2,(front+crownFront)/2,5.7,w+.34,Math.PI/2);
    for(const i of [-1,0,1]) {
      const z=crownFront-1.1;
      box(plaster,i*bay,top+.98,z,1.7,1.9,2.2);
      gable(i*bay,top+1.9,z,.85,1.5,2.2);
      casement(i*bay,top+1.05,z+1.12,.86,1.05,false);
    }
  } else if (roof==='pair') {
    for(const s of [-1,1]) gable(s*w/4,top,(crownFront-front)/2,w/4+.1,4.3,front+crownFront);
  } else gable(0,top,(crownFront-front)/2,w/2+.19,6.1,front+crownFront);
  if (turret) cornerTurret(turret*(w/2-.1), jetty(0)+.1);
  // Round oriel on a corbel, with a candle-snuffer roof above the ridge line.
  function cornerTurret(x,z) {
    const r=1.45, sides=10, base=ground+.2, height=top+1.5-base;
    add(surround,turned([[.12,-2.1],[.5,-1.6],[.62,-1.2],[1.05,-.7],[1.14,-.35],[r+.12,-.05],[r+.12,.2]],sides),x,base,z);
    add(plaster,turned([[r,0],[r,height]],sides),x,base,z);
    for(let j=0;j<=floors;j++) add(wood,turned([[r,0],[r+.13,.04],[r+.13,.24],[r,.28]],sides),x,Math.min(base+j*level,base+height-.3),z);
    for(let k=0;k<sides;k++) {
      const a=k*2*Math.PI/sides, b=a+Math.PI/sides, flat=r*Math.cos(Math.PI/sides);
      add(wood,new THREE.BoxGeometry(.15,height,.15),x+r*Math.sin(a),base+height/2,z+r*Math.cos(a),0,a);
      for(let j=0;j<floors;j++) {
        const y=base+1.45+j*level;
        add(wood,new THREE.BoxGeometry(.72,1.6,.1),x+flat*Math.sin(b),y,z+flat*Math.cos(b),0,b);
        add(glass,new THREE.BoxGeometry(.56,1.42,.06),x+(flat+.04)*Math.sin(b),y,z+(flat+.04)*Math.cos(b),0,b);
        add(wood,new THREE.BoxGeometry(.05,1.42,.06),x+(flat+.08)*Math.sin(b),y,z+(flat+.08)*Math.cos(b),0,b);
      }
    }
    add(surround,turned([[r,0],[r+.3,.25],[r+.3,.45],[r,.5]],sides),x,base+height-.2,z);
    add(tile,turned(spireShape(r+.28,6.6),sides),x,base+height+.2,z);
    add(gold,new THREE.CylinderGeometry(.03,.07,1.6,6),x,base+height+7.4,z);
    add(gold,new THREE.SphereGeometry(.16,10,8),x,base+height+7.1,z);
  }
  if (plot.ivy) ivy(add,plot.ivy*(w/2-.75),4.2,0,1.9,8.2,w);
  const cx=(door===1?-1:1)*w*.32;
  box(stone,cx,top+3,-1.76,.9,6.2,.96);
  for(const y of [5.7,6.1]) box(stone,cx,top+y,-1.76,1.16,.2,1.2);
  for(const s of [-1,1]) add(tile,new THREE.CylinderGeometry(.14,.17,.48,10),cx+s*.2,top+6.4,-1.76);
  const house = finish(plot.name);
  house.userData.disposePrivate = () => {
    house.traverse(o => { if (o.isMesh) o.geometry?.dispose(); });
    sign.map?.dispose();
    for (const mat of [stone, surround, plaster, wood, shutter, tile, leaves, flowers, sign]) mat.dispose();
  };
  return house;
}

export function buildMarketStreet(m,scene,colliders,loadModel) {
  const glass = makeCasementGlass(m.windowGlassMat), houses = [];
  for(const plot of plots) {
    const { x,z,w,model }=plot;
    const house=buildHouse(m,plot,glass);
    house.position.set(x,0,z);
    house.rotation.y=-Math.sign(x)*Math.PI/2;
    scene.add(house);
    houses.push(house);
    // 給鏡頭用：top 是樓高，eaves 是雨棚和二樓各從哪個高度起往街道（out）與兩側（side）突出多少，lamps 是門兩側的壁燈。
    const lampAt = s => ({x:x-Math.sign(x)*4.62,z:z+Math.sign(x)*(w/3*plot.door+s*1.19)});
    const footprint = {x,z,halfX:4.25,halfZ:w/2,top:10,soft:true,lamps:[lampAt(-1),lampAt(1)],eaves:[{from:2.35,out:1.6,side:0},{from:3.4,out:1.6,side:.6}]};
    colliders.push(footprint);
    // Only one of each sculpted landmark. A failed request leaves its own lot intact.
    if(model) loadModel(model,{targetWidth:w,sinkY:.01,preset:'stone'}).then(res=>{
      if(!res) return;
      res.group.position.copy(house.position);
      res.group.position.y=.105;
      res.group.rotation.copy(house.rotation);
      footprint.halfX=res.depth/2;
      // Bring the sculpted houses into the warmer light of their neighbours.
      const done=new Set();
      res.group.traverse(({material})=>{
        if(material?.color && !done.has(material)) { done.add(material); material.color.multiply(new THREE.Color(1.5,1.34,1.1)); }
      });
      scene.remove(house);
      house.userData.disposePrivate?.();
      scene.add(res.group);
    });
  }

  // Return walls carry the southern gatehouse into the town. The outer walk
  // closes the sightline to the flat terrain at the end of each alley.
  const {add,box,finish}=masonry();
  const cut = stoneCutter(1), merlon = cutStone(0xb49977), coping = cutStone(0xd8be95);
  const wall=ashlar(0xbd9f78,1.5,.64), cap=ashlar(0xe0c79c,1.8,.8), footing=ashlar(0x94805f,1.4,.7), tiles=shingle(0xa34a2c,.44,.46);
  const red=new THREE.MeshStandardMaterial({color:0x9c1f2b,roughness:.85});
  for(const s of [-1,1]) {
    // Festoon tie rods reach from the upper storeys to the four cable joints.
    for(const z of [-14,-4,9.5,17]) {
      box(m.wroughtIronMat,s*17.9,7.6,z,2.95,.065,.065);
      box(m.wroughtIronMat,s*17.9,7.25,z,2.95,.065,.065,-s*.25);
    }
    for(const [x,z,w,d] of [[30,1,1,51],[20.5,26,20,1.5]]) {
      const along=w>d, long=Math.max(w,d), thick=Math.min(w,d), H=8.4;
      // Work along the wall: u runs down its length, v stands off its face.
      const put=(mat,u,y,v,lu,h,lv)=>box(mat,s*(along?x-w/2+u:x)+(along?0:v),y,along?z+v:z-d/2+u,along?lu:lv,h,along?lv:lu);
      put(wall,long/2,H/2,0,long,H,thick);
      put(footing,long/2,.7,0,long,1.4,thick+.5);
      put(cap,long/2,1.5,0,long,.22,thick+.66);
      put(cap,long/2,H-.95,0,long,.24,thick+.3);
      put(cap,long/2,H+.12,0,long,.3,thick+1.1);
      for(let u=.55;u<long;u+=1.1) put(footing,u,H-.42,0,.4,.78,thick+.95);
      for(let u=.9;u<long;u+=1.9) for(const v of [-1,1]) {
        const offset = v*(thick/2+.32), rise = .065*Math.sin(u*13+s+v);
        const cx = s*(along?x-w/2+u:x)+(along?0:offset);
        const cz = along?z+offset:z-d/2+u;
        const yaw = (along?0:Math.PI/2) + .045*Math.sin(17*u+v);
        add(merlon,cut(1.1,1.19+rise,.45),cx,H+.79+rise/2,cz,0,yaw);
        add(coping,cut(1.26,.22,.61),cx,H+1.42+rise,cz,.035*Math.cos(u),yaw);
      }
      for(let u=3.2;u<long;u+=6.4) for(const v of [-1,1]) {
        put(wall,u,3.1,v*(thick/2+.3),1.1,6.2,.8);
        put(cap,u,6.25,v*(thick/2+.3),1.3,.26,1);
        // Shallow arched recess between the piers.
        if(u+3.2<long) {
          const px=s*(along?x-w/2+u+3.2:x)+(along?0:v*(thick/2+.02)), pz=along?z+v*(thick/2+.02):z-d/2+u+3.2;
          const yaw=along?(v>0?0:Math.PI):v*Math.PI/2;
          const niche=new THREE.ExtrudeGeometry(roundHead(1.5,2.6),{depth:.06,bevelEnabled:false});
          add(footing,niche.rotateY(yaw),px,1.7,pz);
        }
      }
      colliders.push({x:s*x,z,halfX:w/2,halfZ:d/2,top:H+1.5});
    }
    for(const [ix,iz,yaw,iw,ih] of [[15.4,25.2,Math.PI,3.4,6.4],[13.8,26.8,0,4,7.4],[23.5,26.8,0,5,6.2]]) ivy(add,s*ix,iz,yaw,iw,ih,s*ix+iz);
    // Town colours beside the gate.
    for(const [iz,out] of [[25.05,-1],[26.95,1]]) {
      const bx=s*11.6;
      box(m.wroughtIronMat,bx,7.35,iz,2,.09,.12);
      box(red,bx,5.35,iz,1.5,3.9,.05);
      add(red,new THREE.CylinderGeometry(.75,.75,.05,4,1).rotateX(Math.PI/2),bx,3.4,iz);
      for(const e of [-1,1]) box(m.brassMat,bx+e*.68,5.35,iz+out*.03,.07,3.9,.05);
      add(m.brassMat,new THREE.TorusGeometry(.42,.055,6,4),bx,5.6,iz+out*.05);
      add(m.brassMat,new THREE.TorusGeometry(.2,.04,6,20),bx,5.6,iz+out*.05);
    }
    // Drum towers hold the corners and the middle of each wall.
    for(const [tx,tz] of [[30,26],[30,-24.5],[30,1]]) {
      const r=3.1, H=13.2, x=s*tx, sides=12;
      add(footing,turned([[r*1.22,0],[r*1.16,1.6],[r*1.02,2.6]],sides),x,0,tz);
      add(wall,turned([[r,0],[r*.97,H]],sides),x,0,tz);
      for(const y of [2.6,8.3]) add(cap,turned([[r,0],[r+.2,.1],[r+.2,.3],[r,.4]],sides),x,y,tz);
      add(cap,turned([[r,0],[r+.55,.8],[r+.55,1.2],[r,1.3]],sides),x,H-.9,tz);
      add(wall,turned([[r+.35,0],[r+.35,2.1]],sides),x,H+.3,tz);
      add(cap,turned([[r+.35,0],[r+.55,.1],[r+.55,.3]],sides),x,H+2.3,tz);
      for(let k=0;k<sides;k++) {
        const a=(k+.5)*2*Math.PI/sides, f=(r+.35)*Math.cos(Math.PI/sides);
        add(footing,new THREE.BoxGeometry(.4,.9,.7),x+(r+.2)*Math.sin(a),H-1.1,tz+(r+.2)*Math.cos(a),0,a);
        add(m.windowGlassMat,new THREE.BoxGeometry(.62,1.1,.06),x+(f+.02)*Math.sin(a),H+1.35,tz+(f+.02)*Math.cos(a),0,a);
        if(k%3===0) add(m.wroughtIronMat,new THREE.BoxGeometry(.3,1.9,.1),x+r*.96*Math.sin(a),6,tz+r*.96*Math.cos(a),0,a);
      }
      add(tiles,turned(spireShape(r+.6,8.4),sides),x,H+2.5,tz);
      add(m.brassMat,new THREE.CylinderGeometry(.04,.1,2.4,6),x,H+11.8,tz);
      add(m.brassMat,new THREE.SphereGeometry(.24,10,8),x,H+11.2,tz);
      colliders.push({x,z:tz,r:r+.5,top:H});
    }
    box(ashlar(0xa89c86,1.1,1.1),s*22.6,.04,1,13.5,.13,45);
    for(let i=-11;i<=10;i++) box(m.limestoneMat,s*15.86,.105,2*i+1,.35,.185,1.97);
  }
  scene.add(finish('Curtain walls and footways'));
  return houses;
}
