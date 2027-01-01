// MIT · ai_assisted: true · human_reviewed: true
import assert from 'node:assert/strict';
import test from 'node:test';
import {southView} from '../../../docs/demos/floor-054/south-camera.js';

test('South gate leaves the centre of the arena and inward views alone',()=>{
  assert.equal(southView({x:0,y:4,z:17.55},{x:0,y:2,z:11}),null);
  assert.equal(southView({x:0,y:4,z:11},{x:0,y:2,z:18}),null);
});
test('Turning at the wall never reverses controls or jumps across the vertical',()=>{
  let peak=0,step=0;
  for(const x of [-6,-4.5,-3.5,0,3.5,4.5,6])for(const pitch of [-.08,.24,.6,1.05]){
    const r=7.25*Math.cos(pitch);
    for(let j=100;j<=180;j++){
      const p={x,y:1.97,z:j/10};
      let last;
      for(let i=-90;i<=90;i++){
        const a=i*Math.PI/180;
        const eye={x:x+r*Math.sin(a),y:p.y+7.25*Math.sin(pitch),z:p.z+r*Math.cos(a)};
        const v=southView(eye,p)??{...eye,aimX:p.x,aimZ:p.z};
        const az=Math.atan2(v.x-v.aimX,v.z-v.aimZ)*180/Math.PI;
        peak=Math.max(peak,Math.abs(az-i));
        if(last!==undefined){
          assert.ok(az>last);
          step=Math.max(step,az-last);
        }
        last=az;
      }
    }
  }
  assert.ok(peak<90 && step<7, JSON.stringify({peak,step}));
});
test('South gate keeps the eye inside the relief through approach, retreat and yaw changes',()=>{
  for(const x of [-6,-3.5,0,3.5,6])for(const pitch of [-.08,.24,.68,1.05]){
    for(let i=-90;i<=90;i+=2){
      const yaw=i*Math.PI/180,r=7.25*Math.cos(pitch);
      let prev;
      for(let j=100;j<=180;j++){
        const p={x,y:1.97,z:j/10};
        const eye={x:x+r*Math.sin(yaw),y:p.y+7.25*Math.sin(pitch),z:p.z+r*Math.cos(yaw)};
        const v=southView(eye,p)??{...eye,aimX:p.x,aimZ:p.z};
        assert.ok(v.z<18.34);
        assert.ok(Math.hypot(v.x-v.aimX,v.z-v.aimZ)>.25);
        if(prev)assert.ok(Math.hypot(v.x-prev.x,v.y-prev.y,v.z-prev.z)<.24);
        prev=v;
      }
    }
  }
});
