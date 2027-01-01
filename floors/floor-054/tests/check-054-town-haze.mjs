// MIT · ai_assisted: true · human_reviewed: true
// town 包：電影畫質白天的遠景霧（starlight.js 的 CINEMA_REACH）。純文字與算術檢查，不啟動瀏覽器。
// 畫面上是否還偏白，見交件資料夾「只動霧／只動高光／兩者都動」的同機位圖與取樣表。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(new URL('../../../docs/demos/floor-054/'+p,import.meta.url),'utf8');
const game=read('game.js'),light=read('starlight.js');

test('haze.1 只在電影畫質的白天推遠霧的終點：戶外（街燈研究沒接手時）與星降湖；霧色與燈光不動',()=>{
  // game.js 只多傳一個旗標：有電影管線，而且太陽高過薄暮門檻（dusk 含夜晚）。
  assert.ok(game.includes('glow.light(g,c,sun,hemi,scene.fog,study.state,!!pipeline&&!dusk);'));
  assert.match(light,/else\{\s*sky\.light\(c,false,sun,hemi,fog\);[^}]*if\(cinemaDay\)fog\.far\*=CINEMA_REACH;\s*\}/);
  assert.match(light,/\}else if\(g\.zone==='lake'\)\{\s*(\/\/[^\n]*\n\s*)?if\(cinemaDay\)fog\.far\*=CINEMA_REACH;\s*\}else if\(g\.zone==='tower'/);
  assert.equal(light.split('cinemaDay').length-1,3,'one parameter, two uses');
  assert.equal(light.split('CINEMA_REACH').length-1,3,'one constant, two uses');
  assert.ok(!/cinemaDay\)(fog\.color|sun\.|hemi\.)/.test(light),'colour and lights are left alone');
});

test('haze.2 推遠後霧的終點仍在相機遠裁面以內，遠物先沒入霧裡才被裁掉',t=>{
  const reach=+light.match(/const CINEMA_REACH=([\d.]+);/)[1];
  const far=+game.match(/new T\.PerspectiveCamera\(51,1,\.075,(\d+)\)/)[1];
  // game.js lights()：戶外白天霧終點晴 110、陰雨 90。
  assert.ok(game.includes('scene.fog=new T.Fog(!outside?0x48708c:dusk?0xffcb9b:0xb7dcf1,22,outside?110:83);'));
  assert.ok(game.includes('scene.fog.far=night?80:90;'));
  assert.ok(reach>1&&110*reach<far&&90*reach<far,reach+' × 110 < '+far);
  t.diagnostic('晴 '+110*reach+' m、陰雨 '+90*reach+' m，相機遠裁面 '+far+' m');
});
