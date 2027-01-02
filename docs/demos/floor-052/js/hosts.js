// 掌櫃的工藝、日夜提示與五種差事。進度仍用原本的委託鍵。
export const workshops=[
 ['篩新穀','先把篩子左右搖，空殼就會浮起來。','夜裡吸了露水，穀子得多篩兩遍。','新繩要經得起穀倉的潮氣。','第一批麥袋上的印，和舊址刻的一樣嗎？','請讓西哨知道，糧食已經入庫。','有東西從糧堆底下咬破了麻袋。','那兩箱穀子還留著金色封條。'],
 ['試風帆','看小帆轉得多快，趁順風補好大帆吧。','入夜風向倒轉，帆軸的響聲就不同了。','西翼裂了，得趕在起風前補帆。','請把老磨坊的翼紋拓給我。','風轉東了，得通知西哨收繩。','有野獸在帆軸下築巢。','有兩只貨箱讓風捲下了坡。'],
 ['校輪轂','盯著輪緣那道白漆，就能看出哪裡歪了。','晚班車快到了，得把偏斜的輪子校好。','車釘全磨平了，得打一批新的。','赤轍界碑能證明車隊走過這裡。','去西哨傳個話，車隊改走支路了。','車尾有野獸沿轍追來。','車隊散了，找找封蠟完整的貨。'],
 ['翻烤麥餅','餅面鼓起來就翻，慢了會焦。','夜班的餅要烤脆一點，才耐放。','砌灶還缺兩份料，窯火快熄了。','師父在灰窯留了手印，我想把它拓下來。','西哨也有一份餅，替我送張請帖吧。','火光把獸群引到了窯邊。','煤車掉了兩箱，明早得靠它們生火。'],
 ['試響銅鐘','鐘擺朝哪邊偏，就知道風從哪邊來。','夜路看不清旗，全靠鐘聲認方向。','落石砸斷了護欄，幫我湊齊修料。','隘口石碑缺了一角，趁字還在拓下來。','西邊家裡還不知道我平安。','碎石縫裡藏著兩頭野獸。','山崩後還有兩只貨箱沒點到。'],
 ['引螢入燈','別追牠們，把燈罩轉到背風面。','看，螢群正繞著燈芯排成一圈。','燈架少了兩份料，天黑前得修好。','林中那道界記，能帶迷路的人回來。','西哨今晚換班，名單在信裡。','林道的螢群被野獸嚇散了。','失燈的旅客把箱子落在林邊。'],
 ['試吊礦斗','慢慢收鏈，別讓礦斗撞上井壁。','夜班下井前，要試一次空斗。','銅斗邊緣裂了，補鑄需要材料。','井壁舊礦號得拓回來核對。','把停工令送去西哨，別再派人下井。','礦道口有兩頭野獸守著。','礦工的兩只包裹還沒領回來。'],
 ['校準雙秤','兩端都停穩了，這一斗才算數。','入夜再稱一次，免得露水也算進糧重。','高台運糧要多備一根纜繩。','請把舊址的銘文拓回高台。','開倉的時辰定了，通知西哨吧。','要送糧出城，先把車道清乾淨。','第二批種子還差兩只箱子。']
];
export function welcome(m,d,night,dt){
 if(d>7)m.met=false;
 if(d>4.8||m.met||dt<=0)return;
 m.met=true;
 return night?'yes':m.n%3===0?'wave':'yes'
}
// 遠處只降低骨架更新頻率，路線、互動與碰撞仍逐幀更新。
export function poseTime(m,d,dt,low){
 m.elapsed=(m.elapsed||0)+dt;
 if(d>=16&&m.elapsed<(low?1/24:1/30)-1e-7)return 0;
 const step=m.elapsed;m.elapsed=0;return step
}

// 借用既有可略過的過場流程。只改展示鏡頭，玩家與同伴留在原位。
export function showCraft(g,host){
 const C=g.camera,H=g.p.h.root,A=g.ally.h.root;
 const player=H.visible,ally=A.visible,fov=C.fov,position=C.position.clone(),rotation=C.quaternion.clone();
 const still=g.ui.set.brief||matchMedia('(prefers-reduced-motion: reduce)').matches;
 document.body.classList.add('craftView');H.visible=A.visible=false;g.ui.hud(false);g.mode='cut';
 host.play('give',.86);
 g.cut={t:0,d:4,skip:false,craft:true,f(t){
  if(this.skip){this.t=this.d;return}
  const u=still?.5:.5-.5*Math.cos(Math.PI*t/4);
  C.fov=43;C.updateProjectionMatrix();
  C.position.set(-6.48+u*.57,1.78+.19*u,146.85+Math.max(2.64,2.14/C.aspect));
  C.lookAt(-6.39,1.19,146.53);
 },end(){
  document.body.classList.remove('craftView');H.visible=player;A.visible=ally;C.position.copy(position);C.quaternion.copy(rotation);
  C.fov=fov;C.updateProjectionMatrix();g.ui.hud(true);g.mode='play';g.camSnap=true
 }}
}

// 遠景兩次骨架更新間累計行走距離，改變速度時仍讓步幅跟上腳下移動。
export function strideTime(m,d,dt,low,speed){
 m.walked=(m.walked||0)+speed*dt;
 const elapsed=poseTime(m,d,dt,low);
 if(elapsed){m.strideSpeed=m.walked/elapsed;m.walked=0}
 return elapsed
}
