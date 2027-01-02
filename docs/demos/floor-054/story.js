// MIT · ai_assisted: true · human_reviewed: true · One Step Back. Town errands and the raid can proceed in either order.
import {LAKE_TURN,BLUFF} from './lake-landmarks.js';
import {hamper,net,pegs} from './linen-rail.js';
import {createActor} from './actors.js';
import {yielded,createFootwork,laneBlocked,crossing,PASS_TIME} from './rescue.js';
import {galleryRelay} from './relay.js';
import {team} from './team.js';
import {L} from './hud.js';
import {showDrawing} from './sketch.js';
import {seeingWindow} from './moonlight.js';
export function story(g,journal,ui,sfx,save,visit,attend){
  const {has}=journal;
  const party=team(journal,ui,save,attend);
  const shuo=()=>L('朔姨','Shuo'),hemo=()=>L('禾沫','Hemo'),bai=()=>L('柏岑','Baicen');
  const inn=()=>L('餘溫旅店','Afterglow Inn');
  const ticket=()=>L('支線　／　兩個人的一件','SIDE QUEST   /   ONE COAT, TWO SHIFTS');
  const tested=()=>has('short')&&has('long');
  const state=()=>g.site.machines;
  let relay,rehearsal,origin,steps,rails,runner,t=0,retreat;
  // Retry eligibility belongs to rehearsal. The interrupted actor may still
  // be turning back when the next attempt starts.
  function stepAside(dt){
    const u=Math.min(1,t/.68),k=u*u*(3-2*u),q=runner.root;
    q.position.x=retreat.x+(retreat.side*1.48-retreat.x)*k;
    q.position.z=retreat.z+(origin.z+.17-retreat.z)*k;
    q.rotation.y=Math.PI-retreat.side*(Math.sin(u*Math.PI)*.87+k*.44);
    runner.update(t,dt,{speed:Math.sin(u*Math.PI)*.72,attack:.23*Math.max(0,1-u*1.4),sheathed:u>.75});
    // Keep the blocked lane on the floor through the recoil. The arrows
    // still point to valid exit positions if the player turns the camera.
    if(t>=1.35||Math.hypot(g.p.x-origin.x,g.p.z-origin.z)>5){
      rails.hide();steps.hide();
    }
    if(u===1&&Math.hypot(g.p.x-origin.x,g.p.z-origin.z)>7){
      q.visible=false;retreat=null;g.archReview?.clear();
    }
  }
  let looking=0;
  const reveal=()=>L('水裡有兩輪月亮。白尾巴掠過的時候，一輪碎成了光點，另一輪還掛在舞廳的窗裡。','Two moons rest on the water. The calf breaks one into stars. The other still hangs in the ballroom window.');
  function sketch(){
    const done=has('moons'),took=has('sketch');
    const heading=L('哪一輪會碎？','Which Moon Breaks?');
    const title=done?L('棧橋上的小腳印','Little prints on the pier'):L('孩子的畫','A child’s drawing');
    const note=has('glint')?L('魚竿的銅環裡有花紋。再到釣台，按 C 往身後看。','There was a pattern in the brass guide. Press C at the pier to look back.'):
      L('星降湖的釣台上有一根空鉤。','An empty hook waits on the pier at Starfall Lake.');
    ui.say(title,done?reveal()+L('\n孩子把腳印添在棧橋上，腳尖朝著我們。','\nThe child added two little shoes on the pier. Their toes point our way.'):
      L('「今晚怎麼有兩個月亮？」','“Why are there two moons tonight?”')+(took?'\n'+note:''),
      done||took?[[L('收好畫','Put the picture away')]]:[
        [L('到釣台找找看','Investigate at the pier'),()=>save('sketch',{},()=>ui.note(note,4))],
        [L('先放回原處','Leave it for now')]],
      L('探索　／　','DISCOVERY   /   ')+heading);
    showDrawing(done);
  }
  function reset(){
    looking=0;g.archReview?.clear();
    if(g.zone==='outside'){
      const gate=state().frames[0];retreat=null;
      gate.reset(!has('sample'));
      rehearsal=has('sample')?'done':'meet';
      steps??=createFootwork(g.site.group);
      rails??=crossing(g.site.group);rails.hide();
      steps.hide();
      if(runner)runner.root.visible=false;
    }
    if(g.zone==='tower'){
      state().frames[0].reset(!journal.world.lift);
      state().frames[1].reset(!!journal.world.brake);
      state().openBypass(!!journal.world.bypass,true);
      relay??=galleryRelay(g,has,ui,sfx,done=>{
        const left=state().frames[1];
        return left.start(true,()=>{
          sfx.play('seat');
          save(null,{brake:true,bypass:true},()=>{
            state().openBypass(true);done();
            ui.note(L('花壇沉下了，從右邊直走！','The flower bed sank. Take the right aisle!'),3);
          });
        });
      });
      relay.reset(!!journal.world.brake);
    }
  }
  function practise(){
    if(!party.decided())return ui.note(L('先到北門與小雨會合','Meet Rain at the gate first'));
    if(rehearsal!=='meet')return;
    retreat=null;origin={x:g.p.x,z:g.p.z};
    g.archReview?.begin(origin,has('teach')?'oak':'rain');
    steps.show(origin.x,origin.z,true);
    if(!runner){
      runner=createActor(has('teach')?'oak':'partner');
      g.site.group.add(runner.root);
    }
    runner.root.position.set(origin.x,0,origin.z+1.86);
    runner.root.rotation.y=Math.PI;
    runner.root.visible=true;
    rehearsal='draw';t=0;sfx.play('call');rails.show(origin.z+1.86);
    ui.note(L('斜退讓位，青箭頭向內再回身','Step back diagonally. Return on inward arrows.'),2.3);
  }
  function update(dt){
    if(state().frames.some(f=>f.waiting))ui.note(L('門下有人，退開才能降下金扉','Step clear of the gate'),.4);
    if(g.zone==='tower')relay?.update(dt);
    if(g.zone==='lake'){
      const found=has('glint')&&!has('moons')&&!g.vista&&seeingWindow(g.p,g.yaw,g.pitch);
      looking=found?looking+dt:0;
      // C centres the window. Turning manually through it works as well.
      if(looking>=.24){looking=0;save('moons',{},sketch)}
    }
    if(g.zone!=='outside'||!runner?.root.visible)return;
    t+=dt;
    if(retreat)return stepAside(dt);
    if(rehearsal==='draw'&&yielded(origin,g.p)){
      g.archReview?.yielded(g.p,t);
      steps.hide();rails.through(0);rehearsal='dash';t=0;
    }
    const loc=runner.root.position;
    if(rehearsal==='dash'){
      if(laneBlocked(g.p)){
        g.archReview?.blocked(g.p,loc,t);   // before t and the actor are reset
        rehearsal='meet';rails.brake();steps.show(origin.x,origin.z,true);t=0;
        retreat={x:loc.x,z:loc.z,side:g.p.x>=0?-1:1};
        stepAside(0);
        ui.note(L('擋住劍路了。回門前按 F，再沿青色箭頭斜退。','Blocked. Press F at the gate, then step back along either arrow.'),3);
        return;
      }
      const u=Math.min(1,t/PASS_TIME);rails.through(u);
      loc.z=origin.z+1.86+(-47.08-origin.z-1.86)*u*u*(3-2*u);
      if(u>=1){rehearsal='cut';t=0;rails.clear()}
    }
    runner.update(t,dt,{speed:rehearsal==='dash'||rehearsal==='done'?1:0,
      attack:rehearsal==='cut'||rehearsal==='open'?Math.min(1,.42+t):rehearsal==='done'?0:
        rehearsal==='dash'?.23+.19*t/PASS_TIME:.23,
      heavy:true});
    if(rehearsal==='cut'){
      rehearsal='open';sfx.play('parry');ui.note(L('門扣彈開了，現在回身！','The latch has sprung. Step back in!'),1.6);
      crank(state().frames[0],false,()=>save('sample',{scene:'field',checkpoint:'rail'},()=>{
        rehearsal='done';ui.note(L('花冠門開了。沿山脊向北！','Gate open. Follow the ridge north!'));
      }));
    }
    if(t>.83&&(rehearsal==='open'||rehearsal==='done'))rails.hide();
    if(rehearsal==='done'){
      loc.z-=5*dt;
      if(loc.z<-62)runner.root.visible=false;
    }
  }
  function talkShuo(){
    if(!has('lining')||has('pocket'))return coat();
    if(journal.coatComplete||has('receipt')&&!tested())return pocket();
    ui.say(shuo(),L('「你有兩件事。先辦哪件？」','“Two errands. Which one first?”'),
      [[L('交口袋樣片','Deliver the sample'),pocket],[L('談十七號長衣','Discuss coat 17'),coat]],L('支線　／　花冠鋪','SIDE QUESTS   /   COUNTER'));
  }
  function pocket(){
    return ui.say(shuo(),L('她戴著手套，沿著外翻的縫摸到木片。「明天要是有人問，你就說我少收了四個。工錢照付。」','She finds the token along the exposed seam. “If anyone asks, I was four pockets short. I’ll pay in full.”'),[[L('分開找零與樣片','Separate change from samples'),()=>save('pocket',{},()=>ui.note('+180 Col'))]]);
  }
  function coat(){
    if(!has('receipt'))return ui.say(shuo(),L('朔姨把兩張半票拼在一起。十七號。\n「一半該留在我這兒。去年冬天，我把兩半都給出去了。」\n今天來還長衣的有兩個人。他們搶著付同一顆鈕扣的賠款。',
      'Shuo fits two half tickets together. No. 17. “I should have kept one half. Last winter I gave away both.”\nTwo people have come to return a single coat. Both insist on paying for the same lost button.'),
      [[L('替兩班試衣','Fit the coat'),()=>save('receipt',{phase:'morning'},()=>ui.note(L('支線 · 禾沫、柏岑都要試穿','Side quest · Fit Hemo and Baicen')))],
       [L('改天再來','Maybe later')]],ticket());
    if(tested()&&!journal.coatComplete)return ui.say(L('交班桌 · 傍晚','The evening handover'),
      L('朔姨翻出鈕扣。「我剪的。你倆扣的根本是不同的眼。」','Shuo finds the button. “I cut it off. You use different holes.”')+
      (has('cleared')?L('「明晚你們去跳舞，我在花攤等交班。」',' “Go dance tomorrow. I’ll watch the stall.”'):
        L('「晚一刻點燈，我替你們看花攤。」',' “Light the lamps a little later. I’ll watch the flowers.”'))+
      L('\n柏岑「妳怎麼知道我有來接班？」\n禾沫「我留半塊餅。下一趟要是還在，我就去敲你的門。」\n兩人看完班表，點了頭。',
        '\n“How did you know I made it in?”\nHemo “I leave half a biscuit. If it’s still there, I knock on your door.”\nThey read the schedules and nod.'),
      [[L('輪穿 · 守燈小徑','Share · Shortcut'),input=>decide(true,input)],[L('剪兩領 · 旅店折價','Split · Cheaper inn'),input=>decide(false,input)]],ticket(),false,{propose:true});
    ui.say(shuo(),journal.coatComplete?(has('shared')?L('「今天留了一整塊餅，兩個人各掰走一半。」','“One biscuit in the coat. Half for each of them.”'):L('「兩個人並排吃飯。多出來的衣架，我往中間挪了一格。」','“Two capes, side by side. I moved the spare hanger to the middle.”')):L('「桂花攤找禾沫，掛燈亭找柏岑。對過袖口，傍晚再回來。」','“Hemo works the flower stall. Baicen works the high one. Check both cuffs and come back at dusk.”'));
  }
  function decide(share,confirm){
    ui.say(shuo(),share?L('兩班輪穿，過了花冠門可走守燈小徑。房價仍是 2,400 Col。有人請假，另一人就得親手送衣。','Share the coat to use the lamplighters’ path after opening the arch. Rooms stay at 2,400 Col.'):
      L('兩人一起照料桂花攤，放棄守燈小徑。旅店收了兩人的花茶，每晚只收 2,100 Col。','Both tend the flowers. The path stays closed, but the inn offers rooms for 2,100 Col in exchange for tea.'),
      [[L('確定交票','Confirm'),()=>save(share?'shared':'split',{phase:'evening'},()=>ui.say(L('兩個人的一件','One Coat, Two Shifts'),
        (share?L('柏岑把一塊完整的餅塞進長衣，禾沫從另一頭掰走半塊。\n取得守燈小徑通行證　＋850 Col','Baicen slips a biscuit into the coat. Hemo breaks off half from the other side.\nShortcut pass   +850 Col'):
        L('兩件短披肩在風中鼓起。兩人第一次並肩站在花冠鋪外吃餅。\n餘溫旅店每晚 2,100 Col　＋850 Col','Two capes billow in the wind. They eat side by side for the first time.\nRooms 2,100 Col   +850 Col')),[],'SIDE QUEST   /   COMPLETE'))],
        [L('擱下剪刀','Put down the shears')]],L('只能選一次','A permanent decision'),false,{confirm});
  }
  function handOverLatch(){
    return ui.say(hemo(),L('「娘不想拿床單把窗塞死？好，我留一掌寬。你聽，平常這時候……」','“Mother wants the window open? I’ll leave it a palm wide. Listen. Every evening around this time…”'),
      [[L('等到傍晚，交還木栓','Wait until dusk and hand it over'),()=>save('sheet',{},()=>{
        ui.note('+160 Col');g.south?.('outside');
      })]],L('南窗 · 傍晚','South window · Dusk'));
  }
  function listen(){
    const open=has('sheet');
    ui.say(L('南窗','South window'),open?
      L('隔著一掌寬的風，傳來一聲「收工了」。','Through a hand-wide gap you hear “I’m off work!”'):
      L('木框在響。街上的歌聲隔了一層。','The frame rattles. The street songs fade.'),
      open?[[L('離開','Leave')],[L('再聽一次','Listen again'),listen]]:[],inn());
    if(open)g.south?.('inn');
  }
  function fit(low){
    if(!low||!has('folded')||has('sheet'))return tryCoat(low);
    if(!has('receipt')||has('short'))return handOverLatch();
    ui.say(hemo(),L('「我娘讓你帶了什麼來？還是來找我試衣？」','“Did Mother send you? Or is this about the coat?”'),
      [[L('交還木栓','Return the latch'),handOverLatch],[L('桂花攤試袖','Fit the cuff'),()=>tryCoat(true)]],L('支線　／　桂花攤','SIDE QUESTS   /   FLOWERS'));
  }
  function tryCoat(low){
    const key=low?'short':'long',name=low?hemo():bai();
    if(!has('receipt')||has(key))return ui.say(name,low?L('「站在掛燈亭頂喝湯，湯裡就多了一朵雲。」','“Up on the lantern stand my soup comes with a cloud.”'):L('「左邊口袋裡的餅？給早班的。」','“The biscuit in the left pocket? For the morning shift.”'),
      low?[[L('繼續','Continue')],[L('看看桂花攤','Browse stall'),()=>g.pastime('market')]]:[]);
    function test(correct){
      if(!correct)return ui.say(name,low?L('才一摺就壓著拇指了。還有一道桂花染痕。','Her thumb is trapped. There is another pollen line.'):L('「等等，油會沾到裡襯。讓它垂下來。」','“Wait. The oil will stain the lining. Let it hang.”'),[[L('再試一次','Try again'),()=>fit(low)]]);
      const both=has(low?'long':'short');
      ui.say(name,(low?L('兩道桂花染痕都對上了。禾沫伸手解下花籃，袖筒裡滾出半塊餅。','Both pollen stains line up. As Hemo lifts the basket, half a biscuit tumbles from her cuff.'):L('柏岑右肩的油印正貼著把手。「她怕我遲到，每早都留半塊餅。她咬過的地方，可不能沾油。」','The oil mark fits the handle. “She leaves me half a biscuit each morning. Keep the spot she bites clean.”'))+
        (both?L('\n兩張票的孔都磨成橢圓。去年兩人輪穿一冬，直到今天才碰面。','\nBoth ticket holes are worn oval. They shared this coat all winter.'):''),
        [[both?L('放進花冠鋪回籃','Return the coat'):L('摺好收衣','Pack the coat'),()=>save(key,{phase:low?'morning':'afternoon'},()=>ui.note(both?L('支線 · 回花冠鋪交票','Side quest · Return to Shuo'):L('驗衣 1 / 2','Fittings 1 / 2')))]],ticket());
    }
    ui.say(name,low?L('禾沫伸手搆栓子，袖口滑過掌心，她只好用牙咬住。橫檔邊有兩道淺淺的桂花染痕。','Hemo bites the loose cuff to reach the latch. Two pale pollen marks line the crosspiece.'):L('柏岑伸手握住掛燈亭提把，長衣背後有塊黑油印。要讓右肩磨痕碰到提把，袖子該怎麼放？','Baicen reaches up. The right shoulder has an oil mark. How should the sleeve hang to line up with the handle?'),
      [[low?L('向外反摺兩道','Fold outward twice'):L('放下兩摺','Let out both folds'),()=>test(true)],
       [low?L('只摺一次','Fold once'):L('往內捲','Roll inward'),()=>test(false)]],
      low?L('等到早班 · 桂花攤','Morning · Flowers'):L('等到午後 · 掛燈亭','Afternoon · Lanterns'));
  }
  function crank(f,value,done){
    if(f.start(value,()=>{sfx.play('seat');done?.()}))sfx.play('wheel');
  }
  function gateLabel(f){
    if(f.waiting)return L('先離開門下','Clear the threshold');
    if(f.busy)return L('金扉移動中','Gate moving');
    return f.wet?L('抬起三尖金冠','Lift the crown'):L('降下左門，升起右門','Lower left, raise right');
  }
  function points(){
    const pts=[];
    function add(id,x,z,tag,prompt,use,range=3.4,y=2.2,style,rangeTag){
      const distance=Math.hypot(x-g.p.x,z-g.p.z);
      y+=g.site?.site?.height?.(x,z)??0;
      pts.push({id,x,z,tag,prompt,use,range,y,style,distance,rangeTag,available:!!use});
    }
    if(g.zone==='lake'){
      add('toPlaza',0,19.5,L('宮苑石階','Garden steps'),L('回到花冠鋪旁','Back to the plaza'),()=>visit('outside','pier'),2.5);
      add('toGate',0,-22.5,L('斷拱','Broken arch'),L('穿過斷拱，到北門','Take the arch to the gate'),()=>visit('outside','north'),2.9);
      if(g.vista>0)return pts;
      add('line',9,1,L('釣台','Pier'),L('觀鯨或下竿','Whale watching or fishing'),()=>{
        const after=!!journal.world.firstDance;
        ui.say(L('一根空鉤','An empty hook'),has('moons')?reveal():after?
          L('魚沒咬鉤，銅環裡卻多了一輪小小的月亮。','No bite. A tiny moon has caught in the brass guide.'):
          L('魚線下方先亮起一道白尾。抬頭一看，鯨還藏在雲後。','A white tail glimmers beneath the line. You look up. The whale is still hidden in the clouds.'),
          [[L('沿著倒影望去','Look out over the water'),()=>{g.yaw=-Math.PI/2;g.pitch=.14;g.vista=7}],[L('下竿釣魚','Go fishing'),g.cast],[L('放下釣線','Lower the line')]]);
        g.site.site.observe?.();
      },2.46,1.8,'door',12);
      return pts;
    }
    if(g.zone==='shop'||g.zone==='inn'){
      const shop=g.zone==='shop',danced=!!journal.world.firstDance;
      add('street',0,5.55,'',L('走回月桂城','Return to Laurel City'),()=>visit('outside',g.zone),1.83);
      if(shop){
        add('florist',.84,-2.8,shuo(),L('問朔姨花冠的事','Ask Shuo about the crown'),()=>{
          ui.say(shuo(),has('moons')?L('「那孩子剛才又來了。她指著畫裡的小腳印，說旁邊那雙鞋是你的。」','“The girl came back. She pointed at the footprints and said the big pair was yours.”'):
            danced?L('「舞散了，有人回來補花。你看，原來那一半她捨不得拆，新的葉子都編在另一邊。」','“Someone came back for flowers. See how she left the first half intact? All the new leaves are on the other side.”'):
            L('「北門那孩子訂了一半花冠。我問另一半的花色，她說得等舞伴來挑。」','“The girl at the north gate ordered half a crown. She said the other half was her partner’s choice.”'),
            [[L('看看委託','Ask about errands'),talkShuo],[L('編織或試戴花冠','Make or try on a crown'),()=>g.pastime('shop')],[L('再逛逛','Look around')]]);
        },3.4);
        add('wreath',-2.9,-1.15,L('半張取票','Claim ticket'),L('細看編花檯','Inspect the workbench'),()=>{
          g.workbench=true;
          ui.say(L('取票背面','Back of the ticket'),danced?L('原來折起來的地方，兩個名字之間畫了一對相反的腳印。','Under the fold, two footprints turn away from each other between two names.'):
            L('紙上寫著「右手要留給劍」。半圈新葉的結，全打在左邊。','“Keep the sword hand free.” Every knot on the half crown sits on the left.'),
            danced?[[L('翻看票旁的畫','Study the drawing beside it'),sketch],[L('收好取票','Put the ticket away')]]:[]);
        },2.42,1.6,'door',4);
      }else{
        const cost=has('split')?2100:2400;
        add('rest',.84,-2.8,L('掌櫃','Innkeeper'),L('詢問房價','Ask for a room'),()=>{
          ui.say(inn(),L('住宿一晚 ','One night ')+cost+' Col　／　'+journal.col+' Col'+(has('sheet')?L('　南窗留了一掌寬。','   The south window is open.'):''),
            [[L('住宿回復生命與體力','Stay and recover'),()=>journal.col>=cost?save('rest',{},()=>{
              g.hp=g.stats.hp_max;g.energy.sp=g.stats.sp_max;ui.note('−'+cost+' Col');
            }):ui.note(L('Col 不足','Insufficient Col'))],[L('借廚房做菜','Use the kitchen'),()=>g.pastime('inn')],[L('翻閱旅店相簿','Guest album'),g.album],[L('改天再來','Later')]]);
        },3.4);
        add('shutters',3.2,5.8,L('南窗','South window'),L('聽聽窗外','Listen'),listen,2.2,2,'door',4);
      }
      return pts;
    }
    const talk=n=>L('與'+n+'交談','Speak with '+n);
    if(g.zone==='outside'){
      for(const [i,k] of ['shuo','hemo','baicen'].entries()){
        const name=[shuo(),hemo(),bai()][i],{x,z}=g.npcs[k].root.position;
        add(k,x,z,name,talk(name),i?()=>fit(i===1):talkShuo,i===0?3.6:3.55,2.2,
          (i===0&&(!has('receipt')||tested()&&!journal.coatComplete||has('lining')&&!has('pocket'))||
           i===1&&has('folded')&&!has('sheet')||i>0&&has('receipt')&&!has(i===1?'short':'long'))?'side':'',k==='shuo'?4.5:undefined);
      }
      const rain=g.npcs.partner.root.position,zhou=g.npcs.zhou.root.position;
      const meeting=!journal.briefed&&!has('cleared');
      const chat=()=>{
        if(has('cleared'))return epilogue();
        party.speak();
        if(meeting)g.introduction=true;
      };
      const invite=who=>meeting?L('聽小雨與舟談昨晚的事','Listen to Rain and Zhou'):talk(who);
      const gateTalk=g.p.z>=-21?chat:null;
      // Once the roster is settled the conversation is a replay. A fitting
      // takes priority in the overlap unless the player approaches the pair.
      const fitHere=has('cleared')&&has('receipt')&&!has('long')&&
        pts.some(q=>q.id==='baicen'&&q.distance<=q.range);
      add('rain',rain.x,rain.z,party.rain(),invite(party.rain()),gateTalk,fitHere?1.25:3.5,2.24,'party');
      add('zhou',zhou.x,zhou.z,party.zhou(),invite(party.zhou()),gateTalk,fitHere?1.25:2.6,2.5,'party');
      add('shore',LAKE_TURN.x,LAKE_TURN.z,L('星降湖','Starfall Lake'),L('沿宮苑石階下到湖岸','Descend to the lake'),()=>visit('lake','south'),2.7,2,'door',10);
      add('path',-4.15,-18.6,L('斷拱','Broken arch'),L('走側路到星降湖','Follow the lake path'),()=>visit('lake','north'),2.34,1.76,'door',5);
      add('shop',-6,4,L('花冠鋪','Florist'),L('推開花冠鋪的綠門','Enter the flower shop'),()=>visit('shop','entry'),2.5,2.4,'door',8.75);
      add('inn',6,7,inn(),L('進入餘溫旅店','Enter the inn'),()=>visit('inn','entry'),2.65,2.85,'door',5.8);
      if(journal.world.laundry&&!has('folded'))add('window',4.7,4,L('南窗','Window'),L('送床單到南窗','Deliver the sheet'),()=>ui.say(L('禾沫的母親','Hemo’s mother'),
        L('「十八張床全鋪好了，這張是要塞死窗縫的。」她掀起布角，露出一根鬆動的木栓。「那她叫我的時候呢？」',
          '“All eighteen beds are made. They want to seal my window with this one. How will I hear her call when her shift ends?” She lifts the sheet to reveal a loose latch.'),
        [[L('只墊會響的木框','Pad only the rattling frame'),()=>save('folded',{},()=>ui.note(L('木栓交給禾沫','Take the latch to Hemo')))]]),2.6,2,'side');
      add('vista',BLUFF.x,BLUFF.z,L('白尾崖','Whitetail Bluff'),L('從斷拱望向鯨群','Watch the passing pod'),()=>{
        g.vista=7;ui.note(L('移動或轉向，回到劍士視角','Move or turn to return'),2.4);
      },BLUFF.range,1.7,'door',10);
      if(!has('lining'))add('pocket',pegs.x,pegs.z,L('湖畔花庭','Lakeside Garden'),L('試戴手套','Try the gloves'),()=>{
        g.linenView='upper';
        const trial=()=>{
          g.linenView='low';
          ui.say(L('低排木釘','Lower row'),L('手背碰上木釘。紅兜左低右高，一道縫翻到外頭，正抵著拇指。','The glove catches on a peg. The red pocket slopes up to the right. A raised seam rests against your thumb.'),
          [[L('沿外縫推木片','Push along the seam'),()=>save('lining',{},()=>ui.note(L('把樣片交給朔姨','Show Shuo the sample')))],
           [L('直接撈到底','Reach deeper'),()=>{
             g.linenView='stuck';
             ui.say(L('卡住了','Stuck'),L('手套太厚。','The glove is too thick.'),[[L('重試','Retry'),trial]]);
           }]]);
        };
        ui.say(L('高排木釘','Upper row'),L('戴上手套，往高排的青色直口袋一探。袋底那枚圓陶片正好滑進掌心。','You pull on the gloves. The round tile at the bottom of the high teal pocket slips into your palm.'),[[L('改掛低排','Try the lower pegs'),trial]]);
      },2.7,2.96,'side',12);
      if(!journal.world.laundry){
        const linen=g.site?.site?.linen;
        if(linen?.snagged){
          add('linenNet',net.x,net.z,L('護網上的床單','Sheet on the net'),L('從護網取回床單','Retrieve the sheet'),()=>{
            linen.snagged=false;
            ui.note(L('床單重新掛好了。回石凳邊試試。','Back on the line. Try again by the bench.'));
          },1.86,2.06,'side',14);
        }else add('linen',hamper.x,hamper.z,L('雙摺床單','Last sheet'),L('拆下床單','Unclip the sheet'),()=>{
          g.linenView='line';
          ui.say(L('先收床單','The last sheet'),L('第十九張。方夾下的布繃得筆直，另一頭隨旗帶飄起。先鬆哪邊才不會兜風？',
            'Sheet nineteen. The square clip holds one end taut. The other lifts with the ribbon. Which end will let the wind out?'),
            [[L('先拆左夾 · 紅木圓頭','Left · Round red clip'),()=>save(null,{laundry:true},()=>ui.note(L('順著雙摺邊疊好，送到旅店南窗','Folded along both hems. Take it to the inn window.')))],
             [L('先拆右夾 · 青銅方頭','Right · Square bronze clip'),()=>{
               linen.snagged=true;g.linenView='net';
               ui.say(L('兜住風了','Caught by the wind'),L('一鬆開繃緊的夾子，床單就飛上了護網。往北門退兩步，靠近護網按 F 取回。','You freed the taut end. The wind swept the sheet onto the net. Step back towards the gate and press F by the net.'),
                 [[L('走到護網旁','Go to the net')]]);
             }]]);
        },2.8,3.14,'side',13);
      }
      if(has('shared')&&has('sample'))add('shortcut',-3,-18,L('守燈小徑','Shortcut'),L('走小徑到塔口','Take the ridge shortcut'),()=>visit('outside','gate'),2.5,1.6,'side');
      if(!has('sample')){
        const id=has('teach')?L('樫','Oak'):L('小雨','Rain');
        add('arch',0,-47,L('花冠門','Laurel Arch'),L('請','Invite ')+id+L('試劍',' to strike'),
          rehearsal==='meet'?practise:null,1.85,2.55);
      }
      if(journal.trial)add('trial-retreat',0,-13.3,L('北門 · 撤退點','North gate · Retreat'),L('安全撤退，帶回本趟收穫','Retreat safely and keep your finds'),()=>g.trial.retreat('gate'),2.3,2.3);
      add('gallery',0,-62,L('王冠迴廊','Crown Gallery'),L('進入王冠迴廊','Enter the gallery'),()=>has('sample')?visit('tower','entry'):ui.note(L('先和同伴打開花冠門','Practise at the arch first')),4,2.8);
    }else if(g.zone==='tower'){
      const [first,second]=state().frames;
      add('out',0,12,'',L('返回雲崖花徑','Back to the ridge'),()=>visit('outside','gate'),2.1);
      if(!journal.world.lift)add('lift',0,1,L('王冠金扉','Crown gate'),gateLabel(first),!first.busy?()=>crank(first,false,()=>save(null,{lift:true})):null,4,2.9);
      if(journal.world.lift&&!journal.world.brake&&!relay?.moving()){
        if(relay)add('relay',1.75,-10,L('換手近路','Relay'),L('喚同伴穿過左門，往後退一步','Call partner and step south'),relay.start,1.52,1.52,'party',9);
        add('brake',-3.8,-21,L('雙扉廊','Twin gates'),gateLabel(second),!second.busy?()=>crank(second,true,()=>save(null,{brake:true},()=>ui.note(L('右門升起了，從右側通過','Right gate open · Pass on the right')))):null,3.7,2.5);
      }
      function brief(){
        if(has('cleared'))return ui.say(L('王街盡頭','End of Kingsway'),L('北邊的上行梯還開著。','The stairs are still open.'),
          [[L('前往梯口','Visit the stairs'),()=>visit('boss','clear')]]);
        if(!journal.world.lift||!journal.world.brake)return ui.note(L('先通過兩座金扉','Pass both gates first'));
        if(!party.decided())return party.speak(brief);
        if(journal.trial)return ui.say(L('王街盡頭 · 最後撤退點','End of Kingsway · Last retreat'),
          L('門後是阿斯特。進門之後不能撤退，倒下就失去本趟還沒帶回的東西。現在撤退可以把本趟收穫帶回去。',
            'Aster waits behind these doors. There is no retreat inside, and defeat loses whatever this run has not brought back. Retreat now to keep this run’s finds.'),
          [[L('再想想','Not yet')],[L('推門迎戰 · 雙人','Open the doors · Duo'),()=>{g.raidSize=2;visit('boss','entry')}],
           [L('從這裡撤退，帶回','Retreat here and keep'),()=>g.trial.retreat('doors')]],'ONE LIFE   /   054');
        const ally=has('raid')?L('小雨','Rain'):L('樫','Oak');
        ui.say(L('王街盡頭 · 阿斯特','End of Kingsway · Aster'),ally+
          L('「他把短鉤收回腰間了。站進金圈，等我舉劍。」\n按 F 或 Q 回應，斜後退讓出劍路。等他跪下就上前連斬。每兩條血需再換一次手。\n閃開直刺，退到紅扇外或按 K 格擋。柱邊按 Q 喊退，退到紅區外可讓鉤卡住。南門可撤退。',
            ' “When his hook returns to his belt, step into the gold ring.”\nAnswer with F or Q. Step diagonally back to clear my swing. Attack when he kneels. Repeat every two bars.\nSidestep the spear. Back out of the fan or guard with K. Q near a post, then leave the fan to snag his hook. South to retreat.'),
          [2,6,36].map(n=>[
            n===2?L('迎戰王街槍騎 · 雙人','Face the knight · Duo'):n===6?L('六人小隊','Party of 6'):L('攻略組 · 36 人','Raid · 36'),
            ()=>{g.raidSize=n;visit('boss','entry')}]),'BOSS   /   054');
      }
      add('bronze',0,-34.6,L('月桂雙扇門','Laurel doors'),L('推開月桂雙扇門','Open the doors'),brief,3.7,2.6);
    } else if(!has('cleared')){
      if(!g.battle.alive())return pts;
      if(g.p.z>14)add('exit',0,18,'',L('退出戰鬥','Retreat'),()=>visit('tower','door'),3.5);
    } else {
      add('return',0,15,L('南門','South gate'),L('回月桂城','Return to town'),()=>visit('outside','home'),5);
      add('stairs',0,-17,L('上行梯','Stairway'),L('查看上行梯','Inspect the stairs'),()=>{g.tribute=true;ui.say(L('第 055 層已解鎖','Floor 055 unlocked'),L('通往格朗札姆的第一級台階上，舟把盾靠在牆邊。小雨的花冠就掛在盾沿。','On the first step toward Granzam, Zhou props up his shield. Rain’s crown hangs from its rim.'),[[L('回月桂城','Return to town'),()=>visit('outside','home')]])},4);
    }
    return pts;
  }
  // One-life trial: only the road to the boss, plus the two marked retreat points.
  const trialPoints=['rain','zhou','gallery','out','bronze','trial-retreat'];
  function primary(){
    const q=(id,a,b)=>({id,text:L(a,b)});
    if(g.zone==='lake')return journal.world.checkpoint==='north'?q('toPlaza','沿石階回花冠鋪','Follow the stairs back to the florist'):q('toGate','沿湖向北穿過斷拱','Go north through the lakeside arch');
    if(g.zone==='shop'||g.zone==='inn')return q('street','由南門回到街上','Return through the south door');
    if(g.zone==='boss'&&!has('cleared'))return q(g.battle.stage==='ready'?'answer':null,'擊倒阿斯特','Defeat Aster');
    if(g.zone==='boss')return q('return','由南門回月桂城','Return through the south gate');
    if(g.zone==='tower'){
      if(!journal.world.lift)return q('lift','抬起門上的三尖金冠','Lift the three-pointed crown');
      if(relay?.moving())return relay.stage==='yield'?q(null,'R 朝北，再按 S 退一步','R to face north, S to step back'):q(null,'等同伴從另一面拉閂','Wait for your partner');
      if(journal.world.bypass)return q('bronze','穿過右廊，向左靠近月桂雙扇門','Through the right lane, then left to the doors');
      if(!journal.world.brake&&g.p.z<-6.7&&g.p.z>-12.6&&g.p.x>-.7)return q('relay','可換手走近路，或向左繞過花壇','Relay here or loop left');
      if(!journal.world.brake)return g.p.z>-7?q('brake','右繞花壇，再向左找雙扉廊','Right around the flowers, then left'):q('brake','降下左邊金扉，讓右邊升起','Lower the left gate to raise the right');
      // A manual reload retains both beds. Guide each turn from the entrance.
      if(g.p.z> -7)return q('bronze','先從右側繞過第一座花壇','Pass the first bed on the right');
      if(g.p.z> -15.6)return q('bronze','向左繞過第二座花壇，再走右門','Left around the next bed, then right');
      return q('bronze','走右門，推開月桂環下的雙扇門','Pass right and open the laurel doors');
    }
    if(journal.complete)return {done:true,text:L('第 055 層已解鎖','Floor 055 unlocked')};
    if(!party.decided()&&journal.world.invitation&&!journal.world.firstDance)return q('rain','帶花冠找小雨 · 候鯨舞會','Return to Rain · Starfin Ball');
    if(!party.decided())return journal.briefed?q('rain','回北門，和小雨試劍','Rehearse with Rain'):q('rain','北門缺一名前衛 · 找小雨','Meet Rain at the north gate');
    if(has('sample'))return q('gallery','沿山脊向北，進入王冠迴廊','Follow the ridge into the Crown Gallery');
    if(rehearsal==='dash')return q(null,'金線未退，留在側邊','Stay out until the gold lines fade');
    if(rehearsal==='draw')return q(null,'朝斜後方退 ↙ 或 ↘ 讓出劍路','Step diagonally back ↙ or ↘');
    return rehearsal==='meet'?q('arch','出北門，和同伴在花冠門試劍','Practise at the Laurel Arch'):q(null,'同伴出劍，等金扉升起','Wait for the gate to rise');
  }
  function objective(){
    const quest=primary();
    if(g.zone==='outside'&&g.p.z>=-21&&has('receipt')&&!journal.coatComplete){
      quest.side=!has('short')?{id:'hemo',text:L('桂花攤找禾沫','Find Hemo')}:
        !has('long')?{id:'baicen',text:L('掛燈亭找柏岑','Find Baicen')}:
          {id:'shuo',text:L('回花冠鋪交票','Return to Shuo')};
    }
    if(g.zone==='lake'&&has('sketch')&&!has('moons')){
      const heard=g.heardPane||has('glint'),here=heard&&Math.hypot(g.p.x-9,g.p.z-1)<3.2;
      quest.side={id:heard?null:'line',text:here?L('釣台 · 按 C 回頭','Pier · C to look back'):
        heard?L('回釣台，按 C 回頭','C to look back at the pier'):g.p.z>9?L('看花窗，哪一瓣缺了角？','Which petal is chipped?'):L('在釣台沿著倒影望去','Follow the reflection at the pier')};
    }
    return quest;
  }
  function epilogue(){
    if(journal.complete)ui.say(L('月桂城 · 第二支舞','One more dance'),
      party.ending()||L('樓梯已開。晚風捲起桌上的舊花冠。還記得那支舞嗎？','The stairs stand open. A breeze stirs an old crown of leaves. Remember the dance?'),
      [[L('留在城裡','Stay in town')],[L('回憶候鯨舞會','Relive the ball'),()=>attend(null,true)],
       ...(party.decided()?[[L('看第二支舞','Watch the second dance'),()=>attend(null,true,has('raid')?'raid':'teach')]]:[])],L('主線完成　／　退後一步','QUEST COMPLETE   /   ONE STEP BACK'));
  }
  function area(){
    if(g.zone==='lake')return [L('星降湖','Starfall Lake'),L('安全區　／　宮苑石階','SAFE ZONE · LAKE')];
    if(g.zone==='shop'||g.zone==='inn')return [g.zone==='shop'?L('花冠鋪','Florist'):inn(),L('安全區　／　月桂城','SAFE ZONE · LAUREL CITY')];
    if(g.zone==='tower')return [L('王冠迴廊','Crown Gallery'),L('迷宮區　／　雙扉廊','LABYRINTH')];
    if(g.zone==='boss')return [L('王街盡頭','End of Kingsway'),L('守層區','BOSS CHAMBER')];
    if(g.p.z<-21)return [L('雲崖花徑','Cliffside Walk'),L('野外　／　星降湖畔','WILDERNESS')];
    if(g.p.z<-11)return [L('月桂城','Laurel City'),L('安全區　／　北門','SAFE ZONE · NORTH')];
    if(Math.abs(g.p.z-LAKE_TURN.z)<LAKE_TURN.halfWidth&&g.p.x>-2)
      return [L('月桂城','Laurel City'),L('安全區　／　宮苑石階','SAFE ZONE · GARDEN STEPS')];
    return [L('月桂城','Laurel City'),L('安全區　／　花冠鋪','SAFE ZONE')];
  }
  function dispose(){relay?.dispose();runner?.dispose();rails?.dispose();steps?.dispose()}
  return {get relayActive(){return !!relay?.moving()},
    get gateOccupants(){return g.zone==='tower'?relay?.occupants:undefined},
    points:journal.trial?()=>points().filter(q=>trialPoints.includes(q.id)):points,objective,reset,update,area,epilogue,dispose,get rehearsal(){return rehearsal},get stopped(){return !!retreat}};
}
